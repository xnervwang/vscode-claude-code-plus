// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * First patch target: the Claude Code chat panel (webview/index.js inside the Claude Code extension).
 *
 * The panel is an ordinary web page. Everything this file adds is either information the panel already receives and
 * throws away, or a control built from data it already holds — nothing is fetched, guessed or persisted.
 *
 * Nine edits, each matching a code SHAPE rather than a name, because identifiers in a minified bundle change with
 * every build:
 *
 *   message builder    Each chat message is rebuilt from the CLI message, but `timestamp` is dropped, so a rebuilt
 *                      message falls back to Date.now() and reopened history would read "now". Pass the real time.
 *   tool result        When a tool result arrives, record its time on the tool row, so a call can show start and end.
 *   session createdAt  Carry the session's creation time into the session-list model.
 *   session time       Wrap the relative time in the list with the absolute date range, and for a pinned
 *                      conversation whose files were given a later time, the time it was really last active.
 *   session pin        A pin at the start of every row of the session list (src/sessionpins.js says what
 *                      pinning does).
 *   context meter      Two: move the thresholds of the three artwork states to the limit each arc can show, and drop
 *                      the guard that hides the meter while more than half the window is free. Both apply only
 *                      while the meter switch is on (70-meter.js).
 *   agent map          Four: a section for this session's scheduled prompts, the footer button opening for a
 *                      schedule even with no agent, a label that then does not read "0 agents" and a dot that is
 *                      green while any of its background work runs, and the conversation's own row in the map
 *                      drawn with the dot its tab has.
 *   open finished      Opening a conversation counts as finished in a background tab too, where the page gets no
 *                      animation frames, so a tab loaded behind others is still reopened after later reloads.
 *   wait notices       Three of Claude Code's own notices are left out while Agent Plus tells of the same waits
 *                      (src/waiting-for.js): of a permission request (which also covers a question and a plan to
 *                      review), of auto mode's Continue or Stop dialog and, from 2.1.333, of a message from another
 *                      session held for review. The panel's state report says what it waits for.
 *   peer messages      Two: Focus view leaves a message another conversation sent out of its folded rows, and the
 *                      message is drawn with a label naming the sender (src/page/98-peer-messages.js).
 *
 * Then this file appends a script that reads those times back out of React props and marks rows through an attribute,
 * plus the table of contents, the view filter, the context breakdown and the chime. A row whose real time it cannot
 * read shows nothing rather than a guessed time.
 *
 * NOTHING OF OURS GOES INSIDE A NODE THE PANEL OWNS. Reading a node's position, adding a sibling, setting an attribute
 * or an inline style are all fine; appending a child is not. One line appended to the panel's own usage tooltip
 * collided with its next redraw, and after that throw the page stopped handling clicks and keys altogether - the stop
 * button and Escape died together, with nothing visible to say why. Where a section really has to sit among the
 * panel's own children, an edit hands our code the panel's element factory and the panel renders what we return.
 *
 * LIVE SETTINGS, NO RELOAD. How the marks look — on or off, and the user's message color — is not baked into the
 * script. It lives in a stylesheet next to the panel that the extension rewrites when a setting changes. The panel's
 * security policy allows stylesheets and images from its own folder, so the script polls a one-pixel SVG whose WIDTH
 * is a revision number and reloads the stylesheet only when that number changes. Only installing or upgrading the
 * patch itself needs a reload.
 *
 * NEITHER OF THOSE LOADS MAY BLOCK THE FIRST PAINT. Both files are on a remote file system here, so a naive load holds
 * the panel blank for a round trip every time it opens. The stylesheet goes in under media=print and is switched to all
 * once it has arrived; its address carries the revision rather than the clock, so a panel can reuse one it already has;
 * and the probe is an image, which never blocked anything.
 *
 * DISCIPLINE. Every edit must match exactly once or nothing at all is written; the result must parse; the untouched
 * original is saved beside the file before the first write; the replacement is atomic; and Remove or uninstall puts
 * the original back. A build whose shape does not match is left alone with a warning rather than patched on a guess.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const { applyGroups, shapesOf } = require('./edits');
const groups = require('./edit-groups');
const files = require('./files');
const { patchTarget } = require('./patch-target');
const filePart = require('./file-part');
const tabdot = require('./tabdot');
const envelope = require('./envelope');
const { statKey } = require('./rev-watch');

const VERSION = 40;

/* The marker written into the patched file has to answer one question: is the code in
 * the panel the code this tree produces? A hand-maintained number answers it only while
 * someone remembers to change it, and forgetting is silent in the worst way -- packaging,
 * installing and reloading all report success while the panel keeps running the old code,
 * so the symptom is an edit that has no effect anywhere and no step that complained.
 *
 * So the number is decoration and the digest is the answer: it covers the injected script
 * and the edits made inside the bundle, which is everything patching changes. Nothing to
 * remember, and a stale patch cannot look current. VERSION stays because a human reading
 * the file wants a number, not a hash. */
const MARK_PREFIX = '/* CLAUDE-CODE-PLUS-WEBVIEW ';
const ANY_MARK = MARK_PREFIX;
/* The mark's prefix in releases up to 1.32.1. A panel patched by one of those releases still carries it, so this prefix
   also counts when the status is read, when the file is restored and when it is patched again; only ANY_MARK is ever
   written. */
const EARLIER_ANY_MARK = '/* CLAUDE-CODE-EXTRAS-WEBVIEW ';
const BACKUP_SUFFIX = '.claude-code-plus-webview.bak';
/* The backup's suffix in releases up to 1.32.1. A backup found only under it is copied to BACKUP_SUFFIX and kept for a
   window still running one of those releases, until restore() removes both. A new version of Claude Code installs into
   a new folder, without either. */
const EARLIER_BACKUP_SUFFIX = '.claude-code-extras-webview.bak';
/*
 * Live settings. How the marks look - on or off, and the colour of the user's own messages - is not baked into the
 * injected script. It lives in a stylesheet written into the panel's own folder, which the page reloads when a
 * revision number changes. The indirection exists because the panel's content security policy refuses an injected
 * <style> element but does allow a stylesheet served from that folder.
 */
const ATTR = 'data-ccp-ts';
const LIVE_CSS = 'claude-code-plus.css';
const LIVE_REV = 'claude-code-plus.rev.svg';
/* The live files of releases up to 1.32.1, which this release does not read. */
const EARLIER_LIVE = /^claude-code-extras\.(?:css|rev\.svg|effort\.[0-9a-f-]{36}\.css)$/i;
/*
 * claudeCodePlus.foldedMessageLines: how many lines of the user's messages, and of those a supervisor sent for them,
 * the panel shows before it folds the rest behind Show more. Claude Code folds them at 60 pixels, three or four lines;
 * the page turns the line count into pixels with the line height of the message text (05-page-setup.js).
 */
const FOLD_LINES_SETTING = 'foldedMessageLines';
const FOLD_LINES = 8, FOLD_LINES_MIN = 2, FOLD_LINES_MAX = 50;
const foldLinesOf = (v) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(FOLD_LINES_MAX, Math.max(FOLD_LINES_MIN, n)) : FOLD_LINES;
};
/* One per conversation: where each reply's effort changed, written by src/efforts.js and read by the page. */
const EFFORT_PREFIX = 'claude-code-plus.effort.';
const EFFORT_FILE = /^claude-code-plus\.effort\.([0-9a-f-]{36})\.css$/i;
/*
 * How often the page asks the extension for those revisions on its own. The extension tells a panel when the image
 * changes (src/rev-watch.js), and the page asks again when it gets the focus, so this only catches what both of those
 * miss.
 */
const POLL_MS = 300000;

/** The panel gives your messages this class, and the time, bar, fill and colour go on them. In the new look this also
    matches the copy that a turn's sticky header draws over a long message while the message is pinned
    (data-pinned-line). */
const USER_SELECTOR = '[class*="userMessage_"]';

/*
 * The stamp wraps when its column is too narrow, but only at a normal space: 35-marks.js puts no-break spaces inside
 * each part. white-space is normal rather than the pre-wrap of the reply text it sits in, which would keep the two spaces
 * after the time; overflow-wrap breaks inside a part only when that part alone is wider than the column.
 *
 * Its size is the panel's text size, the one its body is set in, rather than the size of the element it goes on: on a
 * reply that starts with a heading, that element is the heading.
 *
 * It is drawn fainter than the text it stands on, except in the High Contrast themes: there the panel already draws some
 * rows, such as Thinking, in a dimmer colour, and the stamp dimmed on top of that fell to about 3.4:1 on black.
 *
 * In Claude Code's new look the first line of a message of the user's is a span whose ::before holds the stamp, and the
 * panel styles that ::before too, with a more specific rule: a float keeping the line's end clear of Claude Code's time
 * and actions button on a message marked data-starts="right", and display:none on every other. So on a message of the
 * user's the stamp's rule wins with !important and undoes the float; the panel keeps the line's end clear with the
 * span's max-width all the same.
 *
 * From 2.1.336 the new look puts a helper's "Open transcript" link at the top left of its line under the call when the
 * column is wide, over the room it keeps at the start of the line's text. The stamp of that line is on a line of its
 * own above the text, and the link then covered it; on a line with a stamp the link's placement variables are unset,
 * so it goes back to the top right, the panel's placement in a narrow column and before 2.1.336.
 */
const STAMP_CSS = `[${ATTR}]::before{content:attr(${ATTR});display:inline-block;margin-inline-end:.7em;`
  + 'unicode-bidi:isolate;vertical-align:baseline;font-family:var(--vscode-editor-font-family,monospace);'
  + 'font-size:calc(var(--vscode-chat-font-size, 13px) * .8);font-weight:normal;font-style:normal;opacity:.6;white-space:normal;'
  + 'overflow-wrap:anywhere;}'
  + `body.vscode-high-contrast [${ATTR}]::before,body.vscode-high-contrast-light [${ATTR}]::before{opacity:1;}`
  + `${USER_SELECTOR} [${ATTR}]::before{content:attr(${ATTR}) !important;display:inline-block !important;float:none !important;`
  + 'min-width:0 !important;height:auto !important;margin-inline-start:0 !important;margin-inline-end:.7em !important;}'
  + `body [data-testid="background-agent-line"][data-link][${ATTR}]{--link-side:initial;--link-gap:initial;--link-place:initial;}`;

/*
 * A bar down the left edge of what you said - carried by the injected script rather than by the live stylesheet.
 *
 * The panel does tell your messages apart already, with a one pixel border and a background from theme variables, and in
 * most themes both land within a shade of the editor's own background, so a question and the reply to it read as one
 * stream. A bar and a fill in the theme's blue make that distinction easier to see. The fill is meant to look about as
 * strong as the purple fill on a supervisor's message (src/page/97-supervisor-rows.js), and is more opaque than it,
 * since it lies over the panel's own grey box rather than the conversation's background, which at the same opacity
 * left it reading as grey. It is an inset shadow drawn over the panel's own background, so with the switch off nothing
 * the panel sets is replaced.
 *
 * It lives here because the live stylesheet is a single file shared by every window, and the rule kept appearing and
 * disappearing: a window still running an older build of this extension overwrites that file without knowing the rule
 * exists, and nothing can be written today that stops a host already running. The injected script comes from the patched
 * bundle, which every host patches to the same bytes, so this is the same for all of them.
 *
 * Which leaves the switch, and the switch is a multiplier: an absent custom property counts as 1, so the bar is on unless
 * the stylesheet says otherwise, and a stylesheet written by a build that knows nothing about it cannot turn it off.
 */
