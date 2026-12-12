// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Each conversation's own model (claudeCodePlus.rememberModelPerConversation).
 *
 * Claude Code saves a model picked in a panel as the model setting in ~/.claude/settings.json, which every Claude
 * process reads when it starts. A running process keeps the model it has, but every conversation that starts its
 * process after the pick takes the model picked in another. With claudeCodePlus.rememberModelPerConversation on,
 * Claude Code's host, patched by the "a model picked stays in its conversation" rule in src/host.js, applies a pick
 * only to the conversation it was made in and leaves the file alone. The page (src/page/96-model-memory.js) asks here
 * for the model kept for the conversation it shows and picks it again when the picker shows a different model. When
 * nothing is kept for a conversation, the model it is shown with is kept; each later pick in it replaces that model.
 *
 * One small file per conversation under this extension's global storage, { v: 1, model, at } with `at` the time it was
 * written, replaced whole through a temporary file. A file that is missing, is not JSON or holds no model that
 * validModel accepts counts as no model kept. The model is kept as Claude Code's picker names it, "default" included.
 * When there are more than MAX_FILES files after a new one is written, the ones with the oldest file modification times
 * are deleted. Deleting a conversation from the session list deletes its file too (forget).
 */
const fs = require('fs');
const path = require('path');
const { SESSION, writeAtomic } = require('./claude-files');

const DIR = 'models';
const MAX_FILES = 2000;
/* A model name, an alias or "default", with a context-window suffix such as [1m]; nothing a picker offers is longer. */
const MAX_LEN = 200;

const fileOf = (dir, id) => (typeof dir === 'string' && dir && SESSION.test(String(id || '')) ? path.join(dir, String(id).toLowerCase() + '.json') : '');
const validModel = (m) => typeof m === 'string' && m.length > 0 && m.length <= MAX_LEN && !/[\u0000-\u001f]/.test(m);

/* Which field of a file holds the value kept, and what counts as one. src/effort-memory.js keeps a conversation's effort
   level the same way, under a field and folder of its own. */
const MODEL = { field: 'model', valid: validModel };

function read(file, kind = MODEL) {
  if (!file) return null;
  let d;
  try { d = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { return null; }
  return d && typeof d === 'object' && kind.valid(d[kind.field]) ? d[kind.field] : null;
}

/* `spare`, the file just written, is never removed. */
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

/** Keeps `model` for the conversation. A model the file already holds is not written again, so a file's time says when
    its model last changed. */
function keep(dir, id, model, { maxFiles = MAX_FILES, now = Date.now(), kind = MODEL } = {}) {
  const file = fileOf(dir, id);
  if (!file || !kind.valid(model)) return false;
  const existed = fs.existsSync(file);
  if (existed && read(file, kind) === model) return false;
  fs.mkdirSync(dir, { recursive: true });
  writeAtomic(file, JSON.stringify({ v: 1, [kind.field]: model, at: now }));
  if (!existed) prune(dir, maxFiles, file);
  return true;
}

/*
 * `dir()` gives the folder of the files. `sendTo(sessionId, message)` posts to the panel showing that conversation;
 * with no such panel the answer is lost, and the page asks again. `on()` is false while the setting is off or the
 * extension is removed; an answer then says so, and the page leaves the model alone.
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
    /* Called once the conversation itself has been deleted. */
    forget(sessionId) {
      const file = fileOf(dir(), sessionId);
      if (!file) return;
      try { fs.unlinkSync(file); } catch (e) { if (!e || e.code !== 'ENOENT') say(e); }
    },
    fileOf: (sessionId) => fileOf(dir(), sessionId),
  };
}

module.exports = { create, read, keep, prune, fileOf, validModel, MODEL, DIR, MAX_FILES, MAX_LEN };
