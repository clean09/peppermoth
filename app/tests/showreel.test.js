'use strict';
/* Stufe 12 D (R2): Showreel - reine Planung (Takt, Abschnitte, GIF-Bildzeiten, Grenzen, Auswahl). Aufruf: node --test tests/showreel.test.js */
const test = require('node:test');
const assert = require('node:assert');
const R = require('../showreel.js');

test('clampBeat: 0,25 bis 5 s in 0,05-Schritten, Unsinn -> 1 s', () => {
  assert.strictEqual(R.clampBeat(1), 1);
  assert.strictEqual(R.clampBeat(0.1), 0.25);
  assert.strictEqual(R.clampBeat(9), 5);
  assert.strictEqual(R.clampBeat(0.3), 0.3);
  assert.strictEqual(R.clampBeat(0.333), 0.35);
  assert.strictEqual(R.clampBeat('abc'), 1);
  assert.strictEqual(R.clampBeat(-2), 1);
  assert.strictEqual(R.clampBeat(NaN), 1);
});

test('schedule: 4 Looks x 1 s bei 30 B/s = 120 Bilder, harte Schnitte bei 30, 60, 90', () => {
  const s = R.schedule(4, 1, 30);
  assert.strictEqual(s.frames, 120); assert.strictEqual(s.index.length, 120);
  assert.deepStrictEqual(s.bounds, [0, 30, 60, 90, 120]);
  assert.strictEqual(s.seconds, 4);
  for (let i = 0; i < 120; i++) assert.strictEqual(s.index[i], Math.floor(i / 30), 'Bild ' + i);
  assert.strictEqual(s.index[29], 0); assert.strictEqual(s.index[30], 1);   // der Schnitt liegt zwischen zwei Bildern, kein Bild gehoert zu zwei Looks
});

test('schedule: jedes Bild genau einem Look, Abschnitte aufeinanderfolgend und ohne Luecke', () => {
  for (const [n, b, f] of [[5, 0.35, 30], [7, 0.25, 24], [3, 1.7, 60], [11, 0.55, 25], [1, 2, 30]]) {
    const s = R.schedule(n, b, f); let prev = -1, seen = new Set();
    s.index.forEach((k, i) => { assert.ok(Number.isInteger(k) && k >= 0 && k < n, 'Index'); assert.ok(k === prev || k === prev + 1, 'Spruenge nur +1 (' + i + ')'); prev = k; seen.add(k); });
    assert.strictEqual(seen.size, n); assert.strictEqual(s.index.length, s.frames);
    for (let k = 0; k < n; k++) assert.ok(s.bounds[k + 1] > s.bounds[k]);
  }
});

test('schedule: kein Rundungsdrift ueber lange Listen (Grenze aus dem Produkt, nicht aus summierten Rundungen)', () => {
  const s = R.schedule(997, 0.35, 30);
  assert.strictEqual(s.frames, Math.round(997 * 0.35 * 30));
  for (let k = 0; k <= 997; k += 50) assert.strictEqual(s.bounds[k], Math.round(k * 0.35 * 30));
  const t = R.schedule(1000, 0.1 + 0.15, 30);   // 0,25 s = 7,5 Bilder: Abschnitte 7 und 8 Bilder im Wechsel, Summe exakt
  assert.strictEqual(t.frames, 7500);
  const lens = new Set(); for (let k = 0; k < 1000; k++) lens.add(t.bounds[k + 1] - t.bounds[k]); assert.deepStrictEqual([...lens].sort(), [7, 8]);
});

test('schedule: zu kurzer Takt gibt jedem Look mindestens ein Bild; leere Liste = 0 Bilder', () => {
  const s = R.schedule(6, 0.25, 1); assert.strictEqual(s.frames, 6); assert.deepStrictEqual(s.index, [0, 1, 2, 3, 4, 5]);
  const e = R.schedule(0, 1, 30); assert.strictEqual(e.frames, 0); assert.deepStrictEqual(e.index, []);
  assert.strictEqual(R.schedule(2, 1, 0).fps, 30);
});

test('gifDelays: Summe gleich round(Bilder x 100 / fps), jede Bildzeit 1 bis 7 cs bei 15 B/s', () => {
  for (const [n, f] of [[120, 15], [45, 15], [100, 30], [90, 24], [10, 25], [3, 7]]) {
    const d = R.gifDelays(n, f); assert.strictEqual(d.length, n);
    assert.strictEqual(d.reduce((a, b) => a + b, 0), Math.round(n * 100 / f), n + '@' + f);
  }
  assert.deepStrictEqual(R.gifDelays(3, 15), [7, 6, 7]);   // 6,67 cs pro Bild: abwechselnd 7 und 6, nie 3 x 7 = 21 statt 20
});

