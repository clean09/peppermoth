'use strict';
/* Stufe 10 D: Reaktionen des Strausses (makereact.js), neue Kraftarten (Kegel, wandernder Ring), Distanzfeld des Konturflusses */
const test = require('node:test');
const assert = require('node:assert');
const M = require('../makers.js'); require('../makeflora.js');
const DF = require('../forces.js');
const RX = require('../makereact.js');
const CF = require('../contourflow.js');
const { DotData: D } = require('../data.js');

const W = 800, H = 1000;
const model = () => M.model('strauss', M.defaults('strauss'), 3, W, H);
const gust = over => DF.normItem(Object.assign({ type: 'cone', x: 0.05, y: 0.4, dx: 1, dy: 0, str: 0.9, gust: 0.5, spd: 0.8, wd: 0.9, soft: 0.3, rch: 1.9, ang: 0.7, t0: 1, dur: 4, sd: 3 }, over || {}), 0);
const FZ = (hold, items) => ({ F: DF.ensure({ on: false, beh: 'auto', hold, items: items || [] }), extra: [], extraAt: () => (items ? [] : [gust()]), sig: 's', aspect: W / H });   /* der Windstoß kommt wie beim Impuls als zeitlich begrenzte Kraft (extra) */

test('Ablösezeit: nie vor dem Windstoß, monoton in t, nur auf dem festen Raster', () => {
  const m = model(), fz = FZ(0.3);
  const t0 = RX.detachTimes(m, fz, W, H, 0.9);
  assert.ok(t0.every(x => x === null), 'vor dem Windstoß bleibt alles dran');
  let prev = 0;
  for (const t of [1.2, 1.6, 2, 3, 5, 9]) {
    const a = RX.detachTimes(m, fz, W, H, t), n = a.filter(x => x != null).length;
    assert.ok(n >= prev, 'Anzahl nimmt nicht ab'); prev = n;
    a.forEach(x => { if (x != null) { assert.ok(x <= t && x >= 1 - 1e-9); assert.ok(Math.abs(x / RX.DET.DT - Math.round(x / RX.DET.DT)) < 1e-9, 'auf dem 1/15-s-Raster'); } });
  }
  assert.ok(prev > 0, 'bei starkem Wind löst sich etwas');
});

test('gleiche Zeit gleiche Ablösung, auch nach Sprung vor und zurück und mit frischem Zwischenspeicher', () => {
  const m = model(), fz = FZ(0.3);
  const a = RX.detachTimes(m, fz, W, H, 6);
  RX.detachTimes(m, fz, W, H, 30); const mid = RX.detachTimes(m, fz, W, H, 2.2); const b = RX.detachTimes(m, fz, W, H, 6);
  assert.deepStrictEqual(a, b);
  assert.ok(mid.filter(x => x != null).length <= a.filter(x => x != null).length);
  const m2 = model(), c = RX.detachTimes(m2, FZ(0.3), W, H, 6);   /* anderes Modell-Objekt = leerer Zwischenspeicher */
  assert.deepStrictEqual(a, c);
  /* Sprung in einem Schritt = schrittweise */
  const m3 = model(), f3 = FZ(0.3); for (let t = 0; t <= 6; t += 0.5) RX.detachTimes(m3, f3, W, H, t);
  assert.deepStrictEqual(RX.detachTimes(m3, f3, W, H, 6), a);
});

test('Obergrenze: höchstens CAPF·(1−Halt) der lösbaren Teile; Halt 1 löst nichts', () => {
  const m = model(), n = RX.candidates(m).length;
  [0, 0.3, 0.6, 0.9].forEach(h => {
    const k = RX.detachTimes(m, FZ(h), W, H, 12).filter(x => x != null).length;
    assert.ok(k <= Math.floor(RX.DET.CAPF * (1 - h) * n + 1e-9), 'Halt ' + h + ': ' + k);
  });
  assert.strictEqual(RX.detachTimes(m, FZ(1), W, H, 12).filter(x => x != null).length, 0);
  assert.ok(n > 20 && RX.candidates(m).every(c => c.o.part === 'flower' || (c.o.part === 'leaf' && c.o.group >= 0)));
});

