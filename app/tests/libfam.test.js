'use strict';
/* Stufe 8b D: Kennungen, Familien und Bewegungs-Kennzeichen der Stil-Bibliothek. Aufruf: node --test tests/libfam.test.js */
const test = require('node:test');
const assert = require('node:assert');
const { DotData: D } = require('../data.js');
const KIT = require('../kit.js');
['linie', 'material', 'texts', 'layout', 'glyphs'].forEach(m => require('../' + m + '.js'));
require('../kitlooks.js');
const Fam = require('../libfam.js');
const Lib = require('../library.js');

const LOOKS = D.LOOKS.concat(D.KIT_LOOKS);
const RECIPES = [{ name: 'Cybersigilism', cable: 'sigil', nodes: [] }, { name: 'Gewitter', cable: 'bone', nodes: [] }];
const OWN = { v: 1, seq: 7, entries: [{ id: 'own:3', name: 'Mein Stand', kind: 'preset', data: { style: { mode: 'halftone' }, fx: [] } }, { id: 'own:7', name: 'Mein Netz', kind: 'recipe', data: { name: 'Mein Netz', nodes: [] } }] };
const all = () => Lib.mergeAll(LOOKS, RECIPES, OWN);
const byName = n => all().find(e => e.name === n);

test('Kennungen: eindeutig, im Schema L/K/R/E, fest an der Datenreihenfolge', () => {
  const a = all(), codes = a.map(e => e.code);
  assert.strictEqual(new Set(codes).size, a.length, 'Kennungen doppelt');
  assert.ok(codes.every(c => /^[LKRE]\d\d$/.test(c)));
  assert.strictEqual(D.LOOKS.length, 37); assert.ok(D.KIT_LOOKS.length >= 13, 'die 13 Baukasten-Looks der Stufen 6 und 7 bleiben vorn (Stufe 11 haengt hinten an)');
  const FIX = { L01: 'Zeitung', L10: 'Glitch Bote', L37: 'Kaleido-Code', K01: 'Cyber-Sigil', K04: 'Swiss-Raster', K13: 'Chrom-Dornen', R01: 'Cybersigilism', R02: 'Gewitter', E03: 'Mein Stand', E07: 'Mein Netz' };
  Object.keys(FIX).forEach(c => assert.strictEqual(a.find(e => e.code === c).name, FIX[c], c));
});

test('Kennungen sind stabil: unabhaengig von Filter, Suche und der Reihenfolge der Liste', () => {
  const a = all(), rev = Lib.mergeAll(LOOKS, RECIPES, OWN);
  assert.deepStrictEqual(a.map(e => e.code), rev.map(e => e.code));
  const kit = Lib.filterEntries(a, { filter: 'kit' });
  assert.strictEqual(kit.length, D.KIT_LOOKS.length); assert.ok(kit.length >= 13); assert.strictEqual(kit[0].code, 'K01');
  const own = Lib.filterEntries(a, { filter: 'own' }); assert.deepStrictEqual(own.map(e => e.code), ['E03', 'E07']);
  // ein eigener Eintrag behaelt die Kennung nach Speichern/Laden
  const m = new Map(), st = { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); } };
  Lib.saveStore(st, OWN); const back = Lib.loadStore(st);
  assert.deepStrictEqual(Lib.mergeAll([], [], back).map(e => e.code), ['E03', 'E07']);
});

test('Suche nach Kennung findet genau den Eintrag', () => {
  const a = all();
  a.forEach(e => {
    const r = Lib.filterEntries(a, { query: e.code.toLowerCase() });
    assert.deepStrictEqual(r.map(x => x.id), [e.id], 'Suche ' + e.code);
  });
  assert.strictEqual(Lib.filterEntries(a, { query: 'K04' })[0].name, 'Swiss-Raster');
});

