'use strict';
const test = require('node:test');
const assert = require('node:assert');
const St = require('../status.js');

test('fmt: Tausenderpunkt', () => {
  assert.strictEqual(St.fmt(3412), '3.412');
  assert.strictEqual(St.fmt(41020), '41.020');
  assert.strictEqual(St.fmt(999), '999');
  assert.strictEqual(St.fmt(1234567.4), '1.234.567');
  assert.strictEqual(St.fmt(0), '0');
});

test('cellsOf: ASCII = Spalten x Zeilen (aufgerundet)', () => {
  const st = { mode: 'ascii', ascii: { cell: 10 } };
  assert.deepStrictEqual(St.cellsOf(st, [1280, 800]), { n: 128 * 80, unit: 'Zeichen', approx: false });
  assert.strictEqual(St.cellsOf(st, [1285, 805]).n, 129 * 81);
});

test('cellsOf: Raster/Diffusion, Mosaik, Formwandler, Halftone', () => {
  assert.deepStrictEqual(St.cellsOf({ mode: 'raster', px: 2 }, [1280, 800]), { n: 640 * 400, unit: 'Pixel', approx: false });
  assert.strictEqual(St.cellsOf({ mode: 'ed', px: 4 }, [1280, 800]).n, 320 * 200);
  assert.strictEqual(St.cellsOf({ mode: 'mosaic', mosaic: { type: 'square', cell: 16 } }, [1280, 800]).n, 80 * 50);
  assert.strictEqual(St.cellsOf({ mode: 'mosaic', mosaic: { type: 'hex', cell: 16 } }, [1280, 800]), null);
  assert.strictEqual(St.cellsOf({ mode: 'shapes', shapes: { cell: 20, hex: false } }, [1280, 800]).n, 64 * 40);
  assert.strictEqual(St.cellsOf({ mode: 'shapes', shapes: { cell: 20, hex: true } }, [1280, 800]), null);
  const h = St.cellsOf({ mode: 'halftone', ht: { mode: 'mono', cell: 8 } }, [1280, 800]);
  assert.strictEqual(h.n, 16000); assert.strictEqual(h.unit, 'Rasterpunkte'); assert.strictEqual(h.approx, true);
  assert.strictEqual(St.cellsOf({ mode: 'halftone', ht: { mode: 'cmyk', cell: 8 } }, [1280, 800]), null);
  assert.strictEqual(St.cellsOf({ mode: 'contour' }, [1280, 800]), null);
  assert.strictEqual(St.cellsOf({ mode: 'none' }, [1280, 800]), null);
});

const info = { w: 1280, h: 800, mode: 'raster', cells: { n: 256000, unit: 'Pixel', approx: false }, lines: 3412, points: 41020, layers: 1, ms: 17.6, fps: 60, live: false };

test('build/text: Zeile mit allen Werten, fehlende Teile fehlen', () => {
  assert.strictEqual(St.text(St.build(info)), '1280 × 800 · Raster · 256.000 Pixel · 3.412 Linien · 41.020 Punkte · 18 ms');
  const o = Object.assign({}, info, { lines: 0, points: 0, ms: 0, cells: null });
  assert.strictEqual(St.text(St.build(o)), '1280 × 800 · Raster');
});

test('build: fps und Live nur bei laufender Animation, Ebenen nur ab 2', () => {
  const t = St.text(St.build(Object.assign({}, info, { live: true, layers: 3 })));
  assert.ok(/3 Ebenen/.test(t) && /60 fps/.test(t) && /Live$/.test(t), t);
  assert.ok(!/fps|Live|Ebenen/.test(St.text(St.build(info))));
  assert.strictEqual(St.text(St.build(Object.assign({}, info, { lines: 1 }))).includes('1 Linie ·'), true);
});

test('shorten: schmal = Größe, Zähler (Linien vor Zellen), Rechenzeit, Live', () => {
  const t = St.text(St.shorten(St.build(Object.assign({}, info, { live: true }))));
  assert.strictEqual(t, '1280 × 800 · 3.412 Linien · 18 ms · Live');
  const o = Object.assign({}, info, { lines: 0, points: 0 });
  assert.strictEqual(St.text(St.shorten(St.build(o))), '1280 × 800 · 256.000 Pixel · 18 ms');
});
