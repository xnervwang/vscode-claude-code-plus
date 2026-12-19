// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/* The manifest of this release, and what its package carries. */
const test = require('node:test');
const assert = require('node:assert/strict');
const cp = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
/* The last release with features. Its settings stay declared, so that Agent Tower can read what a user set for them with
   inspect(), which in a remote window reads a machine setting only while some extension there declares it. */
const LAST_FULL = 'v1.34.1';

test('the manifest depends on Agent Tower alone, starts at startup and for a link, and contributes only the settings', () => {
  assert.deepEqual(pkg.extensionDependencies, ['xnervwang.agent-tower']);
  assert.deepEqual(pkg.activationEvents, ['onStartupFinished', 'onUri']);
  assert.deepEqual(Object.keys(pkg.contributes), ['configuration']);
  assert.equal(pkg.displayName, 'Claude Code Plus');
  assert.equal(pkg.scripts['vscode:uninstall'], 'node ./uninstall.js');
  assert.ok(fs.existsSync(path.join(ROOT, pkg.main)));
  for (const k of ['agentTower', 'agentPlus', 'agentTowerShell', 'l10n']) assert.equal(Object.prototype.hasOwnProperty.call(pkg, k), false, k);
});

test('the settings are declared as the last full release declared them', (t) => {
  const r = cp.spawnSync('git', ['-C', ROOT, 'show', `${LAST_FULL}:package.json`], { encoding: 'utf8' });
  if (r.status !== 0) {
    if (process.env.CI) assert.fail(`git cannot read ${LAST_FULL}:package.json: ${r.stderr}`);
    t.skip(`no ${LAST_FULL} tag here`);
    return;
  }
  const shape = (conf) => [].concat(conf).flatMap((s) => Object.entries(s.properties || {}).map(([k, v]) =>
    [k, JSON.stringify([v.type, v.default, v.scope, v.enum, v.minimum, v.maximum, v.items])]));
  assert.deepEqual(shape(pkg.contributes.configuration), shape(JSON.parse(r.stdout).contributes.configuration));
});

test('the package carries the entry points, the cleanup, the link handler and nothing else', () => {
  const pack = require('../../build/pack-vsix');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ccp-shell-pack-'));
  pack.stage(ROOT, dir, pack.listedIn(ROOT));
  const files = [];
  const walk = (rel) => {
    for (const n of fs.readdirSync(path.join(dir, 'extension', rel)).sort()) {
      const p = rel ? `${rel}/${n}` : n;
      if (fs.statSync(path.join(dir, 'extension', p)).isDirectory()) walk(p); else files.push(p);
    }
  };
  walk('');
  assert.deepEqual(files, ['LICENSE.txt', 'README.md', 'extension.js', 'images/icon.png', 'package.json',
    'src/cleanup.js', 'src/files.js', 'src/installed-copies.js', 'src/open-link.js', 'src/patch-target.js', 'src/registration.js',
    'src/restore-targets.js', 'src/update-hold-pin.js', 'uninstall.js']);
});

test('every module the package carries is loaded by the entry points', () => {
  require('../../extension');
  const loaded = new Set(Object.keys(require.cache).filter((k) => k.startsWith(path.join(ROOT, 'src'))));
  for (const f of fs.readdirSync(path.join(ROOT, 'src'))) assert.ok(loaded.has(path.join(ROOT, 'src', f)), `src/${f} is not used`);
});
