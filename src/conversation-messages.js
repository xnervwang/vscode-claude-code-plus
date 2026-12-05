// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Claude Code's part in Agent Plus's messages between conversations (its docs/protocol.md, "Messages between
 * conversations"):
 *
 *   address        how another Claude Code conversation names this one in SendMessage, from the live session
 *                  records in ~/.claude/sessions (src/background.js liveRecords)
 *   instruction    the sentence Agent Plus passes on to a Claude Code sender: use SendMessage with that address
 *   madeRequest    whether the conversation itself ran message.py send with that text, by its transcript
 *   inbound        what to do with a message that reached this window on Agent Plus's channel: type it into the
 *                  conversation as input, leave it in the message input for the user, or refuse it
 *
 * Claude Code holds a SendMessage from another session for its user to review when one of the two bypasses permission
 * prompts and the other does not. In its program a session bypasses them when
 *
 *   v(e) = e.mode === "bypassPermissions" || QR(e.mode, e.isBypassPermissionsModeAvailable)
 *   QR(e, n) { return e === "plan" && n === !0 && !ge() }
 *
 * Its crossSessionInbound setting (accept, hold or refuse) comes before that comparison. Agent Plus's channel types a
 * message in as input, which Claude Code would not hold, so the same rules are applied here: a conversation that
 * bypasses prompts, or whose mode this window cannot read, gets the message in its input box and not sent.
 */
const fs = require('fs');
const path = require('path');
const messageLine = require('./message-line');
const { backLines } = require('./claude-files');

const CHANNEL = 'claude-code-send-message';
const CHANNELS = Object.freeze([Object.freeze({ id: CHANNEL, send: true, receive: true, reach: 'machine' })]);
/* SendMessage takes a `to` of at most 300 characters, within the 500 Agent Plus takes for an address. */
const MAX_ADDRESS = 300;

/*
 * The `to` another session gives SendMessage to reach session `sessionId`: its name, while no other live session in
 * `records` has that name; otherwise uds: and its messaging socket; '' when it is not running or has no socket. A name
 * SendMessage would have to tell apart with " [ref]" is not given.
 */
function addressOf(records, sessionId) {
  const id = typeof sessionId === 'string' ? sessionId.toLowerCase() : '';
  if (!id) return '';
  const live = (Array.isArray(records) ? records : []).filter((r) => r && typeof r.sessionId === 'string');
  const own = live.find((r) => r.sessionId.toLowerCase() === id && typeof r.messagingSocketPath === 'string' && r.messagingSocketPath);
  if (!own) return '';
  const name = typeof own.name === 'string' ? own.name.replace(/\s+/g, ' ').trim() : '';
  const key = name.toLowerCase();
  const clash = live.some((r) => r.sessionId.toLowerCase() !== id && typeof r.name === 'string' && r.name.replace(/\s+/g, ' ').trim().toLowerCase() === key);
  if (name && !clash && name.length <= MAX_ADDRESS && !name.startsWith('uds:')) return name;
  const socket = 'uds:' + own.messagingSocketPath;
  return socket.length <= MAX_ADDRESS ? socket : '';
}

/* Agent Plus passes this sentence on unchanged to a Claude Code conversation that sends to `address`. */
function instructionFor(channelId, address) {
  if (channelId !== CHANNEL || typeof address !== 'string' || !address) return '';
  return `Use SendMessage with \`to\` set to ${JSON.stringify(address)}; if only one conversation bypasses permission prompts, Claude Code holds the message `
    + 'until the receiving conversation\'s user approves it, so the message is not lost.';
}

/* The call can wait at its permission prompt before it runs and writes the request, and Claude Code records the call in
   the transcript before running it. */
const CALL_BEFORE_MS = 5 * 60e3;
const CALL_AFTER_MS = 5000;
/* Only the end of the transcript is read: the send is the conversation's newest call, or among the newest when other
   calls run alongside it. */
const MADE_TAIL_BYTES = 1 << 20;
const MADE_WAIT_MS = 8000;
const MADE_EVERY_MS = 400;

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/* `message.py send --to <to>`, the key bare or in quotes, as the messages skill writes it. */
const sendTo = (to) => new RegExp(`message\\.py["']?\\s+send\\s+--to\\s+(["']?)${escapeRe(to)}\\1(?=$|[\\s;&|<>)])`);

/* Whether one transcript line is the call that sent the request; null when the request has no recipient, text or
   time. */
