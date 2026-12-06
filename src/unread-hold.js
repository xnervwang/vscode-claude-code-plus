// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * The host keeps unread conversations in memory. setSessionUnread calls refreshUnreadFromStore to pick up other
 * windows' marks from global state, then changes one mark and writes the whole set. update() changes the local copy
 * immediately and sends the write to VS Code's main process later. Each change there sends the whole record back and
 * replaces the local copy. The record sent back for an earlier write to another key can restore the old set until the
 * record for the mark's write comes back. If that write leaves after the old set arrives, the mark never reaches the
 * main process. Clearing another mark from the old set can erase the first mark: an unseen reply loses the envelope in
 * both the tab title and this extension's Supervisor panel. Keep the host's set while writes are pending and for 1.5
 * seconds (SETTLE_MS) after the last settles. Check each mark changed during the hold against global state. If they
 * differ, use setSessionUnread to reapply the host's value (set or cleared) without checking that write again. The
 * first refresh after the hold picks up other windows' changes, including when setSessionUnread retries a mark.
 */

const SETTLE_MS = 1500;

/*
 * held(host)                   true while the host keeps its own set: a write of its marks is on its way or settled
 *                              less than SETTLE_MS ago
 * written(host, id, done, how) the host wrote its marks after changing that of `id`; `done` is the write's promise and
 *                              `how` is { stored(), has(id), set(id, on) }
 * dispose()                    drops the pending checks
 */
function create({ now = Date.now, later = setTimeout, cancel = clearTimeout } = {}) {
  const hosts = new WeakMap();
  const timers = new Set();
  let gone = false;

  const check = (h) => {
    // A write begun since is checked once it settles.
    if (gone || h.writing > 0) return;
    const changed = h.changed, retry = h.retry;
    h.changed = new Map();
    h.retry = false;
    if (retry) return;
    let stored;
    try { stored = h.how.stored(); } catch (_) { return; }
    if (!Array.isArray(stored)) return;
    const lost = [...changed].filter(([id, on]) => stored.includes(id) !== on && h.how.has(id) === on);
    if (!lost.length) return;
    h.retry = true;
    h.until = 0;
    for (const [id, on] of lost) { try { h.how.set(id, on); } catch (_) { /* the host's own */ } }
  };

  return {
    held(host) {
      const h = hosts.get(host);
      return !!h && !gone && (h.writing > 0 || now() < h.until);
    },
    written(host, id, done, how) {
      if (gone || !how || !done || typeof done.then !== 'function') return;
      let h = hosts.get(host);
      if (!h) hosts.set(host, h = { writing: 0, until: 0, changed: new Map(), retry: false, timer: null, how });
      h.how = how;
      h.writing++;
      try { h.changed.set(id, how.has(id) === true); } catch (_) { /* checked without it */ }
      const settle = () => {
        if (--h.writing > 0) return;
        h.until = now() + SETTLE_MS;
        if (h.timer) { cancel(h.timer); timers.delete(h.timer); }
        const t = later(() => { timers.delete(t); if (h.timer === t) h.timer = null; check(h); }, SETTLE_MS);
        h.timer = t;
        timers.add(t);
      };
      Promise.resolve(done).then(settle, settle);
    },
    dispose() {
      gone = true;
      for (const t of timers) cancel(t);
      timers.clear();
    },
  };
}

module.exports = { create, SETTLE_MS };
