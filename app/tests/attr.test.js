'use strict';
/* Stufe 9 D: Attribute der Erzeuger (makeattr.js) und Strauss-Attribute (makeflora.js), HTML-Laeufe, live(p) */
const test = require('node:test');
const assert = require('node:assert');
const M = require('../makers.js');
require('../makeflora.js');
require('../makepat.js');
const A = require('../makeattr.js');

const cell = (r, g, b, a) => ({ r, g, b, a });
const BS = String.fromCharCode(92);

test('Richtung -> Strichzeichen: waagerecht -, 45 Grad /, senkrecht |, 135 Grad \\', () => {
  const ramp = ' .:-=+*#%@'.split('');
  const ch = r => A.glyph(A.pick(cell(r, 1, 100, 255), 3, 4, ramp.length, 0), ramp, '');
  assert.strictEqual(ch(0), '-'); assert.strictEqual(ch(255), '-');   // 255 = PI = wieder waagerecht
  assert.strictEqual(ch(64), '/'); assert.strictEqual(ch(128), '|'); assert.strictEqual(ch(191), BS);
  for (let r = 0; r < 256; r++) assert.ok('-/|' .concat(BS).includes(ch(r)));
});

test('Teile: Staengel Strich, Blatt Rand Strich / Innen Rampe, Knospe und Bluete dicht, Mitte dichtestes, Hintergrund keine Wahl', () => {
  const n = 20, ramp = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
  const pk = (slot, a, r) => A.pick(cell(r || 128, slot, 128, a), 5, 7, n, 0);
  assert.strictEqual(pk(0, 255), null); assert.strictEqual(pk(1, 10), null);   // Hintergrund / zu wenig Deckung
  assert.strictEqual(pk(1, 60).i, n + 2);
  assert.strictEqual(pk(2, 100).i, n + 2);                  // Blattrand (dünn gedeckt)
  assert.ok(pk(2, 255).i < n);                               // Blatt innen: Rampe
  const lo = (s, a) => pk(s, a).i / n;
  assert.ok(lo(2, 255) < 0.6 && lo(2, 255) >= 0.2);
  assert.ok(lo(4, 255) >= 0.6); assert.ok(lo(3, 255) >= 0.45); assert.ok(lo(5, 255) >= 0.9);
  assert.ok(lo(4, 80) < 0.6);                                // dünn gedeckte Blütenzelle: mittelstark
  // Farbvarianten gehören zu derselben Teilart
  assert.ok(lo(6, 255) >= 0.6 && lo(7, 255) >= 0.6); assert.ok(pk(8, 255).i < n && pk(8, 100).i >= n); assert.ok(lo(9, 255) >= 0.9);
  // Wahl hängt nur von Zelle und Wert ab
  assert.deepStrictEqual(pk(4, 255), pk(4, 255));
});

test('Blüten-Wort: Buchstaben zyklisch auf die Blütenzellen, nur dort', () => {
  const w = A.wordLetters('Lilie 7'), n = 12, ramp = Array.from({ length: n }, (_, i) => String(i % 10));
  assert.deepStrictEqual(w, ['L', 'i', 'l', 'i', 'e', '7']);
  const word = w.join('');
  const at = (x, y) => A.glyph(A.pick(cell(0, 4, 128, 255), x, y, n, w.length), ramp, word);
  const seen = new Set(); for (let x = 0; x < 12; x++) seen.add(at(x, 0));
  assert.deepStrictEqual([...seen].sort(), [...new Set(w)].sort());
  assert.strictEqual(at(0, 0), 'L'); assert.strictEqual(at(1, 0), 'i'); assert.strictEqual(at(w.length, 0), 'L');   // zyklisch
  assert.strictEqual(at(0, 1), A.glyph(A.pick(cell(0, 4, 128, 255), 3, 0, n, w.length), ramp, word));            // Zeilenversatz 3
  // Staengel und Blaetter bleiben Striche, auch mit Wort
  assert.ok('-/|' .concat(BS).includes(A.glyph(A.pick(cell(64, 1, 128, 255), 2, 2, n, w.length), ramp, word)));
  assert.strictEqual(A.wordLetters('x'.repeat(40)).length, 16);
});

