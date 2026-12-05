// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Whether the Claude Code running in this window loaded its host before the host file was patched. Another window can
 * patch the file while this window's Claude Code is starting; this window then finds it patched and writes nothing, so
 * it asks for no reload, yet its Claude Code keeps the code it loaded until the window reloads. The patched host sets
 * __cceSessionsShown on globalThis while Claude Code activates (the edit "tab record at start" in src/host.js), so
 * Claude Code active without it, check after check, runs the code from before the patch.
 *
 * `active` and `hooked` are read on each check; `onStale` is called at most once. Returns a function that stops the
 * checks.
 */
function watch({ active, hooked, onStale, every = 2000, misses = 3, tries = 30, later = setTimeout, cancel = clearTimeout }) {
  let missed = 0, left = tries, timer = null;
  const tick = () => {
    timer = null;
    if (hooked()) return;
    if (!active()) missed = 0;
    else if (++missed >= misses) { onStale(); return; }
    if (--left > 0) timer = later(tick, every);
  };
  tick();
  return () => { if (timer) cancel(timer); timer = null; };
}

module.exports = { watch };
