// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * The scheduled prompts that wake a session up on an interval.
 *
 * Claude Code keeps them in <project>/.claude/scheduled_tasks.json - one file per project directory, each task
 * carrying the id of the session that created it. The panel is never told they exist, so the extension host reads the
 * files and the injected script matches them against its own session id.
 *
 * Only the host can do this: the panel runs in a webview with no file system of its own. The data reaches the page
 * through the live stylesheet, which is the one channel that already runs between the two.
 *
 * The reading is deliberately forgiving. A task file is written by another process and may be half-written, absent, or
 * shaped differently by a later Claude Code build; every one of those cases yields no tasks rather than an error,
 * because a missing panel section is a far better outcome than a broken one.
 */
const fs = require('fs');
const path = require('path');
const { alive, sameStart } = require('./background');

/** More than any real session has. The cap exists so a stylesheet cannot grow without bound. */
const MAX_TASKS = 20;
/** The prompt is the most useful field and also the largest; this keeps a long one readable without carrying a novel. */
const MAX_PROMPT = 4000;

/** Where a project directory keeps its task file, plus the case where the directory is itself named `.claude`. */
function candidates(dir) {
  return [path.join(dir, '.claude', 'scheduled_tasks.json'), path.join(dir, 'scheduled_tasks.json')];
}

function readFile(file) {
  let parsed;
  try { parsed = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { return []; }
  const tasks = parsed && Array.isArray(parsed.tasks) ? parsed.tasks : [];
  return tasks.filter((t) => t && typeof t === 'object');
}

const num = (v) => (typeof v === 'number' && isFinite(v) ? v : null);
const str = (v) => (typeof v === 'string' ? v : '');

/* The scheduler lock beside a task file: the session process that delivers the project's prompts whose own process
   has ended. */
function readLock(file) {
  try {
    const d = JSON.parse(fs.readFileSync(path.join(path.dirname(file), 'scheduled_tasks.lock'), 'utf8'));
    return d && Number.isInteger(d.pid) ? d : null;
  } catch (_) { return null; }
}

/* Whether `pid` is still the process a record names: Claude Code writes the start time from /proc as procStart, so a
   pid given to a new process does not count. */
const runs = (pid, start, sys) => Number.isInteger(pid) && pid > 0 && sys.isAlive(pid)
  && sys.sameStart({ pid, procStart: start }, sys.proc);

/* Whether two project directories are the same one; Windows paths differ in case only. */
const sameDir = (a, b) => {
  const norm = (d) => { const r = path.resolve(d); return process.platform === 'win32' ? r.toLowerCase() : r; };
  return norm(a) === norm(b);
};

/*
 * Whether a prompt will still be delivered when it comes due, as Claude Code decides who delivers it: the conversation
 * that created it while it runs, in the process the record names or in another one it was resumed in, and otherwise the
 * session holding the scheduler lock of the project the prompt was set in. One past its lifetime still counts: Claude Code delivers a recurring prompt once more when it next comes
 * due and deletes it after that run. So does one whose conversation is busy when it comes due, which is delivered late.
 */
function armedOf(t, lock, project, sys) {
  if (runs(t.createdByPid, t.createdByProcStart, sys) || sys.sessions.has(str(t.createdBySessionId))) return { armed: true, why: '' };
  const here = typeof t.createdInProject !== 'string' || !t.createdInProject || sameDir(t.createdInProject, project);
  if (here && lock && runs(lock.pid, lock.procStart, sys)) return { armed: true, why: '' };
  return { armed: false, why: 'ended' };
}

/**
 * Every task found under the given directories, trimmed to the fields the panel shows.
 *
 * The directories are read in sorted order, which is what keeps the answer from depending on who asked for it. They
 * arrive most recently opened first - useful for deciding which to drop at the cap, and different in every window - and
 * both the order of this list and, through the cap below, its membership followed that. Two windows then disagreed about
 * a file they both write, so each put its own version back every thirty seconds and every panel reloaded its stylesheet
 * that often.
 *
 * Sorting the input rather than the output, on purpose: collecting everything and ordering it afterwards would turn the
 * early stop at the cap into reading every directory on every pass, which is real file work on a path that runs on a
 * timer.
 */
function readTasks(dirs, { isAlive = alive, proc = '/proc', sessions = new Set() } = {}) {
  const out = [];
  const seen = new Set();
  const sys = { isAlive, sameStart, proc, sessions };
  for (const dir of (dirs || []).slice().sort()) {
    if (!dir) continue;
    for (const file of candidates(dir)) {
      const tasks = readFile(file);
      const lock = tasks.length ? readLock(file) : null, project = path.dirname(path.dirname(file));
      for (const t of tasks) {
        const key = str(t.id) + '\u0000' + str(t.createdBySessionId);
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({
          ...armedOf(t, lock, project, sys),
          id: str(t.id),
          cron: str(t.cron),
          recurring: t.recurring !== false,
          createdAt: num(t.createdAt),
          lastFiredAt: num(t.lastFiredAt),
          session: str(t.createdBySessionId),
          project: str(t.createdInProject),
          prompt: str(t.prompt).slice(0, MAX_PROMPT),
        });
        if (out.length >= MAX_TASKS) return out;
      }
    }
  }
  return out;
}

/* A cap on the directories read on each refresh, for a machine running many sessions. */
const MAX_DIRS = 30;

/*
 * Which project directories to look for scheduled prompts in: the working directory of each running Claude Code
 * session, from its record in ~/.claude/sessions. Claude Code keeps a session's task file under the directory the
 * session was started in, open in a window or not.
 *
 * Every window writes the same stylesheet, so every window must compute the same list. The session records are the
 * same files for all of them, and the list is sorted. A window's open folders would not do: two windows with different
 * folders open would overwrite each other's stylesheet in turn.
 */
const isDirectory = (d) => { try { return fs.statSync(d).isDirectory(); } catch (_) { return false; } };
function taskDirs(records, { isDir = isDirectory, max = MAX_DIRS } = {}) {
  const seen = new Set();
  for (const r of records || []) {
    const cwd = r && typeof r.cwd === 'string' ? r.cwd : '';
    if (cwd && path.isAbsolute(cwd)) seen.add(cwd);
  }
  return [...seen].sort().filter((d) => isDir(d)).slice(0, max);
}

module.exports = { readTasks, taskDirs, MAX_TASKS, MAX_PROMPT, MAX_DIRS };
