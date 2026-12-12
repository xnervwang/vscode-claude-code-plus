// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/**
 * Second patch target: the Claude Code extension host bundle.
 *
 * The host already parses each session's createdAt out of the transcript head, but the object it
 * posts to the webview drops that field, so the session list has no way to show when a session was
 * started. This adapter adds the one field back.
 *
 * Same discipline as the webview patcher: the edit must match exactly once, the result must parse,
 * the untouched original is saved next to the file first, and the replacement is atomic (the steps
 * every patch target shares, src/patch-target.js). A build whose shape does not match is left alone
 * with a warning rather than patched on a guess.
 *
 * The host bundle is far riskier to patch than the webview: a broken file means the extension fails
 * to activate. Hence a single, minimal edit and a separate marker and backup, so a failure here
 * cannot disturb the webview patch.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const { applyGroups, shapesOf } = require('./edits');
const groups = require('./edit-groups');
const { writeAtomic } = require('./files');
const { patchTarget } = require('./patch-target');
const filePart = require('./file-part');

const VERSION = 25;
const ANY_MARK = '/* CLAUDE-CODE-PLUS-HOST v';
/* The mark's prefix in releases up to 1.32.1, read for the same reasons as EARLIER_ANY_MARK in src/webview.js. */
const EARLIER_ANY_MARK = '/* CLAUDE-CODE-EXTRAS-HOST v';
const BACKUP_SUFFIX = '.claude-code-plus-host.bak';
const TMP_SUFFIX = '.claude-code-plus-host.tmp';
/* The backup's suffix in releases up to 1.32.1; see EARLIER_BACKUP_SUFFIX in src/webview.js. */
const EARLIER_BACKUP_SUFFIX = '.claude-code-extras-host.bak';

/* The script that reports a panel whose bundle does not arrive (src/panel-load-watch.js says why it has to be in the
   HTML). It goes into the host bundle as a JSON string, so nothing in it is read as template syntax; the one thing that
   could still break out is the end of a script element. */
const LOAD_WATCH = fs.readFileSync(path.join(__dirname, 'panel-load-watch.js'), 'utf8');
if (/<\/script/i.test(LOAD_WATCH)) throw new Error('panel-load-watch.js must not contain a closing script tag');
/* The panel's time zone, sent to the host so the work plan's tree can show the reader's local time
   (src/panel-tz.js says why). Not behind any setting: without it the tree's times are in the remote machine's zone. */
const PANEL_TZ = fs.readFileSync(path.join(__dirname, 'panel-tz.js'), 'utf8');
if (/<\/script/i.test(PANEL_TZ)) throw new Error('panel-tz.js must not contain a closing script tag');
/* Read by the host at the moment a panel's HTML is built, so the setting reaches every panel opened after it changes.
   Unset counts as on: a panel restored before this extension has activated still gets the watch. */
const LOAD_WATCH_OFF = '__ccpNoLoadWatch';
/* Read the same way: true while Agent Plus, rather than Claude Code, shows the notices of waits (src/waiting-for.js),
   so that a panel opened during that time knows it from the start (src/page/95-wait-notices.js). */
const WAITS_LEFT_ON = '__ccpWaitsAnnounced';
/* The same for the notice of a message held for review (src/waiting-for.js leftHeldToAgentPlus). */
const HELD_LEFT_ON = '__ccpHeldAnnounced';
/* Whether a model picked in a panel is applied to its conversation alone (src/model-memory.js). Asked on each pick, so
   turning claudeCodePlus.rememberModelPerConversation off takes effect at once; when the hook is missing or throws, the
   pick is written to the settings file. */
const MODEL_HERE = '(()=>{try{return typeof globalThis.__ccpModelHere==="function"&&globalThis.__ccpModelHere()===!0}catch(e){return!1}})()';
/* The same for an effort level picked in a panel (src/effort-memory.js, claudeCodePlus.rememberEffortPerConversation). */
const EFFORT_HERE = '(()=>{try{return typeof globalThis.__ccpEffortHere==="function"&&globalThis.__ccpEffortHere()===!0}catch(e){return!1}})()';

/* The third argument the edit "an effort picked stays in its conversation" gives writeUserSettingsAndPush. It is never
   true for localSettings, which Claude Code refuses together with it. */
const effortOnly = (settings, flags, scope) => `${flags}||(${scope}!=="localSettings"&&typeof ${settings}.effortLevel==="string"`
  + `&&Object.keys(${settings}).every((ccpK)=>ccpK==="effortLevel"||ccpK==="ultracode")&&${EFFORT_HERE})`;

/* Sidebar branch of Claude Code's open command for "a sidebar open that the new sidebar missed is asked again". `leave`
   and `undo` contain the build's steps unchanged. */
const askedAgain = (r, pend, c, sid, prompt, leave, api, cmd, err, undo = '') => `if(${r}.target==="sidebar"){let ${pend}=${c}.activateInSidebar(${sid},${prompt});${c}.ccpSidebarAsk=${pend};`
  + `try{${leave}await ${api}.commands.executeCommand(${cmd})}catch(${err}){throw ${undo}${c}.clearPendingSidebarActivation(${pend}),${err}}`
  + `if(${sid})setTimeout(()=>{try{if(${c}.ccpSidebarAsk===${pend}&&${c}.sidebarComms&&${c}.sidebarChatShows?.()!==${sid})${c}.activateInSidebar(${sid},${prompt})}catch(ccpE){}},4000);`
  + 'return}';

/* The loop of the edit "session states reach this extension", which hands this extension the open conversations'
   states before it sends them to every panel. Its last argument, `ids`, depends on the panel and is left inside it. */
const statesReach = (c, args, side, ids) => 'let ccpF=globalThis.__ccpWithBackground,ccpBg=(ccpA)=>{try{if(typeof ccpF==="function")'
  + 'ccpA[0]=ccpF(ccpA[0])}catch(ccpE){}return ccpA},ccpArgs=null;'
  + `{let ${c};try{ccpArgs=ccpBg([${args}])}catch(ccpE){}}`
  + 'if(ccpArgs)(()=>{try{globalThis.__ccpStatesHook&&globalThis.__ccpStatesHook(...ccpArgs)}catch(ccpE){}})();'
  + `for(let ${c} of this.allComms){let ccpOwn=[${args}];ccpOwn[0]=ccpArgs?ccpArgs[0]:ccpBg(ccpOwn)[0];`
  + `${c}.sendSessionStates(...ccpOwn,${c}===${side}?void 0:${ids})}`;
/* In the new look only the session list gets the states and unread marks of archived conversations, so this extension
   is handed the session list's arguments (`list`). `rest`, the arguments after the first five, is worked out for each
   panel inside the loop. */
const statesEach = (c, list, args, rest) => 'let ccpF=globalThis.__ccpWithBackground,ccpBg=(ccpA)=>{try{if(typeof ccpF==="function")'
  + 'ccpA[0]=ccpF(ccpA[0])}catch(ccpE){}return ccpA},ccpArgs=null;'
  + `{let ${c}=${list};try{ccpArgs=ccpBg([${args}])}catch(ccpE){}}`
  + 'if(ccpArgs)(()=>{try{globalThis.__ccpStatesHook&&globalThis.__ccpStatesHook(...ccpArgs)}catch(ccpE){}})();'
  + `for(let ${c} of this.allComms)${c}.sendSessionStates(...ccpBg([${args}]),${rest})`;

