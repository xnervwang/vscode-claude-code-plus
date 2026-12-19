// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Claude Code Plus is part of Agent Tower now, and this release has no features. It depends on Agent Tower, so updating
 * to it installs Agent Tower, which copies this extension's data and asks whether to uninstall it.
 *
 * What this release does is take back what earlier releases changed outside their own folders (src/cleanup.js), once
 * when it starts and once more a little later: a Claude Code command another extension runs at startup, registering its
 * own plugin, can read Claude Code's settings before the first pass and write them back after it. It shows nothing; what
 * it changed goes to its output channel.
 *
 * It also takes the links to a conversation that earlier releases gave out and has Agent Tower open the conversation
 * (src/open-link.js), so a link kept in a terminal, a browser or a document still works.
 */
const path = require('path');
const cleanup = require('./src/cleanup');
const openLink = require('./src/open-link');

const AGAIN_MS = 60 * 1000;
let timers = [];

function activate(context) {
  const vscode = require('vscode');
  const log = vscode.window.createOutputChannel('Claude Code Plus');
  context.subscriptions.push(log);
  const say = (line) => log.appendLine(`${new Date().toISOString()} ${line}`);
  context.subscriptions.push(vscode.window.registerUriHandler(openLink.handler(vscode, say)));
  const pass = () => {
    try {
      for (const line of cleanup.describe(cleanup.run({ extensionsDir: path.dirname(context.extensionPath), id: context.extension.id }))) say(line);
    } catch (e) {
      say(`cleanup failed: ${(e && e.stack) || e}`);
    }
  };
  /* After activate() returns, so that a restore reading Claude Code's bundles does not hold up the editor's start. */
  timers.push(setTimeout(pass, 0), setTimeout(pass, AGAIN_MS));
}

function deactivate() {
  for (const t of timers) clearTimeout(t);
  timers = [];
}

module.exports = { activate, deactivate };
