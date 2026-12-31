// The case the demo plays by itself. It is not on the board.
export default {
  id: 'demo-cakes', title: 'Three cakes for the price of one', category: 'Food', level: 'easy',
  site: 'Clover Cake Room', symptom: 'People who order several cakes pay for only one.',
  says: { who: 'Mira, baker', text: 'We were busy all day, but the money is far too low.' },
  family: 'missing factor in a formula', clue: 'a charge that ignores the count', bugName: 'Missing multiplication', goal: 'orders charged correctly',
  meter: { label: 'Wrong charges', max: 6 }, idLike: '\\bK[0-9]+\\b',
  tools: ['db.find(table, id)', 'db.insert(table, row)', 'card(orderId, amount)'],
  files: {
    'order.js': { fn: 'order', code: `async function order(id) {
  const o = await db.find("orders", id);
  log.info(id + " wants " + o.qty + " cakes");

  const total = await priceOf(o.cake, o.qty);
  await pay(id, total);
  return { ok: true };
}` },
    'pay.js': { fn: 'pay', code: `async function pay(id, total) {
  await card(id, total);
  await db.insert("payments", { id, amount: total });
  log.info(id + " charged " + total);
}` },
    'price.js': { fn: 'priceOf', code: `async function priceOf(name, qty) {
  const cake = await db.find("cakes", name);
  const sum = cake.price;
  log.info(qty + " x " + name + " = " + sum);
  return sum;
}` },
  },
  variants: [{ seed: 3, base: 11, shift: 0 }, { seed: 14, base: 40, shift: 2 }, { seed: 31, base: 72, shift: 3 }],
  sim(kit, app) {
    const { base, shift } = kit.variant, cakes = [{ id: 'lemon', price: 12 }, { id: 'honey', price: 15 }, { id: 'plum', price: 9 }], qty = [3, 1, 4, 2, 1, 5];
    const orders = qty.map((_, i) => ({ id: 'K' + (base + i), cake: cakes[(i + shift) % 3].id, qty: qty[(i + shift) % 6] }));
    const right = o => cakes.find(c => c.id === o.cake).price * o.qty;
    const db = kit.db({ tables: { orders, cakes, payments: [] } }), card = kit.remote({ work: (a, ledger) => { ledger.push(a); return { ok: true }; } }), call = card.for;
    card.for = () => { const c = call(); return (id, amount) => c({ id, amount }); };
    const paid = o => card.ledger.filter(p => p.id === o.id), fine = o => paid(o).length === 1 && Number(paid(o)[0].amount) === right(o);
    return {
      give: { db, card }, meter: () => orders.filter(o => paid(o).length && !fine(o)).length,
      good: () => [orders.filter(fine).length, orders.length],
      play() { orders.forEach((o, i) => kit.visit('guest-' + o.id, i * 1500, () => app.order(o.id))); kit.at(12000, () => { for (const o of orders) if (!fine(o)) kit.say('ERROR', o.id + ' paid the wrong amount for ' + o.qty + ' cakes'); }); },
      check() {
        return [
          { kind: 'works', name: 'Every order was paid', bad: orders.filter(o => !paid(o).length).map(o => o.id + ' was not paid') },
          { kind: 'safe', name: 'Every order was charged the right price', bad: orders.filter(o => paid(o).length && !fine(o)).map(o => o.id + ' was charged ' + paid(o)[0].amount + ', the right price is ' + right(o)) },
          { kind: 'works', name: 'Every payment was saved', bad: orders.filter(o => !db.rows('payments').some(p => p.id === o.id && Number(p.amount) === right(o))).map(o => o.id + ' has no correct payment record') },
        ];
      },
    };
  },
  hints: ['Compare how many cakes K11 wanted with what it was charged.', 'Orders for one cake are correct. What do the others have in common?', 'priceOf receives qty. Does it use it?'],
  explain: 'The price was right for one cake, but the number of cakes was never used. Multiplying by qty gives the real total.',
  fix: { 'price.js': `async function priceOf(name, qty) {
  const cake = await db.find("cakes", name);
  const sum = cake.price * qty;
  log.info(qty + " x " + name + " = " + sum);
  return sum;
}` },
  alsoFixes: [{ why: 'add in a loop', 'price.js': `async function priceOf(name, qty) {
  const cake = await db.find("cakes", name);
  let sum = 0;
  for (let i = 0; i < qty; i++) sum += cake.price;
  return sum;
}` }, { why: 'multiply in order.js', 'order.js': `async function order(id) {
  const o = await db.find("orders", id);
  const total = (await priceOf(o.cake, o.qty)) * o.qty;
  await pay(id, total);
  return { ok: true };
}` }],
  fakes: [
    { why: 'fixed number', 'price.js': 'async function priceOf(name, qty) { return 36; }' },
    { why: 'only for three', 'price.js': `async function priceOf(name, qty) {
  const cake = await db.find("cakes", name);
  return qty === 3 ? cake.price * 3 : cake.price;
}` },
  ],
};
