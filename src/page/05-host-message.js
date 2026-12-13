// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

// The message an event from Claude Code's extension host carries, whole or in parts.
// Fragment of the in-page script - see README.md in this folder.
  /*
   * The message an event from Claude Code's extension host carries, or null. From Claude Code 2.1.340 its send() posts
   * a message whose JSON reaches 128 KiB as `parts`, byte arrays of the JSON in UTF-8, in place of `message`; a reply's
   * image is one such message. Claude Code's own listener runs before any of this script's and takes the parts out of
   * that array as it reads them, so the copy that src/page-prelude.js keeps for each event, ahead of Claude Code's
   * bundle, is read in its place. Only this extension's messages are read from parts: they begin {"type":"ccp_, and
   * Claude Code's own are left to its page. The parts are joined in order and read once per event, whichever listener
   * asks first. Parts that do not make one whole message, such as some missing or out of order, give null, so nothing
   * is drawn from part of one.
   */
  var PARTS_HEAD = '{"type":"ccp_';
  var partsRead = typeof WeakMap === 'function' ? new WeakMap() : null;
  /* A part as bytes: a Uint8Array as it is, or a view of an ArrayBuffer or of another typed array. */
  var bytesOf = function(p){
    if (!p || typeof p !== 'object' || typeof p.byteLength !== 'number') return null;
    if (p.BYTES_PER_ELEMENT === 1 && typeof p.length === 'number') return p;
    return p.buffer ? new Uint8Array(p.buffer, p.byteOffset || 0, p.byteLength) : new Uint8Array(p);
  };
  var fromParts = function(parts){
    if (!Array.isArray(parts) || !parts.length) return null;
    var bytes = [], total = 0, i;
    for (i = 0; i < parts.length; i++) {
      var b = bytesOf(parts[i]);
      if (!b) return null;
      bytes.push(b);
      total += b.length;
    }
    var first = bytes[0];
    if (first.length < PARTS_HEAD.length) return null;
    for (i = 0; i < PARTS_HEAD.length; i++) if (first[i] !== PARTS_HEAD.charCodeAt(i)) return null;
    var all = first;
    if (bytes.length > 1) {
      all = new Uint8Array(total);
      for (var at = 0, k = 0; k < bytes.length; at += bytes[k].length, k++) all.set(bytes[k], at);
    }
    var m = JSON.parse(new TextDecoder().decode(all));
    return m && typeof m === 'object' && typeof m.type === 'string' && m.type.indexOf('ccp_') === 0 ? m : null;
  };
  var hostMessage = function(ev){
    var d = ev && ev.data;
    if (!d || d.type !== 'from-extension') return null;
    if (d.message) return d.message;
    if (!d.parts) return null;
    if (partsRead && partsRead.has(d)) return partsRead.get(d);
    var m = null;
    var kept = typeof window !== 'undefined' && window && window.__ccpPartsKept;
    try { m = fromParts(kept && typeof kept.get === 'function' && kept.has(d) ? kept.get(d) : d.parts); } catch (e) { m = null; }
    if (partsRead) partsRead.set(d, m);
    return m;
  };
