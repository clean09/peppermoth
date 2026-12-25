'use strict';
/* Stufe 9 A: Erzeuger (makers.js, reine Teile von makesrc.js) und Migration 12 -> 13 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), vm = require('vm'), path = require('path');
const M = require('../makers.js');
const MS = require('../makesrc.js');
const root = path.join(__dirname, '..');

/* Zeichenfläche, die nur mitschreibt (kein DOM): Prüfsumme über alle Aufrufe */
function rec() {
  const log = []; let h = 2166136261;
  const add = s => { log.push(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } };
  const r = v => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v);
  const ctx = {
    set fillStyle(v) { add('fs:' + (typeof v === 'string' ? v : 'grad')); },
    createLinearGradient: (...a) => { add('lg:' + a.map(r)); return { addColorStop: (o, c) => add('cs:' + o + c) }; },
    fillRect: (...a) => add('fr:' + a.map(r)), beginPath: () => add('bp'), moveTo: (...a) => add('mt:' + a.map(r)),
    arc: (...a) => add('ar:' + a.map(r)), fill: () => add('f')
  };
  return { ctx, log, hash: () => h.toString(16) };
}
const state = (o) => Object.assign({ kind: 'dots', seed: 7, ground: 'paper', grow: 1, p: {} }, o || {});
const shot = (st, W, H) => { const R = rec(); M.paint(R.ctx, st, W, H, 0, { cache: false }); return R; };

test('Register: Punktfeld ist angemeldet, get/list/defaults/norm', () => {
  const d = M.get('dots');
  assert.ok(d && d.label === 'Punktfeld' && d.family === 'muster' && d.animated === true);
  assert.strictEqual(typeof d.build, 'function'); assert.strictEqual(typeof d.draw, 'function'); assert.strictEqual(typeof d.svg, 'function');
  assert.ok(M.list().some(x => x.id === 'dots')); assert.ok(M.list('muster').length >= 1); assert.strictEqual(M.list('gibtesnicht').length, 0);
  assert.strictEqual(M.get('nix'), null);
  const df = M.defaults('dots'); assert.ok(df.cell > 0 && typeof df.inv === 'boolean' && df.fall === 'radial');
  const n = M.norm('dots', { cell: 9999, gap: -4, fall: 'quatsch', inv: 1, extra: 5 });
  assert.strictEqual(n.cell, 90); assert.strictEqual(n.gap, 0); assert.strictEqual(n.fall, 'radial'); assert.strictEqual(n.inv, true); assert.ok(!('extra' in n));
});

test('Register: eigener Erzeuger, Wiederanmelden ersetzt, Pflichtfelder', () => {
  assert.throws(() => M.register('', { build() {}, draw() {} }));
  assert.throws(() => M.register('x1', { draw() {} }));
  const n0 = M.list().length;
  M.register('t-leer', { label: 'Leer', family: 'test', params: [{ k: 'a', label: 'A', min: 0, max: 1, step: 0.1, def: 0.5 }], build: (p, seed) => ({ v: seed + p.a }), draw() {} });
  M.register('t-leer', { label: 'Leer 2', family: 'test', params: [], build: () => ({}), draw() {} });
  assert.strictEqual(M.list().length, n0 + 1); assert.strictEqual(M.get('t-leer').label, 'Leer 2'); assert.strictEqual(M.get('t-leer').code, 'T-');
  assert.strictEqual(M.list('test').length, 1);
});

test('rng: gleiche Folge je Startwert, andere Folge bei anderem Startwert', () => {
  const a = M.rng(5), b = M.rng(5), c = M.rng(6);
  const A = [a(), a(), a()], B = [b(), b(), b()], Cc = [c(), c(), c()];
  assert.deepStrictEqual(A, B); assert.notDeepStrictEqual(A, Cc);
  A.forEach(v => assert.ok(v >= 0 && v < 1));
});

test('Determinismus: gleicher Startwert = gleiches Bild, anderer = anderes', () => {
  const a = shot(state(), 400, 600), b = shot(state(), 400, 600), c = shot(state({ seed: 8 }), 400, 600);
  assert.strictEqual(a.hash(), b.hash());
  assert.notStrictEqual(a.hash(), c.hash());
  assert.ok(a.log.length > 50, 'Punkte gezeichnet');
  const m1 = M.model('dots', {}, 3, 400, 600, true), m2 = M.model('dots', {}, 3, 400, 600, true), m3 = M.model('dots', {}, 4, 400, 600, true);
  assert.deepStrictEqual(Array.from(m1.x), Array.from(m2.x)); assert.deepStrictEqual(Array.from(m1.s), Array.from(m2.s));
  assert.notDeepStrictEqual(Array.from(m1.s), Array.from(m3.s));
});

