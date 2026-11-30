// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

// Quiet replies, which the page hides and Claude Code does not mark unread.
// Fragment of the in-page script - see README.md in this folder.

  /* Quiet replies: empty, a single dash, or [[quiet]], what a supervisor writes for a notice that needed nothing from
     the user. 99-sweep.js hides them on the page, and a turn that ends with one is not marked unread (src/webview.js). */
  var QUIET_REPLY = /^\s*(?:[-\u2013\u2014\u00b7\u2022]|\[\[quiet\]\])?\s*$/;
  /* Whether the turn that conversation `s` ran last ended with a quiet reply: the main thread's replies after its last
     user message hold text, all of it quiet, and nothing but thinking besides. The messages are peeked at, not read,
     so that a signal effect asking this is not run again on every message. */
  var QUIET_WALK_MAX = 400;
  window.__cceQuietEnd = function(s){
    var sig = s && s.messages;
    var list = sig && (typeof sig.peek === 'function' ? sig.peek() : sig.value);
    if (!Array.isArray(list)) return false;
    var texts = 0;
    for (var i = list.length - 1, stop = Math.max(0, list.length - QUIET_WALK_MAX); i >= stop; i--) {
      var m = list[i];
      if (!m || agentOf(m)) continue;
      if (m.type === 'user') break;
      if (m.type !== 'assistant' || !Array.isArray(m.content)) continue;
      for (var k = 0; k < m.content.length; k++) {
        var c = m.content[k] && m.content[k].content;
        if (!c) continue;
        if (c.type === 'text') {
          if (!QUIET_REPLY.test(String(c.text || ''))) return false;
          texts++;
        } else if (c.type !== 'thinking' && c.type !== 'redacted_thinking') return false;
      }
    }
    return texts > 0;
  };
