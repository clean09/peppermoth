'use strict';
/* Phase 5 F6: print.js (Masse, pHYs, JFIF-Dichte, PDF) */
const test = require('node:test'), assert = require('node:assert'), path = require('path');
const P = require(path.join(__dirname, '..', 'print.js'));

/* eigene, unabhaengige CRC32-Rechnung (bitweise, ohne Tabelle) */
function crcRef(bytes) { let c = 0xFFFFFFFF; for (const b of bytes) { c ^= b; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xEDB88320 : c >>> 1; } return (c ^ 0xFFFFFFFF) >>> 0; }
const u32 = (b, o) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
const asc = (b, o, n) => String.fromCharCode(...b.subarray(o, o + n));

/* kleines gueltiges PNG: IHDR 1x1 RGB, IDAT (beliebige Bytes, CRC stimmt), IEND */
function chunk(type, data) {
  const out = new Uint8Array(12 + data.length), v = new DataView(out.buffer);
  v.setUint32(0, data.length); for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i); out.set(data, 8);
  v.setUint32(8 + data.length, crcRef(out.subarray(4, 8 + data.length))); return out;
}
function tinyPng(extra) {
  const ihdr = new Uint8Array(13); ihdr[3] = 1; ihdr[7] = 1; ihdr[8] = 8; ihdr[9] = 2;
  return P.concat([Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr)].concat(extra || [], [chunk('IDAT', Uint8Array.from([1, 2, 3, 4])), chunk('IEND', new Uint8Array(0))]));
}
function chunks(png) { const r = []; for (let p = 8; p < png.length;) { const n = u32(png, p); r.push({ type: asc(png, p + 4, 4), pos: p, len: n }); p += 12 + n; } return r; }

test('crc32: bekannter Wert und gleich wie bitweise Referenz', () => {
  assert.strictEqual(P.crc32(Uint8Array.from(Buffer.from('123456789'))), 0xCBF43926);
  const b = Uint8Array.from({ length: 300 }, (_, i) => (i * 7 + 3) & 255);
  assert.strictEqual(P.crc32(b), crcRef(b));
});

test('Pixelrechnung: 30 x 40 cm bei 300 dpi = 3543 x 4724', () => {
  assert.strictEqual(P.cmToPx(30, 300), 3543);
  assert.strictEqual(P.cmToPx(40, 300), 4724);
  const z = P.printSize(30, 300, [1500, 2000]);   // Seitenverhaeltnis 3:4
  assert.deepStrictEqual([z.pxW, z.pxH], [3543, 4724]);
  assert.ok(Math.abs(z.cmH - 40) < 1e-9);
  assert.ok(Math.abs(z.k - 3543 / 1500) < 1e-12);
  assert.strictEqual(P.cmToPx(2.54, 150), 150);
  assert.ok(Math.abs(P.pxToCm(300, 300) - 2.54) < 1e-12);
});

test('pHYs: 300 dpi = 11811 Pixel pro Meter, Lage vor dem ersten IDAT, CRC stimmt', () => {
  assert.strictEqual(P.ppm(300), 11811);
  assert.strictEqual(P.ppm(150), 5906);
  const out = P.pngSetDpi(tinyPng(), 300), cs = chunks(out);
  assert.deepStrictEqual(cs.map(c => c.type), ['IHDR', 'pHYs', 'IDAT', 'IEND']);
  const c = cs[1];
  assert.strictEqual(c.len, 9);
  assert.strictEqual(u32(out, c.pos + 8), 11811);
  assert.strictEqual(u32(out, c.pos + 12), 11811);
  assert.strictEqual(out[c.pos + 16], 1);
  assert.strictEqual(u32(out, c.pos + 17), crcRef(out.subarray(c.pos + 4, c.pos + 17)));
  // Rest unveraendert: Dateilaenge + 21
  assert.strictEqual(out.length, tinyPng().length + 21);
});

test('pHYs: vorhandenes pHYs wird ersetzt, kein Doppel', () => {
  const old = P.pHYsChunk(72);
  const out = P.pngSetDpi(tinyPng([old]), 600), cs = chunks(out);
  assert.strictEqual(cs.filter(c => c.type === 'pHYs').length, 1);
  assert.strictEqual(u32(out, cs.find(c => c.type === 'pHYs').pos + 8), 23622);
  assert.throws(() => P.pngSetDpi(Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9]), 300));
});

test('JPEG: JFIF-Dichte wird gesetzt, fremde Daten bleiben', () => {
  const j = Uint8Array.from([0xFF, 0xD8, 0xFF, 0xE0, 0, 16, 0x4A, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xFF, 0xD9]);
  const o = P.jpegSetDpi(j, 300);
  assert.deepStrictEqual([o[13], o[14] << 8 | o[15], o[16] << 8 | o[17]], [1, 300, 300]);
  assert.strictEqual(o.length, j.length);
  const x = Uint8Array.from([1, 2, 3]);
  assert.strictEqual(P.jpegSetDpi(x, 300), x);
});

test('PDF: Kopf, MediaBox 850,39 x 1133,86 pt, xref-Offsets stimmen, Bild-Stream', () => {
  const jpeg = Uint8Array.from([0xFF, 0xD8, 0xFF, 0xE0, 0, 4, 0, 0, 0x80, 0x81, 0xFF, 0xD9]);   // Bytes >127 pruefen die binaere Ablage
  const wPt = P.cmToPt(30), hPt = P.cmToPt(40);
  const pdf = P.pdfFromJpeg(jpeg, 3543, 4724, wPt, hPt);
  const txt = Buffer.from(pdf).toString('latin1');
  assert.ok(txt.startsWith('%PDF-1.4\n'));
  assert.ok(txt.trimEnd().endsWith('%%EOF'));
  assert.ok(txt.includes('/MediaBox [0 0 850.39 1133.86]'), txt.slice(0, 600));
  assert.ok(txt.includes('/Width 3543 /Height 4724') && txt.includes('/Filter /DCTDecode') && txt.includes('/Length ' + jpeg.length));
  assert.ok(txt.includes('850.39 0 0 1133.86 0 0 cm'));
  // xref
  const sx = +/startxref\n(\d+)\n/.exec(txt)[1];
  assert.strictEqual(txt.slice(sx, sx + 4), 'xref');
  const m = /xref\n0 (\d+)\n/.exec(txt.slice(sx)), n = +m[1];
  assert.strictEqual(n, 6);
  const rows = txt.slice(sx + m[0].length).split('\n').slice(0, n);
  assert.ok(rows[0].startsWith('0000000000 65535 f'));
  for (let i = 1; i < n; i++) {
    const off = +rows[i].slice(0, 10);
    assert.ok(txt.slice(off).startsWith(i + ' 0 obj'), 'Objekt ' + i + ' bei ' + off);
  }
  // JPEG-Bytes unveraendert im Stream
  const at = Buffer.from(pdf).indexOf(Buffer.from(jpeg));
  assert.ok(at > 0);
  assert.ok(/\/Size 6 \/Root 1 0 R/.test(txt));
  // Laenge des Content-Streams stimmt
  const cm = /<< \/Length (\d+) >>\nstream\n([^\n]*)\nendstream/.exec(txt);
  assert.strictEqual(+cm[1], cm[2].length);
});
