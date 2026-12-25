'use strict';
/* Stufe 13 F2: Einbau der Textgriffe (reine Teile von ctltext.js). Aufruf: node --test tests/ctltext.test.js */
const test = require('node:test');
const assert = require('node:assert');
const T = require('../ctltext.js');
const near = (a, b, e) => assert.ok(Math.abs(a - b) <= (e == null ? 1e-9 : e), a + ' vs ' + b);
const ctx = { W: 1600, H: 1000, box: b => ({ w: b.size * 4000, h: b.size * 1200 }) };
const B = () => ({ on: true, text: 'Hallo', x: 0.5, y: 0.5, size: 0.1, rot: 0 });

test('diffOf: nur geaenderte Felder, als Pfade fuer onSet', () => {
  const b = B();
  assert.deepStrictEqual(T.diffOf(b, { cx: 900 }, ctx), [['text.x', 900 / 1600]]);
  const d = T.diffOf(b, { cx: 800, cy: 400, rot: 15 }, ctx); assert.deepStrictEqual(d.map(x => x[0]), ['text.y', 'text.rot']);
  assert.deepStrictEqual(T.diffOf(b, {}, ctx), []);
});
test('diffOf: Groesse folgt der Breite, begrenzt auf den Bereich des Reglers 0,02..0,8', () => {
  const b = B(); const d = T.diffOf(b, { w: 800, cx: 800, cy: 500 }, ctx); near(d.find(x => x[0] === 'text.size')[1], 0.2);
  near(T.diffOf(b, { w: 1e6 }, ctx).find(x => x[0] === 'text.size')[1], 0.8); near(T.diffOf(b, { w: 1 }, ctx).find(x => x[0] === 'text.size')[1], 0.02);
});
test('diffOf: das Original bleibt unveraendert', () => { const b = B(); T.diffOf(b, { cx: 1, cy: 2, w: 3, rot: 4 }, ctx); assert.deepStrictEqual(b, B()); });
test('framed: aus bei ausgeschaltetem Text und Flaechenfuellung', () => {
  assert.strictEqual(T.framed(B()), true); assert.strictEqual(T.framed(Object.assign(B(), { on: false })), false); assert.strictEqual(T.framed(Object.assign(B(), { fill: true })), false); assert.strictEqual(T.framed(null), false);
});
