'use strict';
/* DotLab T0 - Node-Unit-Tests fuer reine Funktionen.
   Aufruf: node tests/unit.test.js   (Exit-Code != 0 bei Fehler)
   app.js ist eine IIFE; die reinen Helfer werden per Klammer-Parser aus dem Quelltext
   herausgeloest und in einer vm ausgewertet (app.js bleibt unveraendert).
   C.halftoneChannel kommt aus dither-core.js (CommonJS-Export). */
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

function grab(name) {
  const m = new RegExp('^  (function ' + name + '[ (]|const ' + name + ' =)', 'm').exec(src);
  if (!m) throw new Error('Funktion nicht gefunden: ' + name);
  let i = m.index, depth = 0, seen = false, str = null;
  for (; i < src.length; i++) {
    const c = src[i];
    if (str) { if (c === String.fromCharCode(92)) i++; else if (c === str) str = null; continue; }
    if (c === '"' || c === "'" || c === '`') { str = c; continue; }
    if (c === '{') { depth++; seen = true; }
    else if (c === '}') { depth--; if (seen && depth === 0) break; }
    else if (c === '\n' && !seen && depth === 0 && src[i - 1] === ';') break;
    else if (c === ';' && !seen && depth === 0 && /^  const/.test(src.slice(m.index, m.index + 8))) break;
  }
  return src.slice(m.index, i + 1);
}
const code = ['clone', 'isObj', 'merge', 'getPath', 'setPath', 'hexLerp', 'keyValue', 'STATE_VERSION', 'MIGRATIONS', 'stateVer', 'migrate'].map(grab).join('\n');
const sb = { DotCurves: require(path.join(root, 'curves.js')) };
vm.runInNewContext(code + '\nthis.U={clone,isObj,merge,getPath,setPath,hexLerp,keyValue,STATE_VERSION,MIGRATIONS,stateVer,migrate};', sb);
const U = sb.U, C = require(path.join(root, 'dither-core.js'));
/* Stufe 9 A: Migration 12 -> 13 fuegt S.make hinzu; diese aelteren Pruefungen vergleichen den uebrigen Inhalt */
const mig = (...a) => { const m = U.migrate(...a); delete m.make; delete m.forces; delete m.weather; delete m.imp; delete m.mix; if (m.col) delete m.col.cycleSpeed; if (m.macro) delete m.macro.wear; return m; };   /* Stufe 10 A: Migration 13 -> 14 fuegt S.forces, S.weather, S.imp hinzu; Stufe 12 F: 14 -> 15 S.mix, col.cycleSpeed, macro.wear */

let pass = 0, fail = 0;
const test = (name, fn) => { try { fn(); pass++; console.log('ok   ' + name); } catch (e) { fail++; console.log('FAIL ' + name + ' -> ' + e.message); } };
const eq = (a, b) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)));

