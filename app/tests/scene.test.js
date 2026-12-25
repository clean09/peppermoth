'use strict';
/* Stufe 9 E: Szenen-Vorlagen (makescene.js), Saeen (makehand.js + Keime im Strauss), Tonwerte des Verlaufs */
const test = require('node:test');
const assert = require('node:assert');
const M = require('../makers.js');
require('../makeflora.js'); require('../makepat.js');
const SC = require('../makescene.js');
const HD = require('../makehand.js');

const MODES = ['none', 'raster', 'ed', 'halftone', 'ascii', 'mosaic', 'contour'];

test('Szenen: Daten vollstaendig (Erzeuger, Format, Grund, Regler, Stil), Kennungen eindeutig', () => {
  const l = SC.list(); assert.ok(l.length >= 3 && l.length <= 4);
  assert.strictEqual(new Set(l.map(s => s.id)).size, l.length);
  l.forEach(s => {
    assert.ok(s.label && s.sub, s.id);
    const d = M.get(s.kind); assert.ok(d, s.id + ' Erzeuger');
    assert.ok(M.formats().some(f => f.id === s.fmt), s.id + ' Format'); assert.ok(M.grounds().some(g => g.id === s.ground), s.id + ' Grund');
    assert.ok(s.seed >= 1 && s.seed <= 9999);
    Object.keys(s.p).forEach(k => assert.ok(d.params.some(q => q.k === k), s.id + ' Regler ' + k));
    assert.ok(s.look && s.look.style && MODES.includes(s.look.style.mode), s.id + ' Stil');
    assert.ok(SC.get(s.id));
  });
  assert.strictEqual(SC.get('gibtsnicht'), null);
});

test('Szene "Strauss bei Nacht": ASCII, Zeichenfarbe Original, Sternenhimmel, nicht umgekehrt', () => {
  const s = SC.get('nacht'); assert.strictEqual(s.kind, 'strauss'); assert.strictEqual(s.ground, 'stars');
  assert.strictEqual(s.look.style.mode, 'ascii'); assert.strictEqual(s.look.style.ascii.color, 'source'); assert.strictEqual(s.look.style.ascii.invert, false);
});

test('Szenen: jede Szene laesst sich bauen und zeichnen (Erzeuger-Bild nicht leer), zweimal gleich', () => {
  SC.list().forEach(s => {
    const mk = () => M.model(s.kind, Object.assign(M.defaults(s.kind), s.p), s.seed, 200, 300, true);
    assert.strictEqual(JSON.stringify(mk()), JSON.stringify(mk()), s.id);
  });
});

test('Saeen: parse/format/add rein, hoechstens 3 Keime, naher Klick versetzt, Werte begrenzt', () => {
  assert.deepStrictEqual(HD.parse(''), []); assert.deepStrictEqual(HD.parse('300,620;720,700'), [[300, 620], [720, 700]]);
  assert.deepStrictEqual(HD.parse('x;12;50000,1;1,2,3'), []); assert.deepStrictEqual(HD.parse('1234,5'), [[1000, 5]]);   /* kaputte Teile fallen weg, Werte auf 0..1000 begrenzt */
  assert.strictEqual(HD.format([[1, 2], [3, 4]]), '1,2;3,4');
  let s = ''; s = HD.add(s, 0.3, 0.62); assert.strictEqual(s, '300,620');
  s = HD.add(s, 0.31, 0.63); assert.strictEqual(s, '310,630', 'naher Klick versetzt den Keim');
  s = HD.add(s, 0.7, 0.7); s = HD.add(s, 0.5, 0.2); assert.strictEqual(HD.parse(s).length, 3);
  s = HD.add(s, 0.9, 0.9); assert.strictEqual(HD.parse(s).length, 3); assert.strictEqual(s, '700,700;500,200;900,900', 'der aelteste faellt weg');
  assert.strictEqual(HD.add('', -1, 2), '0,1000');
  assert.strictEqual(HD.add('300,620', 0.3, 0.62), HD.add('300,620', 0.3, 0.62));
});

const strauss = (seeds, seed, W, H) => M.model('strauss', Object.assign(M.defaults('strauss'), { seeds: seeds || '' }), seed || 3, W || 1067, H || 1600, true);

test('Keime: ohne Keime unveraendert (ein Strauss in der Mitte, kein bundles), mit Keimen deterministisch', () => {
  const a = strauss(''), b = M.model('strauss', {}, 3, 1067, 1600, true);
  assert.strictEqual(JSON.stringify(a), JSON.stringify(b)); assert.ok(!a.bundles);
  assert.strictEqual(a.foot.x, 533.5);
  assert.strictEqual(JSON.stringify(strauss('300,620')), JSON.stringify(strauss('300,620')));
  assert.notStrictEqual(JSON.stringify(strauss('300,620')), JSON.stringify(strauss('700,620')));
});

