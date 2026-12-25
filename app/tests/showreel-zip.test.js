'use strict';
/* Stufe 12 D (M26): ZIP-Schreiber (STORE, CRC-32) der PNG-Folge in videoexport.js. Aufruf: node --test tests/showreel-zip.test.js */
const test = require('node:test');
const assert = require('node:assert');
const VE = require('../videoexport.js');
const enc = s => new TextEncoder().encode(s);

test('crc32: bekannte Werte', () => {
  assert.strictEqual(VE.crc32(new Uint8Array(0)), 0);
  assert.strictEqual(VE.crc32(enc('a')), 0xE8B7BE43);
  assert.strictEqual(VE.crc32(enc('123456789')), 0xCBF43926);
  assert.strictEqual(VE.crc32(enc('The quick brown fox jumps over the lazy dog')), 0x414FA339);
  assert.strictEqual(VE.crc32(new Uint8Array(32)), 0x190A55AD);   // 32 Nullbytes
});

test('crc32: stueckweise gleich am Stueck', () => {
  const b = new Uint8Array(1000); for (let i = 0; i < b.length; i++) b[i] = (i * 31 + 7) & 255;
  assert.strictEqual(VE.crc32(b.subarray(500), VE.crc32(b.subarray(0, 500))), VE.crc32(b));
});

test('pngName: bild_0001.png, mindestens vier Stellen, bei mehr als 9999 Bildern mehr', () => {
  assert.strictEqual(VE.pngName(0, 120), 'bild_0001.png');
  assert.strictEqual(VE.pngName(119, 120), 'bild_0120.png');
  assert.strictEqual(VE.pngName(9998, 10000), 'bild_09999.png');
  assert.strictEqual(VE.pngName(9999, 10000), 'bild_10000.png');
  assert.strictEqual(VE.pngName(0, 1), 'bild_0001.png');
});

/* kleiner Leser: zentrales Verzeichnis lesen und jede Datei gegen CRC und Groesse pruefen */
function readZip(u8) {
  const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), n = u8.length;
  assert.strictEqual(v.getUint32(n - 22, true), 0x06054b50, 'Endkennung');
  const count = v.getUint16(n - 14, true), cdSize = v.getUint32(n - 10, true), cdOff = v.getUint32(n - 6, true);
  assert.strictEqual(cdOff + cdSize, n - 22, 'Verzeichnis liegt direkt vor der Endkennung');
  const files = []; let p = cdOff;
  for (let i = 0; i < count; i++) {
    assert.strictEqual(v.getUint32(p, true), 0x02014b50);
    const method = v.getUint16(p + 10, true), crc = v.getUint32(p + 16, true), cs = v.getUint32(p + 20, true), us = v.getUint32(p + 24, true), nl = v.getUint16(p + 28, true), lo = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl));
    assert.strictEqual(v.getUint32(lo, true), 0x04034b50, 'lokaler Kopf');
    const lnl = v.getUint16(lo + 26, true), lel = v.getUint16(lo + 28, true), ds = lo + 30 + lnl + lel;
    assert.strictEqual(method, 0); assert.strictEqual(cs, us);
    const data = u8.subarray(ds, ds + us);
    assert.strictEqual(VE.crc32(data), crc, 'CRC ' + name); assert.strictEqual(v.getUint32(lo + 14, true), crc);
    files.push({ name, data }); p += 46 + nl;
  }
  assert.strictEqual(p, cdOff + cdSize);
  return files;
}

test('createZip: Dateien, Namen, Inhalt, CRC und Groesse stimmen im Lesetest', () => {
  const z = VE.createZip({ date: new Date(2026, 10, 17, 12, 30, 40) });
  const a = enc('Hallo Welt'), b = new Uint8Array(70000); for (let i = 0; i < b.length; i++) b[i] = (i * 13) & 255;
  z.add('bild_0001.png', a); z.add('bild_0002.png', b); z.add('leer.bin', new Uint8Array(0));
  assert.strictEqual(z.count, 3);
  const f = readZip(z.bytes());
  assert.deepStrictEqual(f.map(x => x.name), ['bild_0001.png', 'bild_0002.png', 'leer.bin']);
  assert.deepStrictEqual(Array.from(f[0].data), Array.from(a)); assert.deepStrictEqual(Array.from(f[1].data), Array.from(b)); assert.strictEqual(f[2].data.length, 0);
});

test('createZip: Zeitstempel (DOS) und Umlaute im Namen (UTF-8-Kennzeichen)', () => {
  const z = VE.createZip({ date: new Date(2026, 10, 17, 12, 30, 40) }); z.add('bäume.png', enc('x'));
  const u = z.bytes(), v = new DataView(u.buffer, u.byteOffset, u.byteLength);
  assert.strictEqual(v.getUint16(6, true) & 0x0800, 0x0800);
  assert.strictEqual(v.getUint16(10, true), (12 << 11) | (30 << 5) | 20);
  assert.strictEqual(v.getUint16(12, true), ((2026 - 1980) << 9) | (11 << 5) | 17);
  assert.strictEqual(readZip(u)[0].name, 'bäume.png');
});

test('createZip: leere ZIP ist gueltig (nur Endkennung), nach finish keine weitere Datei', () => {
  const z = VE.createZip(); const u = z.bytes(); assert.strictEqual(u.length, 22); assert.strictEqual(readZip(u).length, 0);
  assert.throws(() => z.add('x', enc('y')), /abgeschlossen/);
});

test('createZip: 120 Bilder wie ein Showreel, blob() gleich bytes()', async () => {
  const z = VE.createZip(); for (let i = 0; i < 120; i++) z.add(VE.pngName(i, 120), new Uint8Array([137, 80, 78, 71, i & 255]));
  const f = readZip(z.bytes()); assert.strictEqual(f.length, 120); assert.strictEqual(f[119].name, 'bild_0120.png'); assert.strictEqual(f[119].data[4], 119);
  const blob = z.blob(); assert.strictEqual(blob.size, z.bytes().length); assert.strictEqual(blob.type, 'application/zip');
});
