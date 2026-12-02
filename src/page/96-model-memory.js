// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

// Each conversation's own model: picked again when the panel shows the conversation; a new choice replaces it.
// Fragment of the in-page script - see README.md in this folder.

  /*
   * A conversation's Claude process starts with the model in Claude Code's settings file, which a pick in any other
   * conversation may have changed (src/model-memory.js). So once the panel has started the conversation's Claude
   * process, and the picker shows the model that process started with, this asks the extension for the model kept for
   * the conversation. If one is kept and the picker shows a different one, the kept model is set again through the
   * panel's own setModel, which Claude Code's host, as patched by src/host.js, applies to this conversation alone. The
   * picker shows no model while the settings file names none; then the first model picked is the first one kept. After
   * that, the model is kept each time the panel changes it: the panel counts each change it makes
   * (modelSelectionWrites), whether a person picked a model or Claude Code moved the conversation to another.
   *
   * The extension drops its answer while it finds no panel for the conversation, so the question is asked once a second
   * five times, then every ten seconds until an answer comes. With claudeCodePlus.rememberModelPerConversation off the
   * answer says so, and nothing is picked or kept until the panel shows another conversation.
   *
   * A model picked before the answer comes is the conversation's model from then on, and it is kept at once rather than
   * when the answer comes: a tab closed in between would otherwise lose the pick, and an answer naming another model
   * would otherwise pick that one over it. modelSwitches, which only setModel counts, tells a pick apart from Claude
   * Code's own changes; the page itself calls setModel only once the answer has come, so on a session the page has not
   * seen before any count at all is a pick, made before the page started.
   *
   * The picker's signal is watched, so that a pick is kept in the task that made it, a microtask later, once setModel
   * has counted it: a pick changes nothing but text, which starts no sweep, and a tab closed right after a pick takes
   * the page and anything it has not posted yet with it.
   */
  var MODEL_ASK_MS = 1000, MODEL_ASK_SLOW_MS = 10000, MODEL_FAST_ASKS = 5;
  /* modelStep: 0 waiting for the conversation to start, 1 asked, 2 answered, 3 off. */
  var modelFor = '', modelStep = 0, modelAsks = 0, modelAskedAt = 0, modelCount = -1, modelWired = false;
  var modelRef = null, modelSwitchBase = -1;
  /* If posting fails, the next modelFollow asks again, but a model to keep is sent again only when it changes. */
  var modelPost = function(m){ try { acquireVsCodeApi().postMessage(m); } catch (e) {} };
  var modelShown = function(){ var v = sigValue('modelSelection'); return typeof v === 'string' && v ? v : ''; };
  var modelChanges = function(){ var n = sessionRef && sessionRef.modelSelectionWrites; return typeof n === 'number' ? n : -1; };
  var modelSwitchCount = function(){ var n = sessionRef && sessionRef.modelSwitches; return typeof n === 'number' ? n : -1; };
  /* Whether a model has been picked since the panel showed the conversation. */
  var modelPicked = function(){ var n = modelSwitchCount(); return n >= 0 && modelSwitchBase >= 0 && n > modelSwitchBase; };
  /* Whether the panel has started a Claude process for the conversation. */
  var modelStarted = function(){ return !!(sessionRef && sessionRef.claudeChannelId); };
  var modelSub = null;
  var modelWatch = function(){
    if (modelSub) { try { modelSub(); } catch (e) { /* gone with its session */ } modelSub = null; }
    var sig = sessionRef && sessionRef.modelSelection;
    if (!sig || typeof sig.subscribe !== 'function') return;
    try {
      modelSub = sig.subscribe(function(){
        try { Promise.resolve().then(function(){ try { modelFollow(); } catch (e) {} }); } catch (e) { /* the next sweep or tick */ }
      });
    } catch (e) { modelSub = null; }
  };
  var modelKeepPick = function(sid){
    var shown = modelShown();
    if (shown) modelPost({ type: 'cce_model_keep', sessionId: sid, model: shown });
    modelCount = modelChanges();
    modelStep = 2;
  };
  var modelArrived = function(m){
    if (m.on !== true) { modelStep = 3; return; }
    if (modelPicked()) { modelKeepPick(modelFor); return; }
    var shown = modelShown(), kept = typeof m.model === 'string' && m.model ? m.model : '';
    if (kept && kept !== shown && sessionRef && typeof sessionRef.setModel === 'function') {
      try {
        var p = sessionRef.setModel({ value: kept });
        if (p && typeof p.catch === 'function') p.catch(function(){});
      } catch (e) { /* the picker keeps what it shows */ }
    } else if (!kept && shown) modelPost({ type: 'cce_model_keep', sessionId: modelFor, model: shown });
    modelCount = modelChanges();
    modelStep = 2;
  };
  var modelFollow = function(){
    var sid = sigValue('sessionId');
    sid = typeof sid === 'string' && /^[0-9a-f-]{36}$/i.test(sid) ? sid : '';
    var moved = sid.toLowerCase() !== modelFor.toLowerCase();
    if (sessionRef !== modelRef) { modelRef = sessionRef; modelSwitchBase = 0; modelWatch(); }
    else if (moved) modelSwitchBase = modelSwitchCount();
    if (moved) { modelFor = sid; modelStep = 0; modelAsks = 0; modelAskedAt = 0; modelCount = -1; }
    if (!modelWired) {
      modelWired = true;
      window.addEventListener('message', function(ev){
        var d = ev && ev.data, m = d && d.type === 'from-extension' ? d.message : null;
        if (!m || m.type !== 'cce_model' || typeof m.sessionId !== 'string' || !modelFor
          || m.sessionId.toLowerCase() !== modelFor.toLowerCase() || modelStep !== 1) return;
        try { modelArrived(m); } catch (e) { /* asked again on a later sweep */ }
      });
    }
    if (!sid || modelStep === 3) return;
    if (modelStep === 2) {
      var n = modelChanges(), shown = modelShown();
      if (n >= 0 && n !== modelCount) {
        modelCount = n;
        if (shown) modelPost({ type: 'cce_model_keep', sessionId: sid, model: shown });
      }
      return;
    }
    if (modelPicked()) { modelKeepPick(sid); return; }
    if (modelStep === 0) {
      if (!modelStarted()) return;
      modelStep = 1;
    }
    var now = Date.now();
    if (modelAskedAt && now - modelAskedAt < (modelAsks < MODEL_FAST_ASKS ? MODEL_ASK_MS : MODEL_ASK_SLOW_MS)) return;
    modelAskedAt = now;
    modelAsks++;
    modelPost({ type: 'cce_model_ask', sessionId: sid });
  };
