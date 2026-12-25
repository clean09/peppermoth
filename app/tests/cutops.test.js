'use strict';
/* DotLab Stufe 8 A1 - Tests der Masken-Verfahren (cutops.js) an kuenstlichen Bildern. Aufruf: node --test tests/cutops.test.js
   Zufall nur ueber festen Startwert (mulberry32). */
const test = require('node:test');
const assert = require('node:assert');
const C = require('../cutops.js');

function rng(a) { return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function img(w, h, fn, noise, seed) {
  const px = new Uint8ClampedArray(w * h * 4), r = rng(seed || 7);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = fn(x, y), i = (y * w + x) * 4;
    for (let k = 0; k < 3; k++) px[i + k] = c[k] + (noise ? (r() * 2 - 1) * noise : 0);
    px[i + 3] = 255;
  }
  return px;
}
function disc(w, h, cx, cy, R) { return C.ellipseMask(w, h, cx, cy, R, R); }
function area(m) { let s = 0; for (let i = 0; i < m.length; i++) s += m[i]; return s / 255; }
function iou(a, b) { let i = 0, u = 0; for (let k = 0; k < a.length; k++) { const p = a[k] >= 128, q = b[k] >= 128; if (p && q) i++; if (p || q) u++; } return i / u; }
function boundaryRadii(m, w, cx, cy) { // Pixel mit Teilwert oder Nachbar anders: Abstand der Randpunkte
  const h = m.length / w, out = [];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, a = m[i] >= 128;
    if (a && (m[i - 1] < 128 || m[i + 1] < 128 || m[i - w] < 128 || m[i + w] < 128)) out.push(Math.hypot(x + 0.5 - cx, y + 0.5 - cy));
  }
  return out;
}

test('grow: Kreis r=30 um 20 erweitert bleibt rund (50 +- 1,5), Verkleinern ebenso', () => {
  const w = 160, h = 160, m = disc(w, h, 80, 80, 30);
  const g = C.grow(m, w, h, 20), rr = boundaryRadii(g, w, 80, 80);
  assert.ok(rr.length > 100);
  for (const r of rr) assert.ok(Math.abs(r - 50) <= 1.5, 'Radius ' + r);
  const big = disc(w, h, 80, 80, 50), s = C.grow(big, w, h, -20), rs = boundaryRadii(s, w, 80, 80);
  for (const r of rs) assert.ok(Math.abs(r - 30) <= 1.5, 'Radius ' + r);
  const f = C.grow(m, w, h, 2.5); assert.ok(Math.abs(area(f) - Math.PI * 32.5 * 32.5) / (Math.PI * 32.5 * 32.5) < 0.02);
  assert.deepStrictEqual(C.grow(m, w, h, 0), m);
});

test('grow: Bildrand erodiert beim Verkleinern nicht', () => {
  const w = 40, h = 30, m = new Uint8Array(w * h).fill(255);
  for (let y = 10; y < 20; y++) for (let x = 15; x < 25; x++) m[y * w + x] = 0;
  const s = C.grow(m, w, h, -4);
  for (let x = 0; x < w; x++) { assert.strictEqual(s[x], 255); assert.strictEqual(s[(h - 1) * w + x], 255); }
  for (let y = 0; y < h; y++) { assert.strictEqual(s[y * w], 255); assert.strictEqual(s[y * w + w - 1], 255); }
  assert.strictEqual(C.grow(new Uint8Array(w * h).fill(255), w, h, -5).every(v => v === 255), true);
});

test('smooth/feather: glaetten entfernt Spitzen, feather ist weich und erhaelt Flaeche', () => {
  const w = 100, h = 100, m = disc(w, h, 50, 50, 30);
  for (let y = 10; y < 14; y++) m[y * w + 50] = 255;        // duenne Spitze
  m[50 * w + 5] = 255;                                         // Einzelpunkt
  const s = C.smooth(m, w, h, 3);
  assert.strictEqual(s[50 * w + 5], 0); assert.strictEqual(s[11 * w + 50], 0);
  assert.ok(Math.abs(area(s) - Math.PI * 900) / (Math.PI * 900) < 0.03);
  const f = C.feather(disc(w, h, 50, 50, 30), w, h, 8);
  assert.ok(Math.abs(area(f) - Math.PI * 900) / (Math.PI * 900) < 0.01);
  assert.ok(f[50 * w + 80] > 0 && f[50 * w + 80] < 255);
});

