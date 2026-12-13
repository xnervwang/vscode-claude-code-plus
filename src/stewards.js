// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Supervisors: a conversation the user asked to watch other conversations. It becomes one when the user ticks another
 * conversation for it in the Supervisor panel (src/steward-view.js), and stops being one when nothing is ticked.
 *
 * Who manages whom is kept in stewards.json in the plan directory, so every window and the plugin's supervisor hooks
 * (claude-plugin/agent-work-plan/hooks/steward.py, steward_table.py) read the same answer. The panel writes it.
 * src/relay.js writes it too, in the window that shows a supervisor: when that supervisor asks to change its own list, and
 * when it ticks a conversation the supervisor has just opened.
 *
 * A conversation can have several supervisors, each of which ticks it on its own. Only its lead may act on it
 * (src/steward-leads.js); the others observe it. A supervisor has none: a conversation that becomes a supervisor leaves
 * every list it was on.
 *
 *   { "version": 5, "stewards": { "<supervisor key>": { "manages": ["<key>", ...],
 *                                                          "ticked": ["<key>", ...],
 *                                                          "names": { "<key>": "title" },
 *                                                          "paths": { "<key>": "<plan file>" }, "at": <ms>,
 *                                                          "all": true, "title": "<the supervisor's own title>",
 *                                                          "newSince": <ms>, "newSkip": ["<key>", ...],
 *                                                          "newBefore": ["<key>", ...], "allSince": <ms>,
 *                                                          "allSkip": ["<key>", ...], "since": { "<key>": <ms> },
 *                                                          "byNew": ["<key>", ...] } },
 *     "leads": { "<key>": <its lead, src/steward-leads.js> }, "tickets": { "<supervisor> <key>": { at, term } }, "rev": <n> }
 *
 * A key is a Claude Code session id, or `<source id>:<session id>` for another agent's conversation
 * (src/steward-keys.js), for a supervisor as for a conversation it manages, and in "leads" and "tickets" too. "paths"
 * holds the plan file of each managed conversation of another agent, as its source named it when the conversation was
 * ticked: the plugin's hooks cannot ask Agent Plus, and only the source knows that name. Version 1 had only session
 * ids and no "paths", version 2 allowed one supervisor per conversation, version 3 had no leads, and version 4 allowed
 * only Claude Code conversations as supervisors; such a table is read unchanged and is written as version 5 at its next
 * change, with a lead for each managed conversation. This build reads what it understands of a table of a later version
 * and never writes one, so that it does not drop what the later build added. A build of version 4 reading a version 5
 * table therefore skips the supervisors that are another agent's conversations.
 *
 * "since" records when the supervisor started managing each conversation, and "allSince" when it turned "All, including
 * new ones" on: when a conversation has no lead, the supervisor that started managing it first leads it.
 * "tickets" are the take-over questions a supervisor asked the user (src/relay.js), and "rev" counts the writes.
 *
 * Every write takes the file's lock (src/file-lock.js) and reads the file again while holding it, so two windows that
 * write the table at the same moment both keep their edits, and a lead changes only once. setManaged replaces a
 * supervisor's list with the one it is given, so a caller that adds one conversation uses tick(), which works the new
 * list out from the file it read under the lock. A list holds at most MAX_MANAGED conversations;
 * setManaged drops any conversations past the first MAX_MANAGED.
 *
 * "all" is there only when the user ticked "All, including new ones": the panel in the supervisor's window then keeps
 * "manages" equal to every conversation open in a VS Code window that is no supervisor and not in "allSkip"
 * (src/steward-view.js). "allSkip" holds the conversations the user moved from it to another supervisor (transfer below);
 * turning "all" off or on again empties it, and taking one of them back takes it out. "ticked" is
 * the part of "manages" ticked by hand, or opened by the supervisor itself, rather than added by "all"; it is written only
 * for a supervisor with "all" on, since every other supervisor's list is all ticked.
 *
 * "newSince" is there while "New conversations" is on: the supervisor's window adds to its list each conversation that
 * starts after that time, except supervisors and the ones in "newSkip", which were unticked while the switch was on.
 * Another agent's conversation has no start time this extension can read, so one counts as new when it was not among
 * "newBefore", that agent's conversations listed when the switch was turned on.
 *
 * "byNew" holds the conversations that "New conversations" put on the list. They are the only ones the supervisor may
 * move to another supervisor without the user's request (steward-relay.py --transfer --auto, src/relay.js). A
 * conversation leaves "byNew" when the user ticks or unticks it in the panel, asks the supervisor to take or drop it, or
 * chooses its lead; when it is moved to any supervisor; and when it leaves the list for any reason. Neither side of a
 * move puts it back. Turning "New conversations" off keeps "byNew". A conversation the supervisor opened, or one that
 * "All" added, is never in it.
 *
 * Every reader takes the file through settle(), whatever wrote it, so a table an older build wrote with a supervisor on a
 * list reads the same in every window and hook; the window that may write the table writes the settled one back
 * (migrate).
 *
 * The titles are the ones the panel showed when the file was last written; the hooks print them, since they have no
 * other cheap way to name a conversation that is not running.
 */
const crypto = require('crypto');
const fs = require('fs');
const net = require('net');
const path = require('path');
const { planDir } = require('./claude-files');
const duplicates = require('./duplicates');
const keys = require('./steward-keys');
const sourceIds = require('./source-ids');
const supervisorLine = require('./supervisor-line');
const leadsOf = require('./steward-leads');
const { withLock, writeLocked, readWhole, LockLost } = require('./file-lock');
const textWidth = require('./text-width');
const titleRecord = require('./title-record');

const FILE = 'stewards.json';
const VERSION = 5;
const MAX_MANAGED = 100;
const MAX_NAME = 200;
/* How long to wait for a supervisor's inbox to accept a notice. */
const POST_TIMEOUT_MS = 3000;
/* When the old lead has not finished a hand-over within this time, it is made without its note. */
const HAND_OVER_MS = 10 * 60 * 1000;
/* The user's yes to a take-over question counts only within this time of the question. */
const TICKET_MS = 30 * 60 * 1000;

const ids = (list, not) => [...new Set((Array.isArray(list) ? list : [])
  .map(keys.managedId).filter((x) => x && x !== not))].slice(0, MAX_MANAGED);
const when = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);

function pathsOf(given, manages) {
  const out = {};
  if (!given || typeof given !== 'object') return out;
  for (const m of manages) if (keys.planFileOk(m, given[m])) out[m] = given[m];
  return out;
}

/*
 * `obj`, an object keyed by conversation, with its keys as this build writes them (keys.managedId). OpenCode's
 * conversations have two forms of key (src/steward-keys.js); where both forms of one are there, the one already in use
 * wins, or with `earliest` the smaller time.
 */
function keyed(obj, earliest = false) {
  const out = {};
  if (!obj || typeof obj !== 'object') return out;
  for (const [k, v] of Object.entries(obj)) {
    const id = keys.managedId(k);
    if (!id) continue;
    if (!(id in out)) out[id] = v;
    else if (earliest) { if (when(v) > 0 && (!(when(out[id]) > 0) || v < out[id])) out[id] = v; }
    else if (keys.current(k)) out[id] = v;
  }
  return out;
}

/* The entries of a parsed file, each { manages, ticked, names, paths, at, all, title, newSince, newSkip, newBefore,
   byNew } with `ticked` as written (null when absent), before settle(). A supervisor keyed both ways takes the entry
   of the key in use, and of the two times it started managing a conversation the earlier. */
