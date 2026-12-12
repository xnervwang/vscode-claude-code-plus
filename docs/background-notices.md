# Notices when background work ends

When background work ends, Claude Code Plus sends the result back to the conversation that started it so Claude can pick it up. If the conversation is idle, the notice starts a turn; Claude Code does not wake the conversation on its own.

## When a background session ends

Claude Code Plus notifies the conversation that started a `claude --bg` session if the session finishes, fails, is stopped, dies or waits for an answer. The notice includes the session's result, error or question. A session the conversation stopped itself is not reported.

## When a command left running outside Claude Code stops

On Linux, when a command the conversation left running outside Claude Code (see [the agent map](agent-map.md#see-commands-left-running-outside-claude-code)) is no longer running, Claude Code Plus notifies the conversation that started it, but cannot report its exit code.

## When work stops with another process

On Linux, Claude Code Plus can stop a conversation's idle editor process when another process runs the same conversation. See [A conversation run by two processes](session-list.md#a-conversation-run-by-two-processes). If background work was running in the process it stopped, Claude Code Plus sends one notice to the process that keeps the conversation. The notice names the background commands, monitors and subagents that stopped with the idle process.

## When these notices are sent

Claude Code Plus sends these notices when you use Agent Plus's `All features` token mode, or when you use `Custom` with `claudeCodePlus.detachedEndNotices` on. It sends none in `Interface features` or `Essential features`. See [Token costs](token-costs.md#token-modes). Sessions that change close together share one notice, and commands that stop close together share one notice. Each notice stays in the conversation's context like any other message.

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| `claudeCodePlus.detachedEndNotices` | on | Sends the three notices on this page; used only while Agent Plus's token mode is Custom |

## Limits

- On native Windows, Claude Code Plus sends no notice when a background session ends: such a notice goes to the conversation's inbox socket, which on native Windows needs a token that only the conversation's own session holds (see [What a supervisor is told](supervisor-notices.md#limits)).

## See also

- [Token costs](token-costs.md#added-now-and-then): the size of each notice
- [The agent map](agent-map.md)
