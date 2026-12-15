// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * The agent map's Stop, whose button is in src/page/82-scheduled-tasks.js: ends a `claude --bg` session or a
 * `claude -p` (print mode) worker that the map lists for a conversation. A click sends the conversation's session id
 * and either a session's job id or a worker's own session id and pid. Before `claude stop` is run for a session or a
 * worker is signalled, the session or worker is looked up again in the lists the map is drawn from (`sessions()` and
 * `workers()` below): the page may be showing a list from before the work ended.
 *
 * A `claude --bg` session is ended with `claude stop <job>`, run with Claude Code's own binary from its extension
 * folder, as `claude agents` is (src/waiting.js). Claude Code's daemon starts a session again when its process is
 * killed, and the `claude` on PATH can be a launcher that takes `stop` for a prompt. Only the command's one-line answer,
 * `stopped <job>` or `removed <job>`, with a zero exit counts as done. A session is stopped only while it runs or waits
 * for permission.
 *
 * A `claude -p` worker is sent SIGTERM by its pid once its session record (~/.claude/sessions/<pid>.json), read again,
 * still gives the worker's session id and the start time of the process that now holds the pid: a worker that has ended
 * can leave its record behind, and its pid can go to another process. If the worker leads a process group, as one
 * started with setsid does, the whole group is signalled so that what it started ends with it; otherwise only the
 * worker is. The extension host process this code runs in, its ancestors and its own process group are never signalled.
 * Where a process's start time cannot be read (Windows), or its record gives none, nothing is signalled.
 */
const cp = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { claudeDir, SESSION } = require('./claude-files');
const { isWorker } = require('./background');
const procStart = require('./proc-start');

const JOB_ID = /^[0-9a-f]{8}$/;
const LIVE = new Set(['working', 'blocked']);
/* `claude stop` waits up to 10 seconds for the daemon to confirm, so the limit here is longer. */
const STOP_MS = 30000;
const PS_MS = 5000;
const ANSWER_MAX = 4096;
const MAX_DEPTH = 64;

/* A process's parent, process group and start time (in clock ticks since boot), fields 4, 5 and 22 of
   /proc/<pid>/stat, or null. */
function statOf(pid, proc = '/proc') {
  let s;
  try { s = fs.readFileSync(path.join(proc, String(pid), 'stat'), 'latin1'); } catch (_) { return null; }
  const close = s.lastIndexOf(')');
  if (close < 0) return null;
  const f = s.slice(close + 2).split(' ');
  if (f.length < 20 || !/^\d+$/.test(f[19])) return null;
  return { ppid: Number(f[1]), pgrp: Number(f[2]), start: f[19] };
}

/* Runs a program without a shell and with no input, resolving to { code, stdout, stderr }; code is null when it could
   not start or was stopped at the time limit. */
function runFile(file, args, { timeoutMs = STOP_MS, env } = {}) {
  return new Promise((resolve) => {
    let out = '', err = '', done = false, child;
    const finish = (code, why) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve({ code, stdout: out, stderr: err || why || '' });
    };
    const timer = setTimeout(() => {
      try { child.kill('SIGKILL'); } catch (_) { /* gone */ }
      finish(null, `no answer within ${timeoutMs / 1000} s`);
    }, timeoutMs);
    try {
      child = cp.spawn(file, args, { stdio: ['ignore', 'pipe', 'pipe'], cwd: os.homedir(), windowsHide: true, ...(env ? { env } : {}) });
    } catch (e) { finish(null, (e && e.message) || String(e)); return; }
    child.stdout.on('data', (b) => { if (out.length < ANSWER_MAX) out += b; });
    child.stderr.on('data', (b) => { if (err.length < ANSWER_MAX) err += b; });
    child.on('error', (e) => finish(null, (e && e.message) || String(e)));
    child.on('close', (code) => finish(code));
  });
}

function stopConfirmed(r, job) {
  if (!r || r.code !== 0) return false;
  const m = /^(?:stopped|removed) ([0-9a-f]{8})$/.exec(String(r.stdout || '').trim());
  return !!m && m[1] === job;
}

