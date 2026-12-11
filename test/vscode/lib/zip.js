// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Builds a zip archive in memory for the stand-in packages that lib/fake-gallery.js serves to the window test. Each
 * entry is deflated, or stored when `store` is set, and has its local header; the central directory and its end record
 * come after the entries.
 */
const zlib = require('zlib');

function zip(entries) {
  const locals = [], centrals = [];
  let at = 0;
  for (const { name, data: text, store } of entries) {
    const raw = Buffer.isBuffer(text) ? text : Buffer.from(String(text));
    const data = store ? raw : zlib.deflateRawSync(raw), n = Buffer.from(name);
    const crc = typeof zlib.crc32 === 'function' ? zlib.crc32(raw) >>> 0 : 0;
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(store ? 0 : 8, 8); lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(n.length, 26);
    locals.push(lh, n, data);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(store ? 0 : 8, 10);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(n.length, 28);
    ch.writeUInt32LE(at, 42);
    centrals.push(ch, n);
    at += 30 + n.length + data.length;
  }
  const cd = Buffer.concat(centrals), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...locals, cd, end]);
}

module.exports = { zip };
