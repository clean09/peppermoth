'use strict';
/* DotLab Stufe 6 A S1 - Tests des Stil-Baukastens (kit.js, rein). Aufruf: node --test tests/kit.test.js */
const test = require('node:test');
const assert = require('node:assert');
const D = require('../data.js').DotData;
const Kit = require('../kit.js');
const Lib = require('../library.js');

const clone = v => JSON.parse(JSON.stringify(v));
/* Ausgangszustand: wie defaults() in app.js, soweit der Baukasten ihn beruehrt, plus Fremdfelder (Ebenen, Rahmen) */
const baseState = () => ({
  src: { kind: 'image' }, frame: { aspect: 'orig', res: 1280 }, layers: [{ id: 1 }], keys: { a: 1 },
  gen: { type: 'flow', grad: 'aurora', colors: ['#000', '#fff'] },
  text: { on: true, text: 'DOT LAB', size: 0.16 },
  adj: { contrast: 0, sat: 1 }, style: { mode: 'raster', px: 2, ht: { cell: 8 } },
  col: { key: 'bw', colors: ['#141210', '#efeae0'], mode: 'luma', levels: 4, cycle: 0 },
  fx: [], mod: {}
});
const withLook = (i, uidStart) => {
  const s = baseState(), L = clone(D.LOOKS[i].s);
  Object.keys(L).forEach(k => { if (k === 'fx' || k === 'mod') return; s[k] = Object.assign({}, s[k], L[k]); if (k === 'style' || k === 'col') s[k] = Object.assign(clone(baseState()[k]), clone(L[k])); });
  s.fx = (L.fx || []).map((e, n) => Object.assign({ uid: uidStart + n }, e)); s.mod = clone(L.mod || {});
  return s;
};

test('Pruefkriterium 1: compose(decompose(L.s)) == L.s fuer alle Looks', () => {
  assert.strictEqual(D.LOOKS.length, 37);
  D.LOOKS.forEach(L => assert.deepStrictEqual(Kit.compose(Kit.decompose(L.s)), L.s, L.name));
});

test('Slots: Reihenfolge, Beschriftung, Belegungen', () => {
  assert.deepStrictEqual(Kit.SLOTS.map(s => [s.id, s.label]), [['bild', 'Bild'], ['linie', 'Linie'], ['material', 'Material'], ['schrift', 'Schrift'], ['farbe', 'Farbe'], ['aufbau', 'Aufbau']]);
  ['linie', 'material', 'aufbau', 'schrift'].forEach(id => assert.deepStrictEqual(Kit.presets(id).map(p => p.id), ['aus']));
  const bild = Kit.presets('bild'); assert.ok(bild.find(p => p.id === 'zeitung') && bild.find(p => p.id === 'foto'));
  assert.strictEqual(new Set(bild.map(p => p.id)).size, bild.length);
  assert.strictEqual(Kit.presets('farbe').length, D.PALETTES.length + 1);
  const pal = Kit.presets('farbe').find(p => p.id === D.PALETTES[0][0]).patch.col;
  assert.deepStrictEqual(pal, { key: D.PALETTES[0][0], mode: D.PALETTES[0][2], colors: D.PALETTES[0][3] });
});

test('compose akzeptiert Belegungs-IDs', () => {
  const s = Kit.compose({ bild: 'zeitung', farbe: 'mac' });
  const z = D.LOOKS.find(L => L.name === 'Zeitung').s;
  assert.deepStrictEqual(s.style, z.style); assert.deepStrictEqual(s.fx, z.fx); assert.strictEqual(s.col.key, 'mac');
  assert.throws(() => Kit.compose({ bild: 'gibtsnicht' }));
});

test('read erkennt Belegungen, sonst eigen', () => {
  const s = withLook(0, 10);   // Zeitung
  assert.strictEqual(Kit.read(s, 'bild'), 'zeitung');
  assert.strictEqual(Kit.read(s, 'farbe'), 'bw');
  assert.strictEqual(Kit.read(s, 'linie'), 'aus');
  assert.strictEqual(Kit.read(s, 'schrift'), 'eigen');   // text.on = true
  s.style.ht.cell = 99; assert.strictEqual(Kit.read(s, 'bild'), 'eigen');
  const t = baseState(); t.style = { mode: 'none' }; assert.strictEqual(Kit.read(t, 'bild'), 'foto');
});

