'use strict';
/* Phase 4 F2: Kurven (curves.js) und Stilwechsel-Fenster; keyValue/applyKeys/Migration aus app.js wie in unit.test.js */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const Cv = require(path.join(root, 'curves.js'));
const src = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
function grab(name) {
  const m = new RegExp('^  (function ' + name + '[ (]|const ' + name + ' =)', 'm').exec(src);
  if (!m) throw new Error('nicht gefunden: ' + name);
  let i = m.index, depth = 0, seen = false, str = null;
  for (; i < src.length; i++) {
    const c = src[i];
    if (str) { if (c === String.fromCharCode(92)) i++; else if (c === str) str = null; continue; }
    if (c === '"' || c === "'" || c === '`') { str = c; continue; }
    if (c === '{') { depth++; seen = true; } else if (c === '}') { depth--; if (seen && depth === 0) break; }
    else if (c === ';' && !seen && depth === 0 && /^  const/.test(src.slice(m.index, m.index + 8))) break;
  }
  return src.slice(m.index, i + 1);
}
const sb = { DotCurves: Cv, S: { keys: {} } };
vm.runInNewContext(['getPath', 'setPath', 'hexLerp', 'keyValue', 'applyKeys', 'STATE_VERSION', 'MIGRATIONS', 'stateVer', 'migrate'].map(grab).join('\n') + '\nthis.U={getPath,setPath,keyValue,applyKeys,STATE_VERSION,migrate};', sb);
const U = sb.U, near = (a, b, e = 1e-3) => assert.ok(Math.abs(a - b) < e, a + ' != ' + b);

