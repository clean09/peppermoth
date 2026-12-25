'use strict';
/* DotLab Stufe 8 Z1 - Node-Tests fuer zones.js (Zonen "Wo?"), die Staerke in masks.js und die Anbindung in app.js (Pfade zone#..., Migration 10 -> 11).
   Aufruf: node --test tests/zones.test.js */
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), vm = require('vm'), path = require('path');
const root = path.join(__dirname, '..');
const Z = require(path.join(root, 'zones.js')), M = require(path.join(root, 'masks.js')), O = require(path.join(root, 'objects.js'));
const j = v => JSON.parse(JSON.stringify(v));

/* getPath/setPath/Migration aus app.js herausloesen (wie unit.test.js) */
const src = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
function grab(name) {
  const m = new RegExp('^  (function ' + name + '[ (]|const ' + name + ' =)', 'm').exec(src);
  if (!m) throw new Error('Funktion nicht gefunden: ' + name);
  let i = m.index, depth = 0, seen = false, str = null;
  for (; i < src.length; i++) {
    const c = src[i];
    if (str) { if (c === String.fromCharCode(92)) i++; else if (c === str) str = null; continue; }
    if (c === '"' || c === "'" || c === '`') { str = c; continue; }
    if (c === '{') { depth++; seen = true; } else if (c === '}') { depth--; if (seen && depth === 0) break; }
    else if (c === '\n' && !seen && depth === 0 && src[i - 1] === ';') break;
    else if (c === ';' && !seen && depth === 0 && /^  const/.test(src.slice(m.index, m.index + 8))) break;
  }
  return src.slice(m.index, i + 1);
}
const sb = { DotZones: Z };
vm.runInNewContext(['STATE_VERSION', 'MIGRATIONS', 'stateVer', 'migrate', 'getPath', 'setPath'].map(grab).join('\n') + '\nthis.U={STATE_VERSION,MIGRATIONS,stateVer,migrate,getPath,setPath};', sb);
const U = sb.U;

