// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * The running conversations of this workspace, read from `claude agents --json` (src/claude-source.js lists them).
 *
 * `claude --bg` sessions are left out. Their questions go through the conversation that started them. `claude agents`
 * reports one resumed with `claude -p --resume` as interactive, so inFolders also reads the sessionKind in its transcript.
 *
 * The conversations come from `claude agents --json`, which Claude Code documents as the supported way for a script to
 * read session state. Its records are per process, and one conversation can be held by two processes at once - two
 * windows that both opened it - each under its own name, so they are merged by session id before anything is counted.
 *
 * Only the plans of those running conversations are read, so the cost follows how many conversations are open rather
 * than how many have ever existed.
 */
const cp = require('child_process');
const fs = require('fs');
const path = require('path');
const { transcriptOf, writeAtomic } = require('./claude-files');
const bgSessions = require('./bgsessions');
const { firstPromptOf } = require('./claude-session-list');
/* Real paths are compared, so a folder reached through a symbolic link still matches. */
const { folderTest } = require('./folders');

const AGENTS_TIMEOUT_MS = 15000;
/* The end of a transcript, where Claude Code appends the conversation's title again every turn. */
const TAIL_BYTES = 256 * 1024;

/** The records `claude agents --json` printed, or null when they cannot be read. */
function parseAgents(stdout) {
  let list;
  try { list = JSON.parse(String(stdout || '')); } catch (_) { return null; }
  if (!Array.isArray(list)) return null;
  return list.filter((r) => r && typeof r === 'object' && typeof r.sessionId === 'string' && r.sessionId);
}

/*
 * Run `claude agents --json` with the given binary. Resolves to { records, error, at }; records is null on failure,
 * and `at` is when the run started, which is as old as the list can be.
 *
 * A run starts Claude Code's whole binary, about 0.4 s of CPU and 160 MB, and every window asks about twice a minute
 * for the same machine-wide list. With `share` ({ file, ms, write }), a list another window wrote to `file` less than
 * `ms` ago is returned without running anything, with that window's `at`, and a list fetched here is written there
 * unless `write` is false. Runs in several windows overlap, and one that started earlier can end later with an older
 * list, so a run does not write its list over one from a run that started after it.
 */
function listAgents(bin, run = cp.execFile, share = null) {
  const started = Date.now();
  if (share && share.file) {
    try {
      const d = JSON.parse(fs.readFileSync(share.file, 'utf8')), now = Date.now();
      if (d.at <= now && now - d.at < share.ms && Array.isArray(d.records)) return Promise.resolve({ records: d.records, error: '', at: d.at });
    } catch (_) { /* none yet, or caught mid-write */ }
  }
  return new Promise((resolve) => {
    if (!bin) { resolve({ records: null, error: 'Claude Code\'s command line was not found', at: started }); return; }
    run(bin, ['agents', '--json'], { timeout: AGENTS_TIMEOUT_MS, maxBuffer: 16 * 1024 * 1024, windowsHide: true },
      (err, stdout, stderr) => {
        const records = parseAgents(stdout);
        if (records) {
          if (share && share.file && share.write !== false) {
            let held = 0;
            try { held = Number(JSON.parse(fs.readFileSync(share.file, 'utf8')).at) || 0; } catch (_) { /* none yet, or caught mid-write */ }
            if (!(held > started && held <= Date.now())) {
              try { writeAtomic(share.file, JSON.stringify({ at: started, records }) + '\n'); } catch (_) { /* each window asks itself */ }
            }
          }
          resolve({ records, error: '', at: started });
          return;
        }
        const said = String(stderr || '').trim().split('\n').pop() || (err && err.message) || 'it printed no list';
        resolve({ records: null, error: '`claude agents --json`: ' + said, at: started });
      });
  });
}

/* Claude Code's default name for a conversation: the folder name and two hex digits. */
const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
function isDefaultName(name, cwd) {
  const m = /^(.*)-[0-9a-f]{2}$/.exec(String(name || ''));
  return !!m && slug(m[1]) === slug(path.basename(String(cwd || '')));
}

/**
 * The records merged into one per conversation. A conversation is waiting if any process holding it is, and keeps the
 * name somebody chose over a default one.
 */
function merge(records) {
  const by = new Map();
  for (const r of records || []) {
    if (!r || typeof r.sessionId !== 'string' || !r.sessionId) continue;
    let s = by.get(r.sessionId);
    if (!s) {
      s = { sessionId: r.sessionId, id: '', kind: '', cwd: '', name: '', waitingFor: '', busy: false, processes: 0 };
      by.set(r.sessionId, s);
    }
    s.processes++;
    if (!s.id && typeof r.id === 'string') s.id = r.id;
    if (r.kind === 'background') s.kind = 'background';
    else if (!s.kind && typeof r.kind === 'string') s.kind = r.kind;
    if (!s.cwd && typeof r.cwd === 'string') s.cwd = r.cwd;
    const name = typeof r.name === 'string' ? r.name.trim() : '';
    if (name && (!s.name || (isDefaultName(s.name, s.cwd) && !isDefaultName(name, s.cwd)))) s.name = name;
    if (r.status === 'waiting') s.waitingFor = String(r.waitingFor || '').trim() || s.waitingFor || 'input';
    if (r.status === 'busy') s.busy = true;
  }
  return by;
}

