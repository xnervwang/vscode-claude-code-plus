// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

// Messages from other conversations, sent with SendMessage or through Agent Plus, each drawn on its own under a label
// naming the sender.
// Fragment of the in-page script - see README.md in this folder.

  /*
   * Claude Code shows a SendMessage from another session as a grey italic row, "Message from @<name>", and Focus
   * view folds it with its reply into a row such as "2 tool calls". With __ccePeerOwnRow, Focus view keeps the message
   * out of that row. __ccePeerRow wraps Claude Code's row in a grey box with a 3 pixel bar on the left, built with
   * the panel's element function; the label above it replaces Claude Code's "Message from" text.
   *
   * The sender is looked up in the list of conversations src/conversation-links.js sends to 95-conversation-links.js.
   * A supervisor of the current conversation gets a purple bar and the label
   * "Message from supervisor <title> · not from you". Other senders get "Message from <title>" and a bar in their
   * title colour, or grey if none is set. The title uses the same address and click handler as a conversation link
   * in a reply (93-steward-links.js). If the list has no matching process, the label uses "@<session name>" from
   * the message without a link.
   *
   * Through Agent Plus the message comes as typed input whose first line is
   * 'Message from "<title>" (<sourceId>:<sessionId>), not from the user:' (MESSAGE_LINE, src/message-line.js, which
   * src/webview.js puts in the page). 97-supervisor-rows.js hands it to msgInfo, draws it without that line and puts
   * msgHead's label in front. The row gets the same fill, bar and label as a SendMessage, its sender found in the list by the line's source
   * and session id, with the line's title until the list names it.
   */
  var PEER_FROM = /^uds:/;
  var PEER_EN = { peerSup: 'Message from supervisor {0} \u00b7 not from you', peer: 'Message from {0}' };
  /* VS Code theme colours for the title colour names, the ones Agent Plus's session list uses; there is no chart
     colour for pink or cyan. */
  var PEER_COLORS = { red: 'charts-red', blue: 'charts-blue', green: 'charts-green', yellow: 'charts-yellow', purple: 'charts-purple',
    orange: 'charts-orange', pink: 'terminal-ansiBrightMagenta', cyan: 'terminal-ansiCyan' };

  /* 'session' for a message another conversation sent with SendMessage; '' for any other origin. */
  var peerKind = function(origin){
    if (!origin || typeof origin !== 'object' || origin.kind !== 'peer') return '';
    if (origin.senderTaskId !== undefined || 'handback' in origin) return '';
    return typeof origin.from === 'string' && PEER_FROM.test(origin.from) ? 'session' : '';
  };

  /* The list's Claude Code processes by pid, and the supervisors of this panel's conversation, made again only when
     the list or this panel's conversation changes. */
  var peerIx = null, peerIxKey = '';
  var peerIndex = function(){
    var self = String(mentionSelf() || '').toLowerCase(), key = mentionRev + '\n' + self;
    if (peerIx && key === peerIxKey) return peerIx;
    var byPid = {}, sups = [];
    for (var i = 0; i < mentionKnown.length; i++) {
      var e = mentionKnown[i];
      if (!e || e.sourceId !== 'claude-code' || typeof e.sessionId !== 'string') continue;
      if (self && e.sessionId.toLowerCase() === self && Array.isArray(e.supervisors)) sups = e.supervisors;
      var procs = Array.isArray(e.procs) ? e.procs : [];
      for (var k = 0; k < procs.length; k++) {
        var p = procs[k];
        if (!Array.isArray(p) || typeof p[0] !== 'number') continue;
        (byPid[p[0]] || (byPid[p[0]] = [])).push({ start: String(p[1] || ''), entry: e });
      }
    }
    peerIx = { byPid: byPid, supervisors: sups };
    peerIxKey = key;
    return peerIx;
  };

  /* { title, href, entry, supervisor, color } of the conversation that sent a message of origin `origin`. A start time
     missing on either side does not rule a process out. */
  var peerSender = function(origin){
    var ix = peerIndex(), pid = origin.verifiedPeerPid, start = origin.verifiedPeerProcStart, e = null;
    var held = typeof pid === 'number' && Object.prototype.hasOwnProperty.call(ix.byPid, pid) ? ix.byPid[pid] : null;
    for (var i = 0; held && i < held.length && !e; i++) {
      if (!held[i].start || start === undefined || start === null || held[i].start === String(start)) e = held[i].entry;
    }
    var name = typeof origin.name === 'string' ? origin.name.replace(/\s+/g, ' ').trim() : '';
    var title = e ? String(e.title || '').replace(TITLE_MARKS, '').replace(/\s+/g, ' ').trim() : '';
    var id = e ? e.sessionId.toLowerCase() : '';
    return {
      title: title || '@' + (name || 'peer'),
      href: e && MENTION_ID.test(e.sessionId) && MENTION_SOURCE.test(e.sourceId) ? mentionHrefOf(e) : '',
      entry: e,
      supervisor: !!id && ix.supervisors.indexOf(id) >= 0,
      color: e && Object.prototype.hasOwnProperty.call(PEER_COLORS, e.color) ? e.color : '',
    };
  };

  /* { peerSup, peer } in `lang`, chosen as the badge's words are (97-supervisor-rows.js supTemplate). */
  var peerWords = function(lang){
    var live = supLive(), all = live.words || {}, ui = String(live.ui || '').toLowerCase(), set = null;
    if (lang === 'zh') set = all[/^zh-(?:tw|hk|mo|hant)/.test(ui) ? 'zh-tw' : 'zh-cn'] || all['zh-cn'];
    var usable = function(s){ return !!s && typeof s.peerSup === 'string' && typeof s.peer === 'string'; };
    if (!usable(set)) set = usable(all.en) ? all.en : PEER_EN;
    return set;
  };
  /* The label's words as generated content: the words before the title on one span, those after it on another. */
  var peerWordsCss = function(lang){
    var t = peerWords(lang), out = '';
    var put = function(kind, words){
      var cut = String(words).split('{0}');
      out += '[data-cce-peer="' + kind + '"] > [data-cce-peer-head] > [data-cce-peer-pre]::before{content:' + supQuote(cut[0]) + ';}'
        + '[data-cce-peer="' + kind + '"] > [data-cce-peer-head] > [data-cce-peer-post]::before{content:' + supQuote(cut.slice(1).join('')) + ';}';
    };
    put('supervisor', t.peerSup);
    put('session', t.peer);
    var line = function(kind, words){
      var cut = String(words).split('{0}');
      out += '[data-cce-peer-line="' + kind + '"] > [data-cce-peer-pre]::before{content:' + supQuote(cut[0]) + ';}'
        + '[data-cce-peer-line="' + kind + '"] > [data-cce-peer-post]::before{content:' + supQuote(cut.slice(1).join('')) + ';}';
    };
    line('supervisor', t.peerSup);
    line('session', t.peer);
    return out;
  };

  /* ── what the page looks like ── */
  var PEER_BAR_GREY = 'var(--vscode-descriptionForeground)';
  var PEER_ROW = '[class*="userMessage_"]:has(> [data-cce-peer-line])';
  var PEER_ROW_OF = function(rest){ return '[class*="userMessage_"]:has(> [data-cce-peer-line' + rest + '])'; };
  var PEER_CSS = [
    '[data-cce-peer]{border-left:3px solid var(--cce-peer-bar, ' + PEER_BAR_GREY + ');background:rgba(128,128,128,.12);margin:4px 0;'
      + 'padding:6px 8px 2px 8px;min-width:0;}',
    'body.vscode-light [data-cce-peer]{background:rgba(0,0,0,.05);}',
    'body.vscode-high-contrast [data-cce-peer],body.vscode-high-contrast-light [data-cce-peer]{background:transparent;}',
    /* The supervisor's purple, as on a message it sent for the user (97-supervisor-rows.js). */
    '[data-cce-peer="supervisor"]{--cce-peer-bar:#c084fc;}',
    'body.vscode-light [data-cce-peer="supervisor"],body.vscode-high-contrast-light [data-cce-peer="supervisor"]{--cce-peer-bar:#7c3aed;}',
    Object.keys(PEER_COLORS).map(function(c){
      return '[data-cce-peer-color="' + c + '"]{--cce-peer-bar:var(--vscode-' + PEER_COLORS[c] + ', ' + PEER_BAR_GREY + ');}';
    }).join(''),
    /* The label keeps clear of the time and actions button Claude Code's new look puts at a message's top right, as the
       badge row does (97-supervisor-rows.js). */
    '[data-cce-peer-head]{color:var(--vscode-descriptionForeground);font-size:.92em;line-height:1.5;overflow-wrap:anywhere;'
      + 'padding-inline-end:calc(var(--cce-stamp-room, var(--stamp-room, 0px)) + var(--button-room, 0px));}',
    /* The title is the name element's generated content, so a new list changes an attribute and nothing else. */
    '[data-cce-peer-head] > [data-cce-peer-name]::before{content:attr(data-cce-peer-title);}',
    '[data-cce-peer-head] > [data-cce-peer-name]{color:var(--vscode-foreground);text-decoration:none;}',
    '[data-cce-peer-head] > [data-cce-peer-name][href]{color:var(--vscode-textLink-foreground);cursor:pointer;}',
    '[data-cce-peer-head] > [data-cce-peer-name][href]:hover{text-decoration:underline;}',
    /* Claude Code's row, below the label: in the text's own colour, and without its "Message from" words, which the
       label replaces. */
    '[data-cce-peer] > details{margin:0 !important;padding:2px 0 4px !important;opacity:1 !important;font-style:normal !important;'
      + 'color:var(--vscode-foreground) !important;}',
    '[data-cce-peer] > details > summary > [class^="label_"]{display:none !important;}',
    /* Claude Code's new look marks the row on the conversation's timeline, 3 pixels from the row's left edge; inside the
       box that mark would sit on the text, and the box's bar takes its place. */
    '[data-cce-peer] > details::before{display:none !important;}',
    /* On a message from Agent Plus, which is one of the user's message rows, these override the blue fill and bar of
       EDGE_CSS in src/webview.js, as 97-supervisor-rows.js does with a supervisor's purple. */
    PEER_ROW + '{border-left:3px solid var(--cce-peer-bar, ' + PEER_BAR_GREY + ') !important;padding-left:8px !important;'
      + 'background:rgba(128,128,128,.12) !important;box-shadow:none !important;}',
    'body.vscode-light ' + PEER_ROW + '{background:rgba(0,0,0,.05) !important;}',
    'body.vscode-high-contrast ' + PEER_ROW + ',body.vscode-high-contrast-light ' + PEER_ROW + '{background:transparent !important;}',
    PEER_ROW_OF('="supervisor"') + '{--cce-peer-bar:#c084fc;}',
    'body.vscode-light ' + PEER_ROW_OF('="supervisor"') + ',body.vscode-high-contrast-light ' + PEER_ROW_OF('="supervisor"') + '{--cce-peer-bar:#7c3aed;}',
    Object.keys(PEER_COLORS).map(function(c){
      return PEER_ROW_OF('][data-cce-peer-color="' + c + '"') + '{--cce-peer-bar:var(--vscode-' + PEER_COLORS[c] + ', ' + PEER_BAR_GREY + ');}';
    }).join(''),
    '[data-cce-peer-line]{display:block;margin:0 0 .4em;}',
  ].join('\n');
  /* Written again only when the language or its words change. */
  var peerCss = null, peerCssText = '', peerCssLang = '', peerCssWords = null;
  var peerStyle = function(lang){
    var words = supLive().words;
    if (peerCss && lang === peerCssLang && words === peerCssWords) return;
    peerCssLang = lang;
    peerCssWords = words;
    var text = PEER_CSS + '\n' + peerWordsCss(lang);
    try {
      if (!peerCss) {
        peerCss = document.createElement('style');
        peerCss.setAttribute('data-cce-peer-style', '1');
        (document.head || document.documentElement).appendChild(peerCss);
      }
      if (text === peerCssText) return;
      peerCss.textContent = text;
      peerCss.setAttribute('data-cce-peer-lang', lang);
      peerCssText = text;
    } catch (e) { /* drawn without the label's words */ }
  };

  /* { message, sourceId, sessionId, key, title, rest } for text that starts with Agent Plus's first line, or null. */
  var msgInfo = function(text){
    if (typeof text !== 'string' || typeof MESSAGE_LINE !== 'object' || !MESSAGE_LINE) return null;
    var got = null;
    try { got = MESSAGE_LINE.messageFrom(text); } catch (e) { got = null; }
    return got ? { message: true, sourceId: got.sourceId, sessionId: got.sessionId, key: got.key, title: got.title, rest: got.body } : null;
  };
  /* peerSender for a message from Agent Plus, by source and session id; `said` is the title its first line gives. Only a
     Claude Code conversation can be one of this conversation's supervisors. */
  var msgSender = function(sourceId, sessionId, said){
    var ix = peerIndex(), id = String(sessionId || '').toLowerCase(), by = mentionByKey(), k = String(sourceId) + '\n' + id;
    var e = typeof sourceId === 'string' && Object.prototype.hasOwnProperty.call(by, k) ? by[k] : null;
    var title = e ? String(e.title || '').replace(TITLE_MARKS, '').replace(/\s+/g, ' ').trim() : '';
    return {
      title: title || String(said || '').trim() || String(sessionId || ''),
      href: e && MENTION_ID.test(e.sessionId) && MENTION_SOURCE.test(e.sourceId) ? mentionHrefOf(e) : '',
      entry: e,
      supervisor: sourceId === 'claude-code' && !!id && ix.supervisors.indexOf(id) >= 0,
      color: e && Object.prototype.hasOwnProperty.call(PEER_COLORS, e.color) ? e.color : '',
    };
  };
  var peerLook = function(who){
    var kind = who.supervisor ? 'supervisor' : 'session';
    if (who.href) mentionKeep(who.href, who.entry);
    return { kind: kind, color: kind === 'session' ? who.color : '', title: who.title, href: who.href };
  };
  /* `h` belongs to the panel that built `row`. A null result leaves that row intact for any other `origin`. Claude Code
     does not redraw the row when the list of conversations arrives, so the box also keeps the pid, start time and
     session name the message gives, for peerSweep below. */
  var peerRow = function(origin, row, h){
    if (!row || typeof h !== 'function' || !peerKind(origin)) return null;
    var look = peerLook(peerSender(origin));
    peerStyle(supLangNow());
    var nameProps = { 'data-cce-peer-name': '', 'data-cce-peer-title': look.title };
    if (look.href) nameProps.href = look.href;
    var head = h('div', { 'data-cce-peer-head': '', children: [h('span', { 'data-cce-peer-pre': '' }, 'pre'),
      h('a', nameProps, 'name'), h('span', { 'data-cce-peer-post': '' }, 'post')] }, 'head');
    var props = { 'data-cce-peer': look.kind, 'data-cce-peer-sname': typeof origin.name === 'string' ? origin.name : '',
      children: [head, row] };
    if (typeof origin.verifiedPeerPid === 'number') props['data-cce-peer-pid'] = String(origin.verifiedPeerPid);
    if (origin.verifiedPeerProcStart !== undefined && origin.verifiedPeerProcStart !== null) props['data-cce-peer-start'] = String(origin.verifiedPeerProcStart);
    if (look.color) props['data-cce-peer-color'] = look.color;
    return h('div', props, row.key === null || row.key === undefined ? undefined : row.key);
  };
  /* The label keeps the key and title of the first line, for peerSweep. */
  var msgHead = function(info, h){
    var look = peerLook(msgSender(info.sourceId, info.sessionId, info.title));
    peerStyle(supLangNow());
    var nameProps = { 'data-cce-peer-name': '', 'data-cce-peer-title': look.title };
    if (look.href) nameProps.href = look.href;
    var props = { 'data-cce-peer-head': '', 'data-cce-peer-line': look.kind, 'data-cce-peer-key': info.key, 'data-cce-peer-said': info.title,
      children: [h('span', { 'data-cce-peer-pre': '' }, 'pre'), h('a', nameProps, 'name'), h('span', { 'data-cce-peer-post': '' }, 'post')] };
    if (look.color) props['data-cce-peer-color'] = look.color;
    return h('div', props, 'peer-head');
  };
  var peerSet = function(el, name, value){
    if (value) { if (el.getAttribute(name) !== value) el.setAttribute(name, value); }
    else if (el.hasAttribute(name)) el.removeAttribute(name);
  };
  var msgRefresh = function(el){
    var key = String(el.getAttribute('data-cce-peer-key') || ''), cut = key.indexOf(':');
    if (cut < 1) return;
    var look = peerLook(msgSender(key.slice(0, cut), key.slice(cut + 1), el.getAttribute('data-cce-peer-said') || ''));
    peerSet(el, 'data-cce-peer-line', look.kind);
    peerSet(el, 'data-cce-peer-color', look.color);
    var name = el.querySelector(':scope > [data-cce-peer-name]');
    if (!name) return;
    peerSet(name, 'data-cce-peer-title', look.title);
    peerSet(name, 'href', look.href);
  };
  var peerRefresh = function(el){
    var pid = Number(el.getAttribute('data-cce-peer-pid'));
    var look = peerLook(peerSender({ verifiedPeerPid: el.hasAttribute('data-cce-peer-pid') && pid > 0 ? pid : undefined,
      verifiedPeerProcStart: el.hasAttribute('data-cce-peer-start') ? el.getAttribute('data-cce-peer-start') : undefined,
      name: el.getAttribute('data-cce-peer-sname') || '' }));
    peerSet(el, 'data-cce-peer', look.kind);
    peerSet(el, 'data-cce-peer-color', look.color);
    var name = el.querySelector(':scope > [data-cce-peer-head] > [data-cce-peer-name]');
    if (!name) return;
    peerSet(name, 'data-cce-peer-title', look.title);
    peerSet(name, 'href', look.href);
  };
  if (typeof window === 'object' && window) {
    window.__ccePeerOwnRow = function(m){
      try { return !!m && m.type === 'user' && !m.parentToolUseId && peerKind(m.origin) !== ''; } catch (e) { return false; }
    };
    window.__ccePeerRow = function(origin, row, h){ try { return peerRow(origin, row, h); } catch (e) { return null; } };
  }
  /* Called by each sweep and by the page's timer (99-sweep.js) once a label has been drawn. A change of language
     rewrites the stylesheet; a new list, or another conversation in this panel, updates the boxes already on the page. */
  var peerSeen = '';
  var peerSweep = function(){
    if (!peerCss) return;
    peerStyle(supLangNow());
    var key = mentionRev + '\n' + mentionSelf();
    if (key === peerSeen) return;
    peerSeen = key;
    var boxes = document.querySelectorAll('[data-cce-peer]');
    for (var i = 0; i < boxes.length; i++) { try { peerRefresh(boxes[i]); } catch (e) { /* left as drawn */ } }
    var heads = document.querySelectorAll('[data-cce-peer-line]');
    for (var j = 0; j < heads.length; j++) { try { msgRefresh(heads[j]); } catch (e) { /* left as drawn */ } }
  };

  /* Claude Code's "Message from" label, and the new look's "Report from" of a helper's report; its notices use
     noticeLabel_ in the same row. A build that renames the class or the row leaves these messages without a time. */
  var PEER_LABEL = 'details > summary > [class^="label_"]';
  /* The message of each label, kept once it has a uuid, as COPY_OF is (99-sweep.js). */
  var PEER_MSG_OF = new WeakMap();
  /* Called by each sweep with the labels on the page: the time and agent tag a supervisor's message gets, on peerRow's
     label where the row is in its box, otherwise in front of Claude Code's. */
  var peerStamps = function(labels){
    for (var i = 0; i < labels.length; i++) {
      var lab = labels[i], m = PEER_MSG_OF.get(lab);
      if (!m) {
        m = ctxOf(lab).message;
        if (!m) continue;
        if (m.uuid) PEER_MSG_OF.set(lab, m);
      }
      var mark = isOff('timestamps') ? '' : fmt(m.timestamp);
      if (!isOff('subAgentTags')) mark += agentTag(agentOf(m));
      var row = lab.parentElement && lab.parentElement.parentElement, box = row && row.parentElement;
      var head = box && box.hasAttribute('data-cce-peer') ? box.firstElementChild : null;
      set(head && head.hasAttribute('data-cce-peer-head') ? head : lab, lead(mark), true);
    }
  };

  if (typeof module === 'object' && module && module.exports) {
    module.exports = { peerKind: peerKind, PEER_EN: PEER_EN, PEER_COLORS: PEER_COLORS, msgInfo: msgInfo };
  }
