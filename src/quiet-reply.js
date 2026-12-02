// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

/*
 * Quiet replies, read from a transcript. A reply that is empty, a single dash or [[quiet]] is hidden on the page
 * (src/page/27-quiet-reply.js, which holds the same pattern), along with the tool calls folded just before it. A turn
 * that ends with one leaves nothing to read, so its reply is not the conversation's last reply: the session list would
 * show it as unread, and Agent Plus would take it for a turn that ran unseen.
 */
'use strict';

const QUIET_REPLY = /^\s*(?:[-\u2013\u2014\u00b7\u2022]|\[\[quiet\]\])?\s*$/;

const parse = (l) => { try { return JSON.parse(l); } catch (_) { return null; } };
const blocksOf = (rec) => {
  const c = rec && rec.message && rec.message.content;
  return typeof c === 'string' ? [{ type: 'text', text: c }] : Array.isArray(c) ? c : [];
};
/* A user record that opens a turn: anything but a tool's result. */
const opensTurn = (rec) => blocksOf(rec).some((b) => b && b.type !== 'tool_result');
/* Claude Code writes the message that starts a turn for another session or a timer as a row of its own (isMeta) and
   marks where it came from; the other rows it writes, such as a skill's text or a note about an image, carry no mark
   and stay part of the turn they are in. */
const startsTurnFor = (rec) => !!((rec.origin && typeof rec.origin.kind === 'string') || typeof rec.turnOrigin === 'string');

/**
 * The time in milliseconds of the last reply the page shows in the main conversation of transcript lines
 * `lines`, or 0.
 */
function lastShownReplyAt(lines) {
  let latest = 0, open = true, texts = 0, loud = false;
  const shown = () => latest > 0 && !(texts > 0 && !loud);
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i];
    if (!l || l[0] !== '{') continue;
    const agent = l.includes('"type":"assistant"');
    if (!agent && !l.includes('"type":"user"')) continue;
    if (l.includes('"isSidechain":true')) continue;
    const rec = parse(l);
    if (!rec || rec.isSidechain === true || (rec.type !== 'assistant' && rec.type !== 'user')) continue;
    if (rec.isMeta && !(rec.type === 'user' && startsTurnFor(rec))) continue;
    if (rec.type === 'assistant') {
      const t = Date.parse(rec.timestamp);
      if (!latest && t > 0) latest = t;
      if (!open) continue;
      for (const b of blocksOf(rec)) {
        if (!b) continue;
        if (b.type === 'text') { if (QUIET_REPLY.test(String(b.text || ''))) texts++; else loud = true; }
        else if (b.type !== 'thinking' && b.type !== 'redacted_thinking') loud = true;
      }
      continue;
    }
    open = false;
    if (!opensTurn(rec)) continue;
    if (shown()) return latest;
    latest = 0; open = true; texts = 0; loud = false;
  }
  return shown() ? latest : 0;
}

module.exports = { QUIET_REPLY, lastShownReplyAt };
