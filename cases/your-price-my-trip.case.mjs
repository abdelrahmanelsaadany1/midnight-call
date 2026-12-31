export default {
  id: 'your-price-my-trip', title: 'Your price, my trip', category: 'Travel', level: 'hard',
  site: 'Faraway Fares', symptom: 'Some travellers are shown a price that is not for their trip, mostly at busy moments.',
  says: { who: 'Nadia, phone agent', text: 'The price changes between two clicks. The airline must be moving fares around all the time.' },
  family: 'request data in shared variable', clue: 'one quote ends with another id', bugName: 'Shared mutable state between requests', goal: 'travellers charged their own price',
  meter: { label: '"Price changed" refusals', max: 4 }, idLike: '\\bB[0-9]{3}\\b',
  start: 43200000, lasts: 60000,
  tools: ['db.find(table, id)', 'db.lock(key) returns a function that unlocks', 'airline.bagFee() returns the price of one bag', 'airline.charge(booking, amount)', 'findTrip(booking)', 'quote(booking) returns a price'],
  files: {
    'confirm.js': { fn: 'confirm', code: `async function confirm(booking) {
  const shown = await quote(booking);

  const row = await db.find("trips", booking);
  const bags = row.bags * await airline.bagFee();
  const now = row.fare + bags;
  if (now !== shown) {
    const change = shown + " to " + now;
    log.error(booking + ": price changed, " + change);
    return { ok: false, shown };
  }

  await airline.charge(booking, shown);
  log.info(booking + ": charged " + shown);
  return { ok: true, shown };
}` },
    'quote.js': { fn: 'quote', code: `let trip;

async function quote(booking) {
  trip = await findTrip(booking);

  const bagFee = await airline.bagFee();
  const price = trip.fare + trip.bags * bagFee;

  const result = trip.id + " costs " + price;
  log.info("quote " + booking + " done: " + result);
  return price;
}` },
    'search.js': { fn: 'findTrip', code: `async function findTrip(booking) {
  const found = await db.find("trips", booking);
  const size = found.fare + ", bags " + found.bags;
  log.info(booking + ": found fare " + size);
  return found;
}` },
  },
  variants: [
    { seed: 9, base: 210, fee: 25, fares: [89, 140, 62, 205, 118, 77, 164, 95, 133], bags: [1, 0, 2, 1, 0, 2, 1, 0, 1], gaps: [0, 2000, 20, 2000, 25, 2000, 2000, 15, 20] },
    { seed: 33, base: 480, fee: 30, fares: [54, 99, 176, 121, 68, 143, 87, 210, 59], bags: [0, 2, 1, 0, 1, 2, 0, 1, 2], gaps: [0, 20, 2000, 2000, 15, 25, 2000, 20, 2000] },
    { seed: 74, base: 650, fee: 20, fares: [112, 73, 98, 187, 45, 156, 129, 81, 102], bags: [2, 1, 0, 2, 1, 0, 2, 1, 0], gaps: [0, 2000, 2000, 25, 2000, 20, 15, 2000, 25] },
  ],
  sim(kit, app) {
    const { base, fee, fares, bags, gaps } = kit.variant;
    const trips = fares.map((fare, i) => ({ id: 'B' + (base + i * 7), fare, bags: bags[i] }));
    const db = kit.db({ tables: { trips } });
    const bank = kit.remote({ work: (a, ledger) => { ledger.push(a); return { ok: true }; } });
    const fees = kit.remote({ work: () => fee });
    const airline = { for: () => { const f = fees.for(), c = bank.for(); return { bagFee: () => f({}), charge: (booking, amount) => c({ booking, amount }) }; } };
    let t = 0;
    const list = trips.map((x, i) => ({ id: x.id, at: t += gaps[i], price: x.fare + x.bags * fee }));
    const paid = v => bank.ledger.filter(p => p.booking === v.id);
    const fine = v => v.a?.value?.shown === v.price && paid(v).length === 1 && paid(v)[0].amount === v.price;
    return {
      give: { db, airline }, meter: () => list.filter(v => v.a?.value?.ok === false).length,
      good: () => [list.filter(fine).length, list.length],
      play() { list.forEach(v => { v.a = kit.visit(v.id, v.at, () => app.confirm(v.id)); }); },
      check() {
        return [
          { kind: 'safe', name: 'Everyone sees their own price', bad: list.filter(v => v.a.value?.shown !== v.price).map(v => v.id + ' was shown ' + v.a.value?.shown + ', the price is ' + v.price) },
          { kind: 'works', name: 'Everyone could pay', bad: list.filter(v => !(v.a.value?.ok === true && paid(v).length === 1)).map(v => v.id + ' did not pay exactly once') },
          { kind: 'safe', name: 'Nobody was charged a wrong amount', bad: list.filter(v => paid(v).some(p => p.amount !== v.price)).map(v => v.id + ' was charged the wrong amount') },
        ];
      },
    };
  },
  hints: ['Take one refused booking. Which other booking was being handled at the same moment?', 'Read the "quote done" lines. Does each one end with the booking it started with?', 'A variable declared outside a function is shared by every request that runs it, and each await lets another request in.'],
  explain: 'The current trip was kept in one variable outside the function. While one request waited for the bag fee, another replaced the trip. Keep request data inside the function.',
  fix: { 'quote.js': `async function quote(booking) {
  const trip = await findTrip(booking);

  const bagFee = await airline.bagFee();
  const price = trip.fare + trip.bags * bagFee;

  const result = trip.id + " costs " + price;
  log.info("quote " + booking + " done: " + result);
  return price;
}` },
  alsoFixes: [
    { why: 'one quote at a time', 'quote.js': `let trip;

async function quote(booking) {
  const unlock = await db.lock("quote");
  try {
    trip = await findTrip(booking);
    const bagFee = await airline.bagFee();
    return trip.fare + trip.bags * bagFee;
  } finally { unlock(); }
}` },
    { why: 'ask the fee first', 'quote.js': `let trip;

async function quote(booking) {
  const bagFee = await airline.bagFee();
  trip = await findTrip(booking);
  return trip.fare + trip.bags * bagFee;
}` },
  ],
  fakes: [
    { why: 'charge the right price, show the wrong one', 'confirm.js': `async function confirm(booking) {
  const shown = await quote(booking);
  const row = await db.find("trips", booking);
  const now = row.fare + row.bags * await airline.bagFee();
  await airline.charge(booking, now);
  return { ok: true, shown };
}` },
    { why: 'charge whatever was shown', 'confirm.js': `async function confirm(booking) {
  const shown = await quote(booking);
  await airline.charge(booking, shown);
  return { ok: true, shown };
}` },
    { why: 'remember only the id', 'quote.js': `let trip;

async function quote(booking) {
  trip = await findTrip(booking);
  const id = trip.id;
  const bagFee = await airline.bagFee();
  log.info("quote " + booking + " done: " + id);
  return trip.fare + trip.bags * bagFee;
}` },
  ],
};
