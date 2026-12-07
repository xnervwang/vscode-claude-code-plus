// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

// The sweep itself, and what starts it. Runs last, so every function it calls is assigned.
// Fragment of the in-page script - see README.md in this folder.

  /*
   * The directory row already built for a message of yours, kept against the block it was read from.
   *
   * A message that is not the newest cannot change its text, its time or its place again, so building its row a second
   * time can only produce the same answer. Keeping it removes a closure, a walk for its text and an object from every
   * sweep for every message you have ever sent - which at four sweeps a second is the part that grew with the length of
   * the conversation. Weak, so nothing is held after the panel drops the block.
   */
  var PROMPT_OF = new WeakMap();
  /* Contents-list entries for a sub-agent reply's tool calls, saved when the reply is fully processed so that a settled
     reply keeps its calls listed (as UUIDS_OF does for efforts). */
  var ACTS_OF = new WeakMap();
  /* The owner of each of the panel's lines in a user message (META, INTERRUPTED), which cannot change. */
  var OWNER_OF = new WeakMap();
  /* The uuid of the message each new-look copy (PINNED) stands for, kept once found so that later sweeps skip the walk
     up React's tree (ctxOf). */
  var COPY_OF = new WeakMap();
  /* The text of your newest block. onMutations marks it to be read again when a change lands in it, so a sweep reads
     the text in full only while it is changing. */
  var LIVE_TEXT = { el: null, line: '', sup: false, stale: true };

  // A line that begins with what used to follow the time: the tag's or the figures' own leading space goes with it.
  var lead = function(v){ return v ? v.replace(/^\s+/, '') : v; };

  /*
   * Clear every cached result so that it is recomputed: the rows for your messages, the owner and settled marks on
   * replies, and the marks inside those replies. The existing marks go back into `marked`, so any the sweep does not
   * produce again are removed at its end.
   */
  var resetMarks = function(){
    PROMPT_OF = new WeakMap();
    PEER_MSG_OF = new WeakMap();
    var owned = document.querySelectorAll('[' + OWNER_ATTR + ']');
    for (var i = 0; i < owned.length; i++) { owned[i].removeAttribute(OWNER_ATTR); owned[i].removeAttribute(SETTLED_ATTR); }
    var held = document.querySelectorAll('[' + ATTR + ']');
    for (var k = 0; k < held.length; k++) marked.add(held[k]);
  };
  /* One reply worked out again on the next sweep, as resetMarks does for all of them. A settled reply's marks were taken
     out of `marked`, so they go back in, and any the next sweep does not produce again are removed. */
  var unsettle = function(msg){
    if (!msg.hasAttribute(OWNER_ATTR)) return;
    if (msg.getAttribute(SETTLED_ATTR) === '1') {
      var held = msg.querySelectorAll('[' + ATTR + ']');
      for (var k = 0; k < held.length; k++) marked.add(held[k]);
    }
    msg.removeAttribute(OWNER_ATTR);
    msg.removeAttribute(SETTLED_ATTR);
  };
  /*
   * A settled reply is not visited again, so an element the panel draws anew inside one keeps no mark: in a reopened
   * conversation, the panel draws tool rows again after their replies have settled. So a change of structure inside a
   * reply unsettles it.
   */
  /* A reply is unsettled at most once per batch, since unsettling it again does nothing; so only a change in a reply
     not yet seen in this batch is checked for whether it is one of ours. */
  var unsettleRedrawn = function(records){
    var met = null;
    for (var i = 0; i < records.length; i++) {
      var rec = records[i];
      if (rec.type !== 'childList') continue;
      var t = rec.target, el = t && (t.nodeType === 1 ? t : t.parentElement);
      var msg = el && el.closest ? el.closest(ASSIST) : null;
      if (!msg || (met && met.has(msg)) || oursOnly(rec)) continue;
      unsettle(msg);
      (met || (met = new Set())).add(msg);
    }
  };
  /* Switches that affect a mark's content. Marks are cached, so a change to one of these, or to the marks switch
     itself, recomputes everything on that sweep; otherwise only the newest message and the last LIVE_TAIL replies would
     update. */
  var MARK_SWITCHES = ['timestamps', 'subAgentTags', 'replyDuration', 'contextShare', 'cost', 'modelName'];
  var markSig = '';
  var marksFollowSwitches = function(){
    var s = isOn() ? '1' : '0';
    for (var i = 0; i < MARK_SWITCHES.length; i++) s += isOff(MARK_SWITCHES[i]) ? '1' : '0';
    if (s === markSig) return;
    if (markSig) resetMarks();
    markSig = s;
  };

  // Look the session up with one walk up from the first of these nodes found (useSession, 25-session.js); the chimes,
  // the figures and the footer use it too. The footer toolbar also has the session as a prop and is the only seed in an
  // empty conversation; without it the info button and the chimes would have no session until the first message.
  // Every sweep does this, marks on or off, and so does the page's timer below: a tab out of sight gets no animation
  // frames and so no sweeps, and a page that never found its conversation there would never say that it listens for
  // answers (91-answer.js), which a supervisor's messages wait for.
  var followSession = function(first){
    var seed = first || document.querySelector(ASSIST) || sendButton();
    var found = seed ? findSession(seed) : null;
    if (found && found !== sessionRef) useSession(found);
    try { answersFollow(); } catch (e) {}
  };

  /*
   * The elements a sweep goes through, from one walk of the page: your messages, their pinned copies, the replies, the
   * panel's lines in user messages, the compaction blocks and the labels of messages from other conversations. One walk
   * serves all of them, since none of the selectors has a fast path. The tests below are the selectors' own, an element
   * may pass more than one, and each list keeps document order, which turnStartFor's binary search depends on.
   */
  var PAGE_PARTS = [USER, PINNED, ASSIST, META, INTERRUPTED, COMPACT, PEER_LABEL].join(',');
  var pageParts = function(){
    var all = document.querySelectorAll(PAGE_PARTS), out = { users: [], pinned: [], replies: [], metas: [], compacts: [], peers: [] };
    for (var i = 0; i < all.length; i++) {
      var el = all[i], cls = el.getAttribute('class') || '';
      if (cls.indexOf('userMessage_') >= 0) (el.hasAttribute('data-pinned-line') ? out.pinned : out.users).push(el);
      if (el.getAttribute('data-testid') === 'assistant-message') out.replies.push(el);
      if (cls.indexOf('metaMessage_') >= 0 || cls.indexOf('interruptedMessage_') >= 0) out.metas.push(el);
      if (el.localName === 'details' && cls.indexOf('compact') >= 0) out.compacts.push(el);
      if (cls.indexOf('label_') === 0 && el.matches(PEER_LABEL)) out.peers.push(el);
    }
    return out;
  };
  /* When a sweep last placed the footer controls and last fed the plan bar and the boxes of messages from other
     conversations, which the page's timer then leaves alone for a while (boot). */
  var controlsAt = 0, fedAt = 0;

  var stamp = function(){
    var tA = clock(), wF = WALK.fiber, wT = WALK.text;
    var parts = pageParts(), bubbles = parts.users, groups = new Map();
    followSession(bubbles[0]);
    viewFilterOff();
    try { imgFollowSwitch(); imgFollowSession(); } catch (e) {}
    try { wireStewardLinks(); wireConversationLinks(); mentionsFollow(); askConversations(); } catch (e) {}
    try { wirePlanBar(); ensurePlanBar(); } catch (e) {}
    try { modelFollow(); } catch (e) {}
    try { peerSweep(); } catch (e) {}
    fedAt = Date.now();
    try { wakeSweep(); } catch (e) {}
    try { labelFollow(); } catch (e) {}
    marksFollowSwitches();
    try { supSweep(bubbles); } catch (e) {}
    if (!isOn()) { sweep(); return; }
    try { keptFollow(); } catch (e) {}
    if (sessionRef) indexTitles(sessionRef);
    for (var i = 0; i < bubbles.length; i++) {
      // A row already built for a block carries the block's message, so only the blocks without one are walked up to it.
      var b = bubbles[i], kept = PROMPT_OF.get(b), msg = kept ? kept.message : ctxOf(b).message;
      if (!msg) continue;
      var g = groups.get(msg); if (!g) { g = []; groups.set(msg, g); }
      g.push(b);
    }
    var tB = clock();
    var prompts = [], lastBubble = bubbles.length ? bubbles[bubbles.length - 1] : null, markOf = {};
    groups.forEach(function(list, m){
      /*
       * One row for each thing you said, not one for each message you sent.
       *
       * Send two lines in quick succession and they arrive as a single message carrying two blocks of text - the panel
       * draws a box for each, so two appear on screen. Marking the message rather than the blocks then gave the first
       * box a time and left the second without one, and put a single row in the list of your messages for the two. The
       * replies have always been marked per block, so this is the side that was out of step.
       *
       * Only the newest message is built; the rest are recalled against the block they were read from. What still
       * happens for every block on every sweep is the mark and the owner, and neither is optional: the set of marked
       * elements is rebuilt each sweep and anything missing from it has its mark stripped, and a view switch reaches a
       * message only through applyOwner.
       */
      var live = list.indexOf(lastBubble) >= 0, mark = '';
      for (var bi = 0; bi < list.length; bi++) {
        var b = list[bi];
        applyOwner(b, 'main');
        var row = live ? null : PROMPT_OF.get(b);
        if (!row) {
          var sup, line, newest = b === lastBubble;
          if (newest && LIVE_TEXT.el === b && !LIVE_TEXT.stale) { line = LIVE_TEXT.line; sup = LIVE_TEXT.sup; }
          else {
            sup = !!supBadgeOf(b);
            line = supHeadOf(b) ? supRowText(b, newest) : textOf(b, newest);
            if (newest) LIVE_TEXT = { el: b, line: line, sup: sup, stale: false };
          }
          // An attachment or image has no text line and gets no row; a message that is only an attachment still gets
          // its mark from the block below. `null` until built, since an empty mark is valid and must not be rebuilt
          // every sweep. The message is kept for grouping the blocks; syncMap adds the time shown in the contents list.
          /* Claude Code draws the box of a message nobody typed, such as a prompt fired by a timer, with
             data-not-typed. Such a message starts a turn as a typed one does, but it is not listed as one of yours. */
          var untyped = !!(b.closest && b.closest('[data-not-typed]'));
          row = { node: b, top: b, ts: m.timestamp, text: line, sup: sup, mark: null, message: m, when: null, untyped: untyped };
          if (!live) PROMPT_OF.set(b, row);
        }
        if (live || row.mark === null) {
          if (mark === '') {
            mark = isOff('timestamps') ? '' : fmt(m.timestamp);
            if (!isOff('subAgentTags')) mark += agentTag(agentOf(m));
            mark = lead(mark);
          }
          row.mark = mark;
        }
        // A supervisor's message has its time in front of the badge, on the badge's own row (97-supervisor-rows.js), and a
        // message from another conversation in front of its label.
        var badge = supHeadOf(b);
        set(badge || b, row.mark, !!badge);
        if (m.uuid && row.mark && !markOf[m.uuid]) markOf[m.uuid] = row.mark;
        if (row.text) prompts.push(row);
      }
    });
    var promptTs = [], ordered = true;
    for (var pi = 0; pi < prompts.length; pi++) {
      var pts = prompts[pi].ts;
      if (typeof pts !== 'number') continue;
      if (promptTs.length && pts < promptTs[promptTs.length - 1]) ordered = false;
      promptTs.push(pts);
    }
    /* A message that came through the inbox starts a turn as well: a supervisor's notice, a handoff or another session's
       message. So does one Claude Code itself sends when a background command ends or a scheduled prompt comes due.
       Claude Code draws no user box for such a message, and draws nothing at all when a script posted it. Without its
       time a reply to it would be timed from the last message typed, hours or days before. One folded into a turn
       already running starts no new turn.
       In a conversation opened again, Claude Code marks every such message notAPrompt, and does not fold one that the
       transcript holds as a record of its own in the middle of a turn. So a notAPrompt one starts a turn only when the
       main thread's last message before it ended a turn, not when that is a tool's result or a reply whose last block
       calls a tool. */
    var inbox = sessionRef && sessionRef.messages && sessionRef.messages.value;
    if (Array.isArray(inbox)) {
      var midTurn = false, isResult = function(b){ return !!(b && b.content && b.content.type === 'tool_result'); };
      for (var li = 0; li < inbox.length; li++) {
        var lm = inbox[li];
        if (!lm) continue;
        var lk = lm.origin && lm.origin.kind;
        if (lm.type === 'user' && (lk === 'peer' || lk === 'task-notification')) {
          if (lm.foldedIntoTurn || (lm.notAPrompt && midTurn) || typeof lm.timestamp !== 'number') continue;
          ordered = false;
          promptTs.push(lm.timestamp);
          continue;
        }
        if (lm.parentToolUseId || lm.sdkParentToolUseId || lm.foldedIntoTurn) continue;
        var lc = Array.isArray(lm.content) ? lm.content : [];
        if (lm.type === 'assistant') {
          var lb = lc.length ? lc[lc.length - 1] : null, lt = lb && lb.content && lb.content.type;
          midTurn = lt === 'tool_use' || lt === 'server_tool_use';
        } else if (lm.type === 'user') {
          if (lc.some(isResult)) midTurn = true;
          else if (!lm.notAPrompt) midTurn = false;
        }
      }
    }
    /* The boxes are in the document in the order they were sent, so their times come sorted; the sort merges in the
       inbox's. The binary search in turnStartFor depends on that order: if it stopped holding, every reply would get
       the wrong turn start without any error. */
    if (!ordered) promptTs.sort(function(a, b){ return a - b; });
    var tC = clock();
    var msgs = parts.replies;
    // While the text observer is still on these messages' scroller, aiming it costs only a containment check.
    aimText(bubbles[0] || msgs[0]);
    // When this sweep records the owner of an older reply, that reply settles on the next sweep, so the next sweep is
    // scheduled explicitly: the page may not change again until a reply grows.
    var seen = [], seenSet = {}, shownRows = 0, fullMsgs = 0, settledMsgs = 0, blocks = 0, settleNext = false;
    var agentView = (VIEW !== 'all' && VIEW !== 'main'), acts = [];
    // Each owner's effort run, carried through the replies in document order (76-effort.js).
    var effState = {};
    for (var j = 0; j < msgs.length; j++) {
      // A reply well behind the newest one cannot change again: its time, duration and figures are fixed, and its
      // owner is already recorded on the element. Re-deriving all of that on every sweep is the one cost that would
      // grow with the length of the conversation, so such a message is handed its marks once and from then on only
      // has its visibility refreshed - which is all a view switch needs.
      if (j < msgs.length - LIVE_TAIL) {
        var own0 = msgs[j].getAttribute(OWNER_ATTR);
        if (own0) {
          var held0 = HEX_OF.get(msgs[j]);
          if (held0) for (var hu = 0; hu < held0.length; hu++) effortAtHex(effState, own0, held0[hu]);
          applyOwner(msgs[j], own0);
          if (own0 !== 'main' && !seenSet[own0]) { seenSet[own0] = 1; seen.push(own0); }
          if (ownerVisible(own0)) shownRows++;
          if (agentView && own0 === VIEW) { var tools0 = ACTS_OF.get(msgs[j]); if (tools0) acts.push.apply(acts, tools0); }
          if (msgs[j].getAttribute(SETTLED_ATTR) !== '1') {
            var held = msgs[j].querySelectorAll('[' + ATTR + ']');
            for (var q = 0; q < held.length; q++) marked.delete(held[q]);
            msgs[j].setAttribute(SETTLED_ATTR, '1');
          }
          settledMsgs++;
          continue;
        }
      }
      fullMsgs++;
      /* Worked out in full again, as a settled reply is when it is among the newest LIVE_TAIL while most replies are off
         the page (Focus view), it is not settled any more: when it falls behind them, its marks are taken out of
         `marked` again rather than removed at the end of the sweep. */
      if (msgs[j].getAttribute(SETTLED_ATTR) === '1') msgs[j].removeAttribute(SETTLED_ATTR);
      var rows = msgs[j].children, ownerDone = false, own = 'main', uus = [], effHere = '', figured = false, tools = null;
      var quietN = 0, loudN = 0, thinkN = 0;
      blocks += rows.length;
      for (var r = 0; r < rows.length; r++) {
        var row = rows[r], cx = ctxOf(row), v = '';
        var blk = cx.block && cx.block.content;
        var hush = !!(blk && blk.type === 'text' && QUIET_REPLY.test(String(blk.text || '')));
        quietRow(row, hush);
        if (hush) quietN++;
        else if (blk && (blk.type === 'thinking' || blk.type === 'redacted_thinking')) thinkN++;
        else if (blk) loudN++;
        if (!ownerDone && cx.message) {
          own = agentOf(cx.message) || 'main';
          applyOwner(msgs[j], own);
          if (own !== 'main' && !seenSet[own]) { seenSet[own] = 1; seen.push(own); }
          if (ownerVisible(own)) shownRows++;
          ownerDone = true;
        }
        if (cx.message && cx.message.uuid) {
          var effRow = effortAt(effState, own, cx.message.uuid);
          if (!uus.length) { var listed = effortOf(cx.message.uuid); effHere = listed === undefined ? effRow : listed; }
          uus.push(cx.message.uuid);
        }
        /* Whether this row gets an annotation at all, which used to be read off `v` being non-empty. With the time
           itself switchable that test would have made one switch turn four things off, so it is now asked directly. */
        var annot = !!(cx.block && cx.message && cx.message.uuid);
        if (annot) {
          var t = cx.block.content && cx.block.content.type;
          v = isOff('timestamps') ? '' : fmt(cx.message.timestamp);
          if (own !== 'main' && (t === 'tool_use' || t === 'server_tool_use')) {
            (tools || (tools = [])).push({ node: row, ts: cx.message.timestamp, text: toolLabel(cx.block.content), when: null });
          }
          if (v && (t === 'tool_use' || t === 'server_tool_use') && typeof cx.block.cceResultAt === 'number') v += '\u2192' + fmt(cx.block.cceResultAt).replace(/^(\d{4}\/)?\d\d\/\d\d /, '');
        }
        if (annot && !isOff('subAgentTags')) v += agentTag(agentOf(cx.message));
        /* The figures go on the first row that is a block, not on the first child: Claude Code puts a time line of its own
           ahead of the blocks of a reply that has text, and that row carries no block, so "the first child" left a
           reply with text without its figures while every tool call kept them. */
        if (annot && !figured) {
          figured = true;
          var bits = [];
          var t0 = turnStartFor(promptTs, cx.message.timestamp);
          if (t0 !== null && !isOff('replyDuration')) { var d = dur(cx.message.timestamp - t0); if (d) bits.push(d); }
          var st = statAt(cx.message, j === msgs.length - 1, effHere, rows.length);
          if (st) bits.push(st);
          if (!effHere && cx.message.model) effortPending.add(msgs[j]);
          if (bits.length) v += '  ' + bits.join(' ' + String.fromCharCode(183) + ' ');
        }
        set(row, lead(v), annot && (t === 'tool_use' || t === 'server_tool_use'));
      }
      var quietMsg = quietN > 0 && loudN === 0, silentMsg = !quietN && !loudN && thinkN > 0;
      if (silentMsg !== (msgs[j].getAttribute(SILENT_ATTR) === '1')) {
        if (silentMsg) msgs[j].setAttribute(SILENT_ATTR, '1'); else msgs[j].removeAttribute(SILENT_ATTR);
      }
      if (!silentMsg) { quietMsgMark(msgs[j], quietMsg ? 'reply' : ''); quietFold(msgs[j], quietMsg); }
      if (uus.length) { UUIDS_OF.set(msgs[j], uus); HEX_OF.set(msgs[j], hexRun(uus)); }
      if (ownerDone && j < msgs.length - LIVE_TAIL) settleNext = true;
      if (tools) {
        ACTS_OF.set(msgs[j], tools);
        if (agentView && own === VIEW) acts.push.apply(acts, tools);
      }
    }
    /* Claude Code can redraw a fold row when it groups a later turn, and a settled reply is not visited above. Only
       replies are marked quiet (quietMsgMark). */
    for (var qo = 0; qo < msgs.length; qo++) if (msgs[qo].getAttribute(QUIET_MSG_ATTR) === 'reply') quietFold(msgs[qo], true);
    // Compaction blocks belong to the main thread, so a sub-agent view hides them too.
    var cps = parts.compacts;
    for (var cq = 0; cq < cps.length; cq++) applyOwner(cps[cq], 'main');
    /* So do the panel's lines in a user message of the main thread, such as the notice that a helper has finished or
       the line that a tool call was interrupted. A line's message is looked up once. */
    var metas = parts.metas;
    for (var mq = 0; mq < metas.length; mq++) {
      var mown = OWNER_OF.get(metas[mq]);
      if (mown === undefined) {
        var mmsg = ctxOf(metas[mq]).message;
        if (!mmsg) continue;
        mown = agentOf(mmsg) || 'main';
        OWNER_OF.set(metas[mq], mown);
      }
      applyOwner(metas[mq], mown);
    }
    var copies = parts.pinned;
    for (var pq = 0; pq < copies.length; pq++) {
      var cu = COPY_OF.get(copies[pq]);
      if (cu === undefined) {
        // The newest message may not have its uuid yet.
        var cmsg = ctxOf(copies[pq]).message;
        if (!cmsg || !cmsg.uuid) continue;
        cu = cmsg.uuid;
        COPY_OF.set(copies[pq], cu);
      }
      applyOwner(copies[pq], 'main');
      if (markOf[cu]) set(copies[pq], markOf[cu]);
    }
    try { peerStamps(parts.peers); } catch (e) {}
    if (!isOff('footerViewFilter')) foldsFollowView();
    SEEN = seen;
    showNote(VIEW !== 'all' && VIEW !== 'main' && shownRows === 0);
    sweptElements = bubbles.length + msgs.length;
    try { healthCheck(sweptElements); } catch (e) {}
    var tD = clock();
    sweep();
    var tE = clock();
    try { syncMap(agentView ? acts : prompts.filter(function(p){ return !p.untyped; }), cps); } catch (e) {}
    var tF = clock();
    try { ensureViewControl(); } catch (e) {}
    try { ensureFocusControl(); } catch (e) {}
    try { ensureInfo(); } catch (e) {}
    try { orderControls(); } catch (e) {}
    try { wireCtxButton(); } catch (e) {}
    try { wireStewardLinks(); } catch (e) {}
    try { watchIdle(); } catch (e) {}
    try { fillWindow(); } catch (e) {}
    try { markCtxLow(); } catch (e) {}
    controlsAt = Date.now();
    record({ users: tB - tA, prompts: tC - tB, replies: tD - tC, marks: tE - tD, toc: tF - tE,
             controls: clock() - tF, total: clock() - tA,
             bubbles: bubbles.length, msgs: msgs.length, full: fullMsgs, settled: settledMsgs, blocks: blocks,
             fiber: WALK.fiber - wF, text: WALK.text - wT });
    if (settleNext) schedule();
  };
  var queued = false, last = 0;
  var sweptElements = 0, firstSweepMs = 0, sweeps = 0, bootAt = 0;
  var clock = function(){ try { return performance.now(); } catch (e) { return 0; } };

  /*
   * What each sweep cost, and where.
   *
   * A sweep runs four times a second for as long as the panel is open, so the question that matters is not how long
   * one took but how much of the main thread all of them together have taken - a figure nothing in the browser's own
   * tools attributes to us, since this code lives inside the panel's bundle. The phases are timed separately because
   * each has a different reason to grow, and a total alone cannot say which one did.
   */
  var PHASES = ['users', 'prompts', 'replies', 'marks', 'toc', 'controls'];
  var LEGEND = {
    users: 'reading your own messages',
    prompts: 'marking them and ordering the turn starts',
    replies: 'reply rows',
    marks: 'taking stale marks off',
    toc: 'the contents list',
    controls: 'the toolbar additions',
  };
  var SLOW_MS = 60;         // a sweep longer than this is a visible stutter, so say so
  var QUIET_MS = 5000;      // ...but at most one complaint per this long, or a freeze prints thousands
  var stats = { n: 0, sum: 0, max: 0, worst: null, last: null, sum_: {}, max_: {} };
  var lastMoan = 0;
  /* The longest sweep since the last heartbeat, which the heartbeat reports and clears. */
  var beatMax = 0;
  var record = function(s) {
    stats.n++; stats.sum += s.total; stats.last = s;
    if (s.total > beatMax) beatMax = s.total;
    for (var i = 0; i < PHASES.length; i++) {
      var k = PHASES[i], v = s[k] || 0;
      stats.sum_[k] = (stats.sum_[k] || 0) + v;
      if (v > (stats.max_[k] || 0)) stats.max_[k] = v;
    }
    if (s.total > stats.max) { stats.max = s.total; stats.worst = s; }
    if (s.total > SLOW_MS && clock() - lastMoan > QUIET_MS) {
      lastMoan = clock();
      try { console.warn('[claude-code-plus] slow sweep ' + Math.round(s.total) + 'ms - ' + where(s)); } catch (e) {}
    }
  };
  /** The phases of one sweep, worst first, so the line names its own culprit. */
  var where = function(s) {
    var out = [];
    for (var i = 0; i < PHASES.length; i++) if ((s[PHASES[i]] || 0) >= 1) out.push({ k: PHASES[i], v: s[PHASES[i]] });
    out.sort(function(a, b){ return b.v - a.v; });
    var bits = out.map(function(p){ return LEGEND[p.k] + ' ' + Math.round(p.v) + 'ms'; });
    bits.push(s.bubbles + ' of your messages, ' + s.msgs + ' replies (' + s.full + ' worked out fully, ' + s.settled + ' already settled)');
    bits.push('steps taken: ' + s.text + ' looking for text lines, ' + s.fiber + ' up React trees');
    return bits.join('; ');
  };
  /*
   * Printed on demand from the panel's devtools console: __ccpStats(), or __cceStats(), its name from before the
   * extension was renamed, which says to use the new one. The one-line startup report cannot answer
   * "where is the time going" for a conversation that is already open, and this is the only channel a page script
   * has - it has no file system, and the channel to the extension side runs one way.
   */
  window.__ccpStats = function() {
    try {
      var up = clock() - T0, rows = [];
      for (var i = 0; i < PHASES.length; i++) {
        var k = PHASES[i];
        rows.push('  ' + LEGEND[k] + ': ' + Math.round(stats.sum_[k] || 0) + 'ms total, worst sweep '
                  + Math.round(stats.max_[k] || 0) + 'ms');
      }
      console.log('[claude-code-plus] ' + stats.n + ' sweeps over ' + (up / 1000).toFixed(1) + 's of panel life\n'
        + '  main thread spent in them: ' + Math.round(stats.sum) + 'ms ('
        + (stats.sum / Math.max(1, up) * 100).toFixed(1) + '% of that time)\n'
        + '  slowest single sweep: ' + Math.round(stats.max) + 'ms\n'
        + '  steps taken in all: ' + WALK.text + ' looking for text lines, ' + WALK.fiber + ' up React trees\n'
        + rows.join('\n')
        + (stats.last ? '\n  latest sweep: ' + where(stats.last) : '')
        + (stats.worst ? '\n  slowest sweep: ' + where(stats.worst) : ''));
      return stats;
    } catch (e) { return null; }
  };
  window.__cceStats = function() {
    try { console.log('[claude-code-plus] __cceStats() is the old name of __ccpStats(); call __ccpStats() from now on.'); } catch (e) {}
    return window.__ccpStats();
  };
  var run = function(){
    queued = false; last = Date.now();
    var t = clock();
    try { stamp(); } catch (e) {}
    if (sweeps++ === 0) firstSweepMs = clock() - t;
  };
  var schedule = function(){
    if (queued) return; queued = true;
    setTimeout(function(){ requestAnimationFrame(run); }, Math.max(0, 250 - (Date.now() - last)));
  };
  var sweepUnlessDrawn = function(){ if (queued) run(); };

  /*
   * Watch for changing text only inside the list the messages are in.
   *
   * It used to be watched on the whole document, which made a sweep out of every character typed into the composer as
   * well as every character streamed into a reply - and a character in the composer cannot change anything about a
   * message that has already been sent. At four sweeps a second against work that grows with the conversation, that is
   * the multiplier rather than any one line inside a sweep.
   *
   * Re-aimed from the sweep rather than bound once, because at boot the list does not exist yet - an empty conversation
   * has no messages at all - and the panel may replace it. The element passed in is one already in hand, so finding the
   * list costs nothing beyond walking up to the scrolling ancestor.
   */
  /*
   * The controls this script adds, in one fixed left-to-right order.
   *
   * Each of them puts itself immediately before the permission-mode selector, so without this their order is whichever
   * was created first - and that changes with what the conversation holds, since the view filter only appears once there
   * is a sub-agent to switch between. The reader would find them somewhere different in each conversation.
   *
   * Nothing is moved while they are already in this order: rearranging the row on a timer would pull a button out from
   * under the pointer, and a click that lands on the wrong control is worse than an order nobody chose.
   */
  var orderControls = function(){
    var send = sendButton();
    if (!send) return;
    var mode = send.previousElementSibling;
    if (!mode || !mode.parentElement) return;
    // Each fragment keeps a reference to its control, which may have been taken out of the page since.
    var ORDER = [INFO, FOCUSBTN, MUTE, VIEWBTN], want = [];
    for (var i = 0; i < ORDER.length; i++) {
      var el = ORDER[i];
      if (el && el.isConnected && el.parentElement === mode.parentElement) want.push(el);
    }
    if (!want.length) return;
    var placed = true;
    for (var j = 0; j < want.length && placed; j++) {
      placed = (j + 1 < want.length) ? want[j].nextElementSibling === want[j + 1] : want[j].nextElementSibling === mode;
    }
    if (placed) return;
    for (var k = 0; k < want.length; k++) mode.parentElement.insertBefore(want[k], mode);
  };

  /* Nodes this script adds (labels, lists, menus, boxes, footer buttons): their children change constantly, the tool
     clock's every second, and none of them holds a message. */
  var OWN_NODES = '[data-cce-toolclock],[data-cce-label],[data-cce-info],[data-cce-mute],[data-cce-view],[data-cce-focus-btn],[data-cce-fit],[id^="cce-"],'
    + '[data-agent-plus-plan-bar],[data-agent-plus-plan-bar-list]';
  var ours = function(n){
    var el = n && (n.nodeType === 1 ? n : n.parentElement);
    return !!(el && el.closest && el.closest(OWN_NODES));
  };
  var oursOnly = function(rec){
    if (ours(rec.target)) return true;
    // One of ours put into a node of the panel's, or taken out of one.
    if (rec.type !== 'childList' || !(rec.addedNodes.length + rec.removedNodes.length)) return false;
    for (var a = 0; a < rec.addedNodes.length; a++) if (!ours(rec.addedNodes[a])) return false;
    for (var d = 0; d < rec.removedNodes.length; d++) if (!ours(rec.removedNodes[d])) return false;
    return true;
  };
  /* Quiet replies (QUIET_REPLY, 27-quiet-reply.js) are hidden. Rows are checked again on every sweep, so a reply still
     streaming shows once it has text. */
  var ALIVE_MS = 60000;
  /* A quiet reply is hidden as a whole element, since with only its rows hidden it still took up a line and drew its
     dot. The rule is !important because the view filter sets the element's display inline (applyOwner). */
  var QUIET_MSG_ATTR = 'data-cce-quiet-msg';
  var quietStyle = null;
  var quietMsgMark = function(msg, how){
    if (how && !(quietStyle && quietStyle.isConnected)) {
      quietStyle = document.createElement('style');
      quietStyle.textContent = ASSIST + '[' + QUIET_MSG_ATTR + ']{display:none !important}';
      (document.head || document.documentElement).appendChild(quietStyle);
    }
    if ((msg.getAttribute(QUIET_MSG_ATTR) || '') === how) return;
    if (how) msg.setAttribute(QUIET_MSG_ATTR, how); else msg.removeAttribute(QUIET_MSG_ATTR);
  };
  var quietRow = function(row, quiet){
    if (quiet) {
      if (row.getAttribute('data-cce-quiet') !== '1') { row.setAttribute('data-cce-quiet', '1'); row.style.display = 'none'; }
    } else if (row.getAttribute('data-cce-quiet') === '1') { row.removeAttribute('data-cce-quiet'); row.style.display = ''; }
  };
  /* A notice and its reply share a fold such as "1 hidden step" or "2 tool calls". Hide that fold for a quiet reply.
     A fold starting with an assistant message follows a user prompt, or a peer message, which 98-peer-messages.js
     gives a row of its own. */
  var FOLD_ROW = '[data-testid="focus-fold-row"]';
  /* Marks a reply that holds only thinking, which Claude Code draws as a dot even when the thinking has no text. */
  var SILENT_ATTR = 'data-cce-silent';
  /* el's replies when each is thinking-only, otherwise null. */
  var silentIn = function(el){
    var inner = el.matches && el.matches(ASSIST) ? [el] : el.querySelectorAll ? el.querySelectorAll(ASSIST) : [];
    if (!inner.length) return null;
    for (var i = 0; i < inner.length; i++) if (inner[i].getAttribute(SILENT_ATTR) !== '1') return null;
    return inner;
  };
  /* The fold row ahead of msg, with any thinking-only replies in between, or null. */
  var foldBefore = function(msg){
    for (var a = msg, i = 0; a && i < 4; a = a.parentElement, i++) {
      var p = a.previousElementSibling;
      if (!p) continue;
      var between = [], s;
      while (p && !(p.matches && p.matches(FOLD_ROW)) && (s = silentIn(p))) { between.push.apply(between, s); p = p.previousElementSibling; }
      return p && p.matches && p.matches(FOLD_ROW) ? { row: p, between: between, level: a } : null;
    }
    return null;
  };
  var foldOf = function(el){
    for (var f = fiber(el), i = 0; f && i < 8; f = f.return, i++) {
      var pr = f.memoizedProps;
      if (pr && pr.fold && Array.isArray(pr.fold.messages)) return pr.fold;
    }
    return null;
  };
  var quietFold = function(msg, quiet){
    var at = foldBefore(msg);
    if (!at) return;
    var fold = quiet ? foldOf(at.row) : null, first = fold && fold.messages[0];
    /* During a turn Claude Code marks every fold since the user's last prompt "live", and just after it
       "provisionallySettled". A live fold is done once its quiet reply is no longer the last element. */
    var done = fold && (fold.progress === 'settled' || fold.progress === 'provisionallySettled'
      || (fold.progress === 'live' && !!at.level.nextElementSibling));
    var hide = !!(done && first && first.msg && first.msg.type === 'user');
    quietRow(at.row, hide);
    for (var b = 0; b < at.between.length; b++) quietMsgMark(at.between[b], hide ? 'with' : '');
  };

  var onMutations = function(records){
    try { if (typeof ctxTipWatch === 'function') ctxTipWatch(records); } catch (e) {}
    try { unsettleRedrawn(records); } catch (e) {}
    if (LIVE_TEXT.el && !LIVE_TEXT.stale) {
      for (var lr = 0; lr < records.length; lr++) if (LIVE_TEXT.el.contains(records[lr].target)) { LIVE_TEXT.stale = true; break; }
    }
    /* Changes inside the document's head are stylesheets coming and going - this script's own reloads among them - and
       none of them can change a message. A panel that mounts something there changes the body as well, which is what
       gets swept. Without this, every reload of a stylesheet was a sweep of its own. The same goes for our own nodes. */
    for (var r = 0; r < records.length; r++) {
      var t = records[r].target;
      if (t === head || (t && t.parentNode === head) || oursOnly(records[r])) continue;
      schedule();
      return;
    }
  };

  var aimed = null, aimer = null, aimedAtScroller = false;
  var aimText = function(anyMessage){
    if (!anyMessage) return;
    /* Reuse the scroller while it still contains the messages: finding it again reads the style and size of every
       ancestor, which forces a style and layout pass in the middle of the sweep's writes. */
    if (aimedAtScroller && aimed.isConnected && aimed.contains(anyMessage)) return;
    var sc = scrollerOf(anyMessage), root = sc || anyMessage.parentElement;
    aimedAtScroller = !!sc;
    if (!root || root === aimed) return;
    if (aimer) aimer.disconnect();
    aimer = new MutationObserver(onMutations);
    // Text only: the document's observer already reports every child added or taken away, these included.
    aimer.observe(root, { characterData: true, subtree: true });
    aimed = root;
  };

  /*
   * One line, once, after the first sweep, into the panel's devtools console. That console is the only place a page
   * script can write - the panel has no file system, and the channel to the extension runs one way - so a question
   * like "why was opening this slow" has to be answered from here. The resource timings are the browser's own, which
   * is what makes the stylesheet's real cost visible rather than guessed at.
   */
  var report = function(){
    try {
      var css, all = performance.getEntriesByType('resource') || [];
      for (var i = 0; i < all.length; i++) {
        var n = String(all[i].name || '');
        if (n.indexOf(LIVE_CSS) !== -1) css = Math.round(all[i].duration);
      }
      var bits = ['script ran at ' + Math.round(T0) + 'ms', 'started work at ' + Math.round(bootAt) + 'ms',
        'first sweep ' + Math.round(firstSweepMs) + 'ms over ' + sweptElements + ' elements'];
      if (css !== undefined) bits.push('stylesheet ' + css + 'ms');
      console.log('[claude-code-plus] ' + bits.join(' | ')
        + '\n  first sweep: ' + (stats.last ? where(stats.last) : 'nothing on the page yet')
        + '\n  call __ccpStats() at any time for where the sweeps have spent the main thread since.');
    } catch (e) {}
  };

  /*
   * Startup order. The panel is still laying itself out when this script runs, so everything that reads or watches the
   * page waits for the browser to report itself idle; only the stylesheet goes in straight away, and it no longer
   * blocks painting. Before this, the mutation observer and an immediate first sweep both ran while the first paint was
   * still pending - work the panel had to get through before it could show anything at all.
   */
  reloadCss();
  var booted = false;
  var boot = function(){
    if (booted) return;
    booted = true;
    bootAt = clock();
    /* Structure anywhere on the page, which is what tells us a message arrived, a block opened, or the list itself was
       replaced. Deliberately without characterData: see aimText below. */
    new MutationObserver(onMutations).observe(document.documentElement, { childList: true, subtree: true });
    probe();
    setInterval(probe, POLL_MS);
    // Leftovers in the editor's resource cache (05-page-setup.js): once the panel has settled, then now and again.
    setTimeout(function(){ try { sweepCaches(); } catch (e) {} }, 30000);
    setInterval(function(){ try { sweepCaches(); } catch (e) {} }, SWEEP_MS);
    try { listenForAnswers(); } catch (e) {}
    try { listenForFocus(); } catch (e) {}
    try { listenForWaitNotices(); } catch (e) {}
    try { listenForCuts(); } catch (e) {}
    var ticks = 0, tickMs = 0;
    /*
     * A heartbeat to the extension host; src/duplicates.js treats a host without one as having lost its window.
     *
     * It also carries the renderer's JS heap, and the sweeps, timer ticks, revision asks and revision messages since
     * the heartbeat before, so that Claude Code's log keeps a history of them: once the process is gone, nothing in it
     * can be asked. That log keeps only
     * a few fields of a panel message verbatim (src/panel-load-watch.js), so the figures go in requestId. The heap is the
     * whole renderer process's, shared by every panel in it, as Chromium rounds it.
     */
    var beat = { n: 0, sum: 0, ticks: 0, tickMs: 0, probes: 0, revs: 0 };
    var beatText = function(){
      var bits = [];
      try {
        var m = performance.memory;
        if (m && m.usedJSHeapSize) bits.push('heap=' + Math.round(m.usedJSHeapSize / 1048576) + 'MB/' + Math.round(m.jsHeapSizeLimit / 1048576) + 'MB');
      } catch (e) { /* not Chromium */ }
      bits.push('sweeps=' + (stats.n - beat.n) + ' ' + Math.round(stats.sum - beat.sum) + 'ms max=' + Math.round(beatMax) + 'ms');
      bits.push('ticks=' + (ticks - beat.ticks) + ' ' + Math.round(tickMs - beat.tickMs) + 'ms');
      bits.push('probes=' + (probesSent - beat.probes) + ' revs=' + (revsHeard - beat.revs));
      try { bits.push('nodes=' + document.getElementsByTagName('*').length); } catch (e) { /* no count then */ }
      beat = { n: stats.n, sum: stats.sum, ticks: ticks, tickMs: tickMs, probes: probesSent, revs: revsHeard };
      beatMax = 0;
      return bits.join(' ');
    };
    var alive = function(){ try { acquireVsCodeApi().postMessage({ type: 'cce_alive', requestId: beatText() }); } catch (e) {} };
    alive();
    setInterval(alive, ALIVE_MS);
    /*
     * A timer as well as the mutation observer: a turn can end without any further mutation, which would leave the last
     * sweep observing a still-busy state.
     *
     * The timer itself follows these signals whether or not the panel is in sight: the conversation, the chime, the
     * meter's window, the efforts, the agent map's lists and the model kept for the conversation, which a panel out of
     * sight needs as well when a message is delivered to it. The drawing waits for an animation frame, which a panel
     * out of sight does not get, and leaves alone what a sweep in the last tick did.
     */
    var TICK_MS = 700, drawQueued = false;
    var drawTick = function(){
      drawQueued = false;
      var t0 = clock(), now = Date.now(), placed = now - controlsAt < TICK_MS, fed = now - fedAt < TICK_MS;
      if (!placed) { try { markCtxLow(); } catch (e) {} }
      try { ensureMute(); } catch (e) {}
      if (!placed) { try { ensureInfo(); } catch (e) {} try { ensureFocusControl(false); } catch (e) {} }
      try { paintToolClock(); } catch (e) {}
      /* Always: the mute button is made only here, and put in its place in the same frame, before the page is idle. */
      try { orderControls(); } catch (e) {}
      try { refitFooter(); } catch (e) {}
      if (!fed) { try { ensurePlanBar(); } catch (e) {} try { peerSweep(); } catch (e) {} }
      tickMs += clock() - t0;
    };
    setInterval(function(){
      var t0 = clock();
      try { followSession(document.querySelector(USER)); } catch (e) {}
      try { watchIdle(); } catch (e) {} try { fillWindow(); } catch (e) {} try { effortsWanted(); } catch (e) {} try { liveWanted(); } catch (e) {}
      try { modelFollow(); } catch (e) {} try { labelFollow(); } catch (e) {}
      if (!drawQueued) { drawQueued = true; requestAnimationFrame(drawTick); }
      ticks++; tickMs += clock() - t0;
    }, TICK_MS);
    run();
    report();
  };
  if (typeof requestIdleCallback === 'function') requestIdleCallback(boot, { timeout: 1500 });
  else setTimeout(boot, 150);
