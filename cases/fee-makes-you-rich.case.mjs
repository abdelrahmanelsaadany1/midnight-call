export default {
  id: 'fee-makes-you-rich', title: 'The fee that pays you', category: 'Banking', level: 'easy',
  site: 'Pebble Bank', symptom: 'After a transfer with a fee, some balances are higher than they should be.',
  says: { who: 'Nadia, accounts clerk', text: 'The statement page says the totals are off. I think the statement page cannot add.' },
  family: 'wrong operator', clue: 'balance goes up after a charge', bugName: 'Sign error', goal: 'accounts correct',
  meter: { label: 'Accounts off the books', max: 5 }, idLike: '\\b(T-[0-9]+|AC-[0-9]+)\\b',
  start: 32400000, lasts: 60000,
  tools: ['db.find(table, id)', 'db.all(table, where)', 'db.update(table, id, change, onlyIf) returns 0 or 1', 'db.insert(table, row)'],
  files: {
    'fee.js': { fn: 'takeFee', code: `async function takeFee(id, account, fee) {
  const row = await db.find("accounts", account);
  const balance = row.balance + fee;
  await db.update("accounts", account, { balance });

  const line = { id: id + "-fee", account, amount: -fee };
  await db.insert("lines", line);
  log.info(id + " fee " + fee + ", " +
    account + " now " + balance);
}` },
    'statement.js': { fn: 'statement', code: `async function statement(account) {
  const row = await db.find("accounts", account);
  const lines = await db.all("lines", { account });
  const sum = (s, l) => s + l.amount;
  const total = lines.reduce(sum, row.opening);

  if (total !== row.balance) {
    log.error(account + " balance " + row.balance +
      " differs from bank total " + total);
  } else {
    log.info(account + " statement ok, balance " + total);
  }
  return { balance: row.balance, total, count: lines.length };
}` },
    'transfer.js': { fn: 'transfer', code: `async function transfer(id, from, to, amount, fee) {
  const a = await db.find("accounts", from);
  const b = await db.find("accounts", to);
  if (a.balance < amount + fee) return { ok: false };

  const left = a.balance - amount;
  await db.update("accounts", from, { balance: left });
  const more = b.balance + amount;
  await db.update("accounts", to, { balance: more });
  await db.insert("lines",
    { id: id + "-out", account: from, amount: -amount });
  await db.insert("lines",
    { id: id + "-in", account: to, amount });
  log.info(id + " sent " + amount + " from " + from +
    " to " + to + ", " + from + " now " + left);

  if (fee > 0) await takeFee(id, from, fee);
  return { ok: true };
}` },
  },
  variants: [
    { seed: 3, base: 410, open: [100, 250, 80, 300, 60], moves: [[0, 1, 30, 0], [1, 2, 40, 1], [2, 3, 25, 0], [0, 4, 20, 1], [3, 0, 90, 2], [4, 2, 500, 1], [1, 3, 15, 0]] },
    { seed: 41, base: 720, open: [500, 90, 140, 75, 220], moves: [[2, 0, 35, 3], [0, 1, 120, 0], [4, 3, 60, 2], [1, 2, 45, 0], [3, 4, 900, 2], [0, 3, 10, 4]] },
    { seed: 77, base: 150, open: [66, 310, 205, 410, 95], moves: [[1, 0, 70, 2], [3, 2, 110, 0], [0, 4, 22, 1], [2, 1, 33, 0], [4, 3, 19, 5], [1, 4, 800, 1]] },
  ],
  sim(kit, app) {
    const v = kit.variant, ids = v.open.map((_, i) => 'AC-' + (v.base + i * 3));
    const db = kit.db({ tables: { accounts: ids.map((id, i) => ({ id, opening: v.open[i], balance: v.open[i] })), lines: [] } });
    const moves = v.moves.map(([f, t, amount, fee], i) => ({ id: 'T-' + (v.base * 10 + i + 1), from: ids[f], to: ids[t], amount, fee }));
    const asks = [];
    // What the books should say, worked out from the requests alone.
    const right = () => { const bal = Object.fromEntries(ids.map((id, i) => [id, v.open[i]])); for (const m of moves) { m.should = bal[m.from] >= m.amount + m.fee; if (m.should) { bal[m.from] -= m.amount + m.fee; bal[m.to] += m.amount; } } return bal; };
    const off = () => { const lines = db.rows('lines'); return db.rows('accounts').filter(a => a.balance !== lines.filter(l => l.account === a.id).reduce((s, l) => s + l.amount, a.opening)).length; };
    return {
      give: { db }, meter: off,
      good: () => { const want = right(); return [db.rows('accounts').filter(a => a.balance === want[a.id]).length, ids.length]; },
      play() {
        moves.forEach((m, i) => { m.a = kit.visit(m.id, i * 1000, () => app.transfer(m.id, m.from, m.to, m.amount, m.fee)); });
        ids.forEach((id, i) => asks.push({ id, a: kit.visit('statement ' + id, 20000 + i * 500, () => app.statement(id)) }));
      },
      check() {
        const want = right(), rows = db.rows('accounts'), lines = db.rows('lines');
        const has = (id, account, amount) => lines.some(l => l.id === id && l.account === account && l.amount === amount);
        return [
          { kind: 'safe', name: 'Every balance is right', bad: rows.filter(a => a.balance !== want[a.id]).map(a => a.id + ' has ' + a.balance + ', it should have ' + want[a.id]) },
          { kind: 'works', name: 'Each transfer was answered truthfully', bad: moves.filter(m => m.a.value?.ok !== m.should).map(m => m.id + (m.should ? ' should have gone through' : ' should have been refused')) },
          { kind: 'works', name: 'Every fee is on the statement', bad: moves.filter(m => m.should && m.fee && !lines.some(l => l.account === m.from && l.amount === -m.fee)).map(m => m.id + ' has no fee line') },
          { kind: 'works', name: 'Every transfer is on both statements', bad: moves.filter(m => m.should && !(has(m.id + '-out', m.from, -m.amount) && has(m.id + '-in', m.to, m.amount))).map(m => m.id + ' is missing a line') },
          { kind: 'works', name: 'Each statement shows the right balance', bad: asks.filter(s => !(s.a.value && s.a.value.balance === want[s.id] && s.a.value.total === want[s.id])).map(s => 'the statement of ' + s.id + ' is wrong') },
        ];
      },
    };
  },
  hints: ['Pick one account the statement complains about and follow its balance, line by line.', 'Compare the balance right after sending with the balance right after the fee.', 'A fee is money that leaves the account.'],
  explain: 'The fee was added to the balance instead of taken from it. The statement page was right: it showed that the balance and the history disagreed.',
  fix: { 'fee.js': `async function takeFee(id, account, fee) {
  const row = await db.find("accounts", account);
  const balance = row.balance - fee;
  await db.update("accounts", account, { balance });

  const line = { id: id + "-fee", account, amount: -fee };
  await db.insert("lines", line);
  log.info(id + " fee " + fee + ", " +
    account + " now " + balance);
}` },
  alsoFixes: [
    { why: 'one signed change for both', 'fee.js': `async function takeFee(id, account, fee) {
  const row = await db.find("accounts", account);
  const change = -fee;
  await db.update("accounts", account, { balance: row.balance + change });
  await db.insert("lines", { id: id + "-fee", account, amount: change });
}` },
    { why: 'take the fee inside the transfer', 'transfer.js': `async function transfer(id, from, to, amount, fee) {
  const a = await db.find("accounts", from);
  const b = await db.find("accounts", to);
  if (a.balance < amount + fee) return { ok: false };

  await db.update("accounts", from, { balance: a.balance - amount - fee });
  const more = b.balance + amount;
  await db.update("accounts", to, { balance: more });
  await db.insert("lines", { id: id + "-out", account: from, amount: -amount });
  await db.insert("lines", { id: id + "-in", account: to, amount });
  if (fee) await db.insert("lines", { id: id + "-fee", account: from, amount: -fee });
  return { ok: true };
}` },
  ],
  fakes: [
    { why: 'hide the difference in the statement', 'statement.js': `async function statement(account) {
  const row = await db.find("accounts", account);
  const lines = await db.all("lines", { account });
  return { balance: row.balance, total: row.balance, count: lines.length };
}` },
    { why: 'flip the sign on the history line too', 'fee.js': `async function takeFee(id, account, fee) {
  const row = await db.find("accounts", account);
  await db.update("accounts", account, { balance: row.balance + fee });
  await db.insert("lines", { id: id + "-fee", account, amount: fee });
}` },
    { why: 'stop charging the fee', 'fee.js': `async function takeFee() {
  return;
}` },
  ],
};
