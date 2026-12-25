'use strict';
/* Stufe 10 A: Kraftfeld (forces.js) und Migration 13 -> 14 */
const test = require('node:test'), assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const DF = require('../forces.js');
const mk = (type, over) => DF.normItem(DF.newItem(type, over), 0);
const W = (...it) => ({ on: true, beh: 'auto', show: true, items: it });
const at = (F, x, y, t, o) => DF.fieldAt(F, x, y, t, o);

test('Feld ist deterministisch: gleiche Eingabe, gleiche Werte (kein Zufall, keine Uhr)', () => {
  const F = W(mk('wind', { str: 0.8, gust: 0.7, turb: 0.5, sd: 3 }), mk('vortex', { x: 0.3, y: 0.4 }));
  for (const t of [0, 1.3, 77.7]) { const a = at(F, 0.4, 0.6, t, { aspect: 1.5 }), b = at(F, 0.4, 0.6, t, { aspect: 1.5 }); assert.deepStrictEqual(a, b); }
  assert.notDeepStrictEqual(at(F, 0.4, 0.6, 0), at(F, 0.4, 0.6, 1));
  const s1 = DF.streamlines(F, 1, 50, { aspect: 1.5 }), s2 = DF.streamlines(F, 1, 50, { aspect: 1.5 });
  assert.strictEqual(s1.length, s2.length); assert.deepStrictEqual(Array.from(s1[0].p), Array.from(s2[0].p));
});
test('Boe ist eine laufende Welle: sie erreicht weiter windabwaerts liegende Orte spaeter', () => {
  const F = W(mk('wind', { dx: 1, dy: 0, str: 1, gust: 1, turb: 0, size: 0.4, sd: 7 }));
  /* Zeit des naechsten Maximums am Ort x ab t0 */
  const peakAfter = (x, t0) => { let best = null; for (let t = t0; t < t0 + 2.5; t += 0.01) { const v = Math.hypot(...at(F, x, 0.5, t)); if (!best || v > best.v) best = { v, t }; } return best.t; };
  let dt = null;
  for (let t0 = 0; t0 < 8 && dt == null; t0 += 0.5) { const a = peakAfter(0.2, t0), b = peakAfter(0.6, a); if (b > a && b - a < 2) dt = b - a; }
  /* Weg 0,4 bei Geschwindigkeit GUST_V (0,45): rund 0,9 s */
  assert.ok(dt != null && dt > 0.3 && dt < 1.6, 'Verzoegerung ' + dt);
});
test('Zone 0 -> keine Kraft; Zone 1 -> volle Kraft; Umkehren; Staerke der Zone', () => {
  const it = mk('wind', { str: 0.8, gust: 0, turb: 0 }); it.zone = 'z1';
  assert.deepStrictEqual(at(W(it), 0.5, 0.5, 1, { zoneAt: () => 0 }), [0, 0]);
  const full = at(W(it), 0.5, 0.5, 1, { zoneAt: () => 1 }), none = at(W(mk('wind', { str: 0.8, gust: 0, turb: 0 })), 0.5, 0.5, 1);
  assert.deepStrictEqual(full, none);
  assert.deepStrictEqual(at(W(Object.assign({}, it, { inv: true })), 0.5, 0.5, 1, { zoneAt: () => 1 }), [0, 0]);
  const half = at(W(Object.assign({}, it, { zstr: 0.5 })), 0.5, 0.5, 1, { zoneAt: () => 1 }); assert.ok(Math.abs(half[0] - none[0] / 2) < 1e-9);
  assert.deepStrictEqual(at(W(it), 0.5, 0.5, 1, {}), none);   /* ohne Abfrage: ueberall */
});
test('Deckel: das Feld uebersteigt MAXF nie', () => {
  const F = W(...Array.from({ length: 8 }, (_, i) => mk('wind', { str: 1, gust: 0, turb: 0, sd: i + 1 })));
  const v = at(F, 0.5, 0.5, 0); assert.ok(Math.hypot(...v) <= DF.MAXF + 1e-9); assert.ok(Math.hypot(...v) > 2.9);
});
test('Wirbel dreht, Sog zieht nach innen, Druck nach aussen, Schwerkraft konstant', () => {
  const vx = at(W(mk('vortex', { x: 0.5, y: 0.5, size: 0.3, gust: 0 })), 0.7, 0.5, 0);   /* rechts vom Zentrum, im Uhrzeigersinn: nach unten */
  assert.ok(vx[1] > 0.1 && Math.abs(vx[0]) < 1e-9);
  const s = at(W(mk('sink', { x: 0.5, y: 0.5, gust: 0 })), 0.7, 0.5, 0), d = at(W(mk('sink', { x: 0.5, y: 0.5, gust: 0, spin: -1 })), 0.7, 0.5, 0);
  assert.ok(s[0] < 0 && d[0] > 0);
  const g = mk('gravity', { dx: 0, dy: 1, str: 1 }); assert.deepStrictEqual(at(W(g), 0.1, 0.2, 0), at(W(g), 0.9, 0.8, 5));
});
test('zeitlich begrenzte Kraefte (extra): nur im Fenster, Huellkurve', () => {
  const F = W(), ex = [Object.assign(mk('wind', { str: 1, gust: 0, turb: 0 }), { t0: 2, dur: 1 })];
  assert.deepStrictEqual(at(F, 0.5, 0.5, 1.9, { extra: ex }), [0, 0]);
  assert.deepStrictEqual(at(F, 0.5, 0.5, 3.1, { extra: ex }), [0, 0]);
  assert.ok(Math.hypot(...at(F, 0.5, 0.5, 2.5, { extra: ex })) > 0.9);
  assert.strictEqual(DF.mode({ on: false, items: [] }, false, true), 'spring'); assert.strictEqual(DF.mode({ on: false, items: [] }, false, false), 'off');
});
test('Verhalten: Auto/Biegsam biegen nur Erzeuger mit Geruest, sonst federn; Starr wirkt nicht', () => {
  const F = W(mk('wind'));
  assert.strictEqual(DF.mode(F, true), 'bend'); assert.strictEqual(DF.mode(F, false), 'spring');
  assert.strictEqual(DF.mode(Object.assign({}, F, { beh: 'spring' }), true), 'spring');
  assert.strictEqual(DF.mode(Object.assign({}, F, { beh: 'bend' }), false), 'spring');
  assert.strictEqual(DF.mode(Object.assign({}, F, { beh: 'rigid' }), true), 'off');
  assert.strictEqual(DF.mode(Object.assign({}, F, { on: false }), true), 'off');
});
test('Federn-Gewichte summieren zu 1; ruhendes Feld ergibt das Feld selbst', () => {
  assert.ok(Math.abs(DF.SW.reduce((a, b) => a + b, 0) - 1) < 1e-12); assert.ok(DF.SW.some(w => w < 0));
  const F = W(mk('gravity', { str: 1 })), r = DF.response(F, 0.5, 0.5, 3), f = at(F, 0.5, 0.5, 3); assert.ok(Math.abs(r[0] - f[0]) < 1e-9 && Math.abs(r[1] - f[1]) < 1e-9);
});
test('Uniform-Satz: Round-Trip und Feld aus dem Satz = Feld aus den Kraeften', () => {
  const F = W(mk('wind', { str: 0.7, gust: 0.6, turb: 0.4, dx: 0.6, dy: 0.8, sd: 3 }), mk('vortex', { x: 0.3, y: 0.4, spin: -1, sd: 4 }), mk('sink', { x: 0.7, y: 0.6, sd: 5 }), mk('gravity', { sd: 6 }));
  const pk = DF.pack(F), u = DF.unpack(pk.u);
  assert.ok(pk.u instanceof Float32Array && pk.u.length === DF.MAX * DF.STRIDE && pk.n === 4 && u.length === 4);
  assert.strictEqual(u[1].type, 'vortex'); assert.strictEqual(u[1].spin, -1); assert.ok(Math.abs(u[0].dx - 0.6) < 1e-6);
  for (const [x, y, t] of [[0.1, 0.2, 0], [0.5, 0.9, 2.3], [0.8, 0.3, 40]]) {
    const a = at(F, x, y, t, { aspect: 1.6 }), b = DF.fieldFromPacked(pk.u, x, y, t, 1.6);
    assert.ok(Math.abs(a[0] - b[0]) < 2e-4 && Math.abs(a[1] - b[1]) < 2e-4, JSON.stringify([a, b]));
  }
  const Z = W(Object.assign(mk('wind'), { zone: 'a' }), Object.assign(mk('vortex'), { zone: 'b' })); assert.deepStrictEqual(DF.pack(Z).zones, ['a', 'b']);
  const many = W(...['a', 'b', 'c', 'd', 'e'].map(z => Object.assign(mk('wind'), { zone: z }))); assert.strictEqual(DF.pack(many).zones.length, DF.MAX_ZONES);
});
test('Zustand pruefen (ensure) und Pfeil -> Staerke/Richtung', () => {
  const F = DF.ensure({ on: 1, beh: 'quatsch', items: [{ type: 'wind', str: 9 }, { type: 'nix' }, null].concat(Array.from({ length: 12 }, () => ({ type: 'gravity' }))) });
  assert.strictEqual(F.on, false); assert.strictEqual(F.beh, 'auto'); assert.ok(F.items.length <= DF.MAX); assert.strictEqual(F.items[0].str, 1);
  const a = DF.fromArrow(0.2, 0.5, 0.4, 0.5, 1); assert.ok(Math.abs(a.dx - 1) < 1e-9 && Math.abs(a.str - 0.5) < 1e-9); assert.strictEqual(DF.fromArrow(0.2, 0.5, 0.201, 0.5, 1), null);
});
test('Migration 13 -> 14 fuellt S.forces, S.weather, S.imp mit "aus"; vorhandenes bleibt', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  function grab(name) {
    const m = new RegExp('^  (function ' + name + '[ (]|const ' + name + ' =)', 'm').exec(src); let i = m.index, depth = 0, seen = false, str = null;
    for (; i < src.length; i++) { const c = src[i]; if (str) { if (c === String.fromCharCode(92)) i++; else if (c === str) str = null; continue; } if (c === '"' || c === "'" || c === '`') { str = c; continue; } if (c === '{') { depth++; seen = true; } else if (c === '}') { depth--; if (seen && depth === 0) break; } else if (c === '\n' && !seen && depth === 0 && src[i - 1] === ';') break; else if (c === ';' && !seen && depth === 0 && /^  const/.test(src.slice(m.index, m.index + 8))) break; }
    return src.slice(m.index, i + 1);
  }
  const sb = {}; vm.runInNewContext(['STATE_VERSION', 'MIGRATIONS', 'stateVer', 'migrate'].map(grab).join('\n') + '\nthis.U={STATE_VERSION,migrate};', sb);
  const m = sb.U.migrate({ __v: 13, style: { mode: 'raster' } });
  assert.strictEqual(sb.U.STATE_VERSION, 16); assert.strictEqual(m.__v, 16);   /* Stufe 12 F: 14 -> 15 */
  assert.deepStrictEqual(JSON.parse(JSON.stringify(m.forces)), { on: false, beh: 'auto', show: true, items: [] });
  assert.strictEqual(m.weather.id, 'none'); assert.strictEqual(m.imp.bar.length, 6); assert.strictEqual(m.imp.on, true);
  assert.strictEqual(sb.U.migrate({ __v: 13, forces: { on: true, items: [1] } }).forces.on, true);
  assert.strictEqual(sb.U.migrate({}).__v, 16);
});
