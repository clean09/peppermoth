'use strict';
/* DotLab Phase 5 I7 - Tests der reinen Logik von customdot.js (Matrix, Punktform, Distanzfeld, Umriss) und der CPU-Schwelle.
   Aufruf: node --test tests/customdot.test.js */
const test = require('node:test');
const assert = require('node:assert');
const CD = require('../customdot.js');
const Core = require('../dither-core.js');

test('Bayer: 4, 8, 16 wie im Shader (Bit-Verschraenkung), 8 Bit, kleinste Schwelle unten links', () => {
  const ref = (n, x, y) => { const lev = Math.log2(n); let v = 0; for (let i = 0; i < lev; i++) { const xi = (x >> i) & 1, yi = (y >> i) & 1; v = v * 4 + 2 * (xi ^ yi) + yi; } return (v + 0.5) / (n * n); };
  for (const n of CD.SIZES) {
    const b = CD.bayer(n);
    assert.strictEqual(b.length, n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) assert.strictEqual(b[y * n + x], CD.q8(ref(n, x, n - 1 - y)));
    assert.strictEqual(new Set(b).size, n * n, 'alle Schwellen verschieden fuer n=' + n);
    assert.strictEqual(b[(n - 1) * n], CD.q8(0.5 / (n * n)), 'kleinste Schwelle unten links (Zeile 0 = oben im Bild)');
  }
  assert.deepStrictEqual(CD.bayer(4).slice(0, 4), CD.bayer(4).slice(0, 4));
});

test('Bayer 8x8 ist die Standardmatrix (64 Werte) und die CPU-Schwelle "custom" ohne Matrix nimmt sie', () => {
  const d = CD.defaultMatrix(); assert.strictEqual(d.n, 8); assert.strictEqual(d.data.length, 64);
  const fn = Core.thresholdFn('custom', {});
  const set = new Set(); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) set.add(fn(x, y).toFixed(4)); assert.strictEqual(set.size, 64);
});

test('normalizeMatrix: gueltig bleibt, ungueltig wird Bayer, Werte werden begrenzt und auf 8 Bit gerundet', () => {
  assert.deepStrictEqual(CD.normalizeMatrix(null), CD.defaultMatrix());
  assert.deepStrictEqual(CD.normalizeMatrix({ n: 7, data: [1, 2] }), CD.defaultMatrix());
  assert.deepStrictEqual(CD.normalizeMatrix({ n: 4, data: [0, 1] }), CD.defaultMatrix(4));
  const m = CD.normalizeMatrix({ n: 4, data: [-1, 2, 0.5, 'x', ...new Array(12).fill(0.3333333)] });
  assert.strictEqual(m.n, 4); assert.strictEqual(m.data[0], 0); assert.strictEqual(m.data[1], 1); assert.strictEqual(m.data[3], 0);
  assert.strictEqual(m.data[4], CD.q8(0.3333333));
  assert.deepStrictEqual(CD.normalizeMatrix(m), m, 'zweites Normalisieren aendert nichts');
  assert.strictEqual(CD.normalizeMatrix({ data: new Array(16).fill(0.5) }).n, 4, 'n aus der Laenge');
});

test('Speicherform: JSON-Rundlauf ist verlustfrei, Schluessel aendert sich nur bei Aenderung', () => {
  const m = CD.randomMatrix(16, 7), back = JSON.parse(JSON.stringify(m));
  assert.deepStrictEqual(CD.normalizeMatrix(back), m);
  assert.strictEqual(CD.matrixKey(m), CD.matrixKey(back));
  const m2 = { n: m.n, data: m.data.slice() }; CD.setCell(m2, 5, 0.9);
  assert.notStrictEqual(CD.matrixKey(m), CD.matrixKey(m2));
  assert.strictEqual(CD.matrixKey(null), 'bayer8');
});

test('matrixBytes: RGBA, r=g=b=Schwelle*255, Alpha 255', () => {
  const m = CD.clearMatrix(4); CD.setCell(m, 0, 0); CD.setCell(m, 1, 1);
  const b = CD.matrixBytes(m);
  assert.strictEqual(b.length, 4 * 4 * 4);
  assert.deepStrictEqual(Array.from(b.slice(0, 8)), [0, 0, 0, 255, 255, 255, 255, 255]);
  assert.strictEqual(b[8], Math.round(CD.q8(0.5) * 255));
});

test('Zufall: fester Startwert gibt immer dieselbe Matrix, andere Startwerte andere, jede Schwelle genau einmal', () => {
  const a = CD.randomMatrix(8, 3), b = CD.randomMatrix(8, 3), c = CD.randomMatrix(8, 4);
  assert.deepStrictEqual(a, b); assert.notDeepStrictEqual(a, c);
  assert.deepStrictEqual(a.data.map(v => Math.round(v * 64 - 0.5) + 0).sort((x, y) => x - y), Array.from({ length: 64 }, (_, i) => i));
});