test('byColor: zwei Flaechen + Rauschen +-8 -> >= 99 % richtig; global vs zusammenhaengend', () => {
  const w = 120, h = 60;
  const px = img(w, h, (x) => (x < 60 ? [200, 40, 40] : [40, 60, 200]), 8, 3);
  const m = C.byColor(px, w, h, { x: 20, y: 30 }, 30);
  let ok = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if ((m[y * w + x] >= 128) === (x < 60)) ok++;
  assert.ok(ok / (w * h) >= 0.99, 'richtig ' + ok / (w * h));
  const pr = img(w, h, (x, y) => ((x >= 10 && x < 30 && y >= 10 && y < 30) || (x >= 80 && x < 100 && y >= 30 && y < 50) ? [220, 30, 30] : [60, 60, 60]), 6, 5);
  const g = C.byColor(pr, w, h, { x: 20, y: 20 }, 30), c = C.byColor(pr, w, h, { x: 20, y: 20 }, 30, { contiguous: true });
  assert.ok(g[40 * w + 90] >= 128 && g[20 * w + 20] >= 128);
  assert.ok(c[20 * w + 20] >= 128 && c[40 * w + 90] === 0);
  const two = C.byColor(pr, w, h, [{ rgb: [220, 30, 30] }, { rgb: [60, 60, 60] }], 20);
  assert.ok(two.every(v => v >= 128));
  const soft = C.byColor(img(40, 1, (x) => [x * 6, 100, 100]), 40, 1, { rgb: [0, 100, 100] }, 60, { soft: 0.8 });
  assert.ok(soft.some(v => v > 0 && v < 255));
});

test('byLuma und bySharp: Vorgaben und Unschaerfe', () => {
  const w = 90, h = 10, px = img(w, h, (x) => { const v = x < 30 ? 20 : x < 60 ? 128 : 235; return [v, v, v]; });
  const sh = C.byLuma(px, w, h, 'shadows', 0, 0.02), mi = C.byLuma(px, w, h, 'mids', 0, 0.02), hi = C.byLuma(px, w, h, 'highlights', 0, 0.02);
  assert.deepStrictEqual([sh[5], sh[45], sh[75]], [255, 0, 0]);
  assert.deepStrictEqual([mi[5], mi[45], mi[75]], [0, 255, 0]);
  assert.deepStrictEqual([hi[5], hi[45], hi[75]], [0, 0, 255]);
  const r = rng(11), w2 = 80, h2 = 40, p2 = new Uint8ClampedArray(w2 * h2 * 4);
  for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) { const i = (y * w2 + x) * 4, v = x < 40 ? (r() < 0.5 ? 0 : 255) : 128; p2[i] = p2[i + 1] = p2[i + 2] = v; p2[i + 3] = 255; }
  const s = C.bySharp(p2, w2, h2, 0.15, 0.1);
  assert.strictEqual(s[20 * w2 + 15], 255); assert.strictEqual(s[20 * w2 + 65], 0);
});

test('edgeStamp: Pinsel ragt 15 px ueber eine Farbkante -> nichts jenseits', () => {
  const w = 120, h = 80, px = img(w, h, (x) => (x < 60 ? [210, 190, 60] : [30, 90, 180]), 6, 9);
  const e = C.edgeMap(px, w, h), m = new Uint8Array(w * h);
  C.edgeStamp(m, px, e, w, h, 50, 40, 25, { sens: 0.5 });
  let inside = 0, beyond = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) { if (x >= 61) beyond++; if (x < 60) inside++; }
  assert.strictEqual(beyond, 0); assert.ok(inside > 500);
  const m2 = new Uint8Array(w * h).fill(255); C.edgeStamp(m2, px, e, w, h, 50, 40, 8, { erase: true });
  assert.strictEqual(m2[40 * w + 50], 0); assert.strictEqual(m2[40 * w + 100], 255);
});

