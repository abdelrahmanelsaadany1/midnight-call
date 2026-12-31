export default {
  id: 'same-day-swap', title: 'No room on changeover day', category: 'Tickets', level: 'easy',
  site: 'Harbour Rest Guesthouse', symptom: 'Guests cannot book a room on the day another guest is due to leave it.',
  says: { who: 'Tariq, reception', text: 'A man checked out this morning, but the next guest still cannot have his room. Did we forget to check him out?' },
  family: 'wrong boundary', clue: 'two dates that are equal', bugName: 'Off-by-one boundary', goal: 'requests answered correctly',
  meter: { label: 'Requests turned away', max: 6 }, idLike: '[BK]-[0-9]+',
  start: 28800000, lasts: 60000,
  tools: ['db.all(table, where)', 'db.insert(table, row)'],
  files: {
    'overlap.js': { fn: 'overlaps', code: `function overlaps(stay, other) {
  const startsInTime = stay.from <= other.to;
  const endsInTime = stay.to >= other.from;
  const clash = startsInTime && endsInTime;
  log.info(stay.id + " vs " + other.id + ", clash: " + clash);
  return clash;
}` },
    'request.js': { fn: 'book', code: `async function book(ask) {
  const days = ask.from + " to " + ask.to;
  log.info(ask.id + " wants room " + ask.room + ", " + days);

  const free = await roomFree(ask);
  if (!free) return { ok: false };

  await db.insert("bookings", ask);
  log.info(ask.id + " booked");
  return { ok: true };
}` },
    'rooms.js': { fn: 'roomFree', code: `async function roomFree(ask) {
  const booked = await db.all("bookings", { room: ask.room });

  for (const other of booked) {
    const days = other.from + " to " + other.to;
    log.info(ask.id + ": " + other.id + " has " + days);

    if (overlaps(ask, other)) {
      log.error(ask.id + " no, room taken: " + ask.room);
      return false;
    }
  }
  return true;
}` },
  },
  // rooms: the three rooms. at: the day each room's first booking starts.
  variants: [
    { seed: 3, month: '05', rooms: [12, 7, 3], at: [9, 11, 8], first: 310 },
    { seed: 27, month: '09', rooms: [4, 15, 9], at: [10, 8, 12], first: 640 },
    { seed: 61, month: '11', rooms: [8, 2, 21], at: [7, 12, 10], first: 150 },
  ],
  sim(kit, app) {
    const v = kit.variant, day = n => '2027-' + v.month + '-' + String(n).padStart(2, '0');
    const stay = (id, room, from, to) => ({ id, room, from: day(from), to: day(to) });
    const [a, b, c] = v.rooms, [x, y, z] = v.at;
    const old = [stay('K-' + (v.first + 1), a, x, x + 4), stay('K-' + (v.first + 5), b, y, y + 4), stay('K-' + (v.first + 8), c, z, z + 4)];
    const db = kit.db({ tables: { bookings: old } });
    // [room, from, to, can it be booked?]
    const wanted = [
      [a, x + 4, x + 6, true], [c, z + 2, z + 6, false], [b, y - 3, y, true], [a, x + 9, x + 11, true],
      [b, y + 1, y + 3, false], [c, z + 4, z + 7, true], [a, x + 6, x + 9, true], [b, y + 4, y + 6, true],
    ];
    const rest = wanted.slice(3).map(w => [kit.random(), w]).sort((p, q) => p[0] - q[0]).map(p => p[1]);
    const asks = wanted.slice(0, 3).concat(rest).map((w, i) => ({ row: stay('B-' + (v.first + 20 + i * 7), w[0], w[1], w[2]), can: w[3] }));
    const stored = () => db.rows('bookings');
    const right = q => q.a.value?.ok === q.can && stored().some(r => r.id === q.row.id) === q.can;
    return {
      give: { db },
      meter: () => asks.filter(q => q.a?.value?.ok === false).length,
      good: () => [asks.filter(right).length, asks.length],
      play() {
        asks.forEach((q, i) => { q.a = kit.visit(q.row.id, i * 700, () => app.book({ ...q.row })); });
      },
      check() {
        const rows = stored();
        const shared = rows.filter((r, i) => rows.some((o, j) => j < i && o.room === r.room && r.from < o.to && r.to > o.from));
        return [
          { kind: 'works', name: 'Every free stay was booked', bad: asks.filter(q => q.can && !right(q)).map(q => q.row.id + ' could have had room ' + q.row.room + ' from ' + q.row.from) },
          { kind: 'safe', name: 'No night was sold twice', bad: shared.map(r => r.id + ' shares a night in room ' + r.room) },
          { kind: 'works', name: 'Guests for a taken room were told no', bad: asks.filter(q => !q.can && !right(q)).map(q => q.row.id + ' did not get a clear no') },
          { kind: 'safe', name: 'Old bookings were kept', bad: old.filter(o => !rows.some(r => r.id === o.id && r.from === o.from && r.to === o.to)).map(o => o.id + ' was changed or removed') },
        ];
      },
    };
  },
  hints: ['Find a refused guest. Which booking was in the way, and on which days?', 'Compare the day the new guest arrives with the day the old guest leaves.', 'A guest who leaves on the 9th does not use the night of the 9th.'],
  explain: 'The overlap test counted the leaving day as a used night. Two stays may touch: one ends on the day the next begins.',
  fix: { 'overlap.js': `function overlaps(stay, other) {
  const startsInTime = stay.from < other.to;
  const endsInTime = stay.to > other.from;
  const clash = startsInTime && endsInTime;
  log.info(stay.id + " vs " + other.id + ", clash: " + clash);
  return clash;
}` },
  alsoFixes: [
    { why: 'ask if they are apart', 'overlap.js': `function overlaps(stay, other) {
  const before = stay.to <= other.from;
  const after = stay.from >= other.to;
  return !before && !after;
}` },
    { why: 'skip stays that only touch', 'rooms.js': `async function roomFree(ask) {
  const booked = await db.all("bookings", { room: ask.room });
  return !booked.some(other => {
    const touching = other.to === ask.from || other.from === ask.to;
    return !touching && overlaps(ask, other);
  });
}` },
  ],
  fakes: [
    { why: 'fix only the arrival side', 'overlap.js': `function overlaps(stay, other) {
  return stay.from < other.to && stay.to >= other.from;
}` },
    { why: 'never a clash', 'overlap.js': 'function overlaps() { return false; }' },
    { why: 'only compare arrival days', 'overlap.js': `function overlaps(stay, other) {
  return stay.from === other.from;
}` },
  ],
};