const oneLine = (r) => String((r && (r.stderr || r.stdout)) || '').trim().split('\n')[0].slice(0, 200);
const lower = (v) => (typeof v === 'string' ? v.toLowerCase() : '');

/* The session record Claude Code keeps for the process `pid`, or null. */
function readRecord(pid, dir = path.join(claudeDir(), 'sessions')) {
  try {
    const d = JSON.parse(fs.readFileSync(path.join(dir, `${pid}.json`), 'utf8'));
    return d && typeof d === 'object' ? d : null;
  } catch (_) { return null; }
}

/*
 * `sessions(thread)` lists the `claude --bg` sessions the map shows for the conversation `thread`, given as its
 * lower-case session id: { session, id, state } rows from collect() in src/background.js. `workers()` lists the
 * `claude -p` workers, { session, id, pid } rows from workersNow() in the same file. `bin()` is Claude Code's own
 * binary, or '' when none is found. In both lists `session` is the conversation's session id, and `id` the
 * job id or the worker's own session id. `refresh` is called once a stop is done, whatever its outcome, so the map is
 * drawn again.
 * The stop() that createMapStop returns resolves to one of these strings:
 *   stopped   `claude stop` confirmed the session stopped, or SIGTERM was sent to the worker
 *   gone      the session or worker is no longer listed, the session has already ended, or the worker's pid is now
 *             another process's
 *   refused   not tried: the request is malformed or the process cannot safely be signalled
 *   failed    `claude stop` did not confirm the session stopped, SIGTERM could not be sent, or Claude Code's
 *             binary was not found
 */
