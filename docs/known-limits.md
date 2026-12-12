# Known limits

For limits specific to one feature, follow the links at the end of this page to each chapter's `Limits` section.

## Systems

Only on Linux:

- [Commands left running outside Claude Code](agent-map.md#see-commands-left-running-outside-claude-code) in the agent map, and the notice when one stops.
- Finding a [worker](agent-map.md#follow-or-stop-a-worker) whose session ID was never printed.
- Marking [a conversation run by two processes](session-list.md#a-conversation-run-by-two-processes).
- A green ring for background commands without the work plan plugin or on Claude Code before 2.1.326 ([Work that shows a green ring](agent-map.md#work-that-shows-a-green-ring)).

Not on native Windows:

- [Supervisor notices and handoffs](supervisor-notices.md#limits), and [notices when a background session ends](background-notices.md#limits).
- Stop below a [worker's card](agent-map.md#follow-or-stop-a-worker).
- The hover of a conversation open elsewhere names only the terminal program ([session list](session-list.md#see-where-else-a-conversation-is-open)).

## Changes to Claude Code's files

- Disabling Claude Code Plus leaves its changes to Claude Code's files in place. Run `Claude Code Plus: Remove from Claude Code (restore original files)` first.
- Claude Code updates: [When an update pauses some additions](claude-code-updates.md#when-an-update-pauses-some-additions).
- After Claude Code Plus is updated or installed again, each window runs the earlier build until you reload it.

## After the remote connection is lost

After you reload a window that lost its remote connection, the remote machine keeps the Claude Code processes from before the reload running for five minutes, then stops them. If Claude is still writing a reply in one of those processes when it stops, the reply is cut short. What Claude wrote up to that point stays in the conversation.

If VS Code did not restore a Claude Code tab, Claude Code Plus reopens it once that conversation's old process stops. You can reopen it immediately from the session list. Each Claude Code tab in the reloaded window runs a new process of its own and shows the conversation as it was when the tab opened.

If the old process was running a turn after the tab opened in the reloaded window, Claude Code Plus closes and reopens the tab when that process stops. Claude Code Plus waits until the tab's own process finishes replying or receives your answer to a prompt before it closes and reopens the tab. If the tab is in front in the focused window, Claude Code Plus asks first in a notification with a Reopen button.

To see what the old process wrote, select Reopen if prompted and wait until Claude Code Plus reopens the tab before writing in it. If you send a message before then, reopening the tab shows your message instead of the old process's reply.

If you close a Claude Code tab while the window cannot reach its remote machine, the tab opens again the next time the window starts, because the close could not be recorded. Close it again once connected.

## Limits of one feature

- [Work plan in Claude Code](work-plan.md#limits)
- [Supervisor](supervisor.md#limits), [messages through a supervisor](supervisor-messages.md#limits), [notices](supervisor-notices.md#limits) and [Codex and OpenCode Agent Plus conversations](supervisor-other-agents.md#limits)
- [Conversation titles](titles.md#limits)
- [The agent map](agent-map.md#limits)
- [Notices when background work ends](background-notices.md#limits)

## See also

- [FAQ](faq.md)
