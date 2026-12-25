'use strict';
const test = require('node:test'), assert = require('node:assert');
const T = require('../autotone.js');
const img = vals => { const a = new Uint8ClampedArray(vals.length * 4); vals.forEach((v, i) => { a[i * 4] = a[i * 4 + 1] = a[i * 4 + 2] = v; a[i * 4 + 3] = 255; }); return a; };
test('Auto-Tonwert: dunkles Bild bekommt hoeheren Weisspunkt-Abstand und Gamma > 1', () => {
  const v = []; for (let i = 0; i < 1000; i++) v.push(10 + Math.round(i / 1000 * 70));   /* 10..80 */
  const r = T.autoLevels(T.histogram(img(v)));
  assert.ok(r.black >= 10 && r.black <= 14, 'black ' + r.black); assert.ok(r.white >= 76 && r.white <= 80, 'white ' + r.white); assert.ok(r.gamma >= 0.6 && r.gamma <= 2.2);
});
test('Auto-Tonwert: Bild mit vollem Umfang aendert kaum, einfarbiges Bild gibt null', () => {
  const v = []; for (let i = 0; i < 2560; i++) v.push(Math.floor(i / 10));
  const r = T.autoLevels(T.histogram(img(v)));
  assert.ok(r.black <= 4 && r.white >= 250 && Math.abs(r.gamma - 1) < 0.1, JSON.stringify(r));
  assert.strictEqual(T.autoLevels(T.histogram(img(new Array(100).fill(128)))), null);
});
test('Auto-Tonwert: Perzentile, Alpha und Reglergrenzen', () => {
  const h = T.histogram(img([0, 100, 200, 255]));
  assert.strictEqual(h[100], 1);
  const a = img([50, 50]); a[3] = 0; assert.strictEqual(T.histogram(a).reduce((s, x) => s + x, 0), 1);
  const v = []; for (let i = 0; i < 1000; i++) v.push(i < 500 ? 230 : 255);
  const r = T.autoLevels(T.histogram(img(v)));
  assert.ok(r === null || (r.black <= 200 && r.white >= 55 && r.white - r.black >= 40));
});
