// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * One VS Code window of the downloaded build, started with the profile that run.js created. It is driven two ways:
 * Playwright over the DevTools protocol for the page itself, and helper/ for the vscode API (see helper/extension.js).
 *
 * The DevTools port is 0, so two runs on one machine do not collide; Chromium writes the port it took to
 * DevToolsActivePort in the user data folder.
 */
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const HELPER = path.join(__dirname, '..', 'helper');
const SECRETS = ['--use-inmemory-secretstorage', ...(process.platform === 'linux' ? ['--password-store=basic'] : [])];
/* How long a lead supervisor can go unshown in every window before another supervisor leads its conversations, in place
   of ten minutes (CLAUDE_CODE_PLUS_LEAD_DEAD_MS, src/steward-view.js). Longer than a reload, so that a window that
   reloads keeps its leads. */
const LEAD_DEAD_MS = 60000;
/* How soon a supervisor's message that a panel did not answer is tried again, in place of a minute
   (CLAUDE_CODE_PLUS_QUEUE_RETRY_MS, src/relay.js). */
const QUEUE_RETRY_MS = 5000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* The flags @vscode/test-electron's runTests passes, for the same reasons, and secrets kept in memory, since HOME is a
   temporary folder with no keychain or keyring. */
const FLAGS = ['--no-sandbox', '--disable-gpu-sandbox', '--disable-updates', '--skip-welcome', '--skip-release-notes',
  '--no-cached-data', '--disable-workspace-trust', ...SECRETS];

async function until(test, ms, every = 250) {
  const end = Date.now() + ms;
  for (;;) {
    let v;
    try { v = await test(); } catch (_) { v = false; }
    if (v || Date.now() > end) return v;
    await sleep(every);
  }
}

/* `exe` is VS Code's executable, `profile` { exts, user, folder, control } from run.js, and `env` the environment the
   window gets. */
async function open({ exe, profile, env, playwright, log }) {
  fs.mkdirSync(profile.control, { recursive: true });
  const portFile = path.join(profile.user, 'DevToolsActivePort');
  fs.rmSync(portFile, { force: true });
  const args = [profile.folder, ...FLAGS, `--extensions-dir=${profile.exts}`, `--user-data-dir=${profile.user}`,
    `--extensionDevelopmentPath=${HELPER}`, '--remote-debugging-port=0'];
  /* CLAUDE_CODE_PLUS_UI_SCALE sets the window's pixels per point, so that on a screen with two pixels per point, such
     as a Mac's built-in display, the crops come out the size of the approved copies, which were taken at one pixel per
     point. */
  if (/^\d+(\.\d+)?$/.test(process.env.CLAUDE_CODE_PLUS_UI_SCALE || '')) args.push(`--force-device-scale-factor=${process.env.CLAUDE_CODE_PLUS_UI_SCALE}`);
  /* AGENT_PLUS_TEST_FOCUS lets a step say through the test helper whether a window has the focus (Agent Plus's
     src/views.js): under xvfb-run every window VS Code has once focused says it is focused for good. */
  const proc = spawn(exe, args, { env: { ...env, CLAUDE_CODE_PLUS_UI_CONTROL: profile.control, AGENT_PLUS_TEST_FOCUS: '1',
    CLAUDE_CODE_PLUS_LEAD_DEAD_MS: String(LEAD_DEAD_MS), CLAUDE_CODE_PLUS_QUEUE_RETRY_MS: String(QUEUE_RETRY_MS) }, stdio: ['ignore', 'pipe', 'pipe'] });
  const out = fs.createWriteStream(log);
  proc.stdout.pipe(out);
  proc.stderr.pipe(out);
  let exited = null;
  proc.on('exit', (code, signal) => { exited = code === null ? signal : code; });

  const port = await until(() => {
    if (exited !== null) throw new Error(`VS Code exited (${exited}) before it opened a DevTools port; see ${log}`);
    const text = fs.existsSync(portFile) ? fs.readFileSync(portFile, 'utf8') : '';
    return /^\d+/.test(text) ? Number(text.split('\n')[0]) : 0;
  }, 90000);
  if (!port) throw new Error(`VS Code wrote no DevToolsActivePort in 90 s; see ${log}`);
  const browser = await playwright.chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const workbench = () => browser.contexts().flatMap((c) => c.pages()).find((p) => /workbench\.html/.test(p.url()));
  const page = await until(workbench, 60000);
  if (!page) throw new Error('no workbench page among the DevTools targets');
  await page.waitForSelector('.monaco-workbench', { timeout: 90000 });

  let next = 0, pinned;
  /* On Windows VS Code gives a folder with its drive letter in lower case. */
  const sameFolder = (a, b) => (process.platform === 'win32' ? path.resolve(String(a)).toLowerCase() === path.resolve(String(b)).toLowerCase() : a === b);
  const hosts = () => fs.readdirSync(profile.control).filter((n) => /^host-\d+\.json$/.test(n))
    .map((n) => JSON.parse(fs.readFileSync(path.join(profile.control, n), 'utf8')));
  /* The newest extension host's pid, once there is one newer than `after` (ms since the epoch), of the window that has
     `folder` open if one is given. */
  const hostUp = async (after = 0, folder) => {
    const h = await until(() => hosts().filter((x) => x.at > after && (!folder || sameFolder(x.folder, folder))).sort((a, b) => b.at - a.at)[0], 120000);
    if (!h) throw new Error('the helper extension did not start in the extension host in 120 s');
    return h;
  };
  /*
   * Runs `body` in the extension host, as an async function of (vscode, require, arg), and returns what it returns. With
   * a second window open, `folder` (or the one pin() set) says whose extension host runs it.
   */
  const call = async (body, arg, ms = 60000, folder = pinned) => {
    const id = `r${process.pid}-${++next}`;
    const tmp = path.join(profile.control, `.${id}.tmp`);
    fs.writeFileSync(tmp, JSON.stringify({ body, arg, folder }));
    fs.renameSync(tmp, path.join(profile.control, `${id}.req.json`));
    const res = path.join(profile.control, `${id}.res.json`);
    const got = await until(() => fs.existsSync(res), ms, 100);
    if (!got) throw new Error(`no answer from the extension host in ${ms / 1000} s to: ${body.slice(0, 120)}`);
    const r = JSON.parse(fs.readFileSync(res, 'utf8'));
    fs.rmSync(res, { force: true });
    if (!r.ok) throw new Error(`in the extension host: ${r.error}`);
    return r.value;
  };
  /* Reloads the window and waits for the workbench and a new extension host. */
  const reload = async () => {
    const before = Date.now();
    await call('setTimeout(() => vscode.commands.executeCommand("workbench.action.reloadWindow"), 200); return true;');
    await sleep(1500);
    await page.waitForSelector('.monaco-workbench', { timeout: 90000 });
    return hostUp(before);
  };
  /* The workbench page of another window of this VS Code, by a word of its title such as its folder's name. */
  const pageOf = (word, ms = 60000) => until(async () => {
    for (const p of browser.contexts().flatMap((c) => c.pages())) {
      if (p === page || !/workbench\.html/.test(p.url())) continue;
      try { if ((await p.title()).includes(word)) return p; } catch (_) { /* closing */ }
    }
    return null;
  }, ms, 500);
  const pin = (folder) => { pinned = folder; };
  const close = async () => {
    try { await browser.close(); } catch (_) { /* gone */ }
    try { proc.kill('SIGTERM'); } catch (_) { /* gone */ }
    await until(() => exited !== null, 10000);
    if (exited === null) { try { proc.kill('SIGKILL'); } catch (_) { /* gone */ } }
    out.end();
  };
  return { browser, page, call, reload, hostUp, pageOf, pin, close, proc };
}

