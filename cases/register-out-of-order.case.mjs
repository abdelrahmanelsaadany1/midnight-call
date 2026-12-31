export default {
  id: 'register-out-of-order', title: 'The wrong pupils are absent', category: 'School', level: 'hard',
  site: 'Brookfield Register', symptom: 'Some pupils who were in class are marked absent.',
  says: { who: 'Ines, deputy head', text: 'Teachers type the empty seat numbers. I think some of them count the seats wrongly.' },
  family: 'shared data changed', clue: 'order changes after another request', bugName: 'In-place sort of shared data', goal: 'registers correct',
  meter: { label: 'Pupils wrongly marked absent', max: 6 }, idLike: '\\b(p-[0-9]+|[5-9][A-F])\\b',
  start: 30600000, lasts: 60000,
  tools: ['db.all(table, where)', 'db.insert(table, row)'],
  files: {
    'class.js': { fn: 'classList', code: `const loaded = new Map();

async function classList(cls) {
  if (!loaded.has(cls)) {
    const rows = await db.all("pupils", { cls: cls });
    loaded.set(cls, rows);
    log.info(cls + " list loaded from the database");
  }

  const list = loaded.get(cls);
  const first = list.slice(0, 3).map((p) => p.id);
  log.info(cls + " list begins: " + first.join(", "));
  return list;
}` },
    'register.js': { fn: 'takeRegister', code: `async function takeRegister(cls, day, emptySeats) {
  const list = await classList(cls);
  const absent = [];

  for (const seat of emptySeats) {
    const pupil = list[seat - 1];
    if (pupil.seat !== seat) {
      log.error(cls + " seat " + seat + " does not match " +
        pupil.id + ", who sits in seat " + pupil.seat);
    }
    const id = day + "-" + pupil.id;
    await db.insert("absences", { id, day, pupil: pupil.id });
    log.info(cls + " seat " + seat + " empty: " + pupil.id);
    absent.push(pupil.id);
  }
  return { absent: absent };
}` },
    'report.js': { fn: 'classReport', code: `async function classReport(cls) {
  const list = await classList(cls);

  const ranked = list.sort((a, b) => b.points - a.points);

  log.info(cls + " points report made, top: " + ranked[0].id);
  return { ranked: ranked.map((p) => p.id) };
}` },
  },
  variants: [
    { seed: 6, classes: { '7B': [117, 104, 131, 108, 122, 110], '8A': [209, 233, 214, 202, 227] }, points: [34, 61, 22, 75, 48, 57],
      steps: [['reg', '7B', 1, [2, 5]], ['reg', '8A', 1, [3]], ['rep', '7B'], ['reg', '7B', 2, [1, 4]], ['reg', '8A', 2, [2, 5]], ['rep', '8A'], ['reg', '8A', 3, [1]], ['reg', '7B', 3, [6]]] },
    { seed: 33, classes: { '6C': [318, 302, 325, 311, 307], '5D': [431, 405, 419, 444, 412, 427], '9A': [540, 516, 533, 508] }, points: [52, 19, 88, 40, 67, 73],
      steps: [['reg', '5D', 1, [6]], ['rep', '6C'], ['reg', '6C', 1, [1, 5]], ['reg', '9A', 1, [2]], ['rep', '5D'], ['reg', '5D', 2, [1, 3]], ['reg', '9A', 2, [4]], ['reg', '6C', 2, [3]]] },
    { seed: 71, classes: { '9E': [662, 615, 648, 603, 671, 629, 637], '7F': [758, 706, 741, 719, 733] }, points: [45, 80, 31, 92, 14, 66, 58],
      steps: [['reg', '7F', 1, [1, 2]], ['reg', '9E', 1, [7]], ['rep', '9E'], ['rep', '7F'], ['reg', '7F', 2, [5]], ['reg', '9E', 2, [2, 6]], ['rep', '9E'], ['reg', '9E', 3, [4]]] },
  ],
  sim(kit, app) {
    const { classes, points, steps } = kit.variant;
    const pupils = Object.entries(classes).flatMap(([cls, ns]) => ns.map((n, i) => ({ id: 'p-' + n, cls, seat: i + 1, points: points[i] })));
    const db = kit.db({ tables: { pupils, absences: [] } });
    const seen = [];
    const inSeat = (cls, seat) => pupils.find(p => p.cls === cls && p.seat === seat).id;
    const wanted = steps.filter(s => s[0] === 'reg').flatMap(([, cls, day, seats]) => seats.map(seat => day + '-' + inSeat(cls, seat)));
    const marked = () => db.rows('absences').map(r => r.day + '-' + r.pupil);
    const order = cls => pupils.filter(p => p.cls === cls).sort((a, b) => b.points - a.points).map(p => p.id).join();
    const regRight = v => v.a.value?.absent?.slice().sort().join() === v.seats.map(s => inSeat(v.cls, s)).sort().join() &&
      v.seats.every(s => marked().includes(v.day + '-' + inSeat(v.cls, s)));
    const regs = () => seen.filter(v => v.kind === 'reg');
    return {
      give: { db },
      meter: () => marked().filter(m => !wanted.includes(m)).length,
      good: () => [regs().filter(regRight).length, steps.filter(s => s[0] === 'reg').length],
      play() {
        steps.forEach(([kind, cls, day, seats], i) => {
          const v = { kind, cls, day, seats };
          v.a = kind === 'reg' ? kit.visit('register ' + cls + ' day ' + day, i * 800, () => app.takeRegister(cls, day, seats))
            : kit.visit('report ' + cls, i * 800, () => app.classReport(cls));
          seen.push(v);
        });
        kit.at(30000, () => { for (const m of marked().filter(m => !wanted.includes(m))) kit.say('ERROR', 'parent calls: ' + m.slice(m.indexOf('-') + 1) + ' was in class on day ' + m.split('-')[0] + ' but is marked absent'); });
      },
      check() {
        return [
          { kind: 'safe', name: 'No pupil in class was marked absent', bad: marked().filter(m => !wanted.includes(m)).map(m => 'day-pupil ' + m + ' was marked absent by mistake') },
          { kind: 'works', name: 'Every empty seat was recorded', bad: wanted.filter(m => !marked().includes(m)).map(m => 'day-pupil ' + m + ' is missing') },
          { kind: 'works', name: 'The register answers with the right pupils', bad: regs().filter(v => !regRight(v)).map(v => v.cls + ' day ' + v.day + ' answered the wrong pupils') },
          { kind: 'works', name: 'Reports rank pupils by points', bad: seen.filter(v => v.kind === 'rep' && v.a.value?.ranked?.join() !== order(v.cls)).map(v => v.cls + ' report is not in points order') },
        ];
      },
    };
  },
  hints: ['Take one class with a wrong seat. Which lines about that class were fine, and what came in between?', 'Compare "list begins" for the same class before and after a report. Nothing was loaded again.', 'classList hands out the same list every time. Some array methods change the list they are called on.'],
  explain: 'The class list is kept in memory and shared. The report sorted that very list by points, so later registers found other pupils at each seat.',
  fix: { 'report.js': `async function classReport(cls) {
  const list = await classList(cls);

  const ranked = [...list].sort((a, b) => b.points - a.points);

  log.info(cls + " points report made, top: " + ranked[0].id);
  return { ranked: ranked.map((p) => p.id) };
}` },
  alsoFixes: [
    { why: 'hand out a copy of the list', 'class.js': `const loaded = new Map();

async function classList(cls) {
  if (!loaded.has(cls)) {
    loaded.set(cls, await db.all("pupils", { cls: cls }));
  }
  return loaded.get(cls).slice();
}` },
    { why: 'find the pupil by seat number', 'register.js': `async function takeRegister(cls, day, emptySeats) {
  const list = await classList(cls);
  const absent = [];

  for (const seat of emptySeats) {
    const pupil = list.find((p) => p.seat === seat);
    const id = day + "-" + pupil.id;
    await db.insert("absences", { id, day, pupil: pupil.id });
    absent.push(pupil.id);
  }
  return { absent: absent };
}` },
  ],
  fakes: [
    { why: 'skip seats that do not match', 'register.js': `async function takeRegister(cls, day, emptySeats) {
  const list = await classList(cls);
  const absent = [];
  for (const seat of emptySeats) {
    const pupil = list[seat - 1];
    if (pupil.seat !== seat) continue;
    const id = day + "-" + pupil.id;
    await db.insert("absences", { id, day, pupil: pupil.id });
    absent.push(pupil.id);
  }
  return { absent: absent };
}` },
    { why: 'copy after sorting', 'report.js': `async function classReport(cls) {
  const list = await classList(cls);
  const ranked = list.sort((a, b) => b.points - a.points).slice();
  return { ranked: ranked.map((p) => p.id) };
}` },
    { why: 'no more ranking', 'report.js': `async function classReport(cls) {
  const list = await classList(cls);
  return { ranked: list.map((p) => p.id) };
}` },
    { why: 'sort back by name after the report', 'report.js': `async function classReport(cls) {
  const list = await classList(cls);
  const ranked = list.sort((a, b) => b.points - a.points)
    .map((p) => p.id);
  list.sort((a, b) => a.points - b.points);
  return { ranked: ranked };
}` },
  ],
};
