// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * What Claude Code's panel puts inside a reply, read out of its bundle.
 *
 * The in-page script treats the children of a reply element as its blocks, give or take rows of the panel's own that
 * carry none. The stand-in panel the page tests run on is built to that same assumption, so it can never contradict it:
 * when Claude Code began drawing a time line ahead of the blocks of every reply that has text (2.1.284, on by default
 * from 2.1.290), every check here stayed green while the figures dropped off those replies. This reads the real thing
 * instead - the children the bundle gives the element with the reply test id - and names each one, so a child nobody
 * has looked at fails the run rather than reaching a panel unnoticed.
 */

const TESTID = '"data-testid":"assistant-message"';

/* The end of a bracketed stretch of minified code, skipping strings and template literals. Good enough for the few
   hundred characters of one element's props; it returns -1 rather than guess when the brackets do not balance. */
function closing(src, open) {
  const pairs = { '[': ']', '(': ')', '{': '}' };
  const stack = [];
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (c === '"' || c === "'" || c === '`') {
      for (i++; i < src.length && src[i] !== c; i++) if (src[i] === '\\') i++;
      continue;
    }
    if (pairs[c]) stack.push(pairs[c]);
    else if (c === ']' || c === ')' || c === '}') {
      if (stack.pop() !== c) return -1;
      if (!stack.length) return i;
    }
  }
  return -1;
}

/* The top-level items of an array literal's body. */
function items(body) {
  const out = [];
  let depth = 0, start = 0;
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c === '"' || c === "'" || c === '`') {
      for (i++; i < body.length && body[i] !== c; i++) if (body[i] === '\\') i++;
      continue;
    }
    if (c === '[' || c === '(' || c === '{') depth++;
    else if (c === ']' || c === ')' || c === '}') depth--;
    else if (c === ',' && depth === 0) { out.push(body.slice(start, i).trim()); start = i + 1; }
  }
  if (body.slice(start).trim()) out.push(body.slice(start).trim());
  return out;
}

/* The body of the function a minified component name refers to, or ''. */
function bodyOf(src, name) {
  const at = src.indexOf('function ' + name + '(');
  if (at === -1) return '';
  const brace = src.indexOf('{', src.indexOf(')', at));
  const end = brace === -1 ? -1 : closing(src, brace);
  return end === -1 ? '' : src.slice(brace, end + 1);
}

