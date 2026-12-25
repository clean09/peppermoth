'use strict';
const test = require('node:test');
const assert = require('node:assert');
const S = require('../stage.js');
const near = (a, b, e) => assert.ok(Math.abs(a - b) <= (e || 1e-6), a + ' != ' + b);

test('Treffer und Umrechnung bei Drehung', () => {
  const g = { cx: 200, cy: 100, w: 100, h: 40, rot: 90 };
  // um 90 Grad gedreht: die lange Seite zeigt nach oben/unten
  assert.ok(S.inside(g, [200, 140]));
  assert.ok(!S.inside(g, [240, 100]));
  assert.ok(S.inside(g, [200, 100 - 49]));
  const p = S.toFrame(g, 50, 0); near(p[0], 200); near(p[1], 50);   // lokale +x-Achse zeigt bei +90 Grad nach oben (y nach unten)
  const l = S.toLocal(g, p); near(l[0], 50); near(l[1], 0);
  const uv = S.uvAt({ cx: 0, cy: 0, w: 10, h: 10, rot: 0 }, [-5, -5]); near(uv[0], 0); near(uv[1], 0);
  const uf = S.uvAt({ cx: 0, cy: 0, w: 10, h: 10, rot: 0 }, [-5, -5], true, false); near(uf[0], 1);
});

test('Griffe: Position und Treffer bei Drehung', () => {
  const g = { cx: 100, cy: 100, w: 80, h: 40, rot: 30 };
  S.corners(g).forEach((c, i) => { const n = ['nw', 'ne', 'se', 'sw'][i], p = S.handlePos(g, n); near(p[0], c[0]); near(p[1], c[1]); assert.strictEqual(S.handleAt(g, [c[0] + 2, c[1] - 1], 6), n); });
  const r = S.handlePos(g, 'rot', 26); assert.strictEqual(S.handleAt(g, r, 6, 26), 'rot');
  assert.strictEqual(S.handleAt(g, [100, 100], 6), null);
  const b = S.bbox({ cx: 0, cy: 0, w: 100, h: 0, rot: 90 }); near(b.t, -50); near(b.b, 50); near(b.l, 0, 1e-9);
});

test('Einrasten an Buehnenmitte, Kante und anderen Objekten; ausserhalb der Schwelle nichts', () => {
  const tg = S.snapTargets(1000, 600, [{ l: 700, r: 800, t: 100, b: 200 }]);
  let r = S.snapMove({ l: 440, r: 556, t: 10, b: 90 }, tg, 6);   // Mitte x = 498 -> 500
  near(r.dx, 2); assert.strictEqual(r.gx, 500); assert.strictEqual(r.gy, null); near(r.dy, 0);
  r = S.snapMove({ l: 3, r: 60, t: 100, b: 150 }, tg, 6); near(r.dx, -3); assert.strictEqual(r.gx, 0); near(r.dy, 0); assert.strictEqual(r.gy, 100);   // Oberkante an Objekt-Oberkante
  r = S.snapMove({ l: 20, r: 80, t: 20, b: 80 }, tg, 6); assert.strictEqual(r.gx, null); assert.strictEqual(r.gy, null); near(r.dx, 0);
  r = S.snapMove({ l: 695, r: 760, t: 400, b: 450 }, tg, 6); near(r.dx, 5); assert.strictEqual(r.gx, 700);   // Kante an Objekt-Kante
  const sp = S.snapPoint([498, 303], tg, 6); assert.deepStrictEqual(sp.p, [500, 300]);
});

test('Ecke skalieren: Gegenecke bleibt stehen, auch bei Drehung; Seitenverhaeltnis oder frei', () => {
  for (const rot of [0, 30, -75]) {
    const g = { cx: 300, cy: 200, w: 120, h: 60, rot }, fixed = S.corners(g)[0];   // Gegenecke von se ist nw
    const p = S.toFrame(g, 120, 60);                                                   // se so ziehen, dass die Diagonale 1,5-fach wird (Gegenecke fest)
    const u = S.scaleCorner(g, 'se', p, false); near(u.f, 1.5, 1e-9); near(u.w, 180, 1e-9); near(u.h, 90, 1e-9);
    const n = { cx: u.cx, cy: u.cy, w: u.w, h: u.h, rot }, nw = S.corners(n)[0]; near(nw[0], fixed[0], 1e-6); near(nw[1], fixed[1], 1e-6);
    const fr = S.scaleCorner(g, 'se', S.toFrame(g, 60 + 40, 30 - 10), true); near(fr.w, 160, 1e-9); near(fr.h, 50, 1e-9);
    const fn = S.corners({ cx: fr.cx, cy: fr.cy, w: fr.w, h: fr.h, rot })[0]; near(fn[0], fixed[0], 1e-6); near(fn[1], fixed[1], 1e-6);
  }
  const small = S.scaleCorner({ cx: 0, cy: 0, w: 100, h: 50, rot: 0 }, 'se', [-500, -500], false); assert.ok(small.w >= S.MIN - 1e-9 && small.h > 0);
});