test('clone: tiefe Kopie', () => { const o = { a: { b: [1, 2] } }, c = U.clone(o); c.a.b.push(3); eq(o.a.b, [1, 2]); });
test('merge: verschachtelt, Geschwister bleiben', () => { const t = { a: { x: 1, y: 2 }, b: 5 }; U.merge(t, { a: { y: 9 } }); eq(t, { a: { x: 1, y: 9 }, b: 5 }); });
test('merge: Arrays werden ersetzt, nicht gemischt', () => { const t = { l: [1, 2, 3] }; U.merge(t, { l: [7] }); eq(t.l, [7]); });
test('merge: Quelle wird geklont (keine Referenz)', () => { const s = { a: { x: 1 } }, t = {}; U.merge(t, s); t.a.x = 2; assert.strictEqual(s.a.x, 1); });
test('getPath: einfacher Pfad', () => assert.strictEqual(U.getPath({ a: { b: { c: 4 } } }, 'a.b.c'), 4));
test('getPath: fehlender Pfad -> undefined', () => assert.strictEqual(U.getPath({ a: 1 }, 'x.y.z'), undefined));
test('getPath: fx#uid findet Effekt-Parameter', () => assert.strictEqual(U.getPath({ fx: [{ uid: 3, p: { amt: 0.5 } }] }, 'fx#3.amt'), 0.5));
test('getPath: ly#uid und nd#id', () => { const o = { layers: [{ uid: 2, name: 'L' }], nodes: [{ id: 7, p: { v: 1 } }] }; assert.strictEqual(U.getPath(o, 'ly#2.name'), 'L'); assert.strictEqual(U.getPath(o, 'nd#7.v'), 1); });
test('setPath: setzt tief', () => { const o = { a: { b: 1 } }; U.setPath(o, 'a.b', 5); assert.strictEqual(o.a.b, 5); });
test('setPath: fx#uid', () => { const o = { fx: [{ uid: 1, p: { a: 0 } }, { uid: 2, p: { a: 0 } }] }; U.setPath(o, 'fx#2.a', 9); eq(o.fx.map(f => f.p.a), [0, 9]); });
test('setPath: unbekannter Pfad aendert nichts und wirft nicht', () => { const o = { a: 1 }; U.setPath(o, 'x.y', 3); eq(o, { a: 1 }); });
test('keyValue: leer -> undefined', () => assert.strictEqual(U.keyValue([], 1), undefined));
test('keyValue: vor/nach Bereich klemmt', () => { const ks = [[1, 10], [3, 20]]; assert.strictEqual(U.keyValue(ks, 0), 10); assert.strictEqual(U.keyValue(ks, 9), 20); });
test('keyValue: linear (ease 1)', () => assert.strictEqual(U.keyValue([[0, 0, 1], [2, 10]], 1), 5));
test('keyValue: glatt (ease 0) in der Mitte = Mittelwert', () => assert.strictEqual(U.keyValue([[0, 0, 0], [2, 10]], 1), 5));
test('keyValue: hold (ease 2) bleibt auf Anfangswert', () => assert.strictEqual(U.keyValue([[0, 3, 2], [2, 10]], 1.5), 3));
test('keyValue: Hex-Farben werden gemischt', () => assert.strictEqual(U.keyValue([[0, '#000000', 1], [2, '#ffffff']], 1), '#808080'));
test('keyValue: Boolean springt nicht, bleibt a', () => assert.strictEqual(U.keyValue([[0, true, 1], [2, false]], 1), true));

function img(w, h, f) { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = f(x, y), k = (y * w + x) * 4; d[k] = d[k + 1] = d[k + 2] = v; d[k + 3] = 255; } return d; }
const ht = (d, o) => C.halftoneChannel(d, 32, 32, Object.assign({ outW: 32, outH: 32, cell: 4, angle: 0, sel: 'lum' }, o));
test('halftoneChannel: weiss -> keine Punkte', () => assert.strictEqual(ht(img(32, 32, () => 255)).length, 0));
test('halftoneChannel: schwarz -> Punkte mit amt=1, Stride 6', () => { const o = ht(img(32, 32, () => 0)); assert.ok(o.length > 0 && o.length % 6 === 0); for (let i = 2; i < o.length; i += 6) assert.ok(Math.abs(o[i] - 1) < 1e-9); });
test('halftoneChannel: invert tauscht dunkel/hell', () => { assert.ok(ht(img(32, 32, () => 255), { invert: true }).length > 0); assert.strictEqual(ht(img(32, 32, () => 0), { invert: true }).length, 0); });
test('halftoneChannel: groesserer Zellwert -> weniger Punkte', () => assert.ok(ht(img(32, 32, () => 0), { cell: 8 }).length < ht(img(32, 32, () => 0), { cell: 4 }).length));
test('halftoneChannel: deterministisch', () => { const d = img(32, 32, (x, y) => (x * 8 + y * 3) & 255); eq(ht(d, { angle: 30 }), ht(d, { angle: 30 })); });
test('halftoneChannel: CMYK-Kanal k bei Schwarz = 1, c bei Schwarz = 0', () => { const d = img(32, 32, () => 0); const k = ht(d, { sel: 'k' }); assert.ok(k.length > 0 && Math.abs(k[2] - 1) < 1e-9); assert.strictEqual(ht(d, { sel: 'c' }).length, 0); });

