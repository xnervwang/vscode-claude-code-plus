// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * A digest of the code in an installed copy of this extension: every file under the folder, by relative path and
 * content, with package.json read without the __metadata VS Code writes into it at each install, so two installs of
 * the same package give the same digest.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SKIP_DIR = new Set(['__pycache__', 'node_modules']);
const counted = (e) => (e.isDirectory() ? !SKIP_DIR.has(e.name) : e.isFile() && !e.name.endsWith('.pyc'));

function files(root, rel = '') {
  let out = [];
  let names;
  try { names = fs.readdirSync(path.join(root, rel), { withFileTypes: true }); } catch (_) { return out; }
  for (const e of names.filter(counted)) {
    const r = rel ? rel + '/' + e.name : e.name;
    if (e.isDirectory()) out = out.concat(files(root, r)); else out.push(r);
  }
  return out;
}

async function filesAsync(root, rel = '') {
  let out = [];
  let names;
  try { names = await fs.promises.readdir(path.join(root, rel), { withFileTypes: true }); } catch (_) { return out; }
  for (const e of names.filter(counted)) {
    const r = rel ? rel + '/' + e.name : e.name;
    if (e.isDirectory()) out = out.concat(await filesAsync(root, r)); else out.push(r);
  }
  return out;
}

/* What the file at relative path `r` adds to the digest. */
function add(h, r, body) {
  if (r === 'package.json') {
    const pkg = JSON.parse(body.toString('utf8'));
    delete pkg.__metadata;
    body = Buffer.from(JSON.stringify(pkg));
  }
  h.update(r).update('\0').update(String(body.length)).update('\0').update(body);
}

/** Hex digest, or '' when the folder cannot be read. */
function digest(root) {
  const list = files(root).sort();
  if (!list.length) return '';
  const h = crypto.createHash('sha256');
  try {
    for (const r of list) add(h, r, fs.readFileSync(path.join(root, r)));
  } catch (_) { return ''; }
  return h.digest('hex');
}

/** The same digest, read without blocking the thread. A window's start uses it, since a synchronous read would hold
    the host up. */
async function digestAsync(root) {
  const list = (await filesAsync(root)).sort();
  if (!list.length) return '';
  const h = crypto.createHash('sha256');
  try {
    for (const r of list) add(h, r, await fs.promises.readFile(path.join(root, r)));
  } catch (_) { return ''; }
  return h.digest('hex');
}

module.exports = { digest, digestAsync };
