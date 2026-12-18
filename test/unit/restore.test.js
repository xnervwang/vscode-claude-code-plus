// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/* Putting back the Claude Code files earlier releases patched (src/restore-targets.js). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const t = require('../../src/restore-targets');
const h = require('./helpers');

const read = (f) => fs.readFileSync(f);
const shipped = (dir) => {
  assert.deepEqual(read(t.panelFile(dir)), Buffer.from(h.OFFICIAL.panel));
  assert.deepEqual(read(t.hostFile(dir)), Buffer.from(h.OFFICIAL.host));
  assert.deepEqual(read(t.manifestFile(dir)), Buffer.from(h.OFFICIAL.manifest));
  assert.deepEqual(fs.readdirSync(path.join(dir, 'webview')), ['index.js']);
  assert.deepEqual(fs.readdirSync(dir).sort(), ['extension.js', 'package.json', 'webview']);
};

test('a patched install is put back byte for byte, its backups and live files gone', () => {
  const root = h.tmp('restore');
  const dir = h.patch(h.claudeInstall(root));
  const list = h.write(path.join(root, 'extensions.json'), '[]');
  const old = new Date('2026-01-01T00:00:00Z');
  fs.utimesSync(list, old, old);
  const r = t.restoreAll([root]);
  assert.deepEqual(r.map((x) => [x.name, x.changed]), [['Claude Code panel', true], ['Claude Code host', true], ['Claude Code manifest', true]]);
  shipped(dir);
  assert.equal(fs.readFileSync(list, 'utf8'), '[]');
  assert.ok(fs.statSync(list).mtimeMs > old.getTime(), 'extensions.json gets a new time so the next start reads the manifest');
});

test('a second restore finds nothing to do and changes nothing', () => {
  const root = h.tmp('again');
  const dir = h.patch(h.claudeInstall(root));
  t.restoreAll([root]);
  const before = h.treeHash(root);
  const r = t.restoreAll([root]);
  assert.ok(r.every((x) => !x.changed && x.message === 'nothing to restore'));
  assert.deepEqual(h.treeHash(root), before);
  shipped(dir);
});

test('an install patched by a release named Claude Code Extras is put back from its earlier backups', () => {
  const root = h.tmp('earlier');
  const dir = h.patch(h.claudeInstall(root), { earlier: true });
  const r = t.restoreAll([root]);
  assert.deepEqual(r.map((x) => x.changed), [true, true, false]);
  shipped(dir);
});

test('of two versions side by side, only the patched one is touched', () => {
  const root = h.tmp('two');
  const older = h.patch(h.claudeInstall(root, '2.1.347'));
  const newer = h.claudeInstall(root, '2.1.349');
  const untouched = h.treeHash(newer);
  t.restoreAll([root]);
  shipped(older);
  assert.deepEqual(h.treeHash(newer), untouched);
});

test('a backup that carries a mark itself, or is cut short, is not put back', () => {
  const root = h.tmp('bad');
  const dir = h.patch(h.claudeInstall(root));
  fs.writeFileSync(t.panelFile(dir) + t.PANEL.suffix, `${t.PANEL.marks[0]}v39 */\n${h.OFFICIAL.panel}`);
  fs.writeFileSync(t.hostFile(dir) + t.HOST.suffix, '"use strict";\nexports.activate = function () {');
  fs.writeFileSync(t.manifestFile(dir) + t.MANIFEST.suffix, '{"name": "claude-code", "contr');
  const before = h.treeHash(dir);
  const r = t.restoreAll([root]);
  assert.deepEqual(r.map((x) => [x.changed, x.message]), [
    [false, 'backup is itself patched; not restored'],
    [false, 'backup is empty or cut off; not restored'],
    [false, 'backup does not parse as Claude Code\'s manifest; not restored'],
  ]);
  for (const f of [t.panelFile(dir), t.hostFile(dir), t.manifestFile(dir)]) assert.equal(h.treeHash(dir)[path.relative(dir, f)], before[path.relative(dir, f)]);
});

test('a patched file with no backup is left as it is', () => {
  const root = h.tmp('nobackup');
  const dir = h.patch(h.claudeInstall(root));
  fs.renameSync(t.hostFile(dir) + t.HOST.suffix, path.join(root, 'aside'));
  const patched = read(t.hostFile(dir));
  const r = t.restoreAll([root]);
  assert.equal(r[1].changed, false);
  assert.deepEqual(read(t.hostFile(dir)), patched);
});

test('an extensions folder without Claude Code, or missing, gives nothing', () => {
  assert.deepEqual(t.restoreAll([h.tmp('empty'), path.join(h.tmp('gone'), 'nothing')]), []);
});