const USER_TINT = (alpha) => `rgb(from var(--vscode-charts-blue, #3794ff) r g b / calc(${alpha} * var(--ccp-edge, 1) * var(--ccp-on, 1)))`;
const USER_FILL = (alpha) => `box-shadow:inset 0 0 0 100vmax ${USER_TINT(alpha)} !important;`;
/* In Claude Code's new look, a box whose text the user did not type, such as a prompt a timer fired, starts with a
   line ([data-sender]) like "Scheduled task started". That line has a background of its own in the panel's colour, so
   that while it sticks to the top of the list it covers the text under it. On the blue fill that background showed as
   a band, so the blue goes over it too, fading out at its foot as the panel's does. */
const SENDER_FILL = (alpha) => `${USER_SELECTOR}>[data-sender]{background:linear-gradient(${USER_TINT(alpha)} calc(100% - 1px - var(--blur, 0px)),transparent),`
  + 'linear-gradient(var(--prompt-fill) calc(100% - 1px - var(--blur, 0px)),transparent) !important;}';
const EDGE_CSS = `${USER_SELECTOR}{`
  + 'border-left:calc(3px * var(--ccp-edge, 1) * var(--ccp-on, 1)) solid '
  + 'var(--vscode-focusBorder, var(--vscode-textLink-foreground)) !important;'
  + 'padding-left:calc(6px + 2px * var(--ccp-edge, 1) * var(--ccp-on, 1)) !important;'
  + `${USER_FILL(0.18)}}`
  + `body.vscode-light ${USER_SELECTOR}{${USER_FILL(0.12)}}`
  + `body.vscode-high-contrast ${USER_SELECTOR},body.vscode-high-contrast-light ${USER_SELECTOR}{box-shadow:none !important;}`
  + SENDER_FILL(0.18) + `body.vscode-light ${SENDER_FILL(0.12)}`
  + `body.vscode-high-contrast ${USER_SELECTOR}>[data-sender],body.vscode-high-contrast-light ${USER_SELECTOR}>[data-sender]`
  + '{background:linear-gradient(var(--prompt-fill) calc(100% - 1px - var(--blur, 0px)),transparent) !important;}'
  /* The pinned copy paints its arrow button with the panel's grey, which would leave a square on the fill. */
  + `${USER_SELECTOR}[data-pinned-line]>button{--app-input-background:transparent;}`;

/* The tab icons' green and red (src/tabdot.js) for the dot on the footer's agents button and for every dot in the agent
   map it opens, whose tree of rows (rowMain_ is the conversation's own row) is drawn in every view of it. Two rules, so
   a browser that cannot read :has() still colours the button. Claude Code's new look gives a running dot its busy
   colour from --app-working-mark, which it sets on the dot itself. A waiting dot there takes its fill from
   --app-lighter-waiting in a dark theme, which the new look also sets on the dot, and its ring from --app-waiting-mark,
   so all three variables are set here as well. */
const DOT_COLOURS = `{--app-status-busy:${tabdot.GREEN};--app-working-mark:${tabdot.GREEN};--app-status-pending:${tabdot.RED};`
  + `--app-waiting-mark:${tabdot.RED};--app-lighter-waiting:${tabdot.RED};}`;
/* The footer button's dot when all it waits on is an armed scheduled prompt (82-scheduled-tasks.js __ccpAgentsDot).
   Claude Code has no class for that state, so without this rule the dot would have no colour. */
const ARMED_DOT_CSS = '[class*="agentsPill_"] [data-status-dot="scheduled"]{background:var(--vscode-charts-orange, #d18616);}';
const MAP_DOTS_CSS = `[class*="agentsPill_"]${DOT_COLOURS}[role="dialog"]:has([class*="rowMain_"])${DOT_COLOURS}${ARMED_DOT_CSS}`;

/** A CSS colour the user typed, or '' when it is not a plain colour - nothing else may reach the stylesheet. */
function safeColor(value) {
  const v = String(value || '').trim();
  if (/^#[0-9a-fA-F]{3,8}$/.test(v) || /^[a-zA-Z]{3,30}$/.test(v) || /^(rgb|rgba|hsl|hsla)\([0-9.,%\s/deg]+\)$/.test(v)) return v;
  return '';
}

/*
 * The supervisor badge's data for the page (src/supervisor-badge.js live()): the setting, the display language and the
 * badge's words in it. Written whether or not the marks are on, since the badge is not one of them.
 *
 * Base64, because the value has to survive as a CSS string and the words may hold quotes that a stylesheet would
 * reject; base64 is nothing but letters, digits and three punctuation marks. The page is the only consumer, so this is
 * a private encoding between the two halves rather than anything a user sees.
 */
function supervisorProperty(list) {
  if (!Array.isArray(list) || !list.length) return '';
  return `:root{--ccp-supervisor:"${Buffer.from(JSON.stringify(list), 'utf8').toString('base64')}";}\n`;
}

/*
 * This extension's own version and id, taken from its manifest rather than passed in by a caller, so that forgetting to
 * thread them through could not quietly disable the rule in writeLive that depends on them.
 */
const SELF = (() => {
  try {
    const p = require('../package.json');
    return { version: String(p.version || ''), id: String(p.publisher || '') + '.' + String(p.name || '') };
  } catch (_) { return { version: '', id: '' }; }
})();
const OURS = SELF.version;
const VERSION_LINE = /^\/\* Claude Code Plus ([0-9][0-9.]*) live settings/m;

/** Whether the first version is behind the second, comparing dot-separated numbers. */
function older(a, b) {
  const pa = String(a).split('.'), pb = String(b).split('.');
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = Number(pa[i]) || 0, y = Number(pb[i]) || 0;
    if (x !== y) return x < y;
  }
  return false;
}

/*
 * Whether a build of this extension carrying `version` is one the editor currently has installed.
 *
 * Read from the editor's own registry of installed extensions, not from the directory names beside it: a replaced
 * version's folder is left on disk, so a name scan answers yes for a build nobody runs. `null` means the registry could
 * not be read, which a caller has to tell apart from a plain no.
 */
function installedHere(extensionsDir, version) {
  let list;
  try { list = JSON.parse(fs.readFileSync(path.join(extensionsDir, 'extensions.json'), 'utf8')); } catch (_) { return null; }
  if (!Array.isArray(list)) return null;
  return list.some((e) => e && e.identifier && e.identifier.id === SELF.id && String(e.version || '') === String(version));
}

/*
 * The additions that can be switched off one at a time, and what each is expected to stop doing.
 *
 * A switch has to stop the work and not only the drawing. Hiding a figure the sweep still computes for every row on
 * every refresh leaves the whole cost in place and gives a person a switch that appears to do something - which is worse
 * than having no switch, because the next question is why turning things off did not help.
 */
const SWITCHES = [
  'timestamps',       // the time in front of your messages and every block of a reply
  'replyDuration',    // how long a reply took, at the front of its figures
  'contextShare',     // ctx N% in those figures
  'cost',             // cost $N in those figures
  'modelName',        // which model, effort and fast mode produced the reply
  'subAgentTags',     // which sub-agent a row came from
  'toc',              // the handle on the right edge, and the list of your messages behind it
  'contextMeter',     // the usage meter kept on screen after the panel would have hidden it
  'chime',            // the three sounds: a turn finishing, a permission request, a question
  'footerInfo',       // the info button and what it shows
  'footerPlainView',  // the button that turns Claude Code's Focus view on and off
  'footerViewFilter', // main thread versus one sub-agent
  'footerMute',       // the button that silences the chimes
  'backgroundSessions', // the `claude --bg` sessions a conversation started, in its agent map
  'detachedCommands', // the commands a conversation left running detached, in its agent map
  'replyImages',      // image files and data: images in a reply drawn as images
  'conversationLinks', // another conversation's title or session id in a reply drawn as a link that opens it
  'planBar',          // the bar above the input box with the work plan's open rows, current row and waiting questions
];

/** The live stylesheet for one set of settings. */
function liveCss(opts = {}) {
  const on = opts.enabled !== false;
  const color = safeColor(opts.userColor);
  const stopped = groups.closure(opts.stopped || []);
  const off = SWITCHES.filter((k) => (opts.off || []).includes(k) || groups.switchesOff(stopped).includes(k));
  let css = `/* Claude Code Plus ${OURS} live settings - written by the extension */\n:root{--ccp-on:${on ? 1 : 0};}\n`;
  /* Kept whenever anything is on: this one rule renders the attribute that carries the time, the sub-agent tag, the
     duration and the figures, so dropping it would switch off four things instead of one. */
  if (on) css += STAMP_CSS + '\n';
  if (on) css += MAP_DOTS_CSS + '\n';
  /* Claude Code (2.1.284 and later) draws its own time on your messages and on replies with text: at the top right, in
     its own format, and on those two kinds only. Shown beside this script's, the same message carried two times in two
     places, and a reply's tool calls a third format - so while this script's times are on, Claude Code's are hidden and
     one kind of time is shown everywhere. Its date line where the day changes is another element and stays. A
     supervisor's badge row and another conversation's label then leave room only for the message's actions button
     (97-supervisor-rows.js, 98-peer-messages.js). The new look places that button --stamp-room in from the message's
     edge, beside where its time was, and there it lies over the row's link and takes its clicks even while
     transparent. On a message with either row it is moved to the edge. */
  if (on && !off.includes('timestamps')) {
    css += '[data-message-stamp] time{display:none !important;}[data-pinned-line] [data-time]{display:none !important;}:root{--ccp-stamp-room:0px;}'
      + '[class*="container_"]:has(+ [class*="userMessage_"] > :is([data-ccp-sup-head],[data-ccp-peer-head])){--stamp-room:0px !important;}\n';
  }
  if (color) css += `${USER_SELECTOR},${USER_SELECTOR} *{color:${color} !important;}\n`;
  /* The bar itself is in the injected script; this is only the switch that turns it off, written as nothing at all when
     it is on so that a stylesheet carries no trace of a setting left at its default. */
  if (opts.userEdge === false) css += ':root{--ccp-edge:0;}\n';
  css += `:root{--ccp-fold-lines:${foldLinesOf(opts.foldLines === undefined ? FOLD_LINES : opts.foldLines)};}\n`;
  /* Claude Code's new look (body[data-look="new"]) folds a message to three lines with an !important rule, whatever
     height it is given. A message of the user's folds to the count above instead. That is the height the page gives it
     (05-page-setup.js). */
  if (on) css += 'body[data-look="new"] [class*="userMessage_"] [class*="expandableContainer_"] [class*="content_"][class*="collapsed_"]'
    + '{max-height:calc(var(--ccp-fold-lines) * 1lh) !important;}\n';
  /* One property per addition switched off; absent means on, so the stylesheet lists only departures from the defaults
     and a build that predates a switch treats it as on. Written in SWITCHES order so that every window produces the
     same bytes.

     `on` switches only the marks. The agent map's lists are not in this file: they change every few seconds while work
     runs, and reach each panel in a message of their own (src/live-data.js). */
  if (off.length) css += ':root{' + off.map((k) => `--ccp-off-${k}:1;`).join('') + '}\n';
  /* The labels of the stopped groups, which the info box shows (80-session-info.js); left out when no group stopped. */
  if (stopped.length) css += `:root{--ccp-stopped:${JSON.stringify(groups.labelsOf(stopped).join(', '))};}\n`;
  css += supervisorProperty(opts.supervisor);
  return css;
}

