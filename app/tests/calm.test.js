'use strict';
/* Peppermoth Stufe 13 E - Tests der Uebersichts-Schicht (calm.css / calm.js / index.html).
   Aufruf: node --test tests/calm.test.js
   Prueft ohne Browser: Einbindung, erhaltene Ids (nichts geht verloren), Abstands-Tokens, keine festen Farben, Mobile-Schutz,
   und die Faltlogik von calm.js mit einem kleinen DOM-Ersatz. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const html = read('index.html'), css = read('calm.css'), js = read('calm.js');

test('calm.css und calm.js sind eingebunden, calm.css als letzte Schicht', () => {
  assert.ok(/<link rel="stylesheet" href="calm.css">/.test(html));
  assert.ok(/<script src="calm.js"><\/script>/.test(html));
  const links = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map(m => m[1]);
  assert.strictEqual(links[links.length - 1], 'calm.css');
  assert.ok(html.indexOf('calm.js') < html.indexOf('src="app.js"'));
});

test('Kopf: alle Knoepfe sind noch da, Zufall/Sperren/Varianten/Thema im Mehr-Menue', () => {
  for (const id of ['btnUndo', 'btnRedo', 'btnOpen', 'btnFile', 'btnLib', 'btnMore', 'btnRandom', 'btnLocks', 'btnVar', 'btnTheme', 'btnExport', 'rndMenu', 'fileMenu']) assert.ok(html.includes('id="' + id + '"'), id);
  const pop = html.slice(html.indexOf('id="moreMenu"'), html.indexOf('id="btnExport"'));
  for (const id of ['btnRandom', 'btnLocks', 'btnVar', 'btnTheme', 'rndMenu']) assert.ok(pop.includes('id="' + id + '"'), id + ' im Menue');
  assert.ok(/id="btnRandom"[^>]*data-key="R"/.test(html) && /id="btnVar"[^>]*data-key="G"/.test(html));
});

test('Werkzeugleiste: alle Werkzeuge noch da, selten gebrauchte hinter Mehr', () => {
  const tb = html.slice(html.indexOf('class="toolbar stage-ui"'), html.indexOf('class="xhair"'));
  for (const t of ['hand', 'layer', 'fluid', 'lens', 'pick', 'draw', 'zonepaint', 'force']) assert.ok(tb.includes('data-tool="' + t + '"'), t);
  for (const id of ['btnPlay', 'btnLayers', 'btnKeys', 'btnProbe', 'btnZoomOut', 'btnFit', 'btnZoomIn', 'btnSnap', 'btnSplit', 'btnToolsMore', 'tbPop']) assert.ok(tb.includes('id="' + id + '"'), id);
  const pop = tb.slice(tb.indexOf('id="tbPop"'), tb.indexOf('<i class="sep"></i>', tb.indexOf('id="tbPop"')));
  for (const t of ['fluid', 'lens', 'pick', 'draw', 'zonepaint', 'force']) assert.ok(pop.includes('data-tool="' + t + '"'), t + ' hinter Mehr');
  assert.ok(pop.includes('id="btnKeys"') && pop.includes('id="btnProbe"'));
});

test('Abstands-Tokens 4/8/12/16/24 und eine Leistenhoehe', () => {
  const g = n => (css.match(new RegExp('--' + n + ':\\s*(\\d+)px')) || [])[1];
  assert.deepStrictEqual(['s1', 's2', 's3', 's4', 's5'].map(g), ['4', '8', '12', '16', '24']);
  assert.ok(/--bar-h:\s*36px/.test(css));
});

test('keine festen Farben ausserhalb von :root, Mobile-Schutz fuer das Kopf-Menue', () => {
  const noRoot = css.replace(/:root[^{]*\{[^}]*\}/g, '');
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(noRoot), 'feste Hex-Farbe');
  assert.ok(!/rgba?\(/.test(noRoot), 'rgb()');
  assert.ok(/@media \(max-width: 600px\)[^}]*\.morewrap[^}]*display: contents/.test(css));
  assert.ok(/@media \(max-width: 600px\)[^}]*\.tb-more[^}]*display: contents/.test(css));
});

/* ---------- Faltlogik mit kleinem DOM-Ersatz ---------- */
function mkEl(tag, cls) {
  const e = { closest: () => null, tagName: tag, children: [], parentElement: null, hidden: false, attrs: {}, listeners: {}, className: cls || '', textContent: '' };
  e.classList = { contains: c => e.className.split(/\s+/).includes(c) };
  e.append = (...k) => { k.forEach(x => { if (typeof x === 'string') return; if (x.parentElement) x.parentElement.children.splice(x.parentElement.children.indexOf(x), 1); x.parentElement = e; e.children.push(x); }); };
  e.insertBefore = (n, ref) => { if (n.parentElement) n.parentElement.children.splice(n.parentElement.children.indexOf(n), 1); n.parentElement = e; e.children.splice(e.children.indexOf(ref), 0, n); };
  e.remove = () => { if (e.parentElement) e.parentElement.children.splice(e.parentElement.children.indexOf(e), 1); e.parentElement = null; };
  Object.defineProperty(e, 'firstChild', { get: () => e.children[0] || null });
  Object.defineProperty(e, 'nextElementSibling', { get: () => { const p = e.parentElement; return p ? p.children[p.children.indexOf(e) + 1] || null : null; } });
  e.setAttribute = (k, v) => { e.attrs[k] = String(v); }; e.getAttribute = k => (k in e.attrs ? e.attrs[k] : null); e.removeAttribute = k => { delete e.attrs[k]; };
  e.addEventListener = (t, f) => { (e.listeners[t] = e.listeners[t] || []).push(f); };
  e.querySelector = sel => {
    const direct = sel.startsWith(':scope > ');
    const want = (direct ? sel.slice(9) : sel).replace(/^\./, '');
    const pool = direct ? e.children : (function all(n) { return n.children.concat(...n.children.map(all)); })(e);
    return pool.find(x => x.classList.contains(want)) || null;
  };
  e.querySelectorAll = sel => { const m = sel.match(/^:scope > \.more-body > \*$/); return m ? ((e.querySelector(':scope > .more-body') || { children: [] }).children.slice()) : []; };
  return e;
}
function loadCalm() {
  const store = {}; const ctx = {
    document: { readyState: 'complete', getElementById: () => null, addEventListener() {}, createElement: t => mkEl(t) },
    localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = v; } },
    window: {}, requestAnimationFrame: f => f(), MutationObserver: function () { this.observe = () => {}; }, Math, JSON,
  };
  ctx.window.addEventListener = () => {}; ctx.addEventListener = () => {};
  new Function('document', 'window', 'localStorage', 'requestAnimationFrame', 'MutationObserver', 'addEventListener', js)(ctx.document, ctx.window, ctx.localStorage, ctx.requestAnimationFrame, ctx.MutationObserver, ctx.addEventListener);
  return { calm: ctx.window.DotCalm, store };
}
test('calm.js exportiert DotCalm und laedt ohne Browser', () => {
  const { calm } = loadCalm();
  assert.strictEqual(typeof calm.fold, 'function');
});

