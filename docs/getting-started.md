# Getting started

Claude Code Plus needs Claude Code installed because it edits files inside the Claude Code extension.

## What you need

- VS Code 1.96 or later.
- A Claude Code build this release supports; see [Claude Code updates](claude-code-updates.md#check-which-claude-code-builds-are-supported).
- Anthropic's Claude Code extension and Agent Plus. Both install as dependencies of Claude Code Plus.
- Python 3.7 or later for the [work plan](work-plan.md). On Windows without Python, Claude Code Plus offers to download it from python.org (11 MB).
- Linux, macOS or Windows. A few features work only on Linux or not on native Windows; [Known limits](known-limits.md#systems) lists them.
- In a Remote SSH window, install Claude Code Plus on the remote.

## Install

Search for **Claude Code Plus** in the Extensions view, or run `code --install-extension xnervwang.claude-code-plus`. It is on the [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=xnervwang.claude-code-plus) and on [Open VSX](https://open-vsx.org/extension/xnervwang/claude-code-plus).

## Reload after installing or updating

When you first install Claude Code Plus, reload the VS Code window once when prompted. On updates, the notice shows the installed version. Select `Reload Window` to start using it. Claude Code Plus asks you to reload once more only if the update changes how it patches Claude Code's files.

Run `Claude Code Plus: Show Status` for the patch status, and `Claude Code Plus: Settings` to open all of this extension's settings.

## Your first conversation

After the reload, open a Claude Code conversation as usual:

- Each message and reply block shows a time, and each reply ends with its duration, context share, cost, model and effort. See [Times and reply figures](reply-figures.md).
- The footer of Claude Code's panel has more buttons ([The panel footer](footer.md)), and its `Agents` button opens [the agent map](agent-map.md).
- Use the handle on the panel's right edge to open [The list of your messages](message-list.md).
- When Claude starts a work plan, a plan bar appears above the input box, and Agent Plus's `Work plan` view in the side bar shows the plan's rows. See [Work plan in Claude Code](work-plan.md).
- [Agent Plus's session list](session-list.md) in the side bar lists the Claude Code conversations of the folder open in this window.
- Open the [Supervisor](supervisor.md) panel at the bottom of the window, beside `Problems`, `Output` and `Terminal`.

## Coming from Work Plan for Claude Code

If you have Work Plan for Claude Code (`xnervwang.claude-code-extras`), update it to its last version, which installs Claude Code Plus (`xnervwang.claude-code-plus`); you can then uninstall the old extension. While an earlier version of the old extension is installed, Claude Code Plus does nothing except show a warning when you run a command, because both extensions would patch the same Claude Code files.

If you uninstall an earlier version of the old extension, VS Code runs the old extension's uninstall step on the next start; that step copies plans to `~/.claude/agent-work-plan-plans-<time>/`, then unregisters the work plan plugin. Within half a minute, Claude Code Plus registers the plugin again and copies the plans back.

On its first start, Claude Code Plus copies `claudeCodeWorkPlan.*` and `claudeCodeExtras.*` settings to `claudeCodePlus.*`, except those kept in a remote machine's own settings file, whose settings you rename by hand.

Once no earlier version of the old extension is installed, Claude Code Plus checks its own storage folder at each start for the files that hold your session-list pins and title text colors. It copies any missing files from the old extension's storage folder. Install Claude Code Plus before uninstalling the old extension, since VS Code deletes that storage when it finishes removing the old extension at its next start.

## See also

- [Contents](README.md): every chapter of this handbook
- [Claude Code updates](claude-code-updates.md): which Claude Code builds are supported, and managed updates
- [Turning Claude Code Plus off](turning-off.md)