/**
 * A conversation's process ids from `claude agents`, in ascending order (two windows can hold one conversation). With
 * claudeCode.claudeProcessWrapper set, these are the claude processes, not the wrapper.
 */
function pidsOf(records, sessionId) {
  const out = new Set();
  for (const r of records || []) {
    if (r && r.sessionId === sessionId && Number.isInteger(r.pid) && r.pid > 0) out.add(r.pid);
  }
  return [...out].sort((a, b) => a - b);
}

/** Drops background sessions, and sessions started outside `folders`. */
function inFolders(sessions, folders, { isBackground = bgSessions.isBackground } = {}) {
  const inside = folderTest(folders);
  const out = new Map();
  for (const [id, s] of sessions) {
    if (s.kind === 'background' || !s.cwd) continue;
    if (inside(s.cwd) && !isBackground(id, s.cwd)) out.set(id, s);
  }
  return out;
}

/** Drops background sessions. */
function foreground(sessions, { isBackground = bgSessions.isBackground } = {}) {
  const out = new Map();
  for (const [id, s] of sessions) {
    if (s.kind !== 'background' && s.cwd && !isBackground(id, s.cwd)) out.set(id, s);
  }
  return out;
}

/* The lines of the last TAIL_BYTES of `file`, or [] when it cannot be read. */
function tailLines(file) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const size = fs.fstatSync(fd).size;
    const len = Math.min(size, TAIL_BYTES);
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, size - len);
    return buf.toString('utf8').split('\n');
  } catch (_) { /* no transcript yet, or unreadable */ return []; }
  finally { if (fd !== undefined) try { fs.closeSync(fd); } catch (_) { /* closed */ } }
}

function titlesIn(lines) {
  const out = { custom: '', ai: '' };
  for (let i = lines.length - 1; i >= 0 && !(out.custom && out.ai); i--) {
    const l = lines[i];
    if (!out.custom && l.includes('"type":"custom-title"')) {
      try { out.custom = String(JSON.parse(l).customTitle || '').trim(); } catch (_) { /* cut at the start of the tail */ }
    } else if (!out.ai && l.includes('"type":"ai-title"')) {
      try { out.ai = String(JSON.parse(l).aiTitle || '').trim(); } catch (_) { /* cut at the start of the tail */ }
    }
  }
  return out;
}

function replyIn(lines) {
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i];
    if (!l.includes('"type":"assistant"') || l.includes('"isSidechain":true')) continue;
    let d;
    try { d = JSON.parse(l); } catch (_) { continue; }
    const at = d && d.type === 'assistant' ? Date.parse(d.timestamp) : NaN;
    if (at > 0) return at;
  }
  return 0;
}

/**
 * The titles a transcript carries near its end: the one the user gave, and the one Claude Code generated. Claude Code
 * writes both again every turn, so the last few hundred kilobytes hold the current ones however long the file is.
 */
function transcriptTitles(file) { return titlesIn(tailLines(file)); }

/** When the transcript in `file` last got an assistant message in its main conversation, not a sub-agent's, in
    milliseconds, or 0. */
function lastReplyAt(file) { return replyIn(tailLines(file)); }

/**
 * Transcript lookups, kept between calls: a transcript's path, the titles and the time of the last reply near its end,
 * and its first prompt when it has neither title. The end is read again, once for both, only when the file has changed.
 */
function reader() {
  const paths = new Map(), tails = new Map();
  const fileOf = (sessionId) => {
    const known = paths.get(sessionId);
    if (known && fs.existsSync(known)) return known;
    const found = transcriptOf(sessionId) || '';
    if (found) paths.set(sessionId, found);
    return found;
  };
  const stat = (file) => { try { return fs.statSync(file); } catch (_) { return null; } };
  const tailOf = (s) => {
    const file = fileOf(s.sessionId), st = file && stat(file);
    if (!st) return null;
    const key = st.size + ':' + st.mtimeMs, hit = tails.get(file);
    if (hit && hit.key === key) return hit;
    const lines = tailLines(file);
    const next = { key, file, titles: titlesIn(lines), at: replyIn(lines) };
    tails.set(file, next);
    return next;
  };
  return {
    titles(s) {
      const t = tailOf(s);
      if (!t) return { custom: '', ai: '', first: '' };
      if (t.titles.first === undefined) t.titles.first = t.titles.custom || t.titles.ai ? '' : firstPromptOf(t.file);
      return t.titles;
    },
    /* lastReplyAt for the conversation. */
    replyAt(s) {
      const t = tailOf(s);
      return t ? t.at : 0;
    },
    /* Claude Code does not report when a wait began. A waiting session stops writing its transcript, so the transcript's
       modification time stands in for it. */
    since(s) {
      const file = fileOf(s.sessionId), st = file && stat(file);
      return st ? st.mtimeMs : 0;
    },
  };
}

module.exports = {
  parseAgents, listAgents, isDefaultName, merge, pidsOf, folderTest, inFolders, foreground, transcriptTitles, lastReplyAt, reader,
};
