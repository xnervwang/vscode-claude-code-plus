// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

// Each conversation's own effort level: set again when the panel shows the conversation; a new level replaces it.
// Fragment of the in-page script - see README.md in this folder.

  /*
   * A conversation's Claude process starts with the effort saved in Claude Code's settings file for its model, which a
   * pick in any other conversation may have changed (src/effort-memory.js). So once the panel knows the effort the
   * process started with (effortSeeded), and 96-model-memory.js has restored the model, the page asks the
   * extension for the level stored for the conversation. If it differs from the level the panel shows, the page sets it
   * again through the panel's own setEffortLevel; the host edit in src/host.js applies that to this conversation alone.
   * When nothing is stored, the page stores the level the panel shows, and does so again each time that level changes,
   * whether a person picked it or Claude Code changed it.
   *
   * The answer says when CLAUDE_CODE_EFFORT_LEVEL fixes the effort (`locked`), and the panel's settings may say so too,
   * through the env of a project's settings file. Claude Code then refuses any other level, so the panel shows the
   * fixed one and nothing is set or kept for the conversation.
   *
   * The extension drops its answer while no panel shows the conversation, so the page asks once a second five
   * times, then every ten seconds until an answer comes. With claudeCodePlus.rememberEffortPerConversation off the
   * answer says so, and the page leaves the level alone until the panel shows another conversation.
   *
   * The page subscribes to the effort signal and posts a new level a microtask after it is picked, as
   * 96-model-memory.js does with the model, so a pick is stored even when the tab is closed right after it.
   *
   * A level picked before the answer comes wins over the stored one, and the page stores it at once. The
   * panel's setEffortLevel counts each call in effortChangeCount, and the page calls it only once the answer has come,
   * so on a session the page has not seen before, a nonzero count can only come from a pick made before the page
   * started.
   */
  var OWN_EFFORT_ASK_MS = 1000, OWN_EFFORT_ASK_SLOW_MS = 10000, OWN_EFFORT_FAST_ASKS = 5;
  /* ownEffortStep: 0 waiting for the effort the conversation started with, 1 asked, 2 answered, 3 off or fixed. */
  var ownEffortFor = '', ownEffortStep = 0, ownEffortAsks = 0, ownEffortAskedAt = 0, ownEffortWired = false;
  var ownEffortRef = null, ownEffortPickBase = -1, ownEffortLast = '';
  var ownEffortPost = function(m){ try { acquireVsCodeApi().postMessage(m); } catch (e) {} };
  var ownEffortShown = function(){
    var v = sigValue('effortLevel');
    return typeof v === 'string' && /^[a-z]{1,20}$/.test(v) && v !== 'auto' ? v : '';
  };
  var ownEffortPicks = function(){ var n = sessionRef && sessionRef.effortChangeCount; return typeof n === 'number' ? n : -1; };
  var ownEffortPicked = function(){ var n = ownEffortPicks(); return n >= 0 && ownEffortPickBase >= 0 && n > ownEffortPickBase; };
  /* Whether effortSeeded is set: the process has reported its effort level. */
  var ownEffortKnown = function(){ return !!(sessionRef && sessionRef.claudeChannelId && sessionRef.effortSeeded === true); };
  /* 96-model-memory.js puts the conversation's model back first, since setting the model may change the effort. */
  var ownEffortModelDone = function(sid){
    return typeof modelStep !== 'number' || modelStep === 3 || (modelStep === 2 && modelFor.toLowerCase() === sid.toLowerCase());
  };
  /* CLAUDE_CODE_EFFORT_LEVEL in the `env` of the panel's settings, which include a project's files the extension does not read. */
  var ownEffortEnvFixed = function(){
    try {
      var c = sessionRef && sessionRef.connection && sessionRef.connection.value;
      var cfg = c && c.config && c.config.value;
      var env = cfg && cfg.claudeSettings && cfg.claudeSettings.effective && cfg.claudeSettings.effective.env;
      var v = env && env.CLAUDE_CODE_EFFORT_LEVEL;
      return typeof v === 'string' && v.trim() !== '';
    } catch (e) { return false; }
  };
  var ownEffortSub = null;
  var ownEffortWatch = function(){
    if (ownEffortSub) { try { ownEffortSub(); } catch (e) { /* gone with its session */ } ownEffortSub = null; }
    var sig = sessionRef && sessionRef.effortLevel;
    if (!sig || typeof sig.subscribe !== 'function') return;
    try {
      ownEffortSub = sig.subscribe(function(){
        try { Promise.resolve().then(function(){ try { ownEffortFollow(); } catch (e) {} }); } catch (e) { /* the next sweep or tick */ }
      });
    } catch (e) { ownEffortSub = null; }
  };
  var ownEffortKeep = function(sid, level){
    if (!level || level === ownEffortLast) return;
    ownEffortLast = level;
    ownEffortPost({ type: 'cce_effort_keep', sessionId: sid, effort: level });
  };
  var ownEffortArrived = function(m){
    if (m.on !== true || m.locked === true || ownEffortEnvFixed()) { ownEffortStep = 3; return; }
    ownEffortStep = 2;
    var shown = ownEffortShown();
    if (ownEffortPicked()) { ownEffortKeep(ownEffortFor, shown); return; }
    var kept = typeof m.effort === 'string' && /^[a-z]{1,20}$/.test(m.effort) && m.effort !== 'auto' ? m.effort : '';
    if (kept && kept !== shown && sessionRef && typeof sessionRef.setEffortLevel === 'function') {
      try {
        var p = sessionRef.setEffortLevel(kept);
        if (p && typeof p.catch === 'function') p.catch(function(){});
      } catch (e) { /* the panel keeps what it shows */ }
      ownEffortLast = kept;
    } else if (kept) ownEffortLast = kept;
    else ownEffortKeep(ownEffortFor, shown);
  };
  var ownEffortFollow = function(){
    var sid = sigValue('sessionId');
    sid = typeof sid === 'string' && /^[0-9a-f-]{36}$/i.test(sid) ? sid : '';
    var moved = sid.toLowerCase() !== ownEffortFor.toLowerCase();
    if (sessionRef !== ownEffortRef) { ownEffortRef = sessionRef; ownEffortPickBase = 0; ownEffortWatch(); }
    else if (moved) ownEffortPickBase = ownEffortPicks();
    if (moved) { ownEffortFor = sid; ownEffortStep = 0; ownEffortAsks = 0; ownEffortAskedAt = 0; ownEffortLast = ''; }
    if (!ownEffortWired) {
      ownEffortWired = true;
      window.addEventListener('message', function(ev){
        var d = ev && ev.data, m = d && d.type === 'from-extension' ? d.message : null;
        if (!m || m.type !== 'cce_effort' || typeof m.sessionId !== 'string' || !ownEffortFor
          || m.sessionId.toLowerCase() !== ownEffortFor.toLowerCase() || ownEffortStep !== 1) return;
        try { ownEffortArrived(m); } catch (e) { /* asked again on a later sweep */ }
      });
    }
    if (!sid || ownEffortStep === 3) return;
    if (ownEffortStep === 2) { ownEffortKeep(sid, ownEffortShown()); return; }
    if (ownEffortPicked()) { ownEffortStep = 2; ownEffortKeep(sid, ownEffortShown()); return; }
    if (ownEffortStep === 0) {
      if (!ownEffortKnown() || !ownEffortModelDone(sid)) return;
      ownEffortStep = 1;
    }
    var now = Date.now();
    if (ownEffortAskedAt && now - ownEffortAskedAt < (ownEffortAsks < OWN_EFFORT_FAST_ASKS ? OWN_EFFORT_ASK_MS : OWN_EFFORT_ASK_SLOW_MS)) return;
    ownEffortAskedAt = now;
    ownEffortAsks++;
    ownEffortPost({ type: 'cce_effort_ask', sessionId: sid });
  };
