'use strict';
/* DotLab Phase 5 I9 - Tests der Tageszeit-Logik (reine Funktionen, simulierte Uhr). Aufruf: node --test tests/reactive.test.js */
const test = require('node:test');
const assert = require('node:assert');
const T = require('../reactive.js');
const near = (a, b, eps) => assert.ok(Math.abs(a - b) <= (eps || 1e-9), a + ' != ' + b);
const at = (h, m) => () => new Date(2026, 5, 15, h, m || 0, 0);
const KEEP = T.now;
test.afterEach(() => { T.now = KEEP; T.reset(); });

test('Sonne: 0 Uhr dunkel, 6 und 18 Uhr halb, 12 Uhr am hellsten, 24 Uhr wieder dunkel', () => {
  near(T.curve('sun', 0), 0); near(T.curve('sun', 6), 0.5); near(T.curve('sun', 12), 1);
  near(T.curve('sun', 18), 0.5); near(T.curve('sun', 24), 0);
  near(T.curve('sun', 3), T.curve('sun', 21));   // symmetrisch um Mittag
});

test('Tag: linear 0 bis 24 Uhr (6 -> 0,25; 12 -> 0,5; 18 -> 0,75; 24 -> 1)', () => {
  near(T.curve('day', 0), 0); near(T.curve('day', 6), 0.25); near(T.curve('day', 12), 0.5);
  near(T.curve('day', 18), 0.75); near(T.curve('day', 24), 1);
  assert.strictEqual(T.curve('day', 30), 1); assert.strictEqual(T.curve('day', -2), 0);
});

test('Zeitraum: innen 1, aussen 0, Kante halb, ueber Mitternacht, von = bis ganzer Tag', () => {
  near(T.curve('win', 12, 8, 18), 1); near(T.curve('win', 3, 8, 18), 0);
  near(T.curve('win', 8, 8, 18), 0.5); near(T.curve('win', 18, 8, 18), 0.5);
  near(T.curve('win', 8.5, 8, 18), 1); near(T.curve('win', 7.5, 8, 18), 0);
  near(T.curve('win', 23, 22, 6), 1); near(T.curve('win', 2, 22, 6), 1); near(T.curve('win', 12, 22, 6), 0);
  near(T.curve('win', 5, 9, 9), 1);
  const mid = T.curve('win', 8.25, 8, 18); assert.ok(mid > 0.5 && mid < 1);
});

test('value: Umkehren dreht die Kurve; Eintrag ohne tf gilt als Sonne', () => {
  near(T.value({ tf: 'sun' }, 12), 1); near(T.value({ tf: 'sun', inv: true }, 12), 0);
  near(T.value({}, 6), 0.5);
});

test('simulierte Uhr: DotTime.now ueberschreibt, hours rechnet Minuten und Sekunden ein', () => {
  T.now = at(6); near(T.hours(), 6);
  T.now = at(18, 30); near(T.hours(), 18.5);
  T.now = () => new Date(2026, 0, 1, 12, 0, 36); near(T.hours(), 12.01);
  T.now = at(12); near(T.value(T.make()), 1);
  T.now = at(0); near(T.value(T.make()), 0);
  near(T.hours(new Date(2026, 0, 1, 9, 15)), 9.25);
});

test('Reglerwert wie in resolve(): Regler + Kurve * Staerke * Spanne, 6/12/18/24 Uhr', () => {
  const info = { min: 0, max: 10 }, base = 2, m = Object.assign(T.make(), { tf: 'sun', amp: 0.5 });
  const want = { 6: 2 + 0.5 * 0.5 * 10, 12: 2 + 1 * 0.5 * 10, 18: 2 + 0.5 * 0.5 * 10, 0: 2 };
  for (const hr of [6, 12, 18, 0]) {
    T.now = at(hr);
    const v = Math.min(info.max, Math.max(info.min, base + T.value(m) * m.amp * (info.max - info.min)));
    near(v, want[hr]);
  }
});

test('make/normalize/isTime: Standardwerte, kaputte Angaben, alte Eintraege sind keine Zeit', () => {
  const m = T.make();
  assert.strictEqual(T.isTime(m), true);
  assert.strictEqual(T.isTime({ amp: 0.3, rate: 0.25, shape: 'sin' }), false);
  assert.strictEqual(T.isTime({ amp: 0.5, shape: 'bass' }), false);
  assert.strictEqual(T.isTime({ field: 'edge' }), false);
  assert.strictEqual(T.isTime(null), false);
  const n = T.normalize({ tf: 'quatsch', amp: 9, from: -3, to: 'x', inv: 1 });
  assert.deepStrictEqual(n, { shape: 'time', tf: 'sun', amp: 1, rate: 0.25, from: 0, to: 20, inv: true });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(m)), m);   // Speicherform: JSON-Rundlauf verlustfrei
  assert.deepStrictEqual(T.normalize(m), m);
});

test('clock/summary: Anzeige hh:mm und kurze Beschreibung', () => {
  assert.strictEqual(T.clock(14.5), '14:30'); assert.strictEqual(T.clock(0), '00:00'); assert.strictEqual(T.clock(24), '00:00');
  assert.strictEqual(T.summary(T.make()), 'Tageszeit · Sonne · 50%');
  assert.strictEqual(T.summary(Object.assign(T.make(), { tf: 'win', from: 8, to: 24, inv: true })), 'Tageszeit · 08:00–24:00 (umgekehrt) · 50%');
});

test('watch: nur bei Zeit-Eintrag und nur wenn eine neue Minute begonnen hat (hoechstens einmal pro Sekunde geprueft)', () => {
  const mods = { 'adj.exposure': T.make() }, lfo = { 'style.bias': { amp: 0.3, rate: 0.25, shape: 'sin' } };
  T.now = at(10, 0);
  assert.strictEqual(T.watch(lfo), false);              // kein Zeit-Eintrag
  assert.strictEqual(T.watch(mods), false);             // erster Aufruf merkt sich nur die Minute
  assert.strictEqual(T.watch(mods), false);             // gleiche Minute
  T.now = at(10, 1); assert.strictEqual(T.watch(mods), true);
  assert.strictEqual(T.watch(mods), false);
  T.now = at(10, 2);
  assert.strictEqual(T.watch(mods, 5000), true);        // perfNow gibt die erste Pruefung frei
  T.now = at(10, 3);
  assert.strictEqual(T.watch(mods, 5400), false);       // weniger als 1 s spaeter: nicht geprueft
  assert.strictEqual(T.watch(mods, 6500), true);
  assert.strictEqual(T.watch({}, 9000), false);         // Eintrag entfernt: Ruhe, und danach wieder neu anlernen
  assert.strictEqual(T.watch(mods, 11000), false);
});
