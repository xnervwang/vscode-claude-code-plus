// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.
'use strict';
/*
 * Which sections of test/check.js a staged change can reach, for `node test/check.js --staged`, which the pre-commit hook
 * runs. The whole suite runs before a push to main (build/git-hooks/pre-push), so a section left out here is still run
 * before the change reaches main; what this has to avoid is leaving out a section often, not ever.
 *
 * A section of check.js starts with a line `if (section(...)) {` and runs to the next section or to a part that always
 * runs. It runs when the staged diff of check.js changes one of its lines, or when its text names a staged file or a
 * file that requires or imports one. A file is named by its file name (`relay.js`, `plan-row.py`) or by the end of a
 * require path (`/relay'`). A page fragment counts as a change to src/webview.js, which puts the fragments together.
 * A change to check.js outside every section, to this file or to the hooks runs every section, as does a commit whose
 * changes cannot be read.
 */
const cp = require('child_process');
const fs = require('fs');
const path = require('path');

/* The openings matched, each at the start of a line after any indentation: `if (section('<title>')) {` for a section
   that runs on its own, or `if (section('<title>', 'always')) {` for one check.js runs whatever is staged; and
   `console.log('\n<title>');` for a part that always runs. */
const SECTION = /^(\s*)if \(section\('(.*?)'(?:, 'always')?\)\) \{\s*$/;
const HEADER = /^(\s*)console\.log\('\\n(.*)'\);\s*$/;
/* A change to the picker or to a hook can change which sections run, so it runs them all. */
const ALL = new Set(['test/sections.js', 'build/git-hooks/pre-commit', 'build/git-hooks/pre-push']);

/* The GIT_* variables a hook sets would point git at another repository or index than `root`'s. The index read is the
   one the pre-commit hook names in CCP_STAGED_INDEX, which `git commit -- <path>` makes the commit from. */
function git(root, args) {
  const env = Object.assign({}, process.env);
  for (const k of Object.keys(env)) if (k.startsWith('GIT_')) delete env[k];
  if (process.env.CCP_STAGED_INDEX) env.GIT_INDEX_FILE = process.env.CCP_STAGED_INDEX;
  return cp.execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', env, maxBuffer: 64 * 1024 * 1024 });
}

/* The parts of check.js's source `lines`: { title, from, to, block, parent } with 0-based line numbers, `to` exclusive,
   `block` true for a section that runs on its own, and `parent` the index of the enclosing part, found by indentation,
   or -1. A part runs to the next one at any depth. */
function sectionsOf(lines) {
  const heads = [];
  for (let i = 0; i < lines.length; i++) {
    const m = SECTION.exec(lines[i]) || HEADER.exec(lines[i]);
    if (!m) continue;
    const depth = m[1].length;
    let parent = -1;
    for (let k = heads.length - 1; k >= 0; k--) if (heads[k].depth < depth) { parent = k; break; }
    heads.push({ title: m[2].replace(/\\'/g, "'"), from: i, block: SECTION.test(lines[i]), depth, parent });
  }
  return heads.map((h, k) => ({ title: h.title, from: h.from, to: k + 1 < heads.length ? heads[k + 1].from : lines.length,
    block: h.block, parent: h.parent }));
}

/* The 0-based lines of the new side that the unified diff `diff` (with -U0) adds or changes. */
function changedLines(diff) {
  const out = new Set();
  for (const m of diff.matchAll(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm)) {
    const at = Number(m[1]), n = m[2] === undefined ? 1 : Number(m[2]);
    if (n === 0) out.add(Math.max(0, at - 1));
    for (let k = 0; k < n; k++) out.add(at - 1 + k);
  }
  return out;
}

/* Every repository file that requires, imports or puts together one of `changed`, directly or through other such files,
   with those files themselves. */
function reach(root, changed, files) {
  const by = new Map();
  const link = (from, to) => { if (!by.has(to)) by.set(to, new Set()); by.get(to).add(from); };
  for (const f of files) {
    let text;
    try { text = fs.readFileSync(path.join(root, f), 'utf8'); } catch (_) { continue; }
    if (f.endsWith('.js')) {
      for (const m of text.matchAll(/require\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g)) {
        let to = path.posix.normalize(path.posix.join(path.posix.dirname(f), m[1]));
        if (!to.endsWith('.js') && !to.endsWith('.json')) to += '.js';
        link(f, to);
      }
    } else if (f.endsWith('.py')) {
      for (const m of text.matchAll(/^\s*(?:from|import)\s+([A-Za-z_]\w*)/gm)) link(f, path.posix.join(path.posix.dirname(f), m[1] + '.py'));
    }
  }
  for (const f of files) if (/^src\/page\/[^/]+\.js$/.test(f)) link('src/webview.js', f);
  const seen = new Set(changed), queue = [...changed];
  while (queue.length) for (const from of by.get(queue.shift()) || []) if (!seen.has(from)) { seen.add(from); queue.push(from); }
  return seen;
}

/* The strings that count as naming file `f` in a section's text. */
function namesOf(f) {
  const base = path.posix.basename(f), stem = base.replace(/\.[^.]+$/, '');
  return [base, `/${stem}'`, `/${stem}"`];
}

/*
 * The titles of the sections to run for what is staged in the repository at `root`, whose check.js is `file`; null to
 * run every section. `why` says how they were chosen.
 */
function pick(root, file) {
  try {
    const names = git(root, ['diff', '--cached', '--name-only', '--no-renames']).split('\n').filter(Boolean);
    if (!names.length) return { titles: null, why: 'nothing is staged' };
    const hit = names.find((n) => ALL.has(n));
    if (hit) return { titles: null, why: `${hit} changed` };
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    const sections = sectionsOf(lines);
    const titles = new Set();
    const self = path.relative(root, file).split(path.sep).join('/');
    if (names.includes(self)) {
      for (const at of changedLines(git(root, ['diff', '--cached', '-U0', '--', self]))) {
        const s = sections.find((x) => at >= x.from && at < x.to);
        if (!s || !s.block) return { titles: null, why: `check.js changed at line ${at + 1}, outside a section that runs on its own` };
        titles.add(s.title);
      }
    }
    const files = git(root, ['ls-files']).split('\n').filter((f) => /\.(js|py)$/.test(f));
    const words = [...reach(root, names.filter((n) => n !== self), files)].flatMap(namesOf);
    for (const s of sections) {
      if (!s.block || titles.has(s.title)) continue;
      const text = lines.slice(s.from, s.to).join('\n');
      if (words.some((w) => text.includes(w))) titles.add(s.title);
    }
    /* A nested section runs only inside the part around it. */
    for (const s of sections) {
      if (!titles.has(s.title)) continue;
      for (let p = s.parent; p >= 0; p = sections[p].parent) if (sections[p].block) titles.add(sections[p].title);
    }
    return { titles, why: `${names.length} staged file(s)`, of: sections.filter((s) => s.block).length };
  } catch (e) {
    return { titles: null, why: `the staged change could not be read: ${String((e && e.message) || e).split('\n')[0]}` };
  }
}

module.exports = { pick, sectionsOf, changedLines, reach, namesOf, SECTION, HEADER };
