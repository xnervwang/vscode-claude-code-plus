// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Deleting an archived conversation from disk, asked for from the session list's Archived sessions menu.
 *
 * Claude Code keeps a conversation in several places named after its session ID, and has no way of its own to delete
 * one. This finds every one of them that exists, so the confirmation can say what goes and how much, and then removes
 * exactly those paths:
 *
 *   projects/<project>/<id>.jsonl    the transcript, in every project folder that has one
 *   projects/<project>/<id>/         sub-agent transcripts, saved tool outputs and workflow state
 *   file-history/<id>/               the file checkpoints behind rewind
 *   session-env/<id>/                the environment the conversation's shell started with
 *   debug/<id>.txt                   its debug log
 *   todos/<id>-*.json                its todo lists, from Claude Code versions that kept them
 *
 * and this extension's own files for it: the work plan, its side files and lock directory, and its efforts stylesheet,
 * as well as its scratch session folder, scratch/<project>/<id>/.
 * A background session started with `claude --bg` is a conversation of its own and is not touched; the confirmation
 * lists the ones it started, which Claude Code removes after its own retention period.
 *
 * Paths are built only from IDs that match the session-id format, so nothing outside these locations can be targeted,
 * and a session folder that is a symlink is unlinked, not followed. Open and running conversations are refused: the
 * caller passes those open in this window, Claude Code's session registry (sessions/*.json) lists those running anywhere
 * on the machine, and the entries every window of this extension keeps (shownElsewhere) list those another window
 * shows, including a tab restored after a reload whose page has not loaded, which no process runs yet.
 */
const fs = require('fs');
const path = require('path');
const { claudeDir, projectFolders, SESSION } = require('./claude-files');
const { SIDE_SUFFIXES, CLOSED_DIR } = require('./workplan');
const windowEntries = require('./window-entries');
const background = require('./background');

function list(dir) {
  try { return fs.readdirSync(dir); } catch (_) { return []; }
}

/** Files and bytes under a path, without following links. */
function measure(p) {
  let st;
  try { st = fs.lstatSync(p); } catch (_) { return null; }
  if (!st.isDirectory()) return { files: 1, bytes: st.size };
  let files = 0, bytes = 0;
  for (const name of list(p)) {
    const m = measure(path.join(p, name));
    if (m) { files += m.files; bytes += m.bytes; }
  }
  return { files, bytes };
}

const idsOf = (ids) => [...new Set((Array.isArray(ids) ? ids : []).filter((id) => typeof id === 'string' && SESSION.test(id)))];
const adder = (out) => (id, p, kind) => { const m = measure(p); if (m) out.get(id).push({ path: p, kind, files: m.files, bytes: m.bytes }); };

/*
 * The paths a delete would remove, per ID, with their kind and size. One walk of the project folders covers all the
 * IDs. `extra(id)` lists this extension's other files for a conversation, and `scratch(id)` its scratch session folders.
 */
function findAll(ids, { root = claudeDir(), planDir, extra = () => [], scratch = () => [] } = {}) {
  const want = idsOf(ids);
  const out = claudePaths(want, root);
  const add = adder(out);
  for (const id of want) ownPaths(id, add, { planDir, extra, scratch });
  return out;
}

/* For each id in `want`, its paths under Claude Code's folder `root`, as findAll() lists them. */
function claudePaths(want, root) {
  const out = new Map(want.map((id) => [id, []]));
  if (!want.length) return out;
  const add = adder(out);
  for (const project of projectFolders(path.join(root, 'projects')) || []) {
    const names = new Set(list(project));
    for (const id of want) {
      if (names.has(id + '.jsonl')) add(id, path.join(project, id + '.jsonl'), 'transcript');
      if (!names.has(id)) continue;
      const dir = path.join(project, id);
      let st;
      try { st = fs.lstatSync(dir); } catch (_) { continue; }
      /* Not a directory (most likely a symlink): delete the entry itself. Listing its target would delete whatever is
         there, which could be anywhere. */
      if (!st.isDirectory()) { add(id, dir, 'session data'); continue; }
      for (const name of list(dir)) {
        const kind = name === 'subagents' ? 'sub-agent' : name === 'tool-results' ? 'tool output' : 'session data';
        add(id, path.join(dir, name), kind);
      }
      out.get(id).push({ path: dir, kind: 'folder', files: 0, bytes: 0 });
    }
  }
  const todos = list(path.join(root, 'todos'));
  for (const id of want) {
    add(id, path.join(root, 'file-history', id), 'file checkpoint');
    add(id, path.join(root, 'session-env', id), 'session data');
    add(id, path.join(root, 'debug', id + '.txt'), 'debug log');
    for (const name of todos) if (name.startsWith(id + '-') && name.endsWith('.json')) add(id, path.join(root, 'todos', name), 'session data');
  }
  return out;
}

