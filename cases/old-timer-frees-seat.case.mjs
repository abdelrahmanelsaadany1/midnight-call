export default {
  id: 'old-timer-frees-seat', title: 'Seat gone before I could pay', category: 'Travel', level: 'hard',
  site: 'Nimbus Coaches', symptom: 'Some travellers lose their seat while they are still paying for it.',
  says: { who: 'Jonas, station clerk', text: 'She was quick, I watched her. The screen still said the hold expired, and someone else has the seat.' },
  family: 'old timer still active', clue: 'release comes too soon after a new hold', bugName: 'Stale timer', goal: 'seats ending up with the right person',
  meter: { label: 'Refused at payment', max: 3 }, idLike: '\\bP[0-9]{2}\\b',
  start: 64800000, lasts: 1500000,
  tools: ['db.find(table, id)', 'db.update(table, id, change, onlyIf) returns 0 or 1', 'hold(user, seat)', 'card(user, amount)', 'setTimeout(fn, ms) returns a timer', 'clearTimeout(timer)'],
  files: {
    'choose.js': { fn: 'choose', code: `async function choose(user, seat) {
  const row = await db.find("seats", seat);

  if (row.sold || (row.holder && row.holder !== user)) {
    log.warn(user + ": seat " + seat + " is not free");
    return { ok: false };
  }

  await hold(user, seat);
  return { ok: true };
}` },
    'hold.js': { fn: 'hold', code: `async function hold(user, seat) {
  await db.update("seats", seat, { holder: user });

  setTimeout(async () => {
    const mine = { holder: user, sold: false };
    const free = { holder: null };
    const done = await db.update("seats", seat, free, mine);
    if (done) log.info("seat " + seat + " free, was " + user);
  }, 10 * 60 * 1000);

  log.info("seat " + seat + " held 10 min for " + user);
}` },
    'pay.js': { fn: 'pay', code: `async function pay(user, seat) {
  const row = await db.find("seats", seat);

  if (row.holder !== user) {
    log.error(user + ": hold expired on seat " + seat);
    return { ok: false };
  }

  await card(user, row.price);
  await db.update("seats", seat, { sold: true });
  log.info(user + ": paid " + row.price + " for seat " + seat);
  return { ok: true };
}` },
  },
  variants: [
    { seed: 4, seats: ['4A', '7C', '2D', '9B', '5F', '11A'], base: 12, again: 8 },
    { seed: 27, seats: ['8D', '3B', '12C', '1A', '6E', '10F'], base: 40, again: 7 },
    { seed: 63, seats: ['10B', '2A', '6D', '13C', '4E', '8F'], base: 71, again: 9 },
  ],
  sim(kit, app) {
    const { seats, base, again } = kit.variant, [s1, s2, s3, s4, s5, s6] = seats, min = 60000;
    const db = kit.db({ tables: { seats: seats.map((id, i) => ({ id, price: 18 + i * 3, holder: null, sold: false })) } });
    const bank = kit.remote({ work: (a, ledger) => { ledger.push(a); return { ok: true }; } });
    const card = { for: () => { const call = bank.for(); return (user, amount) => call({ user, amount }); } };
    const user = i => 'P' + (base + i);
    // [traveller, seat, minutes, what, should it work]
    const plan = [
      [0, s1, 0, 'choose', true], [1, s2, 1, 'choose', true], [2, s3, 2, 'choose', true], [3, s4, 3, 'choose', true],
      [4, s5, 4, 'choose', true], [2, s3, 4.5, 'pay', true], [3, s4, 5, 'choose', true], [5, s6, 5.5, 'choose', true],
      [6, s3, 6, 'choose', false], [0, s1, again, 'choose', true], [5, s6, again + 1, 'choose', true],
      [7, s1, 10.5, 'choose', false], [7, s1, 11, 'pay', false], [0, s1, 11.8, 'pay', true], [8, s2, 12, 'choose', true],
      [8, s2, 13, 'pay', true], [4, s5, 13.5, 'pay', true], [9, s4, 14, 'choose', false], [5, s6, 15.6, 'pay', true],
      [10, s4, 16.5, 'choose', true], [10, s4, 17, 'pay', true],
    ].map(([who, seat, at, what, ok]) => ({ user: user(who), seat, at, what, ok }));
    const paid = v => v.what === 'pay' && v.ok;
    const refused = () => plan.filter(v => v.what === 'pay' && v.a?.value?.ok === false).length;
    const owner = seat => plan.find(v => v.seat === seat && paid(v))?.user;
    const right = seat => { const r = db.rows('seats').find(r => r.id === seat); return r.sold === true && r.holder === owner(seat); };
    return {
      give: { db, card }, meter: refused,
      good: () => [seats.filter(right).length, seats.length],
      play() {
        const chose = {};
        for (const v of plan) {
          const key = v.user + v.seat;
          v.a = kit.visit(v.user + ' ' + v.what, v.at * min, v.what === 'choose'
            ? async () => (chose[key] = await app.choose(v.user, v.seat))
            : () => chose[key]?.ok ? app.pay(v.user, v.seat) : null);
        }
      },
      check() {
        const money = seat => bank.ledger.filter(p => plan.some(v => v.seat === seat && v.what === 'pay' && v.user === p.user));
        return [
          { kind: 'works', name: 'A hold lasts 10 minutes after choosing', bad: plan.filter(v => paid(v) && v.a.value?.ok !== true).map(v => v.user + ' chose seat ' + v.seat + ' in time but could not pay') },
          { kind: 'safe', name: 'A held seat is not given away', bad: plan.filter(v => v.what === 'choose' && !v.ok && v.a.value?.ok !== false).map(v => v.user + ' got seat ' + v.seat + ' while another held it') },
          { kind: 'works', name: 'An unpaid seat becomes free again', bad: plan.filter(v => v.what === 'choose' && v.ok && v.a.value?.ok !== true).map(v => v.user + ' could not choose seat ' + v.seat) },
          { kind: 'safe', name: 'Each seat was charged at most once', bad: seats.filter(s => money(s).length > 1).map(s => 'seat ' + s + ' was paid ' + money(s).length + ' times') },
          { kind: 'works', name: 'Each buyer paid and owns the seat', bad: seats.filter(s => !right(s) || money(s).length !== 1 || money(s)[0].amount !== db.rows('seats').find(r => r.id === s).price).map(s => 'seat ' + s + ' has the wrong owner or payment') },
        ];
      },
    };
  },
  hints: ['Take one seat where the hold expired. Write down every time it was held and released.', 'How many minutes passed between the last "held" line and the "released" line?', 'Each call to setTimeout makes its own timer. A newer one does not replace an older one.'],
  explain: 'Choosing the seat again started a second 10 minute timer, but the first one kept running. The old timer released the new hold early. Cancel the old timer before starting a new one.',
  fix: { 'hold.js': `const timers = new Map();

async function hold(user, seat) {
  await db.update("seats", seat, { holder: user });

  clearTimeout(timers.get(seat));
  timers.set(seat, setTimeout(async () => {
    const mine = { holder: user, sold: false };
    const free = { holder: null };
    const done = await db.update("seats", seat, free, mine);
    if (done) log.info("seat " + seat + " free, was " + user);
  }, 10 * 60 * 1000));

  log.info("seat " + seat + " held 10 min for " + user);
}` },
  alsoFixes: [
    { why: 'save the hold time in the row', 'hold.js': `async function hold(user, seat) {
  const since = Date.now();
  await db.update("seats", seat, { holder: user, since });

  setTimeout(async () => {
    const mine = { holder: user, sold: false, since };
    await db.update("seats", seat, { holder: null }, mine);
  }, 10 * 60 * 1000);
}` },
    { why: 'number each hold', 'hold.js': `const latest = {};

async function hold(user, seat) {
  const n = latest[seat] = (latest[seat] || 0) + 1;
  await db.update("seats", seat, { holder: user });

  setTimeout(async () => {
    if (latest[seat] !== n) return;
    const mine = { holder: user, sold: false };
    await db.update("seats", seat, { holder: null }, mine);
  }, 10 * 60 * 1000);
}` },
  ],
  fakes: [
    { why: 'never release', 'hold.js': `async function hold(user, seat) {
  await db.update("seats", seat, { holder: user });
}` },
    { why: 'a longer hold', 'hold.js': `async function hold(user, seat) {
  await db.update("seats", seat, { holder: user });
  setTimeout(async () => {
    const mine = { holder: user, sold: false };
    await db.update("seats", seat, { holder: null }, mine);
  }, 20 * 60 * 1000);
}` },
    { why: 'do not hold again', 'choose.js': `async function choose(user, seat) {
  const row = await db.find("seats", seat);
  if (row.sold || (row.holder && row.holder !== user)) {
    return { ok: false };
  }
  if (!row.holder) await hold(user, seat);
  return { ok: true };
}` },
    { why: 'skip the check at payment', 'pay.js': `async function pay(user, seat) {
  const row = await db.find("seats", seat);
  await card(user, row.price);
  await db.update("seats", seat, { sold: true, holder: user });
  return { ok: true };
}` },
  ],
};
