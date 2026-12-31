export default {
  id: 'example-seat', title: 'Two people, one seat', category: 'Tickets', level: 'hard',
  site: 'Lantern Hall', symptom: 'Some guests paid for a seat and found another person in it.',
  says: { who: 'Huda, front desk', text: 'Two people showed me a ticket for the same seat. Both tickets are real.' },
  family: 'race on shared data', clue: 'two reads before one write', bugName: 'Race condition', goal: 'seats sold correctly',
  meter: { label: 'Seats sold twice', max: 4 }, idLike: '\\b[A-Z][0-9]+\\b',
  start: 72000000, lasts: 60000,
  tools: ['db.find(table, id)', 'db.update(table, id, change, onlyIf) returns 0 or 1', 'db.lock(key) returns a function that unlocks', 'card(who, amount)'],
  files: {
    'booking.js': { fn: 'book', code: `async function book(who, seat) {
  const mine = await takeSeat(who, seat);

  if (!mine) {
    log.warn("seat " + seat + " is taken, sorry " + who);
    return { ok: false };
  }

  await payFor(who, seat);
  log.info("seat " + seat + " sold to " + who);
  return { ok: true };
}` },
    'payment.js': { fn: 'payFor', code: `async function payFor(who, seat) {
  const row = await db.find("seats", seat);
  await card(who, row.price);
  log.info(who + " paid " + row.price);
}` },
    'seats.js': { fn: 'takeSeat', code: `async function takeSeat(who, seat) {
  const row = await db.find("seats", seat);
  log.info("seat " + seat + " owner is " + row.owner);

  if (row.owner) return false;

  await db.update("seats", seat, { owner: who });
  return true;
}` },
  },
  // First variant is shown. The others are silent repeats with other names, seats and timing.
  variants: [{ seed: 7, n: 6, row: 'C' }, { seed: 21, n: 9, row: 'F' }, { seed: 88, n: 12, row: 'K' }],
  sim(kit, app) {
    const { n, row } = kit.variant, ids = Array.from({ length: n }, (_, i) => row + (i + 1));
    const db = kit.db({ tables: { seats: ids.map((id, i) => ({ id, price: 20 + i, owner: null })) } });
    const card = kit.remote({ work: (a, ledger) => { ledger.push(a); return { ok: true }; } });
    const two = [], one = [];
    const pay = card.for;
    card.for = () => { const call = pay(); return (who, amount) => call({ who, amount }); };
    const twice = () => ids.filter(id => two.concat(one).filter(v => v.seat === id && v.a.value?.ok === true).length > 1).length;
    const visit = (list, who, ms, seat) => { const v = { who, seat }; v.a = kit.visit(who, ms, () => app.book(who, seat)); list.push(v); };
    return {
      give: { db, card }, meter: twice,
      // [good, total] for the counter the player sees.
      good: () => [ids.filter(id => two.concat(one).filter(v => v.seat === id && v.a.value?.ok).length === 1).length, ids.length],
      play() {
        // The doors open later. The site itself reports the trouble, so the player sees an ERROR.
        kit.at(20000, () => { for (const id of ids) { const n = two.concat(one).filter(v => v.seat === id && v.a.value?.ok).length; if (n > 1) kit.say('ERROR', 'seat ' + id + ': ' + n + ' guests at the door with a ticket'); else kit.say('INFO', 'seat ' + id + ': ' + n + ' guest'); } });
        ids.forEach((seat, i) => {
          const t = i * 400;
          visit(i % 3 ? two : one, 'guest-' + seat + '-a', t, seat);
          if (i % 3) visit(two, 'guest-' + seat + '-b', t + Math.floor(kit.random() * 12), seat);
        });
      },
      check() {
        const all = two.concat(one), price = id => 20 + ids.indexOf(id), said = v => v.a.value?.ok === true, paid = v => card.ledger.filter(p => p.who === v.who);
        const owner = Object.fromEntries(db.rows('seats').map(r => [r.id, r.owner]));
        return [
          { kind: 'works', name: 'Every wanted seat was sold', bad: ids.filter(id => !all.some(v => v.seat === id && said(v))).map(id => id + ' was sold to nobody') },
          { kind: 'safe', name: 'No seat was sold twice', bad: ids.filter(id => all.filter(v => v.seat === id && said(v)).length > 1).map(id => id + ' was sold twice') },
          { kind: 'works', name: 'Each ticket was paid once, at the right price', bad: all.filter(v => said(v) && !(paid(v).length === 1 && paid(v)[0].amount === price(v.seat) && owner[v.seat] === v.who)).map(v => v.who + ' has a ticket, but the payment or the owner is wrong') },
          { kind: 'safe', name: 'Nobody paid without a ticket', bad: all.filter(v => !said(v) && paid(v).length).map(v => v.who + ' paid for nothing') },
          { kind: 'works', name: 'The other guest was told no', bad: all.filter(v => !said(v) && v.a.value?.ok !== false).map(v => v.who + ' did not get a clear answer') },
        ];
      },
    };
  },
  hints: ['Find one seat with two "sold" lines. What did both guests see first?', 'Look at the time between reading the owner and saving the owner.', 'db.update can change a row only if it still looks the way you expect.'],
  explain: 'Both guests read "no owner" before either one saved. Checking and saving must be one step.',
  fix: { 'seats.js': `async function takeSeat(who, seat) {
  const changed = await db.update("seats", seat, { owner: who }, { owner: null });
  return changed === 1;
}` },
  alsoFixes: [
    { why: 'lock', 'seats.js': `async function takeSeat(who, seat) {
  const unlock = await db.lock(seat);
  try {
    const row = await db.find("seats", seat);
    if (row.owner) return false;
    await db.update("seats", seat, { owner: who });
    return true;
  } finally { unlock(); }
}` },
    { why: 'memory guard', 'seats.js': `const busy = new Set();
async function takeSeat(who, seat) {
  if (busy.has(seat)) return false;
  busy.add(seat);
  try {
    const row = await db.find("seats", seat);
    if (row.owner) return false;
    await db.update("seats", seat, { owner: who });
    return true;
  } finally { busy.delete(seat); }
}` },
  ],
  fakes: [
    { why: 'sell to nobody', 'seats.js': 'async function takeSeat() { return false; }' },
    { why: 'random wait', 'seats.js': `async function takeSeat(who, seat) {
  await sleep(Math.random() * 100);
  const row = await db.find("seats", seat);
  if (row.owner) return false;
  await db.update("seats", seat, { owner: who });
  return true;
}` },
    { why: 'look twice', 'seats.js': `async function takeSeat(who, seat) {
  if ((await db.find("seats", seat)).owner) return false;
  if ((await db.find("seats", seat)).owner) return false;
  await db.update("seats", seat, { owner: who });
  return true;
}` },
    { why: 'say no after paying', 'booking.js': `async function book(who, seat) {
  const mine = await takeSeat(who, seat);
  if (!mine) return { ok: false };
  await payFor(who, seat);
  const again = await db.find("seats", seat);
  return { ok: again.owner === who };
}` },
  ],
};
