'use strict';
/* Stufe 8b F: Daumenkino - reine Logik (Reihenfolge, Startposition, Zustandsautomat, Takt, Fortschritt). */
const test = require('node:test');
const assert = require('node:assert');
const F = require('../flipbook.js');

const E = n => Array.from({ length: n }, (_, i) => ({ id: 'look:' + i, name: 'Look ' + i, kind: 'look', data: { style: {} } }));

test('lookList: nur Looks mit Daten, Reihenfolge bleibt', () => {
  const mixed = [{ id: 'r', kind: 'recipe', data: {} }, ...E(3), { id: 'p', kind: 'preset', data: {} }, { id: 'look:x', kind: 'look' }];
  assert.deepStrictEqual(F.lookList(mixed).map(e => e.id), ['look:0', 'look:1', 'look:2']);
  assert.deepStrictEqual(F.lookList(null), []);
});

test('startIndex: der naechste nach dem aktuellen, mit Umbruch; unbekannt -> erster', () => {
  const l = E(4);
  assert.strictEqual(F.startIndex(l, 'look:1'), 2);
  assert.strictEqual(F.startIndex(l, 'look:3'), 0);
  assert.strictEqual(F.startIndex(l, null), 0);
  assert.strictEqual(F.startIndex(l, 'gibt-es-nicht'), 0);
  assert.strictEqual(F.startIndex([], 'look:1'), -1);
});

test('counter: zweistellig, Breite folgt der Gesamtzahl', () => {
  assert.strictEqual(F.counter(6, 51), '07 / 51');
  assert.strictEqual(F.counter(0, 9), '01 / 09');
  assert.strictEqual(F.counter(99, 120), '100 / 120');
});

test('Takt: Standard 1,2 s, wählbar 0,6 / 1,2 / 2 s, sonst abgelehnt', () => {
  assert.deepStrictEqual(F.BEATS, [600, 1200, 2000]);
  const m = F.createMachine();
  assert.strictEqual(m.beat, 1200);
  assert.strictEqual(m.setBeat(600), true); assert.strictEqual(m.beat, 600);
  assert.strictEqual(m.setBeat(700), false); assert.strictEqual(m.beat, 600);
  m.start(5, 0, 2000); assert.strictEqual(m.beat, 2000);
  const m2 = F.createMachine(); m2.start(5, 0, 999); assert.strictEqual(m2.beat, 1200);
});

test('Automat: Start, Taktschnitte mit Umbruch', () => {
  const m = F.createMachine();
  assert.strictEqual(m.state, 'idle'); assert.strictEqual(m.active, false);
  assert.strictEqual(m.start(0, 0), false);
  assert.strictEqual(m.start(3, 2), true);
  assert.strictEqual(m.state, 'running'); assert.strictEqual(m.index, 2);
  assert.strictEqual(m.start(3, 0), false);   // laeuft schon
  m.tick(); assert.strictEqual(m.index, 0);
  m.tick(); assert.strictEqual(m.index, 1);
});

test('Automat: Anhalten/Weiter, im Stillstand kein Taktschnitt', () => {
  const m = F.createMachine(); m.start(4, 0);
  assert.strictEqual(m.pause(), true); assert.strictEqual(m.state, 'paused');
  assert.strictEqual(m.pause(), false);
  assert.strictEqual(m.tick(), false); assert.strictEqual(m.index, 0);
  assert.strictEqual(m.toggle(), true); assert.strictEqual(m.state, 'running');
  assert.strictEqual(m.toggle(), true); assert.strictEqual(m.state, 'paused');
});

test('Automat: Pfeiltasten blaettern in beide Richtungen mit Umbruch und halten an', () => {
  const m = F.createMachine(); m.start(3, 0);
  m.step(-1); assert.strictEqual(m.index, 2); assert.strictEqual(m.state, 'paused');
  m.step(1); assert.strictEqual(m.index, 0);
  m.step(1); assert.strictEqual(m.index, 1); assert.strictEqual(m.state, 'paused');
});

test('Automat: Uebernehmen und Abbrechen sind endgueltig', () => {
  const a = F.createMachine(); a.start(3, 1);
  assert.strictEqual(a.accept(), true); assert.strictEqual(a.state, 'accepted'); assert.strictEqual(a.active, false);
  assert.strictEqual(a.tick(), false); assert.strictEqual(a.cancel(), false); assert.strictEqual(a.step(1), false);
  const c = F.createMachine(); c.start(3, 1); c.pause();
  assert.strictEqual(c.cancel(), true); assert.strictEqual(c.state, 'cancelled');
  assert.strictEqual(c.accept(), false); assert.strictEqual(c.resume(), false);
  assert.strictEqual(c.start(3, 0), true);   // danach ist ein neuer Lauf moeglich
});

test('progress: 0..1 geklemmt, bei reduzierter Bewegung nur Viertelstufen', () => {
  assert.strictEqual(F.progress(0, 1000), 0);
  assert.strictEqual(F.progress(500, 1000), 0.5);
  assert.strictEqual(F.progress(2000, 1000), 1);
  assert.strictEqual(F.progress(-5, 1000), 0);
  assert.strictEqual(F.progress(10, 0), 0);
  assert.strictEqual(F.progress(260, 1000, true), 0.25);
  assert.strictEqual(F.progress(990, 1000, true), 0.75);
  assert.strictEqual(F.progress(100, 1000, true), 0);
});

test('nextDue: Takt ab Anwenden, nie vor MIN_SHOW nach dem fertigen Bild', () => {
  assert.strictEqual(F.nextDue(1000, 1100, 600), 1600);
  assert.strictEqual(F.nextDue(1000, 1700, 600), 1700 + F.MIN_SHOW);   // Bild kam spaet: nicht stapeln
});
