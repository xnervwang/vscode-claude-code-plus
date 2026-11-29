// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Tells this window's panels when the revision image beside Claude Code's panel moves (src/webview.js), so that a panel
 * reloads the stylesheet or the efforts as soon as any window rewrites them. Without it each panel had to ask for the
 * image every few seconds, and those requests were most of what an idle panel cost the renderer that holds the panels.
 * The panels still ask now and again on their own, and when they get the focus, so a change this misses shows up all
 * the same.
 *
 * The folder is watched rather than the file: the image is replaced by a rename, and a watch on the file itself would
 * stay on the old one. Several writes close together are told once.
 */
const fs = require('fs');

const SETTLE_MS = 150;

/**
 * `name`: the image's file name. `tell()` is called once the image has changed. watch(dirs) keeps a watch on each of
 * `dirs` and drops those no longer given; a folder that cannot be watched is logged and left to the panels' own asking.
 */
function create({ name, tell, log = () => {}, settleMs = SETTLE_MS, watchDir = fs.watch }) {
  const watchers = new Map();
  /* Folders whose watch could not start, so that asking again on every write does not log it every time. */
  const failed = new Set();
  let timer = null;
  const fire = () => {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      try { tell(); } catch (e) { log(`revision watch: ${e.message}`); }
    }, settleMs);
    if (timer.unref) timer.unref();
  };
  const close = (dir) => {
    const w = watchers.get(dir);
    watchers.delete(dir);
    try { if (w) w.close(); } catch (_) { /* already closed */ }
  };
  const watch = (dirs) => {
    const want = new Set((dirs || []).filter(Boolean));
    for (const dir of [...watchers.keys()]) if (!want.has(dir)) close(dir);
    for (const dir of want) {
      if (watchers.has(dir)) continue;
      try {
        /* Some platforms give no file name; the change is then told anyway, which costs the panels one request each. */
        const w = watchDir(dir, (event, file) => { if (!file || String(file) === name) fire(); });
        if (w.on) w.on('error', (e) => { log(`revision watch on ${dir} stopped: ${e.message}`); close(dir); });
        watchers.set(dir, w);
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

module.exports = { create, SETTLE_MS };
