// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

// A footer button for Claude Code's own Focus view: your messages and the replies, with thinking and tool calls folded.
// Fragment of the in-page script - see README.md in this folder.

  /*
   * The folding is Claude Code's, not this script's. Its Focus view hides the thinking and the tool calls, keeps each
   * fold one click away and names the tool that is running; what it does not have is a control in sight - it is reached
   * through the input's command menu, a command or a key chord. This is that control and nothing more.
   *
   * The state is Claude Code's setting, read and written through the object the panel's own menu item uses. So there is
   * one state per editor: every window, every tab and the sidebar show the same, and turning it on in one turns it on in
   * all of them. A choice kept in the page would be kept once per page origin, and the sidebar, the tabs and another
   * editor would each remember their own.
   *
   * A build of Claude Code without Focus view has no such object, and then there is no button.
   */
  var FOCUSBTN = null, focusCtx = null, focusLookedAt = 0;
  // A build without Focus view never has the object, so the walk to the root is not repeated on every tick.
  var FOCUS_LOOK_MS = 5000;

  /* The panel hands that object to its root and to many components under it as a `context` prop, so walking up from
     the send button reaches it. It lives as long as the page, so it is looked for until found and then kept. */
  var panelContext = function(){
    if (focusCtx) return focusCtx;
    var now = Date.now();
    if (now - focusLookedAt < FOCUS_LOOK_MS) return null;
    var seed = sendButton();
    // Not drawn yet is not an answer; a walk that found nothing is.
    if (!seed) return null;
    focusLookedAt = now;
    for (var f = fiber(seed); f; f = f.return) {
      var pr = f.memoizedProps, c = pr && typeof pr === 'object' ? pr.context : null;
      if (c && typeof c === 'object' && typeof c.setFocusView === 'function' && 'focusViewEnabled' in c) {
        focusCtx = c;
        return c;
      }
    }
    return null;
  };

  /*
   * Two arrows facing each other mean folded, facing apart mean open: the editor's own sign for collapsing and expanding
   * detail, and it says the right thing - what is folded is still there. Drawn as an `svg` because the class these
   * buttons copy already sizes one, which is what the panel's own controls hold.
   */
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var foldIcon = function(folded){
    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    /* Sized in the style attribute rather than by the width and height attributes, because the class this button copies
       carries `svg{width:26px;height:26px}` - the size of the button itself - and a presentation attribute loses to a
       rule. Left to that rule the icon fills the button edge to edge with no room around it. */
    svg.style.width = '15px'; svg.style.height = '15px';
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.5');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    var add = function(d) {
      var p = document.createElementNS(SVG_NS, 'path');
      p.setAttribute('d', d);
      svg.appendChild(p);
    };
    add('M2 8h12');
    // Pointing in towards the line when folded, away from it when not: the line stays put so only the arrows change.
    if (folded) { add('M5 3.4l3 2.6 3-2.6'); add('M5 12.6l3-2.6 3 2.6'); }
    else { add('M5 5.6l3-2.6 3 2.6'); add('M5 10.4l3 2.6 3-2.6'); }
    return svg;
  };

  /*
   * Claude Code keeps the folds opened by hand in Focus view in a set of its own, which it empties whenever Focus view
   * is turned over, so turning it off and on again is the only way to fold them all at once. Each fold's row carries
   * aria-expanded, and clicking the row runs Claude Code's own toggle. A row with a permission request still waiting in
   * it stays open when clicked, and its fold component then has permissionPending set to true in its props. A row whose
   * props cannot be read is not counted, as a click might not fold it.
   */
  var OPEN_FOLD = '[data-testid="focus-fold-row"][aria-expanded="true"]';
  var foldedByClick = function(row){
    for (var f = fiber(row), n = 0; f && n < 4; f = f.return, n++) {
      var p = f.memoizedProps;
      if (p && typeof p === 'object' && typeof p.onToggleExpanded === 'function') return p.permissionPending !== true;
    }
    return false;
  };
  var openedByHand = function(){
    return Array.prototype.filter.call(document.querySelectorAll(OPEN_FOLD), foldedByClick);
  };

  // Each label says first what is on screen now, then what a click does.
  var FOCUS_ON = 'Focus view is on: only your messages and the replies - click to show thinking and tool calls';
  var FOCUS_OPENED = 'Focus view is on, with tool calls you opened - click to fold them again';
  var FOCUS_OFF = 'Showing thinking and tool calls - click for Focus view: only your messages and the replies';
  /* `opened`: Focus view is on and the user has opened a fold. The button then shows the unfolded icon, as with Focus
     view off; it keeps full opacity, as a click leaves Focus view on. */
  var paintFocus = function(on, opened){
    // Replaced only where the state turned over, so a repaint on the timer does not rebuild the icon twice a second.
    var want = on ? (opened ? 'opened' : 'folded') : 'open';
    if (FOCUSBTN.getAttribute('data-cce-fold') !== want) {
      FOCUSBTN.setAttribute('data-cce-fold', want);
      while (FOCUSBTN.firstChild) FOCUSBTN.removeChild(FOCUSBTN.firstChild);
      FOCUSBTN.appendChild(foldIcon(want === 'folded'));
    }
    setStyle(FOCUSBTN, 'opacity', on ? '1' : '0.6');
    setLabel(FOCUSBTN, on ? (opened ? FOCUS_OPENED : FOCUS_ON) : FOCUS_OFF);
  };
  /* Whether a fold was open by hand when last looked, and whether Focus view was on then. Looking walks every open fold
     row on the page, so the page's timer reuses the sweep's answer, which a fold opened or closed comes with, as the
     rows it adds or takes away start a sweep. A turn of Focus view is looked at again at once. */
  var focusOpened = false, focusOpenedOn = null;
  var paintFocusNow = function(c, again){
    var on = !!c.focusViewEnabled;
    if (again !== false || on !== focusOpenedOn) { focusOpened = on && openedByHand().length > 0; focusOpenedOn = on; }
    paintFocus(on, on && focusOpened);
  };

  // Same anchor as the other footer controls: the send button's previous sibling is the permission-mode selector, and
  // React may replace that row, so this is re-checked on the timer rather than wired once. `again` is false from the
  // timer, which takes the folds opened by hand from the last sweep.
  var ensureFocusControl = function(again){
    if (isOff('footerPlainView')) { FOCUSBTN = dropControl(FOCUSBTN); return; }
    var ctx = panelContext();
    if (!ctx) return;
    if (FOCUSBTN && FOCUSBTN.isConnected) { paintFocusNow(ctx, again); return; }
    var send = sendButton();
    if (!send) return;
    var mode = send.previousElementSibling;
    if (!mode || !mode.parentElement) return;
    FOCUSBTN = document.createElement('button');
    FOCUSBTN.type = 'button';
    FOCUSBTN.setAttribute('data-cce-focus-btn', '1');
    var proto = document.querySelector('button[class*="menuButton"]');
    if (proto) FOCUSBTN.className = proto.className;
    else {
      FOCUSBTN.style.background = 'transparent';
      FOCUSBTN.style.border = 'none';
      FOCUSBTN.style.color = 'var(--vscode-foreground, #ccc)';
      FOCUSBTN.style.cursor = 'pointer';
    }
    FOCUSBTN.addEventListener('click', function(ev){
      ev.preventDefault(); ev.stopPropagation();
      var c = panelContext();
      if (!c) return;
      var opened = c.focusViewEnabled ? openedByHand() : [];
      if (opened.length) {
        opened.forEach(function(row){ row.click(); });
        paintFocusNow(c);
        return;
      }
      var next = !c.focusViewEnabled;
      // The panel updates its own copy of the setting before the editor has written it, so the repaint can follow.
      Promise.resolve(c.setFocusView(next)).catch(function(){}).then(function(){ paintFocusNow(c); });
      paintFocus(next, false);
    });
    mode.parentElement.insertBefore(FOCUSBTN, mode);
    paintFocusNow(ctx);
  };
