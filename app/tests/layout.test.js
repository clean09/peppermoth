'use strict';
/* Stufe 6 E S5: Effekt "aufbau" (Geometrie der Vorlagen) und Belegungen im Baukasten-Slot "Aufbau" */
const test = require('node:test');
const assert = require('node:assert');
const { DotData: D } = require('../data.js');
const Lay = require('../layout.js');
const KIT = require('../kit.js');
require('../linie.js'); require('../material.js');

const ASPECTS = [1.78, 1.5, 1, 0.75, 0.56];
const SEEDS = [1, 2, 3, 7, 42, 99];

test('Effekt aufbau ist in D.FX: wenige Regler mit Standardwerten', () => {
  const def = D.fxDef('aufbau');
  assert.ok(def && def.label === 'Aufbau');
  assert.deepStrictEqual(def.params.map(p => p.k), ['tpl', 'gap', 'paper', 'acc', 'seed']);
  assert.deepStrictEqual(def.params[0].options.map(o => o[0]), ['fenster', 'collage', 'raster', 'block', 'strahlen', 'keil']);
  const d = D.fxDefaults('aufbau'); assert.strictEqual(d.tpl, 'collage'); assert.strictEqual(d.seed, 1);
});

test('Collage: deterministisch je Startwert, anderer Startwert gibt andere Anordnung', () => {
  const a = Lay.plan('collage', 1.5, { gap: 0.5, seed: 5 }), b = Lay.plan('collage', 1.5, { gap: 0.5, seed: 5 });
  assert.deepStrictEqual(a, b);
  const sig = pl => JSON.stringify(pl.pieces.map(p => [p.cx, p.cy, p.rot, p.src]));
  const sigs = new Set(SEEDS.map(s => sig(Lay.plan('collage', 1.5, { gap: 0.5, seed: s }))));
  assert.strictEqual(sigs.size, SEEDS.length);
  const pl = Lay.plan('collage', 1.5, { gap: 0.5, seed: 5 });
  assert.ok(pl.pieces.length >= 3 && pl.pieces.length <= 4, 'Stuecke ' + pl.pieces.length);
  assert.ok(pl.tapes.length >= 2);
  pl.pieces.forEach(p => assert.strictEqual(p.kind, 'torn'));
});

test('Collage: ein dominantes Stueck deckt mindestens 40 % der Flaeche', () => {
  ASPECTS.forEach(A => [0, 0.5, 1].forEach(gap => SEEDS.forEach(seed => {
    const pl = Lay.plan('collage', A, { gap, seed }), big = pl.pieces.filter(p => p.dominant);
    assert.strictEqual(big.length, 1);
    const share = big[0].w * big[0].h / A;
    assert.ok(share >= 0.4, 'A ' + A + ' gap ' + gap + ' seed ' + seed + ' Anteil ' + share.toFixed(3));
    pl.pieces.filter(p => !p.dominant).forEach(p => assert.ok(p.w * p.h < big[0].w * big[0].h * 0.5));
    const bb = Lay.bounds(big[0]);   // das grosse Stueck bleibt nahezu im Bild
    assert.ok(bb.x0 > -0.02 && bb.y0 > -0.02 && bb.x1 < A + 0.02 && bb.y1 < 1.02);
  })));
});

test('Raster: Module ohne Ueberlappung, innerhalb der Flaeche, genau eine Akzentflaeche', () => {
  ASPECTS.concat([2.4, 3]).forEach(A => [0, 0.5, 1].forEach(gap => SEEDS.forEach(seed => {
    const pl = Lay.plan('raster', A, { gap, seed }), ms = pl.modules;
    assert.ok(ms.length >= 4 && ms.length <= Lay.MAXP, 'Module ' + ms.length);
    assert.strictEqual(ms.filter(m => m.flat).length, 1);
    ms.forEach(m => { assert.ok(m.x0 >= 0 && m.y0 >= 0 && m.x1 <= A && m.y1 <= 1 && m.x1 > m.x0 && m.y1 > m.y0); });
    for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) {
      const a = ms[i], b = ms[j], sep = a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0;
      assert.ok(sep, 'Ueberlappung ' + i + '/' + j);
    }
    pl.pieces.forEach(p => { if (p.kind === 'img') p.src.forEach(v => assert.ok(v >= -1e-9 && v <= 1 + 1e-9)); });
  })));
});

