'use strict';
/* DotLab Phase 4 F8 - Tests der Schnappschuesse (reine Funktionen). Aufruf: node --test tests/snapshots.test.js */
const test = require('node:test');
const assert = require('node:assert');
const Sn = require('../snapshots.js');

const mem = (init) => { const m = new Map(Object.entries(init || {})); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, m }; };
const TH = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
const ST = (mode) => ({ style: { mode }, __v: 3 });

test('add: Standardnamen zaehlen hoch, eigener Name wird bereinigt, Eingabe bleibt unveraendert', () => {
  const s0 = Sn.loadStore(mem());
  const a = Sn.add(s0, '', ST('raster'), TH, 5);
  assert.ok(a.ok); assert.strictEqual(a.item.name, 'Stand 1'); assert.strictEqual(a.item.id, 'snap:1'); assert.strictEqual(a.item.t, 5);
  assert.strictEqual(s0.items.length, 0);
  const b = Sn.add(a.store, '  Mein   Look ', ST('ascii'), TH);
  assert.strictEqual(b.item.name, 'Mein Look');
  const c = Sn.add(b.store, '', ST('ed'), '');
  assert.strictEqual(c.item.name, 'Stand 2'); assert.strictEqual(c.item.thumb, '');
});

test('add: doppelte Namen werden unterscheidbar; Zustand Pflicht; Grenze 12', () => {
  let s = Sn.add(Sn.loadStore(mem()), 'Rot', ST('a'), TH).store;
  const d = Sn.add(s, 'rot', ST('b'), TH); assert.strictEqual(d.item.name, 'rot 2');
  assert.strictEqual(Sn.add(s, 'X', null, TH).ok, false);
  for (let i = 0; i < Sn.MAX_ITEMS - 1; i++) s = Sn.add(s, 'N' + i, ST('a'), TH).store;
  assert.strictEqual(s.items.length, Sn.MAX_ITEMS);
  const full = Sn.add(s, 'zu viel', ST('a'), TH); assert.strictEqual(full.ok, false); assert.match(full.error, /höchstens 12/);
  assert.strictEqual(Sn.remove(s, 'snap:1').items.length, Sn.MAX_ITEMS - 1);
});

test('rename: leerer Name abgelehnt, Doppelte unterscheidbar, eigener Name bleibt', () => {
  let s = Sn.add(Sn.loadStore(mem()), 'A', ST('a'), TH).store; s = Sn.add(s, 'B', ST('b'), TH).store;
  assert.strictEqual(Sn.rename(s, 'snap:2', '   ').ok, false);
  assert.strictEqual(Sn.rename(s, 'snap:9', 'X').ok, false);
  const r = Sn.rename(s, 'snap:2', 'a'); assert.strictEqual(r.item.name, 'a 2');
  const same = Sn.rename(s, 'snap:1', 'A'); assert.strictEqual(same.item.name, 'A', 'sich selbst nicht als Doppelt zaehlen');
  assert.strictEqual(s.items[1].name, 'B', 'Eingabe unveraendert');
});

test('remove/find; Nummern werden nicht wiederverwendet', () => {
  let s = Sn.add(Sn.loadStore(mem()), 'A', ST('a'), TH).store; s = Sn.add(s, 'B', ST('b'), TH).store;
  assert.strictEqual(Sn.find(s, 'snap:2').name, 'B'); assert.strictEqual(Sn.find(s, 'snap:7'), null);
  const r = Sn.remove(s, 'snap:2'); assert.ok(r.removed); assert.strictEqual(Sn.remove(r, 'snap:2').removed, false);
  assert.strictEqual(Sn.add(r, '', ST('c'), TH).item.id, 'snap:3');
});

test('Speichern und Neuladen; kaputter Speicher; Grenze beim Laden; Schreibfehler', () => {
  const st = mem();
  let s = Sn.add(Sn.loadStore(st), 'Eins', ST('raster'), TH, 1).store; s = Sn.add(s, 'Zwei', ST('ascii'), TH, 2).store;
  assert.ok(Sn.saveStore(st, s));
  const s2 = Sn.loadStore(st);
  assert.deepStrictEqual(s2.items, s.items); assert.strictEqual(s2.seq, 2);
  assert.deepStrictEqual(Sn.loadStore(mem({ 'dotlab.snap.v1': 'x' })).items, []);
  assert.deepStrictEqual(Sn.loadStore(mem({ 'dotlab.snap.v1': '{"v":2,"items":[]}' })).items, []);
  const bad = Sn.loadStore(mem({ 'dotlab.snap.v1': JSON.stringify({ v: 1, seq: 0, items: [{ id: 'snap:4', name: 'ok', state: { a: 1 }, thumb: 'javascript:alert(1)' }, { id: 'q', name: '', state: {} }, { id: 'r', name: 'ohne Zustand' }, 7] }) }));
  assert.deepStrictEqual(bad.items.map(i => i.name), ['ok']); assert.strictEqual(bad.items[0].thumb, '', 'fremde Vorschau-Adressen fallen weg'); assert.strictEqual(bad.seq, 4);
  const many = Array.from({ length: 20 }, (_, i) => ({ id: 'snap:' + (i + 1), name: 'n' + i, state: {} }));
  assert.strictEqual(Sn.loadStore(mem({ 'dotlab.snap.v1': JSON.stringify({ v: 1, seq: 20, items: many }) })).items.length, Sn.MAX_ITEMS);
  assert.strictEqual(Sn.saveStore({ setItem() { throw new Error('voll'); } }, s), false);
});

test('Groesse: zwoelf Schnappschuesse mit typischem Zustand bleiben klein', () => {
  let s = Sn.loadStore(mem());
  const state = { style: { mode: 'halftone', ht: { cell: 8 } }, col: { colors: ['#000000', '#ffffff'] }, fx: [], mod: {}, __v: 3 };
  const thumb = 'data:image/jpeg;base64,' + 'A'.repeat(7000);
  for (let i = 0; i < Sn.MAX_ITEMS; i++) s = Sn.add(s, '', state, thumb).store;
  assert.ok(JSON.stringify({ v: 1, seq: s.seq, items: s.items }).length < 150000);
});