function entriesOf(d) {
  const out = {};
  const all = d && d.stewards && typeof d.stewards === 'object' ? d.stewards : {};
  for (const [key, v] of Object.entries(all)) {
    const id = keys.managedId(key);
    if (!id || !v || typeof v !== 'object') continue;
    const manages = ids(v.manages, id);
    const names = {}, givenNames = keyed(v.names), givenSince = keyed(v.since, true);
    for (const m of manages) if (typeof givenNames[m] === 'string') names[m] = givenNames[m].slice(0, MAX_NAME);
    const since = when(v.newSince) > 0 ? v.newSince : 0;
    const began = {};
    for (const m of manages) if (when(givenSince[m]) > 0) began[m] = givenSince[m];
    const entry = { manages, ticked: Array.isArray(v.ticked) ? ids(v.ticked, id) : null, names, paths: pathsOf(keyed(v.paths), manages),
      at: when(v.at), all: v.all === true, allSkip: v.all === true ? ids(v.allSkip, id) : [],
      title: typeof v.title === 'string' ? v.title.slice(0, MAX_NAME) : '',
      newSince: since, newSkip: since ? ids(v.newSkip, id) : [], newBefore: since ? ids(v.newBefore, id) : [],
      allSince: v.all === true ? when(v.allSince) : 0, since: began, byNew: ids(v.byNew, id).filter((m) => manages.includes(m)) };
    const prev = out[id];
    if (!prev) { out[id] = entry; continue; }
    const kept = keys.current(key) ? entry : prev, other = kept === entry ? prev : entry;
    for (const [m, t] of Object.entries(other.since)) if (kept.manages.includes(m) && (!kept.since[m] || t < kept.since[m])) kept.since[m] = t;
    out[id] = kept;
  }
  return out;
}

/* Whether entry `e` makes its conversation a supervisor. */
const isSteward = (e) => !!e && (e.manages.length > 0 || e.all || e.newSince > 0);

/*
 * The table as the rules have it, from `entries` (entriesOf). A supervisor without "ticked" has ticked everything it
 * manages, unless it has "all" on: then its whole list counts as coming from "all". The entries are taken oldest
 * first; each keeps what it manages except conversations that are supervisors by then. An entry that keeps anything, or
 * has a switch on, becomes a supervisor and leaves every list it is on, and the entry it leaves may end up with nothing.
 * An entry with nothing and both switches off is no supervisor.
 */
function settle(entries) {
  const order = Object.keys(entries).sort((a, b) => (entries[a].at - entries[b].at) || (a < b ? -1 : a > b ? 1 : 0));
  const out = {};
  const drop = (h, c) => {
    const t = out[h];
    t.manages = t.manages.filter((x) => x !== c);
    t.ticked = t.ticked.filter((x) => x !== c);
    delete t.names[c];
    delete t.paths[c];
    delete t.since[c];
    t.byNew = t.byNew.filter((x) => x !== c);
    if (!isSteward(t)) delete out[h];
  };
  for (const id of order) {
    const e = entries[id];
    const mine = new Set(e.all ? e.ticked || [] : e.manages);
    const list = e.manages.filter((c) => c !== id && !out[c]);
    const t = { manages: list, ticked: list.filter((c) => mine.has(c)), names: {}, paths: {}, at: e.at, all: e.all,
      allSkip: e.all ? (e.allSkip || []).filter((c) => !list.includes(c)) : [],
      title: e.title || '', newSince: e.newSince || 0, newSkip: e.newSince ? (e.newSkip || []).slice() : [],
      newBefore: e.newSince ? (e.newBefore || []).slice() : [], allSince: e.all ? e.allSince || 0 : 0, since: {},
      byNew: [...new Set((e.byNew || []).filter((c) => list.includes(c)))] };
    if (!isSteward(t)) continue;
    for (const h of Object.keys(out)) if (out[h].manages.includes(id)) drop(h, id);
    for (const c of list) if (e.names[c]) t.names[c] = e.names[c];
    for (const c of list) if (e.paths && e.paths[c]) t.paths[c] = e.paths[c];
    for (const c of list) if (e.since && e.since[c]) t.since[c] = e.since[c];
    out[id] = t;
  }
  return out;
}

/* The conversations that have been supervisors, kept so that "New conversations" never takes one in as new after it
   stops being one. At most MAX_FORMER, the latest last. */
const MAX_FORMER = 1000;
const formerIn = (d) => ids(d && d.former).slice(-MAX_FORMER);
const withFormer = (former, table) => [...new Set(former.concat(Object.keys(table)))].slice(-MAX_FORMER);

/* The file's JSON, or null when there is none yet or it cannot be read; a read made during another window's write is
   tried again until that write is done (file-lock.js readWhole). */
function parse(dir) {
  return readWhole(path.join(dir, FILE));
}

/* `table` with a `version` property, not one of its supervisors: the version of the file it was read from, which
   manages() goes by. A file whose version is not a whole number counts as version 0, as in hooks/steward_table.py; no
   file at all counts as this build's version. */
const versioned = (table, d) => Object.defineProperty(table, 'version',
  { value: !d ? VERSION : Number.isInteger(d.version) ? d.version : 0, enumerable: false });

const deepFreeze = (o) => {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const v of Object.values(o)) deepFreeze(v); }
  return o;
};
/*
 * The file's text and what read() and state() make of it are kept per directory while the file has the same inode, size
 * and modification time: a window reads the table many times in a pass, and a write replaces the file (writeLocked), so
 * its inode changes. Only a file that parsed is kept. Every caller gets the same objects, so they are frozen.
 */
const SNAPSHOTS_MAX = 50;
const snapshots = new Map();
function snapshot(dir) {
  let st = null;
  try { st = fs.statSync(path.join(dir, FILE)); } catch (_) { st = null; }
  const key = st ? `${st.ino}:${st.size}:${st.mtimeMs}` : '';
  const hit = key ? snapshots.get(dir) : null;
  if (hit && hit.key === key) return hit;
  const d = parse(dir);
  const table = deepFreeze(versioned(settle(entriesOf(d)), d));
  const out = { key, d: deepFreeze(d), table,
    state: deepFreeze({ table, leads: leadsOf.leadsOf(d), tickets: leadsOf.ticketsOf(d), former: withFormer(formerIn(d), table), version: d && d.version }) };
  if (key && d) {
    if (snapshots.size >= SNAPSHOTS_MAX && !snapshots.has(dir)) snapshots.clear();
    snapshots.set(dir, out);
  } else snapshots.delete(dir);
  return out;
}

/** supervisor key -> { manages, ticked, names, paths, at, all, title, newSince, newSkip, newBefore, byNew }, settled, leaving out
    anything malformed and supervisors that manage nothing and have both switches off. Frozen. */
function read(dir = planDir()) {
  return snapshot(dir).table;
}

function newer(dir = planDir()) {
  const d = snapshot(dir).d;
  return d && typeof d.version === 'number' && d.version > VERSION ? d.version : 0;
}

