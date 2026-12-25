'use strict';
/* DotLab Phase 4 F7 - Tests von Zufall mit Sperren (reine Funktionen). Aufruf: node --test tests/randomize.test.js */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), vm = require('vm'), path = require('path');
const R = require('../randomize.js');

const ctx = {}; vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'data.js'), 'utf8'), ctx);
const D = ctx.DotData;
const mem = (init) => { const m = new Map(Object.entries(init || {})); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, m }; };
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const baseState = () => ({
  style: { mode: 'halftone', px: 1, algo: 'x', period: 5, angle: 0, ed: { kernel: 'fs' }, ht: { mode: 'mono', shape: 'circle', cell: 8, angle: 45, rough: 0, mis: 0 }, ascii: { set: 'x', cell: 9, color: 'fg', edges: false, fg: '#111111', bg: '#222222' }, contour: { type: 'topo', levels: 12 }, mosaic: { type: 'square', cell: 10 } },
  col: { key: 'custom', colors: ['#0a0b0c', '#d0e0f0', '#ff8800'], mode: 'nearest' },
  adj: { contrast: 0, hue: 0 }, fx: [{ uid: 1, id: 'glow', on: true, p: {} }], mod: { 'adj.hue': { amp: 0.1, rate: 0.1, shape: 'sin' } }
});
const envFor = seed => { let u = 100; return { D, rng: mulberry(seed), uid: () => u++ }; };

test('roll ohne Sperren wuerfelt alle fuenf Gruppen', () => {
  const S = baseState(), r = R.roll(S, {}, envFor(1));
  assert.deepStrictEqual(r.rolled.sort(), ['adj', 'color', 'fx', 'mod', 'style']); assert.deepStrictEqual(r.skipped, []);
});

test('gesperrte Farbe: zehn Wuerfe lassen Palette, Schluessel und Modus unveraendert, der Rest aendert sich', () => {
  const S = baseState(), before = JSON.stringify(S.col), seen = { style: new Set(), adj: new Set(), fx: new Set() };
  for (let i = 0; i < 10; i++) {
    const r = R.roll(S, { color: true }, envFor(10 + i));
    assert.deepStrictEqual(r.skipped, ['color']);
    assert.strictEqual(JSON.stringify(S.col), before, 'Palette unveraendert im Wurf ' + i);
    seen.style.add(S.style.mode + S.style.ht.shape + S.style.ht.cell); seen.adj.add(S.adj.contrast); seen.fx.add(S.fx.map(f => f.id).join());
  }
  assert.ok(seen.style.size > 3 && seen.adj.size > 3 && seen.fx.size > 2, 'alles andere wird neu gewuerfelt');
});

test('gesperrter Stil bleibt gleich, Palette wechselt', () => {
  const S = baseState(), st0 = JSON.stringify(S.style), pals = new Set();
  for (let i = 0; i < 10; i++) { R.roll(S, { style: true }, envFor(30 + i)); pals.add(S.col.key); assert.strictEqual(JSON.stringify(S.style), st0); }
  assert.ok(pals.size > 2);
});

test('gesperrte Effekte und Bewegung bleiben (auch uid), Kontrast gesperrt bleibt', () => {
  const S = baseState(), fx0 = JSON.stringify(S.fx), mod0 = JSON.stringify(S.mod);
  for (let i = 0; i < 5; i++) { R.roll(S, { fx: true, mod: true, adj: true }, envFor(50 + i)); assert.strictEqual(JSON.stringify(S.fx), fx0); assert.strictEqual(JSON.stringify(S.mod), mod0); assert.strictEqual(S.adj.contrast, 0); }
});

test('alle gesperrt: nichts aendert sich; ASCII "fg" folgt der gesperrten Palette', () => {
  const S = baseState(), j = JSON.stringify(S);
  const r = R.roll(S, { style: true, color: true, fx: true, mod: true, adj: true }, envFor(2));
  assert.strictEqual(JSON.stringify(S), j); assert.strictEqual(r.rolled.length, 0);
  let hit = 0;
  for (let i = 0; i < 40; i++) { R.roll(S, { color: true }, envFor(200 + i)); if (S.style.ascii.color === 'fg') { hit++; assert.strictEqual(S.style.ascii.fg, '#ff8800'); assert.strictEqual(S.style.ascii.bg, '#0a0b0c'); } }
  assert.ok(hit > 0);
});

test('Teilfunktionen: Effekt-Nummern kommen aus env.uid und sind eindeutig', () => {
  const S = baseState(); let all = [];
  for (let i = 0; i < 20; i++) { R.rndFx(S, envFor(70 + i)); all = all.concat(S.fx.map(f => f.uid)); }
  assert.ok(all.length > 5); assert.ok(all.every(u => u >= 100));
});

test('Sperren: lesen, schreiben, kaputte Eingaben', () => {
  const st = mem();
  assert.deepStrictEqual(R.lockedIds(R.loadLocks(st)), []);
  assert.ok(R.saveLocks(st, { color: true, fx: true, bogus: true }));
  const l = R.loadLocks(st);
  assert.deepStrictEqual(R.lockedIds(l), ['color', 'fx']); assert.strictEqual(l.bogus, undefined);
  assert.strictEqual(R.summary(l), 'Farbe, Effekte'); assert.strictEqual(R.summary(R.cleanLocks(null)), '');
  assert.deepStrictEqual(R.lockedIds(R.loadLocks(mem({ 'dotlab.rndlock.v1': 'kein json' }))), []);
  assert.deepStrictEqual(R.lockedIds(R.loadLocks(mem({ 'dotlab.rndlock.v1': '{"style":"ja","adj":true}' }))), ['adj']);
  assert.strictEqual(R.saveLocks({ setItem() { throw new Error('x'); } }, l), false);
});
