// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * The companion plugin's data folder, where its hooks keep every conversation's plan, and its move to the folder's new
 * name.
 *
 * Claude Code names a plugin's data folder <plugin>-<marketplace> in <config>/plugins/data. The plugin's marketplace
 * was renamed, so the folder gets the new name too. Which of the two is in use follows the rule in the plugin's
 * hooks/claude_data.py, whose names are read from that file, so that the hooks, the other extensions' scripts and this
 * extension cannot disagree: the folder of the new name once it holds MARK, else the earlier one.
 *
 * move() renames the earlier folder to the new name, with MARK written into it first so that the mark arrives with the
 * move, and leaves a link of the earlier name to the new folder, a junction on Windows. A conversation that started
 * before the move is handed the earlier folder until it ends, an earlier release of an extension that reads the folder
 * knows only that name, and a command written before the move names it: through the link they all reach the same
 * files. A folder of the new name that already holds files is merged instead: everything is copied into it, the mark
 * written last, and what was written meanwhile copied again before the earlier folder goes.
 *
 * keep() runs from a timer. Unregistering the earlier marketplace removes the link, and Claude Code then creates the
 * earlier folder again, a real one, before each hook of a conversation that started before the move. Whatever lands
 * there is moved into the folder in use and the link put back.
 *
 * linkDue() says when the link may go: once no Claude Code process that started before the plugin was registered
 * under the new name alone is running, every
 * installed extension that reads the folder declares that it follows the rule, and LINK_KEEP_MS has passed since then,
 * for windows that have not loaded an extension's newer release yet.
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
/* How long after the move the link stays at least; see the top of this file. */
const LINK_KEEP_MS = 7 * 24 * 3600 * 1000;
/* The extensions that read this folder, and the package.json field with which a release says it follows the rule. */
const READERS = ['xnervwang.codex-plus', 'xnervwang.opencode-agent-plus'];
const READER_FIELD = 'agentWorkPlanDataFolder';
const READER_RULE = 2;
/* Of a folder of the new name, which files Claude Code or a hook may leave in it before the move: no plan among them. */
const SCRATCH = 'pycache';
/* How often the mark is looked for while the earlier folder is in use. */
const CHECK_MS = 2000;
/* A file the hooks may be writing when the folder is renamed on Windows makes the rename fail for a moment. */
const RENAME_TRIES = 5;

const marked = (root) => { try { return fs.statSync(path.join(root, NAME, MARK)).isFile(); } catch (_) { return false; } };
/* Per plugins/data folder: once moved it stays moved; until then the mark is looked for at most every CHECK_MS. */
const seen = new Map();
function moved(root) {
  const s = seen.get(root);
  if (s && (s.moved || Date.now() - s.at < CHECK_MS)) return s.moved;
  const m = marked(root);
  seen.set(root, { moved: m, at: Date.now() });
  return m;
}
/** The folder in use in `root`, a <config>/plugins/data folder. */
const inUse = (root) => path.join(root, moved(root) ? NAME : EARLIER_NAME);
const earlierOf = (root) => path.join(root, EARLIER_NAME);
const newOf = (root) => path.join(root, NAME);

const kindOf = (p) => { try { const st = fs.lstatSync(p); return st.isSymbolicLink() ? 'link' : st.isDirectory() ? 'dir' : 'file'; } catch (_) { return ''; } };
const entries = (dir) => { try { return fs.readdirSync(dir); } catch (_) { return []; } };
const mtime = (p) => { try { return fs.statSync(p).mtimeMs; } catch (_) { return 0; } };
const sleep = (ms) => { const end = Date.now() + ms; while (Date.now() < end) { /* a short wait, under the lock */ } };
const stamp = (now) => new Date(now).toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');

function writeMark(dir, now) {
  const tmp = path.join(dir, `${MARK}.${process.pid}.tmp`);
  fs.writeFileSync(tmp, JSON.stringify({ format: 1, movedAt: now, from: EARLIER_NAME }) + '\n');
  fs.renameSync(tmp, path.join(dir, MARK));
}
const readMark = (root) => { try { return JSON.parse(fs.readFileSync(path.join(root, NAME, MARK), 'utf8')) || {}; } catch (_) { return {}; } };
/** When the folder moved, from its mark, or 0. */
const movedAt = (root) => Number(readMark(root).movedAt) || 0;
/** When the plugin was registered under the new marketplace name alone (noteSwitched()), or 0: a conversation that
    started before then may have loaded the plugin under the earlier name. */
