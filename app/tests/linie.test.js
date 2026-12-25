'use strict';
/* Stufe 6 B S2: Effekt "linie" (Definition) und Belegungen im Baukasten-Slot "Linie" */
const test = require('node:test');
const assert = require('node:assert');
const { DotData: D } = require('../data.js');
const LG = require('../linegen.js');
const L = require('../linie.js');
const KIT = require('../kit.js');

test('Effekt linie ist in D.FX: wenige Regler mit Standardwerten', () => {
  const def = D.fxDef('linie');
  assert.ok(def && def.label === 'Linien' && def.cat === 'Zeichnung');
  assert.deepStrictEqual(def.params.map(p => p.k), ['gen', 'style', 'dens', 'str', 'col', 'acc', 'opacity', 'blend', 'seed', 'wild', 'sym', 'prog', 'glyph', 'gsize', 'gwhere', 'gmode']);
  const d = D.fxDefaults('linie');
  assert.strictEqual(d.gen, 'kontur'); assert.strictEqual(d.seed, 1);
  assert.strictEqual(d.wild, 0.5); assert.strictEqual(d.sym, 'auto'); assert.strictEqual(d.prog, 1);
  assert.deepStrictEqual(def.params.find(p => p.k === 'sym').options.map(o => o[0]), ['auto', 'none', 'axis', '3', '4', '6']);
  def.params.forEach(p => { if (p.type === 'select') assert.ok(p.options.some(o => o[0] === d[p.k]), p.k); else if (!p.type) assert.ok(d[p.k] >= p.min && d[p.k] <= p.max, p.k); });
});

test('Erzeuger-Auswahl folgt dem Register (spaeterer Erzeuger erscheint ohne Umbau)', () => {
  const opt = () => D.fxDef('linie').params.find(p => p.k === 'gen').options.map(o => o[0]);
  ['kontur', 'spiegel', 'hoehen'].forEach(id => assert.ok(opt().includes(id)));
  LG.register('wuchs-test', { label: 'Wuchs (Test)', fn: () => [] });
  assert.ok(opt().includes('wuchs-test'));
});

test('Slot linie gehoert nur dem Effekt linie', () => {
  assert.deepStrictEqual(KIT.ownFx('linie'), ['linie']);
  assert.strictEqual(KIT.fxSlot('linie'), 'linie');
  ['geo', 'plexus', 'ink'].forEach(id => assert.strictEqual(KIT.fxSlot(id), 'bild', id));
});

test('Belegungen: Aus plus mindestens 5, gueltige Parameter, Erzeuger vorhanden, Rundweg apply/read', () => {
  const ps = KIT.presets('linie');
  assert.ok(ps.some(p => p.id === 'aus'));
  assert.ok(ps.length >= 6, 'Anzahl ' + ps.length);
  const keys = D.fxDef('linie').params.map(p => p.k).sort(), gens = new Set(LG.list().map(g => g.id));
  ps.filter(p => p.id !== 'aus').forEach(p => {
    assert.strictEqual(p.patch.fx.length, 1);
    const e = p.patch.fx[0]; assert.strictEqual(e.id, 'linie');
    assert.deepStrictEqual(Object.keys(e.p).sort(), keys, p.id);
    assert.ok(gens.has(e.p.gen), p.id);
    const S0 = { style: { mode: 'none' }, fx: [] }, S1 = KIT.apply(S0, 'linie', p.id);
    assert.strictEqual(S1.fx.length, 1); assert.strictEqual(KIT.read(S1, 'linie'), p.id);
    assert.strictEqual(KIT.read(KIT.apply(S1, 'linie', 'aus'), 'linie'), 'aus');
  });
});

test('Belegung beruehrt andere Effekte nicht', () => {
  const S0 = { style: { mode: 'none' }, fx: [{ uid: 1, id: 'geo', on: true, p: D.fxDefaults('geo') }] };
  const S1 = KIT.apply(S0, 'linie', 'sigil');
  assert.strictEqual(S1.fx.length, 2); assert.strictEqual(S1.fx[0].id, 'geo');
  const S2 = KIT.apply(S1, 'linie', 'aus');
  assert.deepStrictEqual(S2.fx.map(e => e.id), ['geo']);
  assert.strictEqual(L.Stats.gen, 0);
});

