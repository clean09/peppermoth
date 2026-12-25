'use strict';
/* DotLab Phase 5 I3 - Tests der Feld-Logik (reine Funktionen). Aufruf: node --test tests/fields.test.js */
const test = require('node:test');
const assert = require('node:assert');
const F = require('../fields.js');
const DOT = { min: 0.2, max: 2, step: 0.01 };

test('isField: nur Eintraege mit bekannter Feldart; LFO-Eintraege (altes Format) nie', () => {
  assert.strictEqual(F.isField({ amp: 0.3, rate: 0.25, shape: 'sin' }), false);
  assert.strictEqual(F.isField({ field: 'edge' }), true);
  assert.strictEqual(F.isField({ field: 'zufall' }), false);
  assert.strictEqual(F.isField(null), false);
  assert.strictEqual(F.isField('edge'), false);
});

test('target: Punktgroesse im Stil und je eine Staerke in vier Effekten; sonst keins', () => {
  const fx = [{ uid: 3, id: 'glow' }, { uid: 4, id: 'wave' }, { uid: 5, id: 'chroma' }, { uid: 6, id: 'grain' }, { uid: 7, id: 'kaleido' }];
  assert.deepStrictEqual(F.target('style.ht.dot', fx), { owner: 'style', key: 'ht.dot', pass: 'style' });
  assert.deepStrictEqual(F.target('fx#3.amt', fx), { owner: 'fx', uid: 3, param: 'amt', pass: 'fx_add', fxId: 'glow' });
  assert.strictEqual(F.target('fx#4.amp', fx).pass, 'fx_wave');
  assert.strictEqual(F.target('fx#5.amt', fx).pass, 'fx_chroma');
  assert.strictEqual(F.target('fx#6.amt', fx).pass, 'fx_grain');
  assert.strictEqual(F.target('fx#3.rad', fx), null);       // falscher Parameter
  assert.strictEqual(F.target('fx#7.seg', fx), null);       // Effekt ohne Feldunterstuetzung
  assert.strictEqual(F.target('fx#99.amt', fx), null);      // gibt es nicht
  assert.strictEqual(F.target('style.ht.cell', fx), null);  // Zellgroesse braucht Gitter-Neuaufbau: nicht angeboten
  assert.strictEqual(F.supported('adj.exposure', fx), false);
});

test('normalize: fehlende/kaputte Werte -> Standard, Grenzen eingehalten', () => {
  const n = F.normalize({}, DOT);
  assert.deepStrictEqual(n, { field: 'edge', lo: 0.2, hi: 2, amt: 1, gain: 1, soft: F.EDGE_SOFT, ang: 0, inv: false });
  const k = F.normalize({ field: 'grad', lo: -5, hi: 99, amt: 7, gain: 100, soft: 99, ang: -90, inv: 1 }, DOT);
  assert.deepStrictEqual(k, { field: 'grad', lo: 0.2, hi: 2, amt: 1, gain: F.GAIN_MAX, soft: F.SOFT_MAX, ang: 270, inv: true });
  assert.strictEqual(F.normalize({ field: 'luma' }, DOT).soft, 0);
  assert.strictEqual(F.normalize({ field: 'edge', lo: NaN, gain: 'x' }, DOT).gain, 1);
  assert.strictEqual(F.normalize({ field: 'edge', gain: 0 }, DOT).gain, F.GAIN_MIN);
});

test('make: Von = aktueller Wert, Bis weit davon entfernt (Kante -> kleinere Punkte)', () => {
  const m = F.make(1, DOT, 'edge');
  assert.strictEqual(m.field, 'edge'); assert.strictEqual(m.lo, 1); assert.ok(m.hi < 0.6);
  const m2 = F.make(0.45, DOT, 'luma');   // Wert nahe dem Bis-Standard: Bis wandert ans andere Ende
  assert.ok(m2.hi > 1.5 && m2.lo === 0.45);
  assert.strictEqual(F.make(1, DOT, 'quatsch').field, 'edge');
});

test('Speicherform: JSON-Rundlauf ist verlustfrei, normalize aendert einen gueltigen Eintrag nicht', () => {
  const m = F.make(1, DOT, 'mask'); m.inv = true; m.ang = 45;
  const back = JSON.parse(JSON.stringify(m));
  assert.deepStrictEqual(F.normalize(back, DOT), F.normalize(m, DOT));
  assert.deepStrictEqual(back, F.normalize(back, DOT));
});

