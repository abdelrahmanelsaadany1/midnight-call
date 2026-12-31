export default {
  id: 'allergy-says-none', title: 'The allergy that says none', category: 'Health', level: 'easy',
  site: 'Maple Ward', symptom: 'The bedside screen says "none" for patients who have a known allergy.',
  says: { who: 'Omar, ward nurse', text: 'I caught it at the lunch trolley. I think the allergy was never typed into the chart.' },
  family: 'wrong field name', clue: 'two layers log different values', bugName: 'Misspelled property name', goal: 'screens correct',
  meter: { label: 'Screens nurses had to correct', max: 6 }, idLike: 'P-[0-9]+',
  tools: ['db.find(table, id) in table "patients": { id, name, allergies }'],
  files: {
    'profile.js': { fn: 'buildProfile', code: `async function buildProfile(id) {
  const record = await readRecord(id);
  const allergy = record.alergies || "none";

  log.info(id + " profile, allergies: " + allergy);
  return { id, name: record.name, allergy };
}` },
    'records.js': { fn: 'readRecord', code: `async function readRecord(id) {
  const row = await db.find("patients", id);
  const known = row.allergies || "none";

  log.info(id + " record, allergies: " + known);
  return row;
}` },
    'screen.js': { fn: 'showScreen', code: `async function showScreen(id) {
  const profile = await buildProfile(id);

  log.info(id + " screen shows allergies: " + profile.allergy);
  return profile;
}` },
  },
  variants: [
    { seed: 4, first: 201, list: [['Lina', ''], ['Yusuf', 'peanuts'], ['Greta', ''], ['Pavel', 'penicillin'], ['Noor', ''], ['Iris', 'latex']] },
    { seed: 31, first: 540, list: [['Tomas', 'eggs'], ['Amal', ''], ['Bruno', ''], ['Sana', 'shellfish'], ['Elif', ''], ['Kofi', 'aspirin']] },
    { seed: 77, first: 818, list: [['Marta', ''], ['Hadi', ''], ['Vera', 'milk'], ['Jonas', ''], ['Rima', 'iodine'], ['Luca', 'sesame']] },
  ],
  sim(kit, app) {
    const rows = kit.variant.list.map(([name, a], i) => ({ id: 'P-' + (kit.variant.first + i), name, ...(a ? { allergies: a } : {}) }));
    const db = kit.db({ tables: { patients: rows } }), seen = [];
    const truth = r => r.allergies || 'none';
    const wrong = () => seen.filter(v => v.a.value && v.a.value.allergy !== truth(v.row));
    return {
      give: { db }, meter: () => wrong().length,
      good: () => [seen.filter(v => v.a.value?.allergy === truth(v.row)).length, rows.length],
      play() {
        rows.forEach((row, i) => {
          seen.push({ row, a: kit.visit('screen for ' + row.id, i * 3000, () => app.showScreen(row.id)) });
          kit.at(i * 3000 + 1500, () => {
            const v = seen[i].a.value;
            if (v && v.allergy !== truth(row)) kit.say('ERROR', 'nurse Omar: ' + row.id + ' screen says ' + v.allergy + ', paper chart says ' + truth(row) + '. Fixed by hand.');
          });
        });
      },
      check() {
        return [
          { kind: 'safe', name: 'No known allergy is missing from a screen', bad: seen.filter(v => v.row.allergies && v.a.value?.allergy !== v.row.allergies).map(v => v.row.id + ' has ' + v.row.allergies + ', the screen does not say so') },
          { kind: 'works', name: 'Patients with no allergy show "none"', bad: seen.filter(v => !v.row.allergies && v.a.value?.allergy !== 'none').map(v => v.row.id + ' should show none') },
          { kind: 'works', name: 'Every screen shows the right patient', bad: seen.filter(v => v.a.value?.name !== v.row.name || v.a.value?.id !== v.row.id).map(v => v.row.id + ' shows no patient or the wrong one') },
        ];
      },
    };
  },
  hints: ['Follow one patient the nurse had to correct. Which file says "none" first?', 'records.js and profile.js talk about the same row. Do they agree?', 'JavaScript gives undefined, not an error, when you read a property that does not exist.'],
  explain: 'The profile read a property name with a typo, so it was always empty. The "none" fallback then hid the mistake.',
  fix: { 'profile.js': `async function buildProfile(id) {
  const record = await readRecord(id);
  const allergy = record.allergies || "none";

  log.info(id + " profile, allergies: " + allergy);
  return { id, name: record.name, allergy };
}` },
  alsoFixes: [
    { why: 'destructure the row', 'profile.js': `async function buildProfile(id) {
  const { name, allergies } = await readRecord(id);
  const allergy = allergies || "none";
  log.info(id + " profile, allergies: " + allergy);
  return { id, name, allergy };
}` },
    { why: 'screen reads the record itself', 'screen.js': `async function showScreen(id) {
  const record = await readRecord(id);
  const allergy = record.allergies ?? "none";
  log.info(id + " screen shows allergies: " + allergy);
  return { id, name: record.name, allergy };
}` },
  ],
  fakes: [
    { why: 'ask the patient instead of none', 'screen.js': `async function showScreen(id) {
  const profile = await buildProfile(id);
  if (profile.allergy === "none") profile.allergy = "ask";
  return profile;
}` },
    { why: 'another wrong name', 'profile.js': `async function buildProfile(id) {
  const record = await readRecord(id);
  const allergy = record.allergy || "none";
  return { id, name: record.name, allergy };
}` },
    { why: 'type the answer in', 'profile.js': `async function buildProfile(id) {
  const record = await readRecord(id);
  const known = { "P-202": "peanuts", "P-204": "penicillin", "P-206": "latex" };
  return { id, name: record.name, allergy: known[id] || "none" };
}` },
  ],
};
