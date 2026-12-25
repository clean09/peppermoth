'use strict';
/* Peppermoth Stufe 15 A - Bestandsaufnahme der Sprachumstellung (Node-Werkzeug, wird NICHT in der App geladen).
   Aufruf: node tools/i18nscan.js                   Trefferzahl je Datei (absteigend) und Summe: sichtbare deutsche Texte, die noch nicht durch t()/tr()/I18n.t() oder data-i18n laufen
           node tools/i18nscan.js --lines           zusaetzlich jede Fundstelle (Datei:Zeile Text)
           node tools/i18nscan.js --only a.js,b.js  nur diese Dateien
           node tools/i18nscan.js --missing         t()-Schluessel (und data-i18n-Texte), die in lang/en.js keinen Eintrag haben; Exit-Code 1, wenn welche fehlen
           node tools/i18nscan.js --json            Ergebnis als JSON
   Gescannt: alle *.js und *.html im Projektwurzelordner. Ausgenommen: Unterordner (tests, tools, _test, web, ios, vermarktung, desktop, lang, _bak), Testseiten,
   mobile.js, i18n.js, Dateien mit nur Daten fuer Schriften und Symbole (fonts.js, icons.js).
   Heuristik (bewusst grob, Fehlalarme moeglich, aber stabil gezaehlt): Stringliterale (' " `) ausserhalb von Kommentaren, die deutsch aussehen -
   Umlaut oder sz, ein deutsches Funktionswort (WORDS) oder ein Begriff aus tools/glossar.js - und nicht unmittelbar von t( tr( I18n.t( T( umschlossen sind.
   Nicht gezaehlt: console.*-Ausgaben, Kennungen (kleingeschrieben ohne Leerzeichen, ohne Umlaut), Pfade, Adressen, CSS-Selektoren, Zeichenketten ueber 1500 Zeichen.
   HTML: Textknoten und title/aria-label/placeholder-Attribute, die deutsch aussehen und kein data-i18n* tragen.
   Kommentar-Marken in einer Datei: "i18n-done" = Datei fertig (Daten bleiben Deutsch, die Anzeige uebersetzt), wird nicht gezaehlt;
   "i18n-auto: item sub:" = Hilfsfunktionen (item) und Felder (sub:), die ihr Argument selbst uebersetzen. */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');

const SKIP_FILES = new Set(['mobile.js', 'i18n.js', 'fonts.js', 'icons.js', 'viewmip.js']);
const WORDS = new Set(('der das den dem des ein eine einen einem einer eines und oder nicht kein keine keinen mit ohne für fuer von vom bei beim zum zur im am auf aus nach vor über ueber unter zwischen durch gegen bis ' +
  'wird werden wurde ist sind haben kann können koennen soll sollen muss müssen bitte wenn dann auch noch nur schon mehr weniger sehr alle alles jede jeder jedes ' +
  'neu neue neuen alt alte öffnen oeffnen speichern laden löschen loeschen wählen waehlen schließen schliessen abbrechen zurück zurueck weiter fertig fehler ' +
  'bild bilder datei projekt stil ebene ebenen regler karte karten farbe farben effekt effekte zeile spalte wert werte größe groesse breite höhe hoehe ' +
  'hinzufügen hinzufuegen entfernen ändern aendern anzeigen zeigen verbergen ausblenden einblenden aktivieren deaktivieren ' +
  'gespeichert geladen gefunden gesperrt frei aktiv inaktiv leer voll ganz teil ' +
  'hier dort dies diese dieser dieses wie wer wann warum welche welcher welches ' +
  'zufall zufällig wuerfeln würfeln varianten hilfe mehr einstellungen werkzeug werkzeuge ansicht vorschau stärke staerke dichte ' +
  'kontrast farbton muster rauschen weich hart winkel drehen drehung abstand zellen zelle kante kanten rand linie linien punkt punkte kreis quadrat zeichen schrift hintergrund vordergrund mitte oben unten links rechts innen außen aussen groß gross klein hell dunkel stark schwach langsam schnell nein nichts immer rahmen verlauf deckkraft mischmodus weichzeichnen schwelle zone zonen motiv kraft kräfte wind böe wirbel quelle ausgabe format ausschnitt auswahl maske masken kurve kurven bewegung dauer tempo takt wiedergabe pause abspielen ' +
  'oberfläche oberflaeche knoten baustein bausteine kette bühne buehne labor einfach rückgängig rueckgaengig wiederholen').split(/\s+/));
