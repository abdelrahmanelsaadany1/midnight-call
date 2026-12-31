export default {
  id: 'half-a-transfer', title: 'Half a transfer', category: 'Banking', level: 'medium',
  site: 'Tidewell Pay', symptom: 'Some money sent to other banks leaves one account and never arrives anywhere.',
  says: { who: 'Lina, branch manager', text: 'The other bank refuses some accounts. It must be keeping the money. Please chase them.' },
  family: 'no undo after partial failure', clue: 'a debit with no credit or return', bugName: 'Missing compensation', goal: 'transfers settled',
  meter: { label: 'Coins nobody has', max: 200 }, idLike: '\\bP-[0-9]+\\b',
  start: 50400000, lasts: 60000,
  tools: ['db.find(table, id)', 'db.update(table, id, change, onlyIf) returns 0 or 1', 'otherBank(id, account, amount) throws if refused', 'sms(account, text)'],
  files: {
    'credit.js': { fn: 'credit', code: `async function credit(id, from, to, amount) {
  try {
    await otherBank(id, to, amount);
  } catch (e) {
    log.error(id + " credit of " + amount + " to " + to +
      " refused: " + e.message);
    return false;
  }

  log.info(id + " credited " + amount + " to " + to);
  return true;
}` },
    'notify.js': { fn: 'notify', code: `async function notify(id, account, done) {
  const text = id + (done ? " sent" : " failed");
  await sms(account, text);
  log.info("text to " + account + ": " + text);
}` },
    'transfer.js': { fn: 'transfer', code: `async function transfer(id, from, to, amount) {
  const row = await db.find("accounts", from);

  if (row.balance < amount) {
    log.warn(id + " refused, " + from + " has " + row.balance);
    await notify(id, from, false);
    return { ok: false };
  }

  const left = row.balance - amount;
  await db.update("accounts", from, { balance: left });
  log.info(id + " debited " + amount + " from " + from);

  const done = await credit(id, from, to, amount);
  await notify(id, from, done);
  return { ok: done };
}` },
  },
  variants: [
    { seed: 9, base: 500, num: 610, open: [200, 150, 90, 300], shut: ['KV-31'], moves: [[0, 'KV-12', 40], [1, 'KV-31', 25], [2, 'KV-44', 30], [3, 'KV-31', 60], [0, 'KV-57', 500], [1, 'KV-12', 45], [2, 'KV-44', 20]] },
    { seed: 27, base: 830, num: 240, open: [100, 260, 310, 75], shut: ['MR-08', 'MR-62'], moves: [[2, 'MR-08', 85], [0, 'MR-19', 35], [1, 'MR-62', 70], [3, 'MR-40', 200], [1, 'MR-19', 55], [0, 'MR-08', 15], [3, 'MR-40', 30]] },
    { seed: 53, base: 140, num: 900, open: [400, 80, 120, 220], shut: ['ZD-73'], moves: [[1, 'ZD-20', 50], [3, 'ZD-73', 110], [0, 'ZD-91', 75], [2, 'ZD-73', 33], [1, 'ZD-20', 90], [0, 'ZD-73', 12], [2, 'ZD-91', 48]] },
  ],
  sim(kit, app) {
    const v = kit.variant, ids = v.open.map((_, i) => 'T' + (v.base + i * 4));
    const db = kit.db({ tables: { accounts: ids.map((id, i) => ({ id, balance: v.open[i] })) } });
    const bank = kit.remote({ ms: [80, 140], plan: a => v.shut.includes(a.account) ? { fail: 'account frozen' } : {}, work: (a, ledger) => { ledger.push(a); return { ok: true }; } });
    const phone = kit.remote({ work: (a, ledger) => { ledger.push(a); return { ok: true }; } });
    const pay = bank.for(), send = phone.for();
    const moves = v.moves.map(([f, to, amount], i) => ({ id: 'P-' + (v.num + i * 3), from: ids[f], to, amount }));
    const total = v.open.reduce((a, b) => a + b, 0);
    const gone = () => total - db.rows('accounts').reduce((s, a) => s + a.balance, 0) - bank.ledger.reduce((s, c) => s + c.amount, 0);
    // What should happen, worked out from the requests alone.
    const right = () => { const bal = Object.fromEntries(ids.map((id, i) => [id, v.open[i]])); for (const m of moves) { m.should = bal[m.from] >= m.amount && !v.shut.includes(m.to); if (m.should) bal[m.from] -= m.amount; } return bal; };
    const arrived = m => bank.ledger.filter(c => c.id === m.id);
    const texts = m => phone.ledger.filter(s => s.text.startsWith(m.id + ' '));
    const clean = m => texts(m).length === 1 && texts(m)[0].account === m.from && texts(m)[0].text === m.id + (m.should ? ' sent' : ' failed');
    return {
      give: { db, otherBank: (id, account, amount) => pay({ id, account, amount }), sms: (account, text) => send({ account, text }) },
      meter: gone,
      good: () => { const bal = right(); return [moves.filter(m => m.a?.value?.ok === m.should && clean(m) && db.rows('accounts').find(a => a.id === m.from).balance === bal[m.from]).length, moves.length]; },
      play() {
        moves.forEach((m, i) => { m.a = kit.visit(m.id, i * 1500, () => app.transfer(m.id, m.from, m.to, m.amount)); });
        kit.at(20000, () => { right(); for (const m of moves) if (v.shut.includes(m.to) && m.a.value?.ok === false && gone() > 0) kit.say('ERROR', m.from + ' complains: ' + m.id + ' says failed, but ' + m.amount + ' is missing'); });
      },
      check() {
        const bal = right(), rows = db.rows('accounts');
        return [
          { kind: 'safe', name: 'Every balance is right', bad: rows.filter(a => a.balance !== bal[a.id]).map(a => a.id + ' has ' + a.balance + ', it should have ' + bal[a.id]) },
          { kind: 'works', name: 'Good transfers arrived once', bad: moves.filter(m => m.should && !(arrived(m).length === 1 && arrived(m)[0].amount === m.amount && arrived(m)[0].account === m.to)).map(m => m.id + ' did not arrive once') },
          { kind: 'safe', name: 'No money arrived by mistake', bad: moves.filter(m => !m.should && arrived(m).length).map(m => m.id + ' was delivered') },
          { kind: 'works', name: 'Each transfer was answered truthfully', bad: moves.filter(m => m.a.value?.ok !== m.should).map(m => m.id + (m.should ? ' should have gone through' : ' should have failed')) },
          { kind: 'works', name: 'One true text message per transfer', bad: moves.filter(m => !clean(m)).map(m => m.id + ' got ' + texts(m).length + ' messages, or a wrong one') },
        ];
      },
    };
  },
  hints: ['Follow one transfer the bank refused, from its first line to its last.', 'Money is taken before anyone knows if the other bank will accept it.', 'If the second half fails, the first half has to be taken back.'],
  explain: 'The money was taken first and the other bank said no afterwards. Nothing gave it back, so it was in no account at all.',
  fix: { 'transfer.js': `async function transfer(id, from, to, amount) {
  const row = await db.find("accounts", from);

  if (row.balance < amount) {
    log.warn(id + " refused, " + from + " has " + row.balance);
    await notify(id, from, false);
    return { ok: false };
  }

  const left = row.balance - amount;
  await db.update("accounts", from, { balance: left });
  log.info(id + " debited " + amount + " from " + from);

  const done = await credit(id, from, to, amount);
  if (!done) {
    const now = await db.find("accounts", from);
    const balance = now.balance + amount;
    await db.update("accounts", from, { balance });
  }
  await notify(id, from, done);
  return { ok: done };
}` },
  alsoFixes: [
    { why: 'give it back where the refusal is caught', 'credit.js': `async function credit(id, from, to, amount) {
  try {
    await otherBank(id, to, amount);
    return true;
  } catch (e) {
    log.error(id + " refused: " + e.message);
    const row = await db.find("accounts", from);
    await db.update("accounts", from, { balance: row.balance + amount });
    return false;
  }
}` },
    { why: 'restore the old balance', 'transfer.js': `async function transfer(id, from, to, amount) {
  const row = await db.find("accounts", from);
  if (row.balance < amount) {
    await notify(id, from, false);
    return { ok: false };
  }
  await db.update("accounts", from, { balance: row.balance - amount });
  let done = false;
  try {
    done = await credit(id, from, to, amount);
  } finally {
    if (!done) await db.update("accounts", from, { balance: row.balance });
  }
  await notify(id, from, done);
  return { ok: done };
}` },
  ],
  fakes: [
    { why: 'try the other bank again', 'credit.js': `async function credit(id, from, to, amount) {
  for (let i = 0; i < 3; i++) {
    try {
      await otherBank(id, to, amount);
      return true;
    } catch (e) {
      log.warn(id + " try " + i + ": " + e.message);
    }
  }
  return false;
}` },
    { why: 'say it was sent anyway', 'credit.js': `async function credit(id, from, to, amount) {
  try {
    await otherBank(id, to, amount);
  } catch (e) {
    log.info(id + " will be handled later");
  }
  return true;
}` },
    { why: 'hide the refusal', 'notify.js': `async function notify(id, account, done) {
  await sms(account, id + " sent");
}` },
  ],
};
