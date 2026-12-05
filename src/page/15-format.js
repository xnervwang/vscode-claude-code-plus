// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

// Clock and date formatting.
// Fragment of the in-page script - see README.md in this folder.

  // Month before day, and the year only when it is not the current one (agentPlusKit.stamp): the work plan tree writes
  // dates this way, and a different order here would let 01/10 mean two different days.
  /* Kept by the time, for as long as today is the day it was written on: what a time looks like depends only on it and
     on today's date, which is read at most once a second. */
  var fmtMemo = new Map(), fmtDay = '', fmtDayAt = 0;
  var fmt = function(ms){
    if (typeof ms !== 'number') return agentPlusKit.stamp(ms);
    var now = Date.now();
    if (now - fmtDayAt >= 1000 || now < fmtDayAt) {
      fmtDayAt = now;
      var day = new Date().toDateString();
      if (day !== fmtDay) { fmtDay = day; fmtMemo.clear(); }
    }
    var got = fmtMemo.get(ms);
    if (got === undefined) {
      got = agentPlusKit.stamp(ms);
      if (fmtMemo.size >= 20000) fmtMemo.clear();
      fmtMemo.set(ms, got);
    }
    return got;
  };