test('normalize: Art, Felder, Grenzen, Namen', () => {
  assert.strictEqual(Z.normalize({ kind: 'blub' }), null);
  assert.strictEqual(Z.normalize(null), null);
  const s = Z.normalize({ kind: 'shape', id: 'a b', name: '  ', x: 9, w: -3, soft: 2, rot: 'x', form: 'stern' });
  assert.deepStrictEqual(j(s), { id: 'z100', name: 'Form', color: 'c1', kind: 'shape', form: 'ellipse', x: 1.5, y: 0.5, w: 0.02, h: 0.4, rot: 0, soft: 1 });
  const g = Z.normalize({ kind: 'grad', id: 'g1', form: 'radial', r0: 1, r1: 0.5 });
  assert.ok(g.r1 > g.r0 && g.form === 'radial');
  const l = Z.normalize({ kind: 'luma', id: 'l1', lo: 0.9, hi: 0.2 });
  assert.ok(l.lo <= l.hi);
  const c = Z.normalize({ kind: 'color', id: 'c1', cols: ['#AABBCC', 'rot', '#112233', '#000000', '#111111', '#222222', '#333333'] });
  assert.deepStrictEqual(c.cols, ['#aabbcc', '#112233', '#000000', '#111111']);
  assert.deepStrictEqual(Z.normalize({ kind: 'color', id: 'c2', cols: [] }).cols, ['#5aa0e6']);
  const m = Z.normalize({ kind: 'mask', id: 'm1', w: 12.7, h: -1 });
  assert.deepStrictEqual([m.w, m.h, m.rev], [12, 0, 1]);
  assert.strictEqual(Z.normalize({ kind: 'shape', name: 'x'.repeat(80) }).name.length, Z.NAME_MAX);
});
test('normalizeAll: ungueltige raus, doppelte IDs bekommen neue', () => {
  const l = Z.normalizeAll([{ kind: 'shape', id: 'z1' }, { kind: 'quatsch' }, { kind: 'grad', id: 'z1' }, null]);
  assert.strictEqual(l.length, 2); assert.notStrictEqual(l[0].id, l[1].id);
  assert.deepStrictEqual(Z.normalizeAll(undefined), []);
});
test('add: IDs, deutsche Namen mit Nummer, Farben reihum', () => {
  const l = [];
  const a = Z.add(l, 'shape'), b = Z.add(l, 'shape'), c = Z.add(l, 'grad'), d = Z.add(l, 'luma'), e = Z.add(l, 'color'), f = Z.add(l, 'mask');
  assert.deepStrictEqual(l.map(z => z.id), ['z1', 'z2', 'z3', 'z4', 'z5', 'z6']);
  assert.deepStrictEqual(l.map(z => z.name), ['Form 1', 'Form 2', 'Verlauf 1', 'Helligkeit 1', 'Farbe 1', 'Ausschnitt 1']);
  assert.strictEqual(new Set(l.map(z => z.color)).size, 6);
  assert.strictEqual(Z.add(l, 'shape').color, 'c1');
  assert.strictEqual(Z.add(l, 'ufo'), null);
  const x = Z.add(l, 'shape', { x: 0.1, name: 'Mein Kreis', w: 0.3 }); assert.strictEqual(x.name, 'Mein Kreis'); assert.strictEqual(x.x, 0.1);
  l.splice(l.indexOf(x), 1); assert.strictEqual(Z.add(l, 'grad').id, 'z8');   // neue ID nach der hoechsten
});
test('duplicate: Kopie hinter dem Original, eigene ID und Farbe', () => {
  const l = []; const a = Z.add(l, 'shape', { x: 0.2 }); Z.add(l, 'grad');
  const d = Z.duplicate(l, a.id);
  assert.strictEqual(l[1], d); assert.strictEqual(d.x, 0.2); assert.notStrictEqual(d.id, a.id); assert.ok(/Kopie$/.test(d.name));
  assert.strictEqual(Z.duplicate(l, 'nix'), null);
});
test('Loeschen setzt die Verwendungen auf "Ueberall" zurueck, Schluessel und Modulation gehen mit', () => {
  const S = { style: { mode: 'halftone', mask: { src: 'z1', inv: false, soft: 2 } }, fx: [{ uid: 5, id: 'glow', mask: { src: 'z1', inv: true, soft: 0 } }, { uid: 6, id: 'grain', mask: { src: 'subject', inv: false, soft: 0 } }, { uid: 7, id: 'vig' }],
    zones: [], keys: { 'zone#z1.x': [[0, 0.2, 0]], 'zone#z2.x': [[0, 0.1, 0]], 'style.px': [[0, 3, 0]] }, mod: { 'zone#z1.rot': { amp: 1 }, 'fx#5.amt': { amp: 1 } } };
  Z.add(S.zones, 'shape'); Z.add(S.zones, 'grad');
  assert.strictEqual(Z.usages(S, 'z1').length, 2);
  assert.strictEqual(Z.remove(S, 'z1'), 2);
  assert.strictEqual(S.style.mask, undefined); assert.strictEqual(S.fx[0].mask, undefined);
  assert.deepStrictEqual(S.fx[1].mask, { src: 'subject', inv: false, soft: 0 });   // Motiv bleibt
  assert.deepStrictEqual(S.zones.map(z => z.id), ['z2']);
  assert.deepStrictEqual(Object.keys(S.keys).sort(), ['style.px', 'zone#z2.x']); assert.deepStrictEqual(Object.keys(S.mod), ['fx#5.amt']);
  assert.strictEqual(Z.remove(S, 'nix'), 0);
});
test('prune und stripUses: Verweise auf fehlende Zonen / Zonen aus Looks loesen, Motiv bleibt', () => {
  const S = { style: { mask: { src: 'z9', inv: false, soft: 0 } }, fx: [{ id: 'a', mask: { src: 'z1' } }, { id: 'b', mask: { src: 'subject', inv: true } }], zones: [] };
  Z.add(S.zones, 'shape');
  assert.strictEqual(Z.prune(S), 1); assert.strictEqual(S.style.mask, undefined); assert.ok(S.fx[0].mask);
  assert.strictEqual(Z.stripUses(S), 1); assert.strictEqual(S.fx[0].mask, undefined); assert.ok(S.fx[1].mask);
});
test('labelOf: Ueberall, Motiv, Hintergrund, Zonenname', () => {
  const zs = []; Z.add(zs, 'shape', { name: 'Himmel' });
  assert.strictEqual(Z.labelOf(null, zs).text, 'Überall');
  assert.strictEqual(Z.labelOf({ src: 'subject', inv: false }, zs).text, 'Motiv');
  assert.strictEqual(Z.labelOf({ src: 'subject', inv: true }, zs).text, 'Hintergrund');
  assert.strictEqual(Z.labelOf({ src: 'z1', inv: false }, zs).text, 'Himmel');
  assert.strictEqual(Z.labelOf({ src: 'z1', inv: true }, zs).text, 'Himmel (umgekehrt)');
  assert.strictEqual(Z.labelOf({ src: 'z77' }, zs).kind, 'all');
});

