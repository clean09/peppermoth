'use strict';
/* DotLab Stufe 12 A2 - "Wo?" fuer Schrift und Farbe: Text-Bloecke mit eigener Maske (texts.js parts/draw/key), Farbzone (kit.js colorZoneOk/neutralCol), Belegungen behalten die Maske.
   Aufruf: node --test tests/a2-zonen.test.js (die Pixelwirkung prueft der Browser-Lauf _test/stufe12/A2, nicht diese Datei) */
const test = require('node:test');
const assert = require('node:assert');
const Kit = require('../kit.js');
const T = require('../texts.js');

const clone = v => JSON.parse(JSON.stringify(v));
function mockCtx() {
  const log = [], store = {};
  return new Proxy({}, {
    get(_, k) {
      if (k === '__log') return log;
      if (k === 'measureText') return s => ({ width: String(s).length * 10 });
      if (k in store) return store[k];
      return (...a) => { log.push([k, ...a]); };
    },
    set(_, k, v) { store[k] = v; return true; }
  });
}
const texts = c => c.__log.filter(l => l[0] === 'fillText').map(l => l[1]);
const base = () => ({ text: 'EINS', font: 'Impact', weight: 900, size: 0.1, x: 0.5, y: 0.5, rot: 0, spacing: 0, color: '#fff', outline: 0, outlineColor: '#000', logoScale: 0.2, logoX: 0.5, logoY: 0.5,
  more: [{ text: 'ZWEI', size: 0.05 }, { text: 'DREI', size: 0.05 }] });
const MASK = { src: 'z1', inv: false, soft: 0 };

test('parts: ohne Maske leer, mit Maske Kennungen des Haupttexts und der Bloecke', () => {
  assert.deepStrictEqual(T.parts(base()), []);
  const t = base(); t.mask = clone(MASK); t.more[1].mask = clone(MASK);
  assert.deepStrictEqual(T.parts(t), ['main', 'm1']);
  const u = base(); u.more[0].on = false; u.more[0].mask = clone(MASK);
  assert.deepStrictEqual(T.parts(u), [], 'ausgeschalteter Block zaehlt nicht');
  assert.deepStrictEqual(T.parts(null), []);
});

test('draw ohne part und ohne Maske: alle Bloecke wie bisher (gleiche Aufrufe)', () => {
  const a = mockCtx(), b = mockCtx();
  T.draw(a, base(), 640, 400, { fonts: null });
  T.draw(b, base(), 640, 400, { fonts: null, part: undefined });
  assert.deepStrictEqual(texts(a), ['EINS', 'ZWEI', 'DREI']);
  assert.deepStrictEqual(a.__log, b.__log);
});

test('draw: Block mit Maske liegt nicht in der Hauptcanvas, sondern nur auf eigener', () => {
  const t = base(); t.mask = clone(MASK); t.more[1].mask = clone(MASK);
  const plain = mockCtx(), main = mockCtx(), m1 = mockCtx(), all = mockCtx();
  T.draw(plain, t, 640, 400, { fonts: null, part: 'plain' });
  T.draw(main, t, 640, 400, { fonts: null, part: 'main' });
  T.draw(m1, t, 640, 400, { fonts: null, part: 'm1' });
  T.draw(all, t, 640, 400, { fonts: null });
  assert.deepStrictEqual(texts(plain), ['ZWEI']);
  assert.deepStrictEqual(texts(main), ['EINS']);
  assert.deepStrictEqual(texts(m1), ['DREI']);
  assert.deepStrictEqual(texts(all), ['EINS', 'ZWEI', 'DREI'], 'ohne part (alte Aufrufer) wird alles gezeichnet');
});

test('draw: Logo liegt immer in der Hauptcanvas', () => {
  const t = base(); t.mask = clone(MASK);
  const logo = { naturalWidth: 10, naturalHeight: 10 };
  const plain = mockCtx(), main = mockCtx();
  T.draw(plain, t, 640, 400, { fonts: null, logo, part: 'plain' });
  T.draw(main, t, 640, 400, { fonts: null, logo, part: 'main' });
  assert.strictEqual(plain.__log.filter(l => l[0] === 'drawImage').length, 1);
  assert.strictEqual(main.__log.filter(l => l[0] === 'drawImage').length, 0);
});