/* Begriffe aus dem Glossar (Spalte "deutsch") dazunehmen, einzelne Woerter */
try {
  const g = fs.readFileSync(path.join(__dirname, 'glossar.js'), 'utf8');
  const re = /deutsch:\s*'([^']+)'/g; let m;
  while ((m = re.exec(g))) m[1].toLowerCase().split(/[^a-zäöüß]+/).forEach(w => { if (w.length > 3) WORDS.add(w); });
} catch (e) { /* ohne Glossar */ }

/* umschlossen: unmittelbar hinter t( / tr( / T( / I18n.t(, auch als Zweig einer Bedingung (t(a ? 'x' : 'y')) */
const WRAP = /(?:^|[^\w$.])(?:t|tr|T|trx|trc)\(\s*$|I18n\.t\(\s*$|(?:(?:^|[^\w$.])(?:t|tr|T|trx|trc)|I18n\.t)\([^()]*[?:]\s*$/;
const NOISE_BEFORE = /console\.\w+\(\s*$|DotLog\.add\([^)]*$|new Error\(\s*$|throw\s*$/;

function isGerman(s) {
  if (!s || s.length < 2 || s.length > 1500) return false;
  const txt = s.replace(/<[^>]*>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\{\w+\}/g, ' ').replace(/\$\{[^}]*\}/g, ' ');
  if (!/[A-Za-zÄÖÜäöüß]{2}/.test(txt)) return false;
  if (/^(?:https?:|data:|blob:|\/|\.\/|\.\.\/|#|\.|[a-z]+:\/\/)/.test(txt.trim())) return false;
  if (/[äöüÄÖÜß]/.test(txt)) return true;
  const toks = txt.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  if (!toks.length) return false;
  if (!/\s/.test(txt.trim()) && /^[a-z][A-Za-z0-9_.:#\-]*$/.test(txt.trim())) return false;   /* Kennung */
  return toks.some(w => WORDS.has(w) || SUFFIX.test(w));
}
/* deutsche Wortendungen und -bausteine, die im Englischen kaum vorkommen */
const SUFFIX = /(?:ung|ungen|keit|heit|lich|schaft|ieren|iert|ierung)$|^(?!sche|scho)\w*sch(?!e[dm]|oo)\w{2,}$/;

/* Stringliterale einer JS-Datei: [{ line, text, pre (Text vor dem Literal in derselben Zeile) }] ohne Kommentare */
function jsLiterals(src) {
  const out = []; let i = 0, line = 1, last = '', lineStart = 0;
  const n = src.length, kw = /(?:return|typeof|case|in|of|do|else|void|delete|new)$/;
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '\n') { line++; i++; lineStart = i; continue; }
    if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') { i += 2; while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { if (src[i] === '\n') { line++; lineStart = i + 1; } i++; } i += 2; continue; }
    if (c === '\'' || c === '"' || c === '`') {
      const q = c, start = i, l0 = line; i++; let s = '';
      while (i < n && src[i] !== q) {
        if (src[i] === '\\') { s += src[i + 1] === 'n' ? '\n' : src[i + 1]; i += 2; continue; }
        if (q === '`' && src[i] === '$' && src[i + 1] === '{') { let dep = 1; i += 2; s += '${'; while (i < n && dep) { if (src[i] === '{') dep++; else if (src[i] === '}') dep--; if (src[i] === '\n') line++; if (dep) s += src[i]; i++; } s += '}'; continue; }
        if (src[i] === '\n') { if (q !== '`') break; line++; }
        s += src[i]; i++;
      }
      i++;
      const pre = src.slice(Math.max(lineStart, start - 80), start);
      out.push({ line: l0, text: s, pre: pre }); last = 'a'; continue;
    }
    if (c === '/') {   /* Regex-Literal oder Division */
      const prev = src.slice(Math.max(0, i - 12), i).replace(/\s+$/, '');
      const pc = prev.slice(-1);
      if (!prev || '(,=:[!&|?{};+-*%<>~^'.indexOf(pc) >= 0 || kw.test(prev)) {
        i++; let cls = false;
        while (i < n && src[i] !== '\n') { if (src[i] === '\\') { i += 2; continue; } if (src[i] === '[') cls = true; else if (src[i] === ']') cls = false; else if (src[i] === '/' && !cls) break; i++; }
        i++; while (/[a-z]/.test(src[i] || '')) i++; last = 'r'; continue;
      }
    }
    if (!/\s/.test(c)) last = c;
    i++;
  }
  return out;
}

/* Verzeichnis "i18n-auto: item sub:" in einem Kommentar der Datei: Hilfsfunktionen (item) und Felder (sub:), die ihr Argument selbst uebersetzen; das Literal gleich dahinter zaehlt als umschlossen */
function autoWrap(src) {
  const m = /i18n-auto:\s*([^*]*?)\s*\*\//.exec(src); if (!m) return null;
  const alt = m[1].split(/\s+/).filter(Boolean).map(w => w.endsWith(':') ? '\\b' + w.slice(0, -1).replace(/[^\w]/g, '') + '\\s*:' : '(?:^|[^\\w$.])' + w.replace(/[^\w]/g, '') + '\\(');
  return alt.length ? new RegExp('(?:' + alt.join('|') + ')\\s*$') : null;
}

function scanJs(src) {
  const hits = [], auto = autoWrap(src);
  jsLiterals(src).forEach(l => {
    if (WRAP.test(l.pre) || NOISE_BEFORE.test(l.pre) || (auto && auto.test(l.pre))) return;
    if (!isGerman(l.text)) return;
    hits.push({ line: l.line, text: l.text.replace(/\s+/g, ' ').slice(0, 90) });
  });
  return hits;
}

const dec = s => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, '\'').replace(/&nbsp;/g, ' ').replace(/&shy;/g, '­');
const ATTRS = [['title', 'data-i18n-title'], ['aria-label', 'data-i18n-aria'], ['placeholder', 'data-i18n-ph']];

/* HTML: liefert { hits, keys } - keys sind die Schluessel der bereits markierten Stellen */
function scanHtml(src) {
  const hits = [], keys = []; const body = src.replace(/<script[\s\S]*?<\/script>/gi, m => m.replace(/[^\n]/g, ' ')).replace(/<style[\s\S]*?<\/style>/gi, m => m.replace(/[^\n]/g, ' ')).replace(/<!--[\s\S]*?-->/g, m => m.replace(/[^\n]/g, ' '));
  const re = /<([a-zA-Z][\w-]*)((?:\s[^>]*)?)>([^<]*)/g; let m;
  const lineAt = idx => body.slice(0, idx).split('\n').length;
  while ((m = re.exec(body))) {
    const attrs = m[2] || '', text = dec(m[3]).trim(), ln = lineAt(m.index);
    ATTRS.forEach(p => {
      const am = new RegExp('\\s' + p[0] + '="([^"]*)"').exec(attrs); if (!am) return;
      const mark = new RegExp('\\s' + p[1] + '(?:=(?:"([^"]*)"|\'([^\']*)\'))?(?=[\\s>/])').exec(attrs + ' ');
      if (mark) keys.push(dec(mark[1] || mark[2] || am[1]));
      else if (isGerman(dec(am[1]))) hits.push({ line: ln, text: p[0] + ': ' + dec(am[1]).slice(0, 80) });
    });
    const dm = /\sdata-i18n(?:=(?:"([^"]*)"|'([^']*)'))?(?=[\s>/])/.exec(attrs + ' ');
    if (dm) { const k = dec(dm[1] || dm[2] || text); if (k) keys.push(k); }
    else if (text && isGerman(text)) hits.push({ line: ln, text: text.replace(/\s+/g, ' ').slice(0, 90) });
  }
  return { hits, keys };
}

/* Schluessel aus t('...')-Aufrufen */
function callKeys(src) {
  const keys = [], re = /(?:(?:^|[^\w$.])(?:t|tr|T|trx|trc)|I18n\.t)\(/g; let m;
  while ((m = re.exec(src))) {
    /* erstes Argument: bis zum Komma oder zur schliessenden Klammer auf oberster Ebene; alle Stringliterale darin (auch Zweige einer Bedingung) sind Schluessel */
    let i = re.lastIndex, dep = 0, q = null, cur = '', end = Math.min(src.length, i + 600);
    for (; i < end; i++) {
      const c = src[i];
      if (q) { if (c === '\\') { cur += src[i + 1] === 'n' ? '\n' : src[i + 1]; i++; continue; } if (c === q) { q = null; if (!(cur.includes('${'))) keys.push(cur); cur = ''; } else cur += c; continue; }
      if (c === '\'' || c === '"' || c === '`') { q = c; continue; }
      if (c === '(' || c === '[' || c === '{') dep++;
      else if (c === ')' || c === ']' || c === '}') { if (!dep) break; dep--; }
      else if (c === ',' && !dep) break;
    }
  }
  return keys;
}

function files(only) {
  let list = fs.readdirSync(root).filter(f => /\.(js|html)$/.test(f) && !SKIP_FILES.has(f) && fs.statSync(path.join(root, f)).isFile());
  if (only) list = list.filter(f => only.includes(f));
  return list.sort();
}

function loadEn() {
  try { const p = path.join(root, 'lang', 'en.js'); delete require.cache[p]; return require(p); } catch (e) { return {}; }
}

function run(opts) {
  opts = opts || {};
  const res = { files: {}, total: 0, keys: new Set() };
  files(opts.only).forEach(f => {
    const src = fs.readFileSync(path.join(root, f), 'utf8');
    let hits;
    if (f.endsWith('.html')) { const r = scanHtml(src); hits = r.hits; r.keys.forEach(k => res.keys.add(k)); }
    else { hits = /i18n-done/.test(src) ? [] : scanJs(src); }   /* "i18n-done" im Kommentar: Datei ist umgestellt, Daten bleiben Deutsch und werden beim Anzeigen uebersetzt */
    if (/I18n|i18n/.test(src)) callKeys(src).forEach(k => res.keys.add(k));   /* nur Dateien, die das Geruest nutzen (sonst sind t(...) lokale Hilfsfunktionen) */
    res.files[f] = hits; res.total += hits.length;
  });
  return res;
}

module.exports = { isGerman, jsLiterals, scanJs, scanHtml, callKeys, run, files };

if (require.main === module) {
  const a = process.argv.slice(2), has = x => a.includes(x), val = x => { const i = a.indexOf(x); return i >= 0 ? a[i + 1] : null; };
  const only = val('--only') ? val('--only').split(',') : null;
  const res = run({ only });
  if (has('--missing')) {
    /* Kennungen (kleingeschrieben, ein Wort, kein deutsches Wort) und leere Texte sind keine Schluessel: sie stammen aus Bedingungen wie tr(x === 'kit' ? ...) */
    const en = loadEn(), real = k => k && !(/^[a-z][a-z0-9_.-]*$/.test(k) && !WORDS.has(k) && k !== 'an');
    const miss = [...res.keys].filter(k => real(k) && !Object.prototype.hasOwnProperty.call(en, k)).sort();
    if (has('--json')) console.log(JSON.stringify(miss, null, 1));
    else { miss.forEach(k => console.log(JSON.stringify(k))); console.log('\nFehlende Eintraege in lang/en.js: ' + miss.length + ' von ' + res.keys.size + ' Schluesseln'); }
    process.exit(miss.length ? 1 : 0);
  }
  const rows = Object.keys(res.files).map(f => [f, res.files[f].length]).filter(r => r[1] > 0).sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1));
  if (has('--json')) console.log(JSON.stringify({ total: res.total, files: Object.fromEntries(rows), hits: has('--lines') ? res.files : undefined }, null, 1));
  else {
    const w = Math.max(10, ...rows.map(r => r[0].length));
    rows.forEach(r => console.log(r[0].padEnd(w) + String(r[1]).padStart(7)));
    console.log('-'.repeat(w + 7)); console.log('Summe'.padEnd(w) + String(res.total).padStart(7) + '   in ' + rows.length + ' Dateien (von ' + Object.keys(res.files).length + ' gescannten)');
    if (has('--lines')) rows.forEach(r => res.files[r[0]].forEach(h => console.log(r[0] + ':' + h.line + '  ' + h.text)));
  }
}
