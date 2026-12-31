export default {
  id: 'cancelled-comes-back', title: 'Refunded, but still let in', category: 'Tickets', level: 'hard',
  site: 'Kite Field Festival', symptom: 'Some tickets that were cancelled and paid back work again at the gate.',
  says: { who: 'Omar, gate staff', text: 'A man walked in with a ticket he got a refund for. The scanner showed green. I think the scanner is broken.' },
  family: 'events out of order', clue: 'an older version arrives later', bugName: 'Out-of-order events', goal: 'gate answers correct',
  meter: { label: 'Wrong calls at the gate', max: 4 }, idLike: 'T-[0-9]+',
  start: 50400000, lasts: 60000,
  tools: ['db.find(table, id)', 'db.update(table, id, change, onlyIf) returns 0 or 1', 'db.lock(key) returns a function that unlocks'],
  files: {
    'apply.js': { fn: 'apply', code: `async function apply(event) {
  const { ticket, status, seat, version } = event;
  const change = { status, seat, version };
  await db.update("tickets", ticket, change);
  const now = status + ", seat " + seat + ", v" + version;
  log.info(ticket + " saved as " + now);
}` },
    'door.js': { fn: 'admit', code: `async function admit(ticket) {
  const row = await db.find("tickets", ticket);

  if (row.status !== "valid") {
    log.warn(ticket + " stopped, ticket is " + row.status);
    return { in: false };
  }

  log.info(ticket + " scanned green, seat " + row.seat);
  return { in: true };
}` },
    'inbox.js': { fn: 'receive', code: `async function receive(event) {
  const what = event.type + " v" + event.version;
  log.info("got " + what + " for " + event.ticket);
  await apply(event);
}` },
  },
  variants: [
    { seed: 2, first: 501, seats: 20 },
    { seed: 38, first: 724, seats: 60 },
    { seed: 71, first: 186, seats: 40 },
  ],
  sim(kit, app) {
    const v = kit.variant, mix = list => list.map(x => [kit.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    // Each story lists the news about one ticket in the order it ARRIVES. v1 is the sale itself.
    const stories = mix([
      [['seat moved', 2], ['cancelled', 3]],
      [['cancelled', 3], ['seat moved', 2]],
      [['cancelled', 2], ['restored', 3]],
      [['restored', 3], ['cancelled', 2]],
      [['seat moved', 2]],
      [['cancelled', 4], ['restored', 3], ['cancelled', 2]],
      [],
      [['seat moved', 2], ['seat moved', 2]],
    ]);
    const tickets = stories.map((news, i) => {
      const id = 'T-' + (v.first + i * 3);
      const seatAt = version => 'B' + (v.seats + i + (version - 1) * 10);
      const events = news.map(([type, version]) => ({ ticket: id, type, version, status: type === 'cancelled' ? 'cancelled' : 'valid', seat: seatAt(version) }));
      const newest = events.reduce((a, e) => e.version > a.version ? e : a, { version: 1, status: 'valid', seat: seatAt(1) });
      return { id, events, newest, first: seatAt(1) };
    });
    const db = kit.db({ tables: { tickets: tickets.map(t => ({ id: t.id, status: 'valid', seat: t.first, version: 1 })) } });
    let wrong = 0;
    const answer = t => t.a?.value?.in;
    const truth = t => t.newest.status === 'valid';
    const rowRight = t => db.rows('tickets').some(r => r.id === t.id && r.status === t.newest.status && r.seat === t.newest.seat && r.version === t.newest.version);
    return {
      give: { db },
      meter: () => wrong,
      good: () => [tickets.filter(t => answer(t) === truth(t)).length, tickets.length],
      play() {
        tickets.forEach((t, i) => t.events.forEach((e, k) => {
          kit.visit('news ' + t.id, 500 + k * 4000 + i * 450, () => app.receive({ ...e }));
        }));
        mix(tickets).forEach((t, i) => {
          const at = 20000 + i * 1200;
          t.a = kit.visit('gate ' + t.id, at, () => app.admit(t.id));
          kit.at(at + 500, () => {
            if (answer(t) === truth(t)) return;
            wrong++;
            kit.say('ERROR', answer(t) ? 'refunds: ' + t.id + ' was paid back, yet came in' : 'help desk: ' + t.id + ' has a good ticket, but is outside');
          });
        });
      },
      check() {
        return [
          { kind: 'safe', name: 'Cancelled tickets stayed out', bad: tickets.filter(t => !truth(t) && answer(t) !== false).map(t => t.id + ' is cancelled and was let in') },
          { kind: 'works', name: 'Good tickets got in', bad: tickets.filter(t => truth(t) && answer(t) !== true).map(t => t.id + ' is valid and was not let in') },
          { kind: 'works', name: 'Each ticket shows the newest news', bad: tickets.filter(t => !rowRight(t)).map(t => t.id + ' should be ' + t.newest.status + ', seat ' + t.newest.seat) },
        ];
      },
    };
  },
  hints: ['Take one ticket that got a wrong answer and read every line about it.', 'Read the version numbers in the order the news arrived.', 'News can arrive late. Compare its version with the version already saved.'],
  explain: 'News about a ticket can arrive out of order. Each one was saved as it came, so old news overwrote newer news. Skip any event that is not newer than the saved version.',
  fix: { 'apply.js': `async function apply(event) {
  const { ticket, status, seat, version } = event;
  const row = await db.find("tickets", ticket);
  if (version <= row.version) return;
  const change = { status, seat, version };
  await db.update("tickets", ticket, change);
  const now = status + ", seat " + seat + ", v" + version;
  log.info(ticket + " saved as " + now);
}` },
  alsoFixes: [
    { why: 'check before passing it on', 'inbox.js': `async function receive(event) {
  const row = await db.find("tickets", event.ticket);
  if (event.version > row.version) await apply(event);
}` },
    { why: 'lock, then compare', 'apply.js': `async function apply(event) {
  const { ticket, status, seat, version } = event;
  const unlock = await db.lock(ticket);
  try {
    const row = await db.find("tickets", ticket);
    if (row.version < version) {
      await db.update("tickets", ticket, { status, seat, version });
    }
  } finally {
    unlock();
  }
}` },
  ],
  fakes: [
    { why: 'cancelled is for ever', 'apply.js': `async function apply(event) {
  const { ticket, status, seat, version } = event;
  const row = await db.find("tickets", ticket);
  if (row.status === "cancelled") return;
  await db.update("tickets", ticket, { status, seat, version });
}` },
    { why: 'only take the very next version', 'apply.js': `async function apply(event) {
  const { ticket, status, seat, version } = event;
  const row = await db.find("tickets", ticket);
  if (version !== row.version + 1) return;
  await db.update("tickets", ticket, { status, seat, version });
}` },
    { why: 'give old news a head start', 'inbox.js': `async function receive(event) {
  await sleep(event.version * 500);
  await apply(event);
}` },
  ],
};
