# Settings and commands

Back to the [README](../README.md).

## Settings

Open `Claude Code Plus: Settings` for all 40 settings. Most take effect without a reload. Installing or upgrading the patch needs one.

**Work plan settings**

| Setting | Default | What it does |
| --- | --- | --- |
| `claudeCodePlus.workPlan` | on | Turns the work plan on or off in Custom. When off, Claude is told nothing about plans and cannot write one. |
| `claudeCodePlus.workPlanOfferMinTurns` | 3 | Messages you must have sent before a conversation without a plan is offered one. |
| `claudeCodePlus.workPlanOfferMinToolCalls` | 25 | Tool calls one turn must make before that offer. |
| `claudeCodePlus.workPlanQuietWhenReplyMatches` | empty | A regular expression tested on the latest reply. If it matches, the prompts before and after compaction are not sent. Use it for conversations that relay another model's replies word for word. When empty, it never matches. |
| `claudeCodePlus.conversationBrief` | on | In Custom, each conversation is asked to keep a brief: a summary, and where it stands now. Clicking the conversation in Agent Plus's Conversations panel then shows the brief instead of going to the conversation. |

**To turn off**

| What | How |
| --- | --- |
| Most additions to Claude Code's panel, and the background work behind them | Set `claudeCodePlus.enabled` to off. [What it stops and what keeps going](#what-claudecodeplusenabled-turns-off) is listed below the table. Many additions also have their own `claudeCodePlus.show.*` setting, and the rows below give a few other switches. |
| Everything added to Claude's context | Choose Interface features in Agent Plus's token mode entry in the status bar. |
| Your time zone in Claude's context | Choose a token mode without it, or in Custom set `claudeCodePlus.tellClaudeYourTimeZone` to off. |
| Work plan plugin, its skill descriptions included | Run `Claude Code Plus: Stop Loading the Work Plan Plugin`. |
| Reopening Claude Code tabs VS Code did not restore | Set `claudeCodePlus.reopenDroppedTabs` to off. |
| Each conversation's own model | Set `claudeCodePlus.rememberModelPerConversation` to off. Then, when you choose a model in any conversation, new and reopened conversations use it. |
| Each conversation's own effort level | Set `claudeCodePlus.rememberEffortPerConversation` to off. Then, when you choose an effort level in any conversation, Claude Code saves it as the default for that model, and every other conversation follows it, even one that is running. |
| Patch and restore Claude Code's files | Run `Claude Code Plus: Remove from Claude Code (restore original files)`, or uninstall. |
| Managed Claude Code updates | Set `claudeCodePlus.manageClaudeCodeUpdates` to off. VS Code does not update Claude Code automatically until you right-click it in the Extensions view and check Auto Update. |

Message appearance: `claudeCodePlus.userMessageColor` and `claudeCodePlus.userMessageEdge`. Use `claudeCodePlus.supervisorBadgeLanguage` (`auto`, `chinese` or `english`) to choose the badge language for messages a supervisor sends on your behalf. `claudeCodePlus.foldedMessageLines` (2 to 50, default 8) sets how many lines of your own message, or of one a supervisor sent for you, the panel shows before it folds the rest behind Show more; a message no longer than that is shown whole.

### What `claudeCodePlus.enabled` turns off

Turning it off takes effect at once, without a reload. It stops these, each described in [Features](features.md):

- Timestamps, reply figures and sub-agent tags on messages. Claude Code's own timestamps come back.
- The background tint and left edge bar of your messages, and in Claude Code's new look (`claudeCode.newLook`) the fold at `claudeCodePlus.foldedMessageLines`; Claude Code's own fold applies instead.
- The work plan bar above the input box.
- The list of your messages on the right edge, the context meter kept on screen, and the footer buttons and chimes. A panel opened while it is off gets none of them, and one already open stops updating them.
- In the agent map: its coloured dots, the full text of task and command cards, `claude --bg` sessions, the dot for work still running, and the Stop buttons.
- Images in replies: Claude is no longer told how to add one, and the panel does not load them.
- Supervisors: the Supervisor panel, messages passed between conversations, and supervisor marks on tabs and in Agent Plus's session list.
- On tabs: the dot on a Claude Code tab's icon, and the unread envelope after its title when a turn ends out of sight.
- The notice that a command left running outside Claude Code has stopped. With `claudeCodePlus.enabled` off, Claude Code, not Agent Plus, tells you of waits such as a permission prompt.
- `claudeCodePlus.hideOfficialSessionList`, `claudeCodePlus.reopenDroppedTabs` and `claudeCodePlus.loadRestoredTabs` have no effect, and a conversation picked in Claude Code's own session list opens here even when another window already shows it.
- Background checks: tracking each reply's model and effort, noticing a conversation that runs in two editor processes at once, and carrying out a conversation's request to rename itself.

These keep working with it off:

- The patch in Claude Code's files, with its hooks and the script it adds to Claude Code's panel.
- The work plan plugin, and Claude Code's conversations in Agent Plus, such as in its session list.
- The text colour of your messages (`claudeCodePlus.userMessageColor`), links to other conversations in replies, the `claude --bg` and `claude -p` sessions left out of Claude Code's own session list (`claudeCodePlus.hideBackgroundSessions`), and temporary conversations started from Agent Plus.
- Managed Claude Code updates.
- Each `claudeCodePlus.show.*` setting keeps its value. What it controls in the first list stays off until `claudeCodePlus.enabled` is on again.

## Commands

| Command | What it does |
| --- | --- |
| `Claude Code Plus: Install the Work Plan Plugin for Claude Code` | Register the plugin again. |
| `Claude Code Plus: Stop Loading the Work Plan Plugin` | Remove the plugin from Claude Code's settings. |
| `Claude Code Plus: Settings` | Open this extension's settings. |
| `Claude Code Plus: Toggle On/Off` | Switch `claudeCodePlus.enabled`; see [what it turns off](#what-claudecodeplusenabled-turns-off). |
| `Claude Code Plus: Turn On` | Set it on. |
| `Claude Code Plus: Turn Off` | Set it off. |
| `Claude Code Plus: Remove from Claude Code (restore original files)` | Restore Claude Code's files. |
| `Claude Code Plus: Show Status` | Show patch status and what was patched. |
| `Claude Code Plus: Check for Claude Code Updates` | Check the Marketplace for a newer Claude Code and install it if the patches apply. If `claudeCodePlus.manageClaudeCodeUpdates` is off, ask whether to turn it on instead. |
| `Claude Code Plus: Show How Long Opening a Panel Took` | Show recorded panel-opening times. |
