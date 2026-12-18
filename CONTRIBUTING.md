# Contributing

Claude Code Plus is part of [Agent Tower](https://github.com/xnervwang/agent-tower) now; changes to its features go there.
What is left here is the release that takes back what earlier releases changed outside their own folders:

- `node test/check.js` runs the checks.
- `xvfb-run -a node test/vscode/switch/run.js --shell <.vsix> --out <dir>` walks the move from the last full release to
  this one in a VS Code of its own (see the comment at the top of that file).
- `build/pack.sh` builds the `.vsix`.