test('cubicBezier: Endpunkte und Gerade', () => {
  assert.strictEqual(Cv.cubicBezier(0, [0.42, 0, 0.58, 1]), 0); assert.strictEqual(Cv.cubicBezier(1, [0.42, 0, 0.58, 1]), 1);
  for (const u of [0.1, 0.25, 0.5, 0.9]) near(Cv.cubicBezier(u, Cv.LINEAR), u, 1e-4);
});
test('cubicBezier: weich als Bezier = Smoothstep', () => { for (const u of [0.1, 0.25, 0.5, 0.75]) near(Cv.cubicBezier(u, Cv.SMOOTH), u * u * (3 - 2 * u), 1e-4); });
test('cubicBezier: Ein langsamer, Aus schneller als linear bei u=0,25; Ueberschwingen ueber 1', () => {
  assert.ok(Cv.cubicBezier(0.25, [0.42, 0, 1, 1]) < 0.25); assert.ok(Cv.cubicBezier(0.25, [0, 0, 0.58, 1]) > 0.25);
  let mx = 0; for (let i = 0; i <= 100; i++) mx = Math.max(mx, Cv.cubicBezier(i / 100, [0.34, 1.56, 0.64, 1])); assert.ok(mx > 1.05);
});
test('cubicBezier: steile Kurve (Bisektion/Newton-Fehlschlag) bleibt monoton und endlich', () => {
  const bz = [0.99, 0, 0.01, 1]; let last = -1;
  for (let i = 0; i <= 200; i++) { const y = Cv.cubicBezier(i / 200, bz); assert.ok(isFinite(y) && y >= -1e-6 && y <= 1 + 1e-6); assert.ok(y >= last - 1e-6); last = y; }
});
test('cubicBezier/ease: ungueltige Griffe fallen auf linear bzw. weich zurueck', () => {
  assert.strictEqual(Cv.cubicBezier(0.3, null), 0.3); assert.strictEqual(Cv.cubicBezier(0.3, [NaN, 0, 1, 1]), 0.3);
  near(Cv.ease(0.5, 3, undefined), 0.5); near(Cv.ease(0.25, 0), 0.25 * 0.25 * (3 - 0.5));
});
test('cleanBz: klemmt x auf 0..1 und y auf -0,5..1,5', () => { assert.deepStrictEqual(Cv.cleanBz([2, 9, -1, -9]), [1, 1.5, 0, -0.5]); assert.strictEqual(Cv.cleanBz([1, 2, 3]), null); });
test('setCurve/presetOf: 4. Element nur bei Kurve', () => {
  const k = [1, 5, 0]; Cv.setCurve(k, 3, [0.42, 0, 1, 1]); assert.strictEqual(k.length, 4); assert.strictEqual(Cv.presetOf(k).id, 'in');
  Cv.setCurve(k, 1); assert.strictEqual(k.length, 3); assert.strictEqual(k[2], 1); assert.strictEqual(Cv.presetOf(k).id, 'linear');
  assert.strictEqual(Cv.presetOf([0, 0, 3, [0.1, 0.2, 0.3, 0.4]]), null);
});
test('keyValue: Kurve (ease 3) weicht bei t=0,25 messbar von weich ab', () => {
  const smooth = U.keyValue([[0, 0, 0], [1, 100, 0]], 0.25), curve = U.keyValue([[0, 0, 3, [0.42, 0, 1, 1]], [1, 100, 0]], 0.25);
  near(smooth, 15.625, 1e-6); assert.ok(smooth - curve > 5, smooth + ' vs ' + curve);
});
test('keyValue: alte Schluessel mit 3 Elementen und ease 3 ohne Griffe verhalten sich wie vorher', () => {
  assert.strictEqual(U.keyValue([[0, 0, 0], [2, 10]], 1), 5); assert.strictEqual(U.keyValue([[0, 0, 1], [2, 10]], 0.5), 2.5);
  near(U.keyValue([[0, 0, 3], [1, 100]], 0.25), 15.625, 1e-6);
});
test('keyValue: Palettenfarbe (Hex) mit Kurve', () => { assert.strictEqual(U.keyValue([[0, '#000000', 1], [4, '#ffffff']], 2), '#808080'); assert.strictEqual(U.keyValue([[0, '#000000', 1], [4, '#ffffff']], 1), '#404040'); });
test('getPath/setPath: Zahlen-Schluessel fuer Arrays (col.colors.1)', () => {
  const o = { col: { colors: ['#000000', '#111111', '#222222'] } };
  assert.strictEqual(U.getPath(o, 'col.colors.1'), '#111111'); U.setPath(o, 'col.colors.1', '#abcdef'); assert.deepStrictEqual(o.col.colors, ['#000000', '#abcdef', '#222222']);
});
test('applyKeys: Farbschluessel jenseits der Palettenlaenge werden ignoriert', () => {
  sb.S.keys = { 'col.colors.1': [[0, '#000000', 1], [4, '#ffffff']], 'col.colors.5': [[0, '#ff0000']] };
  const R = { col: { colors: ['#111111', '#222222'] } }; U.applyKeys(R, 2);
  assert.deepStrictEqual(R.col.colors, ['#111111', '#808080']);
});
test('fadeAt: Fenster vor dem Schluessel, Mitte dazwischen, danach neuer Stil', () => {
  const ks = [[0, 'raster', 0], [4, 'halftone', 0]];
  assert.deepStrictEqual(Cv.fadeAt(ks, 3, 0.5), { mode: 'raster', from: null, amt: 0 });
  const mid = Cv.fadeAt(ks, 3.75, 0.5); assert.strictEqual(mid.mode, 'halftone'); assert.strictEqual(mid.from, 'raster'); near(mid.amt, 0.5, 1e-9);
  const early = Cv.fadeAt(ks, 3.6, 0.5); assert.ok(early.amt > 0 && early.amt < 0.5);
  assert.deepStrictEqual(Cv.fadeAt(ks, 4, 0.5), { mode: 'halftone', from: null, amt: 1 });
  assert.deepStrictEqual(Cv.fadeAt(ks, 7, 0.5), { mode: 'halftone', from: null, amt: 1 });
});
test('fadeAt: Halten und Fenster 0 springen; gleiche Stile mischen nie; Fenster kuerzer als Segment', () => {
  assert.strictEqual(Cv.fadeAt([[0, 'a', 2], [4, 'b']], 3.9, 0.5).from, null);
  assert.strictEqual(Cv.fadeAt([[0, 'a', 0], [4, 'b']], 3.9, 0).from, null);
  assert.strictEqual(Cv.fadeAt([[0, 'a', 0], [4, 'a']], 3.9, 0.5).from, null);
  const f = Cv.fadeAt([[0, 'a', 0], [0.2, 'b']], 0.1, 5); assert.strictEqual(f.from, 'a'); assert.ok(f.amt > 0 && f.amt < 1);
  assert.strictEqual(Cv.fadeAt([], 1, 0.5), null); assert.strictEqual(Cv.fadeAt([[1, 'x']], 0, 0.5).mode, 'x');
});
test('Migration 4 -> 5 ist Identitaet, Schluessel mit 4. Element bleiben erhalten', () => {
  assert.ok(U.STATE_VERSION >= 5);
  const st = { __v: 4, keys: { 'fx#1.amt': [[0, 1, 3, [0.42, 0, 1, 1]], [2, 2]] }, anim: { xfade: 1 } };
  const m = U.migrate(JSON.parse(JSON.stringify(st)));
  assert.strictEqual(m.__v, U.STATE_VERSION); assert.strictEqual(JSON.stringify(m.keys), JSON.stringify(st.keys)); assert.strictEqual(m.anim.xfade, 1);
  const alt = U.migrate({ __v: 3, keys: { a: [[0, 1, 0], [1, 2]] } }); assert.strictEqual(JSON.stringify(alt.keys.a), "[[0,1,0],[1,2]]");
});
test('JSON-Rundlauf (Projekt speichern/oeffnen) erhaelt Kurven', () => {
  const ks = [[0, 0, 3, [0.34, 1.56, 0.64, 1]], [1, 100, 0]];
  const back = JSON.parse(JSON.stringify(ks)); assert.deepStrictEqual(back, ks);
  assert.strictEqual(U.keyValue(back, 0.5), U.keyValue(ks, 0.5));
});
