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
 * Whether another agent's conversation `key` is shown in this window (`here`) and in any live window (`anywhere`). Its
 * source writes an entry for each window beside its plans (<plan dir>/windows/<pid>.json), and Agent Plus reads the same
 * entries for the `open` of stewardsOf(). Both are false when its source is not registered in this window, which then
 * cannot tell.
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
 * Asks Agent Plus's confirmRequest() whether supervisor `sessionId` of source `sourceId` made a request (its
 * docs/protocol.md, "Confirming a request"). Anything but a yes from Agent Plus gives false.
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
 * Archives Claude Code and other agents' conversations in Agent Plus's session list, as Archive on a row does, with one
 * archive() call for each source and at most ARCHIVE_MAX ids. Resolves to one result for each of `ids`, in order: archived,
 * notListed (no list in an open window shows it) or refused. Without archive() in Agent Plus, each is refused with
 * ARCHIVE_UPDATE.
 */
const ARCHIVE_MAX = 50;
const ARCHIVE_UPDATE = 'the Agent Plus in this window cannot archive conversations; update it';
function archiveIn(core, ids) {
  const each = (list, outcome, reason) => list.map((sessionId) => ({ sessionId, outcome, reason }));
  if (!(core && Array.isArray(core.features) && core.features.includes('archive') && typeof core.archive === 'function')) {
    return Promise.resolve(each(ids, 'refused', ARCHIVE_UPDATE));
  }
  const bySource = new Map();
  for (const id of ids.slice(0, ARCHIVE_MAX)) {
    const p = keys.isOther(id) ? keys.parse(id) : { sourceId: keys.CLAUDE, sessionId: id };
    if (!bySource.has(p.sourceId)) bySource.set(p.sourceId, []);
    bySource.get(p.sourceId).push({ id, sessionId: p.sessionId });
  }
  const same = (sourceId) => (sourceId === keys.CLAUDE ? (a, b) => a.toLowerCase() === b.toLowerCase() : (a, b) => a === b);
  return Promise.all([...bySource].map(([sourceId, list]) => Promise.resolve()
    .then(() => core.archive({ sourceId, sessionIds: list.map((x) => x.sessionId) }))
    .then((got) => list.map((x) => {
      const e = (Array.isArray(got) ? got : []).find((g) => g && same(sourceId)(String(g.sessionId || ''), x.sessionId));
      return e ? { sessionId: x.id, outcome: String(e.outcome || 'refused'), reason: String(e.reason || '') }
        : { sessionId: x.id, outcome: 'refused', reason: 'Agent Plus gave no answer for it' };
    }), (e) => each(list.map((x) => x.id), 'refused', String((e && e.message) || e).slice(0, 200)))))
    .then((parts) => {
      const all = parts.flat();
      return ids.map((id) => all.find((r) => r.sessionId === id) || { sessionId: id, outcome: 'refused', reason: 'Agent Plus gave no answer for it' });
    });
}

/*
 * Closes or reopens another agent's conversation through Agent Plus's closeConversation() and resumeConversation()
 * (its docs/protocol.md, "Closing and reopening a conversation for another extension"). The outcomes come back in the
 * words the relay uses for a Claude Code conversation's --close and --resume. Both always resolve.
 */