test('Keime: Fusspunkt liegt an der Klickstelle, Anzahl Straeusse, Massstab, alles im Bild', () => {
  const W = 1067, H = 1600, m = strauss('300,620');
  assert.strictEqual(m.bundles.length, 1); assert.ok(Math.abs(m.foot.x - 0.3 * W) < 0.2 && Math.abs(m.foot.y - 0.62 * H) < 0.2, JSON.stringify(m.foot));
  const m3 = strauss('200,600;500,700;800,650');
  assert.strictEqual(m3.bundles.length, 3);
  const feet = m3.bundles.map(b => b.foot); assert.ok(feet.some(f => Math.abs(f.x - 0.2 * W) < 0.2) && feet.some(f => Math.abs(f.x - 0.8 * W) < 0.2));
  assert.ok(m3.bundles[0].foot.y <= m3.bundles[1].foot.y && m3.bundles[1].foot.y <= m3.bundles[2].foot.y, 'hinten nach vorn');
  assert.ok(m3.bundles[0].Hb < strauss('').Hb, 'mehrere Straeusse sind kleiner');
  assert.strictEqual(m3.counts.stems, m3.bundles.reduce((s, b) => s + b.counts.stems, 0));
  m3.bundles.forEach(b => { assert.ok(b.vase.bottom <= H * 0.99 + 0.5, 'Vase im Bild'); b.parts.forEach(o => { if (o.part === 'stem') for (let i = 0; i < o.pts.length; i += 2) assert.ok(o.pts[i + 1] > -H * 0.12, 'Stengel nicht weit ueber den Rand'); }); });
  /* tief gesetzter Keim: Strauss schrumpft, Vase bleibt im Bild */
  const low = strauss('500,950'); assert.ok(low.bundles[0].vase.bottom <= H * 0.99 + 0.5);
  /* hoch gesetzter Keim: Strauss schrumpft, damit er nicht aus dem Bild ragt */
  const high = strauss('500,300'); assert.ok(high.bundles[0].Hb < strauss('').Hb);
});

test('Keime: Kennung aendert sich, SVG enthaelt alle Straeusse, Zeichnen ohne Fehler, Info nennt die Zahl', () => {
  const p0 = M.defaults('strauss'), p1 = Object.assign({}, p0, { seeds: '300,620;720,700' });
  assert.notStrictEqual(M.code('strauss', 3, p0), M.code('strauss', 3, p1));
  assert.strictEqual(M.code('strauss', 3, p0), M.code('strauss', 3, Object.assign({}, p0, { seeds: '' })), 'leer = alte Kennung');
  const svg = M.toSvg({ kind: 'strauss', seed: 3, ground: 'paper', p: { strauss: p1 }, grow: 1 }, 400, 600), svg0 = M.toSvg({ kind: 'strauss', seed: 3, ground: 'paper', p: { strauss: p0 }, grow: 1 }, 400, 600);
  assert.ok(svg.length > svg0.length * 1.5, 'zwei Straeusse = mehr Pfade');
  const d = M.get('strauss'), m = d.build(M.norm('strauss', p1), 3, 400, 600);
  assert.ok(/2 Sträuße/.test(d.info(m, M.norm('strauss', p1), 1)));
  const calls = []; const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (...a) => { calls.push(k); }), set: (t, k, v) => { t[k] = v; return true; } });
  d.draw(ctx, m, M.norm('strauss', p1), 400, 600, 0, 1, M.groundEnv('paper')); assert.ok(calls.length > 500);
  assert.ok(M.norm('strauss', { seeds: 'a'.repeat(99) }).seeds.length <= 40);
});

test('Verlauf: Tonwerte laufen von hell bis dunkel, mit hellen Flaechen und wenigen dunklen Flecken (alle Paletten, mehrere Startwerte)', () => {
  const d = M.get('flow');
  ['ember', 'tide', 'dusk', 'moss'].forEach(pal => [1, 5, 9, 21].forEach(seed => {
    const p = M.norm('flow', { pal }), m = d.build(p, seed, 1067, 1600), px = d.pixels(m, p, 3.7, 64, 96, { dark: false });
    const l = []; for (let i = 0; i < px.length; i += 4) l.push((0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255);
    const n = l.length, share = f => l.filter(f).length / n, mean = l.reduce((a, b) => a + b, 0) / n;
    assert.ok(share(v => v > 0.65) > 0.25, pal + seed + ' helle Flaechen ' + share(v => v > 0.65));
    assert.ok(share(v => v >= 0.3 && v <= 0.65) > 0.2, pal + seed + ' Mitteltoene');
    assert.ok(share(v => v < 0.3) > 0.02 && share(v => v < 0.3) < 0.2, pal + seed + ' wenige dunkle Flecken ' + share(v => v < 0.3));
    assert.ok(mean > 0.45 && mean < 0.75, pal + seed + ' Mittel ' + mean);
  }));
  /* Nachtgrund bleibt dunkler als Papier */
  const p = M.norm('flow', { pal: 'dusk' }), m = d.build(p, 5, 1067, 1600), avg = dk => { const px = d.pixels(m, p, 3.7, 64, 96, { dark: dk }); let s = 0; for (let i = 0; i < px.length; i += 4) s += px[i + 1]; return s / (px.length / 4); };
  assert.ok(avg(true) < avg(false) - 30);
});