/* `table` as the file stores it. */
function stewardsOut(table) {
  const out = {};
  for (const [id, v] of Object.entries(table)) {
    out[id] = { manages: v.manages, names: v.names, at: v.at };
    if (v.paths && Object.keys(v.paths).length) out[id].paths = v.paths;
    if (v.all) {
      out[id].all = true; out[id].ticked = v.ticked;
      if (v.allSince) out[id].allSince = v.allSince;
      if (v.allSkip && v.allSkip.length) out[id].allSkip = v.allSkip;
    }
    if (v.title) out[id].title = v.title;
    if (v.newSince) {
      out[id].newSince = v.newSince;
      if (v.newSkip && v.newSkip.length) out[id].newSkip = v.newSkip;
      if (v.newBefore && v.newBefore.length) out[id].newBefore = v.newBefore;
    }
    if (v.since && Object.keys(v.since).length) out[id].since = v.since;
    if (v.byNew && v.byNew.length) out[id].byNew = v.byNew;
  }
  return out;
}

/* A table's content as one string. Two tables that differ only in key order, in the fields they leave out or in their
   version give the same string. */
const meaning = (t) => JSON.stringify(Object.keys(t).sort().map((id) => {
  const v = t[id], paths = v.paths || {}, since = v.newSince || 0, began = v.since || {};
  return [id, v.manages, v.all ? (v.ticked || []).filter((c) => v.manages.includes(c)) : null,
    Object.keys(v.names).sort().map((c) => [c, v.names[c]]), Object.keys(paths).sort().map((c) => [c, paths[c]]), v.at, !!v.all,
    v.title || '', since, since ? v.newSkip || [] : [], since ? v.newBefore || [] : [], v.all ? v.allSince || 0 : 0,
    Object.keys(began).sort().map((c) => [c, began[c]]), v.all ? v.allSkip || [] : [], v.byNew || []];
}));
const sorted = (o) => JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]]));

/*
 * How the windows learn who is alive (src/steward-view.js sets it): alive(id) whether a live window shows supervisor
 * `id` now, gone(id) "dead" once it has not been for DEAD_AFTER_MS, "archived" once it is archived, else false. Until a
 * window sets it, every supervisor counts as alive, so nothing is reassigned on a guess.
 */
let liveness = { alive: () => true, gone: () => false };
function setLiveness(l) { liveness = Object.assign({ alive: () => true, gone: () => false }, l || {}); }
let leadListeners = [];
/* fn(changes, state) after a write that changed any lead: { key, from, to, why, term, handed } each. */
function onLeadChange(fn) { leadListeners.push(fn); return { dispose: () => { leadListeners = leadListeners.filter((f) => f !== fn); } }; }

/*
 * Reads the table, applies `change` to it and writes it back, all under the file's lock. `change(state)` gets { table,
 * leads, tickets } (the table settled, the leads as read) and may change any of them in place or return a new table.
 * steward-leads.js plan then works the leads out again, with `opened` mapping each conversation a supervisor has just
 * opened to that supervisor, and hand-overs pending for longer than HAND_OVER_MS are made without their note. The file
 * is written only when something changed. Returns { table, leads, tickets, changes, wrote }, or the state as read when
 * the file is of a later version, which this build never writes.
 */
function update(dir = planDir(), change = () => {}, opts = {}) {
  for (let tries = 0; ; tries++) {
    try { return updateOnce(dir, change, opts); } catch (e) {
      /* Another window took the lock over from this one, which was too slow, so this window's change was not
         written; it is made again. */
      if (!(e instanceof LockLost) || tries >= 2) throw e;
    }
  }
}
function updateOnce(dir, change, { now = Date.now(), opened = {} } = {}) {
  const file = path.join(dir, FILE);
  fs.mkdirSync(dir, { recursive: true });
  const out = withLock(file, () => {
    const r = updated(parse(dir), change, { now, opened });
    if (r.text) writeLocked(file, r.text);
    delete r.text;
    return r;
  });
  if (out.changes.length) for (const fn of leadListeners.slice()) { try { fn(out.changes, out); } catch (_) { /* the listener's own */ } }
  return out;
}

/*
 * Works out what update() would do with the parsed file `d`, without touching the file. Returns the new state, with
 * `text` set to the file to write when something changed and to '' otherwise. `d` itself is not modified.
 */
function updated(d, change, { now, opened }) {
  const later = d && typeof d.version === 'number' && d.version > VERSION;
  const entries = entriesOf(d);
  const before = { table: meaning(entries), leads: sorted(leadsOf.leadsOf(d)), tickets: sorted(leadsOf.ticketsOf(d)),
    former: JSON.stringify(formerIn(d)) };
  const state = { table: settle(entries), leads: leadsOf.leadsOf(d), tickets: leadsOf.ticketsOf(d), former: formerIn(d) };
  if (later) return Object.assign(state, { changes: [], wrote: false, text: '' });
  const was = {};
  for (const [k, v] of Object.entries(state.leads)) was[k] = v.lead;
  const given = change(state);
  if (given && typeof given === 'object' && !Array.isArray(given) && given !== state) state.table = given;
  state.table = settle(state.table);
  for (const [k, e] of Object.entries(state.leads)) {
    if (!e.pending || now - e.pending.at < HAND_OVER_MS) continue;
    const to = e.pending.to;
    state.leads[k] = { lead: to, term: e.term + 1, at: now, why: e.pending.by === 'panel' ? 'panel' : 'takeover', was: e.lead };
    /* A note that was on its way may have arrived, so the new lead's first message does not say how it got the
       conversation. */
    if (!e.pending.sending) state.leads[k].intro = 'unhanded';
    else state.leads[k].handed = true;
    if (e.tell) state.leads[k].tell = e.tell;
  }
  for (const [t, v] of Object.entries(state.tickets)) if (!(now - v.at < TICKET_MS)) delete state.tickets[t];
  const p = leadsOf.plan(state.table, state.leads, { now, gone: liveness.gone, alive: liveness.alive, opened,
    migrated: !!d && typeof d.version === 'number' && d.version < 4 });
  for (const c of p.changes) if (c.why === 'dead' || c.why === 'archived' || c.why === 'dropped') p.next[c.key].intro = c.why;
  state.leads = p.next;
  const changes = [];
  for (const [k, v] of Object.entries(state.leads)) {
    if ((was[k] || '') !== v.lead) changes.push({ key: k, from: was[k] || '', to: v.lead, why: v.why, term: v.term, handed: !!v.handed });
  }
  for (const k of Object.keys(was)) if (!state.leads[k] && was[k]) changes.push({ key: k, from: was[k], to: '', why: 'none', term: 0, handed: false });
  state.former = withFormer(state.former, state.table);
  const after = { table: meaning(state.table), leads: sorted(state.leads), tickets: sorted(state.tickets), former: JSON.stringify(state.former) };
  const wrote = !d || d.version !== VERSION || after.table !== before.table || after.leads !== before.leads || after.tickets !== before.tickets
    || after.former !== before.former || staleKeys(d);
  const rev = (d && typeof d.rev === 'number' ? d.rev : 0) + 1;
  const text = wrote ? JSON.stringify({ version: VERSION, stewards: stewardsOut(state.table), leads: state.leads, tickets: state.tickets,
    former: state.former, rev }, null, 1) + '\n' : '';
  return Object.assign(state, { changes, wrote, text });
}

/*
 * Makes `sup` the lead of `key`, as the user chose in the Supervisor panel. As with a take-over the user agreed to in a
 * supervisor conversation (src/relay.js takeLead), a lead that is alive hands the conversation over first (the caller
 * tells it to); when the lead is gone, or there is none, the conversation changes hands at once. Returns { outcome:
 * 'lead' | 'pending' | 'refused', reason, lead }, `lead` being the lead it had before. Unless it is refused, it also
 * takes the conversation out of every supervisor's "byNew".
 */