test('Umkehren, Leeren, Groesse wechseln', () => {
  const m = CD.randomMatrix(8, 1), inv = CD.invertMatrix(m);
  inv.data.forEach((v, i) => assert.ok(Math.abs(v + m.data[i] - 1) < 0.005));
  assert.deepStrictEqual(CD.invertMatrix(inv), m, 'doppelt umkehren = Original');
  assert.ok(CD.clearMatrix(16).data.every(v => v === CD.q8(0.5)));
  assert.deepStrictEqual(CD.resizeMatrix(CD.defaultMatrix(8), 16), CD.defaultMatrix(16), 'Bayer bleibt Bayer');
  const r = CD.randomMatrix(4, 2), up = CD.resizeMatrix(r, 8);
  assert.strictEqual(up.n, 8); assert.strictEqual(up.data[0], r.data[0]); assert.strictEqual(up.data[1], r.data[0]); assert.strictEqual(up.data[2], r.data[1]); assert.strictEqual(up.data[16], r.data[4]);
  assert.strictEqual(CD.resizeMatrix(r, 5).n, 4, 'unbekannte Groesse wird ignoriert');
});

test('litCells: bei konstanter Grauflaeche sind genau die Zellen unter dem Schwellwert gesetzt', () => {
  const m = CD.defaultMatrix(8);
  for (const g of [0, 0.1, 0.5, 0.77, 1]) {
    const lit = CD.litCells(m, g);
    m.data.forEach((v, i) => assert.strictEqual(lit[i], g > v ? 1 : 0));
  }
  assert.strictEqual(CD.litCells(m, 0.5).reduce((s, v) => s + v, 0), 32, 'Bayer: bei 50 % die Haelfte');
});

test('CPU-Raster mit eigener Matrix: Periode 8, gesetzte Pixel = Zellen unter dem Schwellwert', () => {
  const m = CD.randomMatrix(8, 5), W = 32, H = 32, g = 0.5, src = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) { src[i * 4] = src[i * 4 + 1] = src[i * 4 + 2] = Math.round(g * 255); src[i * 4 + 3] = 255; }
  const out = Core.ditherImage(src, W, H, { algo: 'custom', matrix: m, palette: ['#000000', '#ffffff'], luma: true, scale: 1 });
  const lit = CD.litCells(m, Math.round(g * 255) / 255);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) assert.strictEqual(out[(y * W + x) * 4] > 127 ? 1 : 0, lit[(y % 8) * 8 + (x % 8)], 'x=' + x + ' y=' + y);
});

test('Punktform: Bytes <-> Speicherform verlustfrei, kompakt, ungueltig = Kreis', () => {
  const a = CD.presetShape('diamond'), s = CD.shapeFromBytes(a);
  assert.strictEqual(s.n, 64); assert.ok(s.data.length < 1500, 'Lauflaengen: ' + s.data.length);
  assert.deepStrictEqual(Array.from(CD.shapeBytes(JSON.parse(JSON.stringify(s)))), Array.from(a));
  assert.deepStrictEqual(Array.from(CD.shapeBytes(null)), Array.from(CD.presetShape('circle')));
  assert.deepStrictEqual(Array.from(CD.shapeBytes({ n: 64, data: 'kaputt!' })), Array.from(CD.presetShape('circle')));
  assert.strictEqual(CD.isShape({ n: 64, data: 'AAAA' }), false);
  assert.strictEqual(CD.isShape(s), true);
  assert.deepStrictEqual(CD.normalizeShape(s), s);
  assert.deepStrictEqual(CD.normalizeShape(undefined), CD.shapeFromBytes(CD.presetShape('circle')));
  const rnd = new Uint8Array(4096).map((_, i) => (i * 7919 % 13 === 0 ? 255 : 0));
  assert.deepStrictEqual(Array.from(CD.shapeBytes(CD.shapeFromBytes(rnd))), Array.from(rnd), 'auch ungeordnete Muster');
  assert.strictEqual(CD.shapeEmpty(new Uint8Array(4096)), true); assert.strictEqual(CD.shapeEmpty(a), false);
});

