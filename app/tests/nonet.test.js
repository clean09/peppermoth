'use strict';
/* Freigabe R1: Das Programm stellt von sich aus keine Anfrage nach aussen.
   Geprueft werden alle ausgelieferten Web-Dateien (Liste aus desktop/DotLab.csproj, dazu index.html, lang/*.js, alle *.js/*.css im Stamm).
   Aufruf: node --test tests/nonet.test.js */
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');

/* ausgelieferte Dateien: Eintraege der csproj plus Web-Dateien im Stamm und in lang/ */
function shipped() {
  const set = new Set();
  try {
    const proj = fs.readFileSync(path.join(ROOT, 'desktop', 'DotLab.csproj'), 'utf8');
    for (const m of proj.matchAll(/Include="([^"]+)"/g)) for (const p of m[1].split(';')) if (/^\.\.\\/.test(p)) set.add(p.replace(/^\.\.\\/, '').replace(/\\/g, '/'));
  } catch (e) { /* ohne csproj nur die Stammdateien */ }
  for (const f of fs.readdirSync(ROOT)) if (/\.(js|css|html)$/.test(f)) set.add(f);
  for (const f of fs.readdirSync(path.join(ROOT, 'lang'))) if (/\.js$/.test(f)) set.add('lang/' + f);
  return [...set].filter(f => /\.(js|css|html)$/.test(f) && fs.existsSync(path.join(ROOT, f))).sort();
}
const FILES = shipped();
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

/* Begruendete Ausnahmen: XML-Namensraeume sind Kennungen, keine Adressen; es wird nichts geladen. */
const ALLOWED_URLS = [
  'http://www.w3.org/2000/svg',
  'http://www.w3.org/1999/xlink',
  'http://www.w3.org/1999/xhtml',
];

test('die Liste der ausgelieferten Dateien ist nicht leer und enthaelt index.html', () => {
  assert.ok(FILES.length > 100);
  assert.ok(FILES.includes('index.html') && FILES.includes('cutout.js'));
});

test('keine fremden Adressen (http:// oder https://) ausser XML-Namensraeumen', () => {
  const bad = [];
  for (const f of FILES) {
    const src = read(f);
    for (const m of src.matchAll(/https?:\/\/[^\s'"`)<>\\]*/g)) if (!ALLOWED_URLS.includes(m[0])) bad.push(f + ': ' + m[0]);
  }
  assert.deepStrictEqual(bad, []);
});

test('kein Netzzugriff im Code: XMLHttpRequest, WebSocket, EventSource, sendBeacon, import(), importScripts', () => {
  const bad = [];
  const re = /\bXMLHttpRequest\b|\bWebSocket\b|\bEventSource\b|\bsendBeacon\b|\bimportScripts\b|(^|[^\w.$])import\s*\(|\bnew\s+Worker\s*\(\s*['"]https?:/;
  for (const f of FILES) {
    if (!/\.js$/.test(f)) continue;
    /* Ausnahme: cutedit.js startet einen Worker aus einem Blob, der importScripts(d.url) mit der Adresse des eigenen, lokalen cutops.js ruft (document.querySelector('script[src*=cutops.js]').src). */
    /* update.js darf die Exe fragen (nicht das Netz); es enthaelt dennoch keine dieser Namen, das prueft update.test.js zusaetzlich */
    const src = read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/[^\n]*/g, '$1');
    const m = re.exec(f === 'cutedit.js' ? src.replace('importScripts(d.url)', '') : src); if (m) bad.push(f + ': ' + m[0].trim());
  }
  assert.deepStrictEqual(bad, []);
});

test('fetch() holt nur data:, blob: oder die eigene Herkunft, nie eine Adresse', () => {
  const bad = [];
  for (const f of FILES) {
    if (!/\.js$/.test(f)) continue;
    const src = read(f);
    for (const m of src.matchAll(/\bfetch\s*\(\s*(['"`])([^'"`]*)\1/g)) if (!/^(data:|blob:)/.test(m[2])) bad.push(f + ': ' + m[0]);
  }
  assert.deepStrictEqual(bad, []);
});

test('CSS und HTML laden nichts Fremdes: kein @import, kein url() mit Adresse, kein link/script mit Adresse', () => {
  const bad = [];
  for (const f of FILES) {
    const src = read(f);
    if (/\.css$/.test(f)) {
      if (/@import/.test(src)) bad.push(f + ': @import');
      for (const m of src.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g)) if (/^(https?:|\/\/|ftp:)/.test(m[2])) bad.push(f + ': ' + m[0]);
    }
    if (f === 'index.html') {
      for (const m of src.matchAll(/<(?:link|script|img|iframe|source|video|audio)\b[^>]*\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)) if (/^(https?:|\/\/)/.test(m[1])) bad.push(f + ': ' + m[1]);
    }
  }
  assert.deepStrictEqual(bad, []);
});

test('index.html bindet nur ausgelieferte, lokale Dateien ein', () => {
  const html = read('index.html'), miss = [];
  for (const m of html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)\s*=\s*["']([^"'#?]+)["']/gi)) {
    const p = m[1].replace(/^\.\//, '');
    if (/^data:/i.test(p)) continue;
    if (/^[a-z]+:/i.test(p)) { miss.push(p); continue; }
    if (!FILES.includes(p) && !fs.existsSync(path.join(ROOT, p))) miss.push(p);
  }
  assert.deepStrictEqual(miss, []);
});

test('die KI-Freistellung (Transformers.js, RMBG-1.4) ist entfernt', () => {
  for (const f of FILES) {
    const src = read(f);
    assert.ok(!/jsdelivr|huggingface|transformers\.js|RMBG|briaai/i.test(src), f);
  }
  assert.strictEqual(typeof read('cutout.js'), 'string');
  assert.ok(!/_ai\b|runKI|loadAI/.test(read('cutout.js') + read('cutedit.js')));
});

test('keine Google-Schriften, keine fremden Schriftquellen', () => {
  for (const f of FILES) {
    const src = read(f);
    assert.ok(!/fonts\.googleapis|fonts\.gstatic|use\.typekit|cdnjs|unpkg/i.test(src), f);
    if (/\.css$/.test(f) || f === 'index.html') for (const m of src.matchAll(/@font-face[^}]*src:\s*([^;}]+)/g)) assert.ok(!/https?:/.test(m[1]), f + ' ' + m[1]);
  }
});
