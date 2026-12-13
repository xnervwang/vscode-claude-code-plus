// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

// The message an event from Claude Code's extension host carries, whole or in parts.
// Fragment of the in-page script - see README.md in this folder.
  /*
   * The message an event from Claude Code's extension host carries, or null. From Claude Code 2.1.340 its send() posts
   * a message whose JSON reaches 128 KiB as `parts`, arrays of UTF-8 bytes of JSON, in place of `message`; a reply's
   * image is one such message. Only this extension's messages are read from parts: they begin {"type":"ccp_, and
   * Claude Code's own are left to its page. The parts are joined in order and read once per event, whichever listener
   * asks first. Parts that do not make one whole message, such as some missing or out of order, give null, so nothing
   * is drawn from part of one.
   */
  var PARTS_HEAD = '{"type":"ccp_';
  var partsRead = typeof WeakMap === 'function' ? new WeakMap() : null;
  var fromParts = function(parts){
    if (!Array.isArray(parts) || !parts.length) return null;
    var first = parts[0], total = 0, i;
    if (!first || typeof first.length !== 'number' || first.length < PARTS_HEAD.length) return null;
    for (i = 0; i < PARTS_HEAD.length; i++) if (first[i] !== PARTS_HEAD.charCodeAt(i)) return null;
    for (i = 0; i < parts.length; i++) {
      if (!parts[i] || typeof parts[i].length !== 'number') return null;
      total += parts[i].length;
    }
    var bytes = first;
    if (parts.length > 1) {
      bytes = new Uint8Array(total);
      for (var at = 0, k = 0; k < parts.length; at += parts[k].length, k++) bytes.set(parts[k], at);
    }
    var m = JSON.parse(new TextDecoder().decode(bytes));
    return m && typeof m === 'object' && typeof m.type === 'string' && m.type.indexOf('ccp_') === 0 ? m : null;
  };
  var hostMessage = function(ev){
    var d = ev && ev.data;
    if (!d || d.type !== 'from-extension') return null;
    if (d.message) return d.message;
    if (!d.parts) return null;
    if (partsRead && partsRead.has(d)) return partsRead.get(d);
    var m = null;
    try { m = fromParts(d.parts); } catch (e) { m = null; }
    if (partsRead) partsRead.set(d, m);
    return m;
  };
