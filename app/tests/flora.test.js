'use strict';
/* Stufe 9 B: Erzeuger "Strauß" (makeflora.js): Determinismus, Vielfalt, Teilarten, Zähler, Kreuzen, SVG */
const test = require('node:test');
const assert = require('node:assert');
const M = require('../makers.js');
const F = require('../makeflora.js');

const build = (p, seed, W, H) => M.model('strauss', p || {}, seed, W || 1067, H || 1600, true);
const json = m => JSON.stringify(m);
const ARTS = F.ART_IDS;

test('Erzeuger ist angemeldet: Familie wuchs, animiert, 7 Regler plus Textfeld Blüten-Wort', () => {
  const d = M.get('strauss');
  assert.ok(d); assert.strictEqual(d.family, 'wuchs'); assert.strictEqual(d.animated, true); assert.strictEqual(d.code, 'ST');
  assert.ok(d.params.filter(q => !q.hidden).length <= 8); assert.strictEqual(d.params.filter(q => q.type !== 'txt').length, 7);
  assert.strictEqual(typeof d.live, 'function'); assert.strictEqual(M.isLive('strauss', { wind: 'off' }), false); assert.strictEqual(M.isLive('strauss', { wind: 'soft' }), true);
  assert.deepStrictEqual(M.list('wuchs').map(x => x.id).includes('strauss'), true);
});

test('gleicher Startwert ergibt dasselbe Modell, je Art', () => {
  ARTS.forEach(a => { assert.strictEqual(json(build({ art: a }, 5)), json(build({ art: a }, 5)), a); });
});

test('10 Startwerte ergeben deutlich verschiedene Modelle', () => {
  ARTS.forEach(a => {
    const sig = [];
    for (let s = 1; s <= 10; s++) {
      const m = build({ art: a }, s), stems = m.parts.filter(o => o.part === 'stem' && o.parent < 0);
      sig.push(m.counts.stems + '|' + m.counts.flowers + '|' + m.counts.leaves + '|' + stems.map(o => Math.round(o.pts[o.pts.length - 2] / 8) + ',' + Math.round(o.pts[o.pts.length - 1] / 8)).join(';'));
    }
    assert.strictEqual(new Set(sig).size, 10, a + ': Startwerte zu ähnlich');
    const a1 = build({ art: a }, 1), a2 = build({ art: a }, 2); assert.notStrictEqual(json(a1), json(a2));
  });
});

test('jedes Modell hat alle Teilarten, Zeiten sind gültig', () => {
  ARTS.forEach(a => { for (let s = 1; s <= 10; s++) {
    const m = build({ art: a }, s), parts = new Set(m.parts.map(o => o.part));
    ['stem', 'leaf', 'bud', 'flower', 'center'].forEach(k => assert.ok(parts.has(k), a + ' ' + s + ' ohne ' + k));
    m.parts.forEach(o => {
      assert.ok(o.a0 >= 0 && o.a1 <= 1 && o.a0 < o.a1, a + ' Zeitfenster ' + o.part + ' ' + o.a0 + ' ' + o.a1);
      assert.ok(Number.isFinite(o.dir), 'dir');
    });
    assert.ok(m.counts.flowers >= 1 && m.counts.buds >= 1);
  } });
});

test('Reihenfolge der Phasen: Stängel vor Blättern vor Knospen vor Blüten', () => {
  const m = build({ art: 'lily' }, 4), mean = k => { const l = m.parts.filter(o => o.part === k); return l.reduce((s, o) => s + o.a0, 0) / l.length; };
  assert.ok(mean('stem') < mean('leaf') && mean('leaf') < mean('bud') && mean('bud') < mean('flower'));
});

test('info() zählt bei prog 0, 0,5, 1', () => {
  const d = M.get('strauss');
  ARTS.forEach(a => {
    const m = build({ art: a }, 3), p = M.norm('strauss', { art: a });
    const i0 = d.info(m, p, 0), i5 = d.info(m, p, 0.5), i1 = d.info(m, p, 1);
    assert.match(i0, /^Keimen · 0 Stängel/);
    assert.match(i5, /^(Blätter|Knospen) · \d+ Stängel/);
    assert.match(i1, /^Blüte · \d+ Stängel/);
    const n = (s, w) => { const x = new RegExp('(\\d+) ' + w).exec(s); return x ? +x[1] : 0; };
    assert.strictEqual(n(i1, 'Stängel'), m.counts.stems);
    assert.strictEqual(n(i1, 'Blätter'), m.counts.leaves);
    assert.strictEqual(n(i1, 'Blüten'), m.counts.flowers);
    assert.ok(n(i5, 'Blätter') > 0 && n(i5, 'Blätter') <= m.counts.leaves, a + ' Blätter bei 0,5');
    assert.ok(n(d.info(m, p, 0.3), 'Blätter') < m.counts.leaves, a + ' Blätter bei 0,3');
    assert.ok(n(i5, 'Blüten') < n(i1, 'Blüten') || n(i1, 'Blüten') === 0);
    let prev = 0; for (let k = 0; k <= 20; k++) { const c = n(d.info(m, p, k / 20), 'Blätter'); assert.ok(c >= prev); prev = c; }
  });
});

