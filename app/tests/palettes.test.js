'use strict';
/* DotLab Phase 4 F3 - Tests der eigenen Paletten (reine Funktionen). Aufruf: node --test tests/palettes.test.js */
const test = require('node:test');
const assert = require('node:assert');
const P = require('../palettes.js');

const mem = (init) => { const m = new Map(Object.entries(init || {})); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, m }; };

test('cleanColors: nur #rrggbb, klein, hoechstens 32', () => {
  assert.deepStrictEqual(P.cleanColors(['#FFAA00', ' #00ff00 ', 'rot', '#fff', 5, null]), ['#ffaa00', '#00ff00']);
  assert.strictEqual(P.cleanColors(Array(50).fill('#123456')).length, 32);
  assert.deepStrictEqual(P.cleanColors('x'), []);
});

test('add: neuer Name wird angehängt, gleicher Name (egal ob gross/klein) ersetzt', () => {
  let s = P.loadStore(mem());
  assert.deepStrictEqual(s.items, []);
  const a = P.add(s, '  Mein   Rot ', ['#ff0000', '#000000'], 'nearest');
  assert.ok(a.ok); assert.strictEqual(a.item.name, 'Mein Rot'); assert.strictEqual(a.item.mode, 'nearest'); assert.strictEqual(a.replaced, false);
  assert.strictEqual(s.items.length, 0, 'Eingabe bleibt unveraendert');
  s = a.store;
  const b = P.add(s, 'mein rot', ['#111111', '#eeeeee', '#ff00ff'], 'kaputt');
  assert.ok(b.ok && b.replaced); assert.strictEqual(b.store.items.length, 1); assert.strictEqual(b.item.id, a.item.id);
  assert.strictEqual(b.item.mode, 'luma'); assert.strictEqual(b.item.colors.length, 3);
  const c = P.add(b.store, 'Blau', ['#0000ff', '#ffffff']);
  assert.strictEqual(c.store.items.length, 2); assert.notStrictEqual(c.item.id, a.item.id);
});

test('add: Fehler bei leerem Namen, zu wenigen Farben und voller Liste', () => {
  const s = P.loadStore(mem());
  assert.strictEqual(P.add(s, '   ', ['#000000', '#ffffff']).ok, false);
  assert.strictEqual(P.add(s, 'X', ['#000000']).ok, false);
  assert.match(P.add(s, 'X', ['#000000', 'blau']).error, /zwei Farben/);
  let st = s; for (let i = 0; i < P.MAX_ITEMS; i++) st = P.add(st, 'P' + i, ['#000000', '#ffffff']).store;
  assert.strictEqual(st.items.length, P.MAX_ITEMS);
  assert.strictEqual(P.add(st, 'zu viel', ['#000000', '#ffffff']).ok, false);
  assert.ok(P.add(st, 'p0', ['#111111', '#ffffff']).ok, 'Ersetzen geht auch bei voller Liste');
});

test('remove: entfernt genau einen Eintrag', () => {
  let s = P.add(P.loadStore(mem()), 'A', ['#000000', '#ffffff']).store; s = P.add(s, 'B', ['#000000', '#ffffff']).store;
  const r = P.remove(s, s.items[0].id);
  assert.ok(r.removed); assert.deepStrictEqual(r.items.map(i => i.name), ['B']);
  assert.strictEqual(P.remove(r, 'pal:99').removed, false);
});

test('Speichern und Neuladen: gleicher Inhalt, laufende Nummer bleibt', () => {
  const st = mem();
  let s = P.add(P.loadStore(st), 'Eins', ['#102030', '#a0b0c0'], 'luma').store; s = P.add(s, 'Zwei', ['#000000', '#ffffff', '#ff0000'], 'nearest').store;
  assert.ok(P.saveStore(st, s));
  const s2 = P.loadStore(st);
  assert.deepStrictEqual(s2.items, s.items); assert.strictEqual(s2.seq, 2);
  s = P.remove(s2, 'pal:2'); const n = P.add(s, 'Drei', ['#000000', '#ffffff']);
  assert.strictEqual(n.item.id, 'pal:3', 'Nummern werden nicht wiederverwendet');
});

test('loadStore: kaputter oder fremder Speicher ergibt leere Liste, kaputte Eintraege fallen weg', () => {
  assert.deepStrictEqual(P.loadStore(mem({ 'dotlab.pal.v1': 'nicht json' })).items, []);
  assert.deepStrictEqual(P.loadStore(mem({ 'dotlab.pal.v1': JSON.stringify({ v: 2, items: [] }) })).items, []);
  const s = P.loadStore(mem({ 'dotlab.pal.v1': JSON.stringify({ v: 1, seq: 0, items: [{ id: 'pal:7', name: 'ok', colors: ['#000000', '#ffffff'] }, { id: 'x', name: '', colors: ['#000000', '#ffffff'] }, { id: 'y', name: 'eins', colors: ['#000000'] }, 5] }) }));
  assert.deepStrictEqual(s.items.map(i => i.name), ['ok']); assert.strictEqual(s.seq, 7);
  assert.deepStrictEqual(P.loadStore(null).items, []);
  assert.strictEqual(P.saveStore({ setItem() { throw new Error('voll'); } }, s), false);
});

test('parseImport: Liste, Objekt mit Namen, Fehler', () => {
  assert.deepStrictEqual(P.parseImport('["#000000","#ffffff","x"]', 'datei'), { name: 'datei', colors: ['#000000', '#ffffff'], mode: null });
  assert.deepStrictEqual(P.parseImport('{"name":"Herbst","mode":"nearest","colors":["#aa5500","#ffcc00"]}'), { name: 'Herbst', colors: ['#aa5500', '#ffcc00'], mode: 'nearest' });
  assert.strictEqual(P.parseImport('{"colors":["#000000","#111111"]}').name, 'Importiert');
  assert.throws(() => P.parseImport('{"colors":["#000000"]}'), /zu wenige/);
  assert.throws(() => P.parseImport('kein json'));
});

test('freeName: vergibt freie Namen; toExport kopiert', () => {
  let s = P.add(P.loadStore(mem()), 'Herbst', ['#000000', '#ffffff']).store;
  assert.strictEqual(P.freeName(s, 'Herbst'), 'Herbst 2');
  s = P.add(s, 'Herbst 2', ['#000000', '#ffffff']).store;
  assert.strictEqual(P.freeName(s, 'herbst'), 'herbst 3');
  assert.strictEqual(P.freeName(s, ''), 'Palette');
  const e = P.toExport(s.items[0]); e.colors.push('#123456'); assert.strictEqual(s.items[0].colors.length, 2);
});
