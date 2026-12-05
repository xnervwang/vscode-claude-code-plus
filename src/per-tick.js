// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Memoize `read()` for the current turn of the event loop: a timer or event handler that asks for the value several
 * times while it runs gets one computation. forget() drops the value, for code that has just changed one of its inputs
 * and asks again in the same turn.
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
