export default {
  id: 'boost-ends-at-once', title: 'The boost that lasts no time', category: 'Games', level: 'easy',
  site: 'Pebble Arena', symptom: 'Players pay for a 30 second double points boost and still get normal points.',
  says: { who: 'Samir, player support', text: 'They paid the coins, I can see it. Maybe the shop takes the money and never gives the boost.' },
  family: 'function called instead of passed', clue: 'two events at the same time', bugName: 'Function called instead of passed to a timer', goal: 'paid boosts that work',
  meter: { label: 'Paid boosts that failed', max: 4 }, idLike: '\\bp-[0-9]+\\b',
  start: 72000000, lasts: 60000,
  tools: ['db.find(table, id)', 'db.update(table, id, change)', 'setTimeout(fn, ms, ...args)', 'sleep(ms)', 'Date.now()'],
  files: {
    'boost.js': { fn: 'startBoost', code: `async function startBoost(player) {
  await db.update("players", player, { boost: true });
  log.info(player + " boost started, 30 seconds");
  setTimeout(endBoost(player), 30000);
}

async function endBoost(player) {
  log.info(player + " boost ended");
  await db.update("players", player, { boost: false });
}` },
    'match.js': { fn: 'playRound', code: `async function playRound(player) {
  const row = await db.find("players", player);
  if (!row.boost) log.warn(player + " has no active boost");

  const points = row.boost ? 20 : 10;
  const score = row.score + points;
  await db.update("players", player, { score });
  log.info(player + " won a round, +" + points);
  return { points };
}` },
    'shop.js': { fn: 'buyBoost', code: `async function buyBoost(player) {
  const row = await db.find("players", player);
  if (row.coins < 50) return { ok: false };

  const coins = row.coins - 50;
  await db.update("players", player, { coins });
  log.info(player + " paid 50 coins for a boost");
  await startBoost(player);
  return { ok: true };
}` },
  },
  variants: [
    { seed: 3, buyers: ['p-14', 'p-27', 'p-31', 'p-52'], others: ['p-40', 'p-68'] },
    { seed: 19, buyers: ['p-83', 'p-12', 'p-66'], others: ['p-25', 'p-90', 'p-47'] },
    { seed: 57, buyers: ['p-71', 'p-38', 'p-55', 'p-20', 'p-94'], others: ['p-16'] },
  ],
  sim(kit, app) {
    const { buyers, others } = kit.variant, all = buyers.concat(others);
    const db = kit.db({ tables: { players: all.map(id => ({ id, coins: 120, score: 0, boost: false })) } });
    const rounds = [], failed = new Set();
    const round = (p, ms, want) => {
      const r = { p, want };
      r.a = kit.visit(p, ms, async () => {
        const out = await app.playRound(p);
        if (out && out.points < want) { failed.add(p); kit.say('ERROR', 'complaint from ' + p + ': paid for a boost, round gave ' + out.points + ' points'); }
        return out;
      });
      rounds.push(r);
    };
    const bought = [];
    // The fake timer of this server does nothing when it is not given a function.
    const timer = (fn, ms, ...args) => typeof fn === 'function' ? kit.at(kit.now() - 72000000 + ms, () => fn(...args)) : undefined;
    return {
      give: { db, setTimeout: timer }, meter: () => failed.size,
      good: () => [buyers.filter(p => rounds.filter(r => r.p === p).every(r => r.a.value?.points === r.want)).length, buyers.length],
      play() {
        buyers.forEach((p, i) => {
          const t = 500 + i * 1700;
          bought.push(kit.visit(p, t, () => app.buyBoost(p)));
          round(p, t + 6000, 20);
          round(p, t + 24000, 20);
          round(p, t + 37000, 10);
        });
        others.forEach((p, i) => { round(p, 3000 + i * 900, 10); round(p, 21000 + i * 900, 10); });
      },
      check() {
        const rows = db.rows('players'), row = id => rows.find(r => r.id === id);
        const got = r => r.a.value?.points;
        return [
          { kind: 'works', name: 'A paid boost doubles points for 30 seconds', bad: rounds.filter(r => r.want === 20 && got(r) !== 20).map(r => r.p + ' got ' + got(r) + ' points during a paid boost') },
          { kind: 'safe', name: 'The boost stops after 30 seconds', bad: rounds.filter(r => r.want === 10 && buyers.includes(r.p) && got(r) !== 10).map(r => r.p + ' still got ' + got(r) + ' points after the boost time') },
          { kind: 'safe', name: 'No boost without paying', bad: rounds.filter(r => others.includes(r.p) && got(r) !== 10).map(r => r.p + ' got ' + got(r) + ' points without a boost') },
          { kind: 'works', name: 'Each boost cost 50 coins, once', bad: all.filter(p => row(p).coins !== (buyers.includes(p) ? 70 : 120)).map(p => p + ' has ' + row(p).coins + ' coins') },
          { kind: 'works', name: 'Every round is added to the score', bad: all.filter(p => row(p).score !== rounds.filter(r => r.p === p).reduce((n, r) => n + (got(r) || 0), 0)).map(p => p + ' has a wrong score') },
        ];
      },
    };
  },
  hints: ['Follow one player who paid. Read every line about that player in time order.', 'Compare the clock time of "boost started" and "boost ended".', 'A timer needs a function to run later. Look at what boost.js hands to the timer.'],
  explain: 'endBoost(player) with brackets runs the function right away and gives the timer only its result. The timer needs the function itself, so it can call it 30 seconds later.',
  fix: { 'boost.js': `async function startBoost(player) {
  await db.update("players", player, { boost: true });
  log.info(player + " boost started, 30 seconds");
  setTimeout(() => endBoost(player), 30000);
}

async function endBoost(player) {
  log.info(player + " boost ended");
  await db.update("players", player, { boost: false });
}` },
  alsoFixes: [
    { why: 'pass the function and its argument', 'boost.js': `async function startBoost(player) {
  await db.update("players", player, { boost: true });
  log.info(player + " boost started, 30 seconds");
  setTimeout(endBoost, 30000, player);
}

async function endBoost(player) {
  log.info(player + " boost ended");
  await db.update("players", player, { boost: false });
}` },
    { why: 'save the end time', 'boost.js': `async function startBoost(player) {
  const boost = Date.now() + 30000;
  await db.update("players", player, { boost });
  log.info(player + " boost started, 30 seconds");
}`, 'match.js': `async function playRound(player) {
  const row = await db.find("players", player);
  const points = row.boost > Date.now() ? 20 : 10;
  await db.update("players", player, { score: row.score + points });
  log.info(player + " won a round, +" + points);
  return { points };
}` },
  ],
  fakes: [
    { why: 'longer time', 'boost.js': `async function startBoost(player) {
  await db.update("players", player, { boost: true });
  setTimeout(endBoost(player), 90000);
}
async function endBoost(player) {
  await db.update("players", player, { boost: false });
}` },
    { why: 'never end the boost', 'boost.js': `async function startBoost(player) {
  await db.update("players", player, { boost: true });
  log.info(player + " boost started, 30 seconds");
}` },
    { why: 'double everyone', 'match.js': `async function playRound(player) {
  const row = await db.find("players", player);
  await db.update("players", player, { score: row.score + 20 });
  return { points: 20 };
}` },
  ],
};
