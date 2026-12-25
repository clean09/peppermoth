'use strict';
/* Stufe 11 F, Baustein 1: Wellenlinien-Erzeuger "ruecken" und "guilloche" (wellen.js) */
const test = require('node:test');
const assert = require('node:assert');
const LG = require('../linegen.js');
require('../wellen.js');

const W = 128, H = 96;
const json = v => JSON.stringify(v);
function blobLum(w, h) {
  const l = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = x / w, v = y / h; l[y * w + x] = 0.15 + 0.7 * Math.exp(-((u - 0.45) ** 2 + (v - 0.55) ** 2) * 18); }
  return l;
}
const lum = blobLum(W, H), flat = new Float32Array(W * H).fill(0.4);
const input = { w: W, h: H, lum, edge: null, mask: null };
const mask = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) mask[y * W + x] = Math.hypot(x - W * 0.45, y - H * 0.55) < 26 ? 1 : 0;
const IDS = ['ruecken', 'guilloche'];
const pts = L => L.reduce((n, l) => n + l.pts.length, 0);

test('Erzeuger stehen in DotLineGen.list() mit deutschem Namen', () => {
  const l = LG.list();
  assert.ok(l.some(g => g.id === 'ruecken' && g.label === 'Rücken'));
  assert.ok(l.some(g => g.id === 'guilloche' && g.label === 'Guilloche'));
});

test('gleicher Startwert und gleiches Bild: identische Linien; anderer Startwert: andere', () => {
  IDS.forEach(id => {
    const a = LG.run(id, input, { dens: 0.5 }, 5), b = LG.run(id, input, { dens: 0.5 }, 5), c = LG.run(id, input, { dens: 0.5 }, 6);
    assert.ok(a.length > 10, id);
    assert.strictEqual(json(a), json(b), id);
    assert.notStrictEqual(json(a), json(c), id);
  });
});

test('Ausgabeformat: pts [x, y, druck] normiert, w und closed vorhanden, keine NaN', () => {
  IDS.forEach(id => LG.run(id, input, { dens: 0.6 }, 3).forEach(l => {
    assert.ok(l.pts.length >= 2 && l.w > 0 && l.closed === false, id);
    l.pts.forEach(q => { assert.strictEqual(q.length, 3); assert.ok(q[0] >= 0 && q[0] <= 1 && q[1] >= 0 && q[1] <= 1 && q[2] > 0 && q[2] <= 1, id + ' ' + q); });
  }));
});

test('Dichte: mehr Dichte gibt mehr Linien (Rücken: mehr Zeilen, Guilloche: mehr Bänder)', () => {
  IDS.forEach(id => {
    const lo = LG.run(id, input, { dens: 0.05 }, 2), hi = LG.run(id, input, { dens: 0.95 }, 2);
    assert.ok(hi.length > lo.length, id + ' ' + lo.length + ' < ' + hi.length);
  });
  /* Standardwert ohne dens: wie 0.5 */
  IDS.forEach(id => assert.strictEqual(json(LG.run(id, input, {}, 4)), json(LG.run(id, input, { dens: 0.5 }, 4)), id));
});

test('Rücken: Verdeckung. Kein sichtbarer Punkt liegt unter einer weiter vorn (weiter unten) gezeichneten Linie', () => {
  const out = LG.run('ruecken', input, { dens: 0.5 }, 1);
  /* Linien kommen von vorn (unten) nach hinten; je Spalte darf der Punkt einer spaeteren Linie nie unter dem tiefsten (kleinstes y) frueherer liegen */
  const NX = 200, U = new Float32Array(NX + 1).fill(2);
  out.forEach(l => {
    const cols = l.pts.map(q => [Math.round(q[0] * NX), q[1]]);
    cols.forEach(([j, y]) => assert.ok(y <= U[j] + 0.004, 'Punkt verdeckt: Spalte ' + j + ' y ' + y + ' > ' + U[j]));
    cols.forEach(([j, y]) => { if (y < U[j]) U[j] = y; });
  });
  /* Verdeckung wirkt wirklich: ohne sie waeren es genau 40 + dens*52 ganze Linien; mit ihr zerfallen Linien hinter dem Berg in Stuecke */
  assert.ok(out.length > Math.round(40 + 0.5 * 52), 'Linien zerfallen in Stuecke: ' + out.length);
});

test('Rücken: heller Berg lenkt aus, flaches Bild gibt gerade Linien; Maske lässt den Hintergrund flach', () => {
  const fl = LG.run('ruecken', { w: W, h: H, lum: flat, edge: null, mask: null }, { dens: 0.5 }, 1);
  fl.forEach(l => { const ys = l.pts.map(q => q[1]); assert.ok(Math.max(...ys) - Math.min(...ys) < 0.03, 'flach'); });
  const hill = LG.run('ruecken', input, { dens: 0.5 }, 1);
  assert.ok(hill.some(l => { const ys = l.pts.map(q => q[1]); return Math.max(...ys) - Math.min(...ys) > 0.08; }), 'Berg');
  const mk = LG.run('ruecken', { w: W, h: H, lum, edge: null, mask }, { dens: 0.5 }, 1);
  assert.notStrictEqual(json(mk), json(hill), 'Maske veraendert das Ergebnis');
});

test('Guilloche: Bänder laufen über die ganze Breite, Auslenkung wächst mit der Helligkeit, Dicke (Druck) auch', () => {
  const out = LG.run('guilloche', input, { dens: 0.5 }, 2);
  out.forEach(l => { assert.ok(l.pts[0][0] < 0.01 && l.pts[l.pts.length - 1][0] > 0.99); });
  const amp = (l, a, b) => { const ys = l.pts.filter(q => q[0] >= a && q[0] <= b).map(q => q[1]); return Math.max(...ys) - Math.min(...ys); };
  const mid = out[Math.floor(out.length * 0.55)];
  assert.ok(amp(mid, 0.35, 0.55) > amp(mid, 0.0, 0.1), 'hell (Mitte) weiter als dunkel (Rand)');
  const pr = (l, a, b) => { const p = l.pts.filter(q => q[0] >= a && q[0] <= b).map(q => q[2]); return p.reduce((s, v) => s + v, 0) / p.length; };
  assert.ok(pr(mid, 0.35, 0.55) > pr(mid, 0.0, 0.1), 'Druck folgt der Helligkeit');
});

test('Zeit: Erzeugung am 256-px-Eingabebild unter 60 ms (Mittel aus 5)', () => {
  const w = 256, h = 160, l = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) l[y * w + x] = 0.5 + 0.4 * Math.sin(x / 17) * Math.cos(y / 11);
  IDS.forEach(id => {
    LG.run(id, { w, h, lum: l, edge: null, mask: null }, { dens: 1 }, 1);
    const t0 = process.hrtime.bigint(); for (let i = 0; i < 5; i++) LG.run(id, { w, h, lum: l, edge: null, mask: null }, { dens: 1 }, 1 + i);
    const ms = Number(process.hrtime.bigint() - t0) / 5e6; assert.ok(ms < 60, id + ' ' + ms.toFixed(1) + ' ms');
  });
});

test('ungueltige Eingabe: leere Liste, kein Absturz', () => {
  IDS.forEach(id => { assert.deepStrictEqual(LG.run(id, { w: 4, h: 4, lum: new Float32Array(16) }, {}, 1), []); assert.deepStrictEqual(LG.run(id, null, {}, 1), []); });
});
