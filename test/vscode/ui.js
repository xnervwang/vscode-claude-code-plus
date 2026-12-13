// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * The window stage of run.js: a real VS Code window with Claude Code, Agent Plus and this extension freshly installed,
 * driven through Playwright. It checks, in order:
 *
 *   the patch      the three patched files of Claude Code are written on the first start and VS Code says to reload; the
 *                  tab bar keeps the one Claude button, Claude Code's own, before the reload and after it
 *   session list   Claude Code's own session list: the conversations by their titles, nothing of this extension's drawn
 *                  in it, and claude --bg, claude -p and daemon sessions left out, with the first two listed once
 *                  claudeCodePlus.hideBackgroundSessions is off
 *   the official session list hidden
 *                  claudeCodePlus.hideOfficialSessionList on: Claude Code's own session list leaves the Activity Bar
 *                  without a reload, and comes back when the setting is turned off
 *   Agent Plus's session list
 *                  Claude Code's conversations in Agent Plus's list: the rows from the transcripts, the solid stripe of the
 *                  one open in a tab, background runs left out, the question whether to hide Claude Code's own list and
 *                  Keep It, a terminal that has a conversation open (from Claude Code's record of its process) with the
 *                  outlined stripe and a hover saying where, and a click opening a conversation in a tab; after the dots
 *                  below, the Account & usage part with the figures of the conversation in front
 *   a tab          a conversation opened in a tab from Agent Plus's session list: its title, the times on every message
 *                  and reply, the bar on your messages, the rail and its list, the footer's buttons, their hover text
 *                  and the information box, its row's solid stripe, and which times show while the extension is off and
 *                  once it is on again
 *   a fold opened by hand
 *                  in Focus view, a tool call's fold opened by hand: the button is drawn unfolded, and a press folds
 *                  the row again with Focus view still on
 *   the dots       the filled dot on the tab's logo while a turn sent through fake-model.js runs, and on its row in
 *                  Agent Plus's session list; the envelope after the tab's title once its reply lands with the tab in
 *                  the background, and on its row, and Agent Plus marking that reply unread without counting it in the
 *                  status bar;
 *                  the red dot while Claude Code waits for permission to run a command, with no notice and no count for
 *                  the conversation in front; no blue
 *   the agent map's sections
 *                  with nothing running, only the conversation's row, under its own heading; then a helper, a command
 *                  in the background and a scheduled prompt, each section after that row under a heading in capitals
 *                  with its count and a line above it, Claude Code's two headings among them; each card of this
 *                  extension's a dot, a title line and a line under it; Claude Code's rows still there and still
 *                  opening their dialogs, and its Stop still ending the command
 *   work left running
 *                  the hollow green ring, kept after the turn ends while a command it put in the background runs, a
 *                  helper (subagent) it started in the background, or, on Linux, a program it left running with setsid,
 *                  with an envelope when the turn ended out of sight, and gone once that work has ended; the agents
 *                  button's count and green dot and the agent map's own row, grey again; the detached program in the
 *                  agent map, and the notice once it is gone;
 *                  on Linux, a `claude -p` worker left running under a detached shell beside a command in the
 *                  background: the agents button with a green dot and a label that counts each of them once, the map
 *                  listing the worker by name in place of its shell and its own row a green ring, until both end and
 *                  all of it turns grey;
 *                  a claude --bg session the conversation starts (a stand-in of the CLI, on every platform): the agents
 *                  button's 1 bg and its green dot, the tab's ring, the map's row, the notice when it ends, 1 bg done
 *                  and grey, and the setting that leaves it out; and a second session the conversation launches from a
 *                  command it put in the background, piped through tail, with the CLI's words in that command's output
 *                  file only: it shows the same marks as the first session; the agent map's Stop below a running
 *                  session's card, after which Claude Code's own binary has been asked `claude stop <id>` and the card
 *                  says stopped (Linux and macOS), and below a `claude -p` worker's card, after which the worker and
 *                  the command it runs have ended and the card is gone from the map (Linux)
 *   what needs you a question the plan put to the user and a choice box: the red dot, Agent Plus's notice with Open and
 *                  Dismiss and its count, Open bringing the conversation forward, and no notice with either of the
 *                  agentPlus.notifications settings off; a question put while the turn runs: no notice, no count and a
 *                  green dot until the turn ends, then all three
 *   a question answered in its turn
 *                  a question the plan puts to the user during a turn, the turn ending behind another editor: with
 *                  nothing more from the user, a red dot on the tab and its row in Agent Plus's session list, and Agent Plus
 *                  counting it; answered on a question card later in the turn, or typed while the turn runs and taken
 *                  into it, no red dot, and for the card no wait in Agent Plus
 *   conversation links
 *                  another conversation named in a reply by its title, in corner brackets and by its short id: a link
 *                  for each, drawn by Claude Code's own link component, its hover label, a click bringing its tab
 *                  forward, and none while claudeCodePlus.show.conversationLinks is off; with a source registered with
 *                  Agent Plus from the helper as another agent: a full id in prose is linked, an id in a code block is
 *                  not, in inline code only the id is linked, the conversation's own title and id and a placeholder
 *                  title are not, a reply that gets its link once the conversation it names is listed, the same link in
 *                  a panel opened later, and a click opening the conversation in that agent's own view
 *   the supervisor    the Supervisor panel, a supervisor's crown on its tab, on every session list row and in the panel's header
 *                  with no bell even where an older build stored one, renames through both of Claude Code's rename
 *                  boxes with marks typed anywhere, a managed conversation's dot and envelope in the panel while it
 *                  works, has a reply unread, waits for permission and runs work in the background, and each of the
 *                  supervisor's requests: a message passed on, a rename, close (refused while busy without --confirmed),
 *                  --windows, a new conversation, one reopened (refused while another process runs it or no window has
 *                  its folder, and ticked again), a handoff, a notice, a second supervisor's crown, and a link. On Linux,
 *                  also a conversation two processes run: the marks, and Stop the old process. Supervisors of other
 *                  agents, as stand-ins: a Codex and an OpenCode supervisor over Claude Code conversations, and a Claude
 *                  Code supervisor over a Codex conversation, each with a message passed on, a notice, a peek and a list
 *                  change
 *   restored tabs  after a reload, a Claude Code tab behind another left unloaded, and loaded with
 *                  claudeCodePlus.loadRestoredTabs on, the tab that was in front staying in front; two such tabs with
 *                  replies not read keep their envelopes, on the tabs, their rows in Agent Plus's list and in the host's marks,
 *                  through a reload with the setting on; a restored tab first clicked 45 s after a reload loads and
 *                  takes a message; through three reloads with the setting on, each background tab still opens its
 *                  conversation rather than Claude Code's notice that it was not reopened; a restored tab closed before
 *                  it was shown in Recently closed, reported once, and one moved to another group before it was shown
 *                  not reported closed
 *   two windows    a second window of the same VS Code on a folder of its own: a conversation open there comes to the
 *                  front, in that window, from the first window's Supervisor panel, from a supervisor's link and from the
 *                  first window's session list when a copy of it is kept under that window's folder, and no copy of it
 *                  opens; a link to a conversation open nowhere reports that; its title in a reply in the first
 *                  window, linked and clicked, does the same; and what each window knows of it once that window has
 *                  reloaded with the conversation's tab restored behind another and not loaded
 *   several supervisors
 *                  two supervisors in two windows ticking one conversation: the first leads it and the other observes
 *                  it, each panel says which on its row, the eye names the lead first, and a click on a name brings that
 *                  supervisor up in its window; the observer's messages are refused with the lead named, a hand-off goes
 *                  to the lead, and the panel's "Lead it from here" button asks first, then has the lead hand the
 *                  conversation over
 *   leads          a take-over only once the window has worded the question and the user has answered yes, the old
 *                  lead's hand-over note and the new lead's first message, a lead whose window has been gone for the
 *                  dead time replaced by the observer, and requests for one conversation carried out in their order,
 *                  also across a reload
 *   closed, sidebar, archived
 *                  in Agent Plus's session list, Recently closed once the tab is closed; Open in Sidebar, New in sidebar
 *                  and New in tab; an archived conversation: no Delete... while it is open in a tab, then its
 *                  confirmation
 *   rename, delete, another window, Ctrl+Shift+T
 *                  in Agent Plus's session list, each with conversations of its own: Rename of a conversation no
 *                  process has open and of one open in a tab; Delete... through its confirmation; a conversation a
 *                  second window shows, where a click on its row brings that window forward with its tab; and
 *                  Ctrl+Shift+T, Claude Code's binding turned off while the list manages the window, bringing back in
 *                  one tab the conversation closed last, and reopening another editor closed after it instead
 *   light theme    the envelope's text form on the tab and the Supervisor panel, the envelope on its row in Agent Plus's
 *                  session list, and the colour form back in a dark theme
 *   the old bell   a supervisor whose stored name ends in the bell of an older build: Agent Plus's notice, its count's hover,
 *                  its list of what needs you and its Conversations view name it with the crown after it and no bell
 *   the focused window
 *                  a conversation of a second window that starts to wait: the focused window shows the notice,
 *                  the other does not, and both count it
 *   what it waits for
 *                  a permission prompt behind another editor of the focused window: no notice at all, and Claude
 *                  Code's own back with Agent Plus's waiting notices off; in a second window, a permission prompt and a
 *                  question each named in one notice in the focused window and none from Claude Code, Open
 *                  bringing that window forward; both at once: a notice for each, and Open on each brings its own
 *                  conversation forward; two waits that start while no window has the focus are shown once, a notice
 *                  for each, in the first window to get the focus
 *   token mode     each of Agent Plus's token modes in turn: Show Status, the status bar, the information box, the hooks'
 *                  settings, Claude Code's list of plugins, the notice for a feature's own setting, what the fake model
 *                  receives, a detached command's end, and the four settings in the Settings editor
 *   installed again
 *                  the same version rebuilt with one file changed, installed over the running copy with a second window
 *                  open: a supervisor of all conversations still gains the one it opens, in stewards.json and its panel;
 *                  after a reload that window keeps the table, and the other, still on the earlier build, saves no tick
 *                  and says so with a Reload Window button
 *   commands       Show Status, Settings and the confirmation of Stop Loading the Work Plan Plugin
 *   the plan bar   the bar above the input box, as wide as it and with the same height however many rows the plan has,
 *                  compact in a narrow panel, redrawn when the plan changes, gone when there is no plan and when
 *                  claudeCodePlus.show.planBar is off, its questions part in the status bar's warning colour, and its
 *                  two clicks opening Agent Plus's Work plan view and Answer view at this conversation
 *   links in the plan bar to what a row waits for
 *                  the links under waiting rows in the bar's hover list: a link to a row selects that row in the Work
 *                  plan view, and a link to a conversation brings that conversation's tab to the front
 *   writing about a work plan row
 *                  Agent Plus's pen on a Work plan row: the conversation's tab comes to the front with the row's text in
 *                  its input, after the user's own text with one space between (none when that text ends in a space),
 *                  with the focus and the caret after it, and nothing sent; a conversation that no tab shows opens here
 *                  first; one started in another folder is not opened, and Agent Plus puts the text on the clipboard and
 *                  says why
 *   removal        last: Remove from Claude Code restores the three files, and turning the extension on puts the patch back
 *   self-check     no page of a Claude Code panel drew the warning that its messages are no longer found, all through the run
 *
 * Every step saves a screenshot to <out>/shots, and crops of the parts this extension draws are compared with the
 * approved copies (lib/baseline.js). Claude Code's own parts are never cropped: where one of ours sits between two of
 * Claude Code's, each of ours is cropped on its own.
 */
const fs = require('fs');
const path = require('path');
const win = require('./lib/window');
const { baselines } = require('./lib/baseline');
const steps = require('./lib/steps');
const pixels = require('./lib/pixels');
const fakeHome = require('./lib/fake-home');
/* The work plan plugin's data folder is moved to this name when a window of this extension starts
   (src/data-folder.js). */
const DATA_NAME = require('../../src/data-folder').NAME;
const { folderName } = fakeHome;
const { ASK_TO_RUN, RUN, ASK_TO_BACKGROUND, BG_RUN, ASK_TO_BACKGROUND_LONG, BG_LONG_RUN, ASK_FOR_HELPER, ASK_TO_DETACH, ASK_TO_DETACH_SHORT, LINK_TEXT, IMAGE_ALT, IMAGE_WEB,
  ASK_FOR_WORKER, WORKER_NAME, WORKER_SCRIPT, ASK_FOR_CHOICE, CHOICE } = require('./lib/fake-model');
const { ASK_FOR_BG_SESSION, BG_SESSION_NAME, BG_SESSION_SCRIPT, BG_SESSION_COST, ASK_FOR_BG_OUTPUT } = require('./lib/fake-model');
const { ECHO_REQUEST, ASK_TO_PAUSE, PAUSE_RUN } = require('./lib/fake-model');
const { ASK_FOR_WAKE, WAKE_PROMPT, WAKE_REPLY } = require('./lib/fake-model');
const { ASK_TO_BACKGROUND_WORDY, WORDY_RUN, WORDY_DESCRIPTION, ASK_FOR_REVIEWER, REVIEW_CALL, REVIEW_REPORT } = require('./lib/fake-model');
/* An 8x8 red PNG. */
const SQUARE_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR42mO4YGCAFTEMLQkA2ntMAZZ5tYQAAAAASUVORK5CYII=';
/* The same 8x8 square with a 110 KiB text chunk before its end. The host's answer, which carries it as a data: URL, is
   over the 128 KiB at which Claude Code's send() posts a message in parts. */
const bigSquarePng = () => {
  const png = Buffer.from(SQUARE_PNG, 'base64'), end = png.length - 12;
  const crc = (buf) => { let c = ~0; for (const b of buf) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
  const body = Buffer.concat([Buffer.from('tEXt'), Buffer.from('Comment\0'), Buffer.alloc(110 * 1024, 'x')]);
  const chunk = Buffer.alloc(body.length + 8);
  chunk.writeUInt32BE(body.length - 4, 0); body.copy(chunk, 4); chunk.writeUInt32BE(crc(body), body.length + 4);
  return Buffer.concat([png.subarray(0, end), chunk, png.subarray(end)]);
};
/* An 8x8 blue PNG. */
const BLUE_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR42mNQSHiAFTEMLQkAMsZYAbkEGyIAAAAASUVORK5CYII=';
const tabdot = require('../../src/tabdot');

const { sleep, until } = win;
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/* Blue is the colour of Claude Code's own dot, which this extension draws over and never uses (src/tabdot.js). */
const BLUE = '#3b82f6';
const DOTS = { running: rgb(tabdot.GREEN), waiting: rgb(tabdot.RED), blue: rgb(BLUE) };
const ENVELOPE = ' \u{1F4E9}';
/* The envelope's one-colour text form, which a light theme gets (src/envelope.js). */
const ENVELOPE_TEXT = ' \u2709\uFE0E';
const PANEL_VIEW = 'mainThreadWebview-claudeVSCodePanel';
const CLAUDE_BUTTON = 'Claude Code: Open';
const RELOAD = /^Claude Code Plus is installed in Claude Code panel, Claude Code host and Claude Code manifest\. Reload the window once to start/;
const LABELS = {
  info: 'About this conversation: its session id, process id, the directory it started in, where its transcripts are kept, their size, and the token mode',
  focusOff: 'Showing thinking and tool calls - click for Focus view: only your messages and the replies',
  focusOn: 'Focus view is on: only your messages and the replies - click to show thinking and tool calls',
  focusOpened: 'Focus view is on, with tool calls you opened - click to fold them again',
  mute: 'A chime when a turn finishes, and when Claude is waiting for you - click to mute',
  muted: 'Chimes are muted - click to hear a chime when a turn finishes',
  rail: 'Your messages in this conversation - click one to jump to it',
};
/* A stamp as the page writes it: a no-break space inside each part, so it can wrap only after a "·" and after the time. */
const NB = '\u00a0', SEP = `${NB}\u00b7 `;
const STAMP = `(?:\\d\\d/\\d\\d${NB})?\\d\\d:\\d\\d:\\d\\d`;
/* The marks this extension draws with a title and never stores (src/title-marks.js): the crown, the envelope in either
   form, and the bell older builds drew. */
const CROWN = '\u{1F451}', BELL = '\u{1F6CE}\uFE0F';
const MARK_RE = /\u{1F451}|\u{1F6CE}|\u{1F4E9}|\u2709/u;
/* The crown and the envelope a tab's label ends in. */
const TRAILING_MARKS = /(?: (?:\u{1F451}|\u{1F4E9}|\u2709[\uFE0E\uFE0F]?))+$/u;
/* Conversations a supervisor opens again: one started in a folder below the window's, one in a folder no window has open. */
const FOLDER_THREADS = [
  { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e6fa', title: 'Tidy the helper scripts in the sub folder', days: 0,
    turns: [['Tidy the helper scripts in the sub folder.', 'Moved the two helpers into scripts/ and removed the unused one.']] },
  { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e6fb', title: 'Draft the migration notes for the other project', days: 0,
    turns: [['Draft the migration notes for the other project.', 'Drafted them in docs/migration.md.']] },
];
/* Each of the steps that rename, delete, reopen or open in a second window from Agent Plus's session list has a
   conversation of its own here, so that no other step finds one of them renamed, gone or open. */
const LIST_THREADS = {
  renameClosed: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e6c1', title: 'Sort the release checklist by owner', days: 0,
    turns: [['Sort the release checklist by owner.', 'Sorted docs/release-checklist.md by owner, then by due date.']] },
  renameOpen: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e6c2', title: 'Measure the cold start of the worker', days: 0,
    turns: [['Measure the cold start of the worker.', 'It takes 1.8 s, most of it spent loading the model file.']] },
  deleted: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e6c3', title: 'Drop the unused feature flags', days: 3,
    turns: [['Drop the unused feature flags.', 'Removed the four flags that no code reads any more.']] },
  otherWindow: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e6c4', title: 'Check the backup job of the staging database', days: 0,
    turns: [['Check the backup job of the staging database.', 'It ran at 02:00 and wrote a dump of 3.2 GB.']] },
  reopened: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e6c5', title: 'List the cron jobs of the build machine', days: 0,
    turns: [['List the cron jobs of the build machine.', 'There are three: the nightly build, the cache prune and the log rotation.']] },
  retitleClosed: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e6c6', title: 'Find why the nightly export is slow', days: 0,
    turns: [['Find why the nightly export is slow.', 'The export waits on a lock held by the vacuum job that starts at 01:00.']] },
  retitleOpen: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e6c7', title: 'Count the open tickets per team', days: 0,
    turns: [['Count the open tickets per team.', 'Storage has 14, networking 9 and the console team 3.']] },
  caughtUp: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e6e1', title: 'Rotate the keys of the artifact bucket', days: 0,
    turns: [['Rotate the keys of the artifact bucket.', 'Rotated; the old keys stop working tomorrow.'],
      ['List who still uses the old keys.', 'Only the nightly upload job uses them.']] },
  reopenLater: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e6cb', title: 'Check the disk use of the log volume', days: 0,
    turns: [['Check the disk use of the log volume.', 'It is 71% full; the access logs of the last week take most of it.']] },
  neverRanReopened: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e6d2', title: 'Find why the nightly backup ran twice', days: 0,
    turns: [['Find why the nightly backup ran twice.', 'Two timers start it; the old one was never removed.']] },
  neverRanResumed: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e6d3', title: 'Compare the two cache eviction settings', days: 0,
    turns: [['Compare the two cache eviction settings.', 'The second keeps the hit rate within a point and halves the memory.']] },
  neverRanOpenedOne: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e6d4', title: 'Draft the steps to rotate the service token', days: 0,
    turns: [['Draft the steps to rotate the service token.', 'Five steps; the third waits for the old token to expire.']] },
  neverRanOpenedTwo: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e6d5', title: 'List the flaky tests of the last month', days: 0,
    turns: [['List the flaky tests of the last month.', 'Seven tests; four of them wait on a fixed sleep.']] },
  /* Two titles whose first 24 characters, all a tab shows of a longer title, are the same. */
  neverRanSameStartOne: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e6d6', title: 'Compare the export timings of the night run', days: 0,
    turns: [['Compare the export timings of the night run.', 'The night run took 41 minutes, 6 more than last week.']] },
  neverRanSameStartTwo: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e6d7', title: 'Compare the export timings of the day run', days: 0,
    turns: [['Compare the export timings of the day run.', 'The day run took 18 minutes, the same as last week.']] },
  unshownFront: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e8b1', title: 'Check the size of the thumbnail cache', days: 0,
    turns: [['Check the size of the thumbnail cache.', 'It holds 12,400 files, 1.1 GB, most of them older than a month.']] },
  unshownBehind: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e8b2', title: 'Find the slowest step of the deploy script', days: 0,
    turns: [['Find the slowest step of the deploy script.', 'Uploading the assets takes 4 of its 6 minutes.']] },
  movedFront: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e8b3', title: 'Read the error budget of the search service', days: 0,
    turns: [['Read the error budget of the search service.', 'It has used 38% of this month\'s budget.']] },
  movedBehind: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e8b4', title: 'Name the owners of the shared config files', days: 0,
    turns: [['Name the owners of the shared config files.', 'The platform team owns four of them, the data team the other two.']] },
  archiveBy: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e6c8', title: 'Tidy up the old conversations', days: 0,
    turns: [['Keep an eye on the reports work.', 'I will watch it and tell you when it needs you.']] },
  archiveDone: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e6c9', title: 'Rotate the staging certificates', days: 2,
    turns: [['Rotate the staging certificates.', 'Rotated both; they expire next November.']] },
  archiveKept: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e6ca', title: 'Count the slow queries of last week', days: 2,
    turns: [['Count the slow queries of last week.', 'There were 212, most of them on the orders table.']] },
  archiveSeen: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e6e0', title: 'Watch the reports work as well', days: 0,
    turns: [['Watch the reports work as well.', 'I will watch it too.']] },
  moveBy: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e7a1', title: 'Look after the release work', days: 0,
    turns: [['Look after the release work.', 'I will watch it and tell you when it needs you.']] },
  moveOne: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e7a2', title: 'Tag the parser release', days: 1,
    turns: [['Tag the parser release.', 'Tagged it; the notes list three fixes.']] },
  moveTwo: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e7a3', title: 'Write the parser changelog', days: 1,
    turns: [['Write the parser changelog.', 'Written; it has a section for each of the three fixes.']] },
  moveTo: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e7a4', title: 'Watch the parser work', days: 2,
    turns: [['Watch the parser work.', 'I will.']] },
  moveNew: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e7a5', title: 'Fix the parser on empty input', days: 0,
    turns: [['Fix the parser on empty input.', 'It returned null for an empty file; it returns an empty tree now.']] },
  moveTicked: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e7a6', title: 'Speed up the parser tests', days: 0,
    turns: [['Speed up the parser tests.', 'They share one fixture now and run in half the time.']] },
  draftBy: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e7c1', title: 'Look after the packaging work', days: 0,
    turns: [['Look after the packaging work.', 'I will watch it and tell you when it needs you.']] },
  draftFor: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e7c2', title: 'Cut the installer release', days: 0,
    turns: [['Cut the installer release.', 'The build is ready; I need to know which branch to release from.']] },
  draftSeen: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e7c3', title: 'Watch the packaging work as well', days: 0,
    turns: [['Watch the packaging work as well.', 'I will watch it too.']] },
  modelBy: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e7e1', title: 'Look after the reporting work', days: 0,
    turns: [['Look after the reporting work.', 'I will watch it and tell you when it needs you.']] },
  modelFor: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e7e2', title: 'Summarize the weekly error report', days: 0,
    turns: [['Summarize the weekly error report.', 'Most errors came from the retry path; the summary is in the report folder.']] },
};
/* One set of supervisors and conversations for each step about lead supervisors, so that no other step finds one of
   them managed or led: three supervisors and the conversation they manage for the take-over; a lead in a second window,
   an observer and their conversation for the lead whose window goes away; and a lead, an observer and a conversation
   that starts closed for the requests carried out in order. */
const LEAD_THREADS = {
  take: {
    lead: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e710', title: 'Look after the billing work', days: 0,
      turns: [['Look after the billing work.', 'I will watch it and tell you when it needs you.']] },
    one: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e711', title: 'Keep track of the invoice exports', days: 0,
      turns: [['Keep track of the invoice exports.', 'I will keep track of them.']] },
    two: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e712', title: 'Follow the payment retries', days: 0,
      turns: [['Follow the payment retries.', 'I will follow them.']] },
    led: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e713', title: 'Fix the rounding of invoice totals', days: 0,
      turns: [['Fix the rounding of invoice totals.', 'Each line is rounded on its own; the total should be rounded once, at the end.']] },
  },
  gone: {
    lead: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e720', title: 'Look after the search work', days: 0,
      turns: [['Look after the search work.', 'I will watch it for you.']] },
    other: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e721', title: 'Keep an eye on the search index', days: 0,
      turns: [['Keep an eye on the search index.', 'I will.']] },
    led: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e722', title: 'Speed up the search suggestions', days: 0,
      turns: [['Speed up the search suggestions.', 'Most of the time goes into a query per keystroke; a cache of the last prefixes would help.']] },
  },
  order: {
    lead: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e730', title: 'Look after the cache work', days: 0,
      turns: [['Look after the cache work.', 'I will watch it for you.']] },
    other: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e731', title: 'Watch the cache settings', days: 0,
      turns: [['Watch the cache settings.', 'I will.']] },
    led: { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e732', title: 'Tune the cache of the product pages', days: 0,
      turns: [['Tune the cache of the product pages.', 'The hit rate is 61%; the entries expire after a minute, which is too soon.']] },
  },
};
const WRAPPER_THREAD = { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e6d1', title: 'Size the importer cache for the nightly load', days: 0,
  turns: [['Size the importer cache for the nightly load.', 'Set `cacheSizeMb` in config/importer.yml to 512; the nightly load peaks at 430 MB.']] };

async function run({ exe, vsix, profile, env, playwright, model, threads, background = [], out, check, note }) {
  /* Counts failed checks: a step during which one fails saves what its pages held (savePages). */
  let failedHere = 0;
  const checkAll = check;
  check = (cond, what, detail) => { const ok = checkAll(cond, what, detail); if (!ok) failedHere++; return ok; };
  const shotsDir = path.join(out, 'shots');
  fs.mkdirSync(shotsDir, { recursive: true });
  /* Claude Code's new look draws the footer and the rows around this extension's elements at other sizes, so it has
     approved copies of its own (baseline/<platform>-new-look/). */
  const base = baselines({ out, check, note,
    platform: process.platform + (process.env.CLAUDE_CODE_PLUS_UI_NEW_LOOK === '1' ? '-new-look' : '') });
  let shotNo = 0;
  /* The stand-in Marketplace for this run, which src/update-hold.js finds through CLAUDE_CODE_PLUS_GALLERY_URL. */
  const gallery = await require('./lib/fake-gallery').start();
  env = Object.assign({}, env, { CLAUDE_CODE_PLUS_GALLERY_URL: gallery.url });
  const w = await win.open({ exe, profile, env, playwright, log: path.join(out, 'vscode-window.log') });
  const { page, call } = w;
  const shot = (name) => page.screenshot({ path: path.join(shotsDir, `${String(++shotNo).padStart(2, '0')}-${name}.png`) }).catch(() => {});
  const runs = steps.chooser(process.env);
  /* Playwright's error lists every attempt in its call log, and the reason an action kept failing (an element in the
     way, or one that kept moving) is in the last lines, so those are kept with the first one. Any other error keeps the
     top of its stack. */
  const failure = (e) => {
    const lines = String((e && e.stack) || e).replace(/\u001b\[[0-9;]*m/g, '').split('\n').map((l) => l.trim()).filter(Boolean);
    const log = lines.indexOf('Call log:');
    if (log < 0) return lines.slice(0, 4).join(' | ');
    const calls = lines.slice(log + 1).filter((l) => l.startsWith('- '));
    return [lines[0], ...calls.slice(0, 2), ...(calls.length > 8 ? ['...'] : []), ...calls.slice(Math.max(2, calls.length - 6))].join(' | ');
  };
  /* What each page of the window held when a step failed: its address, its text and its markup, so that a failure on a
     CI machine can be read without running it again. */
  const pagesDir = path.join(out, 'pages');
  const savePages = async (name) => {
    const at = path.join(pagesDir, name.replace(/\W+/g, '-'));
    try { fs.mkdirSync(at, { recursive: true }); } catch (_) { return; }
    let n = 0;
    for (const f of page.frames()) {
      try {
        const got = await f.evaluate(() => ({ text: document.body ? document.body.innerText : '', html: document.documentElement ? document.documentElement.outerHTML : '' }));
        fs.writeFileSync(path.join(at, `${String(++n).padStart(2, '0')}.txt`), `${f.url()}\n\n${got.text}`);
        fs.writeFileSync(path.join(at, `${String(n).padStart(2, '0')}.html`), got.html);
      } catch (_) { /* a frame that went away */ }
    }
  };
  const step = async (name, fn) => {
    if (!runs(name)) return;
    console.log(`\n── ${name}`);
    const failedBefore = failedHere, started = Date.now();
    try { await fn(); } catch (e) { check(false, `${name}: ran to its end`, failure(e)); await shot(`${name.replace(/\W+/g, '-')}-error`); }
    if (failedHere > failedBefore) await savePages(name).catch(() => {});
    console.log(`   took ${Math.round((Date.now() - started) / 1000)} s`);
  };
  const notes = path.join(profile.folder, 'notes.txt');
  const transcriptOf = (t) => path.join(profile.home, '.claude', 'projects', folderName(profile.folder), `${t.id}.jsonl`);
  /* Supervisors' tool calls and the user's messages around them (lib/supervisors.js). */
  const sv = require('./lib/supervisors').create({ home: profile.home });

  /* ── what the window and the extension host say ── */
  const patchState = () => call(`
    const mine = vscode.extensions.getExtension('xnervwang.claude-code-plus'), cc = vscode.extensions.getExtension('anthropic.claude-code');
    if (!mine || !cc) return null;
    const A = require(require('path').join(mine.extensionPath, 'src', 'adapters'));
    return { active: mine.isActive, targets: A.map((a) => [a.name, a.status(cc.extensionPath)]) };`);
  const tabs = () => call(`return vscode.window.tabGroups.all.map((g) => ({ column: g.viewColumn, active: g.isActive,
    tabs: g.tabs.map((t) => ({ label: t.label, active: t.isActive, view: (t.input && t.input.viewType) || '' })) }));`);
  const claudeTabs = async () => (await tabs()).flatMap((g) => g.tabs.map((t) => ({ ...t, column: g.column })))
    .filter((t) => t.view === PANEL_VIEW);
  const exec = (command, ...a) => call(`await vscode.commands.executeCommand(${JSON.stringify(command)}, ...arg); return true;`, a);
  /* Opens a conversation in an editor tab the way a supervisor's --resume does; a plain open shows a conversation the
     sidebar has held in the sidebar again. */
  const openTab = (id) => call('await vscode.commands.executeCommand("claude-vscode.editor.open", arg, undefined, undefined, undefined, undefined, { programmatic: "pin-to-panel" }); return true;', id);
  /* The conversations that can be opened in an editor tab: once the sidebar has held one (the sidebar step opens the
     third there), Claude Code shows it in the sidebar wherever it is opened for as long as the sidebar keeps its
     channel. */
  const tabThreads = () => threads.slice(0, 2);
  /* Started and not waited for: the command opens a dialog that is answered through the window. */
  const start = (command) => call(`vscode.commands.executeCommand(${JSON.stringify(command)}); return true;`);
  const openNotes = (column = 0) => call(`await vscode.window.showTextDocument(vscode.Uri.file(${JSON.stringify(notes)}),
    { preview: false, ...(arg ? { viewColumn: arg } : {}) }); return true;`, column);
  /* A tab's label as Claude Code shortens it: the title's first characters and an ellipsis. */
  const titled = (label, title) => !!label && title.startsWith(label.replace(/…$/, '')) && label.length >= 12;
  /* Run in a panel on element `e`: it checks what lies on top at points along the middle of each line box of `e`, 3
     pixels apart and a pixel in from either end, and counts anything inside the row `e` is in as clear, since at an
     end the element beside `e` may be the one hit. */
  const clearAlong = (e) => {
    const box = (n) => [n.left, n.top, n.right, n.bottom].map(Math.round), own = e.parentElement || e;
    const rects = [...e.getClientRects()].filter((r) => r.width > 2 && r.height > 0);
    for (const r of rects) {
      const y = r.top + r.height / 2, xs = [];
      for (let x = r.left + 1; x < r.right - 1; x += 3) xs.push(x);
      xs.push(r.right - 1);
      for (const x of xs) {
        const at = document.elementFromPoint(x, y);
        if (at && own.contains(at)) continue;
        const row = e.closest('[class*="userMessage_"]'), button = row && row.parentElement && row.parentElement.querySelector(':scope > [class*="container_"] > button');
        const over = at && at.closest('button');
        return { clear: false, x: Math.round(x), y: Math.round(y), at: at ? at.outerHTML.slice(0, 120) : null, under: over ? over.title || over.outerHTML.slice(0, 120) : null,
          rect: box(r), button: button ? box(button.getBoundingClientRect()) : null, stampRoom: getComputedStyle(e).getPropertyValue('--stamp-room').trim(),
          buttonRoom: getComputedStyle(e).getPropertyValue('--button-room').trim(), padding: getComputedStyle(e.parentElement).paddingInlineEnd };
      }
    }
    return { clear: rects.length > 0, rects: rects.map(box) };
  };

  /* The Claude buttons in the active editor group's tool bar, by their labels. */
  const claudeButtons = () => page.evaluate(() => [...document.querySelectorAll('.editor-group-container.active .editor-actions .action-item .action-label')]
    .map((a) => a.getAttribute('aria-label') || a.title || '').filter((t) => /Claude/.test(t)));
  const claudeButton = () => page.locator('.editor-group-container.active .editor-actions .action-item .action-label[aria-label*="Claude"]').first();
  /* A page that gets no frames still runs its timers, but input whose effect needs the next frame does nothing until
     the page draws again. */
  const paints = (f) => f.evaluate(() => new Promise((r) => {
    const now = (raf) => r({ raf, visibility: document.visibilityState, focus: document.hasFocus(),
      active: String((document.activeElement && (document.activeElement.className || document.activeElement.tagName)) || '').slice(0, 50) });
    let done = false;
    requestAnimationFrame(() => { done = true; now(true); });
    setTimeout(() => { if (!done) now(false); }, 1500);
  })).catch((e) => ({ error: String(e).slice(0, 80) }));
  /* VS Code starts a hover when the pointer enters an element, so an element drawn again under a resting pointer never
     shows one: the helper marks the element it hovered and hovers the new copy when the mark is gone. */
  let hoverWhy = null;
  const hoverText = async (loc) => {
    hoverWhy = null;
    const hoverOver = async () => {
      await page.mouse.move(5, 300);
      await sleep(300);
      await loc.hover();
      await loc.evaluate((e) => e.setAttribute('data-ccp-hovered', '')).catch(() => {});
    };
    const shown = () => page.evaluate(() => {
      const h = [...document.querySelectorAll('.monaco-hover, .workbench-hover')].find((e) => e.offsetParent && e.innerText.trim());
      return h ? h.innerText.trim() : '';
    });
    await hoverOver();
    const before = await loc.boundingBox().catch(() => null);
    let again = 0, text = '';
    const end = Date.now() + 5000;
    while (Date.now() < end) {
      text = await shown().catch(() => '');
      if (text) break;
      if (again < 2 && !await page.evaluate(() => !!document.querySelector('[data-ccp-hovered]')).catch(() => true)) {
        again++;
        note('the element under the pointer was drawn again before its hover showed, so it was hovered once more');
        await hoverOver();
      }
      await sleep(200);
    }
    if (!text) {
      const after = await loc.boundingBox().catch(() => null);
      const centre = before && [before.x + before.width / 2, before.y + before.height / 2];
      hoverWhy = { again, before, after, marked: await page.evaluate(() => !!document.querySelector('[data-ccp-hovered]')).catch(() => null),
        under: centre ? await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? String(e.className || e.tagName).slice(0, 60) + (e.id ? ' #' + e.id : '') : null; }, centre).catch(() => null) : null,
        hovers: await page.evaluate(() => [...document.querySelectorAll('.monaco-hover, .workbench-hover')].map((e) => ({ shown: !!e.offsetParent, text: (e.innerText || '').slice(0, 40) }))).catch(() => null),
        paints: await paints(page.mainFrame()) };
    }
    await loc.evaluate((e) => e.removeAttribute('data-ccp-hovered')).catch(() => {});
    await page.mouse.move(5, 300);
    await sleep(300);
    return text || '';
  };
  /* A notification of this extension, and of an Agent Plus with src/notice-time.js, starts with the time it was shown
     in brackets: [HH:MM] in the reader's zone, [HH:MM ZONE] before a page has said that zone, with the month and day
     before it for another day. The readers below give a notification's text without it, so a check reads the text as
     written; timeOf() reads the time. */
  const NOTICE_TIME = /^\[((?:[A-Z][a-z]{2} \d{1,2} )?\d\d:\d\d)(?: ([^\]\s]+))?\] /;
  const untimed = (text) => String(text || '').replace(NOTICE_TIME, '');
  const timeOf = (text) => { const m = NOTICE_TIME.exec(text || ''); return m ? { time: m[1], zone: m[2] || '' } : null; };
  /* VS Code and its pages run on this machine, so the reader's zone is this machine's too, and a notification shown in
     the last few minutes has this machine's hour and minute in either form. */
  const lately = (time) => [0, 1, 2, 3].map((m) => new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .format(new Date(Date.now() - m * 60000))).includes(time);
  const rawToasts = () => page.evaluate(() => [...document.querySelectorAll('.notification-list-item-message')].map((e) => e.innerText));
  const toasts = async () => (await rawToasts()).map(untimed);
  /*
   * Agent Plus's notices of conversations that need the user (its src/attention.js), each as what it says: its text and
   * the labels of its buttons. A notice shows as a toast at first and moves to the notification list after a while, and
   * Agent Plus never takes one back. These helpers recognize them by their text and button labels, so a change to how
   * they look needs changes here only.
   */
  const NEED = (n) => / (finished|is waiting for you)\.$/.test(n.text) || (n.buttons.includes('Dismiss') && n.buttons.includes('Open'));
  const notificationItems = async (p, where) => (await p.evaluate((where) => [...document.querySelectorAll(`${where} .notification-list-item`)].filter((n) => n.offsetParent).map((n) => {
    const m = n.querySelector('.notification-list-item-message');
    return { text: m ? m.innerText.replace(/\s+/g, ' ').trim() : '', buttons: [...n.querySelectorAll('.monaco-button')].map((b) => b.innerText.trim()).filter(Boolean) };
  }), where).catch(() => [])).map((n) => ({ ...n, text: untimed(n.text), time: timeOf(n.text) }));
  /* The toasts among them in the window of `p`. */
  const needNotices = async (p = page) => (await notificationItems(p, '.notifications-toasts')).filter(NEED);
  /* All of them in the notification list of the window of `p` (whose extension host has `folder` open), toasts
     included: the list is opened to read it, and closed again. `kind` picks other notices. */
  const listedNotices = async (p = page, folder, kind = NEED) => {
    await call('await vscode.commands.executeCommand("notifications.showList"); return true;', undefined, 60000, folder);
    /* Drawn once the list is open and holds its items, or says it has none. */
    const drawn = await until(() => p.evaluate(() => {
      const c = document.querySelector('.notifications-center');
      if (!c || !c.offsetParent) return false;
      return !!c.querySelector('.notification-list-item') || /\bNo New Notifications\b/i.test((c.querySelector('.notifications-center-header-title') || {}).innerText || '');
    }), 5000, 200);
    const got = drawn ? await notificationItems(p, '.notifications-center') : null;
    await call('await vscode.commands.executeCommand("notifications.hideList"); return true;', undefined, 60000, folder);
    if (!got) throw new Error('the notification list did not open');
    return got.filter(kind);
  };
  /* Claude Code's own notices of a wait, which its panel shows in the conversation's window while the panel is not on
     screen, with a View button (src/waiting-for.js). */
  /* Strips the conversation's name from the front of a notice's text: Claude Code writes it as `In "<title>": ` while the
     panel is off screen, and from 2.1.332 while it is on screen too; with no title it writes `In another session: `. */
  const ccText = (t) => String(t || '').replace(/^In (?:".*?"|another (?:conversation|session)): /, '');
  /* From 2.1.336 a permission notice reads `Claude wants to use <tool>` and a finished plan `Claude’s plan is ready for
     review.`; through 2.1.335 they read `Claude is requesting permission to use <tool>` and `Claude has finished a plan`. */
  const CC_WAIT = (n) => /^(Claude is requesting permission to |Claude wants to |Claude is asking you a question|Claude has finished a plan|Claude[’']s plan is ready for review|Auto mode is waiting for you)/.test(ccText(n.text));
  /* Claude Code's own notices of waits in the window of `p`: its toasts, or else its notification list. */
  const ccWaitNotices = async (p = page, folder) => {
    const shown = (await notificationItems(p, '.notifications-toasts')).filter(CC_WAIT);
    return shown.length ? shown : listedNotices(p, folder, CC_WAIT);
  };
  /* Whether the Agent Plus this run installed names what a conversation waits for, shows no notice of a conversation the
     window with the focus shows, and keeps what comes while no window has the focus: its 'waitingFor' feature. Without
     it, Claude Code's own notices of waits stay, and the steps expect that. */
  const apWaits = (() => {
    try {
      const dir = fs.readdirSync(profile.exts).find((n) => n.startsWith('xnervwang.agent-plus-'));
      return require(path.join(profile.exts, dir, 'src', 'sources.js')).FEATURES.includes('waitingFor');
    } catch (_) { return false; }
  })();
  /* Under xvfb-run every window VS Code has once focused says it is focused for good, so a step says for itself which
     window has the focus, to Agent Plus alone, through a global of that window's extension host: lib/window.js starts the
     windows with AGENT_PLUS_TEST_FOCUS=1, without which Agent Plus does not read it. null hands the window back to VS
     Code's own word. */
  const testFocus = (on, folder) => {
    if (tracing) tracing.mark(['focus', folder ? path.basename(folder) : 'first window', on]);
    return call('if (arg === null) delete globalThis.__agentPlusTestFocused; else globalThis.__agentPlusTestFocused = arg; return true;',
      on, 60000, folder);
  };
  /* What each window of Agent Plus wrote to the folder they share, for a failure's details: its items' activity and
     reason, and which of them it recorded as already told to the user. Also what a window's extension host makes of its
     focus. */
  const attentionFiles = () => {
    const dir = path.join(profile.home, '.agent-work-plan', 'attention');
    try {
      return fs.readdirSync(dir).filter((n) => n.endsWith('.json')).map((n) => {
        try { const d = JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')); return { n, age: Date.now() - d.at, items: (d.items || []).map((x) => [x.sessionId.slice(-4), x.activity, x.waitingFor]), front: d.front, settled: (d.settled || []).map((x) => [x[1].slice(-4), Date.now() - x[2]]) }; } catch (_) { return { n }; }
      });
    } catch (_) { return null; }
  };
  /* Records the activity and reason that each window's file gives for conversation `id` every time they change, with
     the time since recording started; stop() returns the records. */
  const fileTimeline = (id) => {
    const dir = path.join(profile.home, '.agent-work-plan', 'attention'), t0 = Date.now(), seen = [], last = new Map();
    const timer = setInterval(() => {
      let names = [];
      try { names = fs.readdirSync(dir).filter((n) => n.endsWith('.json')); } catch (_) { return; }
      for (const n of names) {
        let it = null;
        try { it = (JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')).items || []).find((x) => x.sessionId === id) || null; } catch (_) { continue; }
        const k = JSON.stringify(it ? [it.activity, it.waitingFor] : null);
        if (last.get(n) !== k) { last.set(n, k); seen.push([Date.now() - t0, n.slice(0, 8), k]); }
      }
    }, 200);
    return () => { clearInterval(timer); return seen; };
  };
  /* The running attentionTrace, if any; testFocus adds to it each focus it gives a window. */
  let tracing = null;
  /* Until stop(), records every change to the files Agent Plus's windows share, one window's file at a time: the
     time the file says it was written, the entries of the conversations `ids` with all their fields (null where a
     file has none), and the file's full lists of the conversations it told the user about and of those it shows in front.
     It also records each change in the notices on screen in the window of `page`, and, through mark(), the test's own
     steps and the focus testFocus gives. Times are milliseconds from the start; ids are their last four characters, as
     the made-up ids differ only there. Agent Plus can replay what one window read at each moment from it. */
  const attentionTrace = (ids, page) => {
    const dir = path.join(profile.home, '.agent-work-plan', 'attention'), t0 = Date.now(), seen = [], last = new Map();
    const short = (id) => String(id).slice(-4);
    let toasts = '', busy = false;
    const look = async () => { try { await read(); } catch (e) { seen.push([Date.now() - t0, 'trace error', String(e && e.message || e)]); } };
    const read = async () => {
      let names = [];
      try { names = fs.readdirSync(dir).filter((n) => n.endsWith('.json')); } catch (_) { names = []; }
      for (const n of names) {
        let text = '';
        try { text = fs.readFileSync(path.join(dir, n), 'utf8'); } catch (_) { continue; }
        if (last.get(n) === text) continue;
        last.set(n, text);
        let d = null;
        try { d = JSON.parse(text); } catch (_) { d = null; }
        if (!d || typeof d !== 'object') { seen.push([Date.now() - t0, n, 'unreadable']); continue; }
        const entry = (id) => {
          const x = (d.items || []).find((it) => it.sessionId === id);
          return x ? { activity: x.activity, unseen: x.unseen, here: x.here, waitingFor: x.waitingFor, lastActiveAt: x.lastActiveAt ? x.lastActiveAt - t0 : x.lastActiveAt } : null;
        };
        seen.push([Date.now() - t0, n, { at: d.at - t0, ...Object.fromEntries(ids.map((id) => [short(id), entry(id)])),
          settled: (d.settled || []).map((x) => [short(x[1]), x[2] - t0]), front: (d.front || []).map((x) => short(x[1])) }]);
      }
      if (page && !busy) {
        busy = true;
        try {
          const now = JSON.stringify((await notificationItems(page, '.notifications-toasts')).map((x) => x.text));
          if (now !== toasts) { toasts = now; seen.push([Date.now() - t0, 'toasts', JSON.parse(now)]); }
        } catch (_) { /* the page is busy; the next look reads it */ } finally { busy = false; }
      }
    };
    const timer = setInterval(() => { look(); }, 250);
    if (timer.unref) timer.unref();
    const self = { mark: (what) => seen.push([Date.now() - t0, 'test', what]),
      stop: async () => { clearInterval(timer); if (tracing === self) tracing = null; await look(); return seen; } };
    tracing = self;
    return self;
  };
  const focusOf = (folder) => call('return { env: process.env.AGENT_PLUS_TEST_FOCUS || null, said: globalThis.__agentPlusTestFocused === undefined ? null : globalThis.__agentPlusTestFocused, state: vscode.window.state.focused };',
    undefined, 60000, folder).catch((e) => String(e));
  /* What the page of `frame` was last told: whether Claude Code's own notices of waits are left to Agent Plus. */
  const waitsLeft = (frame) => frame.evaluate(() => (typeof window.__ccpWaitsAnnounced === 'function' ? window.__ccpWaitsAnnounced() : null)).catch(() => null);
  /* Whether VS Code counts the window whose extension host has `folder` open as the one with the focus. */
  const focused = (folder) => call('return vscode.window.state.focused;', undefined, 60000, folder).catch(() => null);
  /* This window brought to the front, once VS Code counts it as focused; Agent Plus shows its notices only then. Under
     xvfb-run there is no window manager, and a window counts as focused only after something focuses it. The test
     stage's environment has no other VS Code's VSCODE_IPC_HOOK_CLI (lib/env.js). */
  const focusWindow = async () => {
    if ((await focused()) === true) return true;
    win.frontWindow(exe, profile.user, profile.folder, process.env);
    return !!await until(async () => (await focused()) === true, 15000, 300);
  };
  const about = (t) => (n) => n.text.includes(`"${t.title}"`);
  const noticeOf = async (t, p = page) => (await needNotices(p)).find(about(t)) || null;
  /* Presses `label` on the toast of the notice about `t`. */
  const pressNotice = (t, label, p = page) => p.locator('.notifications-toasts .notification-list-item').filter({ hasText: `"${t.title}"` }).first()
    .locator('.monaco-button').filter({ hasText: new RegExp(`^\\s*${label}\\s*$`) }).first().click({ timeout: 5000 });
  /* Agent Plus's Conversations entry lists the conversations waiting for the user to approve something or answer last
     in its hover, under this heading. */
  const WAITS_HEAD = 'Waiting for you to approve something or answer:';
  /* What Agent Plus's status bar entry counts in the window of `p`, or null while it counts none. `n` is the number of
     conversations it says need the user, read from its text ("2 conversations need you") whichever group of its hover
     lists each one. `waits` is how many of them the hover lists under WAITS_HEAD, those waiting for an approval or an
     answer besides their plan's questions: Agent Plus lists a conversation that waits only on its plan's questions
     under another heading. VS Code puts the entry's hover after its text in the entry's aria-label, one line for each
     conversation, with "and N more" after the tenth. */
  const needCount = (p = page) => p.evaluate((head) => {
    const e = [...document.querySelectorAll('.statusbar-item')].find((x) => /agentPlus\.conversations$/.test(x.id) && x.offsetParent);
    const text = e ? e.innerText.trim() : '', label = (e && e.getAttribute('aria-label')) || '';
    const total = /(\d+) conversations? needs? you/.exec(text);
    if (!total || !Number(total[1])) return null;
    const at = label.indexOf(head);
    const lines = at < 0 ? [] : label.slice(at + head.length).split('\n').map((l) => l.trim()).filter(Boolean);
    const end = lines.findIndex((l) => /:$/.test(l));
    const group = end < 0 ? lines : lines.slice(0, end);
    const more = /^and (\d+) more$/.exec(group[group.length - 1] || '');
    const waits = more ? group.length - 1 + Number(more[1]) : group.length;
    return { n: Number(total[1]), waits, text, label };
  }, WAITS_HEAD).catch(() => undefined);
  /* Not `n`: the entry's total counts a conversation's plan questions whether or not the conversation waits. */
  const notWaiting = (c) => !c || !c.waits;
  /* The status bar entry needCount reads. */
  const needEntry = async (p = page) => p.locator('.statusbar-item[id$="agentPlus.conversations"]').first();
  /* What Agent Plus's windows wrote of conversation `id` to the folder they share (its src/attention.js): its activity,
     whether its reply is unread, and whether a window that has the focus shows it in front. */
  const attentionOf = (id) => {
    const dir = path.join(profile.home, '.agent-work-plan', 'attention');
    let names = [];
    try { names = fs.readdirSync(dir).filter((n) => n.endsWith('.json')); } catch (_) { return null; }
    const out = { activity: '', unseen: false, front: false };
    for (const n of names) {
      let d = null;
      try { d = JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')); } catch (_) { continue; }
      const it = (d.items || []).find((x) => x.sessionId === id);
      if (it) { out.activity = out.activity === 'waiting' ? 'waiting' : it.activity; out.unseen = out.unseen || !!it.unseen; }
      if ((d.front || []).some((p) => p[1] === id)) out.front = true;
    }
    return out;
  };
  /* Records every change of attentionOf(`id`), with the time since recording started; stop() returns the records. */
  const attentionTimeline = (id) => {
    const t0 = Date.now(), seen = [];
    let last = '';
    const timer = setInterval(() => {
      const a = attentionOf(id), k = JSON.stringify(a);
      if (k !== last) { last = k; seen.push([Date.now() - t0, a]); }
    }, 250);
    return () => { clearInterval(timer); return seen; };
  };
  /* What the page's own functions make of the agents button now, whatever the button last drew. */
  const footerNow = (frame = conv) => frame.evaluate(() => ({ dot: typeof window.__ccpAgentsDot === 'function' ? window.__ccpAgentsDot('idle') : null,
    label: typeof window.__ccpAgentsLabel === 'function' ? window.__ccpAgentsLabel('0 agents', 0) : null })).catch(() => null);
  /* How long Agent Plus can take to see a conversation's new activity: it lists every source at least once a refresh
     (REFRESH_MS in its src/views.js, 30 s), and this extension's list waits on `claude agents --json`, read again
     after 30 s (src/claude-source.js). Two refreshes. */
  const SEEN_MS = 60000;
  /* The delay before Agent Plus shows a notice after it sees the change behind it, read from the copy this run
     installed: it gathers changes for BATCH_MS, and holds back the notice of an unread reply until the reply has stayed
     unread for STABLE_MS. */
  const noticeDelay = (() => {
    try {
      const dir = fs.readdirSync(profile.exts).find((n) => n.startsWith('xnervwang.agent-plus-'));
      const a = require(path.join(profile.exts, dir, 'src', 'attention.js'));
      return { waiting: a.BATCH_MS, finished: a.STABLE_MS + a.BATCH_MS };
    } catch (_) { return { waiting: 2000, finished: 7000 }; }
  })();
  /* The notices about `t` that appear, as toasts or in the list, within the time Agent Plus takes to show one of
     `kind`. Call it only after something shows that Agent Plus has seen the state the notice would report. */
  const noticesWithin = async (t, kind = 'waiting', p = page, folder) => {
    let n = null;
    await until(async () => { n = await noticeOf(t, p); return !!n; }, (noticeDelay[kind] || 7000) + 2500, 250);
    return n ? [n] : (await listedNotices(p, folder)).filter(about(t));
  };
  const visibleNativeMenu = () => page.evaluate(() => !![...document.querySelectorAll('.context-view .monaco-menu, .monaco-menu-container')].find((e) => e.offsetParent));
  const auxiliaryVisible = () => page.evaluate(() => {
    const part = document.getElementById('workbench.parts.auxiliarybar');
    return !!(part && part.offsetWidth > 0 && part.offsetHeight > 0);
  });
  /* VS Code's modal dialog, drawn in the page with window.dialogStyle "custom". */
  const dialog = () => page.evaluate(() => {
    const d = [...document.querySelectorAll('.monaco-dialog-box')].find((e) => e.offsetParent);
    return d ? { text: d.innerText, buttons: [...d.querySelectorAll('.monaco-button')].map((b) => b.innerText.trim()).filter(Boolean) } : null;
  });
  const answerDialog = async (label) => {
    await page.locator('.monaco-dialog-box .monaco-button').filter({ hasText: label }).first().click();
    return until(async () => !(await dialog()), 5000, 200);
  };

  /* A frame of the window's webviews in which `test` (a function of document) is true, leaving out those in `skip` (a Set
     of frames). Opening a tab again can leave the conversation's earlier page in place, still running but not drawn,
     where a click never happens, so of several such frames one that draws is taken. */
  const draws = (f) => Promise.race([f.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(true)))).catch(() => false),
    new Promise((r) => setTimeout(() => r(false), 300))]);
  const frameWhere = async (test, ms, arg, skip) => until(async () => {
    let first = null;
    for (const f of page.frames()) {
      if (skip && skip.has(f)) continue;
      let yes = false;
      try { yes = !!await f.evaluate(test, arg); } catch (_) { /* not ready, or gone */ }
      if (!yes) continue;
      if (await draws(f)) return f;
      first = first || f;
    }
    return first;
  }, ms, 500);
  /* The crop of `box` (in the window's CSS pixels) as a PNG, with each of its four edges rounded to the nearest pixel, as
     the page itself snaps them: a size such as 258.5 px rounded alone comes out as 258 in one run and 259 in the next. */
  const crop = (box) => {
    const x = Math.round(box.x), y = Math.round(box.y);
    return page.screenshot({ animations: 'disabled', clip: { x, y, width: Math.round(box.x + box.width) - x, height: Math.round(box.y + box.height) - y } });
  };
  /* Resolves once `loc` has stopped changing: its animations have finished and two readings of its box agree. */
  const still = async (loc) => {
    let last = '';
    return until(async () => {
      const busy = await loc.evaluate((e) => e.getAnimations({ subtree: true }).some((a) => a.playState === 'running'));
      const box = JSON.stringify(await loc.boundingBox());
      const same = !busy && box === last;
      last = box;
      return same;
    }, 3000, 100);
  };
  /* Compares the crop of `loc` once it is still, with `masks` (boxes in the window's pixels) left out. */
  const compareAt = async (name, loc, { masks = [], pad = 0 } = {}) => {
    await still(loc);
    /* Agent Plus's first-install token mode notice stays at the bottom right until it is answered, over the footer. */
    await exec('notifications.hideToasts');
    /* A box the page redraws, such as the information box, is briefly without its rows. */
    const b = await until(() => loc.boundingBox().catch(() => null), 3000, 100);
    if (!b) { check(false, `${name} can be cropped`, 'the element has no box'); return; }
    const box = { x: b.x - pad, y: b.y - pad, width: b.width + 2 * pad, height: b.height + 2 * pad };
    base.compare(name, await crop(box), { masks: within(box, masks) });
  };
  /* Rectangles of `boxes` relative to `outer`, for the masks of a crop. */
  const within = (outer, boxes) => boxes.filter(Boolean).map((b) => ({ x: Math.floor(b.x - Math.round(outer.x)), y: Math.floor(b.y - Math.round(outer.y)),
    w: Math.ceil(b.width) + 1, h: Math.ceil(b.height) + 1 }));
  /* How many pixels of each dot colour a PNG holds. */
  const dotColours = (png) => {
    const img = pixels.decode(png);
    const count = {};
    for (const [k, c] of Object.entries(DOTS)) {
      let n = 0;
      for (let i = 0; i < img.data.length; i += 4) {
        if (Math.abs(img.data[i] - c[0]) <= 24 && Math.abs(img.data[i + 1] - c[1]) <= 24 && Math.abs(img.data[i + 2] - c[2]) <= 24) n++;
      }
      count[k] = n;
    }
    return count;
  };
  /* The green dot in a PNG: the box its pixels span, and the share of the pixels round the box's middle that are green,
     all of them for a filled dot and none for a ring; null when there are too few green pixels to be a dot. */
  const dotShape = (png) => {
    const img = pixels.decode(png), c = DOTS.running;
    const green = (x, y) => { const i = (y * img.width + x) * 4; return [0, 1, 2].every((k) => Math.abs(img.data[i + k] - c[k]) <= 24); };
    let x0 = img.width, y0 = img.height, x1 = -1, y1 = -1, n = 0;
    for (let y = 0; y < img.height; y++) {
      for (let x = 0; x < img.width; x++) if (green(x, y)) { n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    }
    if (n < 6) return null;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, r = Math.max(0.75, (x1 - x0 + 1) / 4);
    let inner = 0, hit = 0;
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
        inner++;
        if (green(x, y)) hit++;
      }
    }
    return { width: x1 - x0 + 1, height: y1 - y0 + 1, pixels: n, middle: inner ? Math.round((hit / inner) * 100) / 100 : 0 };
  };
  const filled = (shape) => !!shape && shape.middle >= 0.75;
  const ringed = (shape) => !!shape && shape.middle <= 0.25;
  /* The crop of the logo on the tab whose label starts with `label`, how many pixels of each dot colour it holds, and the
     shape of its green dot, or null if the tab bar does not show that tab. */
  const tabLogo = async (label) => {
    const tab = page.locator('.tabs-container .tab').filter({ hasText: label.slice(0, 16) }).first();
    const box = await tab.boundingBox().catch(() => null);
    const bar = await page.locator('.editor-group-container:has(.tabs-container .tab) .tabs-and-actions-container').filter({ has: tab }).first()
      .boundingBox().catch(() => null);
    if (!box || !bar || box.x < bar.x || box.x + 40 > bar.x + bar.width) return null;
    const area = { x: box.x + 4, y: box.y + 4, width: 24, height: box.height - 8 };
    const png = await crop(area);
    return { count: Object.assign(dotColours(png), { shape: dotShape(png) }), png };
  };
  const dotsOn = async (label) => { const l = await tabLogo(label); return l && l.count; };
  /* The hover label this extension draws in `frame` while the pointer rests on `loc`, as { text, box }. */
  const labelOf = async (frame, loc) => {
    await exec('notifications.hideToasts');
    await page.mouse.move(5, 5);
    await sleep(200);
    await loc.hover();
    const got = await until(() => frame.evaluate(() => {
      const b = document.querySelector('[data-ccp-label="1"]');
      return b && b.innerText.trim() ? b.innerText.trim() : '';
    }), 3000, 100);
    const box = got ? await frame.locator('[data-ccp-label="1"]').first().boundingBox() : null;
    const png = box ? await crop(box) : null;
    await page.mouse.move(5, 5);
    await sleep(200);
    return { text: got || '', box, png };
  };

  /* ── Agent Plus's session list, where this extension lists Claude Code's conversations (src/claude-session-list.js) ── */
  let sl = null;
  const showSl = async () => {
    await exec('workbench.view.extension.agentPlusSessions');
    sl = await frameWhere(() => !!document.querySelector('.sl-root .sl-new'), 30000);
    if (!sl) throw new Error('Agent Plus\'s session list did not open');
    return sl;
  };
  /* Agent Plus starts Account & usage collapsed, and keeps it as the user leaves it; opens it in the list's page `frame`. */
  const openAccount = async (frame) => {
    const open = () => frame.evaluate(() => { const a = document.querySelector('.sl-section[data-key="account"]'); return a ? a.classList.contains('sl-open') : null; }).catch(() => null);
    if (await open() === false) await frame.locator('.sl-section[data-key="account"] .sl-head').first().click();
    return until(async () => (await open()) === true, 5000, 200);
  };
  /* Every row as the list draws it: its section, title, dot, stripe, envelope and crown. A page a reload or another
     view replaced is found again. */
  const readSl = () => sl.evaluate(() => [...document.querySelectorAll('.sl-row')].map((r) => ({
    title: r.querySelector('.sl-title').textContent, section: (r.closest('.sl-section') || { dataset: {} }).dataset.key,
    dot: r.dataset.dot, stripe: r.dataset.stripe, dim: r.classList.contains('sl-elsewhere'),
    unread: !!r.querySelector('.sl-unread svg'), crown: !!r.querySelector('.sl-crown'), shown: !!r.offsetParent })));
  const slRows = async () => {
    try { if (sl) return await readSl(); } catch (_) { /* found again below */ }
    await showSl();
    return readSl();
  };
  /* A conversation's row, skipping Recently closed, where the conversation can appear a second time. */
  const slFind = (rows, t) => (rows || []).find((r) => r.title === t.title && r.section !== 'closed');
  const slRow = async (t) => slFind(await slRows().catch(() => null), t) || null;
  const slRowAt = (t) => sl.locator('.sl-section:not([data-key="closed"]) .sl-row').filter({ has: sl.locator('.sl-title', { hasText: t.title }) }).first();
  const slHoverText = () => sl.evaluate(() => { const h = document.querySelector('.sl-hover'); return h && !h.classList.contains('sl-hidden') ? h.textContent : ''; });
  /* A conversation's rows, found by the session id in each row's key, which does not change with the title: each with
     its section, title, stripe and whether it is dimmed. */
  const slRowsOf = async (id) => {
    await slRows().catch(() => null);
    return sl.evaluate((id) => [...document.querySelectorAll('.sl-row')].filter((r) => (r.dataset.key || '').includes(`"${id}"`))
      .map((r) => ({ section: (r.closest('.sl-section') || { dataset: {} }).dataset.key, title: r.querySelector('.sl-title').textContent,
        stripe: r.dataset.stripe, dim: r.classList.contains('sl-elsewhere') })), id).catch(() => []);
  };
  /* Closes the Claude Code tab whose label is the start of `title`; false when there is none. */
  const closeTabTitled = (title) => call(`const t = vscode.window.tabGroups.all.flatMap((g) => g.tabs).find((x) => x.input && x.input.viewType === ${JSON.stringify(PANEL_VIEW)}
    && x.label && arg.startsWith(x.label.replace(${TRAILING_MARKS}, '').replace(/…$/, '')) && x.label.replace(${TRAILING_MARKS}, '').length >= 12); if (t) await vscode.window.tabGroups.close(t); return !!t;`, title);
  const slMenu = () => until(() => sl.evaluate(() => {
    const b = document.querySelector('.sl-ctx:not(.sl-ctx-sub)');
    return b ? [...b.querySelectorAll('.sl-ctx-item')].map((x) => x.textContent.replace('\u203a', '').replace('\u2713', '').trim()) : null;
  }), 5000, 200);
  const slItem = (label) => sl.locator('.sl-ctx:not(.sl-ctx-sub) .sl-ctx-item').filter({ hasText: label }).first();
  /* Clicks the item `label` of the open row menu. In a narrow list Agent Plus opens a submenu as soon as the pointer rests
     on its item, and the submenu covers the right part of the items below, so the item is pointed at near its left end. */
  const slChoose = async (label, timeout) => {
    const item = slItem(label);
    await item.hover({ position: { x: 6, y: 6 } }).catch(() => {});
    await until(() => sl.evaluate(() => !document.querySelector('.sl-ctx-sub')), 2000, 100);
    await item.click({ position: { x: 6, y: 6 }, timeout });
  };
  /* Right-clicks `t`'s row and clicks the item `label` of its menu. A Claude Code page that finishes loading takes the
     focus, and Agent Plus closes the menu when its page loses it, so a menu that is gone before its item is clicked is
     opened again, at most twice. */
  const slPick = async (t, label) => {
    let last = null;
    for (let n = 1; n <= 3; n++) {
      await page.keyboard.press('Escape');
      try { await slRowAt(t).click({ button: 'right', timeout: 10000 }); } catch (e) { last = e; continue; }
      const m = await slMenu();
      if (m && !m.includes(label)) throw new Error(`the row's menu had no ${label}: ${JSON.stringify(m)}`);
      if (!m) { last = new Error(`the row's menu did not open, or closed at once (right-click ${n})`); continue; }
      try { await slChoose(label, 5000); return n; } catch (e) {
        if (await slItem(label).count().catch(() => 0)) throw e;
        last = e;
      }
    }
    throw last;
  };

  /* ── the session list, Claude Code's own webview ── */
  let list = null;
  /* A conversation's row in Claude Code's own list, found by the end of its element id. */
  const row = (t) => list.locator(`[class*="sessionItem_"][id$="${t.id}"]`).first();
  const openList = async () => {
    await exec('workbench.view.extension.claude-sessions-sidebar');
    list = await frameWhere(() => !!document.querySelector('[class*="sessionItem_"]'), 60000);
    return list;
  };
  /* A conversation's dot in Agent Plus's list, counted the way the tab's dot is counted (dotColours): a turn running or
     background work as green, a question asked or a dialog waiting as red. Null with no such row. */
  const DOT_COUNTS = { green: { running: 9 }, greenRing: { running: 9, ring: true }, red: { waiting: 9 }, redRing: { waiting: 9, ring: true }, blue: { blue: 9 }, none: {} };
  const listDot = async (t) => {
    const r = await slRow(t).catch(() => null);
    return r ? Object.assign({ running: 0, waiting: 0, blue: 0, dot: r.dot }, DOT_COUNTS[r.dot] || {}) : null;
  };
  /* The same dot as a state: { state: 'running' | 'waiting' | '', ring }; null with no such row. */
  const listDotState = async (t) => {
    const d = await listDot(t);
    if (!d) return null;
    return { state: d.running ? 'running' : d.waiting ? 'waiting' : '', ring: !!d.ring };
  };
  /* A conversation's row in Agent Plus's list; envelopeBetween() says whether it shows the unread envelope. */
  const rowParts = (t) => slRow(t).catch(() => null);
  const envelopeBetween = (p) => !!p && p.unread;
  /* ── the conversation's page ── */
  let conv = null;
  /* A conversation's page, by its first message; or, once a long conversation's page stops rendering its first
     messages, by the session id in the page's address once the page has drawn at least one of the user's messages and
     its message box is on screen: a page that VS Code keeps hidden after its tab closes has the same address and draws
     nothing. A page whose address names another session is never taken: a supervisor's page can quote this conversation's first
     message in a notice. */
  const conversation = (t, ms = 90000) => frameWhere((q) => {
    const named = new URLSearchParams(location.search).get('session');
    if (named && named !== q.id) return false;
    const users = document.querySelectorAll('[class*="userMessage_"]:not([data-pinned-line])').length;
    if (users >= q.n && document.body.innerText.includes(q.ask)) return true;
    const box = document.querySelector('[contenteditable][role="textbox"]'), r = box && box.getBoundingClientRect();
    return users >= 1 && !!r && r.width > 0 && r.height > 0 && new URLSearchParams(location.search).get('session') === q.id;
  }, ms, { n: t.turns.length, ask: t.turns[0][0], id: t.id });
  /* The stamps as they read: the word joiners the page puts after each hyphen show nothing. */
  const stampsIn = (frame) => frame.evaluate(() => {
    const of = (sel) => [...document.querySelectorAll(sel)].map((m) => {
      const s = m.hasAttribute('data-ccp-ts') ? m : m.querySelector('[data-ccp-ts]');
      return s ? s.getAttribute('data-ccp-ts').replace(/\u2060/g, '') : null;
    });
    return { user: of('[class*="userMessage_"]:not([data-pinned-line])'), reply: of('[data-testid="assistant-message"]'), all: document.querySelectorAll('[data-ccp-ts]').length };
  });
  /* Reads the footer's agents button: the state and colour of its dot, and its label. */
  const GREEN = `rgb(${DOTS.running.join(', ')})`;
  const footer = (frame = conv) => frame.evaluate(() => {
    const b = document.querySelector('button[data-agents-dot]');
    if (!b) return null;
    const dot = b.querySelector('[data-status-dot]');
    return { dot: b.getAttribute('data-agents-dot'), label: b.getAttribute('aria-label') || '', colour: dot ? getComputedStyle(dot).backgroundColor : '' };
  });
  /* The text of the agent map once open, and the dot of the conversation's own row in it. */
  const mapState = (frame = conv) => frame.evaluate(() => {
    const own = document.querySelector('[class*="rowMain_"] [data-status-dot]'), s = own && getComputedStyle(own);
    return { text: document.body.innerText.slice(-3000), own: own ? { state: own.getAttribute('data-status-dot'),
      ring: /statusDotElsewhere/.test(own.className), border: s.borderTopColor, background: s.backgroundColor } : null };
  });
  /* Opens the agent map from the footer's button, returns what `read` finds in it, and closes the map. */
  const inMap = async (read, frame = conv) => {
    await frame.locator('button[data-agents-dot]').first().click({ timeout: 5000 });
    const got = await until(async () => { const m = await mapState(frame); return read(m) || null; }, 10000, 500);
    const last = got || await mapState(frame);
    await page.keyboard.press('Escape');
    await sleep(500);
    return { got, last };
  };

  /* The agent map's look while it is open (src/page/82-scheduled-tasks.js): its headings, this page's and the two of
     Claude Code's that get theirs from attributes, each with what it reads, its count and how it is drawn; this page's
     cards, each with its dot and its two lines; and Claude Code's own rows. null while no map is open. */
  const mapLook = (frame = conv) => frame.evaluate(() => {
    const dialog = [...document.querySelectorAll('[role="dialog"]')].find((d) => [...d.querySelectorAll('h3')].some((h) => h.textContent.trim() === 'Agent map'));
    if (!dialog) return null;
    const px = (v) => parseFloat(v) || 0;
    const rect = (e) => { const r = e.getBoundingClientRect(); return { top: Math.round(r.top), left: Math.round(r.left), width: Math.round(r.width), height: Math.round(r.height) }; };
    const shown = (e) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).display !== 'none';
    const oneLine = (e) => shown(e) && !!e.textContent.trim() && rect(e).height > 0 && rect(e).height < 2 * px(getComputedStyle(e).fontSize);
    const heads = [...dialog.querySelectorAll('.ccp-map-head, [data-ccp-map-cc]')].filter(shown).map((e) => {
      const theirs = e.hasAttribute('data-ccp-map-cc');
      const label = theirs ? getComputedStyle(e, '::before') : getComputedStyle(e.querySelector('.ccp-map-label') || e);
      return { theirs, me: e.hasAttribute('data-ccp-map-me'), label: theirs ? e.getAttribute('data-ccp-map-cc') : (e.getAttribute('data-ccp-map-head') || e.textContent.trim()),
        count: theirs ? e.getAttribute('data-ccp-map-count') : ((e.querySelector('.ccp-map-count') || {}).textContent || null),
        size: px(label.fontSize), weight: Number(label.fontWeight) || 400, upper: label.textTransform === 'uppercase',
        border: px(getComputedStyle(e).borderTopWidth), hint: e.getAttribute('aria-label') || '', words: e.textContent.replace(/\s+/g, ' ').trim(), ...rect(e) };
    }).sort((x, y) => x.top - y.top);
    const cards = [...dialog.querySelectorAll('.ccp-map-card')].map((c) => {
      const dot = c.querySelector('[data-ccp-map-dot]'), title = c.querySelector('.ccp-map-text'), meta = c.querySelector('.ccp-map-meta');
      const d = dot && rect(dot);
      return { kind: c.getAttribute('data-ccp-map-card'), parts: c.children.length, title: title ? title.textContent : '', meta: meta ? meta.textContent : '',
        dot: !!dot && d.width === 8 && d.height === 8 && getComputedStyle(dot).backgroundColor !== 'rgba(0, 0, 0, 0)' ? dot.getAttribute('data-ccp-map-dot') : null,
        lines: oneLine(title) && oneLine(meta), size: title ? px(getComputedStyle(title).fontSize) : 0, hint: c.getAttribute('aria-label') || '', ...rect(c) };
    }).sort((x, y) => x.top - y.top);
    const main = dialog.querySelector('[class*="rowMain_"]');
    const content = dialog.querySelector('[class*="content_"]');
    return { heads, cards, main: shown(main) ? rect(main) : null,
      rows: [...dialog.querySelectorAll('button[class*="row_"]')].filter(shown).map((r) => ({ text: r.textContent.trim().slice(0, 80), ...rect(r) })),
      hiddenZero: [...dialog.querySelectorAll('[data-ccp-map-cc][data-ccp-map-count="0"]')].every((e) => !shown(e)),
      /* In the new look, Claude Code writes this sentence instead of "0 agents" when there are no agents or tasks. */
      emptySaid: [...dialog.querySelectorAll('[class*="subtitle_"]')].some((e) => shown(e) && e.textContent.trim() === 'Agents and tasks show here while they run.'),
      sideways: content ? content.scrollWidth - content.clientWidth : null };
  });
  /* The section headed `label` in a map read by mapLook, with the cards under it, or null. Cards come in the order of
     their sections, so those under a heading are the ones between it and the next one. */
  const mapSection = (look, label) => {
    if (!look) return null;
    const at = look.heads.findIndex((x) => x.label === label);
    if (at < 0) return null;
    const head = look.heads[at], next = look.heads[at + 1];
    return { head, cards: look.cards.filter((c) => c.top > head.top && (!next || c.top < next.top)) };
  };
  /* Every card of this page in Claude Code's form: a dot, a title line and a line under it. */
  const cardsInForm = (look) => !!look && look.cards.length > 0 && look.cards.every((c) => c.parts === 2 && !!c.dot && c.lines);

  /* The pages that drew this extension's warning that the panel's messages are no longer found (src/page/90-self-check.js).
     Once drawn it stays in the page, hidden or not, so every page of every window is looked at every few seconds. */
  const warned = new Map();
  let warnBusy = false;
  const warnWatch = setInterval(async () => {
    if (warnBusy) return;
    warnBusy = true;
    try {
      for (const p of w.browser.contexts().flatMap((c) => c.pages())) {
        for (const f of p.frames()) {
          const said = await f.evaluate(() => {
            const e = document.getElementById('ccp-warn');
            return e ? `${e.style.display === 'none' ? 'drawn, now hidden' : 'showing'}: ${(document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 80)}` : null;
          }).catch(() => null);
          if (said && !warned.has(f.url())) warned.set(f.url(), said);
        }
      }
    } finally { warnBusy = false; }
  }, 5000);

  try {
    await w.hostUp();

    await step('the patch', async () => {
      const st = await until(async () => { const s = await patchState(); return s && s.targets.length === 3 && s.targets.every(([, x]) => x === 'patched') && s; }, 120000, 1000);
      check(!!st, 'Claude Code Plus patches Claude Code\'s panel, its host and its manifest on the first start', await patchState());
      const toast = await until(async () => (await toasts()).find((t) => RELOAD.test(t)) || '', 30000, 500);
      check(!!toast, 'and VS Code shows its prompt to reload the window', toast || await toasts());
      /* Shown as the extension starts, before any panel has reported the reader's zone. */
      const timed = (await rawToasts()).find((t) => RELOAD.test(untimed(t))) || '';
      const at = timeOf(timed);
      check(!!at && lately(at.time) && /^\[\d\d:\d\d( [^\]\s]+)?\] /.test(timed),
        'it starts with the time it was shown in brackets, [HH:MM], or [HH:MM ZONE] while no panel has said the reader\'s zone', timed || await rawToasts());
      const actions = await page.evaluate(() => {
        const n = [...document.querySelectorAll('.notification-list-item')].find((e) => /Claude Code Plus is installed/.test(e.innerText));
        return n ? [...n.querySelectorAll('.monaco-button')].map((b) => b.innerText.trim()).filter(Boolean) : null;
      });
      check(!!actions && actions.includes('Reload Window'), 'with a Reload Window button on it', actions);
      await shot('patched-reload-prompt');
      await openNotes();
      await until(async () => (await claudeButtons()).length > 0, 15000);
      const before = await claudeButtons();
      check(before.length === 1 && before[0] === CLAUDE_BUTTON, 'the tab bar has one Claude button, Claude Code\'s own', before);
      const hover = before.length ? await hoverText(claudeButton()) : '';
      check(hover.startsWith(CLAUDE_BUTTON), `and its hover reads "${CLAUDE_BUTTON}"`, hover);
      await shot('tab-bar-before-reload');
    });

    await step('the reload', async () => {
      await exec('notifications.clearAll');
      await w.reload();
      const st = await until(async () => { const s = await patchState(); return s && s.active && s; }, 60000, 1000);
      check(!!st && st.targets.every(([, x]) => x === 'patched'), 'after the reload the extension is active and the three files are still patched', st);
      await sleep(3000);
      const again = (await toasts()).filter((t) => RELOAD.test(t));
      check(!again.length, 'and VS Code does not ask for a reload again', again);
      /* Claude Code opens itself in the secondary sidebar on its first start; the editor area is wanted whole. */
      await exec('workbench.action.closeAuxiliaryBar');
      await exec('workbench.action.closeAllEditors');
      await openNotes();
      const after = await until(async () => { const b = await claudeButtons(); return b.length ? b : null; }, 15000, 500);
      check(!!after && after.length === 1 && after[0] === CLAUDE_BUTTON, 'after the reload the tab bar still has one Claude button, Claude Code\'s own', after);
      await shot('reloaded');
    });

    /* One group of edits stopped, as when Claude Code changes the code its edits anchor on (src/edit-groups.js). */
    await step('a group of edits stopped', async () => {
      const repatch = (group) => call(`
        const mine = vscode.extensions.getExtension('xnervwang.claude-code-plus'), cc = vscode.extensions.getExtension('anthropic.claude-code');
        const A = require(require('path').join(mine.extensionPath, 'src', 'adapters'));
        if (arg) process.env.CLAUDE_CODE_PLUS_TEST_STOP_GROUP = arg; else delete process.env.CLAUDE_CODE_PLUS_TEST_STOP_GROUP;
        try {
          for (const a of A) a.restore(cc.extensionPath);
          return A.map((a) => [a.name, a.apply(cc.extensionPath).message]);
        } finally { delete process.env.CLAUDE_CODE_PLUS_TEST_STOP_GROUP; }`, group);
      const stoppedNow = () => call(`
        const mine = vscode.extensions.getExtension('xnervwang.claude-code-plus'), cc = vscode.extensions.getExtension('anthropic.claude-code');
        return require(require('path').join(mine.extensionPath, 'src', 'webview')).stoppedOf(cc.extensionPath);`);
      const reloaded = async () => {
        await exec('notifications.clearAll');
        await w.reload();
        return until(async () => { const s = await patchState(); return s && s.active && s.targets.every(([, x]) => x === 'patched') && s; }, 60000, 1000);
      };
      try {
        const made = await repatch('links');
        check(!!made && made.every(([, m]) => m === 'patched'), 'with every edit of the group "links" set to match nothing, the panel, host and manifest are patched again', made);
        const st = await reloaded();
        const left = await stoppedNow();
        check(!!st && JSON.stringify(left) === '["links"]', 'after the reload the three files are patched and the panel\'s patch names "links" as left out', { st, left });
        const said = await until(async () => (await toasts()).find((t) => /does not fully support Claude Code .* these additions are paused: links to other conversations\. The rest works as usual\./.test(t)) || '', 30000, 500);
        check(!!said, 'the notice names the paused additions and says the rest works as usual', { said, toasts: await toasts() });
        await exec('claude-vscode.editor.open', threads[0].id);
        const frame = await conversation(threads[0], 60000);
        const page = frame ? await until(() => frame.evaluate(() => {
          const css = getComputedStyle(document.documentElement);
          return { links: css.getPropertyValue('--ccp-off-conversationLinks').trim(), stopped: css.getPropertyValue('--ccp-stopped').trim(),
            stamps: document.querySelectorAll('[data-message-stamp]').length };
        }).then((x) => (x.stopped && x.stamps ? x : null)), 30000, 500) : null;
        check(!!page && page.links === '1' && /links to other conversations/.test(page.stopped) && page.stamps > 0,
          'in the panel the links switch is off and the stopped group is named, while the times are still drawn', page);
        await shot('group-stopped');
      } finally {
        // The next steps open the conversation themselves; left open here, it would come back as a restored tab.
        await exec('workbench.action.closeAllEditors').catch(() => {});
        const back = await repatch(null);
        const st = await reloaded();
        // The window as the reload step leaves it.
        await exec('workbench.action.closeAuxiliaryBar').catch(() => {});
        await exec('workbench.action.closeAllEditors').catch(() => {});
        await openNotes().catch(() => {});
        check(!!st && back.every(([, m]) => m === 'patched') && JSON.stringify(await stoppedNow()) === '[]', 'patched again without it, nothing is left out', { back, st });
      }
    });

    await step('session list', async () => {
      check(!!await openList(), 'Claude Code\'s session list opens');
      if (!list) return;
      const listed = await until(async () => {
        const got = await list.evaluate(() => [...document.querySelectorAll('[class*="sessionItem_"] span[class*="sessionName_"]')].map((e) => e.textContent.trim()));
        return threads.every((t) => got.includes(t.title)) && got;
      }, 30000, 500);
      check(!!listed, `it lists the ${threads.length} fake conversations by their titles`, listed || undefined);
      const ours = await list.evaluate(() => document.querySelectorAll('[data-ccp-pin], [data-ccp-section], [data-ccp-new-session], [data-ccp-envelope]').length);
      check(ours === 0, 'and this extension draws nothing in it; its additions are in Agent Plus\'s session list', ours);
      await page.mouse.move(5, 880);
      await sleep(300);
      await shot('session-list');

      /* The transcripts of a `claude --bg`, two `claude -p` runs (one run from a conversation in VS Code) and a daemon
         session that lib/fake-home.js wrote with the others. claudeCodePlus.hideBackgroundSessions, on by default,
         leaves all four out; turned off, without a reload, all but the daemon session are listed. */
      const titles = () => list.evaluate(() => [...document.querySelectorAll('[class*="sessionItem_"] span[class*="sessionName_"]')].map((e) => e.textContent.trim()));
      const backgroundShown = async () => { const got = await titles(); return background.filter((b) => got.includes(b.title)).map((b) => b.title); };
      const setHide = (v) => call(`await vscode.workspace.getConfiguration('claudeCodePlus').update('hideBackgroundSessions', arg === null ? undefined : arg,
        vscode.ConfigurationTarget.Global); return true;`, v);
      const listedWhenShown = background.filter((b) => b.listedWhenShown).map((b) => b.title);
      check(background.length === 4 && !(await backgroundShown()).length,
        'with claudeCodePlus.hideBackgroundSessions on, the list leaves out the claude --bg, claude -p and daemon sessions, '
        + 'including a claude -p run from a VS Code conversation', await backgroundShown());
      await setHide(false);
      try {
        const shown = await until(async () => { const b = await backgroundShown(); return listedWhenShown.every((x) => b.includes(x)) && b; }, 30000, 500);
        check(!!shown && JSON.stringify(shown.slice().sort()) === JSON.stringify(listedWhenShown.slice().sort()),
          'turned off, without a reload, the list shows the claude --bg and both claude -p sessions, and still not the daemon session', shown || await backgroundShown());
        await page.mouse.move(5, 880);
        await sleep(300);
        await shot('session-list-background-shown');
      } finally { await setHide(null); }
      const hiddenAgain = await until(async () => !(await backgroundShown()).length, 30000, 500);
      check(!!hiddenAgain, 'and turned back on, it leaves them out again', await backgroundShown());
    });

    /* claudeCodePlus.hideOfficialSessionList: Claude Code shows its session list in the Activity Bar while one context key
       is true, and the setting turns that key off (src/official-list.js). From 2.1.334 the view has a when clause only
       once this extension has patched Claude Code's package.json and the window has started again (src/manifest.js),
       which the reload step above does; without one the setting leaves the list shown. */
    await step('the official session list hidden', async () => {
      const setOwnList = (v) => call(`await vscode.workspace.getConfiguration('claudeCodePlus').update('hideOfficialSessionList', arg === null ? undefined : arg,
        vscode.ConfigurationTarget.Global); return true;`, v);
      const icons = () => page.evaluate(() => [...document.querySelectorAll('.part.activitybar .action-item .action-label')]
        .filter((a) => a.offsetParent && /^Claude Code\b/.test(a.getAttribute('aria-label') || '')).length);
      const before = await icons();
      check(before >= 1, 'with claudeCodePlus.hideOfficialSessionList off, Claude Code\'s session list has its icon in the Activity Bar', before);
      const gated = await call(`const p = (vscode.extensions.getExtension('anthropic.claude-code') || {}).packageJSON;
        const v = Object.values((p && p.contributes && p.contributes.views) || {}).flat().find((x) => x && x.id === 'claudeVSCodeSessionsList');
        return !!(v && typeof v.when === 'string' && /claude-vscode\.sessionsListEnabled|claudeCodePlus\.officialListHidden/.test(v.when));`);
      if (!gated) {
        await setOwnList(true);
        try {
          await sleep(3000);
          check((await icons()) === before, 'on a Claude Code whose list does not follow the context key, as from 2.1.334, turning it on leaves the list in the Activity Bar', await icons());
        } finally { await setOwnList(null); }
        return;
      }
      await setOwnList(true);
      try {
        const gone = await until(async () => (await icons()) === before - 1, 15000, 300);
        check(!!gone, 'turned on, Claude Code\'s session list leaves the Activity Bar without a reload', await icons());
        await shot('official-session-list-hidden');
      } finally { await setOwnList(null); }
      const back = await until(async () => (await icons()) === before, 15000, 300);
      check(!!back, 'and turned off again, it is back', await icons());
      /* Hiding the view disposed its page, so later steps use the new page the list opens. */
      list = null;
      await openList().catch(() => null);
      check(!!list, 'and its list opens again, with a new page', null);
    });

    const tab0 = threads[0];
    await step('a conversation in a tab', async () => {
      const before = await tabs();
      await showSl();
      await until(async () => !!(await slRow(tab0)), 30000, 500);
      await slRowAt(tab0).click();
      const opened = await until(async () => { const t = await claudeTabs(); return t.find((x) => x.active && titled(x.label, tab0.title)); }, 30000, 500);
      check(!!opened, 'a click on its row in Agent Plus\'s session list opens the conversation in an editor tab with its title', opened || await tabs());
      check(!await auxiliaryVisible(), 'and not in the sidebar', { before, after: await tabs() });
      conv = await conversation(tab0);
      check(!!conv, 'Claude Code draws every turn of the conversation in that tab');
      if (!conv) return;
      /* Claude Code's new look (claudeCode.newLook, body[data-look="new"]) draws a title row in a full editor tab. */
      const head = await conv.evaluate(() => ({ full: window.IS_FULL_EDITOR === true, titleRow: !!document.querySelector('[class*="titleGroup_"]'),
        newLook: document.body.getAttribute('data-look') === 'new' })).catch(() => null);
      check(!!head && head.full && head.titleRow === head.newLook,
        'it is a full editor tab, with a title row above the conversation only in Claude Code\'s new look', head);
      const st = await until(async () => { const s = await stampsIn(conv); return s.user.every(Boolean) && s.reply.every(Boolean) && s.user.length === tab0.turns.length && s; }, 20000, 500);
      const s = st || await stampsIn(conv);
      check(!!st && s.user.every((x) => new RegExp(`^${STAMP}$`).test(x)), 'each of your messages carries its time', s.user);
      /* Drawn as well as carried: the time is the ::before of the message's first line, which the new look styles too. */
      const drawn = await conv.evaluate(() => [...document.querySelectorAll('[class*="userMessage_"]:not([data-pinned-line]) [data-ccp-ts]')].map((e) => {
        const b = getComputedStyle(e, '::before');
        return b.display !== 'none' && !/^(none|normal|""|'')$/.test(b.content) ? 'drawn' : `${b.display} ${b.content}`;
      }));
      check(drawn.length === tab0.turns.length && drawn.every((x) => x === 'drawn'), 'and the time is drawn in front of the message', drawn);
      check(!!st && s.reply.length === tab0.turns.length && s.reply.every((x) => new RegExp(`^${STAMP} {2}\\d+s(${SEP}ctx${NB}\\d+%)?(${SEP}cost${NB}\\$\\d+\\.\\d+)?${SEP}sonnet-5-5$`).test(x)),
        'each reply carries its time, how long it took and its model', s.reply);
      const newest = async () => { const r = (await stampsIn(conv)).reply; return r[r.length - 1] || ''; };
      const priced = await until(async () => { const x = await newest(); return new RegExp(`${SEP}cost${NB}\\$\\d+\\.\\d+${SEP}`).test(x) && x; }, 20000, 500);
      check(!!priced, 'and the newest one shows the cost recorded when its conversation last ended', priced || await newest());
      const edges = await conv.evaluate(() => [...document.querySelectorAll('[class*="userMessage_"]:not([data-pinned-line])')].map((e) => getComputedStyle(e).borderLeftWidth));
      check(edges.length === tab0.turns.length && edges.every((x) => x === '3px'), 'your messages have the bar down their left edge', edges);
      await shot('conversation-tab');

      const here = await until(async () => { const r = await slRow(tab0); return r && r.stripe === 'here' && r; }, 15000, 500);
      check(!!here, 'and its row in Agent Plus\'s session list has the solid stripe of a conversation open in this window', here || await slRow(tab0));

      /* The rail and its list. */
      const rail = await conv.evaluate(() => {
        const r = document.getElementById('ccp-toc-rail');
        if (!r) return null;
        const b = r.getBoundingClientRect();
        return { display: r.style.display, parts: r.children.length, top: b.top, off: Math.abs(b.top + b.height / 2 - innerHeight / 2) };
      });
      check(!!rail && rail.display === 'flex' && rail.parts === 5, 'the rail is drawn at the right edge: to the top, up, the handle, down, to the bottom', rail);
      check(!!rail && Number.isInteger(rail.top) && rail.off <= 1, 'centred on a whole pixel, so its arrows are drawn sharp', rail);
      await page.mouse.move(5, 5);
      await sleep(300);
      if (rail) await compareAt('rail', conv.locator('#ccp-toc-rail'));
      const handle = await labelOf(conv, conv.locator('#ccp-toc-handle'));
      check(handle.text === LABELS.rail, 'resting on the handle says what it opens', handle.text);
      await conv.locator('#ccp-toc-handle').click();
      const frameBox = await (await conv.frameElement()).boundingBox();
      const toc = await until(() => conv.evaluate(() => {
        const p = document.getElementById('ccp-toc');
        if (!p || p.style.display !== 'block') return null;
        const rows = [...(p.children[1] || { children: [] }).children];
        return { filter: !!p.querySelector('input[placeholder="Filter your messages"]'), rows: rows.map((r) => r.textContent),
          times: rows.map((r) => {
            const t = r.firstElementChild;
            if (!t) return null;
            const b = t.getBoundingClientRect();
            return { x: b.left, y: b.top, width: b.width, height: b.height, end: Math.round(b.right) };
          }) };
      }), 5000, 200);
      const asked = tab0.turns.map(([q]) => (q.length > 44 ? q.slice(0, 44) + '\u2026' : q));
      check(!!toc && toc.filter && toc.rows.length === asked.length && toc.rows.every((r, i) => /^\d\d:\d\d:\d\d {2}/.test(r) && r.endsWith(asked[i])),
        'the handle opens the list of your messages, each with its time, under a filter box', toc && toc.rows);
      const ends = toc ? toc.times.map((b) => b && b.end) : [];
      check(ends.length > 1 && ends.every((x) => x && x === ends[0]), 'and the times are all one width, so every question starts at the same place', ends);
      await page.mouse.move(5, 5);
      await sleep(300);
      await shot('conversation-rail-list');
      if (toc) {
        const masks = toc.times.filter(Boolean).map((b) => ({ x: frameBox.x + b.x, y: frameBox.y + b.y, width: b.width, height: b.height }));
        await compareAt('rail-list', conv.locator('#ccp-toc'), { masks });
        /* A helper of the same name in another fragment would replace the one that draws this preview (see the
           duplicate-name check in check.js). */
        await conv.locator('#ccp-toc > div:nth-child(2) > div').first().hover();
        const full = await until(() => conv.evaluate(() => {
          const t = document.getElementById('ccp-toc-tip');
          return t && t.style.display === 'block' ? t.textContent : null;
        }), 3000, 200);
        check(!!full && full.endsWith(tab0.turns[0][0].slice(0, 220)), 'resting on a message in the list shows it in full', full);
        await page.mouse.move(5, 5);
        await sleep(300);
      }
      await conv.locator('#ccp-toc-handle').click();

      /* The footer's buttons. */
      const footer = await conv.evaluate(() => {
        const send = document.querySelector('button[type="submit"][data-permission-mode]');
        const mode = send && send.previousElementSibling;
        const kids = mode && mode.parentElement ? [...mode.parentElement.children] : [];
        const at = (sel) => kids.findIndex((k) => k.matches(sel));
        return { info: at('[data-ccp-info]'), focus: at('[data-ccp-focus-btn]'), mute: at('[data-ccp-mute]'), mode: kids.indexOf(mode) };
      });
      check(footer.info >= 0 && footer.focus >= 0 && footer.mute >= 0 && Math.max(footer.info, footer.focus, footer.mute) < footer.mode,
        'the information, Focus view and chime buttons are in the footer, left of the permission mode', footer);
      for (const [name, sel] of [['footer-info', '[data-ccp-info]'], ['footer-focus', '[data-ccp-focus-btn]'], ['footer-mute', '[data-ccp-mute]']]) {
        if (footer[name.slice(7)] >= 0) await compareAt(name, conv.locator(sel).first());
      }
      const hovers = {};
      for (const [k, sel] of [['info', '[data-ccp-info]'], ['focusOff', '[data-ccp-focus-btn]'], ['mute', '[data-ccp-mute]']]) {
        const l = await labelOf(conv, conv.locator(sel).first());
        hovers[k] = l.text;
        if (k === 'info' && l.png) base.compare('footer-info-label', l.png);
      }
      check(Object.entries(hovers).every(([k, v]) => v === LABELS[k]), 'resting on each of them shows what it does', hovers);
      await shot('conversation-footer-hover');

      /* Hovering the usage meter, exactly one box is visible at a time: the panel's own tooltip, and after two seconds the
         breakdown in its place. */
      const meter = conv.locator('button[class*="usageButtonV2"]').first();
      if (await meter.count()) {
        const boxesNow = () => conv.evaluate(() => [...document.querySelectorAll('[data-footer-overlay], #ccp-ctx')]
          .filter((e) => { const st = getComputedStyle(e), r = e.getBoundingClientRect(); return st.visibility !== 'hidden' && st.display !== 'none' && Number(st.opacity) > 0 && r.width > 0; })
          .map((e) => `${e.id || 'panel tooltip'}: ${String(e.textContent).slice(0, 80)}`));
        await meter.hover();
        await sleep(500);
        const soon = await boxesNow();
        await shot('conversation-meter-hover');
        await sleep(2600);
        const later = await boxesNow();
        await shot('conversation-meter-hover-later');
        check(soon.length === 1 && soon[0].indexOf('panel tooltip') === 0 && later.length === 1,
          'hovering the usage meter shows only the panel\'s tooltip at first, and one box after two seconds', { soon, later });
        const inside = await conv.evaluate(() => ['ccp-ctx'].map((id) => document.getElementById(id))
          .filter((e) => e && e.style.display === 'block').map((e) => { const r = e.getBoundingClientRect(); return { id: e.id, left: r.left, right: r.right, page: innerWidth }; }));
        check(inside.every((b) => b.left >= 0 && b.right <= b.page), 'and that box lies inside the page', inside);
        await page.mouse.move(5, 5);
        await sleep(300);
      } else note('no usage meter in this conversation\'s footer, so its hover was not looked at');

      await conv.locator('[data-ccp-info]').first().click();
      const info = await until(() => conv.evaluate(() => {
        const b = document.getElementById('ccp-info');
        return b && b.style.display === 'block' && Object.fromEntries([...b.children].map((r) => [r.children[0].textContent, r.children[1].textContent]));
      }), 5000, 200);
      /* Windows paths are compared without case: VS Code hands the folder over with its drive letter in lower case. */
      const samePath = (a, b) => (process.platform === 'win32' ? String(a).toLowerCase() === String(b).toLowerCase() : a === b);
      check(!!info && info.Session === tab0.id && samePath(info.Project, profile.folder)
        && samePath(info.Transcripts, `~/.claude/projects/${folderName(profile.folder)}`) && /^\d/.test(info['On disk'] || ''),
      'the information button opens the conversation\'s session id, folder, transcripts and their size', info);
      const fits = await conv.evaluate(() => { const r = document.getElementById('ccp-info').getBoundingClientRect(); return { left: r.left, right: r.right, page: innerWidth }; });
      check(fits.left >= 0 && fits.right <= fits.page, 'and the box lies inside the page', fits);
      await page.mouse.move(5, 5);
      await shot('conversation-info');
      if (info) await compareAt('info-session-row', conv.locator('#ccp-info > div').first());
      await conv.locator('[data-ccp-info]').first().click();
      check(!!await until(() => conv.evaluate(() => { const b = document.getElementById('ccp-info'); return !b || b.style.display === 'none'; }), 3000, 200),
        'and a second click closes it');

      const mute = conv.locator('[data-ccp-mute]').first();
      await mute.click();
      const muted = await until(() => mute.evaluate((e, want) => e.getAttribute('aria-label') === want && e.style.textDecoration === 'line-through'
        && { label: e.getAttribute('aria-label'), style: e.style.cssText }, LABELS.muted), 5000, 200);
      check(!!muted, 'the chime button mutes the chimes and is drawn struck through', muted || await mute.evaluate((e) => [e.getAttribute('aria-label'), e.style.cssText]));
      await page.mouse.move(5, 5);
      await sleep(300);
      if (muted) await compareAt('footer-mute-off', mute);
      await mute.click();
      check(!!await until(() => mute.evaluate((e, want) => e.getAttribute('aria-label') === want, LABELS.mute), 5000, 200), 'and a second click brings them back');

      const focus = conv.locator('[data-ccp-focus-btn]').first();
      await focus.click();
      const folded = await until(() => focus.evaluate((e, want) => e.getAttribute('data-ccp-fold') === 'folded' && e.getAttribute('aria-label') === want, LABELS.focusOn), 5000, 200);
      check(!!folded, 'the Focus view button turns Claude Code\'s Focus view on', await focus.evaluate((e) => [e.getAttribute('data-ccp-fold'), e.getAttribute('aria-label')]));
      await shot('conversation-focus-view');
      await focus.click();
      check(!!await until(() => focus.evaluate((e) => e.getAttribute('data-ccp-fold') === 'open'), 5000, 200), 'and off again');

      /* Turned off and on: the times go, Claude Code's own come back, and the other way round, without a reload. */
      const theirTimes = () => conv.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => !e.children.length
        && /^\d{1,2}:\d\d\s?(AM|PM)$/i.test((e.textContent || '').trim()) && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden').length);
      const edgesNow = () => conv.evaluate(() => [...document.querySelectorAll('[class*="userMessage_"]:not([data-pinned-line])')].map((e) => getComputedStyle(e).borderLeftWidth));
      check(await theirTimes() === 0, 'while it is on, Claude Code\'s own message times are hidden', await theirTimes());
      await exec('claudeCodePlus.disable');
      const gone = await until(async () => (await stampsIn(conv)).all === 0, 15000, 500);
      check(gone, 'turned off, the times leave the page without a reload', await stampsIn(conv));
      const own = await until(async () => { const n = await theirTimes(); return n >= tab0.turns.length * 2 && n; }, 10000, 500);
      check(!!own, 'and Claude Code\'s own message times show again', await theirTimes());
      const plain = await until(async () => { const x = await edgesNow(); return x.every((v) => v !== '3px') && x; }, 10000, 500);
      check(!!plain, 'and your messages lose the bar down their edge', await edgesNow());
      await shot('conversation-turned-off');
      await exec('claudeCodePlus.enable');
      const back = await until(async () => { const x = await stampsIn(conv); return x.user.every(Boolean) && x.reply.every(Boolean) && x; }, 15000, 500);
      check(!!back && await until(async () => await theirTimes() === 0, 10000, 500), 'turned back on, they are back, and Claude Code\'s are hidden again', await stampsIn(conv));
    });

    /* Agent Plus's session list (src/claude-session-list.js): the rows read from the transcripts, the one open in a tab
       here, the background runs left out, a terminal that has a conversation open read from Claude Code's own records,
       the question whether to hide Claude Code's own list, the figures of the conversation in front, and a click opening
       a conversation in a tab. */
    await step('Agent Plus\'s session list', async () => {
      if (!conv) throw new Error('the conversation did not open');
      await exec('workbench.view.extension.agentPlusSessions');
      const sl = await frameWhere(() => !!document.querySelector('.sl-root .sl-new'), 30000);
      if (!sl) throw new Error('Agent Plus\'s session list did not open');
      const rows = () => sl.evaluate(() => [...document.querySelectorAll('.sl-row')].map((r) => ({
        title: r.querySelector('.sl-title').textContent, section: (r.closest('.sl-section') || { dataset: {} }).dataset.key,
        dot: r.dataset.dot, stripe: r.dataset.stripe, dim: r.classList.contains('sl-elsewhere') })));
      const find = (rs, title) => (rs || []).find((r) => r.title === title && r.section !== 'closed');
      const rowAt = (title) => sl.locator('.sl-section:not([data-key="closed"]) .sl-row').filter({ has: sl.locator('.sl-title', { hasText: title }) }).first();
      const slHover = () => sl.evaluate(() => { const h = document.querySelector('.sl-hover'); return h && !h.classList.contains('sl-hidden') ? h.textContent : ''; });
      const listed = await until(async () => { const r = await rows().catch(() => null); return r && threads.every((t) => find(r, t.title)) && r; }, 30000, 500);
      check(!!listed, 'Agent Plus\'s session list shows the fake conversations by their titles, which it reads from their transcripts', listed || await rows().catch(() => null));
      if (!listed) return;
      check((find(listed, tab0.title) || {}).stripe === 'here', 'the conversation open in this window\'s tab has the solid stripe', find(listed, tab0.title));
      check(!background.some((b) => find(listed, b.title)), 'claude --bg, claude -p and daemon sessions are left out while background conversations are hidden', listed.map((r) => r.title));

      /* Keep It answers the question above the list and leaves Claude Code's own list shown. */
      const note = await until(() => sl.evaluate(() => { const n = document.querySelector('.sl-notice'); return n && n.innerText; }), 10000, 300);
      check(!!note && /Hide Claude Code's own session list\?/.test(note) && /Hide It/.test(note) && /Keep It/.test(note),
        'above the list, a note asks whether to hide Claude Code\'s own session list, with Hide It and Keep It', note);
      await shot('agent-plus-list-question');
      if (note) {
        await sl.locator('.sl-note-btn').filter({ hasText: 'Keep It' }).click();
        const gone = await until(() => sl.evaluate(() => !document.querySelector('.sl-notice')), 10000, 300);
        const kept = await call('return vscode.workspace.getConfiguration(\'claudeCodePlus\').get(\'hideOfficialSessionList\');');
        check(!!gone && kept === false, 'Keep It takes the question away and leaves the setting off', { gone, kept });
      }

      /* A conversation open in a terminal, as Claude Code's own record of the process says: this test's child stands in
         for that process, with the environment a screen session gives it. */
      const sessions = path.join(profile.home, '.claude', 'sessions');
      const other = threads[2];
      const child = require('child_process').spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore', env: Object.assign({}, process.env, { STY: '4242.mywork', TERM_PROGRAM: 'iTerm.app' }) });
      const record = path.join(sessions, `${child.pid}.json`);
      try {
        let procStart;
        if (process.platform === 'linux') {
          for (let i = 0; i < 40 && procStart === undefined; i++) {
            try { procStart = fs.readFileSync(`/proc/${child.pid}/stat`, 'utf8').replace(/^.*\) /s, '').split(' ')[19]; } catch (_) { await sleep(50); }
          }
        }
        fs.mkdirSync(sessions, { recursive: true });
        fs.writeFileSync(record, JSON.stringify({ pid: child.pid, sessionId: other.id, cwd: profile.folder, startedAt: Date.now() - 125000,
          procStart, entrypoint: 'cli', kind: 'interactive', status: 'idle' }));
        const away = await until(async () => { const r = await rows().catch(() => null); const x = find(r, other.title); return x && x.stripe === 'elsewhere' && x; }, 20000, 500);
        check(!!away && away.dim, 'a conversation that Claude Code\'s records show open in a terminal gets the outlined stripe and is dimmed', away || find(await rows(), other.title));
        if (away) {
          /* The list keeps a hover box it is showing as it was while the pointer stays on its row, and the question going
             away moved the rows under the pointer; so another row is hovered first. */
          await rowAt(tab0.title).hover();
          await sleep(800);
          await rowAt(other.title).hover();
          const said = await until(async () => { const t = await slHover(); return /Open in /.test(t) && t; }, 5000, 200);
          const where = process.platform === 'win32' ? /Open in a terminal/ : /Open in screen session "mywork"/;
          check(!!said && where.test(said) && new RegExp(`Process ${child.pid}, running for 2m`).test(said),
            'its hover says where: the terminal\'s session and the process with how long it has run',
            { hover: said || await slHover(), row: await rowAt(other.title).evaluate((e) => e._row && { hover: e._row.hover, stripe: e._row.stripe }).catch(() => null) });
          await shot('agent-plus-list-elsewhere');
          await page.mouse.move(5, 5);
        }
      } finally {
        child.kill();
        try { fs.rmSync(record, { force: true }); } catch (_) { /* gone */ }
      }
      check(!!await until(async () => (find(await rows(), other.title) || {}).stripe !== 'elsewhere', 20000, 500),
        'once that process is gone the row is no longer marked open elsewhere', find(await rows(), other.title));


      /* A click on a stopped conversation's row opens it in a tab. */
      const t1 = threads[1];
      await rowAt(t1.title).click();
      const opened = await until(async () => (await claudeTabs()).find((x) => x.active && titled(x.label, t1.title)), 30000, 500);
      check(!!opened, 'a click on a conversation\'s row in Agent Plus\'s list opens it in a tab', opened || await claudeTabs());
      if (opened) {
        const here = await until(async () => (find(await rows(), t1.title) || {}).stripe === 'here', 15000, 500);
        check(!!here, 'and its row then has the solid stripe', find(await rows(), t1.title));
        await call('const t = vscode.window.tabGroups.activeTabGroup.activeTab; if (t) await vscode.window.tabGroups.close(t); return true;');
      }
      await openList();
    });

    /* Agent Plus has a message sent to a conversation, as its Answer view and a supervisor's messages are, while the
       user types in another conversation's panel beside it. The panel says it is ready and, on the host's go, hands the
       message to its conversation without the input (src/page/91-direct-send.js); the user's focus and keys stay in
       the other panel. */
    await step('a message typed for someone else', async () => {
      if (!conv) throw new Error('the conversation did not open');
      const t1 = threads[1];
      const SEL = '[role="textbox"][aria-label="Message input"]';
      const inputOf = (f) => f.evaluate((sel) => { const b = document.querySelector(sel); return b ? b.textContent : null; }, SEL).catch(() => null);
      const groupOf = async (t) => { const g = (await tabs()).find((x) => x.tabs.some((y) => y.active && titled(y.label.replace(ENVELOPE, ''), t.title))); return g ? g.column : 0; };
      await exec('claude-vscode.editor.open', t1.id);
      if (!await conversation(t1, 60000)) throw new Error('the second conversation did not open');
      await exec('workbench.action.moveEditorToRightGroup');
      await exec('claude-vscode.editor.open', tab0.id);
      const apart = await until(async () => { const a = await groupOf(tab0), b = await groupOf(t1); return a && b && a !== b && [a, b]; }, 15000, 500);
      if (!apart) throw new Error(`the two conversations are not side by side: ${JSON.stringify(await tabs())}`);
      conv = await conversation(tab0, 30000) || conv;
      const side = await conversation(t1, 30000);
      if (!side) throw new Error('the second conversation\'s page was not found');
      try {
        await side.locator(SEL).first().click();
        await page.keyboard.type('my own words ');
        await call(`const prev = globalThis.__ccpAnswerHook, seen = globalThis.__ccpTestAnswers = [];
          globalThis.__ccpAnswerHook = (key, sent, reason, detail) => { if (key !== 'ccp-answers-ready') seen.push([sent, reason]); return prev(key, sent, reason, detail); };
          globalThis.__ccpTestAnswersBack = () => { globalThis.__ccpAnswerHook = prev; };
          return true;`);
        const text = 'Look at the retry delay once more.\nThen stop.';
        let got = null, seen = null;
        try {
          got = await call(`return await vscode.extensions.getExtension('xnervwang.agent-plus').exports.agentPlus.deliver({ sourceId: 'claude-code', sessionId: arg.id, text: arg.text });`,
            { id: tab0.id, text }, 60000);
        } finally {
          seen = await call('const s = globalThis.__ccpTestAnswers || []; if (globalThis.__ccpTestAnswersBack) globalThis.__ccpTestAnswersBack(); return s;');
        }
        const arrived = await until(() => {
          try { return fs.readFileSync(transcriptOf(tab0), 'utf8').split(JSON.stringify(text).slice(1, -1)).length - 1; } catch (_) { return 0; }
        }, 30000, 500);
        check(!!got && got.outcome === 'submitted' && JSON.stringify(seen) === JSON.stringify([[false, 'ready'], [true, 'direct']]) && arrived >= 1,
          'a message for a conversation is handed to it by its panel only once the panel has said it is ready and the host has said go, and it arrives with its line break', { got, seen, arrived });
        check(await inputOf(conv) === '' && await inputOf(side) === 'my own words ', 'its input is empty again, and what the user was typing in the panel beside it is untouched',
          { here: await inputOf(conv), beside: await inputOf(side) });
        await page.keyboard.type('and more');
        const kept = await until(async () => (await inputOf(side)) === 'my own words and more', 5000, 200);
        check(!!kept && await inputOf(conv) === '', 'and the user\'s next keys still go to the panel they were typing in, not to the one the message went to',
          { here: await inputOf(conv), beside: await inputOf(side) });
        await shot('typed-for-someone-else');

        /* The user's own draft in the conversation's input, and then a word still being composed with an input method
           in an empty input: the message is sent in both, and the input is left as it was. */
        const deliver = (t) => call(`return await vscode.extensions.getExtension('xnervwang.agent-plus').exports.agentPlus.deliver({ sourceId: 'claude-code', sessionId: arg.id, text: arg.text });`,
          { id: tab0.id, text: t }, 60000);
        const count = (t) => { try { return fs.readFileSync(transcriptOf(tab0), 'utf8').split(JSON.stringify(t).slice(1, -1)).length - 1; } catch (_) { return 0; } };
        await conv.locator(SEL).first().click();
        await page.keyboard.type('half a sentence');
        const intoDraft = 'Check the cache size as well.';
        const draftGot = await deliver(intoDraft);
        const draftArrived = await until(() => count(intoDraft), 30000, 500);
        check(!!draftGot && draftGot.outcome === 'submitted' && draftArrived >= 1 && await inputOf(conv) === 'half a sentence',
          'a message for a conversation whose input holds the user\'s draft is sent all the same, and the draft stays in the input',
          { got: draftGot, input: await inputOf(conv), arrived: draftArrived });
        await page.keyboard.press('ControlOrMeta+a');
        await page.keyboard.press('Delete');
        const composing = (name) => conv.evaluate(([sel, type]) => {
          const b = document.querySelector(sel);
          if (!b) return false;
          b.focus();
          b.dispatchEvent(new CompositionEvent(type, { bubbles: true, cancelable: true, data: '' }));
          return true;
        }, [SEL, name]);
        if (!await composing('compositionstart')) throw new Error('the conversation\'s input was not found');
        const whileComposing = 'Then look at the eviction count.';
        let composeGot = null;
        try {
          composeGot = await deliver(whileComposing);
        } finally {
          await composing('compositionend').catch(() => {});
        }
        const composeArrived = await until(() => count(whileComposing), 30000, 500);
        check(!!composeGot && composeGot.outcome === 'submitted' && composeArrived >= 1 && await inputOf(conv) === '',
          'a message that comes while the user is composing a word with an input method is sent too, and nothing goes into the input',
          { got: composeGot, input: await inputOf(conv), arrived: composeArrived });
      } finally {
        await conv.locator(SEL).first().click().catch(() => {});
        await page.keyboard.press('ControlOrMeta+a').catch(() => {});
        await page.keyboard.press('Delete').catch(() => {});
        await side.locator(SEL).first().click().catch(() => {});
        await page.keyboard.press('ControlOrMeta+a').catch(() => {});
        await page.keyboard.press('Delete').catch(() => {});
        await call(`const t = vscode.window.tabGroups.all.flatMap((g) => g.tabs).find((x) => x.input && x.input.viewType === ${JSON.stringify(PANEL_VIEW)} && x.label.startsWith(arg));
          if (t) await vscode.window.tabGroups.close(t); return true;`, t1.title.slice(0, 12));
        await exec('claude-vscode.editor.open', tab0.id);
        conv = await conversation(tab0, 30000) || conv;
      }
    });

    /* What these steps share: a message sent to the first conversation through Agent Plus, as a supervisor's is, and the
       panel's session read through its React props. */
    const SUP_INPUT = '[role="textbox"][aria-label="Message input"]';
    const handTo = (t, text) => call(`return await vscode.extensions.getExtension('xnervwang.agent-plus').exports.agentPlus.deliver({ sourceId: 'claude-code', sessionId: arg.id, text: arg.text });`,
      { id: t.id, text }, 60000);
    const arrivedIn = (t, text) => { try { return fs.readFileSync(transcriptOf(t), 'utf8').split(JSON.stringify(text).slice(1, -1)).length - 1; } catch (_) { return 0; } };
    const inputIn = (f) => f.evaluate((sel) => { const b = document.querySelector(sel); return b ? b.textContent : null; }, SUP_INPUT).catch(() => null);
    const clearInput = async (f) => {
      await f.locator(SUP_INPUT).first().click().catch(() => {});
      await page.keyboard.press('ControlOrMeta+a').catch(() => {});
      await page.keyboard.press('Delete').catch(() => {});
    };
    /* `what` is 'held' for the number of messages the panel holds for a running turn, 'shadow' to give the session a
       send() of another shape that still sends (so the panel types into the input), and 'unshadow' to take it away. */
    const inSession = (f, what) => f.evaluate((w) => {
      const send = document.querySelector('button[type="submit"][data-permission-mode]');
      const k = send && Object.keys(send).find((x) => x.startsWith('__reactFiber$'));
      for (let n = k ? send[k] : null, i = 0; n && i < 60; n = n.return, i++) {
        const s = n.memoizedProps && n.memoizedProps.session;
        if (!s || !s.agentMapAgents) continue;
        if (w === 'held') return s.heldPrompts && Array.isArray(s.heldPrompts.value) ? s.heldPrompts.value.length : -1;
        if (w === 'shadow') { const real = Object.getPrototypeOf(s).send; s.send = function(a, b, c, d, e) { return real.call(this, a, b, c, d, e); }; return true; }
        if (w === 'unshadow') { delete s.send; return true; }
      }
      return null;
    }, what).catch(() => null);

    /* A message another conversation sent through Agent Plus (its docs/protocol.md, Messages between conversations)
       comes the way Agent Plus's answers do, its first line naming the sender (src/message-line.js). The panel draws it
       under the sender's label, as one sent with SendMessage, and it starts a turn that is not the user's. Where the
       conversation bypasses permission prompts, or its settings hold such messages, it waits in the input box unsent;
       where they refuse them, it does not arrive (src/conversation-messages.js). */
    await step('a message from another conversation through Agent Plus', async () => {
      if (!conv) throw new Error('the conversation did not open');
      const line = require('../../src/message-line');
      const relay = require('../../src/relay');
      const SUP = '3b8e1f4a-2c6d-4e5f-9a7b-1c2d3e4f5a6b', CODEX = '0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a61', OPEN = 'ses_Peer0001';
      const senders = [
        { sourceId: 'codex', sessionId: CODEX, title: 'Codex review', color: 'red', kind: 'session', label: 'Message from Codex review', text: 'The review found one typo in the parser.' },
        { sourceId: 'opencode-plus', sessionId: OPEN, title: 'OpenCode docs', color: 'cyan', kind: 'session', label: 'Message from OpenCode docs', text: 'The docs build passed on all three systems.' },
        { sourceId: 'claude-code', sessionId: threads[1].id, title: 'Release notes', color: 'blue', kind: 'session', label: 'Message from Release notes', text: 'The release notes are drafted.' },
        { sourceId: 'claude-code', sessionId: SUP, title: 'Lead', color: '', kind: 'supervisor', label: 'Message from supervisor Lead · not from you', text: 'Carry on with the parser after that.' },
      ];
      const list = [{ sourceId: 'claude-code', label: 'Claude Code', sessionId: tab0.id, title: tab0.title, cwd: '', lastActiveAt: 1, supervisors: [SUP] }]
        .concat(senders.map((s) => Object.assign({ sourceId: s.sourceId, label: s.sourceId, sessionId: s.sessionId, title: s.title, cwd: '', lastActiveAt: 1 }, s.color ? { color: s.color } : {})));
      const post = () => conv.evaluate((l) => window.postMessage({ type: 'from-extension', message: { type: 'ccp_conversations', rev: 987655, list: l } }, '*'), list).catch(() => {});
      const colourOf = (v) => conv.evaluate((value) => { const p = document.createElement('span'); p.style.color = value; document.body.appendChild(p);
        const c = getComputedStyle(p).color; p.remove(); return c; }, v);
      const heads = () => conv.evaluate(() => [...document.querySelectorAll('[data-ccp-peer-line]')].map((h) => {
        const said = (el) => { const c = el ? getComputedStyle(el, '::before').content : ''; return /^".*"$/.test(c) ? JSON.parse(c) : ''; };
        const name = h.querySelector('[data-ccp-peer-name]'), row = h.parentElement, rs = getComputedStyle(row);
        return { kind: h.getAttribute('data-ccp-peer-line'), key: h.getAttribute('data-ccp-peer-key'), colour: h.getAttribute('data-ccp-peer-color') || '',
          label: said(h.querySelector('[data-ccp-peer-pre]')) + (name ? name.getAttribute('data-ccp-peer-title') : '') + said(h.querySelector('[data-ccp-peer-post]')),
          link: !!(name && name.hasAttribute('href')), bar: rs.borderLeftWidth + ' ' + rs.borderLeftColor, text: (row.innerText || '').trim() };
      })).catch(() => []);
      const file = transcriptOf(tab0);
      const userAt = () => {
        const dir = path.join(profile.home, '.agent-work-plan', 'attention');
        let at = 0;
        try {
          for (const n of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
            const it = (JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')).items || []).find((x) => x.sessionId === tab0.id);
            if (it && Number(it.lastUserAt) > at) at = Number(it.lastUserAt);
          }
        } catch (_) { /* none yet */ }
        return at;
      };
      const settingsFile = path.join(profile.home, '.claude', 'settings.json');
      let settingsWas = null;
      try { settingsWas = fs.readFileSync(settingsFile, 'utf8'); } catch (_) { settingsWas = null; }
      const inbound = (v) => {
        let d = {};
        try { d = JSON.parse(settingsWas || '{}'); } catch (_) { d = {}; }
        if (v === undefined) { if (settingsWas === null) fs.rmSync(settingsFile, { force: true }); else fs.writeFileSync(settingsFile, settingsWas); return; }
        d.crossSessionInbound = v;
        fs.mkdirSync(path.dirname(settingsFile), { recursive: true });
        fs.writeFileSync(settingsFile, JSON.stringify(d, null, 2));
      };
      /* Reads the permission mode the panel shows for its conversation, which the page reports when it says it is ready. */
      const panelMode = (to) => conv.evaluate((m) => {
        const send = document.querySelector('button[type="submit"][data-permission-mode]');
        const k = send && Object.keys(send).find((x) => x.startsWith('__reactFiber$'));
        for (let n = k ? send[k] : null, i = 0; n && i < 60; n = n.return, i++) {
          const s = n.memoizedProps && n.memoizedProps.session;
          if (!s || !s.agentMapAgents || !s.permissionMode) continue;
          const was = s.permissionMode.value;
          if (m) s.permissionMode.value = m;
          return was === undefined ? '' : was;
        }
        return null;
      }, to || '').catch(() => null);
      try {
        await exec('claude-vscode.editor.open', tab0.id);
        conv = await conversation(tab0, 30000) || conv;
        await clearInput(conv);
        const userBefore = relay.lastUserAt(file), attentionBefore = userAt();
        await post();
        const got = [];
        for (const s of senders) {
          const text = line.compose({ title: s.title, sourceId: s.sourceId, sessionId: s.sessionId, text: s.text });
          const turns = model.turns();
          const r = await handTo(tab0, text);
          const ran = await until(() => model.turns() > turns && arrivedIn(tab0, s.text) >= 1 && relay.lastTurnByUser(file) === false, 60000, 500);
          got.push({ outcome: r && r.outcome, reason: (r && r.reason) || '', ran: !!ran });
        }
        check(got.every((x) => x.outcome === 'submitted' && x.ran),
          'a message from a Codex, an OpenCode or another Claude Code conversation, or this conversation\'s supervisor, sent through Agent Plus with its first line, '
            + 'goes in as input and starts a turn', got);
        await post();
        const light = await conv.evaluate(() => document.body.classList.contains('vscode-light'));
        const grey = '3px ' + await colourOf('var(--vscode-descriptionForeground)');
        const bars = { red: '3px ' + await colourOf('var(--vscode-charts-red)'), cyan: '3px ' + await colourOf('var(--vscode-terminal-ansiCyan)'),
          blue: '3px ' + await colourOf('var(--vscode-charts-blue)'), '': '3px ' + (light ? 'rgb(124, 58, 237)' : 'rgb(192, 132, 252)') };
        const want = senders.map((s) => ({ key: `${s.sourceId}:${s.sessionId}`, kind: s.kind, colour: s.color, label: s.label, bar: s.kind === 'supervisor' ? bars[''] : bars[s.color] || grey }));
        const drawn = await until(async () => {
          const h = await heads();
          const last = want.map((w) => h.filter((x) => x.key === w.key).pop());
          return last.every((x, i) => x && x.kind === want[i].kind && x.colour === want[i].colour && x.label === want[i].label && x.bar === want[i].bar) ? last : null;
        }, 20000, 400);
        check(!!drawn && drawn.every((x, i) => x.text.includes(senders[i].text) && !x.text.includes('not from the user:'))
          && drawn[0].link && !drawn[1].link && drawn[2].link && drawn[3].link,
          'each is drawn as a message from that conversation: a grey fill, the bar in its title colour or the supervisor\'s purple, the label naming it with a link '
            + 'where the list can open it, and the text without its first line', { drawn: drawn || await heads(), want });
        await shot('message-through-agent-plus');
        /* The three labels with a link, the last ones drawn. */
        const names = conv.locator('[data-ccp-peer-line] > [data-ccp-peer-name][href]'), named = await names.count(), covered = [];
        for (let i = Math.max(0, named - 3); i < named; i++) {
          await names.nth(i).evaluate((e) => e.scrollIntoView({ block: 'center' })).catch(() => {});
          const c = await names.nth(i).evaluate(clearAlong).catch((e) => ({ clear: false, error: String(e) }));
          if (!c || !c.clear) covered.push(c);
        }
        check(named >= 3 && covered.length === 0, 'nothing lies over any part of a label\'s link',
          { named, covered });
        check(relay.lastTurnByUser(file) === false && relay.lastUserAt(file) === userBefore && (!attentionBefore || userAt() === attentionBefore),
          'the turns they started are not the user\'s, and the time of the user\'s last message stays where it was',
          { byUser: relay.lastTurnByUser(file), userAt: [userBefore, relay.lastUserAt(file)], attention: [attentionBefore, userAt()] });

        /* Hands a message over in a case where it should wait in the input box: below, a conversation that bypasses
           permission prompts, then settings that say hold. A refusal is checked after them. */
        const held = async (label, setUp, undo) => {
          await setUp();
          const body = `${label}: check the cache size as well.`;
          const text = line.compose({ title: 'Codex review', sourceId: 'codex', sessionId: CODEX, text: body });
          const turns = model.turns();
          let r = null, typed = null;
          try {
            r = await handTo(tab0, text);
            typed = await until(async () => { const t = await inputIn(conv); return t && t.includes(body) ? t : null; }, 10000, 300);
            await new Promise((res) => setTimeout(res, 3000));
          } finally { await undo(); }
          const out = { outcome: r && r.outcome, reason: r && r.reason, typed: !!typed && typed.replace(/\s+/g, ' ').includes(line.firstLine({ title: 'Codex review', sourceId: 'codex', sessionId: CODEX })),
            sent: arrivedIn(tab0, body) > 0 || model.turns() > turns };
          await clearInput(conv);
          return out;
        };
        /* Claude Code keeps a panel out of bypassPermissions while claudeCode.allowDangerouslySkipPermissions is off. */
        let was = null, shown = '';
        const allowBypass = (on) => call('await vscode.workspace.getConfiguration().update("claudeCode.allowDangerouslySkipPermissions", arg ? true : undefined, vscode.ConfigurationTarget.Global); return true;', on);
        const shownMode = () => conv.evaluate(() => { const b = document.querySelector('button[type="submit"][data-permission-mode]'); return b ? b.getAttribute('data-permission-mode') : ''; }).catch(() => '');
        const bypass = await held('bypass', async () => {
          await allowBypass(true);
          await new Promise((res) => setTimeout(res, 2000));
          was = await panelMode('bypassPermissions');
          shown = await until(async () => { const m = await shownMode(); return m === 'bypassPermissions' ? m : null; }, 8000, 250) || await shownMode();
        }, async () => { if (was !== null) await panelMode(was || 'default'); await allowBypass(false); });
        const hold = await held('hold', async () => inbound('hold'), async () => inbound(undefined));
        check(bypass.outcome === 'drafted' && bypass.typed && !bypass.sent && hold.outcome === 'drafted' && hold.typed && !hold.sent,
          'in a conversation that bypasses permission prompts, and in one whose settings hold messages from other conversations, the message waits in the input box with its first line, '
            + 'unsent, and Agent Plus is told it was put there', { bypass, hold, mode: was, shown });
        inbound('refuse');
        let refused = null;
        try { refused = await handTo(tab0, line.compose({ title: 'Codex review', sourceId: 'codex', sessionId: CODEX, text: 'Refused: never arrives.' })); }
        finally { inbound(undefined); }
        await new Promise((res) => setTimeout(res, 2000));
        check(!!refused && refused.outcome === 'notReceived' && /refuses messages from other conversations/.test(refused.reason || '')
          && arrivedIn(tab0, 'Refused: never arrives.') === 0 && !String(await inputIn(conv) || '').includes('Refused'),
          'in one whose settings refuse them, the message does not arrive, and Agent Plus is told why', { refused, input: await inputIn(conv) });
      } finally {
        inbound(undefined);
        await clearInput(conv);
        await call('if (typeof globalThis.__ccpConversationsAskHook === "function") globalThis.__ccpConversationsAskHook(); return true;').catch(() => {});
      }
    });

    /* test/vscode/peer-harness.js, which a runner of all of Agent Plus's agents calls. First from the first conversation to
       a Codex and an OpenCode conversation, stand-ins registered with Agent Plus as those extensions take part (Agent Plus's
       channel, no channel of their own): the model lists them and sends with message.py, and each stand-in gets the
       text under this conversation's first line. Then between two Claude Code conversations of this window: the list
       gives SendMessage and the receiver's address, and the receiver's panel draws the message under the sender's label. */
    await step('messages between two conversations of the peer harness', async () => {
      const H = require('./peer-harness');
      const line = require('../../src/message-line');
      const h = H.attach(model, { home: profile.home, folder: profile.folder }, call);
      const stand = [{ id: 'codex', label: 'Codex', sessionId: '0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a61', title: 'Codex review' },
        { id: 'opencode-plus', label: 'OpenCode', sessionId: 'ses_Peer0001', title: 'OpenCode docs' }];
      const reg = await call(`const ap = vscode.extensions.getExtension('xnervwang.agent-plus').exports.agentPlus;
        const st = globalThis.__ccpTestPeers = { got: [], regs: [] };
        for (const p of arg.stand) {
          const changed = new vscode.EventEmitter();
          const r = ap.registerSource({ protocol: 1, id: p.id, label: p.label, features: ['messages'], onDidChangeConversations: changed.event,
            listConversations: async () => [{ sessionId: p.sessionId, title: p.title, cwd: arg.folder, state: 'idle', activity: 'stopped', running: true, lastActiveAt: Date.now() }],
            canDeliver: (sid) => sid === p.sessionId,
            deliverAnswer: async (sid, text) => { st.got.push({ source: p.id, sid, text }); return { outcome: 'submitted' }; },
            messaging: { generic: true, channels: [] }, madeRequest: async () => true });
          st.regs.push(r.registration);
          changed.fire();
        }
        return { features: ap.features };`, { stand, folder: profile.folder });
      let a = '', b = '';
      try {
        const from = `${H.SOURCE}:${tab0.id}`;
        const toStand = [];
        for (const p of stand) toStand.push(await H.send(page, h, from, `${p.id}:${p.sessionId}`, `For ${p.title}: the cache size is fine now.`));
        const given = await call('return (globalThis.__ccpTestPeers || { got: [] }).got;');
        const heard = stand.map((p) => (given || []).filter((g) => g.source === p.id).map((g) => line.messageFrom(g.text)).pop() || null);
        check(!!reg && (reg.features || []).includes('messages') && toStand.every((r) => r.via === 'generic' && r.outcome === 'submitted')
          && heard.every((m, i) => m && m.key === from && m.body === `For ${stand[i].title}: the cache size is fine now.`),
          'from this conversation to a Codex and an OpenCode conversation, which take part through Agent Plus\'s channel alone, the model lists them, sends with '
            + 'message.py send, and is told each has it; each gets the text under the first line naming this conversation',
          { reg, toStand, heard, given });
        b = await H.open(page, h, 'Peer harness receiver: wait for a message.');
        a = await H.open(page, h, 'Peer harness sender: pass a message on.');
        await until(() => model.turns() > 0, 5000, 300);
        const sent = await H.send(page, h, a, b, 'The cache size is fine now.');
        const got = await until(async () => { const r = await H.lastReceived(page, h, b); return r && r.text.includes('The cache size is fine now.') ? r : null; }, 60000, 1000);
        const left = await H.draft(page, h, b);
        const bid = b.slice(H.SOURCE.length + 1);
        const held = await call('return typeof globalThis.__ccpAnswer === "function" && globalThis.__ccpAnswer(arg) === true;', bid).catch((e) => String(e));
        const viaCore = await handTo({ id: bid }, line.compose({ title: 'Codex review', sourceId: 'codex', sessionId: '0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a61', text: 'Through Agent Plus to a new conversation.' }));
        check(!!viaCore && viaCore.outcome === 'submitted', 'a conversation the harness opened as a new one takes a message through Agent Plus', { viaCore, panelHolds: held });
        check(!!sent && sent.via === H.CHANNEL && sent.outcome === 'submitted' && !!got && got.kind === 'peer' && /^Message from /.test(got.label) && left === '',
          'the harness opens two conversations, has the sender list them and send to the other with SendMessage at the address its line gives, and finds the '
            + 'message drawn in the receiver as one from another conversation, its input empty', { sent, got, left, a, b });
        await shot('peer-harness');
      } finally {
        await call('for (const r of (globalThis.__ccpTestPeers || { regs: [] }).regs) { try { r.dispose(); } catch (_) {} } return true;').catch(() => {});
        for (const k of [a, b]) {
          if (!k) continue;
          await call(`const t = vscode.window.tabGroups.all.flatMap((g) => g.tabs).find((x) => x.input && x.input.viewType === ${JSON.stringify(PANEL_VIEW)} && x.label.startsWith(arg));
            if (t) await vscode.window.tabGroups.close(t); return true;`, h.titles.get(k.slice(H.SOURCE.length + 1)).slice(0, 12)).catch(() => {});
        }
        await exec('claude-vscode.editor.open', tab0.id).catch(() => {});
        conv = await conversation(tab0, 30000) || conv;
      }
    });

    /* While a turn runs, the message waits in the panel's queue, as a message the user types during a turn does, and
       reaches the model once that turn is over. Whatever the user has started typing stays in the input. */
    await step('a message handed over while a turn runs', async () => {
      if (!conv) throw new Error('the conversation did not open');
      const text = 'While you are at it, check the eviction count too.';
      const before = model.seen.length;
      model.hold();
      let got = null, held = -1, typing = null;
      try {
        const turns = model.turns();
        await conv.locator(SUP_INPUT).first().click();
        await page.keyboard.type('Read the notes once more.');
        await page.keyboard.press('Enter');
        check(!!await until(() => model.turns() > turns, 30000, 300), 'a turn the user started is running, its reply held back', model.seen.slice(-2));
        await page.keyboard.type('still typing');
        got = await handTo(tab0, text);
        held = await until(async () => { const n = await inSession(conv, 'held'); return n > 0 && n; }, 10000, 300);
        typing = await inputIn(conv);
        check(!!got && got.outcome === 'submitted' && held >= 1 && typing === 'still typing'
          && !model.seen.slice(before).some((x) => String(x.input || '').includes(text)),
          'a message sent while the turn runs is queued by the panel, not given to the model yet, and the user\'s typing is left in the input',
          { got, held, typing });
        await shot('message-queued-during-turn');
      } finally { model.release(); }
      const reached = await until(() => model.seen.slice(before).some((x) => String(x.input || '').includes(text)), 60000, 500);
      check(!!reached && arrivedIn(tab0, text) >= 1, 'once the turn is over, the queued message reaches the model and the transcript', { reached: !!reached });
      await clearInput(conv);
    });

    /* A panel whose session's send() has another shape, as a Claude Code update can give it, types the message into
       the input and sends it. */
    await step('a message typed when the panel cannot hand it over', async () => {
      if (!conv) throw new Error('the conversation did not open');
      if (!await inSession(conv, 'shadow')) throw new Error('the panel\'s session was not found');
      try {
        await call(`const prev = globalThis.__ccpAnswerHook, seen = globalThis.__ccpTestAnswers = [];
          globalThis.__ccpAnswerHook = (key, sent, reason, detail) => { if (key !== 'ccp-answers-ready') seen.push([sent, reason]); return prev(key, sent, reason, detail); };
          globalThis.__ccpTestAnswersBack = () => { globalThis.__ccpAnswerHook = prev; };
          return true;`);
        const text = 'Type this one into the input.';
        let got = null, seen = null;
        try { got = await handTo(tab0, text); }
        finally { seen = await call('const s = globalThis.__ccpTestAnswers || []; if (globalThis.__ccpTestAnswersBack) globalThis.__ccpTestAnswersBack(); return s;'); }
        const arrived = await until(() => arrivedIn(tab0, text), 30000, 500);
        check(!!got && got.outcome === 'submitted' && JSON.stringify(seen) === JSON.stringify([[false, 'ready'], [true, '']]) && arrived >= 1 && await inputIn(conv) === '',
          'with a send() whose shape the page does not recognize, the panel types the message into the input and Enter sends it', { got, seen, arrived });
        await conv.locator(SUP_INPUT).first().click();
        await page.keyboard.type('half a sentence');
        const refused = await handTo(tab0, 'Not beside a draft.');
        check(!!refused && refused.outcome === 'notReceived' && /^the message input already had text in it/.test(refused.reason || '')
          && await inputIn(conv) === 'half a sentence' && arrivedIn(tab0, 'Not beside a draft.') === 0,
          'and then, with a draft in the input, the message is refused with the reason and the draft is left as it was', { got: refused, input: await inputIn(conv) });
      } finally {
        await inSession(conv, 'unshadow');
        await clearInput(conv);
      }
    });

    /* A message a supervisor sent starts with the line naming it, which reaches the model; the panel draws a badge in
       its place, in VS Code's display language (English here) or the one the setting names, and the badge's link
       opens the supervisor's conversation. */
    await step('a supervisor message drawn with its badge', async () => {
      if (!conv) throw new Error('the conversation did not open');
      const lead = threads[1];
      const signed = `Sent by the supervisor "${lead.title}" (${lead.id}) for the user:\nCheck the retry delay once more. Look at the cache first. (the supervisor's arrangement) I will approve the change.`;
      const got = await handTo(tab0, signed);
      check(!!got && got.outcome === 'submitted' && !!await until(() => arrivedIn(tab0, signed), 30000, 500),
        'the message reaches the conversation with the supervisor\'s line, which the model reads', got);
      /* The badge's words are generated content of the page's own stylesheet, read here as the browser resolves them. */
      const badgeOf = () => conv.evaluate(() => {
        const h = [...document.querySelectorAll('[data-ccp-sup-head]')].pop();
        if (!h) return null;
        const row = h.parentElement, hl = window.CSS && CSS.highlights && CSS.highlights.get('ccp-sup-own');
        const said = (a) => {
          const e = h.querySelector('[' + a + ']');
          if (!e) return null;
          const c = getComputedStyle(e, '::before').content || '';
          if (c === 'none' || c === 'normal') return '';
          const out = [];
          c.replace(/"((?:[^"\\]|\\.)*)"|attr\(([^)]*)\)/g, (m, q, at) => { out.push(q !== undefined ? q.replace(/\\(.)/g, '$1') : (e.getAttribute(at.trim()) || '')); return ''; });
          return out.join('');
        };
        const sheet = document.querySelector('style[data-ccp-sup]');
        return { steward: h.getAttribute('data-ccp-sup-head'), lang: sheet ? sheet.getAttribute('data-ccp-sup-lang') : null, full: said('data-ccp-sup-full'),
          short: said('data-ccp-sup-short'), open: said('data-ccp-sup-open'), href: h.querySelector('[data-ccp-sup-open]').getAttribute('href'), text: row.innerText,
          stamp: h.hasAttribute('data-ccp-ts'), bar: getComputedStyle(row).borderLeftColor, shaded: hl ? [...hl].map((r) => r.toString()) : [],
          icon: (() => {
            const i = h.querySelector('[data-ccp-sup-badge] > svg[data-ccp-sup-icon]');
            if (!i) return null;
            const r = i.getBoundingClientRect();
            return { first: i === i.parentElement.firstElementChild, w: Math.round(r.width), h: Math.round(r.height), stroke: getComputedStyle(i).stroke,
              color: getComputedStyle(i.parentElement).color };
          })() };
      }).catch(() => null);
      const en = await until(async () => { const b = await badgeOf(); return b && b.stamp && b.shaded.length && b; }, 30000, 500) || await badgeOf();
      check(!!en && en.steward === lead.id && en.lang === 'en' && en.full === `Instruction from supervisor ${lead.title}` && en.open === 'Open the supervisor ↗'
        && !!en.icon && en.icon.first && en.icon.w >= 8 && en.icon.w <= 20 && en.icon.w === en.icon.h && en.icon.stroke === en.icon.color
        && en.href === `vscode://xnervwang.claude-code-plus/open?session=${lead.id}&source=claude-code` && !en.text.includes('Sent by the supervisor')
        && en.text.includes('Check the retry delay once more.') && en.stamp && en.bar === 'rgb(192, 132, 252)'
        && JSON.stringify(en.shaded) === JSON.stringify(['Look at the cache first. (the supervisor\'s arrangement)']),
      'the panel draws a badge naming the supervisor in place of its line, behind a drawn compass in the badge\'s text colour, in English, the display language here; '
        + 'the time comes first, the bar is purple and the supervisor\'s own sentence is shaded', en);
      await shot('supervisor-badge-english');
      const setLang = (v) => call(`await vscode.workspace.getConfiguration('claudeCodePlus').update('supervisorBadgeLanguage', arg === null ? undefined : arg, vscode.ConfigurationTarget.Global); return true;`, v);
      try {
        await setLang('chinese');
        const zh = await until(async () => { const b = await badgeOf(); return b && b.lang === 'zh' && b; }, 20000, 500);
        check(!!zh && zh.full === `主管「${lead.title}」的指示` && zh.open === '打开主管对话 ↗',
          'with claudeCodePlus.supervisorBadgeLanguage set to chinese the badge is in Chinese at once', zh || await badgeOf());
        await shot('supervisor-badge-chinese');
      } finally { await setLang(null); }
      check(!!await until(async () => { const b = await badgeOf(); return b && b.lang === 'en'; }, 20000, 500), 'and back in English once the setting is auto again', await badgeOf());
      /* The link goes to Agent Plus's openConversation, which brings forward the tab that shows the conversation. */
      await exec('claude-vscode.editor.open', lead.id);
      if (!await conversation(lead, 60000)) throw new Error('the supervisor\'s conversation did not open');
      await exec('claude-vscode.editor.open', tab0.id);
      conv = await conversation(tab0, 30000) || conv;
      /* A panel too narrow for the link hides it, and then the badge itself opens the supervisor. */
      const link = conv.locator('[data-ccp-sup-open]').last(), wide = await link.isVisible().catch(() => false);
      const target = wide ? link : conv.locator('[data-ccp-sup-badge]').last();
      /* The new look keeps the turn's first message pinned at the top of the list, over what is scrolled under it, and a
         click scrolls its target only as far as the top edge. */
      await target.evaluate((e) => e.scrollIntoView({ block: 'center' })).catch(() => {});
      /* The new look keeps a message's actions button at its top right, see-through until the pointer is over it, so a
         click on the part of the link under it goes to the button. */
      const clear = await target.evaluate(clearAlong).catch((e) => ({ clear: false, error: String(e) }));
      check(!!clear && clear.clear, `nothing lies over any part of the ${wide ? 'badge\'s link' : 'badge'}`, clear);
      await target.click();
      const opened = await until(async () => (await claudeTabs()).find((x) => x.active && titled(x.label, lead.title)), 30000, 500);
      check(!!opened, `a click on the ${wide ? 'badge\'s link' : 'badge, as the panel is too narrow for the link,'} opens the supervisor's conversation`, opened || await claudeTabs());
      if (opened) await call('const t = vscode.window.tabGroups.activeTabGroup.activeTab; if (t) await vscode.window.tabGroups.close(t); return true;');
      await exec('claude-vscode.editor.open', tab0.id);
      conv = await conversation(tab0, 30000) || conv;
      /* A message the user sent folds behind Show more once it is taller than claudeCodePlus.foldedMessageLines lines,
         8 unless set, and one no taller is drawn whole with no Show more; a new count applies to the messages drawn
         after it. To the panel a supervisor's message is a message from the user, and it is folded the same way. */
      const stepsOf = (n) => Array.from({ length: n }, (_, i) => `Step ${i + 1}: check the retry delay in the staging config once more.`).join('\n');
      const supSays = (n) => `Sent by the supervisor "${lead.title}" (${lead.id}) for the user:\n${stepsOf(n)}`;
      const handLines = async (text, what) => {
        const sent = await handTo(tab0, text);
        check(!!sent && sent.outcome === 'submitted' && !!await until(() => arrivedIn(tab0, text), 30000, 500), `${what} reaches the conversation`, sent);
      };
      /* For the last `n` supervisor messages, oldest first: whether a visible Show more follows it, and how many
         lines of its text show while it is folded (0 when it is not folded). */
      const foldsOf = (n) => conv.evaluate((k) => [...document.querySelectorAll('[data-ccp-sup-head]')].slice(-k).map((h) => {
        const row = h.parentElement, box = row && row.querySelector('[style*="max-height"]');
        const lh = parseFloat(getComputedStyle(row).lineHeight) || parseFloat(getComputedStyle(row).fontSize) * 1.2;
        return { more: [...row.querySelectorAll('button')].some((b) => /^Show more/.test(b.textContent.trim()) && b.getClientRects().length > 0),
          lines: box ? Math.round(parseFloat(getComputedStyle(box).maxHeight) / lh) : 0 };
      }), n).catch(() => null);
      const shaped = (want) => async () => { const f = await foldsOf(want.length); return f && JSON.stringify(f) === JSON.stringify(want) && f; };
      await handLines(supSays(14), 'a supervisor message of 15 lines');
      await handLines(supSays(4), 'a supervisor message of 5 lines');
      const byDefault = await until(shaped([{ more: true, lines: 8 }, { more: false, lines: 0 }]), 20000, 500);
      check(!!byDefault, 'a 15-line supervisor message is folded to 8 lines behind Show more, and a 5-line one is drawn whole with no Show more', byDefault || await foldsOf(2));
      const setLines = (v) => call(`await vscode.workspace.getConfiguration('claudeCodePlus').update('foldedMessageLines', arg === null ? undefined : arg, vscode.ConfigurationTarget.Global); return true;`, v);
      try {
        await setLines(3);
        /* The stylesheet carrying the new count reaches the panel before the next message is drawn. */
        await until(() => conv.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ccp-fold-lines').trim() === '3').catch(() => false), 20000, 300);
        await handLines(supSays(4).replace('Step 1:', 'Then, step 1:'), 'with claudeCodePlus.foldedMessageLines set to 3, another 5-line supervisor message');
        /* Only the new one is looked at: Claude Code may draw the messages already on screen again at any time, and
           those then take the new count too. */
        const three = await until(shaped([{ more: true, lines: 3 }]), 20000, 500);
        check(!!three, 'and it is folded to 3 lines behind Show more', three || await foldsOf(1));
      } finally { await setLines(null); }
    });

    await step('the dots on a tab', async () => {
      if (!conv) throw new Error('the conversation did not open');
      const t = (await claudeTabs()).find((x) => titled(x.label, tab0.title));
      if (!t) throw new Error('the conversation\'s tab is gone');
      const idle = await dotsOn(t.label);
      check(!!idle && idle.running === 0 && idle.waiting === 0 && idle.blue === 0 && !t.label.endsWith(ENVELOPE), 'an idle conversation\'s tab has no dot and no envelope', idle);
      check(notWaiting(await needCount()) && !(await noticeOf(tab0)), 'and Agent Plus counts nothing in the status bar and shows no notice of it', { count: await needCount(), notices: await needNotices() });
      check(await focusWindow(), 'the window has the focus, which Agent Plus needs before it shows a notice', { focused: await focused() });
      const timeline = attentionTimeline(tab0.id);
      model.hold();
      const turns = model.turns();
      await conv.locator('[contenteditable][role="textbox"]').first().click();
      await page.keyboard.type('Run the tests again.');
      await page.keyboard.press('Enter');
      check(!!await until(() => model.turns() > turns, 30000, 300), 'a message sent from the tab reaches the fake model', model.seen.slice(-3));
      const running = await until(async () => { const d = await dotsOn(t.label); return d && d.running >= 6 && d.waiting === 0 && d; }, 20000, 500);
      check(!!running, 'while the turn runs the tab\'s logo carries the green dot', await dotsOn(t.label));
      check(!!running && filled(running.shape) && running.blue === 0, 'a filled dot, green in the middle too, with no blue in it', running);
      const listRunning = await until(async () => { const d = await listDot(tab0); return d && d.dot === 'green' && d; }, 10000, 500);
      check(!!listRunning, 'and on its row in Agent Plus\'s session list the logo has a filled green dot, not a ring', await listDot(tab0));
      await shot('tab-dot-running');
      const green = await tabLogo(t.label);
      if (running && green) base.compare('tab-dot-running', green.png);
      /* Agent Plus tells of a reply left unread only in a conversation it has seen working. */
      const working = await until(() => { const a = attentionOf(tab0.id); return a && a.activity === 'working' && a; }, SEEN_MS, 300);
      check(!!working, 'Agent Plus sees the conversation working, in the folder its windows share', attentionOf(tab0.id));
      /* The tab's group is locked by Claude Code, so the file is opened into that group by name. */
      await openNotes(t.column);
      const hidden = await until(async () => { const x = (await claudeTabs()).find((y) => y.label === t.label); return x && !x.active; }, 5000, 200);
      check(!!hidden, 'another editor in the same group puts the tab in the background', await tabs());
      await sleep(800);
      model.release();
      const unread = await until(async () => {
        const x = (await claudeTabs()).find((y) => titled(y.label.replace(ENVELOPE, ''), tab0.title)), d = x && await dotsOn(x.label);
        return x && x.label.endsWith(ENVELOPE) && d && d.running === 0 && d.waiting === 0 && { label: x.label, dots: d };
      }, 30000, 500);
      check(!!unread, 'once the reply lands with the tab in the background, the dot goes and the tab\'s title ends in an envelope', await claudeTabs());
      /* From 2.1.333 Claude Code makes a tab's title distinct from the other tabs' as VS Code lists them, which may
         still hold the title with this extension's envelope; since they are compared without the marks, no space is
         added to the title. */
      check(!!unread && unread.label === t.label + ENVELOPE && t.label === t.label.trimEnd(), 'and the title before the envelope is the tab\'s own, with no space added to it',
        { before: t.label, now: unread && unread.label });
      /* Agent Plus marks the reply unread once it has seen the turn end. The window with the focus shows the
         conversation, behind another editor, so Agent Plus shows no notice of it there; an Agent Plus without
         'waitingFor' does. The toast moves to the notification list after a while, so the list is read when no toast is found. */
      const seenUnread = await until(() => { const a = attentionOf(tab0.id); return a && a.activity === 'stopped' && a.unseen && a; }, SEEN_MS, 300);
      if (apWaits) {
        const none = seenUnread ? await noticesWithin(tab0, 'finished') : null;
        check(!!seenUnread && !none.length, 'Agent Plus sees the reply left unread in a tab hidden behind another editor, in the window with the focus, and shows no notice of it there',
          { agentPlus: timeline(), notices: none });
      } else {
        const told = await until(() => noticeOf(tab0), 30000, 250) || (await listedNotices()).find(about(tab0));
        check(!!told && told.text === `"${tab0.title}" finished.` && ['Open', 'Dismiss'].every((b) => told.buttons.includes(b)),
          'Agent Plus shows a notice that the conversation finished, with Open and Dismiss', told || { toasts: await needNotices(), listed: await listedNotices(), agentPlus: timeline() });
      }
      timeline();
      check(!!seenUnread && notWaiting(await needCount()), 'and leaves it out of the status bar count',
        { agentPlus: seenUnread || attentionOf(tab0.id), count: await needCount() });
      await shot('tab-dot-unread-notice');
      const listUnread = await until(async () => { const r = await rowParts(tab0); return r && r.unread && r.dot === 'none' && r; }, 10000, 500);
      check(!!listUnread, 'and its row in Agent Plus\'s session list has the envelope and no dot', await rowParts(tab0));
      await page.mouse.move(5, 880);
      await shot('tab-dot-unread');
      await page.locator('.tabs-container .tab').filter({ hasText: t.label.slice(0, 16) }).first().click();
      await page.bringToFront().catch(() => {});
      const read = await until(async () => { const d = await dotsOn(t.label); return d && d.running === 0 && !(await claudeTabs()).some((y) => y.label.endsWith(ENVELOPE)) && d; }, 20000, 500);
      check(!!read, 'and bringing the tab to the front clears it', { dots: await dotsOn(t.label), windowFocused: await call('return vscode.window.state.focused;') });
      const plainAgain = await until(async () => (await claudeTabs()).find((y) => y.label === t.label), 10000, 500);
      check(!!plainAgain, 'and the tab\'s title is again exactly what it was', { before: t.label, tabs: await claudeTabs() });
      check(!!await until(() => !(attentionOf(tab0.id) || {}).unseen, 20000, 300), 'and Agent Plus no longer marks its reply unread', attentionOf(tab0.id));
      /* A notice is never taken back; these would otherwise lie over the panel's buttons. */
      await exec('notifications.clearAll');
      const after = await stampsIn(conv);
      const latest = after.reply[after.reply.length - 1] || '';
      check(new RegExp(`^${STAMP} {2}\\d+s${SEP}ctx${NB}[1-9]\\d*%${SEP}cost${NB}\\$\\d+\\.\\d{3}${SEP}sonnet-5-5(${NB}\\w+)?$`).test(latest),
        'the new reply carries its time, how long it took, the context share, the estimated cost and the model', latest);
      await shot('tab-dot-read');

      /* A reply that is only [[quiet]], a dash or empty, which a supervisor writes when a notice needed nothing from
         the user, is hidden on the page (src/page/99-sweep.js). A turn that ends with such a reply out of sight
         leaves nothing to read: neither the tab nor the session list marks it unread, and Agent Plus sends no notice. */
      {
        const quietTurns = model.turns(), quietBefore = model.seen.length;
        const hushed = () => conv.evaluate(() => document.querySelectorAll('[data-ccp-quiet-msg="reply"]').length).catch(() => -1);
        const hushedBefore = await hushed();
        const readBefore = await until(async () => { const r = await rowParts(tab0); return r && !r.unread && r; }, 20000, 500);
        check(!!readBefore, 'before that turn, the conversation\'s last reply has been read, so its row in the session list has no envelope', await rowParts(tab0));
        model.hold();
        await conv.locator('[contenteditable][role="textbox"]').first().click();
        await page.keyboard.type(`Please reply with the base64 text ${Buffer.from('[[quiet]]').toString('base64')}`);
        await page.keyboard.press('Enter');
        check(!!await until(() => model.turns() > quietTurns, 30000, 300), 'a message asking for a quiet reply reaches the fake model',
          model.seen.slice(quietBefore));
        const quietBusy = await until(() => { const a = attentionOf(tab0.id); return a && a.activity === 'working' && a; }, SEEN_MS, 300);
        check(!!quietBusy, 'Agent Plus sees that turn working', attentionOf(tab0.id));
        await openNotes(t.column);
        const behind = await until(async () => {
          const x = (await claudeTabs()).find((y) => titled(y.label.replace(ENVELOPE, ''), tab0.title));
          return x && !x.active;
        }, 5000, 200);
        check(!!behind, 'the notes put the tab in the background again', await tabs());
        const quietTimeline = attentionTimeline(tab0.id);
        await sleep(800);
        model.release();
        const quietEnded = await until(() => { const a = attentionOf(tab0.id); return a && a.activity === 'stopped' && a; }, SEEN_MS, 300);
        const told = quietEnded ? await noticesWithin(tab0, 'finished') : [];
        const quietTab = (await claudeTabs()).find((y) => titled(y.label.replace(ENVELOPE, ''), tab0.title));
        const quietRow = await rowParts(tab0);
        const quietSeen = quietTimeline();
        check(!!quietEnded && !!quietTab && !quietTab.label.endsWith(ENVELOPE) && !quietSeen.some(([, a]) => a && a.unseen) && !told.length
          && !!quietRow && !quietRow.unread,
          'once that turn ends in a background tab, neither the tab nor its row in the session list has an envelope, Agent Plus never '
          + 'marks the reply unread, and it shows no notice that the conversation finished',
          { tab: quietTab, row: quietRow, agentPlus: quietSeen, notices: told });
        await page.locator('.tabs-container .tab').filter({ hasText: t.label.slice(0, 16) }).first().click();
        await page.bringToFront().catch(() => {});
        const landed = await until(async () => { const n = await hushed(); return n > hushedBefore && n; }, 20000, 500);
        check(!!landed, 'the turn ended with a quiet reply, which the page hides once the tab is in front', { before: hushedBefore, now: await hushed() });
        check(!!quietTab && quietTab.label === t.label, 'and a second time behind another editor leaves the tab\'s title as it was', { before: t.label, now: quietTab && quietTab.label });
        await exec('notifications.clearAll');
      }

      /* A tool call, so Claude Code waits for permission. */
      const before = model.seen.length;
      await conv.locator('[contenteditable][role="textbox"]').first().click();
      await page.keyboard.type(`Please ${ASK_TO_RUN}.`);
      await page.keyboard.press('Enter');
      check(!!await until(() => model.seen.slice(before).some((x) => x.tool), 30000, 300), 'a message asking to run the tests gets a Bash tool call from the fake model', model.seen.slice(before));
      const asking = await until(() => conv.evaluate((cmd) => /Allow this bash command\?/.test(document.body.innerText) && document.body.innerText.includes(cmd), RUN), 20000, 500);
      check(!!asking, `Claude Code asks for permission to run ${RUN}`);
      /* The tool call's stamp is on its block, a line above Claude Code's header, which keeps its description whole. */
      const toolRow = await until(() => conv.evaluate(() => {
        const head = [...document.querySelectorAll('[class*="toolSummary_"]')].pop();
        const block = head && head.closest('[data-testid="assistant-message"] > *');
        const desc = head && head.querySelector('[class*="toolNameTextSecondary"]');
        if (!block || !desc || !block.hasAttribute('data-ccp-ts')) return null;
        return { stamp: block.getAttribute('data-ccp-ts'), inHeader: !!head.querySelector('[data-ccp-ts]'),
          below: Math.round(head.getBoundingClientRect().top - block.getBoundingClientRect().top), descLines: desc.getClientRects().length };
      }), 10000, 500);
      check(!!toolRow && !toolRow.inHeader && toolRow.below >= 8 && toolRow.descLines === 1,
        'the tool call\'s stamp has a line of its own above Claude Code\'s header, whose description stays on one line', toolRow);
      const waiting = await until(async () => { const d = await dotsOn(t.label); return d && d.waiting >= 6 && d.running === 0 && d; }, 20000, 500);
      check(!!waiting, 'and while it waits the tab\'s logo carries the red dot', await dotsOn(t.label));
      check(!!waiting && waiting.blue === 0, 'and nothing blue, the colour of Claude Code\'s own dot for this', waiting);
      const listWaiting = await until(async () => { const d = await listDot(tab0); return d && d.dot === 'red' && d; }, 10000, 500);
      check(!!listWaiting, 'and in Agent Plus\'s session list its logo has the red dot too', await listDot(tab0));
      /* The user is looking at the conversation in front of the focused window, so Agent Plus shows no notice of it,
         but its count still has it once. Checked only after Agent Plus has written that it sees
         the conversation waiting in front. */
      const inSight = await until(() => { const a = attentionOf(tab0.id); return a && a.activity === 'waiting' && a.front && a; }, 20000, 300);
      const quiet = inSight ? await noticesWithin(tab0) : null;
      const seen = inSight ? await needCount() : null;
      check(!!inSight && !quiet.length && !!seen && seen.n === 1 && seen.waits === 1,
        'Agent Plus sees it waiting in the front tab of the window with the focus, so it shows no notice of it, and counts it once, like any conversation with a red dot',
        { agentPlus: attentionOf(tab0.id), notices: quiet, count: await needCount() });
      await shot('tab-dot-waiting');
      const red = await tabLogo(t.label);
      if (waiting && red) base.compare('tab-dot-red', red.png);
      const no = conv.locator('button, [role="button"]').filter({ hasText: /^\s*3\s*No\s*$/ }).first();
      await no.click({ timeout: 5000 });
      const answered = await until(() => conv.evaluate(() => !/Allow this bash command\?/.test(document.body.innerText)), 15000, 500);
      const cleared = await until(async () => { const d = await dotsOn(t.label); return d && d.waiting === 0 && d.running === 0 && d; }, 30000, 500);
      check(answered && !!cleared, 'answering No closes the question and the dot goes', { answered, dots: await dotsOn(t.label) });
      await shot('tab-permission-answered');
    });

    /* Agent Plus's list shows the figures of the conversation in front. Claude Code's host asks the CLI for them when
       it starts and after each turn; the step before ran a turn. */
    await step('the figures of a conversation in Agent Plus\'s list', async () => {
      if (!conv) throw new Error('the conversation did not open');
      await exec('claude-vscode.editor.open', tab0.id);
      await exec('workbench.view.extension.agentPlusSessions');
      const sl = await frameWhere(() => !!document.querySelector('.sl-root .sl-new'), 30000);
      if (!sl) throw new Error('Agent Plus\'s session list did not open');
      await openAccount(sl);
      const acct = await until(() => sl.evaluate(() => { const a = document.querySelector('.sl-section[data-key="account"]'); return a && !a.classList.contains('sl-hidden') && a.innerText; }), 20000, 500);
      check(!!acct && /Claude Code/.test(acct) && /Estimated cost/.test(acct) && /Total duration \(wall\)/.test(acct) && /Total code changes/.test(acct),
        'Account & usage has a Claude Code part with the figures of the conversation in front: its cost, its time and the lines it changed', acct);
      await shot('agent-plus-list-account');
      await openList();
    });

    /* Claude Code started through a process wrapper (claudeCode.claudeProcessWrapper): a script that signs the CLI in with
       an auth token instead of the API key claudeCode.environmentVariables gives it in the other steps, and runs the CLI in
       its place. With no conversation running here Account & usage says the wrapper decides; with one running, the
       sign-in is read from its CLI's environment where there is a /proc. The conversations this window shows are closed
       for the step, so that none runs here, and opened again after it. */
    await step('the sign-in through a process wrapper', async () => {
      /* Claude Code starts the wrapper with child_process.spawn and no shell, which runs neither a .cmd nor a .bat file;
         a wrapper ending in .js it runs with node, with the CLI's path before the script's, so node is given the CLI to
         run and not the wrapper. */
      if (process.platform === 'win32') {
        note('the process wrapper step is left out on Windows: Claude Code starts the wrapper without a shell, so it has to be an executable file, which this test does not build');
        return;
      }
      const t = WRAPPER_THREAD;
      fakeHome.writeThreads(profile.home, profile.folder, [t]);
      const wrapper = path.join(profile.home, 'wrapper', 'claude-wrapper.sh');
      fs.mkdirSync(path.dirname(wrapper), { recursive: true });
      fs.writeFileSync(wrapper, `#!/bin/sh\nANTHROPIC_AUTH_TOKEN='${fakeHome.KEY}'\nexport ANTHROPIC_AUTH_TOKEN\nexec "$@"\n`, { mode: 0o755 });
      const hasProc = fs.existsSync('/proc/self/environ');
      const host = await call('return process.pid;');
      const sessions = path.join(profile.home, '.claude', 'sessions');
      const parentOf = (pid) => {
        try { const s = fs.readFileSync(`/proc/${pid}/stat`, 'latin1'); return Number(s.slice(s.lastIndexOf(')') + 2).split(' ')[1]) || 0; } catch (_) { return 0; }
      };
      const underHost = (pid) => { for (let p = pid, n = 0; p > 1 && n < 32; n++) { if (p === host) return true; p = parentOf(p); } return false; };
      /* The running CLIs that this window's extension host started, from Claude Code's session registry. Without /proc
         none can be told apart, and this extension reads none either. A panel keeps a CLI ready for a new conversation,
         so one can run with no conversation running here. */
      const clis = () => {
        if (!hasProc) return [];
        let names = [];
        try { names = fs.readdirSync(sessions).filter((n) => /^\d+\.json$/.test(n)); } catch (_) { return []; }
        return names.map((n) => { try { return JSON.parse(fs.readFileSync(path.join(sessions, n), 'utf8')); } catch (_) { return null; } })
          .filter((d) => d && Number.isInteger(d.pid) && fs.existsSync(`/proc/${d.pid}`) && underHost(d.pid))
          .map((d) => ({ pid: d.pid, sessionId: d.sessionId, entrypoint: d.entrypoint, kind: d.kind, startedAt: d.startedAt,
            args: (() => { try { return fs.readFileSync(`/proc/${d.pid}/cmdline`, 'utf8').split('\0').slice(1, 12).join(' '); } catch (_) { return ''; } })() }));
      };
      const signIn = () => sl.evaluate(() => {
        const block = [...document.querySelectorAll('.sl-section[data-key="account"] .sl-acct')]
          .find((b) => ((b.querySelector('.sl-acct-name') || {}).textContent || '') === 'Claude Code');
        const r = block && [...block.querySelectorAll('.sl-kv')].find((k) => ((k.querySelector('.sl-kv-k') || {}).textContent || '') === 'Sign-in');
        return block ? { value: r ? r.querySelector('.sl-kv-v').textContent : null, tooltip: (r && r.title) || '',
          idle: /No conversation running/.test(block.textContent), figures: /Estimated cost/.test(block.textContent) } : null;
      }).catch(() => null);
      const signInWhere = (test, ms = 20000) => until(async () => { const s = await signIn(); return s && test(s) && s; }, ms, 500);
      const setClaude = (k, v) => call(`await vscode.workspace.getConfiguration('claudeCode').update(arg[0], arg[1] === null ? undefined : arg[1],
        vscode.ConfigurationTarget.Global); return true;`, [k, v]);
      const before = await call(`const c = vscode.workspace.getConfiguration('claudeCode');
        return { vars: (c.inspect('environmentVariables') || {}).globalValue || null, wrapper: (c.inspect('claudeProcessWrapper') || {}).globalValue || null };`);
      const restore = async () => { await setClaude('environmentVariables', before.vars); await setClaude('claudeProcessWrapper', before.wrapper); };
      const label = (x) => x.label.replace(TRAILING_MARKS, '');
      const tabsOf = async () => (await claudeTabs()).filter((x) => titled(label(x), t.title));
      const reopen = [];
      for (const x of await claudeTabs()) { const y = threads.find((z) => titled(label(x), z.title)); if (y && !reopen.includes(y)) reopen.push(y); }
      /* The text is checked before Enter and typed again when keys went missing, as a tab just opened can lose the focus. */
      const say = async (frame, text) => {
        const box = frame.locator('[contenteditable][role="textbox"]').first();
        const inBox = () => box.evaluate((e) => (e.textContent || '').trim()).catch(() => '');
        for (let i = 0; i < 3; i++) {
          await box.click();
          if (await inBox()) { await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.press('Backspace'); }
          await page.keyboard.type(text);
          if (await inBox() === text) break;
        }
        for (let i = 0; i < 3; i++) {
          await page.keyboard.press('Enter');
          if (await until(async () => (await inBox()) !== text, 2000, 100)) break;
        }
      };
      let restored = false;
      try {
        /* Once its tabs are all closed, Claude Code opens the next conversation in a new group of its own, so a group that
           held them is closed too, other editors and all: the steps after this one picture the tabs as one row, which a
           third, narrower group would wrap. */
        await call(`const panel = (x) => x.input && x.input.viewType === ${JSON.stringify(PANEL_VIEW)};
          const held = vscode.window.tabGroups.all.filter((g) => g.tabs.some(panel));
          for (const x of held.flatMap((g) => g.tabs).filter(panel)) await vscode.window.tabGroups.close(x);
          for (const g of held) if (vscode.window.tabGroups.all.includes(g) && vscode.window.tabGroups.all.length > 1) await vscode.window.tabGroups.close(g);
          return true;`);
        await exec('workbench.action.closeAuxiliaryBar');
        await showSl();
        await openAccount(sl);
        const quiet = await until(async () => !(await claudeTabs()).length && ((await signIn()) || {}).idle, 30000, 500);
        if (!quiet) throw new Error(`a conversation still runs in this window: ${JSON.stringify({ tabs: await claudeTabs(), account: await signIn(), clis: clis() })}`);
        await setClaude('environmentVariables', (before.vars || []).filter((v) => v && v.name !== 'ANTHROPIC_API_KEY'));
        await setClaude('claudeProcessWrapper', wrapper);
        const idle = await signInWhere((s) => s.idle && s.value === 'Set by the process wrapper');
        check(!!idle && idle.tooltip.includes(wrapper),
          'Account & usage says the sign-in is set by the wrapper, and its tooltip names the wrapper, when a process wrapper is set, claudeCode.environmentVariables has no API key and no conversation runs',
          idle || await signIn());
        await page.mouse.move(5, 880);
        await shot('agent-plus-account-wrapper');

        await openTab(t.id);
        if (!await until(async () => (await tabsOf()).length === 1, 30000, 500)) throw new Error('the conversation did not open in a tab');
        const c = await conversation(t, 60000);
        if (!c) throw new Error('the conversation did not load in its tab');
        const turns = model.turns();
        await say(c, 'How much of the cache does the nightly load use?');
        const replied = await until(() => model.turns() > turns && c.evaluate(() => {
          const m = [...document.querySelectorAll('[data-testid="assistant-message"]')].pop();
          return !!m && m.innerText.includes('Done.');
        }), 60000, 500);
        check(!!replied, 'the fake model replies to a conversation whose CLI the wrapper started and signed in with the auth token',
          { turns: model.turns() - turns, seen: model.seen.slice(-2) });
        await showSl();
        await openAccount(sl);
        if (hasProc) {
          const cli = await until(() => clis().find((x) => x.sessionId === t.id), 20000, 300);
          const running = await signInWhere((s) => s.value === 'Auth token');
          check(!!cli && !!running && running.tooltip.includes(`process ${cli.pid},`) && running.tooltip.includes(wrapper),
            'with it running, the sign-in is read from its CLI\'s environment in /proc: an auth token, with the process and the wrapper in the tooltip',
            { cli: cli || clis(), signIn: running || await signIn() });
        } else {
          const still = await signInWhere((s) => s.figures);
          check(!!still && still.value === 'Set by the process wrapper',
            'with no /proc to read its CLI\'s environment from, the sign-in stays the wrapper\'s while the conversation runs', still || await signIn());
        }
        await page.mouse.move(5, 880);
        await shot('agent-plus-account-wrapper-running');

        if (!await closeTabTitled(t.title)) throw new Error('the conversation\'s tab was not there to close');
        const ended = await until(async () => !(await tabsOf()).length && !clis().some((x) => x.sessionId === t.id), 30000, 500);
        if (!ended) throw new Error(`the conversation's CLI did not end with its tab: ${JSON.stringify(clis())}`);
        await restore();
        restored = true;
        const back = await signInWhere((s) => s.idle && s.value === 'API key');
        check(!!back && !back.tooltip, 'once the settings are back and no conversation runs, the sign-in is the API key of claudeCode.environmentVariables again', back || await signIn());
      } finally {
        if (!restored) await restore();
        if ((await tabsOf()).length) await closeTabTitled(t.title);
        for (const y of reopen) {
          await openTab(y.id);
          const shown = await until(async () => (await claudeTabs()).some((x) => titled(label(x), y.title)), 30000, 500);
          const drawn = shown && await conversation(y, 60000);
          check(!!drawn, `the conversation "${y.title}" closed for the step is open in its tab again`, await claudeTabs());
          if (y === tab0 && drawn) conv = drawn;
        }
      }
    });

    /* Two conversations in tabs of one group, the second in front. Agent Plus learns which conversation each tab holds
       from sessionForTab (src/claude-source.js), and takes one that it finds only through shows() to be in the sidebar,
       so the tab behind has to answer with its own conversation even though its panel is not on screen. */
    await step('a conversation tab behind another in its group', async () => {
      if (!conv) throw new Error('the conversation did not open');
      const t1 = threads[1];
      const tabOf = async (t) => (await claudeTabs()).find((x) => titled(x.label.replace(TRAILING_MARKS, ''), t.title));
      const focusNow = () => call('return typeof globalThis.__ccpFocusState === "function" ? globalThis.__ccpFocusState() : null;').catch(() => null);
      await exec('claude-vscode.editor.open', tab0.id);
      await exec('claude-vscode.editor.open', t1.id);
      try {
        const placed = await until(async () => {
          const a = await tabOf(tab0), b = await tabOf(t1);
          return a && b && a.column === b.column && b.active && !a.active && { behind: a, front: b };
        }, 30000, 500);
        if (!placed) throw new Error(`the two conversations are not in one group with the second in front: ${JSON.stringify(await tabs())}`);
        if (!await conversation(t1, 60000)) throw new Error('the second conversation did not draw in its tab');
        await showSl();
        const both = await until(async () => {
          const rs = await slRows().catch(() => null), a = slFind(rs, tab0), b = slFind(rs, t1);
          return a && b && a.stripe === 'here' && b.stripe === 'here' && { behind: a, front: b };
        }, 15000, 500);
        const rs = await slRows().catch(() => null);
        check(!!both, 'with two conversations in tabs of one group, both rows in Agent Plus\'s session list have the solid stripe of a conversation open in this window',
          { behind: slFind(rs, tab0), front: slFind(rs, t1) });
        /* The list keeps the hover box it shows while the pointer stays on a row, so the other row is hovered first. */
        const hoverOf = async (t, other) => {
          await page.mouse.move(5, 5);
          await slRowAt(other).hover();
          await sleep(800);
          await slRowAt(t).hover();
          const said = await until(async () => { const x = await slHoverText(); return x.includes(t.id) && /Open in this window/.test(x) && x; }, 5000, 200);
          const text = said || await slHoverText();
          await page.mouse.move(5, 5);
          return text;
        };
        const behind = await hoverOf(tab0, t1), front = await hoverOf(t1, tab0);
        check(behind.includes(tab0.id) && /Open in this window/.test(behind) && !/in the sidebar/.test(behind),
          'the hover of the row whose tab is behind says it is open in this window, and not that it is in the sidebar', { hover: behind, host: await focusNow() });
        check(front.includes(t1.id) && /Open in this window/.test(front) && !/in the sidebar/.test(front),
          'and the hover of the row whose tab is in front says the same', front);
        await shot('tab-behind-in-group');
      } finally {
        await call(`const t = vscode.window.tabGroups.all.flatMap((g) => g.tabs).find((x) => x.input && x.input.viewType === ${JSON.stringify(PANEL_VIEW)} && x.label.startsWith(arg));
          if (t) await vscode.window.tabGroups.close(t); return true;`, t1.title.slice(0, 12));
        await exec('claude-vscode.editor.open', tab0.id);
        conv = await conversation(tab0, 30000) || conv;
      }
    });

    /* The 'open-file' group in src/host.js, with the helper's custom editor. */
    await step('the open file a message carries', async () => {
      if (!conv) throw new Error('the conversation did not open');
      const id = '4b1d6e2f-8c3a-47e9-b05d-2f9a6c3e7d18', onDisk = path.join(profile.folder, 'chart.ccp-test');
      fs.writeFileSync(onDisk, 'a file for the test custom editor\n');
      const openWith = (uri) => call(`await vscode.commands.executeCommand('vscode.openWith', arg.file ? vscode.Uri.file(arg.file) : vscode.Uri.parse(arg.uri),
        'ccpTests.notAFile', { viewColumn: vscode.ViewColumn.Beside, preview: false }); return true;`, uri);
      const custom = () => call('const t = vscode.window.tabGroups.activeTabGroup.activeTab; return !!t && t.input instanceof vscode.TabInputCustom && t.input.uri.toString();');
      const ask = async (text) => {
        await conv.locator('[contenteditable][role="textbox"]').first().click();
        await page.keyboard.type(text);
        await page.keyboard.press('Enter');
        return until(() => model.seen.filter((x) => String(x.input || '').includes(text)).pop() || null, 30000, 500);
      };
      try {
        await exec('claude-vscode.editor.open', tab0.id);
        conv = await conversation(tab0, 30000) || conv;
        await openWith({ uri: `ccp-tests-notafile://route/local/${id}` });
        const shown = await until(async () => { const u = await custom(); return u && u.includes(id) && u; }, 15000, 300);
        check(!!shown, 'the helper\'s custom editor opens a URI with no file system in front of its group', await tabs());
        await sleep(1500);
        const t1 = await ask('Which file is open now?');
        check(!!t1 && !String(t1.input).includes(id), 'a message sent then does not name that tab as the open file', t1 && String(t1.input).slice(-600));
        await openWith({ file: onDisk });
        const file = await until(async () => { const u = await custom(); return u && u.endsWith('chart.ccp-test') && u; }, 15000, 300);
        await sleep(1500);
        const t2 = file ? await ask('And which one now?') : null;
        check(!!t2 && /opened the file [^\n]*chart\.ccp-test/.test(String(t2.input)), 'a message sent after the same editor opens a file on disk names that file as the open file',
          t2 ? String(t2.input).slice(-600) : await tabs());
      } finally {
        await call(`for (const t of vscode.window.tabGroups.all.flatMap((g) => g.tabs).filter((x) => x.input instanceof vscode.TabInputCustom && x.input.viewType === 'ccpTests.notAFile'))
          await vscode.window.tabGroups.close(t); return true;`).catch(() => {});
        fs.rmSync(onDisk, { force: true });
        await exec('claude-vscode.editor.open', tab0.id);
        conv = await conversation(tab0, 30000) || conv;
      }
    });

    /* Skill search reads <session id>.skills beside the plan. A hook of the work plan plugin writes that file from the
       skill listing the CLI records in the transcript at the first turn of each process. A turn here runs the real
       CLI. */
    await step('the skill list a conversation keeps', async () => {
      if (!conv) throw new Error('the conversation did not open');
      const file = path.join(profile.home, '.claude', 'plugins', 'data', DATA_NAME, `${tab0.id}.skills`);
      for (const f of [file, file + '-seen']) fs.rmSync(f, { force: true });
      await exec('claude-vscode.editor.open', tab0.id);
      conv = await conversation(tab0, 30000) || conv;
      const text = 'Which skills can you load?';
      await conv.locator('[contenteditable][role="textbox"]').first().click();
      await page.keyboard.type(text);
      await page.keyboard.press('Enter');
      const sent = await until(() => model.seen.filter((x) => String(x.input || '').includes(text)).pop() || null, 30000, 500);
      check(!!sent, 'the message reaches the model', null);
      const read = () => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { return null; } };
      const got = await until(() => { const r = read(); return r && Array.isArray(r.skills) && r.skills.length && r; }, 60000, 500);
      check(!!got && got.format === 1 && got.agent === 'claude-code' && typeof got.fits === 'boolean' && typeof got.why === 'string' && !!got.writtenAt,
        'after the turn the conversation has a skill list beside its plan', got || read());
      const own = got && got.skills.find((x) => x.invoke === 'agent-work-plan:maintain');
      check(!!own && own.name === 'maintain' && got.skills.every((x) => typeof x.path === 'string' && fs.existsSync(x.path)),
        'with the work plan plugin\'s own skills in it, and a SKILL.md on disk for every skill', got && got.skills);
    });

    /* The search below runs over the skill list the previous step checked. */
    await step('skill search offered to a conversation', async () => {
      if (!conv) throw new Error('the conversation did not open');
      const dir = path.join(profile.home, '.claude', 'plugins', 'data', DATA_NAME);
      const setting = () => { try { return JSON.parse(fs.readFileSync(path.join(dir, 'config.json'), 'utf8')).skillSearch; } catch (_) { return null; } };
      const set = (v) => call(`await vscode.workspace.getConfiguration('agentPlus').update('skillSearch', arg === null ? undefined : arg,
        vscode.ConfigurationTarget.Global); return true;`, v);
      fs.rmSync(path.join(dir, `${tab0.id}.skill-search-told`), { force: true });
      try {
        await set('on');
        check(await until(() => setting() === 'on', 15000, 300), 'turned on, it reaches the plugin\'s config.json', setting());
        await exec('claude-vscode.editor.open', tab0.id);
        conv = await conversation(tab0, 30000) || conv;
        const text = 'Is there a skill for releases?';
        await conv.locator('[contenteditable][role="textbox"]').first().click();
        await page.keyboard.type(text);
        await page.keyboard.press('Enter');
        /* The turn's own request is the one that offers tools; a side request such as a title carries the message
           alone. */
        const sent = await until(() => model.seen.filter((x) => x.context && x.context.tools > 0 && String(x.input || '').includes(text)).pop() || null, 30000, 500);
        const input = sent ? String(sent.input) : '';
        const m = /run `(.+?skill-search\.py'? '?[0-9a-f-]{36}'?) <keywords>`/.exec(input);
        check(!!m && input.includes(tab0.id), 'the next message gives the model the search command with this conversation\'s session id', input.slice(-900));
        if (m) {
          const words = m[1].match(/'[^']*'|\S+/g).map((w) => w.replace(/^'|'$/g, ''));
          const r = require('child_process').spawnSync(words[0], words.slice(1).concat(['work', 'plan']), { encoding: 'utf8', timeout: 30000 });
          check(r.status === 0 && /agent-work-plan:maintain/.test(r.stdout), 'and that command lists the conversation\'s skills that match', (r.stdout || '') + (r.stderr || ''));
        }
      } finally {
        await set(null);
      }
      check(await until(() => setting() === 'auto', 15000, 300), 'back at its default, config.json says auto', setting());
    });

    /* A command the conversation put in the background keeps its dot green after the turn is over: found in /proc on
       Linux, and on macOS and Windows from what Claude Code's Stop hook tells the work plan plugin. */
    /* The agent map's layout on every platform, for a conversation that has had no background work yet: first with
       nothing else in it, then with the conversation's row at the top under its own heading and, after it, a section
       for each kind of work, with a thin line above it and a heading that gives a label and a count: here a helper, a
       command in the background and a scheduled prompt. Claude Code's own two headings are found by their words and
       given the same look; its rows stay, each opening its details on a click. */
    await step('the agent map\'s sections', async () => {
      if (!conv) throw new Error('the conversation did not open');
      const t = (await claudeTabs()).find((x) => titled(x.label, tab0.title));
      if (!t) throw new Error('the conversation\'s tab is gone');
      const sessions = path.join(profile.home, '.claude', 'sessions');
      const status = () => {
        let names = [];
        try { names = fs.readdirSync(sessions).filter((n) => n.endsWith('.json')); } catch (_) { return null; }
        for (const n of names) {
          try { const d = JSON.parse(fs.readFileSync(path.join(sessions, n), 'utf8')); if (d.sessionId === tab0.id && d.kind !== 'bg') return d.status || null; } catch (_) { /* being written */ }
        }
        return null;
      };
      const dialogs = () => conv.evaluate(() => [...document.querySelectorAll('[role="dialog"]')].filter((d) => d.getClientRects().length).map((d) => {
        const h = d.querySelector('h3');
        return h ? h.textContent.trim() : '';
      }));
      const box = () => conv.locator('[contenteditable][role="textbox"]').first();
      /* With nothing running, /tasks opens the map: the conversation's heading and row only. */
      await box().click();
      await page.keyboard.type('/tasks');
      /* The box leaves Enter to the command menu as soon as the menu counts as open, but the menu only starts listening
         for keys in an effect after it has drawn. An Enter pressed in between reaches neither and becomes a new line.
         The menu makes the box point at its /tasks row once it has drawn, so wait for that. */
      const picked = () => conv.evaluate(() => {
        const b = document.querySelector('[contenteditable][role="textbox"]');
        const id = b && b.getAttribute('aria-activedescendant');
        const row = id && document.getElementById(id);
        return !!row && /\btasks\b/i.test(row.textContent || '');
      }).catch(() => false);
      await until(picked, 5000, 100);
      await page.keyboard.press('Enter');
      const alone = await until(async () => { const l = await mapLook(); return l && l.main && l && l; }, 10000, 500);
      /* `states`: the first states of the component that draws the message box, in the order it declares them. Its key
         handler leaves Enter alone, so that the box takes it as a new line, while one of its menus or command views is
         open; the state of whichever was open is true or non-empty here. */
      const noMap = async () => ({ box: await conv.evaluate(() => {
        const b = document.querySelector('[contenteditable][role="textbox"]');
        let states = null;
        const key = b && Object.keys(b).find((k) => k.indexOf('__reactFiber$') === 0);
        for (let f = key ? b[key] : null; f && !states; f = f.return) {
          if (typeof f.type !== 'function') continue;
          const out = [];
          for (let h = f.memoizedState; h && out.length < 80; h = h.next) {
            const v = h.memoizedState;
            out.push(v === null || ['boolean', 'number', 'string', 'undefined'].includes(typeof v) ? (typeof v === 'string' ? v.slice(0, 20) : v === undefined ? 'u' : v)
              : Array.isArray(v) ? 'array' : typeof v === 'function' ? 'fn' : 'obj');
          }
          if (out.length >= 40) states = out;
        }
        return { text: b ? b.innerText : null, states, open: [...document.querySelectorAll('[role="listbox"], [role="menu"], [role="dialog"]')]
          .filter((d) => d.getClientRects().length).map((d) => String(d.getAttribute('aria-label') || d.className).slice(0, 40)) };
      }).catch((e) => String(e).slice(0, 80)), window: await paints(page.mainFrame()), panel: await paints(conv), status: status() });
      check(!!alone && alone.heads.length === 1 && alone.heads[0].me && alone.heads[0].label === 'This conversation' && alone.heads[0].top < alone.main.top
        && alone.hiddenZero && !alone.emptySaid && !alone.cards.length,
        'with no background work the map shows the conversation\'s row under THIS CONVERSATION and nothing else: Claude Code\'s "0 agents" is hidden, '
        + 'and so is the sentence Claude Code writes in its place in the new look; no empty section is drawn', alone || await noMap());
      await shot('agent-map-alone');
      await page.keyboard.press('Escape');
      await until(async () => !(await mapLook()), 5000, 200);

      const dir = path.join(profile.folder, '.claude'), file = path.join(dir, 'scheduled_tasks.json');
      fs.mkdirSync(dir, { recursive: true });
      const prompt = 'Check whether the nightly build has finished.';
      fs.writeFileSync(file, JSON.stringify({ tasks: [{ id: 'cafe5678', cron: '*/20 * * * *', prompt, createdAt: Date.now(), recurring: true,
        createdBySessionId: tab0.id, createdInProject: profile.folder }] }, null, 2));
      const ask = async (text, shown) => {
        const before = model.seen.length;
        await box().click();
        await page.keyboard.type(`Please ${text}.`);
        await page.keyboard.press('Enter');
        check(!!await until(() => model.seen.slice(before).some((x) => x.tool), 30000, 300), `the fake model answers "${text}" with a tool call`, model.seen.slice(before));
        if (shown) {
          const asking = await until(() => conv.evaluate((c) => /Allow this bash command\?/.test(document.body.innerText) && document.body.innerText.includes(c), shown), 8000, 500);
          if (asking) await conv.locator('button, [role="button"]').filter({ hasText: /^\s*1\s*Yes\s*$/ }).first().click({ timeout: 5000 });
        }
        return before;
      };
      await ask(ASK_TO_BACKGROUND_LONG, BG_LONG_RUN);
      check(!!await until(() => status() === 'idle', 60000, 500), 'the turn that put the command in the background ends', { status: status() });
      model.holdHelper();
      try {
        const before = await ask(ASK_FOR_HELPER, '');
        check(!!await until(() => model.seen.slice(before).some((x) => x.helping), 30000, 300), 'Claude Code starts the helper, whose turns the fake model holds back', model.seen.slice(before).length);
        const counted = await until(async () => { const f = await footer(); return f && /\b1 agent\b/.test(f.label) && /\b1 task\b/.test(f.label) && /\b1 timer\b/.test(f.label) && f; }, 60000, 500);
        check(!!counted, 'the agents button counts the helper, the command and the scheduled prompt', await footer());
        await conv.locator('button[data-agents-dot]').first().click({ timeout: 5000 });
        const look = await until(async () => { const l = await mapLook(); return l && l.heads.length >= 4 && l.rows.some((r) => r.text.includes('Look through the notes')) && l; }, 15000, 500);
        await shot('agent-map-sections');
        const labels = look ? look.heads.map((x) => [x.label, x.count, x.theirs]) : null;
        check(!!look && JSON.stringify(labels) === JSON.stringify([['This conversation', null, false], ['Subagents', '1', true], ['Background tasks', '1', true],
          ['Scheduled prompts', '1', false]]),
          'the map\'s headings, from the top: THIS CONVERSATION, then Claude Code\'s SUBAGENTS 1 and BACKGROUND TASKS 1, then SCHEDULED PROMPTS 1', labels);
        const rest = look ? look.heads.filter((x) => !x.me) : [];
        const bodySize = look && look.cards.length ? look.cards[0].size : 0;
        check(rest.length === 3 && rest.every((x) => x.upper && x.weight >= 600 && x.size > 0 && x.size < bodySize && x.border >= 1),
          'every section heading is in capitals, bold and smaller than a card\'s title, with a thin line above it', { rest, bodySize });
        const sub = look && look.heads.find((x) => x.label === 'Subagents'), tasks = look && look.heads.find((x) => x.label === 'Background tasks');
        /* The old look ends Claude Code's headings in "click ... for details"; from 2.1.336 the new look leaves those words
           out, and a heading without them has no hover text. */
        const hintIn = (x) => { const m = / · (click an? \w+ for details)$/.exec(x.words); return m ? m[1].charAt(0).toUpperCase() + m[1].slice(1) + '.' : ''; };
        check(!!sub && !!tasks && (process.env.CLAUDE_CODE_PLUS_UI_NEW_LOOK === '1' || (sub.hint === 'Click an agent for details.' && tasks.hint === 'Click a task for details.'))
          && [sub, tasks].every((x) => x.hint === hintIn(x)) && rest.filter((x) => !x.theirs).every((x) => !!x.hint),
          'where Claude Code ends a heading in "click ... for details", those words are the heading\'s hover text, and the page\'s own heading has hover text too',
          rest.map((x) => [x.label, x.words, x.hint.slice(0, 60)]));
        check(!!look && !!look.main && look.heads[0].top < look.main.top && rest.every((x) => x.top > look.main.top + look.main.height),
          'the conversation\'s own row comes first, under its heading, and every section after it', look && { main: look.main, heads: look.heads.map((x) => [x.label, x.top]) });
        const helperRow = look && look.rows.find((r) => r.text.includes('Look through the notes'));
        const taskRow = look && look.rows.find((r) => r.text.includes('Start the nightly build'));
        check(!!helperRow && !!taskRow && helperRow.top > sub.top && helperRow.top < tasks.top && taskRow.top > tasks.top && helperRow.left <= look.main.left + 1,
          'Claude Code\'s rows are all there, the helper\'s under SUBAGENTS in line with the conversation\'s row and the command\'s under BACKGROUND TASKS', look && look.rows);
        check(cardsInForm(look) && look.cards.length === 1 && look.cards[0].title === prompt && look.cards[0].dot === 'scheduled',
          'the scheduled prompt is a card in the form of Claude Code\'s: a dot, orange since the conversation that set it runs, its title on one line and one line under it', look && look.cards);
        check(!!look && look.sideways !== null && look.sideways <= 0, 'nothing in the map runs past its right edge', look && look.sideways);
        /* Claude Code's own rows, for the helper, the conversation and the command, still open their details, and the
           command's Stop still ends it. */
        for (const [hasText, name] of [['Look through the notes', 'the helper\'s'], [tab0.title.slice(0, 20), 'the conversation\'s']]) {
          await conv.locator('[role="dialog"] button[class*="row_"]').filter({ hasText }).first().click({ timeout: 5000 });
          const opened = await until(async () => { const d = await dialogs(); return d.length >= 2 && d; }, 5000, 200);
          check(!!opened && opened.some((x) => x.includes(hasText.slice(0, 16))), `clicking ${name} row opens Claude Code's dialog for it`, opened || await dialogs());
          await page.keyboard.press('Escape');
          check(!!await until(async () => (await dialogs()).length === 1, 5000, 200), 'and Escape takes it back to the map', await dialogs());
        }
        await conv.locator('[role="dialog"] button[class*="row_"]').filter({ hasText: 'Start the nightly build' }).first().click({ timeout: 5000 });
        const stop = conv.locator('[role="dialog"] button').filter({ hasText: /^Stop$/ }).first();
        check(!!await until(() => stop.isVisible().catch(() => false), 5000, 200), 'clicking the command\'s row opens its dialog, with a Stop button', await dialogs());
        await stop.click({ timeout: 5000 }).catch(() => {});
        const stopped = await until(async () => { const f = await footer(); return f && !/\btasks?\b/.test(f.label) && f; }, 30000, 500);
        check(!!stopped, 'and Stop ends the command: the agents button no longer counts it', await footer());
        for (let i = 0; i < 3 && (await dialogs()).length; i++) { await page.keyboard.press('Escape'); await sleep(300); }
        /* A card's hover text goes with the map. When the map is closed from the keyboard, the card is removed
           from the page while the pointer is still over it, and the page gets no leave event for it. */
        const tipNow = () => conv.evaluate(() => { const b = document.querySelector('[data-ccp-label]'); return b ? b.textContent : ''; }).catch(() => '');
        /* An open dialog treats a click on the agents button as a click outside it and closes, so the map is
           opened only after the last one has closed. */
        const noDialog = async () => { for (let i = 0; i < 6 && (await dialogs()).length; i++) { await page.keyboard.press('Escape'); await sleep(300); } return (await dialogs()).length === 0; };
        const card = conv.locator('[role="dialog"] .ccp-map-card').first();
        const opens = [];
        for (let i = 0; i < 2 && !opens.some((o) => o.card); i++) {
          const before = await dialogs(), closed = await noDialog();
          await conv.locator('button[data-agents-dot]').first().click({ timeout: 5000 });
          opens.push({ before, closed, card: !!await until(() => card.isVisible().catch(() => false), 5000, 300) });
        }
        const hovered = opens.some((o) => o.card) && await card.hover({ timeout: 5000 }).then(() => true, () => false);
        const tip = hovered ? await until(async () => { const x = await tipNow(); return /every 20 min/.test(x) && x; }, 4000, 200) : '';
        await page.keyboard.press('Escape');
        const tipGone = await until(async () => !(await mapLook()) && !(await tipNow()), 5000, 200);
        check(!!tip && !!tipGone, 'a map card\'s hover text shows while the pointer is on it, and goes when the map is closed with the pointer still there',
          { opens, hovered, tip, left: await tipNow(), map: !!(await mapLook()) });
      } finally { model.releaseHelper(); fs.rmSync(file, { force: true }); }
      /* Claude Code's new look counts every agent the map holds, finished ones too, and says none is working: "None is
         working" through 2.1.335, "2 agents, none working" from 2.1.336. */
      const cleared = await until(async () => {
        const f = await footer(), d = await dotsOn(t.label);
        return status() === 'idle' && d && d.running === 0 && (!f || !/\b[1-9]\d* (task|timer)s?\b/.test(f.label)
          && (!/\b[1-9]\d* agents?\b/.test(f.label) || /\b[Nn]one (?:is )?working\b/.test(f.label))) && { f, d };
      }, 120000, 1000);
      check(!!cleared, 'once the helper has finished and the conversation has answered, nothing is counted any more', { footer: await footer(), dots: await dotsOn(t.label), status: status() });
    });

    /* Text the map cuts short (src/page/83-map-text.js): a command in the background whose description is longer than
       its row. A row cut short shows its whole text on hover and a row that fits shows none; a card's title wraps onto as
       many lines as it needs. */
    await step('the agent map\'s text in full', async () => {
      if (!conv) throw new Error('the conversation did not open');
      const sessions = path.join(profile.home, '.claude', 'sessions');
      const status = () => {
        let names = [];
        try { names = fs.readdirSync(sessions).filter((n) => n.endsWith('.json')); } catch (_) { return null; }
        for (const n of names) {
          try { const d = JSON.parse(fs.readFileSync(path.join(sessions, n), 'utf8')); if (d.sessionId === tab0.id && d.kind !== 'bg') return d.status || null; } catch (_) { /* being written */ }
        }
        return null;
      };
      /* The conversation counts as idle only on two readings two seconds apart, since a message from the reviewer starts
         a turn of its own. */
      const settled = async () => status() === 'idle' && (await sleep(2000), status() === 'idle');
      const dialogs = () => conv.evaluate(() => [...document.querySelectorAll('[role="dialog"]')].filter((d) => d.getClientRects().length).length);
      const closeAll = async () => { for (let i = 0; i < 6 && await dialogs(); i++) { await page.keyboard.press('Escape'); await sleep(300); } };
      const tipNow = () => conv.evaluate(() => { const b = document.querySelector('[data-ccp-label]'); return b ? b.textContent : ''; }).catch(() => '');
      const asked = (cmd) => conv.evaluate((c) => /Allow this bash command\?/.test(document.body.innerText) && document.body.innerText.includes(c), cmd).catch(() => false);
      const allow = () => conv.locator('button, [role="button"]').filter({ hasText: /^\s*1\s*Yes\s*$/ }).first().click({ timeout: 5000 }).catch(() => {});
      const say = async (text) => {
        const before = model.seen.length;
        await conv.locator('[contenteditable][role="textbox"]').first().click();
        await page.keyboard.type(`Please ${text}.`);
        await page.keyboard.press('Enter');
        return before;
      };
      const rowOf = (needle) => conv.evaluate((n) => {
        const d = [...document.querySelectorAll('[role="dialog"]')].find((x) => [...x.querySelectorAll('h3')].some((h) => h.textContent.trim() === 'Agent map'));
        const row = d && [...d.querySelectorAll('button')].find((b) => b.querySelector(':scope > [class*="rowTitle_"]') && b.textContent.includes(n));
        if (!row) return null;
        const title = row.querySelector(':scope > [class*="rowTitle_"]'), k = Object.keys(row).find((x) => x.startsWith('__reactFiber$'));
        let given = null;
        for (let f = k ? row[k] : null, i = 0; f && i < 8 && given === null; f = f.return, i++) if (f.memoizedProps && f.memoizedProps.task) given = String(f.memoizedProps.task.description || '');
        return { text: title.textContent.trim(), cut: [...title.children].some((c) => c.scrollWidth > c.clientWidth), given };
      }, needle);
      const cardNow = () => conv.evaluate(() => {
        const d = [...document.querySelectorAll('[role="dialog"]')].filter((x) => x.getClientRects().length && x.querySelector('[class*="cardTitle_"]')).pop();
        if (!d) return null;
        const span = d.querySelector('[class*="cardTitle_"] > span:last-child'), cmd = d.querySelector('[data-ccp-task-cmd-text]');
        const size = parseFloat(getComputedStyle(span).fontSize) || 13;
        /* The command blocks on screen: this extension's, and from 2.1.336 the new look's own, whose sign is left out. */
        const blocks = [...d.querySelectorAll('[data-ccp-task-cmd], [data-task-command]')].filter((b) => b.getClientRects().length)
          .map((b) => (b.matches('[data-task-command]')
            ? { own: false, text: [...b.childNodes].filter((n) => !(n.nodeType === 1 && n.getAttribute('aria-hidden'))).map((n) => n.textContent).join('') }
            : { own: true, text: (b.querySelector('[data-ccp-task-cmd-text]') || {}).textContent || '' }));
        /* A line counts as cut when its text is wider than the line, or taller than the lines it is clamped to (the new
           look's call line). */
        const runsPast = (e) => e.scrollWidth > e.clientWidth || (/^\d/.test(getComputedStyle(e).webkitLineClamp) && e.scrollHeight > e.clientHeight);
        return { title: span.textContent.trim(), wraps: span.getBoundingClientRect().height > size * 1.8, cut: span.scrollWidth > span.clientWidth,
          command: cmd ? cmd.textContent : null, blocks, text: d.innerText.slice(0, 3000),
          calls: [...d.querySelectorAll('li[class*="toolCall_"]')].map((li) => ({ text: li.textContent.trim(), cut: [li, ...li.querySelectorAll('*')].some(runsPast) })) };
      });
      const openMapNow = async () => { await closeAll(); await conv.locator('button[data-agents-dot]').first().click({ timeout: 5000 }); };

      let before = await say(ASK_TO_BACKGROUND_WORDY);
      check(!!await until(() => model.seen.slice(before).some((x) => x.tool), 30000, 300), 'the fake model answers with a command in the background', model.seen.slice(before));
      if (await until(() => asked(WORDY_RUN), 8000, 500)) await allow();
      check(!!await until(settled, 60000, 500), 'the turn that put it in the background ends', { status: status() });
      /* Claude Code runs a command it treats as read-only, such as sleep, without asking; if it asks, the call is let
         through. */
      before = await say(ASK_FOR_REVIEWER);
      const turns = () => model.seen.slice(before).map((x) => x.review).filter(Boolean);
      const reported = await until(async () => { if (await asked(REVIEW_CALL.command)) await allow(); const s = turns(); return (s.includes('end') || s.includes('report')) && s; }, 90000, 500);
      check(!!reported, 'the reviewer makes its call, then gives its report', turns());
      if (!turns().includes('handback')) note('the CLI did not offer SubagentHandback to the reviewer, so it replied with its report and the card shows it as Claude Code does');
      check(!!await until(settled, 90000, 500), 'the conversation is idle once the report is in', { status: status() });

      await openMapNow();
      const taskRow = await until(() => rowOf(WORDY_DESCRIPTION.slice(0, 24)), 15000, 500);
      check(!!taskRow && taskRow.text === WORDY_DESCRIPTION && taskRow.cut, 'the command\'s row holds its whole description, cut short on screen by the row\'s width', taskRow);
      if (taskRow && taskRow.given !== null) note(taskRow.given === WORDY_DESCRIPTION ? 'the CLI named the task by its whole description' : `the CLI named the task "${taskRow.given}"`);
      await conv.locator('[role="dialog"] button').filter({ hasText: WORDY_DESCRIPTION.slice(0, 24) }).first().hover({ timeout: 5000 });
      const rowTip = await until(async () => { const x = await tipNow(); return x === WORDY_DESCRIPTION && x; }, 4000, 200);
      check(!!rowTip, 'hovering the row shows its whole description', { tip: await tipNow() });
      await shot('agent-map-full-row');
      const fitRow = await rowOf('Review the retry code');
      await conv.locator('[role="dialog"] button').filter({ hasText: 'Review the retry code' }).first().hover({ timeout: 5000 });
      await sleep(800);
      const fitTip = await tipNow();
      check(!!fitRow && !fitRow.cut && fitTip === '', 'hovering a row that fits shows nothing', { fitRow, fitTip });

      await conv.locator('[role="dialog"] button').filter({ hasText: WORDY_DESCRIPTION.slice(0, 24) }).first().click({ timeout: 5000 });
      const taskCard = await until(async () => { const c = await cardNow(); return c && c.command !== null && c; }, 8000, 300);
      check(!!taskCard && taskCard.title === WORDY_DESCRIPTION && taskCard.wraps && !taskCard.cut,
        'the command\'s card has its whole description as its title, on more than one line', taskCard || await cardNow());
      const shownCmd = taskCard && taskCard.blocks.length === 1 ? taskCard.blocks[0] : null;
      check(!!shownCmd && shownCmd.text === WORDY_RUN
        && (!shownCmd.own || (taskCard.text.indexOf('Command') >= 0 && taskCard.text.indexOf('Command') < taskCard.text.indexOf(WORDY_RUN))),
        'and the command it runs, once: under a label, or in the new look\'s own block where Claude Code shows one', taskCard);
      await shot('agent-map-task-card');
      await conv.locator('[role="dialog"] button').filter({ hasText: /^Stop$/ }).first().click({ timeout: 5000 }).catch(() => {});
      const stopped = await until(async () => { const f = await footer(); return f && !/\btasks?\b/.test(f.label) && f; }, 30000, 500);
      check(!!stopped, 'and its Stop ends it: the agents button no longer counts it', await footer());

      await openMapNow();
      if (await until(() => rowOf('Review the retry code'), 10000, 300)) {
        await conv.locator('[role="dialog"] button').filter({ hasText: 'Review the retry code' }).first().click({ timeout: 5000 });
      }
      const last = REVIEW_REPORT.split('\n').pop();
      const agentCard = await until(async () => { const c = await cardNow(); return c && c.calls.length && c.text.includes(last) && c; }, 10000, 300);
      check(!!agentCard && !/Read it there/.test(agentCard.text), 'the finished reviewer\'s card shows the report it handed back', agentCard || await cardNow());
      const callRow = agentCard && agentCard.calls.find((c) => c.text.includes(REVIEW_CALL.description));
      check(!!callRow, 'its tool call is listed with its whole description', agentCard && agentCard.calls);
      await conv.locator('[role="dialog"] li[class*="toolCall_"]').filter({ hasText: REVIEW_CALL.description.slice(0, 24) }).first().hover({ timeout: 5000 }).catch(() => {});
      /* Whether the call's line is cut depends on the look (after one line in the old, after two in the new) and on the
         window's width. */
      if (callRow && callRow.cut) {
        const callTip = await until(async () => { const x = await tipNow(); return x.includes(REVIEW_CALL.description) && x; }, 4000, 200);
        check(!!callTip, 'cut short on screen, the call shows its whole description on hover', { tip: await tipNow() });
      } else {
        await sleep(800);
        const none = await tipNow();
        check(none === '', 'shown whole on screen, the call has no hover label', { tip: none });
      }
      await shot('agent-map-agent-card');
      await closeAll();
      /* Claude Code's new look counts every agent the map holds, finished ones too, and says none is working: "None is
         working" through 2.1.335, "2 agents, none working" from 2.1.336. */
      const cleared = await until(async () => {
        const f = await footer();
        return status() === 'idle' && (!f || !/\b[1-9]\d* (task|timer)s?\b/.test(f.label)
          && (!/\b[1-9]\d* agents?\b/.test(f.label) || /\b[Nn]one (?:is )?working\b/.test(f.label))) && { f };
      }, 120000, 1000);
      check(!!cleared, 'once the command is stopped and the reviewer has finished, nothing is counted any more', { footer: await footer(), status: status() });
    });

    await step('work left running after a turn', async () => {
      if (!conv) throw new Error('the conversation did not open');
      const t = (await claudeTabs()).find((x) => titled(x.label, tab0.title));
      if (!t) throw new Error('the conversation\'s tab is gone');
      const sessions = path.join(profile.home, '.claude', 'sessions');
      const status = () => {
        let names = [];
        try { names = fs.readdirSync(sessions).filter((n) => n.endsWith('.json')); } catch (_) { return null; }
        for (const n of names) {
          try { const d = JSON.parse(fs.readFileSync(path.join(sessions, n), 'utf8')); if (d.sessionId === tab0.id) return d.status || null; } catch (_) { /* being written */ }
        }
        return null;
      };
      const tasks = path.join(profile.home, '.claude', 'plugins', 'data', DATA_NAME, `${tab0.id}.tasks`);
      const seen = () => ({ dots: null, status: status(), tasksFile: fs.existsSync(tasks) });
      const before = model.seen.length;
      /* The tab goes behind another editor before the turn ends. With work left running Claude Code does not mark the
         reply unread, and this extension does (src/activity.js, marksUnread). */
      model.hold();
      let hidden = false;
      try {
        await conv.locator('[contenteditable][role="textbox"]').first().click();
        await page.keyboard.type(`Please ${ASK_TO_BACKGROUND}.`);
        await page.keyboard.press('Enter');
        check(!!await until(() => model.seen.slice(before).some((x) => x.tool), 30000, 300), `the fake model answers with ${BG_RUN} put in the background`, model.seen.slice(before));
        await openNotes(t.column);
        hidden = !!await until(async () => { const x = (await claudeTabs()).find((y) => y.label === t.label); return x && !x.active; }, 5000, 200);
      } finally { model.release(); }
      /* Claude Code runs a command it treats as read-only, such as sleep, without asking. */
      const asking = await until(() => conv.evaluate((cmd) => /Allow this bash command\?/.test(document.body.innerText) && document.body.innerText.includes(cmd), BG_RUN), 8000, 500);
      if (asking) {
        note('Claude Code asked before running the command, so the tab came to the front to answer it, and the envelope after a turn that ended out of sight was not checked');
        await page.locator('.tabs-container .tab').filter({ hasText: t.label.slice(0, 16) }).first().click();
        await conv.locator('button, [role="button"]').filter({ hasText: /^\s*1\s*Yes\s*$/ }).first().click({ timeout: 5000 });
        hidden = false;
      }
      const started = Date.now();
      const ended = await until(() => status() === 'idle' && Date.now() - started > 2000, 60000, 500);
      check(!!ended, 'the turn that started the command ends while the command runs', seen());
      /* The windows look for work running every ten seconds. */
      const green = await until(async () => { const d = await dotsOn(t.label); return d && d.running >= 6 && status() === 'idle' && d; }, 25000, 500);
      check(!!green, 'with the turn over and the command still running, the tab\'s logo carries a green ring', Object.assign(seen(), { dots: await dotsOn(t.label) }));
      check(!!green && ringed(green.shape) && green.blue === 0, 'hollow in the middle, not a filled dot', green);
      const listGreen = await until(async () => { const d = await listDot(tab0); return d && d.dot === 'greenRing' && d; }, 10000, 500);
      check(!!listGreen, 'and its row in Agent Plus\'s session list draws the green ring', await listDot(tab0));
      if (hidden) {
        const both = await until(async () => (await claudeTabs()).find((y) => y.label.endsWith(ENVELOPE) && titled(y.label.replace(ENVELOPE, ''), tab0.title)), 15000, 500);
        check(!!both, 'after the turn ended out of sight with work still running, the tab\'s title ends in an envelope beside the ring', await claudeTabs());
        const listBoth = await until(async () => { const r = await rowParts(tab0); return r && r.unread && r; }, 10000, 500);
        check(!!listBoth, 'and its row in Agent Plus\'s session list has the envelope', await rowParts(tab0));
        /* While its background work runs, the conversation has not finished, so Agent Plus shows no notice for it yet.
           */
        const working = await until(() => { const a = attentionOf(tab0.id); return a && a.activity === 'background' && a; }, 20000, 300);
        const early = working ? await noticesWithin(tab0, 'finished') : null;
        check(!!working && !early.length, 'Agent Plus sees it running background work, so it shows no notice of it yet', { agentPlus: attentionOf(tab0.id), notices: early });
        await shot('tab-dot-background-unread');
        await page.locator('.tabs-container .tab').filter({ hasText: t.label.slice(0, 16) }).first().click();
        const read = await until(async () => { const d = await dotsOn(t.label); return !(await claudeTabs()).some((y) => y.label.endsWith(ENVELOPE)) && d && ringed(d.shape) && d; }, 20000, 500);
        check(!!read, 'brought to the front, the tab loses the envelope and keeps the ring', { tabs: await claudeTabs(), dots: await dotsOn(t.label) });
      }
      const ring = await tabLogo(t.label);
      if (ring && ringed(ring.count.shape)) base.compare('tab-dot-ring', ring.png);
      /* The footer's agents button and the agent map it opens. */
      const pill = await until(async () => { const f = await footer(); return f && f.dot === 'running' && /\b1 task\b/.test(f.label) && f; }, 20000, 500);
      check(!!pill && pill.colour === GREEN, 'the agents button counts the command as 1 task, its dot the tabs\' green', await footer());
      /* In the new look Claude Code's footer counts the command itself, and the page must not count it again. */
      check(!!pill && (pill.label.match(/\b\d+ tasks?\b/g) || []).length === 1, 'and counts it once', pill && pill.label);
      await shot('tab-dot-background-work');
      if (pill) {
        const map = await inMap((m) => m.own && m.own.ring && m);
        check(!!map.got && map.got.own.state === 'running' && map.got.own.border === GREEN, 'and the agent map\'s own row has the green ring', map.last && map.last.own);
      }
      /* The command ends 40 s after it started, Claude Code tells the conversation, and its answer ends that turn too. */
      const cleared = await until(async () => {
        const d = await dotsOn(t.label);
        return Date.now() - started > 45000 && status() === 'idle' && d && d.running === 0 && d.waiting === 0 && d;
      }, 120000, 1000);
      check(!!cleared, 'once the command has ended and the conversation has answered its notice, the dot goes', Object.assign(seen(), { dots: await dotsOn(t.label) }));
      /* Claude Code starts that last turn with a message of its own, which it draws no row for; the reply's duration
         runs from that message (src/page/99-sweep.js), not from the message typed 40 s before it. */
      const noticeReply = () => {
        let recs = [];
        try { recs = fs.readFileSync(transcriptOf(tab0), 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return {}; } }); } catch (_) { return null; }
        const at = recs.map((r) => r.type === 'user' && ((r.origin && r.origin.kind === 'task-notification') || JSON.stringify(r.message || '').includes('<task-notification'))).lastIndexOf(true);
        const reply = at < 0 ? null : recs.slice(at + 1).find((r) => r.type === 'assistant' && r.message && Array.isArray(r.message.content)
          && r.message.content.some((b) => b.type === 'text' && b.text.trim()));
        return reply && { from: Date.parse(recs[at].timestamp), at: Date.parse(reply.timestamp), origin: recs[at].origin && recs[at].origin.kind };
      };
      const told = await until(noticeReply, 15000, 500);
      /* That turn carries on what the conversation was asked to do, so it counts as the user's (src/relay.js
         lastTurnByUser) and Agent Plus may announce its reply. */
      const attentionItems = (id) => {
        const dir = path.join(profile.home, '.agent-work-plan', 'attention');
        let names = [];
        try { names = fs.readdirSync(dir).filter((n) => n.endsWith('.json')); } catch (_) { return []; }
        return names.map((n) => { try { return (JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')).items || []).find((x) => x.sessionId === id); } catch (_) { return null; } })
          .filter(Boolean);
      };
      const byUser = told && await until(() => { const it = attentionItems(tab0.id); return it.length && it.every((x) => x.lastTurnByUser !== false) && it; }, 15000, 500);
      check(!!byUser, 'the turn started by Claude Code\'s notice that the command ended counts as the user\'s',
        { told, items: attentionItems(tab0.id) });
      const tookMs = (ms) => {
        const s = Math.round(ms / 1000); if (s < 60) return `${s}s`;
        const mi = Math.floor(s / 60); return mi < 60 ? `${mi}m${s % 60 ? `${s % 60}s` : ''}` : `${Math.floor(mi / 60)}h${mi % 60}m`;
      };
      const wantTook = told && told.at > told.from ? tookMs(told.at - told.from) : '';
      const replyStamp = () => (told ? conv.evaluate((at) => {
        const fmt = (ms) => { const d = new Date(ms), p = (n) => String(n).padStart(2, '0'); return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };
        return [...document.querySelectorAll('[data-testid="assistant-message"] [data-ccp-ts]')].map((e) => e.getAttribute('data-ccp-ts').replace(/\u2060/g, ''))
          .find((x) => x.includes(fmt(at))) || null;
      }, told.at).catch(() => null) : null);
      const timedFrom = (x) => !!x && (wantTook ? new RegExp(`\\s${wantTook}(\\s|$)`).test(x) : !/\s\d+(h\d+m|m(\d+s)?|s)(\s|$)/.test(x.replace(/^\S+/, '')));
      const fromNotice = told && await until(async () => { const x = await replyStamp(); return timedFrom(x) && x; }, 20000, 500);
      check(!!fromNotice, 'the reply to Claude Code\'s notice that the command ended is timed from that notice, not from the message typed before it',
        { told, want: wantTook, shown: await replyStamp() });
      const greyFrom = Date.now();
      const grey = await until(async () => { const f = await footer(); return (!f || (f.dot !== 'running' && f.colour !== GREEN && !/\btasks?\b/.test(f.label))) && { f }; }, 30000, 1000);
      check(!!grey, 'and the agents button counts no task, its dot not green', { drawn: await footer(), now: await footerNow(), after: Date.now() - greyFrom });
      if (grey && grey.f) {
        const map = await inMap((m) => m.own && m);
        check(!!map.got && !map.got.own.ring && map.got.own.state !== 'running' && map.got.own.background !== GREEN, 'and the map\'s own row is grey, no ring', map.last && map.last.own);
      }
      await shot('tab-dot-background-done');
    });

    /* A helper started in the background keeps the dot green after the conversation has sent its reply. Claude Code
       2.1.326 keeps the session busy while the helper runs, and its Stop hook tells the plugin about the helper too. */
    await step('a helper left running after a turn', async () => {
      if (!conv) throw new Error('the conversation did not open');
      const t = (await claudeTabs()).find((x) => titled(x.label, tab0.title));
      if (!t) throw new Error('the conversation\'s tab is gone');
      const sessions = path.join(profile.home, '.claude', 'sessions');
      const status = () => {
        let names = [];
        try { names = fs.readdirSync(sessions).filter((n) => n.endsWith('.json')); } catch (_) { return null; }
        for (const n of names) {
          try { const d = JSON.parse(fs.readFileSync(path.join(sessions, n), 'utf8')); if (d.sessionId === tab0.id) return d.status || null; } catch (_) { /* being written */ }
        }
        return null;
      };
      const tasks = path.join(profile.home, '.claude', 'plugins', 'data', DATA_NAME, `${tab0.id}.tasks`);
      const seen = () => ({ status: status(), tasksFile: fs.existsSync(tasks) ? fs.readFileSync(tasks, 'utf8').slice(0, 400) : null });
      const turns = () => model.seen.slice(before).filter((x) => x.stream).map((x) => ({ helping: x.helping, tool: x.tool, parts: x.parts, result: x.result }));
      model.holdHelper();
      const before = model.seen.length;
      try {
        await conv.locator('[contenteditable][role="textbox"]').first().click();
        await page.keyboard.type(`Please ${ASK_FOR_HELPER}.`);
        await page.keyboard.press('Enter');
        check(!!await until(() => model.seen.slice(before).some((x) => x.tool), 30000, 300), 'the fake model answers with a helper started in the background', model.seen.slice(before));
        const helping = await until(() => model.seen.slice(before).some((x) => x.helping), 30000, 300);
        check(!!helping, 'Claude Code starts the helper, whose turns the fake model holds back', turns());
        /* The conversation is told the helper was launched and answers that with text, which ends what it had to say. */
        const replied = await until(() => model.seen.slice(before).some((x) => !x.helping && !x.tool && /Async agent launched/.test(x.result || '')), 30000, 300);
        check(!!replied, 'Claude Code runs the helper in the background, and the conversation sends its reply while the helper runs', turns());
        await sleep(5000);
        const green = await until(async () => { const d = await dotsOn(t.label); return d && d.running >= 6 && d; }, 25000, 500);
        check(!!green, 'with the reply sent and the helper still running, the tab\'s logo carries a green ring', Object.assign(seen(), { dots: await dotsOn(t.label) }));
        check(!!green && ringed(green.shape), 'hollow in the middle, not a filled dot', green);
        const listGreen = await until(async () => { const d = await listDot(tab0); return d && (d.dot === 'green' || d.dot === 'greenRing') && d; }, 10000, 500);
        check(!!listGreen, 'and so does its row in Agent Plus\'s session list', await listDot(tab0));
        const pill = await until(async () => { const f = await footer(); return f && f.dot === 'running' && /\b1 agent\b/.test(f.label) && f; }, 20000, 500);
        check(!!pill && pill.colour === GREEN, 'the agents button counts the helper as 1 agent, and its dot is the tabs\' green', await footer());
        if (pill) {
          const map = await inMap((m) => m.own && m.own.ring && m);
          check(!!map.got && map.got.own.state === 'running' && map.got.own.border === GREEN, 'and the agent map\'s own row has the green ring', map.last && map.last.own);
        }
        await shot('tab-dot-background-helper');
      } finally { model.releaseHelper(); }
      /* Released, the helper finishes, Claude Code tells the conversation, and its answer ends that turn too. */
      const cleared = await until(async () => {
        const d = await dotsOn(t.label);
        return status() === 'idle' && d && d.running === 0 && d.waiting === 0 && d;
      }, 90000, 1000);
      check(!!cleared, 'once the helper has finished and the conversation has answered its notice, the dot goes', Object.assign(seen(), { dots: await dotsOn(t.label) }));
      const greyFrom = Date.now();
      const grey = await until(async () => { const f = await footer(); return (!f || (f.dot !== 'running' && f.colour !== GREEN)) && { f }; }, 30000, 1000);
      check(!!grey, 'and the agents button\'s dot is no longer green', { drawn: await footer(), now: await footerNow(), after: Date.now() - greyFrom });

      /* When the user turns down a tool call of the main thread, Claude Code answers the call with a user message whose
         container holds only the "Tool interrupted" line. The helper's view below hides that container too. */
      const stops = () => conv.evaluate(() => document.querySelectorAll('[class*="interruptedMessage_"]').length);
      const stopsBefore = await stops(), asked = model.seen.length;
      await conv.locator('[contenteditable][role="textbox"]').first().click();
      await page.keyboard.type(`Please ${ASK_TO_RUN}.`);
      await page.keyboard.press('Enter');
      const question = await until(() => conv.evaluate((cmd) => /Allow this bash command\?/.test(document.body.innerText) && document.body.innerText.includes(cmd), RUN), 30000, 500);
      check(!!question, `a message asking to run the tests brings Claude Code's prompt to allow ${RUN}`, model.seen.slice(asked));
      if (question) await conv.locator('button, [role="button"]').filter({ hasText: /^\s*3\s*No\s*$/ }).first().click({ timeout: 5000 });
      const cut = await until(async () => status() === 'idle' && await stops() > stopsBefore
        && await conv.evaluate(() => !/Allow this bash command\?/.test(document.body.innerText)), 30000, 500);
      check(!!cut, 'answering No closes the question, ends the turn, and Claude Code marks the tool call as interrupted',
        { status: status(), before: stopsBefore, now: await stops() });

      /* The helper's view hides the main thread's messages, which leaves the list shorter than the panel; back to All,
         the list is where it was. The view menu lists the sub-agents after All and Main, so its last row is a helper. */
      const list = () => conv.evaluate(() => {
        const sc = document.querySelector('[class*="messagesContainer_"]');
        return sc && { top: Math.round(sc.scrollTop), gap: Math.round(sc.scrollHeight - sc.scrollTop - sc.clientHeight), room: sc.scrollHeight - sc.clientHeight };
      });
      const viewTo = async (last) => {
        await conv.locator('[data-ccp-view]').first().click({ timeout: 5000 });
        const row = last ? conv.locator('#ccp-view-menu > div').last() : conv.locator('#ccp-view-menu > div').filter({ hasText: /^All$/ }).first();
        await row.click({ timeout: 5000 });
        await sleep(1500);
        return list();
      };
      const shown = await until(async () => (await conv.locator('[data-ccp-view]').count()) > 0, 20000, 500);
      check(!!shown, 'the footer has the view filter');
      if (shown) {
        await conv.evaluate(() => { const sc = document.querySelector('[class*="messagesContainer_"]'); if (sc) sc.scrollTop = sc.scrollHeight; });
        await sleep(800);
        const atEnd = await list(), helperView = await viewTo(true), endBack = await viewTo(false);
        check(!!atEnd && atEnd.room > 0 && atEnd.gap <= 6 && !!endBack && endBack.gap <= 6,
          'left at its end, the conversation is there again after the helper\'s view and All', { atEnd, helperView, endBack });
        const mid = atEnd ? Math.round(atEnd.room / 2) : 0;
        await conv.evaluate((y) => { const sc = document.querySelector('[class*="messagesContainer_"]'); if (sc) sc.scrollTop = y; }, mid);
        await sleep(800);
        const midView = await viewTo(true), midBack = await viewTo(false);
        check(!!midBack && Math.abs(midBack.top - mid) <= 6, 'and one left half way down goes back there too', { mid, midView, midBack });
        /* The helper ran in the background, so none of its messages are on the page, and its view should draw nothing
           of the main thread. */
        const drawnIn = () => conv.evaluate(() => {
          const of = (sel) => [...document.querySelectorAll(sel)], drawn = (sel) => of(sel).filter((e) => e.getClientRects().length > 0).length;
          return { held: drawn('[data-transcript-message]'), messages: of('[data-transcript-message]').length,
            folds: drawn('[data-testid="focus-fold-row"]'), foldRows: of('[data-testid="focus-fold-row"]').length };
        });
        await viewTo(true);
        const plainView = await drawnIn();
        check(!!plainView && plainView.messages > 0 && plainView.held === 0, 'in the helper\'s view no container of a main-thread message is drawn', plainView);
        await viewTo(false);
        const focus = conv.locator('[data-ccp-focus-btn]').first();
        const wasOn = await focus.getAttribute('data-ccp-fold') === 'folded';
        if (!wasOn) await focus.click();
        const allFolded = await until(async () => { const d = await drawnIn(); return d && d.folds > 0 && d; }, 15000, 500);
        check(!!allFolded, 'with Focus view on, All draws the main thread\'s fold rows', await drawnIn());
        if (allFolded) {
          await viewTo(true);
          const helperFolded = await until(async () => { const d = await drawnIn(); return d && d.foldRows > 0 && d.folds === 0 && d; }, 10000, 500);
          check(!!helperFolded, 'and the helper\'s view draws none of them', await drawnIn());
          await viewTo(false);
          const backFolded = await until(async () => { const d = await drawnIn(); return d && d.folds === allFolded.folds && d; }, 10000, 500);
          check(!!backFolded, 'and back on All the same ones are drawn again', { before: allFolded, now: await drawnIn() });
        }
        if (!wasOn) await focus.click();
        await sleep(800);
      }
    });

    /* A program started with setsid leads a session of its own, outside Claude Code's account of its background work.
       It is found through /proc, so on Linux only: the dot stays green while it runs, the agent map lists it, and once
       it is gone the conversation is told. A program that a tool leaves running for itself, which carries the
       conversation's id but which none of its commands names, is not counted, listed or reported. */
    await step('a command left running detached', async () => {
      if (process.platform !== 'linux') { note('a detached command is found through /proc, so this runs on Linux only'); return; }
      if (!conv) throw new Error('the conversation did not open');
      const t = (await claudeTabs()).find((x) => titled(x.label, tab0.title));
      if (!t) throw new Error('the conversation\'s tab is gone');
      const sessions = path.join(profile.home, '.claude', 'sessions');
      const status = () => {
        let names = [];
        try { names = fs.readdirSync(sessions).filter((n) => n.endsWith('.json')); } catch (_) { return null; }
        for (const n of names) {
          try { const d = JSON.parse(fs.readFileSync(path.join(sessions, n), 'utf8')); if (d.sessionId === tab0.id) return d.status || null; } catch (_) { /* being written */ }
        }
        return null;
      };
      const foreignMark = `CLAUDE_CODE_SESSION_ID=${tab0.id}`;
      const foreignPids = () => fs.readdirSync('/proc').filter((x) => /^\d+$/.test(x)).filter((x) => {
        try {
          return fs.readFileSync(`/proc/${x}/cmdline`, 'utf8').includes('idle-helper.pl') && fs.readFileSync(`/proc/${x}/environ`, 'utf8').split('\0').includes(foreignMark);
        } catch (_) { return false; }
      }).map(Number);
      // No command of the fake model contains this script's name.
      const helper = path.join(profile.folder, 'idle-helper.pl');
      fs.writeFileSync(helper, 'sleep 600;\n');
      const started = require('child_process').spawnSync('sh', ['-c', 'setsid perl "$0" < /dev/null > /dev/null 2>&1 &', helper],
        { env: Object.assign({}, env, { CLAUDE_CODE_SESSION_ID: tab0.id }), cwd: profile.folder, encoding: 'utf8' });
      check(!!await until(() => foreignPids().length === 1, 10000, 200), 'a program carrying the conversation\'s id that none of its commands names is running',
        { pids: foreignPids(), status: started.status, error: String(started.error || ''), stderr: started.stderr });
      const before = model.seen.length;
      await conv.locator('[contenteditable][role="textbox"]').first().click();
      await page.keyboard.type(`Please ${ASK_TO_DETACH}.`);
      await page.keyboard.press('Enter');
      check(!!await until(() => model.seen.slice(before).some((x) => x.tool), 30000, 300), 'the fake model answers with a command left running with setsid', model.seen.slice(before));
      const asking = await until(() => conv.evaluate(() => /Allow this bash command\?/.test(document.body.innerText) && document.body.innerText.includes('setsid')), 8000, 500);
      if (asking) await conv.locator('button, [role="button"]').filter({ hasText: /^\s*1\s*Yes\s*$/ }).first().click({ timeout: 5000 });
      const ended = await until(() => status() === 'idle', 60000, 500);
      check(!!ended, 'the turn that started it ends while it runs', { status: status() });
      const green = await until(async () => { const d = await dotsOn(t.label); return d && d.running >= 6 && status() === 'idle' && d; }, 25000, 500);
      check(!!green, 'with the turn over and the detached command running, the tab\'s logo carries a green ring', { status: status(), dots: await dotsOn(t.label) });
      check(!!green && ringed(green.shape), 'hollow in the middle, not a filled dot', green);
      const listGreen = await until(async () => { const d = await listDot(tab0); return d && (d.dot === 'green' || d.dot === 'greenRing') && d; }, 10000, 500);
      check(!!listGreen, 'and so does its row in Agent Plus\'s session list', await listDot(tab0));
      const button = conv.locator('button, [role="button"]').filter({ hasText: /\b1 detached\b/ }).first();
      const labelled = await until(() => button.isVisible().catch(() => false), 20000, 500);
      check(!!labelled, 'the Agents button counts it as 1 detached', await conv.evaluate(() => document.body.innerText.slice(-400)));
      const pill = await until(async () => { const f = await footer(); return f && f.dot === 'running' && f; }, 10000, 500);
      check(!!pill && pill.colour === GREEN && /\b1 detached\b/.test(pill.label), 'and its dot is the tabs\' green', await footer());
      if (labelled) {
        await button.click({ timeout: 5000 });
        const listed = await until(async () => {
          const sec = mapSection(await mapLook(), 'Detached commands');
          return sec && sec.head.count === '1' && sec.cards.length === 1 && sec.cards[0].title === 'sleep 45' && /^pid \d+ · started \d\d:\d\d · /.test(sec.cards[0].meta) && sec;
        }, 10000, 500);
        check(!!listed && cardsInForm({ cards: listed.cards }) && listed.cards[0].dot === 'running' && listed.cards[0].hint === `sleep 45\n${listed.cards[0].meta}`,
          'the agent map lists the command under DETACHED COMMANDS 1, a card titled by its program with its pid, start and running time, and the whole command line on hover',
          listed || await mapLook());
        await shot('agent-map-detached');
        await page.keyboard.press('Escape');
      }
      const told = await until(() => model.seen.slice(before).some((x) => /left running detached is no longer running/.test(x.ask || '')), 150000, 1000);
      check(!!told, 'once it is gone, the conversation is told, which starts a turn', model.seen.slice(before).map((x) => (x.ask || '').slice(0, 120)));
      const cleared = await until(async () => {
        const d = await dotsOn(t.label);
        return status() === 'idle' && d && d.running === 0 && d.waiting === 0 && d;
      }, 60000, 1000);
      check(!!cleared, 'and once that turn is answered, the dot goes', { status: status(), dots: await dotsOn(t.label) });
      check(foreignPids().length === 1 && !model.seen.slice(before).some((x) => /idle-helper/.test(x.ask || '')),
        'that program still runs, and was neither counted nor reported', foreignPids());
      for (const pid of foreignPids()) { try { process.kill(pid, 'SIGTERM'); } catch (_) { /* gone */ } }
      try { fs.rmSync(helper, { force: true }); } catch (_) { /* still running */ }
    });

    /* A `claude -p` worker started through a shell that stays behind as its parent, as a `( setsid nohup ... claude -p
       ... & )` launch leaves one, and a command put in the background beside it. The worker is a script named claude
       that writes a session record of the CLI's shape (WORKER_SCRIPT in lib/fake-model.js), so its session id is printed
       nowhere. It is found through /proc, so on Linux only. */
    await step('a claude -p worker and a command in the background', async () => {
      if (process.platform !== 'linux') { note('a worker is found through /proc, so this runs on Linux only'); return; }
      if (!conv) throw new Error('the conversation did not open');
      const t = (await claudeTabs()).find((x) => titled(x.label, tab0.title));
      if (!t) throw new Error('the conversation\'s tab is gone');
      const sessions = path.join(profile.home, '.claude', 'sessions');
      const status = () => {
        let names = [];
        try { names = fs.readdirSync(sessions).filter((n) => n.endsWith('.json')); } catch (_) { return null; }
        for (const n of names) {
          try { const d = JSON.parse(fs.readFileSync(path.join(sessions, n), 'utf8')); if (d.sessionId === tab0.id) return d.status || null; } catch (_) { /* being written */ }
        }
        return null;
      };
      const WORKER = 'c0ffee00-1111-4222-8333-444444444444', SECONDS = 100;
      const bin = path.join(profile.home, 'fake-bin');
      fs.mkdirSync(bin, { recursive: true });
      fs.writeFileSync(path.join(bin, 'claude'), WORKER_SCRIPT(WORKER, SECONDS), { mode: 0o755 });
      const ask = async (text, shown) => {
        const before = model.seen.length;
        await conv.locator('[contenteditable][role="textbox"]').first().click();
        await page.keyboard.type(`Please ${text}.`);
        await page.keyboard.press('Enter');
        check(!!await until(() => model.seen.slice(before).some((x) => x.tool), 30000, 300), `the fake model answers "${text}" with a Bash call`, model.seen.slice(before));
        const asking = await until(() => conv.evaluate((c) => /Allow this bash command\?/.test(document.body.innerText) && document.body.innerText.includes(c), shown), 8000, 500);
        if (asking) await conv.locator('button, [role="button"]').filter({ hasText: /^\s*1\s*Yes\s*$/ }).first().click({ timeout: 5000 });
        await sleep(2000);
        check(!!await until(() => status() === 'idle', 60000, 500), `the turn that ran "${text}" ends while its command runs`, { status: status() });
        return before;
      };
      const started = Date.now();
      const from = await ask(ASK_FOR_WORKER, 'fake-bin');
      await ask(ASK_TO_BACKGROUND, BG_RUN);
      const backgrounded = Date.now();
      const green = await until(async () => { const f = await footer(); return f && f.dot === 'running' && /\b1 task\b/.test(f.label) && /\b1 worker\b/.test(f.label) && f; }, 40000, 500);
      check(!!green && green.colour === GREEN && !/detached/.test(green.label),
        'with the turn over, the agents button counts the command and the worker once each, not the worker\'s shell, and its dot is the tabs\' green', await footer());
      const ring = await until(async () => { const d = await dotsOn(t.label); return d && d.running >= 6 && d; }, 25000, 500);
      check(!!ring && ringed(ring.shape), 'and the tab\'s logo carries the green ring, hollow in the middle', await dotsOn(t.label));
      await shot('agents-button-work-running');
      if (green) {
        await conv.locator('button[data-agents-dot]').first().click({ timeout: 5000 });
        const listed = await until(async () => { const m = await mapState(), look = await mapLook(), sec = mapSection(look, 'claude -p sessions');
          return sec && sec.cards.some((c) => c.title === WORKER_NAME) && { m, look, sec }; }, 10000, 500);
        const card = listed && listed.sec.cards.find((c) => c.title === WORKER_NAME);
        check(!!card && listed.sec.head.count === '1' && card.dot === 'running' && /^pid \d+ · started /.test(card.meta) && card.hint === `claude -p session ${WORKER} · running\n${card.meta}`
          && cardsInForm({ cards: listed.sec.cards }) && !mapSection(listed.look, 'Detached commands'),
          'the agent map lists the worker by name under claude -p SESSIONS 1, with its pid and start time and its session id and state on hover, and does not list the shell it runs in',
          listed ? listed.sec : await mapLook());
        const own = listed && listed.m.own;
        check(!!own && own.state === 'running' && own.ring && own.border === GREEN, 'the map\'s own row has a green ring', own);
        await shot('agent-map-work-running');
        await page.keyboard.press('Escape');
        await sleep(500);
      }
      /* The command ends after 40 s and the worker after SECONDS; each end starts a turn that is answered at once. */
      const told = await until(() => model.seen.slice(from).some((x) => /left running detached is no longer running/.test(x.ask || '')),
        Math.max(started + SECONDS * 1000, backgrounded + 40000) - Date.now() + 90000, 1000);
      check(!!told, 'once the worker has finished, the conversation is told its shell has stopped', model.seen.slice(from).map((x) => (x.ask || '').slice(0, 120)));
      const grey = await until(async () => {
        const f = await footer(), d = await dotsOn(t.label);
        return status() === 'idle' && d && d.running === 0 && (!f || (f.dot !== 'running' && !/\b(task|worker)s?\b/.test(f.label))) && { f, d };
      }, 90000, 1000);
      check(!!grey, 'once both have ended and the conversation has answered, the button counts neither and its dot is not green, and the tab\'s dot is gone',
        { footer: await footer(), dots: await dotsOn(t.label), status: status() });
      const f = await footer();
      if (!f) { note('the agents button is gone with nothing left to count, so there is no grey dot to look at'); return; }
      check(f.colour !== GREEN, 'the button\'s dot is grey', f);
      await shot('agents-button-work-ended');
      await conv.locator('button[data-agents-dot]').first().click({ timeout: 5000 });
      const m = await until(async () => { const x = await mapState(); return x.own && x; }, 10000, 500);
      check(!!m && m.own.state === 'idle' && !m.own.ring && !mapSection(await mapLook(), 'claude -p sessions'), 'and the map\'s own row is grey, with no worker listed', m && m.own);
      await shot('agent-map-work-ended');
      await page.keyboard.press('Escape');
    });

    /* The live session records under ~/.claude/sessions whose processes run, as `claude agents` lists them. */
    const liveRecords = () => {
      const dir = path.join(profile.home, '.claude', 'sessions');
      let names = [];
      try { names = fs.readdirSync(dir).filter((n) => /^\d+\.json$/.test(n)); } catch (_) { return []; }
      return names.map((n) => { try { return JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')); } catch (_) { return null; } })
        .filter((d) => d && Number.isInteger(d.pid) && (() => { try { process.kill(d.pid, 0); return true; } catch (e) { return !!(e && e.code === 'EPERM'); } })());
    };
    /* The status of the conversation's own Claude Code process (not a `claude -p` or `claude --bg` one), or null. */
    const sessionStatus = (id) => {
      const r = liveRecords().find((d) => d.sessionId === id && d.kind !== 'bg' && !/^sdk-/.test(d.entrypoint || ''));
      return r ? r.status || null : null;
    };
    /* Claude Code's own command line in this run's extensions, and the environment that sends its turns to the fake model. */
    const claudeCli = () => {
      const dir = fs.readdirSync(profile.exts).find((n) => n.startsWith('anthropic.claude-code-'));
      return dir ? path.join(profile.exts, dir, 'resources', 'native-binary', process.platform === 'win32' ? 'claude.exe' : 'claude') : '';
    };
    const modelEnv = () => Object.assign({}, env, { ANTHROPIC_BASE_URL: model.url, ANTHROPIC_API_KEY: fakeHome.KEY,
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', DISABLE_AUTOUPDATER: '1' });

    /* A `claude --bg` session the conversation starts, through the stand-in of lib/fake-model.js (BG_SESSION_SCRIPT):
       a session record of kind "bg" and the job's state under ~/.claude/jobs. Nothing here reads /proc, so it runs on every
       platform. */
    await step('a claude --bg session', async () => {
      if (!conv) throw new Error('the conversation did not open');
      const t = (await claudeTabs()).find((x) => titled(x.label, tab0.title));
      if (!t) throw new Error('the conversation\'s tab is gone');
      const SECONDS = 60;
      const bin = path.join(profile.home, 'fake-bg');
      fs.mkdirSync(bin, { recursive: true });
      fs.writeFileSync(path.join(bin, 'claude'), BG_SESSION_SCRIPT(SECONDS), { mode: 0o755 });
      const GREEN = `rgb(${DOTS.running.join(', ')})`;
      const pill = () => conv.evaluate(() => {
        const b = document.querySelector('button[data-agents-dot]');
        if (!b) return null;
        const dot = b.querySelector('[data-status-dot]');
        /* While its hover label shows, the new look moves the button's title to data-tip. */
        return { dot: b.getAttribute('data-agents-dot'), label: b.getAttribute('aria-label') || '', title: b.getAttribute('title') || b.getAttribute('data-tip') || '',
          colour: dot ? getComputedStyle(dot).backgroundColor : '' };
      });
      const map = () => conv.evaluate(() => {
        const own = document.querySelector('[class*="rowMain_"] [data-status-dot]'), s = own && getComputedStyle(own);
        return { text: document.body.innerText.slice(-3000), own: own ? { state: own.getAttribute('data-status-dot'),
          ring: /statusDotElsewhere/.test(own.className), border: s.borderTopColor } : null };
      });
      const jobs = () => { try { return fs.readdirSync(path.join(profile.home, '.claude', 'jobs')); } catch (_) { return []; } };
      const before = model.seen.length, jobsBefore = jobs();
      await conv.locator('[contenteditable][role="textbox"]').first().click();
      await page.keyboard.type(`Please ${ASK_FOR_BG_SESSION}.`);
      await page.keyboard.press('Enter');
      check(!!await until(() => model.seen.slice(before).some((x) => x.tool), 30000, 300), 'the fake model answers with a Bash call of claude --bg', model.seen.slice(before));
      const asking = await until(() => conv.evaluate(() => /Allow this bash command\?/.test(document.body.innerText) && document.body.innerText.includes('--bg')), 8000, 500);
      if (asking) await conv.locator('button, [role="button"]').filter({ hasText: /^\s*1\s*Yes\s*$/ }).first().click({ timeout: 5000 });
      const started = Date.now();
      const job = await until(() => jobs().find((j) => !jobsBefore.includes(j)), 30000, 500);
      const ended = await until(() => sessionStatus(tab0.id) === 'idle' && model.seen.slice(before).some((x) => x.stream && !x.tool && (x.parts || []).includes('tool_result')), 60000, 500);
      check(!!job && !!ended, 'the turn that started the session ends while it runs', { job, status: sessionStatus(tab0.id), bg: liveRecords().filter((r) => r.kind === 'bg') });
      const running = await until(async () => { const f = await pill(); return f && f.dot === 'running' && /\b1 bg\b/.test(f.label) && f; }, 40000, 500);
      check(!!running && running.colour === GREEN, 'with the turn over, the agents button counts it as 1 bg, and its dot is the tabs\' green', await pill());
      const ring = await until(async () => { const d = await dotsOn(t.label); return d && d.running >= 6 && d; }, 25000, 500);
      check(!!ring, 'and the tab\'s logo carries the green ring', await dotsOn(t.label));
      const listRing = await until(async () => { const d = await listDot(tab0); return d && (d.dot === 'green' || d.dot === 'greenRing') && d; }, 10000, 500);
      check(!!listRing, 'and so does its row in Agent Plus\'s session list', await listDot(tab0));
      await shot('agents-button-bg-running');
      if (running) {
        await conv.locator('button[data-agents-dot]').first().click({ timeout: 5000 });
        const listed = await until(async () => { const m = await map(), sec = mapSection(await mapLook(), 'claude --bg sessions');
          return sec && sec.head.count === '1' && sec.cards.some((c) => c.title === BG_SESSION_NAME) && { m, sec }; }, 10000, 500);
        const card = listed && listed.sec.cards[0];
        check(!!card && card.dot === 'running' && card.meta.startsWith('running') && card.meta.endsWith(job) && cardsInForm({ cards: listed.sec.cards })
          && !!listed.m.own && listed.m.own.state === 'running' && listed.m.own.ring && listed.m.own.border === GREEN,
          'the agent map lists the session under claude --bg SESSIONS 1, a card with a green dot saying running and its job id, and the map\'s own row has a green ring',
          listed ? { sec: listed.sec, own: listed.m.own } : await map());
        await shot('agent-map-bg-running');
        await page.keyboard.press('Escape');
        await sleep(500);
      }
      /* The session ends SECONDS after it started; the conversation is told through its inbox, which native Windows does
         not offer (src/stewards.js post()). */
      const notice = /notice, not a message from the user: news of a `claude --bg` session this conversation started/;
      if (process.platform !== 'win32') {
        const told = await until(() => model.seen.slice(before).some((x) => notice.test(x.ask || '')), started + SECONDS * 1000 - Date.now() + 90000, 1000);
        check(!!told, 'once it has finished, the conversation is told, which starts a turn', model.seen.slice(before).map((x) => (x.ask || '').slice(0, 160)));
      }
      const done = await until(async () => {
        const f = await pill(), d = await dotsOn(t.label);
        return Date.now() - started > SECONDS * 1000 && sessionStatus(tab0.id) === 'idle' && d && d.running === 0 && f && f.dot !== 'running' && /\b1 bg done\b/.test(f.label) && { f, d };
      }, started + SECONDS * 1000 - Date.now() + 120000, 1000);
      check(!!done && done.f.colour !== GREEN, 'once it has finished, the agents button says 1 bg done and its dot is grey, and the tab\'s dot is gone',
        { pill: await pill(), dots: await dotsOn(t.label), status: sessionStatus(tab0.id) });
      /* The new look shows an idle button's name only in its hover text, so that text has to start with 1 bg done
         too. */
      if (process.env.CLAUDE_CODE_PLUS_UI_NEW_LOOK === '1') {
        check(!!done && /^1 bg done · /.test(done.f.title), 'and its hover text starts with 1 bg done', done ? done.f : await pill());
      }
      if (process.platform === 'win32') note(`on native Windows the conversation is not told that the session ended: ${model.seen.slice(before).some((x) => notice.test(x.ask || '')) ? 'it was told' : 'it was not told'}`);
      await shot('agents-button-bg-done');
      if (done) {
        await conv.locator('button[data-agents-dot]').first().click({ timeout: 5000 });
        /* The result is in the session's folded row, which innerText leaves out. */
        const result = () => conv.evaluate(() => [...document.querySelectorAll('details pre')].some((p) => p.textContent.includes('The nightly report is written')));
        const over = await until(async () => { const m = await map(), sec = mapSection(await mapLook(), 'claude --bg sessions');
          return sec && sec.cards.length === 1 && sec.cards[0].dot === 'idle' && sec.cards[0].meta.startsWith('done') && await result() && { m, sec }; }, 10000, 500);
        check(!!over && !!over.m.own && over.m.own.state === 'idle' && !over.m.own.ring, 'the map keeps it as done, with a grey dot and its result, and the map\'s own row is grey',
          over ? { sec: over.sec, own: over.m.own } : await map());
        const usd = '$' + BG_SESSION_COST.toFixed(2);
        check(!!over && over.sec.cards[0].meta.split(' · ').includes(usd), `and the session's card shows ${usd}, the cost its CLI wrote when it ended`,
          over ? over.sec.cards[0] : null);
        await shot('agent-map-bg-done');
        await page.keyboard.press('Escape');
        await sleep(500);
        /* Account & usage lists, under this conversation, how many sessions it started and what they cost. */
        await exec('workbench.view.extension.agentPlusSessions');
        const sl = await frameWhere(() => !!document.querySelector('.sl-root .sl-new'), 30000);
        if (sl) {
          await openAccount(sl);
          const acct = await until(() => sl.evaluate(() => { const a = document.querySelector('.sl-section[data-key="account"]');
            return a && /Detached sessions/.test(a.innerText) && a.innerText; }), 20000, 500);
          check(!!acct && new RegExp(`Detached sessions\\s*1 · \\${usd}`).test(acct), `Account & usage has a Detached sessions row: 1 · ${usd}`, acct || null);
          await openList();
        } else check(false, 'Agent Plus\'s session list opened for Account & usage', null);
        await exec('claude-vscode.editor.open', tab0.id);
      }
      /* claudeCodePlus.show.backgroundSessions off leaves the session out of the button and the map. */
      const setShow = (v) => call(`await vscode.workspace.getConfiguration('claudeCodePlus').update('show.backgroundSessions', arg === null ? undefined : arg,
        vscode.ConfigurationTarget.Global); return true;`, v);
      await setShow(false);
      try {
        const gone = await until(async () => { const f = await pill(); return (!f || !/\bbg\b/.test(f.label)) && { f }; }, 20000, 500);
        check(!!gone, 'with claudeCodePlus.show.backgroundSessions off, the agents button no longer counts it', await pill());
      } finally { await setShow(null); }
      check(!!await until(async () => { const f = await pill(); return f && /\b1 bg done\b/.test(f.label); }, 20000, 500), 'and turned back on, it does again', await pill());
    });

    /* The same stand-in launched by a command the conversation put in the background, one that waits first, as a launch
       held back until something else has landed does. The call's result names only the file the command writes, `tail
       -3` leaves only the CLI's three hints in that file, and the session starts after that result is in the
       transcript, so no row of the transcript says which session it is. The sessions of the step before are put aside
       for this one, so that it counts its own alone, and put back after it, as that step left them; its own is put
       aside then. */
    await step('a claude --bg session launched by a background command', async () => {
      if (!conv) throw new Error('the conversation did not open');
      const t = (await claudeTabs()).find((x) => titled(x.label, tab0.title));
      if (!t) throw new Error('the conversation\'s tab is gone');
      const SECONDS = 90;
      const bin = path.join(profile.home, 'fake-bg');
      fs.mkdirSync(bin, { recursive: true });
      fs.writeFileSync(path.join(bin, 'claude'), BG_SESSION_SCRIPT(SECONDS), { mode: 0o755 });
      const jobsDir = path.join(profile.home, '.claude', 'jobs'), aside = path.join(profile.home, 'jobs-aside');
      /* Claude Code keeps files of its own there too, such as pins.json. */
      const jobs = () => { try { return fs.readdirSync(jobsDir).filter((n) => /^[0-9a-f]{8}$/.test(n)); } catch (_) { return []; } };
      const transcript = transcriptOf(tab0);
      const read = (from = 0) => { try { return fs.readFileSync(transcript).subarray(from).toString('utf8'); } catch (_) { return ''; } };
      /* The output file a background command's result names, and when that result was written. */
      const resultIn = (text) => {
        for (const line of text.split('\n')) {
          if (!line.includes('Output is being written to')) continue;
          let row;
          try { row = JSON.parse(line); } catch (_) { continue; }
          for (const b of row && row.message && Array.isArray(row.message.content) ? row.message.content : []) {
            const body = b && b.type === 'tool_result'
              ? (typeof b.content === 'string' ? b.content : (b.content || []).map((c) => (c && c.text) || '').join('')) : '';
            const m = /Output is being written to: (\S+\.output)/.exec(body);
            if (m) return { file: m[1], at: Date.parse(row.timestamp) };
          }
        }
        return null;
      };
      const cliWords = (id) => [`backgrounded · ${id}`, `backgrounded \\u00b7 ${id}`, `claude attach ${id}`, `claude logs ${id}`, `claude stop ${id}`]
        .filter((w) => read().includes(w));
      const earlier = jobs();
      fs.mkdirSync(aside, { recursive: true });
      for (const j of earlier) fs.renameSync(path.join(jobsDir, j), path.join(aside, j));
      let job = null, created = NaN;
      try {
        const from = fs.existsSync(transcript) ? fs.statSync(transcript).size : 0, before = model.seen.length;
        await conv.locator('[contenteditable][role="textbox"]').first().click();
        await page.keyboard.type(`Please ${ASK_FOR_BG_OUTPUT}.`);
        await page.keyboard.press('Enter');
        check(!!await until(() => model.seen.slice(before).some((x) => x.tool), 30000, 300), 'the fake model answers with a Bash call run in the background that launches claude --bg',
          model.seen.slice(before));
        const asking = await until(() => conv.evaluate(() => /Allow this bash command\?/.test(document.body.innerText) && document.body.innerText.includes('tail -3')), 8000, 500);
        if (asking) await conv.locator('button, [role="button"]').filter({ hasText: /^\s*1\s*Yes\s*$/ }).first().click({ timeout: 5000 });
        const result = await until(() => resultIn(read(from)), 30000, 500);
        /* The transcript has the call's result before the CLI sends it back to the model. */
        const told = await until(() => model.seen.slice(before).some((x) => /^Command running in background with ID: /.test(x.result || '')), 30000, 300);
        check(!!result && told,
          'Claude Code runs it as a background command, and the call\'s result names the file the command writes', { result, results: model.seen.slice(before).map((x) => x.result) });
        job = await until(() => jobs()[0], 60000, 500) || null;
        if (job) { try { created = Date.parse(JSON.parse(fs.readFileSync(path.join(jobsDir, job, 'state.json'), 'utf8')).createdAt); } catch (_) { /* read below */ } }
        check(!!job && !!result && created - result.at > 5000,
          'the session starts more than 5 s after that result, past the leeway in which a session is tied to a call by the prompt in its command',
          { job, created: isFinite(created) ? new Date(created).toISOString() : null, result: result && isFinite(result.at) ? new Date(result.at).toISOString() : null });
        if (!job || !result) return;
        const hints = () => {
          let s;
          try { s = fs.readFileSync(result.file, 'utf8'); } catch (_) { return null; }
          return ['attach', 'logs', 'stop'].every((w) => s.includes(`claude ${w} ${job}`)) && !s.includes('backgrounded') ? s : null;
        };
        /* The command is over once tail has written the hints. Claude Code then tells the conversation, which answers. */
        const running = await until(async () => {
          const f = await footer();
          return !!hints() && sessionStatus(tab0.id) === 'idle' && f && f.dot === 'running' && /\b1 bg\b(?! done)/.test(f.label) && !/\btasks?\b/.test(f.label) && f;
        }, 90000, 500);
        check(!!running && running.colour === GREEN && !cliWords(job).length,
          'with the command over and its output file holding the CLI\'s hints alone, the agents button counts the session as 1 bg and no task, its dot the tabs\' green, while the transcript has none of the CLI\'s words for it',
          { footer: await footer(), file: result.file, output: hints(), status: sessionStatus(tab0.id), words: cliWords(job) });
        const ring = await until(async () => { const d = await dotsOn(t.label); return d && d.running >= 6 && d; }, 25000, 500);
        check(!!ring && ringed(ring.shape), 'and the tab\'s logo carries the green ring, hollow in the middle', await dotsOn(t.label));
        const listRing = await until(async () => { const d = await listDot(tab0); return d && (d.dot === 'green' || d.dot === 'greenRing') && d; }, 10000, 500);
        check(!!listRing, 'and so does its row in Agent Plus\'s session list', await listDot(tab0));
        await shot('agents-button-bg-output-running');
        const button = conv.locator('button[data-agents-dot]').first();
        const opened = await button.isVisible().catch(() => false);
        if (opened) await button.click({ timeout: 5000 });
        const listed = opened && await until(async () => { const m = await mapState(), sec = mapSection(await mapLook(), 'claude --bg sessions');
          return sec && sec.head.count === '1' && sec.cards.length === 1 && sec.cards[0].title === BG_SESSION_NAME && { m, sec }; }, 10000, 500);
        const card = listed && listed.sec.cards[0];
        check(!!card && card.dot === 'running' && card.meta.startsWith('running') && card.meta.endsWith(job) && cardsInForm({ cards: listed.sec.cards })
          && !!listed.m.own && listed.m.own.state === 'running' && listed.m.own.ring && listed.m.own.border === GREEN,
          'the agent map lists the session under claude --bg SESSIONS 1, a card with a green dot saying running and its job id, and the map\'s own row has a green ring',
          listed ? { sec: listed.sec, own: listed.m.own } : { button: await footer(), map: opened ? await mapLook() : null });
        if (opened) {
          await shot('agent-map-bg-output-running');
          await page.keyboard.press('Escape');
          await sleep(500);
        }
        /* The conversation is told of the end through its inbox, which native Windows does not offer. */
        const notice = /notice, not a message from the user: news of a `claude --bg` session this conversation started/;
        if (process.platform !== 'win32') {
          const told = await until(() => model.seen.slice(before).some((x) => notice.test(x.ask || '')), created + SECONDS * 1000 - Date.now() + 90000, 1000);
          check(!!told, 'once it has finished, the conversation is told, which starts a turn', model.seen.slice(before).map((x) => (x.ask || '').slice(0, 160)));
        }
        const done = await until(async () => {
          const f = await footer(), d = await dotsOn(t.label);
          return Date.now() - created > SECONDS * 1000 && sessionStatus(tab0.id) === 'idle' && d && d.running === 0 && f && f.dot !== 'running' && /\b1 bg done\b/.test(f.label) && { f, d };
        }, created + SECONDS * 1000 - Date.now() + 120000, 1000);
        check(!!done && done.f.colour !== GREEN && !cliWords(job).length,
          'once it has ended, the ring goes and the agents button says 1 bg done, its dot grey, and the transcript still has none of the CLI\'s words for it',
          { footer: await footer(), dots: await dotsOn(t.label), status: sessionStatus(tab0.id), words: cliWords(job) });
        await shot('agents-button-bg-output-done');
      } finally {
        if (job) {
          await until(() => !liveRecords().some((r) => r.kind === 'bg' && r.jobId === job), Math.max(0, created + SECONDS * 1000 - Date.now()) + 30000, 1000);
          if (fs.existsSync(path.join(jobsDir, job))) fs.renameSync(path.join(jobsDir, job), path.join(aside, job));
        }
        for (const j of earlier) fs.renameSync(path.join(aside, j), path.join(jobsDir, j));
      }
      if (earlier.length) {
        const back = await until(async () => { const f = await footer(); return f && /\b1 bg done\b/.test(f.label) && f; }, 30000, 1000);
        check(!!back, 'with its own session put aside and those of the step before put back, the agents button says 1 bg done again, as that step left it', await footer());
      }
    });

    /* The agent map's Stop on a claude --bg session (src/map-stop.js). The host runs `claude stop <id>` with Claude
       Code's own binary from its extension folder; for the click, that binary in this run's extensions is put behind a
       script that hands `stop` to the stand-in (BG_SESSION_SCRIPT), which records it and stops the session, and passes
       everything else on to the binary. Native Windows has no such script in place of claude.exe. As in the step
       before, sessions left from earlier steps are put aside first, and this step's session once it is done. */
    await step('a claude --bg session stopped from the agent map', async () => {
      if (process.platform === 'win32') { note('on native Windows the binary of Claude Code\'s extension cannot be put behind a script, so this is checked on Linux and macOS'); return; }
      if (!conv) throw new Error('the conversation did not open');
      const bin = path.join(profile.home, 'fake-bg'), standIn = path.join(bin, 'claude'), stops = path.join(bin, 'stops.log');
      fs.mkdirSync(bin, { recursive: true });
      fs.writeFileSync(standIn, BG_SESSION_SCRIPT(600), { mode: 0o755 });
      const cli = claudeCli();
      if (!cli || !fs.existsSync(cli)) throw new Error(`Claude Code's binary was not found in this run's extensions: ${cli}`);
      const jobsDir = path.join(profile.home, '.claude', 'jobs'), aside = path.join(profile.home, 'jobs-aside');
      const jobs = () => { try { return fs.readdirSync(jobsDir).filter((n) => /^[0-9a-f]{8}$/.test(n)); } catch (_) { return []; } };
      const stateOf = (id) => { try { return JSON.parse(fs.readFileSync(path.join(jobsDir, id, 'state.json'), 'utf8')).state; } catch (_) { return null; } };
      const recorded = () => { try { return fs.readFileSync(stops, 'utf8').split('\n').filter(Boolean); } catch (_) { return []; } };
      const earlier = jobs();
      fs.mkdirSync(aside, { recursive: true });
      for (const j of earlier) fs.renameSync(path.join(jobsDir, j), path.join(aside, j));
      const real = cli + '.real';
      let job = null, wrapped = false;
      const unwrap = () => { if (wrapped) { fs.renameSync(real, cli); wrapped = false; } };
      try {
        const before = model.seen.length;
        await conv.locator('[contenteditable][role="textbox"]').first().click();
        await page.keyboard.type(`Please ${ASK_FOR_BG_SESSION}.`);
        await page.keyboard.press('Enter');
        check(!!await until(() => model.seen.slice(before).some((x) => x.tool), 30000, 300), 'the fake model answers with a Bash call of claude --bg', model.seen.slice(before));
        const asking = await until(() => conv.evaluate(() => /Allow this bash command\?/.test(document.body.innerText) && document.body.innerText.includes('--bg')), 8000, 500);
        if (asking) await conv.locator('button, [role="button"]').filter({ hasText: /^\s*1\s*Yes\s*$/ }).first().click({ timeout: 5000 });
        job = await until(() => jobs()[0], 30000, 500) || null;
        const running = await until(async () => { const f = await footer(); return sessionStatus(tab0.id) === 'idle' && f && f.dot === 'running' && /\b1 bg\b(?! done)/.test(f.label) && f; }, 60000, 500);
        check(!!job && !!running, 'the conversation starts a claude --bg session and its turn ends while the session runs', { job, footer: await footer() });
        if (!job || !running) return;
        await conv.locator('button[data-agents-dot]').first().click({ timeout: 5000 });
        const button = conv.locator(`[data-ccp-map-section="background"] .ccp-map-acted [data-ccp-map-act="stop"][data-ccp-map-stop="${job}"]`).first();
        const shown = await until(() => button.isVisible().catch(() => false), 10000, 500);
        const look = mapSection(await mapLook(), 'claude --bg sessions');
        check(!!shown && !!look && look.cards.length === 1 && look.cards[0].dot === 'running' && (await button.textContent().catch(() => '')) === 'Stop',
          'the agent map has a Stop button below the running session\'s card', { shown, look });
        if (!shown) return;
        await shot('agent-map-bg-stop');
        if (fs.existsSync(real)) fs.renameSync(real, cli);
        fs.renameSync(cli, real);
        wrapped = true;
        fs.writeFileSync(cli, `#!/bin/sh\nif [ "$1" = stop ]; then exec ${JSON.stringify(process.execPath)} ${JSON.stringify(standIn)} "$@"; fi\nexec ${JSON.stringify(real)} "$@"\n`, { mode: 0o755 });
        const clicked = Date.now();
        await button.click({ timeout: 5000 });
        const dimmed = await until(() => button.evaluate((b) => b.disabled && b.style.opacity === '0.5').catch(() => false), 3000, 100);
        const asked = await until(() => recorded().includes(`stop ${job}`) && stateOf(job) === 'stopped'
          && !liveRecords().some((r) => r.kind === 'bg' && r.jobId === job), 40000, 300);
        unwrap();
        check(!!dimmed && !!asked && recorded().length === 1 && stateOf(job) === 'stopped' && !liveRecords().some((r) => r.kind === 'bg' && r.jobId === job),
          'a click on Stop dims the button, and Claude Code\'s binary is asked once to stop the session by its id',
          { dimmed, stops: recorded(), state: stateOf(job), seconds: (Date.now() - clicked) / 1000 });
        const after = await until(async () => {
          const sec = mapSection(await mapLook(), 'claude --bg sessions');
          const left = await conv.locator(`[data-ccp-map-act="stop"][data-ccp-map-stop="${job}"]`).count();
          return sec && sec.cards.length === 1 && sec.cards[0].dot === 'failed' && sec.cards[0].meta.startsWith('stopped') && left === 0 && { sec };
        }, 20000, 500);
        check(!!after, 'at the next refresh the map shows the session as stopped, with no Stop button below it', after || mapSection(await mapLook(), 'claude --bg sessions'));
        await shot('agent-map-bg-stopped');
        await page.keyboard.press('Escape');
        await sleep(500);
        const grey = await until(async () => { const f = await footer(); return f && f.dot !== 'running' && !/\b1 bg\b(?! done)/.test(f.label) && f; }, 20000, 500);
        check(!!grey, 'and the agents button no longer counts it as running', await footer());
        if (process.platform !== 'win32') {
          await until(() => model.seen.slice(before).some((x) => /news of a `claude --bg` session/.test(x.ask || '')), 90000, 1000);
          await until(() => sessionStatus(tab0.id) === 'idle', 30000, 500);
        }
      } finally {
        unwrap();
        if (job && fs.existsSync(path.join(jobsDir, job))) fs.renameSync(path.join(jobsDir, job), path.join(aside, job));
        for (const j of earlier) fs.renameSync(path.join(aside, j), path.join(jobsDir, j));
      }
    });

    /* The agent map's Stop on a claude -p worker: the host sends SIGTERM to the worker by its pid once its session
       record shows that the pid still belongs to it. The stand-in ends the command it runs when it gets the signal, as
       the CLI does. A worker is found through /proc, so this runs on Linux only. */
    await step('a claude -p worker stopped from the agent map', async () => {
      if (process.platform !== 'linux') { note('a worker is found through /proc, so this runs on Linux only'); return; }
      if (!conv) throw new Error('the conversation did not open');
      const WORKER = 'c0ffee00-5555-4666-8777-888888888888';
      const bin = path.join(profile.home, 'fake-bin');
      fs.mkdirSync(bin, { recursive: true });
      fs.writeFileSync(path.join(bin, 'claude'), WORKER_SCRIPT(WORKER, 600), { mode: 0o755 });
      const alive = (pid) => { try { process.kill(pid, 0); return fs.readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ')[1][0] !== 'Z'; } catch (_) { return false; } };
      const childrenOf = (pid) => fs.readdirSync('/proc').filter((n) => /^\d+$/.test(n)).filter((n) => {
        try { const f = fs.readFileSync(`/proc/${n}/stat`, 'utf8').split(') ')[1].split(' '); return f[1] === String(pid) && f[0] !== 'Z'; } catch (_) { return false; }
      }).map(Number);
      const before = model.seen.length;
      await conv.locator('[contenteditable][role="textbox"]').first().click();
      await page.keyboard.type(`Please ${ASK_FOR_WORKER}.`);
      await page.keyboard.press('Enter');
      check(!!await until(() => model.seen.slice(before).some((x) => x.tool), 30000, 300), 'the fake model answers with a Bash call that starts a claude -p worker', model.seen.slice(before));
      const asking = await until(() => conv.evaluate(() => /Allow this bash command\?/.test(document.body.innerText) && document.body.innerText.includes('fake-bin')), 8000, 500);
      if (asking) await conv.locator('button, [role="button"]').filter({ hasText: /^\s*1\s*Yes\s*$/ }).first().click({ timeout: 5000 });
      const rec = await until(() => liveRecords().find((r) => r.sessionId === WORKER), 30000, 500);
      const counted = await until(async () => { const f = await footer(); return sessionStatus(tab0.id) === 'idle' && f && /\b1 worker\b/.test(f.label) && f; }, 60000, 500);
      check(!!rec && !!counted && typeof rec.procStart === 'string' && !!rec.procStart, 'the worker runs with a session record, and the agents button counts it once the turn has ended',
        { rec, footer: await footer() });
      if (!rec || !counted) return;
      const kids = childrenOf(rec.pid);
      await conv.locator('button[data-agents-dot]').first().click({ timeout: 5000 });
      const button = conv.locator(`[data-ccp-map-section="workers"] .ccp-map-acted [data-ccp-map-act="stop"][data-ccp-map-stop="${WORKER}"]`).first();
      const shown = await until(() => button.isVisible().catch(() => false), 10000, 500);
      const look = mapSection(await mapLook(), 'claude -p sessions');
      check(!!shown && !!look && look.cards.some((c) => c.title === WORKER_NAME && c.meta.startsWith(`pid ${rec.pid} `)),
        'the agent map has a Stop button below the worker\'s card', { shown, look });
      if (!shown) { await page.keyboard.press('Escape'); return; }
      await shot('agent-map-worker-stop');
      await button.click({ timeout: 5000 });
      const ended = await until(() => !alive(rec.pid) && kids.every((k) => !alive(k)), 15000, 300);
      check(kids.length >= 1 && !!ended, 'a click on Stop ends the worker and the command it runs within seconds', { pid: rec.pid, kids, left: [rec.pid, ...kids].filter(alive) });
      const gone = await until(async () => !mapSection(await mapLook(), 'claude -p sessions'), 30000, 500);
      check(!!gone, 'at the next refresh the map lists no worker', mapSection(await mapLook(), 'claude -p sessions'));
      await shot('agent-map-worker-stopped');
      await page.keyboard.press('Escape');
      await sleep(500);
      await until(() => model.seen.slice(before).some((x) => /left running detached is no longer running/.test(x.ask || '')), 60000, 1000);
      const quiet = await until(async () => { const f = await footer(); return sessionStatus(tab0.id) === 'idle' && (!f || !/\bworkers?\b/.test(f.label)) && { f }; }, 60000, 1000);
      check(!!quiet, 'once the worker is stopped, the agents button no longer counts it', { footer: await footer(), status: sessionStatus(tab0.id) });
    });

    /* What makes a conversation wait for the user besides a permission prompt: a question its plan put to the user since
       the user last wrote, and a choice box. Each makes its dot red, and Agent Plus shows a notice for it and counts it
       in the status bar while the user is not looking at it, as its agentPlus.notifications settings allow. */
    await step('what needs you', async () => {
      if (!conv) throw new Error('the conversation did not open');
      const t = (await claudeTabs()).find((x) => titled(x.label, tab0.title));
      if (!t) throw new Error('the conversation\'s tab is gone');
      const tab = () => page.locator('.tabs-container .tab').filter({ hasText: t.label.slice(0, 16) }).first();
      const inFront = async () => !!(await claudeTabs()).find((x) => x.active && titled(x.label.replace(ENVELOPE, ''), tab0.title));
      const hide = async () => { await openNotes(t.column); return until(async () => !(await inFront()), 5000, 200); };
      const show = async () => { await tab().click(); return until(inFront, 10000, 200); };
      const plan = path.join(profile.home, '.claude', 'plugins', 'data', DATA_NAME, `${tab0.id}.json`);
      const had = fs.existsSync(plan) ? fs.readFileSync(plan, 'utf8') : null;
      /* Writes a plan row that waits on the user with a question asked now, or marks that row done. */
      const question = (open) => {
        const now = new Date().toISOString();
        fs.mkdirSync(path.dirname(plan), { recursive: true });
        fs.writeFileSync(plan, JSON.stringify({ nodes: [{ title: 'Pick the config to change', state: open ? 'waiting' : 'done', waitingOn: 'user',
          question: 'Staging or production?', asked: now, opened: now, since: now }] }, null, 2));
      };
      const setNotify = (k, v) => call(`await vscode.workspace.getConfiguration('agentPlus').update(arg[0], arg[1] === null ? undefined : arg[1],
        vscode.ConfigurationTarget.Global); return true;`, [`notifications.${k}`, v]);
      const red = () => until(async () => { const d = await dotsOn(t.label); return d && d.waiting >= 6 && d.running === 0 && d; }, 30000, 500);
      const clear = () => until(async () => { const d = await dotsOn(t.label); return d && d.waiting === 0 && d.running === 0 && d; }, 30000, 500);
      const uncounted = () => until(async () => notWaiting(await needCount()), 15000, 300);
      /* Agent Plus's Conversations entry in the status bar, which counts the plans' questions whatever the notices do. */
      const toDecide = () => page.evaluate(() => {
        const e = [...document.querySelectorAll('.statusbar-item')].find((x) => /agentPlus\.conversations$/.test(x.id));
        return e && e.offsetParent ? e.innerText.trim() : null;
      });
      try {
        check(await focusWindow(), 'the window has the focus, which Agent Plus needs before it shows a notice', { focused: await focused() });
        await exec('notifications.clearAll');

        /* A question in the plan while the tab is in the background. */
        check(await hide(), 'another editor in the same group puts the tab in the background', await tabs());
        question(true);
        const asked = await red();
        check(!!asked && asked.blue === 0,
          'a question the plan put to the user after the user\'s last message makes the tab\'s dot red', asked || await dotsOn(t.label));
        const rows = await until(async () => { const s = [await listDotState(tab0)]; return s.every((x) => x && x.state === 'waiting') && s; }, 15000, 500);
        check(!!rows, 'and its row in Agent Plus\'s session list', rows || [await listDotState(tab0)]);
        /* The window with the focus shows the conversation behind another editor: Agent Plus counts it and, from an Agent
           Plus with 'waitingFor', shows no notice of it there. */
        const told = apWaits ? null : await until(() => noticeOf(tab0), 30000, 250) || (await listedNotices()).find(about(tab0));
        if (!apWaits) {
          check(!!told && told.text === `"${tab0.title}" is waiting for you.` && ['Open', 'Dismiss'].every((b) => told.buttons.includes(b)),
            'Agent Plus shows a notice that the conversation is waiting for you, with Open and Dismiss', told || { toasts: await needNotices(), listed: await listedNotices() });
        }
        const counted = await until(async () => { const c = await needCount(); return c && c.n === 1 && c; }, apWaits ? 30000 : 10000, 300);
        check(!!counted, 'and counts it in the status bar as 1', counted || await needCount());
        if (apWaits) {
          const none = counted ? await noticesWithin(tab0) : null;
          check(!!counted && !none.length, 'and, since the tab is in the window with the focus, shows no notice of it', { notices: none });
        }
        await shot('needs-you-question');
        /* Open on the notice, which brings the conversation forward. */
        if (apWaits) await show();
        else if (told && await noticeOf(tab0)) {
          await pressNotice(tab0, 'Open');
          check(!!await until(inFront, 15000, 300), 'Open on the notice brings the conversation\'s tab to the front', await tabs());
        } else {
          note('the notice had left the screen for the notification list before Open could be pressed, so the tab was brought forward by a click');
          await show();
        }
        check(!!await uncounted(), 'and with the conversation in front, Agent Plus stops counting it', await needCount());
        check(!!(await dotsOn(t.label) || {}).waiting, 'while the dot stays red, the question being still open', await dotsOn(t.label));
        question(false);
        check(!!await clear(), 'once the question is answered in the plan, the dot goes', await dotsOn(t.label));
        await exec('notifications.clearAll');

        /* A question the plan asks while the turn still runs reaches the user in the reply at the end of that turn, so
           the conversation is not waiting for the user until the turn ends: no notice, no count, and the dot stays
           green. Checked once Agent Plus's Conversations entry counts the question, which shows that Agent Plus has
           read it. */
        model.hold();
        const turnsAsk = model.turns();
        const timeline = attentionTimeline(tab0.id);
        try {
          try {
            await conv.locator('[contenteditable][role="textbox"]').first().click();
            await page.keyboard.type('One more turn, please.');
            await page.keyboard.press('Enter');
            await until(() => model.turns() > turnsAsk, 30000, 300);
            const working = await until(() => { const a = attentionOf(tab0.id); return a && a.activity === 'working' && a; }, SEEN_MS, 300);
            await hide();
            await exec('notifications.clearAll');
            question(true);
            const read = await until(async () => { const s = await toDecide(); return s && /\b1 to decide\b|\b1 conversation needs you\b/.test(s) && s; }, 30000, 500);
            const quiet = read ? await noticesWithin(tab0) : null;
            const midTurn = { working: !!working, conversations: read || await toDecide(), notices: quiet, count: await needCount(),
              dot: await dotsOn(t.label), agentPlus: attentionOf(tab0.id) };
            check(!!working && !!read && !quiet.length && notWaiting(midTurn.count) && !!midTurn.dot && midTurn.dot.waiting === 0 && midTurn.dot.running >= 6,
              'a question the plan puts after the user\'s last message while the turn still runs gives no notice and no count, and the tab\'s dot stays green',
              midTurn);
          } finally { model.release(); }
          const ended = await red();
          check(!!ended, 'once the turn ends, the tab\'s dot turns red', ended || await dotsOn(t.label));
          const waitingText = `"${tab0.title}" is waiting for you.`;
          if (apWaits) {
            const countedAfter = await until(async () => { const c = await needCount(); return c && c.n === 1 && c; }, 30000, 300);
            const none = countedAfter ? await noticesWithin(tab0) : null;
            check(!!countedAfter && !none.length, 'and Agent Plus then counts it as 1, with no notice in the window that shows it',
              { count: countedAfter || await needCount(), notices: none, agentPlus: timeline() });
          } else {
            const toldAfter = await until(async () => (await needNotices()).find((n) => n.text === waitingText), 30000, 250)
              || (await listedNotices()).find((n) => n.text === waitingText);
            const countedAfter = await until(async () => { const c = await needCount(); return c && c.n === 1 && c; }, 10000, 300);
            check(!!toldAfter && !!countedAfter, 'and Agent Plus then says the conversation is waiting for you and counts it as 1',
              { notice: toldAfter || { toasts: await needNotices(), listed: await listedNotices() }, count: countedAfter || await needCount(), agentPlus: timeline() });
          }
        } finally { timeline(); }
        await show();
        question(false);
        await clear();
        await uncounted();
        await exec('notifications.clearAll');

        /* With agentPlus.notifications.waiting off: counted, and no notice. */
        await setNotify('waiting', false);
        await hide();
        question(true);
        await red();
        const countedOnly = await until(async () => { const c = await needCount(); return c && c.n === 1 && c; }, 20000, 300);
        const unsaid = countedOnly ? await noticesWithin(tab0) : null;
        check(!!countedOnly && !unsaid.length, 'with agentPlus.notifications.waiting off, Agent Plus still counts it, and shows no notice',
          { count: countedOnly || await needCount(), notices: unsaid });
        question(false);
        await clear();
        await uncounted();
        await setNotify('waiting', null);

        /* With agentPlus.notifications.enabled off: neither a notice nor a count, checked once the Conversations entry
           counts the question, as above. */
        await setNotify('enabled', false);
        question(true);
        await red();
        const decide = await until(async () => { const s = await toDecide(); return s && /\b1 to decide\b|\b1 conversation needs you\b/.test(s) && s; }, 30000, 500);
        const silent = decide ? await noticesWithin(tab0) : null;
        check(!!decide && !silent.length && notWaiting(await needCount()), 'with agentPlus.notifications.enabled off, Agent Plus, which counts the question in its Conversations entry, shows no notice and no count',
          { conversations: decide || await toDecide(), notices: silent, count: await needCount() });
        question(false);
        await clear();
        await setNotify('enabled', null);
        await show();

        /* With agentPlus.notifications.finished off, a reply that lands unread gets no notice, and no count either. */
        await setNotify('finished', false);
        model.hold();
        const turns = model.turns();
        try {
          await conv.locator('[contenteditable][role="textbox"]').first().click();
          await page.keyboard.type('Once more, please.');
          await page.keyboard.press('Enter');
          await until(() => model.turns() > turns, 30000, 300);
          await until(() => { const a = attentionOf(tab0.id); return a && a.activity === 'working'; }, SEEN_MS, 300);
          await hide();
        } finally { model.release(); }
        const unread = await until(async () => (await claudeTabs()).find((y) => y.label.endsWith(ENVELOPE) && titled(y.label.replace(ENVELOPE, ''), tab0.title)), 30000, 500);
        const seenUnread = unread ? await until(() => { const a = attentionOf(tab0.id); return a && a.activity === 'stopped' && a.unseen && a; }, SEEN_MS, 300) : null;
        const notFinished = seenUnread ? await noticesWithin(tab0, 'finished') : null;
        check(!!seenUnread && !notFinished.length && notWaiting(await needCount()),
          'with agentPlus.notifications.finished off, Agent Plus shows no notice when a reply lands unread, and the status bar does not count it',
          { tab: unread, agentPlus: seenUnread || attentionOf(tab0.id), count: await needCount(), notices: notFinished });
        await show();
        check(!!await until(() => !(attentionOf(tab0.id) || {}).unseen, 20000, 300), 'and once the tab is in front, Agent Plus clears the reply\'s unread mark', attentionOf(tab0.id));
        await setNotify('finished', null);

        /* When one of this extension's notices starts a turn through the conversation's inbox, as the notice of an
           ended detached command does, the turn is not the user's: its reply is left unread, and the window tells Agent
           Plus lastTurnByUser false (src/relay.js lastTurnByUser), which Agent Plus writes beside the conversation in
           its attention file and does not announce. Native Windows has no inbox to post to. */
        if (process.platform !== 'win32') {
          const items = (id) => {
            const dir = path.join(profile.home, '.agent-work-plan', 'attention');
            let names = [];
            try { names = fs.readdirSync(dir).filter((n) => n.endsWith('.json')); } catch (_) { return []; }
            return names.map((n) => { try { return (JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')).items || []).find((x) => x.sessionId === id); } catch (_) { return null; } }).filter(Boolean);
          };
          const inbox = (liveRecords().find((r) => r.sessionId === tab0.id && typeof r.messagingSocketPath === 'string') || {}).messagingSocketPath;
          const noticeTurns = model.turns();
          model.hold();
          let posted = false;
          try {
            await hide();
            posted = !!inbox && await require('../../src/stewards').post(inbox, 'Claude Code Plus notice, not a message from the user: a test of a turn this extension starts. Nothing is needed.');
            if (posted) await until(() => model.turns() > noticeTurns, 30000, 300);
          } finally { model.release(); }
          const notTheUsers = posted && await until(() => { const a = attentionOf(tab0.id), it = items(tab0.id).find((x) => x.lastTurnByUser === false);
            return a && a.activity === 'stopped' && a.unseen && it && { a, it }; }, SEEN_MS, 300);
          const announced = notTheUsers ? await noticesWithin(tab0, 'finished') : null;
          check(!!notTheUsers && !announced.length,
            'a reply to a turn this extension\'s notice started stays unread, and Agent Plus is told the user did not start that turn, so it does not announce it',
            { inbox: !!inbox, posted, agentPlus: attentionOf(tab0.id), items: items(tab0.id), notices: announced });
          await show();
          await until(() => !(attentionOf(tab0.id) || {}).unseen, 20000, 300);
        }

        /* A choice box with the tab in front of the focused window: the dot turns red, and Agent Plus shows no notice
           but counts the conversation once. */
        const before = model.seen.length;
        await conv.locator('[contenteditable][role="textbox"]').first().click();
        await page.keyboard.type(`Please ${ASK_FOR_CHOICE}.`);
        await page.keyboard.press('Enter');
        check(!!await until(() => model.seen.slice(before).some((x) => x.choice), 30000, 300), 'a message asking to be asked gets an AskUserQuestion call from the fake model',
          model.seen.slice(before));
        /* The box Claude Code draws in place of the message box: the question, its options and a row to send the answers. */
        const box = () => conv.evaluate((c) => {
          const label = [...document.querySelectorAll('div, span, label')].find((e) => e.offsetParent && e.textContent.trim() === c.options[0]);
          let b = label;
          while (b && !(b.innerText.includes(c.question) && /\bSubmit\b/.test(b.innerText))) b = b.parentElement;
          return b ? b.innerText.replace(/\s+/g, ' ').trim().slice(0, 300) : null;
        }, CHOICE);
        const shown = await until(box, 20000, 500);
        check(!!shown && CHOICE.options.every((o) => shown.includes(o)), 'Claude Code shows the choice box with its question and both options', shown);
        const chooses = await red();
        check(!!chooses && chooses.blue === 0, 'and while it waits for the choice the tab\'s dot is red', chooses || await dotsOn(t.label));
        const rowsChoose = await until(async () => { const s = [await listDotState(tab0)]; return s.every((x) => x && x.state === 'waiting') && s; }, 15000, 500);
        check(!!rowsChoose, 'and so is its row in Agent Plus\'s session list', rowsChoose || [await listDotState(tab0)]);
        const inSight = await until(() => { const a = attentionOf(tab0.id); return a && a.activity === 'waiting' && a.front && a; }, 20000, 300);
        const none = inSight ? await noticesWithin(tab0) : null;
        const seen = inSight ? await needCount() : null;
        check(!!inSight && !none.length && !!seen && seen.n === 1 && seen.waits === 1, 'Agent Plus sees it waiting in the front tab of the window with the focus, so it shows no notice, and counts it once, like any conversation with a red dot',
          { agentPlus: attentionOf(tab0.id), notices: none, count: await needCount() });
        await shot('needs-you-choice');
        if (shown) {
          const sent = model.seen.length;
          /* A notice at the bottom right can lie over the box. */
          await exec('notifications.clearAll');
          await conv.getByText(CHOICE.options[0], { exact: true }).last().click({ timeout: 5000 });
          /* The row that sends the answers reads "1 Submit answers", its key first; "Submit answer" for a single question in the new look. */
          if (!await until(async () => !(await box()), 2000, 300)) await conv.getByText(/Submit answers?\s*$/).last().click({ timeout: 5000 });
          const answered = await until(() => model.seen.slice(sent).some((x) => x.stream && (x.parts || []).includes('tool_result')), 20000, 300);
          check(!!answered && !await box(), 'picking an option closes the box and sends the choice back', { box: await box(), sent: model.seen.slice(sent).map((x) => x.result) });
          check(!!await clear(), 'and the dot goes', await dotsOn(t.label));
        }
      } finally {
        model.release();
        /* A choice box left open would hold every later step's message back. */
        const open = () => conv.evaluate((q) => document.body.innerText.includes(q) && /Esc to cancel/.test(document.body.innerText), CHOICE.question).catch(() => false);
        if (await open()) {
          await conv.locator('[contenteditable], button').first().focus().catch(() => {});
          await page.keyboard.press('Escape');
          await until(async () => !(await open()), 10000, 300);
        }
        for (const k of ['waiting', 'enabled', 'finished']) await setNotify(k, null).catch(() => {});
        if (had !== null) fs.writeFileSync(plan, had); else fs.rmSync(plan, { force: true });
        await exec('notifications.clearAll');
        await show();
      }
    });

    /* A question the plan puts to the user during a turn, after the message that started it, and how the turn ends:
       with nothing more from the user the conversation waits for them; with the answer given on a question card later
       in the turn, or typed while the turn runs and taken into it, it does not. Each turn ends with the tab behind
       another editor, where Agent Plus counts a conversation that waits. */
    await step('a question answered in its turn', async () => {
      if (!conv) throw new Error('the conversation did not open');
      const t = (await claudeTabs()).find((x) => titled(x.label.replace(ENVELOPE, ''), tab0.title));
      if (!t) throw new Error('the conversation\'s tab is gone');
      const tab = () => page.locator('.tabs-container .tab').filter({ hasText: t.label.slice(0, 16) }).first();
      const inFront = async () => !!(await claudeTabs()).find((x) => x.active && titled(x.label.replace(ENVELOPE, ''), tab0.title));
      const hide = async () => { await openNotes(t.column); return until(async () => !(await inFront()), 5000, 200); };
      const show = async () => { await tab().click(); return until(inFront, 10000, 200); };
      const plan = path.join(profile.home, '.claude', 'plugins', 'data', DATA_NAME, `${tab0.id}.json`);
      const had = fs.existsSync(plan) ? fs.readFileSync(plan, 'utf8') : null;
      const question = (open) => {
        const now = new Date().toISOString();
        fs.mkdirSync(path.dirname(plan), { recursive: true });
        fs.writeFileSync(plan, JSON.stringify({ nodes: [{ title: 'Pick the config to change', state: open ? 'waiting' : 'done', waitingOn: 'user',
          question: 'Staging or production?', asked: now, opened: now, since: now }] }, null, 2));
      };
      const sessions = path.join(profile.home, '.claude', 'sessions');
      /* The conversation's status in its session record: 'busy' while a turn runs, 'idle' once it has ended. */
      const status = () => {
        let names = [];
        try { names = fs.readdirSync(sessions).filter((n) => n.endsWith('.json')); } catch (_) { return null; }
        for (const n of names) {
          try { const d = JSON.parse(fs.readFileSync(path.join(sessions, n), 'utf8')); if (d.sessionId === tab0.id) return d.status || null; } catch (_) { /* being written */ }
        }
        return null;
      };
      const send = async (text) => {
        await conv.locator('[contenteditable][role="textbox"]').first().click();
        await page.keyboard.type(text);
        await page.keyboard.press('Enter');
      };
      const rows = async () => [await listDotState(tab0)];
      const redDot = (d) => !!d && d.waiting >= 6 && d.running === 0;
      /* The question card on screen. A card answered earlier leaves its question and options in the transcript, so a
         match that takes in one of the user's messages is the transcript, not the card. */
      const choiceBox = () => conv.evaluate((c) => {
        for (const label of [...document.querySelectorAll('div, span, label')].filter((e) => e.offsetParent && e.textContent.trim() === c.options[0])) {
          let b = label;
          while (b && !b.querySelector('[class*="userMessage_"]:not([data-pinned-line])') && !(b.innerText.includes(c.question) && /\bSubmit\b/.test(b.innerText))) b = b.parentElement;
          if (b && !b.querySelector('[class*="userMessage_"]:not([data-pinned-line])')) return b.innerText.replace(/\s+/g, ' ').trim().slice(0, 300);
        }
        return null;
      }, CHOICE).catch(() => null);
      /* A turn started with `text`, its reply held back by the fake model, and the plan's question put once the model has
         the turn, so after the message that started it. Returns how many requests the model had been sent before. */
      const begin = async (text) => {
        const from = model.seen.length, turns = model.turns();
        model.hold();
        await send(text);
        if (!await until(() => model.turns() > turns, 30000, 300)) throw new Error(`the fake model was not sent "${text}"`);
        question(true);
        return from;
      };
      /* The rest of the turn let go with the tab behind another editor, until the turn ends. Should Claude Code ask before
         running `command`, the tab comes forward to allow it and goes behind again. */
      const finish = async (command) => {
        const running = await until(() => status() === 'busy', 10000, 300);
        const hidden = await hide();
        model.release();
        let asked = false;
        const over = await until(async () => {
          if (status() === 'idle') return true;
          if (command && !asked && await conv.evaluate((cmd) => /Allow this bash command\?/.test(document.body.innerText) && document.body.innerText.includes(cmd), command).catch(() => false)) {
            asked = true;
            note(`Claude Code asked before running ${command}, so the tab came to the front to allow it and went behind again`);
            await show();
            await conv.locator('button, [role="button"]').filter({ hasText: /^\s*1\s*Yes\s*$/ }).first().click({ timeout: 5000 });
            await hide();
          }
          return false;
        }, 60000, 500);
        return { running: !!running, hidden: !!hidden, over: !!over, asked, status: status() };
      };
      /* After a turn that ended out of sight: the envelope, which says the window has taken the end in, then `ms` of the
         tab's dot and both rows watched for red. The host works the dots out again every 10 s (extension.js). */
      const watchRed = async (ms = 20000) => {
        const envelope = !!await until(async () => (await claudeTabs()).find((y) => y.label.endsWith(ENVELOPE) && titled(y.label.replace(ENVELOPE, ''), tab0.title)), 30000, 500);
        /* Agent Plus's row learns that the turn ended on its next refresh; until then it still runs, and a question the
           plan put while it runs is drawn as a red ring until the turn takes in the typed answer. */
        await until(async () => (await rows()).every((x) => x && !x.ring), 10000, 300);
        const reds = [], t0 = Date.now();
        while (Date.now() - t0 < ms) {
          const d = await dotsOn(t.label), r = await rows();
          if (redDot(d) || r.some((x) => x && x.state === 'waiting')) reds.push({ after: Date.now() - t0, dot: d, rows: r });
          await sleep(500);
        }
        return { envelope, reds: reds.slice(0, 5), redCount: reds.length, last: { dot: await dotsOn(t.label), rows: await rows() } };
      };
      /* The tab in front with its reply read, the question done, and nothing counted, as the step found it. */
      const reset = async () => {
        model.release();
        await show();
        question(false);
        await until(async () => { const d = await dotsOn(t.label); return d && d.waiting === 0 && d.running === 0; }, 30000, 500);
        await until(async () => notWaiting(await needCount()), 15000, 300);
        await exec('notifications.clearAll');
      };
      try {
        check(await focusWindow(), 'the window has the focus, which Agent Plus needs before it counts a conversation', { focused: await focused() });
        await exec('notifications.clearAll');

        /* Not answered: the turn ends with nothing more from the user. */
        await begin('One more turn, please.');
        const plain = await finish();
        const red1 = await until(async () => { const d = await dotsOn(t.label); return redDot(d) && d; }, 30000, 500);
        check(plain.running && plain.hidden && plain.over && !!red1,
          'a question the plan put during a turn, after the message that started it, makes the tab\'s dot red once the turn ends with nothing more from the user',
          { turn: plain, dot: red1 || await dotsOn(t.label) });
        const rows1 = await until(async () => { const s = await rows(); return s.every((x) => x && x.state === 'waiting') && s; }, 15000, 500);
        check(!!rows1, 'and both its rows in the session list', rows1 || await rows());
        const counted1 = await until(async () => { const c = await needCount(), a = attentionOf(tab0.id); return c && c.n === 1 && a && a.activity === 'waiting' && { c, a }; }, SEEN_MS, 300);
        check(!!counted1, 'and Agent Plus counts it as waiting for the user', counted1 || { count: await needCount(), agentPlus: attentionFiles() });
        await shot('question-not-answered');
        await reset();

        /* Answered on a question card: the model asks it later in the same turn and the user picks an option. */
        const fromCard = await begin(`Please ${ASK_FOR_CHOICE}.`);
        model.release();
        const card = await until(choiceBox, 30000, 500);
        check(!!card && CHOICE.options.every((o) => card.includes(o)), 'later in the turn the model asks on a question card', card || model.seen.slice(fromCard));
        if (!card) throw new Error('no question card');
        model.hold();
        const sent = model.seen.length;
        await exec('notifications.clearAll');
        await conv.getByText(CHOICE.options[0], { exact: true }).last().click({ timeout: 5000 });
        /* The row that sends the answers reads "1 Submit answers", its key first; "Submit answer" for a single question in the new look. */
        if (!await until(async () => !(await choiceBox()), 2000, 300)) await conv.getByText(/Submit answers?\s*$/).last().click({ timeout: 5000 });
        const back = await until(() => model.seen.slice(sent).some((x) => x.stream && (x.parts || []).includes('tool_result')), 20000, 300);
        check(!!back && !await choiceBox(), 'the user answers the card, and the answer goes back to the model in the same turn', model.seen.slice(sent).map((x) => x.parts));
        /* Once Agent Plus has the turn running again, a wait it notes is one after the answer. */
        const working = await until(() => { const a = attentionOf(tab0.id); return a && a.activity === 'working' && a; }, SEEN_MS, 300);
        const timeline = attentionTimeline(tab0.id);
        try {
          const cardTurn = await finish();
          const calm = await watchRed();
          check(cardTurn.running && cardTurn.hidden && cardTurn.over && calm.envelope && !calm.redCount,
            'a question the plan put during a turn and answered on a question card later in it leaves no red dot on the tab or its row in Agent Plus\'s session list once the turn ends',
            { turn: cardTurn, ...calm });
          const end = await until(() => { const a = attentionOf(tab0.id); return a && a.activity && a.activity !== 'working' && a; }, SEEN_MS, 300);
          if (end) await sleep(noticeDelay.waiting + 3000);
          const states = timeline();
          check(!!working && !!end && !states.some(([, a]) => a && a.activity === 'waiting'),
            'and Agent Plus, once it has seen the turn end, does not count the conversation as waiting', { working: !!working, end, states, count: await needCount() });
        } finally { timeline(); }
        await shot('question-answered-on-card');
        await reset();

        /* Answered by typing: the user types the answer while the turn runs, and Claude Code takes it into the turn after
           the result of the command the model runs. */
        const fromTyped = await begin(`Please ${ASK_TO_PAUSE}.`);
        const answer = 'Staging, please.';
        await send(answer);
        const typedTurn = await finish(PAUSE_RUN);
        const asks = model.seen.slice(fromTyped).filter((x) => x.stream);
        const taken = asks.find((x) => (x.parts || []).includes('tool_result') && `${x.ask}\n${x.typed}`.includes(answer));
        check(!!taken, 'the answer typed while the turn ran goes to the model with the command\'s result, in the same turn',
          asks.map((x) => ({ parts: x.parts, ask: x.ask.slice(-160), typed: x.typed.slice(-80) })));
        const calm3 = await watchRed();
        check(typedTurn.running && typedTurn.hidden && typedTurn.over && calm3.envelope && !calm3.redCount,
          'a question the plan put during a turn and answered by a message typed while the turn ran leaves no red dot on the tab or its row in Agent Plus\'s session list once the turn ends',
          { turn: typedTurn, ...calm3 });
        await shot('question-answered-by-typing');
        await reset();
      } finally {
        model.release();
        /* A choice box left open would hold every later step's message back. */
        const open = () => conv.evaluate((q) => document.body.innerText.includes(q) && /Esc to cancel/.test(document.body.innerText), CHOICE.question).catch(() => false);
        if (await open()) {
          await conv.locator('[contenteditable], button').first().focus().catch(() => {});
          await page.keyboard.press('Escape');
          await until(async () => !(await open()), 10000, 300);
        }
        if (had !== null) fs.writeFileSync(plan, had); else fs.rmSync(plan, { force: true });
        await exec('notifications.clearAll');
        await show();
      }
    });

    /*
     * A permission prompt answered and its tab closed at once. The panel's state goes with the tab, while the list of
     * `claude agents --json` that the windows share can be one read while the prompt showed, for up to 20 s
     * (src/waiting.js), and still says the conversation waits. It must not come back as waiting: no notice of it and no
     * count in the status bar.
     */
    await step('a tab closed right after its wait is answered', async () => {
      if (!conv) throw new Error('the conversation did not open');
      const t1 = threads[1];
      const agentsFile = path.join(profile.home, '.claude', 'plugins', 'data', DATA_NAME, 'agents.json');
      /* The status the shared list gives the conversation `id`, and how old that list is. */
      const sharedOf = (id) => {
        try {
          const d = JSON.parse(fs.readFileSync(agentsFile, 'utf8')), r = (d.records || []).find((x) => x && x.sessionId === id);
          return { age: Date.now() - d.at, status: r ? r.status : null };
        } catch (_) { return null; }
      };
      const closeIt = () => call(`const t = vscode.window.tabGroups.all.flatMap((g) => g.tabs).find((x) => x.input && x.input.viewType === ${JSON.stringify(PANEL_VIEW)} && x.label.startsWith(arg));
        if (t) await vscode.window.tabGroups.close(t); return !!t;`, t1.title.slice(0, 12));
      await exec('notifications.clearAll');
      await exec('claude-vscode.editor.open', t1.id);
      let closed = false;
      try {
        const side = await conversation(t1, 60000);
        if (!side) throw new Error('the conversation did not draw in its tab');
        const t = await until(async () => (await claudeTabs()).find((x) => x.active && titled(x.label.replace(TRAILING_MARKS, ''), t1.title)), 15000, 300);
        if (!t) throw new Error(`the conversation's tab is not in front: ${JSON.stringify(await tabs())}`);
        check(await focusWindow(), 'the window has the focus, which Agent Plus needs before it shows a notice', { focused: await focused() });
        const before = model.seen.length;
        await side.locator('[contenteditable][role="textbox"]').first().click();
        await page.keyboard.type(`Please ${ASK_TO_RUN}.`);
        await page.keyboard.press('Enter');
        const asking = await until(() => side.evaluate((cmd) => /Allow this bash command\?/.test(document.body.innerText) && document.body.innerText.includes(cmd), RUN), 30000, 500);
        if (!asking) throw new Error(`Claude Code did not ask for permission to run ${RUN}: ${JSON.stringify(model.seen.slice(before))}`);
        const inSight = await until(() => { const a = attentionOf(t1.id); return a && a.activity === 'waiting' && a.front && a; }, SEEN_MS, 300);
        check(!!inSight, 'Agent Plus sees it waiting in the front tab of the window with the focus', attentionOf(t1.id));
        /* Answered right after a read of the shared list that saw the prompt, so the reads that come after the tab closes
           still get that list. */
        const fresh = await until(() => { const s = sharedOf(t1.id); return s && s.status === 'waiting' && s.age < 3000 && s; }, 70000, 100);
        if (!fresh) throw new Error(`the shared list of \`claude agents\` was not read again with the conversation waiting: ${JSON.stringify(sharedOf(t1.id))}`);
        const base = await needCount();
        await side.locator('button, [role="button"]').filter({ hasText: /^\s*3\s*No\s*$/ }).first().click({ timeout: 5000 });
        const answered = await until(async () => {
          const gone = await side.evaluate(() => !/Allow this bash command\?/.test(document.body.innerText)).catch(() => false), d = gone && await dotsOn(t.label);
          return d && d.waiting === 0 && d;
        }, 10000, 100);
        if (!answered) throw new Error(`the prompt or the tab's red dot did not go after No: ${JSON.stringify(await dotsOn(t.label))}`);
        const trace = attentionTrace([t1.id], page);
        /* What this extension's activity for the conversation is made of, read before the close and as it goes on. */
        const parts = () => call('return typeof globalThis.__ccpActivityParts === "function" ? globalThis.__ccpActivityParts(arg) : null;', t1.id).catch(() => null);
        const partsSeen = [{ ms: -1, parts: await parts() }];
        closed = await closeIt();
        const closedAt = Date.now();
        trace.mark('closed');
        check(closed, 'right after No, the tab is closed', await claudeTabs());
        let told = null, counted = null;
        while (Date.now() - closedAt < 30000) {
          if (!told) told = await noticeOf(t1);
          if (partsSeen.length < 12) partsSeen.push({ ms: Date.now() - closedAt, parts: await parts() });
          const n = await needCount();
          if (!counted && n && ((base ? n.n > base.n : true) || n.label.includes(t1.title))) {
            /* Which of the sources still has it waiting: the shared list, Agent Plus's record, or the list row. */
            const rowDot = await sl.evaluate((id) => { const r = [...document.querySelectorAll('.sl-row')].find((x) => (x.dataset.key || '').includes(`"${id}"`)); return r ? r.dataset.dot : null; }, t1.id).catch(() => null);
            counted = Object.assign({ ms: Date.now() - closedAt, shared: sharedOf(t1.id), agentPlus: attentionOf(t1.id), rowDot }, n);
          }
          await sleep(300);
        }
        const listed = (await listedNotices()).filter(about(t1));
        const seen = await trace.stop();
        check(!told && !listed.length, 'for 30 s after the tab closed, Agent Plus shows no notice of the conversation',
          { toast: told, listed, shared: sharedOf(t1.id), trace: seen });
        check(!counted, 'and the conversation is not counted among those that need the user', { base, counted, parts: counted ? partsSeen : undefined });
        await shot('closed-after-answer');
      } finally {
        if (!closed) await closeIt().catch(() => {});
        await exec('notifications.clearAll');
        await exec('claude-vscode.editor.open', tab0.id);
        conv = await conversation(tab0, 30000) || conv;
      }
    });

    /* Asks conversation `thread`, whose page is `frame`, to show a picture saved in its own folder, and waits for a reply
       to draw it: { slashed, asked, drawn }. The text is typed again when keys went missing, as they can while a tab just
       opened takes the focus. */
    const askForPicture = async (frame, thread) => {
      const folder = path.join(profile.home, '.claude', 'scratch', folderName(profile.folder), thread.id);
      fs.mkdirSync(folder, { recursive: true });
      fs.writeFileSync(path.join(folder, 'square.png'), bigSquarePng());
      const slashed = folder.replace(/\\/g, '/');
      const text = `Please show me the picture at ${slashed}/square.png`;
      const box = frame.locator('[contenteditable][role="textbox"]').first();
      const inBox = () => box.evaluate((e) => (e.textContent || '').trim()).catch(() => '');
      const before = model.seen.length;
      for (let i = 0; i < 3; i++) {
        await box.click();
        if (await inBox()) { await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.press('Backspace'); }
        await page.keyboard.type(text);
        if (await inBox() === text) break;
      }
      await page.keyboard.press('Enter');
      const asked = await until(() => model.seen.slice(before).find((x) => x.picture), 30000, 300);
      const drawn = await until(() => frame.evaluate((alt) => {
        const img = [...document.querySelectorAll('[data-testid="assistant-message"] img')].filter((x) => x.getAttribute('alt') === alt).pop();
        return img && img.complete && img.naturalWidth > 0 ? { src: (img.getAttribute('src') || '').slice(0, 30), width: img.naturalWidth } : null;
      }, IMAGE_ALT), 30000, 500);
      return { slashed, asked, drawn };
    };

    /* The conversation was told to save an image in its own folder and link it by its absolute path. A reply that does
       so is drawn; an image at a web address stays a link. */
    await step('images in a reply', async () => {
      if (!conv) throw new Error('the conversation did not open');
      const { slashed, asked, drawn } = await askForPicture(conv, tab0);
      const same = (a, b) => (process.platform === 'win32' ? String(a).toLowerCase() === String(b).toLowerCase() : a === b);
      check(!!asked && same(asked.imagesNote, slashed), 'the conversation was told to save an image to show in its own folder',
        { told: asked && asked.imagesNote, folder: slashed });
      check(!!drawn && /^data:image\/png;base64,/.test(drawn.src) && drawn.width === 8, 'an image file on this machine that a reply links is drawn',
        drawn || await conv.evaluate(() => {
          const m = [...document.querySelectorAll('[data-testid="assistant-message"]')].pop();
          return { reply: m ? m.innerText.slice(-300) : null, prelude: !!window.__ccpPartsKept };
        }));
      const web = await conv.evaluate((url) => {
        const last = [...document.querySelectorAll('[data-testid="assistant-message"]')].pop();
        if (!last) return null;
        const a = [...last.querySelectorAll('a')].find((x) => x.getAttribute('href') === url);
        return { link: !!a, img: [...last.querySelectorAll('img')].some((x) => x.getAttribute('src') === url) };
      }, IMAGE_WEB);
      check(!!web && web.link && !web.img, 'an image at a web address is shown as a link and not fetched', web);
      await shot('reply-images');

      /* Once an image's file exists, the page asks for it again when its panel comes back into view
         (src/page/94-reply-images.js), here after another editor covered the tab. */
      const late = path.join(profile.home, '.claude', 'scratch', folderName(profile.folder), tab0.id, 'late.png');
      try { fs.rmSync(late, { force: true }); } catch (_) { /* not there */ }
      const lastReply = () => conv.evaluate((alt) => {
        const m = [...document.querySelectorAll('[data-testid="assistant-message"]')].pop();
        if (!m) return null;
        const img = [...m.querySelectorAll('img')].find((x) => x.getAttribute('alt') === alt);
        return { text: m.innerText.slice(-300), width: img && img.complete ? img.naturalWidth : 0 };
      }, IMAGE_ALT).catch(() => null);
      const lateFrom = model.seen.length;
      await conv.locator('[contenteditable][role="textbox"]').first().click();
      await page.keyboard.type(`Please show me the picture at ${late.replace(/\\/g, '/')}`);
      await page.keyboard.press('Enter');
      const lateAsked = await until(() => model.seen.slice(lateFrom).find((x) => x.picture), 30000, 300);
      const missing = lateAsked && await until(async () => { const r = await lastReply(); return r && /There is no such file\./.test(r.text) && r; }, 30000, 500);
      check(!!missing, 'the reply to a picture whose file does not exist yet says there is no such file', await lastReply());
      fs.writeFileSync(late, Buffer.from(SQUARE_PNG, 'base64'));
      const tab = (await claudeTabs()).find((x) => titled(x.label.replace(ENVELOPE, ''), tab0.title));
      if (!tab) throw new Error('the conversation\'s tab is gone');
      await openNotes(tab.column);
      const covered = await until(async () => { const x = (await claudeTabs()).find((y) => y.label === tab.label); return x && !x.active; }, 5000, 200);
      await sleep(1500);
      const whileCovered = await conv.evaluate(() => document.visibilityState).catch((e) => 'unread: ' + String(e).slice(0, 80));
      await page.locator('.tabs-container .tab').filter({ hasText: tab.label.slice(0, 16) }).first().click();
      const shownAgain = missing && await until(async () => { const r = await lastReply(); return r && r.width === 8 && r; }, 20000, 500);
      /* The panel's document may stay visible behind the other editor; Claude Code's host tells the panel all the same. */
      check(!!covered && !!shownAgain, 'once the file is there and another editor has covered the tab, the image is asked for again and drawn when the tab is back in front',
        { covered, whileCovered, reply: await lastReply() });

      /* A host slower than the page's wait between tries. The page's first request for the image is held back until the
         page asks a second time; then only that first request reaches the host, and every later try is dropped. The
         requests are held rather than the answers: the page's own listener for answers is on the window already, and
         a listener added there later hears each answer after it. */
      const slow = path.join(path.dirname(late), 'slow.png'), slowSrc = slow.replace(/\\/g, '/');
      fs.writeFileSync(slow, Buffer.from(BLUE_PNG, 'base64'));
      const held = await conv.evaluate((src) => {
        const was = globalThis.acquireVsCodeApi;
        if (typeof was !== 'function') return 'the page has no acquireVsCodeApi';
        const api = was(), s = { asks: 0, released: false };
        let first = null;
        const wrapped = {
          postMessage: (m) => {
            if (!m || m.type !== 'ccp_image' || m.src !== src) return api.postMessage(m);
            s.asks++;
            if (s.asks === 1) first = m;
            else if (s.asks === 2) { s.released = true; api.postMessage(first); }
            return undefined;
          },
          getState: (...a) => api.getState(...a),
          setState: (...a) => api.setState(...a),
        };
        globalThis.acquireVsCodeApi = () => wrapped;
        window.__ccpTestSlowImages = { state: s, off: () => { globalThis.acquireVsCodeApi = was; } };
        return true;
      }, slowSrc).catch((e) => String(e).slice(0, 120));
      const slowFrom = model.seen.length;
      await conv.locator('[contenteditable][role="textbox"]').first().click();
      await page.keyboard.type(`Please show me the picture at ${slowSrc}`);
      await page.keyboard.press('Enter');
      const slowAsked = await until(() => model.seen.slice(slowFrom).find((x) => x.picture), 30000, 300);
      const slowDrawn = slowAsked && await until(() => conv.evaluate((src) => {
        const m = [...document.querySelectorAll('[data-testid="assistant-message"]')].pop();
        const img = m && [...m.querySelectorAll('img')].find((x) => x.getAttribute('src') === src);
        return img && img.complete && img.naturalWidth === 8;
      }, 'data:image/png;base64,' + BLUE_PNG).catch(() => false), 20000, 500);
      const slowReply = await lastReply();
      const slowState = await conv.evaluate(() => {
        const t = window.__ccpTestSlowImages;
        if (!t) return null;
        t.off();
        delete window.__ccpTestSlowImages;
        return { asks: t.state.asks, released: t.state.released };
      }).catch(() => null);
      check(held === true && !!slowDrawn && !!slowState && slowState.released,
        'the host\'s answer to the first try still draws the image when it arrives after the page has asked again',
        { held, slowAsked: !!slowAsked, slowState, reply: slowReply });
    });

    /* CronCreate keeps a durable scheduled prompt in a file in the project's own folder. The Agents button counts it
       and the agent map lists it. Once the file is removed, both disappear without any other change in the panel. */
    await step('a scheduled prompt in the agent map', async () => {
      if (!conv) throw new Error('the conversation did not open');
      const dir = path.join(profile.folder, '.claude'), file = path.join(dir, 'scheduled_tasks.json');
      fs.mkdirSync(dir, { recursive: true });
      const prompt = 'Check the nightly build and report what failed.';
      /* A prompt in a conversation's own panel turns grey only after that conversation stops; the unit checks cover
         that. */
      fs.writeFileSync(file, JSON.stringify({ tasks: [{ id: 'cafe1234', cron: '*/5 * * * *', prompt, createdAt: Date.now(), recurring: true,
        createdBySessionId: tab0.id, createdInProject: profile.folder }] }, null, 2));
      const button = conv.locator('button, [role="button"]').filter({ hasText: /\b1 timer\b/ }).first();
      const counted = await until(() => button.isVisible().catch(() => false), 60000, 500);
      check(!!counted, 'the Agents button counts the scheduled prompt as 1 timer', await conv.evaluate(() => document.body.innerText.slice(-400)));
      /* Reads the button's dot as drawn: its state and its computed colour. */
      const buttonDot = () => button.evaluate((b) => {
        const dot = b.querySelector('[data-status-dot]');
        return { state: b.getAttribute('data-agents-dot'), colour: dot ? getComputedStyle(dot).backgroundColor : '' };
      }).catch(() => null);
      const coloured = (d) => !!d && !!d.colour && d.colour !== 'rgba(0, 0, 0, 0)' && d.colour !== 'transparent';
      if (counted) {
        const orange = await until(async () => { const d = await buttonDot(); return d && d.state === 'scheduled' && coloured(d) && d; }, 20000, 500);
        check(!!orange, 'with nothing running, the Agents button\'s dot turns orange for a scheduled prompt that will be delivered', orange || await buttonDot());
        await button.click({ timeout: 5000 });
        /* The prompt sits in a folded row, which innerText leaves out. */
        const listed = await until(async () => {
          const sec = mapSection(await mapLook(), 'Scheduled prompts');
          const folded = await conv.evaluate((text) => [...document.querySelectorAll('details pre')].some((p) => p.textContent.includes(text)), prompt);
          return sec && sec.head.count === '1' && sec.cards.length === 1 && sec.cards[0].title === prompt && sec.cards[0].meta === 'every 5 min · never fired' && folded && sec;
        }, 10000, 500);
        check(!!listed && cardsInForm({ cards: listed.cards }) && listed.cards[0].dot === 'scheduled',
          'the agent map lists it under SCHEDULED PROMPTS 1, a card with an orange dot, titled by its prompt and saying when it fires, with the whole prompt in the folded card', listed || await mapLook());
        await shot('agent-map-scheduled');
        await page.keyboard.press('Escape');
      }
      fs.rmSync(file, { force: true });
      const gone = await until(async () => !(await button.isVisible().catch(() => false)), 60000, 500);
      check(!!gone, 'once the file is gone the count goes too, with nothing else redrawing the panel', await conv.evaluate(() => document.body.innerText.slice(-400)));
    });

    /* Claude Code's new look draws a fired CronCreate prompt in the box of a user's message, under its own "Scheduled
       task started" line, and marks the message data-not-typed="fired"; the page puts a grey badge at the top of that
       box (src/page/97-wake-badge.js). Claude Code's line in that box has a background of its own, which the box's blue
       fill goes over, and the prompt is not listed with the user's own messages. The old look draws no such prompt. The
       same holds once the tab is closed and opened again, when the panel reads the prompt from the transcript. */
    await step('a scheduled prompt that fired, drawn with its badge', async () => {
      if (!conv) throw new Error('the conversation did not open');
      const from = model.seen.length;
      await conv.locator('[contenteditable][role="textbox"]').first().click();
      await page.keyboard.type(`Please ${ASK_FOR_WAKE} to check the nightly build.`);
      await page.keyboard.press('Enter');
      if (!await until(() => model.seen.slice(from).find((x) => x.wake), 30000, 300)) throw new Error('no CronCreate call within 30 s of the request for a wake-up');
      const fired = await until(() => model.seen.slice(from).find((x) => x.stream && (x.ask || '').includes(WAKE_PROMPT)), 200000, 1000);
      check(!!fired, 'Claude Code fires the CronCreate prompt within about two minutes', model.seen.slice(from).map((x) => (x.ask || '').slice(0, 60)));
      if (!fired) return;
      const drawn = (frame) => frame.evaluate((words) => {
        const boxes = [...document.querySelectorAll('[class*="userMessage_"]')].filter((b) => (b.innerText || '').includes(words));
        const look = document.body.getAttribute('data-look') === 'new' ? 'new' : 'old';
        if (!boxes.length) return { look, boxes: 0 };
        const b = boxes[0], pill = getComputedStyle(b, '::before'), line = b.querySelector('[data-sender]');
        const sheet = document.querySelector('style[data-ccp-wake]');
        return { look, boxes: boxes.length, fired: !!b.closest('[data-not-typed="fired"]'), content: pill.content, display: pill.display,
          border: pill.borderTopColor, fill: pill.backgroundColor, color: pill.color, weight: pill.fontWeight, round: parseFloat(pill.borderTopLeftRadius) >= 8,
          lang: sheet ? sheet.getAttribute('data-ccp-wake-lang') : null, line: line ? line.textContent.trim() : null,
          below: line ? Math.round(line.getBoundingClientRect().top - b.getBoundingClientRect().top) : null,
          lineFill: line ? getComputedStyle(line).backgroundImage : null,
          listed: (() => { const l = document.getElementById('ccp-toc'), rows = l && l.children[1] ? [...l.children[1].children] : [];
            return rows.filter((r) => (r.textContent || '').includes(words.slice(0, 20))).length; })() };
      }, WAKE_PROMPT).catch((e) => ({ error: String(e).slice(0, 200) }));
      const replyShown = (frame) => frame.evaluate((r) => document.body.innerText.includes(r), WAKE_REPLY).catch(() => false);
      const badged = (d) => !!d && d.boxes === 1 && d.fired && d.content === '"Scheduled wake-up"' && d.display === 'block' && d.lang === 'en'
        && d.border === 'rgb(107, 114, 128)' && d.fill === 'rgb(45, 47, 51)' && d.color === 'rgb(212, 212, 216)' && d.weight === '400' && d.round
        && /^(Scheduled task started|Loop woke up)$/.test(d.line || '') && d.below >= 16
        && /^linear-gradient\(\w+\([^)]*0\.18\)/.test(d.lineFill || '') && (d.lineFill.match(/linear-gradient/g) || []).length === 2 && d.listed === 0;
      const judge = async (frame, when) => {
        const shown = await until(() => replyShown(frame), 30000, 500);
        const d = await until(async () => { const x = await drawn(frame); return x && (x.look === 'old' ? x.boxes === 0 : badged(x)) && x; }, 20000, 500) || await drawn(frame);
        if (d && d.look === 'old') {
          check(!!shown && d.boxes === 0, `${when}, the old look draws no box for the fired prompt, and the reply to it follows`, { shown, d });
        } else {
          check(!!shown && badged(d), `${when}, the new look draws the prompt in a box like your own messages, marked data-not-typed="fired", with a grey "Scheduled wake-up" `
            + 'badge on a line of its own above Claude Code\'s "Scheduled task started", in English; that line is on the box\'s blue fill, '
            + 'and the prompt is not in the list of your messages', { shown, d });
        }
      };
      await judge(conv, 'while the tab stays open');
      await shot('wake-badge');
      if (!await closeTabTitled(tab0.title)) throw new Error('the conversation\'s tab is gone');
      await sleep(1500);
      await exec('claude-vscode.editor.open', tab0.id);
      conv = await conversation(tab0, 60000) || conv;
      await judge(conv, 'once the tab is closed and opened again');
      await shot('wake-badge-reopened');
    });

    await step('a closed tab', async () => {
      await showSl();
      const closed = await call(`const t = vscode.window.tabGroups.all.flatMap((g) => g.tabs).find((x) => x.input && x.input.viewType === ${JSON.stringify(PANEL_VIEW)});
        if (!t) return ''; await vscode.window.tabGroups.close(t); return t.label;`);
      if (!closed) throw new Error('no Claude Code tab to close');
      const which = threads.find((t) => titled(closed, t.title));
      if (!which) throw new Error(`the closed tab ${closed} is none of the fake conversations`);
      const shown = await until(async () => { const r = await slRows().catch(() => null); return r && r.find((x) => x.section === 'closed' && x.title === which.title) && r; }, 20000, 500);
      check(!!shown, 'closing a Claude Code tab puts its conversation in Recently closed at the top of Agent Plus\'s session list', shown || await slRows());
      /* Until its Claude Code process has exited, the row counts as open elsewhere; on Windows that can take a moment. */
      const own = shown && (await until(async () => { const r = slFind(await slRows().catch(() => null), which); return r && r.stripe === 'closed' && r; }, 15000, 500)
        || slFind(await slRows().catch(() => null), which));
      check(!!own && own.stripe === 'closed', 'and its own row has the Recently closed stripe', own);
      await page.mouse.move(5, 880);
      await sleep(300);
      await shot('recently-closed');
    });

    /* Agent Plus counts the running conversations in its status bar entry and lists them in its Conversations view from
       what this extension reports (listConversations in src/claude-source.js). `claude agents`, which says what runs,
       is read at most every 30 s, so a tab opened here counts as soon as its panel reports, and one closed here stops
       counting once its process has ended, which the extension reads again 3 and 10 s after the close. */
    await step('Agent Plus\'s running conversations following the tabs', async () => {
      const open = (await claudeTabs()).map((x) => x.label);
      const t = tabThreads().find((x) => !open.some((l) => titled(l, x.title)));
      if (!t) throw new Error(`both fake conversations that open in a tab already have one: ${JSON.stringify(open)}`);
      await exec('agentPlus.showConversations');
      const listed = () => page.evaluate((title) => {
        const panel = document.getElementById('workbench.parts.panel');
        const rows = panel ? [...panel.querySelectorAll('.monaco-list-row')].map((r) => (r.innerText || r.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim()) : [];
        return { rows, has: rows.some((r) => r.startsWith(title)) };
      }, t.title);
      const before = await until(async () => { const l = await listed(); return !l.has && l; }, 40000, 1000);
      check(!!before, 'a fake conversation is not in Agent Plus\'s Conversations view before its tab opens', before || await listed());
      const opened = Date.now();
      await openTab(t.id);
      const came = await until(async () => { const l = await listed(); return l.has && l; }, 10000, 300);
      check(!!came, 'once it opens in a tab it is listed there within 10 s, without waiting for claude agents to be read again',
        Object.assign({ seconds: (Date.now() - opened) / 1000 }, came || await listed()));
      const label = await until(async () => { const x = (await claudeTabs()).find((c) => titled(c.label, t.title)); return x && x.label; }, 10000, 300);
      const closedAt = Date.now();
      await call(`const t = vscode.window.tabGroups.all.flatMap((g) => g.tabs).find((x) => x.input && x.input.viewType === ${JSON.stringify(PANEL_VIEW)} && x.label === arg);
        if (t) await vscode.window.tabGroups.close(t); return !!t;`, label || '');
      const went = await until(async () => { const l = await listed(); return !l.has && l; }, 15000, 500);
      check(!!went, 'after its tab closes and its process ends, it leaves the view within 15 s',
        Object.assign({ seconds: (Date.now() - closedAt) / 1000 }, went || await listed()));
      await shot('running-follows-tabs');
      await exec('workbench.action.closePanel').catch(() => {});
    });

    await step('the sidebar and new conversations', async () => {
      await showSl();
      const t2 = threads[2];
      const tabsBefore = (await claudeTabs()).length;
      await slPick(t2, 'Open in Sidebar');
      const side = await until(async () => await auxiliaryVisible() && await conversation(t2, 1000), 60000, 1000);
      check(!!side && (await claudeTabs()).length === tabsBefore, 'Open in Sidebar in its row\'s menu opens the conversation in the secondary sidebar, with no new tab',
        { sidebar: await auxiliaryVisible(), tabs: await tabs() });
      await shot('resumed-in-sidebar');
      /* The sidebar is narrower than a reply's stamp: it wraps between its parts rather than running past its column. */
      // A reply hidden as quiet keeps its stamp attribute but takes no room, so only rows on screen are measured.
      const stampsFit = () => side.evaluate(() => [...document.querySelectorAll('[data-testid="assistant-message"] [data-ccp-ts]')]
        .filter((e) => e.getClientRects().length).map((e) => {
        const b = getComputedStyle(e, '::before');
        /* How far the row runs past its column without the time: in the new look a tool's box is drawn 4 px wider
           than its row, with or without one. */
        const was = e.getAttribute('data-ccp-ts');
        e.removeAttribute('data-ccp-ts');
        const bare = e.scrollWidth - e.clientWidth;
        e.setAttribute('data-ccp-ts', was);
        return { stamp: was, width: Math.round(parseFloat(b.width)), column: e.clientWidth,
          past: e.scrollWidth - e.clientWidth, bare, wrapped: parseFloat(b.height) > 2 * parseFloat(b.fontSize) };
      }));
      const fit = (side && await until(async () => { const f = await stampsFit(); return f.length >= t2.turns.length && f; }, 10000, 500))
        || (side ? await stampsFit() : []);
      check(fit.length >= t2.turns.length && fit.every((f) => f.width <= f.column && f.past <= Math.max(0, f.bare)),
        'in the sidebar every reply\'s stamp stays inside its column', fit);
      if (fit.length && !fit.some((f) => f.wrapped)) note('the sidebar was wide enough for every stamp, so none had to wrap');
      await exec('workbench.action.closeAuxiliaryBar');

      await showSl();
      await sl.locator('.sl-new-half[data-where="sidebar"]').click();
      const sideNew = await until(auxiliaryVisible, 20000, 500);
      check(!!sideNew && (await claudeTabs()).length === tabsBefore, 'New in sidebar in Agent Plus\'s session list opens Claude Code in the secondary sidebar, with no new tab', await tabs());
      await shot('new-in-sidebar');
      await exec('workbench.action.closeAuxiliaryBar');

      await showSl();
      await sl.locator('.sl-new-half[data-where="tab"]').click();
      const tabNew = await until(async () => { const x = await claudeTabs(); return x.length === tabsBefore + 1 && x.find((y) => y.active) && x; }, 30000, 500);
      check(!!tabNew, 'New in tab opens a new Claude Code tab', await tabs());
      /* Its page takes the focus as it starts; the next step's menu would close under it. */
      const fresh = await frameWhere(() => !!document.querySelector('[contenteditable][role="textbox"]') && !document.querySelector('[class*="userMessage_"]:not([data-pinned-line])'), 60000);
      /* Claude Code can give a new tab its session id before anything is sent in it; it then has no messages yet,
         which is how a supervisor's new tab knows itself (src/page/91-answer.js submitNew). */
      const early = fresh ? await until(async () => {
        const s = await fresh.evaluate(() => {
          const send = document.querySelector('button[type="submit"][data-permission-mode]');
          const k = send && Object.keys(send).find((x) => x.startsWith('__reactFiber$'));
          for (let n = k ? send[k] : null, i = 0; n && i < 60; n = n.return, i++) {
            const p = n.memoizedProps;
            if (p && p.session && p.session.agentMapAgents) {
              const id = p.session.sessionId && p.session.sessionId.value, m = p.session.messages && p.session.messages.value;
              return { id: typeof id === 'string' ? id : '', messages: Array.isArray(m) ? m.length : null };
            }
          }
          return null;
        }).catch(() => null);
        return s && s.id && s;
      }, 15000, 500) : null;
      if (!early) note('the new tab had no session id 15 s after it started, so the check of its messages before the first one did not run');
      else check(early.messages === 0, 'a new tab has no messages yet when Claude Code gives it its session id before its first message', early);
      await sleep(2000);
      await shot('new-in-tab');
    });

    /* What src/panel-rebuild.js does for a page whose script never arrives. */
    await step('a panel whose script did not arrive', async () => {
      const cc = fs.readdirSync(profile.exts).find((n) => n.startsWith('anthropic.claude-code-'));
      const file = path.join(profile.exts, cc, 'webview', 'index.js');
      const away = file + '.ccp-away';
      let back = false;
      const putBack = () => { if (back) return; back = true; fs.renameSync(away, file); };
      const before = new Set(page.frames());
      const tabsBefore = (await claudeTabs()).length;
      await showSl();
      fs.renameSync(file, away);
      try {
        await sl.locator('.sl-new-half[data-where="tab"]').click();
        const notice = await frameWhere(() => !!document.querySelector('#claude-load-failure h1'), 30000, undefined, before);
        check(!!notice, 'with its script missing, a new Claude Code tab ends on its notice that it couldn\'t load', await tabs());
        putBack();
        if (notice) await shot('script-not-delivered');
        const up = notice && await frameWhere(() => !!document.querySelector('[contenteditable][role="textbox"]')
          && !document.querySelector('#claude-load-failure h1'), 40000, undefined, before);
        check(!!up, 'once the script is back, this extension builds the page again without a reload, and it shows a new conversation\'s input box', await tabs());
        if (up) await shot('built-again');
      } finally {
        putBack();
      }
      const mine = (await claudeTabs()).filter((t) => t.active);
      if ((await claudeTabs()).length === tabsBefore + 1 && mine.length) {
        await call(`const t = vscode.window.tabGroups.activeTabGroup.activeTab; if (t) await vscode.window.tabGroups.close(t); return true;`);
      }
    });

    /* A dropped tab reopened while the window draws no page, as when the computer sleeps and the connection comes back:
       with Claude Code's script missing the reopened tab's page cannot load, so the tab is closed again rather than left
       to come back as an empty conversation, and its conversation stays on the window's list; with the script back, it
       is reopened from that list and its page shows the conversation. */
    await step('a reopened tab whose page does not load', async () => {
      const t = LIST_THREADS.reopenLater;
      fakeHome.writeThreads(profile.home, profile.folder, [t]);
      const cc = fs.readdirSync(profile.exts).find((n) => n.startsWith('anthropic.claude-code-'));
      const file = path.join(profile.exts, cc, 'webview', 'index.js'), away = file + '.ccp-away';
      let back = false;
      const putBack = () => { if (back) return; back = true; fs.renameSync(away, file); };
      const kept = () => call('return typeof globalThis.__ccpDroppedKept === "function" ? globalThis.__ccpDroppedKept().map((e) => e.sessionId) : null;');
      const tabOf = async () => (await claudeTabs()).find((x) => titled(x.label, t.title));
      const count = async () => (await claudeTabs()).length;
      const before = await count();
      fs.renameSync(file, away);
      try {
        await call('await globalThis.__ccpReopenDropped([{ sessionId: arg.id, title: arg.title, fullEditor: true }], 8000); return true;', { id: t.id, title: t.title }, 60000);
        const closed = await until(async () => (await count()) === before, 10000, 300);
        const held = await kept();
        check(!!closed && Array.isArray(held) && held.includes(t.id),
          'a tab reopened for a dropped conversation whose page does not load is closed again, and the conversation is kept to reopen', { tabs: await claudeTabs(), kept: held });
        putBack();
        await call('await globalThis.__ccpReopenDropped(undefined, 30000); return true;', undefined, 60000);
        const open = await until(tabOf, 30000, 500);
        const loaded = open && await conversation(t, 60000);
        const left = await kept();
        check(!!open && !!loaded && Array.isArray(left) && !left.includes(t.id),
          'once pages load again, the kept conversation is reopened in a tab that shows it, and it leaves the list', { tabs: await claudeTabs(), kept: left });
      } finally {
        putBack();
        if (await tabOf()) await closeTabTitled(t.title);
      }
    });

    await step('an archived conversation', async () => {
      const t1 = threads[1];
      const tabOf = async () => (await claudeTabs()).find((x) => titled(x.label, t1.title));
      const live = () => {
        const dir = path.join(profile.home, '.claude', 'sessions');
        let names = [];
        try { names = fs.readdirSync(dir).filter((n) => n.endsWith('.json')); } catch (_) { return false; }
        return names.some((n) => {
          try {
            const d = JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8'));
            if (d.sessionId !== t1.id) return false;
            try { process.kill(d.pid, 0); return true; } catch (e) { return !!(e && e.code === 'EPERM'); }
          } catch (_) { return false; }
        });
      };
      const archivedRow = async () => { const r = await slRows().catch(() => null); return (r || []).find((x) => x.section === 'archived' && x.title === t1.title) || null; };
      const openArchived = async () => {
        const head = sl.locator('.sl-section[data-key="archived"] .sl-head').first();
        if (!await head.evaluate((e) => e.parentElement.classList.contains('sl-open')).catch(() => true)) await head.click();
      };
      /* Archived while it is open in a tab, so that deleting meets a conversation that is open. */
      await exec('claude-vscode.editor.open', t1.id);
      const opened = !!await until(tabOf, 20000, 500);
      if (!opened) note('the conversation did not open in a tab, so deleting an open one was not tried');
      await showSl();
      await slPick(t1, 'Archive');
      check(!!await until(archivedRow, 15000, 500), 'Archive moves the conversation to Archived in Agent Plus\'s session list', await slRows());
      await openArchived();
      const archivedAt = sl.locator('.sl-section[data-key="archived"] .sl-row').filter({ has: sl.locator('.sl-title', { hasText: t1.title }) }).first();
      const archivedMenu = async () => { await page.keyboard.press('Escape'); await archivedAt.click({ button: 'right' }); const m = await slMenu(); await page.keyboard.press('Escape'); return m; };
      if (opened) {
        const m = await archivedMenu();
        check(!!m && !m.includes('Delete...') && fs.existsSync(transcriptOf(t1)), 'an archived conversation open in a tab offers no Delete...', m);
        await call(`const t = vscode.window.tabGroups.all.flatMap((g) => g.tabs).find((x) => x.input && x.input.viewType === ${JSON.stringify(PANEL_VIEW)}
          && x.label && ${JSON.stringify(t1.title)}.startsWith(x.label.replace(/…$/, '')) && x.label.length >= 12);
          if (t) await vscode.window.tabGroups.close(t); return !!t;`);
        const gone = await until(async () => !(await tabOf()) && !live(), 30000, 500);
        check(!!gone, 'closing its tab ends its Claude Code process', { tab: await tabOf(), running: live() });
      }
      /* For a moment after its process ends, a menu opened again can lack the Delete... the one before had. */
      const deleteMenu = async () => {
        await page.keyboard.press('Escape');
        await archivedAt.click({ button: 'right' });
        const m = await slMenu();
        if (m && m.includes('Delete...')) return m;
        await page.keyboard.press('Escape');
        return null;
      };
      const rowFacts = async () => {
        const m = await archivedMenu();
        await archivedAt.hover();
        await sleep(800);
        return { menu: m, hover: await slHoverText(), row: await archivedRow() };
      };
      const menu = await until(deleteMenu, 20000, 1000);
      check(!!menu, 'once nothing has it open, an archived conversation\'s menu has Delete...', menu || await rowFacts());
      await shot('archived-menu');
      if (menu) {
        await slChoose('Delete...');
        const d = await until(dialog, 15000, 300);
        check(!!d && d.text.includes(t1.title) && /transcript/.test(d.text) && d.text.includes('This cannot be undone.') && d.buttons.includes('Delete') && d.buttons.includes('Cancel'),
          'Delete... first opens a dialog that names the conversation and what of it is on disk, says it cannot be undone, and offers Delete and Cancel', d);
        await shot('delete-confirmation');
        if (d) check(await answerDialog('Cancel') && fs.existsSync(transcriptOf(t1)), 'Cancel closes it and deletes nothing', transcriptOf(t1));
        const still = await until(deleteMenu, 20000, 1000);
        await page.keyboard.press('Escape');
        check(!!still, 'after Cancel its menu still has Delete...', still || await rowFacts());
      }
      /* Later steps use this conversation as an ordinary one. */
      await archivedAt.hover();
      await archivedAt.locator('.sl-act[data-act="unarchive"]').click();
      await page.mouse.move(5, 880);
      const back = await until(async () => { const r = await slRow(t1); return r && r.section === 'ungrouped' && r; }, 15000, 500);
      check(!!back, 'Unarchive puts it back among the other conversations, for the steps after this one', back || await slRows());
    });

    /* Rename in Agent Plus's session list. A conversation no process has open gets the title in its transcript, as
       Claude Code's own rename writes it, and is not opened for it. When a tab here shows the conversation, the rename
       goes through its panel, so that the tab and Claude Code take the title as well. */
    await step('renaming from Agent Plus\'s session list', async () => {
      const { renameClosed: shut, renameOpen: shown } = LIST_THREADS;
      fakeHome.writeThreads(profile.home, profile.folder, [shut, shown]);
      await showSl();
      const listed = await until(async () => { const r = await slRows().catch(() => null); return r && slFind(r, shut) && slFind(r, shown) && r; }, 30000, 500);
      if (!listed) throw new Error(`the conversations written for this step are not listed: ${JSON.stringify(await slRows().catch(() => null))}`);
      const customTitles = (t) => {
        let text = '';
        try { text = fs.readFileSync(transcriptOf(t), 'utf8'); } catch (_) { return []; }
        return text.split('\n').map((l) => { try { return JSON.parse(l); } catch (_) { return null; } })
          .filter((r) => r && r.type === 'custom-title').map((r) => r.customTitle);
      };
      /* The list edits a title in place and selects it. */
      const renameRow = async (t, title) => {
        await slPick(t, 'Rename');
        if (!await until(() => sl.evaluate(() => !!document.querySelector('.sl-title.sl-editing')), 5000, 100)) throw new Error('the row\'s title did not become editable');
        await page.keyboard.type(title);
        await page.keyboard.press('Enter');
      };
      /* Who gave each conversation its title (src/title-record.js), in the file beside its plan. */
      const titleRecord = (t) => { try { return JSON.parse(fs.readFileSync(path.join(profile.home, '.claude', 'plugins', 'data', DATA_NAME, t.id.toLowerCase() + '.title.json'), 'utf8')); } catch (_) { return null; } };
      const seenFirst = await until(() => { const r = titleRecord(shut); return r && r.title === shut.title && r; }, 15000, 300);
      check(!!seenFirst && seenFirst.by === (customTitles(shut).length ? 'user' : 'extension'),
        'the title the list shows for a conversation is recorded, and counted as the user\'s only when the user gave it', { record: titleRecord(shut), custom: customTitles(shut) });
      const SHUT_TITLE = 'Release checklist sorted by owner';
      await renameRow(shut, SHUT_TITLE);
      const written = await until(() => customTitles(shut).includes(SHUT_TITLE), 15000, 300);
      const relisted = written && await until(async () => { const r = await slRowsOf(shut.id); return r.length && r.every((x) => x.title === SHUT_TITLE) && r; }, 15000, 500);
      check(!!relisted && !(await claudeTabs()).some((x) => titled(x.label, shut.title) || titled(x.label, SHUT_TITLE)) && !liveRecords().some((d) => d.sessionId === shut.id),
        'Rename in Agent Plus\'s list writes the new title into the transcript of a conversation no process has open, as Claude Code\'s own rename does, and its row shows it, with nothing opened',
        { titles: customTitles(shut), rows: await slRowsOf(shut.id), tabs: await claudeTabs() });
      const byUser = await until(() => { const r = titleRecord(shut); return r && r.title === SHUT_TITLE && r; }, 10000, 300);
      check(!!byUser && byUser.by === 'user' && byUser.steward === '', 'and the new title is recorded as the user\'s', titleRecord(shut));

      const SHOWN_TITLE = 'Cold start of the worker measured';
      const shownTab = async () => (await claudeTabs()).find((x) => titled(x.label, shown.title) || titled(x.label, SHOWN_TITLE));
      await openTab(shown.id);
      try {
        if (!await until(shownTab, 30000, 500)) throw new Error('the conversation to rename did not open in a tab');
        if (!await conversation(shown, 60000)) throw new Error('the conversation to rename did not load in its tab');
        await showSl();
        await renameRow(shown, SHOWN_TITLE);
        const relabeled = await until(async () => (await claudeTabs()).find((x) => titled(x.label, SHOWN_TITLE)), 20000, 500);
        const recorded = await until(() => customTitles(shown).includes(SHOWN_TITLE), 20000, 300);
        const rowNow = await until(async () => { const r = await slRowsOf(shown.id); return r.length && r.every((x) => x.title === SHOWN_TITLE) && r; }, 15000, 500);
        check(!!relabeled && !!recorded && !!rowNow,
          'when a tab here shows the conversation, the rename goes through its panel: the tab takes the new title, Claude Code records it in the transcript, and the row shows it',
          { tabs: await claudeTabs(), titles: customTitles(shown), rows: await slRowsOf(shown.id) });
        await shot('agent-plus-list-renamed');
      } finally {
        /* The steps after this one count the conversations and tabs open here. */
        if (await shownTab()) {
          const closed = await closeTabTitled(SHOWN_TITLE) || await closeTabTitled(shown.title);
          check(closed && !!await until(async () => !(await shownTab()), 10000, 300), 'the tab this step opened is closed again', await claudeTabs());
        }
      }
    });

    /* A conversation asking for a title of its own, as the plugin's retitle.py asks: the command is in the
       conversation's transcript, the script writes a request and waits, and this window renames the conversation and
       answers. A request whose command is not in the transcript is refused. */
    await step('a conversation renaming itself', async () => {
      const { retitleClosed: shut, retitleOpen: shown } = LIST_THREADS;
      fakeHome.writeThreads(profile.home, profile.folder, [shut, shown]);
      const dataDir = path.join(profile.home, '.claude', 'plugins', 'data', DATA_NAME);
      const script = path.join(__dirname, '..', '..', 'claude-plugin', 'agent-work-plan', 'hooks', 'retitle.py');
      const customTitles = (t) => {
        let text = '';
        try { text = fs.readFileSync(transcriptOf(t), 'utf8'); } catch (_) { return []; }
        return text.split('\n').map((l) => { try { return JSON.parse(l); } catch (_) { return null; } })
          .filter((r) => r && r.type === 'custom-title').map((r) => r.customTitle);
      };
      let calls = 0;
      /* Runs retitle.py as conversation `t` runs it, with its tool call in the transcript first unless `logged` is false. */
      const ask = async (t, title, logged = true) => {
        const n = String(++calls).padStart(3, '0');
        const answered = logged ? fakeHome.appendToolCall(transcriptOf(t), { sessionId: t.id, cwd: profile.folder,
          uuid: `${t.id.slice(0, 24)}000000000${n}`, toolId: `toolu_retitle_${n}`,
          command: `python3 ${script} <<'EOF'\n${title}\nEOF`, description: 'Give this conversation a title' }) : null;
        const said = await new Promise((resolve) => {
          const kid = require('child_process').spawn(process.platform === 'win32' ? 'python' : 'python3', [script, dataDir],
            { env: Object.assign({}, process.env, { CLAUDE_CODE_SESSION_ID: t.id }) });
          let out = '';
          kid.stdout.on('data', (d) => { out += d; });
          kid.stderr.on('data', (d) => { out += d; });
          kid.on('error', (e) => resolve('could not run the script: ' + e.message));
          kid.on('exit', () => resolve(out.trim()));
          kid.stdin.end(title);
        });
        if (answered) answered(said);
        return said;
      };
      await showSl();
      if (!await until(async () => { const r = await slRows().catch(() => null); return r && slFind(r, shut) && slFind(r, shown); }, 30000, 500)) {
        throw new Error(`the conversations written for this step are not listed: ${JSON.stringify(await slRows().catch(() => null))}`);
      }

      const FORGED = 'Nightly export blocked by vacuum';
      const forged = await ask(shut, FORGED, false);
      check(/^Not renamed: .*transcript/.test(forged) && !customTitles(shut).includes(FORGED),
        'a request for a conversation whose transcript does not have the command that asked is refused, and its title stays',
        { said: forged, titles: customTitles(shut) });

      const SHUT_TITLE = 'Export waits on the vacuum lock';
      const said = await ask(shut, SHUT_TITLE);
      const relisted = await until(async () => { const r = await slRowsOf(shut.id); return r.length && r.every((x) => x.title === SHUT_TITLE) && r; }, 15000, 500);
      check(/^Renamed: /.test(said) && customTitles(shut).includes(SHUT_TITLE) && !!relisted
        && !(await claudeTabs()).some((x) => titled(x.label, shut.title) || titled(x.label, SHUT_TITLE)),
        'a conversation no process has open asks for a title with retitle.py: the title is written into its transcript, its row shows it, the script says it was renamed, and nothing is opened',
        { said, titles: customTitles(shut), rows: await slRowsOf(shut.id), tabs: await claudeTabs() });
      const shutRecord = (() => { try { return JSON.parse(fs.readFileSync(path.join(dataDir, shut.id + '.title.json'), 'utf8')); } catch (_) { return null; } })();
      const WIDE = 'Nightly export waits on the vacuum lock again';
      const wide = await ask(shown, WIDE);
      check(!!shutRecord && shutRecord.by === 'self' && shutRecord.title === SHUT_TITLE && /^Not renamed: .*45 wide/.test(wide) && !customTitles(shown).includes(WIDE),
        'its title is recorded as its own, and a title wider than 32 is refused rather than cut', { record: shutRecord, said: wide });
      /* A second rename the same day, sent in the request format retitle.py uses but skipping the script's own check of
         the record: the window refuses it, going by its own record of renames (src/retitle.js). */
      {
        const AGAIN = 'Export lock found';
        const key = 'secondrename01';
        fakeHome.appendToolCall(transcriptOf(shut), { sessionId: shut.id, cwd: profile.folder, uuid: `${shut.id.slice(0, 24)}000000000990`, toolId: 'toolu_retitle_990',
          command: `python3 ${script} <<'EOF'\n${AGAIN}\nEOF`, description: 'Give this conversation a title' });
        const folder = path.join(dataDir, 'retitle');
        fs.mkdirSync(folder, { recursive: true });
        fs.writeFileSync(path.join(folder, `${key}.tmp`), JSON.stringify({ format: 1, key, agent: 'Claude Code', sessionId: shut.id, title: AGAIN, at: Date.now(), via: 'command' }));
        fs.renameSync(path.join(folder, `${key}.tmp`), path.join(folder, `${key}.json`));
        const answer = await until(() => { try { return JSON.parse(fs.readFileSync(path.join(folder, `${key}.result.json`), 'utf8')); } catch (_) { return null; } }, 20000, 300);
        check(!!answer && answer.outcome === 'refused' && /it can be renamed again after /.test(answer.reason || '') && !customTitles(shut).includes(AGAIN),
          'a second rename the same day that reaches the window without the script\'s own check is refused by the window, and the title stays', { answer, titles: customTitles(shut) });
        try { fs.rmSync(path.join(folder, `${key}.result.json`), { force: true }); } catch (_) { /* read and removed */ }
      }

      const SHOWN_TITLE = 'Open tickets per team';
      const shownTab = async () => (await claudeTabs()).find((x) => titled(x.label, shown.title) || titled(x.label, SHOWN_TITLE));
      await openTab(shown.id);
      try {
        if (!await until(shownTab, 30000, 500)) throw new Error('the conversation to rename did not open in a tab');
        if (!await conversation(shown, 60000)) throw new Error('the conversation to rename did not load in its tab');
        const saidShown = await ask(shown, SHOWN_TITLE);
        const relabeled = await until(async () => (await claudeTabs()).find((x) => titled(x.label, SHOWN_TITLE)), 20000, 500);
        const recorded = await until(() => customTitles(shown).includes(SHOWN_TITLE), 20000, 300);
        check(/^Renamed: /.test(saidShown) && !!relabeled && !!recorded,
          'a conversation shown in a tab here asks for a title: the rename goes through its panel, so the tab takes the title and Claude Code records it in the transcript',
          { said: saidShown, tabs: await claudeTabs(), titles: customTitles(shown) });
        await shot('conversation-renamed-itself');
      } finally {
        /* The steps after this one count the tabs open here. */
        if (await shownTab()) {
          const closed = await closeTabTitled(SHOWN_TITLE) || await closeTabTitled(shown.title);
          check(closed && !!await until(async () => !(await shownTab()), 10000, 300), 'its tab is closed again', await claudeTabs());
        }
      }
      const left = (() => { try { return fs.readdirSync(path.join(dataDir, 'retitle')); } catch (_) { return []; } })();
      check(!left.some((n) => n.endsWith('.json') && !n.endsWith('.result.json')) && !left.some((n) => n.endsWith('.claimed')),
        'no request is left waiting or claimed once each has its answer', left);
    });

    /* A supervisor archiving conversations it manages (steward-relay.py --archive): carried out after the user asked for
       it in the supervisor conversation, so the row moves to Archived in Agent Plus's session list, and refused after a
       notice, so the other row stays where it is. A second supervisor of that other conversation only observes it, and
       its --archive is refused with the lead named. */
    await step('a supervisor archiving conversations', async () => {
      const { archiveBy: sup, archiveDone: done, archiveKept: kept, archiveSeen: seen } = LIST_THREADS;
      fakeHome.writeThreads(profile.home, profile.folder, [sup, done, kept, seen]);
      const dataDir = path.join(profile.home, '.claude', 'plugins', 'data', DATA_NAME);
      const st = require('../../src/stewards');
      st.setManaged(sup.id, [done.id, kept.id], { [done.id]: done.title, [kept.id]: kept.title }, { dir: dataDir, title: sup.title });
      st.setManaged(seen.id, [kept.id], { [kept.id]: kept.title }, { dir: dataDir, title: seen.title });
      const script = path.join(__dirname, '..', '..', 'claude-plugin', 'agent-work-plan', 'hooks', 'steward-relay.py');
      let n = 0;
      const lastUuid = (t) => {
        for (const l of fs.readFileSync(transcriptOf(t), 'utf8').split('\n').reverse()) {
          try { const r = JSON.parse(l); if ((r.type === 'user' || r.type === 'assistant') && r.uuid) return r.uuid; } catch (_) { /* not an entry */ }
        }
        return null;
      };
      /* A message in the supervisor conversation, typed by the user or, with `from`, arrived some other way. */
      const says = (text, from) => fs.appendFileSync(transcriptOf(sup), JSON.stringify({ parentUuid: lastUuid(sup), sessionId: sup.id, cwd: profile.folder,
        isSidechain: false, type: 'user', uuid: `${sup.id.slice(0, 24)}${String(880000 + ++n).padStart(12, '0')}`, timestamp: new Date().toISOString(),
        permissionMode: 'default', promptSource: from ? 'system' : 'user', origin: { kind: from || 'human' }, message: { role: 'user', content: text } }) + '\n');
      const archiveAs = (ids) => {
        const answered = fakeHome.appendToolCall(transcriptOf(sup), { sessionId: sup.id, cwd: profile.folder,
          uuid: `${sup.id.slice(0, 24)}${String(890000 + ++n).padStart(12, '0')}`, toolId: `toolu_archive_${n}`,
          command: `python3 ${script} --archive ${ids.join(' ')}`, description: 'Archive for the user' });
        return new Promise((resolve) => {
          const kid = require('child_process').spawn(process.platform === 'win32' ? 'python' : 'python3', [script, '--archive', ...ids, dataDir],
            { env: Object.assign({}, process.env, { CLAUDE_CODE_SESSION_ID: sup.id }) });
          let out = '';
          kid.stdout.on('data', (d) => { out += d; });
          kid.stderr.on('data', (d) => { out += d; });
          kid.on('error', (e) => resolve('could not run the script: ' + e.message));
          kid.on('exit', () => resolve(out.trim()));
          kid.stdin.end('');
        }).then((said) => { answered(said); return said; });
      };
      const archivedRow = async (t) => (await slRowsOf(t.id)).some((x) => x.section === 'archived');
      const supTab = async () => (await claudeTabs()).find((x) => titled(String(x.label || '').replace(TRAILING_MARKS, ''), sup.title));
      await showSl();
      if (!await until(async () => { const r = await slRows().catch(() => null); return r && slFind(r, done) && slFind(r, kept); }, 30000, 500)) {
        throw new Error(`the conversations written for this step are not listed: ${JSON.stringify(await slRows().catch(() => null))}`);
      }
      await openTab(sup.id);
      try {
        if (!await until(supTab, 30000, 500)) throw new Error('the supervisor conversation did not open in a tab');
        if (!await conversation(sup, 60000)) throw new Error('the supervisor conversation did not load in its tab');
        says(`Please archive ${done.title}.`);
        const said = await archiveAs([done.id]);
        const moved = /^Archived: .*\(7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e6c9\)\.$/.test(said) && await until(() => archivedRow(done), 20000, 500);
        check(!!moved, 'when the user asks for it there, a supervisor archives a conversation it manages: the script says so and the row moves to Archived in Agent Plus\'s session list',
          { said, rows: await slRowsOf(done.id) });
        says('Steward notice from Claude Code Plus, not a message from the user. Conversations you manage changed:', 'cross-session');
        const refused = await archiveAs([kept.id]);
        check(/^Not done: conversations are archived only when the user asks for it/.test(refused) && !await archivedRow(kept),
          'after a notice, with no request from the user, the supervisor\'s --archive is refused and the conversation stays where it is', { refused, rows: await slRowsOf(kept.id) });
        const seenT = Object.assign({ folder: profile.folder }, seen);
        sv.says(seenT, `Please archive ${kept.title}.`);
        const observed = await sv.run(seenT, ['--archive', kept.id]);
        check(observed.startsWith(`Not archived: "${kept.title}" (${kept.id}): `) && observed.includes(`is led by "${sup.title}" (${sup.id}); you observe it.`) && !await archivedRow(kept),
          'even when the user asked for it, the --archive of a supervisor that only observes the conversation is refused, with its lead named', { observed, rows: await slRowsOf(kept.id) });
        await shot('supervisor-archived');
      } finally {
        st.setManaged(sup.id, [], {}, { dir: dataDir });
        st.setManaged(seen.id, [], {}, { dir: dataDir });
        /* The steps after this one count the tabs open here. */
        if (await supTab()) {
          const closed = await closeTabTitled(sup.title);
          check(closed && !!await until(async () => !(await supTab()), 10000, 300), 'the supervisor\'s tab is closed again', await claudeTabs());
        }
      }
    });

    /* When the user, typing in a supervisor's conversation, asks it to move the conversations it leads to another
       conversation, it moves them: the other conversation becomes their supervisor and lead, and they leave the first
       one's list. A move that names a notice as the user's message is refused. Then the first supervisor runs
       --transfer --auto without a message from the user: a conversation its "New conversations" switch added moves to
       the other one. */
    await step('a supervisor moving conversations to another', async () => {
      const { moveBy: sup, moveOne: one, moveTwo: two, moveTo: to, moveNew: fresh, moveTicked: ticked } = LIST_THREADS;
      fakeHome.writeThreads(profile.home, profile.folder, [sup, one, two, to, fresh, ticked]);
      const dataDir = path.join(profile.home, '.claude', 'plugins', 'data', DATA_NAME);
      const st = require('../../src/stewards');
      st.setManaged(sup.id, [one.id, two.id], { [one.id]: one.title, [two.id]: two.title }, { dir: dataDir, title: sup.title });
      const supT = Object.assign({ folder: profile.folder }, sup);
      const supTab = async () => (await claudeTabs()).find((x) => titled(String(x.label || '').replace(TRAILING_MARKS, ''), sup.title));
      const toTab = async () => (await claudeTabs()).find((x) => titled(String(x.label || '').replace(TRAILING_MARKS, ''), to.title));
      await showSl();
      if (!await until(async () => { const r = await slRows().catch(() => null); return r && slFind(r, one) && slFind(r, two) && slFind(r, to); }, 30000, 500)) {
        throw new Error(`the conversations written for this step are not listed: ${JSON.stringify(await slRows().catch(() => null))}`);
      }
      await openTab(sup.id);
      try {
        if (!await until(supTab, 30000, 500)) throw new Error('the supervisor conversation did not open in a tab');
        if (!await conversation(sup, 60000)) throw new Error('the supervisor conversation did not load in its tab');
        const notice = 'Supervisor notice from Claude Code Plus, not a message from the user. Conversations you manage changed:';
        sv.says(supT, notice, 'cross-session');
        const rows = fs.readFileSync(transcriptOf(sup), 'utf8').trim().split('\n');
        const noticeAt = JSON.parse(rows[rows.length - 1]).timestamp.slice(0, 19).replace('T', ' ') + ' UTC';
        const refused = await sv.run(supT, ['--transfer', to.id, one.id, '--said-at', noticeAt]);
        check(/^Not done: conversations are moved to another supervisor only when the user asks for it/m.test(refused)
          && /does not count: it is a supervisor notice/.test(refused) && !st.read(dataDir)[to.id],
        'a move that names a notice as the user\'s message is refused, and nothing moves', { refused, noticeAt });
        sv.says(supT, `Move ${one.title} and ${two.title} to ${to.title}; it supervises them from now on.`);
        sv.says(supT, notice, 'cross-session');
        const said = await sv.run(supT, ['--transfer', to.id, one.id, two.id]);
        const table = st.read(dataDir), leads = st.state(dataDir).leads;
        check(said.includes(`Moved: "${one.title}" (${one.id}).`) && said.includes(`Moved: "${two.title}" (${two.id}).`)
          && said.includes(`Move ${one.title} and ${two.title}`) && JSON.stringify((table[to.id] || { manages: [] }).manages) === JSON.stringify([one.id, two.id])
          && !table[sup.id] && leads[one.id] && leads[one.id].lead === to.id && leads[two.id] && leads[two.id].lead === to.id,
        'when the user asks for it there, with a notice before the call, a supervisor moves the conversations it leads to another conversation, which becomes '
          + 'their supervisor and lead, and they are off the first supervisor\'s list', { said, table, leads: [leads[one.id], leads[two.id]] });
        await shot('supervisor-moved');
        /* The Supervisor panel takes running conversations from `claude agents`, which is read at most every half minute.
           This step opens the conversation they were moved to in a tab just after a read, so the panel can list it at
           once only through that tab. */
        const parts = (id) => call('return typeof globalThis.__ccpActivityParts === "function" ? globalThis.__ccpActivityParts(arg) : null;', id);
        const justRead = await until(async () => { const p = await parts(sup.id); return p && p.listAge !== null && p.listAge < 3000 && p; }, 45000, 250);
        await openTab(to.id);
        if (!await until(toTab, 30000, 500)) throw new Error('the conversation they were moved to did not open in a tab');
        await exec('claude-vscode.editor.open', sup.id);
        await exec('workbench.view.extension.claudeCodePlusSteward');
        const panel = await frameWhere((q) => { const b = document.querySelector('.head b'); return !!b && b.textContent.includes(q); }, 30000, sup.title);
        const greyed = () => panel.evaluate((id) => { const b = document.querySelector(`input[data-id="${id}"]`); return !!b && b.disabled; }, to.id).catch(() => false);
        const listed = !!panel && !!await until(greyed, 20000, 250);
        const then = await parts(to.id);
        check(!!justRead && listed && !!then && !then.agent,
          'the Supervisor panel lists the conversation they were moved to before claude agents does, '
          + 'with its box greyed as a supervisor\'s', { justRead: justRead && justRead.listAge, listed, then });
        /* The first supervisor's list again, as src/steward-view.js syncEvery writes it: one conversation ticked by hand,
           and one that "New conversations" added. */
        st.setManaged(sup.id, [ticked.id], { [ticked.id]: ticked.title }, { dir: dataDir, title: sup.title });
        st.tick(dataDir, sup.id, fresh.id, { names: { [fresh.id]: fresh.title }, title: sup.title, byNew: true });
        const reason = `It works on the parser, which "${to.title}" watches.`;
        const kept = await sv.run(supT, ['--transfer', to.id, '--auto', ticked.id], reason);
        check(kept.startsWith(`Not moved: "${ticked.title}" (${ticked.id}): it did not join your list through New conversations`)
          && (st.read(dataDir)[sup.id] || { manages: [] }).manages.includes(ticked.id),
        'a supervisor does not move a conversation ticked by hand without the user\'s request', { kept });
        const auto = await sv.run(supT, ['--transfer', to.id, '--auto', fresh.id], reason);
        const after = st.read(dataDir), lead = st.state(dataDir).leads[fresh.id] || {};
        const mine = after[sup.id] || { manages: [], byNew: [] }, theirs = after[to.id] || { manages: [], byNew: [] };
        check(auto.includes(`Moved: "${fresh.title}" (${fresh.id}).`) && theirs.manages.includes(fresh.id) && !mine.manages.includes(fresh.id)
          && lead.lead === to.id && lead.intro === 'auto' && lead.reason === reason && !mine.byNew.length && !theirs.byNew.length,
        'without a message from the user, a supervisor moves a conversation its "New conversations" switch added to another supervisor',
        { auto, after, lead });
      } finally {
        st.setManaged(sup.id, [], {}, { dir: dataDir });
        st.setManaged(to.id, [], {}, { dir: dataDir });
        await exec('workbench.action.closePanel').catch(() => {});
        /* The steps after this one count the tabs open here. */
        for (const [t, tab] of [[sup, supTab], [to, toTab]]) {
          if (await tab()) {
            const closed = await closeTabTitled(t.title);
            check(closed && !!await until(async () => !(await tab()), 10000, 300), `the tab of "${t.title}" is closed again`, await claudeTabs());
          }
        }
      }
    });

    /* A supervisor's suggested answer (steward-relay.py --draft): the window that shows the lead puts it in Agent Plus's
       Answer view as the draft of the question on that row, named as the supervisor's, and nothing is sent until the user
       sends it as their own answer. An observer's is refused, and once the user has typed their own answer a later
       suggestion leaves it alone. The managed conversation is open in a tab too: the Answer view takes answers only for
       a conversation that runs. */
    await step('a supervisor suggesting an answer', async () => {
      const { draftBy: sup, draftFor: led, draftSeen: seen } = LIST_THREADS;
      fakeHome.writeThreads(profile.home, profile.folder, [sup, led, seen]);
      const dataDir = path.join(profile.home, '.claude', 'plugins', 'data', DATA_NAME);
      const st = require('../../src/stewards');
      st.setManaged(sup.id, [led.id], { [led.id]: led.title }, { dir: dataDir, title: sup.title });
      st.setManaged(seen.id, [led.id], { [led.id]: led.title }, { dir: dataDir, title: seen.title });
      const QUESTION = 'Release from main or from the release branch?', SUGGESTION = 'From main, after the two fixes are merged.';
      const OWN = 'From the release branch, tagged 2.4.';
      const plan = path.join(dataDir, `${led.id}.json`);
      fs.writeFileSync(plan, JSON.stringify({ nodes: [{ title: 'Build the installer', state: 'done' },
        { title: 'Pick the branch to release from', state: 'waiting', waitingOn: 'user', question: QUESTION }] }));
      const supT = Object.assign({ folder: profile.folder }, sup), seenT = Object.assign({ folder: profile.folder }, seen);
      const ledT = Object.assign({ folder: profile.folder }, led);
      const tabOf = (t) => async () => (await claudeTabs()).find((x) => titled(String(x.label || '').replace(TRAILING_MARKS, ''), t.title));
      /* The Answer view's page once it shows that question and draws, so is on screen. A step before this one that
         showed the Answer view and then closed the panel leaves its page in place, still running but not drawn, at the
         default size of a frame, where Send is never visible to be clicked. */
      const answerShows = (ms) => until(async () => {
        const f = await frameWhere((q) => {
          const m = document.getElementById('main'), quest = document.getElementById('question');
          return !!m && m.style.display === 'flex' && !!quest && quest.textContent === q && !!document.getElementById('text');
        }, 1000, QUESTION);
        return f && await draws(f) ? f : null;
      }, ms, 500);
      const said = (f) => f.evaluate(() => ({ text: document.getElementById('text').value, hint: (document.getElementById('suggested') || {}).textContent || '',
        open: !document.getElementById('text').disabled, send: !document.getElementById('send').disabled }));
      try {
        for (const t of [led, sup]) {
          await openTab(t.id);
          if (!await until(tabOf(t), 30000, 500)) throw new Error(`"${t.title}" did not open in a tab`);
          if (!await conversation(t, 60000)) throw new Error(`"${t.title}" did not load in its tab`);
        }
        const observed = await sv.run(seenT, ['--draft', led.id, '2'], 'From the release branch.');
        check(observed.startsWith('Not done: ') && observed.includes(`is led by "${sup.title}" (${sup.id}); you observe it.`),
          'the --draft of a supervisor that only observes the conversation is refused, with its lead named', observed);
        const drafted = await sv.run(supT, ['--draft', led.id, '2'], SUGGESTION);
        check(drafted.startsWith('Drafted: '), 'the lead\'s --draft is taken by the window that shows it, and the script says the answer is a draft in the Answer view', drafted);
        let f = await answerShows(5000);
        if (!f) {
          note('the Answer view was not on screen after the draft; the step opens it');
          await exec('agentPlus.answer.focus');
          f = await answerShows(20000);
        }
        const shown = f ? await said(f) : null;
        check(!!shown && shown.text === SUGGESTION && shown.hint === `Suggested by supervisor "${sup.title}".` && !sv.holds(ledT, SUGGESTION),
          'Agent Plus\'s Answer view shows that row\'s question with the suggestion in its box and a line naming the supervisor above it, and nothing reaches the conversation',
          shown);
        await shot('supervisor-draft');
        if (!f) return;
        /* Agent Plus counts the conversation as running once its source lists it (SEEN_MS). */
        const ready = await until(async () => { const s = await said(f); return s.open && s.send && s; }, SEEN_MS + 15000, 1000);
        if (!ready) throw new Error(`the Answer view did not take answers for the running conversation: ${JSON.stringify(await said(f))}`);
        await f.locator('#send').click();
        const sent = await until(() => { const m = sv.messages(ledT, SUGGESTION); return m.length && m; }, 30000, 500);
        await until(() => sv.userRows(ledT, SUGGESTION) > 0, 15000, 500);
        check(!!sent && sent.every((m) => m.startsWith('My answer to row 2 (') && m.endsWith(`\n${SUGGESTION}`) && !m.includes(sup.id) && !m.includes('Sent by the supervisor'))
          && sv.userRows(ledT, SUGGESTION) === 1,
        'Send hands the conversation the suggestion once, as the user\'s own answer to that row, with no line naming the supervisor', { sent, rows: sv.userRows(ledT, SUGGESTION) });
        await f.locator('#text').fill(OWN);
        await sleep(500);
        const again = await sv.run(supT, ['--draft', led.id, '2'], 'From main.');
        const now = await said(f);
        check(again.startsWith('Not drafted: ') && now.text === OWN && now.hint === '' && !sv.holds(ledT, 'From main.'),
          'once the user has typed their own answer there, the script answers a later --draft with "Not drafted" and the box keeps what they typed', { again, now });
        await f.locator('#text').fill('');
      } finally {
        st.setManaged(sup.id, [], {}, { dir: dataDir });
        st.setManaged(seen.id, [], {}, { dir: dataDir });
        try { fs.unlinkSync(plan); } catch (_) { /* gone */ }
        /* The steps after this one count the tabs open here. */
        for (const t of [sup, led]) {
          if (!await tabOf(t)()) continue;
          const closed = await closeTabTitled(t.title);
          check(closed && !!await until(async () => !(await tabOf(t)()), 10000, 300), `the tab of "${t.title}" is closed again`, await claudeTabs());
        }
      }
    });

    /* Delete in Agent Plus's session list, carried through: the conversation archived, Delete... in its menu, and Delete in
       the confirmation. Its transcript goes, with the folder of its helpers' transcripts, its work plan and its scratch
       session folder, and so does its row. The background session it started stays, and the confirmation says so. */
    await step('deleting from Agent Plus\'s session list', async () => {
      const t = LIST_THREADS.deleted;
      fakeHome.writeThreads(profile.home, profile.folder, [t]);
      const folder = path.join(path.dirname(transcriptOf(t)), t.id);
      fs.mkdirSync(path.join(folder, 'subagents'), { recursive: true });
      fs.writeFileSync(path.join(folder, 'subagents', 'agent-a1.jsonl'), JSON.stringify({ type: 'user', sessionId: t.id, isSidechain: true,
        timestamp: new Date().toISOString(), message: { role: 'user', content: 'Find the flags no code reads.' } }) + '\n');
      const plan = path.join(profile.home, '.claude', 'plugins', 'data', DATA_NAME, `${t.id}.json`);
      fs.mkdirSync(path.dirname(plan), { recursive: true });
      fs.writeFileSync(plan, JSON.stringify({ format: 1, nodes: [{ title: 'Drop the four flags', state: 'done' }] }));
      const scratch = path.join(profile.home, '.claude', 'scratch', path.basename(path.dirname(transcriptOf(t))), t.id);
      fs.mkdirSync(scratch, { recursive: true });
      fs.writeFileSync(path.join(scratch, 'flags.md'), 'The four flags no code reads.\n');
      fs.writeFileSync(plan.replace(/\.json$/, '.background'), JSON.stringify({ ids: ['a7e3c1d9'] }));
      const job = path.join(profile.home, '.claude', 'jobs', 'a7e3c1d9');
      fs.mkdirSync(job, { recursive: true });
      fs.writeFileSync(path.join(job, 'state.json'), JSON.stringify({ name: 'flag-usage-scan', sessionId: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e7b1', state: 'done' }));
      const left = () => [transcriptOf(t), folder, plan, scratch].filter((p) => fs.existsSync(p));
      await showSl();
      if (!await until(() => slRow(t), 30000, 500)) throw new Error('the conversation written for this step is not listed');
      await slPick(t, 'Archive');
      const archived = await until(async () => (await slRowsOf(t.id)).some((x) => x.section === 'archived'), 15000, 500);
      if (!archived) throw new Error(`Archive did not move it to Archived: ${JSON.stringify(await slRowsOf(t.id))}`);
      const head = sl.locator('.sl-section[data-key="archived"] .sl-head').first();
      if (!await head.evaluate((e) => e.parentElement.classList.contains('sl-open')).catch(() => true)) await head.click();
      const at = sl.locator('.sl-section[data-key="archived"] .sl-row').filter({ has: sl.locator('.sl-title', { hasText: t.title }) }).first();
      const menu = await until(async () => {
        await page.keyboard.press('Escape');
        await at.click({ button: 'right' });
        const m = await slMenu();
        if (m && m.includes('Delete...')) return m;
        await page.keyboard.press('Escape');
        return null;
      }, 20000, 1000);
      if (!menu) throw new Error('the archived conversation\'s menu had no Delete...');
      await slChoose('Delete...');
      const d = await until(dialog, 15000, 300);
      check(!!d && d.text.includes(t.title) && /1 transcript/.test(d.text) && /1 sub-agent conversation/.test(d.text) && /the work plan/.test(d.text)
        && /its scratch folder \(1 file\)/.test(d.text) && d.text.includes('Not deleted: the background session it started, "flag-usage-scan"') && d.buttons.includes('Delete'),
      'Delete... asks first, naming the conversation and its transcript, its helper\'s transcript, its work plan and its scratch folder, and the background '
        + 'session it started, which is not deleted', d);
      if (!d) return;
      await answerDialog('Delete');
      const gone = await until(() => !left().length, 20000, 300);
      const rowGone = await until(async () => !(await slRowsOf(t.id)).length, 20000, 500);
      check(!!gone && !!rowGone && fs.existsSync(path.join(job, 'state.json')),
        'Delete in the confirmation removes its transcript, the folder of its helpers, its work plan and its scratch folder, its row leaves the list, '
          + 'and the background session it started is left alone', { left: left(), rows: await slRowsOf(t.id), job: fs.existsSync(job) });
      await shot('agent-plus-list-deleted');
    });

    /* A temporary conversation (src/temporary.js). With the hourglass of Agent Plus's New bar pressed, New in tab starts
       a conversation whose tab title starts with the hourglass. Once its first message gives it a session id, Agent Plus
       holds it as temporary, and Agent Plus's session list does not show it. Claude Code's own list leaves it out each
       time it is built, but in the window that started it, the list keeps the row it already has until then, so that
       list is not checked here. Claude Code Plus starts one only in a tab, so New in sidebar is greyed out
       while the hourglass is pressed. Closed, Agent Plus's notification offers Delete Now. */
    await step('a temporary conversation', async () => {
      const ap = (body, arg) => call(`const ap = vscode.extensions.getExtension('xnervwang.agent-plus').exports.agentPlus; ${body}`, arg);
      const projects = path.dirname(transcriptOf({ id: 'x' }));
      const transcripts = () => fs.readdirSync(projects).filter((n) => n.endsWith('.jsonl'));
      const before = new Set(transcripts());
      await showSl();
      const toggle = sl.locator('.sl-new-temp'), inTab = sl.locator('.sl-new-half[data-where="tab"]'), inSide = sl.locator('.sl-new-half[data-where="sidebar"]');
      check(await toggle.isEnabled().catch(() => false), 'Agent Plus\'s New bar offers its hourglass for Claude Code');
      await toggle.click();
      const pressed = await until(async () => await toggle.getAttribute('aria-pressed') === 'true', 5000, 200);
      const side = await sl.evaluate(() => { const b = document.querySelector('.sl-new-half[data-where="sidebar"]'); return b && { disabled: b.disabled || b.getAttribute('aria-disabled') === 'true', title: b.getAttribute('aria-label') || b.title }; });
      check(!!pressed && !!side && side.disabled, 'pressed, it greys out New in sidebar, since Claude Code Plus starts a temporary conversation only in a tab', side);
      const tabsBefore = (await claudeTabs()).length;
      await inTab.click();
      const fresh1 = await until(async () => { const x = await claudeTabs(); return x.length === tabsBefore + 1 && x.find((y) => y.active) || null; }, 30000, 500);
      /* The tab shows Claude Code's own title for a moment before the hourglass is put in front of it. */
      const opened = fresh1 && await until(async () => (await claudeTabs()).find((y) => y.active && y.label.startsWith('⏳ ')) || null, 10000, 300);
      check(!!opened, 'New in tab then opens a Claude Code tab whose title starts with the hourglass', await claudeTabs());
      check(await toggle.getAttribute('aria-pressed').catch(() => null) === 'false', 'and the hourglass lets go after one');
      if (!opened) return;
      const fresh = await frameWhere(() => !!document.querySelector('[contenteditable][role="textbox"]') && !document.querySelector('[class*="userMessage_"]:not([data-pinned-line])'), 60000);
      if (!fresh) throw new Error('the new temporary tab\'s page did not load');
      const turns = model.turns();
      await fresh.locator('[contenteditable][role="textbox"]').first().click();
      await page.keyboard.type('Sketch a throwaway outline.');
      await page.keyboard.press('Enter');
      check(!!await until(() => model.turns() > turns, 30000, 300), 'its first message reaches the fake model', model.seen.slice(-3));
      const id = await until(() => { const f = transcripts().find((n) => !before.has(n)); return f ? f.slice(0, -'.jsonl'.length) : null; }, 30000, 500);
      if (!id) throw new Error('the temporary conversation wrote no transcript');
      const held = await until(() => ap('return ap.isTemporary("claude-code", arg) === true;', id), 20000, 500);
      check(!!held, 'once it has a session id, Agent Plus holds it as temporary', { id });
      const tabNow = await until(async () => (await claudeTabs()).find((x) => x.active && x.label.startsWith('⏳ ')) || null, 10000, 500);
      check(!!tabNow, 'and its tab keeps the hourglass', await claudeTabs());
      await sleep(1500);
      check(!(await slRowsOf(id)).length, 'Agent Plus\'s session list does not show it, though it is open here', await slRowsOf(id));
      await shot('temporary-open');
      const scratch = path.join(profile.home, '.claude', 'scratch', path.basename(projects), id);
      fs.mkdirSync(scratch, { recursive: true });
      fs.writeFileSync(path.join(scratch, 'outline.md'), '# Outline\n');
      const beside = path.join(projects, id);
      const others = transcripts().filter((n) => n !== `${id}.jsonl`);
      /* Agent Plus shows the notification in the window that closed the conversation. */
      check(await focusWindow(), 'the window has the focus, which Agent Plus needs before it shows a notice', { focused: await focused() });
      const closed = await call(`const t = vscode.window.tabGroups.all.flatMap((g) => g.tabs).find((x) => x.input && x.input.viewType === ${JSON.stringify(PANEL_VIEW)} && x.label.startsWith('⏳ '));
        if (t) await vscode.window.tabGroups.close(t); return !!t;`);
      if (!closed) throw new Error('the temporary conversation\'s tab could not be closed');
      const toast = await until(async () => (await notificationItems(page, '.notifications-toasts')).find((n) => /^Temporary conversation ".*" was closed\. It will be deleted in \d+ minutes?\.$/.test(n.text)) || null, 30000, 500);
      check(!!toast && toast.buttons.includes('Delete Now') && toast.buttons.includes('Keep'), 'closing it shows Agent Plus\'s notification with Keep and Delete Now', toast);
      if (!toast) return;
      const left = () => [transcriptOf({ id }), beside, scratch].filter((p) => fs.existsSync(p));
      check(left().includes(transcriptOf({ id })) && left().includes(scratch), 'until then its transcript and scratch folder are still there', left());
      /* Claude Code's process for it can outlive the tab for a moment, and a delete then is refused and tried again. */
      await page.locator('.notifications-toasts .notification-list-item').filter({ hasText: 'was closed' }).first()
        .locator('.monaco-button').filter({ hasText: /^\s*Delete Now\s*$/ }).first().click({ timeout: 5000 });
      const gone = await until(async () => {
        if (!left().length) return true;
        await exec('agentPlus.refreshWorkPlan').catch(() => {});
        return false;
      }, 60000, 2000);
      check(!!gone, 'Delete Now has this extension delete its transcript, the folder beside it and its scratch session folder', left());
      check(others.every((n) => fs.existsSync(path.join(projects, n))), 'and no other conversation\'s transcript', others.filter((n) => !fs.existsSync(path.join(projects, n))));
      check(!!await until(() => ap('return ap.isTemporary("claude-code", arg) === false;', id), 10000, 500), 'and Agent Plus stops holding it as temporary', { id });
    });

    /* A conversation another VS Code window shows, in this window's Agent Plus session list. A copy of its transcript
       is kept under this window's folder, as Claude Code leaves one when a conversation is continued from another
       folder, so that this window lists it: dimmed, with the stripe of a conversation open elsewhere and that window
       named in its hover. A click on it brings that window to the front with the conversation's tab, and opens no copy
       here. */
    await step('a conversation another window shows, in Agent Plus\'s session list', async () => {
      const t = LIST_THREADS.otherWindow;
      const folderE = path.join(path.dirname(profile.folder), 'ws-list');
      fs.mkdirSync(folderE, { recursive: true });
      const notesE = path.join(folderE, 'notes-list.txt');
      fs.writeFileSync(notesE, 'A file for the second window.\n');
      fakeHome.writeThreads(profile.home, folderE, [t]);
      const there = path.join(profile.home, '.claude', 'projects', folderName(folderE), `${t.id}.jsonl`), copy = transcriptOf(t);
      fs.writeFileSync(copy, fs.readFileSync(there, 'utf8').split('\n').map((l) => {
        try { const d = JSON.parse(l); if (d && typeof d.cwd === 'string') d.cwd = profile.folder; return JSON.stringify(d); } catch (_) { return l; }
      }).join('\n'));
      /* On Windows VS Code gives a folder with its drive letter in lower case. */
      const sameFolder = (a, b) => (process.platform === 'win32' ? path.resolve(String(a)).toLowerCase() === path.resolve(String(b)).toLowerCase() : a === b);
      const entryOfE = () => {
        const dir = path.join(profile.home, '.claude', 'plugins', 'data', DATA_NAME, 'windows');
        let names = [];
        try { names = fs.readdirSync(dir).filter((n) => /^\d+\.json$/.test(n)); } catch (_) { return null; }
        return names.map((n) => { try { return JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')); } catch (_) { return null; } })
          .find((e) => e && Array.isArray(e.folders) && e.folders.some((f) => sameFolder(f, folderE))) || null;
      };
      const tabIn = async (folder) => (await call(`return vscode.window.tabGroups.all.flatMap((g) => g.tabs.map((x) => ({ label: x.label, column: g.viewColumn,
        active: x.isActive && g.isActive, view: (x.input && x.input.viewType) || '' })));`, undefined, 60000, folder)).find((x) => x.view === PANEL_VIEW && titled(x.label, t.title)) || null;
      const processes = () => liveRecords().filter((d) => d.sessionId === t.id).map((d) => d.pid);
      const before = Date.now();
      await call('await vscode.commands.executeCommand("vscode.openFolder", vscode.Uri.file(arg), { forceNewWindow: true }); return true;', folderE);
      const pageE = await w.pageOf(path.basename(folderE), 90000);
      const hostE = pageE ? await w.hostUp(before, folderE).catch(() => null) : null;
      try {
        if (!pageE || !hostE) throw new Error('the second window did not open with the test helper in it');
        w.pin(profile.folder);
        const inE = (body, arg) => call(body, arg, 60000, folderE);
        await until(() => inE('const mine = vscode.extensions.getExtension("xnervwang.claude-code-plus"); return !!(mine && mine.isActive);'), 60000, 1000);
        await inE('await vscode.commands.executeCommand("workbench.action.closeAuxiliaryBar"); return true;');
        await inE('await vscode.commands.executeCommand("claude-vscode.editor.open", arg); return true;', t.id);
        const entry = await until(async () => { const e = entryOfE(); return (await tabIn(folderE)) && e && e.sessions.includes(t.id) && e; }, 30000, 500);
        check(!!entry, 'the conversation is open in a tab of the second window, whose entry among the windows lists it', { tab: await tabIn(folderE), entry: entryOfE() });
        if (!entry) return;
        /* Under xvfb-run every window VS Code has focused once says it is focused for good, so on Linux the X server
           says which window has the input focus (lib/xfocus.py). Elsewhere it is the window VS Code counts as focused.
           The window in question is asked first, as in the two windows step, since the window left behind can still say
           it has the focus once another has taken it. */
        const both = [[page, profile.folder], [pageE, folderE]];
        const focusedIn = (folder) => call('return vscode.window.state.focused;', undefined, 60000, folder).catch(() => null);
        const frontTitle = async (order = both) => {
          if (process.platform === 'linux') {
            const r = require('child_process').spawnSync('python3', [path.join(__dirname, 'lib', 'xfocus.py')], { encoding: 'utf8', env: process.env });
            return (r.stdout || '').trim();
          }
          for (const [p, folder] of order) if ((await focusedIn(folder)) === true) return p.title();
          return '';
        };
        const inFront = async (p, folder) => {
          const t2 = await frontTitle(p === page ? both : [both[1], both[0]]), name = path.basename(folder);
          return !!t2 && (t2 === await p.title() || t2.includes(` - ${name} - `) || t2.startsWith(`${name} - `));
        };
        const focusNow = async () => ({ here: await focusedIn(profile.folder), there: await focusedIn(folderE) });
        /* The conversation's tab is covered in its window, and this window is brought to the front the way this
           extension brings any window there: VS Code's command line opens the folder that window has open. */
        const t0 = await tabIn(folderE);
        await inE('await vscode.window.showTextDocument(vscode.Uri.file(arg[0]), { preview: false, viewColumn: arg[1] }); return true;', [notesE, t0 ? t0.column : 1]);
        win.frontWindow(exe, profile.user, profile.folder, process.env);
        check(!!await until(async () => (await inFront(page, profile.folder)) && !((await tabIn(folderE)) || {}).active, 15000, 300),
          'this window is in front, and the conversation\'s tab in the other window is behind another', { front: await frontTitle(), focused: await focusNow(), tab: await tabIn(folderE) });
        await showSl();
        const away = await until(async () => { const r = await slRowsOf(t.id); return r.length && r.every((x) => x.stripe === 'elsewhere' && x.dim) && r; }, 30000, 500);
        check(!!away, 'in this window\'s Agent Plus session list its row is dimmed and has the stripe of a conversation open elsewhere', await slRowsOf(t.id));
        if (!away) return;
        /* The pointer goes to another row first and then to this one, as a hover box stays as it was while the pointer
           stays on its row. */
        const other = threads.find((x) => x.id !== t.id);
        const hoverOn = async (x) => {
          await slRowAt(x).hover().catch(() => {});
          return until(async () => { const h = await slHoverText(); return h.includes(`Session ID: ${x.id}`) && h; }, 5000, 200);
        };
        const hoverNow = async () => {
          await page.mouse.move(5, 880);
          if (other) await hoverOn(other);
          return hoverOn(t);
        };
        /* Claude Code's record of the other window's process can reach the list before that window's entry lists the
           conversation; the list then names the place "another VS Code window" until it next reads the entries, which it
           does at least every 30 seconds. */
        const firstHover = await hoverNow();
        const named = (h) => !!h && h.includes(`Open in the VS Code window "${entry.name}"`);
        if (!named(firstHover)) note(`the hover named the other window only after the list read the windows' entries again; at first it read ${JSON.stringify(firstHover)}`);
        const said = named(firstHover) ? firstHover : await until(async () => { const h = await hoverNow(); return named(h) && h; }, 45000, 2000);
        check(!!said, 'its hover says which VS Code window has it open', { hover: said || await slHoverText(), name: entry.name });
        await shot('agent-plus-list-other-window');
        await page.mouse.move(5, 880);
        await exec('notifications.clearAll');
        await slRowAt(t).click();
        const jumped = await until(async () => { const x = await tabIn(folderE); return x && x.active && await inFront(pageE, folderE); }, 20000, 300);
        const seen = { tabThere: await tabIn(folderE), front: await frontTitle([both[1], both[0]]), focused: await focusNow(), tabHere: await tabIn(profile.folder), processes: processes(),
          windows: w.browser.contexts().flatMap((c) => c.pages()).filter((x) => /workbench\.html/.test(x.url())).length };
        check(!!jumped && !seen.tabHere && seen.processes.length <= 1 && seen.windows === 2,
          'a click on its row brings the other window to the front with the conversation\'s tab active, and this window opens no copy of it', seen);
        await pageE.screenshot({ path: path.join(shotsDir, `${String(++shotNo).padStart(2, '0')}-agent-plus-list-other-window-front.png`) }).catch(() => {});
      } finally {
        if (hostE) await call('setTimeout(() => vscode.commands.executeCommand("workbench.action.closeWindow"), 200); return true;', undefined, 60000, folderE).catch(() => {});
        else if (pageE) await pageE.keyboard.press(process.platform === 'darwin' ? 'Meta+Shift+W' : 'Control+Shift+W').catch(() => {});
        if (pageE) await until(async () => !(await w.pageOf(path.basename(folderE), 1000)), 20000, 500);
        w.pin(undefined);
        fs.rmSync(copy, { force: true });
        win.frontWindow(exe, profile.user, profile.folder, process.env);
      }
    });

    /* Ctrl+Shift+T after tabs are closed. Three bindings want the key: Claude Code's reopens its own tab closed last,
       Agent Plus's session list reopens the conversation closed last, and VS Code reopens the editor closed last. While
       the list archives and deletes on its own in this window, this extension turns Claude Code's off; that is read
       here from this extension itself (__ccpListReopens), and the hand-over is checked by test/check.js and
       test/with-core.js. The window cannot tell which of Claude Code's binding and Agent Plus's took the key: with the
       conversation closed last, either brings it back in a tab. With another editor closed after it, neither takes the
       key, which then reopens that editor. */
    await step('reopening a closed conversation with Ctrl+Shift+T', async () => {
      const t = LIST_THREADS.reopened;
      fakeHome.writeThreads(profile.home, profile.folder, [t]);
      const after = path.join(profile.folder, 'closed-after.txt');
      fs.writeFileSync(after, 'An editor closed after the conversation.\n');
      const tabsOf = async () => (await claudeTabs()).filter((x) => titled(x.label, t.title));
      /* On Windows VS Code gives the path with its drive letter in lower case. */
      const isAfter = `const isAfter = (x) => !!x.input && !!x.input.uri && (process.platform === 'win32'
        ? x.input.uri.fsPath.toLowerCase() === arg.toLowerCase() : x.input.uri.fsPath === arg);`;
      const afterTabs = () => call(`${isAfter} return vscode.window.tabGroups.all.flatMap((g) => g.tabs)
        .filter(isAfter).map((x) => ({ label: x.label, active: x.isActive }));`, after);
      const closeAfter = () => call(`${isAfter} const t = vscode.window.tabGroups.all.flatMap((g) => g.tabs).find(isAfter);
        if (t) await vscode.window.tabGroups.close(t); return !!t;`, after);
      const inClosed = async () => (await slRowsOf(t.id)).some((x) => x.section === 'closed');
      /* What tells the list where the conversation is, for a check that fails: the milliseconds after the last close at
         which the patched host reported it closed, whether a panel of this window still holds it, and the tabs. */
      await call(`const was = globalThis.__ccpClosedHook; globalThis.__ccpTestClosed = [];
        if (typeof was === 'function' && !was.__ccpTestWraps) { const w = (id) => { globalThis.__ccpTestClosed.push({ id, at: Date.now() }); return was(id); };
          w.__ccpTestWraps = was; globalThis.__ccpClosedHook = w; } return true;`);
      const placeFacts = () => call(`const t0 = globalThis.__ccpTestCloseAt || 0, q = (f) => (typeof f === 'function' ? f(arg) : null);
        return { reportedClosed: (globalThis.__ccpTestClosed || []).filter((x) => x.id === arg).map((x) => x.at - t0),
          panelHolds: q(globalThis.__ccpAnswer), shownVisibly: q(globalThis.__ccpShownVisibly),
          shown: typeof globalThis.__ccpSessionsShown === 'function' ? globalThis.__ccpSessionsShown().includes(arg) : null,
          tabs: vscode.window.tabGroups.all.flatMap((g) => g.tabs.map((x) => ({ column: g.viewColumn, label: x.label, active: x.isActive,
            view: x.input && x.input.viewType ? x.input.viewType : '' }))) };`, t.id).catch((e) => String(e).slice(0, 120));
      const closeConversation = async () => {
        await call('globalThis.__ccpTestCloseAt = Date.now(); return true;');
        if (!await closeTabTitled(t.title)) throw new Error('the conversation\'s tab was not there to close');
        if (!await until(async () => !(await tabsOf()).length, 10000, 300)) throw new Error('the conversation\'s tab stayed open');
      };
      /* The key goes to the workbench, with an editor in front as after closing a tab. The step before closes a second
         window, so `press` waits until VS Code counts this window as focused again. */
      const pressed = [];
      const press = async () => {
        const before = await focused();
        const front = await focusWindow();
        await openNotes();
        await page.evaluate(() => {
          if (!window.__ccpTestKeyLog) {
            window.__ccpTestKeyLog = [];
            window.__ccpTestKeyHandler = (e) => window.__ccpTestKeyLog.push({ key: e.key, meta: e.metaKey, ctrl: e.ctrlKey, shift: e.shiftKey,
              focus: document.hasFocus(), in: String((document.activeElement && (document.activeElement.className || document.activeElement.tagName)) || '').slice(0, 40) });
            window.addEventListener('keydown', window.__ccpTestKeyHandler, true);
          }
          window.__ccpTestKeyLog.length = 0;
        }).catch(() => {});
        await page.keyboard.press(process.platform === 'darwin' ? 'Meta+Shift+T' : 'Control+Shift+T');
        pressed.push({ focusedBefore: before, focused: front,
          keys: await page.evaluate(() => (window.__ccpTestKeyLog || []).slice()).catch((e) => String(e).slice(0, 80)) });
      };
      await openTab(t.id);
      try {
        if (!await until(async () => (await tabsOf()).length === 1, 30000, 500)) throw new Error('the conversation did not open in a tab');
        if (!await conversation(t, 60000)) throw new Error('the conversation did not load in its tab');
        const leftToList = await until(() => call('return typeof globalThis.__ccpListReopens === "function" ? globalThis.__ccpListReopens() : null;'), 15000, 500);
        check(leftToList === true, 'while Agent Plus\'s session list archives and deletes on its own in this window, this extension turns Claude Code\'s Ctrl+Shift+T off', leftToList);
        await closeConversation();
        await showSl();
        check(!!await until(inClosed, 20000, 500), 'with its tab closed it is in Recently closed', { rows: await slRowsOf(t.id), tabs: await tabsOf(), place: await placeFacts() });
        await press();
        const back = await until(async () => { const x = await tabsOf(); return x.length === 1 && x[0].active && x; }, 30000, 500);
        const out = back && await until(async () => { const r = await slRowsOf(t.id); return r.length && !r.some((x) => x.section === 'closed') && r; }, 15000, 500);
        check(!!back && !!out && (await tabsOf()).length === 1, 'Ctrl+Shift+T reopens the conversation closed last in one tab, in front, and takes it out of Recently closed',
          { tabs: await tabsOf(), rows: await slRowsOf(t.id), place: await placeFacts(), pressed });
        await shot('agent-plus-list-reopened');

        await closeConversation();
        if (!await until(inClosed, 20000, 500)) throw new Error(`closed again, it is not in Recently closed: ${JSON.stringify(await slRowsOf(t.id))}`);
        await call('await vscode.window.showTextDocument(vscode.Uri.file(arg), { preview: false }); return true;', after);
        if (!await until(async () => (await afterTabs()).length === 1, 10000, 300)) throw new Error('the other editor did not open');
        if (!await closeAfter() || !await until(async () => !(await afterTabs()).length, 10000, 300)) throw new Error('the other editor did not close');
        await press();
        const reopened = await until(async () => { const x = await afterTabs(); return x.length === 1 && x[0].active && x; }, 15000, 300);
        check(!!reopened && !(await tabsOf()).length && await inClosed(),
          'when another editor was closed after the conversation, Ctrl+Shift+T reopens that editor and the conversation stays in Recently closed',
          { editor: await afterTabs(), tabs: await tabsOf(), rows: await slRowsOf(t.id), pressed });
      } finally {
        /* The steps after this one count the conversations and tabs open here. */
        if ((await tabsOf()).length) {
          const closed = await closeTabTitled(t.title);
          check(closed && !!await until(async () => !(await tabsOf()).length, 10000, 300), 'the tab this step opened is closed again', await tabsOf());
        }
        if ((await afterTabs()).length) await closeAfter();
        await call(`const w = globalThis.__ccpClosedHook; if (w && w.__ccpTestWraps) globalThis.__ccpClosedHook = w.__ccpTestWraps;
          delete globalThis.__ccpTestClosed; delete globalThis.__ccpTestCloseAt; return true;`).catch(() => {});
        await page.evaluate(() => {
          if (window.__ccpTestKeyHandler) window.removeEventListener('keydown', window.__ccpTestKeyHandler, true);
          delete window.__ccpTestKeyHandler; delete window.__ccpTestKeyLog;
        }).catch(() => {});
      }
    });

    /* After a reload, a conversation's process in the old window can carry on with a turn and write a branch of the
       transcript that the reopened tab's process does not have. Once that process has gone, this extension closes the
       tab and opens it again (src/catch-up.js), and Claude Code resumes on the branch of the transcript's last row. Here
       the test writes that branch into the transcript itself, with another editor in front of the tab, so that the tab
       is reopened without asking. */
    await step('a tab opened again to show what another process of its conversation wrote', async () => {
      const t = LIST_THREADS.caughtUp, branch = { ask: 'Check the nightly upload job.', answer: 'The upload job now reads the new keys.' };
      fakeHome.writeThreads(profile.home, profile.folder, [t]);
      const file = path.join(profile.home, '.claude', 'projects', fakeHome.folderName(profile.folder), `${t.id}.jsonl`);
      const tabsOf = async () => (await claudeTabs()).filter((x) => titled(x.label, t.title));
      await openTab(t.id);
      try {
        if (!await until(async () => (await tabsOf()).length === 1, 30000, 500)) throw new Error('the conversation did not open in a tab');
        if (!await conversation(t, 60000)) throw new Error('the conversation did not load in its tab');
        fakeHome.appendBranch(file, { sessionId: t.id, cwd: profile.folder, ...branch,
          uuids: ['7d1f3c2a-4b5e-4f60-8a71-92b3c4d5f001', '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5f002'] });
        await openNotes();
        const what = await call('return typeof globalThis.__ccpCatchUp === "function" ? globalThis.__ccpCatchUp(arg) : null;', t.id);
        const shows = await frameWhere((q) => new URLSearchParams(location.search).get('session') === q.id && document.body.innerText.includes(q.answer),
          60000, { id: t.id, answer: branch.answer });
        const text = shows ? await shows.evaluate(() => document.body.innerText).catch(() => '') : '';
        check(what === 'reopen' && !!shows && !text.includes(t.turns[1][1]) && (await tabsOf()).length === 1,
          'a conversation\'s tab behind another editor is opened again, and then shows the branch another process of the conversation wrote '
          + 'instead of the turn this tab had after the point where the two split', { what, tabs: await tabsOf(), end: text.slice(-300) });
      } finally {
        if ((await tabsOf()).length) await closeTabTitled(t.title);
      }
    });

    await step('the steward panel', async () => { try {
      const front = threads[0];
      /* The Supervisor panel lists only conversations open in a window, so the others are opened in tabs first. */
      for (const t of threads.slice(1)) { await exec('claude-vscode.editor.open', t.id); await sleep(800); }
      await exec('claude-vscode.editor.open', front.id);
      await sleep(1500);
      await exec('workbench.view.extension.claudeCodePlusSteward');
      const frame = await frameWhere(() => /Managed by/.test(document.body ? document.body.innerText : ''), 30000);
      const text = frame ? await frame.evaluate(() => document.body.innerText.slice(0, 300)) : '';
      check(!!frame, 'the Supervisor panel opens at the bottom of the window for the conversation in front', text);
      /* What the user reads of the Supervisor panel: the tabs of the bottom panel, the view's title, the panel's text with
         every hover text and label in it, and this extension's notifications on screen. None of it names the role
         "steward"; a file name such as steward-relay.py or steward-peek.py is not the role. */
      const ROLE_WORD = /(?<![\w\-./:])steward(?![\w\-./])/i;
      const panelWords = async () => {
        const chrome = await page.evaluate(() => {
          const part = document.querySelector('.part.panel');
          if (!part) return null;
          const said = (e) => [e.innerText || '', e.getAttribute('aria-label') || '', e.getAttribute('title') || ''];
          const tabs = [...part.querySelectorAll('.composite-bar .action-item')];
          const active = tabs.find((e) => e.classList.contains('checked'));
          return {
            active: active ? [active, ...active.querySelectorAll('[aria-label], [title]')].flatMap(said).filter(Boolean) : [],
            tabs: tabs.flatMap((e) => [e, ...e.querySelectorAll('[aria-label], [title]')]).flatMap(said).filter(Boolean),
            heads: [...part.querySelectorAll('.pane-header, .title-label')].flatMap(said).filter(Boolean),
          };
        });
        const inside = frame ? await frame.evaluate(() => [document.body.innerText,
          ...[...document.querySelectorAll('[title], [data-why], [aria-label]')].flatMap((e) => ['title', 'data-why', 'aria-label'].map((a) => e.getAttribute(a) || ''))]
          .filter(Boolean)) : [];
        /* Agent Plus shows its own notices of conversations that need the user; every other notification on screen is
           this extension's. */
        return { chrome, inside, toasts: (await notificationItems(page, '.notifications-toasts')).filter((n) => !NEED(n)).map((n) => n.text) };
      };
      const roleNamed = (w) => [...(w.chrome ? w.chrome.tabs.concat(w.chrome.heads) : []), ...w.inside, ...w.toasts].filter((t) => ROLE_WORD.test(t));
      if (frame) {
        const w = await until(async () => { const x = await panelWords(); return x.chrome && x.chrome.active.some((t) => /\bSupervisor\b/i.test(t)) && x; }, 10000, 500)
          || await panelWords();
        check(!!w.chrome && w.chrome.active.some((t) => /\bSupervisor\b/i.test(t)) && w.inside.some((t) => /\bSupervisors\b/.test(t)) && !roleNamed(w).length,
          'the bottom panel\'s tab reads Supervisor, and the word steward appears nowhere in the panel\'s tabs, view title, text or hover texts, nor in a notification of this extension on screen',
          { active: w.chrome && w.chrome.active, heads: w.chrome && w.chrome.heads, steward: roleNamed(w) });
      }
      /* Running conversations come from `claude agents --json`, which is polled at most every 30 s. */
      const listed = () => frame.evaluate(() => [...document.querySelectorAll('input[data-id]')].map((b) => [b.dataset.id, b.checked]));
      let boxes = frame ? (await until(async () => { const b = await listed(); return b.length ? b : null; }, 40000, 1000)) || [] : [];
      const groups = frame ? await frame.evaluate(() => document.querySelectorAll('input[data-group]').length) : 0;
      const dataDir = path.join(profile.home, '.claude', 'plugins', 'data', DATA_NAME);
      const readAll = (dir) => { try { return fs.readdirSync(dir).filter((n) => n.endsWith('.json')).map((n) => JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8'))); } catch (_) { return []; } };
      check(boxes.length >= 1 && boxes.every(([id, on]) => id !== front.id && !on) && groups >= 1,
        'it lists the other conversations open in a window, in groups by window, none ticked, and not the one in front',
        { boxes, groups, windows: readAll(path.join(dataDir, 'windows')).map((w) => w.sessions),
          running: readAll(path.join(profile.home, '.claude', 'sessions')).map((r) => [r.sessionId, r.kind, r.status]) });
      await shot('steward-panel');
      /* The last title stored in a conversation's transcript, or ''. */
      const storedTitle = (id) => {
        let text = '';
        try { text = fs.readFileSync(transcriptOf({ id }), 'utf8'); } catch (_) { return ''; }
        const line = text.split('\n').filter((l) => l.includes('"type":"custom-title"')).pop();
        try { return line ? String(JSON.parse(line).customTitle || '') : ''; } catch (_) { return ''; }
      };
      if (frame && boxes.length) {
        /* The name an older build stored for a supervisor: the title with its bell after it, as the last custom title in the
           transcript and as the name of its process's session record. */
        const belledName = `${front.title} ${BELL}`;
        fs.appendFileSync(transcriptOf(front), JSON.stringify({ type: 'custom-title', customTitle: belledName, sessionId: front.id }) + '\n');
        for (const r of liveRecords().filter((x) => x.sessionId === front.id)) {
          const recFile = path.join(profile.home, '.claude', 'sessions', `${r.pid}.json`);
          try { fs.writeFileSync(recFile, JSON.stringify(Object.assign({}, r, { name: belledName }))); } catch (_) { /* the process rewrote it */ }
        }
        /* A test conversation that has an editor tab. An earlier step can leave one in the sidebar, and closing it and
           the tab checks below need it in a tab. */
        let tabbed = await claudeTabs();
        const inTab = (id) => { const t = threads.find((x) => x.id === id); return !!t && tabbed.some((x) => titled(x.label.replace(ENVELOPE, ''), t.title)); };
        /* The panel lists a conversation once its process shows up, which can be after the first one, so it is given a
           while to list one that has a tab. With none, the test opens one in a tab behind the supervisor's, the way a
           supervisor's --resume opens it; a plain open could put it in a sidebar an earlier step left with a new
           conversation. The sidebar's page can still hold the conversation an earlier step opened there, and Claude Code
           then shows it in the sidebar, so one that does not come up in a tab is passed over for the next. */
        const withTab = async () => { tabbed = await claudeTabs(); const b = await listed(); if (b.length) boxes = b; return boxes.some(([id]) => inTab(id)); };
        if (!await until(withTab, 40000, 1000)) {
          for (const [id] of boxes) {
            const t = threads.find((x) => x.id === id);
            if (!t) continue;
            await openTab(t.id);
            if (await until(async () => { tabbed = await claudeTabs(); return inTab(t.id); }, 15000, 500)) break;
            note(`"${t.title}" stayed out of a tab when asked for one, so the supervisor manages another conversation`);
          }
          await exec('claude-vscode.editor.open', front.id);
          await until(async () => (await claudeTabs()).find((x) => x.active && titled(x.label.replace(TRAILING_MARKS, ''), front.title)), 20000, 300);
        }
        const chosen = (boxes.find(([id]) => inTab(id)) || boxes[0])[0];
        check(inTab(chosen), 'the conversation the supervisor will manage has an editor tab here', { chosen, tabs: tabbed.map((x) => x.label) });
        await frame.locator(`input[data-id="${chosen}"]`).first().click();
        const file = path.join(profile.home, '.claude', 'plugins', 'data', DATA_NAME, 'stewards.json');
        const table = await until(() => {
          try { const t = JSON.parse(fs.readFileSync(file, 'utf8')); return t.stewards && t.stewards[front.id] ? t : null; } catch (_) { return null; }
        }, 10000, 300);
        check(!!table && table.stewards[front.id].manages.includes(chosen), 'ticking one makes the conversation in front its supervisor', table);
        const ledChosen = sv.leadOf(chosen);
        check(!!table && table.version === 5 && !!ledChosen && ledChosen.lead === front.id && ledChosen.why === 'first',
          'and, being its only supervisor, also its lead, in a version 5 table', { version: table && table.version, lead: ledChosen });
        const narrow = await until(() => frame.evaluate((id) => {
          const li = [...document.querySelectorAll('li.row.managed')].find((r) => r.querySelector(`input[data-id="${id}"]`));
          const name = li && li.querySelector('.name'), doing = li && li.querySelector('.doing');
          if (!name || !doing) return null;
          const root = document.getElementById('root');
          const probe = document.createElement('span');
          probe.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font:${getComputedStyle(name).font}`;
          probe.textContent = name.textContent;
          document.body.appendChild(probe);
          const whole = probe.getBoundingClientRect().width;
          probe.remove();
          const gap = parseFloat(getComputedStyle(li).columnGap) || 0;
          const kids = [...li.children];
          const others = kids.filter((e) => e !== name && e !== doing).reduce((a, e) => a + e.getBoundingClientRect().width, 0);
          const lead = li.getBoundingClientRect().left - root.getBoundingClientRect().left;
          root.style.width = `${Math.ceil(lead + whole + others + gap * (kids.length - 1) + 10)}px`;
          const r = name.getBoundingClientRect(), line = parseFloat(getComputedStyle(name).lineHeight) || 1.4 * parseFloat(getComputedStyle(name).fontSize);
          const out = { title: name.textContent, whole: Math.round(whole), shown: Math.round(r.width), lines: Math.round(r.height / line),
            doing: doing.textContent, doingShown: doing.clientWidth, doingWhole: doing.scrollWidth };
          root.style.width = '';
          return out;
        }, chosen).catch(() => null), 10000, 500);
        check(!!narrow && narrow.shown >= narrow.whole - 1 && narrow.lines === 1 && narrow.doingWhole > narrow.doingShown,
          'in a narrow panel a row\'s title is shown whole and only the text after it is cut', narrow);
        /* A new body that reaches the panel between a box's press and its release replaces the box under the pointer;
           the panel holds it until the click is over, and the box still gets ticked. */
        const second = boxes.map(([id]) => id).find((id) => id !== chosen);
        if (second) {
          const managesIt = (on) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')).stewards[front.id].manages.includes(second) === on; } catch (_) { return false; } };
          const box2 = frame.locator(`input[data-id="${second}"]`).first();
          await box2.scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {});
          const at = await until(() => box2.boundingBox().catch(() => null), 10000, 300);
          if (at) {
            await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
            await page.mouse.down();
            await frame.evaluate(() => window.postMessage({ type: 'body', html: document.getElementById('root').innerHTML }, '*'));
            await sleep(300);
            await page.mouse.up();
          }
          const kept = !!at && await until(() => managesIt(true), 10000, 300);
          check(!!kept, 'a box pressed and released while a redraw of the panel arrives ends up ticked', { box: at, table: (() => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { return null; } })() });
          if (kept) {
            await frame.locator(`input[data-id="${second}"]`).first().click();
            await until(() => managesIt(false), 10000, 300);
          }
        }
        const belled = (label) => typeof label === 'string' && label.endsWith(' \u{1F451}') && (label.match(/\u{1F451}/gu) || []).length === 1
          && titled(label.slice(0, -' \u{1F451}'.length), front.title);
        const marked = await until(async () => (await claudeTabs()).find((x) => belled(x.label)), 10000, 300);
        check(!!marked, 'and its tab keeps its title with one crown after it', await claudeTabs());
        /* In Agent Plus's session list its row has one crown, after the title and not in it; the other conversations'
           rows have none. */
        await showSl();
        const crownRow = await until(async () => { const r = await slRow(front); return r && r.crown && !MARK_RE.test(r.title) && r; }, 15000, 500);
        const others = await Promise.all(threads.filter((t) => t.id !== front.id).map((t) => slRow(t)));
        check(!!crownRow && others.every((r) => !r || !r.crown),
          'and its row in Agent Plus\'s session list has the crown, after the title and not in it; no other row has one', { steward: crownRow || await slRow(front), others });
        /* The Supervisor panel's header shows the supervisor's name with its crown and without the bell stored in that
           name. */
        const header = () => frame.evaluate(() => { const b = document.querySelector('.head b'); return b ? b.textContent : null; });
        const headed = await until(async () => (await header()) === `${front.title} ${CROWN}`, 15000, 500);
        check(!!headed, 'the Supervisor panel\'s header names the supervisor with one crown after the name and without the bell an older build stored in it',
          { header: await header(), stored: storedTitle(front.id) });
        await shot('steward-ticked');

        /* Renamed through both of Claude Code's rename boxes, on the tab and on the session list row, with marks typed
           in every place: no mark gets into either box or into the stored title, and the tab and each row still show
           exactly one crown, after the title. */
        const crowned = (label, title) => typeof label === 'string' && label.endsWith(` ${CROWN}`) && (label.match(/\u{1F451}/gu) || []).length === 1
          && !/\u2709|\u{1F4E9}|\u{1F6CE}/u.test(label) && titled(label.slice(0, -(CROWN.length + 1)), title);
        const viaTab = async (typed) => {
          await exec('claude-vscode.editor.open', front.id);
          await sleep(500);
          const asked = exec('claude-vscode.renameSessionTab').catch((e) => String(e));
          const input = page.locator('.quick-input-widget input').first();
          if (!await until(() => input.isVisible().catch(() => false), 10000, 300)) throw new Error('Rename Session Tab did not open its box');
          const held = await input.inputValue();
          if (typed !== null) await input.fill(typed);
          await page.keyboard.press('Enter');
          await asked;
          return held;
        };
        const viaRow = async (id, typed) => {
          await openList();
          const r = row({ id });
          await page.mouse.move(5, 880);
          await r.hover();
          await r.locator('[title="Rename session"]').first().click({ timeout: 5000 });
          const box = r.locator('[contenteditable]').first();
          await box.waitFor({ state: 'visible', timeout: 5000 });
          const held = await box.textContent();
          await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
          await page.keyboard.insertText(typed);
          await page.keyboard.press('Enter');
          return held;
        };
        const NAME = 'Retry delay of the inventory sync';
        const renames = [
          ['Rename Session Tab', viaTab, null, 'nothing, saving what it was filled with, the stored name less its bell'],
          ['Rename Session Tab', viaTab, NAME, 'no mark'],
          ['Rename Session Tab', viaTab, `${CROWN} ${CROWN} Retry delay ${CROWN} of the inventory sync ${CROWN} ${BELL}`, 'crowns first, in the middle and last, and the old bell'],
          ['the session list row\'s Rename', (x) => viaRow(front.id, x), `Retry delay ${ENVELOPE.trim()} of the inventory sync ${ENVELOPE.trim()}${CROWN}`, 'envelopes and a crown'],
          ['the session list row\'s Rename', (x) => viaRow(front.id, x), `${BELL}${CROWN}Retry delay of the inventory sync`, 'a bell and a crown with no space before the title'],
          ['Rename Session Tab', viaTab, front.title, 'no mark, giving the conversation its own title back'],
        ];
        /* The conversation's rows in Agent Plus's session list, found by the session id in the row's key since the title
           changes; each shows the title as stored and one crown outside it. */
        const rowsOf = async (id) => {
          await slRows().catch(() => null);
          return sl.evaluate((id) => [...document.querySelectorAll('.sl-row')].filter((r) => (r.dataset.key || '').includes(`"${id}"`))
            .map((r) => ({ section: (r.closest('.sl-section') || { dataset: {} }).dataset.key, title: r.querySelector('.sl-title').textContent,
              crowns: r.querySelectorAll('.sl-crown').length })), id).catch(() => []);
        };
        const crownedRows = (rs, title) => rs.length >= 1 && rs.every((r) => r.crowns === 1 && r.title === title && !MARK_RE.test(r.title));
        for (const [how, rename, typed, what] of renames) {
          const want = typed === front.title || typed === null ? front.title : NAME;
          let held = null, err = '';
          try { held = await rename(typed); } catch (e) { err = String((e && e.message) || e).split('\n')[0]; }
          const done = !err && await until(async () => {
            const tab = (await claudeTabs()).find((x) => crowned(x.label, want)), rs = await rowsOf(front.id);
            return storedTitle(front.id) === want && tab && crownedRows(rs, want) && { tab: tab.label, rows: rs };
          }, 20000, 500);
          check(!err && typeof held === 'string' && !MARK_RE.test(held) && !!done,
            `renamed through ${how} with ${what} typed: the box held no mark, the title is stored without one, and the tab and each row show a single crown after the title`,
            { err, held, typed, stored: storedTitle(front.id), tabs: (await claudeTabs()).map((x) => x.label), rows: await rowsOf(front.id) });
        }
        await page.mouse.move(5, 880);
        await shot('steward-renamed');
        /* A message the supervisor passes on with its script: the window types it into the managed conversation, which
           sends it as the user's message. The supervisor's tool call that runs the script is in its transcript first. */
        const target = threads.find((t) => t.id === chosen);
        if (target) {
          const words = 'Please run the tests once more, then stop.';
          const hooks = path.join(__dirname, '..', '..', 'claude-plugin', 'agent-work-plan', 'hooks', 'steward-relay.py');
          const answered = fakeHome.appendToolCall(transcriptOf(front), { sessionId: front.id, cwd: profile.folder, uuid: `${front.id.slice(0, 24)}000000000777`,
            toolId: 'toolu_relay_test', command: `python3 ${hooks} ${target.id} <<'EOF'\n${words}\nEOF`, description: 'Pass the message on' });
          const said = await new Promise((resolve) => {
            const kid = require('./lib/supervisors').spawnWithInput(process.platform === 'win32' ? 'python' : 'python3', [hooks, target.id, dataDir],
              { env: Object.assign({}, process.env, { CLAUDE_CODE_SESSION_ID: front.id }) }, words);
            let out = '';
            kid.stdout.on('data', (d) => { out += d; });
            kid.stderr.on('data', (d) => { out += d; });
            kid.on('error', (e) => resolve('could not run the script: ' + e.message));
            kid.on('exit', () => resolve(out.trim()));
          });
          answered(said);
          const arrived = /^Sent: /.test(said) ? await until(() => {
            try { return fs.readFileSync(transcriptOf(target), 'utf8').includes(JSON.stringify(words).slice(1, -1)); } catch (_) { return false; }
          }, 30000, 500) : false;
          check(/^Sent: /.test(said) && !!arrived, 'the supervisor passes a message on: it is typed into the managed conversation and sent as its user\'s message',
            { said, arrived: !!arrived });
          await shot('steward-relay');
          /* The supervisor's other requests: a rename through the panel showing the conversation, a new conversation in
             this window's folder with its first message sent, and closing that new one's tab. Each is run the way the
             supervisor runs it, so its tool call is in the supervisor's transcript first. */
          let calls = 0;
          /* `asker` runs the script: its tool call goes in its own transcript first. */
          const actAs = (asker, args, input) => {
            const line = `python3 ${hooks} ${args.join(' ')}` + (input ? ` <<'EOF'\n${input}\nEOF` : '');
            const answered = fakeHome.appendToolCall(transcriptOf({ id: asker }), { sessionId: asker, cwd: profile.folder,
              uuid: `${asker.slice(0, 24)}${String(780000 + calls++).padStart(12, '0')}`, toolId: `toolu_act_${calls}`, command: line, description: 'Act for the user' });
            return new Promise((resolve) => {
              const kid = require('./lib/supervisors').spawnWithInput(process.platform === 'win32' ? 'python' : 'python3', [hooks, ...args, dataDir],
                { env: Object.assign({}, process.env, { CLAUDE_CODE_SESSION_ID: asker }) }, input);
              let out = '';
              kid.stdout.on('data', (d) => { out += d; });
              kid.stderr.on('data', (d) => { out += d; });
              kid.on('error', (e) => resolve('could not run the script: ' + e.message));
              kid.on('exit', () => resolve(out.trim()));
            }).then((said) => { answered(said); return said; });
          };
          const act = (args, input) => actAs(front.id, args, input);
          const title = 'Renamed by its supervisor';
          const renamed = await act(['--rename', target.id], title);
          const titled2 = /^Renamed\./.test(renamed) ? await until(() => {
            try { return fs.readFileSync(transcriptOf(target), 'utf8').includes(`"customTitle":"${title}"`); } catch (_) { return false; }
          }, 20000, 500) : false;
          check(/^Renamed\./.test(renamed) && !!titled2, 'the supervisor renames a conversation it manages, and Claude Code records the title', { renamed });
          /* Who gave the title is recorded beside the conversation's plan (src/title-record.js), and a supervisor renames
             a conversation at most once a day. */
          const titleFile = path.join(dataDir, target.id + '.title.json');
          const readRecord = () => { try { return JSON.parse(fs.readFileSync(titleFile, 'utf8')); } catch (_) { return null; } };
          const record = readRecord();
          const again = /^Renamed\./.test(renamed) ? await act(['--rename', target.id], 'Renamed twice in a day') : '';
          check(!!record && record.by === 'supervisor' && record.steward === front.id && record.title === title
            && /^Not done: .*it can be renamed again after /.test(again),
          'the title is recorded as the supervisor\'s, and its second rename the same day is refused', { record, again });
          /* A rename sent straight to the window is checked against that record too, as one from a script that skips
             the check would be. */
          if (/^Renamed\./.test(renamed)) {
            const twice = 'Renamed twice in a day';
            const direct = await sv.request({ id: front.id, folder: profile.folder }, { action: 'rename', to: target.id, text: twice, term: (sv.leadOf(target.id) || {}).term },
              { args: ['--rename', target.id], input: twice });
            check(!!direct && direct.outcome === 'refused' && /it can be renamed again after /.test(direct.reason || '')
              && fs.readFileSync(transcriptOf(target), 'utf8').indexOf(`"customTitle":"${twice}"`) < 0,
            'a second rename the same day sent straight to the window, without the script, is refused there as well', direct);
          }
          const suggested = /^Renamed\./.test(renamed) ? await act(['--suggest-title', target.id], 'Supervisor test title\nIt names the work better') : '';
          check(/is kept as a suggestion for /.test(suggested) && fs.readFileSync(transcriptOf(target), 'utf8').indexOf('"customTitle":"Supervisor test title"') < 0,
            'a title the supervisor may not give yet is only recorded as a suggestion to put to the user', { suggested });
          // Later steps find this conversation's tab by its own title, given back through its panel as the user would.
          if (/^Renamed\./.test(renamed)) {
            await call('const r = globalThis.__ccpRename(arg.id, arg.title); if (r) await r; return !!r;', { id: target.id, title: target.title });
          }

          /* The managed conversation, in a tab behind the supervisor's, as the Supervisor panel's row shows it: a filled green
             dot while a turn runs, an envelope once its reply has landed unread, a red dot while it waits for permission,
             and a green ring while nothing but its background work runs. */
          const GREEN = `rgb(${DOTS.running.join(', ')})`, RED = `rgb(${DOTS.waiting.join(', ')})`;
          const panelRow = (id) => frame.evaluate((id) => {
            const a = document.querySelector(`li.row a.name[data-open="${id}"]`), li = a && a.closest('li.row');
            if (!li) return null;
            const dot = li.querySelector('.dot'), env = li.querySelector('.env'), cs = dot ? getComputedStyle(dot) : null;
            return { dot: dot ? [...dot.classList].filter((c) => c !== 'dot').join(' ') : null, env: env ? env.textContent : null,
              fill: cs && cs.backgroundColor, ring: cs && cs.borderTopWidth !== '0px' ? cs.borderTopColor : '', text: li.innerText.replace(/\s+/g, ' ').trim() };
          }, id);
          const rowIs = (want) => until(async () => { const r = await panelRow(target.id); return r && want(r) && r; }, 30000, 500);
          const sendTo = async (words) => { const said2 = await act([target.id], words); if (!/^Sent: /.test(said2)) throw new Error(`the supervisor could not pass "${words}" on: ${said2}`); };
          const front2 = async () => { await exec('claude-vscode.editor.open', front.id); await sleep(800); };
          /* A message whose panel answers late, as a window in the background on the user's machine passes on what its
             panels post about once a minute: each of the panel's answers reaches this window 15 seconds after the panel
             gives it, more than the 10 seconds the first try waits. The window keeps the message, the script says so,
             and a later try, which waits longer, gets it typed once, as it was, while the answers are still late
             (CLAUDE_CODE_PLUS_QUEUE_RETRY_MS, test/vscode/lib/window.js, sets how soon it is tried again). The window is
             first told that the panel types only on its go, as the panel says when its page loads (src/page/91-answer.js):
             a panel that does not wait for it types the message, and the window finds it in the transcript. */
          const sentCount = (words) => { try { return fs.readFileSync(transcriptOf(target), 'utf8').split('\n').filter((l) => l.includes('"type":"user"') && l.includes(JSON.stringify(words).slice(1, -1))).length; } catch (_) { return 0; } };
          const keptWords = 'Then write the summary into notes.txt.';
          const muted = await call(`const prev = globalThis.__ccpAnswerHook;
            if (typeof prev !== 'function') return false;
            prev('ccp-answers-ready', false, 'confirms', arg);
            globalThis.__ccpTestAnswerHook = prev;
            globalThis.__ccpAnswerHook = (key, sent, reason, detail) => {
              if (key === 'ccp-answers-ready') return prev(key, sent, reason, detail);
              setTimeout(() => prev(key, sent, reason, detail), 15000);
              return undefined;
            };
            return true;`, target.id);
          let keptSaid = '', keptIn = false;
          try {
            keptSaid = muted ? await act([target.id], keptWords) : '';
            keptIn = /^Queued, not sent yet: the panel showing it did not answer within 10 seconds, .* so nothing was typed\. Claude Code Plus has queued the message: /.test(keptSaid)
              ? await until(() => sentCount(keptWords) > 0, 120000, 500) : false;
          } finally {
            await call('if (globalThis.__ccpTestAnswerHook) { globalThis.__ccpAnswerHook = globalThis.__ccpTestAnswerHook; delete globalThis.__ccpTestAnswerHook; } return true;');
          }
          await sleep(3000);
          check(!!muted && !!keptIn && sentCount(keptWords) === 1,
            'when every answer of the panel comes 15 seconds late, the first try keeps the message and tells the supervisor it is queued; a retry with longer waits delivers it unchanged, exactly once',
            { keptSaid, arrived: sentCount(keptWords) });
          await rowIs((r) => r.dot !== 'working');
          /* A message sent while Claude Code's own queue holds what this window sends the panel, as happens in a window
             in the background whose webviews take posts about once a minute, behind a conversation that prints a lot
             (src/host.js). Here the window's posts not yet taken are set past Claude Code's byte budget, and the
             panel's previous post is never taken. The handshake's messages are posted straight to the panel's page, so
             the message is sent at once and typed once. A message handed through the queue at the same time gets no
             answer while the queue is held; after the queue is released the panel answers it late, and types nothing
             because no go signal follows. */
          const heldWords = 'Then list the files the summary used.', probeWords = 'Then delete notes.txt.';
          const held = await call(`const orig = globalThis.__ccpPostNow, hook = globalThis.__ccpAnswerHook;
            if (typeof orig !== 'function' || typeof hook !== 'function') return 'no direct post in this window';
            const s = globalThis.__ccpTestHeld = { posts: [], answers: [], release: null, orig, hook };
            globalThis.__ccpAnswerHook = (key, sent, reason, detail) => { s.answers.push(key); return hook(key, sent, reason, detail); };
            globalThis.__ccpPostNow = (c, m) => {
              if (!s.release && c && c.constructor && typeof c.constructor.unansweredPostBytes === 'number' && 'lastPostAnswered' in c) {
                let open, kept = c.lastPostAnswered;
                const gate = new Promise((r) => { open = r; });
                c.constructor.unansweredPostBytes += 1e12;
                Object.defineProperty(c, 'lastPostAnswered', { configurable: true, enumerable: true, get: () => gate, set: (v) => { kept = v; } });
                s.release = () => {
                  c.constructor.unansweredPostBytes -= 1e12;
                  Object.defineProperty(c, 'lastPostAnswered', { configurable: true, enumerable: true, writable: true, value: kept });
                  open();
                };
              }
              const direct = orig(c, m);
              s.posts.push([m && m.type, direct]);
              return direct;
            };
            return true;`);
          let heldSaid = '', heldIn = false, probe = null, heldState = null;
          try {
            try {
              heldSaid = held === true ? await act([target.id], heldWords) : '';
              heldIn = /^Sent: /.test(heldSaid) ? await until(() => sentCount(heldWords) > 0, 30000, 500) : false;
              if (heldIn) {
                probe = { handed: await call(`return globalThis.__ccpToPanel(arg, { type: 'ccp_answer', sessionId: arg, text: ${JSON.stringify(probeWords)},
                  id: 'ccp-test-held', confirm: true, goWaitMs: 6000, sendMs: 8000 });`, target.id) };
                await sleep(12000);
                probe.whileHeld = await call('return globalThis.__ccpTestHeld.answers.includes("ccp-test-held");');
              }
            } finally {
              heldState = await call(`const s = globalThis.__ccpTestHeld;
                if (!s) return null;
                globalThis.__ccpPostNow = s.orig;
                const wasHeld = !!s.release;
                if (wasHeld) s.release();
                return { wasHeld, posts: s.posts };`);
            }
            if (probe) {
              probe.late = await until(() => call('return globalThis.__ccpTestHeld.answers.includes("ccp-test-held");'), 30000, 500);
              await sleep(10000);
            }
          } finally {
            await call('const s = globalThis.__ccpTestHeld; if (s) { globalThis.__ccpAnswerHook = s.hook; delete globalThis.__ccpTestHeld; } return true;');
          }
          check(held === true && !!heldState && heldState.wasHeld && heldState.posts.length >= 2 && heldState.posts.every((p) => p[1] === true)
            && /^Sent: /.test(heldSaid) && !!heldIn && sentCount(heldWords) === 1,
          'while Claude Code\'s queue holds what the window sends the panel, the supervisor\'s message is still sent at once, through posts straight to the panel\'s page, and typed once',
          { held, heldSaid, heldState, arrived: sentCount(heldWords) });
          check(!!probe && probe.handed === true && probe.whileHeld === false && !!probe.late && sentCount(probeWords) === 0,
            'a message handed through the held queue gets no answer while it is held; let go, the panel answers it late and types nothing',
            { probe, typed: sentCount(probeWords) });
          await rowIs((r) => r.dot !== 'working');
          /* The user types in the managed conversation directly while the supervisor's plan names it: once that turn is
             over, the supervisor is told, with the first line of what the user typed and the reply's first lines. */
          if (process.platform !== 'win32') {
            const supPlan = path.join(dataDir, front.id + '.json');
            const hadPlan = fs.existsSync(supPlan) ? fs.readFileSync(supPlan, 'utf8') : null;
            fs.mkdirSync(dataDir, { recursive: true });
            fs.writeFileSync(supPlan, JSON.stringify({ nodes: [{ title: `Wait for "${target.title}" (${target.id}) to finish the summary`, state: 'waiting', waitingOn: 'session' }] }));
            const typedWords = 'Use the shorter name for the summary file.';
            const typedNotice = () => {
              try {
                return fs.readFileSync(transcriptOf(front), 'utf8').split('\n').some((l) => l.includes('notice from Claude Code Plus')
                  && l.includes(`(${target.id}) finished a turn the user started by typing in it directly, not through you: \\"${typedWords}\\".`) && l.includes('Its reply began: '));
              } catch (_) { return false; }
            };
            try {
              await exec('claude-vscode.editor.open', target.id);
              await sleep(800);
              const tf = await conversation(target, 30000);
              if (tf) {
                await tf.locator(SUP_INPUT).first().click();
                await page.keyboard.type(typedWords);
                await page.keyboard.press('Enter');
              }
              const reached = tf ? await until(() => sentCount(typedWords) > 0, 30000, 500) : false;
              const gap = require('../../src/steward-view').NOTICE_GAP_MS;
              check(!!reached && !!await until(typedNotice, gap + 45000, 1000),
                'when the user types directly in a managed conversation that its supervisor\'s plan names, the supervisor is told once that turn is over, '
                + 'with the user\'s first line and the start of the reply', { reached: !!reached });
            } finally {
              if (hadPlan === null) { try { fs.unlinkSync(supPlan); } catch (_) { /* never written */ } } else fs.writeFileSync(supPlan, hadPlan);
            }
            await front2();
          }
          model.hold();
          try {
            await sendTo('Please look at the build log, then stop.');
            const working = await rowIs((r) => r.dot === 'working' && r.fill === GREEN);
            check(!!working, 'while a turn of the managed conversation runs, its row in the Supervisor panel has a filled green dot', await panelRow(target.id));
            await shot('steward-row-working');
          } finally { model.release(); }
          const unread = await rowIs((r) => !r.dot && r.env === ENVELOPE.trim());
          check(!!unread, 'once its reply lands with its tab behind another, the row has no dot and ends in the envelope', await panelRow(target.id));
          await shot('steward-row-unread');
          /* While the reply is unread, the conversation is renamed through its session list row with envelopes and a
             crown typed into the name: the title is stored without them, its tab ends in one envelope, and its rows
             have one envelope after the title. */
          /* What its row in Agent Plus's session list shows: { envs, crowns, name, after }. */
          const envRows = async (id) => {
            const t = threads.find((x) => x.id === id);
            const r = t ? await slRow({ title: storedTitle(id) || t.title }) : null;
            return r ? [{ envs: r.unread ? 1 : 0, crowns: r.crown ? 1 : 0, name: r.title, after: r.unread }] : [];
          };
          let heldT = null, errT = '';
          try { heldT = await viaRow(target.id, `${ENVELOPE.trim()} ${target.title} ${ENVELOPE.trim()} ${CROWN}`); } catch (e) { errT = String((e && e.message) || e).split('\n')[0]; }
          const kept = !errT && await until(async () => {
            const tab = (await claudeTabs()).find((x) => titled(x.label.replace(ENVELOPE, ''), target.title)), rs = await envRows(target.id);
            return storedTitle(target.id) === target.title && tab && tab.label.endsWith(ENVELOPE) && (tab.label.match(/\u{1F4E9}|\u2709/gu) || []).length === 1
              && !tab.label.includes(CROWN) && rs.length >= 1 && rs.every((r) => r.envs === 1 && r.after && r.crowns === 0 && r.name === target.title) && { tab: tab.label, rows: rs };
          }, 20000, 500);
          check(!errT && typeof heldT === 'string' && !MARK_RE.test(heldT) && !!kept,
            'renamed through its row in Claude Code\'s list with envelopes and a crown typed while its reply is unread: the title is stored without them, its tab shows a single envelope at the end, and its row in Agent Plus\'s list the envelope',
            { errT, heldT, stored: storedTitle(target.id), tabs: (await claudeTabs()).map((x) => x.label), rows: await envRows(target.id) });
          await front2();

          const asked = model.seen.length;
          await sendTo(`Please ${ASK_TO_RUN}.`);
          const waitingRow = await rowIs((r) => r.dot === 'waiting' && r.fill === RED);
          check(!!waitingRow, 'while it waits for permission to run a command, the row has a filled red dot', await panelRow(target.id));
          await shot('steward-row-waiting');
          /* The supervisor is told, through its inbox, which native Windows does not offer (src/stewards.js post()). */
          const noticed = () => { try { const x = fs.readFileSync(transcriptOf(front), 'utf8'); return x.includes('Supervisor notice from Claude Code Plus') && x.includes(`(${target.id}) is waiting for the user`); } catch (_) { return false; } };
          /* The latest notice in the supervisor's transcript, from its opening line on: the message Claude Code queued
             for it, or the user row that carries it after a line of Claude Code's own. A skill listing that quotes
             the opening is neither. */
          const noticeSeen = () => {
            let lines = [];
            try { lines = fs.readFileSync(transcriptOf(front), 'utf8').split('\n'); } catch (_) { return ''; }
            for (let i = lines.length - 1; i >= 0; i--) {
              if (!lines[i].includes('notice from Claude Code Plus')) continue;
              let r;
              try { r = JSON.parse(lines[i]); } catch (_) { continue; }
              const c = r.type === 'queue-operation' ? r.content : r.type === 'user' && r.message ? r.message.content : '';
              const t = typeof c === 'string' ? c : Array.isArray(c) ? c.map((x) => (x && x.text) || '').join('\n') : '';
              const m = /(?:^|\n)((?:Supervisor|Steward) notice from Claude Code Plus[\s\S]*)/i.exec(t);
              if (m) return m[1];
            }
            return '';
          };
          if (process.platform === 'win32') {
            await sleep(15000);
            check(!noticed(), 'on native Windows the supervisor is not sent a notice, since its inbox socket takes none from other processes', model.seen.slice(asked).map((x) => (x.ask || '').slice(0, 120)));
          } else {
            /* A supervisor gets at most one notice per NOTICE_GAP_MS, and the turn that ended a few seconds ago may have just
               sent one, so the wait covers a whole gap. */
            const gap = require('../../src/steward-view').NOTICE_GAP_MS;
            check(!!await until(noticed, gap + 30000, 1000), 'the supervisor is sent a notice, not as the user\'s message, that the conversation is waiting for the user',
              model.seen.slice(asked).map((x) => (x.ask || '').slice(0, 160)));
            const seen = noticeSeen();
            check(seen.startsWith('Supervisor notice from Claude Code Plus, not a message from the user.') && !ROLE_WORD.test(seen),
              'the notice starts with "Supervisor notice from Claude Code Plus" and does not call the supervisor a steward anywhere', seen.slice(0, 600));
          }
          const closeBusy = await act(['--close', target.id]);
          check(/^Not done: busy: it is waiting/.test(closeBusy), 'asked to close it while it waits, without --confirmed, the supervisor is told to ask the user first', { closeBusy });
          await exec('claude-vscode.editor.open', target.id);
          const targetPage = await conversation(target, 30000);
          if (targetPage) await targetPage.locator('button, [role="button"]').filter({ hasText: /^\s*3\s*No\s*$/ }).first().click({ timeout: 5000 }).catch(() => {});
          await front2();
          check(!!await rowIs((r) => r.dot !== 'waiting'), 'answered, its red dot goes', await panelRow(target.id));

          await sendTo(`Please ${ASK_TO_BACKGROUND}.`);
          const ringRow = await until(async () => {
            const r = await panelRow(target.id);
            if (r && r.dot === 'waiting') {
              await exec('claude-vscode.editor.open', target.id);
              const pg = await conversation(target, 30000);
              if (pg) await pg.locator('button, [role="button"]').filter({ hasText: /^\s*1\s*Yes\s*$/ }).first().click({ timeout: 5000 }).catch(() => {});
              await front2();
            }
            return r && r.dot === 'background' && r.ring === GREEN && r.fill !== GREEN && r;
          }, 60000, 1000);
          check(!!ringRow, 'once its turn has ended with a command still running in the background, the row has a green ring, not a filled dot', await panelRow(target.id));
          await shot('steward-row-background');

          /* A handoff run from the managed conversation reaches its supervisor through the supervisor's inbox, as a notice
             that is not the user's message. */
          const handed = model.seen.length;
          const handText = 'The user asked here for the release notes, which belong in another conversation.';
          const handoff = await actAs(target.id, ['--handoff'], handText);
          const arrivedHand = () => { try { const x = fs.readFileSync(transcriptOf(front), 'utf8'); return x.includes('Handoff from') && x.includes(`(${target.id}), passed on by Claude Code Plus`); } catch (_) { return false; } };
          if (process.platform === 'win32') {
            check(/^Not done: /.test(handoff) && /inbox/.test(handoff), 'on native Windows a handoff says the supervisor\'s inbox could not be reached', { handoff });
          } else {
            check(handoff.startsWith('Handed off to your lead supervisor ') && handoff.includes(`(${front.id})`) && !!await until(arrivedHand, 30000, 1000),
              'when a managed conversation hands something off, the answer names its lead supervisor, and the lead gets it as a notice from Claude Code Plus', { handoff, seen: model.seen.slice(handed).map((x) => (x.ask || '').slice(0, 160)) });
            /* Claude Code draws no row for what arrives through the inbox, so the turn that the handoff starts has no
               message on the page to begin at; its reply's duration still runs from the handoff, not from the last
               message typed. */
            const replyTo = () => {
              let recs = [];
              try { recs = fs.readFileSync(transcriptOf(front), 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return {}; } }); } catch (_) { return null; }
              const at = recs.findIndex((r) => r.type === 'user' && JSON.stringify(r.message || '').includes(`(${target.id}), passed on by Claude Code Plus`));
              const reply = at < 0 ? null : recs.slice(at + 1).find((r) => r.type === 'assistant' && r.message && Array.isArray(r.message.content)
                && r.message.content.some((b) => b.type === 'text' && b.text.trim()));
              return reply && { from: Date.parse(recs[at].timestamp), at: Date.parse(reply.timestamp), uuid: reply.uuid };
            };
            const answer = await until(replyTo, 30000, 500);
            const page2 = answer ? await conversation(front, 30000) : null;
            /* The reply's first line, found by its time, and the turn duration the page writes on it (75-turn-stats.js
               dur). */
            const stampOf = () => page2 ? page2.evaluate((at) => {
              const fmt = (ms) => { const d = new Date(ms), p = (n) => String(n).padStart(2, '0'); return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };
              return [...document.querySelectorAll('[data-testid="assistant-message"] [data-ccp-ts]')].map((e) => e.getAttribute('data-ccp-ts').replace(/\u2060/g, ''))
                .find((x) => x.includes(fmt(at))) || null;
            }, answer.at) : null;
            const took = (ms) => {
              if (!(ms > 0)) return '';
              const s = Math.round(ms / 1000); if (s < 60) return `${s}s`;
              const mi = Math.floor(s / 60); return mi < 60 ? `${mi}m${s % 60 ? `${s % 60}s` : ''}` : `${Math.floor(mi / 60)}h${mi % 60}m`;
            };
            const want2 = answer ? took(answer.at - answer.from) : '';
            const timed = (x) => !!x && (want2 ? new RegExp(`\\s${want2}(\\s|$)`).test(x) : !/\s\d+(h\d+m|m(\d+s)?|s)(\s|$)/.test(x.replace(/^\S+/, '')));
            const shown2 = answer && await until(async () => { const x = await stampOf(); return timed(x) && x; }, 30000, 500);
            const listed = () => page2 && page2.evaluate(() => {
              const node = document.querySelector('[data-testid="assistant-message"]');
              const key = node && Object.keys(node).find((k) => k.startsWith('__reactFiber'));
              for (let f = key && node[key], i = 0; f && i < 80; f = f.return, i++) {
                const pr = f.memoizedProps, list = pr && pr.session && pr.session.messages && pr.session.messages.value;
                if (Array.isArray(list)) return list.filter((m) => m && m.type === 'user').slice(-4).map((m) => ({ ts: m.timestamp, origin: m.origin && m.origin.kind, folded: m.foldedIntoTurn, notAPrompt: m.notAPrompt }));
              }
              return null;
            });
            check(!!shown2, 'the supervisor\'s reply to the handoff, which Claude Code draws no row for, is timed from the handoff',
              { shown: await stampOf(), want: want2, answer, listed: await listed() });
          }
          const listedWindows = await act(['--windows']);
          const sameAs = (a, b) => (process.platform === 'win32' ? String(a).toLowerCase().includes(String(b).toLowerCase()) : String(a).includes(b));
          check(sameAs(listedWindows, profile.folder), '--windows lists this window with its folder', { listedWindows });
          const first = 'Start a new piece of work, please.';
          const opened = await act(['--open', profile.folder], first);
          const newId = (/Session id: ([0-9a-f-]{36})/.exec(opened) || [])[1] || '';
          const started = newId ? await until(() => {
            try { return fs.readFileSync(transcriptOf({ id: newId }), 'utf8').includes(JSON.stringify(first).slice(1, -1)); } catch (_) { return false; }
          }, 30000, 500) : false;
          check(/^Opened: /.test(opened) && !!started, 'the supervisor opens a new conversation in this window\'s folder, which sends the first message', { opened });
          if (newId) {
            const managed = await until(() => {
              try { return JSON.parse(fs.readFileSync(file, 'utf8')).stewards[front.id].manages.includes(newId); } catch (_) { return false; }
            }, 10000, 300);
            const ledNew = sv.leadOf(newId);
            check(/ You are its lead supervisor\.$/m.test(opened) && !!ledNew && ledNew.lead === front.id && ledNew.why === 'opened',
              'the supervisor that opened the new conversation leads it, and the script says so', { opened, lead: ledNew });
            /* The new conversation gets a title of its own, because Claude Code counts a closed tab it remembers as
               shown while another tab has its label, and a new conversation's tab is labelled Claude Code, as is the
               empty one an earlier step leaves. */
            const ownTitle = await act(['--rename', newId], 'A new piece of work');
            /* The supervisor renamed or suggested a title for another conversation a few minutes earlier in this
               step, so the script reminds it to ask the user before another one within 30 minutes, and still
               renames. */
            check(/(^|\r?\n)Renamed\.\s*$/.test(ownTitle) && /^Your last rename or title suggestion was \d+ minutes? ago\./.test(ownTitle),
              'the supervisor gives the new conversation a title, and is told how many minutes ago its last rename or title suggestion was', { ownTitle });
            /* With a turn of the new conversation running, closing it needs --confirmed. */
            const idleNew = await until(() => sessionStatus(newId) === 'idle', 60000, 500);
            let refusedClose = '', closed = '';
            model.hold();
            try {
              const sent = idleNew ? await act([newId], 'Carry on with the plan, please.') : '';
              if (/^Sent: /.test(sent) && await until(() => sessionStatus(newId) === 'busy', 20000, 300)) {
                refusedClose = await act(['--close', newId]);
                closed = await act(['--close', '--confirmed', newId]);
              }
            } finally { model.release(); }
            check(!!managed && /^Not done: busy: it is working/.test(refusedClose) && /^Closed: /.test(closed),
              'the new conversation is the supervisor\'s; while it works, closing it is refused unless --confirmed is given, and goes ahead with it', { managed, idleNew, refusedClose, closed });
            /* With its tab closed no window shows that conversation, so the supervisor opens it again and passes it a
               message. Its process and this window's list of what it shows can take a moment to let it go. */
            if (/^Closed: /.test(closed)) {
              /* Two lines, to see that the line break reaches the transcript: the panel types the text, and Claude Code
                 sends what its input holds. */
              const later = 'Carry on where you left off, please.\nStart with the tests.';
              const manages = (id) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')).stewards[front.id].manages.includes(id); } catch (_) { return null; } };
              /* Unticked first, with the button the panel shows when ticked conversations are open in no window, so
                 that the test sees the resume tick it again. */
              const drop = frame.locator('button[data-act="drop-hidden"]').first();
              const offered = await until(() => drop.isVisible().catch(() => false), 30000, 500);
              if (offered) await drop.click();
              const unticked = offered && await until(() => manages(newId) === false, 10000, 300);
              check(!!unticked, 'the Supervisor panel says a ticked conversation is open in no window, and its Untick button removes the tick', { offered, manages: manages(newId) });
              /* What this window's panels show, less what Claude Code knows runs in another process (shownList in extension.js). */
              const shownHere = () => call(`if (typeof globalThis.__ccpSessionsShown !== 'function') return null;
                const away = typeof globalThis.__ccpSessionsElsewhere === 'function' ? globalThis.__ccpSessionsElsewhere() : [];
                return globalThis.__ccpSessionsShown().filter((id) => !away.includes(id));`);
              /* Another process runs it: a `claude -p --resume`, held by the fake model. Started once no window's entry, which
                 the script reads, lists the conversation as shown. */
              const listedBy = () => readAll(path.join(dataDir, 'windows')).filter((x) => Array.isArray(x.sessions) && x.sessions.includes(newId)).map((x) => x.name);
              const unlisted = await until(() => !listedBy().length, 30000, 500);
              check(!!unlisted, 'once its tab is closed, no window\'s entry lists the conversation', { listedBy: listedBy() });
              const cli = claudeCli();
              let other = null;
              model.hold();
              try {
                other = cli ? require('child_process').spawn(cli, ['-p', '--resume', newId, 'Check the logs.'], { cwd: profile.folder, env: modelEnv(), stdio: 'ignore' }) : null;
                const running = other && await until(() => liveRecords().some((r) => r.pid === other.pid && r.sessionId === newId), 30000, 500);
                const refusedResume = running ? await act(['--resume', newId], later) : '';
                const shown = await shownHere();
                check(!!running && new RegExp(`^Not done: process ${other.pid} runs it`).test(refusedResume) && Array.isArray(shown) && !shown.includes(newId),
                  'while another process runs a conversation, the supervisor\'s request to open it is refused with the process named, and no tab opens', { refusedResume, shown, cli });
              } finally { model.release(); }
              if (other) await until(() => !liveRecords().some((r) => r.pid === other.pid), 30000, 500);
              let resumed = '';
              // Retried only while it was not opened at all; once opened, the answer says whether the text was sent.
              for (let i = 0; i < 15 && !/^Opened/.test(resumed); i++) {
                resumed = await act(['--resume', newId], later);
                if (!/^Opened/.test(resumed)) await new Promise((r) => setTimeout(r, 2000));
              }
              const arrived2 = /^Opened: /.test(resumed) ? await until(() => {
                try { return fs.readFileSync(transcriptOf({ id: newId }), 'utf8').includes(JSON.stringify(later).slice(1, -1)); } catch (_) { return false; }
              }, 30000, 500) : false;
              const tab = await until(async () => (await claudeTabs()).find((x) => x.active), 10000, 300);
              check(/^Opened: /.test(resumed) && /It is now ticked for you in the Supervisor panel\. You are its lead supervisor\./.test(resumed) && !!arrived2
                && (sv.leadOf(newId) || {}).lead === front.id,
                'the supervisor opens a conversation no window shows in an editor tab of this window and passes it a two-line message, which arrives with its line break; the conversation is then ticked for the supervisor, which leads it',
                { resumed, arrived: !!arrived2, tab });
              /* The panel is about the conversation in front, which is the resumed one now; the supervisor is brought back.
                 Running conversations reach the panel from `claude agents --json`, asked at most every 30 s. */
              await exec('claude-vscode.editor.open', front.id);
              const boxOf = () => frame.evaluate((id) => { const b = document.querySelector(`input[data-id="${id}"]`); return b ? b.checked : null; }, newId);
              const tickedBox = await until(async () => (await boxOf()) === true, 45000, 500);
              check(manages(newId) === true && !!tickedBox, 'and it is ticked again: stewards.json lists it, and its box in the Supervisor panel is ticked', { manages: manages(newId), box: await boxOf() });
              await shot('steward-resume');
              if (/^Opened/.test(resumed)) {
                const twice = await act(['--resume', newId], later);
                check(/already open in the VS Code window|already shows it/.test(twice), 'and it does not open one that a window already shows', { twice });
                const closeNew = async () => {
                  for (let i = 0; i < 15; i++) {
                    if (/^Closed: /.test(await act(['--close', newId]))) return;
                    await new Promise((r) => setTimeout(r, 2000));
                  }
                };
                await closeNew();
                /* Closing it leaves it on the supervisor's list as one the supervisor leads, so a second resume finds it ticked. */
                const still = manages(newId) === true && (sv.leadOf(newId) || {}).lead === front.id;
                let again = '';
                if (still && await until(() => !listedBy().length, 30000, 500)) {
                  for (let i = 0; i < 15 && !/^Opened/.test(again); i++) {
                    again = await act(['--resume', newId]);
                    if (!/^Opened/.test(again)) await new Promise((r) => setTimeout(r, 2000));
                  }
                }
                check(still && /^Opened: /.test(again) && /It is now ticked for you in the Supervisor panel\. You are its lead supervisor\./.test(again)
                  && !/not ticked for you/.test(again),
                  'a conversation already on the supervisor\'s list, which it leads, is resumed: the script says it is ticked and led',
                  { again, manages: manages(newId), lead: sv.leadOf(newId) });
                if (/^Opened/.test(again)) await closeNew();
              }
              /* Opened only in the window whose first folder is the one Claude Code keeps the conversation under: one kept
                 under a folder no window has open is refused, and so is one kept under a folder below this window's, which
                 Claude Code's panel would show as an empty tab. */
              const [inside, outside] = [FOLDER_THREADS[0], FOLDER_THREADS[1]];
              const insideFolder = path.join(profile.folder, 'sub'), outsideFolder = path.join(path.dirname(profile.folder), 'ws-c');
              for (const d of [insideFolder, outsideFolder]) fs.mkdirSync(d, { recursive: true });
              fakeHome.writeThreads(profile.home, insideFolder, [inside]);
              fakeHome.writeThreads(profile.home, outsideFolder, [outside]);
              const away2 = await act(['--resume', outside.id]);
              check(/^Not done: no open VS Code window has its folder, .*, as its first folder/.test(away2) && !(await shownHere() || []).includes(outside.id),
                'a conversation started in a folder no window has open is opened in no window', { away2 });
              const tabsBefore = (await claudeTabs()).length;
              /* The script refuses before it writes any request, so nothing can open afterwards. */
              const below = await act(['--resume', inside.id]);
              check(/^Not done: no open VS Code window has its folder, .*, as its first folder/.test(below) && !(await shownHere() || []).includes(inside.id)
                && (await claudeTabs()).length === tabsBefore,
                'and so is one started in a folder below this window\'s folder, which Claude Code\'s panel would show as an empty tab: no tab opens', { below, tabs: await claudeTabs() });
              await exec('claude-vscode.editor.open', inside.id);
              const direct = await conversation(inside, 20000);
              note(`a conversation started in a folder below this window's, opened with claude-vscode.editor.open: ${direct ? 'it loads' : 'it does not load'}`);
              await call(`const t = vscode.window.tabGroups.all.flatMap((g) => g.tabs).find((x) => x.input && x.input.viewType === ${JSON.stringify(PANEL_VIEW)}
                && (x.label === 'Claude Code' || ${JSON.stringify(inside.title)}.startsWith(x.label.replace(/…$/, ''))));
                if (t) await vscode.window.tabGroups.close(t); return !!t;`);
              await exec('claude-vscode.editor.open', front.id);
            }
          }
          await shot('steward-actions');
          /* A second supervisor: the first supervisor unticks the conversation first. Its own panel is then free: the
             first supervisor's box is greyed there, since no supervisor can be managed, and ticking another
             conversation makes it a supervisor. In the first supervisor's panel its row then shows one crown, and the
             other rows none. */
          await exec('claude-vscode.editor.open', front.id);
          const targetBox = frame.locator(`input[data-id="${target.id}"]`).first();
          await until(async () => { const h = await header(); return h && h.includes(front.title.slice(0, 20)) && await targetBox.isVisible().catch(() => false); }, 30000, 500);
          if (await targetBox.isChecked().catch(() => false)) await targetBox.click();
          const freed = await until(() => {
            try { const all = JSON.parse(fs.readFileSync(file, 'utf8')).stewards; return !Object.values(all).some((s) => (s.manages || []).includes(target.id)); } catch (_) { return false; }
          }, 10000, 300);
          check(!!freed, 'the first supervisor unticks the conversation, so no supervisor manages it',
            (() => { try { return JSON.parse(fs.readFileSync(file, 'utf8')).stewards; } catch (_) { return null; } })());
          await exec('claude-vscode.editor.open', target.id);
          const box2 = frame.locator(`input[data-id="${front.id}"]`).first();
          const other2 = frame.locator(`input[data-id]:not([disabled]):not([data-id="${front.id}"])`).first();
          const ticked2 = await until(async () => { const h = await header(); return h && h.includes(target.title.slice(0, 20)) && await box2.isVisible().catch(() => false)
            && await other2.isVisible().catch(() => false); }, 45000, 500);
          const frontGreyed = !!ticked2 && await box2.isDisabled().catch(() => false);
          if (ticked2 && !await other2.isChecked()) await other2.click();
          const isSteward2 = await until(() => {
            try { const all = JSON.parse(fs.readFileSync(file, 'utf8')).stewards; return all[target.id] && all[target.id].manages.length && !(all[front.id] || { manages: [] }).manages.includes(target.id); } catch (_) { return false; }
          }, 10000, 300);
          check(frontGreyed && !!isSteward2, 'then in its own panel the supervisor\'s box is greyed, and ticking another makes it a supervisor',
            { ticked2: !!ticked2, frontGreyed, table: (() => { try { return JSON.parse(fs.readFileSync(file, 'utf8')).stewards; } catch (_) { return null; } })() });
          check(!!isSteward2 && !((sv.table() || {}).leads || {})[target.id], 'and, managed by nobody now, it has no lead', (sv.table() || {}).leads);
          await exec('claude-vscode.editor.open', front.id);
          const names = () => frame.evaluate(() => Object.fromEntries([...document.querySelectorAll('li.row a.name[data-open]')].map((a) => [a.dataset.open, a.textContent])));
          const shown2 = await until(async () => {
            const n = await names(), others = Object.entries(n).filter(([id]) => id !== target.id);
            return n[target.id] === `${target.title} ${CROWN}` && others.length && others.every(([, t]) => !t.includes(CROWN)) && n;
          }, 30000, 500);
          check(!!isSteward2 && !!shown2, 'in the first supervisor\'s panel, a second supervisor\'s row shows one crown after its title, and the rows of conversations that are not supervisors show none',
            { ticked2: !!ticked2, isSteward2: !!isSteward2, names: await names() });
          {
            const w = await panelWords();
            check(w.inside.some((t) => t === 'This conversation is a supervisor, and a supervisor is not managed by another') && w.inside.some((t) => /\ba supervisor\b/.test(t))
              && !roleNamed(w).length,
              'with a second supervisor in the list, its greyed box\'s hover text and the row\'s label say supervisor, and nothing in the panel says steward',
              { steward: roleNamed(w), supervisor: w.inside.filter((t) => /supervisor/i.test(t)).map((t) => t.slice(0, 160)).slice(0, 8) });
          }
          await shot('steward-two-stewards');
          await exec('claude-vscode.editor.open', target.id);
          if (await until(async () => { const h = await header(); return h && h.includes(target.title.slice(0, 20)); }, 30000, 500)) await frame.locator('button[data-act="none"]').click();
          await exec('claude-vscode.editor.open', front.id);
          await until(async () => (await header()) === `${CROWN} ${front.title}`, 15000, 500);
        } else note('the conversation ticked first is not one of the test conversations, so passing words on was not looked at');
        await frame.locator('button[data-act="none"]').click();
        const back = await until(async () => (await claudeTabs()).find((x) => x.active && titled(x.label, front.title)), 10000, 300);
        check(!!back, 'and clearing gives the tab its own title back', await claudeTabs());
        await frame.locator('input[data-every]').click();
        const every = await until(() => {
          try { const t = JSON.parse(fs.readFileSync(file, 'utf8')).stewards[front.id]; return t && t.all === true && t.manages.length ? t : null; } catch (_) { return null; }
        }, 10000, 300);
        const locked = frame ? await until(() => frame.evaluate(() => {
          const rows = [...document.querySelectorAll('input[data-id]')];
          return rows.length && rows.every((b) => b.checked && b.disabled) ? rows.length : 0;
        }), 10000, 300) : 0;
        const allTab = await until(async () => (await claudeTabs()).find((x) => belled(x.label)), 10000, 300);
        check(!!every && !!locked && !!allTab, 'the All box in the panel page reaches the extension: rows locked on, the tab keeps its crown',
          { every, locked, tabs: await claudeTabs() });
        await frame.locator('input[data-every]').click();
        await until(() => frame.evaluate(() => [...document.querySelectorAll('input[data-id]')].every((b) => !b.disabled)), 10000, 300);
        await frame.locator('button[data-act="none"]').click();
        await until(async () => (await claudeTabs()).find((x) => x.active && titled(x.label, front.title)), 10000, 300);
        /* A full list (MAX_MANAGED in src/stewards.js): a box ticked in the panel takes the place of the conversation on the
           list idle longest. Here the list holds 100 made-up conversations that are open in no window, have no transcript
           and joined the list over an hour ago, so the one that joined first leaves. */
        {
          const { withLock, writeLocked } = require('../../src/file-lock');
          const fake = (n) => '0f0f0f0f-0000-4000-8000-' + String(n).padStart(12, '0');
          const fakes = Array.from({ length: 100 }, (_, i) => fake(i + 1));
          const putList = (list) => withLock(file, () => {
            let t = {};
            try { t = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { t = {}; }
            const at = Date.now();
            t.version = 5;
            t.stewards = Object.assign({}, t.stewards, { [front.id]: { manages: list, names: {}, at, title: front.title,
              since: Object.fromEntries(list.map((id, i) => [id, at - 2 * 3600e3 - (list.length - i) * 1000])) } });
            t.rev = (t.rev || 0) + 1;
            writeLocked(file, JSON.stringify(t, null, 1) + '\n');
          });
          const listNow = () => { try { return JSON.parse(fs.readFileSync(file, 'utf8')).stewards[front.id].manages; } catch (_) { return []; } };
          const fullLine = () => frame.evaluate(() => { const p = document.querySelector('p[data-ccp-full]'); return p ? p.textContent.replace(/\s+/g, ' ').trim() : ''; }).catch(() => '');
          const box = frame.locator(`input[data-id="${chosen}"]`).first();
          putList(fakes);
          await until(async () => /\b100\b/.test(await frame.evaluate(() => (document.querySelector('.who') || {}).textContent || '').catch(() => '')), 20000, 500);
          await box.click();
          const roomy = await until(() => { const l = listNow(); return l.length === 100 && l.includes(chosen) && !l.includes(fakes[0]) && l; }, 15000, 300);
          check(!!roomy && (roomy || []).filter((id) => fakes.includes(id)).length === 99 && !await fullLine(),
            'a box ticked on a full list takes the place of the conversation idle longest, and while one can make room the panel shows no line saying the list is full',
            { first: fakes[0], has: (roomy || listNow()).filter((id) => !fakes.includes(id)), size: listNow().length, line: await fullLine() });
          const plans = fakes.map((id) => path.join(dataDir, id + '.json'));
          for (const p of plans) fs.writeFileSync(p, JSON.stringify({ title: 'Asks the user', nodes: [{ title: 'Which name?', state: 'waiting', waitingOn: 'user' }] }));
          try {
            putList(fakes);
            await until(() => frame.evaluate((id) => { const b = document.querySelector(`input[data-id="${id}"]`); return !!b && !b.checked; }, chosen).catch(() => false), 20000, 500);
            await box.click();
            const line = await until(fullLine, 20000, 500);
            const kept = listNow();
            check(/^This list is full at 100 conversations, all of them in use; untick one first\.$/.test(line || '')
              && kept.length === 100 && !kept.includes(chosen),
              'once every conversation on a full list waits for the user, a ticked box is not saved, and the panel says every conversation on the full list is in use',
              { line, size: kept.length, ticked: kept.includes(chosen) });
            await shot('steward-full');
          } finally {
            for (const p of plans) { try { fs.unlinkSync(p); } catch (_) { /* not written */ } }
          }
          await frame.locator('button[data-act="none"]').click();
          await until(async () => !listNow().length && (await claudeTabs()).find((x) => x.active && titled(x.label, front.title)), 15000, 300);
        }
      }
      /* A supervisor link that Claude Code drew in a reply, clicked, should bring up the linked conversation's tab. */
      const other = threads[1], frontPanel = await conversation(front);
      if (frontPanel) {
        const href = 'vscode://xnervwang.claude-code-plus/open?session=' + other.id;
        await frontPanel.locator('[contenteditable][role="textbox"]').first().click();
        await page.keyboard.type(`Give me a link to conversation ${other.id}.`);
        await page.keyboard.press('Enter');
        const drawn = await until(() => frontPanel.evaluate((text) => {
          const a = [...document.querySelectorAll('[data-testid="assistant-message"] a')].filter((x) => x.textContent.trim() === text).pop();
          return a ? { href: a.getAttribute('href') } : null;
        }, LINK_TEXT), 30000, 500);
        check(!!drawn && drawn.href === href, 'a supervisor\'s link in a reply keeps its address when Claude Code draws it', drawn);
        /* With the Supervisor panel open, the 1024x677 macOS CI window left the conversation a few lines and clicking
           the link timed out. Close the panel first. */
        await exec('workbench.action.closePanel');
        await sleep(500);
        const link = frontPanel.locator('[data-testid="assistant-message"] a', { hasText: LINK_TEXT }).last();
        let clickError = '';
        if (drawn) {
          await link.scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {});
          await link.click({ timeout: 15000 }).catch((e) => { clickError = String((e && e.message) || e).slice(0, 1500); });
        }
        await sleep(1500);
        await shot('steward-link-click');
        /* VS Code shows this prompt before handing a vscode: URL to an extension. If it shows up, our click handler
           missed the click. */
        const allow = await until(async () => {
          const b = page.locator('.monaco-dialog-box .monaco-button', { hasText: /^(Open|Yes|Allow)$/ });
          return (await b.count()) ? b : null;
        }, 3000, 300);
        const dialogText = allow ? await page.evaluate(() => [...document.querySelectorAll('.monaco-dialog-box')].map((d) => d.innerText).join(' | ')) : '';
        if (allow) await allow.first().click();
        const jumped = drawn ? await until(async () => (await claudeTabs()).find((x) => x.active && titled(x.label, other.title)), 15000, 300) : null;
        check(!!jumped && !allow, 'clicked, it brings that conversation\'s tab to the front, without going through VS Code\'s link prompt',
          { clickError, asked: !!allow, dialogText, toasts: await toasts(), tabs: await claudeTabs() });
        await shot('steward-link-jump');
      }
      await exec('workbench.action.closePanel');
    } finally {
      /* Whatever happened above, the conversation in front is no supervisor afterwards: later steps find its tab by its own
         title. */
      try {
        await exec('claude-vscode.editor.open', threads[0].id);
        await exec('workbench.view.extension.claudeCodePlusSteward');
        const p = await frameWhere(() => /Managed by/.test(document.body ? document.body.innerText : ''), 15000);
        if (p && await p.locator('input[data-every]').isChecked().catch(() => false)) await p.locator('input[data-every]').click();
        if (p) await p.locator('button[data-act="none"]').click().catch(() => {});
        await until(async () => (await claudeTabs()).some((x) => titled(x.label, threads[0].title)), 10000, 300);
        await exec('workbench.action.closePanel');
      } catch (_) { /* the steps after this one say what is left */ }
    } });

    /* A conversation another supervisor manages cannot make itself a supervisor: its own panel greys out every control
       that changes a list and says who manages it and how it can become a supervisor; a click there writes nothing.
       Once that supervisor unticks it, its panel is free and a tick makes it a supervisor. */
    await step('a managed conversation in its own Supervisor panel', async () => {
      const S = threads[0], M = threads[1], X = threads[2];
      const dataDir = path.join(profile.home, '.claude', 'plugins', 'data', DATA_NAME);
      const file = path.join(dataDir, 'stewards.json');
      const table = () => { try { return JSON.parse(fs.readFileSync(file, 'utf8')).stewards || {}; } catch (_) { return {}; } };
      const listOf = (id) => ((table()[id] || {}).manages || []);
      /* The Supervisor panel about conversation `t`, once its header names it. */
      const panelFor = async (t) => {
        await exec('claude-vscode.editor.open', t.id);
        await conversation(t, 60000).catch(() => null);
        await exec('workbench.view.extension.claudeCodePlusSteward');
        return until(async () => {
          for (const f of page.frames()) {
            try { if ((await f.evaluate(() => { const b = document.querySelector('.head b'); return b ? b.textContent : ''; })).includes(t.title.slice(0, 30))) return f; } catch (_) { /* gone */ }
          }
          return null;
        }, 30000, 500);
      };
      const stateOf = (f) => f.evaluate(() => ({
        boxes: [...document.querySelectorAll('input[type="checkbox"]')].map((b) => ({ id: b.dataset.id || b.dataset.group || (b.dataset.every ? 'all' : b.dataset.later ? 'new' : ''), off: b.disabled })),
        acts: [...document.querySelectorAll('button[data-act="all"], button[data-act="none"]')].map((b) => b.disabled),
        line: ((document.querySelector('[data-ccp-managed]') || {}).innerText || '').replace(/\s+/g, ' ').trim() })).catch(() => null);
      try {
        for (const t of [M, X]) { await exec('claude-vscode.editor.open', t.id); await sleep(800); }
        let f = await panelFor(S);
        if (!f) throw new Error('the Supervisor panel did not show the supervisor');
        const box = (fr, id) => until(async () => { const b = fr.locator(`input[data-id="${id}"]`).first(); return (await b.isVisible().catch(() => false)) && b; }, 40000, 1000);
        await (await box(f, M.id)).click();
        check(!!await until(() => listOf(S.id).includes(M.id), 10000, 300), 'a supervisor ticks the conversation in its panel', table()[S.id] || null);
        f = await panelFor(M);
        const locked = f && (await until(async () => { const st = await stateOf(f); return st && st.line && st; }, 20000, 500) || await stateOf(f));
        check(!!locked && locked.boxes.length > 0 && locked.boxes.every((b) => b.off) && locked.acts.length === 2 && locked.acts.every(Boolean)
          && new RegExp(`^This conversation is managed by ${S.title.slice(0, 20).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(locked.line)
          && /so it cannot be a supervisor/.test(locked.line) && /untick it in the Supervisor panel of that supervisor, or ask a supervisor, in its own conversation, to move conversations to it\./.test(locked.line),
        'in the managed conversation\'s own panel every box, both switches, Select all and Clear are greyed, and a line names who manages it and says how it can become a supervisor', locked);
        await shot('steward-managed-locked');
        await f.locator(`input[data-id="${X.id}"]`).first().click({ force: true, timeout: 3000 }).catch(() => {});
        await sleep(2500);
        check(!table()[M.id] && listOf(S.id).includes(M.id), 'a click in its panel does not make it a supervisor and leaves it on the other\'s list', table());
        f = await panelFor(S);
        await (await box(f, M.id)).click();
        check(!!await until(() => !listOf(S.id).includes(M.id), 10000, 300), 'the supervisor unticks it', table()[S.id] || null);
        f = await panelFor(M);
        const free = f && (await until(async () => { const st = await stateOf(f); return st && !st.line && st.boxes.some((b) => b.id === X.id && !b.off) && st; }, 30000, 500) || await stateOf(f));
        check(!!free && !free.line && free.boxes.some((b) => b.id === X.id && !b.off) && free.acts.every((on) => !on),
          'once no supervisor manages it, its panel is free', free);
        if (free) await (await box(f, X.id)).click();
        check(!!await until(() => listOf(M.id).includes(X.id), 10000, 300), 'and a tick in its own panel makes it that conversation\'s supervisor', table()[M.id] || null);
      } finally {
        for (const t of [M, S]) {
          try {
            const p = await panelFor(t);
            if (p) await p.locator('button[data-act="none"]').click({ timeout: 5000 }).catch(() => {});
            await until(() => !table()[t.id], 10000, 300);
          } catch (_) { /* the steps after this one say what is left */ }
        }
        await exec('workbench.action.closePanel').catch(() => {});
      }
    });

    /* The fake model gives no title. */
    await step('a new conversation in the Supervisor panel after its first message', async () => {
      const TEXT = 'Name this new conversation after its first message';
      const before = new Set(page.frames());
      const tabsBefore = (await claudeTabs()).length;
      await showSl();
      await sl.locator('.sl-new-half[data-where="tab"]').click();
      const fresh = await frameWhere(() => !!document.querySelector('[contenteditable][role="textbox"]') && !document.querySelector('[class*="userMessage_"]:not([data-pinned-line])'),
        60000, undefined, before);
      if (!fresh) throw new Error(`no new conversation opened: ${JSON.stringify(await tabs())}`);
      await fresh.locator('[contenteditable][role="textbox"]').first().click();
      await page.keyboard.type(TEXT);
      /* The Supervisor panel's header names the conversation in front. This one has a session id as soon as its first
         message goes, and that message in its transcript only a moment later; meanwhile the header must not show the id. */
      await exec('workbench.view.extension.claudeCodePlusSteward');
      const header = await frameWhere(() => /Managed by|Open a Claude Code conversation/.test(document.body ? document.body.innerText : ''), 30000);
      await fresh.locator('[contenteditable][role="textbox"]').first().click();
      await page.keyboard.press('Enter');
      const heads = [];
      for (const t0 = Date.now(); header && Date.now() - t0 < 10000;) {
        heads.push(await header.evaluate(() => { const w = document.querySelector('.head .who'); return w ? w.textContent.replace(/\s+/g, ' ').trim() : ''; }).catch(() => ''));
        await sleep(200);
      }
      const ids = heads.filter((h) => /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(h));
      check(!!header && heads.some((h) => /^Managed by /.test(h)) && !ids.length,
        'while the new conversation has no title yet, the Supervisor panel\'s header never shows its session id', { ids: [...new Set(ids)], heads: [...new Set(heads)] });
      await exec('workbench.action.closePanel').catch(() => {});
      const dir = path.join(profile.home, '.claude', 'projects', folderName(profile.folder));
      const id = await until(() => {
        try {
          const n = fs.readdirSync(dir).find((f) => f.endsWith('.jsonl') && !threads.some((t) => f === `${t.id}.jsonl`)
            && fs.readFileSync(path.join(dir, f), 'utf8').includes(TEXT));
          return n ? n.slice(0, -6) : null;
        } catch (_) { return null; }
      }, 30000, 500);
      if (!id) throw new Error('the first message was not written to a new transcript');
      const tab = await until(async () => (await claudeTabs()).find((x) => x.active && titled(x.label.replace(TRAILING_MARKS, ''), TEXT)), 30000, 500);
      check(!!tab && (await claudeTabs()).length === tabsBefore + 1, 'the new conversation\'s tab is titled with its first message', await claudeTabs());
      try {
        await exec('claude-vscode.editor.open', threads[0].id);
        await sleep(1000);
        await exec('workbench.view.extension.claudeCodePlusSteward');
        const panel = await frameWhere(() => /Managed by/.test(document.body ? document.body.innerText : ''), 30000);
        const nameIn = () => panel.evaluate((x) => { const a = document.querySelector(`a.name[data-open="${x}"]`); return a ? a.textContent : null; }, id).catch(() => null);
        const named = panel && await until(async () => { const n = await nameIn(); return n === TEXT && n; }, 60000, 1000);
        check(!!named, 'in the Supervisor panel it is listed under that first message rather than the name Claude Code made from the folder',
          { listed: panel ? await nameIn() : null, tab: tab && tab.label });
        if (named) await shot('steward-new-conversation');
        await exec('workbench.action.closePanel');
      } finally {
        await call(`const t = vscode.window.tabGroups.all.flatMap((g) => g.tabs).find((x) => x.input && x.input.viewType === ${JSON.stringify(PANEL_VIEW)} && x.label.startsWith(arg));
          if (t) await vscode.window.tabGroups.close(t); return true;`, TEXT.slice(0, 12));
        await exec('claude-vscode.editor.open', threads[0].id);
      }
    });

    /* Two Claude Code processes under VS Code's extension host for one conversation, as after a window went away while
       its extension host stayed: the conversation's own tab, and then its CLI started from the extension host the way
       the panel starts it (stream-json, entry point claude-vscode), idle. Clicking Stop the old process then stops the
       tab's process, the older one. A process is tied to its extension host through /proc, so on Linux only. */
    await step('a conversation run by two processes', async () => {
      if (process.platform !== 'linux') { note('a conversation\'s processes are tied to their extension host through /proc, so this runs on Linux only'); return; }
      const t = threads[1], front = threads[0];
      const of = (id) => liveRecords().filter((r) => r.sessionId === id);
      await call(`const t = vscode.window.tabGroups.all.flatMap((g) => g.tabs).find((x) => x.input && x.input.viewType === ${JSON.stringify(PANEL_VIEW)}
        && x.label && arg.startsWith(x.label.replace(/…$/, '')) && x.label.length >= 12); if (t) await vscode.window.tabGroups.close(t); return !!t;`, t.title);
      check(!!await until(() => !of(t.id).length, 30000, 500), 'with its tab closed, no process runs the conversation', of(t.id));
      /* Its tab first: Claude Code starts no process of its own for a conversation another process runs. */
      await exec('claude-vscode.editor.open', t.id);
      const own = await until(() => { const r = of(t.id); return r.length === 1 && r[0]; }, 60000, 500);
      let pid = 0;
      try {
        pid = await call(`const k = require('child_process').spawn(arg.bin, ['--output-format', 'stream-json', '--input-format', 'stream-json', '--verbose',
          '--resume', arg.id], { cwd: arg.cwd, env: arg.env, stdio: ['pipe', 'ignore', 'ignore'] });
          globalThis.__ccpTestSecond = k; return k.pid;`, { bin: claudeCli(), id: t.id, cwd: profile.folder,
          env: Object.assign(modelEnv(), { CLAUDE_CODE_ENTRYPOINT: 'claude-vscode' }) });
        const two = await until(() => of(t.id).some((r) => r.pid === pid) && of(t.id).length === 2 && of(t.id), 30000, 500);
        check(!!own && !!two, 'its tab runs the conversation, and so does a second CLI the test starts afterwards from the extension host, the way the panel starts one', of(t.id));
        const older = own ? own.pid : 0;
        await exec('claude-vscode.editor.open', front.id);
        /* Agent Plus's session list says it in the row's hover, from Claude Code's records of the two processes. */
        await showSl();
        const mark = async () => {
          await page.mouse.move(5, 880);
          await sleep(300);
          const other = threads.find((x) => x.id !== t.id);
          if (other) { await slRowAt(other).hover().catch(() => {}); await sleep(700); }
          await slRowAt(t).hover().catch(() => {});
          return until(async () => { const h = await slHoverText(); return h && h; }, 3000, 200);
        };
        const marked = await until(async () => { const h = await mark(); return /Open in 2 processes at once/.test(h || '') && h; }, 45000, 1000);
        check(!!marked, 'its row\'s hover in Agent Plus\'s session list says it is open in 2 processes at once', await mark());
        await page.mouse.move(5, 880);
        await exec('workbench.view.extension.claudeCodePlusSteward');
        const panel = await frameWhere(() => /Managed by/.test(document.body ? document.body.innerText : ''), 30000);
        const rowNow = () => panel.evaluate((id) => {
          const a = document.querySelector(`li.row a.name[data-open="${id}"]`), li = a && a.closest('li.row');
          const tw = li && li.querySelector('.twice'), stop = li && li.querySelector('[data-stop-old]');
          return li ? { twice: tw ? tw.textContent : null, stop: stop ? stop.textContent : null, title: stop ? stop.title : null } : null;
        }, t.id);
        const shown = panel && await until(async () => { const r = await rowNow(); return r && r.twice === '2 processes' && r && r.stop === 'Stop the old process' && r; }, 45000, 1000);
        check(!!shown && shown.title.startsWith(`Stops pid ${older}, `), 'its row in the Supervisor panel says 2 processes and offers Stop the old process, which names the older one, the tab\'s', shown || (panel && await rowNow()));
        await shot('steward-two-processes');
        if (shown) {
          await exec('notifications.clearAll');
          await panel.locator(`[data-stop-old="${t.id}"]`).first().click();
          const said = await until(async () => (await toasts()).find((x) => /^Stopped process \d+ of that conversation\./.test(x)) || '', 15000, 300);
          const gone = await until(() => !of(t.id).some((r) => r.pid === older) && of(t.id).length === 1, 20000, 300);
          check(said === `Stopped process ${older} of that conversation.` && !!gone, 'clicked, it stops the older process and says which, and the other runs on', { said, left: of(t.id) });
          /* The process left running is the one this test started the way the panel starts one. No window's panel shows
             it, so the conversation can leave the Supervisor panel altogether. */
          const cleared = await until(async () => { const r = await rowNow(), m = await mark(); return (!r || (!r.twice && !r.stop)) && !!m && !/processes at once/.test(m); }, 45000, 1000);
          check(!!cleared, 'and the marks go from the panel and the session list', { row: await rowNow(), list: await mark() });
        }
      } finally { await call('if (globalThis.__ccpTestSecond) globalThis.__ccpTestSecond.kill(); return true;').catch(() => {}); }
      await exec('workbench.action.closePanel');
    });

    /* In Focus view each message from another conversation has its own row, with a label and a bar, above the fold of
       its reply. */
    await step('a quiet reply to another conversation', async () => {
      const t = threads.find((x) => x.quietPeer);
      await exec('claude-vscode.editor.open', t.id);
      const conv = await conversation(t);
      if (!conv) throw new Error('the conversation did not open');
      const focus = conv.locator('[data-ccp-focus-btn]').first();
      const wasOn = await focus.getAttribute('data-ccp-fold') === 'folded';
      // Agent Plus's notice that the earlier turn finished sits over the panel's footer, and the pointer resting on it
      // keeps VS Code from hiding it.
      await exec('notifications.clearAll');
      if (!wasOn) await focus.click();
      /* innerText omits the generated label words. Include them when collecting peer labels and fold rows in display
         order from the first peer message. */
      const rows = () => conv.evaluate(() => {
        const first = document.querySelector('[data-ccp-peer]');
        if (!first) return null;
        let at = first;
        while (at.parentElement && !at.parentElement.querySelector(':scope > [data-testid="focus-fold-row"]')) at = at.parentElement;
        const said = (el) => { const c = el ? getComputedStyle(el, '::before').content : ''; return /^".*"$/.test(c) ? JSON.parse(c) : ''; };
        const out = [];
        for (let e = at; e; e = e.nextElementSibling) {
          const s = getComputedStyle(e), shown = s.display !== 'none' && e.getBoundingClientRect().height > 0;
          const peer = e.matches('[data-ccp-peer]') ? e : e.querySelector('[data-ccp-peer]');
          if (peer) {
            const head = peer.querySelector('[data-ccp-peer-head]'), name = peer.querySelector('[data-ccp-peer-name]'), ps = getComputedStyle(peer);
            out.push({ row: 'message', shown, kind: peer.getAttribute('data-ccp-peer'), colour: peer.getAttribute('data-ccp-peer-color') || '',
              label: said(head && head.querySelector('[data-ccp-peer-pre]')) + said(name) + said(head && head.querySelector('[data-ccp-peer-post]')),
              link: !!(name && name.hasAttribute('href')), bar: ps.borderLeftWidth + ' ' + ps.borderLeftColor });
          } else if (e.matches('[data-testid="focus-fold-row"]')) out.push({ row: 'fold', shown });
        }
        return out;
      });
      const colourOf = (v) => conv.evaluate((value) => { const p = document.createElement('span'); p.style.color = value; document.body.appendChild(p);
        const c = getComputedStyle(p).color; p.remove(); return c; }, v);
      const grey = '3px ' + await colourOf('var(--vscode-descriptionForeground)');
      const shape = (r) => (r || []).slice(0, 7).map((x) => (x.row === 'fold' ? `fold ${x.shown ? 'shown' : 'hidden'}` : `${x.kind} ${x.shown ? 'shown' : 'hidden'}: ${x.label}`));
      const want = ['session shown: Message from @Lead', 'fold shown', 'session shown: Message from @Release notes', 'fold shown',
        'session shown: Message from @Build bot', 'fold shown', 'fold hidden'];
      const seen = await until(async () => { const r = await rows(); return r && JSON.stringify(shape(r)) === JSON.stringify(want) ? r : null; }, 20000, 300);
      const visible = await conv.evaluate(() => (document.body.innerText || ''));
      // innerText of an element that is not drawn is all its text, so only replies on screen are read.
      const replies = await conv.evaluate(() => [...document.querySelectorAll('[data-testid="assistant-message"]')]
        .filter((m) => m.getClientRects().length).map((m) => (m.innerText || '').trim()).filter(Boolean));
      check(!!seen && seen.filter((x) => x.row === 'message').every((x) => x.bar === grey && !x.link) && replies.indexOf('-') === -1
        && !visible.includes('Supervisor notice from Claude Code Plus'),
        'with Focus view on, each message another conversation sent is a row of its own with a label naming it by its session name and a grey 3 pixel bar, '
          + 'followed by the fold of its tool call; the notice from Claude Code Plus answered with a dash stays folded and its fold is hidden, and no dash is shown',
        { rows: seen ? shape(seen) : shape(await rows()), bars: (seen || []).map((x) => x.bar), grey, replies, notice: visible.includes('Supervisor notice from Claude Code Plus') });
      const [lead, notes] = threads.filter((x) => !x.quietPeer);
      const P = require('./lib/fake-home').PEER_SENDERS;
      const list = [
        { sourceId: 'claude-code', label: 'Claude Code', sessionId: t.id, title: t.title, cwd: '', lastActiveAt: 1, supervisors: [lead.id] },
        { sourceId: 'claude-code', label: 'Claude Code', sessionId: lead.id, title: 'Lead', cwd: '', lastActiveAt: 1, procs: [[P[0].pid, P[0].start]] },
        { sourceId: 'claude-code', label: 'Claude Code', sessionId: notes.id, title: 'Release notes', cwd: '', lastActiveAt: 1, color: 'blue', procs: [[P[1].pid, P[1].start]] },
      ];
      /* The host can send its own list after this one, and the page then takes that instead, so this list is posted
         again until the page draws it. */
      const post = () => conv.evaluate((l) => window.postMessage({ type: 'from-extension', message: { type: 'ccp_conversations', rev: 987654, list: l } }, '*'), list).catch(() => {});
      const light = await conv.evaluate(() => document.body.classList.contains('vscode-light'));
      const purple = '3px ' + (light ? 'rgb(124, 58, 237)' : 'rgb(192, 132, 252)'), blue = '3px ' + await colourOf('var(--vscode-charts-blue)');
      const found = await until(async () => {
        const r = (await rows() || []).filter((x) => x.row === 'message');
        if (r.length === 3 && r[0].kind === 'supervisor' && r[1].colour === 'blue') return r;
        await post();
        return null;
      }, 15000, 300);
      check(!!found && found[0].label === 'Message from supervisor Lead · not from you' && found[0].bar === purple && found[0].link
        && found[1].label === 'Message from Release notes' && found[1].bar === blue && found[1].link
        && found[2].label === 'Message from @Build bot' && found[2].bar === grey && !found[2].link,
        'once the list names the senders, the messages are drawn again: the supervisor\'s says it is the supervisor\'s and not the user\'s with a purple bar, '
          + 'the other conversation\'s names it with a link and a bar in its title colour, and a sender not in the list keeps its session name and grey bar',
        { found: found || (await rows() || []).filter((x) => x.row === 'message'), purple, blue, grey });
      const stamps = await conv.evaluate(() => [...document.querySelectorAll('[data-ccp-peer] > [data-ccp-peer-head]')].map((h) => {
        const b = getComputedStyle(h, '::before');
        return { mark: (h.getAttribute('data-ccp-ts') || '').replace(/\u2060/g, ''),
          drawn: b.display !== 'none' && !/^(none|normal|""|'')$/.test(b.content) };
      })).catch(() => []);
      const secs = stamps.map((s) => { const m = /(\d\d):(\d\d):(\d\d)$/.exec(s.mark); return m ? (+m[1] * 60 + +m[2]) * 60 + +m[3] : NaN; });
      check(stamps.length === 3 && stamps.every((s) => new RegExp(`^${STAMP}$`).test(s.mark) && s.drawn)
          && secs.slice(1).every((s, i) => (s - secs[i] + 86400) % 86400 === 60),
        'each box\'s label is drawn with its message\'s time in front, and the three times are a minute apart', stamps);
      await call('if (typeof globalThis.__ccpConversationsAskHook === "function") globalThis.__ccpConversationsAskHook(); return true;').catch(() => {});
      /* The page judges that turn itself (src/page/27-quiet-reply.js) from the panel's list of messages, in which a
         tool's result is a message of its own; src/quiet-reply.js judges the transcript the same way. Earlier
         steps can add turns to this conversation, so the list is cut after the dash that ends the last turn of the
         demo and judged as if that turn were the last. */
      const judged = await conv.evaluate(() => {
        const send = document.querySelector('button[type="submit"][data-permission-mode]');
        const k = send && Object.keys(send).find((x) => x.startsWith('__reactFiber$'));
        for (let n = k ? send[k] : null, i = 0; n && i < 60; n = n.return, i++) {
          const s = n.memoizedProps && n.memoizedProps.session;
          if (!s || !s.agentMapAgents) continue;
          const sig = s.messages, all = (sig && (typeof sig.peek === 'function' ? sig.peek() : sig.value)) || [];
          const blocks = (m) => (Array.isArray(m.content) ? m.content.map((c) => (c && c.content) || {}) : []);
          const kinds = (m) => (Array.isArray(m.content) ? blocks(m).map((c) => c.type || '?').join('+') : typeof m.content);
          let end = all.length - 1;
          while (end >= 0 && !(all[end].type === 'assistant' && blocks(all[end]).some((c) => c.type === 'text' && String(c.text || '').trim() === '-'))) end--;
          const list = all.slice(0, end + 1), tail = [];
          for (let j = list.length - 1; j >= 0 && tail.length < 12; j--) {
            const m = list[j];
            tail.unshift(m.type + ':' + kinds(m));
            if (m.type === 'user' && kinds(m) !== 'tool_result') break;
          }
          return { quiet: end >= 0 && typeof window.__ccpQuietEnd === 'function' ? window.__ccpQuietEnd({ messages: { value: list } }) : null, tail,
            after: all.length - 1 - end };
        }
        return null;
      }).catch(() => null);
      check(!!judged && judged.quiet === true && judged.tail.some((x) => x === 'user:tool_result'),
        'the page judges the turn of a Bash call and then the dash to be quiet, with the call\'s result a separate message in the panel\'s list', judged);
      await shot('quiet-peer-reply');
      /* With Focus view off, the first reply after each box is drawn again, and its marks hold the turn's duration
         (75-turn-stats.js dur). */
      for (let i = 0; i < 3 && await focus.getAttribute('data-ccp-fold') !== 'open'; i++) {
        await focus.click();
        await until(async () => await focus.getAttribute('data-ccp-fold') === 'open', 3000, 200);
      }
      const tookAfter = () => conv.evaluate(() => {
        const replies = [...document.querySelectorAll('[data-testid="assistant-message"]')];
        return [...document.querySelectorAll('[data-ccp-peer]')].map((box) => {
          const r = replies.find((m) => box.compareDocumentPosition(m) & Node.DOCUMENT_POSITION_FOLLOWING);
          const marks = r ? [...r.querySelectorAll('[data-ccp-ts]')].map((e) => (e.getAttribute('data-ccp-ts') || '').replace(/\u2060/g, '')) : [];
          const d = marks.map((x) => /\s(\d+h\d+m|\d+m(?:\d+s)?|\d+s)(?:\s|$)/.exec(x)).find(Boolean);
          return d ? d[1] : null;
        });
      }).catch(() => []);
      const took = await until(async () => { const d = await tookAfter(); return d.length === 3 && d.every(Boolean) && d; }, 15000, 300);
      check(!!took && took.every((x) => /^\d+s$/.test(x) && parseInt(x, 10) < 60),
        'with Focus view off, the reply to each message from another conversation is timed from that message, in seconds, not from the one typed minutes before',
        took || await tookAfter());
      if (wasOn) await focus.click();
    });

    /* In the first conversation, where the earlier steps' turns left tool calls, which Focus view folds into rows. */
    await step('a fold opened by hand', async () => {
      /* Opened as this extension opens its tabs, as a full editor tab, which is how an earlier step may have it open. */
      await call('await vscode.commands.executeCommand("claude-vscode.editor.open", arg, undefined, undefined, undefined, true); return true;', tab0.id);
      const conv = await conversation(tab0);
      if (!conv) throw new Error('the conversation did not open');
      await exec('notifications.clearAll');
      const focus = conv.locator('[data-ccp-focus-btn]').first();
      const button = () => focus.evaluate((e) => ({ fold: e.getAttribute('data-ccp-fold'), label: e.getAttribute('aria-label') }));
      const wasOn = (await button()).fold !== 'open';
      /* The turns before may have left no tool call in this conversation, or left it far above the screen, where Claude
         Code does not draw it; a turn that runs a command puts one at the bottom. */
      const turns = model.turns();
      await conv.locator('[contenteditable][role="textbox"]').first().click();
      await page.keyboard.type(`Please ${ASK_TO_PAUSE}.`);
      await page.keyboard.press('Enter');
      // The model is asked twice in that turn: once for the command, once with its result.
      let asked = false;
      const ran = await until(async () => {
        if (model.turns() >= turns + 2) return true;
        if (!asked && await conv.evaluate((cmd) => /Allow this bash command\?/.test(document.body.innerText) && document.body.innerText.includes(cmd), PAUSE_RUN).catch(() => false)) {
          asked = true;
          note(`Claude Code asked before running ${PAUSE_RUN}, so it was allowed`);
          await conv.locator('button, [role="button"]').filter({ hasText: /^\s*1\s*Yes\s*$/ }).first().click({ timeout: 5000 }).catch(() => {});
        }
        return false;
      }, 60000, 500);
      if (!ran) throw new Error('the turn that runs a command did not finish');
      /* Focus view comes on, with every tool call folded, after the turn, so that what this step checks does not rest on
         Focus view lasting through a turn. A click turns Focus view on when it is off, and when it is on folds again a
         tool call opened by hand; a click on a page that has just opened can go unanswered. */
      let folded = false;
      for (let i = 0; i < 3 && !folded; i++) {
        if ((await button()).fold !== 'folded') await focus.click();
        folded = !!await until(async () => (await button()).fold === 'folded', 3000, 200);
      }
      if (!folded) throw new Error(`Focus view did not come on with every tool call folded: ${JSON.stringify(await button())}`);
      const row = conv.locator('[data-testid="focus-fold-row"][aria-expanded="false"]').filter({ visible: true }).last();
      const found = await until(async () => (await row.count()) > 0, 15000, 300);
      if (!found) throw new Error('the conversation shows no folded tool call in Focus view');
      await row.scrollIntoViewIfNeeded();
      const key = (await row.textContent()).trim();
      /* Found again by its text at each look, as Claude Code can draw the row anew. */
      const marked = conv.locator('[data-testid="focus-fold-row"]').filter({ visible: true }).filter({ hasText: key }).last();
      await marked.click();
      const opened = await until(async () => await marked.getAttribute('aria-expanded') === 'true' && (await button()).fold === 'opened' && await button(), 5000, 200);
      check(!!opened && opened.label === LABELS.focusOpened, 'in Focus view, the button shows the unfolded arrows once a tool call is opened by hand',
        { row: key, expanded: await marked.getAttribute('aria-expanded'), button: await button() });
      await shot('focus-fold-opened');
      await focus.click();
      const back = await until(async () => await marked.getAttribute('aria-expanded') === 'false' && (await button()).fold === 'folded' && await button(), 5000, 200);
      check(!!back && back.label === LABELS.focusOn, 'and pressing the button folds it again, with Focus view still on',
        { row: key, expanded: await marked.getAttribute('aria-expanded'), button: await button() });
      if (!wasOn) await focus.click();
    });

    const setLoad = (v) => call(`await vscode.workspace.getConfiguration('claudeCodePlus').update('loadRestoredTabs', arg, vscode.ConfigurationTarget.Global); return true;`, v);
    const loaded = (t) => conversation(t, 1000).then((f) => !!f, () => false);
    /*
     * Claude Code's page notes in its webview state (unfinishedOpen) that the opening of a conversation is unfinished,
     * from when it starts to load it until 3 s after it has loaded, and does not reopen a tab after a reload once two
     * opens in a row were left unfinished. The opens left unfinished in the pages of the window, read through this
     * extension's copy of acquireVsCodeApi, which hands out the page's one handle again (src/panel-load-watch.js).
     */
    const openUnfinished = () => Promise.all(page.frames().map((f) => f.evaluate(() => {
      const a = globalThis.acquireVsCodeApi;
      if (typeof a !== 'function' || !/api = orig\(\)/.test(String(a))) return null;
      const s = a().getState();
      return s && s.unfinishedOpen ? `${String(s.unfinishedOpen.sessionId).slice(-12)} x${s.unfinishedOpen.count}` : null;
    }).catch(() => null))).then((x) => x.filter(Boolean));
    /* Reloads the window once every page has finished opening its conversation, and returns once this extension is
       active again and `front`'s page has drawn its conversation. `before` runs as soon as the new extension host is
       up. Returns the helper's record of that host; its `at` is the time the host started. */
    const reloadAndWait = async (front, before) => {
      if (!await until(async () => !(await openUnfinished()).length, 30000, 300)) {
        note(`a page still had an open unfinished 30 s on, before a reload: ${(await openUnfinished()).join(', ')}`);
      }
      const host = await w.reload();
      if (before) await before();
      await until(async () => { const st = await patchState(); return st && st.active && st; }, 60000, 1000);
      await until(() => loaded(front), 60000, 1000);
      return host;
    };

    /* VS Code creates a restored tab's page only when the tab is first shown. With claudeCodePlus.loadRestoredTabs on, a
       reload loads the Claude Code tab behind the one in front without a click. */
    await step('restored tabs', async () => {
      const [front, behind] = threads;
      /* The reply with an image comes from the step 'images in a reply'; a run without that step asks for it here. */
      const pictured = (f) => f.evaluate((alt) => [...document.querySelectorAll('[data-testid="assistant-message"] img')]
        .some((x) => x.getAttribute('alt') === alt), IMAGE_ALT).catch(() => false);
      const shown = await conversation(front, 10000).catch(() => null);
      if (!shown || !await pictured(shown)) {
        await exec('claude-vscode.editor.open', front.id);
        const f = await conversation(front, 30000);
        if (!f) throw new Error('the conversation did not open to be asked for a picture');
        if (!(await askForPicture(f, front)).drawn) throw new Error('no reply drew the picture to be restored');
      }
      await exec('workbench.action.closeAllEditors');
      await exec('workbench.action.closeAuxiliaryBar');
      await exec('claude-vscode.editor.open', behind.id);
      await sleep(1500);
      await exec('claude-vscode.editor.open', front.id);
      await sleep(1500);
      await reloadAndWait(front);
      const reopened = await conversation(front, 5000).catch(() => null);
      const redrawn = reopened ? await until(() => reopened.evaluate((alt) => {
        const img = [...document.querySelectorAll('[data-testid="assistant-message"] img')].filter((x) => x.getAttribute('alt') === alt).pop();
        return img && img.complete && img.naturalWidth > 0 ? img.naturalWidth : null;
      }, IMAGE_ALT), 30000, 500) : null;
      check(redrawn === 8, 'after a reload, the image in a restored reply is drawn again',
        reopened ? await reopened.evaluate(() => { const m = [...document.querySelectorAll('[data-testid="assistant-message"]')]
          .find((x) => /red square|Here it is/.test(x.innerText)); return m ? m.innerText.slice(0, 400) : null; }) : 'the conversation did not reopen');
      await sleep(10000);
      const without = await loaded(behind);
      await setLoad(true);
      await reloadAndWait(front);
      const withIt = await until(() => loaded(behind), 60000, 1000);
      const inFront = await until(async () => { const t = (await claudeTabs()).find((x) => x.active); return t && titled(t.label, front.title) && t; }, 10000, 300)
        || (await claudeTabs()).find((t) => t.active);
      check(!without && !!withIt && !!inFront && titled(inFront.label, front.title),
        'a reload leaves a Claude Code tab behind another unloaded; with claudeCodePlus.loadRestoredTabs on it is loaded, and the tab in front stays in front',
        { without, withIt: !!withIt, tabs: await claudeTabs() });
      await shot('restored-tabs-loaded');
      await setLoad(undefined);
    });

    /* A conversation's tab that nobody touches, first the one in front as a reload restores it, then one opened by
       command: Agent Plus counts it open in this window within seconds of its page drawing the conversation. Claude
       Code Plus learns which conversation a panel holds when the host sets the tab's icon with the session the page
       reported (src/host.js). That can come after the list has made its pass for the tab's opening, so the change has
       the list read again (track in src/claude-source.js). Until then the list finds the conversation only through
       shows(), and its hover says the sidebar. */
    await step('a conversation tab nobody has touched', async () => {
      const openChip = () => sl.evaluate(() => { const c = document.querySelector('.sl-chip[data-chip="open"] .sl-chip-n'); return c ? Number(c.textContent) : null; }).catch(() => null);
      /* The hover of `t`'s row once it says where the conversation is. The list keeps the hover box it shows while the
         pointer stays on a row, so another row is hovered first each time. */
      const hoverSays = async (t) => {
        await page.mouse.move(5, 5);
        await slRowAt(threads.find((x) => x.id !== t.id)).hover();
        await sleep(800);
        await slRowAt(t).hover();
        const said = await until(async () => { const x = await slHoverText(); return x.includes(t.id) && /Open in /.test(x) && x; }, 3000, 200) || await slHoverText();
        await page.mouse.move(5, 5);
        return said;
      };
      const inTab = (said, t) => said.includes(t.id) && /Open in this window/.test(said) && !/in the sidebar/.test(said);
      /* From the moment `t`'s page has drawn it, how long until its row has the solid stripe, the Open count takes it in
         and its hover says it is open in this window, not in the sidebar; also the hover's last text. Nothing in the
         editor is touched: the list is in the side bar. */
      const counted = async (t) => {
        const drawn = await conversation(t, 60000);
        if (!drawn) throw new Error('the conversation did not draw in its tab');
        const at = Date.now();
        await showSl();
        let said = '', got = null;
        while (Date.now() - at < 10000) {
          const r = await slRow(t), n = await openChip();
          if (r && r.stripe === 'here' && n >= 1) {
            said = await hoverSays(t);
            if (inTab(said, t)) { got = { row: r, open: n }; break; }
          } else await sleep(250);
        }
        const ms = Date.now() - at;
        const front = (await claudeTabs()).find((x) => x.active);
        return { got, ms, said, front: front ? front.label : null, now: { row: await slRow(t), open: await openChip() } };
      };
      const good = (r) => !!r.got && r.ms <= 10000;
      await exec('workbench.action.closeAllEditors');
      await exec('workbench.action.closeAuxiliaryBar');
      await exec('claude-vscode.editor.open', tab0.id);
      if (!await conversation(tab0, 60000)) throw new Error('the conversation did not open');
      await reloadAndWait(tab0);
      const restored = await counted(tab0);
      check(good(restored) && titled(restored.front, tab0.title),
        'after a reload, the untouched tab in front is counted open in this window within 10 s of its page drawing: its row gets the solid stripe, the Open count includes it, and its hover says so',
        restored);
      await exec('workbench.action.closeAllEditors');
      await exec('claude-vscode.editor.open', tab0.id);
      const opened = await counted(tab0);
      check(good(opened) && titled(opened.front, tab0.title), 'and so is a tab opened by command and left untouched', opened);
      await shot('untouched-tab-counted');
      conv = await conversation(tab0, 30000) || conv;
    });

    /*
     * A reply's context share and cost, through a reload (src/reply-figures.js, src/page/77-kept-figures.js). Two turns
     * are run in the conversation, so that when the window reloads the first reply is frozen behind the second, which is
     * the newest. Every reply the page did not watch being written, such as those of the test's own transcript, still
     * shows no figures, and every reply kept shows exactly what its conversation's file holds.
     */
    await step('reply figures through a reload', async () => {
      const kept = path.join(profile.user, 'User', 'globalStorage', 'xnervwang.claude-code-plus', 'reply-figures', tab0.id + '.json');
      const keptRows = () => { try { return JSON.parse(fs.readFileSync(kept, 'utf8')).replies || []; } catch (_) { return []; } };
      const money = (usd) => 'cost ' + String.fromCharCode(36) + (usd < 1 ? usd.toFixed(3) : usd.toFixed(2));
      const label = (r) => [typeof r[1] === 'number' ? 'ctx ' + r[1] + '%' : '', typeof r[2] === 'number' && r[2] > 0 ? money(r[2]) : '']
        .filter(Boolean).join(' · ');
      const records = () => { try { return fs.readFileSync(transcriptOf(tab0), 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return {}; } }); } catch (_) { return []; } };
      /* The uuid of the first reply row after the message that says `text`. */
      const replyTo = (text) => {
        const recs = records(), at = recs.findIndex((r) => r.type === 'user' && JSON.stringify(r.message || '').includes(text));
        const reply = at < 0 ? null : recs.slice(at + 1).find((r) => r.type === 'assistant' && typeof r.uuid === 'string');
        return reply ? reply.uuid : null;
      };
      const sessions = path.join(profile.home, '.claude', 'sessions');
      const status = () => {
        let names = [];
        try { names = fs.readdirSync(sessions).filter((n) => n.endsWith('.json')); } catch (_) { return null; }
        for (const n of names) {
          try { const d = JSON.parse(fs.readFileSync(path.join(sessions, n), 'utf8')); if (d.sessionId === tab0.id) return d.status || null; } catch (_) { /* being written */ }
        }
        return null;
      };
      const onPage = (f) => f.evaluate(() => {
        /* The page keeps a stamp's parts together with no-break spaces and word joiners (35-marks.js breakable). */
        const joiner = String.fromCharCode(0x2060);
        const fiber = (el) => { for (const k in el) if (k.indexOf('__reactFiber') === 0) return el[k]; return null; };
        const messageOf = (el) => {
          for (let x = fiber(el), i = 0; x && i < 40; x = x.return, i++) {
            const p = x.memoizedProps;
            if (p && p.message && typeof p.message.timestamp === 'number') return p.message;
          }
          return null;
        };
        return [...document.querySelectorAll('[data-testid="assistant-message"]')].map((r) => {
          const first = r.querySelector('[data-ccp-ts]'), m = first ? messageOf(first) : null;
          const stamp = first ? first.getAttribute('data-ccp-ts').split(joiner).join('').split(String.fromCharCode(160)).join(' ') : '';
          const share = /ctx \d+%/.exec(stamp), cost = /cost [$][\d.]+/.exec(stamp);
          return { uuid: m && typeof m.uuid === 'string' ? m.uuid : '', figures: [share && share[0], cost && cost[0]].filter(Boolean).join(' · ') };
        }).filter((x) => x.uuid);
      }).catch(() => []);
      const shownFor = async (f, id) => ((await onPage(f)).find((x) => x.uuid === id) || {}).figures;
      const send = async (text) => {
        await conv.locator('[contenteditable][role="textbox"]').first().click();
        await page.keyboard.type(text);
        await page.keyboard.press('Enter');
      };
      /* What the page holds of its newest replies, for a note when one shows no figures: each one's uuid as Claude Code
         marks it, how many of its rows this extension stamped, and what each of its first rows is drawn from. */
      const repliesHeld = (f) => f.evaluate(() => {
        const fiber = (el) => { for (const k in el) if (k.indexOf('__reactFiber') === 0) return el[k]; return null; };
        const drawnFrom = (el) => {
          let block = null, message = null;
          for (let x = fiber(el), i = 0; x && i < 40 && !message; x = x.return, i++) {
            const p = x.memoizedProps;
            if (!p || typeof p !== 'object') continue;
            if (!block && p.content && typeof p.content === 'object' && p.content.content) block = p.content.content.type || '?';
            if (p.message && typeof p.message.timestamp === 'number') message = p.message;
          }
          return { block, uuid: message ? String(message.uuid || '') : null, type: message ? message.type : null };
        };
        const all = [...document.querySelectorAll('[data-testid="assistant-message"]')];
        return { replies: all.length, newest: all.slice(-3).map((r) => ({ bookmark: r.getAttribute('data-bookmark-uuid'),
          stamped: r.querySelectorAll('[data-ccp-ts]').length, rows: [...r.children].slice(0, 3).map(drawnFrom) })) };
      }).catch((e) => String(e).slice(0, 120));

      await exec('workbench.action.closeAllEditors');
      await exec('claude-vscode.editor.open', tab0.id);
      conv = await conversation(tab0, 60000);
      if (!conv) throw new Error('the conversation did not open');
      model.release();
      const asks = ['note the figures of this turn', 'and the figures of the next one'], ids = [];
      for (const text of asks) {
        const heldBefore = await repliesHeld(conv), sentAt = Date.now();
        await send(text);
        const id = await until(() => replyTo(text), 30000, 300);
        if (!id) throw new Error('no reply to "' + text + '" reached the transcript');
        if (!await until(() => status() === 'idle', 30000, 300)) note('the conversation was still ' + status() + ' 30 s after "' + text + '" was answered');
        ids.push(id);
        /* The next message waits until the reply shows its figures, as a reader's would. A turn of the fake model is over
           within a sweep or two, and a reply that was never the newest when a sweep ran shows no figures in any case.
           When the reply shows no figures, the note lists what the page held of its newest replies in the meantime. */
        const seen = [];
        const shows = await until(async () => {
          const held = await repliesHeld(conv), k = JSON.stringify(held);
          if (!seen.length || seen[seen.length - 1].k !== k) seen.push({ ms: Date.now() - sentAt, held, k });
          return /ctx \d+%/.test(await shownFor(conv, id) || '');
        }, 15000, 300);
        if (!shows) {
          note('the reply to "' + text + '" showed no figures within 15 s: ' + JSON.stringify({ id, kept: keptRows(), before: heldBefore,
            seen: seen.map((x) => ({ ms: x.ms, held: x.held })) }).slice(0, 4000));
        }
      }
      const [first, second] = ids;
      const written = await until(() => { const rows = keptRows(); return ids.every((id) => rows.some((r) => r[0] === id)) && rows; }, 15000, 300);
      const before = { first: await shownFor(conv, first), second: await shownFor(conv, second) };
      /* The fake model reports a price for every turn, so a reply with no cost means the page was not given it. */
      const priced = (f) => /ctx \d+%/.test(f || '') && /cost [$][\d.]+/.test(f || '');
      check(!!written && priced(before.first) && priced(before.second),
        'the figures of both replies are written to the conversation\'s file once their turns end, and both show them, a cost among them',
        { before, file: written ? written.filter((r) => ids.includes(r[0])) : keptRows() });
      const fileSays = (id) => { const r = (written || []).find((x) => x[0] === id); return r ? label(r) : null; };
      check(fileSays(first) === before.first && fileSays(second) === before.second, 'and the conversation\'s file holds exactly the figures they show',
        { before, file: { first: fileSays(first), second: fileSays(second) } });

      await reloadAndWait(tab0);
      conv = await conversation(tab0, 60000);
      if (!conv) throw new Error('the conversation did not draw after the reload');
      const after = await until(async () => {
        const a = { first: await shownFor(conv, first), second: await shownFor(conv, second) };
        return a.first === before.first && a.second === before.second && a;
      }, 30000, 500) || { first: await shownFor(conv, first), second: await shownFor(conv, second) };
      check(after.first === before.first, 'after a reload, a reply frozen behind a newer one still shows its figures', { before: before.first, after: after.first });
      /* The panel's own cost after the reload. The newest reply shows its kept figures instead. */
      const liveCost = await conv.evaluate(() => {
        const el = document.querySelector('[data-testid="assistant-message"]');
        let x = null;
        for (const k in el || {}) if (k.indexOf('__reactFiber') === 0) x = el[k];
        for (let i = 0; x && i < 80; x = x.return, i++) {
          const p = x.memoizedProps;
          if (p && p.session && p.session.usageData && p.session.usageData.value) return p.session.usageData.value.totalCost;
        }
        return null;
      }).catch(() => null);
      check(after.second === before.second, 'after the reload the newest reply shows its figures too, with its cost', { before: before.second, after: after.second, liveCost });
      if (liveCost !== 0) note('after the reload the panel\'s own cost was ' + liveCost + ', not 0, so the check of the newest reply cannot tell its kept cost from the panel\'s');
      const rows = keptRows(), shown = await onPage(conv);
      const strays = shown.filter((x) => { const r = rows.find((y) => y[0] === x.uuid); return (r ? label(r) : '') !== x.figures; });
      const unkept = shown.filter((x) => !rows.some((y) => y[0] === x.uuid));
      const ownFirst = records().find((r) => r.type === 'assistant' && typeof r.uuid === 'string');
      check(!strays.length && unkept.length > 0 && !!ownFirst && unkept.some((x) => x.uuid === ownFirst.uuid),
        'every reply shows exactly the figures kept for it, and a reply from before any were kept, the transcript\'s own, still shows none',
        { strays, unkept: unkept.length, ownFirst: ownFirst && ownFirst.uuid, replies: shown.length });
      await shot('reply-figures-after-reload');
    });

    /*
     * A model picked in a conversation stays with it (claudeCodePlus.rememberModelPerConversation, src/model-memory.js).
     * The test picks through the panel's own setModel, which is what the model picker calls. After the tab is closed
     * and opened, the panel picks it again, and a turn in another conversation still asks for that conversation's
     * model. With the setting off, the pick goes to the settings file, as in Claude Code without the extension.
     */
    await step('a model kept for its conversation', async () => {
      const keptFile = (id) => path.join(profile.user, 'User', 'globalStorage', 'xnervwang.claude-code-plus', 'models', id + '.json');
      const kept = (id) => { try { return JSON.parse(fs.readFileSync(keptFile(id), 'utf8')).model || null; } catch (_) { return null; } };
      const claudeSettings = path.join(profile.home, '.claude', 'settings.json');
      const settingsText = () => { try { return fs.readFileSync(claudeSettings, 'utf8'); } catch (_) { return null; } };
      const fileModel = () => { try { return JSON.parse(settingsText()).model; } catch (_) { return undefined; } };
      const setOn = (v) => call(`await vscode.workspace.getConfiguration('claudeCodePlus').update('rememberModelPerConversation', arg === null ? undefined : arg,
        vscode.ConfigurationTarget.Global); return true;`, v);
      const inSession = (f, what, arg) => f.evaluate(([w, a]) => {
        const send = document.querySelector('button[type="submit"][data-permission-mode]');
        const k = send && Object.keys(send).find((x) => x.startsWith('__reactFiber$'));
        for (let n = k ? send[k] : null, i = 0; n && i < 60; n = n.return, i++) {
          const s = n.memoizedProps && n.memoizedProps.session;
          if (!s || !s.agentMapAgents) continue;
          if (w === 'shown') return { shown: (s.modelSelection && s.modelSelection.value) || null, started: !!s.claudeChannelId };
          if (w === 'offered') {
            const c = s.claudeConfig && s.claudeConfig.value;
            return ((c && c.models) || []).filter((m) => m && typeof m.value === 'string')
              .map((m) => ({ value: m.value, resolved: typeof m.resolvedModel === 'string' ? m.resolvedModel : '' }));
          }
          if (w === 'pick') { const p = s.setModel({ value: a }); if (p && p.catch) p.catch(() => {}); return true; }
        }
        return null;
      }, [what, arg]).catch(() => null);
      const open = async (t) => {
        await exec('claude-vscode.editor.open', t.id);
        const f = await conversation(t, 60000);
        if (!f) throw new Error('the conversation "' + t.title + '" did not open');
        if (!await until(async () => { const s = await inSession(f, 'shown'); return !!(s && s.started); }, 30000, 300)) {
          throw new Error('the Claude process of "' + t.title + '" did not start');
        }
        return f;
      };
      const sessions = path.join(profile.home, '.claude', 'sessions');
      const statusOf = (id) => {
        let names = [];
        try { names = fs.readdirSync(sessions).filter((n) => n.endsWith('.json')); } catch (_) { return null; }
        for (const n of names) {
          try { const d = JSON.parse(fs.readFileSync(path.join(sessions, n), 'utf8')); if (d.sessionId === id) return d.status || null; } catch (_) { /* being written */ }
        }
        return null;
      };
      const asksFor = async (f, t, text) => {
        const from = model.seen.length;
        await f.locator('[contenteditable][role="textbox"]').first().click();
        await page.keyboard.type(text);
        await page.keyboard.press('Enter');
        const ask = await until(() => model.seen.slice(from).find((s) => s.method === 'POST' && s.stream && /\/v1\/messages(\?|$)/.test(s.url) && s.model), 30000, 300);
        if (!await until(() => statusOf(t.id) === 'idle', 30000, 300)) note('"' + t.title + '" was still ' + statusOf(t.id) + ' 30 s after "' + text + '"');
        return ask ? ask.model : null;
      };

      const other = threads[1];
      const fileBefore = settingsText(), modelBefore = fileModel();
      model.release();
      try {
        await exec('workbench.action.closeAllEditors');
        let f = await open(tab0);
        const before = await inSession(f, 'shown');
        const asked0 = await asksFor(f, tab0, 'which model answers before the pick');
        const offered = ((await inSession(f, 'offered')) || []).filter((o) => o.value !== 'default' && o.value !== (before && before.shown));
        /* Preferably one that resolves to a model other than the one just asked for, when the picker says what each
           resolves to. */
        const chosen = offered.find((o) => o.resolved && o.resolved !== asked0) || offered[0];
        if (!chosen) throw new Error('the picker offers no model other than ' + JSON.stringify(before && before.shown));
        const pick = chosen.value;
        await inSession(f, 'pick', pick);
        const keptNow = await until(() => kept(tab0.id) === pick, 15000, 300);
        check(!!keptNow && fileModel() === modelBefore, 'picking a model in a conversation keeps it for that conversation, and Claude Code\'s settings file keeps the model it had',
          { pick, kept: kept(tab0.id), settings: [modelBefore, fileModel()] });
        const asked1 = await asksFor(f, tab0, 'which model answers after the pick');
        check(!!asked1 && asked1 !== asked0, 'and the conversation\'s next turn asks for a different model than before the pick', { pick, asked0, asked1 });

        await exec('workbench.action.closeAllEditors');
        f = await open(tab0);
        const back = await until(async () => { const s = await inSession(f, 'shown'); return s && s.shown === pick && s; }, 20000, 300);
        const asked2 = await asksFor(f, tab0, 'which model answers after reopening');
        check(!!back && asked2 === asked1, 'closed and opened again, the conversation is shown with the model picked in it, and its next turn asks for that model',
          { shown: (await inSession(f, 'shown')), asked1, asked2 });
        await shot('model-kept-after-reopen');
        /* A pick followed at once by closing the tab: the page keeps it in the task that made it, not at its next
           sweep. */
        const quick = (offered.find((o) => o.value !== pick) || chosen).value;
        if (quick !== pick) {
          await inSession(f, 'pick', quick);
          await exec('workbench.action.closeAllEditors');
          f = await open(tab0);
          const again = await until(async () => { const s = await inSession(f, 'shown'); return s && s.shown === quick && s; }, 20000, 300);
          check(!!again && kept(tab0.id) === quick, 'a model picked right before the tab is closed is kept too, and the reopened conversation shows it',
            { quick, shown: await inSession(f, 'shown'), kept: kept(tab0.id) });
          /* What follows expects the conversation on the first pick. */
          await inSession(f, 'pick', pick);
          if (!await until(() => kept(tab0.id) === pick, 15000, 300)) note('the first pick was not kept again within 15 s: ' + JSON.stringify({ pick, kept: kept(tab0.id) }));
        } else note('the picker offers only one other model, so a pick the tab is closed on at once is not tried');

        /* A reload gives the conversation a new page, which asks for its model again. */
        await reloadAndWait(tab0);
        f = await conversation(tab0, 60000);
        if (!f) throw new Error('the conversation did not draw after the reload');
        if (!await until(async () => { const s = await inSession(f, 'shown'); return !!(s && s.started); }, 30000, 300)) note('after the reload the conversation\'s Claude process had not started 30 s on');
        const reloaded = await until(async () => { const s = await inSession(f, 'shown'); return s && s.shown === pick && s; }, 30000, 300);
        const asked4 = await asksFor(f, tab0, 'which model answers after a reload');
        check(!!reloaded && asked4 === asked1 && kept(tab0.id) === pick,
          'after a reload the conversation shows the model picked in it, its next turn requests that model, and its kept model is unchanged',
          { shown: await inSession(f, 'shown'), asked1, asked4, kept: kept(tab0.id) });

        const g = await open(other);
        const asked3 = await asksFor(g, other, 'which model answers in the other conversation');
        check(asked3 === asked0, 'another conversation\'s turn still asks for the model it had', { asked0, asked3, kept: kept(other.id) });

        await setOn(false);
        const pick2 = (offered.find((o) => o.value !== pick) || chosen).value;
        await inSession(g, 'pick', pick2);
        const written = await until(() => fileModel() === pick2, 15000, 300);
        check(!!written && kept(other.id) !== pick2, 'with the setting off, a pick goes to Claude Code\'s settings file and is not kept',
          { pick2, settings: fileModel(), kept: kept(other.id) });
      } finally {
        await setOn(null).catch(() => {});
        try { if (fileBefore === null) fs.rmSync(claudeSettings, { force: true }); else fs.writeFileSync(claudeSettings, fileBefore); } catch (_) { /* left as it is */ }
        for (const t of [tab0, other]) try { fs.rmSync(keptFile(t.id), { force: true }); } catch (_) { /* never written */ }
        await exec('workbench.action.closeAllEditors').catch(() => {});
        conv = await open(tab0).catch(() => null);
      }
    });

    /*
     * An effort level picked in a conversation stays with it (claudeCodePlus.rememberEffortPerConversation,
     * src/effort-memory.js). The effort menu calls the panel's setEffortLevel, and so does the test.
     * Two conversations get different levels, one of them Max when the model offers it. The transcript records the level
     * of every reply, and each reply must have its own conversation's level. Claude Code's settings file keeps the
     * levels it had. The test then closes and reopens the tab, and reloads the window.
     * With the setting off, a pick goes to the settings file, as in Claude Code without the extension.
     */
    await step('an effort level kept for its conversation', async () => {
      const keptFile = (id) => path.join(profile.user, 'User', 'globalStorage', 'xnervwang.claude-code-plus', 'effort-levels', id + '.json');
      const kept = (id) => { try { return JSON.parse(fs.readFileSync(keptFile(id), 'utf8')).effort || null; } catch (_) { return null; } };
      const claudeSettings = path.join(profile.home, '.claude', 'settings.json');
      const settingsText = () => { try { return fs.readFileSync(claudeSettings, 'utf8'); } catch (_) { return null; } };
      /* The effort levels the settings file holds: the top-level one and each model's. */
      const fileLevels = () => {
        let d = null;
        try { d = JSON.parse(settingsText()); } catch (_) { return '{}'; }
        const per = {};
        for (const [k, v] of Object.entries((d && d.modelSettings) || {})) if (v && v.effortLevel !== undefined) per[k] = v.effortLevel;
        return JSON.stringify({ effortLevel: d && d.effortLevel, models: per });
      };
      const setOn = (v) => call(`await vscode.workspace.getConfiguration('claudeCodePlus').update('rememberEffortPerConversation', arg === null ? undefined : arg,
        vscode.ConfigurationTarget.Global); return true;`, v);
      const inSession = (f, what, arg) => f.evaluate(([w, a]) => {
        const send = document.querySelector('button[type="submit"][data-permission-mode]');
        const k = send && Object.keys(send).find((x) => x.startsWith('__reactFiber$'));
        for (let n = k ? send[k] : null, i = 0; n && i < 60; n = n.return, i++) {
          const s = n.memoizedProps && n.memoizedProps.session;
          if (!s || !s.agentMapAgents) continue;
          if (w === 'shown') return { level: (s.effortLevel && s.effortLevel.value) || null, seeded: s.effortSeeded === true, started: !!s.claudeChannelId };
          if (w === 'levels') {
            const c = s.drawnClaudeConfig && s.drawnClaudeConfig.value, m = s.modelSelection && s.modelSelection.value;
            const o = ((c && c.models) || []).find((x) => x && x.value === m);
            return o ? { effort: o.supportsEffort === true, levels: Array.isArray(o.supportedEffortLevels) ? o.supportedEffortLevels : null } : null;
          }
          if (w === 'env') {
            const c = s.connection && s.connection.value, cfg = c && c.config && c.config.value;
            const eff = cfg && cfg.claudeSettings && cfg.claudeSettings.effective;
            return eff ? { keys: Object.keys(eff).sort(), env: eff.env ? Object.keys(eff.env).sort() : null } : null;
          }
          if (w === 'pick') { const p = s.setEffortLevel(a); if (p && p.catch) p.catch(() => {}); return true; }
        }
        return null;
      }, [what, arg]).catch(() => null);
      const shownLevel = async (f) => { const s = await inSession(f, 'shown'); return s && s.level; };
      const open = async (t) => {
        await exec('claude-vscode.editor.open', t.id);
        const f = await conversation(t, 60000);
        if (!f) throw new Error('the conversation "' + t.title + '" did not open');
        if (!await until(async () => { const s = await inSession(f, 'shown'); return !!(s && s.started && s.seeded); }, 30000, 300)) {
          throw new Error('the Claude process of "' + t.title + '" did not start, or the panel never learned its effort level');
        }
        return f;
      };
      const sessions = path.join(profile.home, '.claude', 'sessions');
      const statusOf = (id) => {
        let names = [];
        try { names = fs.readdirSync(sessions).filter((n) => n.endsWith('.json')); } catch (_) { return null; }
        for (const n of names) {
          try { const d = JSON.parse(fs.readFileSync(path.join(sessions, n), 'utf8')); if (d.sessionId === id) return d.status || null; } catch (_) { /* being written */ }
        }
        return null;
      };
      /* How many replies the transcript has, and the effort recorded on the last one. */
      const lastReply = (t) => {
        let rows = [];
        try { rows = fs.readFileSync(transcriptOf(t), 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return {}; } }); } catch (_) { rows = []; }
        const replies = rows.filter((r) => r.type === 'assistant' && !r.isSidechain);
        const last = replies[replies.length - 1];
        return { n: replies.length, effort: last ? (last.perTurnEffort || last.effort || null) : null };
      };
      /* Sends `text` and returns the turn's effort twice: from the reply in the transcript, and from the request the
         fake model received. */
      const asksWith = async (f, t, text) => {
        const from = model.seen.length, before = lastReply(t).n;
        await f.locator('[contenteditable][role="textbox"]').first().click();
        await page.keyboard.type(text);
        await page.keyboard.press('Enter');
        const ask = await until(() => model.seen.slice(from).find((s) => s.method === 'POST' && s.stream && /\/v1\/messages(\?|$)/.test(s.url) && s.model), 30000, 300);
        if (!await until(() => statusOf(t.id) === 'idle', 30000, 300)) note('"' + t.title + '" was still ' + statusOf(t.id) + ' 30 s after "' + text + '"');
        await until(() => lastReply(t).n > before, 10000, 300);
        return { transcript: lastReply(t).effort, request: ask ? ask.effort || null : null };
      };

      const other = threads[1];
      const fileBefore = settingsText(), levelsBefore = fileLevels();
      model.release();
      try {
        await exec('workbench.action.closeAllEditors');
        let f = await open(tab0);
        const start = await shownLevel(f);
        const offered = await inSession(f, 'levels');
        if (offered && offered.effort === false) throw new Error('the model the conversation shows has no effort levels');
        const levels = (offered && offered.levels) || ['low', 'medium', 'high'];
        note('effort levels offered: ' + JSON.stringify(levels) + ', shown at the start: ' + start + '; the panel\'s settings: ' + JSON.stringify(await inSession(f, 'env')));
        /* Max is the level most worth checking, since Claude Code's settings file never holds it; the lowest level for the
           other conversation. */
        const mine = levels.includes('max') ? 'max' : levels[levels.length - 1];
        const theirs = levels.find((l) => l !== mine && l !== start) || levels[0];
        if (mine === theirs) throw new Error('the model offers one effort level only: ' + JSON.stringify(levels));
        await inSession(f, 'pick', mine);
        const keptMine = await until(() => kept(tab0.id) === mine, 15000, 300);
        check(!!keptMine && fileLevels() === levelsBefore, 'picking an effort level in a conversation keeps it for that conversation, and Claude Code\'s settings file keeps the levels it had',
          { mine, kept: kept(tab0.id), settings: [levelsBefore, fileLevels()] });
        const asked1 = await asksWith(f, tab0, 'which effort answers after the pick');
        check(asked1.transcript === mine, 'and the conversation\'s next turn is asked with that level', { mine, asked1 });

        let g = await open(other);
        await inSession(g, 'pick', theirs);
        const keptTheirs = await until(() => kept(other.id) === theirs, 15000, 300);
        const asked2 = await asksWith(g, other, 'which effort answers in the other conversation');
        check(!!keptTheirs && asked2.transcript === theirs && fileLevels() === levelsBefore,
          'another conversation picks another level: it is kept for that conversation, its turn is asked with it, and the settings file still keeps its levels',
          { theirs, kept: kept(other.id), asked2, settings: [levelsBefore, fileLevels()] });

        f = await open(tab0);
        const asked3 = await asksWith(f, tab0, 'which effort answers after the other conversation picked');
        check(asked3.transcript === mine && await shownLevel(f) === mine,
          'the first conversation, whose process kept running, still shows and is asked with its own level after the other conversation picked another',
          { mine, asked3, shown: await shownLevel(f) });

        await exec('workbench.action.closeAllEditors');
        f = await open(tab0);
        const back = await until(async () => (await shownLevel(f)) === mine, 20000, 300);
        const asked4 = await asksWith(f, tab0, 'which effort answers after reopening');
        check(!!back && asked4.transcript === mine, 'closed and opened again, the conversation shows the level picked in it, and its next turn is asked with that level',
          { mine, shown: await shownLevel(f), asked4 });
        await shot('effort-kept-after-reopen');

        /* Both tabs open, the first in front, for the reload. */
        await exec('claude-vscode.editor.open', other.id);
        await sleep(1500);
        await exec('claude-vscode.editor.open', tab0.id);
        await sleep(1500);
        await reloadAndWait(tab0);
        f = await conversation(tab0, 60000);
        if (!f) throw new Error('the conversation did not draw after the reload');
        const reloaded = await until(async () => (await shownLevel(f)) === mine, 30000, 300);
        const asked5 = await asksWith(f, tab0, 'which effort answers after a reload');
        g = await open(other);
        const reloadedOther = await until(async () => (await shownLevel(g)) === theirs, 30000, 300);
        const asked6 = await asksWith(g, other, 'which effort answers in the other conversation after a reload');
        check(!!reloaded && !!reloadedOther && asked5.transcript === mine && asked6.transcript === theirs
          && kept(tab0.id) === mine && kept(other.id) === theirs,
          'after a reload each conversation shows its own level again, each one\'s next turn is asked with it, and the kept levels are unchanged',
          { mine, theirs, shown: [await shownLevel(f), await shownLevel(g)], asked5, asked6, kept: [kept(tab0.id), kept(other.id)] });

        await setOn(false);
        const written = levels.find((l) => l !== 'max' && l !== theirs && l !== mine) || levels.find((l) => l !== 'max' && l !== theirs);
        if (written) {
          await inSession(g, 'pick', written);
          const wrote = await until(() => fileLevels() !== levelsBefore, 15000, 300);
          check(!!wrote && kept(other.id) === theirs, 'with the setting off, a pick goes to Claude Code\'s settings file and is not kept',
            { written, settings: fileLevels(), kept: kept(other.id) });
        } else note('the model offers no level other than Max and the two already picked, so a pick with the setting off is not tried');
      } finally {
        await setOn(null).catch(() => {});
        try { if (fileBefore === null) fs.rmSync(claudeSettings, { force: true }); else fs.writeFileSync(claudeSettings, fileBefore); } catch (_) { /* left as it is */ }
        for (const t of [tab0, other]) try { fs.rmSync(keptFile(t.id), { force: true }); } catch (_) { /* never written */ }
        await exec('workbench.action.closeAllEditors').catch(() => {});
        conv = await open(tab0).catch(() => null);
      }
    });

    /*
     * The user asks a supervisor, in its own conversation, to switch the model of a conversation it leads
     * (steward-relay.py --model, src/relay.js, src/model-file.js). The supervisor's request names the user's message
     * with --said-at. The extension keeps the requested model even when the led conversation's tab is closed, in which
     * case the window shows a notice naming the supervisor when that conversation reopens.
     */
    await step('a supervisor changing a conversation\'s model', async () => {
      const { modelBy: sup, modelFor: led } = LIST_THREADS;
      fakeHome.writeThreads(profile.home, profile.folder, [sup, led]);
      const dataDir = path.join(profile.home, '.claude', 'plugins', 'data', DATA_NAME);
      const st = require('../../src/stewards');
      st.setManaged(sup.id, [led.id], { [led.id]: led.title }, { dir: dataDir, title: sup.title });
      const supT = Object.assign({ folder: profile.folder }, sup);
      const recordFile = path.join(dataDir, `${led.id}.model.json`), noticeFile = path.join(dataDir, `${led.id}.model-notice.json`);
      const record = () => { try { return JSON.parse(fs.readFileSync(recordFile, 'utf8')); } catch (_) { return null; } };
      const keptFile = path.join(profile.user, 'User', 'globalStorage', 'xnervwang.claude-code-plus', 'models', led.id + '.json');
      const kept = () => { try { return JSON.parse(fs.readFileSync(keptFile, 'utf8')).model || null; } catch (_) { return null; } };
      const tabOf = (t) => async () => (await claudeTabs()).find((x) => titled(String(x.label || '').replace(TRAILING_MARKS, ''), t.title));
      /* The model the conversation's picker shows, and whether its Claude process has started. */
      const shown = (f) => f.evaluate(() => {
        const send = document.querySelector('button[type="submit"][data-permission-mode]');
        const k = send && Object.keys(send).find((x) => x.startsWith('__reactFiber$'));
        for (let n = k ? send[k] : null, i = 0; n && i < 60; n = n.return, i++) {
          const s = n.memoizedProps && n.memoizedProps.session;
          if (s && s.agentMapAgents) return { model: (s.modelSelection && s.modelSelection.value) || '', started: !!s.claudeChannelId };
        }
        return null;
      }).catch(() => null);
      const noticeOf = async () => (await toasts()).find((x) => x.includes(`changed the model of "${led.title}"`)) || null;
      const openLed = async () => {
        await openTab(led.id);
        if (!await until(tabOf(led), 30000, 500)) throw new Error(`"${led.title}" did not open in a tab`);
        const f = await conversation(led, 60000);
        if (!f) throw new Error(`"${led.title}" did not load in its tab`);
        if (!await until(async () => { const s = await shown(f); return !!(s && s.started); }, 30000, 300)) throw new Error(`the Claude process of "${led.title}" did not start`);
        return f;
      };
      try {
        await openTab(sup.id);
        if (!await until(tabOf(sup), 30000, 500)) throw new Error('the supervisor conversation did not open in a tab');
        if (!await conversation(sup, 60000)) throw new Error('the supervisor conversation did not load in its tab');
        let f = await openLed();
        const rec = await until(() => { const r = record(); return r && Array.isArray(r.choices) && r.choices.length > 1 && r; }, 30000, 500);
        const was = await shown(f);
        check(!!rec && rec.format === 1 && rec.agent === 'claude-code' && rec.model === ((was && was.model) || '') && typeof rec.label === 'string'
          && rec.choices.every((c) => typeof c.model === 'string' && typeof c.label === 'string' && Array.isArray(c.efforts)),
        'an open conversation writes its model file beside its work plan: the model its picker shows, with its name and effort, and the models the picker offers', { rec, was });
        if (!rec) return;
        const others = rec.choices.filter((c) => c.model !== 'default' && c.model !== rec.model);
        if (others.length < 2) throw new Error(`the picker offers fewer than two other models: ${JSON.stringify(rec.choices)}`);
        const [one, two] = others;
        /* Before the supervisor asks, the kept model is the one the conversation showed when it first opened. */
        const keptBefore = kept();

        const bare = await sv.run(supT, ['--model', led.id, one.model]);
        check(bare.startsWith('Not done: ') && kept() === keptBefore, 'a model change without --said-at naming the user\'s message is refused, and the kept model does not change',
          { bare, kept: [keptBefore, kept()] });
        const at = sv.says(supT, `Switch "${led.title}" to ${one.label}.`);
        const unknown = await sv.run(supT, ['--model', led.id, 'no-such-model', '--said-at', String(at)]);
        check(unknown.startsWith('Not done: ') && unknown.includes(one.label) && kept() === keptBefore, 'a model the conversation\'s picker does not offer is refused, and the refusal lists the ones it does offer',
          { unknown, kept: [keptBefore, kept()] });
        const set = await sv.run(supT, ['--model', led.id, one.model, '--said-at', String(at)]);
        const now = await until(async () => { const s = await shown(f); return s && s.model === one.model && s; }, 15000, 300);
        const notice = await until(noticeOf, 10000, 300);
        const after = record();
        check(set.startsWith('Set: ') && !!now && kept() === one.model && !!after && after.model === one.model && !!after.change
          && after.change.by === sup.id && after.change.from.model === rec.model && !!notice && notice.includes(`"${sup.title}"`),
        'with the user\'s message named, the change is carried out: the conversation\'s picker shows the new model, the model is kept for that conversation, '
          + 'its model file records which supervisor changed it and from which model, and a notice in the window names that supervisor', { set, now, kept: kept(), after, notice });
        await shot('supervisor-model');
        const again = await sv.run(supT, ['--model', led.id, one.model, '--said-at', String(at)]);
        check(/already\.$|^Already: /m.test(again), 'asking again for the current model changes nothing, and the answer says it is in use already', again);

        await exec('notifications.clearAll').catch(() => {});
        const closed = await closeTabTitled(led.title);
        if (!closed || !await until(async () => !(await tabOf(led)()), 10000, 300)) throw new Error(`the tab of "${led.title}" did not close`);
        const at2 = sv.says(supT, `Now switch it to ${two.label}.`);
        const later = await sv.run(supT, ['--model', led.id, two.model, '--said-at', String(at2)]);
        const waits = fs.existsSync(noticeFile);
        check(later.startsWith('Set: ') && kept() === two.model && waits && !await noticeOf(),
          'with the conversation\'s tab closed, the change is kept for it and its notice is saved for later', { later, kept: kept(), waits });
        f = await openLed();
        const reopened = await until(async () => { const s = await shown(f); return s && s.model === two.model && s; }, 20000, 300);
        const shownLate = await until(noticeOf, 15000, 300);
        check(!!reopened && !!shownLate && !fs.existsSync(noticeFile), 'once the conversation is opened again, it uses that model and the notice appears', { reopened, notice: shownLate });
      } finally {
        st.setManaged(sup.id, [], {}, { dir: dataDir });
        for (const file of [keptFile, noticeFile]) try { fs.rmSync(file, { force: true }); } catch (_) { /* never written */ }
        await exec('notifications.clearAll').catch(() => {});
        /* The steps after this one count the tabs open here. */
        for (const t of [sup, led]) {
          if (!await tabOf(t)()) continue;
          const closed = await closeTabTitled(t.title);
          check(closed && !!await until(async () => !(await tabOf(t)()), 10000, 300), `the tab of "${t.title}" is closed again`, await claudeTabs());
        }
      }
    });

    /*
     * A record the test keeps in the extension host from the moment watchHost() is called: each change of the window's
     * tabs (each group's labels, the tab in front starred), each change of the set of conversations Claude Code's host
     * marks unread, which it sends with the open conversations, and each change of the set whose state the host has,
     * which a page reports as it loads. watchHost() runs right after a reload, before claudeCodePlus.loadRestoredTabs
     * can run, which is 8 s after this extension starts at the earliest.
     */
    const watchHost = () => call(`
      const w = globalThis.__ccpTestWatch = { t0: Date.now(), tabs: [], unread: [], states: [] };
      const snap = () => vscode.window.tabGroups.all.map((g) => g.tabs.map((t) => (t.isActive ? '*' : '') + t.label).join(' | ')).join(' || ');
      const note = (list, v) => { const k = JSON.stringify(v); if (!list.length || list[list.length - 1].k !== k) list.push({ ms: Date.now() - w.t0, v, k }); };
      note(w.tabs, snap());
      vscode.window.tabGroups.onDidChangeTabs(() => note(w.tabs, snap()));
      const wrap = () => {
        const own = globalThis.__ccpStatesHook;
        if (typeof own !== 'function') return false;
        if (own.ccpTest) return true;
        const hook = (...a) => {
          note(w.unread, (Array.isArray(a[3]) ? a[3] : []).slice().sort());
          note(w.states, (Array.isArray(a[0]) ? a[0] : []).map((s) => s && s.sessionId).filter(Boolean).sort());
          return own(...a);
        };
        hook.ccpTest = true;
        globalThis.__ccpStatesHook = hook;
        return true;
      };
      const timer = setInterval(() => { if (wrap()) clearInterval(timer); }, 20);
      return true;`);
    const watched = () => call('const w = globalThis.__ccpTestWatch; return w ? { tabs: w.tabs.map((x) => [x.ms, x.v]), unread: w.unread.map((x) => [x.ms, x.v]),'
      + ' states: w.states.map((x) => [x.ms, x.v]), holds: w.holds || null, loaded: w.loaded === undefined ? null : w.loaded } : null;');
    /*
     * Whether a background tab's unread mark survives the moment claudeCodePlus.loadRestoredTabs shows it depends on
     * whether its page reports its conversation within that moment, which differs from machine to machine. Called right
     * after a reload, with watchHost(): in the new extension host Claude Code Plus's loader then keeps each tab in front
     * until Claude Code has dropped a mark, up to 15 s, so the clear always happens. Each hold, and when the loader
     * finished, go into watchHost()'s record. Nothing else in the window is changed, and the next reload undoes it.
     */
    const holdInFront = () => call(`
      const path = require('path'), fs = require('fs');
      const w = globalThis.__ccpTestWatch;
      const mine = vscode.extensions.getExtension('xnervwang.claude-code-plus');
      if (!w || !mine) throw new Error('no record kept, or Claude Code Plus is not installed');
      const file = path.join(mine.extensionPath, 'src', 'load-tabs.js');
      const same = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);
      const marks = () => (w.unread.length ? w.unread[w.unread.length - 1].v.length : 0);
      w.holds = [];
      const wrap = () => {
        let real = file;
        try { real = fs.realpathSync(file); } catch (_) { /* not there */ }
        const key = Object.keys(require.cache).find((k) => same(k, file) || same(k, real));
        if (!key) return false;
        const mod = require.cache[key].exports, own = mod.loadAll;
        mod.loadAll = (o) => own({ ...o, sleep: async (ms) => {
          const t0 = Date.now(), had = marks();
          await o.sleep(ms);
          while (marks() >= had && Date.now() - t0 < 15000) await o.sleep(20);
          w.holds.push({ ms: t0 - w.t0, held: Date.now() - t0, cleared: marks() < had });
        } }).finally(() => { w.loaded = Date.now() - w.t0; });
        return true;
      };
      const timer = setInterval(() => { if (wrap()) clearInterval(timer); }, 20);
      return true;`);
    /* The tabs in front in each entry of the tab record, by label without the envelope. */
    const frontsIn = (rec) => rec.map(([, v]) => v.split(/ \|{1,2} /).filter((s) => s.startsWith('*')).map((s) => s.slice(1).replace(ENVELOPE, '')));
    /* Whether the tab record has each tab of `behind` come to the front at some point, and `front` back in front after
       the last of them. */
    const eachShownThenBack = (rec, behind, front) => {
      const fronts = frontsIn(rec);
      const at = (t) => fronts.map((f, i) => (f.some((l) => titled(l, t.title)) ? i : -1)).filter((i) => i >= 0);
      const last = Math.max(...behind.map((t) => { const i = at(t); return i.length ? i[i.length - 1] : Infinity; }));
      return Number.isFinite(last) && at(front).some((i) => i > last);
    };
    /* The conversations Claude Code's host marks unread now. */
    const hostUnread = () => call(`
      const own = globalThis.__ccpStatesHook, send = globalThis.__ccpSendSessionStates;
      if (typeof own !== 'function' || typeof send !== 'function') return null;
      let got = null;
      globalThis.__ccpStatesHook = (...a) => { if (got === null) got = Array.isArray(a[3]) ? a[3].slice() : []; return own(...a); };
      try { send(); } finally { globalThis.__ccpStatesHook = own; }
      return got;`);
    /* Where `t` shows its envelope: after its tab's title, on its row in Agent Plus's session list, and among the host's
       unread marks (`unread`). */
    const envelopesOf = async (t, unread) => {
      const tab = (await claudeTabs()).find((x) => titled(x.label.replace(ENVELOPE, ''), t.title));
      const p = await rowParts(t);
      return { title: t.title.slice(0, 24), tab: !!tab && tab.label.endsWith(ENVELOPE), row: !!p && p.unread,
        host: Array.isArray(unread) && unread.includes(t.id), label: tab ? tab.label : null };
    };
    const everywhere = (e) => e.tab && e.row && e.host;
    const envelopesNow = async (ts) => { const u = await hostUnread(); return Promise.all(ts.map((t) => envelopesOf(t, u))); };

    /*
     * Claude Code clears a conversation's unread mark when its page reports the conversation while its tab is in front,
     * and claudeCodePlus.loadRestoredTabs shows each background tab for a moment. A conversation whose reply was not
     * read when the window reloaded must still have its envelope in every place envelopesOf checks once the tabs have
     * been loaded, even when each page reported while its tab was in front (holdInFront).
     */
    await step('restored tabs keep their envelopes', async () => {
      const [front, ...behind] = tabThreads();
      await setLoad(undefined);
      await exec('workbench.action.closeAllEditors');
      await exec('workbench.action.closeAuxiliaryBar');
      for (const t of [...behind, front]) {
        await openTab(t.id);
        const open = await until(async () => (await claudeTabs()).find((x) => x.active && titled(x.label.replace(ENVELOPE, ''), t.title)), 30000, 300);
        if (!open) throw new Error(`"${t.title}" did not open in a tab`);
      }
      const groups = (await tabs()).filter((g) => g.tabs.some((x) => x.view === PANEL_VIEW));
      check(groups.length === 1, 'the conversations share one editor group, the last opened in front', await tabs());
      /* Marking waits for these pages to finish loading, for the reason given at slPick. */
      const opening = async () => (await openUnfinished()).filter((x) => [front, ...behind].some((t) => x.startsWith(t.id.slice(-12))));
      if (!await until(async () => !(await opening()).length && await loaded(front), 30000, 500)) {
        note(`the pages of these conversations had not finished loading in 30 s: still opening ${JSON.stringify(await opening())}, `
          + `and the page in front ${await loaded(front) ? 'had' : 'had not'} drawn its conversation`);
      }
      /* Each conversation behind is marked unread in turn from its row in Agent Plus's session list. Agent Plus records
         the mark and passes it to this extension (noteSeen), which sets the host's own; the next conversation is marked
         only once the host holds this one's mark. */
      const marks = [];
      await showSl();
      /* A row Agent Plus already counts as unread, because it never saw the reply on screen, offers Mark as Read instead,
         so it is marked read first. */
      const tries = (n) => (n > 1 ? `, at right-click ${n}` : '');
      const markUnread = async (t) => {
        try { return `marked${tries(await slPick(t, 'Mark as Unread'))}`; } catch (e) { if (!/Mark as Read/.test(String((e && e.message) || e))) throw e; }
        await page.keyboard.press('Escape');
        await slPick(t, 'Mark as Read');
        await sleep(500);
        return `marked, after marking it read${tries(await slPick(t, 'Mark as Unread'))}`;
      };
      for (const t of behind) {
        let said;
        try { said = await markUnread(t); } catch (e) { said = failure(e); }
        const held = await until(async () => { const u = await hostUnread(); return Array.isArray(u) && u.includes(t.id) && u; }, 10000, 300);
        marks.push({ id: t.id.slice(-2), said, held: held || await hostUnread() });
      }
      const marked = await until(async () => { const e = await envelopesNow(behind); return e.every(everywhere) && e; }, 20000, 500);
      /* Where the mark stopped: focus.seen holds the conversations this extension was told were seen or unseen, and
         focus.unread and focus.panels the host's marks and panels. */
      const lostAt = marked ? null : {
        focus: await call('return typeof globalThis.__ccpFocusState === "function" ? globalThis.__ccpFocusState() : null;').catch(() => null),
        patched: await patchState().catch(() => null), labels: (await claudeTabs()).map((x) => x.label) };
      if (lostAt) { await shot('restored-tabs-marks-missing'); await savePages('restored tabs keep their envelopes, the marks missing'); }
      check(!!marked, 'the conversation behind the one in front, marked unread, shows the envelope on its tab, its row and in the host\'s marks',
        { now: marked || await envelopesNow(behind), marks, ...(lostAt ? { lostAt } : {}) });

      /* First, without the setting, what a reload alone keeps, for comparison. */
      await reloadAndWait(front);
      await showSl();
      const kept = await until(async () => { const e = await envelopesNow(behind); return e.every(everywhere) && e; }, 30000, 500);
      check(!!kept, 'after a reload with claudeCodePlus.loadRestoredTabs off, each background tab, its rows and the host\'s marks still have the envelope',
        kept || await envelopesNow(behind));

      await setLoad(true);
      await reloadAndWait(front, async () => { await watchHost(); await holdInFront(); });
      const ran = await until(async () => {
        const r = await watched();
        return r && r.loaded !== null && eachShownThenBack(r.tabs, behind, front) && r;
      }, 90000, 500);
      const pages = ran ? await until(async () => (await Promise.all(behind.map(loaded))).every(Boolean), 60000, 1000) : false;
      check(!!ran && !!pages && ran.holds.length === behind.length,
        'with claudeCodePlus.loadRestoredTabs on, the reload brings each background tab to the front once and holds it there, then brings the front tab back, and both pages load',
        { pages, record: (await watched()) || 'no record' });
      if (ran && ran.holds.some((h) => !h.cleared)) note(`a tab held in front lost no mark in 15 s, so this run does not show what the loading clears: ${JSON.stringify(ran.holds)}`);
      await showSl();
      /* The marks have to come back once the loader has finished, and then stay, while the pages go on reporting. Agent
         Plus's rows keep theirs too: a tab the loader holds in front for a moment is not seen, and each row says unseen
         while the host holds its mark. */
      const back = pages ? await until(async () => { const e = await envelopesNow(behind); return e.every(everywhere) && e; }, 10000, 500) : null;
      const lost = back ? await until(async () => { const e = await envelopesNow(behind); return e.some((x) => !everywhere(x)) && e; }, 15000, 500) : null;
      const after = lost || back || await envelopesNow(behind);
      const inFront = (await claudeTabs()).find((t) => t.active);
      const rec = await watched();
      check(!!back && !lost, 'and once it has finished, each background tab, its rows and the host\'s marks have the envelope, and keep it', { after, record: rec });
      /* Kept in the output either way: when each tab was in front, the host's marks over the same time, each hold and
         when the loader finished. */
      if (rec) console.log(`        fronts: ${JSON.stringify(rec.tabs.map(([ms], i) => [ms, frontsIn(rec.tabs)[i].map((l) => l.slice(0, 12))]))}`
        + `\n        unread: ${JSON.stringify(rec.unread.map(([ms, ids]) => [ms, ids.map((id) => id.slice(-2))]))}`
        + `\n        states: ${JSON.stringify(rec.states.map(([ms, ids]) => [ms, ids.map((id) => id.slice(-2))]))}`
        + `\n        holds: ${JSON.stringify(rec.holds)}, loader finished at ${rec.loaded} ms`);
      check(!!inFront && titled(inFront.label.replace(ENVELOPE, ''), front.title), 'and the tab that was in front before the reload comes back to the front', await claudeTabs());
      await shot('restored-tabs-envelopes');
      for (const t of behind) await call('return globalThis.__ccpSetUnread(arg, false);', t.id);
      await setLoad(undefined);
    });

    /*
     * A restored tab whose page VS Code builds only when it is clicked, long after the reload: its conversation loads and
     * takes a message. With claudeCodePlus.loadRestoredTabs off, so nothing shows the tab before the click.
     */
    await step('a restored tab opened late', async () => {
      const [front, late] = threads;
      const LATE_MS = 45000;
      await setLoad(undefined);
      await exec('workbench.action.closeAllEditors');
      for (const t of [late, front]) {
        await exec('claude-vscode.editor.open', t.id);
        const open = await until(async () => (await claudeTabs()).find((x) => x.active && titled(x.label.replace(ENVELOPE, ''), t.title)), 30000, 300);
        if (!open) throw new Error(`"${t.title}" did not open in a tab`);
      }
      const host = await reloadAndWait(front, watchHost);
      const notYet = !(await loaded(late));
      await sleep(Math.max(0, host.at + LATE_MS - Date.now()));
      const rec = await watched();
      const neverShown = !!rec && !frontsIn(rec.tabs).some((f) => f.some((l) => titled(l, late.title)));
      check(notYet && neverShown, `the background tab has not been shown or loaded ${LATE_MS / 1000} s after the reload`, { notYet, record: rec });
      await exec('notifications.clearAll');
      const label = ((await claudeTabs()).find((x) => titled(x.label.replace(ENVELOPE, ''), late.title)) || {}).label;
      if (!label) throw new Error(`"${late.title}" has no tab`);
      const clicked = Date.now();
      await page.locator('.tabs-container .tab').filter({ hasText: label.slice(0, 16) }).first().click();
      const frame = await conversation(late, 60000);
      const loadMs = frame ? Date.now() - clicked : null;
      const seen = frame ? null : await Promise.all(page.frames().map((f) => f.evaluate(() => (document.body && document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 200)).catch(() => '')))
        .then((x) => x.filter(Boolean));
      check(!!frame, `clicked ${Math.round((clicked - host.at) / 1000)} s after the reload, its conversation loads`, frame ? { loadMs } : { shown: seen });
      if (!frame) { await shot('restored-tab-late-error'); return; }
      const turns = model.turns();
      const replies = () => frame.evaluate(() => document.querySelectorAll('[data-testid="assistant-message"]').length);
      const before = await replies();
      await frame.locator('[contenteditable][role="textbox"]').first().click();
      await page.keyboard.type('Check the export once more.');
      await page.keyboard.press('Enter');
      const reached = await until(() => model.turns() > turns, 30000, 300);
      const answered = reached ? await until(async () => (await replies()) > before && await frame.evaluate(() => {
        const m = [...document.querySelectorAll('[data-testid="assistant-message"]')].pop();
        return !!m && /Done\. The retry delay is set in config\/sync\.yml\./.test(m.innerText);
      }), 30000, 500) : false;
      check(!!reached && !!answered, 'and it takes a message: the message reaches the fake model and its reply is drawn',
        { reached: !!reached, answered: !!answered, seen: model.seen.slice(-2) });
      await shot('restored-tab-late');
    });

    /* Each Claude Code page of the window: whether its webview state still marks the opening of its conversation
       unfinished, whether it says it did not reopen a conversation, and its text. */
    const pageStates = () => Promise.all(page.frames().map((f) => f.evaluate(() => {
      const a = globalThis.acquireVsCodeApi;
      if (typeof a !== 'function' || !/api = orig\(\)/.test(String(a))) return null;
      const s = a().getState() || {}, text = document.body ? document.body.textContent : '';
      return { open: s.unfinishedOpen || null, skipped: /was not reopened/.test(text), hidden: document.visibilityState === 'hidden', text };
    }).catch(() => null))).then((x) => x.filter(Boolean));
    const stateOf = (states, t) => states.find((s) => s.text.includes(t.turns[0][0]) || (s.skipped && s.text.includes(t.title)));
    const pageSummary = (states, ts) => ts.map((t) => {
      const s = stateOf(states, t);
      return { title: t.title.slice(0, 16), page: !!s, skipped: !!s && s.skipped, hidden: !!s && s.hidden,
        open: s && s.open ? `${s.open.sessionId.slice(-2)} x${s.open.count}` : null };
    });

    /*
     * Claude Code's page treats opening a conversation as unfinished until 3 s after it has loaded, waiting for two
     * frames first when the page is in sight, and does not reopen a tab once two opens in a row were left unfinished.
     * claudeCodePlus.loadRestoredTabs shows each background tab for a moment, so through reload after reload each tab
     * must still open its conversation.
     */
    await step('restored tabs through three reloads', async () => {
      const [front, ...behind] = tabThreads();
      await setLoad(true);
      await exec('workbench.action.closeAllEditors');
      for (const t of [...behind, front]) {
        await openTab(t.id);
        const open = await until(async () => (await claudeTabs()).find((x) => x.active && titled(x.label.replace(ENVELOPE, ''), t.title)), 30000, 300);
        if (!open) throw new Error(`"${t.title}" did not open in a tab`);
      }
      console.log(`        before the reloads: ${JSON.stringify(pageSummary(await pageStates(), behind))}`);
      let last = null;
      for (let n = 1; n <= 3; n++) {
        await reloadAndWait(front, watchHost);
        const ran = await until(async () => { const r = await watched(); return r && eachShownThenBack(r.tabs, behind, front) && r; }, 90000, 500);
        const done = ran ? await until(async () => { const s = await pageStates(); return behind.every((t) => stateOf(s, t)) && s; }, 60000, 1000) : null;
        last = pageSummary(done || await pageStates(), behind);
        console.log(`        reload ${n}: loaded ${!!ran}; ${JSON.stringify(last)}`);
      }
      check(!!last && last.every((p) => p.page && !p.skipped),
        'with claudeCodePlus.loadRestoredTabs on, after three reloads each background tab still opens its conversation, not Claude Code\'s notice that it was not reopened',
        last);
      await shot('restored-tabs-three-reloads');
      await setLoad(undefined);
    });

    /*
     * A Claude Code tab whose page never ran (its window did not draw it) has no conversation in its state, and Claude Code
     * finds its conversation after a reload by the tab's title. It titles a new tab from the session list a page asked
     * for, so in such a window every tab would have the default title, and come back as an empty new conversation. Every
     * tab opened for a conversation takes that conversation's title from this extension instead, whoever opens it: this
     * extension for a dropped conversation, a supervisor's resume, or Claude Code itself. So through a reload each comes
     * back as its own conversation. Two whose titles start with the same 24 characters show the same text, which Claude
     * Code cannot tell apart: each comes back as its own conversation or as an empty one, never as the other. The page's
     * script is moved away so that no page runs, and put back once each reload has begun.
     */
    await step('tabs whose page never ran, through a reload', async () => {
      const { neverRanReopened: A, neverRanResumed: B, neverRanOpenedOne: C1, neverRanOpenedTwo: C2,
        neverRanSameStartOne: D1, neverRanSameStartTwo: D2 } = LIST_THREADS;
      fakeHome.writeThreads(profile.home, profile.folder, [A, B, C1, C2, D1, D2]);
      const known = new Set([A, B, C1, C2, D1, D2, ...threads, ...Object.values(LIST_THREADS)].map((t) => t.id));
      const cc = fs.readdirSync(profile.exts).find((n) => n.startsWith('anthropic.claude-code-'));
      const file = path.join(profile.exts, cc, 'webview', 'index.js'), away = file + '.ccp-away';
      let back = true;
      const putBack = () => { if (back) return; back = true; fs.renameSync(away, file); };
      const moveAway = () => { fs.renameSync(file, away); back = false; };
      const kept = () => call('return typeof globalThis.__ccpDroppedKept === "function" ? globalThis.__ccpDroppedKept().map((e) => e.sessionId) : null;');
      const unmarked = (l) => String(l || '').replace(TRAILING_MARKS, '');
      const tabOf = async (t) => (await claudeTabs()).find((x) => titled(unmarked(x.label), t.title));
      const sessions = path.join(profile.home, '.claude', 'sessions');
      /* The empty conversations Claude Code started since `since`: none of the step's, and with no transcript. */
      const empties = (since) => {
        let names = [];
        try { names = fs.readdirSync(sessions).filter((n) => n.endsWith('.json')); } catch (_) { return []; }
        return names.map((n) => { try { return JSON.parse(fs.readFileSync(path.join(sessions, n), 'utf8')); } catch (_) { return null; } })
          .filter((d) => d && typeof d.sessionId === 'string' && !known.has(d.sessionId) && Number(d.startedAt) >= since
            && (() => { try { process.kill(d.pid, 0); return true; } catch (e) { return !!(e && e.code === 'EPERM'); } })()
            && !fs.readdirSync(path.join(profile.home, '.claude', 'projects')).some((dir) => fs.existsSync(path.join(profile.home, '.claude', 'projects', dir, d.sessionId + '.jsonl'))))
          .map((d) => d.sessionId);
      };
      /* As w.reload() does, with the script put back once the reload has begun: the window going away builds no page
         again, and the new one finds the script when it draws its pages. Returns when the reload began. */
      const reloadWithScript = async () => {
        const at = Date.now();
        await call('setTimeout(() => vscode.commands.executeCommand("workbench.action.reloadWindow"), 200); return true;');
        await sleep(450);
        putBack();
        await sleep(1050);
        await page.waitForSelector('.monaco-workbench', { timeout: 90000 });
        await w.hostUp(at);
        await until(async () => { const st = await patchState(); return st && st.active && st; }, 60000, 1000);
        return at;
      };
      /* The conversation each Claude Code page's webview state holds. */
      const bound = () => Promise.all(page.frames().map((f) => f.evaluate(() => {
        const a = globalThis.acquireVsCodeApi;
        if (typeof a !== 'function' || !/api = orig\(\)/.test(String(a))) return null;
        const st = a().getState() || {};
        return typeof st.sessionID === 'string' ? st.sessionID : '';
      }).catch(() => null))).then((x) => x.filter((v) => v !== null));
      /* Shows each Claude Code tab once, so that its page loads. */
      const showEach = async () => {
        const labels = (await claudeTabs()).map((x) => x.label);
        const all = page.locator('.tabs-container .tab');
        for (let i = 0, n = await all.count(); i < n; i++) {
          const aria = (await all.nth(i).getAttribute('aria-label').catch(() => '')) || '';
          if (!labels.some((l) => aria.startsWith(l + ','))) continue;
          await all.nth(i).click().catch(() => {});
          await sleep(1500);
        }
      };
      /* Opens `ts` in tabs while no page runs and reloads; returns what the tabs were titled and the time the reload began. */
      const openThenReload = async (ts) => {
        await exec('workbench.action.closeAllEditors');
        await until(async () => !(await claudeTabs()).length, 15000, 500);
        await openNotes();
        let at = 0, labels = [];
        moveAway();
        try {
          for (const t of ts) await openTab(t.id);
          await until(async () => (await claudeTabs()).length >= ts.length, 30000, 500);
          labels = (await claudeTabs()).map((x) => unmarked(x.label));
          at = await reloadWithScript();
        } finally { putBack(); }
        return { at, labels };
      };

      await exec('workbench.action.closeAllEditors');
      await openNotes();
      /* Background tabs load at a reload too, so each one's page runs. */
      await setLoad(true);
      let first = 0;
      /* The window coming to the front would reopen the kept conversation while no page runs; the reload starts a host
         without this setting. */
      await call('globalThis.__ccpReopenOnFocus = false; return true;');
      moveAway();
      try {
        await call('await globalThis.__ccpReopenDropped([{ sessionId: arg.id, title: arg.title, fullEditor: true }], 8000); return true;', { id: A.id, title: A.title }, 60000);
        /* A page that ran anyway, as from a copy of the script the webview kept, shows its conversation: nothing here can be
           tested. */
        if (stateOf(await pageStates(), A)) {
          note('a page ran with Claude Code\'s script moved away, so no tab whose page never ran could be made here');
          putBack();
          await call('globalThis.__ccpReopenOnFocus = undefined; return true;');
          await setLoad(undefined);
          await exec('workbench.action.closeAllEditors');
          return;
        }
        const resumed = await call('return await globalThis.__ccpResume(arg.id, arg.text, 8000);', { id: B.id, text: 'Go on with the comparison.' }, 90000);
        check(!!(await tabOf(A)), 'with no page running, a tab reopened for a dropped conversation takes its conversation\'s title, so it stays open',
          await claudeTabs());
        check(!!resumed && resumed.outcome === 'notReceived' && resumed.opened === true && !!(await tabOf(B)),
          'a supervisor\'s resume whose page does not load reports the message as not sent, and its tab, titled for its conversation, stays',
          { resumed, tabs: await claudeTabs() });
        first = await reloadWithScript();
      } finally { putBack(); }
      await showEach();
      const shownA = await conversation(A, 60000), shownB = await conversation(B, 60000);
      check(!!shownA && !!shownB && (await bound()).includes(A.id) && (await bound()).includes(B.id),
        'after the reload, both tabs come back as their own conversations', { shown: [!!shownA, !!shownB], bound: await bound(), tabs: await claudeTabs() });
      /* The page says it listens a moment after it draws the conversation; only then is the list written. */
      const left = shownA ? await until(async () => { const k = await kept(); return Array.isArray(k) && !k.includes(A.id) && k; }, 15000, 500) || await kept() : await kept();
      check(Array.isArray(left) && !left.includes(A.id), 'and the reopened conversation, once its page has run, is no longer on the window\'s list of conversations to reopen', { kept: left });
      await sleep(5000);
      const none = empties(first);
      check(!none.length && !(await claudeTabs()).some((x) => unmarked(x.label) === 'Claude Code'),
        'no tab comes back as an empty conversation', { empty: none, tabs: await claudeTabs() });
      await shot('never-ran-after-reload');

      const second = await openThenReload([C1, C2]);
      check([C1, C2].every((t) => second.labels.some((l) => titled(l, t.title))) && !second.labels.includes('Claude Code'),
        'two tabs Claude Code opens itself while no page runs take their conversations\' titles, not its default one', second.labels);
      await showEach();
      const shownC1 = await conversation(C1, 60000), shownC2 = await conversation(C2, 60000);
      const held = await bound();
      await sleep(5000);
      const noneLeft = empties(second.at);
      check(!!shownC1 && !!shownC2 && held.includes(C1.id) && held.includes(C2.id) && !noneLeft.length,
        'each of them comes back after a reload as its own conversation, and no empty one is started',
        { shown: [!!shownC1, !!shownC2], bound: held, empty: noneLeft, tabs: await claudeTabs() });
      await shot('never-ran-titled-after-reload');

      const third = await openThenReload([D1, D2]);
      await showEach();
      await until(async () => (await bound()).filter(Boolean).length + empties(third.at).length >= 2, 60000, 1000);
      await sleep(3000);
      const heldD = await bound(), madeD = empties(third.at);
      const ownOrEmpty = heldD.every((id) => !id || id === D1.id || id === D2.id || madeD.includes(id));
      const once = [D1.id, D2.id].every((id) => heldD.filter((x) => x === id).length <= 1);
      check(ownOrEmpty && once,
        'two tabs whose titles start alike each come back as their own conversation or an empty one, and no conversation is in both',
        { labels: third.labels, bound: heldD, empty: madeD });
      note(`two tabs whose titles start with the same 24 characters came back as ${heldD.filter((id) => id === D1.id || id === D2.id).length} of their conversations and ${madeD.length} empty one(s)`);
      await setLoad(undefined);
      await exec('workbench.action.closeAllEditors');
      await until(async () => !(await claudeTabs()).length, 15000, 500);
    });

    /*
     * VS Code builds a restored tab's page only when the tab is first shown, and Claude Code makes its panel then; until
     * then Claude Code knows which conversation the tab holds only from its record of the tabs, which matches tabs by
     * title. Closing such a tab still puts its conversation in Recently closed in Agent Plus's session list, with one
     * report (src/closed-unshown.js). The tab in front has been shown, so Claude Code reports its close itself, also
     * once. Every report of a closed tab goes through __ccpClosedHook, which the step wraps to count them.
     */
    await step('restored tabs closed or moved before they were shown', async () => {
      const { unshownFront: F, unshownBehind: B, movedFront: MF, movedBehind: MB } = LIST_THREADS;
      fakeHome.writeThreads(profile.home, profile.folder, [F, B, MF, MB]);
      const unmarked = (l) => String(l || '').replace(TRAILING_MARKS, '');
      const tabOf = async (t) => (await claudeTabs()).find((x) => titled(unmarked(x.label), t.title));
      const countReports = () => call(`const was = globalThis.__ccpClosedHook; globalThis.__ccpTestClosed = [];
        if (typeof was === 'function' && !was.__ccpTestWraps) { const w = (id) => { globalThis.__ccpTestClosed.push(id); return was(id); };
          w.__ccpTestWraps = was; globalThis.__ccpClosedHook = w; } return typeof was === 'function';`);
      const reports = (t) => call('return (globalThis.__ccpTestClosed || []).filter((id) => id === arg).length;', t.id);
      const stopCounting = () => call(`const w = globalThis.__ccpClosedHook; if (w && w.__ccpTestWraps) globalThis.__ccpClosedHook = w.__ccpTestWraps;
        delete globalThis.__ccpTestClosed; return true;`).catch(() => {});
      /* For a conversation: `panel`, whether a panel of this window holds it; `shown`, whether Claude Code counts it as
         open in this window, page or no page; `record`, the titles it has in Claude Code's record of the tabs. */
      const facts = (t) => call(`return { panel: typeof globalThis.__ccpAnswer === 'function' ? globalThis.__ccpAnswer(arg) : null,
        shown: typeof globalThis.__ccpSessionsShown === 'function' ? globalThis.__ccpSessionsShown().includes(arg) : null,
        record: typeof globalThis.__ccpTabRecord === 'function' ? globalThis.__ccpTabRecord().tabs.filter((e) => e.sessionId === arg).map((e) => e.title) : null };`, t.id);
      const closedRows = async (t) => (await slRowsOf(t.id)).filter((x) => x.section === 'closed').length;
      /* Opens `behind`, then `front`, in tabs of the first group, waiting each time until the page shows the
         conversation; then runs `also`, if given, and reloads with `front` the active tab of its group. Returns once
         Claude Code counts `behind` open in this window, with what is known of it then. */
      const restore = async (front, behind, also) => {
        await exec('workbench.action.closeAllEditors');
        await until(async () => !(await claudeTabs()).length, 15000, 500);
        for (const t of [behind, front]) {
          await openTab(t.id);
          if (!await until(() => tabOf(t), 30000, 300)) throw new Error(`"${t.title}" did not open in a tab`);
          if (!await conversation(t, 60000)) throw new Error(`"${t.title}" did not load in its tab`);
        }
        if (also) await also();
        await reloadAndWait(front);
        const counted = await until(async () => (await facts(behind)).shown === true, 30000, 500);
        await sleep(3000);
        return { counted: !!counted, loaded: await loaded(behind), facts: await facts(behind), tab: await tabOf(behind) };
      };
      try {
        await setLoad(undefined);
        const at = await restore(F, B);
        console.log(`        behind after the reload: ${JSON.stringify(at)}`);
        if (!at.tab) throw new Error(`"${B.title}" has no tab after the reload`);
        check(at.counted && !at.loaded && at.facts.panel === false,
          'after the reload the tab behind has no page or panel yet, and Claude Code counts its conversation open in this window', at);
        if (!await countReports()) throw new Error('the patched host has no __ccpClosedHook');
        await showSl();
        if (!await closeTabTitled(B.title)) throw new Error(`"${B.title}" had no tab to close`);
        const listed = await until(async () => (await closedRows(B)) > 0, 20000, 500);
        await sleep(5000);
        check(!!listed && await closedRows(B) === 1 && await reports(B) === 1,
          'closed before it was shown, the restored tab puts its conversation in Recently closed, with exactly one report',
          { rows: await slRowsOf(B.id), reports: await reports(B), facts: await facts(B), tabs: await claudeTabs() });
        if (!await closeTabTitled(F.title)) throw new Error(`"${F.title}" had no tab to close`);
        const listedF = await until(async () => (await closedRows(F)) > 0, 20000, 500);
        await sleep(5000);
        check(!!listedF && await closedRows(F) === 1 && await reports(F) === 1,
          'so does the tab that was in front, which had been shown',
          { rows: await slRowsOf(F.id), reports: await reports(F) });
        await shot('restored-tabs-closed-unshown');
        await stopCounting();

        /* With the notes file (openNotes) open in a second group, joining the first group into it moves both tabs there;
           the tab behind should still not be shown then, which the note at the end checks. */
        const moved = await restore(MF, MB, () => openNotes(2));
        console.log(`        behind after the reload: ${JSON.stringify(moved)}`);
        if (!moved.tab || moved.loaded) throw new Error(`"${MB.title}" was not restored unshown: ${JSON.stringify(moved)}`);
        if (!await countReports()) throw new Error('the patched host has no __ccpClosedHook');
        const columns = async () => [...new Set((await claudeTabs()).map((x) => x.column))];
        await exec('workbench.action.focusFirstEditorGroup');
        await exec('workbench.action.joinTwoGroups');
        const joined = await until(async () => { const c = await columns(); return c.length === 1 && (await claudeTabs()).length === 2 && c; }, 10000, 300);
        await sleep(6000);
        const still = { reports: [await reports(MB), await reports(MF)], rows: [await closedRows(MB), await closedRows(MF)],
          loaded: await loaded(MB), facts: await facts(MB), tabs: await claudeTabs(), groups: (await tabs()).length };
        check(!!joined && still.reports.every((n) => n === 0) && still.rows.every((n) => n === 0) && still.facts.shown === true,
          'after both tabs move to another group, neither is reported closed', still);
        if (still.loaded) note('the restored tab was shown once it was moved, so this run did not cover moving a tab that has no page');
      } finally {
        await stopCounting();
        await exec('workbench.action.closeAllEditors').catch(() => {});
        await until(async () => !(await claudeTabs()).length, 15000, 500);
      }
    });

    await step('two windows', async () => {
      /* A second window of the same VS Code, on a folder of its own with conversations started in it: X is opened in a
         tab there, Y in no window. */
      const folderB = path.join(path.dirname(profile.folder), 'ws-b');
      fs.mkdirSync(folderB, { recursive: true });
      fs.writeFileSync(path.join(folderB, 'notes-b.txt'), 'A file for the second window.\n');
      const [X, Y] = fakeHome.writeThreads(profile.home, folderB, fakeHome.OTHER_THREADS);
      const transcriptIn = (t) => path.join(profile.home, '.claude', 'projects', folderName(folderB), `${t.id}.jsonl`);
      const dataDir = path.join(profile.home, '.claude', 'plugins', 'data', DATA_NAME);
      const entries = () => {
        const dir = path.join(dataDir, 'windows');
        let names = [];
        try { names = fs.readdirSync(dir).filter((n) => /^\d+\.json$/.test(n)); } catch (_) { return []; }
        return names.map((n) => { try { return JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')); } catch (_) { return null; } }).filter(Boolean);
      };
      /* On Windows VS Code gives a folder with its drive letter in lower case. */
      const sameFolder = (a, b) => (process.platform === 'win32' ? path.resolve(String(a)).toLowerCase() === path.resolve(String(b)).toLowerCase() : a === b);
      const entryOf = (folder) => entries().find((e) => Array.isArray(e.folders) && e.folders.some((f) => sameFolder(f, folder)));
      const processesOf = (t) => {
        const dir = path.join(profile.home, '.claude', 'sessions');
        let names = [];
        try { names = fs.readdirSync(dir).filter((n) => n.endsWith('.json')); } catch (_) { return []; }
        return names.map((n) => { try { return JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')); } catch (_) { return null; } })
          .filter((d) => d && d.sessionId === t.id && (() => { try { process.kill(d.pid, 0); return true; } catch (e) { return !!(e && e.code === 'EPERM'); } })())
          .map((d) => d.pid);
      };
      const tabsIn = (folder) => call(`return vscode.window.tabGroups.all.flatMap((g) => g.tabs.map((t) => ({ label: t.label, column: g.viewColumn,
        active: t.isActive && g.isActive, view: (t.input && t.input.viewType) || '', input: t.input ? Object.keys(t.input) : [] })));`, undefined, 60000, folder);
      const tabOf = async (folder, t) => (await tabsIn(folder)).find((x) => x.view === PANEL_VIEW && titled(x.label, t.title));
      /* Whether VS Code counts that window as the focused one. A page's document.hasFocus() does not tell: Playwright
         makes every page it drives report focus. */
      const focused = (folder) => call('return vscode.window.state.focused;', undefined, 60000, folder).catch(() => null);
      /* The title of the window in front. Under xvfb-run there is no window manager, and VS Code then counts a window it
         has focused once as focused for good, so on Linux the X server is asked which window has the input focus
         (lib/xfocus.py); elsewhere it is the window VS Code counts as focused. */
      const frontTitle = async (pages) => {
        if (process.platform === 'linux') {
          const r = require('child_process').spawnSync('python3', [path.join(__dirname, 'lib', 'xfocus.py')], { encoding: 'utf8', env: process.env });
          return (r.stdout || '').trim();
        }
        for (const [p, folder] of pages) if ((await focused(folder)) === true) return p.title();
        return '';
      };
      const before = Date.now();
      await call('await vscode.commands.executeCommand("vscode.openFolder", vscode.Uri.file(arg), { forceNewWindow: true }); return true;', folderB);
      const pageB = await w.pageOf(path.basename(folderB), 90000);
      const hostB = pageB ? await w.hostUp(before, folderB).catch(() => null) : null;
      check(!!pageB && !!hostB, 'a second window of the same VS Code opens on another folder, with the test helper in it',
        { pageB: !!pageB, hosts: fs.readdirSync(profile.control).filter((n) => /^host-/.test(n)) });
      if (!pageB || !hostB) {
        /* Its helper would otherwise take the requests of the steps after this one. */
        if (pageB) await pageB.keyboard.press(process.platform === 'darwin' ? 'Meta+Shift+W' : 'Control+Shift+W').catch(() => {});
        return;
      }
      w.pin(profile.folder);
      const shotB = (name) => pageB.screenshot({ path: path.join(shotsDir, `${String(++shotNo).padStart(2, '0')}-${name}.png`) }).catch(() => {});
      const inB = (body, arg) => call(body, arg, 60000, folderB);
      try {
        await until(async () => { const st = await call(`const mine = vscode.extensions.getExtension('xnervwang.claude-code-plus'); return !!(mine && mine.isActive);`, undefined, 60000, folderB); return st; }, 60000, 1000);
        await inB('await vscode.commands.executeCommand("workbench.action.closeAuxiliaryBar"); return true;');
        /* Window A has a conversation of its own in front, as a supervisor would be, and the Supervisor panel open. */
        await exec('claude-vscode.editor.open', threads[0].id);
        const own = await conversation(threads[0], 60000).catch(() => null);
        /* notes-b.txt in front of X in X's own column, so that X's tab is behind another. */
        const coverX = async () => {
          const t = await tabOf(folderB, X);
          await inB(`await vscode.window.showTextDocument(vscode.Uri.file(arg[0]), { preview: false, viewColumn: arg[1] }); return true;`,
            [path.join(folderB, 'notes-b.txt'), t ? t.column : 1]);
        };
        /* Window A is brought to the front the way this extension brings any window there: VS Code's CLI opening the
           folder the window has open, with this VS Code's user data folder. Playwright's bringToFront does not make
           VS Code count a window as focused. */
        const [cliPath] = require('@vscode/test-electron').resolveCliArgsFromVSCodeExecutablePath(exe, { reuseMachineInstall: true });
        const frontWith = (folder) => require('child_process').spawnSync(process.platform === 'win32' ? `"${cliPath}"` : cliPath,
          ['--user-data-dir', profile.user, folder].map((a) => (process.platform === 'win32' ? `"${a}"` : a)),
          { env: process.env, encoding: 'utf8', shell: process.platform === 'win32', timeout: 30000 });
        const workbenches = () => w.browser.contexts().flatMap((c) => c.pages()).filter((x) => /workbench\.html/.test(x.url())).length;
        const both = [[page, profile.folder], [pageB, folderB]];
        /* The X window's own title can lag behind the page's, so the window is known by its folder's name in it. */
        const inFront = async (p) => {
          const [mine] = both.filter(([x]) => x === p), name = path.basename(mine[1]);
          const t = await frontTitle(p === page ? both : [both[1], both[0]]);
          return !!t && (t === await p.title() || t.includes(` - ${name} - `) || t.startsWith(`${name} - `));
        };
        const backToA = async () => {
          await coverX();
          await exec('claude-vscode.editor.open', threads[0].id);
          frontWith(profile.folder);
          return until(async () => (await inFront(page)) && !((await tabOf(folderB, X)) || {}).active, 15000, 300);
        };
        note(`window B's extension host has ${JSON.stringify(Object.keys(await inB('return process.env;')).filter((k) => /^VSCODE_/.test(k)))}`);
        /* What a jump to X looks like: window B in front with X's tab active, and A with no tab of X and no second process. */
        const jumped = async (what) => {
          const ok = await until(async () => {
            const t = await tabOf(folderB, X);
            return t && t.active && (await inFront(pageB));
          }, 20000, 300);
          const seen = { tabInB: await tabOf(folderB, X), front: await frontTitle(both), titleB: await pageB.title(),
            tabInA: await tabOf(profile.folder, X), processes: processesOf(X), windows: workbenches() };
          check(!!ok && !seen.tabInA && seen.processes.length <= 1 && seen.windows === 2,
            `${what}: window B comes to the front with X's tab active, window A opens no copy of X, and no other window opens`, seen);
          return seen;
        };
        /* `claude agents` is read at most every half minute, and a list read by one window is shared with the others
           for 20 seconds. */
        check(!!await backToA(), 'window A is in front before X is opened in window B', { front: await frontTitle(both), titleA: await page.title() });
        await exec('workbench.view.extension.claudeCodePlusSteward');
        const panelA = await frameWhere(() => /Managed by/.test(document.body ? document.body.innerText : ''), 30000);
        const parts = (id) => call('return typeof globalThis.__ccpActivityParts === "function" ? globalThis.__ccpActivityParts(arg) : null;', id);
        const justRead = await until(async () => { const p = await parts(threads[0].id); return p && p.listAge !== null && p.listAge < 3000 && p; }, 90000, 250);
        const readAt = justRead ? Date.now() - justRead.listAge : 0;
        const openedAt = Date.now();
        await inB(`await vscode.commands.executeCommand('claude-vscode.editor.open', arg); return true;`, X.id);
        const rowInA = () => panelA.evaluate((id) => !!document.querySelector(`a.name[data-open="${id}"]`), X.id).catch(() => false);
        const soon = panelA && justRead ? await until(rowInA, 15000, 250) : false;
        const listedAt = Date.now();
        check(!!justRead && !!soon && listedAt - openedAt <= 15000 && listedAt < readAt + 30000,
          'window A\'s Supervisor panel lists X within 15 seconds after X is opened in window B, before A would read claude agents again',
          { panel: !!panelA, listAge: justRead && justRead.listAge, seconds: Math.round((listedAt - openedAt) / 100) / 10,
            sinceRead: justRead ? Math.round((listedAt - readAt) / 100) / 10 : null, agent: (await parts(X.id) || {}).agent || null });
        if (soon) note(`window A's Supervisor panel listed X ${Math.round((listedAt - openedAt) / 100) / 10} s after it was opened in window B, `
          + `${Math.round((listedAt - readAt) / 100) / 10} s after A's last read of claude agents`);
        const xInB = await until(() => tabOf(folderB, X), 30000, 500);
        const listed = await until(() => { const e = entryOf(folderB); return e && e.sessions.includes(X.id) ? e : null; }, 30000, 500);
        check(!!xInB && !!listed, 'X is open in a tab of the second window, and that window\'s entry among the windows lists it',
          { tab: xInB, entry: entryOf(folderB) });
        const nameB = listed ? listed.name : '';
        const readyA = await backToA();
        check(!!readyA, 'window A is in front before the jump', { front: await frontTitle(both), titleA: await page.title() });
        await exec('workbench.view.extension.claudeCodePlusSteward');
        const steward = await frameWhere(() => /Managed by/.test(document.body ? document.body.innerText : ''), 30000);
        const rowLink = steward ? await until(() => steward.evaluate((id) => !!document.querySelector(`a.name[data-open="${id}"]`), X.id), 45000, 1000) : false;
        check(!!rowLink, 'the Supervisor panel in window A lists X, open in window B', steward ? await steward.evaluate(() => document.body.innerText.slice(0, 400)) : 'no Supervisor panel');
        if (rowLink) {
          await steward.locator(`a.name[data-open="${X.id}"]`).first().click();
          await jumped('clicking X\'s row in the Supervisor panel');
          await shotB('two-windows-row-jump');
        }
        /* The link a supervisor gives, clicked in a Claude Code panel's page: the page hands it to the extension itself
           (src/page/93-steward-links.js), as Claude Code drops such links from replies. */
        const clickLink = (frame, id) => frame.evaluate((href) => {
          const a = document.createElement('a');
          a.href = href; a.textContent = 'x';
          document.body.appendChild(a);
          a.click();
          a.remove();
          return true;
        }, `vscode://xnervwang.claude-code-plus/open?session=${id}`);
        if (own) {
          check(!!await backToA(), 'window A is in front again before the link is clicked', { front: await frontTitle(both), titleA: await page.title() });
          await exec('notifications.clearAll');
          await clickLink(own, X.id);
          await jumped('a supervisor\'s link to X clicked in window A');
          await shotB('two-windows-link-jump');
          /* Y is open in no window. */
          frontWith(profile.folder);
          await exec('notifications.clearAll');
          await clickLink(own, Y.id);
          const said = await until(async () => (await toasts()).find((x) => /not open in any VS Code window/.test(x)) || '', 10000, 300);
          check(said === 'That conversation is not open in any VS Code window on this machine.' && !(await tabOf(profile.folder, Y)) && !(await tabOf(folderB, Y)),
            'a link to a conversation open in no window says so, and opens it nowhere', { said, toasts: await toasts() });
          await shot('two-windows-open-nowhere');
          /* A reply in window A that names X, which runs in window B: the page links its title, and the click goes the
             same way. */
          check(!!await backToA(), 'window A is in front again before a reply names X', { front: await frontTitle(both), titleA: await page.title() });
          const mention = `vscode://xnervwang.claude-code-plus/open?session=${X.id}&source=claude-code`;
          await own.locator('[contenteditable][role="textbox"]').first().click();
          await page.keyboard.type(`Name the conversation ${X.id} titled ${X.title}.`);
          await page.keyboard.press('Enter');
          const named = await until(() => own.evaluate((href) => {
            const last = [...document.querySelectorAll('[data-testid="assistant-message"]')].pop();
            return !!last && /By its short id/.test(last.textContent) && [...last.querySelectorAll('a')].some((a) => a.getAttribute('href') === href);
          }, mention), 60000, 500);
          check(!!named, 'a reply in window A naming X by its title links it, though X is open only in window B');
          if (named) {
            check(!!await backToA(), 'window A is in front before the link is clicked', { front: await frontTitle(both), titleA: await page.title() });
            await exec('notifications.clearAll');
            await own.locator(`[data-testid="assistant-message"] a[href="${mention}"]`).last().click({ timeout: 15000 }).catch(() => {});
            await jumped('X\'s title in a reply, clicked in window A');
            await shotB('two-windows-mention-jump');
          }
          /* A second copy of X under window A's folder, like the one Claude Code leaves when a conversation is
             continued from another folder: window A's session list then shows X, and a click on that row goes to window
             B, where X is open. */
          const copyA = path.join(profile.home, '.claude', 'projects', folderName(profile.folder), `${X.id}.jsonl`);
          const relist = () => call('if (typeof globalThis.__ccpSessionsChanged === "function") globalThis.__ccpSessionsChanged(); return true;').catch(() => false);
          fs.writeFileSync(copyA, fs.readFileSync(transcriptIn(X), 'utf8').split('\n').map((l) => {
            try { const d = JSON.parse(l); if (d && typeof d.cwd === 'string') d.cwd = profile.folder; return JSON.stringify(d); } catch (_) { return l; }
          }).join('\n'));
          try {
            await relist();
            check(!!await backToA(), 'window A is in front before X\'s row in its session list is clicked', { front: await frontTitle(both), titleA: await page.title() });
            await openList();
            const xRow = () => list.locator(`[id="sessions-list-row-${X.id}"]:not([data-ccp-section] *)`).first();
            const shown = list ? await until(async () => (await xRow().count()) > 0, 30000, 500) : false;
            check(!!shown, 'window A\'s session list shows X once a copy of X is kept under A\'s folder',
              list ? await list.evaluate(() => [...document.querySelectorAll('[class*="sessionItem_"][id]')].map((r) => r.id)) : 'no session list');
            if (shown) {
              frontWith(profile.folder);
              await exec('notifications.clearAll');
              await xRow().click({ timeout: 15000 });
              await jumped('X\'s row in window A\'s session list clicked, with a copy of X kept under A\'s folder');
              await shotB('two-windows-list-row-jump');
            }
          } finally {
            fs.rmSync(copyA, { force: true });
            await relist();
          }
        } else note('window A\'s own conversation did not load, so the link was not clicked');

        /* B reloaded with X's tab restored behind another: what each window knows of it. */
        const setLoad = (v) => call(`await vscode.workspace.getConfiguration('claudeCodePlus').update('loadRestoredTabs', arg, vscode.ConfigurationTarget.Global); return true;`, v);
        const reloadB = async () => {
          const at = Date.now();
          await inB('setTimeout(() => vscode.commands.executeCommand("workbench.action.reloadWindow"), 200); return true;');
          await sleep(1500);
          await w.hostUp(at, folderB);
          await until(async () => call(`const mine = vscode.extensions.getExtension('xnervwang.claude-code-plus'); return !!(mine && mine.isActive);`, undefined, 60000, folderB), 60000, 1000);
          return at;
        };
        /* Whether a page of window B shows X's conversation, that is, whether X's tab has loaded. */
        const drawnInB = async () => {
          for (const f of pageB.frames()) {
            try { if (await f.evaluate((t) => !!document.body && document.body.innerText.includes(t), X.turns[0][1])) return true; } catch (_) { /* gone */ }
          }
          return false;
        };
        const known = async (at) => {
          await sleep(12000);
          const e = await until(() => { const x = entryOf(folderB); return x && x.at > at ? x : null; }, 30000, 500);
          return { tab: await tabOf(folderB, X), loaded: await drawnInB(), processes: processesOf(X), entryLists: !!(e && e.sessions.includes(X.id)),
            shownThere: await inB('return typeof globalThis.__ccpSessionsShown === "function" ? globalThis.__ccpSessionsShown() : null;') };
        };
        await coverX();
        const offAt = await reloadB();
        const off = await known(offAt);
        check(!!off.tab && !off.tab.active && !off.loaded && off.processes.length === 0 && off.entryLists,
          'after a reload of window B, X\'s restored tab behind another has not loaded and has no process, and B\'s entry still lists it', off);
        await shotB('two-windows-restored-unloaded');
        await setLoad(true);
        const onAt = await reloadB();
        const on = await known(onAt);
        check(!!on.tab && on.entryLists, 'with claudeCodePlus.loadRestoredTabs on, B\'s entry lists X after the reload as well', on);
        note(`what the windows knew of X's restored tab: loadRestoredTabs off ${JSON.stringify(off)}; on ${JSON.stringify(on)}`);
        await setLoad(undefined);
      } finally {
        await call('setTimeout(() => vscode.commands.executeCommand("workbench.action.closeWindow"), 200); return true;', undefined, 60000, folderB).catch(() => {});
        await until(async () => !(await w.pageOf(path.basename(folderB), 1000)), 20000, 500);
        w.pin(undefined);
      }
    });

    /* A supervisor reopens a stored conversation in the window whose first folder is the one Claude Code stores it under,
       and nowhere else. A second window opens a workspace whose folders are R, then this window's own folder A, then Q.
       Conversation Z was started in A and later resumed in R, so its transcript is kept under R's folder of projects
       while its first record still names A: it opens in the second window, and this one starts no new conversation. One
       kept under Q, which no window has first, is refused at once and opens nowhere. */
    await step('a steward reopening a conversation in the window of its folder', async () => {
      const front = threads[0];
      const base = path.dirname(profile.folder);
      for (const d of ['ws-r', 'ws-q']) fs.mkdirSync(path.join(base, d), { recursive: true });
      /* Real paths, as Claude Code names a conversation's folder after the real one: on macOS the temporary folder is
         under a symbolic link, and on Windows it can carry a short name. */
      const [folderR, folderQ] = ['ws-r', 'ws-q'].map((d) => fs.realpathSync.native(path.join(base, d)));
      const Z = { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e6fc', title: 'Carry the parser work over to the new folder', days: 0,
        turns: [['Carry the parser work over to the new folder.', 'Moved it; the tests pass in the new folder.'], ['Anything left?', 'Only the docs.']] };
      const W = { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e6fd', title: 'Notes kept in the third folder', days: 0,
        turns: [['Write down the notes for the third folder.', 'Written to notes.md.']] };
      fakeHome.writeThreads(profile.home, folderR, [Z]);
      fakeHome.writeThreads(profile.home, folderQ, [W]);
      const zFile = path.join(profile.home, '.claude', 'projects', folderName(folderR), `${Z.id}.jsonl`);
      const records = fs.readFileSync(zFile, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
      const firstAt = records.findIndex((r) => r.cwd);
      records[firstAt].cwd = profile.folder;
      fs.writeFileSync(zFile, records.map((r) => JSON.stringify(r)).join('\n') + '\n');
      const workspace = path.join(base, 'resume-b.code-workspace');
      fs.writeFileSync(workspace, JSON.stringify({ folders: [{ path: folderR }, { path: profile.folder }, { path: folderQ }] }, null, 2));
      const dataDir = path.join(profile.home, '.claude', 'plugins', 'data', DATA_NAME);
      const hooks = path.join(__dirname, '..', '..', 'claude-plugin', 'agent-work-plan', 'hooks', 'steward-relay.py');
      let calls = 0;
      const act = (args, input) => {
        const line = `python3 ${hooks} ${args.join(' ')}` + (input ? ` <<'EOF'\n${input}\nEOF` : '');
        const answered = fakeHome.appendToolCall(transcriptOf(front), { sessionId: front.id, cwd: profile.folder,
          uuid: `${front.id.slice(0, 24)}${String(880000 + calls++).padStart(12, '0')}`, toolId: `toolu_reopen_${calls}`, command: line, description: 'Act for the user' });
        return new Promise((resolve) => {
          const kid = require('./lib/supervisors').spawnWithInput(process.platform === 'win32' ? 'python' : 'python3', [hooks, ...args, dataDir],
            { env: Object.assign({}, process.env, { CLAUDE_CODE_SESSION_ID: front.id }) }, input);
          let said = '';
          kid.stdout.on('data', (d) => { said += d; });
          kid.stderr.on('data', (d) => { said += d; });
          kid.on('error', (e) => resolve('could not run the script: ' + e.message));
          kid.on('exit', () => resolve(said.trim()));
        }).then((said) => { answered(said); return said; });
      };
      /* What this window has before the step: its Claude Code tabs, the transcripts under its folder, and the
         conversations its processes run. */
      const sessionsNow = () => liveRecords().map((r) => r.sessionId);
      const transcriptsOf = (folder) => { try { return fs.readdirSync(path.join(profile.home, '.claude', 'projects', folderName(folder))).sort(); } catch (_) { return []; } };
      /* The supervisor: the conversation in front, ticking one other in the Supervisor panel. The panel lists only
         conversations open in a window, so another is opened in a tab first. */
      await openTab(threads[1].id);
      await until(async () => (await claudeTabs()).find((x) => titled(x.label.replace(ENVELOPE, ''), threads[1].title)), 20000, 300);
      await exec('claude-vscode.editor.open', front.id);
      await exec('workbench.view.extension.claudeCodePlusSteward');
      const panel = await frameWhere(() => /Managed by/.test(document.body ? document.body.innerText : ''), 30000);
      const box = panel && await until(async () => { const b = panel.locator('input[data-id]').first(); return (await b.isVisible().catch(() => false)) && b; }, 40000, 1000);
      if (box && !await box.isChecked()) await box.click();
      const before = Date.now();
      await call('await vscode.commands.executeCommand("vscode.openFolder", vscode.Uri.file(arg), { forceNewWindow: true }); return true;', workspace);
      const pageB = await w.pageOf('resume-b', 90000);
      const hostB = pageB ? await w.hostUp(before, folderR).catch(() => null) : null;
      check(!!box && !!pageB && !!hostB, 'a supervisor in this window, and a second window on a workspace whose first folder is R and whose second is this window\'s folder', { box: !!box, pageB: !!pageB });
      if (!pageB || !hostB) {
        if (pageB) await pageB.keyboard.press(process.platform === 'darwin' ? 'Meta+Shift+W' : 'Control+Shift+W').catch(() => {});
        return;
      }
      w.pin(profile.folder);
      try {
        await until(() => call(`const mine = vscode.extensions.getExtension('xnervwang.claude-code-plus'); return !!(mine && mine.isActive);`, undefined, 60000, folderR), 60000, 1000);
        const entryB = await until(() => {
          let names = [];
          try { names = fs.readdirSync(path.join(dataDir, 'windows')).filter((n) => /^\d+\.json$/.test(n)); } catch (_) { return null; }
          for (const n of names) {
            try { const e = JSON.parse(fs.readFileSync(path.join(dataDir, 'windows', n), 'utf8')); if (Array.isArray(e.folders) && e.folders.length === 3) return e; } catch (_) { /* being written */ }
          }
          return null;
        }, 60000, 500);
        const tabsA = (await claudeTabs()).length, filesA = transcriptsOf(profile.folder), runningA = sessionsNow();
        const words = 'Carry on with the docs, please.';
        const said = await act(['--resume', Z.id], words);
        const tabB = await until(async () => (await call(`return vscode.window.tabGroups.all.flatMap((g) => g.tabs).filter((t) => t.input && t.input.viewType === ${JSON.stringify(PANEL_VIEW)})
          .map((t) => t.label);`, undefined, 60000, folderR)).find((l) => titled(l, Z.title)), 60000, 1000);
        const drawn = await until(async () => {
          for (const f of pageB.frames()) { try { if (await f.evaluate((t) => !!document.body && document.body.innerText.includes(t), Z.turns[0][1])) return true; } catch (_) { /* gone */ } }
          return false;
        }, 60000, 1000);
        const sent = await until(() => { try { return fs.readFileSync(zFile, 'utf8').includes(words); } catch (_) { return false; } }, 60000, 1000);
        check(!!entryB && said.startsWith(`Opened: the conversation was opened in an editor tab in the VS Code window "${entryB.name}"`) && !!tabB && !!drawn && !!sent,
          'a conversation started in A and resumed in R opens in the window whose first folder is R; that window shows it, the answer names the window, and the message reaches the conversation',
          { said, entryB: entryB && entryB.name, tabB, drawn: !!drawn, sent: !!sent });
        await shotB();
        const runningAfter = sessionsNow().filter((id) => !runningA.includes(id) && id !== Z.id);
        check((await claudeTabs()).length === tabsA && JSON.stringify(transcriptsOf(profile.folder)) === JSON.stringify(filesA) && !runningAfter.length,
          'and this window, whose first folder is the folder named in the conversation\'s first record, gets no tab, no new conversation and no new transcript',
          { tabs: [tabsA, (await claudeTabs()).length], newTranscripts: transcriptsOf(profile.folder).filter((n) => !filesA.includes(n)), runningAfter });
        const tabsB = (await call(`return vscode.window.tabGroups.all.flatMap((g) => g.tabs).length;`, undefined, 60000, folderR));
        const refused = await act(['--resume', W.id], 'Pick it up again, please.');
        const tabsB2 = (await call(`return vscode.window.tabGroups.all.flatMap((g) => g.tabs).length;`, undefined, 60000, folderR));
        check(refused.startsWith(`Not done: no open VS Code window has its folder, ${folderQ}, as its first folder`)
          && (await claudeTabs()).length === tabsA && tabsB2 === tabsB && !fs.readdirSync(path.join(dataDir, 'relay')).some((n) => /^[0-9a-f-]{36}\.json$/.test(n)),
          'one kept under a folder that a window has open but not first is refused at once, and nothing opens anywhere', { refused, tabsB: [tabsB, tabsB2] });
      } finally {
        await call('setTimeout(() => vscode.commands.executeCommand("workbench.action.closeWindow"), 200); return true;', undefined, 60000, folderR).catch(() => {});
        await until(async () => !(await w.pageOf('resume-b', 1000)), 20000, 500);
        w.pin(undefined);
        if (panel) await panel.locator('button[data-act="none"]').click().catch(() => {});
        await exec('workbench.action.closePanel');
      }
      async function shotB() { await pageB.screenshot({ path: path.join(shotsDir, `${String(++shotNo).padStart(2, '0')}-steward-reopen-in-window-b.png`) }).catch(() => {}); }
    });

    /* Two supervisors in two windows that both tick one conversation, X: the first to tick it leads it and the second
       observes it. Each panel says which it is on X's row, the eye names the lead first, and with X in front the panel
       names its lead and its observer. The observer's message to X is refused by the script and, written as an older
       script writes it, by the window, each naming the lead; a hand-off from X goes to the lead, and the flags that
       picked another supervisor are gone. A lead that unticks X leaves it to the observer. On the row of a conversation
       it observes, a supervisor has a button to lead it from there, which asks first and has the lead hand it over. A
       supervisor's own box is greyed in the other's panel, with its reason in a hover label. */
    await step('several stewards for one conversation', async () => {
      const SA = threads[0], X = threads[1];
      const dataDir = path.join(profile.home, '.claude', 'plugins', 'data', DATA_NAME);
      const file = path.join(dataDir, 'stewards.json');
      const table = () => { try { return JSON.parse(fs.readFileSync(file, 'utf8')).stewards || {}; } catch (_) { return {}; } };
      const has = (s, id) => !!table()[s] && table()[s].manages.includes(id);
      const stewardIn = (p) => until(async () => {
        for (const f of p.frames()) { try { if (await f.evaluate(() => /Managed by/.test(document.body ? document.body.innerText : ''))) return f; } catch (_) { /* gone */ } }
        return null;
      }, 30000, 500);
      /* A box in a panel: whether it is ticked and greyed, and the reason its wrapper gives. */
      const boxIn = (f, id) => f.evaluate((id) => {
        const b = document.querySelector(`input[data-id="${id}"]`);
        const w = b && b.closest('[data-why]');
        return b ? { checked: b.checked, disabled: b.disabled, why: w ? w.dataset.why : '' } : null;
      }, id).catch(() => null);
      const header = (f) => f.evaluate(() => { const b = document.querySelector('.head b'); return b ? b.textContent : ''; }).catch(() => '');
      const eyesIn = (f, id) => f.evaluate((id) => {
        const a = document.querySelector(`li.row a.name[data-open="${id}"]`), li = a && a.closest('li.row'), e = li && li.querySelector('.eyes');
        if (!e) return li ? { none: true, by: !!li.querySelector('.by') } : null;
        const pop = e.querySelector('.pop'), r = pop.getBoundingClientRect(), svg = e.querySelector('svg');
        return { n: e.querySelector('.n').textContent, last: li.lastElementChild === e, shown: r.width > 0 && r.height > 0,
          svg: !!svg && svg.getBoundingClientRect().width > 0, colour: getComputedStyle(e).color, text: getComputedStyle(a).color,
          names: [...pop.querySelectorAll('a[data-open]')].map((x) => ({ name: x.textContent, to: x.dataset.open })), by: !!li.querySelector('.by') };
      }, id).catch(() => null);
      const eyeOf = (id) => `li.row:has(a.name[data-open="${id}"]) .eyes`;
      /* What a row says of the supervisor in front: Lead or Observer, the hover label of that word, and whether the row
         has the button to lead it from here, and whether that button can be pressed. */
      const roleIn = (f, id) => f.evaluate((id) => {
        const a = document.querySelector(`li.row a.name[data-open="${id}"]`), li = a && a.closest('li.row');
        if (!li) return null;
        const r = li.querySelector('.role'), b = li.querySelector('button[data-take-lead]');
        return { role: r ? r.textContent.trim() : null, why: r ? r.dataset.why || '' : '', take: !!b, takeOn: !!b && !b.disabled };
      }, id).catch(() => null);
      /* The eye's list on a row: the lead it names first and marks, the first name in it, and the others after "also
         observing". */
      const popIn = (f, id) => f.evaluate((id) => {
        const a = document.querySelector(`li.row a.name[data-open="${id}"]`), li = a && a.closest('li.row'), pop = li && li.querySelector('.eyes .pop');
        if (!pop) return null;
        const lead = pop.querySelector('.poplead a[data-open]'), first = pop.querySelector('a[data-open]');
        return { lead: lead ? lead.dataset.open : '', tag: ((pop.querySelector('.poplead .tag') || {}).textContent || '').trim(), first: first ? first.dataset.open : '',
          also: ((pop.querySelector('.popsub') || {}).textContent || '').trim(),
          others: [...pop.querySelectorAll('a[data-open]')].filter((x) => !x.closest('.poplead')).map((x) => x.dataset.open) };
      }, id).catch(() => null);
      /* VS Code's modal dialog in `p`, drawn in the page (window.dialogStyle "custom"), and an answer to it. */
      const dialogIn = (p) => p.evaluate(() => {
        const d = [...document.querySelectorAll('.monaco-dialog-box')].find((e) => e.offsetParent);
        return d ? { text: d.innerText.replace(/\s+/g, ' ').trim(), buttons: [...d.querySelectorAll('.monaco-button')].map((b) => b.innerText.trim()).filter(Boolean) } : null;
      }).catch(() => null);
      const answerIn = async (p, label) => {
        await p.locator('.monaco-dialog-box .monaco-button').filter({ hasText: label }).first().click();
        return until(async () => !(await dialogIn(p)), 5000, 200);
      };

      /* Window B on a folder of its own: Q1 will be the second supervisor, Q2 a conversation of B's. */
      const folderT = fs.realpathSync.native((() => { const d = path.join(path.dirname(profile.folder), 'ws-t'); fs.mkdirSync(d, { recursive: true }); return d; })());
      const Q1 = { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e700', title: 'Watch over the reports work', days: 0,
        turns: [['Watch over the reports work.', 'I will keep an eye on it.']] };
      const Q2 = { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e701', title: 'Add totals to the monthly report', days: 0,
        turns: [['Add totals to the monthly report.', 'Added a totals row to report/monthly.sql.']] };
      fakeHome.writeThreads(profile.home, folderT, [Q1, Q2]);
      const before = Date.now();
      await call('await vscode.commands.executeCommand("vscode.openFolder", vscode.Uri.file(arg), { forceNewWindow: true }); return true;', folderT);
      const pageB = await w.pageOf(path.basename(folderT), 90000);
      const hostB = pageB ? await w.hostUp(before, folderT).catch(() => null) : null;
      check(!!pageB && !!hostB, 'a second window, B, opens on a folder of its own', { pageB: !!pageB });
      if (!pageB || !hostB) {
        if (pageB) await pageB.keyboard.press(process.platform === 'darwin' ? 'Meta+Shift+W' : 'Control+Shift+W').catch(() => {});
        return;
      }
      w.pin(profile.folder);
      const inB = (body, arg) => call(body, arg, 60000, folderT);
      const shotB = (name) => pageB.screenshot({ path: path.join(shotsDir, `${String(++shotNo).padStart(2, '0')}-${name}.png`) }).catch(() => {});
      let panelA = null, panelB = null;
      try {
        await until(() => inB(`const mine = vscode.extensions.getExtension('xnervwang.claude-code-plus'); return !!(mine && mine.isActive);`), 60000, 1000);
        await inB('await vscode.commands.executeCommand("claude-vscode.editor.open", arg); return true;', Q2.id);
        await sleep(800);
        await inB('await vscode.commands.executeCommand("claude-vscode.editor.open", arg); await vscode.commands.executeCommand("workbench.view.extension.claudeCodePlusSteward"); return true;', Q1.id);
        /* Window A: X loaded in a tab, SA in front with the Supervisor panel. */
        await exec('claude-vscode.editor.open', X.id);
        await sleep(800);
        await exec('claude-vscode.editor.open', SA.id);
        await exec('workbench.view.extension.claudeCodePlusSteward');
        panelA = await stewardIn(page);
        panelB = await stewardIn(pageB);
        const listed = panelA && panelB && await until(async () => (await boxIn(panelA, X.id)) && (await boxIn(panelA, Q1.id)) && (await boxIn(panelB, X.id))
          && (await boxIn(panelB, SA.id)) && (await header(panelB)).includes(Q1.title.slice(0, 20))
          && (await header(panelA)).includes(SA.title.slice(0, 20)), 60000, 1000);
        check(!!listed, 'each window\'s Supervisor panel lists the conversations of both', { a: panelA && await panelA.evaluate(() => document.body.innerText.slice(0, 400)), b: panelB && await panelB.evaluate(() => document.body.innerText.slice(0, 400)) });
        if (!listed) return;

        /* SA ticks X in A's panel; in B's panel X's box stays free, and Q1 ticks it too. */
        await panelA.locator(`input[data-id="${X.id}"]`).first().click();
        const first = await until(() => has(SA.id, X.id), 10000, 300);
        const free = first && await until(async () => { const b = await boxIn(panelB, X.id); return b && !b.disabled && !b.checked && b; }, 20000, 500);
        check(!!first && !!free, 'once one supervisor ticks a conversation, its box in the other window\'s panel is neither greyed nor ticked', { table: table(), box: free || await boxIn(panelB, X.id) });
        await panelB.locator(`input[data-id="${X.id}"]`).first().click();
        const both = await until(() => has(SA.id, X.id) && has(Q1.id, X.id), 10000, 300);
        /* B's panel draws SA as a supervisor once its next body arrives, which can come after the table is written. */
        const sa = await until(async () => { const b = await boxIn(panelB, SA.id); return b && b.disabled && b; }, 10000, 300) || await boxIn(panelB, SA.id);
        check(!!both && !!sa && sa.disabled && sa.why === 'This conversation is a supervisor, and a supervisor is not managed by another',
          'the second supervisor ticks it as well, so both lists have it; a supervisor\'s own box is still greyed in the other\'s panel', { table: table(), sa });
        const led = sv.leadOf(X.id);
        check(!!led && led.lead === SA.id && led.why === 'first' && !led.pending && led.term >= 1,
          'the supervisor that ticked it first leads it, and the second only observes it', { leads: (sv.table() || {}).leads });
        const term1 = led ? led.term : 0;

        /* In each panel, X's row ends with an eye and the count 1, for the other supervisor. */
        const eyeA = await until(async () => { const e = await eyesIn(panelA, X.id); return e && e.n === '1' && e; }, 30000, 500);
        const eyeB = await until(async () => { const e = await eyesIn(panelB, X.id); return e && e.n === '1' && e; }, 30000, 500);
        check(!!eyeA && !!eyeB && eyeA.last && eyeB.last && eyeA.svg && !eyeA.shown && !eyeA.by && !eyeB.by && eyeA.colour !== eyeA.text,
          'in each panel the managed conversation\'s row ends in a light eye with the count 1 for the other supervisor, and the row itself names no supervisor', { a: eyeA || await eyesIn(panelA, X.id), b: eyeB || await eyesIn(panelB, X.id) });
        const plain = await until(async () => { const e = await eyesIn(panelA, Q1.id); return e && e; }, 30000, 500);
        check(!!plain && plain.none === true && plain.by === true, 'a supervisor\'s own row says "a supervisor" and has no eye', plain);
        await shot('stewards-eye-in-a');

        /* Window B is behind A: on macOS and Windows a window behind another gets no animation frames, so Playwright's wait
           for the element to stand still never ends there. The hover goes ahead without it; the check after it is what
           says the list of supervisors came up. */
        await panelB.locator(eyeOf(X.id)).first().hover({ force: true });
        const named = await until(async () => { const e = await eyesIn(panelB, X.id); return e && e.shown && e; }, 5000, 200);
        check(!!named && named.names.length === 1 && named.names[0].to === SA.id && named.names[0].name.includes(SA.title.slice(0, 20)),
          'hovered, the eye in B\'s panel lists the other supervisor by name', named || await eyesIn(panelB, X.id));
        await shotB('stewards-eye-hover-in-b');
        await panelA.locator(eyeOf(X.id)).first().hover();
        const namedA = await until(async () => { const e = await eyesIn(panelA, X.id); return e && e.shown && e; }, 5000, 200);
        check(!!namedA && namedA.names.length === 1 && namedA.names[0].to === Q1.id,
          'and in A\'s panel it names the supervisor in B', namedA || await eyesIn(panelA, X.id));

        /* Each panel says on X's row whether the supervisor in front leads X or observes it: SA's says Lead, Q1's says
           Observer with SA named in its hover label and offers to lead it from there. The eye's list puts the lead first,
           marked as the lead, and the others under "also observing". */
        const marksA = await until(async () => { const r = await roleIn(panelA, X.id); return r && r.role === 'Lead' && r; }, 20000, 500) || await roleIn(panelA, X.id);
        const marksB = await until(async () => { const r = await roleIn(panelB, X.id); return r && r.role === 'Observer' && r; }, 20000, 500) || await roleIn(panelB, X.id);
        check(!!marksA && marksA.role === 'Lead' && !marksA.take && !!marksB && marksB.role === 'Observer' && marksB.why.includes(SA.title.slice(0, 20))
          && marksB.take && marksB.takeOn,
          'in the leading supervisor\'s panel X\'s row says Lead; in the observing supervisor\'s panel it says Observer, names the lead in its hover label and has a button to lead it from there',
          { a: marksA, b: marksB });
        const popB = await popIn(panelB, X.id), popA = await popIn(panelA, X.id);
        check(!!popB && popB.lead === SA.id && popB.first === SA.id && popB.tag === 'lead' && !popB.others.length
          && !!popA && !popA.lead && popA.also === 'also observing' && popA.others.length === 1 && popA.others[0] === Q1.id,
          'the eye\'s list names the lead first and marks it so, and lists the others under "also observing"', { a: popA, b: popB });
        await shotB('stewards-observer-in-b');

        /* Clicking a name brings that supervisor's conversation to the front in its window. */
        await exec('claude-vscode.editor.open', X.id);
        await until(async () => (await claudeTabs()).find((t) => t.active && titled(t.label, X.title)), 10000, 300);
        /* With X in front, which no supervisor is, A's panel names X's lead and the supervisor that observes it. */
        const ledLine = await until(() => panelA.evaluate(() => {
          const p = document.querySelector('p.led');
          return p ? { text: p.innerText.replace(/\s+/g, ' ').trim(), ids: [...p.querySelectorAll('a[data-open]')].map((a) => a.dataset.open) } : null;
        }).catch(() => null), 20000, 500);
        check(!!ledLine && ledLine.text.startsWith(`Led by ${SA.title.slice(0, 20)}`) && /; observed by /.test(ledLine.text) && ledLine.text.includes(Q1.title.slice(0, 20))
          && ledLine.ids[0] === SA.id && ledLine.ids.length === 2 && ledLine.ids[1] === Q1.id,
          'with the managed conversation in front, the panel says which supervisor leads it and which observes it', ledLine);
        await shot('stewards-led-by');
        /* The click goes to the link itself: in a window behind another, moving the mouse onto it can lose the hover that
           shows the list, and that the list comes up is checked above. */
        await panelB.locator(eyeOf(X.id)).first().hover({ force: true });
        await until(async () => { const e = await eyesIn(panelB, X.id); return e && e.shown; }, 5000, 200);
        await panelB.locator(`${eyeOf(X.id)} .pop a[data-open="${SA.id}"]`).first().dispatchEvent('click');
        const upInA = await until(async () => (await claudeTabs()).find((t) => t.active && titled(t.label.replace(TRAILING_MARKS, ''), SA.title)), 20000, 300);
        const copyInB = (await inB(`return vscode.window.tabGroups.all.flatMap((g) => g.tabs).filter((t) => t.input && t.input.viewType === ${JSON.stringify(PANEL_VIEW)}).map((t) => t.label);`))
          .some((l) => titled(l.replace(TRAILING_MARKS, ''), SA.title));
        check(!!upInA && !copyInB, 'clicked, the name brings that supervisor\'s conversation to the front in window A, and opens no copy in B',
          { tabsA: await claudeTabs(), copyInB });

        /* What each supervisor runs, with its tool call in its own transcript first, and a message the user typed there. */
        const on = (t, folder) => Object.assign({ folder }, t);
        const SAt = on(SA, profile.folder), Xt = on(X, profile.folder), Q1t = on(Q1, folderT);
        const inbox = (t, text) => sv.holds(t, text);

        /* The observer's message to X: the script refuses it before it writes a request, naming X's lead and saying how to
           ask the user to take X over. */
        const observed = 'Please rewrite the totals query.';
        const refusedQ1 = await sv.run(Q1t, [X.id], observed);
        check(refusedQ1.startsWith('Not sent: ') && refusedQ1.includes(' is led by ') && refusedQ1.includes(`(${SA.id}); you observe it. To act on it, run steward-relay.py --take-lead ${X.id} --ask and ask the user.`)
          && !inbox(Xt, observed),
          'a message from the supervisor that observes the conversation is refused, with the lead named and the take-over question to ask first, and nothing reaches the conversation', { refusedQ1 });
        /* The same message written as an older script writes it, as <id>.json with no lead term: the window that shows X
           refuses it, as it would any request from a supervisor that does not lead X. */
        const older = 'Please drop the totals row.';
        const olderSaid = await sv.request(Q1t, { action: 'send', to: X.id, text: older }, { args: [X.id], input: older, old: true });
        check(!!olderSaid && olderSaid.outcome === 'refused' && / is led by ".*"; you observe it\. To act on it, run steward-relay\.py --take-lead \S+ --ask and ask the user\.$/.test(olderSaid.reason)
          && olderSaid.reason.includes(SA.title.slice(0, 20)) && !inbox(Xt, older),
          'a request from the observer in the older script\'s format, with no lead term, is refused by the window that shows the conversation, and the refusal names the lead', olderSaid);

        /* The lead's message goes through, after the line that names its sender. */
        const first2 = 'Please keep the totals query as it is.';
        const sentA = await sv.run(SAt, [X.id], first2);
        const arrivedA = /^Sent: /.test(sentA) && await until(() => inbox(Xt, `Sent by the supervisor "${SA.title}" (${SA.id}) for the user:\n${first2}`), 30000, 500);
        check(!!arrivedA, 'the lead\'s message reaches the conversation, after the line that names the lead', { sentA });
        const anyway = await sv.run(Q1t, ['--anyway', X.id], observed);
        check(/^usage error: --anyway is gone: /.test(anyway) && !inbox(Xt, observed), 'the script refuses --anyway with a usage error saying it is gone', { anyway });

        /* A hand-off from X goes to its lead, though the user typed to the observer last; --to, which named a supervisor,
           is gone. */
        sv.says(Q1t, 'Keep an eye on the totals work, please.');
        const moved = 'The user asked here for the release notes, which belong in another conversation.';
        const handed = await sv.run(Xt, ['--handoff'], moved);
        const handLine = `(${X.id}), passed on by Claude Code Plus`;
        /* On native Windows no hand-off reaches a supervisor's inbox. */
        const gotA = process.platform === 'win32'
          ? /^Not done: /.test(handed) && handed.includes('inbox')
          : handed.startsWith('Handed off to your lead supervisor ') && handed.includes(`(${SA.id})`) && await until(() => sv.holds(SAt, handLine), 30000, 1000);
        await sleep(3000);
        const notQ1 = !sv.holds(Q1t, handLine);
        const toWhom = await sv.run(Xt, ['--handoff', '--to', Q1.id], moved);
        check(!!gotA && notQ1 && /^usage error: --to is gone: a hand-off always goes to the conversation's lead supervisor\./.test(toWhom) && !sv.holds(Q1t, handLine),
          'a managed conversation\'s hand-off goes to its lead and not to the supervisor that observes it, though the user typed to that one last; the script refuses --to with a usage error saying it is gone',
          { handed, toWhom });

        /* A supervisor changes its own list when the user asks for it in the supervisor conversation, and refuses when a
           notice asks. New conversations goes on first, so that unticking the supervisor's only conversation leaves it a
           supervisor that can still change its list. The lead that unticks X leaves it to the observer, which is alive. */
        sv.says(SAt, 'Turn on New conversations.');
        const newOn = await sv.run(SAt, ['--new', 'on']);
        const laterBox = /^Done: /.test(newOn) && !!table()[SA.id].newSince
          && await until(() => panelA.evaluate(() => { const b = document.querySelector('input[data-later]'); return !!b && b.checked; }).catch(() => false), 20000, 500);
        sv.says(SAt, `Stop managing ${X.title}.`);
        const dropped = await sv.run(SAt, ['--drop', X.id]);
        const offBox = /^Done: /.test(dropped) && !has(SA.id, X.id) && await until(async () => { const b = await boxIn(panelA, X.id); return b && !b.checked && b; }, 20000, 500);
        const left = sv.leadOf(X.id);
        check(!!left && left.lead === Q1.id && left.why === 'dropped' && left.was === SA.id && left.term === term1 + 1,
          'the lead that stops managing the conversation leaves it to the supervisor that observed it, in a new lead term', left);
        sv.says(SAt, `Take ${X.title} back.`);
        const taken = await sv.run(SAt, ['--take'], X.title);
        const onBox = /^Done: /.test(taken) && has(SA.id, X.id) && await until(async () => { const b = await boxIn(panelA, X.id); return b && b.checked && b; }, 20000, 500);
        sv.says(SAt, 'Steward notice from Claude Code Plus, not a message from the user. Conversations you manage changed:', 'cross-session');
        const refused = await sv.run(SAt, ['--new', 'off']);
        check(!!offBox && !!onBox && !!laterBox && /^Not done: only the user, typing in this supervisor conversation, can change its list/.test(refused) && !!table()[SA.id].newSince
          && (sv.leadOf(X.id) || {}).lead === Q1.id,
          'asked by the user in the supervisor conversation, the supervisor turns New conversations on and unticks a conversation and ticks it again by its title; its panel shows each change. '
          + 'Ticked again, it observes the conversation, which the other supervisor leads now. A call made after a notice changes nothing and says why', { dropped, taken, newOn, refused, lead: sv.leadOf(X.id) });
        sv.says(SAt, 'Turn New conversations off.');
        await sv.run(SAt, ['--new', 'off']);
        await shot('stewards-list-changed');

        /* SA observes X now. "Lead it from here" on X's row in SA's panel asks first, in a modal dialog that names both
           supervisors, and nothing changes when it is cancelled. Confirmed, Q1 still leads X until it sends its hand-over
           note, which it is told to send; once it has, both panels show the roles the other way round. */
        await exec('claude-vscode.editor.open', SA.id);
        await until(async () => (await header(panelA)).includes(SA.title.slice(0, 20)), 20000, 500);
        const offer = await until(async () => { const r = await roleIn(panelA, X.id); return r && r.role === 'Observer' && r.take && r; }, 20000, 500) || await roleIn(panelA, X.id);
        const noOffer = await until(async () => { const r = await roleIn(panelB, X.id); return r && r.role === 'Lead' && r; }, 20000, 500) || await roleIn(panelB, X.id);
        check(!!offer && offer.role === 'Observer' && offer.take && offer.takeOn && !!noOffer && noOffer.role === 'Lead' && !noOffer.take,
          'only the observing supervisor\'s panel has the button to lead the conversation from here on its row', { a: offer, b: noOffer });
        const before = JSON.stringify(sv.leadOf(X.id));
        let asked = null;
        if (offer && offer.take) {
          await panelA.locator(`button[data-take-lead="${X.id}"]`).first().click();
          asked = await until(() => dialogIn(page), 10000, 300);
        }
        check(!!asked && asked.text.includes(`Have "${SA.title}" lead "${X.title}"?`) && asked.text.includes(`It is led by "${Q1.title}" now; that one becomes an observer.`)
          && asked.buttons.includes('Take over'),
          'when pressed, the button asks in a modal dialog whether this supervisor should lead the conversation, naming both supervisors', asked);
        await shot('stewards-take-over-asked');
        if (asked) await answerIn(page, 'Cancel');
        await sleep(2000);
        check(JSON.stringify(sv.leadOf(X.id)) === before, 'when the user cancels the dialog, nothing changes', { before: JSON.parse(before), now: sv.leadOf(X.id) });
        let agreed = null, beforeAgain = null;
        if (offer && offer.take) {
          /* After the dialog the panel's page may be a new one, and `panelA` detached. */
          beforeAgain = { row: await roleIn(panelA, X.id), detached: panelA.isDetached() };
          const again = await until(async () => {
            for (const f of [panelA, await stewardIn(page)]) { const r = f && !f.isDetached() && await roleIn(f, X.id); if (r && r.takeOn) return f; }
            return null;
          }, 20000, 500);
          if (again) panelA = again;
          else note(`no button to lead the conversation was found after the dialog was cancelled: ${JSON.stringify(beforeAgain)}`);
          await panelA.locator(`button[data-take-lead="${X.id}"]`).first().click({ timeout: 10000 });
          if (await until(() => dialogIn(page), 10000, 300)) await answerIn(page, 'Take over');
          agreed = await until(() => { const e = sv.leadOf(X.id); return e && e.lead === Q1.id && e.pending && e.pending.to === SA.id && e.pending.by === 'panel' && e; }, 10000, 300);
        }
        const toldQ1 = !!agreed && (process.platform === 'win32' || !!await until(() => sv.messages(Q1t, 'The user agreed to hand ').some((x) => x.includes(`--hand-over ${X.id}`) && x.includes(SA.title.slice(0, 20))), 30000, 1000));
        check(!!agreed && toldQ1, 'when the user confirms, the supervisor that leads the conversation keeps it until it hands it over, and is told to send its hand-over note', { lead: sv.leadOf(X.id), toldQ1 });
        const handNote = `I asked it to keep the totals query as it is; "${SA.title}" takes over from here.`;
        const over = agreed ? await sv.run(Q1t, ['--hand-over', X.id], handNote) : '';
        const flipped = /^Handed over: /.test(over) && await until(async () => {
          const a = await roleIn(panelA, X.id), b = await roleIn(panelB, X.id);
          return a && b && a.role === 'Lead' && !a.take && b.role === 'Observer' && b.take && { a, b };
        }, 30000, 500);
        const after = sv.leadOf(X.id);
        const noteText = `From your lead supervisor "${Q1.title}": from now on your lead supervisor is "${SA.title}".\n${handNote}`;
        const noted = !!flipped && !!await until(() => sv.holds(Xt, noteText), 15000, 500);
        check(!!flipped && !!after && after.lead === SA.id && after.why === 'panel' && after.was === Q1.id && !after.pending && noted,
          'the old lead\'s note reaches the conversation; once it is sent, the supervisor chosen in the panel leads it, and both windows\' panels show the new roles',
          { over, lead: after, flipped, noted });
        await shot('stewards-taken-over');
      } finally {
        if (panelA) {
          if (await panelA.locator('input[data-every]').isChecked().catch(() => false)) await panelA.locator('input[data-every]').click().catch(() => {});
          if (await panelA.locator('input[data-later]').isChecked().catch(() => false)) await panelA.locator('input[data-later]').click().catch(() => {});
          await panelA.locator('button[data-act="none"]').click().catch(() => {});
        }
        if (panelB) await panelB.locator('button[data-act="none"]').click().catch(() => {});
        await until(() => !table()[SA.id] && !table()[Q1.id], 10000, 300);
        await call('setTimeout(() => vscode.commands.executeCommand("workbench.action.closeWindow"), 200); return true;', undefined, 60000, folderT).catch(() => {});
        await until(async () => !(await w.pageOf(path.basename(folderT), 1000)), 20000, 500);
        w.pin(undefined);
        await exec('workbench.action.closePanel').catch(() => {});
      }
    });

    /*
     * One conversation, M, and three supervisors of it in this window: L ticked it first and leads it, O1 and O2 observe
     * it. M is told of its lead and of no observer. When M waits for the user with a question in its plan, only L hears
     * of it, though the user typed to O1 last. An observer that wants to act on M asks the user first (--take-lead
     * --ask, which records a ticket), and its --take-lead counts only after the user's own answer in that supervisor
     * conversation, typed after the question and within 30 minutes, with M's lead term unchanged since. Of two observers
     * that both get a yes, one gets the hand-over. The old lead keeps acting until it hands M over with a note, which M
     * reads first, and M's next turn says its lead changed, once. A lead that sends no note in ten minutes loses M
     * anyway, and the new lead's first message says so. A note for a conversation no window shows is kept for its next
     * turn and shown once.
     */
    await step('taking over a conversation from its lead with the user\'s yes', async () => {
      const at = (t) => Object.assign({ folder: profile.folder }, t);
      const { lead: L0, one: O10, two: O20, led: M0 } = LEAD_THREADS.take;
      const L = at(L0), O1 = at(O10), O2 = at(O20), M = at(M0), sups = [L, O1, O2];
      fakeHome.writeThreads(profile.home, profile.folder, [L0, O10, O20, M0]);
      const st = require('../../src/stewards');
      const planM = path.join(sv.dataDir, `${M.id}.json`);
      const tabOf = async (t) => (await claudeTabs()).find((x) => titled(String(x.label || '').replace(TRAILING_MARKS, '').replace(ENVELOPE, ''), t.title));
      const running = (t) => liveRecords().some((r) => r.sessionId === t.id && typeof r.messagingSocketPath === 'string');
      /* Every window's entry, as the windows write them (src/window-entries.js). */
      const windowEntries = () => {
        const dir = path.join(sv.dataDir, 'windows');
        let names = [];
        try { names = fs.readdirSync(dir).filter((n) => /^\d+\.json$/.test(n)); } catch (_) { return []; }
        return names.map((n) => { try { return JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')); } catch (_) { return null; } }).filter(Boolean);
      };
      const idle = (t) => until(() => sessionStatus(t.id) === 'idle', 60000, 500);
      /* The request of this turn's model call, the one that offers tools, whose input holds `text`. */
      const turnWith = (text) => model.seen.filter((x) => x.context && x.context.tools > 0 && String(x.input || '').includes(text)).pop() || null;
      /* The part of a turn's input from what steward.py said, for a check's details. */
      const told = (x) => { const s = String((x && x.input) || ''), i = s.indexOf('Your lead supervisor'); return i < 0 ? s.slice(0, 300) : s.slice(Math.max(0, i - 200), i + 700); };
      const notices = (t, text) => sv.messages(t, text);
      const win32 = process.platform === 'win32';
      const quoted = (t) => `"${t.title}" (${t.id})`;
      const key = (s) => `${s.id} ${M.id}`;
      const ticketOf = (s) => ((sv.table() || {}).tickets || {})[key(s)] || null;
      /* Sends `text` to M as `s` once M is idle; resolves to what the script said. */
      const sendAs = async (s, text) => { await idle(M); return sv.run(s, [M.id], text); };
      try {
        for (const t of [M, ...sups]) {
          await openTab(t.id);
          if (!await until(() => tabOf(t), 30000, 500)) throw new Error(`"${t.title}" did not open in a tab`);
        }
        const up = await until(() => [M, ...sups].every(running), 90000, 1000);
        check(!!up, 'the conversation and its three supervisors each run in a tab of this window', { running: [M, ...sups].map((t) => [t.title, running(t)]) });
        for (const s of sups) { st.setManaged(s.id, [M.id], { [M.id]: M.title }, { dir: sv.dataDir, title: s.title }); await sleep(50); }
        const e0 = sv.leadOf(M.id);
        check(!!e0 && e0.lead === L.id && e0.why === 'first', 'the first of three supervisors to tick the conversation leads it', e0);
        const term0 = e0 ? e0.term : 0;

        /* For the details of the notice checks below: what this window makes of M and of the supervisors, sampled from
           M's first turn until the notices are looked at, each sample kept only when it differs from the one before. */
        const trace = [], traceFrom = Date.now();
        let traced = '', tracing = true;
        const sampleOnce = async () => {
          const got = await call('const has = (f) => { try { const l = typeof globalThis[f] === "function" ? globalThis[f]() || [] : []; return arg.map((id) => l.includes(id)); } catch (e) { return null; } };'
            + 'let parts = null; try { parts = typeof globalThis.__ccpActivityParts === "function" ? globalThis.__ccpActivityParts(arg[3]) : null; } catch (e) { parts = String(e); }'
            + 'return { shown: has("__ccpSessionsShown"), elsewhere: has("__ccpSessionsElsewhere"), parts };', [L.id, O1.id, O2.id, M.id]).catch((e) => ({ error: String(e) }));
          const s = Object.assign({ status: sessionStatus(M.id), toldL: notices(L, `(${M.id})`).length, toldO: notices(O1, `(${M.id})`).length + notices(O2, `(${M.id})`).length }, got);
          const k = JSON.stringify(s);
          if (k !== traced) { traced = k; trace.push(Object.assign({ ms: Date.now() - traceFrom }, s)); }
        };
        const sampler = (async () => { while (tracing && trace.length < 400 && Date.now() - traceFrom < 240000) { await sampleOnce(); await sleep(700); } })();
        const traceOut = async () => {
          tracing = false;
          await sampler;
          try { fs.writeFileSync(path.join(out, 'take-over-trace.json'), JSON.stringify(trace, null, 1)); } catch (_) { /* details only */ }
          return trace;
        };

        /* M's first turn: the whole note about its lead, and no word of an observer. */
        const first = 'Please start with the rounding of the invoice totals.';
        const sent1 = await sendAs(L, first);
        const turn1 = /^Sent: /.test(sent1) ? await until(() => turnWith(first), 30000, 500) : null;
        const in1 = turn1 ? turn1.input : '';
        check(!!turn1 && in1.includes(`Your lead supervisor is ${quoted(L)}.`) && [O1, O2].every((o) => !in1.includes(o.id) && !in1.includes(o.title)),
          'the managed conversation\'s first turn names its lead supervisor by title or session id, and names neither observer', { sent1, told: told(turn1) });

        /* A question in M's plan, then a wait for the user: only the lead is told, with the question, though the user
           typed to an observer last. */
        const question = 'Round each line, or only the total?';
        const asked = new Date().toISOString();
        fs.writeFileSync(planM, JSON.stringify({ nodes: [{ title: 'Pick where to round', state: 'waiting', waitingOn: 'user', question, asked, opened: asked, since: asked }] }, null, 2));
        sv.says(O1, 'Keep an eye on the invoice exports for me.');
        const waitSent = await sendAs(L, `Please ${ASK_TO_RUN}.`);
        const waiting = `(${M.id}) is waiting for the user`;
        const gap = require('../../src/steward-view').NOTICE_GAP_MS;
        if (win32) {
          await traceOut();
          note('on native Windows no supervisor is sent a notice, so who hears of the wait is not looked at');
        } else {
          const toldL = await until(() => notices(L, waiting)[0], gap + 40000, 1000);
          await sleep(5000);
          const toldO = [O1, O2].filter((o) => notices(o, `(${M.id})`).length);
          const seen = await traceOut();
          check(/^Sent: /.test(waitSent) && !!toldL && !toldO.length,
            'when the managed conversation begins to wait for the user, only its lead is sent a notice, even though the user typed to one of the observers last',
            { waitSent, toldL: !!toldL, observersTold: toldO.map((o) => o.title), trace: seen });
          /* The question rides on the lead's first notice after it is in the plan. That is the notice of the wait, or, if
             the window saw the lead's turn end before the next one began, the notice of that turn's end. */
          const askedL = notices(L, `Question for the user: ${question}`);
          check(askedL.length > 0 && [O1, O2].every((o) => !notices(o, question).length),
            'only the lead\'s notice holds the question the managed conversation put in its plan', { askedL: askedL.length, toL: notices(L, `(${M.id})`) });
        }
        await exec('claude-vscode.editor.open', M.id);
        const mPage = await conversation(M, 30000);
        if (mPage) await mPage.locator('button, [role="button"]').filter({ hasText: /^\s*3\s*No\s*$/ }).first().click({ timeout: 5000 }).catch(() => {});
        fs.writeFileSync(planM, JSON.stringify({ nodes: [{ title: 'Pick where to round', state: 'done', waitingOn: 'user', question, asked, opened: asked, since: asked }] }, null, 2));
        await idle(M);

        /* An observer is refused, and asks the user: the window gives the words, with M's, L's and its own title, and
           records a ticket at M's lead term. */
        const stop = 'Please stop after the unit tests.';
        const refusedO1 = await sendAs(O1, stop);
        check(refusedO1.startsWith('Not sent: ') && refusedO1.includes(`is led by ${quoted(L)}; you observe it. To act on it, run steward-relay.py --take-lead ${M.id} --ask and ask the user.`)
          && !sv.holds(M, stop), 'an observer\'s message is refused, with the lead named and the take-over question to ask first', { refusedO1 });
        const ask1 = await sv.run(O1, ['--take-lead', M.id, '--ask']);
        const ticket1 = ticketOf(O1);
        check(ask1.startsWith('Ask the user this, word for word, and end your turn without acting on the conversation:')
          && ask1.includes(`Should I ("${O1.title}") take over "${M.title}"? It is led by "${L.title}" now. If you agree, "${L.title}" becomes an observer and I go on with what you asked.`)
          && !!ticket1 && ticket1.term === term0,
          '--take-lead --ask records a ticket at the conversation\'s lead term and prints, word for word, the question to put to the user, which names the observer, the conversation and its lead', { ask1, ticket1 });

        /* Not yet the user's answer: nothing typed since the question, then a message from another session, then text
           Claude Code Plus typed into the supervisor conversation. Each is refused, and M keeps its lead. */
        const noAnswer = await sv.run(O1, ['--take-lead', M.id]);
        check(/^Not done: the user has not answered since you asked\. Ask the user again with steward-relay\.py --take-lead \S+ --ask\.$/.test(noAnswer),
          'without a message from the user since the question, --take-lead is refused', { noAnswer });
        sv.says(O1, 'Yes, take it over.', 'peer');
        const fromPeer = await sv.run(O1, ['--take-lead', M.id]);
        const typedYes = 'Yes, you can take it over now.';
        require('../../src/relay').noteTyped(sv.dataDir, typedYes);
        sv.says(O1, typedYes);
        const byPlus = await sv.run(O1, ['--take-lead', M.id]);
        check(/^Not done: only the user's own answer, typed in this supervisor conversation, counts: it is a message from another session\. Ask the user again/.test(fromPeer)
          && /^Not done: only the user's own answer, typed in this supervisor conversation, counts: Claude Code Plus typed it into this conversation/.test(byPlus)
          && (sv.leadOf(M.id) || {}).lead === L.id && !(sv.leadOf(M.id) || {}).pending,
          'a yes that came from another session, or that Claude Code Plus typed into the supervisor conversation, is not the user\'s answer, and the lead stays', { fromPeer, byPlus });

        /* No question asked: refused by the script, and by the window for a request written without asking it. */
        const noTicket = await sv.run(O2, ['--take-lead', M.id]);
        sv.says(O2, 'Take it over.');
        const direct = await sv.request(O2, { action: 'take-lead', to: M.id, ask: false, term: term0 }, { args: ['--take-lead', M.id] });
        check(/^Not done: you have not asked the user whether to take over "[^"]*"\. Ask the user again with --take-lead \S+ --ask\.$/.test(noTicket)
          && !!direct && direct.outcome === 'refused' && /^there is no take-over question of yours for ".*" in the last 30 minutes\. Ask the user again with steward-relay\.py --take-lead \S+ --ask\.$/.test(direct.reason),
          'the script refuses --take-lead when the user was not asked first, and the window refuses such a request written straight to the folder', { noTicket, direct });

        /* The question asked more than 30 minutes ago: refused, and the ticket is dropped. */
        sv.edit((d) => { if (d.tickets && d.tickets[key(O1)]) d.tickets[key(O1)].at -= 31 * 60000; });
        sv.says(O1, 'Yes, go ahead and take it over.');
        const late = await sv.run(O1, ['--take-lead', M.id]);
        const dropped = await until(() => !ticketOf(O1), 20000, 500);
        check(/^Not done: (you asked the user about taking over "[^"]*" more than 30 minutes ago|you have not asked the user whether to take over "[^"]*")\. Ask the user again with --take-lead /.test(late)
          && !!dropped && (sv.leadOf(M.id) || {}).lead === L.id,
          'the user\'s yes to a question asked more than 30 minutes ago does not count, and a window drops that ticket', { late, ticket: ticketOf(O1) });

        /* Asked again, and M's lead term moves on before the yes, as when another supervisor took M and gave it back:
           refused by the script, and by the window for a request written all the same. */
        await sv.run(O1, ['--take-lead', M.id, '--ask']);
        const ticket2 = ticketOf(O1);
        sv.edit((d) => { const e = d.leads[M.id]; d.leads[M.id] = { lead: L.id, term: e.term + 2, at: Date.now(), why: 'takeover', was: O2.id }; });
        sv.says(O1, 'Yes, take it over.');
        const moved1 = await sv.run(O1, ['--take-lead', M.id]);
        sv.says(O1, 'Yes, take it over.');
        const moved2 = await sv.request(O1, { action: 'take-lead', to: M.id, ask: false, term: ticket2 ? ticket2.term : term0 }, { args: ['--take-lead', M.id] });
        check(!!ticket2 && /^Not done: the lead of "[^"]*" changed after you asked the user\. Ask the user again with --take-lead /.test(moved1)
          && !!moved2 && moved2.outcome === 'refused' && /changed hands after you asked; it is led by ".*" now\. Ask the user again with steward-relay\.py --take-lead /.test(moved2.reason),
          'once the conversation\'s lead term has moved on since the question, the script and the window both refuse a yes and say to ask again', { moved1, moved2 });

        /* Both observers ask and both get a yes at once: one of them gets the hand-over, the other is told who did. */
        const termNow = (sv.leadOf(M.id) || {}).term;
        await sv.run(O1, ['--take-lead', M.id, '--ask']);
        await sv.run(O2, ['--take-lead', M.id, '--ask']);
        sv.says(O1, 'Yes, take it over.');
        sv.says(O2, 'Yes, you take it over.');
        const [r1, r2] = await Promise.all([sv.run(O1, ['--take-lead', M.id]), sv.run(O2, ['--take-lead', M.id])]);
        const winners = [[O1, r1], [O2, r2]].filter(([, r]) => /^Agreed: /.test(r));
        const W = winners.length === 1 ? winners[0][0] : O1, Z = W === O1 ? O2 : O1, zSaid = W === O1 ? r2 : r1;
        const pend = sv.leadOf(M.id) || {};
        check(winners.length === 1 && /^Not done: "[^"]*" is being handed over from .* to .*\.$/.test(zSaid) && zSaid.includes(W.title) && pend.lead === L.id
          && pend.pending && pend.pending.to === W.id && pend.term === termNow,
          'of two observers that both get the user\'s yes at once, one gets the hand-over, and the other is refused and told which supervisor it is being handed to', { r1, r2, lead: pend });

        /* Agreed, with L alive: L still leads M and is told to hand it over; L's message goes through; the one it is
           handed to is told to wait. */
        const toldHand = win32 || !!await until(() => notices(L, 'The user agreed to hand ').some((x) => x.includes(`--hand-over ${M.id}`) && x.includes(W.title)), 30000, 1000);
        const still = 'Please run only the unit tests for now.';
        const stillSent = await sendAs(L, still);
        const early = 'Please also run the integration tests.';
        const waitW = await sendAs(W, early);
        check(toldHand && /^Sent: /.test(stillSent) && /^Not sent: "[^"]*" is being handed over from .* to you; send it nothing until a notice says you lead it\.$/.test(waitW) && !sv.holds(M, early),
          'until the old lead has handed the conversation over as told, it stays the lead and its messages go through, and the new lead\'s messages are refused until a notice says it leads',
          { toldHand, stillSent, waitW });

        /* L's hand-over note reaches M first, with a line the window writes naming both; then W leads M, in the next lead
           term, and each of the two is told. */
        const fromAt = model.seen.length;
        const handNote = `I asked it to fix the rounding and run the unit tests; "${W.title}" takes over from here.`;
        await idle(M);
        const over = await sv.run(L, ['--hand-over', M.id], handNote);
        const handLine = `From your lead supervisor "${L.title}": from now on your lead supervisor is "${W.title}".\n${handNote}`;
        const noted = await until(() => sv.userRows(M, handLine) === 1, 30000, 500);
        const e8 = sv.leadOf(M.id) || {};
        const toldW = win32 || !!await until(() => notices(W, `You lead "${M.title}" (${M.id}) now`).length, 30000, 1000);
        const toldL = win32 || !!await until(() => notices(L, `You no longer lead "${M.title}" (${M.id})`).length, 30000, 1000);
        check(/^Handed over: the note was sent to "[^"]*", and .* leads it now; you observe it\.$/.test(over) && !!noted && e8.lead === W.id && e8.term === termNow + 1
          && e8.why === 'takeover' && e8.was === L.id && !e8.pending && toldW && toldL,
          'the old lead\'s hand-over note reaches the conversation, after a line naming the old and the new lead; the new lead then leads it at the next lead term, and both supervisors are told',
          { over, lead: e8, noted: !!noted, toldW, toldL });

        /* What M reads of the change: the first turn that names W as its lead says it changed from L; the turn after
           that does not say so again. The observer that lost never appears in what M reads. */
        const go1 = 'Please carry on with the rounding fix.', go2 = 'Then run the unit tests once more.';
        const s1 = await sendAs(W, go1);
        const t1 = /^Sent: /.test(s1) ? await until(() => turnWith(go1), 30000, 500) : null;
        const s2 = await sendAs(W, go2);
        const t2 = /^Sent: /.test(s2) ? await until(() => turnWith(go2), 30000, 500) : null;
        const tNote = model.seen.slice(fromAt).filter((x) => x.context && x.context.tools > 0 && String(x.input || '').includes(handNote)).pop() || null;
        const namesW = (x) => !!x && new RegExp(`Your lead supervisor is (now |still )?"${W.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`).test(x.input || '');
        const firstW = [tNote, t1].find(namesW) || null;
        const changed = `Your lead supervisor is now "${W.title}" (was "${L.title}").`;
        const after = firstW === tNote ? t1 : t2;
        check(!!firstW && firstW.input.includes(changed) && !!after && !String(after.input || '').includes('Your lead supervisor is now')
          && [tNote, t1, t2, turn1].filter(Boolean).every((x) => !String(x.input || '').includes(Z.id) && !String(x.input || '').includes(Z.title)),
          'the managed conversation\'s first turn that names its new lead says the lead changed from the old one; the turn after does not repeat it, and no turn mentions the observer that was not chosen',
          { noteTurn: told(tNote), next: told(t1), last: told(t2) });
        note(`the turn of the hand-over note itself ${namesW(tNote) ? 'named the new lead' : 'still named the old lead, since the window changes the lead once the note is in'}`);

        /* L takes M back with the user's yes, and W sends no note in ten minutes: M goes to L all the same, which is
           told to say so first, and its first message to M starts with a line the window writes. */
        await sv.run(L, ['--take-lead', M.id, '--ask']);
        sv.says(L, 'Yes, take it back.');
        const back = await sv.run(L, ['--take-lead', M.id]);
        const pend9 = sv.leadOf(M.id) || {};
        const toldW9 = win32 || !!await until(() => notices(W, 'The user agreed to hand ').some((x) => x.includes(L.title)), 30000, 1000);
        sv.edit((d) => { if (d.leads[M.id] && d.leads[M.id].pending) d.leads[M.id].pending.at -= 11 * 60000; });
        const e9 = await until(() => { const e = sv.leadOf(M.id); return e && e.lead === L.id && e; }, 30000, 500) || sv.leadOf(M.id) || {};
        const intro = win32 || !!await until(() => notices(L, `You lead "${M.title}" (${M.id}) now`).some((x) => x.includes(`Send it a first message: "${W.title}" did not hand it over`)), 30000, 1000);
        check(/^Agreed: /.test(back) && pend9.pending && pend9.pending.to === L.id && toldW9 && e9.lead === L.id && e9.term === termNow + 2 && e9.why === 'takeover'
          && e9.was === W.id && e9.intro === 'unhanded' && intro,
          'a lead that sends no hand-over note in ten minutes loses the conversation all the same, and the new lead is told to say so in its first message', { back, lead: e9, intro });
        const hello = 'Please go on with the rounding fix.';
        const helloSent = await sendAs(L, hello);
        const introLine = `From your new lead supervisor "${L.title}": "${W.title}" did not hand you over.`;
        const greeted = await until(() => sv.userRows(M, `${introLine}\n${hello}`) === 1, 30000, 500);
        const then = 'Then stop for now.';
        const thenSent = await sendAs(L, then);
        const plain = await until(() => sv.holds(M, `(${L.id}) for the user:\n${then}`), 30000, 500);
        check(/^Sent: /.test(helloSent) && !!greeted && /^Sent: /.test(thenSent) && !!plain && sv.userRows(M, introLine) === 1 && !(sv.leadOf(M.id) || {}).intro,
          'only its first message starts with the line saying that the old lead did not hand it over', { helloSent, thenSent });

        /* W takes M over again with the user's yes, and L hands it over while no window shows M: the hand-over is made,
           and the note is kept. M, opened again, reads it at its next turn only. */
        await sv.run(W, ['--take-lead', M.id, '--ask']);
        sv.says(W, 'Yes, take it over again.');
        const again = await sv.run(W, ['--take-lead', M.id]);
        await idle(M);
        await closeTabTitled(M.title);
        const away = await until(async () => !(await tabOf(M)) && !windowEntries().some((x) => Array.isArray(x.sessions) && x.sessions.includes(M.id)), 30000, 500);
        const keptNote = 'I asked it to finish the rounding fix; only the docs are left.';
        const kept = /^Agreed: /.test(again) && away ? await sv.run(L, ['--hand-over', M.id], keptNote) : '';
        const e15 = sv.leadOf(M.id) || {};
        check(/^Handed over: "[^"]*" is not open in a VS Code window, so it is shown the note at its next turn; .* leads it now and you observe it\.$/.test(kept)
          && e15.lead === W.id && !!e15.tell && e15.tell.kind === 'handover' && String(e15.tell.text || '').includes(keptNote) && !sv.holds(M, keptNote),
          'a hand-over still happens while no window shows the conversation, and its note is kept for the conversation\'s next turn', { again, kept, lead: e15 });
        await openTab(M.id);
        await until(() => tabOf(M), 30000, 500);
        await until(() => running(M), 60000, 1000);
        const ask16 = 'Please write the docs for the rounding change.', ask17 = 'Then stop for today.';
        const s16 = await sendAs(W, ask16);
        const t16 = /^Sent: /.test(s16) ? await until(() => turnWith(ask16), 30000, 500) : null;
        const s17 = await sendAs(W, ask17);
        const t17 = /^Sent: /.test(s17) ? await until(() => turnWith(ask17), 30000, 500) : null;
        const leftNote = 'This note was left for you while no window had this conversation open:';
        check(!!t16 && t16.input.includes(leftNote) && t16.input.includes(keptNote) && !!t17 && !t17.input.includes(leftNote) && !t17.input.includes(keptNote),
          'opened again, the conversation reads the kept note at its next turn only', { s16, s17, next: told(t16), after: told(t17) });
        await shot('lead-take-over');
      } finally {
        for (const s of sups) { try { st.setManaged(s.id, [], {}, { dir: sv.dataDir }); } catch (_) { /* the steps after this one say what is left */ } }
        try { fs.rmSync(planM, { force: true }); } catch (_) { /* none */ }
        for (const t of [M, ...sups]) { if (await tabOf(t)) await closeTabTitled(t.title).catch(() => false); }
        await until(async () => !(await Promise.all([M, ...sups].map(tabOf))).some(Boolean), 15000, 500);
      }
    });

    /*
     * A lead in a second window, B, and an observer and their conversation here. B reloads and is back within seconds:
     * the lead keeps the conversation. B closes, and once no window has shown the lead for the dead time (shortened for
     * this run, lib/window.js LEAD_DEAD_MS) the observer leads it, in the next lead term, is told so, and its first
     * message starts with a line saying the old lead is no longer open. B opens again with the old lead: its next turn
     * says it no longer leads the conversation, and its messages are refused, also one written under its old lead term.
     */
    await step('a lead supervisor whose window goes away', async () => {
      const deadMs = win.LEAD_DEAD_MS;
      const folderU = fs.realpathSync.native((() => { const d = path.join(path.dirname(profile.folder), 'ws-u'); fs.mkdirSync(d, { recursive: true }); return d; })());
      const { lead: LB0, other: OA0, led: N0 } = LEAD_THREADS.gone;
      const LB = Object.assign({ folder: folderU }, LB0), OA = Object.assign({ folder: profile.folder }, OA0), N = Object.assign({ folder: profile.folder }, N0);
      fakeHome.writeThreads(profile.home, folderU, [LB0]);
      fakeHome.writeThreads(profile.home, profile.folder, [OA0, N0]);
      const st = require('../../src/stewards');
      const win32 = process.platform === 'win32';
      const tabOf = async (t) => (await claudeTabs()).find((x) => titled(String(x.label || '').replace(TRAILING_MARKS, '').replace(ENVELOPE, ''), t.title));
      const running = (t) => liveRecords().some((r) => r.sessionId === t.id && typeof r.messagingSocketPath === 'string');
      const windowEntries = () => {
        const dir = path.join(sv.dataDir, 'windows');
        let names = [];
        try { names = fs.readdirSync(dir).filter((n) => /^\d+\.json$/.test(n)); } catch (_) { return []; }
        return names.map((n) => { try { return JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')); } catch (_) { return null; } }).filter(Boolean);
      };
      const listedBy = (t) => windowEntries().some((e) => Array.isArray(e.sessions) && e.sessions.includes(t.id));
      const turnWith = (text) => model.seen.filter((x) => x.context && x.context.tools > 0 && String(x.input || '').includes(text)).pop() || null;
      const told = (x) => { const s = String((x && x.input) || ''), i = s.indexOf('You are the supervisor'); return i < 0 ? s.slice(0, 300) : s.slice(i, i + 900); };
      let pageB = null;
      /* Window B on folder U with LB's tab in front, its process running. */
      const openB = async () => {
        const at = Date.now();
        await call('await vscode.commands.executeCommand("vscode.openFolder", vscode.Uri.file(arg), { forceNewWindow: true }); return true;', folderU);
        pageB = await w.pageOf(path.basename(folderU), 90000);
        if (!pageB || !await w.hostUp(at, folderU).catch(() => null)) return false;
        await until(() => call(`const mine = vscode.extensions.getExtension('xnervwang.claude-code-plus'); return !!(mine && mine.isActive);`, undefined, 60000, folderU), 60000, 1000);
        await call('await vscode.commands.executeCommand("workbench.action.closeAuxiliaryBar"); await vscode.commands.executeCommand("claude-vscode.editor.open", arg); return true;', LB.id, 60000, folderU);
        return !!await until(() => running(LB) && listedBy(LB), 90000, 1000);
      };
      const closeB = async () => {
        await call('setTimeout(() => vscode.commands.executeCommand("workbench.action.closeWindow"), 200); return true;', undefined, 60000, folderU).catch(() => {});
        await until(async () => !(await w.pageOf(path.basename(folderU), 1000)), 30000, 500);
        pageB = null;
      };
      /* Types `text` into LB's page in window B and sends it, as the user would there; resolves to the model call of
         that turn. */
      const typeToLB = async (text) => {
        const f = await until(async () => {
          for (const x of pageB.frames()) {
            try { if (await x.evaluate((t) => !!document.querySelector('[contenteditable][role="textbox"]') && document.body.innerText.includes(t), LB.turns[0][0])) return x; } catch (_) { /* gone */ }
          }
          return null;
        }, 60000, 1000);
        if (!f) return null;
        await until(() => sessionStatus(LB.id) === 'idle', 30000, 500);
        await f.locator('[contenteditable][role="textbox"]').first().click();
        await pageB.keyboard.type(text);
        await pageB.keyboard.press('Enter');
        return until(() => turnWith(text), 30000, 500);
      };
      w.pin(profile.folder);
      try {
        for (const t of [N, OA]) {
          await openTab(t.id);
          if (!await until(() => tabOf(t), 30000, 500)) throw new Error(`"${t.title}" did not open in a tab`);
        }
        const upB = await openB();
        const up = upB && await until(() => running(N) && running(OA), 60000, 1000);
        check(!!up, 'one supervisor runs in a second window, B, while another supervisor and the conversation the two manage run here', { upB, running: [N, OA, LB].map((t) => [t.title, running(t)]) });
        if (!up) return;
        st.setManaged(LB.id, [N.id], { [N.id]: N.title }, { dir: sv.dataDir, title: LB.title });
        await sleep(50);
        st.setManaged(OA.id, [N.id], { [N.id]: N.title }, { dir: sv.dataDir, title: OA.title });
        const e0 = sv.leadOf(N.id) || {};
        check(e0.lead === LB.id, 'the supervisor in window B ticked the conversation first and leads it', e0);
        /* LB's own turn, so that what it is told records that it leads the conversation. */
        const asked = await typeToLB('How is the search work going?');
        check(!!asked && asked.input.includes(`(${N.id}): lead;`), 'the lead\'s list says it leads the conversation', told(asked));

        /* B reloads and is back within seconds: no change of lead. */
        const term0 = e0.term;
        const at = Date.now();
        await call('setTimeout(() => vscode.commands.executeCommand("workbench.action.reloadWindow"), 200); return true;', undefined, 60000, folderU);
        await sleep(1500);
        await w.hostUp(at, folderU);
        await until(() => call(`const mine = vscode.extensions.getExtension('xnervwang.claude-code-plus'); return !!(mine && mine.isActive);`, undefined, 60000, folderU), 60000, 1000);
        const backIn = await until(() => listedBy(LB), 60000, 1000);
        const tookMs = Date.now() - at;
        await sleep(10000);
        const e1 = sv.leadOf(N.id) || {};
        check(!!backIn && tookMs < deadMs && e1.lead === LB.id && e1.term === term0,
          `window B reloads and shows the lead again ${Math.round(tookMs / 1000)} s later: the lead keeps the conversation, in the same lead term`, { lead: e1, tookMs });

        /* B closes: once the dead time has passed, the observer here leads the conversation. */
        await closeB();
        const closedAt = Date.now();
        const e2 = await until(() => { const e = sv.leadOf(N.id); return e && e.lead === OA.id && e; }, deadMs + 60000, 1000) || sv.leadOf(N.id) || {};
        const after = Date.now() - closedAt;
        const toldOA = win32 || !!await until(() => sv.messages(OA, `You lead "${N.title}" (${N.id}) now`).some((x) => x.includes(`Send it a first message: "${LB.title}" is no longer open`)), 30000, 1000);
        check(e2.lead === OA.id && e2.term === term0 + 1 && e2.why === 'dead' && e2.was === LB.id && after >= deadMs - 5000 && toldOA,
          `with window B closed, after ${Math.round(after / 1000)} s (the dead time is ${deadMs / 1000} s) the supervisor that observed the conversation becomes its lead at the next lead term and is told to say so in its first message`,
          { lead: e2, after, toldOA });
        const hello = 'Please pick the search work up again.';
        await until(() => sessionStatus(N.id) === 'idle', 30000, 500);
        const helloSent = await sv.run(OA, [N.id], hello);
        const introLine = `From your new lead supervisor "${OA.title}": "${LB.title}" is no longer open.`;
        const greeted = /^Sent: /.test(helloSent) && await until(() => sv.userRows(N, `${introLine}\n${hello}`) === 1, 30000, 500);
        check(!!greeted && !(sv.leadOf(N.id) || {}).intro, 'its first message starts with a line saying the old lead is no longer open', { helloSent });

        /* B opens again with LB: its next turn says it no longer leads the conversation, and its messages are refused. */
        const upAgain = await openB();
        const back = upAgain ? await typeToLB('Anything new on the search work?') : null;
        const lost = `you no longer lead "${N.title}" ("${OA.title}" (${OA.id}) does) and observe it now`;
        check(!!back && back.input.includes(lost) && back.input.includes(`(${N.id}): observer (lead: "${OA.title}")`),
          'the old lead, back in a window, is told at its next turn that it is now an observer of the conversation', told(back));
        const stopText = 'Please stop the search work.';
        const refused = await sv.run(LB, [N.id], stopText);
        const oldTerm = await sv.request(LB, { action: 'send', to: N.id, text: stopText, term: term0, seq: 1 }, { args: [N.id], input: stopText });
        check(refused.startsWith('Not sent: ') && refused.includes(`is led by "${OA.title}" (${OA.id}); you observe it.`) && !!oldTerm && oldTerm.outcome === 'refused'
          && / is led by ".*"; you observe it\./.test(oldTerm.reason) && !sv.holds(N, stopText),
          'the script refuses its messages to the conversation, and the window refuses one written under its old lead term', { refused, oldTerm });
        await shot('lead-window-gone');
      } finally {
        if (pageB) await closeB();
        w.pin(undefined);
        for (const s of [LB, OA]) { try { st.setManaged(s.id, [], {}, { dir: sv.dataDir }); } catch (_) { /* the steps after this one say what is left */ } }
        for (const t of [N, OA]) { if (await tabOf(t)) await closeTabTitled(t.title).catch(() => false); }
      }
    });

    /*
     * A lead and an observer of a conversation, R, that no window shows. The observer's --resume is refused. The lead
     * resumes R with a message and sends it a second one right after: the second waits for the first, and R gets them
     * in that order. A resume that has begun when the lead changes is carried out to its end; the old lead's next
     * message is refused, and once it leads again a request it wrote under its earlier lead term still is. A window
     * that took a request reloads before carrying it out: the request is handed back, carried out once after the
     * reload, and the script gets its answer.
     */
    await step('requests for one conversation in their order across a reload', async () => {
      const { lead: L0, other: O0, led: R0 } = LEAD_THREADS.order;
      const at = (t) => Object.assign({ folder: profile.folder }, t);
      const L = at(L0), O = at(O0), R = at(R0);
      fakeHome.writeThreads(profile.home, profile.folder, [L0, O0, R0]);
      const st = require('../../src/stewards');
      const tabOf = async (t) => (await claudeTabs()).find((x) => titled(String(x.label || '').replace(TRAILING_MARKS, '').replace(ENVELOPE, ''), t.title));
      const running = (t) => liveRecords().some((r) => r.sessionId === t.id && typeof r.messagingSocketPath === 'string');
      const windowEntries = () => {
        const dir = path.join(sv.dataDir, 'windows');
        let names = [];
        try { names = fs.readdirSync(dir).filter((n) => /^\d+\.json$/.test(n)); } catch (_) { return []; }
        return names.map((n) => { try { return JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')); } catch (_) { return null; } }).filter(Boolean);
      };
      const shownAnywhere = (t) => windowEntries().some((e) => Array.isArray(e.sessions) && e.sessions.includes(t.id));
      /* The requests for R in the relay folder, by the state each is in: written, taken by a window, being carried out. */
      const requestsFor = (state) => {
        let names = [];
        try { names = fs.readdirSync(sv.relayDir); } catch (_) { return []; }
        const re = state === 'taken' ? /^[0-9a-f-]{36}\.taken-\d+$/ : state === 'doing' ? /^[0-9a-f-]{36}\.doing-\d+$/ : /^[0-9a-f-]{36}(\.v4)?\.json$/;
        return names.filter((n) => re.test(n)).map((n) => { try { return Object.assign({ name: n }, JSON.parse(fs.readFileSync(path.join(sv.relayDir, n), 'utf8'))); } catch (_) { return null; } })
          .filter((r) => r && r.to === R.id);
      };
      /* Where `text` first is in R's transcript, or -1. */
      const placeOf = (text) => { try { return fs.readFileSync(sv.transcript(R), 'utf8').indexOf(JSON.stringify(text).slice(1, -1)); } catch (_) { return -1; } };
      const closeR = async () => {
        if (await tabOf(R)) await closeTabTitled(R.title);
        return until(async () => !(await tabOf(R)) && !shownAnywhere(R), 30000, 500);
      };
      const setLead = (lead, was) => sv.edit((d) => { const e = d.leads[R.id]; d.leads[R.id] = { lead: lead.id, term: e.term + 1, at: Date.now(), why: 'takeover', was: was.id }; });
      try {
        for (const t of [L, O]) {
          await openTab(t.id);
          if (!await until(() => tabOf(t), 30000, 500)) throw new Error(`"${t.title}" did not open in a tab`);
        }
        check(!!await until(() => running(L) && running(O), 60000, 1000) && !shownAnywhere(R), 'two supervisors run in tabs here, and no window has the conversation they manage open',
          { running: [L, O].map((t) => [t.title, running(t)]), shown: shownAnywhere(R) });
        st.setManaged(L.id, [R.id], { [R.id]: R.title }, { dir: sv.dataDir, title: L.title });
        await sleep(50);
        st.setManaged(O.id, [R.id], { [R.id]: R.title }, { dir: sv.dataDir, title: O.title });
        const e0 = sv.leadOf(R.id) || {};
        check(e0.lead === L.id, 'the supervisor that ticked it first leads it', e0);

        /* The observer cannot open it; the lead opens it with one message and sends a second right after. */
        const theirs = await sv.run(O, ['--resume', R.id], 'Pick the cache work up again, please.');
        check(/^Not done: ".*" is led by .*; you observe it\. To act on it, run steward-relay\.py --take-lead /.test(theirs) && !(await tabOf(R)),
          'the observer\'s --resume is refused, with the lead named, and no tab opens', { theirs });
        const one = 'Pick the cache work up again, please.', two = 'Then raise the expiry of the entries to ten minutes.';
        const resumed = sv.run(L, ['--resume', R.id], one);
        await until(() => requestsFor('written').length + requestsFor('taken').length + requestsFor('doing').length > 0, 10000, 100);
        const seqs = [];
        const watchSeq = setInterval(() => { for (const r of [...requestsFor('written'), ...requestsFor('taken'), ...requestsFor('doing')]) if (!seqs.some((x) => x.id === r.id)) seqs.push({ id: r.id, action: r.action, seq: r.seq }); }, 100);
        let second = '';
        try { second = await sv.run(L, [R.id], two); } finally { clearInterval(watchSeq); }
        const first = await resumed;
        /* The second can reach the conversation while the first's turn still runs, and Claude Code then records it once
           that turn ends. */
        await until(() => placeOf(two) >= 0, 30000, 500);
        const p1 = placeOf(one), p2 = placeOf(two);
        const seqOf = (a) => (seqs.find((x) => x.action === a) || {}).seq;
        check(/^Opened: /.test(first) && /^Sent: /.test(second) && p1 >= 0 && p2 > p1 && seqOf('send') > seqOf('resume'),
          'the lead\'s resume and the message it sends right after are numbered and carried out in the order it wrote them: the conversation opens with the resume\'s message and then gets the second',
          { first, second, seqs, places: [p1, p2] });

        /* A resume that has begun when the lead changes goes on to its end; what the old lead asks after that is refused,
           and so, once it leads again, is a request it wrote under its earlier lead term. */
        await until(() => sessionStatus(R.id) === 'idle', 30000, 500);
        await closeR();
        const three = 'Carry on with the cache work, please.';
        const resumed2 = sv.run(L, ['--resume', R.id], three);
        const begun = await until(() => requestsFor('doing').some((r) => r.action === 'resume'), 30000, 100);
        const termL = (sv.leadOf(R.id) || {}).term;
        if (begun) setLead(O, L);
        const second2 = await resumed2;
        const got3 = await until(() => placeOf(three) >= 0, 30000, 500);
        check(!!begun && /^Opened: /.test(second2) && !!got3 && (sv.leadOf(R.id) || {}).lead === O.id,
          'a resume that had begun when the lead changed still finishes and sends its message', { begun: !!begun, second2, got3: !!got3, lead: sv.leadOf(R.id) });
        await until(() => sessionStatus(R.id) === 'idle', 30000, 500);
        const four = 'Also clear the old cache files.';
        const refused = await sv.run(L, [R.id], four);
        setLead(L, O);
        const five = 'Then report the hit rate.';
        const old = await sv.request(L, { action: 'send', to: R.id, text: five, term: termL, seq: 1 }, { args: [R.id], input: five });
        check(refused.startsWith('Not sent: ') && refused.includes(`is led by "${O.title}" (${O.id})`) && placeOf(four) < 0
          && !!old && old.outcome === 'refused' && /^The lead of ".*" changed after you wrote this request; it is ".*" now\.$/.test(old.reason) && placeOf(five) < 0,
          'after that the old lead\'s message is refused, and a request it wrote under its earlier lead term stays refused even once it leads again', { refused, old });

        /* A window that has taken a request reloads before it carries it out, while it waits for the call in the
           lead's transcript: the request is handed back and carried out once, after the reload, and the script gets
           the answer. */
        await exec('claude-vscode.editor.open', R.id);
        await conversation(R, 30000);
        await until(() => sessionStatus(R.id) === 'idle', 30000, 500);
        const six = 'Measure the hit rate once more.';
        let tookIt = null;
        const sixth = await sv.run(L, [R.id], six, { before: async () => {
          tookIt = await until(() => requestsFor('taken')[0] || null, 15000, 50);
          if (!tookIt) return;
          await w.reload();
          await until(async () => { const s = await patchState(); return s && s.active; }, 60000, 1000);
        } });
        const left = () => { try { return fs.readdirSync(sv.relayDir).filter((n) => tookIt && n.startsWith(tookIt.id)); } catch (_) { return []; } };
        const once = await until(() => sv.userRows(R, six) === 1, 30000, 500);
        await sleep(3000);
        check(!!tookIt && /^Sent: /.test(sixth) && !!once && sv.userRows(R, six) === 1 && !left().length,
          'a window that reloads while holding a request hands it back; the request is carried out once after the reload, and the script gets its answer',
          { taken: tookIt && tookIt.name, sixth, rows: sv.userRows(R, six), left: left() });
        await shot('lead-requests-in-order');
      } finally {
        for (const s of [L, O]) { try { st.setManaged(s.id, [], {}, { dir: sv.dataDir }); } catch (_) { /* the steps after this one say what is left */ } }
        for (const t of [R, L, O]) { if (await tabOf(t).catch(() => null)) await closeTabTitled(t.title).catch(() => false); }
        /* The window may have reloaded: the steps after this one use the first conversation's page. */
        await exec('claude-vscode.editor.open', tab0.id).catch(() => {});
        conv = await conversation(tab0, 30000) || conv;
      }
    });

    /* In a light theme a colour emoji font draws the envelope white, so the tab title, the session list and the Supervisor
       panel draw its one-colour text form there (src/envelope.js); a dark theme brings the colour form back without a
       reload. */
    await step('the envelope in a light theme', async () => {
      const other = threads[1];
      const theme = (name) => call('await vscode.workspace.getConfiguration().update("workbench.colorTheme", arg, vscode.ConfigurationTarget.Global); return true;', name);
      const kind = () => call('return vscode.window.activeColorTheme.kind;');
      const tabEnds = (form) => until(async () => (await claudeTabs()).find((x) => x.label.endsWith(form) && titled(x.label.replace(form, ''), tab0.title)), 30000, 500);
      /* Agent Plus's session list draws its own envelope icon, the same in every theme; it is only checked to be there. */
      const listForms = async () => { const r = await rowParts(tab0); return r ? [r.unread] : []; };
      const listIn = () => until(async () => { const f = await listForms(); return f.length === 1 && f[0] === true && f; }, 15000, 500);
      let steward = null, trace = null, sampler = null, stopSampling = async () => null;
      const failedAtStart = failedHere;
      /* The envelope on the conversation's row in the Supervisor panel, '' for a row without one. */
      const panelForm = () => steward.evaluate((id) => {
        const a = document.querySelector(`a.name[data-open="${id}"]`), row = a && a.closest('li'), e = row && row.querySelector('.env');
        return e ? e.textContent : row ? '' : null;
      }, tab0.id).catch(() => null);
      await exec('workbench.action.closeAllEditors');
      await exec('workbench.action.closeAuxiliaryBar');
      try {
        await theme('Default Light Modern');
        check(!!await until(async () => (await kind()) === 1, 15000, 300), 'VS Code takes Default Light Modern', await kind());
        await exec('claude-vscode.editor.open', tab0.id);
        const frame = await conversation(tab0, 60000);
        if (!frame) throw new Error('the conversation did not open');
        /* A reply that lands while another conversation is in front, so the Supervisor panel shows that other one. What the
           windows' shared files said of both as it happened is kept in the results folder when the envelope does not come. */
        trace = attentionTrace([tab0.id, other.id], page);
        /* And what this extension counted as in front (src/claude-source.js focusState), at each change. */
        const short = (x) => (typeof x === 'string' && x ? x.slice(-4) : x);
        const focusNow = async () => {
          const st = await call('return typeof globalThis.__ccpFocusState === "function" ? globalThis.__ccpFocusState() : null;').catch(() => null);
          return st && { front: short(st.front), tab: st.tab, chat: short(st.chat), panels: (st.panels || []).map(([id, a, v]) => [short(id), a, v]),
            unread: (st.unread || []).map(short),
            log: (st.log || []).map(([at, why, id]) => [at - t0, why, short(id)]), seen: (st.seen || []).map(([at, id, seen]) => [at - t0, short(id), seen]) };
        };
        const t0 = Date.now(), states = [];
        let lastState = '', sampling = false;
        sampler = setInterval(async () => {
          if (sampling) return;
          sampling = true;
          try { const st = await focusNow(); const k = JSON.stringify(st && Object.assign({}, st, { log: undefined })); if (k !== lastState) { lastState = k; states.push([Date.now() - t0, st && Object.assign({}, st, { log: undefined })]); } } finally { sampling = false; }
        }, 250);
        stopSampling = async () => { clearInterval(sampler); sampler = null; return { states, last: await focusNow() }; };
        model.hold();
        const before = model.seen.length, typed = 'And the light theme?';
        try {
          await frame.locator('[contenteditable][role="textbox"]').first().click();
          await page.keyboard.type(typed);
          await page.keyboard.press('Enter');
          /* Its own request, not the next one: another conversation's turn can reach the fake model first. */
          const sent = await until(() => model.seen.slice(before).some((x) => x.stream && (x.typed || '').includes(typed)), 30000, 300);
          if (!sent) throw new Error(`the fake model was not sent "${typed}": ${JSON.stringify(model.seen.slice(before).map((x) => (x.typed || '').slice(-60)))}`);
          await exec('claude-vscode.editor.open', other.id);
          await until(async () => (await claudeTabs()).find((x) => x.active && titled(x.label, other.title)), 20000, 300);
          trace.mark('the other conversation in front');
        } finally { model.release(); }
        const lit = await tabEnds(ENVELOPE_TEXT);
        trace.mark(lit ? 'the envelope on the tab' : 'no envelope on the tab');
        check(!!lit, 'a reply that lands with the tab in the background ends its title in the envelope\'s text form', await claudeTabs());
        await showSl();
        const rows = await listIn();
        check(!!rows, 'and its row in Agent Plus\'s session list has the envelope', await listForms());
        await exec('workbench.view.extension.claudeCodePlusSteward');
        steward = await frameWhere(() => /Managed by/.test(document.body ? document.body.innerText : ''), 30000);
        /* Running conversations come from `claude agents --json`, which is read at most every 30 s. */
        const panel = steward ? await until(async () => (await panelForm()) === ENVELOPE_TEXT.trim(), 45000, 1000) : false;
        trace.mark(panel ? 'the envelope in the Supervisor panel' : 'no envelope in the Supervisor panel');
        check(!!panel, 'and so does its row in the Supervisor panel', steward ? await panelForm() : 'no Supervisor panel');
        await page.mouse.move(5, 880);
        await shot('light-envelope');
        await theme('Default Dark Modern');
        check(!!await until(async () => (await kind()) === 2, 15000, 300), 'back in Default Dark Modern', await kind());
        const darkTab = await tabEnds(ENVELOPE);
        const darkRows = await listIn();
        const darkPanel = steward ? await until(async () => (await panelForm()) === ENVELOPE.trim(), 20000, 500) : false;
        check(!!darkTab && !!darkRows && !!darkPanel, 'the tab and the Supervisor panel draw the colour form again, without a reload, and Agent Plus\'s list keeps its envelope',
          { tabs: await claudeTabs(), list: await listForms(), panel: steward ? await panelForm() : null });
        trace.mark('the dark theme checked');
        const traced = await trace.stop(), focusTrace = await stopSampling();
        if (failedHere > failedAtStart) fs.writeFileSync(path.join(out, 'light-envelope-trace.json'), JSON.stringify({ ids: { tab: tab0.id.slice(-4), other: other.id.slice(-4) }, trace: traced, focus: focusTrace }, null, 1) + '\n');
        await shot('dark-envelope-again');
      } finally {
        model.release();
        if (trace) await trace.stop().catch(() => {});
        if (sampler) clearInterval(sampler);
        await theme('Default Dark Modern').catch(() => {});
        await exec('workbench.action.closePanel').catch(() => {});
      }
    });

    /* A supervisor whose stored name still ends in the bell an older build of this extension put after a title: everything
       Agent Plus draws of it - the notice, the count's hover, the list of the conversations that need you, the
       Conversations view - names it with the crown after the name and no bell (src/claude-source.js, src/title-marks.js). */
    await step('a steward named with the old bell', async () => {
      const BELL = '\u{1F6CE}', CROWN = '\u{1F451}';
      const S = { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e6f7', title: 'Many conversations', days: 0,
        turns: [['Look after the other conversations, please.', 'I will keep an eye on them.']] };
      const named = { title: `${S.title} ${CROWN}` };
      const stored = `${S.title} ${BELL}\uFE0F`;
      const dataDir = path.join(profile.home, '.claude', 'plugins', 'data', DATA_NAME);
      const table = path.join(dataDir, 'stewards.json'), plan = path.join(dataDir, `${S.id}.json`);
      const had = fs.existsSync(table) ? fs.readFileSync(table, 'utf8') : null;
      const managed = threads[2];
      fakeHome.writeThreads(profile.home, profile.folder, [S]);
      fs.appendFileSync(transcriptOf(S), JSON.stringify({ type: 'custom-title', customTitle: stored, sessionId: S.id }) + '\n');
      fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(table, JSON.stringify({ version: 1, stewards: { [S.id]: { manages: [managed.id], names: { [managed.id]: managed.title }, at: Date.now() } } }, null, 1) + '\n');
      const sessions = path.join(profile.home, '.claude', 'sessions');
      const recordOf = (id) => {
        let names = [];
        try { names = fs.readdirSync(sessions).filter((n) => n.endsWith('.json')); } catch (_) { return null; }
        for (const n of names) {
          try { const d = JSON.parse(fs.readFileSync(path.join(sessions, n), 'utf8')); if (d.sessionId === id) return { file: path.join(sessions, n), d }; } catch (_) { /* being written */ }
        }
        return null;
      };
      const bells = (x) => JSON.stringify(x === undefined ? null : x).includes(BELL);
      try {
        await exec('workbench.action.closeAllEditors');
        await exec('workbench.action.closeAuxiliaryBar');
        await exec('claude-vscode.editor.open', S.id);
        check(!!await conversation(S, 60000), 'the supervisor\'s conversation opens in a tab', await tabs());
        /* Its process's record holds the stored name too. */
        const rec = await until(() => recordOf(S.id), 30000, 500);
        if (rec && !String(rec.d.name || '').includes(BELL)) fs.writeFileSync(rec.file, JSON.stringify(Object.assign({}, rec.d, { name: stored })));
        await exec('claude-vscode.editor.open', tab0.id);
        await until(async () => (await claudeTabs()).find((x) => x.active && titled(x.label, tab0.title)), 20000, 300);
        check(await focusWindow(), 'the window has the focus, which Agent Plus needs before it shows a notice', { focused: await focused() });
        await exec('notifications.clearAll');
        const now = new Date().toISOString();
        fs.writeFileSync(plan, JSON.stringify({ nodes: [{ title: 'Pick which conversation goes first', state: 'waiting', waitingOn: 'user',
          question: 'Which one first?', asked: now, opened: now, since: now }] }, null, 2));
        /* Agent Plus learns of running conversations from `claude agents --json`, which is read at most every 30 s. The
           supervisor's tab is behind the other in the window with the focus, so an Agent Plus with 'waitingFor' shows no
           notice of it there, and its name is read from the hover of its count. */
        if (apWaits) {
          const seen = await until(async () => { const c = await needCount(); return c && c.n >= 1 && c; }, 60000, 300);
          const none = seen ? await noticesWithin(named) : null;
          check(!!seen && !none.length && !bells(await needNotices()), 'Agent Plus counts the waiting supervisor, and the window where its tab is open shows no notice of it',
            { count: seen || await needCount(), notices: none, record: recordOf(S.id) });
        } else {
          const told = await until(() => noticeOf(named), 60000, 250) || (await listedNotices()).find(about(named));
          const all = await needNotices();
          check(!!told && told.text === `"${named.title}" is waiting for you.` && !bells(all),
            'Agent Plus\'s notice names the supervisor with the crown after the name and no bell', { notice: told, toasts: all, listed: told ? undefined : await listedNotices(), record: recordOf(S.id) });
        }
        await shot('steward-old-bell-notice');
        await exec('notifications.clearAll');
        const counted = await until(async () => { const c = await needCount(); return c && c.n >= 1 && c; }, 15000, 300);
        const tip = counted ? await hoverText(await needEntry()) : '';
        /* In this hover and in the list of conversations that need you, Agent Plus names a conversation by its title in
           the session list, without the marks after that title. */
        check(!!counted && tip.split('\n').some((l) => l.startsWith(`${S.title} · `)) && !tip.includes(BELL) && !tip.includes(CROWN),
          'the hover of the status bar count lists it by its name, without the bell', { count: counted, hover: tip, why: hoverWhy });
        await start('agentPlus.showAttention');
        const picks = await until(() => page.evaluate(() => {
          const q = document.querySelector('.quick-input-widget');
          if (!q || !q.offsetParent) return null;
          const rows = [...q.querySelectorAll('.monaco-list-row')].map((r) => r.innerText.replace(/\s+/g, ' ').trim());
          return rows.length ? rows : null;
        }), 10000, 300);
        await shot('steward-old-bell-list');
        await page.keyboard.press('Escape');
        check(!!picks && picks.some((r) => r.startsWith(S.title)) && !bells(picks), 'and so does the list of the conversations that need you', picks);
        await exec('agentPlus.showConversations');
        /* The Conversations view learns of a running conversation through `claude agents --json`, which a window reads
           at most every 30 s and may take from another window's list up to 20 s old, while the notice and the count
           above can come from the panel at once. */
        const rows = await until(() => page.evaluate((t) => {
          const panel = document.getElementById('workbench.parts.panel');
          const all = panel ? [...panel.querySelectorAll('.monaco-list-row')].map((r) => (r.innerText || r.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim()) : [];
          return all.some((r) => r.includes(t)) ? all : null;
        }, S.title), SEEN_MS + 30000, 1000);
        await shot('steward-old-bell-conversations');
        check(!!rows && rows.some((r) => r.startsWith(named.title)) && !bells(rows), 'and so does Agent Plus\'s Conversations view', rows);
      } finally {
        fs.rmSync(plan, { force: true });
        if (had !== null) fs.writeFileSync(table, had); else fs.rmSync(table, { force: true });
        await exec('notifications.clearAll').catch(() => {});
        await exec('workbench.action.closePanel').catch(() => {});
        await exec('workbench.action.closeAllEditors').catch(() => {});
      }
    });

    /* A conversation of a second window starts to wait for the user while the first window has the focus: only the
       window with the focus shows Agent Plus's notice, and both count it. */
    await step('a notice in the window with the focus', async () => {
      const folderC = path.join(path.dirname(profile.folder), 'ws-c');
      fs.mkdirSync(folderC, { recursive: true });
      fs.writeFileSync(path.join(folderC, 'notes-c.txt'), 'A file for the third folder.\n');
      const Z = { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e6f8', title: 'Check the backup job of the reports database', days: 0,
        turns: [['Check the backup job of the reports database.', 'It ran at 02:00 and wrote 3.1 GB to the backup bucket.']] };
      fakeHome.writeThreads(profile.home, folderC, [Z]);
      const plan = path.join(profile.home, '.claude', 'plugins', 'data', DATA_NAME, `${Z.id}.json`);
      const before = Date.now();
      await call('await vscode.commands.executeCommand("vscode.openFolder", vscode.Uri.file(arg), { forceNewWindow: true }); return true;', folderC);
      const pageC = await w.pageOf(path.basename(folderC), 90000);
      const hostC = pageC ? await w.hostUp(before, folderC).catch(() => null) : null;
      check(!!pageC && !!hostC, 'a second window opens on another folder, with the test helper in it', { page: !!pageC });
      if (!pageC || !hostC) {
        if (pageC) await pageC.keyboard.press(process.platform === 'darwin' ? 'Meta+Shift+W' : 'Control+Shift+W').catch(() => {});
        return;
      }
      /* With two windows open, a request that names no folder goes to the first one. */
      w.pin(profile.folder);
      const inC = (body, arg) => call(body, arg, 60000, folderC);
      try {
        await until(() => inC('const mine = vscode.extensions.getExtension("xnervwang.claude-code-plus"); return !!(mine && mine.isActive);'), 60000, 1000);
        await inC('await vscode.commands.executeCommand("workbench.action.closeAuxiliaryBar"); return true;');
        await inC('await vscode.commands.executeCommand("claude-vscode.editor.open", arg); return true;', Z.id);
        const zLoaded = await until(async () => {
          for (const f of pageC.frames()) { try { if (await f.evaluate((t) => !!document.body && document.body.innerText.includes(t), Z.turns[0][1])) return true; } catch (_) { /* gone */ } }
          return false;
        }, 60000, 1000);
        check(!!zLoaded, 'the second window shows a conversation of its folder in a tab', null);
        /* Behind a text file in its own column, so no window shows it in front. */
        await inC('await vscode.window.showTextDocument(vscode.Uri.file(arg), { preview: false, viewColumn: vscode.window.tabGroups.activeTabGroup.viewColumn }); return true;',
          path.join(folderC, 'notes-c.txt'));
        /* The first window's own conversation loaded first, as the two-window step has it before it brings that window
           forward; a second try if VS Code still counts the other as focused. */
        await exec('claude-vscode.editor.open', tab0.id);
        await conversation(tab0, 60000).catch(() => null);
        for (let i = 0; i < 2 && (await focused()) !== true; i++) {
          win.frontWindow(exe, profile.user, profile.folder, process.env);
          await until(async () => (await focused()) === true && (await focused(folderC)) !== true, 15000, 300);
        }
        /* Which windows VS Code counts as focused. Under xvfb-run, and on the CI's macOS and Windows runners, a window it has
           counted as focused once can stay so, and the window opened last took the focus when it opened. */
        const wins = [{ name: 'first', p: page, folder: undefined, focused: await focused() }, { name: 'second', p: pageC, folder: folderC, focused: await focused(folderC) }];
        if (!(wins[0].focused === true && wins[1].focused !== true)) {
          note(`bringing the first window forward left VS Code counting ${JSON.stringify(wins.map((x) => [x.name, x.focused]))} as focused, so each window is held to that`);
        }
        await exec('notifications.clearAll');
        await inC('await vscode.commands.executeCommand("notifications.clearAll"); return true;');
        const now = new Date().toISOString();
        fs.writeFileSync(plan, JSON.stringify({ nodes: [{ title: 'Pick the retention period', state: 'waiting', waitingOn: 'user',
          question: 'Keep 7 or 30 days?', asked: now, opened: now, since: now }] }, null, 2));
        /* `claude agents --json` is read at most every 30 s, as above; both counts showing means Agent Plus has the
           conversation waiting. */
        const counts = await until(async () => { const a = await needCount(), c = await needCount(pageC); return a && c && a.n === 1 && c.n === 1 && [a, c]; }, SEEN_MS, 300);
        check(!!counts, 'both windows count the waiting conversation in the status bar', [await needCount(), await needCount(pageC)]);
        const shows = wins.filter((x) => x.focused === true), quiet = wins.filter((x) => x.focused !== true);
        /* The second window shows the conversation, so an Agent Plus with 'waitingFor' shows no notice there whatever VS
           Code says of its focus, and names the plan's question in the first. */
        /* From Agent Plus 1.23.0 the notice of a plan question quotes the question after a colon. */
        const said = apWaits
          ? [`"${Z.title}" has a question for you in its plan.`, `"${Z.title}" has a question for you in its plan: Keep 7 or 30 days?`]
          : [`"${Z.title}" is waiting for you.`];
        for (const x of shows) {
          if (apWaits && x.name === 'second') continue;
          const told = await until(() => noticeOf(Z, x.p), 20000, 250) || (await listedNotices(x.p, x.folder)).find(about(Z));
          /* With both windows counted as focused, the second, which shows the conversation, has the user told of the
             question already, and from Agent Plus 1.23.0 a plan question is told once across the windows. */
          if (!told && apWaits && shows.some((w) => w.name === 'second')) {
            note(`the ${x.name} window shows no notice: VS Code counts both windows as focused, and the second shows the conversation`);
            continue;
          }
          check(!!told && said.includes(told.text), `the ${x.name} window, which VS Code counts as focused, shows Agent Plus's notice of it`,
            told || { toasts: await needNotices(x.p), agentPlus: attentionOf(Z.id) });
        }
        if (apWaits) quiet.push(...shows.filter((x) => x.name === 'second'));
        await shot('notice-in-focused-window');
        for (const x of quiet) {
          const there = counts ? await noticesWithin(Z, 'waiting', x.p, x.folder) : null;
          check(!!counts && !there.length, `the ${x.name} window shows none, as VS Code does not count it as focused`, { there });
        }
      } finally {
        fs.rmSync(plan, { force: true });
        await exec('notifications.clearAll').catch(() => {});
        await call('setTimeout(() => vscode.commands.executeCommand("workbench.action.closeWindow"), 200); return true;', undefined, 60000, folderC).catch(() => {});
        await until(async () => !(await w.pageOf(path.basename(folderC), 1000)), 20000, 500);
        w.pin(undefined);
      }
    });

    /* What a conversation waits for, in Agent Plus's notices, which take the place of Claude Code's own
       (src/waiting-for.js and Agent Plus's src/attention.js). A permission prompt in a tab hidden behind another
       editor, in the window with the focus, gives no notice at all, only the red dot and the count; with Agent Plus's
       waiting notices off, Claude Code's own notice comes back. In a second window, a permission prompt and a question
       each give one Agent Plus notice in the window with the focus, naming the tool or saying it is a question, and
       none from Claude Code in either window; Open brings the second window forward with the prompt on screen. When
       both start to wait at once, each gets its own notice, and Open on each brings its own conversation forward. What
       starts to wait while no window has the focus is shown once, a notice for each conversation, in the first window
       to get the focus, and the other then shows nothing more. The step itself tells Agent Plus which window has the
       focus (testFocus). With an Agent Plus without 'waitingFor', only Claude Code's own notice is checked, which
       stays. */
    await step('notices of what a conversation waits for', async () => {
      if (!conv) throw new Error('the conversation did not open');
      const setNotify = (k, v) => call(`await vscode.workspace.getConfiguration('agentPlus').update(arg[0], arg[1] === null ? undefined : arg[1],
        vscode.ConfigurationTarget.Global); return true;`, [`notifications.${k}`, v]);
      const ASK_TEXT = /Allow this bash command\?/;
      const BASH_NOTICE = /^Claude (?:is requesting permission to|wants to) use Bash/;
      /* Right after a tab is opened, its page can lose the focus for a tenth of a second while Claude Code focuses its
         input, and the keys typed then are gone. */
      const say = async (frame, p, text) => {
        const box = frame.locator('[contenteditable][role="textbox"]').first();
        const inBox = () => box.evaluate((e) => (e.textContent || '').trim()).catch(() => '');
        for (let i = 0; i < 3; i++) {
          await box.click();
          if (await inBox()) { await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.press('Backspace'); }
          await p.keyboard.type(text);
          if (await inBox() === text) break;
        }
        for (let i = 0; i < 3; i++) {
          await p.keyboard.press('Enter');
          if (await until(async () => (await inBox()) !== text, 2000, 100)) break;
        }
      };
      /* Answers No on the permission prompt in `frame` and waits for the prompt to go. A notice at the bottom right can
         lie over the panel's buttons, so the caller clears them first. */
      /* Playwright can find the button and then never complete the click, as on a macOS window without the focus. It can
         also press the button and then report a timeout after the prompt has gone; this waits for the prompt to go, so
         that counts as answered. */
      const refuse = async (frame) => {
        const no = frame.locator('button, [role="button"]').filter({ hasText: /^\s*3\s*No\s*$/ }).first();
        const asking = () => frame.evaluate((re) => new RegExp(re).test(document.body.innerText), ASK_TEXT.source).catch(() => true);
        await no.click({ timeout: 5000 }).catch(async (e) => {
          const why = String(e.message).split('\n')[0];
          if (!await asking()) { note(`the permission prompt had gone when Playwright's click on No gave up: ${why}`); return; }
          if (!await no.evaluate((b) => { b.click(); return true; }, undefined, { timeout: 5000 }).catch(() => false)) {
            if (!await asking()) { note(`the permission prompt had gone when Playwright's click on No gave up: ${why}`); return; }
            throw e;
          }
          note(`Playwright's click on No did not complete, so the page's own script clicked it: ${why}`);
        });
        return until(() => frame.evaluate((re) => !new RegExp(re).test(document.body.innerText), ASK_TEXT.source), 15000, 500);
      };
      await exec('claude-vscode.editor.open', tab0.id);
      const t = await until(async () => (await claudeTabs()).find((x) => x.active && titled(x.label.replace(ENVELOPE, ''), tab0.title)), 20000, 300);
      if (!t) throw new Error('the conversation\'s tab did not come to the front');
      /* The steps before reload the window, and the page the conversation had then is gone. */
      const cv = await conversation(tab0, 60000);
      if (!cv) throw new Error('the conversation\'s page did not load');
      const hidden = async () => { await openNotes(t.column); return until(async () => { const x = (await claudeTabs()).find((y) => titled(y.label.replace(ENVELOPE, ''), tab0.title)); return x && !x.active; }, 5000, 200); };
      const front = async () => { await page.locator('.tabs-container .tab').filter({ hasText: t.label.slice(0, 16) }).first().click(); return until(async () => (await claudeTabs()).find((x) => x.active && titled(x.label.replace(ENVELOPE, ''), tab0.title)), 10000, 200); };
      /* A permission prompt in the conversation of the first window while its tab is behind notes.txt. */
      const askBehind = async () => {
        const before = model.seen.length;
        model.hold();
        try {
          await say(cv, page, `Please ${ASK_TO_RUN}.`);
          await until(() => model.seen.length > before, 30000, 300);
          await hidden();
        } finally { model.release(); }
        const asked = await until(() => cv.evaluate((re) => new RegExp(re).test(document.body.innerText), ASK_TEXT.source), 30000, 500);
        const red = asked && await until(async () => { const d = await dotsOn(t.label); return d && d.waiting >= 6 && d; }, 20000, 500);
        return { asked, red };
      };
      try {
        await testFocus(true);
        await exec('notifications.clearAll');
        if (apWaits) {
          const told = await until(async () => (await waitsLeft(cv)) === true, 20000, 300);
          check(told, 'the conversation\'s page knows that Agent Plus, not Claude Code, shows the notices of waits', { page: await waitsLeft(cv) });
        }
        const one = await askBehind();
        const counted = one.red && await until(async () => { const c = await needCount(); return c && c.n === 1 && c; }, SEEN_MS, 300);
        if (apWaits) {
          const none = counted ? await noticesWithin(tab0) : null;
          const cc = await ccWaitNotices();
          check(!!one.red && !!counted && !none.length && !cc.length,
            'a permission prompt in a tab hidden behind another editor, in the window with the focus, gives no notice from Agent Plus or Claude Code; its dot is red, and Agent Plus counts it',
            { asked: one.asked, red: one.red, count: counted || await needCount(), agentPlus: none, claudeCode: cc });
        } else {
          const cc = await until(async () => (await ccWaitNotices()).find((n) => BASH_NOTICE.test(ccText(n.text))), 20000, 300);
          check(!!one.red && !!cc, 'with an Agent Plus that does not name what a conversation waits for, Claude Code\'s own notice of a permission prompt in a tab behind another editor stays',
            { red: one.red, claudeCode: await ccWaitNotices() });
        }
        await shot('wait-notices-same-window');
        await exec('notifications.clearAll');
        await front();
        await refuse(cv);
        await until(async () => { const d = await dotsOn(t.label); return d && d.waiting === 0 && d; }, 30000, 500);
        await exec('notifications.clearAll');
        if (!apWaits) return;

        /* Agent Plus's waiting notices off: Claude Code's own notice is back. */
        await setNotify('waiting', false);
        try {
          const back = await until(async () => (await waitsLeft(cv)) === false, 20000, 300);
          const two = await askBehind();
          const cc = two.red ? await until(async () => (await ccWaitNotices()).find((n) => BASH_NOTICE.test(ccText(n.text))), 20000, 300) : null;
          const none = await needNotices();
          check(back && !!cc && !none.some(about(tab0)), 'with agentPlus.notifications.waiting off, Claude Code\'s own notice of the permission prompt comes back, and Agent Plus shows none',
            { page: await waitsLeft(cv), claudeCode: cc || await ccWaitNotices(), agentPlus: none });
          await shot('wait-notices-claude-code-back');
          await exec('notifications.clearAll');
          await front();
          await refuse(cv);
          await until(async () => { const d = await dotsOn(t.label); return d && d.waiting === 0 && d; }, 30000, 500);
        } finally {
          await setNotify('waiting', null);
          await exec('notifications.clearAll');
        }
        await until(async () => (await waitsLeft(cv)) === true, 20000, 300);

        /* A second window, with two conversations of its folder. */
        const folderD = path.join(path.dirname(profile.folder), 'ws-d');
        fs.mkdirSync(folderD, { recursive: true });
        fs.writeFileSync(path.join(folderD, 'notes-d.txt'), 'A file for the fourth folder.\n');
        const Z = { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e6f9', title: 'Rotate the signing keys of the release bucket', days: 0,
          turns: [['Rotate the signing keys of the release bucket.', 'The new keys are in place; the old ones expire in a week.']] };
        const Y = { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e6e9', title: 'Choose the config the nightly import reads', days: 0,
          turns: [['Choose the config the nightly import reads.', 'It reads config/import.yml by default.']] };
        fakeHome.writeThreads(profile.home, folderD, [Z, Y]);
        const started = Date.now();
        await call('await vscode.commands.executeCommand("vscode.openFolder", vscode.Uri.file(arg), { forceNewWindow: true }); return true;', folderD);
        const pageD = await w.pageOf(path.basename(folderD), 90000);
        const hostD = pageD ? await w.hostUp(started, folderD).catch(() => null) : null;
        check(!!pageD && !!hostD, 'a second window opens on another folder, with the test helper in it', { page: !!pageD });
        if (!pageD || !hostD) return;
        w.pin(profile.folder);
        const inD = (body, arg) => call(body, arg, 60000, folderD);
        /* The pages of the second window that show conversation `c`, each with whether it draws. */
        const pagesOf = async (c) => {
          const found = [];
          for (const f of pageD.frames()) {
            try { if (!await f.evaluate((x) => !!document.body && document.body.innerText.includes(x), c.turns[0][1])) continue; } catch (_) { continue; }
            found.push({ frame: f, paints: await paints(f) });
          }
          return found;
        };
        /* Opening a conversation's tab again can leave its earlier page in place, still running but no longer drawn, and
           a click on that page never happens. So a page of `c` that draws is taken, and one that does not only when none
           draws within 20 seconds. */
        const frameOf = async (c) => {
          const drawn = await until(async () => { const x = (await pagesOf(c)).find((p) => p.paints.raf === true); return x && x.frame; }, 20000, 1000);
          return drawn || until(async () => { const x = (await pagesOf(c))[0]; return x && x.frame; }, 40000, 1000);
        };
        const openIn = async (c) => { await inD('await vscode.commands.executeCommand("claude-vscode.editor.open", arg); return true;', c.id); return frameOf(c); };
        const behindD = () => inD('await vscode.window.showTextDocument(vscode.Uri.file(arg), { preview: false, viewColumn: vscode.window.tabGroups.activeTabGroup.viewColumn }); return true;',
          path.join(folderD, 'notes-d.txt'));
        /* A message to `c` in the second window, with its tab behind notes-d.txt by the time the agent answers; resolves
           once the page shows text matching `shows`. */
        const sendBehind = async (c, frame, text, shows) => {
          const before = model.seen.length;
          model.hold();
          try {
            await inD('await vscode.commands.executeCommand("claude-vscode.editor.open", arg); return true;', c.id);
            await sleep(800);
            frame = await frameOf(c) || frame;
            await say(frame, pageD, text);
            await until(() => model.seen.length > before, 30000, 300);
            await behindD();
          } finally { model.release(); }
          return until(() => frame.evaluate((re) => new RegExp(re).test(document.body.innerText), shows.source).catch(() => false), 30000, 500);
        };
        const askedBash = (frame) => until(() => frame.evaluate((re) => new RegExp(re).test(document.body.innerText), ASK_TEXT.source).catch(() => false), 30000, 500);
        const askedChoice = (frame) => until(() => frame.evaluate((q) => document.body.innerText.includes(q), CHOICE.question).catch(() => false), 30000, 500);
        const answerChoice = async (frame) => {
          await inD('await vscode.commands.executeCommand("notifications.clearAll"); return true;');
          await inD('await vscode.commands.executeCommand("claude-vscode.editor.open", arg); return true;', Y.id);
          await sleep(800);
          frame = await frameOf(Y) || frame;
          await frame.getByText(CHOICE.options[0], { exact: true }).last().click({ timeout: 5000 }).catch(() => {});
          if (await askedChoice(frame).catch(() => false)) await frame.getByText(/Submit answers?\s*$/).last().click({ timeout: 5000 }).catch(() => {});
          return until(() => frame.evaluate((q) => !document.body.innerText.includes(q) || !/Esc to cancel/.test(document.body.innerText), CHOICE.question).catch(() => false), 20000, 500);
        };
        /* Opening a conversation's tab again can replace its page, so a tab already showing the prompt in `frame` is not
           opened again. */
        const refuseIn = async (c, frame) => {
          await inD('await vscode.commands.executeCommand("notifications.clearAll"); return true;');
          const front = await inD('const t = vscode.window.tabGroups.activeTabGroup.activeTab; return t ? t.label : "";');
          const shown = titled(front, c.title) && await frame.evaluate((re) => document.visibilityState === 'visible'
            && new RegExp(re).test(document.body.innerText), ASK_TEXT.source).catch(() => false);
          let f = frame;
          if (!shown) {
            await inD('await vscode.commands.executeCommand("claude-vscode.editor.open", arg); return true;', c.id);
            await sleep(800);
            /* A reopened tab's page shows the prompt a moment after the tab opens. */
            f = await frameOf(c) || frame;
            await askedBash(f).catch(() => false);
          }
          return refuse(f).catch(async (e) => {
            const pages = (await pagesOf(c)).map((p) => p.paints);
            const tail = await f.evaluate(() => document.body.innerText.slice(-400)).catch(() => '');
            const notices = (await notificationItems(pageD, '.notifications-toasts').catch(() => [])).map((n) => n.text);
            await pageD.screenshot({ path: path.join(shotsDir, `${String(++shotNo).padStart(2, '0')}-refuse-in-second-window-error.png`) }).catch(() => {});
            throw new Error(`${failure(e)}; opened again: ${!shown}; pages showing the conversation: ${JSON.stringify(pages)}; `
              + `the second window's notices: ${JSON.stringify(notices)}; the end of its text: ${JSON.stringify(tail)}`);
          });
        };
        /* After Open on a notice about `c`: once the second window's tab in front is `c`'s and `frame` shows text
           matching `shows`, the label of that tab and which window is in front. The tab can change before the window
           has the focus, so the window in front is read again until it is the second window, for up to 5 s. */
        const forward = async (c, frame, shows) => {
          const tab = await until(async () => {
            const label = await inD('const t = vscode.window.tabGroups.activeTabGroup.activeTab; return t ? t.label : "";');
            const onScreen = await frame.evaluate((re) => document.visibilityState === 'visible' && new RegExp(re).test(document.body.innerText), shows.source).catch(() => false);
            return titled(label, c.title) && onScreen && label;
          }, 20000, 500);
          let ahead = '';
          await until(async () => {
            if (process.platform === 'linux') {
              const r = require('child_process').spawnSync('python3', [path.join(__dirname, 'lib', 'xfocus.py')], { encoding: 'utf8', env: process.env });
              ahead = (r.stdout || '').trim();
            } else ahead = (await focused(folderD)) === true ? path.basename(folderD) : '';
            return ahead.includes(path.basename(folderD));
          }, 5000, 250);
          return { tab, ahead };
        };
        /* Messages to each of `asks` ([conversation, frame, text]) in the second window, whose replies are held until all
           are sent, so that the conversations start to wait at once, with their tabs behind notes-d.txt by then. */
        const sendAllBehind = async (asks) => {
          model.hold();
          try {
            for (const [c, frame, text] of asks) {
              const before = model.seen.length;
              await inD('await vscode.commands.executeCommand("claude-vscode.editor.open", arg); return true;', c.id);
              await sleep(800);
              await say(frame, pageD, text);
              await until(() => model.seen.length > before, 30000, 300);
            }
            await behindD();
          } finally { model.release(); }
        };
        /* Once Z and Y are answered: no window reports either waiting any more (a window hears of another window's
           conversations through `claude agents`, which it reads at most every 30 s), and the turns the answers started
           have ended; Agent Plus tells of a finished turn some seconds later, and the step waits for that notice and clears
           it, so that it is not taken for one of the next. */
        const quiet = async () => {
          const settled = await until(() => [Z, Y].every((c) => { const a = attentionOf(c.id); return !a || a.activity !== 'waiting'; }), SEEN_MS + 15000, 500);
          await until(() => [Z, Y].every((c) => { const a = attentionOf(c.id); return !a || a.activity !== 'working'; }), 60000, 500);
          await sleep(noticeDelay.finished + 1000);
          await exec('notifications.clearAll');
          await inD('await vscode.commands.executeCommand("notifications.clearAll"); return true;');
          return settled;
        };
        try {
          await until(() => inD('const mine = vscode.extensions.getExtension("xnervwang.claude-code-plus"); return !!(mine && mine.isActive);'), 60000, 1000);
          await inD('await vscode.commands.executeCommand("workbench.action.closeAuxiliaryBar"); return true;');
          const zf = await openIn(Z), yf = await openIn(Y);
          check(!!zf && !!yf, 'the second window shows two conversations from its folder in tabs', null);
          if (!zf || !yf) return;
          await testFocus(true);
          await testFocus(false, folderD);
          await exec('notifications.clearAll');
          await inD('await vscode.commands.executeCommand("notifications.clearAll"); return true;');

          /* A permission prompt in the second window, with the first focused. */
          const zLine = fileTimeline(Z.id);
          const zAsked = await sendBehind(Z, zf, `Please ${ASK_TO_RUN}.`, ASK_TEXT);
          const zText = `"${Z.title}" is waiting for you to approve Bash.`;
          const zTold = zAsked && (await until(async () => (await needNotices()).find((n) => n.text === zText), SEEN_MS, 300) || (await listedNotices()).find((n) => n.text === zText));
          /* Counted, and Open pressed, while the toast is on screen: reading a window's notification list puts its toasts away. */
          const zToasts = [(await needNotices()).filter(about(Z)).length, (await needNotices(pageD)).filter(about(Z)).length];
          const toastNow = !!zTold && !!await noticeOf(Z);
          let opened = null, ahead = null;
          if (toastNow) {
            await pressNotice(Z, 'Open');
            ({ tab: opened, ahead } = await forward(Z, zf, ASK_TEXT));
          }
          const ccHere = await ccWaitNotices(), ccThere = await ccWaitNotices(pageD, folderD);
          check(!!zTold && ['Open', 'Dismiss'].every((b) => zTold.buttons.includes(b)) && !ccHere.length && !ccThere.length,
            'a permission prompt in a conversation of the second window gives one notice from Agent Plus in the window with the focus, naming the tool, and Claude Code shows none in either window',
            { asked: zAsked, notice: zTold || { toasts: await needNotices(), listed: await listedNotices(), files: attentionFiles(), focus: [await focusOf(), await focusOf(folderD)] }, claudeCodeHere: ccHere, claudeCodeThere: ccThere,
              timeline: zLine() });
          check(zToasts[0] <= 1 && zToasts[1] === 0, 'one such notice, and none in the second window', { toasts: zToasts });
          await shot('wait-notices-tool');
          if (toastNow) {
            check(!!opened && (ahead || '').includes(path.basename(folderD)), 'Open on it brings the second window forward, with the conversation\'s tab in front and its prompt on screen',
              { tab: opened, front: ahead });
          } else note('the notice had left the screen for the notification list before Open could be pressed');
          await refuseIn(Z, zf);
          await behindD();
          await testFocus(true);
          await exec('notifications.clearAll');

          /* A question in the second window. */
          const yAsked = await sendBehind(Y, yf, `Please ${ASK_FOR_CHOICE}.`, /Which config should I change\?/);
          const yText = `"${Y.title}" has a question for you.`;
          const yTold = yAsked && (await until(async () => (await needNotices()).find((n) => n.text === yText), SEEN_MS, 300) || (await listedNotices()).find((n) => n.text === yText));
          const ccQ = [...await ccWaitNotices(), ...await ccWaitNotices(pageD, folderD)];
          check(!!yTold && !ccQ.length, 'AskUserQuestion in the second window gives Agent Plus\'s notice that the conversation has a question for you, and none from Claude Code',
            { asked: yAsked, notice: yTold || { toasts: await needNotices(), agentPlus: attentionOf(Y.id) }, claudeCode: ccQ });
          await shot('wait-notices-question');
          await answerChoice(yf);
          await behindD();
          await exec('notifications.clearAll');
          await inD('await vscode.commands.executeCommand("notifications.clearAll"); return true;');

          /* Both at once, while the first window has the focus. From here to the replay check below, the windows' files,
             the focus and the first window's notices are recorded, for Agent Plus to replay if that check fails. */
          const trace = attentionTrace([Z.id, Y.id], page);
          let traced = null;
          try {
            const settledOne = await quiet();
            check(!!settledOne, 'the question answered, no window reports either conversation waiting', { files: attentionFiles() });
            await sendAllBehind([[Z, zf, `Please ${ASK_TO_RUN} now.`], [Y, yf, `Please ${ASK_FOR_CHOICE} now.`]]);
            trace.mark('both asked to wait at once');
            const zNow = await askedBash(zf), yNow = await askedChoice(yf);
            const pair = zNow && yNow && await until(async () => {
              const n = await needNotices(), a = n.find((x) => x.text === zText), b = n.find((x) => x.text === yText);
              return a && b ? [a, b] : null;
            }, SEEN_MS, 300);
            /* After the notices are cleared, the question's turn can still finish and add its own notice, so the check
               counts only the notices that say a conversation is waiting. */
            const waitNotice = (x) => x.text === zText || x.text === yText;
            const nowHere = await needNotices(), pairHere = nowHere.filter(waitNotice), pairThere = (await needNotices(pageD)).filter((x) => about(Z)(x) || about(Y)(x));
            check(!!pair && pair.every((n) => ['Open', 'Dismiss'].every((b) => n.buttons.includes(b))) && pairHere.length === 2 && !pairThere.length,
              'two conversations of the second window that start to wait at once give two notices in the focused window, one per conversation with Open and Dismiss on each, and none in the second window',
              { asked: [zNow, yNow], notices: pair, here: pairHere, otherHere: nowHere.filter((x) => !waitNotice(x) && (about(Z)(x) || about(Y)(x))), there: pairThere,
                onScreen: pair ? undefined : await notificationItems(page, '.notifications-toasts'),
                files: pair ? undefined : attentionFiles() });
            trace.mark(pair ? 'two notices on screen' : 'two notices not seen');
            await shot('wait-notices-two-at-once');
            if (pair) {
              await pressNotice(Z, 'Open');
              const zFwd = await forward(Z, zf, ASK_TEXT);
              check(!!zFwd.tab && (zFwd.ahead || '').includes(path.basename(folderD)),
                'Open on the notice about the permission prompt brings the second window forward, with that conversation\'s tab in front and its prompt on screen', zFwd);
              if (await noticeOf(Y)) {
                await pressNotice(Y, 'Open');
                const yFwd = await forward(Y, yf, /Which config should I change\?/);
                check(!!yFwd.tab && (yFwd.ahead || '').includes(path.basename(folderD)),
                  'and Open on the notice about the question, still on screen, brings that conversation\'s tab to the front, with its question on screen', yFwd);
              } else note('the notice about the question had left the screen before its Open could be pressed');
            }
            await refuseIn(Z, zf);
            await answerChoice(yf);
            trace.mark('both answered');
            await behindD();
            await testFocus(true);
            await exec('notifications.clearAll');

            const settledBoth = await quiet();
            trace.mark('quiet');
            check(!!settledBoth, 'both answered, no window reports either waiting', { files: attentionFiles() });
            await testFocus(false);
            await testFocus(false, folderD);
            trace.mark('no window has the focus');
            const zAgain = await sendBehind(Z, zf, `Please ${ASK_TO_RUN} once more.`, ASK_TEXT);
            trace.mark('Z waits again');
            const yAgain = await sendBehind(Y, yf, `Please ${ASK_FOR_CHOICE} again.`, /Which config should I change\?/);
            trace.mark('Y waits again');
            const bothSeen = zAgain && yAgain && await until(() => { const a = attentionOf(Z.id), b = attentionOf(Y.id); return a && b && a.activity === 'waiting' && b.activity === 'waiting'; }, SEEN_MS, 300);
            trace.mark('both seen waiting');
            /* The notices are polled for as long as Agent Plus takes to show one after it has seen the wait, since what
               it holds back meanwhile is not drawn anywhere. */
            const awayNotices = await until(async () => { const n = [...await needNotices(), ...await needNotices(pageD)].filter((x) => about(Z)(x) || about(Y)(x)); return n.length ? n : null; },
              noticeDelay.waiting + 2500, 250) || [];
            check(!!bothSeen && !awayNotices.length, 'while no window has the focus, two conversations that start to wait give no notice', { seen: bothSeen, notices: awayNotices });
            await testFocus(true);
            trace.mark('the first window has the focus');
            const replay = await until(async () => {
              const n = await needNotices(), a = n.find((x) => x.text === zText), b = n.find((x) => x.text === yText);
              return a && b ? [a, b] : null;
            }, 15000, 300);
            trace.mark('replay looked for');
            traced = await trace.stop();
            const replays = (await needNotices()).filter((n) => about(Z)(n) || about(Y)(n));
            const replayed = !!replay && replays.length === 2 && replay.every((n) => n.buttons.includes('Open'));
            const traceFile = path.join(out, 'wait-notices-trace.json');
            if (!replayed) fs.writeFileSync(traceFile, JSON.stringify({ ids: { Z: Z.id.slice(-4), Y: Y.id.slice(-4) }, trace: traced }, null, 1) + '\n');
            check(replayed,
              'once the first window has the focus, it shows two notices, one for each conversation, each saying what it waits for, with Open',
              { notices: replay, toasts: replays, onScreen: replay ? undefined : await notificationItems(page, '.notifications-toasts'), listed: replay ? undefined : await listedNotices(),
                files: replay ? undefined : attentionFiles(), focus: [await focusOf(), await focusOf(folderD)], trace: replayed ? undefined : traceFile });
          } finally { if (!traced) await trace.stop(); }
          await shot('wait-notices-replay');
          await testFocus(false);
          await testFocus(true, folderD);
          const there = await until(async () => { const n = (await needNotices(pageD)).filter((x) => about(Z)(x) || about(Y)(x)); return n.length ? n : null; },
            noticeDelay.waiting + 2500, 250) || [];
          const listedThere = there.length ? there : (await listedNotices(pageD, folderD)).filter((n) => about(Z)(n) || about(Y)(n));
          check(!listedThere.length, 'and the second window, given the focus after it, shows nothing more of them', { there: listedThere });
          await refuseIn(Z, zf);
          await answerChoice(yf);

          /* The user starts a turn in the second window. When its reply lands with the tab there behind another editor
             and the focus in the first window, Agent Plus's notice that the conversation finished shows in the first
             window. */
          await testFocus(false, folderD);
          await testFocus(true);
          await exec('notifications.clearAll');
          await inD('await vscode.commands.executeCommand("notifications.clearAll"); return true;');
          const zDone = `"${Z.title}" finished.`;
          /* The reply is held until Agent Plus has seen the turn running, so that Agent Plus sees the turn end. */
          const zBefore = model.seen.length;
          model.hold();
          try {
            await inD('await vscode.commands.executeCommand("claude-vscode.editor.open", arg); return true;', Z.id);
            await sleep(800);
            await say(await frameOf(Z) || zf, pageD, 'Thanks, that is all for now.');
            await until(() => model.seen.length > zBefore, 30000, 300);
            await until(() => { const a = attentionOf(Z.id); return a && a.activity === 'working'; }, SEEN_MS, 300);
            await behindD();
          } finally { model.release(); }
          const zFinished = await until(async () => (await needNotices()).find((n) => n.text === zDone), noticeDelay.finished + 20000, 300)
            || (await listedNotices()).find((n) => n.text === zDone);
          const zThere = (await needNotices(pageD)).filter(about(Z));
          check(!!zFinished && ['Open', 'Dismiss'].every((b) => zFinished.buttons.includes(b)) && !zThere.length,
            'a reply to a turn the user started in the second window, landing behind another editor there, gets Agent Plus\'s notice that the '
              + 'conversation finished, with Open and Dismiss, in the focused first window and not in the second',
            zFinished ? { notice: zFinished, there: zThere } : { toasts: await needNotices(), listed: await listedNotices(), agentPlus: attentionOf(Z.id), files: attentionFiles() });
        } finally {
          await testFocus(null, folderD).catch(() => {});
          await exec('notifications.clearAll').catch(() => {});
          await call('setTimeout(() => vscode.commands.executeCommand("workbench.action.closeWindow"), 200); return true;', undefined, 60000, folderD).catch(() => {});
          await until(async () => !(await w.pageOf(path.basename(folderD), 1000)), 20000, 500);
          w.pin(undefined);
        }
      } finally {
        model.release();
        await setNotify('waiting', null).catch(() => {});
        await testFocus(null).catch(() => {});
        await exec('notifications.clearAll').catch(() => {});
      }
    });

    /* Agent Plus's agentPlus.tokenMode in each mode in turn, without a reload: All, Essential, Interface, Custom with
       two features off, and All again. Each mode is checked in Show Status, Agent Plus's status bar entry, the information
       box, the config.json the hooks read, Claude Code's own list of plugins, the notice for a change of a feature's own
       setting, what the fake model receives on a turn of a conversation already running and on the first turn of a new
       one, and, in three of the modes, whether a detached command's end is told. */
    await step('the token mode', async () => {
      const tm = require('../../src/token-mode');
      const pi = require('../../src/plugin-install');
      const dataDir = path.join(profile.home, '.claude', 'plugins', 'data', pi.DATA_DIR);
      const setMode = (m) => call(`await vscode.workspace.getConfiguration('agentPlus').update('tokenMode', arg, vscode.ConfigurationTarget.Global); return true;`, m);
      /* The request goes as JSON, where an undefined in an array arrives as null; undefined is what removes a setting. */
      const setOwn = (k, v) => call(`await vscode.workspace.getConfiguration().update(arg[0], arg[1] === null ? undefined : arg[1], vscode.ConfigurationTarget.Global); return true;`, [k, v]);
      const ownNow = (k) => call('return vscode.workspace.getConfiguration().inspect(arg).globalValue;', k);
      const hooksNow = () => { try { const c = JSON.parse(fs.readFileSync(path.join(dataDir, 'config.json'), 'utf8')); return [c.enabled, c.tellTimeZone, c.brief]; } catch (_) { return null; } };
      const marked = () => fs.existsSync(path.join(dataDir, pi.UNLOADED_MARKER));
      /* Claude Code's own answer, from its command line in this run's home, and the line in its settings.json. */
      const pluginState = () => {
        const dir = fs.readdirSync(profile.exts).find((n) => n.startsWith('anthropic.claude-code-'));
        const bin = dir ? path.join(profile.exts, dir, pi.BINARY) : '';
        const r = bin ? require('child_process').spawnSync(bin, ['plugin', 'list', '--json'], { env, encoding: 'utf8', timeout: 90000 }) : null;
        let listed = null;
        try {
          const all = JSON.parse((r && r.stdout) || 'null');
          const found = (Array.isArray(all) ? all : (all && (all.plugins || all.installed)) || []).find((p) => JSON.stringify(p).includes(pi.REF));
          listed = found ? { enabled: found.enabled, raw: JSON.stringify(found).slice(0, 300) } : { enabled: undefined, raw: String((r && r.stdout) || '').slice(0, 300) };
        } catch (e) { listed = { enabled: undefined, raw: `${String((r && r.stdout) || '').slice(0, 200)} ${String((r && r.stderr) || '').slice(0, 200)}` }; }
        return { listed, inSettings: pi.enabledIn(path.join(profile.home, '.claude')), marker: marked() };
      };
      const statusBar = () => page.evaluate(() => {
        const e = [...document.querySelectorAll('.statusbar-item')].find((x) => /agentPlus\.tokenMode$/.test(x.id));
        return e ? e.innerText.trim() : null;
      });
      const zoneFile = path.join(dataDir, 'client-time-zone.json');
      const setZone = (z) => fs.writeFileSync(zoneFile, JSON.stringify({ timeZone: z }) + '\n');
      const sessions = path.join(profile.home, '.claude', 'sessions');
      const statusOf = (id) => {
        let names = [];
        try { names = fs.readdirSync(sessions).filter((n) => n.endsWith('.json')); } catch (_) { return null; }
        for (const n of names) {
          try { const d = JSON.parse(fs.readFileSync(path.join(sessions, n), 'utf8')); if (d.sessionId === id) return d.status || null; } catch (_) { /* being written */ }
        }
        return null;
      };
      /* Types `text` into `frame`'s message box and resolves to the fake model's record of the request that carried it,
         once the turn has ended (`id`, when known). */
      const turn = async (frame, text, id) => {
        const before = model.seen.length;
        await frame.locator('[contenteditable][role="textbox"]').first().click();
        await page.keyboard.type(text);
        await page.keyboard.press('Enter');
        /* The turn's own request, which offers tools; a side request such as the one for a title can carry the text too. */
        const got = await until(() => model.seen.slice(before).find((x) => x.stream && (x.typed || '').includes(text) && x.context && x.context.tools > 0), 60000, 300);
        if (id) await until(() => statusOf(id) === 'idle', 60000, 500);
        await sleep(1500);
        return got || null;
      };
      /* A click anywhere outside the box closes it. The box is placed above its button when it opens, and a footer that
         moves while the page is still settling can end up under it. */
      const closeBox = async (frame) => { await frame.evaluate(() => document.body.click()); await sleep(300); };
      /* A notice the step before left on its way can come in as a toast after the toasts were cleared and sit over the
         button, so a click that does not land is tried again after clearing them once more. */
      const clickInfo = async (frame) => {
        for (let i = 0; i < 4; i++) {
          await exec('notifications.clearAll');
          if (await frame.locator('[data-ccp-info]').first().click({ timeout: 5000 }).then(() => true, () => false)) return;
        }
        await exec('notifications.clearAll');
        await frame.locator('[data-ccp-info]').first().click();
      };
      const infoMode = async (frame, expected) => {
        await clickInfo(frame);
        const read = () => frame.evaluate(() => {
          const b = document.getElementById('ccp-info');
          if (!b || b.style.display !== 'block') return null;
          const r = Object.fromEntries([...b.children].map((x) => [x.children[0].textContent, x.children[1].textContent]));
          return r['Token mode'] || null;
        });
        const said = await until(async () => { const v = await read(); return v === expected ? v : null; }, 8000, 200) || await read();
        await closeBox(frame);
        return said;
      };
      const notices = async () => (await page.evaluate(() => [...document.querySelectorAll('.notification-list-item')].map((n) => ({
        text: ((n.querySelector('.notification-list-item-message') || {}).innerText || '').trim(),
        buttons: [...n.querySelectorAll('.monaco-button')].map((b) => b.innerText.trim()).filter(Boolean) }))
        .filter((n) => /has no effect until the mode is Custom/.test(n.text)))).map((n) => ({ ...n, text: untimed(n.text) }));
      const statusLine = async () => {
        await exec('notifications.clearAll');
        await exec('claudeCodePlus.status');
        const s = await until(async () => (await toasts()).find((x) => x.startsWith('Claude Code Plus — ')) || '', 10000, 300);
        await exec('notifications.clearAll');
        return s.replace(/^.*\| (Token mode: )/, '$1').replace(/ \| Managed Claude Code updates: .*$/, '');
      };
      /* A command left running with setsid that ends 20 s after it starts. */
      const detachShort = async (frame, id) => {
        const before = model.seen.length;
        await frame.locator('[contenteditable][role="textbox"]').first().click();
        await page.keyboard.type(`Please ${ASK_TO_DETACH_SHORT}.`);
        await page.keyboard.press('Enter');
        const asked = await until(() => model.seen.slice(before).some((x) => x.tool), 30000, 300);
        const asking = await until(() => frame.evaluate(() => /Allow this bash command\?/.test(document.body.innerText) && document.body.innerText.includes('setsid')), 8000, 500);
        if (asking) await frame.locator('button, [role="button"]').filter({ hasText: /^\s*1\s*Yes\s*$/ }).first().click({ timeout: 5000 });
        await until(() => statusOf(id) === 'idle', 60000, 500);
        return { asked: !!asked, at: Date.now(), from: model.seen.length };
      };
      const toldDetached = (job) => model.seen.slice(job.from).some((x) => x.context && x.context.detached);

      await exec('workbench.action.closeAllEditors');
      await exec('workbench.action.closeAuxiliaryBar');
      await exec('claude-vscode.editor.open', tab0.id);
      const frame = await conversation(tab0, 60000);
      if (!frame) throw new Error('the conversation did not open');
      await sleep(3000);
      fs.mkdirSync(dataDir, { recursive: true });
      const since = new Date().toISOString();
      fs.writeFileSync(path.join(dataDir, `${tab0.id}.json`), JSON.stringify({ nodes: [{ title: 'Check each token mode', state: 'todo', opened: since, since }] }, null, 2));

      const LABEL = Object.fromEntries(tm.MODES.map((m) => [m.id, m]));
      const OFF_IN_CUSTOM = { 'claudeCodePlus.tellClaudeYourTimeZone': false, 'claudeCodePlus.conversationBrief': false };
      const MODES = [
        { mode: 'all', zone: 'Asia/Tokyo', key: 'claudeCodePlus.detachedEndNotices', on: { plan: true, zone: true, brief: true } },
        { mode: 'essential', zone: 'Europe/Berlin', key: 'claudeCodePlus.workPlan', detached: false, on: { plan: true, zone: true, brief: false } },
        { mode: 'interface', zone: 'America/New_York', key: 'claudeCodePlus.tellClaudeYourTimeZone', detached: false, on: { plan: false, zone: false, brief: false } },
        { mode: 'custom', zone: 'Asia/Kolkata', own: OFF_IN_CUSTOM, key: 'claudeCodePlus.workPlan', detached: true, on: { plan: true, zone: false, brief: false } },
        { mode: 'all', zone: 'Australia/Sydney', key: 'claudeCodePlus.conversationBrief', again: true, on: { plan: true, zone: true, brief: true } },
      ];
      const results = [];
      for (const m of MODES) {
        const name = `${LABEL[m.mode].label}${m.again ? ' again' : ''}`;
        console.log(`  -- ${name}`);
        await exec('notifications.clearAll');
        /* An information box left open while the mode changes. */
        const openBox = () => frame.evaluate(() => { const b = document.getElementById('ccp-info'); return !!b && b.style.display === 'block'; });
        if (!await openBox()) await clickInfo(frame);
        await until(() => frame.evaluate(() => /Token mode/.test((document.getElementById('ccp-info') || {}).innerText || '')), 8000, 200);
        await setMode(m.mode);
        const boxSays = () => frame.evaluate(() => {
          const b = document.getElementById('ccp-info');
          const row = b && [...b.children].find((x) => x.children[0] && x.children[0].textContent === 'Token mode');
          return row ? row.children[1].textContent : null;
        });
        const followed = await until(async () => (await boxSays()) === LABEL[m.mode].label, 8000, 300);
        check(!!followed, `${name}: an information box left open names the new mode without being opened again`, await boxSays());
        if (await openBox()) await closeBox(frame);
        if (m.own) for (const [k, v] of Object.entries(m.own)) await setOwn(k, v);
        const unload = m.mode === 'interface';
        const want = (s) => s && (s.inSettings === !unload) && (s.listed && s.listed.enabled === !unload) && s.marker === unload;
        const plugin = await until(async () => { const s = pluginState(); return want(s) ? s : null; }, 60000, 3000) || pluginState();
        const r = { mode: name };

        /* 1: Show Status. */
        const own = (k) => (m.own && k in m.own ? m.own[k] : true);
        const on = tm.SWITCHES.filter((s) => s.key.startsWith('claudeCodePlus.')).map((s) => {
          const by = tm.onIn(m.mode, s.feature);
          return `${tm.featureOf(s.feature).name} ${(by === null ? own(s.key) : by) ? 'on' : 'off'}`;
        });
        r.status = await statusLine();
        check(r.status === `Token mode: ${LABEL[m.mode].label} (agentPlus.tokenMode); in Claude Code: ${on.join(', ')}`,
          `${name}: Show Status names the mode and says which of the four features run`, r.status);

        /* 2: the status bar and the information box. */
        r.bar = await until(async () => { const t = await statusBar(); return t === LABEL[m.mode].short ? t : null; }, 10000, 500) || await statusBar();
        r.info = await infoMode(frame, LABEL[m.mode].label);
        check(r.bar === LABEL[m.mode].short && r.info === LABEL[m.mode].label,
          `${name}: Agent Plus's status bar entry says ${LABEL[m.mode].short} and the information box ${LABEL[m.mode].label}`, { bar: r.bar, info: r.info });
        await shot(`token-mode-${m.mode}${m.again ? '-again' : ''}-info`);

        /* 3: the hooks' settings and whether Claude Code loads the plugin. */
        r.hooks = await until(() => { const h = hooksNow(); return JSON.stringify(h) === JSON.stringify([m.on.plan, m.on.zone, m.on.brief]) ? h : null; }, 10000, 300) || hooksNow();
        check(JSON.stringify(r.hooks) === JSON.stringify([m.on.plan, m.on.zone, m.on.brief]), `${name}: config.json hands the hooks work plan ${m.on.plan}, time zone ${m.on.zone}, brief ${m.on.brief}`, r.hooks);
        r.plugin = plugin;
        check(want(plugin), `${name}: Claude Code ${unload ? 'no longer loads' : 'loads'} the work plan plugin (claude plugin list), ${unload ? 'with' : 'without'} the mark that the mode unloaded it`, plugin);

        /* 5: a turn of the conversation already running, and the first turn of a new one. On Windows the hook has no zone
           files to describe another zone with (claude-plugin/agent-work-plan/hooks/tell-time-zone.py), so it says nothing. */
        const carried = { plan: m.on.plan, zone: m.on.zone && process.platform !== 'win32', brief: m.on.brief };
        setZone(m.zone);
        const got = await turn(frame, `Token mode check: ${name}, a running conversation.`, tab0.id);
        r.running = got && got.context;
        check(!!got && ['plan', 'zone', 'brief'].every((k) => got.context[k] === carried[k]),
          `${name}: a turn of a running conversation carries what the mode runs: work plan ${carried.plan}, time-zone note ${carried.zone}, brief request ${carried.brief}`,
          got ? got.context : model.seen.slice(-3));
        let detached = null;
        if (m.detached !== undefined && process.platform === 'linux') detached = await detachShort(frame, tab0.id);

        /* A Claude Code view in the hidden sidebar can be empty too, so only the new tab's page counts. */
        const framesBefore = new Set(page.frames());
        await exec('claude-vscode.editor.open');
        const fresh = await frameWhere(() => !!document.querySelector('[contenteditable][role="textbox"]') && !document.querySelector('[class*="userMessage_"]:not([data-pinned-line])'), 60000, undefined, framesBefore);
        if (fresh) {
          await sleep(2000);
          setZone(m.zone);
          const first = await turn(fresh, `Token mode check: ${name}, a new conversation.`);
          r.fresh = first && first.context;
          check(!!first && first.context.skill === !unload && first.context.zone === carried.zone,
            `${name}: the first turn of a new conversation ${unload ? 'lists no' : 'lists the'} work plan skill, ${carried.zone ? 'with' : 'without'} the time-zone note`,
            first ? first.context : model.seen.slice(-3));
          if (first && first.context.images) note(`${name}: the first turn of a new conversation carries the note on images in replies`);
          await call(`const t = vscode.window.tabGroups.activeTabGroup.activeTab; if (t && t.input && t.input.viewType === ${JSON.stringify(PANEL_VIEW)}) await vscode.window.tabGroups.close(t); return true;`);
          await sleep(1000);
        } else check(false, `${name}: a new conversation opens`, await tabs());
        await exec('claude-vscode.editor.open', tab0.id);
        await sleep(1000);

        /* 4: a change of a feature's own setting. */
        await exec('notifications.clearAll');
        const had = await ownNow(m.key);
        await setOwn(m.key, had === false);
        const said = await until(async () => { const n = await notices(); return n.length ? n : null; }, m.mode === 'custom' ? 4000 : 10000, 300) || [];
        await exec('notifications.clearAll');
        await setOwn(m.key, had);
        await sleep(2500);
        const again = await notices();
        r.notices = { first: said, second: again };
        if (m.mode === 'custom') {
          check(!said.length && !again.length, `${name}: changing ${m.key} shows no notice`, r.notices);
        } else {
          check(said.length === 1 && said[0].text === `Claude Code Plus: the token mode is ${LABEL[m.mode].label}, so ${m.key} has no effect until the mode is Custom.`
            && said[0].buttons.includes(tm.SWITCH_BUTTON) && !again.length,
          `${name}: changing ${m.key} says once that it has no effect in this mode, with ${tm.SWITCH_BUTTON}, and changing it back says nothing`, r.notices);
        }
        await exec('notifications.clearAll');

        /* The detached command's end, told only where the mode runs the notices. */
        if (detached) {
          const end = detached.at + 20000;
          const told = await until(() => toldDetached(detached), m.detached ? 180000 : Math.max(5000, end + 90000 - Date.now()), 1000);
          r.detached = { asked: detached.asked, told: !!told };
          check(detached.asked && !!told === m.detached, `${name}: a detached command's end ${m.detached ? 'is' : 'is not'} told to the conversation`, r.detached);
          await until(() => statusOf(tab0.id) === 'idle', 60000, 500);
        }
        results.push(r);
      }
      fs.writeFileSync(path.join(out, 'token-modes.json'), JSON.stringify(results, null, 2) + '\n');
      for (const k of Object.keys(OFF_IN_CUSTOM)) await setOwn(k, undefined);

      /* 3, the other half: a plugin the user stopped loading stays stopped through Interface features and back. */
      await start('claudeCodePlus.disableWorkPlanPlugin');
      if (await until(dialog, 10000, 300)) await answerDialog('Stop loading it');
      const stopped = await until(() => { const s = pluginState(); return s.inSettings === false && s.listed && s.listed.enabled === false && !s.marker ? s : null; }, 60000, 3000) || pluginState();
      check(stopped.inSettings === false && !stopped.marker, 'Stop Loading the Work Plan Plugin stops Claude Code loading it, with no token mode mark', stopped);
      await exec('notifications.clearAll');
      await setMode('interface');
      await sleep(8000);
      const inInterface = pluginState();
      await setMode('all');
      await sleep(8000);
      const back = pluginState();
      check(inInterface.inSettings === false && !inInterface.marker && back.inSettings === false && back.listed && back.listed.enabled === false && !back.marker,
        'a plugin the user stopped loading is left stopped in Interface features, and All features does not load it again', { inInterface, back });
      const bin = path.join(profile.exts, fs.readdirSync(profile.exts).find((n) => n.startsWith('anthropic.claude-code-')), pi.BINARY);
      const enable = () => require('child_process').spawnSync(bin, ['plugin', 'enable', pi.REF], { env, encoding: 'utf8', timeout: 90000 });
      /* Stopped by the user while Interface features has it unloaded: the next mode leaves it stopped too. */
      enable();
      await setMode('interface');
      const unloaded = await until(() => { const s = pluginState(); return s.inSettings === false && s.marker ? s : null; }, 60000, 3000) || pluginState();
      await start('claudeCodePlus.disableWorkPlanPlugin');
      if (await until(dialog, 10000, 300)) await answerDialog('Stop loading it');
      await sleep(8000);
      const afterStop = pluginState();
      await exec('notifications.clearAll');
      await setMode('all');
      await sleep(8000);
      const leftStopped = pluginState();
      check(unloaded.marker && !afterStop.marker && leftStopped.inSettings === false && !leftStopped.marker,
        'Stop Loading the Work Plan Plugin while Interface features has it unloaded keeps it stopped once All features is chosen', { unloaded, afterStop, leftStopped });
      enable();
      check(pluginState().inSettings === true, 'and claude plugin enable loads it again, for the steps after this one', pluginState());
      await exec('notifications.clearAll');

      /* 6: the four settings' descriptions in the Settings editor. */
      const keys = tm.SWITCHES.filter((s) => s.key.startsWith('claudeCodePlus.')).map((s) => s.key);
      /* One setting at a time: the editor draws only the rows on screen, and on a small screen four do not fit. */
      const items = [];
      for (const key of keys) {
        await exec('workbench.action.openSettings', `@id:${key}`);
        const name = key.split('.').pop().replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
        const row = await until(() => page.evaluate((name) => {
          const e = [...document.querySelectorAll('.setting-item-contents')].find((x) => x.offsetParent
            && ((x.querySelector('.setting-item-title') || {}).innerText || '').replace(/\s+/g, ' ').toLowerCase().includes(name));
          return e ? { title: ((e.querySelector('.setting-item-title') || {}).innerText || '').replace(/\s+/g, ' ').trim(),
            text: ((e.querySelector('.setting-item-description') || {}).innerText || '').replace(/\s+/g, ' ').trim(),
            link: [...e.querySelectorAll('.setting-item-description a')].map((a) => a.innerText.trim()) } : null;
        }, name), 15000, 500);
        if (row) items.push(row);
        /* On macOS the Settings editor can open as a modal over the panel, which would take the next steps' clicks. */
        await exec('workbench.action.closeActiveEditor');
        await page.keyboard.press('Escape').catch(() => {});
      }
      check(items.length === keys.length && items.every((i) => /Used only while .+ is Custom\.$/.test(i.text) && !/#agentPlus/.test(i.text) && i.link.length >= 1),
        'the Settings editor shows the four settings, each description ending that it is used only while the token mode (a link) is Custom', items);
      await shot('token-mode-settings');
      await exec('workbench.action.closeActiveEditor');
    });

    /* A build of the same version of this extension that differs in one file is installed over the running copy, as
       installing a build locally does: every open window then runs a build that is no longer the installed one until it
       reloads. A supervisor of all conversations in window A still gains the conversation it opens; once A has reloaded it
       keeps the supervisors table, and window B, still on the earlier build, leaves it alone and says so. */
    await step('a steward of all after its extension is installed again', async () => {
      const front = threads[0];
      const dataDir = path.join(profile.home, '.claude', 'plugins', 'data', DATA_NAME);
      const file = path.join(dataDir, 'stewards.json');
      const table = () => { try { return JSON.parse(fs.readFileSync(file, 'utf8')).stewards || {}; } catch (_) { return {}; } };
      const manages = (id) => { const t = table()[front.id]; return !!t && Array.isArray(t.manages) && t.manages.includes(id); };
      const entries = () => {
        const dir = path.join(dataDir, 'windows');
        let names = [];
        try { names = fs.readdirSync(dir).filter((n) => /^\d+\.json$/.test(n)); } catch (_) { return []; }
        return names.map((n) => { try { return JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')); } catch (_) { return null; } }).filter(Boolean);
      };
      const sameFolder = (a, b) => (process.platform === 'win32' ? path.resolve(String(a)).toLowerCase() === path.resolve(String(b)).toLowerCase() : a === b);
      const entryOf = (folder) => entries().find((e) => Array.isArray(e.folders) && e.folders.some((f) => sameFolder(f, folder)));
      const hooks = path.join(__dirname, '..', '..', 'claude-plugin', 'agent-work-plan', 'hooks', 'steward-relay.py');
      let calls = 0;
      const act = (args, input) => {
        const line = `python3 ${hooks} ${args.join(' ')}` + (input ? ` <<'EOF'\n${input}\nEOF` : '');
        const answered = fakeHome.appendToolCall(transcriptOf(front), { sessionId: front.id, cwd: profile.folder,
          uuid: `${front.id.slice(0, 24)}${String(990000 + calls++).padStart(12, '0')}`, toolId: `toolu_again_${calls}`, command: line, description: 'Act for the user' });
        return new Promise((resolve) => {
          const kid = require('./lib/supervisors').spawnWithInput(process.platform === 'win32' ? 'python' : 'python3', [hooks, ...args, dataDir],
            { env: Object.assign({}, process.env, { CLAUDE_CODE_SESSION_ID: front.id }) }, input);
          let said = '';
          kid.stdout.on('data', (d) => { said += d; });
          kid.stderr.on('data', (d) => { said += d; });
          kid.on('error', (e) => resolve('could not run the script: ' + e.message));
          kid.on('exit', () => resolve(said.trim()));
        }).then((said) => { answered(said); return said; });
      };
      const stewardIn = (p) => until(async () => {
        for (const f of p.frames()) { try { if (await f.evaluate(() => /Managed by/.test(document.body ? document.body.innerText : ''))) return f; } catch (_) { /* gone */ } }
        return null;
      }, 30000, 500);
      const staleLine = (f) => f.evaluate(() => { const p = document.querySelector('p.stale'); return p ? { text: p.innerText.replace(/\s+/g, ' ').trim(), button: !!p.querySelector('button[data-act="reload"]') } : null; });

      /* Window A: once the Supervisor panel is about the conversation in front, that conversation is set to All. The panel
         follows the tab in front at its next pass; a click before then would go to the conversation that was in front
         earlier. */
      const headed = (f, t) => until(() => f.evaluate(() => { const b = document.querySelector('.head b'); return b ? b.textContent : ''; })
        .then((h) => h.includes(t.title.slice(0, 30))).catch(() => false), 20000, 300);
      for (const t of threads.slice(1, 3)) { await exec('claude-vscode.editor.open', t.id); await sleep(800); }
      await exec('claude-vscode.editor.open', front.id);
      await exec('workbench.view.extension.claudeCodePlusSteward');
      let panel = await stewardIn(page);
      const forFront = panel && await headed(panel, front);
      if (forFront && !await panel.locator('input[data-every]').isChecked()) await panel.locator('input[data-every]').click();
      const every = await until(() => table()[front.id] && table()[front.id].all === true, 10000, 300);
      check(!!panel && !!forFront && !!every, 'window A has a supervisor of all conversations in front', { front: front.id, forFront: !!forFront, table: table() });
      if (!panel || !every) return;

      /* Window B on a folder of its own, opened before the install so that it runs the earlier build too. */
      const folderS = fs.realpathSync.native((() => { const d = path.join(path.dirname(profile.folder), 'ws-s'); fs.mkdirSync(d, { recursive: true }); return d; })());
      const P = { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e6fe', title: 'Sort out the logging levels of the importer', days: 0,
        turns: [['Sort out the logging levels of the importer.', 'Set the noisy ones to debug.']] };
      fakeHome.writeThreads(profile.home, folderS, [P]);
      const before = Date.now();
      await call('await vscode.commands.executeCommand("vscode.openFolder", vscode.Uri.file(arg), { forceNewWindow: true }); return true;', folderS);
      const pageB = await w.pageOf(path.basename(folderS), 90000);
      const hostB = pageB ? await w.hostUp(before, folderS).catch(() => null) : null;
      check(!!pageB && !!hostB, 'a second window, B, opens on a folder of its own', { pageB: !!pageB });
      if (!pageB || !hostB) {
        if (pageB) await pageB.keyboard.press(process.platform === 'darwin' ? 'Meta+Shift+W' : 'Control+Shift+W').catch(() => {});
        return;
      }
      w.pin(profile.folder);
      const inB = (body, arg) => call(body, arg, 60000, folderS);
      let newId = '';
      try {
        await until(() => inB(`const mine = vscode.extensions.getExtension('xnervwang.claude-code-plus'); return !!(mine && mine.isActive);`), 60000, 1000);
        await inB('await vscode.commands.executeCommand("claude-vscode.editor.open", arg); return true;', P.id);
        const listedB = await until(() => { const e = entryOf(folderS); return e && e.sessions.includes(P.id) && e; }, 30000, 500);
        check(!!listedB, 'B shows a conversation of its own, which its entry lists', entryOf(folderS) || null);

        /* Installs the same package with one line added to its README, the way run.js installs the extension. */
        const extDir = path.join(profile.exts, fs.readdirSync(profile.exts).find((n) => /^xnervwang\.claude-code-plus-\d/.test(n)));
        const stamp = () => { try { return JSON.parse(fs.readFileSync(path.join(extDir, 'package.json'), 'utf8')).__metadata.installedTimestamp || 0; } catch (_) { return 0; } };
        const was = stamp();
        const rebuilt = path.join(out, 'rebuilt.vsix');
        const zipped = require('child_process').spawnSync(process.platform === 'win32' ? 'python' : 'python3', ['-I', '-c', [
          'import sys, zipfile',
          'src, dst = sys.argv[1], sys.argv[2]',
          'with zipfile.ZipFile(src) as a, zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED) as b:',
          '    for i in a.infolist():',
          '        data = a.read(i.filename)',
          '        if i.filename == "extension/README.md": data += b"\\n"',
          '        b.writestr(i, data)',
        ].join('\n'), vsix, rebuilt], { encoding: 'utf8' });
        const [tool] = require('@vscode/test-electron').resolveCliArgsFromVSCodeExecutablePath(exe, { reuseMachineInstall: true });
        const cliEnv = Object.assign({}, env);
        delete cliEnv.VSCODE_IPC_HOOK_CLI;
        const shell = process.platform === 'win32';
        const argv = ['--install-extension', rebuilt, '--force', `--extensions-dir=${profile.exts}`, `--user-data-dir=${profile.user}`];
        const r = zipped.status === 0 ? require('child_process').spawnSync(shell ? `"${tool}"` : tool, shell ? argv.map((a) => `"${a}"`) : argv,
          { env: cliEnv, encoding: 'utf8', shell, timeout: 180000 }) : null;
        const installed = r && r.status === 0 && await until(() => stamp() && stamp() !== was, 30000, 500);
        check(!!installed, 'the same version, rebuilt with one file changed, is installed over the running copy, as a local install does',
          { zipped: zipped.status === 0 ? 'ok' : (zipped.stderr || '').slice(0, 300), install: r ? `${r.status} ${(r.stdout || '').trim()} ${(r.stderr || '').trim()}`.slice(0, 600) : null });
        if (!installed) return;
        await sleep(3000);
        await shot('steward-installed-again');

        /* A `claude --bg` session the conversation in front of A starts while no window runs the installed build: some
           window still has to note its end and tell the conversation, through its inbox, which native Windows does not
           offer (src/stewards.js post()). */
        if (process.platform === 'win32') note('on native Windows a conversation is not told that a claude --bg session ended, so that check is left out here');
        else {
          const SECONDS = 30;
          fs.mkdirSync(path.join(profile.home, 'fake-bg'), { recursive: true });
          fs.writeFileSync(path.join(profile.home, 'fake-bg', 'claude'), BG_SESSION_SCRIPT(SECONDS), { mode: 0o755 });
          const jobs = () => { try { return fs.readdirSync(path.join(profile.home, '.claude', 'jobs')); } catch (_) { return []; } };
          const from = model.seen.length, jobsBefore = jobs();
          await exec('claude-vscode.editor.open', front.id);
          const f = await conversation(front, 60000);
          if (f) {
            await f.locator('[contenteditable][role="textbox"]').first().click();
            await page.keyboard.type(`Please ${ASK_FOR_BG_SESSION}.`);
            await page.keyboard.press('Enter');
            await until(() => model.seen.slice(from).some((x) => x.tool), 30000, 300);
            const asking = await until(() => f.evaluate(() => /Allow this bash command\?/.test(document.body.innerText) && document.body.innerText.includes('--bg')), 8000, 500);
            if (asking) await f.locator('button, [role="button"]').filter({ hasText: /^\s*1\s*Yes\s*$/ }).first().click({ timeout: 5000 });
          }
          const started = Date.now();
          const job = f && await until(() => jobs().find((j) => !jobsBefore.includes(j)), 30000, 500);
          check(!!job, 'with every window still on the replaced build, the conversation in front of A starts a claude --bg session',
            { frame: !!f, asks: model.seen.slice(from).map((x) => (x.ask || '').slice(0, 120)) });
          if (job) {
            /* The agents button counts background sessions from the live stylesheet, which a window of a replaced build
               keeps writing while no window runs the installed build. */
            const counted = await until(async () => { const b = await footer(f).catch(() => null); return b && /\b1 bg\b/.test(b.label) && b; }, 60000, 1000);
            check(!!counted, 'and the agents button of its tab counts that session', { button: await footer(f).catch(() => null) });
            const notice = /notice, not a message from the user: news of a `claude --bg` session this conversation started/;
            const told = await until(() => model.seen.slice(from).some((x) => notice.test(x.ask || '')), started + SECONDS * 1000 - Date.now() + 90000, 1000);
            check(!!told, 'and once it has finished, the conversation is told, which starts a turn, with no window reloaded',
              { job, asks: model.seen.slice(from).map((x) => (x.ask || '').slice(0, 160)) });
            await until(() => sessionStatus(front.id) === 'idle', 60000, 500);
          }
        }

        /* The supervisor opens a new conversation in A's folder. Running conversations reach the panel from `claude agents
           --json`, asked at most every 30 s. */
        const opened = await act(['--open', profile.folder], 'Start on the changelog, please.');
        newId = (/Session id: ([0-9a-f-]{36})/.exec(opened) || [])[1] || '';
        const gained = newId && await until(() => manages(newId), 15000, 300);
        const boxOf = (f, id) => f.evaluate((id) => { const b = document.querySelector(`input[data-id="${id}"]`); return b ? { checked: b.checked, disabled: b.disabled } : null; }, id);
        await exec('claude-vscode.editor.open', front.id);
        const rowOn = newId && await until(async () => { const b = await boxOf(panel, newId); return b && b.checked && b; }, 60000, 1000);
        const quietA = await staleLine(panel);
        const eA = entryOf(profile.folder), eB = entryOf(folderS);
        check(/^Opened: /.test(opened) && /It is now ticked for you in the Supervisor panel\./.test(opened) && !!gained && !!rowOn && !quietA,
          'with every window still on the replaced build, the supervisor of all gains the conversation it opened at once: the script reports the tick, stewards.json lists the conversation, and the panel shows it ticked without asking for a reload',
          { opened, gained: !!gained, row: rowOn || (newId && await boxOf(panel, newId)), line: quietA, manages: (table()[front.id] || {}).manages });
        const ledNew = newId ? sv.leadOf(newId) : null;
        check(!!ledNew && ledNew.lead === front.id, 'and leads it', ledNew);
        if (ledNew && ledNew.why !== 'opened') note(`the lead entry of the conversation a supervisor of all opened has why "${ledNew.why}", not "opened"`);
        check(!!eA && eA.installed === false && !!eB && eB.installed === false && typeof eA.build === 'string' && eA.build.length > 0 && eA.build === eB.build,
          'both windows\' entries say they run the same build, and not the installed one', { a: eA && [eA.build, eA.installed], b: eB && [eB.build, eB.installed] });
        await shot('steward-replaced-gains');

        /* A reloads and runs the installed build. */
        await w.reload();
        await until(() => call(`const mine = vscode.extensions.getExtension('xnervwang.claude-code-plus'); return !!(mine && mine.isActive);`), 60000, 1000);
        const eA2 = await until(() => { const e = entryOf(profile.folder); return e && e.installed === true && e; }, 30000, 500);
        check(!!eA2 && eA2.build !== (entryOf(folderS) || {}).build, 'after its reload A\'s entry says it runs the installed build, another than B\'s', { a: entryOf(profile.folder), b: entryOf(folderS) });

        /* Window B still runs the earlier build and leaves the table to A, so B's panel greys out its boxes, each with the
           reason on hover, and says so in one line. The row is for a conversation of A's that the supervisor has through
           All, which runs again once its tab is in front. */
        await exec('claude-vscode.editor.open', threads[1].id);
        await conversation(threads[1], 60000).catch(() => null);
        await exec('claude-vscode.editor.open', front.id);
        await inB('await vscode.commands.executeCommand("claude-vscode.editor.open", arg); await vscode.commands.executeCommand("workbench.view.extension.claudeCodePlusSteward"); return true;', P.id);
        const panelB = await stewardIn(pageB);
        const boxB = (f) => f.evaluate((id) => {
          const b = document.querySelector(`input[data-id="${id}"]`), w = b && b.closest('[data-why]'), all = document.querySelector('input[data-every]');
          return b ? { disabled: b.disabled, why: w ? w.dataset.why : '', allOff: !!all && all.disabled } : null;
        }, threads[1].id);
        const firstB = panelB && await until(async () => { const b = await boxB(panelB); return b && b.disabled && b; }, 60000, 1000);
        const lineB = panelB ? await staleLine(panelB) : null;
        check(!!firstB && firstB.allOff && /^Reload the window first: it runs an earlier build of Claude Code Plus than the one now installed/.test(firstB.why)
          && !table()[P.id] && !!lineB && lineB.button
          && /^This window runs an earlier build of Claude Code Plus than the one now installed, so ticks made here cannot be saved and the boxes are greyed out\./.test(lineB.text),
          'window B, still on the earlier build, greys out the boxes of its Supervisor panel once A runs the installed one, with the reason on hover and in one line beside a Reload Window button',
          { box: firstB || (panelB && await boxB(panelB)), saved: table()[P.id] || null, line: lineB });
        await (async () => { await pageB.screenshot({ path: path.join(shotsDir, `${String(++shotNo).padStart(2, '0')}-steward-replaced-window-b.png`) }).catch(() => {}); })();

        /* A keeps the table: turning All off there is saved. */
        await exec('claude-vscode.editor.open', front.id);
        await exec('workbench.view.extension.claudeCodePlusSteward');
        panel = await stewardIn(page);
        if (panel && await headed(panel, front)) await panel.locator('input[data-every]').click();
        const offA = panel && await until(() => table()[front.id] && table()[front.id].all !== true, 10000, 300);
        check(!!offA, 'and A, reloaded, keeps the table: turning All off there is saved', table()[front.id] || null);
      } finally {
        if (newId) await act(['--close', '--confirmed', newId]).catch(() => '');
        await call('setTimeout(() => vscode.commands.executeCommand("workbench.action.closeWindow"), 200); return true;', undefined, 60000, folderS).catch(() => {});
        await until(async () => !(await w.pageOf(path.basename(folderS), 1000)), 20000, 500);
        w.pin(undefined);
        await exec('claude-vscode.editor.open', front.id).catch(() => {});
        await exec('workbench.view.extension.claudeCodePlusSteward').catch(() => {});
        const p = await stewardIn(page);
        if (p && await p.locator('input[data-every]').isChecked().catch(() => false)) await p.locator('input[data-every]').click();
        if (p) await p.locator('button[data-act="none"]').click().catch(() => {});
        await until(async () => (await claudeTabs()).some((x) => titled(x.label, front.title)), 10000, 300);
        await exec('workbench.action.closePanel').catch(() => {});
      }
    });

    /* src/update-hold.js against the stand-in Marketplace (lib/fake-gallery.js). This window has no network, so VS Code
       cannot install from the real one. */
    await step('Claude Code\'s updates managed by Claude Code Plus', async () => {
      const cc = await call(`const e = vscode.extensions.getExtension('anthropic.claude-code'); return e ? { version: e.packageJSON.version, dir: e.extensionPath } : null;`);
      check(!!cc, 'Claude Code is installed', cc);
      if (!cc) return;
      const SETTING = 'manageClaudeCodeUpdates';
      const value = () => call(`return vscode.workspace.getConfiguration('claudeCodePlus').get(${JSON.stringify(SETTING)});`);
      const toasts = () => notificationItems(page, '.notifications-toasts');
      const toastWith = (re, ms = 30000) => until(async () => (await toasts()).find((n) => re.test(n.text)), ms, 300);
      const press = (label) => page.locator('.notifications-toasts .monaco-button').filter({ hasText: new RegExp(`^\\s*${label}\\s*$`) }).first().click();
      /* Claude Code's own files as installed, before the patch: the patch keeps them beside the patched ones. */
      const A = require('../../src/adapters');
      const pristine = {};
      for (const a of A) {
        const file = a.targetFile(cc.dir), rel = path.relative(cc.dir, file).split(path.sep).join('/');
        pristine[rel] = fs.existsSync(file + a.BACKUP_SUFFIX) ? fs.readFileSync(file + a.BACKUP_SUFFIX, 'utf8') : fs.readFileSync(file, 'utf8');
      }
      const WAITS = '2.1.9001', FITS = '2.1.9002';
      gallery.set([{ version: WAITS, files: Object.assign({}, pristine, { 'webview/index.js': 'nothing the patch could fit();' }) }]);
      gallery.seen.length = 0;
      check(await value() === false, 'the run\'s settings turn the setting off before the window starts, so nothing asks at the start', await value());
      await exec('notifications.clearAll');

      /* The command asks while it is off, as the first start does; Manage Updates turns it on. */
      await start('claudeCodePlus.checkClaudeCodeUpdate');
      const asked = await toastWith(/^Let Claude Code Plus manage updates for Claude Code\? /, 15000);
      check(!!asked && asked.buttons.join('|') === 'Manage Updates|Keep Automatic Updates'
        && /VS Code will stop updating Claude Code automatically/.test(asked.text)
        && /If you uninstall Claude Code Plus, VS Code resumes automatic updates for Claude Code\.$/.test(asked.text),
      'Check for Claude Code Updates, run while the setting is off, asks whether Claude Code Plus should manage the updates', asked);
      if (!asked) return;
      await press('Manage Updates');
      check(!!await until(async () => (await value()) === true, 10000, 300), 'Manage Updates turns claudeCodePlus.manageClaudeCodeUpdates on', await value());

      /* Then the check. The pin, which is VS Code's install of the installed version, fails without a network; the
         newer version on the stand-in Marketplace does not fit, so a notice reports it and it is not installed. */
      const waits = await toastWith(new RegExp(`^Claude Code ${WAITS.replace(/\./g, '\\.')} is available, but Claude Code Plus does not support it yet\\. Claude Code stays at ${cc.version.replace(/\./g, '\\.')} `), 60000);
      check(!!waits, `a newer Claude Code (${WAITS}) whose files the patch does not fit is reported in a notice, and Claude Code stays at ${cc.version}`, await toasts());
      await exec('claudeCodePlus.status');
      const status = await toastWith(/^Claude Code Plus — /, 10000);
      check(!!status && status.text.includes(`Managed Claude Code updates: On, staying at ${cc.version} until Claude Code Plus supports ${WAITS}`),
        'Show Status says Claude Code stays where it is until a release supports that version', status && status.text.slice(-300));

      await exec('notifications.clearAll');
      gallery.set([{ version: FITS, files: pristine }]);
      await start('claudeCodePlus.checkClaudeCodeUpdate');
      const failed = await toastWith(new RegExp(`^Claude Code Plus could not install Claude Code ${FITS.replace(/\./g, '\\.')}: .+\\. Claude Code stays at ${cc.version.replace(/\./g, '\\.')}, and Claude Code Plus will try again at its next check\\.$`), 120000);
      check(!!failed, `a newer version whose files fit (${FITS}) is installed through VS Code, and the notice gives VS Code's reason for failing`, await toasts());
      const pkgReads = gallery.seen.filter((r) => r.path === `/pkg/${FITS}.vsix`);
      const sent = pkgReads.reduce((n, r) => n + r.bytes, 0);
      check(gallery.seen.every((r) => r.path === '/gallery' || /^\/pkg\/[\d.]+\.vsix$/.test(r.path)) && pkgReads.length > 0 && pkgReads.every((r) => r.range)
        && sent < gallery.size(FITS) / 2, 'only the Marketplace\'s answer and parts of the package are fetched, by byte range',
      { seen: gallery.seen.map((r) => `${r.method} ${r.path} ${r.range} ${r.bytes}`), size: gallery.size(FITS) });

      /* Off: where to check Auto Update, and a button to Claude Code's row in the Extensions view. */
      await exec('notifications.clearAll');
      await call(`await vscode.workspace.getConfiguration('claudeCodePlus').update(${JSON.stringify(SETTING)}, false, vscode.ConfigurationTarget.Global); return true;`);
      const off = await toastWith(/^Claude Code Plus no longer manages updates for Claude Code, which stays at /, 15000);
      check(!!off && off.buttons.join('|') === 'Show in Extensions' && off.text.includes(`stays at ${cc.version}.`) && /check "Auto Update"\.$/.test(off.text),
        'turning it off brings a notice that says Claude Code stays at its version and where to check Auto Update, and has a Show in Extensions button', off);
      if (off) {
        await press('Show in Extensions');
        const listed = await until(() => page.evaluate(() => {
          const side = document.getElementById('workbench.parts.sidebar');
          const text = side && side.offsetParent ? side.innerText : '';
          return /\bEXTENSIONS\b/i.test(text) && /Claude Code/.test(text) && /Anthropic/.test(text) && text.slice(0, 400);
        }), 15000, 300);
        check(!!listed, 'Show in Extensions opens the Extensions view with Claude Code listed, where its context menu has Auto Update', listed);
        await exec('workbench.action.closeSidebar').catch(() => {});
      }
      await exec('notifications.clearAll');
      await exec('workbench.action.closeAllEditors');
      await openNotes();
    });

    /* While the window runs this extension, a later version is installed, first from inside the window as the
       Extensions view and Install from VSIX do, then from the command line of the VS Code that runs it. The editor
       neither restarts the extension nor tells it, so the extension itself says that the window runs the earlier
       version until it reloads (src/update-notice.js). Last, the package the run started with, an earlier version, is
       installed back with no notice, and the notice's Reload Window button then restarts the window on it. */
    await step('an update asks for a reload', async () => {
      const ID = 'xnervwang.claude-code-plus';
      const running = () => call(`const e = vscode.extensions.getExtension('${ID}'); return e ? { version: e.packageJSON.version, active: e.isActive, pid: process.pid } : null;`);
      const listed = () => { try { return JSON.parse(fs.readFileSync(path.join(profile.exts, 'extensions.json'), 'utf8')).filter((e) => e.identifier && e.identifier.id === ID).map((e) => e.version); } catch (_) { return []; } };
      /* A machine with no inotify instance or watch left for this user refuses the watch itself, which the extension
         logs (src/update-notice.js); then this step cannot check anything, whatever the code does. The log read is the
         newest extension host's, which is this window's. */
      const refused = () => {
        const walk = (d) => { try { return fs.readdirSync(d, { withFileTypes: true }).flatMap((n) => (n.isDirectory() ? walk(path.join(d, n.name)) : [path.join(d, n.name)])); } catch (_) { return []; } };
        const at = (f) => path.basename(path.dirname(f));
        const newest = walk(path.join(profile.user, 'logs')).filter((f) => /[\\/]output_logging_[^\\/]+[\\/]\d+-Claude Code Plus\.log$/.test(f))
          .sort((a, b) => (at(a) < at(b) ? -1 : at(a) > at(b) ? 1 : 0)).pop();
        let text = '';
        try { text = newest ? fs.readFileSync(newest, 'utf8') : ''; } catch (_) { /* gone */ }
        const m = /extensions\.json: (EMFILE|ENOSPC)\b/.exec(text);
        return m ? m[1] : '';
      };
      const verdict = (cond, msg, detail) => {
        const code = cond ? '' : refused();
        if (code) note(`${msg}: not checked, since this machine refused to watch another file (${code})`);
        else check(cond, msg, detail);
      };
      const was = await running();
      check(!!was && was.active && listed().includes(was.version), 'the window runs the version of this extension that is installed', { running: was, listed: listed() });
      if (!was || !was.active) return;
      if (refused()) { note(`the update notice is not checked: this machine refused to watch extensions.json (${refused()})`); return; }
      const bump = (n) => was.version.split('.').map((x, i, a) => (i === a.length - 1 ? String(Number(x) + n) : x)).join('.');
      const later = [bump(1), bump(2)];

      /* The package of the run with another version in its manifest and its package.json. */
      const py = process.platform === 'win32' ? 'python' : 'python3';
      const repack = (version) => {
        const dst = path.join(out, `update-${version}.vsix`);
        const r = require('child_process').spawnSync(py, ['-I', '-c', [
          'import json, re, sys, zipfile',
          'src, dst, version = sys.argv[1:4]',
          'with zipfile.ZipFile(src) as a, zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED) as b:',
          '    for i in a.infolist():',
          '        data = a.read(i.filename)',
          '        if i.filename == "extension/package.json":',
          '            p = json.loads(data)',
          '            p["version"] = version',
          '            data = json.dumps(p, indent=2).encode()',
          '        elif i.filename == "extension.vsixmanifest":',
          '            data = re.sub(rb\'(<Identity [^>]*Version=")[^"]*\', lambda m: m.group(1) + version.encode(), data, count=1)',
          '        b.writestr(i, data)',
        ].join('\n'), vsix, dst, version], { encoding: 'utf8' });
        return r.status === 0 ? { file: dst } : { error: `${r.status} ${(r.stderr || '').slice(0, 300)}` };
      };
      const packed = later.map(repack);
      check(packed.every((p) => p.file), `the package is rebuilt as ${later.join(' and ')}`, packed);
      if (!packed.every((p) => p.file)) return;

      const [tool] = require('@vscode/test-electron').resolveCliArgsFromVSCodeExecutablePath(exe, { reuseMachineInstall: true });
      const cliEnv = Object.assign({}, env);
      delete cliEnv.VSCODE_IPC_HOOK_CLI;
      const shell = process.platform === 'win32';
      const cli = (file, force) => {
        const argv = ['--install-extension', file, ...(force ? ['--force'] : []), `--extensions-dir=${profile.exts}`, `--user-data-dir=${profile.user}`];
        const r = require('child_process').spawnSync(shell ? `"${tool}"` : tool, shell ? argv.map((a) => `"${a}"`) : argv,
          { env: cliEnv, encoding: 'utf8', shell, timeout: 180000 });
        return { ok: r.status === 0, said: `${r.status} ${(r.stdout || '').trim()} ${(r.stderr || '').trim()}`.slice(0, 600) };
      };
      const said = (version) => `Claude Code Plus ${version} is installed. Reload the window once to start it; until then this window runs ${was.version}.`;
      const shown = () => notificationItems(page, '').then((all) => all.filter((n) => / is installed\. Reload the window once to start it; until then this window runs /.test(n.text)));
      const noticeOf = (version) => until(async () => (await shown()).find((n) => n.text === said(version)), 30000, 300);

      await exec('notifications.clearAll');
      let reloaded = false;
      try {
        /* 1: from the window. */
        const fromWindow = await call(`await vscode.commands.executeCommand('workbench.extensions.installExtension', vscode.Uri.file(arg)); return true;`, packed[0].file, 300000)
          .then(() => '', (e) => String(e.message || e));
        const listed1 = await until(() => listed().includes(later[0]), 30000, 300);
        const n1 = listed1 && await noticeOf(later[0]);
        const r1 = await running();
        verdict(!fromWindow && !!listed1 && !!n1 && n1.buttons.includes('Reload Window') && !!r1 && r1.version === was.version && r1.pid === was.pid,
          `installed from the window, ${later[0]} is told with a Reload Window button, while the window goes on running ${was.version} in the same extension host`,
          { install: fromWindow, listed: listed(), notices: await shown(), running: r1 });
        await shot('update-notice-window');

        /* 2: from the command line. */
        const fromCli = cli(packed[1].file, false);
        const listed2 = fromCli.ok && await until(() => listed().includes(later[1]), 30000, 300);
        const n2 = listed2 && await noticeOf(later[1]);
        const r2 = await running();
        verdict(fromCli.ok && !!listed2 && !!n2 && n2.buttons.includes('Reload Window') && !!r2 && r2.pid === was.pid
          && (await shown()).filter((n) => n.text === said(later[0])).length <= 1,
          `installed from the command line, ${later[1]} is told the same way, and ${later[0]} is not told again`,
          { install: fromCli.said, listed: listed(), notices: await shown(), running: r2 });
        await shot('update-notice-cli');

        /* 3: the run's own package, an earlier version, installed back over the later one: no further notice. */
        const back = cli(vsix, true);
        const listed3 = back.ok && await until(() => { const l = listed(); return l.includes(was.version) && !l.includes(later[1]); }, 30000, 300);
        await sleep(3000);
        await exec('notifications.showList');
        await sleep(800);
        const all3 = await shown();
        verdict(!!listed3 && all3.filter((n) => n.text === said(later[0])).length <= 1 && all3.filter((n) => n.text === said(later[1])).length === 1
          && !all3.some((n) => n.text.startsWith(`Claude Code Plus ${was.version} is installed.`)),
          `with ${was.version} installed back over ${later[1]}, nothing more is said`, { install: back.said, listed: listed(), notices: all3 });

        /* 4: Reload Window on the notice for the last version announced. */
        const before = Date.now();
        const clicked = await page.evaluate((text) => {
          const n = [...document.querySelectorAll('.notification-list-item')].find((e) => e.offsetParent && e.innerText.includes(text));
          const b = n && [...n.querySelectorAll('.monaco-button')].find((x) => x.innerText.trim() === 'Reload Window');
          if (b) b.click();
          return !!b;
        }, said(later[1]));
        let host = null;
        if (clicked) {
          await sleep(1500);
          await page.waitForSelector('.monaco-workbench', { timeout: 90000 }).catch(() => {});
          host = await w.hostUp(before).catch(() => null);
          reloaded = !!host;
        }
        const r4 = reloaded && await until(async () => { const r = await running().catch(() => null); return r && r.active && r; }, 60000, 1000);
        verdict(clicked && !!r4 && r4.version === was.version && r4.pid !== was.pid,
          `its Reload Window button reloads the window, which runs ${was.version} again`, { clicked, host: !!host, running: r4 || null });
      } finally {
        if (!listed().every((v) => v === was.version)) cli(vsix, true);
        if (!reloaded) await w.reload().catch(() => {});
        await until(async () => { const r = await running().catch(() => null); return r && r.active; }, 60000, 1000);
        await exec('notifications.clearAll').catch(() => {});
        await exec('notifications.hideList').catch(() => {});
      }
    });

    /* After the reload, the new window folds in an exited window's open-latency file only if nobody has written it for
       a day (foldGone in src/openlatency.js). */
    await step('open-latency files of exited windows', async () => {
      const dir = path.join(profile.user, 'User', 'globalStorage', 'xnervwang.claude-code-plus');
      const exited = [];
      while (exited.length < 2) {
        const pid = require('child_process').spawnSync(process.execPath, ['-e', '']).pid;
        if (!exited.includes(pid)) exited.push(pid);
      }
      const put = (pid, tag, ageMs) => {
        const f = path.join(dir, `open-latency-${pid}.jsonl`);
        const rows = [1, 2].map((n) => ({ what: 'panel', trigger: 'click', waited: 10000 + n, at: `2026-09-1${n}T00:00:00.000Z`, tag }));
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(f, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
        const t = (Date.now() - ageMs) / 1000;
        fs.utimesSync(f, t, t);
        return f;
      };
      const gone = put(exited[0], 'exited-two-days-ago', 2 * 24 * 3600 * 1000);
      const left = put(exited[1], 'exited-an-hour-ago', 3600 * 1000);
      const leftText = fs.readFileSync(left, 'utf8');
      const files = () => { try { return fs.readdirSync(dir).filter((n) => n.startsWith('open-latency-')); } catch (_) { return []; } };
      await w.reload();
      const host = await until(() => call(`const e = vscode.extensions.getExtension('xnervwang.claude-code-plus');
        return e && e.isActive ? process.pid : null;`).catch(() => null), 60000, 1000);
      const own = host ? path.join(dir, `open-latency-${host}.jsonl`) : '';
      const count = (tag) => { try { return fs.readFileSync(own, 'utf8').split('\n').filter((l) => l.includes(`"tag":"${tag}"`)).length; } catch (_) { return 0; } };
      const folded = !!host && await until(() => !fs.existsSync(gone) && count('exited-two-days-ago') === 2, 15000, 500);
      check(!!folded, 'each record of a window that exited two days ago is in the new window\'s file exactly once, and the old file is gone',
        { host, gone: fs.existsSync(gone), folded: count('exited-two-days-ago'), files: files() });
      let leftNow = null;
      try { leftNow = fs.readFileSync(left, 'utf8'); } catch (_) { /* taken */ }
      check(leftNow === leftText && count('exited-an-hour-ago') === 0, 'the hour-old file of another exited window is left as it was',
        { left: leftNow, taken: count('exited-an-hour-ago'), files: files() });
      fs.rmSync(left, { force: true });
    });

    await step('commands', async () => {
      await exec('notifications.clearAll');
      await exec('claudeCodePlus.status');
      const status = await until(async () => (await toasts()).find((x) => x.startsWith('Claude Code Plus — ')) || '', 10000, 300);
      check(/^Claude Code Plus — Claude Code panel anthropic\.claude-code-\S+: patched \| Claude Code host anthropic\.claude-code-\S+: patched \| Claude Code manifest anthropic\.claude-code-\S+: patched \| Token mode: All features \(agentPlus\.tokenMode\); in Claude Code: work plan on, time-zone note on, conversation brief on, notices when a detached command stops on \| Managed Claude Code updates: Off$/.test(status),
        'Show Status says the three files of Claude Code are patched, the token mode, and that Claude Code\'s updates are not managed', status);
      await shot('command-status');
      await exec('notifications.clearAll');

      await exec('claudeCodePlus.openSettings');
      const settings = await until(() => page.evaluate(() => {
        const e = document.querySelector('.settings-editor');
        return e && e.offsetParent && /Claude Code Plus/.test(e.innerText) && e.innerText.slice(0, 400);
      }), 15000, 500);
      check(!!settings && (await tabs()).some((g) => g.tabs.some((t) => t.active && t.label === 'Settings')), 'Settings opens VS Code\'s settings at this extension\'s own', settings);
      const declared = Object.keys(require('../../package.json').contributes.configuration.properties).length;
      const found = await page.evaluate(() => ((document.querySelector('.settings-editor .settings-count-widget') || {}).innerText || '').trim());
      check(found === `${declared} Settings Found`, `and lists all ${declared} of them, and nothing else`, found);
      await shot('command-settings');
      await exec('workbench.action.closeActiveEditor');

      await start('claudeCodePlus.disableWorkPlanPlugin');
      const d = await until(dialog, 10000, 300);
      check(!!d && d.text.includes('Stop Claude Code loading the work plan plugin?') && d.buttons.includes('Stop loading it') && d.buttons.includes('Cancel'),
        'Stop Loading the Work Plan Plugin asks first, with Stop loading it and Cancel', d);
      await shot('command-stop-loading');
      if (d) check(await answerDialog('Cancel'), 'and Cancel closes the question');
    });

    /* Another conversation named in a reply, by its title, by its title in corner brackets and by the first 8 characters
       of its id: a link for each, drawn by Claude Code's own link component; hovering names the conversation and its
       agent; a click brings its tab forward; with claudeCodePlus.show.conversationLinks off, no links. The conversation
       is one of this window's, open in a tab behind, with an id no other conversation here starts with. Near the end, since
       it opens tabs the steps before arrange. */
    await step('conversation links in replies', async () => {
      if (!conv) throw new Error('the conversation did not open');
      const L = { id: 'c0ffee12-4b5e-4f60-8a71-92b3c4d5e6a1', title: 'Map the retry settings of the export job', days: 0,
        turns: [['Map the retry settings of the export job.', 'They are in config/export.yml, under retry.']] };
      fakeHome.writeThreads(profile.home, profile.folder, [L]);
      await exec('claude-vscode.editor.open', L.id);
      const behind = await until(async () => (await claudeTabs()).find((x) => titled(x.label, L.title)), 30000, 500);
      await exec('claude-vscode.editor.open', tab0.id);
      const inFront = await until(async () => (await claudeTabs()).find((x) => x.active && titled(x.label, tab0.title)), 15000, 300);
      check(!!behind && !!inFront, 'the conversation the reply will name is open in a background tab', await claudeTabs());
      const panel = await conversation(tab0).catch(() => null) || conv;
      const MENTION = `vscode://xnervwang.claude-code-plus/open?session=${L.id}&source=claude-code`;
      const linksNow = () => panel.evaluate((href) => {
        const last = [...document.querySelectorAll('[data-testid="assistant-message"]')].pop();
        if (!last || !/By its short id/.test(last.textContent)) return null;
        return [...last.querySelectorAll('a')].filter((a) => a.getAttribute('href') === href)
          .map((a) => ({ text: a.textContent, own: a.getAttribute('target') === '_blank' && /noopener/.test(a.getAttribute('rel') || '') }));
      }, MENTION);
      await panel.locator('[contenteditable][role="textbox"]').first().click();
      await page.keyboard.type(`Name the conversation ${L.id} titled ${L.title}.`);
      await page.keyboard.press('Enter');
      const drawn = await until(async () => { const l = await linksNow(); return l && l.length === 3 ? l : null; }, 60000, 500);
      check(!!drawn && drawn.map((x) => x.text).join('|') === `${L.title}|${L.title}|${L.id.slice(0, 8)}` && drawn.every((x) => x.own),
        'a reply naming another conversation by its title, by its title in corner brackets and by its short id has a link for each, drawn by Claude Code\'s own link component',
        drawn || await linksNow());
      const link = panel.locator(`[data-testid="assistant-message"] a[href="${MENTION}"]`).first();
      /* A pointer that arrives while the reply is still being laid out can miss the mouseover; it leaves and comes back. */
      let tip = '';
      for (let i = 0; i < 3 && !tip; i++) {
        await page.mouse.move(5, 5);
        await link.scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {});
        await link.hover({ timeout: 10000 }).catch(() => {});
        tip = await until(() => panel.evaluate(() => { const b = document.querySelector('[data-ccp-label]'); return b ? b.textContent : ''; }), 4000, 200) || '';
      }
      check(typeof tip === 'string' && tip.startsWith(`${L.title}\nClaude Code conversation ${L.id.slice(0, 8)}`),
        'hovering over one names the conversation and its agent', tip);
      await shot('conversation-links-hover');
      let clickError = '';
      await link.click({ timeout: 15000 }).catch((e) => { clickError = String((e && e.message) || e).slice(0, 800); });
      const jumped = await until(async () => (await claudeTabs()).find((x) => x.active && titled(x.label, L.title)), 15000, 300);
      check(!!jumped, 'clicked, it brings that conversation\'s tab to the front in this window', { clickError, tabs: await claudeTabs(), toasts: await toasts() });
      await exec('claude-vscode.editor.open', tab0.id);
      await until(async () => (await claudeTabs()).find((x) => x.active && titled(x.label, tab0.title)), 15000, 300);
      const setLinks = (v) => call(`await vscode.workspace.getConfiguration('claudeCodePlus').update('show.conversationLinks', arg, vscode.ConfigurationTarget.Global); return true;`, v);
      await setLinks(false);
      const gone = await until(async () => { const l = await linksNow(); return l && !l.length ? l : null; }, 20000, 500);
      check(!!gone, 'with claudeCodePlus.show.conversationLinks off the reply has no such links, without a reload', await linksNow());
      await setLinks(true);
      const back = await until(async () => { const l = await linksNow(); return l && l.length === 3 ? l : null; }, 20000, 500);
      check(!!back, 'and turned on again they are back', await linksNow());
      await call(`const t = vscode.window.tabGroups.all.flatMap((g) => g.tabs).find((x) => x.input && x.input.viewType === ${JSON.stringify(PANEL_VIEW)}
        && x.label && arg.startsWith(x.label.replace(/…$/, '')) && x.label.length >= 12); if (t) await vscode.window.tabGroups.close(t); return !!t;`, L.title);
    });

    /* More of the links to other conversations, with a conversation source registered with Agent Plus from the test
       helper and used by nothing else: it lists the conversations the step gives it, tells Agent Plus when they change,
       and records what Agent Plus asks it to open. Its conversations are kept outside the window's folders, so Agent
       Plus's views do not show them. Registered here, it stands for another agent such as Codex. */
    await step('conversation links: ids, code, own and placeholder titles, late and another agent', async () => {
      const AGENT = 'ccp-test-agent', elsewhere = path.join(path.dirname(profile.folder), 'test-agent-elsewhere');
      const Z = { sessionId: 'feedf00d-1111-4222-8333-444444444444', title: 'Tune the cache of the pricing service', cwd: elsewhere,
        state: 'idle', activity: 'stopped', running: true, lastActiveAt: Date.now() };
      const Q = { sessionId: 'decafbad-1111-4222-8333-444444444444', title: '(untitled)', cwd: elsewhere, state: 'idle', activity: 'stopped',
        running: true, lastActiveAt: Date.now() };
      const listAs = (list) => call('const st = globalThis.__ccpTestAgent; st.list = arg; st.changed.fire(); return st.list.length;', list);
      const reg = await call(`const ap = vscode.extensions.getExtension('xnervwang.agent-plus').exports.agentPlus;
        const changed = new vscode.EventEmitter();
        const st = globalThis.__ccpTestAgent = { list: arg.list, opened: [], changed };
        const r = ap.registerSource({ protocol: 1, id: arg.id, label: 'Test agent', onDidChangeConversations: changed.event,
          listConversations: async () => st.list.map((c) => Object.assign({}, c)),
          open: async (sessionId, row) => { st.opened.push({ sessionId, title: row && row.title, cwd: row && row.cwd }); return 'here'; } });
        st.registration = r.registration;
        return { accepted: r.accepted, code: r.code, features: ap.features };`, { id: AGENT, list: [Q] });
      check(!!reg && reg.accepted && (reg.features || []).includes('allConversations'),
        'a source standing for another agent registers with an Agent Plus that offers every agent\'s conversations', reg);
      try {
        await exec('claude-vscode.editor.open', tab0.id);
        const panel = await conversation(tab0);
        if (!panel) throw new Error('the conversation did not open');
        const say = async (text, marker) => {
          await panel.locator('[contenteditable][role="textbox"]').first().click();
          await page.keyboard.type(ECHO_REQUEST(text));
          await page.keyboard.press('Enter');
          return until(() => panel.evaluate((m) => [...document.querySelectorAll('[data-testid="assistant-message"]')].some((r) => r.textContent.includes(m)), marker), 30000, 300);
        };
        const linksIn = (marker) => panel.evaluate((m) => {
          const r = [...document.querySelectorAll('[data-testid="assistant-message"]')].filter((x) => x.textContent.includes(m)).pop();
          if (!r) return null;
          return [...r.querySelectorAll('a[href^="vscode://xnervwang.claude-code-plus/open?session="]')].map((a) => {
            const q = new URLSearchParams(a.getAttribute('href').split('?')[1]);
            return { text: a.textContent, session: q.get('session'), source: q.get('source'), pre: !!a.closest('pre'), code: !!a.closest('code') };
          });
        }, marker);
        const ofZ = (l) => (l || []).filter((x) => x.session === Z.sessionId && x.source === AGENT);

        /* A reply that names a conversation no agent has listed yet. */
        const LATE = 'not in the list yet';
        check(!!await say(`${Z.title} is ${LATE}.`, LATE), 'the fake model gave the reply naming a conversation no agent lists yet');
        await sleep(4000);
        const before = await linksIn(LATE);
        await listAs([Q, Z]);
        const after = await until(async () => { const l = ofZ(await linksIn(LATE)); return l.length ? l : null; }, 45000, 500);
        check(!!before && !ofZ(before).length && !!after && after[0].text === Z.title,
          'a reply naming a conversation not listed yet has no link to it, and gets one once its agent lists it, without a reload', { before, after });

        const RULES = 'Placeholder:';
        const text = `Its full id is ${Z.sessionId} here. Own: ${tab0.title}, \u300c${tab0.title}\u300d and ${tab0.id}. `
          + `${RULES} \u300c(untitled)\u300d and (untitled), but ${Q.sessionId} by its id.\n\n\`\`\`\n${Z.title}\n${Z.sessionId}\n\`\`\`\n\n`
          + `In inline code: \`${Z.title}\` and \`${Z.sessionId}\`.`;
        check(!!await say(text, RULES), 'the fake model\'s reply holds ids, code, the conversation\'s own name and a placeholder');
        const l = await until(async () => { const x = await linksIn(RULES); return x && x.some((y) => y.session === Q.sessionId) ? x : null; }, 30000, 500) || await linksIn(RULES) || [];
        const prose = ofZ(l).filter((x) => !x.code && !x.pre && x.text === Z.sessionId);
        check(prose.length === 1, 'a full session id in the prose of a reply is a link to its conversation', l);
        check(!l.some((x) => x.pre) && !ofZ(l).some((x) => x.code && x.text === Z.title) && ofZ(l).filter((x) => x.code && !x.pre && x.text === Z.sessionId).length === 1,
          'in a code block neither the title nor the id is linked, and in inline code only the id is', l);
        check(!l.some((x) => x.session === tab0.id) && prose.length === 1, 'the conversation\'s own title and id are not linked, in the same reply where another\'s id is', l);
        check(!l.some((x) => /^\(untitled\)$/.test(x.text)) && l.filter((x) => x.session === Q.sessionId && x.text === Q.sessionId).length === 1,
          'a conversation titled (untitled) is linked by its id, not by that title', l);

        const link = panel.locator(`[data-testid="assistant-message"] a[href="vscode://xnervwang.claude-code-plus/open?session=${Z.sessionId}&source=${AGENT}"]`).first();
        let tip = '';
        for (let i = 0; i < 3 && !tip; i++) {
          await page.mouse.move(5, 5);
          await link.scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {});
          await link.hover({ timeout: 10000 }).catch(() => {});
          tip = await until(() => panel.evaluate(() => { const b = document.querySelector('[data-ccp-label]'); return b ? b.textContent : ''; }), 4000, 200) || '';
        }
        check(typeof tip === 'string' && tip.startsWith(`${Z.title}\nTest agent conversation ${Z.sessionId.slice(0, 8)}`),
          'hovering over another agent\'s conversation names that agent', tip);
        const tabsBefore = (await claudeTabs()).length;
        await link.click({ timeout: 15000 }).catch(() => {});
        const opened = await until(async () => { const o = await call('return globalThis.__ccpTestAgent.opened;'); return o && o.length ? o : null; }, 15000, 300);
        check(!!opened && opened.length === 1 && opened[0].sessionId === Z.sessionId && opened[0].title === Z.title && opened[0].cwd === elsewhere
          && (await claudeTabs()).length === tabsBefore,
          'clicked, it goes through agentPlus.openConversation to that agent\'s own way of opening it, with its title and folder, and opens no Claude Code tab', { opened, tabs: await claudeTabs() });
        await shot('conversation-links-another-agent');

        /* A panel opened after the list was sent. Its conversation has an earlier reply that names Z. */
        const P = { id: 'c0ffee12-4b5e-4f60-8a71-92b3c4d5e6a2', title: 'Ask who tunes the pricing cache', days: 0,
          turns: [['Who tunes the pricing cache?', `That is ${Z.title}, the other agent's conversation.`]] };
        fakeHome.writeThreads(profile.home, profile.folder, [P]);
        await exec('claude-vscode.editor.open', P.id);
        const late = await conversation(P).catch(() => null);
        const inP = late ? await until(() => late.evaluate((h) => !!document.querySelector(`[data-testid="assistant-message"] a[href="${h}"]`),
          `vscode://xnervwang.claude-code-plus/open?session=${Z.sessionId}&source=${AGENT}`), 30000, 500) : false;
        check(!!inP, 'a panel opened after the list was sent also links the conversation named in its earlier reply');
        await call(`const t = vscode.window.tabGroups.all.flatMap((g) => g.tabs).find((x) => x.input && x.input.viewType === ${JSON.stringify(PANEL_VIEW)}
          && x.label && arg.startsWith(x.label.replace(/…$/, '')) && x.label.length >= 12); if (t) await vscode.window.tabGroups.close(t); return !!t;`, P.title);
      } finally {
        await call('const st = globalThis.__ccpTestAgent; if (st && st.registration) st.registration.dispose(); delete globalThis.__ccpTestAgent; return true;').catch(() => {});
      }
    });

    await step('the steward panel with an OpenCode Agent Plus conversation', async () => {
      const front = threads[0], SID = 'ses_UiStep01AbCd', KEY = `opencode-plus:${SID}`;
      const plans = path.join(path.dirname(profile.folder), 'oc-plans'), planFile = path.join(plans, `${SID}.json`);
      fs.mkdirSync(plans, { recursive: true });
      fs.writeFileSync(planFile, JSON.stringify({ nodes: [{ title: 'Port the reader', state: 'doing' }] }));
      const reg = await call(`const ap = vscode.extensions.getExtension('xnervwang.agent-plus').exports.agentPlus;
        const r = ap.registerSource({ protocol: 1, id: 'opencode-plus', label: 'OpenCode Agent Plus', onDidChangeConversations: () => ({ dispose() {} }),
          listConversations: async () => [{ sessionId: arg.sid, title: 'Port the parser', cwd: arg.plans, state: 'working', activity: 'working', running: true, lastActiveAt: Date.now() }],
          planPath: (id) => arg.plans + arg.sep + id + '.json',
          features: ['sessions', 'shows'],
          listSessions: async () => ({ sessions: [], cursor: null }),
          sessionActions: { rename: true, close: true },
          shows: (id) => id === arg.sid,
          runSessionAction: async (action, ids, args) => {
            globalThis.__ccpTestOcCalls = (globalThis.__ccpTestOcCalls || []).concat([[action, ids, args]]);
            return { results: ids.map((sessionId) => ({ sessionId, outcome: 'done', reason: '' })) };
          } });
        globalThis.__ccpTestOpenCode = r.registration;
        return { accepted: r.accepted, code: r.code, features: ap.features };`, { sid: SID, plans, sep: path.sep });
      check(!!reg && reg.accepted && ['allConversations', 'deliver', 'planPathOf'].every((f) => (reg.features || []).includes(f)),
        'a stand-in source with OpenCode Agent Plus\'s id registers with an Agent Plus that offers allConversations, deliver and planPathOf', reg);
      const features = (reg && reg.features) || [];
      try {
        await exec('claude-vscode.editor.open', front.id);
        await sleep(1500);
        await exec('workbench.view.extension.claudeCodePlusSteward');
        const look = (k) => {
          const groups = [...document.querySelectorAll('.group')].map((g) => ({ name: (g.querySelector('.gname') || {}).textContent,
            ids: [...g.querySelectorAll('input[data-id]')].map((b) => b.dataset.id) }));
          const box = document.querySelector(`input[data-id="${k}"]`), row = box && box.closest('.row');
          return { groups, dot: row ? row.querySelector('.dot').className : '', name: row ? row.querySelector('.name').textContent : '',
            every: !!(document.querySelector('input[data-every]') || {}).checked };
        };
        const frame = await frameWhere((k) => !!document.querySelector(`input[data-id="${k}"]`), 45000, KEY);
        // What the conversation is doing comes from Agent Plus's attention files, which it writes on a pass of its own.
        const seen = frame ? await until(async () => { const x = await frame.evaluate(look, KEY); return /working/.test(x.dot) ? x : null; }, 30000, 500)
          || await frame.evaluate(look, KEY) : null;
        const oc = seen ? seen.groups.findIndex((g) => g.name === 'OpenCode Agent Plus') : -1;
        check(!!seen && oc >= 0 && oc === seen.groups.length - 1 && seen.groups[oc].ids.includes(KEY) && /working/.test(seen.dot) && seen.name === 'Port the parser',
          'the Supervisor panel lists the OpenCode Agent Plus conversation in a group of its own after the window groups, with its title and a working dot', seen);
        await shot('steward-opencode');
        if (frame && seen && !seen.every) {
          await frame.locator(`input[data-id="${KEY}"]`).first().click();
          const file = path.join(profile.home, '.claude', 'plugins', 'data', DATA_NAME, 'stewards.json');
          const t = await until(() => {
            try { const x = JSON.parse(fs.readFileSync(file, 'utf8')), e = x.stewards && x.stewards[front.id]; return e && e.manages.includes(KEY) ? x : null; } catch (_) { return null; }
          }, 10000, 300);
          check(!!t && t.version === 5 && t.stewards[front.id].paths && t.stewards[front.id].paths[KEY] === planFile && !!t.leads && !!t.leads[KEY] && t.leads[KEY].lead === front.id,
            'once ticked, it is managed and led by the conversation in front, and the version 5 table records the plan path Agent Plus gives', t);
          /* A rename of another agent's conversation goes through Agent Plus to that agent (src/steward-core.js renameIn). */
          if (t) {
            const ocRenamed = await sv.run({ id: front.id, folder: profile.folder }, ['--rename', KEY], 'Parser port');
            const ocCalls = await call('return globalThis.__ccpTestOcCalls || [];');
            /* A supervisor that renamed or suggested a title in the last 30 minutes is reminded first, on a line of its own. */
            check(/(^|\n)Renamed\.\s*$/.test(String(ocRenamed).replace(/\r/g, '')) && ocCalls.length === 1 && ocCalls[0][0] === 'rename' && ocCalls[0][1][0] === SID && ocCalls[0][2].title === 'Parser port'
              && ocCalls[0][2].by === 'supervisor' && ocCalls[0][2].steward === front.id,
            'the supervisor that leads it renames it, and Agent Plus hands the title to its agent, saying that a supervisor asks', { ocRenamed, ocCalls });
            /* It is working, so a close without --confirmed is refused as for a Claude Code conversation, and this window
               shows it, so it is not reopened. */
            if (features.includes('closeConversation')) {
              const busy = String(await sv.run({ id: front.id, folder: profile.folder }, ['--close', KEY]));
              const closed = String(await sv.run({ id: front.id, folder: profile.folder }, ['--close', '--confirmed', KEY]));
              const shut = (await call('return globalThis.__ccpTestOcCalls || [];')).filter((c) => c[0] === 'close');
              check(/busy: it is working; ask the user, and run --close --confirmed if they still want it closed/.test(busy) && /^Closed: /m.test(closed)
                && shut.length === 1 && shut[0][1][0] === SID,
              'a supervisor\'s --close of a working OpenCode conversation is refused until --confirmed, and then Agent Plus has its agent close the tab', { busy, closed, shut });
              const again = String(await sv.run({ id: front.id, folder: profile.folder }, ['--resume', KEY], 'Pick it up.'));
              check(/a VS Code window already shows it/.test(again), 'a supervisor\'s --resume of one a window shows is refused, as for a Claude Code conversation', { again });
            } else note('this Agent Plus has no closeConversation, so closing another agent\'s conversation was not tried');
          }
          await frame.locator(`input[data-id="${KEY}"]`).first().click();
        } else note('the conversation in front has All on, so the OpenCode Agent Plus conversation was not ticked by hand');
      } finally {
        await call('if (globalThis.__ccpTestOpenCode) globalThis.__ccpTestOpenCode.dispose(); delete globalThis.__ccpTestOpenCode; delete globalThis.__ccpTestOcCalls; return true;').catch(() => {});
      }
    });

    /*
     * Supervisors of any agent (Agent Plus's docs/protocol.md, "Supervisors in any agent"), with stand-in sources
     * registered as Codex and as OpenCode Agent Plus, each listing 'supervise'. A Codex or OpenCode supervisor's
     * requests come from Agent Plus's shared Python functions, as its tools would call them; the stand-ins'
     * madeRequest() confirms only the calls the step records for them, and deliverAnswer() records what reaches them.
     */
    await step('supervisors of other agents', async () => {
      /* A conversation with the folder it was started in, as lib/supervisors.js expects. */
      const at = (t) => ({ id: t.id, title: t.title, folder: profile.folder });
      const front = at(threads[0]), T1 = at(threads[1]), T2 = at(threads[2]);
      const CXS = '0199b001-0000-7000-8000-00000000c0de', CXM = '0199b001-0000-7000-8000-00000000c0df', CXR = '0199b001-0000-7000-8000-00000000c0e0';
      const OCS = 'ses_SupUiStep01';
      const K = { cxs: `codex:${CXS}`, cxm: `codex:${CXM}`, cxr: `codex:${CXR}`, ocs: `opencode-plus:${OCS}` };
      const base = path.join(path.dirname(profile.folder), 'sup-other'), cxDir = path.join(base, 'codex'), ocDir = path.join(base, 'opencode');
      for (const d of [cxDir, ocDir]) fs.mkdirSync(path.join(d, 'windows'), { recursive: true });
      const cxPlan = path.join(cxDir, `${CXM}.json`);
      fs.writeFileSync(cxPlan, JSON.stringify({ nodes: [{ title: 'Port the parser', state: 'doing' }] }));
      /* Each stand-in's window entry, named by this window's extension host process id and kept beside its plans, lists
         the conversations it shows here, as Codex Plus and OpenCode Agent Plus write theirs. Agent Plus reads these
         entries for the `open` of stewardsOf(), and this extension takes a supervisor's requests in the window whose
         entry lists it. */
      const hostPid = await call('return process.pid;');
      const showing = () => {
        for (const [d, ids] of [[cxDir, [CXS, CXM, CXR]], [ocDir, [OCS]]]) {
          fs.writeFileSync(path.join(d, 'windows', `${hostPid}.json`), JSON.stringify({ at: Date.now(), name: 'stand-in', sessions: ids }));
        }
      };
      showing();
      const saved = fs.existsSync(sv.file) ? fs.readFileSync(sv.file, 'utf8') : null;
      const reg = await call(`const ap = vscode.extensions.getExtension('xnervwang.agent-plus').exports.agentPlus;
        const g = globalThis.__ccpSup = { made: [], got: [], act: {}, unseen: {}, emitters: [], regs: [] };
        g.act[arg.CXS] = 'working'; g.act[arg.OCS] = 'working';
        const conv = (id, title, cwd) => () => ({ sessionId: id, title, cwd, activity: g.act[id] || 'stopped',
          state: g.act[id] === 'working' ? 'working' : g.unseen[id] ? 'unread' : 'idle', unseen: !!g.unseen[id], running: true,
          lastActiveAt: Date.now(), lastUserAt: Date.now() - 60000 });
        const add = (id, label, dir, list) => {
          const ch = new vscode.EventEmitter();
          g.emitters.push(ch);
          const r = ap.registerSource({ protocol: 1, id, label, features: ['supervise'], onDidChangeConversations: ch.event,
            listConversations: async () => list.map((f) => f()), planPath: (sid) => dir + arg.sep + sid + '.json', planDir: () => dir,
            canDeliver: () => true,
            deliverAnswer: async (sid, text) => { g.got.push({ sourceId: id, sessionId: sid, text, at: Date.now() }); return { outcome: 'submitted' }; },
            madeRequest: (sid, kind, text, details) => g.made.some((m) => m.sourceId === id && m.sessionId === sid && m.kind === kind && m.text === text
              && Object.keys(m.fields).every((k) => details[k] === m.fields[k])) });
          g.regs.push(r.registration);
          return r.accepted;
        };
        return { cx: add('codex', 'Codex', arg.cxDir, [conv(arg.CXS, 'Codex lead', arg.cxDir), conv(arg.CXM, 'Port the parser', arg.cxDir), conv(arg.CXR, 'Review the parser', arg.cxDir)]),
          oc: add('opencode-plus', 'OpenCode Agent Plus', arg.ocDir, [conv(arg.OCS, 'OpenCode lead', arg.ocDir)]), features: ap.features };`,
      { cxDir, ocDir, sep: path.sep, CXS, CXM, CXR, OCS });
      check(!!reg && reg.cx && reg.oc && ['supervise', 'confirmRequest', 'stewardList', 'deliver'].every((f) => (reg.features || []).includes(f)),
        'stand-in sources with Codex Plus\'s and OpenCode Agent Plus\'s ids, each listing supervise, register with an Agent Plus that offers supervise and confirmRequest', reg);
      const made = (sourceId, sessionId, kind, text, fields) => call('globalThis.__ccpSup.made.push(arg); return true;', { sourceId, sessionId, kind, text, fields });
      const got = () => call('return globalThis.__ccpSup ? globalThis.__ccpSup.got : [];');
      const setAct = (id, a, unseen) => call('const g = globalThis.__ccpSup; g.act[arg.id] = arg.a; g.unseen[arg.id] = !!arg.unseen; for (const e of g.emitters) e.fire(); return true;', { id, a, unseen });
      try {
        if (!reg || !reg.cx || !reg.oc) return;
        for (const t of [T1, T2, front]) { await exec('claude-vscode.editor.open', t.id); await sleep(800); }
        const now = Date.now();
        const table = { version: 5, stewards: {
          [K.cxs]: { manages: [T1.id], names: {}, at: now - 3000, title: 'Codex lead' },
          [K.ocs]: { manages: [T2.id], names: {}, at: now - 2000, title: 'OpenCode lead' },
          [front.id]: { manages: [K.cxm], names: { [K.cxm]: 'Port the parser' }, paths: { [K.cxm]: cxPlan }, at: now - 1000 } }, leads: {}, tickets: {} };
        if (saved) sv.edit((d) => { for (const k of Object.keys(d)) if (k !== 'rev') delete d[k]; Object.assign(d, table); });
        else { fs.mkdirSync(path.dirname(sv.file), { recursive: true }); fs.writeFileSync(sv.file, JSON.stringify(table)); }
        const led = await until(() => {
          const d = sv.table(), l = (d && d.leads) || {};
          return l[T1.id] && l[T1.id].lead === K.cxs && l[T2.id] && l[T2.id].lead === K.ocs && l[K.cxm] && l[K.cxm].lead === front.id ? d : null;
        }, 30000, 500);
        check(!!led, 'the window gives each managed conversation its lead: the Codex supervisor, the OpenCode one and the Claude Code one', sv.table());
        if (!led) return;
        /* Of the windows that write the table, the one with the lowest process id sends to other agents' supervisors
           (src/steward-view.js), and only this window has the stand-ins; a window an earlier step closed can take a
           while to go, and process ids do not rise in order on Windows. */
        const rivals = () => require('../../src/window-entries').others(sv.dataDir, { self: hostPid }).filter((w) => w.installed === true && w.pid < hostPid).map((w) => w.pid);
        const hosts = await until(() => !rivals().length, 150000, 1000);
        if (!hosts) note(`windows ${rivals().join(', ')} still write the table with a lower process id than this one (${hostPid}), so they send to other agents' supervisors`);

        /* A Codex or an OpenCode supervisor and a Claude Code conversation. Each then also ticks the other's conversation,
           so that each conversation has two supervisors. */
        for (const [sup, sourceId, sid, title, t, X] of [[K.cxs, 'codex', CXS, 'Codex lead', T1, T2], [K.ocs, 'opencode-plus', OCS, 'OpenCode lead', T2, T1]]) {
          const agent = sourceId === 'codex' ? 'Codex' : 'OpenCode';
          showing();
          const text = `From the ${agent} supervisor: run the tests once more.`;
          await made(sourceId, sid, 'relay', text, { to: t.id, action: 'send', asked: false });
          const sent = await sv.shared('request_relay', { caller: sup, to: t.id, text });
          const line = `Sent by the supervisor "${title}" (${sup}) for the user:\n${text}`;
          const arrived = await until(() => sv.messages(t, text).some((m) => m.replace(/\r/g, '') === line), 30000, 500);
          check(!!sent && sent.outcome === 'submitted' && !!arrived,
            `a message from the ${agent} supervisor, confirmed by its agent through Agent Plus, reaches the Claude Code `
            + `conversation as the user's, with the supervisor's key in its first line`,
            { sent, messages: sv.messages(t, text) });
          const forged = await sv.shared('request_relay', { caller: sup, to: t.id, text: `${text} And delete the branch.` });
          check(!!forged && forged.outcome === 'refused' && /does not confirm that this supervisor conversation itself called supervise_relay/.test(forged.reason || '')
            && !sv.holds(t, 'And delete the branch.'), `one its agent did not record is refused, and nothing reaches the conversation`, forged);
          const notice = await until(async () => (await got()).find((x) => x.sourceId === sourceId && x.sessionId === sid
            && x.text.startsWith('Supervisor notice from Claude Code Plus, not a message from the user.') && x.text.includes(`(${t.id}) finished its turn.`)), 120000, 1000);
          check(!!notice && notice.text.includes('supervise_peek') && !notice.text.includes('[[quiet]]'),
            `when the turn that message started ends, the ${agent} supervisor is told through Agent Plus's deliver(), in the words of its tools`,
            notice || { got: await got(), lowerWindows: rivals(), hostPid, lead: sv.leadOf(t.id),
              startedBy: require('../../src/relay').turnStarter(sv.transcript(t)),
              agentPlus: await call('const ap = vscode.extensions.getExtension("xnervwang.agent-plus").exports.agentPlus; return ap.stewardsOf("claude-code", arg);', t.id).catch((e) => String(e)) });
          const peek = await sv.shared('peek', { caller: sup, key: t.id });
          check(!!peek && typeof peek.text === 'string' && /latest reply:\n(?!\(none found\))/.test(peek.text), `the ${agent} supervisor's peek reads the conversation's latest reply`, peek);
          showing();
          await made(sourceId, sid, 'manage', '', { op: 'take', key: X.id, value: '' });
          const take = await sv.shared('request_manage', { caller: sup, op: 'take', key: X.id });
          const ticked = await until(() => { const d = sv.table(); return d && d.stewards[sup] && d.stewards[sup].manages.includes(X.id); }, 10000, 300);
          check(!!take && take.outcome === 'submitted' && !!ticked,
            `the ${agent} supervisor's own list takes a conversation it asks for, since its agent reports that the user `
            + `typed there in the last 30 minutes`, { take, table: sv.table() });
          const open = await sv.shared('request_relay', { caller: sup, to: t.id, text: 'x', action: 'rename' });
          check(!!open && open.outcome === 'refused', `a rename it did not record is refused too`, open);
        }

        /* A Claude Code supervisor and a Codex conversation. */
        showing();
        const text = 'Add tests for the parser before you merge.';
        const ran = await sv.run(front, [K.cxm], text);
        const toCx = await until(async () => (await got()).find((x) => x.sourceId === 'codex' && x.sessionId === CXM && x.text.endsWith(`(${front.id}) for the user:\n${text}`)), 30000, 500);
        check(!!toCx && toCx.text.startsWith('Sent by the supervisor '),
          'a message from the Claude Code supervisor reaches the Codex conversation through Agent Plus, with the '
          + 'supervisor\'s bare session id in its first line', { ran, toCx });
        /* Codex Plus writes the conversation's latest reply beside its plan, with the messages it got, at the end of a turn. */
        fs.writeFileSync(path.join(cxDir, `${CXM}.reply.json`), JSON.stringify({ format: 1, at: Date.now(), lastUserAt: Date.now(),
          said: [{ text: toCx ? toCx.text : text, at: Date.now() }], reply: 'Added tests for the parser in test/parser.test.js.' }));
        await setAct(CXM, 'working');
        await sleep(8000);
        await setAct(CXM, 'stopped', true);
        /* A Claude Code supervisor gets its notices through its session's inbox socket, which native Windows does not have. */
        if (process.platform === 'win32') note('on native Windows no Claude Code supervisor is sent a notice, so the one about the Codex conversation is not looked for');
        else {
          const told = await until(() => sv.holds(front, 'Supervisor notice from Claude Code Plus') && sv.holds(front, `(${K.cxm}) finished its turn.`), 120000, 1000);
          check(!!told, 'when the turn that message started in the Codex conversation ends, the Claude Code supervisor '
            + 'is told in its own conversation', null);
        }
        const peekCx = await sv.shared('peek', { caller: front.id, key: K.cxm });
        check(!!peekCx && /source: Codex/.test(peekCx.text) && peekCx.text.includes('Added tests for the parser in test/parser.test.js.'),
          'the Claude Code supervisor\'s peek reads the Codex conversation\'s latest reply from the file beside its plan', peekCx);
        sv.says(front, 'Have the parser review in your list as well.');
        const took = await sv.run(front, ['--take', K.cxr]);
        const listed = await until(() => { const d = sv.table(); return d && d.stewards[front.id] && d.stewards[front.id].manages.includes(K.cxr) ? d : null; }, 10000, 300);
        check(!!listed && listed.stewards[front.id].paths && listed.stewards[front.id].paths[K.cxr] === path.join(cxDir, `${CXR}.json`),
          'the Claude Code supervisor\'s list takes the Codex conversation the user asked for, with the plan path Codex gives', { took, table: sv.table() });
      } finally {
        await call('const g = globalThis.__ccpSup; if (g) { for (const r of g.regs) { try { r.dispose(); } catch (_) {} } for (const e of g.emitters) e.dispose(); } delete globalThis.__ccpSup; return true;').catch(() => {});
        if (saved !== null) { try { sv.edit((d) => { for (const k of Object.keys(d)) if (k !== 'rev') delete d[k]; Object.assign(d, JSON.parse(saved)); }); } catch (_) { /* left as the step made it */ } }
        for (const d of [cxDir, ocDir]) { try { fs.unlinkSync(path.join(d, 'windows', `${hostPid}.json`)); } catch (_) { /* gone */ } }
      }
    });

    /*
     * test/vscode/peer-harness.js for another agent's supervisor. supervise() makes a stand-in registered as Codex,
     * listing 'supervise', the lead of a Claude Code conversation, and a Claude Code conversation the lead of a Codex
     * one, as ticking them in the Supervisor panel would. say() then types into the Claude Code conversation as the
     * user. Once that turn has ended, the Codex supervisor, whose own plan has a row waiting on that conversation, is
     * told through Agent Plus's deliver() what the user typed there. Without such a row, or a
     * question the conversation put to the user, the lead hears nothing of a turn the user typed (src/steward-view.js).
     */
    await step('a supervisor of another agent and the user\'s typing in the peer harness', async () => {
      const H = require('./peer-harness');
      const h = H.attach(model, { home: profile.home, folder: profile.folder }, call);
      const front = threads[0], T = threads[1];
      const CXS = '0199b002-0000-7000-8000-00000000c1de', CXM = '0199b002-0000-7000-8000-00000000c1df';
      const sup = `codex:${CXS}`, cxm = `codex:${CXM}`;
      const cxDir = path.join(path.dirname(profile.folder), 'harness-codex');
      fs.mkdirSync(path.join(cxDir, 'windows'), { recursive: true });
      /* The stand-in's window entry, named by the extension host process id, lists the conversations it shows here;
         Agent Plus reads it for the `open` of stewardsOf(). */
      const hostPid = await call('return process.pid;');
      const showing = () => fs.writeFileSync(path.join(cxDir, 'windows', `${hostPid}.json`), JSON.stringify({ at: Date.now(), name: 'stand-in', sessions: [CXS, CXM] }));
      showing();
      fs.writeFileSync(path.join(cxDir, `${CXS}.json`), JSON.stringify({ nodes: [{ title: `Merge the parser once ${T.id} has run the linter`, state: 'waiting', waitingOn: 'session' }] }));
      const saved = fs.existsSync(sv.file) ? fs.readFileSync(sv.file, 'utf8') : null;
      const reg = await call(`const ap = vscode.extensions.getExtension('xnervwang.agent-plus').exports.agentPlus;
        const g = globalThis.__ccpHarnessSup = { got: [], regs: [], emitters: [] };
        const ch = new vscode.EventEmitter();
        g.emitters.push(ch);
        const conv = (id, title) => ({ sessionId: id, title, cwd: arg.dir, activity: 'stopped', state: 'idle', running: true, lastActiveAt: Date.now() });
        const r = ap.registerSource({ protocol: 1, id: 'codex', label: 'Codex', features: ['supervise'], onDidChangeConversations: ch.event,
          listConversations: async () => [conv(arg.CXS, 'Codex lead'), conv(arg.CXM, 'Port the parser')],
          planPath: (sid) => arg.dir + arg.sep + sid + '.json', planDir: () => arg.dir, canDeliver: () => true,
          deliverAnswer: async (sid, text) => { g.got.push({ sessionId: sid, text, at: Date.now() }); return { outcome: 'submitted' }; },
          madeRequest: (sid, kind, text, details) => (g.made || []).some((m) => m.sessionId === sid && m.kind === kind && m.text === text
            && Object.keys(m.fields).every((k) => details[k] === m.fields[k])) });
        g.made = [];
        g.regs.push(r.registration);
        ch.fire();
        return { accepted: r.accepted };`, { dir: cxDir, sep: path.sep, CXS, CXM });
      const got = () => call('return globalThis.__ccpHarnessSup ? globalThis.__ccpHarnessSup.got : [];');
      try {
        check(!!reg && reg.accepted, 'a stand-in with Codex Plus\'s id, listing supervise, registers with Agent Plus', reg);
        if (!reg || !reg.accepted) return;
        /* A table with no supervisor, so that each lead comes from the harness alone. */
        const empty = { version: 5, stewards: {}, leads: {}, tickets: {} };
        if (saved) sv.edit((d) => { for (const k of Object.keys(d)) if (k !== 'rev') delete d[k]; Object.assign(d, empty); });
        else { fs.mkdirSync(path.dirname(sv.file), { recursive: true }); fs.writeFileSync(sv.file, JSON.stringify(empty)); }
        let err = '';
        await H.supervise(page, h, sup, `${H.SOURCE}:${T.id}`).catch((e) => { err += String(e && e.message || e); });
        await H.supervise(page, h, `${H.SOURCE}:${front.id}`, cxm).catch((e) => { err += String(e && e.message || e); });
        const t = sv.table() || {}, s = t.stewards || {}, l = t.leads || {};
        check(!err && t.version === 5 && s[sup] && s[sup].manages.includes(T.id) && s[sup].title === 'Codex lead' && l[T.id] && l[T.id].lead === sup
          && s[front.id] && s[front.id].manages.includes(cxm) && s[front.id].names[cxm] === 'Port the parser' && s[front.id].paths[cxm] === path.join(cxDir, `${CXM}.json`)
          && l[cxm] && l[cxm].lead === front.id,
        'supervise() makes a Codex conversation the lead of a Claude Code one and a Claude Code conversation the lead '
          + 'of a Codex one, writing the version 5 table as a tick in the Supervisor panel would, with the titles and '
          + 'plan file Agent Plus lists', { err, table: t });
        showing();
        const words = 'Please run the linter on the parser as well.';
        const said = await H.say(page, h, `${H.SOURCE}:${T.id}`, words).catch((e) => ({ error: String(e && e.message || e) }));
        const typed = sv.messages({ id: T.id, folder: profile.folder }, words);
        check(!!said && typeof said.reply === 'string' && said.reply.length > 0 && typed.some((m) => m.split(/\r?\n/).some((x) => x.trim() === words)),
          'say() types into the Claude Code conversation as the user and returns the reply once that turn has ended', { said, typed });
        const told = await until(async () => { showing(); return (await got()).find((x) => x.sessionId === CXS && x.text.startsWith('Supervisor notice from Claude Code Plus')
          && x.text.includes(`(${T.id}) finished a turn the user started by typing in it directly, not through you: "${words}"`)); }, 120000, 1000);
        check(!!told && told.text.includes('supervise_peek'),
          'then the Codex supervisor, its plan waiting on that conversation, is told through Agent Plus\'s deliver() that the user typed in it, with the user\'s words',
          told || await got());
        /* lastReceived() reads a message the supervisor passed on for the user as the page draws it. */
        const passed = 'From the Codex lead: keep the linter warnings as they are.';
        showing();
        await call('globalThis.__ccpHarnessSup.made.push(arg); return true;', { sessionId: CXS, kind: 'relay', text: passed, fields: { to: T.id, action: 'send', asked: false } });
        const relayed = await sv.shared('request_relay', { caller: sup, to: T.id, text: passed });
        const seen = await until(async () => { const r = await H.lastReceived(page, h, `${H.SOURCE}:${T.id}`).catch(() => null); return r && r.kind === 'supervisor' && r.text.includes(passed) ? r : null; }, 60000, 1000);
        check(!!relayed && relayed.outcome === 'submitted' && !!seen && !seen.text.includes('Sent by the supervisor') && /Codex lead/.test(seen.label)
          && seen.barColor === 'rgb(192, 132, 252)',
        'lastReceived() reads a message the Codex supervisor passed on as a supervisor\'s message: its text without the '
          + 'first line, the badge with the supervisor\'s title, and the purple bar', { relayed, seen });
      } finally {
        await call('const g = globalThis.__ccpHarnessSup; if (g) { for (const r of g.regs) { try { r.dispose(); } catch (_) {} } for (const e of g.emitters) e.dispose(); } delete globalThis.__ccpHarnessSup; return true;').catch(() => {});
        if (saved !== null) { try { sv.edit((d) => { for (const k of Object.keys(d)) if (k !== 'rev') delete d[k]; Object.assign(d, JSON.parse(saved)); }); } catch (_) { /* left as the step made it */ } }
        try { fs.unlinkSync(path.join(cxDir, 'windows', `${hostPid}.json`)); } catch (_) { /* gone */ }
      }
    });

    /*
     * The members of test/vscode/peer-harness.js that Agent Plus's runner calls when the supervisor is a Claude Code
     * conversation. The Supervisor panel stays closed, and the conversation the harness opens is new enough that
     * `claude agents --json` may not list it until it is already waiting on its permission prompt.
     */
    await step('a Claude Code supervisor in the peer harness', async () => {
      const H = require('./peer-harness');
      const h = H.attach(model, { home: profile.home, folder: profile.folder }, call);
      const front = threads[0];
      const supKey = `${H.SOURCE}:${front.id}`;
      let lKey = '';
      const CXM = '0199b003-0000-7000-8000-00000000c2a1', cxm = `codex:${CXM}`;
      const cxDir = path.join(path.dirname(profile.folder), 'harness-codex-lead');
      fs.mkdirSync(path.join(cxDir, 'windows'), { recursive: true });
      const hostPid = await call('return process.pid;');
      const showing = () => fs.writeFileSync(path.join(cxDir, 'windows', `${hostPid}.json`), JSON.stringify({ at: Date.now(), name: 'stand-in', sessions: [CXM] }));
      showing();
      const saved = fs.existsSync(sv.file) ? fs.readFileSync(sv.file, 'utf8') : null;
      const reg = await call(`const ap = vscode.extensions.getExtension('xnervwang.agent-plus').exports.agentPlus;
        const g = globalThis.__ccpHarnessLead = { got: [], regs: [], emitters: [] };
        const ch = new vscode.EventEmitter();
        g.emitters.push(ch);
        const r = ap.registerSource({ protocol: 1, id: 'codex', label: 'Codex', features: ['supervise'], onDidChangeConversations: ch.event,
          listConversations: async () => [{ sessionId: arg.CXM, title: 'Port the lexer', cwd: arg.dir, activity: 'stopped', state: 'idle', running: true, lastActiveAt: Date.now() }],
          planPath: (sid) => arg.dir + arg.sep + sid + '.json', planDir: () => arg.dir, canDeliver: () => true,
          deliverAnswer: async (sid, text) => { g.got.push({ sessionId: sid, text, at: Date.now() }); return { outcome: 'submitted' }; },
          madeRequest: () => false });
        g.regs.push(r.registration);
        ch.fire();
        return { accepted: r.accepted };`, { dir: cxDir, sep: path.sep, CXM });
      const got = () => call('return globalThis.__ccpHarnessLead ? globalThis.__ccpHarnessLead.got : [];');
      const said = (p) => p.catch((e) => `threw: ${(e && e.message) || e}`);
      let held = false;
      try {
        check(!!reg && reg.accepted, 'a stand-in with Codex Plus\'s id registers with Agent Plus', reg);
        if (!reg || !reg.accepted) return;
        const empty = { version: 5, stewards: {}, leads: {}, tickets: {} };
        if (saved) sv.edit((d) => { for (const k of Object.keys(d)) if (k !== 'rev') delete d[k]; Object.assign(d, empty); });
        else { fs.mkdirSync(path.dirname(sv.file), { recursive: true }); fs.writeFileSync(sv.file, JSON.stringify(empty)); }
        let err = '';
        await H.supervise(page, h, supKey, cxm).catch((e) => { err += String((e && e.message) || e); });
        const t0 = sv.table() || {}, mine = (t0.stewards || {})[front.id];
        check(!err && !!mine && mine.manages.includes(cxm), 'supervise() makes the first conversation lead the Codex conversation', { err, table: t0 });

        const bare = await said(H.manage(page, h, supKey, CXM, 'take'));
        const list = (((sv.table() || {}).stewards || {})[front.id] || {}).manages || [];
        const byKey = await said(H.manage(page, h, supKey, cxm, 'take'));
        check(typeof bare === 'string' && !/^Done: /.test(bare) && bare.includes(cxm) && !list.includes(CXM) && /^Done: /.test(byKey),
          'manage() with the Codex conversation\'s thread id alone gets a refusal that names its key and ticks nothing; with the key it answers Done',
          { bare, byKey, list });

        const text = 'From the Claude Code lead: run the lexer tests again.';
        showing();
        const sent = await said(H.relay(page, h, supKey, cxm, text));
        const there = await until(async () => (await got()).find((x) => x.sessionId === CXM && x.text.includes(text)), 30000, 500);
        check(/^Sent: /.test(sent) && !!there, 'relay() returns the script\'s answer, and the Codex conversation gets the message the supervisor passed on',
          { sent, there: there || await got() });
        const seen = await said(H.peek(page, h, supKey, cxm));
        check(typeof seen === 'string' && !/^Not done/.test(seen) && seen.includes('"Port the lexer"'),
          'peek() returns steward-peek.py\'s report on the Codex conversation', seen);

        lKey = await H.open(page, h, 'Harness looked after: wait for the supervisor.');
        const lid = lKey.slice(H.SOURCE.length + 1);
        await H.supervise(page, h, supKey, lKey).catch((e) => { err += String((e && e.message) || e); });
        const t1 = sv.table() || {}, lead = ((t1.leads || {})[lid] || {}).lead;
        check(!err && lead === front.id, 'supervise() makes the first conversation lead a Claude Code conversation the harness opened', { err, lead });
        const prior = await H.lastNotice(page, h, supKey);
        const waited = await said(H.waitOnPermission(page, h, lKey).then(() => ''));
        held = !waited;
        /* A supervisor gets at most one notice per NOTICE_GAP_MS, so the wait covers a whole gap. Native Windows has no
           inbox to post a notice to. */
        let notice = null;
        const told = process.platform === 'win32' ? 'none on native Windows' : await until(async () => {
          notice = await H.lastNotice(page, h, supKey);
          return notice && notice !== prior && notice.startsWith('Supervisor notice from Claude Code Plus') && notice.includes(lid) && notice.includes('permission prompt') ? notice : null;
        }, require('../../src/steward-view').NOTICE_GAP_MS + 30000, 1500);
        const why = told ? null : await call(`const f = (n) => (typeof globalThis[n] === 'function' ? globalThis[n]() : null);
          return { shown: f('__ccpSessionsShown'), elsewhere: f('__ccpSessionsElsewhere'),
            parts: typeof globalThis.__ccpActivityParts === 'function' ? globalThis.__ccpActivityParts(arg) : null };`, lid).catch((e) => String(e));
        const heldBack = waited ? null : await said(H.relay(page, h, supKey, lKey, 'From the Claude Code lead: carry on with the next file.'));
        if (!waited) {
          check(typeof heldBack === 'string' && /^Not sent\b/.test(heldBack) && /waiting in its window for the user to approve/.test(heldBack),
            'relay() to that conversation during the permission prompt is not sent, and the answer says it waits for the user to approve a tool', heldBack);
        }
        const ended = await said(H.endPermission(page, h, lKey).then(() => ''));
        held = held && !!ended;
        check(!waited && !!told && !ended,
          'waitOnPermission() leaves that conversation waiting on a permission prompt, lastNotice() reads the supervisor\'s notice of it, '
            + 'and endPermission() denies the prompt and returns once the turn is over', { waited, prior, notice, ended, why, front: front.id, leads: (sv.table() || {}).leads });
      } finally {
        if (held) await H.endPermission(page, h, lKey).catch(() => {});
        await call('const g = globalThis.__ccpHarnessLead; if (g) { for (const r of g.regs) { try { r.dispose(); } catch (_) {} } for (const e of g.emitters) e.dispose(); } delete globalThis.__ccpHarnessLead; return true;').catch(() => {});
        /* With no table before the step, the one it made is emptied again, so that no conversation stays a supervisor for
           the steps after it. */
        try {
          const before = saved !== null ? JSON.parse(saved) : { version: 5, stewards: {}, leads: {}, tickets: {} };
          sv.edit((d) => { for (const k of Object.keys(d)) if (k !== 'rev') delete d[k]; Object.assign(d, before); });
        } catch (_) { /* left as the step made it */ }
        try { fs.unlinkSync(path.join(cxDir, 'windows', `${hostPid}.json`)); } catch (_) { /* gone */ }
        if (lKey) {
          await call(`const t = vscode.window.tabGroups.all.flatMap((g) => g.tabs).find((x) => x.input && x.input.viewType === ${JSON.stringify(PANEL_VIEW)} && x.label.startsWith(arg));
            if (t) await vscode.window.tabGroups.close(t); return true;`, h.titles.get(lKey.slice(H.SOURCE.length + 1)).slice(0, 12)).catch(() => {});
        }
      }
    });
    /*
     * A supervisor of another agent shown in a second window (src/relay.js): its requests are taken in the window where
     * its agent's extension shows it, since only Agent Plus there can confirm them, though this window writes the table
     * and shows the conversation it manages. A stand-in registered as OpenCode Agent Plus in both windows, as that
     * extension is in every window, shows the supervisor and confirms its calls in window B only. The step checks that
     * a message it passes on reaches this window's conversation through Agent Plus and that a change it asks for is
     * made to its list.
     */
    await step('a supervisor of another agent in a second window', async () => {
      const T = threads[1], X = threads[2];
      const OCB = 'ses_SupWindowB01', sup = `opencode-plus:${OCB}`;
      const ocDir = path.join(path.dirname(profile.folder), 'sup-window-b');
      fs.mkdirSync(path.join(ocDir, 'windows'), { recursive: true });
      const folderU = fs.realpathSync.native((() => { const d = path.join(path.dirname(profile.folder), 'ws-u'); fs.mkdirSync(d, { recursive: true }); return d; })());
      const saved = fs.existsSync(sv.file) ? fs.readFileSync(sv.file, 'utf8') : null;
      /* Registers the stand-in in the window that runs this code. In window B it lists the supervisor and records its
         calls. */
      const STAND_IN = `const ap = vscode.extensions.getExtension('xnervwang.agent-plus').exports.agentPlus;
        const g = globalThis.__ccpSupB = { made: [], regs: [], emitters: [] };
        const ch = new vscode.EventEmitter();
        g.emitters.push(ch);
        const r = ap.registerSource({ protocol: 1, id: 'opencode-plus', label: 'OpenCode Agent Plus', features: ['supervise', 'shows'], onDidChangeConversations: ch.event,
          listConversations: async () => (arg.here ? [{ sessionId: arg.OCB, title: 'Window B lead', cwd: arg.dir, activity: 'stopped', state: 'idle', running: true,
            lastActiveAt: Date.now(), lastUserAt: Date.now() - 60000 }] : []),
          planPath: (sid) => arg.dir + arg.sep + sid + '.json', planDir: () => arg.dir, canDeliver: () => arg.here, shows: (sid) => arg.here && sid === arg.OCB,
          deliverAnswer: async () => ({ outcome: 'submitted' }),
          madeRequest: (sid, kind, text, details) => arg.here && g.made.some((m) => m.sessionId === sid && m.kind === kind && m.text === text
            && Object.keys(m.fields).every((k) => details[k] === m.fields[k])) });
        g.regs.push(r.registration);
        ch.fire();
        return { accepted: r.accepted, pid: process.pid };`;
      const DISPOSE = 'const g = globalThis.__ccpSupB; if (g) { for (const r of g.regs) { try { r.dispose(); } catch (_) {} } for (const e of g.emitters) e.dispose(); } delete globalThis.__ccpSupB; return true;';
      const before = Date.now();
      await call('await vscode.commands.executeCommand("vscode.openFolder", vscode.Uri.file(arg), { forceNewWindow: true }); return true;', folderU);
      const pageB = await w.pageOf(path.basename(folderU), 90000);
      const hostB = pageB ? await w.hostUp(before, folderU).catch(() => null) : null;
      check(!!pageB && !!hostB, 'a second window, B, opens on a folder of its own', { pageB: !!pageB });
      if (!pageB || !hostB) {
        if (pageB) await pageB.keyboard.press(process.platform === 'darwin' ? 'Meta+Shift+W' : 'Control+Shift+W').catch(() => {});
        return;
      }
      w.pin(profile.folder);
      const inB = (body, arg) => call(body, arg, 60000, folderU);
      let pidB = 0;
      try {
        for (const t of [T, X]) { await exec('claude-vscode.editor.open', t.id); await sleep(800); }
        await until(() => inB(`const mine = vscode.extensions.getExtension('xnervwang.claude-code-plus'); return !!(mine && mine.isActive);`), 60000, 1000);
        const arg = { OCB, dir: ocDir, sep: path.sep };
        const inA = await call(STAND_IN, Object.assign({ here: false }, arg));
        const atB = await inB(STAND_IN, Object.assign({ here: true }, arg));
        pidB = atB && atB.pid;
        /* The stand-in's window entries beside its plans. */
        const showing = () => {
          fs.writeFileSync(path.join(ocDir, 'windows', `${pidB}.json`), JSON.stringify({ at: Date.now(), name: 'stand-in B', sessions: [OCB] }));
          if (inA) fs.writeFileSync(path.join(ocDir, 'windows', `${inA.pid}.json`), JSON.stringify({ at: Date.now(), name: 'stand-in A', sessions: [] }));
        };
        showing();
        check(!!inA && inA.accepted && !!atB && atB.accepted && pidB > 0 && pidB !== inA.pid,
          'a stand-in with OpenCode Agent Plus\'s id registers in this window and in window B, and shows the supervisor in window B only', { inA, atB });
        const table = { version: 5, stewards: { [sup]: { manages: [T.id], names: {}, at: Date.now() - 1000, title: 'Window B lead' } }, leads: {}, tickets: {} };
        if (saved) sv.edit((d) => { for (const k of Object.keys(d)) if (k !== 'rev') delete d[k]; Object.assign(d, table); });
        else { fs.mkdirSync(path.dirname(sv.file), { recursive: true }); fs.writeFileSync(sv.file, JSON.stringify(table)); }
        const led = await until(() => { const l = sv.leadOf(T.id); return l && l.lead === sup ? l : null; }, 30000, 500);
        check(!!led, 'this window gives the conversation its lead, the OpenCode supervisor shown in window B', sv.table());
        if (!led) return;
        const made = (kind, text, fields) => inB('globalThis.__ccpSupB.made.push(arg); return true;', { sessionId: OCB, kind, text, fields });
        const text = 'From window B: run the migration tests once more.';
        showing();
        await made('relay', text, { to: T.id, action: 'send', asked: false });
        const sent = await sv.shared('request_relay', { caller: sup, to: T.id, text });
        const first = `Sent by the supervisor "Window B lead" (${sup}) for the user:\n`;
        const arrived = await until(() => sv.messages({ id: T.id, folder: profile.folder }, text).some((m) => { const c = m.replace(/\r/g, ''); return c.startsWith(first) && c.endsWith(text); }), 60000, 500);
        check(!!sent && sent.outcome === 'submitted' && !!arrived,
          'a message from the supervisor shown in window B is taken and confirmed there, and reaches the conversation '
          + 'shown in this window through Agent Plus, under the supervisor\'s first line', { sent, messages: sv.messages({ id: T.id, folder: profile.folder }, text) });
        /* A list change needs a recent lastUserAt for the supervisor, which window B's Agent Plus writes to its attention
           file once it lists the conversation. */
        const attention = path.join(profile.home, '.agent-work-plan', 'attention');
        const listedB = () => { const out = []; let names = []; try { names = fs.readdirSync(attention); } catch (_) { return out; }
          for (const n of names) { try { for (const it of JSON.parse(fs.readFileSync(path.join(attention, n), 'utf8')).items || []) if (it.sessionId === OCB) out.push(Object.assign({ file: n }, it)); } catch (_) { /* being replaced */ } }
          return out; };
        const seen = await until(() => listedB().some((it) => Number(it.lastUserAt) > 0), 30000, 500);
        showing();
        await made('manage', '', { op: 'take', key: X.id, value: '' });
        const take = await sv.shared('request_manage', { caller: sup, op: 'take', key: X.id });
        const ticked = await until(() => { const d = sv.table(); return d && d.stewards[sup] && d.stewards[sup].manages.includes(X.id); }, 10000, 300);
        check(!!take && take.outcome === 'submitted' && !!ticked, 'window B takes and confirms a change of the '
          + 'supervisor\'s list, and the change is made',
          { take, table: sv.table(), attention: { seen: !!seen, items: listedB() } });
      } finally {
        await call(DISPOSE).catch(() => {});
        await inB(DISPOSE).catch(() => {});
        if (saved !== null) { try { sv.edit((d) => { for (const k of Object.keys(d)) if (k !== 'rev') delete d[k]; Object.assign(d, JSON.parse(saved)); }); } catch (_) { /* left as the step made it */ } }
        for (const n of fs.readdirSync(path.join(ocDir, 'windows'))) { try { fs.unlinkSync(path.join(ocDir, 'windows', n)); } catch (_) { /* gone */ } }
        await call('setTimeout(() => vscode.commands.executeCommand("workbench.action.closeWindow"), 200); return true;', undefined, 60000, folderU).catch(() => {});
        await until(async () => !(await w.pageOf(path.basename(folderU), 1000)), 20000, 500);
        w.pin(undefined);
      }
    });

    /*
     * The plan bar above the input box (src/page/04-plan-bar.js, src/plan-bar.js). It is drawn from the plan of the
     * conversation the panel shows, in each state a plan can be in: a bubble with the count of each of doing, waiting,
     * discussing and todo, and the rows waiting for the user's answer counted only in a filled "N to decide". It is compact
     * in a narrow panel, and gone without a plan or with claudeCodePlus.show.planBar off; it is redrawn when the plan
     * changes; and it stays as wide as the input box, with the same height, however many rows the plan has. A click on it
     * opens Agent Plus's Work plan view at this conversation, and a click on "to decide" opens the Answer view at this
     * conversation's question.
     */
    await step('the plan bar', async () => {
      if (!conv) throw new Error('the conversation did not open');
      const plan = path.join(profile.home, '.claude', 'plugins', 'data', DATA_NAME, `${tab0.id}.json`);
      const had = fs.existsSync(plan) ? fs.readFileSync(plan, 'utf8') : null;
      const row = (title, state, more) => Object.assign({ title, state }, more || {});
      const write = (nodes) => { fs.mkdirSync(path.dirname(plan), { recursive: true }); fs.writeFileSync(plan, JSON.stringify({ nodes }, null, 2)); };
      const setBar = (v) => call(`await vscode.workspace.getConfiguration('claudeCodePlus').update('show.planBar', arg, vscode.ConfigurationTarget.Global); return true;`, v);
      /* The group holding the Claude Code tab as `share` of the editor area, an empty group beside it. A layout of two groups
         keeps its sizes when it is set again, so it goes back to one group first; the tabs then all sit in the first one. */
      const layout = async (share) => {
        const at = await call(`await vscode.commands.executeCommand('workbench.action.editorLayoutSingle');
          await vscode.commands.executeCommand('vscode.setEditorLayout', { orientation: 0, groups: [{ size: arg[0] }, { size: 1 - arg[0] }] });
          await vscode.commands.executeCommand('workbench.action.focusFirstEditorGroup');
          return vscode.window.tabGroups.all.findIndex((g) => g.tabs.some((t) => t.input && t.input.viewType === arg[1]));`, [share, PANEL_VIEW]);
        await exec('claude-vscode.editor.open', tab0.id);
        await sleep(1200);
        return at;
      };
      const editorWidth = () => page.evaluate(() => { const e = document.getElementById('workbench.parts.editor'); return e ? e.getBoundingClientRect().width : 0; });
      try {
        /* Both side bars closed, so that on a 1024 px screen the panel is wide enough for the bar's full form, and for two
           widths apart below. */
        await exec('workbench.action.closeSidebar');
        await exec('workbench.action.closeAuxiliaryBar');
        await exec('claude-vscode.editor.open', tab0.id);
        await until(async () => (await claudeTabs()).find((x) => x.active && titled(x.label, tab0.title)), 15000, 300);
        const panel = await conversation(tab0).catch(() => null) || conv;
        const bar = () => panel.evaluate(() => {
          const b = document.querySelector('[data-agent-plus-plan-bar]');
          const send = document.querySelector('button[type="submit"][data-permission-mode]'), form = send && send.closest('form');
          const box = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; };
          if (!b || b.style.display === 'none' || !b.offsetParent) return { shown: false, there: !!b };
          const name = b.querySelector('.apb-name'), q = b.querySelector('.apb-q'), done = b.querySelector('.apb-text.apb-dim');
          /* "to decide" is filled with the colour of the Work plan view's question mark, the amber of the discussing state. */
          const probe = document.createElement('span');
          probe.style.color = 'var(--vscode-charts-yellow)';
          document.body.appendChild(probe);
          const amber = getComputedStyle(probe).color;
          probe.remove();
          const parts = [...b.children].filter((e) => e.offsetParent);
          return { shown: true, compact: b.getAttribute('data-compact') === '1', label: b.getAttribute('aria-label') || '',
            name: name ? name.textContent : '', amber, ask: q ? getComputedStyle(q).backgroundColor : '',
            bubbles: [...b.querySelectorAll('.apb-b')].map((s) => [s.getAttribute('data-state'), s.textContent]),
            done: done ? done.textContent : '', questions: q ? q.textContent : '',
            beforeForm: !!form && b.nextElementSibling === form, bar: box(b), form: box(form), first: box(parts[1] || parts[0]),
            oneLine: parts.every((e) => { const r = e.getBoundingClientRect(), o = b.getBoundingClientRect(); return r.top >= o.top - 0.5 && r.bottom <= o.bottom + 0.5; }) };
        });
        const barIs = (want) => until(async () => { const s = await bar(); return want(s) && s; }, 30000, 400);
        const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

        /* Each state of a plan. */
        write([row('Read the code', 'done'), row('Export', 'doing', { children: [row('Write the CSV exporter', 'doing')] }),
          row('Which month to default to', 'discussing', { waitingOn: 'user', question: 'This month or last month?' }), row('Document it', 'todo')]);
        const doing = await barIs((s) => s.shown && same(s.bubbles, [['doing', '2'], ['todo', '1']]));
        check(!!doing && doing.beforeForm && doing.name === 'Plan' && doing.questions === '1 to decide' && !doing.compact && !!doing.ask && doing.ask === doing.amber
          && doing.label === 'Work plan: 2 doing, 1 to do; 1 question waits for your answer',
        'with a plan, a bar sits right above the input box: a bubble counting the 2 rows being worked on and one counting the 1 row to do, and the row waiting for the user\'s answer counted only in 1 to decide, filled with the amber of the Work plan view\'s question mark',
        doing || await bar());
        await shot('plan-bar-doing');
        /* The list each part shows after the pointer rests on it. */
        const hoverList = async (sel) => {
          await panel.locator(`[data-agent-plus-plan-bar] ${sel}`).first().hover({ timeout: 10000 });
          const got = await until(() => panel.evaluate(() => { const l = document.querySelector('[data-agent-plus-plan-bar-list]'); return l ? l.innerText.split('\n').map((x) => x.trim()).filter(Boolean) : null; }), 5000, 200);
          await page.mouse.move(5, 5);
          return got;
        };
        const askList = await hoverList('.apb-q');
        check(!!askList && askList[0] === '1 question for you' && askList.includes('3 This month or last month?'),
          'hovering over 1 to decide lists the question with its row\'s number', askList);
        const doingList = await hoverList('.apb-b[data-state="doing"]');
        check(!!doingList && doingList[0] === '2 doing' && doingList.includes('2 Export') && doingList.includes('2.1 Write the CSV exporter'),
          'and hovering over a bubble lists the rows in that state', doingList);
        /* The input area sits over the bottom of the messages, and Claude Code keeps room under them for its height; the
           bar is part of that area, so the last message scrolled to the bottom ends above the bar. */
        const clear = await until(() => panel.evaluate(() => {
          const sc = document.querySelector('[class*="messagesContainer_"]'), b = document.querySelector('[data-agent-plus-plan-bar]');
          if (!sc || !b) return null;
          sc.scrollTop = sc.scrollHeight;
          const all = [...sc.querySelectorAll('[data-testid="assistant-message"], [class*="userMessage_"]:not([data-pinned-line])')];
          const last = all.length ? all[all.length - 1].getBoundingClientRect().bottom : 0, top = b.getBoundingClientRect().top;
          return last > 0 && last <= top + 1 ? { last, top } : null;
        }), 10000, 500);
        check(!!clear, 'scrolled to the bottom, the last message ends above the bar', clear);
        write([row('Read the code', 'done'), row('Export', 'waiting', { waitingOn: 'build' }), row('Document it', 'todo')]);
        const waiting = await barIs((s) => s.shown && same(s.bubbles, [['waiting', '1'], ['todo', '1']]));
        check(!!waiting && !waiting.questions && !waiting.done && waiting.label === 'Work plan: 1 waiting, 1 to do',
          'with no question, the bar shows a bubble for each state that has rows and no to decide', waiting || await bar());
        write([row('Read the code', 'done'), row('Handle refunds later', 'parked')]);
        const parked = await barIs((s) => s.shown && s.label === 'Work plan: 1 row open');
        check(!!parked && !parked.bubbles.length && !parked.questions && !parked.done,
          'a parked row gets no bubble', parked || await bar());
        write([row('Read the code', 'done'), row('Export', 'done')]);
        const allDone = await barIs((s) => s.shown && s.done === 'All rows done');
        check(!!allDone && !allDone.bubbles.length && allDone.label === 'Work plan: all rows done',
          'with every row done, a check and All rows done and no bubbles', allDone || await bar());
        await shot('plan-bar-done');

        const full = await editorWidth();
        const grown = (n) => write([row('Export', 'doing', { children: [row('A row being worked on with a title long enough to wrap in a narrow panel', 'doing')] })]
          .concat(Array.from({ length: n - 2 }, (_, i) => row('Row ' + (i + 1), 'todo'))));
        const sizes = [];
        for (const width of [Math.min(1100, full - 120), 520]) {
          const at = await layout(width / full);
          if (at !== 0) throw new Error(`the Claude Code tab is in editor group ${at}, not the first`);
          grown(9);
          const nine = await barIs((s) => s.shown && same(s.bubbles, [['doing', '2'], ['todo', '7']]) && !s.compact);
          grown(120);
          const many = await barIs((s) => s.shown && same(s.bubbles, [['doing', '2'], ['todo', '118']]));
          sizes.push({ width, nine, many });
          check(!!nine && !!many && Math.abs(nine.bar.width - nine.form.width) <= 1 && Math.abs(many.bar.width - many.form.width) <= 1
            && nine.bar.height === many.bar.height && Math.abs(nine.first.left - many.first.left) < 0.5 && nine.oneLine && many.oneLine,
          `with the panel about ${width} px wide the bar is as wide as the input box, and as the plan grows from 9 to 120 rows its height and its start stay the same and it stays on one line`,
          { nine: nine || null, many: many || await bar() });
        }
        const wide = sizes.map((x) => x.nine && Math.round(x.nine.bar.width));
        check(!!wide[0] && !!wide[1] && wide[0] > wide[1] + 20, 'and the two measurements come from panels of different widths', wide);
        await layout(340 / full);
        const narrow = await barIs((s) => s.shown && s.compact);
        check(!!narrow && !narrow.name && same(narrow.bubbles, [['doing', '2'], ['todo', '118']]) && narrow.oneLine && Math.abs(narrow.bar.width - narrow.form.width) <= 1,
          'in a narrow panel the bar is compact: no Plan, the bubbles kept, on one line and still as wide as the input box', narrow || await bar());
        await shot('plan-bar-compact');
        await exec('workbench.action.editorLayoutSingle');
        await exec('claude-vscode.editor.open', tab0.id);

        write([row('Export', 'doing'), row('Which month', 'waiting', { waitingOn: 'user', question: 'This month or last month?' }),
          row('Which format', 'discussing', { waitingOn: 'user', question: 'CSV or JSON?' })]);
        const two = await barIs((s) => s.shown && s.questions === '2 to decide');
        check(!!two && same(two.bubbles, [['doing', '1']]), 'a change to the plan redraws the bar', two || await bar());
        fs.unlinkSync(plan);
        const none = await barIs((s) => !s.shown);
        check(!!none, 'a conversation with no plan has no bar', none || await bar());

        write([row('Export', 'doing'), row('Which month', 'waiting', { waitingOn: 'user', question: 'This month or last month?' })]);
        await barIs((s) => s.shown && s.questions === '1 to decide');
        await exec('workbench.action.closeSidebar');
        await exec('claude-vscode.editor.open', tab0.id);
        const planRows = () => page.evaluate(() => {
          const pane = [...document.querySelectorAll('.pane')].find((p) => { const h = p.querySelector(':scope > .pane-header'); return h && /^Work plan/.test(h.getAttribute('aria-label') || ''); });
          if (!pane || !pane.offsetParent) return null;
          return [...pane.querySelectorAll('.monaco-list-row .label-name')].map((e) => e.textContent.trim());
        });
        check(!await planRows(), 'before the click the side bar with the Work plan view is closed', await planRows());
        await panel.locator('[data-agent-plus-plan-bar] .apb-name').first().click({ timeout: 10000 });
        const rows = await until(async () => { const r = await planRows(); return r && r.includes('1. Export') && r.includes('2. Which month') && r; }, 20000, 400);
        check(!!rows, 'a click on the bar opens Agent Plus\'s Work plan view on this conversation\'s plan', rows || await planRows());
        await shot('plan-bar-work-plan');
        await panel.locator('[data-agent-plus-plan-bar] .apb-q').first().click({ timeout: 10000 });
        const asked = await frameWhere((t) => { const m = document.getElementById('main'), q = document.getElementById('question'), c = document.getElementById('conversation');
          return !!m && m.style.display === 'flex' && !!q && q.textContent === 'This month or last month?' && !!c && c.textContent === t; }, 20000, tab0.title);
        check(!!asked, 'a click on its questions part opens Agent Plus\'s Answer view at this conversation\'s question');
        await shot('plan-bar-answer');

        /* A lead supervisor in stewards.json, which Agent Plus reads through this extension's stewardsOf and puts in the
           summary as `supervisors`. */
        const apDir = fs.readdirSync(profile.exts).find((n) => n.startsWith('xnervwang.agent-plus-'));
        if (!apDir || !fs.existsSync(path.join(profile.exts, apDir, 'src', 'supervisor-label.js'))) {
          note(`the Agent Plus installed (${apDir || 'none'}) puts no supervisors in its plan summaries, so the bar has no supervisor label to check`);
        } else {
          const st = require('../../src/stewards');
          const LEAD = { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e750', title: 'Look after the export work', days: 0,
            turns: [['Look after the export work.', 'I will watch it for you.']] };
          /* A conversation on the supervisor's list that no window shows and no process runs, so none of the lists
             Agent Plus reads has it. */
          const GONE = { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e751', title: 'Check the nightly export', days: 3,
            turns: [['Check the nightly export.', 'It ran without errors.']] };
          const leadPlan = path.join(sv.dataDir, `${LEAD.id}.json`);
          const goneFile = path.join(profile.home, '.claude', 'projects', fakeHome.folderName(profile.folder), `${GONE.id}.jsonl`);
          const tabOf = async (t) => (await claudeTabs()).find((x) => titled(String(x.label || '').replace(TRAILING_MARKS, '').replace(ENVELOPE, ''), t.title));
          const here = async () => await conversation(tab0, 20000).catch(() => null) || panel;
          const label = async () => (await here()).evaluate(() => {
            const l = document.querySelector('[data-agent-plus-plan-bar] .apb-sup');
            if (!l || !l.offsetParent) return null;
            const t = l.querySelector('.apb-text'), d = l.querySelector('.apb-sup-dim');
            return { text: t ? t.textContent : '', dim: d ? d.textContent : '', role: l.getAttribute('role') };
          });
          /* A label too narrow for "Supervisor: " shows the title alone. */
          const names = (l) => !!l && (l.text === LEAD.title || l.text === `Supervisor: ${LEAD.title}`) && l.role === 'button';
          fakeHome.writeThreads(profile.home, profile.folder, [LEAD]);
          /* The supervisor's plan is written before its tab opens, so the first summary its panel is sent already has
             it; its own bar is checked below. */
          fs.writeFileSync(leadPlan, JSON.stringify({ nodes: [{ title: 'Watch the export work', state: 'doing' }] }, null, 2));
          try {
            st.setManaged(LEAD.id, [tab0.id], { [tab0.id]: tab0.title }, { dir: sv.dataDir, title: LEAD.title });
            const away = await until(async () => { const l = await label(); return names(l) && l.dim === 'not open' && l; }, 60000, 500);
            check(!!away, 'with a lead supervisor, the bar ends with "Supervisor:" and its title, followed by "not open" while no window shows the supervisor\'s conversation', away || await label());
            await openTab(LEAD.id);
            const opened = await until(() => tabOf(LEAD), 30000, 500);
            await exec('claude-vscode.editor.open', tab0.id);
            await until(async () => (await claudeTabs()).find((x) => x.active && titled(x.label, tab0.title)), 15000, 300);
            /* Agent Plus reads which conversations each window shows on its pass over the sources' lists, at most every 30 s. */
            const shown = await until(async () => { const l = await label(); return names(l) && !l.dim && l; }, 60000, 500);
            check(!!opened && !!shown, 'with the supervisor\'s conversation open in a tab, not open goes', { opened: !!opened, label: shown || await label() });
            await shot('plan-bar-supervisor');
            await exec('notifications.clearAll');
            await (await here()).locator('[data-agent-plus-plan-bar] .apb-sup').first().click({ timeout: 10000 });
            const front = await until(async () => { const t = await tabOf(LEAD); return t && t.active && t; }, 20000, 300);
            check(!!front, 'a click on the supervisor\'s title brings its conversation to the front', await claudeTabs());
            /* Checks the supervisor's own bar when the Agent Plus installed asks this extension for the conversations
               on its list: those it leads and those it observes, the closed conversation on its list included. Without
               that, Agent Plus goes by the conversations it read on its last pass over the lists. */
            const apSources = (() => { try { return fs.readFileSync(path.join(profile.exts, apDir, 'src', 'sources.js'), 'utf8'); } catch (_) { return ''; } })();
            /* The supervisor's own label: { label: true when it is on screen, text, role, hiddenBy, frame }, with
               `pages`, what every page of the session shows. `hiddenBy` names the nearest element that keeps the bar
               off the screen. VS Code can keep a hidden page of a session beside the one on screen. */
            const ownBar = async () => {
              const pages = [];
              let best = null;
              for (const f of page.frames()) {
                let s = null;
                try {
                  s = await f.evaluate((id) => {
                    if (new URLSearchParams(location.search).get('session') !== id) return null;
                    const b = document.querySelector('[data-agent-plus-plan-bar]'), l = b && b.querySelector('.apb-sup'), t = l && l.querySelector('.apb-text');
                    let hiddenBy = '';
                    for (let n = b; n && n !== document.documentElement; n = n.parentElement) {
                      const cs = getComputedStyle(n);
                      if (cs.display === 'none' || cs.visibility === 'hidden') { hiddenBy = n.tagName.toLowerCase() + (typeof n.className === 'string' && n.className ? '.' + n.className.trim().split(/\s+/).slice(0, 2).join('.') : ''); break; }
                    }
                    return { there: !!b, display: b ? b.style.display : null, bar: !!b && !!b.offsetParent, label: !!l && !!l.offsetParent, has: !!l,
                      text: t ? t.textContent : '', role: l ? l.getAttribute('role') : null, hidden: document.hidden, hiddenBy };
                  }, LEAD.id);
                } catch (_) { s = null; }
                if (!s) continue;
                pages.push(s);
                if (s.has && (!best || (s.label && !best.label))) best = { label: s.label, text: s.text, role: s.role, hiddenBy: s.hiddenBy, frame: f };
              }
              return Object.assign(best || { label: false, text: '' }, { pages });
            };
            const shownBar = (b) => (b ? { label: b.label, text: b.text, role: b.role, hiddenBy: b.hiddenBy, pages: b.pages } : b);
            await exec('claude-vscode.editor.open', LEAD.id);
            await until(async () => { const t = await tabOf(LEAD); return t && t.active && t; }, 15000, 300);
            if (!apSources.includes('\'stewardManaged\'')) {
              note(`the Agent Plus installed (${apDir}) has no stewardManaged, so the supervisor's own bar was not checked against its list`);
            } else {
              fakeHome.writeThreads(profile.home, profile.folder, [GONE]);
              st.setManaged(LEAD.id, [tab0.id, GONE.id], { [tab0.id]: tab0.title, [GONE.id]: GONE.title }, { dir: sv.dataDir, title: LEAD.title });
              const want = { leading: [tab0.id, GONE.id], observing: [], manages: 2 };
              const parts = () => call(`const ap = vscode.extensions.getExtension('xnervwang.agent-plus').exports.agentPlus;
                const s = ap.planSummary('claude-code', arg), p = s && s.supervisors;
                return p ? { leading: (p.leading || []).map((x) => x.sessionId), observing: (p.observing || []).map((x) => x.sessionId), manages: p.manages } : null;`, LEAD.id);
              /* The label first, then the summary: Agent Plus records each summary it hands out as the last one sent,
                 so reading the new summary here first would keep it from sending the change to the bar. "Leads 2" has
                 two short forms for a narrow bar. Only the label's text is checked; whether it is on screen goes in the
                 record. */
              const drawn = await until(async () => { const b = await ownBar(); return /^(Leads 2|Lead 2|L2)$/.test(b.text) && b; }, 60000, 500);
              const summed = await until(async () => { const p = await parts(); return JSON.stringify(p) === JSON.stringify(want) && p; }, 30000, 500);
              check(!!summed && !!drawn, 'with a closed conversation added to its list, the supervisor\'s own label says it leads 2, and its plan summary lists both',
                { summary: summed || await parts(), bar: shownBar(drawn || await ownBar()) });
              if (drawn && !drawn.label) note(`the supervisor's own label said "${drawn.text}" but was not on screen (hidden by ${drawn.hiddenBy || 'nothing found'}); its picture is plan-bar-supervisor-own-hidden`);
              if (drawn && !drawn.label) await shot('plan-bar-supervisor-own-hidden');
            }
            /* The Supervisor panel is closed first; its page is gone while it is closed. A label that is not on screen
               is clicked from inside its page, which runs the same handler. */
            const barCode = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'page', '04-plan-bar.js'), 'utf8');
            if (!/\bonManaged\b/.test(barCode)) {
              note('the plan bar copied from Agent Plus has no onManaged, so a click on a supervisor\'s own label was not checked');
            } else {
              await exec('workbench.action.closePanel');
              const label = await until(async () => { const b = await ownBar(); return b.frame && b.role === 'button' && b; }, 60000, 500);
              let how = '';
              if (label && label.label) { await label.frame.locator('[data-agent-plus-plan-bar] .apb-sup').first().click({ timeout: 10000 }); how = 'pointer'; }
              else if (label) { await label.frame.evaluate(() => { const l = document.querySelector('[data-agent-plus-plan-bar] .apb-sup'); if (l) l.click(); }); how = 'event'; }
              const head = await until(async () => {
                const f = await frameWhere(() => /Managed by/.test(document.body ? document.body.innerText : ''), 2000);
                const h = f ? await f.evaluate(() => { const e = document.querySelector('.head .who'); return e ? e.innerText : ''; }) : '';
                return h.includes(LEAD.title) && h;
              }, 20000, 500);
              check(!!label && !!head, 'a click on the supervisor\'s own label opens the Supervisor panel at its list', { how, label: shownBar(label || await ownBar()), head });
            }
          } finally {
            try { st.setManaged(LEAD.id, [], {}, { dir: sv.dataDir }); } catch (_) { /* the steps after this one say what is left */ }
            for (const f of [leadPlan, goneFile]) { try { fs.unlinkSync(f); } catch (_) { /* never written */ } }
            if (await tabOf(LEAD)) await closeTabTitled(LEAD.title).catch(() => false);
            await exec('claude-vscode.editor.open', tab0.id).catch(() => {});
          }
        }

        /* The switch, without a reload. */
        await exec('claude-vscode.editor.open', tab0.id);
        await setBar(false);
        const off = await barIs((s) => !s.there);
        check(!!off, 'with claudeCodePlus.show.planBar off the bar is gone, without a reload', off || await bar());
        await setBar(null);
        const back = await barIs((s) => s.shown && s.questions === '1 to decide');
        check(!!back, 'and turned on again it is back', back || await bar());
      } finally {
        await setBar(null).catch(() => {});
        await exec('workbench.action.editorLayoutSingle').catch(() => {});
        if (had === null) { try { fs.unlinkSync(plan); } catch (_) { /* never written */ } } else fs.writeFileSync(plan, had);
        await exec('claude-vscode.editor.open', tab0.id).catch(() => {});
      }
    });

    /* `awaits` is in Agent Plus's docs/protocol.md, Plan files. The conversation waited for is opened in a tab first,
       so that this window shows it. */
    await step('links in the plan bar to what a row waits for', async () => {
      if (!conv) throw new Error('the conversation did not open');
      const apDir = fs.readdirSync(profile.exts).find((n) => n.startsWith('xnervwang.agent-plus-'));
      const apPlan = (() => { try { return fs.readFileSync(path.join(profile.exts, apDir, 'src', 'workplan.js'), 'utf8'); } catch (_) { return ''; } })();
      if (!apPlan.includes('awaitsOf')) {
        note(`the Agent Plus installed (${apDir || 'none'}) reads no awaits in a plan, so the plan bar has no links under waiting rows`);
        return;
      }
      const plan = path.join(profile.home, '.claude', 'plugins', 'data', DATA_NAME, `${tab0.id}.json`);
      const had = fs.existsSync(plan) ? fs.readFileSync(plan, 'utf8') : null;
      const OTHER = { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e760', title: 'Review the export before it ships', days: 0,
        turns: [['Review the export before it ships.', 'I will read it through.']] };
      const otherFile = path.join(profile.home, '.claude', 'projects', fakeHome.folderName(profile.folder), `${OTHER.id}.jsonl`);
      const row = (title, state, more) => Object.assign({ title, state }, more || {});
      const tabOf = async (t) => (await claudeTabs()).find((x) => titled(String(x.label || '').replace(TRAILING_MARKS, '').replace(ENVELOPE, ''), t.title));
      const front0 = () => until(async () => (await claudeTabs()).find((x) => x.active && titled(x.label, tab0.title)), 15000, 300);
      /* The Work plan view's rows and the selected one, or null while the view is not on screen. */
      const planView = () => page.evaluate(() => {
        const pane = [...document.querySelectorAll('.pane')].find((p) => { const h = p.querySelector(':scope > .pane-header'); return h && /^Work plan/.test(h.getAttribute('aria-label') || ''); });
        if (!pane || !pane.offsetParent) return null;
        const sel = pane.querySelector('.monaco-list-row.selected .label-name');
        return { rows: [...pane.querySelectorAll('.monaco-list-row .label-name')].map((e) => e.textContent.trim()), selected: sel ? sel.textContent.trim() : '' };
      });
      try {
        await exec('workbench.action.closeSidebar');
        await exec('workbench.action.closeAuxiliaryBar');
        fakeHome.writeThreads(profile.home, profile.folder, [OTHER]);
        await openTab(OTHER.id);
        const otherTab = await until(() => tabOf(OTHER), 30000, 500);
        if (!otherTab) throw new Error('the conversation the row waits for did not open in a tab');
        await exec('claude-vscode.editor.open', tab0.id);
        await front0();
        fs.mkdirSync(path.dirname(plan), { recursive: true });
        fs.writeFileSync(plan, JSON.stringify({ nodes: [row('Read the code', 'done'),
          row('Export', 'doing', { children: [row('Write the CSV exporter', 'done'), row('Write the JSON exporter', 'doing')] }),
          row('Import the orders', 'waiting', { waitingOn: 'other', awaits: { row: '2.1' } }),
          row('Hand the export over', 'waiting', { waitingOn: 'session', awaits: { session: OTHER.id, title: OTHER.title } })] }, null, 2));
        const panel = await conversation(tab0).catch(() => null) || conv;
        /* The bar's hover list as { lines, links }, with each link as { row, session, text }. */
        const hovered = async () => {
          await panel.locator('[data-agent-plus-plan-bar] .apb-name').first().hover({ timeout: 10000 });
          return until(() => panel.evaluate(() => {
            const l = document.querySelector('[data-agent-plus-plan-bar-list]');
            if (!l) return null;
            const links = [...l.querySelectorAll('[role="link"]')].map((a) => ({ row: a.getAttribute('data-row'), session: a.getAttribute('data-session'), text: a.textContent }));
            return { lines: l.innerText.split('\n').map((x) => x.trim()).filter(Boolean), links };
          }), 5000, 200);
        };
        const want = [{ row: '2.1', session: null, text: 'waiting for row 2.1 "Write the CSV exporter" (done)' },
          { row: null, session: OTHER.id, text: `waiting for "${OTHER.title}"` }];
        const shown = await until(async () => {
          const h = await hovered().catch(() => null);
          if (h && JSON.stringify(h.links) === JSON.stringify(want)) return h;
          await page.mouse.move(5, 5);
          return null;
        }, 60000, 500);
        check(!!shown && shown.lines.includes('3 Import the orders') && shown.lines.includes('4 Hand the export over'),
          'in the plan bar\'s hover list, rows 3 and 4 each have a link, one to row 2.1 and one to the other conversation',
          shown || await hovered().catch((e) => String(e)));
        await shot('plan-bar-awaits');
        /* The list stays up for a moment once the pointer leaves the bar, long enough to move onto a link. When the
           pointer cannot click a link, click() in the page runs the same handler. */
        const follow = async (sel) => {
          try { await panel.locator(`[data-agent-plus-plan-bar-list] ${sel}`).first().click({ timeout: 5000 }); return 'pointer'; } catch (_) {
            const done = await panel.evaluate((s) => { const a = document.querySelector(`[data-agent-plus-plan-bar-list] ${s}`); if (!a) return false; a.click(); return true; }, sel);
            return done ? 'event' : 'none';
          }
        };
        const viaRow = shown ? await follow('[role="link"][data-row="2.1"]') : 'none';
        const picked = await until(async () => { const v = await planView(); return v && v.selected === '2.1. Write the CSV exporter' && v; }, 20000, 400);
        check(!!picked && picked.rows.includes('3. Import the orders'),
          'a click on "waiting for row 2.1" selects row 2.1 of this conversation\'s plan in Agent Plus\'s Work plan view',
          { how: viaRow, view: picked || await planView() });
        await shot('plan-bar-awaits-row');
        await exec('workbench.action.closeSidebar');
        await exec('claude-vscode.editor.open', tab0.id);
        await front0();
        const again = await until(async () => { const h = await hovered().catch(() => null); if (h && h.links.length === 2) return h; await page.mouse.move(5, 5); return null; }, 20000, 500);
        await exec('notifications.clearAll');
        const viaConv = again ? await follow(`[role="link"][data-session="${OTHER.id}"]`) : 'none';
        const front = await until(async () => { const t = await tabOf(OTHER); return t && t.active && t; }, 20000, 300);
        check(!!front, 'a click on "waiting for" the other conversation\'s title brings that conversation to the front', { how: viaConv, tabs: front || await claudeTabs() });
      } finally {
        await page.mouse.move(5, 5).catch(() => {});
        if (await tabOf(OTHER).catch(() => null)) await closeTabTitled(OTHER.title).catch(() => false);
        try { fs.unlinkSync(otherFile); } catch (_) { /* never written */ }
        if (had === null) { try { fs.unlinkSync(plan); } catch (_) { /* never written */ } } else fs.writeFileSync(plan, had);
        await exec('claude-vscode.editor.open', tab0.id).catch(() => {});
      }
    });

    /* Agent Plus's pen on a Work plan row (prefill in src/claude-source.js), clicked in an Agent Plus that has it. The
       row's conversation comes to the front with "About row N (title): " in its input after what is there. A
       conversation that no tab here shows is opened in a tab first; one started in a folder other than this window's
       first folder, which this window cannot open, is left alone, and Agent Plus puts the text on the clipboard and
       says why. */
    await step('writing about a work plan row', async () => {
      if (!conv) throw new Error('the conversation did not open');
      const apDir = fs.readdirSync(profile.exts).find((n) => n.startsWith('xnervwang.agent-plus-'));
      const apCommands = (() => { try { return JSON.parse(fs.readFileSync(path.join(profile.exts, apDir, 'package.json'), 'utf8')).contributes.commands || []; } catch (_) { return []; } })();
      if (!apCommands.some((c) => c.command === 'agentPlus.writeAboutRow')) {
        note(`the Agent Plus installed (${apDir || 'none'}) has no pen on Work plan rows, so this step has nothing to click`);
        return;
      }
      const PEN = 'Agent Plus: Write About This Row in Its Conversation';
      const SEL = '[role="textbox"][aria-label="Message input"]';
      const planFile = (t) => path.join(profile.home, '.claude', 'plugins', 'data', DATA_NAME, `${t.id}.json`);
      const writePlan = (t, titles) => {
        fs.mkdirSync(path.dirname(planFile(t)), { recursive: true });
        fs.writeFileSync(planFile(t), JSON.stringify({ nodes: titles.map((title, i) => ({ title, state: i ? 'todo' : 'doing' })) }, null, 2));
      };
      /* The input of the page in `f`: its text, whether it has the focus, where the caret is, and the composerDraft of
         the session the page shows, read from the send button's React props (src/page/25-session.js). */
      const input = (f) => f.evaluate((sel) => {
        const b = document.querySelector(sel);
        if (!b) return null;
        const s = getSelection();
        let caret = 'none';
        if (s.rangeCount && s.isCollapsed && b.contains(s.focusNode)) {
          const r = document.createRange();
          r.selectNodeContents(b);
          r.setStart(s.focusNode, s.focusOffset);
          caret = r.toString().replace(/\u200b/g, '') ? 'inside' : 'end';
        }
        let draft = null;
        const send = document.querySelector('button[type="submit"][data-permission-mode]');
        const k = send && Object.keys(send).find((x) => x.startsWith('__reactFiber$'));
        for (let n = k ? send[k] : null, i = 0; n && i < 60; n = n.return, i++) {
          const p = n.memoizedProps;
          if (p && p.session && p.session.agentMapAgents) { draft = typeof p.session.composerDraft === 'string' ? p.session.composerDraft : null; break; }
        }
        return { text: b.textContent.replace(/\u200b/g, ''), focus: document.hasFocus() && document.activeElement === b, caret, draft };
      }, SEL).catch(() => null);
      const workPlan = page.locator('.pane:has(> .pane-header[aria-label^="Work plan"])').first();
      const planRows = () => workPlan.locator('.monaco-list-row .label-name').allInnerTexts().catch(() => []);
      const showPlan = async (t, first) => {
        await exec('agentPlus.showWorkPlanOf', { sourceId: 'claude-code', sessionId: t.id });
        return until(async () => (await planRows()).includes(first), 20000, 300);
      };
      const pen = async (row) => {
        const r = workPlan.locator('.monaco-list-row').filter({ has: page.locator('.label-name', { hasText: row }) }).first();
        await r.hover();
        await r.locator(`.action-label[aria-label="${PEN}"]`).click({ timeout: 10000 });
      };
      const clearInput = async (f) => {
        await f.locator(SEL).first().click();
        /* On macOS Ctrl+A moves the caret to the start of the line rather than selecting all. */
        await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
        await page.keyboard.press('Delete');
      };
      /* Types `text` into the input of `f`, emptied first. A key typed right after selecting all and Delete can be
         lost, so the input is read back and, if it does not hold `text`, emptied and typed once more. */
      const typeInto = async (f, text) => {
        for (let i = 0; i < 2; i++) {
          await clearInput(f);
          await until(async () => { const s = await input(f); return !!s && s.text === ''; }, 3000, 100);
          await sleep(300);
          await page.keyboard.type(text);
          if (await until(async () => { const s = await input(f); return !!s && s.text === text; }, 3000, 100)) return true;
        }
        return false;
      };
      const mentions = (t, text) => { try { return fs.readFileSync(transcriptOf(t), 'utf8').split(text).length - 1; } catch (_) { return 0; } };
      const inFront = async (t) => !!(await claudeTabs()).find((x) => x.active && titled(x.label.replace(TRAILING_MARKS, ''), t.title));
      /* Agent Plus's notification that the text did not reach the message input and is on the clipboard instead. */
      const copied = async () => (await notificationItems(page, '.notifications-toasts'))
        .filter((n) => /could not put it in the conversation's message box|could not tell whether it reached the conversation's message box/.test(n.text));
      const closeTab = (t) => call(`const t = vscode.window.tabGroups.all.flatMap((g) => g.tabs).find((x) => x.input && x.input.viewType === ${JSON.stringify(PANEL_VIEW)} && x.label.startsWith(arg));
        if (t) await vscode.window.tabGroups.close(t); return true;`, t.title.slice(0, 12));
      const t1 = threads[1];
      const away = { id: '7d1f3c2a-4b5e-4f60-8a71-92b3c4d5e6fc', title: 'Profile the slow report query', days: 0,
        turns: [['Profile the slow report query.', 'The report query scans the whole orders table.']] };
      const had = fs.existsSync(planFile(tab0)) ? fs.readFileSync(planFile(tab0), 'utf8') : null;
      let side = null;
      try {
        await exec('claude-vscode.editor.open', tab0.id);
        conv = await conversation(tab0, 30000) || conv;
        await clearInput(conv);
        writePlan(tab0, ['Port the parser', 'Write the tests', 'Document the flags']);
        check(!!await showPlan(tab0, '1. Port the parser'), 'the conversation\'s plan is in the Work plan view, with a pen on its rows', await planRows());
        const sentBefore = mentions(tab0, 'About row ');

        /* An empty input, the tab behind another editor. */
        await openNotes();
        await exec('notifications.clearAll');
        await pen('1. Port the parser');
        const one = 'About row 1 (Port the parser): ';
        const got1 = await until(async () => { const s = await input(conv); return s && s.text === one && s; }, 15000, 200);
        check(!!got1 && await inFront(tab0), 'the pen on row 1 brings the conversation\'s tab to the front with exactly "About row 1 (Port the parser): " in its empty input',
          { got: got1 || await input(conv), tabs: await claudeTabs(), told: await copied() });
        check(!!got1 && got1.focus && got1.caret === 'end' && got1.draft === one, 'with the focus in the input, the caret after the text and composerDraft holding it', got1);
        await shot('prefill-empty');
        await page.keyboard.type('and the lexer');
        const typed = await until(async () => { const s = await input(conv); return s && s.text === one + 'and the lexer' && s; }, 5000, 200);
        check(!!typed, 'the user\'s next keys land after it', await input(conv));

        /* The user's own text ends in a letter. */
        await openNotes();
        await pen('2. Write the tests');
        const two = one + 'and the lexer About row 2 (Write the tests): ';
        const got2 = await until(async () => { const s = await input(conv); return s && s.text === two && s; }, 15000, 200);
        check(!!got2 && got2.focus && got2.caret === 'end' && got2.draft === two && await inFront(tab0),
          'when the user has text in the input, row 2\'s text is added after it with one space between, and the focus and the caret end up after the new text', { got: got2 || await input(conv), told: await copied() });

        /* The user's own text ends in a space. */
        check(await typeInto(conv, 'see also '), 'the user types "see also " into the emptied input', await input(conv));
        await openNotes();
        await pen('3. Document the flags');
        const three = 'see also About row 3 (Document the flags): ';
        const got3 = await until(async () => { const s = await input(conv); return s && s.text === three && s; }, 15000, 200);
        check(!!got3 && got3.focus && got3.caret === 'end' && await inFront(tab0), 'after text that ends in a space, row 3\'s text follows with no second space',
          { got: got3 || await input(conv), told: await copied() });
        check(!(await copied()).length, 'and each time Agent Plus had nothing to put on the clipboard', await copied());
        await sleep(3000);
        const still = await input(conv);
        check(!!still && still.text === three && mentions(tab0, 'About row ') === sentBefore,
          'nothing was sent: three seconds later the input still holds the text and the transcript has none of it', { still, sent: mentions(tab0, 'About row ') - sentBefore });

        await closeTab(t1);
        /* Its process ends a moment after its tab closes; until then the pen leaves the conversation alone. */
        const ended = await until(() => !liveRecords().some((r) => r.sessionId === t1.id), 20000, 300);
        check(!!ended, 'once its tab is closed, no process runs the second conversation', liveRecords().filter((r) => r.sessionId === t1.id));
        writePlan(t1, ['Check the export filter']);
        check(!!await showPlan(t1, '1. Check the export filter'), 'the Work plan view shows the plan of a conversation that is not open in any tab here', await planRows());
        await exec('notifications.clearAll');
        const asked = Date.now();
        await pen('1. Check the export filter');
        const four = 'About row 1 (Check the export filter): ';
        side = await conversation(t1, 30000);
        const got4 = side && await until(async () => { const s = await input(side); return s && s.text === four && s; }, 15000, 200);
        check(!!got4 && await inFront(t1), 'the pen opens it in a tab here, in front, with the text in its input',
          { got: got4 || (side && await input(side)), opened: !!side, ms: Date.now() - asked, tabs: await claudeTabs(), told: await copied() });
        check(!!got4 && got4.focus && got4.caret === 'end' && got4.draft === four, 'with its input focused and the caret at the end', got4);
        await shot('prefill-opened');
        await sleep(2000);
        check(mentions(t1, 'About row ') === 0 && !(await copied()).length, 'and sends nothing', { sent: mentions(t1, 'About row '), told: await copied() });

        /* A conversation started in a folder other than this window's first folder. */
        const elsewhere = path.join(path.dirname(profile.folder), 'elsewhere');
        fs.mkdirSync(elsewhere, { recursive: true });
        fakeHome.writeThreads(profile.home, elsewhere, [away]);
        writePlan(away, ['Add the missing index']);
        check(!!await showPlan(away, '1. Add the missing index'), 'the Work plan view shows a conversation started in another folder', await planRows());
        await exec('notifications.clearAll');
        const tabsBefore = (await claudeTabs()).length;
        await pen('1. Add the missing index');
        const told = await until(async () => (await copied())[0] || null, 15000, 300);
        const clip = await call('return vscode.env.clipboard.readText();');
        check(!!told && /it was started in a folder other than this window's first one/.test(told.text) && clip === 'About row 1 (Add the missing index): '
          && (await claudeTabs()).length === tabsBefore,
        'that one is not opened here: Agent Plus puts the text on the clipboard and its notification gives the reason', { told, clip, tabs: await claudeTabs() });
        await shot('prefill-not-received');
      } finally {
        await exec('notifications.clearAll').catch(() => {});
        if (side) await clearInput(side).catch(() => {});
        await closeTab(t1).catch(() => {});
        for (const t of [t1, away]) { try { fs.unlinkSync(planFile(t)); } catch (_) { /* never written */ } }
        if (had === null) { try { fs.unlinkSync(planFile(tab0)); } catch (_) { /* never written */ } } else fs.writeFileSync(planFile(tab0), had);
        await exec('claude-vscode.editor.open', tab0.id).catch(() => {});
        conv = await conversation(tab0, 30000) || conv;
        if (conv) await clearInput(conv).catch(() => {});
      }
    });

    /* Last, since every step before needs the patch. Remove from Claude Code restores the three files, and a reload does not
       patch them again. Turning the extension on again puts the patch back, which the suite run after this stage
       expects. */
    await step('removing the patch', async () => {
      const allAre = (st, want) => !!st && st.targets.length === 3 && st.targets.every(([, x]) => x === want);
      await exec('notifications.clearAll');
      await exec('claudeCodePlus.remove');
      const clean = await until(async () => { const st = await patchState(); return allAre(st, 'clean') && st; }, 60000, 1000);
      check(!!clean, 'Remove from Claude Code restores the three files of Claude Code', await patchState());
      const asked = await until(async () => (await toasts()).find((x) => /^Claude Code Plus was removed from Claude Code panel, Claude Code host and Claude Code manifest\. Reload the window to finish\./.test(x)) || '', 30000, 500);
      check(!!asked, 'and asks for a reload to finish', asked || await toasts());
      await shot('removed-reload-prompt');
      await exec('notifications.clearAll');
      await w.reload();
      const after = await until(async () => { const st = await patchState(); return st && st.active && st; }, 60000, 1000);
      check(allAre(after, 'clean'), 'after the reload the three files are still Claude Code\'s own: the extension does not patch them again', after);
      await shot('removed');
      await exec('claudeCodePlus.enable');
      const back = await until(async () => { const st = await patchState(); return allAre(st, 'patched') && st; }, 60000, 1000);
      check(!!back, 'turning Claude Code Plus on again puts the patch back in the three files', await patchState());
      await exec('notifications.clearAll');
      await w.reload();
      const again = await until(async () => { const st = await patchState(); return st && st.active && st; }, 60000, 1000);
      check(allAre(again, 'patched'), 'and after a reload the three files are still patched', again);
    });

    await step('no self-check warning', async () => {
      check(!warned.size, 'no page of a Claude Code panel drew the warning that its messages are no longer found, at any point of the run', [...warned.values()]);
    });
  } finally {
    clearInterval(warnWatch);
    await shot('last');
    await w.close();
    await gallery.close();
  }
}

module.exports = { run };
