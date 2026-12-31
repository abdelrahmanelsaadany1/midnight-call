export default {
  id: 'free-flight', title: 'The cheapest flight says no', category: 'Travel', level: 'medium',
  site: 'Wingfare', symptom: 'On some routes, pressing "Buy the cheapest" ends with "fare refused".',
  says: { who: 'Marta, support agent', text: 'People say the airline is full. But I checked, and it still has seats on those routes.' },
  family: 'missing value counts as zero', clue: 'chosen item has price null', bugName: 'Null compared as zero', goal: 'travellers booked at the best price',
  meter: { label: 'Refused bookings', max: 5 }, idLike: '\\bU[0-9]{2}\\b',
  start: 36000000, lasts: 60000,
  tools: ['airline.fares(route) returns [{ id, price }]', 'airline.book(fareId, user, price) returns { ok }', 'getFares(route) returns a list of fares', 'cheapest(fares) returns one fare'],
  files: {
    'buy.js': { fn: 'buy', code: `async function buy(user, route) {
  const fares = await getFares(user, route);
  const fare = await cheapest(fares);
  if (!fare) {
    log.warn(user + ": nothing to buy on " + route);
    return { ok: false };
  }

  const res = await airline.book(fare.id, user, fare.price);
  if (!res.ok) {
    log.error(user + ": fare refused, " + fare.id);
    return { ok: false };
  }

  log.info(user + ": booked " + fare.id + " for " + fare.price);
  return { ok: true, fare: fare.id, price: fare.price };
}` },
    'cheapest.js': { fn: 'cheapest', code: `function cheapest(fares) {
  let best = fares[0];

  for (const fare of fares) {
    if (fare.price < best.price) best = fare;
  }

  log.info("picked " + best.id + ", fares: " + fares.length);
  return best;
}` },
    'feed.js': { fn: 'getFares', code: `async function getFares(user, route) {
  const fares = await airline.fares(route);
  const list = fares.map(f => f.id + "=" + f.price).join(", ");
  log.info(user + " " + route + " feed: " + list);
  return fares;
}` },
  },
  variants: [
    { seed: 11, routes: ['OSL-NAP', 'BER-FAO', 'LYS-ATH', 'DUB-SPU'], prices: [[94, 71, 120], [130, null, 88, 102], [null, 66, 59], [145, 99, null]], order: [0, 1, 0, 2, 3, 2, 1, 0], base: 20 },
    { seed: 23, routes: ['RIX-BCN', 'VIE-OPO', 'CPH-SPL'], prices: [[null, 140, 115], [77, 83, 64], [210, 188, null, 176]], order: [1, 0, 2, 1, 0, 2, 1], base: 41 },
    { seed: 90, routes: ['GVA-HER', 'WAW-ALC', 'BUD-MLA', 'PRG-TFS'], prices: [[55, 49], [160, null, 171, 139], [83, 91, null, 90], [null, 205, 199]], order: [2, 0, 3, 1, 1, 0, 2, 3, 0], base: 63 },
  ],
  sim(kit, app) {
    const { routes, prices, order, base } = kit.variant;
    const table = {}; routes.forEach((r, i) => table[r] = prices[i].map((price, j) => ({ id: 'F' + (i + 1) + (j + 1), price })));
    const all = Object.values(table).flat();
    const search = kit.remote({ work: a => table[a.route] });
    const seller = kit.remote({ work: (a, ledger) => {
      const fare = all.find(f => f.id === a.id);
      if (!fare || fare.price === null || a.price !== fare.price) return { ok: false };
      ledger.push(a); return { ok: true };
    } });
    const airline = { for: () => { const s = search.for(), b = seller.for(); return { fares: route => s({ route }), book: (id, user, price) => b({ id, user, price }) }; } };
    const list = order.map((r, i) => ({ user: 'U' + (base + i), route: routes[r] }));
    const low = route => Math.min(...table[route].filter(f => f.price !== null).map(f => f.price));
    const fine = v => { const p = seller.ledger.filter(x => x.user === v.user); return p.length === 1 && p[0].price === low(v.route) && v.a.value?.ok === true; };
    return {
      give: { airline }, meter: () => list.filter(v => v.a?.value?.ok === false).length,
      good: () => [list.filter(fine).length, list.length],
      play() { list.forEach((v, i) => { v.a = kit.visit(v.user, i * 1000, () => app.buy(v.user, v.route)); }); },
      check() {
        return [
          { kind: 'works', name: 'Every traveller got a seat', bad: list.filter(v => !seller.ledger.some(x => x.user === v.user)).map(v => v.user + ' has no booking on ' + v.route) },
          { kind: 'works', name: 'It was the cheapest fare on sale', bad: list.filter(v => seller.ledger.some(x => x.user === v.user && x.price !== low(v.route))).map(v => v.user + ' did not get the cheapest fare') },
          { kind: 'safe', name: 'One booking per traveller', bad: list.filter(v => seller.ledger.filter(x => x.user === v.user).length > 1).map(v => v.user + ' was booked twice') },
          { kind: 'works', name: 'The answer matches the booking', bad: list.filter(v => { const x = seller.ledger.find(x => x.user === v.user); return x && !(v.a.value?.ok === true && v.a.value.price === x.price); }).map(v => v.user + ' was told something else') },
        ];
      },
    };
  },
  hints: ['Take one refused fare and find its line in the feed.', 'What price did the refused fares have? How does the picker compare it with a number?', 'In a comparison, null behaves like 0. So a fare with no price looks like the cheapest one.'],
  explain: 'The airline sends price null when a fare is not on sale. JavaScript treats null as 0 in a comparison, so it wins as cheapest. Leave fares without a price out before choosing.',
  fix: { 'cheapest.js': `function cheapest(fares) {
  const onSale = fares.filter(f => f.price !== null);
  let best = onSale[0];

  for (const fare of onSale) {
    if (fare.price < best.price) best = fare;
  }

  log.info("picked " + best?.id + ", fares: " + fares.length);
  return best;
}` },
  alsoFixes: [
    { why: 'drop them in the feed', 'feed.js': `async function getFares(user, route) {
  const fares = await airline.fares(route);
  const list = fares.map(f => f.id + "=" + f.price).join(", ");
  log.info(user + " " + route + " feed: " + list);
  return fares.filter(f => typeof f.price === "number");
}` },
    { why: 'missing price is very high', 'cheapest.js': `function cheapest(fares) {
  const cost = f => f.price ?? Infinity;
  return [...fares].sort((a, b) => cost(a) - cost(b))[0];
}` },
  ],
  fakes: [
    { why: 'only choose a good start', 'cheapest.js': `function cheapest(fares) {
  let best = fares.find(f => f.price);
  for (const fare of fares) {
    if (fare.price < best.price) best = fare;
  }
  return best;
}` },
    { why: 'use zero for missing', 'cheapest.js': `function cheapest(fares) {
  let best = fares[0];
  for (const fare of fares) {
    if ((fare.price || 0) < (best.price || 0)) best = fare;
  }
  return best;
}` },
    { why: 'take the first priced fare', 'cheapest.js': `function cheapest(fares) {
  return fares.find(f => f.price !== null);
}` },
  ],
};
