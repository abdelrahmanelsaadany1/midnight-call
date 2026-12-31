export default {
  id: 'fifty-pays-shipping', title: 'Free from 50, except for some', category: 'Shops', level: 'easy',
  site: 'Pebble Lane Books', symptom: 'The shop promises free delivery from 50, but some customers are still charged for it.',
  says: { who: 'Omar, customer support', text: 'People complain about delivery fees. I checked a few big orders and they were free, so maybe the receipts just print wrong.' },
  family: 'wrong boundary', clue: 'only the exact limit fails', bugName: 'Off-by-one at the boundary', goal: 'orders charged correctly',
  meter: { label: 'Customer complaints', max: 4 }, idLike: '\\bB[0-9]{3}\\b',
  tools: ['db.find(table, id)', 'db.insert(table, row)', 'bank(card, amount)', 'mail(to, message)'],
  files: {
    'cart.js': { fn: 'checkout', code: `async function checkout(orderId) {
  const order = await db.find("orders", orderId);
  let goods = 0;
  for (const i of order.items) goods += i.price * i.qty;

  const fee = shippingFee(order.id, goods, order.fee);
  const total = goods + fee;
  await bank(order.card, total);
  log.info(order.id + " charged " + total);
  await db.insert("payments", { id: order.id, amount: total });
  await printReceipt(order, goods, fee);
  return { ok: true, total };
}` },
    'receipt.js': { fn: 'printReceipt', code: `async function printReceipt(order, goods, fee) {
  const lines = ["Books: " + goods, "Delivery: " + fee];
  lines.push("Total: " + (goods + fee));
  await mail(order.email, lines.join(", "));
  log.info(order.id + " receipt sent, " + lines.join(", "));
}` },
    'shipping.js': { fn: 'shippingFee', code: `// Delivery is free for orders from 50.
const FREE_FROM = 50;

function shippingFee(orderId, goods, normalFee) {
  const free = goods > FREE_FROM;
  const fee = free ? 0 : normalFee;
  log.info(orderId + " books " + goods + ", delivery " + fee);
  return fee;
}` },
  },
  variants: [{ seed: 9, base: 201, fee: 5, shift: 0 }, { seed: 27, base: 430, fee: 6, shift: 4 }, { seed: 63, base: 700, fee: 4, shift: 7 }],
  sim(kit, app) {
    const { base, fee, shift } = kit.variant;
    const kinds = [
      [[60, 1]], [[12, 2]], [[25, 2]], [[17, 3]], [[49, 1]], [[20, 1], [30, 1]], [[18, 1]], [[50, 1]], [[40, 2]], [[10, 4], [5, 1]],
    ];
    const orders = kinds.map((_, i) => {
      const id = 'B' + (base + i), items = kinds[(i + shift) % kinds.length].map(([price, qty]) => ({ price, qty }));
      return { id, card: 'card-' + id, email: id.toLowerCase() + '@mail.test', fee, items };
    });
    const goods = o => o.items.reduce((s, x) => s + x.price * x.qty, 0);
    const price = o => goods(o) + (goods(o) >= 50 ? 0 : fee);
    const db = kit.db({ tables: { orders, payments: [] } });
    const money = kit.remote({ work: (a, ledger) => { ledger.push(a); return { ok: true }; } });
    const post = kit.remote({ work: (a, ledger) => { ledger.push(a); return { ok: true }; } });
    const bank = { for: () => { const call = money.for(); return (card, amount) => call({ card, amount }); } };
    const mail = { for: () => { const call = post.for(); return (to, message) => call({ to, message }); } };
    const seen = new Map();
    const taken = o => money.ledger.filter(p => p.card === o.card);
    const right = o => taken(o).length === 1 && taken(o)[0].amount === price(o);
    return {
      give: { db, bank, mail },
      meter: () => orders.filter(o => taken(o).some(p => p.amount > price(o))).length,
      good: () => [orders.filter(right).length, orders.length],
      play() {
        orders.forEach((o, i) => {
          seen.set(o.id, kit.visit(o.id, i * 1500, () => app.checkout(o.id)));
          kit.at(i * 1500 + 1000, () => {
            for (const p of taken(o)) if (p.amount > price(o))
              kit.say('ERROR', o.id + ': customer complains, charged ' + p.amount + ', the shop promised ' + price(o));
          });
        });
      },
      check() {
        const rows = db.rows('payments');
        return [
          { kind: 'works', name: 'Every order went through', bad: orders.filter(o => seen.get(o.id).value?.ok !== true || !taken(o).length).map(o => o.id + ' did not go through') },
          { kind: 'safe', name: 'Every customer paid the promised price', bad: orders.filter(o => taken(o).some(p => p.amount !== price(o))).map(o => o.id + ' paid ' + taken(o)[0].amount + ', the promised price is ' + price(o)) },
          { kind: 'safe', name: 'Nobody was charged twice', bad: orders.filter(o => taken(o).length > 1).map(o => o.id + ' was charged twice') },
          { kind: 'works', name: 'Every payment was saved', bad: orders.filter(o => !rows.some(r => r.id === o.id && r.amount === price(o))).map(o => o.id + ' has no correct payment record') },
          { kind: 'works', name: 'Every receipt shows the right total', bad: orders.filter(o => !post.ledger.some(m => m.to === o.email && String(m.message).includes('Total: ' + price(o)))).map(o => o.id + ' got a wrong receipt or none') },
        ];
      },
    };
  },
  hints: [
    'Compare a complaining order with a bigger one that was free. How much were the books in each?',
    'The receipt only prints the fee it was given. Find who decides the fee.',
    '"From 50" includes 50 itself. Look at how the comparison treats a value equal to the limit.',
  ],
  explain: 'The rule used "more than 50" but the promise is "50 or more". Only orders of exactly 50 fell through the gap.',
  fix: { 'shipping.js': `// Delivery is free for orders from 50.
const FREE_FROM = 50;

function shippingFee(orderId, goods, normalFee) {
  const free = goods >= FREE_FROM;
  const fee = free ? 0 : normalFee;
  log.info(orderId + " books " + goods + ", delivery " + fee);
  return fee;
}` },
  alsoFixes: [
    { why: 'ask the other way round', 'shipping.js': `function shippingFee(orderId, goods, normalFee) {
  if (goods < 50) return normalFee;
  return 0;
}` },
    { why: 'handle it where it is called', 'cart.js': `async function checkout(orderId) {
  const order = await db.find("orders", orderId);
  let goods = 0;
  for (const i of order.items) goods += i.price * i.qty;

  const fee = goods >= 50 ? 0 : order.fee;
  const total = goods + fee;
  await bank(order.card, total);
  log.info(order.id + " charged " + total);
  await db.insert("payments", { id: order.id, amount: total });
  await printReceipt(order, goods, fee);
  return { ok: true, total };
}` },
  ],
  fakes: [
    { why: 'hide the fee on the receipt', 'receipt.js': `async function printReceipt(order, goods) {
  await mail(order.email, "Books: " + goods + ", Total: " + goods);
}` },
    { why: 'free delivery for everyone', 'shipping.js': 'function shippingFee() { return 0; }' },
    { why: 'lower the limit too far', 'shipping.js': `function shippingFee(orderId, goods, normalFee) {
  return goods >= 40 ? 0 : normalFee;
}` },
  ],
};