test('Drehen mit 15-Grad-Schritten und Einrasten bei 90', () => {
  const g = { cx: 0, cy: 0, w: 10, h: 10, rot: 0 }, a0 = S.angleOf(g, [10, 0]), a1 = S.angleOf(g, [0, -10]);   // Zeiger von rechts nach oben = +90
  near(S.rotateTo(0, a0, a1, 0, 0), 90, 1e-6);
  near(S.rotateTo(0, a0, a0 + 20 * Math.PI / 180, 15), 15, 1e-9);
  near(S.rotateTo(0, a0, a0 + 91 * Math.PI / 180, 0, 1.5), 90, 1e-9);
  near(S.rotateTo(0, a0, a0 + 100 * Math.PI / 180, 0, 1.5), 100, 1e-6);
  near(S.rotateTo(170, a0, a0 + 20 * Math.PI / 180, 0, 0), -170, 1e-6);   // Umbruch
});

test('Umsortieren: Zeile 0 = oben, Tastaturschritt, Zeile beim Ziehen', () => {
  const ls = [{ uid: 1 }, { uid: 2 }, { uid: 3 }];   // 3 ist oben
  assert.deepStrictEqual(S.moveLayer(ls, 3, 2).map(l => l.uid), [3, 1, 2]);   // oberstes ganz nach unten (unter 1... Reihenfolge von oben: 2,1,3)
  assert.deepStrictEqual(S.moveLayer(ls, 1, 0).map(l => l.uid), [2, 3, 1]);   // 1 ganz nach oben
  assert.deepStrictEqual(S.stepLayer(ls, 2, 1).map(l => l.uid), [1, 3, 2]);   // 2 eine Stufe nach oben
  assert.deepStrictEqual(S.stepLayer(ls, 3, 1).map(l => l.uid), [1, 2, 3]);   // schon oben: unveraendert
  assert.deepStrictEqual(S.stepLayer(ls, 1, -1).map(l => l.uid), [1, 2, 3]);  // schon unten
  assert.deepStrictEqual(ls.map(l => l.uid), [1, 2, 3]);                      // Eingabe unveraendert
  assert.strictEqual(S.dropRow([10, 30, 50], 40, 0), 1);
  assert.strictEqual(S.dropRow([10, 30, 50], 5, 2), 0);
  assert.strictEqual(S.dropRow([10, 30, 50], 100, 0), 2);
});

test('Hineinwerfen: laengste Seite 40 Prozent, Mitte an der Loslass-Stelle', () => {
  const p = S.dropPlacement([640, 360], 1280, 720, 4000, 3000, 1, 0.4);
  // contain im 1280x720: Hoehe = 720*scale*... Bild 4:3 -> Breite 960*scale/... Hoehe = 0.4*720 = 288
  const A = 1280 / 720, la = 4 / 3, sz = la > A ? [A, A / la] : [la, 1], h = sz[1] * p.scale * 720, w = sz[0] * p.scale * 720;
  near(Math.max(w / 1280, h / 720), 0.4, 1e-9); near(p.x, 0); near(p.y, 0);
  const q = S.dropPlacement([1280, 0], 1280, 720, 1000, 1000, 1); near(q.x, 640 / 720); near(q.y, 360 / 720);
  const o = S.dropPlacement([9999, -5], 1280, 720, 1000, 1000, 1); near(o.x, 640 / 720);   // Mitte bleibt auf der Buehne
});

test('Rahmen der Quelle aus Eckpunkten (Loesen vom Bild)', () => {
  const g = S.fromCorners([200, 100], [300, 100], [200, 150]); near(g.cx, 200); near(g.w, 200); near(g.h, 100); near(g.rot, 0);
  const a = 30 * Math.PI / 180, r = [200 + 100 * Math.cos(a), 100 - 100 * Math.sin(a)], b = [200 + 50 * Math.sin(a), 100 + 50 * Math.cos(a)];
  const h = S.fromCorners([200, 100], r, b); near(h.rot, 30, 1e-6); near(h.w, 200, 1e-6); near(h.h, 100, 1e-6);
  const f = S.fromCorners([200, 100], [100, 100], [200, 150], true, false); near(f.w, 200); near(f.rot, 0, 1e-6);
});

