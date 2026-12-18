// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * The way a user moves to this release, in a VS Code of its own:
 *
 *   node test/vscode/switch/run.js --shell <.vsix> --out <dir> [--claude <version>] [--from <version>] [--manage]
 *                                  [--upgrade-claude] [--unpin-claude] [--tower <.vsix>]
 *
 *   1. Installs Claude Code <version> (with "latest", the newest one by its id, which leaves it unpinned the way an
 *      install from the Extensions view does) and the last full release of Claude Code Plus (--from, 1.34.1 by default) from the
 *      Visual Studio Marketplace, which brings Agent Plus in as its dependency. Writes two made-up conversations.
 *   2. Starts a window, waits until that release has patched Claude Code and registered its plugin, opens the Claude
 *      Code panel once and writes a work plan for each conversation with the plugin's own plan-row.py. With --manage it
 *      also manages Claude Code's updates, which pins Claude Code. Closes the window and takes a digest of the data.
 *   3. With --upgrade-claude, installs the newest Claude Code beside the patched one, as an automatic update would.
 *   4. Installs this release from --shell; VS Code installs Agent Tower from the marketplace as its dependency, unless
 *      --tower gives a .vsix of it to install first. Starts a window and waits.
 *   5. Checks: Agent Tower is installed; Claude Code's files are the ones its package ships; Claude Code's records hold
 *      no registration of the plugin; the pin is off; the data of step 2 is unchanged; Agent Tower has the plans. Writes
 *      down every notification and where it came from.
 *   6. Uninstalls this release, starts a window, opens the Claude Code panel and an Agent Tower conversation, and writes
 *      down the notifications and the errors in the extension host's log.
 *
 * Everything is under --out: VS Code's user data and extensions folders, HOME and CLAUDE_CONFIG_DIR. result.json says
 * what each check found; result/ holds it with the screenshots and notifications, small enough to copy back. Needs
 * @vscode/test-electron and playwright-core, and a display (xvfb-run on Linux).
 */
const cp = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const flag = (name, def = '') => { const i = args.indexOf(name); return i < 0 ? def : args[i + 1]; };
const has = (name) => args.includes(name);
const SHELL = path.resolve(flag('--shell'));
const OUT = path.resolve(flag('--out', 'switch-out'));
const CLAUDE_VERSION = flag('--claude', '2.1.346');
const FROM = flag('--from', '1.34.1');
const TOWER = flag('--tower') ? path.resolve(flag('--tower')) : '';
const MANAGE = has('--manage');
const UPGRADE = has('--upgrade-claude');
/* VS Code pins an extension installed from a .vsix file; this takes that pin off, as for an install from the Extensions
   view, so that managing Claude Code's updates (--manage) pins it and records the pin. */
const UNPIN = has('--unpin-claude');
const IDS = { plus: 'xnervwang.claude-code-plus', claude: 'anthropic.claude-code', tower: 'xnervwang.agent-tower' };
/* Claude Code ships a build per platform, with its command-line program inside. */
const PLATFORM = `linux-${process.arch === 'arm64' ? 'arm64' : 'x64'}`;
const SESSIONS = ['5a1e0c3d-0000-4a00-8000-000000000001', '5a1e0c3d-0000-4a00-8000-000000000002'];

const R = {
  user: path.join(OUT, 'user'), exts: path.join(OUT, 'exts'), home: path.join(OUT, 'home'), ws: path.join(OUT, 'ws'),
  ctl: path.join(OUT, 'ctl'), dl: path.join(OUT, 'downloads'), result: path.join(OUT, 'result'),
};
const CONFIG = path.join(R.home, '.claude');
const PLAN_DIR = path.join(CONFIG, 'plugins', 'data', 'agent-work-plan-claude-code-plus');
const STORAGE = path.join(R.user, 'User', 'globalStorage');
const result = { started: new Date().toISOString(), options: { CLAUDE_VERSION, FROM, MANAGE, UPGRADE, UNPIN, TOWER: !!TOWER }, steps: [], checks: {} };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (line) => { console.log(`[switch] ${line}`); result.steps.push(line); };
const save = () => fs.writeFileSync(path.join(R.result, 'result.json'), JSON.stringify(result, null, 2) + '\n');

