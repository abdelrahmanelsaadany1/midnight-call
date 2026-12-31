export default {
  id: 'total-is-1205', title: 'The 17 order that cost 1205', category: 'Shops', level: 'easy',
  site: 'Juniper Tea Post', symptom: 'Some customers with a small delivery order are asked for a huge amount.',
  says: { who: 'Nadia, shop owner', text: 'The bank keeps refusing our customers. I think the bank got too strict with its card limits.' },
  family: 'text joined to number', clue: 'a total that looks glued', bugName: 'String concatenation (type coercion)', goal: 'orders handled correctly',
  meter: { label: 'Refused payments', max: 8 }, idLike: '\\bT[0-9]{3}\\b',
  tools: ['db.find(table, id)', 'db.insert(table, row)', 'shipping(city) returns the delivery fee', 'bank(card, amount)', 'Number(value) turns text into a number'],
  files: {
    'cart.js': { fn: 'cartTotal', code: `async function cartTotal(order) {
  let total = 0;
  for (const i of order.items) total += i.price * i.qty;

  if (order.pickup) {
    log.info(order.id + " pickup, total " + total);
    return total;
  }

  const fee = await shipping(order.city);
  log.info(order.id + " items " + total + ", shipping " + fee);

  total = total + fee;
  log.info(order.id + " total " + total);
  return total;
}` },
    'limits.js': { fn: 'withinLimit', code: `async function withinLimit(card, amount) {
  const rule = await db.find("cards", card);
  log.info(card + " limit " + rule.limit + ", needs " + amount);
  return amount <= rule.limit;
}` },
    'payment.js': { fn: 'pay', code: `async function pay(orderId) {
  const order = await db.find("orders", orderId);
  const total = await cartTotal(order);

  if (!(await withinLimit(order.card, total))) {
    log.error(order.id + " refused, total " + total);
    return { ok: false };
  }

  await bank(order.card, total);
  await db.insert("payments", { id: order.id, amount: total });
  log.info(order.id + " paid " + total);
  return { ok: true };
}` },
  },
  variants: [{ seed: 4, base: 101, shift: 0 }, { seed: 19, base: 340, shift: 3 }, { seed: 52, base: 615, shift: 6 }],
  sim(kit, app) {
    const { base, shift } = kit.variant;
    const fees = { 'North Quay': '05', 'Hillside': '08', 'Old Mill': '07' }, towns = Object.keys(fees);
    // [items as [price, qty], pickup, card limit]
    const kinds = [
      [[[6, 2]], false, 500], [[[9, 1]], true, 500], [[[4, 3], [5, 1]], false, 500], [[[14, 1]], false, 2000],
      [[[320, 2]], true, 500], [[[8, 2], [3, 1]], false, 500], [[[11, 2]], true, 500], [[[7, 1]], false, 500],
      [[[13, 1], [2, 2]], false, 500], [[[25, 1]], false, 2000],
    ];
    const orders = kinds.map((_, i) => {
      // The first night opens with the 12 + 05 order.
      const [items, pickup, limit] = kinds[(i + shift) % kinds.length], id = 'T' + (base + i);
      return { id, card: 'card-' + id, limit, pickup, city: towns[i % 3], items: items.map(([price, qty]) => ({ price, qty })) };
    });
    const price = o => o.items.reduce((s, x) => s + x.price * x.qty, 0) + (o.pickup ? 0 : Number(fees[o.city]));
    const db = kit.db({ tables: {
      orders: orders.map(({ limit, ...o }) => o), cards: orders.map(o => ({ id: o.card, limit: o.limit })), payments: [],
    } });
    const rates = kit.remote({ work: a => fees[a.city] });
    const money = kit.remote({ work: (a, ledger) => { ledger.push(a); return { ok: true }; } });
    const shipping = { for: () => { const call = rates.for(); return city => call({ city }); } };
    const bank = { for: () => { const call = money.for(); return (card, amount) => call({ card, amount }); } };
    const seen = new Map();
    const taken = o => money.ledger.filter(p => p.card === o.card);
    const fine = o => {
      const a = seen.get(o.id), t = taken(o);
      if (price(o) > o.limit) return a?.value?.ok === false && !t.length;
      return a?.value?.ok === true && t.length === 1 && Number(t[0].amount) === price(o);
    };
    return {
      give: { db, shipping, bank },
      meter: () => [...seen.values()].filter(a => a.value?.ok === false).length,
      good: () => [orders.filter(fine).length, orders.length],
      play() {
        orders.forEach((o, i) => {
          seen.set(o.id, kit.visit(o.id, i * 1000, () => app.pay(o.id)));
          kit.at(i * 1000 + 800, () => {
            for (const p of taken(o)) if (Number(p.amount) !== price(o))
              kit.say('ERROR', o.id + ': customer was charged ' + p.amount + ', the order costs ' + price(o));
          });
        });
      },
      check() {
        const good = orders.filter(o => price(o) <= o.limit), big = orders.filter(o => price(o) > o.limit);
        const rows = db.rows('payments');
        return [
          { kind: 'works', name: 'Every normal order was paid', bad: good.filter(o => seen.get(o.id).value?.ok !== true || !taken(o).length).map(o => o.id + ' was not paid') },
          { kind: 'safe', name: 'Every card was charged the right price', bad: orders.filter(o => taken(o).some(p => Number(p.amount) !== price(o))).map(o => o.id + ' was charged ' + taken(o)[0].amount + ', the right price is ' + price(o)) },
          { kind: 'safe', name: 'Nobody was charged twice', bad: orders.filter(o => taken(o).length > 1).map(o => o.id + ' was charged twice') },
          { kind: 'works', name: 'Every payment was saved', bad: good.filter(o => !rows.some(r => r.id === o.id && Number(r.amount) === price(o))).map(o => o.id + ' has no correct payment record') },
          { kind: 'safe', name: 'Card limits still protect customers', bad: big.filter(o => taken(o).length || seen.get(o.id).value?.ok !== false).map(o => o.id + ' is over its card limit and was not refused') },
        ];
      },
    };
  },
  hints: [
    'Pick one refused order and read all its lines from top to bottom. The bank is only the last step.',
    'Do the sum yourself: items plus shipping. Is that the total in the log?',
    'The fee from shipping() is text. In JavaScript, number + text joins them: 12 + "05" is "1205".',
  ],
  explain: 'The delivery fee arrived as text, so "+" glued it onto the price instead of adding it. Turning the fee into a number first gives the real total.',
  fix: { 'cart.js': `async function cartTotal(order) {
  let total = 0;
  for (const i of order.items) total += i.price * i.qty;

  if (order.pickup) {
    log.info(order.id + " pickup, total " + total);
    return total;
  }

  const fee = await shipping(order.city);
  log.info(order.id + " items " + total + ", shipping " + fee);

  total = total + Number(fee);
  log.info(order.id + " total " + total);
  return total;
}` },
  alsoFixes: [
    { why: 'convert where it arrives', 'cart.js': `async function cartTotal(order) {
  let total = 0;
  for (const i of order.items) total += i.price * i.qty;
  if (order.pickup) return total;
  const fee = parseInt(await shipping(order.city), 10);
  return total + fee;
}` },
    { why: 'add with minus zero', 'cart.js': `async function cartTotal(order) {
  let total = 0;
  for (const i of order.items) total += i.price * i.qty;
  if (!order.pickup) total += +(await shipping(order.city));
  log.info(order.id + " total " + total);
  return total;
}` },
  ],
  fakes: [
    { why: 'remove the card limit', 'limits.js': 'async function withinLimit() { return true; }' },
    { why: 'drop shipping', 'cart.js': `async function cartTotal(order) {
  let total = 0;
  for (const i of order.items) total += i.price * i.qty;
  return total;
}` },
    { why: 'turn the glued total into a number', 'cart.js': `async function cartTotal(order) {
  let total = 0;
  for (const i of order.items) total += i.price * i.qty;
  if (!order.pickup) total = total + await shipping(order.city);
  return Number(total);
}` },
  ],
};
