'use strict';
/* Stufe 6 C S3: Effekt "material" (Definition), Parametersaetze, Zielwahl und Belegungen im Baukasten-Slot "Material" */
const test = require('node:test');
const assert = require('node:assert');
const { DotData: D } = require('../data.js');
require('../linie.js');
const M = require('../material.js');
const KIT = require('../kit.js');
const clone = v => JSON.parse(JSON.stringify(v));

test('Effekt material ist in D.FX: wenige Regler, Standardwerte gueltig', () => {
  const def = D.fxDef('material');
  assert.ok(def && def.label === 'Material' && def.cat === 'Oberfläche');
  assert.deepStrictEqual(def.params.map(p => p.k), ['mat', 'env', 'amt', 'relief', 'licht', 'buerste', 'target']);
  const d = D.fxDefaults('material');
  assert.deepStrictEqual([d.mat, d.env, d.target], ['chrom', 'auto', 'auto']);
  def.params.forEach(p => { if (p.type === 'select') assert.ok(p.options.some(o => o[0] === d[p.k]), p.k); else assert.ok(d[p.k] >= p.min && d[p.k] <= p.max, p.k); });
});

test('Umgebungs-Auswahl: Passend, alle Verlaeufe aus D.GRADIENTS, Eigenes Foto', () => {
  const ids = D.fxDef('material').params.find(p => p.k === 'env').options.map(o => o[0]);
  assert.strictEqual(ids[0], 'auto'); assert.strictEqual(ids[ids.length - 1], 'foto');
  D.GRADIENTS.forEach(g => assert.ok(ids.includes(g[0]), g[0]));
});

test('Parametersaetze: je Material alle Felder, passende Umgebung existiert, Werte in sinnvollem Bereich', () => {
  assert.ok(M.MAT_IDS.length >= 5);
  const keys = Object.keys(M.MATERIALS.chrom).sort(), grads = new Set(D.GRADIENTS.map(g => g[0]));
  M.MAT_IDS.forEach(id => {
    const m = M.MATERIALS[id];
    assert.deepStrictEqual(Object.keys(m).sort(), keys, id);
    assert.ok(grads.has(m.env), id); assert.ok(m.label && m.metal >= 0 && m.metal <= 1 && m.gain > 0 && m.bands > 0, id);
  });
  assert.ok(M.MATERIALS.chrom.contrast > M.MATERIALS.plastik.contrast, 'Chrom haerter als Plastik');
  assert.ok(M.MATERIALS.glas.refr > 0 && M.MATERIALS.chrom.refr === 0, 'nur Glas bricht');
  assert.ok(M.MATERIALS.holo.holo > 0 && M.MATERIALS.neon.hmix === 1);
  assert.strictEqual(M.matDef('gold'), M.MATERIALS.gold); assert.strictEqual(M.matDef('gibtesnicht'), M.MATERIALS.chrom);
});

test('Zielwahl: auto = Linie, sonst Motiv, sonst Bild; ausdrueckliches Ziel ohne Grundlage = nichts', () => {
  const t = M.chooseTarget;
  assert.strictEqual(t('auto', { line: true, mask: true }), 'linie');
  assert.strictEqual(t('auto', { line: false, mask: true }), 'motiv');
  assert.strictEqual(t('auto', { line: false, mask: false }), 'bild');
  assert.strictEqual(t(undefined, { line: true }), 'linie');
  assert.strictEqual(t('linie', { line: true, mask: true }), 'linie');
  assert.strictEqual(t('linie', { line: false, mask: true }), null);
  assert.strictEqual(t('motiv', { line: true, mask: false }), null);
  assert.strictEqual(t('motiv', { mask: true }), 'motiv');
  assert.strictEqual(t('bild', { line: true, mask: true }), 'bild');
});

test('Verlauf wird zur 1D-Textur: Enden stimmen, Breite 256, Alpha 255', () => {
  const g = D.GRADIENTS.find(x => x[0] === 'gold'), b = M.gradBytes(g[2], 256);
  assert.strictEqual(b.length, 256 * 4);
  assert.deepStrictEqual([b[0], b[1], b[2], b[3]], [0x1a, 0x14, 0x08, 255]);
  assert.deepStrictEqual([b[255 * 4], b[255 * 4 + 1], b[255 * 4 + 2]], [0xff, 0xfb, 0xe8]);
  assert.notDeepStrictEqual(Array.from(M.gradBytes(D.GRADIENTS[0][2], 8)), Array.from(M.gradBytes(g[2], 8)));
});

test('Slot material gehoert nur dem Effekt material', () => {
  assert.deepStrictEqual(KIT.ownFx('material'), ['material']);
  assert.strictEqual(KIT.fxSlot('material'), 'material');
  ['linie', 'chrome', 'holo', 'glow'].forEach(id => assert.notStrictEqual(KIT.fxSlot(id), 'material', id));
});

