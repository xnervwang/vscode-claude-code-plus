# Claude Code updates

You can let Claude Code Plus manage Claude Code updates so it installs only versions it can patch. If a Claude Code update changes files Claude Code Plus patches, only additions whose patches no longer apply are paused.

## Check which Claude Code builds are supported

The [README](../README.md#install) names the Claude Code builds the current Claude Code Plus release was verified against. Run `Claude Code Plus: Show Status` to see the patch status and what was patched for each installed Claude Code build. The output also shows your [token mode](token-costs.md#token-modes) and whether Claude Code Plus manages Claude Code updates.

## When an update pauses some additions

If a Claude Code update changes code that some of these additions depend on, Claude Code Plus turns just those off until Claude Code Plus is updated. The notice it shows says which ones, and the info button in the panel shows the same list on its "Paused on this build" line (see [Look up session information](footer.md#look-up-session-information)).

If no part of the patch applies to a Claude Code build, the notice says Claude Code Plus does not support that version of Claude Code yet, and all additions stay paused until you update Claude Code Plus. In either notice, select `Show Details` to open Claude Code Plus's output and see which part failed.

The notice names the paused additions as in this table:

| Name in the notice | What it covers |
| --- | --- |
| the panel's additions; the additions to Claude Code's extension host | What every other addition rests on: without the first, nothing in Claude Code's panel is patched; without the second, nothing in its extension host |
| times | [Times on messages](reply-figures.md#times-on-messages) and reply durations |
| reply figures | The context share, cost and model in [a reply's figures](reply-figures.md#read-a-replys-figures) |
| the transcript size in session information | The size line in [session information](footer.md#look-up-session-information) |
| the context meter | [The context meter](footer.md#read-the-context-meter) kept on screen |
| folding of long messages and Focus view | [Folding your messages](messages.md#your-messages) and the [Focus view button](footer.md#turn-focus-view-on-and-off) |
| the agent map | The rows Claude Code Plus adds to [the agent map](agent-map.md) |
| status dots; unread marks | [The dots and the envelope](tabs.md) on tabs |
| wait notices through Agent Plus | [Notices of waits](tabs.md#when-a-conversation-in-another-window-waits) in other windows |
| images in replies; links to other conversations | [Images in replies](reply-images.md) and [links to other conversations](conversation-links.md) |
| supervisor messages and messages from other conversations | [Messages in the panel](messages.md) and [a supervisor's messages](supervisor-messages.md) |
| Claude Code's conversations in Agent Plus's session list | [The session list](session-list.md) |
| titles without marks | Titles kept free of the crown and the envelope ([Conversation titles](titles.md)) |
| a model of its own; an effort level of its own | [Model and effort per conversation](model-and-effort.md) |
| only files attached as the open file | From Claude Code 2.1.339, keeps a tab that is not a file, such as another extension's conversation, from being attached to your message as the open file |
| the figures in Account & usage | [The figures of the conversation in front](session-list.md#read-the-figures-of-the-conversation-in-front) |
| the checks of a panel that does not load | [Panels that load slowly or stay blank](panel-loading.md) |

A yellow circle with an exclamation mark at the panel's top right means a Claude Code build changed something the patch relies on, and some panel features are not working. Hover over it to see which.

## Let Claude Code Plus manage Claude Code's updates

If you've never set `claudeCodePlus.manageClaudeCodeUpdates`, Claude Code Plus asks once at startup whether to manage Claude Code updates. The default is off. Answering yes enables the setting: VS Code skips Claude Code during automatic updates, and Claude Code Plus automatically checks for a newer version at most once every 4 hours across all VS Code windows on the machine, with an extra check after Claude Code Plus itself is updated.

For these checks and downloads, Claude Code Plus contacts only the VS Code Marketplace and makes the same kinds of requests VS Code makes when it updates extensions: a query for the newest version and a download of all or part of the package. After installing a version it can patch, Claude Code Plus asks you to reload the window. An incompatible update stays on hold at your current Claude Code version until you install a Claude Code Plus release that supports the update.

To run the check now, use `Claude Code Plus: Check for Claude Code Updates`; if `claudeCodePlus.manageClaudeCodeUpdates` is off, the command asks whether to turn it on instead. You can still update Claude Code by hand. Claude Code Plus won't roll back a manual update.

## Stop managing Claude Code's updates

Turning `claudeCodePlus.manageClaudeCodeUpdates` off leaves Claude Code at its installed version. A notification then confirms that Claude Code Plus no longer manages updates and includes a button to open Claude Code in the Extensions view. To resume VS Code's automatic updates, right-click Claude Code in the Extensions view and check `Auto Update`. Uninstalling Claude Code Plus also gives Claude Code's updates back to VS Code; see [Uninstall](uninstall.md).

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| `claudeCodePlus.manageClaudeCodeUpdates` | off | Claude Code Plus checks for and installs Claude Code updates in place of VS Code's automatic updates, and installs one only if its patches apply |

## See also

- [Known limits](known-limits.md#changes-to-claude-codes-files): what happens to Claude Code's files when you disable or remove Claude Code Plus
- [Getting started](getting-started.md#reload-after-installing-or-updating): reloading after an update of Claude Code Plus itself