test('Pfade zone#<id>.<feld> in getPath/setPath', () => {
  const S = { zones: [{ id: 'z1', x: 0.5, kind: 'shape' }, { id: 'z2', lo: 0.2 }], fx: [{ uid: 3, p: { amt: 1 } }] };
  assert.strictEqual(U.getPath(S, 'zone#z1.x'), 0.5); assert.strictEqual(U.getPath(S, 'zone#z2.lo'), 0.2); assert.strictEqual(U.getPath(S, 'zone#z9.x'), undefined);
  U.setPath(S, 'zone#z1.x', 0.75); assert.strictEqual(S.zones[0].x, 0.75);
  U.setPath(S, 'zone#z9.x', 1); assert.strictEqual(S.zones.length, 2);   // fehlende Zone: nichts passiert, kein Fehler
  assert.strictEqual(U.getPath(S, 'fx#3.amt'), 1);
  const r = Z.rangeOf('zone#z1.rot'); assert.deepStrictEqual([r.min, r.max], [-180, 180]); assert.strictEqual(Z.rangeOf('zone#z1.quatsch'), null); assert.strictEqual(Z.rangeOf('style.px'), null);
  Object.keys(Z.RANGE).forEach(f => assert.ok(Z.rangeOf('zone#a.' + f).max > Z.rangeOf('zone#a.' + f).min));
});

test('Migration 10 -> 11: Stand ohne Zonen bleibt gleich, alte Masken bleiben gueltig, Version 16', () => {
  assert.strictEqual(U.STATE_VERSION, 16);
  const alt = { __v: 10, style: { mode: 'halftone', mask: { src: 'subject', inv: true, soft: 4 } }, fx: [{ uid: 1, id: 'glow', on: true, p: {}, mask: { src: 'subject', inv: false, soft: 0 } }], layers: [] };
  const m = U.migrate(alt); assert.strictEqual(m.__v, 16);
  const a2 = j(alt); delete a2.__v; const m2 = j(m); delete m2.__v; delete m2.make; delete m2.forces; delete m2.weather; delete m2.imp; delete m2.mix; assert.deepStrictEqual(m2, a2);
  assert.deepStrictEqual(M.normalize(m.style.mask), { src: 'subject', inv: true, soft: 4 });   // ohne str: wie bisher
  const v9 = U.migrate({ __v: 9, style: {}, fx: [], layers: [{ role: 'top', uid: 1 }] }); assert.strictEqual(v9.__v, 16); assert.strictEqual(v9.layers[0].place, 'asis');
  const neu = { __v: 11, zones: [{ kind: 'shape', id: 'z1' }] }; const mn = j(U.migrate(neu)); delete mn.make; delete mn.forces; delete mn.weather; delete mn.imp; delete mn.mix; assert.deepStrictEqual(mn, Object.assign({}, neu, { __v: 16 }));
  assert.throws(() => U.migrate({ __v: 17 }));
});
test('Schema und Vorgaben: S.zones ist Teil von defaults()', () => {
  const GS = require(path.join(root, 'tools', 'gen-schema.js'));
  assert.ok(Array.isArray(GS.evalDefaults(GS.readApp()).zones));
  assert.strictEqual(require(path.join(root, 'schema.js')).SCHEMA.zones.type, 'arr');
});

