// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Usage: node test/todo-gate.js <path to resources/native-binary/claude>. Finds which models get the built-in to-do
 * tools (TodoWrite, TaskCreate and the rest) from the CLI in the Claude Code extension.
 *
 * Since 2.1.233 the CLI withholds them from newer models. The function that decides returns true in a few modes, for an
 * unknown model or an application inference profile, and for a model on a fixed list; otherwise only when
 * CLAUDE_CODE_ENABLE_TODO_TOOLS is set. In 2.1.318 the list ends at Opus 4.7, Sonnet 4.6 and Haiku 4.5, so current
 * models have only the work plan. Exit code 1 means a 5.x model is back on the list, or the check is gone, and the
 * model may stop updating its work plan.
 *
 * From 2.1.339 the CLI's code is compiled with no source beside it, so there is no list to read. The CLI is then run
 * once for each current model (test/cli-run.js) and the requests it sends are searched for the to-do tools; a tool held
 * back for ToolSearch is named only in a request's text, so the whole request is searched. A run with
 * CLAUDE_CODE_ENABLE_TODO_TOOLS set has to name them, or the search could not see them at all.
 */
const fs = require('fs');
const { runCli, carriesSource } = require('./cli-run');

const SWITCH = Buffer.from('.CLAUDE_CODE_ENABLE_TODO_TOOLS===');
// How far before the switch the list may start; in 2.1.318 it is 330 bytes.
const REACH = 4000;
const SET = /new Set\(\[((?:"[\w.-]+",?)+)\]\)/g;
const CURRENT = /^claude-(?:opus|sonnet|haiku|fable)-(\d+)/;

/** Finds the model list the switch falls back on. */
function gateOf(bytes) {
  const at = bytes.indexOf(SWITCH);
  if (at < 0) return { error: 'CLAUDE_CODE_ENABLE_TODO_TOOLS is no longer compared where the to-do tools are given out' };
  const before = bytes.subarray(Math.max(0, at - REACH), at).toString('latin1');
  const sets = [...before.matchAll(SET)].filter((m) => m[1].includes('"claude-'));
  if (!sets.length) return { error: 'no list of models comes before the CLAUDE_CODE_ENABLE_TODO_TOOLS check' };
  const models = sets[sets.length - 1][1].split(',').map((s) => s.replace(/"/g, '')).filter(Boolean);
  return { models };
}

/** The models on the list from major version 5 on: the ones a work plan is written for. */
function currentOn(models) {
  return models.filter((m) => { const v = CURRENT.exec(m); return v && Number(v[1]) >= 5; });
}

const TOOLS = ['TodoWrite', 'TaskCreate', 'TaskUpdate', 'TaskList', 'TaskGet'];
const MODELS = ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-fable-5-2'];

/** The to-do tools a request names. */
const namedIn = (ask) => { const s = JSON.stringify(ask || {}); return TOOLS.filter((t) => s.includes(t)); };

/** From runs of the CLI, each { model, asks, out }: `control` with the switch set and one per model in `runs`,
    { error } or { open }, the models offered the to-do tools. */
function judgeRuns(control, runs) {
  const tail = (r) => String((r && r.out) || '').trim().slice(-300);
  if (!control || !control.asks.length) return { error: `the CLI sent no request with CLAUDE_CODE_ENABLE_TODO_TOOLS set (${tail(control)})` };
  if (!namedIn(control.asks[0]).length) return { error: 'with CLAUDE_CODE_ENABLE_TODO_TOOLS set the CLI offers none of the to-do tools, so whether it offers them cannot be seen' };
  const silent = runs.filter((r) => !r.asks.length);
  if (silent.length) return { error: `the CLI sent no request for ${silent.map((r) => r.model).join(', ')} (${tail(silent[0])})` };
  return { open: runs.filter((r) => namedIn(r.asks[0]).length).map((r) => r.model) };
}

/** Runs the CLI for every model of MODELS, and once more with the switch set, and judges the runs. */
async function probe(cli) {
  const runs = await Promise.all([MODELS[0], ...MODELS].map((model, i) => runCli(cli, { model,
    env: i === 0 ? { CLAUDE_CODE_ENABLE_TODO_TOOLS: '1' } : {} }).then((r) => Object.assign(r, { model }))));
  return judgeRuns(runs[0], runs.slice(1));
}

async function main(file) {
  const bytes = fs.readFileSync(file);
  const r = gateOf(bytes);
  if (r.error && !carriesSource(bytes)) {
    const p = await probe(file);
    if (p.error) {
      console.log(`to-do tools: the CLI carries no source to read and was run instead, but ${p.error}`);
      return 1;
    }
    if (p.open.length) {
      console.log(`to-do tools: Claude Code gives its own to-do tools to ${p.open.join(', ')} again, beside a work plan`);
      return 1;
    }
    console.log(`to-do tools: the CLI carries no source to read; run, it offers them to none of ${MODELS.join(', ')}, and offers them with CLAUDE_CODE_ENABLE_TODO_TOOLS set`);
    return 0;
  }
  if (r.error) {
    console.log(`to-do tools: ${r.error}; read the CLI by hand to see which models get them`);
    return 1;
  }
  const open = currentOn(r.models);
  if (open.length) {
    console.log(`to-do tools: Claude Code gives its own to-do tools to ${open.join(', ')} again, beside a work plan`);
    return 1;
  }
  console.log(`to-do tools: no 5.x model among the ${r.models.length} on the list`);
  return 0;
}

if (require.main === module) {
  if (!process.argv[2]) {
    console.error('usage: node test/todo-gate.js <path to resources/native-binary/claude>');
    process.exit(2);
  }
  main(process.argv[2]).then((code) => process.exit(code));
}

module.exports = { gateOf, currentOn, main, judgeRuns, namedIn, probe, TOOLS, MODELS };
