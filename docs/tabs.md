# Editor tabs

On Claude Code's editor tabs, Claude Code Plus shows a dot for the conversation's state and an envelope for an unread reply. Agent Plus notifies you when a conversation in another window needs your input, and Claude Code Plus reopens Claude Code tabs that VS Code didn't restore.

## Read the dot on a tab

The dot is at the top right of a Claude Code tab's logo.

| Dot | Meaning |
| --- | --- |
| Solid green | A turn is running |
| Green ring | The turn has ended and only background work is still running; see [Work that shows a green ring](agent-map.md#work-that-shows-a-green-ring) |
| Red | The conversation is waiting for you at a permission prompt or a choice, or has asked you a new question in its work plan since your last message |
| None | The conversation has stopped and nothing is running |

The Supervisor panel shows the same dots; in Agent Plus's session list, a dialog waiting for you also gets a red dot. Claude Code itself shows no dot while a turn runs. A blue dot means it is waiting for permission. An orange one marks an unread reply. Claude Code Plus does not use blue and shows an unread reply with an envelope instead.

## See which replies you have not read

While a conversation has a reply you have not seen, its tab title ends with an envelope: ✉️. The Supervisor panel places the envelope between the title and the time. It shortens long titles with an ellipsis so the envelope stays visible. Agent Plus's session list also marks the conversation with an envelope. In a light theme, the envelope uses its one-color text form (✉︎) because a color emoji font draws it white. The envelope disappears when the conversation is shown.

It is independent of the dot: a green dot with an envelope means the conversation has replied and is still working. Claude Code Plus sets Claude Code's own unread mark if a turn ends while the conversation is off screen and background work is still running, though Claude Code itself marks a reply unread only when nothing is left running. The envelope is only drawn, so it never appears in the stored title or the rename box.

## When a conversation in another window waits

Agent Plus notifies you in your current VS Code window only when a conversation outside it needs your input. The conversation may ask for permission to use a tool, ask you a question, present a plan for review, or wait for you to choose Continue or Stop in auto mode. Starting with version 2.1.333, Claude Code can also hold a message from another session until you review it. For permission requests, the notice names the tool. Click Open to go to the conversation's own window.

Claude Code normally shows its notice for that wait only in the conversation's window. You see only the Agent Plus notice while Agent Plus is showing it. Claude Code shows its own notice again if either `agentPlus.notifications.enabled` or `agentPlus.notifications.waiting` is off, VS Code is in Restricted Mode, or your version of Agent Plus is too old to report what the conversation is waiting for. For a held message, Claude Code skips its own notice only if your version of Agent Plus reports that a message from another session is waiting for review. Claude Code's other notices are untouched.

## Get your tabs back after a restart

At startup, Claude Code Plus reopens Claude Code tabs still missing after VS Code restores the tabs from the last time the window closed. For a conversation still running in another Claude Code process, Claude Code Plus waits up to ten minutes from startup and reopens the tab when the process stops. If you reload after the window loses its remote connection, the tab reopens about five minutes after the reload, when the remote machine stops the old process. Tabs you closed while connected stay closed. [After the remote connection is lost](known-limits.md#after-the-remote-connection-is-lost) has the rest.

## Load background tabs at startup

Off by default. With `claudeCodePlus.loadRestoredTabs` on, Claude Code conversations in background tabs load when the window starts, instead of when you first click them: each tab comes to the front for a moment, then the one you had in front comes back.

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| `claudeCodePlus.reopenDroppedTabs` | on | Reopens the Claude Code tabs that were open when the window closed but that VS Code did not restore; takes effect the next time the window starts |
| `claudeCodePlus.loadRestoredTabs` | off | Loads the conversations in background tabs when the window starts |

## See also

- [Notifications and the status bar](https://github.com/xnervwang/vscode-agent-plus/blob/main/docs/notifications.md) in Agent Plus's handbook: its notices and the status bar counts
- [Claude Code conversations in the session list](session-list.md)
- [The agent map](agent-map.md): the background work behind a green ring
