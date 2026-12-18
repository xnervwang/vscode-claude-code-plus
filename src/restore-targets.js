// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * The three files of Claude Code that earlier releases of this extension patched, and how each is put back.
 *
 * Earlier releases patched Claude Code's panel page (webview/index.js), its extension host (extension.js) and its
 * manifest (package.json). Before the first write to each, they saved the untouched original beside it under a fixed
 * suffix, and a restore moves that backup over the file in one rename (src/patch-target.js). The panel patch also wrote
 * a stylesheet, a revision image and one stylesheet per conversation into the panel's folder; those go too. Releases
 * up to 1.32.1 went by the name Claude Code Extras and used their own marks and suffixes, so a backup found only under
 * the earlier suffix is carried to the current one first.
 *
 * A backup is put back only when it carries no mark of a patch and reads as a whole file of its kind: a backup cut short
 * by a full disk would leave Claude Code unable to start. A patched file with no usable backup is left as it is; the
 * next update of Claude Code replaces it.
 *
 * The marks, suffixes and file names here are the ones those releases wrote. They never change again.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { patchTarget } = require('./patch-target');
const { writeAtomic } = require('./files');

const PANEL = {
  marks: ['/* CLAUDE-CODE-PLUS-WEBVIEW ', '/* CLAUDE-CODE-EXTRAS-WEBVIEW '],
  suffix: '.claude-code-plus-webview.bak',
  earlierSuffix: '.claude-code-extras-webview.bak',
  /* The stylesheet and revision image the panel patch read its settings from, and their names up to 1.32.1. */
  live: ['claude-code-plus.css', 'claude-code-plus.rev.svg'],
  perConversation: /^claude-code-plus\.effort\.[0-9a-f-]{36}\.css$/i,
  earlierLive: /^claude-code-extras\.(?:css|rev\.svg|effort\.[0-9a-f-]{36}\.css)$/i,
};
const HOST = {
  marks: ['/* CLAUDE-CODE-PLUS-HOST v', '/* CLAUDE-CODE-EXTRAS-HOST v'],
  suffix: '.claude-code-plus-host.bak',
  earlierSuffix: '.claude-code-extras-host.bak',
};
const MANIFEST = {
  marks: ['"claudeCodePlusManifestPatch"'],
  suffix: '.claude-code-plus-manifest.bak',
};

const panelFile = (dir) => path.join(dir, 'webview', 'index.js');
const hostFile = (dir) => path.join(dir, 'extension.js');
const manifestFile = (dir) => path.join(dir, 'package.json');

/* Whether `text` parses as a script. Claude Code's panel bundle uses import.meta, which only a module may use, and has
   no import or export statement, so it is parsed as a script with an object in place of import.meta. */
function wholeScript(text, filename) {
  if (!text) return false;
  try { new vm.Script(text.replace(/\bimport\.meta\b/g, '({url:""})'), { filename }); return true; } catch (_) { return false; }
}

function wholeManifest(text) {
  try { const m = JSON.parse(text); return !!m && m.name === 'claude-code' && typeof m.contributes === 'object'; } catch (_) { return false; }
}

/* patchTarget() builds a patcher as well; only its restore() is used here, so nothing is ever patched. */
const restoreOnly = (spec) => patchTarget(Object.assign({
  mark: spec.anyMark[0],
  transform: () => ({ error: 'this release only restores' }),
}, spec)).restore;

const removeFile = (file) => { try { fs.unlinkSync(file); return true; } catch (_) { return false; } };

/* The panel patch's live files go whether or not a backup is there to put back. */
function dropLive(dir) {
  const folder = path.join(dir, 'webview');
  let names = [];
  try { names = fs.readdirSync(folder); } catch (_) { return; }
  for (const n of names) {
    if (PANEL.live.includes(n) || PANEL.perConversation.test(n) || PANEL.earlierLive.test(n)) removeFile(path.join(folder, n));
  }
}

/*
 * A backup found only under the earlier suffix is copied to the current one, and the earlier one is deleted only after
 * the restore has used the copy: until then it is the only original left.
 */
function withEarlierBackup(file, earlierSuffix, suffix, restore) {
  const carried = !fs.existsSync(file + suffix) && fs.existsSync(file + earlierSuffix);
  if (carried) {
    try { writeAtomic(file + suffix, fs.readFileSync(file + earlierSuffix, 'utf8')); } catch (_) { /* restore() then finds no backup */ }
  }
  const r = restore();
  if (carried && !fs.existsSync(file + suffix)) removeFile(file + earlierSuffix);
  return r;
}

const panelRestore = restoreOnly({
  file: panelFile, anyMark: PANEL.marks, backupSuffix: PANEL.suffix, usableBackup: (t) => wholeScript(t, 'index.js'),
  beforeRestore: dropLive, say: { badBackup: 'backup is empty or cut off; not restored' },
});
const hostRestore = restoreOnly({
  file: hostFile, anyMark: HOST.marks, backupSuffix: HOST.suffix, usableBackup: (t) => wholeScript(t, 'extension.js'),
  say: { badBackup: 'backup is empty or cut off; not restored' },
});
const manifestRestore = restoreOnly({
  file: manifestFile, anyMark: MANIFEST.marks, backupSuffix: MANIFEST.suffix, usableBackup: wholeManifest,
  say: { badBackup: 'backup does not parse as Claude Code\'s manifest; not restored' },
});

/*
 * VS Code reads the manifests of installed extensions from a cache it keeps while extensions.json, beside the installs,
 * keeps the modification time it had when the cache was written. Moving that time to now makes the next window start
 * read the restored manifest; the file's content is left as it is.
 */
function touchList(dir) {
  try { const now = new Date(); fs.utimesSync(path.join(path.dirname(dir), 'extensions.json'), now, now); } catch (_) { /* no list */ }
}

const TARGETS = [
  { name: 'Claude Code panel', file: panelFile, restore: (dir) => withEarlierBackup(panelFile(dir), PANEL.earlierSuffix, PANEL.suffix, () => panelRestore(dir)) },
  { name: 'Claude Code host', file: hostFile, restore: (dir) => withEarlierBackup(hostFile(dir), HOST.earlierSuffix, HOST.suffix, () => hostRestore(dir)) },
  {
    name: 'Claude Code manifest', file: manifestFile,
    restore: (dir) => { const r = manifestRestore(dir); if (r.changed) touchList(dir); return r; },
  },
];

/** Every Claude Code install in an extensions folder: the version in use and any left beside it. */
function findInstalls(extensionsDir) {
  let names = [];
  try { names = fs.readdirSync(extensionsDir); } catch (_) { return []; }
  return names.filter((n) => n.toLowerCase().startsWith('anthropic.claude-code-')).map((n) => path.join(extensionsDir, n));
}

/** Put back every patched file of every Claude Code install in `roots`. Synchronous; returns one result per file. */
function restoreAll(roots) {
  const done = [];
  for (const root of roots) {
    for (const dir of findInstalls(root)) {
      for (const t of TARGETS) {
        try { done.push(Object.assign({ dir, name: t.name }, t.restore(dir))); }
        catch (e) { done.push({ dir, name: t.name, changed: false, message: (e && e.message) || String(e) }); }
      }
    }
  }
  return done;
}

module.exports = { PANEL, HOST, MANIFEST, TARGETS, findInstalls, restoreAll, wholeScript, wholeManifest, panelFile, hostFile, manifestFile };
