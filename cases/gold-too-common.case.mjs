export default {
  id: 'gold-too-common', title: 'Nothing but gold', category: 'Games', level: 'medium',
  site: 'Vault Quest', symptom: 'Treasure chests give plain gold far too often and the rare prizes do not show up.',
  says: { who: 'Nadia, game designer', text: 'I think the dice service is unfair. It must be giving low numbers all night.' },
  family: 'weights not added up', clue: 'a high roll that matches nothing', bugName: 'Broken weighted random pick', goal: 'chests that fit the promised odds',
  meter: { label: 'Chests in a row with only gold', max: 20 }, idLike: '\\bp-[0-9]+\\b',
  start: 72000000, lasts: 60000,
  tools: ['db.all(table)', 'db.insert(table, row)', 'dice(player) from 1 to the sum of all weights'],
  files: {
    'bag.js': { fn: 'openChest', code: `async function openChest(player) {
  const prizes = await db.all("prizes");
  const odds = prizes.map(p => p.name + " " + p.weight);
  log.info(player + " opens a chest, odds: " + odds.join(", "));

  const n = await rollDice(player);
  const prize = pickPrize(n, prizes);
  await db.insert("bags", { id: player, prize });
  log.info(player + " got " + prize);
  return { prize };
}` },
    'loot.js': { fn: 'pickPrize', code: `function pickPrize(roll, prizes) {
  for (const p of prizes) {
    if (roll <= p.weight) return p.name;
  }

  const spare = prizes[0].name;
  log.info("roll " + roll + " no match, use " + spare);
  return spare;
}` },
    'roll.js': { fn: 'rollDice', code: `async function rollDice(player) {
  const n = await dice(player);
  log.info(player + " rolled " + n);
  return n;
}` },
  },
  variants: [
    { seed: 8, first: 100, prizes: [['gold', 14], ['gem', 5], ['dragon', 1]] },
    { seed: 27, first: 340, prizes: [['pearl', 4], ['gold', 10], ['crown', 2]] },
    { seed: 93, first: 610, prizes: [['ruby', 7], ['crown', 3], ['gold', 15]] },
  ],
  sim(kit, app) {
    const { prizes, first } = kit.variant;
    const total = prizes.reduce((n, p) => n + p[1], 0);
    const common = prizes.slice().sort((a, b) => b[1] - a[1])[0][0];
    const players = Array.from({ length: total }, (_, i) => 'p-' + (first + i * 7));
    // Every number from 1 to the total comes exactly once, in a mixed order.
    const numbers = players.map((_, i) => i + 1);
    for (let i = numbers.length - 1; i > 0; i--) { const j = Math.floor(kit.random() * (i + 1)); [numbers[i], numbers[j]] = [numbers[j], numbers[i]]; }
    const rolls = Object.fromEntries(players.map((p, i) => [p, numbers[i]]));
    const db = kit.db({ tables: { prizes: prizes.map(([name, weight]) => ({ id: name, name, weight })), bags: [] } });
    const service = kit.remote({ work: a => rolls[a] });
    const chests = [];
    let streak = 0;
    const count = name => chests.filter(c => c.a.value?.prize === name).length;
    return {
      give: { db, dice: service.for() }, meter: () => streak,
      good: () => [prizes.reduce((n, [name, w]) => n + Math.min(w, count(name)), 0), total],
      play() {
        players.forEach((p, i) => {
          const a = kit.visit(p, 500 + i * 700, async () => {
            const out = await app.openChest(p);
            streak = out?.prize === common ? streak + 1 : 0;
            return out;
          });
          chests.push({ p, a });
        });
        kit.at(1500 + total * 700, () => {
          const wrong = prizes.some(([name, w]) => count(name) !== w);
          const line = prizes.map(([name, w]) => name + ' ' + count(name) + ' (promised ' + w + ')').join(', ');
          kit.say(wrong ? 'ERROR' : 'INFO', 'chest report for ' + total + ' chests: ' + line);
        });
      },
      check() {
        const bags = db.rows('bags');
        return [
          { kind: 'works', name: 'Each prize drops as often as promised', bad: prizes.filter(([name, w]) => count(name) !== w).map(([name, w]) => name + ' dropped ' + count(name) + ' times in ' + total + ' chests, promised ' + w) },
          { kind: 'safe', name: 'Every chest gives a prize from the list', bad: chests.filter(c => !prizes.some(([name]) => name === c.a.value?.prize)).map(c => c.p + ' got no real prize') },
          { kind: 'safe', name: 'The bag holds what the player was shown', bad: chests.filter(c => !bags.some(b => b.id === c.p && b.prize === c.a.value?.prize)).map(c => c.p + ' has the wrong item in the bag') },
        ];
      },
    };
  },
  hints: ['Is the dice unfair? Collect the numbers from the "rolled" lines and look at how high they go.', 'Take one high roll. Which prize should it give with those odds, and what did loot.js do?', 'With odds 14, 5 and 1, each prize owns a range: 1 to 14, then 15 to 19, then 20.'],
  explain: 'Each roll was compared with one weight alone, so high rolls matched nothing and fell back to the first prize. The weights must be added up as you go, so every prize gets its own range.',
  fix: { 'loot.js': `function pickPrize(roll, prizes) {
  let top = 0;
  for (const p of prizes) {
    top += p.weight;
    if (roll <= top) return p.name;
  }

  const spare = prizes[0].name;
  log.info("roll " + roll + " no match, use " + spare);
  return spare;
}` },
  alsoFixes: [
    { why: 'subtract as you go', 'loot.js': `function pickPrize(roll, prizes) {
  let left = roll;
  for (const p of prizes) {
    left -= p.weight;
    if (left <= 0) return p.name;
  }
}` },
    { why: 'one ticket per weight point', 'loot.js': `function pickPrize(roll, prizes) {
  const tickets = prizes.flatMap(p => Array(p.weight).fill(p.name));
  return tickets[roll - 1];
}` },
    { why: 'count from the top, in bag.js', 'bag.js': `async function openChest(player) {
  const prizes = await db.all("prizes");
  let top = 0;
  const ranges = prizes.map(p => ({ name: p.name, weight: top += p.weight }));
  const n = await rollDice(player);
  const prize = pickPrize(n, ranges);
  await db.insert("bags", { id: player, prize });
  log.info(player + " got " + prize);
  return { prize };
}` },
  ],
  fakes: [
    { why: 'rarest first', 'loot.js': `function pickPrize(roll, prizes) {
  const sorted = [...prizes].sort((a, b) => a.weight - b.weight);
  for (const p of sorted) {
    if (roll <= p.weight) return p.name;
  }
  return sorted[sorted.length - 1].name;
}` },
    { why: 'count starts one too high', 'loot.js': `function pickPrize(roll, prizes) {
  let top = 1;
  for (const p of prizes) {
    top += p.weight;
    if (roll <= top) return p.name;
  }
  return prizes[0].name;
}` },
    { why: 'roll again when nothing matches', 'loot.js': `function pickPrize(roll, prizes) {
  for (const p of prizes) {
    if (roll <= p.weight) return p.name;
  }
  return prizes[Math.floor(Math.random() * prizes.length)].name;
}` },
  ],
};
