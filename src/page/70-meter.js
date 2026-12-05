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
  /* The arc's length, cached with the arc and its outline, since measuring it lays the page out, and the sweep and the
     timer both trim the meter, mostly to the figure it already shows. */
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
   * Two sizes, told apart by the [1m] marker on the model that was picked. A table like that goes stale without saying
   * so; it is acceptable here only because it is shown until the first turn closes and no longer. Over 200,000 tokens
   * already settles it whatever the model says: a standard window cannot hold that many.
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
   * left at 0 would read low and then jump when the first reply lands. Any value at or above the cap gives the panel's
   * own figure without this file holding a copy of the cap, and nothing else in the panel reads that field.
   *
   * Nothing is written while the token count is 0. If the replay did not recover it, a meter reading 0% on a
   * conversation that may hold most of a million tokens says something false, which is worse than saying nothing.
   *
   * The cost is NOT restored, on purpose. The only cost figure on disk is the transcript's cost-state row, and the panel
   * is never sent that row - neither the panel bundle nor the host bundle mentions it. Restoring it would mean this
   * extension's host reading the transcript and carrying the figure to the page through the shared live stylesheet,
   * keyed by session: the channel whose races between windows once made settings flicker. That is a lot of machinery
   * for a number that appears by itself as soon as the first reply closes its turn.
   */
  var STANDARD_WINDOW = 200000, LARGE_WINDOW = 1000000;
  /* The panel's own window last seen here, and the model picked when the panel set it. */
  var winSeen = -1, pickAtWin = '';
  /* What this page wrote and still holds: the signal, the window it wrote, the panel's window and reserve that window
     replaced, and the cost at the time. */
  var winMine = null;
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
    var win = own;
    if (!(own > 0 && u.totalTokens <= own && !behind)) {
      var fill = u.totalTokens > STANDARD_WINDOW || large ? LARGE_WINDOW : pick ? STANDARD_WINDOW : 0;
      if (fill && fill >= u.totalTokens) win = fill;
    }
    if (win === u.contextWindow) return;
    var out = winMine ? winMine.out : u.maxOutputTokens;
    sig.value = Object.assign({}, u, {
      contextWindow: win,
      maxOutputTokens: win === own ? out : out > 0 ? out : Number.MAX_SAFE_INTEGER,
    });
    winMine = win === own ? null : { sig: sig, win: win, own: own, out: out, cost: u.totalCost };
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
