export default {
  id: 'two-players-one-name', title: 'The player who was never there', category: 'Games', level: 'easy',
  site: 'Quiz Harbor', symptom: 'Some players finish the quiz night and are not on the leaderboard.',
  says: { who: 'Lina, quiz host', text: 'One man showed me his final screen with a good score. He is not on the board. Was it saved?' },
  family: 'key not unique', clue: 'fewer rows out than players in', bugName: 'Key that is not unique', goal: 'players on the leaderboard',
  meter: { label: 'Players missing from the board', max: 3 }, idLike: '\\bp-[0-9]+\\b',
  start: 72000000, lasts: 60000,
  tools: ['db.find(table, id)', 'db.all(table)', 'db.insert(table, row)', 'crypto.randomUUID()'],
  files: {
    'board.js': { fn: 'buildBoard', code: `async function buildBoard() {
  const list = await db.all("scores");
  const best = new Map();

  for (const s of list) {
    const old = best.get(s.name);
    if (!old || s.score > old.score) best.set(s.name, s);
  }

  const rows = [...best.values()];
  rows.sort((a, b) => b.score - a.score);
  log.info(list.length + " scores, " + rows.length + " rows");
  return rows;
}` },
    'prizes.js': { fn: 'claimPrize', code: `async function claimPrize(player) {
  const board = await buildBoard();
  const at = board.findIndex(row => row.player === player);

  if (at < 0) {
    log.warn(player + " has no rank, no prize");
    return { rank: null };
  }

  const rank = at + 1;
  const prize = rank <= 3 ? "cup" : "sticker";
  log.info(player + " is rank " + rank + ", wins a " + prize);
  return { rank, prize, score: board[at].score };
}` },
    'scores.js': { fn: 'saveScore', code: `async function saveScore(player, score) {
  const who = await db.find("players", player);
  const id = crypto.randomUUID();
  const name = who.name;
  await db.insert("scores", { id, player, name, score });
  log.info(player + " (" + name + ") scored " + score);
  return { ok: true };
}` },
  },
  variants: [
    { seed: 4, plays: [['p-18', 'Omar', 640], ['p-31', 'Nour', 720], ['p-22', 'Dana', 910], ['p-57', 'Yusuf', 530],
      ['p-44', 'Nour', 870], ['p-63', 'Sami', 480], ['p-18', 'Omar', 590], ['p-70', 'Rana', 780], ['p-29', 'Kareem', 660]] },
    { seed: 23, plays: [['p-81', 'Ali', 950], ['p-15', 'Maya', 410], ['p-36', 'Ali', 300], ['p-92', 'Hadi', 620],
      ['p-15', 'Maya', 700], ['p-48', 'Farah', 560], ['p-53', 'Hadi', 880]] },
    { seed: 61, plays: [['p-26', 'Zain', 330], ['p-74', 'Lama', 990], ['p-39', 'Zain', 760], ['p-11', 'Tariq', 450],
      ['p-95', 'Zain', 520], ['p-74', 'Lama', 850], ['p-68', 'Joud', 610], ['p-42', 'Sara', 270]] },
  ],
  sim(kit, app) {
    const { plays } = kit.variant;
    const ids = [...new Set(plays.map(p => p[0]))];
    const db = kit.db({ tables: { players: ids.map(id => ({ id, name: plays.find(p => p[0] === id)[1] })), scores: [] } });
    const best = id => Math.max(...plays.filter(p => p[0] === id).map(p => p[2]));
    const rank = id => 1 + ids.filter(o => best(o) > best(id)).length;
    const claims = [], saves = [], missing = new Set();
    return {
      give: { db }, meter: () => missing.size,
      good: () => [claims.filter(c => c.a.value?.rank === rank(c.id)).length, ids.length],
      play() {
        plays.forEach(([id, , score], i) => saves.push(kit.visit(id, 500 + i * 900, () => app.saveScore(id, score))));
        ids.forEach((id, i) => {
          const a = kit.visit(id, 15000 + i * 800, async () => {
            const out = await app.claimPrize(id);
            if (out && !out.rank) { missing.add(id); kit.say('ERROR', 'ticket from ' + id + ': "I played, but I am not on the leaderboard"'); }
            return out;
          });
          claims.push({ id, a });
        });
      },
      check() {
        const got = c => c.a.value?.rank, rows = db.rows('scores');
        return [
          { kind: 'works', name: 'Every player is on the board', bad: claims.filter(c => !got(c)).map(c => c.id + ' has no rank') },
          { kind: 'works', name: 'Every rank is right, one row per player', bad: claims.filter(c => got(c) && got(c) !== rank(c.id)).map(c => c.id + ' got rank ' + got(c) + ', the right rank is ' + rank(c.id)) },
          { kind: 'works', name: 'Each player keeps their best score', bad: claims.filter(c => got(c) && c.a.value.score !== best(c.id)).map(c => c.id + ' is shown with ' + c.a.value.score + ', their best is ' + best(c.id)) },
          { kind: 'works', name: 'The top three win a cup', bad: claims.filter(c => got(c) && c.a.value.prize !== (rank(c.id) <= 3 ? 'cup' : 'sticker')).map(c => c.id + ' got the wrong prize') },
          { kind: 'safe', name: 'Every played score is still saved', bad: plays.filter(([id, , score]) => !rows.some(r => r.player === id && r.score === score)).map(p => 'the score ' + p[2] + ' of ' + p[0] + ' is gone') },
        ];
      },
    };
  },
  hints: ['Pick a player who has no rank. Was a score saved for that player?', 'Count the players, then read how many rows the board has. Look closely at the names.', 'board.js keeps one row for each key. Two different people must never share a key.'],
  explain: 'The board kept one row per display name, but two people can have the same name. The player id is unique, so it is the right key.',
  fix: { 'board.js': `async function buildBoard() {
  const list = await db.all("scores");
  const best = new Map();

  for (const s of list) {
    const old = best.get(s.player);
    if (!old || s.score > old.score) best.set(s.player, s);
  }

  const rows = [...best.values()];
  rows.sort((a, b) => b.score - a.score);
  log.info(list.length + " scores, " + rows.length + " rows");
  return rows;
}` },
  alsoFixes: [
    { why: 'sort then keep the first of each player', 'board.js': `async function buildBoard() {
  const list = await db.all("scores");
  list.sort((a, b) => b.score - a.score);
  return list.filter((s, i) => list.findIndex(o => o.player === s.player) === i);
}` },
    { why: 'make the saved name unique', 'scores.js': `async function saveScore(player, score) {
  const who = await db.find("players", player);
  const id = crypto.randomUUID();
  const name = who.name + " #" + player;
  await db.insert("scores", { id, player, name, score });
  log.info(player + " (" + name + ") scored " + score);
  return { ok: true };
}` },
  ],
  fakes: [
    { why: 'keep every score', 'board.js': `async function buildBoard() {
  const list = await db.all("scores");
  return list.sort((a, b) => b.score - a.score);
}` },
    { why: 'put missing players last', 'prizes.js': `async function claimPrize(player) {
  const board = await buildBoard();
  const at = board.findIndex(row => row.player === player);
  const rank = at < 0 ? board.length + 1 : at + 1;
  const score = at < 0 ? 0 : board[at].score;
  return { rank, prize: rank <= 3 ? "cup" : "sticker", score };
}` },
    { why: 'name and score as key', 'board.js': `async function buildBoard() {
  const list = await db.all("scores");
  const best = new Map();
  for (const s of list) best.set(s.name + s.score, s);
  return [...best.values()].sort((a, b) => b.score - a.score);
}` },
  ],
};