test('Flug: Teil bleibt am Boden liegen (Lage und Drehung ändern sich nach der Landung nicht mehr), nie unter der Bodenlinie', () => {
  const m = model(), fz = FZ(0.2);
  const d1 = RX.detach(m, fz, W, H, 3, 10), d2 = RX.detach(m, fz, W, H, 14, 10);
  assert.ok(d1 && d2 && d2.count >= d1.count);
  const id = d1.list[0].id, q1 = d1.pose(id), q2 = d2.pose(id), q3 = RX.detach(m, fz, W, H, 20, 10).pose(id);
  assert.ok(q2.landed && q3.landed);
  assert.ok(Math.abs(q2.x - q3.x) < 1e-9 && Math.abs(q2.y - q3.y) < 1e-9 && Math.abs(q2.rot - q3.rot) < 1e-9, 'liegt still');
  assert.ok(q2.y <= H - 3 + 1e-9 && q2.y >= m.vase.bottom - 0.04 * H, 'Bodenlinie: Fuß der Vase');
  /* Ruhelage nach der Landung: nahezu waagerecht (Drehung der Teilrichtung auf ein Vielfaches von π plus kleine Neigung) */
  const dir = d2.list[0].o.dir + q3.rot, r = ((dir % Math.PI) + Math.PI) % Math.PI, off = Math.min(r, Math.PI - r);
  assert.ok(off < 0.3, 'waagerecht liegend: ' + off);
  /* im Flug: Teil bewegt sich und liegt noch nicht */
  const tdz = d1.list[0].td, fly = RX.detach(m, fz, W, H, tdz + 0.2, 10).pose(id);
  assert.ok(!fly.landed);
});

test('Alle Teile ohne Kräfte und ohne Impulse: nichts löst sich', () => {
  const m = model(), fz = FZ(0.3, []); fz.F.on = false;
  assert.ok(RX.detachTimes(m, fz, W, H, 20).every(x => x === null));
  assert.strictEqual(RX.detach(m, fz, W, H, 20, 10), null);
});

test('Kriechfront: vom Treffpunkt durch die Stängel in die Blüten, bleibt stehen, verblasst', () => {
  const m = model(), net = RX.netOf(m), fo = m.foot;
  const ev = age => ({ x: fo.x / W, y: (fo.y - 40) / H, age, life: 4.3, col: '#ff3b1f', gain: 1 });
  const c0 = RX.crawlState(m, ev(0.01), W, H), c1 = RX.crawlState(m, ev(1.2), W, H), c2 = RX.crawlState(m, ev(2.4), W, H);
  const fl = m.parts.filter(o => o.part === 'flower').map(o => o.id);
  const sum = c => fl.reduce((a, id) => a + RX.partAmt(c, id), 0) / fl.length;
  assert.ok(c0.R < c1.R && c1.R < c2.R);
  assert.ok(sum(c0) < 0.01 && sum(c2) > 0.5 && sum(c2) >= sum(c1), 'Blüten färben sich erst spät: ' + [sum(c0), sum(c1), sum(c2)]);
  /* der Stengelfuß ist früher gefärbt als die Spitze: Abstand wächst nach oben */
  const st0 = m.parts[0], o0 = net.off[0], n = st0.pts.length / 2, dB = c1.d[o0], dT = c1.d[o0 + n - 1];
  assert.ok(dT > dB, 'Spitze liegt weiter vom Treffer als der Fuß');
  const lateAmt = RX.crawlState(m, ev(4.6), W, H).amt;
  assert.ok(lateAmt < 0.05, 'verblasst gegen Ende: ' + lateAmt);
  assert.ok(RX.stemSegs(c2, 0).length > 0);
  /* deterministisch */
  assert.deepStrictEqual(RX.crawlState(m, ev(1.2), W, H).R, c1.R);
});

test('neue Kraftarten Kegel und Ring: JS = Uniform-Satz, Band wandert, außerhalb des Winkels null', () => {
  const it = gust({ x: 0.2, y: 0.5, dx: 1, dy: 0 }), ring = DF.normItem({ type: 'ring', x: 0.5, y: 0.5, str: 0.8, spin: -1, spd: 0.75, wd: 0.35, soft: 0.2, rch: 1.5, t0: 0.5, dur: 3, sd: 9 }, 1);
  const F = DF.ensure({ on: true, items: [it, ring] }), pk = DF.pack(F), un = DF.unpack(pk.u);
  assert.strictEqual(un[0].type, 'cone'); assert.strictEqual(un[1].type, 'ring'); assert.ok(Math.abs(un[0].ang - 0.7) < 1e-6 && Math.abs(un[1].spd - 0.75) < 1e-6);
  for (const [x, y, t] of [[0.3, 0.5, 1.4], [0.6, 0.45, 2.0], [0.9, 0.5, 2.6], [0.5, 0.9, 1.8], [0.75, 0.5, 1.2]]) {
    const a = DF.fieldAt(F, x, y, t, { aspect: 1.6 }), b = DF.fieldFromPacked(pk.u, x, y, t, 1.6);
    assert.ok(Math.abs(a[0] - b[0]) < 2e-3 && Math.abs(a[1] - b[1]) < 2e-3, [x, y, t, a, b].join(' '));
  }
  const only = DF.ensure({ on: true, items: [it] }), at = (x, y, t) => Math.hypot(...DF.fieldAt(only, x, y, t, { aspect: 1.6 }));
  assert.strictEqual(at(0.3, 0.5, 0.5), 0, 'vor dem Auslösen');
  const t1 = at(0.4, 0.5, 1.4), t2 = at(0.4, 0.5, 3.4); assert.ok(t1 > 0.2 && t2 === 0 || t2 < t1, 'Band zieht vorbei: ' + [t1, t2]);
  assert.ok(at(0.45, 0.5, 1.7) > 0 && at(0.2, 0.95, 1.7) === 0, 'außerhalb des Öffnungswinkels keine Kraft');
  const peak = (xx) => { let m = 0; for (let t = 1; t < 5; t += 0.05) m = Math.max(m, at(xx, 0.5, t)); return m; };
  assert.ok(peak(0.35) > 0.3 && peak(0.9) > 0.3, 'die Front erreicht fernere Orte später, aber erreicht sie');
  const tFirst = xx => { for (let t = 1; t < 5; t += 0.02) if (at(xx, 0.5, t) > 0.05) return t; return 99; };
  assert.ok(tFirst(0.35) < tFirst(0.9), 'Front wandert nach außen');
  /* Ring: radial; nach außen (spin -1) auf der rechten Seite nach rechts, nach innen (spin 1) nach links */
  const R1 = DF.ensure({ on: true, items: [ring] }), R2 = DF.ensure({ on: true, items: [Object.assign({}, ring, { spin: 1 })] });
  let bestOut = 0, bestIn = 0; for (let t = 0.6; t < 2.5; t += 0.05) { bestOut = Math.max(bestOut, DF.fieldAt(R1, 0.8, 0.5, t, { aspect: 1.5 })[0]); bestIn = Math.min(bestIn, DF.fieldAt(R2, 0.8, 0.5, t, { aspect: 1.5 })[0]); }
  assert.ok(bestOut > 0.2 && bestIn < -0.2);
});

