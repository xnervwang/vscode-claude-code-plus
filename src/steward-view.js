// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * The Supervisor panel, in VS Code's bottom panel. It is about the conversation in the active Claude Code panel: it lists
 * every other Claude Code conversation open in a VS Code window on this machine, grouped by window, then the open
 * conversations of the other agents the supervisor manages (keys.OTHER_SOURCES), one group per agent, and the ticked rows
 * are what that conversation manages (src/stewards.js). A conversation open in no window is not listed, since a
 * supervisor has no way to reach it; ticked ones among them are counted, with a button to untick them. A list holds at
 * most MAX_MANAGED conversations. A conversation ticked or added to a full one takes the place of the
 * one idle longest among those not in use (roomOf); when all of them are in use, a line in the panel says so.
 *
 * Of the supervisors that manage a conversation one leads it, and only the lead acts on it; the others observe it
 * (src/steward-leads.js). Each row the supervisor in front manages says whether that supervisor leads or observes it.
 * A row it observes has a button that makes it the lead once the user confirms. With a managed conversation in front,
 * a line names its lead and its observers.
 *
 * The Claude Code candidates are the conversations `claude agents --json` reports, less `claude --bg` sessions and
 * `claude -p` workers, which belong to the conversation that started them; and the stopped conversations whose plans
 * still have open rows, as Agent Plus's Conversations view shows them. The other agents' come from Agent Plus
 * (src/steward-core.js), which lists only the open ones and does not say in which window; their states are read from
 * Agent Plus's attention files (src/agent-states.js). The managed ones come first, with what each is doing, how
 * many questions it has for the user, and when it was last active.
 *
 * The same pass tells a supervisor when one of its conversations stops (src/stewards.js changes), by a line posted to the
 * supervisor's inbox socket. Only the window that has the supervisor conversation open sends it.
 */
const fs = require('fs');
const path = require('path');
const stewards = require('./stewards');
const leadsMod = require('./steward-leads');
const relay = require('./relay');
const watch = require('./steward-watch');
const duplicates = require('./duplicates');
const waiting = require('./waiting');
const conversations = require('./conversations');
const planNames = require('./plan-names');
const bgSessions = require('./bgsessions');
const { planQuestions } = require('./folders');
const { writeAtomic, SESSION, transcriptOf } = require('./claude-files');
const { liveRecords, readState } = require('./background');
const { OPEN_STATES, readPlanAt } = require('./workplan');
const activity = require('./activity');
const keys = require('./steward-keys');
const agentStates = require('./agent-states');
const stewardCore = require('./steward-core');
const titleMarks = require('./title-marks');
const { GREEN, RED } = require('./tabdot');
const envelope = require('./envelope');
const windowEntries = require('./window-entries');
const noticeTime = require('./notice-time');
const { withEnd } = require('./notice-end');

const VIEW = 'claudeCodePlus.steward';
/* How often the list and the notices are refreshed. `claude agents --json` is asked at most every half minute
   (freshAgents in src/claude-source.js), so most passes only reread plans. */
const REFRESH_MS = 5000;
/* What the header calls the conversation in front while it has no title yet. */
const UNTITLED_FRONT = 'this new conversation';
/* '' when no conversation is in front. A conversation just opened has no title, nor a first message in its transcript,
   until a moment after its first message is sent, and the title it is given meanwhile is its session id. */
const frontTitle = (known, front) => (front && String(known || '').trim().toLowerCase() === String(front).toLowerCase() ? '' : known || '');
const NOTICE_GAP_MS = 60000;
/* How long a conversation managed under "All, including new ones" may be out of every window before it leaves the
   list (syncEvery). */
const GONE_MS = 10 * 60000;
const ROOM_MS = 60000;
/* Whether the newer notice entry x supersedes c. For a conversation's state only the newest change is kept; each ended
   job and each stopped process is kept; for the processes running a conversation and for the questions it no longer
   asks, the newest. */
const STATE_KINDS = new Set(['done', 'waiting', 'unwoken']);
/* Of these the newest is kept. A typed-turn notice replaces the plain notice of the turn that ended. A newer notice of
   closed rows lists every row the older one did, as the record of them moves on only once a notice is sent. */
const NEWEST_KINDS = new Set(['twice', 'answered', 'stalled', 'typed', 'closed']);
/* For an unwatched row, a newer notice of the same row replaces the older one. */
const replaces = (x, c) => x.id === c.id && (STATE_KINDS.has(c.what) ? STATE_KINDS.has(x.what) || x.what === 'typed'
  : x.what === c.what && (NEWEST_KINDS.has(c.what)
    || (c.what === 'ended' ? x.why === c.why : c.what === 'unwatched' ? x.row.num === c.row.num : x.stop.pid === c.stop.pid)));
/* How often the background work of the conversations a supervisor manages is looked at. */
const WORK_CHECK_MS = 15000;
/*
 * How long a led conversation may stay stopped before its lead is told, while its plan has rows in
 * progress and it waits for nothing: not for the user, not for background work, not for an alarm of its own. A turn
 * that pauses between two steps goes on within seconds, so one stopped this long with work in progress has most
 * likely stopped for good, and its lead still hears of it well within the hour.
 */
const STALL_MS = 20 * 60000;
/* The rows in progress a stall notice names, and how much of the user's words a typed-turn notice quotes. */
const MAX_STALL_ROWS = 5;
/*
 * When a led conversation has a plan row waiting on something outside it (WAITING_OUTSIDE) and has been stopped
 * UNWATCHED_MS with nothing of its own watching for that (unwatchedOf), its lead is told. The lead can then have the
 * conversation start a command that exits when the wait is over, which wakes it by itself rather than through a timer
 * of its own or the lead's. In case no command can watch for it, the lead is reminded once at each of
 * UNWATCHED_AGAIN_MS after the first notice, as soon as the conversation has been stopped UNWATCHED_MS and the row
 * still waits unwatched. The reminders end after the last of these, or when something starts to watch or the row stops
 * waiting. The conversation's own turns in between do not restart them, so a lead that has it look once is not told
 * every half hour.
 */
const UNWATCHED_MS = 30 * 60000;
const UNWATCHED_AGAIN_MS = [60, 120, 240].map((m) => m * 60000);
const WAITING_OUTSIDE = new Set(['build', 'other', 'someone']);
const MAX_WAIT_ROWS = 5;
const MAX_NOTE = 300;
const MAX_SAID = 200;
/* The lead hears of a message the user typed in a managed conversation only within this long after it was typed. The
   end of its turn is looked for every WORK_CHECK_MS. */
const TYPED_RECENT_MS = 30 * 60000;
/* <plan dir>/windows/<pid>.json: what each window shows (src/window-entries.js). */
const WINDOWS_DIR = windowEntries.WINDOWS_DIR;
/* <plan dir>/windows/<pid>.open.json asks window <pid> to show a conversation. Requests older than OPEN_FRESH_MS are
   ignored, so a window that was busy or closing does not act on one much later. */
const OPEN_SUFFIX = '.open.json';
const OPEN_FRESH_MS = 30000;
const ENTRY_NAME = /^\d+\.json$/;
const MAX_DOING = 2;
/* The questions a notice quotes for each conversation, and how much of each. */
const MAX_ASKS = 3;
const MAX_ASK = 300;

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
/* Agent Plus's page helpers (src/page/03-kit.js). The page uses their hover label to say why a control is greyed, since
   VS Code draws a webview's own title tooltips outside the page, slowly and not over a disabled control. */
const KIT = fs.readFileSync(path.join(__dirname, 'page', '03-kit.js'), 'utf8');

/* The titles of a plan's rows in progress, depth first. */
function doingRows(nodes, out = []) {
  for (const n of nodes || []) {
    if (out.length >= MAX_DOING) break;
    if (n.state === 'doing') out.push(n.title);
    doingRows(n.children, out);
  }
  return out.slice(0, MAX_DOING);
}

/* A plan's rows in progress as { num, title }, depth first, numbered as the plan's tools number them. */
function doingList(nodes, prefix = '', out = []) {
  (nodes || []).forEach((n, i) => {
    if (out.length >= MAX_STALL_ROWS || !n) return;
    const num = (prefix ? prefix + '.' : '') + (i + 1);
    if (n.state === 'doing') out.push({ num, title: String(n.title || '') });
    doingList(n.children, num, out);
  });
  return out;
}

/* A plan's rows waiting on something outside the conversation as { num, title, waitingOn, note }, depth first. */
function waitingOutside(nodes, prefix = '', out = []) {
  (nodes || []).forEach((n, i) => {
    if (out.length >= MAX_WAIT_ROWS || !n) return;
    const num = (prefix ? prefix + '.' : '') + (i + 1);
    if (n.state === 'waiting' && WAITING_OUTSIDE.has(n.waitingOn)) {
      out.push({ num, title: String(n.title || ''), waitingOn: n.waitingOn, note: String(n.note || '').replace(/\s+/g, ' ').trim().slice(0, MAX_NOTE) });
    }
    waitingOutside(n.children, num, out);
  });
  return out;
}

/* The status part of a plan's brief ({ doing, progress, next }) and when it was written, or null. */
function briefStatus(plan) {
  const b = plan && plan.brief, st = b && b.status;
  if (!st || typeof st !== 'object') return null;
  const out = {};
  for (const k of ['doing', 'progress', 'next']) if (typeof st[k] === 'string' && st[k].trim()) out[k] = st[k].replace(/\s+/g, ' ').trim().slice(0, MAX_SAID);
  return Object.keys(out).length ? { status: out, at: Date.parse(b.statusAt) || 0 } : null;
}

/* A conversation's state for the panel and the notices, from what it is doing (src/activity.js) and whether it has a
   reply not read yet. Without deps.activity, from Claude Code's states alone. */
const STATE_OF = { waiting: 'prompt', working: 'working', background: 'background' };
function rowState(s, live, unread, deps) {
  let act;
  try { act = typeof deps.activity === 'function' ? deps.activity(s.sessionId) : ''; } catch (_) { act = ''; }
  if (!act) {
    const st = conversations.stateOf(s, live, unread);
    act = st === 'prompt' ? 'waiting' : st === 'working' ? 'working' : 'stopped';
  }
  const unseen = !!(unread && unread.has(s.sessionId));
  let question = false;
  try { question = typeof deps.question === 'function' && act !== 'working' && act !== 'waiting' && deps.question(s.sessionId) === true; } catch (_) { question = false; }
  return { state: STATE_OF[act] || (unseen ? 'unread' : 'idle'), dot: activity.dotOf(act, question), unseen };
}

/*
 * Every conversation the panel can list, by key (src/steward-keys.js): { sessionId, title, cwd, state, dot, unseen,
 * running, lastActiveAt, doing, questions }, with the key as sessionId, and for another agent's conversation also
 * sourceId, label and waitingFor. `deps` are those of create() below, with others() for the other agents'
 * conversations (src/steward-core.js) and otherStates() for what they are doing (src/agent-states.js).
 */
function gather(records, deps) {
  const all = records ? waiting.merge(records) : new Map();
  const live = deps.live(), unread = deps.unread();
  /* `claude agents` lists a conversation opened in a tab here only when it is next read, up to half a minute later.
     Until then the tab stands in for it, as in Agent Plus's Conversations view (src/claude-source.js). */
  const folder = (deps.windowFolders && deps.windowFolders()[0]) || '';
  const holds = (id) => typeof deps.shownHere === 'function' && deps.shownHere(id) === true;
  for (const [id, s] of conversations.shownUnlisted(all, live, holds, { transcriptOf: deps.transcriptOf, folder })) all.set(id, s);
  const twice = (deps.duplicates && deps.duplicates()) || new Map();
  const running = new Map();
  for (const [id, s] of all) {
    if (s.kind === 'background' || !s.cwd || deps.isBackground(id, s.cwd)) continue;
    running.set(id, s);
  }
  const roots = [...new Set([...running.values()].map((s) => path.parse(s.cwd).root).concat(path.parse(deps.home).root))];
  const stopped = deps.stoppedOf ? deps.stoppedOf(records, roots, new Set(all.keys()))
    : conversations.stoppedWithOpenRows(roots, new Set(all.keys()), { dir: deps.dir, readPlan: deps.readPlan });
  const out = new Map();
  const add = (s, on) => {
    const plan = deps.readPlan(s.sessionId);
    const nodes = plan && plan.nodes;
    const qs = planQuestions(nodes);
    const now = on ? rowState(s, live, unread, deps) : { state: 'idle', dot: '', unseen: !!(unread && unread.has(s.sessionId)) };
    out.set(s.sessionId, {
      sessionId: s.sessionId,
      title: titleMarks.withoutMarks(conversations.claudeTitle(s, deps.titles(s), () => plan)) || s.sessionId,
      cwd: s.cwd,
      state: now.state,
      dot: now.dot,
      unseen: now.unseen,
      running: on,
      processes: on && twice.get(s.sessionId) ? twice.get(s.sessionId).slice() : [],
      lastActiveAt: deps.since(s) || 0,
      doing: doingRows(nodes),
      doingAt: doingList(nodes),
      waitsAt: waitingOutside(nodes),
      brief: briefStatus(plan),
      questions: qs.length,
      asks: qs.slice(0, MAX_ASKS).map((q) => String(q.question || '').slice(0, MAX_ASK)),
      askRows: qs.map((q) => q.num + '\n' + String(q.question || '').slice(0, MAX_ASK)),
    });
  };
  for (const s of running.values()) add(s, true);
  /* stoppedOf in create() below keeps the stopped list while `claude agents` gives the same records, so it can still
     hold a conversation now listed as running because a tab here shows it. */
  for (const s of stopped.values()) if (!running.has(s.sessionId)) add(s, false);
  const listed = deps.others ? deps.others() : [];
  const states = listed.length && deps.otherStates ? deps.otherStates() : new Map();
  for (const o of listed) {
    const plan = deps.readPlan(o.key), qs = planQuestions(plan && plan.nodes), st = states.get(o.key);
    // One in no attention file is stopped with its reply read, or its window writes none.
    const act = st ? st.activity : 'stopped', unseen = !!(st && st.unseen);
    out.set(o.key, { sessionId: o.key, sourceId: o.sourceId, label: o.label, title: o.title, cwd: o.cwd, supervises: o.supervises === true,
      state: STATE_OF[act] || (unseen ? 'unread' : 'idle'), dot: activity.dotOf(act, false), unseen, running: true, processes: [],
      lastActiveAt: o.lastActiveAt, doing: doingRows(plan && plan.nodes), doingAt: doingList(plan && plan.nodes), brief: briefStatus(plan), questions: qs.length,
      asks: qs.slice(0, MAX_ASKS).map((q) => String(q.question || '').slice(0, MAX_ASK)),
      askRows: qs.map((q) => q.num + '\n' + String(q.question || '').slice(0, MAX_ASK)), waitingFor: act === 'waiting' && st ? st.waitingFor : null });
  }
  return out;
}

/*
 * Another window lists a conversation in its entry (src/window-entries.js) as soon as it is opened there, but
 * `claude agents` is read at most every half minute, and the conversation's process can start after its tab. So the
 * panel reads the list again for such a conversation. `others` holds the session ids the other windows' entries list,
 * and `listed` those in the list read last, or null when that read failed.
 */
const CHASE_TRIES = 2, CHASE_GAP_MS = 5000;
function chaseUnlisted(tried, others, listed, now) {
  const next = new Map();
  for (const [id, t] of tried) if (others.has(id)) next.set(id, t);
  if (!listed) return { due: [], tried: next };
  const due = [...others].filter((id) => {
    if (!SESSION.test(id) || listed.has(id)) return false;
    const t = next.get(id);
    return !t || (t.n < CHASE_TRIES && now - t.at >= CHASE_GAP_MS);
  });
  for (const id of due) next.set(id, { n: (next.has(id) ? next.get(id).n : 0) + 1, at: now });
  return { due, tried: next };
}

const twiceText = (procs) => `Claude Code runs this conversation in ${procs.length} processes at once, and what is sent to it can reach `
  + `any of them: ${procs.map(duplicates.describe).join('; ')}.`;
const stopText = (p) => `Stops ${duplicates.describe(p)}. The conversation stays in its transcript.`;

const STATE_TEXT = { working: 'working', background: 'running background work', prompt: 'waiting for you',
  unread: 'finished, not read yet', idle: 'idle' };
/* STATE_TEXT for the supervisor's notices, which speak of the user in the third person. */
const NOTICE_STATE = { working: 'working', background: 'running background work', prompt: 'waiting for the user',
  unread: 'finished, not read by the user', idle: 'idle' };
const DOT_TEXT = { working: 'working', background: 'turn ended; background work still running', waiting: 'waiting for you' };
/* The envelope's form follows the theme (src/envelope.js); it is written as character references, the page being ASCII. */
const htmlChars = (s) => [...String(s)].map((c) => `&#x${c.codePointAt(0).toString(16).toUpperCase()};`).join('');
const ENVELOPE_TEXT = 'Reply not read yet';

/* An eye at the row's text size, in the colour of the text around it (.eyes sets a fainter one). */
const EYE = '<svg viewBox="0 0 16 16" width="1.1em" height="1.1em" aria-hidden="true"><path fill="none" stroke="currentColor" '
  + 'stroke-width="1.3" d="M1.5 8C3.2 5 5.4 3.5 8 3.5S12.8 5 14.5 8C12.8 11 10.6 12.5 8 12.5S3.2 11 1.5 8Z"/>'
  + '<circle cx="8" cy="8" r="2.2" fill="currentColor"/></svg>';
