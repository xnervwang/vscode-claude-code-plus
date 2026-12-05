// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

// Links in replies: another conversation's title or session id becomes a link that opens it.
// Fragment of the in-page script - see README.md in this folder.

  /*
   * The extension sends the conversations it knows of, from every agent Agent Plus lists (cce_conversations, src/
   * conversation-links.js). Claude Code renders a reply's markdown through react-markdown, and the panel's own rehype
   * plugins get one more here (the edit "conversation links in replies", src/webview.js): it puts a link where the tree
   * names a conversation (agentPlusKit.linkMentionsTree), so the link is drawn by Claude Code's own link component and
   * nothing is written into the panel's nodes. The link's address is the supervisor's form with the agent's id after it;
   * a click on it is caught in 93-steward-links.js. A reply's blocks are kept from one render to the next, so when the
   * data the links depend on, this panel's conversation or the switch changes, a signal the reply reads
   * (__cceMentionsRev) is bumped and each of its blocks is rendered again.
   */
  var MENTION_HREF = 'vscode://xnervwang.claude-code-plus/open?session=';
  var MENTION_ID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
  var MENTION_SOURCE = /^[\w.-]{1,80}$/;
  var mentionKnown = [], mentionRev = 0, mentionTick = null, mentionIx = null, mentionIxKey = '', mentionSeen = '';
  var mentionByHref = {}, mentionHrefs = [], mentionWired = false, mentionAsked = 0;
  /* mentionRev moves with every list the extension sends, and the list also changes when only a process, a colour or a
     supervisor does, none of which a link shows. mentionLinkRev moves only when mentionLinkSig, the part of the list
     that links depend on, changes, and only that redraws the replies. */
  var mentionLinkSig = null, mentionLinkRev = 0;
  var mentionRenders = function(){
    if (!mentionTick && typeof window.__cceSignal === 'function') mentionTick = window.__cceSignal(0);
    return mentionTick ? mentionTick.value : 0;
  };
  var mentionRedraw = function(){ if (mentionTick) mentionTick.value = mentionTick.value + 1; };
  var mentionSelf = function(){ var s = sigValue('sessionId'); return typeof s === 'string' ? s : ''; };
  var mentionHrefOf = function(r){ return MENTION_HREF + r.sessionId.toLowerCase() + '&source=' + encodeURIComponent(r.sourceId); };
  var mentionIndexNow = function(){
    var self = mentionSelf(), key = mentionLinkRev + '\n' + self;
    if (key !== mentionIxKey) { mentionIx = agentPlusKit.mentionIndex(mentionKnown, { sourceId: 'claude-code', sessionId: self }); mentionIxKey = key; }
    return mentionIx;
  };
  /* The parts of the list that the links in a reply depend on: each conversation's agent, session id and title, and,
     among several with one title, the one active most recently, since that is the one linked
     (agentPlusKit.mentionIndex). */
  var mentionSigOf = function(list){
    var parts = [], best = {}, twice = {};
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (!e || typeof e.sessionId !== 'string') continue;
      parts.push(String(e.sourceId || '') + '\u0001' + e.sessionId + '\u0001' + String(e.title == null ? '' : e.title));
      var t = agentPlusKit.withoutMarks(e.title).replace(/\s+/g, ' ').trim();
      if (!t) continue;
      if (!Object.prototype.hasOwnProperty.call(best, t)) { best[t] = e; continue; }
      twice[t] = 1;
      if ((+e.lastActiveAt || 0) > (+best[t].lastActiveAt || 0)) best[t] = e;
    }
    for (var k in twice) parts.push('\u0003' + k + '\u0001' + best[k].sourceId + '\u0001' + best[k].sessionId);
    return parts.join('\u0002');
  };
  /* The list's entries keyed by agent and lower-case session id, keeping the first entry for each key; rebuilt with
     each list. */
  var mentionBy = null, mentionByRev = -1;
  var mentionByKey = function(){
    if (mentionBy && mentionByRev === mentionRev) return mentionBy;
    mentionBy = {};
    for (var i = 0; i < mentionKnown.length; i++) {
      var e = mentionKnown[i];
      if (!e || typeof e.sessionId !== 'string' || typeof e.sourceId !== 'string') continue;
      var k = e.sourceId + '\n' + e.sessionId.toLowerCase();
      if (!Object.prototype.hasOwnProperty.call(mentionBy, k)) mentionBy[k] = e;
    }
    mentionByRev = mentionRev;
    return mentionBy;
  };
  /* Conversation `r` kept by the address of a link to it, for the link's hover label; the latest 500. */
  var mentionKeep = function(href, r){
    if (!Object.prototype.hasOwnProperty.call(mentionByHref, href)) {
      mentionHrefs.push(href);
      while (mentionHrefs.length > 500) delete mentionByHref[mentionHrefs.shift()];
    }
    mentionByHref[href] = r;
  };
  /* The link for range `r`; a session id that is not a UUID cannot pass the panel's link check, so it is not
     linked. */
  var mentionMake = function(r, text){
    if (!MENTION_ID.test(r.sessionId) || !MENTION_SOURCE.test(r.sourceId)) return null;
    var href = mentionHrefOf(r);
    mentionKeep(href, r);
    return { type: 'element', tagName: 'a', properties: { href: href }, children: [{ type: 'text', value: text }] };
  };
  var mentionPlugin = function(){
    return function(tree){
      try { agentPlusKit.linkMentionsTree(tree, mentionIndexNow(), mentionMake); } catch (e) { /* the reply as Claude Code draws it */ }
    };
  };

  // Called by each block of a reply for its rehype plugins; nothing is added where Claude Code renders links as plain
  // text (`links` is 'text').
  window.__cceMentionPlugins = function(plugins, links){
    try {
      if (links === 'text' || isOff('conversationLinks') || !mentionKnown.length) return plugins;
      return (Array.isArray(plugins) ? plugins : []).concat([mentionPlugin]);
    } catch (e) { return plugins; }
  };
  window.__cceMentionsRev = function(){
    try { return mentionRenders(); } catch (e) { return 0; }
  };

  /* On each sweep, compares this panel's conversation and the switch with what the blocks were last drawn with. */
  var mentionsFollow = function(){
    var seen = (isOff('conversationLinks') ? 'off' : 'on') + '\n' + mentionSelf();
    if (seen !== mentionSeen) { if (mentionSeen) mentionRedraw(); mentionSeen = seen; }
  };

  /* `r` with the agent's name and the times it was last active as the latest list has them: a link is drawn from the list
     its reply was last rendered with, which a new list does not redraw when no link changes. */
  var mentionFresh = function(r){
    var by = mentionByKey();
    var now = function(c){
      var k = c && typeof c.sessionId === 'string' ? String(c.sourceId) + '\n' + c.sessionId.toLowerCase() : '';
      var e = k && Object.prototype.hasOwnProperty.call(by, k) ? by[k] : null;
      if (!e) return c;
      var o = {};
      for (var k in c) if (Object.prototype.hasOwnProperty.call(c, k)) o[k] = c[k];
      o.label = String(e.label || '');
      o.lastActiveAt = +e.lastActiveAt || 0;
      return o;
    };
    var out = now(r);
    if (Array.isArray(r.others) && r.others.length) {
      if (out === r) { out = {}; for (var k in r) if (Object.prototype.hasOwnProperty.call(r, k)) out[k] = r[k]; }
      out.others = r.others.map(now).sort(function(a, b){ return b.lastActiveAt - a.lastActiveAt; });
    }
    return out;
  };
  var mentionTip = function(a){
    var r = a && Object.prototype.hasOwnProperty.call(mentionByHref, a.getAttribute('href') || '') ? mentionByHref[a.getAttribute('href')] : null;
    return r ? agentPlusKit.mentionTip(mentionFresh(r)) : '';
  };
  var mentionLink = function(t){
    var a = t && t.closest ? t.closest('a[href^="' + MENTION_HREF + '"]') : null;
    return a && /[?&]source=/.test(a.getAttribute('href') || '') ? a : null;
  };
  var wireConversationLinks = function(){
    if (mentionWired) return;
    mentionWired = true;
    window.addEventListener('message', function(ev){
      var d = ev && ev.data, m = d && d.type === 'from-extension' ? d.message : null;
      if (!m || m.type !== 'cce_conversations' || !Array.isArray(m.list)) return;
      var rev = typeof m.rev === 'number' ? m.rev : 0;
      if (rev && rev === mentionRev) return;
      mentionKnown = m.list;
      mentionRev = rev || mentionRev + 1;
      var sig = mentionSigOf(m.list);
      if (sig === mentionLinkSig) return;
      mentionLinkSig = sig;
      mentionLinkRev++;
      mentionRedraw();
    });
    document.addEventListener('mouseover', function(ev){
      var a = mentionLink(ev.target);
      if (!a) return;
      var text = mentionTip(a);
      if (text) showLabel(a, text);
    });
    document.addEventListener('mouseout', function(ev){
      var a = mentionLink(ev.target);
      if (a && !(ev.relatedTarget && a.contains && a.contains(ev.relatedTarget))) hideLabel();
    });
  };
  /* The list is sent when it changes; a panel that opens later asks for the current one, once a second until it has
     it, at most five times. */
  var askConversations = function(){
    if (mentionRev || mentionAsked >= 5 || isOff('conversationLinks')) return;
    var now = Date.now();
    if (askConversations.at && now - askConversations.at < 1000) return;
    askConversations.at = now;
    mentionAsked++;
    try { acquireVsCodeApi().postMessage({ type: 'cce_conversations_ask' }); } catch (e) { /* asked again next sweep */ }
  };