test('Farbe je Teil: Platz-Farbe mal Alter', () => {
  const cols = A.colsArray(['#000000', '#ff0000', '#00ff00', '#0000ff', '#ffffff', '#808080', '#ffffff', '#ffffff', '#ffffff', '#ffffff']);
  const c = (slot, b) => A.color(A.pick(cell(0, slot, b, 255), 3, 3, 10, 0), cols);
  assert.deepStrictEqual(c(1, 255), [255, 0, 0]); assert.deepStrictEqual(c(2, 255), [0, 255, 0]); assert.deepStrictEqual(c(3, 255), [0, 0, 255]);
  assert.deepStrictEqual(c(1, 0), [Math.round(0.85 * 255), 0, 0]);           // ältestes Teil dunkler
  assert.ok(c(4, 255)[0] > c(4, 0)[0]);
});

test('GLSL: gleiche Zahlen wie die CPU-Wahl, 10 Plätze', () => {
  const g = A.GLSL;
  assert.ok(g.includes('uPartCol[10]')); assert.ok(g.includes('attrPick') && g.includes('attrCol'));
  [A.C.cov, A.C.leaf, A.C.flower].forEach(v => assert.ok(g.includes('< ' + v + '.'), 'Schwelle ' + v));
  [A.C.leafLo, A.C.leafHi, A.C.budLo, A.C.budHi, A.C.flLo, A.C.flThinLo, A.C.flThinHi, A.C.ctrLo, A.C.ageBase, A.C.ageGain].forEach(v => assert.ok(g.includes(String(v)), 'Zahl ' + v));
  assert.ok(g.includes('mod(ix * 7. + iy * 13. + mod(ix * iy, 5.) * 3., 11.) / 10.'));
  assert.strictEqual(A.hh(0, 0), 0); assert.strictEqual(A.hh(1, 0), 0.7); assert.strictEqual(A.hh(0, 1), 0.2);   // (7 mod 11)/10, (13 mod 11)/10
  for (let x = 0; x < 30; x++) for (let y = 0; y < 30; y++) { const v = A.hh(x, y); assert.ok(v >= 0 && v <= 1); }
});

test('Zeichner: Rechteck ohne Kantenglättung, nur 0/255, Löschen durch Vase (part null)', () => {
  const r = A.raster(40, 30); r.attrOf = o => ({ slot: o.s, age: 0.5, dir: o.d });
  r.part({ s: 2, d: -Math.PI / 2 });   // Richtung nach oben (y nach unten gemessen) = senkrecht
  r.beginPath(); r.moveTo(10.2, 5.6); r.lineTo(20.7, 5.6); r.lineTo(20.7, 15.4); r.lineTo(10.2, 15.4); r.closePath(); r.fill();
  let n = 0, odd = 0; for (let i = 0; i < r.data.length; i += 4) { if (r.data[i + 3]) { n++; if (r.data[i + 1] !== 2 || r.data[i] !== 128 || r.data[i + 2] !== 128) odd++; } else if (r.data[i] || r.data[i + 1] || r.data[i + 2]) odd++; }
  assert.strictEqual(odd, 0);
  // Pixelmitten: x 10..20 (Mitte x + .5 in [10.2, 20.7)), y 6..14 -> 11 x 9 = 99 Pixel (Mitte y + .5 in [5.6, 15.4))
  assert.strictEqual(n, 11 * 9);
  r.part(null); r.beginPath(); r.moveTo(0, 0); r.lineTo(40, 0); r.lineTo(40, 10); r.lineTo(0, 10); r.closePath(); r.fill();
  for (let y = 0; y < 10; y++) for (let x = 0; x < 40; x++) assert.strictEqual(r.data[(y * 40 + x) * 4 + 3], 0);
  assert.ok(r.data[(12 * 40 + 15) * 4 + 3] === 255);
});

test('Zeichner: Band in Stücken mit eigener Richtung, Kreis, Quadrat-Stroke für Fäden', () => {
  const r = A.raster(60, 60); r.attrOf = o => ({ slot: o.s, age: 1, dir: o.d, line: !!o.line });
  r.part({ s: 1, d: 0 });
  r.seg([10, 10, 10, 30, 14, 30, 14, 10], -Math.PI / 2);   // senkrechtes Stück
  r.seg([20, 40, 40, 40, 40, 44, 20, 44], 0);              // waagerechtes Stück
  const px = (x, y) => Array.from(r.data.slice((y * 60 + x) * 4, (y * 60 + x) * 4 + 4));
  assert.deepStrictEqual(px(12, 20), [128, 1, 255, 255]); assert.deepStrictEqual(px(30, 42), [0, 1, 255, 255]);
  r.part({ s: 9, d: 0 }); r.beginPath(); r.moveTo(50 + 5, 20); r.arc(50, 20, 5); r.fill();
  assert.strictEqual(px(50, 20)[1], 9); assert.strictEqual(px(50, 14)[3], 0); assert.strictEqual(px(50, 26)[3], 0);
  r.part({ s: 5, d: 0, line: true }); r.lineWidth = 3; r.beginPath(); r.moveTo(5, 55); r.lineTo(25, 55); r.stroke();
  assert.strictEqual(px(15, 55)[1], 5);
});

