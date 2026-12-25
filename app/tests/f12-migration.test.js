'use strict';
/* Stufe 12 F: Migration 14 -> 15 (S.col.cycleSpeed, S.macro.wear, S.mix) und die reinen Teile von fxpre.js, wear.js, mixer.js, fxstart.js;
   Ketten-Reihenfolge der Effekte vor dem Stil (chain.js). Klammer-Parser wie in zones.test.js. */
const test = require('node:test'), assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const root = path.join(__dirname, '..');
globalThis.self = globalThis;
const DD = require(path.join(root, 'data.js')); if (!globalThis.DotData) globalThis.DotData = DD.DotData || DD;
const FP = require(path.join(root, 'fxpre.js')), WE = require(path.join(root, 'wear.js')), MX = require(path.join(root, 'mixer.js')), FS = require(path.join(root, 'fxstart.js'));
const CH = require(path.join(root, 'chain.js'));
const src = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
function grab(name) {
  const m = new RegExp('^  (function ' + name + '[ (]|const ' + name + ' =)', 'm').exec(src); let i = m.index, depth = 0, seen = false, str = null;
  for (; i < src.length; i++) {
    const c = src[i]; if (str) { if (c === String.fromCharCode(92)) i++; else if (c === str) str = null; continue; }
    if (c === '"' || c === "'" || c === '`') { str = c; continue; }
    if (c === '{') { depth++; seen = true; } else if (c === '}') { depth--; if (seen && depth === 0) break; } else if (c === '\n' && !seen && depth === 0 && src[i - 1] === ';') break; else if (c === ';' && !seen && depth === 0 && /^  const/.test(src.slice(m.index, m.index + 8))) break;
  }
  return src.slice(m.index, i + 1);
}
const sb = {}; vm.runInNewContext(['STATE_VERSION', 'MIGRATIONS', 'stateVer', 'migrate'].map(grab).join('\n') + '\nthis.U={STATE_VERSION,MIGRATIONS,migrate};', sb);
const U = sb.U, j = o => JSON.parse(JSON.stringify(o));

test('STATE_VERSION ist 16, die Kette 1..15 ist lueckenlos', () => {
  assert.strictEqual(U.STATE_VERSION, 16);
  for (let v = 1; v < 16; v++) assert.strictEqual(typeof U.MIGRATIONS[v], 'function');
  assert.throws(() => U.migrate({ __v: 17 }), /neueren Version/);
});
test('Migration 14 -> 15: S.mix und die neuen Felder mit "aus"; vorhandenes bleibt; fehlendes col/macro bleibt fehlend', () => {
  const m = U.migrate({ __v: 14, style: { mode: 'raster' }, col: { key: 'bw', cycle: 3 }, macro: { int: 0.5, chaos: 0, hue: 0, sat: 1 } });
  assert.strictEqual(m.__v, 16);
  assert.deepStrictEqual(j(m.mix), { look: '', amt: 0, era: false, year: 1965 });
  assert.strictEqual(m.col.cycleSpeed, 0); assert.strictEqual(m.col.cycle, 3); assert.strictEqual(m.macro.wear, 0); assert.strictEqual(m.macro.int, 0.5);
  const leer = U.migrate({ __v: 14, style: { mode: 'raster' } });
  assert.strictEqual(leer.col, undefined); assert.strictEqual(leer.macro, undefined);
  const neu = U.migrate({ __v: 14, mix: { look: 'look:3', amt: 0.4, era: true, year: 1990 }, col: { cycleSpeed: 0.25 }, macro: { wear: 0.6 } });
  assert.deepStrictEqual(j(neu.mix), { look: 'look:3', amt: 0.4, era: true, year: 1990 }); assert.strictEqual(neu.col.cycleSpeed, 0.25); assert.strictEqual(neu.macro.wear, 0.6);
});
test('alte Staende (__v 13, 14, ohne) laden auf 16 und behalten alle Effekte ohne Vor-Flag', () => {
  [13, 14, undefined].forEach(v => {
    const st = { style: { mode: 'raster' }, fx: [{ uid: 1, id: 'glow', on: true, p: {} }, { uid: 2, id: 'grain', on: true, p: {} }] }; if (v) st.__v = v;
    const m = U.migrate(st); assert.strictEqual(m.__v, 16);
    assert.deepStrictEqual(j(m.fx), st.fx); m.fx.forEach(e => assert.strictEqual(FP.isPre(e), false));
  });
});

