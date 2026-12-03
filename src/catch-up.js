// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Conversations whose tab in this window has to be opened again to show what another process of theirs wrote.
 *
 * After a reload, the old extension host lives on without a window until the server disposes of it (src/duplicates.js),
 * and a turn its process was running goes on there. The reopened tab's process resumed the transcript before that turn
 * ended, so it neither shows the rest of the turn nor has it in its context: the two processes write two branches of
 * one transcript. Claude Code resumes a conversation on the branch of the transcript's last row, so once the other
 * process is gone, the tab opened again carries on from what that process wrote, as long as this window's process has
 * written nothing since.
 */

/* `groups` is src/duplicates.js find's result; `ownHost` is this window's extension host. */
function tracker() {
  const wentOn = new Set();
  return {
    update(groups, ownHost) {
      for (const [id, g] of groups || []) {
        if (!Array.isArray(g) || !g.some((p) => p.host === ownHost)) continue;
        if (g.some((p) => p.host !== ownHost && p.busy)) wentOn.add(id);
      }
      const due = [];
      for (const id of wentOn) {
        const g = groups && groups.get(id);
        if (Array.isArray(g) && g.some((p) => p.host !== ownHost)) continue;
        wentOn.delete(id);
        due.push(id);
      }
      return due;
    },
    has: (id) => wentOn.has(id),
  };
}

/* Closing a tab ends its process, so a tab whose process is running a turn or waiting for an answer is left as it is
   for now. A tab in front of a focused window is asked about rather than reopened, since the user may be typing in it. */
function actionFor({ shown, busy, inFront }) {
  if (!shown) return 'none';
  if (busy) return 'wait';
  return inFront ? 'ask' : 'reopen';
}

module.exports = { tracker, actionFor };
