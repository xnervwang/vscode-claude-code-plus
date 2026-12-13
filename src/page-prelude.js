// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

/*
 * Put in front of Claude Code's panel bundle by src/webview.js, so that it runs before the bundle does. From Claude Code
 * 2.1.340 its extension host posts a message whose JSON reaches 128 KiB as `parts`, and the panel's listener for those
 * messages takes the parts out of the array as it reads them. The page calls the listeners on its window in the order
 * they were added, whether they were added for the capture phase or not, and the panel adds its listener while the
 * bundle loads, before the script appended to the bundle runs. So only a listener added here, ahead of the bundle, sees
 * the parts: it keeps a copy of each event's array in window.__ccpPartsKept, which src/page/05-host-message.js reads.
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