test('Jeder Eintrag hat eine bekannte Familie; Zuordnung einzelner Looks', () => {
  const a = all();
  assert.ok(a.every(e => Fam.FAM_IDS.indexOf(e.fam) >= 0));
  const EXP = { Zeitung: 'raster', 'CMYK Poster': 'raster', 'Siebdruck Duo': 'raster', 'Vier Grüntöne': 'pixel', '1-Bit Atkinson': 'pixel', '15-Bit Konsole': 'pixel', 'ASCII Diffusor': 'zeichen', Terminal: 'schirm', 'Videoband Nacht': 'schirm',
    'Glitch Bote': 'glitch', Aquarell: 'malerei', Tusche: 'malerei', 'Höhenlinien': 'linie', 'Cyber-Sigil': 'linie', 'Siebdruck-Collage': 'raster', Feuer: 'licht', Cybersigilism: 'netz', 'Mein Netz': 'netz', 'Mein Stand': 'raster' };
  Object.keys(EXP).forEach(n => assert.strictEqual(byName(n).fam, EXP[n], n));
  assert.strictEqual(new Set(a.map(e => e.fam)).size >= 7, true, 'mindestens sieben Familien belegt');
});

test('Familienfilter filtert korrekt und verknuepft sich mit Art und Suche', () => {
  const a = all();
  Fam.FAM_IDS.forEach(f => assert.ok(Lib.filterEntries(a, { family: f }).every(e => e.fam === f)));
  const total = Fam.FAM_IDS.reduce((n, f) => n + Lib.filterEntries(a, { family: f }).length, 0);
  assert.strictEqual(total, a.length, 'jede Kachel in genau einer Familie');
  assert.ok(Lib.filterEntries(a, { family: 'netz' }).every(e => e.kind === 'recipe'));
  assert.deepStrictEqual(Lib.filterEntries(a, { family: 'glitch', filter: 'look' }).map(e => e.name), ['Glitch Bote']);
  assert.deepStrictEqual(Lib.filterEntries(a, { family: 'raster', query: 'zeitung' }).map(e => e.name), ['Zeitung']);
  assert.ok(Lib.filterEntries(a, { query: 'bildschirm' }).every(e => e.fam === 'schirm'), 'Suche findet auch den Familiennamen');
});

test('Bewegung: bekannte bewegte und ruhige Looks', () => {
  ['Matrix', 'Glitch Bote', 'Videoband Nacht', 'Feuer', 'Aurora Fluid', 'Konstellation', 'Pixel-Gedächtnis'].forEach(n => assert.strictEqual(byName(n).moving, true, n));
  ['Zeitung', 'CMYK Poster', 'Vier Grüntöne', '1-Bit Atkinson', 'Tusche', 'Swiss-Raster', 'Cybersigilism'].forEach(n => assert.strictEqual(byName(n).moving, false, n));
  assert.strictEqual(Fam.isMoving({ kind: 'look', data: { fx: [{ id: 'scan', on: true, p: { speed: 0 } }] } }), false);
  assert.strictEqual(Fam.isMoving({ kind: 'look', data: { fx: [{ id: 'scan', on: true, p: { speed: 1 } }] } }), true);
  assert.strictEqual(Fam.isMoving({ kind: 'look', data: { fx: [{ id: 'wave', on: false, p: {} }] } }), false);
  assert.strictEqual(Fam.isMoving({ kind: 'look', data: { keys: { 'style.px': [] }, fx: [] } }), true);
});

test('Stufe 13 (B6): Familie nur als Text, keine Familienfarben in library.css; jede Familie hat Namen und Kurznamen', () => {
  const css = require('fs').readFileSync(require('path').join(__dirname, '..', 'library.css'), 'utf8');
  assert.ok(!/--fam-/.test(css) && !/data-fam/.test(css), 'keine Familienfarben mehr');
  Fam.FAM_IDS.forEach(f => { assert.ok(Fam.famLabel(f), f + ' Name'); assert.ok(Fam.famShort(f), f + ' Kurzname'); });
});

