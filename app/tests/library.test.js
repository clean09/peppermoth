'use strict';
/* DotLab Phase 3 K3 - Tests der Stil-Bibliothek (reine Funktionen). Aufruf: node --test tests/library.test.js */
const test = require('node:test');
const assert = require('node:assert');
const Lib = require('../library.js');

const mem = (init) => { const m = new Map(Object.entries(init || {})); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, m }; };
const LOOKS = [{ name: 'Zeitung', s: { style: { mode: 'halftone' } } }, { name: 'Vier Grüntöne', s: { style: { mode: 'ascii' } } }];
const RECIPES = [{ name: 'Cybersigilism', cable: 'sigil', nodes: [{ id: 's', type: 'source' }] }, { name: 'Gewitter', cable: 'bone', nodes: [] }];
const PRESET = { style: { mode: 'raster' }, __v: 3 };
const OWNREC = { name: 'Mein Netz', own: true, cable: 'vein', nodes: [{ id: 'n1', type: 'source', x: 0, y: 0, p: {}, in: {} }] };

test('mergeAll: Looks, Rezepte und eigene Eintraege mit einheitlicher Form', () => {
  const store = { v: 1, seq: 1, entries: [{ id: 'own:1', name: 'P1', kind: 'preset', data: PRESET }] };
  const all = Lib.mergeAll(LOOKS, RECIPES, store);
  assert.strictEqual(all.length, 5);
  assert.deepStrictEqual(all.map(e => e.kind), ['look', 'look', 'recipe', 'recipe', 'preset']);
  assert.deepStrictEqual(all.map(e => e.scope), ['style', 'style', 'graph', 'graph', 'state']);
  assert.deepStrictEqual(all.map(e => e.own), [false, false, false, false, true]);
  assert.strictEqual(all[0].id, 'look:0'); assert.strictEqual(all[2].id, 'recipe:Cybersigilism');
  assert.strictEqual(all[0].data, LOOKS[0].s); assert.deepStrictEqual(all[0].tags, ['halftone']);
  assert.strictEqual(new Set(all.map(e => e.id)).size, 5);
});

test('migrateOld / loadStore: alte Speicher werden einmalig uebernommen, alte Schluessel bleiben', () => {
  const st = mem({ 'dotlab.presets.v2': JSON.stringify({ Alt: PRESET }), 'dotlab.recipes': JSON.stringify([OWNREC]) });
  const s = Lib.loadStore(st);
  assert.strictEqual(s.entries.length, 2);
  assert.deepStrictEqual(s.entries.map(e => e.kind + ':' + e.name), ['preset:Alt', 'recipe:Mein Netz']);
  assert.ok(s.entries.every(e => e.own));
  assert.ok(st.m.has(Lib.KEY)); assert.ok(st.m.has('dotlab.presets.v2')); assert.ok(st.m.has('dotlab.recipes'));
  // zweiter Start: nichts wird erneut uebernommen, auch wenn der alte Speicher sich aendert
  st.setItem('dotlab.presets.v2', JSON.stringify({ Alt: PRESET, Neu: PRESET }));
  const s2 = Lib.loadStore(st);
  assert.strictEqual(s2.entries.length, 2);
  assert.deepStrictEqual(s2.entries.map(e => e.id), s.entries.map(e => e.id));
});

test('loadStore: ohne alte Speicher leer; kaputte Speicher fuehren nicht zum Absturz', () => {
  assert.strictEqual(Lib.loadStore(mem()).entries.length, 0);
  assert.strictEqual(Lib.loadStore(mem({ 'dotlab.presets.v2': '{kaputt', 'dotlab.recipes': '42' })).entries.length, 0);
  assert.strictEqual(Lib.loadStore(mem({ 'dotlab.library.v1': 'x' })).entries.length, 0);
  assert.strictEqual(Lib.loadStore(null).entries.length, 0);
});

test('migrateOld: ungueltige Rezepte und Voreinstellungen werden uebersprungen', () => {
  const m = Lib.migrateOld({ A: PRESET, B: 'x', C: null }, [{ name: 'X' }, null, OWNREC], 0);
  assert.deepStrictEqual(m.entries.map(e => e.name), ['A', 'Mein Netz']);
  assert.strictEqual(m.seq, 2);
});