const eyesText = (n) => `Also managed by ${n} other supervisor${n === 1 ? '' : 's'}`;
const quoted = (name, id) => (name && name !== id ? `"${name}"` : id);
/* The hover label of a row's "Lead" or "Observer" and of its "Lead it from here" button. */
const LEAD_WHY = 'This supervisor leads it: only the lead acts on a conversation, and the other supervisors that manage it observe it';
function observerWhy(c) {
  const lead = c.lead ? quoted(c.leadName, c.lead) : '';
  if (c.pending && c.pending.mine) return `Being handed over to this supervisor; it leads it once ${lead || 'the lead'} has sent its hand-over note`;
  if (c.pending) return `Led by ${lead}, which is handing it over to ${quoted(c.pending.name, c.pending.to)}; this supervisor only observes it`;
  return lead ? `Led by ${lead}; this supervisor only observes it and does not act on it` : 'No supervisor leads it now; this supervisor only observes it';
}
/* The hover label of every control that would change the supervisors table while this window may not write it. */
const STALE_WHY = 'Reload the window first: it runs an earlier build of Claude Code Plus than the one now installed, so a change made here would not be saved';
const NOT_SAVED = 'this window runs an earlier build of Claude Code Plus than the one now installed, so it does not save the list; reload the window';
const MANAGED_WHY = 'Another supervisor manages this conversation, so it cannot be a supervisor until it leaves that supervisor\'s list';
const FULL_WHY = 'In use: open in a VS Code window, at work, waiting for you, or put on the list in the last hour. Another agent\'s '
  + 'closed conversation also keeps its place, since Claude Code Plus cannot tell when it was last active.';
function takeWhy(c) {
  if (c.pending) return c.pending.mine ? observerWhy(c) : `It is being handed over to ${quoted(c.pending.name, c.pending.to)}`;
  return c.lead ? `Makes this supervisor its lead once you confirm; ${quoted(c.leadName, c.lead)} then observes it` : 'Makes this supervisor its lead once you confirm';
}

function ago(ms, now) {
  if (!ms) return '';
  const m = Math.round((now - ms) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h}h ago` : `${Math.round(h / 24)}d ago`;
}

/* Returns the managed conversations named in an open row of the supervisor's plan, by title, session id, or for a Claude
   Code conversation the id's first eight characters. Every key of another agent starts with its source's name.
   names: key -> title. */
function waitedOn(plan, ids, names) {
  const texts = [];
  const walk = (nodes) => {
    for (const n of nodes || []) {
      if (n && OPEN_STATES.includes(n.state)) texts.push(String(n.title || '') + ' ' + String(n.note || ''));
      if (n) walk(n.children);
    }
  };
  walk(plan && plan.nodes);
  const all = texts.join('\n');
  // Skip an eight-character prefix that more than one of them has.
  const prefix = (id) => keys.isClaude(id) && ids.filter((x) => x.slice(0, 8) === id.slice(0, 8)).length === 1 && all.includes(id.slice(0, 8));
  const session = (id) => keys.isOther(id) && all.includes(keys.parse(id).sessionId);
  return new Set(ids.filter((id) => all.includes(id) || prefix(id) || session(id)
    || (names[id] && names[id].trim().length >= 2 && all.includes(names[id].trim()))));
}

/* What a notice says another agent's conversation is waiting for (reasonOf in src/agent-states.js). The user answers it
   in that window, where Agent Plus refuses a message meanwhile. */
function otherWait(reason) {
  const what = reason && reason.kind === 'permission' ? `the user to approve ${reason.tool || 'a tool'} in its window`
    : reason && reason.kind === 'question' ? 'the user\'s answer to a question in its window' : 'the user in its window';
  return `${what}; only the user can answer it there, and a message from you does not reach it meanwhile`;
}

/* Signal 0 only checks; EPERM still means the process exists. */
function alive(pid) {
  try { process.kill(pid, 0); return true; } catch (e) { return !!(e && e.code === 'EPERM'); }
}

/*
 * Whether this window writes the supervisors table. A window running the installed build does, as it writes every shared
 * file. A window whose build was replaced by a later install (mine.replaced) leaves shared files to the windows running
 * the installed build, but until one of them is open nobody else keeps the table: a supervisor set to All would gain
 * nothing and no tick would be saved. So it writes the table while no live window's entry (`others`,
 * src/window-entries.js) says it runs the installed build. An entry that names this window's own build (mine.build) is
 * ignored: that build is no longer the installed one, and an entry says so only at its window's next pass after an
 * install. Builds older than this rule leave that out of their entries, and their windows never write the table.
 */
function writesTable(mine, others) {
  if (mine.canWrite) return true;
  return !!mine.replaced && !(others || []).some((w) => w && w.installed === true && !(mine.build && w.build === mine.build));
}

/* The window name without the " [SSH: host]" suffix VS Code adds for a remote window. */
const windowLabel = (w) => String(w.name || '').replace(/\s*\[[^\]]*\]\s*$/, '')
  || (w.folders[0] ? path.basename(w.folders[0]) : 'Window with no folder');

/* `rows` are all open in one of `wins`, or another agent's. Agent Plus does not report which window has another agent's
   conversation open. */
function grouped(rows, wins, front) {
  const groups = new Map();
  const frontWin = wins.find((w) => w.sessions.includes(front));
  for (const c of rows) {
    if (keys.isOther(c.sessionId)) {
      const key = 's:' + c.sourceId;
      if (!groups.has(key)) groups.set(key, { key, name: c.label || keys.labelOf(c.sessionId), rank: 2, rows: [] });
      groups.get(key).rows.push(c);
      continue;
    }
    const w = wins.find((x) => x.sessions.includes(c.sessionId)) || hostWindow(c, wins);
    if (!w) continue;
    const key = 'w:' + w.pid;
    if (!groups.has(key)) groups.set(key, { key, name: windowLabel(w), rank: w === frontWin ? 0 : 1, rows: [] });
    groups.get(key).rows.push(c);
  }
  return [...groups.values()].sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name) || a.key.localeCompare(b.key));
}

/* For a conversation that two or more processes run, the window whose extension host runs one of them, or undefined.
   Such a conversation is in no window's entry: each host sees the other process as running elsewhere and leaves it out
   of what it shows (shownList in extension.js), yet its row is where the old process is stopped. */
function hostWindow(c, wins) {
  const procs = Array.isArray(c.processes) ? c.processes : [];
  return procs.length > 1 ? wins.find((w) => procs.some((p) => p.host === w.pid)) : undefined;
}

/* The panel's list, as HTML. */
function body(model) {
  const now = Date.now();
  /* While this window may not write the supervisors table, or the conversation in front is managed by another
     supervisor, every control that would change its list is greyed out with the reason on it, rather than left to take
     a click the host then undoes. */
  const lockWhy = model.stale ? STALE_WHY : model.ledBy ? MANAGED_WHY : '';
  const stale = !!lockWhy;
  const rowWhy = (c) => c.why || lockWhy;
  const row = (c) => `
    <li class="row ${c.managed ? 'managed' : ''}">
      ${rowWhy(c) ? `<span class="box" data-why="${esc(rowWhy(c))}">` : ''}<input type="checkbox" data-id="${esc(c.sessionId)}" ${c.managed ? 'checked' : ''} ${model.every || c.lock || stale ? 'disabled' : ''}
        ${rowWhy(c) ? `aria-label="${esc(rowWhy(c))}"` : 'title="Managed by this conversation"'}>${rowWhy(c) ? '</span>' : ''}
      ${model.roles ? role(c) : ''}
      <span class="dot ${esc(c.dot || '')}" ${c.dot ? `title="${esc(DOT_TEXT[c.dot] || c.dot)}"` : ''}></span>
      <a href="#" class="name" data-open="${esc(c.sessionId)}" title="${esc(c.cwd)}">${esc(titleMarks.withMarks(c.title, { steward: !!c.steward }))}</a>
      ${c.by ? `<span class="by" data-why="${esc(c.why)}">${esc(c.by)}</span>` : ''}
      ${c.unseen ? `<span class="env" title="${ENVELOPE_TEXT}" aria-label="${ENVELOPE_TEXT}">${htmlChars(model.envelope || envelope.COLOUR)}</span>` : ''}
      ${c.processes.length > 1 ? `<span class="twice" title="${esc(twiceText(c.processes))}">${c.processes.length} processes</span>
      ${duplicates.oldOne(c.processes) ? `<button class="stop-old" data-stop-old="${esc(c.sessionId)}" title="${esc(stopText(duplicates.oldOne(c.processes)))}">Stop the old process</button>` : ''}` : ''}
      ${c.managed ? `<span class="doing">${esc(c.doing.join(' · ') || (c.running ? STATE_TEXT[c.state] : 'stopped'))}</span>
      ${c.questions ? `<span class="questions">${c.questions} question${c.questions === 1 ? '' : 's'} for you</span>` : ''}
      ${c.role === 'observer' ? take(c) : ''}
      <span class="when">${esc(ago(c.lastActiveAt, now))}</span>` : `<span class="when">${esc(ago(c.lastActiveAt, now))}</span>`}
      ${c.eyes && c.eyes.length ? `<span class="eyes" tabindex="0" data-eyes="${esc(c.sessionId)}" aria-label="${esc(eyesText(c.eyes.length) + ': ' + c.eyes.map((e) => e.name + (e.lead ? ' (lead)' : '')).join(', '))}">${EYE}<span class="n">${c.eyes.length}</span>
        <span class="pop"><span class="pophead">${esc(eyesText(c.eyes.length))}</span>${eyeList(c.eyes)}</span></span>` : ''}
    </li>`;
  /* "Lead" or "Observer" for a row the supervisor in front manages, and an empty cell of the same width for the others,
     so that the titles stay in one column. */
  const role = (c) => (c.role ? `<span class="role ${c.role}" data-why="${esc(c.role === 'lead' ? LEAD_WHY : observerWhy(c))}">${c.role === 'lead' ? 'Lead' : 'Observer'}</span>`
    : '<span class="role"></span>');
  /* A disabled button gets no pointer events, so the label is on a wrapper. */
  const take = (c) => `<span class="take" data-why="${esc(stale ? lockWhy : takeWhy(c))}"><button data-take-lead="${esc(c.sessionId)}" ${c.pending || stale ? 'disabled' : ''}>Lead it from here</button></span>`;
  /* The eye's list puts the lead first, marked, then the observers. */
  const eyeList = (eyes) => {
    const link = (e) => `<a href="#" data-open="${esc(e.id)}">${esc(e.name)}</a>`;
    const lead = eyes.find((e) => e.lead), rest = eyes.filter((e) => !e.lead);
    return (lead ? `<span class="poplead">${link(lead)}<span class="tag">lead</span></span>` : '')
      + (rest.length ? `<span class="popsub">also observing</span>${rest.map(link).join('')}` : '');
  };
  const group = (g) => {
    const on = g.rows.filter((c) => c.managed).length, free = g.rows.filter((c) => !c.lock).length;
    const why = !free ? 'Every conversation here is a supervisor' : lockWhy;
    return `
    <div class="group">
      <label class="ghead" ${why ? `data-why="${esc(why)}"` : ''}><input type="checkbox" data-group="${esc(g.key)}"
        ${on && on === free ? 'checked' : ''} ${model.every || !free || stale ? 'disabled' : ''} ${on && on < free ? 'data-mixed="1"' : ''}
        ${why ? '' : `title="Every conversation in ${esc(g.name)} that is not a supervisor"`}>
        <span class="gname">${esc(g.name)}</span><span class="count">${on}/${g.rows.length}</span></label>
      <ul>${g.rows.map(row).join('')}</ul>
    </div>`;
  };
  const staleLine = model.stale ? `<p class="stale">This window runs an earlier build of Claude Code Plus than the one now installed, so
      ticks made here cannot be saved and the boxes are greyed out${model.every ? '; new conversations are not added to this supervisor either' : ''}.
      <button data-act="reload">Reload Window</button></p>` : '';
  const fullLine = model.full ? `<p class="full" data-ccp-full="1" data-why="${esc(FULL_WHY)}">This list is full at ${stewards.MAX_MANAGED}
      conversations, all of them in use; untick one first.</p>` : '';
  const away = model.hidden ? `<p class="away">${model.hidden} ticked conversation${model.hidden === 1 ? ' is' : 's are'} not open in any
      VS Code window, so the supervisor cannot send ${model.hidden === 1 ? 'it' : 'them'} anything; not listed.
      ${stale ? `<span data-why="${esc(lockWhy)}">` : ''}<button data-act="drop-hidden" ${stale ? 'disabled' : ''}>Untick ${model.hidden === 1 ? 'it' : 'them'}</button>${stale ? '</span>' : ''}</p>` : '';
  /* The heading shows this count too, next to the number on the list, because the list's limit counts conversations the
     panel does not show. */
  const notOpen = model.hidden ? `, <span class="not-open" data-why="${esc(`${model.hidden} of the ${model.managed} conversations on this list `
    + `${model.hidden === 1 ? 'is' : 'are'} not open in any VS Code window and not listed below. They still count toward the list's limit `
    + `of ${stewards.MAX_MANAGED}.`)}">${model.hidden} not open</span>` : '';
  /* The two switches keep their own hover text unless the window cannot save them. */
  const sw = (title) => (stale ? `data-why="${esc(lockWhy)}"` : `title="${title}"`);
  /* The conversation whose list the panel shows: the one in front, or a supervisor of any agent chosen here
     (model.choose). */
  const choose = model.choose;
  const pick = choose ? `<div class="pick"><label>Supervisor <select data-subject title="The conversation whose list this is">
      <option value="" ${choose.subject ? '' : 'selected'}>The conversation in front</option>${choose.list.map((c) => `
      <option value="${esc(c.key)}" ${c.key === choose.subject ? 'selected' : ''}>${esc(c.name)} (${esc(c.agent)})</option>`).join('')}
    </select></label></div>` : '';
  if (model.other) {
    const name = model.other.title ? `"${esc(model.other.title)}"` : 'The tab in front';
    const a = /^[AEIOU]/i.test(model.other.agent) ? 'an' : 'a';
    const supervises = !!choose && choose.list.some((c) => c.agent === model.other.agent);
    return pick + (supervises
      ? `<p class="empty">${name} is ${a} ${esc(model.other.agent)} conversation. To tick conversations for it, choose it under Supervisor above; to have it managed, bring a Claude Code conversation to the front and tick it there.</p>`
      : model.other.manageable
        ? `<p class="empty">${name} is ${a} ${esc(model.other.agent)} conversation, which cannot be a supervisor. To have it managed, bring a Claude Code conversation to the front and tick it there.</p>`
        : `<p class="empty">${name} is ${a} ${esc(model.other.agent)} conversation, which can neither be a supervisor nor be managed.</p>`);
  }
  const named = (e) => `<a href="#" data-open="${esc(e.id)}">${esc(e.name)}</a>`;
  const led = model.ledBy ? `<p class="led">${model.ledBy.lead ? `Led by ${named(model.ledBy.lead)}` : 'No supervisor leads it now'}${
    model.ledBy.observers.length ? `; observed by ${model.ledBy.observers.map(named).join(', ')}` : ''}</p>` : '';
  /* For a managed conversation, a line saying who manages it and the two ways out. */
  const by = model.ledBy ? [model.ledBy.lead].concat(model.ledBy.observers).filter(Boolean) : [];
  const managedLine = model.ledBy ? `<p class="stale" data-ccp-managed="1">This conversation is managed by ${by.map(named).join(', ') || 'another supervisor'}, so it
      cannot be a supervisor and the boxes here are greyed out. To make it one, untick it in the Supervisor panel of ${by.length > 1 ? 'each of them' : 'that supervisor'},
      or ask a supervisor, in its own conversation, to move conversations to it.</p>` : '';
  return pick + (!model.front
    ? '<p class="empty">Open a Claude Code conversation. The conversations ticked here are the ones it manages.</p>'
    : `${led}<div class="head"><span class="who"><span>Managed by </span><b><span class="t">${esc(titleMarks.withoutMarks(model.front.title) || UNTITLED_FRONT)}</span>${
        model.managed || model.every || model.later ? `<span class="crown"> ${titleMarks.CROWN}</span>` : ''}</b><span>: ${model.managed}${notOpen}${
        model.observed ? `, ${model.observed} observed` : ''}</span></span>
         <label class="every" ${sw('Ticks every conversation listed and every one opened later. Supervisors are never ticked.')}>
           <input type="checkbox" data-every="1" ${model.every ? 'checked' : ''} ${stale ? 'disabled' : ''}> All, including new ones</label>
         <label class="every" ${sw('Ticks every conversation that starts from now on, except supervisors. Conversations open now keep their ticks.')}>
           <input type="checkbox" data-later="1" ${model.later ? 'checked' : ''} ${stale ? 'disabled' : ''}> New conversations</label>
         <span class="acts" ${stale ? `data-why="${esc(lockWhy)}"` : ''}><button data-act="all" ${model.every || stale ? 'disabled' : ''}>Select all</button><button data-act="none" ${model.every || stale ? 'disabled' : ''}>Clear</button></span></div>${staleLine}${managedLine}${fullLine}${away}
       ${model.groups.length ? model.groups.map(group).join('') : '<p class="empty">No other conversation is open in a VS Code window.</p>'}`);
}

/*
 * The page, with `list` in it. It is set once per webview; later lists arrive as messages, since setting the page again
 * reloads it, which loses the scroll position and the focus.
 */
