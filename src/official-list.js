// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Whether Claude Code's own session list is shown (claudeCodePlus.hideOfficialSessionList).
 *
 * Claude Code shows its session list's container and view while the context key claude-vscode.sessionsListEnabled is
 * true, and sets it to true once, as it activates. This extension depends on Claude Code and so activates after it:
 * setting the key to false then hides the list until Claude Code activates again, and turning the setting off sets it
 * back to true. Nothing in Claude Code opens that view by itself. The Session history at the top of a conversation is
 * part of the conversation's page, which the key does not touch.
 *
 * From 2.1.334 neither the container nor the view has a when clause, and Claude Code sets the key no more. Patching its
 * package.json (src/manifest.js) gives the view one on HIDDEN_KEY, a key of this extension's own, so the setting sets that
 * key too. The patched manifest is read from the next window start on; until then the question below is not asked.
 */
const KEY = 'claude-vscode.sessionsListEnabled';
const HIDDEN_KEY = require('./manifest').HIDDEN_KEY;
const VIEW = 'claudeVSCodeSessionsList';
const SETTING = 'hideOfficialSessionList';
/* globalState: set once the question below has been answered, whatever the answer. */
const ASKED = 'officialSessionListAsked';
const QUESTION = 'Agent Plus now lists your Claude Code conversations. Hide Claude Code\'s own session list? You can change this later with the setting Claude Code Plus: Hide Official Session List.';
const HIDE = 'Hide It';
const KEEP = 'Keep It';

function create({ execute, hidden, log = () => {} }) {
  let hiding = false;
  const set = (shown) => Promise.resolve()
    .then(() => execute('setContext', HIDDEN_KEY, !shown))
    .then(() => execute('setContext', KEY, shown))
    .catch((e) => log(`official session list: setting ${HIDDEN_KEY} and ${KEY} failed: ${(e && e.message) || e}`));
  return {
    apply() {
      let want = false;
      try { want = hidden() === true; } catch (_) { want = false; }
      if (want === hiding) return Promise.resolve(false);
      hiding = want;
      return set(!want).then(() => true);
    },
    dispose() {
      if (!hiding) return Promise.resolve(false);
      hiding = false;
      return set(true).then(() => true);
    },
    get hiding() { return hiding; },
  };
}

/* Whether Claude Code, from the package.json this window read, shows its session list only while KEY is true or while
   HIDDEN_KEY is false, so that the setting can hide it. False for a manifest that cannot be read. */
function gated(manifest) {
  const views = manifest && manifest.contributes && manifest.contributes.views;
  if (!views || typeof views !== 'object') return false;
  for (const list of Object.values(views)) {
    if (!Array.isArray(list)) continue;
    const view = list.find((v) => v && v.id === VIEW);
    if (view) return typeof view.when === 'string' && (view.when.includes(KEY) || view.when.includes(HIDDEN_KEY));
  }
  return false;
}

/* The note above Agent Plus's session list that asks the question (sessionsNotice in its protocol). Its two buttons run
   `command` with 'hide' or 'keep'. Null once the question has been answered, while the list is hidden anyway, or while
   the installed Claude Code cannot hide it (`works` false). */
function notice({ state, command, hidden = () => false, works = () => true, t = (s) => s }) {
  if (state.get(ASKED) === true) return null;
  try { if (works() !== true) return null; } catch (_) { return null; }
  try { if (hidden() === true) return null; } catch (_) { /* asked */ }
  return { text: t(QUESTION), actions: [{ label: t(HIDE), command, arguments: ['hide'] }, { label: t(KEEP), command, arguments: ['keep'] }] };
}

/* Records a press of one of the note's buttons before acting on it, so a second window's note goes too; 'hide' then
   turns the setting on. Resolves to 'hidden', 'kept' or 'asked before'. */
async function answer({ state, pick, hide }) {
  if (state.get(ASKED) === true) return 'asked before';
  await state.update(ASKED, true);
  if (pick === 'hide') { await hide(); return 'hidden'; }
  return 'kept';
}

module.exports = { KEY, HIDDEN_KEY, VIEW, SETTING, ASKED, QUESTION, HIDE, KEEP, create, gated, notice, answer };
