export default {
  id: 'hits-count-double', title: 'One shot, double damage', category: 'Games', level: 'hard',
  site: 'Ember Siege', symptom: 'Some players do double or triple damage with one shot.',
  says: { who: 'Tomas, game moderator', text: 'Looks like cheaters to me. The anti-cheat keeps flagging the same people. Should I ban them?' },
  family: 'listener added twice', clue: 'one shot handled several times', bugName: 'Duplicate event listeners (listener leak)', goal: 'shots counted once',
  meter: { label: 'Extra damage dealt', max: 300 }, idLike: '\\b[ps]-[0-9]+\\b',
  start: 72000000, lasts: 40000,
  tools: ['socket.on(player, fn)', 'socket.off(player) removes all of a player', 'socket.off(player, fn) removes one function', 'socket.count(player)', 'db.find(table, id)', 'db.update(table, id, change)'],
  files: {
    'connect.js': { fn: 'connect', code: `async function connect(player) {
  // runs every time the game client opens a connection
  socket.on(player, shot => onHit(player, shot));
  log.info(player + " connected, listening for shots");
}` },
    'health.js': { fn: 'damage', code: `const taken = new Map();

async function damage(target, power, shot) {
  const sum = (taken.get(shot) || 0) + power;
  taken.set(shot, sum);
  if (sum > 40) log.warn(shot + " did " + sum + ", too high");

  const unlock = await db.lock(target);
  try {
    const row = await db.find("fighters", target);
    const hp = row.health - power;
    await db.update("fighters", target, { health: hp });
    log.info(target + " health " + row.health + " to " + hp);
  } finally {
    unlock();
  }
}` },
    'hit.js': { fn: 'onHit', code: `async function onHit(player, shot) {
  const { id, target, power } = shot;
  log.info(id + " " + player + " hits " + target, power);
  await damage(target, power, id);
}` },
  },
  variants: [
    { seed: 5, targets: ['golem', 'wyrm'], players: [['p-12', 25, []], ['p-30', 30, [6000, 12000]], ['p-45', 15, [16000]]] },
    { seed: 29, targets: ['troll', 'hydra'], players: [['p-81', 15, []], ['p-64', 20, [5000]], ['p-27', 35, []], ['p-53', 10, [7000, 11000]]] },
    { seed: 71, targets: ['ogre', 'kraken'], players: [['p-39', 30, []], ['p-92', 12, [11500, 17000]], ['p-18', 18, [6500]]] },
  ],
  sim(kit, app) {
    const { targets, players } = kit.variant;
    const db = kit.db({ tables: { fighters: targets.map(id => ({ id, health: 1000 })) } });
    const subs = new Map(), list = p => subs.get(p) || [];
    const socket = {
      on(p, fn) { subs.set(p, list(p).concat(fn)); },
      off(p, fn) { if (fn) subs.set(p, list(p).filter(f => f !== fn)); else subs.delete(p); },
      count: p => list(p).length,
    };
    const fired = Object.fromEntries(targets.map(t => [t, 0])), seen = [];
    let extra = 0, next = 101;
    const shoot = (p, power, target, ms) => {
      const id = 's-' + next++;
      kit.visit(p, ms, () => { fired[target] += power; return Promise.all(list(p).map(fn => fn({ id, target, power }))).then(() => ({ ok: true })); });
    };
    const look = ms => kit.at(ms, () => {
      for (const r of db.rows('fighters')) {
        const want = 1000 - fired[r.id];
        seen.push({ id: r.id, health: r.health, want });
      }
      const over = db.rows('fighters').reduce((n, r) => n + Math.max(0, 1000 - fired[r.id] - r.health), 0);
      if (over > extra) {
        extra = over;
        for (const r of db.rows('fighters')) if (r.health < 1000 - fired[r.id]) kit.say('ERROR', 'anti-cheat: ' + r.id + ' lost ' + (1000 - r.health) + ' health, shots fired at it add up to ' + fired[r.id]);
      }
    });
    return {
      give: { db, socket }, meter: () => extra,
      good: () => [seen.filter(s => s.health === s.want).length, seen.length],
      play() {
        for (const [p, , drops] of players) {
          kit.visit(p, 500, () => app.connect(p));
          for (const t of drops) {
            kit.at(t, () => kit.say('WARN', p + ' lost connection'));
            kit.visit(p, t + 800, () => app.connect(p));
          }
        }
        [3000, 9000, 14000, 19000].forEach((beat, b) => {
          players.forEach(([p, power], i) => shoot(p, power, targets[(i + b) % 2], beat + i * 300));
          look(beat + 2500);
        });
        // One player fires twice very fast. Both shots are real.
        shoot(players[0][0], players[0][1], targets[0], 23000);
        shoot(players[0][0], players[0][1], targets[0], 23200);
        look(25000);
      },
      check() {
        return [
          { kind: 'safe', name: 'No shot counts more than once', bad: seen.filter(s => s.health < s.want).map(s => s.id + ' has ' + s.health + ' health, it should have ' + s.want) },
          { kind: 'works', name: 'Every shot does its damage', bad: seen.filter(s => s.health > s.want).map(s => s.id + ' has ' + s.health + ' health, it should have ' + s.want) },
        ];
      },
    };
  },
  hints: ['Pick one shot id and count its lines. Compare a flagged player with a player who is never flagged.', 'Read everything a flagged player did before the shot, not only the shot itself.', 'socket.on adds one more listener each time it is called. Old listeners stay until something removes them.'],
  explain: 'Every reconnect added another shot listener and kept the old ones, so one shot was handled once per connection. Remove the old listener before adding a new one.',
  fix: { 'connect.js': `async function connect(player) {
  // runs every time the game client opens a connection
  socket.off(player);
  socket.on(player, shot => onHit(player, shot));
  log.info(player + " connected, listening for shots");
}` },
  alsoFixes: [
    { why: 'listen only once', 'connect.js': `async function connect(player) {
  if (socket.count(player) > 0) return;
  socket.on(player, shot => onHit(player, shot));
  log.info(player + " connected, listening for shots");
}` },
    { why: 'remember the old listener', 'connect.js': `const mine = new Map();
async function connect(player) {
  if (mine.has(player)) socket.off(player, mine.get(player));
  const listen = shot => onHit(player, shot);
  mine.set(player, listen);
  socket.on(player, listen);
}` },
    { why: 'handle each shot id once', 'hit.js': `const done = new Set();
async function onHit(player, shot) {
  const { id, target, power } = shot;
  if (done.has(id)) return;
  done.add(id);
  log.info(id + " " + player + " hits " + target, power);
  await damage(target, power, id);
}` },
  ],
  fakes: [
    { why: 'remove the wrong function', 'connect.js': `async function connect(player) {
  socket.off(player, onHit);
  socket.on(player, shot => onHit(player, shot));
}` },
    { why: 'trust the weapon limit', 'health.js': `const taken = new Map();
async function damage(target, power, shot) {
  const sum = (taken.get(shot) || 0) + power;
  taken.set(shot, sum);
  if (sum > 40) return;
  const unlock = await db.lock(target);
  try {
    const row = await db.find("fighters", target);
    await db.update("fighters", target, { health: row.health - power });
  } finally { unlock(); }
}` },
    { why: 'ignore fast repeats', 'hit.js': `const last = new Map();
async function onHit(player, shot) {
  const key = player + shot.target + shot.power;
  if (Date.now() - last.get(key) < 1000) return;
  last.set(key, Date.now());
  await damage(shot.target, shot.power, shot.id);
}` },
    { why: 'halve the damage', 'hit.js': `async function onHit(player, shot) {
  const power = shot.power / socket.count(player);
  await damage(shot.target, Math.floor(power / 2), shot.id);
}` },
  ],
};
