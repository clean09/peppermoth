'use strict';
/* Freigabe R3: Startbild (index.html, app.js, errlog.js).
   Aufruf: node --test tests/splash.test.js
   Prueft ohne Browser: Farbgleichheit mit den Tokens in style.css, Skriptzahl, Zeichen = Marke, Bereit-Signal und Exe-Nachrichten
   (Skript im vm mit kleinem Ersatz), kein Startbild bei ?wp=1, Anbindung in app.js und errlog.js. Der Ablauf im Browser steht in _test/freigabe/R3/pruefung.js. */
const test = require('node:test'), assert = require('node:assert'), vm = require('vm');
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const html = read('index.html'), css = read('style.css');
const brand = require('../brand.js');

function inlineScript() {
  const m = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x => x[1]).find(s => /PMSplash/.test(s));
  assert.ok(m, 'Inline-Skript des Startbilds fehlt');
  return m;
}
function token(block, name) { const m = new RegExp('--' + name + ':\\s*(#[0-9a-fA-F]{6})').exec(block); return m && m[1].toLowerCase(); }
const splashCss = (/<style id="pmSplashCss">([\s\S]*?)<\/style>/.exec(html) || [])[1] || '';
const rootLight = /:root\s*\{([^}]*)\}/.exec(css)[1], rootDark = /:root\[data-theme="dark"\]\s*\{([^}]*)\}/.exec(css)[1];
const spLight = /:root\s*\{([^}]*)\}/.exec(splashCss)[1], spDark = /:root\[data-theme="dark"\]\s*\{([^}]*)\}/.exec(splashCss)[1];

test('Startbild-Farben stimmen mit den Tokens in style.css ueberein (hell und dunkel)', () => {
  assert.strictEqual(token(spLight, 'pm-sp-paper'), token(rootLight, 'paper'));
  assert.strictEqual(token(spLight, 'pm-sp-ink'), token(rootLight, 'ink'));
  assert.strictEqual(token(spLight, 'pm-sp-acc'), token(rootLight, 'red'));
  assert.strictEqual(token(spDark, 'pm-sp-paper'), token(rootDark, 'paper'));
  assert.strictEqual(token(spDark, 'pm-sp-ink'), token(rootDark, 'ink'));
  assert.ok(token(rootLight, 'paper') && token(rootDark, 'paper'));
});

