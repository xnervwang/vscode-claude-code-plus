// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Runs a Claude Code CLI once in print mode against a stand-in for the Messages API on 127.0.0.1.
 *
 * test/todo-gate.js, test/inbox-shape.js and test/shell-snapshot-shape.js read the CLI's JavaScript out of its
 * executable. From 2.1.339 the executable holds that code compiled, with no source beside it, so for such a build they
 * ask the CLI itself instead: what it offers the model, what reaches the model from its inbox socket, and what a Bash
 * command's shell runs.
 *
 * The CLI gets a home and a config folder of its own under the temporary folder, an API key the stand-in accepts, and an
 * environment of a few variables only, so nothing of the machine's own setup (another provider, a proxy, the user's
 * settings) reaches it, and no traffic is sent beyond the stand-in.
 *
 * Each request that offers tools is a turn of the conversation: `reply(ask, n, work)` answers the n-th of them, from 0,
 * with { text } or { tool: { name, input } }, and may be async. A request offering no tools, such as a title, gets a
 * line of text. `args` go after `-p <prompt>`, or are what `args(work)` returns; `work` is the run's own folder, short
 * enough under the temporary folder for a Unix socket. `env` is added to the CLI's environment. Resolves to
 * { code, out, asks }, `asks` being the turns' request bodies as they were sent.
 */
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

/* Every module of a CLI build that keeps its source starts with this notice; one compiled without source has none. */
const SOURCE_NOTICE = '// (c) Anthropic PBC. All rights reserved.';

function carriesSource(bytes) {
  return Buffer.isBuffer(bytes) && bytes.indexOf(Buffer.from(SOURCE_NOTICE, 'latin1')) >= 0;
}

/* A streamed reply holding `blocks` ({ text } or { tool }), ending the turn or asking for the tool. */
function streamReply(res, model, blocks, n) {
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  const ev = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify(Object.assign({ type }, data))}\n\n`);
  ev('message_start', { message: { id: `msg_${n}`, type: 'message', role: 'assistant', model, content: [], stop_reason: null,
    usage: { input_tokens: 1, output_tokens: 1 } } });
  blocks.forEach((b, i) => {
    if (b.tool) {
      ev('content_block_start', { index: i, content_block: { type: 'tool_use', id: `toolu_${n}_${i}`, name: b.tool.name, input: {} } });
      ev('content_block_delta', { index: i, delta: { type: 'input_json_delta', partial_json: JSON.stringify(b.tool.input || {}) } });
    } else {
      ev('content_block_start', { index: i, content_block: { type: 'text', text: '' } });
      ev('content_block_delta', { index: i, delta: { type: 'text_delta', text: String(b.text || 'ok') } });
    }
    ev('content_block_stop', { index: i });
  });
  ev('message_delta', { delta: { stop_reason: blocks.some((b) => b.tool) ? 'tool_use' : 'end_turn' }, usage: { output_tokens: 1 } });
  ev('message_stop', {});
  res.end();
}

/* `cli` is the executable, or an array of the program and its first arguments. */
function runCli(cli, { prompt = 'hi', model = 'claude-opus-5-5', args = [], env = {}, reply = () => ({ text: 'ok' }), timeoutMs = 60000 } = {}) {
  const command = Array.isArray(cli) ? cli : [cli];
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'cce-cli-'));
  const asks = [];
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let body = '';
      req.on('data', (c) => { body += c; });
      req.on('end', async () => {
        let ask = null;
        try { ask = JSON.parse(body); } catch (_) { /* not a request of the API */ }
        const url = req.url || '';
        if (url.startsWith('/v1/messages/count_tokens')) {
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end('{"input_tokens":1}');
          return;
        }
        if (!url.startsWith('/v1/messages') || !ask) { res.writeHead(404, { 'content-type': 'application/json' }); res.end('{}'); return; }
        if (!Array.isArray(ask.tools) || !ask.tools.length) { streamReply(res, ask.model, [{ text: 'A title' }], 'side'); return; }
        const n = asks.length;
        asks.push(ask);
        let r;
        try { r = await reply(ask, n, work); } catch (_) { r = null; }
        streamReply(res, ask.model, [r && r.tool ? { tool: r.tool } : { text: (r && r.text) || 'ok' }], n);
      });
    });
    server.listen(0, '127.0.0.1', () => {
      const own = {
        PATH: process.env.PATH || '', HOME: work, USERPROFILE: work, TMPDIR: os.tmpdir(), SHELL: process.env.SHELL || '/bin/bash',
        CLAUDE_CONFIG_DIR: path.join(work, 'config'), ANTHROPIC_BASE_URL: `http://127.0.0.1:${server.address().port}`,
        ANTHROPIC_API_KEY: 'sk-ant-stand-in', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', DISABLE_AUTOUPDATER: '1',
      };
      if (process.env.SystemRoot) own.SystemRoot = process.env.SystemRoot;
      let out = '', p, timer, finished = false;
      const done = (code) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        server.close();
        try { fs.rmSync(work, { recursive: true, force: true }); } catch (_) { /* a process may still hold a file */ }
        resolve({ code, out, asks });
      };
      try {
        p = spawn(command[0], command.slice(1).concat(['-p', prompt, '--model', model], typeof args === 'function' ? args(work) : args),
          { cwd: work, env: Object.assign(own, env), stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
      } catch (e) { out = String(e && e.message); done(null); return; }
      timer = setTimeout(() => { out += `\n(stopped after ${timeoutMs} ms)`; try { p.kill('SIGKILL'); } catch (_) { /* gone */ } }, timeoutMs);
      p.stdout.on('data', (c) => { out += c; });
      p.stderr.on('data', (c) => { out += c; });
      p.on('error', (e) => { out += String(e && e.message); done(null); });
      p.on('close', (code) => done(code));
    });
  });
}

module.exports = { runCli, carriesSource, SOURCE_NOTICE };
