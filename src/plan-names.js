// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * The names in the plan directory, kept current from the watch the extension holds on it (watchStewards in
 * extension.js) instead of listing it on every pass: it holds thousands of files, and several timers list it. Each name
 * the watch reports is looked up on its own; a change it reports without a name, or LIST_MS since the last listing,
 * lists the directory again. Without a watch, every call lists the directory.
 */
const fs = require('fs');
const path = require('path');

const LIST_MS = 5 * 60000;
let watched = '';
let cache = null;
/* Counts the times a name ending in .json joined or left the names kept, or they were listed again (version()). */
let generation = 0;

/** The directory now watched, or '' when the watch is gone. */
function watching(dir) {
  watched = dir || '';
  if (!cache || cache.dir !== watched) cache = null;
}

/** A change the watch reported in `dir`, for the entry `name`, or for an unknown one when name is empty. */
function changed(dir, name) {
  if (!cache || cache.dir !== dir) return;
  if (!name) { cache = null; generation++; return; }
  const had = cache.names.has(name);
  if (fs.existsSync(path.join(dir, name))) cache.names.add(name);
  else cache.names.delete(name);
  if (had !== cache.names.has(name) && name.endsWith('.json')) generation++;
}

/* The kept names of the watched `dir`, listed again when LIST_MS old; null when `dir` is not watched. */
function kept(dir, now) {
  if (!watched || watched !== dir) return null;
  if (!cache || cache.dir !== dir || now - cache.at >= LIST_MS) { cache = { dir, names: new Set(fs.readdirSync(dir)), at: now }; generation++; }
  return cache.names;
}

/** The entries of `dir`, as fs.readdirSync gives them; throws as it does. */
function names(dir, now = Date.now()) {
  const set = kept(dir, now);
  return set ? [...set] : fs.readdirSync(dir);
}

/** Whether `dir` has the entry `name`, from the kept names while the directory is watched. */
function has(dir, name, now = Date.now()) {
  let set = null;
  try { set = kept(dir, now); } catch (_) { return false; }
  return set ? set.has(name) : fs.existsSync(path.join(dir, name));
}

/** A number that stays the same while the .json files in `dir` stay the same ones, as far as the watch tells; null when
    `dir` is not watched or its names are not kept now, so that nothing can be kept by it. */
function version(dir) {
  return watched && watched === dir && cache && cache.dir === dir ? generation : null;
}

module.exports = { names, has, changed, watching, version, LIST_MS };
