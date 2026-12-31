export default {
  id: 'routine-never-called', title: 'Still waiting with ticket one', category: 'Health', level: 'hard',
  site: 'Cedar Night Clinic', symptom: 'Some patients with small problems wait for hours while newer arrivals go in.',
  says: { who: 'Samir, front desk', text: 'The rooms are full all the time. I am sure we just need one more room tonight.' },
  family: 'low priority starved', clue: 'oldest ticket is never picked', bugName: 'Starvation', goal: 'patients called in time',
  meter: { label: 'Patients waiting over an hour', max: 4 }, idLike: 'N-[0-9]+',
  start: 72000000, lasts: 14400000,
  tools: ['db.insert(table, row)', 'db.all(table)', 'db.remove(table, id)', 'table "waiting": { id, urgent, since }', 'Date.now()', 'clinic promise: urgent within 30 minutes, everyone within 60'],
  files: {
    'arrivals.js': { fn: 'arrive', code: `async function arrive(id, urgent) {
  await db.insert("waiting", { id, urgent, since: Date.now() });
  log.info(id + " arrived, " + (urgent ? "urgent" : "routine"));
}` },
    'pick.js': { fn: 'pickNext', code: `function pickNext(waiting) {
  const urgent = waiting.filter(person => person.urgent);
  const line = urgent.length ? urgent : waiting;
  const next = line[0];

  log.info("next is " + next.id);
  return next;
}` },
    'rooms.js': { fn: 'callNext', code: `async function callNext(room) {
  const waiting = await db.all("waiting");
  if (!waiting.length) return null;

  const next = pickNext(waiting);
  await db.remove("waiting", next.id);
  const left = waiting.length - 1;
  log.info("room " + room + " takes " + next.id + ", " +
    left + " still waiting");
  return next.id;
}` },
  },
  // early: minutes when routine people arrive. busy: how many urgent people follow. late: a later rush of routine people.
  variants: [
    { seed: 8, first: 1, early: [0, 1, 7], busy: 16, late: 6 },
    { seed: 26, first: 40, early: [1, 8, 13], busy: 17, late: 7 },
    { seed: 73, first: 71, early: [0, 3, 9], busy: 15, late: 6 },
  ],
  sim(kit, app) {
    const { first, early, busy, late } = kit.variant, db = kit.db({ tables: { waiting: [] } });
    const min = 60000, people = [], calls = [];
    early.forEach(t => people.push({ t, urgent: false }));
    for (let i = 0; i < busy; i++) people.push({ t: i * 6 + 4, urgent: true });
    const rush = busy * 6 + 30;
    for (let i = 0; i < late; i++) people.push({ t: rush + i * 0.2, urgent: false });
    people.push({ t: rush + 2, urgent: true });
    people.sort((a, b) => a.t - b.t).forEach((p, i) => p.id = 'N-' + (first + i));
    const calledAt = p => calls.find(c => c.value === p.id)?.end ?? null;
    const waited = p => { const at = calledAt(p); return at === null ? 1e9 : (at - (72000000 + p.t * min)) / min; };
    const limit = p => p.urgent ? 30 : 60;
    const overdue = () => people.filter(p => { const at = calledAt(p), t = at === null ? kit.now() : at; return (t - (72000000 + p.t * min)) / min > 60; }).length;
    return {
      give: { db }, meter: overdue,
      good: () => [people.filter(p => waited(p) <= limit(p)).length, people.length],
      play() {
        for (const p of people) {
          kit.visit('arrival ' + p.id, p.t * min, () => app.arrive(p.id, p.urgent));
          if (!p.urgent) kit.at((p.t + 61) * min, () => { if (calledAt(p) === null) kit.say('ERROR', 'front desk: ' + p.id + ' has waited over an hour. Offered a chair and water.'); });
        }
        // A room becomes free every six minutes.
        for (let k = 1; k <= people.length + 8; k++) kit.at(k * 6 * min, () => calls.push(kit.visit('room call ' + k, k * 6 * min, () => app.callNext(1 + k % 2))));
      },
      check() {
        return [
          { kind: 'works', name: 'Everyone was called within an hour', bad: people.filter(p => !p.urgent && waited(p) > 60).map(p => p.id + ' waited more than 60 minutes') },
          { kind: 'safe', name: 'Urgent patients were seen within 30 minutes', bad: people.filter(p => p.urgent && waited(p) > 30).map(p => p.id + ' is urgent and waited too long') },
          { kind: 'safe', name: 'Nobody was called twice', bad: people.filter(p => calls.filter(c => c.value === p.id).length > 1).map(p => p.id + ' was called twice') },
        ];
      },
    };
  },
  hints: ['Pick a patient who waited too long. Count how many rooms became free while they sat there.', 'Who got each of those free rooms, and when did those people arrive?', 'A rule that says "these always go first" needs a limit, or the others may never get a turn.'],
  explain: 'Urgent patients always went first and new ones kept arriving, so routine patients never got a turn. A person who has waited long enough must move up.',
  fix: { 'pick.js': `function pickNext(waiting) {
  const old = waiting.find(p => Date.now() - p.since > 45 * 60000);
  const urgent = waiting.filter(person => person.urgent);
  const line = urgent.length ? urgent : waiting;
  const next = old || line[0];

  log.info("next is " + next.id);
  return next;
}` },
  alsoFixes: [
    { why: 'waiting score with a head start', 'pick.js': `function pickNext(waiting) {
  const score = p =>
    (Date.now() - p.since) / 60000 + (p.urgent ? 40 : 0);
  return [...waiting].sort((a, b) => score(b) - score(a))[0];
}` },
    { why: 'every third turn goes to the oldest', 'pick.js': `let turn = 0;
function pickNext(waiting) {
  turn++;
  const oldest = [...waiting].sort((a, b) => a.since - b.since)[0];
  if (turn % 3 === 0) return oldest;
  return waiting.find(p => p.urgent) || oldest;
}` },
  ],
  fakes: [
    { why: 'first come, first served', 'pick.js': `function pickNext(waiting) {
  return [...waiting].sort((a, b) => a.since - b.since)[0];
}` },
    { why: 'call two at once', 'rooms.js': `async function callNext(room) {
  const waiting = await db.all("waiting");
  if (!waiting.length) return null;
  const next = pickNext(waiting);
  await db.remove("waiting", next.id);
  const other = waiting.find(p => !p.urgent && p.id !== next.id);
  if (other) await db.remove("waiting", other.id);
  return next.id;
}` },
    { why: 'routine first after two hours', 'pick.js': `function pickNext(waiting) {
  const old = waiting.find(p => Date.now() - p.since > 120 * 60000);
  const urgent = waiting.filter(person => person.urgent);
  return old || urgent[0] || waiting[0];
}` },
  ],
};
