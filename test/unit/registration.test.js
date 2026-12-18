// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/* Taking the work plan plugin's registration out of Claude Code's records (src/registration.js). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const reg = require('../../src/registration');
const h = require('./helpers');

const setup = (opts = {}) => {
  const home = h.tmp('reg');
  const config = path.join(home, '.claude');
  const storage = path.join(home, '.vscode-server', 'data', 'User', 'globalStorage');
  const staged = path.join(storage, 'xnervwang.claude-code-plus', 'work-plan-plugin');
  const towerStaged = path.join(storage, 'xnervwang.agent-tower', 'claude-plugin');
  h.registered(config, { staged, towerStaged, ...opts });
  return { home, config, staged, towerStaged };
};
const f = (config) => reg.files(config);

test('only this extension\'s entries go; Agent Tower\'s, the user\'s settings and the data stay', () => {
  const { config, towerStaged } = setup();
  fs.chmodSync(f(config).settings, 0o600);
  const data = h.treeHash(path.join(config, 'plugins', 'data'));
  const cache = h.treeHash(path.join(config, 'plugins', 'cache'));
  const said = reg.removeFrom(config);
  assert.equal(said.length, 1);
  assert.match(said[0], /agent-work-plan@claude-code-plus: removed from settings\.json, plugins\/known_marketplaces\.json, plugins\/installed_plugins\.json$/);
  const s = h.readJson(f(config).settings);
  assert.deepEqual(s, {
    model: 'opus', env: { CLAUDE_CODE_USE_BEDROCK: '1' }, permissions: { allow: ['Bash(ls:*)'] },
    extraKnownMarketplaces: { 'agent-tower': { source: { source: 'directory', path: towerStaged } } },
    enabledPlugins: { 'agent-work-plan@agent-tower': true, 'other@somewhere': false },
  });
  assert.deepEqual(Object.keys(h.readJson(f(config).known)), ['agent-tower']);
  assert.deepEqual(Object.keys(h.readJson(f(config).installed).plugins), ['agent-work-plan@agent-tower']);
  assert.equal(fs.statSync(f(config).settings).mode & 0o777, 0o600);
  assert.match(fs.readFileSync(f(config).settings, 'utf8'), /^\{\n  "model": "opus",\n[\s\S]*\}\n$/);
  assert.deepEqual(h.treeHash(path.join(config, 'plugins', 'data')), data);
  assert.deepEqual(h.treeHash(path.join(config, 'plugins', 'cache')), cache);
});

test('a second run changes nothing', () => {
  const { config } = setup();
  reg.removeFrom(config);
  const before = h.treeHash(config);
  assert.deepEqual(reg.removeFrom(config), []);
  assert.deepEqual(h.treeHash(config), before);
});

test('the registration under the earlier name, claude-code-extras, goes too', () => {
  const home = h.tmp('reg-earlier');
  const config = path.join(home, '.claude');
  const storage = path.join(home, '.config', 'Code', 'User', 'globalStorage');
  h.registered(config, { name: 'claude-code-extras', staged: path.join(storage, 'xnervwang.claude-code-extras', 'claude-plugin'), towerStaged: path.join(storage, 'xnervwang.agent-tower', 'claude-plugin') });
  reg.removeFrom(config);
  assert.deepEqual(Object.keys(h.readJson(f(config).known)), ['agent-tower']);
  assert.deepEqual(Object.keys(h.readJson(f(config).settings).enabledPlugins), ['agent-work-plan@agent-tower', 'other@somewhere']);
});

test('a marketplace of the same name registered from elsewhere is left with its plugin', () => {
  const { config } = setup({ staged: '/home/someone/src/vscode-claude-code-plus/claude-plugin' });
  const before = h.treeHash(config);
  const said = reg.removeFrom(config);
  assert.match(said[0], /claude-code-plus is registered from a folder this extension did not stage; left as it is/);
  assert.deepEqual(h.treeHash(config), before);
});

test('a marketplace of the same name from a repository is left too', () => {
  const { config } = setup();
  const known = h.readJson(f(config).known);
  known['claude-code-plus'] = { source: { source: 'github', repo: 'someone/somewhere' }, installLocation: '' };
  h.writeJson(f(config).known, known);
  const before = h.treeHash(config);
  reg.removeFrom(config);
  assert.deepEqual(h.treeHash(config), before);
});