test('Fenster: alle Fenster vollstaendig im Bild, Pop-ups ueberlappen sich nicht, Quellen gueltig', () => {
  ASPECTS.forEach(A => [0, 0.5, 1].forEach(gap => SEEDS.forEach(seed => {
    const pl = Lay.plan('fenster', A, { gap, seed }), ws = pl.windows;
    assert.ok(ws.length === 3 && ws.filter(w => w.main).length === 1);
    ws.forEach(w => {
      assert.ok(w.x0 >= 0 && w.y0 >= 0 && w.x1 <= A && w.y1 <= 1 && w.x1 > w.x0 && w.y1 > w.y0, 'im Bild');
      const c = w.content; assert.ok(c[0] > w.x0 && c[1] > w.y0 && c[2] < w.x1 && c[3] < w.y1 && c[2] > c[0] && c[3] > c[1]);
    });
    const pops = ws.filter(w => !w.main), a = pops[0], b = pops[1];
    assert.ok(a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0, 'Pop-ups getrennt');
    pl.pieces.filter(p => p.kind === 'img').forEach(p => { p.src.forEach(v => assert.ok(v >= -1e-9 && v <= 1 + 1e-9)); assert.ok(p.src[2] > p.src[0] && p.src[3] > p.src[1]); });
    const main = ws.find(w => w.main), mc = main.content;
    assert.ok(mc[2] - mc[0] > A * 0.4, 'Hauptfenster gross genug');
  })));
});

test('Uniform-Felder: Stuecke und Laenge stimmen', () => {
  const pl = Lay.plan('raster', 1.5, { gap: 0.5, seed: 1 }), u = Lay.toUniforms(pl, '#ffffff', '#ff0000');
  assert.strictEqual(u.uN, pl.pieces.length); assert.strictEqual(u.uPc.length, Lay.MAXP * 4);
  assert.deepStrictEqual(u.uAcc, [1, 0, 0]);
});

test('Slot aufbau gehoert dem Effekt aufbau und vier vorhandenen Effekten', () => {
  assert.deepStrictEqual(KIT.ownFx('aufbau').sort(), ['aufbau', 'frame', 'kaleido', 'mirror', 'tile']);
  ['aufbau', 'mirror', 'tile', 'frame', 'kaleido'].forEach(id => assert.strictEqual(KIT.fxSlot(id), 'aufbau', id));
  ['geo', 'linie', 'material', 'plexus'].forEach(id => assert.notStrictEqual(KIT.fxSlot(id), 'aufbau', id));
});

test('Kein Look enthaelt einen der zugeordneten Effekte (Looks bleiben unveraendert)', () => {
  assert.strictEqual(D.LOOKS.length, 37);
  D.LOOKS.forEach(L => (L.s.fx || []).forEach(e => assert.notStrictEqual(KIT.fxSlot(e.id), 'aufbau', L.name)));
});

test('Belegungen: Aus plus 6, gueltige Parameter, Rundweg apply/read', () => {
  const ps = KIT.presets('aufbau');
  assert.deepStrictEqual(ps.map(p => p.id), ['aus', 'fenster', 'collage', 'raster', 'symmetrie', 'kacheln', 'werkrahmen']);
  ps.filter(p => p.id !== 'aus').forEach(p => {
    assert.strictEqual(p.patch.fx.length, 1);
    const e = p.patch.fx[0];
    if (D.fxDef(e.id)) assert.deepStrictEqual(Object.keys(e.p).sort(), D.fxDef(e.id).params.map(q => q.k).sort(), p.id);   // tile kommt erst mit shaders4.js
    const S0 = { style: { mode: 'none' }, fx: [] }, S1 = KIT.apply(S0, 'aufbau', p.id);
    assert.strictEqual(S1.fx.length, 1); assert.strictEqual(KIT.read(S1, 'aufbau'), p.id);
    assert.strictEqual(KIT.read(KIT.apply(S1, 'aufbau', 'aus'), 'aufbau'), 'aus');
  });
});

