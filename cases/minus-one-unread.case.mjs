export default {
  id: 'minus-one-unread', title: 'Minus one unread message', category: 'Chat', level: 'medium',
  site: 'Kettle Chat', symptom: 'The unread number on some phones goes wrong, sometimes even below zero.',
  says: { who: 'Ines, nurse', text: 'My app says I have minus one message. I did not know that was possible. Is the drawing broken?' },
  family: 'repeated event counted twice', clue: 'same event id twice', bugName: 'Non-idempotent event handler', goal: 'badges correct',
  meter: { label: 'Badges below zero', max: 4 }, idLike: '\\b[eu][0-9]+\\b',
  start: 36000000, lasts: 60000,
  tools: ['db.find(table, id)', 'db.insert(table, row) throws if the id exists', 'db.update(table, id, change)', 'phone(user, number)'],
  files: {
    'badge.js': { fn: 'drawBadge', code: `async function drawBadge(user) {
  const row = await db.find("counts", user);

  if (row.unread < 0) {
    log.error("cannot draw " + row.unread + " for " + user);
    return;
  }

  await phone(user, row.unread);
  log.info(user + " badge shows " + row.unread);
}` },
    'events.js': { fn: 'onEvent', code: `async function onEvent(event) {
  log.info("got " + event.id + ": " + event.type +
    " for " + event.user);
  await applyEvent(event);

  try {
    await drawBadge(event.user);
  } catch (e) {
    log.warn(event.id + " not finished: " + e.message);
    throw e; // the queue will send it again
  }
}` },
    'unread.js': { fn: 'applyEvent', code: `async function applyEvent(event) {
  const row = await db.find("counts", event.user);
  const step = event.type === "read" ? -1 : 1;
  const unread = row.unread + step;

  await db.update("counts", event.user, { unread });
  log.info(event.user + " unread " + row.unread +
    " -> " + unread);
}` },
  },
  // flow: [event, user, type, what goes wrong]. "push": the phone is not reached. "again": sent twice.
  variants: [
    { seed: 5, start: { u14: 2, u27: 1, u33: 3, u48: 0 }, flow: [['e201', 'u14', 'read'], ['e202', 'u48', 'new'], ['e203', 'u27', 'read', 'push'], ['e204', 'u33', 'read', 'again'], ['e205', 'u14', 'new'], ['e206', 'u48', 'read'], ['e207', 'u33', 'new', 'push']] },
    { seed: 31, start: { u61: 1, u72: 4, u85: 0 }, flow: [['e510', 'u72', 'read'], ['e511', 'u85', 'new', 'again'], ['e512', 'u61', 'read', 'again'], ['e513', 'u72', 'new'], ['e514', 'u85', 'read'], ['e515', 'u72', 'read', 'push']] },
    { seed: 67, start: { u19: 0, u52: 2, u90: 1 }, flow: [['e830', 'u19', 'new', 'push'], ['e831', 'u90', 'read'], ['e832', 'u52', 'read', 'push'], ['e833', 'u52', 'read'], ['e834', 'u19', 'read', 'again'], ['e835', 'u90', 'new']] },
  ],
  sim(kit, app) {
    const { start, flow } = kit.variant;
    const users = Object.keys(start);
    const db = kit.db({ tables: { counts: users.map(id => ({ id, unread: start[id] })), seen: [] } });
    const flaky = new Set(flow.filter(f => f[3] === 'push').map(f => f[1]));
    const failed = new Set();
    const shown = {};
    const push = kit.remote({
      plan: a => {
        if (!flaky.has(a.user) || failed.has(a.user) || !a.broken) return {};
        failed.add(a.user);
        return { fail: 'phone of ' + a.user + ' did not answer' };
      },
      work: a => { shown[a.user] = a.number; return { ok: true }; },
    });
    const call = push.for();
    const broken = new Set();
    const phone = async (user, number) => { await call({ user, number, broken: broken.has(user) }); };
    const queue = kit.queue({}, (m, n) => app.onEvent(m, n));
    const sender = queue.for();
    const truth = user => start[user] + flow.filter(f => f[1] === user).reduce((n, f) => n + (f[2] === 'read' ? -1 : 1), 0);
    const count = user => db.rows('counts').find(r => r.id === user).unread;
    const touched = users.filter(u => flow.some(f => f[1] === u));
    let low = false;
    return {
      give: { db, phone },
      meter: () => db.rows('counts').filter(r => r.unread < 0).length,
      good: () => [touched.filter(u => count(u) === truth(u) && shown[u] === truth(u)).length, touched.length],
      play() {
        flow.forEach(([id, user, type, trouble], i) => {
          const event = { id, user, type };
          kit.at(i * 600, () => { if (trouble === 'push') broken.add(user); sender.push(event); });
          if (trouble === 'again') kit.at(i * 600 + 250, () => sender.push(event));
          kit.at(i * 600 + 500, () => {
            if (count(user) < 0 && !low) { low = true; kit.say('WARN', user + ' sent a screenshot: unread ' + count(user)); }
          });
        });
      },
      check() {
        return [
          { kind: 'works', name: 'Each unread count is right', bad: users.filter(u => count(u) !== truth(u)).map(u => u + ' has ' + count(u) + ' unread, the right number is ' + truth(u)) },
          { kind: 'works', name: 'Each phone shows the right number', bad: touched.filter(u => shown[u] !== truth(u)).map(u => u + ' shows ' + (shown[u] ?? 'nothing') + ', the right number is ' + truth(u)) },
          { kind: 'safe', name: 'No event was given up', bad: queue.dead.map(e => e.id + ' was dropped') },
        ];
      },
    };
  },
  hints: ['Follow one user with a strange number. Read every line for them from the start.', 'Look at the event ids. Did the queue hand out one of them more than once?', 'A queue may deliver the same event again. The work must notice an id it has already done.'],
  explain: 'The queue can deliver one event more than once, and each delivery changed the count again. A handler must remember the event ids it has already counted.',
  fix: { 'unread.js': `async function applyEvent(event) {
  try { await db.insert("seen", { id: event.id }); }
  catch { return; }
  const row = await db.find("counts", event.user);
  const step = event.type === "read" ? -1 : 1;
  const unread = row.unread + step;

  await db.update("counts", event.user, { unread });
  log.info(event.user + " unread " + row.unread +
    " -> " + unread);
}` },
  alsoFixes: [
    { why: 'remember ids in memory', 'events.js': `const done = new Set();

async function onEvent(event) {
  if (!done.has(event.id)) {
    done.add(event.id);
    await applyEvent(event);
  }
  await drawBadge(event.user);
}` },
    { why: 'keep the ids on the count row', 'unread.js': `async function applyEvent(event) {
  const row = await db.find("counts", event.user);
  const ids = row.ids || [];
  if (ids.includes(event.id)) return;
  const step = event.type === "read" ? -1 : 1;

  await db.update("counts", event.user,
    { unread: row.unread + step, ids: [...ids, event.id] });
}` },
  ],
  fakes: [
    { why: 'never below zero', 'unread.js': `async function applyEvent(event) {
  const row = await db.find("counts", event.user);
  const step = event.type === "read" ? -1 : 1;
  const unread = Math.max(0, row.unread + step);
  await db.update("counts", event.user, { unread });
}` },
    { why: 'never ask the queue to retry', 'events.js': `async function onEvent(event) {
  await applyEvent(event);
  try { await drawBadge(event.user); }
  catch (e) { log.warn(e.message); }
}` },
    { why: 'skip only queue retries', 'events.js': `async function onEvent(event, attempt) {
  if (attempt === 1) await applyEvent(event);
  await drawBadge(event.user);
}` },
  ],
};
