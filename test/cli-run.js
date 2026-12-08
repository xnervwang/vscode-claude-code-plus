// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Runs the Claude Code CLI once with -p against a stand-in for the Messages API on 127.0.0.1.
 *
 * Builds through 2.1.337 include the JavaScript source in the executable. test/todo-gate.js, test/inbox-shape.js
 * and test/shell-snapshot-shape.js search that source. From 2.1.339 the executable contains bytecode without source.
 * On those builds the tests check which tools the CLI offers the model, what reaches the model from the inbox socket,
 * and what the shell runs for a Bash command.
 *
 * The CLI gets its own home and config folder under the temporary folder, an API key the stand-in accepts, and only
 * a few environment variables. The machine's provider, proxy and user settings do not apply to the run.
 *
 * Only requests that offer tools count as turns. `reply(ask, n, work)` answers turn `n`, starting at 0, with
 * { text } or { tool: { name, input } } and may be async. Requests without tools, such as title requests, get a line
 * of text. `args` supplies the arguments after `-p <prompt>`, either directly or as `args(work)`. Each run has its own
 * `work` folder under the temporary folder, with a path short enough for a Unix socket. `env` adds variables to the
 * CLI's environment. The result is { code, out, asks }, where `asks` holds the turn request bodies as sent.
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
