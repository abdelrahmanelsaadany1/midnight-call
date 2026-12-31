export default {
  id: 'paid-twice-at-dawn', title: 'Paid twice at dawn', category: 'Banking', level: 'hard',
  site: 'Quillmere Payroll', symptom: 'On pay day some staff receive their salary two times.',
  says: { who: 'Marek, finance lead', text: 'We run two servers and both start the pay run. Two servers must mean two payments.' },
  family: 'lock expires early', clue: 'second holder before first frees', bugName: 'Lock lease expiry', goal: 'staff paid once',
  meter: { label: 'Staff paid twice', max: 10 }, idLike: '\\b(S-[0-9]+|server-[a-z])\\b',
  start: 18000000, lasts: 400000, slowest: 250000,
  tools: ['cache.setIfNew(key, value, ttl) returns true or false', 'cache.set(key, value, ttl)', 'cache.remove(key)', 'db.find(table, id)', 'db.all(table, where)', 'db.update(table, id, change, onlyIf) returns 0 or 1', 'bank(staffId, amount)', 'setInterval(fn, ms), clearInterval(timer)'],
  files: {
    'lock.js': { fn: 'takeLock', code: `async function takeLock(name, owner) {
  const key = "lock:" + name;
  const got = await cache.setIfNew(key, owner, 30000);
  if (!got) return null;
  log.info(owner + " holds " + name + " for 30 s");

  return async function free() {
    await cache.remove(key);
    log.info(owner + " freed " + name);
  };
}` },
    'payout.js': { fn: 'payout', code: `async function payout(server, day) {
  const staff = await db.all("staff", {});

  for (const person of staff) {
    if (person.paidOn === day) continue;

    await bank(person.id, person.pay);
    await db.update("staff", person.id, { paidOn: day });
    log.info(server + " paid " + person.id + " " + person.pay);
  }
}` },
    'schedule.js': { fn: 'tick', code: `async function tick(server, day) {
  const run = await db.find("runs", day);
  if (run.done) {
    log.info(server + " sees pay run " + day + " is done");
    return "done";
  }

  const free = await takeLock("pay-run:" + day, server);
  if (!free) {
    log.info(server + " finds the pay run busy, leaves");
    return "busy";
  }

  log.info(server + " starts pay run " + day);
  await payout(server, day);
  await db.update("runs", day, { done: true });
  await free();
  return "ran";
}` },
  },
  // ms is how long the bank takes for one payment that night.
  variants: [
    { seed: 6, n: 15, ms: 3000, num: 20, day: '2031-03-28', order: ['server-a', 'server-b'], again: 31000 },
    { seed: 33, n: 18, ms: 4000, num: 140, day: '2031-04-25', order: ['server-b', 'server-a'], again: 33000 },
    { seed: 90, n: 16, ms: 10000, num: 305, day: '2031-05-30', order: ['server-a', 'server-b'], again: 32000 },
  ],
  sim(kit, app) {
    const v = kit.variant, staff = Array.from({ length: v.n }, (_, i) => ({ id: 'S-' + (v.num + i), pay: 900 + (i * 137 + v.num) % 800, paidOn: null }));
    const db = kit.db({ tables: { staff, runs: [{ id: v.day, done: false }] } });
    const cache = kit.cache(), leases = [];
    const inner = cache.for();
    const watched = {
      get: k => inner.get(k), remove: k => inner.remove(k),
      set: (k, x, ttl) => { leases.push({ k, ttl }); return inner.set(k, x, ttl); },
      setIfNew: (k, x, ttl) => { leases.push({ k, ttl }); return inner.setIfNew(k, x, ttl); },
    };
    const bank = kit.remote({ ms: v.ms, work: (a, ledger) => { ledger.push(a); if (ledger.filter(p => p.id === a.id).length === 2) kit.say('ERROR', 'bank alert: ' + a.id + ' received a second salary today'); return { ok: true }; } });
    const send = bank.for();
    const times = id => bank.ledger.filter(p => p.id === id).length;
    return {
      give: { db, cache: { for: () => watched }, bank: (id, amount) => send({ id, amount }) },
      meter: () => staff.filter(s => times(s.id) > 1).length,
      good: () => [staff.filter(s => times(s.id) === 1).length, staff.length],
      play() {
        const [one, two] = v.order;
        const ticks = [[one, 0], [two, 1000], [two, v.again], [one, v.again * 2], [two, v.again * 3], [one, v.again * 6]];
        ticks.forEach(([server, ms], i) => kit.visit(server + ' check ' + (i + 1), ms, () => app.tick(server, v.day)));
      },
      check() {
        const paid = db.rows('staff'), long = leases.filter(l => String(l.k).includes('lock') && !(l.ttl > 0 && l.ttl <= 120000));
        return [
          { kind: 'safe', name: 'Nobody was paid twice', bad: staff.filter(s => times(s.id) > 1).map(s => s.id + ' was paid ' + times(s.id) + ' times') },
          { kind: 'works', name: 'Everyone was paid, the right amount', bad: staff.filter(s => !bank.ledger.some(p => p.id === s.id && p.amount === s.pay)).map(s => s.id + ' was not paid') },
          { kind: 'works', name: 'The staff list shows who was paid', bad: paid.filter(s => s.paidOn !== v.day).map(s => s.id + ' is not marked as paid') },
          { kind: 'works', name: 'The pay run is marked done', bad: db.rows('runs')[0].done ? [] : ['the pay run is still open'] },
          { kind: 'safe', name: 'A dead server cannot block pay for over 2 minutes', bad: long.length ? ['a lock was set to last too long, or forever'] : [] },
          { kind: 'works', name: 'The lock is free after the work', bad: cache.keys().filter(k => String(k).includes('lock')).map(k => k + ' is still held') },
        ];
      },
    };
  },
  hints: ['Find one person paid twice. Which server paid each time, and when did that server start?', 'Look at how long the lock is held, and how long the whole pay run takes.', 'A lock with a time limit must be kept alive while its owner is still working.'],
  explain: 'The lock lasted 30 seconds but the pay run took longer. The second server found no lock, started its own run, and both paid the people left on the list. Two servers were fine as long as the lock stayed with the first one.',
  fix: { 'lock.js': `async function takeLock(name, owner) {
  const key = "lock:" + name;
  const got = await cache.setIfNew(key, owner, 30000);
  if (!got) return null;
  log.info(owner + " holds " + name + " for 30 s");

  const beat = setInterval(
    () => cache.set(key, owner, 30000), 10000);
  return async function free() {
    clearInterval(beat);
    await cache.remove(key);
    log.info(owner + " freed " + name);
  };
}` },
  alsoFixes: [
    { why: 'claim each person before paying', 'payout.js': `async function payout(server, day) {
  const staff = await db.all("staff", {});
  for (const person of staff) {
    if (person.paidOn === day) continue;
    const mine = await db.update("staff", person.id,
      { paidOn: day }, { paidOn: person.paidOn });
    if (!mine) continue;
    await bank(person.id, person.pay);
    log.info(server + " paid " + person.id + " " + person.pay);
  }
}` },
    { why: 'renew the lock after each payment', 'payout.js': `async function payout(server, day) {
  const staff = await db.all("staff", {});
  for (const person of staff) {
    if (person.paidOn === day) continue;
    await cache.set("lock:pay-run:" + day, server, 30000);
    await bank(person.id, person.pay);
    await db.update("staff", person.id, { paidOn: day });
  }
}` },
  ],
  fakes: [
    { why: 'a somewhat longer lock', 'lock.js': `async function takeLock(name, owner) {
  const key = "lock:" + name;
  if (!await cache.setIfNew(key, owner, 90000)) return null;
  return () => cache.remove(key);
}` },
    { why: 'a lock that never ends', 'lock.js': `async function takeLock(name, owner) {
  const key = "lock:" + name;
  if (!await cache.setIfNew(key, owner)) return null;
  return () => cache.remove(key);
}` },
    { why: 'look again before paying', 'payout.js': `async function payout(server, day) {
  const staff = await db.all("staff", {});
  for (const person of staff) {
    const now = await db.find("staff", person.id);
    if (now.paidOn === day) continue;
    await bank(person.id, person.pay);
    await db.update("staff", person.id, { paidOn: day });
  }
}` },
    { why: 'keep renewing and never stop', 'lock.js': `async function takeLock(name, owner) {
  const key = "lock:" + name;
  if (!await cache.setIfNew(key, owner, 30000)) return null;
  setInterval(() => cache.set(key, owner, 30000), 10000);
  return () => cache.remove(key);
}` },
  ],
};
