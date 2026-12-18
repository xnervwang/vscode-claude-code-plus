// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/* The whole cleanup over a made-up machine (src/cleanup.js): what it takes back, where it leaves things, and that no
   data changes. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const cleanup = require('../../src/cleanup');
const reg = require('../../src/registration');
const targets = require('../../src/restore-targets');
const h = require('./helpers');

delete process.env.VSCODE_EXTENSIONS;

/* A copy of an extension in `root`: this release (it depends on Agent Tower), an earlier one, or the old id's last one. */
function copy(root, id, version, deps) {
  const [publisher, name] = id.split('.');
  const dir = path.join(root, `${id}-${version}`);
  h.writeJson(path.join(dir, 'package.json'), { name, publisher, version, extensionDependencies: deps });
  return dir;
}
const shell = (root) => copy(root, 'xnervwang.claude-code-plus', '1.35.0', ['xnervwang.agent-tower']);
const full = (root) => copy(root, 'xnervwang.claude-code-plus', '1.34.1', ['anthropic.claude-code', 'xnervwang.agent-plus']);

/* A machine with a remote server's extensions folder holding this release and a patched Claude Code, the plugin
   registered, a pin recorded, and the data earlier releases kept. */
function machine() {
  const home = h.tmp('machine');
  const exts = path.join(home, '.vscode-server', 'extensions');
  const claude = h.patch(h.claudeInstall(exts));
  const own = shell(exts);
  h.writeJson(path.join(exts, 'extensions.json'), [
    { identifier: { id: 'anthropic.claude-code' }, version: '2.1.347', relativeLocation: path.basename(claude), metadata: { pinned: true, installedTimestamp: 1 } },
    { identifier: { id: 'xnervwang.claude-code-plus' }, version: '1.35.0', relativeLocation: path.basename(own), metadata: {} },
  ]);
  h.writeJson(path.join(exts, '.update-hold-xnervwang.claude-code-plus.json'), { target: 'anthropic.claude-code', version: '2.1.347', at: 1 });
  const storage = path.join(home, '.vscode-server', 'data', 'User', 'globalStorage');
  const config = path.join(home, '.claude');
  h.registered(config, { staged: path.join(storage, 'xnervwang.claude-code-plus', 'work-plan-plugin'), towerStaged: path.join(storage, 'xnervwang.agent-tower', 'claude-plugin') });
  const data = [
    h.write(path.join(storage, 'xnervwang.claude-code-plus', 'session-pins.json'), `{"pinned":["${h.SESSION}"],"times":{}}\n`),
    h.write(path.join(storage, 'xnervwang.claude-code-plus', 'session-colors.json'), `{"colors":{"${h.SESSION}":"green"}}\n`),
    h.write(path.join(storage, 'xnervwang.claude-code-plus', 'models', `${h.SESSION}.json`), '{"v":1,"model":"opus","at":1}'),
    h.write(path.join(storage, 'xnervwang.claude-code-plus', 'work-plan-plugin', 'agent-work-plan', 'hooks', 'hooks.json'), '{"hooks":{}}\n'),
    h.write(path.join(config, 'agent-work-plan-plans-20261201-100000', `${h.SESSION}.json`), '{"rows":[]}\n'),
    h.write(path.join(home, '.agent-work-plan', 'attention', `${h.SESSION}.json`), '{}\n'),
    h.write(path.join(home, '.agent-plus', 'switch.json'), '{"format":1,"parts":{}}\n'),
  ];
  fs.symlinkSync('agent-work-plan-claude-code-plus', path.join(config, 'plugins', 'data', 'agent-work-plan-claude-code-extras'));
  const dataRoots = [path.join(storage, 'xnervwang.claude-code-plus'), path.join(config, 'plugins', 'data'), path.join(config, 'agent-work-plan-plans-20261201-100000'),
    path.join(home, '.agent-work-plan'), path.join(home, '.agent-plus')];
  return { home, exts, claude, own, config, data, dataRoots };
}
const hashAll = (dirs) => dirs.map((d) => h.treeHash(d));
const run = (m) => cleanup.run({ extensionsDir: m.exts, home: m.home, env: {} });

test('everything is taken back and no data changes', () => {
  const m = machine();
  const before = hashAll(m.dataRoots);
  const r = run(m);
  assert.deepEqual(r.restored.map((x) => x.changed), [true, true, true]);
  assert.equal(fs.readFileSync(targets.panelFile(m.claude), 'utf8'), h.OFFICIAL.panel);
  assert.match(r.unpinned, /^unpinned anthropic\.claude-code 2\.1\.347/);
  const list = h.readJson(path.join(m.exts, 'extensions.json'));
  assert.deepEqual(list[0].metadata, { installedTimestamp: 1 });
  assert.equal(fs.existsSync(path.join(m.exts, '.update-hold-xnervwang.claude-code-plus.json')), false);
  assert.deepEqual(Object.keys(h.readJson(reg.files(m.config).known)), ['agent-tower']);
  assert.deepEqual(hashAll(m.dataRoots), before);
  const lines = cleanup.describe(r);
  assert.equal(lines.filter((l) => / restored in /.test(l)).length, 3);
});

test('a second run changes nothing anywhere', () => {
  const m = machine();
  run(m);
  const before = h.treeHash(m.home);
  const r = run(m);
  assert.deepEqual(cleanup.describe(r), []);
  assert.deepEqual(h.treeHash(m.home), before);
});

test('Claude Code in another editor\'s folder is put back when no earlier release is installed there', () => {
  const m = machine();
  const other = h.patch(h.claudeInstall(path.join(m.home, '.vscode', 'extensions')));
  run(m);
  assert.equal(fs.readFileSync(targets.hostFile(other), 'utf8'), h.OFFICIAL.host);
});

test('a folder where an earlier release is still installed is left, and the plugin stays registered', () => {
  const m = machine();
  const otherRoot = path.join(m.home, '.vscode-insiders', 'extensions');
  const other = h.patch(h.claudeInstall(otherRoot));
  full(otherRoot);
  const patched = h.treeHash(other);
  const records = h.treeHash(path.join(m.config, 'plugins'));
  const r = run(m);
  assert.deepEqual(r.plan.held, [path.resolve(otherRoot)]);
  assert.deepEqual(h.treeHash(other), patched);
  assert.deepEqual(h.treeHash(path.join(m.config, 'plugins')), records);
  assert.equal(fs.readFileSync(targets.hostFile(m.claude), 'utf8'), h.OFFICIAL.host, 'this editor\'s Claude Code is still put back');
  assert.ok(cleanup.describe(r).includes('the work plan plugin stays registered while an earlier release is installed'));
});

test('an earlier release marked for deletion, this release, and the old id\'s last release do not hold anything', () => {
  const m = machine();
  const older = full(m.exts);
  h.writeJson(path.join(m.exts, '.obsolete'), { [path.basename(older)]: true });
  copy(m.exts, 'xnervwang.claude-code-extras', '1.0.22', ['xnervwang.claude-code-plus']);
  assert.deepEqual(cleanup.patchingCopies(m.exts), []);
  const r = run(m);
  assert.equal(r.plan.unregister, true);
});

test('a release of the old id from before it handed over still patches, so its folder is held', () => {
  const m = machine();
  copy(m.exts, 'xnervwang.claude-code-extras', '1.0.21', ['anthropic.claude-code']);
  assert.equal(cleanup.patchingCopies(m.exts).length, 1);
});
