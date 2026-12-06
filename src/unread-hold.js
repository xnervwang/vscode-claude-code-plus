// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * The host keeps unread conversations in memory. setSessionUnread first reads other windows' marks from global state
 * (refreshUnreadFromStore), then changes one mark and writes the whole set. update() changes the local copy immediately
 * and sends the write to VS Code's main process later, and each change there replaces the local copy with the whole
 * record. So after a mark is set, the record of an earlier write to another key can put the old set back until the
 * mark's own write returns. If the mark's write had not been sent by then, the mark never reaches the main process; and
 * clearing another mark from the old set can erase the new one: an unseen reply loses the envelope in both the tab
 * title and this extension's Supervisor panel. Keep the host's set while writes are pending and for SETTLE_MS after the
 * last settles, then set once more, through setSessionUnread, any mark global state did not keep.
 */

const SETTLE_MS = 1500;

/*
 * held(host)                   true while the host keeps its own set
 * written(host, id, done, how) the host changed the mark of `id` and wrote all its marks; `done` is the write's promise
 * dispose()                    drops the pending checks
 */
function create({ now = Date.now, later = setTimeout, cancel = clearTimeout } = {}) {
  const hosts = new WeakMap();
  const timers = new Set();
  let gone = false;

  const check = (h) => {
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
    for (const [id, on] of lost) { try { h.how.set(id, on); } catch (_) { /* the mark stays as stored */ } }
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
      try { h.changed.set(id, how.has(id) === true); } catch (_) { /* this mark is then not checked */ }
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
