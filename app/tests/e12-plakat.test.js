'use strict';
/* DotLab Stufe 12 E - Plakat-Hilfe (R10), Motiv vor/hinter der Schrift (R11), Plakat-Schnellbau (J13): reine Funktionen aus plakat.js.
   Aufruf: node --test tests/e12-plakat.test.js */
const test = require('node:test');
const assert = require('node:assert');
const P = require('../plakat.js');
const T = require('../texts.js');

const clone = v => JSON.parse(JSON.stringify(v));
const base = { on: true, text: 'NACHT', font: 'Impact', weight: 900, size: 0.2, x: 0.5, y: 0.5, rot: 0, spacing: 0, color: '#f4f1ea', squash: 1, stack: { n: 1, dy: 0.1 }, more: [] };
const apply = (t, p) => { const o = clone(t); Object.keys(p).forEach(k => { o[k] = clone(p[k]); }); return o; };

test('vier Vorschlaege: reine Funktionen, gleicher Startwert und gleicher Klick = gleiches Ergebnis', () => {
  P.KINDS.forEach(k => {
    const a = P.suggest(k.id, clone(base), 0, 7, 0.667), b = P.suggest(k.id, clone(base), 0, 7, 0.667);
    assert.deepStrictEqual(a, b, k.id);
    assert.ok(Object.keys(a).length > 0, k.id + ' liefert etwas');
  });
});
test('Eingabe bleibt unveraendert', () => {
  const t = clone(base), before = JSON.stringify(t);
  P.KINDS.forEach(k => P.suggest(k.id, t, 2, 3, 0.667));
  assert.strictEqual(JSON.stringify(t), before);
});
test('wiederholtes Klicken variiert', () => {
  ['brechen', 'groesse'].forEach(id => {
    const seen = new Set(); let t = clone(base);
    for (let n = 0; n < 6; n++) { const p = P.suggest(id, t, n, 11, 0.667); seen.add(JSON.stringify(p)); t = apply(t, p); }
    assert.ok(seen.size >= 4, id + ': ' + seen.size + ' verschiedene');
  });
});
test('Layout brechen: Schraege, Versatz oder Stauchung, Werte in Grenzen', () => {
  for (let n = 0; n < 30; n++) {
    const p = P.suggest('brechen', base, n, 5, 0.667);
    assert.ok(Math.abs(p.rot) <= 16.01, 'rot ' + p.rot);
    assert.ok(p.x >= 0.3 && p.x <= 0.7 && p.y >= 0.25 && p.y <= 0.75, 'x/y ' + p.x + ' ' + p.y);
  }
});
test('Groesse uebertreiben: waechst, bleibt gedeckelt, laeuft nicht ohne Mass breit', () => {
  let t = clone(base);
  const first = P.suggest('groesse', t, 0, 3, 0.667); assert.ok(first.size > base.size * 1.4, 'waechst: ' + first.size);
  for (let n = 0; n < 12; n++) { const p = P.suggest('groesse', t, n, 3, 0.667); assert.ok(p.size <= 0.62 + 1e-9 && p.size >= 0.05); assert.ok(p.squash >= 0.35 && p.squash <= 1); t = apply(t, p); }
  const wide = P.suggest('groesse', apply(base, { text: 'EINSAMKEITSWORT' }), 0, 3, 0.667);
  assert.ok(wide.squash < 1, 'lange Zeile wird gestaucht: ' + wide.squash);
});
test('Details: hoechstens zwei Detail-Bloecke, Gesamtzahl bleibt <= 3, aeltester weicht', () => {
  let t = clone(base);
  for (let n = 0; n < 6; n++) {
    const p = P.suggest('details', t, n, 9, 0.667); assert.ok(p.more, 'Klick ' + n); t = apply(t, p);
    assert.ok(t.more.length <= 3);
    assert.ok(t.more.filter(m => m.tag === P.TAG_DETAIL).length <= 2);
  }
  const full = apply(base, { more: [1, 2, 3].map(i => ({ text: 'x' + i, size: 0.03, x: 0.5, y: 0.5 })) });
  assert.deepStrictEqual(P.suggest('details', full, 0, 9, 0.667), {}, 'kein Platz: nichts tun');
});
test('Kontrastpunkt: ersetzt den frueheren, Gegenfarbe, Details bleiben', () => {
  let t = apply(base, P.suggest('details', base, 0, 4, 0.667));
  for (let n = 0; n < 4; n++) { t = apply(t, P.suggest('kontrast', t, n, 4, 0.667)); assert.strictEqual(t.more.filter(m => m.tag === P.TAG_ACCENT).length, 1); }
  assert.strictEqual(t.more.filter(m => m.tag === P.TAG_DETAIL).length, 1);
  const acc = t.more.find(m => m.tag === P.TAG_ACCENT); assert.notStrictEqual(acc.color.toLowerCase(), base.color.toLowerCase());
  assert.strictEqual(P.accentFor('#efeae0'), '#e8412c'); assert.strictEqual(P.accentFor('#d9261c'), '#2f6bff');
  assert.match(P.accentFor('#2fa0ff'), /^#[0-9a-f]{6}$/);
});
test('Bloecke aus Vorschlaegen sind fuer texts.js gueltig (norm, key)', () => {
  let t = clone(base); P.KINDS.forEach((k, i) => { t = apply(t, P.suggest(k.id, t, i, 2, 0.667)); });
  t.more.forEach(m => { const n = T.norm(m); assert.ok(n.size > 0 && n.size < 1 && n.text); });
  assert.ok(T.key(800, 1200, t, '', 0).length > 0);
});
test('R11: Lage zum Motiv', () => {
  assert.strictEqual(P.depthOf({}), 'vor'); assert.strictEqual(P.depthOf({ mask: { src: 'subject', inv: true, soft: 0 } }), 'hinter');
  assert.strictEqual(P.depthOf({ mask: { src: 'z1', inv: false } }), 'andere'); assert.strictEqual(P.depthOf({ mask: { src: 'subject', inv: false } }), 'andere');
  assert.deepStrictEqual(P.depthMask('hinter'), { src: 'subject', inv: true, soft: 0 }); assert.strictEqual(P.depthMask('vor'), null);
  assert.deepStrictEqual(T.parts({ text: 'A', mask: P.depthMask('hinter') }), ['main']);
});
test('J13: Plakat-Text passt in 2:3 und bekommt zwei Zeilen', () => {
  const q = P.quickPatch('Nachtschicht', 'Live im Hafen', base, 2 / 3);
  assert.strictEqual(q.text.text, 'Nachtschicht'); assert.ok(q.text.size <= 0.4 && q.text.size >= 0.03);
  const est = 'Nachtschicht'.length * q.text.size * 0.58 / (2 / 3); assert.ok(est <= 0.87, 'Breite ' + est);
  assert.strictEqual(q.more.length, 1); assert.strictEqual(q.more[0].text, 'Live im Hafen'); assert.ok(q.more[0].size < q.text.size);
  assert.strictEqual(P.quickPatch('Hallo', '', base, 2 / 3).more.length, 0);
  assert.strictEqual(P.quickPatch('  Hallo  ', ' ', base, 2 / 3).text.text, 'Hallo');
});
test('J13: Plakat-Looks aus der Bibliothek', () => {
  const ls = P.posterLooks([{ name: 'A', fam: 'raster' }, { name: 'B', fam: 'plakat' }, { name: 'C', fam: 'plakat' }]);
  assert.deepStrictEqual(ls, [{ name: 'B', index: 1 }, { name: 'C', index: 2 }]);
});
test('Details und Kontrastpunkt meiden den Haupttext, wo Platz ist', () => {
  const t0 = apply(base, { size: 0.3, y: 0.3 }), box = P.mainBox(t0, 2 / 3);
  for (let n = 0; n < 20; n++) {
    const d = P.suggest('details', t0, n, 6, 2 / 3).more[0]; assert.ok(!(d.x > box.x0 && d.x < box.x1 && d.y > box.y0 && d.y < box.y1), 'Detail ' + d.x + '/' + d.y);
    const k = P.suggest('kontrast', t0, n, 6, 2 / 3).more[0]; assert.ok(k.x >= 0.1 && k.x <= 0.9 && k.y >= 0.1 && k.y <= 0.9);
  }
});
