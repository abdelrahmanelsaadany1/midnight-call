export default {
  id: 'round-never-ends', title: 'All rooms full, forever', category: 'Games', level: 'medium',
  site: 'Tile Duel', symptom: 'After a while, new players cannot join any match.',
  says: { who: 'Marwan, community manager', text: 'Everyone says the rooms are full. We have only two rooms, maybe we just need more?' },
  family: 'exact test on decimals', clue: 'a counter that skips the target', bugName: 'Floating point equality', goal: 'players who got a match',
  meter: { label: 'Players turned away', max: 4 }, idLike: '\\b(p-[0-9]+|room-[A-Z])\\b',
  start: 72000000, lasts: 30500,
  tools: ['db.all(table, where)', 'db.update(table, id, change)', 'setInterval(fn, ms)', 'clearInterval(timer)', 'setTimeout(fn, ms)'],
  files: {
    'join.js': { fn: 'join', code: `async function join(player) {
  const room = await findRoom();

  if (!room) {
    log.error(player + " cannot join, all rooms full");
    return { ok: false };
  }

  const seats = room.seats + 1;
  const status = seats === 2 ? "playing" : "open";
  await db.update("rooms", room.id, { seats, status });
  log.info(player + " joined " + room.id + ", seat " + seats);

  if (status === "playing") runRound(room.id);
  return { ok: true, room: room.id };
}` },
    'lobby.js': { fn: 'findRoom', code: `async function findRoom() {
  const rooms = await db.all("rooms");
  const busy = rooms.filter(r => r.status === "playing").length;
  log.info(busy + " of " + rooms.length + " rooms playing");
  return rooms.find(r => r.status === "open");
}` },
    'round.js': { fn: 'runRound', code: `async function runRound(room) {
  let time = 0;
  log.info(room + " round started, length 1 minute");

  // one tick is a tenth of a game minute
  const timer = setInterval(async () => {
    time += 0.1;
    log.info(room + " round time " + time);

    if (time === 1) {
      clearInterval(timer);
      const change = { seats: 0, status: "open" };
      await db.update("rooms", room, change);
      log.info(room + " round over, room is open");
    }
  }, 1000);
}` },
  },
  variants: [
    { seed: 6, rooms: ['room-A', 'room-B'], first: ['p-12', 'p-45', 'p-33', 'p-78'], later: ['p-51', 'p-26', 'p-90', 'p-64'] },
    { seed: 31, rooms: ['room-K', 'room-M'], first: ['p-84', 'p-17', 'p-69', 'p-22'], later: ['p-35', 'p-98', 'p-40', 'p-73'] },
    { seed: 77, rooms: ['room-R', 'room-T', 'room-V'], first: ['p-61', 'p-29', 'p-56', 'p-13', 'p-87', 'p-48'], later: ['p-72', 'p-39', 'p-94', 'p-15', 'p-63', 'p-21'] },
  ],
  sim(kit, app) {
    const { rooms, first, later } = kit.variant;
    const db = kit.db({ tables: { rooms: rooms.map(id => ({ id, seats: 0, status: 'open' })) } });
    const joins = [], away = new Set(), seen = [];
    const join = (p, ms, wave) => {
      const j = { p, wave };
      j.a = kit.visit(p, ms, async () => {
        const out = await app.join(p);
        if (out && !out.ok) { away.add(p); kit.say('ERROR', 'message from ' + p + ': "I tried to play and was turned away"'); }
        return out;
      });
      joins.push(j);
    };
    // Look at the rooms at fixed moments, to see that a round is neither cut short nor endless.
    const look = (ms, want) => kit.at(ms, () => { for (const r of db.rows('rooms')) seen.push({ ms, want, id: r.id, is: r.status }); });
    const ok = j => j.a.value?.ok === true;
    return {
      give: { db }, meter: () => away.size,
      good: () => [joins.filter(ok).length, joins.length],
      play() {
        first.forEach((p, i) => join(p, 500 + i * 400, 1));
        later.forEach((p, i) => join(p, 15500 + i * 400, 2));
        look(8000, 'playing'); look(14500, 'open'); look(23000, 'playing'); look(30000, 'open');
      },
      check() {
        const crowded = [];
        for (const w of [1, 2]) for (const id of rooms) {
          const n = joins.filter(j => j.wave === w && ok(j) && j.a.value.room === id).length;
          if (n > 2) crowded.push(id + ' got ' + n + ' players for one round');
        }
        return [
          { kind: 'works', name: 'Every player got a match', bad: joins.filter(j => !ok(j)).map(j => j.p + ' could not join') },
          { kind: 'safe', name: 'No room holds more than 2 players', bad: crowded },
          { kind: 'safe', name: 'A round still lasts about 10 seconds', bad: seen.filter(s => s.want === 'playing' && s.is !== 'playing').map(s => s.id + ' was not playing in the middle of a round') },
          { kind: 'works', name: 'A finished room opens again', bad: seen.filter(s => s.want === 'open' && s.is !== 'open').map(s => s.id + ' is still ' + s.is + ' long after the round') },
        ];
      },
    };
  },
  hints: ['Why are the rooms still busy? Follow one room from "round started".', 'Read the round time lines one by one, especially around 1.', 'Computers cannot store 0.1 exactly, so adding it many times may never give exactly 1.'],
  explain: 'Adding 0.1 ten times gives 0.9999999999999999, not 1, so the exact test never matched. Count whole ticks, or test with >=, not ===.',
  fix: { 'round.js': `async function runRound(room) {
  let time = 0;
  log.info(room + " round started, length 1 minute");

  // one tick is a tenth of a game minute
  const timer = setInterval(async () => {
    time += 0.1;
    log.info(room + " round time " + time);

    if (time >= 1) {
      clearInterval(timer);
      const change = { seats: 0, status: "open" };
      await db.update("rooms", room, change);
      log.info(room + " round over, room is open");
    }
  }, 1000);
}` },
  alsoFixes: [
    { why: 'count whole ticks', 'round.js': `async function runRound(room) {
  let ticks = 0;
  const timer = setInterval(async () => {
    ticks += 1;
    log.info(room + " round time " + ticks / 10);
    if (ticks === 10) {
      clearInterval(timer);
      await db.update("rooms", room, { seats: 0, status: "open" });
    }
  }, 1000);
}` },
    { why: 'round the number', 'round.js': `async function runRound(room) {
  let time = 0;
  const timer = setInterval(async () => {
    time = Math.round((time + 0.1) * 10) / 10;
    if (time === 1) {
      clearInterval(timer);
      await db.update("rooms", room, { seats: 0, status: "open" });
    }
  }, 1000);
}` },
    { why: 'one timer for the whole round', 'round.js': `async function runRound(room) {
  setTimeout(() => db.update("rooms", room, { seats: 0, status: "open" }), 10000);
}` },
  ],
  fakes: [
    { why: 'join a busy room', 'lobby.js': `async function findRoom() {
  const rooms = await db.all("rooms");
  return rooms.find(r => r.status === "open") || rooms[0];
}` },
    { why: 'never lock the room', 'join.js': `async function join(player) {
  const room = await findRoom();
  await db.update("rooms", room.id, { seats: room.seats + 1 });
  return { ok: true, room: room.id };
}` },
    { why: 'end the round at the first tick', 'round.js': `async function runRound(room) {
  const timer = setInterval(async () => {
    clearInterval(timer);
    await db.update("rooms", room, { seats: 0, status: "open" });
  }, 1000);
}` },
  ],
};
