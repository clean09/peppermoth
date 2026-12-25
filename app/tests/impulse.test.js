'use strict';
/* Stufe 10 C: Impulse (impulse.js): Formfunktion, Lebensdauer, Aufnahme -> aktive Liste, Schleife, Kraft-Ladung im Format von forces.js, Determinismus */
const test = require('node:test'), assert = require('assert');
const DF = require('../forces.js');
const DI = require('../impulse.js');
const D = require('../data.js').DotData || require('../data.js');

const ev = (id, t, over) => Object.assign({ t, id, x: 0.5, y: 0.5, dx: 1, dy: 0, str: 0.5 }, over || {});
const imp = (rec, over) => Object.assign(DI.ensure({ rec }), over || {});
const R = (rec, anim, over) => Object.assign({ imp: imp(rec), anim: Object.assign({ loop: 0, kdur: 8 }, anim || {}), keys: null }, over || {});

test('Standard-Leiste: sechs Felder, alle Impulse haben Traeger, Ladung und gueltige Werte', () => {
  assert.deepStrictEqual(DI.DEFAULT_BAR, ['gust', 'shock', 'glitch', 'stylewave', 'scan', 'drop']);
  assert.strictEqual(DI.ensure({}).bar.length, 6);
  DI.IDS.forEach(id => {
    const d = DI.defOf(id, null);
    assert.ok(DI.CARRIERS.some(c => c[0] === d.carrier), id + ' Traeger'); assert.ok(DI.CHARGES.some(c => c[0] === d.charge), id + ' Ladung');
    assert.ok(d.speed > 0 && d.width > 0 && d.soft > 0 && d.reach > 0, id + ' Werte');
    if (d.charge === 'fx') assert.ok(D.fxDef(d.fx), id + ' Effekt ' + d.fx + ' in D.FX');
    if (d.charge === 'fx' && d.fxp) Object.keys(d.fxp).forEach(k => assert.ok(D.fxDef(d.fx).params.some(p => p.k === k), id + ' Parameter ' + k));
  });
  assert.strictEqual(DI.PRESETS.glitch.carrier, 'front'); assert.strictEqual(DI.PRESETS.stylewave.charge, 'style'); assert.strictEqual(DI.PRESETS.shock.carrier, 'ring');
});

test('Ring: Band laeuft mit Tempo nach aussen (Stichproben), weiche Kante, Mitte und Ferne frei', () => {
  const d = DI.defOf('drop', null), e = DI.normEv(ev('drop', 0)), asp = 1;
  const age = 1, r = d.speed * age;   /* Front bei r */
  const at = rad => DI.shape(d, e, 0.5 + rad, 0.5, asp, age);
  assert.ok(at(r - 0.15) > 0.95, 'direkt hinter der Front voll'); assert.ok(at(r + d.soft) < 0.02, 'vor der Front frei');
  assert.ok(at(r + 0.5 * d.soft * 0.0) > 0.4 && at(r) < 0.8, 'Kante weich (Mitte des Uebergangs)');
  assert.ok(DI.shape(d, e, 0.5, 0.5, asp, 1.6) < 0.02, 'Mitte frei, wenn das Band abgehoben hat');
  /* spaeteres Alter -> Band weiter aussen */
  const w1 = DI.shape(d, e, 0.5 + 0.3, 0.5, asp, 0.9), w2 = DI.shape(d, e, 0.5 + 0.3, 0.5, asp, 2.4);
  assert.ok(w1 > 0.9 && w2 < 0.05);
  /* Seitenverhaeltnis: Ring ist rund in Pixeln (gleiche Hoehen-Einheiten in x und y) */
  const a = DI.shape(d, e, 0.5 + (r - 0.15) / 2, 0.5, 2, age), b = DI.shape(d, e, 0.5, 0.5 + r - 0.15, 2, age);
  assert.ok(a > 0.95 && b > 0.95, 'rund in Pixeln: ' + a + ' ' + b);
});

