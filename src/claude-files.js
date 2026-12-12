// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Claude Code's paths, and incremental reads of append-only files.
 *
 * Several parts of the extension need the same lookups: Claude Code's directory, the session id format, the project
 * folder holding a conversation's transcript, and which conversations still have one. They live here so that separate
 * copies cannot drift apart unnoticed, with one honouring CLAUDE_CONFIG_DIR and another not, or one walk skipping an
 * unreadable folder where another stops.
 *
 * Transcripts are append-only, so each reader keeps its offset and a pass reads only what was added since, in whole
 * lines (the last line may be mid-write). Readers of the same file that ask at the same moment share one pass, so a
 * transcript of several hundred megabytes is read only once.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
/* Re-exported for the modules that write files beside the plans; the one implementation is src/files.js. */
const { writeAtomic } = require('./files');

/** Claude Code's own directory: CLAUDE_CONFIG_DIR when set, as Claude Code reads it, and ~/.claude otherwise. */
const claudeDir = () => process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
/* One folder per starting directory, and in each one transcript per conversation, named by its session id. */
const projectsDir = () => path.join(claudeDir(), 'projects');

/* Where every plugin keeps its own data, and the companion plugin's folder in it. The two are kept apart because a file
   watcher needs a base that already exists, and the plugin's is created when the plugin is installed, which may be
   after this extension has started. The plugin's folder has two names; src/data-folder.js says which is in use, and
   can change its answer once while this extension runs, so it is asked each time. */
const dataRoot = () => path.join(claudeDir(), 'plugins', 'data');
const planDir = () => require('./data-folder').inUse(dataRoot());

/** A session id as Claude Code writes it. */
const SESSION = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/*
 * The project folders, or null when the projects folder itself cannot be read. A symbolic link to a directory counts,
 * since Claude Code reads and writes through it. A link whose target is missing now (a drive that is not mounted)
 * counts too, so listing it fails and nothing under it is treated as deleted.
 */
function projectFolders(projects = projectsDir()) {
  let entries;
  try { entries = fs.readdirSync(projects, { withFileTypes: true }); } catch (_) { return null; }
  const out = [];
  for (const e of entries) {
    const dir = path.join(projects, e.name);
    if (e.isDirectory()) out.push(dir);
    else if (e.isSymbolicLink()) {
      try { if (fs.statSync(dir).isDirectory()) out.push(dir); } catch (_) { out.push(dir); }
    }
  }
  return out;
}

/*
 * Transcript locations by session id, and when each search that found none may be tried again. Session ids are unique
 * across projects, so a location once found stays valid. A search stats a file in every project folder, of which there
 * can be thousands, so a miss is searched for again only after MISS_MS, then after twice as long each time, up to
 * MISS_MAX_MS: a conversation whose first message is not written yet turns up within seconds, and a plan whose
 * transcript was deleted would otherwise cost a full search on every pass.
 */
const MISS_MS = 10000;
const MISS_MAX_MS = 5 * 60000;
const found = new Map();
const missed = new Map();

/* projectFolders() for one projects folder, kept until that folder's modification time changes, which it does when a
   project folder is added or removed. File system timestamps are coarse, so a folder added in the same tick as the
   listing leaves the time as it was; a listing made within RACY_MS of the last change is therefore not kept. */
const RACY_MS = 3000;
let foldersKey = '', foldersList = null;
function knownFolders(projects) {
  let st;
  try { st = fs.statSync(projects); } catch (_) { return projectFolders(projects); }
  const key = projects + '\0' + st.mtimeMs;
  if (key !== foldersKey) {
    foldersList = projectFolders(projects);
    foldersKey = foldersList && Date.now() - st.mtimeMs > RACY_MS ? key : '';
  }
  return foldersList;
}

/* Claude Code's folder name for a working directory; one longer than 200 characters gets a hash it computes itself. */
function folderName(cwd) {
  const name = String(cwd || '').replace(/[^a-zA-Z0-9]/g, '-');
  return name && name.length <= 200 ? name : '';
}

