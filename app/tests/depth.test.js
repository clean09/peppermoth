'use strict';
/* DotLab Phase 5 I2 - Tests der Tiefen-/Parallaxe-Logik (reine Funktionen). Aufruf: node --test tests/depth.test.js */
const test = require('node:test');
const assert = require('node:assert');
const D = require('../depth.js');

test('normalize: Standardwerte, Grenzen, Ebenenzahl nur 2 oder 3', () => {
  assert.deepStrictEqual(D.normalize(undefined), { on: false, amt: 0.5, layers: 2, auto: true, mouse: true });
  assert.deepStrictEqual(D.normalize({ on: 1, amt: 9, layers: 3, auto: false, mouse: false }), { on: true, amt: 1, layers: 3, auto: false, mouse: false });
  assert.strictEqual(D.normalize({ amt: -1 }).amt, 0);
  assert.strictEqual(D.normalize({ layers: 4 }).layers, 2);
  assert.strictEqual(D.normalize({ amt: NaN }).amt, 0.5);
});

test('isActive: nur mit Schalter, Maske und Bild/Video', () => {
  assert.strictEqual(D.isActive({ on: true }, true, 'image'), true);
  assert.strictEqual(D.isActive({ on: true }, true, 'video'), true);
  assert.strictEqual(D.isActive({ on: true }, false, 'image'), false);
  assert.strictEqual(D.isActive({ on: true }, true, 'gen'), false);
  assert.strictEqual(D.isActive({ on: false }, true, 'image'), false);
  assert.strictEqual(D.isActive(undefined, true, 'image'), false);
});

test('geometry: Motiv und Hintergrund wandern gegeneinander, Mitte = kein Versatz', () => {
  const g0 = D.geometry({ amt: 1 }, 0, 0);
  assert.strictEqual(g0.fg[0] + 0, 0); assert.strictEqual(g0.far[1] + 0, 0);
  const g = D.geometry({ amt: 1, layers: 2 }, 1, 0);
  assert.ok(g.fg[0] < 0 && g.far[0] > 0, 'Motiv gegen die Maus, ferner Hintergrund mit der Maus');
  assert.ok(Math.abs(g.fg[0]) > Math.abs(g.far[0]), 'nahe Ebene wandert weiter');
  assert.ok(Math.abs((g.far[0] - g.fg[0]) - D.K) < 1e-12, 'Relativversatz = K * Wirkung');
  assert.deepStrictEqual(g.near, g.far, 'bei 2 Ebenen ist der untere Hintergrund gleich dem fernen');
  const g3 = D.geometry({ amt: 1, layers: 3 }, 1, 0);
  assert.ok(g3.near[0] < g3.far[0] && g3.n3);
});

test('geometry: Wirkung 0 = kein Versatz; Versatz waechst mit der Wirkung', () => {
  const z = D.geometry({ amt: 0 }, 1, 1);
  assert.strictEqual(Math.abs(z.fg[0]) + Math.abs(z.fg[1]), 0);
  const a = D.geometry({ amt: 0.25 }, 1, 0), b = D.geometry({ amt: 0.5 }, 1, 0);
  assert.ok(Math.abs(b.fg[0]) > Math.abs(a.fg[0]));
});

test('Vergroesserung Z haelt jeden Zugriff im Bild (keine Luecken am Rand)', () => {
  for (const amt of [0, 0.3, 0.5, 1]) for (const layers of [2, 3]) for (const px of [-1, 0, 1]) for (const py of [-1, 0, 1]) {
    const g = D.geometry({ amt, layers }, px, py);
    for (const [name, d] of [['fg', g.fg], ['far', g.far], ['near', g.near]]) {
      for (const uv of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]]) {
        const l = D.look(uv, d, g.Z);
        assert.ok(l[0] >= -1e-9 && l[0] <= 1 + 1e-9 && l[1] >= -1e-9 && l[1] <= 1 + 1e-9, name + ' amt ' + amt + ' p ' + px + ',' + py + ' uv ' + uv + ' -> ' + l);
      }
    }
  }
});

test('pixelShift: Zahlenbeispiel 1280 px, Wirkung 0,5, Maus ganz rechts', () => {
  const s = D.pixelShift({ amt: 0.5 }, 1280, 1);
  assert.ok(Math.abs(s.rel - 0.05 * 0.5 * 1280) < 1e-9);   // 32 px
  assert.ok(s.fg < 0 && s.far > 0);
});

test('grad: oben 0, unten 1, stetig steigend', () => {
  assert.strictEqual(D.grad(1), 0); assert.strictEqual(D.grad(0), 1);
  let last = -1; for (let y = 1; y >= 0; y -= 0.05) { const v = D.grad(y); assert.ok(v >= last - 1e-12); last = v; }
});

