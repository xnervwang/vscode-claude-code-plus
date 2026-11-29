// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * What a Claude Code panel needs to draw the badge on a supervisor's message (src/page/97-supervisor-rows.js):
 * claudeCodePlus.supervisorBadgeLanguage, VS Code's display language, the badge's words, and
 * claudeCodePlus.longSupervisorMessages, which says whether a supervisor's long messages are folded. The setting can
 * fix the badge to Chinese whatever the display language is, and vscode.l10n gives only the display language's words,
 * so the Chinese words are read from the translations in src/l10n. src/webview.js carries all four to the page in the
 * live stylesheet. No editor API here: the tests load it directly.
 */
const fs = require('fs');
const path = require('path');

const SETTING = 'supervisorBadgeLanguage';
const CHOICES = ['auto', 'chinese', 'english'];
const FOLD_SETTING = 'longSupervisorMessages';
const FOLD_CHOICES = ['fold', 'showAll'];
const SENT = 'Instruction from supervisor {0}';
const OPEN = 'Open the supervisor';
/* The l10n keys of the badge's words. */
const KEYS = [SENT, OPEN];
const L10N_DIR = path.join(__dirname, 'l10n');
const SCRIPTS = { 'zh-cn': 'bundle.l10n.zh-cn.json', 'zh-tw': 'bundle.l10n.zh-tw.json' };

/* claudeCodePlus.longSupervisorMessages as 'all', to show a long message whole, or 'fold'. */
const foldOf = (v) => (v === 'showAll' ? 'all' : 'fold');
/* claudeCodePlus.supervisorBadgeLanguage as 'zh', 'en' or 'auto'. */
const choiceOf = (v) => (v === 'chinese' ? 'zh' : v === 'english' ? 'en' : 'auto');
/* A language tag such as en or zh-cn, or ''; nothing else may reach the stylesheet. */
const uiOf = (v) => (/^[a-z]{2,3}(?:-[a-z0-9]{2,8}){0,3}$/i.test(String(v || '')) ? String(v).toLowerCase() : '');

/* { en, 'zh-cn', 'zh-tw' }, each { sent, open }; a translation that cannot be read, or lost its placeholder, is left out
   and the page shows English in its place. */
let kept = null;
function words(dir = L10N_DIR) {
  if (kept && dir === L10N_DIR) return kept;
  const out = { en: { sent: SENT, open: OPEN } };
  for (const [lang, file] of Object.entries(SCRIPTS)) {
    try {
      const b = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
      if (typeof b[SENT] === 'string' && b[SENT].includes('{0}') && typeof b[OPEN] === 'string' && b[OPEN].trim()) {
        out[lang] = { sent: b[SENT], open: b[OPEN] };
      }
    } catch (_) { /* English instead */ }
  }
  if (dir === L10N_DIR) kept = out;
  return out;
}

/* [setting, display language, words, fold setting], as src/webview.js writes them into the live stylesheet. */
const live = (choice, ui, { dir, fold } = {}) => [choiceOf(choice), uiOf(ui), words(dir), foldOf(fold)];

module.exports = { SETTING, CHOICES, FOLD_SETTING, FOLD_CHOICES, SENT, OPEN, KEYS, choiceOf, uiOf, foldOf, words, live };
