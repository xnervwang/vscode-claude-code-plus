# Uninstall

When you uninstall Claude Code Plus, it restores Claude Code's original files and returns control of Claude Code's automatic updates to VS Code. It copies your plans before it unregisters the work plan plugin.

## Uninstall Claude Code Plus

Uninstall Claude Code Plus from the `Extensions` view as you would any other extension. After you uninstall it, Claude Code Plus restores Claude Code's original files when VS Code restarts its extensions. It restores them again when VS Code runs the uninstall step to delete the extension's folder.

In a remote window, VS Code deletes the folder when the remote server next starts, which can be hours later. The first restore takes effect before then.

Claude Code Plus restores Claude Code installations in this editor's extensions folder. It also restores them in other editors' extensions folders on this machine if those folders no longer contain Claude Code Plus. It unregisters the work plan plugin from Claude Code unless another editor on this machine still runs Claude Code Plus and continues to use the plugin and its plans.

Uninstalling Claude Code Plus removes the pin it put on Claude Code, so VS Code can update Claude Code again during its automatic checks. When you uninstall Claude Code Plus in a VS Code window, the pin comes off when that window reloads, restarts its extensions or closes. After an uninstall while VS Code is not running, the pin comes off the next time VS Code starts.

VS Code keeps Claude Code at its installed version if you installed a specific version before Claude Code Plus began managing its updates or if you have since gone back to a version older than the one Claude Code Plus last installed.

## Your plans

Your plans are in `~/.claude/plugins/data/agent-work-plan-claude-code-extras/`. Here, `~/.claude` is Claude Code's configuration folder; if you set `CLAUDE_CONFIG_DIR`, use that folder instead. Claude Code deletes the plugin's data folder when the plugin is unregistered, so the uninstall step first copies your plans to `~/.claude/agent-work-plan-plans-<timestamp>/` with a `WHAT-THIS-IS.txt` note explaining what they are. Nothing reads the copied plans. You can keep or delete the folder.

If the copy fails, for example because the disk is full or you lack permission, the uninstall step leaves the plugin registered and your plans in place. If you've already uninstalled Claude Code, nothing is unregistered and your plans stay where they are.

## What stays on disk

After you uninstall Claude Code Plus, these items can remain on disk:

- Your copied plans in `~/.claude/agent-work-plan-plans-<timestamp>/`.
- The work plan plugin and its plans, if the copy failed or another editor still runs Claude Code Plus.
- Claude Code Plus's VS Code storage folder, with each conversation's saved model and effort level, recorded panel opening times, session-list pins and title colors. VS Code deletes this folder when it finishes removing the extension at its next start.
- Transcripts that Claude Code Plus protected from cleanup by moving their modification times forward. Claude Code continues to use those later times to decide when to remove the transcripts.
- Agent Plus, which stays installed with its settings and data.

Claude Code's original files return automatically, undoing the manifest edit that can hide its session list, and Claude Code's own notices and message timestamps return as well.

## Restore Claude Code's files without uninstalling

Disabling Claude Code Plus leaves its changes to Claude Code's files in place. Run `Claude Code Plus: Remove from Claude Code (restore original files)` first. The command restores Claude Code's original files and keeps Claude Code Plus installed. Reload the window when the notice asks you to finish the restore. `Claude Code Plus: Show Status` then shows "(removed)", and Claude Code Plus remembers the removal until you run `Claude Code Plus: Turn On` or `Claude Code Plus: Toggle On/Off` to patch Claude Code again.

## See also

- [Turning Claude Code Plus off](turning-off.md): turn the additions off and keep the extension
- [Uninstall](https://github.com/xnervwang/vscode-agent-plus/blob/main/docs/uninstall.md) in Agent Plus's handbook: Agent Plus stays installed until you uninstall it too
