// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Usage: node test/shell-snapshot-shape.js <path to resources/native-binary/claude>. Checks that a Bash tool command
 * still begins by running a file from the shell-snapshots folder, which is how src/detached.js tells the shell holding
 * a background command apart from the MCP servers and hooks that also run under a claude process.
 *
 * Looks for the code that builds that path, and for the log line the CLI prints when the file is missing. Exits 1 if
 * either is gone, which means a background command no longer shows the conversation as working.
 *
 * From 2.1.339 the CLI executable contains bytecode but no JavaScript source to search for the code that builds the
 * snapshot path. test/cli-run.js runs the CLI with one Bash command that prints its own shell's command line. The
 * command line must first source a file from the shell-snapshots folder in the form src/detached.js reads. The test
 * skips native Windows because its Bash tool runs in Git Bash.
 */
const fs = require('fs');
const { runCli, carriesSource } = require('./cli-run');
const { SNAPSHOT } = require('../src/detached');

const NEEDLES = [
  // let H = path.join(configDir(), "shell-snapshots"), X = path.join(H, `snapshot-${shell}-${now}-${rand}.sh`)
  'shell-snapshots',
  'snapshot-${',
  'Snapshot file missing, falling back to login shell:',
];

/** The needles not found in `bytes`. */
function missing(bytes) {
  return NEEDLES.filter((n) => bytes.indexOf(Buffer.from(n, 'latin1')) < 0);
}

const SHOW_SHELL = 'ps -ww -o args= -p $$';
/* A shell that runs a file of the shell-snapshots folder before what follows `&&`. */
const SOURCES = /(?:^|\s)(?:source|\.)\s+\S*shell-snapshots[\\/]\S+(?:\s+2>\/dev\/null\s+\|\|\s+true)?\s+&&\s/;

/** The text of the tool result a request brings back, or ''. */
function resultOf(ask) {
  const last = ask && Array.isArray(ask.messages) ? ask.messages[ask.messages.length - 1] : null;
  const r = last && Array.isArray(last.content) ? last.content.find((b) => b && b.type === 'tool_result') : null;
  if (!r) return '';
  return typeof r.content === 'string' ? r.content : (r.content || []).map((b) => (b && b.text) || '').join('\n');
}

/** '' when the shell line a run printed runs a shell snapshot first, else what is wrong. */
function judgeShell(line) {
  if (!line) return 'the Bash command printed nothing';
  if (!SNAPSHOT.test(line) || !SOURCES.test(line)) return `a Bash command's shell does not run a shell snapshot first: ${line.slice(0, 200)}`;
  return '';
}

/** Runs the CLI with one Bash command that prints its shell's command line; '' when that line runs a snapshot first. */
async function probe(cli) {
  if (process.platform === 'win32') return 'not run on native Windows';
  const r = await runCli(cli, { prompt: 'Show your shell', args: ['--allowedTools', 'Bash'],
    reply: (ask, n) => (n === 0 ? { tool: { name: 'Bash', input: { command: SHOW_SHELL, description: 'Print the command line of this shell' } } } : { text: 'Done.' }) });
  if (r.asks.length < 2) return `the CLI did not bring the command's result back (${String(r.out).trim().slice(-300)})`;
  return judgeShell(resultOf(r.asks[1]).trim());
}

async function main(file) {
  let bytes;
  try { bytes = fs.readFileSync(file); } catch (e) { console.log(`shell snapshot shape: cannot read ${file}: ${e.message}`); return 1; }
  const gone = missing(bytes);
  if (gone.length && !carriesSource(bytes)) {
    const why = await probe(file);
    if (why) {
      console.log(`shell snapshot shape: the CLI carries no source to read and was run instead, but ${why};`
        + ' check how a Bash command starts, which src/detached.js reads to find a background command');
      return 1;
    }
    console.log('shell snapshot shape: the CLI carries no source to read; run, a Bash command\'s shell runs a file from the shell-snapshots folder first');
    return 0;
  }
  if (gone.length) {
    console.log(`shell snapshot shape: the CLI no longer has ${gone.map((n) => JSON.stringify(n)).join(', ')};`
      + ' check how a Bash command starts, which src/detached.js reads to find a background command');
    return 1;
  }
  console.log('shell snapshot shape: a Bash command still starts by running a file from the shell-snapshots folder');
  return 0;
}

if (require.main === module) main(process.argv[2]).then((code) => process.exit(code));

module.exports = { missing, NEEDLES, main, probe, judgeShell, resultOf };
