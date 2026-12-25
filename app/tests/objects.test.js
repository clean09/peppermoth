'use strict';
/* DotLab Stufe 8 O1 - Node-Tests fuer objects.js (Objektmodell) und die Migration 9 -> 10.
   Aufruf: node --test tests/objects.test.js */
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), vm = require('vm'), path = require('path');
const root = path.join(__dirname, '..');
const O = require(path.join(root, 'objects.js'));
const GS = require(path.join(root, 'tools', 'gen-schema.js'));
const src = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const j = v => JSON.parse(JSON.stringify(v));

// app.js ist eine IIFE: reine Helfer wie in unit.test.js herausloesen
function grab(name) {
  const m = new RegExp('^  (function ' + name + '[ (]|const ' + name + ' =)', 'm').exec(src);
  if (!m) throw new Error('nicht gefunden: ' + name);
  let i = m.index, depth = 0, seen = false, str = null;
  for (; i < src.length; i++) {
    const c = src[i];
    if (str) { if (c === '\\') i++; else if (c === str) str = null; continue; }
    if (c === '"' || c === "'" || c === '`') { str = c; continue; }
    if (c === '{') { depth++; seen = true; } else if (c === '}') { depth--; if (seen && depth === 0) break; }
    else if (c === '\n' && !seen && depth === 0 && src[i - 1] === ';') break;
    else if (c === ';' && !seen && depth === 0 && /^ {2}const/.test(src.slice(m.index, m.index + 8))) break;
  }
  return src.slice(m.index, i + 1);
}
const sb = { DotCurves: require(path.join(root, 'curves.js')) };
vm.runInNewContext(['clone', 'isObj', 'merge', 'getPath', 'setPath', 'STATE_VERSION', 'MIGRATIONS', 'stateVer', 'migrate'].map(grab).join('\n') + '\nthis.U={clone,merge,getPath,setPath,STATE_VERSION,MIGRATIONS,stateVer,migrate};', sb);
const U = sb.U;
const DEF = GS.evalDefaults(src);
const fxDef = id => (id === 'glow' ? { amt: 0.5, r: 8 } : {});
const layer = (role, extra) => Object.assign({ uid: 7, name: 'x', on: true, role, opacity: 1, blend: 'normal' }, extra || {});

test('placeOf: Platz folgt der Rolle, bg hat keinen', () => {
  assert.strictEqual(O.placeOf(layer('src')), 'with');
  assert.strictEqual(O.placeOf(layer('top')), 'asis');
  assert.strictEqual(O.placeOf(layer('bg')), 'bg');
  assert.strictEqual(O.placeOf(layer('top', { place: 'own' })), 'own');
  assert.strictEqual(O.placeOf(layer('src', { place: 'own' })), 'with');   // Rolle wurde im alten Bedienfeld geaendert: Rolle gewinnt
  assert.strictEqual(O.placeOf(layer('top', { place: 'quatsch' })), 'asis');
});

test('setPlace haelt die Rolle konsistent', () => {
  const L = layer('src'); O.setPlace(L, 'own');
  assert.deepStrictEqual([L.role, L.place], ['top', 'own']);
  O.setPlace(L, 'with'); assert.deepStrictEqual([L.role, L.place], ['src', 'with']);
  O.setPlace(L, 'asis'); assert.deepStrictEqual([L.role, L.place], ['top', 'asis']);
  O.setPlace(L, 'ungueltig'); assert.strictEqual(L.place, 'asis');
  const B = layer('bg'); O.setPlace(B, 'own', DEF); assert.strictEqual(B.role, 'top'); assert.ok(B.look);   // mit fromS entsteht der Look
});

test('ensureLook: Kopie des Projekt-Looks ohne Maskenverweise, unabhaengig vom Projekt', () => {
  const S = j(DEF); S.style.mask = { src: 'subject', inv: false, soft: 0 }; S.fx = [{ uid: 3, id: 'glow', on: true, p: { amt: 1 }, mask: { src: 'subject', inv: true, soft: 0 }, open: true }];
  const L = layer('top'), look = O.ensureLook(L, S);
  assert.deepStrictEqual(Object.keys(look).sort(), ['adj', 'col', 'fx', 'style']);
  assert.strictEqual(look.style.mask, undefined); assert.strictEqual(look.fx[0].mask, undefined); assert.strictEqual(look.fx[0].open, undefined);
  look.style.px = 99; look.fx[0].p.amt = 5; assert.notStrictEqual(S.style.px, 99); assert.strictEqual(S.fx[0].p.amt, 1);
  assert.strictEqual(O.ensureLook(L, DEF), look);   // vorhandener Look bleibt
});

