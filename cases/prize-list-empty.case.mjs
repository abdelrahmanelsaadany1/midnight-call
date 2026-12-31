export default {
  id: 'prize-list-empty', title: 'Nobody gets the merit prize', category: 'School', level: 'medium',
  site: 'Cedar Prize Day', symptom: 'The merit list comes out empty, although some pupils should be on it.',
  says: { who: 'Omar, head of year', text: 'Not one pupil above 80? The limit must be set too high this year.' },
  family: 'old data format', clue: 'only some records give NaN', bugName: 'Legacy data not converted', goal: 'pupils judged correctly',
  meter: { label: 'Empty merit lists', max: 3 }, idLike: '\\bp-[0-9]+\\b',
  start: 32400000, lasts: 30000,
  tools: ['db.find(table, id): tables are pupils, marks, scale', 'db.all(table, where)'],
  files: {
    'prize.js': { fn: 'meritList', code: `async function meritList(year) {
  const pupils = await db.all("pupils", { year: year });
  const winners = [];

  for (const pupil of pupils) {
    const scores = await readScores(pupil.id);
    const average = await averageOf(pupil.id, scores);
    if (average > 80) winners.push(pupil.id);
  }

  log.info(year + ": " + winners.length + " pupils above 80");
  if (winners.length === 0) {
    log.error(year + ": the merit list is empty");
  }
  return { winners: winners };
}` },
    'reader.js': { fn: 'readScores', code: `async function readScores(pupil) {
  const rows = await db.all("marks", { pupil: pupil });
  const scores = [];

  for (const row of rows) {
    scores.push(row.score);
  }

  log.info(pupil + " scores: " + scores.join(", "));
  return scores;
}` },
    'total.js': { fn: 'averageOf', code: `function averageOf(pupil, scores) {
  let sum = 0;
  for (const score of scores) {
    sum += score;
  }

  const average = Math.round((sum / scores.length) * 10) / 10;
  log.info(pupil + " average: " + average);
  return average;
}` },
  },
  variants: [
    { seed: 8, years: {
      'year-7': { 'p-11': [88, 'A-', 84], 'p-12': [72, 68, 74], 'p-13': [90, 'C', 82] },
      'year-8': { 'p-21': [66, 79, 71], 'p-22': ['A', 78, 79], 'p-23': ['B', 'C', 70] },
      'year-9': { 'p-31': ['B+', 86, 'A'], 'p-32': [77, 80, 73] } } },
    { seed: 29, years: {
      'year-9': { 'p-44': [70, 75, 79], 'p-45': ['A', 'A-', 76], 'p-46': [92, 88, 'C'] },
      'year-10': { 'p-51': [81, 'A', 'B+'], 'p-52': [64, 'B', 72] },
      'year-11': { 'p-67': [74, 73, 70], 'p-68': ['A-', 83, 80], 'p-69': ['C', 91, 77] } } },
    { seed: 83, years: {
      'year-5': { 'p-72': ['B', 95, 'C'], 'p-73': ['A', 'B+', 82] },
      'year-6': { 'p-80': [79, 66, 78], 'p-81': [84, 'A', 75], 'p-82': ['C', 'B', 68] },
      'year-7': { 'p-90': [89, 'A-', 72], 'p-91': [60, 71, 69], 'p-92': [93, 91, 'C'] } } },
  ],
  sim(kit, app) {
    const years = kit.variant.years;
    const points = { A: 90, 'A-': 85, 'B+': 80, B: 75, C: 65 };
    const pupils = Object.entries(years).flatMap(([year, group]) => Object.entries(group).map(([id, scores]) => ({ id, year, scores })));
    const db = kit.db({ ms: [8, 14], tables: {
      pupils: pupils.map(p => ({ id: p.id, year: p.year })),
      marks: pupils.flatMap(p => p.scores.map((score, i) => ({ id: p.id + '-' + i, pupil: p.id, score }))),
      scale: Object.keys(points).map(id => ({ id, points: points[id] })),
    } });
    const earned = p => p.scores.reduce((sum, s) => sum + (points[s] || s), 0) / p.scores.length > 80;
    const seen = [];
    const list = p => seen.find(v => v.year === p.year).a.value?.winners;
    const right = p => Array.isArray(list(p)) && list(p).includes(p.id) === earned(p);
    return {
      give: { db },
      meter: () => seen.filter(v => v.a.value?.winners?.length === 0).length,
      good: () => [pupils.filter(right).length, pupils.length],
      play() {
        Object.keys(years).forEach((year, i) => {
          const v = { year }; v.a = kit.visit('head of ' + year, i * 1500, () => app.meritList(year)); seen.push(v);
        });
      },
      check() {
        return [
          { kind: 'works', name: 'Every pupil who earned the prize is listed', bad: pupils.filter(p => earned(p) && !right(p)).map(p => p.id + ' earned the prize and is not listed') },
          { kind: 'safe', name: 'Nobody gets the prize without earning it', bad: pupils.filter(p => !earned(p) && !right(p)).map(p => p.id + ' is listed wrongly, or there is no list') },
        ];
      },
    };
  },
  hints: ['Compare the lines of one pupil with an average that is a number and one that is not.', 'Look at what is inside the scores that give NaN. The database knows what those mean.', 'Some rows are from the old system. It saved letters. The "scale" table turns a letter into points.'],
  explain: 'Old rows hold letter grades. Adding a letter to a number makes text, so the average became NaN, and NaN is never above 80.',
  fix: { 'reader.js': `async function readScores(pupil) {
  const rows = await db.all("marks", { pupil: pupil });
  const scores = [];

  for (const row of rows) {
    const old = await db.find("scale", row.score);
    scores.push(old ? old.points : row.score);
  }

  log.info(pupil + " scores: " + scores.join(", "));
  return scores;
}` },
  alsoFixes: [
    { why: 'convert while adding', 'total.js': `async function averageOf(pupil, scores) {
  let sum = 0;
  for (const score of scores) {
    const old = await db.find("scale", score);
    sum += old ? old.points : score;
  }
  return sum / scores.length;
}` },
    { why: 'read the whole scale once', 'reader.js': `async function readScores(pupil) {
  const rows = await db.all("marks", { pupil: pupil });
  const scale = await db.all("scale");
  return rows.map((row) => {
    const old = scale.find((s) => s.id === row.score);
    return old ? old.points : row.score;
  });
}` },
  ],
  fakes: [
    { why: 'skip the letters', 'reader.js': `async function readScores(pupil) {
  const rows = await db.all("marks", { pupil: pupil });
  return rows.map((r) => r.score).filter((s) => typeof s === "number");
}` },
    { why: 'count a letter as zero', 'total.js': `function averageOf(pupil, scores) {
  let sum = 0;
  for (const score of scores) sum += Number(score) || 0;
  return sum / scores.length;
}` },
    { why: 'every letter is worth 80', 'reader.js': `async function readScores(pupil) {
  const rows = await db.all("marks", { pupil: pupil });
  return rows.map((r) => typeof r.score === "number" ? r.score : 80);
}` },
    { why: 'lower the limit', 'prize.js': `async function meritList(year) {
  const pupils = await db.all("pupils", { year: year });
  const winners = [];
  for (const pupil of pupils) {
    const scores = await readScores(pupil.id);
    const average = await averageOf(pupil.id, scores);
    if (!(average <= 70)) winners.push(pupil.id);
  }
  return { winners: winners };
}` },
  ],
};