const switchedAt = (root) => Number(readMark(root).switchedAt) || 0;
/* The mark with `fields` added, under the lock. */
function noteMark(root, fields) {
  return withLock(newOf(root), () => {
    const tmp = path.join(newOf(root), `${MARK}.${process.pid}.tmp`);
    fs.writeFileSync(tmp, JSON.stringify(Object.assign(readMark(root), fields)) + '\n');
    fs.renameSync(tmp, path.join(newOf(root), MARK));
  });
}
/** Records that the earlier marketplace name is unregistered, once. */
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
 * `from` into `to`, entry by entry, folders merged the same way. mode 'copy' copies what `to` lacks, and of two files of
 * one name keeps the newer in `to` and puts the older one in `replaced`, so that nothing is lost. 'again' copies only
 * what is newer than its copy, for a second pass over a folder still being written. 'move' moves instead of copying,
 * and drops the hooks' bytecode rather than move it.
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

/* Whether a link to the new folder can be made in `root` at all: tried with a name of its own. */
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

/* The link of the earlier name to the new folder; a real folder there is moved into the new one first. */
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
 * Moves the earlier folder in `root` to the new name, once, under a lock all windows share. Returns { how, error }: how
 * is 'moved' (done before, by this or another window), 'renamed', 'merged', 'fresh' (there was no earlier folder) or
 * 'failed'. Where no link can be made, nothing moves, so that the earlier folder stays the one in use for everyone.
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
            /* A real folder of the earlier name that a hook made just now is moved in by keep(). */
            log(`work plan folder: moved; the link of the earlier name is made later (${(e && e.message) || e})`);
          }
          return { how: 'renamed' };
        }
        try { fs.unlinkSync(path.join(earlier, MARK)); } catch (_) { /* never written */ }
        log(`work plan folder: renaming it failed (${(last && last.message) || last}); copying it instead`);
      }
      const replaced = path.join(target, `replaced-${stamp(now)}`);
      fs.mkdirSync(target, { recursive: true });
      merge(earlier, target, replaced, 'copy');
      writeMark(target, now);
      seen.delete(root);
      merge(earlier, target, replaced, 'again');
      /* Everything in it has its copy now; merging it once more would put a second copy of each file in `replaced`. */
      fs.rmSync(earlier, { recursive: true, force: true });
      link(root, now);
      return { how: 'merged' };
    });
  } catch (e) {
    seen.delete(root);
    return { how: 'failed', error: (e && e.message) || String(e) };
  }
}

/** Puts the link back and what landed in a real earlier folder into the folder in use; for the timer. Once dropLink()
    has removed the link for good, a real earlier folder is still moved in, and no link is made. */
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
 * Whether a Claude Code process that started before `since` is still running, from Claude Code's records of its
 * processes in `sessionsDir` (<config>/sessions/<pid>.json, with pid and startedAt). `alive(pid)` says whether a pid
 * runs.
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

/** Whether the link may go now (see the top of this file). */
function linkDue(root, { sessionsDir, alive = running, extensions, now = Date.now() }) {
  if (!moved(root) || kindOf(earlierOf(root)) !== 'link') return false;
  const at = switchedAt(root);
  return !!at && now - at >= LINK_KEEP_MS && readersFollow(extensions) && !startedBefore(sessionsDir, at, alive);
}

/** Whether nothing but the link to the moved folder, or nothing, has the earlier name. */
const earlierSafe = (root) => ['', 'link'].includes(kindOf(earlierOf(root)));

/** Removes the link of the earlier name for good, under the lock, the mark recording it; returns whether it went. */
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

/** Removes the link of the earlier name when what it names is gone; returns whether it went. */
function dropDangling(root) {
  if (kindOf(earlierOf(root)) !== 'link') return false;
  try { fs.statSync(earlierOf(root)); return false; } catch (_) { /* names nothing */ }
  fs.unlinkSync(earlierOf(root));
  seen.delete(root);
  return true;
}

/** Whether a pid runs on this machine. */
const running = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return !!e && e.code === 'EPERM'; } };

module.exports = { NAME, EARLIER_NAME, MARK, LINK_KEEP_MS, READERS, READER_FIELD, READER_RULE, moved, inUse, movedAt, switchedAt, noteSwitched, move, keep,
  readersFollow, startedBefore, linkDue, dropLink, dropDangling, earlierSafe, merge, running, canLink };
