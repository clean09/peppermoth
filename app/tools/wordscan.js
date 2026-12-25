'use strict';
/* DotLab Phase 2 D13 - Sprachpruefung der UI-Texte.
   Aufruf: node tools/wordscan.js          Treffer listen, Exit-Code 1 bei Treffern
           node tools/wordscan.js --words  alle Woerter der UI-Texte mit Haeufigkeit (zum Pruefen der Wortliste)
   Liest: alle String-Literale der UI-Dateien, die wie Anzeigetext aussehen (Grossbuchstabe am Anfang,
   Leerzeichen oder Nicht-ASCII-Buchstaben; reine IDs wie 'bayer8' oder 'style.px' zaehlen nicht),
   dazu Textknoten und title/aria-label/placeholder/alt in index.html.
   Meldet (1) englische Woerter ausserhalb der erlaubten Liste, (2) Glossar-Verstoesse (verbotene Varianten). */
const fs = require('fs'), path = require('path');
const G = require('./glossar.js');
const root = path.join(__dirname, '..');
const JS_FILES = ['icons.js', 'toolrail.js', 'dock.js', 'viewmip.js', 'easy.js', 'kit.js', 'kitui.js', 'linegen.js', 'wellen.js', 'glyphs.js', 'linie.js', 'material.js', 'texts.js', 'layout.js', 'kitlooks.js', 'stl-linie.js', 'stl-retro.js', 'stl-bau.js', 'stl-plakat.js', 'stl-dunkel.js', 'stile.js', 'showreel.js', 'plakat.js', 'ornzone.js', 'fxpre.js', 'wear.js', 'mixer.js', 'mixui.js', 'fxstart.js', 'recover.js', 'looktext.js', 'stylethumb.js', 'addprev.js', 'emptyviz.js', 'brand.js', 'hints.js', 'help.js', 'calm.js', 'ctlstrip.js', 'ctlxy.js', 'ctlhist.js', 'ctlbind.js', 'ctlhandles.js', 'ctltext.js', 'ctlmix.js', 'mixn.js', 'uiscale.js', 'undostrip.js', 'reset.js', 'autotone.js', 'libfam.js', 'library.js', 'app.js', 'customdot.js', 'reactive.js', 'depth.js','lab.js', 'data.js', 'cutout.js', 'cutedit.js','media.js', 'recipes.js', 'graph.js', 'zones.js', 'zonesui.js', 'zonepaint.js', 'stage.js', 'masks.js', 'objedit.js', 'objeasy.js', 'objdeco.js', 'objmatch.js', 'flipbook.js', 'status.js', 'colorvar.js', 'uiaccent.js', 'makers.js', 'makeflora.js', 'makepat.js', 'makesrc.js', 'makehand.js', 'makescene.js', 'makescene16.js', 'makestreet.js', 'makeeye.js', 'maketree.js', 'makecity.js','makeattr.js', 'makeattrgl.js', 'forces.js', 'makereact.js', 'contourflow.js', 'forcesui.js', 'weatherui.js', 'impulseui.js'];

