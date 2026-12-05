// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Tells this window's panels when the files beside Claude Code's panel change (src/webview.js), so that a panel reloads
 * the stylesheet or its efforts as soon as any window rewrites them; extension.js puts the two revisions in the
 * message. The panels also ask now and again on their own, and when they get the focus, so a change this misses shows
 * up all the same.
 *
 * A change goes only to the panels it concerns. The live stylesheet carries the settings, which every panel needs,
 * and the background work of every conversation on the machine, which only the panels of those conversations show: on
 * a busy machine that part changes every few seconds. So a rewrite that leaves the settings as they were goes only to
 * the panels of the conversations whose work changed, and a change to a conversation's efforts file only to that
 * conversation's panels.
 *
 * The folder is watched rather than the files: they are replaced by a rename, and a watch on a file itself would stay on
 * the old one. Changes that come close together are passed on in one message.
 *
 * The message to a conversation's panels also carries a signature of what those panels read from the stylesheet: the
 * settings and that conversation's own work (signature()). When a panel gets the focus and asks for the revisions, on
 * a busy machine the revision has almost always moved, for other conversations' work; a panel whose stylesheet has the
 * signature it is told does not load it again.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const SETTLE_MS = 150;
/* The stylesheet's properties that list a conversation's work. Each entry names its conversation in `session`, and
   an entry for work left behind by a worker also names, in `launcher`, the conversation that started it
   (src/webview.js). */
const ACTIVITY = ['schedule', 'background', 'workers', 'detached'];
const EFFORT_FILE = /^claude-code-extras\.effort\.([0-9a-f-]{36})\.css$/i;

/*
 * The stylesheet split in two: `rest`, everything but the work lists, and `by`, each conversation's entries in them.
 * `by` is null when a list cannot be read, which then counts as a change for everyone.
 */
function summary(css) {
  let rest = String(css || '');
  const by = new Map();
  for (const name of ACTIVITY) {
    const m = new RegExp(`--cce-${name}:"([A-Za-z0-9+/=]*)"`).exec(rest);
    if (!m) continue;
    rest = rest.replace(m[0], `--cce-${name}:""`);
    let list;
    try { list = JSON.parse(Buffer.from(m[1], 'base64').toString('utf8')); } catch (_) { return { rest, by: null }; }
    for (const e of Array.isArray(list) ? list : []) {
      for (const sid of new Set([e && e.session, e && e.launcher])) {
        if (typeof sid !== 'string' || !sid) continue;
        const k = sid.toLowerCase();
        by.set(k, (by.get(k) || '') + name + JSON.stringify(e) + '\n');
      }
    }
  }
  return { rest, by };
}

/* Who is told of a new stylesheet: 'all', or the conversations whose entries changed. */
function changedFor(was, now) {
  if (!was || !was.by || !now.by || was.rest !== now.rest) return 'all';
  const out = [];
  for (const k of new Set([...was.by.keys(), ...now.by.keys()])) if (was.by.get(k) !== now.by.get(k)) out.push(k);
  return out;
}

const hash = (text) => crypto.createHash('sha1').update(text).digest('hex').slice(0, 16);

/* A key for a file's text built from its stat, or '' when the stat cannot identify it. Every writer of these files
   replaces them by a rename (src/webview.js), which gives the file a new inode, so the same inode, size and
   modification time is the same text; a file system that reports no inode is read every time. */
const statKey = (st) => (st && st.ino ? `${st.ino}:${st.size}:${st.mtimeMs}` : '');

/**
 * `name`: the revision image's file name, and `css` the live stylesheet's. tellAll() is called when the settings may have
 * changed, tellSession(id, moved) when only the work or efforts of conversation id changed, with `moved` true when its
 * work in the stylesheet did. watch(dirs) starts watching each of `dirs` and stops watching those no longer given; a
 * folder that cannot be watched is logged once, and its changes reach the panels when they next ask. signature(dir, id)
 * hashes the stylesheet in `dir` as the panels of conversation id see it, or returns '' when there is nothing to hash.
 */