test('bgDisp: bei 3 Ebenen wandert der Hintergrund unten anders als oben, bei 2 Ebenen gleich', () => {
  const g3 = D.geometry({ amt: 1, layers: 3 }, 1, 0), g2 = D.geometry({ amt: 1, layers: 2 }, 1, 0);
  assert.notStrictEqual(D.bgDisp(g3, 0.05)[0], D.bgDisp(g3, 0.95)[0]);
  assert.strictEqual(D.bgDisp(g2, 0.05)[0], D.bgDisp(g2, 0.95)[0]);
});

test('step: Maus gewinnt, danach Eigenbewegung; reduced-motion = keine Eigenbewegung; hold friert ein', () => {
  const d = { on: true, amt: 0.5, layers: 2, auto: true, mouse: true };
  D.setPose(null);
  D.mouse(1, 0, 1000);
  for (let i = 0; i < 60; i++) D.step(d, 1 / 60, 1000 + i * 16);
  assert.ok(D.pose.x > 0.9, 'folgt der Maus: ' + D.pose.x);
  const t0 = 1000 + D.IDLE_MS + 5000; let moved = 0;
  for (let i = 0; i < 120; i++) if (D.step(d, 1 / 60, t0 + i * 16)) moved++;
  assert.ok(moved > 60, 'Eigenbewegung bewegt: ' + moved);
  D.setPose(null); D.pose.x = 0.8;
  for (let i = 0; i < 600; i++) D.step(d, 1 / 60, t0 + 1e6 + i * 16, true);
  assert.strictEqual(D.pose.x, 0); assert.strictEqual(D.pose.y, 0);
  assert.strictEqual(D.step(d, 1 / 60, t0 + 2e6, true), false);
  D.mouse(-1, 0.5, 5e6); for (let i = 0; i < 60; i++) D.step(d, 1 / 60, 5e6 + i * 16, true);
  assert.ok(D.pose.x < -0.9, 'Maus wirkt auch bei reduced motion');
  D.setPose(null); D.mouse(1, 1, 7e6); for (let i = 0; i < 60; i++) D.step({ auto: false, mouse: false }, 1 / 60, 7e6 + i * 16);
  assert.strictEqual(D.pose.x, 0, 'mouse:false ignoriert die Maus');
  D.setPose(0.3, 0.2); assert.strictEqual(D.step(d, 0.1, 9e6), false); assert.strictEqual(D.pose.x, 0.3);
  D.setPose(null);
});

test('fromRect: Mitte = 0, rechts oben = (1, 1), ausserhalb geklemmt', () => {
  const r = { left: 100, top: 50, width: 200, height: 100 };
  const m = D.fromRect(r, 200, 100); assert.strictEqual(Math.abs(m[0]) + Math.abs(m[1]), 0);
  assert.deepStrictEqual(D.fromRect(r, 300, 50), [1, 1]);
  assert.deepStrictEqual(D.fromRect(r, 900, 900), [1, -1]);
});

test('attach schreibt die Blickposition in den Zustand; setPose(null) setzt zurueck', () => {
  D.setPose(0.25, -0.5); const d = D.attach({ on: true }); assert.strictEqual(d.px, 0.25); assert.strictEqual(d.py, -0.5); D.setPose(null);
  assert.strictEqual(D.attach({}).px, 0);
});

test('packMask / unpackMask: Rundreise, falsche Laenge/Text -> null', () => {
  const data = new Uint8Array(40 * 25); for (let i = 0; i < data.length; i++) data[i] = (i * 7) & 255;
  const p = D.packMask({ data, w: 40, h: 25 }), back = D.unpackMask(JSON.parse(JSON.stringify(p)));
  assert.strictEqual(back.w, 40); assert.strictEqual(back.h, 25); assert.deepStrictEqual(Array.from(back.data), Array.from(data));
  assert.strictEqual(D.packMask({ data: new Uint8Array(5), w: 40, h: 25 }), null);
  assert.strictEqual(D.packMask(null), null);
  assert.strictEqual(D.unpackMask({ w: 40, h: 26, b64: p.b64 }), null);
  assert.strictEqual(D.unpackMask({ w: 4, h: 4, b64: '%%%' }), null);
  assert.strictEqual(D.unpackMask(undefined), null);
});

test('wantsFrames: aus = nie; an mit Eigenbewegung = ja; ohne Eigenbewegung in Ruhe = nein', () => {
  D.setPose(null);
  assert.strictEqual(D.wantsFrames({ on: false }, 0, false), false);
  assert.strictEqual(D.wantsFrames({ on: true, auto: true }, 1e9, false), true);
  assert.strictEqual(D.wantsFrames({ on: true, auto: true }, 1e9, true), false);
  assert.strictEqual(D.wantsFrames({ on: true, auto: false, mouse: false }, 1e9, false), false);
});
