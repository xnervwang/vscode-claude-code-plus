// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * The work plan's part of the context, shown on hovering the context meter (src/page/55-context-detail.js): how often
 * the plan was put in front of Claude since the conversation's last compaction, and their total length in characters.
 * Read from the end of the conversation's own transcript.
 *
 * An injection is an attachment record of type hook_additional_context for UserPromptSubmit whose text starts with the
 * plan's opening words. The time-zone hook writes the same kind of record; the opening words tell them apart.
 * Claude Code saves an output over 10,000 characters to a file and gives the model a <persisted-output> preview
 * instead; that preview is what is counted. The current context is the input, cache-read and cache-creation tokens of the
 * latest main-thread reply, as in the shared hooks (usage_of in plan_agent.py).
 */
const fs = require('fs');

const MARK = "This conversation's work plan";
const PERSISTED = '<persisted-output>';
const MAX_BYTES = 64 << 20;
const CHUNK = 1 << 20;

const COMPACT = Buffer.from('"compact_boundary"'), USAGE = Buffer.from('"usage"'), HOOK = Buffer.from('"hook_additional_context"');
const injected = (s) => typeof s === 'string' && (s.startsWith(MARK) || (s.startsWith(PERSISTED) && s.includes('\n' + MARK)));

/* The context size a main-thread reply's usage reports, or 0 for any other row. */
const contextOf = (r) => {
  const u = r && r.type === 'assistant' && !r.isSidechain && r.message && r.message.usage;
  return u ? (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0) : 0;
};
/* Counts the plan injections of one hook record into `out`; a record already in `seen` is skipped. */
const countIn = (r, out, seen) => {
  const a = r.type === 'attachment' ? r.attachment : null;
  if (!(a && a.type === 'hook_additional_context' && a.hookEvent === 'UserPromptSubmit' && Array.isArray(a.content))) return;
  if (r.uuid && seen.has(r.uuid)) return;
  if (r.uuid) seen.add(r.uuid);
  for (const s of a.content) if (injected(s)) { out.count++; out.chars += s.length; }
};
const isCompaction = (r) => r.type === 'system' && r.subtype === 'compact_boundary';

/*
 * Reads `fh` (`size` bytes) backwards until its latest compaction or its start, at most `maxBytes`, counting the
 * lines that end with a newline. { out, seen, from, end, trail }: `from` is where the compaction's line starts,
 * 0 for the start, -1 when the limit was reached; `end` the offset past the last newline, and `trail` what follows it,
 * a line not finished yet (withTrail).
 */
async function measureBack(fh, size, maxBytes) {
  const out = { count: 0, chars: 0, context: 0, since: 'start' };
  const seen = new Set();
  /* True at the compaction record. Each line is searched for the markers as bytes first, since most lines have none. */
  const line = (buf) => {
    if (buf.indexOf(COMPACT) === -1 && buf.indexOf(HOOK) === -1 && (out.context || buf.indexOf(USAGE) === -1)) return false;
    let r;
    try { r = JSON.parse(buf.toString('utf8')); } catch (_) { return false; }
    if (!r || typeof r !== 'object') return false;
    if (isCompaction(r)) return true;
    if (!out.context) out.context = contextOf(r);
    countIn(r, out, seen);
    return false;
  };
  const floor = Math.max(0, size - maxBytes);
  let pos = size, tail = Buffer.alloc(0), last = -1, trail = null;
  while (pos > floor) {
    const n = Math.min(CHUNK, pos - floor);
    pos -= n;
    const buf = Buffer.alloc(n);
    const { bytesRead } = await fh.read(buf, 0, n, pos);
    let data = tail.length ? Buffer.concat([buf.subarray(0, bytesRead), tail]) : buf.subarray(0, bytesRead);
    let end = data.length;
    while (end > 0) {
      const i = data.lastIndexOf(0x0a, end - 1);
      if (i === -1) break;
      if (last < 0) { last = pos + i + 1; trail = Buffer.from(data.subarray(i + 1, end)); }
      else if (end > i + 1 && line(data.subarray(i + 1, end))) { out.since = 'compaction'; return { out, seen, from: pos + i + 1, end: last, trail }; }
      end = i;
    }
    tail = Buffer.from(data.subarray(0, end));
    data = null;
  }
  if (floor > 0) out.since = 'limit';
  else if (last < 0) trail = tail;
  else if (tail.length && line(tail)) out.since = 'compaction';
  return { out, seen, from: floor > 0 ? -1 : 0, end: Math.max(last, 0), trail };
}

/*
 * The measurement `m` with its trail (the line after the last newline) counted as the first line of the walk back: if
 * that line is a compaction the count starts again, if it is a reply its usage is the latest, and if it is an injection
 * not yet counted it is added. Not kept
 * in `m`, since the rest of that line may still change what it is.
 */
const withTrail = (m, trail) => {
  const out = Object.assign({}, m.out);
  if (!trail || !trail.length || (trail.indexOf(COMPACT) === -1 && trail.indexOf(HOOK) === -1 && trail.indexOf(USAGE) === -1)) return out;
  let r;
  try { r = JSON.parse(trail.toString('utf8')); } catch (_) { return out; }
  if (!r || typeof r !== 'object') return out;
  if (isCompaction(r)) return { count: 0, chars: 0, context: 0, since: 'compaction' };
  out.context = contextOf(r) || out.context;
  countIn(r, out, { has: (u) => m.seen.has(u), add: () => {} });
  return out;
};

