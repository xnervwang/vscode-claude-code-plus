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
 * underscore, so the name cannot stand for two keys; nothing reads a key back from it. On macOS and Windows, whose file
 * systems ignore letter case by default, two OpenCode ids that differ only in case still share one file.
 *
 * The table keeps every well-formed key, including keys of sources this build does not know, so that a later build's
 * ticks survive this one rewriting the table; OTHER_SOURCES says which sources the panel lists and the relay passes
 * messages to.
 *
 * OpenCode has two source ids (src/source-ids.js). Every key built or read here carries the one in use, so a
 * conversation keyed with the other compares equal to it, and what is written follows the id OpenCode Agent Plus
 * registers. A file named after a key may still have the other id's name (fileNamesOf).
 */
const path = require('path');
const { SESSION } = require('./claude-files');
const sourceIds = require('./source-ids');

const CLAUDE = 'claude-code';
/* The session id may be anything OpenCode Agent Plus accepts in a conversation's URI (sessionOfUri in its
   src/host/agentplus-source.js); Agent Plus's docs/protocol.md, "Conversation keys and the supervisors' table", has the
   same pattern. */
const KEY = /^([a-z0-9][a-z0-9-]{0,63}):([A-Za-z0-9][A-Za-z0-9_-]{0,199})$/;
/* Source ids of Codex Plus and OpenCode Agent Plus, both of OpenCode's. */
const OTHER_SOURCES = ['codex', ...sourceIds.OPENCODE_IDS];
/* Source names for a conversation that Agent Plus lists without a label. */
const LABELS = Object.assign({ codex: 'Codex' }, ...sourceIds.OPENCODE_IDS.map((id) => ({ [id]: 'OpenCode Agent Plus' })));

function keyOf(sourceId, sessionId) {
  const id = String(sessionId || '');
  if (sourceId === CLAUDE) return SESSION.test(id) ? id.toLowerCase() : '';
  const key = `${sourceIds.canonical(sourceId)}:${id}`;
  return KEY.test(key) ? key : '';
}

/* { sourceId, sessionId } of a key, or null; an OpenCode key gives the id in use. */
function parse(key) {
  if (typeof key !== 'string') return null;
  if (SESSION.test(key)) return { sourceId: CLAUDE, sessionId: key.toLowerCase() };
  const m = KEY.exec(key);
  return m ? { sourceId: sourceIds.canonical(m[1]), sessionId: m[2] } : null;
}

const isClaude = (key) => typeof key === 'string' && SESSION.test(key);
const isOther = (key) => typeof key === 'string' && !SESSION.test(key) && KEY.test(key) && !key.startsWith(CLAUDE + ':');
const allowed = (key) => isOther(key) && OTHER_SOURCES.includes(parse(key).sourceId);

function managedId(x) {
  if (typeof x !== 'string') return '';
  if (SESSION.test(x)) return x.toLowerCase();
  const p = KEY.exec(x);
  if (!p) return '';
  return p[1] === CLAUDE ? keyOf(CLAUDE, p[2]) : `${sourceIds.canonical(p[1])}:${p[2]}`;
}

/* Whether `x` is a key as this build writes it: with OpenCode's id in use, not the other. */
const current = (x) => typeof x === 'string' && managedId(x) === x;

function planFileOk(key, file) {
  const p = isOther(key) ? parse(key) : null;
  return !!p && typeof file === 'string' && path.isAbsolute(file) && path.basename(file) === p.sessionId + '.json';
}

const labelOf = (key) => { const p = parse(key); return p ? LABELS[p.sourceId] || p.sourceId : ''; };

/* File name for conversation `key`: its session id for a Claude Code conversation, `<source id>__<session id>` for
   another agent's, '' for a key that is not well formed. hooks/steward_table.py file_name,
   copied from Agent Plus, names them the same way. */
function fileNameOf(key) {
  const k = managedId(key);
  if (!k || isClaude(k)) return k;
  const p = parse(k);
  return `${p.sourceId}__${p.sessionId}`;
}

/* The names a file for `key` may have: fileNameOf(key) first, then for an OpenCode conversation the name under its other
   id, which a file written before OpenCode Agent Plus moved to the id in use still has. */
function fileNamesOf(key) {
  const name = fileNameOf(key), p = name && !isClaude(managedId(key)) ? parse(managedId(key)) : null;
  if (!p || !sourceIds.isOpencode(p.sourceId)) return name ? [name] : [];
  return [name, ...sourceIds.OPENCODE_IDS.filter((id) => id !== p.sourceId).map((id) => `${id}__${p.sessionId}`)];
}

module.exports = { CLAUDE, KEY, OTHER_SOURCES, LABELS, keyOf, parse, isClaude, isOther, allowed, managedId, current, planFileOk,
  labelOf, fileNameOf, fileNamesOf };
