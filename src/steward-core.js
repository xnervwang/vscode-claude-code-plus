// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * What the supervisor needs of Agent Plus to manage another agent's conversations (its docs/protocol.md, "The interface"):
 * allConversations(), planPathOf() and deliver(). Without all three, the Supervisor panel lists Claude Code conversations
 * only.
 *
 * allConversations() is kept current only while something listens to onDidChangeAllConversations. An Agent Plus window
 * writes its attention files, which src/agent-states.js reads for what each conversation is doing, only while its
 * notifications are on or something listens. So the supervisor subscribes, while link().want(true) says it has a use for
 * them, and a change only redraws the panel.
 */
const path = require('path');
const keys = require('./steward-keys');
const titleMarks = require('./title-marks');
const windowEntries = require('./window-entries');

const FEATURES = ['allConversations', 'deliver', 'planPathOf'];
const UPDATE = 'the Agent Plus in this window cannot pass messages to other agents\' conversations; update it';

const ready = (core) => !!(core && Array.isArray(core.features) && FEATURES.every((f) => core.features.includes(f))
  && typeof core.allConversations === 'function' && typeof core.onDidChangeAllConversations === 'function'
  && typeof core.deliver === 'function' && typeof core.planPathOf === 'function');

function others(core) {
  if (!ready(core)) return [];
  let list = [];
  try { list = core.allConversations(); } catch (_) { list = []; }
  const out = [], seen = new Set();
  for (const c of Array.isArray(list) ? list : []) {
    if (!c || !keys.OTHER_SOURCES.includes(c.sourceId)) continue;
    const key = keys.keyOf(c.sourceId, c.sessionId);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const at = typeof c.lastActiveAt === 'number' ? c.lastActiveAt : Date.parse(c.lastActiveAt || '');
    out.push({ key, sourceId: c.sourceId, label: (typeof c.label === 'string' && c.label) || keys.labelOf(key), sessionId: c.sessionId, supervises: c.supervises === true,
      title: titleMarks.withoutMarks(typeof c.title === 'string' ? c.title : '') || c.sessionId, cwd: typeof c.cwd === 'string' ? c.cwd : '',
      lastActiveAt: Number.isFinite(at) && at > 0 ? at : 0 });
  }
  return out;
}

/* The plan file of `key`'s conversation, or ''. */
function planPathOf(core, key) {
  const p = ready(core) && keys.isOther(key) ? keys.parse(key) : null;
  if (!p) return '';
  let file = '';
  try { file = core.planPathOf(p.sourceId, p.sessionId); } catch (_) { file = ''; }
  return keys.planFileOk(key, file) ? file : '';
}

/*
 * Where another agent's conversation `key` is shown, from the window entries its source writes beside its plans
 * (<plan dir>/windows/<pid>.json), as Agent Plus reads them for the `open` of stewardsOf(): `here` when the entry of
 * this window's extension host lists it, `anywhere` when a live window's does. Both are false when its source is not
 * registered in this window, which then cannot tell.
 */
function shownBy(core, key, { pid = process.pid, now = Date.now() } = {}) {
  const file = planPathOf(core, key), p = file ? keys.parse(key) : null;
  if (!p) return { here: false, anywhere: false };
  const list = windowEntries.others(path.dirname(file), { self: -1, now }).filter((w) => w.drawn && w.sessions.includes(p.sessionId));
  return { here: list.some((w) => w.pid === pid), anywhere: list.length > 0 };
}

/* Sends `text` to conversation `key`, another agent's or a Claude Code one, through Agent Plus, which hands it to
   whichever window can type into it. Resolves to { outcome, reason } and never rejects. */
function deliverTo(core, key, text) {
  const p = keys.isOther(key) || keys.isClaude(key) ? keys.parse(key) : null;
  if (!p) return Promise.resolve({ outcome: 'notReceived', reason: 'the key names no other agent\'s conversation' });
  if (!(core && Array.isArray(core.features) && core.features.includes('deliver') && typeof core.deliver === 'function')) {
    return Promise.resolve({ outcome: 'notReceived', reason: UPDATE });
  }
  return Promise.resolve().then(() => core.deliver({ sourceId: p.sourceId, sessionId: p.sessionId, text }))
    .then((r) => ({ outcome: (r && typeof r.outcome === 'string' && r.outcome) || 'uncertain', reason: (r && typeof r.reason === 'string' && r.reason) || '' }),
      (e) => ({ outcome: 'notReceived', reason: String((e && e.message) || e).slice(0, 200) }));
}

/*
 * Asks Agent Plus's rename() to rename another agent's conversation `key` to `title`:
 * how.by is user when the user asked for it (checked by the window), otherwise supervisor, with that supervisor's id
 * in how.steward. Agent Plus passes it to the extension showing that conversation, which records it. Resolves to
 * { outcome, reason }: submitted when Agent Plus says done, otherwise Agent Plus's own reason. Never rejects.
 */
