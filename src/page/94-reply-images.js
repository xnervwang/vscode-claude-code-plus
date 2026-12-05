// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

// Images in replies.
// Fragment of the in-page script - see README.md in this folder.

  /*
   * Claude Code draws a reply's markdown image only when its address is a data: URL, and its link filter empties data:
   * URLs first, so no image is ever drawn.
   *
   * The panel's content policy loads images from data: URLs only, so a file is read by the extension host and comes back
   * as one (cce_image, src/reply-images.js). A web address is never fetched: if it were drawn on sight, a prompt
   * injection could put one into a reply and carry data out as the reply renders. It is shown as a link, and an agent
   * that wants to show an image from the web downloads it first and links the local file.
   */
  var IMG_DATA = /^data:image\/(?:png|jpeg|jpg|gif|webp|svg\+xml)[;,]/i;
  var IMG_LOCAL = /^(?:file:\/\/|\/|[A-Za-z]:[\\/])/;
  var IMG_WEB = /^https?:\/\//i;
  /*
   * What is kept of the images asked for, in characters of their data: URLs, and at least IMG_MIN_CHARS for each entry,
   * so that notes and errors are bounded too. Over the limit, the images drawn longest ago go first. An image drawn in
   * the latest render pass or the one before it is never taken out, so the images on screen stay in however much room
   * they take: taking one out would ask for it again, and its answer would take out the next.
   */
  var IMG_KEEP_CHARS = 64 * 1024 * 1024, IMG_MIN_CHARS = 1024;
  /* Matplotlib's default figure is 640 by 480 px at 100 dpi, so a chart saved at a higher dpi shrinks to that size with
     its text still readable. */
  var IMG_STYLE = { maxWidth: 'min(100%, 640px)', maxHeight: 'min(480px, 70vh)', width: 'auto', height: 'auto', display: 'block',
    margin: '6px 0', borderRadius: '4px' };
  var IMG_BOX = {
    display: 'block', margin: '6px 0', padding: '8px 10px', fontSize: '0.92em', lineHeight: '1.5', borderRadius: '4px',
    background: 'var(--vscode-textCodeBlock-background, rgba(255,255,255,0.05))',
    border: '1px dashed var(--app-input-border, rgba(128,128,128,0.45))',
  };
  var IMG_DIM = 'var(--app-secondary-foreground, var(--vscode-descriptionForeground, #9aa))';
  var imgFound = {}, imgOrder = [], imgWaiting = {}, imgSeq = 0, imgWired = false;
  /* imgPass counts the render passes: it moves when a render reads a value of the signal that the one before did not.
     Several answers that arrive before the panel renders again are one pass. imgSeenIn holds the pass each image was
     last drawn in. */
  var imgChars = 0, imgPass = 0, imgPassAt = null, imgSeenIn = {};
  /* Each render reads this signal; bumping it when the host answers redraws the image. */
  var imgTick = null;
  var imgRenders = function(){
    if (!imgTick && typeof window.__cceSignal === 'function') imgTick = window.__cceSignal(0);
    var v = imgTick ? imgTick.value : 0;
    if (v !== imgPassAt) { imgPassAt = v; imgPass++; }
    return v;
  };
  var imgRedraw = function(){ if (imgTick) imgTick.value = imgTick.value + 1; };
  /* The switch is read from the stylesheet, which no render is subscribed to, so an image already drawn stayed after it
     was switched off. Each sweep compares the switch with what it was and moves the signal when it changed; every
     render reads the signal, the switched-off text included, so switching back on draws the image again too. */
  var imgSwitch = null;
  var imgFollowSwitch = function(){
    var off = isOff('replyImages');
    if (imgSwitch !== null && off !== imgSwitch) imgRedraw();
    imgSwitch = off;
  };
  var imgSize = function(got){ return Math.max(IMG_MIN_CHARS, got && typeof got.url === 'string' ? got.url.length : 0); };
  var imgDrop = function(src){
    if (!Object.prototype.hasOwnProperty.call(imgFound, src)) return;
    imgChars -= imgSize(imgFound[src]);
    delete imgFound[src];
    delete imgSeenIn[src];
  };
  var imgKeep = function(src, got){
    if (Object.prototype.hasOwnProperty.call(imgFound, src)) imgChars -= imgSize(imgFound[src]);
    else imgOrder.push(src);
    imgFound[src] = got;
    imgChars += imgSize(got);
    if (imgChars <= IMG_KEEP_CHARS) return;
    var out = [];
    for (var i = 0; i < imgOrder.length; i++) {
      var o = imgOrder[i], seen = Object.prototype.hasOwnProperty.call(imgSeenIn, o) ? imgSeenIn[o] : 0;
      if (o !== src && seen < imgPass - 1) out.push({ src: o, seen: seen, at: i });
    }
    out.sort(function(a, b){ return a.seen - b.seen || a.at - b.at; });
    var gone = {};
    for (var k = 0; k < out.length && imgChars > IMG_KEEP_CHARS; k++) { imgDrop(out[k].src); gone[out[k].src] = 1; }
    if (k) imgOrder = imgOrder.filter(function(o){ return !gone[o]; });
  };
  var imgWire = function(){
    if (imgWired) return;
    imgWired = true;
    window.addEventListener('message', function(ev){
      var d = ev && ev.data, m = d && d.type === 'from-extension' ? d.message : null;
      /* When another editor covers the panel's tab, the panel's document stays visible and gets no visibilitychange;
         Claude Code's host sends the panel a visibility_changed request from its onDidChangeViewState instead. */
      if (m && m.type === 'request' && m.request && m.request.type === 'visibility_changed') {
        if (m.request.isVisible === true) imgRetryPending();
        return;
      }
      if (!m || m.type !== 'cce_image' || typeof m.id !== 'string' || !imgWaiting[m.id]) return;
      var src = imgWaiting[m.id];
      for (var w in imgWaiting) if (Object.prototype.hasOwnProperty.call(imgWaiting, w) && imgWaiting[w] === src) delete imgWaiting[w];
      imgKeep(src, m.ok === true && typeof m.dataUrl === 'string' && IMG_DATA.test(m.dataUrl) ? { state: 'ok', url: m.dataUrl }
        : { state: 'error', reason: typeof m.reason === 'string' && m.reason ? m.reason : 'The image could not be read.' });
      imgRedraw();
    });
    try {
      if (typeof document !== 'undefined' && document && typeof document.addEventListener === 'function') {
        document.addEventListener('visibilitychange', function(){ if (document.visibilityState === 'visible') imgRetryPending(); });
      }
    } catch (e) {}
  };
  /* After a reload the panel draws the replies before it knows which conversation they belong to, and the host needs that
     id to send the image back. The image is drawn again every IMG_SID_WAIT ms until the id arrives, up to IMG_SID_TRIES
     times. */
  var IMG_SID_WAIT = 250, IMG_SID_TRIES = 40, imgGaveUp = false;
  /* One timer for all the images waiting, and the waits counted in its rounds rather than in renders: each render of each
     image used to count a try and start a timer of its own, so with several images the ten seconds ran out in less than
     one. */
  var imgSidTimer = 0, imgSidRounds = 0;
  var imgSidWait = function(){
    if (imgSidTimer) return;
    imgSidTimer = setTimeout(function(){ imgSidTimer = 0; imgSidRounds++; imgRedraw(); }, IMG_SID_WAIT) || 1;
  };
  /* A reload also races the host. The page reads its sessionId from the panel's own fiber tree, and can do so before
     Claude Code has registered the restored panel; the host then has no panel to send the image to and drops the
     answer. So an unanswered request is sent again a few times; by then the panel is registered. Each try uses a new
     id and the host keeps no state. A host slower than the wait answers an earlier try after a later one was sent, so
     every try's id is kept until one of them is answered, after the last try has given up too, and that answer is the
     one drawn. */
  var IMG_RETRY_WAIT = 1800, IMG_RETRY_MAX = 7;
  var imgAsk = function(src, tries){
    var sid = sigValue('sessionId');
    if (!sid) {
      if (imgSidRounds < IMG_SID_TRIES) { imgSidWait(); return { state: 'loading' }; }
      imgKeep(src, { state: 'error', reason: 'This panel has no conversation yet.', noSid: true });
      imgGaveUp = true;
      return imgFound[src];
    }
    imgSidRounds = 0;
    imgWire();
    var id = 'img' + (++imgSeq);
    imgWaiting[id] = src;
    imgKeep(src, { state: 'loading' });
    var n = tries || 0;
    try {
      acquireVsCodeApi().postMessage({ type: 'cce_image', id: id, src: src, sessionId: sid });
      setTimeout(function(){
        if (imgWaiting[id] !== src) return;
        if (n + 1 >= IMG_RETRY_MAX) { imgKeep(src, { state: 'error', reason: 'The image did not load. Reopen the conversation to show it.' }); imgRedraw(); return; }
        imgAsk(src, n + 1);
      }, IMG_RETRY_WAIT);
    }
    catch (e) { delete imgWaiting[id]; imgKeep(src, { state: 'error', reason: 'The extension could not be asked for it.' }); }
    return imgFound[src];
  };
  /* On a slow machine the id can arrive after those tries; an image given up on for want of it is asked for again on
     the first sweep that finds the id. */
  var imgFollowSession = function(){
    if (!imgGaveUp || !sigValue('sessionId')) return;
    imgGaveUp = false;
    imgSidRounds = 0;
    for (var i = imgOrder.length - 1; i >= 0; i--) {
      var src = imgOrder[i], got = imgFound[src];
      if (got && got.noSid) { imgDrop(src); imgOrder.splice(i, 1); }
    }
    imgRedraw();
  };
  /* When the panel comes back into view, as its document or as its tab, the page asks again for every image still
     loading or in error, with its count of tries reset, since its answer may have been lost while the panel was hidden
     and a file missing then may be there now. Clearing the waiting ids also stops the retries still pending. */
  var imgRetryPending = function(){
    var changed = false;
    for (var i = imgOrder.length - 1; i >= 0; i--) {
      var src = imgOrder[i], got = imgFound[src];
      if (got && (got.state === 'loading' || got.state === 'error')) { imgDrop(src); imgOrder.splice(i, 1); changed = true; }
    }
    imgSidRounds = 0;
    for (var id in imgWaiting) if (Object.prototype.hasOwnProperty.call(imgWaiting, id)) delete imgWaiting[id];
    if (changed) imgRedraw();
  };
  window.__cceImagesRetry = imgRetryPending;
  /* Clicking a scaled-down image shows it over the conversation, as large as the panel allows, until another click or
     Escape. That Escape never reaches the panel, where it would stop the running turn. */
  var IMG_VIEW = null;
  var imgShrunk = function(img){
    return !!img && img.naturalWidth > 0 && (img.naturalWidth > img.clientWidth + 1 || img.naturalHeight > img.clientHeight + 1);
  };
  var imgClose = function(){ if (IMG_VIEW) IMG_VIEW.style.display = 'none'; };
  var imgOpen = function(src, alt){
    if (!IMG_VIEW) {
      IMG_VIEW = document.createElement('div');
      IMG_VIEW.id = 'cce-img-view';
      IMG_VIEW.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;z-index:2147483000;display:none;align-items:center;'
        + 'justify-content:center;background:rgba(0,0,0,0.78);cursor:zoom-out;';
      var shown = document.createElement('img');
      shown.style.cssText = 'max-width:calc(100vw - 32px);max-height:calc(100vh - 32px);object-fit:contain;border-radius:4px;';
      IMG_VIEW.appendChild(shown);
      IMG_VIEW.addEventListener('click', imgClose);
      window.addEventListener('keydown', function(ev){
        if (!IMG_VIEW || IMG_VIEW.style.display === 'none' || ev.key !== 'Escape') return;
        ev.preventDefault();
        ev.stopImmediatePropagation();
        imgClose();
      }, true);
      document.body.appendChild(IMG_VIEW);
    }
    IMG_VIEW.firstChild.src = src;
    IMG_VIEW.firstChild.alt = alt || '';
    IMG_VIEW.style.display = 'flex';
  };
  var imgDrawn = function(h, src, label, title){
    return h('img', { src: src, alt: label, title: title, style: IMG_STYLE,
      onMouseEnter: function(ev){ try { var t = ev.currentTarget; t.style.cursor = imgShrunk(t) ? 'zoom-in' : ''; } catch (e) {} },
      onClick: function(ev){
        try {
          var t = ev.currentTarget;
          if (!imgShrunk(t)) return;
          ev.preventDefault();
          ev.stopPropagation();
          imgOpen(t.currentSrc || t.src, t.alt);
        } catch (e) {}
      } });
  };
  var imgNote = function(h, src, text){
    return h('span', { style: IMG_BOX, title: src, children: [
      h('span', { style: { display: 'block' }, children: [text] }),
      h('span', { style: { display: 'block', color: IMG_DIM, wordBreak: 'break-all', fontFamily: 'var(--vscode-editor-font-family, monospace)' },
        children: [src] }),
    ] });
  };

  /* Switched off, an image shows as its alt text and path, so that what the reply pointed to is not lost behind Claude
     Code's "[Image]". They sit in the box a note about an image uses, apart from the text. */
  var imgText = function(h, src, alt){
    var path = IMG_DATA.test(src) ? '' : src;
    return h('span', { style: IMG_BOX, title: path, children: [
      h('span', { style: { display: 'block' }, children: [alt || 'Image'] }),
      path ? h('span', { style: { display: 'block', color: IMG_DIM, wordBreak: 'break-all', fontFamily: 'var(--vscode-editor-font-family, monospace)' },
        children: [path] }) : null] });
  };

  // Asked by the link filter whether to keep an image address it would otherwise empty. Web addresses it keeps itself.
  window.__cceImageSrc = function(src){
    try { return typeof src === 'string' && (IMG_DATA.test(src) || IMG_LOCAL.test(src)); }
    catch (e) { return false; }
  };
  // Called for each markdown image in a reply. Returns the element to draw, or null to leave the image to Claude Code.
  window.__cceImage = function(h, src, alt){
    try {
      if (typeof h !== 'function' || typeof src !== 'string' || !src) return null;
      var label = typeof alt === 'string' ? alt : '';
      if (IMG_WEB.test(src)) return h('a', { href: src, title: src, children: [label || src] });
      imgRenders();
      if (isOff('replyImages')) return IMG_DATA.test(src) || IMG_LOCAL.test(src) ? imgText(h, src, label) : null;
      if (IMG_DATA.test(src)) return imgDrawn(h, src, label, void 0);
      if (!IMG_LOCAL.test(src)) return null;
      imgSeenIn[src] = imgPass;
      var got = imgFound[src];
      if (!got) got = imgAsk(src);
      if (got.state === 'ok') return imgDrawn(h, got.url, label, label || src);
      return imgNote(h, src, got.state === 'loading' ? 'Loading the image…' : got.reason);
    } catch (e) { return null; }
  };
