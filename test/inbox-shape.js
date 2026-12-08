// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * Usage: node test/inbox-shape.js <path to resources/native-binary/claude>. Checks that the CLI still reads a line posted
 * to a session's inbox socket the way src/stewards.js post() writes it: {"type":"user","message":{"content":"..."}}.
 *
 * Claude Code's docs describe the socket but not the format of a line. This looks instead for the handler that reads a
 * user line's message.content and queues it: its check for a "user" line and its two log strings. Exits 1 if any is
 * missing.
 *
 * From 2.1.339 the CLI executable contains bytecode but no JavaScript source to search for the inbox check.
 * test/cli-run.js starts the CLI with --messaging-socket-path. While the Messages API stand-in holds its first reply,
 * src/stewards.js post() writes a line to the socket. The next request must carry that line. The test skips native
 * Windows because the extension does not post to the socket there.
 */
const fs = require('fs');
const path = require('path');
const { runCli, carriesSource } = require('./cli-run');

const NEEDLES = [
  // In the handler for a "user" line, after reading e.message?.content.
  '[uds-messaging] Ignoring user message with missing or non-string content',
  '[uds-messaging] Routed user message to queue',
  'e.type==="user"',
];

/** The needles not found in `bytes`. */
function missing(bytes) {
  return NEEDLES.filter((n) => bytes.indexOf(Buffer.from(n, 'latin1')) < 0);
}

/** Runs the CLI with an inbox socket and posts `line` to it during the first turn; '' when a later request carries it. */
async function probe(cli, line = `A check of the inbox socket, ${Date.now()}`) {
  if (process.platform === 'win32') return 'not run on native Windows';
  const { post } = require('../src/stewards');
  const sockOf = (work) => path.join(work, 'in.sock');
  let posted = null;
  const r = await runCli(cli, { prompt: 'Wait for a message', args: (work) => ['--messaging-socket-path', sockOf(work)],
    reply: async (ask, n, work) => {
      if (n === 0) {
        for (let i = 0; i < 100 && !fs.existsSync(sockOf(work)); i++) await new Promise((done) => setTimeout(done, 100));
        posted = await post(sockOf(work), line);
        await new Promise((done) => setTimeout(done, 1500));
      }
      return { text: 'Done.' };
    } });
  if (!posted) return `the line could not be posted to the CLI's inbox socket (${String(r.out).trim().slice(-300)})`;
  if (!r.asks.slice(1).some((a) => JSON.stringify(a).includes(line))) return 'the line posted to its inbox socket did not reach the model';
  return '';
}

async function main(file) {
  let bytes;
  try { bytes = fs.readFileSync(file); } catch (e) { console.log(`inbox shape: cannot read ${file}: ${e.message}`); return 1; }
  const gone = missing(bytes);
  if (gone.length && !carriesSource(bytes)) {
    const why = await probe(file);
    if (why) {
      console.log(`inbox shape: the CLI carries no source to read and was run instead, but ${why}; check how its inbox socket reads a user line`);
      return 1;
    }
    console.log('inbox shape: the CLI carries no source to read; run, it takes {"type":"user","message":{"content":...}} on its inbox socket to the model');
    return 0;
  }
  if (gone.length) {
    console.log(`inbox shape: the CLI no longer has ${gone.map((n) => JSON.stringify(n)).join(', ')}; check how its inbox socket reads a user line`);
    return 1;
  }
  console.log('inbox shape: the CLI still takes {"type":"user","message":{"content":...}} on a session\'s inbox socket');
  return 0;
}

if (require.main === module) main(process.argv[2]).then((code) => process.exit(code));

module.exports = { missing, NEEDLES, main, probe };
