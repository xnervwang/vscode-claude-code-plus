// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Claude Code tabs closed before VS Code ever showed them.
 *
 * When a window starts, VS Code restores its tabs but builds a tab's page only when the tab is first shown, and
 * Claude Code makes the tab's panel then. It notes a closed tab when its panel is disposed, which is where this
 * extension hears of it (src/host.js, 'closed tab reaches this extension'); a restored tab closed before it was
 * shown has no panel, so nothing reports it, and its conversation would not go to Recently closed in Agent Plus's
 * session list.
 *
 * Until it is shown, only Claude Code's record of the tabs says which conversation such a tab holds: an entry for each
 * conversation with the title of its tab, kept in Claude Code's workspace state through reloads and matched to the open
 * tabs by label. From this record Claude Code tells Agent Plus that the conversation is open in this window, and when
 * the tab is shown and its page names no conversation, Claude Code opens the recorded one in it. That record is read
 * here (__cceTabRecord, which src/host.js adds to Claude Code's host) rather than a second one kept beside it.
 *
 * After a Claude Code tab closes, the conversations recorded under its label are reported closed once no open tab
 * without a panel carries that label any more: while one still does, the record cannot tell which of them closed.
 * Never reported: a tab with the default title (DEFAULT_TITLE), which Claude Code itself does not match to a
 * conversation; a tab Claude Code is closing to replace it with a new one; and a conversation a Claude Code panel or
 * Claude Code's sidebar in this window holds. A moment later the decision is made again from the record and the tabs,
 * so that a tab moved to another group (VS Code opens it in the new group before it closes it in the old one), or
 * replaced by a new tab, is not a close; and a
 * conversation reported closed meanwhile, as Claude Code does when the tab had a panel after all, is not reported again.
 */
const DEFAULT_TITLE = 'Claude Code';
/* How long after a close the decision is made again. */
const SETTLE_MS = 2000;
/* A conversation reported closed less than this long before a tab of it closes needs no second report. */
const REPORTED_MS = 10000;

/* The record as __cceTabRecord hands it over, with anything not of the expected shape left out; null when there is none.
   `panels` and `sidebar` hold conversation ids, `panelTitles` the panels' titles, and `replacing` the label of the tab
   Claude Code is closing to replace it, or ''. */
function readRecord(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const str = (x) => typeof x === 'string';
  const list = (x) => (Array.isArray(x) ? x.filter(str) : []);
  const tabs = (Array.isArray(raw.tabs) ? raw.tabs : []).filter((e) => e && str(e.sessionId) && e.sessionId && str(e.title))
    .map((e) => ({ sessionId: e.sessionId, title: e.title }));
  return { tabs, panels: list(raw.panels), panelTitles: list(raw.panelTitles), sidebar: list(raw.sidebar),
    replacing: str(raw.replacing) ? raw.replacing : '' };
}

/* For each label, how many of the open Claude Code tabs `labels` carry it with no panel behind them. Claude Code counts
   them the same way, taking each panel's title as its tab's label. */
function withoutPanel(labels, panelTitles) {
  const left = new Map();
  for (const l of labels) left.set(l, (left.get(l) || 0) + 1);
  for (const t of panelTitles) if (left.has(t)) left.set(t, left.get(t) - 1);
  return left;
}

const heldIn = (record) => new Set([...record.panels, ...record.sidebar]);

/*
 * The conversations whose tab a change closed: `before` is the record's entries from before the change, `closed` the
 * labels of the Claude Code tabs it closed, `labels` those of the ones open after it, and `record` the record after it.
 */
function closedBy({ before, closed, labels, record }) {
  const left = withoutPanel(labels, record.panelTitles), held = heldIn(record);
  const out = [];
  for (const label of new Set(closed)) {
    if (!label || label === DEFAULT_TITLE || label === record.replacing || (left.get(label) || 0) > 0) continue;
    for (const e of before) if (e.title === label && !held.has(e.sessionId) && !out.includes(e.sessionId)) out.push(e.sessionId);
  }
  return out;
}

/* Those of `ids` that are still closed now, given the open tabs `labels` and the record: no panel and not the sidebar
   holds them, and no open tab without a panel carries the title they are recorded under. */
function stillClosed({ ids, labels, record }) {
  const left = withoutPanel(labels, record.panelTitles), held = heldIn(record);
  return ids.filter((id) => !held.has(id) && !record.tabs.some((e) => e.sessionId === id && (left.get(e.title) || 0) > 0));
}

/*
 * `record()` reads the host's record of the tabs (__cceTabRecord), `labels()` the labels of the open Claude Code tabs,
 * and `report(id)` reports a conversation closed. A close is checked against the last record read before it. Claude
 * Code handles the same change of the tabs, dropping the closed tab's entry from its record, before or after this
 * extension does, so the record kept for the next close is read only after Claude Code has handled the change: in
 * lookSoon(), which each change of the tabs calls and which reads on the next turn of the event loop. A window's
 * restored tabs can stay as
 * they are from its start until one of them is closed, so the record is also read once Claude Code has made it
 * (look()).
 */
function create({ record, labels, report, later = setTimeout, cancel = clearTimeout, now = Date.now, log = () => {} }) {
  let last = [], soon = false;
  const reported = new Map(), done = new Set(), timers = new Set();
  const read = () => { try { return readRecord(record()); } catch (_) { return null; } };
  const open = () => { try { return labels().filter((l) => typeof l === 'string'); } catch (_) { return []; } };
  const look = () => { const r = read(); if (r) last = r.tabs; return r; };
  const after = (fn, ms) => { const t = later(() => { timers.delete(t); fn(); }, ms); timers.add(t); };
  const lookSoon = () => {
    if (soon) return;
    soon = true;
    after(() => { soon = false; look(); }, 0);
  };
  return {
    /* Reads the record now; false when the host hands none over yet. */
    look() { return !!look(); },
    /* Reads it after the handler running now has returned. */
    lookSoon,
    /* A conversation reported closed, by the patched host or through report(). */
    noteReported(id) {
      const at = now();
      reported.set(id, at);
      /* Kept a while longer than they count, for the decisions still waiting. */
      for (const [k, t] of reported) if (at - t > 6 * REPORTED_MS) reported.delete(k);
    },
    /* Called on every change of the tabs, with the labels of the Claude Code tabs it closed, which may be none. */
    tabsChanged(closedLabels) {
      const closed = (Array.isArray(closedLabels) ? closedLabels : []).filter((l) => typeof l === 'string');
      const before = last;
      lookSoon();
      if (!closed.length) return;
      /* If Claude Code has not handled the change yet, the record still has the closed tabs' entries. */
      const r = read();
      if (!r) return;
      const known = before.concat(r.tabs);
      const ids = closedBy({ before: known, closed, labels: open(), record: r }).filter((id) => !done.has(id));
      if (!ids.length) return;
      const at = now();
      after(() => {
        const again = look();
        if (!again) return;
        for (const id of stillClosed({ ids, labels: open(), record: again })) {
          if (done.has(id) || (reported.has(id) && reported.get(id) >= at - REPORTED_MS)) continue;
          done.add(id);
          const e = known.find((x) => x.sessionId === id);
          log(`Reported ${id}${e ? ` ("${e.title}")` : ''} closed: its tab was restored and never shown`);
          report(id);
        }
      }, SETTLE_MS);
    },
    dispose() { for (const t of timers) cancel(t); timers.clear(); },
  };
}

module.exports = { DEFAULT_TITLE, SETTLE_MS, REPORTED_MS, readRecord, closedBy, stillClosed, create };
