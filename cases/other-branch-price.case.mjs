export default {
  id: 'other-branch-price', title: 'The price from across town', category: 'Food', level: 'hard',
  site: 'Green Ladle', symptom: 'Some meals are charged at a price that belongs to another branch.',
  says: { who: 'Farid, branch manager', text: 'The till complains all day. I think head office sent us an old price list.' },
  family: 'cache key incomplete', clue: 'a cache hit for another place', bugName: 'Cache key collision', goal: 'meals charged correctly',
  meter: { label: 'Payments the till flagged', max: 8 }, idLike: 'guest [0-9]+',
  start: 45000000, lasts: 60000,
  tools: ['db.find(table, id)', 'cache.get(key)', 'cache.set(key, value, ms)', 'cache.remove(key)', 'payments(guest, amount)'],
  files: {
    'basket.js': { fn: 'buy', code: `async function buy(guest, branch, dish) {
  const price = await priceOf(branch, dish);
  log.info(guest + " at " + branch + ": " + dish +
    " in the basket for " + price);

  await takePayment(guest, branch, dish, price);
  return { price: price };
}` },
    'menu.js': { fn: 'priceOf', code: `async function priceOf(branch, dish) {
  const key = "price:" + dish;
  const saved = await cache.get(key);

  if (saved !== null) {
    log.info("cache hit " + key + " = " + saved);
    return saved;
  }

  const row = await db.find("prices", branch + "/" + dish);
  await cache.set(key, row.price, 8000);
  log.info("read " + branch + " list, saved " + key +
    " = " + row.price);
  return row.price;
}` },
    'till.js': { fn: 'takePayment', code: `async function takePayment(guest, branch, dish, price) {
  const row = await db.find("prices", branch + "/" + dish);

  if (row.price !== price) {
    log.error(guest + " at " + branch + ": price mismatch, " +
      "basket " + price + ", till list " + row.price);
  }

  await payments(guest, price);
  log.info(guest + " paid " + price);
}` },
  },
  variants: [
    { seed: 13, branches: ['Harbor', 'Hillside', 'Station'], dishes: ['soup', 'wrap'], prices: [5, 8, 7, 6, 9, 9], no: 101,
      visits: [[0, 0, 0], [0, 0, 0], [1, 0, 0], [0, 1, 0], [2, 0, 0], [1, 1, 0], [1, 0, 1], [1, 0, 0], [2, 1, 0], [0, 0, 0], [2, 0, 1], [2, 1, 0], [0, 1, 0], [1, 1, 1]] },
    { seed: 37, branches: ['Riverside', 'Market', 'Airport'], dishes: ['curry', 'salad'], prices: [11, 6, 9, 8, 14, 10], no: 540,
      visits: [[1, 1, 0], [1, 1, 0], [2, 1, 0], [0, 0, 1], [2, 0, 0], [0, 1, 0], [1, 0, 0], [0, 0, 0], [2, 1, 1], [1, 1, 0], [2, 0, 0], [0, 1, 0], [1, 0, 0]] },
    { seed: 71, branches: ['Old Town', 'Campus', 'Seafront'], dishes: ['noodles', 'pie'], prices: [12, 7, 10, 5, 13, 8], no: 820,
      visits: [[2, 0, 0], [0, 0, 0], [1, 1, 0], [2, 1, 1], [1, 0, 0], [0, 1, 0], [2, 0, 0], [0, 0, 1], [1, 1, 0], [2, 1, 0], [0, 1, 0], [1, 0, 0], [0, 0, 0]] },
  ],
  sim(kit, app) {
    const { branches, dishes, prices, visits, no } = kit.variant;
    const table = [];
    branches.forEach((b, i) => dishes.forEach((d, j) => table.push({ id: b + '/' + d, price: prices[i * 2 + j] })));
    const db = kit.db({ tables: { prices: table } }), cache = kit.cache();
    const bank = kit.remote({ work: (a, ledger) => { ledger.push(a); return { ok: true }; } });
    const bankFor = bank.for;
    bank.for = () => { const call = bankFor(); return (guest, amount) => call({ guest, amount }); };
    // Each visit is [branch, dish, only looking at the menu].
    const list = visits.map(([b, d, look], i) => ({ who: 'guest ' + (no + i), branch: branches[b], dish: dishes[d], look: !!look, price: prices[b * 2 + d] }));
    const paid = v => bank.ledger.filter(p => p.guest === v.who);
    const flagged = () => bank.ledger.filter(p => p.amount !== list.find(v => v.who === p.guest)?.price).length;
    let got = [];
    return {
      give: { db, cache, payments: bank }, meter: flagged,
      good: () => [list.filter(v => { const a = got.find(x => x.who === v.who); return v.look ? a?.value === v.price : paid(v).length === 1 && paid(v)[0].amount === v.price; }).length, list.length],
      play() {
        list.forEach((v, i) => {
          const at = i * 900 - (i % 3 === 2 ? 600 : 0);
          if (v.look) kit.at(at, () => kit.say('INFO', v.who + ' looks at the ' + v.branch + ' menu: ' + v.dish));
          kit.visit(v.who, at + 5, () => v.look ? app.priceOf(v.branch, v.dish) : app.buy(v.who, v.branch, v.dish));
        });
      },
      check(answers) {
        got = answers;
        const answer = v => answers.find(a => a.who === v.who)?.value;
        const buyers = list.filter(v => !v.look);
        return [
          { kind: 'works', name: 'Every basket was paid once', bad: buyers.filter(v => paid(v).length !== 1).map(v => v.who + ' has ' + paid(v).length + ' payments') },
          { kind: 'safe', name: 'Everyone paid the price of their branch', bad: buyers.filter(v => paid(v).some(p => p.amount !== v.price)).map(v => v.who + ' paid ' + paid(v)[0].amount + ' at ' + v.branch + ', the price there is ' + v.price) },
          { kind: 'safe', name: 'Everyone saw the price of their branch', bad: list.filter(v => (v.look ? answer(v) : answer(v)?.price) !== v.price).map(v => v.who + ' saw a wrong price for ' + v.dish + ' at ' + v.branch) },
        ];
      },
    };
  },
  hints: [
    'Take one flagged payment. Where did the basket price come from?',
    'Follow that saved value back to the line where it was stored. For which branch was it read?',
    'A saved value is found again by its key. The key must say everything the value depends on.',
  ],
  explain: 'The price was saved under the dish name only, so the first branch to ask filled it for every branch. A cache key must include everything that changes the answer.',
  fix: { 'menu.js': `async function priceOf(branch, dish) {
  const key = "price:" + branch + ":" + dish;
  const saved = await cache.get(key);

  if (saved !== null) {
    log.info("cache hit " + key + " = " + saved);
    return saved;
  }

  const row = await db.find("prices", branch + "/" + dish);
  await cache.set(key, row.price, 8000);
  log.info("read " + branch + " list, saved " + key +
    " = " + row.price);
  return row.price;
}` },
  alsoFixes: [
    { why: 'no cache at all', 'menu.js': `async function priceOf(branch, dish) {
  const row = await db.find("prices", branch + "/" + dish);
  return row.price;
}` },
    { why: 'save the whole row id', 'menu.js': `async function priceOf(branch, dish) {
  const id = branch + "/" + dish;
  let price = await cache.get(id);
  if (price === null) {
    price = (await db.find("prices", id)).price;
    await cache.set(id, price, 8000);
  }
  return price;
}` },
  ],
  fakes: [
    { why: 'the till charges its own list', 'till.js': `async function takePayment(guest, branch, dish, price) {
  const row = await db.find("prices", branch + "/" + dish);
  await payments(guest, row.price);
}` },
    { why: 'forget prices sooner', 'menu.js': `async function priceOf(branch, dish) {
  const key = "price:" + dish;
  const saved = await cache.get(key);
  if (saved !== null) return saved;
  const row = await db.find("prices", branch + "/" + dish);
  await cache.set(key, row.price, 1000);
  return row.price;
}` },
    { why: 'key by branch only', 'menu.js': `async function priceOf(branch, dish) {
  const key = "price:" + branch;
  const saved = await cache.get(key);
  if (saved !== null) return saved;
  const row = await db.find("prices", branch + "/" + dish);
  await cache.set(key, row.price, 8000);
  return row.price;
}` },
  ],
};