const RENAME_UPDATE = 'Agent Plus in this window is too old to rename another agent\'s conversation; update Agent Plus';
function renameIn(core, key, title, how = {}) {
  const p = keys.isOther(key) ? keys.parse(key) : null;
  if (!p) return Promise.resolve({ outcome: 'refused', reason: 'the key names no other agent\'s conversation' });
  if (!(core && Array.isArray(core.features) && core.features.includes('rename') && typeof core.rename === 'function')) {
    return Promise.resolve({ outcome: 'refused', reason: RENAME_UPDATE });
  }
  const by = how.by === 'user' ? 'user' : 'supervisor';
  return Promise.resolve().then(() => core.rename({ sourceId: p.sourceId, sessionId: p.sessionId, title, by, steward: by === 'supervisor' ? String(how.steward || '') : '' }))
    .then((r) => (r && r.outcome === 'done' ? { outcome: 'submitted', reason: '' }
      : { outcome: r && r.outcome === 'failed' ? 'failed' : 'refused', reason: (r && typeof r.reason === 'string' && r.reason) || 'Agent Plus did not rename it' }),
    (e) => ({ outcome: 'notReceived', reason: String((e && e.message) || e).slice(0, 200) }));
}

/*
 * Gives Agent Plus's answerDraft() `text`, a supervisor's suggested answer for the question on plan row `row` in
 * conversation `key`; `from` is the supervisor's title. For a Claude Code conversation, the source id passed is this
 * extension's own. Resolves to { outcome, reason } with Agent Plus's outcome as given, and never rejects.
 */
const DRAFT_UPDATE = 'Agent Plus in this window is too old to take a suggested answer';
function draftIn(core, key, row, text, from) {
  const p = keys.parse(key);
  if (!p) return Promise.resolve({ outcome: 'notReceived', reason: 'the key names no conversation' });
  if (!core) return Promise.resolve({ outcome: 'notReceived', reason: 'Agent Plus is not running in this window' });
  if (!(Array.isArray(core.features) && core.features.includes('answerDraft') && typeof core.answerDraft === 'function')) {
    return Promise.resolve({ outcome: 'notReceived', reason: DRAFT_UPDATE });
  }
  return Promise.resolve().then(() => core.answerDraft({ sourceId: p.sourceId, sessionId: p.sessionId, row, text, from }))
    .then((r) => ({ outcome: (r && typeof r.outcome === 'string' && r.outcome) || 'uncertain', reason: (r && typeof r.reason === 'string' && r.reason) || '' }),
      (e) => ({ outcome: 'notReceived', reason: String((e && e.message) || e).slice(0, 200) }));
}

/*
 * Asks Agent Plus's confirmRequest() whether conversation `sessionId` of source `sourceId`, a supervisor, made a request
 * (its docs/protocol.md, "Confirming a request"). Resolves to true only when Agent Plus says so; never rejects.
 */
const confirmable = (core) => !!(core && Array.isArray(core.features) && core.features.includes('confirmRequest') && typeof core.confirmRequest === 'function');
function confirmIn(core, sourceId, sessionId, kind, text, details) {
  if (!confirmable(core)) return Promise.resolve(false);
  return Promise.resolve().then(() => core.confirmRequest(sourceId, sessionId, kind, text, details)).then((r) => r === true, () => false);
}

/*
 * The interface this window was given, and the subscription. `changed()` runs when Agent Plus's list changes; `log` for
 * a subscription that fails.
 */
function link({ changed = () => {}, log = () => {} } = {}) {
  let core = null, sub = null, wanted = false, closed = false;
  const unhook = () => { if (sub) { try { sub.dispose(); } catch (_) { /* gone */ } sub = null; } };
  const follow = () => {
    if (closed || !wanted || !ready(core)) { unhook(); return; }
    if (sub) return;
    try { sub = core.onDidChangeAllConversations(() => { if (!closed) changed(); }); } catch (e) { sub = null; log(`supervisor panel: ${(e && e.message) || e}`); }
  };
  return {
    attach(next) { unhook(); core = next || null; follow(); },
    want(on) { if (wanted === !!on) return; wanted = !!on; follow(); },
    core: () => core,
    listening: () => !!sub,
    dispose() { closed = true; unhook(); },
  };
}

/*
 * Archives Claude Code conversations in Agent Plus's session list (its archive(), at most ARCHIVE_MAX ids), as Archive
 * on a row does. Resolves to [{ sessionId, outcome, reason }] in the order of `ids`, outcome "archived", "notListed"
 * (no list in an open window shows it) or "refused"; with an Agent Plus that has no archive(), each is refused with the
 * reason ARCHIVE_UPDATE.
 */
const ARCHIVE_MAX = 50;
const ARCHIVE_UPDATE = 'the Agent Plus in this window cannot archive conversations; update it';
function archiveIn(core, ids) {
  const each = (outcome, reason) => ids.map((sessionId) => ({ sessionId, outcome, reason }));
  if (!(core && Array.isArray(core.features) && core.features.includes('archive') && typeof core.archive === 'function')) {
    return Promise.resolve(each('refused', ARCHIVE_UPDATE));
  }
  return Promise.resolve().then(() => core.archive({ sourceId: keys.CLAUDE, sessionIds: ids.slice(0, ARCHIVE_MAX) }))
    .then((list) => ids.map((sessionId) => {
      const e = (Array.isArray(list) ? list : []).find((x) => x && String(x.sessionId || '').toLowerCase() === sessionId);
      return e ? { sessionId, outcome: String(e.outcome || 'refused'), reason: String(e.reason || '') }
        : { sessionId, outcome: 'refused', reason: 'Agent Plus gave no answer for it' };
    }), (e) => each('refused', String((e && e.message) || e).slice(0, 200)));
}

module.exports = { confirmIn, confirmable, renameIn, RENAME_UPDATE, ready, others, planPathOf, shownBy, deliverTo, draftIn, archiveIn, link, FEATURES, UPDATE, ARCHIVE_MAX, ARCHIVE_UPDATE, DRAFT_UPDATE };