test('masks: Staerke str ist optional, fehlt = 1 (alte Form), setSrc/setInv/setStr erhalten die Reste', () => {
  assert.deepStrictEqual(M.normalize({ src: 'subject', inv: false, soft: 0 }), { src: 'subject', inv: false, soft: 0 });
  assert.deepStrictEqual(M.normalize({ src: 'subject', str: 1 }), { src: 'subject', inv: false, soft: 0 });
  assert.strictEqual(M.normalize({ src: 'z1', str: 0.5 }).str, 0.5);
  assert.strictEqual(M.normalize({ src: 'z1', str: -3 }).str, 0); assert.strictEqual(M.normalize({ src: 'z1', str: 7 }).str, undefined);
  const o = {}; M.setSrc(o, 'z3', true); assert.deepStrictEqual(o.mask, { src: 'z3', inv: true, soft: 0 });
  M.setSoft(o, 6); M.setStr(o, 0.25); M.setInv(o, false); assert.deepStrictEqual(o.mask, { src: 'z3', inv: false, soft: 6, str: 0.25 });
  M.setSrc(o, 'subject', true); assert.deepStrictEqual(o.mask, { src: 'subject', inv: true, soft: 6, str: 0.25 });
  M.setStr(o, 1); assert.strictEqual(o.mask.str, undefined);
  M.setMode(o, 'all'); assert.strictEqual(o.mask, undefined);
});

