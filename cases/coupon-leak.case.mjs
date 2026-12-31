export default {
  id: 'coupon-leak', title: 'The till that stops after lunch', category: 'Shops', level: 'medium',
  site: 'Copper Fern Plants', symptom: 'The shop works fine at first, then after a while nobody can pay at all.',
  says: { who: 'Lina, shop manager', text: 'Payments die around lunch and a restart brings them back. The payment company must be having a bad day.' },
  family: 'resource not released', clue: 'a count that only climbs', bugName: 'Connection leak', goal: 'orders paid',
  meter: { label: 'Database connections in use', max: 3 }, idLike: '\\bP[0-9]{3}\\b',
  tools: ['db.open() returns a connection, at most 3 at once', 'conn.find(table, id)', 'conn.insert(table, row)', 'conn.close()', 'bank(card, amount)'],
  files: {
    'checkout.js': { fn: 'checkout', code: `async function checkout(order) {
  log.info(order.id + " checkout, basket " + order.amount);
  let amount = order.amount;

  if (order.code) {
    amount = await applyCoupon(order.id, order.code, amount);
  }

  return await pay(order, amount);
}` },
    'coupon.js': { fn: 'applyCoupon', code: `async function applyCoupon(orderId, code, amount) {
  const conn = await db.open();
  const coupon = await conn.find("coupons", code);

  if (!coupon) {
    log.warn(orderId + " coupon " + code + " not found");
    return amount;
  }

  log.info(orderId + " " + code + " takes off " + coupon.off);
  await conn.close();
  return amount - coupon.off;
}` },
    'payment.js': { fn: 'pay', code: `async function pay(order, amount) {
  const conn = await db.open();
  try {
    await bank(order.card, amount);
    await conn.insert("payments", { id: order.id, amount });
    log.info(order.id + " paid " + amount);
    return { ok: true };
  } finally {
    await conn.close();
  }
}` },
  },
  variants: [
    { seed: 3, base: 301, plan: ['', 'GREEN5', 'SPRNG', '', 'LEAF10', 'FERN99', '', 'GREEN5', 'MOSS', '', '', 'LEAF10', '', 'GREEN5'] },
    { seed: 41, base: 520, plan: ['OLDONE', '', 'FREE', 'LEAF10', '', '', 'XMAS', '', 'GREEN5', 'HELLO', '', 'LEAF10', '', ''] },
    { seed: 77, base: 840, plan: ['LEAF10', 'GREEN5', '', 'NOPE', '', 'OOPS', 'SALE', '', 'LEAF10', '', 'ZZ1', 'GREEN5', '', ''] },
  ],
  sim(kit, app) {
    const { base, plan } = kit.variant, off = { GREEN5: 5, LEAF10: 10 };
    const orders = plan.map((code, i) => {
      const id = 'P' + (base + i);
      return { id, card: 'card-' + id, code, amount: 20 + Math.floor(kit.random() * 60) };
    });
    const price = o => o.amount - (off[o.code] || 0);
    const db = kit.db({ pool: 3, tables: { coupons: Object.keys(off).map(id => ({ id, off: off[id] })), payments: [] } });
    const money = kit.remote({ work: (a, ledger) => { ledger.push(a); return { ok: true }; } });
    const bank = { for: () => { const call = money.for(); return (card, amount) => call({ card, amount }); } };
    const seen = new Map();
    const taken = o => money.ledger.filter(p => p.card === o.card);
    const fine = o => seen.get(o.id).value?.ok === true && taken(o).length === 1 && taken(o)[0].amount === price(o);
    return {
      give: { db, bank }, meter: () => db.used(),
      good: () => [orders.filter(fine).length, orders.length],
      play() { orders.forEach((o, i) => seen.set(o.id, kit.visit(o.id, i * 2000, () => app.checkout({ ...o })))); },
      check() {
        const rows = db.rows('payments');
        return [
          { kind: 'works', name: 'Every order was paid', bad: orders.filter(o => seen.get(o.id).value?.ok !== true || !taken(o).length).map(o => o.id + ' could not pay') },
          { kind: 'safe', name: 'Coupons and prices are right', bad: orders.filter(o => taken(o).some(p => p.amount !== price(o))).map(o => o.id + ' was charged ' + taken(o)[0].amount + ', the right price is ' + price(o)) },
          { kind: 'safe', name: 'Nobody was charged twice', bad: orders.filter(o => taken(o).length > 1).map(o => o.id + ' was charged twice') },
          { kind: 'works', name: 'Every payment was saved', bad: orders.filter(o => !rows.some(r => r.id === o.id && r.amount === price(o))).map(o => o.id + ' has no correct payment record') },
          { kind: 'safe', name: 'No connection was left open', bad: db.used() ? [db.used() + ' connections are still in use'] : [] },
        ];
      },
    };
  },
  hints: [
    'The error names the place that ran out, not the place that used up the connections. Watch the number beside each line.',
    'When does the number of connections go up and stay up? Read the line written just then.',
    'Every db.open() needs a close() on every way out of the function, including early returns.',
  ],
  explain: 'An unknown coupon left the function early and never closed its connection. After three of those, the pool was empty and nobody could pay.',
  fix: { 'coupon.js': `async function applyCoupon(orderId, code, amount) {
  const conn = await db.open();
  const coupon = await conn.find("coupons", code);

  if (!coupon) {
    log.warn(orderId + " coupon " + code + " not found");
    await conn.close();
    return amount;
  }

  log.info(orderId + " " + code + " takes off " + coupon.off);
  await conn.close();
  return amount - coupon.off;
}` },
  alsoFixes: [
    { why: 'try and finally', 'coupon.js': `async function applyCoupon(orderId, code, amount) {
  const conn = await db.open();
  try {
    const coupon = await conn.find("coupons", code);
    if (!coupon) return amount;
    return amount - coupon.off;
  } finally {
    await conn.close();
  }
}` },
    { why: 'close right after reading', 'coupon.js': `async function applyCoupon(orderId, code, amount) {
  const conn = await db.open();
  const coupon = await conn.find("coupons", code);
  await conn.close();
  return coupon ? amount - coupon.off : amount;
}` },
  ],
  fakes: [
    { why: 'ignore all coupons', 'coupon.js': 'async function applyCoupon(orderId, code, amount) { return amount; }' },
    { why: 'charge even without a connection', 'payment.js': `async function pay(order, amount) {
  await bank(order.card, amount);
  try {
    const conn = await db.open();
    await conn.insert("payments", { id: order.id, amount });
    await conn.close();
  } catch (e) {}
  return { ok: true };
}` },
    { why: 'wait and try again', 'payment.js': `async function pay(order, amount) {
  let conn;
  for (let i = 0; i < 3 && !conn; i++) {
    try { conn = await db.open(); } catch (e) { await sleep(500); }
  }
  if (!conn) return { ok: false };
  await bank(order.card, amount);
  await conn.insert("payments", { id: order.id, amount });
  await conn.close();
  return { ok: true };
}` },
  ],
};