function createMapStop({ sessions = () => [], workers = () => [], bin = () => '', refresh = () => {}, log = () => {},
  record = (pid) => readRecord(pid), proc = '/proc', run = runFile, startOf = procStart.startOf,
  kill = (pid, signal) => process.kill(pid, signal), self = process.pid, platform = process.platform } = {}) {
  const hasProc = () => !!statOf(self, proc);
  /* statOf's three fields: from /proc where the extension host's own entry can be read; otherwise the parent and group
     from ps and the start time from startOf (src/proc-start.js), as a string compared exactly with the procStart field
     of the worker's session record. null when the process `pid` is not running. */
  const infoOf = async (pid) => {
    if (hasProc()) return statOf(pid, proc);
    if (platform === 'win32') return null;
    const r = await run('/bin/ps', ['-o', 'ppid=,pgid=', '-p', String(pid)],
      { timeoutMs: PS_MS, env: Object.assign({}, process.env, { LC_ALL: 'C' }) });
    const m = r && r.code === 0 ? /^\s*(\d+)\s+(\d+)\s*$/.exec(String(r.stdout || '')) : null;
    if (!m) return null;
    const start = startOf(pid);
    return start ? { ppid: Number(m[1]), pgrp: Number(m[2]), start: String(start) } : null;
  };
  /* This process and its ancestors, by pid. */
  const lineage = async () => {
    const out = new Set([self]);
    for (let p = ((await infoOf(self)) || {}).ppid, hops = 0; p > 1 && hops < MAX_DEPTH && !out.has(p); hops++) {
      out.add(p);
      p = ((await infoOf(p)) || {}).ppid;
    }
    return out;
  };

  async function stopSession(thread, job) {
    if (!JOB_ID.test(job)) { log(`agent map: "${job.slice(0, 20)}" is not a claude --bg job id; nothing stopped`); return 'refused'; }
    let list = [];
    try { list = sessions(thread) || []; } catch (err) { log(`agent map: reading the claude --bg sessions: ${(err && err.message) || err}`); }
    const e = list.find((x) => x && lower(x.session) === thread && x.id === job);
    if (!e) { log(`agent map: claude --bg session ${job} is no longer listed for this conversation; nothing stopped`); return 'gone'; }
    if (!LIVE.has(e.state)) { log(`agent map: claude --bg session ${job} has already ended (${e.state || 'no state'}); nothing stopped`); return 'gone'; }
    const file = bin();
    if (!file) { log(`agent map: Claude Code's command line was not found; claude --bg session ${job} is still running (claude stop ${job} stops it)`); return 'failed'; }
    const r = await run(file, ['stop', job]);
    if (stopConfirmed(r, job)) { log(`agent map: stopped claude --bg session ${job}`); return 'stopped'; }
    log(`agent map: claude stop ${job} did not say it stopped the session (exit ${r ? r.code : 'none'}): ${oneLine(r) || 'no output'}`);
    return 'failed';
  }

  async function stopWorker(thread, id, pid) {
    if (!(pid > 1) || !SESSION.test(id)) { log(`agent map: no claude -p worker to stop (pid ${pid})`); return 'refused'; }
    let list = [];
    try { list = workers() || []; } catch (err) { log(`agent map: reading the claude -p workers: ${(err && err.message) || err}`); }
    if (!list.some((w) => w && lower(w.session) === thread && lower(w.id) === id && w.pid === pid)) {
      log(`agent map: claude -p worker ${id.slice(0, 8)} (pid ${pid}) is no longer listed for this conversation; nothing stopped`);
      return 'gone';
    }
    const rec = record(pid);
    if (!rec || lower(rec.sessionId) !== id || !isWorker(rec)) {
      log(`agent map: pid ${pid} no longer has the session record of claude -p worker ${id.slice(0, 8)}; nothing stopped`);
      return 'gone';
    }
    if (typeof rec.procStart !== 'string' || !rec.procStart || platform === 'win32') {
      log(`agent map: the process of claude -p worker ${id.slice(0, 8)} (pid ${pid}) cannot be told from a later one with its pid here; nothing stopped`);
      return 'refused';
    }
    const st = await infoOf(pid);
    if (!st || st.start !== rec.procStart) {
      log(`agent map: pid ${pid} is no longer the process of claude -p worker ${id.slice(0, 8)}; nothing stopped`);
      return 'gone';
    }
    if ((await lineage()).has(pid)) { log(`agent map: pid ${pid} is this window's own process or one of its parents; nothing stopped`); return 'refused'; }
    const own = await infoOf(self);
    if (st.pgrp === pid && !(own && own.pgrp === pid)) {
      try {
        kill(-pid, 'SIGTERM');
        log(`agent map: sent SIGTERM to process group ${pid}, of claude -p worker ${id.slice(0, 8)}`);
        return 'stopped';
      } catch (err) { log(`agent map: process group ${pid}: ${(err && err.code) || err}; signalling the process alone`); }
    }
    try {
      kill(pid, 'SIGTERM');
      log(`agent map: sent SIGTERM to pid ${pid}, claude -p worker ${id.slice(0, 8)}`);
      return 'stopped';
    } catch (err) {
      log(`agent map: could not stop pid ${pid}: ${(err && err.code) || err}`);
      return 'failed';
    }
  }

  async function stopOne(thread, ask) {
    const t = lower(thread);
    if (!SESSION.test(t)) { log('agent map: a stop came with no conversation; nothing stopped'); return 'refused'; }
    const kind = ask && typeof ask.kind === 'string' ? ask.kind : '';
    const id = ask && typeof ask.id === 'string' ? ask.id : '';
    if (kind === 'background') return stopSession(t, id);
    if (kind === 'worker') return stopWorker(t, lower(id), ask && Number.isSafeInteger(ask.pid) ? ask.pid : 0);
    log(`agent map: "${kind.slice(0, 20)}" is not something the map stops; nothing stopped`);
    return 'refused';
  }

  return {
    async stop(thread, ask) {
      try { return await stopOne(thread, ask); } catch (err) {
        log(`agent map: stop: ${(err && err.message) || err}`);
        return 'failed';
      } finally {
        try { refresh(); } catch (_) { /* drawn on the next refresh */ }
      }
    },
  };
}

module.exports = { createMapStop, statOf, stopConfirmed, runFile, readRecord, LIVE };
