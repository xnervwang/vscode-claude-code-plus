// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Runs the real injected script in a headless browser against a stand-in panel, and hands back what it counted.
 *
 * What is measured is counts, never milliseconds: how many sweeps an idle page ran, how many order comparisons and
 * queries a sweep made, how many DOM changes the script caused when nothing was happening. A count is the same on every
 * machine, so a threshold on it can be tight; a time is not, and a test that fails on a slow runner is soon ignored.
 *
 * The stand-in is built to the script's own assumptions - class-name fragments, and the props React hangs on each
 * element - so it tests this code against what it expects of the panel, not the panel itself. A change upstream is the
 * runtime self-check's to report, and test/against-latest.js's.
 *
 * Two things about the browser that make a broken measurement look like a clean one, both met while writing this:
 * - Under a virtual time budget an animation frame fires once and never again, and sweeps run in one. Without the shim
 *   below every page measures a single sweep, loop or no loop.
 * - The result is read out of the dumped DOM, and the scripts are part of that DOM, so the marker is assembled at run
 *   time and never appears in the source as one string.
 */
const cp = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const MARK = 'CCE-RESULT:';

function onPath(name) {
  const r = cp.spawnSync('sh', ['-c', 'command -v ' + name], { encoding: 'utf8' });
  const p = (r.stdout || '').trim();
  return r.status === 0 && p ? p : '';
}

/** A Chrome or Chromium to run, or ''. CCE_BROWSER names one outright. */
function findBrowser() {
  if (process.env.CCE_BROWSER) return fs.existsSync(process.env.CCE_BROWSER) ? process.env.CCE_BROWSER : '';
  for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
    const p = onPath(name);
    if (p) return p;
  }
  const mac = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  if (fs.existsSync(mac)) return mac;
  const cache = path.join(os.homedir(), '.cache', 'ms-playwright');
  let dirs = [];
  try { dirs = fs.readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort(); } catch (_) { /* none */ }
  for (const d of dirs.reverse()) {
    const p = path.join(cache, d, 'chrome-linux64', 'chrome');
    if (fs.existsSync(p)) return p;
  }
  return '';
}

/* Runs before the injected script: the frame shim, the counters, and the stand-in panel with the object Claude Code's
   Focus view is read and set through.
   The counters wrap browser methods rather than anything of ours, so the script under test is byte for byte the one
   that ships. */
