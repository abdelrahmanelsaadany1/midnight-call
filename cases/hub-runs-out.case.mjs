export default {
  id: 'hub-runs-out', title: 'The hub that fills up', category: 'Smart home', level: 'medium',
  site: 'Hearthlink', symptom: 'After one sensor loses its link, the whole hub stops sending readings.',
  says: { who: 'Tariq, installer', text: 'One garden sensor lost signal. An hour later nothing worked at all.' },
  family: 'storage without limit', clue: 'buffer size only grows', bugName: 'Unbounded buffer', goal: 'readings handled',
  meter: { label: 'Readings held in the hub', max: 6 }, idLike: '\\b[rS][0-9]+\\b',
  start: 50400000, lasts: 120000,
  tools: ['memory.add(reading) hub memory holds 6 readings, throws when full', 'memory.list() returns readings, oldest first', 'memory.remove(id)', 'memory.size()', 'cloud(reading) uploads, throws when that sensor has no link'],
  files: {
    'buffer.js': { fn: 'keep', code: `async function keep(reading) {
  await memory.add(reading);

  const size = await memory.size();
  log.info(reading.id + " kept, buffer holds " + size);
}` },
    'hub.js': { fn: 'onReading', code: `async function onReading(reading) {
  try {
    await keep(reading);
  } catch (e) {
    log.error("memory full, lost " + reading.id +
      " from " + reading.sensor);
    return "lost";
  }

  await sendAll();
  return "ok";
}` },
    'upload.js': { fn: 'sendAll', code: `async function sendAll() {
  const down = new Set();

  for (const r of await memory.list()) {
    if (down.has(r.sensor)) continue;
    try {
      await cloud(r);
      await memory.remove(r.id);
      log.info(r.id + " uploaded");
    } catch (e) {
      down.add(r.sensor);
      log.warn(r.sensor + " has no link, " + r.id + " waits");
    }
  }
}` },
  },
  // away: the sensor without a link. lost and back: the reading numbers where the link drops and returns.
  variants: [
    { seed: 6, sensors: ['S2', 'S5', 'S8'], away: 'S5', first: 101, lost: 6, back: 26, count: 31 },
    { seed: 31, sensors: ['S9', 'S4', 'S1'], away: 'S9', first: 440, lost: 4, back: 27, count: 33 },
    { seed: 77, sensors: ['S3', 'S7', 'S6'], away: 'S6', first: 730, lost: 8, back: 29, count: 34 },
  ],
  sim(kit, app) {
    const v = kit.variant, held = [], up = [], made = [];
    let full = 0, linked = true;
    const memory = {
      add: async r => { await kit.sleep(2); if (held.length >= 6) { full++; throw Error('memory full'); } held.push({ ...r }); },
      list: async () => { await kit.sleep(2); return held.map(r => ({ ...r })); },
      remove: async id => { await kit.sleep(2); const i = held.findIndex(r => r.id === id); if (i >= 0) held.splice(i, 1); },
      size: async () => { await kit.sleep(1); return held.length; },
    };
    const cloud = async r => { await kit.sleep(20); if (r.sensor === v.away && !linked) throw Error('no link'); up.push({ ...r }); };
    const got = id => up.some(u => u.id === id);
    const others = () => made.filter(r => r.sensor !== v.away);
    const newest = () => made.filter(r => r.sensor === v.away && r.offline).at(-1);
    return {
      give: { memory, cloud }, meter: () => held.length,
      good: () => [others().filter(r => got(r.id)).length, others().length],
      play() {
        for (let i = 0; i < v.count; i++) {
          const reading = { id: 'r' + (v.first + i), sensor: v.sensors[i % 3], value: 10 + i % 7 };
          kit.at(i * 1000, () => {
            if (i === v.lost) { linked = false; kit.say('WARN', v.away + ' link lost'); }
            if (i === v.back) { linked = true; kit.say('INFO', v.away + ' link is back'); }
            made.push({ ...reading, offline: !linked });
          });
          kit.visit(reading.id, i * 1000 + 10, () => app.onReading(reading));
        }
        kit.at(v.count * 1000 + 500, () => {
          const n = others().filter(r => !got(r.id)).length;
          if (n) kit.say('ERROR', 'dashboard: ' + n + ' readings from working sensors never arrived');
        });
      },
      check() {
        const last = newest();
        return [
          { kind: 'safe', name: 'The hub never ran out of memory', bad: full ? ['memory was full ' + full + ' times'] : [] },
          { kind: 'works', name: 'Working sensors lost nothing', bad: others().filter(r => !got(r.id)).map(r => r.id + ' from ' + r.sensor + ' never arrived') },
          { kind: 'works', name: 'The cut off sensor kept its latest reading', bad: !last || got(last.id) ? [] : [last.id + ' was thrown away while ' + v.away + ' had no link'] },
          { kind: 'works', name: 'Each reading was uploaded once', bad: made.filter(r => up.filter(u => u.id === r.id).length > 1).map(r => r.id + ' was uploaded twice') },
        ];
      },
    };
  },
  hints: ['Follow the number after "buffer holds". When does it start to rise, and does it ever fall?', 'Which readings can never leave the memory while one sensor has no link?', 'A waiting room with 6 chairs needs a rule for the seventh guest. Old news can give up its seat.'],
  explain: 'Readings that could not be sent were kept for ever, so the memory filled and even good readings were lost. A buffer needs a limit and a rule for what to drop. Here the oldest waiting reading is the best one to lose.',
  fix: { 'buffer.js': `async function keep(reading) {
  const old = await memory.list();
  if (old.length >= 4) await memory.remove(old[0].id);
  await memory.add(reading);

  const size = await memory.size();
  log.info(reading.id + " kept, buffer holds " + size);
}` },
  alsoFixes: [
    { why: 'limit for each sensor', 'buffer.js': `async function keep(reading) {
  const all = await memory.list();
  const mine = all.filter(r => r.sensor === reading.sensor);
  if (mine.length >= 3) await memory.remove(mine[0].id);
  await memory.add(reading);
}` },
    { why: 'trim after sending', 'upload.js': `async function sendAll() {
  const down = new Set();
  for (const r of await memory.list()) {
    if (down.has(r.sensor)) continue;
    try {
      await cloud(r);
      await memory.remove(r.id);
    } catch (e) {
      down.add(r.sensor);
    }
  }
  const left = await memory.list();
  for (const r of left.slice(0, -4)) await memory.remove(r.id);
}` },
  ],
  fakes: [
    { why: 'throw away what fails', 'upload.js': `async function sendAll() {
  for (const r of await memory.list()) {
    try { await cloud(r); } catch (e) {}
    await memory.remove(r.id);
  }
}` },
    { why: 'refuse new readings when full', 'buffer.js': `async function keep(reading) {
  if (await memory.size() >= 5) return;
  await memory.add(reading);
}` },
    { why: 'keep sending when full', 'hub.js': `async function onReading(reading) {
  try {
    await keep(reading);
  } catch (e) {
    log.warn("skipped " + reading.id);
  }
  await sendAll();
  return "ok";
}` },
  ],
};