test('Front: beidseitig und einseitig; Strahl seitlich begrenzt; Kegel im Winkel', () => {
  const dir = { dx: 0, dy: 1 }, g = DI.defOf('glitch', null), e = DI.normEv(ev('glitch', 0, dir));
  const r = g.speed * 1;
  assert.ok(DI.shape(g, e, 0.5, 0.5 + r - 0.05, 1, 1) > 0.9 && DI.shape(g, e, 0.5, 0.5 - r + 0.05, 1, 1) > 0.9, 'beidseitig');
  assert.ok(DI.shape(g, e, 0.1, 0.5 + r - 0.05, 1, 1) > 0.9, 'Front ist eine Linie quer zur Richtung');
  const one = Object.assign({}, g, { both: false });
  assert.ok(DI.shape(one, e, 0.5, 0.5 - r + 0.05, 1, 1) < 0.02, 'einseitig: nichts hinter dem Ursprung');
  const b = DI.defOf('beam', null), eb = DI.normEv(ev('beam', 0, { dx: 1, dy: 0 })), rb = b.speed;
  assert.ok(DI.shape(b, eb, 0.5 + rb - 0.1, 0.5, 1, 1) > 0.9, 'Strahl auf der Achse');
  assert.ok(DI.shape(b, eb, 0.5 + rb - 0.1, 0.5 + 0.3, 1, 1) < 0.02, 'Strahl seitlich frei'); assert.ok(DI.shape(b, eb, 0.5 - 0.2, 0.5, 1, 1) < 0.02, 'Strahl nicht hinter dem Ursprung');
  const h = DI.defOf('heat', null), eh = DI.normEv(ev('heat', 0, { dx: 1, dy: 0 })), rh = h.speed;
  assert.ok(DI.shape(h, eh, 0.5 + rh - 0.1, 0.5, 1, 1) > 0.9, 'Kegel in der Achse'); assert.ok(DI.shape(h, eh, 0.5, 0.5 + rh - 0.1, 1, 1) < 0.02, 'Kegel quer frei');
  assert.ok(DI.shape(h, eh, 0.5 - rh + 0.1, 0.5, 1, 1) < 0.02, 'Kegel nicht nach hinten');
});

test('Lebensdauer: Impuls endet, wenn Alter * Tempo > Reichweite + Breite + soft', () => {
  DI.IDS.forEach(id => {
    const d = DI.defOf(id, null), e = DI.normEv(ev(id, 0)), life = DI.lifeOf(d, e);
    assert.ok(Math.abs(life * d.speed - Math.min(12 * d.speed, DI.reachOf(d, e) + d.width + d.soft)) < 1e-9, id);
    const im = imp([ev(id, 10)]);
    assert.strictEqual(DI.eventsAt(im, [], 10 + life - 0.01, 0, 0).length, 1, id + ' kurz vor dem Ende');
    assert.strictEqual(DI.eventsAt(im, [], 10 + life + 0.01, 0, 0).length, 0, id + ' danach');
    assert.strictEqual(DI.eventsAt(im, [], 9.99, 0, 0).length, 0, id + ' vor dem Ausloesen');
    assert.strictEqual(DI.eventsAt(im, [], 10 + life + 0.3, 0, 0.6).length, 1, id + ' Nachlauf fuer Kraefte');
  });
  /* Staerke verlaengert den Weg */
  const d = DI.defOf('shock', null); assert.ok(DI.reachOf(d, { str: 1 }) > DI.reachOf(d, { str: 0.5 }) && DI.reachOf(d, { str: 0.5 }) === d.reach);
});

