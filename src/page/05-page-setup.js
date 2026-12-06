// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

// Selectors, the live stylesheet, and the revisions that say when to load it again.
// Fragment of the in-page script - see README.md in this folder.

  // When this script started, for the one-line startup timing printed after the first sweep.
  var T0 = (function(){ try { return performance.now(); } catch (e) { return 0; } })();

  /*
   * The two searches whose cost no element count can express: walking up React's own tree to find the message a row
   * belongs to, and walking down a row's tree to find the element holding its first line of text. Both are bounded
   * per call and cached afterwards, so they vanish from a total - yet on a first sweep across a long conversation
   * they are where the time goes. Each adds the steps it took, once per call, so a report can name them.
   */
  var WALK = { fiber: 0, text: 0 };

  /* In Claude Code's new look (claudeCode.newLook) each turn's sticky header holds a copy of the message folded to two
     lines, drawn with the same class and marked data-pinned-line; it is not a message of its own. */
  var USER = '[class*="userMessage_"]:not([data-pinned-line])', ASSIST = '[data-testid="assistant-message"]';
  /* The copy stands in for a pinned message, so it carries the message's time and follows the view filter with it, but
     it gets no row in the contents list. */
  var PINNED = '[class*="userMessage_"][data-pinned-line]';
  /* A line the panel draws in a user message that holds no text of yours: that a background command or a helper has
     ended, that the prompt cache has likely expired. */
  var META = '[class*="metaMessage_"]';
  /* Claude Code's "Tool interrupted" line ("Interrupted" in the new look), in the user message that answers a tool call
     cut short or turned down. Like META, it holds none of the user's text. */
  var INTERRUPTED = '[class*="interruptedMessage_"]';
  var COMPACT = 'details[class*="compact"]';
  // The send button is the footer toolbar's stable anchor: the permission-mode selector is its previous sibling, every
  // control this extension adds is placed against it, and it is the one element of the panel that is present before
  // the conversation has anything in it.
  var SEND = 'button[type="submit"][data-permission-mode]';
  var USAGE = 'button[class*="usageButtonV2"]';
  /* The send button and the usage meter are each looked up once and reused while they are still in the document and
     still match: several steps of every sweep and tick look for them, and selectors like these walk the whole page each
     time. When React redraws either one, the old element leaves the document and the next call finds the new one. */
  var sendEl = null, usageEl = null;
  var sendButton = function(){
    if (!(sendEl && sendEl.isConnected && sendEl.matches(SEND))) sendEl = document.querySelector(SEND);
    return sendEl;
  };
  var usageButton = function(){
    if (!(usageEl && usageEl.isConnected && usageEl.matches(USAGE))) usageEl = document.querySelector(USAGE);
    return usageEl;
  };
  var head = document.head || document.documentElement;

  /* The bar on your own messages, put in once and never touched again. It is here rather than in the live stylesheet
     because that file is shared by every window: a window running an older build rewrites it without knowing the rule
     exists, which made the bar blink. Its switch is a custom property the stylesheet may set, and an absent property
     counts as on - so a stylesheet that knows nothing about it leaves the bar alone. */
  (function(){
    var edge = document.createElement('style');
    edge.setAttribute('data-cce-edge', '1');
    edge.textContent = EDGE_CSS;
    head.appendChild(edge);
  })();

  /*
   * Hover text for the controls this script adds, drawn rather than left to the browser.
   *
   * The native `title` attribute does not surface in this panel. Its own footer hints are a component it renders on
   * mouseenter - the context meter's is one of them - and not one control in that row carries a `title` that a reader
   * ever sees. So relying on the attribute meant these buttons had no hover text at all, however carefully it was set.
   *
   * The box is styled from the same theme variables the panel's own hint uses, rather than by borrowing its class: the
   * build hashes the suffix of every class name, and matching `popup_` by pattern would just as happily find some other
   * component's popup. `aria-label` carries the text, which is what the panel's own buttons use for it, and is what the
   * handler reads - so changing the label needs no rewiring. The box itself comes from agentPlusKit.labels.
   */
  var tips = agentPlusKit.labels({ mark: ['data-cce-label', '1'], css: 'z-index:1000;padding:8px;'
    + 'background:var(--app-menu-background, var(--vscode-editorWidget-background, #252526));'
    + 'border:1px solid var(--app-input-border, var(--vscode-widget-border, #454545));border-radius:var(--corner-radius-large, 6px);'
    + 'color:var(--app-primary-foreground, var(--vscode-foreground, #ccc));font-size:.9em;' });
  var hideLabel = tips.hide, showLabel = tips.show;
  /*
   * An element taken out of the document from under the pointer gets no pointer-leave event, so its label stays on
   * screen: the agent map's cards go that way when the map closes. So the page remembers the element each label was
   * shown for, and labelFollow, run by each sweep and by the page's timer (99-sweep.js), takes the label down once that
   * element has left the document. A label that has since been shown for another element is left alone.
   */
  var labelAt = null, labelBox = null;
  var labelShownAt = function(el){ labelAt = el; labelBox = tips.current(); };
  var showLabelAt = function(el){ showLabel(el); labelShownAt(el); };
  var labelFollow = function(){
    if (!labelAt) return;
    var box = tips.current();
    if (box && box === labelBox && labelAt.isConnected) return;
    if (box && box === labelBox) hideLabel();
    labelAt = labelBox = null;
  };
  var setLabel = function(el, text){
    var fresh = !!el && el.getAttribute('data-cce-labelled') === null;
    tips.wire(el, text, 'data-cce-labelled');
    if (fresh) el.addEventListener('mouseenter', function(){ labelShownAt(el); });
  };
  /* The repaints call this often and most calls change nothing, so a style property is written only when its value
     differs. */
  var setStyle = function(el, prop, value){
    if (el && el.style[prop] !== value) el.style[prop] = value;
  };
  /* Remove a control whose switch was turned off; not redrawing it would leave the existing one on the page and
     working. Also hide its hover label, since a removed control gets no pointer-leave event. */
  var dropControl = function(el){
    if (el && el.parentNode) { el.parentNode.removeChild(el); hideLabel(); }
    return null;
  };

  // ── live settings: the stylesheet from the panel's own folder, and its revision ──
  var fallback = null, sheet = null, loadedOnce = false, lastRev = -1;
  /* The folder comes from the panel's own stylesheet: index.css, or newLook.css in Claude Code's new look. */
  var base = (function(){
    var l = document.querySelector('link[rel="stylesheet"][href*="index.css"],link[rel="stylesheet"][href*="newLook.css"]');
    return l ? String(l.href).replace(/(index|newLook)\.css([?#].*)?$/, '') : null;
  })();
  var useFallback = function(){
    if (fallback || loadedOnce) return;
    fallback = document.createElement('style');
    fallback.textContent = STAMP_CSS;
    head.appendChild(fallback);
  };
  /*
   * Load the settings stylesheet WITHOUT blocking the first paint.
   *
   * A plain <link rel="stylesheet"> stops the browser painting until the file has arrived, and on a remote host that
   * file is a round trip away - so an ordinary insert here held the panel blank for as long as the round trip took,
   * on every open, whether or not the conversation had anything in it. `media="print"` makes it a non-blocking load;
   * the media attribute is switched to all once it is in, which applies it in one go.
   *
   * The address carries the revision rather than the clock: a new address on every load meant the browser could never
   * reuse what it already had, so every panel re-fetched a file that had not changed. With the revision in it, the
   * address only changes when the content does - which is exactly when a re-fetch is wanted.
   */
  var cssUrl = function(){ return base + LIVE_CSS + (lastRev >= 0 ? '?v=' + lastRev : ''); };
  /*
   * Every address this script fetches has to be taken back out of the editor's cache once it is done with.
   *
   * The editor's webview service worker keeps each response that carries an ETag in a Cache Storage cache named
   * vscode-resource-cache-<n>, keyed on the full address, and never trims it. The revision poll changes its address
   * every time and the stylesheets change theirs with every revision, so each request used to leave one entry behind for
   * good. Over weeks one panel origin's cache grew to millions of entries and close to ten gigabytes, and a lookup in it
   * stopped returning: every panel of that origin then stayed blank, in every window, across restarts.
   *
   * The cache belongs to the panel's own origin, so the page can delete from it. The cache names are looked up once in
   * a while rather than on every call, since the poll would otherwise ask for them every three seconds.
   */
  var RESOURCE_CACHE = 'vscode-resource-cache-';
  var cacheNames = null, cacheNamesAt = 0;
  var withCaches = function(fn){
    try {
      if (typeof caches === 'undefined' || !caches || !caches.keys) return;
      var now = Date.now();
      var ready = cacheNames && now - cacheNamesAt < 600000 ? Promise.resolve(cacheNames)
        : caches.keys().then(function(names){
          cacheNames = names.filter(function(n){ return String(n).indexOf(RESOURCE_CACHE) === 0; });
          cacheNamesAt = now;
          return cacheNames;
        });
      ready.then(function(names){
        names.forEach(function(n){ caches.open(n).then(fn).then(null, function(){}); });
      }, function(){});
    } catch (e) { /* no Cache Storage here, so nothing was kept either */ }
  };
  var forget = function(url){
    if (!url) return;
    withCaches(function(cache){ return cache['delete'](url); });
  };
  /* What single deletes miss: an answer that arrived after its request was given up on, and whatever a panel held when it
     closed. Everything this script fetched with a query goes, apart from what this page still uses; another panel losing
     its entry only costs it a fresh fetch the next time it asks. */
  var OURS = '/webview/claude-code-extras.';
  var SWEEP_MS = 600000;
  var sweepCaches = function(){
    var keep = {};
    if (sheet && sheet.href) keep[sheet.href] = true;
    if (loading && loading.href) keep[loading.href] = true;
    if (typeof effortLink !== 'undefined' && effortLink && effortLink.href) keep[effortLink.href] = true;
    if (typeof effortLoading !== 'undefined' && effortLoading && effortLoading.href) keep[effortLoading.href] = true;
    withCaches(function(cache){
      return cache.keys().then(function(requests){
        requests.forEach(function(r){
          var u = String(r && r.url || '');
          if (u.indexOf(OURS) >= 0 && u.indexOf('?') >= 0 && !keep[u]) cache['delete'](r).then(null, function(){});
        });
      });
    });
  };
  /* The one still loading when another revision arrives, dropped rather than left in the head for the same reason the
     poll drops its own request: a fetch the service worker never answers would otherwise sit there holding one of its
     host-resource permits, and every further revision would add one more. Dropping it rather than skipping the new one
     keeps a stalled load from holding back an update. */
  var loading = null;
  var reloadCss = function(){
    if (!base) { useFallback(); return; }
    if (loading) {
      loading.onload = loading.onerror = null;
      if (loading.parentNode) loading.parentNode.removeChild(loading);
      loading = null;
    }
    var l = document.createElement('link');
    l.rel = 'stylesheet';
    l.media = 'print';
    l.href = cssUrl();
    l.onload = function(){
      if (loading === l) loading = null;
      l.media = 'all';
      if (sheet && sheet !== l) {
        if (sheet.href !== l.href) forget(sheet.href);
        if (sheet.parentNode) sheet.parentNode.removeChild(sheet);
      }
      var asked = offCache;
      sheet = l; loadedOnce = true; onCache = null; offCache = {}; propCache = {};
      try { switchesMoved(asked); } catch (e) { /* the next render of each part reads the switches anyway */ }
      try { foldMoved(); } catch (e) { /* the next render that asks reads the count anyway */ }
      if (fallback && fallback.parentNode) { fallback.parentNode.removeChild(fallback); fallback = null; }
      try { if (typeof window.__cceStyleArrived === 'function') window.__cceStyleArrived(); } catch (e) { /* the next render reads it */ }
      schedule();
    };
    l.onerror = function(){
      if (loading === l) loading = null;
      if (l.parentNode) l.parentNode.removeChild(l);
      useFallback(); onCache = null; offCache = {}; propCache = {}; schedule();
    };
    loading = l;
    head.appendChild(l);
  };
  /*
   * The two revisions of the files beside the panel - the live stylesheet's and the efforts' (76-effort.js) - come in a
   * message from the extension, which reads them from the revision image (src/webview.js). The panel loads nothing to
   * learn them. It cannot fetch() the image: the panel's Content-Security-Policy is default-src 'none' with no
   * connect-src, so the browser refuses every fetch from it. And it must not decode the image: on macOS, Chromium's
   * renderer keeps a Mach port for every SVG it decodes from an address it has not decoded before, so a page that loads
   * the image under a new address each time takes one port per load, and at a few loads a minute per panel the renderer
   * that holds every panel reaches the system's limit within a day and is killed, blanking every panel.
   *
   * The extension sends them when the image moves (src/rev-watch.js), to the panels of the conversations the change is
   * for. The panel asks for them when it starts, when it gets the focus and when its window comes back on screen, and
   * on its own every POLL_MS for whatever those miss. An ask that comes within ASK_GAP_MS of the last one waits out the
   * rest of that gap, so a burst of asks sends one message.
   */
  /* probesSent counts the asks made so far and revsHeard the revision messages received; the heartbeat reports both
     (99-sweep.js). */
  var sentAt = 0, probesSent = 0, revsHeard = 0;
  var ASK_GAP_MS = 1000;
  var asked = false, askTimer = null, askAt = 0;
  var askSoon = function(ms){
    var at = Date.now() + Math.max(0, ms);
    if (askTimer && askAt <= at) return;
    if (askTimer) clearTimeout(askTimer);
    askAt = at;
    askTimer = setTimeout(function(){ askTimer = null; try { probe(); } catch (e) { /* the interval will ask */ } }, at - Date.now());
  };
  var askNow = function(){
    asked = true;
    askSoon(ASK_GAP_MS - (Date.now() - sentAt));
  };
  /* The first revision heard loads the stylesheet again as well: the one loaded at the start may be older than it, and
     nothing else would bring the newer one. */
  var heardRevs = function(w, h){
    revsHeard++;
    if (w > 0 && w !== lastRev) { lastRev = w; reloadCss(); }
    if (h > 0) { try { effortProbe(h); } catch (e) { /* the next message brings it again */ } }
  };
  try {
    document.addEventListener('visibilitychange', function(){ if (document.hidden !== true) askNow(); });
    window.addEventListener('focus', askNow);
    window.addEventListener('message', function(ev){
      var d = ev && ev.data, m = d && d.type === 'from-extension' ? d.message : null;
      if (m && m.type === 'cce_style_rev' && typeof m.w === 'number') {
        heardRevs(m.w, typeof m.h === 'number' ? m.h : 0);
      }
    });
  } catch (e) { /* the interval alone then */ }
  var probe = function(){
    if (!base) return;
    var now = Date.now();
    /* A quarter second of slack, because a timer that fires a hair early would otherwise skip its turn. */
    if (!asked && sentAt && now - sentAt < POLL_MS - 250) return;
    asked = false;
    probesSent++;
    sentAt = now;
    var sid = '';
    try { sid = typeof sigValue === 'function' ? String(sigValue('sessionId') || '') : ''; } catch (e) { /* none known yet */ }
    try { acquireVsCodeApi().postMessage({ type: 'cce_style_rev_ask', sessionId: sid }); } catch (e) { /* asked again on the next turn */ }
  };
  /*
   * Held between stylesheet loads. getComputedStyle is a synchronous read that forces style resolution, and while a
   * stylesheet is still in flight the browser blocks on it - so asking four times a second turned a setting nobody
   * changes into repeated stalls during startup. The answer can only change when the stylesheet is replaced, and both
   * paths that replace it clear this.
   */
  var onCache = null;
  var isOn = function(){
    if (onCache !== null) return onCache;
    try {
      var v = String(getComputedStyle(document.documentElement).getPropertyValue('--cce-on') || '').trim();
      onCache = v !== '0';
    } catch (e) { onCache = true; }
    return onCache;
  };
  /*
   * Reads a list the extension host puts in the live stylesheet as base64 in a custom property, since a stylesheet
   * would not carry it as plain text: the supervisor badge's setting, display language and words (src/webview.js).
   * Cached, like the switches, until the next stylesheet loads, since getComputedStyle forces a style recalculation.
   */
  var propCache = {};
  var readProp = function(name){
    if (Object.prototype.hasOwnProperty.call(propCache, name)) return propCache[name];
    var raw = '';
    try { raw = String(getComputedStyle(document.documentElement).getPropertyValue(name) || '').trim(); }
    catch (e) { return []; }
    var list = [];
    var packed = raw.replace(/^["']/, '').replace(/["']$/, '');
    if (packed.length > 3) {
      try {
        // base64 decodes to one byte per character, and the words are not ASCII, so the bytes are read back as UTF-8.
        var bin = atob(packed), bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        var parsed = JSON.parse(new TextDecoder().decode(bytes));
        if (parsed && parsed.length) list = parsed;
      } catch (e) {}
    }
    propCache[name] = list;
    return list;
  };
  /*
   * Whether one addition has been switched off, from the same stylesheet and with the same caching.
   *
   * A property is written only for the ones turned off, so absent means on: a stylesheet then carries no trace of a
   * setting left at its default, and a build that has never heard of a switch behaves as though it were on rather than
   * off. Every caller is expected to skip the work as well as the drawing - hiding the result with CSS while still
   * computing it every refresh is the one outcome a switch must not have.
   */
  var offCache = {};
  /* A signal read by every isOff. A render subscribes only to what it reads. The session list's sections, dates and
     buttons, and the other parts the switches turn off, are drawn from the panel's state, which a new stylesheet does
     not change. The signal is bumped when a new stylesheet flips a switch that isOff has read since the last one. */
  var switchTick = null;
  var switchRenders = function(){
    if (!switchTick && typeof window.__cceSignal === 'function') switchTick = window.__cceSignal(0);
    return switchTick ? switchTick.value : 0;
  };
  var switchesMoved = function(asked){
    var keys = Object.keys(asked || {});
    for (var i = 0; i < keys.length; i++) {
      if (isOff(keys[i]) !== asked[keys[i]]) { if (switchTick) switchTick.value = switchTick.value + 1; return; }
    }
  };
  var isOff = function(key){
    switchRenders();
    if (Object.prototype.hasOwnProperty.call(offCache, key)) return offCache[key];
    var v = false;
    try {
      v = String(getComputedStyle(document.documentElement)
        .getPropertyValue('--cce-off-' + key) || '').trim() === '1';
    } catch (e) { v = false; }
    offCache[key] = v;
    return v;
  };
  /*
   * The fold height, in pixels, of a message the user sent: claudeCodePlus.foldedMessageLines lines of the message's
   * text (--cce-fold-lines in the live stylesheet). The patched bundle asks for it where it folds such a
   * message and falls back to its own 60 pixels without this page. A message no taller than this is shown whole.
   *
   * A new count applies to each message the next time the panel draws it. The panel does not draw a message again
   * because the count changed, so one already on screen may keep its height until the panel is opened again. The count
   * and the line height, read from a message of the user's, are kept until the next stylesheet: reading them on every
   * render would make the browser recalculate the page's styles each time.
   */
  var PANEL_FOLD_PX = 60;
  var foldLinesKept = null, foldLineKept = 0;
  var foldLinesNow = function(){
    try {
      var n = parseInt(String(getComputedStyle(document.documentElement).getPropertyValue('--cce-fold-lines') || '').trim(), 10);
      return n > 0 ? n : 0;
    } catch (e) { return 0; }
  };
  var foldLineHeight = function(){
    try {
      var el = document.querySelector(USER) || document.body, cs = getComputedStyle(el);
      var lh = parseFloat(cs.lineHeight);
      return lh > 0 ? lh : (parseFloat(cs.fontSize) || 13) * 1.2;
    } catch (e) { return 0; }
  };
  /* The page's own fold height, or null when the panel's 60 pixels apply. */
  var foldOwnPx = function(){
    if (!isOn()) return null;
    if (foldLinesKept === null) foldLinesKept = foldLinesNow();
    if (!foldLinesKept) return null;
    if (!foldLineKept) foldLineKept = foldLineHeight();
    return foldLineKept > 0 ? Math.round(foldLinesKept * foldLineKept) : null;
  };
  window.__cceFoldPx = function(){ var px = foldOwnPx(); return px === null ? PANEL_FOLD_PX : px; };
  /* Whether the height is the page's. Claude Code's new look folds a message once it is taller than four and a half
     lines, whatever height it is given; with the page's height a message folds only when it is taller than that, as it
     does in the old look (FOLD_OWN in src/webview.js reads this). */
  window.__cceFoldOwn = function(){ return foldOwnPx() !== null; };
  /* Run when a stylesheet arrives. */
  var foldMoved = function(){ foldLinesKept = null; foldLineKept = 0; };

  // ── marks ──
