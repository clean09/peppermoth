'use strict';
const test = require('node:test'), assert = require('node:assert');
const E = require('../objeasy.js');

test('Einfach in drei Schritten: Schritt je nach Zustand', () => {
  assert.strictEqual(E.stepState({ layers: [] }, false).step, 1);
  assert.strictEqual(E.stepState({ layers: [] }, true).step, 2);
  const sub = { uid: 4, role: 'top', follow: true, shape: { zone: 'subject' } };
  const st = E.stepState({ layers: [{ uid: 1, role: 'top', follow: false, shape: null }, sub] }, true);
  assert.strictEqual(st.step, 3); assert.strictEqual(st.subject.uid, 4);
});
test('Einfach: nur ein am Bild haengendes Objekt mit Motiv-Form zaehlt als Motiv', () => {
  assert.ok(E.isSubject({ role: 'top', follow: true, shape: { zone: 'subject' } }));
  assert.ok(!E.isSubject({ role: 'top', follow: false, shape: { zone: 'subject' } }));
  assert.ok(!E.isSubject({ role: 'top', follow: true, shape: { zone: 'shape:3' } }));
  assert.ok(!E.isSubject(null));
});