test('Aufnahme: gleiche aktive Liste zur gleichen Zeit (auch nach Speichern/Laden), Reihenfolge und Obergrenze 8', () => {
  const rec = [ev('shock', 1, { x: 0.2, y: 0.3 }), ev('glitch', 2.5, { dx: 0, dy: 1 }), ev('stylewave', 4, { x: 0.8, y: 0.6 })];
  const A = imp(rec), B = DI.ensure(JSON.parse(JSON.stringify(A)));
  [0.5, 1.2, 3, 4.5, 6, 20].forEach(t => assert.deepStrictEqual(DI.eventsAt(A, [], t, 0, 0), DI.eventsAt(B, [], t, 0, 0), 't=' + t));
  const l = DI.eventsAt(A, [], 4.5, 0, 0);
  assert.deepStrictEqual(l.map(a => a.ev.id), ['shock', 'glitch', 'stylewave'].filter((id, i) => DI.eventsAt(A, [], 4.5, 0, 0).some(a => a.ev.id === id)));
  assert.ok(l.every((a, i) => i === 0 || l[i - 1].age >= a.age), 'aeltere zuerst');
  assert.strictEqual(l.find(a => a.ev.id === 'stylewave').age, 0.5);
  const many = imp(Array.from({ length: 20 }, (_, i) => ev('drop', i * 0.05)));
  assert.strictEqual(DI.eventsAt(many, [], 1.2, 0, 0).length, 8);
  assert.ok(DI.eventsAt(many, [], 1.2, 0, 0)[7].age < DI.eventsAt(many, [], 1.2, 0, 0)[0].age, 'die juengsten bleiben');
  const off = imp(rec, { on: false }); assert.deepStrictEqual(DI.eventsAt(off, [], 4.5, 0, 0), []);
});

test('Schleife: Aufnahme laeuft modulo Schleifenlaenge, Live-Impulse einmalig', () => {
  const L = 6, A = imp([ev('shock', 2)]);
  const life = DI.lifeOf(DI.defOf('shock', null), DI.normEv(ev('shock', 0))), t1 = 2.4;
  [0, 1, 2].forEach(k => { const l = DI.eventsAt(A, [], t1 + k * L, L, 0); assert.strictEqual(l.length, 1); assert.ok(Math.abs(l[0].age - 0.4) < 1e-9); });
  assert.strictEqual(DI.eventsAt(A, [], 2 + life + 0.1, L, 0).length, 0);
  /* Impuls ueber die Schleifengrenze: Alter laeuft ueber 0 hinweg weiter */
  const B = imp([ev('shock', 5.5)]); assert.ok(Math.abs(DI.eventsAt(B, [], 6.5 + 12, 6, 0)[0].age - 1) < 1e-9);
  /* Live: ohne Schleife keine Wiederholung */
  assert.strictEqual(DI.eventsAt(imp([]), [DI.normEv(ev('shock', 2))], t1 + L, L, 0).length, 0);
  assert.strictEqual(DI.loopOf({ anim: { loop: 4 } }), 4); assert.strictEqual(DI.loopOf({ anim: { loop: 0, kdur: 5 }, keys: { a: [1] } }), 5); assert.strictEqual(DI.loopOf({ anim: { loop: 0 }, keys: {} }), 0);
  /* activeForces folgt der Schleife */
  const RR = R([ev('shock', 2)], { loop: L });
  assert.ok(DI.activeForces(RR, 2.5).length > 0 && DI.activeForces(RR, 2.5 + L).length > 0 && DI.activeForces(RR, 2.5 + L).every((it, i) => Math.abs(it.t0 - (2 + L)) < 3));
});