const ACTIONS_UPDATE = 'the Agent Plus in this window is too old to close or reopen another agent\'s conversation; update it';
const has = (core, f) => !!(core && Array.isArray(core.features) && core.features.includes(f) && typeof core[f] === 'function');
const reasonOf = (r, fallback) => (r && typeof r.reason === 'string' && r.reason) || fallback;
function closeIn(core, key, confirmed) {
  const p = keys.isOther(key) ? keys.parse(key) : null;
  if (!p) return Promise.resolve({ outcome: 'refused', reason: 'the key names no other agent\'s conversation' });
  if (!has(core, 'closeConversation')) return Promise.resolve({ outcome: 'refused', reason: ACTIONS_UPDATE });
  return Promise.resolve().then(() => core.closeConversation({ sourceId: p.sourceId, sessionId: p.sessionId, confirmed: confirmed === true }))
    .then((r) => {
      const o = r && r.outcome;
      if (o === 'closed') return { outcome: 'submitted', reason: '' };
      if (o === 'busy') return { outcome: 'refused', reason: `busy: ${reasonOf(r, 'it is at work')}; ask the user, and run --close --confirmed if they still want it closed` };
      if (o === 'notShown') return { outcome: 'notReceived', reason: reasonOf(r, 'no VS Code window on this machine shows it') };
      return { outcome: o === 'failed' || o === 'uncertain' ? o : 'refused', reason: reasonOf(r, 'Agent Plus did not close it') };
    }, (e) => ({ outcome: 'uncertain', reason: String((e && e.message) || e).slice(0, 200) }));
}
function resumeIn(core, key, text, row = {}) {
  const p = keys.isOther(key) ? keys.parse(key) : null;
  if (!p) return Promise.resolve({ outcome: 'refused', reason: 'the key names no other agent\'s conversation' });
  if (!has(core, 'resumeConversation')) return Promise.resolve({ outcome: 'refused', reason: ACTIONS_UPDATE });
  return Promise.resolve().then(() => core.resumeConversation({ sourceId: p.sourceId, sessionId: p.sessionId, text: text || undefined,
    title: String(row.title || ''), cwd: String(row.cwd || '') }))
    .then((r) => {
      const o = r && r.outcome, opened = !!(r && r.opened === true);
      if (o === 'opened' || o === 'submitted') return { outcome: 'submitted', reason: '', opened: true };
      if (o === 'alreadyOpen') return { outcome: 'alreadyOpen', reason: '' };
      if (o === 'drafted' || o === 'notReceived' || o === 'uncertain') return Object.assign({ outcome: o, reason: reasonOf(r, '') }, opened ? { opened } : {});
      if (o === 'notOpened') return { outcome: 'notReceived', reason: reasonOf(r, 'no VS Code window opened it') };
      return { outcome: o === 'failed' ? 'failed' : 'refused', reason: reasonOf(r, 'Agent Plus did not reopen it') };
    }, (e) => ({ outcome: 'uncertain', reason: String((e && e.message) || e).slice(0, 200) }));
}

/*
 * A supervisor's model change for a conversation of any agent (src/relay.js), through Agent Plus's setModel() (its
 * docs/protocol.md, "Changing a conversation's model"), which takes it on to the window that shows the conversation.
 * For a Claude Code conversation, `local` makes the change from here when this window's Agent Plus has no setModel()
 * (src/model-file.js setModel). Always resolves, with { outcome, reason, model, effort, label, from }.
 */
const MODEL_UPDATE = 'the Agent Plus in this window is too old to change another agent\'s conversation\'s model; update it';
const MODEL_OUTCOMES = ['set', 'unchanged', 'refused', 'notReceived', 'failed'];
const str = (v, n = 200) => (typeof v === 'string' ? v.slice(0, n) : '');
function modelIn(core, key, { model = '', effort = '', by = {} } = {}, local = null) {
  const p = keys.parse(key);
  if (!p) return Promise.resolve({ outcome: 'refused', reason: 'the key names no conversation' });
  if (!has(core, 'setModel')) {
    return local && !keys.isOther(key) ? Promise.resolve().then(local) : Promise.resolve({ outcome: 'refused', reason: MODEL_UPDATE });
  }
  return Promise.resolve().then(() => core.setModel({ sourceId: p.sourceId, sessionId: p.sessionId, model, effort,
    by: { key: str(by.key), title: str(by.title) } }))
    .then((r) => {
      const from = r && r.from && typeof r.from === 'object' ? r.from : {};
      return { outcome: MODEL_OUTCOMES.includes(r && r.outcome) ? r.outcome : 'failed', reason: str(r && r.reason, 300),
        model: str(r && r.model), effort: str(r && r.effort), label: str(r && r.label), from: { model: str(from.model), effort: str(from.effort) } };
    }, (e) => ({ outcome: 'failed', reason: str(String((e && e.message) || e)) }));
}

module.exports = { confirmIn, confirmable, renameIn, RENAME_UPDATE, ready, others, planPathOf, shownBy, deliverTo, draftIn, archiveIn, closeIn, resumeIn, ACTIONS_UPDATE,
  link, FEATURES, UPDATE, ARCHIVE_MAX, ARCHIVE_UPDATE, DRAFT_UPDATE, modelIn, MODEL_UPDATE };