/* Stufe 7 B: Schluessel und Erzeugerparameter (reine Funktion keysOf, ohne WebGL) */
const rd = { input: { w: 256, h: 171 }, hash: '7:0' };
const base = () => Object.assign(D.fxDefaults('linie'), { seed: 3 });
test('Nicht-Wuchs-Erzeuger: gparams exakt {dens}, Schluessel wie vor Stufe 7, wild/sym/prog ohne Wirkung', () => {
  ['kontur', 'spiegel', 'hoehen'].forEach(g => {
    const a = L.keysOf(Object.assign(base(), { gen: g }), rd, 800, 600), b = L.keysOf(Object.assign(base(), { gen: g, wild: 0.9, sym: '6', prog: 0.2 }), rd, 800, 600);
    assert.deepStrictEqual(a.gparams, { dens: 0.5 }); assert.deepStrictEqual(b, a);
    assert.strictEqual(a.genKey, g + '|0.500|3|256x171|7:0');
    assert.strictEqual(a.drawKey, a.genKey + '|ink|1.000|#f4f1ea|#ff3b1f|800|600'); assert.strictEqual(a.grow, 1);
  });
});
test('Wuchs-Erzeuger: gparams {dens, wild, sym}, sym als Zahl bei 3/4/6', () => {
  const k = (o) => L.keysOf(Object.assign(base(), { gen: 'wuchs-test' }, o), rd, 800, 600);
  assert.deepStrictEqual(k({}).gparams, { dens: 0.5, wild: 0.5, sym: 'auto' });
  assert.deepStrictEqual(k({ sym: '3', wild: 0.8 }).gparams, { dens: 0.5, wild: 0.8, sym: 3 });
  assert.strictEqual(k({ sym: '6' }).gparams.sym, 6); assert.strictEqual(k({ sym: 'axis' }).gparams.sym, 'axis'); assert.strictEqual(k({ sym: 'none' }).gparams.sym, 'none');
});
test('prog gehoert nur in den Zeichen-Schluessel, wild und sym auch in den Erzeuger-Schluessel', () => {
  const k = (o) => L.keysOf(Object.assign(base(), { gen: 'wuchs-test' }, o), rd, 800, 600);
  const a = k({}), p = k({ prog: 0.4 }), w = k({ wild: 0.7 }), s = k({ sym: '4' });
  assert.strictEqual(p.genKey, a.genKey); assert.notStrictEqual(p.drawKey, a.drawKey); assert.strictEqual(p.grow, 0.4);
  assert.notStrictEqual(w.genKey, a.genKey); assert.notStrictEqual(s.genKey, a.genKey);
});
test('Dummy-Erzeuger wuchs-test bekommt wild und sym, Nicht-Wuchs nur dens', () => {
  const seen = [];
  LG.register('wuchs-test', { label: 'Wuchs (Test)', fn: (inp, prm) => { seen.push(prm); return []; } });
  LG.register('rein-test', { label: 'Test', fn: (inp, prm) => { seen.push(prm); return []; } });
  const inp = { w: 4, h: 4, lum: new Float32Array(16), edge: null, mask: null };
  ['wuchs-test', 'rein-test'].forEach(g => LG.run(g, inp, L.keysOf(Object.assign(base(), { gen: g, sym: '4', wild: 0.2 }), rd, 8, 8).gparams, 3));
  assert.deepStrictEqual(seen, [{ dens: 0.5, wild: 0.2, sym: 4 }, { dens: 0.5 }]);
});
test('Wuchs-Regler nur bei Wuchs-Erzeugern, Zeichen-Regler nur bei zeichen (when)', () => {
  const ps = D.fxDef('linie').params, vis = (p, k) => { const q = ps.find(x => x.k === k); return !q.when || q.when(p); };
  const wu = { gen: 'wuchs-ranke' }, ko = { gen: 'kontur' }, ze = { gen: 'zeichen' };
  ['wild', 'sym', 'prog'].forEach(k => { assert.ok(vis(wu, k)); assert.ok(!vis(ko, k)); });
  ['glyph', 'gsize', 'gwhere', 'gmode'].forEach(k => { assert.ok(vis(ze, k)); assert.ok(!vis(ko, k)); assert.ok(!vis(wu, k)); });
  ['gen', 'style', 'dens', 'seed'].forEach(k => assert.ok(vis(ko, k) && vis(wu, k)));
  assert.ok(!JSON.stringify(ps).includes('when'));
});
test('regrowSeed: weiterzaehlen mit Umlauf 1..99', () => {
  assert.strictEqual(L.regrowSeed(1), 2); assert.strictEqual(L.regrowSeed(98), 99); assert.strictEqual(L.regrowSeed(99), 1);
});

