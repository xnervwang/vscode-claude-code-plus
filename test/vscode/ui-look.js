// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Usage: xvfb-run -a -s "-screen 0 3200x2000x24" node test/vscode/ui-look.js --pack <dir> --vsix <file>
 *          [--core <Agent Plus .vsix>] [--out <dir>] [--cache <dir>] [<step> ...]
 *        node test/vscode/ui-look.js --features
 *
 * Puts the demo window of lib/demo.js (the one readme-shots.js uses) through each state of STEPS and saves pictures of
 * it, for an agent that can read images to review afterwards by LOOK.md. It runs only where someone starts it, never in
 * CI, and calls no model itself. With step names it runs only those; --features prints which steps show each feature of
 * ui-look-features.json and opens no window.
 *
 * Each step is { name, features, expect, unchanged, act, undo, only }. act puts the window into a state and returns the
 * area the step is about. expect is what a person should see there, and what must not be there; unchanged is what
 * must look as it did just before the step; undo takes back what act left open; only names the platforms the step runs
 * on. A step may leave out undo and only. An error thrown by act may carry the area as its `area`, for the pictures
 * of the state the step stopped in. Notifications are left on screen, all but Agent Plus's first-install token mode
 * notice (main() says how): one that should not be there is a finding.
 * The root folder differs from readme-shots.js's, so the two can run at once with different --cache folders.
 *
 * <out>/look.json lists the steps run, each with: name, features, expect, unchanged (null when the step that ran before
 * it is not the one it was written to follow), image (<name>.jpg, the step's area), full (<name>.full.jpg, the whole
 * window), previous (the whole window just before the step: the last step's full picture, or <last>.after.jpg when that
 * step had an undo; null for the first), width and height of image, log (lines the extensions, the extension host, the
 * window and its pages logged since the step before, and notifications that appeared), and note when act failed.
 * Pictures are JPEGs at CSS pixel scale. LOOK.md is copied beside look.json.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
/* The work plan plugin's data folder (src/data-folder.js). */
const DATA_NAME = require('../../src/data-folder').NAME;
const fakeModel = require('./lib/fake-model');

const ROOT = path.join(os.tmpdir(), 'claude-code-plus-look');
const QUALITY = 80;
const LOG_LINES = 60;
const PANEL_VIEW = 'mainThreadWebview-claudeVSCodePanel';
const CSV = 'Start with the CSV export. Write it and its tests';
const BUDGET = 'What happens if someone sets a budget for a category';
/* A name too long for any session list row. */
const LONG = 'Where the retry delay for the inventory sync is set, and why the staging config overrides it with a longer one';
/* The fake model's plain answer (lib/fake-model.js). */
const PLAIN = 'Done. The retry delay is set in config/sync.yml.';
/* The demo leaves a command running detached on Linux only (lib/demo.js), and detached commands and workers are found
   through /proc, so what the agent map and the dots show of them differs by platform. */
const LINUX = process.platform === 'linux';
/* Where a terminal process cannot be told apart by its screen session (src/claude-elsewhere.js). */
const WINDOWS = process.platform === 'win32';
/* Claude Code's new look (claudeCode.newLook, which lib/demo.js turns on with CLAUDE_CODE_PLUS_UI_NEW_LOOK=1) draws
   some of what the steps show in its own way: an agent's mark and the footer's count of agents, a helper's row,
   thinking without text. */
const NEW_LOOK = process.env.CLAUDE_CODE_PLUS_UI_NEW_LOOK === '1';

/* The helpers the steps share. */

/* The request goes as JSON, where an undefined in an array arrives as null; undefined is what puts a setting back to its
   default. */
const setting = (d, key, value) => d.call('await vscode.workspace.getConfiguration().update(arg[0], arg[1] === null ? undefined : arg[1], vscode.ConfigurationTarget.Global); return true;', [key, value]);
const theme = (d, name) => setting(d, 'workbench.colorTheme', name);
/* Runs Claude Code Plus: Show Status and expands its notification: VS Code shows a long one on a single line until it
   is expanded, and the token mode is at its end. */
const showStatus = async (d) => {
  await d.exec('claudeCodePlus.status');
  await d.sleep(1500);
  await d.exec('notifications.focusFirstToast').catch(() => {});
  await d.exec('notification.expand').catch(() => {});
  await d.sleep(500);
};
/* Drags the top edge of the panel at the bottom until the panel is `to` px tall. */
async function panelTo(d, to) {
  const p = await d.part('workbench.parts.panel');
  if (!p || Math.abs(p.height - to) < 4) return;
  const sash = await d.page.evaluate((edge) => {
    const b = [...document.querySelectorAll('.monaco-sash.horizontal')].map((e) => e.getBoundingClientRect())
      .find((r) => r.width > 200 && Math.abs(r.top + r.height / 2 - edge) < 6);
    return b ? { x: b.left + b.width / 2, y: b.top + b.height / 2 } : null;
  }, p.y);
  if (!sash) return;
  await d.page.mouse.move(sash.x, sash.y);
  await d.sleep(200);
  await d.page.mouse.down();
  await d.page.mouse.move(sash.x, sash.y - (to - p.height), { steps: 10 });
  await d.page.mouse.up();
  await d.sleep(500);
}
/* Whether the panel's Output view shows lines starting with each of `starts`; it draws only the lines scrolled into
   sight. */
const outputShows = (d, starts) => d.page.evaluate((want) => {
  const panel = document.getElementById('workbench.parts.panel');
  const shown = panel ? [...panel.querySelectorAll('.view-lines .view-line')].map((e) => e.textContent.replace(/\u00a0/g, ' ')) : [];
  return want.every((w) => shown.some((l) => l.startsWith(w)));
}, starts);
/* Agent Plus's token mode, and a pause for the extensions to follow it. */
const modeTo = async (d, mode) => { await setting(d, 'agentPlus.tokenMode', mode); await d.sleep(3000); };
/* Waits for Agent Plus's first-install notice asking for a token mode. 'close' closes it, which leaves the mode as it
   is; 'aside' moves it into the list of notifications, unless other notifications show with it. Neither moves the
   mouse, so the first picture keeps the hover the window opened with. */
async function modeNotice(d, how) {
  const toast = d.page.locator('.notifications-toasts .notification-toast-container')
    .filter({ has: d.page.locator('.monaco-button').filter({ hasText: /^\s*Choose a Mode/ }) }).first();
  if (!await d.until(() => toast.isVisible(), 30000, 300)) { d.log('no token mode notice from Agent Plus in 30 s'); return; }
  if (how === 'close') await toast.locator('.codicon-notifications-clear').first().evaluate((e) => e.click());
  if (how === 'aside') {
    const toasts = await d.page.evaluate(() => [...document.querySelectorAll('.notifications-toasts .notification-toast-container')].filter((n) => n.offsetParent).length);
    if (toasts > 1) { d.log('the token mode notice stays at the bottom right: other notifications show with it'); return; }
    await d.quiet();
  }
  if (how && !await d.until(async () => !(await toast.isVisible()), 5000, 200)) d.log(`the token mode notice is still at the bottom right (${how})`);
}

/* Turns a setting off for one step; the undo puts it back to its default. */
const off = (key) => ({
  act: async (d, area) => {
    await setting(d, key, false);
    await d.sleep(2000);
    return area(d);
  },
  undo: async (d) => { await setting(d, key, undefined); await d.sleep(1500); },
});

/* The demo conversation in front, its last reply naming the conversation `t` twice, by its title alone and in corner
   brackets (lib/fake-model.js), and the links the page made of them on screen. A conversation is linked only while it runs,
   so a stopped one is first opened in its tab. */
const mentionLinks = (d, t) => d.conv.locator(`[data-testid="assistant-message"] a[href^="vscode://xnervwang.claude-code-plus/open?session=${t.id}&source="]`);
async function toMentions(d, t, ask) {
  await d.exec('claude-vscode.editor.open', d.sid);
  await d.sleep(800);
  if (ask) await send(d, d.conv, `Name the conversation ${t.id} titled ${t.title}.`);
  if (!await d.until(async () => (await mentionLinks(d, t).count()) >= 2, 20000, 500)) {
    await thread(d, t);
    await d.exec('claude-vscode.editor.open', d.sid);
    await d.sleep(800);
  }
  if (!await d.until(async () => (await mentionLinks(d, t).count()) >= 2, 60000, 500)) {
    throw new Error(`the reply naming "${t.title}" has ${await mentionLinks(d, t).count()} links to it after 60 s`);
  }
  await toBottom(d.conv);
  await d.sleep(800);
}

/* The demo conversation in front, scrolled so that your message containing `text` is at the top. */
async function demoAt(d, text, { focus = false } = {}) {
  await d.exec('claude-vscode.editor.open', d.sid);
  await d.sleep(800);
  await d.focus(focus);
  if (text && !await d.toMessage(d.conv, text)) throw new Error(`no message of yours contains "${text}"`);
  await d.sleep(800);
  await d.away();
}

/* Focus view on or off in any conversation's page, by this extension's footer button. */
async function focusIn(d, frame, on) {
  const btn = frame.locator('[data-ccp-focus-btn]').first();
  const folded = async () => (await btn.getAttribute('data-ccp-fold').catch(() => null)) === 'folded';
  if ((await folded()) === on) return;
  await btn.click();
  await d.until(async () => (await folded()) === on, 5000, 200);
  await d.sleep(600);
}

const IMG = 'img[src^="data:image/"]';
async function toImage(d) {
  await demoAt(d, '', { focus: true });
  const found = await d.until(() => d.conv.evaluate(() => [...document.querySelectorAll('img')].some((i) => /^data:image\//.test(i.src) && i.naturalWidth > 0)), 60000, 500);
  if (!found) {
    const shown = await d.conv.evaluate(() => [...document.querySelectorAll('[title]')].map((e) => e.innerText).filter((t) => /\.png|image/i.test(t)).slice(0, 2).join(' | '));
    throw new Error(`no image was drawn in a reply within 60 s${shown ? `; in its place: ${shown.slice(0, 200)}` : ''}`);
  }
  await d.conv.evaluate(() => [...document.querySelectorAll('img')].find((i) => /^data:image\//.test(i.src)).scrollIntoView({ block: 'center' }));
  await d.sleep(1000);
}
const viewerOpen = (d) => d.conv.evaluate(() => { const v = document.getElementById('ccp-img-view'); return !!v && v.style.display !== 'none'; });
const tocOpen = (frame) => frame.evaluate(() => { const t = document.getElementById('ccp-toc'); return !!t && t.style.display === 'block'; });
const infoOpen = (frame) => frame.evaluate(() => { const b = document.getElementById('ccp-info'); return !!b && b.style.display === 'block'; });

async function openToc(d) {
  if (!await tocOpen(d.conv)) await d.conv.locator('#ccp-toc-handle').click();
  if (!await d.until(() => tocOpen(d.conv), 5000, 200)) throw new Error('the list of your messages did not open');
}
/* Rests on the `n`th row of the open list of your messages, until the row shows that it is under the mouse. */
async function hoverRow(d, n) {
  const row = d.conv.locator('#ccp-toc > div:nth-child(2) > div').nth(n);
  /* The list is drawn again when the conversation's page changes, which drops the highlight until the mouse moves. */
  for (let i = 0; i < 4; i++) {
    await d.away();
    await row.hover();
    await d.sleep(1200);
    if (await row.evaluate((e) => !!e.style.background).catch(() => false)) return;
  }
  throw new Error('the row under the mouse did not stay lit up');
}
async function closeToc(d) { if (await tocOpen(d.conv)) { await d.conv.locator('#ccp-toc-handle').click(); await d.sleep(400); } }

/* Moves the mouse onto an empty spot inside `frame`'s page. A page is told the mouse left an element only when the mouse
   moves within it: jumped straight outside the page, it still counts the mouse as over the last element, and resting on
   that element again starts no hover. */
async function rest(d, frame, at = 'top') {
  const box = await (await frame.frameElement()).boundingBox();
  if (!box) return;
  await d.page.mouse.move(box.x + 30, at === 'top' ? box.y + 70 : box.y + box.height - 12);
  await d.sleep(300);
}

/* This extension's hover label in `frame` for the element `sel`. */
async function hoverLabel(d, frame, sel) {
  await rest(d, frame);
  await frame.locator(sel).first().hover();
  const shown = await d.until(() => frame.evaluate(() => { const b = document.querySelector('[data-ccp-label="1"]'); return !!b && !!b.innerText.trim(); }), 3000, 100);
  if (!shown) throw new Error(`no hover label appeared for ${sel}`);
  await d.sleep(300);
}

/* Claude Code's own session list in the side bar, found again each time: switching views can rebuild its page. Known
   by its rows, in a page without the message box a conversation's page has. */
async function sessionList(d) {
  await d.exec('workbench.view.extension.claude-sessions-sidebar');
  const list = await d.frameWhere(() => !!document.querySelector('[class*="sessionItem_"]') && !document.querySelector('[contenteditable][role="textbox"]'), 60000);
  if (!list) throw new Error('Claude Code\'s session list did not open in 60 s');
  await d.sleep(1500);
  await d.widen();
  return list;
}
/* Conversation `id`'s row in Claude Code's own list: the row's element id ends in the session id. */
const listRow = (list, id) => list.locator(`[class*="sessionItem_"][id$="${id}"]`).first();

/* Opens Agent Plus's session list in the side bar, where this extension lists Claude Code's conversations
   (src/claude-session-list.js), and finds its page again each time, as for Claude Code's own list. */
async function agentList(d) {
  await d.exec('workbench.view.extension.agentPlusSessions');
  const list = await d.frameWhere(() => !!document.querySelector('.sl-root .sl-new'), 30000);
  if (!list) throw new Error('Agent Plus\'s session list did not open in 30 s');
  await d.sleep(1000);
  await d.widen();
  return list;
}
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/* The row titled exactly `title` in Agent Plus's list, outside its Recently closed section. */
const agentRow = (list, title) => list.locator('.sl-section:not([data-key="closed"]) .sl-row')
  .filter({ has: list.locator('.sl-title', { hasText: new RegExp(`^${escapeRe(title)}$`) }) }).first();
/* What that row shows: the dot on its logo, its stripe, whether it is dimmed, how many envelopes and crowns follow its
   title, and the text of its marks and of its count of processes ("· 2 processes"); null while no such row is listed.
   Agent Plus puts that count among the marks up to 1.19, and from 1.20.0 in a span of its own after them, hidden when
   there is no count to show. */
const agentRowState = (list, title) => list.evaluate((t) => {
  const r = [...document.querySelectorAll('.sl-section:not([data-key="closed"]) .sl-row')].find((x) => (x.querySelector('.sl-title') || {}).textContent === t);
  if (!r) return null;
  const text = (e) => ((e || {}).textContent || '').trim();
  return { dot: r.dataset.dot, stripe: r.dataset.stripe, dim: r.classList.contains('sl-elsewhere'), unread: r.querySelectorAll('.sl-unread svg').length,
    crowns: r.querySelectorAll('.sl-crown').length, marks: text(r.querySelector('.sl-marks')), procs: text(r.querySelector('.sl-procs:not(.sl-hidden)')) };
}, title).catch(() => null);
/* Waits up to `ms` for that row to pass `test` and returns its state, or throws with `fails`, the failure in words
   ("is not listed"). Agent Plus draws a change some time after this extension reports it. */
async function agentRowWhere(d, list, title, test, ms, fails) {
  const hit = await d.until(async () => { const s = await agentRowState(list, title); return s && test(s) && s; }, ms, 500);
  if (!hit) throw new Error(`in Agent Plus's session list the row "${title}" ${fails} after ${ms / 1000} s: ${JSON.stringify(await agentRowState(list, title))}`);
  return hit;
}
/* The text of Agent Plus's hover box, or '' while none shows. */
const agentHoverText = (list) => list.evaluate(() => { const h = document.querySelector('.sl-hover'); return h && !h.classList.contains('sl-hidden') ? h.textContent : ''; }).catch(() => '');
/* Hovers over the row titled `title` until the hover box matches `re`, and returns the box's text. The list keeps a
   hover box as it was while the pointer stays on its row, so the pointer leaves the rows first. */
async function agentHover(d, list, title, re) {
  for (let i = 0; i < 3; i++) {
    await rest(d, list, 'bottom');
    await agentRow(list, title).hover({ timeout: 5000 });
    const said = await d.until(async () => { const t = await agentHoverText(list); return re.test(t) && t; }, 5000, 200);
    if (said) return said;
  }
  throw new Error(`the hover box of the row "${title}" in Agent Plus's session list did not say ${re}: ${JSON.stringify(await agentHoverText(list))}`);
}
/* Clicks `label` in the right-click menu of the row titled `title` in Agent Plus's list. */
async function agentMenuPick(d, list, title, label) {
  const item = list.locator('.sl-ctx:not(.sl-ctx-sub) .sl-ctx-item').filter({ hasText: label }).first();
  let offered = null;
  for (let i = 0; i < 3; i++) {
    await agentRow(list, title).click({ button: 'right', timeout: 5000 });
    if (await d.until(() => item.isVisible().catch(() => false), 5000, 200)) { await item.click({ timeout: 3000 }); return; }
    offered = await list.evaluate(() => [...document.querySelectorAll('.sl-ctx:not(.sl-ctx-sub) .sl-ctx-item')].map((x) => x.textContent.trim())).catch(() => null);
    await d.page.keyboard.press('Escape');
    await d.sleep(1000);
  }
  throw new Error(`the menu of the row "${title}" in Agent Plus's session list has no ${label}: ${JSON.stringify(offered)}`);
}
/* The note above Agent Plus's list that asks whether to hide Claude Code's own list, or ''. */
const listQuestion = (list) => list.evaluate(() => {
  const n = [...document.querySelectorAll('.sl-notice')].find((x) => /Hide Claude Code's own session list\?/.test(x.textContent));
  return n ? n.innerText : '';
}).catch(() => '');
/* A conversation's title as the list shows it now: the name it was last given, or the one it started with. */
const titleNow = (d, t) => storedTitle(d, t.id) || t.title;

/* VS Code's modal dialog, drawn in the page with window.dialogStyle "custom". */
const dialog = (d) => d.page.evaluate(() => {
  const e = [...document.querySelectorAll('.monaco-dialog-box')].find((x) => x.offsetParent);
  return e ? e.innerText : null;
});
async function answerDialog(d, label) {
  if (!await dialog(d)) return;
  await d.page.locator('.monaco-dialog-box .monaco-button').filter({ hasText: label }).first().click();
  await d.until(async () => !(await dialog(d)), 5000, 200);
}

/* Whether a page is the page of the fake conversation `q` (ownPageOf): its first message of yours is that
   conversation's first, it holds that conversation's messages and a reply, and, when `box` is set, a message box. Text
   alone does not tell: another conversation's page can hold the same words, as a supervisor's message names the
   conversation by its title. Run in the page, so it uses nothing outside itself. */
function ownPage(q) {
  const mine = document.querySelectorAll('[class*="userMessage_"]:not([data-pinned-line])');
  return mine.length >= q.n && mine[0].innerText.includes(q.ask) && !!document.querySelector('[data-testid="assistant-message"]')
    && (!q.box || !!document.querySelector('[contenteditable][role="textbox"]'));
}
const ownPageOf = (t, box = false) => ({ n: t.turns.length, ask: t.turns[0][0], box });
/*
 * `list` has the form src/conversation-links.js gives the conversations whose processes run. The host keeps sending its
 * own list whenever that changes, and the page draws from the list that came last. The listener added here lasts as
 * long as the page, and a later call on the same page gives it its own list.
 */
async function holdConversations(d, frame, list, rev, need, ms) {
  const drawn = () => frame.evaluate(({ l, rev, need }) => {
    const data = window.__ccpLookHeld = { type: 'from-extension', message: { type: 'ccp_conversations', rev, list: l } };
    if (!need.every(([sel, n]) => document.querySelectorAll(sel).length >= n)) { window.postMessage(data, '*'); return false; }
    if (!window.__ccpLookHolding) {
      window.__ccpLookHolding = true;
      // dispatchEvent delivers synchronously, so the page has the test's list again before it draws.
      window.addEventListener('message', (ev) => {
        const m = ev.data && ev.data.type === 'from-extension' ? ev.data.message : null, held = window.__ccpLookHeld;
        if (m && m.type === 'ccp_conversations' && m.rev !== held.message.rev) window.dispatchEvent(new MessageEvent('message', { data: held }));
      });
    }
    return true;
  }, { l: list, rev, need }).catch(() => false);
  return d.until(drawn, ms, 400);
}
/*
 * Gives the page a list of conversations (holdConversations) in which it finds two of the senders in lib/fake-home.js:
 * Lead as a supervisor of this conversation, Release notes with a blue title colour. Build bot is left out and keeps
 * its session name. quiet-peer's undo closes the tab, and the page that keeps the list with it.
 */
async function peerSenders(d, frame) {
  const t = d.threads[2], [lead, notes] = d.threads, P = require('./lib/fake-home').PEER_SENDERS;
  const list = [
    { sourceId: 'claude-code', label: 'Claude Code', sessionId: t.id, title: t.title, cwd: '', lastActiveAt: 1, supervisors: [lead.id] },
    { sourceId: 'claude-code', label: 'Claude Code', sessionId: lead.id, title: 'Lead', cwd: '', lastActiveAt: 1, procs: [[P[0].pid, P[0].start]] },
    { sourceId: 'claude-code', label: 'Claude Code', sessionId: notes.id, title: 'Release notes', cwd: '', lastActiveAt: 1, color: 'blue', procs: [[P[1].pid, P[1].start]] },
  ];
  const need = [['[data-ccp-peer="supervisor"]', 1], ['[data-ccp-peer-color="blue"]', 1]];
  if (!await holdConversations(d, frame, list, 987654, need, 15000)) throw new Error('the messages from other conversations were not drawn with their senders in 15 s');
  await d.sleep(300);
}
/* A fake conversation of lib/fake-home.js in a tab of its own, and its page. */
async function thread(d, t) {
  await d.exec('claude-vscode.editor.open', t.id);
  const frame = await d.frameWhere(ownPage, 60000, ownPageOf(t));
  if (!frame) throw new Error(`the conversation "${t.title}" did not open in 60 s`);
  await d.sleep(1200);
  return frame;
}
const modelIn = (frame, source) => frame.evaluate((src) => {
  const send = document.querySelector('button[type="submit"][data-permission-mode]');
  const k = send && Object.keys(send).find((x) => x.startsWith('__reactFiber$'));
  for (let n = k ? send[k] : null, i = 0; n && i < 60; n = n.return, i++) {
    const s = n.memoizedProps && n.memoizedProps.session;
    if (!s || !s.agentMapAgents) continue;
    if (!src) return (s.modelSelection && s.modelSelection.value) || null;
    const re = new RegExp(src, 'i'), c = s.claudeConfig && s.claudeConfig.value;
    const o = ((c && c.models) || []).find((m) => m && typeof m.value === 'string' && (re.test(m.value) || re.test(String(m.displayName || ''))));
    if (!o) return null;
    const p = s.setModel({ value: o.value });
    if (p && p.catch) p.catch(() => {});
    return o.value;
  }
  return null;
}, source || '').catch(() => null);
/* The effort level the panel shows, after calling its setEffortLevel(level) when `level` is given. */
const effortIn = (frame, level) => frame.evaluate((lv) => {
  const send = document.querySelector('button[type="submit"][data-permission-mode]');
  const k = send && Object.keys(send).find((x) => x.startsWith('__reactFiber$'));
  for (let n = k ? send[k] : null, i = 0; n && i < 60; n = n.return, i++) {
    const s = n.memoizedProps && n.memoizedProps.session;
    if (!s || !s.agentMapAgents) continue;
    if (lv && typeof s.setEffortLevel === 'function') { const p = s.setEffortLevel(lv); if (p && p.catch) p.catch(() => {}); }
    return (s.effortLevel && s.effortLevel.value) || null;
  }
  return null;
}, level || '').catch(() => null);
/* The text of the model button in a conversation's footer. */
const pillOf = (frame) => frame.evaluate(() => { const b = document.querySelector('[class*="modelPill_"]'); return b ? b.textContent : ''; }).catch(() => '');
/* Closes a conversation's tab, found by its title. The label is compared without the marks Claude Code Plus puts in it
   (a supervisor's crown, for one), which would otherwise keep a supervisor's tab open. */
async function closeTab(d, t) {
  await d.call(`const clean = (l) => String(l || '').replace(new RegExp(arg.mark, 'gu'), '').replace(/[\uFE0E\uFE0F]/g, '').trim().replace(/\u2026$/, '');
    const t = vscode.window.tabGroups.all.flatMap((g) => g.tabs).find((x) => x.input && x.input.viewType === ${JSON.stringify(PANEL_VIEW)}
      && clean(x.label).length >= 12 && arg.title.startsWith(clean(x.label)));
    if (t) await vscode.window.tabGroups.close(t); return !!t;`, { title: t.title, mark: MARK_RE.source });
  await d.sleep(800);
}
/* Sends `text` from a conversation's message box. */
async function send(d, frame, text) {
  await frame.locator('[contenteditable][role="textbox"]').first().click();
  await d.page.keyboard.type(text);
  await d.page.keyboard.press('Enter');
}
const lastReplyHas = (frame, text) => frame.evaluate((t) => {
  const r = [...document.querySelectorAll('[data-testid="assistant-message"]')].pop();
  return !!r && r.innerText.includes(t);
}, text);
/* The conversation scrolled to its end. The message box floats over the bottom of the list, which keeps room under its
   last message for it, so the list is scrolled to its own bottom rather than to the last message's. */
async function toBottom(frame) {
  await frame.evaluate(() => {
    const last = [...document.querySelectorAll('[data-testid="assistant-message"], [class*="userMessage_"]:not([data-pinned-line])')].pop();
    if (!last) return;
    last.scrollIntoView({ block: 'end' });
    for (let s = last.parentElement; s; s = s.parentElement) {
      if (s.scrollHeight > s.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(s).overflowY)) { s.scrollTop = s.scrollHeight; break; }
    }
  });
}
/* A text file opened in the active editor group, which puts the tab in front there into the background. */
async function notesInFront(d) {
  const file = path.join(d.profile.folder, 'notes.txt');
  if (!fs.existsSync(file)) fs.writeFileSync(file, 'Notes for the demo.\n');
  await d.call(`await vscode.window.showTextDocument(vscode.Uri.file(arg[0]), { preview: false, viewColumn: vscode.window.tabGroups.activeTabGroup.viewColumn });
    return true;`, [file]);
  await d.sleep(800);
}
/* The area around the first element of `frame` matching `sel`, kept inside the editor; the editor when there is none. */
async function around(d, frame, sel, padX = 240, padY = 40) {
  const ed = await d.editor();
  const b = await frame.locator(sel).first().boundingBox().catch(() => null);
  if (!b || !ed) return ed;
  const x = Math.max(ed.x, b.x - padX), y = Math.max(ed.y, b.y - padY);
  return { x, y, width: Math.min(ed.x + ed.width, b.x + b.width + padX) - x, height: Math.min(ed.y + ed.height, b.y + b.height + padY) - y };
}
/* The footer's agents button of `frame`: its dot's state and its label, or null. The label is the button's aria-label,
   which starts with the words on the button; from Claude Code 2.1.336 the new look's idle button keeps only its hover
   text there, so the words on the button are put in front of it. */
const agentsButton = (frame) => frame.evaluate(() => {
  const b = document.querySelector('button[data-agents-dot]');
  if (!b) return null;
  const aria = b.getAttribute('aria-label') || '', shown = (b.textContent || '').trim();
  return { dot: b.getAttribute('data-agents-dot'), label: shown && !aria.startsWith(shown) ? `${shown} · ${aria}` : aria };
});
/* Sends `text` and waits for the turn to end: Claude Code asks to run the command it brings, which is allowed. */
async function runAsked(d, frame, text, shown) {
  const before = d.model.seen.length;
  await send(d, frame, text);
  if (!await d.until(() => d.model.seen.slice(before).some((x) => x.tool), 30000, 300)) throw new Error(`"${text}" got no tool call in 30 s`);
  if (await d.until(() => frame.evaluate((c) => /Allow this bash command\?/.test(document.body.innerText) && document.body.innerText.includes(c), shown), 8000, 500)) {
    await permissionButton(frame, 'Yes').click({ timeout: 5000 });
  }
  if (!await d.until(() => d.model.seen.slice(before).some((x) => x.stream && !x.tool && (x.parts || []).includes('tool_result')), 30000, 300)) {
    throw new Error(`the command "${text}" asked for did not come back to the model in 30 s`);
  }
  await d.sleep(3000);
  return before;
}
const permissionAsked = (frame) => frame.evaluate(() => /Allow this bash command\?/.test(document.body.innerText));
const permissionButton = (frame, label) => frame.locator('button, [role="button"]').filter({ hasText: new RegExp(`^\\s*\\d\\s*${label}\\s*$`) }).first();
async function askPermission(d, frame) {
  if (await permissionAsked(frame)) return;
  await send(d, frame, 'Please run the test suite.');
  if (!await d.until(() => permissionAsked(frame), 30000, 500)) throw new Error('Claude Code did not ask for permission to run the command within 30 s');
  await d.sleep(1500);
}
/* This extension's marks: the crown, the envelope in either form, the old bell (src/title-marks.js). */
const CROWN = '\u{1F451}';
const MARK_RE = /\u{1F451}|\u{1F6CE}|\u{1F4E9}|\u2709/u;
const tabLabels = (d) => d.call(`return vscode.window.tabGroups.all.flatMap((g) => g.tabs).filter((x) => x.input
  && String(x.input.viewType || '').endsWith('claudeVSCodePanel')).map((x) => x.label);`, []);
/* The time a notification starts with (src/notice-time.js, in this extension and in Agent Plus): [HH:MM], or
   [HH:MM ZONE] until a page has reported the reader's zone, with the month and day first for another day. */
const NOTICE_TIME = /^\[(?:[A-Z][a-z]{2} \d{1,2} )?\d\d:\d\d(?: [^\]\s]+)?\] /;
const NOTICE_TIME_SAID = 'Every notification starts with the time it was shown in square brackets, such as [14:05] or '
  + '[04:05 UTC].';
/* The texts of the Agent Plus notices on screen as toasts (its src/attention.js), without their time, or null while one
   is still sliding in. */
const needToasts = (d) => d.page.evaluate(() => {
  const items = [...document.querySelectorAll('.notifications-toasts .notification-list-item')].filter((n) => n.offsetParent);
  if (items.some((n) => n.closest('.notification-toast-container').getAnimations({ subtree: true }).some((a) => a.playState === 'running'))) return null;
  return items.map((n) => ((n.querySelector('.notification-list-item-message') || {}).innerText || '').replace(/\s+/g, ' ').trim());
}).then((texts) => (texts ? texts.map((t) => t.replace(NOTICE_TIME, '')) : null)).catch(() => null);
/* Whether the text of a notice says `want`. With conversations of more than one program listed (Codex Plus adds its
   own), Agent Plus starts the text of each notice with the program's name and a colon (its src/attention.js). */
const noticeSays = (text, want) => text === want || (text.endsWith(want) && /^[^"]+: $/.test(text.slice(0, -want.length)));
const NOTICE_SOURCE = 'When Agent Plus lists conversations from more than one program, it prefixes each notification\'s text with the name '
  + 'of the conversation\'s program and a colon, as in "Claude Code: ", followed by the text as given. ' + NOTICE_TIME_SAID;
/* Whether an Agent Plus window's attention file (its src/attention.js) has an item for conversation `id` that passes `test`. */
function attentionHas(d, id, test) {
  const dir = path.join(d.profile.home, '.agent-work-plan', 'attention');
  let names = [];
  try { names = fs.readdirSync(dir).filter((n) => n.endsWith('.json')); } catch (_) { return false; }
  return names.some((n) => {
    try { return (JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')).items || []).some((x) => x.sessionId === id && test(x)); } catch (_) { return false; }
  });
}
/* As working: Agent Plus tells of a reply left unread only in a conversation it has seen working. */
const seenWorking = (d, id) => attentionHas(d, id, (x) => x.activity === 'working');
/* As stopped with a reply not read. */
const seenUnread = (d, id) => attentionHas(d, id, (x) => x.activity === 'stopped' && !!x.unseen);
/* How long Agent Plus can take to see a conversation's new activity: two of its 30 s refreshes (ui.js says why). */
const SEEN_MS = 60000;
/* The status bar box of Agent Plus's Conversations entry. VS Code puts the entry's hover after its text in its
   aria-label; the conversations waiting for you are its last group, under the line below, with "and N more" after the
   tenth. */
const needCountBox = (d) => d.page.evaluate((head) => {
  const e = [...document.querySelectorAll('.statusbar-item')].find((x) => /agentPlus\.conversations$/.test(x.id) && x.offsetParent);
  const label = (e && e.getAttribute('aria-label')) || '', at = label.indexOf(head);
  if (at < 0) return null;
  const lines = label.slice(at + head.length).split('\n').map((l) => l.trim()).filter(Boolean);
  const more = /^and (\d+) more$/.exec(lines[lines.length - 1] || '');
  const n = more ? lines.length - 1 + Number(more[1]) : lines.length;
  const r = e.getBoundingClientRect();
  return n ? { x: r.left, y: r.top, width: r.width, height: r.height, text: String(n), says: e.innerText.trim() } : null;
}, 'Waiting for you to approve something or answer:');
/* The box and text of Agent Plus's Conversations entry in the status bar, whatever it counts; null while it is not shown. */
const needEntry = (d) => d.page.evaluate(() => {
  const e = [...document.querySelectorAll('.statusbar-item')].find((x) => /agentPlus\.conversations$/.test(x.id) && x.offsetParent);
  if (!e) return null;
  const r = e.getBoundingClientRect();
  return { x: r.left, y: r.top, width: r.width, height: r.height, says: e.innerText.trim() };
});
/* How many conversations that text says need you. */
const needTotal = (says) => { const m = /^(\d+) conversations? needs? you$/.exec(says || ''); return m ? Number(m[1]) : 0; };
/*
 * Another window of this machine reporting `items` to Agent Plus, which reads every window's file in the folder they
 * share (its src/attention.js), so this window treats them as conversations of that other window. A file not rewritten
 * for a minute is a window that has gone, and for two minutes Agent Plus gives no second notice for a conversation it
 * saw waiting there, so each step gives its own session ids.
 */
const OTHER_WINDOW = 'look-0000000a.json';
const attentionDir = (d) => path.join(d.profile.home, '.agent-work-plan', 'attention');
function otherWindow(d, items) {
  fs.mkdirSync(attentionDir(d), { recursive: true });
  const file = path.join(attentionDir(d), OTHER_WINDOW);
  const now = Date.now();
  fs.writeFileSync(file + '.tmp', JSON.stringify({ format: 1, at: now, front: [], settled: [], items: items.map((it) => Object.assign({
    sourceId: 'claude-code', source: 'Claude Code', state: 'prompt', activity: 'waiting', unseen: false, steward: false, lastActiveAt: now,
    cwd: path.join(path.dirname(d.profile.folder), 'another-project') }, it)) }) + '\n');
  fs.renameSync(file + '.tmp', file);
}
const noOtherWindow = (d) => { try { fs.unlinkSync(path.join(attentionDir(d), OTHER_WINDOW)); } catch (_) { /* gone */ } };
/* Says to Agent Plus whether this window has the focus: lib/window.js starts it with AGENT_PLUS_TEST_FOCUS=1. null gives
   the word back to VS Code. */
const testFocus = (d, on) => d.call('if (arg === null) delete globalThis.__agentPlusTestFocused; else globalThis.__agentPlusTestFocused = arg; return true;', on);
/* The area of the notice toasts, with padding, once every text in `want` (one text or a list) is among the toasts. */
async function noticeArea(d, want) {
  const wanted = [].concat(want);
  if (!await d.until(async () => { const t = (await needToasts(d)) || []; return wanted.every((w) => t.some((x) => noticeSays(x, w))); }, 20000, 300)) {
    throw new Error(`Agent Plus showed no notices ${JSON.stringify(wanted)} in 20 s: ${JSON.stringify(await needToasts(d))}`);
  }
  await d.sleep(600);
  await d.away();
  const b = await d.page.evaluate(() => {
    const rs = [...document.querySelectorAll('.notifications-toasts .notification-toast-container')].filter((n) => n.offsetParent).map((n) => n.getBoundingClientRect());
    if (!rs.length) return null;
    const x = Math.min(...rs.map((r) => r.left)), y = Math.min(...rs.map((r) => r.top));
    return { x, y, width: Math.max(...rs.map((r) => r.right)) - x, height: Math.max(...rs.map((r) => r.bottom)) - y, w: innerWidth, h: innerHeight };
  });
  if (!b) throw new Error('the notice is not on screen');
  const pad = 24, x = Math.max(0, b.x - pad), y = Math.max(0, b.y - pad);
  return { x, y, width: Math.min(b.w, b.x + b.width + pad) - x, height: Math.min(b.h, b.y + b.height + pad) - y };
}
/* A step for the notice that a conversation in another window is waiting, for the reason `waitingFor`. */
const waitNotice = (sessionId, title, waitingFor, said) => ({
  act: async (d) => {
    await d.exec('notifications.clearAll');
    await testFocus(d, true);
    otherWindow(d, [{ sessionId, title, waitingFor }]);
    return noticeArea(d, said);
  },
  undo: async (d) => { noOtherWindow(d); await d.exec('notifications.clearAll'); await testFocus(d, null); await d.sleep(1500); },
});
/* Two conversations of another window that start to wait while no window has the focus, and the notices (listed in
   `said`) that appear once this window has it again. */
const replayNotice = (a, b, said) => ({
  act: async (d) => {
    await d.exec('notifications.clearAll');
    await testFocus(d, false);
    const before = Number(((await needCountBox(d)) || {}).text) || 0;
    otherWindow(d, [a, b]);
    if (!await d.until(async () => Number(((await needCountBox(d)) || {}).text) === before + 2, 20000, 300)) {
      throw new Error(`Agent Plus did not count the two conversations in 20 s: ${JSON.stringify(await needCountBox(d))}`);
    }
    /* Longer than Agent Plus gathers changes before it shows them or, without the focus, keeps them. */
    if (await d.until(async () => ((await needToasts(d)) || []).length > 0, 4500, 300)) throw new Error('a notice came while the window had no focus');
    await testFocus(d, true);
    return noticeArea(d, said);
  },
  undo: async (d) => { noOtherWindow(d); await d.exec('notifications.clearAll'); await testFocus(d, null); await d.sleep(1500); },
});
const LOOK_ID = (n) => `7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e7${String(n).padStart(2, '0')}`;

/* The name a conversation's transcript stores, from its last custom-title record, or ''. */
function storedTitle(d, id) {
  const projects = path.join(d.profile.home, '.claude', 'projects');
  for (const dir of fs.readdirSync(projects)) {
    const file = path.join(projects, dir, `${id}.jsonl`);
    if (!fs.existsSync(file)) continue;
    const line = fs.readFileSync(file, 'utf8').split('\n').filter((l) => l.includes('"type":"custom-title"')).pop();
    try { return line ? String(JSON.parse(line).customTitle || '') : ''; } catch (_) { return ''; }
  }
  return '';
}
/* Renames a conversation through its session list row's own Rename button, typing `name` over the title it holds. */
async function renameInList(d, list, id, name) {
  const row = listRow(list, id);
  await row.hover();
  await d.sleep(500);
  await row.locator('[title="Rename session"]').first().click();
  await d.sleep(600);
  const held = await row.evaluate((r) => { const e = r.querySelector('[contenteditable]'); return e ? e.textContent : null; });
  if (held === null) throw new Error('the row did not open its rename box');
  await d.page.keyboard.press('Control+A');
  await d.page.keyboard.insertText(name);
  await d.page.keyboard.press('Enter');
  await d.sleep(2000);
  return held;
}
/* The live conversation (the first fake one), opened in a tab of its own the first time and brought to the front after. */
async function live(d) {
  const t = d.threads[0];
  if (!d.liveFrame) d.liveFrame = await thread(d, t);
  else { await d.exec('claude-vscode.editor.open', t.id); await d.sleep(1000); }
  return d.liveFrame;
}
/* The transcript file of conversation `id`. */
function transcriptFile(d, id) {
  const projects = path.join(d.profile.home, '.claude', 'projects');
  for (const dir of fs.readdirSync(projects)) {
    const file = path.join(projects, dir, `${id}.jsonl`);
    if (fs.existsSync(file)) return file;
  }
  return '';
}
/* A conversation of its own whose last turn began when a prompt set with CronCreate fired. The prompt is recorded as
   Claude Code 2.1.337 records it. */
const WAKE_THREAD = { id: LOOK_ID(16), title: 'Watch the nightly build',
  turns: [['Wake me up in two minutes to check the nightly build.', 'I will look at the nightly build in two minutes.']] };
function writeWakeConvo(d) {
  const t = WAKE_THREAD, like = transcriptFile(d, d.threads[0].id);
  const first = JSON.parse(fs.readFileSync(like, 'utf8').split('\n')[0]);
  const base = { isSidechain: false, userType: first.userType, entrypoint: first.entrypoint, cwd: d.profile.folder, sessionId: t.id,
    version: first.version, gitBranch: first.gitBranch };
  const id = (n) => `${t.id.slice(0, 24)}${String(n).padStart(12, '0')}`;
  const at = Date.now() - 4 * 60000, when = (ms) => new Date(at + ms).toISOString();
  const reply = (n, ms, text) => ({ parentUuid: id(n - 1), ...base, type: 'assistant', uuid: id(n), timestamp: when(ms), requestId: `req_look_wake_${n}`,
    message: { id: `msg_look_wake_${n}`, type: 'message', role: 'assistant', model: require('./lib/fake-home').MODEL, content: [{ type: 'text', text }],
      stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1200, cache_creation_input_tokens: 0, cache_read_input_tokens: 18000, output_tokens: 40, service_tier: 'standard' } } });
  const { WAKE_PROMPT, WAKE_REPLY } = require('./lib/fake-model');
  const records = [
    { parentUuid: null, ...base, type: 'user', message: { role: 'user', content: t.turns[0][0] }, uuid: id(1), timestamp: when(0), permissionMode: 'default',
      promptSource: 'user', origin: { kind: 'human' } },
    reply(2, 3000, t.turns[0][1]),
    { parentUuid: id(2), ...base, type: 'user', message: { role: 'user', content: WAKE_PROMPT }, uuid: id(3), timestamp: when(120000), isMeta: true,
      permissionMode: 'default', promptSource: 'system', queueSkipSlashCommands: true, wakeupSource: 'schedule_wakeup', wakeupText: 'as_scheduled',
      rowSource: 'recorded', turnOrigin: 'scheduled', queueSkipAttachments: true },
    reply(4, 123000, WAKE_REPLY),
    { type: 'ai-title', aiTitle: t.title, sessionId: t.id },
    { type: 'last-prompt', lastPrompt: t.turns[0][0], leafUuid: id(4), sessionId: t.id },
  ];
  records.push(require('./lib/fake-home').costState(t.id, records));
  const file = path.join(path.dirname(like), `${t.id}.jsonl`);
  fs.writeFileSync(file, records.map((r) => JSON.stringify(r)).join('\n') + '\n');
  return file;
}
/* Closes that conversation and, once no Claude Code process has it open, removes its transcript; a process that still
   had it open would write it again. */
async function dropWakeConvo(d) {
  await closeTab(d, WAKE_THREAD);
  await d.until(() => !liveOf(d, WAKE_THREAD.id).length, 15000, 500);
  const file = transcriptFile(d, WAKE_THREAD.id);
  if (file) fs.rmSync(file, { force: true });
}
/* Runs the supervisor's script as conversation `asker` would: the tool call that runs it goes in that conversation's
   transcript first, since a window carries out only what the asker's own transcript shows it asked for. */
const RELAY = path.join(__dirname, '..', '..', 'claude-plugin', 'agent-work-plan', 'hooks', 'steward-relay.py');
/* The script as the demo's command lines name it, so that no path on the machine running the steps appears in the
   pictures: the copy that Claude Code installs with the plugin in the demo's home and that a supervisor runs. */
const RELAY_SHOWN = '"$HOME/.claude/plugins/cache/claude-code-plus/agent-work-plan/'
  + `${require('../../claude-plugin/agent-work-plan/.claude-plugin/plugin.json').version}/hooks/steward-relay.py"`;
let relayCalls = 0;
function relay(d, asker, args, input) {
  const line = `python3 ${RELAY_SHOWN} ${args.join(' ')}` + (input ? ` <<'EOF'\n${input}\nEOF` : '');
  const answered = require('./lib/fake-home').appendToolCall(transcriptFile(d, asker), { sessionId: asker, cwd: d.profile.folder,
    uuid: `${asker.slice(0, 24)}${String(790000 + relayCalls++).padStart(12, '0')}`, toolId: `toolu_look_${relayCalls}`, command: line, description: 'Act for the user' });
  const data = path.join(d.profile.home, '.claude', 'plugins', 'data', DATA_NAME);
  return new Promise((resolve) => {
    /* The demo's home, and none of the variables that would point the script at another ~/.claude. */
    const env = Object.assign(require('./lib/env').cleanEnv(path.dirname(d.profile.home)), { CLAUDE_CODE_SESSION_ID: asker });
    const kid = require('./lib/supervisors').spawnWithInput('python3', [RELAY, ...args, data], { env }, input);
    let out = '';
    kid.stdout.on('data', (x) => { out += x; });
    kid.stderr.on('data', (x) => { out += x; });
    kid.on('error', (e) => resolve('could not run the script: ' + e.message));
    kid.on('exit', () => resolve(out.trim()));
  }).then((said) => { answered(said); return said; });
}
/* The Supervisor panel at the bottom, for the conversation in front. */
async function stewardPanel(d) {
  await d.exec('workbench.view.extension.claudeCodePlusSteward');
  const frame = await d.frameWhere(() => /Managed by/.test(document.body ? document.body.innerText : ''), 30000);
  if (!frame) throw new Error('the Supervisor panel did not open in 30 s');
  return frame;
}
const stewardsFile = (d) => path.join(d.profile.home, '.claude', 'plugins', 'data', DATA_NAME, 'stewards.json');
/* Writes a table, under its lock, in which supervisor `lead` leads conversation `t` and supervisor `observer` observes
   it, as the panels would write it if `lead` had ticked it first. Each is one of the demo's threads. */
function leadTable(d, lead, observer, t) {
  const { withLock, writeLocked } = require('../../src/file-lock');
  const file = stewardsFile(d), now = Date.now();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const entry = (s, at) => ({ manages: [t.id], names: { [t.id]: t.title }, at, title: s.title, since: { [t.id]: at } });
  withLock(file, () => writeLocked(file, JSON.stringify({ version: 4, stewards: { [lead.id]: entry(lead, now - 1000), [observer.id]: entry(observer, now) },
    leads: { [t.id]: { lead: lead.id, term: 1, at: now - 1000, why: 'first', was: '' } }, tickets: {}, rev: 1 }, null, 1) + '\n'));
}
const leadOfFile = (d, key) => { try { return (JSON.parse(fs.readFileSync(stewardsFile(d), 'utf8')).leads || {})[key] || null; } catch (_) { return null; } };
/* The command line that runs the supervisor's script with `args`, and `input` in a here-document, as a supervisor writes
   it in a Bash call. The pictures show the line, so its data folder is written under $HOME, like RELAY_SHOWN. */
const relayLine = (d, args, input) => `python3 ${RELAY_SHOWN} ${args.join(' ')} "$HOME/.claude/plugins/data/${path.basename(path.dirname(stewardsFile(d)))}"`
  + (input ? ` <<'EOF'\n${input}\nEOF` : '');
async function severalPanel(d) {
  const [t1, t2] = d.threads.slice(1);
  for (const t of [t1, t2]) { await d.exec('claude-vscode.editor.open', t.id); await d.sleep(1000); }
  fs.mkdirSync(path.dirname(stewardsFile(d)), { recursive: true });
  fs.writeFileSync(stewardsFile(d), JSON.stringify({ version: 3, stewards: {
    [t1.id]: { manages: [t2.id], names: { [t2.id]: t2.title }, at: Date.now() - 1000, title: t1.title },
    [d.sid]: { manages: [t2.id], names: { [t2.id]: t2.title }, at: Date.now() } } }, null, 1) + '\n');
  await d.exec('claude-vscode.editor.open', d.sid);
  await d.sleep(1000);
  const frame = await stewardPanel(d);
  if (!await d.until(() => frame.evaluate(([a, b]) => { const x = document.querySelector(`input[data-id="${a}"]`); const e = document.querySelector(`.eyes[data-eyes="${b}"]`);
    return !!x && x.disabled && !!e; }, [t1.id, t2.id]).catch(() => false), 40000, 1000)) {
    throw new Error(`the box of the supervisor "${t1.title}" is not greyed, or the row of "${t2.title}" has no eye`);
  }
  d.several = frame;
  return frame;
}
/* Brings to the front the conversation that both the demo conversation and another supervisor manage, and waits for
   its panel's line naming its lead. */
async function ledLine(d, frame) {
  await d.exec('claude-vscode.editor.open', d.threads[2].id);
  if (!await d.until(() => frame.evaluate(() => { const p = document.querySelector('.led'); return !!p && /^Led by /.test(p.textContent); }).catch(() => false), 20000, 500)) {
    throw new Error('the Supervisor panel has no line naming the lead of the conversation in front');
  }
  await d.sleep(500);
}
/* Clicks "Lead it from here" in the row the demo conversation observes, and waits for VS Code's dialog. */
async function askTakeOver(d, frame) {
  await d.exec('claude-vscode.editor.open', d.sid);
  const button = frame.locator(`button[data-take-lead="${d.threads[2].id}"]`).first();
  if (!await d.until(() => button.isEnabled().catch(() => false), 20000, 500)) throw new Error('the row has no "Lead it from here" button to click');
  await button.click();
  if (!await d.until(() => dialog(d), 10000, 300)) throw new Error('no dialog asked before the take-over');
}
/* Moves the start of the hand-over under way for `key` back by more than the ten minutes its lead has to finish it,
   under the table's lock, as a window would; the next window to write the table then makes the change itself. */
function passHandOver(d, key) {
  const { withLock, writeLocked } = require('../../src/file-lock');
  withLock(stewardsFile(d), () => {
    const t = JSON.parse(fs.readFileSync(stewardsFile(d), 'utf8'));
    const e = t.leads && t.leads[key];
    if (!e || !e.pending) return;
    e.pending.at = Date.now() - 11 * 60000;
    writeLocked(stewardsFile(d), JSON.stringify(t, null, 1) + '\n');
  });
}
function typed(d, id, text) {
  const at = new Date();
  fs.appendFileSync(transcriptFile(d, id), JSON.stringify({ sessionId: id, cwd: d.profile.folder, isSidechain: false, type: 'user',
    uuid: `${id.slice(0, 24)}${String(795000 + relayCalls++).padStart(12, '0')}`, timestamp: at.toISOString(), permissionMode: 'default',
    promptSource: 'user', origin: { kind: 'human' }, message: { role: 'user', content: text } }) + '\n');
  return at.getTime();
}
/* Brings the demo conversation to the front and ticks `ids` in its Supervisor panel. */
async function stewardOf(d, ids) {
  await d.exec('claude-vscode.editor.open', d.sid);
  await d.sleep(1000);
  const frame = await stewardPanel(d);
  for (const id of ids) {
    const box = frame.locator(`input[data-id="${id}"]`).first();
    if (!await d.until(() => box.isVisible().catch(() => false), 40000, 1000)) throw new Error(`the Supervisor panel does not list ${id}`);
    if (!await box.isChecked()) await box.click();
  }
  await d.sleep(1500);
  return frame;
}
const transcriptHas = (d, id, text) => { try { return fs.readFileSync(transcriptFile(d, id), 'utf8').includes(text); } catch (_) { return false; } };
/* Claude Code's own command line, of the newest build installed in the cache. */
const claudeCli = (d) => {
  const dir = fs.readdirSync(d.profile.exts).filter((n) => n.startsWith('anthropic.claude-code-')).sort().pop();
  return dir ? path.join(d.profile.exts, dir, 'resources', 'native-binary', 'claude') : '';
};
/* Records of the Claude Code processes still running with the demo's home. */
const liveRecords = (d) => {
  const dir = path.join(d.profile.home, '.claude', 'sessions');
  let names = [];
  try { names = fs.readdirSync(dir).filter((n) => /^\d+\.json$/.test(n)); } catch (_) { return []; }
  return names.map((n) => { try { return JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')); } catch (_) { return null; } })
    .filter((r) => r && (() => { try { process.kill(r.pid, 0); return true; } catch (e) { return !!(e && e.code === 'EPERM'); } })());
};
const liveOf = (d, id) => liveRecords(d).filter((r) => r.sessionId === id);
const panelsRunning = (d) => liveRecords(d).filter((r) => r.entrypoint === 'claude-vscode').map((r) => r.sessionId);

/* The agent map steps: the conversation they use, the worker's session id, and the two scheduled prompts. */
const mapThread = (d) => d.threads[1];
const MAP_WORKER = 'c0ffee00-2222-4222-8333-555555555555';
const MAP_SCHEDULES = [
  { id: 'c4d5e6f7', prompt: 'Check whether the nightly build has finished, and report the tests that failed.' },
  { id: 'd5e6f7a8', prompt: 'Summarise yesterday\'s merged pull requests for the stand-up.' },
];
/*
 * The two prompts' times are chosen from the clock so that neither comes due while the steps run: Claude Code fires a
 * due prompt of the folder itself, in a conversation of its own choosing, which would change the cards and that
 * conversation. Cron fields are in the machine's local time, as Claude Code reads them. The 20-minute prompt last fired
 * 7 minutes ago, in the slot at the start of that minute, so its next slot is 12 to 13 minutes away; the daily one fires
 * at half past the hour 12 hours from now, and its last time was before the prompt was made.
 */
function mapScheduleTimes(now) {
  const fired = now - 7 * 60000;
  const slot = new Date(fired).getMinutes() % 20;
  const daily = new Date(now + 12 * 3600000).getHours();
  return [
    { cron: `${slot},${slot + 20},${slot + 40} * * * *`, lastFiredAt: fired },
    { cron: `30 ${daily} * * *` },
  ];
}
/* Whether `frame` shows the agent map. */
const mapShown = (frame) => frame.evaluate(() => [...document.querySelectorAll('[role="dialog"] h3')].some((h) => h.textContent.trim() === 'Agent map' && !!h.offsetParent));
/* Opens the agent map of `frame`'s conversation: with the footer's agents button where there is one, and otherwise with
   /tasks, which also opens it. `ready`, a regular expression, is what the map's text must match first. */
async function openMap(d, frame, ready) {
  if (!await mapShown(frame)) {
    const button = frame.locator('button[data-agents-dot]').first();
    if (await button.isVisible().catch(() => false)) await button.click({ timeout: 5000 });
    else await send(d, frame, '/tasks');
  }
  if (!await d.until(() => mapShown(frame), 10000, 300)) throw new Error('the agent map did not open');
  if (ready) {
    const has = () => frame.evaluate((re) => {
      const dialog = [...document.querySelectorAll('[role="dialog"]')].find((x) => /Agent map/.test(x.textContent));
      return !!dialog && new RegExp(re).test(dialog.textContent);
    }, ready);
    /* The host reads a conversation's claude --bg sessions from its transcript on a timer of its own. */
    if (!await d.until(has, 60000, 500)) throw new Error(`the agent map did not show ${ready} within 60 s`);
  }
  await d.sleep(1200);
  /* Moves the pointer off inside the page first, so that a card the dialog opened under it gets its mouse-leave event.
     */
  await rest(d, frame);
  await d.away();
}
const closeMap = async (d) => { await d.page.keyboard.press('Escape'); await d.sleep(500); };
/* Clicks open the first of the map's folded cards whose text matches `re`, and scrolls it into the middle of the map. */
async function openCard(d, frame, re) {
  const done = await frame.evaluate((src) => {
    const dialog = [...document.querySelectorAll('[role="dialog"]')].find((x) => /Agent map/.test(x.textContent));
    const row = dialog && [...dialog.querySelectorAll('details > summary')].find((x) => new RegExp(src).test(x.textContent));
    if (!row) return false;
    row.click();
    /* Scrolls the map's own list to centre the card. scrollIntoView would also scroll the frames around the panel,
       which have a few pixels to spare, and move the whole panel up. */
    const card = row.parentElement;
    let box = card.parentElement;
    while (box && box !== dialog.parentElement && !(box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
    if (box && box !== dialog.parentElement) {
      const b = box.getBoundingClientRect(), c = card.getBoundingClientRect();
      box.scrollTop += c.top + c.height / 2 - (b.top + b.height / 2);
    }
    return true;
  }, re.source);
  if (!done) throw new Error(`the map has no folded card matching ${re}`);
  await d.sleep(1000);
  await rest(d, frame);
  await d.away();
}
/* Starts `argv` with setsid in conversation `sid`'s name, as a command it left running detached (Linux only). It runs
   under `timeout`, for the reason given in lib/demo.js. */
function detachFor(d, sid, argv) {
  const env = Object.assign(require('./lib/env').cleanEnv(path.dirname(d.profile.home)), { CLAUDE_CODE_SESSION_ID: sid });
  require('child_process').spawnSync('sh', ['-c', 'setsid timeout 3600 "$@" < /dev/null > /dev/null 2>&1 &', 'sh', ...argv], { env, cwd: d.profile.folder, stdio: 'ignore' });
}
/* The sleep that lib/demo.js starts detached under the demo conversation's session id ends after half an hour, and a
   full run takes longer. The steps expect it to be running, so between two steps one with less than DEMO_SLEEP_LEFT_S
   to go is replaced: some steps take minutes, and one that ends during a step leaves the map without it. */
const DEMO_SLEEP_S = 1800, DEMO_SLEEP_LEFT_S = 300;
/* Claude Code Plus reads the running work every 10 s (extension.js), so a sleep that started or ended since its last
   read is not yet in the footer. */
const WORK_SCAN_MS = 12000;
async function keepDemoSleep(d) {
  if (!LINUX) return;
  const mark = `CLAUDE_CODE_SESSION_ID=${d.sid}`;
  const pid = fs.readdirSync('/proc').find((p) => {
    if (!/^\d+$/.test(p)) return false;
    try { return fs.readFileSync(`/proc/${p}/cmdline`, 'utf8') === `sleep\u0000${DEMO_SLEEP_S}\u0000` && fs.readFileSync(`/proc/${p}/environ`, 'utf8').split('\0').includes(mark); } catch (_) { return false; }
  });
  let left = 0;
  if (pid) {
    try {
      /* starttime, the 22nd field of stat, in clock ticks of 1/100 s since boot; the fields after the command name
         start at the 3rd. */
      const started = Number(fs.readFileSync(`/proc/${pid}/stat`, 'utf8').replace(/^.*\) /s, '').split(' ')[19]) / 100;
      left = DEMO_SLEEP_S - (Number(fs.readFileSync('/proc/uptime', 'utf8').split(' ')[0]) - started);
    } catch (_) { left = 0; }
    if (left > DEMO_SLEEP_LEFT_S) return;
    try { process.kill(Number(pid)); } catch (_) { /* it has just ended */ }
  }
  detachFor(d, d.sid, ['sleep', String(DEMO_SLEEP_S)]);
  d.log(pid ? `replaced the demo conversation's detached sleep, which had ${Math.round(left)} s left`
    : 'started the demo conversation\'s detached sleep again: the one lib/demo.js started has ended');
  /* Until the next read, the footer can still show the sleep that ended, so the wait for its button starts after it. */
  await d.sleep(WORK_SCAN_MS);
  await d.until(() => d.conv.evaluate(() => [...document.querySelectorAll('button, [role="button"]')].some((b) => /\bdetached\b/.test(b.textContent))).catch(() => false), 30000, 500);
}
const scheduleFile = (d) => path.join(d.profile.folder, '.claude', 'scheduled_tasks.json');
function addSchedules(d, sid) {
  const file = scheduleFile(d);
  const held = JSON.parse(fs.readFileSync(file, 'utf8'));
  const now = Date.now();
  const times = mapScheduleTimes(now);
  held.tasks = (held.tasks || []).filter((t) => !MAP_SCHEDULES.some((m) => m.id === t.id)).concat(MAP_SCHEDULES.map((m, i) => ({ id: m.id,
    cron: times[i].cron, prompt: m.prompt, createdAt: now - 3600000, ...times[i], recurring: true,
    createdBySessionId: sid, createdInProject: d.profile.folder, ...require('./lib/demo').setByThisProcess() })));
  fs.writeFileSync(file, JSON.stringify(held, null, 2));
}
function removeSchedules(d) {
  try {
    const held = JSON.parse(fs.readFileSync(scheduleFile(d), 'utf8'));
    held.tasks = (held.tasks || []).filter((t) => !MAP_SCHEDULES.some((m) => m.id === t.id));
    fs.writeFileSync(scheduleFile(d), JSON.stringify(held, null, 2));
  } catch (_) { /* no file */ }
}
/* Stops what the agent map steps started: on Linux every process started in those conversations' names in the demo's
   folder, and on every platform the claude --bg sessions and the worker, by their session records. The fake conversations
   have the same session ids in every run, so a process of another run at the same time is told apart by its folder. */
function stopMapWork(d, ids) {
  const marks = ids.map((id) => `CLAUDE_CODE_SESSION_ID=${id}`);
  const ours = (p) => { try { const at = fs.readlinkSync(`/proc/${p}/cwd`); return at === d.profile.folder || at.startsWith(d.profile.folder + path.sep); } catch (_) { return false; } };
  if (process.platform === 'linux') {
    for (const p of fs.readdirSync('/proc').filter((x) => /^\d+$/.test(x))) {
      try { if (fs.readFileSync(`/proc/${p}/environ`, 'utf8').split('\0').some((v) => marks.includes(v)) && ours(p)) process.kill(Number(p), 'SIGTERM'); } catch (_) { /* gone */ }
    }
  }
  /* A record's pid may since have gone to another process, so on Linux the process must still have the demo's home as its
     HOME; elsewhere another process's environment cannot be read, and the records are minutes old. */
  const home = `HOME=${d.profile.home}`;
  const stillOurs = (pid) => { if (process.platform !== 'linux') return true; try { return fs.readFileSync(`/proc/${pid}/environ`, 'utf8').split('\0').includes(home); } catch (_) { return false; } };
  const dir = path.join(d.profile.home, '.claude', 'sessions');
  let names = [];
  try { names = fs.readdirSync(dir); } catch (_) { return; }
  for (const n of names) {
    try { const r = JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')); if ((r.kind === 'bg' || r.sessionId === MAP_WORKER) && stillOurs(r.pid)) process.kill(r.pid, 'SIGTERM'); } catch (_) { /* gone */ }
  }
}
/*
 * Ends the conversation in the secondary side bar. Closing the side bar does not: Claude Code keeps its page there, and
 * the conversation in it running, while the side bar is closed, and shuts a conversation there down only when VS Code
 * disposes that page, which happens when the view leaves its container. Claude Code's view is in the side bar only
 * while claude-code:doesNotSupportSecondarySidebar is unset (Claude Code sets it on VS Code builds older than 1.106
 * alone). The side bar stays closed until the key is unset, so that the view then comes back with no page until it is
 * next shown. `frame` is the side bar's
 * page when known.
 */
async function endSideChat(d, frame, ended, left) {
  const key = 'claude-code:doesNotSupportSecondarySidebar';
  await d.exec('workbench.action.closeAuxiliaryBar').catch(() => {});
  await d.exec('setContext', key, true);
  try {
    if (frame && !await d.until(() => frame.isDetached(), 15000, 300)) throw new Error('the side bar\'s page was not closed within 15 s');
    if (!await d.until(ended, 30000, 500)) throw new Error(`${left()} 30 s after the side bar's page was taken away`);
  } finally {
    await d.exec('setContext', key, false);
  }
}

/* Transcripts of a `claude --bg`, a `claude -p`, a `claude -p` that a conversation ran from Bash and a daemon session,
   written with the demo's home (lib/fake-home.js). */
const BACKGROUND_SESSIONS = require('./lib/fake-home').BACKGROUND;
const [BACKGROUND_TITLE, PRINT_TITLE, PROBE_TITLE] = BACKGROUND_SESSIONS.map((b) => b.title);
const DAEMON_TITLE = BACKGROUND_SESSIONS.find((b) => !b.listedWhenShown).title;

/* The steps. */

const STEPS = [
  /* The demo conversation, dark theme. */
  {
    name: 'conversation', features: ['timestamps', 'reply-figures', 'user-messages', 'navigation', 'self-check'],
    expect: 'A conversation in an editor tab with its tool rows shown (rows headed Bash, Read, Edit, Write and the like, with IN '
      + 'and OUT boxes). Each of your own messages starts with a date and time and appears in a box with a blue bar down '
      + 'its left edge. The box is filled with a blue that reads plainly as blue, not grey; the text is easy to read against it. Every row of a reply starts with a small grey date and time: a thinking row, a text row, and each tool row, where '
      + 'the time is the tool\'s start and end joined by an arrow, on a line of its own above the tool\'s name. The first row of '
      + 'each reply also shows, after its time, how long the turn had taken, the model and its effort (for example "22s . '
      + 'opus-5-5 xhigh"). A narrow column of buttons runs down the right edge and covers no letters. No warning banner from '
      + 'the page. The tab\'s logo carries a filled red dot at its top right: no turn runs, and the demo\'s work plan has '
      + 'asked you a question since your last message' + (LINUX ? ', which the dot shows rather than the command the demo '
        + 'left running detached. ' : '. ')
      + 'The tab\'s title ends without an envelope.',
    unchanged: null,
    act: async (d) => { await demoAt(d, CSV); return d.editor(); },
  },
  {
    name: 'token-mode-notice', features: ['token-mode'],
    expect: 'The notice that asked which token mode to use (shown at the bottom right, or by now moved into the list of '
      + 'notifications) has been answered: its Choose a Mode... button opened the list of modes. '
      + 'The notice and the list are gone, nothing covers the panel\'s footer, the list of '
      + 'notifications is closed, and the token mode entry in the status bar still says All.',
    unchanged: 'The side bar, the tab bar and the conversation look as before.',
    act: async (d) => {
      const button = (where) => d.page.locator(`${where} .monaco-button`).filter({ hasText: /^\s*Choose a Mode/ }).first();
      let btn = button('.notifications-toasts');
      if (!await btn.isVisible().catch(() => false)) {
        await d.exec('notifications.showList');
        await d.sleep(800);
        btn = button('.notifications-center');
      }
      if (!await btn.isVisible().catch(() => false)) {
        await d.exec('notifications.hideList').catch(() => {});
        throw new Error('no notice about token modes was on screen or in the list of notifications');
      }
      await btn.click();
      const list = () => d.page.evaluate(() => { const q = document.querySelector('.quick-input-widget'); return !!q && !!q.offsetParent && /All features/.test(q.innerText); });
      if (!await d.until(list, 10000, 300)) throw new Error('Choose a Mode... opened no list of the modes');
      /* The list opens with the mode in use selected: All features. */
      await d.page.keyboard.press('Enter');
      await d.until(async () => !(await list()), 5000, 300);
      await d.exec('notifications.hideList').catch(() => {});
      await d.sleep(500);
      await d.away();
      return d.body();
    },
  },

  {
    /* The demo's settings answer the first start's question beforehand (lib/demo.js), so this step asks it through the command. */
    name: 'managed-updates-question', features: ['managed-updates'],
    expect: 'At the bottom right is a notice whose text, after the time in brackets, begins '
      + '"Let Claude Code Plus manage updates for Claude Code?" and says that VS Code will '
      + 'stop updating Claude Code automatically and that Claude Code Plus installs each new version once its patches work '
      + 'with it; the notice has two buttons, Manage Updates and Keep Automatic Updates. Nothing else in the window changed.',
    unchanged: 'The side bar, the tab bar, the conversation and the panel footer look as before.',
    act: async (d) => {
      d.exec('claudeCodePlus.checkClaudeCodeUpdate').catch(() => {});
      const toast = d.page.locator('.notifications-toasts .notification-toast-container')
        .filter({ has: d.page.locator('.monaco-button').filter({ hasText: /^\s*Manage Updates/ }) }).first();
      if (!await d.until(() => toast.isVisible(), 15000, 300)) throw new Error('no question about Claude Code\'s updates in 15 s');
      await d.sleep(800);
      return d.body();
    },
    undo: async (d) => {
      const no = d.page.locator('.notifications-toasts .monaco-button').filter({ hasText: /^\s*Keep Automatic Updates/ }).first();
      if (await no.isVisible().catch(() => false)) await no.click();
      await d.sleep(1000);
    },
  },

  {
    name: 'focus-view-on', features: ['focus-view'],
    expect: 'Focus view is on: your messages and the text of the replies, with each run of thinking and tool calls folded into '
      + 'one short row (such as "Thinking" or "2 tool calls" with a small arrow) that opens on a click. No tool row itself is '
      + 'shown (no Bash or Write header, no IN or OUT box). No row holds only a dot with no text, no fold row says "0 tool '
      + 'calls", and there are no large empty gaps. Your messages and the reply text still carry their times.',
    unchanged: 'The tab bar, the side bar and the message box with its footer look as before; the same messages of yours '
      + 'appear in the same order.',
    act: async (d) => { await demoAt(d, CSV, { focus: true }); return d.editor(); },
  },
  {
    name: 'footer-focus-hover', features: ['footer-buttons', 'focus-view'],
    expect: 'The mouse rests on the Focus view button in the footer under the message box. A hover label for it says that '
      + 'Focus view is on and that a click shows the thinking and tool calls again. The label lies wholly inside the panel '
      + 'and is readable; the footer\'s buttons do not overlap one another.',
    unchanged: 'The conversation above the message box is as before: Focus view on, the same rows.',
    act: async (d) => { await demoAt(d, CSV, { focus: true }); await hoverLabel(d, d.conv, '[data-ccp-focus-btn]'); return d.editor(); },
    undo: (d) => rest(d, d.conv),
  },
  {
    name: 'footer-mute-hover', features: ['chime-mute', 'footer-buttons'],
    expect: 'The mouse rests on the mute button in the footer (a music note), before any click. Its hover label says that a '
      + 'chime sounds when a turn finishes or Claude waits, and that a click mutes it. The label is wholly inside the panel.',
    unchanged: 'The conversation above the message box is as before.',
    act: async (d) => { await demoAt(d, CSV, { focus: true }); await hoverLabel(d, d.conv, '[data-ccp-mute]'); return d.editor(); },
    undo: (d) => rest(d, d.conv),
  },
  {
    name: 'footer-muted', features: ['chime-mute', 'footer-buttons'],
    expect: 'The mute button has just been clicked, so the chimes are muted: the music note is drawn dimmed and struck '
      + 'through. The mouse rests on it again, and its hover label now says the chimes are muted and that a click brings '
      + 'them back.',
    unchanged: 'The conversation above the message box is as before.',
    act: async (d) => {
      await demoAt(d, CSV, { focus: true });
      await d.conv.locator('[data-ccp-mute]').first().click();
      await d.sleep(500);
      await hoverLabel(d, d.conv, '[data-ccp-mute]');
      return d.editor();
    },
    undo: async (d) => { await d.conv.locator('[data-ccp-mute]').first().click(); await d.sleep(400); await rest(d, d.conv); },
  },
  {
    name: 'footer-info-hover', features: ['footer-buttons', 'session-info'],
    expect: 'The mouse rests on the info button (an "i") in the footer. Its hover label says what the button shows: the session '
      + 'id, process id, starting folder, transcripts and token mode. The label is wholly inside the panel and readable.',
    unchanged: 'The conversation above the message box is as before; the mute button is back in its normal (not muted) look.',
    act: async (d) => { await demoAt(d, CSV, { focus: true }); await hoverLabel(d, d.conv, '[data-ccp-info]'); return d.editor(); },
    undo: (d) => rest(d, d.conv),
  },
  /* The bar above the message box, drawn from the demo conversation's plan. */
  {
    name: 'plan-bar', features: ['plan-bar'],
    expect: 'Right above the message box is a bar exactly as wide as the box, starting with a list mark and "Plan" in bold, '
      + 'followed by exactly two rounded bubbles (first a yellow speech-bubble mark and "11" on a yellow tint, then a purple '
      + 'circle and "5" on a purple tint) and a stretch of empty space before the solid amber section on the right with a '
      + 'question mark and "4 to decide" in dark letters, not red, followed by an arrow. The bar is one line, nothing in it is '
      + 'cut at the top or bottom, and it does not cover the message box. Like the message box, it floats over the conversation, '
      + 'which scrolls on behind it: reply text may show cut off at the bar\'s top edge and beside its ends, but none is drawn '
      + 'on top of the bar.',
    unchanged: 'The conversation above the bar and the message box below it are as before.',
    act: async (d) => {
      await demoAt(d, CSV, { focus: true });
      const shown = () => d.conv.evaluate(() => { const b = document.querySelector('[data-agent-plus-plan-bar]'); return !!b && !!b.offsetParent; });
      if (!await d.until(shown, 30000, 500)) {
        const there = await d.conv.evaluate(() => { const b = document.querySelector('[data-agent-plus-plan-bar]'); return b ? `hidden (${b.style.display || 'shown'})` : 'not in the page'; });
        throw new Error(`no plan bar above the message box: the bar is ${there}`);
      }
      await d.away();
      return around(d, d.conv, '[data-agent-plus-plan-bar]', 40, 140);
    },
  },
  {
    name: 'plan-bar-hover', features: ['plan-bar'],
    expect: 'The mouse rests on the word "Plan" in the plan bar, whose border is drawn in the focus colour. A box next to it '
      + 'shows first "21 rows not done", with no row title above it, then the open rows, each with its number and a mark '
      + 'for its state in its state\'s colour, each nested row indented below its parent. Nothing in the box is cut off or '
      + 'outside the window.',
    unchanged: 'The bar reads as before.',
    act: async (d) => {
      await demoAt(d, CSV, { focus: true });
      await d.conv.locator('[data-agent-plus-plan-bar] .apb-name').first().hover({ timeout: 10000 });
      if (!await d.until(() => d.conv.evaluate(() => !!document.querySelector('[data-agent-plus-plan-bar-list]')), 5000, 200)) {
        throw new Error('no list of open rows appeared over the plan bar');
      }
      return d.editor();
    },
    undo: (d) => rest(d, d.conv),
  },
  /* The same list for a plan whose waiting rows say what they wait for (`awaits`): another row of the plan, and a
     conversation that no source lists, so that its title is the one the row recorded. The demo's plan is put back
     afterwards. */
  {
    name: 'plan-bar-awaits', features: ['plan-bar'],
    expect: 'The mouse rests on the word "Plan" in the plan bar. A box next to it shows first "1.2 Write the JSON exporter", '
      + 'then "5 rows not done", then the open rows 1 Export the orders, 1.2 Write the JSON exporter, 2 Import the orders, '
      + '3 Hand the export over and 4 Document the export, each with its number and a mark for its state. 1.2 is indented below 1. '
      + 'Under "2 Import the orders" a second line reads waiting for row 1.1 "Write the CSV exporter" (done), and under "3 '
      + 'Hand the export over" one reads waiting for "Review the export before it ships". Both are in the link colour and '
      + 'start under the row\'s number, where its line starts after the mark. Nothing in the box is cut off or outside the window.',
    unchanged: 'The conversation above the bar and the message box below it are as before. The bar\'s bubbles and the Work plan '
      + 'view in the side bar, if it is open, now show the plan this step writes instead of the demo\'s.',
    act: async (d) => {
      const plan = path.join(path.dirname(stewardsFile(d)), `${d.sid}.json`);
      d.awaitsPlan = { file: plan, had: fs.existsSync(plan) ? fs.readFileSync(plan, 'utf8') : null };
      fs.writeFileSync(plan, JSON.stringify({ nodes: [
        { title: 'Export the orders', state: 'doing', children: [{ title: 'Write the CSV exporter', state: 'done' }, { title: 'Write the JSON exporter', state: 'doing' }] },
        { title: 'Import the orders', state: 'waiting', waitingOn: 'other', awaits: { row: '1.1' } },
        { title: 'Hand the export over', state: 'waiting', waitingOn: 'session',
          awaits: { session: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e770', title: 'Review the export before it ships' } },
        { title: 'Document the export', state: 'todo' }] }, null, 2));
      await demoAt(d, CSV, { focus: true });
      const links = () => d.conv.evaluate(() => document.querySelectorAll('[data-agent-plus-plan-bar-list] [role="link"]').length);
      const shown = await d.until(async () => {
        await d.conv.locator('[data-agent-plus-plan-bar] .apb-name').first().hover({ timeout: 10000 });
        if (await d.until(async () => (await links()) === 2, 3000, 200)) return true;
        await d.away();
        return false;
      }, 30000, 500);
      if (!shown) throw new Error(`expected 2 links under waiting rows in the plan bar's list, found ${await links()}`);
      return d.editor();
    },
    undo: async (d) => {
      const p = d.awaitsPlan;
      if (p) { if (p.had === null) { try { fs.unlinkSync(p.file); } catch (_) { /* never written */ } } else fs.writeFileSync(p.file, p.had); }
      await rest(d, d.conv);
    },
  },
  /* The same bar while one of the demo's threads leads the demo conversation and another observes it (stewards.json),
     which Agent Plus reads through this extension's stewardsOf and puts in the plan summary. The table names the two by
     titles about as long as a conversation's own (at most 32 characters wide), so that the hover box shows their marks. */
  {
    name: 'plan-bar-supervisor', features: ['plan-bar'],
    expect: 'The plan bar right above the message box, as wide as the box, with its bubbles and the solid amber "4 to decide" '
      + 'section as before. Between that section and the arrow at the right end are a compass in the text colour and '
      + '"Supervisor: Inventory sync", or "Inventory sync" alone where the bar has no room for "Supervisor: ", then "not open" '
      + 'in grey. The mouse rests on the title, which is underlined, and a box next to the bar shows "Supervisors of this '
      + 'conversation", then "Inventory sync (lead, not open)" and "Nightly export (observing, not open)", each with a compass. '
      + 'Nothing in the bar or the box is cut off or outside the window.',
    unchanged: 'The conversation above the bar and the message box below it are as before.',
    act: async (d) => {
      const file = stewardsFile(d);
      d.planBarTable = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
      const [lead, observer] = d.threads;
      leadTable(d, { id: lead.id, title: 'Inventory sync' }, { id: observer.id, title: 'Nightly export' },
        { id: d.sid, title: storedTitle(d, d.sid) || 'The demo conversation' });
      await demoAt(d, CSV, { focus: true });
      const sel = '[data-agent-plus-plan-bar] .apb-sup';
      if (!await d.until(() => d.conv.evaluate((s) => { const l = document.querySelector(s); return !!l && !!l.offsetParent && /not open/.test(l.textContent); }, sel), 60000, 500)) {
        const now = await d.conv.evaluate((s) => { const l = document.querySelector(s); return l ? l.textContent : 'no label'; }, sel);
        throw new Error(`the plan bar shows no lead supervisor marked not open after 60 s (${now})`);
      }
      await d.conv.locator(sel).first().hover({ timeout: 10000 });
      if (!await d.until(() => d.conv.evaluate(() => !!document.querySelector('[data-agent-plus-plan-bar-list]')), 5000, 200)) {
        throw new Error('no list of the supervisors appeared over the plan bar');
      }
      return d.editor();
    },
    undo: async (d) => {
      const { withLock, writeLocked } = require('../../src/file-lock');
      const file = stewardsFile(d);
      withLock(file, () => writeLocked(file, d.planBarTable !== null ? d.planBarTable
        : JSON.stringify({ version: 5, stewards: {}, leads: {}, tickets: {} }, null, 1) + '\n'));
      await rest(d, d.conv);
    },
  },
  {
    name: 'image-in-reply', features: ['reply-images', 'user-messages'],
    expect: 'A reply that shows a bar chart inside the conversation. The chart is drawn at a moderate size: no more than about '
      + '640 by 480 px in this picture, clearly narrower than the conversation column, and large enough to read its labels; '
      + 'not stretched, not cut off, not a thumbnail. At the top, the message the reply answers ("Before the colours: ...") '
      + `is pinned${NEW_LOOK ? ', folded to two lines with an arrow at its right' : ''}. It has the blue bar down its left `
      + 'edge, a blue fill and its date and time in front of its text.',
    unchanged: 'The tab bar, the side bar and the footer look as before.',
    act: async (d) => { await toImage(d); await d.away(); return d.editor(); },
  },
  {
    name: 'image-opened', features: ['reply-images'],
    expect: 'The chart from the reply, after a click on it, shown large over the conversation on a dark backdrop that covers '
      + 'the whole panel. The chart fills most of the panel\'s width or height, keeps its shape, and is not cut off.',
    unchanged: 'Outside the panel (tab bar, side bar, status bar) everything looks as before.',
    act: async (d) => {
      await toImage(d);
      await d.conv.locator(IMG).first().click();
      if (!await d.until(() => viewerOpen(d), 5000, 200)) throw new Error('a click on the image did not open it large');
      await d.sleep(600);
      return d.editor();
    },
  },
  {
    name: 'image-closed', features: ['reply-images'],
    expect: 'The conversation after the large chart was closed with Escape: no dark backdrop and no large chart over the panel; '
      + 'the chart shows again at its moderate size inside the reply. No turn was stopped: no "interrupted" text.',
    unchanged: 'The conversation behind the backdrop in the previous picture is the same as here: the same reply and chart.',
    act: async (d) => {
      if (!await viewerOpen(d)) {
        await toImage(d);
        await d.conv.locator(IMG).first().click();
        if (!await d.until(() => viewerOpen(d), 5000, 200)) throw new Error('a click on the image did not open it large');
        await d.sleep(400);
      }
      await d.page.keyboard.press('Escape');
      if (!await d.until(async () => !(await viewerOpen(d)), 5000, 200)) throw new Error('Escape did not close the large image');
      await d.sleep(400);
      await d.away();
      return d.editor();
    },
  },
  {
    name: 'model-kept-reopened', features: ['model-per-conversation'],
    expect: 'The bottom of a conversation reopened after Haiku was picked in it: the model '
      + 'button in the footer, beside the message box, names Haiku, not the Sonnet or Opus model the conversation had before. '
      + 'Neither the footer nor the message box is cut off.',
    unchanged: null,
    act: async (d) => {
      const t = d.threads[1];
      let frame = await thread(d, t);
      const was = await modelIn(frame);
      if (!d.modelWas) d.modelWas = was || 'default';
      const picked = await modelIn(frame, 'haiku');
      if (!picked) throw new Error('the model picker offers no Haiku model');
      if (!await d.until(async () => /haiku/i.test(await pillOf(frame)), 10000, 300)) throw new Error('the footer did not name Haiku after the pick');
      await closeTab(d, t);
      frame = await thread(d, t);
      if (!await d.until(async () => /haiku/i.test(await pillOf(frame)), 20000, 300)) {
        throw new Error('opened again, the footer names ' + JSON.stringify(await pillOf(frame)));
      }
      await d.away();
      return d.editor();
    },
    /* Before the tab closes, the first model is picked again and kept. agent-plus-row-click opens this conversation
       from Agent Plus's list and expects it closed until then, and the list orders open rows before closed ones. */
    undo: async (d) => {
      const t = d.threads[1];
      const frame = await thread(d, t);
      if (d.modelWas) {
        const back = await modelIn(frame, '^' + d.modelWas.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$');
        if (back) await d.until(async () => (await modelIn(frame)) === back, 10000, 300);
      }
      d.modelWas = null;
      await d.sleep(2000);
      await closeTab(d, t);
    },
  },
  {
    name: 'effort-kept-reopened', features: ['effort-per-conversation'],
    expect: 'The bottom of a conversation reopened after its effort level was set to Low: the model button in the footer, '
      + 'beside the message box, reads the model name and then Low. Nothing at the bottom of the panel is cut off.',
    unchanged: null,
    act: async (d) => {
      const t = d.threads[1];
      let frame = await thread(d, t);
      if (!await d.until(async () => !!(await effortIn(frame)), 20000, 300)) throw new Error('the panel shows no effort level');
      if (!d.effortWas) d.effortWas = await effortIn(frame);
      await effortIn(frame, 'low');
      if (!await d.until(async () => (await effortIn(frame)) === 'low', 10000, 300)) throw new Error('the effort level did not become Low');
      await d.sleep(1500);
      await closeTab(d, t);
      frame = await thread(d, t);
      if (!await d.until(async () => (await effortIn(frame)) === 'low', 30000, 300)) {
        throw new Error('opened again, the panel shows the effort level ' + JSON.stringify(await effortIn(frame)));
      }
      if (!await d.until(async () => /\bLow\b/.test(await pillOf(frame)), 10000, 300)) {
        throw new Error('opened again, the footer\'s model button says ' + JSON.stringify(await pillOf(frame)));
      }
      await d.away();
      return d.editor();
    },
    /* Puts back the conversation's earlier level, then closes the tab. */
    undo: async (d) => {
      const t = d.threads[1];
      const frame = await thread(d, t);
      if (d.effortWas) {
        await effortIn(frame, d.effortWas);
        await d.until(async () => (await effortIn(frame)) === d.effortWas, 10000, 300);
      }
      d.effortWas = null;
      await d.sleep(2000);
      await closeTab(d, t);
    },
  },
  {
    name: 'navigation-list', features: ['navigation'],
    expect: 'The list of your messages, opened from the narrow column of buttons on the right edge: each row a time and then the '
      + 'message\'s opening words, the times lined up in one column, a filter box at the top. A message too long for its row '
      + 'ends in an ellipsis rather than being cut in the middle of a letter. Exactly one row, the one under the mouse, is '
      + 'highlighted. The list does not cover the column of buttons.',
    unchanged: 'The conversation behind the list is scrolled to your message "What happens if someone sets a budget for a '
      + 'category...", wherever it was before, and its tool rows are shown again; the side bar is as before.',
    act: async (d) => {
      await demoAt(d, BUDGET);
      await openToc(d);
      await d.away();
      await hoverRow(d, 3);
      return d.editor();
    },
  },
  {
    name: 'navigation-filter', features: ['navigation'],
    expect: 'The same list with "budget" typed into its filter box: only the rows of messages that contain that word are left, '
      + 'each still with its time; no empty rows, no rows of other messages.',
    unchanged: 'The conversation behind the list and the column of buttons are as before.',
    act: async (d) => {
      await demoAt(d, BUDGET);
      await openToc(d);
      const box = d.conv.locator('#ccp-toc input').first();
      await box.click();
      await box.fill('budget');
      await d.sleep(800);
      await d.away();
      return d.editor();
    },
    undo: async (d) => { await d.conv.locator('#ccp-toc input').first().fill('').catch(() => {}); await closeToc(d); },
  },
  {
    name: 'rail-next', features: ['navigation'],
    expect: 'The list is closed. After a click on the down arrow of the narrow column of buttons on the right edge, the '
      + 'conversation has scrolled to your next message, "Leave the README for later, I\'ll write that part myself. Commit '
      + 'what\'s done.", which now sits at or near the top of the panel.',
    unchanged: 'The tab bar, the side bar and the footer are as before; only the conversation has scrolled.',
    act: async (d) => {
      await demoAt(d, BUDGET);
      await closeToc(d);
      const next = await d.conv.evaluate(() => {
        const rail = document.getElementById('ccp-toc-rail');
        const b = rail && [...rail.querySelectorAll('[title]')].find((e) => /^Next message/.test(e.title) && e.offsetParent);
        if (!b) return null;
        const r = b.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
      if (!next) throw new Error('the column of buttons on the right edge has no button for the next message');
      const frame = await (await d.conv.frameElement()).boundingBox();
      await d.page.mouse.click(frame.x + next.x, frame.y + next.y);
      await d.sleep(1500);
      await d.away();
      return d.editor();
    },
  },
  {
    name: 'context-meter', features: ['context-meter'],
    expect: 'The mouse rests on the small round usage meter in the footer under the message box; the meter is visible. A box '
      + 'above it says how much of the context window is used, with a breakdown by category and a line on what the work plan '
      + 'added. Every percentage in it is between 0 and 100; the box lies wholly inside the panel with its text wrapped, not '
      + 'cut off at an edge.',
    unchanged: 'The conversation is scrolled back to your message about a budget for a category; the tab bar and side bar are '
      + 'as before.',
    act: async (d) => {
      await demoAt(d, BUDGET);
      const meter = d.conv.locator('button[class*="usageButtonV2"]').first();
      if (!await meter.count()) throw new Error('there is no usage meter in the footer');
      await meter.hover();
      await d.sleep(3000);
      return d.editor();
    },
    undo: (d) => d.away(),
  },
  {
    name: 'info-box', features: ['session-info', 'token-mode'],
    expect: 'The information box opened from the footer\'s info button: labelled rows for the session id, the process id, '
      + 'the starting folder, the transcript and its size, and the token mode (which matches the token mode entry in the status '
      + 'bar of the whole-window picture). The rows are aligned and readable and lie inside the panel; long paths wrap or end '
      + 'in an ellipsis rather than running off the edge.',
    unchanged: 'The conversation behind the box is as before; the meter\'s box is gone.',
    act: async (d) => {
      await demoAt(d, BUDGET);
      if (!await infoOpen(d.conv)) await d.conv.locator('[data-ccp-info]').first().click();
      if (!await d.until(() => infoOpen(d.conv), 5000, 200)) throw new Error('the information box did not open');
      await d.away();
      return d.editor();
    },
    undo: async (d) => { if (await infoOpen(d.conv)) { await d.conv.locator('[data-ccp-info]').first().click(); await d.sleep(400); } },
  },
  {
    name: 'agent-map', features: ['agent-map'],
    expect: 'The agent map, opened from the footer\'s button that counts background work ('
      + (LINUX ? '"1 detached . 1 timer"' : '"1 timer"') + '). At the top a small bold heading THIS CONVERSATION and the '
      + 'conversation\'s own card, which starts with a red dot' + (NEW_LOOK ? ' in a thin red ring' : '') + ': the demo\'s work '
      + 'plan has asked you a question since your last message' + (LINUX ? ', which the card shows rather than the detached '
        + 'command that is running.' : '.')
      + ' Then, each after a thin line and each headed in capitals with a count badge: '
      + (LINUX ? 'DETACHED COMMANDS 1, a card with a green dot titled "sleep 1800" and its process id, start time and running time under it; ' : '')
      + 'SCHEDULED PROMPTS 1, a card with an orange dot (the prompt will be delivered when it is due), the start of its prompt '
      + '("Every Monday morning, ...") and "0 9 * * 1 . never fired" '
      + 'under it. No "0 agents" line anywhere. Cards are readable and inside the box.',
    unchanged: 'The conversation behind the map is as before; the information box is closed.',
    act: async (d) => {
      await demoAt(d, BUDGET);
      const button = d.conv.locator('button, [role="button"]').filter({ hasText: /\bdetached\b|\btimer\b/ }).first();
      if (!await d.until(() => button.isVisible().catch(() => false), 60000, 500)) throw new Error('the footer\'s button for background work counted nothing in 60 s');
      await d.until(() => d.conv.evaluate(() => /\bdetached\b/.test(document.body.innerText)), process.platform === 'linux' ? 30000 : 1, 500);
      await button.click({ timeout: 5000 });
      await d.sleep(1500);
      await d.away();
      return d.editor();
    },
    undo: async (d) => { await d.page.keyboard.press('Escape'); await d.sleep(400); },
  },
  {
    name: 'narrow', features: ['narrow-panel', 'timestamps', 'reply-figures', 'navigation'],
    expect: 'The conversation in a narrow editor, about 400 px wide, with tool rows shown. Every line of reply text wraps inside '
      + 'the panel: no word is cut off at the right edge. Each row\'s time and figures fit or wrap; they do not push past the '
      + 'edge or squeeze a tool\'s name or description. The column of buttons on the right edge covers no letters. Code blocks '
      + 'and tables may be cut at the edge only if they scroll sideways; a tool\'s IN box may cut a long command line at its '
      + 'right edge, as it does in a wide editor.',
    unchanged: 'The side bar shows the same view as before, only wider.',
    act: async (d) => {
      const ed = await d.editor(), sb = await d.sidebar();
      /* When the pointer jumps out of the page to the sash, the page keeps its last position, and once the editor is
         narrower it shows the hover of whatever lies there now; so the pointer is first moved to a blank margin. */
      if (ed) await d.page.mouse.move(ed.x + 6, ed.y + Math.round(ed.height / 2));
      if (ed && sb && ed.width > 420) await d.sideTo(sb.width + ed.width - 400);
      await demoAt(d, CSV);
      return d.editor();
    },
  },
  {
    name: 'narrow-footer', features: ['narrow-panel', 'footer-buttons'],
    expect: 'The bottom of the same narrow editor: the message box and its footer. The footer\'s buttons (this extension\'s '
      + 'and Claude Code\'s own) fit in the width or wrap onto another line; none overlaps another, none is cut in half at the '
      + 'edge, and the usage meter is visible.',
    unchanged: 'The editor is as narrow as before and shows the same messages.',
    act: async (d) => {
      const ed = await d.editor(), sb = await d.sidebar();
      if (ed && sb && ed.width > 420) await d.sideTo(sb.width + ed.width - 400);
      const e = await d.editor();
      return { x: e.x, y: e.y + e.height - 260, width: e.width, height: 260 };
    },
    undo: (d) => d.sideTo(460),
  },
  {
    name: 'quiet-peer-shown', features: ['quiet-replies', 'peer-messages'],
    expect: 'A short conversation in a second tab, with Focus view off. After your message "Add a dry-run flag to the cleanup '
      + 'script." and its reply come three messages from other conversations, each in a box of its own with a grey fill and a '
      + 'bar down its left edge, under a label: the first "Message from supervisor Lead", a middle dot and "not from you", with a '
      + 'purple bar; '
      + 'the second "Message from Release notes", with a blue bar; the third "Message from @Build bot", with a grey bar. In the '
      + 'first two labels the name is a link. Each label starts with its message\'s time, in the same small grey type '
      + 'as the time in front of your message, the three a minute apart. Inside each box is Claude Code\'s own row '
      + 'with the start of the message ("Check the cleanup script\'s dry run...", "The release notes are drafted...", '
      + '"The nightly build passed.") and a small arrow at its end, without the words "Message from", and nothing '
      + 'covers the first letters of that text. '
      + (NEW_LOOK ? 'Each message is followed by its Bash row. The new look draws no row for thinking that has no text.'
        : 'The first is followed by a Thinking row, its Bash row and a second Thinking row; the second and third by their Bash row '
          + 'alone.')
      + ' The first row after each box has a line with its time and how long the turn had taken: a few seconds, '
      + 'such as "3s", not minutes.'
      + ' Below the third comes one more Bash row, the answer to a notice from Claude Code Plus, for which Claude Code draws no '
      + 'row of its own; the message box may cover it. The lone dash each of them got as its reply is not shown anywhere, and '
      + 'no row holds only a dot. The conversation is scrolled so that the first box is just below the copy of your message '
      + 'that stays at the top.',
    unchanged: 'The side bar is back to its earlier width; the first tab is still there.',
    act: async (d) => {
      const frame = await thread(d, d.threads[2]);
      await focusIn(d, frame, false);
      await peerSenders(d, frame);
      /* The copy of your message that stays at the top while the conversation scrolls would cover the first box. */
      await frame.evaluate(() => {
        const s = document.querySelector('[data-ccp-peer]');
        if (!s) return;
        s.scrollIntoView({ block: 'start' });
        let p = s.parentElement;
        while (p && p.scrollHeight <= p.clientHeight + 1) p = p.parentElement;
        if (p) p.scrollTop -= 90;
      }).catch(() => {});
      await d.away();
      return d.editor();
    },
  },
  {
    name: 'quiet-peer', features: ['quiet-replies', 'focus-view', 'peer-messages'],
    expect: 'The same short conversation with Focus view on: your message "Add a dry-run flag to the cleanup script." and its '
      + 'reply, then the three messages from other conversations, each still in its box with its label, the time at '
      + 'the label\'s start, and its bar as in '
      + 'quiet-peer-shown.jpg (purple for supervisor Lead, blue for Release notes, grey for @Build bot), each followed by one '
      + 'folded row such as "1 tool call" for what was done in answer to it. The notice from Claude Code Plus is not on screen '
      + 'at all: no fold row for it, no row holding only a dot, no lone dash, no blank gap before the message box.',
    unchanged: 'The tab bar and the side bar are as before.',
    act: async (d) => {
      const frame = await thread(d, d.threads[2]);
      await focusIn(d, frame, true);
      await d.sleep(800);
      await peerSenders(d, frame);
      await d.away();
      return d.editor();
    },
    undo: async (d) => { const frame = await thread(d, d.threads[2]); await focusIn(d, frame, false); await closeTab(d, d.threads[2]); },
  },
  /* WAKE_THREAD, first in the dark theme and then in the light one. */
  {
    name: 'wake-badge', features: ['wake-badge'],
    expect: NEW_LOOK
      ? 'The conversation "Watch the nightly build" in a tab: your message "Wake me up in two minutes to check the nightly build." and '
        + 'its reply, then a box drawn like your own messages, with the blue bar down its left edge and the blue fill. A small rounded '
        + 'pill with a dark grey fill and a mid grey border sits on its own line at the top of the box. It shows only "Scheduled '
        + 'wake-up" in light grey, regular-weight text and has no icon. Below it is Claude Code\'s own line: a clock icon, the time and "Scheduled task '
        + 'started", on the same blue fill as the rest of the box with no darker band behind it; then the prompt "Wake-up check: see whether the nightly build has finished." The reply "The nightly build finished '
        + 'with no failures." follows. The pill does not cover the clock line or the prompt, and nothing in the box is cut off.'
      : 'The conversation "Watch the nightly build" in a tab: you see your message "Wake me up in two minutes to check the nightly '
        + 'build." and the reply to it. The next reply answers the timer prompt: "The nightly build finished with no failures." In '
        + 'Claude Code\'s old look, neither a prompt box nor the text "Wake-up check: see whether the nightly build has finished." '
        + 'appears between the replies. No grey "Scheduled wake-up" pill appears anywhere.',
    unchanged: null,
    act: async (d) => {
      writeWakeConvo(d);
      const frame = await thread(d, WAKE_THREAD);
      await d.until(() => lastReplyHas(frame, require('./lib/fake-model').WAKE_REPLY), 20000, 500);
      if (NEW_LOOK && !await d.until(() => frame.evaluate(() => {
        const b = document.querySelector('[data-not-typed="fired"] [class*="userMessage_"]');
        return !!b && getComputedStyle(b, '::before').content !== 'none';
      }), 15000, 300)) throw new Error('the fired prompt was drawn without its badge');
      /* The prompt is not one the user typed, so the list of their messages has no row for it. */
      if (NEW_LOOK && await frame.evaluate(() => {
        const list = document.getElementById('ccp-toc'), rows = list && list.children[1] ? Array.from(list.children[1].children) : [];
        return rows.some((r) => /Wake-up check/.test(r.textContent));
      })) throw new Error('the fired prompt is listed with the user\'s messages');
      await toBottom(frame);
      await d.away();
      return NEW_LOOK ? around(d, frame, '[data-not-typed="fired"]', 240, 120) : d.editor();
    },
  },
  {
    name: 'wake-badge-light', features: ['wake-badge', 'light-theme'],
    expect: NEW_LOOK
      ? 'The same conversation in the light theme. The pill at the top of the fired prompt\'s box is a very light grey with a mid grey '
        + 'border and dark grey text, "Scheduled wake-up", readable on the light background and set apart from the blue fill of the box; '
        + 'Claude Code\'s clock line and the prompt below it are as before, the clock line on the box\'s light blue fill with no white band behind it.'
      : 'In Claude Code\'s old look, the same conversation in the light theme shows your message and its reply, followed by "The '
        + 'nightly build finished with no failures." There is no box for the timer prompt and no '
        + '"Scheduled wake-up" pill.',
    unchanged: 'The messages and the layout, apart from the colours.',
    act: async (d) => {
      await theme(d, 'Default Light Modern');
      await d.sleep(2500);
      if (!transcriptFile(d, WAKE_THREAD.id)) writeWakeConvo(d);
      const frame = await thread(d, WAKE_THREAD);
      await toBottom(frame);
      await d.away();
      return NEW_LOOK ? around(d, frame, '[data-not-typed="fired"]', 240, 120) : d.editor();
    },
    undo: async (d) => { await theme(d, 'Default Dark Modern'); await d.sleep(2500); await dropWakeConvo(d); },
  },

  /* Settings turned off, one at a time, on the demo conversation. */
  {
    name: 'off-timestamps', features: ['timestamps'], ...off('claudeCodePlus.show.timestamps'),
    expect: 'The conversation with this extension\'s times switched off: your messages and the reply rows no longer start with '
      + 'its grey date and time (Claude Code may show its own, shorter times instead). The reply figures (duration, model) '
      + 'may remain. Nothing else is missing, and no gap is left where the times were.',
    unchanged: 'The same messages and rows, in the same place, as in conversation.jpg in this folder, the first step\'s close-up '
      + 'of this conversation, apart from the times.',
    area: async (d) => { await demoAt(d, CSV); return d.editor(); },
  },
  {
    name: 'off-reply-duration', features: ['reply-figures'], ...off('claudeCodePlus.show.replyDuration'),
    expect: 'The times are back. The first row of each reply shows its time and the model and effort, but no longer how long the '
      + 'turn took (no "22s"-style figure); no doubled separator dot is left where it was.',
    unchanged: 'The same messages and rows in the same place.',
    area: async (d) => { await demoAt(d, CSV); return d.editor(); },
  },
  {
    name: 'off-model-name', features: ['reply-figures'], ...off('claudeCodePlus.show.modelName'),
    expect: 'The durations are back, but the model and effort names are gone from the replies\' rows (no "opus-5-5 xhigh"); no '
      + 'dangling separator dot is left after the duration.',
    unchanged: 'The same messages and rows in the same place.',
    area: async (d) => { await demoAt(d, CSV); return d.editor(); },
  },
  {
    name: 'off-toc', features: ['navigation'], ...off('claudeCodePlus.show.toc'),
    expect: 'The model names are back. The narrow column of buttons on the right edge is gone, and the conversation does not '
      + 'keep an empty strip where it was wider than needed; nothing else changed.',
    unchanged: 'The same messages and rows; the footer is unchanged.',
    area: async (d) => { await demoAt(d, CSV); return d.editor(); },
  },
  {
    name: 'off-context-meter', features: ['context-meter'], ...off('claudeCodePlus.show.contextMeter'),
    expect: 'The column of buttons is back on the right edge. With this setting off, Claude Code decides alone whether the round '
      + 'usage meter shows in the footer, so it may be gone; the other footer buttons stay in place without a gap that looks '
      + 'broken.',
    unchanged: 'The conversation above the message box is as before.',
    area: async (d) => { await demoAt(d, CSV); return d.editor(); },
  },
  {
    name: 'off-footer-info', features: ['session-info', 'footer-buttons'], ...off('claudeCodePlus.show.footerInfo'),
    expect: 'The usage meter is back. The info button (an "i") is gone from the footer; the other footer buttons stay, without '
      + 'overlapping.',
    unchanged: 'The conversation above the message box is as before.',
    area: async (d) => { await demoAt(d, CSV); return d.editor(); },
  },
  {
    name: 'off-footer-focus', features: ['focus-view', 'footer-buttons'], ...off('claudeCodePlus.show.footerPlainView'),
    expect: 'The info button is back. The Focus view button is gone from the footer; the other footer buttons stay, without '
      + 'overlapping.',
    unchanged: 'The conversation above the message box is as before.',
    area: async (d) => { await demoAt(d, CSV); return d.editor(); },
  },
  {
    name: 'off-footer-mute', features: ['chime-mute', 'footer-buttons'], ...off('claudeCodePlus.show.footerMute'),
    expect: 'The Focus view button is back. The mute button (a music note) is gone from the footer; the other footer buttons '
      + 'stay, without overlapping.',
    unchanged: 'The conversation above the message box is as before.',
    area: async (d) => { await demoAt(d, CSV); return d.editor(); },
  },
  {
    name: 'off-reply-images', features: ['reply-images'], ...off('claudeCodePlus.show.replyImages'),
    expect: 'The mute button is back. In the reply where the chart was, there is no picture: a box shows the image\'s text and '
      + 'its file path instead (or Claude Code\'s own "[Image]" placeholder), readable and inside the column.',
    unchanged: 'The tab bar and side bar are as before, and so is the footer except for the Focus view button, now on: the test '
      + 'turns Focus view on and scrolls the box that took the chart\'s place to the middle of the conversation.',
    area: async (d) => {
      await demoAt(d, '', { focus: true });
      /* Scrolling to your last message is not enough: the replies after it can be tall enough to put the box under the
         plan bar and the message box, which sit over the bottom of the conversation. */
      const boxShown = () => d.conv.evaluate(() => {
        const box = [...document.querySelectorAll('span[title]')].filter((e) => /\.(png|jpe?g|gif|webp|svg)$/i.test(e.title)).pop()
          || [...document.querySelectorAll('span, div, p')].filter((e) => !e.childElementCount && e.textContent.trim() === '[Image]').pop();
        if (box) box.scrollIntoView({ block: 'center' });
        return !!box;
      });
      if (!await d.until(boxShown, 10000, 500)) {
        await d.conv.evaluate(() => { const m = [...document.querySelectorAll('[class*="userMessage_"]:not([data-pinned-line])')].pop(); if (m) m.scrollIntoView({ block: 'start' }); });
      }
      await d.sleep(800);
      return d.editor();
    },
  },
  {
    name: 'off-detached', features: ['agent-map'], ...off('claudeCodePlus.show.detachedCommands'),
    expect: 'The chart is drawn again in the reply. The footer\'s button for background work '
      + (LINUX ? 'no longer counts the detached command: it says only "1 timer"' : 'says "1 timer", as before')
      + ' (or is gone if nothing else is counted), and its dot is orange: nothing runs, and the scheduled prompt will be delivered '
      + 'when it is due.',
    unchanged: 'The conversation above the message box has the same messages and rows as before, scrolled further down to bring '
      + 'the chart into view.',
    area: async (d) => { await demoAt(d, '', { focus: true }); await toImage(d); return d.editor(); },
  },
  {
    name: 'off-user-edge', features: ['user-messages'], ...off('claudeCodePlus.userMessageEdge'),
    expect: 'The footer counts the detached command again. Your own messages no longer have the blue bar down their left '
      + 'edge or the blue fill; the boxes are otherwise unchanged and their text does not shift oddly.',
    unchanged: 'The replies and tool rows are as in the first picture of this conversation.',
    area: async (d) => { await demoAt(d, CSV); return d.editor(); },
  },
  {
    name: 'user-color', features: ['user-messages'],
    expect: 'Your messages have their bar and blue fill back. Their text is now light green and still easy to read on the '
      + 'tint. Replies keep their usual colors.',
    unchanged: 'The same messages and rows in the same place.',
    act: async (d) => { await setting(d, 'claudeCodePlus.userMessageColor', '#90EE90'); await d.sleep(2000); await demoAt(d, CSV); return d.editor(); },
    undo: async (d) => { await setting(d, 'claudeCodePlus.userMessageColor', undefined); await d.sleep(1500); },
  },
  {
    name: 'main-off', features: ['main-switch'],
    expect: 'After Claude Code Plus: Turn Off: your messages are in their usual color again, and the times and the reply '
      + 'figures are all gone (Claude Code may show its own times). The column of buttons on the right edge and the footer '
      + 'buttons, which have switches of their own, may stay.',
    unchanged: 'The same messages and rows in the same place.',
    act: async (d) => { await d.exec('claudeCodePlus.disable'); await d.sleep(2500); await demoAt(d, CSV); return d.editor(); },
  },
  {
    name: 'main-on', features: ['main-switch'],
    expect: 'After Claude Code Plus: Toggle On/Off: the times and the reply figures are back on your messages and on every row of '
      + 'the replies, as in the first picture of this conversation.',
    unchanged: 'The same messages and rows in the same place.',
    act: async (d) => { await d.exec('claudeCodePlus.toggle'); await d.sleep(2500); await demoAt(d, CSV); return d.editor(); },
  },

  /* The steps on Agent Plus's session list, then those on Claude Code's own list, whose view this extension hides when
     asked and from which it leaves out background sessions. */
  {
    name: 'official-list-question', features: ['official-list-question'],
    expect: 'Agent Plus\'s session list in the side bar. Above its rows, a note that starts with the Claude Code logo says that Agent '
      + 'Plus now lists your Claude Code conversations and asks whether to hide Claude Code\'s own session list, naming the setting '
      + 'that changes it later; two buttons follow, Hide It and Keep It. The note\'s text wraps inside the side bar, and neither '
      + 'button is cut off or drawn over the text.',
    unchanged: 'The editor shows the same conversation as before.',
    act: async (d) => {
      const list = await agentList(d);
      if (!await d.until(() => listQuestion(list), 15000, 300)) throw new Error('no note above Agent Plus\'s list asks whether to hide Claude Code\'s own list');
      await d.away();
      return d.sidebar();
    },
    /* Answered with Keep It, which leaves Claude Code's own list shown and takes the note away. */
    undo: async (d) => {
      const list = await agentList(d);
      const keep = list.locator('.sl-notice .sl-note-btn').filter({ hasText: 'Keep It' }).first();
      if (await keep.isVisible().catch(() => false)) {
        await keep.click();
        await d.until(async () => !(await listQuestion(list)), 10000, 300);
      }
      await d.away();
    },
  },
  {
    name: 'agent-plus-session-list', features: ['agent-plus-session-list', 'official-list-question', 'dot-stopped'],
    expect: 'After the click on "Keep It", the note above Agent Plus\'s session list is gone. The rows now occupy '
      + 'its space. The list shows Claude Code\'s conversations in this folder, each row starting with the Claude '
      + 'Code logo and ending with how long ago it was last active. They are the demo conversation in the editor, '
      + '"Find where the retry delay for the inventory sync is set", "Why does the nightly export skip archived '
      + 'rows?" and "Add a dry-run flag to the cleanup script". The demo conversation comes first and has a pin. '
      + 'A solid blue stripe at the start of its row marks it as open in this window. "Why does the nightly '
      + 'export skip archived rows?" is written in blue. '
      + (LINUX ? 'A small, hollow red ring appears at the top right of the demo conversation\'s logo: its work plan has '
        + 'asked you a question since your last message, and the command the conversation left detached is still running. '
        : 'A small red dot appears at the top right of the demo conversation\'s logo: its work plan has asked you a question '
        + 'since your last message, and nothing runs. ')
      + 'No other logo has a dot, and no row has an envelope or a crown. None of the sessions run in the background ("' + BACKGROUND_TITLE + '", "' + PRINT_TITLE
      + '", "' + PROBE_TITLE + '", "' + DAEMON_TITLE + '") is listed. A RECENTLY CLOSED band, folded or open, holds the '
      + 'conversations whose tabs earlier steps closed, "Add a dry-run flag to the cleanup script" and "Why does the nightly '
      + 'export skip archived rows?", and the row of each of them starts with a solid grey stripe. An ACCOUNT & USAGE band '
      + 'may sit at the top; a later step looks at it.',
    unchanged: 'The rows are those of the picture before, moved up where the note was.',
    act: async (d) => {
      const list = await agentList(d);
      /* The step before answers the question; when this step runs without it, it answers the question itself. */
      if (await listQuestion(list)) {
        await list.locator('.sl-notice .sl-note-btn').filter({ hasText: 'Keep It' }).first().click();
        await d.until(async () => !(await listQuestion(list)), 10000, 300);
      }
      for (const t of d.threads) await agentRowWhere(d, list, titleNow(d, t), () => true, 30000, 'is not listed');
      await d.away();
      return d.sidebar();
    },
  },
  {
    name: 'agent-plus-row-click', features: ['agent-plus-session-list'],
    expect: 'Clicking the "Why does the nightly export skip archived rows?" row in Agent Plus\'s session '
      + 'list gave the conversation its own active editor tab. Its row now starts with the same solid blue '
      + 'stripe as the demo conversation\'s row.',
    unchanged: 'The other rows of the list are as before.',
    act: async (d) => {
      const t = d.threads[1], title = titleNow(d, t);
      const list = await agentList(d);
      await agentRow(list, title).click({ timeout: 5000 });
      const front = () => d.call(`const t = vscode.window.tabGroups.activeTabGroup.activeTab;
        return !!t && !!t.input && t.input.viewType === ${JSON.stringify(PANEL_VIEW)} && !!t.label && arg.startsWith(t.label.replace(/\u2026$/, ''));`, t.title);
      if (!await d.until(front, 30000, 500)) throw new Error(`a click on the row "${title}" did not bring its conversation to the front in a tab`);
      await agentRowWhere(d, list, title, (s) => s.stripe === 'here', 15000, 'has no stripe of a conversation open here');
      await d.sleep(1500);
      await d.away();
      return d.body();
    },
    undo: async (d) => { await closeTab(d, d.threads[1]); await d.exec('claude-vscode.editor.open', d.sid); await d.sleep(800); },
  },
  /* Temporary conversations (src/temporary.js): Agent Plus's hourglass, which Claude Code Plus takes only in a tab. */
  {
    name: 'temporary-toggle', features: ['temporary-conversations'],
    expect: 'In Agent Plus\'s session list, the hourglass at the right end of the New bar is pressed: it has a highlighted '
      + 'background and a thin border. New in sidebar beside it is greyed out, and New in tab is not.',
    unchanged: 'The rows of the list are as before.',
    act: async (d) => {
      const list = await agentList(d);
      await list.locator('.sl-new-temp').click({ timeout: 5000 });
      if (!await d.until(async () => await list.locator('.sl-new-temp').getAttribute('aria-pressed') === 'true', 5000, 200)) throw new Error('the hourglass did not stay pressed');
      await d.sleep(600);
      return d.body();
    },
    undo: async (d) => {
      const list = await agentList(d);
      if (await list.locator('.sl-new-temp').getAttribute('aria-pressed').catch(() => null) === 'true') await list.locator('.sl-new-temp').click({ timeout: 5000 });
      await d.away();
    },
  },
  {
    name: 'temporary-tab', features: ['temporary-conversations'],
    expect: 'A new Claude Code tab is in front with an empty conversation, its title starting with an hourglass. In Agent '
      + 'Plus\'s session list in the side bar, the hourglass of the New bar is no longer pressed.',
    unchanged: 'The rows of the list are as before: the new conversation has no row.',
    act: async (d) => {
      const list = await agentList(d);
      const toggle = list.locator('.sl-new-temp');
      if (await toggle.getAttribute('aria-pressed') !== 'true') await toggle.click({ timeout: 5000 });
      await list.locator('.sl-new-half[data-where="tab"]').click({ timeout: 5000 });
      const front = () => d.call(`const t = vscode.window.tabGroups.activeTabGroup.activeTab;
        return !!t && !!t.input && t.input.viewType === ${JSON.stringify(PANEL_VIEW)} && !!t.label && t.label.startsWith('⏳ ');`);
      if (!await d.until(front, 30000, 500)) throw new Error('New in tab with the hourglass pressed did not bring a tab titled with the hourglass to the front');
      await d.frameWhere(() => !!document.querySelector('[contenteditable][role="textbox"]'), 60000);
      await d.sleep(1500);
      return d.body();
    },
    /* Nothing was sent in it, so it left nothing on disk. */
    undo: async (d) => {
      await d.call(`const t = vscode.window.tabGroups.all.flatMap((g) => g.tabs).find((x) => x.input && x.input.viewType === ${JSON.stringify(PANEL_VIEW)} && x.label.startsWith('⏳ '));
        if (t) await vscode.window.tabGroups.close(t); return !!t;`);
      await d.sleep(800);
      await d.exec('claude-vscode.editor.open', d.sid);
      await d.sleep(800);
    },
  },
  /* A terminal that has a conversation open, as Claude Code's record of the process says: a child of this script stands
     in for that process, with the environment a screen session gives it. */
  {
    name: 'agent-plus-elsewhere', features: ['agent-plus-elsewhere'],
    expect: 'A terminal now has "Add a dry-run flag to the cleanup script" open. In Agent Plus\'s session list, '
      + 'its row has a greyed logo and title; the pointer rests on it, so its pin, pencil and archive buttons stand where its time '
      + 'would be. Only the outline of the stripe shows at the start of the row, a thin hollow bar. '
      + 'The other rows are not greyed where the hover box leaves them in view. A hover box under that row names Claude Code '
      + 'and the row\'s section, gives the session id and when it started and was last active, then '
      + (WINDOWS ? '"Open in a terminal"' : '"Open in screen session "mywork""')
      + ', then "Process" with a number and "running for 2m", then "Folder:" with a path. The box is readable and wholly inside the '
      + 'side bar.',
    unchanged: 'The tab of "Why does the nightly export skip archived rows?" is closed again, and the demo conversation is in front.',
    act: async (d) => {
      const t = d.threads[2];
      const sessions = path.join(d.profile.home, '.claude', 'sessions');
      const child = require('child_process').spawn(process.execPath, ['-e', 'setTimeout(() => {}, 600000)'],
        { stdio: 'ignore', env: Object.assign({}, process.env, { STY: '4242.mywork' }) });
      d.elsewhere = { child, record: path.join(sessions, `${child.pid}.json`) };
      /* Field 22 of /proc/<pid>/stat, the process's start time, which Claude Code writes as procStart: the 20th after the
         name in parentheses. */
      let procStart;
      if (LINUX) {
        for (let i = 0; i < 40 && procStart === undefined; i++) {
          try { procStart = fs.readFileSync(`/proc/${child.pid}/stat`, 'utf8').replace(/^.*\) /s, '').split(' ')[19]; } catch (_) { await d.sleep(50); }
        }
      }
      fs.mkdirSync(sessions, { recursive: true });
      fs.writeFileSync(d.elsewhere.record, JSON.stringify({ pid: child.pid, sessionId: t.id, cwd: d.profile.folder, startedAt: Date.now() - 125000,
        procStart, entrypoint: 'cli', kind: 'interactive', status: 'idle' }));
      const list = await agentList(d);
      await agentRowWhere(d, list, titleNow(d, t), (s) => s.stripe === 'elsewhere' && s.dim, 20000, 'is not marked open somewhere else');
      await agentHover(d, list, titleNow(d, t), /Open in /);
      return d.sidebar();
    },
    undo: async (d) => {
      if (d.elsewhere) {
        d.elsewhere.child.kill();
        try { fs.rmSync(d.elsewhere.record, { force: true }); } catch (_) { /* gone */ }
        d.elsewhere = null;
        /* The next step's unchanged is judged against the picture taken after this, so the row has to be drawn as no longer
           open elsewhere by then, with the pointer off the rows so that the hover box goes. */
        const list = await agentList(d);
        await rest(d, list, 'bottom');
        await agentRowWhere(d, list, titleNow(d, d.threads[2]), (s) => s.stripe !== 'elsewhere' && !s.dim, 20000, 'is still marked open somewhere else');
      }
      await d.away();
    },
  },
  {
    name: 'official-session-list-hidden', features: ['hide-official-session-list'],
    expect: 'The Activity Bar at the left edge of the window with Claude Code Plus set to hide Claude Code\'s own session list: '
      + 'there is no Claude Code icon in it, while the Explorer, Search and the other icons are still there and evenly spaced.',
    unchanged: 'The editor and the side bar show what they showed before.',
    act: async (d) => { await setting(d, 'claudeCodePlus.hideOfficialSessionList', true); await d.sleep(2500); return d.part('workbench.parts.activitybar'); },
    undo: async (d) => { await setting(d, 'claudeCodePlus.hideOfficialSessionList', undefined); await d.sleep(1500); },
  },
  {
    name: 'background-hidden', features: ['hide-background-sessions'],
    expect: 'Claude Code\'s own session list in the side bar, its icon back in the Activity Bar. The list omits the '
      + 'session titled "' + BACKGROUND_TITLE + '" started with claude --bg, the session titled "' + PRINT_TITLE
      + '" started with claude -p, the session titled "' + PROBE_TITLE + '" that a conversation started with claude -p from Bash, '
      + 'and the Claude Code daemon session titled "' + DAEMON_TITLE + '".',
    unchanged: 'The editor shows the same conversation as before.',
    act: async (d) => { await sessionList(d); await d.away(); return d.sidebar(); },
  },
  {
    name: 'background-shown', features: ['hide-background-sessions'], ...off('claudeCodePlus.hideBackgroundSessions'),
    expect: 'With the setting that hides background sessions turned off, Claude Code\'s own list now also shows "' + BACKGROUND_TITLE
      + '", "' + PRINT_TITLE + '" and "' + PROBE_TITLE + '" without a reload, and still not "' + DAEMON_TITLE + '"; the other rows are unchanged.',
    unchanged: 'Every row of the previous picture is still there.',
    area: async (d) => { await sessionList(d); await d.sleep(3000); await d.away(); return d.sidebar(); },
  },

  /* The Supervisor panel. */
  {
    name: 'steward-panel', features: ['steward-panel'],
    expect: 'The Supervisor panel at the bottom of the window, beside Problems, Output and Terminal. It lists the other '
      + 'conversations open in this window (the two short ones, in tabs of their own) under a heading for the window, each '
      + 'with an unticked box, and an "All, including new ones" choice. The conversation in front is not in the list. Text '
      + 'is readable; boxes line up with their rows.',
    unchanged: 'The side bar shows Claude Code\'s own session list as before, but for the two conversations whose tabs this step '
      + 'opened: their rows now carry the dot of an open conversation and may have moved up.',
    act: async (d) => {
      /* The panel lists the conversations that have a process, and a tab starts one only once its page has loaded: a tab
         opened and at once put behind another may never load. */
      const others = d.threads.slice(1);
      for (const t of others) await thread(d, t);
      await d.exec('claude-vscode.editor.open', d.sid);
      await d.sleep(1500);
      await d.exec('workbench.view.extension.claudeCodePlusSteward');
      const frame = await d.frameWhere(() => /Managed by/.test(document.body ? document.body.innerText : ''), 30000);
      if (!frame) throw new Error('the Supervisor panel did not open in 30 s');
      const listed = () => frame.evaluate((ids) => ids.filter((id) => !!document.querySelector(`input[data-id="${id}"]`)), others.map((t) => t.id)).catch(() => []);
      if (!await d.until(async () => (await listed()).length === others.length, 60000, 1000)) {
        throw new Error(`the Supervisor panel lists ${JSON.stringify(await listed())} of ${JSON.stringify(others.map((t) => t.id))} in 60 s`);
      }
      d.steward = frame;
      await d.away();
      return d.part('workbench.parts.panel');
    },
  },
  {
    name: 'steward-full', features: ['steward-panel'],
    expect: 'The Supervisor panel for the conversation in front, whose list is now full: the header reads "Managed by", the title and '
      + '": 100, 100 not open". Under the header, in the same faint text as the panel\'s other notes, one line reads "This list is full at 100 '
      + 'conversations, all of them in use; untick one first.", and another says that 100 ticked '
      + 'conversations are not open in any VS Code window, with an "Untick them" button. Text is readable and nothing overlaps.',
    unchanged: 'The panel lists the same two conversations as before, both unticked.',
    act: async (d) => {
      if (!d.steward) throw new Error('the Supervisor panel is not open');
      /* 100 made-up conversations, none open, each with a question for the user in its plan, so none can make room. */
      const { withLock, writeLocked } = require('../../src/file-lock');
      const file = stewardsFile(d), dir = path.dirname(file);
      d.fullFakes = Array.from({ length: 100 }, (_, i) => '0f0f0f0f-0000-4000-8000-' + String(i + 1).padStart(12, '0'));
      for (const id of d.fullFakes) {
        fs.writeFileSync(path.join(dir, id + '.json'), JSON.stringify({ title: 'Asks the user', nodes: [{ title: 'Which name?', state: 'waiting', waitingOn: 'user' }] }));
      }
      withLock(file, () => {
        let t = {};
        try { t = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { t = {}; }
        t.version = 5;
        t.stewards = Object.assign({}, t.stewards, { [d.sid]: { manages: d.fullFakes, names: {}, at: Date.now() } });
        t.rev = (t.rev || 0) + 1;
        writeLocked(file, JSON.stringify(t, null, 1) + '\n');
      });
      if (!await d.until(() => d.steward.evaluate(() => !!document.querySelector('p[data-ccp-full]')).catch(() => false), 30000, 500)) {
        throw new Error('the Supervisor panel shows no line about a full list');
      }
      await d.sleep(500);
      await d.away();
      return d.part('workbench.parts.panel');
    },
    undo: async (d) => {
      const { withLock, writeLocked } = require('../../src/file-lock');
      const file = stewardsFile(d), dir = path.dirname(file);
      withLock(file, () => {
        let t = {};
        try { t = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { return; }
        if (t.stewards) delete t.stewards[d.sid];
        t.rev = (t.rev || 0) + 1;
        writeLocked(file, JSON.stringify(t, null, 1) + '\n');
      });
      for (const id of d.fullFakes || []) { try { fs.unlinkSync(path.join(dir, id + '.json')); } catch (_) { /* not written */ } }
      if (d.steward) await d.until(() => d.steward.evaluate(() => !document.querySelector('p[data-ccp-full]')).catch(() => true), 20000, 500);
      await d.sleep(1000);
    },
  },
  {
    name: 'steward-ticked', features: ['steward-marks', 'steward-panel'],
    expect: 'One conversation has been ticked in the Supervisor panel, so the conversation in front is now its supervisor: its tab\'s '
      + 'title ends with a crown, one only, and the panel shows the tick. Nothing else in the tab bar changed. In the panel, '
      + 'the rows show no blue dot. The plan bar above the message box now ends with a compass and "Leads 1" just '
      + 'before its arrow.',
    unchanged: 'The Supervisor panel lists the same rows as before.',
    act: async (d) => {
      if (!d.steward) throw new Error('the Supervisor panel is not open');
      await d.steward.locator('input[data-id]').first().click();
      await d.sleep(3000);
      await d.away();
      return d.body();
    },
  },
  {
    name: 'steward-renamed', features: ['steward-rename', 'steward-marks'],
    expect: 'The supervisor conversation in front was renamed through Claude Code\'s own Rename Session Tab, typing a name that '
      + 'kept a crown in front and added a second crown and the old bell at the end. Its tab now reads "CSV export and '
      + 'budgets", a space and a crown: exactly one crown, after the title, no bell and no envelope. In Agent Plus\'s session '
      + 'list in the side bar, that conversation\'s row reads "CSV export and budgets", with no crown or bell inside the title, '
      + 'and then one small yellow crown icon; nothing overlaps the title. No rename box is left open.',
    unchanged: 'The other tabs and the Supervisor panel\'s tick are as before.',
    act: async (d) => {
      await d.exec('claude-vscode.editor.open', d.sid);
      await d.sleep(800);
      const asked = d.exec('claude-vscode.renameSessionTab').catch(() => false);
      const input = d.page.locator('.quick-input-widget input').first();
      if (!await d.until(() => input.isVisible().catch(() => false), 10000, 300)) throw new Error('Rename Session Tab did not open its box');
      const filled = await input.inputValue();
      await d.page.keyboard.press('Control+A');
      await d.page.keyboard.insertText(`${CROWN} CSV export and budgets ${CROWN} \u{1F6CE}\uFE0F`);
      await d.page.keyboard.press('Enter');
      await asked;
      await d.sleep(2500);
      const list = await agentList(d);
      await d.away();
      const stored = storedTitle(d, d.sid), labels = await tabLabels(d);
      const tab = labels.find((l) => l.includes('CSV export and budgets')) || '';
      if (MARK_RE.test(filled)) throw new Error(`the rename box was filled with a mark: "${filled}"`);
      if (stored !== 'CSV export and budgets') throw new Error(`the transcript stored "${stored}"`);
      if (tab !== `CSV export and budgets ${CROWN}`) throw new Error(`the tab reads "${tab}" (tabs: ${labels.join(' | ')})`);
      await agentRowWhere(d, list, 'CSV export and budgets', (s) => s.crowns === 1, 20000, 'does not have exactly one crown after its title');
      return d.body();
    },
    undo: async (d) => {
      if (d.steward) await d.steward.locator('input[data-id]').first().click().catch(() => {});
      await d.sleep(1500);
      for (const t of d.threads.slice(1)) await closeTab(d, t);
      await d.exec('workbench.action.closePanel').catch(() => {});
      await d.sleep(800);
    },
  },
  /* What a supervisor does for the conversations it manages, each request made through steward-relay.py as a supervisor would
     make it, and the mark on a conversation that two processes run. The last undo closes the Supervisor panel and the
     extra tabs and takes the crown off the first tab, which is the state the work-plan step starts from. */
  {
    name: 'steward-relayed', features: ['steward-send', 'supervisor-badge'],
    expect: 'The conversation "Why does the nightly export skip archived rows?" is in front. This conversation\'s supervisor, '
      + 'the demo conversation "CSV export and budgets", passed on the last message from you. Both the relayed message and your '
      + 'own messages have a bar down the left edge and a tint across the message. The relayed message uses purple for '
      + 'both; your own messages use blue. Each tint reads plainly as its colour, the blue on the panel\'s grey message box a '
      + 'little stronger than the purple, and the text is easy to read on both. The '
      + 'relayed message\'s first row shows the time on the left, then a rounded purple badge with a small drawn compass (a circle with a needle across it) in the badge\'s text colour, followed by '
      + '"Instruction from supervisor CSV export and budgets", then an underlined "Open the supervisor" with an arrow pointing up '
      + 'and right, all three on one row. If the title is too long for the row, the badge is cut short with an ellipsis. '
      + 'The opening line "Sent by the supervisor ..." is not shown. Below '
      + 'that: "Please check the export query once more, then stop." and then "Compare it with the archived rows first. (the '
      + 'supervisor\'s arrangement)" on a slightly lighter purple shade of its own. Nothing overlaps or is cut off; the fake '
      + 'model\'s reply follows.',
    unchanged: null,
    act: async (d) => {
      for (const t of d.threads.slice(1)) { await d.exec('claude-vscode.editor.open', t.id); await d.sleep(1000); }
      const t = d.threads[1];
      await stewardOf(d, [t.id]);
      const words = 'Please check the export query once more, then stop. Compare it with the archived rows first. (the supervisor\'s arrangement)';
      const said = await relay(d, d.sid, [t.id], words);
      if (!/^Sent: /.test(said)) throw new Error(`the supervisor could not pass the message on: ${said}`);
      /* The fake model keeps the first 400 characters of what was typed, and the supervisor's line before the words takes
         much of that. */
      const start = 'Please check the export query once more, then stop.';
      if (!await d.until(() => d.model.seen.some((x) => (x.typed || '').includes(start)), 30000, 500)) {
        throw new Error(`the message did not reach the model; the last requests ended with ${JSON.stringify(d.model.seen.slice(-3).map((x) => x.typed))}`);
      }
      const frame = await thread(d, t);
      await d.until(() => lastReplyHas(frame, PLAIN), 20000, 500);
      if (!await d.until(() => frame.evaluate(() => !!document.querySelector('[data-ccp-sup-head][data-ccp-ts]')), 10000, 300)) {
        throw new Error('the message was drawn without its badge');
      }
      await toBottom(frame);
      await d.away();
      return d.editor();
    },
  },
  {
    name: 'steward-relayed-chinese', features: ['supervisor-badge'],
    expect: 'The same conversation and message, with claudeCodePlus.supervisorBadgeLanguage set to chinese: the badge now reads '
      + 'the drawn compass, then the Chinese word for supervisor, the title "CSV export and budgets" inside Chinese corner brackets, and the Chinese for '
      + '"instruction"; the link beside it is the Chinese for "open the supervisor conversation", with the arrow. The supervisor\'s title is unchanged; '
      + 'the message text below is still in English. The time, the badge and the link stay on one row; a badge too long for it ends '
      + 'in an ellipsis. On a machine without a Chinese font the Chinese characters are drawn as boxes; then judge only that they '
      + 'replaced the English words, and the layout.',
    unchanged: 'The rest of the conversation, the purple bar and tint, and the lighter shade on the supervisor\'s sentence.',
    act: async (d) => {
      await setting(d, 'claudeCodePlus.supervisorBadgeLanguage', 'chinese');
      const frame = await thread(d, d.threads[1]);
      if (!await d.until(() => frame.evaluate(() => { const c = document.querySelector('style[data-ccp-sup]'); return !!c && c.getAttribute('data-ccp-sup-lang') === 'zh'; }), 15000, 300)) {
        throw new Error('the badge did not change to Chinese');
      }
      await toBottom(frame);
      await d.away();
      return d.editor();
    },
    undo: async (d) => { await setting(d, 'claudeCodePlus.supervisorBadgeLanguage', null); await d.sleep(2500); },
  },
  {
    name: 'steward-relayed-narrow', features: ['supervisor-badge', 'narrow-panel'],
    expect: 'The same conversation in a narrow editor, about 400 px wide. The supervisor\'s message keeps its purple bar and tint; '
      + 'its badge is shortened to the drawn compass and "CSV export and budgets" after the time, and the "Open the supervisor" link is not shown. '
      + 'The message text wraps inside the panel and nothing is cut off at the right edge.',
    unchanged: 'The side bar shows the same view as before, only wider.',
    act: async (d) => {
      const ed = await d.editor(), sb = await d.sidebar();
      if (ed && sb && ed.width > 420) await d.sideTo(sb.width + ed.width - 400);
      const frame = await thread(d, d.threads[1]);
      await toBottom(frame);
      await d.away();
      return d.editor();
    },
    undo: (d) => d.sideTo(460),
  },
  {
    name: 'steward-relayed-light', features: ['supervisor-badge', 'light-theme'],
    expect: 'The editor is back at its usual width and shows the same conversation in the light theme. The supervisor\'s '
      + 'message has a darker purple bar and a faint purple tint on the white background, about as strong as the blue fill of your '
      + 'own messages; the badge is pale purple '
      + 'with dark purple text and a dark purple compass, the "Open the supervisor" link dark purple, and the supervisor\'s marked sentence a slightly '
      + 'deeper purple shade. Everything reads clearly against the light background.',
    unchanged: 'The messages and the layout, apart from the colours.',
    act: async (d) => {
      await theme(d, 'Default Light Modern');
      await d.sleep(2500);
      const frame = await thread(d, d.threads[1]);
      await toBottom(frame);
      await d.away();
      return d.editor();
    },
    undo: async (d) => { await theme(d, 'Default Dark Modern'); await d.sleep(2500); },
  },
  {
    name: 'steward-renamed-managed', features: ['steward-renames-managed'],
    expect: 'The demo conversation is in front again, with the Supervisor panel open at the bottom. Its supervisor renamed the '
      + 'conversation it manages: that conversation\'s tab in the tab bar and its row in the Supervisor panel now read "Export '
      + 'query and archived rows".',
    unchanged: null,
    act: async (d) => {
      const t = d.threads[1];
      await stewardOf(d, [t.id]);
      const said = await relay(d, d.sid, ['--rename', t.id], 'Export query and archived rows');
      if (!/^Renamed\./.test(said)) throw new Error(`the supervisor could not rename it: ${said}`);
      await d.sleep(4000);
      await d.away();
      return d.body();
    },
    /* The undo renames the thread through its panel, as a user would, since a supervisor renames a conversation once a
       day and the thread's first title is wider than a supervisor may give. */
    undo: async (d) => {
      await d.call('const r = globalThis.__ccpRename(arg.id, arg.title); if (r) await r; return !!r;', { id: d.threads[1].id, title: d.threads[1].title });
      await d.sleep(2000);
    },
  },
  /* The demo conversation supervises "Why does the nightly export skip archived rows?" and, as the user asks in the
     demo conversation, switches the supervised conversation to Haiku. undo picks that conversation's earlier model
     again. */
  {
    name: 'steward-model', features: ['steward-model'],
    expect: 'The conversation "Why does the nightly export skip archived rows?" is in front. You asked in the demo conversation to switch '
      + 'the conversation in front to Haiku. In the footer, the model button beside the message box shows Haiku. The notice at the bottom '
      + 'right is expanded to show its full text. It reads: Supervisor "<the demo conversation\'s title>" changed the model of "Why does '
      + 'the nightly export skip archived rows?" to <Haiku\'s name>, as you asked. If Haiku takes an effort level, ", effort <level>" '
      + 'appears immediately after Haiku\'s name. Neither the footer nor the notice is cut off.',
    unchanged: null,
    act: async (d) => {
      const t = d.threads[1];
      let frame = await thread(d, t);
      d.modelWas = (await modelIn(frame)) || 'default';
      const file = path.join(path.dirname(stewardsFile(d)), `${t.id}.model.json`);
      const rec = await d.until(() => { try { const r = JSON.parse(fs.readFileSync(file, 'utf8')); return Array.isArray(r.choices) && r.choices.length && r; } catch (_) { return null; } }, 30000, 500);
      if (!rec) throw new Error('the conversation wrote no model file with the models its picker offers');
      const haiku = rec.choices.find((c) => /haiku/i.test(`${c.model} ${c.label}`));
      if (!haiku) throw new Error(`the picker offers no Haiku model: ${JSON.stringify(rec.choices)}`);
      await stewardOf(d, [t.id]);
      const at = typed(d, d.sid, `Switch "${t.title}" to Haiku.`);
      const said = await relay(d, d.sid, ['--model', t.id, haiku.model, '--said-at', String(at)]);
      if (!/^Set: /m.test(said)) throw new Error(`the supervisor could not change the model: ${said}`);
      frame = await thread(d, t);
      if (!await d.until(async () => /haiku/i.test(await pillOf(frame)), 15000, 300)) throw new Error('the footer names ' + JSON.stringify(await pillOf(frame)));
      if (!await d.until(() => d.page.evaluate(() => [...document.querySelectorAll('.notifications-toasts .notification-list-item')]
        .some((n) => n.offsetParent && /changed the model of/.test(n.innerText))), 10000, 300)) throw new Error('no notice of the change at the bottom right');
      /* A toast shows one line; opened out it shows the whole sentence. */
      await d.exec('notifications.focusFirstToast').catch(() => {});
      await d.exec('notification.expand').catch(() => {});
      await d.sleep(800);
      await d.away();
      return d.body();
    },
    undo: async (d) => {
      await d.exec('notifications.clearAll');
      const frame = await thread(d, d.threads[1]);
      if (d.modelWas) {
        const back = await modelIn(frame, '^' + d.modelWas.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$');
        if (back) await d.until(async () => (await modelIn(frame)) === back, 10000, 300);
      }
      d.modelWas = null;
      await d.sleep(2000);
    },
  },
  {
    name: 'steward-notice', features: ['steward-notices'],
    expect: 'The demo conversation, the supervisor, is in front. The conversation it manages was asked to run the test suite and '
      + 'waits for permission, so Claude Code Plus has sent the supervisor a notice through its inbox. Claude Code draws no row '
      + 'for what a script sends there, so the notice itself is not on screen: at the end of the supervisor conversation comes '
      + 'the fake model\'s reply to it with no message of yours before it, and that reply\'s first line gives a duration of '
      + 'a few seconds, not the hours since the last message you typed. In the Supervisor panel, that conversation\'s row starts '
      + 'with a filled red dot.',
    unchanged: 'The other conversation\'s title is its own again.',
    act: async (d) => {
      const t = d.threads[1];
      await stewardOf(d, [t.id]);
      const said = await relay(d, d.sid, [t.id], 'Please run the test suite.');
      if (!/^Sent: /.test(said)) throw new Error(`the supervisor could not pass the message on: ${said}`);
      if (!await d.until(() => transcriptHas(d, d.sid, `(${t.id}) is waiting for the user`), 60000, 1000)) throw new Error('the supervisor was not sent a notice within 60 s');
      await d.sleep(6000);
      await toBottom(d.conv);
      await d.away();
      return d.body();
    },
  },
  {
    name: 'steward-closed', features: ['steward-close'],
    expect: 'The supervisor asked to close the conversation that waits for permission. The first request, without the user\'s '
      + 'confirmation, was refused; the second, with it, closed the tab. "Why does the nightly export skip archived rows?" has no tab any more. The '
      + 'Supervisor panel says one ticked conversation is not open in any VS Code window, with a button to untick it, and its '
      + 'heading reads "1 not open" after the number of conversations on the list.',
    unchanged: 'The supervisor conversation is as before.',
    act: async (d) => {
      const t = d.threads[1];
      await stewardOf(d, []);
      const refused = await relay(d, d.sid, ['--close', t.id]);
      if (!/^Not done: busy:/.test(refused)) throw new Error(`closing it without --confirmed was not refused: ${refused}`);
      const closed = await relay(d, d.sid, ['--close', '--confirmed', t.id]);
      if (!/^Closed: /.test(closed)) throw new Error(`closing it with --confirmed failed: ${closed}`);
      await d.sleep(6000);
      await d.away();
      return d.body();
    },
  },
  {
    name: 'steward-resumed', features: ['steward-resume'],
    expect: 'The supervisor opened that conversation again, in a tab of this window: "Why does the nightly export skip archived '
      + 'rows?" is in front and ends with your message "Carry on where you left off, please." and the fake model\'s reply. Your '
      + 'message has a purple bar down its left edge and a faint purple tint across it. Its first row shows the time, then a rounded '
      + 'purple badge, then the underlined link "Open the supervisor". Inside the badge, a small drawn compass (a circle with a needle across it) in the badge\'s text colour precedes "Instruction from '
      + 'supervisor CSV export and budgets". The opening line "Sent by '
      + 'the supervisor ..." is not shown.',
    unchanged: null,
    act: async (d) => {
      const t = d.threads[1];
      await d.until(() => !liveOf(d, t.id).length, 30000, 500);
      let said = '';
      for (let i = 0; i < 10 && !/^Opened/.test(said); i++) {
        said = await relay(d, d.sid, ['--resume', t.id], 'Carry on where you left off, please.');
        if (!/^Opened/.test(said)) await d.sleep(2000);
      }
      if (!/^Opened: /.test(said)) throw new Error(`the supervisor could not open it: ${said}`);
      const frame = await thread(d, t);
      await d.until(() => lastReplyHas(frame, PLAIN), 20000, 500);
      await toBottom(frame);
      await d.away();
      return d.editor();
    },
  },
  {
    name: 'steward-opened', features: ['steward-open'],
    expect: 'A new conversation, which the supervisor started in this window\'s folder, is in a new tab in front: the first message '
      + 'reads "Start a new piece of work: list the scripts in the repository." A purple bar runs down its left edge, and the message '
      + 'has a faint purple tint. On the first row, the time is followed by a rounded purple badge containing a small drawn compass (a circle with a needle across it) in the badge\'s text colour and '
      + 'then "Instruction from supervisor CSV export and budgets". The underlined link "Open the supervisor" follows the badge on the '
      + 'same row. The opening line "Sent by the supervisor ..." is '
      + 'not shown. The fake model\'s reply follows.',
    unchanged: null,
    act: async (d) => {
      await stewardOf(d, []);
      const first = 'Start a new piece of work: list the scripts in the repository.';
      const said = await relay(d, d.sid, ['--open', d.profile.folder], first);
      d.openedId = (/Session id: ([0-9a-f-]{36})/.exec(said) || [])[1] || '';
      if (!/^Opened: /.test(said) || !d.openedId) throw new Error(`the supervisor could not open a new conversation: ${said}`);
      await d.until(() => transcriptHas(d, d.openedId, PLAIN), 30000, 500);
      await d.sleep(2000);
      await d.away();
      return d.editor();
    },
    undo: async (d) => {
      for (let i = 0; i < 10 && d.openedId; i++) {
        if (/^Closed: /.test(await relay(d, d.sid, ['--close', '--confirmed', d.openedId]))) break;
        await d.sleep(2000);
      }
    },
  },
  {
    name: 'steward-handoff', features: ['steward-handoff'],
    expect: 'The demo conversation, the supervisor, is in front, after "Why does the nightly export skip archived rows?" handed '
      + 'something off to it through Claude Code Plus. Claude Code draws no row for what arrives through its inbox, so the '
      + 'handoff itself is not on screen: the conversation ends with the fake model\'s reply to it. No message of yours comes '
      + 'before that reply, and its first line says the turn took a few seconds, not the time since you last typed.',
    unchanged: null,
    act: async (d) => {
      const t = d.threads[1];
      await stewardOf(d, [t.id]);
      const said = await relay(d, t.id, ['--handoff'], 'The user asked here for the release notes, which belong in another conversation.');
      if (!/^Handed off to your lead supervisor /.test(said)) throw new Error(`the handoff did not reach the lead supervisor: ${said}`);
      if (!await d.until(() => transcriptHas(d, d.sid, `(${t.id}), passed on by Claude Code Plus`), 30000, 1000)) throw new Error('the supervisor did not get the handoff within 30 s');
      await d.sleep(6000);
      await toBottom(d.conv);
      await d.away();
      return d.editor();
    },
  },
  {
    name: 'steward-link', features: ['steward-links'],
    expect: 'The supervisor was asked for a link to another conversation and its reply held one ("that conversation"); clicked, '
      + 'it brought that conversation\'s tab, "Add a dry-run flag to the cleanup script", to the front, with no prompt from '
      + 'VS Code about opening a link.',
    unchanged: null,
    act: async (d) => {
      const t = d.threads[2];
      await d.exec('claude-vscode.editor.open', d.sid);
      await d.sleep(800);
      await send(d, d.conv, `Give me a link to conversation ${t.id}.`);
      const link = d.conv.locator('[data-testid="assistant-message"] a', { hasText: fakeModel.LINK_TEXT }).last();
      if (!await d.until(() => link.isVisible().catch(() => false), 30000, 500)) throw new Error('no link was drawn in the reply');
      await d.exec('workbench.action.closePanel');
      await link.scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {});
      await link.click({ timeout: 15000 });
      await thread(d, t);
      await d.away();
      return d.body();
    },
  },
  /* Several supervisors, with the demo conversation in front: its Supervisor panel greys another supervisor's box, which says
     why on hover, and the row of a conversation another supervisor also ticked says whether the demo conversation leads
     it or observes it and ends in an eye with their number; hovering over the eye lists them, the lead first. The other
     supervisor is set by writing the table, as its own panel would, and ticked the conversation first, so it leads it:
     the row's "Lead it from here" asks in a dialog, and once the user agrees it waits for that lead's hand-over. In
     both themes. */
  ...['dark', 'light'].flatMap((tone) => {
    const sfx = tone === 'light' ? '-light' : '';
    const features = ['steward-several', 'steward-panel', 'steward-lead', ...(tone === 'light' ? ['light-theme'] : [])];
    const LEADER = 'Why does the nightly export skip archived rows?', LED = 'Add a dry-run flag to the cleanup script';
    const narrow = { undo: async (d) => { await d.away(); await d.exec('workbench.action.positionPanelBottom').catch(() => {}); await d.sleep(1500); } };
    const toRight = async (d) => { await d.exec('workbench.action.positionPanelRight'); await d.sleep(2000); };
    return [
      {
        name: `steward-eye${sfx}`, features,
        expect: `The Supervisor panel at the bottom, in a ${tone} theme, for the demo conversation in front. The header line reads "Managed by", the demo `
          + 'conversation\'s title with one crown after it, then ": 1, 1 observed". The row of "' + LEADER + '" has a greyed box, plainly visible '
          + 'against the panel\'s background yet fainter than the ticked box above it, and says "a supervisor" '
          + 'after its title. The row of "' + LED + '" is ticked; right after its box, before its title, it reads "Observer" in small green '
          + 'text, easy to read on this theme (the conversation is idle, and an idle row has no dot between the two); further along, '
          + 'just before the time, it has a small button "Lead it from here"; and at its far right end, after the time, stands a small '
          + 'eye with the number 1 beside it, drawn in a lighter grey than the row\'s text and about as tall as the text. The button has a thin border '
          + 'and stays on the row\'s line. In every row the title starts '
          + 'the same distance after the box. No row names a supervisor after its title. The "All, including new ones" and "New conversations" switches at '
          + 'the top right are both unticked and not greyed. An envelope before a row\'s time only says its last reply is not read yet. The mouse '
          + 'is away; nothing overlaps.',
        unchanged: tone === 'light' ? null : 'The side bar is as before, and the tab bar has the same tabs; the demo conversation is '
          + 'in front now, and "' + LEADER + '", made a supervisor by this step, has a crown after its title.',
        act: async (d) => {
          if (tone === 'light') { await theme(d, 'Default Light Modern'); await d.sleep(2500); }
          const frame = await severalPanel(d);
          await rest(d, frame, 'bottom');
          await d.away();
          await d.sleep(500);
          return d.part('workbench.parts.panel');
        },
      },
      {
        name: `steward-observer-hover${sfx}`, features,
        expect: `The mouse rests on "Observer" in the row of "${LED}", still in the ${tone} theme, and a small hover label beside it reads `
          + `'Led by "${LEADER}"; this supervisor only observes it and does not act on it'. The label is readable against its background, has a `
          + 'thin border, lies wholly inside the panel and does not hide the row\'s title.',
        unchanged: 'The rows of the Supervisor panel are as in the step before.',
        act: async (d) => {
          const frame = d.several || await severalPanel(d);
          await rest(d, frame);
          await frame.locator(`.row:has(input[data-id="${d.threads[2].id}"]) .role.observer`).first().hover();
          if (!await d.until(() => frame.evaluate(() => { const l = document.querySelector('[data-steward-why]'); return !!l && l.getBoundingClientRect().width > 0; }), 3000, 100)) {
            throw new Error('no hover label appeared for "Observer"');
          }
          await d.sleep(300);
          return d.part('workbench.parts.panel');
        },
      },
      {
        name: `steward-eye-hover${sfx}`, features,
        expect: `The mouse rests on the eye at the end of the row of "${LED}", still in the ${tone} theme, and a small box opens just below it, its `
          + 'right edge under the eye: its first line reads "Also managed by 1 other supervisor", and below it "' + LEADER + '" in link colour, '
          + 'followed on the same line by a short bold "lead". No line reads "also observing", since no other supervisor observes it. The box is '
          + 'readable against its background, wholly inside the panel, and has a thin border.',
        unchanged: 'The rows of the Supervisor panel are as in the step before.',
        act: async (d) => {
          const frame = d.several || await severalPanel(d);
          const t2 = d.threads[2];
          await rest(d, frame);
          await frame.locator(`.eyes[data-eyes="${t2.id}"]`).first().hover();
          if (!await d.until(() => frame.evaluate((id) => { const p = document.querySelector(`.eyes[data-eyes="${id}"] .pop`); return !!p && p.getBoundingClientRect().width > 0; }, t2.id), 3000, 100)) {
            throw new Error('the eye\'s list did not open');
          }
          await d.sleep(300);
          return d.part('workbench.parts.panel');
        },
      },
      {
        name: `steward-greyed-box${sfx}`, features,
        expect: `The mouse rests on the greyed box of "${LEADER}", still in the ${tone} theme: a small hover label `
          + 'beside it reads "This conversation is a supervisor, and a supervisor is not managed by another". The label is readable against its background '
          + 'and does not hide the row\'s title; the eye\'s list from the step before is closed.',
        unchanged: 'The rows of the Supervisor panel are as in the step before.',
        act: async (d) => {
          const frame = d.several || await severalPanel(d);
          const t1 = d.threads[1];
          await rest(d, frame);
          await frame.locator(`.box:has(input[data-id="${t1.id}"])`).first().hover();
          if (!await d.until(() => frame.evaluate(() => { const l = document.querySelector('[data-steward-why]'); return !!l && l.getBoundingClientRect().width > 0; }), 3000, 100)) {
            throw new Error('no hover label appeared for the greyed box');
          }
          await d.sleep(300);
          return d.part('workbench.parts.panel');
        },
      },
      {
        name: `steward-led-line${sfx}`, features,
        expect: `The conversation "${LED}" is in front now, still in the ${tone} theme, and the Supervisor panel at the bottom is about it. Its first `
          + `line, above the header, reads "Led by ${LEADER}; observed by" followed by the demo conversation's title, both titles in link colour. The `
          + `header below it reads "Managed by ${LED}: 0" with no crown. No row reads "Lead" or "Observer", and no row has a "Lead it from here" `
          + 'button. Nothing overlaps.',
        unchanged: 'The rows of the other conversations are the same as in the step before, less this one\'s and with the demo conversation\'s added.',
        act: async (d) => {
          const frame = d.several || await severalPanel(d);
          await ledLine(d, frame);
          await rest(d, frame, 'bottom');
          await d.away();
          return d.part('workbench.parts.panel');
        },
        undo: async (d) => { await d.exec('claude-vscode.editor.open', d.sid); await d.sleep(1500); },
      },
      Object.assign({
        name: `steward-eye-narrow${sfx}`, features: [...features, 'narrow-panel'],
        expect: `The panel area moved to the right side of the window, in the ${tone} theme, so the Supervisor panel is narrow. The row of "${LED}" `
          + 'takes two lines: on the first its box, "Observer" whole, and its title, wrapped where it does not fit and not cut; on the second, under '
          + '"Observer", a bordered "Lead it from here" button with its text on one line, and at the right end the time and the eye with its 1, both '
          + 'whole. A title that does not fit wraps onto further lines of its own row; the panel has no horizontal scroll bar, and nothing overlaps.',
        unchanged: null,
        act: async (d) => {
          const frame = d.several || await severalPanel(d);
          await toRight(d);
          await rest(d, frame);
          await d.away();
          await d.sleep(500);
          return d.part('workbench.parts.panel');
        },
      }, narrow),
      Object.assign({
        name: `steward-eye-hover-narrow${sfx}`, features: [...features, 'narrow-panel'],
        expect: `The Supervisor panel is narrow at the right side of the window, in the ${tone} theme, and the mouse rests on the eye at the end of the `
          + `row of "${LED}": the box it opens reads "Also managed by 1 other supervisor", then "${LEADER}" in link colour with a short bold "lead". `
          + 'The whole box lies inside the panel: no part of it is cut off at the panel\'s left edge, and its text is readable.',
        unchanged: null,
        act: async (d) => {
          const frame = d.several || await severalPanel(d);
          await toRight(d);
          const t2 = d.threads[2];
          await rest(d, frame);
          await frame.locator(`.eyes[data-eyes="${t2.id}"]`).first().hover();
          if (!await d.until(() => frame.evaluate((id) => { const p = document.querySelector(`.eyes[data-eyes="${id}"] .pop`); return !!p && p.getBoundingClientRect().width > 0; }, t2.id), 3000, 100)) {
            throw new Error('the eye\'s list did not open');
          }
          await d.sleep(300);
          return d.part('workbench.parts.panel');
        },
      }, narrow),
      Object.assign({
        name: `steward-led-line-narrow${sfx}`, features: [...features, 'narrow-panel'],
        expect: `The conversation "${LED}" is in front, in the ${tone} theme, and its Supervisor panel is narrow at the right side of the window. The line `
          + `"Led by ${LEADER}; observed by" and the demo conversation's title wraps onto as many lines as it needs, every word readable, and the header `
          + '"Managed by ..." starts below it without overlapping it.',
        unchanged: null,
        act: async (d) => {
          const frame = d.several || await severalPanel(d);
          await toRight(d);
          await ledLine(d, frame);
          await rest(d, frame, 'bottom');
          await d.away();
          return d.part('workbench.parts.panel');
        },
      }, { undo: async (d) => { await narrow.undo(d); await d.exec('claude-vscode.editor.open', d.sid); await d.sleep(1500); } }),
      {
        name: `steward-take-over-ask${sfx}`, features,
        expect: `After a click on "Lead it from here" in the row of "${LED}", in the ${tone} theme, VS Code asks in a dialog in the middle of the `
          + `window: 'Have "<the demo conversation's title>" lead "${LED}"? It is led by "${LEADER}" now; that one becomes an observer.', `
          + 'with a "Take over" button and a Cancel button. The dialog is readable and wholly inside the window.',
        unchanged: 'Behind the dialog, the window is as before.',
        act: async (d) => {
          const frame = d.several || await severalPanel(d);
          await askTakeOver(d, frame);
          await d.sleep(500);
          return d.body();
        },
        undo: (d) => answerDialog(d, 'Cancel'),
      },
      {
        name: `steward-take-over-pending${sfx}`, features,
        expect: `"Take over" was chosen in that dialog, in the ${tone} theme. The dialog is gone. The row of "${LED}" in the Supervisor panel still `
          + `reads "Observer", and its "Lead it from here" button is greyed, since "${LEADER}" hands the conversation over first. At the bottom right, `
          + `one notification from Claude Code Plus, expanded so that all of it shows, reads after a time in brackets: '"${LEADER}" hands "${LED}" `
          + 'over first; the lead changes once its note is sent, or in 10 minutes.\' It does not hide that row\'s button.',
        unchanged: `The rows of the Supervisor panel are as in the step before the dialog, but for that button and the row of "${LEADER}": `
          + 'asked to hand the conversation over, it runs a turn, so its row may show it running or an envelope for its reply, '
          + 'with a newer time.',
        act: async (d) => {
          const frame = d.several || await severalPanel(d);
          await d.exec('notifications.clearAll');
          await askTakeOver(d, frame);
          await answerDialog(d, 'Take over');
          if (!await d.until(() => frame.evaluate((id) => { const b = document.querySelector(`button[data-take-lead="${id}"]`); return !!b && b.disabled; }, d.threads[2].id), 15000, 300)) {
            throw new Error('the row\'s button did not turn grey after "Take over"');
          }
          await rest(d, frame, 'bottom');
          await d.away();
          await d.sleep(1500);
          /* VS Code shows a long notification on one line until it is expanded. */
          await d.exec('notifications.focusFirstToast').catch(() => {});
          await d.exec('notification.expand').catch(() => {});
          await d.sleep(500);
          return d.body();
        },
        undo: async (d) => { await d.exec('notifications.clearAll'); await d.sleep(500); },
      },
      {
        name: `steward-take-over-done${sfx}`, features,
        expect: `In the ${tone} theme, the ten minutes "${LEADER}" had to hand "${LED}" over are made to pass without its note, so the demo `
          + `conversation leads it now: in the Supervisor panel the row of "${LED}" reads "Lead" right after its box, in bold orange text, easy to tell from the green "Observer" `
          + 'it read before and readable on this theme, and has no "Lead it from here" button. Its eye still shows 1. The header line ends in ": 1", with no "observed" after it. The row '
          + `of "${LEADER}" may have an envelope before its time: it was told it no longer leads, and its reply is not read yet.`,
        unchanged: 'The other rows of the Supervisor panel are as in the step before.',
        act: async (d) => {
          const frame = d.several || await severalPanel(d);
          const t2 = d.threads[2];
          if (!await frame.evaluate((id) => { const b = document.querySelector(`button[data-take-lead="${id}"]`); return !!b && b.disabled; }, t2.id)) {
            await askTakeOver(d, frame);
            await answerDialog(d, 'Take over');
          }
          const leads = () => frame.evaluate((id) => { const r = document.querySelector(`.row:has(input[data-id="${id}"]) .role`); return !!r && r.classList.contains('lead') && !document.querySelector(`button[data-take-lead="${id}"]`); }, t2.id);
          for (let i = 0; i < 3 && !await leads(); i++) {
            passHandOver(d, t2.id);
            await d.until(leads, 15000, 500);
          }
          if (!await leads()) throw new Error('the demo conversation did not become the lead once the hand-over\'s time had passed');
          await rest(d, frame, 'bottom');
          await d.away();
          await d.sleep(500);
          return d.part('workbench.parts.panel');
        },
        undo: async (d) => {
          await d.away();
          await d.exec('notifications.clearAll').catch(() => {});
          if (tone === 'light') { await theme(d, 'Default Dark Modern'); await d.sleep(2000); }
          try { fs.unlinkSync(stewardsFile(d)); } catch (_) { /* gone */ }
          for (const t of d.threads.slice(1)) await closeTab(d, t);
          await d.exec('workbench.action.closePanel').catch(() => {});
          d.several = null;
          await d.sleep(800);
        },
      },
    ];
  }),
  {
    name: 'steward-new-switch', features: ['steward-new-switch', 'steward-panel'],
    expect: 'The Supervisor panel for the demo conversation. "New conversations" at the top right, beside "All, including new ones", is ticked; '
      + '"All, including new ones" is not. The boxes of the rows below are not greyed, and the header line reads "Managed by" and the demo '
      + 'conversation\'s title with one crown after it.',
    unchanged: null,
    act: async (d) => {
      /* The panel lists only conversations that have a process, which a tab starts once its page has loaded. */
      const others = d.threads.slice(1).map((t) => t.id);
      for (const t of d.threads.slice(1)) await thread(d, t);
      await d.exec('claude-vscode.editor.open', d.sid);
      await d.sleep(1000);
      const frame = await stewardPanel(d);
      const listed = () => frame.evaluate((ids) => ids.filter((id) => !!document.querySelector(`input[data-id="${id}"]`)), others).catch(() => []);
      if (!await d.until(async () => (await listed()).length === others.length, 60000, 1000)) {
        throw new Error(`the Supervisor panel lists ${JSON.stringify(await listed())} of ${JSON.stringify(others)} in 60 s`);
      }
      await frame.locator('input[data-later]').first().click();
      if (!await d.until(() => frame.evaluate(() => { const b = document.querySelector('input[data-later]'); return !!b && b.checked; }), 10000, 300)) {
        throw new Error('New conversations did not turn on');
      }
      await d.away();
      await d.sleep(500);
      return d.part('workbench.parts.panel');
    },
    undo: async (d) => { try { fs.unlinkSync(stewardsFile(d)); } catch (_) { /* gone */ } await d.sleep(1500); },
  },
  {
    name: 'steward-list-changed', features: ['steward-list-change'],
    expect: 'The Supervisor panel for the demo conversation, after you asked it in its own conversation to take "Add a dry-run flag to the cleanup '
      + 'script" and to stop managing "Why does the nightly export skip archived rows?". The row of "Add a dry-run flag to the cleanup script" '
      + 'is ticked, the row of "Why does the nightly export skip archived rows?" is not, and the header counts 1.',
    unchanged: null,
    act: async (d) => {
      const [t1, t2] = d.threads.slice(1);
      await stewardOf(d, [t1.id]);
      typed(d, d.sid, `Take "${t2.title}" too.`);
      const said = await relay(d, d.sid, ['--take'], t2.title);
      if (!/^Done: /.test(said)) throw new Error(`the supervisor did not take it: ${said}`);
      typed(d, d.sid, `Stop managing "${t1.title}".`);
      const dropped = await relay(d, d.sid, ['--drop', t1.id]);
      if (!/^Done: /.test(dropped)) throw new Error(`the supervisor did not drop it: ${dropped}`);
      const frame = await stewardPanel(d);
      if (!await d.until(() => frame.evaluate(([a, b]) => { const x = document.querySelector(`input[data-id="${a}"]`), y = document.querySelector(`input[data-id="${b}"]`);
        return !!x && x.checked && !!y && !y.checked; }, [t2.id, t1.id]), 20000, 500)) {
        throw new Error('the boxes did not show the change');
      }
      await d.away();
      await d.sleep(500);
      return d.part('workbench.parts.panel');
    },
    undo: async (d) => { try { fs.unlinkSync(stewardsFile(d)); } catch (_) { /* gone */ } await d.sleep(1500); },
  },
  {
    name: 'steward-archived', features: ['steward-archive'],
    expect: 'Agent Plus\'s session list in the side bar. The demo conversation supervises "Why does the nightly export skip archived rows?", '
      + 'and was asked to archive it. Its row is now in the list\'s open Archived section.',
    unchanged: null,
    act: async (d) => {
      const [t1] = d.threads.slice(1);
      await stewardOf(d, [t1.id]);
      typed(d, d.sid, `Archive "${t1.title}".`);
      const said = await relay(d, d.sid, ['--archive', t1.id]);
      if (!/^Archived: /.test(said)) throw new Error(`the supervisor did not archive it: ${said}`);
      const list = await agentList(d);
      const head = list.locator('.sl-section[data-key="archived"] .sl-head').first();
      if (!await d.until(() => head.isVisible().catch(() => false), 20000, 500)) throw new Error('the list has no Archived section');
      if (!await head.evaluate((e) => e.parentElement.classList.contains('sl-open')).catch(() => true)) await head.click();
      if (!await d.until(() => list.evaluate((t) => [...document.querySelectorAll('.sl-section[data-key="archived"] .sl-title')].some((e) => e.textContent === t), t1.title), 20000, 500)) {
        throw new Error('the row did not move to Archived');
      }
      await d.away();
      await d.sleep(500);
      return d.sidebar();
    },
    undo: async (d) => {
      const [t1] = d.threads.slice(1);
      const list = await agentList(d);
      await agentMenuPick(d, list, t1.title, 'Unarchive');
      try { fs.unlinkSync(stewardsFile(d)); } catch (_) { /* gone */ }
      await d.sleep(1500);
    },
  },
  {
    name: 'steward-moved', features: ['steward-transfer'],
    expect: 'The Supervisor panel is open for the demo conversation. In that conversation, you asked it to move "Why does the nightly export skip '
      + 'archived rows?" and "Add a dry-run flag to the cleanup script" to "Find where the retry delay for the inventory sync is set". Neither of the '
      + 'two rows is ticked, and the box of the conversation they were moved to is greyed out, as a supervisor\'s is.',
    unchanged: null,
    act: async (d) => {
      const [t3, t1, t2] = d.threads;
      /* The Supervisor panel lists only conversations open in a window, which the steps before may not have opened. */
      for (const t of [t1, t2, t3]) { await d.exec('claude-vscode.editor.open', t.id); await d.sleep(1500); }
      await stewardOf(d, [t1.id, t2.id]);
      typed(d, d.sid, `Move "${t1.title}" and "${t2.title}" to "${t3.title}"; it supervises them from now on.`);
      const said = await relay(d, d.sid, ['--transfer', t3.id, t1.id, t2.id]);
      if (!/^Moved: /m.test(said)) throw new Error(`the supervisor did not move them: ${said}`);
      const frame = await stewardPanel(d);
      if (!await d.until(() => frame.evaluate(([a, b, c]) => {
        const x = document.querySelector(`input[data-id="${a}"]`), y = document.querySelector(`input[data-id="${b}"]`), z = document.querySelector(`input[data-id="${c}"]`);
        return !!x && !x.checked && !!y && !y.checked && !!z && z.disabled;
      }, [t1.id, t2.id, t3.id]), 20000, 500)) throw new Error('the boxes did not show the move');
      await d.away();
      await d.sleep(500);
      return d.part('workbench.parts.panel');
    },
    undo: async (d) => { try { fs.unlinkSync(stewardsFile(d)); } catch (_) { /* gone */ } await d.sleep(1500); },
  },
  /* The demo conversation leads "Why does the nightly export skip archived rows?", whose plan asks the user a question
     on row 2, and suggests an answer with the supervisor's script. Its plan is put back afterwards. */
  {
    name: 'steward-draft', features: ['steward-draft'],
    expect: 'Agent Plus\'s Answer view at the bottom, on the question "Skip archived rows in the nightly export, or include them behind a '
      + 'flag?" of "Why does the nightly export skip archived rows?". Above the box, in grey italics, a line says Suggested by supervisor and '
      + 'then the demo conversation\'s title in quotes; the box holds "Include them behind a --with-archived flag that is off by default."; '
      + 'Send is enabled. Nothing overlaps or is cut off.',
    unchanged: null,
    act: async (d) => {
      const t1 = d.threads[1];
      const plan = path.join(path.dirname(stewardsFile(d)), `${t1.id}.json`);
      d.draftPlan = { file: plan, had: fs.existsSync(plan) ? fs.readFileSync(plan, 'utf8') : null };
      fs.writeFileSync(plan, JSON.stringify({ nodes: [{ title: 'Find where archived rows are dropped', state: 'done' },
        { title: 'Decide what to do with archived rows', state: 'waiting', waitingOn: 'user', question: 'Skip archived rows in the nightly export, or include them behind a flag?' }] }));
      await d.exec('claude-vscode.editor.open', t1.id);
      await d.sleep(1500);
      await stewardOf(d, [t1.id]);
      const said = await relay(d, d.sid, ['--draft', t1.id, '2'], 'Include them behind a --with-archived flag that is off by default.');
      if (!/^Drafted: /.test(said)) throw new Error(`the suggestion was not drafted: ${said}`);
      await d.exec('agentPlus.answer.focus');
      const frame = await d.frameWhere(() => { const s = document.getElementById('suggested'), t = document.getElementById('text');
        return !!s && /^Suggested by supervisor /.test(s.textContent) && !!t && /--with-archived/.test(t.value); }, 20000);
      if (!frame) throw new Error('the Answer view did not show the suggestion');
      /* The box takes an answer once Agent Plus counts the conversation as running, which it does when the next list from
         its source has it. */
      if (!await d.until(() => frame.evaluate(() => !document.getElementById('text').disabled && !document.getElementById('send').disabled).catch(() => false), 90000, 1000)) {
        throw new Error('the Answer view did not take answers for the open conversation');
      }
      await d.away();
      await d.sleep(500);
      return d.part('workbench.parts.panel');
    },
    undo: async (d) => {
      try { fs.unlinkSync(stewardsFile(d)); } catch (_) { /* gone */ }
      const p = d.draftPlan;
      if (p) { if (p.had === null) { try { fs.unlinkSync(p.file); } catch (_) { /* gone */ } } else fs.writeFileSync(p.file, p.had); }
      await d.exec('workbench.action.closePanel').catch(() => {});
      await d.sleep(1500);
    },
  },
  /* Two supervisors of "Add a dry-run flag to the cleanup script": "Find where the retry delay for the inventory sync is
     set" leads it and "Why does the nightly export skip archived rows?" observes it. The observer runs the supervisor's
     script itself, as a Bash call the fake model brings and Claude Code asks to run, and the fake model's reply gives
     what the script printed: its message to the led conversation refused, with the lead named; then the take-over
     question; then, after the user's yes, the answer saying the lead is asked to hand the conversation over. The last
     step has the lead send its hand-over note, running the script the same way. */
  {
    name: 'steward-observer-refused', features: ['steward-observer-refused'],
    expect: 'The conversation "Why does the nightly export skip archived rows?" is in front. It is one of the two supervisors of "Add a dry-run flag '
      + 'to the cleanup script", which "Find where the retry delay for the inventory sync is set" leads. Its last message from you asks the fake model '
      + 'to run a command given in base64 (how this run has a conversation run the supervisor\'s script); then comes a Bash call of '
      + 'steward-relay.py that sends the led conversation "Turn the dry-run flag on by default.", and a reply that starts "It printed:" and gives the '
      + 'script\'s answer in full, after the line Exit code 1: Not sent: "Add a dry-run flag to the cleanup script" is led by "Find where the retry delay for the inventory sync '
      + 'is set" (and its session id); you observe it. To act on it, run steward-relay.py --take-lead with the led conversation\'s session id and '
      + '--ask, and ask the user.',
    unchanged: null,
    act: async (d) => {
      const [t0, t1, t2] = d.threads;
      for (const t of [t0, t1, t2]) { await d.exec('claude-vscode.editor.open', t.id); await d.sleep(1000); }
      leadTable(d, t0, t1, t2);
      await d.sleep(6000);
      const frame = await thread(d, t1);
      await runAsked(d, frame, fakeModel.COMMAND_REQUEST(relayLine(d, [t2.id], 'Turn the dry-run flag on by default.')), 'steward-relay.py');
      if (!await d.until(() => lastReplyHas(frame, 'you observe it.'), 20000, 500)) throw new Error('the script\'s refusal is not in the reply');
      await toBottom(frame);
      await d.away();
      return d.editor();
    },
  },
  {
    name: 'steward-take-lead-asked', features: ['steward-take-lead'],
    expect: 'The conversation "Why does the nightly export skip archived rows?" is still in front. Its last turn ran steward-relay.py --take-lead with '
      + '--ask, again from a message that gives the command in base64, and the reply that starts "It printed:" says to ask the user exactly this, '
      + 'word for word, and end the turn, then gives the question: Should I ("Why does the nightly export skip archived rows?") take over "Add a '
      + 'dry-run flag to the cleanup script"? It is led by "Find where the retry delay for the inventory sync is set" now. If you agree, "Find where '
      + 'the retry delay for the inventory sync is set" becomes an observer and I go on with what you asked. After the question it says that only a '
      + 'clear yes in your next message counts.',
    unchanged: null,
    act: async (d) => {
      const [, t1, t2] = d.threads;
      const frame = await thread(d, t1);
      await runAsked(d, frame, fakeModel.COMMAND_REQUEST(relayLine(d, ['--take-lead', t2.id, '--ask'])), 'steward-relay.py');
      if (!await d.until(() => lastReplyHas(frame, 'take over'), 20000, 500)) throw new Error('the take-over question is not in the reply');
      await toBottom(frame);
      await d.away();
      return d.editor();
    },
  },
  {
    name: 'steward-take-lead', features: ['steward-take-lead'],
    expect: 'The conversation "Why does the nightly export skip archived rows?" is still in front. Its last message from you starts "Yes, take it '
      + 'over." and gives the next command in base64; the Bash call after it ran steward-relay.py --take-lead without --ask, and the reply that '
      + 'starts "It printed:" reads: Agreed: "Find where the retry delay for the inventory sync is set" (and its session id) is asked to hand "Add a '
      + 'dry-run flag to the cleanup script" over to you, and leads it until then, at most 10 minutes. A notice tells you when you lead it; send it '
      + 'nothing before that.',
    unchanged: null,
    act: async (d) => {
      const [, t1, t2] = d.threads;
      const frame = await thread(d, t1);
      await runAsked(d, frame, `Yes, take it over. ${fakeModel.COMMAND_REQUEST(relayLine(d, ['--take-lead', t2.id]))}`, 'steward-relay.py');
      if (!await d.until(() => lastReplyHas(frame, 'is asked to hand'), 20000, 500)) {
        throw new Error(`the take-over was not agreed: ${JSON.stringify(leadOfFile(d, t2.id))}`);
      }
      await toBottom(frame);
      await d.away();
      return d.editor();
    },
  },
  {
    name: 'steward-take-lead-handed', features: ['steward-take-lead'],
    expect: '"Add a dry-run flag to the cleanup script" is in front. Its last message from you is the hand-over note its lead until '
      + 'now sent it, with a purple bar down the left edge and a faint purple tint across the note. A rounded purple badge sits '
      + 'between the time and the underlined link "Open the supervisor" on the note\'s first row. The badge starts with a small drawn compass (a circle with a needle across it) in the badge\'s text colour, '
      + 'followed by "Instruction from supervisor Find where the retry delay for the inventory sync is set". '
      + 'The opening line "Sent by the supervisor ..." is not shown. Below the badge, the '
      + 'first line reads: From your lead supervisor "Find where the retry delay for the inventory sync is set": from now on your '
      + 'lead supervisor is "Why does the nightly export skip archived rows?". The next line reads "I asked it to keep the dry-run '
      + 'flag off by default; the other supervisor takes over from here." The fake model\'s reply follows.',
    unchanged: null,
    act: async (d) => {
      const [t0, t1, t2] = d.threads;
      const note = 'I asked it to keep the dry-run flag off by default; the other supervisor takes over from here.';
      /* The hand-over sends the lead a notice while the script runs, which its process takes as a turn at once; a call
         written into its transcript from outside would then sit on a second branch beside that turn. */
      const lead = await thread(d, t0);
      await runAsked(d, lead, fakeModel.COMMAND_REQUEST(relayLine(d, ['--hand-over', t2.id], note)), 'steward-relay.py');
      if (!await d.until(() => transcriptHas(d, t0.id, 'Handed over: '), 20000, 500)) {
        throw new Error(`the lead did not hand the conversation over: ${JSON.stringify(leadOfFile(d, t2.id))}`);
      }
      const e = leadOfFile(d, t2.id);
      if (!e || e.lead !== t1.id) throw new Error(`the conversation's lead did not change: ${JSON.stringify(e)}`);
      const frame = await thread(d, t2);
      await d.until(() => lastReplyHas(frame, PLAIN), 20000, 500);
      /* Claude Code shows a long message of yours folded to its first lines, with a Show more button while the pointer
         is over it. */
      const mine = frame.locator('[class*="userMessage_"]:not([data-pinned-line])').last();
      await mine.hover({ timeout: 5000 }).catch(() => {});
      await frame.locator('button', { hasText: /^\s*Show more\s*$/ }).last().click({ timeout: 5000 }).catch(() => {});
      await d.sleep(800);
      await toBottom(frame);
      await d.away();
      return d.editor();
    },
    /* The supervisor steps opened all three threads' tabs, the lead's too. */
    undo: async (d) => {
      try { fs.unlinkSync(stewardsFile(d)); } catch (_) { /* gone */ }
      for (const t of d.threads) await closeTab(d, t);
      await d.exec('workbench.action.closePanel').catch(() => {});
      await d.sleep(800);
    },
  },
  {
    name: 'conversation-links', features: ['conversation-links'],
    expect: 'The last reply in the demo conversation names the conversation "Add a dry-run flag to the cleanup script" twice: once '
      + 'on its own at the start of the reply, and once inside corner brackets. Both are drawn as links, in the same colour and '
      + 'style as the other links Claude Code draws in replies, and the brackets themselves are not part of the link. The 8 '
      + 'characters after "By its short id:" are a link to it too while no other running conversation\'s id starts with them, and '
      + 'plain text otherwise; the demo\'s conversations share their first 8 characters, so either is right. The rest of the reply '
      + 'is plain text. Where the machine has no CJK font the corner brackets show as empty boxes; that is the font, not the links.',
    unchanged: null,
    act: async (d) => { await toMentions(d, d.threads[2], true); await d.away(); return d.editor(); },
  },
  {
    name: 'conversation-links-hover', features: ['conversation-links'],
    expect: 'The mouse rests on the first link in the last reply, and a label floats next to it: the first line is the title "Add a '
      + 'dry-run flag to the cleanup script", the second says "Claude Code conversation 7d1f3c2a, active" and how long ago. The '
      + 'label is wholly inside the panel, readable, and does not hide the link itself.',
    unchanged: 'The conversation is as in the picture before, scrolled to the same place.',
    act: async (d) => {
      await toMentions(d, d.threads[2], false);
      await rest(d, d.conv);
      await mentionLinks(d, d.threads[2]).first().hover();
      if (!await d.until(() => d.conv.evaluate(() => { const b = document.querySelector('[data-ccp-label="1"]'); return !!b && !!b.innerText.trim(); }), 3000, 100)) {
        throw new Error('no hover label appeared over the link');
      }
      await d.sleep(300);
      return d.editor();
    },
    undo: (d) => rest(d, d.conv),
  },
  {
    name: 'session-twice', features: ['session-twice'],
    expect: 'The conversation "Add a dry-run flag to the cleanup script" runs in two Claude Code processes at once. In the Supervisor '
      + 'panel at the bottom, its row says "2 processes" and has a "Stop the old process" button. In Agent Plus\'s session list in '
      + 'the side bar, its row says "2 processes" after the title, and the mouse rests on that row: the hover box under it has a '
      + 'line "Open in 2 processes at once". The box is wholly inside the side bar; nothing overlaps.',
    unchanged: null,
    act: async (d) => {
      const t = d.threads[2];
      /* Its tab first: Claude Code starts no process of its own for a conversation another process runs. */
      await d.exec('claude-vscode.editor.open', t.id);
      if (!await d.until(() => liveOf(d, t.id).length === 1, 60000, 500)) throw new Error('its tab runs no process of its own');
      d.twicePid = await d.call(`const k = require('child_process').spawn(arg.bin, ['--output-format', 'stream-json', '--input-format', 'stream-json', '--verbose',
        '--resume', arg.id], { cwd: arg.cwd, env: Object.assign({}, process.env, arg.env), stdio: ['pipe', 'ignore', 'ignore'] });
        globalThis.__ccpLookSecond = k; return k.pid;`,
      { bin: claudeCli(d), id: t.id, cwd: d.profile.folder,
        env: { ANTHROPIC_BASE_URL: d.model.url, ANTHROPIC_API_KEY: require('./lib/fake-home').KEY, CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
          DISABLE_AUTOUPDATER: '1', CLAUDE_CODE_ENTRYPOINT: 'claude-vscode' } });
      if (!await d.until(() => liveOf(d, t.id).some((r) => r.pid === d.twicePid) && liveOf(d, t.id).length === 2, 30000, 500)) throw new Error('the second process did not start');
      const frame = await stewardOf(d, []);
      if (!await d.until(() => frame.evaluate((id) => { const a = document.querySelector(`li.row a.name[data-open="${id}"]`), li = a && a.closest('li.row'); return !!li && !!li.querySelector('[data-stop-old]'); }, t.id), 45000, 1000)) {
        throw new Error('the Supervisor panel does not mark it as run twice');
      }
      d.twiceFrame = frame;
      const list = await agentList(d);
      await agentRowWhere(d, list, titleNow(d, t), (s) => /\b2 processes\b/.test(s.procs), 30000, 'does not say 2 processes');
      await agentHover(d, list, titleNow(d, t), /Open in 2 processes at once/);
      return d.body();
    },
  },
  {
    name: 'session-twice-stopped', features: ['session-twice'],
    expect: 'Stop the old process was clicked: a notification at the bottom right says "Stopped process <a number> of that '
      + 'conversation." ' + NOTICE_TIME_SAID + ' In the Supervisor panel no row says "2 processes" or has a "Stop the old process" '
      + 'button. The row of "Add a dry-run flag to the cleanup script" may be gone: the process stopped was the one its tab ran, '
      + 'so for now no window shows it running.',
    unchanged: 'The tab bar is as before.',
    act: async (d) => {
      const t = d.threads[2];
      if (!d.twiceFrame) throw new Error('the conversation was not run twice');
      await d.twiceFrame.locator(`[data-stop-old="${t.id}"]`).first().click({ timeout: 5000 });
      const said = () => d.page.evaluate(() => [...document.querySelectorAll('.notification-list-item-message')].some((e) => /^(?:\[[^\]]+\] )?Stopped process \d+/.test(e.innerText)));
      if (!await d.until(said, 15000, 300)) throw new Error('no notice that the old process was stopped appeared within 15 s');
      /* The panel reads the processes again every half second until the stopped one has ended, for five seconds at most. */
      const once = () => d.twiceFrame.evaluate((id) => { const a = document.querySelector(`li.row a.name[data-open="${id}"]`), li = a && a.closest('li.row');
        return !document.querySelector(`[data-stop-old="${id}"]`) && !(li && li.querySelector('.twice')); }, t.id).catch(() => false);
      if (!await d.until(once, 8000, 300)) throw new Error('the Supervisor panel still says the conversation runs in two processes 8 s after the stop');
      await d.sleep(500);
      await d.away();
      return d.body();
    },
    undo: async (d) => {
      await d.call('if (globalThis.__ccpLookSecond) globalThis.__ccpLookSecond.kill(); return true;').catch(() => {});
      await d.exec('notifications.clearAll').catch(() => {});
      const frame = await stewardOf(d, []).catch(() => null);
      if (frame) await frame.locator('button[data-act="none"]').click().catch(() => {});
      await d.sleep(1500);
      for (const t of d.threads.slice(1)) await closeTab(d, t);
      await d.exec('workbench.action.closePanel').catch(() => {});
      await d.exec('claude-vscode.editor.open', d.sid);
      await d.sleep(800);
    },
  },

  /* Agent Plus. */
  {
    name: 'work-plan', features: ['work-plan-view'],
    expect: 'Agent Plus\'s work plan view in the side bar: the demo conversation\'s plan as a tree of numbered rows, each with a '
      + 'mark for its state (done, to do, waiting, parked, discussing), indented to show which rows sit under which. Titles '
      + 'are readable; rows do not overlap; there are no empty rows.',
    unchanged: 'The Supervisor panel is closed, the extra tabs are gone, and the first tab\'s title has no crown.',
    act: async (d) => { await d.exec('workbench.view.extension.agentPlus'); await d.sleep(1500); await d.widen(); await d.away(); return d.sidebar(); },
  },
  /* The pen on a work plan row, which puts "About row N (title): " into the conversation's message box (prefill in
     src/claude-source.js). Undo empties the box again, because an answer sent later is refused while the box holds
     text. */
  {
    name: 'work-plan-pen', features: ['write-about-row'],
    expect: 'In the side bar, Agent Plus\'s work plan view with the mouse on the row "3. Monthly budgets per category, with an '
      + 'over-budget warning in report", which shows a pen button at its right end; VS Code\'s hover box for that '
      + 'row may cover part of the view. In the demo conversation on the right, the '
      + 'message box holds "About row 3 (Monthly budgets per category, with an over-budget warning in report): " and nothing '
      + 'else, fully readable, with its focus border drawn. The conversation above it has no new message from you.',
    unchanged: 'The work plan view lists the same rows as before.',
    act: async (d) => {
      const text = 'About row 3 (Monthly budgets per category, with an over-budget warning in report): ';
      await demoAt(d, '', { focus: true });
      /* Point the work plan view at this conversation the way a click on the plan bar does; otherwise it follows the
         conversation in front only after that tab has reported its session to Agent Plus. */
      await d.exec('agentPlus.showWorkPlanOf', { sourceId: 'claude-code', sessionId: d.sid });
      await d.sleep(1500);
      const row = d.page.locator('[id="workbench.parts.sidebar"] .monaco-list-row')
        .filter({ has: d.page.locator('.label-name', { hasText: /^3\. Monthly budgets per category/ }) }).first();
      if (!await d.until(() => row.isVisible().catch(() => false), 15000, 500)) throw new Error('no row 3 in the work plan view');
      await row.hover();
      const pen = row.locator('.action-label[aria-label="Agent Plus: Write About This Row in Its Conversation"]');
      if (!await d.until(() => pen.isVisible().catch(() => false), 5000, 200)) throw new Error('no pen on the row: the Agent Plus installed may not have one');
      await pen.click();
      const box = () => d.conv.evaluate(() => { const b = document.querySelector('[role="textbox"][aria-label="Message input"]'); return b ? b.textContent : null; });
      if (!await d.until(async () => (await box()) === text, 10000, 200)) throw new Error(`the message box holds ${JSON.stringify(await box())}`);
      await row.hover();
      await d.sleep(500);
      const sb = await d.sidebar(), ed = await d.editor();
      if (!sb || !ed) return ed || sb;
      const x = Math.min(sb.x, ed.x), y = Math.min(sb.y, ed.y);
      return { x, y, width: Math.max(sb.x + sb.width, ed.x + ed.width) - x, height: Math.max(sb.y + sb.height, ed.y + ed.height) - y };
    },
    undo: async (d) => {
      await d.conv.locator('[role="textbox"][aria-label="Message input"]').first().click();
      await d.page.keyboard.press('Control+a');
      await d.page.keyboard.press('Delete');
      await d.sleep(400);
      await rest(d, d.conv);
    },
  },
  {
    name: 'conversations-view', features: ['conversations-view'],
    expect: 'Agent Plus\'s Conversations view at the bottom of the window. It lists the demo conversation, with its questions '
      + 'waiting for you (such as whether a category has one budget for every month) shown under it. Rows are readable, not '
      + 'cut off, and not duplicated.',
    unchanged: 'The side bar shows the work plan as before.',
    act: async (d) => {
      await d.exec('agentPlus.showConversations');
      await d.sleep(3000);
      await d.away();
      return d.part('workbench.parts.panel');
    },
  },
  {
    name: 'answer-view', features: ['conversations-view'],
    expect: 'One question of the demo conversation was clicked in the Conversations view, and the Answer view shows it: the '
      + 'question\'s full text, a box to type an answer in, and a button to send it. Nothing in it overlaps or is cut off.',
    unchanged: 'The Conversations view lists the same rows as before.',
    act: async (d) => {
      const row = d.page.locator('[id="workbench.parts.panel"] .monaco-list-row').filter({ hasText: /Should a category have one budget/ }).first();
      if (!await d.until(() => row.isVisible().catch(() => false), 15000, 500)) throw new Error('no question of the demo conversation in the Conversations view');
      await row.click();
      await d.sleep(2500);
      d.answer = await d.frameWhere(() => !!document.querySelector('textarea[placeholder^="Your answer"]') && /budget/i.test(document.body.innerText), 15000);
      if (!d.answer) throw new Error('the Answer view did not show the question');
      await d.away();
      return d.part('workbench.parts.panel');
    },
  },
  {
    name: 'answer-sent', features: ['answer-typed'],
    expect: 'An answer typed into the Answer view, "One amount for every month.", has been sent: in the demo conversation your '
      + 'newest message, with its time and the colored bar, reads My answer to row 3.1.1 ("Should a category have one budget '
      + '..."): and then, on a line of its own, One amount for every month. A reply follows it.',
    unchanged: 'The rest of the demo conversation is as before. In its earlier reply about "Add a dry-run flag to the cleanup '
      + 'script", a conversation\'s name or short id is a link only while that conversation is listed as running, as the step that '
      + 'shows those links says.',
    act: async (d) => {
      if (!d.answer) throw new Error('the Answer view is not open');
      await d.answer.locator('textarea[placeholder^="Your answer"]').first().fill('One amount for every month.');
      await d.answer.getByText('Send', { exact: true }).first().click({ timeout: 5000 });
      const reached = await d.until(() => d.conv.evaluate(() => document.body.innerText.includes('One amount for every month.')), 30000, 500);
      if (!reached) throw new Error('the answer did not appear in the conversation within 30 s');
      await d.until(() => lastReplyHas(d.conv, PLAIN), 30000, 500);
      await d.exec('claude-vscode.editor.open', d.sid);
      await d.sleep(1000);
      await toBottom(d.conv);
      await d.sleep(800);
      await d.away();
      return d.editor();
    },
    undo: async (d) => { await d.exec('workbench.action.closePanel').catch(() => {}); await d.sleep(600); },
  },

  /* Live turns, in the first fake conversation, against the fake model. */
  {
    name: 'live-running', features: ['dot-working', 'tool-clock'],
    expect: 'A turn is running in the conversation "Find where the retry delay for the inventory sync is set", in '
      + 'a tab of its own, with Focus view on: a filled green dot appears at the top right of the tab\'s logo, '
      + 'and another filled green dot appears on its row\'s Claude Code logo in Agent Plus\'s session list in the '
      + 'side bar; and the working line above the message box says no tool has been called yet this turn and how '
      + 'long ago your message was sent.',
    unchanged: 'The panel at the bottom is closed; the side bar now shows Agent Plus\'s session list.',
    act: async (d) => {
      const frame = await live(d);
      await focusIn(d, frame, true);
      const list = await agentList(d);
      await d.exec('claude-vscode.editor.open', d.threads[0].id);
      await d.sleep(800);
      d.model.hold();
      const turns = d.model.turns();
      await send(d, frame, 'Run the tests again.');
      if (!await d.until(() => d.model.turns() > turns, 30000, 300)) throw new Error('the message did not reach the model in 30 s');
      await d.sleep(4000);
      await agentRowWhere(d, list, titleNow(d, d.threads[0]), (s) => s.dot === 'green', 20000, 'has no green dot');
      await d.away();
      return d.body();
    },
  },
  {
    name: 'live-reply', features: ['reply-figures', 'context-meter', 'dot-stopped'],
    expect: 'The reply has landed: "' + PLAIN + '" is the newest reply. Its first row carries its time, how long the turn took, '
      + '"ctx" with a share between 1% and 100%, "cost $" with an amount, and the model name. The tab\'s logo has no dot at '
      + 'all and its title no envelope: the conversation stopped while its tab was in front. The usage meter shows in the footer.',
    unchanged: 'The earlier messages of this conversation are as before, except that Focus view is now '
      + 'off: the tool calls it folded there are drawn open again.',
    act: async (d) => {
      const frame = await live(d);
      d.model.release();
      if (!await d.until(() => lastReplyHas(frame, PLAIN), 30000, 500)) throw new Error('the reply did not appear within 30 s');
      await focusIn(d, frame, false);
      await toBottom(frame);
      await d.sleep(2500);
      await d.away();
      return d.editor();
    },
  },
  /* Claude Code's host asks a conversation's CLI for its figures when it starts and after each turn, which the step
     before ran. */
  {
    name: 'agent-plus-account', features: ['agent-plus-account'],
    expect: 'Agent Plus\'s session list in the side bar, its ACCOUNT & USAGE section at the top opened. In it a Claude Code part, '
      + 'headed by the Claude Code logo and its name, has a row Sign-in with "API key" and ends with the figures of the conversation in front: a small heading in '
      + 'capitals, THIS CONVERSATION, and under it the conversation\'s title, "Find where the retry delay for the inventory sync '
      + 'is set". Under that four rows, each a label and a value: Estimated cost with '
      + 'a dollar amount, Total duration (API) and Total duration (wall) each with a time such as "2.3s" or "1m 5s", and Total '
      + 'code changes such as "0 lines added, 0 lines removed". The labels and values line up and are readable, and nothing is '
      + 'cut off at the side bar\'s edge.',
    unchanged: 'The conversation in the editor is as before.',
    act: async (d) => {
      await live(d);
      const list = await agentList(d);
      const section = () => list.evaluate(() => {
        const a = document.querySelector('.sl-section[data-key="account"]');
        return a && !a.classList.contains('sl-hidden') ? { open: a.classList.contains('sl-open'), text: a.textContent } : null;
      }).catch(() => null);
      if (!await d.until(async () => { const s = await section(); return s && /Claude Code/.test(s.text); }, 30000, 500)) {
        throw new Error(`Account & usage in Agent Plus's list has no Claude Code part within 30 s: ${JSON.stringify(await section())}`);
      }
      if (!(await section()).open) await list.locator('.sl-section[data-key="account"] .sl-head').first().click();
      const full = await d.until(async () => { const s = await section(); return s && s.open && /Estimated cost/.test(s.text) && /Total duration \(wall\)/.test(s.text)
        && /Total code changes/.test(s.text) && s; }, 30000, 500);
      if (!full) throw new Error(`Account & usage does not show the figures of the conversation in front: ${JSON.stringify(await section())}`);
      await d.away();
      return d.sidebar();
    },
  },
  {
    name: 'off-context-share', features: ['reply-figures'], ...off('claudeCodePlus.show.contextShare'),
    expect: 'The newest reply\'s figures no longer include "ctx" and its share; the time, duration, cost and model remain, '
      + 'without a doubled separator dot.',
    unchanged: 'The conversation is otherwise as before.',
    area: async (d) => { const frame = await live(d); await toBottom(frame); await d.sleep(600); return d.editor(); },
  },
  {
    name: 'off-cost', features: ['reply-figures'], ...off('claudeCodePlus.show.cost'),
    expect: 'The "ctx" share is back, and the cost is gone from the newest reply\'s figures; no doubled separator dot.',
    unchanged: 'The conversation is otherwise as before.',
    area: async (d) => { const frame = await live(d); await toBottom(frame); await d.sleep(600); return d.editor(); },
  },
  {
    name: 'live-unread', features: ['unread-envelope', 'dot-stopped', 'need-you-notices'],
    expect: 'A reply landed while the conversation\'s tab was in the background, behind a text file (notes.txt) opened in the '
      + 'same group: that tab\'s logo has no dot, and its title ends in a white envelope. In Agent Plus\'s session list in the '
      + 'side bar, the logo on its row has no dot either, and an envelope icon follows its title, before the time; the title '
      + 'does not run into it, and the row\'s time lines up with the other rows\'. No red or blue dot anywhere. No notification '
      + 'at the bottom right: Agent Plus shows none for a conversation this window shows.',
    unchanged: 'The tab bar has the same Claude Code tabs as before, plus notes.txt.',
    act: async (d) => {
      const frame = await live(d);
      const list = await agentList(d);
      await d.exec('claude-vscode.editor.open', d.threads[0].id);
      await d.sleep(600);
      if (!await d.front()) throw new Error('the window did not get the focus, which Agent Plus needs before it shows a notice');
      await d.exec('notifications.clearAll');
      d.model.hold();
      const turns = d.model.turns();
      await send(d, frame, 'And in the staging config?');
      if (!await d.until(() => d.model.turns() > turns, 30000, 300)) throw new Error('the message did not reach the model in 30 s');
      if (!await d.until(() => seenWorking(d, d.threads[0].id), SEEN_MS, 300)) throw new Error('Agent Plus did not see the turn running in 60 s');
      await notesInFront(d);
      await d.sleep(800);
      d.model.release();
      await d.away();
      if (!await d.until(() => seenUnread(d, d.threads[0].id), SEEN_MS, 300)) throw new Error('Agent Plus did not see the reply unread in 60 s');
      const said = `"${d.threads[0].title}" finished.`;
      if (await d.until(async () => ((await needToasts(d)) || []).some((x) => noticeSays(x, said)), 9000, 300)) throw new Error('Agent Plus showed a notice for a conversation this window shows');
      const counted = await needCountBox(d);
      if (counted) throw new Error(`Agent Plus counted an unread reply as waiting for you: ${JSON.stringify(counted)}`);
      await agentRowWhere(d, list, titleNow(d, d.threads[0]), (s) => s.unread === 1 && s.dot === 'none', 20000, 'does not show one envelope and no dot');
      return d.body();
    },
  },
  {
    name: 'need-you-count', features: ['need-you-notices'],
    expect: 'A close-up shows Agent Plus\'s Conversations entry in the status bar\'s own colours with no warning background. The '
      + 'entry reads "1 conversation needs you" because a conversation in another VS Code window is waiting for you to approve a '
      + 'Bash command. If Agent Plus has already counted the demo conversation, whose plan has questions for you to decide, the '
      + 'entry reads "2 conversations need you". The conversation here with an unread reply is not counted.',
    unchanged: 'The window is as before.',
    act: async (d) => {
      /* The entry's text counts every conversation that needs you, the demo conversation too once Agent Plus has read the
         questions of its plan; its hover lists the waiting ones in a group of their own. */
      const waits = Number(((await needCountBox(d)) || {}).text) || 0;
      const want = needTotal(((await needEntry(d)) || {}).says) + 1;
      otherWindow(d, [{ sessionId: LOOK_ID(15), title: 'Tag the release build', waitingFor: { kind: 'permission', tool: 'Bash' } }]);
      /* The status bar around the entry; a failing step's picture uses it too. */
      const near = async (c) => {
        if (!c) return null;
        const width = await d.page.evaluate(() => innerWidth);
        const x = Math.max(0, c.x - 200);
        return { x, y: c.y - 4, width: Math.min(width, c.x + c.width + 200) - x, height: c.height + 8 };
      };
      const b = await d.until(async () => { const c = await needCountBox(d); return c && Number(c.text) === waits + 1 && c; }, 20000, 300);
      if (!b) {
        throw Object.assign(new Error(`Agent Plus did not count the waiting conversation of another window in 20 s: ${JSON.stringify({ waits, now: await needCountBox(d) })}`),
          { area: await near(await needEntry(d)) });
      }
      const says = `${want} ${want === 1 ? 'conversation needs' : 'conversations need'} you`;
      const e = await d.until(async () => { const x = await needEntry(d); return x && x.says === says && x; }, 5000, 300);
      if (!e) throw Object.assign(new Error(`the entry reads "${((await needEntry(d)) || {}).says}", not "${says}"`), { area: await near(await needEntry(d)) });
      return near(e);
    },
    undo: async (d) => {
      noOtherWindow(d);
      await d.until(async () => !(await needCountBox(d)), 20000, 300);
      await d.exec('notifications.clearAll');
      await d.sleep(1500);
    },
  },
  {
    name: 'need-you-list', features: ['need-you-notices'],
    expect: 'After Agent Plus: Show the Conversations That Need You, a list opens at the top of the '
      + 'window with the placeholder "Conversations waiting for you or with an unread reply" and one row: "Find where the retry delay for the inventory '
      + 'sync is set", described as finished.',
    unchanged: 'The editor and the side bar are as before.',
    act: async (d) => {
      await d.call('vscode.commands.executeCommand("agentPlus.showAttention"); return true;');
      const open = () => d.page.evaluate(() => { const q = document.querySelector('.quick-input-widget'); return !!q && !!q.offsetParent && q.innerText; });
      if (!await d.until(async () => /finished/.test((await open()) || ''), 10000, 300)) throw new Error(`the list did not open with the conversation: ${await open()}`);
      await d.sleep(600);
      /* The list lies over the title bar, which the other pictures leave out. */
      const b = await d.page.evaluate(() => { const r = document.querySelector('.quick-input-widget').getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; });
      const pad = 16;
      return { x: Math.max(0, b.x - pad), y: Math.max(0, b.y - pad), width: b.width + 2 * pad, height: b.height + 2 * pad };
    },
    undo: async (d) => { await d.page.keyboard.press('Escape'); await d.sleep(500); await d.exec('notifications.clearAll'); await d.sleep(300); },
  },
  {
    name: 'wait-notice-tool', features: ['wait-notices'],
    expect: 'At the bottom right, one notification from Agent Plus with an Open and a Dismiss button. '
      + 'It reads: "Deploy the staging stack" is waiting for you to approve Bash. The conversation is in another window. '
      + 'No notification from Claude Code asking for permission to use Bash (it reads "Claude wants to use Bash", or "Claude is requesting permission to use Bash" before 2.1.336). ' + NOTICE_SOURCE,
    unchanged: 'The editor and the side bar are as before.',
    ...waitNotice(LOOK_ID(1), 'Deploy the staging stack', { kind: 'permission', tool: 'Bash' }, '"Deploy the staging stack" is waiting for you to approve Bash.'),
  },
  {
    name: 'wait-notice-question', features: ['wait-notices'],
    expect: 'At the bottom right, one notification from Agent Plus with an Open and a Dismiss button, wholly inside the window and '
      + 'readable. It reads: "Pick the region for the new cluster" has a question for you. No notification from Claude Code. '
      + NOTICE_SOURCE,
    unchanged: 'The editor and the side bar are as before.',
    ...waitNotice(LOOK_ID(2), 'Pick the region for the new cluster', { kind: 'question' }, '"Pick the region for the new cluster" has a question for you.'),
  },
  {
    name: 'wait-notice-held', features: ['wait-notices'],
    expect: 'At the bottom right, one notification from Agent Plus with an Open and a Dismiss button, wholly inside the window and '
      + 'readable. It reads: "Review the release notes" has a message from another conversation for you to review. No notification '
      + 'from Claude Code saying a message from another session is waiting for review. ' + NOTICE_SOURCE,
    unchanged: 'The editor and the side bar are as before.',
    ...waitNotice(LOOK_ID(9), 'Review the release notes', { kind: 'heldMessage' }, '"Review the release notes" has a message from another conversation for you to review.'),
  },
  {
    name: 'wait-notice-replay', features: ['wait-notices'],
    expect: 'While no VS Code window had the focus, two conversations of another window started to wait; then this window got the focus back. '
      + 'At the bottom right, two notifications from Agent Plus, one above the other, each with its own '
      + 'Open and Dismiss button. One reads: "Rotate the '
      + 'signing keys" is waiting for you to approve Edit. The other reads: "Choose the import config" has a question for you. No '
      + 'notification naming both. ' + NOTICE_SOURCE,
    unchanged: 'The editor and the side bar are as before.',
    ...replayNotice({ sessionId: LOOK_ID(3), title: 'Rotate the signing keys', waitingFor: { kind: 'permission', tool: 'Edit' } },
      { sessionId: LOOK_ID(4), title: 'Choose the import config', waitingFor: { kind: 'question' } },
      ['"Rotate the signing keys" is waiting for you to approve Edit.', '"Choose the import config" has a question for you.']),
  },
  {
    name: 'renamed-unread', features: ['rename-without-marks', 'long-title-envelope', 'unread-envelope'],
    expect: 'Before the screenshot, the test changed the name of the conversation with an unread reply using its '
      + 'row\'s rename box in Claude Code\'s own session list. The test entered an envelope, then a very long '
      + 'name, then an envelope and a crown. Now the side bar is narrow and shows Agent Plus\'s session list, the '
      + 'demo conversation is in front, and the Supervisor panel is open at the bottom. In Agent Plus\'s list, the '
      + 'renamed conversation\'s row shows "Where the retry delay..." cut short with an ellipsis, then exactly '
      + 'one envelope icon, whole and not inside the title, and then the time; no crown. In the Supervisor panel its '
      + 'row shows the new name without the marks, in full where the panel is wide enough (a longer name wraps there rather '
      + 'than being cut short), followed by one envelope. Its tab\'s title ends in one '
      + 'envelope and has no crown.',
    unchanged: 'The other conversations\' rows are as before.',
    act: async (d) => {
      const list = await sessionList(d);
      const id = d.threads[0].id;
      const name = `\u2709\uFE0F ${LONG} \u2709\uFE0F ${CROWN}`;
      const held = await renameInList(d, list, id, name);
      await d.exec('claude-vscode.editor.open', d.sid);
      await d.sleep(1200);
      const agents = await agentList(d);
      await d.sideTo(300);
      await d.exec('workbench.view.extension.claudeCodePlusSteward');
      const frame = await d.frameWhere(() => /Managed by/.test(document.body ? document.body.innerText : ''), 30000);
      if (frame) await d.until(() => frame.evaluate(() => !!document.querySelector('.env')), 20000, 1000);
      if (!frame || !await d.until(() => frame.evaluate((t) => [...document.querySelectorAll('.name')].some((e) => e.textContent.startsWith(t)), LONG), 20000, 500)) {
        throw new Error('the Supervisor panel does not show the new name');
      }
      await agentRowWhere(d, agents, LONG, (s) => s.unread === 1 && !s.crowns, 20000, 'does not show one envelope and no crown');
      await d.away();
      const stored = storedTitle(d, id), labels = await tabLabels(d);
      if (MARK_RE.test(held)) throw new Error(`the rename box held a mark: "${held}"`);
      if (stored !== LONG) throw new Error(`the transcript stored "${stored}"`);
      const tab = labels.find((l) => l.startsWith('Where the retry')) || '';
      if (!/ (?:\u{1F4E9}|\u2709\uFE0E)$/u.test(tab) || /\u{1F451}/u.test(tab) || (tab.match(/\u{1F4E9}|\u2709/gu) || []).length !== 1) {
        throw new Error(`the tab reads "${tab}" (tabs: ${labels.join(' | ')})`);
      }
      return d.body();
    },
    undo: async (d) => {
      d.model.release();
      await d.exec('workbench.action.closePanel').catch(() => {});
      await d.exec('claude-vscode.editor.open', d.threads[0].id);
      await d.widen();
      await d.sleep(2000);
    },
  },
  /* After renamed-unread: this step reads the conversation, and the steps from need-you-count to renamed-unread need the
     reply live-unread left unread. */
  {
    name: 'live-quiet-unread', features: ['quiet-replies', 'unread-envelope', 'need-you-notices'],
    expect: 'The conversation renamed in the step before ("Where the retry delay..."), read first, then answered a message with a '
      + 'quiet reply ([[quiet]]) while its tab was in the background behind notes.txt again. That leaves nothing to read: the '
      + 'tab\'s title has no envelope and its logo no dot, and in Agent Plus\'s session list its row has no envelope icon or dot, '
      + 'and no notification shows at the bottom right.',
    unchanged: 'The tab bar has the same tabs as before.',
    act: async (d) => {
      const frame = await live(d);
      const list = await agentList(d);
      const id = d.threads[0].id;
      await d.exec('claude-vscode.editor.open', id);
      if (!await d.until(() => !seenUnread(d, id), SEEN_MS, 300)) throw new Error('Agent Plus still saw the earlier reply unread 60 s after the tab came to the front');
      await d.exec('notifications.clearAll');
      d.model.hold();
      const turns = d.model.turns();
      await send(d, frame, fakeModel.ECHO_REQUEST('[[quiet]]'));
      if (!await d.until(() => d.model.turns() > turns, 30000, 300)) throw new Error('the message did not reach the model in 30 s');
      if (!await d.until(() => seenWorking(d, id), SEEN_MS, 300)) throw new Error('Agent Plus did not see the turn running in 60 s');
      await notesInFront(d);
      await d.sleep(800);
      d.model.release();
      await d.away();
      if (!await d.until(() => attentionHas(d, id, (x) => x.activity === 'stopped'), SEEN_MS, 300)) throw new Error('Agent Plus did not see the turn end in 60 s');
      await d.sleep(6000);
      await agentRowWhere(d, list, titleNow(d, d.threads[0]), (s) => s.unread === 0 && s.dot === 'none', 20000, 'shows an envelope or a dot');
      return d.body();
    },
  },
  {
    name: 'live-background', features: ['dot-background', 'unread-envelope'],
    expect: 'A turn that put a command in the background ("sleep 40") ended while the conversation\'s tab was '
      + 'behind notes.txt: the tab\'s logo carries a green ring, not a filled dot, and its title ends in a white '
      + 'envelope, so both show at once. In Agent Plus\'s session list in the side bar, the same green ring '
      + 'appears on its row\'s logo. An envelope icon sits between the title and the time. Agent Plus does not '
      + 'count it in the status bar or show a notice for it while its work still runs.',
    unchanged: 'The tab bar has the same tabs as before; notes.txt is in front.',
    act: async (d) => {
      const frame = await live(d);
      const list = await agentList(d);
      await d.exec('claude-vscode.editor.open', d.threads[0].id);
      await d.sleep(600);
      d.model.hold();
      const turns = d.model.turns();
      await send(d, frame, 'Please start the long job in the background.');
      if (!await d.until(() => d.model.turns() > turns, 30000, 300)) throw new Error('the message did not reach the model in 30 s');
      await notesInFront(d);
      await d.sleep(800);
      d.model.release();
      // The command runs for 40 s; the turn that started it ends a few seconds after the release.
      await d.sleep(8000);
      await d.away();
      const tab = (await tabLabels(d)).find((l) => l.startsWith('Where the retry')) || '';
      if (!/ \u{1F4E9}$/u.test(tab)) throw new Error(`the tab reads "${tab}", not ending in an envelope`);
      await agentRowWhere(d, list, titleNow(d, d.threads[0]), (s) => s.dot === 'greenRing' && s.unread === 1, 20000, 'does not show a green ring and one envelope');
      return d.body();
    },
    undo: async (d) => {
      d.model.release();
      await d.exec('claude-vscode.editor.open', d.threads[0].id);
      // The command's end starts one more turn, which is answered at once; it is let finish before the next step.
      await d.sleep(40000);
    },
  },
  {
    name: 'live-permission', features: ['dot-waiting', 'timestamps'],
    expect: 'Claude Code asks for permission to run "npm test": the question and its Yes and No choices are in '
      + 'the panel. The tab\'s logo carries a filled red dot at its top right, and the tab has no blue dot. In '
      + 'Agent Plus\'s session list in the side bar, the conversation\'s logo has a filled red dot too. The tool '
      + 'row of that call has its time on a line of its own above "Bash" and its description, which stays on one line.',
    unchanged: 'The earlier messages are as before, but higher' + (NEW_LOOK ? ' (the new look does not dim them)' : ' and dimmed')
      + ': the conversation has scrolled to show the question. Claude Code keeps a message of yours pinned at the top of the '
      + 'conversation while the rows that answer it scroll up behind it, so some of those rows may be hidden under it. The '
      + 'tab\'s title has no envelope now that the tab is in front.',
    act: async (d) => {
      const frame = await live(d);
      const list = await agentList(d);
      await askPermission(d, frame);
      await agentRowWhere(d, list, titleNow(d, d.threads[0]), (s) => s.dot === 'red', 20000, 'has no red dot');
      await d.away();
      return d.body();
    },
  },
  {
    name: 'live-tool-clock', features: ['tool-clock', 'focus-view'],
    expect: 'Yes was picked, the command ran and failed quickly, and the turn is still running, waiting on the model. With Focus '
      + 'view on, the working line above the message box says the last tool, Bash, finished a number of seconds ago, with the '
      + 'time it finished.',
    unchanged: 'The tab bar and side bar are as before; the permission question is gone.',
    act: async (d) => {
      const frame = await live(d);
      await askPermission(d, frame);
      d.model.hold();
      await permissionButton(frame, 'Yes').click({ timeout: 5000 });
      await d.until(async () => !(await permissionAsked(frame)), 15000, 300);
      await focusIn(d, frame, true);
      await d.sleep(6000);
      await d.away();
      return d.editor();
    },
    undo: async (d) => {
      d.model.release();
      if (d.liveFrame) { await d.until(() => lastReplyHas(d.liveFrame, PLAIN), 30000, 500); await focusIn(d, d.liveFrame, false); }
      await d.sleep(1000);
    },
  },
  {
    name: 'live-helper', features: ['view-filter', 'agent-map'],
    expect: 'The conversation started a helper (a sub-agent) in the background, which has finished: an Agent row "Look through the '
      + 'notes" ' + (NEW_LOOK ? 'with "Finished" on the same line and its start and end time under it, and at the right an "Open '
        + 'transcript" link or, from Claude Code 2.1.339, an icon next to "Finished" that opens the transcript (the new look '
        + 'shows no box with the helper\'s prompt)' : 'with the helper\'s prompt in a '
        + 'box and "Finished" under it') + ', then the replies that followed. Claude Code writes a '
      + 'background helper\'s messages to a separate transcript and shows none of them in the conversation, so no row '
      + 'here carries the tag with the helper\'s task. A filter control reading "All . 1", which counts the helper, has appeared in '
      + 'the footer.',
    unchanged: 'Earlier messages are as before; Focus view is off.',
    act: async (d) => {
      const frame = await live(d);
      const before = d.model.seen.length;
      d.model.holdHelper();
      await send(d, frame, 'Please ask a helper in the background.');
      const helping = await d.until(() => d.model.seen.slice(before).some((x) => x.helping), 40000, 300);
      d.model.releaseHelper();
      if (!helping) throw new Error('the helper did not start within 40 s');
      await d.until(() => frame.evaluate(() => !!document.querySelector('[data-ccp-view]')), 40000, 500);
      await d.sleep(4000);
      await toBottom(frame);
      await d.sleep(800);
      await d.away();
      return d.editor();
    },
    undo: async (d) => { d.model.releaseHelper(); },
  },
  {
    name: 'view-filter-menu', features: ['view-filter'],
    expect: 'The footer\'s filter control has been clicked and its menu is open: All, Main (the main thread), and one entry for '
      + 'the helper named by its task. The menu is readable and wholly inside the panel.',
    unchanged: 'The conversation is as before.',
    act: async (d) => {
      const frame = await live(d);
      const btn = frame.locator('[data-ccp-view]').first();
      if (!await btn.count()) throw new Error('there is no filter control in the footer');
      await btn.click();
      await d.until(() => frame.evaluate(() => { const m = document.getElementById('ccp-view-menu'); return !!m && m.style.display !== 'none' && !!m.offsetParent; }), 4000, 200);
      await d.sleep(500);
      return d.editor();
    },
  },
  {
    name: 'view-filter-helper', features: ['view-filter'],
    expect: 'The footer filter shows the start of the selected helper\'s task as its name. None of the helper\'s messages appear in '
      + 'this conversation, so a note near the top says "No messages loaded for this agent." and explains why. The '
      + 'main thread\'s messages are hidden.',
    unchanged: 'The tab bar, side bar and message box are as before.',
    act: async (d) => {
      const frame = await live(d);
      const menuOpen = () => frame.evaluate(() => { const m = document.getElementById('ccp-view-menu'); return !!m && m.style.display !== 'none' && !!m.offsetParent; });
      const item = frame.locator('#ccp-view-menu').getByText('Look through the notes', { exact: false }).last();
      let picked = false;
      for (let attempt = 0; attempt < 2 && !picked; attempt++) {
        if (!await menuOpen()) await frame.locator('[data-ccp-view]').first().click();
        await d.until(menuOpen, 4000, 200);
        if (!await item.count()) throw new Error('the filter menu has no entry for the helper');
        picked = await item.click({ timeout: 5000 }).then(() => true, () => false);
      }
      if (!picked) throw new Error('the helper\'s entry in the filter menu could not be clicked');
      await d.sleep(1500);
      await d.away();
      return d.editor();
    },
    undo: async (d) => {
      const frame = await live(d);
      await frame.locator('[data-ccp-view]').first().click().catch(() => {});
      await frame.locator('#ccp-view-menu').getByText('All', { exact: true }).first().click({ timeout: 5000 }).catch(() => {});
      await d.sleep(800);
    },
  },
  {
    name: 'off-view-filter', features: ['view-filter'], ...off('claudeCodePlus.show.footerViewFilter'),
    expect: 'The filter control is gone from the footer; the other footer buttons stay, without overlapping.',
    unchanged: 'The tab bar and the side bar are as before, and so is the conversation: back on All after the helper\'s view, '
      + 'previous shows it at its end again, with the same last messages as view-filter-menu.full.jpg in this folder, ending '
      + 'with the replies after "Please ask a helper in the background."',
    area: async (d) => { const frame = await live(d); await toBottom(frame); await d.sleep(600); return d.editor(); },
  },
  {
    name: 'view-filter-helper-focus', features: ['view-filter', 'focus-view'],
    expect: 'Focus view is on, and the footer filter is named after the start of the helper\'s task. Nothing of the main '
      + 'thread is drawn in the conversation, not even a folded row such as "Ran an agent" or "1 tool call"; there is only '
      + 'the note near the top that no messages are loaded for this agent.',
    unchanged: 'The tab bar, side bar and message box are as before, and the filter control is back in the footer.',
    act: async (d) => {
      const frame = await live(d);
      await focusIn(d, frame, true);
      const menuOpen = () => frame.evaluate(() => { const m = document.getElementById('ccp-view-menu'); return !!m && m.style.display !== 'none' && !!m.offsetParent; });
      const item = frame.locator('#ccp-view-menu').getByText('Look through the notes', { exact: false }).last();
      let picked = false;
      for (let attempt = 0; attempt < 3 && !picked; attempt++) {
        if (!await menuOpen()) await frame.locator('[data-ccp-view]').first().click();
        await d.until(menuOpen, 4000, 200);
        if (!await item.count()) throw new Error('the filter menu has no entry for the helper');
        picked = await item.click({ timeout: 5000 }).then(() => true, () => false);
      }
      if (!picked) throw new Error('the helper\'s entry in the filter menu could not be clicked');
      await d.sleep(1500);
      await d.away();
      return d.editor();
    },
    undo: async (d) => {
      const frame = await live(d);
      await frame.locator('[data-ccp-view]').first().click().catch(() => {});
      await frame.locator('#ccp-view-menu').getByText('All', { exact: true }).first().click({ timeout: 5000 }).catch(() => {});
      await d.sleep(800);
      await focusIn(d, frame, false);
      await d.sleep(800);
    },
  },
  {
    name: 'live-images', features: ['reply-images'],
    expect: 'A reply that was asked to show the picture at a local path: it draws that chart at a moderate size, and below it '
      + 'the image at a web address is not drawn but shown as a link or as text with its address.',
    unchanged: 'Earlier messages are as before; the filter control is back in the footer.',
    act: async (d) => {
      const frame = await live(d);
      const pic = path.join(d.profile.folder, 'artifacts', 'chart.png');
      fs.mkdirSync(path.dirname(pic), { recursive: true });
      const src = (() => { for (const f of walk(path.join(d.profile.home, '.claude', 'scratch'))) if (/\.png$/.test(f)) return f; return null; })();
      if (!src) throw new Error('the demo pack has no image to show');
      fs.copyFileSync(src, pic);
      await send(d, frame, `Please show me the picture at ${pic}`);
      await d.until(() => frame.evaluate(() => [...document.querySelectorAll('img')].some((i) => /^data:image\//.test(i.src) && i.naturalWidth > 0)), 40000, 500);
      await d.sleep(1500);
      await toBottom(frame);
      await d.sleep(800);
      await d.away();
      return d.editor();
    },
  },
  /* A `claude -p` worker under a detached shell, and a command in the background beside it: the agents button and the
     map it opens while both run, and once both have ended. The worker is a stand-in that writes a session record of the
     CLI's shape; it is found through /proc, so these show it on Linux only. */
  {
    name: 'live-work-running', only: ['linux'], features: ['agent-map', 'dot-background'],
    expect: 'A close-up of the footer under the message box. The conversation started a claude -p worker and then a command in '
      + 'the background ("sleep 40"); its turn has ended and both still run. The agents button reads "1 task . 1 worker" and the '
      + (NEW_LOOK ? 'small mark at its start is three green dots in a row, the new look\'s mark for running work - not a grey dot.'
        : 'small dot at its start is filled green, not grey.')
      + ' The button is whole and does not overlap the buttons beside it.',
    unchanged: 'The conversation is as before, with two more short exchanges at its end.',
    act: async (d) => {
      const frame = await live(d);
      const bin = path.join(d.profile.home, 'fake-bin');
      fs.mkdirSync(bin, { recursive: true });
      fs.writeFileSync(path.join(bin, 'claude'), fakeModel.WORKER_SCRIPT('c0ffee00-1111-4222-8333-444444444444', 150), { mode: 0o755 });
      d.workStarted = Date.now();
      d.workFrom = d.model.seen.length;
      await runAsked(d, frame, `Please ${fakeModel.ASK_FOR_WORKER}.`, 'fake-bin');
      await runAsked(d, frame, `Please ${fakeModel.ASK_TO_BACKGROUND}.`, fakeModel.BG_RUN);
      const shown = await d.until(async () => { const b = await agentsButton(frame); return b && b.dot === 'running' && /\b1 worker\b/.test(b.label) && /\b1 task\b/.test(b.label) && b; }, 40000, 500);
      if (!shown) throw new Error(`the agents button did not count the worker and the command within 40 s: ${JSON.stringify(await agentsButton(frame))}`);
      await toBottom(frame);
      await d.away();
      await d.sleep(800);
      return around(d, frame, 'button[data-agents-dot]');
    },
  },
  {
    name: 'live-work-map', only: ['linux'], features: ['agent-map', 'dot-background', 'map-stop'],
    expect: 'The agent map, opened from that button. At the top THIS CONVERSATION and the conversation\'s own card (its title, '
      + 'with the tokens in context), which starts with a green ring. After it BACKGROUND TASKS 1, the '
      + (NEW_LOOK ? 'command\'s card ("Start the long job", "shell" under it) with a mark of three green dots in a row, the new '
        + 'look\'s mark for a running task, '
        : 'command\'s card ("Start the long job", "shell" and how long it has run under it) with a filled dot in the same green '
          + 'as the ring, ')
      + 'and a section headed "claude -p SESSIONS" with a '
      + 'count badge 1: a card with a green dot, release-notes-worker, and its process id, start and running time, with a small '
      + 'outlined Stop button right below the card. No card lists a detached command or the shell that started the worker.',
    unchanged: 'The conversation behind the map is as before.',
    act: async (d) => {
      const frame = await live(d);
      await frame.locator('button[data-agents-dot]').first().click({ timeout: 5000 });
      if (!await d.until(() => frame.evaluate(() => !!document.querySelector('[data-ccp-map-section="workers"]')), 10000, 500)) throw new Error('the map lists no worker');
      await d.sleep(1200);
      await d.away();
      return d.editor();
    },
    undo: async (d) => { await d.page.keyboard.press('Escape'); await d.sleep(400); },
  },
  {
    name: 'live-work-ended', only: ['linux'], features: ['agent-map', 'reply-figures'],
    expect: 'The same close-up of the footer once the worker and the command have both ended and the conversation has '
      + 'answered the notices that they ended. The agents button counts neither: it reads '
      + (NEW_LOOK ? '"Agents" (while no agent works, the new look names them without a count; the button stays because the '
        + 'helper of an earlier step is still listed in the map, finished)' : '"0 agents" (the helper of an earlier step has finished)')
      + ', and its dot is grey, not green.',
    unchanged: 'The conversation is as before, with the answers to those notices at its end. The first line of the answer to '
      + 'Claude Code\'s notice that the background command completed says that turn took a few seconds, not the time since '
      + 'the message before it.',
    act: async (d) => {
      const frame = await live(d);
      const due = (d.workStarted || Date.now()) + 150000 - Date.now();
      const over = await d.until(async () => { const b = await agentsButton(frame); return (!b || (b.dot !== 'running' && !/\b(task|worker)s?\b/.test(b.label))) && { b }; },
        Math.max(due, 45000) + 90000, 1000);
      if (!over) throw new Error(`the agents button still counted work: ${JSON.stringify(await agentsButton(frame))}`);
      /* The worker's shell is found gone on a later scan, and the notice of that starts one more turn. */
      const from = d.workFrom || 0;
      const told = await d.until(() => { const i = d.model.seen.slice(from).findIndex((x) => /left running detached is no longer running/.test(x.ask || '')); return i < 0 ? 0 : from + i + 1; }, 60000, 1000);
      if (!told) throw new Error('the conversation was not told that the worker\'s shell has stopped within 60 s');
      // The fake model answers the notice itself with text, which ends that turn.
      await d.sleep(8000);
      if (!await agentsButton(frame)) throw new Error('the agents button is gone, so there is no grey dot to show');
      await toBottom(frame);
      await d.away();
      await d.sleep(800);
      return around(d, frame, 'button[data-agents-dot]');
    },
  },
  {
    name: 'live-work-ended-map', only: ['linux'], features: ['agent-map'],
    expect: 'The agent map once both have ended: no claude -p SESSIONS and no BACKGROUND TASKS section; the conversation\'s own '
      + 'card starts with a grey dot, not a green one, and under SUBAGENTS the finished helper of an earlier step is still listed '
      + (NEW_LOOK ? 'with "Finished" on its second line and a green dot: the new look marks a finished agent in its colour for '
        + 'success.' : 'with a grey dot.'),
    unchanged: 'The conversation behind the map is as before.',
    act: async (d) => {
      const frame = await live(d);
      await frame.locator('button[data-agents-dot]').first().click({ timeout: 5000 });
      await d.sleep(1500);
      await d.away();
      return d.editor();
    },
    undo: async (d) => { await d.page.keyboard.press('Escape'); await d.sleep(400); },
  },
  /* A `claude --bg` session the conversation started, through the stand-in of lib/fake-model.js (BG_SESSION_SCRIPT): the
     agents button and the map while it runs, once it has finished and the conversation has answered the notice of its
     end, and once the setting that lists such sessions is turned off. */
  {
    name: 'live-bg-running', features: ['background-sessions', 'agent-map'],
    expect: 'A close-up of the footer under the message box. The conversation started a session with claude --bg and its turn '
      + 'has ended; the session still runs. The agents button reads '
      + (NEW_LOOK ? '"1 agent . 1 bg" (the new look also counts the finished helper of an earlier step, which the map still '
        + 'lists) and the small mark at its start is three green dots in a row, the new look\'s mark for running work - '
        + 'not a grey dot.' : '"1 bg" and the small dot at its start is filled and green, not grey.'),
    unchanged: 'The conversation is as before, with one more short exchange at its end.',
    act: async (d) => {
      const frame = await live(d);
      const bin = path.join(d.profile.home, 'fake-bg');
      fs.mkdirSync(bin, { recursive: true });
      fs.writeFileSync(path.join(bin, 'claude'), fakeModel.BG_SESSION_SCRIPT(120), { mode: 0o755 });
      d.bgStarted = Date.now();
      d.bgFrom = d.model.seen.length;
      await runAsked(d, frame, `Please ${fakeModel.ASK_FOR_BG_SESSION}.`, '--bg');
      const shown = await d.until(async () => { const b = await agentsButton(frame); return b && b.dot === 'running' && /\b1 bg\b/.test(b.label) && b; }, 40000, 500);
      if (!shown) throw new Error(`the agents button did not count the session within 40 s: ${JSON.stringify(await agentsButton(frame))}`);
      await toBottom(frame);
      await d.away();
      await d.sleep(800);
      return around(d, frame, 'button[data-agents-dot]');
    },
  },
  {
    name: 'live-bg-map', features: ['background-sessions', 'agent-map', 'map-stop'],
    expect: 'Clicking that button opens the agent map. A section headed "claude --bg SESSIONS" ("claude --bg" in a code font) '
      + 'with a count badge 1 holds one card: a green dot, nightly-report, and under it "running", for how long and its '
      + 'eight-digit job id; right below the card a small outlined button reading "Stop". The conversation\'s own card, first '
      + 'under THIS CONVERSATION, starts with a green ring, not a filled dot. Nothing in the map overlaps.',
    unchanged: 'The conversation behind the map is as before.',
    act: async (d) => {
      const frame = await live(d);
      await frame.locator('button[data-agents-dot]').first().click({ timeout: 5000 });
      if (!await d.until(() => frame.evaluate(() => !!document.querySelector('[data-ccp-map-section="background"]')), 10000, 500)) throw new Error('the map lists no background session');
      await d.sleep(1200);
      await d.away();
      return d.editor();
    },
    undo: async (d) => { await d.page.keyboard.press('Escape'); await d.sleep(400); },
  },
  {
    name: 'live-bg-ended', features: ['background-sessions', 'detached-end-notices'],
    expect: 'The conversation once the claude --bg session has finished. Claude Code Plus has told it so through its inbox, '
      + 'and Claude Code draws no row for that: the conversation ends with the fake model\'s reply to the notice. No message '
      + 'of yours comes before that reply, and the reply\'s first line says the turn took a few seconds, not the minutes since '
      + 'you last typed. In the footer the agents button reads '
      + (NEW_LOOK ? '"Agents . 1 bg done" (while no agent works, the new look names the agents without a count)' : '"1 bg done"')
      + ' and its dot is grey, not green; the tab\'s logo has no green ring.',
    unchanged: 'The conversation is as before, with that reply at its end.',
    act: async (d) => {
      const frame = await live(d);
      const due = (d.bgStarted || Date.now()) + 120000 - Date.now();
      const over = await d.until(async () => { const b = await agentsButton(frame); return b && b.dot !== 'running' && /\b1 bg done\b/.test(b.label) && b; }, Math.max(due, 0) + 90000, 1000);
      if (!over) throw new Error(`the agents button did not say 1 bg done: ${JSON.stringify(await agentsButton(frame))}`);
      const from = d.bgFrom || 0;
      if (!await d.until(() => d.model.seen.slice(from).some((x) => /news of a `claude --bg` session/.test(x.ask || '')), 60000, 1000)) throw new Error('the conversation was not told the session ended within 60 s');
      await d.sleep(6000);
      await toBottom(frame);
      await d.away();
      await d.sleep(800);
      return d.editor();
    },
  },
  {
    name: 'live-bg-ended-map', features: ['background-sessions', 'agent-map'],
    expect: 'The agent map once the session has finished, its card clicked open: under claude --bg SESSIONS 1, nightly-report '
      + 'with a grey dot and "done" on its second line, and under the card its result in a box ("The nightly report is written: '
      + '2 failed tests, both in the export job.") and buttons for claude attach and claude logs with its id. The conversation\'s '
      + 'own card starts with a grey dot.',
    unchanged: 'The conversation behind the map is as before.',
    act: async (d) => {
      const frame = await live(d);
      await frame.locator('button[data-agents-dot]').first().click({ timeout: 5000 });
      const row = frame.locator('details > summary').filter({ hasText: 'nightly-report' }).first();
      if (await d.until(() => row.isVisible().catch(() => false), 10000, 500)) await row.click();
      await d.sleep(1200);
      /* Off the card first: the new look draws the card's hover label over the section heading above it. */
      await rest(d, frame);
      await d.away();
      return d.editor();
    },
    undo: async (d) => { await d.page.keyboard.press('Escape'); await d.sleep(400); },
  },
  {
    name: 'off-background-sessions', features: ['background-sessions'],
    expect: 'A close-up of the footer with the setting that lists claude --bg sessions turned off: the agents '
      + 'button no longer counts the session. '
      + (NEW_LOOK ? 'The button now reads "Agents" with a grey dot in place of "Agents . 1 bg done": while no agent works the new '
        + 'look names the agents without a count. It stays in the footer because the agent map still lists the finished helper '
        + 'an earlier step ran. '
        : 'The button now reads "0 agents" with a grey dot in place of "1 bg done". It stays in the footer because the agent map '
        + 'still lists the finished helper an earlier step ran. ')
      + 'The footer\'s other buttons are in place and nothing overlaps.',
    unchanged: 'The conversation is as before.',
    act: async (d) => {
      const frame = await live(d);
      /* The close-up is taken where the button is now, since turning the setting off removes it. */
      const was = await frame.locator('button[data-agents-dot]').first().boundingBox().catch(() => null);
      await setting(d, 'claudeCodePlus.show.backgroundSessions', false);
      await d.until(async () => { const b = await agentsButton(frame); return !b || !/\bbg\b/.test(b.label); }, 15000, 500);
      await toBottom(frame);
      await d.away();
      await d.sleep(800);
      const ed = await d.editor();
      if (!was || !ed) return around(d, frame, '[data-ccp-info]');
      const x = Math.max(ed.x, was.x - 240), y = Math.max(ed.y, was.y - 40);
      return { x, y, width: Math.min(ed.x + ed.width, was.x + was.width + 240) - x, height: Math.min(ed.y + ed.height, was.y + was.height + 40) - y };
    },
    undo: async (d) => { await d.page.keyboard.press('Escape'); await setting(d, 'claudeCodePlus.show.backgroundSessions', undefined); await d.sleep(1500); },
  },
  /* Another claude --bg session in the same conversation, its card with Stop below it, and the card once Stop has been
     clicked. */
  {
    name: 'live-bg-stop', only: ['linux', 'darwin'], features: ['map-stop', 'background-sessions', 'agent-map'],
    expect: 'The agent map once the conversation has started another claude --bg session. Under "claude --bg SESSIONS" with a '
      + 'count badge 2, the first card is the new nightly-report, with a filled green dot and "running" at the start of its '
      + 'second line, and right below that card, at its left edge, a small button reading "Stop": thin outline, no fill, the '
      + 'same size and font as the claude attach and claude logs buttons. The second card, the nightly-report that finished '
      + 'earlier, has a grey dot and no Stop button. Nothing overlaps.',
    unchanged: 'The conversation behind the map has one more exchange at its end.',
    act: async (d) => {
      const frame = await live(d);
      const bin = path.join(d.profile.home, 'fake-bg');
      fs.mkdirSync(bin, { recursive: true });
      fs.writeFileSync(path.join(bin, 'claude'), fakeModel.BG_SESSION_SCRIPT(1800), { mode: 0o755 });
      const jobs = () => { try { return fs.readdirSync(path.join(d.profile.home, '.claude', 'jobs')).filter((n) => /^[0-9a-f]{8}$/.test(n)); } catch (_) { return []; } };
      const had = jobs();
      await runAsked(d, frame, `Please ${fakeModel.ASK_FOR_BG_SESSION}.`, '--bg');
      const job = await d.until(() => jobs().find((j) => !had.includes(j)), 30000, 500);
      if (!job) throw new Error('the claude --bg session did not start within 30 s');
      d.stopJob = job;
      if (!await d.until(async () => { const b = await agentsButton(frame); return b && b.dot === 'running' && /\b1 bg\b/.test(b.label); }, 40000, 500)) {
        throw new Error(`the agents button did not count the session within 40 s: ${JSON.stringify(await agentsButton(frame))}`);
      }
      await frame.locator('button[data-agents-dot]').first().click({ timeout: 5000 });
      if (!await d.until(() => frame.locator(`[data-ccp-map-stop="${job}"]`).first().isVisible().catch(() => false), 10000, 500)) throw new Error('the map shows no Stop below the new session');
      await d.sleep(1200);
      await d.away();
      return d.editor();
    },
  },
  {
    name: 'live-bg-stopped', only: ['linux', 'darwin'], features: ['map-stop', 'background-sessions'],
    expect: 'The same map a few seconds after a click on that Stop button: the new nightly-report card now starts with a red '
      + 'dot, its second line starts with "stopped", and no Stop button is left in the map. The '
      + 'finished card is as before. No notification or error appears.',
    unchanged: 'The conversation behind the map is as before.',
    act: async (d) => {
      const frame = d.liveFrame || await live(d);
      const job = d.stopJob;
      if (!job) throw new Error('no claude --bg session was started for this step (it follows live-bg-stop)');
      const button = frame.locator(`[data-ccp-map-act="stop"][data-ccp-map-stop="${job}"]`).first();
      if (!await button.isVisible().catch(() => false)) {
        await frame.locator('button[data-agents-dot]').first().click({ timeout: 5000 });
        if (!await d.until(() => button.isVisible().catch(() => false), 10000, 500)) throw new Error('the map shows no Stop below the session');
      }
      const cli = claudeCli(d), real = cli + '.real', standIn = path.join(d.profile.home, 'fake-bg', 'claude');
      const stops = path.join(d.profile.home, 'fake-bg', 'stops.log');
      const asked = () => { try { return fs.readFileSync(stops, 'utf8').includes(`stop ${job}\n`); } catch (_) { return false; } };
      /* The binary is in the cache this run shares with later ones: a run stopped while the script stood in for it left
         the binary beside the script, and it is put back first rather than renamed over. */
      if (fs.existsSync(real)) fs.renameSync(real, cli);
      fs.renameSync(cli, real);
      try {
        fs.writeFileSync(cli, `#!/bin/sh\nif [ "$1" = stop ]; then exec ${JSON.stringify(process.execPath)} ${JSON.stringify(standIn)} "$@"; fi\nexec ${JSON.stringify(real)} "$@"\n`, { mode: 0o755 });
        d.stopFrom = d.model.seen.length;
        await button.click({ timeout: 5000 });
        if (!await d.until(asked, 40000, 300)) throw new Error(`Claude Code's binary was not asked to stop ${job} within 40 s`);
      } finally { fs.renameSync(real, cli); }
      const shown = await d.until(async () => (await frame.locator(`[data-ccp-map-stop="${job}"]`).count()) === 0
        && frame.evaluate(() => [...document.querySelectorAll('[data-ccp-map-section="background"] .ccp-map-meta')].some((m) => /^stopped\b/.test(m.textContent))), 20000, 500);
      if (!shown) throw new Error('the map did not show the session as stopped within 20 s');
      await d.sleep(1200);
      await d.away();
      return d.editor();
    },
    undo: async (d) => {
      await d.page.keyboard.press('Escape');
      await d.until(() => d.model.seen.slice(d.stopFrom || 0).some((x) => /news of a `claude --bg` session/.test(x.ask || '')), 90000, 1000);
      await d.until(() => liveOf(d, d.threads[0].id).some((r) => r.status === 'idle'), 30000, 500);
      await d.sleep(1500);
    },
  },

  /* This extension's commands. */
  {
    name: 'command-status', features: ['show-status'],
    expect: 'After Claude Code Plus: Show Status, a notification at the bottom right says Claude Code\'s panel and host are both '
      + 'patched and names the token mode. It is readable and not cut off.',
    unchanged: 'The editor and side bar are as before.',
    act: async (d) => { await showStatus(d); await d.sleep(1500); return d.body(); },
  },
  {
    name: 'agent-plus-status', features: ['agent-plus-status'],
    expect: 'After Agent Plus: Show Status, the Output panel at the bottom shows Agent Plus\'s lines: its version and protocol, '
      + '"Extensions using it" naming xnervwang.claude-code-plus, and a line beginning "Source claude-code: Claude Code, from '
      + 'xnervwang.claude-code-plus, plans in" followed by a folder.',
    unchanged: 'The editor and the side bar are as before.',
    act: async (d) => {
      /* The notice from the previous step's Show Status would otherwise cover the panel. */
      await d.exec('notifications.clearAll');
      const lines = await d.call('return await vscode.commands.executeCommand("agentPlus.showStatus");');
      if (!Array.isArray(lines) || !lines.some((l) => /^Source claude-code: Claude Code, from xnervwang\.claude-code-plus, plans in /.test(l))) {
        throw new Error(`Agent Plus's status names no Claude Code source: ${JSON.stringify(lines)}`);
      }
      /* The panel's default height holds fewer lines than the status, and the Output view keeps its last line in view. */
      d.panelHeight = ((await d.part('workbench.parts.panel')) || {}).height || 0;
      await panelTo(d, 470);
      const ends = [lines[0], lines[lines.length - 1]].map((l) => String(l).slice(0, 24));
      if (!await d.until(() => outputShows(d, ends), 10000, 300)) throw new Error(`the Output panel does not show both ${JSON.stringify(ends)}`);
      await d.sleep(800);
      return (await d.part('workbench.parts.panel')) || d.body();
    },
    undo: async (d) => {
      if (d.panelHeight) await panelTo(d, d.panelHeight);
      await d.exec('workbench.action.closePanel');
      await d.sleep(500);
    },
  },
  {
    name: 'command-settings', features: ['settings-command'],
    expect: 'After Claude Code Plus: Settings, VS Code\'s settings editor is open at this extension\'s settings: their names and '
      + 'descriptions are readable, and the count says how many were found.',
    unchanged: 'The side bar is as before.',
    act: async (d) => {
      await d.exec('claudeCodePlus.openSettings');
      await d.until(() => d.page.evaluate(() => { const e = document.querySelector('.settings-editor'); return !!e && !!e.offsetParent && /Claude Code Plus/.test(e.innerText); }), 15000, 500);
      await d.sleep(1500);
      return d.body();
    },
    undo: async (d) => { await d.exec('workbench.action.closeActiveEditor'); await d.sleep(600); },
  },
  {
    name: 'command-latency', features: ['open-latency'],
    expect: 'After Claude Code Plus: Show How Long Opening a Panel Took, the recorded panel-opening times are shown (in an '
      + 'editor, an output panel or a notification), readable, and when they are a table each value sits under its heading. An '
      + 'empty record is fine if it says so.',
    unchanged: 'The settings editor is closed.',
    act: async (d) => { await d.exec('claudeCodePlus.showOpenLatency'); await d.sleep(2500); return d.body(); },
    undo: async (d) => { await d.page.keyboard.press('Escape'); await d.exec('workbench.action.closePanel').catch(() => {}); await d.sleep(600); },
  },
  {
    name: 'command-plugin-install', features: ['work-plan-plugin'],
    expect: 'After Claude Code Plus: Install the Work Plan Plugin for Claude Code: no error notification. When the plugin is '
      + 'registered already, as here, the window may look as before, and only the log says so.',
    unchanged: 'The editor and side bar are as before.',
    act: async (d) => { await d.exec('claudeCodePlus.installWorkPlanPlugin'); await d.sleep(2500); return d.body(); },
  },
  {
    name: 'command-plugin-stop', features: ['work-plan-plugin'],
    expect: 'After Claude Code Plus: Stop Loading the Work Plan Plugin, VS Code asks first, in a dialog: whether to stop Claude '
      + 'Code loading the work plan plugin, with "Stop loading it" and Cancel. Readable and wholly inside the window.',
    unchanged: 'Behind the dialog, the window is as before.',
    act: async (d) => {
      await d.call(`vscode.commands.executeCommand('claudeCodePlus.disableWorkPlanPlugin'); return true;`);
      if (!await d.until(() => dialog(d), 10000, 300)) throw new Error('no confirmation appeared');
      await d.sleep(500);
      return d.body();
    },
    undo: (d) => answerDialog(d, 'Cancel'),
  },

  /* Agent Plus's token mode, set to each mode other than All and back, without a reload. */
  {
    name: 'token-mode-essential-status', features: ['token-mode', 'show-status'],
    expect: 'The token mode is now Essential features. A notification at the bottom right, from Claude Code Plus: Show Status, '
      + 'ends with "Token mode: Essential features (agentPlus.tokenMode); in Claude Code: work plan on, time-zone note on, '
      + 'conversation brief off, notices when a detached command stops off | Managed Claude Code updates: Off". It is readable '
      + 'and not cut off. In the whole-window picture, Agent Plus\'s token mode entry at the right of the status bar says '
      + 'Essential.',
    unchanged: 'The editor and side bar are as before.',
    act: async (d) => { await modeTo(d, 'essential'); await showStatus(d); await d.sleep(1500); return d.body(); },
    undo: async (d) => { await d.exec('notifications.clearAll'); await d.sleep(500); },
  },
  {
    name: 'token-mode-no-effect', features: ['token-mode'],
    expect: 'After claudeCodePlus.workPlan was changed while the token mode is Essential features, one notification at the '
      + 'bottom right says "Claude Code Plus: the token mode is Essential features, so claudeCodePlus.workPlan has no effect '
      + 'until the mode is Custom." with a Switch to Custom button. Only one such notification; it is readable and not cut off. '
      + NOTICE_TIME_SAID,
    unchanged: 'The editor and side bar are as before; the Show Status notification is gone.',
    act: async (d) => { await setting(d, 'claudeCodePlus.workPlan', false); await d.sleep(2000); return d.body(); },
    undo: async (d) => { await setting(d, 'claudeCodePlus.workPlan', undefined); await d.sleep(1500); await d.exec('notifications.clearAll'); await d.sleep(500); },
  },
  {
    name: 'token-mode-interface-info', features: ['token-mode', 'session-info'],
    expect: 'The token mode is now Interface features. The information box opened from the footer\'s info button has a Token '
      + 'mode row that says Interface features, and in the whole-window picture Agent Plus\'s token mode entry at the right of '
      + 'the status bar says Interface: the two name the same mode. The rows are aligned, readable and inside the panel.',
    unchanged: 'The side bar and the tab bar\'s tabs are as before; the demo conversation is the one in front '
      + 'now.',
    act: async (d) => {
      await modeTo(d, 'interface');
      await demoAt(d, BUDGET);
      if (!await infoOpen(d.conv)) await d.conv.locator('[data-ccp-info]').first().click();
      if (!await d.until(() => d.conv.evaluate(() => /Interface features/.test((document.getElementById('ccp-info') || {}).innerText || '')), 8000, 200)) {
        throw new Error('the information box did not name Interface features within 8 s');
      }
      await d.away();
      return d.editor();
    },
    undo: async (d) => { if (await infoOpen(d.conv)) { await d.conv.locator('[data-ccp-info]').first().click(); await d.sleep(400); } },
  },
  {
    name: 'token-mode-interface-meter', features: ['token-mode', 'context-meter'],
    expect: 'In Interface features, the mouse rests on the usage meter in the footer, and its box shows how much of the context '
      + 'is used with a breakdown by category, but no part about the work plan, which does not run in this mode. The box lies '
      + 'wholly inside the panel, readable.',
    unchanged: 'The information box is closed; the conversation is as before.',
    act: async (d) => {
      const meter = d.conv.locator('button[class*="usageButtonV2"]').first();
      if (!await meter.count()) throw new Error('there is no usage meter in the footer');
      await d.sleep(21000);
      await meter.hover();
      await d.sleep(3000);
      return d.editor();
    },
    undo: (d) => d.away(),
  },
  {
    name: 'token-mode-interface-status', features: ['token-mode', 'show-status'],
    expect: 'A notification from Claude Code Plus: Show Status ends with "Token mode: Interface features (agentPlus.tokenMode); in '
      + 'Claude Code: work plan off, time-zone note off, conversation brief off, notices when a detached command stops off | '
      + 'Managed Claude Code updates: Off". '
      + 'Readable, not cut off. Agent Plus\'s status bar entry (whole-window picture) says Interface.',
    unchanged: 'The editor and side bar are as before.',
    act: async (d) => { await showStatus(d); await d.sleep(1500); return d.body(); },
    undo: async (d) => { await d.exec('notifications.clearAll'); await d.sleep(500); },
  },
  {
    name: 'token-mode-custom-status', features: ['token-mode', 'show-status'],
    expect: 'The token mode is now Custom, and claudeCodePlus.conversationBrief was then turned off. Show Status\'s notification '
      + 'ends with "Token mode: Custom (agentPlus.tokenMode); in Claude Code: work plan on, time-zone note on, conversation brief '
      + 'off, notices when a detached command stops on | Managed Claude Code updates: Off". No notification says a setting '
      + 'has no effect. Agent Plus\'s status '
      + 'bar entry (whole-window picture) says Custom.',
    unchanged: 'The editor is as before, except that the context usage popup now also lists the work plan. The side bar\'s '
      + 'work plan view shows the conversation\'s plan again.',
    act: async (d) => {
      await modeTo(d, 'custom');
      await setting(d, 'claudeCodePlus.conversationBrief', false);
      await d.sleep(2000);
      await showStatus(d);
      await d.sleep(1500);
      return d.body();
    },
    undo: async (d) => { await d.exec('notifications.clearAll'); await d.sleep(500); },
  },
  {
    name: 'token-mode-settings', features: ['token-mode', 'settings-command'],
    expect: 'VS Code\'s settings editor shows exactly four Claude Code Plus settings: Work Plan, Tell Claude Your Time Zone, '
      + 'Conversation Brief (its box unticked) and Detached End Notices. Each description is readable and ends saying it is used '
      + 'only while the token mode, shown as a link to Agent Plus\'s setting rather than as raw text with # signs, is Custom.',
    unchanged: 'The side bar is as before where it shows. The step may maximize the settings editor to show the last description '
      + 'whole; it then covers the whole window, side bar included, and nothing is compared.',
    act: async (d) => {
      const keys = ['workPlan', 'tellClaudeYourTimeZone', 'conversationBrief', 'detachedEndNotices'].map((k) => `claudeCodePlus.${k}`);
      await d.exec('workbench.action.openSettings', `@id:${keys.join(',')}`);
      await d.until(() => d.page.evaluate(() => document.querySelectorAll('.settings-editor .setting-item-contents').length >= 4), 15000, 500);
      /* VS Code can open the settings editor in a box over the window, too short to show the last description whole. */
      d.settingsMaximized = await d.page.evaluate(() => !!document.querySelector('.modal-editor-part .settings-editor'));
      if (d.settingsMaximized) await d.exec('workbench.action.toggleModalEditorMaximized');
      await d.sleep(1500);
      return d.body();
    },
    undo: async (d) => {
      if (d.settingsMaximized) await d.exec('workbench.action.toggleModalEditorMaximized').catch(() => {});
      d.settingsMaximized = false;
      await d.exec('workbench.action.closeActiveEditor');
      await setting(d, 'claudeCodePlus.conversationBrief', undefined);
      await modeTo(d, 'all');
    },
  },
  {
    name: 'token-mode-all-again', features: ['token-mode', 'session-info', 'show-status'],
    expect: 'Back in All features: Show Status\'s notification ends with "Token mode: All features (agentPlus.tokenMode); in Claude '
      + 'Code: work plan on, time-zone note on, conversation brief on, notices when a detached command stops on | Managed Claude '
      + 'Code updates: Off". The information '
      + 'box in the conversation has a Token mode row saying All features, and Agent Plus\'s status bar entry (whole-window '
      + 'picture) says All. No notification says a setting has no effect.',
    unchanged: 'The settings editor is closed; the side bar is as before.',
    act: async (d) => {
      await demoAt(d, BUDGET);
      if (!await infoOpen(d.conv)) await d.conv.locator('[data-ccp-info]').first().click();
      await d.until(() => d.conv.evaluate(() => /All features/.test((document.getElementById('ccp-info') || {}).innerText || '')), 8000, 200);
      /* At the bottom right, Show Status's notification, opened out, would lie over the information box. */
      await setting(d, 'workbench.notifications.position', 'top-right');
      await d.sleep(500);
      await showStatus(d);
      await d.sleep(1500);
      await d.away();
      return d.body();
    },
    undo: async (d) => {
      await d.exec('notifications.clearAll');
      await setting(d, 'workbench.notifications.position', undefined);
      await d.sleep(500);
      if (await infoOpen(d.conv)) { await d.conv.locator('[data-ccp-info]').first().click(); await d.sleep(400); }
    },
  },

  {
    name: 'conversation-again', features: ['timestamps', 'reply-figures', 'self-check'],
    expect: 'The demo conversation at the same place as in the first step\'s picture (conversation.jpg), minutes later, with '
      + 'tool rows shown. Everything that step\'s expect lists is there: a time on every row, start->end on each tool '
      + 'row on a line of its own above the tool\'s name, and the figures on the first row of each reply. Steps in '
      + 'between renamed the conversation, opened other tabs and gave it replies from the fake model, so these may '
      + 'differ from the first picture: the title in the tab and in the header ("CSV export and budgets"), the other '
      + 'tabs beside it, the message box\'s placeholder, the chips of the footer and of the plan bar, the usage meter '
      + 'and the notification that covers part of the footer in the first picture. Any other difference, apart from '
      + 'the times on tool rows, is a finding.',
    unchanged: 'The tab bar has the same tabs as before; the side bar now shows Agent Plus\'s work plan.',
    act: async (d) => { await d.exec('workbench.view.extension.agentPlus'); await d.sleep(1200); await demoAt(d, CSV); return d.editor(); },
  },

  /* A light theme. */
  {
    name: 'light-conversation', features: ['light-theme', 'timestamps', 'reply-figures', 'navigation', 'footer-buttons', 'user-messages'],
    expect: 'The whole window in a light theme, with the demo conversation and its tool rows. All text is dark on a light '
      + 'background and readable, including this extension\'s own parts: the times and figures on the rows, the bar beside '
      + 'your messages and the blue fill over them, plainly blue on the light background, the column of buttons on the right edge and the footer\'s buttons. Nothing is light text on a light '
      + 'background, and no dark box or strip is left over from the dark theme.',
    unchanged: 'The same conversation, scrolled to the same place as the first picture of it.',
    act: async (d) => {
      await theme(d, 'Default Light Modern');
      await d.sleep(2500);
      await d.exec('workbench.view.extension.agentPlus');
      await d.sleep(1200);
      await demoAt(d, CSV);
      return d.body();
    },
  },
  {
    name: 'light-navigation', features: ['light-theme', 'navigation'],
    expect: 'The list of your messages in the light theme, one row highlighted under the mouse: readable, with a visible border '
      + 'or shadow against the conversation behind it.',
    unchanged: 'Still the light theme; the conversation is scrolled to your message about a budget for a category.',
    act: async (d) => {
      await demoAt(d, BUDGET);
      await openToc(d);
      await d.away();
      await hoverRow(d, 2);
      return d.editor();
    },
    undo: (d) => closeToc(d),
  },
  {
    name: 'light-info', features: ['light-theme', 'session-info'],
    expect: 'The information box in the light theme: readable labels and values, the box set apart from the conversation behind '
      + 'it.',
    unchanged: 'The conversation behind the box is as before; the list of messages is closed.',
    act: async (d) => {
      await demoAt(d, BUDGET);
      if (!await infoOpen(d.conv)) await d.conv.locator('[data-ccp-info]').first().click();
      if (!await d.until(() => infoOpen(d.conv), 5000, 200)) throw new Error('the information box did not open');
      await d.away();
      return d.editor();
    },
    undo: async (d) => { if (await infoOpen(d.conv)) { await d.conv.locator('[data-ccp-info]').first().click(); await d.sleep(400); } },
  },
  {
    name: 'light-context-meter', features: ['light-theme', 'context-meter'],
    expect: 'The usage meter\'s box in the light theme: readable text, percentages between 0 and 100, the box inside the panel.',
    unchanged: 'The information box is closed; the conversation is as before.',
    act: async (d) => {
      await demoAt(d, BUDGET);
      const meter = d.conv.locator('button[class*="usageButtonV2"]').first();
      if (!await meter.count()) throw new Error('there is no usage meter in the footer');
      await meter.hover();
      await d.sleep(3000);
      return d.editor();
    },
    undo: (d) => d.away(),
  },
  {
    name: 'light-agent-map', features: ['light-theme', 'agent-map'],
    expect: 'The agent map in the light theme: its headings (THIS CONVERSATION, ' + (LINUX ? 'DETACHED COMMANDS, ' : '') + 'SCHEDULED PROMPTS), '
      + 'their count badges and the thin lines above them, and its cards readable against the light background; the map set '
      + 'apart from the conversation behind it, which is dimmed a little but stays light grey and readable, not near black; the ' + (LINUX ? 'green ring' : 'grey dot')
      + ' at the start of the conversation\'s own card visible.',
    unchanged: 'The meter\'s box is gone; the conversation is as before.',
    act: async (d) => {
      await demoAt(d, BUDGET);
      const button = d.conv.locator('button, [role="button"]').filter({ hasText: /\bdetached\b|\btimer\b/ }).first();
      if (!await d.until(() => button.isVisible().catch(() => false), 30000, 500)) throw new Error('the footer\'s button for background work counted nothing');
      await button.click({ timeout: 5000 });
      await d.sleep(1500);
      await d.away();
      return d.editor();
    },
    undo: async (d) => { await d.page.keyboard.press('Escape'); await d.sleep(400); },
  },
  {
    name: 'light-session-list', features: ['light-theme', 'agent-plus-session-list'],
    expect: 'Agent Plus\'s session list in the light theme: dark text on a light background, the section bands a '
      + 'little darker than the rows. The titles and times are readable against the light background, including '
      + 'the blue title. The Claude Code logos, any dots on them and the stripes at the start of the rows are '
      + 'easy to see. The pin, crown and envelope are also readable on rows that have them. Nothing retains the '
      + 'dark theme\'s colours.',
    unchanged: 'The editor is as before; the map is closed.',
    act: async (d) => { await agentList(d); await d.away(); return d.sidebar(); },
  },
  {
    name: 'light-envelope', features: ['light-envelope', 'light-theme', 'unread-envelope', 'need-you-notices'],
    expect: 'In the light theme, a reply landed while the conversation "Where the retry delay..." was behind notes.txt: its tab\'s '
      + 'title ends in an envelope drawn as a dark outline on the light tab, not a white or faint shape. In Agent Plus\'s session '
      + 'list in the side bar, its row shows an envelope icon after the title, before the time, drawn dark like the text. No '
      + 'colour emoji envelope anywhere. No notification at the bottom right: Agent Plus shows none for a conversation this window '
      + 'shows.',
    unchanged: 'Agent Plus\'s session list is as before, apart from the envelope and what this step\'s own switching changes: the '
      + 'step opened "Where the retry delay..." and sent it a message before putting notes.txt in front, so THIS CONVERSATION '
      + 'now describes it, its row\'s time reads now, and no row is highlighted.',
    act: async (d) => {
      const frame = await live(d);
      const list = await agentList(d);
      await d.exec('claude-vscode.editor.open', d.threads[0].id);
      await d.sleep(600);
      // A permission question left open by an earlier step holds back any new message.
      if (await permissionAsked(frame)) { await permissionButton(frame, 'No').click({ timeout: 5000 }).catch(() => {}); await d.sleep(2000); }
      if (!await d.front()) throw new Error('the window did not get the focus, which Agent Plus needs before it shows a notice');
      await d.exec('notifications.clearAll');
      d.model.hold();
      const turns = d.model.turns();
      await send(d, frame, 'And in the production config?');
      if (!await d.until(() => d.model.turns() > turns, 30000, 300)) throw new Error('the message did not reach the model in 30 s');
      if (!await d.until(() => seenWorking(d, d.threads[0].id), SEEN_MS, 300)) throw new Error('Agent Plus did not see the turn running in 60 s');
      await notesInFront(d);
      await d.sleep(800);
      d.model.release();
      await d.sleep(5000);
      await d.away();
      const tab = (await tabLabels(d)).find((l) => l.startsWith('Where the retry')) || '';
      if (!tab.endsWith(' \u2709\uFE0E')) throw new Error(`the tab reads "${tab}", not ending in the envelope's text form`);
      /* The envelope in the Supervisor panel is checked against the theme in ui.js, which has another conversation in
         front. */
      await agentRowWhere(d, list, titleNow(d, d.threads[0]), (s) => s.unread === 1, 20000, 'has no envelope');
      if (!await d.until(() => seenUnread(d, d.threads[0].id), SEEN_MS, 300)) throw new Error('Agent Plus did not see the reply unread in 60 s');
      if (await d.until(async () => ((await needToasts(d)) || []).some((x) => / finished\.$/.test(x) && x.includes('Where the retry delay')), 9000, 300)) {
        throw new Error('Agent Plus showed a notice for a conversation this window shows');
      }
      return d.body();
    },
    undo: async (d) => { d.model.release(); await d.exec('claude-vscode.editor.open', d.threads[0].id); await d.exec('notifications.clearAll'); await d.sleep(2000); },
  },
  {
    name: 'light-wait-notice-tool', features: ['wait-notices', 'light-theme'],
    expect: 'In the light theme, at the bottom right, one notification from Agent Plus with Open and Dismiss. '
      + 'It reads: "Deploy the staging stack" is waiting for you to approve Bash. ' + NOTICE_SOURCE,
    unchanged: 'The editor and the side bar are as before.',
    ...waitNotice(LOOK_ID(11), 'Deploy the staging stack', { kind: 'permission', tool: 'Bash' }, '"Deploy the staging stack" is waiting for you to approve Bash.'),
  },
  {
    name: 'light-wait-notice-question', features: ['wait-notices', 'light-theme'],
    expect: 'In the light theme, at the bottom right, one notification from Agent Plus with Open and Dismiss. '
      + 'It reads: "Pick the region for the new cluster" has a question for you. ' + NOTICE_SOURCE,
    unchanged: 'The editor and the side bar are as before.',
    ...waitNotice(LOOK_ID(12), 'Pick the region for the new cluster', { kind: 'question' }, '"Pick the region for the new cluster" has a question for you.'),
  },
  {
    name: 'light-wait-notice-replay', features: ['wait-notices', 'light-theme'],
    expect: 'In the light theme, after the window got the focus back: at the bottom right, two notifications from Agent Plus, one '
      + 'above the other, each with its own Open and Dismiss. '
      + 'One reads: "Rotate the signing keys" is waiting for you to approve Edit. The other reads: '
      + '"Choose the import config" has a question for you. No notification naming both. ' + NOTICE_SOURCE,
    unchanged: 'The editor and the side bar are as before.',
    ...replayNotice({ sessionId: LOOK_ID(13), title: 'Rotate the signing keys', waitingFor: { kind: 'permission', tool: 'Edit' } },
      { sessionId: LOOK_ID(14), title: 'Choose the import config', waitingFor: { kind: 'question' } },
      ['"Rotate the signing keys" is waiting for you to approve Edit.', '"Choose the import config" has a question for you.']),
  },
  {
    name: 'light-conversation-links', features: ['light-theme', 'conversation-links'],
    expect: 'The light theme. In the demo conversation, the reply to "Name the conversation ... titled Add a dry-run flag to the cleanup '
      + 'script." names that conversation twice, on its own and inside corner brackets, and both are drawn like any other link Claude '
      + 'Code draws in a reply, readable against the light background. Later messages, such as the answer to row 3.1.1, may follow it.',
    unchanged: 'Still the light theme.',
    act: async (d) => { await toMentions(d, d.threads[2], false); await d.away(); return d.editor(); },
  },
  {
    name: 'light-work-plan', features: ['light-theme', 'work-plan-view'],
    expect: 'Agent Plus\'s work plan view in the light theme: the state marks and titles readable against the light background.',
    unchanged: 'The editor is as before.',
    /* The demo conversation in front, the one with a plan; the previous step left another conversation there. */
    act: async (d) => { await demoAt(d, ''); await d.exec('workbench.view.extension.agentPlus'); await d.sleep(1500); await d.away(); return d.sidebar(); },
    undo: async (d) => { await theme(d, 'Default Dark Modern'); await d.sleep(2000); },
  },
  {
    name: 'high-contrast-conversation', features: ['user-messages', 'timestamps'],
    expect: 'The demo conversation in the dark High Contrast theme. Your messages keep the bar down their left edge, plainly '
      + 'visible, and have no fill of their own: their box is the theme\'s, outlined as the theme draws it. All text, the times '
      + 'and figures on the rows included, is readable against the black background.',
    unchanged: 'The tab bar has the same tabs as before.',
    act: async (d) => {
      await theme(d, 'Default High Contrast');
      await d.sleep(2500);
      await demoAt(d, CSV);
      return d.body();
    },
    undo: async (d) => { await theme(d, 'Default Dark Modern'); await d.sleep(2000); },
  },

  /* The agent map, one state at a time, in the conversation "Why does the nightly export skip archived rows?" (the
     second fake one) in a tab: alone, with a command in the background, a claude -p worker, claude --bg sessions, a
     command left running detached and two scheduled prompts, each added to what the previous step left; a helper in a
     third conversation on its own; then everything at once, in both themes and in the secondary side bar. Nothing
     started here ends within a quarter of an hour, so no picture has to wait for something to end; the last step stops
     it all. */
  {
    name: 'map-alone', features: ['agent-map'],
    expect: 'The agent map, opened with /tasks, of a conversation that has no background work. Under the dialog\'s title '
      + '"Agent map" a small bold heading in capitals, THIS CONVERSATION, and under it the conversation\'s own card: a grey '
      + 'dot, its title, and under it the model and the tokens in context. Nothing else: no "0 agents" line above '
      + 'or below the card, no empty heading, no divider.',
    unchanged: 'The window is in the dark theme again; the conversation behind the map is the one named above.',
    act: async (d) => {
      await theme(d, 'Default Dark Modern');
      await d.sleep(2000);
      const frame = await thread(d, mapThread(d));
      await openMap(d, frame);
      return d.editor();
    },
    undo: closeMap,
  },
  {
    name: 'map-task', features: ['agent-map'],
    expect: 'The same map once the conversation has put a command in the background. Under the conversation\'s card a thin '
      + 'line across the dialog, then the heading BACKGROUND TASKS with a small count badge "1", and under it one card'
      + (NEW_LOOK ? ', which the new look draws without a box: a mark of three green dots in a row (its mark for a running task), '
        + '"Start the nightly build" on one line with how long it has run and an arrow at the right end of that line, and "shell" '
        + 'on a second.' : ' in the same form as the conversation\'s: a filled green dot, "Start the nightly build" on one line, '
        + '"shell" and how long it has run on a second.')
      + ' No text says "click a task for details"; there is no SUBAGENTS heading.',
    unchanged: 'The conversation behind the map has one more exchange at its end.',
    act: async (d) => {
      const frame = await thread(d, mapThread(d));
      await runAsked(d, frame, `Please ${fakeModel.ASK_TO_BACKGROUND_LONG}.`, fakeModel.BG_LONG_RUN);
      await openMap(d, frame, 'Start the nightly build');
      return d.editor();
    },
    undo: closeMap,
  },
  {
    name: 'map-worker', only: ['linux'], features: ['agent-map', 'map-stop'],
    expect: 'With a claude -p worker also started, the map has another thin line after BACKGROUND TASKS and '
      + 'a heading reading "claude -p SESSIONS", with "claude -p" in lower case in a code font, and a count '
      + 'badge "1". Its card: a green dot, release-notes-worker on one line, and on a second its process id, when it started '
      + 'and how long it has run; right below the card, at its left edge, a small outlined button reading "Stop". No card shows '
      + 'the shell that started the worker.',
    unchanged: 'Behind the map, the conversation ends with one more exchange than in the step before.',
    act: async (d) => {
      const frame = await thread(d, mapThread(d));
      const bin = path.join(d.profile.home, 'fake-bin');
      fs.mkdirSync(bin, { recursive: true });
      fs.writeFileSync(path.join(bin, 'claude'), fakeModel.WORKER_SCRIPT(MAP_WORKER, 1800), { mode: 0o755 });
      await runAsked(d, frame, `Please ${fakeModel.ASK_FOR_WORKER}.`, 'fake-bin');
      await openMap(d, frame, fakeModel.WORKER_NAME);
      return d.editor();
    },
    undo: closeMap,
  },
  {
    name: 'map-bg', features: ['agent-map', 'background-sessions', 'map-stop'],
    expect: 'After the conversation has started two claude --bg sessions, the first already finished, the map has a section '
      + 'headed "claude --bg SESSIONS" ("claude --bg" in a code font), count badge "2", with two nightly-report cards: the '
      + 'running one with a filled green dot and "running", how long and an eight-digit job id on its second line, and a small '
      + 'outlined Stop button right below it; the finished one with a grey dot and "done", when it finished, what it cost ("$0.42") and '
      + 'its job id, and no Stop button. Each card has a small arrow at the end of its title line, pointing right.',
    unchanged: 'The conversation behind the map has three more replies than before. One follows each of your two messages '
      + 'asking for a claude --bg session. The other reply answers the notice Claude Code Plus sends to the conversation when the '
      + 'first claude --bg session finishes. That reply may appear between the other two replies or after both, with no message '
      + 'of yours immediately before it.',
    act: async (d) => {
      const frame = await thread(d, mapThread(d));
      const from = d.model.seen.length;
      const bin = path.join(d.profile.home, 'fake-bg');
      fs.mkdirSync(bin, { recursive: true });
      const script = path.join(bin, 'claude');
      const jobs = () => { try { return fs.readdirSync(path.join(d.profile.home, '.claude', 'jobs')); } catch (_) { return []; } };
      const done = (id) => { try { return JSON.parse(fs.readFileSync(path.join(d.profile.home, '.claude', 'jobs', id, 'state.json'), 'utf8')).state === 'done'; } catch (_) { return false; } };
      fs.writeFileSync(script, fakeModel.BG_SESSION_SCRIPT(3), { mode: 0o755 });
      const had = jobs();
      await runAsked(d, frame, `Please ${fakeModel.ASK_FOR_BG_SESSION}.`, '--bg');
      const first = await d.until(() => jobs().find((j) => !had.includes(j) && done(j)), 30000, 500);
      if (!first) throw new Error('the first claude --bg session did not finish within 30 s');
      fs.writeFileSync(script, fakeModel.BG_SESSION_SCRIPT(1800), { mode: 0o755 });
      await runAsked(d, frame, `Please ${fakeModel.ASK_FOR_BG_SESSION}.`, '--bg');
      /* Claude Code Plus tells the conversation of the first session's end on a timer of its own, and the conversation
         answers. The step waits for both, so that the steps after find the conversation in its final state. */
      if (!await d.until(() => d.model.seen.slice(from).some((x) => /news of a `claude --bg` session/.test(x.ask || '')), 120000, 1000)) {
        throw new Error('the conversation was not told the first claude --bg session ended within 120 s');
      }
      if (!await d.until(() => liveOf(d, mapThread(d).id).some((r) => r.status === 'idle'), 30000, 500)) throw new Error('the conversation did not go idle after it answered the notice');
      await openMap(d, frame, `${fakeModel.BG_SESSION_NAME}[\\s\\S]*${fakeModel.BG_SESSION_NAME}`);
      return d.editor();
    },
    undo: closeMap,
  },
  {
    name: 'map-detached', only: ['linux'], features: ['agent-map'],
    expect: 'The same map once a command has been left running detached in the conversation\'s name: a section headed '
      + 'DETACHED COMMANDS, count badge "1", comes right after BACKGROUND TASKS. Its card has a green dot, a title made of '
      + 'the program and the argument that identifies what it runs ("perl -e ... cache-relay:demo") rather than the whole '
      + 'command line, and a second line with its process id, start time and running time.',
    unchanged: 'The conversation behind the map is as before.',
    act: async (d) => {
      const frame = await thread(d, mapThread(d));
      const sock = path.join(d.profile.folder, '.relay', 'cache.sock');
      detachFor(d, mapThread(d).id, ['perl', '-e', 'sleep 1800', '2014', sock, 'cache-relay:demo']);
      await openMap(d, frame, 'cache-relay:demo');
      return d.editor();
    },
    undo: closeMap,
  },
  {
    name: 'map-scheduled', features: ['agent-map'],
    expect: 'The same map once the conversation has two scheduled prompts: a section headed SCHEDULED PROMPTS, count badge '
      + '"2", after DETACHED COMMANDS where there is one. Each card has an orange dot (the prompt will be delivered when it is '
      + 'due), the start of its prompt as its title, cut with an ellipsis, and a second line saying when it fires and when '
      + 'it last fired: "every 20 min . last fired 7 min ago" and "daily at H:30 . never fired", where H is an hour of the day. Behind the map, the footer\'s '
      + 'background work button still has its text, not only an icon and a dot: with this many kinds it names the first two and '
      + 'adds up the rest, as in "1 detached . 2 timers . 3 more" (with middle dots).',
    unchanged: 'The conversation behind the map is as before.',
    act: async (d) => {
      const frame = await thread(d, mapThread(d));
      addSchedules(d, mapThread(d).id);
      await openMap(d, frame, 'every 20 min');
      return d.editor();
    },
    undo: closeMap,
  },
  {
    name: 'map-subagent', features: ['agent-map'],
    expect: 'The agent map of another conversation, "Add a dry-run flag to the cleanup script", whose only background work '
      + 'is a helper (a sub-agent) still running. THIS CONVERSATION and its card, a thin line, then SUBAGENTS with a count '
      + 'badge "1" and under it one card: '
      + (NEW_LOOK ? 'a mark of three green dots in a row (the new look\'s mark for a running agent), "Look through the notes" with '
        + 'how long it has run at the right end of that line, and "Working" under it.' : 'a filled green dot, "Look through the '
        + 'notes" and how long it has run.')
      + ' The helper\'s '
      + 'card sits under its heading at the left, in line with the conversation\'s card, not to the right of it on a line.',
    unchanged: 'A different conversation is in front.',
    act: async (d) => {
      const frame = await thread(d, d.threads[2]);
      d.model.holdHelper();
      const before = d.model.seen.length;
      await send(d, frame, `Please ${fakeModel.ASK_FOR_HELPER}.`);
      if (!await d.until(() => d.model.seen.slice(before).some((x) => x.helping), 40000, 300)) throw new Error('the helper did not start within 40 s');
      await d.sleep(3000);
      await openMap(d, frame, 'Look through the notes');
      return d.editor();
    },
    undo: closeMap,
  },
  {
    name: 'map-busy', features: ['agent-map', 'background-sessions', 'map-stop'],
    expect: 'The agent map of the first conversation once it has also started a helper: everything at once. From the top: '
      + 'THIS CONVERSATION and its card; then these sections, each with a thin line above it and a count badge: SUBAGENTS 1, BACKGROUND '
      + 'TASKS 1, ' + (LINUX ? 'DETACHED COMMANDS 1, ' : '') + 'SCHEDULED PROMPTS 2, ' + (LINUX ? 'claude -p SESSIONS 1, ' : '')
      + 'claude --bg SESSIONS 2. Every card has '
      + (NEW_LOOK ? 'a mark at its start (a green ring, hollow in the middle, for this conversation\'s card; three green dots in a '
        + 'row for the running helper and the running background task, the new look\'s mark for running work; a dot for the '
        + 'others)' : 'a dot')
      + ', a title on one line and a second, dimmer line; the ' + (LINUX ? 'worker\'s card and the ' : '')
      + 'running claude --bg session\'s card each have a small outlined Stop button right below them, where they are in view. The headings are '
      + 'smaller than the card text, bold and in capitals. Nothing overlaps, nothing is cut off at the right edge. The map is '
      + 'taller than the editor and scrolls: shown from its top, its last section, heading and cards, may lie below the bottom '
      + 'edge, which the next step scrolls to.',
    unchanged: 'The first conversation is in front again.',
    act: async (d) => {
      const frame = await thread(d, mapThread(d));
      const before = d.model.seen.length;
      await send(d, frame, `Please ${fakeModel.ASK_FOR_HELPER}.`);
      if (!await d.until(() => d.model.seen.slice(before).some((x) => x.helping), 40000, 300)) throw new Error('the helper did not start within 40 s');
      await d.sleep(3000);
      await openMap(d, frame, 'Look through the notes');
      return d.editor();
    },
    undo: closeMap,
  },
  {
    name: 'map-busy-footer', features: ['agent-map'],
    expect: 'A close-up of the footer under the message box of the same conversation, with its agent map closed and its helper '
      + 'still running. The agents button has words, not just an icon, in three parts: Claude Code\'s own count first, "1 agent", then '
      + 'one kind of this extension\'s work with its count (such as "1 detached" or "2 timers"), then the rest added up as "N more". The '
      + (NEW_LOOK ? 'small mark at its start is three green dots in a row, the new look\'s mark for running work.'
        : 'small dot at its start is green.')
      + ' The button is whole, its text is not cut off, and it does not overlap the buttons beside it.',
    unchanged: 'The conversation is as before.',
    act: async (d) => {
      const frame = await thread(d, mapThread(d));
      /* The button's aria-label is its label, then its hover text. */
      const shown = await d.until(async () => { const b = await agentsButton(frame); return b && /^1 agent · [^·]+ · \d+ more( ·|$)/.test(b.label) && b; }, 20000, 500);
      if (!shown) throw new Error(`the agents button did not name the helper and add up the rest within 20 s: ${JSON.stringify(await agentsButton(frame))}`);
      await d.away();
      await d.sleep(800);
      return around(d, frame, 'button[data-agents-dot]');
    },
  },
  {
    name: 'map-opened', features: ['agent-map', 'background-sessions'],
    expect: 'The same map with the finished nightly-report card clicked open and scrolled into view: under the card its result '
      + 'in a box ("The nightly report is written: 2 failed tests, both in the export job."), a folded row "Task" with the task it was '
      + 'given, and two buttons, claude attach and claude logs, each with the job id; the arrow at the end of that card\'s title line now points down. The other cards '
      + 'are as before, closed.',
    unchanged: 'The conversation behind the map is as before; the map, closed in the picture before, is open again.',
    act: async (d) => {
      const frame = await thread(d, mapThread(d));
      await openMap(d, frame, 'every 20 min');
      await openCard(d, frame, /\bdone\b/);
      return d.editor();
    },
    undo: closeMap,
  },
  {
    name: 'map-opened-prompt', features: ['agent-map'],
    expect: 'Clicked open, the first scheduled prompt\'s card shows the whole prompt in a box under it ("Check whether the '
      + 'nightly build has finished, and report the tests that failed."), and its arrow points down; the other cards in view are '
      + 'closed.',
    unchanged: 'The conversation behind the map is as before; the map, closed in the picture before, is open again.',
    act: async (d) => {
      const frame = await thread(d, mapThread(d));
      await openMap(d, frame, 'every 20 min');
      await openCard(d, frame, /every 20 min/);
      return d.editor();
    },
    undo: closeMap,
  },
  {
    name: 'map-agent-detail', features: ['agent-map'],
    expect: 'The helper\'s card in the map clicked: Claude Code\'s own dialog for that agent is open over the map, with a back '
      + `arrow, the title "Look through the notes" next to ${NEW_LOOK ? 'three green dots in a row, the new look\'s mark for running work' : 'a green dot'}, `
      + 'and what the helper is doing.',
    unchanged: 'The map is closed and opened again behind that dialog.',
    act: async (d) => {
      const frame = await thread(d, mapThread(d));
      await openMap(d, frame, 'Look through the notes');
      await frame.locator('[role="dialog"] button').filter({ hasText: 'Look through the notes' }).first().click({ timeout: 5000 });
      if (!await d.until(() => frame.evaluate(() => [...document.querySelectorAll('[role="dialog"]')].length >= 2), 5000, 200)) throw new Error('no dialog opened for the helper');
      await d.sleep(1000);
      await d.away();
      return d.editor();
    },
    undo: async (d) => { await d.page.keyboard.press('Escape'); await d.sleep(400); await closeMap(d); },
  },
  /* Text the map cuts short, in the conversation of map-subagent: a command in the background described at more length
     than its row has room for, and a second helper that makes one tool call with a long description and then hands its
     report back. */
  {
    name: 'map-long-task', features: ['agent-map'],
    expect: 'The agent map of "Add a dry-run flag to the cleanup script", the conversation of map-subagent, once it has also put a '
      + 'command in the background whose description is longer than its card. Under BACKGROUND TASKS 1 that card\'s title begins '
      + '"Wait for the log watcher" and is cut with an ellipsis at the card\'s edge. The mouse rests on the card, and a hover '
      + 'label over or under it holds the whole description, "Wait for the log watcher to write its first progress line, then '
      + 'check that it reached the state the nightly build expects", wrapped onto a few lines and wholly inside the panel. '
      + 'The helper "Look through the notes" is still under SUBAGENTS.',
    unchanged: 'The conversation behind the map has one more exchange at its end.',
    act: async (d) => {
      const frame = await thread(d, d.threads[2]);
      await runAsked(d, frame, `Please ${fakeModel.ASK_TO_BACKGROUND_WORDY}.`, fakeModel.WORDY_RUN);
      await openMap(d, frame, 'Wait for the log watcher');
      await hoverLabel(d, frame, '[role="dialog"] button:has-text("Wait for the log watcher")');
      return d.editor();
    },
    undo: async (d) => { await rest(d, await thread(d, d.threads[2])); await closeMap(d); },
  },
  {
    name: 'map-long-task-card', features: ['agent-map'],
    expect: 'That command\'s card, clicked open over the map. Its title is the whole description, "Wait for the log watcher to '
      + 'write its first progress line, then check that it reached the state the nightly build expects", wrapped onto as many '
      + 'lines as it needs with no ellipsis, and the green running mark sits beside its first line. Under the title a line says it '
      + 'is running, "shell" and how long it has run. '
      + (NEW_LOOK ? 'Then one box in a code font holding "$ sleep 600", with no label above it; no second box or "Command" label repeats the command. '
        : 'Then a small grey label "Command" and under it a box in a code font holding "sleep 600". ')
      + 'Then the Output section, saying there is no output yet, and a Stop button.',
    unchanged: 'The map is closed and opened again behind the card.',
    act: async (d) => {
      const frame = await thread(d, d.threads[2]);
      await openMap(d, frame, 'Wait for the log watcher');
      await frame.locator('[role="dialog"] button').filter({ hasText: 'Wait for the log watcher' }).first().click({ timeout: 5000 });
      if (!await d.until(() => frame.evaluate(() => !!document.querySelector('[role="dialog"] [data-ccp-task-cmd-text]')), 8000, 200)) {
        throw new Error('the command\'s card shows no command');
      }
      await d.sleep(1000);
      await rest(d, frame);
      await d.away();
      return d.editor();
    },
    undo: async (d) => {
      const frame = await thread(d, d.threads[2]);
      await frame.locator('[role="dialog"] button').filter({ hasText: /^Stop$/ }).first().click({ timeout: 5000 }).catch(() => {});
      await d.sleep(1500);
      await d.page.keyboard.press('Escape');
      await d.sleep(400);
      await closeMap(d);
    },
  },
  {
    name: 'map-agent-report', features: ['agent-map'],
    expect: '"Review the retry code", a second helper of that conversation that has finished, with its card clicked open over '
      + 'the map. Under its facts it shows the report the helper handed back: "Reviewed the retry code." and under it "The delay '
      + 'is read once at start-up from config/sync.yml, and only the scheduler keeps it." No sentence says the report was '
      + 'delivered as a message or tells you to read it there. Further down, under "Tool calls (1)", one row for the helper\'s Bash call'
      + (NEW_LOOK ? ', which the new look wraps: its whole description, "Check how the retry delay is read from config/sync.yml '
        + 'and where the scheduler keeps the value it read", on two lines, with no hover label.'
        : ', its description cut with an ellipsis. The mouse rests on that row, and a hover label holds the whole description: '
        + '"Check how the retry delay is read from config/sync.yml and where the scheduler keeps the value it read".'),
    unchanged: 'Behind the card, the footer\'s agents button no longer counts a task: the command of map-long-task was stopped from its card.',
    act: async (d) => {
      const frame = await thread(d, d.threads[2]);
      const before = d.model.seen.length;
      await send(d, frame, `Please ${fakeModel.ASK_FOR_REVIEWER}.`);
      const done = () => d.model.seen.slice(before).some((x) => x.review === 'end' || x.review === 'report');
      const reported = await d.until(async () => {
        if (await permissionAsked(frame)) await permissionButton(frame, 'Yes').click({ timeout: 5000 }).catch(() => {});
        return done();
      }, 90000, 500);
      if (!reported) throw new Error('the reviewer did not give its report within 90 s');
      await d.sleep(4000);
      await openMap(d, frame, 'Review the retry code');
      await frame.locator('[role="dialog"] button').filter({ hasText: 'Review the retry code' }).first().click({ timeout: 5000 });
      if (!await d.until(() => frame.evaluate((t) => [...document.querySelectorAll('[role="dialog"]')].some((x) => x.innerText.includes(t)),
        fakeModel.REVIEW_REPORT.split('\n').pop()), 10000, 300)) throw new Error('the reviewer\'s card does not show its report');
      await d.sleep(800);
      /* The new look wraps a tool call's line rather than cutting it, so it has no label to show. */
      if (NEW_LOOK) { await rest(d, frame); await d.away(); }
      else await hoverLabel(d, frame, `[role="dialog"] li[class*="toolCall_"]:has-text("${fakeModel.REVIEW_CALL.description.slice(0, 30)}")`);
      return d.editor();
    },
    undo: async (d) => { await rest(d, await thread(d, d.threads[2])); await d.page.keyboard.press('Escape'); await d.sleep(400); await closeMap(d); },
  },
  {
    name: 'map-busy-light', features: ['agent-map', 'light-theme'],
    expect: 'The map of the map-busy step in the light theme: the same headings, count badges, dividers and cards.',
    unchanged: 'The conversation behind the map is the same.',
    act: async (d) => {
      await theme(d, 'Default Light Modern');
      await d.sleep(2500);
      const frame = await thread(d, mapThread(d));
      await openMap(d, frame, 'Look through the notes');
      return d.editor();
    },
    undo: closeMap,
  },
  {
    name: 'map-sidebar-light', features: ['agent-map', 'light-theme', 'narrow-panel'],
    expect: 'The light theme. The same conversation is open again in the narrow secondary side bar on the right. '
      + '"Open in Sidebar" in its row menu in Agent Plus\'s session list reopened it there. The conversation has '
      + 'again started a helper and a command in the background there. Its agent map is open. The same sections '
      + 'as in map-busy-light, but SUBAGENTS 2: besides the new helper, the one started while the conversation '
      + 'was in a tab, stopped when that tab closed, '
      + (NEW_LOOK ? 'with "Stopped" on its second line and a hollow grey ring, the new look\'s mark for a stopped agent.'
        : 'with a red dot.')
      + ' In the narrow width the cards\' second lines '
      + 'may end in an ellipsis (each card\'s hover text holds the whole line); cards no wider than the side bar '
      + 'or the map scrolls sideways.',
    unchanged: 'The tab of that conversation is gone from the editor.',
    act: async (d) => {
      const t = mapThread(d), title = titleNow(d, t);
      await closeTab(d, t);
      const list = await agentList(d);
      await agentRowWhere(d, list, title, (s) => s.stripe !== 'here', 20000, 'still has the stripe of a conversation open here');
      await agentMenuPick(d, list, title, 'Open in Sidebar');
      const side = await d.frameWhere(ownPage, 60000, ownPageOf(t, true));
      if (!side) throw new Error('the conversation did not open in the side bar within 60 s');
      d.mapSide = side;
      await d.sleep(2000);
      await runAsked(d, side, `Please ${fakeModel.ASK_TO_BACKGROUND_LONG}.`, fakeModel.BG_LONG_RUN);
      const before = d.model.seen.length;
      await send(d, side, `Please ${fakeModel.ASK_FOR_HELPER}.`);
      if (!await d.until(() => d.model.seen.slice(before).some((x) => x.helping), 40000, 300)) throw new Error('the helper did not start within 40 s');
      await d.sleep(3000);
      await openMap(d, side, 'Look through the notes');
      return d.part('workbench.parts.auxiliarybar');
    },
    undo: closeMap,
  },
  {
    name: 'map-sidebar-end', features: ['agent-map', 'light-theme', 'narrow-panel'],
    expect: 'The same side bar map scrolled to its end: the last sections and their cards; '
      + 'no card cut in half at the bottom without a way to scroll to it.',
    unchanged: 'The side bar shows the same conversation; its map, closed in the picture before, is open again.',
    act: async (d) => {
      if (!d.mapSide) throw new Error('the conversation is not open in the side bar');
      await openMap(d, d.mapSide, 'Look through the notes');
      await d.mapSide.evaluate(() => {
        const dialog = [...document.querySelectorAll('[role="dialog"]')].find((x) => /Agent map/.test(x.textContent));
        for (const e of dialog.querySelectorAll('*')) if (e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY)) e.scrollTop = e.scrollHeight;
      });
      await d.sleep(800);
      return d.part('workbench.parts.auxiliarybar');
    },
    undo: closeMap,
  },
  {
    name: 'map-sidebar', features: ['agent-map', 'narrow-panel'],
    expect: 'The same side bar map in the dark theme.',
    unchanged: 'The side bar shows the same conversation.',
    act: async (d) => {
      await theme(d, 'Default Dark Modern');
      await d.sleep(2500);
      if (!d.mapSide) throw new Error('the conversation is not open in the side bar');
      await openMap(d, d.mapSide, 'Look through the notes');
      return d.part('workbench.parts.auxiliarybar');
    },
    /* The conversation is ended before its background work is stopped: a running conversation is told each time a piece
       of that work stops, and answers with a turn. */
    undo: async (d) => {
      await closeMap(d);
      d.model.releaseHelper();
      const side = d.mapSide, t = mapThread(d);
      d.mapSide = null;
      try {
        await endSideChat(d, side, () => !liveOf(d, t.id).length, () => `"${titleNow(d, t)}" still runs`);
      } finally {
        stopMapWork(d, [mapThread(d).id, d.threads[2].id]);
        removeSchedules(d);
        await d.sleep(1000);
      }
    },
  },

  /* The shared session list's own pictures. */
  ...(() => {
    /*
     * Conversations these steps write into the demo folder for themselves, with the same records lib/fake-home.js
     * writes: one turn, its AI title, its last prompt and its cost-state record. Their reply is days old, from before
     * Agent Plus began its record of the folder, so the list counts it as read. Each role has a session id of its own,
     * derived from the run's root folder: a conversation once closed in this window keeps the grey stripe of a
     * recently closed one, so a role that must show no stripe is never opened. Every step removes what it wrote.
     */
    const idOf = (role) => {
      const h = require('crypto').createHash('sha1').update(`ui-look list:${ROOT}:${role}`).digest('hex');
      return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
    };
    const made = (role, title, answer, days) => ({ role, id: idOf(role), title, days, turns: [[`${title}.`, answer]] });
    const C = {
      run: made('run', 'Draft the release notes for 2.4', 'Drafted them in docs/release-2.4.md.', 3),
      perm: made('perm', 'Run the migration tests on staging', 'They passed on staging this morning.', 3),
      ask: made('ask', 'Pick the cache size for the importer', 'The importer caches 500 rows by default.', 4),
      unread: made('unread', 'Summarise the failed nightly jobs', 'Two jobs failed, both in the export step.', 4),
      idle: made('idle', 'Rename the columns of the audit table', 'Renamed them in db/audit.sql.', 5),
      term: made('term', 'Tidy the logging in the payment client', 'The client now logs one line per request.', 5),
      tab: made('tab', 'Write the changelog for the hotfix', 'The changelog has one entry for the fix.', 3),
      window: made('window', 'Profile the slow report query', 'The query spends most of its time sorting.', 3),
      closedA: made('closed-a', 'Sort the import log by date', 'The log is sorted by its date column now.', 6),
      closedB: made('closed-b', 'Count the failed logins per day', 'Most days have under ten failed logins.', 6),
      groupA: made('group-a', 'Plan the 2.5 release branch', 'The branch is cut from main on Monday.', 2),
      groupB: made('group-b', 'List the open release blockers', 'Three blockers are open, all in billing.', 2),
      archived: made('archived', 'Remove the old feature flags', 'Removed the four flags nobody reads.', 6),
      invoiceA: made('invoice-a', 'Check the invoice totals against the ledger', 'The totals match for every month.', 3),
      invoiceB: made('invoice-b', 'Send the overdue invoice reminders', 'Sent eleven reminders.', 4),
      figures: made('figures', 'Estimate the cost of the nightly build', 'About forty minutes of runner time a night.', 3),
    };
    const GROUP = 'Release prep';
    const SCREEN = 'payments';
    const OTHER_WINDOW_NAME = 'billing-service';

    /* Writes the transcripts of `list` beside the fake conversations', with their version and branch. */
    function addConvos(d, list) {
      const like = transcriptFile(d, d.threads[0].id);
      const first = JSON.parse(fs.readFileSync(like, 'utf8').split('\n')[0]);
      const base = { isSidechain: false, userType: first.userType, entrypoint: first.entrypoint, cwd: d.profile.folder, version: first.version,
        gitBranch: first.gitBranch };
      for (const t of list) {
        const at = Date.now() - t.days * 86400000;
        const [ask, answer] = t.turns[0];
        const u = `${t.id.slice(0, 24)}000000000001`, a = `${t.id.slice(0, 24)}000000000002`;
        const records = [
          { parentUuid: null, ...base, sessionId: t.id, type: 'user', message: { role: 'user', content: ask }, uuid: u,
            timestamp: new Date(at - 40000).toISOString(), permissionMode: 'default', promptSource: 'user', origin: { kind: 'human' } },
          { parentUuid: u, ...base, sessionId: t.id, type: 'assistant', uuid: a, timestamp: new Date(at).toISOString(), requestId: `req_look_${t.id.slice(-8)}`,
            message: { id: `msg_look_${t.id.slice(-8)}`, type: 'message', role: 'assistant', model: require('./lib/fake-home').MODEL,
              content: [{ type: 'text', text: answer }], stop_reason: 'end_turn', stop_sequence: null,
              usage: { input_tokens: 1200, cache_creation_input_tokens: 0, cache_read_input_tokens: 18000, output_tokens: 120, service_tier: 'standard' } } },
          { type: 'ai-title', aiTitle: t.title, sessionId: t.id },
          { type: 'last-prompt', lastPrompt: ask, leafUuid: a, sessionId: t.id },
        ];
        records.push(require('./lib/fake-home').costState(t.id, records));
        const file = path.join(path.dirname(like), `${t.id}.jsonl`);
        fs.writeFileSync(file, records.map((r) => JSON.stringify(r)).join('\n') + '\n');
        fs.utimesSync(file, new Date(at), new Date(at));
      }
    }
    /* Removes them, once no Claude Code process has one of them open: a process still running would write its
       transcript again. Then waits for their rows to leave Agent Plus's list, so that the picture after the step does
       not still show them. */
    async function dropConvos(d, ts) {
      await d.until(() => ts.every((t) => !liveOf(d, t.id).length), 15000, 500);
      for (const t of ts) {
        const file = transcriptFile(d, t.id);
        if (file) fs.rmSync(file, { force: true });
      }
      const list = await agentList(d);
      const left = async () => { const out = []; for (const t of ts) if (await rowOf(list, t.title)) out.push(t.title); return out; };
      if (!await d.until(async () => !(await left()).length, 60000, 500)) d.log('undo', `Agent Plus's list still has ${JSON.stringify(await left())}`);
    }

    /* Agent Plus's list, with the question above it answered Keep It, as in the agent-plus-session-list step. */
    async function listReady(d) {
      const list = await agentList(d);
      if (await listQuestion(list)) {
        await list.locator('.sl-notice .sl-note-btn').filter({ hasText: 'Keep It' }).first().click();
        await d.until(async () => !(await listQuestion(list)), 10000, 300);
      }
      return list;
    }
    /* What the row titled `title` shows, outside Recently closed: agentRowState's dot, stripe, dimming and envelopes, and
       also the icon at its end for where else it is open and the section it is in. */
    const rowOf = (list, title) => list.evaluate((t) => {
      const r = [...document.querySelectorAll('.sl-section:not([data-key="closed"]) .sl-row')].find((x) => (x.querySelector('.sl-title') || {}).textContent === t);
      if (!r) return null;
      const away = r.querySelector('.sl-away');
      return { dot: r.dataset.dot, stripe: r.dataset.stripe, dim: r.classList.contains('sl-elsewhere'), unread: r.querySelectorAll('.sl-unread svg').length,
        away: away && !away.classList.contains('sl-hidden') ? away.dataset.away || '' : '', section: (r.closest('.sl-section') || { dataset: {} }).dataset.key || '' };
    }, title).catch(() => null);
    async function rowWhere(d, list, title, test, ms, fails) {
      const hit = await d.until(async () => { const s = await rowOf(list, title); return s && test(s) && s; }, ms, 500);
      if (!hit) throw new Error(`in Agent Plus's session list the row "${title}" ${fails} after ${ms / 1000} s: ${JSON.stringify(await rowOf(list, title))}`);
      return hit;
    }
    const listed = async (d, list, ts) => { for (const t of ts) await rowWhere(d, list, t.title, () => true, 30000, 'is not listed'); };
    /* Moves the pointer to the bottom of the list's page, so that the row it was on is not left looking hovered, then
       out of the page. */
    const pointerOff = async (d, list) => { await rest(d, list, 'bottom'); await d.away(); };
    const toDemo = async (d) => { await d.exec('claude-vscode.editor.open', d.sid); await d.sleep(1500); };

    /* Opens `t` in a tab and has it answer `text`: a conversation opened from its id and not run since can go on counting
       as open nowhere. */
    async function openHere(d, list, t, text) {
      const frame = await thread(d, t);
      const turns = d.model.turns();
      await send(d, frame, text);
      if (!await d.until(async () => d.model.turns() > turns && await lastReplyHas(frame, PLAIN), 30000, 500)) {
        throw new Error(`"${t.title}" did not answer "${text}" in 30 s`);
      }
      await rowWhere(d, list, t.title, (s) => s.stripe === 'here', 30000, 'has no stripe of a conversation open here');
      return frame;
    }
    /* Closes the Claude Code tabs of the conversations titled `titles`; a tab's title can carry this extension's marks and
       be cut short. */
    async function closeTabs(d, titles) {
      const tabs = await d.call(`return vscode.window.tabGroups.all.flatMap((g, gi) => g.tabs.map((x, ti) => ({ gi, ti, label: x.label,
        panel: !!x.input && String(x.input.viewType || '').endsWith('claudeVSCodePanel') })));`, []);
      const clean = (l) => String(l || '').replace(new RegExp(MARK_RE.source, 'gu'), '').replace(/[\uFE0E\uFE0F]/g, '').trim().replace(/\u2026$/, '');
      const hit = tabs.filter((x) => x.panel && titles.some((t) => clean(x.label).length >= 12 && t.startsWith(clean(x.label))));
      if (hit.length) {
        await d.call('await vscode.window.tabGroups.close(arg.map(([g, t]) => vscode.window.tabGroups.all[g].tabs[t])); return true;', hit.map((x) => [x.gi, x.ti]));
      }
      await d.sleep(1000);
    }
    /* The box Claude Code draws in place of the message box for the fake model's question (lib/fake-model.js CHOICE). */
    const choiceShown = (frame) => frame.evaluate((c) => {
      let b = [...document.querySelectorAll('div, span, label')].find((e) => e.offsetParent && e.textContent.trim() === c.options[0]);
      while (b && !(b.innerText.includes(c.question) && /\bSubmit\b/.test(b.innerText))) b = b.parentElement;
      return !!b;
    }, fakeModel.CHOICE).catch(() => false);
    async function answerChoice(d, frame) {
      if (!await choiceShown(frame)) return;
      await frame.getByText(fakeModel.CHOICE.options[0], { exact: true }).last().click({ timeout: 5000 });
      if (!await d.until(async () => !(await choiceShown(frame)), 2000, 300)) await frame.getByText(/Submit answers?\s*$/).last().click({ timeout: 5000 });
      await d.until(async () => !(await choiceShown(frame)), 10000, 300);
    }

    /* A terminal with conversation `t` open, as Claude Code's record of the process says, made as agent-plus-elsewhere
       makes one. It is written before the conversation's transcript, which makes the list read again as soon as it
       appears. */
    async function inTerminal(d, t) {
      const sessions = path.join(d.profile.home, '.claude', 'sessions');
      const child = require('child_process').spawn(process.execPath, ['-e', 'setTimeout(() => {}, 600000)'],
        { stdio: 'ignore', env: Object.assign({}, process.env, { STY: `4243.${SCREEN}` }) });
      let procStart;
      if (LINUX) {
        for (let i = 0; i < 40 && procStart === undefined; i++) {
          try { procStart = fs.readFileSync(`/proc/${child.pid}/stat`, 'utf8').replace(/^.*\) /s, '').split(' ')[19]; } catch (_) { await d.sleep(50); }
        }
      }
      fs.mkdirSync(sessions, { recursive: true });
      const record = path.join(sessions, `${child.pid}.json`);
      fs.writeFileSync(record, JSON.stringify({ pid: child.pid, sessionId: t.id, cwd: d.profile.folder, startedAt: Date.now() - 125000,
        procStart, entrypoint: 'cli', kind: 'interactive', status: 'idle' }));
      return { child, record };
    }
    /*
     * Another VS Code window that shows conversation `t`: the entry each window of this machine writes in the plan folder
     * of this extension (src/window-entries.js), for a live process that stands in for that window. An entry is kept
     * fresh while the step lasts, as the windows rewrite theirs.
     */
    function inWindow(d, t) {
      const child = require('child_process').spawn(process.execPath, ['-e', 'setTimeout(() => {}, 600000)'], { stdio: 'ignore' });
      const dir = path.join(d.profile.home, '.claude', 'plugins', 'data', DATA_NAME, 'windows');
      fs.mkdirSync(dir, { recursive: true });
      const record = path.join(dir, `${child.pid}.json`);
      const write = () => {
        fs.writeFileSync(record + '.tmp', JSON.stringify({ at: Date.now(), pid: child.pid, name: OTHER_WINDOW_NAME,
          folders: [path.join(path.dirname(d.profile.folder), OTHER_WINDOW_NAME)], sessions: [t.id] }) + '\n');
        fs.renameSync(record + '.tmp', record);
      };
      write();
      return { child, record, fresh: setInterval(write, 30000) };
    }
    const leave = (x) => {
      if (!x) return;
      if (x.fresh) clearInterval(x.fresh);
      try { x.child.kill(); } catch (_) { /* gone */ }
      try { fs.rmSync(x.record, { force: true }); } catch (_) { /* gone */ }
    };

    /* Whether section `key` of the list is open; null while it is not drawn. */
    const sectionOpen = (list, key) => list.evaluate((k) => {
      const s = [...document.querySelectorAll('.sl-section')].find((x) => x.dataset.key === k);
      return s ? s.classList.contains('sl-open') : null;
    }, key).catch(() => null);
    async function foldTo(d, list, key, open) {
      if ((await sectionOpen(list, key)) === open) return;
      await list.locator(`.sl-section[data-key="${key}"] > .sl-head`).first().click({ timeout: 5000 });
      if (!await d.until(async () => (await sectionOpen(list, key)) === open, 5000, 200)) throw new Error(`the section ${key} did not ${open ? 'open' : 'fold'}`);
    }
    /* Clicks `label` in the menu of group `name`'s band. */
    async function bandMenuPick(d, list, name, label) {
      const head = list.locator('.sl-section[data-kind="group"] > .sl-head').filter({ has: list.locator('.sl-head-label', { hasText: new RegExp(`^${escapeRe(name)}$`) }) }).first();
      const item = list.locator('.sl-ctx:not(.sl-ctx-sub) .sl-ctx-item').filter({ hasText: label }).first();
      for (let i = 0; i < 3; i++) {
        await head.click({ button: 'right', timeout: 5000 });
        if (await d.until(() => item.isVisible().catch(() => false), 5000, 200)) { await item.click({ timeout: 3000 }); return; }
        await d.page.keyboard.press('Escape');
        await d.sleep(1000);
      }
      throw new Error(`the band of the group "${name}" in Agent Plus's session list has no ${label} in its menu`);
    }

    /*
     * One conversation in each state the list draws, beside the others: a turn running, a permission prompt, a
     * question, a reply that landed while its tab was behind another, one open nowhere, one open in a terminal. The
     * fake model answers no other turn while it holds one, so the two that wait are asked first, then the one with the
     * reply, and the running one last, held until the undo.
     */
    const SCENE = [C.run, C.perm, C.ask, C.unread, C.idle, C.term];
    async function sceneUp(d) {
      const list = await listReady(d);
      if (!await d.front()) throw new Error('the window did not get the focus, which Agent Plus needs before it shows a notice');
      const s = d.listScene = { terminal: await inTerminal(d, C.term), frames: {} };
      addConvos(d, SCENE);
      await listed(d, list, SCENE);
      await rowWhere(d, list, C.term.title, (r) => r.stripe === 'elsewhere' && r.dim && r.away === 'terminal', 30000, 'is not shown open in a terminal');
      s.frames.perm = await thread(d, C.perm);
      await askPermission(d, s.frames.perm);
      s.frames.ask = await thread(d, C.ask);
      await send(d, s.frames.ask, `Please ${fakeModel.ASK_FOR_CHOICE}.`);
      if (!await d.until(() => choiceShown(s.frames.ask), 30000, 500)) throw new Error(`"${C.ask.title}" shows no question to answer within 30 s`);
      s.frames.unread = await thread(d, C.unread);
      d.model.hold();
      let turns = d.model.turns();
      await send(d, s.frames.unread, 'List them by job.');
      if (!await d.until(() => d.model.turns() > turns, 30000, 300)) throw new Error(`the message to "${C.unread.title}" did not reach the model in 30 s`);
      await toDemo(d);
      d.model.release();
      await rowWhere(d, list, C.unread.title, (r) => r.unread === 1 && r.dot === 'none', 30000, 'does not show an envelope without a dot');
      s.frames.run = await thread(d, C.run);
      d.model.hold();
      turns = d.model.turns();
      await send(d, s.frames.run, 'Add the migration notes too.');
      if (!await d.until(() => d.model.turns() > turns, 30000, 300)) throw new Error(`the message to "${C.run.title}" did not reach the model in 30 s`);
      await toDemo(d);
      const here = (dot) => (r) => r.dot === dot && r.stripe === 'here' && !r.dim;
      for (const [t, test, fails] of [
        [C.run, here('green'), 'has no green dot and solid stripe'],
        [C.perm, here('red'), 'has no red dot and solid stripe'],
        [C.ask, here('red'), 'has no red dot and solid stripe'],
        [C.unread, (r) => here('none')(r) && r.unread === 1, 'has no envelope and solid stripe without a dot'],
        [C.idle, (r) => r.dot === 'none' && !r.unread && r.stripe === 'none' && !r.dim, 'is not shown open nowhere'],
        [C.term, (r) => r.dot === 'none' && r.stripe === 'elsewhere' && r.dim && r.away === 'terminal', 'is not shown open in a terminal'],
      ]) await rowWhere(d, list, t.title, test, 30000, fails);
      await pointerOff(d, list);
      return list;
    }
    async function sceneDown(d) {
      const s = d.listScene;
      d.listScene = null;
      d.model.release();
      if (!s) return;
      if (s.frames.perm) {
        await d.exec('claude-vscode.editor.open', C.perm.id);
        await d.sleep(800);
        if (await permissionAsked(s.frames.perm).catch(() => false)) await permissionButton(s.frames.perm, 'No').click({ timeout: 5000 }).catch(() => {});
      }
      if (s.frames.ask) {
        await d.exec('claude-vscode.editor.open', C.ask.id);
        await d.sleep(800);
        await answerChoice(d, s.frames.ask).catch((e) => d.log('undo', `answering the question: ${e.message.split('\n')[0]}`));
      }
      const list = await agentList(d);
      for (const t of [C.run, C.perm, C.ask]) {
        await rowWhere(d, list, t.title, (r) => r.dot === 'none', 30000, 'still has a dot').catch((e) => d.log('undo', e.message));
      }
      /* Once its tab is closed, a conversation keeps the state its panel last had until this extension's shared list of
         the running ones (agents.json in its plan folder), which can be 20 s old, is read again. The tabs close once that
         list shows the three idle, or after a minute, so that the steps after do not depend on that last state. */
      const answered = Date.now(), ids = [C.run, C.perm, C.ask].map((t) => t.id);
      const agentsFile = path.join(d.profile.home, '.claude', 'plugins', 'data', DATA_NAME, 'agents.json');
      const idle = () => {
        try { const a = JSON.parse(fs.readFileSync(agentsFile, 'utf8')); return a.at > answered && !(a.records || []).some((r) => ids.includes(r.sessionId) && r.status !== 'idle'); } catch (_) { return false; }
      };
      if (!await d.until(idle, 60000, 1000)) d.log('undo', 'the list of running conversations was not read again with the three idle within 60 s');
      const busy = (id) => attentionHas(d, id, (x) => x.activity === 'working' || x.activity === 'waiting');
      if (!await d.until(() => ![C.run, C.perm, C.ask].some((t) => busy(t.id)), SEEN_MS, 500)) {
        d.log('undo', `Agent Plus still sees ${[C.run, C.perm, C.ask].filter((t) => busy(t.id)).map((t) => `"${t.title}"`).join(', ')} running or waiting`);
      }
      await closeTabs(d, SCENE.map((t) => t.title));
      leave(s.terminal);
      await dropConvos(d, SCENE);
      await toDemo(d);
    }
    const sceneSaid = (look) => 'Agent Plus\'s session list in the side bar' + look + ' Among its rows are six conversations this step wrote into '
      + 'the folder, each row starting with the Claude Code logo. "' + C.run.title + '": a turn is running, and a filled green dot sits on '
      + 'the top right corner of its logo. "' + C.perm.title + '": it waits for you to allow a Bash command, with a filled red dot on its '
      + 'logo. "' + C.ask.title + '": it waits for you to answer a question, with the same filled red dot. "' + C.unread.title + '": its '
      + 'turn ended while its tab was behind another one; no dot, and an envelope icon right after its title, before the time. "'
      + C.idle.title + '": this conversation is not open in any tab, terminal or other window; its row has no dot, no envelope and no '
      + 'stripe at the start. "' + C.term.title + '": a '
      + 'terminal has it open; its logo, title and time are greyed, about half as bright as the other rows, the '
      + 'stripe at its start is a hollow outline, and a small terminal icon (a box with a prompt sign) comes before '
      + 'its time; no dot. The first four have a solid stripe at their start: their tabs are open in this window, '
      + 'behind the demo conversation. Each dot is round, whole, the same size as the others, and touches neither the '
      + 'title nor the stripe. The rows of the demo conversation and its three short conversations may show what '
      + 'earlier steps left on them. The status bar\'s Conversations entry counts both the conversation waiting for '
      + 'you to allow a Bash command and the one waiting for you to answer a question among the conversations that '
      + 'need you.';
    /* An undo that also gives the side bar back its width, then moves the pointer off the edge it dragged. */
    const sceneDownWide = async (d) => { await sceneDown(d); await d.widen(); await d.away(); };

    return [
      {
        name: 'agent-plus-states', features: ['agent-plus-session-list', 'dot-working', 'dot-waiting', 'dot-stopped', 'unread-envelope', 'agent-plus-elsewhere'],
        expect: sceneSaid(', in the dark theme.') + ' The dot, envelope and stripe alone distinguish the four kinds of row; all times '
          + 'line up at the right edge.',
        unchanged: 'The editor has the same tabs as before plus four more Claude Code tabs; the demo conversation is in front.',
        act: async (d) => { await sceneUp(d); return d.sidebar(); },
        undo: sceneDown,
      },
      {
        name: 'agent-plus-states-light', features: ['agent-plus-session-list', 'light-theme', 'light-envelope', 'dot-working', 'dot-waiting', 'unread-envelope', 'agent-plus-elsewhere'],
        expect: sceneSaid(', in a light theme: dark text on a light background, the section bands a little darker than the rows.')
          + ' The green and red dots keep their colours and are easy to see. The envelope and terminal icon '
          + 'are dark like the text. The solid stripes are dark blue bars; the terminal row has a hollow stripe outlined in the same blue. The '
          + 'greyed row is paler than the others but still readable. Nothing else is left in the dark theme\'s colours.',
        unchanged: 'The demo conversation is in front in the editor, as before.',
        act: async (d) => { await theme(d, 'Default Light Modern'); await d.sleep(2500); await sceneUp(d); return d.sidebar(); },
        undo: async (d) => { await sceneDown(d); await theme(d, 'Default Dark Modern'); await d.sleep(2000); },
      },
      {
        name: 'agent-plus-states-narrow', features: ['agent-plus-session-list', 'narrow-panel', 'long-title-envelope', 'dot-working', 'dot-waiting', 'unread-envelope', 'agent-plus-elsewhere'],
        expect: sceneSaid(', narrowed to about 220 px, in the dark theme.') + ' In this width the titles are cut short with an '
          + 'ellipsis, and each row is still one line: the logo, the stripe as tall and as wide as in a wide side '
          + 'bar, and at the end of the row the envelope, the terminal icon and the time, none of them cut, squeezed '
          + 'or pushed past the side bar\'s right edge. The New bar and the filter chips above the rows may squeeze '
          + 'or wrap, and the figures under ACCOUNT & USAGE may wrap under their labels; all of it stays readable.',
        unchanged: 'The demo conversation is in front in the editor, as before.',
        act: async (d) => {
          await sceneUp(d);
          await d.sideTo(220);
          await d.sleep(1000);
          await d.away();
          return d.sidebar();
        },
        undo: sceneDownWide,
      },
      {
        name: 'agent-plus-elsewhere-alone', features: ['agent-plus-elsewhere'],
        expect: 'Agent Plus\'s session list in the side bar, the pointer away from it and no hover box. Exactly one row in the list shows a '
          + 'conversation open outside this window: "' + C.term.title + '", which a terminal has open. That row alone shows three things '
          + 'at once: its logo, title and time are greyed, about half as bright as '
          + 'every other row; the stripe at its start is a hollow outline, where a row open in a tab here has a filled bar; and a small '
          + 'terminal icon, a box with a prompt sign, sits before its time. "' + C.idle.title + '" is not open '
          + 'in any tab, terminal or other window; its row has no stripe at its start and is not greyed. No other row is greyed, '
          + 'has an outlined stripe or has a terminal icon.',
        unchanged: 'The rows listed before are still there.',
        act: async (d) => {
          const list = await listReady(d);
          d.listTerminal = await inTerminal(d, C.term);
          addConvos(d, [C.idle, C.term]);
          await listed(d, list, [C.idle, C.term]);
          await rowWhere(d, list, C.term.title, (r) => r.stripe === 'elsewhere' && r.dim && r.away === 'terminal', 30000, 'is not shown open in a terminal');
          await rowWhere(d, list, C.idle.title, (r) => r.stripe === 'none' && !r.dim, 30000, 'is not shown open nowhere');
          await pointerOff(d, list);
          return d.sidebar();
        },
        undo: async (d) => { leave(d.listTerminal); d.listTerminal = null; await dropConvos(d, [C.idle, C.term]); },
      },
      {
        name: 'agent-plus-hover-here', features: ['agent-plus-row-hover'],
        expect: 'The pointer rests on the row "' + C.tab.title + '" in Agent Plus\'s session list: the conversation in front in the '
          + 'editor, in a tab of this window, so its row has a solid stripe at its start and is drawn as the current one, its title in bold '
          + 'on a highlighted background. A hover box under the row reads, one line each: "Claude Code", a dot and "Ungrouped"; '
          + '"Session ID:" and the conversation\'s id; "Started" with a date and a time; "Last active" with a date and a time; and "Open in '
          + 'this window", with nothing about a sidebar, another window or a terminal. The box has a border, is readable, and lies wholly '
          + 'inside the side bar, over the rows below. While the pointer is on the row its time gives way to its buttons.',
        unchanged: 'The rows listed before are still there.',
        act: async (d) => {
          const list = await listReady(d);
          addConvos(d, [C.tab]);
          await listed(d, list, [C.tab]);
          await openHere(d, list, C.tab, 'Is the date in it right?');
          await agentHover(d, list, C.tab.title, /Open in this window/);
          return d.sidebar();
        },
        undo: async (d) => { await pointerOff(d, await agentList(d)); await closeTabs(d, [C.tab.title]); await dropConvos(d, [C.tab]); await toDemo(d); },
      },
      {
        name: 'agent-plus-hover-window', features: ['agent-plus-row-hover'],
        expect: 'The pointer rests on the row "' + C.window.title + '" in Agent Plus\'s session list, a conversation that another VS Code '
          + 'window, "' + OTHER_WINDOW_NAME + '", shows: the row is greyed and the stripe at its start is a hollow outline. A hover box '
          + 'under the row reads, one line each: "Claude Code", a dot and "Ungrouped"; "Session ID:" and the conversation\'s id; "Started" '
          + 'with a date and a time; "Last active" with a date and a time; and "Open in the VS Code window "' + OTHER_WINDOW_NAME + '"". '
          + 'The box has a border, is readable, and lies wholly inside the side bar.',
        unchanged: 'The demo conversation is in front in the editor.',
        act: async (d) => {
          const list = await listReady(d);
          d.listWindow = inWindow(d, C.window);
          addConvos(d, [C.window]);
          await listed(d, list, [C.window]);
          await rowWhere(d, list, C.window.title, (r) => r.stripe === 'elsewhere' && r.dim && r.away === 'window', 45000, 'is not shown open in another window');
          await agentHover(d, list, C.window.title, /Open in the VS Code window/);
          return d.sidebar();
        },
        undo: async (d) => { await pointerOff(d, await agentList(d)); leave(d.listWindow); d.listWindow = null; await dropConvos(d, [C.window]); },
      },
      {
        name: 'agent-plus-recently-closed', features: ['agent-plus-list-sections'],
        expect: 'The RECENTLY CLOSED section is open in Agent Plus\'s session list. Its band has a down arrow, a clock icon, the words '
          + 'RECENTLY CLOSED and a count. The first two rows below the band are "' + C.closedB.title + '" and "' + C.closedA.title
          + '", the two tabs this step opened and closed, newest first. Each of those rows ends in "closed now" or '
          + '"closed 1m" in place of how long ago it was active, and has a solid grey stripe at its start; neither is '
          + 'greyed. The same two conversations\' own rows further down, under UNGROUPED, have the grey stripe '
          + 'too. Rows of conversations that earlier steps closed may follow in the section.',
        unchanged: 'The demo conversation is in front in the editor.',
        act: async (d) => {
          const list = await listReady(d);
          const pair = [C.closedA, C.closedB];
          addConvos(d, pair);
          await listed(d, list, pair);
          for (const t of pair) { await openHere(d, list, t, 'Is it done?'); await closeTabs(d, [t.title]); }
          await toDemo(d);
          const inClosed = () => list.evaluate((ts) => {
            const got = [...document.querySelectorAll('.sl-section[data-key="closed"] .sl-row .sl-title')].map((e) => e.textContent);
            return ts.every((t) => got.includes(t));
          }, pair.map((t) => t.title)).catch(() => false);
          if (!await d.until(inClosed, 30000, 500)) throw new Error('the two conversations closed are not in Recently closed after 30 s');
          d.listClosedOpen = await sectionOpen(list, 'closed');
          await foldTo(d, list, 'closed', true);
          await pointerOff(d, list);
          return d.sidebar();
        },
        undo: async (d) => {
          const list = await agentList(d);
          if (d.listClosedOpen === false) await foldTo(d, list, 'closed', false);
          await dropConvos(d, [C.closedA, C.closedB]);
          await pointerOff(d, list);
        },
      },
      {
        name: 'agent-plus-sections', features: ['agent-plus-list-sections'],
        expect: 'Agent Plus\'s session list shows two expanded sections: a group the user made and the Archived section. The step '
          + 'selects both '
          + 'rows, groups them from their menu and names the group; the ' + GROUP.toUpperCase() + ' band shows a folder icon, a downward '
          + 'arrow and a count of 2 above "' + C.groupA.title + '" and "' + C.groupB.title + '". Below it an UNGROUPED band holds the other '
          + 'conversations. Below UNGROUPED, the ARCHIVED band shows a count of 1 and a downward arrow; "'
          + C.archived.title + '" appears only under this band. Lines above and below each band separate it from the rows. Each band has '
          + 'its label in capitals and its count at the right. Each row under a band shows the Claude Code logo and '
          + 'the row\'s time. No row is selected or outlined.',
        unchanged: 'The demo conversation is in front in the editor.',
        act: async (d) => {
          const list = await listReady(d);
          const three = [C.groupA, C.groupB, C.archived];
          addConvos(d, three);
          await listed(d, list, three);
          for (const t of [C.groupA, C.groupB]) await agentRow(list, t.title).click({ modifiers: ['ControlOrMeta'], timeout: 5000 });
          await agentMenuPick(d, list, C.groupA.title, 'New Group from 2 Conversations');
          if (!await d.until(() => list.locator('.sl-head-label.sl-editing').first().isVisible().catch(() => false), 10000, 200)) {
            throw new Error('the new group did not open its name for typing');
          }
          await d.page.keyboard.press('ControlOrMeta+A');
          await d.page.keyboard.insertText(GROUP);
          await d.page.keyboard.press('Enter');
          for (const t of [C.groupA, C.groupB]) await rowWhere(d, list, t.title, (r) => r.section.startsWith('group:'), 15000, 'is not in the group');
          await agentMenuPick(d, list, C.archived.title, 'Archive');
          await rowWhere(d, list, C.archived.title, (r) => r.section === 'archived', 15000, 'is not in Archived');
          d.listArchivedOpen = await sectionOpen(list, 'archived');
          await foldTo(d, list, 'archived', true);
          await pointerOff(d, list);
          return d.sidebar();
        },
        /* Archived is folded again while its band is still on screen, before its only row is removed with its
           transcript. */
        undo: async (d) => {
          const list = await agentList(d);
          if (d.listArchivedOpen === false) await foldTo(d, list, 'archived', false);
          await bandMenuPick(d, list, GROUP, 'Delete Group');
          await rowWhere(d, list, C.groupA.title, (r) => r.section === 'ungrouped', 15000, 'is not back in Ungrouped');
          await dropConvos(d, [C.groupA, C.groupB, C.archived]);
          await pointerOff(d, list);
        },
      },
      {
        name: 'agent-plus-search', features: ['agent-plus-list-search'],
        expect: 'Agent Plus\'s session list searched for "invoice": a search box under the filter chips holds the word, with a magnifier '
          + 'at its left and an X at its right. Only two rows remain, "' + C.invoiceA.title + '" and "' + C.invoiceB.title + '", and the '
          + 'word "invoice" has a highlighted background in each title. No other conversation\'s row is shown, no RECENTLY CLOSED or '
          + 'ARCHIVED band, and the UNGROUPED band counts 2. The no-match message is absent. The ACCOUNT & USAGE band, '
          + 'which lists no conversations, may stay above.',
        unchanged: 'The demo conversation is in front in the editor.',
        act: async (d) => {
          const list = await listReady(d);
          addConvos(d, [C.invoiceA, C.invoiceB]);
          await listed(d, list, [C.invoiceA, C.invoiceB]);
          const box = list.locator('.sl-search input').first();
          if (!await box.isVisible().catch(() => false)) await d.exec('agentPlus.searchSessions');
          if (!await d.until(() => box.isVisible().catch(() => false), 10000, 200)) throw new Error('the search box of Agent Plus\'s session list did not open');
          await box.fill('invoice');
          const shown = () => list.evaluate(() => [...document.querySelectorAll('.sl-row')].filter((r) => r.offsetParent)
            .map((r) => (r.querySelector('.sl-title') || {}).textContent).sort().join('\n')).catch(() => '');
          const want = [C.invoiceA.title, C.invoiceB.title].sort().join('\n');
          if (!await d.until(async () => (await shown()) === want, 10000, 300)) throw new Error(`the search for "invoice" shows ${JSON.stringify(await shown())}`);
          await pointerOff(d, list);
          return d.sidebar();
        },
        undo: async (d) => {
          const list = await agentList(d);
          const box = list.locator('.sl-search input').first();
          if (await box.isVisible().catch(() => false)) { await box.fill(''); await box.press('Escape'); }
          await d.until(async () => !(await box.isVisible().catch(() => false)), 5000, 200);
          await dropConvos(d, [C.invoiceA, C.invoiceB]);
          await pointerOff(d, list);
        },
      },
      {
        name: 'agent-plus-account-folded', features: ['agent-plus-account'],
        expect: 'The ACCOUNT & USAGE band is folded at the top of Agent Plus\'s session list. It starts with a right-pointing arrow, '
          + 'followed by a person icon and the words ACCOUNT & USAGE. None of the section\'s Claude Code content is '
          + 'visible below the band: no Claude Code logo, no THIS CONVERSATION heading and no figures. The section '
          + 'bands and rows of the list come right after the band, with no gap or stray line between.',
        unchanged: 'The rows listed before are still there.',
        act: async (d) => {
          const list = await listReady(d);
          addConvos(d, [C.figures]);
          await listed(d, list, [C.figures]);
          await openHere(d, list, C.figures, 'How long does it take?');
          const part = () => list.evaluate(() => {
            const a = [...document.querySelectorAll('.sl-section')].find((x) => x.dataset.key === 'account');
            return a && !a.classList.contains('sl-hidden') ? a.textContent : '';
          }).catch(() => '');
          if (!await d.until(async () => /Claude Code/.test(await part()) && /Estimated cost/.test(await part()), 30000, 500)) {
            throw new Error(`Account & usage in Agent Plus's list has no figures of the conversation in front within 30 s: ${JSON.stringify(await part())}`);
          }
          d.listAccountOpen = await sectionOpen(list, 'account');
          await foldTo(d, list, 'account', false);
          await pointerOff(d, list);
          return d.sidebar();
        },
        undo: async (d) => {
          const list = await agentList(d);
          if (d.listAccountOpen) await foldTo(d, list, 'account', true);
          await pointerOff(d, list);
          await closeTabs(d, [C.figures.title]);
          await dropConvos(d, [C.figures]);
          await toDemo(d);
        },
      },
      /*
       * A folder with no conversations: Claude Code's transcript folder for this workspace is moved aside for the step,
       * and both extensions then read it as empty. Nothing runs a turn meanwhile. This extension deletes the plans of
       * conversations whose transcript is gone on its first pass after midnight UTC, so the folder is never moved aside
       * across that moment. Windows can refuse to move a folder whose files a process holds open.
       */
      {
        name: 'agent-plus-empty', features: ['agent-plus-list-empty'], only: ['linux', 'darwin'],
        expect: 'Agent Plus\'s session list for a folder that has no Claude Code conversation. Below the New bar and the filter chips (each shows '
          + '0), the list has no conversation rows or RECENTLY CLOSED, UNGROUPED or ARCHIVED bands. In their place a '
          + 'short line, centred and greyed, reads "No conversations yet". An ACCOUNT & USAGE band may still sit at '
          + 'the top, for the conversation in front, whose tab stays open. Nothing else is in the side bar.',
        unchanged: 'The demo conversation is in front in the editor.',
        act: async (d) => {
          const list = await listReady(d);
          const left = 86400000 - (Date.now() % 86400000);
          if (left < 120000) await d.sleep(left + 90000);
          const dir = path.dirname(transcriptFile(d, d.threads[0].id));
          const aside = path.join(path.dirname(d.profile.home), 'look-empty', path.basename(dir));
          fs.mkdirSync(path.dirname(aside), { recursive: true });
          fs.renameSync(dir, aside);
          d.listAside = { dir, aside };
          const empty = () => list.evaluate(() => {
            const line = [...document.querySelectorAll('.sl-empty')].find((e) => e.textContent === 'No conversations yet');
            return !!line && !line.classList.contains('sl-hidden') && !document.querySelector('.sl-row');
          }).catch(() => false);
          if (!await d.until(empty, 100000, 500)) throw new Error('Agent Plus\'s session list does not say there are no conversations after 100 s');
          await pointerOff(d, list);
          return d.sidebar();
        },
        undo: async (d) => {
          const a = d.listAside;
          d.listAside = null;
          if (!a) return;
          if (!fs.existsSync(a.dir)) fs.renameSync(a.aside, a.dir);
          else {
            /* A process wrote into the folder while it was away: the moved files go back beside the new ones. */
            for (const n of fs.readdirSync(a.aside)) {
              const to = path.join(a.dir, n);
              if (fs.existsSync(to)) d.log('undo', `${n} was written again while the transcripts were away; the moved copy stays in ${a.aside}`);
              else fs.renameSync(path.join(a.aside, n), to);
            }
          }
          const list = await agentList(d);
          await agentRowWhere(d, list, titleNow(d, d.threads[0]), () => true, 100000, 'is not listed again');
        },
      },
    ];
  })(),
  /* This step runs last, as it closes every tab. With no Claude Code conversation running in the window, Account &
     usage keeps the Claude Code part and says so (src/claude-session-list.js accountInfo). */
  {
    name: 'agent-plus-account-idle', features: ['agent-plus-account'],
    expect: 'The ACCOUNT & USAGE section is open at the top of Agent Plus\'s session list in the side bar. The Claude Code part of this '
      + 'section has the Claude Code logo and the name "Claude Code" above two label-value rows: Sign-in with "API '
      + 'key" and This window with "No conversation running". There is no THIS CONVERSATION heading and no figures. '
      + 'The rows line up with the other parts\' rows, are readable, and nothing is cut off at the side bar\'s edge. '
      + 'No Claude Code tab is open. For each tab this step just closed, the conversation\'s row in the list below '
      + 'starts with the grey stripe for conversations recently closed in this window, not the blue stripe for '
      + 'conversations open here.',
    act: async (d) => {
      await d.exec('workbench.action.closeAllEditors');
      /* An earlier step may have left a conversation in the side bar. */
      await endSideChat(d, null, () => !panelsRunning(d).length, () => `Claude Code still runs ${JSON.stringify(panelsRunning(d))} in this window`);
      const list = await agentList(d);
      const section = () => list.evaluate(() => {
        const a = document.querySelector('.sl-section[data-key="account"]');
        return a && !a.classList.contains('sl-hidden') ? { open: a.classList.contains('sl-open'), text: a.textContent } : null;
      }).catch(() => null);
      /* Account & usage catches up the next time the figures or the conversation in front change. */
      if (!await d.until(async () => { const s = await section(); return s && /No conversation running/.test(s.text); }, 60000, 500)) {
        const focus = await d.call('const f = typeof globalThis.__ccpFocusState === "function" ? globalThis.__ccpFocusState() : null; return f && { front: f.front, tab: f.tab, chat: f.chat, panels: f.panels };').catch(() => null);
        throw new Error(`Account & usage does not say that no conversation runs in this window: ${JSON.stringify({ section: await section(), focus,
          running: liveRecords(d).map((r) => [r.sessionId, r.entrypoint, r.kind, r.status]) })}`);
      }
      if (!(await section()).open) await list.locator('.sl-section[data-key="account"] .sl-head').first().click();
      await d.until(async () => { const s = await section(); return s && s.open && s; }, 10000, 300);
      d.liveFrame = null;
      await d.away();
      return d.sidebar();
    },
  },
  {
    /* Last, since the messages it has Agent Plus deliver stay in the conversation and move it up the lists. */
    name: 'agent-plus-messages', features: ['agent-plus-messages', 'peer-messages'],
    expect: 'The short conversation "Add a dry-run flag to the cleanup script" in a tab, with Focus view off. At the bottom '
      + 'are three messages from other conversations that came through Agent Plus, each followed by a short reply. Each '
      + 'message is in a box with a grey fill and a 3 pixel bar down its left edge, in place of the blue fill and bar '
      + 'of your own messages. Each label sits above the message text. The first box has a red bar. Its label reads '
      + '"Message from Codex review", with "Codex review" as a link, and the message reads "The review found one typo '
      + 'in the parser." The second box has a cyan bar and the label "Message from OpenCode docs". The name is not a '
      + 'link. The message reads "The docs build passed on all three systems." In the third box, a purple bar runs '
      + 'beside the label and the message "Carry on with the parser after that." The label reads "Message from '
      + 'supervisor Lead", followed by a middle dot and "not from you". "Lead" is a link. No message shows a line '
      + 'starting "Message from \"" or ending "not from the user:". The time of each message is on its label row and '
      + 'does not cover the label.',
    unchanged: 'The other tabs and the side bar are as before.',
    act: async (d) => {
      const t = d.threads[2], [lead] = d.threads;
      const line = require('../../src/message-line');
      const CODEX = '0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a61';
      const senders = [
        { sourceId: 'codex', sessionId: CODEX, title: 'Codex review', color: 'red', text: 'The review found one typo in the parser.' },
        { sourceId: 'opencode-plus', sessionId: 'ses_Peer0001', title: 'OpenCode docs', color: 'cyan', text: 'The docs build passed on all three systems.' },
        { sourceId: 'claude-code', sessionId: lead.id, title: 'Lead', color: '', text: 'Carry on with the parser after that.' },
      ];
      const frame = await thread(d, t);
      await focusIn(d, frame, false);
      let replies = await frame.evaluate(() => document.querySelectorAll('[data-testid="assistant-message"]').length).catch(() => 0);
      for (const s of senders) {
        const r = await d.call('return await vscode.extensions.getExtension("xnervwang.agent-plus").exports.agentPlus.deliver({ sourceId: "claude-code", sessionId: arg.id, text: arg.text });',
          { id: t.id, text: line.compose({ title: s.title, sourceId: s.sourceId, sessionId: s.sessionId, text: s.text }) }, 60000);
        if (!r || r.outcome !== 'submitted') throw new Error(`Agent Plus did not deliver the message from ${s.title}: ${JSON.stringify(r)}`);
        /* Its reply comes before the next one goes, so that each turn has one message. */
        await d.until(() => frame.evaluate((n) => document.querySelectorAll('[data-testid="assistant-message"]').length > n, replies).catch(() => false), 30000, 300);
        replies = await frame.evaluate(() => document.querySelectorAll('[data-testid="assistant-message"]').length).catch(() => replies + 1);
      }
      const list = [{ sourceId: 'claude-code', label: 'Claude Code', sessionId: t.id, title: t.title, cwd: '', lastActiveAt: 1, supervisors: [lead.id] }]
        .concat(senders.map((s) => Object.assign({ sourceId: s.sourceId, label: s.sourceId, sessionId: s.sessionId, title: s.title, cwd: '', lastActiveAt: 1 }, s.color ? { color: s.color } : {})));
      const need = [['[data-ccp-peer-line]', 3], ['[data-ccp-peer-line="supervisor"]', 1], ['[data-ccp-peer-line][data-ccp-peer-color="cyan"]', 1]];
      if (!await holdConversations(d, frame, list, 987656, need, 30000)) throw new Error('the messages through Agent Plus were not drawn with their senders in 30 s');
      await frame.evaluate(() => {
        const heads = document.querySelectorAll('[data-ccp-peer-line]');
        const first = heads[heads.length - 3];
        if (first) first.scrollIntoView({ block: 'start' });
        let p = first && first.parentElement;
        while (p && p.scrollHeight <= p.clientHeight + 1) p = p.parentElement;
        if (p) p.scrollTop -= 90;
      }).catch(() => {});
      await d.sleep(600);
      await d.away();
      return d.editor();
    },
    undo: async (d) => {
      await d.call('if (typeof globalThis.__ccpConversationsAskHook === "function") globalThis.__ccpConversationsAskHook(); return true;').catch(() => {});
      await closeTab(d, d.threads[2]);
    },
  },
];

/* Every file under `dir`. */
function walk(dir) {
  const out = [];
  let names = [];
  try { names = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return out; }
  for (const n of names) {
    const p = path.join(dir, n.name);
    if (n.isDirectory()) out.push(...walk(p)); else out.push(p);
  }
  return out;
}

/* The logs the window writes, read on from where the last call stopped. Whole channels for this extension and Agent
   Plus; warnings and errors only from the rest. */
function logReader(userDir) {
  const at = new Map();
  const bad = (l) => /\[(error|warning)\]/i.test(l);
  const SOURCES = [
    { re: /[\\/]output_logging_[^\\/]+[\\/]\d+-Claude Code Plus\.log$/, label: 'Claude Code Plus', keep: () => true },
    { re: /[\\/]output_logging_[^\\/]+[\\/]\d+-Agent Plus\.log$/, label: 'Agent Plus', keep: () => true },
    { re: /[\\/]exthost[\\/]exthost\.log$/, label: 'extension host', keep: bad },
    { re: /[\\/]window\d+[\\/]renderer\.log$/, label: 'window', keep: bad },
    { re: /[\\/]exthost[\\/]Anthropic\.claude-code[\\/][^\\/]+\.log$/, label: 'Claude Code', keep: bad },
  ];
  return () => {
    const out = [];
    for (const f of walk(path.join(userDir, 'logs')).sort()) {
      const src = SOURCES.find((s) => s.re.test(f));
      if (!src) continue;
      let size = 0;
      try { size = fs.statSync(f).size; } catch (_) { continue; }
      const from = at.get(f) || 0;
      if (size <= from) continue;
      const buf = Buffer.alloc(size - from);
      const fd = fs.openSync(f, 'r');
      try { fs.readSync(fd, buf, 0, buf.length, from); } finally { fs.closeSync(fd); }
      const end = buf.lastIndexOf(10);
      if (end < 0) continue;
      at.set(f, from + end + 1);
      for (const line of buf.subarray(0, end).toString('utf8').split('\n')) {
        if (line.trim() && src.keep(line)) out.push(`${src.label}: ${short(line.trim())}`);
      }
    }
    return out;
  };
}

/* A log line with long encoded data cut down. */
const short = (line) => line.replace(/[A-Za-z0-9+/=]{80,}/g, (m) => `${m.slice(0, 24)}...`).slice(0, 400);
/* Lines that differ only in their time stamp, once each with how often they came. */
function collapse(lines) {
  const order = [], count = new Map();
  const key = (l) => l.replace(/\b\d{4}-\d\d-\d\d[ T]\d\d:\d\d:\d\d(\.\d+)?Z?\s*|\b\d\d:\d\d:\d\d\.\d+\s*/g, '');
  for (const l of lines) { const k = key(l); if (!count.has(k)) { order.push([k, l]); count.set(k, 0); } count.set(k, count.get(k) + 1); }
  return order.map(([k, l]) => (count.get(k) > 1 ? `${l} (${count.get(k)} times)` : l));
}

/* The width and height in a JPEG's start-of-frame segment. */
function jpegSize(buf) {
  for (let i = 2; i + 9 < buf.length;) {
    if (buf[i] !== 0xff) return null;
    const marker = buf[i + 1], len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5) };
    i += 2 + len;
  }
  return null;
}

/* Which steps show each feature. */
function coverage() {
  const { features } = JSON.parse(fs.readFileSync(path.join(__dirname, 'ui-look-features.json'), 'utf8'));
  return features.map((f) => ({ id: f.id, what: f.what, notShown: f.notShown || '', steps: STEPS.filter((s) => s.features.includes(f.id)).map((s) => s.name) }));
}

async function main() {
  if (process.argv.includes('--features')) {
    for (const f of coverage()) console.log(`${f.id}: ${f.notShown ? `not shown (${f.notShown})` : f.steps.join(', ')}`);
    return;
  }
  const demo = require('./lib/demo');
  const opt = demo.options(process.argv.slice(2), { out: path.join(os.tmpdir(), 'claude-code-plus-look-pictures') });
  const names = STEPS.map((s) => s.name);
  const unknown = opt.rest.filter((a) => !names.includes(a));
  if (!fs.existsSync(path.join(opt.pack, 'pack.json')) || !fs.existsSync(opt.vsix) || unknown.length) {
    throw new Error('usage: ui-look.js --pack <dir with pack.json> --vsix <claude-code-plus .vsix> [--core <Agent Plus .vsix>] [--out <dir>] [--cache <dir>] [<step> ...]'
      + `${unknown.length ? `\nunknown step: ${unknown.join(', ')}` : ''}\nsteps: ${names.join(' ')}`);
  }
  const named = opt.rest.length ? STEPS.filter((s) => opt.rest.includes(s.name)) : STEPS;
  const steps = named.filter((s) => !s.only || s.only.includes(process.platform));
  for (const s of named) if (!steps.includes(s)) demo.log('skipped', s.name, `runs on ${s.only.join(', ')} only`);
  fs.mkdirSync(opt.out, { recursive: true });
  const started = Date.now();
  /* The salt holds the root folder, so that two runs at once under different temporary folders give the demo conversation
     different session ids. lib/demo.js stops the demo's sleep by that id, so with one id for both runs it would stop the
     other run's sleep too. */
  const d = await demo.open({ pack: opt.pack, vsix: opt.vsix, core: opt.core, cache: opt.cache, root: ROOT, salt: `ui-look:${ROOT}`,
    /* Manual, as in run.js, so that a tool call stops for permission: auto mode needs a check the fake model cannot do. */
    settings: { 'claudeCode.initialPermissionMode': 'default' } });
  Object.assign(d, { sleep: demo.sleep, until: demo.until, log: demo.log });
  /* Each run is a first install, where Agent Plus asks for a token mode in a notice that stays until answered. It is
     closed before the first picture, or moved into the list of notifications when token-mode-notice runs later. */
  const noticeStep = steps.find((s) => s.name === 'token-mode-notice');
  await modeNotice(d, !noticeStep ? 'close' : steps[0] === noticeStep ? '' : 'aside').catch((e) => demo.log('token mode notice', e.message.split('\n')[0]));
  const logs = logReader(d.profile.user);
  const pageLines = [];
  d.page.on('console', (m) => { if (m.type() === 'error') pageLines.push(`page console error: ${short(m.text().replace(/\s+/g, ' '))}`); });
  d.page.on('pageerror', (e) => pageLines.push(`page error: ${short(String((e && e.message) || e).replace(/\s+/g, ' '))}`));
  const toastsSeen = new Set();
  const toasts = () => d.page.evaluate(() => [...document.querySelectorAll('.notifications-toasts .notification-toast-container, .notifications-center .notification-list-item')]
    .filter((e) => e.offsetParent).map((e) => {
      const sev = e.querySelector('.codicon-error') ? 'error' : e.querySelector('.codicon-warning') ? 'warning' : 'info';
      const msg = (e.querySelector('.notification-list-item-message') || e).innerText.replace(/\s+/g, ' ').trim();
      return `notification (${sev}): ${msg.slice(0, 400)}`;
    })).catch(() => []);
  /* VS Code's own notice that its Agent Host did not start. On a Linux machine with a glibc older than 2.28 the Agent
     Host's native module cannot load, so the notice comes at every start and reload and covers the right end of the
     panel's footer. VS Code 1.150 has no setting that keeps the Agent Host from starting. The notice is cleared when it
     shows and again before each shot, by its own clear button, which leaves the pointer where the step put it; clearing
     every notification would also clear this extension's own, which some steps show. */
  const AGENT_HOST_FAILED = 'The Agent Host failed to start.';
  let agentHostCleared = 0, watching = true;
  const clearAgentHostNotice = async () => {
    const item = d.page.locator('.notification-list-item').filter({ hasText: AGENT_HOST_FAILED }).first();
    if (!await item.isVisible().catch(() => false)) return false;
    await item.locator('.codicon-notifications-clear').first().dispatchEvent('click').catch(() => {});
    agentHostCleared++;
    return true;
  };
  const agentHostWatch = (async () => {
    while (watching) {
      try { await clearAgentHostNotice(); } catch (_) { /* the window is reloading */ }
      await d.sleep(500);
    }
  })();
  /* Taken at the window's own pixel density and scaled down in the page: Playwright's CSS-scale screenshot changes the
     page's metrics while it shoots, which ends hover states such as a highlighted row. */
  const shrink = (png) => d.page.evaluate(async ({ b64, quality }) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const w = Math.round(bmp.width / devicePixelRatio), h = Math.round(bmp.height / devicePixelRatio);
    const canvas = new OffscreenCanvas(w, h), g = canvas.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(bmp, 0, 0, w, h);
    const out = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/jpeg', quality })).arrayBuffer());
    let text = '';
    for (let i = 0; i < out.length; i += 0x8000) text += String.fromCharCode(...out.subarray(i, i + 0x8000));
    return btoa(text);
  }, { b64: png.toString('base64'), quality: QUALITY / 100 });
  const grab = (clip) => d.page.screenshot({ animations: 'disabled', ...(clip ? { clip } : {}) });
  const save = async (file, png) => {
    const jpg = Buffer.from(await shrink(png), 'base64');
    fs.writeFileSync(path.join(opt.out, file), jpg);
    return jpegSize(jpg);
  };
  const shoot = async (file, clip) => save(file, await grab(clip));
  const look = [];
  let previous = null, ranBefore = null;
  try {
    for (const step of steps) {
      let area = null, note = '';
      const left = await dialog(d);
      if (left) {
        await d.page.keyboard.press('Escape');
        await d.sleep(500);
        pageLines.push(`(the script closed a dialog the step before left open: ${left.replace(/\s+/g, ' ').slice(0, 160)})`);
      }
      await keepDemoSleep(d).catch((e) => demo.log('demo sleep', e.message.split('\n')[0]));
      try { area = await step.act(d, step.area); } catch (e) { note = e.message.split('\n')[0]; area = e.area || null; }
      if (!area) area = await d.body();
      const clip = { x: Math.round(area.x), y: Math.round(area.y), width: Math.round(area.width), height: Math.round(area.height) };
      const image = `${step.name}.jpg`, full = `${step.name}.full.jpg`;
      if (await clearAgentHostNotice().catch(() => false)) await d.sleep(200);
      const near = await grab(clip), whole = await grab(null);
      const size = (await save(image, near)) || { width: clip.width, height: clip.height };
      await save(full, whole);
      const lines = [];
      for (const t of await toasts()) if (!toastsSeen.has(t)) { toastsSeen.add(t); lines.push(t); }
      lines.push(...collapse([...pageLines.splice(0), ...logs()]));
      const log = lines.length > LOG_LINES ? [...lines.slice(0, LOG_LINES), `(${lines.length - LOG_LINES} more lines left out)`] : lines;
      const follows = ranBefore !== null && STEPS.indexOf(step) === STEPS.indexOf(ranBefore) + 1;
      look.push({ name: step.name, features: step.features, expect: step.expect, unchanged: follows ? step.unchanged || null : null,
        image, full, previous, width: size.width, height: size.height, log, ...(note ? { note } : {}) });
      demo.log(note ? 'step (incomplete)' : 'step', step.name, `${size.width}x${size.height}`, `${log.length} log lines`, note);
      previous = full;
      if (step.undo) {
        try { await step.undo(d); } catch (e) { demo.log('undo', step.name, e.message.split('\n')[0]); }
        previous = `${step.name}.after.jpg`;
        if (await clearAgentHostNotice().catch(() => false)) await d.sleep(200);
        await shoot(previous, null);
      }
      ranBefore = step;
    }
  } finally {
    watching = false;
    await agentHostWatch;
    if (agentHostCleared) demo.log(`the Agent Host notice was cleared ${agentHostCleared} time(s)`);
    try { d.model.release(); d.model.releaseHelper(); } catch (_) { /* closed */ }
    await d.close();
    fs.writeFileSync(path.join(opt.out, 'look.json'), JSON.stringify(look, null, 2) + '\n');
    fs.copyFileSync(path.join(__dirname, 'LOOK.md'), path.join(opt.out, 'LOOK.md'));
    demo.log(`wrote ${look.length} steps, look.json and LOOK.md to ${opt.out} in ${Math.round((Date.now() - started) / 1000)} s`);
  }
}

if (require.main === module) main().catch((e) => { console.error((e && e.stack) || e); process.exitCode = 1; });

module.exports = { STEPS, coverage };
