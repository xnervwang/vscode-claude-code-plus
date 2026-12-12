// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Each conversation's own effort level (claudeCodePlus.rememberEffortPerConversation).
 *
 * Claude Code saves an effort level picked in a panel as the default for the conversation's model in
 * ~/.claude/settings.json (modelSettings.<model>.effortLevel). Every Claude process reads that default, the running
 * ones included, so a pick in one conversation changes the effort of the others from their next request on, and a
 * conversation reopened later starts with whatever was picked last anywhere. Claude Code does not save Max there, so
 * a conversation set to Max comes back at a lower level. With claudeCodePlus.rememberEffortPerConversation on, the
 * "an effort picked stays in its conversation" edit in src/host.js makes Claude Code's host apply a pick only to the
 * Claude process of the conversation it was made in, and leave the file alone. When the panel shows a conversation,
 * the page (src/page/96-effort-memory.js) asks here for its stored level and sets it if the panel shows a different
 * one. If nothing is stored for a conversation yet, the page stores the level it shows, and again each time that level
 * changes.
 *
 * CLAUDE_CODE_EFFORT_LEVEL, when it is set, fixes the effort of every Claude process, and Claude Code refuses any other
 * level. The answer then says so (`locked`), and the page leaves the level alone.
 *
 * Each file has the format of src/model-memory.js's files, with the level under `effort` in place of the model.
 */
const fs = require('fs');
const mm = require('./model-memory');

const DIR = 'effort-levels';
const ENV = 'CLAUDE_CODE_EFFORT_LEVEL';
/* A level as Claude Code's effort menu names it: "low", "medium", "high", "xhigh", "max". "auto" is not a level the
   panel can set. */
const validEffort = (e) => typeof e === 'string' && /^[a-z]{1,20}$/.test(e) && e !== 'auto';
const EFFORT = { field: 'effort', valid: validEffort };

const read = (file) => mm.read(file, EFFORT);
const keep = (dir, id, effort, opts = {}) => mm.keep(dir, id, effort, Object.assign({}, opts, { kind: EFFORT }));

const set = (v) => typeof v === 'string' && v.trim() !== '';

/*
 * The value of CLAUDE_CODE_EFFORT_LEVEL in the Claude processes this window starts, or '' when it is unset. Claude
 * Code starts its processes with this extension host's environment and claudeCode.environmentVariables
 * ([{ name, value }], `extra`), and a process takes the `env` of Claude Code's settings file on top. `settingsFile`
 * names that file. A project's settings files are read only by the conversation's own process; the page checks
 * those, in the settings the panel has.
 */
function envLock({ env = process.env, extra = () => [], settingsFile = '' } = {}) {
  let list = [];
  try { list = extra() || []; } catch (_) { list = []; }
  let value = set(env[ENV]) ? env[ENV] : '';
  for (const v of Array.isArray(list) ? list : []) if (v && v.name === ENV) value = set(v.value) ? v.value : value;
  if (settingsFile) {
    try {
      const d = JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
      if (d && d.env && typeof d.env === 'object' && set(d.env[ENV])) value = d.env[ENV];
    } catch (_) { /* no settings file, or one being written */ }
  }
  return value.trim();
}

/*
 * `dir()` returns the folder the files are in. `sendTo(sessionId, message)` posts to the panel showing that conversation;
 * with no such panel the answer is lost, and the page asks again. `on()` is false while the setting is off, the
 * extension is removed or the host edit is missing; the answer then has `on: false`, and the page leaves the level
 * alone. `locked()` returns the value of CLAUDE_CODE_EFFORT_LEVEL, or ''.
 */
function create({ dir, sendTo, on = () => true, locked = () => '', log = () => {} }) {
  const say = (e) => log(`effort levels kept per conversation: ${(e && e.message) || e}`);
  const lockOf = () => { try { return locked() || ''; } catch (e) { say(e); return ''; } };
  return {
    ask(sessionId) {
      const file = mm.fileOf(dir(), sessionId);
      if (!file) return;
      const here = on() === true;
      const message = { type: 'cce_effort', sessionId, on: here, locked: here && lockOf() !== '', effort: here ? read(file) : null };
      try { sendTo(sessionId, message); } catch (e) { say(e); }
    },
    keep(sessionId, effort) {
      if (on() !== true || lockOf() !== '') return;
      try { keep(dir(), sessionId, effort); } catch (e) { say(e); }
    },
    /* Called once the conversation itself has been deleted. */
    forget(sessionId) {
      const file = mm.fileOf(dir(), sessionId);
      if (!file) return;
      try { fs.unlinkSync(file); } catch (e) { if (!e || e.code !== 'ENOENT') say(e); }
    },
    fileOf: (sessionId) => mm.fileOf(dir(), sessionId),
  };
}

module.exports = { create, read, keep, envLock, validEffort, EFFORT, DIR, ENV };
