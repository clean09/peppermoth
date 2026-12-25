'use strict';
/* DotLab T16 - Pruefung des Parameter-Schemas. Aufruf: node tools/check-schema.js  (Exit-Code != 0 bei Fehler)
   1) Jedes Blatt-Feld aus defaults() hat einen Eintrag in schema.js (passender Typ).
   2) Jeder literale slider-Pfad in app.js hat einen num-Eintrag mit gleichem min/max/step (bei Widerspruechen: erster Aufruf, Flag conflict). */
const path = require('path');
const G = require('./gen-schema.js');
const { SCHEMA } = require(path.join(__dirname, '..', 'schema.js'));

const src = G.readApp();
const lv = G.leaves(G.evalDefaults(src), '', []);
const errs = [];
const typeOf = v => (typeof v === 'number' ? 'num' : typeof v === 'boolean' ? 'bool' : typeof v === 'string' ? (/^#[0-9a-fA-F]{6}$/.test(v) ? 'col' : 'str') : Array.isArray(v) ? 'arr' : v === null ? 'any' : 'obj');

let missing = 0;
for (const [p, v] of lv) {
  const e = SCHEMA[p];
  if (!e) { missing++; errs.push('Feld ohne Schema-Eintrag: ' + p); continue; }
  if (e.type !== typeOf(v)) errs.push('Typ passt nicht: ' + p + ' Schema ' + e.type + ' / defaults() ' + typeOf(v));
  if ('def' in e && e.def !== v) errs.push('Standardwert weicht ab: ' + p + ' Schema ' + e.def + ' / defaults() ' + v);
}
const { lits } = G.scanSliders(src);
const first = new Map();
for (const s of lits) {
  if (!first.has(s.path)) first.set(s.path, s);
  const e = SCHEMA[s.path];
  if (!e) { errs.push('Slider-Pfad ohne Eintrag: ' + s.path); continue; }
  if (e.type !== 'num') { errs.push('Slider-Pfad kein num: ' + s.path); continue; }
  const f = first.get(s.path);
  if (e.min !== f.min || e.max !== f.max || e.step !== f.step) errs.push('Bereich weicht ab: ' + s.path + ' Schema ' + [e.min, e.max, e.step] + ' / Aufruf ' + [f.min, f.max, f.step]);
  if (f !== s && (f.min !== s.min || f.max !== s.max || f.step !== s.step || f.label !== s.label) && !e.conflict) errs.push('Widerspruch ohne conflict-Flag: ' + s.path);
}
console.log('Blatt-Felder in defaults(): ' + lv.length + ', ohne Schema-Eintrag: ' + missing);
console.log('literale slider-Pfade: ' + first.size + ', Schema-Eintraege gesamt: ' + Object.keys(SCHEMA).length);
if (errs.length) { errs.forEach(e => console.log('FEHLER ' + e)); process.exit(1); }
console.log('check-schema: ok');
