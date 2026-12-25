'use strict';
/* Stufe 11 A: Stil-Pakete (stl-*.js) und stile.js. Aufruf: node --test tests/stile.test.js
   Prueft das Geruest, nicht den Geschmack: Reihenfolge, eindeutige Belegungs-IDs, gueltige Look-Felder. Mit leeren Paketen laufen alle Pruefungen mit 0 Faellen durch. */
const test = require('node:test');
const assert = require('node:assert');
const { DotData: D } = require('../data.js');
const KIT = require('../kit.js');
/* addPresets mitschreiben, BEVOR die Module laden: so sieht der Test jede Belegung, auch wenn eine ID spaeter eine fruehere ueberschreibt */
const before = {}; KIT.SLOTS.forEach(sl => { before[sl.id] = new Set(sl.presets.map(p => p.id)); });
const calls = [], origAdd = KIT.addPresets;
KIT.addPresets = (slot, list) => { list.forEach(p => calls.push({ slot, id: p.id })); return origAdd(slot, list); };
['linie', 'material', 'texts', 'layout', 'glyphs'].forEach(m => require('../' + m + '.js'));
const KL = require('../kitlooks.js');
const ST = require('../stile.js');
const Fam = require('../libfam.js');
const Lib = require('../library.js');
KIT.addPresets = origAdd;

const MOODS = ['düster', 'verspielt', 'technisch', 'organisch', 'laut', 'still'];
const STIL_RE = /^(L([1-9]|[1-5]\d|60)|N([1-9]|[1-3]\d|40))$/;
const packs = ST.packs();

test('Pakete: fuenf in fester Reihenfolge, jedes ein Array in D.STYLE_PACKS', () => {
  assert.deepStrictEqual(ST.ORDER, ['linie', 'retro', 'bau', 'plakat', 'dunkel']);
  assert.deepStrictEqual(packs.map(p => p.name), ST.ORDER);
  packs.forEach(p => { assert.ok(Array.isArray(p.looks), p.name); assert.strictEqual(D.STYLE_PACKS[p.name], p.looks, p.name); });
});

test('stile.js haengt die Pakete der Reihe nach an D.KIT_LOOKS; die 13 alten bleiben vorn, D.LOOKS bleibt unveraendert', () => {
  const tail = [].concat(...packs.map(p => p.looks));
  assert.strictEqual(D.KIT_LOOKS, KL, 'dasselbe Array wie kitlooks.js');
  assert.strictEqual(KL.length - tail.length, 13, 'K01-K13 bleiben vorn');
  assert.deepStrictEqual(KL.slice(13), tail);
  assert.strictEqual(ST.added, tail.length);
  packs.forEach(p => p.looks.forEach(L => assert.strictEqual(L.pack, p.name, L.name)));
  assert.strictEqual(D.LOOKS.length, 37);
  assert.ok(D.LOOKS.every(L => L.s && !L.kit));
  /* Kennungen: K14 ... in Paketreihenfolge */
  const e = Lib.lookEntries(D.LOOKS.concat(KL));
  tail.forEach((L, i) => assert.strictEqual(e[37 + 13 + i].code, 'K' + String(14 + i).padStart(2, '0'), L.name));
});

test('Belegungs-IDs: je Fach ueber alle Module eindeutig, keine ueberschreibt eine vorhandene', () => {
  const seen = new Set();
  calls.forEach(c => {
    const k = c.slot + '/' + c.id;
    assert.ok(!seen.has(k), 'doppelte Belegung ' + k);
    assert.ok(!before[c.slot].has(c.id), 'Belegung ' + k + ' ueberschreibt eine aus kit.js');
    seen.add(k);
  });
  KIT.SLOTS.forEach(sl => assert.strictEqual(new Set(sl.presets.map(p => p.id)).size, sl.presets.length, sl.id + ': IDs im Fach eindeutig'));
});

