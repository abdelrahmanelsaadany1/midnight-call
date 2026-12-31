export default {
  id: 'hold-ends-at-once', title: 'The basket empties too soon', category: 'Tickets', level: 'medium',
  site: 'Copperfield Playhouse', symptom: 'Guests lose the seat in their basket long before the ten minutes are over.',
  says: { who: 'Meera, box office', text: 'People say they picked a seat, took out their card, and it was already gone. We promise ten minutes.' },
  family: 'unit mismatch', clue: 'two numbers of very different size', bugName: 'Seconds and milliseconds', goal: 'guests treated correctly',
  meter: { label: 'Payments refused', max: 6 }, idLike: 'G-[0-9]+',
  start: Date.UTC(2027, 4, 12, 18, 0, 0), lasts: 1200000,
  tools: ['db.find(table, id)', 'db.all(table, where)', 'db.update(table, id, change, onlyIf) returns 0 or 1', 'card({ who, amount })'],
  files: {
    'hold.js': { fn: 'hold', code: `async function hold(id, seat) {
  const until = Math.floor(Date.now() / 1000) + 10 * 60;
  const free = { holder: null, sold: false };
  const change = { holder: id, until };
  const got = await db.update("seats", seat, change, free);

  if (!got) {
    log.warn(id + " cannot hold " + seat + ", it is not free");
    return { ok: false };
  }

  log.info(id + " holds seat " + seat + " until " + until);
  return { ok: true };
}` },
    'pay.js': { fn: 'pay', code: `async function pay(id, seat) {
  const row = await db.find("seats", seat);

  if (row.holder !== id) {
    log.error(id + " has no hold on " + seat + ", not paid");
    return { ok: false };
  }

  await card({ who: id, amount: row.price });
  await db.update("seats", seat, { sold: true });
  log.info(id + " paid " + row.price + " for seat " + seat);
  return { ok: true };
}` },
    'sweep.js': { fn: 'sweep', code: `async function sweep() {
  const now = Date.now();
  const seats = await db.all("seats", { sold: false });

  for (const s of seats) {
    if (!s.holder || s.until > now) continue;

    const who = s.holder + " loses " + s.id;
    log.warn("hold expired: " + who + ", time is " + now);
    const free = { holder: null };
    await db.update("seats", s.id, free, { holder: s.holder });
  }
}` },
  },
  // pays: seconds each buyer needs before paying.
  variants: [
    { seed: 8, row: 'D', first: 204, pays: [14, 95, 240, 45, 520, 130] },
    { seed: 33, row: 'H', first: 571, pays: [12, 310, 75, 560, 180, 50] },
    { seed: 74, row: 'B', first: 118, pays: [16, 65, 450, 200, 35, 540] },
  ],
  sim(kit, app) {
    const v = kit.variant, seats = Array.from({ length: 9 }, (_, i) => v.row + (i + 2));
    const db = kit.db({ tables: { seats: seats.map((id, i) => ({ id, price: 18 + i * 2, holder: null, until: 0, sold: false })) } });
    const card = kit.remote({ work: (a, ledger) => { ledger.push(a); return { ok: true }; } });
    const name = i => 'G-' + (v.first + i * 13);
    const buyers = v.pays.map((pay, i) => ({ id: name(i), seat: seats[i], pay, at: i ? 40000 + i * 9000 + Math.floor(kit.random() * 4000) : 2000 }));
    const walkers = [6, 7].map(i => ({ id: name(i), seat: seats[i], at: 5000 + i * 3000 }));
    const later = walkers.map((w, i) => ({ id: name(8 + i), seat: w.seat, at: w.at + 720000 }));
    // A rival asks for a seat two minutes into another guest's hold.
    const held = buyers.find(b => b.pay >= 180 && b.pay <= 320);
    const rival = { id: name(10), seat: held.seat, at: held.at + 120000 };
    const said = x => x.a?.value?.ok;
    const bought = b => {
      const paid = card.ledger.filter(p => p.who === b.id), row = db.rows('seats').find(r => r.id === b.seat);
      return b.p?.value?.ok === true && paid.length === 1 && paid[0].amount === row.price && row.sold === true && row.holder === b.id;
    };
    return {
      give: { db, card },
      meter: () => buyers.filter(b => b.p?.value?.ok === false).length,
      good: () => [buyers.filter(bought).length + later.filter(x => said(x) === true).length + (said(rival) === false ? 1 : 0), buyers.length + later.length + 1],
      play() {
        for (let t = 30000; t < 1200000; t += 30000) kit.at(t, () => app.sweep());
        for (const b of buyers) {
          b.a = kit.visit(b.id, b.at, () => app.hold(b.id, b.seat));
          b.p = kit.visit(b.id, b.at + b.pay * 1000, () => app.pay(b.id, b.seat));
        }
        for (const x of walkers.concat(later, rival)) x.a = kit.visit(x.id, x.at, () => app.hold(x.id, x.seat));
      },
      check() {
        return [
          { kind: 'works', name: 'Guests who paid in time got their seat', bad: buyers.filter(b => !bought(b)).map(b => b.id + ' paid after ' + b.pay + ' seconds and has no seat') },
          { kind: 'safe', name: 'A held seat was not given to another', bad: said(rival) === false ? [] : [rival.id + ' was given seat ' + rival.seat + ' while it was held'] },
          { kind: 'works', name: 'Unpaid seats went back on sale', bad: later.filter(x => said(x) !== true).map(x => x.id + ' could not hold ' + x.seat + ' after 12 minutes') },
          { kind: 'works', name: 'Free seats could be held', bad: buyers.concat(walkers).filter(x => said(x) !== true).map(x => x.id + ' could not hold free seat ' + x.seat) },
          { kind: 'safe', name: 'Nobody paid without getting a seat', bad: card.ledger.filter(p => !db.rows('seats').some(r => r.holder === p.who && r.sold)).map(p => p.who + ' was charged for nothing') },
        ];
      },
    };
  },
  hints: ['Follow one guest who could not pay. What happened to their seat, and when?', 'Compare the number after "until" with the number after "time is".', 'Date.now() counts milliseconds. One second is 1000 of them.'],
  explain: 'The hold time was saved in seconds, but the cleaner reads the clock in milliseconds. Every hold looked very old, so it was removed at once.',
  fix: { 'hold.js': `async function hold(id, seat) {
  const until = Date.now() + 10 * 60 * 1000;
  const free = { holder: null, sold: false };
  const change = { holder: id, until };
  const got = await db.update("seats", seat, change, free);

  if (!got) {
    log.warn(id + " cannot hold " + seat + ", it is not free");
    return { ok: false };
  }

  log.info(id + " holds seat " + seat + " until " + until);
  return { ok: true };
}` },
  alsoFixes: [
    { why: 'read the clock in seconds', 'sweep.js': `async function sweep() {
  const now = Math.floor(Date.now() / 1000);
  for (const s of await db.all("seats", { sold: false })) {
    if (!s.holder || s.until > now) continue;
    await db.update("seats", s.id, { holder: null }, { holder: s.holder });
  }
}` },
    { why: 'turn the saved value into milliseconds', 'sweep.js': `async function sweep() {
  const now = Date.now();
  for (const s of await db.all("seats", { sold: false })) {
    if (!s.holder || s.until * 1000 > now) continue;
    await db.update("seats", s.id, { holder: null }, { holder: s.holder });
  }
}` },
  ],
  fakes: [
    { why: 'never free a seat', 'sweep.js': 'async function sweep() {}' },
    { why: 'add ten minutes as 600', 'hold.js': `async function hold(id, seat) {
  const until = Date.now() + 10 * 60;
  const change = { holder: id, until };
  const free = { holder: null, sold: false };
  return { ok: !!(await db.update("seats", seat, change, free)) };
}` },
    { why: 'let anyone pay', 'pay.js': `async function pay(id, seat) {
  const row = await db.find("seats", seat);
  await card({ who: id, amount: row.price });
  await db.update("seats", seat, { sold: true, holder: id });
  return { ok: true };
}` },
  ],
};
