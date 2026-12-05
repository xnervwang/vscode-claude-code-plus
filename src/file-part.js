// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * The first or last bytes of a file, as text, for a check that needs only the end a patch puts its mark at. '' when the
 * file cannot be read, which such a check takes as not knowing, so its caller then reads the whole file.
 */
const fs = require('fs');

function part(file, bytes, fromEnd) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const size = fs.fstatSync(fd).size, n = Math.max(0, Math.min(bytes, size));
    const buf = Buffer.alloc(n);
    const got = fs.readSync(fd, buf, 0, n, fromEnd ? size - n : 0);
    return buf.toString('utf8', 0, got);
  } catch (_) {
    return '';
  } finally {
    if (fd !== undefined) { try { fs.closeSync(fd); } catch (_) { /* already closed */ } }
  }
}

const head = (file, bytes) => part(file, bytes, false);
const tail = (file, bytes) => part(file, bytes, true);

module.exports = { head, tail };
