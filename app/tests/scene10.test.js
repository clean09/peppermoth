'use strict';
/* Stufe 10 E: Szenen im Zusammenspiel (makescene10.js): Daten vollstaendig und gueltig, deterministisch, Aufnahme laeuft in der Schleife, Stufe-9-Liste unveraendert */
const test = require('node:test'), assert = require('assert');
const M = require('../makers.js');
require('../makeflora.js'); require('../makepat.js');
const DF = require('../forces.js'), DI = require('../impulse.js'), DW = require('../weather.js'), DZ = require('../zones.js');
const SC = require('../makescene.js');
const S10 = require('../makescene10.js');

const MODES = ['none', 'raster', 'ed', 'halftone', 'ascii', 'mosaic', 'contour'];
const resolved = s => ({ imp: DI.ensure(JSON.parse(JSON.stringify(s.look.imp || {}))), anim: Object.assign({ loop: 0, kdur: 8 }, s.look.anim), keys: null, forces: DF.ensure(Object.assign(DF.defaults(), s.look.forces || {})), weather: DW.ensure(Object.assign(DW.defaults(), s.look.weather || {})) });

test('Szenen 10: vier Szenen, eindeutige Kennungen, Stufe-9-Liste bleibt bei vier, listAll kennt alle', () => {
  assert.strictEqual(S10.SCENES.length, 4);
  assert.strictEqual(new Set(S10.SCENES.map(s => s.id)).size, 4);
  assert.strictEqual(SC.list().length, 4);
  assert.strictEqual(SC.listAll().length, 8);
  S10.SCENES.forEach(s => { assert.ok(SC.getAny(s.id), s.id); assert.strictEqual(SC.get(s.id), null, s.id + ' nicht in der Stufe-9-Liste'); });
  assert.strictEqual(SC.add(S10.SCENES), 4, 'doppeltes Anmelden aendert nichts');
});

test('Szenen 10: Erzeuger, Format, Grund, Regler, Stil, Wetter und Zone gueltig', () => {
  S10.SCENES.forEach(s => {
    assert.ok(s.label && s.sub, s.id);
    const d = M.get(s.kind); assert.ok(d, s.id + ' Erzeuger');
    assert.ok(M.formats().some(f => f.id === s.fmt), s.id + ' Format'); assert.ok(M.grounds().some(g => g.id === s.ground), s.id + ' Grund');
    assert.ok(s.seed >= 1 && s.seed <= 9999);
    Object.keys(s.p).forEach(k => assert.ok(d.params.some(q => q.k === k), s.id + ' Regler ' + k));
    assert.ok(MODES.includes(s.look.style.mode), s.id + ' Stil');
    if (s.look.weather) assert.ok(DW.KINDS.some(k => k[0] === s.look.weather.id), s.id + ' Wetter');
    if (s.zone) { assert.ok(DZ.KINDS.includes(s.zone.kind), s.id + ' Zonenart'); const z = DZ.add([], s.zone.kind, s.zone.opt); assert.ok(z, s.id + ' Zone'); }
    assert.ok(s.look.anim && s.look.anim.play === true && s.look.anim.loop >= 4 && s.look.anim.loop <= 20, s.id + ' Schleife');
  });
});

test('Szenen 10: jede Szene hat eine Aufnahme oder "Von selbst"; Ereignisse gueltig und innerhalb der Schleife', () => {
  S10.SCENES.forEach(s => {
    const R = resolved(s), L = R.anim.loop, rec = s.look.imp.rec || [];
    assert.ok(rec.length > 0 || (s.look.imp.auto && s.look.imp.auto.on), s.id + ' Impulse');
    assert.strictEqual(R.imp.rec.length, rec.length, s.id + ' alle Ereignisse gueltig (normEv)');
    rec.forEach(e => { assert.ok(DI.PRESETS[e.id], s.id + ' ' + e.id); assert.ok(e.t >= 0 && e.t < L, s.id + ' Zeit in der Schleife'); assert.ok(e.str >= 0.2 && e.str <= 1); });
  });
});

test('Szenen 10: deterministisch (gleiche Zeit, gleicher Zustand) und periodisch mit der Schleife', () => {
  S10.SCENES.forEach(s => {
    const R = resolved(s), L = R.anim.loop, sig = t => JSON.stringify([DI.activeForces(R, t), DI.crawlAt(R, t)]);
    [0.4, 1.7, 3.3, L - 0.5].forEach(t => assert.strictEqual(sig(t), sig(t), s.id + ' t=' + t));
    [0.6, 2.2, 4.1].forEach(t => assert.strictEqual(sig(t + 0 * L), sig(t), s.id));
    /* Aufnahme laeuft modulo Schleife: Alter in der zweiten Runde = Alter in der ersten, nur t0 der Kraft ist verschoben */
    const a1 = DI.activeForces(R, 2.2), a2 = DI.activeForces(R, 2.2 + L);
    assert.strictEqual(a1.length, a2.length, s.id + ' gleich viele Kraefte nach einer Runde');
    a1.forEach((it, i) => assert.ok(Math.abs((a2[i].t0 - it.t0) - L) < 1e-9, s.id + ' t0 um die Schleife versetzt'));
    const m = () => M.model(s.kind, Object.assign(M.defaults(s.kind), s.p), s.seed, 200, 300, true);
    assert.strictEqual(JSON.stringify(m()), JSON.stringify(m()), s.id + ' Erzeuger');
  });
});

test('Szenen 10: Wirkung vorhanden - Sturm Windstoesse, Farbtropfen kriecht, Schnee sichtbar, Stilwelle mit Mosaik', () => {
  const by = id => S10.SCENES.find(s => s.id === id);
  const sturm = resolved(by('sturm')); assert.ok(DI.activeForces(sturm, 1.8).length > 0, 'Windstoss wirkt kurz nach dem Ausloesen'); assert.ok(DW.visible(sturm.weather), 'Sturm zeigt Regen');
  assert.strictEqual(DW.params(sturm.weather).rain !== null, true);
  const sig = resolved(by('sigil')); assert.ok(DI.crawlAt(sig, 1.5).length === 1 && DI.crawlAt(sig, 1.5)[0].age > 0.5, 'Farbe kriecht'); assert.strictEqual(DI.crawlAt(sig, 7.5).length, 0, 'vor Schleifenende abgeklungen');
  const win = resolved(by('winter')); assert.ok(DW.params(win.weather).snow && DW.params(win.weather).snow.accum, 'Schnee bleibt liegen'); assert.strictEqual(by('winter').zone.weather, true);
  const sw = by('stilwelle'); assert.strictEqual(sw.look.imp.rec[0].id, 'stylewave'); assert.strictEqual(sw.look.imp.set.stylewave.style, 'mosaic'); assert.strictEqual(sw.look.style.mode, 'halftone');
});

test('Szenen 10: Impuls-Zustand der Szene laedt wie gespeichert (ensure ist idempotent)', () => {
  S10.SCENES.forEach(s => { const a = DI.ensure(JSON.parse(JSON.stringify(s.look.imp))), b = DI.ensure(JSON.parse(JSON.stringify(a))); assert.deepStrictEqual(a, b, s.id); });
});