function callTest({ to, text, at }) {
  if (typeof to !== 'string' || !to.trim() || typeof text !== 'string' || !text || !Number.isFinite(at)) return null;
  const want = sendTo(to.trim());
  return (line) => {
    if (line.indexOf('"tool_use"') === -1 || line.indexOf('message.py') === -1) return false;
    let r;
    try { r = JSON.parse(line); } catch (_) { return false; }
    if (!r || r.type !== 'assistant' || !r.message || !Array.isArray(r.message.content)) return false;
    const ts = Date.parse(r.timestamp);
    if (!(ts >= at - CALL_BEFORE_MS && ts <= at + CALL_AFTER_MS)) return false;
    for (const b of r.message.content) {
      const cmd = b && b.type === 'tool_use' && b.input && typeof b.input.command === 'string' ? b.input.command : '';
      if (cmd && want.test(cmd) && cmd.includes(text)) return true;
    }
    return false;
  };
}

function callMade(lines, req) {
  const test = callTest(req);
  if (!test) return false;
  for (let i = lines.length - 1; i >= 0; i--) if (test(lines[i])) return true;
  return false;
}

/*
 * `transcriptOf(id)` is the path of a conversation's transcript, or ''; `back` reads a file's lines from its end
 * (backLines in src/claude-files.js). Resolves to true within MADE_WAIT_MS once the call is found, else false.
 *
 * Whether a line is the call does not change, so each later check reads only the lines written since the last one; a
 * file that got shorter is read again in full.
 */
function madeRequest({ transcriptOf, back = backLines, wait = MADE_WAIT_MS, every = MADE_EVERY_MS, sleep }) {
  const pause = sleep || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  return async (sessionId, kind, text, details) => {
    if (kind !== 'send' || typeof sessionId !== 'string' || !details || typeof details !== 'object') return false;
    const test = callTest({ to: details.to, text, at: Number(details.at) });
    let file = '';
    try { file = transcriptOf(sessionId) || ''; } catch (_) { file = ''; }
    if (!file || !test) return false;
    const until = Date.now() + wait;
    let floor = 0;
    for (;;) {
      let hit = false;
      const look = (from) => {
        try {
          return back(file, (buf) => {
            if (!buf.includes('"tool_use"') || !buf.includes('message.py')) return false;
            hit = test(buf.toString('utf8'));
            return hit;
          }, { bytes: MADE_TAIL_BYTES, floor: from });
        } catch (_) { return null; }
      };
      let r = look(floor);
      if (!hit && r && r.size < floor) r = look(floor = 0);
      if (hit) return true;
      if (r) floor = r.end;
      if (Date.now() + every > until) return false;
      await pause(every);
    }
  };
}

/* ── what a message reaching this window does ── */

const INBOUND = ['accept', 'hold', 'refuse'];
const LAYER_NAMES = { user: 'your user settings', project: 'the project\'s settings', managed: 'the managed settings' };

/*
 * Picks the crossSessionInbound that applies. `layers` is [{ layer, value }], with `layer` 'user', 'project' or
 * 'managed' and `value` undefined where a file does not set it; the result is { action, layer }, with `action`
 * 'refuse', 'hold', 'accept', or '' when none is set. A refusal anywhere wins, then a hold. As in Claude Code, a project
 * may only tighten, so its accept does not count, and an unknown value counts as a hold, or as a refusal in the managed
 * settings.
 */
function inboundSetting(layers) {
  let refuse = null, hold = null, accept = null;
  for (const l of Array.isArray(layers) ? layers : []) {
    if (!l || l.value === undefined) continue;
    const known = typeof l.value === 'string' && INBOUND.includes(l.value);
    const v = known ? l.value : l.layer === 'managed' ? 'refuse' : 'hold';
    if (v === 'refuse' && !refuse) refuse = { action: 'refuse', layer: l.layer, invalid: !known };
    else if (v === 'hold' && !hold) hold = { action: 'hold', layer: l.layer, invalid: !known };
    else if (v === 'accept' && l.layer !== 'project' && !accept) accept = { action: 'accept', layer: l.layer, invalid: false };
  }
  return refuse || hold || accept || { action: '', layer: '', invalid: false };
}

/* `files` is [{ layer, file }]; a file that is missing or not JSON sets nothing. */
function readLayers(files) {
  const out = [];
  for (const f of files) {
    let d;
    try { d = JSON.parse(fs.readFileSync(f.file, 'utf8')); } catch (_) { continue; }
    if (!d || typeof d !== 'object' || Array.isArray(d)) continue;
    out.push({ layer: f.layer, value: d.crossSessionInbound, noBypass: !!(d.permissions && d.permissions.disableBypassPermissionsMode === 'disable') });
  }
  return out;
}

/* The settings files of a conversation started in folder `cwd`, in the order Claude Code ranks them. */
function settingsFiles({ claudeDir, managedDir, cwd }) {
  const files = [{ layer: 'managed', file: path.join(managedDir, 'managed-settings.json') }];
  if (cwd) {
    files.push({ layer: 'project', file: path.join(cwd, '.claude', 'settings.local.json') });
    files.push({ layer: 'project', file: path.join(cwd, '.claude', 'settings.json') });
  }
  files.push({ layer: 'user', file: path.join(claudeDir, 'settings.json') });
  return files;
}

