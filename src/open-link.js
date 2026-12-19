// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Conversation links from version 1.34.1 or earlier: vscode://xnervwang.claude-code-plus/open?session=<session id>, plus
 * &source=<source id> for another agent's conversation. VS Code hands such a link to this extension, which passes its
 * target to Agent Tower's agentTower.openConversation command. Agent Tower then opens the conversation as it does for
 * a link under its own id.
 *
 * Parsing follows Agent Tower's src/conversation-uri.js: only /open, a session id and a source id of the same shapes,
 * and Claude Code as the source when the link names none.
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