/**
 * The transcript of one conversation, or '' when there is none. A conversation continued from another working directory
 * has a transcript in each of their folders; only the newest is still written. `cwd`, the working directory of a process
 * that runs the conversation now, names the folder that process writes to, and that folder is searched first. It may
 * be given as a function, called only when the transcript's place is not known yet.
 */
function transcriptOf(session, projects = projectsDir(), now = Date.now(), cwd = '') {
  if (!SESSION.test(String(session || ''))) return '';
  const key = projects + '\0' + session;
  const known = found.get(key);
  if (known && fs.existsSync(known)) return known;
  found.delete(key);
  const folder = folderName(typeof cwd === 'function' ? cwd() : cwd);
  const hinted = folder ? path.join(projects, folder, session + '.jsonl') : '';
  if (hinted && fs.existsSync(hinted)) { missed.delete(key); found.set(key, hinted); return hinted; }
  const miss = missed.get(key);
  if (miss && now - miss.at < miss.wait) return '';
  let best = '', at = -1;
  for (const dir of knownFolders(projects) || []) {
    const file = path.join(dir, session + '.jsonl');
    let t;
    try { t = fs.statSync(file).mtimeMs; } catch (_) { continue; }
    if (t > at) { best = file; at = t; }
  }
  return settled(key, best, miss, now);
}

/* Records the result of a search for `key`: the path it found, or, when it found nothing, when to search again. */
function settled(key, best, miss, now) {
  if (best) { missed.delete(key); found.set(key, best); return best; }
  if (missed.size > 500) missed.clear();
  missed.set(key, { at: now, wait: miss ? Math.min(miss.wait * 2, MISS_MAX_MS) : MISS_MS });
  return '';
}

/**
 * transcriptOf() for several conversations at once, as a Map of session id to path or ''. With more than a couple to
 * search for, listing each project folder once is cheaper than looking for each transcript in every folder.
 */
function transcriptsOf(sessions, projects = projectsDir(), now = Date.now()) {
  const out = new Map(), todo = [];
  for (const session of sessions) {
    if (out.has(session)) continue;
    if (!SESSION.test(String(session || ''))) { out.set(session, ''); continue; }
    const key = projects + '\0' + session, known = found.get(key);
    if (known && fs.existsSync(known)) { out.set(session, known); continue; }
    found.delete(key);
    const miss = missed.get(key);
    if (miss && now - miss.at < miss.wait) { out.set(session, ''); continue; }
    todo.push(session);
  }
  if (todo.length <= 2) {
    for (const session of todo) out.set(session, transcriptOf(session, projects, now));
    return out;
  }
  const want = new Map(todo.map((s) => [s + '.jsonl', s])), hits = new Map();
  for (const dir of knownFolders(projects) || []) {
    let names;
    try { names = fs.readdirSync(dir); } catch (_) { continue; }
    for (const n of names) {
      const session = want.get(n);
      if (session) (hits.get(session) || hits.set(session, []).get(session)).push(path.join(dir, n));
    }
  }
  for (const session of todo) {
    const key = projects + '\0' + session, files = hits.get(session) || [];
    let best = files.length === 1 ? files[0] : '', at = -1;
    if (files.length > 1) {
      for (const file of files) {
        let t;
        try { t = fs.statSync(file).mtimeMs; } catch (_) { continue; }
        if (t > at) { best = file; at = t; }
      }
    }
    out.set(session, settled(key, best, missed.get(key), now));
  }
  return out;
}

/*
 * The project folders under `projects` whose names `test` accepts, or null when `projects` cannot be read. Kept under
 * `key` until the projects folder's modification time changes, as knownFolders() keeps its list.
 */
const picked = new Map();
function foldersMatching(projects, key, test) {
  const all = knownFolders(projects);
  if (!all) return null;
  const k = projects + '\0' + key, hit = picked.get(k);
  if (hit && hit.of === all) return hit.dirs;
  const dirs = all.filter((dir) => test(path.basename(dir)));
  if (picked.size > 50) picked.clear();
  picked.set(k, { of: all, dirs });
  return dirs;
}