const SETUP = String.raw`
  window.requestAnimationFrame = function(cb){ return setTimeout(function(){ cb(performance.now()); }, 16); };
  /* doc counts the queries over the whole page, querySelector and querySelectorAll alike: the ones that walk every
     element of a long conversation, where a query on an element walks only what is under it. */
  /* userText counts the text reads of your messages; each one takes the message's whole subtree. */
  /* ours counts the checks of whether a changed node is one this script added (99-sweep.js OWN_NODES). */
  var COUNT = { cdp: 0, qsa: 0, doc: 0, text: 0, userText: 0, ours: 0, dates: 0, gcs: 0 };
  var OBSERVED = [];
  /* Counts Date objects created (formatting a time creates one), to tell a sweep that formats only new messages from
     one that reformats every message. */
  (function(){
    var RealDate = window.Date;
    window.Date = class extends RealDate { constructor(...a) { super(...a); COUNT.dates++; } };
  })();
  /* The extension's side of the revisions (extension.js): an ask from the page is answered with the revision image's
     two numbers, its width moved by a flip as the extension moves it when it rewrites the live stylesheet, and a
     telling carries them too. With unanswered the asks go nowhere. The page's other messages are dropped. */
  var PROBES = { asks: 0, fetches: 0, svgImages: 0, cssLoads: 0 };
  var revMessage = function(){
    return { type: 'cce_style_rev', w: window.__cceTestRev || 1, h: (CFG.efforts && CFG.efforts.height) || 7 };
  };
  var nudge = function(){ window.postMessage({ type: 'from-extension', message: revMessage() }, '*'); };
  (function(){
    var api = { postMessage: function(m){
      if (!m || m.type !== 'cce_style_rev_ask') return;
      PROBES.asks++;
      if (!CFG.unanswered) setTimeout(nudge, 5);
    }, getState: function(){ return null; }, setState: function(){} };
    window.acquireVsCodeApi = function(){ return api; };
    /* What the panel's Content-Security-Policy would refuse or the renderer would decode: a fetch of anything, and an
       SVG image. */
    var realFetch = window.fetch;
    window.fetch = function(){ PROBES.fetches++; return realFetch.apply(this, arguments); };
    /* Each load of the live stylesheet, which the page starts by setting a link's address. */
    var href = Object.getOwnPropertyDescriptor(HTMLLinkElement.prototype, 'href');
    Object.defineProperty(HTMLLinkElement.prototype, 'href', { configurable: true, enumerable: href.enumerable, get: href.get,
      set: function(v){ if (String(v).indexOf('claude-code-extras.css') >= 0) PROBES.cssLoads++; href.set.call(this, v); } });
    var src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
    Object.defineProperty(HTMLImageElement.prototype, 'src', { configurable: true, enumerable: src.enumerable, get: src.get,
      set: function(v){ if (/\.svg(\?|$)|^data:image\/svg/i.test(String(v))) PROBES.svgImages++; src.set.call(this, v); } });
  })();
  (function(){
    var closest = Element.prototype.closest;
    Element.prototype.closest = function(s){ if (String(s).indexOf('[data-cce-toolclock]') === 0) COUNT.ours++; return closest.call(this, s); };
    var cdp = Node.prototype.compareDocumentPosition;
    Node.prototype.compareDocumentPosition = function(o){ COUNT.cdp++; return cdp.call(this, o); };
    var dq = Document.prototype.querySelectorAll, eq = Element.prototype.querySelectorAll, d1 = Document.prototype.querySelector;
    Document.prototype.querySelectorAll = function(s){ COUNT.qsa++; COUNT.doc++; return dq.call(this, s); };
    Document.prototype.querySelector = function(s){ COUNT.doc++; return d1.call(this, s); };
    Element.prototype.querySelectorAll = function(s){ COUNT.qsa++; return eq.call(this, s); };
    var tc = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent');
    Object.defineProperty(Node.prototype, 'textContent', { configurable: true, enumerable: tc.enumerable,
      get: function(){ if (this.nodeType === 1 && String(this.getAttribute('class') || '').indexOf('userMessage_') >= 0) COUNT.userText++; return tc.get.call(this); },
      set: function(v){ COUNT.text++; if (CFG.busyClock) clockWrite(this); tc.set.call(this, v); } });
    // Every read of the computed style, which makes the browser work the page's styles out.
    var gcs = window.getComputedStyle;
    window.getComputedStyle = function(){ COUNT.gcs++; return gcs.apply(window, arguments); };
    // The options every observer is started with, so a run can say what each one watches.
    var obs = MutationObserver.prototype.observe;
    MutationObserver.prototype.observe = function(target, opts){ OBSERVED.push(opts || {}); return obs.call(this, target, opts); };
  })();
  /* The tool clock's own text writes and the layouts its size reads force: a read after a write lays the page out. */
  var CLOCK = { writes: 0, layouts: 0, dirty: false };
  var inClock = function(el){ return !!(el && el.nodeType === 1 && el.closest && el.closest('[data-cce-toolclock]')); };
  var clockWrite = function(el){ if (inClock(el)) { CLOCK.writes++; CLOCK.dirty = true; } };
  if (CFG.busyClock) {
    ['offsetWidth', 'offsetHeight'].forEach(function(k){
      var d = Object.getOwnPropertyDescriptor(HTMLElement.prototype, k);
      Object.defineProperty(HTMLElement.prototype, k, { configurable: true, get: function(){
        if (CLOCK.dirty && inClock(this)) { CLOCK.layouts++; CLOCK.dirty = false; }
        return d.get.call(this);
      } });
    });
  }

  var FIBER = '__reactFiber$ccetest';
  var SUB = 'toolu_sub1';
  var session = {
    agentMapAgents: { value: new Map(CFG.subagent ? [[SUB, { toolUseId: SUB, description: 'Survey the hooks' }]] : []) },
    subagentTasks: { value: new Map() },
    sessionId: { value: CFG.efforts && !CFG.efforts.sidAfterMs ? CFG.efforts.sid : '' },
  };
  /* The panel's own list of the conversation's messages, which holds every reply whether or not it has a row on the page.
     With foldFirst the first replies are in the list only, as Focus view leaves the ones it folds away. */
  if (CFG.listMessages) session.messages = { value: [] };
  // A context window size and a token count, so the newest reply's figures show which conversation they belong to: 10%
  // here and 50% in the conversation switched to.
  if (CFG.switchSession) session.usageData = { value: { totalTokens: 100000, contextWindow: 1000000 } };
  /* A Focus view turn waiting on a tool call: the working line is drawn with the tool clock counting at its end, in a
     line narrow enough that only the clock's short form fits. */
  if (CFG.busyClock) {
    session.visiblyBusy = { value: true };
    session.messages = { value: [
      { type: 'user', timestamp: Date.now() - 5000, content: [{ content: { type: 'text' } }] },
      { type: 'assistant', timestamp: Date.now() - 4000, content: [{ content: { type: 'tool_use', name: 'Bash' } }] },
    ] };
    var working = document.createElement('div');
    working.className = 'spinnerRow_s1';
    working.style.cssText = 'width:300px;height:20px;font-size:11px';
    working.innerHTML = '<span style="display:inline-block"><span class="visuallyHidden_v1">Claude is working</span>Working</span>';
    document.body.insertBefore(working, document.body.firstChild);
  }
  // A panel learns which conversation it shows only once the bundle has asked, which can be after the first probe; the
  // efforts then come with the next one, inside what would otherwise have been the idle spell.
  if (CFG.efforts && CFG.efforts.sidAfterMs) setTimeout(function(){ session.sessionId.value = CFG.efforts.sid; }, CFG.efforts.sidAfterMs);
  // What the panel hands its components as \`context\`, reduced to the part the button uses. A build without Focus view
  // has none, which is what \`focusCtx: false\` stands for.
  var focusCtx = { on: !!CFG.focus, calls: [], get focusViewEnabled(){ return this.on; },
    setFocusView: function(v){ this.calls.push(v); this.on = v; return Promise.resolve(); } };
  // Not 'top': that is the window's own read-only property, and a global of that name is silently left as the window.
  var sessionFiber = { memoizedProps: CFG.focusCtx === false ? { session: session } : { session: session, context: focusCtx },
    return: null };
  // The send button is React's too, so the walk up from it reaches the same props the messages do.
  document.querySelector('button[type="submit"]')[FIBER] = { memoizedProps: {}, return: sessionFiber };
  var list = document.getElementById('list'), uuid = 0, replies = 0, lastRow = null, compactions = 0;
  // Replies get uuids of the real shape, numbered from 1, so a run can name one.
  var replyId = function(n){ var d = String(n); while (d.length < 12) d = '0' + d; return '00000000-0000-4000-8000-' + d; };
  var hang = function(el, block, message){
    el[FIBER] = { memoizedProps: { content: block }, return: { memoizedProps: { message: message }, return: sessionFiber } };
  };
  var user = function(i, ts){
    var u = document.createElement('div');
    u.className = 'userMessage_k3j2';
    u.innerHTML = '<div class="content_c1"><span>question ' + i + ' about the hooks</span></div>';
    var said = { uuid: 'u' + (++uuid), timestamp: ts };
    hang(u, { content: { type: 'text', text: 'question ' + i } }, said);
    if (CFG.listMessages) session.messages.value.push(Object.assign({ type: 'user' }, said));
    // Claude Code's own time on a prompt sits in the message's container, ahead of the box this script marks.
    /* With holders, the container gets the padding Claude Code gives a turn's header, so hiding only the box would
       still leave a gap. */
    if (CFG.panelStamp === 'time' || CFG.newLook || CFG.holders) {
      var holder = document.createElement('div');
      holder.setAttribute('data-transcript-message', '');
      if (CFG.holders) { holder.setAttribute('data-harness-holder', ''); holder.style.padding = '10px 0'; }
      if (CFG.panelStamp === 'time') holder.innerHTML = '<div data-message-stamp=""><time>12:13 PM</time></div>';
      /* The new look's sticky turn header: a copy of the message ahead of it, folded to two lines, with the same class,
         drawn by a component under the same message. */
      if (CFG.newLook) {
        var copy = document.createElement('div');
        copy.className = 'userMessage_k3j2';
        copy.setAttribute('data-pinned-line', '');
        copy.setAttribute('aria-hidden', 'true');
        /* The copy sets the colour its arrow button is filled with, as Claude Code's does, so a check can tell whether the
           live stylesheet makes the button transparent. */
        copy.style.setProperty('--app-input-background', 'rgb(51, 51, 51)');
        copy.innerHTML = '<div data-clamp=""><div><span>question ' + i + ' about the hooks</span></div></div>'
          + '<button type="button" style="background-color:var(--app-input-background)"></button>';
        copy[FIBER] = { memoizedProps: { text: 'question ' + i }, return: { memoizedProps: { message: said }, return: sessionFiber } };
        holder.insertBefore(copy, holder.firstChild);
      }
      holder.appendChild(u);
      list.appendChild(holder);
    } else list.appendChild(u);
  };
  var KINDS = ['thinking', 'tool_use', 'text'];
  var reply = function(ts, owner){
    var m = document.createElement('div');
    m.setAttribute('data-testid', 'assistant-message');
    var message = { type: 'assistant', uuid: replyId(++replies), timestamp: ts, model: 'claude-opus-5-5' };
    if (owner) message.parentToolUseId = owner;
    if (CFG.listMessages) session.messages.value.push(message);
    // Claude Code's own time line, drawn ahead of the blocks and carrying none of them.
    // 'time' is the stamp as drawn once Claude Code has a time to show; otherwise it is the empty line it holds meanwhile.
    var stampLine = function(){
      var st = document.createElement('div');
      st.setAttribute('data-message-stamp', '');
      if (CFG.panelStamp === 'time') st.innerHTML = '<time>12:13 PM</time>';
      return st;
    };
    if (CFG.panelStamp) m.appendChild(stampLine());
    // What a Claude Code mod draws for a reply, as 2.1.300 does: a row under the reply's message that holds no block.
    if (CFG.modRow) {
      var mod = document.createElement('div');
      mod.setAttribute('data-engine-site', 'AssistantMessage');
      mod.innerHTML = '<span>Edited by a mod</span>';
      mod[FIBER] = { memoizedProps: { plugins: [], lead: 'Edited by' }, return: { memoizedProps: { message: message }, return: sessionFiber } };
      m.appendChild(mod);
    }
    for (var r = 0; r < KINDS.length; r++) {
      var row = document.createElement('div');
      row.className = 'timelineMessage_ab12';
      row.innerHTML = '<div class="markdown_m1"><p><span>a</span><code>b</code><span>c</span></p><p><span>d</span></p></div>';
      // With quietReply, the newest reply's text is a lone dash, which the page does not show.
      var quiet = CFG.quietReply && replies === CFG.turns * 3 && KINDS[r] === 'text';
      var block = KINDS[r] === 'tool_use'
        ? { content: { type: 'tool_use', name: 'Bash', input: { command: 'ls' } } }
        : { content: { type: KINDS[r], text: quiet ? '\u2014' : 'x' } };
      hang(row, block, message);
      m.appendChild(row);
      lastRow = row.firstChild;
    }
    if (!(CFG.foldFirst && replies <= CFG.foldFirst)) list.appendChild(m);
  };
  /* The rows of one reply drawn again as React does: new elements with the same props, in place of the old ones. */
  var redrawReply = function(m){
    var kids = Array.prototype.slice.call(m.children);
    kids.forEach(function(old){
      var row = document.createElement('div');
      row.className = old.className;
      row.innerHTML = '<div class="markdown_m1"><p><span>a</span><code>b</code><span>c</span></p><p><span>d</span></p></div>';
      row[FIBER] = old[FIBER];
      m.replaceChild(row, old);
    });
    return Array.prototype.slice.call(m.children);
  };
  var compaction = function(){
    var d = document.createElement('details');
    d.className = 'compactSummary_c9';
    d.innerHTML = '<summary>Conversation compacted</summary><div>summary</div>';
    list.appendChild(d);
    compactions++;
  };
  var t0 = Date.now() - (CFG.turns + 2) * 600000;
  var turn = function(i){
    if (i && i % CFG.compactEvery === 0) compaction();
    var ts = t0 + i * 600000;
    user(i, ts);
    var agentAt = typeof CFG.subagentTurn === 'number' ? CFG.subagentTurn : CFG.turns - 2;
    for (var k = 0; k < 3; k++) reply(ts + 1000 * (k + 1), CFG.subagent && i === agentAt && k === 1 ? SUB : '');
  };
  for (var i = 0; i < CFG.turns; i++) turn(i);
  /* With fired, a prompt fired by a timer five minutes after the last turn, drawn as Claude Code's new look draws it: a
     box of a user's message under a message marked data-not-typed="fired", its first line Claude Code's own "Scheduled
     task started", and a reply 3 s later. */
  var firedBox = null;
  if (CFG.fired) {
    var tsf = t0 + (CFG.turns - 1) * 600000 + 300000;
    var firedAt = document.createElement('div');
    firedAt.setAttribute('data-transcript-message', '');
    firedAt.setAttribute('data-not-typed', 'fired');
    var firedHolder = document.createElement('div');
    firedHolder.className = 'userMessageContainer_c2';
    firedBox = document.createElement('div');
    firedBox.className = 'userMessage_k3j2';
    firedBox.innerHTML = '<div data-sender=""><span>Scheduled task started</span></div><span>Wake-up check: see whether the build finished.</span>';
    var firedSaid = { uuid: 'u' + (++uuid), timestamp: tsf };
    hang(firedBox, { content: { type: 'text', text: 'Wake-up check: see whether the build finished.' } }, firedSaid);
    firedHolder.appendChild(firedBox);
    firedAt.appendChild(firedHolder);
    list.appendChild(firedAt);
    reply(tsf + 3000, '');
  }
  /* With taskLine set, the harness also builds the line Claude Code draws in a main-thread user message when a
     background command ends. It sits in the message's container, with no box of user text. */
  var taskLine = null;
  if (CFG.taskLine) {
    var told = document.createElement('div');
    told.className = 'userMessageContainer_u7';
    if (CFG.holders) {
      told.setAttribute('data-transcript-message', '');
      told.setAttribute('data-harness-holder', '');
      told.style.padding = '8px 0';
    }
    taskLine = document.createElement('div');
    taskLine.className = 'metaMessage_m4';
    taskLine.innerHTML = '<span data-task-line="">Command "Start the long job" Finished</span>';
    taskLine[FIBER] = { memoizedProps: {}, return: { memoizedProps: { message: { type: 'user', uuid: 'u' + (++uuid),
      timestamp: t0 + CFG.turns * 600000, origin: { kind: 'task-notification' } } }, return: sessionFiber } };
    told.appendChild(taskLine);
    list.appendChild(told);
  }
  /* With stopLine set, the main thread gets the line Claude Code draws in a user message that answers a tool call
     turned down, "Tool interrupted", in a container of its own with no box of user text. */
  var stopLine = null;
  if (CFG.stopLine) {
    var stopped = document.createElement('div');
    stopped.className = 'userMessageContainer_u7';
    if (CFG.holders) {
      stopped.setAttribute('data-transcript-message', '');
      stopped.setAttribute('data-harness-holder', '');
      stopped.style.padding = '8px 0';
    }
    stopLine = document.createElement('div');
    stopLine.className = 'interruptedMessage_i5';
    stopLine.textContent = 'Tool interrupted';
    stopLine[FIBER] = { memoizedProps: {}, return: { memoizedProps: { message: { type: 'user', uuid: 'u' + (++uuid),
      timestamp: t0 + CFG.turns * 600000 + 1000 } }, return: sessionFiber } };
    stopped.appendChild(stopLine);
    list.appendChild(stopped);
  }
  /* With notice, a message of that origin five minutes after the last turn, such as the one Claude Code sends when a
     background command ends: it is in the panel's list only, with no box on the page, and its reply comes 3 s later.
     noticeMeta sets notAPrompt on it, as Claude Code does in a reopened conversation. noticeAfter puts it in the middle
     of a turn, after a tool's result ('result') or a reply calling a tool ('call'). */
  if (CFG.notice) {
    var tsn = t0 + (CFG.turns - 1) * 600000 + 300000;
    if (CFG.noticeAfter === 'result') session.messages.value.push({ type: 'user', uuid: 'u' + (++uuid), timestamp: tsn - 2000, content: [{ content: { type: 'tool_result' } }] });
    if (CFG.noticeAfter === 'call') session.messages.value.push({ type: 'assistant', uuid: 'c' + (++uuid), timestamp: tsn - 2000, content: [{ content: { type: 'tool_use', name: 'Bash' } }] });
    var noticed = { type: 'user', uuid: 'u' + (++uuid), timestamp: tsn, origin: { kind: CFG.notice } };
    if (CFG.noticeMeta) noticed.notAPrompt = true;
    session.messages.value.push(noticed);
    reply(tsn + 3000, '');
  }
  // With quietFold, eight folded rows after the last turn, each with its reply. Only the second fold is part of the
  // user's own turn and only the third is answered in words. In the fourth, an empty thinking block (Bedrock's) is a
  // reply ahead of the dash; in the fifth, it shares the dash's reply. The last three are marked as Claude Code marks
  // folds while the conversation is working: provisionallySettled, then live twice, the second one last.
  if (CFG.quietFold) {
    var tsq = t0 + CFG.turns * 600000;
    var quietReply = function(rowsOf, n){
      var qm = document.createElement('div');
      qm.setAttribute('data-testid', 'assistant-message');
      rowsOf.forEach(function(b){
        var qr = document.createElement('div');
        qr.className = 'timelineMessage_ab12';
        qr.textContent = b.type === 'text' ? b.text : '';
        if (b.type === 'thinking') qr.setAttribute('data-harness-thinking', '1');
        hang(qr, { content: b }, { uuid: replyId(++replies), timestamp: tsq + n * 1000, model: 'claude-opus-5-5' });
        qm.appendChild(qr);
      });
      list.appendChild(qm);
    };
    var think = { type: 'thinking', thinking: '' }, dash = { type: 'text', text: '-' };
    [['user', [[dash]]], ['assistant', [[dash]]], ['user', [[{ type: 'text', text: 'noted' }]]], ['user', [[think], [dash]]],
      ['user', [[think, dash]]], ['user', [[dash]], 'provisionallySettled'], ['user', [[dash]], 'live'], ['user', [[dash]], 'live']]
      .forEach(function(c, n){
      var fr = document.createElement('div');
      fr.setAttribute('data-testid', 'focus-fold-row');
      fr.textContent = '1 hidden step';
      fr[FIBER] = { memoizedProps: { fold: { messages: [{ idx: n, msg: { type: c[0] } }], progress: c[2] || 'settled' } }, return: sessionFiber };
      list.appendChild(fr);
      c[1].forEach(function(m){ quietReply(m, n); });
    });
  }
  /* Like the ones Claude Code draws in Focus view, each fold row carries aria-expanded, and the fold's component, with
     its props, sits one fiber above the row. The first two start open, as if opened by hand. */
  var handRows = [];
  if (CFG.handFolds) {
    [true, true, false, 'pending'].forEach(function(open, n){
      var row = document.createElement('div');
      row.setAttribute('data-testid', 'focus-fold-row');
      row.setAttribute('role', 'button');
      row.setAttribute('aria-expanded', open ? 'true' : 'false');
      row.textContent = 'Ran ' + (n + 1) + ' command';
      var props = { fold: { key: 'fold-' + n }, isExpanded: !!open, permissionPending: open === 'pending',
        onToggleExpanded: function(){ if (open !== 'pending') row.setAttribute('aria-expanded', row.getAttribute('aria-expanded') === 'true' ? 'false' : 'true'); } };
      row[FIBER] = { memoizedProps: { onClick: props.onToggleExpanded, role: 'button' }, return: { memoizedProps: props, return: sessionFiber } };
      row.addEventListener('click', props.onToggleExpanded);
      list.appendChild(row);
      handRows.push(row);
    });
  }
  if (CFG.ownFolds) {
    [['main', null], ['sub', SUB]].forEach(function(o, n){
      var row = document.createElement('div');
      row.setAttribute('data-testid', 'focus-fold-row');
      row.setAttribute('data-harness-fold', o[0]);
      row.setAttribute('role', 'button');
      row.textContent = n ? 'Ran an agent' : '1 tool call';
      var folded = { type: 'assistant', uuid: 'folded-' + n, timestamp: t0 + n * 1000, parentToolUseId: o[1] };
      row[FIBER] = { memoizedProps: { role: 'button' }, return: { memoizedProps: { fold: { key: 'fold-own-' + n,
        messages: [{ idx: n, msg: folded }], progress: 'settled' }, isExpanded: false }, return: sessionFiber } };
      list.insertBefore(row, list.children[2 + n * 4] || null);
    });
  }
  /* A message in peerRow's box, a sub-agent's message, a report whose label has the new look's extra classes, and a
     notice. */
  var peerRows = null;
  if (CFG.peerRows) {
    var tsp = t0 + CFG.turns * 600000;
    var peerAt = function(n, labelClass, text, said, boxed){
      var holder = document.createElement('div');
      holder.setAttribute('data-transcript-message', '');
      holder.className = 'message_p1 userMessageContainer_p1';
      var row = document.createElement('details');
      row.className = 'row_p1';
      row.innerHTML = '<summary class="summary_p1"><span class="' + labelClass + '">' + text + '</span>'
        + '<span class="preview_p1">Check the dry run</span></summary><div class="body_p1">Check the dry run.</div>';
      var label = row.querySelector('summary > span');
      said.timestamp = tsp + n * 60000;
      said.uuid = 'u' + (++uuid);
      label[FIBER] = { memoizedProps: {}, return: { memoizedProps: { message: { kind: 'cross-session', body: 'Check the dry run.' } },
        return: { memoizedProps: { message: said }, return: sessionFiber } } };
      var head = null;
      if (boxed) {
        var box = document.createElement('div');
        box.setAttribute('data-cce-peer', 'session');
        box.innerHTML = '<div data-cce-peer-head=""><span data-cce-peer-pre=""></span><a data-cce-peer-name="" data-cce-peer-title="@Lead"></a>'
          + '<span data-cce-peer-post=""></span></div>';
        head = box.firstElementChild;
        box.appendChild(row);
        holder.appendChild(box);
      } else holder.appendChild(row);
      list.appendChild(holder);
      return { holder: holder, row: row, label: label, head: head };
    };
    peerRows = {
      boxed: peerAt(0, 'label_p1', 'Message from @Lead:', { type: 'user', origin: { kind: 'peer', from: 'uds:/tmp/lead.sock', name: 'Lead' } }, true),
      helper: peerAt(1, 'label_p1', 'Message from @main:', { type: 'user', parentToolUseId: SUB }, false),
      report: peerAt(2, 'label_p1 label_q2 label_r3', 'Report from “Survey the hooks”', { type: 'user', origin: { kind: 'peer', handback: true } }, false),
      notice: peerAt(3, 'noticeLabel_p1', 'Sender not recorded: a notice', { type: 'user', origin: { kind: 'peer' } }, false),
    };
    user(CFG.turns, tsp);
    peerRows.mine = list.lastElementChild;
  }
  var addTurn = function(){ turn(CFG.turns); };
  /* Switch conversations in place, as New and Resume do: a new session object, its own messages, and the footer given
     the new session. */
  var NEXT_SID = '11111111-2222-4333-8444-555555555555';
  var switchSession = function(){
    var next = { agentMapAgents: { value: new Map() }, subagentTasks: { value: new Map() }, sessionId: { value: NEXT_SID },
      usageData: { value: { totalTokens: 500000, contextWindow: 1000000 } } };
    sessionFiber = { memoizedProps: CFG.focusCtx === false ? { session: next } : { session: next, context: focusCtx }, return: null };
    document.querySelector('button[type="submit"]')[FIBER].return = sessionFiber;
    while (list.firstChild) list.removeChild(list.firstChild);
    for (var n = 0; n < 3; n++) turn(n);
  };
`;

