// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

// Each conversation's own effort level: set again when the panel shows the conversation; a new level replaces it.
// Fragment of the in-page script - see README.md in this folder.

  /*
   * A conversation's Claude process starts with the effort saved in Claude Code's settings file for its model, which a
   * pick in any other conversation may have changed (src/effort-memory.js). So once the panel knows the effort the
   * process started with (effortSeeded), and the model has been put back (96-model-memory.js), this asks the extension
   * for the level kept for the conversation. If one is kept and the panel shows another, the kept level is set again
   * through the panel's own setEffortLevel, which Claude Code's host, as patched by src/host.js, applies to this
   * conversation alone. When none is kept, the level shown is kept. After that, the level is kept each time the level
   * the panel shows changes, whether a person picked it or Claude Code moved the conversation to another.
   *
   * The answer says when CLAUDE_CODE_EFFORT_LEVEL fixes the effort (`locked`), and the panel's settings may say so too,
   * through the env of a project's settings file. Claude Code then refuses any other level, so the panel shows the
   * fixed one and nothing is set or kept for the conversation.
   *
   * The extension drops its answer while it finds no panel for the conversation, so the question is asked once a second
   * five times, then every ten seconds until an answer comes. With claudeCodePlus.rememberEffortPerConversation off
   * the answer says so, and nothing is set or kept until the panel shows another conversation.
   *
   * The page watches the effort signal and keeps a pick a microtask after it, as 96-model-memory.js does with the
   * model, so a tab closed right after a pick still keeps it.
   *
   * A level picked before the answer comes is the conversation's level from then on, and it is kept at once. The
   * panel's setEffortLevel counts each call in effortChangeCount, and the page calls it only once the answer has come,
   * so on a session the page has not seen before any count at all is a pick, made before the page started.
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
  /* Whether the panel has the effort the conversation's process reports. */
  var ownEffortKnown = function(){ return !!(sessionRef && sessionRef.claudeChannelId && sessionRef.effortSeeded === true); };
  /* Whether the model kept for the conversation has been put back first: setting it may move the effort. */
  var ownEffortModelDone = function(sid){
    return typeof modelStep !== 'number' || modelStep === 3 || (modelStep === 2 && modelFor.toLowerCase() === sid.toLowerCase());
  };
  /* CLAUDE_CODE_EFFORT_LEVEL in the env of the settings the panel is given, which include a project's settings files. */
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