function takeLead(dir, key, sup, { by = 'panel', now = Date.now() } = {}) {
  let out = { outcome: 'refused', reason: 'that supervisor does not manage the conversation', lead: '' };
  update(dir, ({ table, leads: L }) => {
    if (!leadsOf.candidates(table, key).includes(sup)) return;
    const e = L[key], lead = leadsOf.leadOf(table, L, key);
    if (e && e.pending && e.pending.to !== sup && lead !== sup) { out = { outcome: 'refused', reason: 'it is being handed over to another supervisor', lead }; return; }
    unmarkNew(table, [key]);
    if (lead === sup) { out = { outcome: 'lead', reason: '', lead }; return; }
    if (lead && liveness.alive(lead) && !liveness.gone(lead)) {
      L[key] = Object.assign({}, e, { pending: { to: sup, at: now, by } });
      out = { outcome: 'pending', reason: '', lead };
      return;
    }
    L[key] = { lead: sup, term: (e ? e.term : 0) + 1, at: now, why: by === 'panel' ? 'panel' : 'takeover', was: lead || (e ? e.lead : ''), intro: lead ? 'unhanded' : 'none' };
    if (e && e.tell) L[key].tell = e.tell;
    out = { outcome: 'lead', reason: '', lead };
  }, { now });
  return out;
}

/*
 * Moves the conversations in `list` from supervisor `from` to conversation `to`, which the user asked for in `from`
 * (src/relay.js checks that, and takes such a request only between Claude Code conversations): they go on `to`'s list,
 * ticked, and `to` leads each of them; they leave `from`'s list, and with "all" or "New conversations" on there they go
 * into "allSkip" or "newSkip", so that the switch does not add them again. `to` becomes a supervisor if it is not one,
 * which takes it off every list it was on (settle). `names` and `paths` give titles and plan files for `to`'s list, and
 * `title` is `to`'s own title. Only conversations `from` manages and leads, or that have no lead, are moved; each
 * result is { key, outcome: 'moved' | 'refused', reason }, and `label(id)` names a supervisor in a reason. When `to`'s
 * list is full, each conversation moved takes the place of the first one listed in `room` that is not being moved,
 * as in tick(). Returns { results, supervisor, unticked }, `supervisor` saying whether `to`
 * was a supervisor before and `unticked` listing the conversations that made room.
 *
 * With `auto`, `from` moves them without the user's request (src/relay.js checks the rest): only conversations in its
 * "byNew" move, and `to` must be a supervisor already. Their leads then record `reason`, which `to`'s first message to
 * each quotes (src/relay.js introLine).
 */
function transfer(dir, from, to, list, { names = {}, paths = {}, title = '', now = Date.now(), label = (id) => id, room, auto = false, reason = '' } = {}) {
  const results = [], unticked = [];
  let supervisor = false;
  update(dir, (state) => {
    const { table, leads: L } = state;
    results.length = 0;
    unticked.length = 0;
    supervisor = !!table[to];
    const f = table[from];
    const no = (key, reason) => results.push({ key, outcome: 'refused', reason });
    const t = table[to] || { manages: [], ticked: [], names: {}, paths: {}, at: now, all: false, allSkip: [], title: '',
      newSince: 0, newSkip: [], newBefore: [], allSince: 0, since: {}, byNew: [] };
    const moved = [], asked = [...new Set((Array.isArray(list) ? list : []).map(keys.managedId).filter(Boolean))];
    const makeRoom = () => {
      const gone = roomIn(t, room, asked.concat(from, to));
      if (!gone) return false;
      t.manages = t.manages.filter((x) => x !== gone);
      t.ticked = t.ticked.filter((x) => x !== gone);
      delete t.names[gone]; delete t.paths[gone]; delete t.since[gone];
      unticked.push(gone);
      return true;
    };
    for (const key of asked) {
      const lead = leadsOf.leadOf(table, L, key), e = L[key];
      if (to === from) no(key, 'the target is the supervisor they are on');
      else if (key === to) no(key, 'it is the conversation they are moved to');
      else if (key === from || table[key]) no(key, 'it is a supervisor');
      else if (!f || !manages(table, from, key)) no(key, 'it is not on this supervisor\'s list');
      else if (lead && lead !== from) no(key, `it is led by ${label(lead)}; this supervisor observes it`);
      else if (auto && !supervisor) no(key, `${label(to)} is not a supervisor, and a move without the user's request does not make one`);
      else if (auto && !(f.byNew || []).includes(key)) no(key, AUTO_REFUSED);
      else if (e && e.pending && e.pending.to !== to) no(key, `it is being handed over to ${label(e.pending.to)}`);
      else if (!t.manages.includes(key) && t.manages.length >= MAX_MANAGED && !makeRoom()) {
        no(key, `the list it is moved to has ${MAX_MANAGED} conversations already${Array.isArray(room) ? `, and ${ROOMLESS}` : ''}`);
      }
      else {
        moved.push(key);
        results.push({ key, outcome: 'moved', reason: '' });
        if (!t.manages.includes(key)) t.manages.push(key);
        if (!t.ticked.includes(key)) t.ticked.push(key);
        const n = typeof names[key] === 'string' && names[key] ? names[key] : f.names[key];
        if (n) t.names[key] = n.slice(0, MAX_NAME);
        const file = keys.planFileOk(key, paths[key]) ? paths[key] : f.paths[key];
        if (file) t.paths[key] = file;
        t.since[key] = now;
        t.allSkip = (t.allSkip || []).filter((x) => x !== key);
        t.newSkip = (t.newSkip || []).filter((x) => x !== key);
      }
    }
    if (!moved.length) return;
    if (title) t.title = String(title).slice(0, MAX_NAME);
    /* All stops covering the target by itself once it is a supervisor, and "New conversations" skips one that has been
       (former). */
    if (!supervisor) {
      for (const [h, s] of Object.entries(table)) {
        if (h === to) continue;
        s.manages = s.manages.filter((x) => x !== to);
        s.ticked = s.ticked.filter((x) => x !== to);
        delete s.names[to]; delete s.paths[to]; delete s.since[to];
      }
      unmarkNew(table, [to]);
      delete L[to];
    }
    table[to] = t;
    f.manages = f.manages.filter((x) => !moved.includes(x));
    f.ticked = f.ticked.filter((x) => !moved.includes(x));
    for (const x of moved) { delete f.names[x]; delete f.paths[x]; delete f.since[x]; }
    if (f.all) f.allSkip = [...new Set((f.allSkip || []).concat(moved))].slice(-MAX_MANAGED);
    if (f.newSince) f.newSkip = [...new Set((f.newSkip || []).concat(moved))].slice(-MAX_MANAGED);
    unmarkNew(table, moved);
    for (const h of Object.keys(table)) if (h !== to && !isSteward(table[h])) delete table[h];
    const why = auto ? reasonOf(reason) : '';
    for (const key of moved) {
      const e = L[key];
      L[key] = { lead: to, term: (e ? e.term : 0) + 1, at: now, why: 'handover', was: from, intro: auto ? 'auto' : 'moved' };
      if (auto && why) L[key].reason = why;
      if (e && e.tell) L[key].tell = e.tell;
    }
  }, { now });
  return { results: results.slice(), supervisor, unticked: unticked.slice() };
}

/* The refusal when the conversation is not in the supervisor's "byNew". */
const AUTO_REFUSED = 'it did not come to this supervisor through New conversations, or the user has ticked, unticked or moved it since, '
  + 'so it moves only when the user asks';
/* The reason given for a move without the user's request, collapsed to one line and cut to MAX_REASON characters, the
   same limit steward-relay.py --auto applies. */