test('normalize: alte Ebene bleibt bildgleich (nur Platz aus der Rolle)', () => {
  for (const role of ['src', 'top', 'bg']) {
    const a = layer(role), b = O.normalize(j(a), DEF, fxDef);
    assert.strictEqual(b.look, null); assert.strictEqual(b.shape, null); assert.strictEqual(b.follow, false);
    assert.strictEqual(b.role, a.role); assert.strictEqual(b.opacity, a.opacity);
    if (role === 'bg') assert.strictEqual(b.place, undefined); else assert.strictEqual(b.place, role === 'src' ? 'with' : 'asis');
  }
});

test('normalize: Look wird aus den Defaults aufgefuellt, Effekte bekommen Parameter', () => {
  const L = O.normalize(layer('top', { place: 'own', look: { style: { mode: 'ascii' }, fx: [{ id: 'glow', p: { r: 3 } }, { nix: 1 }] } }), DEF, fxDef);
  assert.strictEqual(L.look.style.mode, 'ascii');
  assert.deepStrictEqual(Object.keys(L.look.style).sort(), Object.keys(DEF.style).sort());
  assert.deepStrictEqual(j(L.look.adj), j(DEF.adj)); assert.deepStrictEqual(j(L.look.col), j(DEF.col));
  assert.strictEqual(L.look.fx.length, 1); assert.deepStrictEqual(L.look.fx[0].p, { amt: 0.5, r: 3 }); assert.strictEqual(L.look.fx[0].on, true);
  assert.ok(Number.isFinite(L.look.fx[0].uid));
  const again = j(L); O.normalize(again, DEF, fxDef); assert.deepStrictEqual(again, L);   // idempotent
  const own = O.normalize(layer('top', { place: 'own' }), DEF, fxDef); assert.deepStrictEqual(j(own.look.style), j(DEF.style));   // own ohne Look -> Standard-Look
});

test('normalize: Form wird begrenzt, ohne Zone entfaellt sie', () => {
  assert.strictEqual(O.normalizeShape({ inv: true }), null);
  assert.deepStrictEqual(O.normalizeShape({ zone: 'a', soft: 99, str: 7, inv: 1 }), { zone: 'a', inv: true, soft: O.SOFT_MAX, str: 1 });
  assert.deepStrictEqual(O.normalizeShape({ zone: 'a' }), { zone: 'a', inv: false, soft: 0, str: 1 });
  assert.strictEqual(O.normalizeShape({ zone: 'a', str: 0 }).str, 0);
  assert.strictEqual(O.normalize(layer('top', { shape: { zone: '' } }), DEF, fxDef).shape, null);
});

test('Formspeicher: setzen, lesen, Version steigt, Pruefung, loeschen', () => {
  O.masks.clear();
  const d = new Uint8Array(6).fill(255);
  assert.strictEqual(O.masks.set('a', d, 3, 2), true);
  assert.strictEqual(O.masks.set('b', d, 4, 2), false);   // Laenge passt nicht
  assert.strictEqual(O.masks.set('', d, 3, 2), false);
  const v1 = O.masks.get('a').ver; O.masks.set('a', d, 3, 2); assert.ok(O.masks.get('a').ver > v1);
  assert.deepStrictEqual(O.masks.keys(), ['a']); assert.strictEqual(O.masks.has('a'), true);
  assert.strictEqual(O.masks.del('a'), true); assert.strictEqual(O.masks.get('a'), null);
});

test('setShape/clearShape: eigener Schluessel je Ebene', () => {
  O.masks.clear();
  const L = layer('top'), d = new Uint8Array(4).fill(200);
  assert.strictEqual(O.setShape(L, d, 2, 2, { soft: 4, inv: true }), true);
  assert.deepStrictEqual(L.shape, { zone: 'shape:7', inv: true, soft: 4, str: 1 });
  assert.ok(O.masks.has('shape:7'));
  O.clearShape(L); assert.strictEqual(L.shape, null); assert.strictEqual(O.masks.has('shape:7'), false);
  const M = layer('top', { shape: { zone: 'gemeinsam' } }); O.masks.set('gemeinsam', d, 2, 2); O.clearShape(M); assert.ok(O.masks.has('gemeinsam'));   // fremde Zone bleibt
});

