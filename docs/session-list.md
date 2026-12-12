# Claude Code conversations in the session list

Claude Code Plus adds your Claude Code conversations to Agent Plus's session list. For the session list itself and its `Account & usage` section, see Agent Plus's [Conversations sidebar](https://github.com/xnervwang/vscode-agent-plus/blob/main/docs/conversations.md) chapter; for groups and pins, its [Organize conversations](https://github.com/xnervwang/vscode-agent-plus/blob/main/docs/organize-conversations.md) chapter; for the archive, its [Archive and delete conversations](https://github.com/xnervwang/vscode-agent-plus/blob/main/docs/archive-and-delete.md) chapter.

## Find this folder's conversations

Claude Code Plus reads this folder's Claude Code conversations from their transcripts and passes them to the Agent Plus session list. The list sorts them by their last message alongside conversations from other agents. Open, rename, archive, group, pin and delete them there. The conversation open in this window has a solid stripe at the start of its row.

## See where else a conversation is open

A conversation that a terminal, a `claude --bg` job, Claude Desktop or another Claude process has open is dimmed, with an outlined stripe. Its hover says where: the tmux or screen session or the terminal, the process and how long it has run. On Windows it names only the terminal program. A conversation open in two processes at once says so in its hover (see [A conversation run by two processes](#a-conversation-run-by-two-processes)). If a conversation is open in another window but not in the current one, clicking its session list entry here brings it to the front in that window.

## Read the figures of the conversation in front

Account & usage, at the top of Agent Plus's session list, has a Claude Code part with the figures Claude Code's own list shows under Session: the estimated cost, the time in API calls, the time since the conversation started and the lines changed. Only a conversation running in this window has them.

If the current conversation started `claude --bg` sessions, the Claude Code part of Account & usage has a `Detached sessions` row showing how many sessions it started and the total cost of the sessions that have ended. The row marks the total "so far" if any sessions are still running; hover over the row to see each session's cost or a note that it has no cost yet. The Estimated cost row above it shows Claude Code's own figure for the current conversation and excludes these sessions.

### See how Claude Code signs in

Above the figures, `Sign-in` shows how Claude Code's CLI signs in: `Amazon Bedrock`, `Google Vertex AI`, `Microsoft Foundry`, `API key` or `Auth token`. It shows "Not signed in" if there's no sign-in, or "Set by the process wrapper" if `claudeCode.claudeProcessWrapper` is set and nothing else is found. A claude.ai sign-in hides the row. Without figures, you see "No figures yet" before the conversation's first turn in this window, or "No conversation running" if none runs here.

Claude Code Plus checks the same sources in CLI order: its environment, `claudeCode.environmentVariables`, `env` in `~/.claude/settings.json`, an `apiKeyHelper`, an API key stored at Console account sign-in, then the claude.ai account. It doesn't verify that the key or account still works. On Linux, when the conversation in front runs in this window, Claude Code Plus reads its CLI process's environment. Hover over `Sign-in` to see the source.

## Keep conversations from Claude Code's cleanup

With Agent Plus 1.9.0 or later, Claude Code Plus keeps a conversation from Claude Code's transcript cleanup (`cleanupPeriodDays`) unless Agent Plus's session list will delete it within the next `claudeCodePlus.sessionPinsMarginDays` days (14 by default). If the margin exceeds half of `cleanupPeriodDays`, Claude Code Plus uses half. Claude Code Plus moves the conversation files' modification times forward once the files are within that many days of the cleanup.

Background runs and empty transcripts are left to the cleanup. Claude Code Plus keeps conversations you pinned with an earlier version of the extension, even when they qualify for deletion from the session list. This applies to any version of Agent Plus. The list deletes a conversation only if it is archived and `agentPlus.sessions.deleteArchived` is on. The wait is 90 days by default (`agentPlus.sessions.deleteAfterDays`), counted from the archive time or the last message, whichever is later.

To keep a conversation, open a VS Code window with Claude Code Plus on the machine that stores its transcript, or connect a remote window with Claude Code Plus to that machine. If no such window reaches the machine for the number of days set by the margin, Claude Code's cleanup can delete the conversation.

## Hide Claude Code's own list

Turn on `claudeCodePlus.hideOfficialSessionList` to take Claude Code's session list, and its icon, out of the Activity Bar, since Agent Plus lists the same conversations. The first time Agent Plus's list shows Claude Code's conversations, it asks above the list whether to. The Session history at the top of a conversation stays. Turned off, the list comes back without a reload.

Starting with Claude Code 2.1.334, the session list view no longer has a condition for being shown, so Claude Code Plus edits Claude Code's extension manifest (`package.json`) to add one that follows the setting. Reload the window once so VS Code reads the edit; only then does Agent Plus ask above its list whether to hide Claude Code's list, and you can turn the setting on or off to hide or show the list without another reload.

Claude Code's Web tab, for its cloud sessions, and the claude.ai subscription bars need a claude.ai sign-in. Agent Plus's list does not have them; Claude Code's own list does, while it is not hidden.

## Show background sessions in Claude Code's own list

By default, Claude Code Plus hides sessions started with `claude --bg` or `claude -p` and transcripts with no messages from Claude Code's own session list. Turn off `claudeCodePlus.hideBackgroundSessions` to see them there, including `claude -p` sessions that Claude Code omits even without Claude Code Plus. Claude Code's daemon sessions stay hidden either way. A `claude --bg` session still shows in the [agent map](agent-map.md) of the conversation that started it.

## A conversation run by two processes

On Linux, when Claude Code runs a conversation in more than one process at once, as after a window went away while its extension host stayed, the conversation is marked in the Supervisor panel and the session list and the supervisor is told each process's pid, start time and window. Claude Code Plus stops the old process when it is idle and its window is gone, and tells the supervisor; otherwise the Supervisor panel's Stop the old process button does it. The process that keeps the conversation is told which background commands, monitors and subagents stopped with the old one.

Once a minute, each Claude Code panel tells its extension host that the window is still open. After five minutes without another report from any panel, the host counts as having no window. A host that has never heard from any panel since it started is taken to have a window, so a process in it is never stopped without asking.

To stop one, close the conversation's tab in the window that runs it; end a process whose window is gone with `kill` and the pid the panel shows.

### Which process is the old one

Claude Code keeps a conversation's transcript in a folder for the directory it runs in. If the conversation continues from another directory, each folder has a copy. A window open on the earlier directory resumes that directory's copy, which is the older one.

When the processes run copies in different folders, Claude Code Plus compares the copies as they stood when the later process started. If the copies' newest entries were at least ten minutes apart, Claude Code Plus treats the process running the older copy as the old process, whichever started first. For a smaller gap, the panel shows no Stop the old process button, and Claude Code Plus stops neither process on its own.

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| `claudeCodePlus.sessionPinsMarginDays` | `14` | The margin, in days, before Claude Code's transcript cleanup for the conversations Claude Code Plus keeps from it |
| `claudeCodePlus.hideOfficialSessionList` | off | Takes Claude Code's own session list and its icon out of the Activity Bar |
| `claudeCodePlus.hideBackgroundSessions` | on | Leaves `claude --bg` and `claude -p` sessions and empty transcripts out of Claude Code's own session list |

## See also

- [Conversations sidebar](https://github.com/xnervwang/vscode-agent-plus/blob/main/docs/conversations.md) in Agent Plus's handbook: the session list itself and Account & usage
- [Organize conversations](https://github.com/xnervwang/vscode-agent-plus/blob/main/docs/organize-conversations.md) in Agent Plus's handbook: pins, title colors, read marks and groups
- [Archive and delete conversations](https://github.com/xnervwang/vscode-agent-plus/blob/main/docs/archive-and-delete.md) in Agent Plus's handbook: archiving, restoring and deleting
- [Editor tabs](tabs.md): the dots and the envelope that the session list rows share
- [Uninstall](uninstall.md): what stays on disk
