// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/* A supervisor's suggested answer (steward-relay.py --draft) through the relay to Agent Plus's answerDraft(), run by
   test/check.js in a process of its own since it waits on the relay: prints one JSON array of [what, passed, detail]. */
const fs = require('fs');
const os = require('os');
const path = require('path');

(async () => {
  const st = require('../src/stewards'), relay = require('../src/relay'), stewardCore = require('../src/steward-core');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cce-draft-'));
  const dir = path.join(root, 'plans'), rdir = path.join(dir, relay.RELAY_DIR);
  fs.mkdirSync(rdir, { recursive: true });
  const S = (n) => `d4af7000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
  const [A, B, X, Y, Z] = [S(1), S(2), S(9), S(8), S(7)];
  const O = 'opencode-plus:ses_Draft01';
  let clock = Date.now();
  const T = (ms) => new Date(ms).toISOString();
  const files = { [A]: path.join(root, A + '.jsonl'), [B]: path.join(root, B + '.jsonl') };
  for (const f of Object.values(files)) fs.writeFileSync(f, '');
  let calls = 0;
  /* The supervisor `who` runs steward-relay.py with `args` and `text` in a here-document, as its transcript shows. */
  const ran = (who, args, text) => {
    const id = 'toolu_d' + (++calls);
    const command = `python3 ~/.claude/x/steward-relay.py ${args} <<'EOF'\n${text}\nEOF`;
    fs.appendFileSync(files[who], JSON.stringify({ type: 'assistant', timestamp: T(clock),
      message: { role: 'assistant', content: [{ type: 'tool_use', id, name: 'Bash', input: { command } }] } }) + '\n');
    return id;
  };
  let reqs = 0;
  const request = (o) => {
    const id = `dead${String(++reqs).padStart(4, '0')}-0000-4000-8000-000000000000`;
    fs.writeFileSync(path.join(rdir, id + '.v4.json'), JSON.stringify(Object.assign({ id, action: 'draft', at: clock }, o)));
    return id;
  };
  /* The Agent Plus core: answerDraft() records each call and answers with the outcome the text names. */
  const asked = [];
  const answers = { 'Keep mine.': ['kept', 'the user has written their own answer to it'],
    'Not asked.': ['notAsked', 'row 3 of that conversation\'s plan is not waiting for the user\'s answer'],
    'On its way.': ['notReceived', 'an answer to it is on its way'] };
  const fullCore = { features: ['deliver', 'answerDraft'], answerDraft: (t) => {
    asked.push(Object.assign({}, t));
    const [outcome, reason] = answers[t.text] || ['drafted', ''];
    return Promise.resolve(Object.freeze({ outcome, reason }));
  } };
  let core = fullCore;
  const shown = new Set([A, B, X]);
  const deps = {
    shownHere: (id) => shown.has(id), stewards: () => st.read(dir), leadState: () => st.state(dir),
    update: (fn, o) => st.update(dir, fn, Object.assign({ now: clock }, o || {})),
    alive: () => true, gone: () => false, shownAnywhere: () => true,
    transcriptOf: (id) => files[id] || '', titleOf: (id) => ({ [A]: 'Release supervisor', [B]: 'Night supervisor' })[id] || '',
    deliver: () => Promise.reject(new Error('a draft is never sent')),
    deliverOther: () => Promise.reject(new Error('a draft is never sent')),
    draft: (key, row, text, from) => stewardCore.draftIn(core, key, row, text, from),
    pid: process.pid, now: () => clock, sleep: () => Promise.resolve(),
  };
  const run = async () => { const r = await relay.take(dir, deps); await relay.settled(); return r; };
  const result = (id) => { try { return JSON.parse(fs.readFileSync(path.join(rdir, id + '.result.json'), 'utf8')); } catch (_) { return null; } };
  const cases = [];
  const expect = (what, cond, detail) => cases.push([what, !!cond, detail]);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  st.setManaged(A, [X, Y, O], {}, { dir, now: clock - 2000 });
  st.setManaged(B, [X], {}, { dir, now: clock - 1000 });
  const term = (k) => (st.state(dir).leads[k] || {}).term;

  /* The lead drafts for a Claude Code conversation and for another agent's. */
  clock += 1000;
  const a1 = request({ steward: A, to: X, row: '3', text: 'From main, after the two fixes are merged.', term: term(X), seq: 1 });
  ran(A, `--draft ${X} 3`, 'From main, after the two fixes are merged.');
  const o1 = request({ steward: A, to: O, row: '2.1', text: 'Use the new grammar.', term: term(O), seq: 2 });
  ran(A, `--draft ${O} 2.1`, 'Use the new grammar.');
  await run();
  expect('the lead\'s draft for a Claude Code conversation reaches answerDraft() with Claude Code Plus\'s own source id, the session id, the row, '
    + 'the text with no line naming the supervisor, and the supervisor\'s title, and the result says drafted',
  same(asked.find((x) => x.sessionId === X), { sourceId: 'claude-code', sessionId: X, row: '3', text: 'From main, after the two fixes are merged.', from: 'Release supervisor' })
    && same(result(a1), { outcome: 'drafted', reason: '' }), [asked, result(a1)]);
  expect('a draft for another agent\'s conversation names it to answerDraft() by the source id before the colon of its key and the session id after it',
    same(asked.find((x) => x.sourceId === 'opencode-plus'), { sourceId: 'opencode-plus', sessionId: 'ses_Draft01', row: '2.1', text: 'Use the new grammar.', from: 'Release supervisor' })
      && same(result(o1), { outcome: 'drafted', reason: '' }), [asked, result(o1)]);

  /* Agent Plus's other outcomes come back as it gives them. */
  clock += 1000;
  const outs = ['Keep mine.', 'Not asked.', 'On its way.'].map((text, i) => {
    const id = request({ steward: A, to: X, row: '3', text, term: term(X), seq: 3 + i });
    ran(A, `--draft ${X} 3`, text);
    return id;
  });
  await run();
  expect('kept, notAsked and notReceived are written to the result with Agent Plus\'s reason',
    same(outs.map(result), Object.values(answers).map(([outcome, reason]) => ({ outcome, reason }))), outs.map(result));

  /* An Agent Plus without answerDraft, and none at all. */
  clock += 1000;
  core = { features: ['deliver'], answerDraft: fullCore.answerDraft };
  const old = request({ steward: A, to: X, row: '3', text: 'Tag it 2.4.', term: term(X), seq: 10 });
  ran(A, `--draft ${X} 3`, 'Tag it 2.4.');
  await run();
  core = null;
  const none = request({ steward: A, to: X, row: '3', text: 'Tag it 2.5.', term: term(X), seq: 11 });
  ran(A, `--draft ${X} 3`, 'Tag it 2.5.');
  await run();
  core = fullCore;
  expect('with an Agent Plus that lacks answerDraft, the draft is not received and the reason says it is too old',
    same(result(old), { outcome: 'notReceived', reason: 'Agent Plus in this window is too old to take a suggested answer' })
      && !asked.some((x) => x.text === 'Tag it 2.4.'), result(old));
  expect('with no Agent Plus in the window, the draft is not received', result(none) && result(none).outcome === 'notReceived', result(none));

  /* Refused: an observer, an earlier lead term, a command not run, another row, a repeat, a row that is no row, a
     conversation the supervisor does not manage. */
  clock += 1000;
  const before = asked.length;
  const observer = request({ steward: B, to: X, row: '3', text: 'Stop the export.', term: term(X), seq: 20 });
  ran(B, `--draft ${X} 3`, 'Stop the export.');
  const stale = request({ steward: A, to: X, row: '3', text: 'Check the log.', term: term(X) + 5, seq: 21 });
  ran(A, `--draft ${X} 3`, 'Check the log.');
  const unrun = request({ steward: A, to: X, row: '3', text: 'Never ran.', term: term(X), seq: 22 });
  const otherRow = request({ steward: A, to: X, row: '4', text: 'Row four.', term: term(X), seq: 23 });
  ran(A, `--draft ${X} 3`, 'Row four.');
  const sent = request({ steward: A, to: X, row: '3', text: 'Row four.', term: term(X), seq: 24 });
  const plain = request({ steward: A, action: undefined, to: X, text: 'A message.', term: term(X), seq: 25 });
  ran(A, `--draft ${X} 3`, 'A message.');
  const badRow = request({ steward: A, to: X, row: 'three', text: 'Row three.', term: term(X), seq: 26 });
  ran(A, `--draft ${X} three`, 'Row three.');
  const notMine = request({ steward: A, to: Z, row: '1', text: 'Not managed.', seq: 27 });
  ran(A, `--draft ${Z} 1`, 'Not managed.');
  await run();
  const again = request({ steward: A, to: X, row: '3', text: 'Row four.', term: term(X), seq: 28 });
  await run();
  const reason = (id) => (result(id) && result(id).outcome === 'refused' && result(id).reason) || '';
  expect('an observer\'s draft is refused, naming the lead and how to take the conversation over',
    new RegExp(`^${X} is led by "Release supervisor"; you observe it\\. To act on it, run steward-relay\\.py --take-lead ${X} --ask`).test(reason(observer)), result(observer));
  expect('a draft written under another lead term is refused', /changed after you wrote this request/.test(reason(stale)), result(stale));
  expect('a draft whose command is not in the supervisor\'s transcript is refused',
    reason(unrun) === 'the supervisor conversation has not run steward-relay.py --draft for row 3 of that conversation with this text in its command in the last 5 minutes; put the text in a here-document inside that command',
    result(unrun));
  expect('a draft for a row the command does not name is refused', /has not run steward-relay\.py --draft for row 4 /.test(reason(otherRow)), result(otherRow));
  expect('the draft its command did name is carried out, and the same call carried out again is refused',
    result(sent) && result(sent).outcome === 'drafted' && reason(again) === 'that call has already been carried out', [result(sent), result(again)]);
  expect('a --draft command does not count for a plain message', /has not run steward-relay\.py for that conversation/.test(reason(plain)), result(plain));
  expect('a row that is no row number is refused', reason(badRow) === 'the row is not a row number such as 3 or 2.1', result(badRow));
  expect('a draft for a conversation the supervisor does not manage is refused', reason(notMine) === 'that conversation is not one this supervisor manages', result(notMine));
  expect('none of the refused drafts reaches Agent Plus', asked.length === before + 1 && asked[asked.length - 1].text === 'Row four.', asked.slice(before));

  /* Only the window that shows the supervisor takes a draft, even one for a conversation it shows. */
  clock += 1000;
  shown.clear(); shown.add(X);
  const elsewhere = request({ steward: A, to: X, row: '3', text: 'Somewhere else.', term: term(X), seq: 30 });
  ran(A, `--draft ${X} 3`, 'Somewhere else.');
  await run();
  expect('a window that shows the conversation but not its supervisor leaves the draft for another window',
    !result(elsewhere) && fs.existsSync(path.join(rdir, elsewhere + '.v4.json')), fs.readdirSync(rdir).filter((n) => n.startsWith(elsewhere)));

  try { fs.rmSync(root, { recursive: true, force: true }); } catch (_) { /* left in tmp */ }
  return cases;
})().then((cases) => { process.stdout.write(JSON.stringify(cases)); }, (e) => { process.stdout.write(JSON.stringify([['draft checks ran', false, String((e && e.stack) || e)]])); });
