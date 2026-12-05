// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

// The effort each reply was sent with.
// Fragment of the in-page script - see README.md in this folder.

  /*
   * The effort each reply was sent with, from the conversation's transcripts.
   *
   * The panel's own effort is the menu's current value, which says nothing about a reply already sent: a setting can
   * pin the effort, a model can lower it, and the menu changes the moment it is clicked. The panel's messages carry no
   * effort at all, so the extension reads the transcripts and writes, per conversation, where the effort changed
   * (src/efforts.js says why it is run starts and not a table). This side walks its replies in order and carries each
   * run forward, owner by owner, since a sub-agent's replies are interleaved with the conversation's and keep runs of
   * their own.
   *
   * A reply past the last one the extension has read gets no effort. Carrying the previous run over it is what would
   * bring the old fault back: the effort that reply used is the one thing not yet known.
   */
  var EFFORT_RUNS = {}, EFFORT_LASTS = {};
  var effortFor = '', effortRev = -1, effortLink = null, effortCarrier = null, effortRaw = null;
  // The uuids of a reply's rows, kept when it is worked out in full, so a settled reply can still move its owner's run.
  var UUIDS_OF = new WeakMap();
  /* The same uuids without their dashes and with a run of one uuid kept once, as a settled reply hands them to
     effortAtHex on every sweep: going over one uuid twice in a row leaves the run as once does. */
  var HEX_OF = new WeakMap();
  var hexRun = function(uuids){
    var out = [];
    for (var i = 0; i < uuids.length; i++) { var h = hexOf(uuids[i]); if (!out.length || out[out.length - 1] !== h) out.push(h); }
    return out;
  };
  // Replies labelled while their effort was unknown, worked out again once it arrives. Weak, so a reply the panel has
  // dropped is not held for the sake of a label.
  var effortPending = new WeakSet();

  var hexOf = function(uuid){ return typeof uuid === 'string' ? uuid.replace(/-/g, '') : ''; };
  var parseEfforts = function(raw){
    var runs = {}, lasts = {}, sections = String(raw || '').split(';');
    for (var i = 0; i < sections.length; i++) {
      var parts = sections[i].split('!');
      if (parts.length !== 2 || !parts[1]) continue;
      lasts[parts[1]] = 1;
      var list = parts[0] ? parts[0].split(',') : [];
      for (var k = 0; k < list.length; k++) {
        var kv = list[k].split('=');
        if (kv.length === 2 && kv[0] && /^[a-z]+$/.test(kv[1])) runs[kv[0]] = kv[1];
      }
    }
    return { runs: runs, lasts: lasts };
  };
  var readEfforts = function(){
    if (!effortCarrier || !effortCarrier.isConnected) {
      effortCarrier = document.createElement('div');
      effortCarrier.id = 'cce-effort';
      effortCarrier.style.display = 'none';
      document.body.appendChild(effortCarrier);
    }
    var raw = '';
    try { raw = String(getComputedStyle(effortCarrier).getPropertyValue('--cce-effort') || '').trim(); } catch (e) {}
    /* The revision moves when any conversation's efforts change, so most loads bring back exactly what this page
       already has. Then there is nothing to relabel, and a sweep would be work for its own sake. */
    if (raw === effortRaw) return;
    effortRaw = raw;
    var got = parseEfforts(raw.replace(/^["']|["']$/g, ''));
    EFFORT_RUNS = got.runs; EFFORT_LASTS = got.lasts;
    // A settled reply is never labelled again, so the ones labelled without an effort are unsettled for one more pass.
    var msgs = document.querySelectorAll(ASSIST);
    for (var i = 0; i < msgs.length; i++) if (effortPending.has(msgs[i])) unsettle(msgs[i]);
    effortPending = new WeakSet();
    schedule();
  };
  /* The efforts stylesheet still loading. It is dropped when the next load starts, as reloadCss does for the live
     stylesheet (05-page-setup.js), and so that an older load finishing late cannot replace a newer one. */
  var effortLoading = null;
  var dropEffortLoad = function(){
    if (!effortLoading) return;
    effortLoading.onload = effortLoading.onerror = null;
    if (effortLoading.parentNode) effortLoading.parentNode.removeChild(effortLoading);
    effortLoading = null;
  };
  var loadEfforts = function(rev){
    var sid = sigValue('sessionId');
    if (!base || typeof sid !== 'string' || !/^[0-9a-f-]{36}$/i.test(sid)) return false;
    if (sid !== effortFor) { EFFORT_RUNS = {}; EFFORT_LASTS = {}; effortRaw = null; }
    effortFor = sid;
    dropEffortLoad();
    var l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = base + EFFORT_PREFIX + sid + '.css?r=' + rev;
    l.onload = function(){
      if (effortLoading === l) effortLoading = null;
      if (effortLink && effortLink !== l) {
        // Each revision is another address, kept by the editor's cache until something deletes it (05-page-setup.js).
        if (effortLink.href !== l.href) forget(effortLink.href);
        if (effortLink.parentNode) effortLink.parentNode.removeChild(effortLink);
      }
      effortLink = l;
      readEfforts();
    };
    // No file yet is the ordinary case for a conversation no window has read: nothing is known, so nothing is shown.
    l.onerror = function(){
      if (effortLoading === l) effortLoading = null;
      if (l.parentNode) l.parentNode.removeChild(l);
    };
    effortLoading = l;
    head.appendChild(l);
    return true;
  };
  /* On a conversation switch, discard the previous conversation's efforts and stylesheet; the new conversation's are
     loaded when the next revisions arrive. */
  var resetEfforts = function(){
    dropEffortLoad();
    if (effortLink) {
      forget(effortLink.href);
      if (effortLink.parentNode) effortLink.parentNode.removeChild(effortLink);
      effortLink = null;
    }
    EFFORT_RUNS = {}; EFFORT_LASTS = {}; effortRaw = null; effortFor = ''; effortRev = -1;
  };
  /* Called with the efforts' revision when the extension sends it (05-page-setup.js); the extension moves it whenever
     any conversation's efforts change. The panel moving to another conversation counts too: that is another file. */
  var effortProbe = function(rev){
    if (isOff('modelName')) return;
    if (rev === effortRev && sigValue('sessionId') === effortFor) return;
    if (loadEfforts(rev)) effortRev = rev;
  };
  /* Run on the page's timer (99-sweep.js). A panel learns its conversation's id after it starts, and can move to another
     in place; the page then asks for the revisions at once, since the poll that would otherwise bring the efforts is
     minutes away (05-page-setup.js). Once per id, so an ask that goes unanswered is not repeated every tick. */
  var effortAskedFor = '';
  var effortsWanted = function(){
    if (isOff('modelName')) return;
    var sid = sigValue('sessionId');
    if (typeof sid !== 'string' || !/^[0-9a-f-]{36}$/i.test(sid) || sid === effortFor || sid === effortAskedFor) return;
    effortAskedFor = sid;
    askNow();
  };
  /* One reply's effort, moving its owner's run along: a run starting at this reply applies to it, and the last reply
     read closes what is known for that owner. */
  var effortAt = function(state, owner, uuid){ return effortAtHex(state, owner, hexOf(uuid)); };
  var effortAtHex = function(state, owner, h){
    var s = state[owner] || (state[owner] = { eff: '', done: false });
    if (!h) return s.done ? '' : s.eff;
    if (!s.done && EFFORT_RUNS[h]) s.eff = EFFORT_RUNS[h];
    var mine = s.done ? '' : s.eff;
    if (EFFORT_LASTS[h]) s.done = true;
    return mine;
  };
  /*
   * The same walk over the conversation's messages in the panel's own list, which holds every reply whether or not it
   * has a row on the page: with Focus view on, the replies Claude Code folds away have none, and the first reply of a
   * run is often one of them, so a walk over the rows carried no effort past it. Kept from one sweep to the next and
   * taken further as the list grows; walked again from the start when the list is another one or the efforts change.
   */
  var effortWalk = null;
  var effortOf = function(uuid){
    var list = sessionRef && sessionRef.messages && sessionRef.messages.value;
    if (!Array.isArray(list) || typeof uuid !== 'string') return undefined;
    var w = effortWalk;
    if (!w || w.raw !== effortRaw || w.n > list.length || (w.n && list[w.n - 1] !== w.last)) {
      w = effortWalk = { raw: effortRaw, n: 0, last: null, state: {}, of: {} };
    }
    for (; w.n < list.length; w.n++) {
      var m = list[w.n];
      if (m && m.type === 'assistant' && typeof m.uuid === 'string') w.of[m.uuid] = effortAt(w.state, agentOf(m) || 'main', m.uuid);
    }
    w.last = list.length ? list[list.length - 1] : null;
    return Object.prototype.hasOwnProperty.call(w.of, uuid) ? w.of[uuid] : undefined;
  };