test('the plugin left listed with no marketplace record goes; an install of another scope stays', () => {
  const { config } = setup();
  const known = h.readJson(f(config).known); delete known['claude-code-plus']; h.writeJson(f(config).known, known);
  const s = h.readJson(f(config).settings); delete s.extraKnownMarketplaces['claude-code-plus']; h.writeJson(f(config).settings, s);
  const inst = h.readJson(f(config).installed);
  inst.plugins['agent-work-plan@claude-code-plus'].push({ scope: 'project', projectPath: '/work/a', version: '1.0.0' });
  h.writeJson(f(config).installed, inst);
  reg.removeFrom(config);
  assert.deepEqual(h.readJson(f(config).installed).plugins['agent-work-plan@claude-code-plus'], [{ scope: 'project', projectPath: '/work/a', version: '1.0.0' }]);
  assert.equal(Object.prototype.hasOwnProperty.call(h.readJson(f(config).settings).enabledPlugins, 'agent-work-plan@claude-code-plus'), false);
});

test('a settings file that is not JSON is left as it is, and the other records are still cleaned', () => {
  const { config } = setup();
  fs.writeFileSync(f(config).settings, '{ "model": "opus", // a comment\n');
  const said = reg.removeFrom(config);
  assert.equal(fs.readFileSync(f(config).settings, 'utf8'), '{ "model": "opus", // a comment\n');
  assert.match(said[0], /removed from plugins\/known_marketplaces\.json, plugins\/installed_plugins\.json; left in settings\.json \(unreadable\)/);
});

test('indentation, a byte order mark and CRLF line ends are kept', () => {
  const { config } = setup();
  const text = fs.readFileSync(f(config).known, 'utf8');
  const tabbed = '\uFEFF' + JSON.stringify(JSON.parse(text), null, '\t').replace(/\n/g, '\r\n') + '\r\n';
  fs.writeFileSync(f(config).known, tabbed);
  reg.removeFrom(config);
  const out = fs.readFileSync(f(config).known, 'utf8');
  assert.ok(out.startsWith('\uFEFF{\r\n\t"agent-tower"'), JSON.stringify(out.slice(0, 40)));
  assert.equal(/[^\r]\n/.test(out), false, 'every line ends in CRLF');
  assert.ok(out.endsWith('}\r\n'));
});

test('a staged copy is told apart by its folder names on any platform', () => {
  assert.equal(reg.isStaged('C:\\Users\\a\\AppData\\Roaming\\Code\\User\\globalStorage\\xnervwang.claude-code-plus\\work-plan-plugin'), true);
  assert.equal(reg.isStaged('/home/a/.vscode-server/data/User/globalStorage/xnervwang.claude-code-plus/claude-plugin/'), true);
  assert.equal(reg.isStaged('/home/a/.vscode-server/data/User/globalStorage/xnervwang.agent-tower/claude-plugin'), false);
  assert.equal(reg.isStaged('/home/a/claude-plugin'), false);
});

test('the configuration folders are CLAUDE_CONFIG_DIR and ~/.claude, once each', () => {
  assert.deepEqual(reg.configDirs({ home: '/h', env: { CLAUDE_CONFIG_DIR: '/c' } }), ['/c', '/h/.claude']);
  assert.deepEqual(reg.configDirs({ home: '/h', env: { CLAUDE_CONFIG_DIR: '/h/.claude/' } }), ['/h/.claude']);
  assert.deepEqual(reg.configDirs({ home: '/h', env: {} }), ['/h/.claude']);
});

test('a file changed by another process between the read and the write is edited again from what is there now', () => {
  const { config } = setup();
  const file = f(config).settings;
  let calls = 0;
  const r = reg.editJson(file, (d) => {
    calls++;
    if (calls === 1) {
      const now = h.readJson(file);
      now.enabledPlugins['added@meanwhile'] = true;
      h.writeJson(file, now);
    }
    delete d.enabledPlugins['agent-work-plan@claude-code-plus'];
    return true;
  });
  assert.equal(r, 'changed');
  assert.equal(calls, 2);
  const s = h.readJson(file);
  assert.equal(s.enabledPlugins['added@meanwhile'], true);
  assert.equal(Object.prototype.hasOwnProperty.call(s.enabledPlugins, 'agent-work-plan@claude-code-plus'), false);
});
