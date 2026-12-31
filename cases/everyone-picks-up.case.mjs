export default {
  id: 'everyone-picks-up', title: 'Nobody gets a delivery', category: 'Food', level: 'easy',
  site: 'Saffron Cart', symptom: 'People who asked for delivery never get their food.',
  says: { who: 'Sami, driver', text: 'We have been sitting here all evening. Is nobody ordering delivery today?' },
  family: 'assignment in a condition', clue: 'a value changes between two lines', bugName: 'Assignment instead of comparison',
  goal: 'orders handled correctly',
  meter: { label: 'Deliveries with no driver', max: 6 }, idLike: 'order [0-9]+',
  start: 64800000, lasts: 60000,
  tools: ['db.find(table, id)', 'db.all(table, where)', 'db.update(table, id, change, onlyIf) returns 0 or 1', 'sms(order, text)'],
  files: {
    'drivers.js': { fn: 'planDriver', code: `async function planDriver(order) {
  if (order.type === "delivery") {
    const free = await db.all("drivers", { job: null });
    await db.update("drivers", free[0].id, { job: order.id });
    log.info(free[0].name + " takes order " + order.id);
  }

  const all = await db.all("drivers");
  const idle = all.filter((d) => d.job === null).length;
  const busy = all.length - idle;
  log.info(busy + " jobs, " + idle + " drivers idle");
}` },
    'notify.js': { fn: 'tellCustomer', code: `async function tellCustomer(id, text) {
  await sms(id, text);
  log.info("message for order " + id + ": " + text);
}` },
    'route.js': { fn: 'routeOrder', code: `async function routeOrder(id) {
  const order = await db.find("orders", id);
  log.info("order " + id + " came in, type " + order.type);

  if (order.type = "pickup") {
    await tellCustomer(id, "ready at the counter soon");
  } else {
    await tellCustomer(id, "a driver will bring it");
  }

  await planDriver(order);
  log.info("order " + id + " routed as " + order.type);
}` },
  },
  variants: [
    { seed: 5, first: 301, types: 'ddpddpdd' },
    { seed: 19, first: 742, types: 'pddpdpdd' },
    { seed: 63, first: 518, types: 'dpdpddpdp' },
  ],
  sim(kit, app) {
    const { first, types } = kit.variant, ids = types.split('').map((_, i) => first + i);
    const isDelivery = i => types[i] === 'd';
    const names = ['Sami', 'Rita', 'Jonas', 'Mei', 'Tariq', 'Lucia'];
    const db = kit.db({ tables: {
      orders: ids.map((id, i) => ({ id, type: isDelivery(i) ? 'delivery' : 'pickup' })),
      drivers: names.map((name, i) => ({ id: i + 1, name, job: null })),
    } });
    const sms = kit.remote({ work: (a, ledger) => { ledger.push(a); return { ok: true }; } });
    const smsFor = sms.for;
    sms.for = () => { const call = smsFor(); return (order, text) => call({ order, text }); };
    const driven = id => db.rows('drivers').some(d => d.job === id);
    const placed = [];
    const stranded = () => ids.filter((id, i) => isDelivery(i) && placed.includes(id) && !driven(id)).length;
    const late = new Set();
    return {
      give: { db, sms }, meter: () => late.size,
      good: () => [ids.filter((id, i) => driven(id) === isDelivery(i)).length, ids.length],
      play() {
        ids.forEach((id, i) => {
          kit.visit('order ' + id, i * 2000, () => { placed.push(id); return app.routeOrder(id); });
          if (isDelivery(i)) kit.at(i * 2000 + 3000, () => {
            if (stranded() && !driven(id)) { late.add(id); kit.say('ERROR', 'order ' + id + ': customer at home is still waiting for the food'); }
          });
        });
      },
      check() {
        const texts = id => sms.ledger.filter(m => m.order === id).map(m => m.text);
        const right = i => isDelivery(i) ? 'a driver will bring it' : 'ready at the counter soon';
        return [
          { kind: 'works', name: 'Every delivery order has a driver', bad: ids.filter((id, i) => isDelivery(i) && !driven(id)).map(id => 'order ' + id + ' has no driver') },
          { kind: 'safe', name: 'No driver was sent for a pickup order', bad: ids.filter((id, i) => !isDelivery(i) && driven(id)).map(id => 'order ' + id + ' is a pickup but has a driver') },
          { kind: 'works', name: 'Every customer got the right message', bad: ids.filter((id, i) => texts(id).length !== 1 || texts(id)[0] !== right(i)).map(id => 'order ' + id + ' got: ' + (texts(id).join(' and ') || 'nothing')) },
        ];
      },
    };
  },
  hints: [
    'Follow one order from the first line to the last. Does anything about it change?',
    'Compare the type when the order came in with the type when it was routed.',
    'One equals sign stores a value. Three equals signs ask a question.',
  ],
  explain: 'The check used one equals sign, so it wrote "pickup" into every order instead of asking. A written text counts as true, so every order took the pickup path.',
  fix: { 'route.js': `async function routeOrder(id) {
  const order = await db.find("orders", id);
  log.info("order " + id + " came in, type " + order.type);

  if (order.type === "pickup") {
    await tellCustomer(id, "ready at the counter soon");
  } else {
    await tellCustomer(id, "a driver will bring it");
  }

  await planDriver(order);
  log.info("order " + id + " routed as " + order.type);
}` },
  alsoFixes: [
    { why: 'ask for delivery first', 'route.js': `async function routeOrder(id) {
  const order = await db.find("orders", id);
  const text = order.type === "delivery"
    ? "a driver will bring it"
    : "ready at the counter soon";
  await tellCustomer(id, text);
  await planDriver(order);
}` },
    { why: 'named yes or no', 'route.js': `async function routeOrder(id) {
  const order = await db.find("orders", id);
  const collects = order.type == "pickup";
  if (collects) await tellCustomer(id, "ready at the counter soon");
  else await tellCustomer(id, "a driver will bring it");
  await planDriver(order);
}` },
  ],
  fakes: [
    { why: 'a driver for everybody', 'drivers.js': `async function planDriver(order) {
  const free = await db.all("drivers", { job: null });
  if (free.length) {
    await db.update("drivers", free[0].id, { job: order.id });
  }
}` },
    { why: 'compare with the other word, still one sign', 'route.js': `async function routeOrder(id) {
  const order = await db.find("orders", id);
  if (order.type = "delivery") {
    await tellCustomer(id, "a driver will bring it");
  } else {
    await tellCustomer(id, "ready at the counter soon");
  }
  await planDriver(order);
}` },
    { why: 'fix the drivers only', 'drivers.js': `async function planDriver(order) {
  const saved = await db.find("orders", order.id);
  if (saved.type !== "delivery") return;
  const free = await db.all("drivers", { job: null });
  await db.update("drivers", free[0].id, { job: order.id });
}` },
  ],
};