/* This extension's files for conversation `id`, as findAll() lists them after Claude Code's. */
function ownPaths(id, add, { planDir, extra = () => [], scratch = () => [] }) {
  if (planDir) {
    for (const suffix of SIDE_SUFFIXES) add(id, path.join(planDir, id + suffix), suffix === '.json' ? 'work plan' : 'work plan data');
    add(id, path.join(planDir, CLOSED_DIR, id + '.json'), 'work plan');
    add(id, path.join(planDir, id + '.json.lock'), 'work plan data');
  }
  for (const p of extra(id) || []) add(id, p, 'extension data');
  for (const p of scratch(id) || []) add(id, p, 'scratch folder');
}

/* The job records of the background sessions conversation `id` started, in the shape startedBackground() returns,
   except that `bytes` counts the job record alone. */
function jobsOf(id, planDir, root) {
  if (!planDir || typeof id !== 'string' || !SESSION.test(id)) return [];
  const out = [];
  for (const short of background.readLink(path.join(planDir, id + background.SUFFIX)).ids) {
    const dir = path.join(root, 'jobs', short);
    let d = null;
    try { d = JSON.parse(fs.readFileSync(path.join(dir, 'state.json'), 'utf8')); } catch (_) { d = null; }
    if (!d || typeof d !== 'object') continue;
    const sessionId = typeof d.sessionId === 'string' && SESSION.test(d.sessionId) ? d.sessionId : '';
    const job = measure(dir);
    out.push({ id: short, name: typeof d.name === 'string' ? d.name.slice(0, 80) : '', sessionId, bytes: job ? job.bytes : 0 });
  }
  return out;
}
/* `job` from jobsOf(), with `bytes` raised by the size of its session's files in `paths` (from claudePaths). */
const withPaths = (job, paths) => Object.assign({}, job, { bytes: job.bytes + (paths.get(job.sessionId) || []).reduce((n, f) => n + f.bytes, 0) });

/*
 * The sessions conversation `id` started with `claude --bg`, as recorded beside its plan in `planDir`
 * (src/background.js), each { id, name, sessionId, bytes }, with `id` the job's short id and `bytes` the space its job
 * record, transcripts and session data take on disk. A session whose job record is gone is left out.
 */
function startedBackground(id, { planDir, root = claudeDir() } = {}) {
  const jobs = jobsOf(id, planDir, root);
  const paths = claudePaths(idsOf(jobs.map((j) => j.sessionId)), root);
  return jobs.map((j) => withPaths(j, paths));
}

/*
 * For each of `ids`, { sessionId, found, started }: what findAll() and startedBackground() give for it, from a single
 * walk of the project folders for all of them and their background sessions. Calling the two for each id would walk
 * the folders once per conversation and again for each background session.
 */
function describeAll(ids, { root = claudeDir(), planDir, extra = () => [], scratch = () => [] } = {}) {
  const want = idsOf(ids);
  const jobs = new Map(want.map((id) => [id, jobsOf(id, planDir, root)]));
  const paths = claudePaths(idsOf([...want, ...[...jobs.values()].flat().map((j) => j.sessionId)]), root);
  return want.map((id) => {
    const found = new Map([[id, paths.get(id).slice()]]);
    ownPaths(id, adder(found), { planDir, extra, scratch });
    return { sessionId: id, found: found.get(id), started: jobs.get(id).map((j) => withPaths(j, paths)) };
  });
}