/* Runs after it: three phases on the page's own clock, then the readout. Idle first - the page has booted and nothing
   happens; then a reply growing, which is what drives sweeps in use; then a new prompt, which rebuilds the contents
   list. */
const PHASES = String.raw`
  var R = { script: !!window.__ccpStats, alias: typeof window.__cceStats === 'function' };
  var stats = function(){ return window.__ccpStats ? window.__ccpStats() : null; };
  var snap = function(){ var s = stats(); return { n: s ? s.n : -1, cdp: COUNT.cdp, qsa: COUNT.qsa, doc: COUNT.doc, text: COUNT.text, userText: COUNT.userText, dates: COUNT.dates, gcs: COUNT.gcs }; };
  var finish = function(){ document.getElementById('out').textContent = 'CCE-' + 'RESULT:' + JSON.stringify(R); };
  var later = function(ms, f){
    setTimeout(function(){ try { f(); } catch (e) { R.error = String(e && e.stack || e); finish(); } }, ms);
  };
  var mut = { on: false, child: 0, attr: 0, chars: 0 };
  new MutationObserver(function(rs){
    if (!mut.on) return;
    for (var i = 0; i < rs.length; i++) {
      if (rs[i].type === 'childList') mut.child++; else if (rs[i].type === 'attributes') mut.attr++; else mut.chars++;
    }
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, characterData: true });
  var a, b;
  /* Which rows show a time of this script's own: every reply's text row and first block, and every prompt. */
  var TIME = /\d\d:\d\d:\d\d/;
  var labelOf = function(el){ var l = el && (el.hasAttribute('data-cce-ts') ? el : el.querySelector('[data-cce-ts]')); return l ? l.getAttribute('data-cce-ts') : ''; };
  var readTimes = function(suffix){
    var rs = document.querySelectorAll('[data-testid="assistant-message"]'), text = 0, first = 0, firstFigures = 0;
    for (var i = 0; i < rs.length; i++) {
      var kids = rs[i].children, firstBlock = kids[CFG.panelStamp ? 1 : 0];
      if (TIME.test(labelOf(kids[kids.length - 1]))) text++;
      if (TIME.test(labelOf(firstBlock))) first++;
      if (/\u00b7|opus/.test(labelOf(firstBlock))) firstFigures++;
    }
    var us = document.querySelectorAll('[class*="userMessage_"]:not([data-pinned-line])'), prompt = 0, bars = 0;
    for (var k = 0; k < us.length; k++) {
      if (TIME.test(labelOf(us[k]))) prompt++;
      if (parseFloat(getComputedStyle(us[k]).borderLeftWidth) > 0) bars++;
    }
    var copies = document.querySelectorAll('[data-pinned-line]'), copyMarks = 0, copyBars = 0, copyClear = 0;
    for (var c = 0; c < copies.length; c++) {
      if (labelOf(copies[c])) copyMarks++;
      if (parseFloat(getComputedStyle(copies[c]).borderLeftWidth) > 0) copyBars++;
      var arrow = copies[c].querySelector('button');
      if (arrow && getComputedStyle(arrow).backgroundColor === 'rgba(0, 0, 0, 0)') copyClear++;
    }
    R['times' + suffix] = { replies: rs.length, text: text, first: first, firstFigures: firstFigures, prompts: us.length, prompt: prompt,
      bars: bars, copies: copies.length, copyMarks: copyMarks, copyBars: copyBars, copyClear: copyClear, tocRows: tocRows().length };
    if (peerRows) {
      var at = function(el){ return el.getAttribute('data-cce-ts') || ''; };
      R['peer' + suffix] = { boxed: at(peerRows.boxed.head), boxedLabel: at(peerRows.boxed.label), helper: at(peerRows.helper.label),
        report: at(peerRows.report.label), notice: peerRows.notice.holder.querySelectorAll('[data-cce-ts]').length, mine: labelOf(peerRows.mine) };
    }
  };
  /* Idle starts once the boot has finished, judged by the sweep count holding still for a second after the first sweep
     - a fixed moment would sometimes land before the script had put its controls in, and a count still at zero is a
     script that has not started rather than one that has stopped. A page that never holds still starts at the cap
     instead, and is counted as it is. */
  /* With efforts, the quiet spell counts only once they are in. They arrive by way of the revision probe, and when that
     answers is the browser's business: on a slow runner it answered after a second of quiet had already been counted,
     and the sweeps that applied them were then read as a page that never went idle. */
  var effortsIn = function(){
    if (!CFG.efforts) return true;
    var c = document.getElementById('cce-effort');
    return !!c && String(getComputedStyle(c).getPropertyValue('--cce-effort')).length > 0;
  };
  var settle = function(lastN, quiet, waited){
    var n = snap().n, ready = effortsIn();
    if (ready && CFG.efforts && R.effortsAt === undefined) R.effortsAt = waited;
    quiet = n > 0 && n === lastN && ready ? quiet + 1 : 0;
    if (quiet >= 5 || waited >= CFG.settleCapMs) { R.settledAfter = waited; R.bootSweeps = n; return idle(); }
    later(200, function(){ settle(n, quiet, waited + 200); });
  };
  var idle = function(){
    a = snap(); mut.on = true;
    /* Stylesheets coming and going in the head while the page is otherwise idle, as reloading one does. */
    if (CFG.headChurn) {
      for (var c = 0; c < 6; c++) later(200 + c * 400, function(){
        var l = document.createElement('link');
        l.rel = 'stylesheet';
        l.href = 'data:text/css,';
        document.head.appendChild(l);
        later(100, function(){ if (l.parentNode) l.parentNode.removeChild(l); });
      });
    }
    /* The extension saying the revision moved, at these times after the page has settled. */
    (CFG.nudges || []).forEach(function(ms){ later(ms, nudge); });
    later(CFG.idleMs, function(){
      b = snap(); mut.on = false;
      R.idleSweeps = b.n - a.n; R.idleDoc = b.doc - a.doc;
      R.idleChild = mut.child; R.idleAttr = mut.attr; R.idleChars = mut.chars; R.idleText = b.text - a.text;
      R.asks = PROBES.asks; R.fetches = PROBES.fetches; R.svgImages = PROBES.svgImages; R.cssLoads = PROBES.cssLoads;
      // The page's own observers; the harness's, the one that watches attributes, is left out.
      R.observed = OBSERVED.filter(function(o){ return !o.attributes; });
      var clock = document.querySelector('[data-cce-toolclock]');
      R.clockText = clock && clock.style.display === 'block' ? clock.innerText : '';
      R.clockWrites = CLOCK.writes; R.clockLayouts = CLOCK.layouts;
      /* For each reply, which child carries the figures - the reply's duration is the one figure every reply has. */
      R.quietRows = Array.prototype.map.call(document.querySelectorAll('[data-cce-quiet="1"]'), function(e){ return e.style.display; });
    R.quietFolds = Array.prototype.map.call(document.querySelectorAll('[data-testid="focus-fold-row"]'), function(e){ return e.style.display || 'shown'; });
    // How many thinking rows and replies of the quiet answers are still drawn.
    R.thinkingShown = Array.prototype.filter.call(document.querySelectorAll('[data-harness-thinking]'), function(e){
      return e.getClientRects().length > 0;
    }).length;
    R.quietShown = Array.prototype.filter.call(document.querySelectorAll('[data-testid="assistant-message"]'), function(m){
      return m.getClientRects().length > 0 && /^\s*-?\s*$/.test(m.textContent);
    }).length;
      R.figuresAt = [];
      var replyEls = document.querySelectorAll('[data-testid="assistant-message"]');
      for (var fi = 0; fi < replyEls.length; fi++) {
        var kids = replyEls[fi].children, at = -1;
        for (var fk = 0; fk < kids.length && at < 0; fk++) {
          var lab = kids[fk].querySelector('[data-cce-ts]') || (kids[fk].hasAttribute('data-cce-ts') ? kids[fk] : null);
          if (lab && /\d+s|\d+m/.test(lab.getAttribute('data-cce-ts') || '') && /\u00b7|opus/.test(lab.getAttribute('data-cce-ts'))) at = fk;
        }
        R.figuresAt.push(at);
      }
      readTimes('');
      if (CFG.fired && firedBox) {
        var said = firedBox.querySelector('[data-sender]'), afterFired = [].slice.call(document.querySelectorAll('[data-testid="assistant-message"]')).pop();
        var firstLabel = afterFired && afterFired.querySelector('[data-cce-ts]');
        R.fired = { listed: tocRows().filter(function(t){ return /Wake-up check/.test(t); }).length, rows: tocRows().length, mark: labelOf(firedBox),
          reply: firstLabel ? firstLabel.getAttribute('data-cce-ts') : null, senderFill: getComputedStyle(said).backgroundImage };
      }
      if (CFG.notice) {
        var replied = [].slice.call(document.querySelectorAll('[data-testid="assistant-message"]')).pop();
        var noted = replied && replied.querySelector('[data-cce-ts]');
        R.noticeLabel = noted ? noted.getAttribute('data-cce-ts') : null;
      }
      R.viewButton = !!document.querySelector('[data-cce-view]');
      var fb = document.querySelector('[data-cce-focus-btn]');
      R.focusButton = !!fb;
      R.focusLabel = fb ? fb.getAttribute('aria-label') : '';
      if (CFG.efforts) {
        var effLinks = document.querySelectorAll('link[href*="effort"]'), carrier = document.getElementById('cce-effort');
        R.effortLinks = effLinks.length;
        R.effortHref = effLinks.length ? effLinks[0].getAttribute('href') : '';
        R.carrierValue = carrier ? String(getComputedStyle(carrier).getPropertyValue('--cce-effort')).length : -1;
        R.base = (document.querySelector('link[href*="index.css"]') || {}).href || '';
        if (window.__cceDebug) R.debug = window.__cceDebug;
        R.labels = [];
        var all = document.querySelectorAll('[data-testid="assistant-message"]');
        for (var q = 0; q < all.length; q++) {
          var marked = all[q].querySelector('[data-cce-ts]');
          R.labels.push(marked ? marked.getAttribute('data-cce-ts') : null);
        }
      }
      a = snap();
      grow(0);
    });
  };
  /* A reply growing, which is what drives sweeps in use. */
  var grow = function(k){
    if (k === CFG.grows) return later(400, grown);
    var s = document.createElement('span');
    s.appendChild(document.createTextNode(' more'));
    lastRow.appendChild(s);
    later(300, function(){ grow(k + 1); });
  };
  var grown = function(){
    b = snap();
    var s = stats(), last = s && s.last;
    R.growSweeps = b.n - a.n; R.growCdp = b.cdp - a.cdp; R.growQsa = b.qsa - a.qsa; R.growDoc = b.doc - a.doc; R.growUserText = b.userText - a.userText; R.growText = b.text - a.text;
    R.growDates = b.dates - a.dates; R.growGcs = b.gcs - a.gcs;
    R.fiber = last ? last.fiber : -1; R.full = last ? last.full : -1;
    R.msgs = last ? last.msgs : -1; R.bubbles = last ? last.bubbles : -1;
    a = snap();
    addTurn();
    later(800, rebuilt);
  };
  /* A new prompt, which is what rebuilds the contents list. */
  var rebuilt = function(){
    b = snap();
    R.rebuildSweeps = b.n - a.n; R.rebuildCdp = b.cdp - a.cdp;
    R.prompts = CFG.turns + 1; R.compactions = compactions;
    next();
  };
  /* What a run asks for beyond the three phases, one step after another; each calls next() when it is done. */
  var STEPS = [];
  var next = function(){ var s = STEPS.shift(); if (s) s(); else finish(); };
  /* The button pressed once: what it asked of the panel, and what it says afterwards. */
  var clickFocus = function(){
    var fb = document.querySelector('[data-cce-focus-btn]');
    if (!fb) { R.clicked = false; return next(); }
    fb.click();
    later(900, function(){
      R.clicked = true; R.focusCalls = focusCtx.calls.slice(); R.focusAfter = focusCtx.on;
      R.focusLabelAfter = fb.getAttribute('aria-label');
      next();
    });
  };
  var foldByHand = function(){
    var fb = document.querySelector('[data-cce-focus-btn]');
    if (!fb) { R.handFolds = null; return next(); }
    var state = function(){ return { fold: fb.getAttribute('data-cce-fold'), label: fb.getAttribute('aria-label'), opacity: fb.style.opacity }; };
    var before = state();
    fb.click();
    later(900, function(){
      R.handFolds = { before: before, after: state(), calls: focusCtx.calls.slice(), on: focusCtx.on,
        open: handRows.map(function(r){ return r.getAttribute('aria-expanded'); }) };
      next();
    });
  };
  /* Switch, then read the newest reply's figures and the info box. */
  var newestBlock = function(){
    var rs = document.querySelectorAll('[data-testid="assistant-message"]'), last = rs[rs.length - 1];
    return last && last.children[CFG.panelStamp ? 1 : 0];
  };
  var switched = function(){
    R.labelBeforeSwitch = labelOf(newestBlock());
    switchSession();
    later(1500, function(){
      R.labelAfterSwitch = labelOf(newestBlock());
      var info = document.querySelector('[data-cce-info]');
      if (info) info.click();
      later(300, function(){
        var box = document.getElementById('cce-info');
        R.infoAfterSwitch = box ? box.textContent : '';
        next();
      });
    });
  };
  var countHidden = function(){
    var all = document.querySelectorAll('[data-testid="assistant-message"], [class*="userMessage_"]'), n = 0;
    for (var i = 0; i < all.length; i++) if (all[i].style.display === 'none') n++;
    return n;
  };
  var railShown = function(){ var r = document.getElementById('cce-toc-rail'); return !!r && r.style.display !== 'none'; };
  var tocRows = function(){
    var p = document.getElementById('cce-toc'), l = p && p.children[1];
    return l ? Array.prototype.map.call(l.children, function(r){ return r.textContent; }) : [];
  };
  var drawn = function(e){ return e.getClientRects().length > 0; };
  var stopIn = function(){ return stopLine ? { line: drawn(stopLine), box: drawn(stopLine.parentElement) } : null; };
  var roomIn = function(){
    var hs = document.querySelectorAll('[data-harness-holder]');
    return { holders: hs.length, holdersDrawn: Array.prototype.filter.call(hs, drawn).length,
      folds: Array.prototype.map.call(document.querySelectorAll('[data-harness-fold]'), function(e){
        return e.getAttribute('data-harness-fold') + ':' + (drawn(e) ? 'shown' : 'hidden');
      }) };
  };
  /* One sub-agent picked in the view filter as a person does it: the button, then the agent's row in its menu. */
  var pickView = function(){
    var btn = document.querySelector('[data-cce-view]');
    if (btn) btn.click();
    var rows = document.querySelectorAll('#cce-view-menu > div'), row = null;
    for (var i = 0; i < rows.length; i++) if (rows[i].textContent === 'Survey the hooks') row = rows[i];
    R.picked = !!row;
    if (row) row.click();
    later(600, function(){
      R.hiddenInView = countHidden(); R.railInView = railShown(); R.tocInView = tocRows();
      var copies = document.querySelectorAll('[data-pinned-line]');
      R.copiesInView = { all: copies.length, hidden: Array.prototype.filter.call(copies, function(c){ return c.style.display === 'none'; }).length };
      R.taskLineInView = taskLine ? taskLine.style.display : null;
      R.stopInView = stopIn();
      R.roomInView = roomIn();
      next();
    });
  };
  var otherViews = function(){
    pickRow('Main');
    later(600, function(){
      R.roomInMain = roomIn(); R.stopInMain = stopIn();
      pickRow('All');
      later(600, function(){ R.roomInAll = roomIn(); R.stopInAll = stopIn(); next(); });
    });
  };
  /* All picked again after the sub-agent's view: once from the end of the list, with a turn arriving while the view is
     on, and once from a third of the way down. Each trip records the list's scroll position in the view and back on
     All. */
  var pickRow = function(label){
    var btn = document.querySelector('[data-cce-view]');
    if (btn) btn.click();
    var rows = document.querySelectorAll('#cce-view-menu > div');
    for (var i = 0; i < rows.length; i++) if (rows[i].textContent === label) { rows[i].click(); return true; }
    return false;
  };
  var viewBack = function(){
    var sc = document.getElementById('list'), gap = function(){ return Math.round(sc.scrollHeight - sc.scrollTop - sc.clientHeight); };
    var trip = function(from, during, done){
      sc.scrollTop = from;
      later(300, function(){
        var picked = pickRow('Survey the hooks');
        later(400, function(){
          var inView = Math.round(sc.scrollTop);
          if (during) during();
          later(400, function(){
            var back = pickRow('All');
            later(1500, function(){ done({ picked: picked && back, inView: inView, top: Math.round(sc.scrollTop), gap: gap() }); });
          });
        });
      });
    };
    trip(sc.scrollHeight, addTurn, function(fromEnd){
      var mid = Math.round((sc.scrollHeight - sc.clientHeight) / 3);
      trip(mid, null, function(fromMid){ R.viewBack = { fromEnd: fromEnd, mid: mid, fromMid: fromMid }; next(); });
    });
  };
  /* Switches turned off while the page is open, as the extension does it (a new live stylesheet and revision number),
     then a check of what remains: the times, what the view hid, the contents rail and its keys, and the footer
     controls. */
  var controls = function(){
    return ['info', 'mute', 'focus-btn', 'view'].filter(function(k){ return !!document.querySelector('[data-cce-' + k + ']'); });
  };
  /* The next-message key, pressed with the conversation scrolled to the top. */
  var pressNext = function(done){
    var sc = document.getElementById('list');
    sc.scrollTop = 0;
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '.', bubbles: true }));
    later(400, function(){ done(sc.scrollTop !== 0); });
  };
  var tags = function(){
    var ls = document.querySelectorAll('[data-cce-ts]'), n = 0;
    for (var i = 0; i < ls.length; i++) if (ls[i].getAttribute('data-cce-ts').indexOf('#') >= 0) n++;
    return n;
  };
  var flipped = function(){
    R.railBeforeFlip = railShown(); R.controlsBeforeFlip = controls();
    readTimes('BeforeFlip'); R.tagsBeforeFlip = tags();
    pressNext(function(moved){
      R.keyMovedBeforeFlip = moved;
      later(1500, function(){
        document.documentElement.setAttribute('data-cce-test-flip', '');
        window.__cceTestRev = 2;
        nudge();
        later(4500, function(){
          readTimes('AfterFlip'); R.tagsAfterFlip = tags();
          R.hiddenAfterFlip = countHidden(); R.railAfterFlip = railShown(); R.controlsAfterFlip = controls();
          R.taskLineAfterFlip = taskLine ? taskLine.style.display : null;
          R.roomAfterFlip = roomIn();
          pressNext(function(movedAfter){ R.keyMovedAfterFlip = movedAfter; next(); });
        });
      });
    });
  };
  /* The oldest reply, settled long since, drawn again: its new rows have to get their marks. */
  var redrawn = function(){
    var first = document.querySelector('[data-testid="assistant-message"]');
    var before = Array.prototype.map.call(first.children, labelOf), ours0 = COUNT.ours;
    var rows = redrawReply(first);
    later(1500, function(){
      R.redrawn = { before: before, settled: first.getAttribute('data-cce-settled') || '', after: rows.map(labelOf), ours: COUNT.ours - ours0 };
      next();
    });
  };
  /* Focus view as Claude Code draws it: most replies taken off the page and the rest left in place, then all put back.
     The ones that stayed were worked out again while the page held few replies; back among the settled ones, they keep
     their marks. */
  var foldedBack = function(){
    var all = Array.prototype.slice.call(document.querySelectorAll('[data-testid="assistant-message"]'));
    var away = [];
    all.forEach(function(m, i){
      if (i % 3 === 2) return;
      var spot = document.createComment('folded');
      m.parentNode.replaceChild(spot, m);
      away.push([spot, m]);
    });
    later(1500, function(){
      away.forEach(function(p){ p[0].parentNode.replaceChild(p[1], p[0]); });
      later(1500, function(){
        var settled = 0, marked = 0;
        for (var i = 2; i < all.length - 60; i += 3) {
          settled++;
          var kids = all[i].children;
          if (TIME.test(labelOf(kids[kids.length - 1]))) marked++;
        }
        R.foldedBack = { settled: settled, marked: marked };
        next();
      });
    });
  };
  /* The footer controls, left to right, up to the permission-mode selector. */
  var controlRow = function(){
    var send = document.querySelector('button[type="submit"]'), out = [];
    for (var n = send && send.previousElementSibling && send.previousElementSibling.previousElementSibling; n; n = n.previousElementSibling) {
      var k = ['info', 'focus-btn', 'mute', 'view'].filter(function(a){ return n.hasAttribute('data-cce-' + a); })[0];
      if (k) out.unshift(k);
    }
    return out;
  };
  /* The info button is moved to the end of the row, where a redraw of the panel's row can leave it, and the row is read
     again 1.5 s later. */
  var reorder = function(){
    var before = controlRow(), info = document.querySelector('[data-cce-info]'), mode = document.querySelector('button[type="submit"]').previousElementSibling;
    if (info && mode) mode.parentElement.insertBefore(info, mode);
    var moved = controlRow();
    later(1500, function(){ R.reorder = { before: before, moved: moved, after: controlRow() }; next(); });
  };
  /* Puts the panel out of sight, as for a tab behind another one: no animation frames run. Meanwhile the mute button
     is removed from the page; it comes back only once the panel is in sight again. */
  var hidden = function(){
    var real = window.requestAnimationFrame, held = [];
    window.requestAnimationFrame = function(cb){ held.push(cb); return held.length; };
    var mute = document.querySelector('[data-cce-mute]');
    if (mute) mute.parentNode.removeChild(mute);
    var h0 = snap();
    later(3500, function(){
      var h1 = snap();
      R.hidden = { doc: h1.doc - h0.doc, sweeps: h1.n - h0.n, mute: !!document.querySelector('[data-cce-mute]') };
      window.requestAnimationFrame = real;
      held.forEach(function(cb){ real(cb); });
      later(1500, function(){ R.hidden.muteBack = !!document.querySelector('[data-cce-mute]'); next(); });
    });
  };
  /* The text of your newest message is changed in place, and the list is read again 1.2 s later. */
  var editNewest = function(){
    var rows = tocRows(), us = document.querySelectorAll('[class*="userMessage_"]:not([data-pinned-line]) span'), last = us[us.length - 1];
    if (last && last.firstChild) last.firstChild.nodeValue = 'question changed where it stands';
    later(1200, function(){ var after = tocRows(); R.editNewest = { before: rows[rows.length - 1] || '', after: after[after.length - 1] || '' }; next(); });
  };
  /* Opens the list of your messages and grows a reply under it, counting the reads of the send button's position, each
     of which lays the page out. */
  var tocFit = function(){
    var send = document.querySelector('button[type="submit"]'), real = send.getBoundingClientRect, reads = 0;
    send.getBoundingClientRect = function(){ reads++; return real.call(this); };
    var handle = document.querySelector('#cce-toc-rail') && document.querySelector('#cce-toc-rail').children[2];
    if (handle) handle.click();
    var panel = document.getElementById('cce-toc'), opened = panel && panel.style.display, atOpen = reads, height = panel ? panel.style.maxHeight : '';
    var n = 0, from = 0, grow = function(){
      if (!n) from = reads;
      if (n++ < 5) { var s = document.createElement('span'); s.textContent = ' more'; lastRow.appendChild(s); return later(300, grow); }
      var sweptReads = reads - from;
      later(300, function(){
        R.tocFit = { opened: opened, atOpen: atOpen, sweptReads: sweptReads, height: height };
        send.getBoundingClientRect = real;
        next();
      });
    };
    later(300, grow);
  };
  if (CFG.tocFit) STEPS.push(tocFit);
  if (CFG.editNewest) STEPS.push(editNewest);
  /* Takes the mute button out just as a reply grows, so that a sweep runs right before the timer adds it again, and
     records the order of the controls when it is back and a while later. */
  var muteBack = function(){
    var mute = document.querySelector('[data-cce-mute]'), row = mute && mute.parentElement, atAdd = null;
    if (!mute) { R.muteBack = null; return next(); }
    var ob = new MutationObserver(function(rs){
      rs.forEach(function(r){
        Array.prototype.forEach.call(r.addedNodes, function(n){
          if (!atAdd && n.nodeType === 1 && n.hasAttribute('data-cce-mute')) { atAdd = 'pending'; setTimeout(function(){ atAdd = controlRow(); }, 0); }
        });
      });
    });
    ob.observe(row, { childList: true });
    row.removeChild(mute);
    var s = document.createElement('span'); s.textContent = ' more'; lastRow.appendChild(s);
    later(1600, function(){ ob.disconnect(); R.muteBack = { atAdd: atAdd, after: controlRow() }; next(); });
  };
  if (CFG.muteBack) STEPS.push(muteBack);
  if (CFG.reorder) STEPS.push(reorder);
  if (CFG.hidden) STEPS.push(hidden);
  if (CFG.clickFocus) STEPS.push(clickFocus);
  if (CFG.handFolds) STEPS.push(foldByHand);
  if (CFG.redraw) STEPS.push(redrawn);
  if (CFG.foldBack) STEPS.push(foldedBack);
  if (CFG.switchSession) STEPS.push(switched);
  if (CFG.pickView) STEPS.push(pickView);
  if (CFG.otherViews) STEPS.push(otherViews);
  if (CFG.viewBack) STEPS.push(viewBack);
  /* Claude Code's row taken out of its box, and the sub-agent's message off the page. */
  var peerGone = function(){
    var p = peerRows;
    p.boxed.row.parentNode.removeChild(p.boxed.row);
    p.helper.holder.parentNode.removeChild(p.helper.holder);
    later(1500, function(){
      R.peerGone = { head: p.boxed.head.getAttribute('data-cce-ts') || '', helper: p.helper.label.getAttribute('data-cce-ts') || '',
        report: p.report.label.getAttribute('data-cce-ts') || '' };
      next();
    });
  };
  if (CFG.peerRows && CFG.peerGone) STEPS.push(peerGone);
  /* The info box as it opens, for a run with groups of edits stopped. */
  var infoNow = function(){
    var info = document.querySelector('[data-cce-info]');
    if (info) info.click();
    later(300, function(){ var box = document.getElementById('cce-info'); R.infoNow = box ? box.textContent : ''; next(); });
  };
  if (CFG.infoNow) STEPS.push(infoNow);
  if (CFG.flip) STEPS.push(flipped);
  later(500, function(){ settle(-1, 0, 500); });
`;

