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
 *
 * A conversation counts once another process of it, in another host, has been seen busy while this window's process of
 * it ran. It is reported once no process of it runs in another host any more.
 */

/* `groups` is Map of session id to its processes, [{ host, busy }] (src/duplicates.js find), and `ownHost` this
   window's extension host. update() returns the ids now due. */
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

/*
 * What to do for a conversation now due: 'wait' while this window's process of it runs a turn, 'ask' when its tab is
 * the one in front of a focused window, where the user may be typing, 'reopen' when it is not, and 'none' when no tab
 * here shows it.
 */
function actionFor({ shown, busy, inFront }) {
  if (!shown) return 'none';
  if (busy) return 'wait';
  return inFront ? 'ask' : 'reopen';
}

module.exports = { tracker, actionFor };