/* Stufe 7 D: Wachsen nach Alter (reine Funktion cutByAge) */
require('../grow.js');
const gimg = () => {
  const w = 256, h = 171, edge = new Float32Array(w * h), lum = new Float32Array(w * h).fill(0.5);
  for (let y = 60; y < 110; y++) for (let x = 90; x < 170; x++) edge[y * w + x] = 1;
  return { w, h, lum, edge, mask: null };
};
test('cutByAge: prog 1 liefert dieselben Linien, prog 0 keine', () => {
  const ls = LG.run('wuchs-ranke', gimg(), { dens: 0.5, wild: 0.5, sym: 'auto' }, 3);
  assert.ok(ls.length > 10);
  const a = L.cutByAge(ls, 1); assert.deepStrictEqual(a, ls); assert.strictEqual(a, ls);
  assert.deepStrictEqual(L.cutByAge(ls, 0), []);
  assert.deepStrictEqual(L.cutByAge(ls, 0.9995), ls);
  const k = L.cutByAge(ls, 0, true); assert.strictEqual(k.length, ls.length); assert.ok(k.every(l => l.pts.length === 0));
});
test('cutByAge: Punktzahl waechst monoton, Stamm zuerst, Spitze liegt auf der Grenze, Eingang unveraendert', () => {
  const ls = LG.run('wuchs-ranke', gimg(), { dens: 0.5, wild: 0.5, sym: 'auto' }, 3), snap = JSON.stringify(ls);
  let prev = -1, prevN = -1; const maxA = Math.max.apply(null, ls.map(l => l.pts[l.pts.length - 1][3]));
  for (let g = 0.05; g < 1; g += 0.05) {
    const c = L.cutByAge(ls, g), n = c.reduce((s, l) => s + l.pts.length, 0), gens = c.reduce((m, l) => Math.max(m, l.gen), 0);
    assert.ok(n >= prev, 'Punkte ' + g); assert.ok(c.length >= prevN); prev = n; prevN = c.length;
    c.forEach(l => { assert.ok(l.pts.length >= 2); assert.ok(l.pts[l.pts.length - 1][3] <= g * maxA + 1e-9); assert.ok(l.t0 <= g * maxA + 1e-9 || l.t0 == null); l.pts.forEach(p => assert.ok(p.every(Number.isFinite))); });
    assert.ok(gens >= 0);
  }
  assert.strictEqual(JSON.stringify(ls), snap);
  const early = L.cutByAge(ls, 0.15), late = L.cutByAge(ls, 0.8);
  assert.ok(Math.max.apply(null, early.map(l => l.gen)) <= Math.max.apply(null, late.map(l => l.gen)));
  assert.ok(early.length < ls.length);
});
test('cutByAge: Platzhalter halten die Indizes, Interpolation an der Schnittstelle', () => {
  const ls = [{ pts: [[0, 0, 1, 0], [1, 0, 0.5, 10]], w: 1 }, { pts: [[0, 1, 1, 6], [1, 1, 1, 12]], w: 1 }];
  ls.meta = { rounds: 12 };
  const c = L.cutByAge(ls, 0.25, true);   // Grenze 3
  assert.strictEqual(c.length, 2); assert.deepStrictEqual(c[0].pts[1], [0.3, 0, 0.85, 3]); assert.strictEqual(c[1].pts.length, 0);
  assert.strictEqual(L.cutByAge(ls, 0.25).length, 1);
});
test('Belegung bleibt erkannt, wenn sich nur seed und prog unterscheiden', () => {
  const S1 = KIT.apply({ style: { mode: 'none' }, fx: [] }, 'linie', 'tusche-kontur');
  assert.strictEqual(KIT.read(S1, 'linie'), 'tusche-kontur');
  const S2 = JSON.parse(JSON.stringify(S1)); S2.fx[0].p.seed = 17; S2.fx[0].p.prog = 0.4;
  assert.strictEqual(KIT.read(S2, 'linie'), 'tusche-kontur');
  S2.fx[0].p.str = 2.2; assert.strictEqual(KIT.read(S2, 'linie'), 'eigen');
  assert.deepStrictEqual(KIT.looseKeys('linie'), ['seed', 'prog']);
});
