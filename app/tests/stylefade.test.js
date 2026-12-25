'use strict';
/* Stufe 14 M2: Kontrasterhalt bei der Mischung mehrerer Looks (reine Teile von stylefade.js und mixn.js). Aufruf: node --test tests/stylefade.test.js */
const test = require('node:test');
const assert = require('node:assert');
const SF = require('../stylefade.js');
const M = require('../mixn.js');
const near = (a, b, e) => assert.ok(Math.abs(a - b) <= (e || 1e-9), a + ' vs ' + b);

test('nestWeights: Gewichte aus der Verschachtelung, Summe 1', () => {
  const w = [0.5, 0.3, 0.2], ch = M.chain(w.map((x, i) => ({ id: 'l' + i, w: x })));
  let acc = { id: 0 }; for (let k = 1; k < w.length; k++) acc = { id: k, xfade: { amt: ch[k].amt, from: acc, nest: true } };
  const got = SF.nestWeights(acc); assert.strictEqual(got.length, 3); got.forEach((v, i) => near(v, w[i])); near(got.reduce((a, b) => a + b, 0), 1);
  assert.deepStrictEqual(SF.nestWeights({ xfade: { amt: 0.4, from: {} } }), [1]);   // ohne nest: kein Misch-Feld
});
test('restoreGain: 1 bei einem Look, steigt mit gleicheren Gewichten, hat eine Obergrenze', () => {
  near(SF.restoreGain([1]), 1); near(SF.restoreGain([1, 0]), 1);
  const g2 = SF.restoreGain([0.5, 0.5]), g3 = SF.restoreGain([1 / 3, 1 / 3, 1 / 3]), g4 = SF.restoreGain([0.25, 0.25, 0.25, 0.25]);
  assert.ok(g2 > 1 && g3 > g2 && g4 > g3 && g4 <= SF.GMAX, [g2, g3, g4].join(' '));
  assert.ok(SF.restoreGain([0.9, 0.05, 0.05]) < SF.restoreGain([0.6, 0.25, 0.15]));   // stetig: dominanter Look = kaum Eingriff
  assert.ok(SF.restoreGain(new Array(40).fill(1 / 40)) <= SF.GMAX);
});
test('restoreUniforms: (c - mu) * g + mu ueber den Bildkorrektur-Shader (erst + uBright, dann (c - 0,5) * uCon + 0,5)', () => {
  [[1.3, 0.35], [1.5, 0.8], [1.2, 0.5], [1.6, 0.1]].forEach(([g, mu]) => {
    const u = SF.restoreUniforms(g, mu); assert.strictEqual(u.uCon, g); assert.strictEqual(u.uGam, 1); assert.strictEqual(u.uSat, 1); assert.strictEqual(u.uWhite, 1);
    [0.1, 0.4, 0.9].forEach(c => near((c + u.uBright - 0.5) * u.uCon + 0.5, (c - mu) * g + mu, 1e-12));
  });
  near(SF.restoreUniforms(1.3, null).uBright, 0);
});
const rnd = (() => { let s = 7; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; })();
const img = (mean, amp) => { const a = new Uint8ClampedArray(4 * 400); for (let i = 0; i < 400; i++) { const v = mean + (rnd() - 0.5) * amp; a[4 * i] = a[4 * i + 1] = a[4 * i + 2] = v; a[4 * i + 3] = 255; } return a; };
const stat = a => { let s = 0, s2 = 0; const n = a.length / 4; for (let i = 0; i < a.length; i += 4) { s += a[i]; s2 += a[i] * a[i]; } const m = s / n; return { m, sd: Math.sqrt(s2 / n - m * m) }; };
test('restorePixels: Mittelwert bleibt, Streuung waechst; eine Ecke bleibt unveraendert', () => {
  const srcs = [img(100, 160), img(100, 160), img(100, 160)], w = [1 / 3, 1 / 3, 1 / 3], out = new Uint8ClampedArray(srcs[0].length);
  M.blendPixels(out, srcs, w); const before = stat(out), st = { shape: 'tri', looks: ['', 'a', 'b'], w };
  M.restorePixels(out, st); const after = stat(out);
  near(after.m, before.m, 1.5); assert.ok(after.sd > before.sd * 1.2, before.sd + ' -> ' + after.sd);
  const one = new Uint8ClampedArray(srcs[0]); M.restorePixels(one, { shape: 'tri', looks: ['', 'a', 'b'], w: [1, 0, 0] }); assert.deepStrictEqual(Array.from(one), Array.from(srcs[0]));
  const two = new Uint8ClampedArray(srcs[0]); M.restorePixels(two, { shape: 'tri', looks: ['a', 'a', 'a'], w: [0.2, 0.3, 0.5] }); assert.deepStrictEqual(Array.from(two), Array.from(srcs[0]));   // gleiche Looks zaehlen als einer
});
