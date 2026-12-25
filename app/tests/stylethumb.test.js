'use strict';
/* DotLab Stufe 13 U10/U23/U3 - Tests der reinen Teile: stylethumb.js (Schluessel, Zwischenspeicher), addprev.js (Effekt anhaengen), emptyviz.js (Wachsphasen, Zaehler). Aufruf: node --test tests/stylethumb.test.js */
const test = require('node:test');
const assert = require('node:assert');
const ST = require('../stylethumb.js');
const AP = require('../addprev.js');
const EV = require('../emptyviz.js');

const base = () => ({ src: { kind: 'image' }, adj: { exp: 0 }, cin: {}, col: { key: 'bw', colors: ['#000', '#fff'] }, fx: [], style: { mode: 'halftone', px: 2 }, text: { on: false }, frame: {}, depth: {}, make: {}, layers: [] });

test('stylethumb: Schluessel ignoriert den Stil-Modus, reagiert auf alles andere', () => {
  const a = base(), b = base(); b.style.mode = 'ascii';
  assert.strictEqual(ST.keyOf(a, 3, 'raster'), ST.keyOf(b, 3, 'raster'));
  assert.notStrictEqual(ST.keyOf(a, 3, 'raster'), ST.keyOf(a, 3, 'ed'));
  assert.notStrictEqual(ST.keyOf(a, 3, 'raster'), ST.keyOf(a, 4, 'raster'));
  b.adj.exp = 0.4; assert.notStrictEqual(ST.keyOf(a, 3, 'raster'), ST.keyOf(b, 3, 'raster'));
  const c = base(); c.style.px = 6; assert.notStrictEqual(ST.keyOf(a, 3, 'raster'), ST.keyOf(c, 3, 'raster'));
});
test('stylethumb: Zwischenspeicher haelt die Hoechstzahl, der aelteste faellt zuerst', () => {
  const c = ST.makeCache(3);
  ['a', 'b', 'c', 'd'].forEach((k, i) => c.set(k, i));
  assert.strictEqual(c.size(), 3); assert.ok(!c.has('a')); assert.strictEqual(c.get('d'), 3);
  c.set('b', 9); c.set('e', 5);   /* b wird aufgefrischt, c faellt */
  assert.ok(c.has('b') && !c.has('c') && c.has('d') && c.has('e'));
});
test('addprev: Effekt wird angehaengt, das Original bleibt unveraendert', () => {
  const S = base(); S.fx = [{ uid: 1, id: 'glow', on: true, p: {} }];
  const p = { amt: 0.5 }, c = AP.withEffect(S, 'vignette', p);
  assert.strictEqual(S.fx.length, 1); assert.strictEqual(c.fx.length, 2);
  assert.strictEqual(c.fx[1].id, 'vignette'); assert.strictEqual(c.fx[1].on, true); assert.deepStrictEqual(c.fx[1].p, p);
  p.amt = 9; assert.strictEqual(c.fx[1].p.amt, 0.5);   /* Kopie, kein Verweis */
  assert.strictEqual(AP.withEffect({ style: {} }, 'x', null).fx.length, 1);   /* Zustand ohne fx-Liste */
});
test('addprev: Schluessel unterscheidet Effekt und Quellversion', () => {
  const S = base();
  assert.notStrictEqual(AP.key(S, 1, 'glow'), AP.key(S, 1, 'vignette'));
  assert.notStrictEqual(AP.key(S, 1, 'glow'), AP.key(S, 2, 'glow'));
  assert.strictEqual(AP.key(S, 1, 'glow'), AP.key(base(), 1, 'glow'));
});
test('emptyviz: Wachsphasen laufen 0 bis 1, dann Pause, dann naechste Runde', () => {
  assert.deepStrictEqual(EV.phaseAt(0), { cycle: 0, grow: 0 });
  const mid = EV.phaseAt(EV.GROW / 2); assert.ok(Math.abs(mid.grow - 0.5) < 1e-9);
  assert.strictEqual(EV.phaseAt(EV.GROW).grow, 1);
  assert.strictEqual(EV.phaseAt(EV.GROW + EV.HOLD - 1).grow, 1);
  assert.deepStrictEqual(EV.phaseAt(EV.GROW + EV.HOLD), { cycle: 1, grow: 0 });
  let prev = -1; for (let t = 0; t <= EV.GROW; t += 250) { const g = EV.phaseAt(t).grow; assert.ok(g >= prev); prev = g; }
});
test('emptyviz: Zaehler aus der Infozeile des Straußes', () => {
  assert.deepStrictEqual(EV.counts('Blüte · 9 Stängel · 14 Blätter · 3 Knospen · 2 Blüten'), { phase: 'Blüte', items: [{ n: 9, name: 'Stängel' }, { n: 14, name: 'Blätter' }, { n: 3, name: 'Knospen' }, { n: 2, name: 'Blüten' }] });
  assert.deepStrictEqual(EV.counts('Keimen'), { phase: 'Keimen', items: [] });
  assert.deepStrictEqual(EV.counts(''), { phase: '', items: [] });
  assert.deepStrictEqual(EV.counts('Stängel · 3 Stängel · 7 Sträuße ohne Zahl'), { phase: 'Stängel', items: [{ n: 3, name: 'Stängel' }, { n: 7, name: 'Sträuße ohne Zahl' }] });
});
