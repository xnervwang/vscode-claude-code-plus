# Links to other conversations

In Claude Code's panel, Claude Code Plus turns the names and session IDs of other conversations in a reply into links you can use to open them.

## Open another conversation from a reply

Click another conversation's name or session ID in a reply to open that conversation in the VS Code window that shows it. These links look like Claude Code's own links. Hovering over a link shows the conversation's agent, when the conversation was last active, and any other conversation with the same name. Links can open any conversation Agent Plus lists, across all its agents, including Codex. You can open conversations running on Claude Code's machine as well as any conversation listed in the `Conversations` view in your current window.

## Which names become links

Inside corner brackets (「name」), a name needs at least 4 characters or at least 2 Chinese, Japanese or Korean characters. A name on its own must be at least 10 characters wide, counting each Chinese, Japanese or Korean character as 2. These minimums keep short titles from matching ordinary words. Either the full session ID or its first 8 characters can become a link. Claude Code Plus doesn't link session IDs in file paths or the current conversation's name. It leaves code blocks, existing links and your own messages unchanged.

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| `claudeCodePlus.show.conversationLinks` | on | Turns other conversations' names and session IDs in replies into links |

## See also

- [Messages in the panel](messages.md): the sender labels, which use the same list of conversations