/* The width of the primary side bar of `page`'s window, or null while it is hidden. */
const sideWidth = (page) => page.evaluate(() => {
  const e = document.getElementById('workbench.parts.sidebar');
  return e && e.offsetWidth ? e.getBoundingClientRect().width : null;
});

/* Drags the side bar's sash until the side bar is `to` px wide, either way. */
async function sideTo(page, to) {
  const sb = await page.evaluate(() => {
    const e = document.getElementById('workbench.parts.sidebar');
    if (!e || !e.offsetWidth) return null;
    const b = e.getBoundingClientRect();
    return { x: b.left, width: b.width };
  });
  if (!sb || Math.abs(sb.width - to) < 4) return;
  const sash = await page.evaluate((edge) => {
    const b = [...document.querySelectorAll('.monaco-sash.vertical')].map((e) => e.getBoundingClientRect())
      .find((r) => r.height > 200 && Math.abs(r.left + r.width / 2 - edge) < 6);
    return b ? { x: b.left + b.width / 2, y: b.top + b.height / 2 } : null;
  }, sb.x + sb.width);
  if (!sash) return;
  await page.mouse.move(sash.x, sash.y);
  await sleep(200);
  await page.mouse.down();
  await page.mouse.move(sash.x + (to - sb.width), sash.y, { steps: 10 });
  await page.mouse.up();
  await sleep(500);
}

/*
 * Brings the window of the VS Code at `exe` that has `folder` open to the front, as Claude Code Plus brings any window
 * there: VS Code's command line opening that folder, with that VS Code's user data folder `user`. `env` must be one
 * without a VSCODE_IPC_HOOK_CLI of another VS Code (lib/env.js), which the command line would otherwise talk to.
 */
function frontWindow(exe, user, folder, env) {
  const [cli] = require('@vscode/test-electron').resolveCliArgsFromVSCodeExecutablePath(exe, { reuseMachineInstall: true });
  const quote = (a) => (process.platform === 'win32' ? `"${a}"` : a);
  return require('child_process').spawnSync(quote(cli), ['--user-data-dir', user, folder].map(quote),
    { env, encoding: 'utf8', shell: process.platform === 'win32', timeout: 30000 });
}

module.exports = { open, until, sleep, sideTo, sideWidth, frontWindow, SECRETS, LEAD_DEAD_MS };
