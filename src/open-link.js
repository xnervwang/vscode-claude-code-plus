// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Links to a conversation that earlier releases gave out, vscode://xnervwang.claude-code-plus/open?session=<session id>,
 * with &source=<source id> for a conversation of another agent than Claude Code. VS Code hands such a link to this
 * extension, which passes the conversation it names to Agent Tower's Go to the conversation command; Agent Tower opens
 * it where it is shown, as it opens a link under its own id. The link is read as Agent Tower reads one
 * (src/conversation-uri.js there): only /open, a session id and a source id of the same shapes, the source Claude Code's
 * when the link names none.
 *
 *   targetOf(path, query)   { sourceId, sessionId } of an /open link, or null
 *   handler(vscode, say)    the object to give vscode.window.registerUriHandler
 */
const TOWER = 'xnervwang.agent-tower';
const OPEN = 'agentTower.openConversation';
const DEFAULT_SOURCE = 'claude-code';
const SESSION = /^[A-Za-z0-9][A-Za-z0-9_-]{0,199}$/;
const SOURCE = /^[a-z0-9][a-z0-9.-]{0,63}$/;
const NO_TOWER = 'This link opens a conversation in Agent Tower, which is not installed or is turned off. Install or turn on Agent Tower, then open the link again.';
const NOT_OPENED = 'Agent Tower could not open the conversation this link names.';

function targetOf(path, query) {
  if (path !== '/open') return null;
  let q;
  try { q = new URLSearchParams(String(query || '')); } catch (_) { return null; }
  const sessionId = q.get('session') || '', sourceId = q.get('source') || DEFAULT_SOURCE;
  return SESSION.test(sessionId) && SOURCE.test(sourceId) ? { sourceId, sessionId } : null;
}

function handler(vscode, say = () => {}) {
  return {
    handleUri(uri) {
      const target = targetOf(uri && uri.path, uri && uri.query);
      if (!target) { say(`a link not handled: ${uri && uri.path}`); return; }
      if (!vscode.extensions.getExtension(TOWER)) {
        say(`a link to ${target.sourceId}/${target.sessionId}: Agent Tower is not here`);
        Promise.resolve(vscode.window.showInformationMessage(NO_TOWER)).catch(() => {});
        return;
      }
      Promise.resolve(vscode.commands.executeCommand(OPEN, target)).catch((e) => {
        say(`a link to ${target.sourceId}/${target.sessionId}: ${(e && e.message) || e}`);
        Promise.resolve(vscode.window.showInformationMessage(NOT_OPENED)).catch(() => {});
      });
    },
  };
}

module.exports = { targetOf, handler, TOWER, OPEN, NO_TOWER, NOT_OPENED };
