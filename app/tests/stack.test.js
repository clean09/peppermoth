'use strict';
/* DotLab Phase 3 K2 - Tests: Kette -> Kartenliste, "+ Baustein"-Liste, Abbildung alter Tab-Werte. Aufruf: node --test tests/stack.test.js */
const test = require('node:test');
const assert = require('node:assert');
const CH = require('../chain.js');
const ST = require('../stack.js');

const base = (over) => Object.assign({ text: { on: false, after: false }, adj: {}, style: { mode: 'halftone' }, col: { key: 'bw' }, fx: [], layers: [], graph: { on: false, nodes: [] } }, over || {});
const ids = cards => cards.filter(c => !c.hidden).map(c => c.id);   /* gezeigte Karten */
const allIds = cards => cards.map(c => c.id);
const cards = (R, ctx) => ST.layout(CH.fromStudio(R), ctx || {});

test('frisches Projekt: Quelle, Stil, Ausgabe (hoechstens 3 Karten)', () => {
  assert.deepStrictEqual(ids(cards(base())), ['src', 'style', 'export']);
});
test('Reihenfolge der Karten = Reihenfolge der Kette', () => {
  const R = base({ text: { on: true, after: false }, fx: [{ uid: 4, id: 'glow' }, { uid: 2, id: 'grain' }], layers: [{ role: 'top' }] });
  const c = cards(R, { used: { adj: true, text: true, media: true } });
  assert.deepStrictEqual(ids(c), ['src', 'style', 'text', 'img', 'fx#4', 'fx#2', 'media', 'export']);
  const R2 = base({ text: { on: true, after: true }, fx: [{ uid: 1, id: 'glow' }] });
  assert.deepStrictEqual(ids(cards(R2, { used: { text: true } })), ['src', 'style', 'fx#1', 'text', 'export']);
});
test('Effekt hinzufuegen erzeugt eine Karte, entfernen laesst sie verschwinden', () => {
  const R = base();
  assert.strictEqual(ids(cards(R)).length, 3);
  R.fx.push({ uid: 9, id: 'glow' });
  const c = cards(R, { fxLabel: id => 'Name ' + id });
  assert.deepStrictEqual(ids(c), ['src', 'style', 'fx#9', 'export']);
  const fx = c.find(x => x.kind === 'fx'); assert.strictEqual(fx.label, 'Name glow'); assert.strictEqual(fx.id, 'fx#9');
  R.fx = [];
  assert.strictEqual(ids(cards(R)).length, 3);
});
test('Karte je Effekt auch bei doppelter Art (verschiedene uid)', () => {
  const R = base({ fx: [{ uid: 1, id: 'glow' }, { uid: 2, id: 'glow' }] });
  assert.deepStrictEqual(ids(cards(R)).filter(ST.isFx), ['fx#1', 'fx#2']);
});
test('nicht benutzte Bausteine fehlen, sind aber hinzufuegbar', () => {
  const c = cards(base());
  assert.deepStrictEqual(ST.addables(c).map(a => a.id), ['img', 'text', 'media', 'motion', 'finish']);
  assert.strictEqual(ST.addables(c).find(a => a.id === 'text').action, 'text');
});
test('angepinnte Bausteine erscheinen und sind nicht mehr hinzufuegbar', () => {
  const c = cards(base(), { pinned: new Set(['media', 'motion', 'img', 'text', 'finish']) });
  assert.deepStrictEqual(ids(c), ['src', 'style', 'img', 'text', 'media', 'motion', 'finish', 'export']);
  assert.deepStrictEqual(ST.addables(c), []);
});
test('benutzte Bereiche erscheinen ohne Anpinnen (Anpassen, Bewegung, Ebene ohne Rolle)', () => {
  const c = cards(base({ layers: [{ role: 'in' }] }), { used: { adj: true, media: true, motion: true } });
  assert.deepStrictEqual(ids(c), ['src', 'style', 'img', 'media', 'motion', 'export']);
});
test('Desktop nur mit Bruecke, immer hinter der Ausgabe', () => {
  assert.ok(!ids(cards(base())).includes('desktop'));
  assert.deepStrictEqual(ids(cards(base(), { bridge: true })).slice(-2), ['export', 'desktop']);
});
test('freier Graph aendert die Kartenliste nicht (Studio-Felder bleiben die Wahrheit)', () => {
  const R = base({ graph: { on: true, nodes: [{ id: 1, type: 'out' }] } });
  assert.deepStrictEqual(ids(cards(R)), ['src', 'style', 'export']);
});
test('alte Tab-Werte werden auf Karten abgebildet', () => {
  const c = cards(base({ fx: [{ uid: 1, id: 'glow' }, { uid: 5, id: 'grain' }] }));
  const m = t => ST.mapOldTab(t, c);
  assert.deepStrictEqual(m('src'), { id: 'src', pin: false });
  assert.deepStrictEqual(m('style'), { id: 'style', pin: false });
  assert.deepStrictEqual(m('color'), { id: 'style', pin: false });
  assert.deepStrictEqual(m('fx'), { id: 'fx#5', pin: false });
  assert.deepStrictEqual(m('export'), { id: 'export', pin: false });
  assert.deepStrictEqual(m('media'), { id: 'media', pin: true });
  assert.deepStrictEqual(m('img'), { id: 'img', pin: true });
  assert.deepStrictEqual(m('motion'), { id: 'motion', pin: true });
  assert.deepStrictEqual(m('unsinn'), { id: 'style', pin: false });
  assert.deepStrictEqual(m(''), { id: 'style', pin: false });
  assert.deepStrictEqual(ST.mapOldTab('fx', cards(base())), { id: 'style', pin: false });
});
test('refreshPanels-Namen: fx = alle Effekt-Karten, color gehoert zur Stil-Karte', () => {
  const c = cards(base({ fx: [{ uid: 1, id: 'glow' }, { uid: 2, id: 'grain' }] }));
  assert.deepStrictEqual(ST.expand(['fx'], c), ['fx#1', 'fx#2']);
  assert.deepStrictEqual(ST.expand(['color'], c), ['color']);
  assert.deepStrictEqual(ST.expand(['src', 'style'], c), ['src', 'style']);
  assert.deepStrictEqual(ST.expand(['media'], c), []);
  assert.deepStrictEqual(ST.panelsOf('fx#3'), ['fx#3']);
  assert.deepStrictEqual(ST.panelsOf('style'), ['style', 'color']);
});
test('Auf-/Zuklapp-Zustand: Standard, Lesen, Schreiben, kaputte Eingabe', () => {
  assert.strictEqual(ST.isOpen({}, 'style'), true);
  assert.strictEqual(ST.isOpen({}, 'src'), false);
  let m = ST.setOpen({}, 'src', true); m = ST.setOpen(m, 'style', false);
  assert.strictEqual(ST.isOpen(m, 'src'), true); assert.strictEqual(ST.isOpen(m, 'style'), false);
  assert.deepStrictEqual(ST.parseOpen(ST.serializeOpen(m)), m);
  assert.deepStrictEqual(ST.parseOpen('kaputt'), {}); assert.deepStrictEqual(ST.parseOpen(null), {});
  assert.deepStrictEqual(ST.parseOpen('{"a":1,"b":true}'), { b: true });
  assert.deepStrictEqual(ST.parseOpen('[1]'), {});
});
test('Struktur-Schluessel aendert sich bei neuer Karte, Reihenfolge und Beschriftung', () => {
  const a = cards(base({ fx: [{ uid: 1, id: 'glow' }, { uid: 2, id: 'grain' }] }));
  const b = cards(base({ fx: [{ uid: 2, id: 'grain' }, { uid: 1, id: 'glow' }] }));
  assert.notStrictEqual(ST.keyOf(a), ST.keyOf(b));
  assert.strictEqual(ST.keyOf(a), ST.keyOf(cards(base({ fx: [{ uid: 1, id: 'glow' }, { uid: 2, id: 'grain' }] }))));
});
test('Palette: alle Karten, Hinzufuegbares, Farbe und Effekte als Sprungziele', () => {
  const t = ST.paletteTabs(cards(base({ fx: [{ uid: 1, id: 'glow' }] })));
  const idsT = t.map(x => x[0]);
  ['src', 'style', 'export', 'img', 'text', 'media', 'motion', 'color', 'fx'].forEach(x => assert.ok(idsT.includes(x), x));
  assert.ok(!idsT.some(x => x === 'fx#1'));
});
test('Ziffern-Kuerzel waehlen die n-te Karte', () => {
  const c = cards(base()).filter(x => !x.hidden);
  assert.strictEqual(ST.byDigit(c, 1).id, 'src'); assert.strictEqual(ST.byDigit(c, 3).id, 'export'); assert.strictEqual(ST.byDigit(c, 4), null);
});
test('Karten haben keine Nummern in Titel und Hinweis', () => {
  cards(base(), { bridge: true, pinned: ['img', 'text', 'media', 'motion'] }).forEach(c => assert.ok(!/^\d/.test(c.label) && !/^\d/.test(c.hint), c.id));
});
test('K4: layout liefert immer alle Karten; Einfach und Studio unterscheiden sich nur im hidden-Flag', () => {
  const R = base({ fx: [{ uid: 3, id: 'glow' }] });
  const st = cards(R, { view: 'studio' }), sm = cards(R, { view: 'simple' });
  assert.deepStrictEqual(allIds(st), allIds(sm));
  assert.deepStrictEqual(allIds(st), ['src', 'library', 'style', 'fx#3', 'easy', 'finish', 'export']);
  assert.strictEqual(ST.keyOf(st) === ST.keyOf(sm), false);
  assert.deepStrictEqual(ids(sm), ['src', 'library', 'easy']);
  assert.deepStrictEqual(ids(st), ['src', 'style', 'fx#3', 'export']);
});
test('K4: Feinschliff erscheint im Studio, sobald ein Makro vom Neutralwert abweicht (oder angepinnt ist), sonst über + Baustein', () => {
  assert.ok(!ids(cards(base())).includes('finish'));
  assert.ok(ST.addables(cards(base())).some(a => a.id === 'finish' && a.action === 'pin'));
  assert.deepStrictEqual(ids(cards(base(), { used: { finish: true } })), ['src', 'style', 'finish', 'export']);
  assert.ok(ids(cards(base(), { pinned: ['finish'] })).includes('finish'));
  assert.ok(!ST.addables(cards(base(), { used: { finish: true } })).some(a => a.id === 'finish'));
});
test('K4: Bibliothek gibt es nur in der Einfach-Ansicht; sie ist nie unter + Baustein', () => {
  assert.ok(!ids(cards(base(), { view: 'studio' })).includes('library'));
  assert.ok(ids(cards(base(), { view: 'simple' })).includes('library'));
  assert.ok(!ST.addables(cards(base())).some(a => a.id === 'library'));
  assert.ok(!ST.paletteTabs(cards(base())).some(x => x[0] === 'library'));
});
test('K4/U6: Einfach-Ansicht zeigt unabhaengig von Nutzung nur Quelle, Bibliothek (Stil) und die Karte Regler', () => {
  const R = base({ text: { on: true, after: false }, fx: [{ uid: 1, id: 'glow' }], layers: [{ role: 'top' }] });
  assert.deepStrictEqual(ids(cards(R, { view: 'simple', used: { adj: true, text: true, media: true, motion: true }, bridge: true })), ['src', 'library', 'easy']);
});
test('K4: alte Tab-Werte fuehren weiter auf vorhandene Karten', () => {
  const c = cards(base());
  assert.deepStrictEqual(ST.mapOldTab('finish', c), { id: 'finish', pin: false });
  assert.deepStrictEqual(ST.mapOldTab('export', c), { id: 'export', pin: false });
});
test('U6: Karte Regler gibt es nur in Einfach; hoechstens vier Regler, alle mit Pfad im Schema', () => {
  const Easy = require('../easy.js');
  assert.ok(!ids(cards(base(), { view: 'studio' })).includes('easy'));
  assert.ok(ids(cards(base(), { view: 'simple' })).includes('easy'));
  ['raster', 'ed', 'halftone', 'ascii', 'contour', 'mosaic', 'shapes', 'sep', 'none'].forEach(m => {
    const l = Easy.sliders(m); assert.ok(l.length >= 3 && l.length <= 4, m + ' ' + l.length);
  });
  ST.layout(null, { view: 'simple' }).filter(c => !c.hidden).forEach(c => assert.ok(['src', 'library', 'easy'].includes(c.id), c.id));
});

