// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

// Each reply's context share and cost, kept on disk so that a panel opened again still shows them.
// Fragment of the in-page script - see README.md in this folder.

  /*
   * A reply's figures are worked out only while it is the newest reply (75-turn-stats.js). This hands the extension
   * each reply's figures as they settle, keyed by the uuid of the reply's message, and asks it for the figures kept for
   * the conversation when the panel starts to show it (src/reply-figures.js keeps one small file per conversation).
   *
   * What is kept is what the page shows: the newest reply's figures whenever no turn runs, and a reply's last figures
   * when a newer reply takes its place, each time only if they differ from what was last sent for it. The exception is
   * a reply whose figures were in the file when the page loaded. What the page works out for such a reply now is not
   * what it showed when its turn ended: the CLI of a conversation opened again can count its cost from zero, and the
   * page can work out its share from a guessed window. So it shows the kept figures, even while it is the newest, and
   * is not kept again unless it grows during a turn. If the file lacks the share or the cost of such a reply, that
   * figure is worked out while the reply is the newest and no turn runs, and shown from then on, but it is not kept.
   * Nothing is kept before the file's figures have arrived, since until then the page cannot tell such a reply from any
   * other. A reply from before anything was kept has nothing in the file, so it shows no figures (75-turn-stats.js).
   *
   * With both claudeCodePlus.show.contextShare and claudeCodePlus.show.cost off, nothing is asked or kept: there is
   * nothing to show. With only one of them off, both numbers are still kept, so that the one turned off shows if it is
   * turned on again.
   *
   * A reply has grown only when its row count and its figures both change during a turn. The figures move alone when
   * the next turn starts: the usage moves with the new reply's first message, and a sweep can see that a moment before
   * the new reply is drawn, while the old one is still the newest. The row count moves alone when Claude Code redraws a
   * fold.
   *
   * A share computed from a window the page guessed (70-meter.js) is shown but not kept: only the cost of such a
   * reply goes to the file.
   *
   * The extension's answer also carries the conversation's latest report from its CLI (cce_usage,
   * src/session-totals.js): the session's cost so far and each model's window. A panel opened after the message that
   * closed the turn has neither until its next turn closes; 70-meter.js and 75-turn-stats.js use these until then. A
   * new report is sent to the panel showing the conversation as it comes.
   */
  var KEPT = new Map(), FROM_DISK = new Set(), GREW = new Set(), keptSent = new Map(), FILLED = new Map();
  var keptFor = '', keptHas = '', keptAsks = 0, keptAskedAt = 0, keptWired = false;
  var liveUuid = '', liveLast = null, liveBase = null;
  /* The latest report for keptFor: { sid, usd, windows }. */
  var hostUse = null;
  /* That report, when it is for the conversation shown. */
  var usageHere = function(){ return hostUse && keptFor && hostUse.sid === keptFor ? hostUse : null; };
  var keptPost = function(m){ try { acquireVsCodeApi().postMessage(m); } catch (e) { /* asked or sent again later */ } };
  var keyOf = function(f){ return f ? f.pct + '|' + f.usd : ''; };

  /* The figures kept for a reply that is not the newest, or null. */
  var keptOf = function(m){
    var id = m && typeof m.uuid === 'string' ? m.uuid.toLowerCase() : '';
    return id ? (FILLED.get(id) || KEPT.get(id) || null) : null;
  };
  /* `f` goes into KEPT before the check against what was last sent: a share from a guessed window that arrives after
     the cost was kept changes nothing that is sent, and the reply still shows it once a newer one takes its place. */
  var keepOne = function(id, f){
    if (!keptFor || !f) return;
    KEPT.set(id, f);
    var pct = f.rough ? null : f.pct, usd = f.usd;
    if ((pct === null && usd === null) || keptSent.get(id) === pct + '|' + usd) return;
    keptSent.set(id, pct + '|' + usd);
    keptPost({ type: 'cce_figures_keep', sessionId: keptFor, replies: [[id, pct, usd]] });
  };
  /* Whether the page keeps what it shows for a reply: not before the file's figures have arrived, and not for one that
     came with them unless it has grown since. */
  var keeps = function(id){
    if (!keptFor || keptHas !== keptFor) return false;
    return !FROM_DISK.has(id) || GREW.has(id);
  };

  /* Asked once, then once a second five times, and after that every ten seconds until an answer comes; asked again
     from the start for another conversation. A conversation changing in place leaves the previous one's figures
     behind: the replies on the page are not theirs. */
  var figuresOff = function(){ return isOff('contextShare') && isOff('cost'); };
  /*
   * A sweep runs on an animation frame, and Chromium gives none to a panel whose tab is behind another one. A reply that
   * was the newest only while its tab was hidden never had its share and cost worked out or kept. So the page subscribes
   * to the conversation's usage and busy state: when either changes, it asks for a sweep, and if no frame has come a
   * second later it runs the sweep itself.
   */
  var FIGURES_SWEEP_MS = 1000;
  var figRef = null, figSubs = [];
  var figuresWatch = function(){
    if (sessionRef === figRef) return;
    for (var i = 0; i < figSubs.length; i++) { try { figSubs[i](); } catch (e) { /* gone with its session */ } }
    figSubs = [];
    figRef = sessionRef;
    var names = ['usageData', 'busy'];
    for (var n = 0; n < names.length; n++) {
      var sig = sessionRef && sessionRef[names[n]];
      if (!sig || typeof sig.subscribe !== 'function') continue;
      try {
        figSubs.push(sig.subscribe(function(){
          if (figuresOff()) return;
          schedule();
          setTimeout(sweepUnlessDrawn, FIGURES_SWEEP_MS);
        }));
      } catch (e) { /* the next sweep */ }
    }
  };
  var keptFollow = function(){
    try { figuresWatch(); } catch (e) {}
    if (figuresOff()) return;
    var sid = sigValue('sessionId');
    sid = typeof sid === 'string' && /^[0-9a-f-]{36}$/i.test(sid) ? sid : '';
    if (sid !== keptFor) {
      KEPT = new Map(); FROM_DISK = new Set(); GREW = new Set(); keptSent = new Map(); FILLED = new Map();
      keptFor = sid; keptHas = ''; keptAsks = 0; keptAskedAt = 0;
      liveUuid = ''; liveLast = null; liveBase = null; hostUse = null;
    }
    if (!keptWired) {
      keptWired = true;
      window.addEventListener('message', function(ev){
        var d = ev && ev.data, m = d && d.type === 'from-extension' ? d.message : null;
        if (m && m.type === 'cce_usage' && typeof m.sessionId === 'string' && m.sessionId === keptFor) {
          hostUse = { sid: keptFor, usd: typeof m.usd === 'number' && m.usd >= 0 ? m.usd : null,
            windows: m.windows && typeof m.windows === 'object' ? m.windows : {} };
          schedule();
          return;
        }
        if (!m || m.type !== 'cce_figures' || typeof m.sessionId !== 'string' || m.sessionId !== keptFor || !Array.isArray(m.replies)) return;
        if (keptHas === keptFor) return;
        try { keptArrived(m.replies); } catch (e) { /* asked again on a later sweep */ }
      });
    }
    if (!sid || keptHas === sid) return;
    var now = Date.now();
    if (keptAskedAt && now - keptAskedAt < (keptAsks < 5 ? 1000 : 10000)) return;
    keptAskedAt = now;
    keptAsks++;
    keptPost({ type: 'cce_figures_ask', sessionId: sid });
  };
  /* The conversation's kept figures have arrived. A reply this page has already sent figures for holds on to them;
     every other reply takes the file's, and the replies on the page that the file has figures for are labelled again,
     since a settled reply is not visited otherwise. */
  var keptArrived = function(list){
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      if (!Array.isArray(r) || typeof r[0] !== 'string') continue;
      var id = r[0].toLowerCase(), f = figuresOf(typeof r[1] === 'number' ? r[1] : null, typeof r[2] === 'number' ? r[2] : null);
      if (!f || keptSent.has(id)) continue;
      KEPT.set(id, f);
      FROM_DISK.add(id);
    }
    keptHas = keptFor;
    if (!FROM_DISK.size) return;
    var msgs = document.querySelectorAll(ASSIST);
    for (var j = 0; j < msgs.length; j++) {
      var uus = UUIDS_OF.get(msgs[j]);
      if (!uus) continue;
      for (var k = 0; k < uus.length; k++) if (FROM_DISK.has(String(uus[k]).toLowerCase())) { unsettle(msgs[j]); break; }
    }
    schedule();
  };

  /*
   * The figures to show for the newest reply, `now` being what 75-turn-stats.js just worked out for it; it also keeps
   * them when keeps() allows. `rows` is the reply's row count on the page.
   */
  var keptLive = function(m, now, rows){
    var id = m && typeof m.uuid === 'string' ? m.uuid.toLowerCase() : '';
    if (!id || !keptFor || figuresOff()) return now;
    if (id !== liveUuid) {
      // A newer reply has taken over: keep what the one before it last showed.
      if (liveUuid && liveLast && keeps(liveUuid)) keepOne(liveUuid, liveLast);
      liveUuid = id; liveLast = null; liveBase = null;
    }
    var busy = sigOn('busy');
    if (!busy) liveBase = null;
    else if (FROM_DISK.has(id) && !GREW.has(id)) {
      if (!liveBase) liveBase = { key: keyOf(now), rows: rows };
      else if (liveBase.key !== keyOf(now) && liveBase.rows !== rows) GREW.add(id);
    }
    if (keeps(id)) {
      FILLED.delete(id);
      liveLast = now;
      if (!busy && now) keepOne(id, now);
      return now;
    }
    var kept = KEPT.get(id);
    if (!kept) return now;
    // While a turn runs the usage may already be the next reply's.
    if (!busy && now) {
      var f = figuresOf(kept.pct !== null ? kept.pct : now.pct, kept.usd !== null ? kept.usd : now.usd);
      if (f && kept.pct === null && now.rough) f.rough = true;
      if (f) FILLED.set(id, f);
    }
    return FILLED.get(id) || kept;
  };