/** findAll() for a single conversation. */
function find(id, opts = {}) {
  const extra = Array.isArray(opts.extra) ? opts.extra : [];
  return findAll([id], Object.assign({}, opts, { extra: () => extra })).get(id) || [];
}

/** Session ids in Claude Code's session registry (sessions/<pid>.json) whose process is alive now. A record whose pid
    now belongs to another process does not count (background.liveRecords). `alive` and `proc` are for tests. */
function runningSessions(root = claudeDir(), alive = undefined, proc = undefined) {
  const out = new Set();
  for (const d of background.liveRecords(path.join(root, 'sessions'), alive, proc)) {
    if (typeof d.sessionId === 'string') out.add(d.sessionId);
  }
  return out;
}

/* A window whose entry is older than this counts as gone. */
const WINDOW_STALE_MS = windowEntries.STALE_MS;

/*
 * Session id -> the names of the other windows that show that conversation. Each window's Supervisor view writes an
 * entry in `planDir`/windows (src/steward-view.js). `dropAfter` is passed on to window-entries, which then removes the
 * entries of windows killed long ago.
 */
const shownElsewhere = (planDir, { self, now, alive, dropAfter } = {}) => windowEntries.shownElsewhere(planDir, { self, now, alive, id: SESSION, dropAfter });

const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;
function size(bytes) {
  if (bytes < 1024) return bytes + ' B';
  const units = ['KB', 'MB', 'GB'];
  let v = bytes / 1024, u = 0;
  while (v >= 1024 && u < units.length - 1) { v /= 1024; u++; }
  return (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10) + ' ' + units[u];
}

/** One line for the confirmation: what a conversation's paths hold, and the background sessions it started
    (startedBackground). */
function describe(found, started = []) {
  const count = (kind) => found.filter((f) => f.kind === kind).reduce((n, f) => n + f.files, 0);
  const parts = [];
  const transcripts = found.filter((f) => f.kind === 'transcript').length;
  if (transcripts) parts.push(plural(transcripts, 'transcript'));
  const sub = found.filter((f) => f.kind === 'sub-agent').reduce((n, f) => n + list(f.path).filter((x) => x.endsWith('.jsonl')).length, 0);
  if (sub) parts.push(plural(sub, 'sub-agent conversation'));
  if (count('tool output')) parts.push(plural(count('tool output'), 'saved tool output'));
  if (count('file checkpoint')) parts.push(plural(count('file checkpoint'), 'file checkpoint'));
  if (found.some((f) => f.kind === 'work plan')) parts.push('the work plan');
  if (found.some((f) => f.kind === 'debug log')) parts.push('the debug log');
  if (found.some((f) => f.kind === 'scratch folder')) parts.push(`its scratch folder (${plural(count('scratch folder'), 'file')})`);
  const bytes = found.reduce((n, f) => n + f.bytes, 0);
  const line = (parts.length ? parts.join(', ') : 'session data') + ' (' + size(bytes) + ')';
  if (!started.length) return line;
  const named = started.map((b) => `${b.name ? `"${b.name}"` : b.id} (${size(b.bytes)})`).join(', ');
  return `${line}. Not deleted: the ${started.length === 1 ? 'background session' : `${started.length} background sessions`} it started, `
    + `${named}, which Claude Code removes after its own retention period`;
}

/** Removes the paths `find` returned; the folders last, once emptied. Returns the paths that could not be removed. */
function remove(found) {
  const failed = [];
  const order = [...found.filter((f) => f.kind !== 'folder'), ...found.filter((f) => f.kind === 'folder')];
  for (const f of order) {
    try { fs.rmSync(f.path, { recursive: true, force: true }); }
    catch (e) { failed.push(f.path + ': ' + (e && e.message)); }
  }
  return failed;
}

module.exports = { find, findAll, startedBackground, describeAll, runningSessions, shownElsewhere, describe, remove, size, SESSION, WINDOW_STALE_MS };