/* ---------- Tokenizer: String-Literale mit Zeilennummer, Kommentare und Regex ueberspringen ---------- */
function strings(src) {
  const out = []; let i = 0, line = 1, last = '';
  const n = src.length;
  while (i < n) {
    const c = src[i];
    if (c === '\n') { line++; i++; continue; }
    if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); const seg = src.slice(i, e < 0 ? n : e + 2); line += (seg.match(/\n/g) || []).length; i = e < 0 ? n : e + 2; continue; }
    if (c === '"' || c === "'") {
      const start = line; let j = i + 1, v = '';
      while (j < n && src[j] !== c && src[j] !== '\n') { if (src[j] === '\\') { v += src[j + 1]; j += 2; } else v += src[j++]; }
      out.push({ text: v, line: start }); i = j + 1; last = 'x'; continue;
    }
    if (c === '`') {
      const start = line; let j = i + 1, v = '', depth = 0;
      while (j < n) {
        if (src[j] === '\\') { v += src[j + 1]; j += 2; continue; }
        if (depth === 0 && src[j] === '`') break;
        if (src[j] === '$' && src[j + 1] === '{') { depth++; v += ' '; j += 2; continue; }
        if (depth > 0) { if (src[j] === '{') depth++; else if (src[j] === '}') depth--; if (src[j] === '\n') line++; j++; continue; }
        if (src[j] === '\n') line++;
        v += src[j++];
      }
      out.push({ text: v, line: start }); i = j + 1; last = 'x'; continue;
    }
    if (c === '/') {
      /* Regex-Literal, wenn davor kein Wert steht */
      if (!last || /[(,=:[!&|?{};+\-*%<>~^]/.test(last) || last === 'r') {
        let j = i + 1, cls = false;
        while (j < n && src[j] !== '\n') { if (src[j] === '\\') j++; else if (src[j] === '[') cls = true; else if (src[j] === ']') cls = false; else if (src[j] === '/' && !cls) break; j++; }
        i = j + 1; while (/[a-z]/.test(src[i] || '')) i++; last = 'x'; continue;
      }
    }
    if (/\s/.test(c)) { i++; continue; }
    if (/[A-Za-z0-9_$]/.test(c)) {
      let j = i; while (j < n && /[A-Za-z0-9_$]/.test(src[j])) j++;
      const w = src.slice(i, j); last = /^(return|typeof|case|of|in|else|do|void|delete|throw|new)$/.test(w) ? 'r' : 'x'; i = j; continue;
    }
    last = (c === ')' || c === ']' || c === '}') ? 'x' : c; i++;
  }
  return out;
}

