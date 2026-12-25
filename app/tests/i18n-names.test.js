'use strict';
/* Stufe 15 B5: weitere Datennamen, die die Oberflaeche anzeigt (Rezepte, Text-Vorlagen, alle Looks samt Stil-Paketen), haben einen englischen Eintrag.
   Aufruf: node --test tests/i18n-names.test.js */
const test = require('node:test');
const assert = require('node:assert');
globalThis.window = globalThis;
const EN = require('../lang/en.js');
const D = require('../data.js').DotData;
['kitlooks', 'stl-linie', 'stl-retro', 'stl-bau', 'stl-plakat', 'stl-dunkel', 'stile'].forEach(f => { try { require('../' + f + '.js'); } catch (e) { /* Modul nicht in Node ladbar: dann zaehlen nur die uebrigen */ } });
const has = s => Object.prototype.hasOwnProperty.call(EN, s);

test('Rezepte und Text-Vorlagen haben englische Namen', () => {
  const miss = [];
  const R = require('../recipes.js').DotRecipes;
  Object.keys(R).forEach(k => { const n = R[k] && R[k].name; if (n && !has(n)) miss.push('Rezept ' + n); });
  const T = require('../texts.js');
  (T.PRESETS || []).forEach(p => { if (p.label && !has(p.label)) miss.push('Text-Vorlage ' + p.label); });
  assert.deepStrictEqual(miss, [], miss.join('\n'));
});

test('alle Looks (Bibliothek, Baukasten, Stil-Pakete) haben englische Namen', () => {
  const miss = [];
  const lists = [['LOOKS', D.LOOKS || []], ['KIT_LOOKS', D.KIT_LOOKS || []]].concat(Object.keys(D.STYLE_PACKS || {}).map(k => ['Paket ' + k, D.STYLE_PACKS[k]]));
  let n = 0;
  lists.forEach(([k, arr]) => arr.forEach(l => { if (l && l.name) { n++; if (!has(l.name)) miss.push(k + ': ' + l.name); } }));
  assert.ok(n > 80, 'es sollten viele Looks gefunden werden, gefunden: ' + n);
  assert.deepStrictEqual(miss, [], miss.join('\n'));
});