test('ends / valueAt: Staerke mischt zwischen Reglerwert und Feldwerten', () => {
  const s = { lo: 1, hi: 0.2, amt: 1, base: 1 };
  assert.deepStrictEqual(F.ends(s), [1, 0.2]);
  assert.ok(Math.abs(F.valueAt(s, 1) - 0.2) < 1e-12 && Math.abs(F.valueAt(s, 0) - 1) < 1e-12 && Math.abs(F.valueAt(s, 0.5) - 0.6) < 1e-12);
  const h = F.ends({ lo: 1, hi: 0.2, amt: 0.5, base: 1 });
  assert.ok(Math.abs(h[0] - 1) < 1e-12 && Math.abs(h[1] - 0.6) < 1e-12);
  const z = F.ends({ lo: 0, hi: 3, amt: 0, base: 1.2 });
  assert.deepStrictEqual(z, [1.2, 1.2]);                     // Staerke 0 = fester Wert
});

test('gradValue: Winkel 0 = links nach rechts, 90 = oben nach unten, Diagonale spannt die ganze Flaeche', () => {
  const eq = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' != ' + b);
  eq(F.gradValue(0, 0.5, 0), 0); eq(F.gradValue(1, 0.5, 0), 1); eq(F.gradValue(0.5, 0.5, 0), 0.5); eq(F.gradValue(0.3, 0.9, 0), 0.3);
  eq(F.gradValue(0.5, 1, 90), 0); eq(F.gradValue(0.5, 0, 90), 1);       // v nach oben: oben = Anfang
  eq(F.gradValue(0, 1, 45), 0); eq(F.gradValue(1, 0, 45), 1);
  eq(F.gradValue(1, 0.5, 180), 0);
});

test('finish: Kontrast um 0,5, Begrenzung, Umkehren', () => {
  const eq = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' != ' + b);
  eq(F.finish(0.3, 1, false), 0.3); eq(F.finish(0.3, 1, true), 0.7);
  eq(F.finish(0.6, 2, false), 0.7); eq(F.finish(0.9, 4, false), 1); eq(F.finish(0.1, 4, true), 1);
  eq(F.finish(0.5, 3, false), 0.5);
});

test('attach: haengt Feld an Stil bzw. Effekt, ohne R sonst zu aendern; nicht unterstuetzt = false', () => {
  const R = { style: { mode: 'halftone', ht: { dot: 1 } }, fx: [{ uid: 3, id: 'glow', p: { amt: 1.2 } }, { uid: 4, id: 'kaleido', p: { seg: 6 } }] };
  const m = F.make(1, DOT, 'edge');
  assert.strictEqual(F.attach(R, 'style.ht.dot', m, DOT, 1), true);
  assert.strictEqual(R.style.fld['ht.dot'].field, 'edge'); assert.strictEqual(R.style.fld['ht.dot'].base, 1);
  assert.strictEqual(R.style.ht.dot, 1);
  assert.strictEqual(F.attach(R, 'fx#3.amt', F.make(1.2, { min: 0, max: 4, step: 0.01 }, 'grad'), { min: 0, max: 4 }, 1.2), true);
  assert.strictEqual(R.fx[0].fld.amt.field, 'grad'); assert.strictEqual(R.fx[0].p.amt, 1.2);
  assert.strictEqual(F.attach(R, 'fx#4.seg', m, DOT, 6), false);
  assert.strictEqual(F.attach(R, 'style.ht.dot', { amp: 1, rate: 1, shape: 'sin' }, DOT, 1), false);   // LFO-Eintrag ist kein Feld
  assert.strictEqual(R.fx[1].fld, undefined);
});

test('summary / label: Kurztext fuer die Liste', () => {
  const t = F.summary({ field: 'edge', lo: 1, hi: 0.4, inv: true, amt: 0.5 }, v => v.toFixed(2));
  assert.strictEqual(t, 'Feld Kante · 1.00 bis 0.40 · umgekehrt · 50%');
  assert.strictEqual(F.label('luma'), 'Helligkeit'); assert.strictEqual(F.label('grad'), 'Verlauf'); assert.strictEqual(F.label('mask'), 'Maske');
});
