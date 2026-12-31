export default {
  id: 'wrong-lab-result', title: 'Somebody else\'s lab result', category: 'Health', level: 'medium',
  site: 'Fernhill Lab Portal', symptom: 'The portal holds back some results because they belong to another patient.',
  says: { who: 'Mina, patient support', text: 'The safety hold worked and nobody saw them. My guess is that the portal logins got mixed up.' },
  family: 'lists matched by position', clue: 'shift after a cancelled row', bugName: 'Misaligned arrays', goal: 'patients see the right page',
  meter: { label: 'Results on the wrong order', max: 8 }, idLike: 'T-[0-9]+',
  tools: ['db.find(table, id)', 'db.all(table)', 'db.update(table, id, change)', 'table "orders": { id, patient, tube }', 'lab() returns rows { order, tube, value }, value null if cancelled'],
  files: {
    'import.js': { fn: 'importBatch', code: `async function importBatch() {
  const orders = await db.all("orders");
  const rows = await lab();
  for (const row of rows) {
    const what = row.value === null ? "cancelled" : row.value;
    log.info("lab sent " + row.order + " tube " + row.tube +
      ": " + what);
  }
  await matchResults(orders, rows);
}` },
    'match.js': { fn: 'matchResults', code: `async function matchResults(orders, rows) {
  const ready = rows.filter(row => row.value !== null);
  log.info("matching " + ready.length + " results");

  for (let i = 0; i < ready.length; i++) {
    const { value, tube } = ready[i];
    const change = { value, from: tube };
    await db.update("orders", orders[i].id, change);
    log.info("result stored on " + orders[i].id);
  }
}` },
    'portal.js': { fn: 'openResult', code: `async function openResult(id) {
  const order = await db.find("orders", id);
  if (!order.from) {
    log.info(id + ": no result to show");
    return { value: null };
  }
  if (order.from !== order.tube) {
    log.error(id + " (tube " + order.tube + "): held, result " +
      "is from tube " + order.from);
    return { held: true };
  }
  log.info(id + ": patient sees " + order.value);
  return { value: order.value };
}` },
  },
  variants: [
    { seed: 3, order: 101, tube: 40, gone: [3], names: ['Ana', 'Ben', 'Carla', 'Dawit', 'Eun', 'Farid', 'Gita', 'Hugo'] },
    { seed: 22, order: 350, tube: 71, gone: [5], names: ['Ivo', 'Jana', 'Kenji', 'Lola', 'Milan', 'Nadia', 'Oren', 'Pia'] },
    { seed: 57, order: 620, tube: 15, gone: [1, 4], names: ['Ravi', 'Selin', 'Teo', 'Uma', 'Viktor', 'Wafa', 'Ximena', 'Yann'] },
  ],
  sim(kit, app) {
    const { order, tube, gone, names } = kit.variant;
    const orders = names.map((patient, i) => ({ id: 'T-' + (order + i), patient, tube: 'K' + (tube + i) }));
    const sent = orders.map((o, i) => ({ order: o.id, tube: o.tube, value: gone.includes(i) ? null : (40 + ((i * 17 + order) % 60)) / 10 }));
    const db = kit.db({ tables: { orders } });
    const remote = kit.remote({ work: () => sent });
    const lab = { for: () => { const call = remote.for(); return () => call({}); } };
    const seen = [];
    const misplaced = () => db.rows('orders').filter(o => o.from && o.from !== o.tube);
    const right = v => { const want = sent[v.i].value, got = v.a.value; return !!got && !got.held && (got.value ?? null) === want; };
    return {
      give: { db, lab }, meter: () => misplaced().length,
      good: () => [seen.filter(right).length, orders.length],
      play() {
        kit.visit('lab import', 0, () => app.importBatch());
        orders.forEach((o, i) => seen.push({ i, o, a: kit.visit(o.patient + ' opens ' + o.id, 5000 + i * 2000, () => app.openResult(o.id)) }));
      },
      check() {
        return [
          { kind: 'works', name: 'Finished tests show their own result', bad: seen.filter(v => sent[v.i].value !== null && !right(v)).map(v => v.o.id + ' does not show its result') },
          { kind: 'works', name: 'Cancelled tests show no result', bad: seen.filter(v => sent[v.i].value === null && !right(v)).map(v => v.o.id + ' was cancelled but has a result or a hold') },
          { kind: 'safe', name: 'No patient saw another result', bad: seen.filter(v => v.a.value && v.a.value.value != null && v.a.value.value !== sent[v.i].value).map(v => v.o.patient + ' saw a result that is not theirs') },
          { kind: 'safe', name: 'No result sits on the wrong order', bad: misplaced().map(o => o.id + ' holds the result of tube ' + o.from) },
        ];
      },
    };
  },
  hints: ['Which is the first order that was held? Read what the lab sent just before it.', 'Compare the tube in a held line with the tube the lab sent for that order.', 'After one list is filtered, position 3 in it may not mean position 3 in the other list.'],
  explain: 'The cancelled row was removed from one list but not from the other, so every later result moved up by one order. Match by id, not by position.',
  fix: { 'match.js': `async function matchResults(orders, rows) {
  const ready = rows.filter(row => row.value !== null);
  log.info("matching " + ready.length + " results");

  for (let i = 0; i < ready.length; i++) {
    const { value, tube } = ready[i];
    const change = { value, from: tube };
    await db.update("orders", ready[i].order, change);
    log.info("result stored on " + ready[i].order);
  }
}` },
  alsoFixes: [
    { why: 'walk all rows and skip cancelled', 'match.js': `async function matchResults(orders, rows) {
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].value === null) continue;
    const change = { value: rows[i].value, from: rows[i].tube };
    await db.update("orders", orders[i].id, change);
  }
}` },
    { why: 'filter both lists', 'import.js': `async function importBatch() {
  const orders = await db.all("orders");
  const rows = await lab();
  const live = orders.filter(o =>
    rows.some(r => r.order === o.id && r.value !== null));
  await matchResults(live, rows);
}` },
  ],
  fakes: [
    { why: 'portal shows it anyway', 'portal.js': `async function openResult(id) {
  const order = await db.find("orders", id);
  return { value: order.from ? order.value : null };
}` },
    { why: 'portal stays quiet', 'portal.js': `async function openResult(id) {
  const order = await db.find("orders", id);
  if (order.from !== order.tube) return { value: null };
  return { value: order.value };
}` },
    { why: 'skip the fourth order', 'match.js': `async function matchResults(orders, rows) {
  const ready = rows.filter(row => row.value !== null);
  for (let i = 0; i < ready.length; i++) {
    const { value, tube } = ready[i];
    const change = { value, from: tube };
    await db.update("orders", orders[i < 3 ? i : i + 1].id, change);
  }
}` },
  ],
};