test('Kraft-Ladung liefert Items im Format von forces.js (Windstoss: Kegel, Druckwelle: EIN wandernder Ring nach aussen, Magnetpuls: Ring nach innen)', () => {
  const t = 2;
  const g = DI.activeForces(R([ev('gust', 1, { dx: 0, dy: 1 })]), t);
  assert.strictEqual(g.length, 1); assert.strictEqual(g[0].type, 'cone'); assert.ok(Math.abs(g[0].dy - 1) < 1e-9 && g[0].dur > 0 && g[0].t0 === 1);
  assert.ok(Math.abs(g[0].ang - 0.7) < 1e-9 && g[0].spd === 0.8 && g[0].wd === 0.9 && g[0].rch > 1, 'Oeffnungswinkel, Tempo, Breite, Reichweite aus dem Impuls');
  const s = DI.activeForces(R([ev('shock', 1, { x: 0.3, y: 0.7 })]), t);
  assert.strictEqual(s.length, 1); assert.strictEqual(s[0].type, 'ring'); assert.strictEqual(s[0].spin, -1); assert.ok(s[0].x === 0.3 && s[0].y === 0.7 && s[0].dur > 0 && s[0].t0 === 1 && s[0].spd > 0);
  const m = DI.activeForces(R([ev('magnet', 1)]), t); assert.strictEqual(m.length, 1); assert.ok(m.every(it => it.type === 'ring' && it.spin === 1));
  /* Format: jedes Item laesst sich von forces.js normalisieren und bleibt gleich; fieldAt rechnet damit */
  [...g, ...s, ...m].forEach(it => { const n = DF.normItem(it, 0); assert.ok(n); assert.deepStrictEqual(Object.keys(n).sort(), Object.keys(it).sort()); assert.ok(DF.TYPES.includes(it.type)); assert.deepStrictEqual(n, it); });
  const F = DF.ensure({ on: false, items: [] });
  const calm = Math.hypot(...DF.fieldAt(F, 0.8, 0.5, t, { aspect: 1.5, extra: [] })), push = DF.fieldAt(F, 0.8, 0.5, 1.7, { aspect: 1.5, extra: DI.activeForces(R([ev('shock', 1, { x: 0.5, y: 0.5 })]), 1.7) });
  assert.strictEqual(calm, 0); assert.ok(push[0] > 0.02, 'Druckwelle schiebt rechts von der Mitte nach rechts: ' + push[0]);
  const pull = DF.fieldAt(F, 0.8, 0.5, 1.7, { aspect: 1.5, extra: DI.activeForces(R([ev('magnet', 1, { x: 0.5, y: 0.5 })]), 1.7) });
  assert.ok(pull[0] < -0.02, 'Magnetpuls zieht nach innen: ' + pull[0]);
  /* Nicht-Kraft-Ladungen und ausgeschaltete Impulse liefern nichts */
  assert.deepStrictEqual(DI.activeForces(R([ev('glitch', 1), ev('scan', 1), ev('drop', 1)]), 1.5), []);
  assert.deepStrictEqual(DI.activeForces({ imp: Object.assign(imp([ev('shock', 1)]), { on: false }), anim: {} }, 1.5), []);
  assert.deepStrictEqual(DI.activeForces({}, 1), []);
  /* hoechstens 8 */
  assert.ok(DI.activeForces(R(Array.from({ length: 8 }, (_, i) => ev('shock', 1 + i * 0.01))), 1.4).length <= 8);
});

test('Determinismus: gleiche Eingabe -> gleiche Items, gleiche Liste; "Von selbst" nur von (Startwert, Zeit) abhaengig', () => {
  const r = R([ev('shock', 1), ev('gust', 1.2)]);
  assert.deepStrictEqual(DI.activeForces(r, 1.8), DI.activeForces(r, 1.8));
  const A = imp([], { auto: { on: true, every: 3, seed: 5 } });
  const t = 40, a = DI.eventsAt(A, [], t, 0, 0), b = DI.eventsAt(A, [], t, 0, 0); assert.deepStrictEqual(a, b);
  assert.deepStrictEqual(DI.autoEvents(A, 40, 0), DI.autoEvents(A, 40, 0));
  const C = imp([], { auto: { on: true, every: 3, seed: 6 } }); assert.notDeepStrictEqual(DI.autoEvents(A, 40, 0), DI.autoEvents(C, 40, 0));
  /* spaetere Zeit: aeltere Ereignisse sind dieselben (feste Plaetze auf der Zeitachse) */
  const e1 = DI.autoEvents(A, 40, 0), e2 = DI.autoEvents(A, 41, 0); const k = e1[e1.length - 1]; assert.ok(e2.some(x => x.t === k.t && x.x === k.x && x.id === k.id));
  /* Schleife: periodisch */
  const ls = DI.autoEvents(A, 0, 9); assert.strictEqual(ls.length, 3); assert.ok(ls.every(e => e.t >= 0 && e.t < 9));
  assert.strictEqual(DI.eventsAt(imp([]), [], 10, 0, 0).length, 0);
});

