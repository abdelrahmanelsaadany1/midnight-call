export default {
  id: 'second-number-shown', title: 'One number hidden, one not', category: 'Chat', level: 'easy',
  site: 'Parcel Porch', symptom: 'Phone numbers that should be hidden can still be seen in some messages.',
  says: { who: 'Marek, seller', text: 'I always check the preview and mine looked broken today. I think the preview is showing the wrong text.' },
  family: 'only first match replaced', clue: 'one number hidden, next one not', bugName: 'First-match-only replace', goal: 'messages safe to read',
  meter: { label: 'Phone numbers left visible', max: 6 }, idLike: '\\bm[0-9]+\\b',
  tools: ['db.insert(table, row)', 'text.replace(find, put)', 'text.match(pattern)'],
  files: {
    'mask.js': { fn: 'hideNumbers', code: `function hideNumbers(id, text) {
  const clean = text.replace(/555-[0-9]{4}/, "***-****");
  log.info(id + " after masking: " + clean);
  return clean;
}` },
    'preview.js': { fn: 'preview', code: `function preview(id, text) {
  if (/555-[0-9]{4}/.test(text)) {
    log.error(id + ": private number visible in preview");
  } else {
    log.info(id + " preview ready");
  }
  return text;
}` },
    'send.js': { fn: 'send', code: `async function send(id, from, text) {
  log.info(id + " from " + from + ": " + text);
  const clean = await hideNumbers(id, text);
  await db.insert("messages", { id, from, text: clean });
  return { ok: true, preview: await preview(id, clean) };
}` },
  },
  variants: [
    { seed: 3, messages: [['m41', 'Marek', 'Is the lamp still there?'], ['m42', 'Sofia', 'Yes, call 555-0101 after 6'], ['m43', 'Marek', 'Call 555-0134 or 555-0177'], ['m44', 'Deniz', 'Gate 12, floor 3, bring 40 coins'], ['m45', 'Sofia', 'Home 555-0150, shop 555-0162'], ['m46', 'Deniz', 'My number is 555-0188']] },
    { seed: 27, messages: [['m70', 'Ana', '555-0112, 555-0113 or 555-0114'], ['m71', 'Joel', 'Box 4417 is yours'], ['m72', 'Ana', 'Text 555-0190 please'], ['m73', 'Priya', 'Try 555-0121 then 555-0122']] },
    { seed: 64, messages: [['m15', 'Kofi', 'Meet at 10:30, stall 555'], ['m16', 'Lena', '555-0133 is mum, 555-0144 is me'], ['m17', 'Kofi', 'ok'], ['m18', 'Lena', 'New one: 555-0155'], ['m19', 'Omar', 'a 555-0166 b 555-0167 c 555-0168 d 555-0169']] },
  ],
  sim(kit, app) {
    const { messages } = kit.variant;
    const db = kit.db({ tables: { messages: [] } });
    const sent = [];
    const numbers = t => String(t).match(/555-[0-9]{4}/g) || [];
    const hidden = (before, after) => {
      const parts = before.split(/555-[0-9]{4}/).map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
      return new RegExp('^' + parts.join('(?:555-[*xX#]{4}|[^0-9]{1,24})') + '$').test(after);
    };
    const stored = id => db.rows('messages').find(r => r.id === id);
    return {
      give: { db },
      meter: () => db.rows('messages').reduce((n, r) => n + numbers(r.text).length, 0),
      good: () => [sent.filter(m => stored(m.id) && hidden(m.text, stored(m.id).text)).length, sent.length],
      play() {
        messages.forEach(([id, from, text], i) => {
          const m = { id, from, text };
          m.a = kit.visit(id, i * 700, () => app.send(id, from, text));
          sent.push(m);
        });
      },
      check() {
        return [
          { kind: 'safe', name: 'No phone number can be read', bad: db.rows('messages').filter(r => numbers(r.text).length).map(r => r.id + ' still shows ' + numbers(r.text)[0]) },
          { kind: 'works', name: 'Every message arrived with its other words', bad: sent.filter(m => !stored(m.id) || stored(m.id).from !== m.from || !hidden(m.text, stored(m.id).text)).map(m => m.id + ' was lost or its text was damaged') },
          { kind: 'works', name: 'Each sender got a preview of the saved message', bad: sent.filter(m => !m.a.value?.ok || !stored(m.id) || m.a.value.preview !== stored(m.id).text).map(m => m.id + ' has no correct preview') },
        ];
      },
    };
  },
  hints: ['Read the messages that got an ERROR. How many phone numbers did each one have?', 'Compare the text before masking with the text after it, number by number.', 'replace with a plain pattern stops after the first match, unless it is told to keep going.'],
  explain: 'replace changed only the first phone number it found. A pattern needs the g flag to change every match. The preview was right: it showed what was really saved.',
  fix: { 'mask.js': `function hideNumbers(id, text) {
  const clean = text.replace(/555-[0-9]{4}/g, "***-****");
  log.info(id + " after masking: " + clean);
  return clean;
}` },
  alsoFixes: [
    { why: 'replaceAll', 'mask.js': `function hideNumbers(id, text) {
  return text.replaceAll(/555-[0-9]{4}/g, "[number hidden]");
}` },
    { why: 'mask again until none is left', 'send.js': `async function send(id, from, text) {
  let clean = text;
  while (/555-[0-9]{4}/.test(clean)) clean = await hideNumbers(id, clean);
  await db.insert("messages", { id, from, text: clean });
  return { ok: true, preview: await preview(id, clean) };
}` },
  ],
  fakes: [
    { why: 'replace twice', 'mask.js': `function hideNumbers(id, text) {
  const find = /555-[0-9]{4}/;
  return text.replace(find, "***-****").replace(find, "***-****");
}` },
    { why: 'remove every digit', 'mask.js': `function hideNumbers(id, text) {
  return text.replace(/[0-9]/g, "*");
}` },
    { why: 'hide it only in the preview', 'preview.js': `function preview(id, text) {
  return text.replace(/555-[0-9]{4}/g, "***-****");
}` },
    { why: 'throw messages with two numbers away', 'send.js': `async function send(id, from, text) {
  const clean = await hideNumbers(id, text);
  if (/555-[0-9]{4}/.test(clean)) return { ok: true, preview: "" };
  await db.insert("messages", { id, from, text: clean });
  return { ok: true, preview: await preview(id, clean) };
}` },
  ],
};
