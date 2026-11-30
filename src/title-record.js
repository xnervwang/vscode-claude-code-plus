// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Who gave each conversation the title it has now, in <plan dir>/<session id>.title.json:
 *
 *   { format: 1, title, by, at, steward }
 *
 * `by` is user (a title the user set, or a rename the user asked for), self (the conversation itself, through
 * retitle.py), supervisor (steward-relay.py --rename, with the supervisor's session id in `steward`) or extension
 * (Claude Code's generated title, its first message while it has no title, or the name this extension gives a
 * conversation a supervisor opened). `title` is without the marks the
 * extensions draw. The shared scripts read the file to refuse a rename the title does not allow (Agent Plus
 * docs/protocol.md); only the extension showing the conversation writes it.
 *
 * A rename made here records its title before it is made, so that once the list shows the new title it matches the
 * record and is not taken for one the user set; the earlier record is put back when the rename fails. Apart from a
 * rename still landing (LANDING_MS), a title in the list other than the recorded one was set by someone else, and where
 * Claude Code keeps it says who: a custom title is the user's (a rename in the panel, or one no extension made), a
 * generated title or the first message is Claude Code's.
 */
const fs = require('fs');
const path = require('path');
const titleMarks = require('./title-marks');
const textWidth = require('./text-width');

const SUFFIX = '.title.json';
const FORMAT = 1;
const BY = ['user', 'self', 'supervisor', 'extension'];
/* The widest title a conversation or a supervisor may set, where a Chinese, Japanese or Korean character counts 2 (the
   same limit and count as the shared scripts). A title the user sets in a list is not held to it. */
const MAX_WIDTH = 32;
/* A conversation renamed by itself or by a supervisor is not renamed that way again within a day, unless the user
   asks. */
const DAY_MS = 24 * 60 * 60 * 1000;
/* A rename is recorded before it is made, and the list shows it only once Claude Code has written it. A record younger
   than this that the list does not show yet is a rename still landing, not a title someone else set. */
const LANDING_MS = 60000;

const clean = (raw) => titleMarks.withoutMarks(String(raw || '').replace(/\s+/g, ' ').trim()).replace(/\s+/g, ' ').trim();
const clock = (ms) => new Date(ms).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';

/* Why a conversation or a supervisor may not give `title`, or ''. The reasons here are worded as the shared scripts word
   theirs (Agent Plus docs/protocol.md), so a refusal reads the same whichever side made it. */
function tooWide(title) {
  const w = textWidth.width(title);
  return w > MAX_WIDTH ? `the title is ${w} wide and the limit is ${MAX_WIDTH}, where a Chinese, Japanese or Korean `
    + `character counts 2; shorten it to ${MAX_WIDTH} or less` : '';
}

/*
 * Why the title recorded in `rec` may not be replaced by a rename from a conversation or a supervisor, or ''. `asked`
 * says the user asked for this rename in their own words, which lifts both limits.
 */
function refusal(rec, { asked = false, now = Date.now() } = {}) {
  if (!rec || asked) return '';
  if (rec.by === 'user') {
    return 'the user named this conversation, so it is renamed only when the user asks for it; suggest the new title '
      + 'in your reply instead';
  }
  if ((rec.by === 'self' || rec.by === 'supervisor') && Number(rec.at) > 0 && now - Number(rec.at) < DAY_MS) {
    return `it was renamed by ${rec.by === 'self' ? 'itself' : 'a supervisor'} at ${clock(Number(rec.at))}, and is renamed `
      + `at most once a day; the next rename can come after ${clock(Number(rec.at) + DAY_MS)}`;
  }
  return '';
}

/* deps: dir() the plan directory, now(). */
function create({ dir, now = Date.now } = {}) {
  /* The title each conversation was last seen with in the list, so an unchanged one costs no file read. */
  const seen = new Map();
  const fileOf = (id) => path.join(dir(), String(id).toLowerCase() + SUFFIX);
  const read = (id) => {
    try {
      const r = JSON.parse(fs.readFileSync(fileOf(id), 'utf8'));
      return r && r.format === FORMAT && typeof r.title === 'string' && BY.includes(r.by) ? r : null;
    } catch (_) { return null; }
  };
  const write = (id, rec) => {
    const file = fileOf(id), tmp = `${file}.${process.pid}.tmp`;
    try {
      fs.writeFileSync(tmp, JSON.stringify(rec) + '\n');
      fs.renameSync(tmp, file);
      return true;
    } catch (_) {
      try { fs.unlinkSync(tmp); } catch (__) { /* never made */ }
      return false;
    }
  };
  /* Records `title` as given by `by` before a rename; returns the record it replaced, for restore(). */
  const set = (id, title, by, steward = '') => {
    const before = read(id);
    const t = clean(title);
    write(id, { format: FORMAT, title: t, by: BY.includes(by) ? by : 'user', at: now(), steward: by === 'supervisor' ? String(steward || '') : '' });
    seen.set(String(id).toLowerCase(), t);
    return before;
  };
  /* Puts back the record set() replaced, after a rename that failed. */
  const restore = (id, before) => {
    seen.delete(String(id).toLowerCase());
    if (before) write(id, before);
    else try { fs.unlinkSync(fileOf(id)); } catch (_) { /* none */ }
  };
  /* What the list shows for a conversation: its custom title, generated title and first message. */
  const saw = (id, { custom = '', ai = '', firstPrompt = '' } = {}) => {
    const key = String(id).toLowerCase();
    const shown = clean(custom || ai || firstPrompt);
    if (!shown || seen.get(key) === shown) return;
    const rec = read(key);
    if (rec && rec.title !== shown && now() - Number(rec.at) < LANDING_MS) return;
    if (!rec || rec.title !== shown) write(key, { format: FORMAT, title: shown, by: clean(custom) ? 'user' : 'extension', at: now(), steward: '' });
    seen.set(key, shown);
  };
  return { read, set, restore, saw, fileOf };
}

module.exports = { create, refusal, tooWide, clean, SUFFIX, MAX_WIDTH, DAY_MS, LANDING_MS, BY };