const MAX_REASON = 500;
const reasonOf = (s) => [...String(s || '').replace(/\s+/g, ' ').trim()].slice(0, MAX_REASON).join('');

/* Takes the conversations in `list` out of the "byNew" of every supervisor in `table`, in place: the user chose where
   they belong, or they were moved once already. */
function unmarkNew(table, list) {
  const drop = new Set(list);
  for (const t of Object.values(table)) {
    if (t && Array.isArray(t.byNew) && t.byNew.some((x) => drop.has(x))) t.byNew = t.byNew.filter((x) => !drop.has(x));
  }
  return table;
}

/*
 * unmarkNew for one supervisor, `steward`, done on the file. It checks the cached table first and locks the file only
 * when one of `list` is in that supervisor's "byNew". Returns whether it wrote the file.
 */
function claim(dir, steward, list) {
  const id = keys.managedId(steward), want = (Array.isArray(list) ? list : []).map((k) => keys.managedId(k)).filter(Boolean);
  const t = id ? read(dir)[id] : null;
  if (!t || !want.some((k) => t.byNew.includes(k))) return false;
  return update(dir, ({ table }) => {
    const e = table[id];
    if (e) e.byNew = e.byNew.filter((x) => !want.includes(x));
  }).wrote;
}

/** The table, its leads and tickets as read, without writing. Frozen. */
function state(dir = planDir()) {
  return snapshot(dir).state;
}

/* The conversations that are or have been supervisors. */
function former(dir = planDir()) {
  return state(dir).former;
}

/** Writes the settled table back when it differs from what the file holds, and gives each managed conversation that
    has none a lead. Returns true when it wrote the file; only a window allowed to save the table calls it. It checks
    the cached copy of the file first and takes the lock only when there is something to write. */
function migrate(dir = planDir(), { now = Date.now() } = {}) {
  const d = snapshot(dir).d;
  if (!d || !updated(d, () => {}, { now, opened: {} }).wrote) return false;
  return update(dir, () => {}, { now }).wrote;
}

/* Whether the parsed file `d` keys an OpenCode conversation with the id not in use (src/source-ids.js). Every reader
   takes such a key as the one in use; the file is written again so that it holds only keys as this build writes them. */
function staleKeys(d) {
  const other = sourceIds.OPENCODE_IDS.find((id) => id !== sourceIds.opencodeId());
  return !!d && !!other && new RegExp(`["\\s]${other.replace(/[-]/g, '\\-')}:`).test(JSON.stringify(d));
}

/* Sources unknown to the builds that wrote tables older than version 5. */
const NEW_IN_5 = ['codex'];
/* Whether supervisor `steward` manages `id` in `table`: on its list, or by "all". A table read from a file older than
   version 5 (versioned) was written by such a build, so its "all" leaves out their conversations, as
   hooks/steward_table.py manages() reads it. */
function manages(table, steward, id) {
  const t = table[steward];
  if (!t) return false;
  if (t.manages.includes(id)) return true;
  const p = keys.isOther(id) ? keys.parse(id) : null;
  if (p && NEW_IN_5.includes(p.sourceId) && (Number.isInteger(table.version) ? table.version : VERSION) < 5) return false;
  return !!t.all && id !== steward && !table[id] && !(t.allSkip || []).includes(id);
}

/*
 * The supervisors that manage `key`, in table order; none when `key` is a supervisor, or another agent's conversation of a
 * source no supervisor can manage (keys.allowed). The relay sends that conversation's handoffs to one of them
 * (src/relay.js).
 */
function stewardsOf(table, key) {
  if (typeof key !== 'string' || !key || table[key]) return [];
  if (!keys.isClaude(key) && !keys.allowed(key)) return [];
  return Object.keys(table).filter((s) => manages(table, s, key));
}

/* `list` ordered by when the user last typed to each supervisor (`userAt(id)`, 0 when unknown), most recent first, and by
   key between supervisors with the same time. */
const byUser = (list, userAt) => list.map((s) => ({ s, at: Number(userAt(s)) || 0 }))
  .sort((a, b) => (b.at - a.at) || (a.s < b.s ? -1 : a.s > b.s ? 1 : 0)).map((x) => x.s);

/**
 * Sets what `steward` manages to `list`, with the titles in `names` and, for another agent's conversations, the plan
 * files in `paths`; a conversation missing from either keeps what the table had for it. `every` turns "all" on or off,
 * and `later` turns "New conversations" on or off; `before` gives the other agents' conversations listed when it is
 * turned on. Without them the settings stay. With "all" on, `ticked` lists the conversations in `list` that were ticked
 * by hand (by default, those ticked before); with it off, the whole list counts as ticked. `title` is the supervisor's own
 * title. Supervisors are left out of the list. An empty list removes the supervisor from the table unless a switch is on.
 */
/*
 * Takes the deleted conversations `gone` out of the table: a supervisor among them loses its entry, and each of them
 * leaves every list and skip list it is on. The leads of the conversations a deleted supervisor led are worked out
 * again.
 */
function forget(dir, gone, { now = Date.now() } = {}) {
  const drop = new Set((Array.isArray(gone) ? gone : []).map((k) => keys.managedId(k)).filter(Boolean));
  if (!drop.size) return { wrote: false };
  return update(dir, ({ table, leads: L }) => {
    for (const id of drop) delete table[id];
    for (const t of Object.values(table)) {
      t.manages = t.manages.filter((x) => !drop.has(x));
      t.ticked = t.ticked.filter((x) => !drop.has(x));
      for (const x of drop) { delete t.names[x]; delete t.paths[x]; delete t.since[x]; }
      t.allSkip = (t.allSkip || []).filter((x) => !drop.has(x));
      t.newSkip = (t.newSkip || []).filter((x) => !drop.has(x));
      t.byNew = (t.byNew || []).filter((x) => !drop.has(x));
    }
    for (const id of drop) delete L[id];
    for (const h of Object.keys(table)) if (!isSteward(table[h])) delete table[h];
  }, { now });
}

/* Replaces `from` with `to` on every list, for a conversation ticked under the wrong key (src/steward-view.js rekeyMisnamed). */
function rekey(dir, from, to, { now = Date.now() } = {}) {
  const a = keys.managedId(from), b = keys.managedId(to);
  if (!a || !b || a === b) return { wrote: false };
  return update(dir, ({ table, leads: L }) => {
    const swap = (list) => [...new Set((list || []).map((x) => (x === a ? b : x)))];
    for (const t of Object.values(table)) {
      if (!t.manages.includes(a) && !(t.allSkip || []).includes(a) && !(t.newSkip || []).includes(a)) continue;
      t.manages = swap(t.manages);
      t.ticked = swap(t.ticked);
      t.allSkip = swap(t.allSkip);
      t.newSkip = swap(t.newSkip);
      t.byNew = swap(t.byNew);
      for (const m of [t.names, t.paths, t.since]) {
        if (!m || !(a in m)) continue;
        if (!(b in m) && !(m === t.names && m[a] === a)) m[b] = m[a];
        delete m[a];
      }
    }
    if (L[a] && !L[b]) L[b] = L[a];
    delete L[a];
  }, { now });
}

function setManaged(steward, list, names = {}, { dir = planDir(), now = Date.now(), every, ticked, paths = {}, title, later, before, opened = '' } = {}) {
  const id = keys.managedId(steward);
  if (!id) return read(dir);
  const key = keys.managedId(opened);
  return update(dir, ({ table }) => setIn(table, id, list, names, { now, every, ticked, paths, title, later, before }),
    { now, opened: key ? { [key]: id } : {} }).table;
}

