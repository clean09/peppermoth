'use strict';
/* Stufe 13 F2: Lage und Tastenschritte im Misch-Feld (reine Teile). Aufruf: node --test tests/ctlmix.test.js */
const test = require('node:test');
const assert = require('node:assert');
const M = require('../mixn.js');
const C = require('../ctlmix.js');
const near = (a, b, e) => assert.ok(Math.abs(a - b) <= (e || 1e-9), a + ' vs ' + b);

test('fieldBox: Platz fuer Kacheln, Formflaeche passt in die Breite', () => {
  ['tri', 'quad'].forEach(s => {
    const b = C.fieldBox(s, 343, 68, 51, 22, 6);
    assert.ok(b.rect.x >= 68 && b.rect.x + b.rect.w <= 343 - 68 + 1e-9, s); assert.ok(b.rect.h > 100); assert.ok(b.height > b.rect.y + b.rect.h);
  });
});
test('Pixel <-> Einheitspunkt', () => {
  const b = C.fieldBox('quad', 343, 68, 51, 22, 6), p = [0.3, 0.8], px = C.toPx(b, p), q = C.toUnit(b, px); near(q[0], 0.3); near(q[1], 0.8);
});
test('Ecke im Pixel -> Gewicht 1; Mitte -> gleiche Gewichte (Toleranz 0,01)', () => {
  ['tri', 'quad'].forEach(s => {
    const b = C.fieldBox(s, 343, 68, 51, 22, 6), V = M.SHAPES[s].verts;
    V.forEach((v, i) => { const px = C.toPx(b, v), w = M.weightsAt(s, C.pointFromPx(s, b, [px[0] + 3, px[1] - 2], 10)); near(w[i], 1, 0.01); near(w.reduce((a, c) => a + c, 0), 1); });
    const c = C.toPx(b, M.centerOf(s)), w = M.weightsAt(s, C.pointFromPx(s, b, [c[0] + 2, c[1] + 2], 10)); w.forEach(x => near(x, 1 / V.length, 0.01));
  });
});
test('Zeiger ausserhalb: Punkt bleibt in der Form', () => {
  const b = C.fieldBox('tri', 343, 68, 51, 22, 6), p = C.pointFromPx('tri', b, [5, 5], 0), w = M.weightsAt('tri', p); near(w.reduce((a, c) => a + c, 0), 1); w.forEach(x => assert.ok(x >= 0));
});
test('Kacheln liegen ausserhalb der Formflaeche und im Feld', () => {
  ['tri', 'quad'].forEach(s => {
    const b = C.fieldBox(s, 343, 68, 51, 22, 6), r = C.tileRects(s, b);
    assert.strictEqual(r.length, M.SHAPES[s].n);
    r.forEach(t => { assert.ok(t.x >= -0.5 && t.x + t.w <= 343.5, s + ' x ' + t.x); assert.ok(t.y >= -0.5 && t.y + t.h <= b.height + 0.5, s + ' y ' + t.y); });
  });
});
test('Tastenschritte: Pfeil 0,02, Umschalt 0,1, begrenzt', () => {
  const p = C.stepPoint('quad', [0.5, 0.5], 'ArrowRight', false); near(p[0], 0.52); near(p[1], 0.5);
  near(C.stepPoint('quad', [0.5, 0.5], 'ArrowUp', true)[1], 0.4);
  near(C.stepPoint('quad', [0.99, 0.5], 'ArrowRight', true)[0], 1);
  assert.strictEqual(C.stepPoint('quad', [0.5, 0.5], 'a', false), null);
  const t = C.stepPoint('tri', [0.5, 0], 'ArrowUp', false); near(t[1], 0);
});
test('percents: ganze Prozent, Summe 100', () => {
  assert.deepStrictEqual(C.percents([1 / 3, 1 / 3, 1 / 3]).reduce((a, b) => a + b), 100);
  assert.deepStrictEqual(C.percents([1, 0, 0]), [100, 0, 0]);
  assert.strictEqual(C.describe([0.5, 0.5], ['Zeitung', 'Y2K']), 'Zeitung 50 %, Y2K 50 %');
});