test('Platzierung: Ausgabe -> Bild -> Ausgabe ist umkehrbar (Zoom, Drehung, Spiegeln, Versatz)', () => {
  const frames = [{}, { zoom: 1.7, rot: 25, fit: 'cover' }, { zoom: 0.6, rot: -40, fit: 'contain', flipX: true }, { zoom: 2, ox: 0.6, oy: -0.4, flipY: true, fit: 'cover' }];
  frames.forEach(F => [[1280, 800, 2000, 1250], [800, 1000, 1000, 1000]].forEach(([W, H, sw, sh]) => {
    const g = Z.placeGeom(F, W, H, sw, sh);
    [[0.2, 0.3], [0.5, 0.5], [0.9, 0.8]].forEach(([fx, fy]) => { const p = Z.outToImg(g, fx, fy), q = Z.imgToOut(g, p[0], p[1]); assert.ok(Math.abs(q[0] - fx) < 1e-9 && Math.abs(q[1] - fy) < 1e-9, JSON.stringify([F, fx, fy, q])); });
  }));
  const g = Z.placeGeom({ fit: 'cover' }, 1600, 1000, 1600, 1000), p = Z.outToImg(g, 0.25, 0.25); assert.ok(Math.abs(p[0] - 0.25) < 1e-9 && Math.abs(p[1] - 0.25) < 1e-9);   // gleiches Format: Ausgabe = Bild (y nach unten)
});
test('Form, Verlauf, Helligkeit auf der CPU (Gegenstueck zum Shader)', () => {
  const e = Z.normalize({ kind: 'shape', id: 'a', form: 'ellipse', x: 0.5, y: 0.5, w: 0.4, h: 0.2, rot: 0, soft: 0 }), sa = 1.6;
  assert.strictEqual(Z.shapeCover(e, sa, 0.5, 0.5), 1); assert.strictEqual(Z.shapeCover(e, sa, 0.5 + 0.19, 0.5), 1); assert.strictEqual(Z.shapeCover(e, sa, 0.5 + 0.21, 0.5), 0);
  assert.strictEqual(Z.shapeCover(e, sa, 0.5, 0.5 + 0.09), 1); assert.strictEqual(Z.shapeCover(e, sa, 0.5, 0.5 + 0.11), 0);
  const d = Object.assign({}, e, { rot: 90 });   // gedreht: Breite und Hoehe tauschen die Rollen (in Bildhoehen gemessen)
  assert.strictEqual(Z.shapeCover(d, sa, 0.5, 0.5 + 0.3), 1); assert.strictEqual(Z.shapeCover(d, sa, 0.5 + 0.07, 0.5), 0);
  const rc = Object.assign({}, e, { form: 'rect' }); assert.strictEqual(Z.shapeCover(rc, sa, 0.5 + 0.19, 0.5 + 0.09), 1);   // Ecke liegt im Rechteck, nicht in der Ellipse
  assert.strictEqual(Z.shapeCover(e, sa, 0.5 + 0.19, 0.5 + 0.09), 0);
  const soft = Object.assign({}, e, { soft: 0.5 }), v = Z.shapeCover(soft, sa, 0.5 + 0.2 * 0.95, 0.5); assert.ok(v > 0 && v < 1);
  const g = Z.normalize({ kind: 'grad', id: 'g', form: 'linear', x0: 0.2, y0: 0.5, x1: 0.8, y1: 0.5 });
  assert.strictEqual(Z.gradValue(g, sa, 0.2, 0.9), 0); assert.strictEqual(Z.gradValue(g, sa, 0.8, 0.1), 1); assert.ok(Math.abs(Z.gradValue(g, sa, 0.5, 0.1) - 0.5) < 1e-9);
  const r = Z.normalize({ kind: 'grad', id: 'r', form: 'radial', cx: 0.5, cy: 0.5, r0: 0.1, r1: 0.3 });
  assert.strictEqual(Z.gradValue(r, 1, 0.5, 0.5), 1); assert.strictEqual(Z.gradValue(r, 1, 0.5, 0.95), 0); assert.ok(Math.abs(Z.gradValue(r, 1, 0.5, 0.7) - 0.5) < 1e-9);
  const l = Z.normalize({ kind: 'luma', id: 'l', lo: 0.66, hi: 1, soft: 0 });
  assert.strictEqual(Z.lumaValue(l, 0.9), 1); assert.strictEqual(Z.lumaValue(l, 0.3), 0);
  const m = Z.normalize({ kind: 'luma', id: 'l', lo: 0.33, hi: 0.66, soft: 0 }); assert.strictEqual(Z.lumaValue(m, 0.5), 1); assert.strictEqual(Z.lumaValue(m, 0.8), 0); assert.strictEqual(Z.lumaValue(m, 0.1), 0);
  const sh = Z.normalize({ kind: 'luma', id: 'l', lo: 0, hi: 0.33, soft: 0 }); assert.strictEqual(Z.lumaValue(sh, 0), 1); assert.strictEqual(Z.lumaValue(sh, 0.5), 0);
});

