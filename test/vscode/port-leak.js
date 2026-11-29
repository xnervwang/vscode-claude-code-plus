// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * On macOS, how many Mach ports the renderer that holds the Claude Code panels gains while the panels sit open. Chromium
 * on macOS keeps a port for every SVG image it decodes from a new address, and a renderer that reaches the system's limit
 * is killed, leaving every panel blank; a page script that loads such an image over and over gets there within a day.
 * macOS only, in CI (.github/workflows/vscode.yml).
 *
 *   node test/vscode/port-leak.js <.vsix> <Agent Plus .vsix> --out <dir> [--minutes N] [--panels N] [--long N] [--busy N]
 *     [--max-gain N]
 *
 * Every 30 seconds it writes each renderer's port count, memory and CPU time (top), and at the start and the end the
 * kinds of port the busiest renderer holds (lsmp), both read with sudo; with it, how many SVG images each panel has
 * loaded so far, from the panel's resource timings. At the end, every heartbeat a panel sent, from Claude Code's log.
 *
 * --long N makes N of the conversations long: hundreds of turns, with code blocks and Bash calls. --busy N puts N
 * `claude --bg` sessions in ~/.claude/jobs and adds to each one's tokens every 3 to 5 seconds, now and then changing
 * its detail; the first three are launched from the first three of the extra conversations, the rest from none.
 * --max-gain N fails the run when the renderer holding the panels has more than N ports more at the last sample than
 * at the first.
 */
const cp = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { cleanEnv } = require('./lib/env');
const win = require('./lib/window');
const fakeHome = require('./lib/fake-home');
const fakeModel = require('./lib/fake-model');

const args = process.argv.slice(2);
const flag = (name, d) => { const i = args.indexOf(name); if (i < 0) return d; const v = args[i + 1]; args.splice(i, 2); return v; };
const OUT = path.resolve(flag('--out', 'port-leak-out'));
const MINUTES = Number(flag('--minutes', '10'));
const PANELS = Number(flag('--panels', '14'));
const LONG = Number(flag('--long', '0'));
const BUSY = Number(flag('--busy', '0'));
const MAX_GAIN_ARG = flag('--max-gain', '');
const MAX_GAIN = MAX_GAIN_ARG === '' ? null : Number(MAX_GAIN_ARG);
const [VSIX, CORE] = args;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });
const log = (...a) => { const l = `[${new Date().toISOString()}] ${a.join(' ')}`; console.log(l); fs.appendFileSync(path.join(OUT, 'driver.log'), l + '\n'); };

function writeSettings(user, model, key) {
  fs.mkdirSync(path.join(user, 'User'), { recursive: true });
  fs.writeFileSync(path.join(user, 'User', 'settings.json'), JSON.stringify({
    'telemetry.telemetryLevel': 'off', 'extensions.autoUpdate': false, 'extensions.autoCheckUpdates': false, 'update.mode': 'none',
    'workbench.startupEditor': 'none', 'workbench.tips.enabled': false, 'security.workspace.trust.enabled': false, 'window.restoreWindows': 'none',
    'workbench.colorTheme': 'Default Dark Modern', 'chat.disableAIFeatures': true, 'git.enabled': false,
    'window.dialogStyle': 'custom', 'workbench.editor.wrapTabs': true,
    'claudeCode.initialPermissionMode': 'default', 'claudeCode.disableLoginPrompt': true, 'claudeCode.hideOnboarding': true,
    'claudeCode.environmentVariables': [
      { name: 'ANTHROPIC_BASE_URL', value: model.url }, { name: 'ANTHROPIC_API_KEY', value: key },
      { name: 'CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC', value: '1' }, { name: 'DISABLE_AUTOUPDATER', value: '1' }],
    'agentPlus.webviewRequestLimit': 'leave',
  }, null, 2));
}

/* Extra conversations for the folder. Each of the user's messages names its conversation (conv-NN), so that a panel can
   be told by any message it shows. The first `long` of them have hundreds of turns, with a code block in every third reply. */
