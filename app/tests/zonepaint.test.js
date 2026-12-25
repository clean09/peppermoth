'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Z = require('../zones.js');
const O = require('../objects.js');
const P = require('../zonepaint.js');
const F = require('../fields.js');

const FRAMES = [
  { zoom: 1, rot: 0, fit: 'cover' },
  { zoom: 1.4, rot: 8, fit: 'cover' },
  { zoom: 1.4, rot: 8, fit: 'cover', flipX: true },
  { zoom: 2, rot: -30, fit: 'contain', flipY: true, ox: 0.4, oy: -0.3 },
  { zoom: 0.8, rot: 90, fit: 'cover', ox: 1, oy: 1 }
];

test('Zeiger -> Maske -> Vorschau ist umkehrbar bei Zoom, Drehung, Spiegeln, Versatz', () => {
  FRAMES.forEach(f => {
    const g = Z.placeGeom(f, 1280, 800, 4096, 2560), sz = P.pixSize(4096, 2560);
    [[0.5, 0.5], [0.2, 0.3], [0.9, 0.8], [0.05, 0.95]].forEach(([fx, fy]) => {
      const m = P.toMask(g, fx, fy, sz.w, sz.h), o = Z.imgToOut(g, m[0] / sz.w, m[1] / sz.h);
      assert.ok(Math.hypot(o[0] - fx, o[1] - fy) < 1e-9, JSON.stringify(f));
    });
  });
});

test('Maskengroesse: laengste Seite 512, Seitenverhaeltnis der Quelle', () => {
  assert.deepStrictEqual(P.pixSize(4096, 2560), { w: 512, h: 320 });
  assert.deepStrictEqual(P.pixSize(1000, 2000), { w: 256, h: 512 });
  assert.deepStrictEqual(P.pixSize(100, 100, 64), { w: 64, h: 64 });
});

test('Bildmitte bei Zoom 1,4 und Drehung 8 Grad liegt in der Mitte der Maske', () => {
  const g = Z.placeGeom({ zoom: 1.4, rot: 8, fit: 'cover' }, 1280, 800, 1600, 1000), m = P.toMask(g, 0.5, 0.5, 512, 320);
  assert.ok(Math.abs(m[0] - 256) < 1e-6 && Math.abs(m[1] - 160) < 1e-6);
});

test('Pinselradius waechst mit dem Zoom richtig (Radius in Vorschauhoehen -> Maskenpixel)', () => {
  const r1 = P.radiusMask(Z.placeGeom({ zoom: 1 }, 1280, 800, 1600, 1000), 0.5, 0.5, 0.05, 512, 320);
  const r2 = P.radiusMask(Z.placeGeom({ zoom: 2 }, 1280, 800, 1600, 1000), 0.5, 0.5, 0.05, 512, 320);
  assert.ok(Math.abs(r1 / r2 - 2) < 1e-6);
  const r3 = P.radiusMask(Z.placeGeom({ zoom: 1, rot: 37 }, 1280, 800, 1600, 1000), 0.5, 0.5, 0.05, 512, 320);
  assert.ok(Math.abs(r3 - r1) < 1e-6);   // Drehung aendert die Groesse nicht
});

test('Stempel: Malen, Haerte, Radieren', () => {
  const w = 64, h = 64, m = new Uint8Array(w * h);
  const rc = P.stamp(m, w, h, 32, 32, 10, 1, false);
  assert.ok(rc[2] > rc[0] && m[32 * w + 32] === 255 && m[0] === 0);
  const soft = new Uint8Array(w * h); P.stamp(soft, w, h, 32, 32, 10, 0, false);
  assert.ok(soft[32 * w + 32] > 230 && soft[32 * w + 41] < 255 && soft[32 * w + 41] > 0, 'weicher Rand');
  P.stamp(m, w, h, 32, 32, 5, 1, true);
  assert.strictEqual(m[32 * w + 32], 0);
  assert.ok(m[32 * w + 40] === 255, 'ausserhalb des Radierers bleibt es');
});

test('Strich deckt den Weg lueckenlos', () => {
  const w = 128, h = 32, m = new Uint8Array(w * h), r = 4;
  P.strokeTo([10, 16], [110, 16], r, (x, y) => P.stamp(m, w, h, x, y, r, 1, false));
  for (let x = 10; x <= 110; x++) assert.strictEqual(m[16 * w + x], 255, 'x=' + x);
  assert.ok(P.coverage(m) > 0.1);
});

const S0 = () => ({ adj: { exp: 0.2 }, style: { mode: 'halftone', mask: { src: 'subject' }, ht: { dot: 1 } }, col: { mode: 'luma' }, fx: [{ uid: 5, id: 'glow', on: true, p: {}, mask: { src: 'subject' }, open: true }] });
const newL = () => ({ uid: 9, name: 'Ebene', role: 'top', place: 'asis', look: null, shape: null, follow: false, opacity: 0.5, blend: 'multiply' });

