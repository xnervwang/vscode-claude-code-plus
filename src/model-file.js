// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * This file handles model files for Claude Code conversations and supervisor requests to change a conversation's model,
 * as described in the Agent Plus protocol sections "Model files" and "Changing a conversation's model".
 *
 * Beside the conversation's plan, <session id>.model.json records the settings for the next message: `model` and
 * `label` are the value Claude Code's model picker stores and its display name, `effort` is the selected effort level,
 * and `choices` lists the available models with the effort levels each accepts. The hook in steward.py reads the file
 * each turn to build the supervisor's list of conversations, and the steward-peek command also reads it. The panel
 * showing the conversation posts all four fields whenever any of them changes (src/page/96-model-state.js); noteState()
 * writes the posted values to the file unless `writtenAt` is the only field that would differ.
 *
 * setModel() is the Claude Code half of Agent Plus's setModel() for supervisor requests to change a conversation's
 * model or effort; by the time it runs, the window showing the supervisor has checked that the user asked for the
 * change (src/relay.js). setModel() saves the model and effort for the next time the conversation opens
 * (src/model-memory.js, src/effort-memory.js) and applies them through the picker immediately if a panel in this window
 * shows the conversation; a turn already running keeps its model. The file then records the change as `change`, which
 * stays until the user picks a model or effort there. The window showing the conversation displays a notice about the
 * change; if no window shows the conversation, a file beside the plan holds the notice until it appears in the next
 * panel to show the conversation.
 */
const fs = require('fs');
const path = require('path');
const { SESSION, writeAtomic } = require('./claude-files');

const SUFFIX = '.model.json';
const NOTICE_SUFFIX = '.model-notice.json';
const AGENT = 'claude-code';
const MAX = 200;
const MAX_CHOICES = 200;
const MAX_EFFORTS = 10;
/* The notice's words, for vscode.l10n.t. */
const NOTICE = {
  effort: 'Supervisor "{0}" changed the model of "{1}" to {2}, effort {3}, as you asked.',
  plain: 'Supervisor "{0}" changed the model of "{1}" to {2}, as you asked.',
};
/* How long setModel() waits for the panel to report its picker's model and effort after the change.
   Agent Plus waits 12 seconds. */
const PANEL_MS = 8000;

const text = (v) => (typeof v === 'string' && !/[\u0000-\u001f]/.test(v) ? v.slice(0, MAX) : '');
const usable = (v) => typeof v === 'string' && v.length <= MAX && !/[\u0000-\u001f]/.test(v);
const fileOf = (dir, id, suffix = SUFFIX) => (typeof dir === 'string' && dir && SESSION.test(String(id || '')) ? path.join(dir, String(id).toLowerCase() + suffix) : '');

function choicesOf(list) {
  if (!Array.isArray(list)) return undefined;
  const out = [];
  for (const c of list) {
    if (out.length >= MAX_CHOICES) break;
    const model = text(c && c.model);
    if (!model) continue;
    const efforts = Array.isArray(c.efforts) ? c.efforts.map(text).filter(Boolean).slice(0, MAX_EFFORTS) : [];
    out.push({ model, label: text(c.label) || model, efforts });
  }
  return out;
}

