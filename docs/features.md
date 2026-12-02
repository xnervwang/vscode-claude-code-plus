# Other features

Back to the [README](../README.md).

## In a conversation

| Feature | What it shows |
| --- | --- |
| Timestamps | Times from the transcript on every message and reply block, and `start→result` on tool calls. Claude Code's own message times are hidden while these are on. |
| Your time zone for Claude | When Claude runs on a machine in another time zone, as with Remote SSH, it is told yours, so it gives you times in your zone. |
| Images in replies | An image Claude gives by absolute path or `file://` address (PNG, JPEG, GIF, WebP or SVG, up to 8 MB) and a `data:` image are drawn in the reply, at most 640 by 480 pixels; click one drawn smaller than its own size to see it as large as the panel allows. An image at a web address stays a link. Claude is told how to give one: save it in the conversation's own folder, and download an image from the web there first. `claudeCodePlus.show.replyImages` turns both off. |
| Links to other conversations | Another conversation's name or session ID in a reply becomes a link, drawn like Claude Code's own; click it to open that conversation in the VS Code window that shows it. Inside corner brackets (「name」), a name needs at least 4 characters or at least 2 Chinese, Japanese or Korean characters. A name on its own must be at least 10 characters wide, with each Chinese, Japanese or Korean character counting as 2. These minimums keep short titles from matching ordinary words. Either the full session ID or its first 8 characters can become a link. Session IDs in file paths are skipped. Hovering over a link shows the conversation's agent, when it was last active, and any other conversation with the same name. Links can open any conversation Agent Plus lists, across all its agents, including Codex. These are the conversations running on the machine where Claude Code runs, and those the Conversations view shows in the current window. `claudeCodePlus.show.conversationLinks` turns it off. |
| Plan bar | When a Claude Code conversation has a work plan, a one-line bar appears directly above the message input box and spans its full width. From left to right, it shows a list icon and "Plan", state bubbles, a solid "to decide" segment when a question needs your answer, and an arrow; see [The plan bar](#the-plan-bar). When all rows of the plan are done, a green check and "All rows done" appear after "Plan". Click the bar to open this conversation's plan in Agent Plus's "Work plan" view. Set `claudeCodePlus.show.planBar` to `false` to hide the bar. |
| Supervisor messages | A message a [supervisor](steward.md) sent for you has a purple bar and a faint purple tint. After the message's time, the panel shows a badge with a compass and `Instruction from supervisor <title>`, and an `Open the supervisor ↗` link. Click either to open the supervisor's conversation. Sentences the supervisor marked as its own additions to what you asked for have a lighter shade. The badge uses Chinese when VS Code's display language is Chinese and English otherwise. Use `claudeCodePlus.supervisorBadgeLanguage` to keep the badge in Chinese or English. Like your own messages, it folds behind Show more when it is longer than `claudeCodePlus.foldedMessageLines` lines (8 by default). |
| Reply figures | `2m10s · ctx 33% · cost $0.42 · opus-5 high` on each reply shows turn duration, how much of the context window is in use, the conversation's cost so far, model and effort. Claude Code Plus saves the context share and cost each reply shows when the reply is complete. Both values remain visible when you reload or reopen the conversation. Replies from before you updated to a version that saves these values show neither. |
| A model of its own | A model you choose in a conversation changes that conversation only, and it comes back when you reopen the conversation's tab or reload the window. Choosing one does not change the model of any other conversation; Claude Code's `model` setting sets only the model a new conversation starts with. Typing `/model` still changes that setting. `claudeCodePlus.rememberModelPerConversation` turns this off. |
| Sub-agent tags and filters | Each sub-agent's messages are tagged with its task, such as `#look up tomorrow's weather`. A filter in the footer shows only the main thread or one sub-agent. |
| Conversation navigation | A handle at the right edge of the panel opens a list of your messages by time and first words, with the compaction points marked. Filter the list, click a row to scroll there, step with the arrows or `,` and `.`, or jump to the top or bottom. |
| Focus view button | A footer button that turns Claude Code's own Focus view on and off. If you open a tool call that Focus view folded, the button's arrows point away from the line in the middle of its icon, as they do with Focus view off, and a click folds the calls you opened again while Focus view stays on. While Focus view is on and Claude works, the working line shows the latest tool call and how long it has run, such as `Bash running for 2m55s (since 11:11:18)`. |
| Context meter | The panel's context meter stays visible and gets an outline when 15% of the window remains. Rest the pointer on it for two seconds for a breakdown by category, memory files and custom agents, with what the work plan has added to the context. |
| Chimes | A short sound when a turn finishes, permission is requested or Claude asks a question, played on the machine showing the panel. Mute it in the footer. |
| Session information | A footer button that shows the session ID, Claude's process ID, starting directory, transcript location and size, and the token mode. Click a value to copy it. |
| A title of its own | Claude renames its own conversation with the work plan plugin's `retitle` skill, which runs `retitle.py` with the title, when you ask or when its work has clearly moved on; see [A title of its own](#a-title-of-its-own). A title you gave is replaced only when you ask, and a conversation renames itself at most once a day; when either rule stops a rename, it suggests the new title in its reply. The plugin is not loaded in Interface features token mode. |
| Token mode | Agent Plus's `agentPlus.tokenMode`, set from its entry in the status bar, decides which of the work plan, the time-zone note, the conversation brief (a summary, and a status saying where the conversation stands; see [Settings](settings.md#settings)) and the detached-command notices are added to Claude's context. Each one's own setting applies only in Custom. See [What it costs in tokens](token-costs.md). |

![Times on messages and tool calls, with each reply's duration, model and effort](../images/shots/reply-figures.png)

![A chart Claude drew, shown in its reply](../images/shots/images-in-replies.png)

![The list of your messages, opened from the handle at the panel's right edge](../images/shots/navigation.png)

![The context meter's breakdown, two seconds after the pointer rests on it](../images/shots/context-meter.png)

![The session information box](../images/shots/session-info.png)

### The plan bar

The bubbles for the plan's [row states](work-plan.md#states) appear in this order: "doing", "waiting", "discussing", "to do". Each shows the state's icon from Agent Plus's "Work plan" view and its open row count. "to decide" counts only rows in this conversation's plan that have a question waiting for your answer. These rows do not count toward their state's bubble. Parked rows are not counted, and a state with no open rows has no bubble. The "to decide" segment shows a question mark and a count such as "2 to decide".

The bar's colors (names in backticks are VS Code theme colors):

| Part | Foreground | Background |
| --- | --- | --- |
| "doing" bubble | Blue (`charts.blue`) icon | A light tint of the icon color |
| "waiting" bubble | Neutral grey (`descriptionForeground`) icon | A tint of the icon color, half as strong as the others |
| "discussing" bubble | Amber (`charts.yellow`) icon | A light tint of the icon color |
| "to do" bubble | Purple (`charts.purple`) icon | A light tint of the icon color |
| "to decide" segment | Dark text, white in the light high contrast theme | Solid amber (`charts.yellow`), like the question mark on rows that need an answer in the "Work plan" view |

Rest the pointer on the bar for a moment to open a list of up to 30 rows. Over a bubble, the list shows the rows in that state. Over "to decide", it shows each waiting question with its row [number](work-plan.md#row-numbers). Elsewhere on the bar, the list shows the open rows and starts with the current row's number and full title if there is a current row. The current row is the most deeply nested "doing" row. If several share that depth, the first in plan order is current. Parked rows appear in a fainter grey (`disabledForeground`) in hover lists.

Click "to decide" to open Agent Plus's "Answer" view at the first waiting question. In a panel narrower than 400 pixels, the bubbles stay visible, "Plan" and the arrow disappear, and "to decide" shows only its question mark and number.

### A title of its own

If your conversation has no supervisor, the work plan plugin's hook reminds it to review its title the first time the hook adds the plan after a compaction and the first time a new top-level row appears when the title is due for review (at least a day since the last rename, or no rename yet). A supervisor renames the conversations it manages, so they get no reminder. The VS Code window showing the conversation checks that its transcript has the `retitle.py` command and renames it through its panel, and the script prints whether it was renamed.

A title is at most 32 characters wide, where a Chinese, Japanese or Korean character counts 2. Claude Code Plus records who gave each conversation its title beside its plan. A conversation running in a terminal or as a `claude --bg` job is refused, since its process would write the old title back.

## In the session list

| Feature | What it shows |
| --- | --- |
| Claude Code's conversations in Agent Plus's session list | Agent Plus's session list shows this folder's Claude Code conversations beside the other agents' ones, read from their transcripts, sorted by their last message. Open, rename, archive, group, pin and delete them there. The conversation open in this window has a solid stripe at the start of its row. |
| Where else a conversation is open | A conversation that a terminal, a `claude --bg` job, Claude Desktop or another Claude process has open is dimmed, with an outlined stripe. Its hover says where: the tmux or screen session or the terminal, the process and how long it has run. On Windows it names only the terminal program. A conversation open in two processes at once says so in its hover. |
| The figures of the conversation in front | Account & usage, at the top of Agent Plus's session list, has a Claude Code part with the figures Claude Code's own list shows under Session: the estimated cost, the time in API calls, the time since the conversation started and the lines changed. Only a conversation running in this window has them. |
| Kept from Claude Code's cleanup | While Agent Plus's session list is on, every conversation it has not been told to delete yet is kept from Claude Code's transcript cleanup (`cleanupPeriodDays`), by moving its files' modification time forward once they are old enough, `claudeCodePlus.sessionPinsMarginDays` days (14 by default) before the cleanup. Background runs and empty transcripts are left to the cleanup. Conversations pinned with an earlier version are kept the same way. |
| Claude Code's own list hidden | Turn on `claudeCodePlus.hideOfficialSessionList` to take Claude Code's session list, and its icon, out of the Activity Bar, since Agent Plus lists the same conversations. The first time Agent Plus's list shows Claude Code's conversations, it asks above the list whether to. The Session history at the top of a conversation stays. Turned off, the list comes back without a reload. |
| Background sessions left out | Claude Code's own list skips sessions started with `claude --bg` or `claude -p`, and empty transcripts. Turn off `claudeCodePlus.hideBackgroundSessions` to see them, including the `claude -p` sessions that Claude Code's own list leaves out. Claude Code's daemon sessions stay hidden either way. |
| Not in Agent Plus's list | Claude Code's Web tab, for its cloud sessions, and the claude.ai subscription bars need a claude.ai sign-in. Agent Plus's list does not have them; Claude Code's own list does, while it is not hidden. |

## On editor tabs

| Feature | What it shows |
| --- | --- |
| Status dots | The dot is at the top right of a Claude Code tab's logo. A solid green dot means a turn is running. When the turn has ended and only background work is still running, the dot becomes a green ring; see [Work that shows a green ring](#work-that-shows-a-green-ring). The dot is red if the conversation is waiting for you at a permission prompt or a choice. It is also red if the conversation has asked you a new question in its work plan since your last message. There is no dot when the conversation has stopped and nothing is running. The Supervisor panel shows the same dots; in Agent Plus's session list, a dialog waiting for you also gets a red dot. Claude Code itself shows no dot while a turn runs. A blue dot means it is waiting for permission. An orange one marks an unread reply. Claude Code Plus does not use blue and shows an unread reply with an envelope instead. |
| Notices of waits | Agent Plus notifies you in your current VS Code window only when a conversation outside it needs your input. The conversation may ask for permission to use a tool, ask you a question, have a plan for you to review, wait for you to choose Continue or Stop in auto mode, or, from Claude Code 2.1.333, hold a message from another session for you to review. For permission requests, the notice names the tool. Click Open to go to the conversation's own window. Claude Code normally shows its notice for that wait only in the conversation's window. While Agent Plus shows its notice, Claude Code skips its own. Claude Code shows its own notice again if either `agentPlus.notifications.enabled` or `agentPlus.notifications.waiting` is off, if VS Code is in Restricted Mode, or if your version of Agent Plus is too old to report what the conversation is waiting for. For a held message, Claude Code skips its own notice only when your version of Agent Plus names that wait. Claude Code's other notices are untouched. |
| Unread envelope | While a conversation has a reply you have not seen, its tab title ends with an envelope: ✉️. In the Supervisor panel, the envelope comes after the title and before the time, and a long title is cut short with an ellipsis before the envelope to keep it visible; Agent Plus's session list marks the conversation with an envelope of its own. In a light theme, the envelope uses its one-color text form (✉︎) because a color emoji font draws it white. The envelope disappears when the conversation is shown. It is independent of the dot: a green dot with an envelope means the conversation has replied and is still working. Claude Code Plus sets Claude Code's own unread mark if a turn ends while the conversation is off screen and background work is still running, though Claude Code itself marks a reply unread only when nothing is left running. The envelope is only drawn, so it never appears in the stored title or the rename box. |
| Tabs back after a restart | Claude Code tabs that were open when the window closed but that VS Code did not restore, as can happen after the window lost its remote connection, are opened again when it starts. Tabs you closed while connected stay closed. |
| Load background tabs | Off by default. With `claudeCodePlus.loadRestoredTabs` on, Claude Code conversations in background tabs load when the window starts, instead of when you first click them: each tab comes to the front for a moment, then the one you had in front comes back. |

### Work that shows a green ring

A conversation shows a green ring after its turn ends if it leaves work running. That includes a `claude --bg` session or `claude -p` worker it started.

#### Commands left running outside Claude Code

On Linux, Claude Code Plus also checks `/proc` for commands the conversation left running outside Claude Code. A shell or `timeout` counts as long as it outlives the command that started it, as can happen with `setsid` or `nohup`. Any other program started with `setsid` can count because it leads its own session. For example, `setsid nohup bash -c 'python3 job.py'` leaves `python3` itself as the session leader. Programs that detach without starting their own session do not count, including servers a build leaves running this way.

Such a session leader counts only if one of the conversation's commands from the half hour before it started names the program (in that example `job.py`, not `python3`), and not if the program's arguments include a subcommand that starts with `__`. These two rules leave out services a tool starts for itself and shares with other conversations.

Use the Agents button in the footer of Claude Code's panel to open the agent map. It lists each command that counts, with its PID and start time. Hover over a command to see its command line. In All features token mode, Claude Code Plus notifies the conversation that started the command when it stops, but cannot report its exit code. Custom mode sends the same notices while `claudeCodePlus.detachedEndNotices` is on.

#### Work in the conversation's own process

Claude Code runs background commands, subagents, monitors and workflows in the conversation's own process. Starting in version 2.1.326, Claude Code reports this work to the work plan plugin at the end of each turn. With the plugin loaded, this work shows the green ring on every platform. Interface features token mode skips the plugin. Without the plugin or on Claude Code versions before 2.1.326, only background commands can show the green ring. That works only on Linux, where Claude Code Plus finds them through `/proc`. Reloading the window ends the work in the conversation's process, and the ring disappears.

## Background work

| Feature | What it shows |
| --- | --- |
| Agent map layout | The map shows the conversation's own row first, under THIS CONVERSATION, then a section for each kind of work: Claude Code's subagents and background tasks, then detached commands, scheduled prompts, `claude -p` sessions and `claude --bg` sessions. Only sections with entries appear. Each has a heading that shows its count, with a thin line above it. Claude Code's own two headings get the same look, with their "click ... for details" as hover text. Every row Claude Code Plus adds is a card like Claude Code's: a dot, a title and one line under it. |
| Detached commands | On Linux, the agent map lists the commands this conversation left running outside Claude Code. This includes commands left running by a `claude -p` worker the conversation started, even after the worker ends. Each such command's card shows "by worker" followed by the first 8 characters of the worker's session ID. Each card's title shows the program and the argument that identifies what it runs. The card shows the PID, start time and how long the command has been running. Hover over it to see the full command line. The Agents button counts them, as in `1 detached`. |
| Background sessions | The agent map, opened from the Agents button in the footer, lists this conversation's `claude --bg` sessions. Each card shows the session's state under its name and uses the same dot Claude Code uses for an agent in that state. Clicking one shows what it waits for, its result, and the attach and logs commands. |
| Scheduled prompts | The agent map also lists the timers this conversation set through Claude Code's scheduled tasks, each titled by the first line of its prompt, with its schedule and last-fired time. Click a scheduled prompt's card to read the whole prompt. |
| Background commands | The footer shows a count such as `1 task` while a background build, test run or `sleep` timer runs, with the list one click away. |
| Workers | The agent map lists the `claude -p` workers this conversation started that are still running. For each worker, it shows the name, PID, start time and how long it has been running, with its session ID and state as hover text. With one worker running, the Agents button reads `1 worker`. On Linux, Claude Code Plus finds a worker even if its session ID was never printed, by reading the session record of the `claude` process under a command the conversation left running. That command is then left out of the detached commands. On other systems, a worker shows only if the command that started it printed its session ID. |
| Agents button dot | The Agents button in Claude Code's panel footer opens the agent map. Its dot is green while any background work from this conversation is running: background commands and monitors, subagents and workflows in the background, detached commands, and the `claude --bg` sessions and `claude -p` workers it started. The dot turns grey when all that work ends. A scheduled prompt alone does not turn it green. In the map, the conversation's own row has the same dot as its tab: green while a turn runs, a green ring when only background work runs, and red while the conversation waits for you. |
| Background session notices | When a `claude --bg` session this conversation started finishes, fails, is stopped, dies, or waits for an answer, the conversation is told, with the session's result, error or question, and an idle conversation starts a turn. A session the conversation stopped itself is not reported. In All features token mode, or in Custom while `claudeCodePlus.detachedEndNotices` is on. Not on native Windows: the notice goes to the conversation's inbox socket, as a supervisor's does (see [Known limits](known-limits.md#supervisor)). |

![The agent map with a detached command and a scheduled prompt](../images/shots/agent-map.png)
