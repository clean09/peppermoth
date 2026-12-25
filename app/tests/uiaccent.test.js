'use strict';
const test = require('node:test');
const assert = require('node:assert');
const U = require('../uiaccent.js');

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const randHex = r => U.rgb2hex([r() * 255, r() * 255, r() * 255]);

test('Kontrast: bekannte Werte', () => {
  assert.ok(Math.abs(U.contrast('#000000', '#ffffff') - 21) < 1e-6);
  assert.ok(Math.abs(U.contrast('#777777', '#ffffff') - 4.48) < 0.02);
  assert.strictEqual(U.contrast('#ff3b1f', '#ff3b1f'), 1);
});

test('20 zufällige Paletten (fester Startwert): alle Textpaare >= 4,5 hell und dunkel', () => {
  const r = rng(20261116); let farbig = 0, min = Infinity;
  for (let i = 0; i < 20; i++) {
    const n = 2 + Math.floor(r() * 6), cols = []; for (let k = 0; k < n; k++) cols.push(randHex(r));
    const t = U.compute(cols); if (!t) continue; farbig++;
    const m = U.minContrast(t); min = Math.min(min, m);
    assert.ok(U.contrast(t.onAccent, t.accent) >= 4.5, 'Text auf Akzent ' + cols);
    U.PAPER.l.forEach(p => assert.ok(U.contrast(t.textL, p) >= 4.5, 'hell ' + cols));
    U.PAPER.d.forEach(p => assert.ok(U.contrast(t.textD, p) >= 4.5, 'dunkel ' + cols));
    assert.ok(U.contrast(t.onInkL, U.INK.l) >= 4.5 && U.contrast(t.onInkD, U.INK.d) >= 4.5, 'auf Tinte ' + cols);
  }
  assert.ok(farbig >= 15, 'genug farbige Fälle: ' + farbig);
  assert.ok(min >= 4.5);
});

test('alle Farbtöne (0..350 Grad) und Sättigungen: Mindestkontrast gehalten', () => {
  for (let h = 0; h < 360; h += 10) for (const s of [0.3, 0.6, 1]) {
    const t = U.derive(h, s); assert.ok(U.minContrast(t) >= 4.5, 'h=' + h + ' s=' + s + ' min=' + U.minContrast(t));
  }
});

test('Graue und 1-Bit-Paletten ergeben null (Standard-Signalrot)', () => {
  assert.strictEqual(U.compute(['#141210', '#efeae0']), null);
  assert.strictEqual(U.compute(['#000000', '#ffffff']), null);
  assert.strictEqual(U.compute(['#000000', '#555555', '#aaaaaa', '#ffffff']), null);
  assert.strictEqual(U.compute([]), null);
  assert.strictEqual(U.compute(null), null);
});

test('Auswahl: farbigste Farbe gewinnt, Ton bleibt erhalten', () => {
  const p = U.pick(['#141210', '#0078bf', '#efeae0']);
  assert.strictEqual(p.color, '#0078bf');
  const t = U.compute(['#141210', '#0078bf', '#efeae0']);
  const h = U.rgb2hsl(U.hex2rgb(t.accent))[0]; assert.ok(Math.abs(h - U.rgb2hsl(U.hex2rgb('#0078bf'))[0]) < 6);
  assert.strictEqual(U.pick(['#ff48b0', '#0078bf', '#ffe800', '#1c1b1a']).color !== undefined, true);
});

test('deterministisch', () => {
  const c = ['#2d1b69', '#ff6ad5', '#c774e8', '#94d0ff'];
  assert.deepStrictEqual(U.compute(c), U.compute(c.slice()));
});
