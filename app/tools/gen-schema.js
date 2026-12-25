'use strict';
/* DotLab T16 - Generator fuer schema.js (Parameter-Schema als erste Quelle fuer Bereiche).
   Aufruf: node tools/gen-schema.js          schreibt schema.js
           node tools/gen-schema.js --stdout gibt nur die Zusammenfassung aus (nichts schreiben)
   Quellen: defaults() aus app.js (Klammer-Parser + vm) und slider(par, 'literal.pfad', 'Label', min, max, step)-Aufrufe in app.js.
   Slider mit berechnetem Pfad (Variablen, Template-Strings, 'a' + i) oder berechneten Zahlen werden ausgelassen und gezaehlt. */
const fs = require('fs'), vm = require('vm'), path = require('path');
const root = path.join(__dirname, '..');

/* app.js plus die Regler-Aufrufe der Module, die ihre Karte selbst bauen (Stufe 9 A: makesrc.js, Pfade make.*) */
function readApp() { return fs.readFileSync(path.join(root, 'app.js'), 'utf8') + ['makesrc.js', 'forcesui.js', 'weatherui.js', 'impulseui.js', 'mixui.js'].map(n => { const f = path.join(root, n); return fs.existsSync(f) ? '\n' + fs.readFileSync(f, 'utf8') : ''; }).join(''); }   /* Stufe 10 A: auch forcesui.js, weatherui.js, impulseui.js (Pfade forces.*, weather.*) */

/* Klammer-Parser wie in tests/unit.test.js */
function grab(src, name) {
  const m = new RegExp('^  (function ' + name + '[ (]|const ' + name + ' =)', 'm').exec(src);
  if (!m) throw new Error('Funktion nicht gefunden: ' + name);
  let i = m.index, depth = 0, seen = false, str = null;
  for (; i < src.length; i++) {
    const c = src[i];
    if (str) { if (c === '\\') i++; else if (c === str) str = null; continue; }
    if (c === '"' || c === "'" || c === '`') { str = c; continue; }
    if (c === '{') { depth++; seen = true; }
    else if (c === '}') { depth--; if (seen && depth === 0) break; }
    else if (c === '\n' && !seen && depth === 0 && src[i - 1] === ';') break;
    else if (c === ';' && !seen && depth === 0 && /^  const/.test(src.slice(m.index, m.index + 8))) break;
  }
  return src.slice(m.index, i + 1);
}

function evalDefaults(src) {
  const m = require(path.join(root, 'data.js')); // data.js haengt DotData an this (= module.exports in Node)
  const DD = m.DotData || m;
  const sb = { D: DD };
  vm.runInNewContext(grab(src, 'gradColors') + '\n' + grab(src, 'defaults') + '\nthis.out = defaults();', sb);
  return sb.out;
}

const isPlain = v => v && typeof v === 'object' && !Array.isArray(v);
function typeOf(v) {
  if (typeof v === 'number') return 'num';
  if (typeof v === 'boolean') return 'bool';
  if (typeof v === 'string') return /^#[0-9a-fA-F]{6}$/.test(v) ? 'col' : 'str';
  if (Array.isArray(v)) return 'arr';
  if (v === null) return 'any';
  return 'obj';
}
/* Blaetter von defaults(): Zahlen, Strings, Booleans, null, Arrays und leere Objekte. Nicht-leere Objekte werden durchlaufen. */
function leaves(obj, pre, out) {
  for (const k of Object.keys(obj)) {
    const v = obj[k], p = pre ? pre + '.' + k : k;
    if (isPlain(v) && Object.keys(v).length) leaves(v, p, out);
    else out.push([p, v]);
  }
  return out;
}

/* slider-Aufrufe mit literalem Pfad und literalen Zahlen; das Label darf in tr(...)/t(...) stehen (Stufe 15: die Anzeige uebersetzt, das Schema behaelt den deutschen Text) */
function scanSliders(src) {
  const lit = /slider\(\s*\w+\s*,\s*'([A-Za-z0-9_.#]+)'\s*,\s*(?:(?:I18n\.t|tr|t)\(\s*)?'((?:[^'\\]|\\.)*)'(?:\s*\))?\s*,\s*(-?\d*\.?\d+(?:e-?\d+)?)\s*,\s*(-?\d*\.?\d+(?:e-?\d+)?)\s*,\s*(\d*\.?\d+(?:e-?\d+)?)\s*[,)]/g;
  const out = [];
  let m;
  while ((m = lit.exec(src))) out.push({ path: m[1], label: m[2].replace(/\\(.)/g, '$1'), min: +m[3], max: +m[4], step: +m[5] });
  // alle slider(-Aufrufe zaehlen (ohne Definition), Differenz = ausgelassen
  const all = (src.match(/(?<!function )\bslider\(\s*\w+\s*,/g) || []).length;
  return { lits: out, skipped: all - out.length };
}

