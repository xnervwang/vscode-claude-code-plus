// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * The Supervisor panel and its notices learn what other agents' conversations are doing from the attention files every
 * window with Agent Plus writes in the shared folder (its docs/protocol.md, "Notifications"; each item is checked as
 * readAll in its src/attention.js checks it). hooks/agent_states.py reads them the same way.
 *
 * A window lists its sources' running conversations there, leaving out stopped ones whose reply has been read unless it
 * shows them (`here`), so a conversation that no file lists is not waiting: it is stopped, or no window has it open. One
 * that is shown is kept although it is stopped, as Agent Plus's src/attention.js keeps it: its lastUserAt is what a
 * supervisor of another agent that sits idle in a window is judged by. A window writes only while
 * its notifications are on or something listens to onDidChangeAllConversations, which src/steward-core.js does.
 */
const fs = require('fs');
const path = require('path');
const { sharedHome } = require('./files');
const keys = require('./steward-keys');

const ATTENTION_DIR = 'attention';
const FORMAT = 1;
/* A file older than this was left by a window that has gone. */
const STALE_MS = 60000;
const MAX_ITEMS = 200;
const MAX_TOOL = 80;
const WINDOW = /^[0-9a-z]+-[0-9a-f]{8}\.json$/;
/* When two windows report one conversation differently, the state that comes first here is kept. */
const RANK = { waiting: 0, working: 1, background: 2, stopped: 3 };
const OF_STATE = { prompt: 'waiting', working: 'working', unread: 'stopped', idle: 'stopped' };
const KINDS = ['permission', 'question', 'plan', 'choice', 'planQuestion'];

/* { kind } or { kind: 'permission', tool }, or null. */
function reasonOf(raw) {
  if (!raw || typeof raw !== 'object' || !KINDS.includes(raw.kind)) return null;
  if (raw.kind !== 'permission') return { kind: raw.kind };
  const tool = typeof raw.tool === 'string' ? raw.tool.replace(/\s+/g, ' ').trim().slice(0, MAX_TOOL) : '';
  return tool ? { kind: 'permission', tool } : { kind: 'permission' };
}
const detail = (r) => (!r ? 0 : r.kind === 'permission' && !r.tool ? 1 : 2);

/* A time the protocol gives in epoch milliseconds or as a date string, or 0. */
const timeOf = (v) => { const t = typeof v === 'number' ? v : typeof v === 'string' ? Date.parse(v) : NaN; return Number.isFinite(t) && t > 0 ? t : 0; };
/** key -> { activity, unseen, waitingFor, lastActiveAt, lastUserAt, lastTurnByUser } for the conversations of sources
    other than Claude Code. lastUserAt is when the user last typed there, leaving out messages from other conversations
    and notices, as its source reports it; 0 when none does. lastTurnByUser is false when its source says the last turn
    did not start with the user's message: windows write it only then, and where two disagree the report with the later
    lastActiveAt is taken, false when they are as late (Agent Plus's docs/protocol.md, "Notifications"). */
function read({ dir = path.join(sharedHome(), ATTENTION_DIR), now = Date.now() } = {}) {
  const out = new Map();
  let names = [];
  try { names = fs.readdirSync(dir); } catch (_) { return out; }
  for (const n of names) {
    if (!WINDOW.test(n)) continue;
    let d;
    try { d = JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')); } catch (_) { continue; /* being replaced */ }
    if (!d || d.format !== FORMAT || !Array.isArray(d.items) || !(now - d.at < STALE_MS)) continue;
    for (const raw of d.items.slice(0, MAX_ITEMS)) {
      if (!raw || typeof raw.sourceId !== 'string' || raw.sourceId === keys.CLAUDE || typeof raw.sessionId !== 'string') continue;
      const key = keys.keyOf(raw.sourceId, raw.sessionId);
      if (!key) continue;
      const activity = RANK[raw.activity] !== undefined ? raw.activity : OF_STATE[raw.state] || '';
      const unseen = typeof raw.unseen === 'boolean' ? raw.unseen : raw.state === 'unread';
      if (!activity || (activity === 'stopped' && !unseen && raw.here !== true)) continue;
      const it = { activity, unseen, waitingFor: activity === 'waiting' ? reasonOf(raw.waitingFor) : null,
        lastActiveAt: Number.isFinite(raw.lastActiveAt) ? raw.lastActiveAt : 0, lastUserAt: timeOf(raw.lastUserAt), lastTurnByUser: raw.lastTurnByUser !== false };
      const had = out.get(key);
      if (!had) { out.set(key, it); continue; }
      const win = RANK[activity] < RANK[had.activity] ? it : had;
      const byUser = it.lastActiveAt > had.lastActiveAt ? it.lastTurnByUser : it.lastActiveAt < had.lastActiveAt ? had.lastTurnByUser
        : it.lastTurnByUser && had.lastTurnByUser;
      out.set(key, { activity: win.activity, unseen: had.unseen || unseen, lastActiveAt: Math.max(had.lastActiveAt, it.lastActiveAt),
        lastUserAt: Math.max(had.lastUserAt, it.lastUserAt), lastTurnByUser: byUser,
        waitingFor: win.activity === 'waiting' ? (detail(it.waitingFor) > detail(had.waitingFor) ? it.waitingFor : had.waitingFor) : null });
    }
  }
  return out;
}

module.exports = { read, reasonOf, ATTENTION_DIR, STALE_MS };
