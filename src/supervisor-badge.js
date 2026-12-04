// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * What a Claude Code panel needs to draw the badge on a supervisor's message (src/page/97-supervisor-rows.js) and the
 * label on a message another conversation sent (src/page/98-peer-messages.js): claudeCodePlus.supervisorBadgeLanguage,
 * VS Code's display language, and the words. The setting can fix both to Chinese whatever the display language is, and
 * vscode.l10n gives only the words in the display language, so the Chinese words are read from the translations in
 * src/l10n. src/webview.js carries all three to the page in the live stylesheet. No editor API here: the tests load it
 * directly.
 */
const fs = require('fs');
const path = require('path');

const SETTING = 'supervisorBadgeLanguage';
const CHOICES = ['auto', 'chinese', 'english'];
const SENT = 'Instruction from supervisor {0}';
const OPEN = 'Open the supervisor';
/* The label on a message a supervisor sent with SendMessage, which is not the user's, and on one another conversation
   sent; {0} is the sender's title. */
const PEER_SUP = 'Message from supervisor {0} \u00b7 not from you';
const PEER = 'Message from {0}';
/* The l10n keys of the words. */
const KEYS = [SENT, OPEN, PEER_SUP, PEER];
const L10N_DIR = path.join(__dirname, 'l10n');
const SCRIPTS = { 'zh-cn': 'bundle.l10n.zh-cn.json', 'zh-tw': 'bundle.l10n.zh-tw.json' };

/* claudeCodePlus.supervisorBadgeLanguage as 'zh', 'en' or 'auto'. */
const choiceOf = (v) => (v === 'chinese' ? 'zh' : v === 'english' ? 'en' : 'auto');
/* A language tag such as en or zh-cn, or ''; nothing else may reach the stylesheet. */
const uiOf = (v) => (/^[a-z]{2,3}(?:-[a-z0-9]{2,8}){0,3}$/i.test(String(v || '')) ? String(v).toLowerCase() : '');

/* { en, 'zh-cn', 'zh-tw' }, each { sent, open, peerSup, peer }; a translation that cannot be read is left out, and one
   that lost a placeholder lacks those words, and the page shows English in their place. */
let kept = null;
const hasPlace = (v) => typeof v === 'string' && v.includes('{0}');
function words(dir = L10N_DIR) {
  if (kept && dir === L10N_DIR) return kept;
  const out = { en: { sent: SENT, open: OPEN, peerSup: PEER_SUP, peer: PEER } };
  for (const [lang, file] of Object.entries(SCRIPTS)) {
    try {
      const b = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')), set = {};
      if (hasPlace(b[SENT]) && typeof b[OPEN] === 'string' && b[OPEN].trim()) Object.assign(set, { sent: b[SENT], open: b[OPEN] });
      if (hasPlace(b[PEER_SUP]) && hasPlace(b[PEER])) Object.assign(set, { peerSup: b[PEER_SUP], peer: b[PEER] });
      if (Object.keys(set).length) out[lang] = set;
    } catch (_) { /* English instead */ }
  }
  if (dir === L10N_DIR) kept = out;
  return out;
}

/* [setting, display language, words]. */
const live = (choice, ui, { dir } = {}) => [choiceOf(choice), uiOf(ui), words(dir)];

module.exports = { SETTING, CHOICES, SENT, OPEN, PEER_SUP, PEER, KEYS, choiceOf, uiOf, words, live };
