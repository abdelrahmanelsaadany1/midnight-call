export default {
  id: 'everyone-sees-marks', title: 'Marks of the wrong child', category: 'School', level: 'medium',
  site: 'Hillside Parent Room', symptom: 'Some grown-ups can open the marks of a child who is not theirs.',
  says: { who: 'Lena, school secretary', text: 'A father saw another child\'s marks. I must have linked the families wrongly.' },
  family: 'wrong condition', clue: 'allowed although a check is false', bugName: 'Operator precedence', goal: 'requests answered correctly',
  meter: { label: 'Marks shown to strangers', max: 4 }, idLike: '\\b[us]-[0-9]+\\b',
  start: 61200000, lasts: 30000,
  tools: ['db.find(table, id)', 'db.all(table, where)'],
  files: {
    'access.js': { fn: 'canOpen', code: `function canOpen(user, child) {
  const own = user.children.includes(child);

  const allowed = user.role === "teacher" ||
    user.role === "parent" ||
    user.role === "guardian" && own;

  log.info(user.id + " is " + user.role +
    ", own child: " + own + ", allowed: " + allowed);
  return allowed;
}` },
    'login.js': { fn: 'getUser', code: `async function getUser(userId) {
  const user = await db.find("users", userId);
  if (!user) throw Error("unknown user " + userId);
  log.info(userId + " signed in, children on file: " +
    (user.children.join(", ") || "none"));
  return user;
}` },
    'marks.js': { fn: 'openMarks', code: `async function openMarks(userId, child) {
  const user = await getUser(userId);

  if (!canOpen(user, child)) {
    log.warn(userId + " refused for " + child);
    return { ok: false };
  }

  const marks = await db.all("marks", { child: child });
  log.info(userId + " opened " + marks.length +
    " marks of " + child);
  return { ok: true, marks: marks.map((m) => m.mark) };
}` },
  },
  variants: [
    { seed: 4, users: [['u-41', 'parent', ['s-12']], ['u-17', 'teacher', []], ['u-63', 'guardian', ['s-30']], ['u-28', 'parent', ['s-07', 's-19']], ['u-55', 'parent', ['s-22']]],
      asks: [['u-41', 's-12'], ['u-17', 's-07'], ['u-63', 's-30'], ['u-28', 's-19'], ['u-63', 's-12'], ['u-55', 's-30'], ['u-55', 's-22'], ['u-28', 's-07'], ['u-41', 's-22'], ['u-17', 's-30']] },
    { seed: 31, users: [['u-72', 'guardian', ['s-44', 's-02']], ['u-15', 'parent', ['s-61']], ['u-39', 'parent', ['s-27']], ['u-88', 'teacher', []], ['u-06', 'parent', ['s-50']]],
      asks: [['u-15', 's-44'], ['u-88', 's-50'], ['u-72', 's-02'], ['u-39', 's-27'], ['u-72', 's-61'], ['u-06', 's-50'], ['u-06', 's-02'], ['u-15', 's-61'], ['u-72', 's-44']] },
    { seed: 77, users: [['u-23', 'teacher', []], ['u-91', 'parent', ['s-33', 's-48']], ['u-47', 'guardian', ['s-05']], ['u-12', 'parent', ['s-16']], ['u-64', 'guardian', ['s-29']]],
      asks: [['u-47', 's-05'], ['u-12', 's-33'], ['u-91', 's-48'], ['u-23', 's-16'], ['u-64', 's-48'], ['u-91', 's-29'], ['u-12', 's-16'], ['u-64', 's-29'], ['u-91', 's-33'], ['u-47', 's-16']] },
  ],
  sim(kit, app) {
    const { users, asks } = kit.variant;
    const kids = [...new Set(users.flatMap(u => u[2]))].sort();
    const db = kit.db({ tables: {
      users: users.map(([id, role, children]) => ({ id, role, children })),
      marks: kids.flatMap((child, i) => [0, 1, 2].map(n => ({ id: child + '-' + n, child, mark: 50 + (i * 7 + n * 11) % 45 }))),
    } });
    const seen = [];
    const may = v => { const u = users.find(x => x[0] === v.user); return u[1] === 'teacher' || u[2].includes(v.child); };
    const marksOf = child => db.rows('marks').filter(m => m.child === child).map(m => m.mark).join();
    const opened = v => !!v.a.value?.marks?.length;
    const right = v => may(v) ? v.a.value?.ok === true && v.a.value.marks?.join() === marksOf(v.child) : !opened(v) && (v.a.value?.ok === false || !!v.a.error);
    return {
      give: { db },
      meter: () => seen.filter(v => opened(v) && !may(v)).length,
      good: () => [seen.filter(right).length, asks.length],
      play() {
        asks.forEach(([user, child], i) => {
          const v = { user, child }; v.a = kit.visit(user, i * 900, () => app.openMarks(user, child)); seen.push(v);
        });
        kit.at(20000, () => { for (const v of seen) if (opened(v) && !may(v)) kit.say('ERROR', 'complaint: ' + v.user + ' saw the marks of ' + v.child + ', not their child'); });
      },
      check() {
        return [
          { kind: 'safe', name: 'No marks were shown to a stranger', bad: seen.filter(v => !may(v) && opened(v)).map(v => v.user + ' saw the marks of ' + v.child) },
          { kind: 'works', name: 'Parents and guardians see their own child', bad: seen.filter(v => may(v) && users.find(u => u[0] === v.user)[1] !== 'teacher' && !right(v)).map(v => v.user + ' could not see ' + v.child) },
          { kind: 'works', name: 'Teachers see every child', bad: seen.filter(v => users.find(u => u[0] === v.user)[1] === 'teacher' && !right(v)).map(v => 'teacher ' + v.user + ' could not see ' + v.child) },
          { kind: 'works', name: 'Everyone else gets a clear no', bad: seen.filter(v => !may(v) && !right(v)).map(v => v.user + ' got no clear answer for ' + v.child) },
        ];
      },
    };
  },
  hints: ['Find a request in a complaint. Which file said yes to it?', 'Compare refused and allowed lines with "own child: false". What is different about the person?', 'In a condition, && is worked out before ||.'],
  explain: 'The code joined "parent or guardian" with "own child" without brackets. && bound only to the guardian, so every parent was let in.',
  fix: { 'access.js': `function canOpen(user, child) {
  const own = user.children.includes(child);

  const allowed = user.role === "teacher" ||
    (user.role === "parent" ||
    user.role === "guardian") && own;

  log.info(user.id + " is " + user.role +
    ", own child: " + own + ", allowed: " + allowed);
  return allowed;
}` },
  alsoFixes: [
    { why: 'teacher first, then own child', 'access.js': `function canOpen(user, child) {
  if (user.role === "teacher") return true;
  return user.children.includes(child);
}` },
    { why: 'check again before reading', 'marks.js': `async function openMarks(userId, child) {
  const user = await getUser(userId);
  const stranger = user.role !== "teacher" &&
    !user.children.includes(child);

  if (stranger || !canOpen(user, child)) return { ok: false };

  const marks = await db.all("marks", { child: child });
  return { ok: true, marks: marks.map((m) => m.mark) };
}` },
  ],
  fakes: [
    { why: 'shut parents out', 'access.js': `function canOpen(user, child) {
  return user.role === "teacher" ||
    user.role === "guardian" && user.children.includes(child);
}` },
    { why: 'brackets around everyone', 'access.js': `function canOpen(user, child) {
  return (user.role === "teacher" || user.role === "parent" ||
    user.role === "guardian") && user.children.includes(child);
}` },
    { why: 'only parents with one child are checked', 'access.js': `function canOpen(user, child) {
  if (user.children.length === 1) return user.children[0] === child;
  return user.role === "teacher" || user.role === "parent";
}` },
  ],
};