/* Teil des Zustands ausserhalb eines Slots */
function outside(Kt, s, slot) {
  const o = {};
  Kt.ids.filter(id => id !== slot).forEach(id => {
    o[id] = Kt.extract(id, s);
    if (id === 'bild') { o[id].fx = o[id].fx || []; o[id].mod = o[id].mod || {}; }   // "kein Feld" und "leer" sind dasselbe
  });
  const rest = clone(s); ['style', 'adj', 'src', 'gen', 'col', 'text', 'fx', 'mod'].forEach(k => delete rest[k]);
  o.__rest = rest;
  return o;
}

test('Pruefkriterium 2: apply aendert ausserhalb des Slots nichts (Slot x Zustand x Belegung)', () => {
  const K = Kit.create(D);
  K.ownFx('linie', ['plexus', 'edge']); K.ownFx('material', ['glow']); K.ownFx('aufbau', ['vignette']);
  K.addPresets('linie', [{ id: 'netz', label: 'Netz', patch: { fx: [{ id: 'plexus', on: true, p: { amt: 1 } }] } }]);
  K.addPresets('material', [{ id: 'glanz', label: 'Glanz', patch: { fx: [{ id: 'glow', on: true, p: { amt: 0.5 } }] } }]);
  K.addPresets('aufbau', [{ id: 'rand', label: 'Rand', patch: { fx: [{ id: 'vignette', on: true, p: { amt: 0.3 } }], mod: { 'fx#1.amt': { amp: 1 } } } }]);
  const states = [];
  for (let i = 0; i < D.LOOKS.length; i += 5) states.push(withLook(i, 100 + i));
  const mixed = withLook(2, 200);   // fx in fremder Reihenfolge, mit Modulation und Maske
  mixed.fx = [{ uid: 301, id: 'vignette', on: true, p: { amt: 0.4 }, mask: { src: 'x' } }, { uid: 302, id: 'grain', on: true, p: { amt: 0.1 } }, { uid: 303, id: 'plexus', on: false, p: { amt: 2 } }, { uid: 304, id: 'glow', on: true, p: {} }];
  mixed.mod = { 'fx#301.amt': { amp: 0.2 }, 'fx#302.amt': { amp: 0.3 }, 'fx#303.amt': { amp: 0.4 }, 'adj.hue': { amp: 1 }, 'ly#1.x': { amp: 2 } };
  states.push(mixed);
  let n = 0;
  states.forEach(s => K.ids.forEach(slot => K.presets(slot).forEach(b => {
    const before = clone(s), r = K.apply(s, slot, b.id);
    assert.deepStrictEqual(s, before, 'Eingang unveraendert');
    assert.deepStrictEqual(outside(K, r, slot), outside(K, before, slot), slot + '/' + b.id);
    assert.deepStrictEqual(JSON.parse(JSON.stringify(r)), r, 'JSON-klonbar (Undo)');
    assert.strictEqual(new Set(r.fx.map(e => e.uid)).size, r.fx.length, 'uids eindeutig');
    Object.keys(r.mod).forEach(k => { const m = /^fx#(\d+)\./.exec(k); if (m) assert.ok(r.fx.some(e => String(e.uid) === m[1]), 'Modulation ohne Effekt: ' + k); });
    n++;
  })));
  assert.ok(n > 400);
  /* Platz bleibt: Effekte anderer Slots behalten Reihenfolge, uid, Werte, Maske und Modulation; Reihenfolge beim Einsetzen kanonisch */
  const r = K.apply(mixed, 'bild', 'zeitung');
  assert.deepStrictEqual(r.fx.filter(e => e.id !== 'grain').map(e => e.uid), [301, 303, 304]);
  assert.deepStrictEqual(r.fx.find(e => e.uid === 301).mask, { src: 'x' });
  assert.ok(r.mod['fx#301.amt'] && r.mod['fx#303.amt'] && !r.mod['fx#302.amt'], 'Modulation des entfernten Bild-Effekts faellt weg');
  assert.ok(!r.mod['adj.hue'] && r.mod['ly#1.x'], 'Bild-Modulation ersetzt, fremde bleibt');
  const c = K.apply(K.apply(baseState(), 'aufbau', 'rand'), 'bild', 'zeitung');
  assert.deepStrictEqual(c.fx.map(e => e.id), ['grain', 'vignette']);   // Bild vor Aufbau
  const d = K.apply(c, 'linie', 'netz'); assert.deepStrictEqual(d.fx.map(e => e.id), ['grain', 'plexus', 'vignette']);
  assert.deepStrictEqual(K.apply(d, 'linie', 'aus').fx.map(e => e.id), ['grain', 'vignette']);
  assert.strictEqual(K.read(d, 'linie'), 'netz');
});

test('apply mit defaults setzt Stil und Bildanpassung zurueck (wie der Look)', () => {
  const K = Kit.create(D), def = { style: { mode: 'raster', px: 2, algo: 'bayer8', ht: { cell: 8, shape: 'circle' } }, adj: { contrast: 0, sat: 1 }, gen: { type: 'flow' } };
  K.configure({ defaults: () => clone(def), gradColors: g => ['#' + g] });
  const s = baseState(); s.adj.contrast = 50; s.style.px = 4;
  const r = K.apply(s, 'bild', 'zeitung');
  assert.strictEqual(r.style.px, 2); assert.strictEqual(r.adj.contrast, 18); assert.strictEqual(r.style.ht.shape, 'circle');
  const g = K.apply(s, 'bild', 'aurora-fluid'); assert.strictEqual(g.src.kind, 'gen'); assert.deepStrictEqual(g.gen.colors, ['#aurora']);
  const p = K.apply(s, 'farbe', 'gameboy'); assert.deepStrictEqual(p.col.colors, D.PALETTES.find(x => x[0] === 'gameboy')[3]); assert.strictEqual(p.col.levels, 4);
});

test('Pruefkriterium 3: roll respektiert Sperren und aendert ungesperrte Slots', () => {
  const s = withLook(0, 10);
  ['bild', 'farbe'].forEach(locked => {
    const free = locked === 'bild' ? 'farbe' : 'bild'; let changedLocked = 0, changedFree = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const r = Kit.roll(s, { [locked]: true }, seed);
      if (!Kit.SLOTS.find(x => x.id === locked).extract || JSON.stringify(Kit.extract(locked, r.state)) !== JSON.stringify(Kit.extract(locked, s))) changedLocked++;
      if (JSON.stringify(Kit.extract(free, r.state)) !== JSON.stringify(Kit.extract(free, s))) changedFree++;
      assert.deepStrictEqual(JSON.parse(JSON.stringify(r.state)), r.state);
      assert.ok(!(locked in r.picks));
      assert.ok(!r.state.src || r.state.src.kind === 'image', 'Wuerfeln wechselt die Quelle nicht');
    }
    assert.strictEqual(changedLocked, 0, locked + ' gesperrt');
    assert.ok(changedFree > 50, free + ' geaendert: ' + changedFree);
  });
  assert.deepStrictEqual(Kit.roll(s, {}, 7), Kit.roll(s, {}, 7), 'fester Startwert');
  const all = {}; Kit.ids.forEach(id => { all[id] = true; });
  assert.deepStrictEqual(Kit.roll(s, all, 3).state, s);
});

test('kit-Look in der Bibliothek ergibt dasselbe s wie compose', () => {
  const kit = { bild: 'zeitung', farbe: 'riso' }, hasRiso = D.PALETTES.some(p => p[0] === 'riso');
  const k = hasRiso ? kit : { bild: 'zeitung', farbe: 'mac' };
  const looks = [{ name: 'Mix', kit: k }, D.LOOKS[0]];
  const e = Lib.mergeAll(looks, [], { v: 1, seq: 0, entries: [] });
  assert.deepStrictEqual(e[0].data, Kit.compose(k)); assert.ok(e[0].data.style && e[0].data.col);
  assert.strictEqual(e[1].data, D.LOOKS[0].s);
});

test('Sperren je Slot: Unterschluessel kit im Speicher von randomize.js, die fuenf Gruppen bleiben', () => {
  const R = require('../randomize.js');
  const m = new Map(), st = { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); } };
  assert.ok(R.saveLocks(st, { style: true }));
  assert.deepStrictEqual(JSON.parse(m.get(R.KEY)), { style: true, color: false, fx: false, mod: false, adj: false });   // unveraendertes Format ohne kit
  assert.ok(R.saveKit(st, { bild: true, x1: 'ja' }));
  assert.deepStrictEqual(R.loadKit(st), { bild: true });
  assert.ok(R.saveLocks(st, { color: true }));   // Gruppen speichern loescht kit nicht
  assert.deepStrictEqual(R.loadKit(st), { bild: true }); assert.strictEqual(R.loadLocks(st).color, true); assert.strictEqual(R.loadLocks(st).style, false);
  assert.ok(R.saveKit(st, {})); assert.strictEqual(JSON.parse(m.get(R.KEY)).kit, undefined);
});
