// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Claude Code's package.json, patched so that claudeCodePlus.hideOfficialSessionList can hide its session list.
 *
 * Up to Claude Code 2.1.333 the list's view shows while the context key claude-vscode.sessionsListEnabled is true, and
 * the setting turns that key off (Claude Code Plus's src/official-list.js). From 2.1.334 the view has no when clause,
 * so no context key reaches it; this file adds a when clause back: it tests the negation of
 * claudeCodePlus.officialListHidden, a key Claude Code Plus sets to true when `claudeCodePlus.hideOfficialSessionList`
 * is on, so the list stays shown while the key is unset, and the key is unset while Claude Code Plus is disabled. On
 * the older builds the view's declaration is left as it is.
 *
 * VS Code reads the manifests of installed extensions when a window starts, from a cache it keeps while the extensions
 * list file (extensions.json, beside the installs) keeps the modification time it had when the cache was written, and
 * checks the cache against the extension folders only after the window has started. A changed package.json is therefore
 * read at the next start only once the time of extensions.json has moved, so each write of the patched manifest and
 * each restore of the original sets the time of extensions.json to now without changing that file's content.
 *
 * The mark that says the manifest is patched is a property of its top object, since JSON has no comments.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { patchTarget } = require('./patch-target');
const { applyEdits } = require('./edits');
const { writeAtomic } = require('./files');
const filePart = require('./file-part');

const VERSION = 1;
const MARK_KEY = 'claudeCodePlusManifestPatch';
const ANY_MARK = `"${MARK_KEY}"`;
const BACKUP_SUFFIX = '.claude-code-plus-manifest.bak';
const TMP_SUFFIX = '.claude-code-plus-manifest.tmp';
/* True while this extension hides the list; the when clause added to the view is its negation. */
const HIDDEN_KEY = 'claudeCodePlus.officialListHidden';

const EDITS = [
  {
    name: 'session list view follows claudeCodePlus.officialListHidden',
    group: 'session-list',
    shapes: [
      {
        note: '2.1.334 and later: the view has no when clause',
        re: /("id": "claudeVSCodeSessionsList",)(\r?\n)([ \t]*)("name": "[^"\r\n]*"\r?\n[ \t]*\})/g,
        to: `$1$2$3"when": "!${HIDDEN_KEY}",$2$3$4`,
      },
      {
        note: 'up to 2.1.333: the view shows while claude-vscode.sessionsListEnabled, which src/official-list.js sets; nothing changes',
        re: /"id": "claudeVSCodeSessionsList",\s*"name": "[^"\r\n]*",\s*"when": "claude-vscode\.sessionsListEnabled"/g,
        to: '$&',
      },
    ],
  },
];

/* The mark carries a digest of EDITS, so a change to the edits patches the file again. */
const MARK = `${ANY_MARK}: "v${VERSION}-` + crypto.createHash('sha256')
  .update(JSON.stringify(EDITS.map((e) => e.shapes.map((x) => [x.re.source, x.to])))).digest('hex').slice(0, 12) + '"';

const manifestFile = (dir) => path.join(dir, 'package.json');

function patchSource(src) {
  if (src.includes(ANY_MARK)) return { error: 'the manifest to patch already carries a patch' };
  /* The manifest has one group (src/edit-groups.js), so it is patched whole or not at all. */
  const r = applyEdits(src, require('./edit-groups').withForced(EDITS), 'Claude Code');
  if (r.error) return { error: r.error };
  const top = /^\{(\r?\n)([ \t]*)/.exec(r.out);
  if (!top) return { error: 'package.json does not start with an object on its own line' };
  const out = `{${top[1]}${top[2]}${MARK},${top[1]}${top[2]}` + r.out.slice(top[0].length);
  try { JSON.parse(out); } catch (err) { return { error: `patched package.json does not parse: ${err.message}` }; }
  return { out, chosen: r.chosen };
}

/* A backup cut short would leave Claude Code without a manifest VS Code can read. */
function usableBackup(text) {
  try { const m = JSON.parse(text); return !!m && m.name === 'claude-code' && typeof m.contributes === 'object'; } catch (_) { return false; }
}

/* Moves the modification time of extensions.json to now, so the next window start reads the manifests again instead of
   its cache. Nothing is written when the file is not there. */
function touchList(dir) {
  const list = path.join(path.dirname(dir), 'extensions.json');
  try { const now = new Date(); fs.utimesSync(list, now, now); return true; } catch (_) { return false; }
}

const target = patchTarget({
  file: manifestFile, mark: MARK, anyMark: ANY_MARK, backupSuffix: BACKUP_SUFFIX, tmpTag: TMP_SUFFIX,
  transform: patchSource, usableBackup,
  /* patchSource makes the mark the top object's first property. */
  quickPatched: (dir, file) => filePart.head(file, 4096).includes(MARK),
  say: {
    missing: (file) => `Claude Code manifest not found at ${file}`,
    noBackup: 'an older manifest patch is present but its backup is missing; reinstall Claude Code',
    markedBackup: 'an older manifest patch is present and its backup carries one too; reinstall Claude Code',
    badBackup: 'backup does not parse as Claude Code\'s manifest; not restored',
  },
});

function apply(dir) {
  const r = target.apply(dir);
  if (r.changed) touchList(dir);
  return r;
}

function restore(dir) {
  const r = target.restore(dir);
  if (r.changed) touchList(dir);
  return r;
}

module.exports = {
  id: 'anthropic.claude-code', name: 'Claude Code manifest',
  VERSION, MARK, ANY_MARK, BACKUP_SUFFIX, EDITS, HIDDEN_KEY,
  patchSource, usableBackup, touchList, status: target.status, apply, restore,
  targetFile: manifestFile, findInstalls: require('./webview').findInstalls,
};