test('packZones: nur benutzte Register-Zonen, ohne subject, ohne Doppelte', () => {
  O.masks.clear();
  const d = new Uint8Array(4).fill(255); O.masks.set('shape:1', d, 2, 2); O.masks.set('unbenutzt', d, 2, 2);
  const ls = [layer('top', { uid: 1, shape: { zone: 'shape:1' } }), layer('top', { uid: 2, shape: { zone: 'shape:1' } }), layer('top', { uid: 3, shape: { zone: 'subject' } }), layer('top', { uid: 4, shape: { zone: 'fehlt' } }), layer('top', { uid: 5 })];
  const p = O.packZones(ls); assert.strictEqual(p.length, 1); assert.deepStrictEqual([p[0].key, p[0].w, p[0].h, p[0].bytes.length], ['shape:1', 2, 2, 4]);
  assert.ok(O.isZoneMedia(O.zoneMediaKey('shape:1'))); assert.strictEqual(O.zoneOfMedia(O.zoneMediaKey('shape:1')), 'shape:1'); assert.strictEqual(O.isZoneMedia('ly3'), false);
});

test('isOwnLayer: nur an, Rolle top, Platz own, Look vorhanden', () => {
  const ok = layer('top', { place: 'own', look: {} });
  assert.strictEqual(O.isOwnLayer(ok), true);
  assert.strictEqual(O.isOwnLayer(Object.assign({}, ok, { on: false })), false);
  assert.strictEqual(O.isOwnLayer(Object.assign({}, ok, { look: null })), false);
  assert.strictEqual(O.isOwnLayer(Object.assign({}, ok, { role: 'src' })), false);
  assert.strictEqual(O.isOwnLayer(layer('top')), false);
});

test('Migration 9 -> 10: alter Stand ohne neue Felder bleibt bild-gleich, Platz kommt aus der Rolle', () => {
  assert.ok(U.STATE_VERSION >= 10);   // Stufe 8 Z1 hebt auf 11, die Migration 9 -> 10 bleibt Teil der Kette
  const alt = { __v: 9, style: { mode: 'raster' }, fx: [], layers: [layer('src', { uid: 1 }), layer('top', { uid: 2 }), layer('bg', { uid: 3 })] };
  const m = U.migrate(alt); assert.strictEqual(m.__v, U.STATE_VERSION);
  assert.deepStrictEqual(j(m.layers.map(l => l.place || null)), ['with', 'asis', null]);
  const strip = s => s.layers.map(l => { const c = j(l); delete c.place; return c; });
  assert.deepStrictEqual(j(strip(m)), j(strip(alt))); assert.deepStrictEqual(j(m.layers.map(l => l.role)), ['src', 'top', 'bg']);
  assert.deepStrictEqual(j(m.style), alt.style);
  const neu = { __v: 10, layers: [layer('top', { uid: 2, place: 'own', look: { style: { mode: 'ascii' } }, shape: { zone: 'z' }, follow: true })] };
  assert.deepStrictEqual(j(U.migrate(neu).layers), neu.layers);   // Stand 10 bleibt unveraendert
  const ganzAlt = U.migrate({ style: { mode: 'raster' }, fx: [] }); assert.strictEqual(ganzAlt.__v, U.STATE_VERSION); assert.strictEqual(ganzAlt.layers, undefined);
  assert.strictEqual(typeof U.MIGRATIONS[9], 'function');
});

test('Schluessel ly#<uid>.look... loesen sich mit getPath/setPath auf', () => {
  const R = { layers: [O.normalize(layer('top', { uid: 12, place: 'own' }), DEF, fxDef)] };
  const p = 'ly#12.look.style.px';
  assert.strictEqual(U.getPath(R, p), DEF.style.px);
  U.setPath(R, p, 9); assert.strictEqual(R.layers[0].look.style.px, 9);
  assert.strictEqual(U.getPath(R, 'ly#12.opacity'), 1);
  assert.strictEqual(U.getPath(R, 'ly#99.look.style.px'), undefined);
});

test('Objekte sind eingebunden (index.html, csproj)', () => {
  assert.ok(/<script src="objects.js"><\/script>/.test(fs.readFileSync(path.join(root, 'index.html'), 'utf8')));
  assert.ok(/\.\.\\objects\.js;/.test(fs.readFileSync(path.join(root, 'desktop', 'DotLab.csproj'), 'utf8')));
  assert.ok(/<script src="objects.js">/.test(fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/masks\.js/, 'masks.js')));
});
