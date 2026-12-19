// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/* A link to a conversation under this extension's id goes to Agent Tower's Go to the conversation command, read as Agent
   Tower reads one; with Agent Tower missing, or when it cannot open the conversation, a notice says so. */
const test = require('node:test');
const assert = require('node:assert/strict');
const link = require('../../src/open-link');

const ID = '0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a61';
const settle = () => new Promise((r) => setTimeout(r, 0));

function stand(over = {}) {
  const seen = { commands: [], notices: [], lines: [] };
  const vscode = {
    extensions: { getExtension: (id) => (over.tower === false ? undefined : id === link.TOWER ? { id } : undefined) },
    commands: { executeCommand: (...a) => { seen.commands.push(a); return over.fails ? Promise.reject(new Error('no such conversation')) : Promise.resolve(); } },
    window: { showInformationMessage: (m) => { seen.notices.push(m); return Promise.resolve(); } },
  };
  return { seen, h: link.handler(vscode, (l) => seen.lines.push(l)) };
}

test('an /open link names the conversation as Agent Tower reads it', () => {
  assert.deepEqual(link.targetOf('/open', `session=${ID}`), { sourceId: 'claude-code', sessionId: ID });
  assert.deepEqual(link.targetOf('/open', `session=${ID}&source=codex`), { sourceId: 'codex', sessionId: ID });
  assert.deepEqual(link.targetOf('/open', `session=ses_4f1aB2c&source=opencode-plus`), { sourceId: 'opencode-plus', sessionId: 'ses_4f1aB2c' });
  assert.equal(link.targetOf('/other', `session=${ID}`), null, 'only /open');
  assert.equal(link.targetOf('/open', ''), null, 'a session id is needed');
  assert.equal(link.targetOf('/open', 'session=../x'), null);
  assert.equal(link.targetOf('/open', `session=${ID}&source=Codex!`), null, 'a source id of the shape Agent Tower takes');
  assert.equal(link.targetOf(undefined, undefined), null);
});

test('a link goes to Agent Tower, which opens the conversation where it is shown', async () => {
  const { seen, h } = stand();
  h.handleUri({ path: '/open', query: `session=${ID}&source=codex` });
  await settle();
  assert.deepEqual(seen.commands, [[link.OPEN, { sourceId: 'codex', sessionId: ID }]]);
  assert.deepEqual(seen.notices, []);
});

test('without Agent Tower the link opens nothing and a notice says why', async () => {
  const { seen, h } = stand({ tower: false });
  h.handleUri({ path: '/open', query: `session=${ID}` });
  await settle();
  assert.deepEqual(seen.commands, []);
  assert.deepEqual(seen.notices, [link.NO_TOWER]);
  assert.match(link.NO_TOWER, /Agent Tower/);
});

test('when Agent Tower cannot open it, a notice says so and the output channel says why', async () => {
  const { seen, h } = stand({ fails: true });
  h.handleUri({ path: '/open', query: `session=${ID}` });
  await settle();
  assert.deepEqual(seen.notices, [link.NOT_OPENED]);
  assert.ok(seen.lines.some((l) => l.includes('no such conversation')), seen.lines.join('\n'));
});

test('a link of another form is left alone', async () => {
  const { seen, h } = stand();
  h.handleUri({ path: '/settings', query: '' });
  await settle();
  assert.deepEqual(seen.commands, []);
  assert.deepEqual(seen.notices, []);
});