/*
 * The in-page script is assembled from the fragments in src/page, in file-name order, inside one closure.
 *
 * They are real .js files rather than one template literal on purpose. In a template literal every backslash has to be
 * doubled to survive evaluation, and getting that wrong fails only at runtime: `/\s+/` evaluated to `/s+/` that way
 * and quietly replaced the letter s in every label it passed through. As files, an editor, a linter and `node --check`
 * all read them as the code they are.
 *
 * They are fragments, not modules: no imports, no exports, and every binding one declares is visible to all the
 * others. File-name order is load order, so anything that runs on load belongs in the last fragment - by then every
 * function it calls has been assigned.
 */
const PAGE_DIR = path.join(__dirname, 'page');

function pageFragments() {
  return fs.readdirSync(PAGE_DIR)
    .filter((f) => f.endsWith('.js'))
    .sort()
    .map((f) => ({ name: f, code: fs.readFileSync(path.join(PAGE_DIR, f), 'utf8').replace(/\s+$/, '') }));
}

/** What the extension decides and the page cannot: the mark attribute, the live stylesheet, the fallback rules. */
/* The marks src/title-marks.js takes off a title, each with its variation selector: the page strips a title typed in one
   of Claude Code's rename boxes the same way (84-rename-marks.js). */
const TITLE_MARKS = String.raw`(?:\u{1F451}|\u{1F6CE}|\u{1F4E9}|\u2709)[\uFE0E\uFE0F]?`;

/* src/message-line.js, which Agent Plus's sync copies here unchanged, run inside the page with a module object of its
   own, so that the page (98-peer-messages.js) reads the first line of a message sent through Agent Plus with the code
   the extension host uses. */
const messageLineCode = () => fs.readFileSync(path.join(__dirname, 'message-line.js'), 'utf8').replace(/\s+$/, '');

function configBlock() {
  return [
    `  var TITLE_MARKS = new RegExp(${JSON.stringify(TITLE_MARKS)}, 'gu');`,
    `  var MESSAGE_LINE = (function(module){\n${messageLineCode()}\n  return module.exports;\n  })({ exports: {} });`,
    `  var ATTR = ${JSON.stringify(ATTR)};`,
    `  var STAMP_CSS = ${JSON.stringify(STAMP_CSS)};`,
    `  var EDGE_CSS = ${JSON.stringify(EDGE_CSS)};`,
    `  var LIVE_CSS = ${JSON.stringify(LIVE_CSS)};`,
    `  var EFFORT_PREFIX = ${JSON.stringify(EFFORT_PREFIX)};`,
    `  var POLL_MS = ${POLL_MS};`,
  ].join('\n');
}

/* Modules the page runs exactly as the host does. Each file goes in whole, its module.exports bound to the name given
   here, so it must require nothing. src/supervisor-line.js reads the line a supervisor's message starts with
   (97-supervisor-rows.js). */
const PAGE_MODULES = [['SUP_LINE', 'supervisor-line.js']];
const moduleBlock = () => PAGE_MODULES.map(([name, file]) => `  var ${name} = (function(){ var module = { exports: {} };\n`
  + `${fs.readFileSync(path.join(__dirname, file), 'utf8').replace(/\s+$/, '')}\n  return module.exports; })();`).join('\n');

/** The injected script without its marker: the marker is a digest of this, so it cannot
 *  also be part of it. */
function buildBody() {
  const parts = pageFragments().map((p) => `  /* ${p.name} */\n${p.code}`);
  return [';(function(){try{',
    '  if (window.__claudeCodePlus) return; window.__claudeCodePlus = true;',
    configBlock(), moduleBlock(), ...parts, '}catch(e){}})();'].join('\n');
}

const SCRIPT_BODY = buildBody();
const PRELUDE = fs.readFileSync(path.join(__dirname, 'page-prelude.js'), 'utf8').replace(/\s+$/, '');

/* The check the two meter edits insert into the meter's render: whether the meter is kept on screen (70-meter.js).
   Without the page's function the meter behaves as in Claude Code. */
const METER_KEPT = '(typeof window.__ccpMeterKept==="function"&&window.__ccpMeterKept())';

/* The tool of the permission request in front, or the kind of the panel's dialog, or, from 2.1.333, that the panel holds
   back messages from other sessions for the user to review (src/waiting-for.js reads it). `s` is the expression for the
   panel's session. */
const WAIT_OF = (s) => `(()=>{try{let ccpR=${s}.permissionRequests.value[0];if(ccpR)return{tool:String(ccpR.toolName??"")};`
  + `let ccpD=${s}.userDialogRequests.value[0];if(ccpD)return{dialog:String(ccpD.dialogKind??"")};`
  + `if((${s}.heldPeerMessages?.value?.length??0)>0)return{held:!0}}catch(ccpE){}return void 0})()`;
/* The check the two notice edits insert: whether the page knows that Agent Plus shows the notices of waits
   (95-wait-notices.js). Without the page's function the notice is shown as in Claude Code. */
const WAITS_LEFT = '(typeof window.__ccpWaitsAnnounced==="function"&&window.__ccpWaitsAnnounced()===!0)';
/* The same for the notice of a held message (src/waiting-for.js leftHeldToAgentPlus). */
const HELD_LEFT = '(typeof window.__ccpHeldAnnounced==="function"&&window.__ccpHeldAnnounced()===!0)';
/* Whether conversation `s` ended its last turn with a quiet reply (27-quiet-reply.js). */
const QUIET_OF = (s) => `(typeof window.__ccpQuietEnd==="function"&&window.__ccpQuietEnd(${s})===!0)`;
/* The fields the edit "panel state says whether a turn runs" adds to a panel's report after `head`, for session `s`. */
const turnFields = (head, s, busy, bg) => `${head}ccpBusy:${busy},ccpBg:${bg}||((${s}.backgroundTasks&&${s}.backgroundTasks.value&&${s}.backgroundTasks.value.size)>0),`
  + `ccpWait:${WAIT_OF(s)},ccpQuiet:${QUIET_OF(s)},`;

/* Whether message `m` is one another conversation sent, which Focus view leaves out of its folded rows
   (98-peer-messages.js). Without the page's function it is folded as in Claude Code. */
const PEER_OWN_ROW = (m) => `(typeof window.__ccpPeerOwnRow==="function"&&window.__ccpPeerOwnRow(${m})===!0)`;

/* Regex source for a supervisor link; 93-steward-links.js accepts the same form. */
const STEWARD_HREF = String.raw`/^vscode:\/\/xnervwang\.claude-code-plus\/open\?session=[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:&|$)/i`;

const FOLD_PX = '(typeof window.__ccpFoldPx==="function"?window.__ccpFoldPx():60)';
/* Whether that height is the page's own (05-page-setup.js); in Claude Code's new look the decision whether to fold
   then goes by it too. */
const FOLD_OWN = '(typeof window.__ccpFoldOwn==="function"&&window.__ccpFoldOwn()===!0)';
/* The start of the agent button's component, with its dot, label and hover text handed to the page (the edit "agent
   button label and dot"). `first` is a declaration the build makes before the label, which the patch reproduces. When
   `first` is the new look's idle test, the page also gets its result, because the button then takes its hover text
   alone as its accessible name. */
