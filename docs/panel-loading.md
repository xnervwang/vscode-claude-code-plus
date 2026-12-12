# Panels that load slowly or stay blank

Claude Code Plus rebuilds a Claude Code panel if its script never arrives.

## When a panel stays blank

All Claude Code tabs across VS Code windows share the webview service worker that loads each panel's page and files. With windows connected to two different remote machines, each window that builds a panel registers the worker under its own address, and the browser reinstalls it. The worker does not serve a page built during installation. The page's script never arrives, Claude Code's single retry also fails, and the page shows Claude Code's "couldn't load" notice.

Claude Code Plus rebuilds the page up to twice per panel, as VS Code's `Reload Webviews` command would: 2 seconds and again 10 seconds after the failure. Claude Code Plus leaves the page alone if the script arrives and then fails. If the script still hasn't arrived after both rebuilds, for example because the file is missing, Claude Code's "couldn't load" notice stays.

Editor-tab panels that stay blank in every window after running version 1.0.8 or earlier of [the old extension](getting-started.md#coming-from-work-plan-for-claude-code) need a different fix: quit VS Code and delete the `CacheStorage` folders under `WebStorage` in VS Code's data folder (`~/Library/Application Support/Code` on macOS, `%APPDATA%\Code` on Windows, `~/.config/Code` on Linux).

## See how long panels took to open

With `claudeCodePlus.recordOpenLatency` on (the default), Claude Code Plus reads Claude Code's log. It measures how long the panel takes to start after a click or window restore, how long Claude Code's CLI takes to produce its first line after Claude Code starts it, and how long pauses in Claude Code's logging last. Each panel logs its start and adds lines if its files take over 3 seconds to arrive or never arrive, as with a blank panel.

Claude Code Plus records each wait that reaches `claudeCodePlus.latencyThresholdSeconds` (10 seconds by default). For shorter waits, it keeps only a count. It treats a pause over 10 minutes as an idle window and skips it.

Run `Claude Code Plus: Show How Long Opening a Panel Took` to print a table in Claude Code Plus's output for all VS Code windows on the machine. For each wait, you can see what started it and what the panel was waiting for. The table includes counts of slow and fast waits, the median, 90th percentile and longest wait, and the versions of Claude Code Plus and Claude Code. The records are kept in Claude Code Plus's VS Code storage folder, one `open-latency-<pid>.jsonl` file per window.

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| `claudeCodePlus.recordOpenLatency` | on | Records how long panels take to open, read from Claude Code's own log, and writes a line into that log as each panel starts; off reads and writes nothing |
| `claudeCodePlus.latencyThresholdSeconds` | `10` | Waits this long or longer are recorded one by one; faster ones are only counted |

## See also

- [Claude Code updates](claude-code-updates.md#when-an-update-pauses-some-additions): "the checks of a panel that does not load" in a notice of paused additions
