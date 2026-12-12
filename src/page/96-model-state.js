// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

// This page script reports the model and effort this panel's conversation will use next and applies changes requested
// through a supervisor.
// Fragment of the in-page script - see README.md in this folder.

  /*
   * The extension writes each conversation's model file (src/model-file.js) from the script's ccp_model_state message,
   * which includes the current model, its name as shown in the picker, its effort if the model takes one, and the
   * available models in picker order with the efforts each takes. On each page sweep, on each tick of the page's timer,
   * and when the panel's model or effort changes, the script reads the picker state and posts ccp_model_state only if
   * that state differs from what it last posted. A picker that shows no model follows Claude Code's default, posted as
   * "". Until 96-model-memory.js and 96-effort-memory.js have their answers, the picker may still show what Claude Code
   * started the conversation with rather than its own choice, so nothing is posted before then. Those answers can come
   * after the last sweep, which is why the timer reads it too.
   *
   * When the user asks a supervisor to change this conversation's model or effort, the page receives ccp_model_set
   * (src/model-file.js setModel). The page calls the panel's setModel and setEffortLevel just as a person selecting the
   * model and effort in the picker would, so 96-model-memory.js and 96-effort-memory.js save the selection as this
   * conversation's choice; it then replies with ccp_model_set_done and the model and effort the picker shows.
   */
  var MS_MAX = 200, MS_CHOICES = 200, MS_EFFORTS = 10, MS_SETTLE_MS = 800;
  var msLast = '', msRef = null, msSubs = [], msWired = false;
  var msPost = function(m){ try { acquireVsCodeApi().postMessage(m); } catch (e) {} };
  var msText = function(v){ return typeof v === 'string' && !/[\u0000-\u001f]/.test(v) ? v.slice(0, MS_MAX) : ''; };
  var msModels = function(){
    var c = sessionRef && sessionRef.drawnClaudeConfig && sessionRef.drawnClaudeConfig.value;
    return c && Array.isArray(c.models) ? c.models : null;
  };
  /* The picker's entry for `value`, by the rule Claude Code uses: "" and "default" are the default entry, and a full
     model name is matched against each entry's resolvedModel. */
  var msEntry = function(list, value){
    var v = !value || value === 'default' ? 'default' : value;
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].value === v) return list[i];
    for (var j = 0; j < list.length; j++) if (list[j] && list[j].value !== 'default' && list[j].resolvedModel === v) return list[j];
    return null;
  };
  var msEfforts = function(o){
    if (!o || !o.supportsEffort) return [];
    var l = Array.isArray(o.supportedEffortLevels) ? o.supportedEffortLevels : ['low', 'medium', 'high'];
    return l.filter(function(e){ return typeof e === 'string' && /^[a-z]{1,20}$/.test(e); }).slice(0, MS_EFFORTS);
  };
  var msState = function(sid){
    var model = msText(sigValue('modelSelection')), list = msModels(), o = list ? msEntry(list, model) : null;
    var effort = o && o.supportsEffort ? msText(sigValue('effortLevel')) : '';
    var st = { type: 'ccp_model_state', sessionId: sid, model: model, label: msText(o && o.displayName) || model,
      effort: effort === 'auto' ? '' : effort };
    if (list) {
      st.choices = [];
      for (var i = 0; i < list.length && st.choices.length < MS_CHOICES; i++) {
        var c = list[i], v = c && msText(c.value);
        if (v) st.choices.push({ model: v, label: msText(c.displayName) || v, efforts: msEfforts(c) });
      }
    }
    return st;
  };
  /* Whether 96-model-memory.js and 96-effort-memory.js have each answered for this conversation or are switched off. */
  var msSettled = function(sid){
    var model = typeof modelStep !== 'number' || modelStep === 3 || (modelStep === 2 && modelFor.toLowerCase() === sid.toLowerCase());
    var effort = typeof ownEffortStep !== 'number' || ownEffortStep === 3 || (ownEffortStep === 2 && ownEffortFor.toLowerCase() === sid.toLowerCase());
    return model && effort;
  };
  var msWatch = function(){
    for (var i = 0; i < msSubs.length; i++) { try { msSubs[i](); } catch (e) { /* gone with its session */ } }
    msSubs = [];
    var names = ['modelSelection', 'effortLevel', 'drawnClaudeConfig'];
    for (var j = 0; j < names.length; j++) {
      var sig = sessionRef && sessionRef[names[j]];
      if (!sig || typeof sig.subscribe !== 'function') continue;
      try { msSubs.push(sig.subscribe(function(){ try { Promise.resolve().then(function(){ try { msFollow(); } catch (e) {} }); } catch (e) {} })); } catch (e) { /* the next sweep */ }
    }
  };
  /* Sets the model first, since the new model may support other effort levels. */
  var msApply = function(m){
    var sid = sigValue('sessionId');
    if (typeof sid !== 'string' || sid.toLowerCase() !== m.sessionId.toLowerCase() || !sessionRef) {
      msPost({ type: 'ccp_model_set_done', id: m.id, sessionId: m.sessionId, ok: false });
      return;
    }
    var p = Promise.resolve();
    if (m.model && m.model !== msText(sigValue('modelSelection')) && typeof sessionRef.setModel === 'function') {
      p = p.then(function(){ return sessionRef.setModel({ value: m.model }); });
    }
    if (m.effort && typeof sessionRef.setEffortLevel === 'function') {
      p = p.then(function(){ return new Promise(function(done){ setTimeout(done, MS_SETTLE_MS); }); })
        .then(function(){ if (m.effort !== msText(sigValue('effortLevel'))) return sessionRef.setEffortLevel(m.effort); });
    }
    p.catch(function(){}).then(function(){ return new Promise(function(done){ setTimeout(done, MS_SETTLE_MS); }); }).then(function(){
      var st = msState(sid);
      msPost({ type: 'ccp_model_set_done', id: m.id, sessionId: sid, ok: true, model: st.model, label: st.label, effort: st.effort });
    });
  };
  var msFollow = function(){
    if (!msWired) {
      msWired = true;
      window.addEventListener('message', function(ev){
        var d = ev && ev.data, m = d && d.type === 'from-extension' ? d.message : null;
        if (!m || m.type !== 'ccp_model_set' || typeof m.sessionId !== 'string' || typeof m.id !== 'string') return;
        try { msApply({ id: m.id, sessionId: m.sessionId, model: msText(m.model), effort: msText(m.effort) }); } catch (e) { /* no answer: the extension's wait runs out */ }
      });
    }
    if (sessionRef !== msRef) { msRef = sessionRef; msLast = ''; msWatch(); }
    var sid = sigValue('sessionId');
    sid = typeof sid === 'string' && /^[0-9a-f-]{36}$/i.test(sid) ? sid : '';
    if (!sid || !msSettled(sid)) return;
    var st = msState(sid), key = JSON.stringify(st);
    if (key === msLast) return;
    msLast = key;
    msPost(st);
  };
