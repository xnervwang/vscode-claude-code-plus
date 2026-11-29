// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * A diagnostic, not a test: how many Mach ports the renderer that holds the Claude Code panels gains while the panels
 * sit idle, with one variant of the page's revision poll (src/page/05-page-setup.js) in place. macOS only, in CI.
 *
 *   node test/vscode/port-leak.js <.vsix> <Agent Plus .vsix> <variant> --out <dir> [--minutes N] [--panels N]
 *
 * Variants, each run every POLL_MS by the page's own interval:
 *   A  the poll as it is: an image through the webview's service worker, decoded, and the previous address deleted from
 *      the editor's Cache Storage
 *   B  nothing
 *   C  fetch() of the same address through the service worker, its body read to the end; no image, no delete
 *   D  an image decoded from a new data: address; no request, no delete
 *   E  a delete from Cache Storage of a new address; no request, no image
 *   G  the image through the service worker as in A, without the delete
 *   H  fetch() through the service worker as in C, then the address deleted from Cache Storage
 *   P  an image decoded from a new data: address as in D, a BMP rather than an SVG
 *   N  this extension not installed
 *
 * Every 30 seconds it writes each renderer's port count, memory and CPU time (top), and at the start and the end the
 * kinds of port the busiest renderer holds (lsmp), both read with sudo.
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
const [VSIX, CORE, VARIANT] = args;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });
const log = (...a) => { const l = `[${new Date().toISOString()}] ${a.join(' ')}`; console.log(l); fs.appendFileSync(path.join(OUT, 'driver.log'), l + '\n'); };

/* The line each variant puts at the start of the poll, after its check that the page knows where its files are. */
const FETCH = "fetch(base + LIVE_REV + '?t=' + Date.now()).then(function(r){ return r.arrayBuffer(); }).then(null, function(){})";
const VARIANTS = {
  A: null,
  B: 'return;',
  C: `try { ${FETCH}; } catch (e) {} return;`,
  D: "try { var dd = new Image(); dd.src = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"' + (Date.now() % 997 + 1) + '\" height=\"1\"></svg>'); } catch (e) {} return;",
  E: "try { withCaches(function(cache){ return cache['delete'](base + LIVE_REV + '?t=' + Date.now()); }); } catch (e) {} return;",
  G: 'NO_FORGET',
  H: `try { var hu = base + LIVE_REV + '?t=' + Date.now(); fetch(hu).then(function(r){ return r.arrayBuffer(); }).then(function(){ withCaches(function(cache){ return cache['delete'](hu); }); }, function(){}); } catch (e) {} return;`,
  P: "try { var pw = Date.now() % 997 + 1, rs = (pw * 3 + 3) & ~3, sz = 54 + rs, pb = new Uint8Array(sz), dv = new DataView(pb.buffer); "
    + "pb[0] = 66; pb[1] = 77; dv.setUint32(2, sz, true); dv.setUint32(10, 54, true); dv.setUint32(14, 40, true); dv.setInt32(18, pw, true); "
    + "dv.setInt32(22, 1, true); dv.setUint16(26, 1, true); dv.setUint16(28, 24, true); dv.setUint32(34, rs, true); "
    + "var ps = ''; for (var q = 0; q < sz; q++) ps += String.fromCharCode(pb[q]); var pi = new Image(); pi.src = 'data:image/bmp;base64,' + btoa(ps); } catch (e) {} return;",
  N: null,
};

function variantPage(file, v) {
  let text = fs.readFileSync(file, 'utf8');
  const at = '    if (!base) return;\n';
  const i = text.indexOf('  var probe = function(){\n');
  if (i < 0 || text.indexOf(at, i) < 0) throw new Error('the poll is not where this script expects it');
  if (v === 'NO_FORGET') {
    const f = text.indexOf('    forget(lastProbeUrl);\n', i);
    if (f < 0) throw new Error('the poll has no delete to take out');
    text = text.slice(0, f) + text.slice(f + '    forget(lastProbeUrl);\n'.length);
  } else if (v) {
    const j = text.indexOf(at, i) + at.length;
    text = text.slice(0, j) + `    ${v}\n` + text.slice(j);
  }
  fs.writeFileSync(file, text);
}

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

