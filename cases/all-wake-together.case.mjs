export default {
  id: 'all-wake-together', title: 'Down again after every restart', category: 'Smart home', level: 'hard',
  site: 'Homeweave', symptom: 'After the hub restarts it falls over again, and devices stay offline.',
  says: { who: 'Sofia, support', text: 'The hub is just too small. One device alone connects fine.' },
  family: 'retries all at the same time', clue: 'every retry waits the same', bugName: 'Thundering herd', goal: 'devices back online',
  meter: { label: 'Devices offline', max: 7 }, idLike: '\\bD[0-9]+\\b',
  start: 7200000, lasts: 60000, slowest: 30000,
  tools: ['handshake(device) connects to the hub, throws when refused', 'sleep(ms)', 'Math.random() gives a number from 0 up to 1'],
  files: {
    'device.js': { fn: 'wakeUp', code: `async function wakeUp(device) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    if (await accept(device)) return true;
    await waitForRetry(device, attempt);
  }

  log.error(device + " gave up, still offline");
  return false;
}` },
    'hub.js': { fn: 'accept', code: `async function accept(device) {
  try {
    await handshake(device);
    log.info(device + " online");
    return true;
  } catch (e) {
    log.error(device + " refused: " + e.message);
    return false;
  }
}` },
    'reconnect.js': { fn: 'waitForRetry', code: `const BASE_MS = 2000;

async function waitForRetry(device, attempt) {
  const wait = BASE_MS;
  log.info(device + " try " + attempt +
    " failed, next in " + wait + " ms");
  await sleep(wait);
}` },
  },
  variants: [
    { seed: 12, devices: ['D104', 'D101', 'D107', 'D102', 'D108', 'D103', 'D106'], early: 'D100' },
    { seed: 40, devices: ['D233', 'D236', 'D231', 'D238', 'D234', 'D237', 'D232', 'D235', 'D239'], early: 'D230' },
    { seed: 95, devices: ['D358', 'D352', 'D355', 'D351', 'D357', 'D354', 'D353', 'D356'], early: 'D350' },
  ],
  sim(kit, app) {
    const list = kit.variant.devices, early = kit.variant.early, online = new Set();
    let recent = [], downUntil = 0, crashes = 0, restarted = false;
    const handshake = async device => {
      const t = kit.now();
      recent = recent.filter(x => t - x < 250);
      recent.push(t);
      if (recent.length > 3 && t >= downUntil) {
        downUntil = t + 500; crashes++;
        kit.say('ERROR', 'hub fell over: too many connections, restarting');
      }
      await kit.sleep(200);
      if (downUntil > t) throw Error('too many connections');
      online.add(device);
    };
    const offline = () => restarted ? list.filter(d => !online.has(d)).length : 0;
    return {
      give: { handshake }, meter: offline,
      good: () => [list.filter(d => online.has(d)).length, list.length],
      play() {
        kit.visit(early, 0, () => app.wakeUp(early));
        kit.at(3000, () => {
          restarted = true;
          kit.say('WARN', 'hub restarted, ' + list.length + ' devices lost their link');
        });
        list.forEach(d => kit.visit(d, 3000, () => app.wakeUp(d)));
      },
      check(answers) {
        return [
          { kind: 'works', name: 'Every device came back online', bad: [early, ...list].filter(d => !online.has(d)).map(d => d + ' is still offline') },
          { kind: 'works', name: 'Each device knows that it is online', bad: answers.filter(a => a.value !== true).map(a => a.who + ' thinks it is not connected') },
          { kind: 'safe', name: 'The hub did not keep falling over', bad: crashes > 3 ? ['the hub fell over ' + crashes + ' times'] : [] },
        ];
      },
    };
  },
  hints: ['One device connects fine. Look at what happens when many try together.', 'Compare how long each refused device waits before it tries again.', 'If everyone leaves and comes back after the same time, they meet at the door again. Spread them out.'],
  explain: 'Every device waited exactly the same time, so they all returned in the same instant and knocked the hub over again. Adding a random part to the wait, called jitter, spreads them out.',
  fix: { 'reconnect.js': `const BASE_MS = 2000;

async function waitForRetry(device, attempt) {
  const wait = BASE_MS + Math.floor(Math.random() * 4000);
  log.info(device + " try " + attempt +
    " failed, next in " + wait + " ms");
  await sleep(wait);
}` },
  alsoFixes: [
    { why: 'growing random wait', 'reconnect.js': `async function waitForRetry(device, attempt) {
  const longest = Math.min(8000, 1000 * 2 ** attempt);
  await sleep(Math.random() * longest);
}` },
    { why: 'own slot for each device', 'reconnect.js': `async function waitForRetry(device, attempt) {
  const number = Number(device.slice(1));
  await sleep(1000 + (number % 16) * 300);
}` },
  ],
  fakes: [
    { why: 'wait longer', 'reconnect.js': `async function waitForRetry() {
  await sleep(6000);
}` },
    { why: 'growing wait, same for all', 'reconnect.js': `async function waitForRetry(device, attempt) {
  await sleep(1000 * 2 ** attempt);
}` },
    { why: 'tiny random part', 'reconnect.js': `async function waitForRetry() {
  await sleep(2000 + Math.random() * 80);
}` },
    { why: 'try more often', 'device.js': `async function wakeUp(device) {
  for (let attempt = 1; attempt <= 12; attempt++) {
    if (await accept(device)) return true;
    await waitForRetry(device, attempt);
  }
  return false;
}` },
  ],
};