test('apply aufbau aendert keinen anderen Slot; Reihenfolge Bild, Linie, Material, Aufbau', () => {
  const S0 = { style: { mode: 'none' }, col: { mode: 'original' }, text: { on: true, text: 'X' }, fx: [
    { uid: 1, id: 'geo', on: true, p: D.fxDefaults('geo') }, { uid: 2, id: 'linie', on: true, p: D.fxDefaults('linie') }, { uid: 3, id: 'material', on: true, p: D.fxDefaults('material') }] };
  ['fenster', 'collage', 'raster', 'symmetrie', 'kacheln', 'werkrahmen'].forEach(id => {
    const S1 = KIT.apply(S0, 'aufbau', id);
    ['bild', 'linie', 'material', 'schrift', 'farbe'].forEach(sl => assert.deepStrictEqual(KIT.extract(sl, S1), KIT.extract(sl, S0), id + '/' + sl));
    assert.deepStrictEqual(S1.fx.slice(0, 3).map(e => e.id), ['geo', 'linie', 'material']);
    assert.strictEqual(S1.fx.length, 4);
  });
});

/* ---------- Stufe 11 F, Baustein 3: Vorlagen Block, Strahlen, Keil ---------- */
const crypto = require('node:crypto');
const sha = o => crypto.createHash('sha1').update(JSON.stringify(o)).digest('hex').slice(0, 12);

test('vorhandene Vorlagen unveraendert: Hash der Plaene (vor Stufe 11 F gemessen, alle Seitenverhaeltnisse, Abstaende, Startwerte)', () => {
  const r = [];
  ['fenster', 'collage', 'raster'].forEach(t => [0.67, 1, 1.6, 1.78].forEach(A => [0, 0.5, 1].forEach(g => [1, 2, 7, 40].forEach(sd => r.push(Lay.plan(t, A, { gap: g, seed: sd }))))));
  assert.strictEqual(sha(r), '532c875ca8a1');
});

['block', 'strahlen', 'keil'].forEach(t => {
  test('Vorlage ' + t + ': deterministisch, Stuecke im Bild, Quellen gueltig, Startwert wirkt', () => {
    ASPECTS.forEach(A => SEEDS.forEach(sd => {
      const a = Lay.plan(t, A, { gap: 0.5, seed: sd }), b = Lay.plan(t, A, { gap: 0.5, seed: sd });
      assert.deepStrictEqual(a, b);
      assert.strictEqual(a.tpl, t); assert.ok(a.pieces.length >= 1 && a.pieces.length <= Lay.MAXP);
      a.pieces.forEach(p => {
        const bb = Lay.bounds(p);
        assert.ok(bb.x0 >= -1e-9 && bb.y0 >= -1e-9 && bb.x1 <= A + 1e-9 && bb.y1 <= 1 + 1e-9, t + ' Stueck im Bild A=' + A + ' ' + JSON.stringify(bb));
        assert.ok(p.src[0] >= -1e-9 && p.src[1] >= -1e-9 && p.src[2] <= 1 + 1e-9 && p.src[3] <= 1 + 1e-9 && p.src[2] > p.src[0] && p.src[3] > p.src[1], t + ' Quelle');
      });
    }));
    const sig = sd => JSON.stringify(Lay.plan(t, 1.5, { gap: 0.5, seed: sd }));
    assert.ok(new Set(SEEDS.map(sig)).size > 1, t + ': Startwerte unterscheiden sich');
    assert.ok(Lay.plan(t, 1.5, { gap: 0, seed: 1 }) && Lay.plan(t, 1.5, { gap: 1, seed: 1 }));
  });
});

test('Block: Schatten- und Farbflaeche vorhanden, Keil: Bild gekippt (18 Grad ungefaehr), Strahlen: Sonne mit Strahlen und drei Stufen', () => {
  const b = Lay.plan('block', 1.78, { gap: 0.5, seed: 1 }); assert.ok(b.blk.off > 0.01 && b.blk.acc.w > 0.3 && b.blk.sticker.r > 0.05);
  const k = Lay.plan('keil', 1.78, { gap: 0.5, seed: 1 }); assert.ok(k.img.rot < -0.2 && k.img.rot > -0.4 && k.wedge.length === 3);
  const s = Lay.plan('strahlen', 1.78, { gap: 0.5, seed: 1 }); assert.ok(s.sun.n >= 18 && s.steps === 3 && s.rect.x1 > s.rect.x0);
});

test('Vorlagen-Auswahl: Reihenfolge der Optionen', () => {
  assert.ok(Lay.TPLS.map(x => x[0]).join() === 'fenster,collage,raster,block,strahlen,keil');
});
