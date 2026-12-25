'use strict';
const test = require('node:test'), assert = require('node:assert');
const Q = require('../ctlxy.js');
const X = { min: -100, max: 100, step: 1 }, Y = { min: 0, max: 2, step: 0.01 };

test('Zwei-Achsen-Feld: Wert und Punkt sind umkehrbar, y waechst nach oben', () => {
  const p = Q.toPoint({ x: 0, y: 1 }, 200, 100, X, Y);
  assert.deepStrictEqual([p.px, p.py], [100, 50]);
  assert.deepStrictEqual(Q.toPoint({ x: -100, y: 2 }, 200, 100, X, Y), { px: 0, py: 0 });
  assert.deepStrictEqual(Q.toPoint({ x: 100, y: 0 }, 200, 100, X, Y), { px: 200, py: 100 });
  assert.deepStrictEqual(Q.fromPoint(100, 50, 200, 100, X, Y), { x: 0, y: 1 });
  assert.deepStrictEqual(Q.fromPoint(-50, 500, 200, 100, X, Y), { x: -100, y: 0 }, 'ausserhalb geklemmt');
  for (const v of [{ x: 37, y: 0.42 }, { x: -64, y: 1.9 }]) { const p2 = Q.toPoint(v, 321, 321, X, Y); assert.deepStrictEqual(Q.fromPoint(p2.px, p2.py, 321, 321, X, Y), v); }
});

test('Zwei-Achsen-Feld: Rundung auf Schritt, Zahlen tippen', () => {
  assert.strictEqual(Q.snap(0.4567, 0, 2, 0.01), 0.46);
  assert.strictEqual(Q.snap(5, 0, 2, 0.01), 2);
  assert.strictEqual(Q.parse('1,5', 0, 2, 0.01), 1.5);
  assert.strictEqual(Q.parse('x', 0, 2, 0.01), null);
  assert.strictEqual(Q.fmtNum(1.5, 0.01), '1,50');
  const r = Q.fromPoint(33.3, 66.6, 100, 100, { min: 0, max: 10, step: 0.5 }, { min: 0, max: 10, step: 2 });
  assert.deepStrictEqual(r, { x: 3.5, y: 4 });
});

test('Zwei-Achsen-Feld: Umschalt sperrt auf die Achse mit dem groesseren Weg', () => {
  assert.strictEqual(Q.lockAxis(2, 1), null);
  assert.strictEqual(Q.lockAxis(20, 5), 'x');
  assert.strictEqual(Q.lockAxis(-3, -30), 'y');
  assert.strictEqual(Q.lockAxis(10, 10), 'x');
});

test('Zwei-Achsen-Feld: Pfeiltasten und Raster', () => {
  const v = { x: 0, y: 1 };
  assert.deepStrictEqual(Q.nudgeXY(v, 'ArrowRight', false, X, Y), { x: 1, y: 1 });
  assert.deepStrictEqual(Q.nudgeXY(v, 'ArrowUp', true, X, Y), { x: 0, y: 1.1 });
  assert.deepStrictEqual(Q.nudgeXY(v, 'ArrowDown', false, X, Y), { x: 0, y: 0.99 });
  assert.deepStrictEqual(Q.nudgeXY({ x: 100, y: 2 }, 'ArrowRight', true, X, Y), { x: 100, y: 2 });
  assert.strictEqual(Q.nudgeXY(v, 'a', false, X, Y), v);
  const g = Q.gridLines(8); assert.strictEqual(g.length, 7); assert.ok(g[3].major && !g[0].major);
});
