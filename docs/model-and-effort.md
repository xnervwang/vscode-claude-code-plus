# Model and effort per conversation

When you choose a model or effort level in one conversation, your other conversations keep their settings.

## Choose a model for one conversation

A model you choose in the model picker comes back when you reopen the tab or reload the window. Claude Code's `model` setting provides the default for new conversations, and typing `/model` still changes that setting.

With `claudeCodePlus.rememberModelPerConversation` on, Claude Code Plus saves the displayed model the first time you view a conversation that has no saved model. The picker leaves `model` in `~/.claude/settings.json` unchanged. With the setting off, your choice applies to every conversation you start or reopen afterward, as in Claude Code alone.

## Choose an effort level for one conversation

An effort level you choose comes back when you reopen the tab or reload the window, Max included. New conversations start with the level Claude Code has saved for the model.

Choose from the effort menu or click `Effort` to cycle through supported levels: `Low`, `Medium`, `High`, `Extra high` or `Max`. Your choice applies only to this conversation. It doesn't change the effort levels saved in `~/.claude/settings.json`. With `claudeCodePlus.rememberEffortPerConversation` on, Claude Code Plus remembers the displayed level when you first view a conversation without a saved level.

With the setting off, Claude Code saves your choice as the model default in `~/.claude/settings.json`, as it does without Claude Code Plus. All Claude processes use that default from their next request, including running conversations. Claude Code doesn't save `Max` there, so a conversation set to `Max` reopens at a lower level.

## Settings

Changing either of the two settings below takes effect without a reload, for your next choice and for the next conversation a panel shows.

| Setting | Default | What it does |
| --- | --- | --- |
| `claudeCodePlus.rememberModelPerConversation` | on | Keeps each conversation's own model |
| `claudeCodePlus.rememberEffortPerConversation` | on | Keeps each conversation's own effort level |

## Limits

- While `CLAUDE_CODE_EFFORT_LEVEL` is set in VS Code's environment, in Claude Code's `claudeCode.environmentVariables` VS Code setting or in the `env` field of Claude Code's settings file, it fixes the level of every conversation, and Claude Code Plus neither sets nor remembers a level.

## See also

- [Times and reply figures](reply-figures.md#read-a-replys-figures): the model and effort shown on each reply
- [What you can ask a supervisor to do](supervisor-requests.md#change-a-conversations-model): a supervisor changing a conversation's model when you ask
