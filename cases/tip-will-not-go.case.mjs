export default {
  id: 'tip-will-not-go', title: 'The tip that will not go away', category: 'Food', level: 'easy',
  site: 'Noodle Harbour', symptom: 'Some customers who choose no tip are charged more than the checkout showed.',
  says: { who: 'Amal, cashier', text: 'A man picked a tip of 0 and still paid extra. Is the card company adding a fee?' },
  family: 'zero treated as missing', clue: 'only one input value goes wrong', bugName: 'Falsy zero', goal: 'orders charged correctly',
  meter: { label: 'Complaints about the charge', max: 5 }, idLike: 'order [0-9]+',
  start: 43200000, lasts: 60000,
  tools: ['db.find(table, id)', 'db.update(table, id, change, onlyIf) returns 0 or 1', 'payments(card, order, amount)'],
  files: {
    'bill.js': { fn: 'makeBill', code: `const STANDARD_TIP = 2;

async function makeBill(order) {
  const tip = order.tip || STANDARD_TIP;
  const total = order.meal + tip;

  log.info("bill for order " + order.id + ": meal " +
    order.meal + " + tip " + tip + " = " + total);
  await db.update("orders", order.id, { total: total });
  return total;
}` },
    'card.js': { fn: 'chargeCard', code: `async function chargeCard(order, amount) {
  await payments(order.card, order.id, amount);
  log.info("charged " + amount + " for order " + order.id);
}` },
    'order.js': { fn: 'checkout', code: `async function checkout(id) {
  const order = await db.find("orders", id);
  const choice = order.tip === null ? "not asked" : order.tip;
  log.info("order " + id + ": meal " + order.meal +
    ", tip chosen: " + choice);

  const total = await makeBill(order);
  await chargeCard(order, total);
  return { total: total };
}` },
  },
  // tip null: the order was taken by phone, so nobody asked and the standard tip applies.
  variants: [
    { seed: 4, first: 71, meals: [14, 9, 22, 11, 17, 8, 13, 19, 12, 16], tips: [3, null, 0, 1, 2, 0, null, 5, 0, 1] },
    { seed: 31, first: 405, meals: [10, 18, 7, 25, 13, 9, 16, 21, 11], tips: [0, 4, null, 2, 1, 0, 6, null, 0] },
    { seed: 77, first: 260, meals: [23, 12, 15, 9, 20, 14, 8, 17], tips: [null, 1, 0, 0, 3, null, 2, 0] },
  ],
  sim(kit, app) {
    const { first, meals, tips } = kit.variant, ids = meals.map((_, i) => first + i);
    const db = kit.db({ tables: { orders: ids.map((id, i) => ({ id, meal: meals[i], tip: tips[i], card: 'card-' + (i * 37 + 11) })) } });
    const bank = kit.remote({ work: (a, ledger) => { ledger.push(a); return { ok: true }; } });
    const bankFor = bank.for;
    bank.for = () => { const call = bankFor(); return (card, order, amount) => call({ card, order, amount }); };
    const right = i => meals[i] + (tips[i] === null ? 2 : tips[i]);
    const charges = id => bank.ledger.filter(p => p.order === id);
    let complaints = 0;
    return {
      give: { db, payments: bank }, meter: () => complaints,
      good: () => [ids.filter((id, i) => charges(id).length === 1 && charges(id)[0].amount === right(i)).length, ids.length],
      play() {
        ids.forEach((id, i) => {
          if (tips[i] === null) kit.at(i * 1500, () => kit.say('INFO', 'order ' + id + ' was taken by phone'));
          kit.visit('order ' + id, i * 1500 + 20, () => app.checkout(id));
          kit.at(i * 1500 + 1100, () => {
            const paid = charges(id)[0];
            if (paid && paid.amount > right(i)) { complaints++; kit.say('ERROR', 'order ' + id + ': customer says the charge of ' + paid.amount + ' is ' + (paid.amount - right(i)) + ' too much'); }
          });
        });
      },
      check(answers) {
        return [
          { kind: 'safe', name: 'Nobody was charged too much', bad: ids.filter((id, i) => charges(id).some(p => p.amount > right(i))).map(id => 'order ' + id + ' was charged ' + charges(id)[0].amount) },
          { kind: 'works', name: 'Every order was charged in full', bad: ids.filter((id, i) => charges(id).length !== 1 || charges(id)[0].amount < right(i)).map(id => 'order ' + id + ': ' + (charges(id).length === 1 ? 'charged only ' + charges(id)[0].amount : charges(id).length + ' charges')) },
          { kind: 'works', name: 'Checkout showed the amount that was charged', bad: ids.filter((id, i) => answers.find(a => a.who === 'order ' + id)?.value?.total !== right(i)).map(id => 'order ' + id + ' was shown the wrong total') },
        ];
      },
    };
  },
  hints: [
    'Compare what the customer chose with what the bill says, order by order.',
    'Only one of the tip choices goes wrong. Which number is it?',
    'For "or", the number 0 counts as nothing. Another operator only steps in when there is no value at all.',
  ],
  explain: 'The bill used "or" to fill in a missing tip, and "or" treats 0 as missing. A real choice of 0 was replaced by the standard tip.',
  fix: { 'bill.js': `const STANDARD_TIP = 2;

async function makeBill(order) {
  const tip = order.tip ?? STANDARD_TIP;
  const total = order.meal + tip;

  log.info("bill for order " + order.id + ": meal " +
    order.meal + " + tip " + tip + " = " + total);
  await db.update("orders", order.id, { total: total });
  return total;
}` },
  alsoFixes: [
    { why: 'ask whether it is a number', 'bill.js': `async function makeBill(order) {
  const tip = typeof order.tip === "number" ? order.tip : 2;
  return order.meal + tip;
}` },
    { why: 'fill in the tip when the order is read', 'order.js': `async function checkout(id) {
  const order = await db.find("orders", id);
  const tip = order.tip === null ? 2 : order.tip;
  const total = order.meal + tip;
  await chargeCard(order, total);
  return { total: total };
}` },
  ],
  fakes: [
    { why: 'no standard tip at all', 'bill.js': `async function makeBill(order) {
  return order.meal + (order.tip || 0);
}` },
    { why: 'take 2 off at the card', 'card.js': `async function chargeCard(order, amount) {
  const value = order.tip === 0 ? amount - 2 : amount;
  await payments(order.card, order.id, value);
}` },
    { why: 'only look for undefined', 'bill.js': `async function makeBill(order) {
  const tip = order.tip === undefined ? 2 : order.tip;
  return order.meal + tip;
}` },
  ],
};
