'use strict';
const test = require('node:test');
const assert = require('node:assert');
const M = require('../objmatch.js');

// kuenstliches Objekt: kalt und dunkel; Untergrund: warm und hell. Beide mit etwas Streuung.
const rnd = (() => { let s = 7; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
const mk = (n, base, spread) => Array.from({ length: n }, () => { const t = (rnd() - 0.5) * spread; return [Math.min(1, Math.max(0, base[0] + t)), Math.min(1, Math.max(0, base[1] + t)), Math.min(1, Math.max(0, base[2] + t)), 1]; });

test('Lab: Weiss, Schwarz, Grau', () => {
  const w = M.lab(1, 1, 1), k = M.lab(0, 0, 0), g = M.lab(0.5, 0.5, 0.5);
  assert.ok(Math.abs(w[0] - 100) < 0.1 && Math.abs(w[1]) < 0.1 && Math.abs(w[2]) < 0.1);
  assert.ok(Math.abs(k[0]) < 0.01);
  assert.ok(g[0] > 50 && g[0] < 55);
});
test('grade: neutral aendert nichts, Belichtung +1 verdoppelt', () => {
  const c = [0.2, 0.3, 0.4];
  M.grade(c, M.NEUTRAL).forEach((v, i) => assert.ok(Math.abs(v - c[i]) < 1e-9));
  const e = M.grade(c, Object.assign({}, M.NEUTRAL, { exp: 1 })); assert.ok(Math.abs(e[0] - 0.4) < 1e-9);
  const t = M.grade(c, Object.assign({}, M.NEUTRAL, { temp: 100 })); assert.ok(t[0] > c[0] && t[2] < c[2]);
});
test('Angleichen: kaltes dunkles Objekt naehert sich dem warmen hellen Untergrund an', () => {
  const obj = mk(800, [0.2, 0.23, 0.28], 0.12), ground = mk(800, [0.72, 0.64, 0.52], 0.3);
  const target = M.stats(ground), r = M.solve(obj, target);
  const b = M.stats(obj), a = r.after;
  const d = s => Math.abs(s.L - target.L) / 10 + Math.abs(s.b - target.b) / 10 + Math.abs(s.Ls - target.Ls) / 5;
  assert.ok(d(a) < d(b) * 0.5, 'Abstand vorher ' + d(b) + ' nachher ' + d(a));
  assert.ok(Math.abs(a.L - target.L) < 4, 'L ' + a.L + ' vs ' + target.L);
  assert.ok(a.b > b.b + 5, 'waermer');
  assert.ok(r.params.exp > 0 && r.params.temp > 0);
  Object.keys(M.LIMITS).forEach(k => assert.ok(r.params[k] >= M.LIMITS[k][0] && r.params[k] <= M.LIMITS[k][1]));
});
test('Angleichen an das Objekt selbst aendert kaum etwas', () => {
  const obj = mk(600, [0.4, 0.45, 0.5], 0.3), r = M.solve(obj, M.stats(obj));
  assert.ok(Math.abs(r.params.exp) < 0.1 && Math.abs(r.params.con) < 6 && Math.abs(r.params.sat - 1) < 0.1 && Math.abs(r.params.temp) < 3, JSON.stringify(r.params));
});
test('sample: nur Punkte mit Alpha > 0,5', () => {
  const px = new Uint8Array([10, 20, 30, 255, 10, 20, 30, 0, 40, 50, 60, 255]);
  assert.strictEqual(M.sample(px, px).length, 2);
});
