// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

// Sections added to the official agent map: the commands this session left running detached, its scheduled prompts, the
// `claude -p` workers and the `claude --bg` sessions it started. Also the map's layout, which puts the conversation's
// own row first and gives all sections the same kind of heading, and the dots on the map's own row and on the footer
// button that opens the map.
// Fragment of the in-page script - see README.md in this folder.

  // Everything here runs inside the panel's own render, so a throw would take the dialog - and on past evidence the
  // whole page - down with it. Every entry point returns a harmless value instead.

  /*
   * The lists drawn here: a conversation's scheduled prompts, the `claude --bg` sessions and `claude -p` workers it
   * started, and the commands it left running detached, as the extension host last sent them (src/live-data.js). The
   * host reads them from files the panel cannot reach, and sends each panel its own conversation's lists whenever they
   * change.
   *
   * Held by conversation, since a panel can move to another in place. The page keeps at most two parts: the one for the
   * conversation it shows and the last one sent for another.
   */
  var LIVE_KINDS = ['schedule', 'background', 'workers', 'detached'];
  var liveBy = {};
  var liveHeld = function(sid){ return sid && Object.prototype.hasOwnProperty.call(liveBy, sid) ? liveBy[sid] : null; };
  var liveList = function(kind){
    var held = liveHeld(sigValue('sessionId'));
    return held && Array.isArray(held[kind]) ? held[kind] : [];
  };
  window.__cceLive = function(m){
    try {
      if (!m || typeof m.sessionId !== 'string' || !m.sessionId) return;
      var lists = {}, keep = {}, sid = sigValue('sessionId');
      for (var i = 0; i < LIVE_KINDS.length; i++) lists[LIVE_KINDS[i]] = Array.isArray(m[LIVE_KINDS[i]]) ? m[LIVE_KINDS[i]] : [];
      if (sid && sid !== m.sessionId && liveHeld(sid)) keep[sid] = liveBy[sid];
      keep[m.sessionId] = lists;
      liveBy = keep;
      mapMoved();
    } catch (e) {}
  };
  try {
    window.addEventListener('message', function(ev){
      var d = ev && ev.data, m = d && d.type === 'from-extension' ? d.message : null;
      if (m && m.type === 'cce_live') window.__cceLive(m);
    });
  } catch (e) { /* the map then shows none of the host's lists */ }
  /* Called on each tick of the page's timer (99-sweep.js); it asks for the shown conversation's lists when the page
     holds none. The host sends every panel its part on its first refresh, which answers an ask made before the host
     ran. */
  var liveAskedFor = '';
  var liveWanted = function(){
    var sid = sigValue('sessionId');
    if (typeof sid !== 'string' || !/^[0-9a-f-]{36}$/i.test(sid) || sid === liveAskedFor || liveHeld(sid)) return;
    liveAskedFor = sid;
    try { acquireVsCodeApi().postMessage({ type: 'cce_live_ask', sessionId: sid }); } catch (e) { /* the host's next change brings it */ }
  };

  var mySchedules = function(){ return liveList('schedule'); };

  var pad2 = function(s){ return String(s).length < 2 ? '0' + s : String(s); };
  /*
   * A reading of the schedule, or the expression as written. An expression this cannot read is shown verbatim: a wrong
   * plain-English reading would be worse than none, since the reader has no way to tell one from the other.
   *
   * The list form gets its own case because it is how a repeating gap is moved off the hour. A step of twenty in the
   * minute field can only fire at :00, :20 and :40, so the same twenty minutes shifted seven past the hour has to be
   * spelled out as `7,27,47`. (The step syntax itself is not written out here: the two characters that open it would
   * close this comment.)
   *
   * The gap is reported only when every gap matches, the wrap from the last minute of one hour to the first of the next
   * included. That last one is what makes the reading true rather than merely plausible: `5,25,40` looks evenly spaced
   * from inside the hour and is not, because the wrap is 25. Requiring it also means a reported gap always divides 60,
   * which is a property of the field itself - its pattern repeats every hour - and not a limit of this reading.
   */
  var minuteList = function(field){
    if (!/^\d+(,\d+)+$/.test(field)) return null;
    var parts = field.split(','), mins = [], i;
    for (i = 0; i < parts.length; i++) {
      var n = Number(parts[i]);
      if (!isFinite(n) || n < 0 || n > 59 || mins.indexOf(n) !== -1) return null;
      mins.push(n);
    }
    mins.sort(function(a, b){ return a - b; });
    return mins;
  };
  var evenGap = function(mins){
    var gap = 60 - mins[mins.length - 1] + mins[0];
    for (var i = 1; i < mins.length; i++) if (mins[i] - mins[i - 1] !== gap) return 0;
    return gap;
  };
  var cronText = function(cron){
    var c = String(cron || '').trim(), m;
    if ((m = /^\*\/(\d+) \* \* \* \*$/.exec(c))) return 'every ' + m[1] + ' min';
    if ((m = /^(\d+) \* \* \* \*$/.exec(c))) return 'hourly at :' + pad2(m[1]);
    if ((m = /^(\d+) (\d+) \* \* \*$/.exec(c))) return 'daily at ' + m[2] + ':' + pad2(m[1]);
    if ((m = /^([\d,]+) \* \* \* \*$/.exec(c))) {
      var mins = minuteList(m[1]);
      if (mins) {
        var gap = evenGap(mins);
        if (gap) return 'every ' + gap + ' min';
        var at = [];
        for (var i = 0; i < mins.length; i++) at.push(':' + pad2(mins[i]));
        return 'hourly at ' + at.join(', ');
      }
    }
    return c || 'unknown interval';
  };
  var agoText = function(ms){
    if (typeof ms !== 'number' || !isFinite(ms)) return 'never';
    var s = Math.round((Date.now() - ms) / 1000);
    if (s < 0) return 'just now';
    if (s < 90) return s + 's ago';
    var mins = Math.round(s / 60);
    if (mins < 90) return mins + ' min ago';
    var hrs = Math.round(mins / 60);
    return hrs < 36 ? hrs + 'h ago' : Math.round(hrs / 24) + 'd ago';
  };

  /*
   * How the map looks. Claude Code's dialog draws the conversation's own row, its subagents as a tree beside that row,
   * and the commands it put in the background, each group under a line of plain text the size of the rows. This page
   * draws its rows as Claude Code draws a row: a card with a dot, a title and a line under it. Each section sits under
   * a heading: a label in capitals and a count, smaller and bolder than the cards, behind a thin line. Claude Code's
   * two headings get the same look from attributes and the stylesheet, its text left in place.
   *
   * The stylesheet then moves the conversation's row to the top of the map, under a heading, and puts every section
   * after it, Claude Code's first. It does that only while the dialog still has the shape it was written against, which
   * the :has() selectors below check. Any other shape keeps Claude Code's order, with this page's sections above it.
   *
   * An empty section is left out; Claude Code does the same with its own background tasks. Its "0 agents" is hidden for
   * the same reason, since the conversation's row sits right under it. In the new look (claudeCode.newLook) Claude Code
   * writes a sentence in that heading's place while it has neither agents nor tasks, which is hidden too.
   *
   * Nothing of ours goes inside Claude Code's nodes: the sections come back from __cceSchedule as part of the panel's own
   * render, and its headings only get attributes and hover text.
   */
  var MAP_BOX = '[class*="content_"]:has(>[data-cce-map]>[data-cce-map-me]):has(>[class*="tree_"]>[class*="node_"]>[class*="rowMain_"])';
  var MAP_TREE = MAP_BOX + '>[class*="tree_"]', MAP_NODE = MAP_TREE + '>[class*="node_"]', MAP_KIDS = MAP_NODE + '>[class*="children_"]';
  var HEAD_SIZE = 'calc(var(--vscode-chat-font-size, 13px) - 2px)';
  var MAP_CSS = [
    MAP_BOX + '{display:flex;flex-direction:column;align-items:flex-start;box-sizing:border-box;padding-right:8px}',
    /* Claude Code darkens what is behind its dialogs to three quarters black on every theme, which on a light theme puts
       the map on a near-black ground; there it is dimmed a little instead, enough to set the map apart. The dialog is
       told by this page's heading in it rather than by MAP_BOX: a :has() cannot hold another, and a rule that tries is
       dropped whole. */
    ':is(body.vscode-light,body.vscode-high-contrast-light) [class*="overlay_"]:has([data-cce-map-me]){--app-modal-background:rgba(0,0,0,.3)}',
    MAP_TREE + ',' + MAP_NODE + ',' + MAP_BOX + '>[data-cce-map]{display:contents}',
    /* Claude Code's new look draws a scroll shadow at the top and at the bottom of a dialog's scrolling content: two
       sticky pseudo-elements 16px high, each with a margin of -16px under it. In this column they are flex items, which
       an overflowing map squeezed to nothing, leaving the two margins to lift every row 32px out of reach; and the bottom
       one came first. */
    MAP_BOX + '::before,' + MAP_BOX + '::after{flex-shrink:0}',
    MAP_BOX + '::after{order:7}',
    // A column that scrolls would otherwise squeeze its items, down to nothing for an item that clips its overflow.
    MAP_BOX + '>*,' + MAP_NODE + '>*,' + MAP_BOX + '>[data-cce-map]>*{flex-shrink:0}',
    MAP_BOX + '>[data-cce-map]>[data-cce-map-me]{display:block;order:1}',
    // Claude Code draws its own row 20px wider than the rest; in one column with the other cards it takes their width.
    MAP_NODE + '>[class*="rowMain_"]{order:2;position:relative;width:300px;max-width:100%}',
    MAP_NODE + '>[class*="rowMain_"]::after,' + MAP_KIDS + '::before,' + MAP_KIDS + '>[class*="child_"]::before,'
      + MAP_KIDS + '>[class*="child_"]::after{display:none}',
    MAP_BOX + '>[class*="subtitle_"]{order:3}',
    MAP_KIDS + '{order:4;margin-left:0;max-width:100%}',
    MAP_BOX + '>[class*="tasks_"]{order:5;align-self:stretch;margin-top:0;padding-right:0}',
    MAP_BOX + '>[data-cce-map]>[data-cce-map-section]{order:6;padding-right:0}',
    // A narrow side bar: the rows give up their fixed width rather than run past the edge.
    MAP_BOX + '>[class*="tasks_"]>[class*="row_"],' + MAP_KIDS + '>[class*="child_"]>[class*="node_"]>[class*="row_"]{max-width:100%}',
    '[data-cce-map-me]{display:none}',
    '.cce-map-head,[data-cce-map-cc]{display:block;align-self:stretch;box-sizing:border-box;margin:12px 0 0;padding-top:8px;'
      + 'border-top:1px solid var(--app-primary-border-color, rgba(128,128,128,.35));'
      + 'color:var(--vscode-sideBarSectionHeader-foreground, var(--app-primary-foreground));font-weight:700;letter-spacing:.04em;'
      + 'line-height:18px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:' + HEAD_SIZE + '}',
    '[data-cce-map-cc]{font-size:0 !important}',
    '[class*="subtitle_"][data-cce-map-cc]{margin-bottom:8px}',
    '[data-cce-map-cc]::before{content:attr(data-cce-map-cc);text-transform:uppercase;font-size:' + HEAD_SIZE + '}',
    '[data-cce-map-cc]::after{content:attr(data-cce-map-count)}',
    '[data-cce-map-cc][data-cce-map-count="0"],[data-cce-map-empty]{display:none !important}',
    '.cce-map-label{text-transform:uppercase}',
    '.cce-map-cmd{font-family:var(--vscode-editor-font-family, monospace);font-weight:600;letter-spacing:0;margin-right:.4em}',
    '.cce-map-count,[data-cce-map-cc]::after{display:inline-block;box-sizing:border-box;min-width:18px;margin-left:6px;padding:0 5px;'
      + 'border-radius:9px;text-align:center;vertical-align:1px;line-height:16px;font-weight:600;letter-spacing:0;'
      + 'font-size:calc(var(--vscode-chat-font-size, 13px) - 3px);'
      + 'background:var(--vscode-badge-background, rgba(128,128,128,.35));color:var(--vscode-badge-foreground, inherit)}',
    '.cce-map-me{border-top:0;margin:0 0 8px;padding-top:0}',
    '.cce-map-section{display:flex;flex-direction:column;align-items:flex-start;gap:8px;align-self:stretch;padding:0 8px 8px 0}',
    '.cce-map-card{box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;gap:2px;width:300px;max-width:100%;'
      + 'margin:0;padding:6px 10px;color:var(--app-primary-foreground);text-align:left;font-family:inherit;font-size:1em;list-style:none;'
      + 'background-color:var(--app-input-secondary-background);border:1px solid var(--app-input-border);border-radius:4px}',
    'summary.cce-map-card{cursor:pointer}',
    'summary.cce-map-card::-webkit-details-marker{display:none}',
    'summary.cce-map-card:hover{background-color:var(--app-list-hover-background)}',
    '.cce-map-title{display:flex;align-items:center;gap:6px;min-width:0;white-space:nowrap}',
    '.cce-map-text{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis}',
    '.cce-map-more{margin-left:auto;padding-left:4px;color:var(--app-secondary-foreground);font-size:.8em;line-height:1}',
    'details[open]>summary .cce-map-more{transform:rotate(90deg)}',
    '.cce-map-meta{padding-left:14px;color:var(--app-secondary-foreground);font-size:.85em;white-space:nowrap;overflow:hidden;'
      + 'text-overflow:ellipsis}',
    '.cce-map-dot{display:inline-block;flex-shrink:0;box-sizing:border-box;width:8px;height:8px;border-radius:50%}',
    '[data-cce-map-dot="running"]{background:var(--app-status-busy)}',
    '[data-cce-map-dot="waiting"]{background:var(--app-status-pending)}',
    '[data-cce-map-dot="idle"]{background:var(--app-secondary-foreground);opacity:.4}',
    '[data-cce-map-dot="failed"]{background:var(--app-error-foreground)}',
    /* An armed prompt, one Claude Code will still deliver (src/tasks.js), waits on the clock, so its dot takes the
       orange the plan bar gives a row that waits on something (04-plan-bar.js). */
    '[data-cce-map-dot="scheduled"]{background:var(--vscode-charts-orange, #d18616)}',
    '.cce-map-item{max-width:100%}',
    '.cce-map-body{box-sizing:border-box;width:300px;max-width:100%;margin:6px 0 2px;padding-left:14px}',
    // A card with buttons below it, laid out like the Stop and Remove of Codex Plus's map.
    '.cce-map-acted{display:flex;flex-direction:column;align-items:flex-start;gap:6px;max-width:100%}',
    '.cce-map-acts{display:flex;gap:6px;flex-wrap:wrap}',
  ].join('\n');
  var mapStyle = null;
  var putMapStyle = function(){
    if (mapStyle) return;
    try {
      var el = document.createElement('style');
      el.setAttribute('data-cce-map-css', '1');
      el.textContent = MAP_CSS;
      (document.head || document.documentElement).appendChild(el);
      mapStyle = el;
    } catch (e) {}
  };

  /* Claude Code's two headings, recognized by their text. A heading with any other text is left as Claude Code draws
     it. From 2.1.336 the new look leaves out the second half, which tells to click a row; the hover then says nothing. */
  var CC_HEADS = [
    { re: /^(\d+) agents?(?: · (click an agent for details))?$/, label: 'Subagents' },
    { re: /^(\d+) background tasks?(?: · (click a task for details))?$/, label: 'Background tasks' },
  ];
  var ccHead = function(text){
    var t = String(text || '').replace(/\s+/g, ' ').trim();
    for (var i = 0; i < CC_HEADS.length; i++) {
      var m = CC_HEADS[i].re.exec(t);
      if (m) return { label: CC_HEADS[i].label, count: m[1], hint: m[2] ? m[2].charAt(0).toUpperCase() + m[2].slice(1) + '.' : '' };
    }
    return null;
  };
  var CC_EMPTY = /^Agents and tasks show here while they run\.$/;
  var CC_HEAD_SEL = '[role="dialog"] [class*="subtitle_"], [role="dialog"] [class*="tasksHeader_"]';
  var CC_HEAD_IN = '[class*="subtitle_"], [class*="tasksHeader_"]';
  /* The element last drawn for this page's part of the map. The headings are searched for in the map's dialog around it
     rather than in the whole page. React hands it to mapRef, which only keeps it. */
  var mapEl = null;
  var mapRef = function(el){ if (el) mapEl = el; };
  var setAttr = function(el, name, value){ if (el.getAttribute(name) !== value) el.setAttribute(name, value); };
  var tagHeads = function(){
    try {
      var box = mapEl && mapEl.isConnected && mapEl.closest ? mapEl.closest('[role="dialog"]') : null;
      var els = box ? box.querySelectorAll(CC_HEAD_IN) : document.querySelectorAll(CC_HEAD_SEL);
      for (var i = 0; i < els.length; i++) {
        var el = els[i], words = String(el.textContent || '').replace(/\s+/g, ' ').trim(), got = ccHead(words);
        if (CC_EMPTY.test(words)) setAttr(el, 'data-cce-map-empty', '1');
        else if (el.getAttribute('data-cce-map-empty') !== null) el.removeAttribute('data-cce-map-empty');
        if (!got) {
          if (el.getAttribute('data-cce-map-cc') !== null) { el.removeAttribute('data-cce-map-cc'); el.removeAttribute('data-cce-map-count'); }
          continue;
        }
        setAttr(el, 'data-cce-map-cc', got.label);
        setAttr(el, 'data-cce-map-count', got.count);
        if (got.hint && typeof setLabel === 'function') setLabel(el, got.hint);
      }
    } catch (e) {}
  };
  /* The map's render calls __cceSchedule before the panel has put its new nodes in, and their text changes in that same
     render, so the headings are read after the panel has put the nodes in, before the browser paints. */
  var headsQueued = false;
  var queueHeads = function(){
    if (headsQueued) return;
    headsQueued = true;
    try { Promise.resolve().then(function(){ headsQueued = false; tagHeads(); }); } catch (e) { headsQueued = false; }
  };

  // The panel draws its own hover text, since the native one does not surface in it (05-page-setup.js).
  var hintOn = function(ev){ try { if (typeof showLabelAt === 'function' && ev && ev.currentTarget) showLabelAt(ev.currentTarget); } catch (e) {} };
  var hintOff = function(){ try { if (typeof hideLabel === 'function') hideLabel(); } catch (e) {} };
  var hinted = function(props, text){
    if (text) { props['aria-label'] = text; props.onMouseEnter = hintOn; props.onMouseLeave = hintOff; }
    return props;
  };
  /* Builds a heading from an optional command, set in a code font that keeps its case, the label and the count. */
  var mapHead = function(h, label, count, note, cmd){
    var kids = [];
    if (cmd) kids.push(h('code', { className: 'cce-map-cmd', children: [cmd] }));
    kids.push(h('span', { className: 'cce-map-label', children: [label] }), h('span', { className: 'cce-map-count', children: [String(count)] }));
    return h('div', hinted({ className: 'cce-map-head', 'data-cce-map-head': (cmd ? cmd + ' ' : '') + label, children: kids }, note));
  };
  /* Builds a card. `o.dot` is one of Claude Code's dot states (running, waiting, idle, failed), or `scheduled` for an
     armed prompt. A card with a body has an arrow and opens the body below it when clicked. Its hover text ends with its
     second line, which a narrow side bar cuts short. */
  var mapCard = function(h, o){
    var line = [h('span', { className: 'cce-map-dot', 'data-cce-map-dot': o.dot, children: [] }),
      h('span', { className: 'cce-map-text', children: [o.title] })];
    if (o.body) line.push(h('span', { className: 'cce-map-more', children: ['\u25b8'] }));
    var card = hinted({ className: 'cce-map-card', 'data-cce-map-card': o.kind, children: [
      h('span', { className: 'cce-map-title', children: line }),
      h('span', { className: 'cce-map-meta', children: [o.meta] }),
    ] }, o.note ? o.note + '\n' + o.meta : o.meta);
    if (!o.body) return h('div', card);
    return h('details', { className: 'cce-map-item', children: [h('summary', card), h('div', { className: 'cce-map-body', children: o.body })] });
  };
  var mapSection = function(h, kind, head, cards){
    return h('div', { className: 'cce-map-section', 'data-cce-map-section': kind, children: [head].concat(cards) });
  };
  var firstLineOf = function(text){
    var lines = String(text || '').split('\n');
    for (var i = 0; i < lines.length; i++) if (lines[i].trim()) return lines[i].trim();
    return '';
  };
  var BODY_PRE = {
    whiteSpace: 'pre-wrap', wordBreak: 'break-word',
    margin: '0', padding: '8px', maxHeight: '200px', overflowY: 'auto',
    fontSize: '0.92em', lineHeight: '1.5', borderRadius: '4px',
    background: 'var(--vscode-textCodeBlock-background, rgba(255,255,255,0.05))',
  };
  /* In Claude Code's new look a block is drawn as Claude Code draws a tool's command: from 2.1.339 the map there has the
     code block colour as its own background, which would hide the block. */
  var BODY_PRE_NEW = Object.assign({}, BODY_PRE, {
    border: '.5px solid var(--app-input-border, rgba(128,128,128,.4))', borderRadius: '5px',
    background: 'var(--app-tool-background, var(--vscode-textCodeBlock-background, transparent))',
  });
  var bodyPre = function(){
    var b = document.body;
    return b && b.dataset && b.dataset.look === 'new' ? BODY_PRE_NEW : BODY_PRE;
  };
  var DIM = 'var(--app-secondary-foreground, var(--vscode-descriptionForeground, #9aa))';

  /* Why a prompt the extension host found will not be delivered (src/tasks.js armedOf). */
  var NOT_ARMED = {
    ended: 'Will not be delivered: the conversation that set it has ended, and no other session running in its project can deliver it',
  };
  var scheduleRow = function(h, t){
    var prompt = String(t.prompt || '');
    var fired = typeof t.lastFiredAt === 'number' && isFinite(t.lastFiredAt) ? 'last fired ' + agoText(t.lastFiredAt) : 'never fired';
    var note = [String(t.cron || '').trim(), t.id || ''].filter(Boolean).join(' · ');
    if (!t.armed) note = (NOT_ARMED[t.why] || NOT_ARMED.ended) + '\n' + note;
    return mapCard(h, { kind: 'schedule', dot: t.armed ? 'scheduled' : 'idle', title: firstLineOf(prompt) || '(the prompt was not recorded)',
      meta: cronText(t.cron) + ' · ' + fired, note: note,
      body: [h('pre', { style: bodyPre(), children: [prompt || '(the prompt was not recorded)'] })] });
  };
  var IDLE_NOTE = 'The interval is a floor on the wait, not a timetable: the prompt is delivered at the first idle '
                + 'moment after it comes due, so a conversation that stays busy pushes it back indefinitely. Click one to read it.';
  var scheduleSection = function(h, list){
    var cards = [];
    for (var i = 0; i < list.length; i++) cards.push(scheduleRow(h, list[i]));
    return mapSection(h, 'scheduled', mapHead(h, 'Scheduled prompts', list.length, IDLE_NOTE), cards);
  };

  var SMALL_BUTTON = {
    cursor: 'pointer', font: 'inherit', fontSize: '0.92em', padding: '2px 8px', borderRadius: '4px',
    color: 'inherit', background: 'transparent', border: '1px solid var(--app-input-border, rgba(128,128,128,0.4))',
  };
  /*
   * Stop sits below the card of a claude --bg session that runs or waits, and below the card of each claude -p worker,
   * which is listed only while its process runs. A click asks the extension host (src/map-stop.js) to end it, without
   * asking the user first: `claude stop` ends a session and keeps its conversation, and a signal ends a worker. What
   * either runs at the time ends with it, so the commands inside get no button of their own. The button is dimmed and
   * does nothing more once clicked; the card shows how it went when the host next refreshes the map, and a map opened
   * again draws the button afresh.
   */
  var stopPost = function(m){ try { acquireVsCodeApi().postMessage(m); } catch (e) {} };
  var stopButton = function(h, ask){
    return h('button', {
      type: 'button', 'data-cce-map-act': 'stop', 'data-cce-map-stop': ask.id, style: SMALL_BUTTON,
      onClick: function(ev){
        try {
          if (ev) { ev.stopPropagation(); ev.preventDefault(); }
          var el = ev && ev.currentTarget, sid = sigValue('sessionId');
          if (!el || el.disabled || !sid) return;
          el.disabled = true;
          el.style.opacity = '0.5';
          var msg = { type: 'cce_map_stop', sessionId: sid, kind: ask.kind, id: ask.id };
          if (ask.pid) msg.pid = ask.pid;
          stopPost(msg);
        } catch (e) {}
      },
      children: ['Stop'],
    });
  };
  var withStop = function(h, card, ask){
    return h('div', { className: 'cce-map-acted', children: [card, h('div', { className: 'cce-map-acts', children: [stopButton(h, ask)] })] });
  };

  /*
   * The detached sessions this conversation started with `claude --bg`, which the extension host finds in the
   * conversation's transcript and hands over the same way as the schedules.
   *
   * Opening one here is deliberately not offered. The panel starts Claude on any conversation it opens, so opening a
   * session that its own process is still writing would put a second process on it. What is offered instead is the
   * command that attaches to it from a terminal, which is the CLI's own way in, and Stop while it runs.
   *
   * A session that has finished stays listed with how it ended, as the panel does for its own agents: the result is the
   * thing most worth reading, and a list that dropped finished sessions could not tell "done" from "never started".
   */
  var myBackground = function(){
    if (isOff('backgroundSessions')) return [];
    var all = liveList('background'), out = [];
    for (var i = 0; i < all.length; i++) {
      var b = all[i];
      if (b && typeof b.state === 'string' && b.state && /^[0-9a-f]{8}$/.test(b.id || '')) out.push(b);
    }
    return out;
  };
  var bgLive = function(b){ return b.state === 'working' || b.state === 'blocked'; };
  var BG_WARN = 'var(--vscode-editorWarning-foreground, #cca700)';
  var BG_STATE = { working: 'running', blocked: 'waiting for you', done: 'done', stopped: 'stopped', failed: 'failed' };
  /* Claude Code's dot for an agent in the same state: running, waiting for permission, finished, and stopped or failed. */
  var BG_DOT = { working: 'running', blocked: 'waiting', done: 'idle', stopped: 'failed', failed: 'failed' };
  var bgSpan = function(ms){
    if (!(ms > 0)) return '';
    var m = Math.round(ms / 60000);
    if (m < 1) return 'under a minute';
    if (m < 90) return m + ' min';
    var hr = Math.round(m / 60);
    return hr < 36 ? hr + 'h' : Math.round(hr / 24) + 'd';
  };
  var bgWhen = function(b){
    if (bgLive(b)) return b.startedAt ? 'for ' + bgSpan(Date.now() - b.startedAt) : '';
    return b.endedAt ? agoText(b.endedAt) : '';
  };
  var bgTokens = function(n){ return typeof n === 'number' && n > 0 ? Math.round(n / 1000) + 'k tokens' : ''; };
  /* What the session cost, once its process has ended and its CLI has written it (costOf in src/background.js). */
  var bgCost = function(usd){ return typeof usd !== 'number' || !(usd >= 0) ? '' : usd > 0 && usd < 0.01 ? '<$0.01' : '$' + usd.toFixed(2); };
  // Only an attribute and an inline style change on the button. It is an element of the panel's own render, and
  // putting anything inside one of those is what once made the panel's next render throw and leave the page dead.
  var bgCopy = function(el, text){
    try {
      if (!el || !navigator.clipboard || !navigator.clipboard.writeText) return;
      navigator.clipboard.writeText(text).then(function(){
        el.style.opacity = '0.5';
        el.setAttribute('title', 'Copied');
        setTimeout(function(){ el.style.opacity = ''; el.setAttribute('title', 'Copy to the clipboard'); }, 900);
      }, function(){});
    } catch (e) {}
  };
  var bgButton = function(h, text){
    return h('button', {
      type: 'button', title: 'Copy to the clipboard',
      style: SMALL_BUTTON,
      onClick: function(ev){ try { ev.stopPropagation(); } catch (e) {} bgCopy(ev && ev.currentTarget, text); },
      children: [text],
    });
  };
  var bgRow = function(h, b){
    var body = [];
    if (b.state === 'blocked' && b.needs) body.push(h('div', { style: { color: BG_WARN, marginBottom: '6px' }, children: ['Waiting for you: ' + b.needs] }));
    if (b.state === 'working' && b.detail) body.push(h('div', { style: { marginBottom: '6px' }, children: [b.detail] }));
    if (!bgLive(b)) body.push(h('pre', { style: bodyPre(), children: [b.result || 'No result was recorded.'] }));
    if (b.task) {
      body.push(h('details', { style: { margin: '6px 0' }, children: [
        h('summary', { style: { cursor: 'pointer', listStyle: 'revert', color: DIM }, children: ['Task'] }),
        h('pre', { style: bodyPre(), children: [b.task] }),
      ] }));
    }
    body.push(h('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '6px' }, children: [
      bgButton(h, 'claude attach ' + b.id), bgButton(h, 'claude logs ' + b.id),
    ] }));
    var meta = [BG_STATE[b.state] || b.state], at = bgWhen(b), tk = b.state === 'working' ? bgTokens(b.tokens) : '', usd = bgCost(b.cost);
    if (at) meta.push(at);
    if (tk) meta.push(tk);
    if (usd) meta.push(usd);
    meta.push(b.id);
    var card = mapCard(h, { kind: 'background', dot: BG_DOT[b.state] || 'idle', title: b.name || b.id, meta: meta.join(' · '), body: body });
    return bgLive(b) ? withStop(h, card, { kind: 'background', id: b.id }) : card;
  };
  var BG_NOTE = 'Sessions this conversation started with claude --bg. Each runs in its own process; click one for its '
              + 'result and the commands that reach it from a terminal. Stop ends one that still runs, with claude stop, '
              + 'which keeps its conversation.';
  var BG_ORDER = ['working', 'blocked', 'failed', 'done', 'stopped'];
  /* The heading's hover text counts each state, which the dots alone tell apart only roughly. */
  var bgSection = function(h, list){
    var by = {}, counts = [], cards = [];
    for (var i = 0; i < list.length; i++) by[list[i].state] = (by[list[i].state] || 0) + 1;
    for (var j = 0; j < BG_ORDER.length; j++) if (by[BG_ORDER[j]]) counts.push(by[BG_ORDER[j]] + ' ' + BG_STATE[BG_ORDER[j]]);
    // Newest first: the one just launched is the one being looked for.
    for (var k = list.length - 1; k >= 0; k--) cards.push(bgRow(h, list[k]));
    return mapSection(h, 'background', mapHead(h, 'sessions', list.length, BG_NOTE + (counts.length ? ' Now ' + counts.join(', ') + '.' : ''), 'claude --bg'), cards);
  };

  /*
   * The `claude -p` workers this conversation started and that still run, from their session records
   * (workerRows in src/background.js). Their output goes wherever the command that started them sent it, often a file,
   * so the panel never learns of them. Not offered for opening, for the reason the detached sessions are not.
   */
  var myWorkers = function(){
    if (isOff('backgroundSessions')) return [];
    var all = liveList('workers'), out = [];
    for (var i = 0; i < all.length; i++) {
      var w = all[i];
      if (w && typeof w.id === 'string' && typeof w.pid === 'number') out.push(w);
    }
    out.sort(function(a, b){ return (b.startedAt || 0) - (a.startedAt || 0); });
    return out;
  };

  /*
   * The commands this conversation left running detached, which the extension host finds among the machine's processes
   * (src/detached.js). Claude Code keeps no account of them, and they are what keeps the conversation's dot green once
   * its turn is over; the command line shows whether one is the work itself or, say, a server a build left behind.
   * One that holds a worker listed above is that worker's wrapper, and is left out. Commands that a `claude -p` worker
   * of this conversation left running are listed too, even after the worker has ended.
   */
  var myDetached = function(){
    if (isOff('detachedCommands')) return [];
    var listed = {}, ws = myWorkers();
    for (var k = 0; k < ws.length; k++) listed[ws[k].id] = true;
    var all = liveList('detached'), out = [];
    for (var i = 0; i < all.length; i++) {
      var j = all[i];
      if (!j || typeof j.pid !== 'number') continue;
      var holds = false;
      if (j.workers && j.workers.length) for (var n = 0; n < j.workers.length; n++) if (listed[j.workers[n]]) holds = true;
      if (!holds) out.push(j);
    }
    out.sort(function(a, b){ return (b.startedAt || 0) - (a.startedAt || 0); });
    return out;
  };
  /* The panel renders the footer button and the agent map from its own state, which the host's lists do not touch.
     Reading a signal during those renders subscribes them to it, so bumping it redraws them when the lists change or a
     new stylesheet switches one of them off (05-page-setup.js calls this as each stylesheet arrives). */
  var mapTick = null, mapSeen = null;
  var mapRenders = function(){
    if (!mapTick && typeof window.__cceSignal === 'function') mapTick = window.__cceSignal(0);
    return mapTick ? mapTick.value : 0;
  };
  var mapMoved = function(){
    try {
      var now = JSON.stringify([myDetached(), mySchedules(), myBackground(), myWorkers()]);
      if (now === mapSeen) return;
      mapSeen = now;
      bgCountsAt = 0;
      if (mapTick) mapTick.value = mapTick.value + 1;
    } catch (e) {}
  };
  window.__cceStyleArrived = mapMoved;
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var startText = function(ms){
    var d = new Date(ms), now = new Date();
    var t = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    return d.toDateString() === now.toDateString() ? t : MONTHS[d.getMonth()] + ' ' + d.getDate() + ' ' + t;
  };
  /* The title is the host's (titleOf in src/detached.js). */
  var detachedRow = function(h, j){
    var cmd = String(j.command || ''), meta = ['pid ' + j.pid];
    if (j.startedAt > 0) meta.push('started ' + startText(j.startedAt), bgSpan(Date.now() - j.startedAt));
    if (j.launcher && j.launcher !== j.session) meta.push('by worker ' + String(j.session).slice(0, 8));
    return mapCard(h, { kind: 'detached', dot: 'running', title: String(j.title || cmd || '(command line not read)'),
      meta: meta.join(' · '), note: cmd });
  };
  var DETACHED_NOTE = 'This conversation, or a claude -p worker it started, left these commands running outside Claude Code: '
                    + 'a shell or script that outlasted the command that started it, or a program started with setsid. '
                    + 'They keep the conversation\'s dot green. '
                    + 'Claude Code does not wake the conversation when one stops. A card\'s hover text is its whole command line.';
  var detachedSection = function(h, list){
    var cards = [];
    for (var i = 0; i < list.length; i++) cards.push(detachedRow(h, list[i]));
    return mapSection(h, 'detached', mapHead(h, 'Detached commands', list.length, DETACHED_NOTE), cards);
  };

  /* The record's status: busy while a turn runs, shell while a command of its own runs, idle while it waits for input. */
  var WORKER_STATE = { busy: 'running', shell: 'running a command', idle: 'idle' };
  var workerRow = function(h, w){
    var live = w.status === 'busy' || w.status === 'shell', meta = ['pid ' + w.pid];
    if (w.startedAt > 0) meta.push('started ' + startText(w.startedAt), bgSpan(Date.now() - w.startedAt));
    return withStop(h, mapCard(h, { kind: 'worker', dot: live ? 'running' : 'idle', title: w.name || w.id.slice(0, 8), meta: meta.join(' · '),
      note: 'claude -p session ' + w.id + ' · ' + (WORKER_STATE[w.status] || w.status || 'state unknown') }), { kind: 'worker', id: w.id, pid: w.pid });
  };
  var WORKER_NOTE = 'claude -p sessions this conversation started that are still running, found from their session '
                  + 'records. Each runs in its own process and writes its output wherever the command that started it sent it. '
                  + 'Stop ends one, and what it runs, with SIGTERM.';
  var workerSection = function(h, list){
    var cards = [];
    for (var i = 0; i < list.length; i++) cards.push(workerRow(h, list[i]));
    return mapSection(h, 'workers', mapHead(h, 'sessions', list.length, WORKER_NOTE, 'claude -p'), cards);
  };

  /* Called by the panel with its own element factory, as the first child of the dialog's content, so this returns a
     real element tree rather than text: the heading over the conversation's own row and this page's sections, in a
     wrapper the stylesheet takes out of the layout (display: contents) so that each lands in its place among Claude
     Code's. */
  var mapMe = function(h){
    return h('div', { className: 'cce-map-head cce-map-me', 'data-cce-map-me': '1', children: [
      h('span', { className: 'cce-map-label', children: ['This conversation'] }),
    ] });
  };
  window.__cceSchedule = function(h){
    try {
      if (typeof h !== 'function') return null;
      mapRenders();
      putMapStyle();
      if (typeof putFullStyle === 'function') putFullStyle();
      queueHeads();
      var parts = [mapMe(h)];
      var det = myDetached();
      if (det.length) parts.push(detachedSection(h, det));
      var sched = mySchedules();
      if (sched.length) parts.push(scheduleSection(h, sched));
      var ws = myWorkers();
      if (ws.length) parts.push(workerSection(h, ws));
      var bgs = myBackground();
      if (bgs.length) parts.push(bgSection(h, bgs));
      return h('div', { 'data-cce-map': '1', ref: mapRef, children: parts });
    } catch (e) { return null; }
  };

  // The footer asks for these on every one of its renders, so the answer is held briefly rather than recomputed each time.
  var bgCountsAt = 0, bgCounts = { detached: 0, timers: 0, armed: 0, bg: 0, live: 0, waiting: 0, tasks: 0, workers: 0, counted: 0, helpers: 0 };
  /* The commands running in the background - a build, a test run, a `sleep` used as a timer. The official agent map
     already lists them under its own heading, but its button appears only once the conversation has started an agent,
     so a conversation whose only background work is a command had no way to the list short of typing /tasks. The
     panel keeps only the running ones here; a finished one moves to a list of outcomes. */
  var runningTasks = function(){
    var m = sigValue('backgroundTasks');
    return m && typeof m.size === 'number' ? m.size : 0;
  };
  // The panel's own set of subagents and workflows running in the background.
  var runningHelpers = function(){
    var s = sigValue('backgroundTaskIds');
    return s && typeof s.size === 'number' ? s.size : 0;
  };
  var armedIn = function(list){
    var n = 0;
    for (var i = 0; i < list.length; i++) if (list[i].armed) n++;
    return n;
  };
  var ourCounts = function(){
    mapRenders();
    /* The panel's own sets are read on every call, cached or not: a render subscribes only to the signals it reads, so
       a render that skipped them would not run again when the tasks and helpers in them end. */
    var tasks = runningTasks(), helpers = runningHelpers();
    var now = Date.now();
    if (now - bgCountsAt < 500) { bgCounts.tasks = tasks; bgCounts.helpers = helpers; return bgCounts; }
    bgCountsAt = now;
    var bgs = myBackground(), live = 0, waiting = 0;
    for (var i = 0; i < bgs.length; i++) {
      if (bgLive(bgs[i])) live++;
      if (bgs[i].state === 'blocked') waiting++;
    }
    /* A worker still inside a Bash call of this conversation is that call's work, which the panel already shows as
       a task or as the turn itself; the label names it only once that call is over. */
    var ws = myWorkers(), counted = 0;
    for (var k = 0; k < ws.length; k++) if (!ws[k].inside) counted++;
    var sched = mySchedules();
    bgCounts = { detached: myDetached().length, timers: sched.length, armed: armedIn(sched), bg: bgs.length, live: live,
      waiting: waiting, tasks: tasks, workers: ws.length, counted: counted, helpers: helpers };
    return bgCounts;
  };
  /* Background work of this conversation running now. A scheduled prompt runs nothing until it comes due, and a
     finished session nothing at all. */
  var workRuns = function(){
    var c = ourCounts();
    return c.tasks + c.detached + c.live + c.workers + c.helpers > 0;
  };
  // Opens the footer button: anything of ours to show is reason enough, finished sessions included, since their results
  // are what someone comes to read.
  window.__cceScheduleCount = function(){
    try { var c = ourCounts(); return c.detached + c.timers + c.bg + c.tasks + c.workers; } catch (e) { return 0; }
  };

  // The button's own label counts agents, so on a session with only our kinds it would read "0 agents". Detached
  // sessions are counted while they run or wait; finished ones are named only when nothing else would be.
  /* In Claude Code's new look (claudeCode.newLook) the footer labels the button itself while no agent runs
     and a command runs in the background: a label counting those commands, "1 task", and a hover saying so. The label
     then stands first however many agents there are, and the commands are not counted again. */
  var TASK_WORDS = /^\d+ tasks?$/;
  var countsTasks = function(words){ return !!words && typeof words.label === 'string' && TASK_WORDS.test(words.label); };
  /* The number of agents running: `count` in the old look; in the new look, while none runs, `count` is every agent the
     map holds, finished ones too. `was` is the button's dot as Claude Code drew it: with it idle or failed, none runs.
     */
  var runningAgents = function(count, was){ return was === 'idle' || was === 'failed' ? 0 : count; };
  var ourParts = function(count, words, was){
    var c = ourCounts(), parts = [];
    // Running work first.
    if (c.detached) parts.push({ n: c.detached, text: c.detached + ' detached' });
    if (c.timers) parts.push({ n: c.timers, text: c.timers + (c.timers === 1 ? ' timer' : ' timers') });
    if (c.tasks && !countsTasks(words)) parts.push({ n: c.tasks, text: c.tasks + (c.tasks === 1 ? ' task' : ' tasks') });
    if (c.counted) parts.push({ n: c.counted, text: c.counted + (c.counted === 1 ? ' worker' : ' workers') });
    if (c.live) parts.push({ n: c.live, text: c.live + ' bg' + (c.waiting ? ' (' + c.waiting + ' waiting)' : '') });
    else if (c.bg && !(runningAgents(count, was) > 0) && !c.timers && !c.tasks && !c.detached && !c.workers) parts.push({ n: c.bg, text: c.bg + ' bg done' });
    return parts;
  };
  /* Claude Code's footer drops the button's text for an icon when its row does not fit, and a label naming five kinds
     made it not fit in a tab of ordinary width. So the label has at most LABEL_KINDS + 1 parts: past that it names the
     first kinds and adds up the rest as "N more", and the button's hover names them all (__cceAgentsTitle). Claude
     Code's own count of agents, when there is one, is the first of those parts. */
  var LABEL_KINDS = 2;
  // Whether Claude Code's own label is one of the parts.
  var leads = function(count, words){ return count > 0 || countsTasks(words); };
  var named = function(lead){ return lead ? LABEL_KINDS - 1 : LABEL_KINDS; };
  var shortened = function(parts, lead){ return parts.length > named(lead) + 1; };
  var joinParts = function(official, lead, texts){ return lead ? [official].concat(texts).join(' · ') : texts.join(' · '); };
  // `words` are Claude Code's own label and hover for the button, if any (TASK_WORDS above); `was` is as for
  // runningAgents.
  window.__cceAgentsLabel = function(official, count, words, was){
    try {
      if (typeof official !== 'string') return official;
      var lead = leads(count, words), parts = ourParts(count, words, was);
      if (!parts.length) return official;
      var texts = [], cut = shortened(parts, lead), keep = named(lead);
      for (var i = 0; i < parts.length && (!cut || i < keep); i++) texts.push(parts[i].text);
      if (cut) {
        var rest = 0;
        for (var k = keep; k < parts.length; k++) rest += parts[k].n;
        texts.push(rest + ' more');
      }
      return joinParts(official, lead, texts);
    } catch (e) { return official; }
  };

  /* The button's dot. Claude Code colours it from its agents alone; this turns it green while any other background
     work of this conversation runs, so the dot agrees with what the label counts. Waiting for an answer keeps its own
     colour. With nothing running, an armed prompt turns a grey dot orange, the colour of its card. */
  window.__cceAgentsDot = function(official){
    try {
      if (official === 'waiting' || official === 'running') return official;
      if (workRuns()) return 'running';
      return (!official || official === 'idle') && ourCounts().armed > 0 ? 'scheduled' : official;
    } catch (e) { return official; }
  };
  var WORK_RUNS_TITLE = 'Background work is running · Click to open the agent map';
  var ARMED_TITLE = 'A scheduled prompt is waiting for its time · Click to open the agent map';
  /* `count` is as for runningAgents and `words` as for __cceAgentsLabel. When the label sums some kinds of work as "N
     more", the hover lists every kind first. `idle` (from 2.1.336) is true when the new look shows the button as idle:
     such a button's accessible name is its hover text alone, so the hover then starts with what this page added to the
     label. */
  window.__cceAgentsTitle = function(text, dot, was, count, words, idle){
    try {
      var said = dot === 'scheduled' ? ARMED_TITLE : dot === 'running' && was !== 'running' ? WORK_RUNS_TITLE : text;
      var lead = leads(count, words), parts = ourParts(count, words, was);
      if (idle === true && parts.length && !shortened(parts, lead)) {
        var ours = [];
        for (var p = 0; p < parts.length; p++) ours.push(parts[p].text);
        return ours.join(' · ') + ' · ' + said;
      }
      if (!shortened(parts, lead)) return said;
      var texts = [];
      for (var i = 0; i < parts.length; i++) texts.push(parts[i].text);
      return joinParts(countsTasks(words) ? words.label : count === 1 ? '1 agent' : count + ' agents', lead, texts) + ' · ' + said;
    } catch (e) { return text; }
  };

  /*
   * The conversation's own row in the map, drawn as its tab and its session list row are (src/activity.js): green while
   * a turn runs, a green ring once the turn has ended and background work still runs, red while it waits for you.
   * Background work is what this page counts, or what the extension host found (81-host-activity.js), which also covers
   * work the panel does not show, such as a detached command while the map's list of them is switched off.
   * busy is the panel's own reading of a turn running; session is the map's.
   */
  window.__cceMainDot = function(busy, session){
    try {
      var sid = (session && session.sessionId && session.sessionId.value) || sigValue('sessionId');
      var host = sid && typeof marksNow === 'function' ? marksNow().dots[sid] : void 0;
      if (host === 'waiting') return { state: 'waiting' };
      if (busy) return { state: 'running' };
      if (host === 'working' || host === 'background' || workRuns()) return { state: 'running', ring: true };
      return { state: 'idle' };
    } catch (e) { return { state: busy ? 'running' : 'idle' }; }
  };