const CODE = '\n\n```js\nfunction importBatch(rows) {\n  const ok = rows.filter((r) => schema.check(r));\n  return staging.write(ok);\n}\n```\n';
function moreThreads(n, long) {
  const out = [];
  for (let k = 0; k < n; k++) {
    const turns = [];
    const count = k < long ? 450 : 30;
    for (let t = 0; t < count; t++) turns.push([`conv-${String(k + 1).padStart(2, '0')}: Question ${t + 1}: what does step ${t + 1} of the import do?`,
      `Step ${t + 1} reads the next batch, checks each row against the schema, and writes the rows that pass to the staging table. `
      + 'Rows that fail go to the rejects file with the reason, and the batch is retried once when the database times out.'
      + (t % 3 === 0 ? CODE : '')]);
    out.push({ id: `7d1f3c2a-4b5e-4f60-8a71-${String(900000000000 + k)}`, title: `Imported batch question ${k + 1}`, days: 0, turns });
  }
  return out;
}
/* Bash calls at the end of a conversation's transcript, each with its output. */
function toolCalls(file, thread, cwd, n) {
  for (let i = 0; i < n; i++) {
    const uuid = `${thread.id.slice(0, 24)}${String(700000 + i).padStart(12, '0')}`;
    const done = fakeHome.appendToolCall(file, { sessionId: thread.id, cwd, uuid, toolId: `toolu_fake_${thread.id.slice(-4)}_${i}`,
      command: `npm test -- --grep "import step ${i + 1}"`, description: `Run the tests of import step ${i + 1}` });
    done(`> import@1.0.0 test\n\n  import step ${i + 1}\n    ok reads the batch\n    ok writes the rows that pass\n\n  2 passing (41ms)\n`);
  }
}

/* Background sessions under ~/.claude/jobs, as `claude --bg` writes them, kept busy: tokens go up by a few hundred every
   3 to 5 seconds and the detail changes now and then. The first `linked` are launched from those conversations: a Bash
   call `claude --bg ...` in each transcript, answered "backgrounded · <id>". */
function busyJobs(home, n, linked, cwd) {
  const dir = path.join(home, '.claude', 'jobs');
  fs.mkdirSync(dir, { recursive: true });
  const jobs = [];
  for (let i = 0; i < n; i++) {
    const id = (0x1a2b3c00 + i).toString(16);
    const sessionId = `5e550000-0000-4000-8000-${String(100000000000 + i)}`;
    const job = { id, file: path.join(dir, id, 'state.json'), tokens: 2000 + i * 3000, n: 0, next: 0,
      d: { name: `nightly-check-${i + 1}`, sessionId, state: 'working', detail: 'Reading the batch', intent: `Run the nightly import check ${i + 1}`,
        createdAt: new Date(Date.now() - 60000).toISOString(), tokens: 0 } };
    fs.mkdirSync(path.dirname(job.file), { recursive: true });
    jobs.push(job);
  }
  linked.forEach((l, i) => {
    if (!jobs[i]) return;
    const uuid = `${l.thread.id.slice(0, 24)}${String(800000).padStart(12, '0')}`;
    const done = fakeHome.appendToolCall(l.file, { sessionId: l.thread.id, cwd, uuid, toolId: `toolu_fake_bg_${i}`,
      command: `claude --bg "Run the nightly import check ${i + 1}"`, description: 'Run the nightly check in the background' });
    done(`backgrounded · ${jobs[i].id}\n  claude attach ${jobs[i].id}\n  claude logs ${jobs[i].id}\n  claude stop ${jobs[i].id}\n`);
    jobs[i].linked = l.thread.id;
  });
  const write = (j) => {
    j.d.tokens = j.tokens;
    const tmp = j.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(j.d));
    fs.renameSync(tmp, j.file);
  };
  for (const j of jobs) write(j);
  const DETAILS = ['Reading the batch', 'Checking rows against the schema', 'Writing the rows that pass', 'Retrying a timed-out batch'];
  const timer = setInterval(() => {
    const now = Date.now();
    for (const j of jobs) {
      if (now < j.next) continue;
      j.next = now + 3000 + Math.floor(Math.random() * 2000);
      j.tokens += 200 + Math.floor(Math.random() * 400);
      if (Math.random() < 0.15) j.d.detail = DETAILS[++j.n % DETAILS.length];
      try { write(j); } catch (_) { /* next time */ }
    }
  }, 1000);
  return { jobs, stop: () => clearInterval(timer) };
}

