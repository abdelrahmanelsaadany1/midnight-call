export default {
  id: 'missing-line', title: 'The missing statement line', category: 'Banking', level: 'medium',
  site: 'Fernbank', symptom: 'Some card payments never show up on the monthly statement.',
  says: { who: 'Priya, bookkeeper', text: 'The money left the account, but I cannot find the line. I think the adding up is broken.' },
  family: 'paging', clue: 'lost row shares a time with a page end', bugName: 'Unstable page cursor', goal: 'statements complete',
  meter: { label: 'Statements not adding up', max: 3 }, idLike: '\\b(p-[0-9]+|AC-[0-9]+)\\b',
  start: 36000000, lasts: 60000,
  tools: ['db.find(table, id)', 'db.all(table, where) gives rows in no special order'],
  files: {
    'pages.js': { fn: 'page', code: `async function page(account, after) {
  const rows = await db.all("payments", { account });
  rows.sort((a, b) => a.time.localeCompare(b.time));

  const part = rows.filter(r => r.time > after).slice(0, 4);
  const next = part.length ? part[part.length - 1].time : "";

  const seen = part.map(r => r.id + " " + r.time).join(", ");
  log.info(account + " page after [" + after + "]: " + seen);
  return { part, next };
}` },
    'statement.js': { fn: 'statement', code: `async function statement(account) {
  const lines = [];
  let after = "";

  while (true) {
    const { part, next } = await page(account, after);
    if (!part.length) break;
    lines.push(...part);
    after = next;
  }

  const total = await totals(account, lines);
  const count = lines.length;
  log.info(account + " statement has " + count + " lines");
  return { ids: lines.map(l => l.id), total };
}` },
    'totals.js': { fn: 'totals', code: `async function totals(account, lines) {
  const row = await db.find("accounts", account);
  const sum = lines.reduce((s, l) => s + l.amount, 0);

  if (sum !== row.spent) {
    log.error(account + " statement does not match balance: " +
      "lines add to " + sum + ", account spent " + row.spent);
  }
  return sum;
}` },
  },
  // Each list holds the minute after nine of every payment on one account.
  variants: [
    { seed: 4, base: 100, acc: 71, times: [[2, 5, 9, 14, 14, 20, 23, 28, 33], [1, 4, 4, 8, 11, 15, 19, 22, 26], [3, 6, 10, 12, 16, 21, 27, 31, 31, 36]] },
    { seed: 23, base: 500, acc: 32, times: [[1, 6, 8, 11, 17, 17, 24, 29, 30], [2, 5, 7, 13, 13, 18, 25, 32, 35, 38], [3, 9, 9, 12, 16, 22, 26, 34]] },
    { seed: 71, base: 800, acc: 54, times: [[4, 7, 15, 19, 21, 27, 33, 40, 40], [2, 3, 10, 10, 14, 23, 28, 37], [1, 8, 12, 18, 18, 25, 30, 36, 39]] },
  ],
  sim(kit, app) {
    const v = kit.variant, ids = v.times.map((_, i) => 'AC-' + (v.acc + i * 5));
    const all = v.times.flatMap((list, a) => list.map((min, i) => ({ account: ids[a], min, amount: 3 + (min * 7 + i * 5 + a) % 40 })));
    all.sort((a, b) => a.min - b.min);
    const pays = all.map((p, i) => ({ id: 'p-' + (v.base + i), account: p.account, time: '09:' + String(p.min).padStart(2, '0'), amount: p.amount }));
    const spent = id => pays.filter(p => p.account === id).reduce((s, p) => s + p.amount, 0);
    const db = kit.db({ tables: { accounts: ids.map(id => ({ id, spent: spent(id) })), payments: pays } });
    const asks = [];
    const complete = s => !!s.a.value && s.a.value.total === spent(s.id) && [...s.a.value.ids].sort().join() === pays.filter(p => p.account === s.id).map(p => p.id).sort().join();
    return {
      give: { db },
      meter: () => asks.filter(s => s.a.end !== null && !complete(s)).length,
      good: () => [asks.filter(complete).length, ids.length],
      play() {
        pays.forEach((p, i) => kit.at(i * 100, () => kit.say('INFO', p.id + ' card payment ' + p.amount + ' on ' + p.account + ' at ' + p.time)));
        ids.forEach((id, i) => asks.push({ id, a: kit.visit('statement ' + id, 5000 + i * 1000, () => app.statement(id)) }));
        kit.at(20000, () => { for (const s of asks) if (s.a.value && !complete(s)) kit.say('ERROR', 'owner of ' + s.id + ': my statement does not show all I paid'); });
      },
      check() {
        const rows = db.rows('payments'), time = id => pays.find(p => p.id === id)?.time || '';
        const got = s => s.a.value?.ids || [];
        const mine = s => pays.filter(p => p.account === s.id);
        return [
          { kind: 'works', name: 'Every payment is on its statement', bad: asks.flatMap(s => mine(s).filter(p => !got(s).includes(p.id)).map(p => p.id + ' is missing for ' + s.id)) },
          { kind: 'safe', name: 'No payment is shown twice', bad: asks.filter(s => new Set(got(s)).size !== got(s).length).map(s => s.id + ' shows a payment twice') },
          { kind: 'works', name: 'Lines are in time order', bad: asks.filter(s => got(s).some((id, i) => i && time(id) < time(got(s)[i - 1]))).map(s => s.id + ' is out of order') },
          { kind: 'works', name: 'Each total is right', bad: asks.filter(s => s.a.value?.total !== spent(s.id)).map(s => 'the total of ' + s.id + ' is wrong') },
          { kind: 'safe', name: 'No stored payment was changed', bad: JSON.stringify(rows) === JSON.stringify(pays) ? [] : ['the stored payments are different now'] },
        ];
      },
    };
  },
  hints: ['Find a payment that the site recorded but no page lists.', 'Compare its time with the last line of the page before.', 'The next page starts strictly after a time. Two payments can share a time.'],
  explain: 'Each page remembered only the time of its last line. A second payment at that same minute was neither on that page nor after it, so it fell between the pages.',
  fix: { 'pages.js': `async function page(account, after) {
  const rows = await db.all("payments", { account });
  rows.sort((a, b) => a.time.localeCompare(b.time));

  const start = rows.findIndex(r => r.id === after) + 1;
  const part = rows.slice(start, start + 4);
  const next = part.length ? part[part.length - 1].id : "";

  const seen = part.map(r => r.id + " " + r.time).join(", ");
  log.info(account + " page after [" + after + "]: " + seen);
  return { part, next };
}` },
  alsoFixes: [
    { why: 'marker made of time and id', 'pages.js': `async function page(account, after) {
  const key = r => r.time + " " + r.id;
  const rows = await db.all("payments", { account });
  rows.sort((a, b) => key(a).localeCompare(key(b)));
  const part = rows.filter(r => key(r) > after).slice(0, 4);
  const next = part.length ? key(part[part.length - 1]) : "";
  return { part, next };
}` },
    { why: 'count the lines already read', 'pages.js': `async function page(account, after) {
  const rows = await db.all("payments", { account });
  rows.sort((a, b) => a.time.localeCompare(b.time));
  const start = Number(after || 0);
  const part = rows.slice(start, start + 4);
  return { part, next: start + part.length };
}` },
    { why: 'read everything at once', 'statement.js': `async function statement(account) {
  const lines = await db.all("payments", { account });
  lines.sort((a, b) => a.time.localeCompare(b.time));
  const total = await totals(account, lines);
  return { ids: lines.map(l => l.id), total };
}` },
  ],
  fakes: [
    { why: 'include the marker time again', 'pages.js': `async function page(account, after) {
  const rows = await db.all("payments", { account });
  rows.sort((a, b) => a.time.localeCompare(b.time));
  const part = rows.filter(r => r.time >= after).slice(0, 4);
  const next = part.length ? part[part.length - 1].time : "";
  return { part: part.length > 1 ? part : [], next };
}` },
    { why: 'bigger pages', 'pages.js': `async function page(account, after) {
  const rows = await db.all("payments", { account });
  rows.sort((a, b) => a.time.localeCompare(b.time));
  const part = rows.filter(r => r.time > after).slice(0, 8);
  const next = part.length ? part[part.length - 1].time : "";
  return { part, next };
}` },
    { why: 'take the total from the account', 'totals.js': `async function totals(account, lines) {
  const row = await db.find("accounts", account);
  return row.spent;
}` },
  ],
};
