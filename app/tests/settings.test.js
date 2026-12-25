'use strict';
/* Peppermoth Stufe 15 C1 - Tests der Einstellungsseite (settings.js, rein) und der Einbindung. Aufruf: node --test tests/settings.test.js */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const S = require('../settings.js');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const store = o => k => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : null);

test('Standardwerte bei leerem Speicher', () => {
  const r = S.read(store({}));
  assert.deepStrictEqual(r, { lang: 'system', theme: 'system', uiscale: 100, accent: 'image', motion: 'system', sfx: true, vol: 0.35, sfxExport: true, startview: 'last', restore: true, hintsSeen: false });
  assert.strictEqual(S.read(store({}), { reducedDefault: true }).sfx, false);
});
test('gespeicherte Werte werden gelesen, Unsinn faellt auf Standard', () => {
  const r = S.read(store({ 'peppermoth.lang': 'en', 'dotlab.theme': 'dark', 'dotlab.uiscale': '125', 'dotlab.uiaccent': '0', 'peppermoth.motion': 'reduce', 'peppermoth.sfx.on': '0',
    'peppermoth.sfx.vol': '0.6', 'peppermoth.sfx.export': '0', 'peppermoth.startview': 'lab', 'peppermoth.restore': '0', 'dotlab.stage.start': '1' }));
  assert.deepStrictEqual(r, { lang: 'en', theme: 'dark', uiscale: 125, accent: 'red', motion: 'reduce', sfx: false, vol: 0.6, sfxExport: false, startview: 'lab', restore: false, hintsSeen: true });
  const b = S.read(store({ 'peppermoth.lang': 'fr', 'dotlab.theme': 'x', 'dotlab.uiscale': '77', 'peppermoth.sfx.vol': 'abc', 'peppermoth.startview': 'xx', 'peppermoth.motion': 'a' }));
  assert.strictEqual(b.lang, 'system'); assert.strictEqual(b.theme, 'system'); assert.strictEqual(b.uiscale, 100); assert.strictEqual(b.vol, 0.35); assert.strictEqual(b.startview, 'last'); assert.strictEqual(b.motion, 'system');
  assert.strictEqual(S.normVol(5), 1); assert.strictEqual(S.normVol(-1), 0);
});
test('Zuruecksetzen loescht nur Einstellungen, nie Projekt oder Autosave', () => {
  const k = S.resetKeys();
  ['peppermoth.lang', 'dotlab.theme', 'dotlab.uiscale', 'dotlab.uiaccent', 'peppermoth.motion', 'peppermoth.sfx.on', 'peppermoth.sfx.vol', 'peppermoth.sfx.export', 'peppermoth.startview', 'peppermoth.restore', 'dotlab.stage.start'].forEach(x => assert.ok(k.includes(x), x));
  ['dotlab.state.v2', 'dotlab.library.v1', 'dotlab.snap.v1', 'dotlab.pal.v1', 'dotlab.mode'].forEach(x => assert.ok(!k.includes(x), x));
});
test('Startansicht und Autosave beim Start', () => {
  assert.strictEqual(S.startModeToStore('lab'), 'lab'); assert.strictEqual(S.startModeToStore('last'), null); assert.strictEqual(S.startModeToStore('zzz'), null);
  assert.strictEqual(S.dropAutosave({ restore: false }), true);
  assert.strictEqual(S.dropAutosave({ restore: true }), false);
  assert.strictEqual(S.dropAutosave({ restore: false, wp: true }), false, 'Wallpaper liest den Stand');
  assert.strictEqual(S.dropAutosave({ restore: false, langswitch: true }), false);
  assert.strictEqual(S.dropAutosave(null), false);
});
test('Bewegung: Medienbedingung umschalten', () => {
  assert.strictEqual(S.motionMediaText('(prefers-reduced-motion: reduce)', false), '(prefers-reduced-motion: reduce)');
  assert.strictEqual(S.motionMediaText('(prefers-reduced-motion: reduce)', true), '(min-width: 0px)');
  assert.strictEqual(S.motionMediaText('(prefers-reduced-motion:no-preference)', true), 'not all');
  assert.strictEqual(S.motionMediaText('(max-width: 640px)', true), '(max-width: 640px)');
  assert.ok(S.isReduceQuery('(prefers-reduced-motion: reduce)')); assert.ok(!S.isReduceQuery('(pointer: coarse)'));
});
test('Zahlformat und Pfeiltasten', () => {
  assert.strictEqual(S.numberExample('de'), '1.234,5'); assert.strictEqual(S.numberExample('en'), '1,234.5');
  assert.strictEqual(S.arrowIndex(0, 3, 'ArrowRight'), 1); assert.strictEqual(S.arrowIndex(2, 3, 'ArrowRight'), 0);
  assert.strictEqual(S.arrowIndex(0, 3, 'ArrowLeft'), 2); assert.strictEqual(S.arrowIndex(1, 3, 'End'), 2); assert.strictEqual(S.arrowIndex(1, 3, 'Home'), 0); assert.strictEqual(S.arrowIndex(1, 3, 'a'), -1);
});
test('Einbindung: index.html, csproj, keine festen Farben', () => {
  const html = read('index.html'), proj = read('desktop/DotLab.csproj'), css = read('settings.css');
  assert.ok(html.includes('<link rel="stylesheet" href="settings.css">') && html.includes('<script src="settings.js"></script>'));
  assert.ok(html.indexOf('settings.js') < html.indexOf('src="app.js"') && html.indexOf('settings.js') > html.indexOf('src="uiscale.js"'));
  ['settings.css', 'settings.js', 'sfx.js', 'sfxwire.js'].forEach(f => assert.ok(proj.includes('..\\' + f + ';'), f));
  assert.ok(!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(proj));
  assert.ok(!/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/.test(css), 'keine festen Farben');
});
