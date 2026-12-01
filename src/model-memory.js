// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * The model each conversation runs on, kept per conversation (claudeCodePlus.rememberModelPerConversation).
 *
 * Claude Code saves a model picked in a panel as the model setting in ~/.claude/settings.json, which every Claude
 * process reads when it starts. A running process keeps the model it has, but every conversation that starts its
 * process after the pick (a new one, one reopened, every one after a reload) takes the model picked in another. With the
 * setting on, the patched host applies a pick to its own conversation only and leaves the file alone (the "a model
 * picked stays in its conversation" rule in src/host.js). The page (src/page/96-model-memory.js) asks here for the
 * model kept for the conversation it shows and puts it back when the panel shows another; a conversation with nothing
 * kept has the model it was shown with kept for it, and a pick made in it is kept as it is made.
 *
 * One small file per conversation under this extension's global storage, { v: 1, model, at }, replaced whole through a
 * temporary file. A file that is missing or of another shape reads as nothing kept. The model is kept as Claude Code's
 * picker names it, "default" included. When a new file makes more than MAX_FILES files, the ones changed longest ago
 * are deleted. Deleting a conversation from the session list deletes its file too (forget).
 */
const fs = require('fs');
const path = require('path');
const { SESSION, writeAtomic } = require('./claude-files');

const DIR = 'models';
const MAX_FILES = 2000;
/* A model name, an alias or "default", with a [1m] or similar suffix; nothing a picker offers is longer. */
const MAX_LEN = 200;

const fileOf = (dir, id) => (typeof dir === 'string' && dir && SESSION.test(String(id || '')) ? path.join(dir, String(id).toLowerCase() + '.json') : '');
const validModel = (m) => typeof m === 'string' && m.length > 0 && m.length <= MAX_LEN && !/[\u0000-\u001f]/.test(m);

/** The model kept in a file, or null. */
function read(file) {
  if (!file) return null;
  let d;
  try { d = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { return null; }
  return d && typeof d === 'object' && validModel(d.model) ? d.model : null;
}

/* Removes the files changed longest ago until at most `max` are left, never `spare`. */
function prune(dir, max, spare) {
  let names;
  try { names = fs.readdirSync(dir).filter((n) => n.endsWith('.json') && SESSION.test(n.slice(0, -5))); } catch (_) { return; }
  if (names.length <= max) return;
  const aged = [];
  for (const n of names) {
    const p = path.join(dir, n);
    if (p === spare) continue;
    try { aged.push([fs.statSync(p).mtimeMs, p]); } catch (_) { /* gone already */ }
  }
  aged.sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < aged.length && names.length - i > max; i++) {
    try { fs.unlinkSync(aged[i][1]); } catch (_) { /* gone already, or tried again next time */ }
  }
}

/** Keeps `model` for the conversation. Returns whether the file was written; the same model is not written again. */
function keep(dir, id, model, { maxFiles = MAX_FILES, now = Date.now() } = {}) {
  const file = fileOf(dir, id);
  if (!file || !validModel(model)) return false;
  const existed = fs.existsSync(file);
  if (existed && read(file) === model) return false;
  fs.mkdirSync(dir, { recursive: true });
  writeAtomic(file, JSON.stringify({ v: 1, model, at: now }));
  if (!existed) prune(dir, maxFiles, file);
  return true;
}

/*
 * The extension's side of it. `dir()` is the folder the files go in; `sendTo(sessionId, message)` posts to the panel
 * showing that conversation and says whether one was found. `on()` is false while the setting is off or the extension
 * is removed; the page is then told so and neither puts a model back nor keeps one.
 */
function create({ dir, sendTo, on = () => true, log = () => {} }) {
  const say = (e) => log(`models kept per conversation: ${(e && e.message) || e}`);
  return {
    ask(sessionId) {
      const file = fileOf(dir(), sessionId);
      if (!file) return;
      const message = { type: 'cce_model', sessionId, on: on() === true, model: on() === true ? read(file) : null };
      try { sendTo(sessionId, message); } catch (e) { say(e); }
    },
    keep(sessionId, model) {
      if (on() !== true) return;
      try { keep(dir(), sessionId, model); } catch (e) { say(e); }
    },
    /* Deletes a conversation's file, once the conversation itself has been deleted. */
    forget(sessionId) {
      const file = fileOf(dir(), sessionId);
      if (!file) return;
      try { fs.unlinkSync(file); } catch (e) { if (!e || e.code !== 'ENOENT') say(e); }
    },
    fileOf: (sessionId) => fileOf(dir(), sessionId),
  };
}

module.exports = { create, read, keep, prune, fileOf, validModel, DIR, MAX_FILES, MAX_LEN };