test('Strauß: Attribute, Teil-Plätze, senkrechte Stängel, Farben, deterministisch', () => {
  const W = 1067, H = 1600, st = { kind: 'strauss', seed: 3, ground: 'paper', grow: 1, p: { strauss: {} } };
  const mk = s => { const r = A.raster(W, H); const o = M.paintAttr(r, Object.assign({}, st, s), W, H, 0); return { r, o }; };
  const a = mk({}), b = mk({}), c = mk({ seed: 4 });
  assert.deepStrictEqual(Buffer.from(a.r.data), Buffer.from(b.r.data));
  assert.notDeepStrictEqual(Buffer.from(a.r.data), Buffer.from(c.r.data));
  const cnt = new Array(10).fill(0); let bad = 0;
  for (let i = 0; i < a.r.data.length; i += 4) { const g = a.r.data[i + 1], al = a.r.data[i + 3]; if (al !== 0 && al !== 255) bad++; if (al) cnt[g]++; else if (g) bad++; }
  assert.strictEqual(bad, 0); assert.strictEqual(cnt[0], 0);
  assert.ok(cnt[1] > 300, 'Stängel'); assert.ok(cnt[2] + cnt[8] > 300, 'Blätter'); assert.ok(cnt[3] > 20, 'Knospen'); assert.ok(cnt[4] + cnt[6] + cnt[7] > 300, 'Blüten'); assert.ok(cnt[5] + cnt[9] > 10, 'Mitte');
  // Staengel: ueberwiegend senkrecht (Richtung nahe 128), wenige quer
  let st1 = 0, near = 0; for (let i = 0; i < a.r.data.length; i += 4) if (a.r.data[i + 1] === 1) { st1++; const d = a.r.data[i]; if (d > 85 && d < 171) near++; }
  assert.ok(near / st1 > 0.6, 'Staengel steil: ' + (near / st1));
  // Farben je Platz
  const cols = a.o.def.attrColors(a.o.model, a.o.p, a.o.env); assert.strictEqual(cols.length, 10);
  assert.ok(cols.every(x => /^#[0-9a-f]{6}$/.test(x)));
  assert.notStrictEqual(cols[1], cols[4]); assert.notStrictEqual(cols[2], cols[4]);
  // bei Nacht heller als bei Papier (Stängel)
  const n = M.paintAttr(A.raster(200, 300), Object.assign({}, st, { ground: 'night' }), 200, 300, 0); const lum = h => { const v = A.hexRgb1(h); return v[0] * .3 + v[1] * .59 + v[2] * .11; };
  assert.ok(lum(n.def.attrColors(n.model, n.p, n.env)[1]) > lum(cols[1]));
  // vor dem Wachsen: nichts
  const z = A.raster(300, 450); M.paintAttr(z, Object.assign({}, st, { grow: 0 }), 300, 450, 0); let any = 0; for (let i = 3; i < z.data.length; i += 4) if (z.data[i]) any++; assert.strictEqual(any, 0);
  // Zeit: ohne Wind gleich bei anderer Zeit, mit Wind anders
  const t0 = A.raster(300, 450), t1 = A.raster(300, 450), w1 = A.raster(300, 450), w2 = A.raster(300, 450);
  M.paintAttr(t0, st, 300, 450, 0); M.paintAttr(t1, st, 300, 450, 2.3);
  assert.deepStrictEqual(Buffer.from(t0.data), Buffer.from(t1.data));
  const sw = Object.assign({}, st, { p: { strauss: { wind: 'strong' } } }); M.paintAttr(w1, sw, 300, 450, 0.3); M.paintAttr(w2, sw, 300, 450, 2.9);
  assert.notDeepStrictEqual(Buffer.from(w1.data), Buffer.from(w2.data));
  // Kennung ändert sich durch ein leeres Wort nicht, durch ein Wort schon
  assert.strictEqual(M.code('strauss', 3, {}), M.code('strauss', 3, { word: '' }));
  assert.notStrictEqual(M.code('strauss', 3, {}), M.code('strauss', 3, { word: 'Anna' }));
  assert.strictEqual(M.norm('strauss', { word: 'abcdefghijklmnopqrstuvw' }).word.length, 12);
});

test('Zellen: senkrechter Stängel -> |, schräger -> /, Blüte -> dichte Zeichen mit Wort', () => {
  const W = 60, H = 60, d = new Uint8Array(W * H * 4);
  const put = (x, y, dir, slot) => { const o = (y * W + x) * 4; d[o] = dir; d[o + 1] = slot; d[o + 2] = 200; d[o + 3] = 255; };
  for (let y = 0; y < 60; y++) for (let x = 12; x < 17; x++) put(x, y, 128, 1);                   // senkrechter Stängel in Zellspalte 1 (x 10..19)
  for (let y = 0; y < 30; y++) { const x0 = 30 + y; for (let x = x0; x < x0 + 5; x++) if (x < 60) put(x, y, 64, 1); }   // 45 Grad (Richtungsbyte 64 = /)
  for (let y = 40; y < 60; y++) for (let x = 40; x < 60; x++) put(x, y, 0, 4);                    // Blüte
  const cs = A.cells(d, W, H, 10), ramp = ' .:-=+*#%@'.split('');
  const at = (x, y, wn) => A.glyph(A.pick({ r: cs.data[(y * cs.cols + x) * 4], g: cs.data[(y * cs.cols + x) * 4 + 1], b: cs.data[(y * cs.cols + x) * 4 + 2], a: cs.data[(y * cs.cols + x) * 4 + 3] }, x, y, ramp.length, wn || 0), ramp, 'LIL');
  assert.strictEqual(at(1, 2), '|'); assert.strictEqual(at(1, 4), '|');
  assert.strictEqual(at(4, 1), '/');
  const fl = at(5, 5); assert.ok(ramp.indexOf(fl) >= 6, 'Bluete dicht: ' + fl);
  assert.ok('LIL'.includes(at(5, 5, 3)));
  assert.strictEqual(at(0, 0), null);
});

test('HTML: Läufe je Farbe, Zeichen maskiert, Leerzeichen erben, Kopf mit Zellmaß', () => {
  const rows = ['ab <&>', '   zz'], col = (x, y) => (y === 0 ? (x < 2 ? [255, 0, 0] : x < 4 ? [255, 0, 0] : [0, 0, 255]) : [0, 255, 0]);
  const rs = A.runs(6, (x, y) => rows[y][x], col, 0);
  assert.deepStrictEqual(rs, [{ c: '#ff0000', t: 'ab <' }, { c: '#0000ff', t: '&>' }]);
  const h = A.html({ cols: 6, rows: 2, ch: (x, y) => rows[y][x], col }, { cell: 10, bg: '#101010', fg: '#eeeeee', title: 'T<>' });
  assert.ok(h.startsWith('<!DOCTYPE html>')); assert.ok(h.includes('<pre>') && h.includes('</pre>'));
  assert.ok(h.includes('<span style="color:#ff0000">ab &lt;</span><span style="color:#0000ff">&amp;&gt;</span>'));
  assert.ok(h.includes('<title>T&lt;&gt;</title>')); assert.ok(h.includes('background:#101010')); assert.ok(h.includes('letter-spacing:calc(10px - 1ch)'));
  assert.ok(!/<script/i.test(h));
  // Farbe = Grundfarbe: kein Span
  const h2 = A.html({ cols: 3, rows: 1, ch: (x) => 'abc'[x], col: () => null }, { fg: '#eeeeee' }); assert.ok(h2.includes('<pre>abc</pre>') || h2.includes('>abc</pre>'));
  // Zeilen enden ohne Leerraum
  const h3 = A.html({ cols: 5, rows: 1, ch: (x) => ['a', ' ', ' ', ' ', ' '][x], col: () => null }, {}); assert.ok(h3.includes('>a</pre>'));
});

test('live(p): Funktion der Regler; Wind an/aus, Verlauf mit Tempo', () => {
  assert.strictEqual(M.isLive('strauss', {}), false); assert.strictEqual(M.isLive('strauss', { wind: 'strong' }), true);
  assert.strictEqual(M.isLive('flow', {}), true); assert.strictEqual(M.isLive('flow', { speed: 0 }), false);
  assert.strictEqual(M.isLive('dots', {}), false); assert.strictEqual(M.isLive('gibtesnicht', {}), false);
  M.register('t-live-bool', { label: 'x', live: true, params: [], build: () => ({}), draw() {} }); assert.strictEqual(M.isLive('t-live-bool', {}), true);
});
