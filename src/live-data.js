// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * The agent map's lists for each conversation, sent to the panel showing it: its scheduled prompts, the `claude --bg`
 * sessions and `claude -p` workers it started, and the commands it left running detached
 * (src/page/82-scheduled-tasks.js draws them).
 *
 * They go in a panel message rather than in the live stylesheet (src/webview.js), which is one file for every window and
 * every conversation on the machine: with these lists in it, it would be rewritten every few seconds while background
 * work runs anywhere, and every panel concerned would load it again. The settings it carries change only when someone
 * changes them.
 *
 * A panel is sent its own conversation's part, and only when that part differs from the one last sent to it. When a
 * page starts, and when it moves to another conversation, it asks for its part (ask below), which is sent whether or not
 * it has changed: a page that has just started holds nothing.
 */

/* What the page shows of a detached command, which keeps each message to what is drawn. */
function detachedRow(j) {
  return Object.assign({ session: j.session, pid: j.pid, startedAt: j.startedAt, command: j.command },
    typeof j.title === 'string' && j.title ? { title: j.title } : {},
    Array.isArray(j.workers) && j.workers.length ? { workers: j.workers } : {},
    typeof j.launcher === 'string' && j.launcher ? { launcher: j.launcher } : {});
}

const pick = (list, keep) => (Array.isArray(list) ? list.filter((e) => e && keep(e)) : []);

/**
 * The part of `lists` ({ tasks, background, workers, detached }, every conversation's) for conversation `sid`. A
 * detached command that a worker left running also belongs to the conversation that started the worker, which the
 * command names as `launcher` (jobRows in src/background.js).
 */
function sliceFor(lists, sid) {
  const l = lists || {};
  return {
    schedule: pick(l.tasks, (t) => t.session === sid),
    background: pick(l.background, (b) => b.session === sid),
    workers: pick(l.workers, (w) => w.session === sid),
    detached: pick(l.detached, (j) => j.session === sid || j.launcher === sid).map(detachedRow),
  };
}

/** The message for the panel of conversation `sid`. */
const message = (sid, slice) => Object.assign({ type: 'cce_live', sessionId: sid }, slice);

/**
 * `lists()` gives every conversation's lists, `shown()` the conversations this window has a panel for, and
 * `send(id, message)` posts to the panel of conversation id, returning true when there was one. push() sends each shown
 * conversation whose part changed and returns how many were sent; ask(id) sends one conversation's part whatever was sent
 * before. A conversation no longer shown is forgotten, so a panel opened for it later is sent its part again.
 */
function create({ lists, shown, send }) {
  const sent = new Map();
  const tell = (sid, slice, always) => {
    const text = JSON.stringify(slice);
    if (!always && sent.get(sid) === text) return false;
    if (send(sid, message(sid, slice)) === true) { sent.set(sid, text); return true; }
    sent.delete(sid);
    return false;
  };
  const push = () => {
    const ids = new Set((shown() || []).filter((id) => typeof id === 'string' && id));
    for (const id of [...sent.keys()]) if (!ids.has(id)) sent.delete(id);
    if (!ids.size) return 0;
    const all = lists();
    let n = 0;
    for (const id of ids) if (tell(id, sliceFor(all, id), false)) n++;
    return n;
  };
  const ask = (sid) => tell(sid, sliceFor(lists(), sid), true);
  return { push, ask };
}

module.exports = { create, sliceFor, message };
