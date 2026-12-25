'use strict';
/* DotLab Phase 4 F10 - Tests der Export-Planung (rein). WebCodecs selbst laeuft nur im Browser (tests/videoexport.html). Aufruf: node --test tests/videoexport.test.js */
const test = require('node:test');
const assert = require('node:assert');
const VE = require('../videoexport.js');

test('plan: Bildzahl = Dauer x Bilder/s, mindestens 1', () => {
  assert.strictEqual(VE.plan(10, 30, [640, 360], 1).frames, 300);
  assert.strictEqual(VE.plan(2.5, 24, [640, 360], 1).frames, 60);
  assert.strictEqual(VE.plan(0, 30, [640, 360], 1).frames, 1);
  assert.strictEqual(VE.plan(-3, 30, [640, 360], 1).frames, 1);
  assert.strictEqual(VE.plan(4, 0, [640, 360], 1).fps, 30);
});

test('plan: Groesse folgt dem Faktor, ist gerade und auf die laengste Seite begrenzt', () => {
  const a = VE.plan(1, 30, [1280, 800], 1, 2560); assert.deepStrictEqual([a.W, a.H, a.k], [1280, 800, 1]);
  const b = VE.plan(1, 30, [1280, 800], 4, 2560); assert.strictEqual(b.W, 2560); assert.strictEqual(b.H, 1600); assert.strictEqual(b.k, 2);
  const c = VE.plan(1, 30, [641, 361], 1); assert.ok(c.W % 2 === 0 && c.H % 2 === 0);
  const d = VE.plan(1, 30, [8000, 4000], 1, 2560); assert.ok(d.W <= 2560 && d.k < 1);
  const e = VE.plan(1, 30, [100, 100], 0.01); assert.strictEqual(e.k, 0.25);
});
