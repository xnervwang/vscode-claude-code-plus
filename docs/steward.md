# Supervisor

Back to the [README](../README.md).

Bring a Claude Code conversation to the front, then tick the other Claude Code, Codex or OpenCode Agent Plus conversations you want it to manage in the Supervisor panel; it becomes their supervisor. A Codex or OpenCode Agent Plus conversation can be a supervisor too (see [A Codex or OpenCode Agent Plus conversation as supervisor](#a-codex-or-opencode-agent-plus-conversation-as-supervisor)). The supervisor watches those conversations for you and carries messages between you and them. The conversations you tick can be in any VS Code window on this machine. The Supervisor panel is at the bottom of the VS Code window, in the panel area beside Problems, Output and Terminal.

## Choosing conversations

Open Claude Code conversations appear in the panel in groups, one per VS Code window. The panel then lists Codex and OpenCode Agent Plus conversations in separate groups, each headed by the agent's name. Codex Plus and OpenCode Agent Plus register their conversations with Agent Plus, an extension they share with Claude Code Plus. Agent Plus does not report which window has each of those conversations open.

When you bring a Codex or OpenCode Agent Plus conversation to the front, the list of conversations to tick disappears. If the agent's extension supports supervision, the panel prompts you to select the current conversation under Supervisor at the top before ticking the conversations it will manage; otherwise, the panel says the current conversation cannot be a supervisor. The list returns when you switch back to a Claude Code conversation; on a file or other non-conversation tab, the panel stays on the last Claude Code conversation that was in front.

Turn on **All, including new ones** to have this supervisor manage every conversation in the list and any opened later, except other supervisors. This includes conversations that another supervisor has ticked, which both supervisors then manage. While the switch is on, the checkboxes in the list are disabled.

The **New conversations** switch beside it leaves existing checkboxes as they are. While the switch is on, the supervisor manages each newly started conversation except current and former supervisors (see [Changing whom a supervisor manages](#changing-whom-a-supervisor-manages) for when a conversation stops being one). With **New conversations** on, you can still use the checkboxes. If you untick a conversation that **New conversations** added, the switch won't add it again. Turning the switch off leaves the conversations it added ticked.

A supervisor's list, the conversations ticked for it, holds up to 100 conversations. When you add one to a full list, Claude Code Plus unticks the conversation that has been idle longest among those that can give up their place (see the next paragraph) and ticks the new one. Claude Code Plus makes room this way whether **New conversations** adds the conversation, you tick it in the Supervisor panel, or the supervisor starts managing it at your request (see [Changing whom a supervisor manages](#changing-whom-a-supervisor-manages)). When the supervisor opens or resumes a conversation, Claude Code Plus ticks it for that supervisor. The same rule for making room applies when this adds a conversation to the list or when a conversation [moves to this supervisor from another](#moving-conversations-to-another-supervisor). Idle time starts when the transcript was last written, regardless of when the conversation joined the list.

A conversation keeps its place for the first hour after it joins the list, however idle it is. It also keeps its place while it is open in any VS Code window, runs a turn or background work (including a `claude --bg` job or a `claude -p` worker it started), or waits for you at an on-screen prompt or a question in its work plan. A Codex or OpenCode Agent Plus conversation also keeps its place: it is in use while open, and once it is closed, Claude Code Plus cannot tell when it was last active. With **All, including new ones** on, the supervisor manages every conversation regardless of its list, so nothing is unticked to make room.

If Claude Code Plus unticks a conversation to make room, it does not count that as a conversation you unticked, so **New conversations** can add it back once it is open in a window. If Claude Code Plus unticks a conversation to make room when the supervisor starts managing, opens or resumes a conversation or moves conversations to another supervisor, Claude Code Plus tells the supervisor that made the request which conversation it unticked. When **New conversations** or a tick in the panel makes room, the supervisor is not told. If every conversation on a full list keeps its place, nothing is unticked or added. The supervisor refuses a request to start managing a conversation, or to open or resume one that is not on the list, before opening anything and tells you why. It can still resume a conversation on the list. If you request a move to that supervisor, the move is refused for each conversation and you get the reason for each refusal. While the list is full and every conversation on it keeps its place, that supervisor's Supervisor panel shows a line saying the list is full and every conversation on it is in use. Hover over the line to see what counts as in use, including conversations added to the list in the last hour. To add another conversation, untick one.

## Who manages whom

A conversation can have several supervisors, and a supervisor has none. Each checkbox in a supervisor's panel shows only whether that supervisor manages the conversation. Ticking it in one panel doesn't change or disable it in another. The checkbox for another supervisor is disabled, and its row says "a supervisor". Hover over the checkbox to see the full reason. Several supervisors can have **All, including new ones** on in their own panels at the same time, and several can have **New conversations** on.

A conversation that a supervisor manages cannot become a supervisor until no supervisor manages it. Its own panel greys out the checkboxes, both switches and the **Select all** and **Clear** buttons, and says which supervisors manage it. To make the managed conversation a supervisor, untick it in the Supervisor panel of each supervisor that manages it.

If other supervisors also manage a conversation, its row ends with a small eye icon in a lighter color than the row text. The number beside the eye counts those other supervisors. Hover over the eye to see their names, then click a name to open that supervisor's conversation. In the session list, hover over a managed conversation's row. The last line of the hover text says "Managed by" followed by the names of its supervisors. [The plan bar](features.md#the-plan-bar) above a managed conversation's message box names its lead supervisor, the one that acts on it, in a label at the right end of the bar. Click the label when it names a lead supervisor to bring that supervisor's conversation to the front.

Claude Code Plus reads a list saved by an earlier version as it is. If one supervisor appears on another's list, the first window allowed to write it (see [Known limits](known-limits.md#supervisor)) removes that entry and saves the change.

A supervisor keeps its own title in its tab and session list row, with one crown (👑) drawn after the title whatever you type. The crown is just for display, so it stays out of the rename box and renaming cannot keep or double it.

## Messages and notices

Each message you send the supervisor comes with what each of the conversations it manages is doing. When an update of Claude Code Plus changes the supervisor skill (the instructions a supervisor follows), the next such message also tells a supervisor that is already running to load the skill again.

### Sending messages to a conversation

Start a message with `@` and a conversation's name, or ask the supervisor to tell one of them something, and the supervisor writes the message for that conversation in its own words. The Claude Code panel sends the supervisor's message directly to the conversation without changing any draft you've typed in its input box. [Known limits](known-limits.md#supervisor) says when the message is typed into the input box instead.

While the conversation is in a turn, Claude Code queues the supervisor's message just as it would one you type, and Claude reads it at its next step. It counts as your own message, including when it approves a plan or a change.

If another supervisor sent that conversation a message in the last 30 minutes, Claude Code Plus skips the first attempt to send the new message and shows the supervisor the earlier message, which supervisor sent it, and how long ago. The supervisor sends its message without asking unless it would conflict with the earlier message, in which case it asks you first.

A supervisor's plain message to a managed conversation goes through the Claude Code panel showing it; if the panel does not answer in time, for example while your Mac's screen is off, Claude Code Plus keeps the message. Once one of its panels answers again, a VS Code window showing the conversation retries the message unchanged at most once a minute, unless the conversation already has the message or the supervisor no longer manages or leads it. A newer message from the same supervisor to the same conversation replaces the kept message; if a message stays unsent for 30 minutes, Claude Code Plus drops it and notifies its supervisor once.

In its replies, conversation names and session IDs link to the conversation in whatever window has it; see Links to other conversations in [Other features](features.md#in-a-conversation).

### How a supervisor's message looks

In the receiving conversation, Claude reads the first line, which names the supervisor by title and session ID, but the Claude Code panel hides it. The panel gives the message a faint purple tint and a purple bar down its left edge; sentences the supervisor added itself, marked with `(the supervisor's arrangement)` or `(what the supervisor found)`, have a lighter purple shade. Next to the message's time, the panel shows a badge with a compass and `Instruction from supervisor <title>` beside an `Open the supervisor ↗` link to the supervisor's conversation. In a narrow panel, the badge shows the compass and `<title>` alone, and the link is hidden.

With `claudeCodePlus.supervisorBadgeLanguage` at its default of `auto`, the badge and link use English unless VS Code's display language is Chinese. You can set it to `chinese` or `english` to fix the language. Like your own messages, a message from a supervisor longer than `claudeCodePlus.foldedMessageLines` lines (8 by default) folds behind Show more.

### Renaming, closing and opening conversations

You can ask the supervisor to rename or close a conversation it manages. It renames each conversation on its own at most once a day and never replaces a title you gave unless you ask; when either rule stops a rename, it suggests the new title to you.

You can also ask it to start a new conversation in a project open in a VS Code window, with the first message you want it to get. It tells you if no such window is open. The first message in the new conversation counts as your own, and the supervisor then manages it.

Closing a conversation closes its editor tab without deleting anything, and you can reopen it from the session list. If the conversation is working, waiting for an answer, or running background work, the supervisor asks you again and closes it only if you agree.

To archive conversations, ask in the supervisor's own conversation. The VS Code window showing the supervisor acts only if you typed the latest message there before the command. A message from another session, a notice, or a handoff does not count, and a subagent cannot make the call. The supervisor can name up to 50 conversations it manages in one command. The window skips conversations that are working, waiting for you or running background work, and any that another process runs while the window cannot see its state. You need a version of Agent Plus with the archive interface. Agent Plus archives conversations only in the session lists of projects open in VS Code windows on this machine. Archiving has the same effect as clicking Archive on a row: the conversation leaves its group and is unpinned. You can still open and run it, or unarchive it from the list. By design, no agent can delete a conversation, a supervisor included; only you can, by hand, in Agent Plus's session list.

If you name a conversation that no VS Code window has open, the supervisor can reopen it in an editor tab and pass your message to it. Claude Code stores each conversation under the folder where it was last opened. The tab opens only in the window that lists that folder first in its workspace; Claude Code looks for a window's stored conversations there alone, and in any other window would start a new, empty one.

If a window or another process is already running the conversation, the supervisor does not open the tab. A conversation the supervisor reopens is then ticked for it in the Supervisor panel.

### Handoffs from a managed conversation

When a managed conversation hands the supervisor a message that does not belong there, the supervisor first checks your own words in that conversation. It passes them to the right conversation or to a new one, then tells you where the message went. The handoff goes to one supervisor. The conversation can name one of its supervisors to receive it. Without a named recipient, the handoff goes to the supervisor whose message started the current turn or, if no such message started it, to whichever of the conversation's supervisors you last typed to.

### Changing whom a supervisor manages

In the supervisor conversation, you can ask the supervisor to start or stop managing a conversation, naming it by title or session ID. You can also ask it to turn **All, including new ones** or **New conversations** on or off. The supervisor makes the change, and you can see it in its Supervisor panel.

The supervisor changes the list only when you type the request in the supervisor conversation itself. If the request comes from another conversation, a notice from Claude Code Plus (see [Questions and notices](#questions-and-notices)), a handoff, a subagent's work or an answer you typed in Agent Plus's Answer view, the supervisor tells you it could not change the list.

If the conversation you ask isn't already a supervisor, it tells you so and changes nothing. To make a conversation a supervisor, bring it to the front. In its Supervisor panel, tick another conversation or turn on either switch. You can also ask another supervisor to move conversations to it (see [Moving conversations to another supervisor](#moving-conversations-to-another-supervisor)). If a supervisor's last conversation is unticked and both switches are off, it is no longer a supervisor.

### Moving conversations to another supervisor

In your supervisor's conversation, ask it to move the conversations it manages to an existing Claude Code conversation or to a new one it opens in a project you name. For a new conversation, you can give it a name and say what you want it to watch for. The supervisor passes along the title, state and note of each row in its own work plan that names a moved conversation and marks those rows as dropped. You do not need to type in the target conversation or change the Supervisor panel.

The VS Code window showing the supervisor moves up to 100 conversations per command. Your supervisor can move conversations on its list if it leads them or they have no lead. The move excludes the target itself and any other supervisor. The window ticks the moved conversations for the target, which becomes their lead. Only the lead acts on them; other supervisors observe them.

If the target is not a supervisor yet, every supervisor that manages it stops managing it, and then it becomes one. Claude Code Plus sends the target one notice listing the moved conversations and adds a line at the start of the target's first message to each of them saying that the earlier supervisor handed that conversation over at your request.

The moved conversations leave the earlier supervisor's list. If "All, including new ones" is on, they stay off until you turn it off and on again or ask the earlier supervisor to take one back. "New conversations" does not add them back either. The window accepts a move command only within 30 minutes of your request for the move. The supervisor lists the conversations it moved and gives a reason for each one it skipped. If another supervisor already leads a skipped conversation, your supervisor names that lead.

Without your request, a supervisor can move a conversation only to an existing supervisor, and only if that supervisor's own "New conversations" switch added it and you have not since changed its tick in the Supervisor panel, moved it to another supervisor, or chosen which supervisor leads it. Each such move takes one conversation; once a conversation has moved for any reason, moving it again requires your request. Claude Code Plus starts the target's first message to the moved conversation with a line saying the earlier supervisor made the move on its own and quoting its reason.

### Questions and notices

On each turn, Claude Code Plus gives a managed conversation the title and session ID of each supervisor watching it. The conversation leaves its questions for you in its work plan without messaging a supervisor, and a supervisor passes them to you word for word.

Claude Code Plus sends a notice when a managed conversation needs you, including when it adds a question for you to its work plan during a turn. If several supervisors watch the conversation, only its lead supervisor receives the question from its work plan or the item waiting for your response, such as a permission prompt. If another supervisor gets a notice about that conversation for a different reason, it also learns which supervisor is handling the question or prompt.

For a conversation waiting on a permission prompt, the supervisor is told which command it is for, and each question is passed to the supervisor once.

#### When a turn ends

When the conversation stops, Claude Code Plus sends a notice only to the supervisor that started the turn with a message and to supervisors with an open row naming the conversation in their own work plans. It also sends a notice if a managed conversation has a background session or `claude -p` worker that ended without finishing. Background work can outlast a turn. When the end of that work alone causes the conversation to stop, the notice of the stop reports that the work ended and no turn has run since to see the result.

If the conversation updated its work plan's brief during that turn, the notice of the turn's end also gives what the brief says; otherwise it quotes the first lines of the conversation's reply. For a Codex or OpenCode Agent Plus conversation, that reply comes from the file the agent writes beside the plan at the end of each turn.

"Stops" means the turn has ended, no background work is left, and that is still so two seconds later. The wait keeps a conversation that starts its next turn at once, for a message you sent while it was working, from counting as stopped.

If you typed a message directly in a managed Claude Code conversation within the last 30 minutes, its lead supervisor gets a notice at the end of that turn only if the lead's own work plan has a row naming the conversation or the conversation has a question for you. The notice quotes the first line you typed and the conversation's brief (its summary and where it stands). If the brief is older than your message, the first lines of the conversation's reply appear in its place.

#### A conversation that closes plan rows on its own

A Claude Code conversation's lead supervisor, if it has one, gets a notice when the conversation marks a top-level row of its work plan (one not nested under another row) done or dropped during a turn that neither you nor a supervisor started. The notice lists each row's number, title, and status. Usually the turn starts when a background task finishes or a result comes back from a subagent. The notice comes after the turn ends, when the conversation is idle, has an unread reply, or has only background work left running. The extension reports each row once, trying again later if it can't deliver the notice. A supervisor that started a turn still gets the usual end-of-turn notice described in [When a turn ends](#when-a-turn-ends).

#### A conversation that stays stopped

When a managed conversation has been stopped for 20 minutes, its lead supervisor gets a notice if it still has work plan rows in progress, no question for you, no background work and no alarm of its own. The notice names up to five rows in progress and says when the conversation stopped. Claude Code Plus sends it once per such stop.

#### A wait nothing watches

When a managed Claude Code conversation has been stopped for 30 minutes, its lead supervisor gets a notice if a row of the conversation's work plan is marked as waiting on a build, a person other than you, or something else outside the conversation and nothing running on the conversation's behalf watches that wait: no background command, `claude --bg` or `claude -p` job, helper (subagent), scheduled prompt or alarm. The notice gives the row's number, title and note and says what the row is waiting on.

The supervisor's skill tells it to leave the row alone if the row waits for a person to act, such as a colleague's reply. Otherwise, the supervisor asks the conversation to start one background command that wakes the conversation by exiting when the wait ends, or to check once now if no command can detect when the wait ends.

While the row still waits on something outside the conversation and nothing watches that wait, reminders for the lead supervisor come due 1, 2 and 4 hours after the first notice; if the conversation hasn't been stopped for at least 30 minutes when a reminder comes due, the supervisor gets it once the conversation has been stopped for 30 minutes. The 4-hour reminder says it is the last notice about that row.

The conversation's turns between notices do not reset the reminder schedule. Reminders stop when the row no longer waits on something outside the conversation or something starts watching the wait on the conversation's behalf; a later outside wait on the same row gets a new first notice and its own reminder schedule.

#### Quiet replies

When nothing in a notice needs you, the supervisor replies with only `[[quiet]]` or a single dash. The Claude Code panel where the supervisor conversation is shown hides such a reply, along with the folded row of tool calls just before it. A turn that ends with such a reply is not marked unread, so it adds no envelope to the tab or the session list, and Agent Plus does not tell you the supervisor finished.

### Suggested answers

When a row in a managed conversation's work plan is waiting for your answer, the supervisor can draft it in Agent Plus's Answer view if you've already told it what you want. Only the conversation's lead supervisor can do this.

In the supervisor's VS Code window, Agent Plus's Answer view switches to the question or shows it when you open the view. A line above the draft names the supervisor who suggested it until you edit the draft. Review or edit it, then click Send. Your answer arrives just as if you'd typed it, without the supervisor's name.

If you've typed an answer there or cleared a suggestion, the box stays as you left it. The supervisor gets the same reply in either case: no answer was drafted. It also gets that reply if your version of Agent Plus is too old to accept suggestions.

If the question is answered elsewhere, reworded, or no longer waiting, the line naming the supervisor goes away, and so does the draft unless you edited it. A suggested answer is useful when the conversation's permission classifier has blocked an approval the supervisor passed on, because only your own answer on that row counts. Suggestions also work with OpenCode Agent Plus conversations.

## OpenCode Agent Plus conversations

The panel lists OpenCode Agent Plus conversations only when both OpenCode Agent Plus and Agent Plus 1.5.0 or later are running in the VS Code window that shows the supervisor. Agent Plus in that window supplies the list and the location of each conversation's work plan, and passes messages. When you click a conversation's name in the panel, Agent Plus brings it to the front in the window where it's open. The supervisor can rename it when you ask, through Agent Plus. With Agent Plus 1.22.0 or later the supervisor can also close, reopen or archive it, just like a Claude Code conversation, though closing needs an OpenCode Agent Plus release that supports it.

### Messages and notices

As with a Claude Code conversation, you can ask the supervisor to send a message to a managed OpenCode Agent Plus conversation. Claude Code Plus passes it to Agent Plus, which delivers it to OpenCode Agent Plus in the window where the conversation is open. It appears there as your own message. If the conversation is waiting for you to approve a tool or answer a question, the supervisor tells you the conversation won't accept the message, so respond in that conversation's window.

When the conversation starts waiting for you or stops, the supervisor gets a notice under the same conditions as for a Claude Code conversation. A notice of a wait names the tool that needs approval or says a question is waiting. The supervisor can read the conversation's work plan, its latest reply and your latest messages in that conversation. OpenCode Agent Plus writes the reply and messages to a file beside the plan at the end of each turn.

A managed OpenCode Agent Plus conversation gets a reminder each turn that a supervisor watches it. This requires Agent Plus 1.6.0 or later and an OpenCode Agent Plus release later than 1.0.0. With those versions, the conversation can hand the supervisor a message it thinks belongs elsewhere while the conversation is open in a VS Code window.

## Codex conversations

To see Codex conversations in the Supervisor panel, you need both Codex Plus and Agent Plus running in the supervisor's VS Code window. Agent Plus supplies the list and each conversation's work plan location, and passes messages. The Codex group follows the Claude Code conversations. Click a name to bring that conversation to the front through Agent Plus in the window where it's open.

When you ask the supervisor to send a message to a managed Codex conversation, Claude Code Plus sends it through Agent Plus to Codex Plus in that conversation's window. It appears there as your own message. The conversation must be open in a tab or in the Codex sidebar to receive it.

The supervisor gets a notice when a Codex conversation pauses for your input or stops running (see [Questions and notices](#questions-and-notices)).

The supervisor can read the work plan and the latest reply. At the end of each turn, Codex Plus writes the reply and your latest messages in that conversation to a file beside the plan.

When you request a new name for a Codex conversation, the supervisor renames it through Agent Plus. With Agent Plus 1.22.0 or later it can reopen and archive one too; closing also needs a Codex Plus release that supports it.

## A Codex or OpenCode Agent Plus conversation as supervisor

Under "Supervisor" at the top of the Supervisor panel, choose the Codex or OpenCode Agent Plus conversation you want as supervisor, then tick the Claude Code, Codex or OpenCode Agent Plus conversations it should manage. The panel shows "Supervisor" when Codex Plus or OpenCode Agent Plus offers a conversation as supervisor or you've already selected one. Each extension decides which conversations to offer. When an offered conversation is in front, the panel prompts you to choose it.

"Supervisor" lists offered conversations, Claude Code conversations open in VS Code and existing supervisors. It excludes conversations another supervisor manages.

### What you can ask it to do

The supervisor works through tools its own agent gives it: `supervise_list`, `supervise_peek`, `supervise_relay`, `supervise_manage`, `supervise_take_lead` and `supervise_hand_over`. You can ask the supervisor to send a message on your behalf to a conversation it leads. The message appears there as yours. You can also ask it to rename a conversation it leads. With your agreement, the supervisor can take the lead of a conversation it only observes. It can also hand the lead of a conversation to another supervisor, with a short note for the conversation.

In the supervisor conversation, you can ask it to tick or untick conversations or switch "All, including new ones" or "New conversations" on or off. You can change the list this way only if the supervisor's agent reports that your latest message in the supervisor conversation is less than 30 minutes old. A window running an older Claude Code Plus release leaves the list of who manages whom unchanged.

Only a Claude Code supervisor can open a new conversation, resume a stored one, close a tab, archive conversations, move conversations off its list to another supervisor or suggest a draft answer. Claude Code Plus immediately refuses these requests from other supervisors and explains why.

### Requests and notices

Only the window showing the supervisor carries out its requests. Before acting, Claude Code Plus checks that the request came from the supervisor conversation. Agent Plus asks the supervisor's own agent to confirm.

Claude Code Plus refuses unconfirmed requests. If the supervisor conversation isn't open in any VS Code window, Claude Code Plus tells the supervisor that its agent can't confirm the request. With an older Agent Plus release that can't confirm requests, the supervisor gets a message saying you need to update Agent Plus.

Agent Plus can deliver a message to a Claude Code conversation in another window, but only that conversation's window can rename it.

While the supervisor is open in VS Code, Agent Plus delivers notices telling it to use `supervise_peek` only when it needs the latest reply and to reply with a single dash if nothing needs your attention. Messages it sends to a managed conversation look like a Claude Code supervisor's messages (see [How a supervisor's message looks](#how-a-supervisors-message-looks)). The first line names it by its key, `codex:<thread id>` or `opencode-plus:<session id>`. Choose "Open the supervisor" to open it in its own agent.

## A conversation run by two processes

On Linux, when Claude Code runs a conversation in more than one process at once, as after a window went away while its extension host stayed, the conversation is marked in the Supervisor panel and the session list and the supervisor is told each process's pid, start time and window. Claude Code Plus stops the old process when it is idle and its window is gone, and tells the supervisor; otherwise the panel's Stop the old process button does it. The process that keeps the conversation is told which background commands, monitors and subagents stopped with the old one.

Claude Code keeps a conversation's transcript in a folder for the directory it runs in. If the conversation continues from another directory, each folder has a copy. A window open on the earlier directory resumes that directory's copy, which is the older one. If a conversation is open in another window but not in the current one, clicking its session list entry here brings it to the front in that window.

When the processes run copies in different folders, Claude Code Plus compares the copies as they stood when the later process started. If the copies' newest entries were at least ten minutes apart, Claude Code Plus treats the process running the older copy as the old process, whichever started first. For a smaller gap, the panel shows no Stop the old process button, and Claude Code Plus stops neither process on its own.

To stop one, close the conversation's tab in the window that runs it; end a process whose window is gone with `kill` and the pid the panel shows.