function shell(list, nonce) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}';">
<style nonce="${nonce}">
  body { font-family: var(--vscode-font-family); font-size: var(--vscode-font-size); color: var(--vscode-foreground); padding: 4px 8px; container-type: inline-size; }
  .head { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; margin-bottom: 6px; }
  .pick { margin-bottom: 6px; }
  .pick label { display: flex; align-items: center; gap: 6px; opacity: 0.85; }
  .pick select { flex: 0 1 auto; min-width: 0; max-width: 100%; background: var(--vscode-dropdown-background); color: var(--vscode-dropdown-foreground);
    border: 1px solid var(--vscode-dropdown-border, transparent); }
  /* One line however narrow the panel: the supervisor's title gives way, its crown and the count stay. */
  .who { display: flex; align-items: baseline; flex: 1 1 14em; min-width: 0; white-space: nowrap; opacity: 0.85; }
  .who > span:first-child, .who .crown { white-space: pre; }
  .who b { display: inline-flex; min-width: 0; }
  .who .t { overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .who .crown { flex: 0 0 auto; }
  .acts { display: inline-flex; gap: 8px; flex: 0 0 auto; }
  .head button { flex: 0 0 auto; white-space: nowrap; }
  button { background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); border: none; padding: 2px 8px; cursor: pointer; }
  button:hover { background: var(--vscode-button-secondaryHoverBackground); }
  button:disabled { opacity: 0.5; cursor: default; }
  .every { display: flex; align-items: center; gap: 4px; white-space: nowrap; }
  .every:has(input:disabled) { opacity: 0.6; }
  input:disabled { pointer-events: none; }
  .box { display: inline-flex; }
  /* As wide as "Observer", so that the titles after it line up. */
  .role { flex: 0 0 4.6em; font-size: 0.85em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  /* The theme's own chart colours, orange for the lead and green for an observer. On a light theme the orange is
     darkened, since the theme's orange is faint on a white background. */
  .role.lead { font-weight: 600; color: var(--vscode-charts-orange, #d18616); }
  .role.observer { color: var(--vscode-charts-green, #89d185); }
  body.vscode-light .role.lead, body.vscode-high-contrast-light .role.lead { color: color-mix(in srgb, var(--vscode-charts-orange, #d18616) 70%, #000); }
  .take { flex: 0 0 auto; display: inline-flex; }
  /* Bordered, as it stands among a row's texts rather than with the panel's other buttons. */
  .take button { padding: 0 6px; border: 1px solid color-mix(in srgb, var(--vscode-foreground) 30%, transparent); }
  .take button:disabled { pointer-events: none; }
  .led { margin: 0 0 6px; opacity: 0.85; overflow-wrap: anywhere; }
  .led a { color: var(--vscode-textLink-foreground); text-decoration: none; }
  .eyes .pop .tag { margin-left: 6px; font-size: 0.85em; font-weight: 600; }
  .eyes .pop .popsub { margin-top: 4px; opacity: 0.75; font-size: 0.85em; }
  .by { flex: 1 1 0; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; opacity: 0.8; }
  /* As faint as the time beside it (.when) in every theme; the list it opens keeps its own colours. */
  .eyes { position: relative; flex: 0 0 auto; display: inline-flex; align-items: center; gap: 2px; color: color-mix(in srgb, var(--vscode-foreground) 60%, transparent); cursor: default; }
  .eyes .pop { display: none; position: absolute; right: 0; top: 100%; z-index: 10; flex-direction: column; gap: 2px; padding: 6px 8px; border-radius: 4px;
    width: max-content; max-width: calc(100cqw - 16px); white-space: normal; background: var(--vscode-editorHoverWidget-background, var(--vscode-editorWidget-background, #252526));
    border: 1px solid var(--vscode-editorHoverWidget-border, var(--vscode-widget-border, #454545)); color: var(--vscode-editorHoverWidget-foreground, var(--vscode-foreground, #ccc)); }
  .eyes:hover .pop, .eyes:focus-within .pop { display: flex; }
  .eyes .pop a { color: var(--vscode-textLink-foreground); text-decoration: none; }
  .box input:disabled, .ghead[data-why] input:disabled, .every[data-why] input:disabled { opacity: 0.4; }
  /* On a light theme the browser draws a disabled box almost white, and fading it as on a dark theme leaves it nearly
     invisible; it is darkened there instead, which keeps it grey and its tick visible. */
  :is(body.vscode-light, body.vscode-high-contrast-light) :is(.box, .ghead[data-why], .every[data-why]) input:disabled { opacity: 1; filter: brightness(0.8); }
  ul { list-style: none; margin: 0; padding: 0; }
  .row { display: flex; align-items: center; gap: 6px; padding: 2px 0; white-space: nowrap; }
  .row:not(.managed) { opacity: 0.7; }
  /* A title is never cut. */
  .name { color: var(--vscode-textLink-foreground); text-decoration: none; flex: 0 1 auto; min-width: 4em; white-space: normal; overflow-wrap: anywhere; }
  .doing { overflow: hidden; text-overflow: ellipsis; flex: 1 1 0; min-width: 0; opacity: 0.85; }
  .questions { color: var(--vscode-editorWarning-foreground, #cca700); }
  .twice { color: var(--vscode-errorForeground, #f14c4c); }
  .stop-old { padding: 0 6px; }
  .when { opacity: 0.6; margin-left: auto; }
  .dot { box-sizing: border-box; width: 8px; height: 8px; border-radius: 50%; flex: 0 0 auto; }
  .dot.working { background: ${GREEN}; } .dot.background { border: 2px solid ${GREEN}; } .dot.waiting { background: ${RED}; }
  .env { flex: 0 0 auto; line-height: 1; }
  .empty, .away, .stale, .full { opacity: 0.7; }
  .away button, .stale button { margin-left: 6px; }
  .group { margin-bottom: 6px; }
  .ghead { display: flex; align-items: center; gap: 6px; padding: 2px 0; font-weight: 600; }
  .ghead .count { opacity: 0.6; font-weight: normal; }
  .group ul { padding-left: 18px; }
  /* In a narrow panel the button would push the row's time and eye out of sight. The three go on a second line, the
     button under the row's role, and the title has the first line to itself but for what it is doing. */
  @container (max-width: 420px) {
    .row:has(.take) { flex-wrap: wrap; row-gap: 2px; }
    .row:has(.take)::before { content: ''; order: 1; flex-basis: 100%; height: 0; }
    .row:has(.take) .name { flex: 4 1 0; }
    .row:has(.take) .doing { flex: 1 1 0; }
    .row:has(.take) .take { order: 2; margin-left: calc(13px + 6px); }
    .row:has(.take) .when, .row:has(.take) .eyes { order: 3; }
  }
</style></head><body><div id="root">${list}</div>
<script nonce="${nonce}">${KIT}</script>
<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  const tips = agentPlusKit.labels({ mark: ['data-steward-why', '1'], css: 'z-index:10;padding:6px 8px;border-radius:4px;font-size:.92em;'
    + 'background:var(--vscode-editorHoverWidget-background, var(--vscode-editorWidget-background, #252526));'
    + 'border:1px solid var(--vscode-editorHoverWidget-border, var(--vscode-widget-border, #454545));'
    + 'color:var(--vscode-editorHoverWidget-foreground, var(--vscode-foreground, #ccc));' });
  let under = null;
  document.addEventListener('mouseover', (e) => {
    const t = e.target && e.target.closest ? e.target.closest('[data-why]') : null;
    if (t === under) return;
    under = t;
    if (t) tips.show(t, t.dataset.why); else tips.hide();
  });
  const away = () => { under = null; tips.hide(); };
  document.addEventListener('mouseout', (e) => { if (!e.relatedTarget) away(); });
  window.addEventListener('blur', away);
  // A group's box shows a part of its conversations ticked as neither ticked nor clear, which only a property can say.
  const mixed = () => { for (const b of document.querySelectorAll('input[data-mixed]')) b.indeterminate = true; };
  const apply = (html) => { under = null; tips.hide(); document.getElementById('root').innerHTML = html; mixed(); };
  /* A body that arrives while a pointer is down waits until the click is over: replacing the boxes between the press and
     the release would make that click land on nothing. */
  let pressed = false, held = null;
  const release = () => {
    pressed = false;
    if (held !== null) setTimeout(() => { if (held !== null && !pressed) { const h = held; held = null; apply(h); } }, 0);
  };
  document.addEventListener('pointerdown', () => { pressed = true; }, true);
  document.addEventListener('pointerup', release, true);
  document.addEventListener('pointercancel', release, true);
  window.addEventListener('blur', release);
  window.addEventListener('message', (e) => {
    const m = e.data;
    if (m && m.type === 'body' && typeof m.html === 'string') { if (pressed || held !== null) held = m.html; else apply(m.html); }
  });
  mixed();
  vscode.postMessage({ type: 'ready' });
  document.addEventListener('change', (e) => {
    if (e.target && e.target.matches && e.target.matches('select[data-subject]')) vscode.postMessage({ type: 'subject', key: e.target.value });
  });
  document.addEventListener('click', (e) => {
    const t = e.target;
    if (t.matches('input[data-every]')) vscode.postMessage({ type: 'every', on: t.checked });
    else if (t.matches('input[data-later]')) vscode.postMessage({ type: 'later', on: t.checked });
    else if (t.matches('input[data-group]')) vscode.postMessage({ type: 'group', key: t.dataset.group, on: t.checked });
    else if (t.matches('input[type=checkbox]')) vscode.postMessage({ type: 'toggle', id: t.dataset.id, on: t.checked });
    else if (t.dataset && t.dataset.open) { e.preventDefault(); vscode.postMessage({ type: 'open', id: t.dataset.open }); }
    else if (t.dataset.stopOld) vscode.postMessage({ type: 'stop-old', id: t.dataset.stopOld });
    else if (t.dataset.takeLead) vscode.postMessage({ type: 'take-lead', id: t.dataset.takeLead });
    else if (t.dataset.act) vscode.postMessage({ type: t.dataset.act });
  });
</script></body></html>`;
}

/*
 * deps: activeChat(), freshAgents() -> { records }, optionally rereadAgents(), which makes the next freshAgents() give
 * a list read after the call (chaseUnlisted), readPlan(id), titles(s), since(s), live(), unread(), reveal(id),
 * optionally activity(id) and question(id) for a conversation's dot (src/activity.js), shownHere(id) -> whether this
 * window shows that conversation's panel, canWrite() -> whether this window may write shared files, canShare() ->
 * whether it may still publish its own entry and take relay requests (true also in a window whose build has been
 * replaced, which keeps showing its conversations until it is reloaded), replaced() -> whether a replaced build is the
 * only reason it may not write them (see writesTable), build() -> { code, installed } for its entry: the digest of the
 * code it runs (src/build-digest.js) and whether that is the installed build, offerReload(text) to say what it cannot
 * do with a Reload Window button, reload(), enabled(), log(message), home, dir (the plan directory), windowName(),
 * windowFolders() and shownList() for this window's name, folders and the conversations it shows, and optionally
 * isBackground(id, cwd), records() -> the live session records, alive(pid), post(address, text) in place of
 * stewards.post, changed(), which runs once this window has rewritten the supervisors table, focusWindow(), which brings
 * this window to the front, transcriptOf(id), and deliver(id, text), which types text into the conversation's message
 * input here (src/relay.js), rename(id, title), close(id, confirmed), open(folder, text) and resume(id, text) for a
 * supervisor's other requests (src/relay.js), with agentsFresh() -> Promise<{ records, error }> from a fresh
 * `claude agents --json` before a resume, readState(id) for a `claude --bg` session's state (src/background.js),
 * duplicates() for the conversations run by several processes, rereadDuplicates() to read them again and
 * stopDuplicate(id) to stop the old one (src/duplicates.js), pageAt() for the time of a page's last heartbeat,
 * windowless() for whether this host has no window, yields() for whether Agent Plus keeps the supervisors on this
 * machine (src/switch-record.js), otherFront() -> { agent, title, manageable }
 * while another agent's conversation tab is in front (src/other-agents.js), or null, and optionally openOther(target)
 * and otherStates(). The agentPlus interface comes through attachCore() once this extension is registered with Agent
 * Plus.
 */
function create(vscode, deps) {
  deps = Object.assign({ isBackground: bgSessions.isBackground, records: () => liveRecords(), post: stewards.post, alive, readState,
    windowName: () => '', windowFolders: () => [], shownList: () => [], changed: () => {}, focusWindow: () => {}, transcriptOf,
    canShare: () => deps.canWrite(), otherFront: () => null, replaced: () => false, build: () => null, offerReload: () => {}, yields: () => false,
    reload: () => vscode.commands.executeCommand('workbench.action.reloadWindow'),
    openOther: (target) => vscode.commands.executeCommand('agentPlus.openConversation', target),
    deliver: () => Promise.resolve({ outcome: 'notReceived', reason: 'this window cannot type into a conversation' }) }, deps);
  let view = null, timer = 0, busy = false, last = new Map(), lastFront = '', shown = null;
  /* The supervisor chosen under Supervisor at the top of the panel (subjectsOf), or '' for the conversation in front. */
  let subject = '';
  const frontKey = () => { const o = deps.otherFront(); return subject + '|' + (o ? 'other:' + o.agent + ':' + o.title : deps.activeChat()); };
  const states = new Map();
  const link = stewardCore.link({ changed: () => { changedSoon(); }, log: deps.log });
  const core = () => link.core();
  /* Plan paths the supervisors table records for other agents' conversations, read once per pass. */
  let recorded = {};
  const recordedPaths = () => {
    const out = {};
    for (const t of Object.values(stewards.read(deps.dir))) Object.assign(out, t.paths || {});
    return out;
  };
  const planFile = (id) => (keys.isOther(id) ? stewardCore.planPathOf(core(), id) || recorded[id] || '' : path.join(deps.dir, id + '.json'));
  const plansOf = (list) => {
    const out = {};
    for (const id of list) { const f = keys.isOther(id) ? stewardCore.planPathOf(core(), id) : ''; if (f) out[id] = f; }
    return out;
  };
  /* A pass reads the plan of every conversation listed, every REFRESH_MS. A plan whose file has the same size and
     modification time as at the last read is taken from here instead. */
  const planSeen = new Map();
  const readPlan = (id) => {
    const other = keys.isOther(id), file = planFile(id);
    let st;
    try { st = fs.statSync(file); } catch (_) { planSeen.delete(id); return other ? null : deps.readPlan(id); }
    const key = file + ':' + st.mtimeMs + ':' + st.size, hit = planSeen.get(id);
    if (hit && hit.key === key) return hit.plan;
    const plan = other ? readPlanAt(file, keys.parse(id).sessionId) : deps.readPlan(id);
    planSeen.set(id, { key, plan });
    return plan;
  };
  /*
   * The stopped conversations with open plan rows (conversations.stoppedWithOpenRows). The list is kept while `claude
   * agents`, read at most every half minute, gives the same list and the plan directory holds the same plan files
   * (planNames.version). A stopped conversation whose plan gets its first open row, or loses its last, joins or leaves
   * the list only when `claude agents` is read again. The rows of the listed conversations are read on every pass
   * (gather).
   */
  let stoppedKept = null;
  const stoppedOf = (records, roots, running) => {
    const now = planNames.version(deps.dir);
    if (records && stoppedKept && stoppedKept.records === records && now !== null && stoppedKept.version === now) return stoppedKept.list;
    const list = conversations.stoppedWithOpenRows(roots, running, { dir: deps.dir, readPlan });
    const after = planNames.version(deps.dir);
    stoppedKept = records && after !== null ? { records, version: after, list } : null;
    return list;
  };
  const cached = Object.assign({}, deps, { readPlan, stoppedOf, others: () => stewardCore.others(core()),
    otherStates: () => (deps.otherStates ? deps.otherStates() : agentStates.read()) });

  /* Gives the supervisor chosen under Supervisor while that one can still supervise, otherwise the Claude Code
     conversation in front, and '' while another agent's conversation tab is in front. Agent Plus's work plan view has
     moved to that conversation, and a tick here would still change the last Claude Code one's list. */
  const frontNow = () => {
    if (subject && subjectsOf(last, stewards.read(deps.dir)).some((c) => c.key === subject)) return subject;
    return deps.otherFront() ? '' : deps.activeChat();
  };
  /*
   * What Supervisor at the top of the panel offers: another agent's conversations whose source lists 'supervise' (Agent
   * Plus's allConversations() marks them supervises), Claude Code conversations open in a window, and every supervisor
   * in the table. A conversation another supervisor manages is left out, since it cannot be one (stewards.js setIn).
   * Supervisors first, then by when each was last active, at most MAX_SUBJECTS. The panel offers the choice only when
   * another agent's conversation is among them, or one is chosen.
   */
  const MAX_SUBJECTS = 50;
  const subjectsOf = (all, table) => {
    const wins = windows(), out = [];
    const agent = (k, c) => (keys.isOther(k) ? (c && c.label) || keys.labelOf(k) : 'Claude Code');
    for (const c of all.values()) {
      const k = c.sessionId;
      if (table[k] || (keys.isOther(k) ? c.supervises === true : wins.some((w) => w.sessions.includes(k)))) out.push({ key: k, name: c.title || k, agent: agent(k, c), at: c.lastActiveAt || 0 });
    }
    for (const k of Object.keys(table)) if (!out.some((o) => o.key === k)) out.push({ key: k, name: nameOf(k, all), agent: agent(k, null), at: 0 });
    return out.filter((o) => table[o.key] || !stewards.stewardsOf(table, o.key).length)
      .sort((a, b) => (!!table[b.key] - !!table[a.key]) || (b.at - a.at) || (a.key < b.key ? -1 : 1)).slice(0, MAX_SUBJECTS);
  };
  const model = (all, front, other = null) => {
    const st = leadsNow(), table = st.table;
    const mine = new Set(front && table[front] ? table[front].manages : []);
    const every = !!(front && table[front] && table[front].all);
    const wins = windows();
    const open = (id) => (keys.isOther(id) ? !!(all.get(id)) : wins.some((w) => w.sessions.includes(id)));
    const steward = (id) => { const t = table[id] || table[String(id).toLowerCase()]; return !!(t && (t.all || (t.manages || []).length)); };
    const rows = [...all.values()].filter((c) => c.sessionId !== front && (open(c.sessionId) || hostWindow(c, wins)))
      .map((c) => Object.assign({ managed: mine.has(c.sessionId), steward: steward(c.sessionId) }, c, lockOf(table, c.sessionId),
        leadOfRow(st, front, c.sessionId, all)));
    rows.sort((a, b) => (b.managed - a.managed) || (b.lastActiveAt - a.lastActiveAt));
    const groups = grouped(rows, wins, front);
    const hidden = [...mine].filter((id) => !open(id) && !rows.some((c) => c.sessionId === id));
    const self = front && all.get(front);
    // The conversation in front may not be in the list yet: `claude agents --json` is read at most every half minute.
    const known = self ? self.title : front ? titleMarks.withoutMarks(conversations.claudeTitle({ sessionId: front, name: '', cwd: '' },
      deps.titles({ sessionId: front }), () => deps.readPlan(front))) : '';
    const title = frontTitle(known, front);
    const later = !!(front && table[front] && table[front].newSince);
    const of = front && !table[front] ? stewards.stewardsOf(table, front) : [], lead = of.length ? leadsMod.leadOf(table, st.leads, front) : '';
    const ledBy = of.length ? { lead: lead ? { id: lead, name: nameOf(lead, all) } : null,
      observers: of.filter((s) => s !== lead).map((s) => ({ id: s, name: nameOf(s, all) })) } : null;
    const subjects = subjectsOf(all, table);
    const choose = subject || subjects.some((c) => keys.isOther(c.key)) ? { subject: front && front === subject ? subject : '', list: subjects } : null;
    /* With All on the supervisor manages every conversation, whatever its list holds. */
    const full = !every && mine.size >= stewards.MAX_MANAGED && !roomOf(front).length;
    return { front: front ? { id: front, title } : null, other, rows, groups, managed: mine.size, hidden: hidden.length, hiddenIds: hidden, choose,
      observed: [...mine].filter((id) => leadsMod.roleOf(table, st.leads, front, id) === 'observer').length, roles: mine.size > 0, ledBy,
      every, later, full, envelope: envelope.envelope(vscode), stale: !!front && deps.replaced() && !writes() };
  };
  /*
   * The table and its leads. A managed conversation with no lead entry yet, as in a table from before leads that no
   * window has written back, is given the lead a window that writes the table would assign, here as in src/relay.js.
   */
  const leadsNow = () => {
    const st = stewards.state(deps.dir), leads = Object.assign({}, st.leads);
    if (leadsMod.managedKeys(st.table).some((k) => !leads[k])) {
      const next = leadsMod.plan(st.table, st.leads).next;
      for (const k of Object.keys(next)) if (!leads[k]) leads[k] = next[k];
    }
    return { table: st.table, leads };
  };
  /* A row's lead and the role of the supervisor in front, for the panel: { role, lead, leadName, pending, eyes }, `eyes`
     being the other supervisors that manage it. */
  const leadOfRow = (st, front, id, all) => {
    const lead = leadsMod.leadOf(st.table, st.leads, id), e = st.leads[id];
    const role = front && st.table[front] ? leadsMod.roleOf(st.table, st.leads, front, id) : '';
    const pending = lead && e && e.pending ? { to: e.pending.to, name: nameOf(e.pending.to, all), mine: e.pending.to === front } : null;
    const eyes = stewards.stewardsOf(st.table, id).filter((s) => s !== front).sort((a, b) => (b === lead) - (a === lead))
      .map((s) => ({ id: s, name: nameOf(s, all), lead: s === lead }));
    return { role, lead, leadName: lead ? nameOf(lead, all) : '', pending, eyes };
  };
  /* The title the panel uses when its text names a conversation. */
  const nameOf = (id, all = last) => (all.get(id) && all.get(id).title)
    || titleMarks.withoutMarks(conversations.claudeTitle({ sessionId: id, name: '', cwd: '' }, deps.titles({ sessionId: id }), () => deps.readPlan(id))) || id;
  /* Only the box of a supervisor is locked, since supervisors are never managed. */
  const lockOf = (table, id) => (table[id] ? { lock: true, why: 'This conversation is a supervisor, and a supervisor is not managed by another', by: 'a supervisor' }
    : { lock: false, why: '', by: '' });

  /* This window's entry in the windows folder, written when what it shows changes and once a minute besides. */
  let published = false;
  const writeEntry = windowEntries.publisher(deps.dir, () => {
    /* Other windows go by these lists to tell where a conversation is open. */
    const away = deps.windowless ? deps.windowless() === true : false;
    const entry = { name: deps.windowName(), folders: deps.windowFolders(), sessions: away ? [] : deps.shownList() };
    // Omitted until the first heartbeat, so a host with no heartbeat counts as having its window (src/duplicates.js).
    const heard = deps.pageAt ? deps.pageAt() : 0;
    if (heard) entry.pageAt = heard;
    const b = deps.build();
    if (b) { entry.build = b.code || ''; entry.installed = b.installed === true; }
    return entry;
  }, { log: (m) => deps.log('supervisor panel: ' + m) });
  const publish = (now = Date.now()) => {
    if (deps.canShare() && writeEntry(now)) { published = true; forgetOthers(); }
  };
  /*
   * Reads the other windows' entries, with the conversations they show. A pass asks for them many times, for instance
   * once for the lead of each managed conversation while it holds the table's lock; during a pass the entries are read
   * once and reused for up to OTHERS_MS, or until the windows folder changes or this window writes its own entry.
   */
  const OTHERS_MS = 1000;
  let passing = 0, othersKept = null;
  const otherWindows = () => {
    const now = Date.now();
    if (passing && othersKept && now - othersKept.at < OTHERS_MS) return othersKept;
    const list = windowEntries.others(deps.dir, { now, alive: deps.alive, dropAfter: deps.canShare() ? windowEntries.DROP_MS : 0 });
    const got = { at: now, list, sessions: new Set(list.flatMap((w) => w.sessions || [])) };
    othersKept = passing ? got : null;
    return got;
  };
  const forgetOthers = () => { othersKept = null; };
  /* Lists the windows on this machine, this one included, from their entries. A window that shares its own entry also
     removes the entries left behind by windows killed long ago (otherWindows). */
  const windows = () => [{ pid: process.pid, name: deps.windowName(), folders: deps.windowFolders(), sessions: deps.shownList() }]
    .concat(otherWindows().list.map((w) => ({ pid: w.pid, name: w.name, folders: w.folders, sessions: w.sessions })));
  const writes = () => !deps.yields() && writesTable({ canWrite: deps.canWrite(), replaced: deps.replaced(), build: (deps.build() || {}).code || '' },
    otherWindows().list);
  /* Said once per window when a change made in the panel is not saved; the panel shows a line about it the whole time.
     */
  let toldStale = false;
  const tellStale = () => {
    if (toldStale) return;
    toldStale = true;
    deps.offerReload('The tick is not saved: this window is running an earlier build of Claude Code Plus than the one now '
      + 'installed, and a window running that one keeps the supervisors list. Reload the window to change what a supervisor manages.');
  };

  /* The list for a supervisor with "all" set: every conversation open in a window, another agent's included, except
     itself and other supervisors. */
  const everyIds = (steward, table) => {
    const wins = windows(), skip = (table[steward] && table[steward].allSkip) || [];
    return [...last.keys()].filter((id) => id !== steward && !table[id] && !skip.includes(id)
      && (keys.isOther(id) ? keys.allowed(id) : wins.some((w) => w.sessions.includes(id))));
  };
  /* When a Claude Code conversation started: the time of the first row of its transcript, which a copy made by
     continuing it in another folder keeps. 0 while there is no transcript yet. */
  const started = new Map();
  const startedAt = (id) => {
    if (started.has(id)) return started.get(id);
    const file = deps.transcriptOf(id);
    let at = 0, fd;
    try {
      fd = fs.openSync(file, 'r');
      const buf = Buffer.alloc(64 * 1024), n = fs.readSync(fd, buf, 0, buf.length, 0);
      const m = /"timestamp":"([^"]+)"/.exec(buf.toString('utf8', 0, n));
      at = m ? Date.parse(m[1]) || 0 : 0;
    } catch (_) { at = 0; } finally { if (fd !== undefined) try { fs.closeSync(fd); } catch (_) { /* closed */ } }
    if (at) { if (started.size > 2000) started.clear(); started.set(id, at); }
    return at;
  };
  /* The other agents' conversations listed now, which "New conversations" leaves alone when it is turned on. */
  const otherKeys = () => [...last.keys()].filter((id) => keys.isOther(id));
  /* Conversations that started after supervisor `t` turned "New conversations" on and are not on its list yet. One that
     is or has been a supervisor (`former`) is not new, whenever it started. */
  const newIds = (steward, t, table, former = new Set()) => {
    const wins = windows();
    return [...last.keys()].filter((id) => id !== steward && !table[id] && !former.has(id) && !t.manages.includes(id) && !t.newSkip.includes(id)
      && (keys.isOther(id) ? keys.allowed(id) && !t.newBefore.includes(id)
        : wins.some((w) => w.sessions.includes(id)) && startedAt(id) >= t.newSince));
  };
  const titlesOf = (list) => {
    const names = {};
    for (const id of list) if (last.get(id)) names[id] = last.get(id).title;
    return names;
  };
  /*
   * For each supervisor with "all" set whose conversation is open in this window, adds the conversations everyIds finds
   * to its list. A conversation is removed only after GONE_MS outside every window. A window that has just woken up
   * or reconnected publishes its list a little late, and removing its conversations at once made the supervisor's
   * messages to them fail meanwhile.
   */
  const absentSince = new Map();
  const syncEvery = (now = Date.now()) => {
    const table = stewards.read(deps.dir);
    let changed = false;
    for (const [steward, t] of Object.entries(table)) {
      if (!t.all || !actsFor(steward, table)) continue;
      const open = new Set(everyIds(steward, table));
      const kept = t.manages.filter((id) => {
        const k = steward + ' ' + id;
        if (open.has(id)) { absentSince.delete(k); return true; }
        if (table[id]) { absentSince.delete(k); return false; }
        if (!absentSince.has(k)) absentSince.set(k, now);
        if (now - absentSince.get(k) < GONE_MS) return true;
        absentSince.delete(k);
        return false;
      });
      const want = kept.concat([...open].filter((id) => !kept.includes(id))).slice(0, stewards.MAX_MANAGED);
      if (want.length === t.manages.length && want.every((id) => t.manages.includes(id))) continue;
      const names = titlesOf(want);
      for (const id of want) if (!names[id] && t.names && t.names[id]) names[id] = t.names[id];
      stewards.setManaged(steward, want, names, { dir: deps.dir, every: true, paths: plansOf(want), title: nameOf(steward) });
      changed = true;
    }
    const now_ = stewards.state(deps.dir), former = new Set(now_.former);
    for (const [steward, t] of Object.entries(now_.table)) {
      if (!t.newSince || t.all || !actsFor(steward, now_.table)) continue;
      const add = newIds(steward, t, table, former);
      if (!add.length) continue;
      const room = t.manages.length + add.length > stewards.MAX_MANAGED ? roomOf(steward, { act: true }) : undefined;
      if (stewards.fullReason(t) && !room.length) continue;
      for (const id of add) {
        /* Recorded in "byNew": the supervisor may move one of these to another supervisor without the user's request. */
        const r = stewards.tick(deps.dir, steward, id, { names: titlesOf([id]), paths: plansOf([id]), title: nameOf(steward), room, byNew: true });
        if (r.outcome === 'ticked') { changed = true; madeRoom(steward, r.unticked, id); }
        else if (r.outcome === 'full') break;
      }
    }
    if (changed) deps.changed();
  };
  /*
   * The conversations on supervisor `steward`'s list that may leave it to make room for another (stewards.js tick), the
   * longest idle first. A conversation stays if it is open in a VS Code window, running a turn or background work, or
   * waiting for the user, by the same tests as the panel's list and its notices: the window entries, the state and plan
   * questions gather() read for the list, and watch.runningWork for the claude --bg jobs and claude -p workers it
   * started. One put on the list less than JUST_TICKED_MS ago stays too, by its "since" alone: a conversation the
   * supervisor has just taken can be closed and long idle, and would otherwise leave at the next tick. A Claude Code
   * conversation the list does not hold has no process, unless a live session record shows one that the list has not
   * taken in yet, and its plan is read for questions. Idle is from when its transcript was last written: the list's
   * lastActiveAt, or else a stat of the file. Another agent's conversation stays: Agent Plus lists the open ones only
   * (src/steward-core.js), and when a closed one was last active is not known here. A supervisor with "All, including
   * new ones" on has none, as it manages every conversation whatever its list holds.
   *
   * A result is kept for ROOM_MS. With `act`, a kept list is used only while it is empty, so that "New conversations"
   * does not work it out at every pass while none may leave, and the list it unticks from is never older than the pass;
   * `fresh` always works it out. The panel's line uses any kept list.
   */
  const roomKept = new Map();
  const roomOf = (steward, { act = false, fresh = false } = {}) => {
    const now = Date.now(), kept = roomKept.get(steward);
    if (!fresh && kept && now - kept.at < ROOM_MS && (!act || !kept.list.length)) return kept.list;
    const list = roomNow(steward, stewards.read(deps.dir));
    if (roomKept.size > 100) roomKept.clear();
    roomKept.set(steward, { at: now, list });
    return list;
  };
  const JUST_TICKED_MS = 60 * 60000;
  const roomNow = (steward, table, now = Date.now()) => {
    const t = table[steward];
    if (!t || t.all) return [];
    const wins = windows(), shown = new Set(wins.flatMap((w) => w.sessions || []));
    let records = null;
    const recs = () => records || (records = deps.records() || []);
    const out = [];
    for (const id of t.manages) {
      if (!keys.isClaude(id) || shown.has(id) || now - (t.since[id] || 0) < JUST_TICKED_MS) continue;
      const c = last.get(id);
      if (c ? hostWindow(c, wins) || BUSY_NOW[c.state] || c.questions : recs().some((r) => r && r.sessionId === id)) continue;
      if (!c && planQuestions((readPlan(id) || {}).nodes).length) continue;
      if (watch.runningWork(id, recs(), deps.dir).length) continue;
      out.push({ id, at: c ? Number(c.lastActiveAt) || 0 : Number(deps.since({ sessionId: id })) || 0, since: t.since[id] || 0 });
    }
    return out.sort((a, b) => (a.at - b.at) || (a.since - b.since) || (a.id < b.id ? -1 : 1)).map((x) => x.id);
  };
  /* Says in the log which conversation made room on `steward`'s list for `id`; '' when none did. Returns the words a
     supervisor's answer adds for it. */
  const madeRoom = (steward, gone, id) => {
    if (!gone) return '';
    const who = (k) => { const n = nameOf(k); return n && n !== k ? `"${n}" (${k})` : k; };
    deps.log(`supervisor panel: ${who(gone)} left the list of ${who(steward)}, which was full, to make room for ${who(id)}`);
    return `; to make room, ${who(gone)}, the conversation on the list idle longest, was unticked`;
  };

  /* `shown` is the list the page has, or null when it needs the whole page. `again` sends it even when unchanged, so
     that a box the user clicked goes back to its state when the click was not saved. */
  const render = (again = false) => {
    if (!view || !view.visible) return;
    const front = frontNow(), other = front && front === subject ? null : deps.otherFront();
    const list = body(model(last, other ? '' : front, other));
    if (shown === null) {
      view.webview.html = shell(list, Math.random().toString(36).slice(2) + Date.now().toString(36));
      shown = list;
    } else if (list !== shown || again) {
      shown = list;
      view.webview.postMessage({ type: 'body', html: list });
    }
  };

  /*
   * Notices for the supervisors whose panel this window shows. A notice starts a turn in an idle supervisor, so it is
   * sent only when a conversation starts to wait for the user or has more questions than at the last pass, when it ends
   * a turn that this supervisor's message started, while the supervisor's plan names it, or with a question for the
   * user its lead has not been told of, when its background work ends without finishing, or when it has stayed stopped
   * too long (STALL_MS, UNWATCHED_MS). One is sent as well when a turn that neither a supervisor nor the user started,
   * such as one a task notification woke it for, closed top-level rows of its plan. Waits, questions, ended work,
   * closed rows and
   * duplicate processes go to the conversation's lead alone (src/steward-leads.js), and only the lead is given its
   * questions; an observer hears of a conversation only when its own plan names it, without the questions. A lead that
   * no window shows hears nothing until a window shows it again, or until another supervisor leads the conversation;
   * that supervisor is then told where it stands. The record of which supervisor was given each question
   * (src/steward-watch.js given) keeps it from being put to the user twice. A supervisor gets at most one notice per
   * NOTICE_GAP_MS; conversations often stop within a minute of each other. What a supervisor has been told is read from
   * its file once and written back as it changes.
   */
  const pending = new Map(), sentAt = new Map(), asked = new Map(), told = new Map(), workAt = new Map();
  /* When each conversation was first seen stopped after working or running background work. Its state counts as
     changed only once it is still stopped activity.STABLE_MS later, since a queued message or a relayed one starts the
     next turn right away. */
  const leftAt = new Map();
  const BUSY = new Set(['working', 'background']);
  const settled = (now) => {
    const after = new Map();
    for (const [id, c] of last) {
      const was = states.get(id);
      let state = c.state;
      if (BUSY.has(was) && !BUSY.has(state) && state !== 'prompt') {
        if (!leftAt.has(id)) leftAt.set(id, now);
        if (now - leftAt.get(id) < activity.STABLE_MS) state = was;
        else leftAt.delete(id);
      } else leftAt.delete(id);
      after.set(id, state);
    }
    for (const id of leftAt.keys()) if (!last.has(id)) leftAt.delete(id);
    return after;
  };
  const userAt = relay.lastUserCache();
  /* For another agent's conversation, the supervisor whose message it got last, read from the file beside its plan that
     its agent writes at the end of each turn (hooks/steward-peek.py reads the same file). */
  const otherReply = (id) => {
    const file = planFile(id);
    try { return file ? JSON.parse(fs.readFileSync(file.replace(/\.json$/, '.reply.json'), 'utf8')) : null; } catch (_) { return null; }
  };
  const otherStarter = (id) => {
    const d = otherReply(id);
    const said = d && Array.isArray(d.said) ? d.said : [];
    const f = said.length && said[said.length - 1] ? stewards.senderOf(said[said.length - 1].text) : null;
    return f ? f.steward : '';
  };
  /*
   * The message the user typed in another agent's conversation `id` to begin its last turn, as { at, text, reply }, or
   * null. Agent Plus's attention files say when the user last typed there and whether the last turn began with it
   * (lastTurnByUser). Once the turn has ended, its agent writes the messages and the reply beside the plan (`said` and
   * `reply` in <session id>.reply.json): `text` is the latest of those messages that the user typed, and `reply` the
   * reply's first lines. Codex writes the turn's end (`at`) to the whole second. If the newest message in the file that
   * the user typed is more than a second older than the one Agent Plus reports, it is from an earlier turn and the file
   * is not up to date yet.
   */
  const otherTyped = (id) => {
    const st = cached.otherStates().get(id);
    if (!st || !(st.lastUserAt > 0) || st.lastTurnByUser === false) return null;
    const d = otherReply(id);
    if (!d || !(Number(d.at) >= Math.floor(st.lastUserAt / 1000) * 1000) || !Array.isArray(d.said)) return null;
    for (let i = d.said.length - 1; i >= 0; i--) {
      const text = d.said[i] && typeof d.said[i].text === 'string' ? d.said[i].text.trim() : '';
      if (!text || stewards.senderOf(text) || relay.notTypedText(text)) continue;
      if (Number(d.said[i].at) < st.lastUserAt - 1000) return null;
      return { at: st.lastUserAt, text, reply: watch.replyLines(d.reply) };
    }
    return null;
  };
  /* Agent Plus reports when another agent's conversation last replied (lastActiveAt); a reply file with an earlier `at`,
     which is in whole seconds, is from an earlier turn. */
  const turnSaid = (id) => {
    if (keys.isClaude(id)) {
      const file = deps.transcriptOf(id), began = file ? relay.turnBegan(file) : null, cur = last.get(id);
      if (!began) return {};
      if (cur && cur.brief && cur.brief.at >= began.at) return { status: cur.brief.status };
      const reply = watch.replyStart(file, began.at);
      return reply.length ? { reply } : {};
    }
    if (!keys.isOther(id)) return {};
    const st = cached.otherStates().get(id), d = otherReply(id);
    if (!st || !d || !(Number(d.at) >= Math.floor((Number(st.lastActiveAt) || 0) / 1000) * 1000)) return {};
    const reply = watch.replyLines(d.reply);
    return reply.length ? { reply } : {};
  };
  const toldOf = (steward) => {
    if (!told.has(steward)) told.set(steward, watch.load(deps.dir, steward));
    return told.get(steward);
  };
  /* When each conversation's own alarm is next due (watch.alarmUntil), read again whenever its transcript changes. */
  const alarms = new Map();
  const alarmOf = (id, file, mark) => {
    const hit = alarms.get(id);
    if (hit && hit.mark === mark) return hit.until;
    if (alarms.size > 500) alarms.clear();
    const until = watch.alarmUntil(file);
    alarms.set(id, { mark, until });
    return until;
  };
  /*
   * { since, rows } when conversation `id` has stalled: it runs, its turn ended at `since` (its transcript was last
   * written then) at least STALL_MS before `now`, its plan has rows in progress and no question for the user, and it
   * waits for no background work (t.running, just read) and no alarm of its own. Another agent's conversation goes by
   * its last activity and its state, which counts its background work. Otherwise null.
   */
  const STOPPED = new Set(['idle', 'unread']);
  /* The states of a conversation whose turn has ended, including one with background work still running. */
  const CLOSE_CHECKED = new Set(['idle', 'unread', 'background']);
  /*
   * The Claude Code conversations among `ids` that ran a whole turn between two passes, as a short reply to a
   * supervisor's message can: no pass saw them working, so stewards.changes() never sees that turn end. A conversation
   * counts once its transcript shows a turn that began after the last one accounted for, and the conversation has been
   * stopped for activity.STABLE_MS. The first look at a conversation accounts for the turn it holds, unless the
   * conversation first appeared after this window's first look (`fresh`, firstSeen() below): a conversation just opened
   * can run a whole turn before `claude agents --json` lists it, so the turns it began since that first look still
   * count. When a pass does see the turn working, stewards.changes() reports its end and quickTurns() skips it: the
   * transcript is not read while the conversation works, and is read once in the pass after, which accounts for that
   * turn. Only the conversations of the supervisors this window sends notices for are looked at.
   */
  const begun = new Map();
  const quickTurns = (ids, after, now, fresh = new Set()) => {
    const out = new Set();
    for (const id of ids) {
      if (!keys.isClaude(id) || !last.has(id)) continue;
      if (!begun.has(id) && fresh.has(id)) begun.set(id, { mark: null, at: firstLookAt });
      const was = begun.get(id);
      if (BUSY.has(after.get(id))) { begun.set(id, { mark: null, at: was ? was.at : 0 }); continue; }
      const file = deps.transcriptOf(id);
      let stat;
      try { stat = file ? fs.statSync(file) : null; } catch (_) { stat = null; }
      if (!stat) continue;
      const mark = stat.size + ':' + stat.mtimeMs;
      if (was && was.mark === mark) continue;
      const b = relay.turnBegan(file), at = b ? b.at : 0;
      if (!was || at <= was.at || BUSY.has(states.get(id))) { begun.set(id, { mark, at: Math.max(at, was ? was.at : 0) }); continue; }
      if (!STOPPED.has(after.get(id)) || now - stat.mtimeMs < activity.STABLE_MS) continue;
      /* `claude agents` can still call a conversation idle for half a minute after its turn has begun. */
      if (!relay.turnEnded(file)) { begun.set(id, { mark, at: was.at }); continue; }
      begun.set(id, { mark, at });
      out.add(id);
    }
    for (const id of begun.keys()) if (!ids.has(id)) begun.delete(id);
    return out;
  };
  /*
   * See quickTurns() for turns missed between passes. It uses the start time from the Claude Code transcript. For Codex
   * and OpenCode, <session id>.reply.json beside the plan records only the latest turn end (`at`, in epoch
   * milliseconds). OpenCode Agent Plus writes it at turn end; Codex Plus writes it later, from a worker snapshot, with
   * `at` rounded down to the second. Use pass time as the cutoff on first look and for ends stewards.changes() reports.
   * A snapshot written late for an end already seen is then never later than the cutoff, so it is not reported twice.
   */
  const ends = new Map(), replyMarks = new Map();
  const replyEnd = (id) => {
    const plan = planFile(id), file = plan ? plan.replace(/\.json$/, '.reply.json') : '';
    let stat;
    try { stat = file ? fs.statSync(file) : null; } catch (_) { stat = null; }
    if (!stat) { replyMarks.delete(id); return null; }
    const mark = stat.size + ':' + stat.mtimeMs, hit = replyMarks.get(id);
    if (hit && hit.mark === mark) return hit;
    let at = 0;
    try { at = Number(JSON.parse(fs.readFileSync(file, 'utf8')).at) || 0; } catch (_) { at = 0; }
    const got = { mark, at, mtimeMs: stat.mtimeMs };
    replyMarks.set(id, got);
    return got;
  };
  const otherQuickTurns = (ids, after, now) => {
    const out = new Set();
    for (const id of ids) {
      if (!keys.isOther(id) || !last.has(id) || BUSY.has(after.get(id))) continue;
      const r = replyEnd(id), at = r ? r.at : 0, was = ends.get(id);
      if (was === undefined || BUSY.has(states.get(id))) { ends.set(id, Math.max(at, was || 0, now)); continue; }
      if (!r || at <= was || !STOPPED.has(after.get(id)) || now - r.mtimeMs < activity.STABLE_MS) continue;
      ends.set(id, at);
      out.add(id);
    }
    for (const id of ends.keys()) if (!ids.has(id)) ends.delete(id);
    for (const id of replyMarks.keys()) if (!ids.has(id)) replyMarks.delete(id);
    return out;
  };
  /* A `claude -p` worker does not wake its conversation when it ends. */
  const bgTurn = new Map();
  const turnAt = (id) => { const b = relay.turnBegan(deps.transcriptOf(id)); return b ? b.at : null; };
  const endedUnwoken = (ids, after) => {
    const out = new Set();
    for (const id of ids) {
      if (!keys.isClaude(id)) continue;
      const s = after.get(id);
      if (s === 'background') { if (!bgTurn.has(id)) bgTurn.set(id, turnAt(id)); continue; }
      const began = bgTurn.has(id) ? bgTurn.get(id) : null;
      bgTurn.delete(id);
      if (began === null || states.get(id) !== 'background' || !STOPPED.has(s)) continue;
      const at = turnAt(id);
      if (at !== null && at <= began) out.add(id);
    }
    for (const id of bgTurn.keys()) if (!ids.has(id)) bgTurn.delete(id);
    return out;
  };
  const stallOf = (id, after, t, now) => {
    const c = last.get(id);
    if (!c || !c.running || !STOPPED.has(c.state) || !STOPPED.has(after.get(id)) || c.questions || !(c.doingAt || []).length) return null;
    if (keys.isOther(id)) {
      const since = Number(c.lastActiveAt) || 0;
      return since && now - since >= STALL_MS ? { since, rows: c.doingAt } : null;
    }
    if (Object.keys(t.running[id] || {}).length) return null;
    const file = deps.transcriptOf(id);
    let stat;
    try { stat = file ? fs.statSync(file) : null; } catch (_) { stat = null; }
    if (!stat) return null;
    const since = Math.floor(stat.mtimeMs);
    if (now - since < STALL_MS || alarmOf(id, file, stat.size + ':' + stat.mtimeMs) > now) return null;
    return { since, rows: c.doingAt };
  };
  /*
   * For a Claude Code conversation `id` with plan rows waiting on something outside it: { rows, watched, since, ready }.
   * watched: background work, a job or worker it started (t.running, just read), or an alarm of its own watches for
   * something. ready: its process runs, and it has been stopped since `since` (its transcript was last written then),
   * at least UNWATCHED_MS before `now`, with nothing watching. Null when no row waits on something outside.
   */
  const unwatchedOf = (id, after, t, now) => {
    const c = last.get(id);
    if (!c || !(c.waitsAt || []).length || keys.isOther(id)) return null;
    const out = { rows: c.waitsAt, watched: c.state === 'background' || Object.keys(t.running[id] || {}).length > 0, since: 0, ready: false };
    if (out.watched || !c.running || !STOPPED.has(c.state) || !STOPPED.has(after.get(id))) return out;
    const file = deps.transcriptOf(id);
    let stat;
    try { stat = file ? fs.statSync(file) : null; } catch (_) { stat = null; }
    if (!stat) return out;
    out.since = Math.floor(stat.mtimeMs);
    if (alarmOf(id, file, stat.size + ':' + stat.mtimeMs) > now) { out.watched = true; return out; }
    out.ready = now - out.since >= UNWATCHED_MS;
    return out;
  };
  /*
   * The top-level rows of Claude Code conversation `id`'s plan closed after `mark` ({ at, titles }, as in t.closed) in
   * turns that neither a supervisor nor the user started: { rows, upTo }, rows as { num, title, state } and upTo the
   * mark with every row closed so far accounted for. A row counts in the turn that had started last when it was
   * closed. The plan stamps a close to the second, rounded down, so `titles` holds the rows closed in the second of
   * mark.at already accounted for, and a row closed under a second after its turn started would count in the turn
   * before. A row whose turn is not in the part of the transcript read is accounted for without a notice.
   */
  const CLOSED_STATES = new Set(['done', 'dropped']);
  const woke = new Map();
  const closedOf = (id, mark, now) => {
    const plan = readPlan(id), seen = [];
    ((plan && plan.nodes) || []).forEach((n, i) => {
      if (!n || !CLOSED_STATES.has(n.state)) return;
      const at = typeof n.closed === 'number' ? n.closed : Date.parse(n.closed) || 0, title = String(n.title || '');
      if (!at || at < mark.at || (at === mark.at && mark.titles.includes(title))) return;
      seen.push({ num: String(i + 1), title, state: n.state, at });
    });
    if (!seen.length) return { rows: [], upTo: mark };
    const top = Math.max(mark.at, ...seen.map((r) => r.at));
    const upTo = { at: top, titles: (top === mark.at ? mark.titles : []).concat(seen.filter((r) => r.at === top).map((r) => r.title)) };
    const file = deps.transcriptOf(id);
    let stat;
    try { stat = file ? fs.statSync(file) : null; } catch (_) { stat = null; }
    const key = stat ? stat.size + ':' + stat.mtimeMs + ':' + JSON.stringify(seen) : '', hit = woke.get(id);
    if (key && hit && hit.key === key) return { rows: hit.rows, upTo };
    const turns = stat ? relay.turnsSince(file, Math.min(...seen.map((r) => r.at)), deps.dir, now) : [];
    const by = (at) => { let b = null; for (const t of turns) if (t.at && t.at <= at) b = t.by; return b; };
    const rows = seen.filter((r) => by(r.at) === '').map(({ num, title, state }) => ({ num, title, state }));
    if (woke.size > 500) woke.clear();
    if (key) woke.set(id, { key, rows });
    return { rows, upTo };
  };
  /* The later of two marks of closed rows; at the same time, the titles of both. */
  const laterMark = (a, b) => (b.at > a.at ? b : b.at < a.at ? a : { at: a.at, titles: [...new Set(a.titles.concat(b.titles))] });
  /*
   * A Claude Code conversation is listed once `claude agents --json` reports it, which is read at most every half minute,
   * so one just opened can be waiting for the user, or done with a whole turn, when a pass first sees it;
   * stewards.changes() reports nothing for a conversation seen for the first time. firstSeen() gives the Claude Code
   * conversations in `after` that first appear after this window's first look (`fresh`, which quickTurns() takes), and,
   * among those, the ones waiting for the user whose transcript was written after that first look (`waits`): a wait
   * older than the window is not news. Each conversation seen is kept for SEEN_MS after it was last seen, so one that
   * drops out of a pass or two, for example when a read of the list fails, is not new when it comes back. A file's
   * times come from a coarser clock than Date.now(), so one written just after the first look can be stamped a little
   * before it; FILE_CLOCK_MS allows for that.
   */
  const SEEN_MS = 30 * 60000, FILE_CLOCK_MS = 1000;
  const seenAt = new Map();
  let firstLookAt = 0;
  const firstSeen = (after, now) => {
    const fresh = new Set(), waits = new Set();
    for (const [id, s] of after) {
      if (firstLookAt && keys.isClaude(id) && !seenAt.has(id)) {
        fresh.add(id);
        const file = s === 'prompt' ? deps.transcriptOf(id) : '';
        let stat = null;
        try { stat = file ? fs.statSync(file) : null; } catch (_) { stat = null; }
        if (stat && stat.mtimeMs >= firstLookAt - FILE_CLOCK_MS) waits.add(id);
      }
      seenAt.set(id, now);
    }
    if (!firstLookAt) firstLookAt = now;
    for (const [id, at] of seenAt) if (now - at > SEEN_MS) seenAt.delete(id);
    return { fresh, waits };
  };
  const actingFor = new Map();
  const notify = async (now = Date.now()) => {
    const st = stewards.state(deps.dir), table = st.table;
    const after = settled(now);
    const { fresh, waits } = firstSeen(after, now);
    const sending = new Set(Object.keys(table).filter((s) => actsFor(s, table)).flatMap((s) => table[s].manages));
    const quick = quickTurns(sending, after, now, fresh);
    for (const id of otherQuickTurns(sending, after, now)) quick.add(id);
    const unwoken = endedUnwoken(sending, after);
    let records = null;
    const live = () => records || (records = deps.records());
    const starters = new Map();
    const ownerOf = (id) => leadsMod.leadOf(table, st.leads, id);
    const starterOf = (id) => {
      if (!starters.has(id)) starters.set(id, keys.isOther(id) ? otherStarter(id) : relay.turnStarter(deps.transcriptOf(id)));
      return starters.get(id);
    };
    for (const steward of Object.keys(table)) {
      if (keys.isOther(steward)) {
        /* Logged when it changes: whether this window sends to that supervisor, and why not. */
        const hosts = hostsOther(), acting = hosts && otherOpen(steward, table);
        if (actingFor.get(steward) !== acting) {
          actingFor.set(steward, acting);
          deps.log(`supervisor ${steward}: ${acting ? 'this window sends its notices'
            : hosts ? 'this window sends it nothing while Agent Plus says no window shows it' : 'another window sends its notices'}`);
        }
      }
      if (!actsFor(steward, table)) { pending.delete(steward); continue; }
      const manages = table[steward].manages;
      const toldNow = toldOf(steward);
      const more = (id) => last.get(id) && asked.has(id) && last.get(id).questions > asked.get(id) && ownerOf(id) === steward;
      /* A conversation writes its question to the user into its plan before its turn ends, so the pass that sees the turn
         end has counted that question already and `more` misses it. A question this supervisor, as the lead, has not
         been told of counts at the turn end instead. */
      const untold = (id) => {
        const cur = last.get(id), before = toldNow.asked[id] || [];
        return !!cur && ownerOf(id) === steward && (cur.asks || []).some((q) => !before.includes(q));
      };
      const waited = waitedOn(readPlan(steward), manages, table[steward].names);
      const changed = stewards.changes(states, after, manages).map((c) => (c.what === 'done' && unwoken.has(c.id) ? { id: c.id, what: 'unwoken' } : c));
      for (const id of manages) if (quick.has(id) && !changed.some((c) => c.id === id)) changed.push({ id, what: 'done' });
      for (const id of manages) if (waits.has(id) && !changed.some((c) => c.id === id)) changed.push({ id, what: 'waiting' });
      let list = changed
        .filter((c) => (c.what === 'waiting' && ownerOf(c.id) === steward) || more(c.id) || untold(c.id) || waited.has(c.id)
          || ((c.what === 'done' || c.what === 'unwoken') && starterOf(c.id) === steward));
      /* Questions told to this supervisor that the conversation has stopped asking: the user answered them there, or
         the conversation took them back. They stay in the list until a notice names them; that notice records the questions
         still asked. */
      for (const id of manages) {
        const cur = last.get(id), was = toldNow.asked[id];
        if (!cur || !Array.isArray(was) || !was.length || ownerOf(id) !== steward) continue;
        const open = new Set((cur.askRows || []).map((r) => r.slice(r.indexOf('\n') + 1)));
        const gone = was.filter((q) => !open.has(q));
        if (gone.length) list.push({ id, what: 'answered', questions: gone });
      }
      if (now - (workAt.get(steward) || 0) >= WORK_CHECK_MS) {
        workAt.set(steward, now);
        const t = toldOf(steward), running = {};
        for (const id of manages.filter((x) => keys.isClaude(x) && ownerOf(x) === steward)) {
          const cur = watch.runningWork(id, live(), deps.dir), was = t.running[id] || {};
          for (const key of Object.keys(was)) {
            if (cur.includes(key)) continue;
            const why = watch.howEnded(key, id, { transcriptOf: deps.transcriptOf, readState: deps.readState }, was[key]);
            if (why) list.push({ id, what: 'ended', why });
          }
          if (!cur.length) continue;
          running[id] = {};
          for (const key of cur) {
            const st = key.startsWith('job:') ? deps.readState(key.slice(4)) : null;
            running[id][key] = (st && st.state) || '';
          }
        }
        t.running = running;
        // Conversations run by several processes, reported once per set of pids, and old processes stopped since.
        const groups = (deps.duplicates && deps.duplicates()) || new Map(), twice = {};
        for (const id of manages.filter((x) => keys.isClaude(x) && ownerOf(x) === steward)) {
          const g = groups.get(id);
          if (!g) continue;
          twice[id] = g.map((p) => p.pid).join(' ');
          if (t.twice[id] !== twice[id]) list.push({ id, what: 'twice', procs: g });
        }
        t.twice = twice;
        for (const e of duplicates.stopped(deps.dir, t.stoppedAt, now)) {
          if (manages.includes(e.session) && ownerOf(e.session) === steward) list.push({ id: e.session, what: 'stopped', stop: e });
          t.stoppedAt = Math.max(t.stoppedAt, e.at);
        }
        /* A turn the user started by typing in the conversation itself, not through a supervisor, once it is over: its
           lead is told if its own plan has a row naming the conversation, or if the conversation has a question the user
           had not answered yet, which the user may just have answered there. Each message the user typed is
           looked at once, and only within TYPED_RECENT_MS, so that a window that starts does not report old turns. */
        for (const id of manages) {
          const cur = last.get(id);
          if (!(keys.isClaude(id) || keys.isOther(id)) || ownerOf(id) !== steward || !cur || !STOPPED.has(after.get(id))) continue;
          if (!waited.has(id) && !cur.questions && !(t.asked[id] || []).length) continue;
          let typed = null;
          if (keys.isClaude(id)) {
            const file = deps.transcriptOf(id), at = userAt(file);
            if (!at || at <= (Number(t.typed[id]) || 0) || now - at > TYPED_RECENT_MS) continue;
            t.typed[id] = at;
            const got = relay.typedTurn(file, deps.dir, now);
            if (!got || got.at !== at) continue;
            const brief = cur.brief && cur.brief.at >= got.at ? cur.brief.status : null;
            typed = { text: got.text, status: brief, reply: brief ? [] : watch.replyStart(file, got.at) };
          } else {
            const got = otherTyped(id);
            if (!got || got.at <= (Number(t.typed[id]) || 0) || now - got.at > TYPED_RECENT_MS) continue;
            t.typed[id] = got.at;
            typed = { text: got.text, status: null, reply: got.reply };
          }
          const line = (typed.text.split(/\r?\n/).find((l) => l.trim()) || '').replace(/\s+/g, ' ').trim();
          list = list.filter((x) => !(x.id === id && x.what === 'done'));
          list.push({ id, what: 'typed', said: line.length > MAX_SAID ? line.slice(0, MAX_SAID) + '...' : line,
            status: typed.status, reply: typed.reply });
        }
        for (const id of Object.keys(t.typed)) if (!manages.includes(id)) delete t.typed[id];
        /* Conversations stopped for STALL_MS with rows in progress, told once for each turn that ended so. */
        const stalled = {};
        for (const id of manages) {
          if (ownerOf(id) !== steward) continue;
          const s = stallOf(id, after, t, now);
          if (s && Number(t.stalled[id]) !== s.since) list.push({ id, what: 'stalled', since: s.since, now, rows: s.rows });
          if (s) stalled[id] = s.since;
          else if (t.stalled[id] !== undefined) stalled[id] = t.stalled[id];
        }
        t.stalled = stalled;
        const unwatched = {};
        for (const id of manages) {
          if (ownerOf(id) !== steward) continue;
          const u = unwatchedOf(id, after, t, now);
          if (!u || u.watched) continue;
          const was = (t.unwatched && t.unwatched[id]) || {}, rows = {};
          for (const r of u.rows) {
            const key = r.num + '\n' + r.title, w = was[key];
            if (!w) {
              if (u.ready) { list.push({ id, what: 'unwatched', since: u.since, now, row: r, told: 0, last: false }); rows[key] = { first: now, sent: 1 }; }
              continue;
            }
            const due = w.sent <= UNWATCHED_AGAIN_MS.length && now - w.first >= UNWATCHED_AGAIN_MS[w.sent - 1];
            if (u.ready && due) {
              list.push({ id, what: 'unwatched', since: u.since, now, row: r, told: w.first, last: w.sent === UNWATCHED_AGAIN_MS.length });
              rows[key] = { first: w.first, sent: w.sent + 1 };
            } else rows[key] = w;
          }
          if (Object.keys(rows).length) unwatched[id] = rows;
        }
        t.unwatched = unwatched;
        /* Top-level rows a led conversation closed in turns that neither a supervisor nor the user started, looked for
           once it has stopped. Rows closed before this supervisor first looks at it as its lead are not news to it,
           except those closed after it became the lead when that was at most two looks before. With rows to tell, the
           record moves on only once the notice is sent (below), so a notice that reaches no inbox is made again at the
           next look. */
        const closed = {};
        for (const id of manages) {
          if (!keys.isClaude(id) || ownerOf(id) !== steward) continue;
          const was = t.closed[id], since = Math.max(Number((st.leads[id] || {}).at) || 0, now - 2 * WORK_CHECK_MS);
          const mark = was && Number.isFinite(was.at) && Array.isArray(was.titles) ? was : { at: Math.floor(since / 1000) * 1000, titles: [] };
          closed[id] = mark;
          if (!last.get(id) || !CLOSE_CHECKED.has(after.get(id))) continue;
          const c = closedOf(id, mark, now);
          if (c.rows.length) { list.push({ id, what: 'closed', rows: c.rows, upTo: c.upTo }); continue; }
          closed[id] = c.upTo;
          if (pending.has(steward)) pending.set(steward, pending.get(steward).filter((x) => !(x.id === id && x.what === 'closed')));
        }
        t.closed = closed;
        watch.save(deps.dir, steward, t);
      }
      // Read while the turn that ended is still the conversation's last; the notice can go out a while later.
      list = list.map((c) => (c.what === 'done' ? Object.assign({}, c, turnSaid(c.id)) : c));
      if (list.length) pending.set(steward, (pending.get(steward) || []).filter((c) => !list.some((x) => replaces(x, c))).concat(list));
    }
    states.clear();
    for (const [id, s] of after) states.set(id, s);
    asked.clear();
    for (const [id, c] of last) asked.set(id, c.questions);
    for (const [steward, list] of pending) {
      if (!table[steward] || now - (sentAt.get(steward) || 0) < NOTICE_GAP_MS) continue;
      const t = toldOf(steward), names = Object.assign({}, table[steward].names), details = {}, asks = {};
      const given = watch.loadGiven(deps.dir), giving = [];
      // The other supervisor the question was given to, when that one leads the conversation now.
      const holder = (id, k) => { const g = given[id] && given[id][k]; return g && g.steward !== steward && ownerOf(id) === g.steward ? g.steward : ''; };
      for (const c of list) {
        const now = last.get(c.id);
        if (!now || details[c.id]) continue;
        names[c.id] = now.title;
        if (ownerOf(c.id) !== steward) { details[c.id] = { state: NOTICE_STATE[now.state] || now.state, doing: now.doing, asks: [], waitingOn: '', held: [] }; continue; }
        // Skip the questions this supervisor was given or told of before, and those given to another supervisor.
        const before = t.asked[c.id] || [], qs = now.asks || [], rows = now.askRows || [], mine = [], held = [];
        asks[c.id] = qs.slice();
        qs.forEach((q, i) => {
          if (before.includes(q)) return;
          const k = rows[i] || q, h = holder(c.id, k);
          if (h) held.push({ text: q, steward: h, title: nameOf(h) });
          else { mine.push(q); giving.push([c.id, k]); }
        });
        let waitingOn = now.state !== 'prompt' ? '' : keys.isOther(c.id) ? otherWait(now.waitingFor) : watch.waitingOn(deps.transcriptOf(c.id));
        if (waitingOn) {
          const k = 'wait\n' + waitingOn, h = holder(c.id, k);
          if (h) { held.push({ text: 'it waits on ' + waitingOn, steward: h, title: nameOf(h) }); waitingOn = ''; } else giving.push([c.id, k]);
        }
        details[c.id] = { state: NOTICE_STATE[now.state] || now.state, doing: now.doing, asks: mine, waitingOn, held };
      }
      // Taken off before the post is awaited: a second pass running meanwhile would otherwise send the same notice.
      pending.delete(steward);
      sentAt.set(steward, now);
      const sent = await sendNotice(steward, stewards.noticeText(list, names, details, { tools: keys.isOther(steward) }));
      if (sent) {
        Object.assign(t.asked, asks);
        for (const id of Object.keys(t.asked)) if (!table[steward].manages.includes(id)) delete t.asked[id];
        for (const c of list) if (c.what === 'closed' && t.closed[c.id]) t.closed[c.id] = laterMark(t.closed[c.id], c.upTo);
        watch.save(deps.dir, steward, t);
        if (giving.length) {
          const fresh = watch.loadGiven(deps.dir);
          for (const [id, k] of giving) if (!fresh[id] || !fresh[id][k]) (fresh[id] = fresh[id] || {})[k] = { steward, at: now };
          watch.saveGiven(deps.dir, fresh, { now, current: (id) => (last.get(id) ? last.get(id).askRows || [] : null) });
        }
      }
      deps.log(`supervisor ${steward}: ${list.length} change(s) ${sent ? 'sent' : 'not sent, no inbox reached'}`);
    }
  };

  /* Shows a conversation: here if this window has its tab, otherwise by writing a request file for the window that has
     it; another agent's through Agent Plus, which itself says when no window has the conversation open. Returns 'here',
     'sent' or 'nowhere'. */
  const open = async (id) => {
    if (keys.isOther(id)) {
      const p = keys.parse(id), c = last.get(id);
      try { await deps.openOther({ sourceId: p.sourceId, sessionId: p.sessionId, title: c ? c.title : '', cwd: c ? c.cwd : '' }); return 'sent'; }
      catch (e) { deps.log('supervisor panel: ' + ((e && e.message) || e)); return 'nowhere'; }
    }
    if (typeof id !== 'string' || !SESSION.test(id)) return 'nowhere';
    if (deps.shownHere(id) && await deps.reveal(id)) return 'here';
    const w = windows().find((x) => x.pid !== process.pid && x.sessions.includes(id));
    if (!w) return 'nowhere';
    try {
      writeAtomic(path.join(deps.dir, WINDOWS_DIR, w.pid + OPEN_SUFFIX), JSON.stringify({ session: id, at: Date.now() }) + '\n');
      return 'sent';
    } catch (e) {
      deps.log('supervisor panel: ' + ((e && e.message) || e));
      return 'nowhere';
    }
  };
  /* Requests from other windows to show one of this window's conversations. The watch handles them at once; each pass
     also checks, in case the watch missed one. */
  const request = path.join(deps.dir, WINDOWS_DIR, process.pid + OPEN_SUFFIX);
  let requestWatch = null;
  const takeRequest = async (now = Date.now()) => {
    let d = null;
    try { d = JSON.parse(fs.readFileSync(request, 'utf8')); } catch (_) { return false; }
    try { fs.unlinkSync(request); } catch (_) { /* taken already */ }
    if (!d || typeof d.session !== 'string' || !(now - d.at < OPEN_FRESH_MS)) return false;
    if (!await deps.reveal(d.session)) return false;
    deps.focusWindow();
    return true;
  };
  /* When the plan dir moves while the window runs (src/data-folder.js), each watch is closed and started again on the new
     dir. */
  let requestWatchDir = '', relayWatchDir = '';
  const watchRequests = () => {
    const dir = path.join(deps.dir, WINDOWS_DIR);
    if (requestWatch && requestWatchDir === dir) return;
    if (requestWatch) { try { requestWatch.close(); } catch (_) { /* closed */ } requestWatch = null; }
    try {
      requestWatchDir = dir;
      requestWatch = fs.watch(dir, { persistent: false }, (event, name) => {
        forgetOthers();
        /* A window rewrites its entry for each page's heartbeat too. */
        if (name && ENTRY_NAME.test(name) && name !== process.pid + '.json') {
          if (agentIds && chaseUnlisted(chased, otherWindows().sessions, agentIds, Date.now()).due.length) changedSoon();
          return;
        }
        if (name && name !== process.pid + OPEN_SUFFIX) return;
        takeRequest().catch((e) => deps.log('supervisor panel: ' + ((e && e.message) || e)));
      });
      requestWatch.on('error', () => { try { requestWatch.close(); } catch (_) { /* closed */ } requestWatch = null; });
    } catch (_) { requestWatch = null; }
  };

  /* Turns a supervisor's "All, including new ones" (`which` 'all') or "New conversations" ('new') on or off. */
  const setSwitch = (steward, which, on) => {
    const t = stewards.read(deps.dir)[steward];
    const mine = t ? t.manages : [];
    if (which === 'all') {
      const list = on ? everyIds(steward, stewards.read(deps.dir)) : mine;
      return stewards.setManaged(steward, list, titlesOf(list), { dir: deps.dir, every: on, ticked: t && t.all ? t.ticked : mine,
        paths: plansOf(list), title: nameOf(steward) });
    }
    return stewards.setManaged(steward, mine, titlesOf(mine), { dir: deps.dir, later: on, before: otherKeys(), paths: plansOf(mine), title: nameOf(steward) });
  };
  /*
   * A Codex thread id is a UUID, as a Claude Code session id is, so a bare one reads as a Claude Code conversation.
   */
  const sameId = (a, b) => (keys.isClaude(a) && keys.isClaude(b) ? a.toLowerCase() === b.toLowerCase() : a === b);
  const othersWithId = (given) => {
    const g = String(given || '').trim();
    if (!g || g.includes(':')) return null;
    if (keys.isClaude(g)) {
      const id = g.toLowerCase();
      let file = '';
      try { file = typeof deps.transcriptOf === 'function' ? deps.transcriptOf(id) : ''; } catch (_) { file = ''; }
      if (last.has(id) || file) return null;
    }
    return [...last.keys()].filter((k) => keys.isOther(k) && sameId(keys.parse(k).sessionId, g));
  };
  const bareRefusal = (given, others) => {
    const g = String(given || '').trim();
    if (others.length === 1) {
      const k = others[0], n = nameOf(k);
      return `this conversation${n && n !== k ? ` ("${n}")` : ''} is in ${keys.labelOf(k)}, not in Claude Code; give ${k}`;
    }
    if (others.length) return `${others.length} conversations of other agents have the session id ${g}: ${others.join(', ')}; give the key of the one meant`;
    return `neither a Claude Code conversation nor another agent's conversation listed here has the session id ${g}; give a Claude Code `
      + `conversation's session id as it is, and another agent's conversation as <source id>:<session id>, such as codex:${g}`;
  };
  /* For a request other than a list change: the refusal when `id`, read as a Claude Code conversation, is another
     agent's conversation named by its session id alone; '' otherwise. The window does not change the key itself, since
     the script checked who leads the conversation under the key it was given. */
  const misnamed = (id) => { const o = othersWithId(id); return o && o.length ? bareRefusal(id, o) : ''; };
  const named = (given, steward, table, onList) => {
    const g = String(given || '').trim(), key = keys.managedId(g);
    const t = table[steward] || { manages: [], names: {} };
    if (onList) {
      /* An untick finds the conversation under either way of naming its session id, so that one ticked under the wrong
         one can be taken off. */
      const id = key ? keys.parse(key).sessionId : g;
      const hits = key && t.manages.includes(key) ? [key] : t.manages.filter((k) => sameId(keys.parse(k).sessionId, id));
      if (hits.length === 1) return { key: hits[0] };
    } else {
      const others = othersWithId(g);
      if (others && (others.length || keys.isClaude(g))) return { why: bareRefusal(g, others) };
    }
    if (key) return { key };
    const titleOf = (id) => (last.get(id) && last.get(id).title) || (t && t.names[id]) || '';
    const pool = onList ? t.manages : [...new Set([...last.keys()].concat(t.manages))];
    const hits = pool.filter((id) => titleOf(id) === g);
    if (hits.length === 1) return { key: hits[0] };
    if (!hits.length) return { why: `no conversation${onList ? ' on this supervisor\'s list' : ' open in a VS Code window'} has the title "${g}"; give its session id` };
    return { why: `${hits.length} conversations have the title "${g}" (${hits.join(', ')}); give the session id of the one meant` };
  };
  /*
   * Carries out an archive request of `steward`; src/relay.js has checked that the user made it. A conversation goes to
   * Agent Plus's archive() (stewardCore.archiveIn) only if the supervisor manages it and it is in none of the states in
   * BUSY_NOW; the others get the reason. One the panel does not list is looked up in `claude agents --json` and left
   * alone if a process or a working claude --bg job holds it, since its state is not known here.
   */
  const BUSY_NOW = { working: 'it is working', prompt: 'it is waiting for the user', background: 'it is running background work' };
  const archiveFor = async (steward, ids) => {
    const table = stewards.read(deps.dir);
    let records = null;
    try { const got = await deps.freshAgents(); records = got && Array.isArray(got.records) ? got.records : null; } catch (_) { records = null; }
    const results = [], go = [];
    for (const id of ids) {
      const c = last.get(id), title = nameOf(id);
      const no = (reason) => results.push({ sessionId: id, title: title !== id ? title : '', outcome: 'refused', reason });
      if (!stewards.manages(table, steward, id)) { no('it is not a conversation this supervisor manages'); continue; }
      if (c && BUSY_NOW[c.state]) { no(`${BUSY_NOW[c.state]}; archive it once it has stopped`); continue; }
      /* `claude agents --json` knows only Claude Code conversations; another agent's is judged by its state here. */
      const other = keys.isOther(id);
      if (!c && !records && !other) { no('it could not be checked that nothing runs it, since `claude agents --json` gave no list'); continue; }
      const held = c || other ? '' : relay.heldBy(records, id, deps.alive);
      if (held) { no(`${held}, and whether it is working is not known here`); continue; }
      go.push(id);
      results.push({ sessionId: id, title: title !== id ? title : '', outcome: '' });
    }
    const got = go.length ? await stewardCore.archiveIn(core(), go) : [];
    for (const r of results) {
      if (r.outcome) continue;
      const g = got.find((x) => x.sessionId === r.sessionId) || { outcome: 'refused', reason: 'Agent Plus gave no answer for it' };
      r.outcome = g.outcome;
      r.reason = g.outcome === 'notListed' ? 'no session list in an open VS Code window shows it' : g.reason;
    }
    if (go.length) render(true);
    return { outcome: 'submitted', reason: '', results };
  };

  /*
   * Carries out a supervisor's request to change its own list: `take` or `drop` one conversation, or turn `all` or `new`
   * on or off. The user made the request in that supervisor conversation, which src/relay.js checks.
   */
  const listChange = (steward, action, target) => {
    const refuse = (reason) => ({ outcome: 'refused', reason });
    if (!writes()) return refuse(NOT_SAVED);
    const table = stewards.read(deps.dir);
    if (!table[steward]) return refuse(stewards.stewardsOf(table, steward).length ? 'a supervisor manages this conversation' : 'this conversation is not a supervisor');
    const t = table[steward];
    const done = (reason) => { deps.changed(); render(true); return { outcome: 'submitted', reason }; };
    if (action === 'all' || action === 'new') {
      const on = target === 'on', name = action === 'all' ? 'All, including new ones' : 'New conversations';
      const was = action === 'all' ? t.all : !!t.newSince;
      if (was === on) return { outcome: 'submitted', reason: `${name} was already ${target}` };
      setSwitch(steward, action, on);
      return done(`${name} is now ${target} for this supervisor in the Supervisor panel`);
    }
    const n = named(target, steward, table, action === 'drop');
    if (n.why) return refuse(n.why);
    const id = n.key, label = `"${nameOf(id)}" (${id})`;
    if (action === 'take') {
      if (id === steward) return refuse('a supervisor does not manage itself');
      if (table[id]) return refuse(`${label} is a supervisor, so no supervisor can manage it`);
      if (!keys.isClaude(id) && !keys.allowed(id)) return refuse(`a supervisor cannot manage ${keys.labelOf(id)} conversations`);
      /* The user asked for it here, so from now on it moves only at the user's request. */
      if (stewards.claim(deps.dir, steward, [id])) deps.changed();
      if (t.manages.includes(id)) return { outcome: 'submitted', reason: `${label} was already ticked for this supervisor` };
      if (t.all && !(t.allSkip || []).includes(id)) return { outcome: 'submitted', reason: `All, including new ones, is on, so this supervisor manages ${label} already` };
      const r = stewards.tick(deps.dir, steward, id, { names: Object.assign(titlesOf(t.manages), { [id]: nameOf(id) }), paths: plansOf([id]), title: nameOf(steward),
        room: stewards.fullReason(t) ? roomOf(steward, { fresh: true }) : undefined });
      if (r.outcome === 'already') return { outcome: 'submitted', reason: `${label} was already ticked for this supervisor` };
      if (r.outcome !== 'ticked') return refuse(`${label} was not ticked: ${r.reason}${r.outcome === 'full' ? '; untick one first' : ''}`);
      return done(`${label} is now ticked for this supervisor in the Supervisor panel${madeRoom(steward, r.unticked, id)}`);
    }
    if (t.all) return refuse('All, including new ones, is on, so this supervisor manages every conversation; turn it off first with --all off');
    if (!t.manages.includes(id)) return refuse(`${label} is not on this supervisor's list`);
    stewards.setManaged(steward, t.manages.filter((x) => x !== id), titlesOf(t.manages), { dir: deps.dir, paths: plansOf(t.manages), title: nameOf(steward) });
    return done(`${label} is no longer ticked for this supervisor in the Supervisor panel`);
  };

  /*
   * Ticks `id` for supervisor `steward`, which has just opened it with --open or --resume
   * (src/relay.js). Returns { unticked, title } when a conversation left the full list to make room for `id`; true
   * when `id` is on the list, or when the list is full but "All, including new ones" covers `id`; otherwise false, or
   * the reason as a string. In a window that may not write the table, it returns true when `steward` already manages
   * `id`, and the reason otherwise.
   */
  const tickOpened = (steward, id, title) => {
    if (!writes()) return stewards.manages(stewards.read(deps.dir), steward, id) || NOT_SAVED;
    const t = stewards.read(deps.dir)[steward];
    if (!t) return false;
    const r = t.manages.includes(id) ? { outcome: 'already' }
      : stewards.tick(deps.dir, steward, id, { names: Object.assign(titlesOf(t.manages), { [id]: title }), title: nameOf(steward), opened: true,
        room: stewards.fullReason(t) ? roomOf(steward, { fresh: true }) : undefined });
    deps.changed();
    if (r.unticked) {
      madeRoom(steward, r.unticked, id);
      return { unticked: r.unticked, title: nameOf(r.unticked) !== r.unticked ? nameOf(r.unticked) : '' };
    }
    const managed = r.outcome === 'full' && stewards.manages(stewards.read(deps.dir), steward, id);
    return r.outcome === 'ticked' || r.outcome === 'already' || managed ? true : r.reason || false;
  };

  /*
   * Carries out a supervisor's request to move conversations it leads to `target` (stewards.transfer). src/relay.js
   * has checked that the user asked for it in that supervisor conversation. With `auto` there is one conversation,
   * which it has checked the supervisor may move without the user's request. The target is sent one notice that lists
   * them (leadChanged).
   */
  const transferFor = async (steward, target, ids, said, { auto = false, reason = '' } = {}) => {
    if (!writes()) return { outcome: 'refused', reason: NOT_SAVED };
    const who = (id) => { const n = nameOf(id); return n && n !== id ? `"${n}" (${id})` : id; };
    const into = stewards.read(deps.dir)[target];
    const room = into && into.manages.length + ids.length > stewards.MAX_MANAGED ? roomOf(target, { fresh: true }) : undefined;
    const out = stewards.transfer(deps.dir, steward, target, ids, { names: titlesOf(ids), paths: plansOf(ids), title: nameOf(target) !== target ? nameOf(target) : '', label: who, room,
      auto, reason });
    const results = out.results.map((r) => ({ key: r.key, title: nameOf(r.key) !== r.key ? nameOf(r.key) : '', outcome: r.outcome, reason: r.reason }));
    const moved = results.filter((r) => r.outcome === 'moved').length, them = moved === 1 ? 'it' : 'them';
    if (moved) { deps.changed(); render(true); }
    if (out.unticked.length) deps.log(`supervisor panel: ${out.unticked.map(who).join(', ')} left the full list of ${who(target)} to make room`);
    const made = out.unticked.length ? ` Its list was full, so ${out.unticked.length === 1 ? 'the conversation idle longest on it was' : `the ${out.unticked.length} conversations idle longest on it were`} `
      + `unticked to make room: ${out.unticked.map(who).join(', ')}.` : '';
    return { outcome: 'submitted', reason: '', results,
      targetLine: moved ? `${who(target)} ${out.supervisor ? '' : 'is a supervisor now and '}leads ${them}; Claude Code Plus sent it one notice that lists ${them}.${made}` : '' };
  };

  /* A supervisor's requests for a conversation this window shows, for a new one in a folder it has open, or to open one
     started in such a folder, and handoffs to a supervisor this window shows (src/relay.js).
     The folder is watched, and each pass also looks, in case the watch missed one or the folder did not exist yet when
     the watch was set. */
  let relayWatch = null, relaying = false, retrying = false;
  /*
   * Who is alive, for the table's leads (stewards.setLiveness): a supervisor shown in some live window. One that none
   * has shown for DEAD_AFTER_MS, as far as this window has seen, is gone; this window counts that time from when it
   * started. The window entries list only Claude Code conversations, so another agent's supervisor counts as alive and
   * keeps its leads.
   */
  const missingSince = new Map();
  const leadsSince = Date.now();
  /* CLAUDE_CODE_PLUS_LEAD_DEAD_MS shortens it for the window tests, which cannot wait ten minutes. */
  const DEAD_AFTER_MS = Number(process.env.CLAUDE_CODE_PLUS_LEAD_DEAD_MS) > 0 ? Number(process.env.CLAUDE_CODE_PLUS_LEAD_DEAD_MS) : 10 * 60 * 1000;
  const shownNow = () => new Set(deps.shownList().concat([...otherWindows().sessions]));
  /*
   * Whether a VS Code window shows supervisor `id` when that supervisor is another agent's conversation. Agent Plus
   * reports it in the `open` field of its stewardsOf() (docs/protocol.md) when asked about a conversation the
   * supervisor manages. Without that answer, or without such a conversation, the supervisor counts as shown, so that
   * nothing is reassigned on a guess. `table` is the supervisors table, when the caller has read it already.
   */
  const otherOpen = (id, table = stewards.read(deps.dir)) => {
    const c = core(), t = table[id], k = t && t.manages[0], me = keys.parse(id), p = k ? keys.parse(k) : null;
    if (!p || !me || !c || !Array.isArray(c.features) || !c.features.includes('stewardList') || typeof c.stewardsOf !== 'function') return true;
    let list = [];
    try { list = c.stewardsOf(p.sourceId, p.sessionId) || []; } catch (_) { return true; }
    const e = (Array.isArray(list) ? list : []).find((x) => x && x.sourceId === me.sourceId && x.sessionId === me.sessionId);
    return e ? e.open === true : true;
  };
  const aliveNow = (id) => (keys.isOther(id) ? otherOpen(id) : deps.shownHere(id) || deps.shownList().includes(id) || otherWindows().sessions.has(id));
  /*
   * Which window acts for another agent's supervisor, as the window showing a Claude Code supervisor acts for it: its
   * notices, its switches and its requests (src/relay.js). No window of this extension shows such a supervisor, so the
   * window with the lowest process id among those that write the table acts; every window reads that from the same
   * window entries.
   */
  const hostsOther = () => writes() && !otherWindows().list.some((w) => w && w.installed === true && w.pid < process.pid);
  /* Whether this window acts for supervisor `id`: it shows a Claude Code one; for another agent's, it hosts such
     supervisors and Agent Plus says a window shows that one. */
  const actsFor = (id, table) => (keys.isOther(id) ? hostsOther() && otherOpen(id, table) : deps.shownHere(id));
  const goneNow = (id) => {
    if (aliveNow(id)) { missingSince.delete(id); return false; }
    if (!missingSince.has(id)) missingSince.set(id, Date.now());
    return Date.now() - Math.max(missingSince.get(id), leadsSince) >= DEAD_AFTER_MS ? 'dead' : false;
  };
  stewards.setLiveness({ alive: aliveNow, gone: goneNow });
  /* Posts `text` as a notice to supervisor `id`: to the inbox socket of a Claude Code supervisor, or through Agent
     Plus's deliver() to another agent's. Resolves to false when the inbox or Agent Plus did not take the notice. */
  const postNotice = async (id, text) => sendNotice(id, `${stewards.NOTICE_HEAD}, not a message from the user. ${text}`);
  const sendNotice = async (id, text) => {
    /* Its last line says where it ends (src/notice-end.js), as Claude Code joins it with what the user types meanwhile. */
    const body = withEnd(text);
    if (keys.isOther(id)) return (await stewardCore.deliverTo(core(), id, body)).outcome === 'submitted';
    const rec = (deps.records() || []).find((r) => r && r.sessionId === id && typeof r.messagingSocketPath === 'string');
    return rec ? deps.post(rec.messagingSocketPath, body) : false;
  };
  const leadWords = { first: 'it was ticked for you first', opened: 'you opened it', new: 'a switch of yours added it first',
    migrated: 'you managed it first', takeover: 'the user agreed', panel: 'the user chose you in the Supervisor panel',
    dead: 'its lead was gone for 10 minutes', dropped: 'its lead stopped managing it', archived: 'its lead was archived' };
  /* Sends the notices for each change of lead this window made (stewards.onLeadChange). */
  const leadChanged = (changes) => {
    /* Conversations moved to another supervisor (transferFor): one notice for each supervisor they went to, and a
       notice of its own for each conversation moved with `auto`, whose lead entry has the intro "auto" and the reason. */
    const moved = new Map(), auto = [];
    const leadsAfter = changes.some((c) => c.why === 'handover' && c.to) ? stewards.state(deps.dir).leads : {};
    for (const c of changes) {
      if (c.why !== 'handover' || !c.to) continue;
      const e = leadsAfter[c.key];
      if (e && e.intro === 'auto') { auto.push(c); continue; }
      if (!moved.has(c.to)) moved.set(c.to, []);
      moved.get(c.to).push(c);
    }
    const fromOf = (list) => list.map((c) => c.from || (leadsAfter[c.key] && leadsAfter[c.key].was) || '').find(Boolean) || '';
    const named = (key) => { const t = nameOf(key); return t && t !== key ? `"${t}" (${key})` : key; };
    for (const [to, list] of moved) {
      const from = fromOf(list);
      const by = from ? quoted(nameOf(from), from) : 'another supervisor';
      const names = list.map((c) => named(c.key)).join(', ');
      postNotice(to, `The user, typing in ${by}, moved ${list.length === 1 ? 'a conversation' : `${list.length} conversations`} to you, so you `
        + `are ${list.length === 1 ? 'its' : 'their'} supervisor and lead ${list.length === 1 ? 'it' : 'them'} now: ${names}. Load the supervisor `
        + 'skill if you have not. Claude Code Plus starts your first message to each with a line saying how you got it. Go on with what the user asked.')
        .catch(() => {});
    }
    for (const c of auto) {
      const from = fromOf([c]), e = leadsAfter[c.key] || {};
      const by = from ? named(from) : 'Another supervisor';
      postNotice(c.to, `${by} moved ${named(c.key)} to you without the user's request; its "New conversations" switch had put that `
        + 'conversation on its list. It is on your list now, and you lead it. Load the supervisor skill if you have not. Claude Code Plus '
        + 'puts a line at the top of your first message to the conversation saying how it came to you.'
        + `${e.reason ? ` The reason given for the move: ${e.reason}` : ''}`)
        .catch(() => {});
    }
    for (const c of changes) {
      if (c.why === 'handover' && c.to) continue;
      /* A first lead is the user's tick or the supervisor's own opening, and the roster says so; a lead given when an
         older table is upgraded is announced to nobody. */
      if (['first', 'opened', 'new', 'migrated'].includes(c.why) && !c.from) continue;
      const name = nameOf(c.key) ? `"${nameOf(c.key)}"` : c.key;
      if (c.to) {
        const e = stewards.state(deps.dir).leads[c.key] || {};
        const was = c.from ? (nameOf(c.from) ? `"${nameOf(c.from)}"` : c.from) : '';
        const now = last.get(c.key);
        const where = now ? ` It is ${NOTICE_STATE[now.state] || now.state} now${(now.asks || []).length ? '; questions for the user: ' + now.asks.join(' | ') : ''}.` : '';
        const intro = e.intro ? ` Send it a first message: ${was ? `${was} ${relay.introWhy(e.intro).replace(' you ', ' it ').replace(/ you$/, ' it')}` : 'it had no lead'}, and Claude Code Plus starts your message with a line saying so.` : '';
        postNotice(c.to, `You lead ${name} (${c.key}) now: ${leadWords[c.why] || c.why}.${where}${intro} Go on with what the user asked.`)
          .catch(() => {});
      }
      if (c.from && c.from !== c.to && aliveNow(c.from) && leadsMod.candidates(stewards.read(deps.dir), c.key).includes(c.from)) {
        const by = c.to ? (nameOf(c.to) ? `"${nameOf(c.to)}"` : c.to) : 'no supervisor';
        postNotice(c.from, `You no longer lead ${name} (${c.key}); ${by} does. You observe it now and do not act on it.`).catch(() => {});
      }
    }
  };
  const leadHook = stewards.onLeadChange((changes) => { if (writes()) leadChanged(changes); });
  /*
   * "Lead it from here" on a row that supervisor `sup` observes. Once the user confirms in a modal dialog, `sup`
   * becomes its lead (stewards.takeLead). A lead that is alive hands the conversation over first and is told to send
   * its note, the same as for a take-over the user agreed to in a supervisor conversation (src/relay.js); stewards.js
   * makes the change when the note is in, or after HAND_OVER_MS. Returns takeLead's answer, or null when nothing was
   * asked or the user did not confirm.
   */
  const TAKE_OVER = 'Take over';
  const takeOver = async (sup, key) => {
    const st = leadsNow();
    if (leadsMod.roleOf(st.table, st.leads, sup, key) !== 'observer') { render(true); return null; }
    const lead = leadsMod.leadOf(st.table, st.leads, key), q = (id) => quoted(nameOf(id), id);
    const text = `Have ${q(sup)} lead ${q(key)}? ` + (lead ? `It is led by ${q(lead)} now; that one becomes an observer.` : 'No supervisor leads it now.');
    if (await noticeTime.warning(vscode, text, { modal: true }, TAKE_OVER) !== TAKE_OVER) return null;
    const r = stewards.takeLead(deps.dir, key, sup, { by: 'panel' });
    if (r.outcome === 'pending' && r.lead) {
      const sent = await postNotice(r.lead, relay.handOverAsked(key, q(key), q(sup), r.lead)).catch(() => false);
      deps.log(`supervisor panel: ${key} is handed over from ${r.lead} to ${sup}; ${sent ? 'told' : 'could not tell'} ${r.lead}`);
      noticeTime.info(vscode, `${q(r.lead)} hands ${q(key)} over first; the lead changes once its note is sent, `
        + `or in ${Math.round(stewards.HAND_OVER_MS / 60000)} minutes.`);
    } else if (r.outcome === 'refused') noticeTime.info(vscode, `${q(sup)} was not made the lead of ${q(key)}: ${r.reason}.`);
    deps.changed();
    render(true);
    return r;
  };
  const takeRelays = async () => {
    if (relaying || !deps.canShare() || deps.yields()) return;
    relaying = true;
    try {
      /* A conversation missing from the list, such as one just opened, gets the same name the one in front would;
         another agent's supervisor that a newly opened window does not list yet gets the title the table keeps for
         it. */
      const titleOf = (id) => {
        const kept = keys.isOther(id) ? ((stewards.read(deps.dir)[id] || {}).title || '') : '';
        const t = (last.get(id) && last.get(id).title) || kept
          || conversations.claudeTitle({ sessionId: id, name: '', cwd: '' }, deps.titles({ sessionId: id }), () => deps.readPlan(id));
        return t && t !== id ? t : '';
      };
      /* The window where another agent's supervisor is shown takes its requests (src/relay.js), and Agent Plus there
         confirms with that agent that the supervisor made them; the window hosting such supervisors refuses the requests
         of one that no window shows. */
      const relayDeps = { shownHere: deps.shownHere, hostsOther, stewards: () => stewards.read(deps.dir),
        showsOther: (key) => stewardCore.shownBy(core(), key).here, otherShownAnywhere: (key) => stewardCore.shownBy(core(), key).anywhere,
        deliverByAgentPlus: (id, text) => stewardCore.deliverTo(core(), id, text),
        confirm: stewardCore.confirmable(core()) ? (sourceId, sessionId, kind, text, details) => stewardCore.confirmIn(core(), sourceId, sessionId, kind, text, details) : null,
        userAtOther: (key) => { const st = cached.otherStates().get(key); return st ? st.lastUserAt || 0 : 0; },
        leadState: () => stewards.state(deps.dir), update: (fn, o) => (writes() ? stewards.update(deps.dir, fn, o) : null),
        alive: aliveNow, gone: goneNow, postNotice: (id, text) => postNotice(id, text),
        shownAnywhere: (id) => shownNow().has(id),
        transcriptOf: deps.transcriptOf, deliver: deps.deliver, listens: deps.listens, rename: deps.rename, titleRecordOf: deps.titleRecordOf, close: deps.close, open: deps.open,
        resume: deps.resume, folders: deps.windowFolders, windows: () => windows(), agents: deps.agentsFresh || deps.freshAgents,
        makeTemporary: deps.makeTemporary,
        records: deps.records, post: deps.post, titleOf, deliverOther: (key, text) => stewardCore.deliverTo(core(), key, text),
        renameOther: (key, title, how) => stewardCore.renameIn(core(), key, title, how),
        closeOther: (key, confirmed) => stewardCore.closeIn(core(), key, confirmed),
        setModel: (key, how) => stewardCore.modelIn(core(), key, how, deps.setModel ? () => deps.setModel(key, Object.assign({}, how, { shown: !!deps.shownHere(key) })) : null),
        resumeOther: (key, text) => stewardCore.resumeIn(core(), key, text, { title: nameOf(key) }),
        draft: (key, row, text, from) => stewardCore.draftIn(core(), key, row, text, from),
        later: (r) => deps.log(`supervisor relay to ${r.to}: ${r.outcome}${r.reason ? ' (' + r.reason + ')' : ''}`),
        manage: (steward, id) => tickOpened(steward, id, titleOf(id)),
        room: (steward) => roomOf(steward, { fresh: true }).length,
        list: listChange,
        misnamed,
        archive: archiveFor,
        transfer: transferFor,
        pageAt: () => (deps.pageAt ? deps.pageAt() : 0),
        pid: process.pid };
      for (const r of await relay.take(deps.dir, relayDeps)) {
        deps.log(`supervisor ${r.action === 'send' ? 'relay' : r.action} to ${r.to}: ${r.outcome}${r.reason ? ' (' + r.reason + ')' : ''}`);
      }
      /* Not awaited: a try waits up to 10 seconds for a panel, and the next requests should not wait behind it. */
      if (!retrying) {
        retrying = true;
        relay.retryQueued(deps.dir, relayDeps)
          .then((list) => {
            for (const r of list) if (r.outcome !== 'kept' || r.reason) deps.log(`supervisor relay kept for ${r.to}: ${r.outcome}${r.reason ? ' (' + r.reason + ')' : ''}`);
          }, (e) => deps.log('supervisor relay kept: ' + ((e && e.message) || e)))
          .then(() => { retrying = false; });
      }
    } catch (e) { deps.log('supervisor relay: ' + ((e && e.message) || e)); } finally { relaying = false; }
  };
  const watchRelays = () => {
    const dir = path.join(deps.dir, relay.RELAY_DIR);
    if (relayWatch && relayWatchDir === dir) return;
    if (relayWatch) { try { relayWatch.close(); } catch (_) { /* closed */ } relayWatch = null; }
    try {
      relayWatchDir = dir;
      relayWatch = fs.watch(dir, { persistent: false }, (event, name) => {
        if (name && !/^[0-9a-f-]{36}\.json$/i.test(name)) return;
        takeRelays();
      });
      relayWatch.on('error', () => { try { relayWatch.close(); } catch (_) { /* closed */ } relayWatch = null; });
    } catch (_) { relayWatch = null; }
  };

  /* Skipped while the panel is hidden and no supervisor here needs notices: a pass reads every plan and transcript end. */
  /* Said once per window. */
  let toldNewer = false;
  /*
   * A supervisor whose conversation is no longer on disk, deleted some other way than through this extension, is
   * forgotten: its entry would otherwise go on managing, and with All on lock every conversation's panel. To keep one
   * just started and not yet written, an entry is forgotten only once it has been unchanged for MISSING_AFTER_MS, its
   * conversation is open in no window and missing from this panel's list, and no project folder has its transcript. A
   * projects folder that cannot be read keeps every entry. Only with deps.projectsDir, the folder Claude Code keeps
   * transcripts in, and only for a Claude Code conversation: another agent keeps its transcripts elsewhere.
   */
  const MISSING_AFTER_MS = 3600e3, MISSING_EVERY_MS = 5 * 60e3;
  let missingAt = 0;
  /* The cached search (src/claude-files.js) finds most transcripts with one stat; only when it finds none does this
     look in every project folder. `listing()` gives the projects folder's entries, read once per pass, or null when it
     cannot be read. */
  const onDisk = (id, root, listing) => {
    if (transcriptOf(id, root)) return true;
    const dirs = listing();
    if (!dirs) return true;
    return dirs.some((d) => { try { return fs.existsSync(path.join(root, d, id + '.jsonl')); } catch (_) { return true; } });
  };
  const forgetMissing = (now = Date.now()) => {
    if (typeof deps.projectsDir !== 'function' || now - missingAt < MISSING_EVERY_MS) return;
    missingAt = now;
    const root = deps.projectsDir();
    let dirs;
    const listing = () => {
      if (dirs === undefined) { try { dirs = fs.readdirSync(root); } catch (_) { dirs = null; } }
      return dirs;
    };
    const gone = Object.entries(stewards.read(deps.dir))
      .filter(([id, t]) => keys.isClaude(id) && now - (t.at || 0) > MISSING_AFTER_MS && !aliveNow(id) && !last.has(id) && !onDisk(id, root, listing))
      .map(([id]) => id);
    if (!gone.length) return;
    stewards.forget(deps.dir, gone, { now });
    deps.log(`supervisor panel: forgot ${gone.length} supervisor${gone.length === 1 ? '' : 's'} whose conversation is no longer on disk: ${gone.join(', ')}`);
  };

  /*
   * Older builds let --take tick another agent's conversation by its bare session id, which reads as a Claude Code id,
   * so the list shows a Claude Code conversation that never runs. Once Agent Plus lists the conversation, the entry is
   * renamed to its key.
   */
  let misnamedAt = 0;
  const rekeyMisnamed = (now = Date.now()) => {
    if (now - misnamedAt < MISSING_EVERY_MS) return;
    misnamedAt = now;
    const table = stewards.read(deps.dir), seen = new Set();
    for (const t of Object.values(table)) {
      for (const id of t.manages.concat(t.allSkip || [], t.newSkip || [])) {
        if (seen.has(id) || !keys.isClaude(id)) continue;
        seen.add(id);
        const others = othersWithId(id);
        if (!others || others.length !== 1) continue;
        stewards.rekey(deps.dir, id, others[0], { now });
        deps.log(`supervisor panel: ${id} on a supervisor's list is ${others[0]}, so it is listed under that key now`);
      }
    }
  };

  let lastPassAt = 0;
  /* For chaseUnlisted. agentIds is null when the last read of the list failed or passes have stopped reading it. */
  let chased = new Map(), agentIds = null;
  const pass = async () => {
    if (!deps.enabled()) { agentIds = null; link.want(false); return; }
    if (busy) return;
    lastPassAt = Date.now();
    passing++;
    forgetOthers();
    try { await passOnce(); } finally { if (--passing === 0) forgetOthers(); }
  };
  /*
   * Agent Plus reports a change to its list (link above) many times while another agent's conversation runs a turn.
   * Each burst of such changes gets one pass, CHANGED_MS after its last change but at most CHANGED_MAX_MS after its
   * first, and never sooner than CHANGED_GAP_MS after the previous pass. The regular pass every REFRESH_MS still runs.
   */
  const CHANGED_MS = 1000, CHANGED_MAX_MS = 3000, CHANGED_GAP_MS = 2000;
  let changedTimer = 0, burstAt = 0;
  const changedSoon = () => {
    const now = Date.now();
    if (changedTimer) clearTimeout(changedTimer); else burstAt = now;
    const due = Math.max(Math.min(now + CHANGED_MS, burstAt + CHANGED_MAX_MS), lastPassAt + CHANGED_GAP_MS);
    changedTimer = setTimeout(() => { changedTimer = 0; pass(); }, Math.max(0, due - now));
  };
  const passOnce = async () => {
    publish();
    watchRequests();
    await takeRequest();
    watchRelays();
    await takeRelays();
    // Listening keeps Agent Plus's list and attention files current (src/steward-core.js), so it is done only while
    // this window needs them.
    const needed = (view && view.visible) || Object.keys(stewards.read(deps.dir))
      .some((id) => (keys.isOther(id) ? hostsOther() || stewardCore.shownBy(core(), id).here : deps.shownHere(id)));
    link.want(needed);
    if (!needed) { agentIds = null; return; }
    busy = true;
    try {
      let r = await deps.freshAgents();
      if (typeof deps.rereadAgents === 'function') {
        const merged = (x) => (x && x.records ? waiting.merge(x.records) : null);
        agentIds = merged(r);
        const c = chaseUnlisted(chased, otherWindows().sessions, agentIds, Date.now());
        chased = c.tried;
        if (c.due.length) {
          deps.rereadAgents();
          r = await deps.freshAgents();
          agentIds = merged(r);
        }
      }
      if (planSeen.size > 1000) planSeen.clear();
      recorded = recordedPaths();
      last = gather(r && r.records, cached);
      if (writes()) {
        const v = stewards.newer(deps.dir);
        if (v && !toldNewer) {
          toldNewer = true;
          deps.log(`supervisor panel: stewards.json is version ${v}, from a later build of Claude Code Plus; this window reads it and does not write it`);
        }
        if (stewards.migrate(deps.dir)) deps.log('supervisor panel: rewrote stewards.json so that no supervisor is on a list');
        forgetMissing();
        rekeyMisnamed();
        const names = {};
        for (const [id, c] of last) names[id] = c.title;
        stewards.rename(names, { dir: deps.dir });
        syncEvery();
      }
      render();
      await notify();
    } catch (e) {
      deps.log('supervisor panel: ' + ((e && e.message) || e));
    } finally { busy = false; }
  };

  const onMessage = async (m) => {
    const front = frontNow();
    if (m && m.type === 'ready') { if (view) view.webview.postMessage({ type: 'body', html: shown || '' }); return; }
    if (m && m.type === 'stop-old' && typeof m.id === 'string') {
      const p = deps.stopDuplicate ? deps.stopDuplicate(m.id) : null;
      noticeTime.info(vscode, p ? `Stopped process ${p.pid} of that conversation.`
        : 'That conversation is no longer run by more than one process, or its old process could not be stopped.');
      /* Without this, the row would say two processes until the next poll: the list is read every half second until the
         stopped process has left it, for five seconds at most. */
      if (p && deps.rereadDuplicates) {
        let tries = 0;
        const again = () => {
          try { deps.rereadDuplicates(); } catch (_) { /* the next poll reads it */ }
          render();
          const group = deps.duplicates ? deps.duplicates().get(m.id) : null;
          if (group && group.some((x) => x && x.pid === p.pid) && ++tries < 10) setTimeout(again, 500);
        };
        setTimeout(again, 300);
      }
      return;
    }
    if (m && m.type === 'open' && typeof m.id === 'string') {
      if (await open(m.id) === 'nowhere') noticeTime.info(vscode, 'That conversation is not open in any VS Code window on this machine.');
      return;
    }
    if (m && m.type === 'reload') { await deps.reload(); return; }
    if (m && m.type === 'subject') { subject = typeof m.key === 'string' ? keys.managedId(m.key) : ''; render(true); return; }
    if (!m || !front) return;
    if (!writes()) {
      if (deps.replaced()) { tellStale(); render(true); }
      return;
    }
    const table = stewards.read(deps.dir);
    /* The conversation in front is managed by another supervisor (stewards.js setIn): its panel is greyed out, and a
       click that reaches here anyway changes nothing. */
    if (!table[front] && stewards.stewardsOf(table, front).length) { render(true); return; }
    if (m.type === 'take-lead' && typeof m.id === 'string') { await takeOver(front, m.id); return; }
    const mine = new Set(table[front] ? table[front].manages : []);
    if (m.type === 'every' || m.type === 'later') {
      setSwitch(front, m.type === 'every' ? 'all' : 'new', m.on === true);
      render(true);
      deps.changed();
      return;
    }
    // While it manages all, nothing can be unticked or ticked by hand.
    if (table[front] && table[front].all) return;
    const free = (id) => !lockOf(table, id).lock;
    if (m.type === 'toggle' && typeof m.id === 'string') { if (!m.on) mine.delete(m.id); else if (free(m.id)) mine.add(m.id); }
    else if (m.type === 'group' && typeof m.key === 'string') {
      const g = model(last, front).groups.find((x) => x.key === m.key);
      for (const c of g ? g.rows : []) { if (!m.on) mine.delete(c.sessionId); else if (!c.lock) mine.add(c.sessionId); }
    }
    else if (m.type === 'all') for (const c of model(last, front).rows) { if (!c.lock) mine.add(c.sessionId); }
    else if (m.type === 'none') mine.clear();
    else if (m.type === 'drop-hidden') for (const id of model(last, front).hiddenIds) mine.delete(id);
    else return;
    /* Ticks that would take a supervisor's list past MAX_MANAGED go one at a time, each unticking a conversation that
       may make room (roomOf). */
    const had = table[front] ? table[front].manages : [], adding = [...mine].filter((id) => !had.includes(id));
    if (table[front] && adding.length && had.length + adding.length > stewards.MAX_MANAGED) {
      const room = roomOf(front, { fresh: true });
      for (const id of adding) {
        const r = stewards.tick(deps.dir, front, id, { names: titlesOf([id]), paths: plansOf([id]), title: nameOf(front), room });
        if (r.outcome === 'full') break;
        madeRoom(front, r.unticked, id);
      }
    } else stewards.setManaged(front, [...mine], titlesOf(mine), { dir: deps.dir, paths: plansOf(mine), title: nameOf(front) });
    /* A box ticked by the user that "New conversations" had ticked a moment before: the user's tick is what counts. An
       untick takes the conversation out of "byNew" with the list. */
    if (m.type === 'toggle' && m.on && had.includes(m.id)) stewards.claim(deps.dir, front, [m.id]);
    render(true);
    deps.changed();
  };

  const provider = {
    resolveWebviewView(v) {
      view = v;
      v.webview.options = { enableScripts: true };
      v.webview.onDidReceiveMessage((m) => { onMessage(m).catch((e) => deps.log('supervisor panel: ' + ((e && e.message) || e))); });
      /* Passes do not read the list while the panel is hidden. When it is shown again, read the list at once, so that it does
         not show the old list until the next pass. */
      v.onDidChangeVisibility(() => { shown = null; render(); if (v.visible) pass(); });
      v.onDidDispose(() => { if (view === v) view = null; });
      shown = null;
      render();
      pass();
    },
  };
  const reg = vscode.window.registerWebviewViewProvider(VIEW, provider, { webviewOptions: { retainContextWhenHidden: false } });
  const themeWatch = envelope.onEnvelopeChange(vscode, () => render());
  timer = setInterval(() => {
    const now = frontKey();
    if (now !== lastFront) { lastFront = now; render(); }
    pass();
  }, REFRESH_MS);
  return {
    dispose() {
      leadHook.dispose();
      try { relay.release(deps.dir, process.pid); } catch (_) { /* another window's sweep answers this one's requests */ }
      clearInterval(timer);
      if (changedTimer) clearTimeout(changedTimer);
      link.dispose();
      reg.dispose();
      themeWatch.dispose();
      if (requestWatch) { try { requestWatch.close(); } catch (_) { /* closed */ } }
      if (relayWatch) { try { relayWatch.close(); } catch (_) { /* closed */ } }
      if (published) windowEntries.withdraw(deps.dir);
    },
    /* Called when the tab in front changes. The entry is written first, so that other windows learn of a tab
       just opened here before the next pass. */
    refresh() { publish(); render(); },
    /* Brings the panel forward at supervisor `key`'s list. When `key` is the Claude Code conversation in front, the
       choice stays on "The conversation in front". */
    async show(key) {
      const k = keys.managedId(typeof key === 'string' ? key : '');
      subject = k && k !== (deps.otherFront() ? '' : deps.activeChat()) ? k : '';
      render(true);
      await vscode.commands.executeCommand(`${VIEW}.focus`);
    },
    /* Given null when the registration with Agent Plus ends. */
    attachCore(next) { link.attach(next); },
    open,
    /* Whether this window keeps the files every window shares; writesTable decides. */
    keepsShared: () => writes(),
    /* The title the panel uses for a conversation. */
    titleOf: (id) => nameOf(id),
    _gather: gather, _model: model, _notify: notify, _pass: pass, _onMessage: onMessage, _takeRequest: takeRequest, _syncEvery: syncEvery,
    _takeRelays: takeRelays, _absentSince: () => absentSince, _archive: archiveFor, _transfer: transferFor, _writes: writes, _last: () => last, _listening: () => link.listening(), _listChange: listChange, _tickOpened: tickOpened, _misnamed: misnamed,
    _takeOver: takeOver, _subject: () => subject,
  };
}

module.exports = { create, gather, grouped, doingRows, waitedOn, otherWait, body, shell, writesTable, frontTitle, chaseUnlisted, VIEW, REFRESH_MS, NOTICE_GAP_MS,
  WORK_CHECK_MS, WINDOWS_DIR, UNTITLED_FRONT, CHASE_TRIES, CHASE_GAP_MS };
