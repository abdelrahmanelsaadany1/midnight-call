export default {
  id: 'blocked-still-talks', title: 'Blocked, but still on my page', category: 'Chat', level: 'easy',
  site: 'Pebble Square', symptom: 'Some people still see posts from a person they blocked.',
  says: { who: 'Nadia, dance teacher', text: 'I blocked him, and there he is again. Is the block button even saving anything?' },
  family: 'returned value ignored', clue: 'count in equals count out', bugName: 'Ignored return value', goal: 'readers got a clean page',
  meter: { label: 'Blocked posts shown', max: 8 }, idLike: '\\b[PU][0-9]+\\b',
  tools: ['db.find(table, id)', 'db.all(table, where)', 'list.filter(test) returns a new list', 'list.includes(value)'],
  files: {
    'block.js': { fn: 'withoutBlocked', code: `async function withoutBlocked(user, posts) {
  const row = await db.find("readers", user);
  const total = posts.length;

  posts.filter(post => !row.blocked.includes(post.author));

  log.info(user + " blocks " + row.blocked.length +
    ", posts in " + total + ", out " + posts.length);
  return posts;
}` },
    'feed.js': { fn: 'showFeed', code: `async function showFeed(user) {
  const posts = await newPosts();
  const mine = await withoutBlocked(user, posts);

  for (const post of mine) {
    log.info(user + " sees " + post.id + " by " + post.author);
  }
  return mine;
}` },
    'posts.js': { fn: 'newPosts', code: `async function newPosts() {
  const posts = await db.all("posts");
  log.info("loaded " + posts.length + " new posts");
  return posts;
}` },
  },
  variants: [
    { seed: 4, authors: ['rami', 'tess', 'bruno', 'ivy', 'rami', 'olek'], readers: [['U31', []], ['U57', ['rami']], ['U12', ['zed']], ['U80', ['ivy', 'olek']]], first: 101 },
    { seed: 19, authors: ['mona', 'kit', 'pablo', 'mona', 'sunil', 'june', 'kit'], readers: [['U44', ['kit', 'june']], ['U63', []], ['U25', ['mona']]], first: 340 },
    { seed: 73, authors: ['dario', 'wen', 'lulu', 'hugo', 'wen'], readers: [['U90', ['hugo']], ['U18', ['nobody']], ['U72', ['dario', 'wen']], ['U36', []]], first: 725 },
  ],
  sim(kit, app) {
    const { authors, readers, first } = kit.variant;
    const posts = authors.map((author, i) => ({ id: 'P' + (first + i), author }));
    const db = kit.db({ tables: { posts, readers: readers.map(([id, blocked]) => ({ id, blocked })) } });
    const seen = [];
    const wanted = blocked => posts.filter(p => !blocked.includes(p.author)).map(p => p.id);
    const got = s => Array.isArray(s.a.value) ? s.a.value : [];
    const bad = s => got(s).filter(p => s.blocked.includes(p.author));
    const right = s => got(s).map(p => p.id).sort().join() === wanted(s.blocked).join();
    return {
      give: { db },
      meter: () => seen.reduce((n, s) => n + bad(s).length, 0),
      good: () => [seen.filter(right).length, seen.length],
      play() {
        readers.forEach(([id, blocked], i) => {
          const s = { id, blocked };
          s.a = kit.visit(id, i * 500, () => app.showFeed(id));
          seen.push(s);
          kit.at(i * 500 + 400, () => { const p = bad(s)[0]; if (p) kit.say('ERROR', id + ' reports ' + p.id + ': "I blocked this person"'); });
        });
      },
      check() {
        return [
          { kind: 'safe', name: 'No blocked posts are shown', bad: seen.flatMap(s => bad(s).map(p => s.id + ' was shown ' + p.id + ' from a blocked person')) },
          { kind: 'works', name: 'Everybody else is still on the page', bad: seen.filter(s => wanted(s.blocked).some(id => !got(s).some(p => p.id === id))).map(s => s.id + ' is missing posts') },
          { kind: 'works', name: 'No post is shown twice', bad: seen.filter(s => new Set(got(s).map(p => p.id)).size !== got(s).length).map(s => s.id + ' saw a post twice') },
        ];
      },
    };
  },
  hints: ['Find a reader who reported a post. How many posts went in and out for them?', 'Look at the one line that should throw posts away. Where does its result go?', 'filter does not change the list you give it. It hands you a new one.'],
  explain: 'filter built a clean list, but nothing kept it. The old full list was sent on. The block itself was saved all along.',
  fix: { 'block.js': `async function withoutBlocked(user, posts) {
  const row = await db.find("readers", user);
  const total = posts.length;

  posts = posts.filter(post => !row.blocked.includes(post.author));

  log.info(user + " blocks " + row.blocked.length +
    ", posts in " + total + ", out " + posts.length);
  return posts;
}` },
  alsoFixes: [
    { why: 'remove from the list in place', 'block.js': `async function withoutBlocked(user, posts) {
  const row = await db.find("readers", user);
  for (let i = posts.length - 1; i >= 0; i--) {
    if (row.blocked.includes(posts[i].author)) posts.splice(i, 1);
  }
  return posts;
}` },
    { why: 'filter in the feed', 'feed.js': `async function showFeed(user) {
  const row = await db.find("readers", user);
  const posts = await withoutBlocked(user, await newPosts());
  return posts.filter(post => !row.blocked.includes(post.author));
}` },
  ],
  fakes: [
    { why: 'show nothing', 'block.js': `async function withoutBlocked() {
  return [];
}` },
    { why: 'hide one name', 'block.js': `async function withoutBlocked(user, posts) {
  return posts.filter(post => post.author !== "rami");
}` },
    { why: 'only the first blocked person', 'block.js': `async function withoutBlocked(user, posts) {
  const row = await db.find("readers", user);
  return posts.filter(post => post.author !== row.blocked[0]);
}` },
  ],
};
