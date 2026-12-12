# Conversation titles

Claude renames its conversation when you ask or when its work changes.

## How a conversation renames itself

Claude uses the work plan plugin's `retitle` skill to rename its conversation. The skill runs `retitle.py` with the new title. Without a request from you, Claude keeps any title you gave the conversation and renames the conversation at most once a day. If either rule prevents a rename, Claude suggests the new title in its reply.

If your conversation has no supervisor, the work plan plugin's hook reminds it to review its title the first time the hook adds the plan after a compaction. Once a review is due, the first new top-level row also triggers a reminder. A review is due if the conversation has never been renamed or at least a day has passed since its last rename. A supervisor renames the conversations it manages, so they get no reminder (see [What you can ask a supervisor to do](supervisor-requests.md#rename-close-and-open-conversations)).

The VS Code window showing the conversation checks for the `retitle.py` command in the conversation's transcript. If the command is present, the window renames the conversation through the Claude Code panel. The script prints whether the conversation was renamed. Claude Code Plus records who gave each conversation its title beside its plan.

## Limits

- A title is at most 32 characters wide, where a Chinese, Japanese or Korean character counts 2.
- A conversation running in a terminal or as a `claude --bg` job is refused, since its process would write the old title back.
- The plugin is not loaded in Interface features [token mode](token-costs.md#token-modes), so conversations do not rename themselves in that mode.

## See also

- [Work plan in Claude Code](work-plan.md): the plugin that carries the `retitle` skill
