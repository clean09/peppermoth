'use strict';
/* Stufe 12 B: Sterne im ASCII (makeattr.js, makers.js), HTML mit Zellengrund (makeattr.js), Stil-Welle im freien Graph (impulse.js: graphWithStyle) */
const test = require('node:test');
const assert = require('node:assert');
const M = require('../makers.js');
require('../makeflora.js');
const A = require('../makeattr.js');
const DI = require('../impulse.js');

const cell = (r, g, b, a) => ({ r, g, b, a });
const ramp = ' .:-=+*#%@'.split('');

test('Sterne: Platz 10 ist ein eigener Teil, schon eine getroffene Stichprobe genuegt, Zeichen nach Helligkeit', () => {
  assert.strictEqual(A.STAR, 10); assert.strictEqual(A.SLOTS, 10);
  const pk = (b, a) => A.pick(cell(0, A.STAR, b, a), 3, 4, ramp.length, 0);
  assert.strictEqual(pk(200, 0), null);                                   // keine Deckung: kein Stern
  assert.strictEqual(A.glyph(pk(70, 7), ramp, ''), '.');                  // schwacher Stern: Punkt
  assert.strictEqual(A.glyph(pk(140, 7), ramp, ''), '+');                 // mittlerer: Plus
  assert.strictEqual(A.glyph(pk(250, 7), ramp, ''), '*');                 // heller: Stern
  // Figur-Plaetze behalten ihre Schwelle (Deckung 30): ein Stengel mit 10 bleibt ohne Wahl
  assert.strictEqual(A.pick(cell(0, 1, 100, 10), 3, 4, 10, 0), null);
  // Farbe: Sternfarbe mal Helligkeit; ohne Angabe ein warmes Weiss
  const cols = A.colsArray([]); cols.star = [1, 0.5, 0];
  assert.deepStrictEqual(A.color(pk(255, 255), cols), [255, 128, 0]);
  assert.ok(A.color(pk(100, 255), cols)[0] < A.color(pk(255, 255), cols)[0]);
  assert.strictEqual(A.color(pk(255, 255), A.colsArray([])).length, 3);
});

test('Sterne: GLSL traegt dieselben Zahlen wie pick() und liest die Sternfarbe', () => {
  const g = A.GLSL;
  assert.ok(g.includes('uStarCol') && g.includes('sl > 9.5 && sl < 10.5'));
  [A.C.starA1, A.C.starA2, A.C.starI0, A.C.starI1, A.C.starI2, A.C.starBase, A.C.starGain].forEach(v => assert.ok(g.includes(String(v)), 'Zahl ' + v));
  assert.ok(g.includes('uPartCol[10]'));
});

test('Sterne: Zeichner setzt Scheiben, die Figur ueberschreibt sie; Zellen: Sterne nur ohne Figur', () => {
  const r = A.raster(40, 40);
  r.dot(10, 10, 1.5, A.STAR, 200); r.dot(30, 30, 1.5, A.STAR, 90);
  const px = (x, y) => Array.from(r.data.slice((y * 40 + x) * 4, (y * 40 + x) * 4 + 4));
  assert.deepStrictEqual(px(10, 10), [0, A.STAR, 200, 255]); assert.deepStrictEqual(px(30, 30), [0, A.STAR, 90, 255]); assert.strictEqual(px(20, 20)[3], 0);
  r.attrOf = o => ({ slot: o.s, age: 1, dir: 0 }); r.part({ s: 2 }); r.beginPath(); r.moveTo(5, 5); r.lineTo(16, 5); r.lineTo(16, 16); r.lineTo(5, 16); r.closePath(); r.fill();
  assert.strictEqual(px(10, 10)[1], 2);                                   // Figur liegt ueber dem Stern
  const cs = A.cells(r.data, 40, 40, 10, 6);                              // 4 x 4 Zellen
  assert.strictEqual(cs.data[(3 * 4 + 3) * 4 + 1], A.STAR);              // Zelle mit nur einem Stern
  assert.strictEqual(cs.data[(0 * 4 + 0) * 4 + 1], 2);                   // Zelle mit Figur: Figur
  assert.ok(cs.data[(3 * 4 + 3) * 4 + 3] >= 1);
});

