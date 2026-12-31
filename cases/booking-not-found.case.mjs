export default {
  id: 'booking-not-found', title: 'My booking is gone', category: 'Travel', level: 'easy',
  site: 'Skylark Air', symptom: 'Some passengers with a good booking code are told it was not found.',
  says: { who: 'Ines, check-in desk', text: 'The kiosk says the booking does not exist. I can see the paper ticket. Did someone delete bookings?' },
  family: 'input not normalised', clue: 'failed input has small letters or a space', bugName: 'Input not normalised', goal: 'real bookings checked in',
  meter: { label: 'Booking not found answers', max: 8 }, idLike: '\\b[A-Za-z]{3}[0-9]{2}\\b',
  start: 21600000, lasts: 60000,
  tools: ['db.all(table, where) returns a list of rows', 'db.update(table, id, change) returns 0 or 1', 'lookup(typed) returns a booking or null', 'findTrips(code) returns a list of bookings'],
  files: {
    'checkin.js': { fn: 'checkin', code: `async function checkin(kiosk, typed) {
  const trip = await lookup(typed);

  if (!trip) {
    log.warn(kiosk + ": booking not found");
    return { ok: false };
  }

  await db.update("trips", trip.id, { checkedIn: true });
  log.info(kiosk + ": " + trip.name + " is checked in");
  return { ok: true, seat: trip.seat };
}` },
    'lookup.js': { fn: 'lookup', code: `async function lookup(typed) {
  const code = String(typed);
  log.info("searching for booking \\"" + code + "\\"");

  const rows = await findTrips(code);
  return rows[0] || null;
}` },
    'trips.js': { fn: 'findTrips', code: `async function findTrips(code) {
  const rows = await db.all("trips", { code: code });
  log.info(rows.length + " rows for \\"" + code + "\\"");
  return rows;
}` },
  },
  variants: [
    { seed: 3, codes: ['KXR42', 'BMT17', 'QWE83', 'HZN56', 'PLV29', 'DGS64', 'RTA91'], wrong: 'KXR24', names: ['Omar', 'Lena', 'Piet', 'Sara', 'Nils', 'Amira', 'Theo'], shift: 0 },
    { seed: 19, codes: ['VAU35', 'MCE72', 'JOK18', 'TRB44', 'FIX87', 'NUD63', 'SEP26'], wrong: 'MCE27', names: ['Dina', 'Karl', 'Ana', 'Yusuf', 'Mila', 'Bram', 'Rosa'], shift: 2 },
    { seed: 55, codes: ['GLM59', 'ZED31', 'WRP76', 'CAB48', 'YOT12', 'IVY95', 'HUK37'], wrong: 'ZED13', names: ['Ali', 'Freya', 'Marco', 'Noor', 'Jan', 'Lucia', 'Sami'], shift: 4 },
  ],
  sim(kit, app) {
    const { codes, wrong, names, shift } = kit.variant;
    const rows = codes.map((code, i) => ({ id: code, code, name: names[i], seat: (i + 3) + 'ACDF'[i % 4], checkedIn: false }));
    const db = kit.db({ tables: { trips: rows } });
    const styles = [c => c, c => c.toLowerCase(), c => c, c => c + ' ', c => ' ' + c.toLowerCase(), c => c, c => c[0].toLowerCase() + c.slice(1)];
    const tries = codes.map((code, i) => ({ code, typed: styles[(i + shift) % styles.length](code), real: true }));
    // one passenger tries again, carefully
    const first = tries.find(t => t.typed === t.code.toLowerCase());
    tries.push({ code: first.code, typed: first.code, real: true, again: true });
    tries.splice(3, 0, { code: wrong, typed: wrong, real: false });
    const turned = () => tries.filter(t => t.a && t.a.value && t.a.value.ok === false).length;
    return {
      give: { db }, meter: turned,
      good: () => [tries.filter(t => t.real && t.a?.value?.ok === true).length, tries.filter(t => t.real).length],
      play() {
        tries.forEach((t, i) => { t.who = 'kiosk-' + (i % 3 + 1) + '-' + i; t.a = kit.visit(t.who, i * 900, () => app.checkin('kiosk ' + (i % 3 + 1), t.typed)); });
        kit.at(20000, () => {
          const n = tries.filter(t => t.real && t.a.value?.ok !== true).length;
          if (n) kit.say('ERROR', 'desk: ' + n + ' times a passenger with a ticket was sent to the queue');
        });
      },
      check() {
        const seat = code => rows.find(r => r.code === code).seat, used = new Set(tries.filter(t => t.real).map(t => t.code));
        return [
          { kind: 'works', name: 'Every real booking can check in', bad: tries.filter(t => t.real && !(t.a.value?.ok === true && t.a.value.seat === seat(t.code))).map(t => 'the passenger with booking ' + t.code + ' could not check in') },
          { kind: 'safe', name: 'Wrong codes are still refused', bad: tries.filter(t => !t.real && t.a.value?.ok !== false).map(t => t.code + ' does not exist but was accepted') },
          { kind: 'safe', name: 'Only those bookings were checked in', bad: db.rows('trips').filter(r => r.checkedIn !== used.has(r.code)).map(r => 'booking ' + r.code + ' has the wrong check-in state') },
        ];
      },
    };
  },
  hints: ['Pick one passenger who was refused. What exactly was searched for?', 'Compare the searches that found a row with the ones that found nothing, letter by letter.', 'The database matches text exactly. A small letter or a space makes it a different text.'],
  explain: 'People type codes with small letters or extra spaces. The search used the text as typed, so it matched nothing. Clean the input into the stored form before searching.',
  fix: { 'lookup.js': `async function lookup(typed) {
  const code = String(typed).trim().toUpperCase();
  log.info("searching for booking \\"" + code + "\\"");

  const rows = await findTrips(code);
  return rows[0] || null;
}` },
  alsoFixes: [
    { why: 'clean at the kiosk', 'checkin.js': `async function checkin(kiosk, typed) {
  const trip = await lookup(typed.toUpperCase().trim());

  if (!trip) {
    log.warn(kiosk + ": booking not found");
    return { ok: false };
  }

  await db.update("trips", trip.id, { checkedIn: true });
  log.info(kiosk + ": " + trip.name + " is checked in");
  return { ok: true, seat: trip.seat };
}` },
    { why: 'clean before the query', 'trips.js': `async function findTrips(code) {
  const clean = code.replace(/\\s/g, "").toUpperCase();
  const rows = await db.all("trips", { code: clean });
  log.info(rows.length + " rows for \\"" + clean + "\\"");
  return rows;
}` },
  ],
  fakes: [
    { why: 'capitals only', 'lookup.js': `async function lookup(typed) {
  const rows = await findTrips(typed.toUpperCase());
  return rows[0] || null;
}` },
    { why: 'spaces only', 'lookup.js': `async function lookup(typed) {
  const rows = await findTrips(typed.trim());
  return rows[0] || null;
}` },
    { why: 'take any booking', 'lookup.js': `async function lookup(typed) {
  const rows = await findTrips(typed);
  if (rows[0]) return rows[0];
  return (await db.all("trips", {}))[0];
}` },
  ],
};
