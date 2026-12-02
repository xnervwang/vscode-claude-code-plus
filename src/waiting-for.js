// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * The reason a conversation is waiting, in the words of Agent Plus's protocol (a conversation's `waitingFor`), and
 * whether Claude Code's own notice of such a wait is left to Agent Plus.
 *
 * A panel's state report (src/webview.js) says what is in front of it: the tool of the permission request it shows, the
 * kind of the dialog it shows, or, from Claude Code 2.1.333, that it holds back messages from other sessions for the
 * user to review. Claude Code shows the user both an AskUserQuestion question and an ExitPlanMode plan through a
 * permission request, so a request for AskUserQuestion counts as a question and one for ExitPlanMode as a plan to
 * review. A window whose panel does not show the conversation has only `claude agents`, whose waitingFor is a phrase for
 * a kind of wait, grouped here the way the CLI's own status groups them; it never names the tool.
 *
 * Claude Code's panel shows its own notice when a permission request arrives, auto mode's Continue or Stop dialog, or a
 * held message, in the conversation's window and only while the panel is not on screen. Agent Plus shows notices of the
 * same waits in the window the user is in, and while it does so (src/core-link.js announcesWaits) the panel leaves its
 * own notice out; a panel that cannot tell, or an Agent Plus that does not announce, keeps Claude Code's notice. An
 * Agent Plus that does not list the feature 'heldMessage' says only that such a conversation waits, so the notice of a
 * held message is left to it only when it lists that feature (leftHeldToAgentPlus).
 */
const QUESTION_TOOL = 'AskUserQuestion';
const PLAN_TOOL = 'ExitPlanMode';
/* The kind for a held message, and the feature by which Agent Plus says that it names it. */
const HELD = 'heldMessage';
const MAX_TOOL = 80;
const AGENTS = {
  'permission prompt': 'permission', 'sandbox request': 'permission', 'worker request': 'permission', 'goal proposal': 'permission',
  'input needed': 'question', 'dialog open': 'choice',
};

/* `raw` as a panel reports it, { tool } or { dialog }, as a reason; null for anything else. */
function fromPanel(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const tool = typeof raw.tool === 'string' ? raw.tool.replace(/\s+/g, ' ').trim() : '';
  if (tool === QUESTION_TOOL) return { kind: 'question' };
  if (tool === PLAN_TOOL) return { kind: 'plan' };
  if (tool) return { kind: 'permission', tool: tool.slice(0, MAX_TOOL) };
  if (typeof raw.dialog === 'string') return { kind: 'choice' };
  if (raw.held === true) return { kind: HELD };
  return null;
}

/* The reason for a `claude agents` record's waitingFor phrase, or null for a phrase not in AGENTS. */
function fromAgents(text) {
  const kind = typeof text === 'string' ? AGENTS[text.trim()] : undefined;
  return kind ? { kind } : null;
}

/* Whether this window's panels hide Claude Code's own notices of waits: only while this extension runs and the Agent
   Plus its source is registered with says that it shows those notices itself. */
function leftToAgentPlus({ core = null, on = true, announcesWaits }) {
  if (!core || !on) return false;
  try { return announcesWaits(core) === true; } catch (_) { return false; }
}

/* Whether the notice of a held message is left to Agent Plus as well: only while the others are, and only when it names
   that wait. */
function leftHeldToAgentPlus({ core = null, on = true, announcesWaits, coreHas }) {
  if (!leftToAgentPlus({ core, on, announcesWaits })) return false;
  try { return coreHas(core, HELD) === true; } catch (_) { return false; }
}

module.exports = { QUESTION_TOOL, PLAN_TOOL, HELD, MAX_TOOL, fromPanel, fromAgents, leftToAgentPlus, leftHeldToAgentPlus };