for (const d of Object.values(R)) fs.mkdirSync(d, { recursive: true });
fs.mkdirSync(CONFIG, { recursive: true });

const ENV = {
  PATH: process.env.PATH, DISPLAY: process.env.DISPLAY || '', XAUTHORITY: process.env.XAUTHORITY || '', HOME: R.home,
  CLAUDE_CONFIG_DIR: CONFIG, XDG_CONFIG_HOME: path.join(R.home, '.config'), XDG_DATA_HOME: path.join(R.home, '.local', 'share'),
  XDG_CACHE_HOME: path.join(R.home, '.cache'), LANG: 'C.UTF-8', CCP_SWITCH_CONTROL: R.ctl, DISABLE_AUTOUPDATER: '1',
};

async function until(test, ms, every = 500) {
  const end = Date.now() + ms;
  for (;;) {
    let v;
    try { v = await test(); } catch (_) { v = false; }
    if (v || Date.now() > end) return v;
    await sleep(every);
  }
}
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return null; } };
function treeHash(dir) {
  const out = {};
  const walk = (rel) => {
    const full = path.join(dir, rel);
    const st = fs.lstatSync(full);
    if (st.isSymbolicLink()) out[rel] = 'link:' + fs.readlinkSync(full);
    else if (st.isDirectory()) { for (const n of fs.readdirSync(full).sort()) walk(rel ? path.join(rel, n) : n); }
    else out[rel] = crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex');
  };
  if (fs.existsSync(dir)) walk('');
  return out;
}
const diff = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k]).sort()
  .map((k) => `${k}: ${a[k] ? a[k].slice(0, 12) : 'missing'} -> ${b[k] ? b[k].slice(0, 12) : 'missing'}`);

async function download(publisher, name, version, platform) {
  const file = path.join(R.dl, `${publisher}.${name}-${version}${platform ? '-' + platform : ''}.vsix`);
  if (fs.existsSync(file)) return file;
  const url = `https://marketplace.visualstudio.com/_apis/public/gallery/publishers/${publisher}/vsextensions/${name}/${version}/vspackage`
    + (platform ? `?targetPlatform=${platform}` : '');
  for (let i = 0; ; i++) {
    const r = await fetch(url);
    if (r.ok) { fs.writeFileSync(file, Buffer.from(await r.arrayBuffer())); return file; }
    if (i >= 4) throw new Error(`${url}: ${r.status}`);
    await sleep(5000 * (i + 1));
  }
}
async function newest(id) {
  const r = await fetch('https://marketplace.visualstudio.com/_apis/public/gallery/extensionquery', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json;api-version=3.0-preview.1' },
    body: JSON.stringify({ filters: [{ criteria: [{ filterType: 7, value: id }] }], flags: 1 }),
  });
  return (await r.json()).results[0].extensions[0].versions[0].version;
}

/* The files a .vsix ships under extension/, by path, with their digests. */
function vsixFiles(vsix) {
  const dir = fs.mkdtempSync(path.join(R.dl, 'unzip-'));
  const z = cp.spawnSync('unzip', ['-q', '-o', vsix, 'extension/*', '-d', dir]);
  if (z.status !== 0) throw new Error(`unzip ${vsix}: ${z.stderr}`);
  return treeHash(path.join(dir, 'extension'));
}

let te, playwright, exe, cliArgs;
function cli(argv) {
  const r = cp.spawnSync(cliArgs[0], [...cliArgs.slice(1), `--user-data-dir=${R.user}`, `--extensions-dir=${R.exts}`, ...argv],
    { env: ENV, encoding: 'utf8', maxBuffer: 64 << 20, timeout: 600000 });
  const out = `${r.stdout || ''}${r.stderr || ''}`.trim();
  if (r.status !== 0) throw new Error(`code ${argv.join(' ')}: ${out}`);
  return out;
}
const installed = () => cli(['--list-extensions', '--show-versions']).split('\n').map((l) => l.trim()).filter((l) => /@/.test(l));
const claudeDirs = () => fs.readdirSync(R.exts).filter((n) => n.startsWith(`${IDS.claude}-`)).map((n) => path.join(R.exts, n));

