# The agent map

Select `Agents` in the footer of Claude Code's panel to open the agent map and see your conversation's background work in one place. Claude Code Plus adds rows for commands left running outside Claude Code, `claude --bg` sessions, scheduled prompts and `claude -p` workers, with `Stop` buttons for sessions and workers.

![The agent map with a detached command and a scheduled prompt](../images/shots/agent-map.png)

## Open the map

The map shows the conversation's own row first, under THIS CONVERSATION, then a section for each kind of work: Claude Code's subagents and background tasks, then detached commands, scheduled prompts, `claude -p` sessions and `claude --bg` sessions.

Only sections with entries appear. Each has a heading that shows its count, with a thin line above it. Claude Code's own two headings get the same look, with their "click ... for details" as hover text. Every row Claude Code Plus adds is a card like Claude Code's: a dot, a title and one line under it.

While a background build, test run or `sleep` timer runs, the footer shows a count such as `1 task`. Click the count to see the list.

## Read the dots

The Agents button's dot is green while any background work from this conversation is running: background commands and monitors, subagents and workflows in the background, detached commands, and the `claude --bg` sessions and `claude -p` workers it started. When all that work ends, the dot turns grey, or orange if a scheduled prompt is still waiting to be delivered. In the map, the conversation's own row has the same dot as its tab: green while a turn runs, a green ring when only background work runs, and red while the conversation waits for you.

## Read a row or a dialog in full

The agent map keeps row titles on one line for the conversation, its background tasks and its subagents. Text that does not fit ends in an ellipsis. Lines in a subagent dialog's tool call list can be cut short the same way. Hover over a line that ends in an ellipsis to see the full text in a label. Click a task or subagent row to open its dialog, where the title wraps onto as many lines as it needs.

For a background shell command, Claude Code may use the first part of the description given in the Bash call that started it, followed by "...", as the name in that title. Claude Code Plus uses the whole description for the row and the dialog title. The dialog shows the command from that call in a code font above its output. If the Bash call is missing from the conversation's messages, the task's row and dialog keep Claude Code's shortened name and the dialog shows no added command above the output.

When a subagent sends its report to the conversation, Claude Code's dialog tells you to read the report in the conversation. With Claude Code Plus, the report appears in the dialog in place of those directions. In Claude Code's new look (the `claudeCode.newLook` setting), Claude Code 2.1.334 and later show the report themselves. If the report message is missing, the subagent's dialog keeps Claude Code's directions.

## See commands left running outside Claude Code

On Linux, the agent map lists the commands this conversation left running outside Claude Code. This includes commands left running by a `claude -p` worker the conversation started, even after the worker ends. Each such command's card shows "by worker" followed by the first 8 characters of the worker's session ID.

The card title shows the program and the argument that identifies what it runs. On the same card, you can see the PID, start time and how long the command has been running. Hover over the card to see the full command line. The Agents button counts them, as in `1 detached`.

Claude Code Plus finds these commands by checking `/proc`. A shell or `timeout` counts as long as it outlives the command that started it, as can happen with `setsid` or `nohup`. Any other program started with `setsid` can count because it leads its own process session. For example, `setsid nohup bash -c 'python3 job.py'` leaves `python3` itself as the session leader. Programs that detach without starting their own session do not count, including servers a build leaves running this way.

Such a session leader counts only if one of the conversation's commands from the half hour before it started names the program (in that example `job.py`, not `python3`), and not if the program's arguments include a subcommand that starts with `__`. These two rules leave out services a tool starts for itself and shares with other conversations.

## Follow or stop a background session

The agent map lists this conversation's `claude --bg` sessions. Each card shows the session's state under its name and uses the same dot Claude Code uses for an agent in that state. Clicking a card shows what the session waits for, its result, and the attach and logs commands.

While a `claude --bg` session runs, its card in the agent map shows the token count but no cost. The Claude Code CLI running the session writes the total cost to the session's transcript as it exits, and the card then shows that cost in dollars.

A session that is still running or waiting has a Stop button below its card, which stops it without asking first. Claude Code Plus runs `claude stop` using the `claude` program in Claude Code's VS Code extension. The `claude stop` command keeps the session's conversation. The card shows the session as stopped the next time the agent map refreshes.

## Read a scheduled prompt

The agent map also lists the timers this conversation set through Claude Code's scheduled tasks, each titled by the first line of its prompt, with its schedule and last-fired time. Click a scheduled prompt's card to read the whole prompt. The card's dot is orange while Claude Code will still deliver the prompt. The dot turns grey when the conversation that set the prompt has ended and no other Claude Code session running in the folder where that conversation set the prompt can deliver it. Hover over a card with a grey dot to see why.

## Follow or stop a worker

The agent map lists the `claude -p` workers this conversation started that are still running. For each worker, it shows the name, PID, start time and how long it has been running, with its session ID and state as hover text. With one worker running, the Agents button reads `1 worker`.

On Linux, Claude Code Plus finds a worker even if its session ID was never printed, by reading the session record of the `claude` process under a command the conversation left running. That command is then left out of the detached commands. On other systems, a worker shows only if the command that started it printed its session ID.

Clicking Stop below a worker's card sends SIGTERM to the worker without a confirmation prompt. When the worker leads a process group, as one started with `setsid` does, the signal goes to the whole group. The commands in that group end with it. Before sending SIGTERM, Claude Code Plus checks that the worker's session record still names it and gives the start time of the process that now has its PID, so a process that took over the PID is never signalled.

## Work that shows a green ring

A conversation shows a green ring after its turn ends if it leaves work running. That includes a `claude --bg` session or `claude -p` worker it started, and on Linux the [commands it left running outside Claude Code](#see-commands-left-running-outside-claude-code).

Claude Code runs background commands, subagents, monitors and workflows in the conversation's own process. Starting in version 2.1.326, Claude Code reports this work to the work plan plugin at the end of each turn. With the plugin loaded, this work shows the green ring on every platform. Interface features [token mode](token-costs.md#token-modes) skips the plugin.

If the plugin is not loaded or your Claude Code version is older than 2.1.326, the green ring can appear only for background commands among the work running in the conversation's own process. That works only on Linux, where Claude Code Plus finds them through `/proc`. Reloading the window ends the work in the conversation's process, and the ring disappears.

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| `claudeCodePlus.show.backgroundSessions` | on | Lists the conversation's `claude --bg` sessions and running `claude -p` workers in the agent map |
| `claudeCodePlus.show.detachedCommands` | on | Lists the commands the conversation left running outside Claude Code, and counts them on the Agents button (Linux only) |

## Limits

- On native Windows the start time of a worker's process cannot be read, and Stop does nothing.

## See also

- [Notices when background work ends](background-notices.md)
- [Editor tabs](tabs.md#read-the-dot-on-a-tab): the dots on tabs
