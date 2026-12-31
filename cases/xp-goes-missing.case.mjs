export default {
  id: 'xp-goes-missing', title: 'The points that never arrived', category: 'Games', level: 'hard',
  site: 'Rune Yard', symptom: 'Some players win XP in a match but their profile does not get all of it.',
  says: { who: 'Aisha, player support', text: 'They say their level is too low. I guess the level table is wrong since the last update.' },
  family: 'race on shared data', clue: 'two saves from one old total', bugName: 'Lost update (race condition)', goal: 'players with all their XP',
  meter: { label: 'Profiles short of XP', max: 4 }, idLike: '\\b[pm]-[0-9]+\\b',
  start: 72000000, lasts: 60000,
  tools: ['db.find(table, id)', 'db.update(table, id, change, onlyIf) returns 0 or 1', 'db.lock(key) returns a function that unlocks', 'sleep(ms)'],
  files: {
    'match.js': { fn: 'endMatch', code: `async function endMatch(player, match, xp) {
  log.info(match + " over, " + player + " won " + xp + " xp");
  await addXp(player, match, xp);
  return showProfile(player);
}` },
    'points.js': { fn: 'addXp', code: `async function addXp(player, match, xp) {
  const row = await db.find("players", player);
  const total = row.xp + xp;
  await db.update("players", player, { xp: total });
  const sum = row.xp + " + " + xp + " = " + total;
  log.info(match + " saved for " + player + ": " + sum);
}` },
    'profile.js': { fn: 'showProfile', code: `async function showProfile(player) {
  const row = await db.find("players", player);
  const level = 1 + Math.floor(row.xp / 100);
  log.info(player + " level " + level + ", xp " + row.xp);
  return { level, xp: row.xp };
}` },
  },
  // pairs: the second match of a player ends this many ms after the first.
  variants: [
    { seed: 2, players: [['p-14', 210, 60, 45, 3000], ['p-27', 340, 70, 50, 0], ['p-33', 120, 40, 80, 2500], ['p-48', 480, 55, 65, 0], ['p-52', 90, 30, 75, 4000], ['p-69', 260, 85, 35, 0]] },
    { seed: 17, players: [['p-81', 150, 75, 25, 0], ['p-22', 410, 45, 45, 3500], ['p-95', 330, 90, 30, 0], ['p-36', 70, 50, 60, 2000], ['p-57', 520, 35, 80, 0]] },
    { seed: 44, players: [['p-63', 290, 20, 95, 2200], ['p-18', 180, 65, 70, 0], ['p-74', 440, 40, 55, 0], ['p-29', 360, 80, 30, 0], ['p-86', 130, 55, 25, 3000], ['p-41', 610, 60, 40, 0]] },
  ],
  sim(kit, app) {
    const { players } = kit.variant;
    const db = kit.db({ tables: { players: players.map(([id, xp]) => ({ id, xp })) } });
    const want = Object.fromEntries(players.map(([id, xp, a, b]) => [id, xp + a + b]));
    const level = xp => 1 + Math.floor(xp / 100);
    const matches = [], views = [];
    const short = () => db.rows('players').filter(r => {
      const own = matches.filter(m => m.id === r.id);
      return own.length === 2 && own.every(m => m.a.end !== null) && r.xp < want[r.id];
    }).length;
    return {
      give: { db }, meter: short,
      good: () => [db.rows('players').filter(r => r.xp === want[r.id]).length, players.length],
      play() {
        let no = 501;
        players.forEach(([id, , first, second, gap], i) => {
          const t = 1000 + i * 1800;
          [[first, t], [second, t + gap]].forEach(([xp, ms]) => {
            const match = 'm-' + no++;
            matches.push({ id, a: kit.visit(id, ms, () => app.endMatch(id, match, xp)) });
          });
        });
        players.forEach(([id], i) => {
          const a = kit.visit(id, 20000 + i * 700, async () => {
            const out = await app.showProfile(id);
            if (out && out.xp < want[id]) kit.say('ERROR', 'ticket from ' + id + ': "I should be level ' + level(want[id]) + ' with ' + want[id] + ' xp, I see level ' + out.level + ' with ' + out.xp + '"');
            return out;
          });
          views.push({ id, a });
        });
      },
      check() {
        const rows = db.rows('players');
        return [
          { kind: 'works', name: 'Every profile has all the XP', bad: rows.filter(r => r.xp < want[r.id]).map(r => r.id + ' has ' + r.xp + ' xp, should have ' + want[r.id]) },
          { kind: 'safe', name: 'No match is counted twice', bad: rows.filter(r => r.xp > want[r.id]).map(r => r.id + ' has ' + r.xp + ' xp, should have ' + want[r.id]) },
          { kind: 'works', name: 'The profile shows the right level', bad: views.filter(v => v.a.value?.level !== level(want[v.id]) || v.a.value?.xp !== want[v.id]).map(v => v.id + ' sees a wrong level or xp') },
          { kind: 'works', name: 'Every match screen shows a profile', bad: matches.filter(m => !m.a.value?.level).map(m => m.id + ' got no profile after a match') },
        ];
      },
    };
  },
  hints: ['Take one player with a ticket and add up the XP of their matches. Then follow the "saved for" lines.', 'Compare the number each save starts from, and the clock times. What happens when two matches end together?', 'Reading the old total and saving the new one must be one step that nobody can slip into.'],
  explain: 'Two matches ended together, both read the same old total, and the second save wrote over the first. A lock, or a save that only works if the total has not changed, makes it one step.',
  fix: { 'points.js': `async function addXp(player, match, xp) {
  const unlock = await db.lock(player);
  try {
    const row = await db.find("players", player);
    const total = row.xp + xp;
    await db.update("players", player, { xp: total });
    const sum = row.xp + " + " + xp + " = " + total;
    log.info(match + " saved for " + player + ": " + sum);
  } finally { unlock(); }
}` },
  alsoFixes: [
    { why: 'save only if unchanged, then try again', 'points.js': `async function addXp(player, match, xp) {
  for (;;) {
    const row = await db.find("players", player);
    const change = { xp: row.xp + xp };
    if (await db.update("players", player, change, { xp: row.xp })) return;
  }
}` },
    { why: 'lock in match.js', 'match.js': `async function endMatch(player, match, xp) {
  const unlock = await db.lock(player);
  try {
    await addXp(player, match, xp);
  } finally { unlock(); }
  return showProfile(player);
}` },
    { why: 'one line of work per player', 'points.js': `const line = new Map();
async function addXp(player, match, xp) {
  const next = (line.get(player) || Promise.resolve()).then(async () => {
    const row = await db.find("players", player);
    await db.update("players", player, { xp: row.xp + xp });
  });
  line.set(player, next);
  await next;
}` },
  ],
  fakes: [
    { why: 'read again just before saving, in two steps', 'points.js': `async function addXp(player, match, xp) {
  await db.find("players", player);
  const row = await db.find("players", player);
  await db.update("players", player, { xp: row.xp + xp });
}` },
    { why: 'random wait', 'points.js': `async function addXp(player, match, xp) {
  await sleep(Math.random() * 20);
  const row = await db.find("players", player);
  await db.update("players", player, { xp: row.xp + xp });
}` },
    { why: 'skip when busy', 'points.js': `const busy = new Set();
async function addXp(player, match, xp) {
  if (busy.has(player)) return;
  busy.add(player);
  const row = await db.find("players", player);
  await db.update("players", player, { xp: row.xp + xp });
  busy.delete(player);
}` },
    { why: 'lock by match', 'points.js': `async function addXp(player, match, xp) {
  const unlock = await db.lock(match);
  const row = await db.find("players", player);
  await db.update("players", player, { xp: row.xp + xp });
  unlock();
}` },
  ],
};
