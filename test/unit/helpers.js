// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/* Made-up Claude Code installs, configuration folders and data for the checks, all under a temporary folder. */
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const targets = require('../../src/restore-targets');

const tmp = (tag) => fs.mkdtempSync(path.join(os.tmpdir(), `ccp-shell-${tag}-`));
const write = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); return file; };
const writeJson = (file, data, indent = 2) => write(file, JSON.stringify(data, null, indent) + '\n');
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

/* What a Claude Code install ships, with characters outside ASCII so that a restore has to keep the bytes. */
const OFFICIAL = {
  panel: 'const where = import.meta.url;\nconsole.log("panel \u00e9\u4e2d", where);\n',
  host: '"use strict";\nexports.activate = function () { return "host \u00e9"; };\n',
  manifest: JSON.stringify({ name: 'claude-code', publisher: 'anthropic', version: '2.1.347', contributes: { views: {} } }, null, 2) + '\n',
};
const SESSION = '0f0e0d0c-1111-4222-8333-944455556666';

/* A Claude Code install as Anthropic ships it, in `root`. */
function claudeInstall(root, version = '2.1.347') {
  const dir = path.join(root, `anthropic.claude-code-${version}-linux-x64`);
  write(targets.panelFile(dir), OFFICIAL.panel);
  write(targets.hostFile(dir), OFFICIAL.host);
  write(targets.manifestFile(dir), OFFICIAL.manifest);
  return dir;
}

/* The same install as an earlier release left it after patching: marks in the three files, the originals beside them,
   and the panel's live files. `earlier` writes the marks and suffixes of the releases named Claude Code Extras. */
function patch(dir, { earlier = false } = {}) {
  const t = targets;
  const pm = earlier ? t.PANEL.marks[1] : t.PANEL.marks[0];
  const hm = earlier ? t.HOST.marks[1] : t.HOST.marks[0];
  const panel = t.panelFile(dir), host = t.hostFile(dir), manifest = t.manifestFile(dir);
  write(panel + (earlier ? t.PANEL.earlierSuffix : t.PANEL.suffix), fs.readFileSync(panel, 'utf8'));
  write(panel, `${pm}v40-0123456789ab */\n${OFFICIAL.panel}\n(function(){ /* page script */ })();\n`);
  write(host + (earlier ? t.HOST.earlierSuffix : t.HOST.suffix), fs.readFileSync(host, 'utf8'));
  write(host, `${hm}25-0123456789ab */\n${OFFICIAL.host}`);
  if (!earlier) {
    write(manifest + t.MANIFEST.suffix, fs.readFileSync(manifest, 'utf8'));
    write(manifest, OFFICIAL.manifest.replace('{\n', `{\n  ${t.MANIFEST.marks[0]}: "v1-0123456789ab",\n`));
  }
  const live = earlier ? ['claude-code-extras.css', 'claude-code-extras.rev.svg'] : ['claude-code-plus.css', 'claude-code-plus.rev.svg', `claude-code-plus.effort.${SESSION}.css`];
  for (const n of live) write(path.join(dir, 'webview', n), '/* live */\n');
  return dir;
}

/* sha256 of every file under `dir` by relative path, with symbolic links as their targets; {} when it is missing. */
function treeHash(dir) {
  const out = {};
  const walk = (rel) => {
    const full = path.join(dir, rel);
    const st = fs.lstatSync(full);
    if (st.isSymbolicLink()) out[rel] = 'link:' + fs.readlinkSync(full);
    else if (st.isDirectory()) { out[rel + '/'] = 'dir'; for (const n of fs.readdirSync(full).sort()) walk(rel ? path.join(rel, n) : n); }
    else out[rel] = crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex') + ':' + st.mtimeMs;
  };
  if (fs.existsSync(dir)) walk('');
  return out;
}

/* Claude Code's records as `claude plugin marketplace add <copy>` and `claude plugin install` write them, for this
   extension's plugin staged at `staged` and Agent Tower's at `towerStaged`, beside settings the user has. */
function registered(config, { staged, towerStaged, name = 'claude-code-plus' }) {
  const ref = `agent-work-plan@${name}`;
  const at = '2026-12-01T10:00:00.000Z';
  writeJson(path.join(config, 'settings.json'), {
    model: 'opus',
    env: { CLAUDE_CODE_USE_BEDROCK: '1' },
    permissions: { allow: ['Bash(ls:*)'] },
    extraKnownMarketplaces: {
      [name]: { source: { source: 'directory', path: staged } },
      'agent-tower': { source: { source: 'directory', path: towerStaged } },
    },
    enabledPlugins: { [ref]: true, 'agent-work-plan@agent-tower': true, 'other@somewhere': false },
  });
  writeJson(path.join(config, 'plugins', 'known_marketplaces.json'), {
    [name]: { source: { source: 'directory', path: staged }, installLocation: staged, lastUpdated: at },
    'agent-tower': { source: { source: 'directory', path: towerStaged }, installLocation: towerStaged, lastUpdated: at },
  });
  writeJson(path.join(config, 'plugins', 'installed_plugins.json'), {
    version: 2,
    plugins: {
      [ref]: [{ scope: 'user', installPath: path.join(config, 'plugins', 'cache', name, 'agent-work-plan', '1.0.0'), version: '1.0.0', installedAt: at, lastUpdated: at }],
      'agent-work-plan@agent-tower': [{ scope: 'user', installPath: path.join(config, 'plugins', 'cache', 'agent-tower', 'agent-work-plan', '1.0.0'), version: '1.0.0', installedAt: at, lastUpdated: at }],
    },
  });
  write(path.join(config, 'plugins', 'cache', name, 'agent-work-plan', '1.0.0', 'hooks', 'hooks.json'), '{"hooks":{}}\n');
  write(path.join(config, 'plugins', 'data', `agent-work-plan-${name}`, `${SESSION}.json`), '{"format":1,"rows":[{"id":"1","title":"made up","state":"todo"}]}\n');
  write(path.join(config, 'plugins', 'data', `agent-work-plan-${name}`, 'data-folder.json'), '{"format":1}\n');
}

module.exports = { tmp, write, writeJson, readJson, OFFICIAL, SESSION, claudeInstall, patch, treeHash, registered };
