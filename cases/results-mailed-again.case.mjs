export default {
  id: 'results-mailed-again', title: 'The results mail comes again', category: 'School', level: 'hard',
  site: 'Larkfield School Post', symptom: 'Some families got the same results mail several times.',
  says: { who: 'Priya, school office', text: 'One family has a broken address. But why do other families get five copies?' },
  family: 'retry repeats work', clue: 'sent again after a failed batch', bugName: 'Non-idempotent batch retry', goal: 'families mailed once',
  meter: { label: 'Extra mails to families', max: 20 }, idLike: '\\b(f-[0-9]+|batch-[0-9])\\b',
  start: 54000000, lasts: 60000,
  tools: ['db.find(table, id)', 'db.all(table, where)', 'db.update(table, id, change, onlyIf) returns 0 or 1', 'jobs.push(job) runs a job again if it fails, 5 tries', 'mailer(family, address) throws if not sent'],
  files: {
    'batch.js': { fn: 'sendBatch', code: `async function sendBatch(job) {
  log.info(job.id + " started");

  await Promise.all(job.families.map(async (family) => {
    await sendResult(family);
  }));

  log.info(job.id + " done");
}` },
    'mail.js': { fn: 'sendResult', code: `async function sendResult(family) {
  const row = await db.find("families", family);

  try {
    await mailer(family, row.address);
  } catch (err) {
    log.warn(family + " not sent: " + err.message);
    throw err;
  }

  await db.update("families", family, { status: "sent" });
  log.info(family + " marked sent");
}` },
    'publish.js': { fn: 'publish', code: `async function publish() {
  const all = await db.all("families");

  for (let i = 0; i < all.length; i += 4) {
    const families = all.slice(i, i + 4).map((f) => f.id);
    const id = "batch-" + (i / 4 + 1);
    await jobs.push({ id, families });
    log.info(id + " queued: " + families.join(", "));
  }
  return { ok: true };
}` },
  },
  variants: [
    { seed: 12, ids: ['f-14', 'f-22', 'f-31', 'f-37', 'f-40', 'f-48', 'f-53', 'f-59', 'f-64', 'f-71', 'f-76', 'f-83'], broken: 'f-31', busy: 'f-64' },
    { seed: 37, ids: ['f-05', 'f-11', 'f-18', 'f-24', 'f-29', 'f-35', 'f-42', 'f-50', 'f-57', 'f-61', 'f-68'], broken: 'f-61', busy: 'f-11' },
    { seed: 90, ids: ['f-19', 'f-23', 'f-27', 'f-33', 'f-46', 'f-52', 'f-58', 'f-66', 'f-74', 'f-81', 'f-88', 'f-92'], broken: 'f-52', busy: 'f-92' },
  ],
  sim(kit, app) {
    const { ids, broken, busy } = kit.variant;
    const db = kit.db({ tables: { families: ids.map(id => ({ id, address: id + '@post.example', status: 'waiting' })) } });
    let busyCalls = 0;
    const post = kit.remote({ ms: [60, 200],
      plan: a => a.family === broken ? { ms: 30, fail: 'address refused' } : a.family === busy && ++busyCalls === 1 ? { ms: 40, fail: 'mail server busy' } : {},
      work: (a, ledger) => { ledger.push(a); return { ok: true }; } });
    const make = post.for;
    const mailer = { for: () => { const call = make(); return (family, address) => call({ family, address }); } };
    const jobs = kit.queue({ again: 3000 }, async (job, n) => {
      try { await app.sendBatch(job); }
      catch (e) { kit.say('ERROR', job.id + ' failed on try ' + n + ' of 5'); throw e; }
    });
    const good = ids.filter(id => id !== broken);
    const got = id => post.ledger.filter(m => m.family === id).length;
    return {
      give: { db, mailer, jobs },
      meter: () => ids.reduce((n, id) => n + Math.max(0, got(id) - 1), 0),
      good: () => [good.filter(id => got(id) === 1).length, good.length],
      play() {
        kit.visit('school office', 0, () => app.publish());
        kit.at(30000, () => { for (const id of ids) if (got(id) > 1) kit.say('ERROR', 'phone call: ' + id + ' has ' + got(id) + ' copies of the results'); });
      },
      check() {
        const rows = db.rows('families');
        return [
          { kind: 'safe', name: 'No family got the mail twice', bad: ids.filter(id => got(id) > 1).map(id => id + ' got ' + got(id) + ' copies') },
          { kind: 'works', name: 'Every family with a good address got it', bad: good.filter(id => got(id) === 0).map(id => id + ' never got the results') },
          { kind: 'safe', name: '"sent" is only set for mails that left', bad: rows.filter(r => r.status === 'sent' && !got(r.id)).map(r => r.id + ' is marked sent, but got nothing') },
          { kind: 'works', name: 'Sent mails are marked "sent"', bad: rows.filter(r => got(r.id) && r.status !== 'sent').map(r => r.id + ' got the mail but is not marked') },
        ];
      },
    };
  },
  hints: ['Pick a family with many copies. Which batch is it in, and what happened to that batch?', 'A failed job is run again. Read what the second run does with families already marked sent.', 'A retried job must be safe to run again: skip finished work, and do not fail while other work is still running.'],
  explain: 'One refused address failed the whole batch, so the queue ran it again from the start. Nothing skipped the families already mailed, and the retry began while some mails were still going out.',
  fix: { 'batch.js': `async function sendBatch(job) {
  log.info(job.id + " started");

  const results = await Promise.allSettled(
    job.families.map(async (family) => {
      const row = await db.find("families", family);
      if (row.status !== "sent") await sendResult(family);
    }));
  if (results.some((r) => r.status === "rejected")) {
    throw Error(job.id + " is not complete");
  }

  log.info(job.id + " done");
}` },
  alsoFixes: [
    { why: 'one job for each family', 'publish.js': `async function publish() {
  const all = await db.all("families");

  for (const row of all) {
    await jobs.push({ id: "job-" + row.id, families: [row.id] });
  }
  return { ok: true };
}` },
    { why: 'one at a time, fail at the end', 'batch.js': `async function sendBatch(job) {
  let failed = 0;
  for (const family of job.families) {
    const row = await db.find("families", family);
    if (row.status === "sent") continue;
    try { await sendResult(family); }
    catch (err) { failed++; }
  }
  if (failed) throw Error(failed + " mails not sent");
}` },
  ],
  fakes: [
    { why: 'swallow every error', 'batch.js': `async function sendBatch(job) {
  await Promise.all(job.families.map(async (family) => {
    try { await sendResult(family); } catch (err) {}
  }));
}` },
    { why: 'skip sent, but still fail early', 'batch.js': `async function sendBatch(job) {
  await Promise.all(job.families.map(async (family) => {
    const row = await db.find("families", family);
    if (row.status !== "sent") await sendResult(family);
  }));
}` },
    { why: 'wait for all, but send all again', 'batch.js': `async function sendBatch(job) {
  const results = await Promise.allSettled(
    job.families.map((family) => sendResult(family)));
  if (results.some((r) => r.status === "rejected")) throw Error("x");
}` },
    { why: 'mark sent before sending', 'mail.js': `async function sendResult(family) {
  const row = await db.find("families", family);
  if (row.status === "sent") return;
  await db.update("families", family, { status: "sent" });
  await mailer(family, row.address);
}` },
  ],
};
