'use strict';
const test = require('node:test');
const assert = require('node:assert');
const CV = require('../colorvar.js');
const D = {}; (function () { const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'data.js'), 'utf8'); const w = {}; new Function('window', 'self', 'globalThis', src.replace(/\}\)\(typeof window[\s\S]*$/, '})(window)'))(w, w, w); Object.assign(D, w.DotData || {}); })();
const LIST = D.PALETTES.map(p => ({ key: p[0], name: p[1], mode: p[2], colors: p[3] }));

test('Paletten der Daten gelesen', () => { assert.ok(LIST.length >= 20); });

test('pickVariants: fünf verschiedene Paletten, nie die aktuelle, deterministisch', () => {
  const cur = { key: 'riso', colors: ['#0b2d8f', '#efeae0'] };
  for (let set = 0; set < 6; set++) {
    const a = CV.pickVariants(LIST, cur, set), b = CV.pickVariants(LIST, cur, set);
    assert.strictEqual(a.length, 5);
    assert.deepStrictEqual(a.map(x => x.entry.key), b.map(x => x.entry.key));
    assert.strictEqual(new Set(a.map(x => x.entry.key)).size, 5);
    assert.ok(a.every(x => x.entry.key !== 'riso'));
    assert.deepStrictEqual(a.map(x => x.kind), ['sim', 'sim', 'mix', 'con', 'con']);
  }
});

test('pickVariants: nächster Satz ist ein anderer Satz', () => {
  const cur = { key: 'sepia', colors: LIST.find(p => p.key === 'sepia').colors };
  const s0 = CV.pickVariants(LIST, cur, 0).map(x => x.entry.key).join(), s1 = CV.pickVariants(LIST, cur, 1).map(x => x.entry.key).join();
  assert.notStrictEqual(s0, s1);
});

test('pickVariants: ähnliche Stimmung liegt näher als der Kontrast', () => {
  const cur = { key: 'sepia', colors: LIST.find(p => p.key === 'sepia').colors };
  const f = CV.features(cur.colors), r = CV.pickVariants(LIST, cur, 0), d = x => CV.distance(CV.features(x.entry.colors), f);
  assert.ok(d(r[0]) < d(r[3]) && d(r[1]) < d(r[4]));
});

test('pickVariants: kleine Listen und leere Eingaben', () => {
  assert.deepStrictEqual(CV.pickVariants([], { key: 'x', colors: ['#000000', '#ffffff'] }, 0), []);
  assert.strictEqual(CV.pickVariants(LIST.slice(0, 3), { key: 'zz', colors: ['#123456', '#abcdef'] }, 0).length, 3);
});

test('suggestAccent: deterministisch, hohe Sättigung, wiederholter Aufruf = nächster Vorschlag', () => {
  const cols = ['#141210', '#2b4bff', '#efeae0'];
  const a0 = CV.suggestAccent(cols, 0), a1 = CV.suggestAccent(cols, 1);
  assert.strictEqual(a0, CV.suggestAccent(cols.slice(), 0));
  assert.notStrictEqual(a0, a1);
  const seen = new Set(); for (let n = 0; n < 5; n++) { seen.add(CV.suggestAccent(cols, n)); assert.ok(CV.rgb2hsl(CV.hex2rgb(CV.suggestAccent(cols, n)))[1] >= 0.85); }
  assert.strictEqual(seen.size, 5);
  assert.strictEqual(CV.suggestAccent(cols, 5), a0);
});

test('suggestAccent: Komplementär zur mittleren Farbe; graue Palette -> Signalfarben', () => {
  const mid = CV.middleColor(['#000000', '#0000ff', '#ffffff']);
  assert.strictEqual(mid, '#0000ff');
  const h = CV.rgb2hsl(CV.hex2rgb(CV.suggestAccent(['#000000', '#0000ff', '#ffffff'], 0)))[0];
  assert.ok(Math.abs(h - 60) < 2, 'Komplement von Blau = Gelb, war ' + h);
  assert.strictEqual(CV.suggestAccent(['#141210', '#efeae0'], 0), CV.hsl2hex(8, 1, 0.55));
});

test('withAccent: hängt nur an, ändert Bestehendes nicht, Grenze 32', () => {
  const base = ['#141210', '#efeae0'], r = CV.withAccent(base, '#FF3B1F');
  assert.deepStrictEqual(r, ['#141210', '#efeae0', '#ff3b1f']); assert.deepStrictEqual(base, ['#141210', '#efeae0']);
  assert.strictEqual(CV.withAccent(new Array(32).fill('#000000'), '#ff0000'), null);
});

test('accentOk: nur Modi mit Farbplätzen', () => {
  assert.ok(CV.accentOk('luma') && CV.accentOk('nearest') && CV.accentOk('gradient'));
  assert.ok(!CV.accentOk('channels') && !CV.accentOk('original'));
});

test('Vorlagen 2+1: nur hinten angehängt, drei Farben, Vorgänger unverändert', () => {
  const n = D.PALETTES.length, last = D.PALETTES.slice(-3);
  assert.deepStrictEqual(last.map(p => p[0]), ['papsig', 'nachtgelb', 'cremekobalt']);
  last.forEach(p => assert.strictEqual(p[3].length, 3));
  assert.strictEqual(D.PALETTES[n - 4][0], 'zx');
  assert.strictEqual(D.PALETTES[0][0], 'bw');
  assert.strictEqual(new Set(D.PALETTES.map(p => p[0])).size, n);
});
