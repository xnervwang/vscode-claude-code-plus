// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Each Claude Code conversation's model file, and a supervisor's change of its model (Agent Plus's protocol, "Model
 * files" and "Changing a conversation's model").
 *
 * <session id>.model.json beside the conversation's plan says what the conversation uses from its next message: the
 * model as Claude Code's picker keeps it, the name the picker shows, the effort, and the models it can switch to with
 * the efforts each takes. A supervisor's list each turn and steward-peek read it. The panel showing the conversation
 * posts these whenever they change (src/page/96-model-state.js), and noteState() writes the file from them, unless
 * nothing but writtenAt would change.
 *
 * setModel() is this source's part of Agent Plus's setModel(): a supervisor's request, which the window showing the
 * supervisor has checked came from the user (src/relay.js), for the conversation to use another model or effort. The
 * choice is kept as the conversation's own (src/model-memory.js, src/effort-memory.js), so that it holds when the
 * conversation next opens, and a panel showing it here picks it at once, as a person would in the picker; a turn
 * running then keeps its model. The file then records the change as `change`, which stays until the user picks a
 * model or effort there. A notice says so in the window that shows the conversation; when none does, the notice is
 * kept beside the plan and shown the next time a panel here shows the conversation.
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
/* The notice's words, passed to vscode.l10n.t: by the supervisor's title, the conversation's title, the model's label and the effort. */
const NOTICE = {
  effort: 'Supervisor "{0}" changed the model of "{1}" to {2}, effort {3}, as you asked.',
  plain: 'Supervisor "{0}" changed the model of "{1}" to {2}, as you asked.',
};
/* How long setModel() waits for the panel to say what its picker shows after the change. Agent Plus waits 12 seconds. */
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

/* The fields a page posted, cleaned: { model, label, effort, choices? }. */
function stateOf(st) {
  if (!st || typeof st !== 'object') return null;
  const model = text(st.model), out = { model, label: text(st.label) || model, effort: text(st.effort) };
  const choices = choicesOf(st.choices);
  if (choices) out.choices = choices;
  return out;
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* Writes the file for `body` (all but format, agent and writtenAt) unless that is what it already says. */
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
 * keptModel(id) and keptEffort(id) (what is kept now, or ''), keepModel(id, model) and keepEffort(id, effort),
 * toPanel(id, message) (true when a panel here took it), shownHere(id), titleOf(id), notify(text), notice(by, title,
 * label, effort) (the notice's words), log(line), now(), and panelMs for tests.
 */
function create(deps) {
  const now = () => (typeof deps.now === 'function' ? deps.now() : Date.now());
  const log = (l) => { try { deps.log(l); } catch (_) { /* no channel */ } };
  /* Per conversation, the change a supervisor made that the file should keep while it holds: { model, effort, change }. */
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
    /* The change stays while the conversation uses what it set; a pick of anything else is the user's. */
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

  /* The notice kept for a conversation that no window showed when its model was changed. */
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
    /* A new model keeps the effort when it takes that effort; one that takes none, or another set, starts at its own. */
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
      if (!deps.toPanel(id, { type: 'cce_model_set', id: ask, sessionId: id, model: model ? next.model : '', effort: effort ? next.effort : '' })) {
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