test('Treffer im Alphabild und in der Form', () => {
  const m = { w: 2, h: 2, data: new Uint8Array([255, 0, 0, 255]) };
  assert.ok(S.alphaHit(m, 0.1, 0.1)); assert.ok(!S.alphaHit(m, 0.9, 0.1)); assert.ok(S.alphaHit(null, 0.5, 0.5));
  assert.ok(S.shapeHit(m, { inv: false, str: 1 }, 0.1, 0.1)); assert.ok(!S.shapeHit(m, { inv: false, str: 1 }, 0.9, 0.1));
  assert.ok(S.shapeHit(m, { inv: true, str: 1 }, 0.9, 0.1)); assert.ok(!S.shapeHit(m, { inv: false, str: 0.4 }, 0.1, 0.1));
});

test('Schritte als Daten: nur echte Aenderungen sind ein Schritt', () => {
  const L = { x: 0, y: 0, scale: 0.5, rot: 0, stretch: 1, fit: 'contain', flipX: false, flipY: false, follow: false };
  const a = S.snapLayer(L); assert.deepStrictEqual(S.changedKeys(a, S.snapLayer(L)), []);
  L.x = 0.1; L.rot = 15; assert.deepStrictEqual(S.changedKeys(a, S.snapLayer(L)), ['x', 'rot']);
  const b = S.snapLayer(L); L.x = 0.1; assert.deepStrictEqual(S.changedKeys(b, S.snapLayer(L)), []);
  assert.strictEqual(S.PLACE_NEXT.with, 'own'); assert.strictEqual(S.PLACE_NEXT.own, 'asis'); assert.strictEqual(S.PLACE_NEXT.asis, 'with');
});

test('E2: sichtbarer Bereich einer Form: Begrenzungsrechteck, Rahmen und Skalieren/Drehen um die Formmitte', () => {
  const w = 20, h = 10, data = new Uint8Array(w * h);
  for (let y = 2; y < 8; y++) for (let x = 12; x < 18; x++) data[y * w + x] = 255;   // Quadrat rechts im Bild
  const m = { data, w, h }, box = S.maskBox(m, { zone: 'x', inv: false, soft: 0, str: 1 });
  near(box.u0, 0.6); near(box.u1, 0.9); near(box.v0, 0.2); near(box.v1, 0.8);
  assert.strictEqual(S.maskBox(m, { zone: 'x', inv: true, soft: 0, str: 1 }), null);          // umgekehrt: ganze Flaeche
  assert.strictEqual(S.maskBox({ data: new Uint8Array(w * h), w, h }, { zone: 'x', str: 1 }), null);   // leer
  assert.strictEqual(S.maskBox(m, { zone: 'x', inv: false, str: 0.3 }), null);                   // zu schwach: nie sichtbar >= 0,5 -> ganze Flaeche
  const g = { cx: 500, cy: 300, w: 200, h: 100, rot: 0 }, v = S.visGeom(g, box, false, false);
  near(v.w, 60); near(v.h, 60); near(v.cx, 500 + (0.75 - 0.5) * 200); near(v.cy, 300);
  const vf = S.visGeom(g, box, true, false); near(vf.cx, 500 - 50);                              // gespiegelt
  // mit Drehung: Mitte des sichtbaren Bereichs liegt im gedrehten Rahmen
  const gr = Object.assign({}, g, { rot: 90 }), vr = S.visGeom(gr, box); const e = S.toFrame(gr, 50, 0); near(vr.cx, e[0]); near(vr.cy, e[1]);
  // Skalieren der sichtbaren Ecke: ganze Bildmitte bleibt mit dem Bereich verbunden
  const r = S.scaleCorner(v, 'se', S.toFrame(v, v.w, v.h)), fc = S.fullCenter(Object.assign({}, v, { cx: r.cx, cy: r.cy }), r.w / v.w, r.h / v.h);
  near(r.f, 1.5); near(fc[0], r.cx - v.off[0] * 1.5); near(fc[1], r.cy);
  // Drehen auf der Stelle: Bereichsmitte bleibt, Bildmitte wandert um sie (Versatz 50 nach links lokal = 50 nach unten bei 90 Grad)
  const c1 = S.fullCenter(Object.assign({}, v, { rot: 90 }), 1, 1); near(c1[0], v.cx); near(c1[1], v.cy + 50);
});

test('E2: Griff ausserhalb der Buehne wird eingeklemmt (lokale Verschiebung), innen unveraendert', () => {
  const g = { cx: 900, cy: 500, w: 400, h: 400, rot: 0 };
  const inner = S.clampHandle(g, [500, 300], 1280, 800, 12); assert.deepStrictEqual(inner, [0, 0]);
  const d = S.clampHandle(g, [1300, 700], 1280, 800, 12); near(d[0], -32); near(d[1], 0);
  const d2 = S.clampHandle({ cx: 0, cy: 0, w: 10, h: 10, rot: 90 }, [1300, 400], 1280, 800, 12);   // gedrehter Rahmen: Verschiebung in lokalen Achsen
  near(d2[0], 0, 1e-9); near(d2[1], -32, 1e-9);
});
