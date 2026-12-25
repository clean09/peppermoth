'use strict';
const test = require('node:test'), assert = require('node:assert');
const U = require('../uiscale.js');
test('Oberflaechengroesse: nur 90/100/125/150, sonst 100', () => {
  assert.deepStrictEqual(U.STEPS, [90, 100, 125, 150]);
  assert.strictEqual(U.norm('125'), 125); assert.strictEqual(U.norm(null), 100); assert.strictEqual(U.norm('200'), 100); assert.strictEqual(U.norm(149.6), 150);
});
test('Oberflaechengroesse: Stufe ueber 100 % nur, wenn das Fenster breit genug ist', () => {
  assert.strictEqual(U.effective(150, 1920), 150); assert.strictEqual(U.effective(150, 1400), 100); assert.strictEqual(U.effective(150, 1600), 125);
  assert.strictEqual(U.effective(125, 1400), 100); assert.strictEqual(U.effective(125, 1500), 125);
  assert.strictEqual(U.effective(90, 375), 90); assert.strictEqual(U.effective(100, 375), 100); assert.strictEqual(U.effective(125, 375), 100);
});