test('limitWhy: leer und zu lang abgelehnt, sonst ok', () => {
  assert.match(R.limitWhy('webm', 0, 0), /leer/);
  assert.strictEqual(R.limitWhy('webm', 120, 4), '');
  assert.match(R.limitWhy('gif', 601, 10), /zu lang/i);
  assert.strictEqual(R.limitWhy('gif', 600, 10), '');
  assert.match(R.limitWhy('png', 1801, 10), /zu lang/i);
});

test('Texte: Laenge mit Komma, Singular bei einem Look', () => {
  assert.strictEqual(R.lengthText(4, 1, 30), '4 Looks · 4 s · 120 Bilder');
  assert.strictEqual(R.lengthText(1, 0.25, 30), '1 Look · 0,27 s · 8 Bilder');   // 0,25 s = 7,5 Bilder -> 8 Bilder = 0,27 s
  assert.strictEqual(R.lengthText(3, 0.5, 30), '3 Looks · 1,5 s · 45 Bilder');
  assert.strictEqual(R.fmtSec(2.5), '2,5');
});

test('moveItem: tauscht Nachbarn, an den Raendern unveraendert, Eingabe bleibt', () => {
  const a = ['a', 'b', 'c'];
  assert.deepStrictEqual(R.moveItem(a, 1, -1), ['b', 'a', 'c']);
  assert.deepStrictEqual(R.moveItem(a, 1, 1), ['a', 'c', 'b']);
  assert.deepStrictEqual(R.moveItem(a, 0, -1), ['a', 'b', 'c']);
  assert.deepStrictEqual(R.moveItem(a, 2, 1), ['a', 'b', 'c']);
  assert.deepStrictEqual(a, ['a', 'b', 'c']);
});

const E = n => Array.from({ length: n }, (_, i) => ({ id: 'look:' + i, name: 'Look ' + i, kind: 'look', data: { style: {} } }));
test('pickEntries: Reihenfolge der Kennungen, Unbekanntes, Doppeltes und Nicht-Looks fallen weg', () => {
  const es = E(4).concat([{ id: 'recipe:x', kind: 'recipe', data: {} }, { id: 'look:ohne', kind: 'look' }]);
  assert.deepStrictEqual(R.pickEntries(es, ['look:2', 'look:0', 'look:2', 'nix', 'recipe:x', 'look:ohne', 'look:3']).map(e => e.id), ['look:2', 'look:0', 'look:3']);
  assert.deepStrictEqual(R.pickEntries(null, null), []);
});

test('initialPick: Daumenkino ab zwei, sonst eingegrenzte Bibliothek, sonst die ersten', () => {
  const all = E(20).map(e => e.id);
  assert.deepStrictEqual(R.initialPick(['look:5', 'look:2'], null, all, 6), ['look:5', 'look:2']);
  assert.deepStrictEqual(R.initialPick(['look:5'], ['look:1', 'look:3'], all, 6), ['look:1', 'look:3']);
  assert.deepStrictEqual(R.initialPick([], all, all, 6), all.slice(0, 6));   // nicht eingegrenzt = keine Auswahl
  assert.deepStrictEqual(R.initialPick(null, null, all, 4), all.slice(0, 4));
  assert.deepStrictEqual(R.initialPick(['gibtsnicht', 'auch-nicht'], [], all, 3), all.slice(0, 3));
});

/* GIF-Schreiber: lokale Farbtabellen je Bild und Bildzeiten je Bild (Showreel) */
test('gif.js: lokale Farbtabellen und Bildzeiten je Bild im Datenstrom', () => {
  const G = require('../gif.js').DotGif, w = 4, h = 2;
  const fa = new Uint8Array(w * h).fill(0), fb = new Uint8Array(w * h).fill(1);
  const pa = [[255, 0, 0], [0, 255, 0]], pb = [[0, 0, 255], [10, 20, 30], [1, 2, 3]];
  const g = G.encode(w, h, [fa, fb], pa, [7, 6], { palettes: [pa, pb] });
  assert.strictEqual(String.fromCharCode(...g.subarray(0, 6)), 'GIF89a');
  assert.strictEqual(g[10] & 0x80, 0, 'keine globale Tabelle, wenn alle Bilder eine eigene haben');
  assert.strictEqual(g[g.length - 1], 0x3b);
  const gce = []; for (let i = 0; i < g.length - 7; i++) if (g[i] === 0x21 && g[i + 1] === 0xf9 && g[i + 2] === 4) gce.push(g[i + 4] | (g[i + 5] << 8));
  assert.deepStrictEqual(gce, [7, 6]);
  const desc = []; for (let i = 0; i < g.length - 10; i++) if (g[i] === 0x2c && g[i + 5] === w && g[i + 7] === h) desc.push(g[i + 9]);
  assert.deepStrictEqual(desc, [0x80 | 0, 0x80 | 1], 'Bild 1: 2 Farben (Groesse 0), Bild 2: 3 Farben -> 4 (Groesse 1)');
  const old = G.encode(w, h, [fa], pa, 5); assert.strictEqual(old[10] & 0x80, 0x80, 'ohne Optionen wie bisher: globale Tabelle');
});
