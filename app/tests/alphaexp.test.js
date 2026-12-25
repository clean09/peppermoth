'use strict';
const test = require('node:test'), assert = require('node:assert');
const A = require('../alphaexp.js'), S = require('../screencap.js');
test('Transparenz: Alpha aus der Maske (GL-Zeilenfolge unten nach oben), umkehrbar', () => {
  const W = 2, H = 2, px = new Uint8Array(W * H * 4);   /* unten links (GL-Zeile 0) = 255, oben rechts (GL-Zeile 1, x=1) = 128 */
  px[0] = 255; px[(1 * W + 1) * 4] = 128;
  const a = A.alphaFromMask(px, W, H, false);
  assert.deepStrictEqual(Array.from(a), [0, 128, 255, 0]);   /* oben: [0,128], unten: [255,0] */
  assert.deepStrictEqual(Array.from(A.alphaFromMask(px, W, H, true)), [255, 127, 0, 255]);
  const d = new Uint8ClampedArray(16).fill(200); A.putAlpha(d, a);
  assert.deepStrictEqual([d[3], d[7], d[11], d[15], d[0]], [0, 128, 255, 0, 200]);
});
test('Transparenz: nur PNG und WebP, Wahl zu Maske', () => {
  assert.ok(A.formatHasAlpha('png') && A.formatHasAlpha('webp') && !A.formatHasAlpha('jpg'));
  assert.strictEqual(A.spec('off'), null); assert.strictEqual(A.spec(undefined), null);
  assert.deepStrictEqual(A.spec('subject', true), { src: 'subject', inv: true, soft: 0 });
});
test('Bildschirm als Quelle: Anfrage, Fehlertexte, Verfuegbarkeit', () => {
  assert.strictEqual(S.constraints().audio, false);
  assert.strictEqual(S.classify({ name: 'NotAllowedError' }).abort, true); assert.strictEqual(S.classify({ name: 'AbortError' }).abort, true);
  assert.strictEqual(S.classify({ name: 'NotFoundError' }).abort, false); assert.ok(/nicht/.test(S.classify({ name: 'TypeError' }).text));
  assert.strictEqual(S.available({}), false); assert.strictEqual(S.available({ mediaDevices: { getDisplayMedia() {} } }), true);
  assert.strictEqual(S.isScreen({ kind: 'cam', name: 'bildschirm' }), true); assert.strictEqual(S.isScreen({ kind: 'cam', name: 'webcam' }), false);
});
