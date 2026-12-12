# Messages in the panel

Claude Code's panel shows your messages, messages from other conversations and prompts sent by a timer. Depending on the receiving conversation's settings and what it's waiting for, Claude Code Plus can hold or refuse a message from another conversation.

## Your messages

In most themes, the panel's outline around your messages nearly matches the editor background, so questions and replies blend together. `claudeCodePlus.userMessageEdge` defaults to on and adds a left bar in the theme's focus color and a faint blue fill from the theme. Turn it off to keep just the outline. `claudeCodePlus.userMessageColor` accepts a CSS text color such as `#90EE90`, `lightgreen` or `rgb(144,238,144)`. Leave it empty (the default) for the panel's color. Both settings apply immediately.

`claudeCodePlus.foldedMessageLines` sets the visible line limit for messages you send or a supervisor sends for you (default 8, range 2 to 50). Messages within the limit appear in full without `Show more`. Longer messages fold to that height, including the copy pinned above replies as you scroll. `Show more`, `Show less` and the pinned copy otherwise work as in Claude Code. A change to this setting applies only to messages drawn after the change. Reopen the panel to refold existing messages.

## Messages from other conversations

Each message another conversation sends through Claude Code's `SendMessage` tool appears separately in the panel, with a grey fill and a bar down its left edge. You see this with Focus view on or off (see [Turn Focus view on and off](footer.md#turn-focus-view-on-and-off)). The label above the message names the sender in the same language as the [supervisor badge](supervisor-messages.md#how-a-supervisors-message-looks), and clicking the sender's title opens that conversation.

For one of this conversation's supervisors, the bar is purple and the label reads `Message from supervisor <title> · not from you`; for other conversations, the label reads `Message from <title>` and the bar has the colour you gave the sender's title in Agent Plus's session list, or grey if you gave it none. If Claude Code Plus cannot find the sender running, the label shows the name Claude Code put in the message for the sender's session, as `@<name>`, without a link.

Claude Code Plus notices stay folded, including the notice you see when a command the conversation left running outside Claude Code stops. Background task completion messages and sub-agent reports also stay folded. The extension looks up senders in the list it uses for [links to other conversations](conversation-links.md); with `claudeCodePlus.show.conversationLinks` off, it skips that list, so each label shows that `@<name>`.

## Messages through Agent Plus

Version 1.16.0 or later of the Agent Plus companion extension passes messages between conversations across VS Code windows and workspaces on your machine. It connects Claude Code conversations, Codex conversations through Codex Plus, and OpenCode conversations through OpenCode Agent Plus. A Claude Code conversation uses the work plan plugin's `messages` skill to find conversations it can reach and send to them; for another Claude Code conversation, the skill's list tells the sender to use `SendMessage` instead.

Agent Plus types each message it passes into the receiving conversation, with `Message from "<title>" (<source id>:<session id>), not from the user:` on the first line; an idle conversation starts a turn with it, and a running conversation gets it during its turn. A message another conversation sends with `SendMessage` stays in Claude Code's borderless, collapsible row, which shows the start of the message followed by a `›` and opens to show the whole message.

For typed input from Agent Plus, the panel hides the first line and shows the message in a bordered box with its time, like one of your own messages. Both kinds of message get the grey fill, label and bar described in [Messages from other conversations](#messages-from-other-conversations), including when the sender is one of the conversation's supervisors; if the panel can't find an Agent Plus sender in its list of conversations to link to, the label shows the title from the first line without a link.

When a message comes through Agent Plus, a turn it starts plays no chime (see [Mute the chimes](footer.md#mute-the-chimes)), and Agent Plus doesn't notify you of the reply. The time of your last message stays the same, and any request in the Agent Plus message to [rename the conversation](titles.md) doesn't count as yours.

### When a message is held or refused

Claude Code Plus holds the message when the receiving conversation bypasses permission prompts (`Bypass permissions` mode, or `Plan` mode with `claudeCode.allowDangerouslySkipPermissions` on), when Claude Code Plus can't read the conversation's permission mode, or when Claude Code's `crossSessionInbound` is `hold` in your user settings, the project's settings or the managed settings. Claude Code Plus puts a held message in the input box only if the box is empty and leaves it unsent for you to send or delete.

If `crossSessionInbound` is `refuse`, Claude Code Plus rejects the message and the sending conversation is told why. An unrecognized value counts as `hold` except in managed settings, where it counts as `refuse`. `accept` in your user settings or the managed settings sends the message regardless of permission mode, but `accept` in the project's settings does not override the receiving conversation's permission mode.

While a conversation waits in its window for you to approve a tool or plan, answer a question or respond to a dialog, Claude Code Plus tells the sender what it's waiting for and doesn't type in messages from another conversation or a supervisor. Otherwise Claude Code would hold the message until you answered, while the sender would treat it as received. Claude Code Plus still types in answers you give in Agent Plus's `Answer` view.

`agentPlus.messages.maxInARow` (default `5`) limits consecutive messages between two conversations, counting both directions together and including `SendMessage`; the count resets when you write in either conversation.

## Scheduled wake-ups

Starting with Claude Code 2.1.334, the new look (`claudeCode.newLook`) shows a [scheduled prompt](agent-map.md#read-a-scheduled-prompt) when it fires, in a box that Claude Code Plus gives the same blue bar and blue fill as your own messages. A grey `Scheduled wake-up` pill on a line of its own at the top of the box shows that a timer sent the prompt.

Inside the box, Claude Code shows a clock icon and a label on one line. The label reads `Scheduled task started` for a prompt set with Claude Code's `CronCreate` tool or `Loop woke up` for one set with its `ScheduleWakeup` tool, and the prompt's text follows that line. With Chinese as your VS Code display language, you see the pill in Chinese. For all other display languages, you see it in English. `claudeCodePlus.supervisorBadgeLanguage` does not change the pill's language. Claude Code's old look shows only the reply to a fired prompt.

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| `claudeCodePlus.userMessageEdge` | on | Marks your own messages with a bar down their left edge and a faint blue fill |
| `claudeCodePlus.userMessageColor` | empty | The text color of your own messages, as a CSS color; empty keeps the panel's own color |
| `claudeCodePlus.foldedMessageLines` | `8` | How many lines of your own message, or of one a supervisor sent for you, the panel shows before it folds the rest behind Show more; 2 to 50 |

## See also

- [Messages between conversations](https://github.com/xnervwang/vscode-agent-plus/blob/main/docs/messages.md) in Agent Plus's handbook: how conversations reach each other
- [Messages through a supervisor](supervisor-messages.md): what a supervisor's message looks like
- [Times and reply figures](reply-figures.md): the time on each message