/* Anzeigetext? IDs, Pfade, CSS, Farben, Formate nicht. */
function isUiText(s) {
  if (/^(Enter|Escape|Backspace|Delete|Tab|Shift|Control|Alt|Meta|Space|Arrow(Up|Down|Left|Right)|Home|End|PageUp|PageDown|F\d+)$/.test(s)) return false; // KeyboardEvent.key
  if (/(sans-serif|serif|monospace|\d+px)/.test(s) && /\d|,/.test(s)) return false; // CSS-Schriftangaben
  if (/^(SELECT|INPUT|BUTTON|TEXTAREA|NONE)$/.test(s) || /^[A-Z0-9]+_[A-Z0-9_]+$/.test(s)) return false; // Tag-/Token-Namen
  if (/=["']/.test(s) || /[\[\]]|data-|aria-/.test(s)) return false; // HTML-/Selektor-Fragmente
  if (/^[a-z][\w.-]*$/.test(s)) return false; // camelCase-Ids und Pfade
  if (/^[a-z-]+( [a-z-]+){1,2}$/.test(s) || /^var /.test(s)) return false; // CSS-Klassenlisten, Code
  if (/^[.#]?[a-z][\w-]*( [.#]?[a-z][\w-]*)*$/.test(s) && /[.#]| button| row/.test(s)) return false; // Selektoren
  if (!/[A-Za-zÄÖÜäöüßéè]/.test(s)) return false;
  if (/^#[0-9a-f]{3,8}$/i.test(s)) return false;
  if (/^[a-z0-9_.:#\/\-\[\]=*>+ ,%()@!]+$/.test(s) && !/^[a-z]+ [a-z]+ [a-z ]*$/.test(s)) return false; // klein geschriebene Ids/CSS
  if (/^\s*(\d+(\.\d+)?(px|em|rem|%|s|ms|deg)?\s*)+$/.test(s)) return false;
  if (/^(rgba?|hsla?|linear-gradient|radial-gradient|translate|scale|rotate|M\d|[MLCZ]\s?[\d.-])/.test(s)) return false;
  if (/^(image|video|audio|text|application)\/[\w.+-]+$/.test(s)) return false;
  if (/[{};]/.test(s) && /[=;]/.test(s)) return false; // Code/CSS-Fragmente
  if (/^\s*[<.#:]/.test(s) && /[{<>]/.test(s)) return false; // Markup/Selektoren (Markup separat unten)
  return true;
}

/* Markup-Strings (innerHTML in app.js) auf Textknoten und Attribute reduzieren */
function markupTexts(s) {
  const out = [];
  if (!/<\/?[a-z]/i.test(s)) return null;
  for (const m of s.matchAll(/(?:title|aria-label|placeholder|alt)="([^"]*)"/g)) out.push(m[1]);
  const body = s.replace(/<[^>]*(>|$)/g, '\u0001').split('\u0001');
  for (const t of body) { const x = t.replace(/&[a-z]+;/g, ' ').trim(); if (x) out.push(x); }
  return out;
}

const ALLOWED = new Set(G.allowedEnglish.map(w => w.toLowerCase()));
const EN = new Set(G.englishWords.map(w => w.toLowerCase()));

function words(text) {
  return (text.match(/[A-Za-zÄÖÜäöüßéè][A-Za-zÄÖÜäöüßéè'-]*/g) || []).flatMap(w => w.split('-'));
}

const hits = [], allWords = new Map();
function check(file, line, raw) {
  const text = raw.replace(/&shy;|­/g, '');
  for (const w0 of words(text)) {
    const w = w0.toLowerCase();
    allWords.set(w, (allWords.get(w) || 0) + 1);
    if (EN.has(w) && !ALLOWED.has(w)) hits.push({ file, line, kind: 'englisch', word: w0, text });
  }
  for (const f of G.forbidden) {
    for (const m of text.matchAll(new RegExp(f.pattern, 'gu'))) {
      if (f.ok && new RegExp(f.ok, 'u').test(m[0])) continue;
      if (f.bareOk && text.trim() === f.bareOk) continue; // ganzer Text ist nur die technische Kennung
      hits.push({ file, line, kind: 'glossar', word: m[0] + ' (' + f.name + ')', text });
    }
  }
}

for (const f of JS_FILES) {
  const src = fs.readFileSync(path.join(root, f), 'utf8');
  for (const s of strings(src)) {
    const m = markupTexts(s.text);
    if (m) { for (const t of m) if (isUiText(t) || /[A-Za-zÄÖÜäöüßéè]{3}/.test(t)) check(f, s.line, t); continue; }
    if (isUiText(s.text)) check(f, s.line, s.text);
  }
}

/* index.html: Textknoten (ohne script/style) und Attribute */
{
  const f = 'index.html', src = fs.readFileSync(path.join(root, f), 'utf8');
  const lineOf = pos => src.slice(0, pos).split('\n').length;
  const clean = src.replace(/<!--[\s\S]*?-->/g, m => m.replace(/[^\n]/g, ' ')).replace(/<(script|style)[\s\S]*?<\/\1>/g, m => m.replace(/[^\n]/g, ' '));
  for (const m of clean.matchAll(/(?:title|aria-label|placeholder|alt)="([^"]*)"/g)) check(f, lineOf(m.index), m[1]);
  for (const m of clean.matchAll(/>([^<>]+)</g)) { const t = m[1].replace(/&[a-z]+;/g, ' ').trim(); if (/[A-Za-zÄÖÜäöüßéè]/.test(t)) check(f, lineOf(m.index + 1 + m[1].search(/\S|$/)), t); }
}

if (process.argv.includes('--words')) {
  console.log([...allWords].sort((a, b) => a[0].localeCompare(b[0])).map(([w, c]) => w + ' ' + c).join('\n'));
  process.exit(0);
}
const seen = new Set();
const uniq = hits.filter(h => { const k = h.file + ':' + h.line + ':' + h.kind + ':' + h.word; if (seen.has(k)) return false; seen.add(k); return true; });
for (const h of uniq) console.log(h.file + ':' + h.line + '  [' + h.kind + '] ' + h.word + '  <- ' + h.text.slice(0, 80));
console.log('wordscan: ' + uniq.length + ' Treffer');
process.exit(uniq.length ? 1 : 0);
