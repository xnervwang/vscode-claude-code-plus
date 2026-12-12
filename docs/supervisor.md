# Supervisor

A supervisor is a conversation that watches other conversations for you. For each one it manages, the supervisor can read the [work plan](work-plan.md) and the latest reply. When a conversation the supervisor [leads](#which-supervisor-leads) is waiting for you, the supervisor lets you know; it also passes questions from that conversation to you word for word and carries your messages to the conversation.

## Make a conversation a supervisor

Bring a Claude Code conversation to the front, then tick the other Claude Code, Codex or OpenCode Agent Plus conversations you want it to manage in the Supervisor panel; it becomes their supervisor. The conversations you tick can be in any VS Code window on this machine. The Supervisor panel is at the bottom of the VS Code window, in the panel area beside Problems, Output and Terminal. A Codex or OpenCode Agent Plus conversation can be a supervisor too (see [A Codex or OpenCode Agent Plus conversation as supervisor](supervisor-other-agents.md#a-codex-or-opencode-agent-plus-conversation-as-supervisor)).

Open Claude Code conversations appear in the panel in groups, one per VS Code window. The panel then lists Codex and OpenCode Agent Plus conversations in separate groups, each headed by the agent's name. Codex Plus and OpenCode Agent Plus register their conversations with Agent Plus, an extension they share with Claude Code Plus. Agent Plus does not report which window has each of those conversations open.

When you bring a Codex or OpenCode Agent Plus conversation to the front, the list of conversations to tick disappears. If the agent's extension supports supervision, the panel prompts you to select the current conversation under Supervisor at the top before ticking the conversations it will manage; otherwise, the panel says the current conversation cannot be a supervisor. The list returns when you switch back to a Claude Code conversation; on a file or other non-conversation tab, the panel stays on the last Claude Code conversation that was in front.

## Manage every conversation, or only new ones

Turn on "All, including new ones" to have this supervisor manage every conversation in the list and any opened later, except other supervisors. This includes conversations that another supervisor has ticked, which both supervisors then manage. While the switch is on, the checkboxes in the list are disabled.

The "New conversations" switch beside it leaves existing checkboxes as they are. While the switch is on, the supervisor manages each newly started conversation except current and former supervisors (see [Change whom a supervisor manages](supervisor-requests.md#change-whom-a-supervisor-manages) for when a conversation stops being one). With "New conversations" on, you can still use the checkboxes. If you untick a conversation that "New conversations" added, the switch won't add it again. Turning the switch off leaves the conversations it added ticked.

## How many conversations a supervisor can manage

A supervisor's list contains the conversations ticked for it and holds up to 100 conversations. When you add one to a full list, Claude Code Plus unticks the conversation that has been idle longest among those that can give up their place (see the next paragraph) and ticks the new one. Claude Code Plus makes room this way whether "New conversations" adds the conversation, you tick it in the Supervisor panel, or the supervisor starts managing it at your request.

A conversation keeps its place for the first hour after it joins the list, however idle it is. It also keeps its place while it is open in any VS Code window, runs a turn or background work (including a `claude --bg` job or a `claude -p` worker it started), or waits for you at an on-screen prompt or a question in its work plan.

A Codex or OpenCode Agent Plus conversation also keeps its place: it is in use while open, and once it is closed, Claude Code Plus cannot tell when it was last active. With "All, including new ones" on, the supervisor manages every conversation regardless of its list, so nothing is unticked to make room.

When the supervisor opens or resumes a conversation, Claude Code Plus ticks it for that supervisor. The same rule for making room applies when this adds a conversation to the list or when a conversation [moves to this supervisor from another](supervisor-requests.md#move-conversations-to-another-supervisor). Idle time starts when the transcript was last written, regardless of when the conversation joined the list.

The panel lists only conversations open in a VS Code window. Closed ones stay on the supervisor's list and count toward its limit of 100. The panel's "Managed by" heading shows "N not open" after the number of conversations on the supervisor's list when any ticked conversations are closed. The message below the heading says how many are not open and has a button to untick them.

### When the list is full

If Claude Code Plus unticks a conversation to make room, it does not count that as a conversation you unticked, so "New conversations" can add it back once it is open in a window. A supervisor can ask to start managing, open or resume a conversation, or to move conversations to another supervisor. If Claude Code Plus unticks a conversation to make room for that request, it tells the requesting supervisor which one it unticked. When "New conversations" or a tick in the panel makes room, the supervisor is not told.

If every conversation on a full list keeps its place, nothing is unticked or added. The supervisor refuses a request to start managing a conversation, or to open or resume one that is not on the list, before opening anything and tells you why. It can still resume a conversation on the list. If you request a move to that supervisor, the move is refused for each conversation and you get the reason for each refusal.

When no conversation can give up its place, a line in that supervisor's Supervisor panel tells you the list is full and all its conversations are in use. Hover over the line to see what counts as in use, including conversations added to the list in the last hour. To add another conversation, untick one.

## Several supervisors on one conversation

A conversation can have several supervisors, and a supervisor has none. Each checkbox in a supervisor's panel shows only whether that supervisor manages the conversation. Ticking it in one panel doesn't change or disable it in another. The checkbox for another supervisor is disabled, and its row says "a supervisor". Hover over the checkbox to see the full reason. Several supervisors can have "All, including new ones" on in their own panels at the same time, and several can have "New conversations" on.

Before a managed conversation can become a supervisor, all its supervisors must stop managing it. Its own panel greys out the checkboxes, both switches and the "Select all" and "Clear" buttons, and says which supervisors manage it. To make the managed conversation a supervisor, untick it in the Supervisor panel of each supervisor that manages it.

If other supervisors also manage a conversation, its row ends with a small eye icon in a lighter color than the row text. The number beside the eye counts those other supervisors. Hover over the eye to see their names, then click a name to open that supervisor's conversation. When you hover over a managed conversation's row in the [session list](session-list.md), one line starts with "Supervisors:" and gives the [lead supervisor](#which-supervisor-leads)'s title followed by "(lead)", or says "no lead". The line then lists the remaining supervisors' titles after "observing:"; if no VS Code window on your machine shows a supervisor's conversation, "not open" appears in parentheses after its title.

Claude Code Plus reads a list saved by an earlier version as it is. If one supervisor appears on another's list, the first window allowed to write it (see [Limits](#limits)) removes that entry and saves the change.

A supervisor keeps its own title in its tab and session list row, with one crown (👑) drawn after the title whatever you type. The crown is just for display, so it stays out of the rename box and renaming cannot keep or double it.

### Which supervisor leads

A managed conversation has at most one lead supervisor at a time. The other supervisors managing the conversation are observers. Only the lead passes your messages to the conversation. It alone receives notices when the conversation has a question for you or is waiting at a permission prompt, and reminders when the conversation [stays stopped](supervisor-notices.md#a-conversation-that-stays-stopped). Only the lead can [draft answers](supervisor-messages.md#let-the-supervisor-draft-an-answer) to the conversation's questions in Agent Plus's Answer view or move it to another supervisor.

When a conversation has no lead, the supervisor that opened it takes the lead. If no supervisor opened it, the role goes to the first supervisor to manage the conversation.

The lead changes automatically if it stops managing the conversation, stops being a supervisor, is archived or has not been shown in any VS Code window for 10 minutes. Another supervisor that manages the conversation takes the lead, with preference for one currently shown in a VS Code window. If no supervisor is left, the conversation has no lead and [the supervisor label on its plan bar](#the-supervisor-label-on-the-plan-bar) reads "No lead supervisor".

In the Supervisor panel, only ticked rows show "Lead" or "Observer" before the conversation title, depending on the role of the supervisor in front. Hover over "Observer" to see which supervisor leads that conversation.

To make the supervisor in front the lead, click "Lead it from here" beside a conversation marked "Observer", then click "Take over" in the confirmation dialog. You can also type a request in a supervisor's own conversation asking it to take over one it observes. The supervisor prompts you to confirm and takes the lead only if your next message says yes.

In either case, if the old lead is shown in a VS Code window, it first sends the managed conversation a hand-over note. The supervisor you chose takes the lead and the old lead becomes an observer when the old lead sends the note, or 10 minutes after you agree to the change if it sends no note.

## The supervisor label on the plan bar

The supervisor label sits at the right end of [the plan bar](work-plan.md#the-plan-bar), just before the arrow, and starts with a compass icon in the text color. A conversation can have several supervisors. The lead supervisor acts on it; the others observe it (see [Which supervisor leads](#which-supervisor-leads)). "Supervisor:" is followed by the lead's title, with "not open" in grey after the title if no VS Code window on this machine shows the lead's conversation. If all supervisors observe the conversation, the label reads "No lead supervisor".

When space is tight, the label drops "Supervisor: " before shortening the title with an ellipsis. Below a panel width of 400 pixels, the lead's title follows the compass icon without "Supervisor: ". The label is a light grey capsule, as tall and round as "to decide", outlined in the high contrast themes.

In a supervisor's own conversation, the label reads "Leads N · Observes M". It counts the conversations on that supervisor's list (those ticked for it in the Supervisor panel), including closed ones. The label leaves out either part if its count is 0, so a supervisor that leads two conversations and observes none shows "Leads 2".

If the full label does not fit, it shortens to "Lead N · Obs M" and then to "LN · OM". If that still does not fit, the label ends in an ellipsis. In a panel narrower than 400 pixels, "Lead N · Obs M" is the longest form shown after the compass icon.

Agent Plus 1.19 sends only the number of conversations on the supervisor's list. With it, the supervisor's own label reads "Manages 1 conversation" or "Manages N conversations", or shows only the number after the compass icon in a panel narrower than 400 pixels.

### Hover over the label, or click it

In a conversation that has supervisors, rest the pointer on the label to see the lead first, if there is one, marked "lead", then the other supervisors, marked "observing". Each has "not open" beside its title if no window on this machine shows its conversation.

Click a supervisor label that names a lead to bring the lead's conversation to the front in the VS Code window that shows it. You can also focus the label and press Enter or Space. A Codex or OpenCode Agent Plus supervisor opens in its own extension. If no window shows the conversation, Agent Plus tells you in a notification. Click "No lead supervisor" to open this conversation's plan in Agent Plus's "Work plan" view.

In a supervisor's own conversation, rest the pointer on the label to see "Conversations this supervisor manages", followed by the conversations it leads, each marked "lead", then those it observes, each marked "observing". This list also uses the "not open" marker beside titles. The list shows up to 30 conversations. If there are more, it ends with "and N more".

Click a supervisor's own label to open the Supervisor panel at that supervisor's list. If the label shows a "Manages" count or just the number, resting the pointer on it shows only "Manages 1 conversation" or "Manages N conversations". Clicking it opens this conversation's plan in Agent Plus's "Work plan" view.

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| `claudeCodePlus.supervisorBadgeLanguage` | `auto` | The language of the supervisor label, the links under waiting rows of the plan bar, and the badge on a supervisor's message. `auto` uses Chinese when VS Code's display language is Chinese and English otherwise; `chinese` or `english` uses that language regardless of VS Code's display language. |

## Limits

The label appears only with Agent Plus 1.19.0 or later, which includes supervisors in the plan summaries it sends to Claude Code Plus.

After Claude Code Plus is updated or installed again, a window that has not been reloaded runs the earlier build. Until some window runs the installed build, the windows on the earlier one keep the list of who manages whom, so a supervisor set to All still gains new conversations. Once a window runs the installed build, windows on the earlier build leave the list to that window. Their Supervisor panel says ticks there are not saved and offers Reload Window. A supervisor set to All in one of those windows gains no new conversations until that window is reloaded.

Claude Code Plus 1.5.0 and earlier read the list of who manages whom as if each conversation had at most one supervisor. A window running one of those versions can save the list under the conditions described in the paragraph above or if you install one of those versions again.

When such a window saves the list, each conversation managed by several supervisors stays on just one supervisor's list. At most one supervisor keeps All on, and New conversations is off for every supervisor. In a window running a later version, you can tick those conversations again and turn All or New conversations back on for the supervisors that lost those settings.

## See also

- [Messages through a supervisor](supervisor-messages.md): send a message, how it looks, handoffs and suggested answers
- [What you can ask a supervisor to do](supervisor-requests.md): rename, close, open, archive and move conversations, and change their model
- [What a supervisor is told](supervisor-notices.md): the notices it gets about the conversations it manages
- [Codex and OpenCode Agent Plus conversations](supervisor-other-agents.md): managing them, and one of them as supervisor
- [Token costs](token-costs.md#added-to-every-message): what a supervisor adds to the context