/* Every heartbeat in Claude Code's logs under `user`: when, and its figures (requestId of a cce_alive). */
function heartbeats(user) {
  const out = [];
  const walk = (d) => { let n = []; try { n = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return []; }
    return n.flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])); };
  for (const f of walk(path.join(user, 'logs')).filter((x) => /Claude VSCode.*\.log$/.test(x))) {
    for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
      const m = /^(\S+ \S+) .*Received message from webview: (\{"type":"cce_alive".*\})\s*$/.exec(line);
      if (!m) continue;
      let r = {};
      try { r = JSON.parse(m[2]); } catch (_) { continue; }
      const fig = {};
      for (const [, k, v] of String(r.requestId || '').matchAll(/(\w+)=(\d+)/g)) if (!(k in fig)) fig[k] = Number(v);
      out.push({ at: m[1], text: r.requestId || '', ...fig });
    }
  }
  return out.sort((a, b) => (a.at < b.at ? -1 : 1));
}

/* Every descendant of `root` as { pid, args }. */
function descendants(root) {
  const r = cp.spawnSync('ps', ['-axo', 'pid=,ppid=,args='], { encoding: 'utf8' });
  const rows = (r.stdout || '').split('\n').map((l) => /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(l)).filter(Boolean)
    .map((m) => ({ pid: Number(m[1]), ppid: Number(m[2]), args: m[3] }));
  const kids = {};
  for (const x of rows) (kids[x.ppid] = kids[x.ppid] || []).push(x);
  const out = [], stack = [root];
  while (stack.length) for (const k of kids[stack.pop()] || []) { out.push(k); stack.push(k.pid); }
  return out;
}
/* Port count, memory and CPU time of `pid`, from top run with sudo. */
function topOf(pid) {
  const r = cp.spawnSync('sudo', ['-n', 'top', '-l', '1', '-pid', String(pid), '-stats', 'pid,ports,mem,time'], { encoding: 'utf8' });
  const line = (r.stdout || '').trim().split('\n').pop() || '';
  const f = line.trim().split(/\s+/);
  return f[0] === String(pid) ? { ports: Number(f[1].replace(/\D.*$/, '')), mem: f[2], time: f[3] } : null;
}
/* The kinds of port `pid` holds, from lsmp, as { kind: count }, and the raw listing. */
function kindsOf(pid) {
  const r = cp.spawnSync('sudo', ['-n', 'lsmp', '-p', String(pid)], { encoding: 'utf8', maxBuffer: 256 << 20 });
  const text = r.stdout || '';
  const kinds = {};
  for (const l of text.split('\n')) {
    if (!/^\s*0x[0-9a-f]+/.test(l)) continue;
    const m = /\(([^)]+)\)\s*$/.exec(l) || /\s(\S+)\s*$/.exec(l);
    const k = (m && m[1]) || '?';
    kinds[k] = (kinds[k] || 0) + 1;
  }
  return { kinds, text };
}

