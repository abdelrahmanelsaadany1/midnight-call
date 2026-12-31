export default {
  id: 'booked-next-month', title: 'The room is a month late', category: 'Tickets', level: 'easy',
  site: 'Pinecrest Lodge', symptom: 'Guests get a confirmation for a night one month after the one they asked for.',
  says: { who: 'Noura, lodge manager', text: 'A guest asked for spring and got a room much later. Another was told we are closed, but we are open then.' },
  family: 'month counted from zero', clue: 'the date changes between two lines', bugName: 'Zero-based month', goal: 'requests answered for the right night',
  meter: { label: 'Requests turned away', max: 4 }, idLike: 'B-[0-9]+',
  start: 36000000, lasts: 60000,
  tools: ['db.find(table, id)', 'db.all(table, where)', 'db.insert(table, row)', 'mail({ to, room, night })'],
  files: {
    'confirm.js': { fn: 'confirm', code: `async function confirm(ask) {
  log.info(ask.id + " asks for night " + ask.arrive);

  const night = toDate(ask.id, ask.arrive);
  const day = night.toISOString().slice(0, 10);
  const room = await takeRoom(ask.id, day);
  if (!room) return { ok: false };

  const row = { id: ask.id, night: day, room };
  await db.insert("bookings", row);
  await mail({ to: ask.guest, room, night: day });
  log.info(ask.id + " confirmation sent");
  return { ok: true, night: day };
}` },
    'dates.js': { fn: 'toDate', code: `function toDate(id, text) {
  const [year, month, day] = text.split("-").map(Number);
  const night = new Date(year, month, day);
  log.info(id + " night set to " + night.toISOString());
  return night;
}` },
    'rooms.js': { fn: 'takeRoom', code: `async function takeRoom(id, day) {
  const season = await db.find("season", "this year");

  if (day < season.from || day > season.to) {
    log.error(id + " refused: closed for season on " + day);
    return null;
  }

  const taken = await db.all("bookings", { night: day });
  const rooms = await db.all("rooms");
  const free = r => !taken.some(t => t.room === r.id);
  const room = rooms.find(free);

  if (!room) {
    log.warn(id + " refused: no room left on " + day);
    return null;
  }

  log.info(id + " gets room " + room.id);
  return room.id;
}` },
  },
  // open: nights inside the season. shut: nights outside it, which must still be refused.
  variants: [
    { seed: 4, first: 410, open: ['03-14', '10-09', '05-02', '08-31', '10-24', '06-20'], shut: ['02-12', '11-20'] },
    { seed: 19, first: 730, open: ['10-17', '07-31', '04-05', '10-03', '03-08', '09-11'], shut: ['11-06', '02-25'] },
    { seed: 52, first: 260, open: ['05-31', '03-27', '10-29', '04-18', '07-06', '10-12'], shut: ['02-03', '12-04'] },
  ],
  sim(kit, app) {
    const v = kit.variant, names = ['Amal', 'Bruno', 'Chen', 'Dalia', 'Emre', 'Farah', 'Goran', 'Hana', 'Ivo', 'Jana'];
    const db = kit.db({ tables: { season: [{ id: 'this year', from: '2027-03-01', to: '2027-10-31' }], rooms: [1, 2, 3, 4, 5, 6].map(id => ({ id })), bookings: [] } });
    const mail = kit.remote({ work: (a, ledger) => { ledger.push(a); return { ok: true }; } });
    const list = v.open.map(d => ({ d, open: true })).concat(v.shut.map(d => ({ d, open: false })));
    const order = list.map(x => [kit.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    // The first two are always one open night and one that the season refuses.
    order.sort((a, b) => (b.d === v.open[0]) - (a.d === v.open[0]) || (b.d === v.open[1]) - (a.d === v.open[1]));
    const asks = order.map((x, i) => ({ id: 'B-' + (v.first + i * 3), guest: names[(i + v.seed) % names.length], arrive: '2027-' + x.d, open: x.open }));
    const right = q => {
      const row = db.rows('bookings').find(r => r.id === q.id), sent = mail.ledger.filter(m => m.to === q.guest);
      if (!q.open) return q.a.value?.ok === false && !row && !sent.length;
      return q.a.value?.ok === true && row?.night === q.arrive && sent.length === 1 && sent[0].night === q.arrive && sent[0].room === row.room;
    };
    return {
      give: { db, mail: mail },
      meter: () => asks.filter(q => q.a?.value?.ok === false).length,
      good: () => [asks.filter(right).length, asks.length],
      play() {
        asks.forEach((q, i) => { q.a = kit.visit(q.id, i * 900, () => app.confirm({ id: q.id, guest: q.guest, arrive: q.arrive })); });
      },
      check() {
        return [
          { kind: 'works', name: 'Open nights were booked and confirmed', bad: asks.filter(q => q.open && !right(q)).map(q => q.id + ' asked for ' + q.arrive + ' and did not get it') },
          { kind: 'safe', name: 'Closed nights were refused', bad: asks.filter(q => !q.open && !right(q)).map(q => q.id + ' asked for ' + q.arrive + ', when the lodge is shut') },
        ];
      },
    };
  },
  hints: ['Pick one booking id and read all its lines from top to bottom.', 'Compare the night the guest asked for with the night that was used.', 'In JavaScript, new Date(year, month, day) counts January as month 0.'],
  explain: 'The date maker passed months as 1 to 12, but JavaScript counts them from 0 to 11. Every night moved one month forward.',
  fix: { 'dates.js': `function toDate(id, text) {
  const [year, month, day] = text.split("-").map(Number);
  const night = new Date(year, month - 1, day);
  log.info(id + " night set to " + night.toISOString());
  return night;
}` },
  alsoFixes: [
    { why: 'let Date read the text', 'dates.js': `function toDate(id, text) {
  const night = new Date(text);
  log.info(id + " night set to " + night.toISOString());
  return night;
}` },
    { why: 'skip the date maker', 'confirm.js': `async function confirm(ask) {
  const day = ask.arrive;
  const room = await takeRoom(ask.id, day);
  if (!room) return { ok: false };
  const row = { id: ask.id, night: day, room };
  await db.insert("bookings", row);
  await mail({ to: ask.guest, room, night: day });
  return { ok: true, night: day };
}` },
  ],
  fakes: [
    { why: 'go back thirty days', 'dates.js': `function toDate(id, text) {
  const [year, month, day] = text.split("-").map(Number);
  return new Date(year, month, day - 30);
}` },
    { why: 'ignore the season', 'rooms.js': `async function takeRoom(id, day) {
  const taken = await db.all("bookings", { night: day });
  const rooms = await db.all("rooms");
  return rooms.find(r => !taken.some(b => b.room === r.id)).id;
}` },
  ],
};
