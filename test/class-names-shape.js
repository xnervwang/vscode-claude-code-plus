// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * The page script (src/page/*.js, and the rules src/webview.js writes into the panel) finds Claude Code's elements by a
 * part of a class name, as in [class*="userMessage_"], and by test id, as in [data-testid="assistant-message"]. Claude
 * Code's class names end in a hash that changes from build to build, which is why only a part is matched. A release can
 * rename the part itself while every edit still matches exactly once, and the feature that relied on it then stops
 * working with no error. This reads every such part and test id out of the sources and looks for each in a pristine
 * bundle:
 *
 *   a class part   in the name of a class selector in index.css, or at the start of or inside a quoted name in index.js
 *                  (a class given its style elsewhere is still named in the bundle's table of class names)
 *   a test id      as a quoted value in index.js, or in index.css
 *
 * Usage: node test/class-names-shape.js <webview/index.css> <webview/index.js>
 * Exits 1 when a part or a test id is in neither file, and 2 when a file cannot be read.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const CLASS_PART = /\[class\*=\\?["']([^"'\\\]]+)\\?["']\]/g;
const TEST_ID = /\[data-testid=\\?["']([^"'\\\]]+)\\?["']\]/g;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/* Every class part and test id the page script looks for, each list sorted and without repeats. */
function wanted(root = ROOT) {
  const dir = path.join(root, 'src', 'page');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort().map((f) => path.join(dir, f))
    .concat(path.join(root, 'src', 'webview.js'));
  const classes = new Set(), testIds = new Set();
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    for (const m of src.matchAll(CLASS_PART)) classes.add(m[1]);
    for (const m of src.matchAll(TEST_ID)) testIds.add(m[1]);
  }
  return { classes: [...classes].sort(), testIds: [...testIds].sort() };
}

/* The parts and test ids of `want` found in neither the stylesheet `css` nor the script `js`. */
function missing(css, js, want = wanted()) {
  const classHere = (part) => new RegExp('\\.[\\w-]*' + esc(part)).test(css) || new RegExp('["\'`][\\w$-]*' + esc(part)).test(js);
  const quoted = (id) => new RegExp('["\'=]' + esc(id) + '["\'\\]]');
  return {
    classes: want.classes.filter((p) => !classHere(p)),
    testIds: want.testIds.filter((id) => !quoted(id).test(js) && !quoted(id).test(css)),
  };
}

if (require.main === module) {
  const [cssFile, jsFile] = process.argv.slice(2);
  let css, js;
  try {
    css = fs.readFileSync(cssFile, 'utf8');
    js = fs.readFileSync(jsFile, 'utf8');
  } catch (e) {
    console.error(`class names: ${e.message}`);
    process.exit(2);
  }
  const want = wanted();
  const gone = missing(css, js, want);
  if (!gone.classes.length && !gone.testIds.length) {
    console.log(`  ok    the ${want.classes.length} class name parts and ${want.testIds.length} test ids the page script looks for are all in the panel's bundle`);
  } else {
    if (gone.classes.length) console.log(`  FAIL  class name parts the page script looks for are gone from the panel's bundle: ${gone.classes.join(', ')}`);
    if (gone.testIds.length) console.log(`  FAIL  test ids the page script looks for are gone from the panel's bundle: ${gone.testIds.join(', ')}`);
    process.exit(1);
  }
}

module.exports = { wanted, missing };
