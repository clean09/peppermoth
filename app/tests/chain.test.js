'use strict';
/* DotLab Phase 3 T6/K1 - Tests: Studio-Zustand -> Kette (reine Funktion), Bindung, Abgleich. Aufruf: node --test tests/chain.test.js */
const test = require('node:test');
const assert = require('node:assert');
const CH = require('../chain.js');

const base = (over) => Object.assign({ text: { on: false, after: false }, adj: { contrast: 0 }, style: { mode: 'halftone', ht: { cell: 8 } }, col: { key: 'bw' }, fx: [], layers: [], graph: { on: false, nodes: [] } }, over || {});
const types = g => g.nodes.map(n => n.type);

test('ohne Effekte: Quelle, Anpassen, Stil, Ausgabe', () => {
  const g = CH.fromStudio(base());
  assert.deepStrictEqual(types(g), ['stsrc', 'stadjust', 'ststyle', 'out']);
  assert.strictEqual(g.chain, true);
});
test('Kette ist linear: jeder Knoten haengt am vorigen', () => {
  const g = CH.fromStudio(base({ fx: [{ uid: 1, id: 'glow', on: true, p: {} }, { uid: 2, id: 'grain', on: false, p: {} }] }));
  g.nodes.forEach((n, i) => assert.deepStrictEqual(n.in, i === 0 ? {} : { in: g.nodes[i - 1].id }));
  assert.strictEqual(g.nodes[g.nodes.length - 1].type, 'out');
});
test('je Effekt ein Glied, Reihenfolge und ID aus der uid', () => {
  const g = CH.fromStudio(base({ fx: [{ uid: 7, id: 'glow', on: true, p: {} }, { uid: 3, id: 'echo', on: false, p: {} }] }));
  const fx = g.nodes.filter(n => n.type === 'stfx');
  assert.deepStrictEqual(fx.map(n => [n.id, n.fxId, n.bind, n.base]), [[107, 'glow', 'fx#7', 'fx#7.'], [103, 'echo', 'fx#3', 'fx#3.']]);
});
test('Text vor/nach Stil und Ebenen stehen an der richtigen Stelle', () => {
  assert.deepStrictEqual(types(CH.fromStudio(base({ text: { on: true, after: false } }))), ['stsrc', 'sttext', 'stadjust', 'ststyle', 'out']);
  const fx = [{ uid: 1, id: 'glow', on: true, p: {} }];
  const g = CH.fromStudio(base({ text: { on: true, after: true }, fx, layers: [{ role: 'top' }] }));
  assert.deepStrictEqual(types(g), ['stsrc', 'stadjust', 'ststyle', 'stfx', 'sttext', 'stlayers', 'out']);
  assert.strictEqual(g.nodes[4].after, true);
  assert.deepStrictEqual(types(CH.fromStudio(base({ layers: [{ role: 'src' }] }))), ['stsrc', 'stadjust', 'ststyle', 'out']);   // Quell-Ebenen gehoeren zur Quelle
});
test('Bindungs-Pfade: Anpassen=adj., Stil=Wurzel, Effekt=fx#uid.', () => {
  const g = CH.fromStudio(base({ fx: [{ uid: 5, id: 'glow', on: true, p: {} }] }));
  assert.deepStrictEqual(g.nodes.map(n => n.base), [undefined, 'adj.', '', 'fx#5.', undefined]);
});
test('paramsOf liefert live die Studio-Objekte (Schreiben wirkt im Zustand)', () => {
  const S = base({ fx: [{ uid: 5, id: 'glow', on: true, p: { amt: 1 } }] });
  const g = CH.fromStudio(S), at = id => g.nodes.find(n => n.id === id);
  CH.paramsOf(S, at(CH.ID.adj)).contrast = 40; assert.strictEqual(S.adj.contrast, 40);
  CH.paramsOf(S, at(CH.ID.style)).style.ht.cell = 20; assert.strictEqual(S.style.ht.cell, 20);
  CH.paramsOf(S, at(105)).amt = 0.2; assert.strictEqual(S.fx[0].p.amt, 0.2);
});
test('keyOf aendert sich nur bei Strukturaenderung', () => {
  const a = base({ fx: [{ uid: 1, id: 'glow', on: true, p: { amt: 1 } }] });
  const k = CH.keyOf(a);
  a.fx[0].p.amt = 5; a.fx[0].on = false; a.adj.contrast = 9; assert.strictEqual(CH.keyOf(a), k);
  a.fx.push({ uid: 2, id: 'grain', on: true, p: {} }); assert.notStrictEqual(CH.keyOf(a), k);
});
test('sync: Labor-Ansicht entsteht, bleibt gleich, folgt Effekt-Aenderung und behaelt Positionen', () => {
  const S = base({ fx: [{ uid: 1, id: 'glow', on: true, p: {} }] });
  assert.strictEqual(CH.sync(S, false), false);
  assert.strictEqual(S.graph.nodes.length, 0);
  assert.strictEqual(CH.sync(S, true), true);
  const n0 = S.graph.nodes; assert.strictEqual(n0.length, 5);
  assert.strictEqual(CH.sync(S, true), false);
  S.graph.nodes[1].x = 999;
  S.fx.push({ uid: 2, id: 'grain', on: true, p: {} });
  assert.strictEqual(CH.sync(S, true), true);
  assert.strictEqual(S.graph.nodes.length, 6);
  assert.strictEqual(S.graph.nodes[1].x, 999);
});
test('ensureFree: Bindung wird geloest, Werte bleiben als Kopie, IDs bleiben', () => {
  const S = base({ adj: { contrast: 12 }, fx: [{ uid: 1, id: 'glow', on: false, p: { amt: 3 } }] });
  CH.sync(S, true);
  const ids = S.graph.nodes.map(n => n.id);
  assert.strictEqual(CH.ensureFree(S), true);
  assert.deepStrictEqual(S.graph.nodes.map(n => n.id), ids);
  assert.ok(S.graph.nodes.every(n => !n.bind));
  const adj = S.graph.nodes.find(n => n.type === 'stadjust'), fx = S.graph.nodes.find(n => n.type === 'stfx');
  assert.strictEqual(adj.p.contrast, 12); S.adj.contrast = 50; assert.strictEqual(adj.p.contrast, 12);
  assert.deepStrictEqual([fx.p.amt, fx.p.fx, fx.fxId, fx.bypass], [3, 'glow', 'glow', true]);
  assert.strictEqual(CH.isFree(S.graph), true);
  assert.strictEqual(CH.ensureFree(S), false);
  assert.ok(S.graph.nid > Math.max(...ids));
});
test('sync: veraenderte Verdrahtung loest die Bindung (verzweigt)', () => {
  const S = base(); CH.sync(S, true);
  S.graph.nodes[3].in.in = S.graph.nodes[1].id;   // Ausgabe haengt jetzt am Anpassen-Knoten, Stil faellt heraus
  assert.strictEqual(CH.sync(S, true), true);
  assert.strictEqual(CH.isFree(S.graph), true);
});
test('Zugriffsfunktionen erscheinen nicht im JSON (Undo/Speichern bleibt klein)', () => {
  const S = base({ fx: [{ uid: 1, id: 'glow', on: true, p: { amt: 1 } }] }); CH.sync(S, true);
  const j = JSON.parse(JSON.stringify(S.graph.nodes));
  assert.ok(j.every(n => n.p === undefined && n.bind));
});
test('freie Graphen bleiben unberuehrt', () => {
  const S = base(); S.graph.nodes = [{ id: 1, type: 'source', x: 0, y: 0, p: {}, in: {} }, { id: 2, type: 'out', x: 1, y: 0, p: {}, in: { in: 1 } }];
  assert.strictEqual(CH.sync(S, true), false);
  assert.strictEqual(S.graph.nodes.length, 2);
  assert.strictEqual(CH.isFree(S.graph), true);
});
test('ensureFree: Modulationen ziehen auf die Knotenpfade um und wirken im freien Graph weiter', () => {
  const S = base({ fx: [{ uid: 4, id: 'glow', on: true, p: { amt: 3 } }] }); CH.sync(S, true);
  S.mod = { 'adj.contrast': { shape: 'sin' }, 'style.ht.cell': { shape: 'tri' }, 'col.hue': { shape: 'saw' }, 'fx#4.amt': { shape: 'sq' }, 'cin.x': { shape: 'sin' } };
  const id = n => S.graph.nodes.find(x => x.type === n).id;
  const [a, s, f] = [id('stadjust'), id('ststyle'), id('stfx')];
  assert.strictEqual(CH.ensureFree(S), true);
  assert.deepStrictEqual(Object.keys(S.mod).sort(), ['cin.x', 'graph.nd#' + a + '.contrast', 'graph.nd#' + s + '.col.hue', 'graph.nd#' + s + '.style.ht.cell', 'graph.nd#' + f + '.amt'].sort());
  assert.strictEqual(S.mod['graph.nd#' + f + '.amt'].shape, 'sq');
  // die neuen Pfade fuehren auf dieselben Werte wie vorher die Studio-Pfade
  assert.strictEqual(S.graph.nodes.find(n => n.id === a).p.contrast, 0);
  assert.strictEqual(S.graph.nodes.find(n => n.id === f).p.amt, 3);
});
test('remapMods: reine Funktion, laesst fremde Pfade und die Eingabe unveraendert', () => {
  const nodes = [{ id: 2, bind: 'adj' }, { id: 107, bind: 'fx#7' }, { id: 9 }];
  const mod = { 'adj.hue': 1, 'fx#7.amt': 2, 'fx#8.amt': 3, 'macro.int': 4 };
  const r = CH.remapMods(mod, nodes);
  assert.deepStrictEqual(r.mod, { 'graph.nd#2.hue': 1, 'graph.nd#107.amt': 2, 'fx#8.amt': 3, 'macro.int': 4 });
  assert.strictEqual(r.count, 2); assert.ok('adj.hue' in mod);
});
