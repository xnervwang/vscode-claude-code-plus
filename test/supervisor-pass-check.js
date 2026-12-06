// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/* Checks of what a pass of the Supervisor panel (src/steward-view.js) reads and writes, and when it runs. The
   supervisors table is read once per change of its file and locked only to write (src/stewards.js); the other windows'
   entries are read once per pass; a transcript is read back from its end only as far as the message that began the turn
   (src/sent-check.js, src/relay.js); the stopped conversations are kept while the plan directory holds the same plans
   (src/plan-names.js). The rest cover how long a conversation was out of every window, and what the lead is told about
   a conversation first listed while it waits for the user or after it ran a whole turn.
   Run by test/check.js in a process of its own, since some checks wait on timers and replace functions of fs: prints
   one JSON array of [what, passed, detail]. */
const fs = require('fs');
const os = require('os');
const path = require('path');

(async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cce-svpass-'));
  process.env.CLAUDE_CONFIG_DIR = path.join(root, 'claude');
  /* The panel's timer is stubbed out: it would start extra passes while a check counts them. */
  const realInterval = global.setInterval;
  global.setInterval = () => 0;
  const st = require('../src/stewards'), sv = require('../src/steward-view'), relay = require('../src/relay');
  const sc = require('../src/sent-check'), planNames = require('../src/plan-names'), conversations = require('../src/conversations');
  const activity = require('../src/activity');
  const cases = [];
  const expect = (what, cond, detail) => cases.push([what, !!cond, detail]);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const S = (n) => `5a5a5a5a-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let dirs = 0;
  const fresh = () => { const d = path.join(root, 'plans-' + (++dirs)); fs.mkdirSync(path.join(d, 'windows'), { recursive: true }); return d; };
  const tdir = path.join(root, 'transcripts');
  fs.mkdirSync(tdir, { recursive: true });
  const tfile = (id) => path.join(tdir, id + '.jsonl');
  const row = (o) => JSON.stringify(o) + '\n';
  const user = (text, ms) => row({ type: 'user', uuid: 'u' + ms, timestamp: new Date(ms).toISOString(), message: { role: 'user', content: text } });
  const reply = (text, ms) => row({ type: 'assistant', uuid: 'a' + ms, timestamp: new Date(ms).toISOString(), message: { role: 'assistant', content: [{ type: 'text', text }] } });
  /* Counts the calls of fs[name] whose first argument passes `test`, until undone. */
  const counting = (name, test) => {
    const real = fs[name];
    const c = { n: 0, undo: () => { fs[name] = real; } };
    fs[name] = function (...a) { if (test(...a)) c.n++; return real.apply(this, a); };
    return c;
  };
  const vscode = { window: { registerWebviewViewProvider: () => ({ dispose() {} }), showInformationMessage() {}, showWarningMessage: async () => undefined },
    commands: { executeCommand: async () => undefined } };
  const view = (dir, o) => {
    const posts = [];
    const v = sv.create(vscode, Object.assign({ activeChat: () => '', freshAgents: async () => ({ records: o.records() }), readPlan: () => null,
      titles: () => ({ custom: '', ai: '' }), since: () => 0, live: () => new Map(), unread: () => new Set(), reveal: async () => false,
      shownHere: (id) => (o.shown || []).includes(id), activity: (id) => (o.acts && o.acts[id]) || 'stopped', canWrite: () => true, canShare: () => true,
      enabled: () => true, log: () => {}, home: '/', dir, records: () => o.records(), transcriptOf: (id) => (fs.existsSync(tfile(id)) ? tfile(id) : ''),
      post: async (a, t) => { posts.push([a, t]); return true; }, windowName: () => 'here', windowFolders: () => [], shownList: () => o.shown || [],
      alive: () => true }, o.deps || {}));
    return { v, posts };
  };
  const rec = (id) => ({ sessionId: id, kind: 'interactive', cwd: '/w/' + id.slice(-2), name: 'Conversation ' + id.slice(-2), status: 'idle', messagingSocketPath: 'uds:/s' + id.slice(-2) });
  try {
    /* The table is read once per version of its file. */
    {
      const d = fresh(), file = path.join(d, st.FILE);
      st.setManaged(S(1), [S(2), S(3)], { [S(2)]: 'Two' }, { dir: d, now: 5 });
      const a = st.read(d), b = st.read(d), s1 = st.state(d), s2 = st.state(d);
      const want = st.settle(st.entriesOf(JSON.parse(fs.readFileSync(file, 'utf8'))));
      let threw = false;
      try { a[S(1)].manages.push(S(4)); } catch (_) { threw = true; }
      expect('reading the supervisors table twice from an unchanged file gives the same frozen object, which read() '
        + 'and state() share and which matches a fresh parse of the file',
      a === b && s1 === s2 && s1.table === a && same(a, want) && threw && Object.isFrozen(s1.leads) && st.read(d)[S(1)].manages.length === 2,
      { a, want, threw });
      st.setManaged(S(1), [S(2)], {}, { dir: d, now: 6 });
      const c = st.read(d);
      const edited = JSON.parse(fs.readFileSync(file, 'utf8'));
      edited.stewards[S(1)].names[S(2)] = 'Two, edited by hand';
      fs.writeFileSync(file, JSON.stringify(edited));
      const e = st.read(d);
      expect('the next read sees both a write through the table and an edit made to the file directly',
        c !== a && same(c[S(1)].manages, [S(2)]) && e[S(1)].names[S(2)] === 'Two, edited by hand' && st.state(d).table === e, { c, e });
    }

    /* The lock is taken only when there is something to write. */
    {
      const d = fresh(), file = path.join(d, st.FILE);
      st.setManaged(S(1), [S(2)], { [S(2)]: 'Two' }, { dir: d, now: 5 });
      const before = fs.statSync(file);
      const locks = counting('mkdirSync', (p) => String(p).endsWith('.lock'));
      const m1 = st.migrate(d), r1 = st.rename({ [S(2)]: 'Two', [S(1)]: S(1) }, { dir: d });
      const quiet = locks.n, mid = fs.statSync(file);
      const r2 = st.rename({ [S(2)]: 'Two, renamed' }, { dir: d });
      const renamed = locks.n, title = st.read(d)[S(1)].names[S(2)];
      locks.undo();
      const after = fs.statSync(file);
      fs.writeFileSync(file, JSON.stringify({ version: 4, stewards: { [S(1)]: { manages: [S(2)], names: {}, at: 1 } } }));
      const m2 = st.migrate(d), f2 = JSON.parse(fs.readFileSync(file, 'utf8'));
      expect('migrate() and rename() take no lock and leave the file as it was when the table needs no write; a new '
        + 'title takes the lock and is written, and a version 4 table is still migrated',
      m1 === false && r1 === false && quiet === 0 && mid.ino === before.ino && mid.mtimeMs === before.mtimeMs && r2 === true && renamed === 1
        && title === 'Two, renamed' && after.ino !== before.ino && m2 === true && f2.version === 5 && f2.leads[S(2)].lead === S(1),
      { m1, r1, quiet, r2, renamed, title, m2, f2 });
    }

    /* The other windows' entries are read once per pass, however many leads are looked at. */
    {
      const d = fresh();
      const managed = [3, 4, 5, 6, 7, 8].map(S);
      st.setManaged(S(2), managed, {}, { dir: d, now: 5 });
      st.setManaged(S(1), managed, {}, { dir: d, now: 6 });
      fs.writeFileSync(path.join(d, 'windows', '999991.json'), JSON.stringify({ at: Date.now(), name: 'other', sessions: [S(2)] }));
      const records = [S(1), S(2)].concat(managed).map(rec);
      const { v } = view(d, { records: () => records, shown: [S(1)] });
      const winDir = path.join(d, 'windows');
      const lists = counting('readdirSync', (p) => path.resolve(String(p)) === path.resolve(winDir));
      await v._pass();
      const inPass = lists.n;
      const shownElsewhere = await v.open(S(2));
      fs.writeFileSync(path.join(d, 'windows', '999992.json'), JSON.stringify({ at: Date.now(), name: 'third', sessions: [S(9)] }));
      const opened = await v.open(S(9));
      const outside = lists.n - inPass;
      lists.undo();
      v.dispose();
      const leads = st.state(d).leads;
      expect('a pass that works out the leads of six conversations whose supervisor is shown in another window lists '
        + 'the windows folder once and keeps those leads; outside a pass, a window entry written a moment ago is read '
        + 'at once',
      inPass === 1 && managed.every((id) => leads[id].lead === S(2)) && shownElsewhere === 'sent' && opened === 'sent' && outside === 2,
      { inPass, outside, shownElsewhere, opened, leads });
    }

    /* Agent Plus's change events: one pass for a burst, no sooner than allowed. */
    {
      const d = fresh();
      st.setManaged(S(1), [S(2)], {}, { dir: d, now: 5 });
      let asked = 0, fire = null;
      const records = [rec(S(1)), rec(S(2))];
      const { v } = view(d, { records: () => records, shown: [S(1)], deps: { freshAgents: async () => { asked++; return { records }; } } });
      const core = { features: ['allConversations', 'deliver', 'planPathOf'], allConversations: () => [], deliver: async () => ({ outcome: 'submitted' }), planPathOf: () => '',
        onDidChangeAllConversations: (fn) => { fire = fn; return { dispose() { fire = null; } }; } };
      v.attachCore(core);
      const t0 = Date.now();
      await v._pass();
      const first = asked;
      for (let i = 0; i < 5; i++) { if (fire) fire(); await sleep(20); }
      await sleep(1800 - (Date.now() - t0));
      const early = asked - first;
      await sleep(2500 - (Date.now() - t0));
      const burst = asked - first;
      await sleep(4300 - (Date.now() - t0));
      for (let i = 0; i < 3; i++) { if (i) await sleep(250); if (fire) fire(); }
      const t1 = Date.now();
      await sleep(700);
      const trailing = asked - first - burst;
      await sleep(Math.max(0, 1500 - (Date.now() - t1)));
      const later = asked - first - burst;
      v.dispose();
      expect('five changes from Agent Plus in a row give one pass, at least two seconds after the previous pass; three '
        + 'more after that give one pass, a second after the last of them',
      !!fire === false && first === 1 && early === 0 && burst === 1 && trailing === 0 && later === 1, { first, early, burst, trailing, later });
    }

    /* A transcript is read back from its end only as far as the message that began the turn. */
    {
      const file = path.join(root, 'long.jsonl');
      const at = Date.parse('2026-01-01T00:00:00Z');
      let text = user('Start the port', at);
      for (let i = 0; i < 600; i++) text += reply('x'.repeat(4000) + ' é中\u{1F600}', at + i);
      text += user('Sent by the supervisor "Lead" (' + S(1) + ').\nRun the tests', at + 1000);
      text += row({ type: 'user', timestamp: new Date(at + 1001).toISOString(), message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't', content: 'ok' }] } });
      text += reply('Done.', at + 1002);
      fs.writeFileSync(file, text);
      /* The answer from reading the whole window: the last line of tail() that turnBegan() accepts on its own in a
         file. */
      const one = path.join(root, 'one.jsonl');
      const old = (f) => {
        const lines = sc.tail(f, 2 * 1024 * 1024);
        for (let i = lines.length - 1; i >= 0; i--) {
          fs.writeFileSync(one, lines[i]);
          const r = relay.turnBegan(one);
          if (r) return r;
        }
        return null;
      };
      const bytes = { n: 0 };
      const realRead = fs.readSync;
      fs.readSync = function (fd, buf, off, len, pos) { bytes.n += len; return realRead.call(this, fd, buf, off, len, pos); };
      const got = relay.turnBegan(file);
      fs.readSync = realRead;
      const none = path.join(root, 'none.jsonl');
      fs.writeFileSync(none, reply('No user here', at));
      const cut = path.join(root, 'cut.jsonl');
      fs.writeFileSync(cut, user('Too far back', at) + reply('y'.repeat(2 * 1024 * 1024 + 10), at + 1));
      let mixed = 0;
      for (let t = 0; t < 200; t++) {
        const f = path.join(root, 'mix-' + t + '.jsonl');
        let s = '';
        for (let i = Math.floor(Math.random() * 30); i > 0; i--) {
          const k = Math.random();
          s += k < 0.3 ? user('q' + i + '中'.repeat(Math.floor(Math.random() * 40000)), at + i) : k < 0.4 ? '{"user" not json\n' : reply('r' + i, at + i);
        }
        if (Math.random() < 0.5) s = s.slice(0, -1);
        fs.writeFileSync(f, s);
        if (!same(relay.turnBegan(f), old(f))) mixed++;
      }
      expect('reading back from the end stops at the message that began the turn and finds the same one as reading the '
        + 'whole window, also when there is none or it lies before the window, in 200 random transcripts with broken '
        + 'lines',
      same(got, old(file)) && got.text.endsWith('Run the tests') && bytes.n <= 128 * 1024 && relay.turnBegan(none) === null && old(none) === null
        && relay.turnBegan(cut) === null && old(cut) === null && mixed === 0, { got, bytes: bytes.n, mixed });
    }

    /* The stopped conversations with open rows are kept while the list and the plans stay the same. */
    {
      const d = fresh();
      const plan = (id) => path.join(d, id + '.json');
      fs.writeFileSync(plan(S(15)), JSON.stringify({ nodes: [{ title: 'Port it', state: 'todo' }] }));
      const project = path.join(process.env.CLAUDE_CONFIG_DIR, 'projects', '-w-15');
      fs.mkdirSync(project, { recursive: true });
      fs.writeFileSync(path.join(project, S(15) + '.jsonl'), row({ type: 'user', cwd: '/w/15', timestamp: new Date().toISOString(), message: { role: 'user', content: 'Port it' } }));
      st.setManaged(S(1), [S(15)], {}, { dir: d, now: 5 });
      let records = [rec(S(1))];
      planNames.watching(d);
      const real = conversations.stoppedWithOpenRows;
      let calls = 0;
      conversations.stoppedWithOpenRows = (...a) => { calls++; return real(...a); };
      const { v } = view(d, { records: () => records, shown: [S(1)], deps: { readPlan: (id) => { try { return JSON.parse(fs.readFileSync(plan(id), 'utf8')); } catch (_) { return null; } } } });
      await v._pass();
      await v._pass();
      const kept = calls, listed = v._last().has(S(15));
      fs.writeFileSync(plan(S(16)), JSON.stringify({ nodes: [{ title: 'Another', state: 'todo' }] }));
      planNames.changed(d, S(16) + '.json');
      await v._pass();
      const newPlan = calls;
      records = [rec(S(1))];
      await v._pass();
      const newList = calls;
      planNames.watching('');
      await v._pass();
      await v._pass();
      const unwatched = calls;
      conversations.stoppedWithOpenRows = real;
      v.dispose();
      expect('the stopped conversations with open rows are worked out again only when claude agents gives a new list '
        + 'or a plan is added to the plan directory, or on every pass while that directory has no watch; the kept ones '
        + 'stay listed',
      kept === 1 && listed && newPlan === 2 && newList === 3 && unwatched === 5, { kept, listed, newPlan, newList, unwatched });
    }

    /* A quick turn is looked for only in the Claude Code conversations of the supervisors this window acts for, and not
       while they work. */
    {
      const d = fresh(), now0 = Date.now();
      st.setManaged(S(1), [S(3)], {}, { dir: d, now: 5 });
      st.setManaged(S(2), [S(4)], {}, { dir: d, now: 6 });
      for (const id of [S(3), S(4)]) fs.writeFileSync(tfile(id), user(st.withFrom(S(1), 'Lead', 'Start'), now0 - 60000) + reply('ok', now0 - 59000));
      const acts = { [S(3)]: 'working', [S(4)]: 'working' };
      const records = [S(1), S(2), S(3), S(4)].map(rec);
      const real = relay.turnBegan;
      const read = new Map();
      relay.turnBegan = (f) => { read.set(f, (read.get(f) || 0) + 1); return real(f); };
      const { v, posts } = view(d, { records: () => records, shown: [S(1)], acts });
      for (let i = 0; i < 3; i++) {
        fs.appendFileSync(tfile(S(3)), reply('more ' + i, Date.now()));
        fs.appendFileSync(tfile(S(4)), reply('more ' + i, Date.now()));
        await v._pass();
      }
      const whileWorking = read.get(tfile(S(3))) || 0, other = read.get(tfile(S(4))) || 0;
      acts[S(3)] = 'stopped';
      acts[S(4)] = 'stopped';
      await v._pass();
      await v._notify(Date.now() + activity.STABLE_MS + 10);
      const ended = posts.filter(([a, t]) => a === 'uds:/s01' && t.includes(`(${S(3)}) finished its turn.`)).length;
      await v._notify(Date.now() + 2 * activity.STABLE_MS + 20);
      const again = posts.filter(([a, t]) => a === 'uds:/s01' && t.includes(`(${S(3)}) finished its turn.`)).length;
      relay.turnBegan = real;
      v.dispose();
      expect('a conversation the window\'s supervisor leads is not read while it works, a supervisor no window here '
        + 'shows has none of its conversations read, and the turn\'s end reaches the lead once',
      whileWorking === 0 && (read.get(tfile(S(4))) || 0) === 0 && other === 0 && ended === 1 && again === 1, { whileWorking, other, ended, again, posts: posts.length });
    }

    /* A conversation first seen while it waits for the user. */
    {
      const d = fresh(), now0 = Date.now();
      st.setManaged(S(1), [S(3), S(4)], {}, { dir: d, now: 5 });
      fs.writeFileSync(tfile(S(4)), user('Old question', now0 - 3600e3));
      fs.utimesSync(tfile(S(4)), (now0 - 3600e3) / 1000, (now0 - 3600e3) / 1000);
      let records = [rec(S(1))];
      const acts = { [S(4)]: 'waiting' };
      const { v, posts } = view(d, { records: () => records, shown: [S(1)], acts });
      await v._pass();
      fs.writeFileSync(tfile(S(3)), user('Run it', Date.now()));
      acts[S(3)] = 'waiting';
      records = [rec(S(1)), rec(S(3)), rec(S(4))];
      await v._pass();
      const told = posts.splice(0);
      records = [rec(S(1)), rec(S(4))];
      await v._pass();
      records = [rec(S(1)), rec(S(3)), rec(S(4))];
      await v._pass();
      await v._notify(Date.now() + 120000);
      const back = posts.splice(0);
      v.dispose();
      const { v: w, posts: atStart } = view(d, { records: () => [rec(S(1)), rec(S(3)), rec(S(4))], shown: [S(1)], acts });
      await w._pass();
      await w._notify(Date.now() + 120000);
      w.dispose();
      const of = (list, id) => list.filter(([a, t]) => a === 'uds:/s01' && t.includes(`(${id}) is waiting for the user.`)).length;
      expect('when a conversation first appears in the list while it waits for the user, and its transcript was '
        + 'written after the window\'s first look, its lead is told once; the lead is not told of one already waiting '
        + 'before that look, of one left out of a pass and listed again, or of anything at a window\'s first look',
      told.length === 1 && of(told, S(3)) === 1 && of(told, S(4)) === 0 && of(back, S(3)) === 0 && of(atStart, S(3)) === 0 && of(atStart, S(4)) === 0,
      { told, back, atStart });
    }

    /* A conversation that ran a whole turn before it was first listed. */
    {
      const d = fresh(), now0 = Date.now();
      st.setManaged(S(1), [S(3), S(4)], {}, { dir: d, now: 5 });
      fs.writeFileSync(tfile(S(3)), user('Earlier', now0 - 3600e3) + reply('ok', now0 - 3599e3));
      fs.writeFileSync(tfile(S(4)), user(st.withFrom(S(1), 'Lead', 'Old work'), now0 - 3600e3) + reply('ok', now0 - 3599e3));
      let records = [rec(S(1))];
      const { v, posts } = view(d, { records: () => records, shown: [S(1)] });
      await v._pass();
      const t1 = Date.now() + 5;
      fs.appendFileSync(tfile(S(3)), user(st.withFrom(S(1), 'Lead', 'Run the tests'), t1) + reply('Done.', t1 + 10));
      records = [rec(S(1)), rec(S(3)), rec(S(4))];
      await v._pass();
      await v._notify(Date.now() + activity.STABLE_MS + 10);
      const told = posts.splice(0);
      await v._notify(Date.now() + 120000);
      const again = posts.splice(0);
      v.dispose();
      const of = (list, id) => list.filter(([a, t]) => a === 'uds:/s01' && t.includes(`(${id}) finished its turn.`)).length;
      expect('a whole turn started by the supervisor and run after the window\'s first look, by a conversation listed '
        + 'only afterwards, reaches that supervisor once; a conversation whose last turn is older than that look is '
        + 'not reported',
      of(told, S(3)) === 1 && of(told, S(4)) === 0 && of(again, S(3)) === 0 && of(again, S(4)) === 0, { told, again });
    }

    /* Resuming a conversation, Claude Code records the notice of a background command the previous process left running
       without starting a turn with it (queueTranscriptOnly). The supervisor's plan names both conversations, so it is
       told of a turn either one ends, whoever started that turn. */
    const notice = (status, ms, extra) => row(Object.assign({ type: 'user', uuid: 'n' + ms, timestamp: new Date(ms).toISOString(),
      message: { role: 'user', content: `<task-notification>\n<task-id>b${ms}</task-id>\n<status>${status}</status>\n</task-notification>` },
      origin: { kind: 'task-notification' } }, extra || {}));
    const naming = (...ids) => (id) => (id === S(1) ? { nodes: ids.map((x) => ({ title: 'Wait for ' + x, state: 'waiting' })) } : null);
    {
      const d = fresh(), now0 = Date.now();
      st.setManaged(S(1), [S(3), S(4)], {}, { dir: d, now: 5 });
      for (const id of [S(3), S(4)]) fs.writeFileSync(tfile(id), user(st.withFrom(S(1), 'Lead', 'Watch the job'), now0 - 3600e3) + reply('Watching it.', now0 - 3599e3));
      let records = [rec(S(1))];
      const { v, posts } = view(d, { records: () => records, shown: [S(1)], deps: { readPlan: naming(S(3), S(4)) } });
      await v._pass();
      const t1 = Date.now() + 5;
      fs.appendFileSync(tfile(S(3)), notice('stopped', t1, { promptSource: 'system', queueTranscriptOnly: true, queueSkipAttachments: true }));
      fs.appendFileSync(tfile(S(4)), notice('completed', t1) + reply('The job is done.', t1 + 10));
      records = [rec(S(1)), rec(S(3)), rec(S(4))];
      await v._pass();
      await v._notify(Date.now() + activity.STABLE_MS + 10);
      const told = posts.splice(0);
      v.dispose();
      const of = (list, id) => list.filter(([a, t]) => a === 'uds:/s01' && t.includes(`(${id}) finished its turn.`)).length;
      expect('a notice Claude Code only recorded when it resumed a conversation is not a turn, so a conversation listed '
        + 'after the window\'s first look whose transcript gained only that row is not reported as having finished a turn; '
        + 'one whose transcript gained a real turn is reported',
      of(told, S(3)) === 0 && of(told, S(4)) === 1 && relay.turnBegan(tfile(S(3))).at === now0 - 3600e3, { told });
    }

    /* Background work that ends with no turn after it, as a `claude -p` worker's does, next to work whose end woke its
       conversation for a turn. */
    {
      const d = fresh(), now0 = Date.now();
      st.setManaged(S(1), [S(3), S(4)], {}, { dir: d, now: 5 });
      for (const id of [S(3), S(4)]) fs.writeFileSync(tfile(id), user(st.withFrom(S(1), 'Lead', 'Start the job'), now0 - 60000) + reply('Started it.', now0 - 59000));
      const acts = { [S(3)]: 'background', [S(4)]: 'background' };
      const records = [S(1), S(3), S(4)].map(rec);
      const { v, posts } = view(d, { records: () => records, shown: [S(1)], acts, deps: { readPlan: naming(S(3), S(4)) } });
      await v._pass();
      await v._pass();
      const t1 = Date.now();
      fs.appendFileSync(tfile(S(4)), notice('completed', t1) + reply('The job is done.', t1 + 10));
      acts[S(3)] = 'stopped';
      acts[S(4)] = 'stopped';
      await v._pass();
      await v._notify(Date.now() + activity.STABLE_MS + 10);
      const told = posts.splice(0);
      v.dispose();
      const text = told.filter(([a]) => a === 'uds:/s01').map(([, t]) => t).join('\n');
      expect('background work that ends with no turn after it is reported to the supervisor as such, and work that woke its '
        + 'conversation for a turn is reported as a finished turn',
      text.includes(`(${S(3)}): its background work has ended and no turn has run since, so it has not seen how that work ended.`)
        && !text.includes(`(${S(3)}) finished its turn.`) && text.includes(`(${S(4)}) finished its turn.`), { told });
    }

    /* A turn the supervisor's message began, still waiting for its first reply when a pass finds the conversation idle,
       as `claude agents` can report it for a while after a turn begins. */
    {
      const d = fresh(), now0 = Date.now();
      st.setManaged(S(1), [S(3)], {}, { dir: d, now: 5 });
      fs.writeFileSync(tfile(S(3)), user(st.withFrom(S(1), 'Lead', 'Earlier'), now0 - 3600e3) + reply('ok', now0 - 3599e3));
      const records = [rec(S(1)), rec(S(3))];
      const { v, posts } = view(d, { records: () => records, shown: [S(1)] });
      await v._pass();
      fs.appendFileSync(tfile(S(3)), user(st.withFrom(S(1), 'Lead', 'Publish it'), Date.now() + 5));
      await v._pass();
      await v._notify(Date.now() + activity.STABLE_MS + 10);
      const early = posts.splice(0);
      fs.appendFileSync(tfile(S(3)), reply('Published.', Date.now()));
      await v._pass();
      await v._notify(Date.now() + 120000);
      const later = posts.splice(0);
      v.dispose();
      const of = (list) => list.filter(([a, t]) => a === 'uds:/s01' && t.includes(`(${S(3)}) finished its turn.`)).length;
      expect('a turn that has begun but has no reply yet is not reported as finished; after its reply is written it is reported once',
        of(early) === 0 && of(later) === 1, { early, later });
    }

    /* "All, including new ones": a conversation dropped from the list is forgotten there too. */
    {
      const d = fresh();
      st.setManaged(S(1), [S(3)], {}, { dir: d, now: 5, every: true });
      fs.writeFileSync(path.join(d, 'windows', '999993.json'), JSON.stringify({ at: Date.now(), name: 'other', sessions: [S(3)] }));
      const records = [S(1), S(3)].map(rec);
      const { v } = view(d, { records: () => records, shown: [S(1)] });
      await v._pass();
      const t0 = Date.now();
      fs.writeFileSync(path.join(d, 'windows', '999993.json'), JSON.stringify({ at: Date.now(), name: 'other', sessions: [] }));
      v._syncEvery(t0);
      const absent = v._absentSince().size;
      v._syncEvery(t0 + 10 * 60000 + 1);
      const gone = v._absentSince().size, list = st.read(d)[S(1)].manages;
      v.dispose();
      expect('a conversation that has been out of every window long enough is removed from the list of a supervisor '
        + 'set to "All, including new ones", and its absence is no longer tracked', absent === 1 && gone === 0 && !list.includes(S(3)), { absent, gone, list });
    }
  } catch (e) {
    cases.push(['the checks of a pass ran to the end', false, String((e && e.stack) || e)]);
  } finally {
    global.setInterval = realInterval;
    process.stdout.write(JSON.stringify(cases));
    fs.rmSync(root, { recursive: true, force: true });
  }
})();
