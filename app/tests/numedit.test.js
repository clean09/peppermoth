'use strict';
const test = require('node:test');
const assert = require('node:assert');
const N = require('../numedit.js');

test('parse: Komma und Punkt, Einheit, Minus', () => {
  assert.strictEqual(N.parse('0,5', 0, 1, 0.01), 0.5);
  assert.strictEqual(N.parse('0.5', 0, 1, 0.01), 0.5);
  assert.strictEqual(N.parse(' 42 % ', 0, 100, 1), 42);
  assert.strictEqual(N.parse('.25', 0, 1, 0.01), 0.25);
  assert.strictEqual(N.parse('−2', -5, 5, 1), -2);
  assert.strictEqual(N.parse('-2,5', -5, 5, 0.5), -2.5);
});
test('parse: ungueltig gibt null', () => {
  assert.strictEqual(N.parse('', 0, 1, 0.1), null);
  assert.strictEqual(N.parse('abc', 0, 1, 0.1), null);
  assert.strictEqual(N.parse(null, 0, 1, 0.1), null);
  assert.strictEqual(N.parse('-', 0, 1, 0.1), null);
});
test('parse: klemmt und rundet auf den Schritt', () => {
  assert.strictEqual(N.parse('7', 0, 1, 0.01), 1);
  assert.strictEqual(N.parse('-3', 0, 1, 0.01), 0);
  assert.strictEqual(N.parse('0,333', 0, 1, 0.01), 0.33);
  assert.strictEqual(N.parse('0,3', 0, 1, 0.1), 0.3);
  assert.strictEqual(N.parse('7', 2, 16, 3), 8);          // vom Minimum aus gezaehlt: 2, 5, 8, 11, 14
  assert.strictEqual(N.parse('100', 2, 16, 3), 14);       // 17 waere ueber dem Maximum
  assert.strictEqual(N.parse('0,15', 0.1, 1, 0.05), 0.15);
});
test('nudge: Schritt, Umschalt x10, Klemmen', () => {
  assert.strictEqual(N.nudge(0.5, 1, false, 0, 1, 0.01), 0.51);
  assert.strictEqual(N.nudge(0.5, -1, true, 0, 1, 0.01), 0.4);
  assert.strictEqual(N.nudge(0.95, 1, true, 0, 1, 0.01), 1);
  assert.strictEqual(N.nudge(0.02, -1, true, 0, 1, 0.01), 0);
  assert.strictEqual(N.nudge(3, 1, false, 0, 10, 1), 4);
});
