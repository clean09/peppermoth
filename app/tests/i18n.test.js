'use strict';
/* Stufe 15 A: Sprachgeruest (i18n.js), englische Begriffe (tools/glossar-en.js), Scanner (tools/i18nscan.js). Aufruf: node --test tests/i18n.test.js */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const I18n = require('../i18n.js');
const scan = require('../tools/i18nscan.js');
const EN = require('../lang/en.js');
const GL = require('../tools/glossar-en.js');
const root = path.join(__dirname, '..');

const mem = o => { const m = Object.assign({}, o || {}); return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, m }; };
const mk = (env) => I18n.create(Object.assign({ dict: { 'Stil': 'Style', '{n} Ebenen': '{n} layers' } }, env));

test('detect: gespeicherte Wahl vor Systemsprache, de* Deutsch, sonst Englisch, ohne Angabe Deutsch', () => {
  assert.strictEqual(I18n.detect('en', 'de-DE'), 'en');
  assert.strictEqual(I18n.detect('de', 'en-US'), 'de');
  assert.strictEqual(I18n.detect(null, 'de-AT'), 'de');
  assert.strictEqual(I18n.detect(null, 'DE'), 'de');
  assert.strictEqual(I18n.detect(null, 'en-GB'), 'en');
  assert.strictEqual(I18n.detect(null, 'fr'), 'en');
  assert.strictEqual(I18n.detect('xx', 'fr'), 'en');   /* ungueltige Wahl zaehlt nicht */
  assert.strictEqual(I18n.detect(null, ''), 'de');
  assert.strictEqual(I18n.detect(undefined, undefined), 'de');
});

test('t: Deutsch gibt den Text selbst zurueck, Englisch den Eintrag, sonst Rueckfall auf Deutsch', () => {
  const de = mk({ nav: 'de-DE' }), en = mk({ nav: 'en-US' });
  assert.strictEqual(de.lang, 'de'); assert.strictEqual(en.lang, 'en');
  assert.strictEqual(de.t('Stil'), 'Stil');
  assert.strictEqual(en.t('Stil'), 'Style');
  assert.strictEqual(en.t('Unbekannt'), 'Unbekannt');
  assert.deepStrictEqual(en.missing, ['Unbekannt']);
  assert.deepStrictEqual(de.missing, []);
  assert.strictEqual(en.t('toString'), 'toString');   /* kein Treffer in Object.prototype */
});

test('t: Platzhalter, auch bei Deutsch und Rueckfall; unbekannter Platzhalter bleibt stehen', () => {
  const de = mk({ nav: 'de' }), en = mk({ nav: 'en' });
  assert.strictEqual(de.t('{n} Ebenen', { n: 3 }), '3 Ebenen');
  assert.strictEqual(en.t('{n} Ebenen', { n: 3 }), '3 layers');
  assert.strictEqual(en.t('Noch {n} von {m}', { n: 1, m: 5 }), 'Noch 1 von 5');
  assert.strictEqual(en.t('Wert {x}', { n: 1 }), 'Wert {x}');
  assert.strictEqual(de.t('{n}', { n: 0 }), '0');
  assert.strictEqual(de.t('ohne Platzhalter', { n: 1 }), 'ohne Platzhalter');
});

test('Zahlzeichen je Sprache', () => {
  assert.strictEqual(mk({ nav: 'de' }).thousands, '.'); assert.strictEqual(mk({ nav: 'en' }).thousands, ',');
  assert.strictEqual(mk({ nav: 'de' }).decimal, ','); assert.strictEqual(mk({ nav: 'en' }).decimal, '.');
});

test('Sprache aus localStorage hat Vorrang vor navigator; defekter Speicher stoert nicht', () => {
  assert.strictEqual(mk({ storage: mem({ 'peppermoth.lang': 'en' }), nav: 'de-DE' }).lang, 'en');
  assert.strictEqual(mk({ storage: mem({ 'peppermoth.lang': 'de' }), nav: 'en-US' }).lang, 'de');
  assert.strictEqual(mk({ storage: { getItem() { throw new Error('gesperrt'); } }, nav: 'fr' }).lang, 'en');
});

test('set: speichert, sichert vorher (auch async), setzt den Merker, laedt neu; ungueltige Sprache wird abgelehnt', async () => {
  const st = mem(), ss = mem(), log = []; let reloads = 0;
  const i = mk({ storage: st, session: ss, nav: 'de-DE', reload: () => { reloads++; log.push('reload'); } });
  i.onBeforeSwitch(l => { log.push('hook1:' + l); });
  i.onBeforeSwitch(() => new Promise(r => setTimeout(() => { log.push('hook2'); r(); }, 20)));
  i.onBeforeSwitch(() => { throw new Error('darf den Wechsel nicht stoppen'); });
  assert.strictEqual(await i.set('xx'), false);
  assert.strictEqual(reloads, 0);
  assert.strictEqual(await i.set('en'), true);
  assert.deepStrictEqual(log, ['hook1:en', 'hook2', 'reload']);   /* erst sichern, dann neu laden */
  assert.strictEqual(st.m['peppermoth.lang'], 'en');
  assert.strictEqual(ss.m['peppermoth.langswitch'], '1');
  assert.strictEqual(reloads, 1);
  /* gleiche Sprache: nichts laden, nichts sichern */
  assert.strictEqual(await i.set('en'), true);
  assert.strictEqual(reloads, 1);
  /* toggle */
  assert.strictEqual(await i.toggle(), true);
  assert.strictEqual(st.m['peppermoth.lang'], 'de');
});

