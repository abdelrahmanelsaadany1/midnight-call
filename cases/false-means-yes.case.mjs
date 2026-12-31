export default {
  id: 'false-means-yes', title: 'Doors that open by themselves', category: 'Smart home', level: 'easy',
  site: 'Porchlight', symptom: 'Some doors open at night although "auto open" is switched off.',
  says: { who: 'Leila, home owner', text: 'I switched auto open off. My door still opened at midnight.' },
  family: 'text used as true or false', clue: 'quoted false before "is on"', bugName: 'Truthy string', goal: 'doors behaving correctly',
  meter: { label: 'Doors opened by mistake', max: 6 }, idLike: '\\bD[0-9]+\\b',
  start: 82800000, lasts: 60000,
  tools: ['db.find("settings", id) returns { id, value } or null; value is text', 'db.insert("history", { id, door, what })', 'motor(door) opens the door'],
  files: {
    'door.js': { fn: 'onMotion', code: `async function onMotion(door) {
  const auto = await getSetting(door, "autoOpen");
  log.info(door + " autoOpen setting: " + JSON.stringify(auto));

  if (auto) {
    log.info(door + " auto open is on");
    await motor(door);
    await record(door, "opened by rule");
    return "opened";
  }

  await record(door, "motion only");
  return "closed";
}` },
    'history.js': { fn: 'record', code: `async function record(door, what) {
  const id = crypto.randomUUID();
  await db.insert("history", { id, door, what });
  log.info(door + " history: " + what);
}` },
    'settings.js': { fn: 'getSetting', code: `async function getSetting(door, key) {
  const row = await db.find("settings", door + "." + key);
  if (!row) log.info(door + " has no saved " + key);
  return row ? row.value : "false";
}` },
  },
  // Each door: [id, saved value or null when the owner never chose]
  variants: [
    { seed: 8, doors: [['D14', 'true'], ['D03', 'false'], ['D27', 'false'], ['D09', 'true'], ['D31', null], ['D22', 'true']] },
    { seed: 33, doors: [['D40', 'false'], ['D18', 'true'], ['D05', null], ['D52', 'false'], ['D11', 'true'], ['D36', 'false'], ['D29', 'true']] },
    { seed: 71, doors: [['D63', null], ['D07', 'true'], ['D45', 'true'], ['D16', 'false'], ['D58', 'true'], ['D02', 'false']] },
  ],
  sim(kit, app) {
    const list = kit.variant.doors, ids = list.map(d => d[0]);
    const db = kit.db({ tables: { settings: list.filter(d => d[1] !== null).map(d => ({ id: d[0] + '.autoOpen', value: d[1] })), history: [] } });
    const opens = [];
    const motor = async door => { await kit.sleep(40); opens.push(door); };
    const wanted = Object.fromEntries(list.map(d => [d[0], d[1] === 'true']));
    const moves = [...ids, ...ids.slice().reverse()];
    const count = (a, x) => a.filter(v => v === x).length;
    return {
      give: { db, motor },
      meter: () => new Set(opens.filter(d => !wanted[d])).size,
      good: () => [ids.filter(d => count(opens, d) === (wanted[d] ? count(moves, d) : 0)).length, ids.length],
      play() {
        moves.forEach((door, i) => kit.visit(door, i * 700, () => app.onMotion(door)));
        kit.at(moves.length * 700 + 500, () => {
          for (const d of ids) if (!wanted[d] && opens.includes(d)) kit.say('ERROR', d + ': owner says the door opened, auto open is off in the app');
        });
      },
      check() {
        const rows = db.rows('history');
        return [
          { kind: 'safe', name: 'No door opened with auto open off', bad: ids.filter(d => !wanted[d] && opens.includes(d)).map(d => d + ' opened while auto open was off') },
          { kind: 'works', name: 'Doors with auto open on did open', bad: ids.filter(d => wanted[d] && count(opens, d) !== count(moves, d)).map(d => d + ' opened ' + count(opens, d) + ' times, wanted ' + count(moves, d)) },
          { kind: 'works', name: 'Every movement is in the history', bad: ids.filter(d => rows.filter(r => r.door === d).length !== count(moves, d)).map(d => d + ' has movements missing from its history') },
        ];
      },
    };
  },
  hints: ['Pick a door whose owner says auto open is off. Read its lines in order.', 'Look closely at the quotes around the setting value.', 'In JavaScript, any text that is not empty counts as true, even the word "false".'],
  explain: 'The setting is saved as text, so "off" arrives as the word "false". A non-empty text counts as true in an if, so the door opened. Compare with the exact text, or turn it into a real true or false first.',
  fix: { 'door.js': `async function onMotion(door) {
  const auto = await getSetting(door, "autoOpen");
  log.info(door + " autoOpen setting: " + JSON.stringify(auto));

  if (auto === "true") {
    log.info(door + " auto open is on");
    await motor(door);
    await record(door, "opened by rule");
    return "opened";
  }

  await record(door, "motion only");
  return "closed";
}` },
  alsoFixes: [
    { why: 'return a real boolean', 'settings.js': `async function getSetting(door, key) {
  const row = await db.find("settings", door + "." + key);
  return row ? row.value === "true" : false;
}` },
    { why: 'parse the text', 'settings.js': `async function getSetting(door, key) {
  const row = await db.find("settings", door + "." + key);
  return JSON.parse(row ? row.value : "false");
}` },
  ],
  fakes: [
    { why: 'compare with real true', 'door.js': `async function onMotion(door) {
  const auto = await getSetting(door, "autoOpen");
  if (auto === true) await motor(door);
  await record(door, "motion only");
}` },
    { why: 'flip the test', 'door.js': `async function onMotion(door) {
  const auto = await getSetting(door, "autoOpen");
  if (!auto) await motor(door);
  await record(door, "motion only");
}` },
    { why: 'Boolean of the text', 'settings.js': `async function getSetting(door, key) {
  const row = await db.find("settings", door + "." + key);
  return Boolean(row && row.value);
}` },
  ],
};
