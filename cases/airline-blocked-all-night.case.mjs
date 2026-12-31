export default {
  id: 'airline-blocked-all-night', title: 'One airline vanished', category: 'Travel', level: 'medium',
  site: 'Faresight', symptom: 'From some hour on, one airline is missing from every search.',
  says: { who: 'Priya, partner manager', text: 'The airline says their system was fine all evening. So why do we show none of their flights?' },
  family: 'counter never reset', clue: 'failures hours apart still add up', bugName: 'Circuit breaker that never resets', goal: 'searches with all working airlines',
  meter: { label: 'Searches missing an airline', max: 15 }, idLike: '\\bQ[0-9]{2}\\b',
  start: 57600000, lasts: 28800000,
  tools: ['airlines(name, route) returns a list of offers', 'guard(name, call) returns offers or null', 'fetchOffers(search, airline, route) returns a list'],
  files: {
    'breaker.js': { fn: 'guard', code: `const failures = {};

async function guard(airline, call) {
  if (failures[airline] >= 5) {
    log.info(airline + " is switched off, not calling");
    return null;
  }

  try {
    return await call();
  } catch (e) {
    failures[airline] = (failures[airline] || 0) + 1;
    const n = failures[airline];
    log.warn(airline + " " + e.message + ", failure " + n);
    return null;
  }
}` },
    'offers.js': { fn: 'fetchOffers', code: `async function fetchOffers(search, airline, route) {
  const call = () => airlines(airline, route);
  const list = await guard(airline, call);

  if (!list) {
    log.error(search + ": " + airline + " unavailable");
    return [];
  }

  log.info(search + ": " + airline + " sent " + list.length);
  return list;
}` },
    'search.js': { fn: 'search', code: `async function search(id, route) {
  const names = ["KiteAir", "Norvia", "MossWings"];
  const shown = [];

  for (const airline of names) {
    const found = await fetchOffers(id, airline, route);
    if (found.length) shown.push(airline);
  }

  const count = shown.length + " of 3";
  log.info(id + " " + route + ": showing " + count);
  return { airlines: shown };
}` },
  },
  variants: [
    { seed: 13, flaky: 'KiteAir', dead: 'MossWings', fails: [0, 2, 3, 5, 6, 9], routes: ['AMS-LIS', 'HAM-NCE', 'MAN-AGP'], base: 10 },
    { seed: 29, flaky: 'Norvia', dead: 'KiteAir', fails: [1, 2, 4, 6, 7, 9], routes: ['ARN-PMI', 'ZRH-CTA'], base: 41 },
    { seed: 71, flaky: 'MossWings', dead: 'Norvia', fails: [0, 1, 4, 5, 7, 9], routes: ['BRU-SVQ', 'EDI-FNC', 'BLQ-KEF'], base: 63 },
  ],
  sim(kit, app) {
    const { flaky, dead, fails, routes, base } = kit.variant, names = ['KiteAir', 'Norvia', 'MossWings'];
    // nine searches spread over the evening, then a busy burst while one airline is really down
    const times = Array.from({ length: 9 }, (_, i) => i * 2100000);
    for (let i = 0; i < 8; i++) times.push(19200000 + i * 20000);
    const list = times.map((t, i) => ({ t, id: 'Q' + (base + i), route: routes[i % routes.length] }));
    const zero = kit.now();
    const near = (now, t) => now - zero >= t && now - zero < t + 15000;
    const down = (name, t) => name === flaky ? fails.some(i => times[i] === t) : name === dead && t >= times[9];
    let burst = 0;
    const api = kit.remote({ plan: a => {
      const v = list.find(v => near(kit.now(), v.t));
      if (v && v.t >= times[9] && a.name === dead) burst++;
      return v && down(a.name, v.t) ? { fail: 'timeout' } : {};
    }, work: a => [a.name + ' 1', a.name + ' 2'] });
    const airlines = { for: () => { const call = api.for(); return (name, route) => call({ name, route }); } };
    const want = v => names.filter(n => !down(n, v.t));
    const same = v => Array.isArray(v.a?.value?.airlines) && [...v.a.value.airlines].sort().join() === want(v).sort().join();
    return {
      give: { airlines }, meter: () => list.filter(v => v.a?.value?.airlines && v.a.value.airlines.length < 3).length,
      good: () => [list.filter(same).length, list.length],
      play() {
        list.forEach(v => { v.a = kit.visit(v.id, v.t, () => app.search(v.id, v.route)); });
        kit.at(times[16] + 60000, () => {
          const late = list.slice(-4).filter(v => want(v).some(n => !v.a.value?.airlines?.includes(n))).length;
          if (late) kit.say('ERROR', 'partner desk: a working airline got no bookings all evening');
        });
      },
      check() {
        return [
          { kind: 'works', name: 'Working airlines are always shown', bad: list.filter(v => want(v).some(n => !v.a.value?.airlines?.includes(n))).map(v => v.id + ' is missing ' + want(v).filter(n => !v.a.value?.airlines?.includes(n)).join(' and ')) },
          { kind: 'safe', name: 'Nothing is shown that was not sent', bad: list.filter(v => v.a.value?.airlines?.some(n => !want(v).includes(n))).map(v => v.id + ' shows an airline that did not answer') },
          { kind: 'safe', name: 'A broken airline is left alone', bad: burst > 6 ? [dead + ' was called ' + burst + ' times while it was down'] : [] },
        ];
      },
    };
  },
  hints: ['Find the airline that is switched off. Follow its failures back to the first one.', 'How much time passed between those failures, and what happened in between?', 'A breaker should react to failures in a row. Think about what a good answer should do to the count.'],
  explain: 'The breaker counted every failure since the server started. A success never cleared the count, so a few rare errors hours apart switched the airline off. Reset the count on success.',
  fix: { 'breaker.js': `const failures = {};

async function guard(airline, call) {
  if (failures[airline] >= 5) {
    log.info(airline + " is switched off, not calling");
    return null;
  }

  try {
    const offers = await call();
    failures[airline] = 0;
    return offers;
  } catch (e) {
    failures[airline] = (failures[airline] || 0) + 1;
    const n = failures[airline];
    log.warn(airline + " " + e.message + ", failure " + n);
    return null;
  }
}` },
  alsoFixes: [
    { why: 'only count the last ten minutes', 'breaker.js': `const failures = {};

async function guard(airline, call) {
  const recent = (failures[airline] || []).filter(t => Date.now() - t < 600000);
  if (recent.length >= 5) return null;

  try {
    return await call();
  } catch (e) {
    failures[airline] = [...recent, Date.now()];
    return null;
  }
}` },
    { why: 'a success takes one off', 'breaker.js': `const failures = {};

async function guard(airline, call) {
  if (failures[airline] >= 5) return null;

  try {
    const offers = await call();
    failures[airline] = Math.max(0, (failures[airline] || 0) - 1);
    return offers;
  } catch (e) {
    failures[airline] = (failures[airline] || 0) + 1;
    return null;
  }
}` },
  ],
  fakes: [
    { why: 'no breaker at all', 'breaker.js': `async function guard(airline, call) {
  try { return await call(); } catch (e) { return null; }
}` },
    { why: 'a bigger limit', 'breaker.js': `const failures = {};

async function guard(airline, call) {
  if (failures[airline] >= 6) return null;
  try {
    return await call();
  } catch (e) {
    failures[airline] = (failures[airline] || 0) + 1;
    return null;
  }
}` },
    { why: 'a much bigger limit', 'breaker.js': `const failures = {};

async function guard(airline, call) {
  if (failures[airline] >= 100) return null;
  try {
    return await call();
  } catch (e) {
    failures[airline] = (failures[airline] || 0) + 1;
    return null;
  }
}` },
  ],
};