/* Custom properties for the switches a run turns off: either in a page style from the start, or in the live stylesheet
   behind an attribute that a flip adds to the root. */
const offRules = (keys) => (keys || []).map((k) => `--cce-off-${k}:1;`).join('');

/* What the live stylesheet carries for groups of edits that stopped (src/edit-groups.js, liveCss in src/webview.js). */
const stoppedRules = (names) => {
  const g = require('../src/edit-groups'), all = g.closure(names);
  return ':root{' + offRules(g.switchesOff(all)) + `--cce-stopped:${JSON.stringify(g.labelsOf(all).join(', '))};}`;
};

/* The panel's own stylesheet, in either look (claudeCode.newLook). */
const panelCss = (cfg) => (cfg.newLook ? 'newLook.css' : 'index.css');

function page(cfg, script) {
  // With efforts or a flip, the page is pointed at its own folder as the panel's, which is where they are read from.
  /* The policy has the shape of the panel's: nothing allowed by default, so in particular no fetch() at all. */
  return '<!doctype html><html><head>'
    + '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; '
    + 'style-src file: data: \'unsafe-inline\'; img-src file: data:; font-src file: data:">'
    + (cfg.efforts || cfg.flip ? `<link rel="stylesheet" href="${panelCss(cfg)}">` : '')
    /* The theme colour of the bar on the user's messages; without it the bar's declaration has no value. */
    + (cfg.newLook ? '<style>:root{--vscode-focusBorder:#0078d4}</style>' : '')
    /* Claude Code's new look gives the line at the top of such a box the panel's background, which for a message not
       typed is the panel's root colour. */
    + (cfg.fired ? '<style>[data-not-typed]{--prompt-fill:rgb(31, 31, 31);--blur:4px}'
      + '[data-sender]{position:sticky;top:0;background:linear-gradient(var(--prompt-fill) calc(100% - 1px - var(--blur)),transparent)}</style>' : '')
    + (cfg.offSwitches ? '<style>:root{' + offRules(cfg.offSwitches) + '}</style>' : '')
    + (cfg.stopped ? '<style>' + stoppedRules(cfg.stopped) + '</style>' : '')
    + '</head><body><pre id="out"></pre>'
    + '<div id="list" style="overflow-y:auto;height:600px"></div>'
    + '<form><div class="inputRow_r1">'
    + '<button type="button" class="menuButton_x1">m</button>'
    + '<button type="button" class="usageButtonV2_u7" aria-label="40% of context used">40%</button>'
    + '<div class="mode_m2">mode</div><button type="submit" data-permission-mode="default">send</button>'
    + '</div></form>'
    + '<script>var CFG = ' + JSON.stringify(cfg) + ';' + SETUP + '</script>'
    + '<script>' + script + '</script>'
    + '<script>' + PHASES + '</script>'
    + '</body></html>';
}

