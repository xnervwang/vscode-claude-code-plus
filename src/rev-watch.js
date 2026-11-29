// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Tells this window's panels when the files beside Claude Code's panel change (src/webview.js), so that a panel reloads
 * the stylesheet or its efforts as soon as any window rewrites them. Without it each panel had to ask for the revision
 * image every few seconds, and those requests were most of what an idle panel cost the renderer that holds the panels.
 * The panels still ask now and again on their own, and when they get the focus, so a change this misses shows up all
 * the same.
 *
 * Only the panels a change is for are told. The live stylesheet carries the settings, which every panel needs, and the
 * background work of every conversation on the machine, which only the panels of those conversations show: on a busy
 * machine that part changes every few seconds. So a rewrite whose settings are unchanged is told to the panels of the
 * conversations whose work changed, and a conversation's efforts file to that conversation's panels.
 *
 * The folder is watched rather than the files: they are replaced by a rename, and a watch on a file itself would stay on
 * the old one. Several changes close together are told once.
 */
const fs = require('fs');
const path = require('path');

const SETTLE_MS = 150;
/* The stylesheet's properties that list a conversation's work, each entry naming its conversation in `session` and, for
   work a worker left behind, the conversation that started the worker in `launcher` (src/webview.js). */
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

/* Which panels a new stylesheet is for: 'all', or the conversations whose entries changed. */
function changedFor(was, now) {
  if (!was || !was.by || !now.by || was.rest !== now.rest) return 'all';
  const out = [];
  for (const k of new Set([...was.by.keys(), ...now.by.keys()])) if (was.by.get(k) !== now.by.get(k)) out.push(k);
  return out;
}

/**
 * `name`: the revision image's file name, and `css` the live stylesheet's. tellAll() is called when the settings may have
 * changed, tellSession(id) when only conversation id's work or efforts did. watch(dirs) keeps a watch on each of `dirs`
 * and drops those no longer given; a folder that cannot be watched is logged once and left to the panels' own asking.
 */
function create({ name, css, tellAll, tellSession, log = () => {}, settleMs = SETTLE_MS, watchDir = fs.watch,
  read = (f) => fs.readFileSync(f, 'utf8') }) {
  const watchers = new Map(), seen = new Map();
  /* Folders whose watch could not start, so that asking again on every write does not log it every time. */
  const failed = new Set();
  let timer = null, all = false;
  const sessions = new Set();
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
  const stylesheet = (dir) => {
    let text = null;
    try { text = read(path.join(dir, css)); } catch (_) { /* gone for now: everyone asks, and finds out */ }
    const now = text === null ? null : summary(text);
    const was = seen.get(dir);
    seen.set(dir, now);
    const to = now ? changedFor(was, now) : 'all';
    if (to === 'all') all = true; else for (const id of to) sessions.add(id);
    soon();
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
        try { seen.set(dir, summary(read(path.join(dir, css)))); } catch (_) { seen.set(dir, null); }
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

module.exports = { create, summary, changedFor, SETTLE_MS, ACTIVITY };