test('Pinsel, Radierer, Spiegeln', () => {
  const a = new Uint8Array(4096);
  assert.ok(CD.stamp(a, 10, 12, 1, 255, 'none') === 1 && a[12 * 64 + 10] === 255);
  assert.strictEqual(CD.stamp(a, 10, 12, 1, 255, 'none'), 0, 'nichts geaendert');
  const q = new Uint8Array(4096); CD.stamp(q, 5, 7, 1, 255, 'quad');
  assert.deepStrictEqual([q[7 * 64 + 5], q[7 * 64 + 58], q[56 * 64 + 5], q[56 * 64 + 58]], [255, 255, 255, 255]);
  assert.strictEqual(q.reduce((s, v) => s + (v ? 1 : 0), 0), 4);
  const lr = new Uint8Array(4096); CD.stamp(lr, 3, 3, 1, 255, 'lr'); assert.strictEqual(lr[3 * 64 + 60], 255); assert.strictEqual(lr[60 * 64 + 3], 0);
  const big = new Uint8Array(4096); CD.stamp(big, 32, 32, 7, 255, 'none'); const n = big.reduce((s, v) => s + (v ? 1 : 0), 0); assert.ok(n > 25 && n < 50, 'Scheibe Durchmesser 7: ' + n);
  CD.stamp(big, 32, 32, 16, 0, 'none'); assert.ok(CD.shapeEmpty(big), 'Radierer loescht');
  const line = new Uint8Array(4096); CD.strokeLine(line, 0, 0, 63, 0, 1, 255, 'none'); assert.strictEqual(line.slice(0, 64).every(v => v === 255), true);
});

test('Distanzfeld: Kante bei 0,5, innen kleiner, aussen groesser, leer = ganz aussen', () => {
  const a = CD.presetShape('circle'), s = CD.sdfBytes(a), at = (x, y) => s[(y * 64 + x) * 4] / 255;
  assert.ok(at(32, 32) < 0.1, 'Mitte tief innen: ' + at(32, 32));
  assert.ok(Math.abs(at(0, 32) - 0.5) < 0.1 || at(0, 32) >= 0.5, 'Rand');
  assert.ok(at(1, 1) > 0.6, 'Ecke aussen: ' + at(1, 1));
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const i = y * 64 + x; assert.strictEqual(a[i] >= 128, at(x, y) < 0.5, 'Vorzeichen stimmt mit der Maske ueberein'); }
  assert.ok(CD.sdfBytes(new Uint8Array(4096)).every((v, i) => i % 4 === 3 || v === 255));
  const half = new Uint8Array(4096); for (let y = 0; y < 64; y++) for (let x = 0; x < 32; x++) half[y * 64 + x] = 255;
  const h = CD.sdfBytes(half), hv = x => h[(10 * 64 + x) * 4] / 255;
  assert.ok(hv(31) < 0.5 && hv(32) > 0.5 && Math.abs(hv(31) - 0.5) < 0.02 && Math.abs(hv(32) - 0.5) < 0.02, 'Halbebene: Abstand 0,5 Pixel zur Kante');
  assert.ok(Math.abs((hv(40) - 0.5) * 2 * CD.SPREAD - 8.5) < 0.2, 'Abstand in Pixeln (SPREAD) stimmt: ' + (hv(40) - 0.5) * 2 * CD.SPREAD);
  assert.strictEqual(CD.SPREAD / CD.SN * 2, 0.5, 'Faktor 0,5 im Shader');
});

test('Umriss fuer SVG: Kreis = eine Schleife, Ring = zwei, leer = keine; Punkte im Einheitsquadrat', () => {
  const loops = CD.traceLoops(CD.presetShape('circle'));
  assert.strictEqual(loops.length, 1); assert.ok(loops[0].length >= 8 && loops[0].length < 120, 'Punkte: ' + loops[0].length);
  loops[0].forEach(p => { assert.ok(Math.abs(p[0]) <= 0.5001 && Math.abs(p[1]) <= 0.5001); assert.ok(Math.hypot(p[0], p[1]) > 0.44 && Math.hypot(p[0], p[1]) < 0.52); });
  const ring = CD.presetShape('circle'); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) if (Math.hypot(x - 31.5, y - 31.5) < 14) ring[y * 64 + x] = 0;
  assert.strictEqual(CD.traceLoops(ring).length, 2);
  assert.strictEqual(CD.traceLoops(new Uint8Array(4096)).length, 0);
  const two = new Uint8Array(4096); CD.stamp(two, 10, 10, 6, 255, 'none'); CD.stamp(two, 50, 50, 6, 255, 'none'); assert.strictEqual(CD.traceLoops(two).length, 2);
  assert.ok(/^M[-0-9. ]+(L[-0-9. ]+)+Z/.test(CD.loopsPath(loops)));
  const top = new Uint8Array(4096); for (let y = 0; y < 10; y++) for (let x = 20; x < 44; x++) top[y * 64 + x] = 255;
  const tl = CD.traceLoops(top)[0]; assert.ok(tl.every(p => p[1] < -0.3), 'oben gemalt bleibt oben (y nach unten)');
});

test('Nutzung im Zustand: defaults() hat matrix und ht.custom als null (Bilder ohne eigene Matrix/Form unveraendert)', () => {
  const fs = require('fs'), src = fs.readFileSync(__dirname + '/../app.js', 'utf8');
  assert.ok(/matrix: null/.test(src) && /custom: null/.test(src));
  const e = fs.readFileSync(__dirname + '/../engine.js', 'utf8');
  assert.ok(/custom: 22/.test(e) && /custom: 9/.test(e));
});
