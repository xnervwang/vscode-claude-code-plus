// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * The checks: every test/unit/*.test.js under node:test. Exits non-zero when one fails. The tests make every folder they
 * touch under the system's temporary folder, with HOME and CLAUDE_CONFIG_DIR pointed into it.
 */
const cp = require('child_process');
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, 'unit');
const files = fs.readdirSync(dir).filter((n) => n.endsWith('.test.js')).sort().map((n) => path.join(dir, n));
const r = cp.spawnSync(process.execPath, ['--test', '--test-reporter=spec', ...files], { stdio: 'inherit' });
process.exit(r.status === null ? 1 : r.status);
