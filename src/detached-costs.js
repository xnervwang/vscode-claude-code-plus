// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * The Account & usage row for the `claude --bg` sessions a conversation started, added to that conversation's figures
 * (src/claude-session-list.js accountInfo): how many there are and what they cost together, with each one's cost in
 * the hover. A session's cost is known once its process has ended (costOf in src/background.js), so the total covers
 * those and the hover says which have none yet. The conversation's own Estimated cost stays Claude Code's figure, which
 * leaves these sessions out.
 */
const { cost } = require('./session-totals');

/* Sessions named in the hover; the rest are counted. */
const MAX_LISTED = 10;
const NOT_YET = 'no cost yet, as Claude Code writes it when the session\'s process ends';

/* `list` is src/background.js collect(): every recorded session, each with the conversation that started it. */
function rows(sessionId, list) {
  const mine = (Array.isArray(list) ? list : []).filter((e) => e && e.session === sessionId);
  if (!mine.length) return [];
  const known = mine.filter((e) => typeof e.cost === 'number');
  const total = known.reduce((sum, e) => sum + e.cost, 0);
  const value = `${mine.length} · ${known.length ? cost(total) + (known.length < mine.length ? ' so far' : '') : 'no cost yet'}`;
  const lines = mine.slice(0, MAX_LISTED).map((e) => `${e.name || e.id}: ${typeof e.cost === 'number' ? cost(e.cost) : NOT_YET}`);
  if (mine.length > MAX_LISTED) lines.push(`and ${mine.length - MAX_LISTED} more`);
  return [{ label: 'Detached sessions', value, tooltip: lines.join('\n') }];
}

/* Changes whenever the row of any conversation would, so that the section is drawn again only then. */
const key = (list) => JSON.stringify((Array.isArray(list) ? list : [])
  .map((e) => [e.session, e.id, e.name, typeof e.cost === 'number' ? e.cost : null]));

module.exports = { rows, key, MAX_LISTED };
