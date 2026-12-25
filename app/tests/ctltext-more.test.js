'use strict';
/* Stufe 14 A2c: Griffe fuer weitere Textbloecke (reine Teile von ctltext.js). Aufruf: node --test tests/ctltext-more.test.js */
const test = require('node:test');
const assert = require('node:assert');
const T = require('../ctltext.js');
const ctx = { W: 1600, H: 1000, box: b => ({ w: b.size * 4000, h: b.size * 1200 }) };

test('diffOf mit Vorsatz: Pfade der weiteren Bloecke', () => {
  const m = { text: 'B', x: 0.5, y: 0.2, size: 0.05, rot: 0 };
  assert.deepStrictEqual(T.diffOf(m, { cx: 800 + 160 }, ctx, 'text.more.1.').map(d => d[0]), ['text.more.1.x']);
  assert.deepStrictEqual(T.diffOf(m, { cx: 800 }, ctx), []);
});
test('blockOfPath und blockOfLabel', () => {
  assert.strictEqual(T.blockOfPath('text.more.2.size'), 2);
  assert.strictEqual(T.blockOfPath('text.size'), -1);
  assert.strictEqual(T.blockOfPath('src.x'), null);
  assert.strictEqual(T.blockOfPath('text.more.0.x'), 0);
  assert.strictEqual(T.blockOfLabel('Text von Block 2'), 0);
  assert.strictEqual(T.blockOfLabel('Text von Block 4'), 2);
  assert.strictEqual(T.blockOfLabel('Text'), -1);
  assert.strictEqual(T.blockOfLabel('Größe'), null);
});
test('framedMore: ohne Text oder mit Flaechenfuellung kein Rahmen, fehlendes on zaehlt als an', () => {
  assert.strictEqual(T.framedMore({ text: 'A' }), true);
  assert.strictEqual(T.framedMore({ text: '' }), false);
  assert.strictEqual(T.framedMore({ text: 'A', on: false }), false);
  assert.strictEqual(T.framedMore({ text: 'A', fill: true }), false);
  assert.strictEqual(T.framedMore(null), false);
});
