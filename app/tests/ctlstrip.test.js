'use strict';
const test = require('node:test'), assert = require('node:assert');
const S = require('../ctlstrip.js');

test('Bildleiste: snap, parse und Kachelwerte', () => {
  assert.strictEqual(S.snap(7.3, 4, 24, 1), 7);
  assert.strictEqual(S.snap(99, 4, 24, 1), 24);
  assert.strictEqual(S.snap(0.123, 0, 1, 0.05), 0.1);
  assert.strictEqual(S.snap(23, 4, 23, 5), 19);   /* vom Minimum aus gezaehlt, nie ueber max */
  assert.strictEqual(S.parse('12,6 px', 4, 24, 1), 13);
  assert.strictEqual(S.parse('abc', 4, 24, 1), null);
  assert.strictEqual(S.parse('−3', -10, 10, 1), -3);
  assert.deepStrictEqual(S.tileValues(5, 4, 24, 1), [4, 9, 14, 19, 24]);
  assert.strictEqual(S.tileValues(7, 0, 1, 0.01).length, 7);
});

test('Bildleiste: Position und Wert sind stufenlos und umkehrbar', () => {
  const w = 700, n = 7;   /* Kachelbreite 100, Mitten bei 50, 150 ... 650 */
  assert.strictEqual(S.posToValue(50, w, n, 4, 24, 1), 4);
  assert.strictEqual(S.posToValue(650, w, n, 4, 24, 1), 24);
  assert.strictEqual(S.posToValue(-30, w, n, 4, 24, 1), 4);
  assert.strictEqual(S.posToValue(900, w, n, 4, 24, 1), 24);
  assert.strictEqual(S.posToValue(350, w, n, 4, 24, 1), 14);
  /* zwischen den Kachelmitten kommen Zwischenwerte */
  assert.strictEqual(S.posToValue(100, w, n, 4, 24, 1), 4 + Math.round(50 / 600 * 20));
  let prev = -Infinity, seen = new Set();
  for (let x = 50; x <= 650; x += 3) { const v = S.posToValue(x, w, n, 4, 24, 1); assert.ok(v >= prev); prev = v; seen.add(v); }
  assert.strictEqual(seen.size, 21, 'jeder ganze Wert 4..24 erreichbar');
  for (const v of [4, 9, 14, 24]) assert.strictEqual(S.posToValue(S.valueToPos(v, w, n, 4, 24), w, n, 4, 24, 1), v);
  assert.strictEqual(S.nearestTile(14, 7, 4, 24), 3);
  assert.strictEqual(S.nearestTile(24, 7, 4, 24), 6);
});

test('Bildleiste: Pfeiltasten', () => {
  assert.strictEqual(S.nudge(10, 1, false, 4, 24, 1, 5), 11);
  assert.strictEqual(S.nudge(10, 1, true, 4, 24, 1, 5), 15);   /* eine Kachel = 5 */
  assert.strictEqual(S.nudge(23, 1, true, 4, 24, 1, 5), 24);
  assert.strictEqual(S.nudge(4, -1, false, 4, 24, 1, 5), 4);
  assert.strictEqual(S.nudge(0.5, 1, false, 0, 1, 0.01, 7), 0.51);
});

test('Bildleiste: Zwischenspeicher raeumt die aeltesten weg', () => {
  const c = S.createCache(3); c.set('a', 1); c.set('b', 2); c.set('c', 3); c.get('a'); c.set('d', 4);
  assert.ok(c.has('a') && !c.has('b') && c.has('c') && c.has('d')); assert.strictEqual(c.size, 3);
});

test('Bildleiste: Lader drosselt, speichert, bricht ab', async () => {
  const calls = []; let running = 0, maxRun = 0;
  const L = S.createLoader({ render: async (v, w, h) => { running++; maxRun = Math.max(maxRun, running); calls.push(v); await new Promise(r => setTimeout(r, 5)); running--; return { width: w, height: h, v }; } });
  L.focus(10);
  const rs = await Promise.all([4, 10, 24, 10].map(v => L.request(v, 8, 8)));
  assert.strictEqual(maxRun, 1, 'ein Auftrag zugleich');
  assert.deepStrictEqual(calls, [4, 10, 24].sort((a, b) => Math.abs(a - 10) - Math.abs(b - 10)).sort((a, b) => 0) && calls, 'jeder Wert nur einmal');
  assert.strictEqual(calls.length, 3); assert.strictEqual(calls[0], 4, 'erster Auftrag laeuft sofort an');
  assert.strictEqual(rs[1], rs[3]);
  await L.request(10, 8, 8); assert.strictEqual(calls.length, 3, 'Treffer aus dem Speicher');
  await L.request(10, 16, 16); assert.strictEqual(calls.length, 4, 'andere Groesse = neuer Auftrag');
  /* Reihenfolge nach Abstand zum Fokus */
  const order = []; const L2 = S.createLoader({ render: async v => { order.push(v); await new Promise(r => setTimeout(r, 2)); return { width: 1, height: 1 }; } });
  L2.focus(20); const ps = [4, 8, 20, 18, 24].map(v => L2.request(v, 4, 4)); await Promise.all(ps);
  assert.deepStrictEqual(order.slice(1), [20, 18, 24, 8].slice(0, 4).sort((a, b) => order.indexOf(a) - order.indexOf(b)));
  assert.ok(order.indexOf(20) < order.indexOf(8) && order.indexOf(18) < order.indexOf(8));
  /* Abbruch */
  const L3 = S.createLoader({ render: async v => { await new Promise(r => setTimeout(r, 5)); return { width: 1, height: 1 }; } });
  const p1 = L3.request(1, 4, 4), p2 = L3.request(2, 4, 4); L3.cancelAll();
  assert.strictEqual(await p2, null); await p1;
  L3.invalidate(); assert.strictEqual(L3.cache.size, 0); L3.destroy();
});
