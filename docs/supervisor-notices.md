# What a supervisor is told

Claude Code Plus tells a supervisor when a conversation the supervisor manages needs you or stops after a turn the supervisor is watching for. It also sends a notice if a managed conversation remains stopped or waiting and nothing is watching it. The supervisor can then tell you or act on the notice.

## Questions and notices

On each turn, Claude Code Plus gives a managed conversation the title and session ID of each supervisor watching it. The conversation leaves its questions for you in its work plan without messaging a supervisor, and a supervisor passes them to you word for word.

Claude Code Plus sends a notice when a managed conversation needs you, including when it adds a question for you to its work plan during a turn. If several supervisors watch the conversation, only its lead supervisor (see [Several supervisors on one conversation](supervisor.md#several-supervisors-on-one-conversation)) receives the question from its work plan or the item waiting for your response, such as a permission prompt. If another supervisor gets a notice about that conversation for a different reason, it also learns which supervisor is handling the question or prompt.

When a conversation needs permission to run a command, the notice names the command. If the conversation has a question for you, the supervisor receives it once.

## When a turn ends

When the conversation stops, Claude Code Plus sends a notice only to the supervisor that started the turn with a message and to supervisors with an open row naming the conversation in their own work plans. It also sends a notice if a managed conversation has a background session or `claude -p` worker that ended without finishing. Background work can outlast a turn. If the conversation stops solely because the background work ended, the notice says the work ended without a later turn to check the result.

The end-of-turn notice includes the work plan's brief if the conversation updated it during that turn. Otherwise, it quotes the first lines of the conversation's reply. For a Codex or OpenCode Agent Plus conversation, that reply comes from the file the agent writes beside the plan at the end of each turn.

"Stops" means the turn has ended, no background work is left, and that is still so two seconds later. If you send a message while a conversation is working and it starts its next turn right away to handle your message, the two-second wait means it does not count as stopped.

If you typed a message directly in a managed Claude Code conversation within the last 30 minutes, its lead supervisor gets a notice at the end of that turn only if the lead's own work plan has a row naming the conversation or the conversation has a question for you. The notice quotes the first line you typed and the conversation's brief (its summary and where it stands). If the brief is older than your message, the first lines of the conversation's reply appear in its place.

## A conversation that closes plan rows on its own

A Claude Code conversation's lead supervisor, if it has one, gets a notice when the conversation marks a top-level row of its work plan (one not nested under another row) done or dropped during a turn that neither you nor a supervisor started. The notice lists each row's number, title, and status. Usually the turn starts when a background task finishes or a result comes back from a subagent.

The notice comes after the turn ends, when the conversation is idle, has an unread reply, or has only background work left running. The extension reports each row once, trying again later if it can't deliver the notice. A supervisor that started a turn still gets the usual end-of-turn notice described in [When a turn ends](#when-a-turn-ends).

## A conversation that stays stopped

When a managed conversation has been stopped for 20 minutes, its lead supervisor gets a notice if it still has work plan rows in progress, no question for you, no background work and no alarm of its own. The notice names up to five rows in progress and says when the conversation stopped. Claude Code Plus sends it once per such stop.

## A wait that nothing watches

When a managed Claude Code conversation has been stopped for 30 minutes, its lead supervisor gets a notice if a row of the conversation's work plan is marked as waiting on a build, a person other than you, or something else outside the conversation and nothing running on the conversation's behalf watches that wait: no background command, `claude --bg` or `claude -p` job, helper (subagent), scheduled prompt or alarm. The notice gives the row's number, title and note and says what the row is waiting on.

The supervisor's skill tells it to leave the row alone if the row waits for a person to act, such as a colleague's reply. Otherwise, the supervisor asks the conversation to start one background command that exits when the wait ends. The command's exit wakes the conversation. If no command can detect the end of the wait, the supervisor asks the conversation to check once now.

While the row waits on something outside the conversation and nothing watches that wait, reminders for the lead supervisor come due 1, 2 and 4 hours after the first notice. Claude Code Plus holds any due reminder until the conversation has been stopped for at least 30 minutes. The 4-hour reminder says it is the last notice about that row.

The conversation's turns between notices do not reset the reminder schedule. Reminders stop when the row no longer waits on something outside the conversation or something starts watching the wait on the conversation's behalf; a later outside wait on the same row gets a new first notice and its own reminder schedule.

## Quiet replies

When nothing in a notice needs you, the supervisor replies with only `[[quiet]]` or a single dash. The Claude Code panel where the supervisor conversation is shown hides such a reply, along with the folded row of tool calls just before it. A turn that ends with such a reply is not marked unread, so it adds no envelope to the tab or the session list, and Agent Plus does not tell you the supervisor finished.

## Limits

Supervisor notices and handoffs go to the supervisor's inbox socket. Claude Code documents the socket for scripts but does not specify the format of the line it reads from the socket. On native Windows, the socket requires a token that only the session holds. Claude Code Plus sends neither notices nor handoffs there, and a handoff says the supervisor could not be reached.

## See also

- [Token costs](token-costs.md#added-now-and-then): the size of a supervisor notice and a handoff
- [Messages through a supervisor](supervisor-messages.md#hand-off-a-message-that-belongs-elsewhere): handoffs
- [Supervisor](supervisor.md)
