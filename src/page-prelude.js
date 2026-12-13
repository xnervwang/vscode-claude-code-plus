// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

/*
 * src/webview.js puts this file in front of Claude Code's panel bundle. The extension host posts a large message as
 * `parts` (src/page/05-host-message.js), and the panel's listener for those messages takes the parts out of the array
 * as it reads them. The page calls the listeners on its window in the order they were added, capture phase or not, and
 * the panel adds its listener while the bundle loads, before the script appended to the bundle runs. So only a listener
 * added here, ahead of the bundle, sees the parts: it keeps a copy of each event's array in window.__ccpPartsKept,
 * which the appended script reads.
 */
;(function(){try{
  if (window.__ccpPartsKept || typeof WeakMap !== 'function') return;
  var kept = new WeakMap();
  window.__ccpPartsKept = kept;
  window.addEventListener('message', function(ev){
    var d = ev && ev.data;
    if (d && d.type === 'from-extension' && Array.isArray(d.parts) && !kept.has(d)) kept.set(d, d.parts.slice());
  });
}catch(e){}})();
