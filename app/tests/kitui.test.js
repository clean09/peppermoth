'use strict';
/* DotLab Stufe 6 G - Tests: reine Teile der Baukasten-Karte (Zeilenmodell, Zyklus mit Umlauf, Sprung "Feinheiten", Kartenlage). Aufruf: node --test tests/kitui.test.js */
const test = require('node:test');
const assert = require('node:assert');
const UI = require('../kitui.js');
const Kit = require('../kit.js');
require('../linie.js'); require('../material.js'); require('../texts.js'); require('../layout.js');   // registrieren ihre Belegungen im Baukasten
const CH = require('../chain.js');
const ST = require('../stack.js');

const P = ids => ids.map(id => ({ id, label: id.toUpperCase(), patch: {} }));

test('rowModel: Name, Eigen, Aus, Sperre', () => {
  const pr = [{ id: 'aus', label: 'Aus', patch: {} }, { id: 'chrom', label: 'Chrom', patch: {} }];
  assert.deepStrictEqual(UI.rowModel('material', 'Material', pr, 'chrom', false), { slot: 'material', label: 'Material', value: 'chrom', name: 'Chrom', own: false, off: false, locked: false });
  const aus = UI.rowModel('material', 'Material', pr, 'aus', true);
  assert.strictEqual(aus.off, true); assert.strictEqual(aus.locked, true); assert.strictEqual(aus.name, 'Aus');
  const eigen = UI.rowModel('material', 'Material', pr, 'eigen', false);
  assert.strictEqual(eigen.own, true); assert.strictEqual(eigen.name, 'Eigen'); assert.strictEqual(eigen.off, false);
  assert.strictEqual(UI.rowModel('x', 'X', pr, 'gibtsnicht').name, 'Eigen');
});
test('cycle: vor und zurueck mit Umlauf', () => {
  const l = P(['a', 'b', 'c']);
  assert.strictEqual(UI.cycle(l, 'a', 1), 'b');
  assert.strictEqual(UI.cycle(l, 'c', 1), 'a');
  assert.strictEqual(UI.cycle(l, 'a', -1), 'c');
  assert.strictEqual(UI.cycle(l, 'b', -1), 'a');
  assert.strictEqual(UI.cycle(l, 'eigen', 1), 'a');
  assert.strictEqual(UI.cycle(l, 'eigen', -1), 'c');
  assert.strictEqual(UI.cycle([], 'a', 1), null);
  assert.strictEqual(UI.cycle(P(['nur']), 'nur', 1), 'nur');
});
test('usable: Quellenwechsel (Generator-Looks) sind keine Belegung zum Durchblaettern', () => {
  assert.strictEqual(UI.usable({ patch: { style: {} } }), true);
  assert.strictEqual(UI.usable({ patch: { src: { kind: 'gen' } } }), false);
  assert.strictEqual(UI.usable({ patch: { gen: {} } }), false);
  assert.strictEqual(UI.usable(null), false);
});
test('Kreis ueber alle echten Belegungen jedes Fachs kehrt zum Start zurueck', () => {
  Kit.SLOTS.forEach(sl => {
    const l = sl.presets.filter(UI.usable); assert.ok(l.length >= 2, sl.id);
    let id = l[0].id; for (let i = 0; i < l.length; i++) id = UI.cycle(l, id, 1);
    assert.strictEqual(id, l[0].id, sl.id);
  });
});
test('fineTarget: Karte des Fachs oder null', () => {
  const S = { text: { on: true }, fx: [{ uid: 7, id: 'grain' }, { uid: 9, id: 'linie', on: true }, { id: 'material' }] };
  assert.strictEqual(UI.fineTarget('schrift', S, []), 'text');
  assert.strictEqual(UI.fineTarget('schrift', { text: { on: false }, fx: [] }, []), null);
  assert.strictEqual(UI.fineTarget('linie', S, ['linie']), 'fx#9');
  assert.strictEqual(UI.fineTarget('material', S, ['material']), 'fx#5002');   // ohne uid: wie fxOfCard (5000 + Index)
  assert.strictEqual(UI.fineTarget('aufbau', S, ['aufbau']), null);
  assert.strictEqual(UI.fineTarget('linie', { fx: [{ uid: 1, id: 'linie', on: false }] }, ['linie']), null);
  assert.strictEqual(UI.fineTarget('bild', S, []), null);
  assert.strictEqual(UI.fineTarget('farbe', S, []), null);
});
test('Karte Baukasten: Studio nach Quelle (vor Stil), Einfach ohne Baukasten (Karte bleibt im Aufbau, nur ausgeblendet), nur mit ctx.kit', () => {
  const R = { text: { on: false }, adj: {}, style: { mode: 'halftone' }, col: { key: 'bw' }, fx: [], layers: [], graph: { on: false, nodes: [] } };
  const shown = (ctx) => ST.layout(CH.fromStudio(R), ctx).filter(c => !c.hidden).map(c => c.id);
  assert.deepStrictEqual(shown({ view: 'studio', kit: true }), ['src', 'style', 'kit', 'export']);   // Stufe 13 U9: Stil steht gleich nach der Quelle, dann der Baukasten
  assert.deepStrictEqual(shown({ view: 'simple', kit: true }), ['src', 'library', 'easy']);   // Stufe 13 U6: Einfach ohne Baukasten
  assert.deepStrictEqual(shown({ view: 'studio' }), ['src', 'style', 'export']);   // ohne Baukasten (kit.js fehlt) keine Karte
  const all = ST.layout(CH.fromStudio(R), { view: 'simple', kit: true }).map(c => c.id);
  assert.ok(all.indexOf('library') + 1 === all.indexOf('style') && all.indexOf('style') + 1 === all.indexOf('kit'));
  assert.strictEqual(ST.byDigit(ST.layout(CH.fromStudio(R), { kit: true }).filter(c => !c.hidden), 3).id, 'kit');
});
test('Baukasten-Karte: Name und Hinweis stehen im Glossar-Wortlaut', () => {
  assert.strictEqual(ST.DEFS.kit.label, 'Baukasten');
  assert.ok(!/slot|kit\b/i.test(ST.DEFS.kit.hint));
});

test('regrowTarget: erster eingeschalteter Linien-Effekt, sonst null', () => {
  assert.strictEqual(UI.regrowTarget({ fx: [] }), null); assert.strictEqual(UI.regrowTarget(null), null);
  assert.strictEqual(UI.regrowTarget({ fx: [{ uid: 4, id: 'geo', on: true }, { uid: 7, id: 'linie', on: true }] }), 7);
  assert.strictEqual(UI.regrowTarget({ fx: [{ uid: 7, id: 'linie', on: false }] }), null);
  assert.strictEqual(UI.regrowTarget({ fx: [{ id: 'linie' }] }), 5000);
});
