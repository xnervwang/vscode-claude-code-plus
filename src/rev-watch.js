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
 * A change goes only to the panels it concerns. The live stylesheet carries the settings, which every panel needs, so
 * every panel hears of a new one; a change to a conversation's efforts file goes to that conversation's panels alone.
 *
 * The folder is watched rather than the files: they are replaced by a rename, and a watch on a file itself would stay on
 * the old one. Changes that come close together are passed on in one message.
 */
const fs = require('fs');
const path = require('path');

const SETTLE_MS = 150;
const EFFORT_FILE = /^claude-code-extras\.effort\.([0-9a-f-]{36})\.css$/i;

/* A key for a file's text built from its stat, or '' when the stat cannot identify it. Every writer of these files
   replaces them by a rename (src/webview.js), which gives the file a new inode, so the same inode, size and
   modification time is the same text; a file system that reports no inode is read every time. */
const statKey = (st) => (st && st.ino ? `${st.ino}:${st.size}:${st.mtimeMs}` : '');

/**
 * `name`: the revision image's file name, and `css` the live stylesheet's. tellAll() is called when the settings may have
 * changed, tellSession(id) when only the efforts of conversation id changed. watch(dirs) starts watching each of `dirs`
 * and stops watching those no longer given; a folder that cannot be watched is logged once, and its changes reach the
 * panels when they next ask.
 */
function create({ name, css, tellAll, tellSession, log = () => {}, settleMs = SETTLE_MS, watchDir = fs.watch,
  stat = (f) => fs.statSync(f) }) {
  const watchers = new Map();
  /* Folders whose watch could not start: each is logged once, not again on every write. */
  const failed = new Set();
  let timer = null, all = false;
  const sessions = new Set();
  /* The revision image also moves when only the efforts change, so every panel is told only when the stylesheet itself
     has been replaced. `seen` keeps each folder's stylesheet as last seen, by inode, size and modification time. Every
     write is a rename, so a file system that reports no inode still gives each write a new time. A stylesheet that
     cannot be stat'ed counts as a change. */
  const seen = new Map();
  const keyOf = (dir) => {
    try { const st = stat(path.join(dir, css)); return `${st.ino || 0}:${st.size}:${st.mtimeMs}`; } catch (_) { return ''; }
  };
  const stylesheet = (dir) => {
    const key = keyOf(dir);
    if (!key || key !== seen.get(dir)) { all = true; soon(); }
    seen.set(dir, key);
  };
  const flush = () => {
    timer = null;
    const everyone = all, ids = [...sessions];
    all = false; sessions.clear();
    try {
      if (everyone) tellAll();
      else for (const id of ids) tellSession(id);
    } catch (e) { log(`revision watch: ${e.message}`); }
  };
  const soon = () => {
    if (timer) return;
    timer = setTimeout(flush, settleMs);
    if (timer.unref) timer.unref();
  };
  const close = (dir) => {
    const w = watchers.get(dir);
    watchers.delete(dir);
    seen.delete(dir);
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
        seen.set(dir, keyOf(dir));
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
  return { watch, dispose, watched: () => [...watchers.keys()] };
}

module.exports = { create, statKey, SETTLE_MS };