(async () => {
  if (process.platform !== 'darwin' || process.env.CI !== 'true') throw new Error('runs only on macOS in CI');
  const te = require('@vscode/test-electron');
  const playwright = require('playwright-core');
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(process.env.RUNNER_TEMP || os.tmpdir(), 'ccp-leak-')));
  const p = { exts: path.join(root, 'exts'), user: path.join(root, 'user'), folder: path.join(root, 'ws'), control: path.join(root, 'ctl'), home: path.join(root, 'home') };
  for (const d of Object.values(p)) fs.mkdirSync(d, { recursive: true });
  const env = cleanEnv(root);
  const exe = await te.downloadAndUnzipVSCode({ version: 'stable', cachePath: path.join(root, 'vscode') });
  const tool = te.resolveCliArgsFromVSCodeExecutablePath(exe, { reuseMachineInstall: true })[0];
  const profile = [`--extensions-dir=${p.exts}`, `--user-data-dir=${p.user}`];
  const claude = process.env.CLAUDE_CODE_PLUS_UI_CLAUDE_CODE ? `anthropic.claude-code@${process.env.CLAUDE_CODE_PLUS_UI_CLAUDE_CODE}` : 'anthropic.claude-code';
  for (const ext of [claude, path.resolve(CORE), path.resolve(VSIX)]) {
    const r = cp.spawnSync(tool, ['--install-extension', ext, ...profile], { env, encoding: 'utf8' });
    log(`install ${ext}: ${r.status}`);
    if (r.status !== 0) throw new Error(`${r.stdout}${r.stderr}`);
  }
  const model = await fakeModel.start();
  const made = fakeHome.write(p.home, { folder: p.folder });
  const extra = fakeHome.writeThreads(p.home, p.folder, moreThreads(Math.max(0, PANELS - made.threads.length), LONG));
  const fileOf = (t) => path.join(p.home, '.claude', 'projects', fakeHome.folderName(p.folder), `${t.id}.jsonl`);
  for (const t of extra.slice(0, LONG)) toolCalls(fileOf(t), t, p.folder, 120);
  const busy = BUSY ? busyJobs(p.home, BUSY, extra.slice(0, 3).map((t) => ({ thread: t, file: fileOf(t) })), p.folder) : null;
  if (busy) log(`busy: ${busy.jobs.length} background sessions, linked to ${busy.jobs.filter((j) => j.linked).map((j) => j.linked).join(', ')}`);
  fs.writeFileSync(path.join(p.folder, 'notes.txt'), 'notes\n');
  writeSettings(p.user, model, fakeHome.KEY);
  const ids = [...made.threads, ...extra].map((t) => t.id).slice(0, PANELS);

  const w = await win.open({ exe, profile: p, env, playwright, log: path.join(OUT, 'vscode.log') });
  await w.hostUp();
  {
    const ok = await win.until(async () => {
      const s = await w.call(`const mine = vscode.extensions.getExtension('xnervwang.claude-code-plus'), cc = vscode.extensions.getExtension('anthropic.claude-code');
        if (!mine || !cc) return null; const A = require(require('path').join(mine.extensionPath, 'src', 'adapters'));
        return A.map((a) => a.status(cc.extensionPath));`);
      return s && s.every((x) => x === 'patched') && s;
    }, 120000, 1000);
    log(`patched: ${JSON.stringify(ok)}`);
    await w.reload();
    await sleep(5000);
  }
  for (const id of ids) {
    try {
      await w.call('await vscode.commands.executeCommand("claude-vscode.editor.open", arg, undefined, undefined, undefined, undefined, { programmatic: "pin-to-panel" }); return true;', id, 120000);
    } catch (e) { log(`open ${id} failed: ${e.message}`); }
    await sleep(3000);
  }
  const tabs = await w.call('return vscode.window.tabGroups.all.flatMap((g) => g.tabs.map((t) => (t.input && t.input.viewType) || ""));');
  log(`${tabs.filter((v) => /claude/i.test(v)).length} Claude Code tabs of ${tabs.length}`);
  log('settling 60 s');
  await sleep(60000);

  const renderers = () => descendants(w.proc.pid).filter((x) => /--type=renderer/.test(x.args));
  const pageState = async () => {
    let frames = 0, hidden = 0, injected = 0;
    const svgs = {};
    for (const f of w.page.frames()) {
      if (!/^vscode-webview:/.test(f.url())) continue;
      try {
        const r = await f.evaluate(() => {
          const mine = document.querySelectorAll('[class*="userMessage_"]');
          const conv = (/\bconv-(\d+)\b/.exec(mine.length ? mine[mine.length - 1].textContent || '' : '') || [])[1] || '';
          const svgs = performance.getEntriesByType('resource').filter((e) => /\.svg(\?|$)/.test(String(e.name))).length;
          return { panel: !!document.querySelector('#root'), hidden: document.hidden === true, injected: typeof window.__ccpStats === 'function', conv, svgs };
        });
        if (r.panel) {
          frames++; if (r.hidden) hidden++; if (r.injected) injected++;
          const key = r.conv ? `conv-${r.conv}` : `other-${frames}`;
          svgs[key] = r.svgs;
        }
      } catch (_) { /* detached */ }
    }
    return { frames, hidden, injected, svgs };
  };
  const first = renderers().map((x) => ({ pid: x.pid, ...topOf(x.pid) }));
  const busiest = first.filter((x) => x.ports).sort((a, b) => b.ports - a.ports)[0];
  log(`renderers ${JSON.stringify(first)}; watching ${busiest && busiest.pid} most closely`);
  if (busiest) {
    const k = kindsOf(busiest.pid);
    fs.writeFileSync(path.join(OUT, 'lsmp-start.txt'), k.text);
    log(`lsmp start: ${JSON.stringify(k.kinds)}`);
  }
  let firstPorts = null, lastPorts = null;
  const end = Date.now() + MINUTES * 60000;
  while (Date.now() <= end) {
    const at = new Date().toISOString();
    const per = renderers().map((x) => ({ pid: x.pid, ...topOf(x.pid) }));
    const mine = busiest && per.find((x) => x.pid === busiest.pid);
    if (mine && mine.ports) { if (firstPorts === null) firstPorts = mine.ports; lastPorts = mine.ports; }
    const st = await pageState();
    const row = { at, per, ...st };
    fs.appendFileSync(path.join(OUT, 'samples.jsonl'), JSON.stringify(row) + '\n');
    log(`${per.map((x) => `${x.pid}:${x.ports}p/${x.mem}/${x.time}`).join(' ')} panels=${st.frames} hidden=${st.hidden} injected=${st.injected}`);
    await sleep(30000);
  }
  if (busiest) {
    const k = kindsOf(busiest.pid);
    fs.writeFileSync(path.join(OUT, 'lsmp-end.txt'), k.text);
    log(`lsmp end: ${JSON.stringify(k.kinds)}`);
  }
  const beats = heartbeats(p.user);
  fs.writeFileSync(path.join(OUT, 'heartbeats.jsonl'), beats.map((b) => JSON.stringify(b)).join('\n') + '\n');
  const tally = (key) => JSON.stringify(beats.reduce((c, b) => { const k = b[key] === undefined ? 'none' : b[key]; c[k] = (c[k] || 0) + 1; return c; }, {}));
  log(`${beats.length} heartbeats; asks per heartbeat: ${tally('probes')}; revisions heard per heartbeat: ${tally('revs')}`);
  if (busy) busy.stop();
  await w.close();
  await model.close();
  const gain = firstPorts === null ? null : lastPorts - firstPorts;
  log(`the panels' renderer: ${firstPorts} ports at the first sample, ${lastPorts} at the last, ${gain === null ? 'no reading' : (gain >= 0 ? '+' : '') + gain}`);
  if (MAX_GAIN !== null && (gain === null || gain > MAX_GAIN)) {
    log(`FAIL  the renderer holding the panels gained ${gain === null ? 'an unknown number of' : gain} ports in ${MINUTES} minutes, more than ${MAX_GAIN}`);
    process.exitCode = 1;
  }
  log('done');
})().catch((e) => { log('ERROR ' + (e && e.stack || e)); process.exitCode = 1; });
