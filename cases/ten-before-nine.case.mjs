export default {
  id: 'ten-before-nine', title: 'First in, last served', category: 'Food', level: 'medium',
  site: 'Ember Oven Pizza', symptom: 'Some customers who ordered early get their pizza last, and cold.',
  says: { who: 'Nadia, shift lead', text: 'The oven must be slow tonight. People who came first are still waiting.' },
  family: 'numbers sorted as text', clue: 'the order of ids is wrong', bugName: 'Text sort of numbers', goal: 'pizzas delivered hot',
  meter: { label: 'Orders waiting over 15 seconds', max: 3 }, idLike: 'ticket [0-9]+',
  start: 68400000, lasts: 60000,
  tools: ['db.find(table, id)', 'db.all(table, where)', 'db.update(table, id, change, onlyIf) returns 0 or 1'],
  files: {
    'driver.js': { fn: 'handOver', code: `async function handOver(ticket) {
  await db.update("orders", ticket, { state: "gone" });
  log.info("ticket " + ticket + " left with the driver");
}` },
    'oven.js': { fn: 'bakeNext', code: `async function bakeNext() {
  const ticket = await nextTicket();
  if (ticket === null) return;

  const order = await db.find("orders", ticket);
  const waited =
    Math.round((Date.now() - order.at) / 1000);
  log.info("ticket " + ticket + " in, waited " + waited + " s");
  if (waited > 15) {
    log.warn("ticket " + ticket + " waited too long for oven");
  }

  await db.update("orders", ticket, { state: "baking" });
  await sleep(1400);
  await handOver(ticket);
}` },
    'queue.js': { fn: 'nextTicket', code: `async function nextTicket() {
  const waiting = await db.all("orders", { state: "waiting" });
  if (waiting.length === 0) return null;

  const tickets = waiting.map((order) => order.ticket).sort();
  log.info("waiting line: " + tickets.join(", "));
  return tickets[0];
}` },
  },
  variants: [{ seed: 11, first: 7, n: 14 }, { seed: 29, first: 95, n: 13 }, { seed: 53, first: 994, n: 15 }],
  sim(kit, app) {
    const { first, n } = kit.variant, ids = Array.from({ length: n }, (_, i) => first + i);
    const db = kit.db({ tables: { orders: [] } });
    const site = db.for('site');
    const rows = () => db.rows('orders');
    const gone = {}, started = [];
    const state = id => rows().find(r => r.id === id)?.state;
    const slow = () => ids.filter((id, i) => kit.now() - (68400000 + i * 1500) > 15000 && state(id) === 'waiting').length;
    return {
      give: { db }, meter: slow,
      good: () => [ids.filter((id, i) => gone[id] !== undefined && gone[id] <= 15000).length, ids.length],
      play() {
        ids.forEach((id, i) => kit.at(i * 1500, () => {
          kit.say('INFO', 'new order, ticket ' + id);
          site.insert('orders', { id, ticket: id, at: kit.now(), state: 'waiting' });
        }));
        for (let k = 0; k < n + 6; k++) kit.visit('oven turn ' + (k + 1), 800 + k * 2000, () => app.bakeNext());
        // Watch the counter: note when each pizza goes in and when it leaves.
        for (let t = 100; t <= n * 2000 + 12000; t += 100) kit.at(t, () => {
          for (const r of rows()) {
            if (r.state !== 'waiting' && !started.includes(r.id)) started.push(r.id);
            if (r.state === 'gone' && gone[r.id] === undefined) {
              gone[r.id] = kit.now() - r.at;
              if (gone[r.id] > 15000) kit.say('ERROR', 'ticket ' + r.id + ': customer got a cold pizza after ' + Math.round(gone[r.id] / 1000) + ' s');
            }
          }
        });
      },
      check() {
        const jumped = started.filter((id, i) => started.slice(0, i).some(other => other > id));
        return [
          { kind: 'works', name: 'Every order was baked and sent out', bad: ids.filter(id => gone[id] === undefined).map(id => 'ticket ' + id + ' never left') },
          { kind: 'works', name: 'Pizzas were baked in the order they came', bad: jumped.map(id => 'ticket ' + id + ' was baked after a newer one') },
          { kind: 'safe', name: 'Nobody got a cold pizza', bad: ids.filter(id => gone[id] > 15000).map(id => 'ticket ' + id + ' took ' + Math.round(gone[id] / 1000) + ' s') },
        ];
      },
    };
  },
  hints: [
    'The oven bakes one at a time. Which ticket does it take each time, and which should it take?',
    'Read the waiting line slowly, especially where the ticket numbers get one digit longer.',
    'A plain sort() compares values as words, letter by letter. You can tell it how to compare.',
  ],
  explain: 'A plain sort() treats numbers as text, so 10 comes before 9. The older ticket was pushed to the back of the line each time a longer number arrived.',
  fix: { 'queue.js': `async function nextTicket() {
  const waiting = await db.all("orders", { state: "waiting" });
  if (waiting.length === 0) return null;

  const tickets = waiting.map((order) => order.ticket)
    .sort((a, b) => a - b);
  log.info("waiting line: " + tickets.join(", "));
  return tickets[0];
}` },
  alsoFixes: [
    { why: 'smallest number', 'queue.js': `async function nextTicket() {
  const waiting = await db.all("orders", { state: "waiting" });
  if (waiting.length === 0) return null;
  return Math.min(...waiting.map((order) => order.ticket));
}` },
    { why: 'sort by arrival time', 'queue.js': `async function nextTicket() {
  const waiting = await db.all("orders", { state: "waiting" });
  waiting.sort((a, b) => a.at - b.at);
  return waiting.length ? waiting[0].ticket : null;
}` },
  ],
  fakes: [
    { why: 'newest first', 'queue.js': `async function nextTicket() {
  const waiting = await db.all("orders", { state: "waiting" });
  const tickets = waiting.map((o) => o.ticket).sort().reverse();
  return tickets.length ? tickets[0] : null;
}` },
    { why: 'pad to two digits', 'queue.js': `async function nextTicket() {
  const waiting = await db.all("orders", { state: "waiting" });
  const tickets = waiting.map((o) => String(o.ticket).padStart(2, "0"));
  tickets.sort();
  return tickets.length ? Number(tickets[0]) : null;
}` },
    { why: 'faster oven', 'oven.js': `async function bakeNext() {
  const ticket = await nextTicket();
  if (ticket === null) return;
  await db.update("orders", ticket, { state: "baking" });
  await sleep(100);
  await handOver(ticket);
}` },
  ],
};
