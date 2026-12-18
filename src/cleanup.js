// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * What this release does: take back everything earlier releases of Claude Code Plus changed outside their own folders,
 * and leave their data alone.
 *
 * Taken back, each only where an earlier release put it:
 *   - the patches in Claude Code's files, in every Claude Code install of every editor's extensions folder on this
 *     machine (src/restore-targets.js);
 *   - the pin earlier releases put on Claude Code in this editor's extensions folder while they managed its updates
 *     (src/update-hold-pin.js);
 *   - the work plan plugin's registration in Claude Code's configuration folders (src/registration.js).
 *
 * Not touched: this extension's global storage (the session list's pins and colors, each conversation's model and
 * effort), the plugin's data folder with the work plans, copies of plans an earlier uninstall left in Claude Code's
 * folder, the folder Agent Plus and its extensions share, and this extension's settings. Agent Tower copies them.
 *
 * Every step is safe to repeat: what is already taken back is found so and left. It runs when the extension starts and
 * again from the uninstall hook, writes no record of having run, and shows nothing.
 *
 * Another editor on this machine can still run an earlier release, which patches Claude Code in its own extensions
 * folder at its next start and uses the plugin. That folder is left as it is, and while any such copy is left the
 * plugin stays registered: taking it out would only have that copy register it again.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const copies = require('./installed-copies');
const targets = require('./restore-targets');
const pins = require('./update-hold-pin');
const registration = require('./registration');

const PLUS_ID = 'xnervwang.claude-code-plus';
/* The id this extension was published under before, whose earlier releases patch Claude Code the same way. */
const LEGACY_ID = 'xnervwang.claude-code-extras';
const TOWER_ID = 'xnervwang.agent-tower';
const CLAUDE_ID = 'anthropic.claude-code';

function manifestOf(dir) {
  try { return JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')); } catch (_) { return null; }
}
const dependsOn = (pkg, id) => !!pkg && Array.isArray(pkg.extensionDependencies)
  && pkg.extensionDependencies.some((d) => typeof d === 'string' && d.toLowerCase() === id);

/*
 * The copies in one extensions folder that still patch Claude Code: a release of either id that its editor has not
 * marked for deletion, other than this release and later ones (they depend on Agent Tower) and the old id's last
 * release (it depends on this id and patches nothing). A folder whose manifest cannot be read is no extension the
 * editor can run.
 */
function patchingCopies(extensionsDir) {
  return copies.liveCopies(extensionsDir, [PLUS_ID, LEGACY_ID]).filter((dir) => {
    const pkg = manifestOf(dir);
    return !!pkg && !dependsOn(pkg, TOWER_ID) && !dependsOn(pkg, PLUS_ID);
  });
}

/**
 * Where to take things back: `restore`, the extensions folders whose Claude Code installs are put back; `held`, those
 * left because a copy there still patches; `unregister`, whether the plugin's registration goes (no copy anywhere).
 */
function plan({ extensionsDir, home = os.homedir() }) {
  const all = copies.roots(extensionsDir, home);
  const held = all.filter((d) => patchingCopies(d).length > 0);
  return { restore: all.filter((d) => !held.includes(d)), held, unregister: held.length === 0 };
}

/**
 * Takes everything back. `extensionsDir` is the folder this extension is installed in, `id` its id. Returns what was
 * done, for describe().
 */
function run({ extensionsDir, id = PLUS_ID, home = os.homedir(), env = process.env }) {
  const p = plan({ extensionsDir, home });
  const restored = targets.restoreAll(p.restore);
  let unpinned;
  try { unpinned = pins.restore({ extensionsDir, plusId: id, targetId: CLAUDE_ID }); } catch (e) { unpinned = `unpinning: ${(e && e.message) || e}`; }
  const unregistered = p.unregister ? registration.remove(registration.configDirs({ home, env })) : [];
  return { plan: p, restored, unpinned, unregistered };
}

/** The lines worth logging of what run() returned: only what changed, or failed. */
function describe(r) {
  const lines = [];
  for (const x of r.restored) {
    if (x.changed) lines.push(`${x.name} restored in ${x.dir}`);
    else if (x.message && x.message !== 'nothing to restore') lines.push(`${x.name} in ${x.dir}: ${x.message}`);
  }
  for (const d of r.plan.held) lines.push(`left ${d}: an earlier release of Claude Code Plus is installed there and patches it again`);
  if (r.unpinned) lines.push(r.unpinned);
  lines.push(...r.unregistered);
  if (!r.plan.unregister) lines.push('the work plan plugin stays registered while an earlier release is installed');
  return lines;
}

module.exports = { PLUS_ID, LEGACY_ID, TOWER_ID, CLAUDE_ID, patchingCopies, plan, run, describe };
