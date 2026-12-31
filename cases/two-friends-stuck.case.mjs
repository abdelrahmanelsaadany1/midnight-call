export default {
  id: 'two-friends-stuck', title: 'Two friends, both stuck', category: 'Banking', level: 'hard',
  site: 'Cobble Wallet', symptom: 'Now and then a transfer spins forever, and later ones get stuck too.',
  says: { who: 'Sofia, support lead', text: 'The database must be too slow. The watchdog keeps saying the wait is too long.' },
  family: 'deadlock', clue: 'each holds what the other wants', bugName: 'Deadlock', goal: 'transfers finished',
  meter: { label: 'Transfers hanging over 3 s', max: 5 }, idLike: '\\b(TR-[0-9]+|AC-[0-9]+)\\b',
  start: 68400000, lasts: 60000,
  tools: ['db.lock(key) waits its turn, returns a function that unlocks (no time limit)', 'db.find(table, id)', 'db.insert(table, row)', 'db.update(table, id, change, onlyIf) returns 0 or 1'],
  files: {
    'request.js': { fn: 'request', code: `async function request(id, from, to, amount) {
  await db.insert("requests", { id, done: false });
  log.info(id + " asks " + amount + ": " + from + " to " + to);

  const ok = await watch(id,
    () => transfer(id, from, to, amount));

  await db.update("requests", id, { done: true });
  return { ok };
}` },
    'transfer.js': { fn: 'transfer', code: `async function transfer(id, from, to, amount) {
  const freeOne = await db.lock("account:" + from);
  log.info(id + " holds " + from + ", wants " + to);
  await db.insert("audit", { id, from, to });

  const freeTwo = await db.lock("account:" + to);
  log.info(id + " holds " + to + " too");
  const a = await db.find("accounts", from);
  const b = await db.find("accounts", to);

  const ok = a.balance >= amount;
  if (ok) {
    const less = a.balance - amount;
    await db.update("accounts", from, { balance: less });
    const more = b.balance + amount;
    await db.update("accounts", to, { balance: more });
    log.info(id + " done, moved " + amount);
  } else {
    log.info(id + " refused, " + from + " has " + a.balance);
  }

  freeTwo();
  freeOne();
  return ok;
}` },
    'watchdog.js': { fn: 'watch', code: `async function watch(id, work) {
  const alarm = setTimeout(() => {
    log.error(id + " database wait too long (over 5 s)");
  }, 5000);

  const result = await work();
  clearTimeout(alarm);
  return result;
}` },
  },
  // Each move is [from, to, amount, start in ms].
  variants: [
    { seed: 8, n: 4100, acc: ['AC-58', 'AC-21', 'AC-93', 'AC-37', 'AC-64'], moves: [[0, 1, 20, 0], [2, 3, 35, 900], [1, 0, 10, 1800], [4, 2, 900, 2700], [0, 3, 25, 4000], [3, 0, 40, 4004], [4, 2, 15, 6000], [2, 0, 30, 7500], [1, 4, 45, 8200], [3, 1, 5, 9000]] },
    { seed: 29, n: 7200, acc: ['AC-12', 'AC-75', 'AC-46', 'AC-89', 'AC-30'], moves: [[3, 4, 50, 0], [2, 0, 15, 800], [2, 0, 25, 803], [1, 2, 30, 2500], [2, 1, 45, 2503], [4, 0, 700, 4000], [0, 3, 20, 5000], [2, 4, 10, 6500], [0, 1, 35, 7000]] },
    { seed: 57, n: 2600, acc: ['AC-84', 'AC-19', 'AC-52', 'AC-07', 'AC-68'], moves: [[0, 4, 10, 0], [1, 2, 20, 1500], [2, 3, 30, 1503], [3, 1, 40, 1506], [4, 0, 55, 3500], [0, 4, 5, 3503], [3, 4, 800, 5000], [2, 0, 15, 6000], [4, 1, 25, 7000]] },
  ],
  sim(kit, app) {
    const v = kit.variant;
    const db = kit.db({ tables: { accounts: v.acc.map(id => ({ id, balance: 300 })), requests: [], audit: [] } });
    const moves = v.moves.map(([f, t, amount, ms], i) => ({ id: 'TR-' + (v.n + i), from: v.acc[f], to: v.acc[t], amount, ms, should: amount <= 300 }));
    const hanging = () => moves.filter(m => m.a && m.a.end === null && m.a.start > 0 && kit.now() - m.a.start > 3000).length;
    const want = () => { const bal = Object.fromEntries(v.acc.map(id => [id, 300])); for (const m of moves) if (m.should) { bal[m.from] -= m.amount; bal[m.to] += m.amount; } return bal; };
    return {
      give: { db }, meter: hanging,
      good: () => [moves.filter(m => m.a?.value?.ok === m.should).length, moves.length],
      play() {
        moves.forEach(m => { m.a = kit.visit(m.id, m.ms, () => app.request(m.id, m.from, m.to, m.amount)); });
        kit.at(20000, () => { for (const m of moves) if (m.a.end === null) kit.say('ERROR', m.id + ': the customer is still waiting after ' + Math.round((kit.now() - m.a.start) / 1000) + ' s'); });
      },
      check() {
        const bal = want(), rows = db.rows('accounts'), reqs = db.rows('requests');
        return [
          { kind: 'safe', name: 'Every balance is right', bad: rows.filter(a => a.balance !== bal[a.id]).map(a => a.id + ' has ' + a.balance + ', it should have ' + bal[a.id]) },
          { kind: 'works', name: 'Each transfer was answered truthfully', bad: moves.filter(m => m.a.value?.ok !== m.should).map(m => m.id + (m.should ? ' did not go through' : ' should have been refused')) },
          { kind: 'works', name: 'Every request is closed', bad: moves.filter(m => !reqs.some(r => r.id === m.id && r.done)).map(m => m.id + ' is still open') },
        ];
      },
    };
  },
  hints: ['Find the first transfer that never says done. What does it hold, and what does it want?', 'Who holds the account it wants? Look at what that one wants.', 'If everybody takes locks in the same order, no two can wait for each other.'],
  explain: 'Two transfers in opposite directions each locked their sender first, then waited for the account the other one held. Neither could ever finish, and everything needing those accounts queued behind them. The database was not slow.',
  fix: { 'transfer.js': `async function transfer(id, from, to, amount) {
  const [first, second] = [from, to].sort();
  const freeOne = await db.lock("account:" + first);
  log.info(id + " holds " + first + ", wants " + second);
  await db.insert("audit", { id, from, to });

  const freeTwo = await db.lock("account:" + second);
  log.info(id + " holds " + second + " too");
  const a = await db.find("accounts", from);
  const b = await db.find("accounts", to);

  const ok = a.balance >= amount;
  if (ok) {
    const less = a.balance - amount;
    await db.update("accounts", from, { balance: less });
    const more = b.balance + amount;
    await db.update("accounts", to, { balance: more });
    log.info(id + " done, moved " + amount);
  } else {
    log.info(id + " refused, " + from + " has " + a.balance);
  }

  freeTwo();
  freeOne();
  return ok;
}` },
  alsoFixes: [
    { why: 'one gate for the whole bank', 'request.js': `async function request(id, from, to, amount) {
  await db.insert("requests", { id, done: false });
  const free = await db.lock("all-transfers");
  let ok;
  try {
    ok = await watch(id, () => transfer(id, from, to, amount));
  } finally { free(); }
  await db.update("requests", id, { done: true });
  return { ok };
}` },
    { why: 'no locks, safe updates with retry', 'transfer.js': `async function transfer(id, from, to, amount) {
  async function add(account, change) {
    while (true) {
      const row = await db.find("accounts", account);
      const balance = row.balance + change;
      if (balance < 0) return false;
      const old = { balance: row.balance };
      if (await db.update("accounts", account, { balance }, old)) {
        return true;
      }
    }
  }
  if (!await add(from, -amount)) return false;
  await add(to, amount);
  return true;
}` },
  ],
  fakes: [
    { why: 'give up after a few seconds', 'request.js': `async function request(id, from, to, amount) {
  await db.insert("requests", { id, done: false });
  const ok = await Promise.race([
    watch(id, () => transfer(id, from, to, amount)),
    sleep(5000).then(() => false),
  ]);
  await db.update("requests", id, { done: true });
  return { ok };
}` },
    { why: 'remove the locks', 'transfer.js': `async function transfer(id, from, to, amount) {
  const a = await db.find("accounts", from);
  const b = await db.find("accounts", to);
  if (a.balance < amount) return false;
  await db.update("accounts", from, { balance: a.balance - amount });
  await db.update("accounts", to, { balance: b.balance + amount });
  return true;
}` },
    { why: 'lock only the sender', 'transfer.js': `async function transfer(id, from, to, amount) {
  const free = await db.lock("account:" + from);
  const a = await db.find("accounts", from);
  const b = await db.find("accounts", to);
  const ok = a.balance >= amount;
  if (ok) {
    await db.update("accounts", from, { balance: a.balance - amount });
    await db.update("accounts", to, { balance: b.balance + amount });
  }
  free();
  return ok;
}` },
  ],
};