/* T14: Versionierung / Migrationskette */
test('migrate: alter State ohne __v wird auf aktuelle Version gehoben', () => { const o = { style: 'x', fx: [{ uid: 1 }] }, m = mig(o); assert.strictEqual(m.__v, U.STATE_VERSION); delete m.__v; eq(m, o); assert.strictEqual(o.__v, undefined); });
test('migrate: aktueller State bleibt unveraendert', () => { const o = { style: 'x', __v: U.STATE_VERSION, a: { b: 1 } }; eq(mig(o), o); });
test('migrate: neuere Version (v=99) wird abgelehnt', () => { assert.throws(() => U.migrate({ __v: 99 }), /neueren Version/); assert.throws(() => U.migrate({}, 99), /neueren Version/); });
test('migrate: from-Parameter (Projekt-head.v) wird verwendet', () => { assert.strictEqual(mig({ style: 1 }, 1).__v, U.STATE_VERSION); });
test('stateVer: fehlend/ungueltig = 1', () => { assert.strictEqual(U.stateVer({}), 1); assert.strictEqual(U.stateVer(null), 1); assert.strictEqual(U.stateVer({ __v: 'x' }), 1); assert.strictEqual(U.stateVer({ __v: 3 }), 3); });
test('MIGRATIONS: lueckenlose Kette bis STATE_VERSION', () => { for (let v = 1; v < U.STATE_VERSION; v++) assert.strictEqual(typeof U.MIGRATIONS[v], 'function'); });
test('migrate F1: Stand 3 (ohne Masken) bleibt inhaltlich gleich, Stand 4 mit Masken bleibt erhalten', () => {
  assert.ok(U.STATE_VERSION >= 10);
  const alt = { __v: 3, style: { mode: 'raster' }, fx: [{ uid: 1, id: 'glow', on: true, p: {} }] };
  const m3 = mig(alt); assert.strictEqual(m3.__v, U.STATE_VERSION); delete m3.__v; const a2 = JSON.parse(JSON.stringify(alt)); delete a2.__v; eq(m3, a2);
  const neu = { __v: U.STATE_VERSION, style: { mode: 'raster', mask: { src: 'subject', inv: false, soft: 3 } }, fx: [{ uid: 1, id: 'glow', on: true, p: {}, mask: { src: 'subject', inv: true, soft: 0 } }] };
  eq(mig(neu), neu);
});

test('migrate I1: Stand 5 (ohne style.sep) bleibt inhaltlich gleich und wird auf 6 gehoben', () => {
  const alt = { __v: 5, style: { mode: 'halftone' }, fx: [] }, m = mig(alt); assert.strictEqual(m.__v, U.STATE_VERSION); delete m.__v; const a2 = JSON.parse(JSON.stringify(alt)); delete a2.__v; eq(m, a2);
});

/* T16: Parameter-Schema */
const GS = require(path.join(root, 'tools', 'gen-schema.js'));
const { SCHEMA } = require(path.join(root, 'schema.js'));
const sbR = { SCHEMA, S: { fx: [] }, D: {} };
vm.runInNewContext('const REG = {};\n' + ['schemaRange', 'paramInfo', 'rangeOf', 'keyLabel'].map(grab).join('\n') + '\nthis.R={rangeOf,paramInfo,keyLabel};', sbR);
test('Schema: jedes Blatt-Feld aus defaults() hat einen Eintrag', () => { const lv = GS.leaves(GS.evalDefaults(src), '', []); const miss = lv.filter(([p]) => !SCHEMA[p]).map(x => x[0]); assert.deepStrictEqual(miss, []); assert.ok(lv.length > 150); });
test('Schema: Slider-Eintraege haben gueltigen Bereich, Standardwert liegt darin', () => { for (const p in SCHEMA) { const e = SCHEMA[p]; if (e.min == null) continue; assert.ok(e.min < e.max && e.step > 0, p); if (e.def != null) assert.ok(e.def >= e.min && e.def <= e.max, p + ' def ausserhalb'); } });
test('rangeOf: Slider-Pfad ohne gebautes Panel liefert Bereich aus dem Schema', () => { const r = sbR.R.rangeOf('gen.zoom'); assert.ok(r); assert.deepStrictEqual([r.min, r.max, r.step], [0.2, 5, 0.01]); assert.strictEqual(sbR.R.keyLabel('gen.zoom'), 'Zoom'); });
test('rangeOf: unbekannter Pfad -> null, keyLabel faellt auf Pfadende zurueck; Nicht-Slider -> null', () => { assert.strictEqual(sbR.R.rangeOf('gibt.es.nicht'), null); assert.strictEqual(sbR.R.keyLabel('gibt.es.nicht'), 'nicht'); assert.strictEqual(sbR.R.rangeOf('style.mode'), null); });

