// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Claude Code does not count a message from another session as the user's consent, but it does count one that its panel
 * sends as the user's own, the way it sends what is typed into the input. A supervisor speaks for the user in the
 * conversations it manages, so the plugin's hooks/steward-relay.py leaves its message as a request in RELAY_DIR of the
 * plan directory, and the panel of a window showing the conversation sends it as the user's message
 * (src/page/91-direct-send.js), or types it into the input where it cannot (src/page/91-answer.js).
 *
 * The same requests carry the supervisor's other actions on the conversations it manages: `rename` gives one a new title,
 * `close` closes its editor tab, and `open` starts a new conversation in the window that has the folder `to` open,
 * typing `text` as its first message. A conversation is only closed, never deleted.
 *
 * `resume` opens a stored conversation that no window shows, in an editor tab of the window whose first folder is the
 * one Claude Code files the conversation under (Claude Code looks for a window's conversations only there, src/
 * claude-files.js filedUnder), and then sends it `text` if there is any. `open` likewise goes to a window whose first
 * folder is `to`, since Claude Code starts a new conversation there. It is refused while a window shows the
 * conversation or a process runs it, so that it never runs twice. `handoff` goes the other way: a conversation hands
 * something it thinks belongs elsewhere to its lead supervisor (`from` is then the one asking). A window showing the lead
 * takes it and posts it to the lead's inbox as a notice, never as the user's message.
 *
 * Every message a supervisor sends starts with a line naming that supervisor (fromLine in src/stewards.js). A window that
 * sends one records it in SENDS_FILE; the supervisors' lists show the latest one.
 *
 * When the panel showing the conversation does not answer a plain message, as when its window has lost its connection
 * or its Mac's screen is off, the message is kept in QUEUED_DIR rather than given up; the panel typed nothing.
 * retryQueued() sends it as it is once a window showing the conversation hears from its panels again. It is dropped
 * once the same supervisor sends that conversation a newer message, and it is not sent once the supervisor no longer
 * leads the conversation or the conversation is gone. Retrying stops QUEUE_GIVE_UP_MS after the message was kept, and
 * the supervisor that sent it gets one notice saying which message, to whom and why.
 *
 * Only a conversation's lead acts on it (src/steward-leads.js): a send, draft, rename, close, resume, archive or hand-over
 * from any other supervisor is refused, with the lead named, and so is one written under an earlier lead term. The
 * check is made against the table as it is when the window acts: it is read again after waiting for the transcript.
 * `take-lead` is how an observer becomes the lead: with `ask` it records the question the supervisor puts to the user
 * and returns its wording; without `ask`, it acts on the user's yes, which counts only when the user typed it in the
 * supervisor conversation after the question. A lead that is alive then hands the conversation over with `hand-over`,
 * whose note reaches the conversation first; stewards.js makes the change itself when the old lead is gone or has not
 * handed over in time.
 *
 * An `archive` request names Claude Code conversations in `ids`, the first of them also in `to`. deps.archive decides for
 * each whether it may be archived in Agent Plus's session list and says why not. As with the list actions below, the
 * request is carried out only when the user asked for it. No request deletes a conversation: only the user does that,
 * by hand, in the session list.
 *
 * `take`, `drop`, `all` and `new` change the asking supervisor's own list: they tick or untick one conversation, or turn
 * "All, including new ones" or "New conversations" on or off (`to` is the conversation, or "on" or "off"). Only the
 * user may ask for that, in the supervisor conversation itself: the window that shows the supervisor carries one out only
 * when the latest message before the tool call is one the user typed there (typedBefore). Messages from another
 * session, notices, handoffs, rows Claude Code wrote and texts Claude Code Plus typed into the panel for someone else
 * (TYPED_DIR) do not count.
 *
 * A `transfer` moves the conversations in `ids` to supervisor `to` (src/stewards.js transfer). The user asks for it in
 * the supervisor conversation, and the window finds that message within SAID_MS before the call (saidBefore). A
 * transfer with `auto` is the supervisor's own decision instead and needs no message from the user. It moves exactly
 * one conversation, to a conversation that is a supervisor already. That conversation must be in the supervisor's
 * "byNew" in stewards.json, the ones "New conversations" put on its list and the user has not ticked, unticked or moved
 * since, and no other supervisor may lead it. Its call must carry --auto and `text`, the supervisor's reason, which the
 * target's first message to the conversation quotes (introLine).
 *
 * Any process can write a request file. A window carries one out only if the asker's own transcript has the tool call
 * that ran steward-relay.py for it in the last RAN_MS (ranBy), with the action's flag, at most once per call, and only
 * if the asker may ask for it. Most actions need the conversation's lead. `open`, the list actions and `take-lead` need
 * only a supervisor; a `resume` is also carried out when no running supervisor manages the conversation
 * (managersOf); a `handoff` needs the asking conversation to have a lead. For an archive, that call names every
 * conversation in the request.
 *
 * Another agent's conversation takes only a plain send and a draft; its `to` is a key `<source id>:<session id>`
 * (src/steward-keys.js), and Agent Plus's deliver() passes the text on to the window that can type into it
 * (src/steward-core.js). The window
 * that shows the supervisor takes such a request, since it can read the supervisor's transcript for the tool call; the
 * deliver() it then awaits can take some 40 seconds, so take() goes on to the other requests meanwhile.
 *
 * `draft` gives Agent Plus's answerDraft() `text` as the suggested answer to the question on plan row `row`; nothing is
 * sent, and the user reads, changes and sends it from the Answer view. Only the lead may ask, and the window that shows
 * the supervisor takes the request, whatever conversation it names, and reports the outcome Agent Plus returns.
 *
 * A supervisor may be another agent's conversation, named by its key in `steward` (src/steward-keys.js). All of its
 * requests go to the window where its own agent's extension shows it (deps.showsOther), since only there can Agent Plus
 * ask that agent about them; that window passes a message on to a Claude Code conversation shown in another window
 * through Agent Plus's deliver(). While no window shows it, the window that hosts such supervisors (deps.hostsOther)
 * takes its requests and refuses them, saying why. Such a supervisor cannot ask for `open`, `resume`, `close`,
 * `archive`, `transfer` or `draft` (CLAUDE_ONLY): they open or close conversations, or need the supervisor's Claude
 * Code project folder or transcript, and a window refuses them at once. For its other requests the window has no
 * transcript to find the call in: the request carries the call (`caller`, `via` and `call`, as Agent Plus's
 * supervising.py writes them), and Agent Plus's confirmRequest() asks the supervisor's own agent whether its
 * conversation made it (confirmOther). For what only the user may ask for, the window goes by when that agent last saw
 * the user type there (userSaidOther). Notices and handoffs reach such a supervisor through Agent Plus's deliver()
 * (postHandoff).
 *
 * A conversation a supervisor opened with `open` or `resume` is then ticked for it in stewards.json, as the user would
 * tick it in the Supervisor panel, and the supervisor leads it unless another one already does. The window that opened
 * it does this, if that window may write the table (writesTable in src/steward-view.js); a supervisor of all
 * conversations gets the tick too, which would otherwise wait for the next pass of the panel in its own window. On a
 * full list (MAX_MANAGED in src/stewards.js) the conversation opened takes the place of the longest idle one not in
 * use (deps.room counts those, src/steward-view.js roomOf), and the answer names that one in `madeRoom`. When the list
 * is full and none of it can make room, an open or a resume is refused before anything is opened, unless the supervisor
 * manages that conversation already or would by "All, including new ones". When the tick fails anyway, the answer has
 * `ticked` false and, when the window knows it, `tickedReason`.
 *
 *   <plan dir>/relay/<id>.v4.json       { id, steward, from, action, to, text, row, confirmed, ask, temp, term, seq, at }
 *                                       written by steward-relay.py (an older script wrote <id>.json, with no term)
 *   <plan dir>/relay/<id>.taken-<pid>   the request, claimed by window <pid> with a rename
 *   <plan dir>/relay/<id>.doing-<pid>   the same once the window has started to act on the conversation
 *   <plan dir>/relay/<id>.opening       the window process opening conversation <id> for a resume
 *   <plan dir>/relay/<id>.result.json   { outcome, reason, sessionId, opened, ticked, tickedReason, madeRoom: { key, title },
 *                                       temporary, temporaryReason, window, steward, stewardTitle, said }
 *                                       read and removed by steward-relay.py
 *   <plan dir>/relay/sent.json          { "<asker> <to> <tool call id> <action>": <ms> }
 *   <plan dir>/relay/sends.json         { "<key>": [{ steward, title, at, text }] }, the last SENDS_KEEP_MS
 *   <plan dir>/relay/queued/<id>.json   { id, steward, to, text, signed, title, at, term, intro, key, queuedAt, lastTry,
 *                                       tries, reason, gaveUp }: a message kept to be sent again
 *   <plan dir>/relay/queued/<id>.trying-<pid>  the same, claimed by window <pid> while it tries
 *   <plan dir>/typed/<hash>             the time Claude Code Plus typed a text with that hash (textHash in
 *                                       src/stewards.js) into a panel for someone else; kept TYPED_KEEP_MS
 */
const fs = require('fs');
const path = require('path');
const { SESSION, writeAtomic, filedUnder, backLines, BACK_CHUNK } = require('./claude-files');
const { realPath } = require('./folders');
const os = require('os');
const sentCheck = require('./sent-check');
const titleRecord = require('./title-record');
const stewardTable = require('./stewards');
const leads = require('./steward-leads');
const keys = require('./steward-keys');
const { typedAt, notTypedText, fromConversation } = require('./activity');
const { withLock, writeLocked } = require('./file-lock');
const { withEnd, splitEnd } = require('./notice-end');

const RELAY_DIR = 'relay';
/* steward-relay.py names its requests <id>.v4.json, and a window of an earlier build takes only <id>.json, so that
   window never carries out a request without checking the lead. */
const REQUEST = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\.v4)?\.json$/i;
/* Requests older than this are dropped; steward-relay.py stops waiting before then. */
const MAX_AGE_MS = 60000;
const RAN_MS = 5 * 60000;
/* Bytes read from the end of the supervisor's transcript to find that call. */
const TAIL_BYTES = 2 * 1024 * 1024;
const MAX_TEXT = 4000;
/* The answer quotes at most this many characters of the user's message that asked for a move. */
const MAX_SAID = 200;
/* The flag each action is run with; a plain message has none. */
const FLAGS = { rename: '--rename', close: '--close', open: '--open', resume: '--resume', handoff: '--handoff',
  take: '--take', drop: '--drop', all: '--all', new: '--new', archive: '--archive', 'take-lead': '--take-lead', 'hand-over': '--hand-over',
  transfer: '--transfer', draft: '--draft', model: '--model' };
/* Actions on a conversation only its lead may ask for (src/steward-leads.js). */
const LEAD_ONLY = ['send', 'rename', 'close', 'resume', 'hand-over', 'draft', 'model'];
/* A plan row number, as steward-relay.py --draft and Agent Plus's answerDraft() take it. */
const ROW = /^[0-9]+(\.[0-9]+)*$/;
const ASK = '--ask';
/* Marks a transfer the supervisor makes without the user's request. */
const AUTO = '--auto';
const ACTIONS = ['send', ...Object.keys(FLAGS)];
const LIST = ['take', 'drop', 'all', 'new'];
/* Actions only the user asks for, typing in the supervisor conversation; the supervisor's window carries them out. */
const USER_ONLY = [...LIST, 'archive', 'transfer'];
/* Actions only a Claude Code supervisor may ask for. */
const CLAUDE_ONLY = { open: 'open a new conversation', resume: 'resume a stored conversation', close: 'close a conversation\'s tab',
  archive: 'archive conversations', transfer: 'move conversations to another supervisor', draft: 'suggest an answer as a draft' };
const CONFIRM_UPDATE = 'the Agent Plus in this window cannot check that another agent\'s conversation made this request; update it';
/* The key of the supervisor that sent a request. */
const askerOf = (req) => keys.managedId(req.steward) || String(req.steward || '').toLowerCase();
/* Agent Plus archives at most this many in one call (src/steward-core.js). */
const ARCHIVE_MAX = 50;
/* A move to another supervisor names at most this many conversations, the most a list holds (src/stewards.js). */
const TRANSFER_MAX = 100;
/* How long after the user asked for a move a supervisor may still carry it out. */
const SAID_MS = 30 * 60000;
/* How far back saidBefore may read: a busy supervisor's transcript can grow by more than TAIL_BYTES within SAID_MS. */
const SAID_BYTES = 64 * 1024 * 1024;

/* For backLines(): how far back to read transcript `file`, starting at TAIL_BYTES and doubling, until the first of its
   lines that has a time is older than `since`, the whole file is read, or SAID_BYTES have been read. */
const sinceMore = (file, since) => (bytes, size) => {
  if (bytes >= SAID_BYTES) return 0;
  const t = firstStamp(file, size - bytes, size);
  return t !== null && t < since ? 0 : bytes * 2;
};
const STAMP = Buffer.from('"timestamp":"');
/* The parsed time in line `buf`, as /"timestamp":"([^"]+)"/ finds it, or undefined when there is none. */
const stampIn = (buf) => {
  for (let i = buf.indexOf(STAMP); i !== -1; i = buf.indexOf(STAMP, i + 1)) {
    const from = i + STAMP.length, q = buf.indexOf(0x22, from);
    if (q === -1) return undefined;
    if (q > from) return Date.parse(buf.toString('utf8', from, q));
  }
  return undefined;
};
/* The first time found reading forwards through the lines of `file` that start after offset `from` and before `size`;
   null when none of them has one. Only asked where the part read back is widened, a few times at most. */
function firstStamp(file, from, size) {
  let fd;
  try { fd = fs.openSync(file, 'r'); } catch (_) { return null; }
  try {
    let pos = from, carry = null, first = true;
    while (pos < size) {
      const n = Math.min(BACK_CHUNK, size - pos), buf = Buffer.alloc(n);
      const got = fs.readSync(fd, buf, 0, n, pos);
      if (!got) break;
      pos += got;
      const data = carry ? Buffer.concat([carry, buf.subarray(0, got)]) : buf.subarray(0, got);
      let start = 0;
      for (let nl = data.indexOf(0x0a); nl !== -1; nl = data.indexOf(0x0a, start)) {
        /* The bytes up to the first newline end a line that starts before `from`. */
        if (!first) { const t = stampIn(data.subarray(start, nl)); if (t !== undefined) return t; }
        first = false;
        start = nl + 1;
      }
      carry = data.subarray(start);
    }
    if (!first && carry && carry.length) { const t = stampIn(carry); if (t !== undefined) return t; }
    return null;
  } catch (_) {
    return null;
  } finally {
    try { fs.closeSync(fd); } catch (_) { /* closed */ }
  }
}
const SWITCHES = ['all', 'new'];
const CONFIRMED = '--confirmed';
const SENT_FILE = 'sent.json';
/* Claude Code writes a tool call to the transcript a moment after the command starts, and a window can read the
   script's request before that; so the transcript is read again after each of these waits before refusing. */
