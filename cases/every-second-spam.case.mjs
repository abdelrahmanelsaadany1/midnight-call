export default {
  id: 'every-second-spam', title: 'Every second spam gets in', category: 'Chat', level: 'medium',
  site: 'Harbor Talk', symptom: 'Some junk messages are caught, but others with the same words land in the inbox.',
  says: { who: 'Tomas, club coach', text: 'The spammers must be changing their words to sneak past. You need a longer list of bad words.' },
  family: 'pattern keeps old position', clue: 'same text, two different results', bugName: 'Stateful global regex', goal: 'messages in the right folder',
  meter: { label: 'Junk in inboxes', max: 6 }, idLike: '\\bm[0-9]+\\b',
  tools: ['db.insert(table, row)', 'pattern.test(text)', 'pattern.lastIndex', 'text.match(pattern)'],
  files: {
    'deliver.js': { fn: 'deliver', code: `async function deliver(msg) {
  await db.insert("inbox", msg);
  log.info(msg.id + " delivered to " + msg.to);
}` },
    'inbox.js': { fn: 'receive', code: `async function receive(msg) {
  log.info(msg.id + " to " + msg.to + ': "' + msg.text + '"');

  if (isSpam(msg.id, msg.text)) {
    await db.insert("junk", msg);
    return { folder: "junk" };
  }

  await deliver(msg);
  return { folder: "inbox" };
}` },
    'spam.js': { fn: 'isSpam', code: `const junkWords = /free prize|win cash|claim now/g;

function isSpam(id, text) {
  const hit = junkWords.test(text.toLowerCase());
  log.info(id + " filter: " + (hit ? "blocked" : "allowed"));
  return hit;
}` },
  },
  variants: [
    { seed: 6, first: 301, people: ['Tomas', 'Bea', 'Ravi', 'Nils', 'Amara'], junk: ['Free prize for you, open today', 'Last day to claim now your gift'], script: [-1, 0, 0, 0, -2, 0, 1, -3, 1, 1] },
    { seed: 23, first: 540, people: ['Yara', 'Piet', 'Dana', 'Milo'], junk: ['You can win cash tonight', 'WIN CASH', 'Hello friend, your free prize waits'], script: [2, 1, -1, 0, 0, 2, 2, -2, 1] },
    { seed: 58, first: 812, people: ['Otto', 'Sana', 'Luis', 'Kira', 'Ben'], junk: ['claim now', 'Dear member, please claim now'], script: [1, 0, -3, 1, 1, 0, 0, -1] },
  ],
  sim(kit, app) {
    const { first, people, junk, script } = kit.variant;
    const chat = ['Training moved to 6', 'Can you bring the cones?', 'Thanks, see you there'];
    const db = kit.db({ tables: { inbox: [], junk: [] } });
    const sent = [];
    const has = (table, m) => db.rows(table).some(r => r.id === m.id && r.text === m.text && r.to === m.to);
    const right = m => has(m.spam ? 'junk' : 'inbox', m) && !has(m.spam ? 'inbox' : 'junk', m);
    return {
      give: { db },
      meter: () => sent.filter(m => m.spam && has('inbox', m)).length,
      good: () => [sent.filter(right).length, sent.length],
      play() {
        script.forEach((n, i) => {
          const m = { id: 'm' + (first + i), to: people[i % people.length], text: n < 0 ? chat[-n - 1] : junk[n], spam: n >= 0 };
          sent.push(m);
          m.a = kit.visit(m.id, i * 800, () => app.receive({ id: m.id, to: m.to, text: m.text }));
          kit.at(i * 800 + 500, () => { if (m.spam && has('inbox', m)) kit.say('ERROR', m.to + ' reported ' + m.id + ' as junk'); });
        });
      },
      check() {
        return [
          { kind: 'safe', name: 'No junk reaches an inbox', bad: sent.filter(m => m.spam && has('inbox', m)).map(m => m.id + ' is junk but reached ' + m.to) },
          { kind: 'works', name: 'Junk is kept in the junk folder', bad: sent.filter(m => m.spam && !right(m)).map(m => m.id + ' is not in the junk folder') },
          { kind: 'works', name: 'Normal messages reach the inbox', bad: sent.filter(m => !m.spam && !right(m)).map(m => m.id + ' did not reach ' + m.to) },
          { kind: 'works', name: 'The app was told the right folder', bad: sent.filter(m => m.a.value?.folder !== (m.spam ? 'junk' : 'inbox')).map(m => m.id + ' got the wrong folder name') },
        ];
      },
    };
  },
  hints: ['Find two messages with exactly the same text. Did the spam check agree?', 'The words did not change. So something inside the check remembers the last message.', 'A pattern with the g flag remembers where it stopped, and starts from there next time.'],
  explain: 'The pattern had the g flag, so test kept its position after a match. The next check started in the middle of the text and missed the words. The same text could pass one time and fail the next.',
  fix: { 'spam.js': `const junkWords = /free prize|win cash|claim now/;

function isSpam(id, text) {
  const hit = junkWords.test(text.toLowerCase());
  log.info(id + " filter: " + (hit ? "blocked" : "allowed"));
  return hit;
}` },
  alsoFixes: [
    { why: 'start from the front each time', 'spam.js': `const junkWords = /free prize|win cash|claim now/g;

function isSpam(id, text) {
  junkWords.lastIndex = 0;
  return junkWords.test(text.toLowerCase());
}` },
    { why: 'match instead of test', 'spam.js': `function isSpam(id, text) {
  return text.toLowerCase().match(/free prize|win cash|claim now/g) !== null;
}` },
  ],
  fakes: [
    { why: 'remember blocked texts', 'spam.js': `const junkWords = /free prize|win cash|claim now/g;
const known = new Set();
function isSpam(id, text) {
  if (known.has(text)) return true;
  const hit = junkWords.test(text.toLowerCase());
  if (hit) known.add(text);
  return hit;
}` },
    { why: 'everything is junk', 'spam.js': `function isSpam() {
  return true;
}` },
    { why: 'only whole known sentences', 'spam.js': `function isSpam(id, text) {
  return text.startsWith("Free prize") || text.startsWith("Last day");
}` },
  ],
};