test('migrate I7: Stand 6 (ohne matrix/ht.custom) bleibt inhaltlich gleich und wird auf 7 gehoben; Stand 7 mit eigener Matrix/Form bleibt erhalten', () => {
  const alt = { __v: 6, style: { mode: 'raster', algo: 'bayer8' }, fx: [] }, m = mig(alt); assert.strictEqual(m.__v, U.STATE_VERSION); delete m.__v; const a2 = JSON.parse(JSON.stringify(alt)); delete a2.__v; eq(m, a2);
  const neu = { __v: U.STATE_VERSION, style: { mode: 'halftone', algo: 'custom', matrix: { n: 4, data: new Array(16).fill(0.5) }, ht: { shape: 'custom', custom: { n: 64, data: 'QAA=' } } }, fx: [] };
  eq(mig(neu), neu);
  assert.throws(() => U.migrate({ __v: U.STATE_VERSION + 1 }), /neueren Version/);
});

test('migrate I2: Stand 7 (ohne depth) bleibt inhaltlich gleich und wird auf 8 gehoben; Stand 8 mit eingeschalteter Tiefe bleibt erhalten', () => {
  assert.ok(U.STATE_VERSION >= 10);
  const alt = { __v: 7, style: { mode: 'raster' }, fx: [] }, m = mig(alt); assert.strictEqual(m.__v, U.STATE_VERSION); delete m.__v; const a2 = JSON.parse(JSON.stringify(alt)); delete a2.__v; eq(m, a2);
  const neu = { __v: U.STATE_VERSION, style: { mode: 'raster' }, fx: [], depth: { on: true, amt: 0.7, layers: 3, auto: false, mouse: true } };
  eq(mig(neu), neu);
  assert.throws(() => U.migrate({ __v: U.STATE_VERSION + 1 }), /neueren Version/);
  /* S4 (8->9): Stand 8 ohne Textfelder bleibt gleich, Stand 9 mit Verformung bleibt erhalten */
  const t8 = { __v: 8, text: { on: true, text: 'A' }, fx: [] }, m8 = mig(t8); assert.strictEqual(m8.__v, U.STATE_VERSION); delete m8.__v; eq(m8, { text: { on: true, text: 'A' }, fx: [] });
  const t9 = { __v: U.STATE_VERSION, text: { on: true, text: 'A', warp: { type: 'bogen', amt: 0.4, phase: 0 }, stack: { n: 3, dy: 0.1 }, fill: true, squash: 0.8, mat: { id: 'chrom', env: 'auto', amt: 1 }, more: [{ text: 'B' }] }, fx: [] };
  eq(mig(t9), t9);
  /* defaults(): Tiefe ist standardmaessig aus, damit alle Bilder wie vorher bleiben */
  const dd = GS.evalDefaults(src); assert.deepStrictEqual(JSON.parse(JSON.stringify(dd.depth)), { on: false, amt: 0.5, layers: 2, auto: true, mouse: true });
});

console.log('\n' + pass + ' ok, ' + fail + ' fehlgeschlagen');
process.exit(fail ? 1 : 0);
