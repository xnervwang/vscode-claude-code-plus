// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Renaming a conversation at its own request: the plugin's hooks/retitle.py (plan_common.request_retitle) writes the
 * request, and the window hosting the conversation carries it out. The files and their order are Agent Plus's
 * docs/protocol.md, "Retitle requests":
 *
 *   <plan dir>/retitle/<key>.json          { format, key, agent, sessionId, title, at, via }   written by the requester
 *   <plan dir>/retitle/<key>.claimed       the request, once a window has claimed it by renaming the file
 *   <plan dir>/retitle/<key>.result.json   { format, key, outcome, reason, title, at }           read and removed by it
 *
 * Any process can write a request, so a window renames only when the conversation's own transcript has the Bash call
 * that ran retitle.py with this title in its command, within the last RAN_MS; each such call is used once.
 *
 * The title must also fit (src/title-record.js MAX_WIDTH). A title the user gave, or one the conversation or a
 * supervisor gave less than a day ago, is replaced only when the request says the user asked for it (`asked`). That is
 * believed when the user typed a message in the conversation less than 30 minutes before the call, as for a supervisor
 * moving conversations (src/relay.js saidBefore).
 */
const fs = require('fs');
const path = require('path');
const titleMarks = require('./title-marks');
const titleRecord = require('./title-record');
const { saidBefore } = require('./relay');
const { FROM_HEAD } = require('./stewards');

const DIR = 'retitle';
const KEY = /^[0-9a-z]{12,40}$/;
const FORMAT = 1;
/* How long a window that does not show the conversation waits before it takes a request, so that a window showing it
   takes it first. */
const OTHERS_WAIT_MS = 2000;
const RAN_MS = 5 * 60000;
const OLD_MS = 10 * 60000;
/* Bytes read from the end of the transcript to find the call. */
const TAIL_BYTES = 2 * 1024 * 1024;
const SCRIPT = 'retitle.py';
/* The same wording as the shared scripts (Agent Plus docs/protocol.md). */
const NOT_ASKED = 'the user typed nothing in this conversation in the 30 minutes before this rename, so it is not one the user asked for; '
  + 'rename it without asked, or suggest the title in your reply';

/* The title cleaned as the protocol says (Agent Plus's docs/protocol.md, "Retitle requests"). It is not cut: one too
   wide is refused, and the conversation shortens it. */
function cleanTitle(raw) {
  return titleMarks.withoutMarks(String(raw || '').replace(/\s+/g, ' ').trim()).replace(/\s+/g, ' ').trim();
}

/*
 * The id of that call for `title` in the transcript `file`, or '' if there is none younger than RAN_MS and not in
 * `used`. Claude Code writes the call a moment after the command starts, so the caller looks again before refusing.
 */
function ranRetitle(file, title, { now = Date.now(), used = new Set() } = {}) {
  let text = '';
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const size = fs.fstatSync(fd).size, len = Math.min(size, TAIL_BYTES);
    const b = Buffer.alloc(len);
    const n = fs.readSync(fd, b, 0, len, size - len);
    text = b.toString('utf8', 0, n);
  } catch (_) { return ''; }
  finally { if (fd !== undefined) try { fs.closeSync(fd); } catch (_) { /* closed */ } }
  const lines = text.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i];
    if (!l.includes(SCRIPT) || !l.includes('"tool_use"')) continue;
    let r;
    try { r = JSON.parse(l); } catch (_) { continue; }
    if (!r || r.type !== 'assistant' || r.isSidechain === true) continue;
    const at = Date.parse(r.timestamp);
    if (!(at > 0) || now - at > RAN_MS) continue;
    const blocks = r.message && Array.isArray(r.message.content) ? r.message.content : [];
    for (const blk of blocks) {
      const command = blk && blk.type === 'tool_use' && blk.name === 'Bash' && blk.input ? String(blk.input.command || '') : '';
      if (!command.includes(SCRIPT) || !command.includes(title) || used.has(blk.id)) continue;
      /* retitle.py --suggest only records a suggestion and sends no rename request. */
      const line = command.slice(command.lastIndexOf('\n', command.indexOf(SCRIPT)) + 1).split('\n')[0];
      if (/(^|\s)--suggest(\s|$)/.test(line)) continue;
      return String(blk.id || '');
    }
  }
  return '';
}

/* Writes `data` as JSON to `file` by way of a temporary file in the same folder, renamed over it. */
function writeJson(file, data) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data) + '\n');
  fs.renameSync(tmp, file);
}

/*
 * deps: dir (the plan dir), shows(id) whether a panel of this window shows the conversation, transcriptOf(id),
 * rename(id, title, { by }) -> { outcome: 'done' | 'refused' | 'failed', reason }, titleRecordOf(id) the conversation's
 * title record or null, now(), sleep(ms), log(line).
 * Returns { scan, folder }. scan() takes the requests waiting in the folder and resolves when it has answered them.
 * `folder` is read from deps.dir each time, since the plan dir can move while the window runs (src/data-folder.js).
 */