test('Zustand: alter Stand ohne set/auto laedt, ungueltige Werte werden gefuellt; Aufnahme begrenzt', () => {
  const o = DI.ensure({ bar: ['gust', 'quatsch', 'glitch'], rec: [{ t: 1, id: 'shock' }, { t: 'x', id: 'shock' }, null, { t: 2, id: 'nix' }], on: 'ja', set: { gust: { speed: 99, fx: '../x' }, zzz: {} } });
  assert.deepStrictEqual(o.bar, ['gust', 'shock', 'glitch', 'stylewave', 'scan', 'drop']);
  assert.strictEqual(o.rec.length, 1); assert.strictEqual(o.rec[0].x, 0.5); assert.strictEqual(o.on, true);
  assert.strictEqual(o.set.gust.speed, DI.LIMITS.speed[1]); assert.strictEqual(o.set.gust.fx, undefined); assert.strictEqual(o.set.zzz, undefined);
  assert.deepStrictEqual(o.auto, { on: false, every: 4, seed: 1 });
  const big = DI.ensure({ rec: Array.from({ length: 900 }, (_, i) => ev('drop', i)) }); assert.strictEqual(big.rec.length, DI.MAX_REC);
  const alt = DI.ensure({ bar: ['gust', 'shock', 'glitch', 'stylewave', 'scan', 'drop'], rec: [], on: true });   /* Stand von Block A */
  assert.ok(alt.set && alt.auto);
  const d = DI.defOf('glitch', { set: { glitch: { fx: 'jpeg', speed: 1.2 } } }); assert.strictEqual(d.fx, 'jpeg'); assert.strictEqual(d.speed, 1.2); assert.strictEqual(d.fxp === null || d.fxp === undefined, true);
});

test('Aufnahme ausloesen: fire() haengt Ereignisse an die Aufnahme, Live-Impulse bleiben aus dem gespeicherten Zustand', () => {
  DI.clearLive();
  const im = DI.ensure({}), a = DI.fire(im, ev('scan', 3, { x: 0.25 }), true), b = DI.fire(im, ev('drop', 4), false);
  assert.strictEqual(im.rec.length, 1); assert.strictEqual(im.rec[0].x, 0.25); assert.ok(a && b); assert.strictEqual(DI.liveList().length, 1);
  assert.strictEqual(DI.fire(im, { id: 'nix', t: 1 }, true), null);
  DI.setClock(() => 3.2); assert.strictEqual(DI.needsAnim({ imp: im, anim: {} }), true);
  DI.setClock(() => 60); assert.strictEqual(DI.needsAnim({ imp: im, anim: {} }), false);
  DI.setClock(() => 0); assert.strictEqual(DI.needsAnim({ imp: Object.assign({}, im, { on: false }), anim: {} }), false); DI.clearLive();
  assert.strictEqual(DI.needsAnim({ imp: DI.ensure({ rec: [ev('drop', 1)] }), anim: { loop: 5 } }), true);   /* Aufnahme + Schleife laeuft immer */
});

test('Stilziel: Halftone -> ASCII, ASCII -> Halftone, eigene Wahl gilt, gleiche Wahl weicht aus', () => {
  const d = DI.defOf('stylewave', null);
  assert.strictEqual(DI.styleTarget(d, 'halftone'), 'ascii'); assert.strictEqual(DI.styleTarget(d, 'ascii'), 'halftone'); assert.strictEqual(DI.styleTarget(d, 'raster'), 'ascii');
  assert.strictEqual(DI.styleTarget(Object.assign({}, d, { style: 'mosaic' }), 'halftone'), 'mosaic'); assert.strictEqual(DI.styleTarget(Object.assign({}, d, { style: 'ascii' }), 'ascii'), 'halftone');
});
