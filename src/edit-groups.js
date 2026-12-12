// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Every edit to Claude Code's panel, host and manifest belongs to one of these groups (its `group` in src/webview.js,
 * src/host.js and src/manifest.js), and applyGroups in src/edits.js applies them group by group. When an update of
 * Claude Code changes the code one edit anchors on, only its group and the groups that need it stop; the rest of the
 * additions keep working.
 *
 *   name      what an edit's `group` says
 *   label     what the user is told stopped
 *   needs     groups this one cannot work without, in any of the three files
 *   required  without it its file is not patched at all
 *   off       the page's switches (SWITCHES in src/webview.js) that are turned off while the group is stopped, so the
 *             page skips the work that depends on the group
 */
const GROUPS = [
  { name: 'panel-core', label: 'the panel\'s additions', required: true },
  { name: 'host-core', label: 'the additions to Claude Code\'s extension host', required: true },
  { name: 'times', label: 'times', needs: ['panel-core'], off: ['timestamps', 'replyDuration'] },
  { name: 'figures', label: 'reply figures', needs: ['panel-core'], off: ['contextShare', 'cost', 'modelName'] },
  { name: 'session-info', label: 'the transcript size in session information', needs: ['host-core'] },
  { name: 'context-meter', label: 'the context meter', off: ['contextMeter'] },
  { name: 'folds', label: 'folding of long messages and Focus view' },
  { name: 'agent-map', label: 'the agent map', needs: ['panel-core'], off: ['backgroundSessions', 'detachedCommands'] },
  { name: 'states', label: 'status dots', needs: ['host-core'] },
  { name: 'unread', label: 'unread marks', needs: ['states'] },
  { name: 'notices', label: 'wait notices through Agent Plus', needs: ['host-core'] },
  { name: 'images', label: 'images in replies', needs: ['panel-core'], off: ['replyImages'] },
  { name: 'links', label: 'links to other conversations', needs: ['panel-core', 'host-core'], off: ['conversationLinks'] },
  { name: 'messages', label: 'supervisor messages and messages from other conversations', needs: ['panel-core', 'host-core'] },
  { name: 'session-list', label: 'Claude Code\'s conversations in Agent Plus\'s session list', needs: ['host-core'] },
  { name: 'titles', label: 'titles without marks', needs: ['host-core'] },
  { name: 'model', label: 'a model of its own' },
  { name: 'effort', label: 'an effort level of its own' },
  { name: 'open-file', label: 'only files attached as the open file' },
  { name: 'usage', label: 'the figures in Account & usage', needs: ['host-core'] },
  { name: 'health', label: 'the checks of a panel that does not load', needs: ['host-core'] },
];

const BY_NAME = new Map(GROUPS.map((g) => [g.name, g]));

/* `stopped` plus every group that needs one of them, directly or through another group, in GROUPS order. */
function closure(stopped) {
  const out = new Set([...stopped].filter((n) => BY_NAME.has(n)));
  for (let grew = true; grew;) {
    grew = false;
    for (const g of GROUPS) {
      if (!out.has(g.name) && (g.needs || []).some((n) => out.has(n))) { out.add(g.name); grew = true; }
    }
  }
  return GROUPS.map((g) => g.name).filter((n) => out.has(n));
}

/* The page switches that the groups in `names` turn off. */
const switchesOff = (names) => [...new Set(names.flatMap((n) => (BY_NAME.get(n) || {}).off || []))];

/* The labels of the stopped groups `names`, for the user. */
const labelsOf = (names) => names.map((n) => (BY_NAME.get(n) || {}).label).filter(Boolean);

/* The groups with an edit in `edits`, in GROUPS order. */
const groupsIn = (edits) => GROUPS.map((g) => g.name).filter((n) => edits.some((e) => e.group === n));

/*
 * A patched file names the groups its patch left out on one comment line, which stoppedIn reads back. A file that left
 * none out has no such line.
 */
const STOPPED_PREFIX = '/* claude-code-plus groups stopped: ';
const stoppedLine = (names) => (names.length ? `${STOPPED_PREFIX}${names.join(' ')} */\n` : '');
function stoppedIn(text) {
  const i = typeof text === 'string' ? text.indexOf(STOPPED_PREFIX) : -1;
  if (i < 0) return [];
  const end = text.indexOf(' */', i);
  return text.slice(i + STOPPED_PREFIX.length, end < 0 ? undefined : end).split(/\s+/).filter((n) => BY_NAME.has(n));
}

/*
 * A group the window test stops on purpose (CLAUDE_CODE_PLUS_TEST_STOP_GROUP), as if Claude Code had reshaped the
 * code one of its edits anchors on. Each edit of that group is given a shape that matches nothing.
 */
const forcedStop = () => {
  const n = String(process.env.CLAUDE_CODE_PLUS_TEST_STOP_GROUP || '').trim();
  return BY_NAME.has(n) ? n : '';
};
const NOWHERE = /(?!)cce-stopped-on-purpose/g;
function withForced(edits) {
  const n = forcedStop();
  if (!n) return edits;
  return edits.map((e) => (e.group === n ? { name: e.name, group: e.group, re: NOWHERE, to: '' } : e));
}

module.exports = { GROUPS, closure, switchesOff, labelsOf, groupsIn, stoppedLine, stoppedIn, STOPPED_PREFIX, withForced, forcedStop };
