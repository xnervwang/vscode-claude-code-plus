// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

// Showing one side of the conversation at a time.
// Fragment of the in-page script - see README.md in this folder.

  // ── view filter: All / Main / one sub-agent ──
  // Ownership comes from the same value that produces the inline agent tag, so classification is
  // free here. Visibility is applied through inline styles (CSSOM is not subject to the page CSP)
  // and only written when it actually changes.
  // A sub-agent keeps its own transcript file and the panel does not replay those files when a session is
  // restored, so an agent can be known by name while none of its messages are on the page. Saying that out loud
  // beats leaving the reader with an empty panel.
  var NOTE_TEXT = 'No messages loaded for this agent. Sub-agents keep their own transcript files, which the panel does not replay when a session is restored.';
  var NOTE = null;
  var showNote = function(on){
    if (!on) { if (NOTE) NOTE.style.display = 'none'; return; }
    if (!NOTE || !NOTE.isConnected) {
      NOTE = document.createElement('div');
      NOTE.id = 'cce-note';
      var s = NOTE.style;
      s.position = 'fixed'; s.top = '40px'; s.left = '50%'; s.transform = 'translateX(-50%)';
      s.zIndex = '28'; s.maxWidth = '62%';
      s.padding = '5px 10px'; s.borderRadius = '4px';
      s.fontSize = '11px'; s.lineHeight = '1.5'; s.textAlign = 'center';
      s.background = 'var(--vscode-editorWidget-background, rgba(40,40,40,0.96))';
      s.color = 'var(--vscode-descriptionForeground, #aaa)';
      s.border = '1px solid var(--vscode-widget-border, rgba(255,255,255,0.14))';
      s.pointerEvents = 'none';
      NOTE.textContent = NOTE_TEXT;
      document.body.appendChild(NOTE);
    }
    NOTE.style.display = 'block';
  };
  var OWNER_ATTR = 'data-cce-owner', SETTLED_ATTR = 'data-cce-settled', LIVE_TAIL = 60;
  var VIEW = 'all';
  var SEEN = [];            // agent ids actually rendered in this sweep, in first-seen order
  var VIEWBTN = null, VIEWMENU = null, viewWired = false;

  var ownerVisible = function(owner){
    if (VIEW === 'all') return true;
    if (VIEW === 'main') return owner === 'main';
    return owner === VIEW;
  };
  /*
   * A user message's box, its pinned copy and a line Claude Code draws in a user message each sit inside a container
   * of their message that Claude Code pads. Hiding the box alone would leave that padding as a gap in the list, one
   * for each hidden message, so the container is hidden too. It is hidden by an attribute with a rule of its own rather
   * than by its inline style, so a rewrite of that style does not show it again. A reply is its own container, and a
   * container that is a reply is never hidden here: a helper's rows can be drawn inside a reply of the main thread.
   */
  var HIDDEN_ATTR = 'data-cce-view-hidden', HOLDER = '[data-transcript-message]';
  var HOLDER_OF = new WeakMap(), hiddenStyle = null;
  var viewHide = function(el, hide){
    if (hide === el.hasAttribute(HIDDEN_ATTR)) return;
    if (!hide) { el.removeAttribute(HIDDEN_ATTR); return; }
    if (!(hiddenStyle && hiddenStyle.isConnected)) {
      hiddenStyle = document.createElement('style');
      hiddenStyle.textContent = '[' + HIDDEN_ATTR + ']{display:none !important}';
      (document.head || document.documentElement).appendChild(hiddenStyle);
    }
    el.setAttribute(HIDDEN_ATTR, '');
  };
  var holderOf = function(el){
    var h = HOLDER_OF.get(el);
    if (h === undefined) {
      h = el.closest ? el.closest(HOLDER) : null;
      if (h === el || (h && h.matches(ASSIST))) h = null;
      HOLDER_OF.set(el, h);
    }
    return h;
  };
  // Set even with the filter off: 99-sweep.js skips settled replies only when they carry an owner.
  var applyOwner = function(el, owner){
    if (el.getAttribute(OWNER_ATTR) !== owner) el.setAttribute(OWNER_ATTR, owner);
    if (isOff('footerViewFilter')) return;
    var show = ownerVisible(owner), want = show ? '' : 'none';
    if (el.style.display !== want) el.style.display = want;
    var h = holderOf(el);
    if (h) viewHide(h, !show);
  };
  /*
   * A fold row in Focus view ("1 tool call", "Ran an agent") belongs to the thread of the messages it folds, which the
   * fold's component holds (foldOf, 99-sweep.js). Rows are looked up only in a sub-agent's view, the only view that
   * hides any, and on the next sweep after it, to show them again. All and Main leave them alone and pay nothing. A
   * fold holds the messages of one thread only, so each row's owner is worked out once.
   */
  var FOLD_OWNER = new WeakMap(), foldsHidden = false;
  var foldsFollowView = function(){
    var agentView = VIEW !== 'all' && VIEW !== 'main';
    if (!agentView && !foldsHidden) return;
    var rows = document.querySelectorAll(FOLD_ROW), hid = false;
    for (var i = 0; i < rows.length; i++) {
      var own = FOLD_OWNER.get(rows[i]);
      if (own === undefined) {
        var fold = foldOf(rows[i]), first = fold && fold.messages[0];
        if (!first || !first.msg) continue;
        own = agentOf(first.msg) || 'main';
        FOLD_OWNER.set(rows[i], own);
      }
      var hide = agentView && own !== VIEW;
      viewHide(rows[i], hide);
      if (hide) hid = true;
    }
    foldsHidden = hid;
  };
  /* Hiding the other messages can leave the list shorter than the panel, so the browser scrolls it to the top and does
     not scroll it back when they show again. Back on All, the list is put where it was left, or at its end, past any
     turn that arrived meanwhile, if it was left there. */
  var VIEW_PLACE = null;
  var keepPlace = function(){
    var any = document.querySelector(ASSIST) || document.querySelector(USER), sc = any && scrollerOf(any);
    VIEW_PLACE = sc ? { sc: sc, top: sc.scrollTop, end: sc.scrollHeight - sc.scrollTop - sc.clientHeight <= LAND_TOL } : null;
  };
  var backToPlace = function(){
    var k = VIEW_PLACE;
    VIEW_PLACE = null;
    if (!k || !k.sc.isConnected) return;
    var sc = k.sc;
    var want = function(){ var end = sc.scrollHeight - sc.clientHeight; return k.end ? end : Math.min(k.top, end); };
    holdScroll(sc, function(){ sc.scrollTo({ top: want(), behavior: 'auto' }); },
      function(){ return Math.abs(sc.scrollTop - want()) <= LAND_TOL; });
  };
  /* With the filter switched off, a view picked before is let go and whatever it hid is shown again. */
  var viewFilterOff = function(){
    if (!isOff('footerViewFilter')) return false;
    if (VIEW !== 'all') {
      VIEW = 'all'; SIG = '';
      var hid = document.querySelectorAll('[' + OWNER_ATTR + ']');
      for (var i = 0; i < hid.length; i++) if (hid[i].style.display === 'none') hid[i].style.display = '';
      var held = document.querySelectorAll('[' + HIDDEN_ATTR + ']');
      for (var k = 0; k < held.length; k++) held[k].removeAttribute(HIDDEN_ATTR);
      foldsHidden = false;
      backToPlace();
    }
    return true;
  };
  var viewLabel = function(){
    if (VIEW === 'main') return 'Main';
    if (VIEW !== 'all') {
      var d = titles.get(VIEW);
      return d ? d.slice(0, 10) : VIEW.slice(-6);
    }
    var n = SEEN.length;
    for (var k = 0; k < KNOWN.length; k++) if (SEEN.indexOf(KNOWN[k]) === -1) n++;
    return n ? 'All ' + String.fromCharCode(183) + ' ' + n : 'All';
  };
  var closeViewMenu = function(){ if (VIEWMENU) VIEWMENU.style.display = 'none'; };
  /* A sub-agent of the conversation the panel has left is not one of the conversation it shows now. */
  var leaveView = function(){
    if (VIEW !== 'all' && VIEW !== 'main') { VIEW = 'all'; SIG = ''; }
    VIEW_PLACE = null;
    closeViewMenu();
  };
  var setView = function(v){
    if (VIEW === 'all' && v !== 'all') keepPlace();
    var back = VIEW !== 'all' && v === 'all';
    VIEW = v;
    closeViewMenu();
    if (VIEWBTN) VIEWBTN.textContent = viewLabel();
    SIG = '';           // the table of contents must be rebuilt for the new view
    try { run(); } catch (e) {}
    if (back) backToPlace();
  };
  var menuRow = function(label, val, dotColor, dim){
    var d = document.createElement('div');
    d.style.display = 'flex'; d.style.alignItems = 'center'; d.style.gap = '6px';
    d.style.padding = '4px 10px'; d.style.cursor = 'pointer';
    if (dim) { d.style.opacity = '0.6'; d.title = NOTE_TEXT; }
    d.style.whiteSpace = 'nowrap'; d.style.overflow = 'hidden'; d.style.textOverflow = 'ellipsis';
    d.style.color = 'var(--vscode-foreground, #ddd)';
    if (val === VIEW) d.style.background = 'var(--vscode-list-activeSelectionBackground, rgba(255,255,255,0.12))';
    if (dotColor) {
      var dot = document.createElement('span');
      dot.style.flex = '0 0 auto'; dot.style.width = '6px'; dot.style.height = '6px';
      dot.style.borderRadius = '50%'; dot.style.background = dotColor;
      d.appendChild(dot);
    }
    var t = document.createElement('span');
    t.textContent = label;
    t.style.overflow = 'hidden'; t.style.textOverflow = 'ellipsis';
    d.appendChild(t);
    d.addEventListener('mouseenter', function(){ if (val !== VIEW) d.style.background = 'var(--vscode-list-hoverBackground, rgba(255,255,255,0.08))'; });
    d.addEventListener('mouseleave', function(){ if (val !== VIEW) d.style.background = 'transparent'; });
    d.addEventListener('click', function(ev){ ev.stopPropagation(); setView(val); });
    VIEWMENU.appendChild(d);
  };
  var buildViewMenu = function(){
    VIEWMENU.textContent = '';
    menuRow('All', 'all', null);
    menuRow('Main', 'main', null);
    var rest = [];
    for (var n = 0; n < KNOWN.length; n++) if (SEEN.indexOf(KNOWN[n]) === -1) rest.push(KNOWN[n]);
    if (SEEN.length || rest.length) {
      var hr = document.createElement('div');
      hr.style.height = '1px'; hr.style.margin = '4px 0';
      hr.style.background = 'var(--vscode-widget-border, rgba(255,255,255,0.16))';
      VIEWMENU.appendChild(hr);
      var tasks = sessionRef && sessionRef.agentMapAgents && sessionRef.agentMapAgents.value;
      for (var i = 0; i < SEEN.length; i++) {
        var id = SEEN[i], label = titles.get(id) || id.slice(-6), st = null;
        if (tasks && typeof tasks.values === 'function') {
          for (var it = tasks.values(), s = it.next(); !s.done; s = it.next()) {
            var tk = s.value;
            if (!tk) continue;
            var ids = [tk.toolUseId].concat(tk.wakeToolUseIds || []);
            if (ids.indexOf(id) !== -1) { st = tk.status; break; }
          }
        }
        var color = st === 'working' ? 'var(--vscode-charts-blue, #4aa)' :
                    st === 'failed' || st === 'stopped' ? 'var(--vscode-charts-red, #d55)' :
                    'var(--vscode-descriptionForeground, #888)';
        menuRow(label, id, color);
      }
      for (var r = 0; r < rest.length; r++) {
        menuRow(titles.get(rest[r]) || rest[r].slice(-6), rest[r], 'var(--vscode-descriptionForeground, #666)', true);
      }
    }
  };
  var ensureViewControl = function(){
    if (isOff('footerViewFilter')) { VIEWBTN = dropControl(VIEWBTN); VIEWMENU = dropControl(VIEWMENU); return; }
    if (!SEEN.length && !KNOWN.length && !VIEWBTN) return;   // nothing to switch between yet
    // Only a changed label is written: every sweep reaches this, and writing text is a mutation that starts the next one.
    if (VIEWBTN && VIEWBTN.isConnected) { var label = viewLabel(); if (VIEWBTN.textContent !== label) VIEWBTN.textContent = label; return; }
    var send = sendButton();
    if (!send) return;
    var mode = send.previousElementSibling;
    if (!mode || !mode.parentElement) return;
    VIEWBTN = document.createElement('button');
    VIEWBTN.type = 'button';
    VIEWBTN.setAttribute('data-cce-view', '1');
    var proto = document.querySelector('button[class*="modelPill"]') || document.querySelector('button[class*="menuButton"]');
    if (proto) VIEWBTN.className = proto.className;
    VIEWBTN.style.maxWidth = '120px';
    VIEWBTN.style.overflow = 'hidden';
    VIEWBTN.style.textOverflow = 'ellipsis';
    VIEWBTN.style.whiteSpace = 'nowrap';
    VIEWBTN.textContent = viewLabel();
    setLabel(VIEWBTN, 'Whose messages to show: the main conversation, or one of the subagents it ran');
    VIEWBTN.addEventListener('click', function(ev){
      ev.preventDefault(); ev.stopPropagation();
      if (!VIEWMENU) return;
      if (VIEWMENU.style.display === 'block') { closeViewMenu(); return; }
      buildViewMenu();
      var r = VIEWBTN.getBoundingClientRect();
      VIEWMENU.style.bottom = Math.max(8, window.innerHeight - r.top + 6) + 'px';
      // clamped: the control sits on the right of the toolbar, so an unclamped left edge puts the menu off screen
      VIEWMENU.style.left = Math.max(8, Math.min(r.left, window.innerWidth - 308)) + 'px';
      VIEWMENU.style.display = 'block';
    });
    // Left of the chime toggle, which itself sits left of the mode selector. When the toggle has not been created
    // yet the mode selector is the anchor instead, and the toggle then lands to our right on its own.
    var before = (MUTE && MUTE.isConnected && MUTE.parentElement === mode.parentElement) ? MUTE : mode;
    mode.parentElement.insertBefore(VIEWBTN, before);

    VIEWMENU = document.createElement('div');
    VIEWMENU.id = 'cce-view-menu';
    var m = VIEWMENU.style;
    m.position = 'fixed'; m.zIndex = '33'; m.display = 'none';
    m.minWidth = '160px'; m.maxWidth = '300px'; m.maxHeight = '50vh'; m.overflowY = 'auto';
    m.padding = '4px 0'; m.borderRadius = '5px'; m.fontSize = '11px'; m.lineHeight = '1.4';
    m.background = 'var(--vscode-editorWidget-background, rgba(35,35,35,0.98))';
    m.border = '1px solid var(--vscode-widget-border, rgba(255,255,255,0.16))';
    m.boxShadow = '0 4px 14px rgba(0,0,0,0.45)';
    document.body.appendChild(VIEWMENU);
    if (!viewWired) {
      viewWired = true;
      document.addEventListener('click', function(ev){
        if (!VIEWMENU || VIEWMENU.style.display !== 'block') return;
        if (VIEWMENU.contains(ev.target) || (VIEWBTN && VIEWBTN.contains(ev.target))) return;
        closeViewMenu();
      });
    }
  };
