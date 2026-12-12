// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.
'use strict';
/*
 * For a test in which conversations of Claude Code, Codex and OpenCode in one VS Code window send each other messages
 * through Agent Plus (its docs/protocol.md, "Messages between conversations"), these calls drive the Claude Code side.
 * A runner that installs all four extensions calls them; ui.js's step "messages between two conversations of the peer
 * harness" runs them on two Claude Code conversations. Every call works through the Playwright `page` it is given, the
 * fake model behind Claude Code (lib/fake-model.js) and files under the shared home; nothing needs this repository's
 * helper extension.
 *
 *   extensions(opts)                          what to install: this extension's .vsix (opts.vsix, else
 *                                             CLAUDE_CODE_PLUS_VSIX) and Claude Code from the marketplace
 *   start(opts) -> handle                     starts the fake model; opts.home and opts.folder are the runner's HOME and
 *                                             workspace folder, shared by every extension
 *   settings(handle)                          the user settings Claude Code needs, known once the model runs
 *   stop(handle)
 *   open(page, handle, title)                 opens a new conversation in a tab with `title` as its first message and
 *                                             gives its key, claude-code:<session id>
 *   send(page, handle, fromKey, toKey, text)  the model of fromKey runs `message.py list`, then sends the way the list's
 *                                             line for toKey says: message.py send on Agent Plus's channel, or
 *                                             SendMessage to the address given when both are Claude Code conversations.
 *                                             { outcome, via }, `via` 'generic' or the native channel's id
 *   lastReceived(page, handle, key)           the last message from another conversation drawn in key's panel,
 *                                             which may be one a supervisor passed on for the user:
 *                                             { text, kind, label, barColor }, `kind` 'peer' or 'supervisor'; for a
 *                                             supervisor's message, `text` leaves out its first line and `label` is the
 *                                             badge as drawn, with the supervisor's title
 *   draft(page, handle, key)                  the text in key's message input
 *   setInbound(handle, key, { mode, crossSessionInbound })  `mode` 'bypass' or 'default', the permission mode key's
 *                                             panel runs in; crossSessionInbound ('accept', 'hold' or 'refuse', null to
 *                                             remove) in Claude Code's user settings under the shared home
 *   supervise(page, handle, supervisorKey, key)  makes supervisorKey the lead supervisor of key in this extension's
 *                                             supervisors table (src/stewards.js, version 5), as ticking key in the
 *                                             Supervisor panel turned to supervisorKey does, and returns once Agent
 *                                             Plus's stewardsOf() names it the lead (at most 15 s). Either key may be a Claude
 *                                             Code (claude-code:<session id>), Codex (codex:<thread id>) or OpenCode
 *                                             (opencode-plus:<session id>) conversation; the table gets the titles Agent
 *                                             Plus lists and, for another agent's conversation, the plan file its
 *                                             source gives
 *   say(page, handle, key, text)              optional: types text into key's message input as the user does and sends
 *                                             it. Gives { reply }, the last text the model wrote in that turn, once the
 *                                             turn has ended and Agent Plus's attention files carry the time of the
 *                                             message, waiting at most 150 s. key is a Claude Code conversation
 *   supervisesAnyAgent                        true: supervise() takes a supervisor of any agent
 *
 * When supKey is a Claude Code conversation acting as a supervisor, its model runs the work plan plugin's scripts for
 * these, and each of the first three gives what the script printed:
 *
 *   manage(page, handle, supKey, key, op)     steward-relay.py --take or --drop with `key`, or --all or --new with `key`
 *                                             'on' or 'off'
 *   relay(page, handle, supKey, key, text)    steward-relay.py: passes `text` on to `key` for the user
 *   peek(page, handle, supKey, key)           steward-peek.py: the title, state, plan and latest reply of `key`
 *   lastNotice(page, handle, supKey)          the newest supervisor notice or hand-off in supKey's transcript, or null
 *   waitOnPermission(page, handle, key)       leaves key waiting on the prompt to allow a Bash call; resolves once Agent
 *                                             Plus reports it with waitingFor of kind 'permission'
 *   endPermission(page, handle, key)          denies that prompt and resolves once the turn is over
 *   refusesBareIds                            true: Claude Code Plus refuses a supervisor's request that names another
 *                                             agent's conversation by its session id alone (src/steward-view.js)
 *
 * The harness logs what it did in the folder opts.out. Agent Plus runs these calls from test/vscode/peers.js on its branch
 * test/three-agents, which test/vscode/peers/README.md describes.
 *
 * The Bash calls the model makes stop for permission, since the window starts conversations in the default mode; the
 * harness answers Yes. The runner reads lastTurnByUser and lastUserAt from Agent Plus's own list.
 */
const fs = require('fs');
const path = require('path');
const fakeModel = require('./lib/fake-model');
const fakeHome = require('./lib/fake-home');

const SOURCE = 'claude-code';
const CHANNEL = 'claude-code-send-message';
const INPUT = '[role="textbox"][aria-label="Message input"]';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms, every = 300) {
  const end = Date.now() + ms;
  for (;;) {
    let v;
    try { v = await fn(); } catch (_) { v = null; }
    if (v) return v;
    if (Date.now() >= end) return null;
    await sleep(every);
  }
}
const idOf = (key) => { const s = String(key || ''); return s.startsWith(SOURCE + ':') ? s.slice(SOURCE.length + 1) : ''; };