/* Reads `fh` forwards from `at` to `size` and adds each line that ends with a newline to `m`, a measurement made by
   measureBack(), as if the file had been read back to its latest compaction then. Moves m.end past the last of them,
   and returns what follows it. */
async function measureOn(fh, at, size, m) {
  let pos = at, carry = null;
  while (pos < size) {
    const n = Math.min(CHUNK, size - pos), buf = Buffer.alloc(n);
    const { bytesRead } = await fh.read(buf, 0, n, pos);
    if (!bytesRead) break;
    const data = carry ? Buffer.concat([carry, buf.subarray(0, bytesRead)]) : buf.subarray(0, bytesRead);
    const base = pos - (carry ? carry.length : 0);
    pos += bytesRead;
    let start = 0;
    for (let nl = data.indexOf(0x0a); nl !== -1; nl = data.indexOf(0x0a, start)) {
      const l = data.subarray(start, nl);
      if (l.indexOf(COMPACT) !== -1 || l.indexOf(HOOK) !== -1 || l.indexOf(USAGE) !== -1) {
        let r = null;
        try { r = JSON.parse(l.toString('utf8')); } catch (_) { r = null; }
        if (r && typeof r === 'object') {
          if (isCompaction(r)) {
            m.out = { count: 0, chars: 0, context: 0, since: 'compaction' };
            m.seen = new Set();
            m.from = base + start;
          } else {
            m.out.context = contextOf(r) || m.out.context;
            countIn(r, m.out, m.seen);
          }
        }
      }
      start = nl + 1;
      m.end = base + start;
    }
    carry = Buffer.from(data.subarray(start));
  }
  return carry;
}

/*
 * The last measurement of each file and the stat it was taken at, so that hovering again reads only what was written
 * since. The part before that is unchanged, and each new line either adds to the measurement or, if it is a
 * compaction, starts it again. A file that got shorter or was replaced is measured from its end again, and so is one
 * whose part since its compaction has outgrown `maxBytes`, since the walk back would now stop short of the compaction.
 */
const kept = new Map();
const KEEP_FILES = 64;

/**
 * Reads `file` backwards to its latest compaction, or to its start, but no more than `maxBytes`. Resolves to
 * { count, chars, context, since } - since is 'compaction', 'start' or 'limit', and context is 0 when no reply carried a
 * usage - or null when the file cannot be read.
 */
async function measure(file, maxBytes = MAX_BYTES) {
  const key = file + '\0' + maxBytes;
  let entry = kept.get(key);
  if (!entry) {
    entry = { done: Promise.resolve(), m: null, ino: 0 };
    kept.set(key, entry);
    for (const k of kept.keys()) { if (kept.size <= KEEP_FILES) break; if (k !== key) kept.delete(k); }
  }
  /* One measurement of a file at a time, each starting from what the one before left. */
  const run = entry.done.then(() => measureNow(file, maxBytes, entry));
  entry.done = run.then(() => {}, () => {});
  return run;
}
async function measureNow(file, maxBytes, entry) {
  let fh;
  try { fh = await fs.promises.open(file, 'r'); } catch (_) { entry.m = null; return null; }
  try {
    const st = await fh.stat(), size = st.size;
    /* Whether a walk back of at most maxBytes from the end would still reach where the measurement starts (its
       compaction, or the start of the file). */
    const fits = (x) => !!x && x.from >= 0 && (x.from > size - maxBytes || (x.from === 0 && size <= maxBytes));
    let m = entry.m && st.ino && entry.ino === st.ino && size >= entry.m.end && fits(entry.m) ? entry.m : null;
    entry.m = null;
    let trail = m ? await measureOn(fh, m.end, size, m) : null;
    if (!fits(m)) { m = await measureBack(fh, size, maxBytes); trail = m.trail; }
    m.trail = null;
    entry.m = m;
    entry.ino = st.ino;
    return withTrail(m, trail);
  } catch (_) {
    entry.m = null;
    return null;
  } finally {
    await fh.close();
  }
}

/** The numbers behind describe(), for the context meter's hover; null when nothing was injected. */
function figures(m, maxBytes = MAX_BYTES) {
  if (!m || !m.count) return null;
  const since = m.since === 'compaction' ? 'since the last compaction'
    : m.since === 'limit' ? `in the last ${Math.round(maxBytes / (1 << 20))} MB of the transcript` : 'since the conversation began';
  return { count: m.count, chars: m.chars, tokens: Math.round(m.chars / 4), context: m.context, since };
}

/** The line shown for a measurement, or '' when there is nothing to show. */
function describe(m, maxBytes = MAX_BYTES) {
  const f = figures(m, maxBytes);
  if (!f) return '';
  const tokens = f.tokens;
  let text = `injected ${m.count} time${m.count === 1 ? '' : 's'} ${f.since}: ${m.chars} characters, about ${tokens} tokens`;
  if (m.context > 0) {
    const share = Math.round(100 * tokens / m.context);
    text += `, ${share ? share + '%' : 'under 1%'} of the ${m.context} in context`;
  }
  return text;
}

module.exports = { measure, describe, figures, MARK, MAX_BYTES };