const agentsButton = (fn, count, dot, onOpen, rest, first, label, made, title, said, next) => {
  const words = (/(?:^|,)words:([\w$]+)/.exec(rest) || [])[1] || 'void 0';
  const idle = (/^([\w$]+)=/.exec(first) || [])[1] || 'void 0';
  return `function ${fn}({count:${count},dot:${dot},onOpen:${onOpen}${rest}}){let ccpDotWas=${dot};`
    + `${dot}=(typeof window.__ccpAgentsDot==="function"?window.__ccpAgentsDot(${dot}):${dot});`
    + `let ${first}${label}=(typeof window.__ccpAgentsLabel==="function"?window.__ccpAgentsLabel((${made}),${count},${words},ccpDotWas):(${made})),`
    + `${title}=(typeof window.__ccpAgentsTitle==="function"?window.__ccpAgentsTitle((${said}),${dot},ccpDotWas,${count},${words},${idle}):(${said}))${next}`;
};
const EDITS = [
  {
    /* A rename typed in the session list's box is shown at once, before the title is stored, and the stored one
       replaces it only when the list is next read back; that read does not happen when the stored title has not
       changed. So the marks this extension draws are taken off what is shown too (84-rename-marks.js), as the host
       takes them off what is stored (src/host.js). */
    name: 'session list renames show no marks',
    group: 'titles',
    re: /renameSession\(([\w$]+),([\w$]+)\)\{this\.lastLocalRenameAt\.set\(\1,Date\.now\(\)\);/g,
    to: (m, id, title) => `${m}${title}=typeof window.__ccpCleanTitle==="function"?window.__ccpCleanTitle(${title}):${title};`,
  },
  {
    /* The panel's report of its conversation's state carries whether a turn runs and whether background tasks run,
       which its state alone does not tell apart (src/activity.js). Claude Code reads only the fields it knows; the
       patched host passes these two to this extension (src/host.js). The panel's own set of background tasks holds
       only subagents and workflows; a command put in the background is in its list of tasks, which counts too. From
       2.1.333 the state also covers a wait for messages held back from other sessions. From 2.1.339 a function derives
       the panel's state from its session. The edit reads the busy and background fields from the session itself. In the
       new look, reports for the panel's other conversations are farewells and carry neither field. */
    name: 'panel state says whether a turn runs',
    group: 'states',
    shapes: [
      {
        note: '2.1.339 and later: a function computes the state',
        re: /(this\.unresolvedBootRemoteId=void 0;let ([\w$]+)=[\w$]+\(([\w$]+)\);[\w$]+\.updateSessionState\([\w$]+,\2,\3\.summary\.value,\{)/g,
        to: (m, head, state, session) => turnFields(head, session, `${session}.busy.value`, `${session}.backgroundTaskIds.value.size>0`),
      },
      {
        note: 'through 2.1.337: the state is computed in place',
        re: /(let [\w$]+=\(([\w$]+)\.permissionRequests\.value\.length\?\?0\)>0\|\|\2\.userDialogRequests\.value\.length>0,([\w$]+)=\2\.busy\.value,([\w$]+)=\2\.backgroundTaskIds\.value\.size>0,[\w$]+;[^;]*;else if\(\3\|\|\4\)[^;]*;(?:else [^;]*;)+[\w$]+\.updateSessionState\([\w$]+,[\w$]+,\2\.summary\.value,\{)/g,
        to: (m, head, session, busy, bg) => turnFields(head, session, busy, bg),
      },
    ],
  },
  {
    /* The size of a conversation's transcript, for the info box (80-session-info.js). Through 2.1.335 the panel keeps
       it on the session as fileSize when it takes a session list entry; from 2.1.336 it keeps no size, though the entry
       still carries one, so the patched panel copies that size to the session's ccpFileSize. */
    name: 'transcript size for the info box',
    group: 'session-info',
    shapes: [
      {
        note: '2.1.336 and later: the panel keeps no size of its own',
        re: /([\w$]+)\.isExplicit\.value=!0,\1\.gitBranch\.value=([\w$]+)\.gitBranch,(?!\1\.fileSize)/g,
        to: (m, session, entry) => `${m}${session}.ccpFileSize=${entry}.fileSize,`,
      },
      {
        note: 'through 2.1.335: the panel keeps the size as fileSize',
        re: /([\w$]+)\.gitBranch\.value=([\w$]+)\.gitBranch,\1\.fileSize\.value=\2\.fileSize/g,
        to: (m) => m,
      },
    ],
  },
  {
    /* When a turn ends with nothing left running while the panel is not on screen, the panel marks the tab as holding a
       reply not seen yet and asks the host to mark the conversation unread. A turn that ended with a quiet reply leaves
       nothing on the page to read, so neither is done for it. */
    name: 'a quiet reply is not marked unread',
    group: 'unread',
    re: /let ([\w$]+)=this\.activeSession\.value,([\w$]+)=this\.comms\.connection\.value,([\w$]+)=[^,;]*?\2\?\.isVisible\.value[^,;]*,([\w$]+)=\(\1\?\.busy\.value\?\?!1\)\|\|\(\1\?\.backgroundTaskIds\.value\.size\?\?0\)>0;if\(this\.previousBusyState&&!\4&&!\3\)/g,
    to: (m, session) => `${m.slice(0, -1)}&&!${QUIET_OF(session)})`,
  },
  {
    /* Claude Code's notice that a conversation asks for permission to use a tool, which it shows for AskUserQuestion's
       question and ExitPlanMode's plan too, in the conversation's window while its panel is not on screen. While Agent
       Plus shows notices of the same waits in the window the user is in, it is left out; otherwise it is shown as
       before. The notice's own text and buttons are not touched. */
    name: 'permission notice left to Agent Plus',
    group: 'notices',
    // Two shapes: from 2.1.331 the request goes through a function that waits a second and, while the panel's place
    // is hidden, names the conversation in the notice; before that, the notice was shown right where it was asked for.
    shapes: [
      {
        note: '2.1.331 and later: a function shows the notice, given whether the request is still open',
        re: /([\w$]+)\(([\w$]+),([\w$]+)\(([\w$]+)\),\(\)=>\2\.permissionRequests\.peek\(\)\.includes\(\4\)\)/g,
        to: (m) => `(${WAITS_LEFT}?void 0:${m})`,
      },
      {
        note: 'through 2.1.330: the notice is shown in place',
        re: /([\w$]+)\.showNotification\(([\w$]+)\(([\w$]+)\),"info",\["View"\],!0\)/g,
        to: (m) => `(${WAITS_LEFT}?void 0:${m})`,
      },
    ],
  },
  {
    /* Auto mode's Continue or Stop dialog has the same two shapes. From 2.1.339 one call shows the notice for
       whichever dialog is open: auto mode or an MCP server asking for input. The extension leaves both notices to Agent
       Plus because src/waiting-for.js counts any dialog as a wait for a choice. */
    name: 'auto mode notice left to Agent Plus',
    group: 'notices',
    shapes: [
      {
        note: '2.1.339 and later: the notice text depends on the kind of dialog',
        re: /[\w$]+\(this,[\w$]+\.dialogKind===[\w$]+\?"An MCP server asks for your input":"Auto mode is waiting for you to choose Continue or Stop",\(\)=>this\.userDialogRequests\.peek\(\)\.includes\([\w$]+\)\)/g,
        to: (m) => `(${WAITS_LEFT}?void 0:${m})`,
      },
      {
        note: '2.1.331 and later: a function shows the notice, given whether the dialog is still open',
        re: /[\w$]+\(this,"Auto mode is waiting for you to choose Continue or Stop",\(\)=>this\.userDialogRequests\.peek\(\)\.includes\([\w$]+\)\)/g,
        to: (m) => `(${WAITS_LEFT}?void 0:${m})`,
      },
      {
        note: 'through 2.1.330: the notice is shown in place',
        re: /this\.showNotification\("Auto mode is waiting for you to choose Continue or Stop","info",\["View"\],!0\)/g,
        to: (m) => `(${WAITS_LEFT}?void 0:${m})`,
      },
    ],
  },
  {
    /* From 2.1.333 Claude Code can hold back a message another session sends, for the user to review, and then shows a
       notice of it. It is left out while Agent Plus shows a notice of that wait itself, which needs an Agent Plus that
       names it (src/waiting-for.js). The call is followed by a .catch, so what stands in for it is a promise. Through
       2.1.332 there is no such notice, and the auto mode notice's text, which every one of those builds has once, is
       left as it is. */
    name: 'held message notice left to Agent Plus',
    group: 'notices',
    shapes: [
      {
        note: '2.1.333 and later: a function shows the notice while messages are held',
        re: /[\w$]+\(this,"A message from another session is waiting for your review",\(\)=>this\.heldPeerMessages\.peek\(\)\.length>0\)/g,
        to: (m) => `(${HELD_LEFT}?Promise.resolve():${m})`,
      },
      {
        note: 'through 2.1.332: there is no such notice',
        re: /"Auto mode is waiting for you to choose Continue or Stop"/g,
        to: (m) => m,
      },
    ],
  },
  {
    // The panel's signal constructor, so that the page's own state redraws the parts that read it, as the panel's does.
    name: 'signal constructor for the page',
    group: 'panel-core',
    re: /sessionStates=([\w$]+)\(\[\]\);sessionArchiveChanged=/g,
    to: (m, signal) => `sessionStates=(window.__ccpSignal=${signal},${signal}([]));sessionArchiveChanged=`,
  },
  {
    // The dot of each conversation, as the patched host sends it with the session states, for the agent map's own row
    // (81-host-activity.js).
    name: 'session states carry the dots',
    group: 'states',
    re: /case"session_states_update":if\(this\.sessionStates\.value=([\w$]+)\.request\.sessions,/g,
    to: (m, msg) => `case"session_states_update":if(`
      + `(()=>{try{typeof window.__ccpSetActivity==="function"&&window.__ccpSetActivity(${msg}.request.ccpActivity)}catch(ccpE){}})(),`
      + `this.sessionStates.value=${msg}.request.sessions,`,
  },
  {
    name: 'message builder',
    group: 'times',
    re: /(return |[\w$]+=)new ([\w$]+)\(([\w$]+)\.type,([\w$]+),\{uuid:\3\.uuid,foldedIntoTurn:/g,
    to: (m, lead, cls, msg, content) => `${lead}new ${cls}(${msg}.type,${content},{uuid:${msg}.uuid,timestamp:(typeof ${msg}.timestamp==="string"&&Date.parse(${msg}.timestamp))||void 0,foldedIntoTurn:`,
  },
  {
    name: 'tool result',
    group: 'times',
    /* Three shapes: 2.1.285 gave setToolResult a second argument and put a statement in front of the call, and 2.1.341
       hands the row a copy of the result. The body between `if(row){` and the call is captured and written back untouched rather than described, so another
       statement appearing there does not need another shape - only a change to the call itself would.

       Each shape runs to the end of the loop body and puts its two closing braces back, which is what keeps the count
       right. Where the call stands alone the brace after it closes the outer `if`; where the call sits inside a block
       that same brace closes the block instead. A shape stopping at the call would have to know which of the two it
       had just eaten, and getting it wrong leaves a file that is one brace out and no longer parses. */
    shapes: [
      {
        note: '2.1.341 and later: the result is copied, with its content as a string, before its row is looked up',
        re: /for\(let ([\w$]+) of ([\w$]+)\.message\.content\)if\(\1\.type==="tool_result"\)\{let ([\w$]+)=([^;]*?),([\w$]+)=([\w$]+)\(([\w$]+),\3\.tool_use_id\);if\(\5\)\{((?:(?!setToolResult)[\s\S])*?)\5\.setToolResult\(\3,(\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\})\)\}\}/g,
        to: (m, item, msg, res, copy, row, find, sess, before, opts) => `for(let ${item} of ${msg}.message.content)if(${item}.type==="tool_result"){let ${res}=${copy},${row}=${find}(${sess},${res}.tool_use_id);if(${row}){${before}${row}.setToolResult(${res},${opts});${row}.ccpResultAt=(typeof ${msg}.timestamp==="string"&&Date.parse(${msg}.timestamp))||void 0}}`,
      },
      {
        note: '2.1.285 through 2.1.340: setToolResult takes options',
        re: /for\(let ([\w$]+) of ([\w$]+)\.message\.content\)if\(\1\.type==="tool_result"\)\{let ([\w$]+)=([\w$]+)\(([\w$]+),\1\.tool_use_id\);if\(\3\)\{((?:(?!setToolResult)[\s\S])*?)\3\.setToolResult\(\1,(\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\})\)\}\}/g,
        to: (m, item, msg, row, find, sess, before, opts) => `for(let ${item} of ${msg}.message.content)if(${item}.type==="tool_result"){let ${row}=${find}(${sess},${item}.tool_use_id);if(${row}){${before}${row}.setToolResult(${item},${opts});${row}.ccpResultAt=(typeof ${msg}.timestamp==="string"&&Date.parse(${msg}.timestamp))||void 0}}`,
      },
      {
        note: 'through 2.1.284: setToolResult takes the result alone',
        re: /for\(let ([\w$]+) of ([\w$]+)\.message\.content\)if\(\1\.type==="tool_result"\)\{let ([\w$]+)=([\w$]+)\(([\w$]+),\1\.tool_use_id\);if\(\3\)\3\.setToolResult\(\1\)\}/g,
        to: (m, item, msg, row, find, sess) => `for(let ${item} of ${msg}.message.content)if(${item}.type==="tool_result"){let ${row}=${find}(${sess},${item}.tool_use_id);if(${row}){${row}.setToolResult(${item});${row}.ccpResultAt=(typeof ${msg}.timestamp==="string"&&Date.parse(${msg}.timestamp))||void 0}}`,
      },
    ],
  },
  {
    // The three artwork states cover half, three quarters and almost all of the circle, but the component picks them at
    // 62.5% and 87%, so between 50% and 62.5% used it draws a half arc that cannot express the figure, and the reading
    // stalls. Switching states at the limit each arc can show removes both stalls, and the in-page script trims the
    // chosen arc to the exact figure. With the meter switch off, __ccpMeterKept returns false (70-meter.js) and the
    // component's own thresholds apply.
    name: 'context meter state thresholds',
    group: 'context-meter',
    re: /if\(([\w$]+)<([\d.]+)\)return 50;if\(\1<([\d.]+)\)return 75;return 99/g,
    to: (m, pct, half, most) =>
      `if(${METER_KEPT}?${pct}<=50:${pct}<${half})return 50;if(${METER_KEPT}?${pct}<=75:${pct}<${most})return 75;return 99`,
  },
  {
    // The meter hides itself while more than half the window is free. Only that check is disabled, and only while the
    // meter switch is on; the check that hides it until a real window size has arrived stays, since the figure means
    // nothing without one.
    name: 'context meter always visible',
    group: 'context-meter',
    // Three shapes: 2.1.317 dropped the debug override around both checks, and 2.1.330 hides the meter while the share
    // used is at or below a threshold its caller passes.
    shapes: [
      {
        note: '2.1.330 and later: one check against the threshold',
        re: /if\(([\w$]+)===0\|\|([\w$]+)<=([\w$]+)\)return null;return ([\w$]+)\(([\w$]+),\{percentageUsed:/g,
        to: (m, window, used, limit, make, meter) =>
          `if(${window}===0||!${METER_KEPT}&&${used}<=${limit})return null;return ${make}(${meter},{percentageUsed:`,
      },
      {
        note: '2.1.317 and later: the checks stand alone',
        re: /if\(([\w$]+)===0\)return null;if\(([\w$]+)>=(\d+)\)return null;return ([\w$]+)\(([\w$]+),\{percentageUsed:/g,
        to: (m, window, free, limit, make, meter) =>
          `if(${window}===0)return null;if(!${METER_KEPT}&&${free}>=${limit})return null;return ${make}(${meter},{percentageUsed:`,
      },
      {
        note: 'through 2.1.314: the checks sit inside a debug override',
        re: /if\(([\w$]+)===null\)\{if\(([\w$]+)===0\)return null;if\(([\w$]+)>=(\d+)\)return null\}/g,
        to: (m, override, window, free, limit) =>
          `if(${override}===null){if(${window}===0)return null;if(!${METER_KEPT}&&${free}>=${limit})return null}`,
      },
    ],
  },
  {
    /* This edit and 'supervisor messages drawn with a badge' below ask the page for the fold height of a message the
       user sent (claudeCodePlus.foldedMessageLines, 05-page-setup.js), and keep Claude Code's 60 pixels when the page
       is not there: this one for a message typed as a slash command, the badge edit, which rewrites the
       other kind whole, for every other message. The same container draws the copy pinned at the top while the replies
       scroll, so that copy is folded to the same height. */
    name: 'folded height of a slash command message',
    group: 'folds',
    re: /,\{maxHeight:60,((?:owner:[\w$]+,)?)children:([\w$]+)\("div",\{className:([\w$]+)\.slashCommandMessage,/g,
    to: (m, owner, h, cls) => `,{maxHeight:${FOLD_PX},${owner}ccpFold:${FOLD_OWN},children:${h}("div",{className:${cls}.slashCommandMessage,`,
  },
  {
    /*
     * Claude Code's new look folds a message once it is taller than four and a half lines, whatever height it is given;
     * the height is only what it is folded to. The edits 'folded height of a slash command message' and 'supervisor
     * messages drawn with a badge' give a message of the user's the page's height, with `ccpFold` set when that height
     * is the page's (claudeCodePlus.foldedMessageLines), and the message then folds only when it is taller than that,
     * as it does in the old look. From 2.1.339 the fold also takes `owner`, the message it folds, which keeps whether
     * it is open. Claude Code reworks that decision from one build to the next, so the last shape changes nothing: a
     * build whose fold decides in some other way is still patched, and there Claude Code's own rule decides when such a
     * message folds.
     */
    name: 'a message folds at the page\'s height in the new look',
    group: 'folds',
    shapes: [
      {
        note: '2.1.334 and later: a function decides in the new look',
        re: /(\{children:[\w$]+,maxHeight:([\w$]+)=250(?:,owner:[\w$]+)?)(\}\)\{[^{}]{0,300}\{let ([\w$]+)=[\w$]+\.current;if\(!\4\)return;let [\w$]+=\(\)=>[\w$]+\()([\w$]+\(\)\?[\w$]+\(\4,\2\):\4\.scrollHeight>\2)\)/g,
        to: (m, sig, h, mid, el, decide) => `${sig},ccpFold:ccpFold${mid}(ccpFold?${el}.scrollHeight>${h}:${decide}))`,
      },
      {
        note: '2.1.333: four and a half line heights in the new look',
        re: /(\{children:[\w$]+,maxHeight:([\w$]+)=250)(\}\)\{[^{}]{0,300}\{let ([\w$]+)=[\w$]+\.current;if\(!\4\)return;let [\w$]+=\(\)=>[\w$]+\(\4\.scrollHeight>\()([\w$]+\(\)\?[^:()]{0,20}\([^:]{0,60}\)\|\|\2:\2)\)\)/g,
        to: (m, sig, h, mid, el, decide) => `${sig},ccpFold:ccpFold${mid}ccpFold?${h}:${decide}))`,
      },
      {
        note: 'through 2.1.332, or a fold that decides otherwise: nothing to change',
        re: /\{children:[\w$]+,maxHeight:[\w$]+=250(?:,owner:[\w$]+)?\}\)\{/g,
        to: (m) => m,
      },
    ],
  },
  {
    /*
     * This extension's part of the agent map, as the first child of the dialog's content: the heading over the
     * conversation's own row and a section for each kind of work Claude Code does not list (src/page/82-scheduled-tasks.js).
     *
     * The page gets the element factory from this scope and returns a real element tree with it. If the page is missing
     * or fails, the child is null and the dialog stays as Claude Code draws it.
     *
     * The anchor is the panel's own title and its children array, with whatever props sit between them skipped: the
     * dialog's size and scrolling have been reshaped upstream before, and none of that changes where a child goes.
     */
    name: 'agent map scheduled section',
    group: 'agent-map',
    re: /([\w$]+)\(([\w$]+),\{title:"Agent map",([^[]*?)children:\[/g,
    to: (m, h, dialog, between) =>
      `${h}(${dialog},{title:"Agent map",${between}children:[(typeof window.__ccpSchedule==="function"?window.__ccpSchedule(${h}):null),`,
  },
  {
    // The footer's agent button appears only once an agent exists. A scheduled prompt is the same kind of thing -
    // something this conversation set running in the background - and the map is where it is shown, so it opens the
    // button too. The original condition is kept first so the button behaves exactly as before whenever an agent is up.
    name: 'agent button also for schedules',
    group: 'agent-map',
    re: /([\w$]+)&&([\w$]+)\(([\w$]+),\{session:([\w$]+),onOpen:([\w$]+)\}\)/g,
    to: (m, gate, h, button, session, onOpen) =>
      `(${gate}||(typeof window.__ccpScheduleCount==="function"&&window.__ccpScheduleCount()>0))&&${h}(${button},{session:${session},onOpen:${onOpen}})`,
  },
  {
    /* The cost on each reply's line (75-turn-stats.js) is usageData.totalCost, which the panel writes from each
       result. 2.1.335 writes the result's tokens and window there and leaves the cost out, though the result still
       carries it as total_cost_usd; this edit copies it across. Through 2.1.334 the panel writes it itself. */
    name: 'reply cost from the result',
    group: 'figures',
    shapes: [
      {
        note: '2.1.335 and later: the cost is put back from the result',
        re: /if\(([\w$]+)\.total_cost_usd!==void 0\)\{([^{}]*?)this\.usageData\.value=\{totalTokens:([\w$]+)\.totalTokens,contextWindow:([\w$]+),maxOutputTokens:([\w$]+)\}/g,
        to: (m, result, lets, usage, win, out) => `if(${result}.total_cost_usd!==void 0){${lets}this.usageData.value={totalTokens:${usage}.totalTokens,`
          + `totalCost:${result}.total_cost_usd,contextWindow:${win},maxOutputTokens:${out}}`,
      },
      {
        note: 'through 2.1.334: the panel writes the cost itself',
        re: /if\(([\w$]+)\.total_cost_usd!==void 0\)\{[^{}]*?this\.usageData\.value=\{totalTokens:[\w$]+\.totalTokens,totalCost:\1\.total_cost_usd,/g,
        to: (m) => m,
      },
    ],
  },
  {
    /* Each assistant message's usage replaces usageData with its own token count. 2.1.335 leaves the cost out of that
       copy as well, so between two results the cost is gone and a tool row that stops being the newest then keeps a
       line with no cost. This keeps the cost the last result wrote. */
    name: 'reply cost through a usage update',
    group: 'figures',
    shapes: [
      {
        note: '2.1.335 and later: the cost is kept',
        re: /this\.usageData\.value=\{totalTokens:([\w$]+),contextWindow:([\w$]+)\.contextWindow,maxOutputTokens:\2\.maxOutputTokens\}/g,
        to: (m, tokens, was) => `this.usageData.value={totalTokens:${tokens},totalCost:${was}.totalCost,contextWindow:${was}.contextWindow,`
          + `maxOutputTokens:${was}.maxOutputTokens}`,
      },
      {
        note: 'through 2.1.334: the panel keeps the cost itself',
        re: /this\.usageData\.value=\{totalTokens:[\w$]+,totalCost:([\w$]+)\.totalCost,contextWindow:\1\.contextWindow,/g,
        to: (m) => m,
      },
    ],
  },
  {
    /* With the button open for schedules alone, its label would read "0 agents". The label is built from the count in
       one place, so the page gets to amend the finished text - the only field that needs to know about both kinds.
       Its dot follows the agents alone, so a conversation whose only work running is a command, a worker or a
       session it started had a grey dot beside a label counting that work; the page gets to amend the dot too, and
       the hover text that names the dot's state. Parameters after onOpen (2.1.331 adds `failed`, 2.1.332 `words`) are
       kept as they are, as are the declarations that follow the hover text's own (2.1.332 adds one). From 2.1.333 the
       label and the hover text are each one expression, which depends on `words` and on Claude Code's new look; the
       whole expression is what the page amends. In the new look `words` are a label of Claude Code's own counting the
       commands in the background, so the page gets them too, and does not count those commands again; and while no
       agent runs, `count` is every agent of the map, so the page also gets the button's dot as Claude Code drew it.
       From 2.1.336 the component first declares whether the new look shows the button idle, then the label and the hover
       text; the hover text can hold a comma in a template, so it ends where the count of agents that failed earlier
       begins. The idle test is worked out from the dot the page gave, so a button the page marks as running is not
       labelled idle. An idle button's accessible name is its hover text alone, so the page also gets the idle test
       and uses it to say in the hover text what it added to the label. The older shape takes no such first
       declaration, so the label is never read from one. */
    name: 'agent button label and dot',
    group: 'agent-map',
    shapes: [
      {
        note: '2.1.336 and later: whether the new look shows the button idle is declared first',
        re: /function ([\w$]+)\(\{count:([\w$]+),dot:([\w$]+),onOpen:([\w$]+)((?:,[\w$]+:[\w$]+(?:=[\w$.!"]+)?)*)\}\)\{let ([\w$]+=[\w$]+\(\)&&\3==="idle"),([\w$]+)=([^,;]+),([\w$]+)=([^;]+?)(,[\w$]+=[\w$]+>0\?)/g,
        to: (m, fn, count, dot, onOpen, rest, idle, label, made, title, said, next) =>
          agentsButton(fn, count, dot, onOpen, rest, idle + ',', label, made, title, said, next),
      },
      {
        note: 'through 2.1.335: the label is declared first',
        re: /function ([\w$]+)\(\{count:([\w$]+),dot:([\w$]+),onOpen:([\w$]+)((?:,[\w$]+:[\w$]+(?:=[\w$.!"]+)?)*)\}\)\{let ([\w$]+)=(?![\w$]+\(\)&&\3==="idle")([^,;]+),([\w$]+)=([^,;]+)([,;])/g,
        to: (m, fn, count, dot, onOpen, rest, label, made, title, said, next) =>
          agentsButton(fn, count, dot, onOpen, rest, '', label, made, title, said, next),
      },
    ],
  },
  {
    /* The conversation's own row in the agent map has a green dot only while a turn runs. The page draws it as the
       conversation's tab does, from the same account of its work (84-row-marks.js), and returns the dot's props. */
    name: 'agent map own row dot',
    group: 'agent-map',
    re: /(let ([\w$]+)=([\w$]+)\.summary\.value\|\|"This session",([\w$]+)=\3\.visiblyBusy\.value;return [^;]{0,400}?)([\w$]+)\(([\w$]+),\{state:\4\?"running":"idle"\}\)/g,
    to: (m, head, summary, session, busy, jsx, dot) =>
      `${head}${jsx}(${dot},(typeof window.__ccpMainDot==="function"?window.__ccpMainDot(${busy},${session}):{state:${busy}?"running":"idle"}))`,
  },
  {
    /* A background task's name, in its row of the agent map and as the title of its card. The CLI names a shell task by
       the start of its description, ending in "..."; the page gives the whole description from the call that started
       the task (83-map-text.js), and without the page, or when it has nothing longer, the panel keeps Claude Code's name. */
    name: 'background task names in full',
    group: 'agent-map',
    re: /function ([\w$]+)\(([\w$]+)\)\{return \2\.description\|\|([\w$]+)\(\2\.taskType\)\}/g,
    to: (m, fn, task, kind) => `function ${fn}(${task}){return(typeof window.__ccpTaskName==="function"&&window.__ccpTaskName(${task}))`
      + `||${task}.description||${kind}(${task}.taskType)}`,
  },
  {
    /* A background task's card, between its status line and its output: the command the task runs, which
       the page builds with the panel's element function from the call that started it (83-map-text.js), or null.
       Claude Code up to 2.1.346 draws the output only when the card is given showOutput, and 2.1.347 always does,
       so the condition in front of it is optional here. */
    name: 'background task command in its card',
    group: 'agent-map',
    re: /,(?:([\w$]+)&&)?([\w$]+)\.taskType==="local_bash"&&([\w$]+)\(([\w$]+),\{session:([\w$]+),taskId:\2\.taskId,/g,
    to: (m, shown, task, h) => `,(typeof window.__ccpTaskCommand==="function"?window.__ccpTaskCommand(${h},${task}):null)${m}`,
  },
  {
    /* A subagent's card, once it has finished. From 2.1.333 a subagent can hand its report back as a message, and the
       card's text then only points to that message (83-map-text.js). Claude Code's new look shows the report itself from 2.1.334, before this is reached. Through
       2.1.332 there is no such message, and the card's text is left as it is. */
    name: 'a subagent\'s handed-back report in its card',
    group: 'agent-map',
    shapes: [
      {
        note: '2.1.333 and later: the card may say the report was delivered as a message',
        re: /(==="finished"\?(?:[\w$]+\?\.report\?\?)?)([\w$]+)\(([\w$]+),([\w$]+),[\w$]+\(\3,\4,[\w$]+\),[\w$]+\?\.toolResult\.value\)(?=:void 0,\[)/g,
        to: (m, head, fn, agent, msgs) => `${head}((ccpR)=>(typeof window.__ccpHanded==="function"&&window.__ccpHanded(${agent},${msgs},ccpR))||ccpR)`
          + `(${m.slice(head.length)})`,
      },
      {
        note: 'through 2.1.332: there is no such message',
        re: /==="finished"\?[\w$]+\([\w$]+,[\w$]+,[\w$]+\([\w$]+\),[\w$]+\?\.toolResult\.value\):void 0/g,
        to: (m) => m,
      },
    ],
  },
  {
    /* The model pill relabels itself after the first reply whenever the model that answered differs from the one picked,
       so that a real fallback is visible. The comparison strips the 1M marker from both sides but not the provider's
       prefix, and on Bedrock the two never agree on that: the pick is `global.anthropic.claude-opus-5-5[1m]` and the reply
       says `claude-opus-5-5`. Every reply therefore looks like a fallback, and the pill is rebuilt from the reply's name -
       which carries no 1M marker - so "Opus (1M context)" turns into "Opus 5.5" a few seconds after being chosen, while
       every request is still being sent as the 1M model.

       Stripping the prefix as well makes only that difference disappear. A reply from a genuinely different model still
       differs after it, so a real fallback is still shown; and whether the pill says 1M is decided elsewhere, from the
       pick itself, so a 200K pick stays 200K. */
    name: 'model pill ignores provider prefix',
    group: 'figures',
    re: /([\w$]+)\(([\w$]+)\)!==\1\(([\w$]+)\.resolvedModel\?\?""\)/g,
    to: (m, strip, served, pick) =>
      `${strip}(${served}).replace(/^(?:[a-z]+\\.)?anthropic\\./i,"")!==${strip}(${pick}.resolvedModel??"").replace(/^(?:[a-z]+\\.)?anthropic\\./i,"")`,
  },
  {
    /* react-markdown's default urlTransform keeps only http, https, irc, ircs, mailto and xmpp URLs and returns ""
       for the rest, so a supervisor's vscode://xnervwang.claude-code-plus/open?session=<id> link ended up with href=""
       and clicking it did nothing. This lets that one form through. */
    name: 'supervisor links pass the link check',
    group: 'links',
    re: /function ([\w$]+)\(([\w$]+)\)\{(let [\w$]+=\2\.indexOf\(":"\),[\w$]+=\2\.indexOf\("\?"\),[\w$]+=\2\.indexOf\("#"\),[\w$]+=\2\.indexOf\("\/"\);)/g,
    to: (m, fn, url, rest) => `function ${fn}(${url},ccpKey){if(typeof ${url}==="string"&&${STEWARD_HREF}.test(${url}))return ${url};`
      + `if(ccpKey==="src"&&typeof window.__ccpImageSrc==="function"&&window.__ccpImageSrc(${url}))return ${url};${rest}`,
  },
  {
    /* On Windows the markdown link filter is a wrapper: it keeps local paths in links and passes everything else to the
       filter above, but without the attribute name. */
    name: 'image sources reach the link check on Windows',
    group: 'images',
    re: /function ([\w$]+)\(([\w$]+),([\w$]+)\)\{if\(\3==="href"&&([\w$]+)\(\2\)!==null\)return \2;return ([\w$]+)\(\2\)\}/g,
    to: (m, fn, url, key, local, check) => `function ${fn}(${url},${key}){if(${key}==="href"&&${local}(${url})!==null)return ${url};return ${check}(${url},${key})}`,
  },
  {
    /* src/page/95-conversation-links.js adds a rehype plugin that puts a link where a reply names another
       conversation; `links` is "text" where Claude Code draws links as plain text, and gets none. From 2.1.333 the list
       of plugins is an expression that adds one in Claude Code's new look; the plugin goes after all of them. From
       2.1.339 a block also takes `whole`, the reply's whole text. */
    name: 'conversation links in replies',
    group: 'links',
    re: /(\{source:([\w$]+),(?:whole:[\w$]+,)?fileOpener:[\w$]+,platform:[\w$]+,links:([\w$]+),[^{}]*\}\)\{let\{remarkPlugins:[\w$]+,urlTransform:[\w$]+\}=[\s\S]{0,1600}?)rehypePlugins:([^{}]*?),urlTransform:/g,
    to: (m, head, source, links, plugins) => `${head}rehypePlugins:(typeof window.__ccpMentionPlugins==="function"`
      + `?window.__ccpMentionPlugins((${plugins}),${links}):(${plugins})),urlTransform:`,
  },
  {
    /* A reply's blocks are memoized, so the plugin above would run again only when a block's text changed. Each block
       also gets a revision number that the page bumps when the conversations it can link, this panel's conversation or
       the switch change (95-conversation-links.js); the reply reads it in its own render. From 2.1.339 the reply takes
       the file opener from a variable. */
    name: 'conversation links redraw the reply',
    group: 'links',
    re: /([\w$]+)\.map\(\(([\w$]+),([\w$]+)\)=>([\w$]+)\(([\w$]+),\{source:\2,((?:whole:[\w$]+,)?fileOpener:(?:[\w$]+\?\.fileOpener|[\w$]+),)/g,
    to: (m, list, block, i, h, comp, rest) => `${list}.map((${block},${i})=>${h}(${comp},{ccpMentions:(typeof window.__ccpMentionsRev==="function"`
      + `?window.__ccpMentionsRev():0),source:${block},${rest}`,
  },
  {
    /* src/page/94-reply-images.js draws a reply's markdown images; when it returns null, Claude Code's own code below
       runs. */
    name: 'images in replies',
    group: 'images',
    re: /img:\(\{src:([\w$]+),alt:([\w$]+)\}\)=>\{if\(\1\?\.startsWith\("data:"\)\)return ([\w$]+)\("img",/g,
    to: (m, src, alt, h) => `img:({src:${src},alt:${alt}})=>{let ccpImg=typeof window.__ccpImage==="function"?window.__ccpImage(${h},${src},${alt}):null;`
      + `if(ccpImg)return ccpImg;if(${src}?.startsWith("data:"))return ${h}("img",`,
  },
  {
    /* In Claude Code's new look a reply's image whose source is a file path becomes a link holding a `picture` element
       that carries the file's path with its percent escapes decoded; Claude Code draws that element as a note naming
       the file. The page's __ccpImage draws the `picture` element as it draws a reply's other images; when that returns
       null, Claude Code's note is drawn. Builds through 2.1.332 have no such element; for them this edit matches the
       return that builds an `img` for a `data:` source and leaves it unchanged. */
    name: 'images of files in replies in the new look',
    group: 'images',
    shapes: [
      {
        note: '2.1.333 and later: a file\'s image is a picture element in the new look',
        re: /picture:([\w$]+)\.PictureOfFile(\}[\s\S]{0,400}?return ([\w$]+)\("img",\{src:)/g,
        to: (m, kit, rest, h) => `picture:(ccpP)=>{let ccpAt=ccpP&&ccpP.node&&ccpP.node.properties||{};`
          + `return(typeof window.__ccpImage==="function"&&window.__ccpImage(${h},ccpAt.dataPath,ccpAt.alt))||${h}(${kit}.PictureOfFile,ccpP)}${rest}`,
      },
      {
        note: 'through 2.1.332: there is no such element',
        re: /return [\w$]+\("img",\{src:/g,
        to: (m) => m,
      },
    ],
  },
  {
    name: 'Focus view leaves a message from another conversation unfolded',
    group: 'folds',
    shapes: [
      {
        note: '2.1.328 and later: each message of a turn is either its own row or folded; from 2.1.337 it is read through a function, not by index; '
          + 'from 2.1.345 a voice call\'s message is also its own row',
        re: /(for\(let ([\w$]+)=[\w$]+;\2<[\w$]+;\2\+\+\)\{let ([\w$]+)=(?:[\w$]+\[\2\]|[\w$]+\([\w$]+,\2\)),([\w$]+)=\3\.type==="user"\?)([\w$]+\(\3\)(?:\|\|[\w$]+\(\3(?:,[\w$]+)*\)(?:!==void 0)?)*)(:[^;]*;if\([\w$]+\.push\(\4\),!\4\)[\w$]+\.push\(\{idx:\2,msg:\3\}\)\})/g,
        to: (m, head, i, msg, own, user, tail) => `${head}${user}||${PEER_OWN_ROW(msg)}${tail}`,
      },
      {
        note: 'a grouping of another shape: nothing changes, and such a message is folded',
        re: /if\(([\w$]+)\.push\(([\w$]+)\),!\2\)[\w$]+\.push\(\{idx:[\w$]+,msg:[\w$]+\}\)/g,
        to: (m) => m,
      },
    ],
  },
  {
    /* Claude Code's grey italic "Message from @<name>" row goes through 98-peer-messages.js, which adds the sender's
       label and bar. Through 2.1.332 the case has no braces. */
    name: 'a message from another conversation drawn with its sender',
    group: 'messages',
    shapes: [
      {
        note: '2.1.328 and later: the row is one element',
        re: /return ([\w$]+)\(([\w$]+),(\{(?:(?!return )[^;])*?originName:([\w$]+)\.origin\?\.kind==="peer"(?:(?!return )[^;])*?"peer_message_row_toggled"[^;]*?\}\)\}),([\w$]+)\)(?=\}?;?case"wrappedNotice")/g,
        to: (m, h, row, props, msg, key) => `return((ccpRow)=>(typeof window.__ccpPeerRow==="function"&&window.__ccpPeerRow(${msg}.origin,ccpRow,${h}))||ccpRow)`
          + `(${h}(${row},${props},${key}))`,
      },
      {
        note: 'a row of another shape: drawn as Claude Code draws it',
        re: /"peer_message_row_toggled"/g,
        to: (m) => m,
      },
    ],
  },
  {
    /* A message a supervisor sent for the user starts with a line naming the supervisor (fromLine in src/stewards.js),
       which the model reads. src/page/97-supervisor-rows.js gives the panel that block without the line and a row with
       a badge to draw in front of it, built with the panel's own element function; for any other message both are
       null and the block is drawn as before. */
    name: 'supervisor messages drawn with a badge',
    group: 'messages',
    re: /([\w$]+)\("div",\{className:([\w$]+)\.userMessage,children:\[([\w$]+),([\w$]+)\(([\w$]+),\{maxHeight:60,((?:owner:[\w$]+,)?)children:\4\(([\w$]+),\{content:([\w$]+\[[\w$]+\]\?\?[\w$]+),context:([\w$]+),plainText:!0\}\)\}\)\]\}\)/g,
    to: (m, rows, css, files, h, fold, owner, block, shown, ctx) => {
      const content = `(${shown})`;
      return `${rows}("div",{className:${css}.userMessage,children:[`
        + `(typeof window.__ccpSupHead==="function"?window.__ccpSupHead(${content},${h}):null),${files},`
        + `${h}(${fold},{maxHeight:${FOLD_PX},${owner}ccpFold:${FOLD_OWN},children:${h}(${block},{content:(typeof window.__ccpSupBody==="function"&&window.__ccpSupBody(${content}))||${content},`
        + `context:${ctx},plainText:!0})})]})`;
    },
  },
  {
    /* Claude Code's new look keeps a copy of a message, folded to two lines, in its turn's sticky header. For a
       supervisor's message the copy is drawn without the line naming the supervisor, as the message itself is. Through
       2.1.332 there is no such copy; there this edit matches the end of the badge edit's render code above and leaves it unchanged.
       From 2.1.339 the copy takes no `time`. */
    name: 'pinned copy of a supervisor message without its line',
    group: 'messages',
    shapes: [
      {
        note: '2.1.333 and later: the copy is drawn from the message text',
        re: /function [\w$]+\(\{text:([\w$]+),chip:[\w$]+,attachments:[\w$]+,context:[\w$]+(?:,time:[\w$]+)?\}\)\{/g,
        to: (m, text) => `${m}${text}=(typeof window.__ccpSupText==="function"&&window.__ccpSupText(${text}))||${text};`,
      },
      {
        note: 'through 2.1.332: there is no such copy',
        re: /,context:[\w$]+,plainText:!0\}\)\}\)\]\}\)/g,
        to: (m) => m,
      },
    ],
  },
  {
    /*
     * The panel marks opening a conversation unfinished when it starts to load it, and once two opens in a row were
     * left so, does not reopen that tab after a reload. It counts an open as finished 3 s after loading ends, waiting
     * first for two animation frames, so that the conversation has been drawn, unless the page is hidden. A webview in
     * a background tab gets no frames yet says it is visible, so a conversation that finished loading there stayed
     * unfinished until its tab was shown, and claudeCodePlus.loadRestoredTabs, which loads background tabs, had them
     * refused at the third window start. If no frame has come within a second, the wait continues as it does for a
     * hidden page; a page that is drawn gets its two frames long before that.
     *
     * From 2.1.349 each frame is awaited through a function that is also given the panel's state and, after 3 s without
     * the frame, marks the open unseen; the next start discounts such an open only if the page was closed with a
     * pagehide in between. The one-second limit here ends the wait before that mark is set, so counting the open
     * finished does not depend on how the page was closed. Cancelling that function's wait also stops its 3 s count.
     */
    name: 'open counted finished without frames',
    group: 'health',
    shapes: [
      {
        note: '2.1.349 and later: each frame is awaited through a function given the panel state',
        re: /function ([\w$]+)\(([\w$]+),([\w$]+)\)\{let ([\w$]+),([\w$]+),([\w$]+)=\(\)=>\{\4=void 0,\5=setTimeout\(\3,([\w$]+)\)\};if\(document\.visibilityState==="hidden"\)\6\(\);else \4=([\w$]+)\(\2,\(\)=>\{\4=\8\(\2,\6\)\}\);return\(\)=>\{\4\?\.\(\),clearTimeout\(\5\)\}\}/g,
        to: (m, fn, state, done, frame, timer, go, ms, frameOf) => `function ${fn}(${state},${done}){let ${frame},${timer},ccpNoFrame,${go}=()=>{clearTimeout(ccpNoFrame),${frame}=void 0,`
          + `${timer}=setTimeout(${done},${ms})};if(document.visibilityState==="hidden")${go}();else ${frame}=${frameOf}(${state},()=>{${frame}=${frameOf}(${state},${go})}),`
          + `ccpNoFrame=setTimeout(()=>{${frame}?.();${go}()},1000);`
          + `return()=>{${frame}?.(),clearTimeout(${timer}),clearTimeout(ccpNoFrame)}}`,
      },
      {
        note: 'through 2.1.348: the frames are requested in place',
        re: /function ([\w$]+)\(([\w$]+)\)\{let ([\w$]+),([\w$]+),([\w$]+)=\(\)=>\{\3=void 0,\4=setTimeout\(\2,([\w$]+)\)\};if\(document\.visibilityState==="hidden"\)\5\(\);else \3=requestAnimationFrame\(\(\)=>\{\3=requestAnimationFrame\(\5\)\}\);return\(\)=>\{if\(\3!==void 0\)cancelAnimationFrame\(\3\);clearTimeout\(\4\)\}\}/g,
        to: (m, fn, done, frame, timer, go, ms) => `function ${fn}(${done}){let ${frame},${timer},ccpNoFrame,${go}=()=>{clearTimeout(ccpNoFrame),${frame}=void 0,`
          + `${timer}=setTimeout(${done},${ms})};if(document.visibilityState==="hidden")${go}();else ${frame}=requestAnimationFrame(()=>{${frame}=requestAnimationFrame(${go})}),`
          + `ccpNoFrame=setTimeout(()=>{if(${frame}!==void 0)cancelAnimationFrame(${frame});${go}()},1000);`
          + `return()=>{if(${frame}!==void 0)cancelAnimationFrame(${frame});clearTimeout(${timer});clearTimeout(ccpNoFrame)}}`,
      },
    ],
  },
];

/* Hash every shape of every edit; a multi-shape edit has no top-level pattern or replacement, so a change to one of its
   shapes would otherwise go unnoticed. */
const MARK = MARK_PREFIX + 'v' + VERSION + '-' + crypto.createHash('sha256')
  .update(PRELUDE).update('\n').update(SCRIPT_BODY).update('\n')
  .update(EDITS.map((e) => [e.name, ...shapesOf(e).map((s) => [String(s.re), String(s.to), s.note || ''].join('\0'))]
    .join('\0')).join('\n'))
  .digest('hex').slice(0, 12) + ' */';

const SCRIPT = ['', MARK, SCRIPT_BODY, ''].join('\n');
/* How much of a file's end status() reads first: patchSource ends the file with SCRIPT, which starts with the mark. */
const TAIL_BYTES = Buffer.byteLength(SCRIPT) + 4096;


/* The panel loads this file as a module, and from 2.1.331 it reads import.meta, which only a module may. The file has
   no import or export statement, so it is parsed as a script with an object in place of import.meta. Throws when it
   does not parse. */
function parseScript(text, filename) {
  new vm.Script(text.replace(/\bimport\.meta\b/g, '({url:""})'), { filename });
}

/*
 * Pure transform. Returns { out, chosen, stopped } or { error }. A group whose edit does not fit is left out with the
 * groups that need it (src/edit-groups.js), and the file names them in a line just before the page script.
 */
function patchSource(src) {
  if (src.includes(ANY_MARK) || src.includes(EARLIER_ANY_MARK)) return { error: 'the source to patch already carries a panel patch' };
  const r = applyGroups(src, groups.withForced(EDITS), groups.GROUPS, 'Claude Code');
  if (r.error) return { error: r.error };
  const stopped = r.stopped.map((s) => s.name).filter((n) => groups.groupsIn(EDITS).includes(n));
  const out = PRELUDE + '\n' + r.out + '\n' + groups.stoppedLine(stopped) + SCRIPT;
  try { parseScript(out, 'index.js'); }
  catch (err) { return { error: `patched code does not parse: ${err.message}` }; }
  return { out, chosen: r.chosen, stopped: r.stopped.filter((s) => stopped.includes(s.name)) };
}

function webviewFile(claudeExtensionPath) { return path.join(claudeExtensionPath, 'webview', 'index.js'); }
function liveFiles(claudeExtensionPath) {
  const dir = path.join(claudeExtensionPath, 'webview');
  return { css: path.join(dir, LIVE_CSS), rev: path.join(dir, LIVE_REV) };
}

/*
 * Replacing the panel's bundle while a window starts looks like the cause of a panel that takes minutes to open, but it
 * is not. The rename gives a reader the whole old file or the whole new one, but cannot help a reader that has already
 * begun reading the old one, and the editor's service worker, which reads the panel's bundle for the webview iframe, can
 * be such a reader. It and this write both start with the window, so a window opened with the patch out of date
 * replaces the file as the panel reads it. Yet a restart that has to rewrite the bundle during startup opens the panel
 * as quickly as one that writes nothing.
 */
/* Every window writes these files, so each write has a temporary name of its own (src/files.js), carrying this tag. A
   rename that fails is tried once more from scratch. */
const TMP_TAG = '.claude-code-plus-webview';
function writeAtomic(file, text) {
  files.writeAtomic(file, text, undefined, { tag: TMP_TAG, tries: 2 });
}

/*
 * The revision image carries two counters: width for the live stylesheet, height for the efforts. Different code in
 * different windows writes them, so each writer updates its own counter and copies the other from the file just before
 * writing; an earlier read could undo another window's update. One image lets the page see both with the request it
 * already makes every few seconds.
 */
function readRev(rev) {
  let text = '';
  try { text = fs.readFileSync(rev, 'utf8'); } catch (_) {}
  const num = (re) => Number((text.match(re) || [])[1]) || 0;
  return { w: num(/width="(\d+)"/), h: num(/height="(\d+)"/) };
}
/*
 * Counters that could not be moved, by image. The file the counter announces was written first, so the next write of the
 * same content finds nothing to do, and without this the panel would never load it. Windows refuses to rename over a
 * file another process holds open, and the panel fetches this image every few seconds.
 */
const owedRev = new Map();
/** Moves one of the two counters, `w` or `h`, plus any move a failed write still owes; the other counter is left as
    it is. */
function bumpRev(rev, which) {
  const owed = new Set(owedRev.get(rev) || []);
  if (which) owed.add(which);
  const r = readRev(rev);
  const next = (n) => (n % 60000) + 1;
  const w = owed.has('w') ? next(r.w) : r.w || 1, h = owed.has('h') ? next(r.h) : r.h || 1;
  try {
    writeAtomic(rev, `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"></svg>`);
  } catch (e) {
    owedRev.set(rev, owed);
    throw e;
  }
  owedRev.delete(rev);
}

/* Each live stylesheet's text as this window last read it, kept under the file's statKey (src/rev-watch.js): every window
   calls writeLive every few seconds, and reading the file back each time only to find it unchanged is most of what a
   call costs.
   After a write of its own the text is read again once, since another window may have replaced the file between the
   rename and a stat. */
const liveRead = new Map();
function liveText(css) {
  let st;
  try { st = fs.statSync(css); } catch (_) { liveRead.delete(css); return null; }
  const key = statKey(st), hit = liveRead.get(css);
  if (key && hit && hit.key === key) return hit.text;
  let text;
  try { text = fs.readFileSync(css, 'utf8'); } catch (_) { liveRead.delete(css); return null; }
  if (key) liveRead.set(css, { key, text }); else liveRead.delete(css);
  return text;
}

/** Write the live settings. Bumps the revision only when the stylesheet actually changed. Returns true if changed. */
function writeLive(claudeExtensionPath, opts = {}) {
  const { css, rev } = liveFiles(claudeExtensionPath);
  if (!fs.existsSync(path.dirname(css))) return false;
  const next = liveCss(opts);
  const current = liveText(css);
  if (current === next && fs.existsSync(rev)) {
    if (!owedRev.has(rev)) return false;
    bumpRev(rev);
    return true;
  }
  /*
   * Leave alone what a newer build of this extension wrote.
   *
   * One VS Code window is one extension host, each with its own copy of this code loaded when it activated, and this
   * file belongs to the Claude Code install rather than to a window - so all of them write it. Installing an upgrade
   * therefore leaves older hosts running until every window has been reloaded, and without this rule the old and the
   * new one would put their own version back in turn, for as long as that took: the panel reloads the stylesheet
   * whenever it changes, so a setting would appear and disappear on a timer.
   *
   * It is the rule the patched bundles already follow - a marker carries a version, and an older patcher does not touch
   * what a newer one owns. The cost is that a setting changed in a window running the older build does not reach the
   * panel until that window is reloaded.
   *
   * Yielding is conditional on that newer build still being installed, because a version number can also go down: a
   * build that was packaged and installed, then withdrawn in favour of a lower number, leaves its stamp behind with no
   * host anywhere that could rewrite the file. Every host then reads a version above its own and backs off, and the
   * stylesheet is frozen for good - the panel keeps whatever was in it, and nothing reports an error. When the registry
   * cannot be read there is no way to tell a withdrawn build from a running one, and yielding is the safer of the two.
   */
  const there = (VERSION_LINE.exec(current || '') || [])[1];
  if (there && OURS && older(OURS, there)
      && installedHere(path.dirname(claudeExtensionPath), there) !== false) return false;
  liveRead.delete(css);
  writeAtomic(css, next);
  // The width carries the revision: the page polls this image and reloads the stylesheet when it changes.
  bumpRev(rev, 'w');
  return true;
}

/** Write one conversation's efforts, and move the height of the revision image when they changed. Returns true then. */
function writeEffort(claudeExtensionPath, session, text) {
  if (!/^[0-9a-f-]{36}$/i.test(String(session || '')) || typeof text !== 'string') return false;
  const dir = path.join(claudeExtensionPath, 'webview');
  if (!fs.existsSync(dir)) return false;
  const file = path.join(dir, EFFORT_PREFIX + session + '.css');
  let current = null;
  try { current = fs.readFileSync(file, 'utf8'); } catch (_) {}
  const { rev } = liveFiles(claudeExtensionPath);
  if (current === text) {
    if (!owedRev.has(rev)) return false;
    bumpRev(rev);
    return true;
  }
  writeAtomic(file, text);
  bumpRev(rev, 'h');
  return true;
}

/** Remove the efforts of every conversation `keep` does not name. Returns how many went. */
function pruneEfforts(claudeExtensionPath, keep) {
  const dir = path.join(claudeExtensionPath, 'webview');
  let names = [];
  try { names = fs.readdirSync(dir); } catch (_) { return 0; }
  let gone = 0;
  for (const n of names) {
    const m = EFFORT_FILE.exec(n);
    if (!m || (keep && keep.has(m[1]))) continue;
    try { fs.unlinkSync(path.join(dir, n)); gone++; } catch (_) { /* gone meanwhile */ }
  }
  return gone;
}

function dropEarlierLive(claudeExtensionPath) {
  const dir = path.join(claudeExtensionPath, 'webview');
  let names = [];
  try { names = fs.readdirSync(dir); } catch (_) { return; }
  for (const n of names) if (EARLIER_LIVE.test(n)) { try { fs.unlinkSync(path.join(dir, n)); } catch (_) { /* gone meanwhile */ } }
}
/* Returns whether a backup under `suffix` is there afterwards. */
function carryBackup(file, earlierSuffix, suffix, write) {
  if (fs.existsSync(file + suffix) || !fs.existsSync(file + earlierSuffix)) return fs.existsSync(file + suffix);
  try { write(file + suffix, fs.readFileSync(file + earlierSuffix, 'utf8')); } catch (_) { /* patchTarget then finds no backup and says so */ }
  return fs.existsSync(file + suffix);
}
const dropEarlierBackup = (file, earlierSuffix) => { try { fs.unlinkSync(file + earlierSuffix); } catch (_) {} };

/* A write that fails on a full disk can leave the backup empty or truncated. Moving that over the bundle would break
   Claude Code, so a backup has to parse before it is put back. */
function wholeScript(text, filename) {
  if (!text) return false;
  try { parseScript(text, filename); return true; } catch (_) { return false; }
}

const target = patchTarget({
  file: webviewFile, mark: MARK, anyMark: [ANY_MARK, EARLIER_ANY_MARK], backupSuffix: BACKUP_SUFFIX, tmpTag: TMP_TAG, tries: 2,
  transform: patchSource,
  quickPatched: (dir, file) => filePart.tail(file, TAIL_BYTES).includes(MARK),
  usableBackup: (text) => wholeScript(text, 'index.js'),
  /* The live files go whether or not there is a backup to put back. */
  beforeRestore: (claudeExtensionPath) => {
    const { css, rev } = liveFiles(claudeExtensionPath);
    for (const f of [css, rev]) { try { fs.unlinkSync(f); } catch (_) {} }
    pruneEfforts(claudeExtensionPath, null);
    dropEarlierLive(claudeExtensionPath);
  },
  say: {
    missing: (file) => `Claude Code webview not found at ${file}`,
    noBackup: 'an older patch is present but its backup is missing; reinstall Claude Code',
    markedBackup: 'an older patch is present and its backup carries one too; reinstall Claude Code',
    badBackup: 'backup is empty or cut off; not restored',
  },
});

/* The groups left out of this install's panel patch. */
function stoppedOf(claudeExtensionPath) {
  try { return groups.stoppedIn(filePart.tail(webviewFile(claudeExtensionPath), TAIL_BYTES)); } catch (_) { return []; }
}

/*
 * Apply (or upgrade) the patch and, once it is in, write the live settings, with the groups stopped here and those
 * `opts.stopped` names from the install's other files. Returns { changed, liveChanged, current, message, stopped }.
 */
function apply(claudeExtensionPath, opts = {}) {
  carryBackup(webviewFile(claudeExtensionPath), EARLIER_BACKUP_SUFFIX, BACKUP_SUFFIX, writeAtomic);
  const r = target.apply(claudeExtensionPath);
  if (r.current) dropEarlierLive(claudeExtensionPath);
  const own = r.current ? stoppedOf(claudeExtensionPath) : [];
  const live = r.current ? writeLive(claudeExtensionPath, Object.assign({}, opts, { stopped: own.concat(opts.stopped || []) })) : false;
  return { ...r, liveChanged: live, stopped: own };
}

function restore(claudeExtensionPath) {
  const file = webviewFile(claudeExtensionPath);
  /* The earlier backup is deleted only after its copy has been restored: if the copy failed, the earlier backup is the
     only original left. */
  const carried = carryBackup(file, EARLIER_BACKUP_SUFFIX, BACKUP_SUFFIX, writeAtomic);
  const r = target.restore(claudeExtensionPath);
  if (carried && !fs.existsSync(file + BACKUP_SUFFIX)) dropEarlierBackup(file, EARLIER_BACKUP_SUFFIX);
  return r;
}

/** Every Claude Code install under an extensions directory: the active version plus any siblings left behind. */
function findInstalls(extensionsDir) {
  let names = [];
  try { names = fs.readdirSync(extensionsDir); } catch (_) { return []; }
  return names.filter((n) => n.toLowerCase().startsWith('anthropic.claude-code-')).map((n) => path.join(extensionsDir, n));
}

module.exports = {
  SWITCHES,
  id: 'anthropic.claude-code', name: 'Claude Code panel',
  VERSION, MARK, ANY_MARK, EARLIER_ANY_MARK, BACKUP_SUFFIX, EDITS, PRELUDE, SCRIPT, TITLE_MARKS, WAITS_LEFT,
  safeColor, patchSource, status: target.status, apply, stoppedOf, restore, wholeScript, findInstalls, webviewFile, targetFile: webviewFile,
  writeLive, liveCss, liveFiles, readRev, LIVE_REV, LIVE_CSS, FOLD_LINES_SETTING, FOLD_LINES, FOLD_LINES_MIN, FOLD_LINES_MAX, foldLinesOf,
  writeEffort, pruneEfforts, EFFORT_PREFIX, carryBackup, dropEarlierBackup, EARLIER_BACKUP_SUFFIX,
};
