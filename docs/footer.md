# The panel footer

Claude Code Plus adds buttons to Claude Code's panel footer so you can turn Focus view on and off, filter sub-agents, mute chimes and look up session information. It also keeps the context meter visible and adds a breakdown to it.

## Turn Focus view on and off

Use the Focus view button in the footer to turn Claude Code's own Focus view on and off. If you open a tool call that `Focus view` folded, the button's arrows point away from the center line, as they do when `Focus view` is off. Click the button to fold the calls you opened and keep `Focus view` on.

While Focus view is on and Claude works, the working line shows the latest tool call and how long it has run, such as `Bash running for 2m55s (since 11:11:18)`. The button shows only with a Claude Code build that has Focus view.

## Show one sub-agent

Each sub-agent's messages are tagged with its task, such as `#look up tomorrow's weather`. A filter in the footer shows only the main thread or one sub-agent.

## Mute the chimes

The machine showing the panel plays a short sound when a turn finishes, Claude needs your permission or Claude asks a question. Mute it in the footer.

No chime plays at the end of a turn started by a [scheduled prompt](agent-map.md#read-a-scheduled-prompt), periodic Claude Code check-in, outside event, another conversation's message, [supervisor's notice](supervisor-notices.md#questions-and-notices), or [handoff](supervisor-messages.md#hand-off-a-message-that-belongs-elsewhere) from a supervisor-managed conversation, because Agent Plus does not notify you either. The chime still plays if you wrote a message or answered a question card during that turn, or if a supervisor sent the message that started it for you.

## Look up session information

![The session information box](../images/shots/session-info.png)

The info button in the footer opens a box with the conversation's session information. Click a value to copy it.

| Row | What it shows |
| --- | --- |
| `Session` | The session ID |
| `Process` | Claude's process ID; "looking it up" during lookup, "none running" for no process, or "unknown" |
| `Project` | The starting directory, which stays the same even if the working directory changes |
| `Transcripts` | The folder of the conversation's transcripts under `~/.claude/projects/`, named after the starting directory with each nonalphanumeric character replaced by a hyphen |
| `On disk` | The transcript's size |
| `Token mode` | The [token mode](token-costs.md#token-modes) |
| `Paused on this build` | After a Claude Code update, any paused additions; see [When an update pauses some additions](claude-code-updates.md#when-an-update-pauses-some-additions) |

## Read the context meter

![The context meter's breakdown, two seconds after the pointer rests on the meter](../images/shots/context-meter.png)

The panel's context meter stays visible and gets an outline when 15% of the context window remains. Hover over the meter for two seconds to see context use by category, memory file and custom agent. The breakdown also shows how much context the work plan uses.

For the conversation you're viewing, the breakdown shows how many times the work plan was added. It estimates how many tokens those copies used at one token per 4 characters and shows their share of the whole context window. The figures cover the period since the last compaction, or the whole conversation if it hasn't been compacted.

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| `claudeCodePlus.show.footerPlainView` | on | Shows the Focus view button, and the latest tool call on the working line |
| `claudeCodePlus.show.subAgentTags` | on | Tags each sub-agent's messages with its task |
| `claudeCodePlus.show.footerViewFilter` | on | Shows the filter for the main thread or one sub-agent |
| `claudeCodePlus.show.chime` | on | Plays the chimes for a finished turn, a permission request and a question |
| `claudeCodePlus.show.footerMute` | on | Shows the button that silences the chimes |
| `claudeCodePlus.show.footerInfo` | on | Shows the session information button |
| `claudeCodePlus.show.contextMeter` | on | Keeps the context meter on screen; off lets Claude Code show and hide it by its own rule |

## See also

- [The agent map](agent-map.md): the Agents button and the task count in the footer
- [The list of your messages](message-list.md)