/**
 * Run one simulated panel to completion. `cfg`: turns, compactEvery, focus, focusCtx, clickFocus, handFolds, subagent,
 * subagentTurn, switchSession, offSwitches (off from the start), pickView, viewBack, flip (switches turned off later),
 * listMessages and foldFirst (the session's message list, and how many replies have no row), redraw (the oldest reply's
 * rows drawn again), foldBack (most replies taken off the page and put back), editNewest (the newest message's text
 * changed in place), tocFit (the list of your messages open while a reply grows), fired (a prompt fired by a timer, in
 * the new look), muteBack (the mute button taken out as a reply grows), reorder (a footer control put out of order),
 * hidden (the panel out of sight for a while), notice (the origin of a message with no box, and a reply to it, after
 * the last turn; needs listMessages), noticeMeta and noticeAfter (that message marked notAPrompt, and put after a
 * tool's result or a tool call), taskLine (Claude Code's line in a user message of the main thread that a
 * background command has ended), stopLine (a "Tool interrupted" line there), holders (each of your messages and those
 * lines inside a padded container), ownFolds (one fold row for the main thread and one for the sub-agent), otherViews
 * (Main and All picked after pickView), peerRows (rows of messages from other conversations) and peerGone (two of them
 * taken off afterwards), and the phase lengths. Resolves to the page's counts or { error }.
 */
