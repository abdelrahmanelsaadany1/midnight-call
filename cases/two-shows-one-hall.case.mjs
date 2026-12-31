export default {
  id: 'two-shows-one-hall', title: 'Sold Friday, gone Saturday', category: 'Tickets', level: 'hard',
  site: 'Marlow Street Theatre', symptom: 'A seat bought for one show cannot be bought for another show.',
  says: { who: 'Daniel, usher', text: 'The Saturday hall had empty chairs all evening, but the website kept telling people those seats were sold.' },
  family: 'one object shared by all', clue: 'a count drops with no sale', bugName: 'Shared reference', goal: 'answers and door boards correct',
  meter: { label: 'Buyers turned away', max: 5 }, idLike: 'T-[0-9]+',
  start: 61200000, lasts: 60000,
  tools: ['db.all(table, where)', 'db.insert(table, row)', 'card({ who, amount })'],
  files: {
    'door.js': { fn: 'board', code: `function board(show) {
  const free = seatMap(show).free.length;
  log.info("door board " + show + ", free seats: " + free);
  return free;
}` },
    'seatmap.js': { fn: 'seatMap', code: `const maps = new Map();
const row = "S1 S2 S3 S4 S5 S6 S7 S8 S9 S10 S11 S12";
const hall = row.split(" ");

function seatMap(show) {
  if (!maps.has(show)) {
    maps.set(show, { show, free: hall });
    log.info(show + " seat map opened, seats: " + hall.length);
  }
  return maps.get(show);
}` },
    'sell.js': { fn: 'sell', code: `async function sell(order) {
  const { id, show, seat } = order;
  const map = seatMap(show);
  const at = map.free.indexOf(seat);

  if (at < 0) {
    log.error(id + " no: " + seat + " is sold, " + show);
    return { ok: false };
  }

  map.free.splice(at, 1);
  const left = ", free left: " + map.free.length;
  log.info(id + " takes " + seat + " for " + show + left);
  await card({ who: id, amount: 15 });
  await db.insert("tickets", { id, show, seat });
  return { ok: true };
}` },
  },
  variants: [
    { seed: 5, shows: ['Friday', 'Saturday', 'Sunday'], seats: [4, 7, 9, 2], first: 610 },
    { seed: 31, shows: ['Saturday', 'Sunday', 'Friday'], seats: [11, 3, 6, 8], first: 245 },
    { seed: 67, shows: ['Sunday', 'Friday', 'Saturday'], seats: [1, 10, 5, 12], first: 830 },
  ],
  sim(kit, app) {
    const v = kit.variant, [one, two, three] = v.shows, [a, b, c, d] = v.seats.map(n => 'S' + n);
    const db = kit.db({ tables: { tickets: [] } });
    const card = kit.remote({ work: (x, ledger) => { ledger.push(x); return { ok: true }; } });
    // Each step is a door board (one show) or a purchase (show, seat).
    const plan = [[one], [two], [one, a], [two], [two, b], [two, a], [one, c], [one, a], [two], [three], [three, d], [three, a], [two, c], [one], [two], [three]];
    const taken = {}, steps = [];
    let n = 0;
    for (const [show, seat] of plan) {
      const sold = taken[show] ||= new Set();
      if (!seat) { steps.push({ show, want: 12 - sold.size }); continue; }
      steps.push({ id: 'T-' + (v.first + 7 * n++), show, seat, want: !sold.has(seat) });
      sold.add(seat);
    }
    const buys = steps.filter(s => s.id), boards = steps.filter(s => !s.id);
    const rows = () => db.rows('tickets');
    const right = s => {
      const paid = card.ledger.filter(p => p.who === s.id).length, row = rows().some(r => r.id === s.id && r.show === s.show && r.seat === s.seat);
      return s.a.value?.ok === s.want && row === s.want && paid === (s.want ? 1 : 0);
    };
    return {
      give: { db, card },
      meter: () => buys.filter(s => s.a?.value?.ok === false).length,
      good: () => [buys.filter(right).length + boards.filter(s => s.a.value === s.want).length, steps.length],
      play() {
        steps.forEach((s, i) => {
          s.a = s.id
            ? kit.visit(s.id, i * 1500, () => app.sell({ id: s.id, show: s.show, seat: s.seat }))
            : kit.visit('door ' + s.show, i * 1500, () => app.board(s.show));
        });
      },
      check() {
        const all = rows();
        return [
          { kind: 'works', name: 'Every free seat could be bought', bad: buys.filter(s => s.want && !right(s)).map(s => s.id + ' could not get ' + s.seat + ' for ' + s.show) },
          { kind: 'safe', name: 'No seat was sold twice for a show', bad: all.filter((r, i) => all.some((o, j) => j < i && o.show === r.show && o.seat === r.seat)).map(r => r.seat + ' was sold twice for ' + r.show) },
          { kind: 'works', name: 'Second buyers were told no', bad: buys.filter(s => !s.want && !right(s)).map(s => s.id + ' did not get a clear no for ' + s.seat) },
          { kind: 'works', name: 'The door boards showed the free seats', bad: boards.filter(s => s.a.value !== s.want).map(s => s.show + ' has ' + s.want + ' free, the board said ' + s.a.value) },
        ];
      },
    };
  },
  hints: ['Follow the door board for one show. Did its number change without a sale for that show?', 'Look at what each seat map gets as its free list when it is opened.', 'Giving an array to a new object does not copy it. Every holder sees the same array.'],
  explain: 'Every show got the very same list of seats. Removing a seat for one show removed it for all of them. Each show needs its own copy.',
  fix: { 'seatmap.js': `const maps = new Map();
const row = "S1 S2 S3 S4 S5 S6 S7 S8 S9 S10 S11 S12";
const hall = row.split(" ");

function seatMap(show) {
  if (!maps.has(show)) {
    maps.set(show, { show, free: [...hall] });
    log.info(show + " seat map opened, seats: " + hall.length);
  }
  return maps.get(show);
}` },
  alsoFixes: [
    { why: 'build the list for each show', 'seatmap.js': `const maps = new Map();
function seatMap(show) {
  if (!maps.has(show)) {
    const free = [];
    for (let i = 1; i <= 12; i++) free.push("S" + i);
    maps.set(show, { show, free });
  }
  return maps.get(show);
}` },
    { why: 'never change the list, replace it', 'sell.js': `async function sell(order) {
  const { id, show, seat } = order;
  const map = seatMap(show);
  if (!map.free.includes(seat)) return { ok: false };
  map.free = map.free.filter(s => s !== seat);
  await card({ who: id, amount: 15 });
  await db.insert("tickets", { id, show, seat });
  return { ok: true };
}` },
  ],
  fakes: [
    { why: 'forget every map', 'seatmap.js': `function seatMap(show) {
  const free = Array.from({ length: 12 }, (_, i) => "S" + (i + 1));
  return { show, free };
}` },
    { why: 'sell without looking', 'sell.js': `async function sell({ id, show, seat }) {
  await card({ who: id, amount: 15 });
  await db.insert("tickets", { id, show, seat });
  return { ok: true };
}` },
    { why: 'check the tickets but keep the board', 'sell.js': `async function sell({ id, show, seat }) {
  const sold = await db.all("tickets", { show, seat });
  if (sold.length) return { ok: false };
  await card({ who: id, amount: 15 });
  await db.insert("tickets", { id, show, seat });
  return { ok: true };
}` },
  ],
};
