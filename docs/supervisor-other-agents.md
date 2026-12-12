# Codex and OpenCode Agent Plus conversations

Your supervisor can manage conversations in OpenCode Agent Plus as well as Codex conversations through Codex Plus. Either kind of conversation can also be a supervisor, and Agent Plus carries the conversation lists, messages and requests between the extensions.

## OpenCode Agent Plus conversations

The panel lists OpenCode Agent Plus conversations only when both OpenCode Agent Plus and Agent Plus 1.5.0 or later are running in the VS Code window that shows the supervisor. Agent Plus in that window supplies the list and the location of each conversation's work plan, and passes messages. When you click a conversation's name in the panel, Agent Plus brings it to the front in the window where it's open.

The supervisor can rename it when you ask, through Agent Plus. With Agent Plus 1.22.0 or later a Claude Code supervisor can also close, reopen or archive it, just like a Claude Code conversation, though closing needs an OpenCode Agent Plus release that supports it.

### Messages and notices

As with a Claude Code conversation, you can ask the supervisor to send a message to a managed OpenCode Agent Plus conversation. Claude Code Plus passes it to Agent Plus, which delivers it to OpenCode Agent Plus in the window where the conversation is open. It appears there as your own message. If the conversation is waiting for you to approve a tool or answer a question, the supervisor tells you the conversation won't accept the message, so respond in that conversation's window.

When the conversation starts waiting for you or stops, the supervisor gets a notice under the same conditions as for a Claude Code conversation. The notice names the tool that needs your approval or tells the supervisor that you have a question to answer. The supervisor can read the conversation's work plan, its latest reply and your latest messages in that conversation. OpenCode Agent Plus writes the reply and messages to a file beside the plan at the end of each turn.

On each turn of a conversation managed by a supervisor, OpenCode Agent Plus adds a note naming the [lead supervisor](supervisor.md#which-supervisor-leads). If all of the conversation's supervisors only observe it, the note says "No supervisor watches this conversation now; put questions for the user in your plan." The note requires Agent Plus 1.6.0 or later and an OpenCode Agent Plus release later than 1.0.0. With those versions, the conversation puts its questions for you in its work plan, and it can hand the supervisor a message it thinks belongs elsewhere while the conversation is open in a VS Code window.

## Codex conversations

To see Codex conversations in the Supervisor panel, you need both Codex Plus and Agent Plus running in the supervisor's VS Code window. Agent Plus supplies the list and each conversation's work plan location, and passes messages. The Codex group follows the Claude Code conversations. Click a name to bring that conversation to the front through Agent Plus in the window where it's open.

When you ask the supervisor to send a message to a managed Codex conversation, Claude Code Plus sends it through Agent Plus to Codex Plus in that conversation's window. It appears there as your own message. The conversation must be open in a tab or in the Codex sidebar to receive it.

The supervisor gets a notice when a Codex conversation pauses for your input or stops running (see [What a supervisor is told](supervisor-notices.md)). The supervisor can read the work plan and the latest reply. At the end of each turn, Codex Plus writes the reply and your latest messages in that conversation to a file beside the plan.

When you request a new name for a Codex conversation, the supervisor renames it through Agent Plus. With Agent Plus 1.22.0 or later a Claude Code supervisor can reopen and archive one too; closing also needs a Codex Plus release that supports it.

## A Codex or OpenCode Agent Plus conversation as supervisor

Under "Supervisor" at the top of the Supervisor panel, choose the Codex or OpenCode Agent Plus conversation you want as supervisor, then tick the Claude Code, Codex or OpenCode Agent Plus conversations it should manage. The panel shows "Supervisor" when Codex Plus or OpenCode Agent Plus offers a conversation as supervisor or you've already selected one. Each extension decides which conversations to offer. When an offered conversation is in front, the panel prompts you to choose it.

"Supervisor" lists offered conversations, Claude Code conversations open in VS Code and existing supervisors. It excludes conversations another supervisor manages.

### What you can ask it to do

The supervisor works through tools its own agent gives it: `supervise_list`, `supervise_peek`, `supervise_relay`, `supervise_manage`, `supervise_take_lead` and `supervise_hand_over`. You can ask the supervisor to send a message on your behalf to a conversation it leads. The message appears there as yours. You can also ask it to rename a conversation it leads. With your agreement, the supervisor can take the lead of a conversation it only observes. It can also hand the lead of a conversation to another supervisor, with a short note for the conversation.

In the supervisor conversation, you can ask it to tick or untick conversations or switch "All, including new ones" or "New conversations" on or off. You can change the list this way only if the supervisor's agent reports that your latest message in the supervisor conversation is less than 30 minutes old. A window running an older Claude Code Plus release leaves the list of who manages whom unchanged.

Only a Claude Code supervisor can open a new conversation, resume a stored one, close a tab, archive conversations, move conversations off its list to another supervisor or suggest a draft answer. Claude Code Plus immediately refuses these requests from other supervisors and explains why.

### Requests and notices

Only the window showing the supervisor carries out its requests. Before acting, Claude Code Plus checks that the request came from the supervisor conversation. Agent Plus asks the supervisor's own agent to confirm.

Claude Code Plus refuses unconfirmed requests. If the supervisor conversation isn't open in any VS Code window, Claude Code Plus tells the supervisor that its agent can't confirm the request. With an older Agent Plus release that can't confirm requests, the supervisor gets a message saying you need to update Agent Plus. Agent Plus can deliver a message to a Claude Code conversation in another window, but only that conversation's window can rename it.

While the supervisor is open in VS Code, Agent Plus delivers notices telling it to use `supervise_peek` only when it needs the latest reply and to reply with a single dash if nothing needs your attention. Messages it sends to a managed conversation look like a Claude Code supervisor's messages (see [How a supervisor's message looks](supervisor-messages.md#how-a-supervisors-message-looks)). The first line names it by its key, `codex:<thread id>` or `opencode-plus:<session id>`. Choose "Open the supervisor" to open it in its own agent.

## Limits

Without both OpenCode Agent Plus and Agent Plus 1.5.0 or later in the window that shows the supervisor, the Supervisor panel lists no OpenCode Agent Plus conversations and includes any ticked ones in the count beside the button for unticking those not open in any window.

The status of OpenCode Agent Plus conversations comes from files that Agent Plus shares between windows. Each message you send the supervisor comes with a list of the conversations it manages. In that list, two kinds of conversation both show "idle, or not open in any window": one whose turn has ended and whose reply you have read, and one not open in any window.

The Supervisor panel's "New conversations" switch, which has a supervisor manage the conversations that start after it is turned on, cannot tell when an OpenCode Agent Plus conversation started. Such a conversation counts as new if the panel did not list it when you turned the switch on, even if it is an older conversation you open again later.

The list of who manages whom can include OpenCode Agent Plus conversations, but Claude Code Plus 1.5.0 and earlier do not keep those entries. If that leaves a supervisor with no conversations to manage, it drops off the list unless it is set to All. Tick the OpenCode Agent Plus conversations again in a window that runs a later version.

## See also

- [Supervisor](supervisor.md)
- [What you can ask a supervisor to do](supervisor-requests.md)