test('Belegungen: Aus plus mindestens 5, gueltige Parameter, Rundweg apply/read', () => {
  const ps = KIT.presets('material');
  assert.ok(ps.some(p => p.id === 'aus'));
  assert.ok(ps.length >= 6, 'Anzahl ' + ps.length);
  const keys = D.fxDef('material').params.map(p => p.k).sort(), grads = new Set(D.GRADIENTS.map(g => g[0]));
  ps.filter(p => p.id !== 'aus').forEach(p => {
    assert.strictEqual(p.patch.fx.length, 1);
    const e = p.patch.fx[0]; assert.strictEqual(e.id, 'material');
    assert.deepStrictEqual(Object.keys(e.p).sort(), keys, p.id);
    assert.ok(M.MATERIALS[e.p.mat], p.id); assert.ok(grads.has(e.p.env), p.id);
    const S0 = { style: { mode: 'none' }, fx: [] }, S1 = KIT.apply(S0, 'material', p.id);
    assert.strictEqual(S1.fx.length, 1); assert.strictEqual(KIT.read(S1, 'material'), p.id);
    assert.strictEqual(KIT.read(KIT.apply(S1, 'material', 'aus'), 'material'), 'aus');
  });
});

test('apply(material) laesst Linie, Bild und Farbe unberuehrt; Reihenfolge Bild, Linie, Material (Aufbau-Effekte folgen in Block E)', () => {
  const S0 = { style: { mode: 'raster', px: 2 }, col: { key: 'bw' }, text: { on: true }, layers: [{ id: 1 }], fx: [
    { uid: 1, id: 'geo', on: true, p: D.fxDefaults('geo') }, { uid: 2, id: 'vignette', on: true, p: D.fxDefaults('vignette') }] };
  const L1 = KIT.apply(S0, 'linie', 'sigil'), A = KIT.apply(L1, 'material', 'gold');
  assert.deepStrictEqual(A.fx.map(e => e.id), ['geo', 'vignette', 'linie', 'material']);
  assert.deepStrictEqual(A.style, S0.style); assert.deepStrictEqual(A.col, S0.col); assert.deepStrictEqual(A.layers, S0.layers);
  assert.strictEqual(KIT.read(A, 'linie'), 'sigil'); assert.strictEqual(KIT.read(A, 'material'), 'gold');
  const lineBefore = clone(A.fx.find(e => e.id === 'linie').p);
  const B = KIT.apply(A, 'material', 'neon');
  assert.deepStrictEqual(B.fx.find(e => e.id === 'linie').p, lineBefore);
  assert.strictEqual(KIT.read(B, 'material'), 'neon');
  const C = KIT.apply(B, 'material', 'aus');
  assert.deepStrictEqual(C.fx.map(e => e.id), ['geo', 'vignette', 'linie']);
  assert.strictEqual(KIT.read(C, 'linie'), 'sigil');
  /* umgekehrte Reihenfolge des Anwendens ergibt dieselbe Kette */
  const R = KIT.apply(KIT.apply(S0, 'material', 'gold'), 'linie', 'sigil');
  assert.deepStrictEqual(R.fx.map(e => e.id), ['geo', 'vignette', 'linie', 'material']);
});

test('linie.js bietet die Linien-Ebene fuer Material an (layer)', () => {
  const L = require('../linie.js');
  assert.strictEqual(L.layer(null), null); assert.strictEqual(L.layer({}), null);
  const c = { lineLayer: { tex: 1 } }; assert.strictEqual(L.layer(c), c.lineLayer);
});

/* ---------- Stufe 11 F, Baustein 2: Material "Praegung", Lichtwinkel, Buersten ---------- */
test('Praegung: Material vorhanden, Standardwerte der neuen Regler lassen alle alten Materialien unveraendert (emb/brush 0, Licht = alte feste Richtung)', () => {
  assert.ok(M.MAT_IDS.includes('praegung') && M.MATERIALS.praegung.label === 'Prägung');
  assert.ok(M.MATERIALS.praegung.emb > 0 && M.MATERIALS.praegung.brush > 0);
  ['chrom', 'gold', 'glas', 'plastik', 'holo', 'neon'].forEach(id => { assert.strictEqual(M.MATERIALS[id].emb, 0, id); assert.strictEqual(M.MATERIALS[id].brush, 0, id); });
  const d = D.fxDefaults('material');
  assert.strictEqual(d.buerste, 0); assert.strictEqual(d.licht, M.LICHT0);
  /* LICHT0 (127) entspricht der festen Richtung (-.45, .6): Winkel 126,87 Grad, Abweichung unter 0,5 Grad */
  assert.ok(Math.abs(Math.atan2(0.6, -0.45) * 180 / Math.PI - M.LICHT0) < 0.5);
  const lic = D.fxDef('material').params.find(p => p.k === 'licht'), bue = D.fxDef('material').params.find(p => p.k === 'buerste');
  assert.ok(lic.min === 0 && lic.max === 360 && bue.min === 0 && bue.max === 1);
});

test('Praegung: Belegungen im Baukasten-Slot Material nach Laden von stl-bau, gueltige Werte', () => {
  require('../stl-bau.js');
  const sl = KIT.SLOTS.find(s => s.id === 'material');
  ['bau-praegung-stahl', 'bau-praegung-bild', 'bau-praegung-gold'].forEach(id => {
    const p = sl.presets.find(x => x.id === id); assert.ok(p && p.label, id);
    const e = p.patch.fx[0].p; assert.strictEqual(e.mat, 'praegung');
    assert.ok(e.licht >= 0 && e.licht <= 360 && e.buerste >= 0 && e.buerste <= 1);
  });
});