test('fxpre: Vor-Flag nur bei erlaubten Effekten; pre()/post() trennen, ohne Flag bleibt die Liste dieselbe', () => {
  const l = [{ uid: 1, id: 'grain', on: true, p: {}, pre: true }, { uid: 2, id: 'glow', on: true, p: {} }, { uid: 3, id: 'echo', on: true, p: {}, pre: true }, { uid: 4, id: 'bokeh', on: false, p: {}, pre: true }];
  assert.deepStrictEqual(FP.pre(l).map(e => e.id), ['grain']);          // echo erlaubt kein Vor-Flag, bokeh ist aus
  assert.deepStrictEqual(FP.post(l).map(e => e.id), ['glow', 'echo']);   // aus + vorher entfaellt aus der Nachliste
  const ohne = [{ uid: 1, id: 'glow', on: true, p: {} }]; assert.strictEqual(FP.post(ohne), ohne); assert.deepStrictEqual(FP.pre(ohne), []);
  assert.strictEqual(FP.can('echo'), false); assert.strictEqual(FP.can('wave'), true);
});
test('chain: Vor-Effekte stehen zwischen Anpassen und Stil, Schluessel und Reihenfolge der uebrigen bleiben', () => {
  const R = { fx: [{ uid: 1, id: 'glow', on: true, p: {} }, { uid: 2, id: 'bokeh', on: true, p: {}, pre: true }, { uid: 3, id: 'grain', on: true, p: {} }], layers: [], text: { on: false } };
  const types = CH.fromStudio(R).nodes.map(n => n.type + (n.fxId ? ':' + n.fxId : ''));
  assert.deepStrictEqual(types, ['stsrc', 'stadjust', 'stfx:bokeh', 'ststyle', 'stfx:glow', 'stfx:grain', 'out']);
  assert.ok(CH.fromStudio(R).nodes.find(n => n.fxId === 'bokeh').pre);
  const R0 = { fx: R.fx.map(e => { const c = Object.assign({}, e); delete c.pre; return c; }), layers: [], text: { on: false } };
  assert.deepStrictEqual(CH.fromStudio(R0).nodes.map(n => n.type + (n.fxId ? ':' + n.fxId : '')), ['stsrc', 'stadjust', 'ststyle', 'stfx:glow', 'stfx:bokeh', 'stfx:grain', 'out']);
  assert.notStrictEqual(CH.keyOf(R), CH.keyOf(R0));
});

test('wear: 0 = keine virtuellen Effekte; mehr Abnutzung = mehr Bausteine, Kennungen eindeutig und hoch', () => {
  assert.deepStrictEqual(WE.effects(0), []); assert.deepStrictEqual(WE.effects(0.003), []);
  const a = WE.effects(0.2).map(e => e.id), b = WE.effects(1).map(e => e.id);
  assert.deepStrictEqual(a, ['hue', 'rgbsplit', 'paper', 'grain']); assert.deepStrictEqual(b, ['hue', 'rgbsplit', 'paper', 'jpeg', 'grain']);
  const u = WE.effects(1).map(e => e.uid); assert.strictEqual(new Set(u).size, u.length); assert.ok(Math.min.apply(null, u) > 900000);
  WE.effects(1).forEach(e => { const d = DotData.fxDefaults(e.id); Object.keys(e.p).forEach(k => assert.ok(k in d, e.id + '.' + k)); });
  assert.ok(WE.effects(1).find(e => e.id === 'grain').p.amt > WE.effects(0.2).find(e => e.id === 'grain').p.amt);
});

