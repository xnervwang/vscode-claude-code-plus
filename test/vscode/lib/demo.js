// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * The demo window that readme-shots.js and ui-look.js drive: a separate VS Code install, the current stable release, with
 * the latest Claude Code build that supported-versions.json lists, Agent Plus from the marketplace (or from a .vsix
 * given with --core, installed again on each run) and this extension from a .vsix, so a feature can be shown before it is
 * published. It opens on the demo conversation, with the side bar
 * 460 px wide. Needs @vscode/test-electron and playwright-core, as run.js does, and a display (xvfb-run on Linux).
 *
 * The pack is a folder holding a demo project and demo conversations (pack.json says which). Each run copies them into
 * a new HOME and workspace under its root folder and rewrites the records to match, so the window shows only paths under
 * that folder. Each Claude Code conversation gets a new session id, because other VS Code windows on the machine scan
 * the same processes and would otherwise count the demo's sleep as the original conversation's command. Each script
 * derives the id with its own salt, so that two scripts running at once do not count or stop each other's sleep either.
 *
 * VS Code and the marketplace extensions are kept in the cache folder between runs; two runs at once need two cache
 * folders, since each installs the .vsix there. The window runs at SCALE times the pixel density.
 */
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('child_process');

const REPO = path.join(__dirname, '..', '..', '..');
const SCALE = 2;
/* VS Code takes the device scale factor only on its command line, which window.js builds; this adds it to that one
   executable's command line. window.js keeps the spawn it finds when it is loaded, so it has to be loaded after this. */
if (require.cache[require.resolve('./window')]) throw new Error('lib/window.js was loaded before lib/demo.js: the window would not get its pixel density');
const realSpawn = cp.spawn;
let EXE = '';
cp.spawn = (exe, args, opts) => realSpawn(exe, exe === EXE ? [...args, `--force-device-scale-factor=${SCALE}`] : args, opts);
const win = require('./window');
const { cleanEnv } = require('./env');
const fakeModel = require('./fake-model');
const fakeHome = require('./fake-home');
const { sleep, until } = win;
const { folderName, KEY } = fakeHome;

const MINE = 'xnervwang.claude-code-plus';
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

/* --pack, --vsix, --core, --out and --cache from `argv`, and the rest of it: the names of the pictures to take. */
function options(argv, { out, cache = path.join(os.homedir(), '.cache', 'claude-code-plus-shots') }) {
  const args = argv.slice();
  const flag = (name, dflt = '') => { const i = args.indexOf(name); if (i < 0) return dflt; const v = args[i + 1] || ''; args.splice(i, 2); return v; };
  const pack = path.resolve(flag('--pack')), vsix = path.resolve(flag('--vsix')), core = flag('--core');
  return { pack, vsix, core: core ? path.resolve(core) : '', out: path.resolve(flag('--out', out)), cache: path.resolve(flag('--cache', cache)), rest: args };
}

