// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Taking the work plan plugin's registration out of Claude Code's records, and nothing else.
 *
 * Earlier releases registered the plugin with `claude plugin marketplace add <copy>` and `claude plugin install
 * agent-work-plan@claude-code-plus` (releases up to 1.32.1 under the marketplace name claude-code-extras). Those two
 * commands write four entries in Claude Code's configuration folder:
 *
 *   settings.json                     extraKnownMarketplaces.<marketplace> and enabledPlugins.<plugin>@<marketplace>
 *   plugins/known_marketplaces.json   <marketplace>
 *   plugins/installed_plugins.json    plugins.<plugin>@<marketplace>, one record per scope
 *
 * Only those entries are removed, by editing the files. Claude Code's own `claude plugin uninstall` and `marketplace
 * remove` are not used: both delete the plugin's data folder (plugins/data/agent-work-plan-claude-code-plus), and the
 * work plans are in it, waiting for Agent Tower to copy them. The copy of the plugin Claude Code made under
 * plugins/cache/ is left for Claude Code's own cleanup of cached plugins nothing lists: a conversation running now loads
 * its hooks from there until it ends.
 *
 * A marketplace entry counts as this extension's only when every record of it is a folder this extension staged, a
 * claude-plugin or work-plan-plugin folder in its global storage. Anything else registered under the same name (the
 * plugin installed by hand from this repository, say) is left with its plugin.
 *
 * Each file is read, changed in memory and written back whole through a temporary file, with its indentation, final
 * line breaks and permissions kept. Just before the write it is read again; when another process changed it meanwhile,
 * the edit starts over from what is there now, so an entry another program has just added is not lost.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { writeAtomic } = require('./files');

const PLUGIN = 'agent-work-plan';
const MARKETPLACES = Object.freeze(['claude-code-plus', 'claude-code-extras']);
/* The global storage folders this extension staged the plugin in, under its current and earlier id, and the names of
   the staged copies. */
const STORAGE = Object.freeze(['xnervwang.claude-code-plus', 'xnervwang.claude-code-extras']);
const STAGED = Object.freeze(['claude-plugin', 'work-plan-plugin']);
/* installed_plugins.json records an install per scope; the earlier releases installed at user scope. A record of
   another scope was made by hand in a project and stays. */
const OWN_SCOPES = Object.freeze(['user', undefined]);
const TRIES = 5;

/** Claude Code's configuration folders here: CLAUDE_CONFIG_DIR when it is set, and ~/.claude. */
function configDirs({ home = os.homedir(), env = process.env } = {}) {
  const dirs = [env.CLAUDE_CONFIG_DIR, path.join(home, '.claude')].filter((d) => typeof d === 'string' && d);
  return [...new Set(dirs.map((d) => path.resolve(d)))];
}

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const own = (o, k) => isObject(o) && Object.prototype.hasOwnProperty.call(o, k);

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch (_) { return null; }
}

const files = (config) => ({
  settings: path.join(config, 'settings.json'),
  known: path.join(config, 'plugins', 'known_marketplaces.json'),
  installed: path.join(config, 'plugins', 'installed_plugins.json'),
});

/* Whether `p` is a staged copy: <global storage>/<one of STORAGE>/<one of STAGED>, on any platform. */
function isStaged(p) {
  if (typeof p !== 'string') return false;
  const parts = p.split(/[\\/]+/).filter(Boolean);
  return parts.length >= 2 && STAGED.includes(parts[parts.length - 1]) && STORAGE.includes(parts[parts.length - 2].toLowerCase());
}

/* The folders a marketplace record names. */
function foldersOf(entry) {
  const out = [];
  if (isObject(entry.source) && typeof entry.source.path === 'string') out.push(entry.source.path);
  if (typeof entry.installLocation === 'string' && entry.installLocation) out.push(entry.installLocation);
  return out;
}

/**
 * Whether the marketplace `name` in configuration folder `config` is this extension's: every record of it names only
 * staged copies. With no record of it at all, what is left under its name (a plugin listed or enabled) is this
 * extension's too.
 */
function ours(config, name) {
  const f = files(config);
  const settings = readJson(f.settings);
  const records = [readJson(f.known), isObject(settings) ? settings.extraKnownMarketplaces : null]
    .filter((r) => own(r, name)).map((r) => r[name]);
  return records.every((e) => isObject(e) && foldersOf(e).length > 0 && foldersOf(e).every(isStaged));
}

const indentOf = (text) => { const m = /^([ \t]+)"/m.exec(text); return m ? m[1] : 2; };

/*
 * Changes one JSON file through `change(data)`, which returns whether it changed anything. Returns 'changed',
 * 'unchanged', 'absent', 'unreadable' (cannot be read or is not a JSON object; left as it is) or 'busy' (changed by
 * another process on every one of TRIES attempts).
 */
function editJson(file, change) {
  for (let i = 0; i < TRIES; i++) {
    let text;
    try { text = fs.readFileSync(file, 'utf8'); } catch (e) { return e && e.code === 'ENOENT' ? 'absent' : 'unreadable'; }
    const bom = text.startsWith('\uFEFF') ? '\uFEFF' : '';
    let data;
    try { data = JSON.parse(text.slice(bom.length)); } catch (_) { return 'unreadable'; }
    if (!isObject(data)) return 'unreadable';
    if (!change(data)) return 'unchanged';
    const eol = /\r\n/.test(text) ? '\r\n' : '\n';
    const out = bom + JSON.stringify(data, null, indentOf(text)).replace(/\n/g, eol) + (/\n$/.test(text) ? eol : '');
    let mode;
    try { mode = fs.statSync(file).mode & 0o777; } catch (_) { continue; }
    let now;
    try { now = fs.readFileSync(file, 'utf8'); } catch (_) { continue; }
    if (now !== text) continue;
    writeAtomic(file, out, mode);
    return 'changed';
  }
  return 'busy';
}

/* Deletes `key` from the object at `holder[field]`; returns whether it was there. */
function dropKey(holder, field, key) {
  if (!own(holder[field], key)) return false;
  delete holder[field][key];
  return true;
}

/* Removes the records of `ref` of this extension's scopes; the key goes with the last one. */
function dropInstalls(data, ref) {
  if (!own(data.plugins, ref)) return false;
  const list = data.plugins[ref];
  if (!Array.isArray(list)) { delete data.plugins[ref]; return true; }
  const kept = list.filter((r) => isObject(r) && !OWN_SCOPES.includes(r.scope));
  if (kept.length === list.length) return false;
  if (kept.length) data.plugins[ref] = kept; else delete data.plugins[ref];
  return true;
}

/**
 * Removes this extension's registrations from configuration folder `config`. Returns one line per marketplace name
 * saying what was done, or '' for a name with nothing of this extension's registered.
 */
function removeFrom(config) {
  const f = files(config);
  const said = [];
  for (const name of MARKETPLACES) {
    const ref = `${PLUGIN}@${name}`;
    if (!ours(config, name)) { said.push(`${config}: ${name} is registered from a folder this extension did not stage; left as it is`); continue; }
    const results = {
      settings: editJson(f.settings, (d) => [dropKey(d, 'enabledPlugins', ref), dropKey(d, 'extraKnownMarketplaces', name)].some(Boolean)),
      known: editJson(f.known, (d) => { if (!own(d, name)) return false; delete d[name]; return true; }),
      installed: editJson(f.installed, (d) => dropInstalls(d, ref)),
    };
    const changed = Object.keys(results).filter((k) => results[k] === 'changed');
    const failed = Object.keys(results).filter((k) => results[k] === 'busy' || results[k] === 'unreadable');
    if (changed.length || failed.length) {
      said.push(`${config}: ${ref}: ${changed.length ? 'removed from ' + changed.map((k) => path.relative(config, f[k])).join(', ') : 'nothing removed'}`
        + (failed.length ? `; left in ${failed.map((k) => `${path.relative(config, f[k])} (${results[k]})`).join(', ')}` : ''));
    }
  }
  return said;
}

/** removeFrom() for every configuration folder in `dirs`. */
const remove = (dirs) => dirs.flatMap((d) => removeFrom(d));

module.exports = { PLUGIN, MARKETPLACES, STORAGE, STAGED, configDirs, isStaged, ours, editJson, removeFrom, remove, files };