/**
 * Every session id that still has a transcript, or null when that could not be established.
 *
 * Null rather than a partial set: an unlistable project folder would make all its conversations look gone, and their
 * plans would be deleted. No transcripts at all also gives null; on such a machine skipping the cleanup loses nothing.
 *
 * Only the one level is read. Deeper down are the transcripts of sub-agents, which are not conversations.
 */
function liveSessions(projects = projectsDir()) {
  const folders = projectFolders(projects);
  if (!folders) return null;
  const live = new Set();
  for (const dir of folders) {
    let names;
    try { names = fs.readdirSync(dir); } catch (_) { return null; }
    for (const n of names) if (n.endsWith('.jsonl')) live.add(n.slice(0, -6));
  }
  return live.size ? live : null;
}

const CHUNK = 8 << 20;
/* The readers waiting for a pass over each file. A pass starts once the requests made at the same moment are in. */
const batches = new Map();

/**
 * Feed `reader` the complete lines of `file` after `reader.pos` and advance `reader.pos`. Resolves to false if the file
 * cannot be read.
 *
 * `reader.take(data, at)` is given a buffer of whole lines that starts at file offset `at`, in file order, and may be
 * called several times; the buffer is reused once it returns. A file shorter than `reader.pos` was replaced rather than
 * appended to, so it is read again from the start, after `reader.reset()` if the reader has one.
 */
function readLines(file, reader) {
  let batch = batches.get(file);
  if (!batch) {
    batch = { readers: [] };
    batches.set(file, batch);
    batch.done = new Promise((resolve) => setImmediate(resolve)).then(() => {
      batches.delete(file);
      return pass(file, batch.readers);
    });
  }
  batch.readers.push(reader);
  return batch.done;
}

async function pass(file, readers) {
  let size;
  try { size = (await fs.promises.stat(file)).size; } catch (_) { return false; }
  for (const r of readers) {
    if (r.pos > size) { r.pos = 0; if (r.reset) r.reset(); }
  }
  const from = Math.min(...readers.map((r) => r.pos));
  if (from >= size) return true;
  let fh;
  try { fh = await fs.promises.open(file, 'r'); } catch (_) { return false; }
  try {
    const buf = Buffer.alloc(Math.min(CHUNK, size - from));
    let pos = from, carry = Buffer.alloc(0);
    while (pos < size) {
      const { bytesRead } = await fh.read(buf, 0, Math.min(buf.length, size - pos), pos);
      if (!bytesRead) break;
      const start = pos - carry.length;
      pos += bytesRead;
      const data = carry.length ? Buffer.concat([carry, buf.subarray(0, bytesRead)]) : buf.subarray(0, bytesRead);
      const end = data.lastIndexOf(0x0a);
      if (end === -1) { carry = Buffer.from(data); continue; }
      const whole = data.subarray(0, end + 1), past = start + whole.length;
      for (const r of readers) {
        if (r.pos >= past) continue;
        const skip = Math.max(0, r.pos - start);
        r.take(whole.subarray(skip), start + skip);
        r.pos = past;
      }
      carry = Buffer.from(data.subarray(end + 1));
    }
  } finally {
    await fh.close();
  }
  return true;
}

const BACK_CHUNK = 64 * 1024;

/**
 * Visits the lines at the end of `file`, newest first, reading it backwards BACK_CHUNK bytes at a time, so a caller that
 * finds what it looks for near the end reads only that far. A line cut by the start of a chunk is completed from the
 * next one. visit(line) gets each line as a Buffer and stops the walk by returning true; a caller can look for words in
 * it before decoding it, since most lines of a transcript are tool results it has no use for.
 *
 * The lines visited are those src/sent-check.js tail(file, bytes) returns: every non-empty line that starts after the
 * last `bytes` bytes begin, the one being written included; searching that tail from its end finds the same line as
 * this walk. With `whole`, a line that starts right at that first byte counts too, as for a tail decoded as it is. Once
 * that tail has been visited in full, more(bytes, size) returns a larger byte count to keep walking, or any other value
 * to stop; `size` is the file's size the walk goes by.
 * A line that starts before `floor` is not visited.
 *
 * Returns { size, end }: the file's size when it was opened and the offset just past its last newline, 0 when the walk
 * reached none; null when the file cannot be read.
 */
