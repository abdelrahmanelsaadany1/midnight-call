export default {
  id: 'last-cake-sold-twice', title: 'The last cake, sold twice', category: 'Shops', level: 'hard',
  site: 'Marigold Bakehouse', symptom: 'Some customers paid for a cake, but there is no cake for them.',
  says: { who: 'Bruno, head baker', text: 'The shelf count is wrong again. Somebody in the back room cannot count.' },
  family: 'race on shared data', clue: 'two orders read the same count', bugName: 'Race condition (lost update)', goal: 'orders handled correctly',
  meter: { label: 'Paid orders without a cake', max: 3 }, idLike: '\\bC[0-9]{3}\\b',
  tools: ['db.find(table, id)', 'db.update(table, id, change, onlyIf) returns 0 or 1', 'db.lock(key) returns a function that unlocks', 'db.insert(table, row)', 'bank(orderId, price)', 'shelf(orderId, cake) takes a box, returns how many stay'],
  files: {
    'order.js': { fn: 'placeOrder', code: `async function placeOrder(id, cake) {
  const got = await takeCake(id, cake);
  if (!got) {
    log.info(id + " sorry, " + cake + " is sold out");
    return { ok: false };
  }

  const row = await db.find("stock", cake);
  await bank(id, row.price);
  await db.insert("orders", { id, cake });
  await packCake(id, cake);
  return { ok: true };
}` },
    'stock.js': { fn: 'takeCake', code: `async function takeCake(id, cake) {
  const row = await db.find("stock", cake);
  log.info(id + " sees " + row.left + " " + cake + " left");

  if (row.left < 1) return false;

  await db.update("stock", cake, { left: row.left - 1 });
  log.info(id + " saves " + cake + " left: " + (row.left - 1));
  return true;
}` },
    'warehouse.js': { fn: 'packCake', code: `async function packCake(id, cake) {
  const left = await shelf(id, cake);

  if (left < 0) {
    log.error(id + " stock is " + left + " for " + cake);
    return;
  }

  log.info(id + " packed " + cake + ", on shelf " + left);
}` },
  },
  variants: [
    { seed: 6, base: 501, cakes: ['lemon', 'carrot', 'plum'], first: 0 },
    { seed: 37, base: 730, cakes: ['cocoa', 'honey', 'berry'], first: 1 },
    { seed: 90, base: 240, cakes: ['apple', 'mocha', 'fig'], first: 2 },
  ],
  sim(kit, app) {
    const { base, cakes, first } = kit.variant;
    const [rare, many, calm] = cakes;
    const start = { [rare]: 1, [many]: 5, [calm]: 2 };
    // Each group is [cake, how many order at once]. Calm orders come one by one.
    const groups = [[many, 1], [rare, 2], [calm, 1], [many, 3], [calm, 1], [calm, 1]];
    const turned = groups.slice(first).concat(groups.slice(0, first));
    const orders = [];
    turned.forEach(([cake, n], g) => {
      for (let j = 0; j < n; j++) orders.push({ id: 'C' + (base + orders.length), cake, at: g * 2000 + Math.floor(kit.random() * 4) });
    });
    const db = kit.db({ tables: { stock: cakes.map((id, i) => ({ id, price: 14 + i * 3, left: start[id] })), orders: [] } });
    const money = kit.remote({ work: (a, ledger) => { ledger.push(a); return { ok: true }; } });
    const room = { ...start };
    const boxes = kit.remote({ work: (a, ledger) => { ledger.push(a); room[a.cake] -= 1; return room[a.cake]; } });
    const bank = { for: () => { const call = money.for(); return (id, price) => call({ id, price }); } };
    const shelf = { for: () => { const call = boxes.for(); return (id, cake) => call({ id, cake }); } };
    const seen = new Map();
    const said = o => seen.get(o.id).value?.ok === true;
    const sold = cake => orders.filter(o => o.cake === cake && said(o)).length;
    const asked = cake => orders.filter(o => o.cake === cake).length;
    const paid = o => money.ledger.filter(p => p.id === o.id);
    const price = o => 14 + cakes.indexOf(o.cake) * 3;
    const missing = () => cakes.reduce((n, c) => n + Math.max(0, -room[c]), 0);
    const fine = o => said(o) ? paid(o).length === 1 && sold(o.cake) <= start[o.cake]
      : seen.get(o.id).value?.ok === false && !paid(o).length && sold(o.cake) >= start[o.cake];
    return {
      give: { db, bank, shelf }, meter: missing,
      good: () => [orders.filter(fine).length, orders.length],
      play() { orders.forEach(o => seen.set(o.id, kit.visit(o.id, o.at, () => app.placeOrder(o.id, o.cake)))); },
      check() {
        const left = Object.fromEntries(db.rows('stock').map(r => [r.id, r.left])), rows = db.rows('orders');
        return [
          { kind: 'safe', name: 'No cake was sold that does not exist', bad: cakes.filter(c => sold(c) > start[c]).map(c => c + ': ' + sold(c) + ' sold, only ' + start[c] + ' made') },
          { kind: 'works', name: 'Every cake that could be sold was sold', bad: cakes.filter(c => sold(c) < Math.min(start[c], asked(c))).map(c => c + ': only ' + sold(c) + ' of ' + Math.min(start[c], asked(c)) + ' sold') },
          { kind: 'works', name: 'The stock count matches the sales', bad: cakes.filter(c => left[c] !== start[c] - sold(c)).map(c => c + ': count says ' + left[c] + ', really ' + (start[c] - sold(c))) },
          { kind: 'works', name: 'Every sold cake was paid and saved', bad: orders.filter(o => said(o) && !(paid(o).length === 1 && paid(o)[0].price === price(o) && rows.some(r => r.id === o.id))).map(o => o.id + ' has a wrong payment or no saved order') },
          { kind: 'works', name: 'Every sold cake was packed', bad: orders.filter(o => said(o) && !boxes.ledger.some(b => b.id === o.id)).map(o => o.id + ' was never packed') },
          { kind: 'safe', name: 'Nobody paid without getting a cake', bad: orders.filter(o => !said(o) && paid(o).length).map(o => o.id + ' paid for nothing') },
          { kind: 'works', name: 'Everyone else was told sold out', bad: orders.filter(o => !said(o) && seen.get(o.id).value?.ok !== false).map(o => o.id + ' did not get a clear answer') },
        ];
      },
    };
  },
  hints: [
    'Find the cake with the bad count. Go back and read every line about that cake, in order.',
    'Two orders can be in the middle of the same function at the same moment. What did each one read?',
    'Checking the count and lowering it must be one step that no other order can get between. db offers two ways.',
  ],
  explain: 'Two orders read the same count before either saved, so both thought the cake was theirs. Locking the cake while checking and saving lets only one order in at a time.',
  fix: { 'stock.js': `async function takeCake(id, cake) {
  const unlock = await db.lock(cake);
  try {
    const row = await db.find("stock", cake);
    log.info(id + " sees " + row.left + " " + cake + " left");

    if (row.left < 1) return false;

    await db.update("stock", cake, { left: row.left - 1 });
    log.info(id + " saves " + cake + " left: " + (row.left - 1));
    return true;
  } finally { unlock(); }
}` },
  alsoFixes: [
    { why: 'save only if unchanged, else look again', 'stock.js': `async function takeCake(id, cake) {
  const row = await db.find("stock", cake);
  if (row.left < 1) return false;
  const change = { left: row.left - 1 };
  const saved = await db.update("stock", cake, change, row);
  return saved ? true : takeCake(id, cake);
}` },
    { why: 'lock around the call', 'order.js': `async function placeOrder(id, cake) {
  const unlock = await db.lock(cake);
  let got;
  try { got = await takeCake(id, cake); } finally { unlock(); }
  if (!got) return { ok: false };

  const row = await db.find("stock", cake);
  await bank(id, row.price);
  await db.insert("orders", { id, cake });
  await packCake(id, cake);
  return { ok: true };
}` },
    { why: 'one line of waiting orders in memory', 'stock.js': `const lines = {};
function takeCake(id, cake) {
  const turn = (lines[cake] || Promise.resolve()).then(async () => {
    const row = await db.find("stock", cake);
    if (row.left < 1) return false;
    await db.update("stock", cake, { left: row.left - 1 });
    return true;
  });
  lines[cake] = turn;
  return turn;
}` },
  ],
  fakes: [
    { why: 'give up when someone else was first', 'stock.js': `async function takeCake(id, cake) {
  const row = await db.find("stock", cake);
  if (row.left < 1) return false;
  const change = { left: row.left - 1 };
  return (await db.update("stock", cake, change, row)) === 1;
}` },
    { why: 'look twice', 'stock.js': `async function takeCake(id, cake) {
  if ((await db.find("stock", cake)).left < 1) return false;
  const row = await db.find("stock", cake);
  if (row.left < 1) return false;
  await db.update("stock", cake, { left: row.left - 1 });
  return true;
}` },
    { why: 'refuse when the shelf is empty, after paying', 'order.js': `async function placeOrder(id, cake) {
  if (!(await takeCake(id, cake))) return { ok: false };
  const row = await db.find("stock", cake);
  await bank(id, row.price);
  if ((await shelf(id, cake)) < 0) return { ok: false };
  await db.insert("orders", { id, cake });
  return { ok: true };
}` },
    { why: 'one cake per customer flag', 'stock.js': `const busy = new Set();
async function takeCake(id, cake) {
  if (busy.has(cake)) return false;
  busy.add(cake);
  try {
    const row = await db.find("stock", cake);
    if (row.left < 1) return false;
    await db.update("stock", cake, { left: row.left - 1 });
    return true;
  } finally { busy.delete(cake); }
}` },
  ],
};
