export default {
  id: 'famous-post-stops-all', title: 'A busy post takes pages down', category: 'Chat', level: 'hard',
  site: 'Plum Forum', symptom: 'When popular posts are being read, pages all over the site fail to open.',
  says: { who: 'Farah, moderator', text: 'A tiny post with two replies would not open for me. There is nothing in it that could break!' },
  family: 'one query per item', clue: 'calls grow with comment count', bugName: 'N+1 query', goal: 'pages opened',
  meter: { label: 'Pages that failed', max: 8 }, idLike: '\\bP[0-9]+\\b',
  start: 64800000, lasts: 60000, slowest: 950,
  tools: ['db.find(table, id) is one call', 'db.findMany(table, ids) is one call', 'db.all(table, where) is one call'],
  files: {
    'authors.js': { fn: 'addNames', code: `async function addNames(postId, list) {
  const named = [];

  for (const comment of list) {
    const user = await db.find("users", comment.by);
    named.push({ text: comment.text, name: user.name });
  }

  log.info("post " + postId + ": " + named.length + " names");
  return named;
}` },
    'comments.js': { fn: 'loadComments', code: `async function loadComments(postId) {
  try {
    const list = await db.all("comments", { post: postId });
    log.info("post " + postId +
      ": " + list.length + " comments");
    return list;
  } catch (e) {
    log.error("post " + postId + ": " + e.message);
    throw e;
  }
}` },
    'page.js': { fn: 'showPage', code: `async function showPage(postId) {
  const list = await loadComments(postId);
  const post = await db.find("posts", postId);
  const comments = await addNames(postId, list);
  log.info("post " + postId + ": page sent");
  return { title: post.title, comments };
}` },
  },
  // posts: [id, comments]. visits: [ms, post index].
  variants: [
    { seed: 8, names: ['Ola', 'Rui', 'Mei', 'Sam', 'Zara', 'Ade'], posts: [['P204', 2], ['P377', 18], ['P415', 19], ['P560', 3]],
      visits: [[100, 0], [1100, 3], [2100, 1], [3100, 0], [4050, 1], [4100, 2], [4750, 0], [4850, 3], [6100, 3], [7100, 1]] },
    { seed: 29, names: ['Ivo', 'Nia', 'Hal', 'Uma', 'Bo'], posts: [['P118', 17], ['P231', 1], ['P642', 20], ['P703', 4]],
      visits: [[100, 1], [1100, 0], [2050, 2], [2090, 0], [2700, 1], [2850, 3], [4100, 3], [5100, 2], [6100, 1]] },
    { seed: 51, names: ['Kai', 'Lea', 'Oto', 'Ren', 'Sia', 'Tam', 'Vic'], posts: [['P330', 3], ['P481', 2], ['P525', 20], ['P909', 16]],
      visits: [[100, 0], [1050, 3], [1070, 2], [1750, 1], [1850, 0], [3100, 2], [4100, 3], [5100, 1]] },
  ],
  sim(kit, app) {
    const { names, posts, visits } = kit.variant;
    const users = [], comments = [];
    for (const [post, n] of posts) for (let i = 0; i < n; i++) {
      const by = 'user-' + (users.length + 1);
      users.push({ id: by, name: names[users.length % names.length] + ' ' + (users.length + 1) });
      comments.push({ id: 'c' + (comments.length + 1), post, by, text: 'reply ' + (i + 1) });
    }
    const db = kit.db({ tables: { posts: posts.map(([id]) => ({ id, title: 'Post ' + id })), comments, users } });
    const limit = 30, calls = {};
    let refused = 0;
    // The hosting plan: only so many database calls in each second.
    const count = () => {
      const second = Math.floor((kit.now() - 64800000) / 1000);
      if (!(second in calls)) {
        calls[second] = 0;
        kit.at(second * 1000 + 999, () => kit.say('INFO', 'database: ' + calls[second] + ' calls this second, limit ' + limit));
      }
      if (calls[second] >= limit) { refused++; throw Error('database limit reached'); }
      calls[second]++;
    };
    const gate = { for: file => {
      const real = db.for(file);
      return {
        async find(t, id) { count(); return real.find(t, id); },
        async all(t, where) { count(); return real.all(t, where); },
        async findMany(t, ids) { count(); const rows = await real.all(t); return rows.filter(r => ids.includes(r.id)); },
      };
    } };
    const seen = [];
    const wanted = id => comments.filter(c => c.post === id).map(c => c.text + '|' + users.find(u => u.id === c.by).name);
    const right = v => !!v.a.value && v.a.value.title === 'Post ' + v.post && Array.isArray(v.a.value.comments) &&
      v.a.value.comments.map(c => c.text + '|' + c.name).join() === wanted(v.post).join();
    return {
      give: { db: gate },
      meter: () => seen.filter(v => v.a.error).length,
      good: () => [seen.filter(right).length, seen.length],
      play() {
        visits.forEach(([ms, i], n) => {
          const post = posts[i][0];
          seen.push({ post, a: kit.visit('reader ' + (n + 1) + ' on ' + post, ms, () => app.showPage(post)) });
        });
      },
      check() {
        return [
          { kind: 'works', name: 'Every page opened with all comments and names', bad: seen.filter(v => !right(v)).map(v => 'a page for ' + v.post + ' failed or is not complete') },
          { kind: 'safe', name: 'The database limit was never hit', bad: refused ? [refused + ' calls were refused'] : [] },
        ];
      },
    };
  },
  hints: ['Compare the database call count with the number of comments on the pages open in that second.', 'One page with many comments makes many calls. Which step makes one call for each comment?', 'Ask for many rows in one call, then match them to the comments in memory.'],
  explain: 'Each comment made its own database call for the author name. Popular posts used up the shared limit, so even tiny pages were refused. Loading all the names in one call keeps the count small.',
  fix: { 'authors.js': `async function addNames(postId, list) {
  const users = await db.findMany("users", list.map(c => c.by));
  const names = new Map(users.map(u => [u.id, u.name]));
  const named = list.map(c => ({ text: c.text, name: names.get(c.by) }));

  log.info("post " + postId + ": " + named.length + " names");
  return named;
}` },
  alsoFixes: [
    { why: 'read the whole users table once', 'authors.js': `async function addNames(postId, list) {
  const users = await db.all("users");
  return list.map(c => ({
    text: c.text, name: users.find(u => u.id === c.by).name,
  }));
}` },
    { why: 'join the names in the page', 'page.js': `async function showPage(postId) {
  const list = await loadComments(postId);
  const post = await db.find("posts", postId);
  const users = await db.findMany("users", list.map(c => c.by));
  const comments = list.map(c => ({
    text: c.text, name: users.find(u => u.id === c.by).name,
  }));
  return { title: post.title, comments };
}` },
  ],
  fakes: [
    { why: 'all lookups at the same time', 'authors.js': `async function addNames(postId, list) {
  return Promise.all(list.map(async c => {
    const user = await db.find("users", c.by);
    return { text: c.text, name: user.name };
  }));
}` },
    { why: 'hide the error and the names', 'authors.js': `async function addNames(postId, list) {
  const named = [];
  for (const c of list) {
    let name = "someone";
    try { name = (await db.find("users", c.by)).name; } catch {}
    named.push({ text: c.text, name });
  }
  return named;
}` },
    { why: 'show only a few comments', 'comments.js': `async function loadComments(postId) {
  const list = await db.all("comments", { post: postId });
  return list.slice(0, 3);
}` },
    { why: 'wait and try again', 'authors.js': `async function addNames(postId, list) {
  const named = [];
  for (const c of list) {
    let user;
    while (!user) {
      try { user = await db.find("users", c.by); }
      catch { await sleep(1000); }
    }
    named.push({ text: c.text, name: user.name });
  }
  return named;
}` },
  ],
};