test('Kreuzen: Mischanteil 0 = Art A, 1 = Art B', () => {
  for (let s = 1; s <= 4; s++) {
    const a = build({ art: 'lily' }, s), b = build({ art: 'cherry' }, s);
    const x0 = build({ art: 'lily', cross: 'cherry', mix: 0 }, s), x1 = build({ art: 'lily', cross: 'cherry', mix: 1 }, s);
    const strip = m => { const c = Object.assign({}, m); delete c.cross; delete c.mix; delete c.art; return json(c); };
    assert.strictEqual(strip(x0), strip(a)); assert.strictEqual(strip(x1), strip(b));
    const half = build({ art: 'lily', cross: 'cherry', mix: 0.5 }, s);
    assert.notStrictEqual(strip(half), strip(a)); assert.notStrictEqual(strip(half), strip(b));
  }
  assert.strictEqual(json(build({ art: 'tulip', cross: 'none', mix: 0.9 }, 2)).replace(/"mix":[\d.]+/, ''), json(build({ art: 'tulip' }, 2)).replace(/"mix":[\d.]+/, ''));
});

test('Regler wirken: Fülle, Spreizung, Farbe', () => {
  const a = build({ art: 'meadow', full: 0.2 }, 6), b = build({ art: 'meadow', full: 0.9 }, 6);
  assert.ok(b.counts.stems > a.counts.stems && b.counts.leaves > a.counts.leaves);
  const w = m => { const xs = m.parts.filter(o => o.part === 'stem' && o.parent < 0).map(o => o.pts[o.pts.length - 2]); return Math.max(...xs) - Math.min(...xs); };
  assert.ok(w(build({ art: 'lily', spread: 0.9 }, 2)) > w(build({ art: 'lily', spread: 0.1 }, 2)) * 1.5);
  assert.notDeepStrictEqual(build({ art: 'lily', pal: 'sun' }, 2).pal.petals, build({ art: 'lily' }, 2).pal.petals);
});

test('Maße: Strauß liegt im Bild, mit allen Formaten', () => {
  M.formats().forEach(f => ARTS.forEach(a => {
    const m = build({ art: a }, 7, f.w, f.h);
    m.parts.forEach(o => { if (o.part === 'stem') for (let i = 0; i < o.pts.length; i += 2) assert.ok(o.pts[i] > 0 && o.pts[i] < f.w && o.pts[i + 1] > 0 && o.pts[i + 1] < f.h, a + ' ' + f.id + ' Stängel außerhalb'); });
    assert.ok(m.vase.bottom <= f.h);
  }));
});

test('draw: Zeichenaufrufe ohne Wind gleich, mit Wind abhängig von t, vor dem Wachsen ohne Wind', () => {
  const calls = (p, t, prog) => {
    let n = 0, h = 2166136261; const add = v => { n++; const s = String(typeof v === 'number' ? Math.round(v * 100) / 100 : v); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } };
    const ctx = new Proxy({}, { get: (_, k) => (...a) => { add(k); a.forEach(add); return { addColorStop() {} }; }, set: (_, k, v) => { add(k); add(v); return true; } });
    const d = M.get('strauss'), pn = M.norm('strauss', p), m = d.build(pn, 3, 400, 600);
    d.draw(ctx, m, pn, 400, 600, t, prog, M.groundEnv('paper'));
    return h + ':' + n;
  };
  assert.strictEqual(calls({}, 0, 1), calls({}, 7.3, 1));
  assert.notStrictEqual(calls({ wind: 'soft' }, 0, 1), calls({ wind: 'soft' }, 1.3, 1));
  assert.strictEqual(calls({ wind: 'soft' }, 0, 0.5), calls({ wind: 'soft' }, 1.3, 0.5));
  assert.notStrictEqual(calls({}, 0, 0.3), calls({}, 0, 1));
});

test('SVG: gültiges Grundgerüst für alle Arten, ohne Wind', () => {
  ARTS.forEach(a => {
    const st = { kind: 'strauss', seed: 3, ground: 'stars', grow: 1, p: { strauss: { art: a } } }, svg = M.toSvg(st, 1067, 1600);
    assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'), a);
    assert.ok(!/NaN|undefined/.test(svg), a + ' NaN');
    assert.ok((svg.match(/<path /g) || []).length > 60);
  });
});

test('Leistung: build unter 50 ms bei 1600 px (großzügig geprüft)', () => {
  ARTS.forEach(a => { const t0 = process.hrtime.bigint(); for (let i = 0; i < 20; i++) build({ art: a }, i + 1, 1067, 1600); const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 20; assert.ok(ms < 50, a + ' ' + ms); });
});
