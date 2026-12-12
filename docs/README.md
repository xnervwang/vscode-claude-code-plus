# Claude Code Plus handbook

What Claude Code Plus adds to Anthropic's Claude Code extension for VS Code, one chapter per feature.

## Start here

- [Getting started](getting-started.md): what you need, installing, the first reload and the first conversation

## Features

- [Work plan in Claude Code](work-plan.md): how Claude gets its plan each turn, the plan bar and where the plan is kept
- [Times and reply figures](reply-figures.md): times on messages and tool calls, and each reply's duration, context share, cost, model and effort
- [Messages in the panel](messages.md): your own messages, messages from other conversations, and scheduled wake-ups
- [Images in replies](reply-images.md): images Claude gives by file path or as `data:` images, drawn in the reply
- [Links to other conversations](conversation-links.md): other conversations' names and session IDs in replies, as links
- [Model and effort per conversation](model-and-effort.md): a model or effort level picked in one conversation leaves the others alone
- [The panel footer](footer.md): Focus view, the sub-agent filter, chimes, session information and the context meter
- [The list of your messages](message-list.md): the handle at the panel's right edge
- [Conversation titles](titles.md): how a conversation renames itself
- [Editor tabs](tabs.md): dots, the unread envelope, notices of waits and tabs reopened after a restart
- [Claude Code conversations in the session list](session-list.md): where else a conversation is open, its cost figures, and keeping it from Claude Code's cleanup
- [The agent map](agent-map.md): background tasks, detached commands, `claude --bg` sessions, scheduled prompts and workers
- [Notices when background work ends](background-notices.md): the notice a conversation gets when a `claude --bg` session or a detached command ends
- [Supervisor](supervisor.md): a conversation that manages others for you
- [Messages through a supervisor](supervisor-messages.md): sending messages, handoffs and suggested answers
- [What you can ask a supervisor to do](supervisor-requests.md): rename, close, open, archive and move conversations
- [What a supervisor is told](supervisor-notices.md): the notices about the conversations it manages
- [Codex and OpenCode Agent Plus conversations](supervisor-other-agents.md): managing Codex and OpenCode Agent Plus conversations, and one of them as supervisor
- [Claude Code updates](claude-code-updates.md): supported builds, paused additions and managed updates
- [Panels that load slowly or stay blank](panel-loading.md): rebuilt panels and recorded opening times
- [Turning Claude Code Plus off](turning-off.md): what turning it off stops and what keeps working

## Reference

- [Settings and commands](settings.md): every setting and command, with the chapter that explains it
- [Token costs](token-costs.md): what each feature adds to Claude's context
- [Known limits](known-limits.md): limits that cross features: systems, changes to Claude Code's files and remote connections
- [Uninstall](uninstall.md): removing Claude Code Plus, and the plans it copies out first
- [FAQ](faq.md): short answers to common questions

## Shared with Codex Plus and OpenCode Agent Plus

These features are written up once, in Agent Plus's handbook:

- [Work plan](https://github.com/xnervwang/vscode-agent-plus#readme): the Work plan view, rows and states, questions and the Answer view
- [Conversations](https://github.com/xnervwang/vscode-agent-plus#readme): the Conversations sidebar, Account & usage, temporary conversations, briefs, Recently closed, archive and delete
- [Notifications](https://github.com/xnervwang/vscode-agent-plus#readme): status bar counts and notifications
- [Messages](https://github.com/xnervwang/vscode-agent-plus#readme): messages between conversations
- [Token mode](https://github.com/xnervwang/vscode-agent-plus#readme): which features may add text to the agent's context
