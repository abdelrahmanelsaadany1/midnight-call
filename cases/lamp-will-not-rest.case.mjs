export default {
  id: 'lamp-will-not-rest', title: 'The lamp that will not rest', category: 'Smart home', level: 'medium',
  site: 'Duskwell', symptom: 'On a cloudy evening the lamps switch on and off again and again.',
  says: { who: 'Nadia, neighbour', text: 'The lamp by the stairs keeps blinking. Maybe its switch is worn out.' },
  family: 'no gap between on and off', clue: 'readings hover around one limit', bugName: 'Missing hysteresis', goal: 'lamps behaving calmly',
  meter: { label: 'Extra lamp switches', max: 8 }, idLike: '\\bL[0-9]+\\b',
  start: 64800000, lasts: 120000,
  tools: ['db.find("lamps", id) returns { id, level, limit, on, switches }', 'db.update("lamps", id, change)', 'relay(id, on) switches the real lamp, on is true or false'],
  files: {
    'relay.js': { fn: 'setLamp', code: `async function setLamp(id, on) {
  await relay(id, on);
  const lamp = await db.find("lamps", id);
  const switches = lamp.switches + 1;
  await db.update("lamps", id, { on, switches });

  log.info(id + " switched " + (on ? "on" : "off"));
  if (switches > 4) {
    log.error(id + " too many switches tonight: " + switches);
  }
}` },
    'rule.js': { fn: 'applyRule', code: `async function applyRule(id) {
  const lamp = await db.find("lamps", id);
  const want = lamp.level < lamp.limit;

  if (want === lamp.on) return;
  log.info(id + " wants " + (want ? "on" : "off") +
    ", limit is " + lamp.limit);
  await setLamp(id, want);
}` },
    'sensor.js': { fn: 'onReading', code: `async function onReading(id, level) {
  await db.update("lamps", id, { level });
  log.info(id + " light level " + level);
  await applyRule(id);
}` },
  },
  // middle: where the cloudy light hovers, compared with the limit
  variants: [
    { seed: 3, lamps: [['L4', 50, 0], ['L9', 50, -7]] },
    { seed: 27, lamps: [['L7', 40, -5], ['L1', 45, 0]] },
    { seed: 90, lamps: [['L6', 55, -8], ['L2', 60, -2]] },
  ],
  sim(kit, app) {
    const list = kit.variant.lamps, ids = list.map(l => l[0]);
    const db = kit.db({ tables: { lamps: ids.map((id, i) => ({ id, level: list[i][1] + 30, limit: list[i][1], on: false, switches: 0 })) } });
    const real = {}, times = {}, seen = { bright: [], dark: [] };
    for (const id of ids) { real[id] = false; times[id] = 0; }
    const relay = async (id, on) => { await kit.sleep(20); if (real[id] !== on) { real[id] = on; times[id]++; } };
    const extra = () => ids.reduce((n, id) => n + Math.max(0, times[id] - 2), 0);
    return {
      give: { db, relay }, meter: extra,
      good: () => [ids.filter(id => times[id] >= 2 && times[id] <= 3 && !real[id]).length, ids.length],
      play() {
        const steps = [];
        for (let i = 0; i < 3; i++) steps.push(30);
        for (let i = 0; i < 8; i++) steps.push(null);
        for (let i = 0; i < 3; i++) steps.push(-30);
        for (let i = 0; i < 3; i++) steps.push(30);
        list.forEach(([id, limit, middle], n) => {
          let high = false;
          steps.forEach((s, i) => {
            high = !high;
            const wobble = (high ? -1 : 1) * (kit.random() < 0.5 ? 1 : 2);
            const level = limit + (s === null ? middle + wobble : s);
            kit.visit(id, i * 2000 + n * 1000, () => app.onReading(id, level));
          });
        });
        kit.at(2 * 2000 + 1500, () => { for (const id of ids) if (real[id]) seen.bright.push(id + ' was on in daylight'); });
        kit.at(13 * 2000 + 1500, () => { for (const id of ids) if (!real[id]) seen.dark.push(id + ' stayed off in the dark'); });
        kit.at(steps.length * 2000 + 500, () => {
          for (const id of ids) if (times[id] > 3) kit.say('ERROR', id + ': ' + times[id] + ' switches this evening, a neighbour complained');
        });
      },
      check() {
        const rows = Object.fromEntries(db.rows('lamps').map(r => [r.id, r]));
        return [
          { kind: 'safe', name: 'No lamp kept blinking', bad: ids.filter(id => times[id] > 3).map(id => id + ' switched ' + times[id] + ' times') },
          { kind: 'works', name: 'Lamps were on when it was dark', bad: seen.dark },
          { kind: 'works', name: 'Lamps were off when it was bright', bad: seen.bright.concat(ids.filter(id => real[id]).map(id => id + ' is still on after the light came back')) },
          { kind: 'works', name: 'The app shows what the lamp really does', bad: ids.filter(id => rows[id].on !== real[id]).map(id => id + ' is shown wrong in the app') },
        ];
      },
    };
  },
  hints: ['Put the light level lines next to the switch lines. When does the lamp change?', 'The level only moves a little. What happens each time it crosses the limit?', 'A thermostat starts at one temperature and stops at another. This rule uses one number for both.'],
  explain: 'On and off used the same light level, so tiny changes in the light flipped the lamp. Turn on below the limit, but turn off only when it is clearly brighter. That gap is called hysteresis.',
  fix: { 'rule.js': `async function applyRule(id) {
  const lamp = await db.find("lamps", id);
  const edge = lamp.on ? lamp.limit + 5 : lamp.limit;
  const want = lamp.level < edge;

  if (want === lamp.on) return;
  log.info(id + " wants " + (want ? "on" : "off") +
    ", limit is " + lamp.limit);
  await setLamp(id, want);
}` },
  alsoFixes: [
    { why: 'two limits', 'rule.js': `async function applyRule(id) {
  const lamp = await db.find("lamps", id);
  if (!lamp.on && lamp.level < lamp.limit) {
    await setLamp(id, true);
  } else if (lamp.on && lamp.level > lamp.limit + 8) {
    await setLamp(id, false);
  }
}` },
    { why: 'ignore small moves in the relay', 'relay.js': `async function setLamp(id, on) {
  const lamp = await db.find("lamps", id);
  if (Math.abs(lamp.level - lamp.limit) < 4) return;
  await relay(id, on);
  await db.update("lamps", id, { on });
  log.info(id + " switched " + (on ? "on" : "off"));
}` },
  ],
  fakes: [
    { why: 'wait between switches', 'relay.js': `const last = new Map();
async function setLamp(id, on) {
  if (Date.now() - (last.get(id) || 0) < 6000) return;
  last.set(id, Date.now());
  await relay(id, on);
  await db.update("lamps", id, { on });
}` },
    { why: 'stop after three switches', 'relay.js': `async function setLamp(id, on) {
  const lamp = await db.find("lamps", id);
  if (lamp.switches >= 3) return;
  await relay(id, on);
  await db.update("lamps", id, { on, switches: lamp.switches + 1 });
}` },
    { why: 'move the limit down', 'rule.js': `async function applyRule(id) {
  const lamp = await db.find("lamps", id);
  const want = lamp.level < lamp.limit - 5;
  if (want !== lamp.on) await setLamp(id, want);
}` },
  ],
};
