export default {
  id: 'driver-undefined', title: 'Your driver is undefined', category: 'Food', level: 'medium',
  site: 'Parcel Spoon', symptom: 'The tracking page sometimes shows no driver name for a fresh order.',
  says: { who: 'Leo, support agent', text: 'Callers read "driver undefined" to me. When they look again later, a name is there.' },
  family: 'async work not awaited', clue: 'lines happen in the wrong order', bugName: 'Missing await in forEach', goal: 'tracking pages correct',
  meter: { label: 'Pages shown with no driver', max: 12 }, idLike: 'order [0-9]+',
  start: 70200000, lasts: 60000,
  tools: ['db.find(table, id)', 'db.all(table, where)', 'db.update(table, id, change, onlyIf) returns 0 or 1', 'db.insert(table, row)'],
  files: {
    'assign.js': { fn: 'assignDrivers', code: `async function assignDrivers(ids) {
  const free = await db.all("drivers", { job: null });

  ids.forEach(async (id, i) => {
    const driver = free[i];
    await db.update("drivers", driver.id, { job: id });
    await db.update("orders", id, { driver: driver.name });
    log.info("order " + id + " gets driver " + driver.name);
  });

  log.info("assigning finished for " + ids.length + " orders");
}` },
    'order.js': { fn: 'sendBatch', code: `async function sendBatch(ids) {
  log.info("new batch: order " + ids.join(", order "));
  await assignDrivers(ids);
  await Promise.all(ids.map((id) => showTracking(id)));
}` },
    'track.js': { fn: 'showTracking', code: `async function showTracking(id) {
  const order = await db.find("orders", id);
  const text = "driver " + order.driver + " is on the way";
  await db.insert("pages", {
    id: id + "@" + Date.now(), order: id, text: text,
  });

  if (order.driver) {
    log.info("order " + id + " page: " + text);
  } else {
    log.error("order " + id + " page: " + text);
  }
}` },
  },
  variants: [{ seed: 8, first: 31, sizes: [3, 2, 3, 2] }, { seed: 25, first: 614, sizes: [2, 4, 2, 3] }, { seed: 92, first: 180, sizes: [4, 3, 2, 2] }],
  sim(kit, app) {
    const { first, sizes } = kit.variant, batches = [];
    let next = first;
    for (const size of sizes) batches.push(Array.from({ length: size }, () => next++));
    const ids = batches.flat();
    const names = ['Omar', 'Ines', 'Pavel', 'Kira', 'Bruno', 'Selin', 'Marta', 'Yusuf', 'Aiko', 'Dario', 'Freya', 'Niko', 'Hana', 'Theo'];
    const db = kit.db({ tables: {
      orders: ids.map(id => ({ id })),
      drivers: names.map((name, i) => ({ id: i + 1, name, job: null })),
      pages: [],
    } });
    const pages = () => db.rows('pages');
    const driverOf = id => db.rows('orders').find(o => o.id === id)?.driver;
    const jobs = id => db.rows('drivers').filter(d => d.job === id).length;
    const right = p => driverOf(p.order) !== undefined && p.text === 'driver ' + driverOf(p.order) + ' is on the way';
    return {
      give: { db }, meter: () => pages().filter(p => p.text.includes('undefined')).length,
      good: () => [ids.filter(id => pages().some(p => p.order === id) && pages().filter(p => p.order === id).every(right)).length, ids.length],
      play() {
        batches.forEach((batch, b) => {
          kit.visit('batch ' + (b + 1), b * 4000, () => app.sendBatch(batch));
          // One customer of each batch looks again a moment later.
          kit.visit('second look ' + (b + 1), b * 4000 + 2000, () => app.showTracking(batch[0]));
        });
      },
      check() {
        return [
          { kind: 'works', name: 'Every order got a driver', bad: ids.filter(id => !driverOf(id) || jobs(id) !== 1).map(id => 'order ' + id + ' has no single driver') },
          { kind: 'works', name: 'Every order had its tracking page', bad: ids.filter(id => !pages().some(p => p.order === id)).map(id => 'order ' + id + ' had no page') },
          { kind: 'safe', name: 'Every page named the right driver', bad: pages().filter(p => !right(p)).map(p => 'order ' + p.order + ' page said: ' + p.text) },
        ];
      },
    };
  },
  hints: [
    'Find one bad page. Which lines about that order come before it, and which come after?',
    '"assigning finished" should be the last thing assigning says. Is it?',
    'forEach starts the work for each item and does not wait for any of it. Other loops can wait.',
  ],
  explain: 'forEach ignores what an async function returns, so assigning "finished" while the drivers were still being saved. The tracking page was built too early and read an order with no driver.',
  fix: { 'assign.js': `async function assignDrivers(ids) {
  const free = await db.all("drivers", { job: null });

  for (const [i, id] of ids.entries()) {
    const driver = free[i];
    await db.update("drivers", driver.id, { job: id });
    await db.update("orders", id, { driver: driver.name });
    log.info("order " + id + " gets driver " + driver.name);
  }

  log.info("assigning finished for " + ids.length + " orders");
}` },
  alsoFixes: [
    { why: 'wait for all at once', 'assign.js': `async function assignDrivers(ids) {
  const free = await db.all("drivers", { job: null });

  await Promise.all(ids.map(async (id, i) => {
    const driver = free[i];
    await db.update("drivers", driver.id, { job: id });
    await db.update("orders", id, { driver: driver.name });
  }));
}` },
    { why: 'the page waits until the driver is saved', 'track.js': `async function showTracking(id) {
  let order = await db.find("orders", id);
  while (!order.driver) {
    await sleep(20);
    order = await db.find("orders", id);
  }
  const text = "driver " + order.driver + " is on the way";
  await db.insert("pages", {
    id: id + "@" + Date.now(), order: id, text: text,
  });
}` },
  ],
  fakes: [
    { why: 'await in front of forEach', 'assign.js': `async function assignDrivers(ids) {
  const free = await db.all("drivers", { job: null });

  await ids.forEach(async (id, i) => {
    const driver = free[i];
    await db.update("drivers", driver.id, { job: id });
    await db.update("orders", id, { driver: driver.name });
  });
}` },
    { why: 'hide the word', 'track.js': `async function showTracking(id) {
  const order = await db.find("orders", id);
  const name = order.driver || "soon";
  await db.insert("pages", {
    id: id + "@" + Date.now(), order: id,
    text: "driver " + name + " is on the way",
  });
}` },
    { why: 'no page until there is a driver', 'track.js': `async function showTracking(id) {
  const order = await db.find("orders", id);
  if (!order.driver) return;
  await db.insert("pages", {
    id: id + "@" + Date.now(), order: id,
    text: "driver " + order.driver + " is on the way",
  });
}` },
  ],
};