function create({ name, css, tellAll, tellSession, log = () => {}, settleMs = SETTLE_MS, watchDir = fs.watch,
  read = (f) => fs.readFileSync(f, 'utf8'), stat = (f) => fs.statSync(f) }) {
  const watchers = new Map(), seen = new Map();
  /* Folders whose watch could not start: each is logged once, not again on every write. */
  const failed = new Set();
  let timer = null, all = false;
  const sessions = new Set(), moved = new Set();
  /* The stylesheet of each folder as last read, by statKey: the revision image also moves when only a conversation's
     efforts change, and each panel that asks for the revisions needs a signature. */
  const parsed = new Map();
  const entry = (dir) => {
    const f = path.join(dir, css);
    let st;
    try { st = stat(f); } catch (_) { parsed.delete(dir); return null; }
    const key = statKey(st), hit = parsed.get(dir);
    if (key && hit && hit.key === key) return hit;
    let text;
    try { text = read(f); } catch (_) { parsed.delete(dir); return null; }
    const e = { key, summary: summary(text), restHash: null };
    if (key) parsed.set(dir, e); else parsed.delete(dir);
    return e;
  };
  const load = (dir) => { const e = entry(dir); return e ? e.summary : null; };
  const flush = () => {
    timer = null;
    const everyone = all, ids = [...sessions], work = new Set(moved);
    all = false; sessions.clear(); moved.clear();
    try {
      if (everyone) tellAll();
      else for (const id of ids) tellSession(id, work.has(id));
    } catch (e) { log(`revision watch: ${e.message}`); }
  };
  const soon = () => {
    if (timer) return;
    timer = setTimeout(flush, settleMs);
    if (timer.unref) timer.unref();
  };
  const stylesheet = (dir) => {
    /* Missing for now: every panel is told. */
    const now = load(dir);
    const was = seen.get(dir);
    seen.set(dir, now);
    const to = now ? changedFor(was, now) : 'all';
    if (to === 'all') all = true; else for (const id of to) { sessions.add(id); moved.add(id); }
    soon();
  };
  /* The settings and the conversation's own entries, which is all its panels read from the stylesheet
     (src/page/82-scheduled-tasks.js keeps an entry whose session or launcher is the conversation). */
  const signature = (dir, id) => {
    const e = dir ? entry(dir) : null;
    if (!e || !e.summary.by) return '';
    if (e.restHash === null) e.restHash = hash(e.summary.rest);
    return hash(e.restHash + '\n' + (e.summary.by.get(String(id || '').toLowerCase()) || ''));
  };
  const close = (dir) => {
    const w = watchers.get(dir);
    watchers.delete(dir);
    seen.delete(dir);
    parsed.delete(dir);
    try { if (w) w.close(); } catch (_) { /* already closed */ }
  };
  const watch = (dirs) => {
    const want = new Set((dirs || []).filter(Boolean));
    for (const dir of [...watchers.keys()]) if (!want.has(dir)) close(dir);
    for (const dir of want) {
      if (watchers.has(dir)) continue;
      try {
        const w = watchDir(dir, (event, file) => {
          const f = file ? String(file) : '';
          /* Some platforms give no file name: everyone is told, which costs the panels one request each. */
          if (!f) { all = true; soon(); return; }
          if (f === name) { stylesheet(dir); return; }
          const m = EFFORT_FILE.exec(f);
          if (m) { sessions.add(m[1].toLowerCase()); soon(); }
        });
        if (w.on) w.on('error', (e) => { log(`revision watch on ${dir} stopped: ${e.message}`); close(dir); });
        watchers.set(dir, w);
        seen.set(dir, load(dir));
        failed.delete(dir);
      } catch (e) {
        if (!failed.has(dir)) log(`revision watch on ${dir} not started: ${e.message}`);
        failed.add(dir);
      }
    }
  };
  const dispose = () => {
    for (const dir of [...watchers.keys()]) close(dir);
    if (timer) { clearTimeout(timer); timer = null; }
  };
  return { watch, dispose, signature, watched: () => [...watchers.keys()] };
}

module.exports = { create, summary, changedFor, statKey, SETTLE_MS, ACTIVITY };
