// node gate.mjs <id> [<id>...] | all     The automatic test every case must pass. Add --log to print the original night.
import { Worker } from 'node:worker_threads';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { source, NODE_BOOT } from './src/engine.mjs';
const here = new URL('./cases/', import.meta.url), args = process.argv.slice(2), showLog = args.includes('--log');
let ids = args.filter(a => !a.startsWith('--')); if (ids[0] === 'all') ids = fs.readdirSync(here).filter(f => f.endsWith('.case.mjs')).map(f => f.slice(0, -9));
export const CATS = ['Shops', 'Tickets', 'Food', 'Banking', 'Health', 'Travel', 'Games', 'Chat', 'School', 'Smart home'];
function changed(a, b) { a = a.split('\n'); b = b.split('\n'); const L = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) L[i][j] = a[i].trim() === b[j].trim() ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  return Math.max(a.length, b.length) - L[0][0]; }
async function gate(id) {
  const c = (await import(new URL(id + '.case.mjs', here))).default, bad = [], notes = [], base = Object.fromEntries(Object.entries(c.files || {}).map(([f, x]) => [f, x.code]));
  const need = (ok, msg) => { if (!ok) bad.push(msg); };
  // 1. The data
  need(c.id === id, 'id must equal the file name'); need(CATS.includes(c.category), 'unknown category ' + c.category); need(['easy', 'medium', 'hard'].includes(c.level), 'level');
  for (const k of ['title', 'site', 'symptom', 'explain', 'family', 'clue', 'bugName', 'goal', 'idLike']) need(typeof c[k] === 'string' && c[k], 'missing ' + k);
  need(c.says?.who && c.says?.text, 'missing says'); need(c.meter?.label && c.meter?.max > 0, 'missing meter {label,max}'); need(Array.isArray(c.tools) && c.tools.length, 'missing tools');
  need(c.hints?.length === 3, 'exactly 3 hints'); need(c.title.length <= 34, 'title over 34 characters'); need((c.alsoFixes?.length || 0) >= 2, 'at least 2 alsoFixes'); need((c.fakes?.length || 0) >= (c.level === 'hard' ? 3 : 2), 'too few fakes'); need(c.variants?.length === 3, 'exactly 3 variants');
  const names = Object.keys(c.files || {}); need(names.length === 3, 'exactly 3 files'); need(names.join() === [...names].sort().join(), 'files must be alphabetical');
  for (const f of names) { need(f.length <= 14, f + ': file name over 14 characters'); base[f].split('\n').forEach((l, i) => need(l.length <= 64, f + ':' + (i + 1) + ' is over 64 characters')); need(base[f].split('\n').length <= 26, f + ' is over 26 lines'); need(!/BUG|FIXME|TODO/.test(base[f]), f + ' gives the bug away'); }
  const player = [c.title, c.site, c.symptom, c.says?.text, c.goal, c.meter?.label, ...(c.tools || [])].join(' '); need(!/[\u2014]/.test(player + c.explain + c.hints?.join()), 'no long dashes');
  const cause = Object.keys(c.fix || {}); for (const f of cause) need(!(c.symptom + c.says?.text + c.title).includes(f), 'the story names the guilty file ' + f);
  const size = cause.reduce((n, f) => n + changed(base[f], c.fix[f]), 0), max = { easy: 2, medium: 5, hard: 8 }[c.level]; need(size >= 1 && size <= max, 'the fix changes ' + size + ' lines, the limit for ' + c.level + ' is ' + max);
  if (names.length !== 3) return { id, bad, notes };
  // 2. The behaviour
  const run = (change = {}, variants = c.variants) => new Promise(done => { const { why, ...files } = change, w = new Worker(source(c, NODE_BOOT), { eval: true }); let k = setTimeout(() => end({ built: false, msg: 'the worker did not start' }), 8000);
    const end = r => { clearTimeout(k); w.terminate(); done(r); }; w.on('error', e => end({ built: false, msg: 'worker error ' + e.message }));
    w.on('message', m => { if (m.ready) { clearTimeout(k); k = setTimeout(() => end({ built: false, msg: 'stopped after 2.5 s' }), variants.length > 5 ? 9000 : 2500); w.postMessage({ files: { ...base, ...files }, variants }); } else end(m); }); });
  const why = r => !r.built ? (r.file || '') + ' ' + r.msg : r.runs.at(-1).checks.filter(k => k.bad.length).map(k => k.name + ' [' + k.bad.length + ', e.g. ' + k.bad[0] + ']').join('; ');
  const expect = async (name, change, pass, variants) => { const r = await run(change, variants), ok = !!r.pass === pass && r.built; need(ok, name + ' should ' + (pass ? 'pass' : 'fail') + ' but ' + (r.pass ? 'passed' : 'failed: ' + why(r))); notes.push((r.pass ? 'pass ' : 'fail ') + name + (r.pass ? '' : ' -> ' + why(r))); return r; };
  const first = await expect('original', {}, false);
  if (first.built) { const n = first.runs[0], L = n.lines; need(!n.pass, 'the FIRST (shown) night must already fail');
    need(L.length >= 10 && L.length <= 130, 'the shown night has ' + L.length + ' log lines, wanted 10 to 130'); need(L.some(l => l.lv === 'ERROR'), 'the shown night needs at least one ERROR line'); need(Math.max(...L.map(l => l.m)) > 0, 'the meter never moves');
    need(n.total > 0 && n.good < n.total, 'good() must return [n, total] with n < total for the original'); const seen = new Set(L.flatMap(l => l.text.match(new RegExp(c.idLike, 'g')) || [])); need(seen.size >= 2, 'idLike finds ' + seen.size + ' ids, wanted 2 or more');
    for (const f of names) need(L.some(l => l.src === f), f + ' never logs anything in the shown night');
    if (showLog) for (const l of L) console.log(new Date(l.t).toISOString().slice(11, 23), l.lv.padEnd(5), l.src.padEnd(14), l.text, '| meter', l.m); }
  const good = await expect('reference fix', c.fix, true); if (good.built) for (const n of good.runs) need(n.good === n.total, 'after the fix good() is ' + n.good + ' of ' + n.total);
  for (const f of c.alsoFixes || []) await expect('other fix: ' + f.why, f, true);
  for (const f of c.fakes || []) await expect('fake: ' + f.why, f, false);
  for (const f of names) await expect('auto: ' + c.files[f].fn + ' does nothing', { ...c.fix, [f]: `async function ${c.files[f].fn}() {}` }, false);
  const quiet = files => Object.fromEntries(Object.entries({ ...base, ...files }).map(([f, s]) => [f, 'const log={info(){},warn(){},error(){}};\n' + s]));
  await expect('auto: original without logs', quiet({}), false); await expect('auto: fix without logs', quiet(c.fix), true);
  await expect('auto: fix on 30 unseen seeds', c.fix, true, Array.from({ length: 30 }, (_, i) => ({ ...c.variants[i % 3], seed: 1000 + i })));
  const hash = r => createHash('sha256').update(JSON.stringify(r)).digest('hex').slice(0, 12), hs = new Set([hash(first)]); for (let i = 0; i < 4; i++) hs.add(hash(await run())); need(hs.size === 1, 'results differ between runs');
  const t = performance.now(); await run(c.fix); const ms = performance.now() - t; need(ms < 1500, 'one deploy took ' + Math.round(ms) + ' ms');
  return { id, bad, notes, family: c.family, clue: c.clue, category: c.category, level: c.level };
}
const done = []; let ok = 0;
for (const id of ids) { let r; try { r = await gate(id); } catch (e) { r = { id, bad: ['crashed: ' + e.stack.split('\n').slice(0, 3).join(' | ')], notes: [] }; } done.push(r); if (!r.bad.length) ok++;
  console.log((r.bad.length ? 'NOT READY ' : 'READY     ') + id); if (ids.length < 4) for (const n of r.notes) console.log('     ' + n); for (const b of r.bad) console.log('   X ' + b); }
if (ids.length > 6) { const pairs = {}; for (const r of done) (pairs[r.family + ' + ' + r.clue] ??= []).push(r.id); for (const p in pairs) if (pairs[p].length > 2) console.log('TOO SIMILAR', p, pairs[p].join()); console.log(ok + ' of ' + ids.length + ' ready'); }
process.exit(ok === ids.length ? 0 : 1);