test('mixer: plan fuer Mischpult und Zeitreise', () => {
  const ents = MX.ERAS.map((e, i) => ({ id: 'look:' + (10 + i), code: e.code, name: e.name, data: {} }));
  MX.init({ entries: () => ents, part: e => ({ adj: {}, style: { mode: e.id }, col: {}, fx: [], mod: {}, keys: {} }) });
  assert.strictEqual(MX.plan({ look: '', amt: 0.5, era: false, year: 1965 }), null);
  assert.strictEqual(MX.plan({ look: 'look:3', amt: 0, era: false }), null);
  assert.deepStrictEqual(MX.plan({ look: 'look:3', amt: 0.4, era: false }), { from: null, to: 'look:3', amt: 0.4 });
  assert.deepStrictEqual(MX.plan({ look: 'look:3', amt: 1, era: false }), { from: 'look:3', to: null, amt: 0 });
  assert.deepStrictEqual(MX.plan({ era: true, year: 1900 }), { from: 'look:10', to: null, amt: 0 });
  assert.deepStrictEqual(MX.plan({ era: true, year: 2030 }), { from: 'look:16', to: null, amt: 0 });
  const mid = MX.plan({ era: true, year: 1967.5 }); assert.strictEqual(mid.from, 'look:12'); assert.strictEqual(mid.to, 'look:13'); assert.ok(mid.amt > 0 && mid.amt < 1);
  assert.deepStrictEqual(MX.plan({ era: true, year: 1965 }), { from: 'look:12', to: null, amt: 0 });   // genau auf der Epoche: nur dieser Look
  const S = { src: { kind: 'image' }, style: { mode: 'A' }, keys: { x: 1 } }, sb = MX.stateOf(S, 'look:12');
  assert.strictEqual(sb.style.mode, 'look:12'); assert.strictEqual(sb.src, S.src); assert.deepStrictEqual(sb.keys, {}); assert.strictEqual(S.style.mode, 'A');
  assert.strictEqual(MX.stateOf(S, 'look:99'), null);
});
test('fxstart: Startwerte nur fuer einzelne Parameter, D.fxDefaults bleibt unveraendert', () => {
  const d0 = j(DotData.fxDefaults('edge')); const p = FS.params('edge');
  assert.ok(p.thr < d0.thr); assert.strictEqual(p.col, d0.col); assert.deepStrictEqual(j(DotData.fxDefaults('edge')), d0);
  assert.deepStrictEqual(j(FS.params('grain')), j(DotData.fxDefaults('grain')));
  Object.keys(FS.START).filter(id => DotData.fxDef(id)).forEach(id => Object.keys(FS.START[id]).forEach(k => assert.ok(k in DotData.fxDefaults(id), id + '.' + k)));   // scanner, displace, starglint stehen in shaders4.js (Browser-Pruefung)
});

test('Migration 15 -> 16 (Stufe 13 F2): Identitaet; S.mix.n bleibt erhalten, fehlt = aus', () => {
  const mit = { __v: 15, style: { mode: 'raster' }, mix: { look: 'look:3', amt: 0.4, era: false, year: 1965, n: { on: true, shape: 'tri', looks: ['', 'look:3', 'look:5'], w: [0.2, 0.3, 0.5] } } };
  const m = U.migrate(mit); assert.strictEqual(m.__v, 16); assert.deepStrictEqual(j(m.mix), j(mit.mix));
  const ohne = U.migrate({ __v: 15, style: { mode: 'raster' }, mix: { look: '', amt: 0, era: false, year: 1965 } }); assert.strictEqual(ohne.mix.n, undefined);
  [14, 13].forEach(v => assert.strictEqual(U.migrate({ __v: v, style: { mode: 'raster' } }).__v, 16));
});