/* Extra conversations for the folder, each with enough turns to give its panel a page of messages. */
function moreThreads(n) {
  const out = [];
  for (let k = 0; k < n; k++) {
    const turns = [];
    for (let t = 0; t < 30; t++) turns.push([`Question ${t + 1} of conversation ${k + 1}: what does step ${t + 1} of the import do?`,
      `Step ${t + 1} reads the next batch, checks each row against the schema, and writes the rows that pass to the staging table. `
      + 'Rows that fail go to the rejects file with the reason, and the batch is retried once when the database times out.']);
    out.push({ id: `7d1f3c2a-4b5e-4f60-8a71-${String(900000000000 + k)}`, title: `Imported batch question ${k + 1}`, days: 0, turns });
  }
  return out;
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
  if (!(VARIANT in VARIANTS)) throw new Error(`variant ${VARIANT} is not one of ${Object.keys(VARIANTS).join(' ')}`);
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
  for (const ext of [claude, path.resolve(CORE), VARIANT === 'N' ? null : path.resolve(VSIX)].filter(Boolean)) {
    const r = cp.spawnSync(tool, ['--install-extension', ext, ...profile], { env, encoding: 'utf8' });
    log(`install ${ext}: ${r.status}`);
    if (r.status !== 0) throw new Error(`${r.stdout}${r.stderr}`);
  }
  if (VARIANT !== 'N') {
    const mine = fs.readdirSync(p.exts).find((d) => d.startsWith('xnervwang.claude-code-plus-'));
    variantPage(path.join(p.exts, mine, 'src', 'page', '05-page-setup.js'), VARIANTS[VARIANT]);
    log(`variant ${VARIANT} written into ${mine}`);
  }
  const model = await fakeModel.start();
  const made = fakeHome.write(p.home, { folder: p.folder });
  const extra = fakeHome.writeThreads(p.home, p.folder, moreThreads(Math.max(0, PANELS - made.threads.length)));
  fs.writeFileSync(path.join(p.folder, 'notes.txt'), 'notes\n');
  writeSettings(p.user, model, fakeHome.KEY);
  const ids = [...made.threads, ...extra].map((t) => t.id).slice(0, PANELS);

  const w = await win.open({ exe, profile: p, env, playwright, log: path.join(OUT, 'vscode.log') });
  await w.hostUp();
  if (VARIANT !== 'N') {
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
    for (const f of w.page.frames()) {
      if (!/^vscode-webview:/.test(f.url())) continue;
      try {
        const r = await f.evaluate(() => ({ panel: !!document.querySelector('#root'), hidden: document.hidden === true, injected: typeof window.__ccpStats === 'function' }));
        if (r.panel) { frames++; if (r.hidden) hidden++; if (r.injected) injected++; }
      } catch (_) { /* detached */ }
    }
    return { frames, hidden, injected };
  };
  const first = renderers().map((x) => ({ pid: x.pid, ...topOf(x.pid) }));
  const busiest = first.filter((x) => x.ports).sort((a, b) => b.ports - a.ports)[0];
  log(`renderers ${JSON.stringify(first)}; watching ${busiest && busiest.pid} most closely`);
  if (busiest) {
    const k = kindsOf(busiest.pid);
    fs.writeFileSync(path.join(OUT, 'lsmp-start.txt'), k.text);
    log(`lsmp start: ${JSON.stringify(k.kinds)}`);
  }
  const end = Date.now() + MINUTES * 60000;
  while (Date.now() <= end) {
    const at = new Date().toISOString();
    const per = renderers().map((x) => ({ pid: x.pid, ...topOf(x.pid) }));
    const st = await pageState();
    const row = { at, variant: VARIANT, per, ...st };
    fs.appendFileSync(path.join(OUT, 'samples.jsonl'), JSON.stringify(row) + '\n');
    log(`${per.map((x) => `${x.pid}:${x.ports}p/${x.mem}/${x.time}`).join(' ')} panels=${st.frames} hidden=${st.hidden} injected=${st.injected}`);
    await sleep(30000);
  }
  if (busiest) {
    const k = kindsOf(busiest.pid);
    fs.writeFileSync(path.join(OUT, 'lsmp-end.txt'), k.text);
    log(`lsmp end: ${JSON.stringify(k.kinds)}`);
  }
  await w.close();
  await model.close();
  log('done');
})().catch((e) => { log('ERROR ' + (e && e.stack || e)); process.exitCode = 1; });
