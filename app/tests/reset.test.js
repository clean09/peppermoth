'use strict';
const test = require('node:test'), assert = require('node:assert');
const R = require('../reset.js'), G = require('../fxgroups.js');
const def = id => ({ a: 1, b: id });
const mk = () => ({ fx: [{ uid: 3, id: 'wave', on: false, open: true, p: { a: 9, b: 'x' }, mask: { src: 'subject', inv: false, soft: 0 }, pre: true }, { uid: 4, id: 'glow', on: true, p: { a: 2 } }], mod: { 'fx#3.a': { amp: 1 }, 'fx#4.a': { amp: 1 }, 'style.px': {} }, keys: { 'fx#3.a': [[0, 1]], 'adj.gamma': [[0, 1]] } });
test('Zuruecksetzen: Effekt auf Standard behaelt uid, an/aus, Zone, vor dem Stil; Modulation und Schluessel entfallen', () => {
  const S = mk(); const id = R.resetFx(S, 3, def);
  assert.strictEqual(id, 'wave'); assert.deepStrictEqual(S.fx[0], { uid: 3, id: 'wave', on: false, p: { a: 1, b: 'wave' }, open: true, mask: { src: 'subject', inv: false, soft: 0 }, pre: true });
  assert.deepStrictEqual(Object.keys(S.mod).sort(), ['fx#4.a', 'style.px']); assert.deepStrictEqual(Object.keys(S.keys), ['adj.gamma']);
  assert.deepStrictEqual(S.fx[1].p, { a: 2 });
});
test('Zuruecksetzen: Gruppe auf Anfang waehlt die erste Art', () => {
  const S = mk(); S.fx[0].id = 'polar';
  assert.strictEqual(R.resetFx(S, 3, def, { start: true, groups: G.GROUPS }), 'wave');
  const S2 = mk(); S2.fx[0].id = 'polar'; assert.strictEqual(R.resetFx(S2, 3, def, { groups: G.GROUPS }), 'polar');
  assert.strictEqual(R.resetFx(mk(), 99, def), null);
});
test('Zuruecksetzen: Bildkorrektur und Neues Projekt', () => {
  const S = mk(); S.adj = { gamma: 2 }; S.mod['adj.gamma'] = {}; R.resetAdj(S, { gamma: 1, black: 0 });
  assert.deepStrictEqual(S.adj, { gamma: 1, black: 0 }); assert.ok(!('adj.gamma' in S.mod)); assert.ok(!('adj.gamma' in S.keys));
  const P = R.projectState({ src: { kind: 'image' }, cin: { transfer: 'linear' }, vloop: { in: 1 }, make: { on: false }, layers: [1], zones: [1], fx: [1] }, { src: { kind: 'x' }, cin: {}, vloop: {}, make: {}, layers: [], zones: [], fx: [] });
  assert.deepStrictEqual([P.src.kind, P.cin.transfer, P.vloop.in, P.layers.length, P.zones.length, P.fx.length], ['image', 'linear', 1, 0, 0, 0]);
  assert.strictEqual(R.fxChanged({ id: 'a', p: { a: 1, b: 'a' } }, def), false); assert.strictEqual(R.fxChanged({ id: 'a', p: { a: 2, b: 'a' } }, def), true);
});
