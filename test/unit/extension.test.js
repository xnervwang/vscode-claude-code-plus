// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/* The entry point against a stand-in for the vscode module: it cleans up after activate() returns, takes the links
   earlier releases gave out, shows nothing and stores nothing. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('module');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');
const targets = require('../../src/restore-targets');

test('activate cleans up, takes the links, shows nothing and writes no state of its own', async () => {
  const home = h.tmp('activate');
  const exts = path.join(home, '.vscode-server', 'extensions');
  const claude = h.patch(h.claudeInstall(exts));
  const self = path.join(exts, 'xnervwang.claude-code-plus-1.35.0');
  h.writeJson(path.join(self, 'package.json'), { name: 'claude-code-plus', publisher: 'xnervwang', version: '1.35.0', extensionDependencies: ['xnervwang.agent-tower'] });
  const saved = { HOME: process.env.HOME, CLAUDE_CONFIG_DIR: process.env.CLAUDE_CONFIG_DIR, VSCODE_EXTENSIONS: process.env.VSCODE_EXTENSIONS };
  process.env.HOME = home;
  process.env.CLAUDE_CONFIG_DIR = path.join(home, '.claude');
  delete process.env.VSCODE_EXTENSIONS;

  const calls = [];
  const lines = [];
  const window = new Proxy({}, {
    get: (_, name) => (...args) => {
      calls.push(String(name));
      return name === 'createOutputChannel' ? { appendLine: (l) => lines.push(l), dispose() {} } : undefined;
    },
  });
  const vscode = { window };
  const load = Module._load;
  Module._load = function (request, ...rest) { return request === 'vscode' ? vscode : load.call(this, request, ...rest); };
  const state = new Proxy({}, { get: (_, name) => () => { throw new Error(`state.${String(name)} used`); } });
  const ext = require('../../extension');
  try {
    ext.activate({ extensionPath: self, extension: { id: 'xnervwang.claude-code-plus' }, subscriptions: [], globalState: state, workspaceState: state });
    assert.notEqual(fs.readFileSync(targets.panelFile(claude), 'utf8'), h.OFFICIAL.panel, 'nothing is done before activate returns');
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(fs.readFileSync(targets.panelFile(claude), 'utf8'), h.OFFICIAL.panel);
    assert.deepEqual(calls, ['createOutputChannel', 'registerUriHandler']);
    assert.equal(lines.filter((l) => / restored in /.test(l)).length, 3, lines.join('\n'));
  } finally {
    ext.deactivate();
    Module._load = load;
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
});

test('the uninstall hook takes the same things back from where it is installed', () => {
  const home = h.tmp('hook');
  const exts = path.join(home, '.vscode-server', 'extensions');
  const claude = h.patch(h.claudeInstall(exts));
  const self = path.join(exts, 'xnervwang.claude-code-plus-1.35.0');
  const root = path.join(__dirname, '..', '..');
  for (const f of ['package.json', 'uninstall.js']) h.write(path.join(self, f), fs.readFileSync(path.join(root, f)));
  for (const f of fs.readdirSync(path.join(root, 'src'))) h.write(path.join(self, 'src', f), fs.readFileSync(path.join(root, 'src', f)));
  const r = require('child_process').spawnSync(process.execPath, [path.join(self, 'uninstall.js')], {
    encoding: 'utf8', env: { PATH: process.env.PATH, HOME: home, CLAUDE_CONFIG_DIR: path.join(home, '.claude') },
  });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(fs.readFileSync(targets.hostFile(claude), 'utf8'), h.OFFICIAL.host);
  assert.match(r.stdout, /Claude Code host restored in /);
});
