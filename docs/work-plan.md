# Work plan in Claude Code

Claude Code Plus registers a work plan plugin with Claude Code so Claude can track unfinished work in each conversation when you switch topics or compaction summarizes older turns. The plugin gives Claude the plan, and you see a plan bar in Claude Code's panel. For details on rows, states and the `Work plan` view, see Agent Plus's [Work plan](https://github.com/xnervwang/vscode-agent-plus/blob/main/docs/work-plan.md) chapter; for the `Answer` view, its [Conversations panel](https://github.com/xnervwang/vscode-agent-plus/blob/main/docs/conversations-panel.md) chapter.

![The work plan view with rows in each state, three levels deep](../images/shots/work-plan.png)

## Start a plan

Claude starts a plan when you bring up work it should track, or when you ask for one. If a conversation runs long without a plan, Claude gets a one-time suggestion to start one, after you have sent at least 3 messages and a turn has made at least 25 tool calls ([Settings](#settings) changes both numbers).

## How Claude gets the plan

The extension registers a Claude Code plugin whose hooks hand the plan to Claude on each turn and around compactions. Its `maintain` skill holds the rules Claude follows to keep the plan up to date. Each session loads descriptions of five skills: `maintain`, `supervisor`, `messages`, `retitle` and `skill-search`. The descriptions use about 390 tokens together, except in `Interface features` [token mode](token-costs.md#token-modes), which skips the plugin.

| Hook | What it does |
| --- | --- |
| `UserPromptSubmit` | Puts the plan's open rows in front of Claude. The first message and the first after each compaction get the whole block, with what the states mean and the commands for changing and adding rows. Later messages get a short head, or one line when no row has changed; what was shown last is kept in `<session ID>.injected`. Says nothing without a plan. |
| | A `doing` row says how long it has been `doing`; a row that asks you something says who it waits on and the question; other rows show their title only. A finished row stays when a row under it is open. A line names the `waiting` rows that do not say who they wait on. A 40-row limit never drops a top-level row; nested rows, newest first, fill what is left of it. |
| | While `claudeCodePlus.conversationBrief` is on, also shows the conversation's brief and how long ago each part was written. Cuts the whole text, including the brief, to fit within 6,000 characters. A closing line gives the number of open rows left out. |
| `PostToolBatch` | Once per turn, reminds Claude to mark the row it is working on if no row is `doing` and the main thread has made at least three tool calls or changed at least two things besides the plan. Also checks context size. |
| `PostToolBatch` and `Stop` | Read context size from the transcript. At 170k, 180k or 195k tokens in a 200K window, or 960k, 970k or 995k in a 1M window, ask Claude to write the exact next step, what not to do and anything you said that is written nowhere else into every `doing` row. Repeat at the end of each turn while context stays above the mark and the plan has not been written. The marks move down when `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE` lowers the compaction line. |
| `Stop` | At the end of a turn that changed at least two things without touching the plan, says so once for a plan in that state. If the turn leaves rows `doing`, asks once to move each on: to `done`, to `waiting` with who it waits on, or to stay `doing` with a note on what is still running. It asks once for a given set of rows. If the reply that ends the turn seems to ask the user something and the turn recorded no question, it asks for the question to go on a row. |
| | Without a plan, says once that it could keep one after you have sent at least 3 messages and a turn made at least 25 tool calls. While `claudeCodePlus.conversationBrief` is on, asks once per turn for the brief's status after a turn that did work, and for its summary when there is none, after a top-level row was added, removed or closed, and after a compaction. |
| `SessionStart` after compaction | Tells Claude that context is at its smallest, gives the plan file's path and asks it to read the file before anything else, and says where the rows moved to `closed/<session ID>.json` are when there are any. If the plan has no open rows, the message reports only that fact and that the context was just compacted. Writes the time to `<session ID>.compacted`, so the next message gets the whole plan and the summary is asked for again. |
| `UserPromptSubmit`, and `SessionStart` after compaction | When the time zone the panel reported differs from this machine's, tells Claude the user's zone, its offset and the time there, and that `date`, file times and log lines here are in the machine's zone. Said on a conversation's first message and after every compaction, then again only when either side's date turns over, the offset changes, or the context has grown by 100k tokens since; what was said last is kept in `<session ID>.tz`. Says nothing when the zones agree or `claudeCodePlus.tellClaudeYourTimeZone` is off. |
| `PreToolUse` on file writes and edits | Refuses a write to a plan file when a row's description exceeds what the work plan view shows: 12 lines or 900 characters. Also refuses a question with more than one question mark. |

`claudeCodePlus.workPlanQuietWhenReplyMatches` silences only the compaction prompts: the context-size hook and the two `SessionStart` hooks. [Token costs](token-costs.md) gives the size of each of these texts.

## The plan bar

When a Claude Code conversation has a work plan, a one-line bar appears directly above the message input box and spans its full width. The bar starts with a list icon and "Plan", followed by state bubbles. A solid "to decide" segment follows if a question needs your answer. A supervisor label appears before the arrow at the right end if the conversation is a supervisor or has one or more supervisors. When all rows of the plan are done, a green check and "All rows done" appear after "Plan".

Click the bar to open this conversation's plan in Agent Plus's "Work plan" view. Click "to decide" to open Agent Plus's "Answer" view at the first waiting question. In a panel narrower than 400 pixels, the bubbles stay visible, "Plan" and the arrow disappear, and "to decide" shows only its question mark and number.

Agent Plus's [Plan bar](https://github.com/xnervwang/vscode-agent-plus/blob/main/docs/plan-bar.md) chapter describes the bubbles, the list that opens when you rest the pointer on the bar, and the links under waiting rows. The supervisor label is in [Supervisor](supervisor.md#the-supervisor-label-on-the-plan-bar).

## Where the plan lives

Each conversation has one JSON plan file under `~/.claude/plugins/data/agent-work-plan-claude-code-extras/`, named by session ID. Its moved rows can be in `closed/<session ID>.json`. Claude writes the file through a small command shipped with the plugin. You can edit the plan file by hand too.

The hooks also keep small files beside each plan, named `<session ID>` with an extension. For example, `<session ID>.injected` records what the plan looked like when it was last put in front of Claude. `client-time-zone.json` beside the plans holds the time zone a panel last reported; row times use the time zone in which the Claude Code panel runs.

Deleting an archived conversation from the session list deletes its plan, its `closed/` file, and its hook files. At most once a day, cleanup deletes those files if the conversation transcript no longer exists and the files have not been written for a week.

## Turn the plan off

How you turn off the plan determines whether Claude Code still loads the plugin's skill descriptions.

In Agent Plus's `Interface features` token mode, Claude Code skips the plugin. Switching modes loads it again unless you stopped loading it with the command below. See [Token costs](token-costs.md#token-modes).

In `Custom` token mode, turn off `claudeCodePlus.workPlan` to disable plan instructions and block plan file writes. The plugin stays registered, so its skill descriptions still load in each session.

Run `Claude Code Plus: Stop Loading the Work Plan Plugin` and confirm to remove the plugin from Claude Code's settings. Conversations you start after a window reload no longer load its skill descriptions. Your plans stay in place.

Run `Claude Code Plus: Install the Work Plan Plugin for Claude Code` to register the plugin with Claude Code again.

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| `claudeCodePlus.workPlan` | on | In Custom token mode, turns the work plan on or off. When off, Claude is told nothing about plans and cannot write one |
| `claudeCodePlus.conversationBrief` | on | In Custom token mode, asks each conversation to keep a brief: a summary, and where it stands now. Clicking the conversation in Agent Plus's Conversations panel then shows the brief instead of going to the conversation |
| `claudeCodePlus.workPlanOfferMinTurns` | `3` | Messages you must have sent before a conversation without a plan is offered one |
| `claudeCodePlus.workPlanOfferMinToolCalls` | `25` | Tool calls one turn must make before that offer |
| `claudeCodePlus.workPlanQuietWhenReplyMatches` | empty | A regular expression tested on the latest reply. If it matches, the prompts before and after compaction are not sent. Use it for conversations that relay another model's replies word for word. When empty, it never matches |
| `claudeCodePlus.show.planBar` | on | Shows the plan bar above the input box |

## Limits

- The work plan needs Python 3.7 or later; see [Getting started](getting-started.md#what-you-need).
- A plan goes with its conversation's transcript ([Where the plan lives](#where-the-plan-lives)), and Claude Code deletes transcripts `cleanupPeriodDays` days after last modification (default 30), and Claude Code Plus keeps some conversations from it ([Keep conversations from Claude Code's cleanup](session-list.md#keep-conversations-from-claude-codes-cleanup)).
- Uninstalling Claude Code Plus unregisters the plugin, which deletes its data directory and the plans in it; see [Uninstall](uninstall.md) for the copy it makes first.

## See also

- [Work plan](https://github.com/xnervwang/vscode-agent-plus/blob/main/docs/work-plan.md) in Agent Plus's handbook: rows, states and the Work plan view
- [Plan bar](https://github.com/xnervwang/vscode-agent-plus/blob/main/docs/plan-bar.md) in Agent Plus's handbook: the bubbles, the list on hover and the links under waiting rows
- [Conversations panel](https://github.com/xnervwang/vscode-agent-plus/blob/main/docs/conversations-panel.md) in Agent Plus's handbook: questions in the plan and the Answer view
- [Token costs](token-costs.md): what the plan adds to each message
- [Supervisor](supervisor.md)
