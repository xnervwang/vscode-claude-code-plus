// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * What src/update-hold.js tries on a newer Claude Code before installing it: the file of each patch target, read out of
 * the newer package, patched as this extension would patch it once installed. The version fits when every target
 * patches with no error and no group of edits stopped.
 */
const path = require('path');
const ADAPTERS = require('./adapters');

/* Each target's file, as a path inside the extension folder with forward slashes. */
const ROOT = path.join(path.sep, 'cce-root');
const relOf = (adapter) => path.relative(ROOT, adapter.targetFile(ROOT)).split(path.sep).join('/');
const FILES = ADAPTERS.map(relOf);

function trial(files, adapters = ADAPTERS) {
  const problems = [];
  for (const a of adapters) {
    const rel = relOf(a);
    const src = files.get(rel);
    if (typeof src !== 'string') { problems.push(`${a.name}: ${rel} is not in the package`); continue; }
    let r;
    try { r = a.patchSource(src); } catch (e) { r = { error: e.message }; }
    if (r.error) problems.push(`${a.name}: ${r.error}`);
    else if (r.stopped && r.stopped.length) problems.push(`${a.name}: would stop ${r.stopped.map((s) => (s.edit ? `${s.name} (${s.edit})` : s.name)).join(', ')}`);
  }
  return { ok: problems.length === 0, problems };
}

module.exports = { FILES, trial, relOf };