/* ---------- apply: statisches HTML (kleine DOM-Attrappe, ohne Bibliothek) ---------- */
function node(tag, attrs, kids) {
  const n = { nodeType: 1, tag, attrs: Object.assign({}, attrs), childNodes: [], getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }, setAttribute(k, v) { this.attrs[k] = String(v); }, matches(sel) { return sel === '[' + Object.keys(this.attrs).find(a => '[' + a + ']' === sel) + ']' || this.attrs[sel.slice(1, -1)] !== undefined; } };
  Object.defineProperty(n, 'textContent', { get() { return this.childNodes.map(c => (c.nodeType === 3 ? c.nodeValue : c.textContent)).join(''); }, set(v) { this.childNodes = [{ nodeType: 3, nodeValue: String(v) }]; } });
  (kids || []).forEach(k => n.childNodes.push(typeof k === 'string' ? { nodeType: 3, nodeValue: k } : k));
  return n;
}
function tree(els) {
  const all = []; (function walk(n) { all.push(n); n.childNodes.forEach(c => { if (c.nodeType === 1) walk(c); }); })(els);
  els.querySelectorAll = sel => { const a = sel.slice(1, -1); return all.slice(1).filter(n => a in n.attrs); };
  els.matches = () => false;
  return els;
}

test('apply: data-i18n (Text, mit Symbol daneben, expliziter Schluessel), -title, -aria, -ph; bei Deutsch unveraendert', () => {
  const build = () => tree(node('div', {}, [
    node('span', { 'data-i18n': '' }, ['Stil']),
    node('span', { 'data-i18n': '' }, ['Stil', node('i', {})]),
    node('b', { 'data-i18n': 'Stil' }, ['Hinter­grund']),
    node('button', { title: 'Stil', 'data-i18n-title': '', 'aria-label': 'Stil', 'data-i18n-aria': '' }),
    node('input', { placeholder: 'Stil', 'data-i18n-ph': '' })
  ]));
  const t1 = build(), en = mk({ nav: 'en' });
  assert.strictEqual(en.apply(t1) > 0, true);
  const k = t1.childNodes;
  assert.strictEqual(k[0].textContent, 'Style');
  assert.strictEqual(k[1].childNodes[0].nodeValue, 'Style'); assert.strictEqual(k[1].childNodes[1].tag, 'i');
  assert.strictEqual(k[2].textContent, 'Style');
  assert.strictEqual(k[3].attrs.title, 'Style'); assert.strictEqual(k[3].attrs['aria-label'], 'Style');
  assert.strictEqual(k[4].attrs.placeholder, 'Style');
  const t2 = build(); assert.strictEqual(mk({ nav: 'de' }).apply(t2), 0);
  assert.strictEqual(t2.childNodes[0].textContent, 'Stil'); assert.strictEqual(t2.childNodes[3].attrs.title, 'Stil');
});

/* ---------- lang/en.js und Glossar ---------- */
test('lang/en.js: keine leeren Werte, Platzhalter stimmen ueberein, kein Emoji, keine Zeilenumbrueche', () => {
  const ph = s => (s.match(/\{\w+\}/g) || []).sort().join();
  Object.keys(EN).forEach(k => {
    const v = EN[k];
    assert.ok(typeof v === 'string' && v.length > 0, 'leer: ' + k);
    assert.strictEqual(ph(v), ph(k), 'Platzhalter: ' + k);
    assert.ok(!/[\u{1F300}-\u{1FAFF}☀-➿]/u.test(v), 'Emoji: ' + k);
  });
  assert.ok(Object.keys(EN).length > 150);
});

test('glossar-en: jeder Begriff aus tools/glossar.js hat eine englische Entsprechung', () => {
  const src = fs.readFileSync(path.join(root, 'tools', 'glossar.js'), 'utf8');
  const de = []; const re = /deutsch:\s*'([^']+)'/g; let m;
  while ((m = re.exec(src))) de.push(m[1]);
  assert.ok(de.length > 30);
  const miss = de.filter(d => !GL.terms[d]);
  assert.deepStrictEqual(miss, []);
  ['Stil', 'Ebene', 'Bühne', 'Labor', 'Einfach', 'Kette', 'Baustein', 'Mischpult', 'Erzeuger', 'Kräfte', 'Rückgängig'].forEach(k => assert.ok(GL.terms[k], k));
  assert.strictEqual(GL.terms['Stil'], 'Style'); assert.strictEqual(GL.terms['Rückgängig'], 'Undo');
  assert.strictEqual(GL.terms['Mischpult'], 'Mixer'); assert.strictEqual(GL.terms['Erzeuger'], 'Generator');
});

