export default {
  id: 'waitlist-skips', title: 'The list that forgets people', category: 'Tickets', level: 'medium',
  site: 'Bluebell Concerts', symptom: 'Seats become free, but some people on the waiting list are never told.',
  says: { who: 'Sofia, ticket desk', text: 'A lady was second in line and heard nothing. The man behind her got the email. Is our mail broken?' },
  family: 'list changed while looping', clue: 'every second place is missing', bugName: 'Changing a list while looping over it', goal: 'waiting people told',
  meter: { label: 'Waiting, not told', max: 6 }, idLike: 'W-[0-9]+',
  start: 43200000, lasts: 60000,
  tools: ['db.find(table, id)', 'db.all(table, where)', 'db.update(table, id, change)', 'db.remove(table, id)', 'post({ to, show })'],
  files: {
    'cancel.js': { fn: 'cancel', code: `async function cancel(booking) {
  const row = await db.find("bookings", booking);
  if (!row || row.cancelled) return { ok: false };

  await db.update("bookings", booking, { cancelled: true });
  log.info(booking + " cancelled, seats free: " + row.show);

  const told = await tellWaiting(row.show);
  log.info(row.show + ": waiting list done, told " + told);
  return { ok: true };
}` },
    'mail.js': { fn: 'sendAll', code: `async function sendAll(messages) {
  for (const message of messages) {
    await post(message);
    log.info("mail to " + message.to + " delivered");
  }
  log.info("all messages sent: " + messages.length);
}` },
    'waitlist.js': { fn: 'tellWaiting', code: `async function tellWaiting(show) {
  const queue = await db.all("waiting", { show });
  queue.sort((a, b) => a.place - b.place);
  log.info(show + ": people waiting: " + queue.length);

  const messages = [];
  for (const person of queue) {
    const who = person.id + ", place " + person.place;
    log.info(show + ": next is " + who);
    messages.push({ to: person.id, show });
    queue.splice(queue.indexOf(person), 1);
    await db.remove("waiting", person.id);
  }

  await sendAll(messages);
  return messages.length;
}` },
  },
  // sizes: people waiting for the three cancelled shows. The last show has no cancellation.
  variants: [
    { seed: 6, first: 402, sizes: [5, 1, 4], shows: ['Jazz evening', 'Piano night', 'Sunday choir', 'Folk club'] },
    { seed: 25, first: 815, sizes: [4, 6, 1], shows: ['String quartet', 'Gospel night', 'Brass parade', 'Harp recital'] },
    { seed: 90, first: 133, sizes: [6, 1, 5], shows: ['Blues cellar', 'Opera sampler', 'Drum circle', 'Lute hour'] },
  ],
  sim(kit, app) {
    const v = kit.variant, sizes = v.sizes.concat(3);
    const total = sizes.reduce((a, b) => a + b, 0);
    const numbers = Array.from({ length: total }, (_, i) => v.first + i * 3).map(n => [kit.random(), n]).sort((a, b) => a[0] - b[0]).map(x => 'W-' + x[1]);
    const waiting = [];
    let used = 0;
    sizes.forEach((size, s) => { for (let p = 1; p <= size; p++) waiting.push({ id: numbers[used++], show: v.shows[s], place: p }); });
    const bookings = [0, 1, 2].map(i => ({ id: 'BK' + (v.first + 500 + i), show: v.shows[i], cancelled: false }));
    const rows = waiting.map(r => [kit.random(), r]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    const db = kit.db({ tables: { waiting: rows, bookings } });
    const post = kit.remote({ work: (a, ledger) => { ledger.push(a); return { ok: true }; } });
    const cancels = [];
    const mails = w => post.ledger.filter(m => m.to === w.id && m.show === w.show).length;
    const wanted = waiting.filter(w => w.show !== v.shows[3]);
    return {
      give: { db, post },
      meter: () => wanted.filter(w => cancels.some(c => c.show === w.show && c.a.end !== null) && !mails(w)).length,
      good: () => [wanted.filter(w => mails(w) === 1).length, wanted.length],
      play() {
        bookings.forEach((b, i) => {
          cancels.push({ show: b.show, a: kit.visit(b.id, i * 4000, () => app.cancel(b.id)) });
          // The site counts for itself a moment later.
          kit.at(i * 4000 + 3000, () => {
            const sent = waiting.filter(w => w.show === b.show && mails(w)).length;
            const text = 'monitor: ' + b.show + ': waiting ' + sizes[i] + ', mails sent ' + sent;
            kit.say(sent === sizes[i] ? 'INFO' : 'ERROR', text);
          });
        });
      },
      check() {
        const left = db.rows('waiting');
        return [
          { kind: 'works', name: 'Everyone waiting was told', bad: wanted.filter(w => !mails(w)).map(w => w.id + ' in place ' + w.place + ' for ' + w.show + ' was not told') },
          { kind: 'safe', name: 'Nobody was told twice', bad: waiting.filter(w => mails(w) > 1).map(w => w.id + ' got the same mail ' + mails(w) + ' times') },
          { kind: 'safe', name: 'No news for a show with no free seat', bad: waiting.filter(w => w.show === v.shows[3] && (mails(w) || !left.some(r => r.id === w.id))).map(w => w.id + ' was mailed or taken off the list') },
          { kind: 'works', name: 'Told people left the list', bad: wanted.filter(w => left.some(r => r.id === w.id)).map(w => w.id + ' is still on the list') },
          { kind: 'works', name: 'The bookings were cancelled', bad: db.rows('bookings').filter(b => !b.cancelled).map(b => b.id + ' is not cancelled') },
        ];
      },
    };
  },
  hints: ['For one show, write down the places that were reached.', 'Watch what happens to the list itself inside the loop.', 'When an item is removed, the items after it move up, but the loop still steps forward.'],
  explain: 'The loop removed each person from the same list it was walking. The next person moved into the used spot and was skipped.',
  fix: { 'waitlist.js': `async function tellWaiting(show) {
  const queue = await db.all("waiting", { show });
  queue.sort((a, b) => a.place - b.place);
  log.info(show + ": people waiting: " + queue.length);

  const messages = [];
  for (const person of [...queue]) {
    const who = person.id + ", place " + person.place;
    log.info(show + ": next is " + who);
    messages.push({ to: person.id, show });
    queue.splice(queue.indexOf(person), 1);
    await db.remove("waiting", person.id);
  }

  await sendAll(messages);
  return messages.length;
}` },
  alsoFixes: [
    { why: 'take from the front until empty', 'waitlist.js': `async function tellWaiting(show) {
  const queue = await db.all("waiting", { show });
  queue.sort((a, b) => a.place - b.place);
  const messages = [];
  while (queue.length) {
    const person = queue.shift();
    messages.push({ to: person.id, show });
    await db.remove("waiting", person.id);
  }
  await sendAll(messages);
  return messages.length;
}` },
    { why: 'do not remove from the list', 'waitlist.js': `async function tellWaiting(show) {
  const queue = await db.all("waiting", { show });
  await sendAll(queue.map(person => ({ to: person.id, show })));
  for (const person of queue) await db.remove("waiting", person.id);
  return queue.length;
}` },
  ],
  fakes: [
    { why: 'run the list twice', 'cancel.js': `async function cancel(booking) {
  const row = await db.find("bookings", booking);
  await db.update("bookings", booking, { cancelled: true });
  await tellWaiting(row.show);
  await tellWaiting(row.show);
  return { ok: true };
}` },
    { why: 'mail everyone from the mail file', 'mail.js': `async function sendAll() {
  for (const person of await db.all("waiting")) {
    await post({ to: person.id, show: person.show });
  }
}` },
    { why: 'remove from the front', 'waitlist.js': `async function tellWaiting(show) {
  const queue = await db.all("waiting", { show });
  const messages = [];
  for (const person of queue) {
    messages.push({ to: person.id, show });
    queue.shift();
    await db.remove("waiting", person.id);
  }
  await sendAll(messages);
  return messages.length;
}` },
  ],
};