const DEFAULTS = { turns: 100, compactEvery: 20, focus: true, subagent: true, settleCapMs: 6000, idleMs: 3000, grows: 8 };

function run(browser, cfg, script) {
  const full = Object.assign({}, DEFAULTS, cfg);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cce-page-'));
  try {
    const file = path.join(dir, 'panel.html');
    fs.writeFileSync(file, page(full, script || require('../src/webview').SCRIPT));
    if (full.efforts) {
      const wv = require('../src/webview');
      fs.writeFileSync(path.join(dir, panelCss(full)), '');
      fs.writeFileSync(path.join(dir, 'claude-code-extras.rev.svg'),
        `<svg xmlns="http://www.w3.org/2000/svg" width="1" height="${full.efforts.height || 7}"></svg>`);
      fs.writeFileSync(path.join(dir, wv.EFFORT_PREFIX + full.efforts.sid + '.css'), full.efforts.css);
    }
    if (full.flip) {
      const wv = require('../src/webview');
      fs.writeFileSync(path.join(dir, panelCss(full)), '');
      if (!full.efforts) {
        fs.writeFileSync(path.join(dir, 'claude-code-extras.rev.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="7"></svg>');
      }
      fs.writeFileSync(path.join(dir, 'claude-code-extras.css'), `:root[data-cce-test-flip]{${offRules(full.flip)}}\n` + wv.liveCss({ enabled: true }));
    }
    const steps = (full.muteBack ? 2000 : 0) + (full.tocFit ? 2500 : 0) + (full.editNewest ? 1500 : 0) + (full.reorder ? 2000 : 0) + (full.hidden ? 5500 : 0) + (full.clickFocus ? 1000 : 0) + (full.handFolds ? 1000 : 0) + (full.switchSession ? 2000 : 0) + (full.pickView ? 1000 : 0) + (full.otherViews ? 1500 : 0)
      + (full.viewBack ? 6000 : 0)
      + (full.flip ? 8500 : 0) + (full.redraw ? 2000 : 0) + (full.foldBack ? 3500 : 0) + (full.peerGone ? 2000 : 0) + (full.infoNow ? 1000 : 0);
    const budget = full.settleCapMs + full.idleMs + full.grows * 300 + 3000 + steps;
    /* No --user-data-dir. Headless already starts from a temporary profile of its own, which is what keeps it apart
       from a browser the person is using; naming a directory instead makes it set that up as a lasting profile, and
       that first-run setup held every run here until the process was killed. */
    const r = cp.spawnSync(browser, ['--headless=new', '--no-sandbox', '--disable-gpu',
      '--virtual-time-budget=' + budget, '--dump-dom', 'file://' + file], { encoding: 'utf8', timeout: 120000 });
    const at = (r.stdout || '').indexOf(MARK);
    if (at === -1) return { error: 'no result in the page (exit ' + r.status + (r.error ? ', ' + r.error.message : '') + ')' };
    const json = r.stdout.slice(at + MARK.length, r.stdout.indexOf('<', at));
    return JSON.parse(json.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, '\u00a0').replace(/&amp;/g, '&'));
  } catch (e) {
    return { error: e.message };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

module.exports = { findBrowser, run, DEFAULTS };
