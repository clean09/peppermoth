'use strict';
/* DotLab Stufe 13 (U18) - Pruefung auf Emoji und Schriftzeichen als UI-Symbole.
   Aufruf: node tools/emojiscan.js                 Arbeitsstand pruefen, Exit-Code 1 bei Treffern ausserhalb der Ausnahmen
           node tools/emojiscan.js --rev HEAD      Dateien ueber "git show HEAD:<pfad>" lesen (Vorher-Wert)
           node tools/emojiscan.js --lines         zusaetzlich jede Fundstelle mit Zeile und Zeichen listen
           node tools/emojiscan.js --all           auch Kommentare pruefen (Standard: nur Code und Zeichenketten)
           node tools/emojiscan.js --only a.js,b.css   nur diese Dateien
   Gescannt: alle *.js, *.html, *.css im Projektwurzelordner und in tools/ (keine Unterordner wie vermarktung/,
   tests/, _test/, web/, desktop/, ios/).
   Kategorien: (a) emoji    echte Emoji (Emoji_Presentation, U+1F000 und hoeher, Variantenwahl U+FE0F,
                            Extended_Pictographic ausserhalb der Symbolbereiche)
               (b) symbol   Schriftzeichen als UI-Symbole: Pfeile U+2190-21FF, Mathe-Operatoren U+2200-22FF (ausser Minus/Vergleich), Technisches U+2300-23FF,
                            Formen/Symbole/Dingbats U+25A0-27FF, Pfeile-Ergaenzung U+2900-297F, U+2B00-2BFF
   Ausnahmen (nur Bildinhalt, nie UI-Text): Liste EXCEPTIONS unten mit Datei, Bezeichner und Begruendung. */
const fs = require('fs'), path = require('path'), cp = require('child_process');
const root = path.join(__dirname, '..');

/* Zeichen, die nachweislich Bildinhalt sind (Zeichensaetze zum Rendern von Glyphen/ASCII-Art, Ornamente im Bild).
   Eintrag: file, ident (Teilstring der Zeile, in der das Zeichen steht), why. Greift nur fuer Zeilen mit diesem Bezeichner. */
const EXCEPTIONS = [
  { file: 'glyphs.js', ident: 'CHARSET', why: 'Zeichensatz fuer das Glyphen-Rendern (Bildinhalt)' },
  { file: 'makepat.js', ident: 'ORN', why: 'Ornament-Zeichen im Bild' },
  { file: 'ornzone.js', ident: 'ORN', why: 'Ornament-Zeichen im Bild' },
  { file: 'data.js', ident: "'mono'],", why: 'Zeichensaetze D.CHARSETS fuer das ASCII-Rendern (Bildinhalt: diese Zeichen werden ins Bild gezeichnet, nie als UI-Text angezeigt)' },
  { file: 'data.js', ident: "'serif'],", why: 'Zeichensaetze D.CHARSETS (Serif) fuer das ASCII-Rendern (Bildinhalt)' },
  { file: 'dither-core.js', ident: "['geo', 'Geometrisch'", why: 'ASCII-Zeichensatz zum Rendern (Bildinhalt)' },
  { file: 'dither-core.js', ident: "['dots', 'Punkte'", why: 'ASCII-Zeichensatz zum Rendern (Bildinhalt)' },
  { file: 'dither-core.js', ident: "['lines', 'Linien'", why: 'ASCII-Zeichensatz zum Rendern (Bildinhalt)' },
];

const RE_EMOJI = /\p{Emoji_Presentation}|[\u{1F000}-\u{1FFFF}]|\uFE0F|\u200D/u;
const RE_PICTO = /\p{Extended_Pictographic}/u;
/* erlaubte Satzzeichen-Mathematik (Minus, Naehe, Vergleich, unendlich): keine UI-Symbole */
const MATH_OK = new Set([0x2212, 0x2248, 0x2260, 0x2264, 0x2265, 0x221E, 0x2205]);
const inSymbol = cp_ => (cp_ >= 0x2190 && cp_ <= 0x21FF) || (cp_ >= 0x2200 && cp_ <= 0x22FF && !MATH_OK.has(cp_)) || (cp_ >= 0x2300 && cp_ <= 0x23FF) || (cp_ >= 0x25A0 && cp_ <= 0x27FF)
  || (cp_ >= 0x2900 && cp_ <= 0x297F) || (cp_ >= 0x2B00 && cp_ <= 0x2BFF);

/* Kommentare entfernen (Zeilenzahl bleibt erhalten). Zeichenketten bleiben stehen. */
function stripComments(src, ext) {
  let out = '', i = 0; const n = src.length;
  const blank = s => s.replace(/[^\n]/g, ' ');
  if (ext === '.html') {
    /* HTML-Kommentare, Skript-/Stilbloecke zeichenweise wie JS/CSS behandeln waere aufwendig: nur <!-- --> und /* *\/ in Bloecken */
    return src.replace(/<!--[\s\S]*?-->/g, blank).replace(/\/\*[\s\S]*?\*\//g, blank).replace(/(^|[^:"'\\])\/\/[^\n]*/g, (m, p) => p + blank(m.slice(p.length)));
  }
  if (ext === '.css') return src.replace(/\/\*[\s\S]*?\*\//g, blank);
  while (i < n) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') { out += ' '; i++; } continue; }
    if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); const seg = src.slice(i, e < 0 ? n : e + 2); out += blank(seg); i += seg.length; continue; }
    if (c === '"' || c === "'") { let j = i + 1; while (j < n && src[j] !== c && src[j] !== '\n') { if (src[j] === '\\') j++; j++; } out += src.slice(i, j + 1); i = j + 1; continue; }
    if (c === '`') { let j = i + 1; while (j < n && src[j] !== '`') { if (src[j] === '\\') j++; j++; } out += src.slice(i, j + 1); i = j + 1; continue; }
    if (c === '/') { /* Regex-Literal: nach ( , = : [ ! & | ? { } ; oder Zeilenanfang */
      let k = out.length - 1; while (k >= 0 && (out[k] === ' ' || out[k] === '\t')) k--;
      if (k < 0 || '(,=:[!&|?{};\n'.includes(out[k])) { let j = i + 1, cls = false; while (j < n && src[j] !== '\n') { if (src[j] === '\\') j++; else if (src[j] === '[') cls = true; else if (src[j] === ']') cls = false; else if (src[j] === '/' && !cls) break; j++; } out += src.slice(i, j + 1); i = j + 1; continue; }
    }
    out += c; i++;
  }
  return out;
}