function create(deps) {
  const now = deps.now || Date.now;
  const sleep = deps.sleep || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  const folderOf = () => path.join(deps.dir, DIR);
  const firstSeen = new Map();
  const used = new Set();
  const answer = (key, outcome, reason, title) => {
    try { writeJson(path.join(folderOf(), `${key}.result.json`), { format: FORMAT, key, outcome, reason, title, at: now() }); }
    catch (e) { if (deps.log) deps.log(`retitle ${key}: the answer could not be written: ${e.message}`); }
    try { fs.unlinkSync(path.join(folderOf(), `${key}.claimed`)); } catch (_) { /* gone */ }
  };
  const carryOut = async (key, req) => {
    const id = String(req.sessionId || '').toLowerCase();
    const raw = typeof req.title === 'string' ? req.title : '';
    if (req.format !== FORMAT || req.agent !== 'Claude Code' || !id) return answer(key, 'refused', 'the request is not one for a Claude Code conversation', '');
    const file = deps.transcriptOf(id);
    let call = file ? ranRetitle(file, raw, { now: now(), used }) : '';
    for (const ms of [500, 1000, 2000, 3000]) {
      if (call || !file) break;
      await sleep(ms);
      call = ranRetitle(file, raw, { now: now(), used });
    }
    if (!call) return answer(key, 'refused', `the conversation's transcript has no ${SCRIPT} command with this title in the last 5 minutes`, '');
    used.add(call);
    const title = cleanTitle(raw);
    if (!title) return answer(key, 'refused', 'the title is empty once white space and marks are taken out', '');
    const wide = titleRecord.tooWide(title);
    if (wide) return answer(key, 'refused', wide, '');
    let asked = false;
    if (req.asked === true) {
      /* A supervisor's message speaks for the user, but when the user asks a supervisor for a rename, the supervisor
         makes it, with steward-relay.py --rename --said-at, where the user's own words are checked. */
      const said = saidBefore(file, call, 0, deps.dir, now());
      if (said.why || said.text.startsWith(FROM_HEAD)) return answer(key, 'refused', NOT_ASKED, '');
      asked = true;
    }
    const no = titleRecord.refusal(deps.titleRecordOf ? deps.titleRecordOf(id) : null, { asked, now: now() });
    if (no) return answer(key, 'refused', no, '');
    let r;
    try { r = await deps.rename(id, title, { by: asked ? 'user' : 'self' }); } catch (e) { r = { outcome: 'failed', reason: (e && e.message) || String(e) }; }
    const outcome = r && (r.outcome === 'done' || r.outcome === 'refused') ? r.outcome : 'failed';
    answer(key, outcome, outcome === 'done' ? '' : (r && r.reason) || 'renaming failed', outcome === 'done' ? title : '');
    if (deps.log) deps.log(`retitle ${id}: ${outcome}${outcome === 'done' ? ` "${title}"` : ` (${(r && r.reason) || ''})`}`);
  };
  let running = null, again = false;
  const pass = async () => {
    const folder = folderOf();
    let names = [];
    try { names = fs.readdirSync(folder); } catch (_) { return; }
    const t = now();
    for (const n of names) {
      const f = path.join(folder, n);
      try { if (t - fs.statSync(f).mtimeMs > OLD_MS) fs.unlinkSync(f); } catch (_) { /* gone */ }
    }
    const later = [];
    for (const n of names) {
      const m = /^(.+)\.json$/.exec(n);
      if (!m || n.endsWith('.result.json') || !KEY.test(m[1])) continue;
      const key = m[1], f = path.join(folder, n);
      let req;
      try { req = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { continue; }
      const id = String((req && req.sessionId) || '').toLowerCase();
      if (!(deps.shows && deps.shows(id))) {
        const seen = firstSeen.get(key) || t;
        firstSeen.set(key, seen);
        if (t - seen < OTHERS_WAIT_MS) { later.push(OTHERS_WAIT_MS - (t - seen)); continue; }
      }
      try { fs.renameSync(f, path.join(folder, `${key}.claimed`)); } catch (_) { firstSeen.delete(key); continue; }
      firstSeen.delete(key);
      await carryOut(key, req || {});
    }
    for (const k of [...firstSeen.keys()]) if (!names.includes(`${k}.json`)) firstSeen.delete(k);
    if (later.length && deps.later) deps.later(Math.min(...later) + 50);
  };
  const scan = () => {
    if (running) { again = true; return running; }
    running = (async () => {
      try { do { again = false; await pass(); } while (again); } finally { running = null; }
    })();
    return running;
  };
  return { scan, get folder() { return folderOf(); } };
}

module.exports = { create, cleanTitle, ranRetitle, DIR, OTHERS_WAIT_MS, RAN_MS };