const EDITS = [
  {
    name: 'session list transport',
    group: 'session-list',
    re: /return\{id:([\w$]+)\.sessionId,archived:/g,
    to: (m, u) => `return{id:${u}.sessionId,createdAt:${u}.createdAt,archived:`,
  },
  /*
   * From 2.1.339 Claude Code attaches the active tab of a custom editor or a notebook to a message as the open file,
   * whatever its URI, and skips only its own schemes. A custom editor that shows something else, such as another
   * extension's conversation in a tab, then reaches the model as a file that does not exist. The patch
   * keeps the URI only when its scheme has a file system or it is untitled. Builds through 2.1.337 never attach these
   * tabs. Placed before the edit of activeSessionId, which the older shape anchors on.
   */
  {
    name: 'only a file is attached as the open file',
    group: 'open-file',
    shapes: [
      {
        note: '2.1.339 and later: the active custom editor or notebook tab is attached as the open file',
        re: /function ([\w$]+)\(([\w$]+)\)\{let ([\w$]+)=\2\?\.input,([\w$]+)=\3 instanceof ([\w$]+)\.TabInputNotebook\|\|\3 instanceof \5\.TabInputCustom\?\3\.uri:\3 instanceof \5\.TabInputNotebookDiff\?\3\.modified:void 0;return \4&&!([\w$]+)\(\4\.scheme\)\?\4:void 0\}/g,
        to: (m, fn, tab, input, uri, vs, own) => `function ${fn}(${tab}){let ${input}=${tab}?.input,${uri}=${input} instanceof ${vs}.TabInputNotebook`
          + `||${input} instanceof ${vs}.TabInputCustom?${input}.uri:${input} instanceof ${vs}.TabInputNotebookDiff?${input}.modified:void 0;`
          + `return ${uri}&&!${own}(${uri}.scheme)&&(()=>{try{return ${uri}.scheme==="untitled"`
          + `||${vs}.workspace.fs.isWritableFileSystem(${uri}.scheme)!==void 0}catch(ccpE){return!0}})()?${uri}:void 0}`,
      },
      {
        note: 'through 2.1.337: only text editors are attached as the open file',
        re: /;activeSessionId;/g,
        to: (m) => m,
      },
    ],
  },
  /*
   * Which conversation is in front of the reader.
   *
   * Nothing outside this bundle can answer that. Every conversation opens with one view type and one starting title, so
   * the tabs cannot be told apart by kind, and the lock files name a window's folders but no session. The host does
   * know: it keeps the active session in a field of its own. So the field is what this reads, and it reaches this
   * extension through a global the two share - both run in one extension host process.
   *
   * The field's declaration becomes a pair of accessors, which is one edit that catches every write to it. Hooking a
   * single place that happens to use the value would catch one moment out of eleven, and the moment a conversation is
   * switched to need not be that one.
   *
   * The alternative considered and dropped: read the title off the focused tab and match it against a plan. That joins
   * on text written for people to look at, which drifts, collides between conversations and lags behind a rename, and
   * it needs a fallback for each of those. This is an id or nothing.
   */
  {
    name: 'active conversation id',
    group: 'host-core',
    re: /;activeSessionId;/g,
    to: () => ';_ccpChat;get activeSessionId(){return this._ccpChat}'
      + 'set activeSessionId(v){this._ccpChat=v;globalThis.__ccpActiveChat=v;'
      + 'try{globalThis.__ccpChatHook&&globalThis.__ccpChatHook(v)}catch(e){}}',
  },
  /*
   * The panel load watch, in the head just ahead of the panel's stylesheet.
   *
   * Anchored on the stylesheet link and the policy before it, which is where the nonce comes from: the panel's policy
   * runs no script without it. Ahead of the stylesheet because a script after one waits for it, and the stylesheet's
   * request is one of those the watch is there to see stuck.
   */
  {
    name: 'panel load watch',
    group: 'notices',
    re: /(script-src 'nonce-\$\{([\w$]+)\}';[\s\S]{0,600}?)(<link href="\$\{[\w$]+\}" rel="stylesheet">)/g,
    to: (m, before, nonce, link) => before
      + '${\'<script nonce="\'+' + nonce + '+\'">\'+' + JSON.stringify(PANEL_TZ) + '+\'</script>\'}'
      + '${globalThis.' + LOAD_WATCH_OFF + '?"":\'<script nonce="\'+' + nonce + '+\'">\'+'
      + JSON.stringify(LOAD_WATCH) + '+\'</script>\'}'
      + '${globalThis.' + WAITS_LEFT_ON + '===true?\'<script nonce="\'+' + nonce + '+\'">window.__ccpWaitsQuiet=true</script>\':""}'
      + '${globalThis.' + HELD_LEFT_ON + '===true?\'<script nonce="\'+' + nonce + '+\'">window.__ccpHeldQuiet=true</script>\':""}'
      + link,
  },
  /*
   * Messages from a panel meant for this extension: the panel's time zone, whether an answer from the Conversations
   * tab was sent (src/page/91-answer.js), the info box asking for its conversation's process id
   * (src/page/80-session-info.js), the panel's page getting focus (src/page/92-focus.js), the page saying it is still
   * there (src/page/99-sweep.js, for src/duplicates.js), a conversation link clicked and a panel asking for the
   * conversations it can link (src/page/93-steward-links.js and 95-conversation-links.js, for
   * src/conversation-links.js), a request for the revisions of the files beside the panel (src/page/05-page-setup.js,
   * for extension.js), a request for a plan summary and a click on anything in a plan bar or its hover list
   * (src/page/96-plan-bar.js, for src/plan-bar.js), a reply's figures to keep and a request for those kept for a
   * conversation (src/page/77-kept-figures.js, for src/reply-figures.js), a request for the model kept for a
   * conversation and a model to keep for it (src/page/96-model-memory.js, for src/model-memory.js), the same for an effort
   * level (src/page/96-effort-memory.js, for src/effort-memory.js), a click on Stop in
   * the agent map with what it stops (src/page/82-scheduled-tasks.js, for src/map-stop.js), a request for a
   * conversation's agent map lists (the same fragment, for src/live-data.js), and the state a panel reports for its
   * conversation: whether a turn runs, and what the conversation waits for (src/webview.js, for src/activity.js and
   * src/waiting-for.js).
   *
   * Every message a panel sends passes through the one function that logs it, before anything decides what the message
   * is, and Claude Code itself ignores all of these types. A global is how each reaches this extension - both run in one
   * extension host process, the same way the active conversation does.
   */
  {
    name: 'panel messages',
    group: 'host-core',
    re: /function ([\w$]+)\(([\w$]+),([\w$]+)\)\{(let [\w$]+=`Received message from webview: )/g,
    to: (m, fn, log, msg, rest) => `function ${fn}(${log},${msg}){try{if(${msg}&&${msg}.type==="ccp_client_tz"`
      + `&&typeof ${msg}.timeZone==="string"){globalThis.__ccpClientTimeZone=${msg}.timeZone;`
      + `globalThis.__ccpTzHook&&globalThis.__ccpTzHook(${msg}.timeZone)}`
      + `else if(${msg}&&${msg}.type==="ccp_answer_result"&&typeof ${msg}.id==="string"){`
      + `globalThis.__ccpAnswerHook&&globalThis.__ccpAnswerHook(${msg}.id,${msg}.sent===true,typeof ${msg}.reason==="string"?${msg}.reason:"",`
      + `typeof ${msg}.detail==="string"?${msg}.detail:"")}`
      + `else if(${msg}&&${msg}.type==="ccp_submit_result"&&typeof ${msg}.id==="string"){`
      + `globalThis.__ccpSubmitHook&&globalThis.__ccpSubmitHook(${msg}.id,${msg}.sent===true,typeof ${msg}.reason==="string"?${msg}.reason:"",`
      + `typeof ${msg}.sessionId==="string"?${msg}.sessionId:"")}`
      + `else if(${msg}&&${msg}.type==="ccp_process_ask"&&typeof ${msg}.sessionId==="string"){`
      + `globalThis.__ccpProcessHook&&globalThis.__ccpProcessHook(${msg}.sessionId)}`
      + `else if(${msg}&&${msg}.type==="ccp_page_focus"&&typeof ${msg}.sessionId==="string"){`
      + `globalThis.__ccpFocusHook&&globalThis.__ccpFocusHook(${msg}.sessionId)}`
      + `else if(${msg}&&${msg}.type==="ccp_open_session"&&typeof ${msg}.sessionId==="string"){`
      + `globalThis.__ccpOpenSessionHook&&globalThis.__ccpOpenSessionHook(${msg}.sessionId)}`
      + `else if(${msg}&&${msg}.type==="ccp_open_conversation"&&typeof ${msg}.sessionId==="string"&&typeof ${msg}.sourceId==="string"){`
      + `globalThis.__ccpOpenConversationHook&&globalThis.__ccpOpenConversationHook(${msg}.sourceId,${msg}.sessionId)}`
      + `else if(${msg}&&${msg}.type==="ccp_conversations_ask"){globalThis.__ccpConversationsAskHook&&globalThis.__ccpConversationsAskHook()}`
      + `else if(${msg}&&${msg}.type==="ccp_style_rev_ask"){globalThis.__ccpStyleRevAskHook&&globalThis.__ccpStyleRevAskHook(`
      + `typeof ${msg}.sessionId==="string"?${msg}.sessionId:"")}`
      + `else if(${msg}&&${msg}.type==="ccp_plan_bar_ask"&&typeof ${msg}.sessionId==="string"){globalThis.__ccpPlanAskHook&&globalThis.__ccpPlanAskHook(${msg}.sessionId)}`
      + `else if(${msg}&&${msg}.type==="ccp_plan_bar_open"&&typeof ${msg}.sessionId==="string"){`
      + `globalThis.__ccpPlanOpenHook&&globalThis.__ccpPlanOpenHook(${msg}.sessionId,`
      + `${msg}.part==="answer"||${msg}.part==="supervisor"||${msg}.part==="managed"||${msg}.part==="conversation"?${msg}.part:"plan",`
      + `{row:typeof ${msg}.row==="string"?${msg}.row.slice(0,64):"",sourceId:typeof ${msg}.toSourceId==="string"?${msg}.toSourceId.slice(0,200):"",`
      + `sessionId:typeof ${msg}.toSessionId==="string"?${msg}.toSessionId.slice(0,200):""})}`
      + `else if(${msg}&&${msg}.type==="ccp_image"&&typeof ${msg}.id==="string"&&typeof ${msg}.src==="string"&&typeof ${msg}.sessionId==="string"){`
      + `globalThis.__ccpImageHook&&globalThis.__ccpImageHook(${msg}.sessionId,${msg}.id,${msg}.src)}`
      + `else if(${msg}&&${msg}.type==="ccp_model_ask"&&typeof ${msg}.sessionId==="string"){`
      + `globalThis.__ccpModelAskHook&&globalThis.__ccpModelAskHook(${msg}.sessionId)}`
      + `else if(${msg}&&${msg}.type==="ccp_model_keep"&&typeof ${msg}.sessionId==="string"&&typeof ${msg}.model==="string"){`
      + `globalThis.__ccpModelKeepHook&&globalThis.__ccpModelKeepHook(${msg}.sessionId,${msg}.model)}`
      + `else if(${msg}&&${msg}.type==="ccp_effort_ask"&&typeof ${msg}.sessionId==="string"){`
      + `globalThis.__ccpEffortAskHook&&globalThis.__ccpEffortAskHook(${msg}.sessionId)}`
      + `else if(${msg}&&${msg}.type==="ccp_effort_keep"&&typeof ${msg}.sessionId==="string"&&typeof ${msg}.effort==="string"){`
      + `globalThis.__ccpEffortKeepHook&&globalThis.__ccpEffortKeepHook(${msg}.sessionId,${msg}.effort)}`
      + `else if(${msg}&&${msg}.type==="ccp_model_state"&&typeof ${msg}.sessionId==="string"){`
      + `globalThis.__ccpModelStateHook&&globalThis.__ccpModelStateHook(${msg}.sessionId,${msg})}`
      + `else if(${msg}&&${msg}.type==="ccp_model_set_done"&&typeof ${msg}.id==="string"){`
      + `globalThis.__ccpModelSetDoneHook&&globalThis.__ccpModelSetDoneHook(${msg})}`
      + `else if(${msg}&&${msg}.type==="ccp_figures_keep"&&typeof ${msg}.sessionId==="string"&&Array.isArray(${msg}.replies)){`
      + `globalThis.__ccpFiguresKeepHook&&globalThis.__ccpFiguresKeepHook(${msg}.sessionId,${msg}.replies)}`
      + `else if(${msg}&&${msg}.type==="ccp_figures_ask"&&typeof ${msg}.sessionId==="string"){`
      + `globalThis.__ccpFiguresAskHook&&globalThis.__ccpFiguresAskHook(${msg}.sessionId)}`
      + `else if(${msg}&&${msg}.type==="ccp_turn_ask"&&typeof ${msg}.sessionId==="string"){`
      + `globalThis.__ccpTurnAskHook&&globalThis.__ccpTurnAskHook(${msg}.sessionId)}`
      + `else if(${msg}&&${msg}.type==="ccp_map_stop"&&typeof ${msg}.sessionId==="string"){globalThis.__ccpMapStopHook&&globalThis.__ccpMapStopHook(`
      + `${msg}.sessionId,{kind:${msg}.kind==="worker"||${msg}.kind==="background"?${msg}.kind:"",id:typeof ${msg}.id==="string"?${msg}.id.slice(0,64):"",`
      + `pid:Number.isSafeInteger(${msg}.pid)?${msg}.pid:0})}`
      + `else if(${msg}&&${msg}.type==="ccp_live_ask"&&typeof ${msg}.sessionId==="string"){globalThis.__ccpLiveAskHook&&globalThis.__ccpLiveAskHook(${msg}.sessionId)}`
      + `else if(${msg}&&${msg}.type==="ccp_alive"){globalThis.__ccpAliveHook&&globalThis.__ccpAliveHook()}`
      + `else if(${msg}&&${msg}.type==="request"&&${msg}.request&&${msg}.request.type==="update_session_state"`
      + `&&typeof ${msg}.request.sessionId==="string"){globalThis.__ccpTurnHook&&globalThis.__ccpTurnHook(${msg}.request.sessionId,`
      + `${msg}.request.ccpBusy,${msg}.request.ccpBg,${msg}.request.isFarewell===true,${msg}.request.ccpWait,${msg}.request.ccpQuiet===true)}}catch(e){}${rest}`,
  },
  /*
   * When a panel's script never arrives, the page shows Claude Code's "couldn't load" notice and reports the failure.
   * The report reaches this extension too, with the panel's webview, so that src/panel-rebuild.js can build the page
   * again. It goes ahead of Claude Code's own handling, which ignores any further failure report from a panel until it
   * has sent some other message.
   */
  {
    name: 'a panel that failed to load reaches this extension',
    group: 'health',
    re: /async receivePanelLoadFailure\(([\w$]+)\)\{try\{/g,
    to: (m, report) => `${m}try{globalThis.__ccpPanelFailedHook&&globalThis.__ccpPanelFailedHook(this.webview,${report})}catch(ccpE){}`,
  },
  /*
   * After the logging above, a panel's message goes on to Claude Code's switch over the message types it knows, whose
   * default case logs `Unknown message: [object Object]` - once for every message of this extension's page. They stop
   * just before that switch, once they have been logged: the chime's and the load watch's records are read back out of
   * that log line, and the panel's own checks that it is ready still see the message.
   *
   * From 2.1.336 each message is timed as it arrives, ahead of the queue, and a message for the CLI carries how long the
   * host was held up; the timer that measures it runs while messages keep coming. This extension's messages stop ahead
   * of the timing, so the page's own traffic does not keep that timer running. From 2.1.337 an interrupt or a closed
   * channel is looked at between the timing and the queue.
   */
  {
    name: 'panel messages of this extension stop before the switch',
    group: 'health',
    shapes: [
      {
        note: '2.1.337 and later: the message is timed, then looked at, then queued',
        re: /async fromClient\(([\w$]+)\)\{if\(([\w$]+)\(\1\),/g,
        to: (m, msg) => `async fromClient(${msg}){if(${msg}&&typeof ${msg}.type==="string"&&${msg}.type.startsWith("ccp_"))return;`
          + m.slice(`async fromClient(${msg}){`.length),
      },
      {
        note: '2.1.336 and later: each message is timed before it is queued',
        re: /async fromClient\(([\w$]+)\)\{([\w$]+)\(\1\),this\.fromClientStream\.enqueue\(\1\)\}/g,
        to: (m, msg, timed) => `async fromClient(${msg}){if(${msg}&&typeof ${msg}.type==="string"&&${msg}.type.startsWith("ccp_"))return;`
          + `${timed}(${msg}),this.fromClientStream.enqueue(${msg})}`,
      },
      {
        note: 'through 2.1.335: each message is queued as it comes',
        re: /async fromClient\(([\w$]+)\)\{this\.fromClientStream\.enqueue\(\1\)\}/g,
        to: (m, msg) => `async fromClient(${msg}){if(${msg}&&typeof ${msg}.type==="string"&&${msg}.type.startsWith("ccp_"))return;`
          + `this.fromClientStream.enqueue(${msg})}`,
      },
    ],
  },
  /*
   * Handled by __ccpOpenElsewhere in extension.js. A window lists the conversations filed under its own folders, and
   * one continued from another folder has an older copy under them, which this window would resume in a second process.
   */
  {
    name: 'session list open of a conversation another window shows',
    group: 'session-list',
    re: /else if\(([\w$]+)\.request\.type==="open_in_editor"\)\{if\(\1\.request\.sessionId!==void 0&&!([\w$]+)\(\1\.request\.sessionId\)\)return\{type:"open_in_editor_response"\};/g,
    to: (m, msg) => `${m}if(${msg}.request.sessionId!==void 0&&typeof globalThis.__ccpOpenElsewhere==="function"`
      + `&&await globalThis.__ccpOpenElsewhere(${msg}.request.sessionId))return{type:"open_in_editor_response"};`,
  },
  /*
   * Opening one is decided in one function: a programmatic open goes to the sidebar only when the preferred location is
   * the sidebar, and otherwise to a tab. One more request value, which Agent Plus's session list asks for through this
   * extension (src/claude-session-list.js), sends it to the sidebar whatever that setting says, unless the conversation
   * is already open in a tab, where it is shown. The setting is not touched, as with the
   * official programmatic opens.
   */
  {
    name: 'open in the sidebar on request',
    group: 'session-list',
    re: /if\(([\w$]+)\)return\{target:\1==="honor-preferred-location"&&([\w$]+)==="sidebar"&&!([\w$]+)\?"sidebar":"panel",/g,
    to: (m, how, where, open) => `if(${how})return{target:(${how}==="ccp-pin-to-sidebar"||${how}==="honor-preferred-location"&&${where}==="sidebar")&&!${open}?"sidebar":"panel",`,
  },
  /*
   * Claude Code hands the sidebar its conversation once the sidebar's page is ready. When the page is created by this
   * request, it can miss the conversation and start a new one (seen on macOS with Claude Code 2.1.327). So if the
   * sidebar shows another conversation a few seconds later, the conversation is sent to it once more, unless another
   * open to the sidebar came after it, such as a new conversation there.
   *
   * From 2.1.336, when the sidebar opens by itself at the first start it shows a stand-in page; the open replaces that
   * page with the chat page before focusing the sidebar, so the chat page is then created by the request too. From
   * 2.1.339 an open that fails also clears opensUnasked, which tells the sidebar what page to open with.
   */
  {
    name: 'a sidebar open that the new sidebar missed is asked again',
    group: 'session-list',
    shapes: [
      {
        note: '2.1.339 and later: a failed open also clears opensUnasked',
        re: /if\(([\w$]+)\.target==="sidebar"\)\{let ([\w$]+)=([\w$]+)\.activateInSidebar\(([\w$]+),([\w$]+)\);try\{(\3\.leaveStandIn\(\),)await ([\w$]+)\.commands\.executeCommand\(([^()]*)\)\}catch\(([\w$]+)\)\{throw (\3\.opensUnasked=void 0,)\3\.clearPendingSidebarActivation\(\2\),\9\}return\}/g,
        to: (m, r, pend, c, sid, prompt, leave, api, cmd, err, undo) => askedAgain(r, pend, c, sid, prompt, leave, api, cmd, err, undo),
      },
      {
        note: '2.1.336 and later: the sidebar leaves its stand-in page before it is focused',
        re: /if\(([\w$]+)\.target==="sidebar"\)\{let ([\w$]+)=([\w$]+)\.activateInSidebar\(([\w$]+),([\w$]+)\);try\{(\3\.leaveStandIn\(\),)await ([\w$]+)\.commands\.executeCommand\(([^()]*)\)\}catch\(([\w$]+)\)\{throw \3\.clearPendingSidebarActivation\(\2\),\9\}return\}/g,
        to: (m, r, pend, c, sid, prompt, leave, api, cmd, err) => askedAgain(r, pend, c, sid, prompt, leave, api, cmd, err),
      },
      {
        note: 'through 2.1.335: the sidebar is focused at once',
        re: /if\(([\w$]+)\.target==="sidebar"\)\{let ([\w$]+)=([\w$]+)\.activateInSidebar\(([\w$]+),([\w$]+)\);try\{await ([\w$]+)\.commands\.executeCommand\(([^()]*)\)\}catch\(([\w$]+)\)\{throw \3\.clearPendingSidebarActivation\(\2\),\8\}return\}/g,
        to: (m, r, pend, c, sid, prompt, api, cmd, err) => askedAgain(r, pend, c, sid, prompt, '', api, cmd, err),
      },
    ],
  },
  /*
   * Claude Code's record of the conversations in its tabs, as it reads it at start and before it drops the entries whose
   * tab is missing, and a way to ask which conversations are shown now - in a tab, a restored tab, the sidebar or another
   * window - and which of them are running in another window. This extension reopens the tabs VS Code did not bring back (src/droppedtabs.js). Also a way to tell every
   * panel that the conversations on disk changed, which makes the session list read them again, used after a delete.
   * And a way to hand an answer to the panel showing a conversation, in a tab or in the sidebar (deliverAnswer in src/claude-source.js): asked
   * without text, it only says whether this window has such a panel. The same lookup sends the info box its process id
   * (__ccpToPanel). And a way to have every tab pick its icon again (__ccpRefreshTabIcons). The host's own way to
   * mark a conversation as having a reply not read yet, which its session list and its clearing on view then treat
   * like its own marks (__ccpSetUnread), and whether a tab or the sidebar shows a conversation on screen now
   * (__ccpShownVisibly), the test Claude Code makes before it marks one (src/activity.js says when this extension
   * does). For a supervisor
   * (src/relay.js): renaming a conversation through the panel showing it, which tells its CLI too (__ccpRename), and a
   * message to every panel of this window (__ccpToAllPanels), which a new tab with no conversation yet can answer.
   * The two also come in a form that posts straight to the panel's webview (__ccpToPanelNow, __ccpToAllPanelsNow), for
   * the messages of that handshake. Claude Code's send() queues each panel's messages, and once the window's posts not
   * yet taken by their webviews pass a byte budget, each panel waits for its previous post to be taken before the next.
   * In a window in the background, whose webviews take posts about once a minute, a panel of a conversation that prints
   * a lot can then hold a message for many minutes. The direct post is made only when send() is that plain post of the
   * same envelope, which __ccpPostNow checks in send()'s source. From 2.1.340 send() splits a large message into
   * parts, and the page takes a whole message as well. Otherwise, or when the post throws, the message goes through send().
   * For Agent Plus's session list, read once when it starts for this project: Claude Code's list of archived conversations
   * and its groups for this window's first folder (__ccpOfficialLists), and a way to have the reopen shortcut's context key
   * worked out again (__ccpLastClosedAgain). __ccpTabRecord returns the record of the tabs as it stands, with the
   * conversations and titles of the panels, the sidebar's conversations and the label of a tab Claude Code is closing to
   * replace it. When a tab closes before it was ever shown, this extension finds from it which conversation the tab held
   * (src/closed-unshown.js).
   */
  {
    name: 'tab record at start',
    group: 'host-core',
    re: /this\.rememberedTabSessions=([\w$]+)\.getPanelTabSessions\?\.\(\)\?\?\[\],this\.reconcileRememberedTabSessions\(\)/g,
    to: (m, settings) => `this.rememberedTabSessions=${settings}.getPanelTabSessions?.()??[],`
      + 'globalThis.__ccpTabsAtStart=this.rememberedTabSessions.slice(),'
      + 'globalThis.__ccpSessionsShown=()=>[...this.sessionPanels.keys(),...this.reportableRememberedTabSessions().map((ccpR)=>ccpR.sessionId),'
      + '...this.liveElsewhereSessions.map((ccpL)=>ccpL.sessionId),...this.sidebarChatSessionIds()],'
      + 'globalThis.__ccpSessionsElsewhere=()=>this.liveElsewhereSessions.map((ccpL)=>ccpL.sessionId),'
      + 'globalThis.__ccpTabRecord=()=>({tabs:this.rememberedTabSessions.map((ccpR)=>({sessionId:ccpR.sessionId,title:ccpR.title})),'
      + 'panels:[...this.sessionPanels.keys()],panelTitles:Array.from(this.panelComms.keys(),(ccpP)=>ccpP.title),'
      + 'sidebar:this.sidebarChatSessionIds(),replacing:this.replacedTabLabel}),'
      + 'globalThis.__ccpSessionsChanged=()=>{for(let ccpC of this.allComms)try{ccpC.sendSessionStoreChanged()}catch(e){}},'
      + 'globalThis.__ccpSendSessionStates=()=>{try{this.broadcastSessionStates()}catch(e){}},'
      + 'globalThis.__ccpRefreshTabIcons=()=>{for(let ccpC of this.allComms)try{ccpC.refreshTabIcon()}catch(e){}},'
      + 'globalThis.__ccpSetUnread=(ccpId,ccpOn)=>this.setSessionUnread(ccpId,ccpOn===!0),'
      + 'globalThis.__ccpShownVisibly=(ccpId)=>{let ccpP=this.sessionPanels.get(ccpId);if(ccpP&&ccpP.visible)return!0;'
      + 'return this.sidebarComms!==void 0&&this.sidebarChatShows?.()===ccpId&&[...this.webviews].some((ccpV)=>ccpV.comms===this.sidebarComms&&ccpV.isVisible())},'
      + 'globalThis.__ccpAnswer=(ccpId,ccpText,ccpKey)=>{let ccpP=this.sessionPanels.get(ccpId),ccpC=ccpP?this.panelComms.get(ccpP):void 0;'
      + 'if(!ccpC&&this.sidebarComms&&this.sidebarChatShows?.()===ccpId)ccpC=this.sidebarComms;'
      + 'if(!ccpC)return!1;if(ccpText===void 0)return!0;'
      + 'ccpC.send({type:"ccp_answer",sessionId:ccpId,text:ccpText,id:ccpKey});return!0},'
      + 'globalThis.__ccpToPanel=(ccpId,ccpMsg)=>{let ccpP=this.sessionPanels.get(ccpId),ccpC=ccpP?this.panelComms.get(ccpP):void 0;'
      + 'if(!ccpC&&this.sidebarComms&&this.sidebarChatShows?.()===ccpId)ccpC=this.sidebarComms;'
      + 'if(!ccpC)return!1;ccpC.send(ccpMsg);return!0},'
      + 'globalThis.__ccpPostNow=(ccpC,ccpMsg)=>{let ccpW=ccpC.webview,ccpS=String(ccpC.send);'
      + 'if(ccpW&&typeof ccpW.postMessage==="function"&&(ccpS.includes(\'.postMessage({type:"from-extension",message:\')'
      + '||(ccpS.includes(\'.postMessage({type:"from-extension",...\')&&ccpS.includes(\'?{message:\'))))'
      + 'try{Promise.resolve(ccpW.postMessage({type:"from-extension",message:ccpMsg})).catch(()=>{});return!0}catch(e){}'
      + 'ccpC.send(ccpMsg);return!1},'
      + 'globalThis.__ccpToPanelNow=(ccpId,ccpMsg)=>{let ccpP=this.sessionPanels.get(ccpId),ccpC=ccpP?this.panelComms.get(ccpP):void 0;'
      + 'if(!ccpC&&this.sidebarComms&&this.sidebarChatShows?.()===ccpId)ccpC=this.sidebarComms;'
      + 'if(!ccpC)return!1;globalThis.__ccpPostNow(ccpC,ccpMsg);return!0},'
      + 'globalThis.__ccpToAllPanelsNow=(ccpMsg)=>{let ccpN=0;for(let ccpC of this.allComms)try{globalThis.__ccpPostNow(ccpC,ccpMsg),ccpN++}catch(e){}return ccpN},'
      + 'globalThis.__ccpRename=(ccpId,ccpTitle)=>{let ccpP=this.sessionPanels.get(ccpId),ccpC=ccpP?this.panelComms.get(ccpP):void 0;'
      + 'if(!ccpC&&this.sidebarComms&&this.sidebarChatShows?.()===ccpId)ccpC=this.sidebarComms;'
      + 'if(!ccpC||typeof ccpC.renameSession!=="function")return null;return ccpC.renameSession(ccpId,ccpTitle)},'
      + 'globalThis.__ccpToAllPanels=(ccpMsg)=>{let ccpN=0;for(let ccpC of this.allComms)try{ccpC.send(ccpMsg),ccpN++}catch(e){}return ccpN},'
      + `globalThis.__ccpOfficialLists=()=>{try{return{archived:[...(${settings}.getArchivedSessionIds?.()??[])],`
      + `groups:(${settings}.getSessionGroups?.()??[]).map((ccpG)=>({name:ccpG.name,sessionIds:[...ccpG.sessionIds]}))}}catch(e){return null}},`
      + 'globalThis.__ccpLastClosedAgain=()=>{try{this.updateLastClosedWasSessionContext()}catch(e){}},'
      + 'this.reconcileRememberedTabSessions()',
  },
  /*
   * The host sends the open conversations' states to every panel and to this extension as well: each one's state as the
   * host knows it and its replies not read yet, for the Conversations view. They come the moment something changes,
   * while `claude agents` runs every half minute. The states pass through this extension first, which may mark an
   * idle conversation running (__ccpWithBackground in extension.js). The message carries the dot this extension draws
   * for each conversation (ccpActivity, src/activity.js), for the agent map's own row.
   *
   * From 2.1.330 one argument depends on the panel it goes to (the session list gets one more open conversation), so
   * each panel's arguments are computed inside the loop. The extension is handed the ones a panel with no special case
   * gets, computed with the loop variable unset.
   *
   * From 2.1.336 the last argument, the conversations open in the sidebar, depends on the panel as well: a panel other
   * than the sidebar and the session list also hears of the conversations a tab left running when it switched to
   * another, unless it runs them itself. That argument therefore stays inside the loop, worked out for each panel, and
   * this extension is not handed it.
   *
   * From 2.1.339 the states (first argument) and unread marks (fourth argument) depend on the panel. The sidebar
   * gets the conversations a tab left running. The seventh argument names the conversation in front.
   */
  {
    name: 'session states reach this extension',
    group: 'states',
    shapes: [
      {
        note: '2.1.339 and later: each panel gets its own states and unread marks',
        re: /for\(let ([\w$]+) of this\.allComms\)\1\.sendSessionStates\((\1===([\w$]+)\?[^;]*?),(\1===[\w$]+\?[\w$]+:\1===[\w$]+\?[\w$]+:\[[^;]*?\],this\.[\w$]+)\)/g,
        to: (m, c, args, list, rest) => statesEach(c, list, args, rest),
      },
      {
        note: '2.1.336 and later: the sidebar\'s conversations sent to a panel depend on the panel',
        re: /for\(let ([\w$]+) of this\.allComms\)\1\.sendSessionStates\(([^;]*?),\1===([\w$]+)\?void 0:(\1===[\w$]+\?[\w$]+:\[[^;]*?\])\)/g,
        to: (m, c, args, side, ids) => statesReach(c, args, side, ids),
      },
      {
        note: 'through 2.1.335: every panel but the sidebar is sent the same sidebar conversations',
        re: /for\(let ([\w$]+) of this\.allComms\)\1\.sendSessionStates\(([^;]*?),\1===([\w$]+)\?void 0:([\w$]+)\)/g,
        to: (m, c, args, side, ids) => statesReach(c, args, side, ids),
      },
    ],
  },
  {
    // From 2.1.339 the message also says which conversation is in front, after the sidebar's conversations.
    name: 'session states message carries the dots',
    group: 'states',
    re: /sendSessionStates\(([\w$]+),([\w$]+),([\w$]+),([\w$]+),([\w$]+),([\w$]+)((?:,[\w$]+)?)\)\{let ([\w$]+)=\{type:"request",channelId:"",requestId:([\w$]+)\(\),request:\{type:"session_states_update",([^{}]*?),sidebarSessionIds:\6((?:,[\w$]+:[\w$]+)?)\}\}/g,
    to: (m, a, b, c, d, e, f, more, z, id, fields, after) => `sendSessionStates(${a},${b},${c},${d},${e},${f}${more}){let ${z}={type:"request",channelId:"",`
      + `requestId:${id}(),request:{type:"session_states_update",${fields},sidebarSessionIds:${f}${after},`
      + 'ccpActivity:(()=>{try{return typeof globalThis.__ccpActivityMap==="function"?globalThis.__ccpActivityMap():void 0}catch(e){return void 0}})()}}',
  },
  {
    // A tab the person closed, as Claude Code notes it for its own reopen-closed command, reaches this extension too.
    name: 'closed tab reaches this extension',
    group: 'session-list',
    re: /if\(!this\.discardedReplacements\.has\(([\w$]+)\)\)this\.pushRecentlyClosedSession\(([\w$]+),([\w$]+),!!([\w$]+)\)/g,
    to: (m, panel, id) => `${m},(()=>{try{globalThis.__ccpClosedHook&&globalThis.__ccpClosedHook(${id})}catch(e){}})()`,
  },
  {
    name: 'sidebar showing or hiding updates the open conversations',
    group: 'session-list',
    /* 2.1.326 wraps the sidebar visibility callback in a function; earlier builds pass the callback directly. From
       2.1.339 the callback ends with broadcastIfSidebarChatSessionsChanged, which broadcasts only when the values it
       tracks have changed since the last broadcast. The extension broadcasts first, so that check finds no change and
       the panels get one update. */
    re: /onDidChangeVisibility\(((?:[\w$]+\()?)\(\)=>\{([\w$]+)\.notifyVisibilityChange\(([\w$]+)\.visible\),this\.updateSidebarActiveState\(\)((?:,this\.broadcastIfSidebarChatSessionsChanged\(\))?)\}/g,
    to: (m, wrap, comms, view, after) => `onDidChangeVisibility(${wrap}()=>{${comms}.notifyVisibilityChange(${view}.visible),this.updateSidebarActiveState(),this.broadcastSessionStates()${after}}`,
  },
  /*
   * From 2.1.333 Claude Code keeps tab titles distinct: a new title that some Claude Code tab already shows gets spaces
   * after it. It compares against the titles as shown, and VS Code's list of tabs catches up with a title this extension
   * set only a moment later; the tab's own old title, without the envelope just added, then counts as another tab's,
   * and every title change put one more space in. The titles are compared without this extension's marks. Through
   * 2.1.332 there is no such step, and the handler of a rename is left as it is.
   */
  {
    name: 'distinct tab titles without marks',
    group: 'titles',
    shapes: [
      {
        note: '2.1.333 and later: a function makes the new title distinct from the titles of the other Claude Code tabs',
        re: /([\w$]+)\.distinctTabTitle=\(([\w$]+)\)=>([\w$]+)\(\2,([\w$]+)\.title,this\.claudeTabs\(\)\.map\(\(([\w$]+)\)=>\5\.label\),(\[\.\.\.this\.panelComms\.keys\(\)\]\.flatMap\(\(([\w$]+)\)=>\7===\4\?\[\]:\7\.title\))\)/g,
        to: (m, comms, title, fn, panel, tab, others) => `${comms}.distinctTabTitle=(${title})=>{`
          + 'let ccpC=(ccpT)=>typeof globalThis.__ccpCleanTitle==="function"?globalThis.__ccpCleanTitle(ccpT):ccpT;'
          + `return ${fn}(${title},ccpC(${panel}.title),this.claudeTabs().map((${tab})=>ccpC(${tab}.label)),${others}.map(ccpC))}`,
      },
      {
        note: 'through 2.1.332: the new title is used as it is',
        re: /else if\([\w$]+\.request\.type==="rename_tab"\)\{/g,
        to: (m) => m,
      },
    ],
  },
  /*
   * Claude Code saves a model picked in a panel as the model setting in ~/.claude/settings.json and applies it to that
   * panel's Claude process as a flag setting. Every Claude process reads the file's model when it starts, so a pick in
   * one conversation becomes the model of every conversation started after it. writeUserSettingsAndPush's third
   * argument applies the settings to the process only and leaves the file alone; it is set while
   * claudeCodePlus.rememberModelPerConversation is on (__ccpModelHere, src/model-memory.js), and with the setting off
   * the pick writes the file. 2.1.331 and later pass that argument as false; earlier builds leave it out.
   */
  {
    name: 'a model picked stays in its conversation',
    group: 'model',
    shapes: [
      {
        note: '2.1.331 and later: the pick names the settings scope',
        re: /writeUserSettingsAndPush\(([\w$]+),\{model:([\w$]+)\.value==="default"\?null:\2\.value\},!1,"userSettings",([\w$]+)\)/g,
        to: (m, channel, pick, done) => `writeUserSettingsAndPush(${channel},{model:${pick}.value==="default"?null:${pick}.value},`
          + `${MODEL_HERE},"userSettings",${done})`,
      },
      {
        note: 'through 2.1.330: the pick passes the settings alone',
        re: /writeUserSettingsAndPush\(([\w$]+),\{model:([\w$]+)\.value==="default"\?null:\2\.value\}\)/g,
        to: (m, channel, pick) => `writeUserSettingsAndPush(${channel},{model:${pick}.value==="default"?null:${pick}.value},${MODEL_HERE})`,
      },
    ],
  },
  /*
   * Claude Code saves a picked effort level as the default for the conversation's model in ~/.claude/settings.json and
   * applies it to that panel's Claude process as a flag setting. Every Claude process follows the file, the running
   * ones included, so a pick in one conversation changes the effort of all of them. applySettings passes
   * writeUserSettingsAndPush a third argument that applies the settings to the process only and leaves the file
   * untouched. This edit sets it for a request whose only setting is the effort level (ultracode, a flag setting, may
   * come with it) while claudeCodePlus.rememberEffortPerConversation is on (__ccpEffortHere, src/effort-memory.js).
   * With the setting off, Claude Code writes the pick to the file. 2.1.341 and later pass two more arguments.
   */
  {
    name: 'an effort picked stays in its conversation',
    group: 'effort',
    shapes: [
      {
        note: '2.1.341 and later: the request also says whether it is a step of the effort control',
        re: /if\(await this\.writeUserSettingsAndPush\(([\w$]+),([\w$]+),([\w$]+),([\w$]+),void 0,([\w$]+)\),!\3&&\4!=="localSettings"/g,
        to: (m, channel, settings, flags, scope, step) => `if(await this.writeUserSettingsAndPush(${channel},${settings},${effortOnly(settings, flags, scope)},${scope},void 0,${step}),`
          + `!${flags}&&${scope}!=="localSettings"`,
      },
      {
        note: 'through 2.1.340: the request passes the settings, the flag and the scope alone',
        re: /if\(await this\.writeUserSettingsAndPush\(([\w$]+),([\w$]+),([\w$]+),([\w$]+)\),!\3&&\4!=="localSettings"/g,
        to: (m, channel, settings, flags, scope) => `if(await this.writeUserSettingsAndPush(${channel},${settings},${effortOnly(settings, flags, scope)},${scope}),`
          + `!${flags}&&${scope}!=="localSettings"`,
      },
    ],
  },
  /*
   * The extension restores a conversation's stored effort level only while the running host has the edit above
   * (src/effort-memory.js): without it, setting the level would write the file and change every other conversation's
   * level. Here the host sets __ccpEffortEdit as it starts, right after it reads the tabs it remembers. Both edits are
   * in one group, so the flag is set only when the edit above is in as well.
   */
  {
    name: 'the effort edit says it is in',
    group: 'effort',
    re: /this\.reconcileRememberedTabSessions\(\),this\.disposables\.push\(([\w$]+)\.window\.tabGroups\.onDidChangeTabs\(/g,
    to: (m, vs) => `this.reconcileRememberedTabSessions(),globalThis.__ccpEffortEdit=!0,this.disposables.push(${vs}.window.tabGroups.onDidChangeTabs(`,
  },
  /*
   * The colour of a tab's icon (src/tabdot.js says what it is for).
   *
   * applyTabIcon gets the icon from this extension through a global, passing the icon key, tabBadgeAnchor.state, the
   * host's folder, the tab's session id and whether the conversation has a reply not read yet, and keeps its own only
   * when none comes back. Setting the host's icon and then ours made the tab show the host's for a moment.
   *
   * Claude Code's pick says a reply is unread only while nothing runs and no permission is pending. The same pick, asked
   * again as if neither held, says whether one is unread at all, for the envelope after the tab's title.
   *
   * From 2.1.333, in Claude Code's new look, a block between the pick and the icon sets a coloured icon of its own and
   * returns; this extension's icon is set ahead of it, and the block runs only when none comes back.
   */
  {
    name: 'tab dot',
    group: 'states',
    re: /(let ([\w$]+)=([\w$]+)\(this\.lastRenameTabFlags,this\.([\w$]+),(\{[^;{}]*\})\);)(\{[^{}]*\{[^{}]*\}\})?this\.panelTab\.iconPath=([\w$]+\.Uri\.file\([\w$]+\.join\(this\.context\.extensionPath,"resources",[\w$]+\[\2\]\)\))\}/g,
    to: (m, pick, state, fn, anchor, opts, own, icon) => `${pick}let ccpIcon,ccpUnread=!1;`
      + `try{ccpUnread=${fn}(Object.assign({},this.lastRenameTabFlags,{hasPendingPermissions:!1}),`
      + `this.${anchor}&&Object.assign({},this.${anchor},{state:"idle"}),${opts})==="done"}catch(ccpE){}`
      + `try{ccpIcon=globalThis.__ccpTabIcon&&`
      + `globalThis.__ccpTabIcon(this.panelTab,${state},this.${anchor}&&this.${anchor}.state,`
      + `this.context.extensionPath,this.${anchor}&&this.${anchor}.sessionId,ccpUnread)}catch(ccpE){}`
      + `if(ccpIcon){this.panelTab.iconPath=ccpIcon;return}${own || ''}this.panelTab.iconPath=${icon}}`,
  },
  /*
   * setupPanel sets the plain logo before applyTabIcon runs, so a new tab opened in full orange and dimmed a moment
   * later. It asks for the idle icon here as well.
   */
  {
    name: 'tab icon at setup',
    group: 'states',
    re: /([\w$]+)=([\w$]+)\.Uri\.joinPath\(this\.extensionUri,"resources","claude-logo\.svg"\);([\w$]+)\.iconPath=\{light:\1,dark:\1\}/g,
    to: (m, logo, vs, panel) => `${logo}=${vs}.Uri.joinPath(this.extensionUri,"resources","claude-logo.svg");let ccpSetup;`
      + `try{ccpSetup=globalThis.__ccpTabIcon&&globalThis.__ccpTabIcon(${panel},"plain",void 0,this.extensionUri.fsPath)}`
      + `catch(ccpE){}${panel}.iconPath=ccpSetup||{light:${logo},dark:${logo}}`,
  },
  /*
   * An older global state record can overwrite the local copy while an unread write is pending or settling. Without
   * this extension, the host still reads global state before each mark change. __ccpUnreadWritten gives
   * src/unread-hold.js the changed conversation, the write's promise, and callbacks.
   */
  {
    name: 'unread marks are not read back while their write settles',
    group: 'unread',
    re: /refreshUnreadFromStore\(\)\{let ([\w$]+)=this\.settings\.getUnreadSessionKeys\?\.\(\);if\(\1===void 0\)return;/g,
    to: (m) => `${m}if((()=>{try{let ccpF=globalThis.__ccpUnreadHeld;return typeof ccpF==="function"&&ccpF(this)===!0}catch(ccpE){return!1}})())return;`,
  },
  {
    name: 'a write of the unread marks reaches this extension',
    group: 'unread',
    re: /else this\.unreadSessionKeys\.delete\(([\w$]+)\);this\.settings\.setUnreadSessionKeys\?\.\(\[\.\.\.this\.unreadSessionKeys\]\)\.catch\(/g,
    to: (m, id) => `else this.unreadSessionKeys.delete(${id});((ccpP)=>{try{let ccpF=globalThis.__ccpUnreadWritten;`
      + `if(typeof ccpF==="function")ccpF(this,${id},ccpP,{stored:()=>this.settings.getUnreadSessionKeys?.(),`
      + 'has:(ccpK)=>this.unreadSessionKeys.has(ccpK),set:(ccpK,ccpOn)=>this.setSessionUnread(ccpK,ccpOn)})}catch(ccpE){}return ccpP})'
      + '(this.settings.setUnreadSessionKeys?.([...this.unreadSessionKeys]))?.catch(',
  },
  /*
   * A new tab takes its conversation's title from the session list a page last asked for. A window left in the
   * background draws no page, so no page there has asked, and every tab opened there starts with the default title
   * "Claude Code". Claude Code records that title as the tab's. After a reload it finds the conversation of a page that
   * never ran by that recorded title, but not by the default title, so the tab comes back as an empty new conversation.
   * Here the tab takes the title this extension reads from the conversation's transcript (__ccpTitleOf in extension.js)
   * when Claude Code has none. Once the tab's page runs, the page names the tab.
   */
  {
    name: 'a new tab takes its conversation\'s title',
    group: 'session-list',
    re: /let ([\w$]+)=([\w$]+)===void 0\?void 0:(this\.listedSessions\.get\(\2\)\?\.title\?\?this\.sessionStates\.get\(\2\)\?\.info\.title),/g,
    to: (m, title, id, known) => `let ${title}=${id}===void 0?void 0:(${known})||(()=>{try{let ccpT=globalThis.__ccpTitleOf;`
      + `ccpT=typeof ccpT==="function"?ccpT(${id}):void 0;return typeof ccpT==="string"&&ccpT.trim()?ccpT:void 0}catch(ccpE){}})(),`,
  },
  /*
   * The marks this extension shows with a title (src/title-marks.js) are never stored. Every rename Claude Code stores
   * goes through one method of the panel's connection - the session list's rename box, the tab's Rename Session Tab
   * command, a supervisor's rename (src/relay.js) - so the name is stripped of them there, and one that is left empty is
   * not stored. The tab command's box is filled with the conversation's title, which is stripped too, so the person
   * renaming does not see a mark to keep. From 2.1.339 a fourth argument says where the rename came from.
   */
  {
    name: 'renamed titles carry no marks',
    group: 'titles',
    re: /async renameSession\(([\w$]+),([\w$]+),([\w$]+)(?:,[\w$]+)?\)\{if\(typeof \1!=="string"\|\|typeof \2!=="string"\)return\{type:"rename_session_response",skipped:!0\};/g,
    to: (m, id, title) => `${m}${title}=(()=>{try{let ccpF=globalThis.__ccpCleanTitle;return typeof ccpF==="function"?ccpF(${title}):${title}}`
      + `catch(ccpE){return ${title}}})();if(typeof ${title}!=="string"||!${title}.trim())return{type:"rename_session_response",skipped:!0};`,
  },
  {
    name: 'rename box filled without marks',
    group: 'titles',
    re: /prompt:"Rename session tab",value:([^,]*?\?\?[\w$]+\(await [\w$]+\.sessionTitleOnDisk\([\w$]+\)\?\?""\)),validateInput:/g,
    to: (m, value) => `prompt:"Rename session tab",value:((ccpV)=>{try{let ccpF=globalThis.__ccpCleanTitle;`
      + `return typeof ccpF==="function"?ccpF(ccpV):ccpV}catch(ccpE){return ccpV}})(${value}),validateInput:`,
  },
  /*
   * Ctrl/Cmd+Shift+T reopens the last closed Claude Code tab while the context key below is true. While Agent Plus's
   * session list reopens the last closed conversation of every agent with that shortcut (__ccpListReopens), the key stays
   * false, so that only the list's binding applies.
   */
  {
    name: 'reopen shortcut left to the session list',
    group: 'session-list',
    re: /updateLastClosedWasSessionContext\(\)\{([\w$]+)\.commands\.executeCommand\("setContext","claude-vscode\.lastClosedWasSession",this\.recentlyClosedSessions\.length>0\)\}/g,
    to: (m, api) => `updateLastClosedWasSessionContext(){${api}.commands.executeCommand("setContext","claude-vscode.lastClosedWasSession",`
      + 'this.recentlyClosedSessions.length>0&&!(()=>{try{let ccpF=globalThis.__ccpListReopens;return typeof ccpF==="function"&&ccpF()===!0}catch(ccpE){return!1}})())}',
  },
  /*
   * The host keeps a conversation's figures each time its CLI reports them, at the start and after every turn, and this
   * edit passes them on to this extension. Agent Plus's session list shows them under Account & usage.
   */
  {
    name: 'session totals reach this extension',
    group: 'usage',
    re: /keepSessionTotals\(([\w$]+),([\w$]+)\)\{/g,
    to: (m, id, totals) => `${m}try{globalThis.__ccpSessionTotalsHook&&globalThis.__ccpSessionTotalsHook(${id},${totals})}catch(ccpE){}`,
  },
  /*
   * The finished session list passes through this extension, which leaves out background sessions (src/bgsessions.js).
   * It does so after every source has added to the list, so it covers both of Claude Code's listing paths and the
   * entries it adds for unreadable files.
   */
  /*
   * Claude Code's own listing drops `claude -p` sessions, by their SDK entry point, unless claudeCode.claudeProcessWrapper
   * is set. So with claudeCodePlus.hideBackgroundSessions off they could not be shown at all. The getter the listing
   * asks is also true while this extension says so (__ccpListProgrammatic); with the setting on the getter is as it was,
   * and src/bgsessions.js still leaves out daemon sessions when it is off.
   */
  {
    name: 'session list keeps programmatic sessions on request',
    group: 'session-list',
    re: /get includeProgrammaticSessions\(\)\{return Boolean\(([\w$]+)\("claudeProcessWrapper"\)\)\}/g,
    to: (m, get) => `get includeProgrammaticSessions(){return Boolean(${get}("claudeProcessWrapper"))||(()=>{try{let ccpF=globalThis.__ccpListProgrammatic;`
      + 'return typeof ccpF==="function"&&ccpF()===!0}catch(ccpE){return!1}})()}',
  },
  {
    name: 'session list leaves out background sessions',
    group: 'session-list',
    re: /(await this\.attachSessionPermissionModes\(([\w$]+)\),)\2\}/g,
    // Its own names carry the ccp prefix: the list's name is the bundle's, and 2.1.331 calls it r.
    to: (m, head, list) => `${head}await(async()=>{try{let ccpH=globalThis.__ccpListedSessions;`
      + `if(typeof ccpH!=="function")return ${list};let ccpR=await ccpH(${list},this.cwd);return Array.isArray(ccpR)?ccpR:${list}}catch(ccpE){return ${list}}})()}`,
  },
];

/* As in src/webview.js: the digest says whether the host runs the code this tree produces, so an edit changed without
   the number being raised still patches again. It covers each edit's pattern and replacement and the scripts the
   replacements put into the bundle. */
const MARK = `${ANY_MARK}${VERSION}-` + crypto.createHash('sha256')
  .update(EDITS.map((e) => [e.name, ...shapesOf(e).map((s) => [String(s.re), String(s.to), s.note || ''].join('\0'))].join('\0')).join('\n'))
  .update('\n').update([LOAD_WATCH, LOAD_WATCH_OFF, PANEL_TZ, WAITS_LEFT_ON, HELD_LEFT_ON, MODEL_HERE].map(String).join('\0'))
  .digest('hex').slice(0, 12) + ' */';

function hostFile(claudeExtensionPath) { return path.join(claudeExtensionPath, 'extension.js'); }

/* Pure transform. Returns { out, chosen, stopped } or { error }; the groups left out are named on the line after the mark. */
function patchSource(src) {
  if (src.includes(ANY_MARK) || src.includes(EARLIER_ANY_MARK)) return { error: 'the source to patch already carries a host patch' };
  const r = applyGroups(src, groups.withForced(EDITS), groups.GROUPS, 'Claude Code');
  if (r.error) return { error: r.error };
  const stopped = r.stopped.map((s) => s.name).filter((n) => groups.groupsIn(EDITS).includes(n));
  const out = MARK + '\n' + groups.stoppedLine(stopped) + r.out;
  try { new vm.Script(out, { filename: 'extension.js' }); }
  catch (err) { return { error: `patched host code does not parse: ${err.message}` }; }
  return { out, chosen: r.chosen, stopped: r.stopped.filter((s) => stopped.includes(s.name)) };
}

/* Every window patches the same file, so each write has a temporary name of its own (src/files.js). */
const write = (file, text) => writeAtomic(file, text, undefined, { tag: TMP_SUFFIX });

const target = patchTarget({
  file: hostFile, mark: MARK, anyMark: [ANY_MARK, EARLIER_ANY_MARK], backupSuffix: BACKUP_SUFFIX, tmpTag: TMP_SUFFIX,
  transform: patchSource,
  /* patchSource puts the mark on the first line. */
  quickPatched: (dir, file) => filePart.head(file, 4096).includes(MARK),
  /* A backup cut short by a full disk would stop Claude Code activating if it were moved back over the bundle. */
  usableBackup: (text) => require('./webview').wholeScript(text, 'extension.js'),
  say: {
    missing: (file) => `Claude Code host bundle not found at ${file}`,
    noBackup: 'an older host patch is present but its backup is missing; reinstall Claude Code',
    markedBackup: 'an older host patch is present and its backup carries one too; reinstall Claude Code',
    badBackup: 'backup is empty or cut off; not restored',
  },
});

module.exports = {
  id: 'anthropic.claude-code', name: 'Claude Code host',
  VERSION, MARK, ANY_MARK, EARLIER_ANY_MARK, BACKUP_SUFFIX, EARLIER_BACKUP_SUFFIX, EDITS, LOAD_WATCH, LOAD_WATCH_OFF, PANEL_TZ, WAITS_LEFT_ON, HELD_LEFT_ON,
  patchSource, status: target.status,
  restore: (dir) => {
    const wv = require('./webview'), file = hostFile(dir);
    /* As in restore() in src/webview.js, the earlier backup is deleted only after its copy has been restored. */
    const carried = wv.carryBackup(file, EARLIER_BACKUP_SUFFIX, BACKUP_SUFFIX, write);
    const r = target.restore(dir);
    if (carried && !fs.existsSync(file + BACKUP_SUFFIX)) wv.dropEarlierBackup(file, EARLIER_BACKUP_SUFFIX);
    return r;
  },
  /* The groups the patch left out, from the line after the mark, as with the panel's apply(). */
  stoppedOf: (dir) => { try { return groups.stoppedIn(filePart.head(hostFile(dir), 4096)); } catch (_) { return []; } },
  apply: (dir) => {
    require('./webview').carryBackup(hostFile(dir), EARLIER_BACKUP_SUFFIX, BACKUP_SUFFIX, write);
    const r = target.apply(dir);
    return { ...r, stopped: r.current ? groups.stoppedIn(filePart.head(hostFile(dir), 4096)) : [] };
  }, writeAtomic: write, hostFile,
  targetFile: hostFile, findInstalls: require('./webview').findInstalls,
};
