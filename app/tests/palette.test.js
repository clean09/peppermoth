'use strict';
/* DotLab D15 - Tests der Befehlspalette (Suche, Index). Aufruf: node --test tests/palette.test.js */
const test = require('node:test');
const assert = require('node:assert');
const P = require('../palette.js');

const api = () => ({
  tabs: [['src', 'Quelle', 'Bild laden'], ['style', 'Stil', 'Raster & Co'], ['fx', 'Effekte', 'Nachbearbeitung']],
  showTab() {},
  sliders: () => [
    { label: 'Zellgröße', path: 'style.ht.cell', tab: 'style' },
    { label: 'Kontrast', path: 'adj.contrast', tab: 'img' },
    { label: 'Kontrast', path: 'adj.contrast', tab: 'img' }
  ],
  fx: [{ id: 'glow', label: 'Glühen', cat: 'Licht' }, { id: 'wave', label: 'Welle', cat: 'Linse' }, { id: 'blur', label: 'Weichzeichner', cat: 'Linse' }],
  addFx() {},
  styles: [['raster', 'Raster', ''], ['halftone', 'Halftone', ''], ['ascii', 'ASCII', '']],
  applyStyle() {},
  looks: [{ name: 'Zeitung' }, { name: 'Vier Grüntöne' }],
  applyLook() {},
  palettes: [['bw', '1-Bit', 'luma', []], ['mac', 'Schwarz-Weiß 1-Bit', 'luma', []]],
  applyPalette() {},
  actions: [{ label: 'Zufall würfeln', keys: 'random', run() {} }]
});

test('fuzzy: leere Eingabe trifft schwach, kein Treffer = 0', () => {
  assert.ok(P.fuzzy('', 'Welle') > 0);
  assert.strictEqual(P.fuzzy('qqq', 'Welle'), 0);
});
test('fuzzy: Umlaute und Gross/Klein', () => {
  assert.ok(P.fuzzy('gluehen', 'Glühen') > 0);
  assert.ok(P.fuzzy('GLÜHEN', 'Gluehen') > 0);
  assert.ok(P.fuzzy('zellgroesse', 'Zellgröße') > 0);
});
test('fuzzy: Wortanfang schlaegt Teilfolge', () => {
  assert.ok(P.fuzzy('kon', 'Kontrast') > P.fuzzy('kon', 'Bildkonverter'));
});
test('fuzzy: Flexion wellen -> Welle', () => {
  assert.ok(P.fuzzy('wellen', 'Welle') > 0);
});
test('search: "wellen" liefert Effekt Welle vorn', () => {
  const r = P.search(P.buildIndex(api()), 'wellen');
  assert.ok(r.length > 0);
  assert.strictEqual(r[0].label, 'Welle');
  assert.strictEqual(r[0].kind, 'fx');
});
test('search: "halbton" liefert Stil Halftone vorn', () => {
  const r = P.search(P.buildIndex(api()), 'halbton');
  assert.strictEqual(r[0].label, 'Halftone');
  assert.strictEqual(r[0].kind, 'style');
});
test('search: Umlaut-Eingabe findet Glühen', () => {
  assert.strictEqual(P.search(P.buildIndex(api()), 'gluehen')[0].label, 'Glühen');
});
test('search: leere Eingabe liefert Zuletzt-Verwendetes und wenige Top-Aktionen', () => {
  const a = api(); a.actions = a.actions.concat([{ label: 'Bild öffnen', run() {} }, { label: 'Bild exportieren', run() {} }, { label: 'Projekt speichern', run() {} }, { label: 'Hilfe und Tastenkürzel', run() {} }]);
  const idx = P.buildIndex(a);
  const r = P.search(idx, '', 40, { recent: ['fx|Welle', 'action|Zufall würfeln', 'x|gibt es nicht'] });
  assert.deepStrictEqual(r.slice(0, 2).map(x => x.label), ['Welle', 'Zufall würfeln']);
  assert.strictEqual(r[0].kindLabel, 'Zuletzt');
  assert.deepStrictEqual(r.slice(2).map(x => x.label), ['Bild öffnen', 'Bild exportieren', 'Projekt speichern', 'Hilfe und Tastenkürzel']);
  assert.ok(r.length <= 10);
  const r0 = P.search(idx, '');
  assert.strictEqual(r0[0].label, 'Bild öffnen');
});
test('search: "svg" findet kein Wort, in dem s, v, g nur verstreut vorkommen', () => {
  const a = api(); a.fx = a.fx.concat([{ id: 'sv', label: 'Spektral-Vorhang', cat: 'Linse' }]); a.actions = [{ label: 'Als SVG speichern', run() {} }];
  const r = P.search(P.buildIndex(a), 'svg');
  assert.ok(r.some(x => x.label === 'Als SVG speichern'));
  assert.ok(!r.some(x => x.label === 'Spektral-Vorhang'));
});
test('buildIndex: Arten, Duplikate und fehlende Teile', () => {
  const idx = P.buildIndex(api());
  const kinds = new Set(idx.map(e => e.kind));
  ['slider', 'fx', 'style', 'palette', 'look', 'tab', 'action'].forEach(k => assert.ok(kinds.has(k), k));
  assert.strictEqual(idx.filter(e => e.kind === 'slider' && e.label === 'Kontrast').length, 1);
  assert.deepStrictEqual(P.buildIndex({}), []);
  assert.deepStrictEqual(P.buildIndex(), []);
});
test('Treffer tragen Hervorhebungsbereiche', () => {
  const r = P.search(P.buildIndex(api()), 'wellen')[0];
  assert.ok(r.ranges.length && r.ranges[0][0] === 0);
});
test('Eintrag ausfuehren ruft die API', () => {
  let got = null;
  const a = api(); a.addFx = id => { got = id; };
  P.search(P.buildIndex(a), 'wellen')[0].run();
  assert.strictEqual(got, 'wave');
});

test('Aktion mit show() false wird nicht angeboten (Neu wachsen nur mit Linien-Effekt)', () => {
  let on = false;
  const a = Object.assign(api(), { actions: [{ label: 'Neu wachsen', keys: 'wachsen', show: () => on, run() {} }] });
  assert.ok(!P.buildIndex(a).some(x => x.label === 'Neu wachsen'));
  on = true;
  assert.ok(P.buildIndex(a).some(x => x.label === 'Neu wachsen'));
});
