'use strict';
/* Stufe 15 B5: Kernbegriffe sind in allen Woerterbuchdateien einheitlich uebersetzt.
   1) Jeder Glossarbegriff (tools/glossar-en.js), der als Schluessel vorkommt, hat genau die Glossar-Uebersetzung (Ausnahmen: AUSNAHMEN).
   2) Kein Schluessel steht in zwei Dateien (lang/en.js, en-g1..g5) mit abweichender Uebersetzung.
   3) Ein Schluessel mit Kontextzusatz (Muster "Name@Kontext", "Name (Zusatz)", "Name{c}") ist keine Doppelung des Grundschluessels.
   Aufruf: node --test tests/i18n-glossar.test.js */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const EN = require('../lang/en.js');
const G = require('../tools/glossar-en.js').terms;

/* Begriffe, deren Schluessel im Glossar nur eine Hauptbedeutung nennt, im Programm aber (je Stelle) anders heissen duerfen */
const AUSNAHMEN = new Set(['Raster', 'Gitter', 'Halftone', 'Kraft', 'Erzeuger', 'Kette', 'Wellen', 'Verlauf', 'Maske', 'Fach', 'Platz']);

test('Glossarbegriffe stimmen mit dem Woerterbuch ueberein', () => {
  const bad = [];
  Object.keys(G).forEach(k => {
    if (AUSNAHMEN.has(k) || !Object.prototype.hasOwnProperty.call(EN, k)) return;
    const norm = x => x.toLowerCase().replace(/s$/, '');
    if (norm(EN[k]) !== norm(G[k])) bad.push(k + ': Glossar "' + G[k] + '", Woerterbuch "' + EN[k] + '"');
  });
  assert.deepStrictEqual(bad, [], bad.join('\n'));
});

test('kein Schluessel hat in zwei Dateien eine abweichende Uebersetzung', () => {
  const dir = path.join(__dirname, '..', 'lang');
  const map = new Map();
  ['en.js', 'en-g1.js', 'en-g2.js', 'en-g3.js', 'en-g4.js', 'en-g5.js', 'en-g6.js', 'en-g7.js'].forEach(f => {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    const re = /(['"])((?:(?!\1)[^\\\n]|\\.)*)\1\s*:\s*(['"])((?:(?!\3)[^\\\n]|\\.)*)\3/g; let m;
    while ((m = re.exec(src))) {
      const k = m[2].replace(/\\(['"])/g, '$1'), v = m[4].replace(/\\(['"])/g, '$1');
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(f + ' = ' + v);
    }
  });
  const bad = [];
  map.forEach((arr, k) => { const vals = new Set(arr.map(a => a.split(' = ').slice(1).join(' = '))); if (vals.size > 1) bad.push(JSON.stringify(k) + ': ' + arr.join(' | ')); });
  assert.deepStrictEqual(bad, [], bad.join('\n'));
});
