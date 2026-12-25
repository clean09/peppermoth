'use strict';
/* Stufe 6 B S2: Linien-Erzeuger (linegen.js) */
const test = require('node:test');
const assert = require('node:assert');
const LG = require('../linegen.js');

const W = 96, H = 80;
function circleMask(w, h, cx, cy, r) { const m = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m[y * w + x] = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r ? 1 : 0; return m; }
function blobLum(w, h) {   // unsymmetrisches Helligkeitsbild: weiche Flecken
  const l = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / w, v = y / h;
    l[y * w + x] = 0.5 + 0.28 * Math.sin(u * 9 + 0.7) * Math.cos(v * 7) + 0.2 * Math.exp(-((u - 0.3) ** 2 + (v - 0.4) ** 2) * 30);
  }
  return l;
}
const lum = blobLum(W, H);
const input = { w: W, h: H, lum, edge: null, mask: null };
const maskIn = { w: W, h: H, lum, edge: null, mask: circleMask(W, H, W / 2, H / 2, 28) };
const json = v => JSON.stringify(v);

test('Register enthaelt kontur, spiegel, hoehen', () => {
  const ids = LG.list().map(g => g.id);
  ['kontur', 'spiegel', 'hoehen'].forEach(id => assert.ok(ids.includes(id), id));
  LG.list().forEach(g => assert.ok(typeof g.label === 'string' && g.label));
});

test('Gleiche Eingabe und gleicher Startwert: identische Linien', () => {
  ['kontur', 'spiegel', 'hoehen'].forEach(id => {
    const a = LG.run(id, input, { dens: 0.5 }, 5), b = LG.run(id, input, { dens: 0.5 }, 5);
    assert.ok(a.length > 0, id + ' liefert Linien');
    assert.strictEqual(json(a), json(b), id);
  });
});

test('Anderer Startwert: andere Linien', () => {
  ['kontur', 'spiegel', 'hoehen'].forEach(id => {
    assert.notStrictEqual(json(LG.run(id, input, { dens: 0.5 }, 1)), json(LG.run(id, input, { dens: 0.5 }, 2)), id);
  });
});

test('Ausgabeformat: normierte Punkte [x,y,druck] in 0..1', () => {
  ['kontur', 'spiegel', 'hoehen'].forEach(id => LG.run(id, input, { dens: 0.6 }, 3).forEach(l => {
    assert.ok(l.pts.length >= 2 && typeof l.w === 'number');
    l.pts.forEach(q => { assert.strictEqual(q.length, 3); assert.ok(q[0] >= -1e-9 && q[0] <= 1 + 1e-9 && q[1] >= -1e-9 && q[1] <= 1 + 1e-9 && q[2] > 0 && q[2] <= 1, id + ' ' + q); });
  }));
});

test('spiegel ist exakt symmetrisch: jeder Punkt hat ein Spiegelbild', () => {
  [input, maskIn].forEach(inp => [0.1, 0.5, 1].forEach(d => {
    const lines = LG.run('spiegel', inp, { dens: d }, 4);
    assert.ok(lines.length > 0);
    const pts = []; lines.forEach(l => l.pts.forEach(q => pts.push(q)));
    let worst = 0;
    pts.forEach(q => { let best = 1e9; for (const r of pts) best = Math.min(best, Math.hypot(r[0] - (1 - q[0]), r[1] - q[1])); worst = Math.max(worst, best); });
    assert.ok(worst < 1e-6, 'Abweichung ' + worst);
  }));
});

test('kontur auf gefuelltem Kreis: geschlossene Linie mit Radius +-3 %', () => {
  const r = 28, cx = W / 2, cy = H / 2;
  const lines = LG.run('kontur', { w: W, h: H, lum: new Float32Array(W * H).fill(0.5), edge: null, mask: circleMask(W, H, cx, cy, r) }, { dens: 0 }, 1);
  assert.strictEqual(lines.length, 1);
  const L = lines[0]; assert.ok(L.closed);
  const a = L.pts[0], b = L.pts[L.pts.length - 1];
  assert.ok(Math.hypot((a[0] - b[0]) * W, (a[1] - b[1]) * H) < 1e-6, 'geschlossen');
  let mn = 1e9, mx = 0;
  L.pts.forEach(q => { const d = Math.hypot(q[0] * W - cx, q[1] * H - cy); mn = Math.min(mn, d); mx = Math.max(mx, d); });
  assert.ok(mn > r * 0.97 && mx < r * 1.03, 'Radius ' + mn.toFixed(2) + '..' + mx.toFixed(2) + ' (soll ' + r + ')');
});

test('hoehen: Dichte bestimmt die Anzahl der Linien', () => {
  const few = LG.run('hoehen', input, { dens: 0 }, 1).length, many = LG.run('hoehen', input, { dens: 1 }, 1).length;
  assert.ok(many > few, few + ' < ' + many);
});

test('Maske schneidet hoehen auf das Motiv zu', () => {
  const lines = LG.run('hoehen', maskIn, { dens: 0.8 }, 1);
  assert.ok(lines.length > 0);
  lines.forEach(l => l.pts.forEach(q => assert.ok(Math.hypot(q[0] * W - W / 2, q[1] * H - H / 2) < 28 + 3)));
});

test('Fremder Erzeuger per register: erscheint in list() und wird von run aufgerufen (Andocktest Stufe 7)', () => {
  let got = null;
  LG.register('testwuchs', { label: 'Testwuchs', fn: (inp, params, seed) => { got = { inp, params, seed }; return [{ pts: [[0.1, 0.1, 1], [0.9, 0.9, 1]], w: 1 }]; } });
  assert.ok(LG.list().some(g => g.id === 'testwuchs' && g.label === 'Testwuchs'));
  const out = LG.run('testwuchs', input, { dens: 0.3 }, 42);
  assert.strictEqual(out.length, 1); assert.strictEqual(got.seed, 42); assert.strictEqual(got.params.dens, 0.3); assert.strictEqual(got.inp, input);
  assert.deepStrictEqual(LG.run('gibtsnicht', input, {}, 1), []);
  assert.throws(() => LG.register('x', {}));
});

test('Flaches Bild und winziges Bild liefern keine Linien statt Fehler', () => {
  assert.deepStrictEqual(LG.run('kontur', { w: W, h: H, lum: new Float32Array(W * H).fill(0.3), mask: null, edge: null }, { dens: 1 }, 1), []);
  assert.deepStrictEqual(LG.run('hoehen', { w: 3, h: 3, lum: new Float32Array(9), mask: null, edge: null }, {}, 1), []);
});
