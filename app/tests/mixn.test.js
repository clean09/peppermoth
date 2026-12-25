'use strict';
/* Stufe 13 F2: Mischlogik fuer drei und vier Looks. Aufruf: node --test tests/mixn.test.js */
const test = require('node:test');
const assert = require('node:assert');
const M = require('../mixn.js');
const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= (e || 1e-9), (m || '') + ' ' + a + ' vs ' + b);
const sum = w => w.reduce((a, b) => a + b, 0);

test('Ecken: tri und quad geben dort Gewicht 1', () => {
  ['tri', 'quad'].forEach(s => M.SHAPES[s].verts.forEach((v, i) => {
    const w = M.weightsAt(s, v); near(w[i], 1, 1e-9, s + i); near(sum(w), 1);
  }));
});
test('Mitte: gleiche Gewichte', () => {
  const t = M.weightsAt('tri', M.centerOf('tri')); t.forEach(v => near(v, 1 / 3, 1e-9));
  const q = M.weightsAt('quad', [0.5, 0.5]); q.forEach(v => near(v, 0.25, 1e-9));
});
test('Summe ist immer 1, auch ausserhalb der Form (Punkt wird begrenzt)', () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 500; i++) {
    const p = [rnd() * 3 - 1, rnd() * 3 - 1];
    ['tri', 'quad'].forEach(s => { const w = M.weightsAt(s, p); near(sum(w), 1, 1e-9); w.forEach(v => assert.ok(v >= 0)); });
  }
});
test('Punkt <-> Gewichte: Rundreise (tri exakt, quad bilinear)', () => {
  const w = [0.2, 0.5, 0.3]; const p = M.pointOf('tri', w); M.weightsAt('tri', p).forEach((v, i) => near(v, w[i], 1e-9));
  const p2 = [0.3, 0.7]; const w2 = M.weightsAt('quad', p2); const q = M.pointOf('quad', w2); near(q[0], 0.3, 1e-9); near(q[1], 0.7, 1e-9);
});
test('closestInTri: aussen -> auf dem Rand, innen unveraendert', () => {
  const V = M.SHAPES.tri.verts; assert.deepStrictEqual(M.closestInTri([0.5, 0.5], V[0], V[1], V[2]), [0.5, 0.5]);
  const c = M.clampPoint('tri', [0.5, -1]); near(c[0], 0.5); near(c[1], 0);
  const d = M.clampPoint('tri', [2, 2]); near(d[0], 1); near(d[1], 1);
});
test('snapPoint: Ecke und Mitte rasten ein', () => {
  assert.deepStrictEqual(M.snapPoint('quad', [0.02, 0.03], 0.05, 0.04), [0, 0]);
  assert.deepStrictEqual(M.snapPoint('quad', [0.51, 0.49], 0.05, 0.04), [0.5, 0.5]);
  assert.deepStrictEqual(M.snapPoint('quad', [0.3, 0.3], 0.05, 0.04), [0.3, 0.3]);
});
test('normalize / setWeight', () => {
  assert.deepStrictEqual(M.normalize([0, 0, 0], 3), [1, 0, 0]);
  assert.deepStrictEqual(M.normalize([2, 2, -5, 'x'], 4), [0.5, 0.5, 0, 0]);
  const w = M.setWeight([0.5, 0.25, 0.25], 0, 0.8); near(w[0], 0.8); near(w[1], 0.1); near(w[2], 0.1); near(sum(w), 1);
  const v = M.setWeight([1, 0, 0], 0, 0.4); near(v[1], 0.3); near(v[2], 0.3);
  const u = M.setWeight([0.5, 0.5, 0], 2, 3); near(u[2], 1); near(sum(u), 1);
});
test('sanitize / defaults / setShape', () => {
  const d = M.defaults('quad'); assert.strictEqual(d.looks.length, 4); near(sum(d.w), 1); assert.strictEqual(d.on, false);
  const s = M.sanitize({ shape: 'x', looks: [1, 'look:3'], w: [3, 1] });
  assert.strictEqual(s.shape, 'tri'); assert.deepStrictEqual(s.looks, ['', 'look:3', '']); near(s.w[0], 0.75);
  const orig = { on: true, shape: 'tri', looks: ['a', 'b', 'c'], w: [0.2, 0.3, 0.5] }; const q = M.setShape(orig, 'quad');
  assert.strictEqual(q.looks.length, 4); assert.strictEqual(q.w[3], 0); near(sum(q.w), 1); assert.deepStrictEqual(orig.looks, ['a', 'b', 'c']);
  const t = M.setShape(q, 'tri'); assert.strictEqual(t.looks.length, 3);
  assert.strictEqual(M.swapLook(orig, 1, 'look:9').looks[1], 'look:9'); assert.strictEqual(orig.looks[1], 'b');
});
test('plan: aus, einzelne Ecke, Zusammenlegen gleicher Looks, Weglassen kleiner Gewichte', () => {
  assert.strictEqual(M.plan(null), null); assert.strictEqual(M.plan({ on: false, shape: 'tri', looks: ['', 'a', 'b'], w: [1, 1, 1] }), null);
  assert.strictEqual(M.plan({ on: true, shape: 'tri', looks: ['', 'a', 'b'], w: [1, 0, 0] }), null, 'nur der aktuelle Stil: nichts zu mischen');
  assert.strictEqual(M.plan({ on: true, shape: 'tri', looks: ['', 'a', 'b'], w: [0, 1, 0] }).single, 'a');
  const p = M.plan({ on: true, shape: 'quad', looks: ['a', 'a', 'b', ''], w: [0.2, 0.3, 0.4, 0.1] });
  assert.deepStrictEqual(p.items.map(i => i.id), ['', 'a', 'b']); near(p.items[1].w, 0.5); near(sum(p.items.map(i => i.w)), 1);
  const q = M.plan({ on: true, shape: 'quad', looks: ['a', 'b', 'c', 'd'], w: [0.001, 0.5, 0.499, 0] });
  assert.strictEqual(q.items.length, 2);
});
test('chain: Verschachtelung ergibt das gewichtete Mittel (Rendern wie R.xfade)', () => {
  let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let t = 0; t < 200; t++) {
    const n = 2 + Math.floor(rnd() * 3), w = M.normalize(Array.from({ length: n }, rnd), n), vals = Array.from({ length: n }, () => rnd() * 255);
    const items = w.map((x, i) => ({ id: 'l' + i, w: x }));
    near(M.foldMix(items, vals), vals.reduce((a, v, i) => a + v * w[i], 0), 1e-9);
  }
  const ch = M.chain([{ id: 'a', w: 0.5 }, { id: 'b', w: 0.3 }, { id: 'c', w: 0.2 }]);
  assert.strictEqual(ch[0].amt, null); near(ch[1].amt, 0.3 / 0.8); near(ch[2].amt, 0.2);
});
test('blendPixels: gewichtetes Mittel', () => {
  const a = new Uint8ClampedArray([0, 100, 200, 255]), b = new Uint8ClampedArray([100, 100, 0, 255]), d = new Uint8ClampedArray(4);
  M.blendPixels(d, [a, b], [0.25, 0.75]); assert.deepStrictEqual(Array.from(d), [75, 100, 50, 255]);
});
test('Startgewichte (Stufe 14 M1): Summe 1, der aktuelle Stil traegt, keine gleichen Gewichte', () => {
  ['tri', 'quad'].forEach(s => { const w = M.startWeights(s); assert.strictEqual(w.length, M.SHAPES[s].n); near(sum(w), 1); assert.ok(w[0] > 1 / w.length + 0.1); assert.ok(w.every(v => v > 0)); });
});
test('pickLooks: Ecke A ist der aktuelle Stil, die uebrigen verteilen sich verschieden ueber die Liste', () => {
  const ids = Array.from({ length: 90 }, (_, i) => 'look:' + i);
  [3, 4].forEach(n => { const p = M.pickLooks(ids, n, ['look:30']); assert.strictEqual(p.length, n); assert.strictEqual(p[0], ''); assert.strictEqual(new Set(p).size, n); assert.ok(!p.includes('look:30')); });
  assert.deepStrictEqual(M.pickLooks([], 3), ['', '', '']);
  assert.strictEqual(M.pickLooks(ids, 3)[1], 'look:15');
});
