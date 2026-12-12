# FAQ

### Why does Claude Code Plus ask me to reload the window?

Claude Code Plus edits files in the installed Claude Code extension, and VS Code loads the edited files when you reload the window. After you first install Claude Code Plus, reload once when prompted. After a Claude Code Plus update, select `Reload Window` in the notice to switch to the installed version named there. Claude Code Plus asks for one more reload only if the new version patches Claude Code's files differently from the earlier version. See [Reload after installing or updating](getting-started.md#reload-after-installing-or-updating).

### A notice says some additions are paused. What does that mean?

Claude Code Plus pauses only the additions that depend on code changed by a Claude Code update. They stay paused until a release of Claude Code Plus supports that update. The rest works as usual. Select the info button in the footer of Claude Code's panel to see the affected additions on the "Paused on this build" line. See [When an update pauses some additions](claude-code-updates.md#when-an-update-pauses-some-additions).

### How do I keep Claude Code Plus from adding text to Claude's context?

Open Agent Plus's token mode entry in the status bar and choose `Interface features`. In this mode, Claude Code skips the work plan plugin, so Claude Code Plus adds no text to the context. What Claude Code Plus draws in VS Code sends nothing to the model. To turn the work plan, the time-zone note, the conversation brief and the detached-command notices on or off one by one, choose `Custom` as described in [Token modes](token-costs.md#token-modes).

### How do I turn Claude Code Plus off without uninstalling it?

Turn off `claudeCodePlus.enabled` or run `Claude Code Plus: Toggle On/Off`. The change takes effect immediately, but the patch in Claude Code's files and the work plan plugin stay in place. To remove the patch too, run `Claude Code Plus: Remove from Claude Code (restore original files)`. See [Turning Claude Code Plus off](turning-off.md).

### Why did picking a model or effort level not change my other conversations?

Each conversation keeps its own model and effort level and restores both when you reopen it. To apply your model choice to other conversations as Claude Code does without Claude Code Plus, turn off `claudeCodePlus.rememberModelPerConversation`. For effort level, turn off `claudeCodePlus.rememberEffortPerConversation`. See [Model and effort per conversation](model-and-effort.md).

### A Claude Code tab stays blank. What can I do?

If the panel's script fails to arrive, Claude Code Plus rebuilds the panel up to twice. The script can fail to arrive while you have windows open on two different remote machines. If panels in editor tabs stay blank in every window after you run version 1.0.8 or earlier of [the old extension](getting-started.md#coming-from-work-plan-for-claude-code), quit VS Code and delete the `CacheStorage` folders under `WebStorage` in VS Code's data folder. See [Panels that load slowly or stay blank](panel-loading.md).

### Why did a message from another conversation land in my input box instead of being sent?

Claude Code Plus holds the message if the receiving conversation bypasses permission prompts, if Claude Code Plus cannot read that conversation's permission mode, or if Claude Code's `crossSessionInbound` setting is `hold`. It puts the held message in your input box only if the box is empty and leaves it there for you to send or delete. See [When a message is held or refused](messages.md#when-a-message-is-held-or-refused).

### Will uninstalling delete my plans?

No. Unregistering the work plan plugin makes Claude Code delete the plugin's data folder, so Claude Code Plus first copies your plans from that folder to `~/.claude/agent-work-plan-plans-<timestamp>/`. If the copy fails, Claude Code Plus leaves the plugin registered and your plans stay in their original folder. See [Your plans](uninstall.md#your-plans).

### Why doesn't VS Code update Claude Code automatically any more?

If you accepted Claude Code Plus's offer to manage Claude Code updates, VS Code skips Claude Code during automatic updates. Claude Code Plus installs a newer Claude Code once its patches apply. To restore VS Code's automatic updates, turn off `claudeCodePlus.manageClaudeCodeUpdates`, then right-click Claude Code in the Extensions view and check `Auto Update`. See [Claude Code updates](claude-code-updates.md#stop-managing-claude-codes-updates).

### Can a supervisor delete my conversations?

No agent, including a supervisor, can delete a conversation. Only you can delete one, by hand, in Agent Plus's session list. If you ask in the supervisor's conversation, it can archive up to 50 conversations it manages in one command. You can unarchive them from the session list as described in [Archive conversations](supervisor-requests.md#archive-conversations).

### Why is a conversation dimmed in the session list?

A terminal, a `claude --bg` job, Claude Desktop, or another Claude process has the conversation open. Hover over its row to see where it's open and how long the process has been running. [The session list](session-list.md#see-where-else-a-conversation-is-open) has more.

### Why do some features work only on Linux?

Claude Code Plus reads `/proc` to find commands left running outside Claude Code and to find some other processes. Only Linux has `/proc`. See [Systems](known-limits.md#systems).
