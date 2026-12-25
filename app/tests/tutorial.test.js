'use strict';
/* Stufe 16 T: Schrittlogik des Tutorials (rein, ohne Browser) */
const test = require('node:test'), assert = require('node:assert');
const T = require('../tutorial.js'), C = T._core;
const ids = l => l.map(s => s.id);

test('Schritte: Reihenfolge, Zahl, Ids eindeutig', () => {
  const all = ids(C.STEPS);
  assert.deepStrictEqual(all, ['open', 'views', 'sheet', 'style', 'slider', 'add', 'undo', 'export', 'help']);
  assert.strictEqual(new Set(all).size, all.length);
  assert.ok(C.plan(C.STEPS, { narrow: false }).length >= 7 && C.plan(C.STEPS, { narrow: false }).length <= 9);
  C.STEPS.forEach(s => { assert.ok(s.title && s.text && s.sel.length, s.id); assert.ok(!/\bich\b/i.test(s.text), 'kein Ich: ' + s.id); });
});
test('Plan breit: ohne Handy-Schritt; Handy: ohne Karten-Schritte, mit Blatt-Schritt', () => {
  assert.deepStrictEqual(ids(C.plan(C.STEPS, { narrow: false })), ['open', 'views', 'style', 'slider', 'add', 'undo', 'export', 'help']);
  assert.deepStrictEqual(ids(C.plan(C.STEPS, { narrow: true })), ['open', 'views', 'sheet', 'undo', 'export', 'help']);
});
test('Plan laesst Schritte mit fehlendem Ziel aus', () => {
  const l = C.plan(C.STEPS, { narrow: true, has: s => s.id !== 'undo' });
  assert.ok(!ids(l).includes('undo')); assert.ok(ids(l).includes('export'));
});
test('Vor- und Zurueckgehen ueberspringt markierte Schritte', () => {
  const list = C.plan(C.STEPS, { narrow: false }), skipped = {};
  skipped[3] = true; skipped[4] = true;   /* slider und add fehlen */
  assert.strictEqual(C.nextIdx(list, skipped, 2, 1), 5);
  assert.strictEqual(C.nextIdx(list, skipped, 5, -1), 2);
  assert.strictEqual(C.nextIdx(list, skipped, 0, -1), -1, 'vor dem ersten Schritt');
  assert.strictEqual(C.nextIdx(list, skipped, list.length - 1, 1), list.length, 'nach dem letzten Schritt: Ende');
});
test('Zaehler passt sich an uebersprungene Schritte an', () => {
  const list = C.plan(C.STEPS, { narrow: false });
  assert.deepStrictEqual(C.counter(list, {}, 0), [1, 8]);
  assert.deepStrictEqual(C.counter(list, {}, 7), [8, 8]);
  assert.deepStrictEqual(C.counter(list, { 3: true }, 4), [4, 7]);
});
test('Angebot beim ersten Start: nur einmal, nie im Wallpaper, nie waehrend der Einleitung', () => {
  const ok = { seen: false, wp: false, ready: true, dialogOpen: false, running: false };
  assert.strictEqual(C.offerWanted(ok), true);
  assert.strictEqual(C.offerWanted(Object.assign({}, ok, { seen: true })), false, 'gemerkt: gesehen');
  assert.strictEqual(C.offerWanted(Object.assign({}, ok, { wp: true })), false);
  assert.strictEqual(C.offerWanted(Object.assign({}, ok, { ready: false })), false, 'Einleitung laeuft');
  assert.strictEqual(C.offerWanted(Object.assign({}, ok, { dialogOpen: true })), false);
  assert.strictEqual(C.offerWanted(Object.assign({}, ok, { running: true })), false);
  assert.strictEqual(C.KEY_SEEN, 'peppermoth.tutorial.seen');
});
test('Reduzierte Bewegung: kein Flug (Dauer 0), sonst begrenzt', () => {
  assert.strictEqual(C.flightMs(800, true), 0);
  assert.ok(C.flightMs(5, false) >= 560); assert.ok(C.flightMs(5000, false) <= 1150);
  assert.ok(C.flightMs(900, false) > C.flightMs(100, false));
});
test('Bahn: Start, Ziel, geschwungen (nicht gerade)', () => {
  const a = { x: 0, y: 0 }, b = { x: 400, y: 0 };
  const p0 = C.curvePoint(a, b, 0, 1), p1 = C.curvePoint(a, b, 1, 1), m = C.curvePoint(a, b, .5, 1);
  assert.ok(Math.abs(p0.x) < 1e-9 && Math.abs(p0.y) < 1e-9); assert.ok(Math.abs(p1.x - 400) < 1e-9 && Math.abs(p1.y) < 1e-9);
  assert.ok(Math.abs(m.y) > 5, 'Bogen');
  assert.strictEqual(C.ease(0), 0); assert.strictEqual(C.ease(1), 1);
});
const VP = { w: 1440, h: 900 };
test('Motte sitzt am Ziel, im Fenster, nicht auf dem Textfeld', () => {
  const t = { x: 995, y: 7, w: 76, h: 46 };
  const m = C.placeMoth(t, 62, 47, VP, []);
  assert.ok(m.x >= 5 && m.y >= 5 && m.x + 62 <= VP.w - 5 && m.y + 47 <= VP.h - 5);
  assert.ok(C.hit({ x: m.x, y: m.y, w: 62, h: 47 }, t, 6), 'liegt am Ziel');
  const card = { x: 900, y: 60, w: 320, h: 200 };
  const m2 = C.placeMoth(t, 62, 47, VP, [card]);
  assert.ok(!C.hit({ x: m2.x, y: m2.y, w: 62, h: 47 }, card, 0));
});
test('Textfeld ueberdeckt das Ziel nie und liegt im Fenster', () => {
  const targets = [{ x: 995, y: 7, w: 76, h: 46 }, { x: 39, y: 203, w: 320, h: 304 }, { x: 1309, y: 7, w: 109, h: 46 }, { x: 39, y: 511, w: 320, h: 53 }, { x: 600, y: 400, w: 200, h: 100 }];
  targets.forEach(t => {
    const p = C.placeCard(t, 320, 211, VP, false), r = { x: p.x, y: p.y, w: 320, h: 211 };
    assert.ok(!C.hit(r, t, 0), JSON.stringify(t)); assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= VP.w && r.y + r.h <= VP.h);
  });
});
test('Textfeld weicht der Motte aus, die unter dem Ziel sitzt', () => {
  const t = { x: 995, y: 7, w: 76, h: 46 }, m = C.placeMoth(t, 62, 47, VP, []), mr = { x: m.x, y: m.y, w: 62, h: 47 };
  const p = C.placeCard(t, 320, 211, VP, false, mr), r = { x: p.x, y: p.y, w: 320, h: 211 };
  assert.ok(!C.hit(r, t, 0)); assert.ok(!C.hit(r, mr, 0), 'nicht auf der Motte');
});
test('Handy: Textfeld unten angedockt, oben wenn das Ziel unten liegt', () => {
  const vp = { w: 375, h: 812 };
  const a = C.placeCard({ x: 4, y: 50, w: 96, h: 56 }, 343, 182, vp, true);
  assert.strictEqual(a.x, 16); assert.ok(a.y > vp.h / 2);
  const b = C.placeCard({ x: 2, y: 760, w: 371, h: 50 }, 343, 182, vp, true);
  assert.strictEqual(b.y, 16);
});
test('API: steps() liefert Titel und Text; ohne Browser startet nichts', () => {
  const s = T.steps(); assert.strictEqual(s.length, C.STEPS.length); assert.ok(s[0].title);
  assert.strictEqual(T.isRunning(), false);
});
test('Einstellungen zuruecksetzen loescht auch "gesehen"', () => {
  const S = require('../settings.js');
  assert.ok(S.resetKeys().includes('peppermoth.tutorial.seen'));
});
test('Motte weicht Beschriftungen aus (Stufe 16 V): Platz mit den wenigsten verdeckten Rechtecken', () => {
  const t = { x: 4, y: 50, w: 96, h: 56 }, vp = { w: 375, h: 812 };
  const ohne = C.placeMoth(t, 46, 35, vp, []);
  const rect = { x: ohne.x, y: ohne.y, w: 46, h: 35 };
  const mit = C.placeMoth(t, 46, 35, vp, [], [rect]);   /* auf der bisherigen Wahl liegt Text: anderer Platz */
  assert.ok(!C.hit({ x: mit.x, y: mit.y, w: 46, h: 35 }, rect, 0), 'nicht auf dem Text');
  assert.ok(C.hit({ x: mit.x, y: mit.y, w: 46, h: 35 }, t, 8), 'bleibt am Ziel');
  assert.ok(mit.x >= 5 && mit.y >= 5 && mit.x + 46 <= vp.w - 5 && mit.y + 35 <= vp.h - 5);
});
test('Einstellungen: Zeile Aktualisierung folgt PMUpdate.available() erst nach der Antwort (settings.js)', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'settings.js'), 'utf8');
  assert.ok(/PMUpdate\.on\(paintUpd\)/.test(src) && /ur\.row\.hidden = !on/.test(src));
});