test('Startwerte 1 bis 12 ergeben zwölf verschiedene Bilder', () => {
  const hs = new Set(); for (let s = 1; s <= 12; s++) hs.add(shot(state({ seed: s }), 320, 480).hash());
  assert.strictEqual(hs.size, 12);
});

test('Regler und Grund wirken auf das Bild', () => {
  const base = shot(state(), 300, 450).hash();
  assert.notStrictEqual(shot(state({ p: { dots: { cell: 60 } } }), 300, 450).hash(), base);
  assert.notStrictEqual(shot(state({ p: { dots: { fall: 'axis' } } }), 300, 450).hash(), base);
  assert.notStrictEqual(shot(state({ p: { dots: { shape: 'square' } } }), 300, 450).hash(), base);
  assert.notStrictEqual(shot(state({ ground: 'night' }), 300, 450).hash(), base);
  assert.notStrictEqual(shot(state({ ground: 'stars' }), 300, 450).hash(), shot(state({ ground: 'night' }), 300, 450).hash());
  assert.notStrictEqual(shot(state({ ground: 'gradient' }), 300, 450).hash(), base);
});

test('Wachstum: bei 0 keine Punkte, bei 1 alle, dazwischen weniger', () => {
  const n = g => shot(state({ grow: g }), 300, 450).log.filter(l => l.startsWith('ar:')).length;
  assert.strictEqual(n(0), 0); assert.ok(n(0.5) > 0 && n(0.5) < n(1)); assert.ok(n(1) > 100);
});

test('Modell: Zwischenspeicher je Erzeuger (gleicher Schlüssel = gleiches Objekt)', () => {
  const a = M.model('dots', { cell: 40 }, 9, 500, 500), b = M.model('dots', { cell: 40 }, 9, 500, 500), c = M.model('dots', { cell: 40 }, 10, 500, 500);
  assert.strictEqual(a, b); assert.notStrictEqual(a, c);
  assert.ok(a.n > 0 && a.x.length === a.n && a.cell > 0);
});

test('Kennung: stabil, lesbar, abhängig von Erzeuger, Startwert und Reglern', () => {
  const c1 = M.code('dots', 42, {}), c2 = M.code('dots', 42, {});
  assert.strictEqual(c1, c2); assert.ok(/^PF-0042·[0-9A-Z]{2}$/.test(c1), c1);
  assert.notStrictEqual(M.code('dots', 43, {}), c1); assert.ok(M.code('dots', 42, { cell: 20 }) !== c1);
  assert.strictEqual(M.code('dots', 42, { cell: M.defaults('dots').cell }), c1, 'fehlende Regler = Standard');
  assert.strictEqual(M.code('dots', 12345, {}).slice(0, 7), 'PF-2345');
});

test('Formate: vier, feste Pixelgröße um 1600, richtiges Seitenverhältnis', () => {
  const f = M.formats(); assert.deepStrictEqual(f.map(x => x.id), ['poster', 'story', 'desk', 'square']);
  f.forEach(x => { assert.strictEqual(Math.max(x.w, x.h), 1600); });
  const r = id => { const x = M.format(id); return x.w / x.h; };
  assert.ok(Math.abs(r('poster') - 2 / 3) < 0.001); assert.ok(Math.abs(r('story') - 9 / 16) < 0.001); assert.strictEqual(r('desk'), 1.6); assert.strictEqual(r('square'), 1);
  assert.strictEqual(M.format('quatsch').id, 'poster');
});

test('Gründe: vier, Sternenhimmel gesät und mit unterschiedlicher Helligkeit', () => {
  assert.deepStrictEqual(M.grounds().map(x => x.id), ['paper', 'night', 'gradient', 'stars']);
  const a = rec(), b = rec(), c = rec(); M.drawGround(a.ctx, 'stars', 800, 600, 3); M.drawGround(b.ctx, 'stars', 800, 600, 3); M.drawGround(c.ctx, 'stars', 800, 600, 4);
  assert.strictEqual(a.hash(), b.hash()); assert.notStrictEqual(a.hash(), c.hash());
  const alphas = new Set(a.log.filter(l => l.startsWith('fs:rgba')).map(l => l.split(',').pop())); assert.ok(alphas.size > 20, 'viele Helligkeitsstufen');
  assert.ok(M.groundEnv('night').dark === true && M.groundEnv('paper').dark === false);
});