test('route / applyWith: Weiche je Art', () => {
  const calls = [];
  const hooks = { applyLook: (L, i) => calls.push(['look', L.name, i]), applyRecipe: rc => calls.push(['recipe', rc.name]), applyPreset: st => calls.push(['preset', st.style.mode]) };
  const all = Lib.mergeAll(LOOKS, RECIPES, { entries: [{ id: 'own:1', name: 'P', kind: 'preset', data: PRESET }] });
  all.forEach(e => assert.ok(Lib.applyWith(e, hooks)));
  assert.deepStrictEqual(calls, [['look', 'Zeitung', 0], ['look', 'Vier Grüntöne', 1], ['recipe', 'Cybersigilism'], ['recipe', 'Gewitter'], ['preset', 'raster']]);
  assert.strictEqual(Lib.route(all[2]).fn, 'applyRecipe');
  assert.strictEqual(Lib.applyWith({ kind: 'x' }, hooks), false);
  assert.strictEqual(Lib.applyWith(all[0], {}), false);
});

test('filterEntries: Art, Eigene, Suche (Umlaute, mehrere Woerter)', () => {
  const all = Lib.mergeAll(LOOKS, RECIPES, { entries: [{ id: 'own:1', name: 'Mein Würfel', kind: 'preset', data: PRESET }] });
  assert.strictEqual(Lib.filterEntries(all, { filter: 'all' }).length, 5);
  assert.strictEqual(Lib.filterEntries(all, { filter: 'look' }).length, 2);
  assert.strictEqual(Lib.filterEntries(all, { filter: 'recipe' }).length, 2);
  assert.deepStrictEqual(Lib.filterEntries(all, { filter: 'own' }).map(e => e.name), ['Mein Würfel']);
  assert.deepStrictEqual(Lib.filterEntries(all, { query: 'wuerfel' }).map(e => e.name), ['Mein Würfel']);
  assert.deepStrictEqual(Lib.filterEntries(all, { query: 'gewitter' }).map(e => e.name), ['Gewitter']);
  assert.deepStrictEqual(Lib.filterEntries(all, { query: 'rezept' }).map(e => e.kind), ['recipe', 'recipe']);
  assert.deepStrictEqual(Lib.filterEntries(all, { query: 'halftone zeit' }).map(e => e.name), ['Zeitung']);
  assert.strictEqual(Lib.filterEntries(all, { query: 'zzz' }).length, 0);
});

test('addOwn / renameOwn / removeOwn und Speichern/Neuladen', () => {
  const st = mem(); const s = Lib.loadStore(st);
  const a = Lib.addOwn(s, 'preset', ' Eins ', PRESET), b = Lib.addOwn(s, 'recipe', 'Zwei', OWNREC);
  assert.strictEqual(a.name, 'Eins'); assert.notStrictEqual(a.id, b.id);
  assert.strictEqual(Lib.addOwn(s, 'preset', 'Eins', { style: { mode: 'ascii' } }).id, a.id);   // gleicher Name ersetzt
  assert.strictEqual(s.entries.length, 2);
  assert.strictEqual(Lib.addOwn(s, 'preset', '   ', PRESET), null);
  assert.strictEqual(Lib.addOwn(s, 'look', 'X', PRESET), null);
  assert.strictEqual(Lib.renameOwn(s, a.id, 'Zwei'), true);   // gleiche Art (Voreinstellung) gibt es nicht doppelt -> erlaubt, da Zwei ein Rezept ist
  assert.strictEqual(Lib.renameOwn(s, a.id, ''), false);
  assert.strictEqual(Lib.renameOwn(s, 'own:99', 'Q'), false);
  const c = Lib.addOwn(s, 'preset', 'Drei', PRESET);
  assert.strictEqual(Lib.renameOwn(s, c.id, 'Zwei'), false);   // Name in gleicher Art vergeben
  assert.strictEqual(Lib.renameOwn(s, b.id, 'Zwei neu'), true); assert.strictEqual(b.data.name, 'Zwei neu');
  Lib.saveStore(st, s);
  const r = Lib.loadStore(st);
  assert.deepStrictEqual(r.entries.map(e => e.name), ['Zwei', 'Zwei neu', 'Drei']);
  assert.strictEqual(Lib.removeOwn(r, r.entries[0].id), true);
  assert.strictEqual(Lib.removeOwn(r, 'own:99'), false);
  assert.strictEqual(r.entries.length, 2);
  const n = Lib.addOwn(r, 'preset', 'Vier', PRESET);   // Zaehler laeuft weiter, keine Id doppelt
  assert.strictEqual(new Set(r.entries.map(e => e.id)).size, 3); assert.ok(!['own:1', 'own:2'].includes(n.id) || r.entries.filter(e => e.id === n.id).length === 1);
});
test('applyWith: Voreinstellung mit neuerer Formatversion wird abgelehnt (Meldung, nichts angewendet)', () => {
  const calls = [], toasts = [];
  const hooks = { stateVersion: 3, toast: (m, e) => toasts.push([m, e]), applyPreset: st => calls.push(st) };
  const neu = { id: 'own:9', name: 'Neu', kind: 'preset', data: { style: { mode: 'raster' }, __v: 99 } };
  assert.strictEqual(Lib.applyWith(neu, hooks), false);
  assert.strictEqual(calls.length, 0);
  assert.strictEqual(toasts.length, 1); assert.match(toasts[0][0], /neueren Version/); assert.strictEqual(toasts[0][1], true);
  assert.strictEqual(Lib.applyWith({ id: 'own:1', name: 'Ok', kind: 'preset', data: PRESET }, hooks), true);   // gleiche Version geht
  assert.strictEqual(Lib.applyWith({ id: 'own:2', name: 'Alt', kind: 'preset', data: { style: {} } }, hooks), true);   // ohne __v = Version 1
  assert.strictEqual(calls.length, 2);
});