/* Why supervisor `t`'s list cannot take one more conversation, or ''. */
const fullReason = (t) => (t && t.manages.length >= MAX_MANAGED
  ? `this supervisor's list is full at ${MAX_MANAGED} conversations` : '');

/*
 * Ticks `key` for supervisor `steward`, as setManaged would with `key` added to its list, but decides from the table
 * read under the lock: a caller that read the list earlier and passed it whole to setManaged would drop what another
 * window ticked in between. `names`, `paths` and `title` are as for setManaged; `opened` records that `steward` has
 * just opened `key`, so that `steward` leads it when nobody else does. `byNew` is set only by "New conversations"
 * (src/steward-view.js syncEvery): `key` then goes into "byNew" too.
 *
 * `room` lists the conversations that may give up their place, the longest idle first; src/steward-view.js works it
 * out from what the windows show (roomOf). When the list holds MAX_MANAGED conversations, the first of them still on
 * it in the table read under the lock leaves it, with the same effects as an untick in the panel, and `key` takes its
 * place in the same write. It does not go into "newSkip", which holds the conversations the user unticked: one that
 * only made room is taken in again by "New conversations" when it is open in a window again, and the user's own
 * unticks are not pushed out of that list.
 *
 * Returns { outcome, reason, unticked }: 'ticked', with `unticked` the key that made room or ''; 'already' (on the list
 * before); 'full' (the list is full and none of `room` is still on it, so nothing was written); or 'refused'.
 */
function tick(dir, steward, key, { names = {}, paths = {}, title, now = Date.now(), opened = false, room, byNew = false } = {}) {
  const id = keys.managedId(steward), k = keys.managedId(key);
  let out = { outcome: 'refused', reason: 'that is not a conversation', unticked: '' };
  if (!id || !k) return out;
  const after = update(dir, ({ table }) => {
    const t = table[id];
    out = { outcome: 'refused', reason: '', unticked: '' };
    if (!t) out.reason = 'this conversation is not a supervisor';
    else if (k === id) out.reason = 'a supervisor does not manage itself';
    else if (table[k]) out.reason = 'it is a supervisor, so no supervisor can manage it';
    else if (t.manages.includes(k)) out.outcome = 'already';
    else {
      const gone = fullReason(t) ? roomIn(t, room, [k]) : '';
      if (fullReason(t) && !gone) {
        out.outcome = 'full';
        out.reason = fullReason(t) + (Array.isArray(room) ? `, and ${ROOMLESS}` : '');
        return undefined;
      }
      Object.assign(out, { outcome: 'ticked', unticked: gone });
      const all = setIn(table, id, t.manages.filter((x) => x !== gone).concat(k), names, { now, ticked: t.ticked.filter((x) => x !== gone).concat(k), paths, title });
      if (gone && all[id]) all[id].newSkip = all[id].newSkip.filter((x) => x !== gone);
      if (byNew && all[id] && all[id].manages.includes(k) && !all[id].byNew.includes(k)) all[id].byNew.push(k);
      return all;
    }
    return undefined;
  }, { now, opened: opened ? { [k]: id } : {} });
  if (out.outcome === 'ticked' && !(after.table[id] && after.table[id].manages.includes(k))) {
    out = { outcome: 'refused', reason: 'the supervisors table did not keep it', unticked: '' };
  }
  return out;
}

/* The reason given when no conversation on a full list can make room (src/steward-view.js roomOf). */
const ROOMLESS = 'none of them can make room: each is in use (open in a VS Code window, at work or waiting for the user), '
  + 'was put on the list in the last hour, or is another agent\'s closed conversation';
/* The first conversation of `room` that is on supervisor `t`'s list and not among `keep`, or ''. */
const roomIn = (t, room, keep = []) => (Array.isArray(room) ? room.map((x) => keys.managedId(x))
  .find((x) => x && !keep.includes(x) && t.manages.includes(x)) : '') || '';

/* Applies setManaged's change to `all`, the settled table, and returns it. A conversation another supervisor manages
   is not made a supervisor: it has to come off that list first, by being unticked there or by having conversations
   moved to it (transfer). */
function setIn(all, id, list, names, { now, every, ticked, paths, title, later, before }) {
  const was = all[id];
  if (!was && stewardsOf(all, id).length) return all;
  const keepAll = typeof every === 'boolean' ? every : !!(was && was.all);
  const since = later === true ? (was && was.newSince) || now : later === false ? 0 : (was ? was.newSince : 0);
  const own = keepAll ? new Set(Array.isArray(ticked) ? ids(ticked, id) : was ? was.ticked : []) : null;
  const manages = ids(list, id).filter((m) => !all[m]);
  let skip = [], seen = [];
  if (since) {
    const same = was && was.newSince === since ? was : null;
    skip = same ? same.newSkip.slice() : [];
    for (const m of same ? same.manages : []) if (!manages.includes(m) && !skip.includes(m)) skip.push(m);
    skip = skip.filter((m) => !manages.includes(m)).slice(-MAX_MANAGED);
    seen = same ? same.newBefore : ids(before, id);
  }
  if (manages.length || keepAll || since) {
    const kept = {}, files = {};
    for (const m of manages) {
      const t = names && typeof names[m] === 'string' ? names[m] : was && was.names[m];
      if (typeof t === 'string' && t) kept[m] = t.slice(0, MAX_NAME);
      const f = paths && keys.planFileOk(m, paths[m]) ? paths[m] : was && was.paths[m];
      if (f) files[m] = f;
    }
    const own_ = typeof title === 'string' && title ? title.slice(0, MAX_NAME) : (was && was.title) || '';
    const began = {};
    for (const m of manages) began[m] = (was && was.since && was.since[m]) || now;
    const allSince = keepAll ? (was && was.all && was.allSince) || now : 0;
    /* "allSkip" lasts while "all" stays on; a conversation put back on the list leaves it. */
    const allSkip = keepAll && was && was.all ? (was.allSkip || []).filter((m) => !manages.includes(m)) : [];
    const byNew = was ? (was.byNew || []).filter((m) => manages.includes(m)) : [];
    all[id] = { manages, ticked: own ? manages.filter((m) => own.has(m)) : manages, names: kept, paths: files, at: now, all: keepAll, allSkip,
      title: own_, newSince: since, newSkip: skip, newBefore: seen, allSince, since: began, byNew };
  } else delete all[id];
  return all;
}

/** Refreshes the saved titles, including the supervisors' own. It compares them with the cached table first and locks
    the file only when one differs. */
function rename(names, { dir = planDir() } = {}) {
  const retitle = (all, apply) => {
    let changed = false;
    for (const [id, v] of Object.entries(all)) {
      for (const m of v.manages) {
        const t = typeof names[m] === 'string' ? names[m].slice(0, MAX_NAME) : '';
        if (t && v.names[m] !== t) { if (apply) v.names[m] = t; changed = true; }
      }
      const own = typeof names[id] === 'string' ? names[id].slice(0, MAX_NAME) : '';
      if (own && own !== id && v.title !== own) { if (apply) v.title = own; changed = true; }
    }
    return changed;
  };
  if (!retitle(read(dir), false)) return false;
  let changed = false;
  update(dir, ({ table: all }) => { changed = retitle(all, true); });
  return changed;
}

