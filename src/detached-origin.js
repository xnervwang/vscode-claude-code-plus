// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Tells whether a detached job is the conversation's own work. The process scan (src/detached.js) counts a program that
 * leads its own session and carries the conversation's id, and that also catches programs a tool or hook started on the
 * way: a server that a tool starts the first time it needs one and then shares with every later caller, which never
 * ends and belongs to no conversation. Such a program carries the id of whichever conversation happened to start it.
 *
 * A program that leads its session, other than a shell or `timeout`, is the conversation's when one of its Bash
 * commands from the half hour before the job started names it (namedBy), and never when one of its arguments starts
 * with "__", which command-line tools use for subcommands of their own that no user types.
 *
 * Naming is read loosely, as the program's name anywhere in the command, since a command often starts work through a
 * script or a build that names it in some other way. Two things do not count. One is the text of a document the
 * command writes with a here-document, such as notes or a report: a conversation can write about a program it never
 * ran. A tool the conversation runs can start a program of its own that carries the conversation's id, as Toolbox's
 * launchers start an uploader of usage data with setsid when they exit, and a conversation writing about that uploader
 * did not start it. The other is an empty command line, which is all that is left to read of a process that has
 * started to exit (src/detached.js).
 *
 * Each job is judged once, the first time it is seen with a transcript to judge by; the windows share the verdict
 * (src/background.js), so a long job's end notice does not depend on the command that started it still being near the
 * end of the transcript.
 */
const fs = require('fs');
const path = require('path');
const { SNAPSHOT } = require('./detached');

/* Launchers and interpreters: the program they run is the word after them. */
const LAUNCHERS = new Set(['bash', 'sh', 'dash', 'zsh', 'ksh', 'timeout', 'nohup', 'setsid', 'env', 'nice', 'stdbuf',
  'python', 'python3', 'node', 'perl', 'ruby']);
/* The command that detaches a job runs at most this long before the job starts. */
const RAN_BEFORE_MS = 30 * 60000;
const RAN_SLACK_MS = 5000;
/* How much of a transcript's end is read when the job's start time is not known. */
const RAN_BYTES = 2 * 1024 * 1024;
/* A transcript is read back from its end a chunk at a time, and no further than this; a job whose start lies further
   back still counts. */
const CHUNK_BYTES = 1024 * 1024;
const MAX_BYTES = 128 * 1024 * 1024;
const TIME = /"timestamp":"([^"]+)"/;

/* The names of the program a command runs, without the launchers in front of it; empty when it names only launchers. */
function programNames(command) {
  const words = String(command).split(/\s+/).filter((w) => w && !w.startsWith('-') && !/^\d+[smhd]?$/.test(w));
  const names = [];
  for (const w of words.slice(0, 4)) {
    const base = path.basename(w);
    if (base.length > 1) names.push(base);
    if (!LAUNCHERS.has(base)) break;
  }
  return names.filter((n) => !LAUNCHERS.has(n));
}

/*
 * A line that starts a here-document `cat` or `tee` writes to a document file: notes, a report, data. A script it
 * writes keeps its text, since the conversation may run it next, and so does one the line pipes into another program,
 * which may be a shell that runs it. `<<<` is a here-string, which has no body to leave out.
 */
