export default {
  id: 'old-photo-returns', title: 'The old photo comes back', category: 'Chat', level: 'hard',
  site: 'Maple Circle', symptom: 'Some people change their profile photo, and the old one is shown again.',
  says: { who: 'Bruna, florist', text: 'It does not save. I uploaded my new photo three times and I still see the old one.' },
  family: 'cache cleared too early', clue: 'cache filled between clear and save', bugName: 'Stale cache race', goal: 'views showed the right photo',
  meter: { label: 'Old photos shown after upload', max: 10 }, idLike: '\\bu[0-9]+\\b',
  start: 50400000, lasts: 60000,
  tools: ['db.find(table, id)', 'db.update(table, id, change)', 'cache.get(key)', 'cache.set(key, value, ttl)', 'cache.remove(key)'],
  files: {
    'page.js': { fn: 'profile', code: `async function profile(user, upload) {
  if (upload) await savePhoto(user, upload);

  const photo = await getPhoto(user);
  if (upload && photo !== upload) {
    log.warn(user + " uploaded, but page has old " + photo);
  } else {
    log.info(user + " page shows " + photo);
  }
  return { photo };
}` },
    'read.js': { fn: 'getPhoto', code: `async function getPhoto(user) {
  const key = "photo:" + user;
  const hit = await cache.get(key);
  if (hit) return hit;

  const row = await db.find("users", user);
  log.info(user + " database read gave " + row.photo);
  await cache.set(key, row.photo);
  log.info(user + " cache filled with " + row.photo);
  return row.photo;
}` },
    'save.js': { fn: 'savePhoto', code: `async function savePhoto(user, photo) {
  await cache.remove("photo:" + user);
  log.info(user + " cache cleared");

  await db.update("users", user, { photo });
  log.info(user + " saved " + photo);
}` },
  },
  // uploads: [ms, user, friends looking at that moment].
  variants: [
    { seed: 9, users: ['u41', 'u58', 'u73'], uploads: [[1000, 'u58', false], [3000, 'u41', true], [5500, 'u73', true]] },
    { seed: 33, users: ['u12', 'u26', 'u90', 'u95'], uploads: [[1200, 'u90', true], [3300, 'u12', false], [5200, 'u95', false], [6100, 'u26', true]] },
    { seed: 71, users: ['u64', 'u37', 'u80'], uploads: [[900, 'u37', false], [2600, 'u80', true], [5000, 'u64', true]] },
  ],
  sim(kit, app) {
    const { users, uploads } = kit.variant;
    const old = id => id + '-beach.jpg', next = id => id + '-garden.jpg';
    const db = kit.db({ tables: { users: users.map(id => ({ id, photo: old(id) })) } });
    const cache = kit.cache();
    const reads = {};
    // Writing to the database is the slow part.
    const slow = { for: file => {
      const real = db.for(file);
      return {
        async find(t, id) { reads[id] = (reads[id] || 0) + 1; return real.find(t, id); },
        async update(t, id, change, onlyIf) { await kit.sleep(150); return real.update(t, id, change, onlyIf); },
      };
    } };
    const views = [], done = {};
    let stale = 0;
    const row = id => db.rows('users').find(r => r.id === id);
    const see = (user, ms, upload) => {
      const v = { user, upload };
      v.a = kit.visit((upload ? 'upload by ' : 'view of ') + user, ms, async () => {
        const startedAfter = done[user];
        const out = await app.profile(user, upload);
        if (upload) done[user] = true;
        v.want = upload || (startedAfter ? next(user) : null);
        if (v.want && out?.photo !== v.want) stale++;
        return out;
      });
      views.push(v);
    };
    const right = v => !!v.a.value && (v.want ? v.a.value.photo === v.want : [old(v.user), next(v.user)].includes(v.a.value.photo));
    return {
      give: { db: slow, cache },
      meter: () => stale,
      good: () => [views.filter(right).length, views.length],
      play() {
        users.forEach((id, i) => see(id, i * 100, null));
        for (const [ms, id, busy] of uploads) {
          see(id, ms, next(id));
          if (busy) { see(id, ms + 8, null); see(id, ms + 100, null); }
          see(id, ms + 1000, null);
          see(id, ms + 1600, null);
          kit.at(ms + 1900, () => {
            if (views.some(v => v.user === id && v.want && v.a.value && v.a.value.photo !== v.want))
              kit.say('ERROR', id + ' reports: "my old photo is back"');
          });
        }
        users.forEach((id, i) => { see(id, 8500 + i * 150, null); see(id, 9500 + i * 150, null); });
      },
      check() {
        return [
          { kind: 'safe', name: 'Nobody saw an old photo after the upload finished', bad: views.filter(v => !v.upload && v.want && !right(v)).map(v => 'a view of ' + v.user + ' showed the old photo') },
          { kind: 'works', name: 'Each uploader saw the new photo', bad: views.filter(v => v.upload && !right(v)).map(v => v.user + ' did not see the new photo') },
          { kind: 'works', name: 'Every view showed a photo', bad: views.filter(v => !v.upload && !v.want && !right(v)).map(v => 'a view of ' + v.user + ' had no photo') },
          { kind: 'works', name: 'Every new photo is saved', bad: uploads.filter(([, id]) => row(id).photo !== next(id)).map(([, id]) => id + ' still has the old photo saved') },
          { kind: 'works', name: 'Most views come from the cache', bad: users.filter(id => (reads[id] || 0) > 4).map(id => id + ' was read from the database ' + reads[id] + ' times') },
        ];
      },
    };
  },
  hints: ['Take a user who reported it. Put the lines about their photo in time order.', 'What happened between clearing the cache and saving the new photo?', 'Anyone who reads before the save is finished gets the old row, and may cache it.'],
  explain: 'The cache was cleared before the slow save. A friend looking in that gap read the old photo and put it back in the cache. Clearing after the save closes the gap.',
  fix: { 'save.js': `async function savePhoto(user, photo) {
  await db.update("users", user, { photo });
  log.info(user + " saved " + photo);

  await cache.remove("photo:" + user);
  log.info(user + " cache cleared");
}` },
  alsoFixes: [
    { why: 'write the new photo into the cache', 'save.js': `async function savePhoto(user, photo) {
  await db.update("users", user, { photo });
  await cache.set("photo:" + user, photo);
}` },
    { why: 'clear again in the page', 'page.js': `async function profile(user, upload) {
  if (upload) {
    await savePhoto(user, upload);
    await cache.remove("photo:" + user);
  }
  return { photo: await getPhoto(user) };
}` },
  ],
  fakes: [
    { why: 'stop using the cache', 'read.js': `async function getPhoto(user) {
  const row = await db.find("users", user);
  return row.photo;
}` },
    { why: 'show the uploader what was sent', 'page.js': `async function profile(user, upload) {
  if (upload) await savePhoto(user, upload);
  return { photo: upload || await getPhoto(user) };
}` },
    { why: 'clear twice before saving', 'save.js': `async function savePhoto(user, photo) {
  await cache.remove("photo:" + user);
  await cache.remove("photo:" + user);
  await db.update("users", user, { photo });
}` },
    { why: 'short cache time', 'read.js': `async function getPhoto(user) {
  const key = "photo:" + user;
  const hit = await cache.get(key);
  if (hit) return hit;
  const row = await db.find("users", user);
  await cache.set(key, row.photo, 1500);
  return row.photo;
}` },
  ],
};
