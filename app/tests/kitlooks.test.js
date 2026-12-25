'use strict';
/* Stufe 6 H: Baukasten-Looks (kitlooks.js), S7 Etikett "bringt dein Foto mit" und Hinweis "Farbe ohne Wirkung" */
const test = require('node:test');
const assert = require('node:assert');
const { DotData: D } = require('../data.js');
const KIT = require('../kit.js');
['linie', 'material', 'texts', 'layout', 'glyphs'].forEach(m => require('../' + m + '.js'));
const KL = require('../kitlooks.js');
const Lib = require('../library.js');
const KUI = require('../kitui.js');

test('D.KIT_LOOKS: mindestens 5 Looks, eigene Liste, die 37 alten bleiben unveraendert', () => {
  assert.ok(Array.isArray(D.KIT_LOOKS) && D.KIT_LOOKS === KL && KL.length >= 5);
  assert.strictEqual(D.LOOKS.length, 37);
  assert.ok(D.LOOKS.every(L => !L.kit && L.s), 'alte Looks haben s, kein kit');
  assert.strictEqual(new Set(KL.map(L => L.name)).size, KL.length, 'Namen eindeutig');
  assert.ok(!KL.some(L => D.LOOKS.some(o => o.name === L.name)), 'kein Name doppelt zu den alten Looks');
});

test('jeder Baukasten-Look: alle Belegungs-IDs existieren, compose ergibt gueltigen Zustand', () => {
  KL.forEach(L => {
    assert.ok(L.kit && !L.s, L.name + ': kit statt s');
    Object.keys(L.kit).forEach(slot => {
      assert.ok(KIT.ids.includes(slot), L.name + ': unbekanntes Fach ' + slot);
      assert.strictEqual(typeof L.kit[slot], 'string', L.name + ': nur Belegungs-IDs');
      assert.ok(KIT.presets(slot).some(p => p.id === L.kit[slot]), L.name + ': unbekannte Belegung ' + slot + '/' + L.kit[slot]);
    });
    const s = KIT.compose(L.kit);
    assert.ok(s.style && s.style.mode, L.name + ': Bild-Stil');
    (s.fx || []).forEach(e => assert.ok(D.fxDef(e.id), L.name + ': unbekannter Effekt ' + e.id));
    assert.doesNotThrow(() => JSON.stringify(s));
    /* Rundweg: jedes Fach des Looks wird wiedererkannt */
    Object.keys(L.kit).forEach(slot => { if (L.kit[slot] !== 'aus') assert.strictEqual(KIT.read(Object.assign({ fx: [], mod: {} }, s), slot), L.kit[slot], L.name + ': read ' + slot); });
  });
});

test('Tippfehler in einer Belegungs-ID schlaegt fehl', () => {
  assert.throws(() => KIT.compose({ bild: 'zeitung', linie: 'sigl' }), /unbekannte Belegung/);
});

test('die Looks sehen verschieden aus: verschiedene Kombinationen, je Look mindestens drei Faecher belegt', () => {
  const keys = KL.map(L => JSON.stringify(KIT.compose(L.kit)));
  assert.strictEqual(new Set(keys).size, KL.length);
  KL.forEach(L => assert.ok(Object.keys(L.kit).length >= 3, L.name));
  assert.strictEqual(new Set(KL.map(L => L.kit.linie || L.kit.aufbau || L.kit.schrift)).size > 3, true);
});

test('S7: needs-Etikett nur an den markierten Looks und Belegungen', () => {
  const marked = KL.filter(L => L.needs).map(L => L.name);
  assert.deepStrictEqual(marked, ['Tusche-Falter']);
  KL.forEach(L => assert.ok(!L.needs || L.needs === 'motiv'));
  D.LOOKS.forEach(L => assert.strictEqual(L.needs, undefined, L.name));
  const e = Lib.lookEntries(D.LOOKS.concat(KL));
  assert.deepStrictEqual(e.filter(x => x.needs).map(x => x.name), ['Tusche-Falter']);
  assert.ok(e.slice(0, 37).every(x => !x.group && !x.needs && x.id === 'look:' + x.ref), 'alte 37 unveraendert, gleiche Ids');
  assert.deepStrictEqual(e.slice(37).map(x => x.id), KL.map((_, i) => 'look:' + (37 + i)));
  assert.ok(e.slice(37).every(x => x.group === 'kit' && x.data && x.data.style));
  const withNeeds = KIT.SLOTS.reduce((a, sl) => a.concat(sl.presets.filter(p => p.needs).map(p => sl.id + '/' + p.id)), []);
  assert.deepStrictEqual(withNeeds, ['linie/schmetterlinge']);
  assert.strictEqual(KIT.needsOf('linie', 'schmetterlinge'), 'motiv'); assert.strictEqual(KIT.needsOf('linie', 'sigil'), null);
});

test('S7: Hinweis nur ohne Freistell-Maske und nur bei needs', () => {
  assert.match(KIT.needsNotice('motiv', false), /Freistellen/);
  assert.strictEqual(KIT.needsNotice('motiv', true), '');
  assert.strictEqual(KIT.needsNotice(null, false), '');
  assert.strictEqual(KIT.needsNotice(undefined, false), '');
  assert.strictEqual(KIT.NEEDS_LABEL, 'bringt dein Foto mit');
});

