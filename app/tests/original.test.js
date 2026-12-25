'use strict';
/* Leisten A - Tests von original.js: neues Bild startet unveraendert, eigene Arbeit bleibt. Aufruf: node --test tests/original.test.js */
const test = require('node:test'), assert = require('node:assert');
const O = require('../original.js');
const def = () => ({
  src: { kind: 'image' }, frame: { aspect: 'orig', ox: 0 }, layers: [], zones: [],
  style: { mode: 'raster', px: 2, algo: 'bayer8' }, col: { key: 'bw', mode: 'luma', colors: ['#141210', '#efeae0'] },
  adj: { contrast: 0 }, fx: [], mod: {}, keys: {}, anim: { play: true }
});
const clone = o => JSON.parse(JSON.stringify(o));

test('unberuehrter Zustand: Quelle, Ausschnitt und Ebenen zaehlen nicht als Gestaltung', () => {
  const S = clone(def()); S.src.kind = 'video'; S.frame.ox = 0.3; S.layers.push({ uid: 1 }); S.anim.play = false;
  assert.strictEqual(O.untouched(S, def()), true);
});
test('jede eigene Einstellung macht den Zustand beruehrt', () => {
  const edits = [S => { S.style.mode = 'halftone'; }, S => { S.style.px = 3; }, S => { S.col.colors[0] = '#000000'; }, S => { S.adj.contrast = 5; }, S => { S.fx.push({ id: 'grain' }); }, S => { S.mod['adj.contrast'] = {}; }];
  edits.forEach((f, i) => { const S = clone(def()); f(S); assert.strictEqual(O.untouched(S, def()), false, 'Eingriff ' + i); });
});
test('onSource: Bild, Video, Kamera starten im Original; Erzeuger und Generator nicht', () => {
  ['image', 'video', 'cam'].forEach(k => { const S = clone(def()); assert.strictEqual(O.onSource(S, def(), k), true); assert.deepStrictEqual([S.style.mode, S.style.px, S.col.mode], ['none', 1, 'original']); });
  ['gen', 'make'].forEach(k => { const S = clone(def()); assert.strictEqual(O.onSource(S, def(), k), false); assert.strictEqual(S.style.mode, 'raster'); });
});
test('onSource: eigene Arbeit bleibt beim Ersetzen der Quelle, auch ein wiederhergestellter Autosave mit Stil', () => {
  const S = clone(def()); S.style.mode = 'ascii'; S.fx.push({ id: 'vhs' });
  assert.strictEqual(O.onSource(S, def(), 'image'), false); assert.strictEqual(S.style.mode, 'ascii'); assert.strictEqual(S.fx.length, 1);
});
test('zweites Bild nach dem Original-Start: kein weiterer Eingriff, Zustand bleibt Original', () => {
  const S = clone(def()); O.onSource(S, def(), 'image');
  assert.strictEqual(O.onSource(S, def(), 'image'), false); assert.strictEqual(S.style.mode, 'none');
});
test('fresh (Neues Projekt) liefert Original und aendert die Vorlage nicht', () => {
  const d = def(), f = O.fresh(d);
  assert.deepStrictEqual([f.style.mode, f.col.mode], ['none', 'original']); assert.strictEqual(d.style.mode, 'raster');
});
test('Reste der Normalisierung in gefuellten Objekten zaehlen nicht, in mod/fx schon', () => {
  const d = Object.assign(def(), { weather: { id: 'none', str: 0.5 } }), S = clone(d); S.weather.swarm = { on: false };
  assert.strictEqual(O.untouched(S, d), true);
  S.mod['x'] = {}; assert.strictEqual(O.untouched(S, d), false);
});
test('leaveOriginal: Raster und Diffusion bekommen die Palette zurueck, andere Stile und fremde Zuordnungen bleiben', () => {
  const S = clone(def()); O.apply(S);
  assert.strictEqual(O.leaveOriginal(S, 'halftone'), false); assert.strictEqual(S.col.mode, 'original');
  assert.strictEqual(O.leaveOriginal(S, 'raster'), true); assert.strictEqual(S.col.mode, 'luma');
  assert.strictEqual(O.leaveOriginal(S, 'ed'), false);
  const T = clone(def()); O.apply(T); assert.strictEqual(O.leaveOriginal(T, 'ed'), true);
});
