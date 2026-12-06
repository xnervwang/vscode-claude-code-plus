// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * The plan bar above the input box of each Claude Code panel (src/page/96-plan-bar.js, drawn by Agent Plus's fragment
 * in src/page/04-plan-bar.js): the summary of each panel's conversation, from Agent Plus's planSummary() (Plan bar in
 * its docs/protocol.md), and where a click on the bar goes.
 *
 * A panel asks for its conversation's summary when it starts to show one and when the bar is switched back on. The
 * extension answers, and whenever Agent Plus reports that the summary changed, it sends the new one to the panel
 * showing that conversation. When no panel is found by the conversation's id, the message goes to every panel, and each
 * page keeps only its own conversation's. A click on the bar runs agentPlus.showWorkPlanOf, a click on its questions
 * part runs agentPlus.answerQuestionOf, and a click on the supervisor label runs agentPlus.openConversation for the
 * lead supervisor; in a supervisor's own conversation, a click on that label runs SHOW_SUPERVISOR, which brings the
 * Supervisor panel forward at that supervisor's list.
 *
 * The supervisor label comes from the summary's `supervisors` field, which Agent Plus fills from what this extension
 * tells it (stewardsOf and managedBy in src/claude-source.js). An Agent Plus whose summaries lack that field gets no
 * label drawn.
 *
 * Nothing is asked or sent while claudeCodePlus.show.planBar is off or when Agent Plus lacks planSummary: the page then
 * has no summary and draws no bar. No editor API here: the tests load it directly.
 */
const SOURCE = 'claude-code';
/* The command extension.js registers for a click on a supervisor's own label; not in the command palette. */
const SHOW_SUPERVISOR = 'claudeCodePlus.showSupervisor';
/* At most this many conversations have their summaries followed for changes, those panels asked about most recently. A
   window shows a few at a time. */
const MAX_FOLLOWED = 200;
const MAX_ID = 200;

const usable = (id) => typeof id === 'string' && id.length > 0 && id.length <= MAX_ID;

/*
 * `on()` is true while claudeCodePlus.show.planBar is in effect; `sendTo(sessionId, message)` posts to the panel
 * showing that conversation and says whether one was found.
 */
function create({ on, sendTo, sendAll, run, log = () => {} }) {
  let core = null, sub = null, closed = false;
  const followed = new Set();
  const usesCore = () => !!(core && Array.isArray(core.features) && core.features.includes('planSummary')
    && typeof core.planSummary === 'function' && typeof core.onDidChangePlanSummary === 'function');
  const summaryOf = (sessionId) => {
    if (!usesCore()) return null;
    try { return core.planSummary(SOURCE, sessionId) || null; } catch (e) { log(`plan bar: ${(e && e.message) || e}`); return null; }
  };
  const remember = (sessionId) => {
    followed.delete(sessionId);
    followed.add(sessionId);
    while (followed.size > MAX_FOLLOWED) followed.delete(followed.values().next().value);
  };
  const post = (sessionId) => {
    const message = { type: 'cce_plan_bar', sessionId, summary: summaryOf(sessionId) };
    try { if (!sendTo(sessionId, message)) sendAll(message); } catch (e) { log(`plan bar: ${(e && e.message) || e}`); }
  };
  const unhook = () => { if (sub) { try { sub.dispose(); } catch (_) { /* gone */ } sub = null; } };
  const follow = () => {
    if (closed) return;
    if (!on() || !usesCore()) { unhook(); return; }
    if (sub) return;
    try {
      sub = core.onDidChangePlanSummary((e) => {
        if (closed || !on() || !e || e.sourceId !== SOURCE || !followed.has(e.sessionId)) return;
        post(e.sessionId);
      });
    } catch (e) { sub = null; log(`plan bar: ${(e && e.message) || e}`); }
  };
  return {
    /* The agentPlus interface once this extension is registered with it, or null. A panel that asked before then was
       answered with no summary and is sent its summary now; every panel also gets cce_plan_bar_ready, so that one whose
       question came before this extension was listening asks again at once. */
    attach(next) {
      unhook();
      core = next || null;
      follow();
      if (!on()) return;
      for (const id of followed) post(id);
      if (usesCore()) { try { sendAll({ type: 'cce_plan_bar_ready' }); } catch (e) { log(`plan bar: ${(e && e.message) || e}`); } }
    },
    settingChanged() { follow(); },
    /* Sends every followed conversation's summary again, for when this extension's work plan stops or starts. Agent
       Plus builds a summary from the source's current plan path each time it is asked, but it reports a change only
       once it reads the plans again: on a file event in the plan folder, which a folder outside the
       workspace does not always get, or on its tick. */
    refresh() {
      if (closed || !on()) return;
      for (const id of followed) post(id);
    },
    ask(sessionId) {
      if (closed || !usable(sessionId) || !on()) return;
      remember(sessionId);
      follow();
      post(sessionId);
    },
    /* `part` is 'plan', 'answer', 'supervisor' or 'managed'. For 'supervisor' the lead is read from the conversation's
       summary at the click, so a label drawn just before the lead changed opens the new lead; with no lead, nothing
       opens. 'managed' comes from the label of a supervisor's own conversation. */
    async open(sessionId, part) {
      if (closed || !usable(sessionId) || !usesCore()) return;
      if (part === 'managed') {
        await run(SHOW_SUPERVISOR, { sourceId: SOURCE, sessionId });
        return;
      }
      if (part === 'supervisor') {
        const s = summaryOf(sessionId), lead = s && s.supervisors && s.supervisors.lead;
        if (!lead || typeof lead.sourceId !== 'string' || !lead.sourceId || !usable(lead.sessionId)) return;
        await run('agentPlus.openConversation', { sourceId: lead.sourceId, sessionId: lead.sessionId, title: typeof lead.title === 'string' ? lead.title : '' });
        return;
      }
      await run(part === 'answer' ? 'agentPlus.answerQuestionOf' : 'agentPlus.showWorkPlanOf', { sourceId: SOURCE, sessionId });
    },
    followed: () => [...followed],
    dispose() { closed = true; unhook(); },
  };
}

module.exports = { create, SOURCE, SHOW_SUPERVISOR, MAX_FOLLOWED };
