// Night Shift engine. engine() must be self-contained: its TEXT is what runs, in a browser Worker and in Node.
export function engine(host) {
  const Real = { Date, Math, clone: structuredClone.bind(globalThis), Channel: MessageChannel, later: setTimeout.bind(globalThis) };
  const LIMIT = { lines: 1500, events: 20000 };

  // 1. Take dangerous globals away before player code is compiled.
  const KEEP = new Set(('Object Function Array Number Boolean String Symbol BigInt Date Promise RegExp Error AggregateError EvalError RangeError ' +
    'ReferenceError SyntaxError TypeError URIError Math JSON Reflect Proxy Map Set WeakMap WeakSet WeakRef ArrayBuffer DataView Uint8Array Int32Array ' +
    'Float64Array Intl globalThis undefined NaN Infinity isNaN isFinite parseInt parseFloat eval encodeURIComponent decodeURIComponent encodeURI ' +
    'decodeURI constructor hasOwnProperty isPrototypeOf propertyIsEnumerable toString valueOf toLocaleString __proto__ __defineGetter__ ' +
    '__defineSetter__ __lookupGetter__ __lookupSetter__').split(' '));
  function sweep() {
    for (let o = globalThis; o && o !== Object.prototype; o = Object.getPrototypeOf(o))
      for (const n of Object.getOwnPropertyNames(o)) if (host.drop ? host.drop.includes(n) : !KEEP.has(n)) try { delete o[n]; } catch {}
  }

  // 2. One simulated night. Time moves only when all promise work at this moment is finished.
  async function night(c, files, variant) {
    let now = c.start || 0, seq = 0, seed = variant.seed >>> 0, stop = '', events = 0;
    const until = now + (c.lasts || 60000), heap = [], lines = [], answers = [], lost = [];
    const chan = new Real.Channel(), waiting = [];
    chan.port1.onmessage = () => waiting.shift()();
    const settle = () => new Promise(r => { waiting.push(r); chan.port2.postMessage(0); });
    const random = () => { let t = seed += 0x6D2B79F5; t = Real.Math.imul(t ^ t >>> 15, t | 1); t ^= t + Real.Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const at = (t, fn) => { const e = { t: Real.Math.max(now, t), n: seq++, fn }; heap.push(e); return e; };
    const sleep = ms => new Promise(r => at(now + (+ms || 0), r));
    const cancel = e => { const i = heap.indexOf(e); if (i >= 0) heap.splice(i, 1); };
    const took = ms => Array.isArray(ms) ? ms[0] + Real.Math.floor(random() * (ms[1] - ms[0] + 1)) : ms;
    const text = v => typeof v === 'string' ? v : v instanceof Error ? v.message : JSON.stringify(v);
    let meter = () => 0;
    const emit = (lv, src, ...a) => {
      if (stop) return;
      if (lines.length >= LIMIT.lines) { stop = 'too many log lines'; return; }
      lines.push({ t: now, lv, src, text: a.map(text).join(' ').slice(0, 300), m: meter() });
    };
    host.onLost(e => lost.push(e));

    // 3. Fake services. Each keeps its own truth, which player code can reach only through the service.
    const kit = {
      variant, random, sleep, now: () => now, at: (ms, fn) => at((c.start || 0) + ms, fn),
      say: (lv, text) => emit(lv, 'site', text),
      db({ tables, ms = [15, 35], pool = 0 }) {
        const T = {}; let used = 0; const locks = new Map();
        for (const n in tables) T[n] = new Map(tables[n].map(r => [r.id, Real.clone(r)]));
        const table = n => { if (!T[n]) throw Error('no table named ' + n); return T[n]; };
        const fits = (r, w) => Object.keys(w || {}).every(k => r[k] === w[k]);
        const calls = file => ({
          async find(t, id) { await sleep(took(ms)); const r = table(t).get(id); return r ? Real.clone(r) : null; },
          async all(t, where) { await sleep(took(ms)); return [...table(t).values()].filter(r => fits(r, where)).map(r => Real.clone(r)); },
          async insert(t, row) { row = Real.clone(row); await sleep(took(ms)); if (table(t).has(row.id)) throw Error('duplicate id ' + row.id + ' in ' + t); table(t).set(row.id, row); },
          // Changes the row only if it still matches onlyIf. Returns how many rows changed: 0 or 1.
          async update(t, id, change, onlyIf) { change = Real.clone(change); await sleep(took(ms)); const r = table(t).get(id); if (!r || !fits(r, onlyIf)) return 0; Object.assign(r, change); return 1; },
          async remove(t, id) { await sleep(took(ms)); return table(t).delete(id) ? 1 : 0; },
          async lock(key) { while (locks.has(key)) await locks.get(key); let free; locks.set(key, new Promise(r => free = r)); return () => { locks.delete(key); free(); }; },
        });
        return {
          rows: t => [...T[t].values()].map(r => Real.clone(r)), used: () => used,
          for: file => !pool ? calls(file) : { async open() {
            if (used >= pool) { emit('ERROR', file, 'no free database connection, ' + pool + ' of ' + pool + ' in use'); throw Error('no free database connection'); }
            used++; let live = true; const o = calls(file);
            for (const k in o) { const f = o[k]; o[k] = (...a) => { if (!live) throw Error('this connection is already closed'); return f(...a); }; }
            o.close = async () => { if (live) { live = false; used--; } }; return o;
          } },
        };
      },
      cache({ ms = [1, 3] } = {}) {
        const M = new Map(), get = k => { const e = M.get(k); if (e && e.end <= now) { M.delete(k); return; } return e; };
        return { keys: () => [...M.keys()], for: () => ({
          async get(k) { await sleep(took(ms)); const e = get(k); return e ? Real.clone(e.v) : null; },
          async set(k, v, ttl) { v = Real.clone(v); await sleep(took(ms)); M.set(k, { v, end: ttl ? now + ttl : Infinity }); },
          async setIfNew(k, v, ttl) { await sleep(took(ms)); if (get(k)) return false; M.set(k, { v: Real.clone(v), end: ttl ? now + ttl : Infinity }); return true; },
          async remove(k) { await sleep(took(ms)); M.delete(k); } }) };
      },
      // At-least-once: a message whose handler throws, or is too slow, comes again.
      queue({ ms = [5, 15], again = 1000, tries = 5 }, handler) {
        const dead = []; let left = 0;
        const deliver = (m, n) => at(now + took(ms), () => {
          let done = false; const retry = () => { if (done) return; done = true; if (n >= tries) { left--; dead.push(m); } else deliver(m, n + 1); };
          const timer = at(now + again, retry);
          Promise.resolve().then(() => handler(Real.clone(m), n)).then(() => { if (!done) { done = true; left--; cancel(timer); } }, () => { cancel(timer); retry(); });
        });
        return { dead, left: () => left, for: () => ({ async push(m) { left++; deliver(Real.clone(m), 1); } }) };
      },
      // Another company's API. plan(args, callNumber) returns {ms, fail, silent}. silent: it did the work, but the answer is lost.
      remote({ ms = [40, 90], plan = () => ({}), work }) {
        const ledger = []; let n = 0;
        const call = async a => { a = Real.clone(a); const p = plan(a, ++n) || {}; await sleep(p.ms ?? took(ms)); if (p.fail) throw Error(p.fail);
          const out = work(a, ledger); if (p.silent) throw Error(p.silent); return Real.clone(out); };
        return { ledger, for: () => call };
      },
      // One visitor. The answer is recorded by the engine, not by player code.
      visit(who, ms, fn) {
        const a = { who, start: 0, end: null, value: undefined, error: null }; answers.push(a);
        kit.at(ms, () => { a.start = now; new Promise(r => r(fn())).then(v => { a.value = Real.clone(v ?? null); }, e => { a.error = String(e && e.message || e); emit('ERROR', 'site', who + ': ' + a.error); }).then(() => { a.end = now; }); });
        return a;
      },
    };

    // 4. Build the three files. They see each other, the services, a fake clock, and nothing else.
    const api = {}, names = Object.keys(c.files).map(f => [f, c.files[f].fn]), world = c.sim(kit, api);
    meter = world.meter || meter;
    let FakeDate = class extends Real.Date { constructor(...a) { a.length ? super(...a) : super(now); } static now() { return now; } };
    // The fake server lives in UTC, so a case gives the same result in every country.
    FakeDate = (Base => { const F = class Date extends Base { constructor(...a) { if (a.length > 1) super(Base.UTC(...a)); else if (a.length === 1 && typeof a[0] === 'string' && /T\d/.test(a[0]) && !/(Z|[+-]\d\d:?\d\d)$/.test(a[0])) super(a[0] + 'Z'); else super(...a); } };
      for (const k of ['FullYear', 'Month', 'Date', 'Hours', 'Minutes', 'Seconds', 'Milliseconds', 'Day']) { F.prototype['get' + k] = Base.prototype['getUTC' + k]; if (k !== 'Day') F.prototype['set' + k] = Base.prototype['setUTC' + k]; }
      F.prototype.getTimezoneOffset = () => 0; F.prototype.toString = Base.prototype.toISOString; return F; })(FakeDate);
    const FakeMath = Object.create(Real.Math, { random: { value: random } });
    for (const [file, fn] of names) {
      const log = { info: (...a) => emit('INFO', file, ...a), warn: (...a) => emit('WARN', file, ...a), error: (...a) => emit('ERROR', file, ...a) }; log.log = log.info;
      const scope = { log, console: log, sleep, structuredClone: v => Real.clone(v), performance: { now: () => now - (c.start || 0) }, Date: FakeDate, Math: FakeMath, setTimeout: (f, ms, ...a) => at(now + (+ms || 0), () => f(...a)), clearTimeout: e => e && (e.off = true, cancel(e)), setInterval: (f, ms, ...a) => { const h = at(now + Real.Math.max(1, +ms || 0), function tick() { if (h.off) return; f(...a); if (h.off) return; h.t = now + Real.Math.max(1, +ms || 0); h.n = seq++; heap.push(h); }); return h; }, clearInterval: e => e && (e.off = true, cancel(e)),
        crypto: { randomUUID: () => 'id-' + Real.Math.floor(random() * 1e9).toString(36) } };
      for (const s in world.give) scope[s] = world.give[s].for ? world.give[s].for(file) : world.give[s];
      for (const [, o] of names) if (o !== fn) scope[o] = (...a) => api[o](...a);
      if (/\bimport\s*\(/.test(files[file])) return { built: false, file, msg: 'import() is not available here' };
      try {
        api[fn] = new Function(...Object.keys(scope), '"use strict";return(()=>{' + files[file].replace(/^export\s+(default\s+)?(?=(async\s+)?function|const|let|class)/gm, '') + '\n;return typeof ' + fn + '==="function"?' + fn + ':null})()\n//# sourceURL=' + file)(...Object.values(scope));
        if (!api[fn]) throw Error('the function ' + fn + ' is missing');
      } catch (x) { return { built: false, file, msg: String(x && x.message || x) }; }
    }

    // 5. Run, then judge the truth. Log lines are never judged.
    world.play(kit);
    await settle();
    while (heap.length && !stop) {
      let i = 0; for (let j = 1; j < heap.length; j++) if (heap[j].t < heap[i].t || heap[j].t === heap[i].t && heap[j].n < heap[i].n) i = j;
      const e = heap.splice(i, 1)[0];
      if (e.t > until) break;
      if (++events > LIMIT.events) { stop = 'too much work: is something repeating forever?'; break; }
      now = e.t; try { e.fn(); } catch (x) { lost.push(x); }
      await settle();
    }
    await new Promise(r => Real.later(r, 0)); await new Promise(r => Real.later(r, 0));   // lost promises are reported late by browsers
    for (const x of lost) emit('ERROR', 'server', 'an error nobody caught: ' + (x && x.message || x));
    chan.port1.close();
    const checks = [{ kind: 'works', name: 'Every visitor got an answer', bad: answers.filter(a => a.end === null).map(a => a.who + ' is still waiting') }, { kind: 'works', name: 'Nobody waited too long', bad: answers.filter(a => a.end !== null && a.end - a.start > (c.slowest || 10000)).map(a => a.who + ' waited ' + Real.Math.round((a.end - a.start) / 1000) + ' seconds') }, ...world.check(answers)];
    if (stop) checks.push({ kind: 'safe', name: 'The server stayed up', bad: [stop] });
    const g = world.good ? world.good(answers) : [0, 0];
    return { built: true, pass: checks.every(k => !k.bad.length), checks, lines, good: g[0], total: g[1], ended: now, events };
  }

  host.send({ ready: true });
  host.onStart(async ({ files, variants }, c) => {
    sweep(); const runs = [];
    for (const v of variants) { let r; try { r = await night(c, files, v); } catch (x) { r = { built: false, file: 'the case', msg: String(x && x.message || x) }; } if (!r.built) return host.send(r); runs.push(r); if (!r.pass) break; }
    host.send({ built: true, pass: runs.every(r => r.pass), runs });
  });
}

export const simText = c => { const s = c.sim.toString(); return 'function ' + s.replace(/^(function\s*)?sim/, 'sim'); };
export const source = (c, boot) => `const c=${JSON.stringify({ files: c.files, start: c.start, lasts: c.lasts, slowest: c.slowest })};c.sim=(${typeof c.sim==='string'?c.sim:simText(c)});(${engine})((()=>{${boot}})())`;
export const BROWSER_BOOT = `const send=self.postMessage.bind(self);let lost=()=>{};self.addEventListener('unhandledrejection',e=>{e.preventDefault();lost(e.reason)});return{send,onStart:f=>self.addEventListener('message',e=>f(e.data,c),{once:true}),onLost:f=>{lost=f}}`;
// Node itself needs some globals (Buffer, TextDecoder), so here only a short list is removed. The browser removes all but KEEP.
export const NODE_BOOT = `const p=require('node:worker_threads').parentPort;let lost=()=>{};process.on('unhandledRejection',e=>lost(e));return{drop:'process require module exports fetch WebSocket EventSource Worker MessageChannel BroadcastChannel postMessage setTimeout setInterval setImmediate queueMicrotask WebAssembly structuredClone navigator'.split(' '),send:m=>p.postMessage(m),onStart:f=>p.once('message',m=>f(m,c)),onLost:f=>{lost=f}}`;