test('Sterne: Strauss bei Nacht bringt Sterne in die Attribute, bei Papier keine', () => {
  const W = 400, H = 600, st = g => ({ kind: 'strauss', seed: 3, ground: g, grow: 1, p: { strauss: {} } });
  const mk = g => { const r = A.raster(W, H); M.paintAttr(r, st(g), W, H, 0); return r; };
  const n10 = r => { let n = 0; for (let i = 0; i < r.data.length; i += 4) if (r.data[i + 1] === A.STAR && r.data[i + 3]) n++; return n; };
  const a = mk('stars'), b = mk('stars'), p = mk('paper');
  assert.ok(n10(a) > 50, 'Sternpixel: ' + n10(a)); assert.strictEqual(n10(p), 0);
  assert.deepStrictEqual(Buffer.from(a.data), Buffer.from(b.data));       // deterministisch
  // alle Alt-Plaetze der Figur unveraendert vorhanden
  let fig = 0; for (let i = 0; i < a.data.length; i += 4) if (a.data[i + 1] >= 1 && a.data[i + 1] <= 9 && a.data[i + 3]) fig++;
  assert.ok(fig > 500);
});

test('HTML mit Zellengrund: Laeufe je Farbe und Grund, Leerzeichen erben Farbe aber nicht den Grund', () => {
  const ch = ['A', ' ', 'B', 'C'], fg = [[255, 0, 0], null, [255, 0, 0], [0, 255, 0]], bg = [[0, 0, 0], [0, 0, 0], [9, 9, 9], [9, 9, 9]];
  const rs = A.runsBg(4, x => ch[x], x => fg[x], x => bg[x], 0);
  assert.deepStrictEqual(rs, [{ c: '#ff0000', b: '#000000', t: 'A ' }, { c: '#ff0000', b: '#090909', t: 'B' }, { c: '#00ff00', b: '#090909', t: 'C' }]);
  const h = A.html({ cols: 4, rows: 1, ch: x => ch[x], col: x => fg[x], bgc: x => bg[x] }, { fg: '#ffffff', bg: '#000000' });
  assert.ok(h.includes('<span style="color:#ff0000;background:#000000">A </span>')); assert.ok(h.includes('background:#090909'));
  // ohne bgc unveraendert (nur color)
  const h0 = A.html({ cols: 4, rows: 1, ch: x => ch[x], col: x => fg[x] }, { fg: '#ffffff', bg: '#000000' });
  assert.ok(!h0.split('<pre>')[1].includes('background') && h0.includes('<span style="color:#ff0000">A B</span>'));
  // Zeichen maskiert
  assert.ok(A.html({ cols: 2, rows: 1, ch: x => ['<', '&'][x], col: () => null, bgc: () => [1, 2, 3] }, {}).includes('&lt;&amp;'));
});

test('Stil-Welle im freien Graph: jeder Stil-Knoten bekommt den Zielstil, gebundene Knoten lesen aus R2.style', () => {
  const NT = { style: { styleNode: true }, ststyle: { styleNode: true }, studio: {}, look: {}, source: {}, out: {} };
  {
    const R = { style: { mode: 'halftone' }, graph: { on: true, nid: 9, nodes: [
      { id: 1, type: 'source', in: {}, p: {} },
      { id: 2, type: 'style', in: { in: 1 }, p: { style: { mode: 'raster', px: 2 }, col: {} } },
      { id: 3, type: 'look', in: { in: 2 }, p: {}, _R: { style: { mode: 'dither' } } },
      { id: 4, type: 'out', in: { in: 3 }, p: {} }] } };
    const g = DI.graphWithStyle(R, 'ascii', NT);
    assert.strictEqual(g.n, 2); assert.strictEqual(g.cur, 'raster');
    assert.strictEqual(g.graph.nodes[1].p.style.mode, 'ascii'); assert.strictEqual(g.graph.nodes[1].p.style.px, 2);
    assert.strictEqual(g.graph.nodes[2]._R.style.mode, 'ascii');
    assert.strictEqual(R.graph.nodes[1].p.style.mode, 'raster'); assert.strictEqual(R.graph.nodes[2]._R.style.mode, 'dither');   // Original bleibt
    // Graph ohne Stil-Knoten: n = 0 (die Welle hat nichts umzuschalten)
    assert.strictEqual(DI.graphWithStyle({ style: { mode: 'x' }, graph: { nodes: [{ id: 1, type: 'source', in: {}, p: {} }] } }, 'ascii', NT).n, 0);
    // gebundener Stil-Knoten und Studio-Look zaehlen mit, Stil kommt aus R
    const b = DI.graphWithStyle({ style: { mode: 'halftone' }, graph: { nodes: [{ id: 1, type: 'ststyle', bind: 'style', in: {}, p: {} }, { id: 2, type: 'studio', in: { in: 1 }, p: {} }] } }, 'ascii', NT);
    assert.strictEqual(b.n, 2); assert.strictEqual(b.cur, 'halftone');
  }
});
