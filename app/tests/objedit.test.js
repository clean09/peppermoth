'use strict';
const test = require('node:test');
const assert = require('node:assert');
const E = require('../objedit.js');
const clone = v => JSON.parse(JSON.stringify(v));

const look = (mode, n) => ({ adj: { con: n }, style: { mode, dot: { size: n } }, col: { key: 'k' + n, colors: ['#000', '#fff'] }, fx: [{ uid: 1000 + n, id: 'glow', on: true, p: { amt: n } }] });
function proj() {
  const S = Object.assign({ src: { kind: 'image' }, anim: { speed: 1 }, frame: { zoom: 1 }, layers: [
    { uid: 3, role: 'top', place: 'own', look: look('ascii', 3), opacity: 1 },
    { uid: 4, role: 'top', place: 'own', look: look('mosaic', 4), opacity: 1 }
  ] }, look('halftone', 1));
  S.mod = { 'style.dot.size': { shape: 'sin', amp: 0.1 }, 'fx#1001.amt': { shape: 'tri' }, 'frame.zoom': { shape: 'sin' }, 'ly#3.look.style.dot.size': { shape: 'saw' }, 'ly#4.look.adj.con': { shape: 'sq' }, 'ly#3.opacity': { shape: 'sin' } };
  S.keys = { 'style.dot.size': [[0, 1, 0], [2, 3, 0]], 'ly#3.look.fx#1003.amt': [[0, 5, 0]], 'anim.speed': [[0, 1, 0]] };
  return S;
}

test('Hinein und wieder heraus ist verlustfrei', () => {
  const S = proj(), orig = clone(S);
  assert.ok(E.swapIn(S, 3));
  assert.deepStrictEqual(S.style, orig.layers[0].look.style);   // Regler sehen jetzt den Look des Objekts
  assert.deepStrictEqual(S.fx, orig.layers[0].look.fx);
  assert.strictEqual(S.edit.uid, 3);
  assert.ok(E.swapOut(S));
  assert.deepStrictEqual(S, orig);
});

test('Modulation und Keyframes: Look-Pfade werden getauscht, andere bleiben', () => {
  const S = proj();
  E.swapIn(S, 3);
  assert.deepStrictEqual(Object.keys(S.mod).sort(), ['frame.zoom', 'ly#3.opacity', 'ly#4.look.adj.con', 'style.dot.size']);
  assert.strictEqual(S.mod['style.dot.size'].shape, 'saw');   // der Pfad des Objekts, nicht der des Projekts
  assert.deepStrictEqual(Object.keys(S.keys).sort(), ['anim.speed', 'fx#1003.amt']);
  S.mod['style.dot.size'].shape = 'rnd';   // im Objekt geaendert
  E.swapOut(S);
  assert.strictEqual(S.mod['ly#3.look.style.dot.size'].shape, 'rnd');
  assert.strictEqual(S.mod['style.dot.size'].shape, 'sin');
});

test('Draussen-Format im Objekt: gespeicherter Zustand = Zustand draussen (mit den Aenderungen)', () => {
  const S = proj(); E.swapIn(S, 3);
  S.style.mode = 'shapes'; S.adj.con = 9; S.fx.push({ uid: 2000, id: 'bloom', on: true, p: {} }); S.mod['adj.con'] = { shape: 'sin' };
  const out = E.outward(S);
  assert.ok(!out.edit);
  assert.strictEqual(out.style.mode, 'halftone');      // Projekt unveraendert
  assert.strictEqual(out.layers[0].look.style.mode, 'shapes');
  assert.strictEqual(out.layers[0].look.fx.length, 2);
  assert.ok(out.mod['ly#3.look.adj.con']);
  assert.ok(S.edit && S.style.mode === 'shapes');       // S selbst bleibt im Objekt
  const direct = clone(S); E.swapOut(direct);
  assert.deepStrictEqual(out, direct);
  assert.strictEqual(E.outward(proj()).edit, undefined);
});

test('Rueckgaengig ueber das Hineingehen: ein Verlaufseintrag ist der ganze Zustand', () => {
  const S = proj(), hist = [JSON.stringify(S)];
  E.swapIn(S, 4); hist.push(JSON.stringify(S));
  S.style.mode = 'sep'; hist.push(JSON.stringify(S));
  E.swapOut(S); hist.push(JSON.stringify(S));
  const at = i => JSON.parse(hist[i]);
  assert.ok(!at(0).edit && at(1).edit && at(2).edit && !at(3).edit);
  assert.strictEqual(at(2).style.mode, 'sep');
  assert.strictEqual(at(3).layers[1].look.style.mode, 'sep');
  assert.deepStrictEqual(E.outward(at(2)), at(3));   // Eintrag im Objekt, draussen gelesen = Eintrag nach dem Herausgehen
  assert.deepStrictEqual(at(0), at(0).edit ? null : at(0));
});

test('Abweisen: kein Look, falsche Rolle, doppelt hinein', () => {
  const S = proj(); S.layers[0].look = null;
  assert.strictEqual(E.swapIn(S, 3), false);
  S.layers[1].role = 'bg'; assert.strictEqual(E.swapIn(S, 4), false);
  assert.strictEqual(E.swapIn(S, 99), false);
  const T = proj(); assert.ok(E.swapIn(T, 3)); assert.strictEqual(E.swapIn(T, 4), false);
  assert.strictEqual(E.swapOut(proj()), false);
});

test('syncLook, Pfad-Hilfen', () => {
  const S = proj(); E.swapIn(S, 3); S.style.mode = 'x'; E.syncLook(S);
  assert.strictEqual(S.layers[0].look.style.mode, 'x');
  assert.strictEqual(E.outPath(S, 'style.mode'), 'ly#3.look.style.mode');
  assert.strictEqual(E.outPath(S, 'frame.zoom'), 'frame.zoom');
  assert.deepStrictEqual(E.splitOutPath('ly#3.look.fx#1003.amt'), { uid: 3, rest: 'fx#1003.amt' });
  assert.strictEqual(E.splitOutPath('ly#3.opacity'), null);
  assert.ok(E.isLookPath('col.colors') && E.isLookPath('fx#4.p') && !E.isLookPath('frame.zoom'));
});