function listFiles(rev) {
  const res = [];
  const take = (dir, names) => names.forEach(n => { if (/\.(js|html|css)$/.test(n)) res.push(dir ? dir + '/' + n : n); });
  if (rev) {
    const ls = d => cp.execFileSync('git', ['ls-tree', '--name-only', '-r', rev, '--', d || '.'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n').filter(Boolean);
    ls('').filter(p => !p.includes('/')).forEach(p => take('', [p]));
    ls('tools').filter(p => /^tools\/[^/]+$/.test(p)).forEach(p => take('tools', [p.slice(6)]));
  } else {
    take('', fs.readdirSync(root).filter(n => fs.statSync(path.join(root, n)).isFile()));
    take('tools', fs.readdirSync(path.join(root, 'tools')).filter(n => fs.statSync(path.join(root, 'tools', n)).isFile()));
  }
  return res.filter(f => f !== 'tools/emojiscan.js').sort();   /* das Pruefwerkzeug selbst nennt die Bereiche */
}
function readFile(rel, rev) {
  if (rev) return cp.execFileSync('git', ['show', rev + ':' + rel], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 });
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

function scan(src, rel, opts) {
  const ext = path.extname(rel);
  let text = opts.all ? src : stripComments(src, ext);
  /* Schreibweisen mit Escape (u2715, u{1F512}, CSS-Escape) wie echte Zeichen behandeln; Zeilenzahl bleibt gleich */
  const dec = hx => { const n = parseInt(hx, 16); return n > 0x10FFFF ? '' : String.fromCodePoint(n); };
  text = text.replace(/\\u\{([0-9a-fA-F]{1,6})\}/g, (m, hx) => dec(hx)).replace(/\\u([0-9a-fA-F]{4})/g, (m, hx) => dec(hx));
  if (ext === '.css') text = text.replace(/\\([0-9a-fA-F]{4,6})\s?/g, (m, hx) => dec(hx));
  const lines = text.split('\n'); const hits = [];
  lines.forEach((ln, idx) => {
    for (const ch of ln) {
      const c = ch.codePointAt(0); if (c < 0x2190) continue;
      let cat = null;
      if (RE_EMOJI.test(ch)) cat = 'emoji';
      else if (inSymbol(c)) cat = 'symbol';
      else if (RE_PICTO.test(ch) && c > 0x2000) cat = 'emoji';
      if (!cat) continue;
      const ex = EXCEPTIONS.find(e => e.file === rel && ln.includes(e.ident));
      hits.push({ file: rel, line: idx + 1, ch, cp: 'U+' + c.toString(16).toUpperCase().padStart(4, '0'), cat, excepted: !!ex, why: ex ? ex.why : '', ctx: ln.trim().slice(0, 90) });
    }
  });
  return hits;
}

function run(argv) {
  const opts = { rev: null, lines: false, all: false, only: null, json: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--rev') opts.rev = argv[++i]; else if (argv[i] === '--lines') opts.lines = true;
    else if (argv[i] === '--all') opts.all = true; else if (argv[i] === '--only') opts.only = argv[++i].split(','); else if (argv[i] === '--json') opts.json = true;
  }
  let files = listFiles(opts.rev); if (opts.only) files = files.filter(f => opts.only.includes(f) || opts.only.includes(path.basename(f)));
  const all = [];
  for (const f of files) { let s; try { s = readFile(f, opts.rev); } catch (e) { continue; } all.push(...scan(s, f, opts)); }
  return { opts, files, hits: all };
}

if (require.main === module) {
  const { opts, files, hits } = run(process.argv.slice(2));
  const bad = hits.filter(h => !h.excepted), ok = hits.filter(h => h.excepted);
  if (opts.json) { console.log(JSON.stringify({ gesamt: bad.length, ausnahmen: ok.length, hits: bad })); process.exit(bad.length ? 1 : 0); }
  const per = {};
  bad.forEach(h => { const d = per[h.file] || (per[h.file] = { emoji: 0, symbol: 0 }); d[h.cat]++; });
  console.log('emojiscan' + (opts.rev ? ' (' + opts.rev + ')' : '') + ': ' + files.length + ' Dateien');
  Object.keys(per).sort().forEach(f => console.log('  ' + f.padEnd(24) + ' emoji ' + String(per[f].emoji).padStart(3) + '   symbol ' + String(per[f].symbol).padStart(3)));
  if (opts.lines) bad.forEach(h => console.log('    ' + h.file + ':' + h.line + '  ' + h.ch + ' ' + h.cp + ' [' + h.cat + ']  ' + h.ctx));
  const nE = bad.filter(h => h.cat === 'emoji').length, nS = bad.filter(h => h.cat === 'symbol').length;
  console.log('Treffer gesamt: ' + bad.length + ' (emoji ' + nE + ', symbol ' + nS + '), Ausnahmen: ' + ok.length);
  process.exit(bad.length ? 1 : 0);
}
module.exports = { run, scan, stripComments, EXCEPTIONS };