test('Konturfluss: Effekt in D.FX, Distanzfeld aus Maske (innen negativ, Stichproben), Kanten-Rückfall, Linienphase wandert', () => {
  const def = D.fxDef('konturfluss'); assert.ok(def && def.cat === 'Zeichnung');
  const d0 = D.fxDefaults('konturfluss'); def.params.forEach(p => { if (p.type === 'select') assert.ok(p.options.some(o => o[0] === d0[p.k])); else if (!p.type) assert.ok(d0[p.k] >= p.min && d0[p.k] <= p.max); });
  const w = 64, h = 48, m = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m[y * w + x] = Math.hypot(x - 32, y - 24) < 12 ? 255 : 0;
  const f = CF.fieldFromMask(m, w, h), at = (x, y) => f[y * w + x] * h;
  assert.ok(at(32, 24) < -8 && at(32 + 12, 24) < 1.5 && at(32 + 12, 24) > -1.5, 'innen negativ, an der Kante etwa 0');
  assert.ok(Math.abs(at(32 + 22, 24) - 10) < 1.2 && Math.abs(at(32, 24 + 20) - 8) < 1.2 && at(2, 2) > 15, 'außen ≈ Abstand zur Kante');
  assert.strictEqual(CF.fieldFromMask(new Uint8Array(w * h), w, h), null, 'leere Maske: kein Feld');
  const edge = new Float32Array(w * h); for (let y = 0; y < h; y++) edge[y * w + 20] = 1;
  const g = CF.fieldFromEdges(edge, w, h); assert.ok(g && Math.abs(g[10 * w + 30] * h - 10) < 1.5 && g[10 * w + 20] * h < 1.5);
  assert.strictEqual(CF.fieldFromEdges(new Float32Array(w * h), w, h), null);
  const p = { gap: 0.04, speed: 0.5, width: 0.4, dir: 'out' };
  const band = (d, t) => CF.bandAt(d, t, p);
  assert.strictEqual(band(0.02, 0), 1); assert.strictEqual(band(0.04, 0), 0, 'Linie nur um die Mitte der Periode');
  assert.strictEqual(band(0.02 + 0.5 * 0.04 * 1, 1), 1, 'Linie wandert in 1 s um Tempo·Abstand nach außen');
  assert.strictEqual(CF.bandAt(0.02, 0, Object.assign({}, p, { speed: 0.5, dir: 'in' })), 1); assert.strictEqual(CF.bandAt(0.02, 1, Object.assign({}, p, { dir: 'in' })), 0);
  assert.strictEqual(CF.bandAt(0.02, 3, Object.assign({}, p, { dir: 'along' })), 1, 'entlang: Linien stehen');
  assert.ok(CF.reachAt(0, 0.3) === 1 && CF.reachAt(0.3, 0.3) === 0 && CF.reachAt(-0.2, 0.3) < 1);
  const sil = CF.silhouette(new Uint8Array((() => { const a = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) { const x = i % w, y = (i / w) | 0, v = Math.hypot(x - 32, y - 24) < 10 ? 40 : 230; a[i * 4] = a[i * 4 + 1] = a[i * 4 + 2] = v; a[i * 4 + 3] = 255; } return a; })()), w, h);
  assert.strictEqual(sil[24 * w + 32], 255); assert.strictEqual(sil[0], 0);
});
