'use strict';
/* Stufe 15 B3: Datennamen (data.js, schema.js) bleiben Deutsch (Schluessel), die Anzeige uebersetzt mit t(name).
   Dieser Test sorgt dafuer, dass jeder sichtbare Name einen englischen Eintrag in lang/en.js (samt Teil-Dateien) hat.
   Aufruf: node --test tests/i18n-data.test.js */
const test = require('node:test');
const assert = require('node:assert');
const D = require('../data.js').DotData;
const SCHEMA = require('../schema.js').SCHEMA;
const EN = require('../lang/en.js');
const I18n = require('../i18n.js');

/* alle sichtbaren Namen, je mit Herkunft */
function visibleNames() {
  const out = new Map();
  const add = (s, where) => { if (typeof s === 'string' && /[A-Za-zÄÖÜäöüß]{2}/.test(s) && !out.has(s)) out.set(s, where); };
  D.PALETTES.forEach(p => add(p[1], 'Palette ' + p[0]));
  D.CHARSETS.forEach(p => add(p[1], 'Zeichensatz ' + p[0]));
  D.GRADIENTS.forEach(p => add(p[1], 'Verlauf ' + p[0]));
  ['GEN_TYPES', 'LENSES', 'FINISHES', 'SURFACES', 'KERNELS', 'ASPECTS'].forEach(k => D[k].forEach(p => add(p[1], k + ' ' + p[0])));
  D.SS_SHAPES.forEach(p => add(p[2], 'SS_SHAPES ' + p[0]));
  D.ALGOS.forEach(g => { add(g[0], 'Algo-Gruppe'); g[1].forEach(p => add(p[1], 'Algo ' + p[0])); });
  D.BLEND_MODES.forEach(p => add(p[1], 'Mischmodus ' + p[0]));
  D.MIX_MODES.forEach(p => add(p[1], 'Misch-Knoten ' + p[0]));
  D.FX.forEach(f => {
    add(f.label, 'Effekt ' + f.id); add(f.cat, 'Effekt-Gruppe ' + f.cat);
    f.params.forEach(p => { add(p.label, 'Regler ' + f.id + '.' + p.k); (p.options || []).forEach(o => add(o[1], 'Option ' + f.id + '.' + p.k + '=' + o[0])); });
  });
  D.LOOKS.forEach(l => add(l.name, 'Look'));
  Object.keys(SCHEMA).forEach(k => { if (SCHEMA[k].label) add(SCHEMA[k].label, 'Schema ' + k); });
  return out;
}

test('jeder sichtbare Datenname hat einen englischen Eintrag', () => {
  const names = visibleNames();
  assert.ok(names.size > 400, 'es sollten viele Namen gefunden werden, gefunden: ' + names.size);
  const miss = [];
  names.forEach((where, name) => { if (!Object.prototype.hasOwnProperty.call(EN, name)) miss.push(name + '   (' + where + ')'); });
  assert.deepStrictEqual(miss, [], 'ohne englischen Eintrag:\n' + miss.join('\n'));
});

test('die Eintraege sind nicht leer, ohne Emoji und keine Umbrueche', () => {
  const names = visibleNames(), bad = [];
  names.forEach((where, name) => {
    const v = EN[name];
    if (typeof v !== 'string' || !v.trim() || /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(v.replace(/[✧✦★☆☀]/g, '')) || /\n/.test(v)) bad.push(name + ' -> ' + JSON.stringify(v));
  });
  assert.deepStrictEqual(bad, []);
});

test('Datennamen bleiben in den Daten deutsch: bei Sprache de liefert t(name) den Namen selbst', () => {
  const de = I18n.create({ nav: 'de-DE', dict: EN });
  visibleNames().forEach((where, name) => assert.strictEqual(de.t(name), name));
  const en = I18n.create({ nav: 'en-US', dict: EN });
  assert.strictEqual(en.t('Tempo'), 'Speed');
  assert.strictEqual(en.t('Negativ multipl.'), 'Screen');
  assert.strictEqual(en.t('Zeitung'), 'Newspaper');
  assert.deepStrictEqual(en.missing, []);
});

test('Schema-Labels sind dieselben deutschen Namen wie in den Reglerdefinitionen (kein uebersetzter Text im Schema)', () => {
  Object.keys(SCHEMA).forEach(k => {
    const l = SCHEMA[k].label;
    if (l) assert.ok(!/^[A-Z][a-z]+ [a-z]+ (the|of|and)\b/.test(l), k + ': ' + l);
  });
  assert.strictEqual(SCHEMA['gen.speed'].label, 'Tempo');
});
