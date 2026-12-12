// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * The data folder of the companion plugin, agent-work-plan, holds every conversation's plan; this file finds the folder
 * in use and moves it to a new name.
 *
 * Claude Code names a plugin's data folder <plugin>-<marketplace> in <config>/plugins/data, <config> being Claude
 * Code's configuration folder. The plugin's marketplace was renamed, so the folder gets the new name too. The plugin's
 * hooks, this extension and the folder-reading scripts of the extensions listed in READERS follow the rule in the
 * plugin's hooks/claude_data.py. This extension also reads the two folder names (NAME, EARLIER_NAME) and the mark's
 * file name (MARK) from that file. The earlier folder stays in use until the new one contains MARK.
 *
 * move() renames the earlier folder to the new name, with MARK written into it first so that the mark arrives with the
 * move, and leaves a link at the earlier name that points to the new folder (a junction on Windows). Claude Code keeps
 * handing the earlier folder to a conversation that loaded the plugin under the marketplace's earlier name, until the
 * conversation ends. Through the link, that conversation still reaches its files in the new folder. An earlier release
 * of an extension that reads the folder knows only the earlier name, and a command written before the move may name it;
 * both reach those files through the same link.
 *
 * If the new folder contains files outside the hooks' bytecode folder (SCRATCH), move() merges the folders instead. It
 * copies everything from the earlier folder before writing MARK so readers switch to the new folder only after the
 * first copy finishes. A second pass picks up writes to the earlier folder during the first pass: it copies files that
 * the new folder lacks or holds an older copy of. Then move() removes the earlier folder and leaves the link of the
 * earlier name.
 *
 * keep() runs from a timer. Unregistering the marketplace's earlier name removes the link, and Claude Code then creates
 * the earlier folder again, a real one, before each hook of a conversation that loaded the plugin under the
 * marketplace's earlier name. Whatever lands there is moved into the folder in use and the link put back.
 *
 * For linkDue() to allow removing the link for good, no Claude Code process that started before switchedAt (when the
 * marketplace's earlier name was unregistered) may still be running. Each installed extension that reads the folder
 * must declare in its package.json that it follows the rule. The link also stays for at least LINK_KEEP_MS after
 * switchedAt, to give windows time to load an extension's newer release.
 */
const fs = require('fs');
const path = require('path');
const { withLock } = require('./file-lock');

const RULE_FILE = path.join(__dirname, '..', 'claude-plugin', 'agent-work-plan', 'hooks', 'claude_data.py');
const rule = fs.readFileSync(RULE_FILE, 'utf8');
const named = (constant) => {
  const m = rule.match(new RegExp(`^${constant} = "([^"]+)"$`, 'm'));
  if (!m) throw new Error(`${RULE_FILE} does not define ${constant}`);
  return m[1];
};
const NAME = named('NAME');
const EARLIER_NAME = named('EARLIER_NAME');
const MARK = named('MARK');
/* linkDue() keeps the link at least this long after switchedAt(). */
const LINK_KEEP_MS = 7 * 24 * 3600 * 1000;
/* The extensions that read this folder. A release that follows the rule sets READER_FIELD in its package.json to
   READER_RULE or more. */
const READERS = ['xnervwang.codex-plus', 'xnervwang.opencode-agent-plus'];
const READER_FIELD = 'agentWorkPlanDataFolder';
const READER_RULE = 2;
/* The hooks' bytecode folder, BYTECODE_DIR in src/plugin-install.js. It can appear in the new folder before the move
   and holds no plans. */
const SCRATCH = 'pycache';
const CHECK_MS = 2000;
/* On Windows a rename fails for a moment while a hook has a file in the folder open. */
const RENAME_TRIES = 5;

const marked = (root) => { try { return fs.statSync(path.join(root, NAME, MARK)).isFile(); } catch (_) { return false; } };
/* Per plugins/data folder. Once moved() has found the mark it stops looking; before that it looks at most every
   CHECK_MS, and a stale `false` sends callers to the earlier folder, which by then is the link to the new one. */
const seen = new Map();
function moved(root) {
  const s = seen.get(root);
  if (s && (s.moved || Date.now() - s.at < CHECK_MS)) return s.moved;
  const m = marked(root);
  seen.set(root, { moved: m, at: Date.now() });
  return m;
}
/** The folder in use; `root` is a <config>/plugins/data folder. */
const inUse = (root) => path.join(root, moved(root) ? NAME : EARLIER_NAME);
const earlierOf = (root) => path.join(root, EARLIER_NAME);
const newOf = (root) => path.join(root, NAME);

const kindOf = (p) => { try { const st = fs.lstatSync(p); return st.isSymbolicLink() ? 'link' : st.isDirectory() ? 'dir' : 'file'; } catch (_) { return ''; } };
const entries = (dir) => { try { return fs.readdirSync(dir); } catch (_) { return []; } };
const mtime = (p) => { try { return fs.statSync(p).mtimeMs; } catch (_) { return 0; } };
const sleep = (ms) => { const end = Date.now() + ms; while (Date.now() < end) { /* waits under move()'s lock */ } };
const stamp = (now) => new Date(now).toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');

function writeMark(dir, now) {
  const tmp = path.join(dir, `${MARK}.${process.pid}.tmp`);
  fs.writeFileSync(tmp, JSON.stringify({ format: 1, movedAt: now, from: EARLIER_NAME }) + '\n');
  fs.renameSync(tmp, path.join(dir, MARK));
}
const readMark = (root) => { try { return JSON.parse(fs.readFileSync(path.join(root, NAME, MARK), 'utf8')) || {}; } catch (_) { return {}; } };
const movedAt = (root) => Number(readMark(root).movedAt) || 0;
/** When noteSwitched() found the earlier marketplace name unregistered, or 0 while no time is recorded. A conversation
    that started before then may have loaded the plugin under that name. */
const switchedAt = (root) => Number(readMark(root).switchedAt) || 0;
function noteMark(root, fields) {
  return withLock(newOf(root), () => {
    const tmp = path.join(newOf(root), `${MARK}.${process.pid}.tmp`);
    fs.writeFileSync(tmp, JSON.stringify(Object.assign(readMark(root), fields)) + '\n');
    fs.renameSync(tmp, path.join(newOf(root), MARK));
  });
}
/** Records switchedAt(), the first time only, when the caller finds the earlier marketplace gone. */
const noteSwitched = (root, now = Date.now()) => { if (moved(root) && !switchedAt(root)) noteMark(root, { switchedAt: now }); };

/* A name in `dir` not taken yet: `name`, else `name.2`, `name.3`, ... */
function freeName(dir, name) {
  for (let i = 1; ; i++) {
    const p = path.join(dir, i === 1 ? name : `${name}.${i}`);
    if (!kindOf(p)) return p;
  }
}
const copyOver = (a, b) => fs.cpSync(a, b, { recursive: true, preserveTimestamps: true, force: true });

/*
 * Merges `from` into `to`, folders inside `from` included, except MARK. In 'copy' mode, entries missing from `to` are
 * copied there. When two files have the same name, the newer one goes in `to` and the older one gets a free name in
 * `replaced`. The 'again' pass picks up writes to `from` during the first pass. It copies only missing entries and
 * files newer than their counterparts in `to`. Both passes skip the hooks' bytecode folder. In 'move' mode, entries are
 * renamed rather than copied, under the rules of 'copy', and the hooks' bytecode folder is deleted.
 */
function merge(from, to, replaced, mode) {
  for (const name of entries(from)) {
    if (name === MARK) continue;
    const a = path.join(from, name), b = path.join(to, name);
    if (name === SCRATCH) { if (mode === 'move') fs.rmSync(a, { recursive: true, force: true }); continue; }
    const ka = kindOf(a), kb = kindOf(b);
    if (!kb) { if (mode === 'move') fs.renameSync(a, b); else copyOver(a, b); continue; }
    if (ka === 'dir' && kb === 'dir') { merge(a, b, path.join(replaced, name), mode); continue; }
    const newer = mtime(a) > mtime(b);
    if (mode === 'again') { if (newer) copyOver(a, b); continue; }
    fs.mkdirSync(replaced, { recursive: true });
    if (newer) {
      fs.renameSync(b, freeName(replaced, name));
      if (mode === 'move') fs.renameSync(a, b); else copyOver(a, b);
    } else if (mode === 'move') fs.renameSync(a, freeName(replaced, name));
    else copyOver(a, freeName(replaced, name));
  }
}

/* Whether `root` allows a link to the new folder at all, tested by making and removing a probe link. */
function canLink(root) {
  const probe = path.join(root, `${NAME}.${process.pid}.link`);
  try {
    fs.symlinkSync(newOf(root), probe, 'junction');
    fs.unlinkSync(probe);
    return true;
  } catch (_) {
    try { fs.unlinkSync(probe); } catch (__) { /* never made */ }
    return false;
  }
}

/* Makes the earlier name a link to the new folder, first merging a real folder of that name into it. */
function link(root, now) {
  const earlier = earlierOf(root), target = newOf(root);
  const kind = kindOf(earlier);
  if (kind === 'link') {
    let to = '';
    try { to = fs.realpathSync(earlier); } catch (_) { /* a dangling link */ }
    if (to && to === fs.realpathSync(target)) return 'kept';
    fs.unlinkSync(earlier);
  } else if (kind === 'dir') {
    merge(earlier, target, path.join(target, `replaced-${stamp(now)}`), 'move');
    fs.rmSync(earlier, { recursive: true, force: true });
  } else if (kind === 'file') return 'blocked';
  fs.symlinkSync(target, earlier, 'junction');
  return 'linked';
}

/**
 * Moves the earlier folder in `root` to the new name only once across all windows. Each window takes the same lock
 * before moving the folder. The result's `how` is 'moved' when this or another window moved it before, 'renamed',
 * 'merged', 'fresh' when there was no earlier folder, or 'failed' with `error` saying why. Where no link can be made at
 * all (canLink()), nothing moves and every reader keeps using the earlier folder.
 */
function move(root, { now = Date.now(), log = () => {} } = {}) {
  if (moved(root)) return { how: 'moved' };
  try {
    fs.mkdirSync(root, { recursive: true });
    return withLock(newOf(root), () => {
      seen.delete(root);
      if (marked(root)) return { how: 'moved' };
      if (!canLink(root)) return { how: 'failed', error: `a link of the earlier name cannot be made in ${root}` };
      const earlier = earlierOf(root), target = newOf(root);
      if (kindOf(earlier) !== 'dir') {
        fs.mkdirSync(target, { recursive: true });
        writeMark(target, now);
        seen.delete(root);
        link(root, now);
        return { how: 'fresh' };
      }
      if (!entries(target).filter((n) => n !== SCRATCH).length) {
        writeMark(earlier, now);
        let renamed = false, last = null;
        for (let i = 0; i < RENAME_TRIES && !renamed; i++) {
          try {
            if (kindOf(target)) fs.rmSync(target, { recursive: true, force: true });
            fs.renameSync(earlier, target);
            renamed = true;
          } catch (e) { last = e; sleep(100 * (i + 1)); }
        }
        seen.delete(root);
        if (renamed) {
          try { link(root, now); } catch (e) {
            /* If a hook has just created a real folder of the earlier name, keep() moves its contents into the folder
               in use and puts the link back. */
            log(`work plan folder: moved; the link of the earlier name is made later (${(e && e.message) || e})`);
          }
          return { how: 'renamed' };
        }
        try { fs.unlinkSync(path.join(earlier, MARK)); } catch (_) { /* gone already */ }
        log(`work plan folder: renaming it failed (${(last && last.message) || last}); copying it instead`);
      }
      const replaced = path.join(target, `replaced-${stamp(now)}`);
      fs.mkdirSync(target, { recursive: true });
      merge(earlier, target, replaced, 'copy');
      writeMark(target, now);
      seen.delete(root);
      merge(earlier, target, replaced, 'again');
      /* The new folder contains every file from the earlier folder; link() would merge the earlier folder once more and
         duplicate each file in `replaced`. */
      fs.rmSync(earlier, { recursive: true, force: true });
      link(root, now);
      return { how: 'merged' };
    });
  } catch (e) {
    seen.delete(root);
    return { how: 'failed', error: (e && e.message) || String(e) };
  }
}

/** Run from the timer. Merges a real folder of the earlier name into the folder in use, then links the earlier name
    again unless dropLink() has ended that for good. */
function keep(root, { now = Date.now(), log = () => {} } = {}) {
  if (!moved(root)) return 'unmoved';
  try {
    return withLock(newOf(root), () => {
      if (!readMark(root).linkDroppedAt) return link(root, now);
      if (kindOf(earlierOf(root)) !== 'dir') return 'dropped';
      merge(earlierOf(root), newOf(root), path.join(newOf(root), `replaced-${stamp(now)}`), 'move');
      fs.rmSync(earlierOf(root), { recursive: true, force: true });
      return 'emptied';
    });
  } catch (e) {
    log(`work plan folder: keeping the link of the earlier name: ${(e && e.message) || e}`);
    return 'failed';
  }
}

/*
 * Whether every installed extension that reads the folder declares that it follows the rule. `extensions` is
 * vscode.extensions, or anything with getExtension(id).
 */
function readersFollow(extensions) {
  return READERS.every((id) => {
    const ext = extensions && typeof extensions.getExtension === 'function' ? extensions.getExtension(id) : null;
    return !ext || Number((ext.packageJSON || {})[READER_FIELD]) >= READER_RULE;
  });
}

/*
 * Whether a Claude Code process that started before `since` still runs. Claude Code records each of its processes in
 * `sessionsDir` (<config>/sessions) as <pid>.json, with pid and startedAt.
 */
function startedBefore(sessionsDir, since, alive) {
  for (const n of entries(sessionsDir)) {
    if (!/^\d+\.json$/.test(n)) continue;
    let d;
    try { d = JSON.parse(fs.readFileSync(path.join(sessionsDir, n), 'utf8')); } catch (_) { continue; }
    const pid = Number(d && d.pid), at = Number(d && d.startedAt);
    if (pid > 0 && at > 0 && at < since && alive(pid)) return true;
  }
  return false;
}

/** True once the link may go (see the top of this file). */
function linkDue(root, { sessionsDir, alive = running, extensions, now = Date.now() }) {
  if (!moved(root) || kindOf(earlierOf(root)) !== 'link') return false;
  const at = switchedAt(root);
  return !!at && now - at >= LINK_KEEP_MS && readersFollow(extensions) && !startedBefore(sessionsDir, at, alive);
}

/** True when the earlier name is a link or does not exist. */
const earlierSafe = (root) => ['', 'link'].includes(kindOf(earlierOf(root)));

/** Under the lock, dropLink() records linkDroppedAt in the mark so keep() will not restore the link of the earlier
    name, and removes the link. It returns false, changing nothing, when the earlier name is not a link. The caller must
    check linkDue() first. */
function dropLink(root, now = Date.now()) {
  return withLock(newOf(root), () => {
    if (kindOf(earlierOf(root)) !== 'link') return false;
    const tmp = path.join(newOf(root), `${MARK}.${process.pid}.tmp`);
    fs.writeFileSync(tmp, JSON.stringify(Object.assign(readMark(root), { linkDroppedAt: now })) + '\n');
    fs.renameSync(tmp, path.join(newOf(root), MARK));
    fs.unlinkSync(earlierOf(root));
    return true;
  });
}

/** Removes a dangling link of the earlier name; true if there was one. */
function dropDangling(root) {
  if (kindOf(earlierOf(root)) !== 'link') return false;
  try { fs.statSync(earlierOf(root)); return false; } catch (_) { /* names nothing */ }
  fs.unlinkSync(earlierOf(root));
  seen.delete(root);
  return true;
}

const running = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return !!e && e.code === 'EPERM'; } };

module.exports = { NAME, EARLIER_NAME, MARK, LINK_KEEP_MS, READERS, READER_FIELD, READER_RULE, moved, inUse, movedAt, switchedAt, noteSwitched, move, keep,
  readersFollow, startedBefore, linkDue, dropLink, dropDangling, earlierSafe, merge, running, canLink };
