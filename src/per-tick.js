// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Memoize `read()` for the current turn of the event loop. A timer or event handler asks for the same value several
 * times while it runs, and it is computed once per turn. forget() drops the value at once, for code that has just
 * changed something it is computed from and asks again in the same turn.
 */
function perTick(read) {
  let value, have = false, turn = 0;
  const get = () => {
    if (!have) {
      value = read();
      have = true;
      const mine = ++turn;
      setImmediate(() => { if (turn === mine) have = false; });
    }
    return value;
  };
  get.forget = () => { have = false; value = undefined; };
  return get;
}

module.exports = { perTick };
