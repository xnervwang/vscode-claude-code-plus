// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

// A scheduled prompt that fired, drawn with a badge.
// Fragment of the in-page script - see README.md in this folder.

  /*
   * When a prompt set with CronCreate or ScheduleWakeup fires, Claude Code's new look (2.1.334 and later) draws it in the
   * box of a user's message, under a line of its own ("Scheduled task started" or "Loop woke up"), and marks the message
   * data-not-typed="fired". The blue bar and fill this extension gives your own messages (EDGE_CSS in src/webview.js) go
   * on that box too, so it reads as something you said. This fragment puts a grey badge at the top of the box, on a line
   * of its own above Claude Code's. The badge is the box's generated content, so nothing goes inside the panel's nodes
   * and the panel redraws nothing; its words are in the stylesheet, which a change of display language rewrites. The old
   * look draws no such prompt.
   *
   * The words are Chinese when VS Code's display language starts with zh, in either script, and English otherwise, as
   * Codex Plus words the same badge; so they are kept here rather than in src/l10n, which has a traditional set. The
   * display language comes with the supervisor badge's in the live stylesheet (--cce-supervisor, 97-supervisor-rows.js
   * supLive), and the page's own language stands in until that arrives.
   */
  var WAKE_EN = 'Scheduled wake-up';
  /* The escapes spell the Chinese for "scheduled wake-up". */
  var WAKE_ZH = '\u5b9a\u65f6\u5524\u9192';
  var WAKE_BOX = '[data-not-typed="fired"] [class*="userMessage_"]';
  var WAKE_PILL = WAKE_BOX + '::before';
  var WAKE_CSS = [
    WAKE_PILL + '{display:block;width:fit-content;max-width:100%;box-sizing:border-box;margin:0 0 .4em;padding:0 9px;'
      + 'border:1px solid #6b7280;border-radius:9999px;background:#2d2f33;color:#d4d4d8;font-size:.85em;line-height:1.6;'
      + 'font-weight:normal;font-style:normal;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
    'body.vscode-light ' + WAKE_PILL + '{border-color:#9ca3af;background:#eef0f3;color:#374151;}',
    'body.vscode-high-contrast ' + WAKE_PILL + ',body.vscode-high-contrast-light ' + WAKE_PILL
      + '{border-color:var(--vscode-contrastBorder);background:transparent;color:var(--vscode-foreground);}',
  ].join('\n');

  /* 'zh' or 'en', from the display language. */
  var wakeLang = function(){
    var live = typeof supLive === 'function' ? supLive() : { ui: '' };
    var ui = String(live.ui || (typeof navigator === 'object' && navigator && navigator.language) || '').toLowerCase();
    return ui.indexOf('zh') === 0 ? 'zh' : 'en';
  };
  var wakeCssOf = function(lang){
    return WAKE_CSS + '\n' + WAKE_PILL + '{content:' + supQuote(lang === 'zh' ? WAKE_ZH : WAKE_EN) + ';}';
  };

  /* Written once the page shows a fired prompt, and again only when the language changes; data-cce-wake-lang on it says
     which language. */
  var wakeCss = null, wakeCssText = '';
  var wakeSweep = function(){
    if (!wakeCss && !document.querySelector(WAKE_BOX)) return;
    var lang = wakeLang(), text = wakeCssOf(lang);
    if (text === wakeCssText) return;
    try {
      if (!wakeCss) {
        wakeCss = document.createElement('style');
        wakeCss.setAttribute('data-cce-wake', '1');
        (document.head || document.documentElement).appendChild(wakeCss);
      }
      wakeCss.textContent = text;
      wakeCss.setAttribute('data-cce-wake-lang', lang);
      wakeCssText = text;
    } catch (e) { /* drawn without the badge */ }
  };

  if (typeof module === 'object' && module && module.exports) {
    module.exports = { WAKE_EN: WAKE_EN, WAKE_ZH: WAKE_ZH, WAKE_BOX: WAKE_BOX, wakeLang: wakeLang, wakeCssOf: wakeCssOf, wakeSweep: wakeSweep };
  }
