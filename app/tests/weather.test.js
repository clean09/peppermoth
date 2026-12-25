'use strict';
/* Stufe 10 B: Wetter (weather.js) */
const test = require('node:test'), assert = require('assert'), fs = require('fs'), path = require('path');
const DF = require('../forces.js'), DW = require('../weather.js');
const R0 = id => ({ weather: Object.assign(DW.defaults(), { id }), adj: { exposure: 0, sat: 1, temp: 0, contrast: 0 }, forces: DF.defaults() });

test('Standard und Normalisieren: alter Stand ohne swarm laedt', () => {
  const W = DW.ensure({ id: 'x', str: 7, seed: 0.2, obst: '', mode: '?' });
  assert.strictEqual(W.id, 'none'); assert.strictEqual(W.str, 1); assert.strictEqual(W.seed, 1); assert.strictEqual(W.obst, 'none'); assert.strictEqual(W.mode, 'avoid');
  assert.deepStrictEqual(W.swarm, DW.swarmDefaults());
  const V = DW.ensure({ id: 'regen', str: 0.5, seed: 1, obst: 'none', mode: 'gather', swarm: { on: true, kind: 'ufo', dens: 5, color: 'rot' } });
  assert.strictEqual(V.swarm.kind, 'falter'); assert.strictEqual(V.swarm.dens, 1); assert.strictEqual(V.swarm.color, '#efeae0');
});
test('Ohne Wetter aendert nichts den Zustand; needsAnim', () => {
  const R = R0('none'), c = JSON.stringify(R); DW.adjust(R, 1); assert.strictEqual(JSON.stringify(R), c);
  assert.strictEqual(DW.needsAnim({ weather: { id: 'none', str: 0.5 } }), false); assert.strictEqual(DW.needsAnim({ weather: { id: 'regen', str: 0.5 } }), true);
  assert.strictEqual(DW.needsAnim({ weather: { id: 'regen', str: 0 } }), false); assert.strictEqual(DW.needsAnim({ weather: { id: 'none', swarm: { on: true, dens: 0.4 } } }), true);
  assert.strictEqual(DW.needsAnim({}), false);
});
test('Jedes Wetter: Staerke 0 = nichts; Staerke wirkt stetig', () => {
  DW.KINDS.filter(k => k[0] !== 'none').forEach(k => {
    const p0 = DW.params({ id: k[0], str: 0 }); assert.strictEqual(p0.rain || p0.snow || p0.fog || p0.wind, null);
    const pa = DW.params({ id: k[0], str: 0.4 }), pb = DW.params({ id: k[0], str: 0.41 });
    ['rain', 'snow'].forEach(f => { if (pa[f]) { assert.ok(pb[f].n >= pa[f].n && pb[f].n - pa[f].n < 20); } });
    if (pa.fog) assert.ok(Math.abs(pb.fog.dens - pa.fog.dens) < 0.02);
    const wa = R0(k[0]); wa.weather.str = 0.4; const wb = R0(k[0]); wb.weather.str = 0.41; DW.adjust(wa, 0); DW.adjust(wb, 0);
    assert.ok(Math.abs(wa.adj.exposure - wb.adj.exposure) < 0.02 && Math.abs(wa.adj.sat - wb.adj.sat) < 0.02);
  });
});
test('Wind des Wetters kommt als Kraft in R.forces (nicht in S), Starr schaltet ab', () => {
  const R = R0('sturm'); R.weather.str = 0.8; DW.adjust(R, 0);
  assert.ok(R.forces.on && R.forces.items.length === 1 && R.forces.items[0].type === 'wind' && R.forces.items[0].str > 0.3);
  const v = DF.fieldAt(R.forces, 0.5, 0.5, 1, { aspect: 1.5 }); assert.ok(Math.hypot(v[0], v[1]) > 0.1);
  const R2 = R0('sturm'); R2.forces.beh = 'rigid'; DW.adjust(R2, 0); assert.strictEqual(R2.forces.items.length, 0);
  const R3 = R0('sturm'); R3.forces = { on: true, beh: 'auto', show: true, items: Array.from({ length: 8 }, (_, i) => DF.normItem(DF.newItem('wind', {}), i)) }; DW.adjust(R3, 0); assert.strictEqual(R3.forces.items.length, 8);
});
test('Licht: Regen dunkler, Schnee heller, Nebel weniger Kontrast', () => {
  const r = R0('regen'); r.weather.str = 1; DW.adjust(r, 0); assert.ok(r.adj.exposure < 0 && r.adj.sat < 1);
  const s = R0('schnee'); s.weather.str = 1; DW.adjust(s, 0); assert.ok(s.adj.exposure > 0);
  const n = R0('nebel'); n.weather.str = 1; DW.adjust(n, 0); assert.ok(n.adj.contrast < 0);
});
test('Blitze: deterministisch aus dem Startwert, abklingend, nur bei Gewitter', () => {
  let t0 = null; for (let t = 0; t < 60 && t0 == null; t += 0.02) if (DW.flashAt(1, t, 0.8) > 0.9) t0 = t;
  assert.ok(t0 != null); assert.strictEqual(DW.flashAt(1, t0, 0.8), DW.flashAt(1, t0, 0.8)); assert.ok(DW.flashAt(1, t0 + 1.5, 0.8) < 0.05);
  const g = R0('gewitter'); g.weather.str = 0.8; DW.adjust(g, t0); const h = R0('gewitter'); h.weather.str = 0.8; DW.adjust(h, t0 + 1.5); assert.ok(g.adj.exposure > h.adj.exposure);
  let other = 0; for (let t = 0; t < 60; t += 0.02) if (DW.flashAt(5, t, 0.8) > 0.9) { other = t; break; } assert.notStrictEqual(other, t0);
});
test('Schwarm-Anzahl gedeckelt', () => { assert.strictEqual(DW.swarmCount({ dens: 0 }), 0); assert.ok(DW.swarmCount({ dens: 1 }) <= DW.MAX_SWARM); assert.ok(DW.swarmCount({ dens: 0.4 }) > DW.swarmCount({ dens: 0.2 })); });
test('app.js legt S.weather mit den Standardfeldern an und der Haken ist verdrahtet', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  assert.ok(/weather: \{ id: 'none'/.test(app) && /DotWeather\.adjust\(R, t\)/.test(app) && /DotWeather\.needsAnim\(S\)/.test(app));
});