const HEREDOC = /(?<!<)<<(?!<)-?\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\1/;
const WRITER = /^[\s({]*(?:\S*\/)?(?:cat|tee)\b/;
const DOCUMENT = /(?:>>?\s*|\btee\s+(?:-a\s+)?)(['"]?)[^\s'"|;&<>]+\.(?:md|markdown|txt|rst|adoc|json|jsonl|ya?ml|toml|csv|tsv|html?|xml|log)\1(?=[\s;|&)<>]|$)/i;
const PIPE = /(?:^|[^|])\|(?!\|)/;

/* Command text `command` without the bodies of the here-documents it writes to document files. */
function withoutDocuments(command) {
  const s = String(command);
  if (s.indexOf('<<') === -1) return s;
  const lines = s.split('\n'), kept = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    kept.push(line);
    const h = HEREDOC.exec(line);
    if (!h || !WRITER.test(line) || !DOCUMENT.test(line) || PIPE.test(line)) continue;
    const tabs = /<<-/.test(h[0]);
    let j = i + 1;
    while (j < lines.length && (tabs ? lines[j].replace(/^\t+/, '') : lines[j]) !== h[2]) j++;
    i = j;
  }
  return kept.join('\n');
}

function lineNames(line, names) {
  if (line.indexOf('"tool_use"') === -1) return false;
  let r;
  try { r = JSON.parse(line); } catch (_) { return false; }
  const content = r && r.message && Array.isArray(r.message.content) ? r.message.content : [];
  for (const b of content) {
    const c = b && b.type === 'tool_use' && b.input && typeof b.input.command === 'string' ? b.input.command : '';
    if (!c || !names.some((n) => c.includes(n))) continue;
    const text = withoutDocuments(c);
    if (names.some((n) => text.includes(n))) return true;
  }
  return false;
}

/*
 * Whether one of the conversation's Bash commands from half an hour before `startedAt` to 5 seconds after it
 * (RAN_BEFORE_MS, RAN_SLACK_MS) names the program `command` runs. Read back from the end of transcript `file` until a
 * line older than that, or MAX_BYTES. Without a start time, any command in the last RAN_BYTES counts. True for a
 * command that names only launchers, and where it cannot be told: a transcript that cannot be read, or MAX_BYTES read
 * without an answer. False when there is no transcript, since then no command can have named the program, and for an
 * empty command line, which names no program. True for a Bash tool shell, which runs one of the conversation's
 * commands itself.
 */
function namedBy(file, command, startedAt = 0, { maxBytes = MAX_BYTES, chunkBytes = CHUNK_BYTES } = {}) {
  if (!String(command || '').trim()) return false;
  if (SNAPSHOT.test(command)) return true;
  const names = programNames(command);
  if (!names.length) return true;
  if (!file) return false;
  const from = startedAt > 0 ? startedAt - RAN_BEFORE_MS : 0, to = startedAt > 0 ? startedAt + RAN_SLACK_MS : Infinity;
  const limit = startedAt > 0 ? maxBytes : RAN_BYTES;
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    let pos = fs.fstatSync(fd).size, read = 0, carry = Buffer.alloc(0);
    while (pos > 0) {
      if (read >= limit) return startedAt > 0;
      const n = Math.min(chunkBytes, pos, limit - read);
      const buf = Buffer.alloc(n);
      const got = fs.readSync(fd, buf, 0, n, pos - n);
      pos -= n; read += n;
      const all = Buffer.concat([buf.subarray(0, got), carry]);
      let cut = 0;
      if (pos > 0) {
        // The first line may have begun in the chunk before: keep it for the next read.
        cut = all.indexOf(10) + 1;
        if (cut === 0) { carry = all; continue; }
        carry = all.subarray(0, cut);
      }
      const lines = all.subarray(cut).toString('utf8').split('\n');
      let older = false;
      for (let i = lines.length - 1; i >= 0; i--) {
        const line = lines[i];
        if (!line) continue;
        const t = TIME.exec(line), at = t ? Date.parse(t[1]) : NaN;
        if (isFinite(at) && at < from) { older = true; continue; }
        if (isFinite(at) && at > to) continue;
        if (lineNames(line, names)) return true;
      }
      if (older) return false;
    }
    return false;
  } catch (e) { return !(e && e.code === 'ENOENT'); } finally { if (fd !== undefined) try { fs.closeSync(fd); } catch (_) { /* closed */ } }
}

/* Whether a program's arguments include one of the "__" subcommands command-line tools keep for themselves. */
const internal = (command) => String(command).split(/\s+/).slice(1).some((w) => /^__[A-Za-z0-9]/.test(w));

/*
 * The verdict on job `j` of the process scan: { own, ran }, `own` false for a program that leads its own session but is
 * not the conversation's work, `ran` whether the conversation's commands name it (for the job's end notice). A shell
 * or `timeout` is always the conversation's. Null when the conversation has no transcript to judge by yet.
 */
function judge(j, file, opts) {
  if (!file) return null;
  const ran = namedBy(file, j.command, j.startedAt || 0, opts);
  return { own: j.kind !== 'leader' || (ran && !internal(j.command)), ran };
}

const keyOf = (j) => `${j.session}:${j.pid}:${j.start}`;

module.exports = { namedBy, programNames, lineNames, withoutDocuments, internal, judge, keyOf, LAUNCHERS, RAN_BEFORE_MS, RAN_SLACK_MS,
  RAN_BYTES, CHUNK_BYTES, MAX_BYTES };