test('key: ohne Maske unveraendert (kein Anhang), mit Maske nach Bloecken verschieden, Maskenwerte selbst aendern ihn nicht', () => {
  const t = base(), k0 = T.key(640, 400, t, 0, 0);
  assert.ok(!/\|P/.test(k0));
  const m = base(); m.mask = clone(MASK);
  const k1 = T.key(640, 400, m, 0, 0), k2 = T.key(640, 400, Object.assign(clone(m), { mask: { src: 'z2', inv: true, soft: 5 } }), 0, 0);
  assert.notStrictEqual(k1, k0);
  assert.strictEqual(k1, k2, 'die Maske wirkt erst in der Engine: Canvas bleibt gleich');
});

test('kit: Belegung der Schrift behaelt die Maske des Haupttexts', () => {
  const K = Kit.create({ LOOKS: [], PALETTES: [] });
  K.addPresets('schrift', T.PRESETS.map(p => ({ id: p.id, label: p.label, patch: p.patch })));
  const S = { text: { on: true, text: 'MEIN', mask: clone(MASK) }, col: {} };
  const R = K.apply(S, 'schrift', 'echo-stapel');
  assert.deepStrictEqual(R.text.mask, MASK);
  assert.strictEqual(R.text.text, 'MEIN');
  const R2 = K.apply(S, 'schrift', 'aus');
  assert.deepStrictEqual(R2.text.mask, MASK);
});

test('kit: Belegung der Farbe behaelt die Zone (col.mask)', () => {
  const K = Kit.create({ LOOKS: [], PALETTES: [['bw', 'S/W', 'luma', ['#000000', '#ffffff']], ['pico', 'Pico', 'nearest', ['#000000', '#ff004d', '#00e436']]] });
  const S = { col: { key: 'bw', mode: 'luma', colors: ['#000000', '#ffffff'], mask: clone(MASK) }, text: {} };
  const R = K.apply(S, 'farbe', 'pico');
  assert.deepStrictEqual(R.col.mask, MASK);
  assert.strictEqual(R.col.key, 'pico');
});

test('colorZoneOk: nur dort, wo die Palette den Stil bestimmt und nicht Original', () => {
  const K = Kit.create({ LOOKS: [], PALETTES: [] });
  const S = (mode, st, col) => ({ style: Object.assign({ mode, ascii: { color: 'fg' }, mosaic: { quant: false } }, st || {}), col: Object.assign({ mode: 'nearest' }, col || {}) });
  assert.strictEqual(K.colorZoneOk(S('raster')), true);
  assert.strictEqual(K.colorZoneOk(S('raster', null, { mode: 'original' })), false);
  assert.strictEqual(K.colorZoneOk(S('ed')), false, 'Fehlerverteilung rechnet mit der echten Palette im eigenen Lauf');
  assert.strictEqual(K.colorZoneOk(S('sep')), false);
  assert.strictEqual(K.colorZoneOk(S('none')), false);
  assert.strictEqual(K.colorZoneOk(S('halftone')), false);
  assert.strictEqual(K.colorZoneOk(S('contour')), false);
  assert.strictEqual(K.colorZoneOk(S('shapes')), false);
  assert.strictEqual(K.colorZoneOk(S('ascii')), false);
  assert.strictEqual(K.colorZoneOk(S('ascii', { ascii: { color: 'palette' } })), true);
  assert.strictEqual(K.colorZoneOk(S('mosaic')), false);
  assert.strictEqual(K.colorZoneOk(S('mosaic', { mosaic: { quant: true } })), true);
  assert.strictEqual(K.colorZoneOk(null), false);
});

test('neutralCol: Graustufen-Leiter gleicher Stufenzahl, Eingang unveraendert, Maske bleibt', () => {
  const K = Kit.create({ LOOKS: [], PALETTES: [] });
  const C = { key: 'x', mode: 'nearest', colors: ['#ff0000', '#00ff00', '#0000ff', '#ffff00'], levels: 4, cycle: 2, mask: MASK };
  const before = clone(C), N = K.neutralCol(C);
  assert.deepStrictEqual(C, before);
  assert.strictEqual(N.mode, 'luma');
  assert.deepStrictEqual(N.colors, ['#000000', '#555555', '#aaaaaa', '#ffffff']);
  assert.strictEqual(N.cycle, 0);
  const ch = K.neutralCol({ mode: 'channels', levels: 6, colors: ['#123456'] });
  assert.strictEqual(ch.colors.length, 6, 'Kanalstufen: eine Stufe je Pegel');
  assert.strictEqual(K.neutralCol({ mode: 'nearest', colors: Array(40).fill('#fff') }).colors.length, 32);
  assert.strictEqual(K.neutralCol({}).colors.length, 2);
});
