'use strict';
/* Stufe 9 C: Muster-Erzeuger (makepat.js): Bogenraster, Wellenfeld, Verlauf */
const test = require('node:test');
const assert = require('node:assert');
const M = require('../makers.js');
require('../makepat.js');

function rec() {
  let h = 2166136261, n = 0;
  const add = s => { n++; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } };
  const r = v => (typeof v === 'number' ? Math.round(v * 100) / 100 : v);
  const ctx = new Proxy({}, {
    get: (o, k) => (k in o ? o[k] : (...a) => add(String(k) + ':' + a.map(r))),
    set: (o, k, v) => { add('=' + String(k) + ':' + (typeof v === 'string' ? v : r(v))); o[k] = v; return true; }
  });
  return { ctx, hash: () => h.toString(16), count: () => n };
}
const st = (kind, seed, o) => Object.assign({ kind, seed, ground: 'paper', grow: 1, p: {} }, o || {});
const paintHash = (s, W, H, t) => { const R = rec(); M.paint(R.ctx, s, W || 400, H || 600, t || 0, { cache: false }); return R.hash(); };
const IDS = ['arcs', 'waves', 'flow'], VEC = ['arcs', 'waves'];

test('Register: Muster-Erzeuger angemeldet, Familien, Kürzel, Kachelstartwert', () => {
  const codes = new Set();
  IDS.forEach(id => {
    const d = M.get(id); assert.ok(d, id);
    assert.ok(d.label && d.params.length >= 3 && d.thumbSeed > 0, id);
    assert.strictEqual(d.family, id === 'flow' ? 'verlauf' : 'muster');
    assert.ok(/^[A-Z]{2}$/.test(d.code)); codes.add(d.code);
    const df = M.defaults(id); d.params.forEach(q => assert.ok(q.k in df));
  });
  assert.strictEqual(codes.size, IDS.length);
  VEC.forEach(id => assert.strictEqual(typeof M.get(id).svg, 'function'));
  assert.strictEqual(M.isLive('flow', { speed: 0.3 }), true); assert.strictEqual(M.isLive('flow', { speed: 0 }), false); assert.ok(!M.isLive('arcs', {}));
  assert.ok(M.list('muster').length >= 3); assert.strictEqual(M.list('verlauf').length, 1);
  assert.strictEqual(new Set(IDS.map(id => M.code(id, 5, {}).slice(0, 2))).size, IDS.length);
});

test('Regler: norm begrenzt, Standardwerte liegen im Bereich', () => {
  IDS.forEach(id => {
    M.get(id).params.forEach(q => { if (q.opts) { assert.ok(q.opts.some(o => o[0] === q.def)); } else if (q.type !== 'chk') assert.ok(q.def >= q.min && q.def <= q.max, id + '.' + q.k); });
    const n = M.norm(id, { cell: 99999, lines: -5, speed: 9, soft: -1, blobs: 99 });
    M.get(id).params.forEach(q => { if (!q.opts && q.type !== 'chk') assert.ok(n[q.k] >= q.min && n[q.k] <= q.max); });
  });
});

test('Determinismus: gleicher Startwert gleiches Bild (Zeichenaufrufe und SVG)', () => {
  IDS.forEach(id => {
    assert.strictEqual(paintHash(st(id, 7)), paintHash(st(id, 7)), id);
    assert.strictEqual(paintHash(st(id, 7, { ground: 'night' })), paintHash(st(id, 7, { ground: 'night' })), id);
  });
  VEC.forEach(id => assert.strictEqual(M.toSvg(st(id, 7), 800, 1200), M.toSvg(st(id, 7), 800, 1200)));
});

/* Maß: Anteil verschiedener Zeichen im SVG bei gleicher Länge-Ausrichtung; Verlauf: mittlere Pixelabweichung */
function diffRatio(a, b) { const n = Math.min(a.length, b.length); let d = Math.abs(a.length - b.length); for (let i = 0; i < n; i++) if (a[i] !== b[i]) d++; return d / Math.max(a.length, b.length); }
test('Andere Startwerte: sichtbar anderes Bild', () => {
  VEC.forEach(id => {
    const base = M.toSvg(st(id, 3), 800, 1200);
    [4, 5, 11, 27, 101].forEach(s => { const r = diffRatio(base, M.toSvg(st(id, s), 800, 1200)); assert.ok(r > 0.25, id + ' ' + s + ' ' + r); });
    assert.notStrictEqual(paintHash(st(id, 3)), paintHash(st(id, 4)));
  });
  const d = M.get('flow'), p = M.defaults('flow'), px = s => d.pixels(M.model('flow', p, s, 800, 1200), p, 0, 40, 60, { dark: false });
  const a = px(3);
  [4, 5, 11, 27].forEach(s => { const b = px(s); let sum = 0; for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]); assert.ok(sum / a.length > 6, 'flow ' + s + ' ' + sum / a.length); });
});

test('Regler wirken (Linien, Amplitude, Zellgröße, Ordnung)', () => {
  const sv = (id, p) => M.toSvg(st(id, 5, { p: { [id]: p } }), 800, 1200);
  assert.notStrictEqual(sv('arcs', { cell: 50 }), sv('arcs', { cell: 100 }));
  assert.notStrictEqual(sv('arcs', { order: 1 }), sv('arcs', { order: 0.3 }));
  assert.notStrictEqual(sv('arcs', { form: 'half' }), sv('arcs', { form: 'fan' }));
  assert.notStrictEqual(sv('waves', { lines: 20 }), sv('waves', { lines: 60 }));
  assert.notStrictEqual(sv('waves', { amp: 0.2 }), sv('waves', { amp: 2 }));
  ['rings', 'swell', 'lens'].forEach(k => assert.ok(sv('waves', { kind: k }).length > 1000));
  assert.ok(sv('waves', { amp: 0 }).length > 1000);
});