function build() {
  const src = readApp();
  const def = evalDefaults(src);
  const lv = leaves(def, '', []);
  const { lits, skipped } = scanSliders(src);
  const conflicts = [];
  const sl = new Map();
  for (const s of lits) {
    const first = sl.get(s.path);
    if (!first) { sl.set(s.path, Object.assign({ conflict: false }, s)); continue; }
    if (first.min !== s.min || first.max !== s.max || first.step !== s.step || first.label !== s.label) {
      if (!first.conflict) { first.conflict = true; conflicts.push({ path: s.path, first: [first.min, first.max, first.step, first.label] , others: [] }); }
      conflicts.find(c => c.path === s.path).others.push([s.min, s.max, s.step, s.label]);
    }
  }
  const schema = {};
  let nSlider = 0, nDerived = 0;
  const putDefault = (p, v) => {
    const t = typeOf(v), group = p.split('.')[0];
    const e = { type: t };
    if (t === 'num' || t === 'bool' || t === 'str' || t === 'col') e.def = v;
    e.group = group;
    return e;
  };
  for (const [p, v] of lv) {
    const e = putDefault(p, v);
    const s = sl.get(p);
    if (s && e.type === 'num') {
      const o = { type: 'num', min: s.min, max: s.max, step: s.step, def: v, label: s.label, group: e.group };
      if (s.conflict) o.conflict = true;
      schema[p] = o; nSlider++;
    } else { schema[p] = e; nDerived++; }
  }
  // Slider-Pfade ohne Default-Blatt (z. B. Pfade, die erst zur Laufzeit existieren)
  const extra = [];
  for (const [p, s] of sl) if (!(p in schema)) {
    const o = { type: 'num', min: s.min, max: s.max, step: s.step, label: s.label, group: p.split('.')[0] };
    if (s.conflict) o.conflict = true;
    schema[p] = o; nSlider++; extra.push(p);
  }
  return { schema, lv, lits, skipped, conflicts, nSlider, nDerived, extra };
}

function render(r) {
  const keys = Object.keys(r.schema).sort((a, b) => {
    const ia = r.lv.findIndex(x => x[0] === a), ib = r.lv.findIndex(x => x[0] === b);
    return (ia < 0 ? 1e9 : ia) - (ib < 0 ? 1e9 : ib) || (a < b ? -1 : 1);
  });
  const lines = keys.map(k => '    ' + JSON.stringify(k) + ': ' + JSON.stringify(r.schema[k]).replace(/,"/g, ', "').replace(/":/g, '": ').replace(/^\{/, '{ ').replace(/\}$/, ' }'));
  return `/* DOT LAB - Parameter-Schema (T16): erste Quelle fuer Bereiche, Standardwerte und Labels.
   GENERIERT von tools/gen-schema.js (aus defaults() und den slider-Aufrufen in app.js) - nicht von Hand aendern,
   sondern den Generator neu laufen lassen. Pruefung: node tools/check-schema.js
   Felder: type (num|bool|str|col|arr|obj|any), min/max/step/label nur bei Slidern, def = Standardwert,
   group = erstes Pfadsegment, conflict = derselbe Pfad hat im Bestand mehrere verschiedene Slider-Bereiche
   (dann nutzt slider() die eigenen Aufruf-Argumente; der Eintrag ist der erste Aufruf).
   i18n-done: Die Labels bleiben Deutsch (Schluessel, in Projekten und Tests); die Anzeige uebersetzt mit t(label), Eintraege in lang/en-g3.js, Test tests/i18n-data.test.js. */
(function (root) {
  'use strict';
  const SCHEMA = {
${lines.join(',\n')}
  };
  const api = { SCHEMA };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DotSchema = api;
})(typeof self !== 'undefined' ? self : this);
`;
}

if (require.main === module) {
  const r = build();
  if (!process.argv.includes('--stdout')) fs.writeFileSync(path.join(root, 'schema.js'), render(r));
  console.log('Blatt-Felder in defaults(): ' + r.lv.length);
  console.log('Schema-Eintraege: ' + Object.keys(r.schema).length + ' (Slider ' + r.nSlider + ', abgeleitet ' + r.nDerived + ', Slider ohne Default-Blatt ' + r.extra.length + ')');
  console.log('literale slider-Aufrufe: ' + r.lits.length + ', ausgelassen (dynamisch): ' + r.skipped);
  console.log('Widersprueche: ' + r.conflicts.length);
  r.conflicts.forEach(c => console.log('  ' + c.path + ' erster ' + JSON.stringify(c.first) + ' / andere ' + JSON.stringify(c.others)));
  if (r.extra.length) console.log('Slider-Pfade ohne Default: ' + r.extra.join(', '));
}
module.exports = { build, render, grab, evalDefaults, leaves, scanSliders, readApp };
