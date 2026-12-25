'use strict';
const test = require('node:test'), assert = require('node:assert');
const U = require('../undostrip.js');
test('Bildstreifen: Fenster der letzten 20 Staende enthaelt immer den aktuellen', () => {
  assert.deepStrictEqual(U.windowOf(5, 2), { from: 0, to: 5 });
  assert.deepStrictEqual(U.windowOf(80, 79), { from: 60, to: 80 });
  assert.deepStrictEqual(U.windowOf(80, 70), { from: 60, to: 80 });
  const w = U.windowOf(80, 30); assert.ok(w.from <= 30 && 30 < w.to && w.to - w.from === 20);
  const w0 = U.windowOf(80, 0); assert.deepStrictEqual(w0, { from: 0, to: 20 });
});
test('Bildstreifen: Pruefsumme unterscheidet Zustaende', () => { assert.notStrictEqual(U.fnv('{"a":1}'), U.fnv('{"a":2}')); assert.strictEqual(U.fnv('x'), U.fnv('x')); });
