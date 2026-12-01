// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

// The model kept for this conversation: put back when the panel shows it, and kept again when it changes.
// Fragment of the in-page script - see README.md in this folder.

  /*
   * A conversation's Claude process starts with the model in Claude Code's settings file, which a pick in any other
   * conversation may have changed since (src/model-memory.js). So once the panel has started the conversation's Claude
   * process, this asks the extension for the model kept for the conversation. If one is kept and the picker shows
   * another, it is picked again through the panel's own pick, which the patched host applies to this conversation
   * alone. If none is kept, the model the picker shows is kept; the picker shows none while the settings file names no
   * model, and then nothing is kept until a model is picked. After that, the model is kept each time the panel changes
   * it: the panel counts each change it makes (modelSelectionWrites), whether a person picked a model or Claude Code
   * moved the conversation to another, so the count alone says one happened.
   *
   * Asked once a second five times, then every ten seconds until an answer comes, and asked again from the start for
   * another conversation. With claudeCodePlus.rememberModelPerConversation off the answer says so, and nothing is picked
   * or kept until the panel shows another conversation.
   */
  var MODEL_ASK_MS = 1000, MODEL_ASK_SLOW_MS = 10000, MODEL_FAST_ASKS = 5;
  /* modelStep: 0 waiting for the conversation to start, 1 asked, 2 settled, 3 off. */
  var modelFor = '', modelStep = 0, modelAsks = 0, modelAskedAt = 0, modelCount = -1, modelWired = false;
  var modelPost = function(m){ try { acquireVsCodeApi().postMessage(m); } catch (e) { /* asked or kept again later */ } };
  var modelShown = function(){ var v = sigValue('modelSelection'); return typeof v === 'string' && v ? v : ''; };
  var modelChanges = function(){ var n = sessionRef && sessionRef.modelSelectionWrites; return typeof n === 'number' ? n : -1; };
  /* Whether the panel has started a Claude process for the conversation, which is when the picker shows the model that
     process started with. */
  var modelStarted = function(){ return !!(sessionRef && sessionRef.claudeChannelId); };
  var modelArrived = function(m){
    if (m.on !== true) { modelStep = 3; return; }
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
    if (sid.toLowerCase() !== modelFor.toLowerCase()) { modelFor = sid; modelStep = 0; modelAsks = 0; modelAskedAt = 0; modelCount = -1; }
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
