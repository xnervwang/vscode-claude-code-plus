// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * How the supervisors table (src/stewards.js) and the relay (src/relay.js) name a conversation, a managed one and a
 * supervisor alike. A Claude Code conversation is its session id in lower case, as every build has written it; a
 * conversation of another agent that registers with Agent Plus is `<source id>:<session id>`, the session id unchanged,
 * since OpenCode's ids are case sensitive. hooks/steward_table.py checks keys with the same pattern.
 *
 * A Windows file name cannot contain a colon. The plan of another agent's conversation is the path its source gives
 * (planPathOf in src/steward-core.js), and the table keeps that path. A file named after a supervisor, such as what it
 * has been told (src/steward-watch.js), takes fileNameOf(key): the colon becomes two underscores. A source id has no
 * underscore, so the name cannot stand for two keys; nothing reads a key back from it.
 *
 * The table keeps every well-formed key, including keys of sources this build does not know, so that a later build's
 * ticks survive this one rewriting the table; OTHER_SOURCES says which sources the panel lists and the relay passes
 * messages to.
 */
const path = require('path');
const { SESSION } = require('./claude-files');

const CLAUDE = 'claude-code';
/* The two parts of a key, unanchored, for the patterns that find a key inside a line (src/stewards.js FROM). The session
   id may be anything OpenCode Agent Plus accepts in a conversation's URI (sessionOfUri in its
   src/host/agentplus-source.js). */
const SOURCE_PART = '[a-z0-9][a-z0-9-]{0,63}';
const SESSION_PART = '[A-Za-z0-9][A-Za-z0-9_-]{0,199}';
const KEY = new RegExp(`^(${SOURCE_PART}):(${SESSION_PART})$`);
/* The source ids Codex Plus and OpenCode Agent Plus register with (`id` of their source). */
const OTHER_SOURCES = ['opencode-plus', 'codex'];
/* Source names for a conversation that Agent Plus lists without a label. */
const LABELS = { 'opencode-plus': 'OpenCode Agent Plus', codex: 'Codex' };

function keyOf(sourceId, sessionId) {
  const id = String(sessionId || '');
  if (sourceId === CLAUDE) return SESSION.test(id) ? id.toLowerCase() : '';
  const key = `${sourceId}:${id}`;
  return KEY.test(key) ? key : '';
}

/* { sourceId, sessionId } of a key, or null. */
function parse(key) {
  if (typeof key !== 'string') return null;
  if (SESSION.test(key)) return { sourceId: CLAUDE, sessionId: key.toLowerCase() };
  const m = KEY.exec(key);
  return m ? { sourceId: m[1], sessionId: m[2] } : null;
}

const isClaude = (key) => typeof key === 'string' && SESSION.test(key);
const isOther = (key) => typeof key === 'string' && !SESSION.test(key) && KEY.test(key) && !key.startsWith(CLAUDE + ':');
const allowed = (key) => isOther(key) && OTHER_SOURCES.includes(parse(key).sourceId);

function managedId(x) {
  if (typeof x !== 'string') return '';
  if (SESSION.test(x)) return x.toLowerCase();
  const p = KEY.exec(x);
  if (!p) return '';
  return p[1] === CLAUDE ? keyOf(CLAUDE, p[2]) : x;
}

function planFileOk(key, file) {
  const p = isOther(key) ? parse(key) : null;
  return !!p && typeof file === 'string' && path.isAbsolute(file) && path.basename(file) === p.sessionId + '.json';
}

const labelOf = (key) => { const p = parse(key); return p ? LABELS[p.sourceId] || p.sourceId : ''; };

/* The name a file kept for conversation `key` has: its session id for a Claude Code conversation, `<source id>__<session
   id>` for another agent's; '' for a key that is not well formed. */
function fileNameOf(key) {
  const k = managedId(key);
  if (!k || isClaude(k)) return k;
  const p = parse(k);
  return `${p.sourceId}__${p.sessionId}`;
}

module.exports = { CLAUDE, KEY, SOURCE_PART, SESSION_PART, OTHER_SOURCES, LABELS, keyOf, parse, isClaude, isOther, allowed, managedId, planFileOk, labelOf,
  fileNameOf };
