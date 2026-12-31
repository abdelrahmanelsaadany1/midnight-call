export default {
  id: 'text-and-a-letter', title: 'A text, and then a letter', category: 'Health', level: 'easy',
  site: 'Birch Street Clinic', symptom: 'Patients who chose text reminders also get a paper letter.',
  says: { who: 'Dina, reception', text: 'The post room keeps printing letters for people who only asked for a text. Is their printer stuck?' },
  family: 'missing break', clue: 'one id in two channels', bugName: 'Switch fall-through', goal: 'reminders sent correctly',
  meter: { label: 'Unwanted letters', max: 4 }, idLike: 'R-[0-9]+',
  tools: ['db.find(table, id) in table "patients": { id, prefers, phone, address, visit }', 'sms(phone, text)', 'post(address, text)'],
  files: {
    'channel.js': { fn: 'remind', code: `async function remind(id) {
  const patient = await db.find("patients", id);
  const used = [];
  switch (patient.prefers) {
    case "sms":
      await sendSms(patient);
      used.push("sms");
    case "post":
      await sendLetter(patient);
      used.push("post");
      break;
    default:
      log.warn("reminder " + id + ": no reminder choice");
  }
  const how = used.join(", ") || "nothing";
  log.info("reminder " + id + " sent by: " + how);
}` },
    'post.js': { fn: 'sendLetter', code: `async function sendLetter(patient) {
  const text = "Your visit is on " + patient.visit;

  await post(patient.address, text);
  log.info("reminder " + patient.id + ": letter printed");
}` },
    'sms.js': { fn: 'sendSms', code: `async function sendSms(patient) {
  const text = "Your visit is on " + patient.visit;

  await sms(patient.phone, text);
  log.info("reminder " + patient.id + ": text sent");
}` },
  },
  variants: [
    { seed: 5, first: 31, prefers: ['post', 'sms', 'post', 'sms', 'none', 'sms', 'post'] },
    { seed: 19, first: 62, prefers: ['sms', 'post', 'none', 'post', 'sms', 'post', 'sms'] },
    { seed: 64, first: 87, prefers: ['post', 'post', 'sms', 'none', 'post', 'sms', 'sms'] },
  ],
  sim(kit, app) {
    const rows = kit.variant.prefers.map((prefers, i) => { const n = kit.variant.first + i; return { id: 'R-' + n, prefers, phone: 'tel-' + n, address: n + ' Alder Road', visit: (i + 3) + ' May' }; });
    const db = kit.db({ tables: { patients: rows } });
    const service = field => { const r = kit.remote({ work: (a, ledger) => { ledger.push(a); return { ok: true }; } }); return { ledger: r.ledger, for: () => { const call = r.for(); return (to, text) => call({ to, text }); } }; };
    const sms = service(), post = service();
    const texts = r => sms.ledger.filter(m => m.to === r.phone), letters = r => post.ledger.filter(m => m.to === r.address);
    const right = r => texts(r).length === (r.prefers === 'sms' ? 1 : 0) && letters(r).length === (r.prefers === 'post' ? 1 : 0);
    return {
      give: { db, sms: { for: sms.for }, post: { for: post.for } }, meter: () => rows.filter(r => r.prefers !== 'post' && letters(r).length).length,
      good: () => [rows.filter(right).length, rows.length],
      play() {
        rows.forEach((r, i) => kit.visit('reminder ' + r.id, i * 2000, () => app.remind(r.id)));
        kit.at(rows.length * 2000 + 3000, () => {
          for (const r of rows) if (r.prefers === 'sms' && letters(r).length) kit.say('ERROR', 'post room: letter for ' + r.id + ' stopped before mailing, the patient chose text only');
        });
      },
      check() {
        return [
          { kind: 'works', name: 'Text patients got one text', bad: rows.filter(r => r.prefers === 'sms' && texts(r).length !== 1).map(r => r.id + ' got ' + texts(r).length + ' texts') },
          { kind: 'works', name: 'Letter patients got one letter', bad: rows.filter(r => r.prefers === 'post' && letters(r).length !== 1).map(r => r.id + ' got ' + letters(r).length + ' letters') },
          { kind: 'safe', name: 'Nobody got a message they did not choose', bad: rows.filter(r => (r.prefers !== 'sms' && texts(r).length) || (r.prefers !== 'post' && letters(r).length)).map(r => r.id + ' chose ' + r.prefers + ', got something else') },
        ];
      },
    };
  },
  hints: ['Take one stopped letter and read every line with that reminder id.', 'post.js only prints what it is asked to print. Who asks it?', 'In a switch, code keeps running into the next case until something stops it.'],
  explain: 'The "sms" case had no break, so it ran on into the "post" case. Every text patient also got a letter.',
  fix: { 'channel.js': `async function remind(id) {
  const patient = await db.find("patients", id);
  const used = [];
  switch (patient.prefers) {
    case "sms":
      await sendSms(patient);
      used.push("sms");
      break;
    case "post":
      await sendLetter(patient);
      used.push("post");
      break;
    default:
      log.warn("reminder " + id + ": no reminder choice");
  }
  const how = used.join(", ") || "nothing";
  log.info("reminder " + id + " sent by: " + how);
}` },
  alsoFixes: [
    { why: 'if and else', 'channel.js': `async function remind(id) {
  const patient = await db.find("patients", id);
  if (patient.prefers === "sms") await sendSms(patient);
  else if (patient.prefers === "post") await sendLetter(patient);
  else log.warn("reminder " + id + ": no reminder choice");
}` },
    { why: 'post checks the choice', 'post.js': `async function sendLetter(patient) {
  if (patient.prefers !== "post") return;
  await post(patient.address, "Your visit is on " + patient.visit);
  log.info("reminder " + patient.id + ": letter printed");
}` },
  ],
  fakes: [
    { why: 'never print letters', 'post.js': `async function sendLetter(patient) {
  log.info("reminder " + patient.id + ": letter skipped");
}` },
    { why: 'letters only, no break needed', 'sms.js': `async function sendSms(patient) {
  log.info("reminder " + patient.id + ": text skipped");
}` },
    { why: 'break in the default case', 'channel.js': `async function remind(id) {
  const patient = await db.find("patients", id);
  switch (patient.prefers) {
    case "sms":
      await sendSms(patient);
    case "post":
      await sendLetter(patient);
      break;
    default:
      log.warn("reminder " + id + ": no reminder choice");
      break;
  }
}` },
  ],
};
