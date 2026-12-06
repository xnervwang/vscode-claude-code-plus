// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

// Claude Code's footer row, fitted again once its panel is in sight.
// Fragment of the in-page script - see README.md in this folder.

  /*
   * Claude Code fits its footer row in stages. When the row does not fit, stage 1 shows the agents button as an icon and
   * stage 2 also moves the model button to a row of its own; the row returns to stage 0 when its width changes or a node
   * in it changes. A panel out of sight is laid out 300 pixels wide, and a change in its footer then, such as the send
   * button turning back from Stop when a turn ends, fits the row to those 300 pixels. The browser does not render a panel
   * out of sight, so the row's ResizeObserver never reports that width, nor anything when the panel is shown again at the
   * width it had before: the row stays at stage 2, the agents button without its words.
   *
   * This runs in drawTick (99-sweep.js), so only while the panel is in sight. When it finds the row at stage 1 or 2, it
   * has Claude Code fit the row again, unless it last did so for the same row at the same stage and width. Claude Code
   * does that when a node other than one of its buttons is added to the row or taken out of it, so an empty element of
   * ours is put in and taken out in the same task and is never drawn. A row too narrow for the words is fitted once and
   * then left alone. From 2.1.333 Claude Code's new look checks the width again on the next frame itself; its old
   * look does not.
   */
  var FIT_STAGE = 'data-fit-stage';
  var fitRow = null, fitSeen = '';
  var refitFooter = function(){
    var send = isOn() ? sendButton() : null;
    var row = send && send.closest ? send.closest('[' + FIT_STAGE + ']') : null;
    var stage = row ? row.getAttribute(FIT_STAGE) : null;
    if (stage !== '1' && stage !== '2') { fitRow = null; fitSeen = ''; return; }
    var seen = stage + ' ' + row.clientWidth;
    if (row === fitRow && seen === fitSeen) return;
    fitRow = row; fitSeen = seen;
    var nudge = document.createElement('span');
    nudge.setAttribute('data-cce-fit', '');
    row.appendChild(nudge);
    row.removeChild(nudge);
  };