test('jeder Look der Pakete: Belegungen vorhanden, Felder gueltig, Namen eindeutig', () => {
  assert.deepStrictEqual(Fam.MOODS, MOODS);
  const names = new Set(D.LOOKS.concat(KL.slice(0, 13)).map(L => L.name));
  packs.forEach(p => p.looks.forEach(L => {
    const w = p.name + '/' + L.name;
    assert.ok(typeof L.name === 'string' && L.name.trim(), w + ': Name');
    assert.ok(!names.has(L.name), w + ': Name doppelt (auch gegen D.LOOKS und alle Pakete)'); names.add(L.name);
    assert.ok(L.kit && !L.s, w + ': kit statt s');
    assert.ok(Object.keys(L.kit).length >= 3, w + ': mindestens drei Faecher');
    Object.keys(L.kit).forEach(slot => {
      assert.ok(KIT.ids.includes(slot), w + ': unbekanntes Fach ' + slot);
      assert.strictEqual(typeof L.kit[slot], 'string', w);
      assert.ok(KIT.presets(slot).some(b => b.id === L.kit[slot]), w + ': Belegung fehlt ' + slot + '/' + L.kit[slot]);
    });
    const s = KIT.compose(L.kit);
    assert.ok(s.style && s.style.mode, w + ': Bild-Stil'); assert.doesNotThrow(() => JSON.stringify(s));
    (s.fx || []).forEach(x => assert.ok(D.fxDef(x.id), w + ': Effekt ' + x.id));
    if (L.fam !== undefined) assert.ok(Fam.FAM_IDS.includes(L.fam), w + ': fam ' + L.fam);
    if (L.mood !== undefined) { assert.ok(Array.isArray(L.mood) && L.mood.length, w + ': mood ist eine Liste'); L.mood.forEach(m => assert.ok(MOODS.includes(m), w + ': Stimmung ' + m)); assert.strictEqual(new Set(L.mood).size, L.mood.length, w); }
    if (L.stil !== undefined) { assert.ok(Array.isArray(L.stil) && L.stil.length, w + ': stil ist eine Liste'); L.stil.forEach(x => assert.match(x, STIL_RE, w + ': stil ' + x)); }
    if (L.needs !== undefined) assert.strictEqual(L.needs, 'motiv', w);
  }));
});

const HIDDEN = KL.slice(13).filter(L => L.hidden);
test('Bibliothek: Eintraege der Pakete haben Kennung K14.., Familie, Stil-Nummern und Stimmungen in den Etiketten; gestrichene (hidden) fehlen', () => {
  const all = Lib.mergeAll(D.LOOKS.concat(KL), [], { entries: [] });
  assert.strictEqual(all.length, 37 + KL.length - HIDDEN.length);
  assert.strictEqual(new Set(all.map(e => e.code)).size, all.length);
  KL.slice(13).forEach((L, i) => {
    const e = all.find(x => x.id === 'look:' + (37 + 13 + i));
    if (L.hidden) { assert.strictEqual(e, undefined, L.name + ' ist gestrichen und darf nicht ausgeliefert werden'); return; }
    assert.strictEqual(e.name, L.name); assert.strictEqual(e.group, 'kit');
    assert.strictEqual(e.fam, L.fam || e.fam); assert.ok(Fam.FAM_IDS.includes(e.fam));
    (L.stil || []).forEach(x => { assert.ok(e.tags.includes(x), L.name + ' ' + x); assert.ok(Lib.filterEntries(all, { query: x }).some(r => r.id === e.id), 'Suche ' + x); });
    (L.mood || []).forEach(m => assert.ok(Lib.filterEntries(all, { mood: [m] }).some(r => r.id === e.id), 'Stimmung ' + m));
    assert.ok(Lib.filterEntries(all, { query: e.code.toLowerCase() }).some(r => r.id === e.id));
  });
});

