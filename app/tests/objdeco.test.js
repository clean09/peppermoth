'use strict';
const test = require('node:test');
const assert = require('node:assert');
const D = require('../objdeco.js');

test('Ohne Felder: keine Deko (pixelgleich)', () => {
  assert.strictEqual(D.normalize(null), null);
  assert.strictEqual(D.normalize({}), null);
  assert.strictEqual(D.has({ role: 'top', on: true, deco: null }), false);
  assert.strictEqual(D.has({ role: 'top', on: true }), false);
  assert.strictEqual(D.has({ role: 'src', on: true, deco: { shadow: {} } }), false);   // mit dem Projekt-Look: kein eigener Umriss
});
test('Normalisieren fuellt Vorgaben und begrenzt', () => {
  const n = D.normalize({ shadow: { dx: 999, blur: -5, col: 'rot' }, glow: {} });
  assert.strictEqual(n.shadow.dx, 120); assert.strictEqual(n.shadow.blur, 0); assert.strictEqual(n.shadow.col, D.DEF.shadow.col); assert.strictEqual(n.glow.r, D.DEF.glow.r);
  assert.ok(!n.outline);
});
test('Ein-/Ausschalten legt Vorgabe an und raeumt auf', () => {
  const L = { role: 'top', on: true, deco: null };
  assert.strictEqual(D.toggle(L, 'shadow'), true); assert.ok(L.deco.shadow); assert.ok(D.has(L));
  assert.strictEqual(D.toggle(L, 'outline'), true);
  assert.strictEqual(D.toggle(L, 'shadow'), false); assert.ok(!L.deco.shadow);
  assert.strictEqual(D.toggle(L, 'outline'), false); assert.strictEqual(L.deco, null);
  assert.strictEqual(D.toggle(L, 'unsinn'), false);
});
test('Harter Schatten: keine Unschaerfe, volle Deckkraft', () => {
  const L = { role: 'top', deco: null }; const s = D.shadowStyle(L, true);
  assert.strictEqual(s.blur, 0); assert.strictEqual(s.op, 1); assert.ok(Math.abs(s.dx) >= 3);
  D.shadowStyle(L, false); assert.strictEqual(L.deco.shadow.blur, D.DEF.shadow.blur);
});
