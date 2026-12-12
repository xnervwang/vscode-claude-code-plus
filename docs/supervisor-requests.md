# What you can ask a supervisor to do

In the supervisor's conversation, you can ask it to rename, close, open or archive any conversation it manages, or change the model a conversation uses. You can also ask it to change its list or move conversations to another supervisor.

## Rename, close and open conversations

You can ask the supervisor to rename or close a conversation it manages. It renames each conversation on its own at most once a day and never replaces a title you gave unless you ask; when either rule stops a rename, it suggests the new title to you.

You can also ask it to start a new conversation in a project open in a VS Code window, with the first message you want it to get. It tells you if no such window is open. The first message in the new conversation counts as your own, and the supervisor then manages it.

Closing a conversation closes its editor tab without deleting anything, and you can reopen it from the session list. If the conversation is working, waiting for an answer, or running background work, the supervisor asks you again and closes it only if you agree.

If you name a conversation that no VS Code window has open, the supervisor can reopen it in an editor tab and pass your message to it. Claude Code stores each conversation under the folder where it was last opened. The tab opens only in the window where that folder comes first in the workspace. Claude Code looks for stored conversations only in the first folder, so opening the tab in another window would start a new, empty conversation.

If a window or another process is already running the conversation, the supervisor does not open the tab. When the supervisor reopens a conversation, you see a tick beside it in that supervisor's list in the Supervisor panel.

## Archive conversations

To archive conversations, ask in the supervisor's own conversation. The VS Code window showing the supervisor acts only if you typed the latest message there before the command. A message from another session, a notice, or a handoff does not count, and a subagent cannot make the call.

The supervisor can name up to 50 conversations it manages in one command. The window skips conversations that are working, waiting for you or running background work, and any that another process runs while the window cannot see its state. You need Agent Plus 1.11.0 or later. Agent Plus archives conversations only in the session lists of projects open in VS Code windows on this machine.

Archiving has the same effect as clicking Archive on a row: the conversation leaves its group and is unpinned. You can still open and run it, or unarchive it from the list. By design, no agent can delete a conversation, a supervisor included; only you can, by hand, in Agent Plus's session list.

## Change a conversation's model

In the supervisor's own conversation, you can ask it to change the model, the effort level, or both for a conversation it [leads](supervisor.md#which-supervisor-leads). For each conversation it manages, the supervisor sees the current model and effort level, along with the models that conversation's own picker offers. It can choose only a model from that picker and an effort level the model supports. If your choice is unavailable, the supervisor tells you what the conversation can switch to. Switching to a model that doesn't support the current effort level sets the effort level to that model's default.

If the supervisor is a Claude Code conversation, its command names the message in which you asked for the change. The VS Code window showing the supervisor makes the change only if you typed that message in the supervisor's conversation no more than 30 minutes before the command. If the supervisor is a Codex or OpenCode Agent Plus conversation, its command names no message. Instead, the window uses the latest message you typed in the supervisor's conversation, as reported by that agent. The window makes the change only if that message is no more than 30 minutes older than the request. If the agent reports no message you typed there, nothing changes. A notice, a message from another conversation, or a handoff does not count. Turn on `claudeCodePlus.rememberModelPerConversation` for model changes and `claudeCodePlus.rememberEffortPerConversation` for effort level changes. If a required setting is off, nothing changes and the supervisor tells you why. For a [Codex or OpenCode Agent Plus conversation](supervisor-other-agents.md), the change goes through Agent Plus to the conversation's extension. The supervisor lets you know when a change is refused because Agent Plus or the conversation's extension cannot change models.

The change applies from the conversation's next message. A turn already running keeps the old model. If a VS Code window shows the conversation, that conversation's model picker switches at once and a notice names the supervisor that made the change. If no window shows the conversation, Claude Code Plus saves the new choice for a Claude Code conversation. For a Codex or OpenCode Agent Plus conversation, the conversation's own extension saves it. The next time the conversation opens, it uses the new choice and shows the notice.

## Change whom a supervisor manages

In the supervisor conversation, you can ask the supervisor to start or stop managing a conversation, naming it by title or session ID. You can also ask it to turn "All, including new ones" or "New conversations" on or off. The supervisor makes the change, and you can see it in its Supervisor panel.

The supervisor changes the list only when you type the request in the supervisor conversation itself, apart from the [moves it makes on its own](#moves-a-supervisor-makes-on-its-own). If the request comes from another conversation, a notice from Claude Code Plus (see [What a supervisor is told](supervisor-notices.md)), a handoff, a subagent's work or an answer you typed in Agent Plus's Answer view, the supervisor tells you it could not change the list.

For one day, Claude Code Plus keeps a record of each text it sends to a Claude Code conversation on someone else's behalf: an answer you wrote in Agent Plus's Answer view, a handoff from an OpenCode Agent Plus conversation, or a supervisor's message. If your request matches one of those texts, it does not count even if you typed the same words yourself; tick or untick the conversation in the Supervisor panel instead.

If the conversation you ask isn't already a supervisor, it tells you so and changes nothing. To make a conversation a supervisor, see [Make a conversation a supervisor](supervisor.md#make-a-conversation-a-supervisor); you can also ask another supervisor to move conversations to it (see the next section). If a supervisor's last conversation is unticked and both switches are off, it is no longer a supervisor.

## Move conversations to another supervisor

In your supervisor's conversation, ask it to move the conversations it manages to an existing Claude Code conversation or to a new one it opens in a project you name. For a new conversation, you can give it a name and say what you want it to watch for. For each row in its own work plan that names a moved conversation, the supervisor sends the title, state and note to the new supervisor. It then marks those rows as dropped. You do not need to type in the target conversation or change the Supervisor panel.

The VS Code window showing the supervisor moves up to 100 conversations per command. Your supervisor can move conversations on its list if it leads them or they have no lead. The move excludes the target itself and any other supervisor. The window ticks the moved conversations for the target, which becomes their lead. Only the lead acts on them; other supervisors observe them.

### What happens to the moved conversations

If the target is not yet a supervisor, its current supervisors stop managing it before it becomes a supervisor. Claude Code Plus sends the target one notice listing the moved conversations and adds a line at the start of the target's first message to each of them saying that the earlier supervisor handed that conversation over at your request.

The moved conversations leave the earlier supervisor's list. If "All, including new ones" is on, they stay off until you turn it off and on again or ask the earlier supervisor to take one back. "New conversations" does not add them back either. The window accepts a move command only within 30 minutes of your request for the move. The supervisor lists the conversations it moved and gives a reason for each one it skipped. If another supervisor already leads a skipped conversation, your supervisor names that lead.

### Moves a supervisor makes on its own

Without your request, a supervisor can move a conversation only to an existing supervisor, and only if that supervisor's own "New conversations" switch added it and you have not since changed its tick in the Supervisor panel, moved it to another supervisor, or chosen which supervisor leads it.

The supervisor can move only one conversation at a time on its own. Once a conversation has changed supervisors for any reason, you must ask for any further move. Claude Code Plus starts the target's first message to the moved conversation with a line saying the earlier supervisor made the move on its own and quoting its reason.

## See also

- [Supervisor](supervisor.md): the Supervisor panel and its switches
- [Codex and OpenCode Agent Plus conversations](supervisor-other-agents.md): what a supervisor can do with them
- [Conversation titles](titles.md): how a conversation renames itself
