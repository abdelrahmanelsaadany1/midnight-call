export default {
  id: 'evening-visit-moves', title: 'The evening visit moved away', category: 'Health', level: 'medium',
  site: 'Harbor Lane Care', symptom: 'Patients with a late evening visit are missing from that day\'s board.',
  says: { who: 'Rosa, night desk', text: 'They arrive with a confirmation, but my board does not show them. I think some bookings are not saved.' },
  family: 'wrong time zone for the day', clue: 'only late hours fail', bugName: 'UTC date used as local date', goal: 'visits on the right board',
  meter: { label: 'Patients missing from the board', max: 4 }, idLike: 'V-[0-9]+',
  tools: ['db.insert(table, row)', 'db.all(table, where)', 'table "visits": { id, name, at, day }', 'clinic.offsetHours is -3 (clinic time = UTC - 3)', 'at is the visit time in milliseconds'],
  files: {
    'board.js': { fn: 'showBoard', code: `async function showBoard(day) {
  const rows = await db.all("visits", { day });
  const ids = rows.map(row => row.id);

  if (!ids.length) log.warn("no visits today (" + day + ")");
  log.info("board " + day + ": " + ids.join(", "));
  return ids;
}` },
    'booking.js': { fn: 'book', code: `async function book(id, name, at) {
  const day = dayOf(at);

  await db.insert("visits", { id, name, at, day });
  log.info("visit " + id + " saved for " + name);
}` },
    'day.js': { fn: 'dayOf', code: `function dayOf(at) {
  const stamp = new Date(at).toISOString();
  const day = stamp.slice(0, 10);

  log.info("time " + stamp + " goes on board " + day);
  return day;
}` },
  },
  variants: [
    { seed: 2, first: 31, month: 2, day: 10, list: [['Ana', 0, 9, 30], ['Bilal', 0, 14, 0], ['Cleo', 0, 21, 30], ['Dmitri', 1, 10, 15], ['Esme', 0, 23, 20], ['Fadi', 1, 0, 20], ['Gwen', 0, 16, 45], ['Hana', 1, 20, 40]] },
    { seed: 14, first: 72, month: 5, day: 30, list: [['Ines', 0, 23, 40], ['Jamal', 1, 8, 0], ['Kira', 0, 12, 30], ['Liam', 1, 21, 5], ['Mei', 0, 20, 50], ['Nils', 1, 0, 10], ['Olga', 0, 22, 0], ['Pedro', 1, 13, 0]] },
    { seed: 41, first: 118, month: 11, day: 31, list: [['Quinn', 1, 0, 15], ['Reem', 0, 11, 0], ['Sven', 1, 23, 30], ['Tara', 0, 21, 0], ['Ugo', 1, 9, 45], ['Vida', 0, 23, 50], ['Wim', 0, 18, 0], ['Yara', 1, 15, 30]] },
  ],
  sim(kit, app) {
    const { first, month, day, list } = kit.variant, db = kit.db({ tables: { visits: [] } });
    const stamp = (d, h, m) => new Date(Date.UTC(2026, month, day + d, h, m));
    const date = d => stamp(d, 12, 0).toISOString().slice(0, 10);
    const visits = list.map(([name, d, h, m], i) => ({ id: 'V-' + (first + i), name, d, at: stamp(d, h, m).getTime() + 3 * 3600000, local: date(d) + ' at ' + String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') }));
    const boards = [];
    const listed = v => (boards[v.d]?.value || []).includes(v.id);
    const elsewhere = v => (boards[1 - v.d]?.value || []).includes(v.id);
    return {
      give: { db, clinic: { offsetHours: -3 } }, meter: () => visits.filter(v => boards[v.d]?.value && !listed(v)).length,
      good: () => [visits.filter(v => listed(v) && !elsewhere(v)).length, visits.length],
      play() {
        visits.forEach((v, i) => {
          kit.at(i * 2000, () => kit.say('INFO', 'web form: ' + v.id + ' ' + v.name + ' picks ' + v.local + ' clinic time'));
          kit.visit('booking ' + v.id, i * 2000 + 100, () => app.book(v.id, v.name, v.at));
        });
        [0, 1].forEach(d => {
          const t = visits.length * 2000 + 2000 + d * 4000;
          kit.at(t, () => { boards[d] = kit.visit('board ' + date(d), t, () => app.showBoard(date(d))); });
          kit.at(t + 2000, () => {
            for (const v of visits) if (v.d === d && boards[d].value && !listed(v)) kit.say('ERROR', 'night desk: ' + v.id + ' is here for ' + v.local + ' but is not on that board. Added by hand.');
          });
        });
      },
      check() {
        return [
          { kind: 'works', name: 'Each visit is on the board of its day', bad: visits.filter(v => !listed(v)).map(v => v.id + ' is missing on ' + date(v.d)) },
          { kind: 'safe', name: 'No visit is on the wrong day', bad: visits.filter(elsewhere).map(v => v.id + ' is shown on a wrong day') },
          { kind: 'safe', name: 'The visit time was not changed', bad: visits.filter(v => !db.rows('visits').some(r => r.id === v.id && r.at === v.at)).map(v => v.id + ' was not saved with its time') },
        ];
      },
    };
  },
  hints: ['List the patients who were added by hand. What do their chosen times have in common?', 'Compare the date on the web form with the date in the next time line.', 'The stored time is UTC. The board date must be the date on the clinic wall clock.'],
  explain: 'The board day was cut from the UTC time. The clinic is 3 hours behind UTC, so visits from 21:00 already count as tomorrow there.',
  fix: { 'day.js': `function dayOf(at) {
  const stamp = new Date(at + clinic.offsetHours * 3600000);
  const day = stamp.toISOString().slice(0, 10);

  log.info("time " + stamp.toISOString() + " goes on board " + day);
  return day;
}` },
  alsoFixes: [
    { why: 'shift before asking for the day', 'booking.js': `async function book(id, name, at) {
  const day = dayOf(at + clinic.offsetHours * 3600000);
  await db.insert("visits", { id, name, at, day });
  log.info("visit " + id + " saved for " + name);
}` },
    { why: 'move the hours', 'day.js': `function dayOf(at) {
  const local = new Date(at);
  local.setUTCHours(local.getUTCHours() + clinic.offsetHours);
  return local.toISOString().slice(0, 10);
}` },
  ],
  fakes: [
    { why: 'board also shows the next day', 'board.js': `async function showBoard(day) {
  const next = new Date(Date.parse(day) + 86400000);
  const more = next.toISOString().slice(0, 10);
  const rows = await db.all("visits", { day });
  const late = await db.all("visits", { day: more });
  return rows.concat(late).map(row => row.id);
}` },
    { why: 'wrong sign', 'day.js': `function dayOf(at) {
  const local = new Date(at - clinic.offsetHours * 3600000);
  return local.toISOString().slice(0, 10);
}` },
    { why: 'move only just after midnight', 'day.js': `function dayOf(at) {
  const date = new Date(at);
  const back = date.getUTCHours() < 2 ? 86400000 : 0;
  return new Date(at - back).toISOString().slice(0, 10);
}` },
  ],
};