test('Bibliothek: Filter "Baukasten" zeigt nur die neuen Looks, Suche nach „baukasten“ ebenso', () => {
  const all = Lib.mergeAll(D.LOOKS.concat(KL), [], { entries: [] });
  assert.strictEqual(all.length, 37 + KL.length);
  assert.deepStrictEqual(Lib.filterEntries(all, { filter: 'kit' }).map(e => e.name), KL.map(L => L.name));
  assert.strictEqual(Lib.filterEntries(all, { filter: 'look' }).length, all.length);
  assert.strictEqual(Lib.filterEntries(all, { query: 'baukasten' }).length, KL.length);
  /* Weiche reicht needs an den Lader */
  let got = null; Lib.applyWith(all.find(e => e.name === 'Tusche-Falter'), { applyLook: (L, i) => { got = [L, i]; } });
  assert.strictEqual(got[0].needs, 'motiv'); assert.strictEqual(got[1], 37 + KL.findIndex(L => L.name === 'Tusche-Falter'));
  got = null; Lib.applyWith(all.find(e => e.name === 'Cyber-Sigil'), { applyLook: (L, i) => { got = [L, i]; } });
  assert.strictEqual(got[0].needs, undefined);
});

test('Farbe ohne Wirkung: Bedingungen rein getestet (engine.js: Palette wirkt nur ueber quant)', () => {
  const ign = st => KIT.colorIgnored({ style: st });
  assert.strictEqual(ign({ mode: 'none' }), true);
  assert.strictEqual(ign({ mode: 'halftone', ht: { mode: 'mono' } }), true);
  assert.strictEqual(ign({ mode: 'halftone', ht: { mode: 'cmyk' } }), true);
  assert.strictEqual(ign({ mode: 'contour' }), true);
  assert.strictEqual(ign({ mode: 'shapes' }), true);
  assert.strictEqual(ign({ mode: 'raster' }), false);
  assert.strictEqual(ign({ mode: 'ed' }), false);
  assert.strictEqual(ign({ mode: 'sep' }), false);
  assert.strictEqual(ign({ mode: 'ascii', ascii: { color: 'fg' } }), true);
  assert.strictEqual(ign({ mode: 'ascii', ascii: { color: 'source' } }), true);
  assert.strictEqual(ign({ mode: 'ascii', ascii: { color: 'palette' } }), false);
  assert.strictEqual(ign({ mode: 'mosaic', mosaic: { quant: false } }), true);
  assert.strictEqual(ign({ mode: 'mosaic', mosaic: { quant: true } }), false);
  assert.strictEqual(KIT.colorIgnored({}), false); assert.strictEqual(KIT.colorIgnored(null), false);
  /* an den Looks: Swiss-Raster (Rasterpunkte) ignoriert, Riso-Collage / Y2K / Neon nutzen die Palette */
  const by = n => KIT.compose(KL.find(L => L.name === n).kit);
  assert.strictEqual(KIT.colorIgnored(by('Swiss-Raster')), true);
  ['Siebdruck-Collage', 'Y2K-Fenster', 'Neon-Schaltkreis'].forEach(n => assert.strictEqual(KIT.colorIgnored(by(n)), false, n));
  /* Anzeige: nur im Fach Farbe */
  assert.strictEqual(KUI.colorNote('farbe', true), 'wirkt bei diesem Bild-Stil nicht');
  assert.strictEqual(KUI.colorNote('farbe', false), '');
  assert.strictEqual(KUI.colorNote('linie', true), '');
});

test('Looks mit Farbe-Belegung nutzen sie nur, wo sie wirkt (kein falsch erkannter Zustand)', () => {
  KL.forEach(L => { if (L.kit.farbe) assert.strictEqual(KIT.colorIgnored(KIT.compose(L.kit)), false, L.name); });
});

test('Stufe 7 E: sechs Wuchs-Looks mit Wuchs-Belegung im Fach Linie, Rundweg und eigener Startwert je Belegung', () => {
  const names = ['Jugendstil-Ranke', 'Gold-Filigran', 'Tusche-Geäst', 'Strömungs-Gravur', 'Neon-Leiterbahnen', 'Chrom-Dornen'];
  assert.deepStrictEqual(KL.slice(7).map(L => L.name), names, 'angehaengt hinter den sieben Looks der Stufe 6');
  KL.slice(7).forEach(L => {
    assert.ok(L.kit.linie && KIT.presets('linie').some(p => p.id === L.kit.linie), L.name + ': Linie-Belegung');
    const s = KIT.compose(L.kit), e = s.fx.find(f => f.id === 'linie');
    assert.ok(e && /^wuchs-/.test(e.p.gen), L.name + ': Wuchs-Erzeuger');
    assert.strictEqual(e.p.prog, 1, L.name + ': voll gewachsen');
    /* Neu wachsen (anderer Startwert, anderes Wachstum) aendert die Erkennung nicht */
    const t = JSON.parse(JSON.stringify(s)); const f = t.fx.find(x => x.id === 'linie'); f.p.seed = (f.p.seed % 99) + 1; f.p.prog = 0.4;
    assert.strictEqual(KIT.read(Object.assign({ fx: [], mod: {} }, t), 'linie'), L.kit.linie, L.name + ': nach Neu wachsen erkannt');
  });
  /* jede Wuchsart hat mindestens eine Belegung */
  const gens = new Set(KIT.presets('linie').map(p => { const e = (p.patch.fx || [])[0]; return e && e.p.gen; }).filter(g => g && /^wuchs-/.test(g)));
  ['ranke', 'dorn', 'filigran', 'ast', 'strom', 'schaltkreis'].forEach(a => assert.ok(gens.has('wuchs-' + a), 'Belegung fuer wuchs-' + a));
});
