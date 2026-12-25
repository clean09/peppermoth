'use strict';
/* DotLab Stufe 12 E - Ornament als Zone (R12) und Schrift als Textur (R13): reine Funktionen aus ornzone.js.
   Aufruf: node --test tests/e12-ornzone.test.js */
const test = require('node:test');
const assert = require('node:assert');
const O = require('../ornzone.js');
const Z = require('../zones.js');

test('maskSize: lange Seite hoechstens 512, Seitenverhaeltnis bleibt', () => {
  assert.deepStrictEqual(O.maskSize(1024, 512), { w: 512, h: 256 }); assert.deepStrictEqual(O.maskSize(300, 200), { w: 300, h: 200 });
  const m = O.maskSize(1067, 1600); assert.ok(m.h === 512 && Math.abs(m.w / m.h - 1067 / 1600) < 0.01);
});
test('dilate: Radius 3 macht aus einem Punkt eine Scheibe', () => {
  const w = 21, h = 21, s = new Uint8Array(w * h); s[10 * w + 10] = 255;
  const d = O.dilate(s, w, h, 3); assert.strictEqual(d[10 * w + 13], 255); assert.strictEqual(d[10 * w + 14], 0); assert.strictEqual(d[13 * w + 10], 255); assert.strictEqual(d[13 * w + 13], 0);
  assert.deepStrictEqual(Array.from(O.dilate(s, w, h, 0)), Array.from(s));
});
test('lineMask: duenne Linie bleibt beim Verkleinern erhalten und wird dicker', () => {
  const aw = 1600, ah = 1000, a = new Uint8Array(aw * ah); for (let x = 100; x < 1500; x++) a[500 * aw + x] = 255;
  const mw = 512, mh = 320, thin = O.lineMask(a, aw, ah, null, null, mw, mh, 1), wide = O.lineMask(a, aw, ah, null, null, mw, mh, 8);
  assert.ok(O.coverage(thin) > 0 && O.coverage(wide) > O.coverage(thin) * 3, O.coverage(thin) + ' / ' + O.coverage(wide));
  assert.ok(wide[160 * mw + 256] > 200, 'Linie in der Mitte'); assert.strictEqual(wide[20 * mw + 256], 0, 'weit weg leer');
});
test('lineMask folgt der Rahmen-Platzierung (Zoom 2, Spiegelung)', () => {
  const aw = 400, ah = 400, a = new Uint8Array(aw * ah);
  for (let y = 190; y < 210; y++) for (let x = 190; x < 210; x++) a[y * aw + x] = 255;
  const g = Z.placeGeom({ zoom: 2, fit: 'cover' }, 400, 400, 400, 400), m = O.lineMask(a, aw, ah, g, Z.imgToOut, 100, 100, 0);
  assert.ok(m[50 * 100 + 50] > 200, 'Mitte bleibt');
  const lft = new Uint8Array(aw * ah); for (let y = 0; y < ah; y++) for (let x = 0; x < 40; x++) lft[y * aw + x] = 255;
  const fl = Z.placeGeom({ zoom: 1, fit: 'cover', flipX: true }, 400, 400, 400, 400), mf = O.lineMask(lft, aw, ah, fl, Z.imgToOut, 100, 100, 0);
  assert.ok(mf[50 * 100 + 98] > 200 && mf[50 * 100 + 2] < 10, 'gespiegelt: Streifen liegt im Bild rechts');
});
test('R13: Textur-Zustand und Rueckweg', () => {
  const t = { on: true, text: 'WORT', size: 0.2, alpha: 0.5, rot: 3, spacing: 0 };
  const p = O.texturePatch(t, 'z1'); assert.strictEqual(p.fill, true); assert.ok(p.size <= 0.06); assert.strictEqual(p.alpha, 1); assert.deepStrictEqual(p.mask, { src: 'z1', inv: false, soft: 0 });
  const t2 = Object.assign({}, t); O.applyPatch(t2, p); assert.strictEqual(t2.fill, true);
  const off = O.textureOff(t2); O.applyPatch(t2, off);
  assert.strictEqual(t2.fill, false); assert.strictEqual(t2.size, 0.2); assert.strictEqual(t2.alpha, 0.5); assert.strictEqual(t2.rot, 3); assert.ok(!('mask' in t2) && !('texFrom' in t2));
  const p2 = O.texturePatch(Object.assign({}, t2, { fill: true, texFrom: { size: 0.3, alpha: 1, rot: 0, spacing: 0, mask: null } }), '');
  assert.strictEqual(p2.texFrom.size, 0.3); assert.strictEqual(p2.mask, null);
});
test('R13: Ziele', () => {
  assert.deepStrictEqual(O.targets([{ id: 'z1', name: 'Ornament' }], false).map(x => x.id), ['', 'z1']);
  assert.deepStrictEqual(O.targets([], true).map(x => x.id), ['', 'subject']);
});
