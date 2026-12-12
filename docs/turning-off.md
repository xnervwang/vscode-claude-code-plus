# Turning Claude Code Plus off

Turn off `claudeCodePlus.enabled` to stop most of Claude Code Plus's panel additions and their background work without reloading the window.

## Turn the additions off at once

Set `claudeCodePlus.enabled` to off, or run `Claude Code Plus: Toggle On/Off` or `Claude Code Plus: Turn Off`; `Claude Code Plus: Turn On` turns them back on.

### In the conversation panel

- Timestamps, reply figures and sub-agent tags on messages. Claude Code's own timestamps come back.
- The background tint and left edge bar of your messages, and in Claude Code's new look (`claudeCode.newLook`) the fold at `claudeCodePlus.foldedMessageLines` ([Your messages](messages.md#your-messages)); Claude Code's own fold applies instead.
- The work plan bar above the input box.
- The list of your messages on the right edge, the context meter kept on screen, and the footer buttons and chimes. A panel opened while the setting is off gets none of them, and one already open stops updating them.
- Images in replies: Claude is no longer told how to add one, and the panel does not load them.

### In the agent map, on tabs and in supervisors

- In the agent map: its coloured dots, the full text of task and command cards, `claude --bg` sessions, the dot for work still running, and the Stop buttons.
- Supervisors: the Supervisor panel, messages passed between conversations, and supervisor marks on tabs and in Agent Plus's session list.
- On tabs: the dot on a Claude Code tab's icon, and the unread envelope after its title when a turn ends out of sight.

### Notices, settings and background checks

- The notice that a command left running outside Claude Code has stopped. With `claudeCodePlus.enabled` off, Claude Code, not Agent Plus, notifies you of waits such as a permission prompt.
- `claudeCodePlus.hideOfficialSessionList`, `claudeCodePlus.reopenDroppedTabs` and `claudeCodePlus.loadRestoredTabs` have no effect, and a conversation picked in Claude Code's own session list opens in this window even when another window already shows it.
- Background checks: tracking each reply's model and effort, noticing a conversation that runs in two editor processes at once, and carrying out a conversation's request to rename itself.

## What keeps working

- The changes Claude Code Plus made to Claude Code's files, with its hooks and the script it adds to Claude Code's panel.
- The work plan plugin, and Claude Code's conversations in Agent Plus, such as in its session list.
- The text colour of your messages (`claudeCodePlus.userMessageColor`), links to other conversations in replies, the `claude --bg` and `claude -p` sessions left out of Claude Code's own session list (`claudeCodePlus.hideBackgroundSessions`), and temporary conversations started from Agent Plus.
- Claude Code updates managed by Claude Code Plus (`claudeCodePlus.manageClaudeCodeUpdates`).
- Each `claudeCodePlus.show.*` setting keeps its value. What it controls stays off until `claudeCodePlus.enabled` is on again.

## Turn off one addition

- Each chapter's Settings table names the switches for its additions; [Settings and commands](settings.md) lists them all.
- To keep text out of Claude's context, choose a token mode in Agent Plus's status bar entry: [Token costs](token-costs.md#token-modes).
- To take the patch out of Claude Code's files: [Uninstall](uninstall.md#restore-claude-codes-files-without-uninstalling).

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| `claudeCodePlus.enabled` | on | Turns on most panel additions and the background work behind them |

## See also

- [Uninstall](uninstall.md)
