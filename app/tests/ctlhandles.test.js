'use strict';
/* Stufe 13 F2: Griffe im Bild, reine Geometrie und Adapter. Aufruf: node --test tests/ctlhandles.test.js */
const test = require('node:test');
const assert = require('node:assert');
const CH = require('../ctlhandles.js');
const G = CH.geo, A = CH.adapters;
const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= (e == null ? 1e-6 : e), (m || '') + ' ' + a + ' vs ' + b);
const g0 = { cx: 400, cy: 300, w: 200, h: 100, rot: 0 };

test('norm: (-180, 180]', () => { near(G.norm(190), -170); near(G.norm(-190), 170); near(G.norm(180), 180); near(G.norm(-180), 180); near(G.norm(360), 0); near(G.norm(725), 5); });
test('toFrame/toLocal: Rundreise, Uhrzeigersinn positiv', () => {
  const g = { cx: 10, cy: 20, w: 50, h: 30, rot: 33 }, p = G.toFrame(g, 7, -4), l = G.toLocal(g, p); near(l[0], 7); near(l[1], -4);
  const q = G.toFrame({ cx: 0, cy: 0, rot: 90 }, 1, 0); near(q[0], 0); near(q[1], 1, 1e-9, 'x-Achse zeigt nach unten bei +90');
});
test('corners: ohne Drehung', () => { const c = G.corners(g0); assert.deepStrictEqual(c[0].map(Math.round), [300, 250]); assert.deepStrictEqual(c[2].map(Math.round), [500, 350]); });
test('Verschieben', () => { const p = G.moveBy(g0, [12, -7]); assert.deepStrictEqual(p, { cx: 412, cy: 293 }); });
test('Ecke ziehen, proportional: Gegenecke bleibt stehen', () => {
  const r = G.scaleCorner(g0, 'se', [700, 450], { prop: true }); // Gegenecke (300,250) bleibt, Ziel liegt auf der Diagonale bei Faktor 2
  near(r.w, 400); near(r.h, 200); const nw = G.corners(Object.assign({ rot: 0 }, r))[0]; near(nw[0], 300); near(nw[1], 250);
});
test('Ecke ziehen, frei: Breite und Hoehe getrennt', () => {
  const r = G.scaleCorner(g0, 'se', [560, 330], { prop: false }); near(r.w, 260); near(r.h, 80); near(r.cx, 430); near(r.cy, 290);
});
test('Ecke ziehen mit Alt: Mitte bleibt', () => {
  const r = G.scaleCorner(g0, 'se', [600, 400], { center: true, prop: false }); near(r.cx, 400); near(r.cy, 300); near(r.w, 400); near(r.h, 200);
});
test('Ecke ziehen am gedrehten Rahmen: Gegenecke bleibt im Bild stehen', () => {
  const g = { cx: 400, cy: 300, w: 200, h: 100, rot: 30 }, opp0 = G.corners(g)[0], tgt = G.toFrame(g, 150, 80);
  const r = G.scaleCorner(g, 'se', tgt, { prop: false }), opp1 = G.corners(Object.assign({ rot: 30 }, r))[0];
  near(opp1[0], opp0[0], 1e-6); near(opp1[1], opp0[1], 1e-6); near(r.w, 250); near(r.h, 130);
});
test('Mindestgroesse', () => { const r = G.scaleCorner(g0, 'se', [100, 100], { prop: false, min: 12 }); assert.ok(r.w >= 12 && r.h >= 12); const q = G.scaleCorner(g0, 'se', [100, 100], { prop: true, min: 12 }); assert.ok(Math.min(q.w, q.h) >= 12 - 1e-9); });
test('Drehen: Zeigerwinkel, Raster 15 Grad', () => {
  const a0 = G.angleOf(g0, [400, 200]);   // oben
  near(a0, -90); const a1 = G.angleOf(g0, [500, 300]);   // rechts = 90 Grad im Uhrzeigersinn weiter
  near(G.rotateTo(0, a0, a1, 0), 90);
  near(G.rotateTo(0, a0, a0 + 22, 0), 22); near(G.rotateTo(0, a0, a0 + 22, 15), 15); near(G.rotateTo(0, a0, a0 + 23, 15), 30);
  near(G.rotateTo(170, 0, 30, 0), -160);
});
test('Einrasten', () => {
  const tg = G.targetsFor(1600, 1000), box = G.bbox({ cx: 803, cy: 505, w: 200, h: 100, rot: 0 }), s = G.snapMove(box, tg, 6);
  near(s.dx, -3); near(s.dy, -5); assert.strictEqual(s.gx, 800); assert.strictEqual(s.gy, 500);
  const n = G.snapMove(G.bbox({ cx: 650, cy: 400, w: 200, h: 100, rot: 0 }), tg, 6); assert.strictEqual(n.gx, null); near(n.dx, 0);
});
test('Tastenaktionen', () => {
  assert.deepStrictEqual(G.keyAction('ArrowLeft', {}), { kind: 'move', d: [-1, 0] });
  assert.deepStrictEqual(G.keyAction('ArrowDown', { shift: true }), { kind: 'move', d: [0, 10] });
  assert.deepStrictEqual(G.keyAction(']', {}), { kind: 'rot', d: 1 }); assert.deepStrictEqual(G.keyAction('[', { shift: true }), { kind: 'rot', d: -15 });
  assert.deepStrictEqual(G.keyAction('ArrowRight', { alt: true }), { kind: 'rot', d: 1 });
  near(G.keyAction('+', {}).f, 1.05); near(G.keyAction('-', {}).f, 1 / 1.05); assert.strictEqual(G.keyAction('x', {}), null);
  assert.deepStrictEqual(G.applyAction(g0, { kind: 'move', d: [10, 0] }), { cx: 410, cy: 300 });
  near(G.applyAction({ rot: 179 }, { kind: 'rot', d: 3 }).rot, -178);
  const s = G.applyAction(g0, { kind: 'scale', f: 1.05 }); near(s.w, 210); near(s.h, 105);
});
test('allow: caps sperren Teile', () => {
  const p = { cx: 1, cy: 2, w: 3, h: 4, rot: 5 };
  assert.deepStrictEqual(G.allow({ caps: { move: false } }, p), { w: 3, h: 4, rot: 5 });
  assert.deepStrictEqual(G.allow({ caps: { rotate: false, scale: false } }, p), { cx: 1, cy: 2 });
  assert.deepStrictEqual(G.allow({}, p), p);
});
test('Adapter Text: Rahmen, Verschieben, Skalieren aendert size, Drehen', () => {
  const ctx = { W: 1600, H: 1000, box: b => ({ w: b.size * 1000 * 4, h: b.size * 1000 * 1.2 }) };
  const b = { x: 0.5, y: 0.5, size: 0.1, rot: 0, text: 'Hallo' }, g = A.text.get(b, ctx);
  near(g.cx, 800); near(g.cy, 500); near(g.w, 400); near(g.h, 120); assert.strictEqual(g.caps.scale, 'uniform');
  A.text.set(b, { cx: 900, cy: 450 }, ctx); near(b.x, 900 / 1600); near(b.y, 0.45);
  A.text.set(b, { w: 800 }, ctx); near(b.size, 0.2); A.text.set(b, { rot: 20 }, ctx); near(b.rot, 20);
  const g2 = A.text.get(b, ctx); near(g2.rot, 20);
});
test('Adapter Text: versetzte Kastenmitte dreht mit', () => {
  const ctx = { W: 1000, H: 1000, box: () => ({ w: 100, h: 50, ox: 20, oy: 0 }) }, b = { x: 0.5, y: 0.5, size: 0.1, rot: 90 };
  const g = A.text.get(b, ctx); near(g.cx, 500); near(g.cy, 520);   // 20 nach rechts, um 90 Grad (Uhrzeigersinn) gedreht = 20 nach unten
  A.text.set(b, { cx: 600, cy: 620 }, ctx); near(b.x, 0.6); near(b.y, 0.6);
});
test('Adapter Ebene: layerGeom-Rahmen, Winkel gegen den Uhrzeigersinn umgerechnet, Sperre', () => {
  const W = 1600, H = 1000, L = { x: 0.1, y: 0.2, scale: 0.5, rot: 30, follow: true };
  const geom = l => ({ cx: W / 2 + l.x * H, cy: H / 2 - l.y * H, w: l.scale * 1.6 * H, h: l.scale * H, rot: l.rot }), ctx = { W, H, geom };
  const g = A.layer.get(L, ctx); near(g.cx, 900); near(g.cy, 300); near(g.rot, -30);
  A.layer.set(L, { cx: 1000, cy: 400, w: g.w * 2, rot: 45 }, ctx); near(L.x, 0.2); near(L.y, 0.1); near(L.scale, 1); near(L.rot, -45); assert.strictEqual(L.follow, false);
  assert.strictEqual(A.layer.get({ locked: true, x: 0, y: 0, scale: 1, rot: 0 }, ctx).caps.move, false);
});
test('Adapter Zone (Form): Anteile, begrenzt, Winkel mit Rahmendrehung', () => {
  const ctx = { W: 1000, H: 500 }, z = { x: 0.5, y: 0.5, w: 0.4, h: 0.4, rot: 10 }, g = A.zoneShape.get(z, ctx);
  near(g.cx, 500); near(g.w, 400); near(g.h, 200); near(g.rot, 10); assert.strictEqual(g.keepAspect, false);
  A.zoneShape.set(z, { w: 600, h: 100, cx: 250, rot: -30 }, ctx); near(z.w, 0.6); near(z.h, 0.2); near(z.x, 0.25); near(z.rot, -30);
  A.zoneShape.set(z, { w: 1 }, ctx); near(z.w, 0.02);
  const c2 = { W: 1000, H: 500, rotOffset: 15 }; near(A.zoneShape.get(z, c2).rot, -15); A.zoneShape.set(z, { rot: 0 }, c2); near(z.rot, -15);
  near(A.zoneShape.get({ x: 0, y: 0, w: 1, h: 1, rot: 20 }, { W: 1, H: 1, mirror: true }).rot, -20);
});
test('Adapter Zone (Verlauf radial) und Kraft', () => {
  const ctx = { W: 1600, H: 1000 }, z = { cx: 0.5, cy: 0.5, r0: 0.1, r1: 0.4 }, g = A.zoneRadial.get(z, ctx);
  near(g.w, 800); assert.strictEqual(g.caps.rotate, false); A.zoneRadial.set(z, { w: 400 }, ctx); near(z.r1, 0.2); near(z.r0, 0.05);
  const f = { type: 'wind', x: 0.25, y: 0.75, size: 0.45, dx: 0, dy: 1 }, fg = A.force.get(f, ctx);
  near(fg.cx, 400); near(fg.cy, 750); near(fg.w, 2 * (0.05 + 0.6 * 0.45) * 1000); near(fg.rot, 90); assert.strictEqual(fg.caps.rotate, true);
  A.force.set(f, { rot: 0, w: 2 * (0.05 + 0.6 * 0.2) * 1000 }, ctx); near(f.dx, 1); near(f.dy, 0); near(f.size, 0.2);
  assert.strictEqual(A.force.get({ type: 'vortex', x: 0, y: 0, size: 0.4 }, ctx).caps.rotate, false);
});
test('compose: get/set ueber Art', () => {
  const b = { x: 0.5, y: 0.5, size: 0.1, rot: 0 }, hc = CH.compose({ W: 1000, H: 1000, box: () => ({ w: 100, h: 50 }) }), t = { kind: 'text', ref: b };
  near(hc.get(t).cx, 500); hc.set(t, { cx: 100 }); near(b.x, 0.1); assert.strictEqual(hc.get({ kind: 'nix', ref: b }), null);
});