test('Trennen: Motiv-Objekt ist eigener Look mit Kopie des Projekt-Looks, folgt dem Rahmen, Form = Motiv', () => {
  const S = S0(), L = P.splitLayer(newL(), S);
  assert.strictEqual(L.name, 'Motiv'); assert.strictEqual(L.place, 'own'); assert.strictEqual(L.role, 'top'); assert.strictEqual(L.follow, true);
  assert.strictEqual(L.opacity, 1); assert.strictEqual(L.blend, 'normal');
  assert.deepStrictEqual(L.shape, { zone: 'subject', inv: false, soft: 0, str: 1 });
  assert.strictEqual(L.look.style.mode, 'halftone'); assert.strictEqual(L.look.adj.exp, 0.2);
  assert.ok(!('mask' in L.look.style) && !('mask' in L.look.fx[0]), 'Masken der Quelle gehoeren nicht in den Look');
  L.look.style.mode = 'ascii'; assert.strictEqual(S.style.mode, 'halftone', 'Kopie, keine Verknuepfung');
});

test('Anderer Stil: Form = Kopie der Zone, folgt dem Rahmen', () => {
  const S = S0(), data = new Uint8Array(16 * 10); data.fill(255, 0, 20);
  const L = P.zoneLayer(newL(), S, data, 16, 10, 'Stil: Gemalt 1');
  assert.strictEqual(L.place, 'own'); assert.strictEqual(L.follow, true); assert.strictEqual(L.shape.zone, 'shape:9');
  const m = O.masks.get('shape:9'); assert.strictEqual(m.w, 16); assert.strictEqual(m.data[0], 255);
  data[0] = 0; assert.strictEqual(O.masks.get('shape:9').data[0], 255, 'eigene Kopie');
  O.masks.del('shape:9');
});

test('Stil-Schnellwahl setzt nur die Stilart des Objekts', () => {
  const S = S0(), L = P.splitLayer(newL(), S);
  P.setLayerMode(L, S, 'ascii');
  assert.strictEqual(L.look.style.mode, 'ascii'); assert.strictEqual(S.style.mode, 'halftone'); assert.strictEqual(L.look.style.ht.dot, 1);
});

test('Look aus Bibliothek: Masken fliegen raus, Effekte bekommen Parameter', () => {
  const S = S0(), L = P.splitLayer(newL(), S);
  const def = { adj: { exp: 0 }, style: { mode: 'raster', ht: { dot: 1 } }, col: { mode: 'luma' } };
  P.setLayerLook(L, { adj: { exp: -0.1 }, style: { mode: 'mosaic', mask: { src: 'subject' } }, col: { mode: 'duo' }, fx: [{ uid: 1, id: 'grain', on: true, p: { amt: 0.3 }, mask: { src: 'subject' } }] }, def, () => ({ amt: 0.1, size: 1 }));
  assert.strictEqual(L.look.style.mode, 'mosaic'); assert.ok(!L.look.style.mask && !L.look.fx[0].mask);
  assert.strictEqual(L.look.fx[0].p.amt, 0.3); assert.strictEqual(L.look.fx[0].p.size, 1);
});

test('Feldquelle Zone: normalisieren, Bereich, Panel-Schalter', () => {
  assert.ok(F.KIND_ID.zone != null && F.KINDS.some(k => k[0] === 'zone'));
  const m = F.normalize({ field: 'zone', zone: 'z3', lo: 0.4, hi: 1.6, soft: 8 }, { min: 0.2, max: 2 });
  assert.strictEqual(m.field, 'zone'); assert.strictEqual(m.zone, 'z3'); assert.strictEqual(m.soft, 8);
  assert.ok(F.isField(m));
  assert.strictEqual(F.normalize({ field: 'zone' }, { min: 0, max: 1 }).zone, '');
  assert.ok(!('zone' in F.normalize({ field: 'edge' }, { min: 0, max: 1 })), 'andere Quellen bekommen kein Zonenfeld');
  const e = F.ends({ lo: 0.4, hi: 1.6, amt: 1 }); assert.deepStrictEqual(e, [0.4, 1.6]);
});

test('Feld Zone haengt sich an Stil-Punktgroesse und Effekt-Staerke', () => {
  const R = { style: { mode: 'halftone' }, fx: [{ uid: 3, id: 'glow', p: {} }] };
  assert.ok(F.attach(R, 'style.ht.dot', { field: 'zone', zone: 'z1', lo: 0.4, hi: 1.6 }, { min: 0.2, max: 2 }, 1));
  assert.strictEqual(R.style.fld['ht.dot'].zone, 'z1');
  assert.ok(F.attach(R, 'fx#3.amt', { field: 'zone', zone: 'z2', lo: 0, hi: 1 }, { min: 0, max: 2 }, 1));
  assert.strictEqual(R.fx[0].fld.amt.zone, 'z2');
});