const RAN_WAITS_MS = [500, 1000, 2000, 3000];
const SENT_KEEP_MS = 24 * 3600000;
const SENDS_FILE = 'sends.json';
/* steward-relay.py looks back 30 minutes; the record keeps a little more. */
const SENDS_KEEP_MS = 60 * 60000;
const MAX_SENT_TEXT = 300;
const TYPED_DIR = 'typed';
const TYPED_KEEP_MS = 24 * 3600000;
const SCRIPT = 'steward-relay.py';
/* How long a resumed conversation's panel may take to show it, and then to have a message input that takes the text. */
const RESUME_SHOW_MS = 30000;
/* How long a long conversation may take to load once its tab is open. */
const RESUME_LOAD_MS = 180000;
const RESUME_SEND_MS = 20000;
/* How long steward-relay.py waits for a resume's answer, as RESUME_WAIT_SECONDS there. After that it tells the
   supervisor that the message will be typed once the conversation loads. */
const RESUME_SCRIPT_WAIT_MS = 110000;
/* How much of an unsent message the notice quotes. */
const MAX_LATE_TEXT = 600;
const RESUME_ASK_MS = 500;
const RESUME_RETRY_MS = 1000;
const QUEUED_DIR = 'queued';
/* How long the window keeps trying a kept message before giving it up; CLAUDE_CODE_PLUS_QUEUE_GIVE_UP_MS shortens it
   for the window tests. Thirty minutes covers a screen that went dark for a while, and a message older than that may
   no longer fit. */
const QUEUE_GIVE_UP_MS = Number(process.env.CLAUDE_CODE_PLUS_QUEUE_GIVE_UP_MS) > 0 ? Number(process.env.CLAUDE_CODE_PLUS_QUEUE_GIVE_UP_MS) : 30 * 60000;
/* A kept message is tried at most once per QUEUE_RETRY_MS, once a panel of the window has sent its heartbeat
   (src/page/99-sweep.js, every minute) since the last try, and every QUEUE_IDLE_RETRY_MS without one. Each try
   holds the conversation's line for up to the 10 seconds a panel has to answer. CLAUDE_CODE_PLUS_QUEUE_RETRY_MS sets
   both for the window tests. */
const RETRY_ENV = Number(process.env.CLAUDE_CODE_PLUS_QUEUE_RETRY_MS) > 0 ? Number(process.env.CLAUDE_CODE_PLUS_QUEUE_RETRY_MS) : 0;
const QUEUE_RETRY_MS = RETRY_ENV || 60000;
const QUEUE_IDLE_RETRY_MS = RETRY_ENV || 5 * 60000;
/* A give-up notice that no inbox took is posted again on later passes for up to this long; after that the message is
   deleted. */
const QUEUE_KEEP_MS = 24 * 3600000;
const QUEUED = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.json$/i;
const TRYING = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.trying-(\d+)$/i;
/* Characters of a dropped message quoted in the answer to the message that replaced it. */
const MAX_DROPPED = 80;

/*
 * The tool call in the asker's transcript that ran steward-relay.py for this request, as { id, at }, or null: the
 * supervisor's, or for a handoff that of the conversation handing off. It must be the asker's own, not a subagent's, at
 * most RAN_MS old, and its command must contain `to` (a session id; for `open`, the folder; for `take` and `drop`, what
 * the supervisor named), the text and each of `also`; the line that runs the script must carry the flag of `action` and none of the
 * others, with --confirmed when `confirmed` is set, --temp when `temp` is, `row` as a word of its own when given, and, for a switch,
 * the value right after the flag. For a transfer, `auto` is true or false, and the line has --auto exactly when it is
 * true; for the other actions it is null. A subagent's call that would otherwise match sets found.sidechain. The newest
 * of the asker's own calls that names the conversation and the text but is missing a flag, or has one too many, sets
 * found.flag to what is wrong with it, and the refusal says so. Claude Code writes a tool call to the transcript before
 * running it, so the call is already there while the script waits for an answer.
 *
 * A flag counts as a word of its own wherever the shell splits it off: at the start or end of the line, next to a
 * space, or next to one of the operators ; & | ( ) < >, as in `--ask; echo done`.
 */
const word = (w) => new RegExp(`(?:^|(?<=[\\s;&|()<>]))${w}(?=$|[\\s;&|()<>])`);
/* The lines of shell command `c` without the bodies of its here-documents. */
const commandLines = (c) => {
  const out = [];
  let end = null;
  for (const l of c.split('\n')) {
    if (end !== null) { if (l.replace(/^\t+/, '') === end) end = null; continue; }
    out.push(l);
    const m = /(?<!<)<<(?!<)-?\s*(['"]?)([A-Za-z_]\w*)\1/.exec(l);
    if (m) end = m[2];
  }
  return out;
};
function ranBy(file, to, text, now = Date.now(), action = 'send', confirmed = false, found = {}, also = [], ask = null, temp = false, row = '', auto = null) {
  const rowWord = row ? word(row.replace(/\./g, '\\.')) : null;
  let tail = '';
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const size = fs.fstatSync(fd).size, from = Math.max(0, size - TAIL_BYTES);
    const buf = Buffer.alloc(size - from);
    const got = fs.readSync(fd, buf, 0, buf.length, from);
    tail = buf.toString('utf8', 0, got);
    if (from > 0) tail = tail.slice(tail.indexOf('\n') + 1);
  } catch (_) { return null; } finally { if (fd !== undefined) try { fs.closeSync(fd); } catch (_) { /* closed */ } }
  const lines = tail.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (line.indexOf('"tool_use"') === -1 || line.indexOf(SCRIPT) === -1) continue;
    let r;
    try { r = JSON.parse(line); } catch (_) { continue; }
    if (!r || r.type !== 'assistant' || !r.message || !Array.isArray(r.message.content)) continue;
    const at = Date.parse(r.timestamp);
    if (!(now - at <= RAN_MS) || at > now + 60000) continue;
    for (const b of r.message.content) {
      const c = b && b.type === 'tool_use' && b.input && typeof b.input.command === 'string' ? b.input.command.replace(/\r\n/g, '\n') : '';
      if (!c.includes(SCRIPT) || !c.toLowerCase().includes(to.toLowerCase()) || !c.includes(text)) continue;
      if (also.some((x) => !c.toLowerCase().includes(x))) continue;
      /* Flags are read from the command that runs the script, not from the text after it. One call can run the script
         more than once. `to` and the text are looked for in the whole call, since a here-document puts them on later
         lines. */
      const misses = (line) => {
        if (FLAGS[action] && !word(FLAGS[action]).test(line)) return `its line has no ${FLAGS[action]} of its own`;
        const extra = Object.entries(FLAGS).find(([a, flag]) => a !== action && word(flag).test(line));
        if (extra) return `its line has ${extra[1]} as well`;
        if (confirmed && !line.includes(CONFIRMED)) return `its line has no ${CONFIRMED}`;
        if (temp && !word('--temp').test(line)) return 'its line has no --temp';
        if (rowWord && !rowWord.test(line)) return `its line does not name row ${row} as a word of its own`;
        if (ask !== null && word(ASK).test(line) !== ask) return ask ? `its line has no ${ASK} of its own` : `its line has ${ASK}, which only asks the question`;
        if (auto !== null && word(AUTO).test(line) !== auto) {
          return auto ? `its line has no ${AUTO} of its own` : `its line has ${AUTO}, which moves a conversation without the user's request`;
        }
        if (SWITCHES.includes(action) && !new RegExp(`(?:^|(?<=[\\s;&|()<>]))${FLAGS[action]}\\s+${to}(?=$|[\\s;&|()<>])`).test(line)) {
          return `its line does not have ${FLAGS[action]} ${to}`;
        }
        return '';
      };
      const why = commandLines(c).flatMap((l) => l.split(/&&|\|\||;/)).filter((l) => l.includes(SCRIPT)).map(misses);
      if (!why.includes('')) { if (!found.flag && !r.isSidechain) found.flag = why[0]; continue; }
      if (r.isSidechain) { found.sidechain = true; continue; }
      return { id: String(b.id || r.uuid || ''), at };
    }
  }
  return null;
}

function readSent(dir, now) {
  let d = {};
  try { d = JSON.parse(fs.readFileSync(path.join(dir, SENT_FILE), 'utf8')) || {}; } catch (_) { /* none yet */ }
  for (const [k, at] of Object.entries(d)) if (!(typeof at === 'number' && now - at < SENT_KEEP_MS)) delete d[k];
  return d;
}

function noteSend(dir, key, steward, title, text, now) {
  try { withLock(path.join(dir, SENDS_FILE), () => noteSendLocked(dir, key, steward, title, text, now)); } catch (_) { /* this send is then not listed */ }
}
function noteSendLocked(dir, key, steward, title, text, now) {
  let d = {};
  try { d = JSON.parse(fs.readFileSync(path.join(dir, SENDS_FILE), 'utf8')) || {}; } catch (_) { /* none yet */ }
  const out = {};
  for (const [k, list] of Object.entries(d && typeof d === 'object' ? d : {})) {
    const kept = (Array.isArray(list) ? list : []).filter((e) => e && typeof e.at === 'number' && now - e.at < SENDS_KEEP_MS);
    if (kept.length) out[k] = kept;
  }
  out[key] = (out[key] || []).concat([{ steward, title: title || '', at: now, text: String(text).slice(0, MAX_SENT_TEXT) }]);
  writeLocked(path.join(dir, SENDS_FILE), JSON.stringify(out) + '\n');
}

/*
 * Records each text that Claude Code Plus types into a Claude Code panel when the user of that panel did not write it,
 * so that a supervisor's list does not change for a message the user never typed (typedBefore). `planDir` is the plan
 * directory. Entries older than TYPED_KEEP_MS are removed now and then.
 */
let typedPruned = 0;
function noteTyped(planDir, text, now = Date.now()) {
  const dir = path.join(planDir, TYPED_DIR);
  try {
    fs.mkdirSync(dir, { recursive: true });
    writeAtomic(path.join(dir, stewardTable.textHash(text)), String(now) + '\n');
  } catch (_) { return false; }
  if (now - typedPruned > 3600000) {
    typedPruned = now;
    try {
      for (const n of fs.readdirSync(dir)) {
        const f = path.join(dir, n);
        try { if (now - fs.statSync(f).mtimeMs > TYPED_KEEP_MS) fs.unlinkSync(f); } catch (_) { /* taken meanwhile */ }
      }
    } catch (_) { /* pruned next time */ }
  }
  return true;
}

function typedForOthers(planDir, text, now) {
  let at = 0;
  try { at = Number(fs.readFileSync(path.join(planDir, TYPED_DIR, stewardTable.textHash(text)), 'utf8')) || 0; } catch (_) { return false; }
  return now - at < TYPED_KEEP_MS;
}

/* Sends to other agents' conversations still waiting for deliver(). */
const inFlight = new Set();
/* The sent.json keys of the requests being carried out in this window, so that a second request from the same call is
   refused while the first is still being carried out. */
const carrying = new Set();
/* Resolves once those have their results, for tests. */
const settled = () => Promise.all([...inFlight, ...queues.values()]);

/*
 * The requests for one conversation are carried out one after another, in the order steward-relay.py numbered them
 * (`seq`, then `at`), and those for different conversations side by side, so that a resume that takes minutes holds up
 * nothing but what comes after it for the same conversation. Across windows the same order holds: a window does not
 * take a request while one of lower `seq` for the same conversation is still unanswered somewhere (waitingBehind).
 */
const queues = new Map();
function queueOf(action, to, req) {
  if (action === 'open') return 'open ' + to;
  if (action === 'handoff') return 'handoff ' + String(req.from || '').toLowerCase();
  if (LIST.includes(action) || action === 'take-lead') return 'list ' + askerOf(req);
  return to;
}
function enqueue(line, job) {
  const run = (queues.get(line) || Promise.resolve()).then(job);
  const tail = run.catch(() => {});
  queues.set(line, tail);
  tail.then(() => { if (queues.get(line) === tail) queues.delete(line); });
  return run;
}
/* Conversations being opened by a resume in this window: a plain send to one waits until the resume is done. */
const resuming = new Set();

/*
 * The file of each request this window has taken and not yet answered, by id: <id>.taken-<pid> until it starts to act
 * on the conversation, <id>.doing-<pid> from then. release() hands them back when the window goes away, and another
 * window's sweep does the same for a window that died: a request not started yet is put back for any window to take,
 * and one that was started is answered as uncertain, since its effect is not known.
 */
