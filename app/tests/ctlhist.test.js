'use strict';
const test = require('node:test'), assert = require('node:assert');
const H = require('../ctlhist.js'), T = require('../autotone.js');
const flat = () => new Uint32Array(256).fill(10);

test('Tonwerte: Umrechnung wie der Shader', () => {
  const v = H.defaults();
  assert.strictEqual(H.levelOut(100, v), 100);
  assert.strictEqual(H.levelOut(0, Object.assign(H.defaults(), { black: 50, white: 200 })), 0);
  assert.strictEqual(H.levelOut(255, Object.assign(H.defaults(), { black: 50, white: 200 })), 255);
  assert.ok(Math.abs(H.levelOut(125, Object.assign(H.defaults(), { black: 50, white: 200 })) - 127.5) < 1e-9);
  assert.ok(H.levelOut(100, Object.assign(H.defaults(), { gamma: 2 })) > 100, 'Gamma > 1 hellt auf');
  assert.strictEqual(H.levelOut(255, Object.assign(H.defaults(), { outBlack: 20, outWhite: 200 })), 200);
  assert.strictEqual(H.levelOut(0, Object.assign(H.defaults(), { outBlack: 20, outWhite: 200 })), 20);
});

test('Tonwerte: Histogramm nach der Umrechnung behaelt die Summe', () => {
  const h = flat(), sum = a => Array.from(a).reduce((s, x) => s + x, 0);
  const id = H.applyLevels(h, H.defaults()); assert.deepStrictEqual(Array.from(id), Array.from(h));
  const r = H.applyLevels(h, { black: 60, white: 180, gamma: 1.4, outBlack: 10, outWhite: 240 });
  assert.strictEqual(sum(r), sum(h));
  assert.ok(r[10] > 100 && r[240] > 100, 'abgeschnittene Stufen sammeln sich an den Ausgabe-Enden');
  assert.strictEqual(r[5], 0); assert.strictEqual(r[250], 0);
});

test('Tonwerte: Mitte-Marke und Gamma sind umkehrbar', () => {
  const v = Object.assign(H.defaults(), { black: 20, white: 220 });
  assert.ok(Math.abs(H.midInput(v) - 120) < 1e-9, 'Gamma 1: Mitte der Strecke');
  for (const g of [0.5, 0.8, 1, 1.7, 2.6]) { const w = Object.assign({}, v, { gamma: g }); assert.ok(Math.abs(H.gammaFromMid(H.midInput(w), 20, 220) - g) < 0.011, 'gamma ' + g); }
  assert.strictEqual(H.gammaFromMid(20, 20, 220), 3, 'ganz links = Obergrenze');
  assert.strictEqual(H.gammaFromMid(220, 20, 220), 0.3);
  assert.ok(H.midInput(Object.assign({}, v, { gamma: 2 })) < 120, 'hellere Mitte liegt weiter links');
});

test('Tonwerte: Marken halten Grenzen und Mindestabstand', () => {
  const v = Object.assign(H.defaults(), { black: 50, white: 150 });
  assert.strictEqual(H.setMark(v, 'black', 400).black, 150 - H.GAP);
  assert.strictEqual(H.setMark(v, 'black', 300).black, 146);
  assert.strictEqual(H.setMark(H.defaults(), 'black', 300).black, 200, 'Reglergrenze 200');
  assert.strictEqual(H.setMark(v, 'white', 0).white, 55);
  assert.strictEqual(H.setMark(H.defaults(), 'white', 0).white, 55);
  assert.strictEqual(H.setMark(v, 'gamma', 9).gamma, 3);
  assert.strictEqual(H.setMark(v, 'outBlack', 999).outBlack, 255 - H.GAP);
  assert.strictEqual(H.setMark(v, 'outWhite', -5).outWhite, 0 + H.GAP);
  assert.strictEqual(H.setMark(v, 'black', 12.6).black, 13);
  const w = H.setMark(v, 'mid', H.midInput(Object.assign({}, v, { gamma: 1.5 })));
  assert.strictEqual(w.gamma, 1.5); assert.strictEqual(v.gamma, 1, 'Eingabe bleibt unveraendert');
});

test('Tonwerte: Saeulenhoehen, naechste Marke, Pfeile', () => {
  const h = new Uint32Array(256); for (let i = 1; i < 100; i++) h[i] = 100; h[0] = 100000; h[100] = 400; h[101] = 900; h[200] = 100;
  const n = H.normalize(h);
  assert.ok(Array.from(n).every(x => x >= 0 && x <= 1)); assert.strictEqual(n[0], 1); assert.ok(n[101] > n[100] && n[100] > n[200] && n[200] > 0 && n[150] === 0);
  assert.strictEqual(H.normalize(new Uint32Array(256)).reduce((s, x) => s + x, 0), 0);
  const v = Object.assign(H.defaults(), { black: 20, white: 230 });
  assert.strictEqual(H.nearestMark(10, v, ['black', 'mid', 'white']), 'black');
  assert.strictEqual(H.nearestMark(240, v, ['black', 'mid', 'white']), 'white');
  assert.strictEqual(H.nearestMark(120, v, ['black', 'mid', 'white']), 'mid');
  assert.strictEqual(H.nudgeMark(v, 'black', 1, false).black, 21);
  assert.strictEqual(H.nudgeMark(v, 'white', -1, true).white, 220);
  assert.strictEqual(H.nudgeMark(v, 'mid', 1, false).gamma, 1.01);
  assert.strictEqual(H.nudgeMark(v, 'mid', -1, true).gamma, 0.9);
});

test('Tonwerte: Auto nutzt die Perzentile aus autotone.js', () => {
  const h = new Uint32Array(256); for (let i = 10; i < 81; i++) h[i] = 10;
  const r = H.autoValues(h, H.defaults(), T), ref = T.autoLevels(h);
  assert.deepStrictEqual([r.black, r.white, r.gamma], [ref.black, ref.white, ref.gamma]);
  assert.strictEqual(r.outBlack, 0);
  const one = new Uint32Array(256); one[128] = 50;
  assert.strictEqual(H.autoValues(one, H.defaults(), T), null);
  assert.strictEqual(H.autoValues(h, H.defaults(), null), null);
});
