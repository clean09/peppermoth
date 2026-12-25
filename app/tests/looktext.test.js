'use strict';
/* Stufe 13 A (L1): Textabfrage fuer Looks mit Schrift (reine Teile). Aufruf: node --test tests/looktext.test.js */
const test = require('node:test');
const assert = require('node:assert');
const LT = require('../looktext.js');
const { DotData: D } = require('../data.js');
const KIT = require('../kit.js');
['linie', 'material', 'texts', 'layout', 'glyphs'].forEach(m => require('../' + m + '.js'));
['kitlooks', 'stl-linie', 'stl-retro', 'stl-bau', 'stl-plakat', 'stl-dunkel', 'stile'].forEach(m => require('../' + m + '.js'));
const Lib = require('../library.js');

test('nameToText: Dateiname ohne Pfad und Endung, Platzhalter leer', () => {
  assert.strictEqual(LT.nameToText('Urlaub 2026.JPG'), 'Urlaub 2026');
  assert.strictEqual(LT.nameToText('C:\\x\\foto.final.png'), 'foto.final');
  assert.strictEqual(LT.nameToText('demo'), ''); assert.strictEqual(LT.nameToText(''), ''); assert.strictEqual(LT.nameToText(null), '');
});

test('needs / withText: Kopie, Original bleibt', () => {
  const s = { text: { on: true, text: '' }, adj: {} };
  assert.ok(LT.needs(s)); assert.ok(!LT.needs({ text: { on: false } })); assert.ok(!LT.needs({}));
  const c = LT.withText(s, 'Hallo  '); assert.strictEqual(c.text.text, 'Hallo'); assert.strictEqual(s.text.text, '');
  assert.strictEqual(LT.withText(s, '').text.text, '');
});

test('kein Look und keine Schrift-Belegung traegt Produktnamen oder Versionsnummer', () => {
  const bad = /DOT LAB|DotLab|Dot Lab|SYS \/\/|\d\.\d\.\d/i;
  const all = Lib.lookEntries(D.LOOKS.concat(D.KIT_LOOKS || []));
  assert.ok(all.length > 40);
  all.forEach(e => assert.ok(!bad.test(JSON.stringify(e.data && e.data.text || {})), e.name));
  KIT.SLOTS.filter(s => s.id === 'schrift').forEach(sl => sl.presets.forEach(p => assert.ok(!bad.test(JSON.stringify(p.patch)), p.id)));
});