const holding = new Map();
const CLAIM = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(taken|doing)-(\d+)$/i;
function alive(pid) {
  try { process.kill(pid, 0); return true; } catch (e) { return !!e && e.code === 'EPERM'; }
}
function handBack(dir, id, file, started, pid, now) {
  if (!started) {
    let req = null;
    try { req = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { req = null; }
    if (req && now - req.at < MAX_AGE_MS) {
      try { fs.renameSync(file, path.join(dir, id + '.v4.json')); return; } catch (_) { /* answered below */ }
    }
  }
  const result = started
    ? { outcome: 'uncertain', reason: `the VS Code window (process ${pid}) that was carrying it out closed or reloaded before it answered; check the conversation before you do it again (request ${id})` }
    : { outcome: 'notReceived', reason: `the VS Code window (process ${pid}) that took it closed before it started, and it was too old to hand to another window` };
  try { writeAtomic(path.join(dir, id + '.result.json'), JSON.stringify(result) + '\n'); } catch (_) { /* the script reports no answer */ }
  try { fs.unlinkSync(file); } catch (_) { /* gone */ }
}
/* Requests taken by a window whose process is gone. */
function sweep(dir, names, pid, now) {
  for (const name of names) {
    const m = CLAIM.exec(name);
    if (!m || Number(m[3]) === pid || alive(Number(m[3]))) continue;
    handBack(dir, m[1], path.join(dir, name), m[2] === 'doing', Number(m[3]), now);
  }
}
/* Hands back the requests this window holds when it closes or reloads; `pid` is its process. */
function release(planDir, pid = process.pid, now = Date.now()) {
  const dir = path.join(planDir, RELAY_DIR);
  for (const [id, h] of [...holding]) {
    if (h.dir !== dir) continue;
    holding.delete(id);
    handBack(dir, id, h.file, h.started, pid, now);
  }
}
const targetOf = (req) => {
  const action = req.action === undefined ? 'send' : req.action;
  return action === 'open' || LIST.includes(action) ? String(req.to || '') : keys.managedId(req.to) || String(req.to || '').toLowerCase();
};
function waitingBehind(dir, names, req, id, now) {
  if (typeof req.seq !== 'number') return false;
  const target = targetOf(req);
  for (const name of names) {
    const m = REQUEST.exec(name) || CLAIM.exec(name);
    if (!m || m[1] === id || names.includes(m[1] + '.result.json')) continue;
    let other = null;
    try { other = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')); } catch (_) { continue; }
    if (!other || !(now - other.at < MAX_AGE_MS) || targetOf(other) !== target || typeof other.seq !== 'number') continue;
    if (other.seq < req.seq || (other.seq === req.seq && other.at < req.at)) return true;
  }
  return false;
}

/*
 * Carries out the requests in `planDir` for conversations this window shows, the `open` requests for its first folder,
 * the `resume` requests for a conversation that Claude Code in this window can open (opensHere), and the `handoff`
 * requests to a supervisor it shows. deps: shownHere(id), showsOther(key) and otherShownAnywhere(key) -> whether this
 * window, or any, shows a supervisor that is another agent's conversation, hostsOther() -> whether this window takes the
 * requests of such a supervisor that no window shows, deliverByAgentPlus(id, text) -> Promise<{ outcome, reason }> for
 * a Claude Code conversation in another window, folders() -> this window's folders, first first, stewards() ->
 * the supervisors table (src/stewards.js), transcriptOf(id), deliver(id, text), rename(id, title), close(id, confirmed),
 * open(folder, text) and resume(id, text) -> Promise<{ outcome, reason, sessionId, opened }> (open's sessionId is the
 * new conversation's, when known), manage(steward, id) to tick a conversation for the supervisor, which returns false when
 * this window may not, windows() -> the windows' entries { pid, name, folders, sessions }, agents() -> Promise<{
 * records, error }> from `claude agents --json`, records() -> the live session records and post(address, text) for a
 * handoff, deliverOther(key, text) -> Promise<{ outcome, reason }> for another agent's conversation, draft(key, row, text,
 * from) -> Promise<{ outcome, reason }> for a draft, `from` being the supervisor's title, later(result),
 * called when such a send has its result, titleOf(id), misnamed(id) -> the refusal when `id`, a session id given without
 * its source id, names another agent's conversation ('' otherwise), pid, now(), and sleep(ms) for tests. Returns the results it
 * wrote; a send to another agent's conversation reports to later() instead.
 */
function take(planDir, deps) {
  const dir = path.join(planDir, RELAY_DIR);
  let names;
  try { names = fs.readdirSync(dir); } catch (_) { return Promise.resolve([]); }
  const now = deps.now ? deps.now() : Date.now();
  sweep(dir, names, deps.pid, now);
  const found = [];
  for (const name of names) {
    const m = REQUEST.exec(name);
    if (!m) continue;
    const file = path.join(dir, name);
    let req;
    try { req = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { continue; }
    if (!req || typeof req.to !== 'string' || !(now - req.at < MAX_AGE_MS)) {
      if (req && now - req.at >= MAX_AGE_MS) { try { fs.unlinkSync(file); } catch (_) { /* taken meanwhile */ } }
      continue;
    }
    found.push({ id: m[1], file, req });
  }
  found.sort((a, b) => ((typeof a.req.seq === 'number' ? a.req.seq : 0) - (typeof b.req.seq === 'number' ? b.req.seq : 0))
    || (Number(a.req.at) - Number(b.req.at)) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  /* Everything up to here, and every claim below, happens before take() first waits, so that two passes running at once
     never take the same request twice in this window. */
  const runs = [];
  for (const { id, file, req } of found) {
    const action = req.action === undefined ? 'send' : req.action;
    const to = action === 'open' || LIST.includes(action) ? req.to : keys.managedId(req.to) || req.to.toLowerCase();
    if (!takesHere(action, to, deps, req)) continue;
    if (!queues.has(dir + ' ' + queueOf(action, to, req)) && waitingBehind(dir, names, req, id, now)) continue;
    const taken = path.join(dir, `${id}.taken-${deps.pid}`);
    try { fs.renameSync(file, taken); } catch (_) { continue; }
    const held = { dir, file: taken, started: false };
    holding.set(id, held);
    /* Called just before the window acts on the conversation: from then on, a window that goes away leaves the request
       answered as uncertain. */
    const begin = () => {
      const doing = path.join(dir, `${id}.doing-${deps.pid}`);
      try { fs.renameSync(held.file, doing); held.file = doing; } catch (_) { /* answered as it is */ }
      held.started = true;
    };
    const finish = (result) => {
      // Handed back by release() meanwhile: the window that has it now answers it.
      if (holding.get(id) !== held) return Object.assign({ id, action, to, released: true }, result);
      holding.delete(id);
      if (action === 'resume') result.window = deps.pid;
      try { writeAtomic(path.join(dir, id + '.result.json'), JSON.stringify(result) + '\n'); } catch (_) { /* the script reports no answer */ }
      try { fs.unlinkSync(held.file); } catch (_) { /* gone */ }
      return Object.assign({ id, action, to }, result);
    };
    const run = enqueue(dir + ' ' + queueOf(action, to, req),
      () => (holding.get(id) === held ? carryOut(Object.assign({}, req, { id }), action, to, dir, deps, now, begin) : { outcome: 'released', reason: '' }))
      .catch((e) => ({ outcome: 'uncertain', reason: String((e && e.message) || e).slice(0, 200) }))
      .then(finish)
      .then(async (r) => { if (action === 'resume' && !r.released) await tellLate(req, r, dir, deps); return r; });
    if (keys.isOther(to)) {
      const p = run.then((r) => { try { if (deps.later) deps.later(r); } catch (_) { /* not logged */ } });
      inFlight.add(p);
      p.then(() => inFlight.delete(p));
      continue;
    }
    runs.push(run);
  }
  return Promise.all(runs);
}

function lateText(id, title, reason, text) {
  const words = String(text || '');
  return `${stewardTable.NOTICE_HEAD}, not a message from the user: the message you gave with --resume for `
    + `${title ? `"${title}" (${id})` : id} was not sent: ${reason}. Your command had stopped waiting for the answer by then. `
    + 'Send the message again; once a window shows the conversation, a plain send reaches it there. The message was:\n'
    + (words.length > MAX_LATE_TEXT ? words.slice(0, MAX_LATE_TEXT) + '...' : words);
}

/* Once its command has stopped waiting, the supervisor learns that the message was not sent only from this notice. */
async function tellLate(req, r, dir, deps) {
  const at = deps.now ? deps.now() : Date.now();
  if (!req.text || r.outcome === 'submitted' || r.outcome === 'refused' || !(at - req.at >= RESUME_SCRIPT_WAIT_MS)) return;
  const asker = String(req.steward || '').toLowerCase();
  if (!SESSION.test(asker)) return;
  const title = (deps.titleOf && deps.titleOf(r.to)) || '';
  const told = await postHandoff(asker, lateText(r.to, title, r.reason || r.outcome, req.text), deps);
  r.told = told.outcome === 'submitted';
  /* No command reads it now. */
  if (r.told) { try { fs.unlinkSync(path.join(dir, r.id + '.result.json')); } catch (_) { /* gone */ } }
}

/* A message on one line, cut to MAX_DROPPED characters. */
const firstWords = (text) => {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  return t.length > MAX_DROPPED ? t.slice(0, MAX_DROPPED) + '...' : t;
};
const clockOf = (ms) => new Date(ms).toISOString().slice(11, 16) + ' UTC';
/* A panel's reason minus its closing clause that it never types the text: a kept message may still be sent later. */
const plainWhy = (why) => String(why || '').replace(/, and it never types the text after that$/, '');
const spanOf = (ms) => (ms >= 60000 ? `${Math.round(ms / 60000)} minutes` : `${Math.round(ms / 1000)} seconds`);

function readQueued(qdir) {
  let names;
  try { names = fs.readdirSync(qdir); } catch (_) { return []; }
  const out = [];
  for (const name of names) {
    const m = QUEUED.exec(name);
    if (!m) continue;
    const file = path.join(qdir, name);
    let e = null;
    try { e = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { continue; }
    if (e && e.id === m[1] && typeof e.to === 'string' && typeof e.steward === 'string') out.push({ file, e });
  }
  return out.sort((a, b) => Number(a.e.at) - Number(b.e.at));
}

/* Drops the messages that supervisor `steward` sent conversation `to` before time `before` and that are still kept;
   returns their first words. */
function dropQueued(dir, steward, to, before) {
  const out = [];
  for (const { file, e } of readQueued(path.join(dir, QUEUED_DIR))) {
    if (e.steward !== steward || e.to !== to || !(Number(e.at) < before)) continue;
    try { fs.unlinkSync(file); out.push(firstWords(e.text)); } catch (_) { /* being tried meanwhile */ }
  }
  return out;
}

/* Keeps message `e` of a send that the panel did not answer (`why`), in place of the ones the same supervisor kept
   for the conversation before it; returns the answer for steward-relay.py, which prints its reason after "Not sent:". */
function keep(dir, e, why, now) {
  const qdir = path.join(dir, QUEUED_DIR);
  const replaced = dropQueued(dir, e.steward, e.to, Number(e.at) + 1);
  try {
    fs.mkdirSync(qdir, { recursive: true });
    writeAtomic(path.join(qdir, e.id + '.json'), JSON.stringify(Object.assign({}, e, { queuedAt: now, lastTry: now, tries: 1, reason: plainWhy(why) })) + '\n');
  } catch (_) { return { outcome: 'notReceived', reason: why }; }
  return { outcome: 'queued', reason: `${plainWhy(why)}, so nothing was typed. Claude Code Plus has queued the message: it sends it as it is once that panel answers again, `
    + 'unless you send this conversation a newer message first, which replaces it, or you no longer lead it by then. '
    + `If it is still not sent ${spanOf(QUEUE_GIVE_UP_MS)} from now, a notice tells you; do not send it again meanwhile.`
    + (replaced.length ? ` It replaces the earlier message you sent it that was still kept: ${replaced.map((w) => `"${w}"`).join(', ')}.` : '') };
}

/* The notice that a kept message was given up, or, with `unclear`, that it may have been sent. */
function queuedText(e, title, why, unclear) {
  const words = String(e.text || '');
  const name = title ? `"${title}" (${e.to})` : e.to;
  const kept = `queued at ${clockOf(Number(e.queuedAt))} because the panel showing it did not answer`;
  return `${stewardTable.NOTICE_HEAD}, not a message from the user: ` + (unclear
    ? `it is unclear whether the message you sent ${name}, ${kept}, reached it: ${why}. Check its latest messages before you send it again.`
    : `the message you sent ${name}, ${kept}, was not sent: ${why}. Claude Code Plus no longer tries to send it; send it again if it still applies.`)
    + ' The message was:\n' + (words.length > MAX_LATE_TEXT ? words.slice(0, MAX_LATE_TEXT) + '...' : words);
}

/* The kept messages being tried in this window, by id. */
const trying = new Set();

/*
 * Tries the kept messages (keep()). A window tries one for a conversation it shows when it is due (QUEUE_RETRY_MS);
 * any window drops one that a newer message of the same supervisor replaces, and gives up one that has been kept
 * QUEUE_GIVE_UP_MS, posting the notice to its supervisor. deps as for take(), with pageAt() for the time a panel of
 * this window last sent its heartbeat. Returns { id, to, steward, outcome, reason } for each it looked at: submitted,
 * superseded, gaveUp, uncertain (given up as maybe sent), or kept.
 */
function retryQueued(planDir, deps) {
  const dir = path.join(planDir, RELAY_DIR), qdir = path.join(dir, QUEUED_DIR);
  let names;
  try { names = fs.readdirSync(qdir); } catch (_) { return Promise.resolve([]); }
  const now = deps.now ? deps.now() : Date.now();
  /* One claimed by a window that went away is put back; the transcript check below keeps it from being sent twice. */
  for (const name of names) {
    const m = TRYING.exec(name);
    if (!m || Number(m[2]) === deps.pid || alive(Number(m[2]))) continue;
    try { fs.renameSync(path.join(qdir, name), path.join(qdir, m[1] + '.json')); } catch (_) { /* put back by another window */ }
  }
  const all = readQueued(qdir);
  const heard = deps.pageAt ? Number(deps.pageAt()) || 0 : 0;
  const runs = [];
  for (const { file, e } of all) {
    if (trying.has(e.id)) continue;
    const newer = all.some((o) => o.e !== e && o.e.steward === e.steward && o.e.to === e.to && Number(o.e.at) > Number(e.at));
    const expired = now - Number(e.queuedAt) >= QUEUE_GIVE_UP_MS;
    const here = !!deps.shownHere && deps.shownHere(e.to);
    const last = Number(e.lastTry) || 0;
    const due = now - last >= QUEUE_RETRY_MS && (heard > last || now - last >= QUEUE_IDLE_RETRY_MS);
    if (!newer && !e.gaveUp && !expired && !(here && due)) continue;
    const claimed = path.join(qdir, `${e.id}.trying-${deps.pid}`);
    try { fs.renameSync(file, claimed); } catch (_) { continue; }
    trying.add(e.id);
    const job = () => tryQueued(e, { dir, qdir, claimed, newer, expired, here, deps });
    runs.push((here && !newer ? enqueue(dir + ' ' + e.to, job) : Promise.resolve().then(job))
      .catch((err) => {
        try { fs.renameSync(claimed, path.join(qdir, e.id + '.json')); } catch (_) { /* put back by a sweep */ }
        return { id: e.id, to: e.to, steward: e.steward, outcome: 'kept', reason: String((err && err.message) || err).slice(0, 200) };
      })
      .then((r) => { trying.delete(e.id); return r; }));
  }
  const p = Promise.all(runs);
  inFlight.add(p);
  p.then(() => inFlight.delete(p));
  return p;
}

async function tryQueued(e, { dir, qdir, claimed, newer, expired, here, deps }) {
  const clock = () => (deps.now ? deps.now() : Date.now());
  const said = (outcome, reason) => ({ id: e.id, to: e.to, steward: e.steward, outcome, reason });
  const done = (outcome, reason = '') => { try { fs.unlinkSync(claimed); } catch (_) { /* gone */ } return said(outcome, reason); };
  const back = (changes, reason) => {
    Object.assign(e, changes);
    try { writeAtomic(path.join(qdir, e.id + '.json'), JSON.stringify(e) + '\n'); fs.unlinkSync(claimed); } catch (_) { /* a sweep puts the claim back */ }
    return said('kept', reason);
  };
  const title = (deps.titleOf && deps.titleOf(e.to)) || '';
  const giveUp = async (why, unclear = false) => {
    const told = await postHandoff(e.steward, queuedText(e, title, why, unclear), deps);
    if (told.outcome === 'submitted' || clock() - Number(e.queuedAt) >= QUEUE_KEEP_MS) return done(unclear ? 'uncertain' : 'gaveUp', why);
    return back({ gaveUp: { why, unclear } }, `its supervisor was not told that it was given up: ${told.reason}`);
  };
  if (newer) return done('superseded', 'the supervisor sent the conversation a newer message');
  if (e.gaveUp) return giveUp(String(e.gaveUp.why || ''), e.gaveUp.unclear === true);
  const file = deps.transcriptOf ? deps.transcriptOf(e.to) : '';
  if (!file) return giveUp('the conversation is no longer on disk');
  const st = leadState(deps);
  if (!manages(st.table, e.steward, e.to)) return giveUp('you no longer manage that conversation');
  const no = notLead(st, e.steward, e.to, { term: e.term }, deps);
  if (no) return giveUp(no.replace(/\.$/, ''));
  if (sentCheck.seen(sentCheck.tail(file), e.signed, Number(e.queuedAt) - 1000) === 'sent') return done('submitted', 'the conversation has it already');
  const stale = () => `it could not be sent for ${spanOf(QUEUE_GIVE_UP_MS)}; the last try said that ${e.reason}`
    + (deps.shownAnywhere && !deps.shownAnywhere(e.to) ? ', and no VS Code window shows the conversation now' : '');
  if (!here) return expired ? giveUp(stale()) : back({}, '');
  const r = await deps.deliver(e.to, e.signed, { patient: true });
  if (r && r.outcome === 'submitted') {
    noteSend(dir, e.to, e.steward, e.title || '', e.text, clock());
    if (e.intro && deps.update) {
      deps.update(({ leads: L }) => { if (L[e.to] && L[e.to].lead === e.steward) { L[e.to] = Object.assign({}, L[e.to]); delete L[e.to].intro; } });
    }
    return done('submitted');
  }
  if (r && r.outcome === 'uncertain') return giveUp(r.reason || 'the panel gave no answer', true);
  e.reason = plainWhy((r && r.reason) || 'it was not sent');
  e.tries = (Number(e.tries) || 0) + 1;
  if (expired) return giveUp(stale());
  return back({ lastTry: clock() }, e.reason);
}

/*
 * Whether Claude Code in a window with `folders` open finds the stored conversation `id`. It looks only in the
 * projects/ folder named after the window's first folder (after the home folder in a window with none), going by that
 * folder's path or by the path its symbolic links lead to.
 */
function opensHere(id, folders, find) {
  const file = find ? find(id) : '';
  if (!file) return false;
  const first = (folders || [])[0] || os.homedir();
  const dir = path.basename(path.dirname(file));
  return filedUnder(dir, first) || filedUnder(dir, realPath(first));
}

/* Whether this window's first folder is `folder`, through symbolic links on either side. */
const caseOf = process.platform === 'win32' || process.platform === 'darwin' ? (s) => s.toLowerCase() : (s) => s;
const firstFolderIs = (folders, folder) => !!(folders || [])[0] && caseOf(realPath(folders[0])) === caseOf(realPath(folder));

/* Whether this window takes the requests that go to the window showing supervisor `s`; for another agent's
   supervisor, see the top of this file. */
const showsSupervisor = (s, deps) => {
  if (!keys.isOther(s)) return deps.shownHere(s);
  const hosts = !!deps.hostsOther && deps.hostsOther() === true;
  if (typeof deps.showsOther !== 'function') return hosts;
  return deps.showsOther(s) === true || (hosts && !(deps.otherShownAnywhere && deps.otherShownAnywhere(s)));
};
/* The refusal for a request from another agent's supervisor while no VS Code window shows it. */
const unshown = (asker) => `no VS Code window shows this supervisor conversation in ${keys.labelOf(asker)}, so ${keys.labelOf(asker)} cannot confirm `
  + 'that it made the request; the user opens it in a VS Code window with Agent Plus and Claude Code Plus, and then the tool can be called again';

const misnamed = (id, deps) => (typeof deps.misnamed === 'function' ? deps.misnamed(id) || '' : '');

/* Whether this window is the one to carry out a request for `action` to `to`. */
function takesHere(action, to, deps, req) {
  const asker = askerOf(req);
  if (keys.isOther(asker)) return showsSupervisor(asker, deps);
  if (action === 'open') return path.isAbsolute(to) && !!deps.folders && firstFolderIs(deps.folders(), to);
  if (action === 'handoff') {
    const lead = leadNow(deps, String(req.from || '').toLowerCase());
    return !!lead && showsSupervisor(lead, deps);
  }
  if (action === 'take-lead') return showsSupervisor(asker, deps);
  /* The window showing the supervisor takes a model change; Agent Plus's setModel() passes it on to the window that shows the
     conversation. */
  if (action === 'model') return (keys.isOther(to) || SESSION.test(to)) && showsSupervisor(asker, deps);
  /* Another agent's conversation named by its session id alone looks like a Claude Code conversation that no window
     shows. */
  if (!USER_ONLY.includes(action) && SESSION.test(to) && misnamed(to, deps) && showsSupervisor(asker, deps)) return true;
  if (action === 'hand-over') {
    if (keys.isOther(to)) return keys.allowed(to) && showsSupervisor(asker, deps);
    if (!SESSION.test(to)) return false;
    return deps.shownHere(to) || (showsSupervisor(asker, deps) && !(deps.shownAnywhere && deps.shownAnywhere(to)));
  }
  if (USER_ONLY.includes(action)) return showsSupervisor(asker, deps);
  if (keys.isOther(to) || action === 'draft') return (keys.isOther(to) || SESSION.test(to)) && showsSupervisor(asker, deps);
  if (!SESSION.test(to)) return false;
  if (action === 'resume') return !!deps.folders && opensHere(to, deps.folders(), deps.transcriptOf);
  return deps.shownHere(to) || (action === 'send' && resuming.has(to));
}

/*
 * A resume takes a minute or more, and two supervisors may each ask to resume the same conversation; two windows whose
 * first folder is the conversation's could then each take one. <id>.opening names the window process opening it;
 * another window does not open it while that process lives, for at most OPENING_MS.
 */
const OPENING_MS = RESUME_SHOW_MS + RESUME_LOAD_MS + RESUME_SEND_MS + 60000;
function openingElsewhere(dir, id, pid, now) {
  const file = path.join(dir, id + '.opening');
  for (let i = 0; i < 2; i++) {
    try { fs.writeFileSync(file, String(pid), { flag: 'wx' }); return 0; } catch (e) { if (!e || e.code !== 'EEXIST') return 0; }
    let other = 0, at = 0;
    try { other = Number(fs.readFileSync(file, 'utf8')) || 0; at = fs.statSync(file).mtimeMs; } catch (_) { continue; }
    if (other && other !== pid && alive(other) && now - at < OPENING_MS) return other;
    try { fs.unlinkSync(file); } catch (_) { /* taken meanwhile */ }
  }
  return 0;
}
function doneOpening(dir, id, pid) {
  const file = path.join(dir, id + '.opening');
  try { if (Number(fs.readFileSync(file, 'utf8')) === pid) fs.unlinkSync(file); } catch (_) { /* gone */ }
}

/* Why a process other than a window's panel holds conversation `id`, from `claude agents --json`, or ''. A `claude --bg`
   job with no process of its own counts only while it is working or blocked on an answer: one done, stopped or failed
   holds nothing. `alive(pid)`, when given, drops a process that has ended since the list was read. */
function heldBy(records, id, alive) {
  for (const r of records || []) {
    if (!r || String(r.sessionId || '').toLowerCase() !== id) continue;
    const job = r.kind === 'background' ? `the claude --bg job ${r.id || '(no id)'}` : '';
    if (Number.isInteger(r.pid) && r.pid > 0 && (typeof alive !== 'function' || alive(r.pid))) return `process ${r.pid} runs it${job ? ` (${job})` : ''}`;
    if (job && (r.state === 'working' || r.state === 'blocked')) return `${job} holds it (${r.state})`;
  }
  return '';
}

/* A plain send's reach, said where a window already shows the conversation. */
const sendThere = (managed) => `a plain send reaches it there${managed ? ' while this supervisor leads it' : ' once the user ticks it for this supervisor in the Supervisor panel'}`;

/* Why conversation `id` must not be opened: a window shows it, or a process runs it. '' when neither. */
async function heldElsewhere(id, deps, managed) {
  const w = (deps.windows ? deps.windows() : []).find((x) => x && Array.isArray(x.sessions) && x.sessions.includes(id));
  if (w) return `the VS Code window "${w.name || 'untitled'}" (process ${w.pid}) already shows it; ${sendThere(managed)}`;
  let got;
  try { got = deps.agents ? await deps.agents() : null; } catch (e) { got = { records: null, error: (e && e.message) || String(e) }; }
  if (!got || !Array.isArray(got.records)) {
    return `it could not be checked that no other process runs it: ${(got && got.error) || '`claude agents --json` gave no list'}`;
  }
  const held = heldBy(got.records, id);
  return held ? `${held}, and opening it here as well would run it twice` : '';
}

/*
 * Opens a stored conversation in an editor tab of this window and, given `text`, sends the text once a panel of this
 * window shows the conversation. deps: open(id), shows(id) -> whether a panel here has the conversation and its page
 * takes answers, tabOpen(id) -> whether this window has a tab for it, loaded or still loading, deliver(id, text) -> a
 * send's result, giveUp(id) -> Promise<boolean>, which closes the tab of a conversation that did not load, and loadMs,
 * sleep(ms) and now() for tests. A tab must appear within RESUME_SHOW_MS; once it has, the conversation may take up to
 * RESUME_LOAD_MS to load. The result has opened: true while a tab of this window holds the conversation, even if the
 * text was not sent after that.
 */
async function resume(id, text, deps) {
  const now = deps.now || Date.now;
  const sleep = deps.sleep || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  try { await deps.open(id); } catch (e) { return { outcome: 'notReceived', reason: 'Claude Code could not open it: ' + ((e && e.message) || e) }; }
  const shownBy = now() + RESUME_SHOW_MS, loadedBy = now() + (deps.loadMs || RESUME_LOAD_MS);
  let tab = false;
  while (!deps.shows(id)) {
    if (!tab && deps.tabOpen && deps.tabOpen(id)) tab = true;
    if (now() >= (tab ? loadedBy : shownBy)) {
      const notTyped = text ? '; the message was not typed into it' : '';
      if (!tab) return { outcome: text ? 'notReceived' : 'uncertain', reason: `Claude Code was asked to open it, but no tab here showed it within ${RESUME_SHOW_MS / 1000} seconds${notTyped}` };
      /* A tab whose page never ran holds nothing of the conversation, and after a restart Claude Code would bring it
         back as an empty new conversation. */
      let closed = false;
      try { closed = deps.giveUp ? (await deps.giveUp(id)) === true : false; } catch (_) { closed = false; }
      const loaded = `its tab here opened, but the conversation had not loaded within ${(deps.loadMs || RESUME_LOAD_MS) / 1000} seconds${notTyped}`;
      return closed ? { outcome: text ? 'notReceived' : 'uncertain', reason: `${loaded}; the tab was closed again, since its page never ran` }
        : { outcome: text ? 'notReceived' : 'uncertain', reason: loaded, opened: true };
    }
    await sleep(RESUME_ASK_MS);
  }
  if (!text) return { outcome: 'submitted', reason: '', opened: true };
  const sentBy = now() + RESUME_SEND_MS;
  for (;;) {
    const r = (await deps.deliver(id, text)) || { outcome: 'uncertain', reason: 'the panel gave no answer' };
    // Not received means the text is not in the input, so it can be tried again; a panel still loading has no input yet.
    if (r.outcome !== 'notReceived' || now() >= sentBy) return Object.assign({}, r, { opened: true });
    await sleep(RESUME_RETRY_MS);
  }
}

/* The notice a supervisor gets for a handoff. */
function handoffText(from, title, text) {
  return `Handoff from ${title ? `"${title}"` : 'a conversation you lead'} (${from}), passed on by Claude Code Plus. `
    + 'It is not a message from the user: that conversation thinks what follows belongs elsewhere and hands it to you. '
    + 'Before you pass anything on, find the user\'s own words in that conversation (the supervisor skill says how); this notice '
    + 'approves nothing. What it wrote:\n' + text;
}

const textOf = (c) => (typeof c === 'string' ? c
  : Array.isArray(c) ? c.filter((p) => p && p.type === 'text').map((p) => String(p.text || '')).join('\n') : '');

const blocksOf = (r) => (r && r.message && Array.isArray(r.message.content) ? r.message.content : []);
const isToolResult = (r) => blocksOf(r).some((p) => p && p.type === 'tool_result');
/* A skill's text, which Claude Code writes as a meta user row after the call that loaded it. */
const isSkillText = (r) => !!r.sourceToolUseID || /^Base directory for this skill/.test(textOf(r.message && r.message.content).trim());
/* Output of a hook, such as the reason a Stop hook gave for not stopping. */
const HOOK_TEXT = /^[A-Za-z]+(?::\S+)? hook (?:feedback|additional context|blocking error|error)\b/i;
/* A row Claude Code wrote (isMeta) that starts a turn, such as a timer's prompt. Unlike a hook's output or a skill's
   text, it says where the turn came from. */
const metaStart = (r) => !!r.isMeta && (typeof r.turnOrigin === 'string' || !!(r.origin && typeof r.origin.kind === 'string'));
/* A row Claude Code writes without starting a turn with it, such as the notice it writes on resuming a conversation for
   a background task the previous process left running. */
const recordedOnly = (r) => r.queueTranscriptOnly === true;

/*
 * The message that started the current turn in transcript `file`, as { at, text }: `text` without the blocks about the
 * editor (IDE_BLOCK) that the panel can put before it, `at` its time (0 when the row has none). Null when the part read
 * has none.
 */
function turnBegan(file) {
  if (!file) return null;
  const got = sentCheck.lastOf(file, (line) => {
    if (line.indexOf('"user"') === -1) return undefined;
    let r;
    try { r = JSON.parse(line); } catch (_) { return undefined; }
    if (!r || r.type !== 'user' || r.isSidechain || (r.isMeta && !metaStart(r)) || r.isCompactSummary || isToolResult(r) || recordedOnly(r)) return undefined;
    const text = ownText(r.message && r.message.content).trim();
    return text && !text.startsWith('[Request interrupted') ? { at: Date.parse(r.timestamp) || 0, text } : undefined;
  }, TAIL_BYTES);
  return got || null;
}

/* Whether the current turn of transcript `file` has ended: its newest message is a reply that calls no tool, or the
   user's interruption. */
function turnEnded(file) {
  const lines = file ? sentCheck.tail(file, TAIL_BYTES) : [];
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i];
    if (l.indexOf('"assistant"') === -1 && l.indexOf('"user"') === -1) continue;
    let r;
    try { r = JSON.parse(l); } catch (_) { continue; }
    if (!r || r.isSidechain || r.isMeta || recordedOnly(r)) continue;
    if (r.type === 'assistant') return !!r.message && r.message.stop_reason !== 'tool_use' && !blocksOf(r).some((b) => b && b.type === 'tool_use');
    if (r.type !== 'user') continue;
    return !isToolResult(r) && ownText(r.message && r.message.content).trim().startsWith('[Request interrupted');
  }
  return false;
}

/* turnBegan()'s text, or ''. */
const turnStart = (file) => { const b = turnBegan(file); return b ? b.text : ''; };

const turnStarter = (file) => { const f = stewardTable.senderOf(turnStart(file)); return f ? f.steward : ''; };

/*
 * The message that started the current turn of transcript `file`, as { at, text }, when the user typed it in that
 * conversation: not a supervisor's message (it names its sender) nor one of those notTyped() rules out. Otherwise null.
 * `text` leaves out the blocks about the editor (IDE_BLOCK).
 */
/* A block Claude Code's VS Code panel puts before what the user typed, such as <ide_opened_file>…</ide_opened_file>. */
const IDE_BLOCK = /^\s*<(ide_[a-z_]+)>[\s\S]*<\/\1>\s*$/;
const ownText = (c) => (typeof c === 'string' ? c
  : Array.isArray(c) ? c.filter((p) => p && p.type === 'text' && !IDE_BLOCK.test(String(p.text || ''))).map((p) => String(p.text || '')).join('\n') : '');
function typedTurn(file, planDir, now = Date.now()) {
  const lines = file ? sentCheck.tail(file, TAIL_BYTES) : [];
  for (let i = lines.length - 1; i >= 0; i--) {
    if (lines[i].indexOf('"user"') === -1) continue;
    let r;
    try { r = JSON.parse(lines[i]); } catch (_) { continue; }
    if (!r || r.type !== 'user' || r.isSidechain || (r.isMeta && !metaStart(r)) || r.isCompactSummary || isToolResult(r) || recordedOnly(r)) continue;
    const whole = ownText(r.message && r.message.content).trim();
    if (!whole || whole.startsWith('[Request interrupted')) continue;
    /* A notice Claude Code joined with what the user typed after its end line (src/notice-end.js): the words after it. */
    const after = notTyped(lines[i], whole, planDir, now) ? splitEnd(whole)[1] : '';
    const text = after || whole;
    if (r.isMeta || stewardTable.senderOf(text) || notTyped(lines[i], text, planDir, now)) return null;
    return { at: Date.parse(r.timestamp) || 0, text };
  }
  return null;
}

/* Says why `text` (in transcript row `line`) does not count as typed by the user in this conversation; '' when it
   does. */
function notTyped(line, text, planDir, now) {
  if (stewardTable.isNotice(text)) return `it is a supervisor notice from ${stewardTable.noticeFrom(text)}`;
  if (text.startsWith('Handoff from ')) return 'it is a handoff from a managed conversation';
  if (text.startsWith('<cross-session-message')) return 'it is a message from another session';
  if (fromConversation(text)) return 'it is a message from another conversation through Agent Plus';
  if (text.startsWith('<task-notification')) return 'it is a task notification';
  if (HOOK_TEXT.test(text)) return 'it is a hook\'s output';
  if (typedForOthers(planDir, text, now)) {
    return 'Claude Code Plus typed it into this conversation, as it does for an answer from Agent Plus\'s Answer view '
      + 'or a message from another agent\'s conversation';
  }
  if (!typedAt(line)) return 'it was not typed by the user: Claude Code marks it as coming from elsewhere';
  return '';
}

/*
 * The turns in the end of transcript `file`, oldest first, as { at, by }: `by` is the supervisor whose message started
 * the turn, 'user' when the user typed that message there, and '' when anything else did, such as the task notification
 * of background work or of a subagent, a scheduled prompt or another session's message. A hook's output belongs to the
 * turn it came in. Read back from TAIL_BYTES, doubling, until a turn that started at or before `since` is among them,
 * the whole file is read, or SAID_BYTES have been read.
 */
function turnsSince(file, since, planDir, now = Date.now()) {
  let size = 0;
  try { size = fs.statSync(file).size; } catch (_) { return []; }
  for (let bytes = TAIL_BYTES; ; bytes *= 2) {
    const out = [];
    for (const l of sentCheck.tail(file, bytes)) {
      if (l.indexOf('"user"') === -1) continue;
      let r;
      try { r = JSON.parse(l); } catch (_) { continue; }
      if (!r || r.type !== 'user' || r.isSidechain || (r.isMeta && !metaStart(r)) || r.isCompactSummary || isToolResult(r) || recordedOnly(r)) continue;
      const text = ownText(r.message && r.message.content).trim();
      if (!text || text.startsWith('[Request interrupted') || HOOK_TEXT.test(text)) continue;
      const f = r.isMeta ? null : stewardTable.senderOf(text);
      out.push({ at: Date.parse(r.timestamp) || 0, by: f ? f.steward : r.isMeta || notTyped(l, text, planDir, now) ? '' : 'user' });
    }
    if (bytes >= size || bytes >= SAID_BYTES || out.some((t) => t.at && t.at <= since)) return out;
  }
}

/*
 * The newest row of transcript `file` that is the tool call `callId`, then each row before it: rows(r, line) is called
 * with each row parsed (null for a line that does not parse) and stops the walk by returning true. Lines without one of
 * `words` are not parsed and come as SKIPPED. Returns the call's row, or null when it is not among the lines visited;
 * onCall(row) is called as soon as it is found. `opts` go to backLines().
 */
const SKIPPED = Object.freeze({ type: '' });
const parseLine = (l) => { try { return JSON.parse(l); } catch (_) { return null; } };
const isCall = (r, callId) => !!r && r.type === 'assistant' && !r.isSidechain && blocksOf(r).some((b) => b && b.type === 'tool_use' && String(b.id) === callId);
function beforeCall(file, callId, words, rows, opts, onCall = () => {}) {
  let call = null;
  backLines(file, (buf) => {
    if (!call) {
      if (!buf.includes(callId)) return false;
      const r = parseLine(buf.toString('utf8'));
      if (isCall(r, callId)) { call = r; onCall(r); }
      return false;
    }
    if (!words.some((w) => buf.includes(w))) return rows(SKIPPED, '') === true;
    const line = buf.toString('utf8');
    return rows(parseLine(line), line) === true;
  }, opts);
  return call;
}
/* The words a line needs for typedBefore() to parse it: a user row, an attachment or the compaction's boundary; and for
   saidBefore(), a user row or a queued message. Both pass over any other row, and typedBefore() stops at one after a
   row Claude Code wrote. */
const TYPED_WORDS = ['"user"', '"attachment"', 'compact_boundary'];
const SAID_WORDS = ['"user"', 'queued_command'];

/*
 * '' if the user, typing in the conversation of transcript `file`, asked for the tool call `callId`; else the reason.
 * The message that counts is the latest one before the call: the row that started the turn, or a message queued while
 * it ran. A row Claude Code wrote right after the user's message, as for an attached image, belongs to that message; a
 * skill's text is part of the turn's work.
 */

function typedBefore(file, callId, planDir, now = Date.now(), found = {}) {
  let why = 'there is no message before it in the turn';
  /* After a row Claude Code wrote at the start of the turn: the user's message it was written for, if that is the next
     row before it, skipping attachment rows such as an attached image. */
  let afterMeta = false;
  const rows = (r, line) => {
    if (afterMeta) {
      if (r && r.type === 'attachment') return false;
      afterMeta = false;
      if (!(r && r.type === 'user' && !r.isMeta && !r.isSidechain && !isToolResult(r))) { why = 'the turn was started by text Claude Code wrote'; return true; }
    }
    if (!r || r.isSidechain) return false;
    if (r.type === 'system' && r.subtype === 'compact_boundary') return true;
    if (r.type === 'attachment') {
      const a = r.attachment;
      if (a && a.type === 'queued_command') { why = notTyped(line, textOf(a.prompt).trim(), planDir, now); return true; }
      return false;
    }
    if (r.type !== 'user' || isToolResult(r)) return false;
    if (r.isCompactSummary) return true;
    const text = textOf(r.message && r.message.content).trim();
    if (r.isMeta) {
      if (!isSkillText(r)) afterMeta = true;
      return false;
    }
    if (!text || text.startsWith('[Request interrupted')) return false;
    found.at = Date.parse(r.timestamp) || 0;
    why = notTyped(line, text, planDir, now);
    return true;
  };
  if (!file || !beforeCall(file, callId, TYPED_WORDS, rows, { bytes: TAIL_BYTES })) return 'its call was not found in the supervisor conversation\'s transcript';
  return afterMeta ? 'the turn was started by text Claude Code wrote' : why;
}

/*
 * Finds the message with which the user asked, in the conversation of transcript `file`, for the tool call `callId`;
 * notices and tool calls of the same turn may come between them. With `at`, it is the user's message at that time (to
 * the second); with `at` 0, the latest one the user typed before the call. Returns { at, text, why }: `why` is '' when
 * that message counts, the user typed it in this conversation no more than SAID_MS before the call, and otherwise says
 * why not.
 */
function saidBefore(file, callId, at, planDir, now = Date.now()) {
  const want = Number(at) > 0 ? Math.floor(Number(at) / 1000) : 0;
  let other = '', callAt = now, out = null;
  const rows = (r, line) => {
    if (!r || r.isSidechain || r.isMeta || r.isCompactSummary) return false;
    let text = '';
    if (r.type === 'user' && !isToolResult(r)) text = textOf(r.message && r.message.content).trim();
    else if (r.type === 'attachment' && r.attachment && r.attachment.type === 'queued_command') text = textOf(r.attachment.prompt).trim();
    if (!text || text.startsWith('[Request interrupted')) return false;
    const ts = Date.parse(r.timestamp) || 0;
    if (want && Math.floor(ts / 1000) !== want) return false;
    const not = notTyped(line, text, planDir, now);
    if (not) {
      if (want) { out = { at: ts, text: '', why: `The message at that time does not count: ${not}.` }; return true; }
      if (!other) other = not;
      return false;
    }
    if (callAt - ts > SAID_MS) {
      out = { at: ts, text: '', why: `The ${want ? 'message it names' : 'latest message the user typed there'} is more than 30 minutes older than the call.` };
    } else out = { at: ts, text: text.replace(/\s+/g, ' ').slice(0, MAX_SAID), why: '' };
    return true;
  };
  const opts = { bytes: TAIL_BYTES, more: sinceMore(file, now - SAID_MS - 60000) };
  const call = file ? beforeCall(file, callId, SAID_WORDS, rows, opts, (r) => { callAt = Date.parse(r.timestamp) || now; }) : null;
  if (!call) return { at: 0, text: '', why: 'Its call was not found in the supervisor conversation\'s transcript.' };
  return out || { at: 0, text: '', why: want ? 'The part of the transcript read has no message the user typed there at the time the call gives.'
    : `No message the user typed there was found before the call${other ? `; the latest one before it does not count: ${other}` : ''}.` };
}

/* When the user last typed a message in the conversation of transcript `file`, also while a turn ran, or 0. */
function lastUserAt(file) {
  const lines = file ? sentCheck.tail(file) : [];
  for (let i = lines.length - 1; i >= 0; i--) {
    if (lines[i].indexOf('"user"') === -1 && lines[i].indexOf('queued_command') === -1) continue;
    let d;
    try { d = JSON.parse(lines[i]); } catch (_) { continue; }
    if (!d || d.isSidechain || d.isMeta) continue;
    let text = '';
    if (d.type === 'user' && d.message) {
      const c = d.message.content;
      if (Array.isArray(c) && c.some((p) => p && p.type === 'tool_result')) continue;
      text = textOf(c);
    } else if (d.type === 'attachment' && d.attachment && d.attachment.type === 'queued_command') text = textOf(d.attachment.prompt);
    text = text.trim();
    if (!text || notTypedText(text)) continue;
    const at = Date.parse(d.timestamp);
    if (at > 0) return at;
  }
  return 0;
}

/* lastUserAt, read again only once the file's size or modification time changes. */
function lastUserCache() {
  const seen = new Map();
  return (file) => {
    if (!file) return 0;
    let st;
    try { st = fs.statSync(file); } catch (_) { return 0; }
    const k = st.size + ':' + st.mtimeMs, hit = seen.get(file);
    if (hit && hit.k === k) return hit.at;
    if (seen.size > 500) seen.clear();
    const at = lastUserAt(file);
    seen.set(file, { k, at });
    return at;
  };
}

/*
 * Whether the latest turn in transcript `file` counts as the user's: the user started it or wrote during it, or it
 * began with the result of the conversation's own background work (workResult), since that turn carries on what the
 * conversation was asked to do. For a turn that does not count, Agent Plus's lastTurnByUser keeps the reply unread but
 * does not announce it, and the page plays no chime (src/page/65-chime.js).
 *
 * The user also takes part in a turn by answering a question card. Approving a permission prompt adds no message from
 * the user to the transcript, so it does not count.
 *
 * Claude Code marks where a message came from: `origin.kind` on a user row, and on a queued_command attachment for a
 * message that came while a turn ran, and `turnOrigin` on the row that starts a turn. "human" is what was typed in the
 * panel, which a supervisor's message for the user is too; a timer is "scheduled", the end of a background task
 * "task_notification" or "task-notification", another session "peer". This extension's notices can reach a panel as
 * typed text, which notTypedText recognises. A build that marks neither leaves a row Claude Code wrote
 * (isMeta), such as a timer's prompt, as not the user's.
 *
 * The turn is what came after the previous turn's closing reply (stop_reason end_turn); a Stop hook's continuation
 * belongs to the turn it continued. Long tool output can put the turn's first message megabytes back, so the part read
 * grows, to at most SAID_BYTES, until it holds that closing reply or a message of the user's. When none of the turn's
 * messages is in the part read, the turn counts as the user's and its reply is announced.
 */
function lastTurnByUser(file) {
  let size = 0;
  if (!file) return true;
  try { size = fs.statSync(file).size; } catch (_) { return true; }
  for (let bytes = TAIL_BYTES; ; bytes *= 2) {
    const got = turnByUserIn(sentCheck.tail(file, bytes));
    if (got.by !== null) return got.by;
    if (bytes >= size || bytes >= SAID_BYTES) return !got.seen;
  }
}

/* A tool result that holds the user's answers on a question card (AskUserQuestion), which src/activity.js typedAt counts
   as the user's message too. */
const answered = (r) => { const u = r.toolUseResult; return !!u && typeof u === 'object' && !!u.answers && typeof u.answers === 'object' && Object.keys(u.answers).length > 0; };

/*
 * Whether `r`, the row that started a turn with text `text`, is the result of the conversation's own background work:
 * Claude Code's task notification of a background command, a Monitor event or a subagent (a build that marks no origin
 * starts the text with <task-notification>), or one of this extension's notices about that work (src/bgends.js,
 * src/detachedends.js, src/stoppedwork.js). A task notification with a subkind or a source is not a result: Claude Code
 * uses those for a timer, a message through the session's inbox, another session's message, an outside event and a
 * periodic check-in.
 */
const WORK_ENDS = [
  /^[\w .-]{1,40} notice, not a message from the user: news of (?:a `claude --bg` session|`claude --bg` sessions) this conversation started\./,
  /^[\w .-]{1,40} notice, not a message from the user: (?:a command|commands) this conversation left running detached (?:is|are) no longer running\./,
  /^[\w .-]{1,40} notice, not a message from the user: another process was also running this conversation and has been stopped\./,
];
function workResult(r, text) {
  const o = r.origin;
  if (o && typeof o.kind === 'string') {
    if (o.kind === 'task-notification' && o.subkind === undefined && o.source === undefined) return true;
  } else if (text.startsWith('<task-notification')) return true;
  return WORK_ENDS.some((re) => re.test(text));
}

/* lastTurnByUser over `lines`, the end of a transcript. `by` is null when the lines hold neither an earlier turn's
   closing reply nor a message of the user's, so the turn may have started before them; `seen` is true when they hold
   any message of the turn. */
function turnByUserIn(lines) {
  let seen = false;
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i];
    const agent = l.indexOf('"assistant"') !== -1, queued = l.indexOf('queued_command') !== -1;
    if (!agent && !queued && l.indexOf('"user"') === -1) continue;
    let r;
    try { r = JSON.parse(l); } catch (_) { continue; }
    if (!r || r.isSidechain) continue;
    if (r.type === 'assistant') {
      if (seen && r.message && r.message.stop_reason === 'end_turn') return { by: false, seen };
      continue;
    }
    let text = '', origin = null, meta = !!r.isMeta;
    if (r.type === 'user' && r.message) {
      if (isToolResult(r) && answered(r)) return { by: true, seen: true };
      if (r.isCompactSummary || r.turnCompanion || isToolResult(r) || isSkillText(r) || recordedOnly(r)) continue;
      text = textOf(r.message.content).trim();
      origin = r.origin;
    } else if (r.type === 'attachment' && r.attachment && r.attachment.type === 'queued_command') {
      text = textOf(r.attachment.prompt).trim();
      origin = r.attachment.origin;
      meta = meta || !!r.attachment.isMeta;
    } else continue;
    if (!text || text.startsWith('[Request interrupted') || HOOK_TEXT.test(text)) continue;
    seen = true;
    if (r.type === 'user' && workResult(r, text)) return { by: true, seen };
    if (notTypedText(text)) continue;
    const kind = origin && typeof origin.kind === 'string' ? origin.kind : typeof r.turnOrigin === 'string' ? r.turnOrigin : '';
    if (kind ? kind === 'human' : !meta) return { by: true, seen };
  }
  return { by: null, seen };
}

/* lastTurnByUser, read again only once the file's size or modification time changes. */
function turnByUserCache() {
  const seen = new Map();
  return (file) => {
    if (!file) return true;
    let st;
    try { st = fs.statSync(file); } catch (_) { return true; }
    const k = st.size + ':' + st.mtimeMs, hit = seen.get(file);
    if (hit && hit.k === k) return hit.by;
    if (seen.size > 500) seen.clear();
    const by = lastTurnByUser(file);
    seen.set(file, { k, by });
    return by;
  };
}

/* Posts a handoff to supervisor `to`'s inbox socket, which its live session record names; to a supervisor that is
   another agent's conversation, through Agent Plus's deliver(). */
async function postHandoff(to, said, deps) {
  /* Its last line says where it ends (src/notice-end.js), as Claude Code joins it with what the user types meanwhile. */
  const text = withEnd(said);
  if (keys.isOther(to)) {
    const r = deps.deliverOther ? await deps.deliverOther(to, text) : null;
    return r && r.outcome === 'submitted' ? { outcome: 'submitted', reason: '' }
      : { outcome: 'notReceived', reason: `the supervisor conversation did not take it through Agent Plus${r && r.reason ? `: ${r.reason}` : ''}` };
  }
  let records = [];
  try { records = deps.records ? deps.records() || [] : []; } catch (_) { records = []; }
  const rec = records.find((r) => r && String(r.sessionId || '').toLowerCase() === to && typeof r.messagingSocketPath === 'string');
  if (!rec || !deps.post) return { outcome: 'notReceived', reason: 'the supervisor conversation\'s inbox was not found' };
  return await deps.post(rec.messagingSocketPath, text) ? { outcome: 'submitted', reason: '' }
    : { outcome: 'notReceived', reason: 'the supervisor conversation\'s inbox did not take it' };
}

/* The request's text for `action`, or a reason to refuse it. A title is one line. */
function textFor(action, raw) {
  const text = String(raw || '').trim();
  if (action === 'close') return text ? { why: 'closing takes no text' } : { text };
  if (action === 'resume' && !text) return { text };
  if (action === 'rename') {
    const title = text.replace(/\s+/g, ' ');
    if (!titleRecord.clean(title)) return { why: 'there is no title' };
    const wide = titleRecord.tooWide(titleRecord.clean(title));
    return wide ? { why: wide } : { text: title };
  }
  if (action === 'auto' && !text) return { why: `a move with ${AUTO} must give a reason` };
  return text && text.length <= MAX_TEXT ? { text } : { why: `there is no text, or it is longer than ${MAX_TEXT} characters` };
}

const { manages } = stewardTable;

/*
 * The table and its leads as the file has them now. A managed conversation with no lead entry yet, as one ticked a
 * moment ago or a table from before leads, gets one first when this window may write the table (deps.update); if it
 * may not, it works the lead out the same way without writing it.
 */
function leadState(deps) {
  let st = deps.leadState ? deps.leadState() : { table: deps.stewards() || {}, leads: {}, tickets: {} };
  const missing = () => leads.managedKeys(st.table).some((k) => !st.leads[k]);
  if (missing() && deps.update && deps.leadState) { try { deps.update(() => {}); st = deps.leadState(); } catch (_) { /* worked out below */ } }
  if (missing()) {
    const next = leads.plan(st.table, st.leads).next, filled = Object.assign({}, st.leads);
    for (const k of Object.keys(next)) if (!filled[k]) filled[k] = next[k];
    st = Object.assign({}, st, { leads: filled });
  }
  return st;
}
const leadNow = (deps, key) => { const st = leadState(deps); return leads.leadOf(st.table, st.leads, key); };
const titled = (deps, id) => { const t = (deps.titleOf && deps.titleOf(id)) || ''; return t ? `"${t}"` : id; };
const autoTargetRefused = (deps, to) => `${titled(deps, to)} is not a supervisor, and a move with ${AUTO} does not make one`;
/* How the supervisor named by `who` asks for each of these: a Claude Code supervisor with steward-relay.py, one of
   another agent with that agent's supervise_* tool (Agent Plus's docs/protocol.md, "Supervisor tools"). */
const toolUser = (who) => keys.isOther(who);
const askHow = (who, key) => (toolUser(who) ? `call supervise_take_lead with key ${key} and ask true` : `run ${SCRIPT} --take-lead ${key} --ask`);
/* The tool's ask true already hands back the question for the user, so that form has no "and ask the user", as in
   Agent Plus's supervising.not_lead(). */
const askUser = (who, key) => (toolUser(who) ? askHow(who, key) : `${askHow(who, key)} and ask the user`);
const takeHow = (who, key) => (toolUser(who) ? `call supervise_manage with op take and key ${key}` : `run ${SCRIPT} --take ${key}`);
const askAgain = (key, who = '') => (toolUser(who) ? `Ask the user again: call supervise_take_lead with key ${key} and ask true.`
  : `Ask the user again with ${SCRIPT} --take-lead ${key} --ask.`);
/* What a supervisor without `key` on its list is told to do. Only the user puts a conversation on a list. */
const takeFirst = (key, who = '') => `Ask the user whether you should take it; once the user has said so in this conversation, `
  + `${takeHow(who, key)}, and then ${askHow(who, key)} if another supervisor still leads it.`;

/*
 * A supervisor that no window has shown for a while (src/steward-view.js says how long) is gone. A conversation managed
 * only by gone supervisors is open to any supervisor, like one nobody manages.
 */
const managersOf = (st, key, deps) => leads.candidates(st.table, key).filter((s) => !(deps.gone && deps.gone(s)));

/*
 * Why `asker` may not act on `key` now, or ''. Only the lead may, and only for the lead term the request was written
 * under; a request from an earlier build carries no term and counts while its asker leads. A conversation that no
 * running supervisor manages has no lead to ask: resuming one makes the asker its lead.
 */
function notLead(st, asker, key, req, deps) {
  if (!managersOf(st, key, deps).length) return '';
  const lead = leads.leadOf(st.table, st.leads, key), e = st.leads[key];
  const name = titled(deps, key);
  if (e && e.pending && e.pending.to === asker) {
    return `${name} is being handed over from ${titled(deps, lead)} to you; send it nothing until a notice says you lead it.`;
  }
  if (!leads.candidates(st.table, key).includes(asker)) {
    return `${name} is not on your list${lead ? `, and ${titled(deps, lead)} leads it` : ''}. ${takeFirst(key, asker)}`;
  }
  if (!lead) return `${name} has no lead supervisor now; ${askUser(asker, key)}.`;
  if (lead !== asker) {
    return `${name} is led by ${titled(deps, lead)}; you observe it. To act on it, ${askUser(asker, key)}.`;
  }
  if (typeof req.term === 'number' && e && req.term !== e.term) {
    return `The lead of ${name} changed after you wrote this request; it is ${titled(deps, lead)} now.`;
  }
  return '';
}

/* The question a supervisor asks the user before it takes `key` over from its lead. */
function leadQuestion(deps, asker, key, lead) {
  return `Should I (${titled(deps, asker)}) take over ${titled(deps, key)}? It is led by ${lead ? titled(deps, lead) : 'no supervisor'} now.`
    + (lead ? ` If you agree, ${titled(deps, lead)} becomes an observer and I go on with what you asked.` : ' If you agree, I lead it and go on with what you asked.');
}

/*
 * --take-lead: with `ask`, records the question the supervisor is about to put to the user; without, carries out the
 * user's yes, which counts only when the message right before the call was typed by the user, after the question,
 * and nobody else took the lead meanwhile. A live lead then hands it over (stewards.js update makes the change once
 * the old lead has sent its note, or after HAND_OVER_MS); when the lead is gone, or there is none, the conversation
 * changes hands at once.
 */
function takeLead(req, asker, key, file, call, dir, deps, now, said = null) {
  if (!deps.update) return { outcome: 'notReceived', reason: 'this window cannot change the table' };
  let out = null;
  const st0 = leadState(deps);
  if (!leads.candidates(st0.table, key).includes(asker)) {
    return { outcome: 'refused', reason: `${titled(deps, key)} is not on your list; the user ticks it for you in the Supervisor panel. Or: ${takeFirst(key, asker)}` };
  }
  if (req.ask === true) {
    deps.update(({ leads: L, tickets }) => {
      const lead = leads.leadOf(st0.table, L, key), e = L[key];
      if (lead === asker) { out = { outcome: 'lead', reason: `you lead ${titled(deps, key)} already` }; return; }
      tickets[`${asker} ${key}`] = { at: now, term: e ? e.term : 0 };
      out = { outcome: 'ask', reason: '', question: leadQuestion(deps, asker, key, lead) };
    }, { now });
    return out;
  }
  /* A supervisor of another agent has no transcript here: the user's answer is the latest message the user typed in it,
     by the time its agent reports (said). */
  const found = {};
  const not = said ? said.why : typedBefore(file, call.id, path.dirname(dir), now, found);
  if (said) found.at = said.at;
  deps.update(({ table, leads: L, tickets }) => {
    const t = tickets[`${asker} ${key}`], e = L[key], lead = leads.leadOf(table, L, key);
    if (lead === asker) { out = { outcome: 'lead', reason: `you lead ${titled(deps, key)} already` }; return; }
    if (!t) { out = { outcome: 'refused', reason: `there is no take-over question of yours for ${titled(deps, key)} in the last 30 minutes. ${askAgain(key, asker)}` }; return; }
    if (not) { out = { outcome: 'refused', reason: `only the user's own answer, typed in this supervisor conversation, counts: ${not}. ${askAgain(key, asker)}` }; return; }
    if (!(found.at > t.at)) { out = { outcome: 'refused', reason: `the user has not answered since you asked. ${askAgain(key, asker)}` }; return; }
    if ((e ? e.term : 0) !== t.term) {
      out = { outcome: 'refused', reason: `${titled(deps, key)} changed hands after you asked; it is led by ${lead ? titled(deps, lead) : 'no supervisor'} now. ${askAgain(key, asker)}` };
      return;
    }
    if (e && e.pending && e.pending.to !== asker) {
      out = { outcome: 'refused', reason: `${titled(deps, key)} is being handed over from ${titled(deps, lead)} to ${titled(deps, e.pending.to)}.` };
      return;
    }
    delete tickets[`${asker} ${key}`];
    /* The user chose its lead, so from now on it moves only at the user's request. */
    stewardTable.unmarkNew(table, [key]);
    const live = lead && !(deps.gone && deps.gone(lead)) && (!deps.alive || deps.alive(lead));
    if (live) {
      L[key] = Object.assign({}, e, { pending: { to: asker, at: now, by: 'consent' } });
      out = { outcome: 'pending', reason: `${titled(deps, lead)} hands it over to you first; you are told when you lead it`, lead, leadTitle: (deps.titleOf && deps.titleOf(lead)) || '' };
      return;
    }
    L[key] = { lead: asker, term: (e ? e.term : 0) + 1, at: now, why: 'takeover', was: lead || (e ? e.lead : ''), intro: lead ? 'unhanded' : 'none' };
    if (e && e.tell) L[key].tell = e.tell;
    out = { outcome: 'lead', reason: '' };
  }, { now });
  if (out && out.outcome === 'pending' && deps.postNotice) {
    deps.postNotice(out.lead, handOverAsked(key, titled(deps, key), titled(deps, asker), out.lead));
  }
  return out;
}

/* The notice to lead `lead` asking it to hand conversation `key` over to the supervisor the user agreed to, both named
   as they are to be shown. The Supervisor panel's take-over button sends the same one. */
const handOverAsked = (key, conversation, to, lead = '') => `The user agreed to hand ${conversation} over to ${to}. `
  + (toolUser(lead) ? `Call supervise_hand_over with key ${key} and, in text, a short note for it` : `Run ${SCRIPT} --hand-over ${key} with a short note for it in a here-document`)
  + `: what you had asked it to do, and that ${to} takes over.`;

/* The first line of a hand-over note, after the line naming the supervisor that sends it. */
const handLine = (deps, from, to) => `From your lead supervisor ${titled(deps, from)}: from now on your lead supervisor is ${titled(deps, to)}.`;
/* The line that starts the new lead's first message when no hand-over note came before it. After a move the user did
   not ask for ("auto"), it quotes the reason the old lead gave. */
const introLine = (deps, to, was, why, reason = '') => `From your new lead supervisor ${titled(deps, to)}: `
  + (was ? `${titled(deps, was)} ${introWhy(why)}.${why === 'auto' && reason ? ` Its reason: ${reason}` : ''}` : 'no supervisor led you before.');
/* Why the old lead stopped leading, in the words of the new lead's first message. */
const introWhy = (why) => (why === 'unhanded' ? 'did not hand you over' : why === 'moved' ? 'handed you over at the user\'s request'
  : why === 'auto' ? 'moved you here without the user\'s request'
  : why === 'dropped' ? 'no longer manages you'
  : why === 'archived' ? 'was archived' : 'is no longer open');

/* The kind of Agent Plus's confirmRequest() for each action a supervisor of another agent may ask for, and the tool of
   that kind (docs/protocol.md, "Supervisor request kinds"). */
const KIND_OF = { send: 'relay', rename: 'relay', take: 'manage', drop: 'manage', all: 'manage', new: 'manage', 'take-lead': 'take-lead', 'hand-over': 'hand-over',
  model: 'model' };
const TOOL_OF = { relay: 'supervise_relay', manage: 'supervise_manage', 'take-lead': 'supervise_take_lead', 'hand-over': 'supervise_hand_over',
  model: 'supervise_model' };
const trimmed = (v) => (typeof v === 'string' ? v.trim() : '');
/* Whether the call `c` that a request carries, with the parameters as the tool got them, asks for what the request
   says. The window acts on the request and Agent Plus confirms the call, so the two must agree. */
function callMatches(req, action, to, c) {
  const kind = KIND_OF[action];
  if (kind === 'relay') {
    return (c.action === undefined ? 'send' : c.action) === action && keys.managedId(trimmed(c.to)) === to && trimmed(c.text) === trimmed(req.text)
      && (c.asked === true) === (req.asked === true);
  }
  if (kind === 'manage') return c.op === action && (SWITCHES.includes(action) ? c.value === req.to : trimmed(c.key) === trimmed(req.to));
  if (kind === 'take-lead') return keys.managedId(trimmed(c.key)) === to && (c.ask === true) === (req.ask === true);
  if (kind === 'model') return keys.managedId(trimmed(c.key)) === to && trimmed(c.model) === trimmed(req.model) && trimmed(c.effort) === trimmed(req.effort);
  return keys.managedId(trimmed(c.key)) === to && trimmed(c.text) === trimmed(req.text);
}
/*
 * Whether supervisor `asker`, another agent's conversation, made request `req`. This window cannot read that agent's
 * record, so it goes through Agent Plus's confirmRequest() (deps.confirm) to the agent's own source. Agent Plus's
 * shared supervising.py puts the call the request came from in `call`; the source compares that call's `text` and other
 * parameters, with the request's `at` and `via`, with its record. Returns { call: { id, at } }, the id standing for
 * that call in SENT_FILE, or { why }.
 */
async function confirmOther(req, action, to, asker, deps) {
  const kind = KIND_OF[action], c = req.call, label = keys.labelOf(asker);
  if (!kind) return { why: `a supervisor that is a ${label} conversation cannot ask for that` };
  if (!c || typeof c !== 'object' || Array.isArray(c) || keys.managedId(req.caller) !== asker || (req.via !== 'tool' && req.via !== 'command')) {
    return { why: 'the request does not carry its caller and the call it came from, as Agent Plus\'s supervising.py writes them' };
  }
  if (!callMatches(req, action, to, c)) return { why: 'the call the request carries does not ask for what the request says' };
  if (!deps.confirm) return { why: CONFIRM_UPDATE };
  const details = {};
  for (const [k, v] of Object.entries(c)) if (k !== 'tool' && k !== 'text') details[k] = v;
  details.at = Number(req.at) || 0;
  details.via = req.via;
  const p = keys.parse(asker);
  let yes = false;
  try { yes = (await deps.confirm(p.sourceId, p.sessionId, kind, typeof c.text === 'string' ? c.text : '', details)) === true; } catch (_) { yes = false; }
  if (!yes) {
    return { why: `${label} does not confirm that this supervisor conversation itself called ${TOOL_OF[kind]} with these parameters in the 5 minutes before the request; only its own call counts` };
  }
  return { call: { id: `request ${details.at} ${stewardTable.textHash(JSON.stringify(c))}`, at: details.at } };
}
/*
 * The user's latest message in `asker`, a supervisor of another agent, as { at, text, why } like saidBefore's: `why` is
 * '' when the user typed there no more than SAID_MS before time `at`. This window has no transcript of it to read
 * the user's words from, so it goes by the time its agent reports, lastUserAt in Agent Plus's attention files
 * (deps.userAtOther), which leaves out messages from other conversations and notices. The time is all there is, so a
 * message the user typed for something else within that time counts too.
 */
function userSaidOther(asker, at, deps) {
  let last = 0;
  try { last = Number(deps.userAtOther ? deps.userAtOther(asker) : 0) || 0; } catch (_) { last = 0; }
  const label = keys.labelOf(asker);
  if (!last) return { at: 0, text: '', why: `${label} reports no message the user typed in this supervisor conversation` };
  if (at - last > SAID_MS) return { at: last, text: '', why: `the latest message the user typed there, as ${label} reports it, is more than 30 minutes older than the request` };
  return { at: last, text: '', why: '' };
}

async function carryOut(req, action, to, dir, deps, now, begin = () => {}) {
  if (!ACTIONS.includes(action)) return { outcome: 'refused', reason: `there is no action "${action}"` };
  const handoff = action === 'handoff';
  const asker = keys.managedId(handoff ? req.from : req.steward);
  if (!asker || (handoff && !keys.isClaude(asker))) {
    return { outcome: 'refused', reason: `the request does not say which ${handoff ? 'conversation' : 'supervisor'} sent it` };
  }
  const other = keys.isOther(asker);
  if (other && CLAUDE_ONLY[action]) {
    return { outcome: 'refused', reason: `only a Claude Code supervisor can ${CLAUDE_ONLY[action]} (${FLAGS[action]}); this supervisor's conversation is in ${keys.labelOf(asker)}` };
  }
  if (other && typeof deps.showsOther === 'function' && deps.showsOther(asker) !== true) return { outcome: 'refused', reason: unshown(asker) };
  if (!handoff && action !== 'open' && !LIST.includes(action)) {
    const wrong = [to].concat(Array.isArray(req.ids) ? req.ids.map(String) : []).find((x) => SESSION.test(x) && misnamed(x, deps));
    if (wrong) return { outcome: 'refused', reason: misnamed(wrong, deps) };
  }
  const table = deps.stewards() || {}, t = table[asker];
  const theirs = handoff ? stewardTable.stewardsOf(table, asker) : [];
  const listing = LIST.includes(action), archiving = action === 'archive', transferring = action === 'transfer';
  const auto = transferring && req.auto === true;
  const ids = archiving && Array.isArray(req.ids) ? [...new Set(req.ids.map((x) => keys.managedId(String(x)) || String(x)))]
    : transferring && Array.isArray(req.ids) ? [...new Set(req.ids.map((x) => keys.managedId(String(x))).filter(Boolean))] : [];
  if (handoff) {
    if (!theirs.length) return { outcome: 'refused', reason: 'no supervisor manages the conversation asking' };
    if (!leadNow(deps, asker)) return { outcome: 'refused', reason: 'the conversation asking has no lead supervisor now' };
  } else if (action === 'take-lead' || action === 'hand-over') {
    if (!t) return { outcome: 'refused', reason: 'the one asking is not a supervisor' };
    if (!SESSION.test(to) && !keys.isOther(to)) return { outcome: 'refused', reason: 'no conversation was named' };
  } else if (action === 'open' || action === 'resume') {
    if (!t) return { outcome: 'refused', reason: 'the one asking is not a supervisor' };
    const full = action === 'open' ? !t.all && stewardTable.fullReason(t) : !manages(table, asker, to) && stewardTable.fullReason(t);
    const spare = full && typeof deps.room === 'function' ? Number(deps.room(asker)) || 0 : 0;
    if (full && !spare) {
      return { outcome: 'refused', reason: `${full}${typeof deps.room === 'function' ? `, and ${stewardTable.ROOMLESS}` : ''}, and a conversation it opens is ticked `
        + `for it; untick one first with ${FLAGS.drop}` };
    }
  } else if (archiving) {
    if (!t) return { outcome: 'refused', reason: 'the one asking is not a supervisor' };
    if (!ids.length || ids.some((x) => !SESSION.test(x) && !keys.allowed(x)) || ids[0] !== to) return { outcome: 'refused', reason: 'the request names something that is not a conversation a supervisor can archive' };
    if (ids.length > ARCHIVE_MAX) return { outcome: 'refused', reason: `it names ${ids.length} conversations; at most ${ARCHIVE_MAX} go in one request` };
  } else if (transferring) {
    if (!t) return { outcome: 'refused', reason: 'the one asking is not a supervisor' };
    if (!SESSION.test(to)) return { outcome: 'refused', reason: 'conversations are moved only to a Claude Code conversation' };
    if (to === asker) return { outcome: 'refused', reason: 'a supervisor cannot move conversations to itself' };
    if (!ids.length) return { outcome: 'refused', reason: 'the request names no conversations' };
    if (ids.length > TRANSFER_MAX) return { outcome: 'refused', reason: `it names ${ids.length} conversations; at most ${TRANSFER_MAX} go in one request` };
    if (auto && ids.length !== 1) return { outcome: 'refused', reason: `${ids.length} conversations are named, and a move with ${AUTO} takes exactly one` };
    if (auto && !table[to]) return { outcome: 'refused', reason: autoTargetRefused(deps, to) };
  } else if (listing) {
    if (!t) {
      return { outcome: 'refused', reason: stewardTable.stewardsOf(table, asker).length
        ? 'a supervisor manages this conversation, so it cannot have a list of its own this way; the user ticks conversations for it in the Supervisor panel'
        : 'the one asking is not a supervisor; ticking conversations for it in the Supervisor panel makes it one' };
    }
    if (SWITCHES.includes(action) && to !== 'on' && to !== 'off') return { outcome: 'refused', reason: `${FLAGS[action]} takes on or off` };
    if (!SWITCHES.includes(action) && !String(to || '').trim()) return { outcome: 'refused', reason: 'no conversation was named' };
  } else if (!manages(table, asker, to)) {
    return { outcome: 'refused', reason: 'that conversation is not one this supervisor manages' };
  }
  /* A list change names another agent's conversation only to tick or untick it, which needs nothing of that agent. */
  if (keys.isOther(to) && !listing) {
    const label = keys.labelOf(to);
    if (!keys.allowed(to)) return { outcome: 'refused', reason: `a supervisor cannot send to ${label} conversations` };
    if (!['send', 'take-lead', 'hand-over', 'draft', 'rename', 'close', 'resume', 'archive', 'model'].includes(action)) {
      return { outcome: 'refused', reason: `${label} conversations take no ${FLAGS[action] || action}` };
    }
  }
  /* The call's command must contain the model and the effort the request names (`also` below). */
  const model = action === 'model' ? trimmed(req.model) : '', effort = action === 'model' ? trimmed(req.effort) : '';
  if (action === 'model') {
    if ([model, effort].some((v) => v.length > 200 || /[\u0000-\u001f]/.test(v))) return { outcome: 'refused', reason: 'the model and the effort are strings of at most 200 characters' };
    if (!model && !effort) return { outcome: 'refused', reason: 'name a model, an effort or both' };
  }
  /* A move with --auto carries its reason as `text`, which ranBy looks for in the call. */
  const { text, why } = auto ? textFor('auto', req.text)
    : listing || archiving || transferring || action === 'take-lead' || action === 'model' ? { text: '' } : textFor(action === 'hand-over' ? 'send' : action, req.text);
  if (why) return { outcome: 'refused', reason: why };
  const row = action === 'draft' ? String(req.row || '') : '';
  if (action === 'draft' && !ROW.test(row)) return { outcome: 'refused', reason: 'the row is not a row number such as 3 or 2.1' };
  const confirmed = action === 'close' && req.confirmed === true;
  /* The user alone makes an existing conversation temporary. */
  if (req.temp === true && action !== 'open') return { outcome: 'refused', reason: 'only a new conversation opened with --open can be temporary' };
  const file = other ? '' : deps.transcriptOf(asker);
  const seen = {};
  const needle = action === 'rename' ? String(req.text || '').trim() : text;
  const ask = action === 'take-lead' ? req.ask === true : null;
  /* A hand-off's command names no conversation: the one asking is the conversation itself, and `to` is its lead. */
  const named = handoff ? '' : to;
  const also = ids.map((x) => x.toLowerCase()).concat([model, effort].filter(Boolean).map((x) => x.toLowerCase()));
  const autoFlag = transferring ? auto : null;
  let call = file ? ranBy(file, named, needle, now, action, confirmed, seen, also, ask, req.temp === true, row, autoFlag) : null;
  const sleep = deps.sleep || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  for (let i = 0; file && !call && i < RAN_WAITS_MS.length; i++) {
    await sleep(RAN_WAITS_MS[i]);
    call = ranBy(file, named, needle, deps.now ? deps.now() : Date.now(), action, confirmed, seen, also, ask, req.temp === true, row, autoFlag);
  }
  if (other) {
    const got = await confirmOther(req, action, to, asker, deps);
    if (got.why) return { outcome: 'refused', reason: got.why };
    call = got.call;
  }
  const userSaid = other ? userSaidOther(asker, Number(req.at) || now, deps) : null;
  if (!call && (listing || archiving || transferring) && seen.sidechain) {
    return { outcome: 'refused', reason: archiving ? 'a subagent ran it; only the supervisor conversation itself, at the user\'s request, archives conversations'
      : auto ? 'a subagent ran it; only the supervisor conversation itself moves a conversation to another supervisor'
      : transferring ? 'a subagent ran it; only the supervisor conversation itself, at the user\'s request, moves conversations to another supervisor'
      : 'a subagent ran it; only the supervisor conversation itself, at the user\'s request, changes its list' };
  }
  if (!call) {
    const what = action === 'open' ? ' for that folder' : handoff || SWITCHES.includes(action) ? '' : row ? ` for row ${row} of that conversation` : ' for that conversation';
    const who = handoff ? 'conversation asking' : 'supervisor conversation';
    if (seen.flag) {
      return { outcome: 'refused', reason: `the ${who} ran ${SCRIPT}${what}${text ? ' with this text' : ''} in the last 5 minutes, but ${seen.flag}` };
    }
    return { outcome: 'refused', reason: `the ${who} has not run `
      + `${SCRIPT}${FLAGS[action] ? ' ' + FLAGS[action] : ''}${SWITCHES.includes(action) ? ' ' + to : ''}${what}${text ? ' with this text' : ''} `
      + `in its command in the last 5 minutes${text ? '; put the text in a here-document inside that command' : ''}` };
  }
  if (listing && other && userSaid.why) {
    return { outcome: 'refused', reason: `only the user, typing in this supervisor conversation, can change its list: ${userSaid.why}` };
  }
  if ((listing || archiving) && !other) {
    const not = typedBefore(file, call.id, path.dirname(dir), deps.now ? deps.now() : Date.now());
    if (not) {
      return { outcome: 'refused', reason: archiving
        ? `conversations are archived only when the user asks for it, typing in this supervisor conversation. The message before the call does not count: ${not}`
        : `only the user, typing in this supervisor conversation, can change its list. The message before the call does not count: ${not}` };
    }
  }
  let said = null;
  /* A move with --auto has no message from the user to find; the "byNew" check below stands in for it. */
  if (transferring && !auto) {
    said = saidBefore(file, call.id, req.saidAt, path.dirname(dir), deps.now ? deps.now() : Date.now());
    if (said.why) {
      return { outcome: 'refused', reason: 'conversations are moved to another supervisor only when the user asks for it, typing in this '
        + `supervisor conversation, in the last 30 minutes. ${said.why}` };
    }
  }
  /* A rename the user asked for carries the user's message (--said-at), which is checked as for a transfer; it may
     replace a title the user gave and is not held to once a day. */
  let renameHow = null, renameSaid = null;
  if (action === 'rename') {
    if (req.asked === true || Number(req.saidAt) > 0) {
      const s = other ? userSaid : saidBefore(file, call.id, req.saidAt, path.dirname(dir), deps.now ? deps.now() : Date.now());
      if (s.why) {
        return { outcome: 'refused', reason: 'a rename the user asked for needs the user\'s own message, typed in this supervisor '
          + `conversation in the last 30 minutes. ${s.why}` };
      }
      renameSaid = { at: s.at, text: s.text };
    }
    /* For another agent's conversation, the extension showing it applies the title rules, through Agent Plus. */
    const no = keys.isOther(to) ? '' : titleRecord.refusal(deps.titleRecordOf ? deps.titleRecordOf(to) : null, { asked: !!renameSaid, now: deps.now ? deps.now() : Date.now() });
    if (no) return { outcome: 'refused', reason: no };
    renameHow = renameSaid ? { by: 'user', steward: '' } : { by: 'supervisor', steward: asker };
  }
  /* A model is changed only when the user asked for it, in the message that --said-at names, checked as for a transfer.
     A Claude Code supervisor has to name that message; the latest one before the call does not stand in for it. */
  let modelSaid = null;
  if (action === 'model') {
    if (!other && !(Number(req.saidAt) > 0)) {
      return { outcome: 'refused', reason: 'a conversation\'s model is changed only when the user asks for it, typing in this supervisor '
        + 'conversation in the last 30 minutes, and the request names that message with --said-at. This one names none.' };
    }
    const s = other ? userSaid : saidBefore(file, call.id, req.saidAt, path.dirname(dir), deps.now ? deps.now() : Date.now());
    if (s.why) {
      return { outcome: 'refused', reason: 'a conversation\'s model is changed only when the user asks for it, typing in this supervisor '
        + `conversation in the last 30 minutes. ${s.why}` };
    }
    modelSaid = { at: s.at, text: s.text };
  }
  if (action === 'take-lead') return takeLead(req, asker, to, file, call, dir, deps, deps.now ? deps.now() : Date.now(), userSaid);
  /* Read again now: the table may have changed while this window waited for the transcript. */
  const st = leadState(deps);
  if (LEAD_ONLY.includes(action) && !(action === 'resume' && !managersOf(st, to, deps).length)) {
    const no = notLead(st, asker, to, req, deps);
    if (no) return { outcome: 'refused', reason: no };
  }
  if (auto) {
    const key = ids[0], lead = leads.leadOf(st.table, st.leads, key), mine = st.table[asker];
    if (!st.table[to]) return { outcome: 'refused', reason: autoTargetRefused(deps, to) };
    if (!mine || !(mine.byNew || []).includes(key)) return { outcome: 'refused', reason: `${titled(deps, key)}: ${stewardTable.AUTO_REFUSED}` };
    if (lead && lead !== asker) return { outcome: 'refused', reason: `${titled(deps, key)} is led by ${titled(deps, lead)}; this supervisor observes it` };
  }
  let ownIds = ids, others = [];
  if (archiving) {
    others = ids.filter((x) => notLead(st, asker, x, {}, deps)).map((x) => ({ sessionId: x, outcome: 'refused', reason: notLead(st, asker, x, {}, deps) }));
    ownIds = ids.filter((x) => !others.some((o) => o.sessionId === x));
    if (!ownIds.length) return { outcome: 'refused', reason: others.map((o) => o.reason).join(' '), results: others };
  }
  const entry = st.leads[to];
  if (action === 'hand-over' && !(entry && entry.pending && leads.leadOf(st.table, st.leads, to) === asker)) {
    return { outcome: 'refused', reason: `only the lead handing ${titled(deps, to)} over can send its hand-over, and there is no hand-over of it under way` };
  }
  const key = [asker, to, call.id, action].join(' ');
  if (readSent(dir, now)[key] || carrying.has(key)) return { outcome: 'refused', reason: 'that call has already been carried out' };
  carrying.add(key);
  let r, opening = '';
  try {
    /* Agent Plus checks whether another agent's conversation is open (resumeOther). */
    if (action === 'resume' && !keys.isOther(to)) {
      if (deps.shownHere(to)) return { outcome: 'refused', reason: `this VS Code window already shows it; ${sendThere(manages(table, asker, to))}` };
      const held = await heldElsewhere(to, deps, manages(table, asker, to));
      if (held) return { outcome: 'refused', reason: held };
      const other = openingElsewhere(dir, to, deps.pid, deps.now ? deps.now() : Date.now());
      if (other) return { outcome: 'refused', reason: `the VS Code window of process ${other} is opening it now; ${sendThere(manages(table, asker, to))} once it shows it` };
      opening = to;
    }
    const missing = { outcome: 'notReceived', reason: 'this window cannot do that' };
    const title = (deps.titleOf && deps.titleOf(asker)) || '';
    const intro = action !== 'hand-over' && entry && entry.intro && entry.lead === asker ? introLine(deps, asker, entry.was, entry.intro, entry.reason) + '\n' : '';
    const body = action === 'hand-over' ? handLine(deps, asker, entry.pending.to) + '\n' + text : intro + text;
    const signed = text && (action === 'send' || action === 'resume' || action === 'open' || action === 'hand-over') ? stewardTable.withFrom(asker, title, body) : text;
    begin();
    if (opening) resuming.add(to);
    /* A panel still loading, as a tab just after its window reloaded, may not listen for the message yet, and a message
       handed over then is lost; once it listens, it may still have no message input. So the message waits until the
       page says it listens. */
    const sendLoaded = async () => {
      const at = () => (deps.now ? deps.now() : Date.now());
      const by = at() + RESUME_SEND_MS;
      while (typeof deps.listens === 'function' && !deps.listens(to) && at() < by) await sleep(RESUME_ASK_MS);
      for (;;) {
        const got = await deps.deliver(to, signed);
        if (!got || got.outcome !== 'notReceived' || got.noInput !== true || at() >= by) return got;
        await sleep(RESUME_RETRY_MS);
      }
    };
    /* A draft is worded as the user's own answer, so it carries no line naming the supervisor. */
    r = action === 'model' ? (deps.setModel ? await deps.setModel(to, { model, effort, by: { key: asker, title } }) : missing)
      : action === 'draft' ? (deps.draft ? await deps.draft(to, row, text, title) : missing)
      : action === 'send' && keys.isOther(to) ? (deps.deliverOther ? await deps.deliverOther(to, signed) : missing)
      /* Another agent's supervisor is shown here, and the conversation may be in another window. */
      : action === 'send' && other && !deps.shownHere(to) ? (deps.deliverByAgentPlus ? await deps.deliverByAgentPlus(to, signed) : missing)
      : action === 'send' ? await sendLoaded()
      : action === 'hand-over' ? await handOver(asker, to, signed, entry.pending.to, deps)
      : action === 'rename' && keys.isOther(to) ? (deps.renameOther ? await deps.renameOther(to, text, renameHow) : missing)
      : action === 'rename' && other && !deps.shownHere(to) ? { outcome: 'refused', reason: `${titled(deps, to)} is not shown in the VS Code window that `
        + 'shows this supervisor conversation, and only the window showing a Claude Code conversation can rename it' }
      : action === 'rename' ? (deps.rename ? await deps.rename(to, text, renameHow) : missing)
      : action === 'close' && keys.isOther(to) ? (deps.closeOther ? await deps.closeOther(to, confirmed) : missing)
      : action === 'resume' && keys.isOther(to) ? (deps.resumeOther ? await deps.resumeOther(to, signed) : missing)
        : action === 'close' ? (deps.close ? await deps.close(to, confirmed) : missing)
          : action === 'resume' ? (deps.resume ? await deps.resume(to, signed) : missing)
            : handoff ? await handOff(theirs, asker, text, table, deps)
              : listing ? (deps.list ? await deps.list(asker, action, to) : missing)
                : archiving ? (deps.archive ? await deps.archive(asker, ownIds) : missing)
                : transferring ? (deps.transfer ? await deps.transfer(asker, to, ids, said, auto ? { auto: true, reason: text } : {}) : missing)
                : (deps.open ? await deps.open(to, signed) : missing);
    if (action === 'rename' && renameSaid && r) r = Object.assign({}, r, { said: renameSaid });
    if (action === 'model' && modelSaid && r) r = Object.assign({}, r, { said: modelSaid });
    if (action === 'resume' && r && r.outcome === 'alreadyOpen') r = { outcome: 'refused', reason: `a VS Code window already shows it; ${sendThere(manages(table, asker, to))}` };
    /* Only a plain message to a Claude Code conversation is kept: the panel's handshake says it typed nothing. */
    if (action === 'send' && !keys.isOther(to) && r && r.outcome === 'notReceived' && r.unanswered === true) {
      r = keep(dir, { id: String(req.id || ''), steward: asker, to, text, signed, title, at: Number(req.at) || now,
        term: typeof req.term === 'number' ? req.term : null, intro: !!intro, key }, r.reason || 'the panel did not answer', deps.now ? deps.now() : Date.now());
    } else if (action === 'send' && !keys.isOther(to) && r && r.outcome === 'submitted') {
      const dropped = dropQueued(dir, asker, to, Number(req.at) || now);
      if (dropped.length) r = Object.assign({}, r, { dropped });
    }
    if (r && r.outcome === 'submitted' && text && (action === 'send' || action === 'resume')) noteSend(dir, to, asker, title, text, now);
    if (intro && r && r.outcome === 'submitted' && deps.update) {
      deps.update(({ leads: L }) => { if (L[to] && L[to].lead === asker) { L[to] = Object.assign({}, L[to]); delete L[to].intro; delete L[to].reason; } });
    }
  } finally {
    carrying.delete(key);
    if (opening) { resuming.delete(to); doneOpening(dir, to, deps.pid); }
  }
  if (r && (r.outcome === 'submitted' || r.outcome === 'queued' || r.opened === true || (action === 'draft' && r.outcome === 'drafted'))) {
    // Read again under the lock: other requests run alongside this one, here and in other windows.
    try {
      withLock(path.join(dir, SENT_FILE), () => {
        const sent = readSent(dir, now);
        sent[key] = now;
        writeLocked(path.join(dir, SENT_FILE), JSON.stringify(sent) + '\n');
      });
    } catch (_) { /* a repeat is then not caught */ }
  }
  /* A conversation the supervisor has just opened, new or stored, is ticked for it as the user would tick it in the
     Supervisor panel; a resumed one once it is open, also when its text was then not sent. */
  const opened = action === 'open' ? (r && r.outcome === 'submitted' && typeof r.sessionId === 'string' && SESSION.test(r.sessionId) ? r.sessionId.toLowerCase() : '')
    : action === 'resume' && r && r.opened === true ? to : '';
  /* deps.manage returns false, or the reason as a string, when the conversation was not ticked, and { unticked, title }
     when another conversation left the full list to make room for it. */
  let ticked = false, unticked = '', room = null;
  if (opened && deps.manage) {
    try {
      const m = deps.manage(asker, opened);
      ticked = m !== false && typeof m !== 'string';
      if (typeof m === 'string') unticked = m;
      if (m && typeof m === 'object' && typeof m.unticked === 'string' && m.unticked) room = { key: m.unticked, title: String(m.title || '') };
    } catch (_) { /* the user ticks it in the panel */ }
  }
  const out = { outcome: (r && r.outcome) || 'uncertain', reason: (r && r.reason) || '' };
  if (r && typeof r.sessionId === 'string' && r.sessionId) out.sessionId = r.sessionId;
  if (r && r.opened === true) out.opened = true;
  if (ticked) {
    out.ticked = true;
    if (room) out.madeRoom = room;
  } else if (opened) {
    out.ticked = false;
    if (unticked) out.tickedReason = unticked;
  }
  if (r && r.said && typeof r.said === 'object') out.said = { at: Number(r.said.at) || 0, text: String(r.said.text || '') };
  /* A conversation opened with `temp` is registered with Agent Plus as temporary once it has its id (src/temporary.js). */
  if (action === 'open' && req.temp === true) {
    let made = null;
    if (!opened) made = { ok: false, reason: 'its session id was not known' };
    else if (!deps.makeTemporary) made = { ok: false, reason: 'this window cannot make a conversation temporary' };
    else {
      try { made = await deps.makeTemporary(opened); } catch (e) { made = { ok: false, reason: (e && e.message) || String(e) }; }
    }
    out.temporary = !!(made && made.ok === true);
    if (!out.temporary) out.temporaryReason = (made && made.reason) || 'Agent Plus did not say why';
  }
  if (r && Array.isArray(r.results)) out.results = r.results.concat(others);
  else if (others.length) out.results = others;
  if (r && typeof r.steward === 'string' && r.steward) { out.steward = r.steward; out.stewardTitle = r.stewardTitle || ''; }
  if (r && typeof r.lead === 'string' && r.lead) { out.lead = r.lead; out.leadTitle = r.leadTitle || ''; }
  if (said && !said.why) out.said = { at: said.at, text: said.text };
  if (r && typeof r.targetLine === 'string' && r.targetLine) out.targetLine = r.targetLine;
  if (r && Array.isArray(r.dropped) && r.dropped.length) out.dropped = r.dropped;
  return out;
}

/*
 * A lead's hand-over: the note goes into the conversation, and then the lead changes. When the conversation is not open
 * in any window here or elsewhere, the note is kept for the conversation's next turn instead (steward.py shows it once)
 * and the lead changes all the same.
 */
async function handOver(from, key, signed, to, deps) {
  let r = { outcome: 'notReceived', reason: 'the conversation is not open in this window' };
  /* Marked first: if a window goes away between the note and the change, stewards.js makes the change after
     HAND_OVER_MS and does not tell the new lead that no note was sent. */
  if (deps.update) {
    deps.update(({ leads: L }) => {
      const e = L[key];
      if (e && e.pending && e.pending.to === to) L[key] = Object.assign({}, e, { pending: Object.assign({}, e.pending, { sending: deps.now ? deps.now() : Date.now() }) });
    });
  }
  /* Another agent's conversation cannot read a note kept for its next turn (hooks/steward.py is Claude Code's), so its
     note is sent through Agent Plus as a message, and its own plugin says the lead changed. */
  const other = keys.isOther(key);
  if (other) r = deps.deliverOther ? await deps.deliverOther(key, signed) : r;
  else if (deps.shownHere(key)) r = await deps.deliver(key, signed);
  /* The handoff comes from another agent's supervisor, and Agent Plus delivers it wherever the conversation is open. */
  else if (keys.isOther(from) && deps.deliverByAgentPlus && deps.shownAnywhere && deps.shownAnywhere(key)) r = await deps.deliverByAgentPlus(key, signed);
  const told = r && r.outcome === 'submitted';
  if (!deps.update) return r;
  let made = false;
  deps.update(({ table, leads: L }) => {
    const e = L[key];
    if (!e || !e.pending || e.pending.to !== to || leads.leadOf(table, L, key) !== from) return;
    L[key] = { lead: to, term: e.term + 1, at: deps.now ? deps.now() : Date.now(), why: e.pending.by === 'panel' ? 'panel' : 'takeover', was: from, handed: true };
    if (!told && !other) L[key].tell = { kind: 'handover', from, text: signed, at: deps.now ? deps.now() : Date.now() };
    else if (e.tell) L[key].tell = e.tell;
    made = true;
  });
  if (!made) return { outcome: told ? 'uncertain' : 'refused', reason: told ? 'the note was sent, but the hand-over had been cancelled meanwhile' : 'the hand-over had been cancelled meanwhile' };
  const lead = { lead: to, leadTitle: (deps.titleOf && deps.titleOf(to)) || '' };
  return told ? Object.assign({}, r, lead) : Object.assign({ outcome: 'kept', reason: 'the conversation is not open in a window, so it reads the note at its next turn' }, lead);
}

/* Gives a handoff to one of `stewards`. When the conversation named one (`to`), only that one is tried. Otherwise the
   one whose message started the conversation's current turn goes first, then the others from the one the user typed
   to most recently; the first that can be reached takes it. */
async function handOff(stewards, from, text, table, deps) {
  const lead = leadNow(deps, from);
  const order = lead && stewards.includes(lead) ? [lead] : [];
  const missed = [];
  for (const s of order) {
    const title = (table[s].names && table[s].names[from]) || (deps.titleOf && deps.titleOf(from)) || '';
    const r = await postHandoff(s, handoffText(from, title, text), deps);
    if (r.outcome === 'submitted') return { outcome: 'submitted', reason: '', steward: s, stewardTitle: (deps.titleOf && deps.titleOf(s)) || '' };
    missed.push(`${s}: ${r.reason}`);
  }
  return { outcome: 'notReceived', reason: `no supervisor of this conversation could be reached (${missed.join('; ')})` };
}

module.exports = { CLAUDE_ONLY, CONFIRM_UPDATE, take, release, settled, retryQueued, notLead, managersOf, lastTurnByUser, turnByUserCache, notTypedText, typedTurn, QUEUED_DIR, QUEUE_GIVE_UP_MS, QUEUE_RETRY_MS, QUEUE_IDLE_RETRY_MS, QUEUE_KEEP_MS, handOverAsked, introWhy, saidBefore, SAID_MS, TRANSFER_MAX, ranBy, resume, heldBy, opensHere, handoffText, lastUserAt, lastUserCache, turnBegan, turnEnded, turnStart, turnStarter, turnsSince,
  typedBefore, noteTyped, typedForOthers, RELAY_DIR, MAX_AGE_MS, RAN_MS, RAN_WAITS_MS, SENT_FILE, SENDS_FILE, SENDS_KEEP_MS, TYPED_DIR,
  TYPED_KEEP_MS, FLAGS, LIST, USER_ONLY, ARCHIVE_MAX, RESUME_LOAD_MS, RESUME_SHOW_MS, RESUME_SEND_MS, RESUME_SCRIPT_WAIT_MS, lateText, tellLate };