const FLAGS = ['--no-sandbox', '--disable-gpu-sandbox', '--disable-updates', '--skip-welcome', '--skip-release-notes',
  '--no-cached-data', '--disable-workspace-trust', '--use-inmemory-secretstorage', '--password-store=basic'];
let windowNo = 0;
async function open(label) {
  windowNo++;
  const portFile = path.join(R.user, 'DevToolsActivePort');
  try { fs.unlinkSync(portFile); } catch (_) { /* none */ }
  const log = path.join(R.result, `window-${windowNo}-${label}.log`);
  const proc = cp.spawn(exe, [R.ws, ...FLAGS, `--extensions-dir=${R.exts}`, `--user-data-dir=${R.user}`,
    `--extensionDevelopmentPath=${path.join(__dirname, 'helper')}`, '--remote-debugging-port=0'], { env: ENV, stdio: ['ignore', 'pipe', 'pipe'] });
  const out = fs.createWriteStream(log);
  proc.stdout.pipe(out); proc.stderr.pipe(out);
  let exited = null;
  proc.on('exit', (c, s) => { exited = c === null ? s : c; });
  const port = await until(() => (fs.existsSync(portFile) ? Number(fs.readFileSync(portFile, 'utf8').split('\n')[0]) : 0), 90000);
  if (!port) throw new Error(`no DevTools port; see ${log}`);
  const browser = await playwright.chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const page = await until(() => browser.contexts().flatMap((c) => c.pages()).find((p) => /workbench\.html/.test(p.url())), 60000);
  await page.waitForSelector('.monaco-workbench', { timeout: 90000 });
  const started = Date.now();
  await until(() => fs.readdirSync(R.ctl).some((n) => /^host-\d+\.json$/.test(n) && readJson(path.join(R.ctl, n)).at > started - 60000), 120000);
  let next = 0;
  const call = async (body, arg, ms = 60000) => {
    const id = `w${windowNo}-${++next}`;
    fs.writeFileSync(path.join(R.ctl, `.${id}.tmp`), JSON.stringify({ body, arg }));
    fs.renameSync(path.join(R.ctl, `.${id}.tmp`), path.join(R.ctl, `${id}.req.json`));
    const res = path.join(R.ctl, `${id}.res.json`);
    if (!await until(() => fs.existsSync(res), ms, 200)) throw new Error(`no answer in ${ms / 1000} s: ${body.slice(0, 80)}`);
    const r = readJson(res);
    if (!r.ok) throw new Error(r.error);
    return r.value;
  };
  const shot = (name) => page.screenshot({ path: path.join(R.result, `${windowNo}-${name}.png`) }).catch((e) => say(`screenshot ${name}: ${e.message}`));
  /* Every notification, from the notification center, with the extension it names as its source. */
  const notices = async () => {
    await call('await vscode.commands.executeCommand("notifications.showList"); return true;').catch(() => {});
    await sleep(1500);
    return page.evaluate(() => [...document.querySelectorAll('.notifications-center .notification-list-item')].map((e) => ({
      message: (e.querySelector('.notification-list-item-message') || e).innerText.trim(),
      source: ((e.querySelector('.notification-list-item-source') || {}).innerText || '').trim(),
      buttons: [...e.querySelectorAll('.notification-list-item-buttons-container .monaco-button')].map((b) => b.innerText.trim()),
    })));
  };
  const close = async () => {
    const hosts = fs.readdirSync(R.ctl).filter((n) => /^host-\d+\.json$/.test(n));
    try { await browser.close(); } catch (_) { /* gone */ }
    try { proc.kill('SIGTERM'); } catch (_) { /* gone */ }
    await until(() => exited !== null, 20000);
    if (exited === null) { try { proc.kill('SIGKILL'); } catch (_) { /* gone */ } }
    out.end();
    for (const n of hosts) fs.renameSync(path.join(R.ctl, n), path.join(R.ctl, `old-${windowNo}-${n}`));
    await sleep(3000);
  };
  return { page, call, shot, notices, close };
}