/* The file's fields, or null when it is missing, unreadable or not format 1. */
function read(file) {
  if (!file) return null;
  let d;
  try { d = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { return null; }
  if (!d || typeof d !== 'object' || d.format !== 1 || typeof d.model !== 'string' || typeof d.effort !== 'string') return null;
  return d;
}

/* Cleans the fields a page posted: { model, label, effort, choices? }. */
function stateOf(st) {
  if (!st || typeof st !== 'object') return null;
  const model = text(st.model), out = { model, label: text(st.label) || model, effort: text(st.effort) };
  const choices = choicesOf(st.choices);
  if (choices) out.choices = choices;
  return out;
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* Writes the file for `body` (all but format, agent and writtenAt). */
function write(file, body, now) {
  const old = read(file);
  if (old) {
    const { format, agent, writtenAt, ...rest } = old; // eslint-disable-line no-unused-vars
    if (same(rest, body)) return false;
  }
  writeAtomic(file, JSON.stringify(Object.assign({ format: 1, agent: AGENT, writtenAt: now }, body)) + '\n');
  return true;
}

/*
 * deps: planDir(), modelsOn() and effortsOn() (whether a model or effort level can be kept to one conversation here),
 * keptModel(id) and keptEffort(id) (the conversation's own model or effort now, or ''), keepModel(id, model) and
 * keepEffort(id, effort), toPanel(id, message) (true when a panel in this window took the message), shownHere(id),
 * titleOf(id), notify(text), notice(by, title, label, effort), log(line), now(), and panelMs for tests.
 */
function create(deps) {
  const now = () => (typeof deps.now === 'function' ? deps.now() : Date.now());
  const log = (l) => { try { deps.log(l); } catch (_) { /* no channel */ } };
  /* Per conversation, a supervisor's change, which the file keeps until the conversation uses another model or effort:
     { model, effort, change }. */
  const changes = new Map();
  const waiting = new Map();
  const panelMs = Number.isFinite(deps.panelMs) ? deps.panelMs : PANEL_MS;
  let seq = 0;

  function noteState(id, posted) {
    const file = fileOf(deps.planDir(), id), st = stateOf(posted);
    if (!file || !st) return false;
    const old = read(file);
    const body = { model: st.model, label: st.label, effort: st.effort };
    if (st.choices) body.choices = st.choices;
    else if (old && Array.isArray(old.choices)) body.choices = old.choices;
    const kept = changes.get(id.toLowerCase());
    const held = kept ? kept.model === st.model && kept.effort === st.effort
      : !!(old && old.change && old.model === st.model && old.effort === st.effort);
    if (held) body.change = kept ? kept.change : old.change;
    else changes.delete(id.toLowerCase());
    let wrote = false;
    try { wrote = write(file, body, now()); } catch (e) { log(`model file of ${id}: ${(e && e.message) || e}`); }
    showKept(id);
    return wrote;
  }

  /* Shows the notice saved while no window showed the conversation, and removes its file. */
  function showKept(id) {
    const file = fileOf(deps.planDir(), id, NOTICE_SUFFIX);
    let d;
    try { d = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { return; }
    try { fs.unlinkSync(file); } catch (_) { return; }
    if (d && typeof d.text === 'string' && d.text) { try { deps.notify(d.text); } catch (_) { /* not shown */ } }
  }

  function done(msg) {
    const w = msg && waiting.get(msg.id);
    if (w) { waiting.delete(msg.id); w(msg); }
  }

  const answer = (outcome, reason, cur, from) => ({ outcome, reason: String(reason || '').slice(0, 300),
    model: text(cur && cur.model), effort: text(cur && cur.effort), label: text(cur && cur.label) || text(cur && cur.model),
    from: { model: text(from && from.model), effort: text(from && from.effort) } });

  async function setModel(id, { model = '', effort = '', by = {}, shown = false } = {}) {
    if (!SESSION.test(String(id || ''))) return answer('refused', 'that is not a Claude Code conversation\'s session id');
    if (!usable(model) || !usable(effort)) return answer('refused', 'the model and the effort are strings of at most 200 characters');
    if (!model && !effort) return answer('refused', 'name a model, an effort or both');
    const file = fileOf(deps.planDir(), id), rec = read(file);
    const from = rec ? { model: rec.model, effort: rec.effort, label: rec.label }
      : { model: deps.keptModel(id) || '', effort: deps.keptEffort(id) || '' };
    if (model && !deps.modelsOn()) {
      return answer('refused', 'claudeCodePlus.rememberModelPerConversation is off in this window, so a model picked for one '
        + 'conversation would become the model of every conversation', from, from);
    }
    if (effort && !deps.effortsOn()) {
      return answer('refused', 'this window cannot keep an effort level to one conversation: claudeCodePlus.rememberEffortPerConversation '
        + 'is off, or the Claude Code host here lacks the edit for it', from, from);
    }
    const choices = rec && Array.isArray(rec.choices) ? rec.choices : null;
    const target = choices ? choices.find((c) => c.model === (model || from.model)) : null;
    const listing = choices ? '; it can switch to ' + choices.map((c) => c.label + (c.efforts.length ? ` (${c.efforts.join('/')})` : '')).join(', ') : '';
    if (choices && model && !target) return answer('refused', `this conversation cannot switch to ${model}${listing}`, from, from);
    if (effort && target && target.efforts.length && !target.efforts.includes(effort)) {
      return answer('refused', `${target.label} takes ${target.efforts.join(', ')}, not ${effort}${listing}`, from, from);
    }
    if ((!model || model === from.model) && (!effort || effort === from.effort)) return answer('unchanged', '', from, from);
    /* A new model keeps the current effort when it supports that level; otherwise the effort is '', the model's default. */
    const next = { model: model || from.model, label: (target && target.label) || model || from.label || from.model,
      effort: effort || (target && model && model !== from.model && !target.efforts.includes(from.effort) ? '' : from.effort) };
    try {
      if (model) deps.keepModel(id, next.model);
      if (effort) deps.keepEffort(id, next.effort);
    } catch (e) { return answer('failed', `the choice could not be kept: ${(e && e.message) || e}`, from, from); }
    let cur = next;
    if (shown && deps.shownHere(id)) {
      const ask = 'model-' + process.pid + '-' + (++seq);
      const got = new Promise((resolve) => {
        waiting.set(ask, resolve);
        setTimeout(() => { if (waiting.delete(ask)) resolve(null); }, panelMs);
      });
      if (!deps.toPanel(id, { type: 'ccp_model_set', id: ask, sessionId: id, model: model ? next.model : '', effort: effort ? next.effort : '' })) {
        waiting.delete(ask);
        return answer('failed', 'the panel showing the conversation did not take the change; it is kept for the conversation and '
          + 'used when it next opens', next, from);
      }
      const r = await got;
      if (!r || r.ok !== true) {
        return answer('failed', 'the panel showing the conversation did not say what it uses now; the change is kept for the '
          + 'conversation and used when it next opens', next, from);
      }
      cur = { model: text(r.model), label: text(r.label), effort: text(r.effort) };
    }
    const change = { by: text(by.key), byTitle: text(by.title), at: now(), from: { model: from.model, effort: from.effort } };
    changes.set(id.toLowerCase(), { model: cur.model, effort: cur.effort, change });
    const body = { model: cur.model, label: cur.label || cur.model, effort: cur.effort };
    if (choices) body.choices = choices;
    body.change = change;
    try { write(file, body, now()); } catch (e) { log(`model file of ${id}: ${(e && e.message) || e}`); }
    const words = deps.notice(text(by.title), deps.titleOf(id) || id, body.label, body.effort);
    if (shown && deps.shownHere(id)) { try { deps.notify(words); } catch (_) { /* not shown */ } }
    else {
      try { writeAtomic(fileOf(deps.planDir(), id, NOTICE_SUFFIX), JSON.stringify({ text: words, at: now() }) + '\n'); } catch (_) { /* not kept */ }
    }
    log(`supervisor ${by.key || '?'} changed the model of ${id} to ${body.model || 'the default'}${body.effort ? ', effort ' + body.effort : ''}`
      + ` (it was ${from.model || 'the default'}${from.effort ? ', effort ' + from.effort : ''})${shown ? '' : '; it takes effect when the conversation opens'}`);
    return answer('set', '', body, from);
  }

  return { noteState, setModel, done, showKept };
}

module.exports = { create, read, stateOf, fileOf, SUFFIX, NOTICE_SUFFIX, NOTICE, PANEL_MS };