test('feste Farben stehen nur in den benannten Variablen des Startbilds', () => {
  const rest = splashCss.replace(/:root[^{]*\{[^}]*\}/g, '');
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(rest.replace(/\/\*[\s\S]*?\*\//g, '')), 'feste Farbe ausserhalb der Variablen');
});

test('Skriptzahl im Startbild-Skript entspricht der Zahl der <script src> in index.html', () => {
  const n = (html.match(/<script src=/g) || []).length;
  assert.strictEqual(+/N = (\d+)/.exec(inlineScript())[1], n);
});

test('Zeichen im Startbild ist die Marke aus brand.js (Maske umbenannt)', () => {
  const sp = /<span id="pmSplashMark">([\s\S]*?)<\/span>\n/.exec(html)[1];
  const want = brand.markSvg(48).replace(/pm-moth-mask\d*/g, 'pm-sp-mask');
  assert.strictEqual(sp, want);
  assert.ok(!/id="pm-moth-mask\d*"/.test(sp), 'Maskenname darf nicht mit brand.js kollidieren');
});

test('Startbild steht vor allem anderen im body, Maße wie vereinbart', () => {
  assert.ok(/<body>\s*<div id="pmSplash" aria-hidden="true">/.test(html));
  assert.ok(/#pmSplashMark \{[^}]*width: 88px; height: 67px/.test(splashCss) && /left: calc\(50% - 44px\); top: calc\(50% - 51\.5px\)/.test(splashCss));
  assert.ok(/#pmSplashWord \{[^}]*top: calc\(50% \+ 37\.5px\); height: 22px/.test(splashCss));
  assert.ok(/font: 700 22px\/22px/.test(splashCss));
  assert.strictEqual((/<div id="pmSplashDots">([\s\S]*?)<\/div>/.exec(html)[1].match(/<i/g) || []).length, 12);
});

test('Startbild: nur transform und opacity werden animiert, ohne JS verschwindet es', () => {
  const props = [...splashCss.matchAll(/transition(?:-property)?:\s*([^;]+);/g)].map(m => m[1]);
  props.forEach(p => p.split(',').forEach(x => { const n = x.trim().split(/\s+/)[0]; assert.ok(/^(transform|opacity|none)$/.test(n), 'animiert: ' + n); }));
  assert.ok(/<noscript><style>#pmSplash \{ display: none; \}<\/style><\/noscript>/.test(html));
  assert.ok(/html\.pm-rm #pmSplash \*/.test(splashCss), 'reduzierte Bewegung');
  assert.ok(/z-index: 2147482000/.test(splashCss) && /pointer-events: none/.test(splashCss), 'unter der Fehlermeldung (2147483000), faengt keine Klicks');
});

/* kleiner Ersatz fuer Browser-Umgebung */
function env(search, attrs) {
  const log = { posts: [], events: [], cls: new Set(), bodyCls: new Set(), attr: Object.assign({ 'data-theme': 'light' }, attrs || {}) };
  const de = { getAttribute: k => (k in log.attr ? log.attr[k] : null), setAttribute: (k, v) => { log.attr[k] = v; }, classList: { add: c => log.cls.add(c), remove: c => log.cls.delete(c) } };
  const doc = { documentElement: de, body: { classList: { add: c => log.bodyCls.add(c) } }, getElementById: () => null, querySelector: () => null, addEventListener: () => {}, dispatchEvent: e => { log.events.push(e.type); return true; } };
  const win = { chrome: { webview: { postMessage: m => log.posts.push(JSON.parse(JSON.stringify(m))) } }, location: { search }, addEventListener: () => {}, innerWidth: 1000, matchMedia: () => ({ matches: false }) };
  win.window = win;
  const sb = Object.assign(vm.createContext({ window: win, document: doc, location: win.location, localStorage: { getItem: () => null }, matchMedia: win.matchMedia, setTimeout: f => { log.timers = (log.timers || 0) + 1; return 1; }, Event, MutationObserver: function () { this.observe = () => {}; } }), {});
  vm.runInContext(inlineScript(), sb);
  return { win, log, sb };
}

test('Bereit-Signal: __pmReady, pm:ready und appReady an die Exe, einmalig', () => {
  const { win, log } = env('');
  assert.ok(win.PMSplash && !win.__pmReady);
  win.PMSplash.ready(); win.PMSplash.ready();
  assert.strictEqual(win.__pmReady, true);
  assert.deepStrictEqual(log.events, ['pm:ready']);
  assert.deepStrictEqual(log.posts.filter(m => m.cmd === 'appReady'), [{ cmd: 'appReady' }]);
});

test('Thema geht beim Start als {cmd:theme,value,auto} an die Exe (auto = folgt Windows, nichts ausdruecklich gewaehlt)', () => {
  assert.deepStrictEqual(env('').log.posts.filter(m => m.cmd === 'theme'), [{ cmd: 'theme', value: 'light', auto: true }]);
  assert.deepStrictEqual(env('', { 'data-theme': 'dark' }).log.posts.filter(m => m.cmd === 'theme'), [{ cmd: 'theme', value: 'dark', auto: true }]);
});

test('?wp=1 und ?nosplash=1: kein Startbild, Bereit-Signal gilt trotzdem; wp setzt body.ready nicht', () => {
  for (const q of ['?wp=1', '?x=2&wp=1', '?nosplash=1']) {
    const { win, log } = env(q);
    assert.strictEqual(log.attr['data-pm-splash'], 'off', q);
    assert.strictEqual(win.PMSplash.active(), false, q);
    win.PMSplash.ready();
    assert.strictEqual(win.__pmReady, true, q);
    assert.ok(log.posts.some(m => m.cmd === 'appReady'), q);
    assert.strictEqual(log.bodyCls.has('ready'), !/wp=1/.test(q), q);
  }
  assert.ok(/html\[data-pm-splash="off"\] #pmSplash \{ display: none; \}/.test(splashCss));
});

test('ohne Startbild-Element laeuft das Signal ohne Fehler durch (Testseiten)', () => {
  const { win } = env('');
  assert.doesNotThrow(() => { win.PMSplash.mark('state'); win.PMSplash.mark('fonts'); win.PMSplash.mark('frame'); win.PMSplash.fail(); });
  assert.ok(win.PMSplash.progress() >= 0);
});

test('app.js und errlog.js sind angebunden', () => {
  const app = read('app.js'), err = read('errlog.js');
  assert.ok(/PMSplash\.mark\('state'\)/.test(app) && /PMSplash\.mark\('fonts'\)/.test(app) && /PMSplash\.mark\('frame'\); PMSplash\.ready\(\)/.test(app));
  assert.ok(/PMSplash\.active\(\)\)\) intro\(\)/.test(app), 'alte Einleitung nur ohne Startbild');
  assert.ok(/window\.PMSplash\.fail\(\)/.test(err), 'Fehlermeldung verdraengt das Startbild');
  assert.ok(app.indexOf("PMSplash.mark('state')") < app.indexOf("PMSplash.mark('fonts')"));
});

test('Schrift des Startbilds kommt aus den eigenen Dateien (kein Netz) und blockiert nicht ueber die Anzeige hinaus', () => {
  assert.ok(/font-display: block; src: url\("pm-display\.woff2"\)/.test(splashCss));
  assert.ok(fs.existsSync(path.join(root, 'pm-display.woff2')));
  assert.ok(/<link rel="preload" href="pm-display\.woff2" as="font" type="font\/woff2" crossorigin>/.test(html));
});