test('edgeMap: Kante liegt an der Farbgrenze', () => {
  const w = 40, h = 20, px = img(w, h, (x) => (x < 20 ? [255, 0, 0] : [0, 0, 255])), e = C.edgeMap(px, w, h);
  assert.ok(e[10 * w + 19] > 200 && e[10 * w + 20] > 200); assert.strictEqual(e[10 * w + 5], 0);
});

test('livewire: Pfad folgt der Rechteckkante (<= 1,5 px), Anker und Schliessen', () => {
  const w = 200, h = 200, px = img(w, h, (x, y) => (x >= 100 && x < 160 && y >= 50 && y < 150 ? [250, 250, 250] : [10, 10, 10]), 0);
  const cost = C.liveCost(C.edgeMap(px, w, h));
  const p = C.livewire(cost, w, h, { x: 98, y: 55 }, { x: 98, y: 145 });
  assert.ok(p.length >= 90);
  for (const q of p) assert.ok(Math.abs(q.x - 100) <= 1.5, 'x ' + q.x);
  const snapped = C.snapToEdge(C.edgeMap(px, w, h), w, h, 96, 100, 6);
  assert.ok(Math.abs(snapped.x - 100) <= 1.5);
  const loop = C.livewirePath(cost, w, h, [{ x: 100, y: 50 }, { x: 159, y: 50 }, { x: 159, y: 149 }, { x: 100, y: 149 }], true);
  const mask = C.polyToMask(loop, w, h), exp = 60 * 100;
  assert.ok(Math.abs(area(mask) - exp) / exp < 0.1, 'Flaeche ' + area(mask));
});

test('refineGraph: grobe verrauschte Maske -> IoU >= 0,97 und besser als Eingabe', () => {
  const w = 160, h = 160, R = 45, cx = 80, cy = 80;
  const px = img(w, h, (x, y) => (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) < R ? [200, 60, 50] : [50, 100, 190]), 8, 21);
  const truth = disc(w, h, cx, cy, R), rough = disc(w, h, cx, cy, R + 8), r = rng(5);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy); if (Math.abs(d - (R + 8)) < 5 && r() < 0.25) rough[y * w + x] = rough[y * w + x] ? 0 : 255; }
  const out = C.refineGraph(px, w, h, rough, { iter: 2 }), out2 = C.refineGraph(px, w, h, rough, { iter: 2 });
  const a = iou(rough, truth), b = iou(out, truth);
  assert.ok(b >= 0.97 && b > a, 'IoU ' + a + ' -> ' + b);
  assert.deepStrictEqual(out, out2);
});

test('refineGraph: Rechteck als Start', () => {
  const w = 140, h = 120, cx = 70, cy = 60, R = 30;
  const px = img(w, h, (x, y) => (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) < R ? [210, 50, 60] : [(x * 2) % 90 + 40, 120, 160 + (y % 40)]), 6, 33);
  const out = C.refineGraph(px, w, h, null, { rect: { x: 30, y: 20, w: 80, h: 80 } });
  assert.ok(iou(out, disc(w, h, cx, cy, R)) >= 0.9, 'IoU ' + iou(out, disc(w, h, cx, cy, R)));
});

test('refineGraph: grosses Bild wird verkleinert gerechnet und bleibt brauchbar', () => {
  const w = 300, h = 220, cx = 150, cy = 110, R = 70;
  const px = img(w, h, (x, y) => (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) < R ? [200, 60, 50] : [50, 100, 190]), 6, 2);
  const rough = disc(w, h, cx, cy, R + 6), out = C.refineGraph(px, w, h, rough, { maxPixels: 20000 });
  assert.ok(iou(out, disc(w, h, cx, cy, R)) >= 0.95);
  assert.strictEqual(out.length, w * h);
});