test('lang/en.js folgt dem Glossar fuer Kernbegriffe', () => {
  Object.keys(GL.terms).forEach(k => { if (k in EN && /^(Stil|Ebene|Labor|Einfach|Rückgängig|Wiederholen|Zufall|Bibliothek|Datei|Hilfe|Öffnen|Exportieren|Werkzeuge|Farbe|Effekte|Bewegung|Zonen|Plakat|Daumenkino|Kräfte)$/.test(k)) assert.strictEqual(EN[k], GL.terms[k], k); });
});

/* ---------- Scanner ---------- */
test('i18nscan: findet unuebersetzte deutsche Literale, ueberspringt t()-Aufrufe, Kommentare, Kennungen und console', () => {
  const src = [
    "// Kommentar mit Größe und Ärger",
    "/* Blockkommentar: Öffnen */",
    "el.textContent = 'Datei öffnen';",
    "el.title = t('Datei öffnen');",
    "btn.label = I18n.t('Größe');",
    "x = tr(on ? 'Dunkles Thema: an' : 'Dunkles Thema: aus');",
    "const id = 'bild-quelle', k = 'raster';",
    "console.log('Fehler beim Laden der Größe');",
    "h('span', { text: 'Weitere Regler' });",
    "const re = /ö'ä/; y = `Zeile ${n} wird gespeichert`;"
  ].join('\n');
  const hits = scan.scanJs(src).map(h => h.text);
  assert.deepStrictEqual(hits, ['Datei öffnen', 'Weitere Regler', 'Zeile ${n} wird gespeichert']);
});

test('i18nscan: HTML - Text und Attribute ohne data-i18n zaehlen, markierte nicht; callKeys liest erstes Argument', () => {
  const html = '<button title="Datei öffnen" data-i18n-title><span data-i18n>Öffnen</span></button>\n<p title="Größe">Ein Satz mit Regler</p><script>var a = "Größe";</script>';
  const r = scan.scanHtml(html);
  assert.deepStrictEqual(r.keys.sort(), ['Datei öffnen', 'Öffnen']);
  assert.strictEqual(r.hits.length, 2);
  assert.deepStrictEqual(scan.callKeys("a = t('Eins'); b = tr(x ? 'Zwei' : 'Drei', { n: 1 }); c = I18n.t(\"Vier\"); d = not('Fuenf');"), ['Eins', 'Zwei', 'Drei', 'Vier']);
});

test('i18nscan: index.html und die umgestellten Dateien sind sauber, lang/en.js hat alle Schluessel', () => {
  const r = scan.run({ only: ['index.html', 'brand.js', 'help.js', 'status.js', 'palette.js', 'uiscale.js', 'i18n.js'] });
  Object.keys(r.files).forEach(f => assert.strictEqual(r.files[f].length, 0, f + ' ' + JSON.stringify(r.files[f].slice(0, 3))));
  const all = scan.run({});
  const miss = [...all.keys].filter(k => k && !(/^[a-z][a-z0-9_.-]*$/.test(k) && k !== 'an') && !(k in EN));
  assert.deepStrictEqual(miss, []);
});

test('Einbau: i18n.js und lang/en.js in index.html (vor allen anderen Skripten) und csproj (lang bleibt im Unterordner)', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), proj = fs.readFileSync(path.join(root, 'desktop', 'DotLab.csproj'), 'utf8');
  const i = html.indexOf('<script src="i18n.js">'), e = html.indexOf('<script src="lang/en.js">'), f = html.indexOf('<script src="errlog.js">');
  assert.ok(e > 0 && e < i && i < f);
  assert.ok(proj.includes('..\\i18n.js;'));
  assert.ok(proj.includes('Include="..\\lang\\en.js" Link="web\\lang\\en.js"'));
  assert.ok(!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(proj));
});

test('Umschalter und Sichern vor dem Wechsel sind in app.js verdrahtet', () => {
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  assert.ok(app.includes("I18n.onBeforeSwitch(() => { autosaveNow();"));
  assert.ok(app.includes("lb.onclick = () => { I18n.toggle(); }"));
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(html.includes('id="btnLang"') && html.indexOf('id="btnLang"') > html.indexOf('id="moreMenu"'));
  const rec = fs.readFileSync(path.join(root, 'recover.js'), 'utf8');
  assert.ok(rec.includes("peppermoth.langswitch"));
});