/* Stufe 12 C: Kennungen K14-K48 sind fest (Stand Git a993402, vor dem Streichen). Gestrichene Looks bleiben als Platzhalter (hidden: true) an ihrer Stelle. */
const KENNUNGEN_K14_K48 = ['Schwarzspitze', 'Rohrwerk', 'Dünndorn', 'Schraffurtafel', 'Punktiernadel', 'Linolschnitt', 'Farbholzschnitt', 'Gelehrtenblatt', 'Altnetz', 'Wachtraum', 'Glitzerstaub', 'Blocktafel', 'Wabenglas', 'Säurechrom', 'Drahtberg', 'Zierwellen', 'Chromguss', 'Blockrahmen', 'Rotkeil', 'Fächerglanz', 'Kringelfeld', 'Stahlstrahl', 'Stauchplakat', 'Kopierheft', 'Siebfarben', 'Schwingplakat', 'Strichcode', 'Sprühschablone', 'Zuckerguss', 'Schwarzetikett', 'Rabenschrift', 'Durchleuchtung', 'Kippfarben', 'Schwarzlicht', 'Wärmekreuze'];
test('Kennungen K14-K48: jeder Look an seinem festen Platz (auch gestrichene), Platzhalter nur mit hidden', () => {
  assert.deepStrictEqual(KL.slice(13).map(L => L.name), KENNUNGEN_K14_K48);
  const e = Lib.lookEntries(D.LOOKS.concat(KL));
  KENNUNGEN_K14_K48.forEach((n, i) => { assert.strictEqual(e[37 + 13 + i].name, n); assert.strictEqual(e[37 + 13 + i].code, 'K' + String(14 + i).padStart(2, '0'), n); });
  HIDDEN.forEach(L => { assert.strictEqual(L.hidden, true); assert.ok(KL.slice(13).includes(L)); });
  assert.deepStrictEqual(HIDDEN.map(L => L.name), ['Rohrwerk', 'Punktiernadel', 'Altnetz', 'Wachtraum', 'Zierwellen', 'Blockrahmen', 'Kringelfeld', 'Stahlstrahl', 'Siebfarben', 'Sprühschablone', 'Durchleuchtung', 'Kippfarben'], 'gestrichen in Stufe 12 C, Stufe 13 A (L2, L6, L4) und Stufe 13 B (L7, L8, L9, L11, L12)');
  /* Platzhalter bleibt anwendbar (gespeicherter Zustand, Kit-Kombination): Belegungen vorhanden */
  HIDDEN.forEach(L => assert.doesNotThrow(() => KIT.compose(L.kit), L.name));
});

test('Bibliothek: gestrichener Look fehlt in Liste, Suche und Stimmungsfilter; alle uebrigen Kennungen unveraendert', () => {
  const all = Lib.mergeAll(D.LOOKS.concat(KL), [], { entries: [] });
  const full = Lib.lookEntries(D.LOOKS.concat(KL));
  HIDDEN.forEach(L => {
    assert.ok(!all.some(x => x.name === L.name));
    assert.ok(!Lib.filterEntries(all, { query: L.name.toLowerCase() }).some(x => x.name === L.name));
    (L.mood || []).forEach(m => assert.ok(!Lib.filterEntries(all, { mood: [m] }).some(x => x.name === L.name)));
  });
  all.filter(x => x.group === 'kit').forEach(x => assert.strictEqual(x.code, full.find(f => f.id === x.id).code));
});

test('Zeitreise: jede Epoche zeigt auf einen sichtbaren (nicht gestrichenen) Look der Bibliothek (Stufe 13 L8)', () => {
  const MX = require('../mixer.js');
  const all = Lib.mergeAll(D.LOOKS.concat(KL), [], { entries: [] });
  MX.ERAS.forEach(e => assert.ok(all.some(x => x.code === e.code), 'Epoche ' + e.year + ' ' + e.name + ' (' + e.code + ')'));
});

test('Schwarzetikett (Stufe 13 L13): Etiketten kommen vom Erzeuger "messwerte", keine Geometrie-Ebene mit Fantasiedaten mehr', () => {
  const L = KL.find(x => x.name === 'Schwarzetikett'), c = KIT.compose(L.kit);
  assert.ok(c.fx.some(f => f.id === 'linie' && f.p.gen === 'messwerte'));
  assert.ok(!c.fx.some(f => f.id === 'geo'));
});