test('refineEdge: weiche Kante (6 px) Rot auf Blau -> Alpha im Mittel < 0,08 daneben, Farbe sauberer', () => {
  const w = 100, h = 60, red = [220, 30, 30], blue = [30, 40, 220];
  const alphaT = (x) => { const t = (x + 0.5 - 47) / 6; return t <= 0 ? 1 : (t >= 1 ? 0 : 1 - t); }; // Rot links, Verlauf 47..53
  const px = img(w, h, (x) => { const a = alphaT(x); return [0, 1, 2].map(k => a * red[k] + (1 - a) * blue[k]); }, 0);
  const rough = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < 50; x++) rough[y * w + x] = 255;
  const R = C.refineEdge(px, w, h, rough, 8);
  let err = 0, cnt = 0, raw = 0, cl = 0, cc = 0;
  for (let y = 0; y < h; y++) for (let x = 38; x < 62; x++) {
    const i = y * w + x; err += Math.abs(R.alpha[i] / 255 - alphaT(x)); cnt++;
    const a = alphaT(x); if (a > 0.3 && a < 1) { raw += Math.hypot(px[4 * i] - red[0], px[4 * i + 1] - red[1], px[4 * i + 2] - red[2]); cl += Math.hypot(R.rgb[3 * i] - red[0], R.rgb[3 * i + 1] - red[1], R.rgb[3 * i + 2] - red[2]); cc++; }
  }
  assert.ok(err / cnt < 0.08, 'Alpha-Fehler ' + err / cnt);
  assert.ok(cl < raw * 0.5, 'Farbe ' + raw / cc + ' -> ' + cl / cc);
  // Pinsel-Variante: Rechteck begrenzt die Wirkung
  const Rr = C.refineEdge(px, w, h, rough, 8, { rect: { x: 0, y: 0, w: 100, h: 30 } });
  assert.strictEqual(Rr.alpha[45 * w + 50], rough[45 * w + 50]);
  assert.ok(Rr.alpha[10 * w + 49] !== rough[10 * w + 49] || Rr.alpha[10 * w + 50] !== rough[10 * w + 50]);
});

test('Formen: Flaeche innerhalb 1 % (Rechteck, Ellipse, Bezier-Kreis, Vieleck, gedreht, normiert)', () => {
  const w = 200, h = 160, near = (a, e) => assert.ok(Math.abs(a - e) / e < 0.01, a + ' vs ' + e);
  near(area(C.rectMask(w, h, 20.3, 15.7, 80.4, 60.2)), 80.4 * 60.2);
  near(area(C.rectMask(w, h, 0.2, 0.2, 0.4, 0.5, { norm: true, rot: 0.6 })), 0.4 * w * 0.5 * h);
  near(area(C.ellipseMask(w, h, 100, 80, 60, 40)), Math.PI * 60 * 40);
  near(area(C.ellipseMask(w, h, 0.5, 0.5, 0.3, 0.3, { norm: true })), Math.PI * 60 * 48);
  const k = 0.5522847498 * 50, cx = 100, cy = 80, R = 50;
  const path = { closed: true, pts: [
    { x: cx + R, y: cy, hx1: cx + R, hy1: cy - k, hx2: cx + R, hy2: cy + k }, { x: cx, y: cy + R, hx1: cx + k, hy1: cy + R, hx2: cx - k, hy2: cy + R },
    { x: cx - R, y: cy, hx1: cx - R, hy1: cy + k, hx2: cx - R, hy2: cy - k }, { x: cx, y: cy - R, hx1: cx - k, hy1: cy - R, hx2: cx + k, hy2: cy - R }] };
  near(area(C.pathToMask(path, w, h)), Math.PI * R * R);
  near(area(C.polyToMask([{ x: 10, y: 10 }, { x: 110, y: 20 }, { x: 60, y: 120 }], w, h)), 0.5 * Math.abs((110 - 10) * (120 - 10) - (60 - 10) * (20 - 10)));
  // ueber den Bildrand hinaus: nur der sichtbare Teil
  near(area(C.rectMask(w, h, -50, -50, 100, 100)), 50 * 50);
  const lin = C.linearGradient(100, 10, 0, 0, 100, 0); assert.ok(lin[0] > 250 && lin[99] < 5 && lin[50] > 120 && lin[50] < 135);
  const rad = C.radialGradient(100, 100, 50, 50, 10, 40); assert.strictEqual(rad[50 * 100 + 50], 255); assert.strictEqual(rad[50 * 100 + 95], 0);
});

