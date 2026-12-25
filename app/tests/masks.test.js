'use strict';
/* DotLab Phase 4 F1 - Tests der Masken-Logik (reine Funktionen). Aufruf: node --test tests/masks.test.js */
const test = require('node:test');
const assert = require('node:assert');
const M = require('../masks.js');

test('normalize: fehlend/ungueltig = keine Maske, sonst src/inv/soft mit Grenzen', () => {
  assert.strictEqual(M.normalize(undefined), null);
  assert.strictEqual(M.normalize('x'), null);
  assert.deepStrictEqual(M.normalize({}), { src: 'subject', inv: false, soft: 0 });
  assert.deepStrictEqual(M.normalize({ src: 'subject', inv: 1, soft: 99 }), { src: 'subject', inv: true, soft: M.SOFT_MAX });
  assert.strictEqual(M.normalize({ soft: -5 }).soft, 0);
});

test('modeOf / setMode: Alles entfernt das Feld, Motiv/Hintergrund setzen inv, Rand bleibt', () => {
  const e = { id: 'glow', p: {} };
  assert.strictEqual(M.modeOf(e.mask), 'all');
  M.setMode(e, 'subject'); assert.strictEqual(M.modeOf(e.mask), 'subject'); assert.strictEqual(e.mask.inv, false);
  M.setSoft(e, 7); M.setMode(e, 'bg'); assert.strictEqual(M.modeOf(e.mask), 'bg'); assert.strictEqual(e.mask.soft, 7);
  M.setMode(e, 'all'); assert.ok(!('mask' in e));
  assert.deepStrictEqual(M.setSoft({}, 5), {});   // ohne Maske kein Rand
});

test('isActive: ohne Maskenbild verhaelt sich jede Angabe wie Alles', () => {
  assert.strictEqual(M.isActive({ inv: false }, false), false);
  assert.strictEqual(M.isActive({ inv: false }, true), true);
  assert.strictEqual(M.isActive(undefined, true), false);
});

test('softSigma: waechst mit k, gedeckelt auf 24', () => {
  assert.strictEqual(M.softSigma({ soft: 0 }, 1), 0);
  assert.strictEqual(M.softSigma({ soft: 10 }, 2), 20);
  assert.strictEqual(M.softSigma({ soft: 20 }, 3), 24);
  assert.strictEqual(M.softSigma(undefined, 2), 0);
});

test('toRGBA: Graustufen, Zeilen gespiegelt (unten zuerst), Alpha 255', () => {
  const d = Uint8Array.from([10, 20, 30, 40, 50, 60]);   // 3 x 2, oben: 10 20 30, unten: 40 50 60
  const o = M.toRGBA(d, 3, 2);
  assert.strictEqual(o.length, 24);
  assert.deepStrictEqual(Array.from(o.slice(0, 4)), [40, 40, 40, 255]);    // erste GL-Zeile = untere Bildzeile
  assert.deepStrictEqual(Array.from(o.slice(12, 16)), [10, 10, 10, 255]);
});

test('coverage / validMask / packMask', () => {
  assert.strictEqual(M.coverage(Uint8Array.from([0, 255, 255, 0])), 0.5);
  assert.strictEqual(M.coverage(new Uint8Array(0)), 0);
  assert.strictEqual(M.validMask(new Uint8Array(6), 3, 2), true);
  assert.strictEqual(M.validMask(new Uint8Array(5), 3, 2), false);
  assert.strictEqual(M.validMask(null, 3, 2), false);
  assert.strictEqual(M.validMask(new Uint8Array(6), 3.5, 2), false);
  assert.strictEqual(M.packMask(null), null);
  assert.deepStrictEqual(M.packMask({ data: [1], w: 1, h: 1 }), { bytes: [1], w: 1, h: 1 });
});
