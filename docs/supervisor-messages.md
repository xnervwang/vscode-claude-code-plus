# Messages through a supervisor

When you send a message through a supervisor, it writes your message for the conversation it manages, and the panel marks the message as the supervisor's. A managed conversation can pass the supervisor a message that belongs elsewhere, and the supervisor can draft an answer for you to send.

## Send a message to a conversation

When you message the supervisor, it also receives a status update for every conversation it manages. When an update of Claude Code Plus changes the supervisor skill (the instructions a supervisor follows), the next such message also tells a supervisor that is already running to load the skill again.

Start your message with `@` and a conversation's name, or tell the supervisor what to say to a conversation it manages. The supervisor writes the message in its own words. The Claude Code panel sends the supervisor's message directly to the conversation without changing any draft you've typed in its input box. [Limits](#limits) says when the message is typed into the input box instead.

While the conversation is in a turn, Claude Code queues the supervisor's message just as it would one you type, and Claude reads it at its next step. It counts as your own message, including when it approves a plan or a change.

In the supervisor's replies, conversation names and session IDs link to the conversation in whatever window has it; see [Links to other conversations](conversation-links.md).

### When a message cannot go through at once

If another supervisor sent that conversation a message in the last 30 minutes, from a window running Claude Code Plus 1.6.0 or later, Claude Code Plus skips the first attempt to send the new message and shows the supervisor the earlier message, which supervisor sent it, and how long ago. The supervisor asks you before sending a conflicting message. Otherwise, it sends the message directly.

A supervisor's plain message to a managed conversation goes through the Claude Code panel showing it; if the panel does not answer in time, for example while your Mac's screen is off, Claude Code Plus keeps the message. When a panel responds again, a VS Code window showing the conversation retries the message unchanged at most once a minute. Retries stop if the conversation already has the message or the supervisor no longer manages or leads the conversation.

A newer message from the same supervisor to the same conversation replaces the unsent message. If a message stays unsent for 30 minutes, Claude Code Plus drops it and notifies the supervisor once.

A conversation that is waiting for your approval or answer refuses the message; see [When a message is held or refused](messages.md#when-a-message-is-held-or-refused).

## How a supervisor's message looks

In the receiving conversation, Claude reads the first line, which names the supervisor by title and session ID, but the Claude Code panel hides it. The panel gives the message a faint purple tint and a purple bar down its left edge; sentences the supervisor added itself, marked with `(the supervisor's arrangement)` or `(what the supervisor found)`, have a lighter purple shade.

Next to the message's time, the panel shows a badge with a compass and `Instruction from supervisor <title>` beside an `Open the supervisor ↗` link to the supervisor's conversation. Click the badge or the link to open the supervisor's conversation; Codex and OpenCode Agent Plus supervisors open in their own extensions. In a narrow panel, the badge shows the compass and `<title>` alone, and the link is hidden.

With [`claudeCodePlus.supervisorBadgeLanguage`](supervisor.md#settings) at its default of `auto`, the badge and link use English unless VS Code's display language is Chinese. Like your own messages, a message from a supervisor longer than `claudeCodePlus.foldedMessageLines` lines (8 by default) folds behind Show more (see [Your messages](messages.md#your-messages)).

## Hand off a message that belongs elsewhere

When a managed conversation hands the supervisor a message that does not belong there, the supervisor first checks your own words in that conversation. It passes them to the right conversation or to a new one, then tells you where the message went. Only one supervisor receives the handoff, and the conversation can choose which of its supervisors gets it. Without a named recipient, the handoff goes to the supervisor whose message started the current turn or, if no such message started it, to whichever of the conversation's supervisors you last typed to.

## Let the supervisor draft an answer

When a row in a managed conversation's work plan is waiting for your answer, the supervisor can draft it in Agent Plus's Answer view if you've already told it what you want. Only the conversation's lead supervisor can do this.

In the supervisor's VS Code window, Agent Plus's Answer view switches to the question or shows it when you open the view. A line above the draft names the supervisor who suggested it until you edit the draft. Review or edit it, then click Send. Your answer arrives just as if you'd typed it, without the supervisor's name.

If you've typed an answer there or cleared a suggestion, the box stays as you left it. The supervisor gets the same reply in either case: no answer was drafted. It also gets that reply if your version of Agent Plus is too old to accept suggestions.

If the question is answered elsewhere, reworded, or no longer waiting, the line naming the supervisor goes away, and so does the draft unless you edited it. A suggested answer is useful when the conversation's permission classifier has blocked an approval the supervisor passed on, because only your own answer on that row counts. Suggestions also work with OpenCode Agent Plus conversations.

## Limits

- If no VS Code window shows the conversation, the supervisor first opens it.
- If a Claude Code update changes how the panel sends messages, Claude Code Plus falls back to typing the message into the input box and pressing `Enter`. If the box already contains text, the message is not sent and the supervisor is told why. Messages starting with `/` are also typed into the input box, which runs some slash commands itself.

## See also

- [Supervisor](supervisor.md): choose the conversations a supervisor manages
- [Messages in the panel](messages.md): messages from other conversations, and your own
- [What a supervisor is told](supervisor-notices.md)