/* The newest Claude Code build this commit was verified against. */
function claudeVersion() {
  const v = Object.keys(JSON.parse(fs.readFileSync(path.join(REPO, 'supported-versions.json'), 'utf8')).claudeCode || {});
  const num = (s) => s.split('.').map(Number);
  v.sort((a, b) => { const x = num(a), y = num(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; });
  if (!v.length) throw new Error('supported-versions.json lists no Claude Code build');
  return v[v.length - 1];
}

/* The copy's session id, derived from the original's so that it does not change from one run to the next. */
function demoId(id, salt) {
  const h = crypto.createHash('sha1').update(`${salt}:${id}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

function cli(te, exe) {
  const tool = te.resolveCliArgsFromVSCodeExecutablePath(exe, { reuseMachineInstall: true })[0];
  return (argv, env) => {
    const r = cp.spawnSync(tool, argv, { env, encoding: 'utf8', maxBuffer: 64 << 20 });
    return { status: r.status, out: `${r.stdout || ''}${r.stderr || ''}`.trim() };
  };
}

/* The work plan plugin's data folder under `home`, as a window of the extension leaves it after the move
   (src/data-folder.js): the folder of the new name, with its mark. */
function movedPlans(home) {
  const df = require('../../../src/data-folder');
  const plans = path.join(home, '.claude', 'plugins', 'data', df.NAME);
  fs.mkdirSync(plans, { recursive: true });
  fs.writeFileSync(path.join(plans, df.MARK), '{}\n');
  return plans;
}

function seed(pack, manifest, home, folder, user, salt) {
  const skip = /(^|\/)(\.git|__pycache__)(\/|$)/;
  fs.cpSync(path.join(pack, 'project'), folder, { recursive: true, filter: (src) => !skip.test(path.relative(pack, src)) });
  const others = fakeHome.write(home, { folder });
  const srcHome = manifest.sourceHome, srcProject = manifest.sourceProject;
  const pairs = [[srcProject, folder], [folderName(srcProject), folderName(folder)]];
  const ids = manifest.claude.map((id) => [id, demoId(id, salt)]);
  for (const [a, b] of ids) pairs.push([a, b]);
  pairs.push([srcHome, home]);
  if (manifest.linkedHome) pairs.push([manifest.linkedHome, home]);
  const fix = (text) => pairs.reduce((t, [a, b]) => t.split(a).join(b), text);
  const projects = path.join(home, '.claude', 'projects', folderName(folder));
  const plans = movedPlans(home);
  for (const [id, as] of ids) {
    const src = path.join(pack, 'claude', id);
    fs.writeFileSync(path.join(projects, `${as}.jsonl`), fix(fs.readFileSync(path.join(src, 'transcript.jsonl'), 'utf8')));
    if (fs.existsSync(path.join(src, 'plan.json'))) fs.writeFileSync(path.join(plans, `${as}.json`), fix(fs.readFileSync(path.join(src, 'plan.json'), 'utf8')));
    if (fs.existsSync(path.join(src, 'scratch'))) fs.cpSync(path.join(src, 'scratch'), path.join(home, '.claude', 'scratch', folderName(folder), as), { recursive: true });
  }
  const main = ids[0][1];
  const store = path.join(user, 'User', 'globalStorage', MINE);
  fs.mkdirSync(store, { recursive: true });
  fs.writeFileSync(path.join(store, 'session-pins.json'), JSON.stringify({ pinned: [main], times: {} }, null, 1) + '\n');
  fs.writeFileSync(path.join(store, 'session-colors.json'), JSON.stringify({ colors: { [others.threads[1].id]: 'blue' } }, null, 1) + '\n');
  fs.mkdirSync(path.join(folder, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(folder, '.claude', 'scheduled_tasks.json'), JSON.stringify({ tasks: [{ id: 'b0d9e7c1', cron: '0 9 * * 1',
    prompt: 'Every Monday morning, import last week\'s bank statement and report anything over budget.', createdAt: Date.now() - 3600000,
    recurring: true, createdBySessionId: main, createdInProject: folder, ...setByThisProcess() }] }, null, 2));
  return { sid: main, threads: others.threads };
}

/* The createdByPid and createdByProcStart fields of a scheduled prompt, set to this test's own process, which runs to
   the end. With them the extension counts the prompt as armed (src/tasks.js). Claude Code takes the start time from
   /proc, so where there is no /proc the record has none. */
function setByThisProcess() {
  let start;
  try { start = fs.readFileSync('/proc/self/stat', 'utf8').replace(/^.*\) /s, '').split(' ')[19]; } catch (_) { start = undefined; }
  return start ? { createdByPid: process.pid, createdByProcStart: start } : { createdByPid: process.pid };
}

/* Stops the processes started with `home` as their HOME, and waits for them to go. A window stopped before it could close
   can leave Claude Code's processes behind, still writing into that home, and the next run in the same root would find
   them writing into its new files. Linux only: the processes are found through /proc. */
async function stopLeftovers(home) {
  if (process.platform !== 'linux') return;
  const mark = `HOME=${home}`;
  const theirs = () => fs.readdirSync('/proc').filter((d) => /^\d+$/.test(d) && Number(d) !== process.pid).filter((d) => {
    try { return fs.readFileSync(`/proc/${d}/environ`, 'utf8').split('\0').includes(mark); } catch (_) { return false; }
  }).map(Number);
  for (const signal of ['SIGTERM', 'SIGKILL']) {
    const left = theirs();
    if (!left.length) return;
    for (const pid of left) { try { process.kill(pid, signal); } catch (_) { /* gone */ } }
    await until(() => !theirs().length, 10000, 300);
  }
}

function writeSettings(user, model, extra = {}) {
  fs.mkdirSync(path.join(user, 'User'), { recursive: true });
  fs.writeFileSync(path.join(user, 'User', 'settings.json'), JSON.stringify({
    'telemetry.telemetryLevel': 'off', 'extensions.autoUpdate': false, 'extensions.autoCheckUpdates': false, 'update.mode': 'none',
    /* Set beforehand, or the notice that asks about Claude Code's updates at a first start (src/update-hold.js) would
       cover part of the window. A test step asks the question through the command Check for Claude Code Updates. */
    'claudeCodePlus.manageClaudeCodeUpdates': false,
    'workbench.startupEditor': 'none', 'workbench.tips.enabled': false, 'security.workspace.trust.enabled': false, 'window.restoreWindows': 'none',
    'workbench.colorTheme': 'Default Dark Modern', 'chat.disableAIFeatures': true, 'git.enabled': false,
    'window.newWindowDimensions': 'maximized', 'window.dialogStyle': 'custom', 'workbench.secondarySideBar.defaultVisibility': 'hidden',
    'claudeCode.disableLoginPrompt': true, 'claudeCode.hideOnboarding': true,
    'claudeCode.environmentVariables': [
      { name: 'ANTHROPIC_BASE_URL', value: model.url }, { name: 'ANTHROPIC_API_KEY', value: KEY },
      { name: 'CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC', value: '1' }, { name: 'DISABLE_AUTOUPDATER', value: '1' }],
    'agentPlus.webviewRequestLimit': 'leave',
    /* Claude Code's new look (newLook.css), available from 2.1.333. The setting is always written, because when it is
       left out it is "auto" and Claude Code picks the look itself. */
    'claudeCode.newLook': process.env.CLAUDE_CODE_PLUS_UI_NEW_LOOK === '1',
    ...extra,
  }, null, 2));
}

/*
 * Opens the window on the pack's first Claude Code conversation, with `root` as the run's temporary folder (emptied
 * first) and `salt` for the copied conversations' session ids. `settings` holds extra entries for the window's
 * settings.json. `prepare`, when given, is called with { home, folder, projects, threads } once the demo files are
 * written and before the window opens. `core`, when given, is an Agent Plus .vsix to install in place of the
 * marketplace's. Returns the page, the helpers below, and close(), which closes the window and the fake model and stops
 * the demo's `sleep` and whatever else still runs with the demo's home.
 */
async function open({ pack, vsix, core, cache, root, salt, settings, prepare }) {
  const manifest = JSON.parse(fs.readFileSync(path.join(pack, 'pack.json'), 'utf8'));
  const te = require('@vscode/test-electron');
  const playwright = require('playwright-core');
  await stopLeftovers(path.join(root, 'home'));
  fs.rmSync(root, { recursive: true, force: true });
  const p = { exts: path.join(cache, 'exts'), user: path.join(root, 'user'), folder: path.join(root, 'ws', manifest.project),
    control: path.join(root, 'ctl'), home: path.join(root, 'home') };
  for (const d of [p.exts, p.user, path.dirname(p.folder), p.control, path.join(p.home, '.claude', 'projects'), path.join(root, 'run')]) fs.mkdirSync(d, { recursive: true });
  const env = cleanEnv(root);
  for (const k of ['XDG_CONFIG_HOME', 'XDG_CACHE_HOME', 'XDG_DATA_HOME']) if (env[k]) fs.mkdirSync(env[k], { recursive: true });

  const exe = await te.downloadAndUnzipVSCode({ version: 'stable', cachePath: path.join(cache, 'vscode') });
  EXE = exe;
  const code = cli(te, exe);
  const profile = [`--extensions-dir=${p.exts}`, `--user-data-dir=${p.user}`];
  const have = code(['--list-extensions', '--show-versions', ...profile], env).out.split('\n');
  for (const ext of [`anthropic.claude-code@${claudeVersion()}`, ...(core ? [] : ['xnervwang.agent-plus'])]) {
    if (have.some((l) => (ext.includes('@') ? l === ext : l.startsWith(`${ext}@`)))) continue;
    const r = code(['--install-extension', ext, '--force', ...profile], env);
    if (r.status !== 0) throw new Error(`installing ${ext}: ${r.out}`);
  }
  /* This extension depends on Agent Plus, so a local Agent Plus goes in first. */
  for (const file of [core, vsix].filter(Boolean)) {
    const r = code(['--install-extension', file, '--force', ...profile], env);
    if (r.status !== 0) throw new Error(`installing ${file}: ${r.out}`);
  }
  log('installed', code(['--list-extensions', '--show-versions', ...profile], env).out.replace(/\n/g, ', '));

  const { sid, threads } = seed(pack, manifest, p.home, p.folder, p.user, salt);
  if (prepare) prepare({ home: p.home, folder: p.folder, projects: path.join(p.home, '.claude', 'projects', folderName(p.folder)), threads });
  const model = await fakeModel.start();
  writeSettings(p.user, model, settings);
  /* Detached commands are found through /proc, so the agent map lists this one on Linux only. Started
     by setsid from a shell that exits at once, it leads its own session and has init as its parent, like a command a
     conversation detaches. It runs under `timeout`, which counts as a shell: any other program that leads its session
     is the conversation's only when one of its commands from the half hour before named it (src/detached-origin.js),
     and the demo transcripts are older than that. The card is titled by the command timeout runs. The cleanup finds the
     sleep by the session id in its environment. */
  const mark = `CLAUDE_CODE_SESSION_ID=${sid}`;
  const sleepers = () => (process.platform !== 'linux' ? [] : fs.readdirSync('/proc').filter((d) => /^\d+$/.test(d)).filter((d) => {
    try { return fs.readFileSync(`/proc/${d}/comm`, 'utf8').trim() === 'sleep' && fs.readFileSync(`/proc/${d}/environ`, 'utf8').split('\0').includes(mark); } catch (_) { return false; }
  }).map(Number));
  if (process.platform === 'linux') {
    cp.spawnSync('sh', ['-c', 'setsid timeout 3600 sleep 1800 < /dev/null > /dev/null 2>&1 &'], { env: { ...env, CLAUDE_CODE_SESSION_ID: sid }, cwd: p.folder, stdio: 'ignore' });
  }
  let w = null;
  let trustTick = null;
  const close = async () => {
    if (trustTick) clearInterval(trustTick);
    if (w) await w.close();
    await model.close();
    for (const pid of sleepers()) { try { process.kill(pid, 'SIGTERM'); } catch (_) { /* gone */ } }
    await stopLeftovers(p.home);
  };

  try {
    w = await win.open({ exe, profile: p, env, playwright, log: path.join(root, 'vscode-window.log') });
    const { page, call } = w;
    /* Codex Plus installs its work plan plugin into the run's own Codex folder and then asks, in a modal dialog that holds
       every click, to trust the plugin's hooks; the script clicks Trust them. */
    let trustSaid = false;
    trustTick = setInterval(() => {
      page.evaluate(() => {
        const box = [...document.querySelectorAll('.monaco-dialog-box')].find((b) => b.textContent.includes('Trust the work plan hooks in Codex?'));
        const go = box && [...box.querySelectorAll('.monaco-button')].find((x) => x.textContent.trim() === 'Trust them');
        if (go) go.click();
        return !!go;
      }).then((hit) => { if (hit && !trustSaid) { trustSaid = true; log('trusted the hooks Codex Plus asked about, in the run\'s Codex folder'); } }).catch(() => {});
    }, 500);
    const exec = (command, ...a) => call(`await vscode.commands.executeCommand(${JSON.stringify(command)}, ...arg); return true;`, a);
    const frameWhere = (test, ms, arg) => until(async () => {
      for (const f of page.frames()) { try { if (await f.evaluate(test, arg)) return f; } catch (_) { /* not ready, or gone */ } }
      return null;
    }, ms, 500);
    const away = async () => { await page.mouse.move(2, 450); await sleep(300); };
    const quiet = async () => { await exec('notifications.hideToasts').catch(() => {}); };
    const part = (id) => page.evaluate((id) => {
      const e = document.getElementById(id);
      if (!e || !e.offsetWidth) return null;
      const b = e.getBoundingClientRect();
      return { x: b.left, y: b.top, width: b.width, height: b.height };
    }, id);
    /* The whole window less the title bar and the status bar, which show the window's name. */
    const body = async () => {
      const t = await part('workbench.parts.titlebar'), s = await part('workbench.parts.statusbar');
      const top = t ? t.y + t.height : 0, bottom = s ? s.y : await page.evaluate(() => innerHeight);
      return { x: 0, y: top, width: await page.evaluate(() => innerWidth), height: bottom - top };
    };
    const editor = () => part('workbench.parts.editor');
    const sidebar = () => part('workbench.parts.sidebar');
    /* Scrolls the conversation so that your message containing `text` is at the top. It skips the same text in this
       extension's list of your messages and in the copy of the current message that the panel pins at the top. */
    const toMessage = (frame, text) => frame.evaluate((text) => {
      const pinned = (e) => { for (let a = e; a; a = a.parentElement) if (getComputedStyle(a).position === 'sticky') return true; return false; };
      const hits = [...document.querySelectorAll('div, p, span')]
        .filter((e) => e.textContent.includes(text) && e.offsetParent && !e.closest('#ccp-toc') && !pinned(e));
      const first = hits.filter((e) => !hits.some((o) => o !== e && e.contains(o)))[0];
      if (!first) return false;
      first.scrollIntoView({ block: 'start' });
      let s = first.parentElement;
      while (s && !(s.scrollHeight > s.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(s).overflowY))) s = s.parentElement;
      if (s) s.scrollBy(0, -12);
      return true;
    }, text);
    const sideTo = (to) => win.sideTo(page, to);
    /* The window brought to the front, once VS Code counts it as focused: Agent Plus shows its notices only in the
       focused window, and under xvfb-run a window counts as focused only after something focuses it. */
    const front = async () => {
      if (await call('return vscode.window.state.focused;') === true) return true;
      win.frontWindow(exe, p.user, p.folder, env);
      return !!await until(() => call('return vscode.window.state.focused;'), 15000, 300);
    };
    /* At the default width the side bar's rows are cut short; this only ever widens it. */
    const widen = async (to = 460) => {
      const sb = await part('workbench.parts.sidebar');
      if (!sb || sb.width >= to - 4) return;
      await sideTo(to);
    };

    await w.hostUp();
    /* A Claude Code that this run has just installed into the cache is patched by this extension as the window starts,
       when Claude Code's host may already be running unpatched. That host takes the patch in only at the reload this
       extension then asks for, and until then no panel tells this extension which conversation it shows, so the shared
       session list counts none of them open in this window. The same goes for a host that an earlier build patched:
       it runs that earlier patch until the reload, though this run's build rewrote it after this extension host
       started. */
    const unpatchedHost = () => call(`const mine = vscode.extensions.getExtension(${JSON.stringify(MINE)}), cc = vscode.extensions.getExtension('anthropic.claude-code');
      if (!mine || !mine.isActive || !cc) return null;
      const path = require('path'), A = require(path.join(mine.extensionPath, 'src', 'adapters'));
      if (!A.every((a) => a.status(cc.extensionPath) === 'patched')) return null;
      const host = require(path.join(mine.extensionPath, 'src', 'host'));
      let rewritten = false;
      try { rewritten = require('fs').statSync(host.hostFile(cc.extensionPath)).mtimeMs > Date.now() - process.uptime() * 1000; } catch (_) { /* read as current */ }
      return { stale: cc.isActive && (typeof globalThis.__ccpAnswer !== 'function' || rewritten) };`).catch(() => null);
    const patched = await until(unpatchedHost, 120000, 500);
    if (!patched) throw new Error('Claude Code Plus did not patch Claude Code in 120 s');
    if (patched.stale) {
      log('reloading once: Claude Code\'s host started before this extension patched it');
      await w.reload();
    }
    await sleep(4000);
    await exec('workbench.action.closeAuxiliaryBar').catch(() => {});
    await exec('workbench.action.closePanel').catch(() => {});
    await exec('claude-vscode.editor.open', sid);
    const conv = await frameWhere(() => !!document.querySelector('[data-testid="assistant-message"]') && !!document.getElementById('ccp-toc-handle'), 90000);
    if (!conv) throw new Error('the demo conversation did not open in 90 s');
    await sleep(3000);
    /* Claude Code's Focus view, through this extension's footer button. The tool rows are hidden while it is on. */
    const focus = async (on) => {
      const tools = () => conv.evaluate(() => [...document.querySelectorAll('[class*="toolName"], [class*="ToolName"]')].some((e) => e.offsetParent));
      if ((await tools()) === !on) return;
      await conv.locator('[data-ccp-focus-btn]').first().click();
      await until(async () => (await tools()) === !on, 5000, 200);
      await sleep(600);
    };
    /* Widened once before any picture, so the editor is equally wide whichever are taken. */
    await exec('workbench.view.extension.agentPlus');
    await sleep(1500);
    await widen();
    return { page, call, exec, conv, sid, threads, profile: p, model, frameWhere, part, body, editor, sidebar, focus, widen, sideTo, toMessage,
      away, quiet, front, close };
  } catch (e) {
    await close();
    throw e;
  }
}

module.exports = { open, options, log, sleep, until, SCALE, setByThisProcess };