/*
 * The line a supervisor's message to a conversation starts with, and the supervisor it names. The managed conversation reads
 * it to know which supervisor the message is from (hooks/steward.py says so each turn), and the relay reads it in that
 * conversation's transcript to find the supervisor that started a turn. Its form is Agent Plus's (docs/protocol.md, "The
 * supervisor's first line"). src/supervisor-line.js, copied from Agent Plus, writes and reads it here and in the page.
 * The parentheses hold the supervisor's key (src/steward-keys.js), and one that says "steward", as earlier builds wrote
 * it, is read too. The title loses every mark (src/title-marks.js) there, whatever the caller passed: a stored title
 * can still carry one that an older build wrote into it.
 */
const FROM_HEAD = supervisorLine.HEAD;
const FROM_START = /^\s*Sent by the (?:supervisor|steward) /i;
const fromLine = (steward, title) => supervisorLine.firstLine({ title, key: steward });
/* { steward, title } named by the first line of `text`, or null. */
function senderOf(text) {
  const p = supervisorLine.senderOf(String(text || ''));
  return p ? { steward: p.key, title: p.title } : null;
}
const withFrom = (steward, title, text) => fromLine(steward, title) + '\n' + text;
/* `text` after the line a supervisor's message starts with, or `text` itself when it does not start with one; '' when it
   is that line alone or is cut short inside it. Claude Code titles a conversation with its first message until it has
   a better title, so one a supervisor started is titled with that line and the words after it on the same line. */
const TAIL = ')' + supervisorLine.TAIL;
function withoutFrom(text) {
  const s = String(text || '');
  if (!FROM_START.test(s)) return s;
  const body = supervisorLine.bodyOf(s);
  if (body !== s) return body.replace(/^\s+/, '');
  const lead = s.length - s.replace(/^\s+/, '').length, low = s.toLowerCase();
  for (let i = low.indexOf(TAIL, lead); i >= 0; i = low.indexOf(TAIL, i + 1)) {
    if (supervisorLine.parse(s.slice(lead, i + TAIL.length))) return s.slice(i + TAIL.length).replace(/^\s+/, '');
  }
  return '';
}
/* When the first line is too wide, the cut backs out of a word to the last space or wide character, unless that leaves
   under half the width. */
const ELLIPSIS = '\u2026';
function titleOfWords(text) {
  const line = (withoutFrom(text).split(/\r?\n/).find((l) => l.trim()) || '').replace(/\s+/g, ' ').trim();
  if (textWidth.width(line) <= titleRecord.MAX_WIDTH) return line;
  const room = titleRecord.MAX_WIDTH - textWidth.width(ELLIPSIS), chars = [...line];
  let n = 0, w = 0;
  while (n < chars.length && w + textWidth.width(chars[n]) <= room) w += textWidth.width(chars[n++]);
  const narrow = (ch) => !/\s/.test(ch) && textWidth.width(ch) === 1;
  let k = n;
  while (k > 0 && narrow(chars[k - 1]) && narrow(chars[k])) k--;
  if (textWidth.width(chars.slice(0, k).join('')) * 2 < room) k = n;
  return chars.slice(0, k).join('').replace(/[\s,.;:\uff0c\u3002\uff1b\uff1a\u3001]+$/u, '') + ELLIPSIS;
}

/* Records of typed text are kept under this hash, which ignores whitespace as the transcript check (src/sent-check.js)
   does when it compares a message. */
const textHash = (text) => crypto.createHash('sha256').update(String(text || '').replace(/[\s\u200b]+/g, ''), 'utf8').digest('hex');

/* Notices from earlier builds begin with "Steward notice". */
const NOTICE_HEAD = 'Supervisor notice from Claude Code Plus';
/* OpenCode Agent Plus sends its own supervisor notices into the lead's conversation, under its own name. */
const NOTICE = /^(?:Supervisor|Steward) notice from (Claude Code Plus|OpenCode Agent Plus)/i;
const isNotice = (text) => NOTICE.test(String(text || ''));
/** The extension a notice says it is from, or '' when `text` is not a notice. */
const noticeFrom = (text) => {
  const m = NOTICE.exec(String(text || ''));
  return !m ? '' : /^opencode/i.test(m[1]) ? 'OpenCode Agent Plus' : 'Claude Code Plus';
};

/*
 * The notices a supervisor is sent when one of its conversations stops: a turn that ended, or a conversation that started
 * waiting for the user. `before` and `after` map a session id to its state in the Conversations view's words
 * (working, background, prompt, unread, idle). A turn that leaves background work running counts as ended: a
 * conversation that keeps such work for hours would otherwise report none of its turns. One that had only background
 * work left stops again when that work ends. A conversation seen for the first time sends nothing.
 */
function changes(before, after, manages) {
  const out = [];
  for (const id of manages) {
    const was = before.get(id), now = after.get(id);
    if (was === undefined || now === undefined || was === now) continue;
    if (now === 'prompt') out.push({ id, what: 'waiting' });
    else if (was === 'working' && (now === 'idle' || now === 'unread' || now === 'background')) out.push({ id, what: 'done' });
    else if (was === 'background' && (now === 'idle' || now === 'unread')) out.push({ id, what: 'done' });
  }
  return out;
}

function stopLine(procs) {
  const p = duplicates.oldOne(procs);
  if (p) return `The Stop the old process button in the Supervisor panel stops pid ${p.pid}, and so does kill ${p.pid}.`;
  return 'They run copies kept in different folders, and no copy is far enough behind the others to count as stale, so the '
    + 'Supervisor panel offers no button to stop one; the user closes the tab of the process that should stop.';
}

/*
 * The notice text, which opens by saying it is from this extension and not from the user. `details` gives, by session
 * id, { state, doing, asks, waitingOn, held }: carrying them saves the supervisor a tool call per conversation, and
 * each call makes it read its whole context again. `asks` holds only questions no supervisor has been given. `held`
 * lists { text, steward, title } for a question or a wait another supervisor of the conversation was given, so that the
 * user is asked once. On an "ended" entry of `list`, `why` is the notice's words for the work that stopped; on an
 * "answered" one, `questions` are those the supervisor was told of and the conversation no longer asks. A "stalled"
 * entry has `since`, when its turn ended, `now`, and `rows`, its plan rows in progress as { num, title }. An
 * "unwatched" entry has `row`, a plan row waiting on something outside the conversation as { num, title, waitingOn,
 * note }, `since`, `now`, `told`, when its lead was first told of it (0 for this first notice), and `last`, true for
 * the last notice of that row. A "typed" entry has `said`, the first line of what the user typed in the conversation,
 * and `status` ({ doing, progress, next } from its plan's brief) or `reply`, the first lines of its reply; a "done"
 * entry may have either of those two. A "closed"
 * entry has `rows`, the top-level plan rows closed in turns that neither a supervisor nor the user started, as { num,
 * title, state }. With `tools`, the notice is worded for another agent's supervisor, which has the supervise_* tools
 * in place of the scripts.
 */
const clockOf = (ms) => new Date(ms).toISOString().slice(11, 16) + ' UTC';
/* What an "unwatched" row waits on, as its notice says it. */
const WAITS_ON = { build: 'the build', someone: 'someone else', other: 'something outside the conversation' };
const hoursAgo = (ms) => { const h = Math.max(1, Math.round(ms / 3600000)); return h === 1 ? '1 hour' : `${h} hours`; };
const ROW_TITLE = 120;
/* Said once after the "unwatched" lines of a notice; the lines themselves give only the facts. */
const UNWATCHED_WAYS = 'For each of these: if a command can tell when the wait is over, ask the conversation to start one background '
  + 'command that exits then, so that its end wakes the conversation; if none can, ask it to check once now; if the row waits for a '
  + 'person to act, leave it.';
