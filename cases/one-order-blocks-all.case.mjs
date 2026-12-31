export default {
  id: 'one-order-blocks-all', title: 'The kitchen printer goes quiet', category: 'Food', level: 'hard',
  site: 'Two Spoons Canteen', symptom: 'The kitchen stops getting tickets, and new orders are never cooked.',
  says: { who: 'Bea, head cook', text: 'Nothing has printed for ages. I changed the paper roll twice, it must be broken.' },
  family: 'one bad message blocks the queue', clue: 'the same id fails again and again', bugName: 'Poison message', goal: 'orders printed in time',
  meter: { label: 'Orders waiting for a ticket', max: 10 }, idLike: 'order [0-9]+',
  start: 41400000, lasts: 60000,
  tools: ['db.find(table, id)', 'db.all(table, where)', 'db.insert(table, row)', 'db.update(table, id, change, onlyIf) returns 0 or 1', 'db.remove(table, id)', 'printer(order, text)'],
  files: {
    'intake.js': { fn: 'takeOrder', code: `async function takeOrder(id, items) {
  await db.insert("orders", { id: id, items: items });
  await db.insert("jobs", {
    id: id, turn: Date.now(), state: "waiting",
  });
  log.info("order " + id + " joins the line");
}` },
    'printer.js': { fn: 'printTicket', code: `async function printTicket(id) {
  const order = await db.find("orders", id);

  try {
    await printer(id, order.items.join(", "));
  } catch (error) {
    log.error("cannot print order " + id + ":", error.message);
    throw error;
  }
  log.info("ticket printed for order " + id);
}` },
    'worker.js': { fn: 'work', code: `async function work() {
  const jobs = await db.all("jobs", { state: "waiting" });
  if (jobs.length === 0) return;

  jobs.sort((a, b) => a.turn - b.turn);
  const job = jobs[0];
  const size = jobs.length;
  log.info("next: order " + job.id + ", " + size + " in line");

  try {
    await printTicket(job.id);
    await db.update("jobs", job.id, { state: "printed" });
  } catch (error) {
    await db.update("jobs", job.id, { turn: job.turn - 1 });
  }
}` },
  },
  variants: [
    { seed: 6, first: 51, n: 12, bad: [3], jam: 1, poison: 'emoji' },
    { seed: 34, first: 880, n: 11, bad: [1, 6], jam: 4, poison: 'empty' },
    { seed: 59, first: 207, n: 13, bad: [5], jam: 8, poison: 'long' },
  ],
  sim(kit, app) {
    const { first, n, bad, jam, poison } = kit.variant, ids = Array.from({ length: n }, (_, i) => first + i);
    const menu = ['soup', 'rice bowl', 'flatbread', 'salad', 'dumplings', 'lemonade'];
    const items = i => {
      if (!bad.includes(i)) return [menu[i % 6], menu[(i + 2) % 6]];
      if (poison === 'empty') return [];
      if (poison === 'long') return Array.from({ length: 40 }, () => 'dumplings');
      return ['soup', 'extra hot \u{1F336}'];
    };
    const db = kit.db({ tables: { orders: [], jobs: [] } });
    let jammed = false;
    const printer = kit.remote({ work: (a, ledger) => {
      if (!a.text) throw Error('nothing to print');
      if (a.text.length > 200) throw Error('ticket is too long');
      if (/[^ -~]/.test(a.text)) throw Error('unknown character in text');
      if (a.order === ids[jam] && !jammed) { jammed = true; throw Error('paper jam'); }
      ledger.push({ order: a.order, at: kit.now() });
      return { ok: true };
    } });
    const printerFor = printer.for;
    printer.for = () => { const call = printerFor(); return (order, text) => call({ order, text }); };
    const good = ids.filter((_, i) => !bad.includes(i));
    const tickets = id => printer.ledger.filter(t => t.order === id);
    const came = {};
    const inTime = id => tickets(id).length === 1 && tickets(id)[0].at - came[id] <= 8000;
    const waiting = () => ids.filter(id => came[id] !== undefined && !tickets(id).length).length;
    return {
      give: { db, printer }, meter: waiting,
      good: () => [good.filter(inTime).length, good.length],
      play() {
        ids.forEach((id, i) => {
          kit.visit('order ' + id, i * 1300, () => { came[id] = kit.now(); return app.takeOrder(id, items(i)); });
          if (!bad.includes(i)) kit.at(i * 1300 + 8000, () => {
            if (!tickets(id).length) kit.say('ERROR', 'order ' + id + ': no ticket in the kitchen after 8 seconds');
          });
        });
        for (let k = 0; k < 24; k++) kit.visit('printer turn ' + (k + 1), 600 + k * 1000, () => app.work());
      },
      check() {
        const jobs = db.rows('jobs');
        return [
          { kind: 'works', name: 'Every good order got one ticket', bad: good.filter(id => tickets(id).length !== 1).map(id => 'order ' + id + ' got ' + tickets(id).length + ' tickets') },
          { kind: 'works', name: 'Tickets came out in time', bad: good.filter(id => tickets(id).length && !inTime(id)).map(id => 'order ' + id + ' waited ' + Math.round((tickets(id)[0].at - came[id]) / 1000) + ' s') },
          { kind: 'safe', name: 'No order was thrown away', bad: ids.filter(id => !tickets(id).length && !jobs.some(j => j.id === id)).map(id => 'order ' + id + ' is gone with no ticket') },
          { kind: 'safe', name: 'Nothing is marked printed without a ticket', bad: jobs.filter(j => j.state === 'printed' && !tickets(j.id).length).map(j => 'order ' + j.id + ' says printed, but no ticket exists') },
        ];
      },
    };
  },
  hints: [
    'Which order is the printer working on, turn after turn? What happens to the ones behind it?',
    'When a print fails, look at where that order goes in the line.',
    'Some failures pass and some never do. A failed job must let the others go first, without being thrown away.',
  ],
  explain: 'One order could never be printed, and every failure put it back at the front of the line. Failed work should wait behind the rest, or be set aside after a few tries.',
  fix: { 'worker.js': `async function work() {
  const jobs = await db.all("jobs", { state: "waiting" });
  if (jobs.length === 0) return;

  jobs.sort((a, b) => a.turn - b.turn);
  const job = jobs[0];
  const size = jobs.length;
  log.info("next: order " + job.id + ", " + size + " in line");

  try {
    await printTicket(job.id);
    await db.update("jobs", job.id, { state: "printed" });
  } catch (error) {
    await db.update("jobs", job.id, { turn: Date.now() });
  }
}` },
  alsoFixes: [
    { why: 'set aside after three tries', 'worker.js': `async function work() {
  const jobs = await db.all("jobs", { state: "waiting" });
  if (jobs.length === 0) return;
  jobs.sort((a, b) => a.turn - b.turn);
  const job = jobs[0];
  try {
    await printTicket(job.id);
    await db.update("jobs", job.id, { state: "printed" });
  } catch (error) {
    const tries = (job.tries || 0) + 1;
    const state = tries < 3 ? "waiting" : "stuck";
    await db.update("jobs", job.id, { tries: tries, state: state });
  }
}` },
    { why: 'the printer step sets hopeless jobs aside', 'printer.js': `async function printTicket(id) {
  const order = await db.find("orders", id);
  try {
    await printer(id, order.items.join(", "));
  } catch (error) {
    const job = await db.find("jobs", id);
    const tries = (job.tries || 0) + 1;
    const state = tries < 3 ? "waiting" : "stuck";
    await db.update("jobs", id, { tries: tries, state: state });
    throw error;
  }
}` },
  ],
  fakes: [
    { why: 'drop it at the first failure', 'worker.js': `async function work() {
  const jobs = await db.all("jobs", { state: "waiting" });
  if (jobs.length === 0) return;
  jobs.sort((a, b) => a.turn - b.turn);
  try {
    await printTicket(jobs[0].id);
    await db.update("jobs", jobs[0].id, { state: "printed" });
  } catch (error) {
    await db.update("jobs", jobs[0].id, { state: "failed" });
  }
}` },
    { why: 'pretend it printed', 'printer.js': `async function printTicket(id) {
  const order = await db.find("orders", id);
  try {
    await printer(id, order.items.join(", "));
  } catch (error) {
    log.warn("skipped order " + id);
  }
}` },
    { why: 'only clean the text', 'printer.js': `async function printTicket(id) {
  const order = await db.find("orders", id);
  const text = order.items.join(", ").replace(/[^ -~]/g, "");
  await printer(id, text);
}` },
    { why: 'delete the bad job', 'worker.js': `async function work() {
  const jobs = await db.all("jobs", { state: "waiting" });
  if (jobs.length === 0) return;
  jobs.sort((a, b) => a.turn - b.turn);
  try {
    await printTicket(jobs[0].id);
    await db.update("jobs", jobs[0].id, { state: "printed" });
  } catch (error) {
    await db.remove("jobs", jobs[0].id);
  }
}` },
  ],
};
