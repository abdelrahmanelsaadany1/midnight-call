export default {
  id: 'absent-lowers-average', title: 'The class average is too low', category: 'School', level: 'easy',
  site: 'Maple Gradebook', symptom: 'Some class reports show an average lower than it should be.',
  says: { who: 'Nadia, maths teacher', text: 'My average is lower than my weakest mark. Somebody typed the marks in wrong.' },
  family: 'wrong count in a sum', clue: 'divisor differs from count', bugName: 'Wrong denominator', goal: 'reports correct',
  meter: { label: 'Averages below every mark', max: 5 }, idLike: '\\b[5-9][A-F]\\b',
  start: 57600000, lasts: 30000,
  tools: ['db.all(table, where)'],
  files: {
    'average.js': { fn: 'averageOf', code: `function averageOf(cls, rows) {
  let sum = 0;
  for (const row of rows) {
    if (row.mark !== null) sum += row.mark;
  }

  const count = rows.length;
  const average = Math.round((sum / count) * 10) / 10;
  log.info(cls + ": " + sum + " / " + count + " = " + average);
  return average;
}` },
    'marks.js': { fn: 'loadMarks', code: `async function loadMarks(cls) {
  const rows = await db.all("marks", { cls: cls });
  const away = rows.filter((row) => row.mark === null);

  log.info(cls + ": " + rows.length + " pupils, " +
    (rows.length - away.length) + " marks, " +
    away.length + " absent");
  return rows;
}` },
    'report.js': { fn: 'report', code: `async function report(cls) {
  const rows = await loadMarks(cls);
  const average = averageOf(cls, rows);
  const marks = rows.map((row) => row.mark)
    .filter((mark) => mark !== null);
  const lowest = Math.min(...marks);

  if (average < lowest) {
    log.error(cls + ": average " + average +
      " is below the lowest mark " + lowest);
  }

  return { cls: cls, average: average };
}` },
  },
  variants: [
    { seed: 3, classes: [['7B', [72, 78, null, 74, 81, null, 76, 70]], ['8A', [65, 91, 77, 58, 83, 69]], ['7C', [80, 84, 79, null, 82, 86, 77]], ['9D', [55, 62, 71, 66, 59]], ['8C', [null, 88, 90, 85, null, 87]]] },
    { seed: 19, classes: [['5A', [61, 93, 72, 84, 55]], ['6F', [null, 75, 79, 73, 77, 81, null, 74]], ['9B', [88, 82, null, 85, 90]], ['5D', [70, 64, 58, 77, 69, 81]], ['6C', [66, null, 69, 72, 68, null, 70]]] },
    { seed: 47, classes: [['8E', [79, null, 83, null, 81, 85]], ['7A', [90, 76, 68, 59, 84, 73, 62]], ['9C', [74, 71, 78, 76, null]], ['6B', [null, 92, 89, null, 94, 91, null]], ['5E', [57, 82, 66, 74]]] },
  ],
  sim(kit, app) {
    const classes = kit.variant.classes;
    const db = kit.db({ tables: { marks: classes.flatMap(([cls, list]) => list.map((mark, i) => ({ id: cls + '-' + (i + 1), cls, mark }))) } });
    const marksOf = list => list.filter(m => m !== null);
    const right = list => marksOf(list).reduce((a, b) => a + b, 0) / marksOf(list).length;
    const seen = [];
    const ok = v => typeof v.a.value?.average === 'number' && Math.abs(v.a.value.average - right(v.list)) <= 0.51;
    return {
      give: { db },
      meter: () => seen.filter(v => v.a.value?.average < Math.min(...marksOf(v.list))).length,
      good: () => [seen.filter(ok).length, classes.length],
      play() {
        classes.forEach(([cls, list], i) => {
          const v = { cls, list }; v.a = kit.visit('teacher of ' + cls, i * 700, () => app.report(cls)); seen.push(v);
        });
      },
      check() {
        const rows = db.rows('marks');
        return [
          { kind: 'works', name: 'Each report has the right average', bad: seen.filter(v => !ok(v)).map(v => v.cls + ' shows ' + v.a.value?.average + ', the right average is ' + Math.round(right(v.list) * 10) / 10) },
          { kind: 'safe', name: 'No stored mark was changed', bad: classes.flatMap(([cls, list]) => list.map((m, i) => ({ id: cls + '-' + (i + 1), m }))).filter(x => rows.find(r => r.id === x.id)?.mark !== x.m).map(x => x.id + ' was changed or removed') },
        ];
      },
    };
  },
  hints: ['Pick a class with the error. Read every line about that class.', 'Compare how many marks were found with the number used in the sum.', 'An average divides the sum by the number of values that went into it.'],
  explain: 'The sum only had the pupils who took the test. It was divided by every pupil, so each absent pupil counted like a zero.',
  fix: { 'average.js': `function averageOf(cls, rows) {
  let sum = 0;
  for (const row of rows) {
    if (row.mark !== null) sum += row.mark;
  }

  const count = rows.filter((row) => row.mark !== null).length;
  const average = Math.round((sum / count) * 10) / 10;
  log.info(cls + ": " + sum + " / " + count + " = " + average);
  return average;
}` },
  alsoFixes: [
    { why: 'count while adding', 'average.js': `function averageOf(cls, rows) {
  let sum = 0, count = 0;
  for (const row of rows) {
    if (row.mark === null) continue;
    sum += row.mark;
    count++;
  }
  return sum / count;
}` },
    { why: 'leave absent pupils out when loading', 'marks.js': `async function loadMarks(cls) {
  const rows = await db.all("marks", { cls: cls });
  return rows.filter((row) => row.mark !== null);
}` },
  ],
  fakes: [
    { why: 'always one less', 'average.js': `function averageOf(cls, rows) {
  let sum = 0;
  for (const row of rows) sum += row.mark || 0;
  return sum / (rows.length - 1);
}` },
    { why: 'never below the lowest mark', 'report.js': `async function report(cls) {
  const rows = await loadMarks(cls);
  const marks = rows.map((r) => r.mark).filter((m) => m !== null);
  const average = averageOf(cls, rows);
  return { cls: cls, average: Math.max(average, Math.min(...marks)) };
}` },
    { why: 'give absent pupils a mark', 'marks.js': `async function loadMarks(cls) {
  const rows = await db.all("marks", { cls: cls });
  return rows.map((r) => ({ ...r, mark: r.mark ?? 70 }));
}` },
  ],
};