test('SVG gültig: Kopf, Pfade, keine NaN, Tags geschlossen, Farbe aus env', () => {
  VEC.forEach(id => ['paper', 'night', 'gradient', 'stars'].forEach(g => ['poster', 'desk', 'square'].forEach(f => {
    const F = M.format(f), s = M.toSvg(st(id, 9, { ground: g }), F.w, F.h);
    assert.ok(s.startsWith('<svg '), id); assert.ok(s.endsWith('</svg>'));
    assert.ok(s.includes('<path'), id); assert.ok(!/NaN|Infinity|undefined/.test(s), id + ' ' + g);
    assert.ok(s.includes('viewBox="0 0 ' + F.w + ' ' + F.h + '"'));
    assert.ok(s.includes(M.groundEnv(g).ink), id + ' Tinte ' + g);
    assert.strictEqual((s.match(/<path/g) || []).length, 1);
    const d = (s.match(/ d="([^"]+)"/) || [])[1]; assert.ok(d && /^M/.test(d));
  })));
});

test('Pfadzahl vernünftig (< 20 000 Punkte) auch bei Höchstwerten', () => {
  const pts = s => (s.match(/[LA]|M(?=[^A]*Z)/g) || []).length;
  const cases = [['arcs', {}], ['arcs', { cell: 36, rings: 4, form: 'half' }], ['arcs', { cell: 36, rings: 4, form: 'truchet' }], ['waves', {}], ['waves', { lines: 80 }]];
  cases.forEach(([id, p]) => ['poster', 'desk', 'square', 'story'].forEach(f => {
    const F = M.format(f), n = pts(M.toSvg(st(id, 4, { p: { [id]: p } }), F.w, F.h));
    assert.ok(n > 50 && n < 20000, id + ' ' + f + ' ' + n);
  }));
  const dflt = pts(M.toSvg(st('arcs', 4), 1067, 1600)); assert.ok(dflt < 5000, dflt);
});

test('Wachstum: bei 0 kaum Tinte, bei 1 alles, Zwischenwert dazwischen (Muster)', () => {
  VEC.forEach(id => {
    const h0 = paintHash(st(id, 4, { grow: 0 })), h5 = paintHash(st(id, 4, { grow: 0.5 })), h1 = paintHash(st(id, 4, { grow: 1 }));
    assert.ok(h0 !== h1 && h5 !== h1 && h0 !== h5, id);
  });
});

test('Verlauf: bei Tempo 0 zeitunabhängig, sonst bewegt; Palette, Grund, Weichheit wirken', () => {
  const d = M.get('flow'), df = M.defaults('flow'), env = { dark: false };
  const mk = (p, seed) => M.model('flow', Object.assign({}, df, p), seed || 6, 900, 600);
  const px = (p, t, e) => { const q = Object.assign({}, df, p); return d.pixels(mk(p), q, t, 48, 32, e || env); };
  const eq = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
  assert.ok(eq(px({ speed: 0 }, 0), px({ speed: 0 }, 9.37)));
  assert.strictEqual(paintHash(st('flow', 6, { p: { flow: { speed: 0 } } }), 300, 200, 0), paintHash(st('flow', 6, { p: { flow: { speed: 0 } } }), 300, 200, 12.5));
  assert.ok(!eq(px({ speed: 0.5 }, 0), px({ speed: 0.5 }, 4)));
  let sum = 0; const a = px({ speed: 0.5 }, 0), b = px({ speed: 0.5 }, 4); for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  assert.ok(sum / a.length > 1.5, 'Bewegung sichtbar ' + sum / a.length);
  assert.ok(!eq(px({ pal: 'tide' }, 0), px({ pal: 'ember' }, 0)));
  assert.ok(!eq(px({}, 0, { dark: true }), px({}, 0, { dark: false })));
  assert.ok(!eq(px({ soft: 0.1 }, 0), px({ soft: 0.9 }, 0)));
  for (let i = 3; i < a.length; i += 4) assert.strictEqual(a[i], 255);
  ['ember', 'tide', 'dusk', 'moss'].forEach(p => { const q = px({ pal: p }, 1); const lv = new Set(); for (let i = 0; i < q.length; i += 4) lv.add(q[i] >> 4); assert.ok(lv.size >= 4, p); });
  assert.ok(typeof d.info(mk({}), df) === 'string' && /steht/.test(d.info(mk({ speed: 0 }), Object.assign({}, df, { speed: 0 }))));
});

test('Kennung wechselt mit Startwert und Reglern', () => {
  IDS.forEach(id => {
    const a = M.code(id, 5, {}), b = M.code(id, 6, {}), c = M.code(id, 5, id === 'flow' ? { pal: 'moss' } : id === 'arcs' ? { cell: 50 } : { lines: 30 });
    assert.notStrictEqual(a, b); assert.notStrictEqual(a, c); assert.ok(/^[A-Z]{2}-0005·[0-9A-Z]{2}$/.test(a), a);
  });
});

test('Kein Math.random im Erzeuger-Quelltext', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'makepat.js'), 'utf8');
  assert.ok(!/Math\.random|Date\.now/.test(src));
});