/* Whether a component draws the panel's message stamp, itself or through the component it returns. */
function drawsStamp(src, name, depth = 2) {
  const body = bodyOf(src, name);
  if (body.includes('"data-message-stamp"')) return true;
  if (depth <= 1) return false;
  const inner = /return [\w$]+\(([\w$]+),/.exec(body);
  return !!inner && drawsStamp(src, inner[1], depth - 1);
}

/**
 * Each child of a reply element, named: `blocks` for the reply's own content, `time line` for the panel's message
 * stamp drawn ahead of them, `mod rows` for what a Claude Code mod draws for the reply (2.1.300 and later, through the
 * `engineRow` prop, and nothing at all while no mod draws one), `refusal` for the sentence and sign-in button a gateway
 * refusal shows in place of the blocks (2.1.319 and later), `advice` for the box a reply that failed for a prompt too long
 * gets after its blocks (2.1.331 and later), `nothing` for a bare null, `new look only` for what Claude Code draws after
 * them only in its new look (2.1.333 and later), `limit stop` for the warning sign and the line about a usage limit that
 * the new look draws for a reply stopped by one, the line in place of the blocks (2.1.334 and later), `support lines` for
 * the Details and Request ID lines the new look draws after the blocks when the safeguards stopped the reply (2.1.336 and
 * later), `actions` for the
 * bar of buttons drawn after them, `unknown` for anything else. Returns { error } when the element cannot be found or read.
 */
function replyChildren(src) {
  const at = src.indexOf(TESTID);
  if (at === -1) return { error: `no element with ${TESTID}` };
  const kids = src.indexOf('children:[', at);
  if (kids === -1 || kids - at > 2000) return { error: 'the reply element has no children array near its test id' };
  const open = kids + 'children:'.length;
  const end = closing(src, open);
  if (end === -1) return { error: 'the children array of the reply element does not close' };
  const before = src.slice(Math.max(0, at - 1500), at);
  const esc = (name) => name.replace(/\$/g, '\\$');
  /* Whether a minified function tells Claude Code's new look (body[data-look="new"]) from the old one. */
  const isLook = (fn) => new RegExp('function ' + esc(fn) + '\\(\\)\\{return [^}]*dataset\\.look==="new"').test(src);
  /* True for a local of the reply that is false or undefined outside the new look: set from the look's function, or
     from another such local and more (`k=w()?...`, `s=w()&&...`, `x=k&&...`). */
  const newLookLocal = (name, depth = 3) => {
    const m = new RegExp('[,;{(\\s]' + esc(name) + '=([\\w$]+)(\\(\\)\\?|\\(\\)&&|&&)').exec(before);
    if (!m) return false;
    return m[2] === '&&' ? depth > 1 && newLookLocal(m[1], depth - 1) : isLook(m[1]);
  };
  return {
    children: items(src.slice(open + 1, end)).map((code) => {
      if (/^[\w$]+\.content\.map\(/.test(code)) return { kind: 'blocks', code };
      // From 2.1.319 the blocks map a local that is message.content, or [] for a gateway refusal; from 2.1.333 Claude
      // Code's new look may first mark the opening words of a failed reply's content, and from 2.1.334 the local is []
      // as well for a reply that a usage limit stopped.
      const list = /^([\w$]+)\.map\(/.exec(code);
      if (list && new RegExp('[,;{(\\s]' + esc(list[1]) + '=[\\w$]+\\?\\.sentence===void 0(?:&&![\\w$]+)?\\?(?:[^;]{0,200}?:)?[\\w$]+\\.content:\\[\\]')
        .test(before)) return { kind: 'blocks', code };
      if (/^[\w$]+\?\.(?:sentence|signInLabel)!==void 0&&/.test(code)) return { kind: 'refusal', code };
      // From 2.1.333 the refusal's sign-in button shares a row with a button that copies the prompt.
      if (/^\([\w$]+\|\|[\w$]+\?\.copyLabel!==void 0\)&&/.test(code) && code.includes('signInLabel')) return { kind: 'refusal', code };
      // From 2.1.333 a child drawn only in Claude Code's new look (body[data-look="new"]), and null otherwise.
      const look = /^([\w$]+)\(\)&&/.exec(code);
      if (look && code.endsWith(':null') && isLook(look[1])) return { kind: 'new look only', code };
      // From 2.1.334, for a reply stopped by a usage limit in the new look: a warning sign, and a line about the limit.
      const stop = /^([\w$]+)&&([\w$]+)\?[\w$]+\(([\w$]+)\.(?:WarningSign|LimitLine),\{/.exec(code);
      if (stop && stop[1] === stop[3] && code.endsWith(':null') && newLookLocal(stop[2])) return { kind: 'limit stop', code };
      // From 2.1.336, in the new look: when the safeguards stop a reply, the Details and Request ID lines it ends with
      // are taken out of its text and drawn after its blocks.
      const lines = /^([\w$]+)&&([\w$]+)\?[\w$]+\(([\w$]+),\{lines:([\w$]+)\}\):null$/.exec(code);
      if (lines && lines[1] === lines[3] && lines[2] === lines[4] && newLookLocal(lines[2])
        && new RegExp('[,;{(\\s]' + esc(lines[2]) + '=[^,;]*\\.supportLinesOf\\(').test(before)) return { kind: 'support lines', code };
      // The time line, which from 2.1.334 is drawn only for a reply a usage limit did not stop.
      const comp = /^(?:![\w$]+&&)?[\w$]+\(([\w$]+),\{message:[\w$]+,context:[\w$]+,placement:"response"/.exec(code);
      if (comp && drawsStamp(src, comp[1])) return { kind: 'time line', code };
      const ink = /^([\w$]+)\?\.ink\(/.exec(code);
      if (ink && new RegExp('engineRow:' + ink[1].replace(/\$/g, '\\$') + '[,}]').test(src.slice(Math.max(0, at - 1500), at))) {
        return { kind: 'mod rows', code };
      }
      if (code === 'null') return { kind: 'nothing', code };
      if (/^[\w$]+!==void 0&&[\w$]+\("div",\{className:[\w$]+\.replyAdvice,children:[\w$]+\}\)$/.test(code)) return { kind: 'advice', code };
      if (/className:[\w$]+\.assistantActions\b/.test(code)) return { kind: 'actions', code };
      return { kind: 'unknown', code };
    }),
  };
}

module.exports = { replyChildren, closing, items };
