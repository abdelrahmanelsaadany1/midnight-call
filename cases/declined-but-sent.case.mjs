export default {
  id: 'declined-but-sent', title: 'Declined, but the money left', category: 'Banking', level: 'easy',
  site: 'Harbor Coin', symptom: 'People get a "declined" text, and then see that the money was sent anyway.',
  says: { who: 'Omar, support agent', text: 'The limit check must be switched off. Transfers over the daily limit go straight through.' },
  family: 'missing return', clue: 'declined and moved for one id', bugName: 'Missing return', goal: 'transfers handled right',
  meter: { label: 'Accounts over daily limit', max: 4 }, idLike: '\\b(TX[0-9]+|W[0-9]+)\\b',
  start: 43200000, lasts: 60000,
  tools: ['db.find(table, id)', 'db.update(table, id, change, onlyIf) returns 0 or 1', 'sms(account, text)'],
  files: {
    'limits.js': { fn: 'checkLimit', code: `async function checkLimit(id, account, amount) {
  const row = await db.find("accounts", account);
  const total = row.sentToday + amount;
  const ok = total <= row.limit;

  log.info(id + " limit check " + account + ": " + total +
    " of " + row.limit + (ok ? " is fine" : " is over limit"));
  return ok;
}` },
    'notify.js': { fn: 'notify', code: `async function notify(id, account, result) {
  const text = id + " " + result;
  await sms(account, text);
  log.info("text to " + account + ": " + text);
}` },
    'transfer.js': { fn: 'transfer', code: `async function transfer(id, from, to, amount) {
  const ok = await checkLimit(id, from, amount);

  if (!ok) {
    log.warn(id + " declined");
    await notify(id, from, "declined");
  }

  const a = await db.find("accounts", from);
  const b = await db.find("accounts", to);
  await db.update("accounts", from, {
    balance: a.balance - amount,
    sentToday: a.sentToday + amount,
  });
  const more = b.balance + amount;
  await db.update("accounts", to, { balance: more });
  log.info(id + " money moved: " + amount + ", " +
    from + " to " + to);

  await notify(id, from, "sent");
  return { ok: true };
}` },
  },
  variants: [
    { seed: 5, base: 20, num: 7300, limit: [100, 200, 150, 80, 120], moves: [[0, 1, 60], [1, 2, 50], [0, 3, 70], [2, 4, 30], [3, 0, 90], [1, 4, 100], [4, 2, 40]] },
    { seed: 19, base: 55, num: 2100, limit: [300, 90, 110, 400, 60], moves: [[1, 0, 95], [0, 2, 120], [2, 3, 70], [0, 4, 200], [4, 1, 45], [2, 0, 55], [3, 1, 80]] },
    { seed: 64, base: 81, num: 9600, limit: [70, 250, 180, 100, 210], moves: [[3, 4, 40], [0, 1, 25], [3, 2, 75], [4, 0, 210], [2, 1, 181], [0, 3, 45], [1, 2, 130]] },
  ],
  sim(kit, app) {
    const v = kit.variant, ids = v.limit.map((_, i) => 'W' + (v.base + i));
    const db = kit.db({ tables: { accounts: ids.map((id, i) => ({ id, balance: 500, sentToday: 0, limit: v.limit[i] })) } });
    const phone = kit.remote({ work: (a, ledger) => { ledger.push(a); return { ok: true }; } });
    const send = phone.for();
    const moves = v.moves.map(([f, t, amount], i) => ({ id: 'TX' + (v.num + i * 7), from: ids[f], to: ids[t], amount }));
    // What should happen, worked out from the requests alone.
    const right = () => { const used = {}, bal = Object.fromEntries(ids.map(id => [id, 500])); for (const m of moves) { m.should = (used[m.from] || 0) + m.amount <= v.limit[ids.indexOf(m.from)]; if (m.should) { used[m.from] = (used[m.from] || 0) + m.amount; bal[m.from] -= m.amount; bal[m.to] += m.amount; } } return { bal, used }; };
    const texts = m => phone.ledger.filter(s => s.text.startsWith(m.id + ' '));
    const clean = m => texts(m).length === 1 && texts(m)[0].account === m.from && texts(m)[0].text === m.id + (m.should ? ' sent' : ' declined');
    return {
      give: { db, sms: (account, text) => send({ account, text }) },
      meter: () => db.rows('accounts').filter(a => a.sentToday > a.limit).length,
      good: () => { right(); return [moves.filter(m => m.a?.value?.ok === m.should && clean(m)).length, moves.length]; },
      play() {
        moves.forEach((m, i) => { m.a = kit.visit(m.id, i * 1500, () => app.transfer(m.id, m.from, m.to, m.amount)); });
        kit.at(20000, () => { right(); for (const m of moves) if (!m.should && texts(m).some(s => s.text === m.id + ' declined') && m.a.value?.ok !== false) kit.say('ERROR', m.from + ' calls support: got "' + m.id + ' declined", but the money is gone'); });
      },
      check() {
        const want = right(), rows = db.rows('accounts');
        return [
          { kind: 'safe', name: 'No money moved on a declined transfer', bad: rows.filter(a => a.balance !== want.bal[a.id]).map(a => a.id + ' has ' + a.balance + ', it should have ' + want.bal[a.id]) },
          { kind: 'safe', name: 'Nobody went over the daily limit', bad: rows.filter(a => a.sentToday > a.limit).map(a => a.id + ' sent ' + a.sentToday + ', the limit is ' + a.limit) },
          { kind: 'works', name: 'Daily totals are counted', bad: rows.filter(a => a.sentToday !== (want.used[a.id] || 0)).map(a => a.id + ' has a wrong total for today') },
          { kind: 'works', name: 'Each transfer was answered truthfully', bad: moves.filter(m => m.a.value?.ok !== m.should).map(m => m.id + (m.should ? ' should have gone through' : ' should have been refused')) },
          { kind: 'works', name: 'One true text message per transfer', bad: moves.filter(m => !clean(m)).map(m => m.id + ' got ' + texts(m).length + ' messages, or a wrong one') },
        ];
      },
    };
  },
  hints: ['Take one declined transfer and search the log for its id.', 'The limit check gives an answer. Watch what happens right after a "no".', 'Writing a warning does not stop a function. Something has to leave it.'],
  explain: 'The transfer noticed it was over the limit, warned and sent the text, then simply carried on. Saying no in the log is not the same as stopping.',
  fix: { 'transfer.js': `async function transfer(id, from, to, amount) {
  const ok = await checkLimit(id, from, amount);

  if (!ok) {
    log.warn(id + " declined");
    await notify(id, from, "declined");
    return { ok: false };
  }

  const a = await db.find("accounts", from);
  const b = await db.find("accounts", to);
  await db.update("accounts", from, {
    balance: a.balance - amount,
    sentToday: a.sentToday + amount,
  });
  const more = b.balance + amount;
  await db.update("accounts", to, { balance: more });
  log.info(id + " money moved: " + amount + ", " +
    from + " to " + to);

  await notify(id, from, "sent");
  return { ok: true };
}` },
  alsoFixes: [
    { why: 'move the money only when allowed', 'transfer.js': `async function transfer(id, from, to, amount) {
  const ok = await checkLimit(id, from, amount);
  if (ok) {
    const a = await db.find("accounts", from);
    const b = await db.find("accounts", to);
    await db.update("accounts", from,
      { balance: a.balance - amount, sentToday: a.sentToday + amount });
    await db.update("accounts", to, { balance: b.balance + amount });
  }
  await notify(id, from, ok ? "sent" : "declined");
  return { ok };
}` },
    { why: 'return the refusal in one step', 'transfer.js': `async function transfer(id, from, to, amount) {
  if (!await checkLimit(id, from, amount)) {
    return notify(id, from, "declined").then(() => ({ ok: false }));
  }
  const a = await db.find("accounts", from);
  const b = await db.find("accounts", to);
  await db.update("accounts", from,
    { balance: a.balance - amount, sentToday: a.sentToday + amount });
  const more = b.balance + amount;
  await db.update("accounts", to, { balance: more });
  await notify(id, from, "sent");
  return { ok: true };
}` },
  ],
  fakes: [
    { why: 'return before telling the customer', 'transfer.js': `async function transfer(id, from, to, amount) {
  if (!await checkLimit(id, from, amount)) return { ok: false };
  const a = await db.find("accounts", from);
  const b = await db.find("accounts", to);
  await db.update("accounts", from,
    { balance: a.balance - amount, sentToday: a.sentToday + amount });
  const more = b.balance + amount;
  await db.update("accounts", to, { balance: more });
  await notify(id, from, "sent");
  return { ok: true };
}` },
    { why: 'stop sending the declined text', 'notify.js': `async function notify(id, account, result) {
  if (result === "declined") return;
  await sms(account, id + " " + result);
}` },
    { why: 'answer no, move it anyway', 'transfer.js': `async function transfer(id, from, to, amount) {
  const ok = await checkLimit(id, from, amount);
  const a = await db.find("accounts", from);
  const b = await db.find("accounts", to);
  await db.update("accounts", from,
    { balance: a.balance - amount, sentToday: a.sentToday + amount });
  const more = b.balance + amount;
  await db.update("accounts", to, { balance: more });
  await notify(id, from, ok ? "sent" : "declined");
  return { ok };
}` },
  ],
};
