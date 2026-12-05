// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * The figures of a conversation running in this window, for the Claude Code part of the session list's Account & usage
 * section (Agent Plus's protocol, accountInfo).
 *
 * Claude Code's host asks a conversation's CLI for them when the conversation starts and after every turn, and keeps
 * them by session id; the host edit "session totals reach this extension" (src/host.js) hands each one here. Claude
 * Code's own session list shows the same four figures under Session: the estimated cost, the time spent in API calls,
 * the time since the conversation started, and the lines added and removed. A conversation that does not run in this
 * window has none, as in Claude Code's list.
 *
 * The same report also carries what a panel takes from the message that closes a turn: the session's cost so far and
 * each model's window and reserved output. A panel opened after that message was sent never gets it, so the page asks
 * for these instead (cce_usage, src/page/77-kept-figures.js). They are handed over only when the report came after the
 * newest reply in the conversation's transcript; a report from before it describes an earlier reply. Failing that, the
 * cost-state row the CLI writes as its process ends gives the cost, when it comes after that reply.
 */
const fs = require('fs');
const { backLines } = require('./claude-files');

const MAX_KEPT = 200;
/* A report names the models the conversation used, a few at most. */
const MAX_MODELS = 20;
const MAX_MODEL = 200;
/* How far back from a transcript's end its newest reply is looked for. What follows that reply is a few short rows. */
const BACK_BYTES = 4 << 20;

const number = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);

/* "$0.42", "<$0.01", "$12.30". */
function cost(usd) {
  if (usd === null) return '';
  if (usd > 0 && usd < 0.01) return '<$0.01';
  return '$' + usd.toFixed(2);
}
/* "0.8s", "45s", "2m 10s", "1h 3m". */
function duration(ms) {
  if (ms === null) return '';
  if (ms < 10000) return (Math.round(ms / 100) / 10) + 's';
  const s = Math.round(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m ${s % 60}s`;
  return `${s}s`;
}
const lines = (n) => `${n} ${n === 1 ? 'line' : 'lines'}`;

function figures(totals) {
  if (!totals || typeof totals !== 'object') return null;
  const f = {
    costUsd: number(totals.total_cost_usd), apiMs: number(totals.total_api_duration_ms), wallMs: number(totals.total_duration_ms),
    added: number(totals.total_lines_added), removed: number(totals.total_lines_removed),
  };
  return Object.values(f).some((v) => v !== null) ? f : null;
}

const whole = (v) => (Number.isInteger(v) && v > 0 ? v : 0);

/* Each model's window and reserved output in a report, keyed as the CLI keys model_usage. */
function windows(totals) {
  const out = {}, usage = totals && totals.model_usage;
  if (!usage || typeof usage !== 'object') return out;
  let n = 0;
  for (const [model, u] of Object.entries(usage)) {
    if (n >= MAX_MODELS) break;
    const win = u && typeof u === 'object' ? whole(u.contextWindow) : 0;
    if (!win || !model || model.length > MAX_MODEL) continue;
    out[model] = { win, out: whole(u.maxOutputTokens) };
    n++;
  }
  return out;
}

const REPLY = Buffer.from('"type":"assistant"'), COST = Buffer.from('"type":"cost-state"');

/*
 * When a transcript's newest reply was written, in ms, and the cost on the cost-state row after it: { at, usd }, each
 * null when there is none. A cost-state row from before that reply is not its cost.
 */
function afterLastReply(file, back = backLines) {
  let at = null, usd = null;
  if (!file || !fs.existsSync(file)) return { at, usd };
  back(file, (line) => {
    if (!line.includes(COST) && !line.includes(REPLY)) return false;
    let r;
    try { r = JSON.parse(line.toString('utf8')); } catch (_) { return false; }
    if (!r || typeof r !== 'object') return false;
    if (r.type === 'cost-state') { if (usd === null) usd = number(r.totalCostUSD); return false; }
    if (r.type !== 'assistant' || r.isSidechain === true) return false;
    const t = Date.parse(r.timestamp);
    at = Number.isFinite(t) ? t : 0;
    return true;
  }, { bytes: BACK_BYTES });
  return { at, usd: at === null ? null : usd };
}

function rows(f) {
  if (!f) return [];
  const out = [];
  if (f.costUsd !== null) out.push({ label: 'Estimated cost', value: cost(f.costUsd) });
  if (f.apiMs !== null) out.push({ label: 'Total duration (API)', value: duration(f.apiMs) });
  if (f.wallMs !== null) out.push({ label: 'Total duration (wall)', value: duration(f.wallMs) });
  if (f.added !== null || f.removed !== null) out.push({ label: 'Total code changes', value: `${lines(f.added || 0)} added, ${lines(f.removed || 0)} removed` });
  return out;
}

/*
 * `changed(sessionId)` is told when a conversation's figures change, `usageChanged(sessionId)` when its cost or windows
 * do; `now()` is the time a report is noted.
 */
function create({ changed = () => {}, usageChanged = () => {}, now = Date.now } = {}) {
  const kept = new Map(), used = new Map();
  const usageKey = (u) => JSON.stringify(u ? [u.usd, u.windows] : null);
  const message = (sessionId, usd, w) => ({ type: 'cce_usage', sessionId, usd, windows: w });
  return {
    /* For the host edit: a report for `sessionId`, null when the host has none for it. */
    note(sessionId, totals) {
      if (typeof sessionId !== 'string' || !sessionId) return;
      const f = figures(totals);
      const before = JSON.stringify(kept.get(sessionId) || null);
      if (f) { kept.delete(sessionId); kept.set(sessionId, f); } else kept.delete(sessionId);
      while (kept.size > MAX_KEPT) kept.delete(kept.keys().next().value);
      if (JSON.stringify(f) !== before) { try { changed(sessionId); } catch (_) { /* the next report */ } }
      const w = windows(totals), usd = f ? f.costUsd : null;
      const u = usd === null && !Object.keys(w).length ? null : { usd, windows: w, at: now() };
      const was = usageKey(used.get(sessionId) || null);
      used.delete(sessionId);
      if (u) used.set(sessionId, u);
      while (used.size > MAX_KEPT) used.delete(used.keys().next().value);
      if (usageKey(u) !== was) { try { usageChanged(sessionId); } catch (_) { /* the next report */ } }
    },
    of: (sessionId) => kept.get(sessionId) || null,
    rows: (sessionId) => rows(kept.get(sessionId) || null),
    /* What was last reported for a conversation, as the panel gets it: the message sent when it changes. */
    pushed(sessionId) {
      const u = used.get(sessionId);
      return u ? message(sessionId, u.usd, u.windows) : message(sessionId, null, {});
    },
    /*
     * The answer to a panel that asks, or null: the last report when it came after the newest reply, else the cost
     * recorded after that reply. `last()` reads the transcript (afterLastReply).
     */
    asked(sessionId, last = () => ({ at: null, usd: null })) {
      const u = used.get(sessionId) || null;
      let t;
      try { t = last() || {}; } catch (_) { t = {}; }
      const at = typeof t.at === 'number' ? t.at : null;
      if (u && (at === null || u.at >= at)) return message(sessionId, u.usd, u.windows);
      return at !== null && typeof t.usd === 'number' ? message(sessionId, t.usd, {}) : null;
    },
  };
}

module.exports = { create, figures, rows, cost, duration, windows, afterLastReply };