test('combine-Modi (Wahrheitstabelle), invert, threshold', () => {
  const a = Uint8Array.from([0, 0, 255, 255]), b = Uint8Array.from([0, 255, 0, 255]);
  const L = (m) => Array.from(C.combine(a, b, m));
  assert.deepStrictEqual(L('add'), [0, 255, 255, 255]);
  assert.deepStrictEqual(L('sub'), [0, 0, 255, 0]);
  assert.deepStrictEqual(L('intersect'), [0, 0, 0, 255]);
  assert.deepStrictEqual(L('replace'), [0, 255, 0, 255]);
  assert.deepStrictEqual(L('xor'), [0, 255, 255, 0]);
  assert.deepStrictEqual(Array.from(C.invert(a)), [255, 255, 0, 0]);
  assert.deepStrictEqual(Array.from(C.threshold(Uint8Array.from([10, 127, 128, 250]), 128)), [0, 0, 255, 255]);
  assert.deepStrictEqual(Array.from(a), [0, 0, 255, 255]);
});

test('Komponenten: componentAt, largestComponent, fillHoles, removeSmall', () => {
  const w = 60, h = 40, m = new Uint8Array(w * h);
  const fill = (x0, y0, x1, y1, v) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) m[y * w + x] = v; };
  fill(2, 2, 22, 22, 255); fill(35, 5, 45, 15, 255); fill(10, 10, 14, 14, 0); fill(50, 30, 52, 32, 255);
  assert.strictEqual(area(C.largestComponent(m, w, h)), 400 - 16);
  assert.strictEqual(area(C.componentAt(m, w, h, 40, 10)), 100);
  assert.strictEqual(area(C.componentAt(m, w, h, 30, 30)), 0);
  assert.strictEqual(area(C.fillHoles(m, w, h)), 400 + 100 + 4);
  assert.strictEqual(area(C.fillHoles(m, w, h, { maxArea: 4 })), 400 - 16 + 100 + 4);
  assert.strictEqual(area(C.removeSmall(m, w, h, 10)), 400 - 16 + 100);
});

test('Distanz: sdf Vorzeichen, Determinismus aller Verfahren', () => {
  const w = 80, h = 80, m = disc(w, h, 40, 40, 20), sd = C.sdf(m, w, h);
  assert.ok(sd[40 * w + 40] < -15 && sd[2 * w + 2] > 30);
  const px = img(w, h, (x, y) => (Math.hypot(x - 40, y - 40) < 20 ? [200, 50, 50] : [50, 50, 200]), 8, 1);
  const run = () => [C.grow(m, w, h, 3.3), C.smooth(m, w, h, 2), C.feather(m, w, h, 4), C.byColor(px, w, h, { x: 40, y: 40 }, 30), C.edgeMap(px, w, h),
    C.refineGraph(px, w, h, C.grow(m, w, h, 5), {}), C.refineEdge(px, w, h, m, 5).alpha];
  const A = run(), B = run();
  for (let i = 0; i < A.length; i++) assert.deepStrictEqual(A[i], B[i], 'Verfahren ' + i);
});

test('edgeStamp mit Bezugsfarbe (A2): Strich bleibt auf seiner Farbe, Mitte auf anderer Farbe tut nichts', () => {
  const w = 100, h = 60, px = img(w, h, (x, y) => (x < 50 ? [210, 60, 50] : [40, 60, 200]), 4, 3), e = C.edgeMap(px, w, h);
  const ref = C.pickLab(px, w, h, 30, 30), m = new Uint8Array(w * h);
  C.edgeStamp(m, px, e, w, h, 44, 30, 20, { sens: 0.5, ref });      // Kreis ragt ueber die Kante
  C.edgeStamp(m, px, e, w, h, 62, 30, 20, { sens: 0.5, ref });      // Mitte liegt auf der anderen Farbe: nichts
  assert.ok(area(m) > 300, 'linke Seite gefuellt');
  for (let y = 0; y < h; y++) for (let x = 53; x < w; x++) assert.strictEqual(m[y * w + x], 0, 'rechts der Kante leer');
});