test('Speichern: Lauflaengen, Verkleinern, Rundweg Packen/Entpacken, Autosave', () => {
  const rnd = new Uint8Array(1000).map((_, i) => (i % 97 < 40 ? 255 : (i * 7) % 256)); rnd.fill(0, 500, 900);
  assert.deepStrictEqual(Array.from(Z.rleDecode(Z.rleEncode(rnd), rnd.length)), Array.from(rnd));
  const big = new Uint8Array(70000).fill(255); assert.deepStrictEqual(Array.from(Z.rleDecode(Z.rleEncode(big), big.length)).slice(69990), Array.from(big.slice(0, 10)));
  const d = Z.downscale(new Uint8Array(1600 * 1000).fill(200), 1600, 1000, 512); assert.deepStrictEqual([d.w, d.h], [512, 320]); assert.ok(d.data.every(v => v === 200));
  assert.strictEqual(Z.downscale(rnd, 40, 25, 512).w, 40);
  O.masks.clear();
  const zones = []; const zp = Z.add(zones, 'mask'); const bytes = new Uint8Array(64 * 40).map((_, i) => (i % 64 < 32 ? 255 : 0));
  Z.setPix(zp, O.masks, bytes, 64, 40); assert.strictEqual(zp.w, 64); assert.strictEqual(zp.rev, 1); assert.strictEqual(Z.pixKey(zp), 'z:z1');
  Z.add(zones, 'shape');
  const packed = Z.packPix(zones, O.masks); assert.strictEqual(packed.length, 1); assert.deepStrictEqual([packed[0].key, packed[0].w, packed[0].h], ['z:z1', 64, 40]);
  // Projektdatei: Medium 'zone:<key>' -> Register
  assert.strictEqual(O.zoneMediaKey(packed[0].key), 'zone:z:z1'); assert.ok(O.isZoneMedia('zone:z:z1')); assert.strictEqual(O.zoneOfMedia('zone:z:z1'), 'z:z1');
  O.masks.clear(); assert.ok(O.masks.set(packed[0].key, new Uint8Array(packed[0].bytes), 64, 40));
  assert.deepStrictEqual(Array.from(O.masks.get('z:z1').data), Array.from(bytes));
  // Autosave
  const mem = {}, st = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = v; } };
  assert.strictEqual(Z.storeSave(zones, O.masks, st), true); assert.strictEqual(Z.storeSave(zones, O.masks, st), false);   // unveraendert: nicht noch einmal schreiben
  O.masks.clear(); assert.strictEqual(Z.storeLoad(zones, O.masks, st), 1);
  assert.deepStrictEqual(Array.from(O.masks.get('z:z1').data), Array.from(bytes));
  assert.strictEqual(Z.storeLoad(zones, O.masks, st), 0);   // schon da
  const bigZ = Z.add(zones, 'mask'), bm = new Uint8Array(2000 * 1250).map((_, i) => ((i % 2000) < 1000 ? 255 : 0));
  Z.setPix(bigZ, O.masks, bm, 2000, 1250); Z.storeSave(zones, O.masks, st); O.masks.del(Z.pixKey(bigZ));
  Z.storeLoad(zones, O.masks, st); const back = O.masks.get(Z.pixKey(bigZ)); assert.strictEqual(Math.max(back.w, back.h), 512);   // Autosave ist verkleinert
  st.setItem(Z.STORE_KEY, '{kaputt'); assert.strictEqual(Z.storeLoad(zones, O.masks, st), 0);
  // Aenderung = neue Revision, alte Pixel bleiben fuer Rueckgaengig im Register
  const old = Z.pixKey(zp); Z.setPix(zp, O.masks, new Uint8Array(64 * 40), 64, 40); assert.strictEqual(zp.rev, 2); assert.strictEqual(Z.pixKey(zp), 'z:z1:2'); assert.ok(O.masks.has(old) && O.masks.has('z:z1:2'));
  O.masks.clear();
});
test('Looks gehoeren nicht zum Bild: stripUses entfernt Zonenverweise, behaelt Motiv; Quelltext schuetzt S.zones in lookState/applyState/stateForPreset', () => {
  assert.ok(/base\.zones = clone\(S\.zones\)/.test(src));
  assert.ok(/delete s\.zones; DotZones\.stripUses\(s\)/.test(src));
  assert.ok(/if \(isPreset \|\| !st\.zones\) S\.zones = keep\.zones/.test(src));
  const R = fs.readFileSync(path.join(root, 'randomize.js'), 'utf8'); assert.ok(!/zones/.test(R), 'Zufall fasst S.zones nicht an');
});
