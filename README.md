# Claude Code Plus

Claude Code Plus extends Anthropic's Claude Code extension for VS Code with a work plan that helps Claude track unfinished work when you switch topics or compaction summarizes older turns.

![The work plan view beside the Claude Code panel](images/work-plan.png)

## Install

Requires Anthropic's Claude Code extension, Agent Plus and VS Code 1.96 or later. The work plan also needs Python 3.7 or later. On Windows without Python, the extension offers to download it from python.org (11 MB).

Search for **Claude Code Plus** in the Extensions view, or run
`code --install-extension xnervwang.claude-code-plus`. Anthropic's Claude Code extension and
Agent Plus install as dependencies.

If you have Work Plan for Claude Code (`xnervwang.claude-code-extras`), update it to its last version, which installs Claude Code Plus (`xnervwang.claude-code-plus`); you can then uninstall the old extension. While an earlier version of the old extension is installed, Claude Code Plus does nothing except show a warning when you run a command, because both extensions would patch the same Claude Code files. If you uninstall an earlier version of the old extension, VS Code runs its uninstall step on the next start: it copies plans to `~/.claude/agent-work-plan-plans-<time>/`, then unregisters the plugin. Within half a minute, Claude Code Plus registers the plugin again and copies the plans back. On its first start, Claude Code Plus copies `claudeCodeWorkPlan.*` and `claudeCodeExtras.*` settings to `claudeCodePlus.*`, except those kept in a remote machine's own settings file, which you rename by hand. Once no earlier version of the old extension is installed, Claude Code Plus copies whichever files that record your [session-list pins and title text colors](docs/features.md#in-the-session-list) are missing from its own storage folder at each start, using the copies in the old extension's storage folder. Install Claude Code Plus before uninstalling the old extension, since VS Code deletes that storage when it finishes removing the old extension at its next start.

The extension works by editing files inside the installed Claude Code extension. After a first
install, reload the VS Code window once, when Claude Code Plus asks. After an update of Claude
Code Plus, a notice names the installed version. Select Reload Window in the notice to switch from
the earlier version to the one just installed. Claude Code Plus then asks for one more reload only
if the new version patches Claude Code's files differently from the earlier version.
Run `Claude Code Plus: Show Status` for the patch status. In a Remote SSH window, install on the
remote.

Verified against Claude Code 2.1.328, 2.1.329, 2.1.330, 2.1.331, 2.1.332, 2.1.333, 2.1.334, 2.1.335, 2.1.336, 2.1.337, 2.1.339, 2.1.340, 2.1.341, 2.1.345 and 2.1.346.

If a Claude Code update changes code that some of these additions depend on, Claude Code Plus turns just those off until it is updated. The notice it shows says which ones, and the info button in the panel shows the same list.

If you've never set `claudeCodePlus.manageClaudeCodeUpdates`, Claude Code Plus asks once at startup whether to manage Claude Code updates. The default is off. Answering yes enables the setting: VS Code skips Claude Code during automatic updates, and Claude Code Plus automatically checks for a newer version at most once every 4 hours across all VS Code windows on the machine, with an extra check after Claude Code Plus itself is updated. For these checks and downloads, Claude Code Plus contacts only the VS Code Marketplace and makes the same kinds of requests VS Code makes when it updates extensions: a query for the newest version and a download of all or part of the package. Claude Code Plus installs a newer version only if the patches apply, then asks you to reload the window. If the patches don't apply, Claude Code stays at its installed version until you install a Claude Code Plus release that supports the update. To run the check now, use `Claude Code Plus: Check for Claude Code Updates`. You can still update Claude Code by hand. Claude Code Plus won't roll back a manual update.

Turning `claudeCodePlus.manageClaudeCodeUpdates` off leaves Claude Code at its installed version. A notification says that Claude Code Plus no longer manages Claude Code's updates and has a button that shows Claude Code in the Extensions view. To resume VS Code's automatic updates, right-click Claude Code in the Extensions view and check `Auto Update`.

Uninstalling Claude Code Plus removes the pin it put on Claude Code, so VS Code can update Claude Code again during its automatic checks. If you uninstall Claude Code Plus in a VS Code window, this happens when that window reloads, restarts its extensions or closes; if you uninstall it while VS Code is not running, this happens the next time VS Code starts. VS Code keeps Claude Code at its installed version if you installed a specific version before Claude Code Plus began managing its updates or if you have since gone back to a version older than the one Claude Code Plus last installed.

## Features

### Work plan

Each turn, Claude gets the open rows, those not done or dropped, from the conversation's separate plan file. The rows, one for each piece of work, are numbered 1, 2, 2.1 and so on. You can refer to several rows in one message by number, as in `2.1: not now`.

