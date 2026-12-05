// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

// Making the always-visible usage meter read correctly.
// Fragment of the in-page script - see README.md in this folder.

  // The meter's artwork has three fixed states - an arc covering half the circle, one covering three quarters, one
  // almost closed - because Claude Code only ever showed it below half remaining. Always visible it would read
  // half-full on an empty conversation and then jump between the three. Each state covers a known extent, so
  // trimming the drawn arc to (real figure / that extent) turns all three into one continuous reading.
  var meterExtent = function(used){ return used <= 50 ? 50 : used <= 75 ? 75 : 99; };
  /* The arc's length, kept with the arc and its outline: measuring it lays the page out, and the sweep and the timer both
     trim the meter, mostly to the figure it already shows. */
  var meterArc = null;
  var trimMeter = function(btn, used){
    var arc = btn.querySelector('svg path[stroke*="orange"]') || btn.querySelector('svg path:last-of-type');
    if (!arc || typeof arc.getTotalLength !== 'function') return;
    var d = arc.getAttribute('d'), kept = meterArc && meterArc.arc === arc && meterArc.d === d ? meterArc : null;
    if (kept && kept.used === used && arc.style.strokeDasharray === kept.want) return;
    var len = kept ? kept.len : 0;
    if (!kept) { try { len = arc.getTotalLength(); } catch (e) { return; } }
    if (!(len > 0)) return;
    var shown = Math.max(0, Math.min(1, used / meterExtent(used))) * len;
    var want = shown.toFixed(2) + ' ' + (len + 1).toFixed(2);
    if (arc.style.strokeDasharray !== want) arc.style.strokeDasharray = want;
    meterArc = { arc: arc, d: d, len: len, used: used, want: want };
  };
  // The figure the meter was handed, taken from the meter itself rather than worked out again from the session's token
  // counts. Two reasons, and the first is a defect this replaced: the session object is reachable only through a
  // message, so on a conversation with none the arc was never trimmed and read as the full extent of its artwork.
  // The second is that recomputing it means holding a copy of the panel's own denominator - the window less the
  // reserved output less the margin kept for an auto-compact - which can be changed upstream without notice.
  var meterUsed = function(btn){
    for (var f = fiber(btn), i = 0; f && i < 12; f = f.return, i++) {
      var pr = f.memoizedProps;
      if (pr && typeof pr.percentageUsed === 'number') return pr.percentageUsed;
    }
    // The same figure, rounded, is on the button for screen readers.
    var m = /(\d+)%/.exec(btn.getAttribute('aria-label') || '');
    return m ? Number(m[1]) : null;
  };
  /*
   * The window size a reopened conversation is missing, filled in until the panel learns the real one.
   *
   * Reopened, the panel replays the transcript and recovers the token count, but the window only ever arrives on the
   * message that closes a turn, and that message is not written to the transcript. So until the first reply finishes the
   * meter has no denominator and draws nothing, and the per-reply figure has no share to show. This writes only while
   * the panel has no window of its own, and the first real one replaces it.
   *
   * A panel that starts another conversation keeps the last one's window until the new one's first turn closes. When
   * the tokens already exceed that window it cannot be this conversation's, and it is replaced the same way.
   *
   * The window comes first from the conversation's latest report from its CLI, which the host has whenever the
   * conversation ran in this window (src/session-totals.js, handed over by 77-kept-figures.js): the window that report
   * gives for the model the panel would have looked up is the one the message closing the turn would have brought. A
   * report that says less than 1M while a [1m] model is picked is from before that pick and is not used.
   *
   * Without such a report, two sizes, told apart by the [1m] marker on the model that was picked. A table like that goes
   * stale without saying so, and some models have a large window without the marker; it is acceptable here only because
   * it is shown until the first turn closes and no longer, and a share worked out against it is not kept on disk
   * (windowGuessed). Over 200,000 tokens already settles it whatever the model says: a standard window cannot hold that
   * many.
   *
   * After a pick of a [1m] model that follows a standard one, the panel keeps the standard window until the first turn
   * on the new model closes, so the meter and the share of the window in use shown on that turn's tool calls are
   * worked out against 200,000 while its reply uses 1M. A window under 1M is therefore replaced too while a [1m] model
   * is picked, but only one the panel had before that pick: a window the panel learns after that pick is the panel's
   * own and is kept. The other way round is left alone: a pick without the marker can still have the large window.
   * A window written here is the page's, not the panel's, until the panel closes a turn: the panel copies the window it
   * holds into every token update, and sets a window and the cost only when a turn closes. So while the window written
   * here is still the one held and the cost has not changed, it is worked out again from the panel's window it
   * replaced, and a [1m] pick taken back before the turn closes gets the panel's window back.
   *
   * The reserved output is filled too. The meter divides by the window less min(reserve, cap) less a margin, so a reserve
   * left at 0 would read low and then jump when the first reply lands. The report's own reserve goes with its window;
   * otherwise any value at or above the cap gives the panel's own figure without this file holding a copy of the cap,
   * and nothing else in the panel reads that field.
   *
   * Nothing is written while the token count is 0. If the replay did not recover it, a meter reading 0% on a
   * conversation that may hold most of a million tokens says something false, which is worse than saying nothing.
   *
   * The cost is not written into the panel: the panel sets it only when a turn closes, and this file tells its own
   * window from the panel's by that. 75-turn-stats.js shows the report's cost until the panel has one.
   */
  var STANDARD_WINDOW = 200000, LARGE_WINDOW = 1000000;
  /* The panel's own window last seen here, and the model picked when the panel set it. */
  var winSeen = -1, pickAtWin = '';
  /* What this page wrote and still holds: the signal, the window it wrote, the panel's window and reserve that window
     replaced, the cost at the time, and whether the window was guessed rather than reported. */
  var winMine = null;
  /* The window and reserve the latest report gives for the model the panel would look up - by the panel's own key, then
     by the pick, each as it is and then without the 1M marker or a provider prefix, where only one reported model
     matches - or null. */
  var reportedWindow = function(pick){
    var use = usageHere(), w = use && use.windows;
    if (!w || typeof w !== 'object') return null;
    var main = sessionRef.currentMainLoopModel && sessionRef.currentMainLoopModel.value;
    var keys = [sessionRef.turnFallbackModel, main, pick].filter(function(k){ return typeof k === 'string' && k; });
    var fit = function(e){
      return e && typeof e === 'object' && Number.isInteger(e.win) && e.win > 0
        ? { win: e.win, out: Number.isInteger(e.out) && e.out > 0 ? e.out : 0 } : null;
    };
    var base = function(x){ return String(x).replace(/\[1m\]$/i, '').replace(/^(?:[a-z]+\.)?anthropic\./i, ''); };
    var names = Object.keys(w), i, hit;
    for (i = 0; i < keys.length; i++) if (Object.prototype.hasOwnProperty.call(w, keys[i]) && (hit = fit(w[keys[i]]))) return hit;
    for (i = 0; i < keys.length; i++) {
      var k = base(keys[i]), same = names.filter(function(n){ return base(n) === k; });
      if (same.length === 1 && (hit = fit(w[same[0]]))) return hit;
    }
    return null;
  };
  /* Whether the panel holds a window this page guessed, so that a share worked out against it is not kept. */
  var windowGuessed = function(){
    var sig = sessionRef && sessionRef.usageData, u = sig && sig.value;
    return !!(winMine && winMine.rough && u && winMine.sig === sig && u.contextWindow === winMine.win && u.totalCost === winMine.cost);
  };
  var fillWindow = function(){
    if (!isOn() || (isOff('contextMeter') && isOff('contextShare'))) return;
    var sig = sessionRef && sessionRef.usageData, u = sig && sig.value;
    if (!u) return;
    var info = sessionRef.currentModelInfo && sessionRef.currentModelInfo.value;
    var pick = info && typeof info.resolvedModel === 'string' ? info.resolvedModel : '';
    var large = /\[1m\]$/i.test(pick);
    if (winMine && (winMine.sig !== sig || u.contextWindow !== winMine.win || u.totalCost !== winMine.cost)) { winMine = null; winSeen = -1; }
    var own = winMine ? winMine.own : u.contextWindow;
    if (own !== winSeen) { winSeen = own; pickAtWin = pick; }
    var behind = large && own > 0 && own < LARGE_WINDOW && pickAtWin !== pick;
    if (!(u.totalTokens > 0)) return;
    var known = reportedWindow(pick);
    if (known && (known.win < u.totalTokens || (large && known.win < LARGE_WINDOW))) known = null;
    var win = own, rough = false;
    if (!(own > 0 && u.totalTokens <= own && !behind)) {
      var fill = known ? known.win : u.totalTokens > STANDARD_WINDOW || large ? LARGE_WINDOW : pick ? STANDARD_WINDOW : 0;
      if (fill && fill >= u.totalTokens) { win = fill; rough = !known; }
    }
    var out = winMine ? winMine.out : u.maxOutputTokens;
    var reserve = win === own ? out : known && known.out > 0 ? known.out : out > 0 ? out : Number.MAX_SAFE_INTEGER;
    if (win === u.contextWindow && reserve === u.maxOutputTokens) { if (winMine) winMine.rough = rough; return; }
    sig.value = Object.assign({}, u, { contextWindow: win, maxOutputTokens: reserve });
    winMine = win === own ? null : { sig: sig, win: win, own: own, out: out, cost: u.totalCost, rough: rough };
  };
  /*
   * Whether the meter is kept on screen. The two meter patches in src/webview.js (see EDITS there) call this from the
   * meter's render; false, including on error, leaves Claude Code's own behaviour: hidden while more than half the
   * window is free, its own state thresholds, no arc trim. A switch change shows at the meter's next render.
   */
  window.__cceMeterKept = function(){
    try { return !isOff('contextMeter'); } catch (e) { return false; }
  };
  /* The button this script last trimmed or outlined; both are undone when the meter is switched off. */
  var meterMarked = null;
  var unmarkMeter = function(btn){
    var arcs = btn.querySelectorAll('svg path');
    for (var i = 0; i < arcs.length; i++) if (arcs[i].style.strokeDasharray) arcs[i].style.strokeDasharray = '';
    btn.style.outline = ''; btn.style.outlineOffset = ''; btn.style.borderRadius = '';
  };
  // Outline the context meter once the remaining share gets thin, ahead of an auto-compact.
  var LOW_AT = 15;
  var markCtxLow = function(){
    if (isOff('contextMeter')) {
      if (meterMarked) { try { unmarkMeter(meterMarked); } catch (e) {} meterMarked = null; }
      return;
    }
    var btn = usageButton();
    if (!btn) return;
    var used = meterUsed(btn);
    if (used === null) return;
    var left = 100 - used;
    meterMarked = btn;
    try { trimMeter(btn, used); } catch (e) {}
    if (left <= LOW_AT) {
      btn.style.outline = '1px solid var(--vscode-editorWarning-foreground, #cca700)';
      btn.style.outlineOffset = '1px';
      btn.style.borderRadius = '4px';
    } else if (btn.style.outline) {
      btn.style.outline = '';
    }
  };
