export default {
  id: 'homework-lost', title: 'Homework that never arrived', category: 'School', level: 'easy',
  site: 'Quill Class', symptom: 'Some pupils see "uploaded", but the teacher has no file from them.',
  says: { who: 'Tomas, history teacher', text: 'Some pupils say they sent the essay. I think a few of them are making it up.' },
  family: 'error hidden', clue: 'failure followed by success', bugName: 'Swallowed exception', goal: 'pupils told the truth',
  meter: { label: '"Uploaded" but no file', max: 4 }, idLike: '\\bp-[0-9]+\\b',
  start: 68400000, lasts: 30000,
  tools: ['storage.put(path, megabytes) throws if refused', 'db.insert(table, row)', 'db.all(table, where)'],
  files: {
    'list.js': { fn: 'filesFor', code: `async function filesFor(task) {
  const rows = await db.all("files", { task: task });
  log.info(task + ": " + rows.length + " files in the list");
  return rows.map((row) => row.pupil);
}` },
    'teacher.js': { fn: 'missingWork', code: `async function missingWork(task) {
  const sent = await filesFor(task);
  const pupils = await db.all("pupils");
  const missing = [];

  for (const pupil of pupils) {
    if (sent.includes(pupil.id)) continue;
    log.warn(task + ": no file from " + pupil.id);
    missing.push(pupil.id);
  }

  if (missing.length > 0) {
    log.error(task + ": no file from " + missing.length);
  }
  return { missing: missing };
}` },
    'upload.js': { fn: 'upload', code: `async function upload(pupil, task, size) {
  const path = task + "/" + pupil;

  try {
    await storage.put(path, size);
    await db.insert("files", { id: path, pupil, task });
    log.info(pupil + ": file saved, " + size + " MB");
  } catch (err) {
    log.info(pupil + ": storage said " + err.message);
  }

  log.info(pupil + ": showing \\"uploaded\\"");
  return { ok: true };
}` },
  },
  variants: [
    { seed: 5, task: 'essay-4', limit: 10, send: [['p-31', 2], ['p-12', 14], ['p-27', 4], ['p-08', 1], ['p-19', 23], ['p-22', 9], ['p-15', 3], ['p-40', 11]], idle: ['p-05'] },
    { seed: 23, task: 'poster-2', limit: 10, send: [['p-62', 18], ['p-44', 3], ['p-51', 7], ['p-70', 12], ['p-33', 10], ['p-68', 2]], idle: ['p-57', 'p-49'] },
    { seed: 61, task: 'lab-notes-7', limit: 10, send: [['p-14', 5], ['p-26', 6], ['p-09', 31], ['p-35', 1], ['p-21', 8], ['p-17', 16], ['p-02', 4]], idle: [] },
  ],
  sim(kit, app) {
    const { task, limit, send, idle } = kit.variant;
    const pupils = send.map(s => s[0]).concat(idle).sort();
    const db = kit.db({ tables: { pupils: pupils.map(id => ({ id })), files: [] } });
    const store = kit.remote({ work: (a, ledger) => { if (a.size > limit) throw Error('file too large, the limit is ' + limit + ' MB'); ledger.push(a); return { ok: true }; } });
    const make = store.for;
    const storage = { for: () => { const call = make(); return { put: (path, size) => call({ path, size }) }; } };
    const ups = [], lists = [];
    const stored = p => store.ledger.some(f => f.path === task + '/' + p);
    const listed = p => db.rows('files').some(r => r.pupil === p && r.task === task);
    const told = v => v.a.value?.ok === true;
    const refused = v => v.a.value?.ok === false || !!v.a.error;
    const fits = v => v.size <= limit;
    const right = v => fits(v) ? told(v) && stored(v.pupil) && listed(v.pupil) : refused(v) && !listed(v.pupil);
    return {
      give: { db, storage },
      meter: () => ups.filter(v => told(v) && !stored(v.pupil)).length,
      good: () => [ups.filter(right).length, send.length],
      play() {
        send.forEach(([pupil, size], i) => {
          const v = { pupil, size }; v.a = kit.visit(pupil, i * 600, () => app.upload(pupil, task, size)); ups.push(v);
        });
        lists.push(kit.visit('teacher', 12000, () => app.missingWork(task)));
      },
      check() {
        const none = pupils.filter(p => !(stored(p) && listed(p)));
        const got = lists[0].value?.missing;
        return [
          { kind: 'safe', name: 'Nobody was told "uploaded" without a file', bad: ups.filter(v => told(v) && !(stored(v.pupil) && listed(v.pupil))).map(v => v.pupil + ' saw "uploaded" but the file is not there') },
          { kind: 'safe', name: 'The list shows only stored files', bad: db.rows('files').filter(r => !stored(r.pupil)).map(r => r.pupil + ' is in the list, but there is no file') },
          { kind: 'works', name: 'Files that fit are uploaded', bad: ups.filter(v => fits(v) && !right(v)).map(v => v.pupil + ' sent ' + v.size + ' MB and it did not arrive') },
          { kind: 'works', name: 'A file that is too large gets a clear no', bad: ups.filter(v => !fits(v) && !refused(v)).map(v => v.pupil + ' was not told that the file was refused') },
          { kind: 'works', name: 'The teacher sees who is missing', bad: Array.isArray(got) && got.slice().sort().join() === none.join() ? [] : ['the missing list is wrong'] },
        ];
      },
    };
  },
  hints: ['Pick one pupil from the missing list. Find every line about their upload.', 'Read the lines in order. What happened just before "uploaded"?', 'Code after try and catch also runs when the catch ran.'],
  explain: 'Storage refused the large files. The code wrote a note, carried on, and told the pupil it worked.',
  fix: { 'upload.js': `async function upload(pupil, task, size) {
  const path = task + "/" + pupil;

  try {
    await storage.put(path, size);
    await db.insert("files", { id: path, pupil, task });
    log.info(pupil + ": file saved, " + size + " MB");
  } catch (err) {
    log.info(pupil + ": storage said " + err.message);
    return { ok: false, message: err.message };
  }

  log.info(pupil + ": showing \\"uploaded\\"");
  return { ok: true };
}` },
  alsoFixes: [
    { why: 'let the error reach the page', 'upload.js': `async function upload(pupil, task, size) {
  const path = task + "/" + pupil;
  await storage.put(path, size);
  await db.insert("files", { id: path, pupil, task });
  return { ok: true };
}` },
    { why: 'remember the result', 'upload.js': `async function upload(pupil, task, size) {
  const path = task + "/" + pupil;
  let ok = false;
  try {
    await storage.put(path, size);
    await db.insert("files", { id: path, pupil, task });
    ok = true;
  } catch (err) {
    log.error(pupil + ": upload failed, " + err.message);
  }
  return { ok };
}` },
  ],
  fakes: [
    { why: 'list it even if storage refused', 'upload.js': `async function upload(pupil, task, size) {
  const path = task + "/" + pupil;
  await db.insert("files", { id: path, pupil, task });
  try { await storage.put(path, size); } catch (err) {}
  return { ok: true };
}` },
    { why: 'say no to everyone', 'upload.js': `async function upload(pupil, task, size) {
  return { ok: false };
}` },
    { why: 'try three times, still say yes', 'upload.js': `async function upload(pupil, task, size) {
  const path = task + "/" + pupil;
  for (let i = 0; i < 3; i++) {
    try {
      await storage.put(path, size);
      await db.insert("files", { id: path, pupil, task });
      break;
    } catch (err) {}
  }
  return { ok: true };
}` },
  ],
};