/* Claude Code at the newest build this commit supports (supported-versions.json), unless CLAUDE_CODE_PLUS_UI_CLAUDE_CODE
   names one, and this extension's .vsix: opts.vsix, CLAUDE_CODE_PLUS_VSIX, or the newest one build/pack.sh made. */
const ROOT = path.join(__dirname, '..', '..');
const semver = (v) => String(v).split('.').map(Number);
const newer = (a, b) => { const x = semver(a), y = semver(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
function extensions(opts = {}) {
  let vsix = opts.vsix || process.env.CLAUDE_CODE_PLUS_VSIX || '';
  if (!vsix) {
    const b = path.join(ROOT, 'build');
    let made = [];
    try { made = fs.readdirSync(b).filter((n) => /^xnervwang\.claude-code-plus-.*\.vsix$/.test(n)).map((n) => path.join(b, n)); } catch (_) { made = []; }
    made.sort((x, y) => fs.statSync(y).mtimeMs - fs.statSync(x).mtimeMs);
    vsix = made[0] || '';
  }
  let cc = process.env.CLAUDE_CODE_PLUS_UI_CLAUDE_CODE || '';
  if (!cc) {
    try { for (const v of Object.keys(JSON.parse(fs.readFileSync(path.join(ROOT, 'supported-versions.json'), 'utf8')).claudeCode || {})) if (!cc || newer(v, cc)) cc = v; } catch (_) { cc = ''; }
  }
  return [cc ? `anthropic.claude-code@${cc}` : 'anthropic.claude-code'].concat(vsix ? [vsix] : [], [HELPER]);
}
/* The window tests' helper extension, loaded as a development extension: it runs a request's body in the extension
   host (helper/extension.js), through the folder handle.control. */
const HELPER = path.join(__dirname, 'helper');

/* ~/.claude.json as Claude Code needs it to run without an account in `folder`; kept as it is when it already exists. */
function claudeJson(home, folder) {
  const file = path.join(home, '.claude.json');
  let d = {};
  try { d = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { d = {}; }
  d.hasCompletedOnboarding = true;
  d.customApiKeyResponses = d.customApiKeyResponses || { approved: [], rejected: [] };
  const key = fakeHome.KEY.trim().slice(-20);
  if (!d.customApiKeyResponses.approved.includes(key)) d.customApiKeyResponses.approved.push(key);
  d.projects = d.projects || {};
  for (const k of fakeHome.trustKeys(folder)) d.projects[k] = Object.assign({}, d.projects[k], { hasTrustDialogAccepted: true });
  fs.writeFileSync(file, JSON.stringify(d, null, 2));
}

async function start(opts = {}) {
  if (!opts.home || !opts.folder) throw new Error('start() needs opts.home and opts.folder');
  claudeJson(opts.home, opts.folder);
  const model = await fakeModel.start();
  const control = path.join(opts.out || opts.home, 'claude-code-control');
  fs.mkdirSync(control, { recursive: true });
  return { model, home: opts.home, folder: opts.folder, out: opts.out || '', control, titles: new Map(), pages: new Map() };
}

/* Runs `body` in the extension host as an async function of (vscode, require, arg); lib/window.js's call works the
   same way. */
let calls = 0;
async function call(handle, body, arg, ms = 60000) {
  if (typeof handle.call === 'function') return handle.call(body, arg, ms);
  const id = `p${process.pid}-${++calls}`;
  const tmp = path.join(handle.control, `.${id}.tmp`);
  fs.writeFileSync(tmp, JSON.stringify({ body, arg }));
  fs.renameSync(tmp, path.join(handle.control, `${id}.req.json`));
  const res = path.join(handle.control, `${id}.res.json`);
  if (!await until(() => fs.existsSync(res), ms, 100)) throw new Error(`no answer from the extension host in ${ms / 1000} s to: ${body.slice(0, 120)}`);
  const r = JSON.parse(fs.readFileSync(res, 'utf8'));
  fs.rmSync(res, { force: true });
  if (!r.ok) throw new Error(`in the extension host: ${r.error}`);
  return r.value;
}

/* One line of what the harness did, in opts.out/claude-code.log. */
function log(handle, line) {
  if (!handle || !handle.out) return;
  try { fs.mkdirSync(handle.out, { recursive: true }); fs.appendFileSync(path.join(handle.out, 'claude-code.log'), `${new Date().toISOString()} ${line}\n`); } catch (_) { /* not logged */ }
}

function settings(handle) {
  return {
    'claudeCode.initialPermissionMode': 'default',
    /* setInbound's 'bypass' needs it: without it Claude Code keeps a panel out of bypassPermissions. */
    'claudeCode.allowDangerouslySkipPermissions': true,
    'claudeCode.disableLoginPrompt': true, 'claudeCode.hideOnboarding': true,
    'claudeCodePlusTestHelper.control': handle.control,
    'claudeCode.environmentVariables': [
      { name: 'ANTHROPIC_BASE_URL', value: handle.model.url }, { name: 'ANTHROPIC_API_KEY', value: fakeHome.KEY },
      { name: 'CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC', value: '1' }, { name: 'DISABLE_AUTOUPDATER', value: '1' },
      /* A runner that keeps the environment it was started in would otherwise pass on a cloud provider. */
      { name: 'CLAUDE_CODE_USE_BEDROCK', value: '0' }, { name: 'CLAUDE_CODE_USE_VERTEX', value: '0' }],
  };
}

async function stop(handle) { if (handle && handle.model) await handle.model.close(); }

/* A handle for ui.js, whose window runs the fake model and names it in its settings before the harness is called. */
const attach = (model, opts, run) => ({ model, home: opts.home, folder: opts.folder, out: opts.out || '', call: run, titles: new Map(), pages: new Map() });

const projectDir = (handle) => path.join(handle.home, '.claude', 'projects', fakeHome.folderName(handle.folder));
const transcriptOf = (handle, id) => path.join(projectDir(handle), `${id}.jsonl`);
const rows = (file) => { try { return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean); } catch (_) { return []; } };
const textOf = (c) => (typeof c === 'string' ? c : Array.isArray(c) ? c.filter((b) => b && b.type === 'text').map((b) => b.text).join('\n') : '');

/* The page of conversation `id`: the one whose address names it, or, for a tab opened before it had an id, the one
   showing its first message. */
async function frameOf(page, handle, id, ms = 30000, visible = false) {
  const title = handle.titles.get(id) || '';
  return until(async () => {
    for (const f of page.frames()) {
      if (visible && !await onScreen(f)) continue;
      const ok = await f.evaluate((q) => {
        if (!document.querySelector(q.input)) return false;
        const named = new URLSearchParams(location.search).get('session');
        if (named) return named === q.id;
        return !!q.title && document.querySelectorAll('[class*="userMessage_"]').length > 0 && document.body.innerText.includes(q.title);
      }, { id, title, input: INPUT }).catch(() => false);
      if (ok) return f;
    }
    return null;
  }, ms);
}

/* Whether frame `f` is on screen: a hidden webview's page still lays itself out and reads as visible from inside, so
   the visibility of each iframe that holds it is checked from the page around it. */
async function onScreen(f) {
  try {
    for (let x = f; x && x.parentFrame(); x = x.parentFrame()) {
      const el = await x.frameElement();
      const box = el && await el.boundingBox();
      if (!box || box.width < 2 || box.height < 2 || !await el.isVisible()) return false;
    }
    return await f.locator(INPUT).first().isVisible();
  } catch (_) { return false; }
}

/* Brings the page of conversation `id` to the front, clicking its tab by its title when the page is not on screen. */
async function front(page, handle, id) {
  let f = await frameOf(page, handle, id, 2000, true);
  if (f) return f;
  await call(handle, 'await vscode.commands.executeCommand("claude-vscode.editor.open", arg); return true;', id)
    .catch((e) => log(handle, `bringing ${id} forward failed: ${(e && e.message) || e}`));
  f = await frameOf(page, handle, id, 15000, true);
  if (!f) log(handle, `no page of ${id} came on screen`);
  return f || frameOf(page, handle, id);
}

/* Types `text` into the frame's message input and sends it. Right after a tab comes to the front, its page can lose the
   focus for a moment while Claude Code focuses its input, and anything typed or pressed in that moment is lost. */
async function typeIn(page, frame, text) {
  const box = frame.locator(INPUT).first(), probe = text.trim().split('\n')[0].slice(0, 40);
  const holds = () => box.evaluate((e, p) => (e.textContent || '').includes(p), probe).catch(() => false);
  for (let i = 0; i < 3; i++) {
    await box.click();
    await page.keyboard.insertText(text);
    await sleep(200);
    if (await holds()) break;
  }
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Enter');
    if (await until(async () => !(await holds()), 2000, 100)) break;
  }
}

/* This extension patches Claude Code's host code, which runs from the next start of the extension host; until then the
   panels it drives cannot be handed messages. Once, before the first conversation, the window reloads when the patch
   is not live yet, as ui.js's step "the reload" does. */
async function patched(page, handle) {
  if (handle.patched) return;
  const live = () => call(handle, 'return typeof globalThis.__cceAnswer === "function" && typeof globalThis.__cceToPanel === "function";', undefined, 10000).catch(() => false);
  if (!await until(live, 30000, 1000)) {
    log(handle, 'the patch of Claude Code\'s host is not live; reloading the window');
    await call(handle, 'setTimeout(() => vscode.commands.executeCommand("workbench.action.reloadWindow"), 200); return true;').catch(() => {});
    await sleep(3000);
    await page.waitForSelector('.monaco-workbench', { timeout: 90000 }).catch(() => {});
    if (!await until(live, 120000, 2000)) throw new Error('the patch of Claude Code\'s host was not live after a reload');
  }
  handle.patched = true;
}

async function open(page, handle, title) {
  await patched(page, handle);
  const before = new Set((() => { try { return fs.readdirSync(projectDir(handle)); } catch (_) { return []; } })());
  /* A Claude Code view in the hidden side bar can be empty too, so only a page that comes with the new tab counts. */
  const framesBefore = new Set(page.frames());
  await call(handle, 'await vscode.commands.executeCommand("claude-vscode.editor.open"); return true;');
  const fresh = await until(async () => {
    for (const f of page.frames()) {
      if (framesBefore.has(f) || !await onScreen(f)) continue;
      const empty = await f.evaluate((sel) => {
        const box = document.querySelector(sel), r = box && box.getBoundingClientRect();
        if (!r || r.width <= 0 || r.height <= 0 || document.visibilityState !== 'visible'
          || document.querySelectorAll('[class*="userMessage_"]').length > 0) return null;
        return { session: new URLSearchParams(location.search).get('session') || '' };
      }, INPUT).catch(() => null);
      /* Claude Code puts the new conversation's session id in the panel's address once its process reports one, often
         before the panel is first seen here, so the id may be there as long as no transcript had it before. */
      if (empty && (!empty.session || !before.has(`${empty.session}.jsonl`))) return f;
    }
    return null;
  }, 60000, 500);
  if (!fresh) throw new Error('Claude Code did not open a new conversation in a tab within 60 s');
  await sleep(1000);
  await typeIn(page, fresh, title);
  const id = await until(() => {
    let names = [];
    try { names = fs.readdirSync(projectDir(handle)).filter((n) => n.endsWith('.jsonl') && !before.has(n)); } catch (_) { return null; }
    for (const n of names) {
      const first = rows(path.join(projectDir(handle), n)).find((r) => r.type === 'user' && !r.isMeta);
      /* The panel can put a block naming the open file before what was typed. */
      if (first && textOf(first.message && first.message.content).split('\n').some((l) => l.trim() === title)) return n.slice(0, -'.jsonl'.length);
    }
    return null;
  }, 60000, 500);
  if (!id) throw new Error(`no transcript began with "${title}" within 60 s`);
  handle.titles.set(id, title);
  handle.pages.set(id, page);
  /* Records the title the conversation is listed by, as a rename in the panel would; otherwise the listed title would be
     the fake model's canned reply. */
  fs.appendFileSync(transcriptOf(handle, id), JSON.stringify({ type: 'custom-title', customTitle: title, sessionId: id }) + '\n');

  /* Once its first turn is over, the conversation is reopened by its id, the way a supervisor's --resume opens one: until
     then the tab opened for a new conversation is the panel's, and the window tests open the conversations they deliver
     to this way. */
  await until(() => rows(transcriptOf(handle, id)).some((r) => r.type === 'assistant'), 60000, 500);
  await call(handle, `const t = vscode.window.tabGroups.activeTabGroup.activeTab;
    if (t && t.input && String(t.input.viewType || '').endsWith('claudeVSCodePanel')) await vscode.window.tabGroups.close(t); return true;`);
  await sleep(1000);
  await call(handle, 'await vscode.commands.executeCommand("claude-vscode.editor.open", arg); return true;', id);
  if (!await frameOf(page, handle, id, 60000, true)) log(handle, `${id} did not come back on screen after reopening`);
  /* Agent Plus lists it, with the time of the message just typed, before the conversation is handed on. */
  const listed = await until(() => {
    const dir = path.join(handle.home, '.agent-work-plan', 'attention');
    let names = [];
    try { names = fs.readdirSync(dir).filter((n) => n.endsWith('.json')); } catch (_) { return false; }
    return names.some((n) => { try { return (JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')).items || []).some((x) => x.sessionId === id && Number(x.lastUserAt) > 0); } catch (_) { return false; } });
  }, 60000, 500);
  if (!listed) log(handle, `Agent Plus did not list ${id} with the time of its first message within 60 s`);
  log(handle, `open ${title}: ${SOURCE}:${id}`);
  return `${SOURCE}:${id}`;
}

/* The newest copy of the work plan plugin's script `name` (message.py, steward-relay.py, steward-peek.py) that Claude
   Code installed under the shared home. */
function pluginScript(handle, name) {
  const found = [];
  const walk = (dir, depth) => {
    let names = [];
    try { names = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return; }
    for (const n of names) {
      const p = path.join(dir, n.name);
      if (n.isDirectory() && depth < 8) walk(p, depth + 1);
      else if (n.name === name && path.basename(dir) === 'hooks') found.push(p);
    }
  };
  walk(path.join(handle.home, '.claude', 'plugins'), 0);
  found.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  return found[0] || '';
}
const messageScript = (handle) => pluginScript(handle, 'message.py');
const python = () => (process.platform === 'win32' ? 'python' : 'python3');
const quote = (p) => (process.platform === 'win32' ? `"${p}"` : `'${p.replace(/'/g, "'\\''")}'`);

/* Answers Yes when the panel asks for permission to run a tool call. */
async function yes(frame) {
  const asked = await frame.evaluate(() => /Allow this [\w ]+\?/.test(document.body.innerText)).catch(() => false);
  if (asked) await frame.locator('button, [role="button"]').filter({ hasText: /^\s*\d\s*Yes\s*$/ }).first().click({ timeout: 5000 }).catch(() => {});
}

/* Asks the model of the conversation in `frame` to run `cmd`, answers the permission prompt, and returns what the
   command printed, waiting at most `ms`. */
async function run(page, handle, id, frame, cmd, ms = 90000) {
  const file = transcriptOf(handle, id), had = rows(file).length;
  await typeIn(page, frame, fakeModel.COMMAND_REQUEST(cmd));
  const printed = () => {
    const after = rows(file).slice(had);
    const r = after.filter((x) => x.type === 'assistant').map((x) => textOf(x.message && x.message.content)).find((t) => t.startsWith('It printed:'));
    return r ? r.slice('It printed:'.length).trim() : null;
  };
  const end = Date.now() + ms;
  for (;;) {
    const got = printed();
    if (got !== null) return got;
    await yes(frame);
    if (Date.now() > end) throw new Error(`"${cmd.slice(0, 80)}" printed nothing within ${Math.round(ms / 1000)} s`);
    await sleep(500);
  }
}

/* message.py's answer, mapped to an outcome by its first words (messaging.describe). Agent Plus's own refusals, such
   as the limit, have wording of their own. */
const OUTCOMES = [[/^Sent: /, 'submitted'], [/^Not sent yet: /, 'drafted'], [/^Unclear/, 'uncertain'], [/^Not sent: .* is reached on /, 'native'],
  [/^Not sent: .*(?:maxInARow|in a row|found no record|cannot send|does not send|cannot be named|is empty|characters long)/, 'refused'], [/^Not sent: /, 'notReceived']];

/* The address in the sentence src/conversation-messages.js instructionFor() gives a Claude Code sender, with `to` as
   code or as a plain word. */
const NATIVE_SEND = /SendMessage with `?to`? set to ("(?:[^"\\]|\\.)*")/;

async function send(page, handle, fromKey, toKey, text) {
  const id = idOf(fromKey);
  if (!id) throw new Error(`${fromKey} is not a Claude Code conversation`);
  const frame = await front(page, handle, id);
  if (!frame) throw new Error(`the page of ${fromKey} was not found`);
  const script = messageScript(handle);
  if (!script) throw new Error('the work plan plugin\'s message.py is not installed under the shared home');
  const listed = await run(page, handle, id, frame, `${python()} ${quote(script)} list`);
  const entry = listed.split('\n').find((l) => l.includes(`(${toKey})`));
  if (!entry) return { outcome: 'notListed', via: '', reason: listed.slice(0, 400) };
  const native = NATIVE_SEND.exec(entry);
  if (native) {
    const to = JSON.parse(native[1]), file = transcriptOf(handle, id), had = rows(file).length;
    await typeIn(page, frame, fakeModel.PEER_SEND_REQUEST(to, text));
    /* SendMessage can stop for permission as a Bash call does. */
    const result = await until(async () => {
      const r = rows(file).slice(had).find((x) => x.type === 'user' && Array.isArray(x.message && x.message.content)
        && x.message.content.some((b) => b && b.type === 'tool_result'));
      if (r) return r.message.content.find((b) => b && b.type === 'tool_result');
      await yes(frame);
      return null;
    }, 60000, 500);
    log(handle, `SendMessage ${fromKey} -> ${toKey} at ${to}: ${result ? textOf(result.content).slice(0, 200) : 'no result'}`);
    if (!result) return { outcome: 'uncertain', via: CHANNEL, reason: 'SendMessage gave no result within 60 s' };
    return { outcome: result.is_error ? 'notReceived' : 'submitted', via: CHANNEL, reason: textOf(result.content).slice(0, 400) };
  }
  if (!/: send with .*message\.py send --to /.test(entry)) return { outcome: 'notListed', via: '', reason: entry };
  const said = await run(page, handle, id, frame, `${python()} ${quote(script)} send --to ${toKey} <<'EOF'\n${text}\nEOF`);
  const found = OUTCOMES.find(([re]) => re.test(said));
  log(handle, `send ${fromKey} -> ${toKey}: ${said.split('\n')[0].slice(0, 200)}`);
  return { outcome: found ? found[1] : 'uncertain', via: 'generic', reason: said.slice(0, 400) };
}

async function lastReceived(page, handle, key) {
  const frame = await frameOf(page, handle, idOf(key));
  if (!frame) throw new Error(`the page of ${key} was not found`);
  return frame.evaluate(() => {
    const said = (el) => { const c = el ? getComputedStyle(el, '::before').content : ''; return /^".*"$/.test(c) ? JSON.parse(c) : ''; };
    /* Generated content made of quoted strings and attr(), as the supervisor's badge has it (src/page/97-supervisor-rows.js). */
    const drawn = (el) => {
      const c = el ? getComputedStyle(el, '::before').content : '';
      let out = '';
      for (const m of c.matchAll(/"((?:[^"\\]|\\.)*)"|attr\(([\w-]+)\)/g)) out += m[1] !== undefined ? JSON.parse('"' + m[1] + '"') : el.getAttribute(m[2]) || '';
      return out;
    };
    const all = [...document.querySelectorAll('[data-cce-peer-line], [data-cce-peer], [class*="userMessage_"] > [data-cce-sup-head]')];
    const last = all[all.length - 1];
    if (!last) return null;
    if (last.matches('[data-cce-sup-head]')) {
      const row = last.parentElement, head = (last.innerText || '').trim(), whole = (row.innerText || '').trim();
      const badge = [...last.querySelectorAll('[data-cce-sup-full], [data-cce-sup-short]')].find((e) => getComputedStyle(e).display !== 'none');
      return { text: head && whole.startsWith(head) ? whole.slice(head.length).trim() : whole, kind: 'supervisor', label: drawn(badge),
        barColor: getComputedStyle(row).borderLeftColor };
    }
    const head = last.matches('[data-cce-peer-line]') ? last : last.querySelector('[data-cce-peer-head]');
    const row = last.matches('[data-cce-peer-line]') ? last.parentElement : last;
    const name = head && head.querySelector('[data-cce-peer-name]');
    const kind = (last.getAttribute('data-cce-peer-line') || last.getAttribute('data-cce-peer')) === 'supervisor' ? 'supervisor' : 'peer';
    const label = head ? said(head.querySelector('[data-cce-peer-pre]')) + (name ? name.getAttribute('data-cce-peer-title') || '' : '') + said(head.querySelector('[data-cce-peer-post]')) : '';
    const all2 = (row.innerText || '').trim(), headText = head ? (head.innerText || '').trim() : '';
    return { text: headText && all2.startsWith(headText) ? all2.slice(headText.length).trim() : all2, kind, label, barColor: getComputedStyle(row).borderLeftColor };
  });
}

async function draft(page, handle, key) {
  const frame = await frameOf(page, handle, idOf(key));
  if (!frame) throw new Error(`the page of ${key} was not found`);
  return frame.evaluate((sel) => { const b = document.querySelector(sel); return b ? String(b.textContent || '').replace(/\u200b/g, '') : null; }, INPUT);
}

/* `mode` is set on the panel's session, the mode the page reports with a message (src/page/91-answer.js), and
   crossSessionInbound in ~/.claude/settings.json under the shared home; undefined leaves either as it is, null removes
   the setting. */
async function setInbound(handle, key, { mode, crossSessionInbound } = {}) {
  if (crossSessionInbound !== undefined) {
    const file = path.join(handle.home, '.claude', 'settings.json');
    let d = {};
    try { d = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { d = {}; }
    if (crossSessionInbound === null) delete d.crossSessionInbound; else d.crossSessionInbound = crossSessionInbound;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(d, null, 2));
  }
  if (mode !== undefined) {
    const id = idOf(key), page = handle.pages.get(id);
    const frame = page && await frameOf(page, handle, id);
    if (!frame) throw new Error(`the page of ${key} was not found`);
    const was = await frame.evaluate((m) => {
      const send = document.querySelector('button[type="submit"][data-permission-mode]');
      const k = send && Object.keys(send).find((x) => x.startsWith('__reactFiber$'));
      for (let n = k ? send[k] : null, i = 0; n && i < 60; n = n.return, i++) {
        const s = n.memoizedProps && n.memoizedProps.session;
        if (!s || !s.permissionMode) continue;
        const before = s.permissionMode.value;
        s.permissionMode.value = m;
        return before === undefined ? '' : before;
      }
      return null;
    }, mode === 'bypass' ? 'bypassPermissions' : mode === 'default' || !mode ? 'default' : mode);
    if (was === null) throw new Error(`the panel of ${key} has no permission mode to set`);
  }
}

/* The title Agent Plus in the window lists for each key of `list`, and for another agent's conversation the path
   planPathOf() returns. Read while the harness listens for the list, which Agent Plus keeps current only then, and for
   up to 15 seconds until every one is listed. */
async function listedBy(handle, list) {
  return call(handle, `const ext = vscode.extensions.getExtension('xnervwang.agent-plus');
    const ap = ext && (ext.isActive ? ext.exports : await ext.activate()).agentPlus;
    if (!ap || typeof ap.allConversations !== 'function') return {};
    const sub = typeof ap.onDidChangeAllConversations === 'function' ? ap.onDidChangeAllConversations(() => {}) : null;
    const parts = arg.map((k) => { const i = k.indexOf(':'); return i < 0 ? ['claude-code', k] : [k.slice(0, i), k.slice(i + 1)]; });
    const find = () => parts.map(([s, id]) => (ap.allConversations() || []).find((c) => c.sourceId === s && (s === 'claude-code' ? c.sessionId.toLowerCase() === id : c.sessionId === id)));
    let found = find();
    for (let i = 0; i < 30 && found.some((c) => !c); i++) { await new Promise((r) => setTimeout(r, 500)); found = find(); }
    if (sub) sub.dispose();
    const out = {};
    arg.forEach((k, i) => {
      const [s, id] = parts[i], c = found[i];
      let plan = '';
      if (s !== 'claude-code' && typeof ap.planPathOf === 'function') { try { plan = ap.planPathOf(s, id) || ''; } catch (_) { plan = ''; } }
      out[k] = { title: c && typeof c.title === 'string' ? c.title : '', plan };
    });
    return out;`, list);
}

async function supervise(page, handle, supervisorKey, key) {
  const stewards = require('../../src/stewards');
  const keys = require('../../src/steward-keys');
  const dir = path.join(handle.home, '.claude', 'plugins', 'data', require('../../src/plugin-install').DATA_DIR);
  const known = (k) => !!k && (keys.isClaude(k) || keys.allowed(k));
  const sup = keys.managedId(supervisorKey), managed = keys.managedId(key);
  if (!known(sup)) throw new Error(`a supervisor is a Claude Code, Codex or OpenCode conversation, so not ${supervisorKey}`);
  if (!known(managed)) throw new Error(`this extension's supervisors manage Claude Code, Codex and OpenCode conversations, so not ${key}`);
  if (sup === managed) throw new Error(`${supervisorKey} cannot supervise itself`);
  const info = await listedBy(handle, [sup, managed]).catch((e) => { log(handle, `Agent Plus's list was not read: ${(e && e.message) || e}`); return {}; });
  const of = (k) => info[k] || { title: '', plan: '' };
  if (keys.isOther(managed) && !of(managed).plan) log(handle, `Agent Plus gives no plan file for ${key}; its supervisor cannot read its plan`);
  fs.mkdirSync(dir, { recursive: true });
  /* The supervisor's list with key added, the titles the panel shows, and the plan file of each other agent's
     conversation on it. */
  const was = stewards.read(dir)[sup];
  const list = [...new Set((was ? was.manages : []).concat(managed))];
  const names = of(managed).title ? { [managed]: of(managed).title } : {};
  const paths = Object.assign({}, was ? was.paths : {}, of(managed).plan ? { [managed]: of(managed).plan } : {});
  const table = stewards.setManaged(sup, list, names, { dir, paths, title: of(sup).title || (was && was.title) || undefined });
  if (!table[sup] || !table[sup].manages.includes(managed)) throw new Error(`${supervisorKey} could not take ${key}: ${JSON.stringify(table[sup] || null)}`);
  const r = stewards.takeLead(dir, managed, sup);
  log(handle, `supervise ${supervisorKey} over ${key}: ${JSON.stringify(r)}`);
  if (!r || (r.outcome !== 'taken' && r.outcome !== 'lead' && r.lead !== sup)) throw new Error(`could not make ${supervisorKey} lead ${key}: ${JSON.stringify(r)}`);
  /* The window reads the table again at its next pass; Agent Plus's stewardsOf() names the new lead from then on. */
  const m = keys.parse(managed), l = keys.parse(sup);
  const named = await until(() => call(handle, `const ap = vscode.extensions.getExtension('xnervwang.agent-plus').exports.agentPlus;
    return (ap.stewardsOf(arg.m.sourceId, arg.m.sessionId) || []).some((e) => e.lead === true && e.sourceId === arg.l.sourceId
      && (arg.l.sourceId === 'claude-code' ? e.sessionId.toLowerCase() === arg.l.sessionId : e.sessionId === arg.l.sessionId));`, { m, l }, 10000).catch(() => false), 15000, 500);
  if (!named) log(handle, `Agent Plus did not name ${supervisorKey} the lead of ${key} within 15 s`);
}

/* The items for Claude Code conversation `id` in the attention files of Agent Plus's windows under the shared home. */
function attentionOf(handle, id) {
  const dir = path.join(handle.home, '.agent-work-plan', 'attention'), out = [];
  let names = [];
  try { names = fs.readdirSync(dir).filter((n) => n.endsWith('.json')); } catch (_) { return out; }
  for (const n of names) { try { for (const it of JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')).items || []) if (it.sourceId === SOURCE && it.sessionId === id) out.push(it); } catch (_) { /* being replaced */ } }
  return out;
}

async function say(page, handle, key, text) {
  const id = idOf(key);
  if (!id) throw new Error(`${key} is not a Claude Code conversation`);
  const frame = await front(page, handle, id);
  if (!frame) throw new Error(`the page of ${key} was not found`);
  const file = transcriptOf(handle, id), had = rows(file).length, typedAt = Date.now();
  await typeIn(page, frame, text);
  /* The turn is over when the last reply after the message has stop_reason end_turn and nothing more has been written
     for two seconds: a Stop hook that kept the turn going would have written more by then. */
  const end = Date.now() + 150000;
  let seen = -1, still = 0;
  for (;;) {
    const after = rows(file).slice(had);
    /* A message typed while a turn still runs is written as a queued_command attachment rather than a user row. */
    const at = after.findIndex((r) => (r.type === 'user' && !r.isMeta && textOf(r.message && r.message.content).includes(text))
      || (r.type === 'attachment' && r.attachment && r.attachment.type === 'queued_command' && String(r.attachment.prompt || '').includes(text)));
    const replies = at < 0 ? [] : after.slice(at + 1).filter((r) => r.type === 'assistant' && r.message);
    const last = replies[replies.length - 1];
    if (last && last.message.stop_reason === 'end_turn') {
      if (after.length === seen && Date.now() - still >= 2000) {
        const reply = textOf(last.message.content);
        /* Agent Plus counts the turn as the user's once a window's attention file says so. */
        const counted = await until(() => attentionOf(handle, id).some((it) => Number(it.lastUserAt) >= typedAt - 1000 && it.lastTurnByUser !== false),
          Math.max(0, end - Date.now()), 500);
        log(handle, `say ${key}: ${text.slice(0, 120)} -> ${reply.slice(0, 120)}${counted ? '' : '; no attention file carries the time of the message'}`);
        return { reply };
      }
      if (after.length !== seen) { seen = after.length; still = Date.now(); }
    } else { seen = -1; await yes(frame); }
    if (Date.now() > end) throw new Error(`the turn "${text.slice(0, 80)}" began in ${key} did not end within 150 s`);
    await sleep(500);
  }
}

/* Has the model of supervisor `supKey` run the work plan plugin's `script` with `args`, and resolves to what the
   script printed. run() asks for the call by typing a message, since the window
   carries a request out only if the call is in the supervisor's transcript and the user typed the message before it
   (src/relay.js). For another agent's conversation, the script waits up to 110 s for the window's answer. */
async function asSupervisor(page, handle, supKey, script, args, input) {
  const id = idOf(supKey);
  if (!id) throw new Error(`${supKey} is not a Claude Code conversation`);
  const file = pluginScript(handle, script);
  if (!file) throw new Error(`the work plan plugin's ${script} is not installed under the shared home`);
  const frame = await front(page, handle, id);
  if (!frame) throw new Error(`the page of ${supKey} was not found`);
  /* Flags such as --take stay unquoted: the window looks for each one as a word of its own in the command line. */
  const line = `${python()} ${quote(file)} ${args.map((a) => (/^--[a-z-]+$/.test(a) ? a : quote(String(a)))).join(' ')}` + (input ? ` <<'EOF'\n${input}\nEOF` : '');
  /* Claude Code puts "Exit code 1" before the output of a command that failed. */
  const said = (await run(page, handle, id, frame, line, 170000)).replace(/^Exit code \d+\n/, '');
  log(handle, `${script} ${args.join(' ')} in ${supKey}: ${said.split('\n')[0].slice(0, 200)}`);
  return said;
}

async function manage(page, handle, supKey, key, op) {
  if (!['take', 'drop', 'all', 'new'].includes(op)) throw new Error(`manage: op is take, drop, all or new, not ${JSON.stringify(op)}`);
  return asSupervisor(page, handle, supKey, 'steward-relay.py', [`--${op}`, key]);
}
const relay = (page, handle, supKey, key, text) => asSupervisor(page, handle, supKey, 'steward-relay.py', [key], text);
const peek = (page, handle, supKey, key) => asSupervisor(page, handle, supKey, 'steward-peek.py', [key]);

const NOTICE_START = /(?:^|\n)((?:Supervisor notice from |Handoff from )[\s\S]*)/;

/* The newest notice or hand-off to supervisor `supKey`, from its first line on. Claude Code Plus posts both to the
   conversation's inbox. Claude Code records a message from the inbox in the transcript as a queued message, or as a user
   row in which it follows a line of Claude Code's own. Native Windows has no such inbox. */
async function lastNotice(page, handle, supKey) {
  const id = idOf(supKey);
  if (!id) throw new Error(`${supKey} is not a Claude Code conversation`);
  const all = rows(transcriptOf(handle, id));
  for (let i = all.length - 1; i >= 0; i--) {
    const r = all[i];
    const c = r.type === 'queue-operation' ? r.content : r.type === 'user' && !r.isMeta && r.message ? r.message.content
      : r.type === 'attachment' && r.attachment && r.attachment.type === 'queued_command' ? r.attachment.prompt : '';
    const m = NOTICE_START.exec(textOf(c));
    if (m) return m[1].replace(/\n?<\/cross-session-message>\s*$/, '').trim();
  }
  return null;
}

/* Conversation `id` as the attention files of Agent Plus's windows report it (Agent Plus's docs/protocol.md,
   Notifications, Shared): `permission` is true when a window has it waiting on a permission prompt, and `busy` when a
   window has it working or waiting. allConversations() leaves both out. */
const reported = (handle, id) => {
  const items = attentionOf(handle, id);
  return { items: items.map((it) => ({ state: it.state, activity: it.activity, waitingFor: it.waitingFor || null })),
    permission: items.some((it) => it.activity === 'waiting' && !!it.waitingFor && it.waitingFor.kind === 'permission'),
    busy: items.some((it) => it.activity === 'working' || it.activity === 'waiting' || it.state === 'working' || it.state === 'prompt') };
};

const ASKED = /Allow this [\w ]+\?/;
/* Claude Code asks before it runs this command; it runs a read-only one such as echo without asking. */
const HOLD = () => `${python()} -c "print('waiting for approval')"`;

/* The model of conversation `key` asks to run a Bash command, and the permission prompt for it stays open; the window
   starts conversations in the default mode. Resolves once Agent Plus reports the conversation as waiting on a
   permission. */
async function waitOnPermission(page, handle, key) {
  const id = idOf(key);
  if (!id) throw new Error(`${key} is not a Claude Code conversation`);
  const frame = await front(page, handle, id);
  if (!frame) throw new Error(`the page of ${key} was not found`);
  (handle.held || (handle.held = new Map())).set(id, rows(transcriptOf(handle, id)).length);
  await typeIn(page, frame, fakeModel.COMMAND_REQUEST(HOLD()));
  const shown = await until(() => frame.evaluate((re) => new RegExp(re).test(document.body.innerText), ASKED.source).catch(() => false), 60000, 500);
  if (!shown) throw new Error(`${key} showed no permission prompt within 60 s`);
  const listed = await until(() => reported(handle, id).permission, 85000, 500);
  log(handle, `waitOnPermission ${key}: ${JSON.stringify(reported(handle, id).items)}`);
  if (!listed) throw new Error(`Agent Plus did not report ${key} as waiting on a permission within 85 s: ${JSON.stringify(reported(handle, id).items)}`);
}

/* Clicks No on the prompt waitOnPermission() left open, which denies the call and ends the turn; if the button is
   not there, Escape in the page stops the turn. Resolves once the transcript has the denied call's result and Agent Plus reports
   the conversation as neither working nor waiting. */
async function endPermission(page, handle, key) {
  const id = idOf(key);
  if (!id) throw new Error(`${key} is not a Claude Code conversation`);
  const frame = await front(page, handle, id);
  if (!frame) throw new Error(`the page of ${key} was not found`);
  const file = transcriptOf(handle, id), had = handle.held && handle.held.has(id) ? handle.held.get(id) : rows(file).length;
  const asked = () => frame.evaluate((re) => new RegExp(re).test(document.body.innerText), ASKED.source).catch(() => false);
  const no = frame.locator('button, [role="button"]').filter({ hasText: /^\s*\d\s*No\s*$/ }).first();
  for (let i = 0; i < 3 && await asked(); i++) {
    await no.click({ timeout: 5000 }).catch(() => {});
    await until(async () => !(await asked()), 3000, 300);
  }
  if (await asked()) {
    await frame.locator(INPUT).first().click().catch(() => {});
    await page.keyboard.press('Escape');
  }
  const answered = await until(() => rows(file).slice(had).some((r) => r.type === 'user' && Array.isArray(r.message && r.message.content)
    && r.message.content.some((b) => b && b.type === 'tool_result')), 30000, 500);
  const over = await until(async () => !reported(handle, id).busy && !(await asked()), 80000, 500);
  if (handle.held) handle.held.delete(id);
  const items = JSON.stringify(reported(handle, id).items);
  log(handle, `endPermission ${key}: ${answered ? 'the call was answered' : 'no answer to the call in the transcript'}; ${items}`);
  if (!answered || !over) throw new Error(`the turn of ${key} did not end after its permission prompt was denied: ${answered ? '' : 'no result for the call; '}${items}`);
}

module.exports = { extensions, start, settings, stop, attach, supervise, say, open, send, lastReceived, draft, setInbound, manage, relay, peek, lastNotice,
  waitOnPermission, endPermission, supervisesAnyAgent: true, refusesBareIds: true, SOURCE, CHANNEL, NATIVE_SEND };