/* A made-up conversation in the workspace folder, in Claude Code's transcript format. */
function conversation(id, n) {
  const key = R.ws.replace(/[^A-Za-z0-9]/g, '-');
  const file = path.join(CONFIG, 'projects', key, `${id}.jsonl`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const at = (s) => new Date(Date.UTC(2026, 11, 1, 10, n, s)).toISOString();
  const lines = [
    { type: 'user', uuid: crypto.randomUUID(), parentUuid: null, sessionId: id, cwd: R.ws, version: CLAUDE_VERSION, timestamp: at(0), isSidechain: false, userType: 'external',
      message: { role: 'user', content: `Made-up question number ${n}` } },
    { type: 'assistant', uuid: crypto.randomUUID(), parentUuid: null, sessionId: id, cwd: R.ws, version: CLAUDE_VERSION, timestamp: at(5), isSidechain: false, userType: 'external',
      message: { id: `msg_${n}`, type: 'message', role: 'assistant', model: 'claude-sonnet-4-5', content: [{ type: 'text', text: `Made-up answer ${n}.` }], stop_reason: 'end_turn', usage: { input_tokens: 10, output_tokens: 5 } } },
  ];
  fs.writeFileSync(file, lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
}

const patchedNow = () => claudeDirs().some((d) => {
  try { return fs.readFileSync(path.join(d, 'extension.js'), 'utf8').startsWith('/* CLAUDE-CODE-PLUS-HOST v'); } catch (_) { return false; }
});
const registeredNow = () => {
  const p = readJson(path.join(CONFIG, 'plugins', 'installed_plugins.json'));
  return !!(p && p.plugins && p.plugins['agent-work-plan@claude-code-plus']);
};
const records = () => ({
  enabled: (readJson(path.join(CONFIG, 'settings.json')) || {}).enabledPlugins || {},
  extraMarketplaces: Object.keys((readJson(path.join(CONFIG, 'settings.json')) || {}).extraKnownMarketplaces || {}),
  known: Object.keys(readJson(path.join(CONFIG, 'plugins', 'known_marketplaces.json')) || {}),
  installed: Object.keys((readJson(path.join(CONFIG, 'plugins', 'installed_plugins.json')) || {}).plugins || {}),
});
const pinOf = () => ((readJson(path.join(R.exts, 'extensions.json')) || []).filter((e) => e.identifier && e.identifier.id === IDS.claude)
  .map((e) => ({ version: e.version, pinned: !!(e.metadata && e.metadata.pinned) })));
const dataRoots = () => ({ plans: PLAN_DIR, storage: path.join(STORAGE, IDS.plus) });

async function main() {
  te = require('@vscode/test-electron');
  playwright = require('playwright-core');
  exe = await te.downloadAndUnzipVSCode('stable');
  cliArgs = te.resolveCliArgsFromVSCodeExecutablePath(exe);
  say(`VS Code ${path.basename(path.dirname(exe))}`);

  /* 1 */
  const plusVsix = await download('xnervwang', 'claude-code-plus', FROM, '');
  const shipped = {};
  fs.mkdirSync(path.join(R.user, 'User'), { recursive: true });
  fs.writeFileSync(path.join(R.user, 'User', 'settings.json'), JSON.stringify({
    'extensions.autoUpdate': false, 'extensions.autoCheckUpdates': false, 'update.mode': 'none', 'telemetry.telemetryLevel': 'off',
    'workbench.startupEditor': 'none', 'claudeCodePlus.manageClaudeCodeUpdates': MANAGE,
  }, null, 2));
  if (CLAUDE_VERSION === 'latest') cli(['--install-extension', IDS.claude]);
  else cli(['--install-extension', await download('anthropic', 'claude-code', CLAUDE_VERSION, PLATFORM), '--force']);
  const claudeInstalled = (installed().find((l) => l.toLowerCase().startsWith(`${IDS.claude}@`)) || '').split('@')[1];
  shipped[claudeInstalled] = vsixFiles(await download('anthropic', 'claude-code', claudeInstalled, PLATFORM));
  if (UNPIN) {
    const file = path.join(R.exts, 'extensions.json');
    const list = readJson(file);
    for (const e of list) if (e.identifier && e.identifier.id === IDS.claude && e.metadata) delete e.metadata.pinned;
    fs.writeFileSync(file, JSON.stringify(list));
  }
  cli(['--install-extension', plusVsix, '--force']);
  say(`installed: ${installed().join(', ')}; Claude Code: ${JSON.stringify(pinOf())}`);
  const pristine = {};
  for (const d of claudeDirs()) pristine[path.basename(d)] = treeHash(d);
  SESSIONS.forEach((id, i) => conversation(id, i + 1));

  /* 2 */
  let w = await open('old');
  const patched = await until(() => patchedNow() && registeredNow(), 240000, 2000);
  say(`the earlier release patched Claude Code: ${patchedNow()}, registered its plugin: ${registeredNow()}`);
  result.checks.before = { patched: patchedNow(), registered: registeredNow(), records: records(), pin: pinOf() };
  if (!patched) throw new Error('the earlier release did not patch and register in 240 s');
  await w.call('await vscode.commands.executeCommand("claude-vscode.editor.open"); return true;').catch((e) => say(`opening the panel: ${e.message}`));
  await sleep(15000);
  await w.shot('old-panel');
  const install = readJson(path.join(CONFIG, 'plugins', 'installed_plugins.json')).plugins['agent-work-plan@claude-code-plus'][0].installPath;
  for (const [i, id] of SESSIONS.entries()) {
    const r = cp.spawnSync('python3', [path.join(install, 'hooks', 'plan-row.py'), path.join(PLAN_DIR, `${id}.json`), 'add', 'todo', `Made-up row ${i + 1}`],
      { env: { ...ENV, CLAUDE_CODE_SESSION_ID: id }, encoding: 'utf8' });
    say(`plan-row.py for ${id}: ${r.status} ${(r.stdout + r.stderr).trim().slice(0, 200)}`);
  }
  if (MANAGE) await until(() => pinOf().some((p) => p.pinned) && fs.existsSync(path.join(R.exts, `.update-hold-${IDS.plus}.json`)), 120000, 2000);
  result.checks.before.pin = pinOf();
  result.checks.before.pinRecord = fs.existsSync(path.join(R.exts, `.update-hold-${IDS.plus}.json`));
  result.checks.before.notices = await w.notices();
  await w.close();
  const data = Object.fromEntries(Object.entries(dataRoots()).map(([k, d]) => [k, treeHash(d)]));
  result.checks.before.dataFiles = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, Object.keys(v).length]));
  const patchedDirs = claudeDirs().filter((d) => fs.readFileSync(path.join(d, 'extension.js'), 'utf8').startsWith('/* CLAUDE-CODE-PLUS-HOST v')).map((d) => path.basename(d));
  say(`patched: ${patchedDirs.join(', ')}; data files: ${JSON.stringify(result.checks.before.dataFiles)}`);
  save();

  /* 3 */
  let upgradedTo = '';
  if (UPGRADE) {
    upgradedTo = await newest(IDS.claude);
    if (upgradedTo === claudeInstalled) say(`Claude Code ${upgradedTo} is the newest already; nothing to upgrade to`);
    const v = await download('anthropic', 'claude-code', upgradedTo, PLATFORM);
    cli(['--install-extension', v, '--force']);
    say(`installed Claude Code ${upgradedTo} beside it; folders: ${claudeDirs().map((d) => path.basename(d)).join(', ')}`);
    shipped[upgradedTo] = vsixFiles(v);
  }

  /* 4 */
  if (TOWER) cli(['--install-extension', TOWER, '--force']);
  cli(['--install-extension', SHELL, '--force']);
  say(`installed: ${installed().join(', ')}`);
  w = await open('shell');
  await until(() => !patchedNow() && !registeredNow(), 120000, 2000);
  await sleep(90000);
  await w.shot('shell');
  result.checks.notices = await w.notices();
  await w.shot('shell-notices');
  await w.close();

  /* 5 */
  const list = installed();
  result.checks.towerInstalled = list.find((l) => l.toLowerCase().startsWith(`${IDS.tower}@`)) || '';
  result.checks.claudeFolders = {};
  for (const d of claudeDirs()) {
    const name = path.basename(d);
    const version = name.slice(`${IDS.claude}-`.length).replace(/-linux-(?:x64|arm64)$/, '');
    const now = treeHash(d);
    const vsDiff = shipped[version] ? diff(shipped[version], now) : ['no package to compare'];
    result.checks.claudeFolders[name] = {
      sameAsPackage: vsDiff.length === 0, againstPackage: vsDiff.slice(0, 20),
      againstInstall: pristine[name] ? diff(pristine[name], now).slice(0, 20) : ['installed after the first step'],
    };
  }
  result.checks.after = { records: records(), pin: pinOf(), pinRecord: fs.existsSync(path.join(R.exts, `.update-hold-${IDS.plus}.json`)) };
  const dataAfter = Object.fromEntries(Object.entries(dataRoots()).map(([k, d]) => [k, treeHash(d)]));
  result.checks.dataUnchanged = Object.fromEntries(Object.keys(data).map((k) => [k, diff(data[k], dataAfter[k])]));
  const towerPlans = path.join(CONFIG, 'plugins', 'data', 'agent-work-plan-agent-tower');
  result.checks.towerPlans = SESSIONS.map((id) => {
    const p = readJson(path.join(towerPlans, `${id}.json`));
    return { id, present: !!p, sameAsOld: !!p && fs.readFileSync(path.join(towerPlans, `${id}.json`), 'utf8') === fs.readFileSync(path.join(PLAN_DIR, `${id}.json`), 'utf8') };
  });
  const mig = path.join(R.home, '.agent-tower-migration');
  result.checks.towerMigration = fs.existsSync(mig) ? fs.readdirSync(mig) : [];
  say(`checks: ${JSON.stringify({ tower: result.checks.towerInstalled, after: result.checks.after, plans: result.checks.towerPlans })}`);
  save();

  /* 6 */
  cli(['--uninstall-extension', IDS.plus]);
  say(`after uninstalling: ${installed().join(', ')}`);
  w = await open('after');
  await w.call('await vscode.commands.executeCommand("claude-vscode.editor.open"); return true;').then(() => say('Claude Code panel opened'), (e) => say(`Claude Code panel: ${e.message}`));
  await sleep(15000);
  await w.shot('after-claude-panel');
  await w.call('await vscode.commands.executeCommand("agentTower.chat.newClaudeConversation"); return true;').then(() => say('Agent Tower conversation opened'), (e) => say(`Agent Tower conversation: ${e.message}`));
  await sleep(15000);
  await w.shot('after-tower');
  result.checks.afterNotices = await w.notices();
  await w.close();
  result.checks.afterRecords = records();
  result.checks.claudeAfterUninstall = Object.fromEntries(claudeDirs().map((d) => [path.basename(d), fs.readFileSync(path.join(d, 'extension.js'), 'utf8').startsWith('/* CLAUDE-CODE-PLUS-HOST v') ? 'patched' : 'clean']));
  const logs = path.join(R.user, 'logs');
  const errors = [];
  const walk = (d) => { for (const n of fs.readdirSync(d)) { const f = path.join(d, n); if (fs.statSync(f).isDirectory()) walk(f); else if (/exthost\.log$|renderer\.log$/.test(n)) { for (const l of fs.readFileSync(f, 'utf8').split('\n')) if (/\[error\]/.test(l)) errors.push(`${path.relative(logs, f)}: ${l.slice(0, 300)}`); } } };
  if (fs.existsSync(logs)) walk(logs);
  result.checks.logErrors = errors;
  /* What this release wrote to its output channel in the window of step 4. */
  const own = [];
  const find = (d) => { for (const n of fs.readdirSync(d)) { const f = path.join(d, n); if (fs.statSync(f).isDirectory()) find(f); else if (/Claude Code Plus\.log$/.test(n)) own.push(...fs.readFileSync(f, 'utf8').split('\n').filter(Boolean)); } };
  if (fs.existsSync(logs)) find(logs);
  result.checks.shellOutput = own;
  result.finished = new Date().toISOString();
  save();
  say('done');
}

main().catch((e) => { result.error = String((e && e.stack) || e); save(); console.error(e); process.exit(1); });
