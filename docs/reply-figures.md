# Times and reply figures

Claude Code Plus timestamps each message, reply block and tool call, and ends each reply with its duration, context share, cost, model and effort.

![Times on messages and tool calls, with each reply's duration, model and effort](../images/shots/reply-figures.png)

## Times on messages

Each message you send and each reply block has a transcript time, and tool calls show their start and result times as `start→result`. Claude Code's own message times are hidden while these are on.

On a message a supervisor sends for you, the time appears before the badge (see [How a supervisor's message looks](supervisor-messages.md#how-a-supervisors-message-looks)). When a message arrives as typed input through Agent Plus, the time appears before the label that names the sending conversation (see [Messages through Agent Plus](messages.md#messages-through-agent-plus)).

When another conversation sends a message with Claude Code's SendMessage tool, the time appears before the sender label that Claude Code Plus shows above the message (see [Messages from other conversations](messages.md#messages-from-other-conversations)). When a sub-agent uses the same tool, the time appears before Claude Code's "Message from" label on the message row; on a sub-agent's report, it appears before the label Claude Code shows on the report row.

## Times in your time zone

When Claude runs on a machine in another time zone, as with Remote SSH, Claude Code Plus tells Claude your time zone so it can give you times in that zone. [How Claude gets the plan](work-plan.md#how-claude-gets-the-plan) says when it is told, and [Token costs](token-costs.md#added-now-and-then) what that costs.

## Read a reply's figures

The figures on a reply, such as `2m10s · ctx 33% · cost $0.42 · opus-5 high`, show turn duration, the share of the context window in use, the conversation's cost so far, model and effort. The panel works out and updates the context share and cost only for the newest reply. Claude Code Plus 1.12.0 or later saves these values. They stay visible on that reply as the conversation continues, even if you reload or reopen it.

When you open a conversation, the panel fills in the context share and cost for the newest reply if it has no saved values. If the conversation ran in this VS Code window, Claude Code's last report gives the cost so far and the context window for each model the conversation used.

Claude Code Plus uses that report to save the cost and the exact context share for the reply. Otherwise, it saves the cost from the transcript, where Claude Code recorded it when the conversation's process ended. The panel then uses its estimate of the context window to calculate the share shown on the reply. It doesn't save the result.

Older replies with no saved values show only the turn duration, model and effort. Examples include replies that finished before you updated Claude Code Plus to 1.12.0 or later, and replies that finished while the conversation ran in a terminal, as a background `claude --bg` job or with its tab closed.

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| `claudeCodePlus.show.timestamps` | on | The time in front of your messages and every block of a reply; Claude Code's own message times come back when it is off |
| `claudeCodePlus.show.replyDuration` | on | How long a reply took, at the front of its figures |
| `claudeCodePlus.show.contextShare` | on | `ctx N%` in a reply's figures |
| `claudeCodePlus.show.cost` | on | `cost $N` in a reply's figures |
| `claudeCodePlus.show.modelName` | on | The model, effort level and fast mode of a reply |
| `claudeCodePlus.tellClaudeYourTimeZone` | on | In Custom token mode, tells Claude your time zone when it differs from the machine's |

## See also

- [The panel footer](footer.md#read-the-context-meter): the context meter
- [Model and effort per conversation](model-and-effort.md)
