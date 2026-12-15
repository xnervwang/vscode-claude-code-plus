// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * The line that ends every notice and handoff this extension sends a conversation: a supervisor's notices
 * (src/stewards.js, src/steward-view.js), the handoffs and the notices about messages it could not send (src/relay.js),
 * and a conversation's notices of work it left running (src/bgends.js, src/detachedends.js, src/stoppedwork.js).
 *
 * Claude Code joins the messages that are still waiting when a turn ends into one message, with nothing between them.
 * A notice says it is not from the user, so without this line the model took what the user typed after a waiting
 * notice for part of the notice. The line says where the notice stops; the code that looks for the user's own words
 * (src/activity.js, src/relay.js) reads the words after it as a message of their own.
 */

const NOTICE_END = '[End of this Claude Code Plus notice. Any text after this line came as a separate message: the user typed it, '
  + 'unless it begins as another notice, a handoff or a message from another conversation.]';

/* `text` with NOTICE_END as its last line, once. */
function withEnd(text) {
  const t = String(typeof text === 'string' ? text : '').replace(/\s+$/, '');
  return t.endsWith(NOTICE_END) ? t : `${t}\n${NOTICE_END}`;
}

/* [notice, rest] of `text`: the words before its first NOTICE_END, without it, and the words after it ('' for none). */
function splitEnd(text) {
  const t = typeof text === 'string' ? text : '';
  const i = t.indexOf(NOTICE_END);
  return i < 0 ? [t, ''] : [t.slice(0, i).replace(/\s+$/, ''), t.slice(i + NOTICE_END.length).trim()];
}

module.exports = { NOTICE_END, withEnd, splitEnd };