const turnLines = (c) => (c.status ? `\n  Its plan says: ${['doing', 'progress', 'next'].filter((k) => c.status[k]).map((k) => `${k}: ${c.status[k]}`).join('; ')}`
  : c.reply && c.reply.length ? `\n  Its reply began: ${c.reply.map((l) => `"${l}"`).join(' / ')}` : '');
function noticeText(list, names, details = {}, { tools = false } = {}) {
  const said = new Set();
  const line = (c) => {
    const name = names[c.id] ? `"${names[c.id]}"` : 'a conversation';
    const d = details[c.id];
    const head = c.what === 'waiting' ? `- ${name} (${c.id}) is waiting for the user.`
      : c.what === 'ended' ? `- ${name} (${c.id}): its ${c.why}.`
        : c.what === 'twice' ? `- ${name} (${c.id}) is run by ${c.procs.length} processes at once: `
          + `${c.procs.map(duplicates.describe).join('; ')}. ${stopLine(c.procs)}`
          : c.what === 'stopped' ? `- ${name} (${c.id}): Claude Code Plus stopped its process ${duplicates.describe(c.stop)}, `
            + `${c.stop.how === 'auto' ? 'as it was idle and its window was gone' : 'from the Stop the old process button'}.`
            : c.what === 'answered' ? `- ${name} (${c.id}) no longer asks the user ${c.questions.length === 1 ? 'this question' : 'these questions'}, `
              + `which you were told of: ${c.questions.map((q) => `"${q}"`).join(', ')}. The user may have answered in the conversation, or the `
              + `conversation took ${c.questions.length === 1 ? 'it' : 'them'} back; do not pass ${c.questions.length === 1 ? 'it' : 'them'} on again.`
              : c.what === 'stalled' ? `- ${name} (${c.id}) has been stopped for ${Math.max(1, Math.round((c.now - c.since) / 60000))} minutes, `
                + `since ${clockOf(c.since)}, with rows of its plan still in progress: `
                + `${c.rows.map((r) => `${r.num} "${String(r.title || '').slice(0, ROW_TITLE)}"`).join('; ')}. Its turn has ended, `
                + 'it is not waiting for the user and runs no background work; see whether it is stuck.'
                : c.what === 'unwatched' ? (c.told
                  ? `- ${name} (${c.id}) is still idle, since ${clockOf(c.since)}, and row ${c.row.num} "${String(c.row.title || '').slice(0, ROW_TITLE)}" `
                    + `still waits on ${WAITS_ON[c.row.waitingOn] || WAITS_ON.other} with nothing of its own running for it; you were told `
                    + `${hoursAgo(c.now - c.told)} ago.`
                    + (c.last ? ' This is the last notice about this row.' : '')
                  : `- ${name} (${c.id}) has been idle for ${Math.max(1, Math.round((c.now - c.since) / 60000))} minutes, since ${clockOf(c.since)}, `
                    + `and row ${c.row.num} of its plan, "${String(c.row.title || '').slice(0, ROW_TITLE)}", waits on ${WAITS_ON[c.row.waitingOn] || WAITS_ON.other}`
                    + `${c.row.note ? `: "${c.row.note}"` : ''}. It runs no background command, claude --bg or claude -p job, helper, scheduled prompt `
                    + 'or alarm that would wake it.')
                : c.what === 'typed' ? `- ${name} (${c.id}) finished a turn the user started by typing in it directly, not through you: "${c.said}".`
                  + turnLines(c)
                  : c.what === 'closed' ? `- ${name} (${c.id}) closed ${c.rows.length === 1 ? 'a top-level row' : `${c.rows.length} top-level rows`} `
                    + 'of its plan while woken by something other than you or the user, such as its background work or a subagent: '
                    + `${c.rows.map((r) => `${r.num} "${String(r.title || '').slice(0, ROW_TITLE)}" (${r.state})`).join('; ')}.`
                    : c.what === 'unwoken' ? `- ${name} (${c.id}): its background work has ended and no turn has run since, so it has not seen how that work ended.`
                      : `- ${name} (${c.id}) finished its turn.` + turnLines(c);
    if (!d || said.has(c.id)) return head;
    said.add(c.id);
    const more = [`  Now: ${d.state}${d.doing && d.doing.length ? '; doing: ' + d.doing.join(' · ') : ''}`];
    if (d.waitingOn) more.push(`  Waiting on ${d.waitingOn}`);
    for (const q of d.asks || []) more.push(`  Question for the user: ${q}`);
    for (const h of d.held || []) {
      more.push(`  Already given to the supervisor ${h.title ? `"${h.title}" ` : ''}(${h.steward}), which asks the user: ${h.text}`);
    }
    return [head].concat(more).join('\n');
  };
  return NOTICE_HEAD + ', not a message from the user. Conversations you manage changed:\n'
    + list.map(line).join('\n')
    + (list.some((c) => c.what === 'unwatched') ? `\n${UNWATCHED_WAYS}` : '')
    /* A supervisor of another agent peeks with its supervise_peek tool, and its agent hides no [[quiet]]. */
    + (tools ? '\nRead one with supervise_peek only if you need its latest reply. If none of it needs the user, reply with a single dash.'
      : '\nRead one with the supervisor skill\'s steward-peek.py only if you need its latest reply. If none of it needs the'
      + ' user, reply with exactly [[quiet]] or a single dash.');
}

/*
 * Posts `text` to a session's inbox socket, which Claude Code documents for scripts posting into a session
 * (https://code.claude.com/docs/en/cross-session-messaging.md, "The session's inbox socket"). The line it reads is not
 * documented; this is the shape Claude Code 2.1.322 takes (test/against-latest.js checks the newest release still does).
 * An idle session starts a turn with it. Not on native Windows, where a connection must first authenticate with a token
 * only the session itself holds.
 */
function post(address, text, { from = 'claude-code-plus', timeoutMs = POST_TIMEOUT_MS, platform = process.platform } = {}) {
  return new Promise((resolve) => {
    if (platform === 'win32' || typeof address !== 'string' || !address) { resolve(false); return; }
    const where = address.startsWith('uds:') ? address.slice(4) : address;
    let done = false;
    const finish = (ok) => { if (!done) { done = true; resolve(ok); } };
    let sock;
    try { sock = net.connect(where); } catch (_) { finish(false); return; }
    const timer = setTimeout(() => { try { sock.destroy(); } catch (_) { /* gone */ } finish(false); }, timeoutMs);
    sock.on('error', () => { clearTimeout(timer); finish(false); });
    sock.on('connect', () => {
      sock.end(JSON.stringify({ type: 'user', message: { content: text }, from }) + '\n', () => { clearTimeout(timer); finish(true); });
    });
  });
}

module.exports = { FROM_HEAD, read, state, former, forget, rekey, update, takeLead, transfer, claim, unmarkNew, AUTO_REFUSED, setManaged, tick, fullReason, ROOMLESS, rename, migrate, newer, settle, entriesOf, isSteward, manages, stewardsOf, byUser, changes,
  noticeText, post, setLiveness, onLeadChange, NOTICE_HEAD, isNotice, noticeFrom, fromLine, senderOf, withFrom, withoutFrom, titleOfWords, textHash, FILE,
  VERSION, MAX_MANAGED, HAND_OVER_MS, TICKET_MS };
