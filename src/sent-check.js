// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Checks a conversation's transcript for a message typed into its panel.
 *
 * The panel script judges a send by the message input emptying, and Claude Code can put the text back into the input
 * after sending it (src/page/91-answer.js). The panel then reports the message as not sent, and sending it again would
 * send it twice.
 */
const fs = require('fs');
const { backLines } = require('./claude-files');

const TAIL_BYTES = 512 * 1024;
/* How long to keep looking: Claude Code writes the message within a fraction of a second of sending it. */
const WAITS_MS = [300, 600, 900, 1200];

const squash = (s) => String(s || '').replace(/[\s\u200b]+/g, '');
const textOf = (c) => (typeof c === 'string' ? c
  : Array.isArray(c) ? c.filter((p) => p && p.type === 'text').map((p) => String(p.text || '')).join('\n') : '');

/* What one transcript line says for seen(): 'sent', 'queued' or ''. `want` is the text squashed. */
function entry(line, want, since) {
  let d;
  try { d = JSON.parse(line); } catch (_) { return ''; }
  if (!d || !(Date.parse(d.timestamp) >= since)) return '';
  if (d.type === 'user' && !d.isMeta && d.message && squash(textOf(d.message.content)) === want) return 'sent';
  if (d.type === 'attachment' && d.attachment && d.attachment.type === 'queued_command'
    && squash(textOf(d.attachment.prompt)) === want) return 'sent';
  if (d.type === 'queue-operation' && d.operation === 'enqueue') return 'queued';
  return '';
}

/*
 * 'sent' when an entry written at or after `since` carries `text` as a user message, or as a message queued while a
 * turn ran; 'queued' when only a queue entry was written then, because a queued message reaches the transcript only
 * once the turn takes it; '' otherwise.
 */
function seen(lines, text, since) {
  const want = squash(text);
  if (!want) return '';
  let queued = false;
  for (const line of lines) {
    const k = entry(line, want, since);
    if (k === 'sent') return 'sent';
    if (k === 'queued') queued = true;
  }
  return queued ? 'queued' : '';
}

/* Only these lines can say anything to seen(). */
const SEEN_WORDS = ['"user"', 'queued_command', '"queue-operation"'];

/* seen() on tail(file), read from the end of the file and stopping at the first message that was sent. */
function seenIn(file, text, since) {
  const want = squash(text);
  if (!want) return '';
  let got = '';
  backLines(file, (line) => {
    if (!SEEN_WORDS.some((w) => line.includes(w))) return false;
    const k = entry(line.toString('utf8'), want, since);
    if (k === 'queued') got = k;
    if (k !== 'sent') return false;
    got = k;
    return true;
  }, { bytes: TAIL_BYTES });
  return got;
}

/* Reads the complete lines in the last TAIL_BYTES of a file, or none if the file cannot be read. */
function tail(file, bytes = TAIL_BYTES) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const size = fs.fstatSync(fd).size;
    const start = Math.max(0, size - bytes);
    const buf = Buffer.alloc(size - start);
    fs.readSync(fd, buf, 0, buf.length, start);
    const lines = buf.toString('utf8').split('\n');
    if (start > 0) lines.shift();
    return lines.filter(Boolean);
  } catch (_) {
    return [];
  } finally {
    if (fd !== undefined) { try { fs.closeSync(fd); } catch (_) { /* closed */ } }
  }
}

/*
 * The lines tail(file, bytes) gives, last first, handed one at a time to `visit` until it returns something other than
 * undefined, which is returned; undefined when no line gives anything. The file is read backwards in CHUNK_BYTES, so
 * a line found near the end costs only the chunks that hold it.
 */
const CHUNK_BYTES = 64 * 1024;
function lastOf(file, visit, bytes = TAIL_BYTES, chunk = CHUNK_BYTES) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const size = fs.fstatSync(fd).size, start = Math.max(0, size - bytes);
    let end = size, rest = Buffer.alloc(0);
    while (end > start) {
      const from = Math.max(start, end - chunk), buf = Buffer.alloc(end - from);
      fs.readSync(fd, buf, 0, buf.length, from);
      const all = rest.length ? Buffer.concat([buf, rest]) : buf;
      end = from;
      let stop = all.length;
      for (let i = all.lastIndexOf(10, stop - 1); i >= 0; i = stop > 0 ? all.lastIndexOf(10, stop - 1) : -1) {
        if (stop > i + 1) {
          const got = visit(all.toString('utf8', i + 1, stop));
          if (got !== undefined) return got;
        }
        stop = i;
      }
      rest = all.subarray(0, stop);
    }
    // The first line read is whole only when the read began at the start of the file.
    if (start === 0 && rest.length) return visit(rest.toString('utf8'));
    return undefined;
  } catch (_) {
    return undefined;
  } finally {
    if (fd !== undefined) { try { fs.closeSync(fd); } catch (_) { /* closed */ } }
  }
}

/* Runs seen() on the transcript, and again after each wait, until it returns 'sent'. */
async function sentSince(file, text, since, { waits = WAITS_MS, sleep } = {}) {
  const pause = sleep || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  let got = file ? seenIn(file, text, since) : '';
  for (const ms of waits) {
    if (got === 'sent' || !file) break;
    await pause(ms);
    got = seenIn(file, text, since);
  }
  return got;
}

module.exports = { seen, seenIn, tail, lastOf, sentSince, TAIL_BYTES, WAITS_MS };
