// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

// Text the agent map cuts short, shown whole: a background task's name, a truncated row on hover, a card's title, the
// command a shell task runs, and the report a subagent handed back.
// Fragment of the in-page script - see README.md in this folder.

  /*
   * The call that started a background task, from the conversation's messages.
   *
   * The CLI names a shell task by the start of the description it was given, ending in "...", and that shortened name
   * is all the panel is told. The call itself carries the whole description and the command. The panel keeps the id of
   * that call on the task (toolUseId) when it saw the task start; otherwise the call's result names the task's id.
   *
   * A call found is kept for good, since a call's input does not change once the tool runs. A miss is kept only until
   * the messages change, so a lookup the map's render repeats does not walk the conversation again.
   */
  var FULL_TASK_ID = /^[\w-]{1,64}$/;
  var fullFound = {}, fullFoundN = 0, fullMiss = { list: null, n: -1, keys: {} };
  var fullBlocks = function(m){ return m && Array.isArray(m.content) ? m.content : []; };
  /* The text of a tool result, which is a string or a list of blocks. */
  var fullResultText = function(b){
    var r = b && b.toolResult && b.toolResult.value, c = r && r.content;
    if (typeof c === 'string') return c;
    if (!Array.isArray(c)) return '';
    var out = '';
    for (var i = 0; i < c.length; i++) if (c[i] && typeof c[i].text === 'string') out += c[i].text + '\n';
    return out;
  };
  /* The tool_use content of the call in `msgs` that started `task`, newest first, or null. */
  var findTaskCall = function(msgs, task){
    var use = typeof task.toolUseId === 'string' && task.toolUseId ? task.toolUseId : '';
    var id = String(task.taskId || ''), named = !use && FULL_TASK_ID.test(id) ? new RegExp('\\bID: ' + id.replace(/-/g, '\\-') + '\\b') : null;
    if (!use && !named) return null;
    for (var i = msgs.length - 1; i >= 0; i--) {
      var bs = fullBlocks(msgs[i]);
      for (var k = 0; k < bs.length; k++) {
        var c = bs[k] && bs[k].content;
        if (!c || c.type !== 'tool_use') continue;
        if (use ? c.id === use : named.test(fullResultText(bs[k]))) return c;
      }
    }
    return null;
  };
  var taskCallOf = function(task, session){
    if (!task || typeof task !== 'object') return null;
    var s = session || sessionRef, msgs = s && s.messages && s.messages.value;
    if (!Array.isArray(msgs)) return null;
    var key = typeof task.toolUseId === 'string' && task.toolUseId ? 'u:' + task.toolUseId : 't:' + String(task.taskId || '');
    if (Object.prototype.hasOwnProperty.call(fullFound, key)) return fullFound[key];
    if (fullMiss.list !== msgs || fullMiss.n !== msgs.length) fullMiss = { list: msgs, n: msgs.length, keys: {} };
    if (fullMiss.keys[key]) return null;
    var call = findTaskCall(msgs, task);
    if (!call) { fullMiss.keys[key] = true; return null; }
    if (++fullFoundN > 500) { fullFound = {}; fullFoundN = 1; }
    fullFound[key] = call;
    return call;
  };

  var fullFlat = function(s){ return String(s).replace(/\s+/g, ' ').trim(); };
  var FULL_ELLIPSIS = /\s*(?:\.\.\.|…)$/;
  /* The whole text that `shown` is the start of, from the call's description or else its command; '' when `shown` is
     not cut short or the call gives nothing longer that starts the same way. */
  var fullTaskText = function(shown, input){
    if (!input || typeof input !== 'object') return '';
    var cut = fullFlat(shown || ''), stem = cut.replace(FULL_ELLIPSIS, '');
    var picks = [input.description, input.command];
    for (var i = 0; i < picks.length; i++) {
      if (typeof picks[i] !== 'string' || !picks[i].trim()) continue;
      var whole = fullFlat(picks[i]);
      if (whole === cut) return '';
      if (!cut || (stem && whole.length > stem.length && whole.indexOf(stem) === 0)) return whole;
    }
    return '';
  };

  /* A background task's name (the patched panel's task name function, src/webview.js): the whole description when the
     CLI gave only its start, or '' to keep the panel's. */
  window.__cceTaskName = function(task){
    try {
      if (!isOn() || !task) return '';
      var call = taskCallOf(task);
      return call ? fullTaskText(task.description, call.input) : '';
    } catch (e) { return ''; }
  };

  /*
   * The command a background task runs, in its card in the agent map, between the line saying how it stands and its
   * output: without output yet, nothing else in the card says what it does. Built with the panel's element function `h`
   * in the panel's own render; null when the call that started the task gave no command. From 2.1.336 the new look's
   * card shows the command itself when it knows it at the card's first render, and this block is then hidden (FULL_CSS).
   */
  window.__cceTaskCommand = function(h, task){
    try {
      if (typeof h !== 'function' || !isOn() || !task) return null;
      var call = taskCallOf(task), cmd = call && call.input && call.input.command;
      if (typeof cmd !== 'string' || !cmd.trim()) return null;
      putFullStyle();
      return h('div', { 'data-cce-task-cmd': '', children: [
        h('div', { 'data-cce-task-cmd-label': '', children: ['Command'] }),
        h('pre', { 'data-cce-task-cmd-text': '', children: [cmd] }),
      ] });
    } catch (e) { return null; }
  };

  /*
   * A subagent's report, in its card. A subagent that hands its report back with SubagentHandback has it delivered as
   * a message from it; the card, in the old look, says only that it was, and to read it there. That message is among the
   * conversation's messages, from the agent's task, and carries the report as the agent wrote it. The new look shows the
   * report itself where it can, and this is not reached then.
   */
  var HANDED_LINE = /^This agent's report was delivered to you as a message from "[\w-]{1,100}" \(its [^()\n]{1,80} call\)[^\n]*Read it there; it is not repeated here\.$/;
  var HANDED_FRAME = /^\[Subagent hand-back\]/;
  /* The report inside a hand-back message's text, as the panel reads it: a frame line, the report after it, and every
     other line indented two spaces. */
  var handedReportIn = function(text){
    var lines = String(text || '').split('\n'), at = -1;
    for (var i = 0; i < lines.length && at < 0; i++) if (HANDED_FRAME.test(lines[i])) at = i;
    if (at < 0) return '';
    for (var k = 0; k < lines.length; k++) if (k !== at && lines[k].slice(0, 2) !== '  ') return '';
    var out = [];
    for (var j = at + 1; j < lines.length; j++) out.push(lines[j].slice(2));
    return out.join('\n').trim();
  };
  var handedMessageText = function(m){
    var bs = fullBlocks(m), out = [];
    for (var i = 0; i < bs.length; i++) { var c = bs[i] && bs[i].content; if (c && c.type === 'text' && typeof c.text === 'string') out.push(c.text); }
    return out.join('\n');
  };
  /* The report the newest hand-back of task `id` in `msgs` carries, or ''. */
  var handedReportOf = function(msgs, id){
    for (var i = msgs.length - 1; i >= 0; i--) {
      var m = msgs[i], o = m && m.origin;
      if (!o || m.type !== 'user' || o.kind !== 'peer' || o.handback !== true || o.senderTaskId !== id) continue;
      if (typeof o.handbackReportText === 'string' && o.handbackReportText.trim()) return o.handbackReportText.trim();
      return handedReportIn(typeof o.body === 'string' ? o.body : handedMessageText(m));
    }
    return '';
  };
  /* `text` with the line saying the report went elsewhere replaced by that report; null to keep the panel's text. */
  var handedText = function(agent, msgs, text){
    if (!agent || typeof agent.taskId !== 'string' || !Array.isArray(msgs) || typeof text !== 'string') return null;
    var lines = text.split('\n');
    for (var i = 0; i < lines.length; i++) {
      if (!HANDED_LINE.test(lines[i].trim())) continue;
      var report = handedReportOf(msgs, agent.taskId);
      if (!report) return null;
      lines[i] = report;
      return lines.join('\n');
    }
    return null;
  };
  window.__cceHanded = function(agent, msgs, text){
    try { return isOn() ? handedText(agent, msgs, text) : null; } catch (e) { return null; }
  };

  /*
   * A card's title wraps instead of ending in an ellipsis, in both looks (the new look's own rule stops at three lines),
   * with its dot beside the first line. The command block takes the look of the card's Prompt block.
   */
  var FULL_CSS = [
    '[role="dialog"] [class*="cardTitle_"][class*="cardTitle_"]>span:last-child{white-space:normal;overflow:visible;'
      + 'overflow-wrap:anywhere;display:block;-webkit-line-clamp:none;line-clamp:none}',
    '[class*="cardTitle_"]>[data-status-dot]:first-child{align-self:flex-start;margin-top:calc(.5lh - 4px)}',
    // The back and close buttons stay by the title's first line, as Claude Code keeps them by a tall title.
    '[role="dialog"] [class*="header_"]:has(>h3>[class*="cardTitle_"])>button{align-self:flex-start}',
    '[data-cce-task-cmd]{margin-top:10px}',
    // Claude Code's own command block comes before this one in the same card.
    '[data-task-command]~[data-cce-task-cmd]{display:none}',
    '[data-cce-task-cmd-label]{color:var(--app-secondary-foreground, var(--vscode-descriptionForeground));font-size:.85em}',
    '[data-cce-task-cmd-text]{white-space:pre-wrap;word-break:break-word;margin:4px 0 0;padding:8px;max-height:160px;overflow-y:auto;'
      + 'font-family:var(--app-monospace-font-family, var(--vscode-editor-font-family, monospace));font-size:.85em;'
      + 'border:.5px solid var(--app-input-border, rgba(128,128,128,.4));border-radius:5px;'
      + 'background:var(--app-tool-background, var(--vscode-textCodeBlock-background, transparent))}',
  ].join('\n');
  var fullStyle = null;
  var putFullStyle = function(){
    if (fullStyle) return;
    try {
      var el = document.createElement('style');
      el.setAttribute('data-cce-full-css', '1');
      el.textContent = FULL_CSS;
      (document.head || document.documentElement).appendChild(el);
      fullStyle = el;
    } catch (e) {}
  };

  /*
   * The whole text of a row cut short, on hover, in the agent map and the cards it opens: a row's title (a subagent, a
   * background task, the conversation's own row) and a line of a subagent's tool calls. Only a row whose text runs
   * past its box gets one. One listener on the document reads that when the pointer comes onto a row, so the sweeps do
   * nothing for it. The label is the page's own (05-page-setup.js), since the panel shows no native title.
   */
  var CUT_PLACE = '[data-cce-map-me],[class*="cardTitle_"]';
  var cutRuns = function(el){
    if (!el || typeof el.scrollWidth !== 'number') return false;
    if (el.scrollWidth > el.clientWidth) return true;
    var clamp = '';
    try { clamp = String(getComputedStyle(el).webkitLineClamp || 'none'); } catch (e) {}
    return clamp !== 'none' && clamp !== '' && el.scrollHeight > el.clientHeight;
  };
  /* The text of the first element in `box`, itself and two levels down, that runs past its box; '' when none does. */
  var cutTextIn = function(box){
    var els = [box], kids = box.children || [];
    for (var k = 0; k < kids.length && els.length < 24; k++) {
      els.push(kids[k]);
      var inner = kids[k].children || [];
      for (var g = 0; g < inner.length && els.length < 24; g++) els.push(inner[g]);
    }
    for (var j = 0; j < els.length; j++) {
      if (!cutRuns(els[j])) continue;
      var t = fullFlat(els[j].textContent || '');
      if (t) return t;
    }
    return '';
  };
  /* { at, box } for the element `t` is in: `at` the row the label goes over, `box` the part whose text counts. */
  var cutPlaceOf = function(t){
    var el = t && (t.nodeType === 1 ? t : t.parentElement);
    if (!el || !el.closest) return null;
    var dialog = el.closest('[role="dialog"]');
    if (!dialog || !dialog.querySelector(CUT_PLACE)) return null;
    var call = el.closest('li[class*="toolCall_"]');
    if (call && dialog.contains(call)) return { at: call, box: call };
    var row = el.closest('button');
    var title = el.closest('[class*="rowTitle_"]') || (row && row.querySelector(':scope > [class*="rowTitle_"]'));
    if (!title || !dialog.contains(title)) return null;
    return { at: row && row.contains(title) ? row : title, box: title };
  };
  var cutAt = null, cutBox = null;
  var cutDrop = function(){
    if (cutBox && typeof tips === 'object' && tips.current() === cutBox) hideLabel();
    cutAt = cutBox = null;
  };
  var cutOver = function(ev){
    try {
      var got = isOn() ? cutPlaceOf(ev && ev.target) : null;
      if (got && got.at === cutAt) return;
      cutDrop();
      if (!got) return;
      var text = cutTextIn(got.box);
      if (!text) return;
      showLabel(got.at, text);
      labelShownAt(got.at);
      cutAt = got.at;
      cutBox = tips.current();
    } catch (e) {}
  };
  var cutOut = function(ev){
    try {
      if (!cutAt) return;
      var to = ev && ev.relatedTarget;
      if (to && cutAt.contains(to)) return;
      cutDrop();
    } catch (e) {}
  };
  var listenForCuts = function(){
    document.addEventListener('pointerover', cutOver, true);
    document.addEventListener('pointerout', cutOut, true);
    document.addEventListener('pointerdown', function(){ try { cutDrop(); } catch (e) {} }, true);
  };

  if (typeof module === 'object' && module && module.exports) {
    module.exports = { findTaskCall: findTaskCall, fullTaskText: fullTaskText, handedReportIn: handedReportIn, handedText: handedText,
      cutTextIn: cutTextIn, HANDED_LINE: HANDED_LINE };
  }
