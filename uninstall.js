// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Uninstall hook (package.json "vscode:uninstall"). VS Code runs it with plain Node when it deletes this extension's
 * folder, which in remote development is when the remote server next starts. It takes back the same things the
 * extension takes back when it starts (src/cleanup.js), in case an earlier release changed them again since: Claude
 * Code's files are put back and the plugin's registration is removed, and no data is deleted. Every step is safe to run
 * again.
 */
const path = require('path');
const cleanup = require('./src/cleanup');

const manifest = (() => { try { return require('./package.json'); } catch (_) { return {}; } })();
const id = manifest.publisher && manifest.name ? `${manifest.publisher}.${manifest.name}` : cleanup.PLUS_ID;
for (const line of cleanup.describe(cleanup.run({ extensionsDir: path.dirname(__dirname), id }))) console.log(line);
