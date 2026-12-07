// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

// The plan bar right above the input box: where this conversation's work plan stands, in one line.
// Fragment of the in-page script - see README.md in this folder.

  /*
   * Agent Plus's fragment draws the bar (04-plan-bar.js, agentPlusPlanBar); this places it and feeds it. It goes in
   * right before the input's form, in the wrapper that also holds the panel's own banners above the form, so it is as
   * wide as the input box, and the room Claude Code keeps under the messages for the input area grows with it. The
   * extension sends the summary of this panel's conversation (cce_plan_bar, src/plan-bar.js) when asked and whenever it
   * changes; a summary of another conversation is ignored. A click goes back to the extension, and src/plan-bar.js says
   * what each one opens. For a click on a supervisor's own label this hands the bar onManaged; a bar copied from an
   * Agent Plus that does not know that option takes the click as one on the rest of the bar. In a hover list, a click on
   * what a row waits for comes back as onOpen with that row's number, or as onConversation; a bar copied from an Agent
   * Plus older than those links calls onOpen with nothing and never calls onConversation. The label's words follow
   * the language of the supervisor badge (supLangNow, 97-supervisor-rows.js). Switched off
   * (claudeCodePlus.show.planBar), or with the extension switched off, the bar is taken out and the panel stops asking
   * for summaries.
   */
  var PLANBAR = null, planBarSession = '', planBarSummary = null, planBarHas = '', planBarAsks = 0, planBarAskedAt = 0, planBarWired = false;
  var planBarWasOff = false;
  /* The summary the bar was last handed. The bar draws from nothing else, so handing it the same object again on every
     sweep and tick could only draw the same thing. */
  var planBarFed = undefined;
  var feedPlanBar = function(s){
    if (s === planBarFed) return;
    planBarFed = s;
    PLANBAR.update(s);
  };
  var planBarPost = function(m){ try { acquireVsCodeApi().postMessage(m); } catch (e) { /* asked again on a later sweep */ } };
  var planBarSelf = function(){ var s = sigValue('sessionId'); return typeof s === 'string' ? s : ''; };
  /* Chinese or English, the same as the supervisor badge. For Chinese the bar gets VS Code's display language when
     that is Chinese, so zh-tw shows traditional script, and 'zh' when only the setting asks for Chinese. The setting
     and VS Code's language come in the live stylesheet, so the next sweep picks up a change. */
  var planBarLang = '';
  var planBarLangNow = function(){
    try {
      var lang = typeof supLangNow === 'function' ? supLangNow() : 'en';
      if (lang !== 'zh') return lang;
      var ui = typeof supLive === 'function' ? String(supLive().ui || '').toLowerCase() : '';
      return /^zh[-_]/.test(ui) ? ui : 'zh';
    } catch (e) { return 'en'; }
  };
  /* Asked once, then once a second five times, and after that every ten seconds until an answer comes. It is also asked
     at once when the extension says it has registered with Agent Plus (cce_plan_bar_ready), since a panel can open
     before the extension is listening. */
  var askPlanBar = function(id){
    if (planBarHas === id) return;
    var now = Date.now();
    if (planBarAskedAt && now - planBarAskedAt < (planBarAsks < 5 ? 1000 : 10000)) return;
    planBarAskedAt = now;
    planBarAsks++;
    planBarPost({ type: 'cce_plan_bar_ask', sessionId: id });
  };
  var wirePlanBar = function(){
    if (planBarWired) return;
    planBarWired = true;
    window.addEventListener('message', function(ev){
      var d = ev && ev.data, m = d && d.type === 'from-extension' ? d.message : null;
      if (m && m.type === 'cce_plan_bar_ready') {
        if (planBarHas !== planBarSelf()) { planBarAsks = 0; planBarAskedAt = 0; }
        try { ensurePlanBar(); } catch (e) { /* the next sweep asks */ }
        return;
      }
      if (!m || m.type !== 'cce_plan_bar' || typeof m.sessionId !== 'string' || m.sessionId !== planBarSelf()) return;
      planBarSummary = m.summary && typeof m.summary === 'object' ? m.summary : null;
      planBarHas = m.sessionId;
      try { ensurePlanBar(); } catch (e) { /* the next sweep draws it */ }
    });
  };
  var dropPlanBar = function(){
    if (PLANBAR) { PLANBAR.destroy(); PLANBAR = null; }
    planBarFed = undefined;
  };
  var ensurePlanBar = function(){
    if (!isOn() || isOff('planBar')) { dropPlanBar(); planBarWasOff = true; return; }
    var self = planBarSelf();
    /* A new conversation in this panel, or the bar switched back on: what was drawn may be out of date. */
    if (self !== planBarSession || planBarWasOff) {
      planBarSession = self; planBarSummary = null; planBarHas = ''; planBarAsks = 0; planBarAskedAt = 0; planBarWasOff = false;
    }
    if (self) askPlanBar(self);
    var send = sendButton(), form = send && send.closest ? send.closest('form') : null;
    if (!self || !form || !form.parentElement) { if (PLANBAR) feedPlanBar(null); return; }
    var lang = planBarLangNow();
    if (!PLANBAR) {
      planBarFed = undefined;
      planBarLang = lang;
      PLANBAR = agentPlusPlanBar.create(document, {
        /* `row` comes with a click on what a row waits for when that is another row of this plan. */
        onOpen: function(a){
          var m = { type: 'cce_plan_bar_open', sessionId: planBarSession, part: 'plan' };
          if (a && typeof a.row === 'string' && a.row) m.row = a.row;
          planBarPost(m);
        },
        onAnswer: function(){ planBarPost({ type: 'cce_plan_bar_open', sessionId: planBarSession, part: 'answer' }); },
        /* The extension looks up the lead in its own copy of this conversation's summary, so the page sends no ids. */
        onSupervisor: function(){ planBarPost({ type: 'cce_plan_bar_open', sessionId: planBarSession, part: 'supervisor' }); },
        onManaged: function(){ planBarPost({ type: 'cce_plan_bar_open', sessionId: planBarSession, part: 'managed' }); },
        /* The conversation a row waits for. The extension opens it only if this conversation's summary names it. */
        onConversation: function(c){
          if (!c || typeof c.sessionId !== 'string' || !c.sessionId) return;
          planBarPost({ type: 'cce_plan_bar_open', sessionId: planBarSession, part: 'conversation',
            toSourceId: typeof c.sourceId === 'string' ? c.sourceId : '', toSessionId: c.sessionId });
        },
        lang: lang,
        css: 'border-radius:var(--corner-radius-large, 6px);background:var(--app-input-secondary-background, var(--vscode-input-background, #252526))'
      });
    } else if (lang !== planBarLang) {
      planBarLang = lang;
      PLANBAR.language(lang);
    }
    /* The width is read only when the bar is put in place; after that the fragment's own ResizeObserver refits it. */
    if (PLANBAR.el.parentElement !== form.parentElement || PLANBAR.el.nextSibling !== form) {
      form.parentElement.insertBefore(PLANBAR.el, form);
      PLANBAR.fit(form.getBoundingClientRect().width);
    }
    feedPlanBar(planBarSummary);
  };
