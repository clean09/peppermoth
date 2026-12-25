'use strict';
/* Stufe 10 B: Teilchen (particles.js): Determinismus, Hindernis-Tabelle, Schneehoehe, Schwarm */
const test = require('node:test'), assert = require('assert');
const DP = require('../particles.js');
const still = () => [0.3, 0.05], DR = (t = 2) => DP.driftField(still, 1.6, t, 1);
const RAIN = { kind: 'rain', n: 300, speed: 1.8, len: 0.06, alpha: 0.6, sd: 3 }, SNOW = { kind: 'snow', n: 200, speed: 0.1, size: 0.005, alpha: 0.9, sd: 3, accum: true };
const box = (x0, x1, y0, gw = 160, gh = 100) => { const m = new Uint8Array(gw * gh); for (let y = y0; y < gh; y++) for (let x = x0; x < x1; x++) m[y * gw + x] = 1; return DP.obstacleFromMask(m, gw, gh, 'k'); };

test('Teilchen: gleiche Zeit gleiches Ergebnis, andere Zeit anderes', () => {
  const a = DP.fall(RAIN, 3.3, 1.6, DR(3.3), null, null), b = DP.fall(RAIN, 3.3, 1.6, DR(3.3), null, null), c = DP.fall(RAIN, 3.4, 1.6, DR(3.4), null, null);
  assert.deepStrictEqual(a.d, b.d); assert.notDeepStrictEqual(a.d, c.d);
  assert.ok(a.d.length / 6 > 250);
});
test('Staerke stetig: mehr n = mehr Teilchen, die ersten bleiben gleich', () => {
  const n1 = DP.fall(Object.assign({}, RAIN, { n: 100 }), 2, 1.6, DR(), null, null), n2 = DP.fall(Object.assign({}, RAIN, { n: 100.5 }), 2, 1.6, DR(), null, null), n3 = DP.fall(Object.assign({}, RAIN, { n: 200 }), 2, 1.6, DR(), null, null);
  const c1 = n1.d.length / 6, c2 = n2.d.length / 6, c3 = n3.d.length / 6;
  assert.ok(c2 >= c1 && c2 - c1 <= 3, c1 + ' ' + c2); assert.ok(c3 > c2 * 1.6);
  assert.deepStrictEqual(n1.d.slice(0, 60), n3.d.slice(0, 60));
});
test('Wind verschiebt Tropfen stetig: Teilchenort aendert sich nur wenig bei kleiner Zeitaenderung', () => {
  const W = (x, y, t) => [0.5 + 0.4 * Math.sin(t), 0];
  const p = t => DP.fall(RAIN, t, 1.6, DP.driftField(W, 1.6, t, 1), null, null).d;
  const a = p(5), b = p(5.01), ds = [];
  for (let i = 0; i < Math.min(a.length, b.length); i += 6) ds.push(Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1])));
  ds.sort((x, y) => x - y);   /* ausser Wiedergeburt und Ringrand (Sprung ausserhalb des Bildes) bewegt sich alles nur wenig */
  assert.ok(ds[Math.floor(ds.length * 0.93)] < 0.05, 'Sprung ' + ds[Math.floor(ds.length * 0.93)]);
});
test('Hindernis-Tabelle: erste Maskenzeile von oben je Spalte', () => {
  const ob = box(60, 100, 40);
  assert.ok(Math.abs(ob.top[70] - 0.4) < 1e-6); assert.strictEqual(ob.top[10], 9); assert.ok(ob.any && Math.abs(ob.minTop - 0.4) < 1e-6);
  assert.strictEqual(DP.obstacleFromMask(new Uint8Array(160 * 100), 160, 100).any, false);
});
test('Regen endet am Hindernis und spritzt; keine Tropfen unterhalb der Oberkante in der Spalte', () => {
  const ob = box(60, 100, 40); let splash = 0;
  for (let t = 1; t < 4; t += 0.37) {
    const r = DP.fall(RAIN, t, 1.6, DR(t), ob, null); splash += r.s.length / 4;
    for (let i = 0; i < r.d.length; i += 6) { const x = r.d[i], y = r.d[i + 1]; if (x > 0.4 && x < 0.6) assert.ok(y < 0.4 + 0.02, 'Tropfen im Hindernis y=' + y); }
  }
  assert.ok(splash > 0);
});
test('Schnee: Hoehe monoton in t und gedeckelt, nur auf Flaechen mit Hindernis', () => {
  const ob = box(60, 100, 40), prof = DP.snowProfile(ob, 1, 0.6, 1.6);
  assert.ok(prof[80] > 0 && prof[10] === 0);
  let last = 0; for (let t = 0; t < 400; t += 1) { const g = DP.snowG(t, 0.6); assert.ok(g >= last - 1e-12 && g <= 1); last = g; }
  assert.ok(last > 0.99 && DP.snowG(0, 0.6) < DP.snowG(10, 0.6));
  const cap = Math.max(...prof); assert.ok(cap < 0.06, 'Deckel ' + cap);
  const rs = DP.fall(SNOW, 8, 1.6, DR(8), ob, { prof, g: DP.snowG(8, 0.6) });
  for (let i = 0; i < rs.d.length; i += 6) { const x = rs.d[i]; if (x > 0.42 && x < 0.58) assert.ok(rs.d[i + 1] < 0.41, 'Flocke im Hindernis'); }
});
test('Mindestgroesse nach Stil', () => {
  assert.strictEqual(DP.cellPx({ mode: 'halftone', ht: { cell: 10 } }, 0.5), 5); assert.strictEqual(DP.cellPx({ mode: 'none' }, 1), 0); assert.strictEqual(DP.cellPx({ mode: 'raster', px: 3 }, 2), 6);
});
const mk = (kind, mode, ob, key) => DP.swarmNew({ n: 60, kind, mode, sd: 2 }, 1.6, ob, null, key || 'k');
test('Schwarm: zweimal gleiche Zeit gleich, auch nach Sprung rueckwaerts und vorwaerts', () => {
  const sim = mk('vogel', 'avoid', box(60, 100, 30)), a = Array.from(DP.swarmAt(sim, 7.37));
  DP.swarmAt(sim, 25.2); DP.swarmAt(sim, 1.1); const b = Array.from(DP.swarmAt(sim, 7.37)); assert.deepStrictEqual(a, b);
  const sim2 = mk('vogel', 'avoid', box(60, 100, 30)); assert.deepStrictEqual(a, Array.from(DP.swarmAt(sim2, 7.37)));   /* frische Simulation gleich */
  assert.notDeepStrictEqual(a, Array.from(DP.swarmAt(sim, 7.9)));
  const s = DP.swarmAt(sim, 3); for (let i = 0; i < 60; i++) { assert.ok(s[i * 4] > -0.2 && s[i * 4] < 1.8 && s[i * 4 + 1] > -0.2 && s[i * 4 + 1] < 1.2); }
});
test('Schwarm: nach 60 s wiederholt sich der Abschnitt, N gedeckelt', () => {
  assert.strictEqual(DP.swarmTime(10), 10); assert.strictEqual(DP.swarmTime(75), 45); assert.ok(DP.swarmTime(1e6) <= 60);
  assert.strictEqual(DP.swarmNew({ n: 9999, kind: 'falter', mode: 'avoid', sd: 1 }, 1.6, null, null, 'k').n, 240);
});
test('Schwarm: weicht dem Hindernis aus bzw. sammelt sich daran', () => {
  const ob = box(55, 105, 25);
  const run = (mode, o) => {
    const sim = DP.swarmNew({ n: 120, kind: 'falter', mode, sd: 4 }, 1.6, o, null, mode + (o ? 'o' : 'f')); let inside = 0, close = 0, n = 0;
    for (let t = 10; t < 40; t += 3) { const s = DP.swarmAt(sim, t); for (let i = 0; i < 120; i++) { const x = s[i * 4] / 1.6, y = s[i * 4 + 1]; n++; if (x > 0.34 && x < 0.66 && y > 0.25) inside++; if (x > 0.2 && x < 0.8 && y > 0.1) close++; } }
    return [inside / n, close / n];
  };
  const av = run('avoid', ob), fr = run('avoid', null), ga = run('gather', ob);
  assert.ok(av[0] < fr[0] * 0.5, 'ausweichen ' + av[0] + ' frei ' + fr[0]);
  assert.ok(ga[1] > av[1] * 1.3, 'sammeln ' + ga[1] + ' ausweichen ' + av[1]);
});
