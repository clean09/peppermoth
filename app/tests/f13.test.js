'use strict';
/* DotLab Phase 3 F13 - Tests: Mischmodus-Quelle und Effekt-Gruppen. Aufruf: node --test tests/f13.test.js */
const test = require('node:test');
const assert = require('node:assert');
const D = require('../data.js').DotData;
const G = require('../fxgroups.js');

/* Stand vor F13 (feste Kopie), damit Reihenfolge und Indizes nachweislich gleich bleiben. */
const OLD_BLEND13 = [['normal', 'Normal'], ['multiply', 'Multiplizieren'], ['screen', 'Negativ multipl.'], ['overlay', 'Überlagern'], ['soft', 'Weiches Licht'], ['hard', 'Hartes Licht'],
  ['dodge', 'Abwedeln'], ['burn', 'Nachbelichten'], ['lighten', 'Aufhellen'], ['darken', 'Abdunkeln'], ['difference', 'Differenz'], ['exclusion', 'Ausschluss'], ['luminosity', 'Luminanz'], ['color', 'Farbe']];
const OLD_MIX = OLD_BLEND13.concat([['add', 'Addieren'], ['subtract', 'Subtrahieren'], ['hue', 'Farbton'], ['lumakey', 'Helles drüber']]);
const OLD_ID = { normal: 0, multiply: 1, screen: 2, overlay: 3, soft: 4, hard: 5, dodge: 6, burn: 7, lighten: 8, darken: 9, difference: 10, exclusion: 11, luminosity: 12, color: 13 };

test('BLEND13 entspricht dem alten Stand', () => assert.deepStrictEqual(D.BLEND13, OLD_BLEND13));
test('MIX_MODES entspricht dem alten Stand (18 Modi, gleiche Indizes)', () => assert.deepStrictEqual(D.MIX_MODES, OLD_MIX));
test('BLEND_ID entspricht dem alten Stand', () => assert.deepStrictEqual(D.BLEND_ID, OLD_ID));
test('Shader-Index jedes Modus ist seine Position', () => D.BLEND_MODES.forEach((m, i) => assert.strictEqual(m[2], i)));
test('Effekt "Original mischen" nutzt dieselbe Liste', () => assert.deepStrictEqual(D.fxDef('blend').params[0].options, OLD_BLEND13));
test('deriveBlend: reine Funktion, Basis begrenzt Ebenen-Modi', () => {
  const r = D.deriveBlend([['a', 'A', 0], ['b', 'B', 1], ['c', 'C', 2]], 2);
  assert.deepStrictEqual(r.BLEND13, [['a', 'A'], ['b', 'B']]);
  assert.deepStrictEqual(r.BLEND_ID, { a: 0, b: 1 });
  assert.deepStrictEqual(r.MIX_MODES, [['a', 'A'], ['b', 'B'], ['c', 'C']]);
});
test('Alter Weg (Liste.indexOf) und neuer Weg (BLEND_ID) liefern dieselben Indizes, unbekannt = -1', () => {
  OLD_BLEND13.forEach(m => assert.strictEqual(m[0] in D.BLEND_ID ? D.BLEND_ID[m[0]] : -1, OLD_BLEND13.map(x => x[0]).indexOf(m[0])));
  assert.strictEqual('add' in D.BLEND_ID ? D.BLEND_ID.add : -1, -1);
});

const FX = [
  { id: 'glow', label: 'Glühen', cat: 'Licht' }, { id: 'chroma', label: 'Chromatische Aberration', cat: 'Linse' }, { id: 'rgbsplit', label: 'RGB-Versatz', cat: 'Linse' },
  { id: 'wave', label: 'Welle', cat: 'Linse' }, { id: 'scan', label: 'Scanlines', cat: 'Retro' }, { id: 'slice', label: 'Glitch-Streifen', cat: 'Glitch' }, { id: 'polar', label: 'Polar-Koordinaten', cat: 'Form' }
];

test('groupOf: alte IDs gehoeren zu ihrer Gruppe, andere nicht', () => {
  assert.strictEqual(G.groupOf('chroma').id, 'farbsaum');
  assert.strictEqual(G.groupOf('rgbsplit').id, 'farbsaum');
  ['wave', 'warp', 'displace', 'polar'].forEach(i => assert.strictEqual(G.groupOf(i).id, 'verzerren'));
  ['scan', 'crt', 'vhs', 'slice'].forEach(i => assert.strictEqual(G.groupOf(i).id, 'bildzeilen'));
  assert.strictEqual(G.groupOf('glow'), null);
});
test('Jede Gruppen-ID ist ein echter Effekt in D.FX (oder in shaders4 nachgetragen)', () => {
  const known = new Set(D.FX.map(f => f.id).concat(['warp', 'displace', 'polar']));
  G.GROUPS.forEach(g => g.kinds.forEach(k => assert.ok(known.has(k[0]), k[0])));
});
test('Keine ID steht in zwei Gruppen', () => {
  const seen = new Set(); G.GROUPS.forEach(g => g.kinds.forEach(k => { assert.ok(!seen.has(k[0]), k[0]); seen.add(k[0]); }));
});
test('pickerEntries: Mitglieder werden durch Gruppeneintrag ersetzt', () => {
  const c = G.pickerEntries(FX);
  const all = [].concat(...Object.values(c));
  assert.ok(!all.some(e => ['chroma', 'rgbsplit', 'wave', 'scan', 'slice', 'polar'].includes(e.id) && !e.group));
  assert.deepStrictEqual(c.Linse.map(e => e.label), ['Farbsaum', 'Verzerren']);
  assert.deepStrictEqual(c.Retro.map(e => [e.id, e.group]), [['scan', 'bildzeilen']]);
  assert.deepStrictEqual(c.Licht, [{ id: 'glow', label: 'Glühen' }]);
  assert.strictEqual(c.Glitch, undefined);
});
test('switchKind: uid/an/offen bleiben, Werte sind die der neuen Art', () => {
  const e = { uid: 7, id: 'chroma', on: false, p: { amt: 0.03 }, open: true };
  const n = G.switchKind(e, 'rgbsplit', id => ({ amt: 4, id }));
  assert.deepStrictEqual(n, { uid: 7, id: 'rgbsplit', on: false, p: { amt: 4, id: 'rgbsplit' }, open: true });
  assert.strictEqual(G.switchKind({ uid: 1, id: 'wave', on: true, p: {} }, 'warp', () => ({})).open, undefined);
});
test('dropMod entfernt nur Schluessel des Effekts', () => {
  const m = { 'fx#7.amt': 1, 'fx#70.amt': 2, 'style.x': 3 };
  assert.deepStrictEqual(G.dropMod(m, 7), { 'fx#70.amt': 2, 'style.x': 3 });
  assert.deepStrictEqual(G.dropMod(undefined, 1), {});
});
test('Alle Looks mit Gruppen-Effekten behalten ihre alten IDs (kein Format-Wechsel)', () => {
  D.LOOKS.forEach(L => (L.s.fx || []).forEach(e => assert.ok(D.fxDef(e.id), 'unbekannte ID ' + e.id)));
});
test('paletteEntries: Gruppe auffindbar ueber Namen der Arten', () => {
  const p = G.paletteEntries().find(e => e.label === 'Verzerren');
  assert.ok(p.keys.includes('Welle') && p.keys.includes('Polar'));
});
