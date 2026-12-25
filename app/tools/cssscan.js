#!/usr/bin/env node
/* cssscan.js - zaehlt feste Farb-, Schatten- und Zeitwerte ausserhalb von :root-Bloecken.
 *
 * Aufruf:  node tools/cssscan.js            -> Zusammenfassung als JSON
 *          node tools/cssscan.js --list     -> zusaetzlich jede Fundstelle (Datei:Zeile)
 *          node tools/cssscan.js a.css b.css -> andere Dateien
 *
 * Was gezaehlt wird (alles ausserhalb von Regeln, deren Selektor nur :root / :root[...] ist,
 * auch innerhalb von @media; Kommentare und url(...)-Inhalte werden ignoriert):
 *   farben   - #hex, rgb()/rgba()/hsl()/hsla(), einfache Farbnamen (white, black, red ...)
 *   schatten - box-shadow/text-shadow-Deklarationen, die ein festes Laengenmass enthalten
 *              (Werte aus Tokens wie "var(--sh-2) var(--ink)" zaehlen nicht)
 *   zeiten   - Zeitangaben (.2s, 350ms) in transition/animation(-duration/-delay), ausser
 *              als var(--t-*) ; "schleifen" = davon Endlos-Animationen (infinite) gesondert
 * Exit-Code 1, wenn farben > 20.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const args = process.argv.slice(2);
const list = args.includes('--list');
const files = args.filter(a => !a.startsWith('--'));
if (!files.length) files.push('style.css', 'lab.css', 'cutout.css', 'kitui.css', 'zonesui.css', 'zonepaint.css', 'stage.css', 'objedit.css', 'objeasy.css', 'flipbook.css', 'library.css', 'status.css', 'colorvar.css', 'calm.css', 'ctl.css', 'ctl2.css', 'make.css', 'forces.css', 'weather.css', 'impulse.css', 'showreel.css', 'plakat.css', 'recover.css', 'looktext.css', 'toolrail.css', 'dock.css');

const NAMES = 'white|black|red|green|blue|yellow|orange|purple|pink|gray|grey|cyan|magenta|silver|gold|navy|teal|maroon|lime|aqua|fuchsia|olive';
const reColor = new RegExp('#[0-9a-fA-F]{3,8}\\b|\\b(?:rgba?|hsla?)\\(|(?<![-\\w])(?:' + NAMES + ')(?![-\\w])', 'g');
const reTime = /(?<![\w.-])(?:\d*\.\d+|\d+)(?:ms|s)\b/g;

function blank(s) { return s.replace(/[^\n]/g, ' '); }
function clean(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, blank)
    .replace(/url\(\s*(?:"[^"]*"|'[^']*'|[^)]*)\)/g, blank);
}

/* zerlegt in Deklarationen {sel, prop, val, line}; verfolgt Selektoren ueber verschachtelte Klammern */
function declarations(src) {
  const out = [];
  const stack = []; // {sel, isRoot}
  let i = 0, line = 1, buf = '', bufLine = 1;
  const rootSel = s => s.split(',').every(p => /^\s*:root(\[[^\]]*\])?\s*$/.test(p));
  const inRoot = () => stack.some(f => f.isRoot);
  while (i < src.length) {
    const c = src[i];
    if (c === '\n') line++;
    if (c === '{') {
      const sel = buf.trim();
      stack.push({ sel, isRoot: /^@/.test(sel) ? false : rootSel(sel), at: /^@/.test(sel), kf: /^@(-\w+-)?keyframes/.test(sel) });
      buf = ''; bufLine = line;
    } else if (c === '}') {
      if (buf.trim()) pushDecl(buf, bufLine);
      stack.pop(); buf = ''; bufLine = line;
    } else if (c === ';') {
      pushDecl(buf, bufLine); buf = ''; bufLine = line;
    } else {
      if (!buf.trim()) bufLine = line;
      buf += c;
    }
    i++;
  }
  function pushDecl(text, ln) {
    const m = /^\s*([-\w]+)\s*:([\s\S]*)$/.exec(text);
    if (!m || !stack.length) return;
    out.push({ prop: m[1], val: m[2].trim(), line: ln, root: inRoot(), kf: stack.some(f => f.kf) });
  }
  return out;
}

const res = { dateien: {}, farben: 0, schatten: 0, zeiten: 0, schleifen: 0 };
const found = [];
for (const f of files) {
  const p = path.isAbsolute(f) ? f : path.join(root, f);
  if (!fs.existsSync(p)) continue;
  const decls = declarations(clean(fs.readFileSync(p, 'utf8')));
  const r = { farben: 0, schatten: 0, zeiten: 0, schleifen: 0 };
  for (const d of decls) {
    if (d.root) continue;
    const colors = d.val.match(reColor) || [];
    if (colors.length && !/^--/.test(d.prop)) { r.farben += colors.length; found.push([f, d.line, 'farbe', d.prop + ': ' + colors.join(' ')]); }
    else if (colors.length) { r.farben += colors.length; found.push([f, d.line, 'farbe', d.prop + ': ' + colors.join(' ')]); }
    if (/^(box|text)-shadow$/.test(d.prop) && /\d(?:px|em|rem)\b/.test(d.val.replace(/var\([^)]*\)/g, ''))) { r.schatten++; found.push([f, d.line, 'schatten', d.val]); }
    if (/^(transition|animation)(-duration|-delay)?$/.test(d.prop) && !d.kf) {
      const val = d.val.replace(/var\([^)]*\)/g, '');
      const t = val.match(reTime) || [];
      if (t.length) {
        if (/infinite/.test(d.val)) { r.schleifen += t.length; found.push([f, d.line, 'schleife', d.val]); }
        else { r.zeiten += t.length; found.push([f, d.line, 'zeit', d.val]); }
      }
    }
  }
  res.dateien[f] = r;
  for (const k of ['farben', 'schatten', 'zeiten', 'schleifen']) res[k] += r[k];
}
res.ziel_farben_max = 20;
res.ok = res.farben <= 20;
console.log(JSON.stringify(res, null, 2));
if (list) for (const [f, l, k, t] of found) console.log(`${f}:${l}  [${k}]  ${t.slice(0, 140)}`);
process.exit(res.ok ? 0 : 1);