/*
 * Applies `layers` before the message is handed to the panel and returns { action, why, bypassAvailable }.
 * `allowBypass` is claudeCode.allowDangerouslySkipPermissions in this window, true or false, or undefined when it cannot
 * be read; the VS Code extension lets Claude Code switch to bypassPermissions only when it is on.
 */
function inboundRule(layers, allowBypass) {
  const s = inboundSetting(layers);
  const where = LAYER_NAMES[s.layer] || 'its settings';
  const said = s.invalid ? 'an unrecognised crossSessionInbound value' : `crossSessionInbound set to "${s.action}"`;
  const off = (Array.isArray(layers) ? layers : []).some((l) => l && l.noBypass);
  const bypassAvailable = off ? false : typeof allowBypass === 'boolean' ? allowBypass : undefined;
  if (s.action === 'refuse') return { action: 'refuse', why: `the conversation refuses messages from other conversations: ${where} have ${said}`, bypassAvailable };
  if (s.action === 'hold') return { action: 'hold', why: `${where} have ${said}, so the message waits in the conversation's input box for its user`, bypassAvailable };
  return { action: s.action, why: '', bypassAvailable };
}

/* The permission modes that do not bypass prompts, by Claude Code's v(e) above. */
const PROMPTING = ['default', 'acceptEdits', 'auto', 'dontAsk'];

/* 'bypass', 'prompting' or '' for a mode this cannot place, which is held like a bypassing one. */
function modeClass(mode, bypassAvailable) {
  if (mode === 'bypassPermissions') return 'bypass';
  if (mode === 'plan') return bypassAvailable === true ? 'bypass' : bypassAvailable === false ? 'prompting' : '';
  return PROMPTING.includes(mode) ? 'prompting' : '';
}

/*
 * What the panel does once it says it is ready, from `rule` (inboundRule) and `detail`, the page's ready report for a
 * message (src/page/91-answer.js): { go: 'send' }, { go: 'draft', why } to leave it in the
 * input, or { go: 'none', why } for a page from an earlier build, which never sends that report and cannot be asked to
 * leave the message in the input.
 */
function onReady(rule, detail) {
  let said = null;
  try { said = JSON.parse(String(detail || '')); } catch (_) { said = null; }
  if (!said || typeof said !== 'object' || said.messages !== 1) {
    return { go: 'none', why: 'the panel showing it runs an earlier page script, which cannot keep the message for its user; reloading that window updates it' };
  }
  if (rule && rule.action === 'hold') return { go: 'draft', why: rule.why };
  if (rule && rule.action === 'accept') return { go: 'send' };
  const mode = typeof said.mode === 'string' ? said.mode : '';
  const cls = modeClass(mode, rule ? rule.bypassAvailable : undefined);
  if (cls === 'prompting') return { go: 'send' };
  if (cls === 'bypass') return { go: 'draft', why: 'the conversation bypasses permission prompts, so the message waits in its input box for its user' };
  return { go: 'draft', why: `this window could not tell the conversation's permission mode${mode ? ` ("${mode.slice(0, 40)}")` : ''}, so the message waits in its input box for its user` };
}

/*
 * The object src/claude-source.js takes as deps.messages. `records()` is the live session records, `transcriptOf` and
 * `back` as for madeRequest, `settingsOf(sessionId)` the settings layers of that conversation (readLayers) and
 * `allowBypass()` claudeCode.allowDangerouslySkipPermissions.
 */
function create({ records, transcriptOf, back, settingsOf, allowBypass }) {
  const made = madeRequest({ transcriptOf, back });
  return {
    channels: CHANNELS,
    addressOf(channelId, sessionId) {
      if (channelId !== CHANNEL) return '';
      let live = [];
      try { live = records() || []; } catch (_) { live = []; }
      return addressOf(live, sessionId);
    },
    instructionFor,
    madeRequest: made,
    isMessage: (text) => messageLine.isMessage(typeof text === 'string' ? text : ''),
    inbound(sessionId) {
      let layers = [], allow;
      try { layers = settingsOf(sessionId) || []; } catch (_) { layers = [{ layer: 'user', value: null }]; }
      try { allow = allowBypass(); } catch (_) { allow = undefined; }
      return inboundRule(layers, allow);
    },
    onReady,
  };
}

module.exports = { CHANNEL, CHANNELS, addressOf, instructionFor, callMade, madeRequest, inboundSetting, readLayers, settingsFiles,
  inboundRule, modeClass, onReady, create, PROMPTING, CALL_BEFORE_MS, CALL_AFTER_MS, MADE_TAIL_BYTES };