test('Stufe 13 U9: Stil steht gleich nach der Quelle; Sonderkarten erst bei Benutzung oder ueber + Baustein', () => {
  const ctx = { zones: true, forces: true, weather: true, imp: true, mix: true, kit: true };
  const c0 = cards(base(), ctx);
  assert.deepStrictEqual(allIds(c0).slice(0, 8), ['src', 'library', 'style', 'kit', 'zones', 'forces', 'weather', 'imp']);
  assert.deepStrictEqual(ids(c0), ['src', 'style', 'kit', 'export']);   /* nichts benutzt: keine Sonderkarte */
  assert.deepStrictEqual(ST.addables(c0, ctx).map(a => a.id), ['img', 'text', 'media', 'motion', 'finish', 'zones', 'forces', 'weather', 'imp', 'mix']);
  const c1 = cards(base(), Object.assign({ used: { forces: true, imp: true } }, ctx));
  assert.deepStrictEqual(ids(c1), ['src', 'style', 'kit', 'forces', 'imp', 'export']);
  assert.ok(!ST.addables(c1, ctx).some(a => a.id === 'forces' || a.id === 'imp'));
  const c2 = cards(base(), Object.assign({ pinned: new Set(['weather']) }, ctx));
  assert.ok(ids(c2).includes('weather') && !ids(c2).includes('mix'));
  /* im Objekt-Modus nicht anbieten */
  assert.ok(!ST.addables(c0, Object.assign({ obj: true }, ctx)).some(a => a.id === 'zones'));
});
test('Stufe 13 U9: der Baukasten startet zugeklappt, der Stil offen', () => {
  assert.strictEqual(ST.isOpen({}, 'kit'), false);
  assert.strictEqual(ST.isOpen({}, 'style'), true);
});

test('Stufe 14 C3: leerer Zustand = nur die Quelle offen, gemerkte Zustaende gelten weiter', () => {
  assert.strictEqual(ST.isOpen({}, 'src', 'studio', true), true);
  assert.strictEqual(ST.isOpen({}, 'style', 'studio', true), false);
  assert.strictEqual(ST.isOpen({ style: true }, 'style', 'studio', true), true);
  assert.strictEqual(ST.isOpen({}, 'style', 'studio', false), true);
  assert.strictEqual(ST.isOpen({}, 'easy', 'simple', true), false);   /* Stufe 14 D3: Einfach ohne Bild zeigt nur die Quelle */
  assert.strictEqual(ST.isOpen({}, 'src', 'simple', true), true);
  assert.strictEqual(ST.fitMenu(null), 0);
});
