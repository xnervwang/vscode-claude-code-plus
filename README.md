# Claude Code Plus

Claude Code Plus extends Anthropic's Claude Code extension for VS Code with a work plan for each conversation so Claude can track unfinished work when you switch topics or compaction summarizes older turns.

![The work plan view beside the Claude Code panel](images/shots/overview.png)

## Install

- Requirements: VS Code 1.96 or later, and Python 3.7 or later for the work plan.
- Install Claude Code Plus from the [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=xnervwang.claude-code-plus) or [Open VSX](https://open-vsx.org/extension/xnervwang/claude-code-plus), or run `code --install-extension xnervwang.claude-code-plus`.
- Anthropic's Claude Code extension and Agent Plus install with it as dependencies.
- In a Remote SSH window, install Claude Code Plus on the remote.
- After the first install, reload the window once when Claude Code Plus asks.
- See [Getting started](docs/getting-started.md) for the remaining steps.

Verified against Claude Code 2.1.328, 2.1.329, 2.1.330, 2.1.331, 2.1.332, 2.1.333, 2.1.334, 2.1.335, 2.1.336, 2.1.337, 2.1.339, 2.1.340, 2.1.341, 2.1.345 and 2.1.346.

## Handbook

- [Getting started](docs/getting-started.md): what you need, installing, the first reload and the first conversation
- [Work plan in Claude Code](docs/work-plan.md): how Claude gets its plan each turn, the plan bar and where the plan is kept
- [Times and reply figures](docs/reply-figures.md): times on messages and tool calls, and each reply's duration, context share, cost, model and effort
- [Messages in the panel](docs/messages.md): your own messages, messages from other conversations, and scheduled wake-ups
- [Images in replies](docs/reply-images.md): images Claude gives by file path or as `data:` images, drawn in the reply
- [Links to other conversations](docs/conversation-links.md): other conversations' names and session IDs in replies, as links
- [Model and effort per conversation](docs/model-and-effort.md): a model or effort level picked in one conversation leaves the others alone
- [The panel footer](docs/footer.md): Focus view, the sub-agent filter, chimes, session information and the context meter
- [The list of your messages](docs/message-list.md): the handle at the panel's right edge
- [Conversation titles](docs/titles.md): how a conversation renames itself
- [Editor tabs](docs/tabs.md): dots, the unread envelope, notices of waits and tabs reopened after a restart
- [Claude Code conversations in the session list](docs/session-list.md): where else a conversation is open, its cost figures, and keeping it from Claude Code's cleanup
- [The agent map](docs/agent-map.md): background tasks, detached commands, `claude --bg` sessions, scheduled prompts and workers
- [Notices when background work ends](docs/background-notices.md): the notice a conversation gets when a `claude --bg` session or a detached command ends
- [Supervisor](docs/supervisor.md): a conversation that manages others for you
- [Messages through a supervisor](docs/supervisor-messages.md): sending messages, handoffs and suggested answers
- [What you can ask a supervisor to do](docs/supervisor-requests.md): rename, close, open, archive and move conversations, and change their model
- [What a supervisor is told](docs/supervisor-notices.md): the notices about the conversations it manages
- [Codex and OpenCode Agent Plus conversations](docs/supervisor-other-agents.md): managing Codex and OpenCode Agent Plus conversations, and one of them as supervisor
- [Claude Code updates](docs/claude-code-updates.md): supported builds, paused additions and managed updates
- [Panels that load slowly or stay blank](docs/panel-loading.md): rebuilt panels and recorded opening times
- [Turning Claude Code Plus off](docs/turning-off.md): what turning it off stops and what keeps working
- [Settings and commands](docs/settings.md): every setting and command, with the chapter that explains it
- [Token costs](docs/token-costs.md): what each feature adds to Claude's context
- [Known limits](docs/known-limits.md): limits that cross features: systems, changes to Claude Code's files and remote connections
- [Uninstall](docs/uninstall.md): removing Claude Code Plus, and the plans it copies out first
- [FAQ](docs/faq.md): short answers to common questions

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for the layout, checks, and verified-build records.

## License

BSD 3-Clause.
