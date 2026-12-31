export default {
  id: 'refund-lost-cent', title: 'The refund that would not go', category: 'Shops', level: 'medium',
  site: 'Saffron Gift Club', symptom: 'Friends share the price of a gift, and some of their refunds are refused.',
  says: { who: 'Karim, accounts', text: 'The books refuse good refunds. Maybe the balance check is too fussy about a single cent.' },
  family: 'rounding remainder lost', clue: 'parts add up to less', bugName: 'Lost rounding remainder', goal: 'refunds paid in full',
  meter: { label: 'Refunds refused', max: 6 }, idLike: '\\bR[0-9]{3}\\b',
  tools: ['db.find(table, id)', 'db.insert(table, row)', 'payOut(name, cents)', 'Math.floor(n), Math.round(n), %'],
  files: {
    'ledger.js': { fn: 'record', code: `async function record(id, cents, parts) {
  let sum = 0;
  for (const part of parts) sum += part.cents;

  if (sum !== cents) {
    log.error(id + " unbalanced, " + sum + " of " + cents);
    return false;
  }

  await db.insert("ledger", { id, parts });
  return true;
}` },
    'refund.js': { fn: 'refund', code: `async function refund(id) {
  const gift = await db.find("gifts", id);
  const parts = split(id, gift.cents, gift.friends);

  const ok = await record(id, gift.cents, parts);
  if (!ok) return { ok: false };

  for (const part of parts) await payOut(part.name, part.cents);
  log.info(id + " refunded to " + parts.length + " friends");
  return { ok: true };
}` },
    'split.js': { fn: 'split', code: `function split(id, cents, friends) {
  const share = Math.floor(cents / friends.length);
  log.info(id + " " + cents + " cents by " + friends.length);
  log.info(id + " each friend gets " + share);
  return friends.map(name => ({ name, cents: share }));
}` },
  },
  variants: [{ seed: 5, base: 401, shift: 0, k: 1 }, { seed: 33, base: 610, shift: 3, k: 2 }, { seed: 71, base: 830, shift: 6, k: 3 }],
  sim(kit, app) {
    const { base, shift, k } = kit.variant;
    const names = ['Mona', 'Sami', 'Dina', 'Yara', 'Fadi', 'Noor', 'Hadi', 'Rana'];
    // [cents, number of friends]
    const kinds = [[3000, 3], [2000, 4], [1000, 3], [4500, 2], [2500, 4], [1000, 6], [999, 3], [5000, 7], [1800, 5], [2000, 3]];
    const gifts = kinds.map((_, i) => {
      const [cents, n] = kinds[(i + shift) % kinds.length], id = 'R' + (base + i);
      // Adding a multiple of n changes the amount and keeps the remainder.
      const scaled = cents + (k - 1) * n * 100;
      return { id, cents: scaled, friends: Array.from({ length: n }, (_, j) => names[j] + '-' + id) };
    });
    const db = kit.db({ tables: { gifts, ledger: [] } });
    const bank = kit.remote({ work: (a, ledger) => { ledger.push(a); return { ok: true }; } });
    const payOut = { for: () => { const call = bank.for(); return (name, cents) => call({ name, cents }); } };
    const seen = new Map();
    const got = (g, name) => bank.ledger.filter(p => p.name === name).reduce((s, p) => s + p.cents, 0);
    const total = g => g.friends.reduce((s, f) => s + got(g, f), 0);
    const fair = g => g.friends.every(f => {
      const low = Math.floor(g.cents / g.friends.length), paid = got(g, f);
      return Number.isInteger(paid) && paid >= low && paid <= low + g.cents % g.friends.length;
    });
    return {
      give: { db, payOut },
      meter: () => [...seen.values()].filter(a => a.value?.ok === false).length,
      good: () => [gifts.filter(g => total(g) === g.cents && fair(g)).length, gifts.length],
      play() {
        gifts.forEach((g, i) => {
          seen.set(g.id, kit.visit(g.id, i * 2000, () => app.refund(g.id)));
          kit.at(i * 2000 + 1500, () => {
            if (total(g) === 0) kit.say('ERROR', g.id + ': ' + g.friends.length + ' friends are still waiting for ' + g.cents + ' cents');
          });
        });
      },
      check() {
        const rows = db.rows('ledger'), sum = parts => (parts || []).reduce((s, p) => s + p.cents, 0);
        return [
          { kind: 'works', name: 'Every gift was refunded', bad: gifts.filter(g => seen.get(g.id).value?.ok !== true || !total(g)).map(g => g.id + ' was not refunded') },
          { kind: 'safe', name: 'Not one cent lost or invented', bad: gifts.filter(g => total(g) && total(g) !== g.cents).map(g => g.id + ' paid back ' + total(g) + ' cents of ' + g.cents) },
          { kind: 'safe', name: 'The friends got fair shares', bad: gifts.filter(g => total(g) && !fair(g)).map(g => g.id + ' was shared unfairly') },
          { kind: 'works', name: 'The books match the money', bad: gifts.filter(g => !rows.some(r => r.id === g.id && sum(r.parts) === g.cents)).map(g => g.id + ' has no balanced entry') },
        ];
      },
    };
  },
  hints: [
    'Compare a refused refund with one that went through. Look at the two numbers: the price and the friends.',
    'Multiply "each friend gets" by the number of friends. Where did the rest go?',
    'Whole cents do not always divide evenly. The % operator gives what is left over, and someone must receive it.',
  ],
  explain: 'Every share was rounded down and the leftover cents went to nobody, so the parts no longer added up. Handing the leftover to some friends makes the sum exact.',
  fix: { 'split.js': `function split(id, cents, friends) {
  const share = Math.floor(cents / friends.length);
  const rest = cents % friends.length;
  log.info(id + " " + cents + " cents by " + friends.length);
  log.info(id + " each friend gets " + share + " or one more");
  return friends.map((name, i) => ({ name, cents: share + (i < rest ? 1 : 0) }));
}` },
  alsoFixes: [
    { why: 'first friend takes the rest', 'split.js': `function split(id, cents, friends) {
  const share = Math.floor(cents / friends.length);
  const parts = friends.map(name => ({ name, cents: share }));
  parts[0].cents += cents - share * friends.length;
  return parts;
}` },
    { why: 'share what is left each time', 'split.js': `function split(id, cents, friends) {
  let left = cents;
  return friends.map((name, i) => {
    const part = Math.floor(left / (friends.length - i));
    left -= part;
    return { name, cents: part };
  });
}` },
    { why: 'top up in the refund', 'refund.js': `async function refund(id) {
  const gift = await db.find("gifts", id);
  const parts = split(id, gift.cents, gift.friends);
  parts[0].cents += gift.cents - parts.reduce((s, p) => s + p.cents, 0);
  const ok = await record(id, gift.cents, parts);
  if (!ok) return { ok: false };
  for (const part of parts) await payOut(part.name, part.cents);
  return { ok: true };
}` },
  ],
  fakes: [
    { why: 'let small gaps pass', 'ledger.js': `async function record(id, cents, parts) {
  let sum = 0;
  for (const part of parts) sum += part.cents;
  if (Math.abs(sum - cents) > 10) return false;
  await db.insert("ledger", { id, parts });
  return true;
}` },
    { why: 'round to nearest', 'split.js': `function split(id, cents, friends) {
  const share = Math.round(cents / friends.length);
  return friends.map(name => ({ name, cents: share }));
}` },
    { why: 'give fractions of a cent', 'split.js': `function split(id, cents, friends) {
  return friends.map(name => ({ name, cents: cents / friends.length }));
}` },
  ],
};