test('SVG: gültig, mit Grund, Form folgt dem Regler', () => {
  const W = 400, H = 600, s = M.toSvg(state(), W, H);
  assert.ok(s.startsWith('<svg') && s.endsWith('</svg>') && s.includes('viewBox="0 0 400 600"'));
  assert.ok(s.includes('<circle') && !s.includes('<rect x'));
  const q = M.toSvg(state({ p: { dots: { shape: 'square' } }, ground: 'stars' }), W, H); assert.ok(q.includes('<rect x') && q.includes('<circle')); // Rechtecke + Sterne
  assert.strictEqual(M.toSvg(state({ kind: 't-leer' }), W, H), null);
  assert.ok(!/NaN|undefined/.test(s));
});

test('info: Zähler im Text', () => {
  const R = rec(), r = M.paint(R.ctx, state(), 400, 600, 0, { cache: false });
  const t = r.def.info(r.model, r.p, 1); assert.ok(/Punkte/.test(t) && /Gitter/.test(t), t);
});

test('makesrc (rein): ensure füllt auf, begrenzt und fängt Unbekanntes ab', () => {
  const m = MS.ensure({ kind: 'gibtesnicht', seed: 99999.7, fmt: 'quatsch', ground: 'x', grow: 4 });
  assert.strictEqual(m.kind, M.list()[0].id); assert.strictEqual(m.seed, 9999); assert.strictEqual(m.fmt, 'poster'); assert.strictEqual(m.ground, 'paper'); assert.strictEqual(m.grow, 1);
  assert.ok(m.p.dots && m.p.dots.cell > 0 && m.on === false && m.play === false);
  assert.deepStrictEqual(Object.keys(MS.defaultState()).sort(), ['fmt', 'ground', 'grow', 'kind', 'on', 'p', 'play', 'seed']);
  assert.strictEqual(MS.nextSeed(1), 2); assert.strictEqual(MS.nextSeed(9999), 1); assert.strictEqual(MS.nextSeed('x'), 2);
  assert.strictEqual(MS.growStep(0, 0, 1000), 0); assert.strictEqual(MS.growStep(0, 500, 1000), 0.5); assert.strictEqual(MS.growStep(0.5, 5000, 1000), 1);
});

/* Migration 12 -> 13 aus app.js (Klammer-Parser wie in unit.test.js) */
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
    else if (c === '\n' && !seen && depth === 0 && src[i - 1] === ';') break;
    else if (c === ';' && !seen && depth === 0 && /^  const/.test(src.slice(m.index, m.index + 8))) break;
  }
  return src.slice(m.index, i + 1);
}
test('Migration 12 -> 13: S.make wird mit Standard gefüllt, vorhandenes bleibt', () => {
  const sb = {};
  vm.runInNewContext(['STATE_VERSION', 'MIGRATIONS', 'stateVer', 'migrate'].map(grab).join('\n') + '\nthis.U={STATE_VERSION,MIGRATIONS,migrate};', sb);
  const U = sb.U;
  assert.strictEqual(U.STATE_VERSION, 16);
  const alt = U.migrate({ __v: 12, style: { mode: 'raster' } });
  assert.strictEqual(alt.__v, 16); assert.strictEqual(alt.make.on, false); assert.strictEqual(alt.make.kind, 'dots'); assert.strictEqual(alt.make.fmt, 'poster'); assert.strictEqual(JSON.stringify(alt.make.p), '{}');
  const ganzAlt = U.migrate({ style: { mode: 'raster' } }); assert.strictEqual(ganzAlt.__v, 16); assert.ok(ganzAlt.make);
  const neu = U.migrate({ __v: 13, make: { on: true, kind: 'dots', seed: 5 } }); assert.strictEqual(neu.make.seed, 5);
  const mitMake = U.migrate({ __v: 12, make: { on: true, seed: 77 } }); assert.strictEqual(mitMake.make.seed, 77);
  assert.throws(() => U.migrate({ __v: 99 }));
});
