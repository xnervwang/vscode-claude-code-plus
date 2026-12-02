// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

// Whether Agent Plus, rather than Claude Code, shows the notices of waits (the three notice edits in src/webview.js).
// Fragment of the in-page script - see README.md in this folder.

  /* The panel's HTML carries both answers as they were when the panel was built (src/host.js), which covers a
     permission request that arrives before boot; the extension sends them again whenever they change
     (src/waiting-for.js). The second answer is for a message held for review. Agent Plus takes that notice over only
     when it lists the feature heldMessage. */
  var waitsLeft = window.__cceWaitsQuiet === true, heldLeft = window.__cceHeldQuiet === true;
  window.__cceWaitsAnnounced = function(){ return waitsLeft; };
  window.__cceHeldAnnounced = function(){ return heldLeft; };
  var listenForWaitNotices = function(){
    window.addEventListener('message', function(ev){
      var d = ev && ev.data, m = d && d.type === 'from-extension' ? d.message : null;
      if (!m || m.type !== 'cce_waits_announced' || typeof m.on !== 'boolean') return;
      waitsLeft = m.on;
      heldLeft = m.on && m.held === true;
    });
  };
