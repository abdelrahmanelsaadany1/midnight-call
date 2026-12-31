export default {
  id: 'second-alarm-silent', title: 'The second alarm stays quiet', category: 'Health', level: 'hard',
  site: 'Willow Heart Unit', symptom: 'Sometimes a patient\'s heart rate goes high and no page reaches the nurse.',
  says: { who: 'Tala, charge nurse', text: 'The bedside beeped, I was close, all is well. But my pager stayed quiet. Maybe the pager is losing messages.' },
  family: 'old state never cleared', clue: 'skip message after a recovery', bugName: 'Stale flag', goal: 'high episodes paged once',
  meter: { label: 'High episodes without a page', max: 3 }, idLike: 'B-[0-9]+',
  lasts: 90000,
  tools: ['db.find(table, id)', 'db.update(table, id, change)', 'table "beds": { id, paged }', 'pager(bed, rate)', 'a heart rate over 120 is high; one page for each high period'],
  files: {
    'alarm.js': { fn: 'checkBed', code: `async function checkBed(bed, rate) {
  const row = await db.find("beds", bed);
  if (rate <= 120) {
    if (row.paged) log.info("bed " + bed + " recovered");
    return;
  }
  if (row.paged) {
    log.info("bed " + bed + " alarm already sent");
    return;
  }
  await db.update("beds", bed, { paged: true });
  await sendPage(bed, rate);
}` },
    'pager.js': { fn: 'sendPage', code: `let waiting = 0;

async function sendPage(bed, rate) {
  waiting++;
  await pager(bed, rate);
  waiting--;
  log.info("paged bed " + bed + ", " + waiting + " waiting");
}` },
    'sensor.js': { fn: 'onReading', code: `async function onReading(bed, rate) {
  log.info("bed " + bed + " heart rate " + rate);
  await checkBed(bed, rate);
}` },
  },
  variants: [
    { seed: 6, first: 1, beds: [[82, 134, 138, 88], [76, 91, 131, 129], [95, 141, 139, 114, 90, 137, 142], [70, 84, 79, 92]] },
    { seed: 23, first: 11, beds: [[128, 133, 111, 144, 140], [80, 85, 127, 135], [99, 92, 88, 93], [126, 130, 117, 96, 139, 115, 125]] },
    { seed: 59, first: 21, beds: [[90, 87, 94, 89], [146, 137, 119, 132, 128, 106, 151], [83, 124, 122, 78], [101, 136, 109, 133, 135]] },
  ],
  sim(kit, app) {
    const { first, beds } = kit.variant;
    const ids = beds.map((_, i) => 'B-' + (first + i));
    const db = kit.db({ tables: { beds: ids.map(id => ({ id, paged: false })) } });
    const remote = kit.remote({ work: (a, ledger) => { ledger.push({ ...a, at: kit.now() }); return { ok: true }; } });
    const pager = { for: () => { const call = remote.for(); return (bed, rate) => call({ bed, rate }); } };
    // One high period: it starts at the first high reading and ends before the next one starts.
    const periods = [];
    beds.forEach((rates, b) => {
      const mine = [];
      rates.forEach((r, i) => { if (r > 120 && !(i && rates[i - 1] > 120)) mine.push({ bed: ids[b], from: i * 4000 + b * 700 }); });
      mine.forEach((p, i) => { p.to = mine[i + 1] ? mine[i + 1].from : 1e9; periods.push(p); });
    });
    const pages = p => remote.ledger.filter(m => m.bed === p.bed && m.at >= p.from && m.at < p.to).length;
    let missed = 0;
    return {
      give: { db, pager }, meter: () => missed,
      good: () => [periods.filter(p => pages(p) === 1).length, periods.length],
      play() {
        beds.forEach((rates, b) => rates.forEach((rate, i) => {
          kit.visit('reading ' + ids[b] + ' number ' + (i + 1), i * 4000 + b * 700, () => app.onReading(ids[b], rate));
        }));
        for (const p of periods) kit.at(p.from + 2000, () => {
          if (!pages(p)) { missed++; kit.say('ERROR', 'monitor: bed ' + p.bed + ' is high and no page arrived. Nurse Tala went to the bed.'); }
        });
      },
      check() {
        return [
          { kind: 'safe', name: 'Every high period was paged', bad: periods.filter(p => !pages(p)).map(p => p.bed + ' went high and nobody was paged') },
          { kind: 'works', name: 'No repeat pages in one high period', bad: periods.filter(p => pages(p) > 1).map(p => p.bed + ' was paged ' + pages(p) + ' times') },
          { kind: 'works', name: 'No page without a high heart rate', bad: remote.ledger.filter(m => !(m.rate > 120)).map(m => m.bed + ' was paged at ' + m.rate) },
        ];
      },
    };
  },
  hints: ['Find the bed with a missed page and read all of its lines from the start.', 'What happened to this bed earlier, and what should that have changed?', 'A "we already told them" mark is only true while the same problem is still going on.'],
  explain: 'The bed was marked as paged and the mark stayed after the heart rate went back to normal. The next high period looked like the old one.',
  fix: { 'alarm.js': `async function checkBed(bed, rate) {
  const row = await db.find("beds", bed);
  if (rate <= 120) {
    if (row.paged) log.info("bed " + bed + " recovered");
    await db.update("beds", bed, { paged: false });
    return;
  }
  if (row.paged) {
    log.info("bed " + bed + " alarm already sent");
    return;
  }
  await db.update("beds", bed, { paged: true });
  await sendPage(bed, rate);
}` },
  alsoFixes: [
    { why: 'the sensor clears the mark', 'sensor.js': `async function onReading(bed, rate) {
  log.info("bed " + bed + " heart rate " + rate);
  if (rate <= 120) await db.update("beds", bed, { paged: false });
  await checkBed(bed, rate);
}` },
    { why: 'a set in memory', 'alarm.js': `const paged = new Set();
async function checkBed(bed, rate) {
  if (rate <= 120) return paged.delete(bed);
  if (paged.has(bed)) return;
  paged.add(bed);
  await sendPage(bed, rate);
}` },
  ],
  fakes: [
    { why: 'page on every high reading', 'alarm.js': `async function checkBed(bed, rate) {
  if (rate > 120) await sendPage(bed, rate);
}` },
    { why: 'pager clears the mark', 'pager.js': `async function sendPage(bed, rate) {
  await pager(bed, rate);
  await db.update("beds", bed, { paged: false });
}` },
    { why: 'clear only when very calm', 'sensor.js': `async function onReading(bed, rate) {
  log.info("bed " + bed + " heart rate " + rate);
  if (rate < 100) await db.update("beds", bed, { paged: false });
  await checkBed(bed, rate);
}` },
  ],
};