function backLines(file, visit, { bytes = Infinity, more = () => 0, whole = false, floor = 0, chunk = BACK_CHUNK } = {}) {
  let fd;
  try { fd = fs.openSync(file, 'r'); } catch (_) { return null; }
  try {
    const size = fs.fstatSync(fd).size;
    let window = bytes, end = -1;
    const inside = (start) => window >= size || (whole ? start >= size - window : start > size - window);
    /* Widens the window until a line that starts at `start` is inside it; false when more() gives no larger window. */
    const reach = (start) => {
      while (!inside(start)) {
        const next = more(window, size);
        if (!(next > window)) return false;
        window = next;
      }
      return true;
    };
    const offer = (line, start) => {
      if (!line.length) return false;
      if (start < floor || !reach(start)) return true;
      return visit(line) === true;
    };
    let pos = size, carry = null;
    while (pos > 0) {
      /* The line in `carry` starts at or before pos, so once pos is below the floor or before the window, the walk
         stops. */
      if (carry && (pos < floor || !reach(pos))) return { size, end: Math.max(end, 0) };
      const n = Math.min(chunk, pos);
      pos -= n;
      const buf = Buffer.alloc(n);
      const got = fs.readSync(fd, buf, 0, n, pos);
      const data = carry ? Buffer.concat([buf.subarray(0, got), carry]) : buf.subarray(0, got);
      let stop = data.length;
      while (stop > 0) {
        const i = data.lastIndexOf(0x0a, stop - 1);
        if (i === -1) break;
        if (end < 0) end = pos + i + 1;
        if (offer(data.subarray(i + 1, stop), pos + i + 1)) return { size, end };
        stop = i;
      }
      carry = data.subarray(0, stop);
    }
    if (carry) offer(carry, 0);
    return { size, end: Math.max(end, 0) };
  } catch (_) {
    return null;
  } finally {
    try { fs.closeSync(fd); } catch (_) { /* closed */ }
  }
}

/**
 * `run(key, opts)`, one at a time per key, with no request lost.
 *
 * A request made during a pass waits for the next one, because the running pass read the file before the request and
 * with another caller's options. All requests queued meanwhile share that next pass, with their options combined by
 * `merge`.
 */
function oneAtATime(run, merge = (a, b) => Object.assign({}, a, b)) {
  const running = new Map();
  const start = (key, opts) => {
    const slot = { next: null };
    running.set(key, slot);
    slot.done = Promise.resolve().then(() => run(key, opts)).finally(() => {
      if (running.get(key) === slot) running.delete(key);
      const next = slot.next;
      if (next) start(key, next.opts).done.then(next.resolve, next.reject);
    });
    return slot;
  };
  return (key, opts = {}) => {
    const slot = running.get(key);
    if (!slot) return start(key, opts).done;
    if (slot.next) { slot.next.opts = merge(slot.next.opts, opts); return slot.next.promise; }
    const next = { opts };
    next.promise = new Promise((resolve, reject) => { next.resolve = resolve; next.reject = reject; });
    slot.next = next;
    return next.promise;
  };
}

/*
 * Whether Claude Code files the conversations of working directory `folder` in `dir`, a folder under projects/. A name
 * over 200 characters is cut at 200 and gets a hyphen and a hash this code does not compute. On Windows and macOS file
 * names ignore case, and so does the match.
 */
function filedUnder(dir, folder) {
  const fold = process.platform === 'win32' || process.platform === 'darwin' ? (t) => t.toLowerCase() : (t) => t;
  const name = fold(String(folder || '').replace(/[^a-zA-Z0-9]/g, '-'));
  const d = fold(String(dir || ''));
  if (!name || !d) return false;
  return name.length <= 200 ? d === name : d.startsWith(name.slice(0, 200) + '-');
}

module.exports = {
  claudeDir, projectsDir, planDir, dataRoot, SESSION, projectFolders, foldersMatching, transcriptOf, transcriptsOf, liveSessions, folderName,
  readLines, backLines, oneAtATime, writeAtomic, filedUnder, MISS_MS, CHUNK, BACK_CHUNK,
};