test('Stufe 11: Familien plakat und glanz hinten, Stimmungen, Look-Felder fam, stil und mood', () => {
  assert.deepStrictEqual(Fam.FAM_IDS.slice(0, 9), ['raster', 'pixel', 'schirm', 'zeichen', 'malerei', 'linie', 'glitch', 'licht', 'netz'], 'bestehende Reihenfolge unveraendert');
  assert.deepStrictEqual(Fam.FAM_IDS.slice(9), ['plakat', 'glanz']);
  assert.strictEqual(Fam.famLabel('plakat'), 'Plakat · Layout'); assert.strictEqual(Fam.famShort('glanz'), 'Glanz');
  assert.deepStrictEqual(Fam.MOODS, ['düster', 'verspielt', 'technisch', 'organisch', 'laut', 'still']);
  Fam.MOODS.forEach(m => assert.ok(Fam.MOOD_LABEL[m]));
  /* fam ueberschreibt, ein unbekannter Wert wird ignoriert; geraten wird plakat/glanz nie */
  assert.strictEqual(Fam.familyOf({ kind: 'look', data: { style: { mode: 'ascii' } }, fam: 'plakat' }), 'plakat');
  assert.strictEqual(Fam.familyOf({ kind: 'look', data: { style: { mode: 'ascii' } }, fam: 'unsinn' }), 'zeichen');
  all().forEach(e => assert.ok(e.fam !== 'plakat' && e.fam !== 'glanz', e.name));
  const LS = [
    { name: 'T-A', kit: { bild: 'zeitung', aufbau: 'raster', schrift: 'system-etikett' }, fam: 'plakat', stil: ['L9', 'l13'], mood: ['laut', 'düster'] },
    { name: 'T-B', kit: { bild: 'zeitung', aufbau: 'raster', schrift: 'system-etikett' }, stil: ['L1', 'X5', 'L61', 'N40'], mood: ['still', 'quatsch'] },
    { name: 'T-C', kit: { bild: 'zeitung', aufbau: 'raster', schrift: 'system-etikett' } }
  ];
  const a = Lib.lookEntries(D.LOOKS.concat(D.KIT_LOOKS, LS)), t3 = a.slice(-3), q = o => Lib.filterEntries(a, o).map(e => e.name);
  assert.deepStrictEqual(t3.map(e => e.fam), ['plakat', t3[1].fam, t3[2].fam]); assert.ok(t3[1].fam !== 'plakat');
  assert.deepStrictEqual(t3[0].stil, ['L9', 'L13']); assert.deepStrictEqual(t3[1].stil, ['L1', 'N40'], 'ungueltige Nummern fallen weg');
  assert.deepStrictEqual(t3[1].mood, ['still'], 'unbekannte Stimmung faellt weg'); assert.strictEqual(t3[2].mood, undefined);
  assert.ok(t3[0].tags.includes('L9') && t3[0].tags.includes('laut'), 'in den Etiketten');
  /* Suche nach Stil-Nummer: genau die Nummer, nicht L10-L19 und nicht die Kennung L09 */
  assert.deepStrictEqual(q({ query: 'L9' }), ['T-A']); assert.deepStrictEqual(q({ query: 'l13' }), ['Videoband Nacht', 'T-A'], 'zweistellig (L10-L37) trifft auch die gleichlautende Kennung des alten Looks');
  assert.deepStrictEqual(q({ query: 'L1' }), ['T-B']); assert.deepStrictEqual(q({ query: 'n40' }), ['T-B']);
  assert.deepStrictEqual(q({ query: 'L09' }).map(n => Lib.filterEntries(a, { query: 'L09' }).length), [1], 'L09 bleibt die Kennung des neunten Looks');
  assert.deepStrictEqual(q({ query: 'plakat' }), ['T-A']);
  /* Stimmung: Suchwort und Filter (ODER; ohne mood faellt heraus) */
  assert.deepStrictEqual(q({ query: 'duester' }), ['T-A']);
  assert.deepStrictEqual(q({ mood: ['still'] }), ['T-B']); assert.deepStrictEqual(q({ mood: ['still', 'laut'] }), ['T-A', 'T-B']);
  assert.deepStrictEqual(q({ mood: [] }).length, a.length);
  assert.deepStrictEqual(q({ mood: ['verspielt'] }), []);
  assert.deepStrictEqual(q({ mood: ['laut'], family: 'plakat' }), ['T-A']);
});
