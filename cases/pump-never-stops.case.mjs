export default {
  id: 'pump-never-stops', title: 'The pump that ran all night', category: 'Smart home', level: 'hard',
  site: 'Greenroot', symptom: 'Some nights a garden pump keeps running long after it should stop.',
  says: { who: 'Yusuf, gardener', text: 'I set ten minutes. Maybe the setting is wrong, the bed was a pond.' },
  family: 'wall clock used for duration', clue: 'run time turns negative', bugName: 'Wall clock for elapsed time', goal: 'beds watered correctly',
  meter: { label: 'Pumps running too long', max: 3 }, idLike: '\\bB[0-9]+\\b',
  start: 72000000, lasts: 1800000, slowest: 1200000,
  tools: ['relay(bed, state) state is "on" or "off"', 'wallClock() the date and time, in ms', 'steadyClock() ms since the controller was switched on', 'sleep(ms)'],
  files: {
    'pump.js': { fn: 'watch', code: `async function watch(bed, seconds) {
  while (runTime(bed) < seconds * 1000) {
    log.info(bed + " still inside run time");
    await sleep(120000);
  }

  await relay(bed, "off");
  log.info(bed + " pump off");
}` },
    'runtime.js': { fn: 'runTime', code: `const started = new Map();

function runTime(bed, fresh) {
  const now = wallClock();
  if (fresh) started.set(bed, now);

  const ran = now - started.get(bed);
  log.info(bed + " has run " + Math.round(ran / 1000) + " s");
  return ran;
}` },
    'start.js': { fn: 'startWatering', code: `async function startWatering(bed, seconds) {
  await relay(bed, "on");
  log.info(bed + " pump on for " + seconds + " s");

  runTime(bed, true);
  await watch(bed, seconds);
  return "done";
}` },
  },
  // beds: [id, start minute, seconds]. sync: [minute, seconds the clock jumps]
  variants: [
    { seed: 5, beds: [['B3', 0, 600], ['B7', 8, 600], ['B2', 9, 600], ['B5', 15, 600]], sync: [12.5, -3600] },
    { seed: 29, beds: [['B14', 1, 480], ['B11', 2, 720], ['B16', 12, 600], ['B12', 16, 480]], sync: [6.5, 3600] },
    { seed: 83, beds: [['B25', 0, 720], ['B21', 3, 480], ['B28', 13, 720], ['B22', 14, 600]], sync: [16.5, -7200] },
  ],
  sim(kit, app) {
    const { beds, sync } = kit.variant;
    let offset = 0;
    const wallClock = () => kit.now() + offset;
    const steadyClock = () => kit.now() - 72000000 + 5000;
    const WallDate = class Date_ extends Date {
      constructor(...a) { if (a.length) super(...a); else super(wallClock()); }
      static now() { return wallClock(); }
    };
    const pumps = Object.fromEntries(beds.map(b => [b[0], { asked: b[2] * 1000, on: null, ran: 0 }]));
    const relay = async (bed, state) => {
      await kit.sleep(30);
      const p = pumps[bed];
      if (state === 'on' && p.on === null) p.on = kit.now();
      if (state === 'off' && p.on !== null) { p.ran += kit.now() - p.on; p.on = null; }
    };
    const total = p => p.ran + (p.on === null ? 0 : kit.now() - p.on);
    const long = p => total(p) > p.asked + 130000;
    const short = p => total(p) < p.asked - 30000;
    const ids = beds.map(b => b[0]);
    return {
      give: { relay, wallClock, steadyClock, Date: WallDate },
      meter: () => ids.filter(id => pumps[id].on !== null && long(pumps[id])).length,
      good: () => [ids.filter(id => pumps[id].on === null && !long(pumps[id]) && !short(pumps[id])).length, ids.length],
      play() {
        for (const [id, minute, seconds] of beds) kit.visit(id, minute * 60000, () => app.startWatering(id, seconds));
        kit.at(sync[0] * 60000, () => {
          offset = sync[1] * 1000;
          kit.say('INFO', 'time sync: clock corrected by ' + sync[1] + ' s');
        });
        kit.at(29 * 60000, () => {
          for (const id of ids) if (pumps[id].on !== null && long(pumps[id]))
            kit.say('ERROR', id + ': pump still on after ' + Math.round(total(pumps[id]) / 60000) + ' minutes, the bed is flooding');
        });
      },
      check() {
        return [
          { kind: 'safe', name: 'No pump ran too long', bad: ids.filter(id => long(pumps[id])).map(id => id + ' ran ' + Math.round(total(pumps[id]) / 1000) + ' s, asked ' + pumps[id].asked / 1000) },
          { kind: 'safe', name: 'No pump was left on', bad: ids.filter(id => pumps[id].on !== null).map(id => id + ' is still on') },
          { kind: 'works', name: 'Every bed got its full water', bad: ids.filter(id => short(pumps[id])).map(id => id + ' got only ' + Math.round(total(pumps[id]) / 1000) + ' s of ' + pumps[id].asked / 1000) },
        ];
      },
    };
  },
  hints: ['Compare a bed that stopped on time with one that did not. What happened in between?', 'Read the "has run" numbers. Can time that has passed ever be less than zero?', 'A wall clock can be moved by someone. A stopwatch cannot. Which one should measure how long?'],
  explain: 'The run time was the difference between two readings of the wall clock. A time sync moved that clock back, so the difference turned negative and the pump waited about an hour extra. To measure how long something takes, use a clock that only moves forward.',
  fix: { 'runtime.js': `const started = new Map();

function runTime(bed, fresh) {
  const now = steadyClock();
  if (fresh) started.set(bed, now);

  const ran = now - started.get(bed);
  log.info(bed + " has run " + Math.round(ran / 1000) + " s");
  return ran;
}` },
  alsoFixes: [
    { why: 'performance.now', 'runtime.js': `const started = new Map();
function runTime(bed, fresh) {
  if (fresh) started.set(bed, performance.now());
  return performance.now() - started.get(bed);
}` },
    { why: 'one timer in the pump', 'pump.js': `async function watch(bed, seconds) {
  await sleep(seconds * 1000);
  await relay(bed, "off");
  log.info(bed + " pump off");
}` },
  ],
  fakes: [
    { why: 'stop when the time is negative', 'pump.js': `async function watch(bed, seconds) {
  while (runTime(bed) >= 0 && runTime(bed) < seconds * 1000) {
    await sleep(120000);
  }
  await relay(bed, "off");
}` },
    { why: 'drop the minus sign', 'runtime.js': `const started = new Map();
function runTime(bed, fresh) {
  if (fresh) started.set(bed, wallClock());
  return Math.abs(wallClock() - started.get(bed));
}` },
    { why: 'start again when negative', 'runtime.js': `const started = new Map();
function runTime(bed, fresh) {
  if (fresh || wallClock() < started.get(bed)) {
    started.set(bed, wallClock());
  }
  return wallClock() - started.get(bed);
}` },
    { why: 'Date.now instead', 'runtime.js': `const started = new Map();
function runTime(bed, fresh) {
  if (fresh) started.set(bed, Date.now());
  return Date.now() - started.get(bed);
}` },
  ],
};
