export default {
  id: 'house-at-68', title: 'The house that feels warm', category: 'Smart home', level: 'easy',
  site: 'Nestwarm', symptom: 'In some rooms the heating never starts, even when it is cold.',
  says: { who: 'Omar, caretaker', text: 'I think the heaters are broken. Two tenants slept in their coats.' },
  family: 'unit mismatch', clue: 'raw value equals converted value', bugName: 'Unit mismatch', goal: 'rooms handled correctly',
  meter: { label: 'Cold rooms with heating off', max: 5 }, idLike: '\\bR[0-9]+\\b',
  start: 21600000, lasts: 60000,
  tools: ['db.find("rooms", room) returns { id, target }, target is in C', 'probe(room) returns { value, unit }, unit is "C" or "F"', 'relay(room, state) state is "on" or "off"'],
  files: {
    'heater.js': { fn: 'setHeater', code: `async function setHeater(room, cold) {
  if (!cold) {
    log.info(room + " no heat request");
    return;
  }

  await relay(room, "on");
  log.info(room + " heater on");
}` },
    'rule.js': { fn: 'checkRoom', code: `async function checkRoom(room) {
  const wanted = await db.find("rooms", room);
  const temp = await readRoom(room);
  const cold = temp < wanted.target;

  log.info(room + " wants " + wanted.target + " C");
  await setHeater(room, cold);
}` },
    'sensor.js': { fn: 'readRoom', code: `async function readRoom(room) {
  const raw = await probe(room);
  log.info(room + " probe sent " + raw.value + " " + raw.unit);

  const celsius = raw.value;
  log.info(room + " temperature is " + celsius + " C");
  return celsius;
}` },
  },
  variants: [
    { seed: 4, rooms: [['R12', 'C', 16], ['R31', 'F', 59], ['R07', 'C', 23], ['R44', 'F', 73], ['R19', 'F', 62], ['R25', 'C', 15], ['R38', 'F', 57], ['R02', 'C', 24]] },
    { seed: 19, rooms: [['R51', 'F', 61], ['R16', 'C', 22], ['R33', 'F', 75], ['R48', 'C', 14], ['R09', 'F', 55], ['R27', 'C', 25], ['R60', 'F', 64], ['R11', 'C', 17]] },
    { seed: 63, rooms: [['R73', 'C', 24], ['R05', 'C', 13], ['R66', 'F', 56], ['R21', 'F', 77], ['R40', 'C', 17], ['R18', 'F', 60], ['R82', 'C', 23], ['R57', 'F', 74]] },
  ],
  sim(kit, app) {
    const list = kit.variant.rooms, targets = [20, 21, 20, 21, 20, 20, 21, 20];
    const db = kit.db({ tables: { rooms: list.map((r, i) => ({ id: r[0], target: targets[i] })) } });
    const heating = new Set(), done = new Set();
    const info = Object.fromEntries(list.map((r, i) => [r[0], { unit: r[1], value: r[2], real: r[1] === 'F' ? (r[2] - 32) / 1.8 : r[2], target: targets[i] }]));
    const probe = async room => { await kit.sleep(30); return info[room] ? { value: info[room].value, unit: info[room].unit } : null; };
    const relay = async (room, state) => { await kit.sleep(20); if (state === 'on') heating.add(room); else heating.delete(room); };
    const cold = id => info[id].real < info[id].target;
    const right = id => cold(id) === heating.has(id);
    return {
      give: { db, probe, relay },
      meter: () => [...done].filter(id => cold(id) && !heating.has(id)).length,
      good: () => [list.filter(r => right(r[0])).length, list.length],
      play() {
        list.forEach((r, i) => {
          kit.visit(r[0], i * 600, () => app.checkRoom(r[0]));
          kit.at(i * 600 + 400, () => done.add(r[0]));
        });
        kit.at(12000, () => {
          for (const r of list) if (cold(r[0]) && !heating.has(r[0])) kit.say('ERROR', r[0] + ': tenant says the room is freezing, heating is off');
        });
      },
      check() {
        const ids = list.map(r => r[0]);
        return [
          { kind: 'works', name: 'Every cold room was heated', bad: ids.filter(id => cold(id) && !heating.has(id)).map(id => id + ' is cold and the heater is off') },
          { kind: 'safe', name: 'No warm room was heated', bad: ids.filter(id => !cold(id) && heating.has(id)).map(id => id + ' is warm and the heater is on') },
        ];
      },
    };
  },
  hints: ['Compare a room that was heated with a cold room that was not. Look at what each probe sent.', 'The target is in C. Are all probes speaking the same language?', 'F turns into C like this: take away 32, then divide by 1.8.'],
  explain: 'Some probes send Fahrenheit and the number was used as Celsius. A room at 59 F is only 15 C, but the rule thought it was 59 C. Convert at the door, so the rest of the code sees one unit.',
  fix: { 'sensor.js': `async function readRoom(room) {
  const raw = await probe(room);
  log.info(room + " probe sent " + raw.value + " " + raw.unit);

  const celsius = raw.unit === "F" ? (raw.value - 32) / 1.8 : raw.value;
  log.info(room + " temperature is " + celsius + " C");
  return celsius;
}` },
  alsoFixes: [
    { why: 'helper with rounding', 'sensor.js': `function toCelsius(value, unit) {
  if (unit === "C") return value;
  return Math.round((value - 32) * 5 / 9);
}
async function readRoom(room) {
  const raw = await probe(room);
  return toCelsius(raw.value, raw.unit);
}` },
    { why: 'convert in the rule', 'rule.js': `async function checkRoom(room) {
  const wanted = await db.find("rooms", room);
  const raw = await probe(room);
  const temp = raw.unit === "F" ? (raw.value - 32) / 1.8 : raw.value;
  await setHeater(room, temp < wanted.target);
}` },
  ],
  fakes: [
    { why: 'convert every probe', 'sensor.js': `async function readRoom(room) {
  const raw = await probe(room);
  return (raw.value - 32) / 1.8;
}` },
    { why: 'move the target to F', 'rule.js': `async function checkRoom(room) {
  const wanted = await db.find("rooms", room);
  const temp = await readRoom(room);
  await setHeater(room, temp < wanted.target * 1.8 + 32);
}` },
    { why: 'always heat', 'heater.js': `async function setHeater(room) {
  await relay(room, "on");
}` },
  ],
};
