export default {
  id: 'slow-bank-pays-twice', title: 'Charged twice on a slow night', category: 'Shops', level: 'hard',
  site: 'Harbor Bean Roasters', symptom: 'A few customers find two charges on their card for one bag of coffee.',
  says: { who: 'Salma, customer support', text: 'I think they press Pay twice when the page is slow. Can we just ask them to be patient?' },
  family: 'new key on every retry', clue: 'two keys after a timeout', bugName: 'Missing idempotency (new key per retry)', goal: 'orders charged correctly',
  meter: { label: 'Customers charged twice', max: 3 }, idLike: '\\bH[0-9]{3}\\b',
  tools: ['db.find(table, id)', 'db.update(table, id, change)', 'bank({ key, card, amount }) a key seen before is not charged again', 'crypto.randomUUID() makes a new random key', 'mail(to, message)'],
  files: {
    'charge.js': { fn: 'charge', code: `async function charge(order) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const key = crypto.randomUUID();
    log.info(order.id + " try " + attempt + ", key " + key);
    try {
      const { card, amount } = order;
      return await bank({ key, card, amount });
    } catch (e) {
      log.info(order.id + " no answer: " + e.message);
      await sleep(200);
    }
  }
  return null;
}` },
    'order.js': { fn: 'placeOrder', code: `async function placeOrder(id) {
  const order = await db.find("orders", id);
  const { amount, card } = order;
  log.info(id + " order " + amount + " on " + card);

  const result = await charge(order);
  if (!result) {
    log.error(id + " payment failed");
    return { ok: false };
  }

  const { ref } = result;
  await db.update("orders", id, { paid: true, ref });
  await sendReceipt(order, ref);
  return { ok: true };
}` },
    'receipt.js': { fn: 'sendReceipt', code: `async function sendReceipt(order, ref) {
  const text = "Paid " + order.amount + ", bank ref " + ref;
  await mail(order.email, text);
  log.info(order.id + " receipt sent, ref " + ref);
}` },
  },
  variants: [
    { seed: 11, base: 501, slow: [2, 6], busy: [4], twin: [1, 8] },
    { seed: 29, base: 720, slow: [0, 5, 9], busy: [7], twin: [3, 4] },
    { seed: 83, base: 260, slow: [7], busy: [1, 3], twin: [5, 9] },
  ],
  sim(kit, app) {
    const { base, slow, busy, twin } = kit.variant;
    const orders = Array.from({ length: 10 }, (_, i) => {
      const id = 'H' + (base + i);
      return { id, card: 'card-' + id, email: id.toLowerCase() + '@mail.test', amount: 12 + Math.floor(kit.random() * 40), paid: false, ref: '' };
    });
    // One customer really does order the same thing twice. Both orders must be charged.
    orders[twin[1]].card = orders[twin[0]].card;
    orders[twin[1]].amount = orders[twin[0]].amount;
    const cards = [...new Set(orders.map(o => o.card))];
    const owes = card => orders.filter(o => o.card === card);
    const calls = {};
    const db = kit.db({ tables: { orders } });
    const money = kit.remote({
      plan: a => {
        const i = orders.findIndex(o => o.card === a.card);
        calls[a.card] = (calls[a.card] || 0) + 1;
        if (calls[a.card] > 1) return {};
        if (slow.includes(i)) return { ms: 3000, silent: 'bank took too long' };
        if (busy.includes(i)) return { fail: 'bank is busy' };
        return {};
      },
      work: (a, ledger) => {
        if (!a.key) throw Error('the bank needs a key');
        const old = ledger.find(p => p.key === a.key);
        if (old) { kit.say('INFO', 'bank: key ' + a.key + ' seen before, nothing taken'); return { ref: old.ref }; }
        const ref = 'tx' + (ledger.length + 101);
        ledger.push({ key: a.key, card: a.card, amount: a.amount, ref });
        kit.say('INFO', 'bank: took ' + a.amount + ' from ' + a.card + ', key ' + a.key);
        return { ref };
      },
    });
    const post = kit.remote({ work: (a, ledger) => { ledger.push(a); return { ok: true }; } });
    const bank = { for: () => money.for() };
    const mail = { for: () => { const call = post.for(); return (to, message) => call({ to, message }); } };
    const seen = new Map();
    const taken = card => money.ledger.filter(p => p.card === card);
    const over = card => taken(card).length > owes(card).length;
    const fine = o => seen.get(o.id).value?.ok === true && taken(o.card).length === owes(o.card).length;
    return {
      give: { db, bank, mail },
      meter: () => cards.filter(over).length,
      good: () => [orders.filter(fine).length, orders.length],
      play() {
        orders.forEach((o, i) => seen.set(o.id, kit.visit(o.id, i * 1100, () => app.placeOrder(o.id))));
        kit.at(20000, () => {
          for (const card of cards) if (over(card))
            kit.say('ERROR', owes(card)[0].id + ': customer reports ' + taken(card).length + ' charges for ' + owes(card).length + ' order');
        });
      },
      check() {
        const rows = db.rows('orders');
        return [
          { kind: 'safe', name: 'Nobody was charged twice', bad: cards.filter(over).map(c => owes(c)[0].id + ' was charged ' + taken(c).length + ' times') },
          { kind: 'works', name: 'Every order was charged', bad: cards.filter(c => taken(c).length < owes(c).length).map(c => owes(c)[0].id + ' has an order that was never charged') },
          { kind: 'safe', name: 'Every charge has the right amount', bad: cards.filter(c => taken(c).some(p => p.amount !== owes(c)[0].amount)).map(c => owes(c)[0].id + ' was charged a wrong amount') },
          { kind: 'works', name: 'Every customer was told it worked', bad: orders.filter(o => seen.get(o.id).value?.ok !== true).map(o => o.id + ' was told the payment failed') },
          { kind: 'works', name: 'Every order is marked paid', bad: rows.filter(r => !r.paid || !taken(r.card).some(p => p.ref === r.ref)).map(r => r.id + ' is not marked paid with its bank ref') },
          { kind: 'works', name: 'Every order got a receipt', bad: orders.filter(o => !post.ledger.some(m => m.to === o.email)).map(o => o.id + ' got no receipt') },
        ];
      },
    };
  },
  hints: [
    'Follow one customer who was charged twice, line by line. Did the customer really order twice?',
    'Silence from the bank does not mean nothing happened. Compare the keys sent before and after it.',
    'The bank ignores a key it has already seen. So all tries of one order must send the same key.',
  ],
  explain: 'The bank took the money but answered too late, and the retry sent a brand new key, so it looked like a new payment. One key per order makes retries safe.',
  fix: { 'charge.js': `async function charge(order) {
  const key = crypto.randomUUID();
  for (let attempt = 1; attempt <= 3; attempt++) {
    log.info(order.id + " try " + attempt + ", key " + key);
    try {
      const { card, amount } = order;
      return await bank({ key, card, amount });
    } catch (e) {
      log.info(order.id + " no answer: " + e.message);
      await sleep(200);
    }
  }
  return null;
}` },
  alsoFixes: [
    { why: 'key from the order id', 'charge.js': `async function charge(order) {
  const { id, card, amount } = order;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return await bank({ key: "pay-" + id, card, amount });
    } catch (e) {
      await sleep(200);
    }
  }
  return null;
}` },
    { why: 'try again by calling itself', 'charge.js': `async function charge(order, left = 3) {
  const { id: key, card, amount } = order;
  try {
    return await bank({ key, card, amount });
  } catch (e) {
    return left > 1 ? charge(order, left - 1) : null;
  }
}` },
  ],
  fakes: [
    { why: 'never try again', 'charge.js': `async function charge(order) {
  const { id: key, card, amount } = order;
  try { return await bank({ key, card, amount }); } catch (e) { return null; }
}` },
    { why: 'key from card and amount', 'charge.js': `async function charge(order) {
  const { card, amount } = order;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try { return await bank({ key: card + amount, card, amount }); } catch (e) {}
  }
  return null;
}` },
    { why: 'check paid first', 'order.js': `async function placeOrder(id) {
  const order = await db.find("orders", id);
  if (order.paid) return { ok: true };
  const result = await charge(order);
  if (!result) return { ok: false };
  const { ref } = result;
  await db.update("orders", id, { paid: true, ref });
  await sendReceipt(order, ref);
  return { ok: true };
}` },
    { why: 'pretend it failed quietly', 'charge.js': `async function charge(order) {
  const { card, amount } = order;
  const key = crypto.randomUUID();
  try { return await bank({ key, card, amount }); }
  catch (e) { return { ref: "unknown" }; }
}` },
  ],
};
