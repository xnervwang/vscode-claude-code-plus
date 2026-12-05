// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Tells a window that a later version of this extension has been installed while it runs an earlier one.
 *
 * VS Code does not restart an extension that is running when another version of it is installed, and says nothing about
 * it: the window goes on running the earlier build until someone reloads it. vscode.extensions.onDidChange does not fire
 * in that window either, whether the update comes from the Extensions view (or Install from VSIX) or from the command
 * line's --install-extension, and getExtension still reports the running build. What does change is the editor's
 * list of installed extensions, extensions.json, where this extension's entry names the version now installed.
 *
 * So that one file is watched, and read again whenever it changes. The editor writes it by replacing it, and a watch
 * follows the file it was set on, not its name, so after each replacement the new file is watched again. On macOS a
 * watch on a file is not told that another file was renamed over it, so there the list's folder is watched instead,
 * and only events naming the list are taken. Nothing is polled.
 *
 * The window reads the list of the profile it runs in. A profile other than the default one keeps its extensions.json
 * and its extensions' global storage in its own folder; the default profile's list is beside the installed ones.
 */
const fs = require('fs');
const path = require('path');

/* A burst of changes to the file is read once, after the last of them. */
const SETTLE_MS = 300;
const VERSION = /^\d+(\.\d+)*$/;

/** True when version a is older than b, compared as dot-separated numbers; false when either is not in that form. */
function older(a, b) {
  if (!VERSION.test(String(a)) || !VERSION.test(String(b))) return false;
  const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] || 0, y = pb[i] || 0;
    if (x !== y) return x < y;
  }
  return false;
}

/** `list` is the parsed extensions.json. Returns the highest version of `id` it lists as installed, or '' for none. */
function installedVersion(list, id) {
  if (!Array.isArray(list)) return '';
  const want = String(id).toLowerCase();
  let best = '';
  for (const e of list) {
    const v = e && e.identifier && String(e.identifier.id || '').toLowerCase() === want ? String(e.version || '') : '';
    if (VERSION.test(v) && (!best || older(best, v))) best = v;
  }
  return best;
}

/**
 * The version to tell the window about: the installed one when it is later than `running` and the window has not been
 * told about it yet, otherwise ''. An uninstall leaves no entry, and a downgrade or the same version installed again
 * leaves an entry that is not later, so the window hears about none of them.
 */
function toTell(list, id, running, told) {
  const v = installedVersion(list, id);
  return v && older(running, v) && !told.has(v) ? v : '';
}

/** The extensions.json that lists what the window's profile has installed (see the top of this file). */
function listFile(extensionPath, globalStorage) {
  const m = /^(.*[\\/]profiles[\\/][^\\/]+)[\\/]globalStorage[\\/][^\\/]+[\\/]?$/.exec(String(globalStorage || ''));
  if (m) {
    const own = path.join(m[1], 'extensions.json');
    if (fs.existsSync(own)) return own;
  }
  return path.join(path.dirname(extensionPath), 'extensions.json');
}

/* How many times the watch is set again, SETTLE_MS apart, while the file that replaced the watched one is missing. */
const REARM_TRIES = 5;

/*
 * Watches `file` and calls offer(version) once for each later version of `id` that the file comes to list. `running` is
 * the version this window runs. The tests replace `watch` and `read`. A file that cannot be watched is logged and left
 * alone without telling the window, since nothing else depends on the watch.
 */
function create({ file, id, running, offer, log = () => {}, watch = fs.watch, read = (f) => fs.readFileSync(f, 'utf8'),
  settleMs = SETTLE_MS, later = setTimeout, cancel = clearTimeout, folder = process.platform === 'darwin' }) {
  const told = new Set();
  const name = path.basename(file), target = folder ? path.dirname(file) : file;
  let watcher = null, timer = null, closed = false, replaced = false, tries = 0;
  const check = () => {
    if (closed) return '';
    let list;
    /* Unreadable, or read halfway through a write: the change event of that write triggers another read. */
    try { list = JSON.parse(read(file)); } catch (_) { return ''; }
    const v = toTell(list, id, running, told);
    if (!v) return '';
    told.add(v);
    log(`${id} ${v} is installed; this window runs ${running}`);
    offer(v);
    return v;
  };
  const stop = () => { if (watcher) { try { watcher.close(); } catch (_) { /* gone */ } watcher = null; } };
  /* After a burst of changes that replaced the file, the watch is still on the old file, so it is set again first. */
  const settle = () => {
    timer = null;
    if (replaced) { replaced = false; tries = 0; arm(true); }
    check();
  };
  const arm = (again = false) => {
    stop();
    if (closed) return false;
    try {
      watcher = watch(target, { persistent: false }, (event, changed) => {
        if (folder) { if (changed && String(changed) !== name) return; } else if (event === 'rename') replaced = true;
        if (timer) cancel(timer);
        timer = later(settle, settleMs);
      });
      if (watcher && typeof watcher.on === 'function') watcher.on('error', (e) => { log(`watching ${target}: ${e.message}`); stop(); });
      return true;
    } catch (e) {
      watcher = null;
      if (again && e && e.code === 'ENOENT' && tries < REARM_TRIES) { tries++; timer = later(() => { timer = null; if (arm(true)) check(); }, settleMs); return false; }
      log(`watching ${target}: ${(e && (e.code || e.message)) || e}; this window will not hear of a later version installed while it runs`);
      return false;
    }
  };
  arm();
  check();
  return {
    check,
    watching: () => !!watcher,
    told: () => [...told],
    dispose() { closed = true; if (timer) { cancel(timer); timer = null; } stop(); },
  };
}

module.exports = { SETTLE_MS, older, installedVersion, toTell, listFile, create };