test('Stufe 13 (B-LIB): applyWith meldet ueber done, ob wirklich angewendet wurde', () => {
  const log = [];
  const hooks = { stateVersion: 3, toast: () => {}, applyPreset: () => log.push('preset'), applyLook: () => log.push('look') };
  const done = ok => log.push('done:' + ok);
  assert.strictEqual(Lib.applyWith({ id: 'own:1', name: 'P', kind: 'preset', data: PRESET }, hooks, done), true);
  assert.deepStrictEqual(log, ['preset', 'done:true']);
  log.length = 0;
  Lib.applyWith({ id: 'look:0', name: 'Zeitung', kind: 'look', data: LOOKS[0].s, ref: 0 }, hooks, done);
  assert.deepStrictEqual(log, ['look', 'done:true']);
  log.length = 0;   // abgelehnt (neuere Version) und unbekannte Art: done(false), nichts angewendet
  assert.strictEqual(Lib.applyWith({ id: 'own:9', name: 'Neu', kind: 'preset', data: { __v: 99 } }, hooks, done), false);
  assert.strictEqual(Lib.applyWith({ id: 'x', name: 'X', kind: 'unsinn', data: {} }, hooks, done), false);
  assert.deepStrictEqual(log, ['done:false', 'done:false']);
});

test('Stufe 13 (B-LIB): Blatt ohne Deko-Zeichen und ohne Art-Etikett auf der Karte; Kartenhoehe unabhaengig vom Inhalt', () => {
  const fs = require('fs'), path = require('path');
  const js = fs.readFileSync(path.join(__dirname, '..', 'library.js'), 'utf8'), css = fs.readFileSync(path.join(__dirname, '..', 'library.css'), 'utf8');
  assert.ok(!/[★▶☆]/.test(js + css), 'kein Stern, kein Dreieck als Zeichen');
  assert.ok(!/h\('small', \{ text: art/.test(js), 'kein Etikett Look/Baukasten auf der Karte');
  assert.match(css, /\.lib-tile \{[^}]*aspect-ratio: 8 \/ 5/);        // feste Kachelform, alle Karten gleich hoch
  assert.match(css, /\.lib-ops \{[^}]*position: absolute/);          // Umbenennen/Loeschen liegen im Bild
  assert.match(css, /\.lib \{[^}]*position: fixed; inset: 0/);       // ganze Flaeche
  assert.ok(!/text-overflow: ellipsis/.test(css), 'kein Name wird gekuerzt');
});
