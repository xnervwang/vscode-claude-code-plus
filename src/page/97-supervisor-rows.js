// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

// A supervisor's message sent for the user, drawn with a badge.
// Fragment of the in-page script - see README.md in this folder.

  /*
   * The message's first line is 'Sent by the supervisor "<title>" (<key>) for the user:' (fromLine in src/stewards.js),
   * which the model reads; the key is the supervisor's session id, or `<source id>:<session id>` for a supervisor that is
   * another agent's conversation (src/steward-keys.js). The panel draws the message without it through the edit "supervisor
   * messages drawn with a badge" (src/webview.js), which asks this fragment for two things: __cceSupBody gives the
   * block without the line, and __cceSupHead a row to put in front of it, with a badge showing the supervisor's title
   * and a link that opens the supervisor's conversation through Agent Plus (93-steward-links.js takes the click). For
   * any other message both return null and the panel draws it as before. The badge's words are generated content of
   * this fragment's own stylesheet, so a change of language rewrites that stylesheet and the panel redraws nothing. The
   * message gets a purple bar and tint in place of the bar on the user's own messages, and each sentence the supervisor
   * marked as its own, with "(the supervisor's arrangement)" or the like, a lighter shade. That shade is a CSS
   * highlight, so nothing is written into the text the panel draws.
   *
   * The badge is in Chinese when VS Code's display language is Chinese and in English for any other, unless
   * claudeCodePlus.supervisorBadgeLanguage fixes it to one language. The host writes that setting, the display language
   * and the Chinese words, which live in src/l10n, into the live stylesheet (--cce-supervisor, src/webview.js); without
   * them the badge is in English.
   */
  /* SUP_LINE is src/supervisor-line.js, which src/webview.js puts in the page; a test that loads this file on its own
     passes it with withLine(). */
  var supLineGiven = null;
  var supLine = function(){ return typeof SUP_LINE === 'object' && SUP_LINE ? SUP_LINE : supLineGiven; };
  /* The marks the supervisor skill asks for after a sentence of the supervisor's own, in either kind of bracket. The
     escapes spell the Chinese forms of the arrangement and of what the supervisor found. */
  var SUP_MARK = new RegExp('[(\\uff08]\\s*(?:\\u4e3b\\u7ba1(?:\\u7684\\u5b89\\u6392|\\u67e5\\u5230\\u7684)'
    + '|the supervisor[\\u0027\\u2019]s (?:arrangement|findings?)|what the supervisor found)\\s*[)\\uff09]', 'gi');
  var SUP_STOP = /[\u3002\uff01\uff1f!?\n]/;
  var SUP_EN = { sent: 'Instruction from supervisor {0}', open: 'Open the supervisor' };
  var SUP_ARROW = ' \u2197';
  /* The compass in front of the badge's words, drawn rather than an emoji, which a system without an emoji font shows
     as a box. Its colour is the text's (currentColor), so it follows the badge in every theme. */
  var SUP_ICON_RING = { cx: '8', cy: '8', r: '6.5' }, SUP_ICON_NEEDLE = 'M10.9 5.1 9.1 9.1 5.1 10.9 6.9 6.9Z';
  /* The compass as the panel's element, from its element function `h`; stroke and fill come from the stylesheet. */
  var supIcon = function(h){
    return h('svg', { 'data-cce-sup-icon': '', viewBox: '0 0 16 16', 'aria-hidden': 'true', children: [
      h('circle', SUP_ICON_RING, 'ring'), h('path', { d: SUP_ICON_NEEDLE }, 'needle')] }, 'icon');
  };
  /* The same compass as a DOM element, for the list of your messages (45-toc.js). SVG_NS is from 87-focus-view.js. */
  var supIconEl = function(){
    var s = document.createElementNS(SVG_NS, 'svg'), attrs = { viewBox: '0 0 16 16', width: '1em', height: '1em', fill: 'none',
      stroke: 'currentColor', 'stroke-width': '1.4', 'aria-hidden': 'true' };
    for (var k in attrs) s.setAttribute(k, attrs[k]);
    s.style.verticalAlign = '-0.15em'; s.style.flex = 'none'; s.style.marginInlineEnd = '.35em';
    var c = document.createElementNS(SVG_NS, 'circle');
    for (var r in SUP_ICON_RING) c.setAttribute(r, SUP_ICON_RING[r]);
    var p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', SUP_ICON_NEEDLE); p.setAttribute('fill', 'currentColor'); p.setAttribute('stroke', 'none');
    s.appendChild(c); s.appendChild(p);
    return s;
  };
  var supWeak = function(){ return typeof WeakMap === 'function' ? new WeakMap() : null; };
  var supInfos = supWeak(), supBodies = supWeak(), supMarks = supWeak();
  /* { steward, sourceId, sessionId, title, rest } for a block that starts with the line, or null. */
  var supInfo = function(block){
    if (!block || typeof block !== 'object') return null;
    var c = block.content;
    if (!c || c.type !== 'text' || typeof c.text !== 'string') return null;
    if (supInfos && supInfos.has(block)) return supInfos.get(block);
    var L = supLine(), p = L ? L.senderOf(c.text) : null, info = null;
    if (p) info = { steward: p.key, sourceId: p.sourceId, sessionId: p.sessionId, title: p.title, rest: L.bodyOf(c.text) };
    else if (typeof msgInfo === 'function') info = msgInfo(c.text);
    if (supInfos) supInfos.set(block, info);
    return info;
  };
  /* The text of a message without the line, or null when it has none: for the copy the new look keeps in a turn's
     sticky header ("pinned copy of a supervisor message without its line" in src/webview.js). */
  var supText = function(text){
    var L = supLine();
    if (L && typeof text === 'string' && L.senderOf(text)) return L.bodyOf(text);
    var info = typeof msgInfo === 'function' ? msgInfo(text) : null;
    return info ? info.rest : null;
  };
  /* The same block without the line, built with the block's own class and cached per block, so that the panel's
     memoized block is drawn again only when the message changes. */
  var supBody = function(block){
    var info = supInfo(block);
    if (!info) return null;
    if (supBodies && supBodies.has(block)) return supBodies.get(block);
    var out = null;
    try {
      var C = block.constructor;
      if (typeof C === 'function' && C !== Object) {
        var content = {};
        for (var k in block.content) if (Object.prototype.hasOwnProperty.call(block.content, k)) content[k] = block.content[k];
        content.text = info.rest;
        out = new C(content, block.partial === true, block.narrationHint);
        if (!out || !out.content || out.content.text !== info.rest) out = null;
      }
    } catch (e) { out = null; }
    if (supBodies) supBodies.set(block, out);
    return out;
  };

  /* ── the language ── */
  var supLive = function(){
    var p = typeof readProp === 'function' ? readProp('--cce-supervisor') : [];
    return { choice: typeof p[0] === 'string' ? p[0] : 'auto', ui: typeof p[1] === 'string' ? p[1] : '',
      words: p[2] && typeof p[2] === 'object' ? p[2] : null };
  };
  var supLangNow = function(){
    var live = supLive();
    if (live.choice === 'zh' || live.choice === 'en') return live.choice;
    var ui = String(live.ui || (typeof navigator === 'object' && navigator && navigator.language) || '').toLowerCase();
    return ui.indexOf('zh') === 0 ? 'zh' : 'en';
  };
  /* { sent, open } in `lang`. For Chinese, the traditional-script words when VS Code's display language is zh-tw,
     zh-hk, zh-mo or zh-hant, and the simplified ones otherwise; English when the stylesheet carries no Chinese. */
  var supTemplate = function(lang){
    var live = supLive(), all = live.words || {}, ui = String(live.ui || '').toLowerCase(), set = null;
    if (lang === 'zh') set = all[/^zh-(?:tw|hk|mo|hant)/.test(ui) ? 'zh-tw' : 'zh-cn'] || all['zh-cn'];
    if (!set || typeof set.sent !== 'string' || typeof set.open !== 'string') set = all.en && typeof all.en.sent === 'string' ? all.en : SUP_EN;
    return set;
  };
  /* The badge's words as generated content: the supervisor's title comes from the element's data-cce-sup-name, which
     is its title or, without one, the start of its session id. */
  var supQuote = function(t){ return '"' + String(t).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\a ') + '"'; };
  var supWordsCss = function(lang){
    var t = supTemplate(lang), cut = t.sent.split('{0}');
    return SUP_IN + '[data-cce-sup-full]::before{content:' + supQuote(cut[0]) + ' attr(data-cce-sup-name) ' + supQuote(cut.slice(1).join('')) + ';}'
      + SUP_IN + '[data-cce-sup-short]::before{content:attr(data-cce-sup-name);}'
      + SUP_IN + '[data-cce-sup-open]::before{content:' + supQuote(t.open + SUP_ARROW) + ';}';
  };

  /* ── what the page looks like ── */
  var SUP_ROW = '[class*="userMessage_"]:has(> [data-cce-sup-head])';
  var SUP_IN = '[class*="userMessage_"] > [data-cce-sup-head] ';
  var SUP_CSS = [
    /* Purple in place of the blue fill your own messages have (EDGE_CSS in src/webview.js), not on top of it. */
    SUP_ROW + '{border-left:3px solid #c084fc !important;padding-left:8px !important;background:rgba(192,132,252,.10) !important;box-shadow:none !important;}',
    'body.vscode-light ' + SUP_ROW + '{border-left-color:#7c3aed !important;background:rgba(124,58,237,.06) !important;}',
    'body.vscode-high-contrast ' + SUP_ROW + ',body.vscode-high-contrast-light ' + SUP_ROW + '{background:transparent !important;}',
    /* The head row does not wrap: the time and the link keep their width, and a long title is cut short with an
       ellipsis. In Claude Code's new look (claudeCode.newLook) the top right of a message holds Claude Code's own time
       and the message's actions button, and the panel keeps a message's first line clear of them by --stamp-room and
       --button-room; the head row is that first line here. Neither is set in the old look. While this extension's
       times are shown, Claude Code's are hidden, and the live stylesheet sets --cce-stamp-room to nothing and puts the
       message's actions button at its edge (src/webview.js). */
    '[data-cce-sup-head]{display:flex;flex-wrap:nowrap;align-items:center;column-gap:.6em;margin:0 0 .4em;min-width:0;container-type:inline-size;'
      + 'padding-inline-end:calc(var(--cce-stamp-room, var(--stamp-room, 0px)) + var(--button-room, 0px));}',
    SUP_IN.trim() + '::before{flex:none;white-space:nowrap !important;margin-inline-end:0 !important;}',
    SUP_IN + '[data-cce-sup-badge]{display:block;flex:0 1 auto;min-width:0;padding:0 .7em;border:1px solid #c084fc;border-radius:999px;background:#3b2a52;'
      + 'color:#e9d5ff !important;font-size:.9em;line-height:1.6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;'
      + 'text-decoration:none !important;cursor:pointer;}',
    SUP_IN + '[data-cce-sup-short]{display:none;}',
    SUP_IN + '[data-cce-sup-icon]{display:inline-block;width:1em;height:1em;vertical-align:-0.15em;flex:none;margin-inline-end:.35em;'
      + 'fill:none;stroke:currentColor;stroke-width:1.4;}',
    SUP_IN + '[data-cce-sup-icon] path{fill:currentColor;stroke:none;}',
    SUP_IN + '[data-cce-sup-open]{flex:none;color:#a78bfa !important;font-size:.85em;text-decoration:underline;cursor:pointer;white-space:nowrap;}',
    'body.vscode-light ' + SUP_IN + '[data-cce-sup-badge]{background:#ede9fe;border-color:#7c3aed;color:#5b21b6 !important;}',
    'body.vscode-light ' + SUP_IN + '[data-cce-sup-open]{color:#6d28d9 !important;}',
    '@container (max-width: 420px){' + SUP_IN + '[data-cce-sup-full]{display:none;}' + SUP_IN + '[data-cce-sup-short]{display:inline;}'
      + SUP_IN + '[data-cce-sup-open]{display:none;}}',
    '::highlight(cce-sup-own){background-color:rgba(192,132,252,.24);color:#e9d5ff;}',
    'body.vscode-light ::highlight(cce-sup-own){background-color:rgba(124,58,237,.13);color:#4c1d95;}',
  ].join('\n');
  /* The stylesheet is written again only when the language or its words change; data-cce-sup-lang on it says which
     language. */
  var supCss = null, supCssText = '', supCssLang = '', supCssWords = null, supCssUi = '';
  var supStyle = function(lang){
    var live = supLive();
    if (supCss && lang === supCssLang && live.words === supCssWords && live.ui === supCssUi) return;
    supCssLang = lang; supCssWords = live.words; supCssUi = live.ui;
    var text = SUP_CSS + '\n' + supWordsCss(lang);
    try {
      if (!supCss) {
        supCss = document.createElement('style');
        supCss.setAttribute('data-cce-sup', '1');
        (document.head || document.documentElement).appendChild(supCss);
      }
      if (text === supCssText) return;
      supCss.textContent = text;
      supCss.setAttribute('data-cce-sup-lang', lang);
      supCssText = text;
    } catch (e) { /* drawn with the panel's own look */ }
  };

  /* Builds the row in front of a supervisor's message with the panel's own element function `h`; null for any other
     message. */
  var supHead = function(block, h){
    try {
      var info = supInfo(block);
      if (!info || typeof h !== 'function') return null;
      if (info.message) return typeof msgHead === 'function' ? msgHead(info, h) : null;
      supStyle(supLangNow());
      var name = info.title || info.sessionId.slice(0, 8);
      var href = STEWARD_LINK + 'session=' + encodeURIComponent(info.sessionId) + '&source=' + encodeURIComponent(info.sourceId);
      /* The badge opens the supervisor too, which is the only way to open it while a narrow panel hides the link. */
      return h('div', { 'data-cce-sup-head': info.steward, children: [
        h('a', { 'data-cce-sup-badge': '', role: 'button', href: href, children: [
          supIcon(h),
          h('span', { 'data-cce-sup-full': '', 'data-cce-sup-name': name }, 'full'),
          h('span', { 'data-cce-sup-short': '', 'data-cce-sup-name': name }, 'short')] }, 'badge'),
        h('a', { 'data-cce-sup-open': '', role: 'button', href: href }, 'open')] });
    } catch (e) { return null; }
  };
  if (typeof window === 'object' && window) {
    window.__cceSupHead = supHead;
    window.__cceSupBody = function(block){ try { return supBody(block); } catch (e) { return null; } };
    window.__cceSupText = function(text){ try { return supText(text); } catch (e) { return null; } };
  }

  /* The row with the badge at the top of user message `b`, if it has one, or the label of a message from another
     conversation (98-peer-messages.js msgHead); supBadgeOf only the former. */
  var supHeadOf = function(b){
    var h = b && b.firstElementChild;
    return h && h.hasAttribute && (h.hasAttribute('data-cce-sup-head') || h.hasAttribute('data-cce-peer-line')) ? h : null;
  };
  var supBadgeOf = function(b){
    var h = supHeadOf(b);
    return h && h.hasAttribute('data-cce-sup-head') ? h : null;
  };
  /* For the list of your messages (45-toc.js): the message's text after its badge row. */
  var supRowText = function(b, live){
    var h = supHeadOf(b);
    if (!h) return '';
    var all = textOf(b, live), head = String(h.textContent || '').replace(/\s+/g, ' ').trim();
    return all.indexOf(head) === 0 ? all.slice(head.length).trim() : all;
  };

  /* [start, end] of each sentence in `text` that the supervisor marked as its own, the mark and one stop after it
     included. Sentences are split at stops: a full stop, question or exclamation mark, a line break, or the end of the
     mark before it. */
  var supOwnSpans = function(text){
    var out = [], last = 0, m, s = String(text || '');
    var stop = function(j){ var c = s.charAt(j); return SUP_STOP.test(c) || (c === '.' && /\s/.test(s.charAt(j + 1) || ' ')); };
    SUP_MARK.lastIndex = 0;
    while ((m = SUP_MARK.exec(s))) {
      var end = m.index + m[0].length, j = m.index - 1;
      while (j >= last && /\s/.test(s.charAt(j))) j--;
      if (j >= last && (SUP_STOP.test(s.charAt(j)) || s.charAt(j) === '.')) j--;
      while (j >= last && !stop(j)) j--;
      var start = Math.max(j + 1, last);
      while (start < m.index && /\s/.test(s.charAt(start))) start++;
      if (end < s.length && /[\u3002\uff01\uff1f!?.]/.test(s.charAt(end))) end++;
      out.push([start, end]);
      last = end;
    }
    return out;
  };
  /* The ranges of those sentences in the message's text as the panel drew it, kept per message until its text or its
     nodes change. A sent message's text does not change, so for all but the newest one (`live`) the same body with the
     ranges still in it is enough, without reading the text again. */
  var supRangesOf = function(b, live){
    var body = b.lastElementChild;
    if (!body || body.hasAttribute('data-cce-sup-head')) return [];
    var kept = supMarks ? supMarks.get(b) : null;
    if (!live && kept && kept.body === body && supRangesIn(kept.ranges, body)) return kept.ranges;
    var key = String(body.textContent || '');
    if (kept && kept.key === key && (!kept.ranges.length || (kept.ranges[0].startContainer.isConnected && body.contains(kept.ranges[0].startContainer)))) {
      kept.body = body;
      return kept.ranges;
    }
    var ranges = [];
    if (SUP_MARK.test(key)) {
      var walk = document.createTreeWalker(body, 4), nodes = [], at = [], text = '', n;
      while ((n = walk.nextNode())) { nodes.push(n); at.push(text.length); text += n.nodeValue; }
      var point = function(off, end){
        for (var i = nodes.length - 1; i >= 0; i--) if (end ? at[i] < off : at[i] <= off) return [nodes[i], off - at[i]];
        return null;
      };
      var spans = supOwnSpans(text);
      for (var k = 0; k < spans.length; k++) {
        var a = point(spans[k][0], false), z = point(spans[k][1], true);
        if (!a || !z) continue;
        try { var r = document.createRange(); r.setStart(a[0], a[1]); r.setEnd(z[0], z[1]); ranges.push(r); } catch (e) { /* not shaded */ }
      }
    }
    if (supMarks) supMarks.set(b, { key: key, body: body, ranges: ranges });
    return ranges;
  };
  var supRangesIn = function(ranges, body){
    for (var i = 0; i < ranges.length; i++) {
      var a = ranges[i].startContainer, z = ranges[i].endContainer;
      if (!a.isConnected || !z.isConnected || !body.contains(a) || !body.contains(z)) return false;
    }
    return true;
  };
  var supHighlight = null, supShaded = [];
  var supShade = function(rows){
    var reg = window.CSS && window.CSS.highlights;
    if (!reg || typeof window.Highlight !== 'function') return;
    var all = [], changed = false;
    for (var i = 0; i < rows.length; i++) all = all.concat(supRangesOf(rows[i], i === rows.length - 1));
    if (all.length !== supShaded.length) changed = true;
    else for (var j = 0; j < all.length && !changed; j++) if (all[j] !== supShaded[j]) changed = true;
    if (!changed) return;
    if (!supHighlight) { supHighlight = new window.Highlight(); reg.set('cce-sup-own', supHighlight); }
    supHighlight.clear();
    for (var k = 0; k < all.length; k++) supHighlight.add(all[k]);
    supShaded = all;
  };
  /* Called by each sweep (99-sweep.js) with the user messages on the page. It keeps the badges' words in the language
     now in effect and shades the supervisor's own sentences; on a page without a supervisor's message it does
     nothing. */
  var supSweep = function(bubbles){
    var rows = [];
    for (var i = 0; i < bubbles.length; i++) if (supBadgeOf(bubbles[i])) rows.push(bubbles[i]);
    if (!rows.length && !supShaded.length) return;
    if (rows.length) supStyle(supLangNow());
    supShade(rows);
  };

  if (typeof module === 'object' && module && module.exports) {
    module.exports = { withLine: function(L){ supLineGiven = L; return module.exports; }, supInfo: supInfo, supBody: supBody, supText: supText,
      supOwnSpans: supOwnSpans, supTemplate: supTemplate, supWordsCss: supWordsCss };
  }