In the VS Code panel, Agent Plus's Conversations tab lists running Claude Code conversations and stopped ones with open plan rows. When a plan row needs your answer, its question appears under the conversation. What you type in the adjacent Answer view is sent to the conversation that asked the question, as a message from you. [More about the work plan](docs/work-plan.md).

![The work plan view with rows in each state, three levels deep](images/shots/work-plan.png)

### In a conversation

| Feature | What it does |
| --- | --- |
| [Timestamps](docs/features.md#in-a-conversation) | A transcript time appears on each message you send, on each message a [supervisor](#supervisor) sends for you, on each reply block, and on each sub-agent report. It also appears on messages that arrive from other conversations through the Agent Plus extension or Claude Code's SendMessage tool, and on messages sub-agents send with that tool. Tool calls show `start→result`. Claude Code's own message times are hidden while transcript times are on. |
| [Your time zone for Claude](docs/features.md#in-a-conversation) | If Claude runs on a machine in another time zone, as with Remote SSH, the extension tells Claude to use your time zone for times in its replies. |
| [Images in replies](docs/features.md#in-a-conversation) | Replies show `data:` images inline, along with images Claude gives by absolute path or `file://` address; an image at a web address stays a link. Click a scaled-down image to enlarge it as far as the panel allows. |
| [Links to other conversations](docs/features.md#in-a-conversation) | A reply links the name or session ID of any other conversation Agent Plus lists, including a Codex conversation. Hover to see its agent and when it was last active, or click to open it in the VS Code window that shows it. |
| [Plan bar](docs/features.md#in-a-conversation) | If a conversation has a work plan, the bar just above the input box counts open rows in four states: doing, waiting, discussing, and to do. Each state with rows to count gets a bubble, which excludes [parked](docs/work-plan.md#states) rows and rows with a question for you; the bar's solid amber part shows how many questions need your answer. Click the bar to open the plan in Agent Plus's Work plan view, or click the question count to answer. If a [supervisor](#supervisor) leads the conversation, that supervisor's name appears at the bar's right end; click the name to bring the supervisor's conversation to the front. Rest the pointer on the bar to open the hover list. With Agent Plus 1.21.0 or later, if a waiting row lists what it waits for, click the link beneath its title to open the row it waits for in Agent Plus's Work plan view or bring the conversation it waits for to the front. |
| [Reply figures](docs/features.md#in-a-conversation) | Each reply shows the duration, model and effort for that turn. When available, the same line includes the share of the context window in use and the cost of the conversation so far, as in `2m10s · ctx 33% · cost $0.42 · opus-5 high`. The panel calculates and updates these two values only for the newest reply. Claude Code Plus 1.12.0 or later saves those values, so they remain visible even if you reload or reopen the conversation. If Claude Code does not report the size of the context window, the panel estimates that size but saves only the cost. Older replies with no saved values, such as those that finished before you updated to 1.12.0 or later, in a terminal, in a background `claude --bg` job or with the tab closed, show only the turn's duration, model and effort. |
| [A model of its own](docs/features.md#in-a-conversation) | When you choose a model in the model picker, your choice applies only to the current conversation. It stays selected when you reopen the tab, reload the window, or restart VS Code. |
| [An effort level of its own](docs/features.md#in-a-conversation) | When you choose an effort level, your choice applies only to the current conversation, and the others keep theirs. It stays selected when you reopen the tab, reload the window, or restart VS Code, even when it is Max. |
| [Sub-agent tags and filters](docs/features.md#in-a-conversation) | Each sub-agent's messages carry its task as a tag, such as `#look up tomorrow's weather`. You can use the footer filter to show only the main thread or a single sub-agent. |
| [Conversation navigation](docs/features.md#in-a-conversation) | A handle on the panel's right edge opens a list of your messages by time and first words, with compaction points marked. Click a row to scroll to that message. |
| [Focus view button](docs/features.md#in-a-conversation) | You can turn Claude Code's Focus view on or off with a footer button, which also folds up any tool calls you opened. During a turn in Focus view, the working line shows the latest tool call and how long it has run. |
| [Context meter](docs/features.md#in-a-conversation) | The panel's context meter stays visible and gains an outline when 15% of the context window remains. Hover for two seconds to see how much context the work plan adds and how context use breaks down by category, by memory file and by custom agent. |
| [Chimes](docs/features.md#in-a-conversation) | A short sound plays on the computer where you view the panel when a turn ends or Claude asks for permission or an answer. Some turns end silently, such as one a [scheduled prompt](#background-work) started, unless you join in by writing a message or answering a question card. You can mute the sound in the footer. |
| [Session information](docs/features.md#in-a-conversation) | A footer button shows the session ID, Claude's process ID, the starting directory, the transcript's location and size, and the [token mode](docs/token-costs.md#token-modes). Click a value to copy it. |
| [A title of its own](docs/features.md#in-a-conversation) | Claude renames its conversation when you ask or when its work has moved on, with the work plan plugin's `retitle.py`; the window showing the conversation sets the new title, and a title you gave stays until you ask. Not in Interface features token mode, which skips the plugin. |
| [Token mode](docs/token-costs.md#token-modes) | You choose a token mode from Agent Plus's status bar entry: Interface features, Essential features, All features (the default) or Custom. Your choice decides which of the work plan, the time-zone note, the conversation brief (its summary and where it stands) and the notices sent when a [detached command](#background-work) stops go into Claude's context. |

![Times on messages and tool calls, with each reply's duration, model and effort](images/shots/reply-figures.png)

![A chart Claude drew, shown in its reply](images/shots/images-in-replies.png)

![The list of your messages, opened from the handle at the panel's right edge](images/shots/navigation.png)

![The context meter's breakdown, two seconds after the pointer rests on it](images/shots/context-meter.png)

![The session information box](images/shots/session-info.png)

### In the session list

| Feature | What it does |
| --- | --- |
| [Agent Plus's session list](docs/features.md#in-the-session-list) | Agent Plus's session list in the side bar shows the Claude Code conversations of the folder open in this window alongside conversations from other agents; you can open, rename, archive, group, pin and delete Claude Code conversations there. |
| [Where else a conversation is open](docs/features.md#in-the-session-list) | If a conversation is open in a terminal, a `claude --bg` job or Claude Desktop, its row is dimmed; hover over the row to see where it is open. |
| [The figures of the conversation in front](docs/features.md#in-the-session-list) | Account & usage, at the top of Agent Plus's session list, shows estimated cost, API time, time since the conversation started and lines changed for the Claude Code conversation in this window's active editor tab or sidebar. |
| [Kept from Claude Code's cleanup](docs/features.md#in-the-session-list) | With Agent Plus 1.9.0 or later, this extension stops Claude Code's automatic transcript cleanup from deleting any conversation that Agent Plus's session list will keep for more than the next `claudeCodePlus.sessionPinsMarginDays` days (14 by default). The list deletes a conversation only if it is archived and `agentPlus.sessions.deleteArchived` is on. The wait is 90 days by default (`agentPlus.sessions.deleteAfterDays`), counted from the archive time or the last message, whichever is later. Empty transcripts and sessions started with `claude --bg` or `claude -p` are left to the cleanup. |
| [Claude Code's own list hidden](docs/features.md#in-the-session-list) | Turn on `claudeCodePlus.hideOfficialSessionList` to take Claude Code's own session list out of the Activity Bar. |
| [Background sessions left out](docs/features.md#in-the-session-list) | Claude Code's own list skips sessions started with `claude --bg` or `claude -p` (see [Background work](#background-work)), and empty transcripts. |
| [Not in Agent Plus's list](docs/features.md#in-the-session-list) | Claude Code's Web tab and the claude.ai subscription bars, which need a claude.ai sign-in, are only in Claude Code's own list. |


### On editor tabs

| Feature | What it does |
| --- | --- |
| [Status dots](docs/features.md#on-editor-tabs) | A dot at the top right of a Claude Code tab's logo is solid green while a turn runs, a green ring when only [background work](#background-work) is running, and red when the conversation waits for you. Session list rows and the [Supervisor panel](#supervisor) show the same dots. |
| [Notices of waits](docs/features.md#on-editor-tabs) | Agent Plus notifies you in your current VS Code window when a conversation outside it needs you to approve or deny a tool permission request, answer a question, choose Continue or Stop in auto mode, or review either a plan from plan mode or a message from another session. Click Open to go to that conversation's window. |
| [Unread envelope](docs/features.md#on-editor-tabs) | When a conversation has a reply you have not seen, an envelope (✉️) appears at the end of its tab title and after its title in both the Supervisor panel and Agent Plus's session list. The envelope disappears when the conversation is shown. |
| [Tabs back after a restart](docs/features.md#on-editor-tabs) | When the window starts, Claude Code Plus reopens Claude Code tabs that were open when it closed but that VS Code did not restore, as can happen after a lost remote connection. If a conversation is still running in another Claude Code process, Claude Code Plus reopens the tab only if that process stops within ten minutes of startup. Tabs you closed while connected stay closed. |
| [Load background tabs](docs/features.md#on-editor-tabs) | Turn on `claudeCodePlus.loadRestoredTabs` to load Claude Code conversations in background tabs when the window starts. By default, they load when you first click them. |

### Background work

| Feature | What it does |
| --- | --- |
| [Agent map](docs/features.md#background-work) | The Agents button in the footer of Claude Code's panel opens the agent map. The conversation's row comes first, followed by sections for Claude Code's subagents and background tasks, then detached commands, scheduled prompts, `claude -p` sessions and `claude --bg` sessions. |
| [Detached commands](docs/features.md#background-work) | On Linux, the agent map shows each command the conversation left running outside Claude Code, with its PID, start time and how long it has been running. Hover over a command to see its full command line. |
| [Background sessions](docs/features.md#background-work) | The agent map shows each of the conversation's `claude --bg` sessions and its state. Click a session to see what it waits for and its result, along with the commands to attach to it and read its logs. While a session is running or waiting for permission, you can click Stop below its card in the agent map. |
| [Scheduled prompts](docs/features.md#background-work) | The agent map lists timers the conversation set through Claude Code's scheduled tasks, with the first line of each prompt as its title, its schedule and the time it last fired. Click a timer to see the full prompt. |
| [Background commands](docs/features.md#background-work) | While a background build, test run or `sleep` timer runs, the footer shows a count such as `1 task`. Click the count to see the list. |
| [Workers](docs/features.md#background-work) | The agent map shows the `claude -p` workers the conversation started that are still running, with each worker's name, PID, start time and how long it has been running. Clicking Stop below a worker's card in the agent map ends the worker and the commands it runs. |
| [Agents button dot](docs/features.md#background-work) | A green dot on the Agents button means background work from this conversation is running, and an orange one means only a scheduled prompt is waiting to be delivered. The dot turns grey when neither is left. |
| [Background session notices](docs/features.md#background-work) | The conversation gets a result or error when a `claude --bg` session it started finishes, fails, is stopped or dies. If the session is waiting for an answer, the conversation gets its question. An idle conversation starts a turn when the notice arrives. |

![The agent map with a detached command and a scheduled prompt](images/shots/agent-map.png)

### Supervisor

Tick other Claude Code, Codex or OpenCode Agent Plus conversations in the Supervisor panel to make the current Claude Code conversation their supervisor. When a managed conversation needs you, the supervisor gets a notification and relays that conversation's questions to you word for word. The supervisor also gets a notification if a managed conversation [stops](docs/steward.md#when-a-turn-ends) after a turn that the supervisor started by sending it a message, or while an open row in the supervisor's own work plan has that conversation's title or session id in it. A Codex or OpenCode Agent Plus conversation can be the supervisor too: choose it under Supervisor at the top of the panel, then tick the conversations it should manage.

Start a message to the supervisor with `@` and a conversation's name, or ask it to message that conversation. Claude Code Plus sends the message the supervisor writes to the conversation. There, the message has a badge with the supervisor's name and a link to the supervisor's conversation. For a Codex or OpenCode Agent Plus conversation, Claude Code Plus passes the message to Agent Plus, which sends it to the conversation.

A conversation can have several supervisors. From a supervisor's own conversation, you can ask it to start or stop managing another conversation. You can also ask it to create another supervisor and move conversations to it, or to move them to an existing Claude Code conversation. The supervisor handles the move and passes the rows of its own work plan about those conversations to the new supervisor; you do not need to type in the new supervisor's conversation or change the Supervisor panel. A supervisor can also [move a conversation to another supervisor on its own](docs/steward.md#moving-conversations-to-another-supervisor), but only one that the supervisor's "New conversations" switch added, and only until you tick, untick or move it or choose its lead.

A supervisor can also archive conversations it manages in Agent Plus's session list when you ask it to, up to 50 per command. As when you click Archive on a row, the conversation leaves its group and is unpinned, but you can still open it, run it, or unarchive it from the list. By design, only you can delete a conversation, by hand in Agent Plus's session list; no agent, including a supervisor, can delete one. [More about the supervisor](docs/steward.md).

## What it costs in tokens

Claude Code Plus adds text such as the work plan and reminders to what Claude Code sends the model; drawing the interface sends nothing to the model. For each addition, you can check [when Claude Code Plus sends it, how large it can be and which setting turns it off](docs/token-costs.md).

## Settings and commands

Run `Claude Code Plus: Settings` to open all of this extension's settings. Use [Settings and commands](docs/settings.md) to find the work plan settings, learn how to turn off each addition or look up an extension command.

## Known limits

[Known limits](docs/known-limits.md) covers the work plan, the supervisor and how Claude Code Plus patches Claude Code's files. It also covers what happens when a window loses its remote connection.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for the layout, checks, and verified-build records.

## License

BSD 3-Clause.