function body(nRows, extra) {
  const gb = mkEl('div', 'grp-b');
  for (let i = 0; i < nRows; i++) { gb.append(mkEl('div', 'row')); if (extra && i === 5) gb.append(mkEl('p', 'hint')); }
  return gb;
}
test('Gruppe mit 8 Reglern: vier bleiben sichtbar, vier stehen hinter Mehr', () => {
  const { calm } = loadCalm(); const gb = body(8);
  calm.foldBody(gb);
  const kinds = gb.children.map(c => c.className);
  assert.deepStrictEqual(kinds, ['row', 'row', 'row', 'row', 'more-t', 'more-body']);
  const mb = gb.children[5];
  assert.strictEqual(mb.children.length, 4);
  assert.strictEqual(mb.hidden, true, 'zu ist der Standard');
  assert.strictEqual(gb.children[4].getAttribute('aria-expanded'), 'false');
});

test('Faltung ist idempotent und Gruppen unter der Schwelle bleiben unberuehrt', () => {
  const { calm } = loadCalm(); const gb = body(8);
  calm.foldBody(gb); const a = gb.children.map(c => c.className).join();
  calm.foldBody(gb); assert.strictEqual(gb.children.map(c => c.className).join(), a);
  const small = body(5); calm.foldBody(small);
  assert.strictEqual(small.children.length, 5); assert.ok(small.children.every(c => c.className === 'row'));
  const edge = body(6); calm.foldBody(edge);
  assert.strictEqual(edge.children.length, 6, 'sechs Regler: nur zwei dahinter, keine Faltung');
});

test('Hinweise zwischen den Reglern wandern mit hinter Mehr; Aufklappen merkt sich den Zustand', () => {
  const { calm, store } = loadCalm(); const gb = body(8, true);
  calm.foldBody(gb);
  const mb = gb.children.find(c => c.className === 'more-body'), tg = gb.children.find(c => c.className === 'more-t');
  assert.ok(mb.children.some(c => c.className === 'hint'));
  tg.listeners.click[0]();
  assert.strictEqual(mb.hidden, false);
  assert.ok(JSON.parse(store['peppermoth.mehr'])['-|-'] === 1);
  tg.listeners.click[0]();
  assert.strictEqual(store['peppermoth.mehr'], '{}');
  calm.unfold(gb);
  assert.ok(gb.children.every(c => c.className === 'row' || c.className === 'hint'), 'entfalten stellt alle Kinder wieder her');
});
