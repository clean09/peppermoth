'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs');
const B = require('../ctlbind.js');
const read = f => fs.readFileSync(require('node:path').join(__dirname, '..', f), 'utf8');

test('Einbau: Schluessel oder Modulation an einem der Pfade', () => {
  const S = { keys: { 'adj.contrast': [[0, 1, 0]], 'adj.bright': [] }, mod: { 'adj.gamma': { amp: 0.2 } } };
  assert.strictEqual(B.hasKeyOrMod(S, ['adj.contrast', 'adj.bright']), true);
  assert.strictEqual(B.hasKeyOrMod(S, ['adj.bright']), false);
  assert.strictEqual(B.hasKeyOrMod(S, ['adj.black', 'adj.gamma']), true);
  assert.strictEqual(B.hasKeyOrMod({}, ['a']), false);
  assert.strictEqual(B.hasKeyOrMod(null, ['a']), false);
});

test('Einbau: Vorschau-Signatur ignoriert nur den eigenen Wert', () => {
  const clone = o => JSON.parse(JSON.stringify(o));
  const setPath = (o, p, v) => { const k = p.split('.'); let c = o; for (let i = 0; i < k.length - 1; i++) c = c[k[i]]; c[k[k.length - 1]] = v; };
  const a = { style: { px: 3, mode: 'raster' }, adj: { contrast: 0 } }, b = clone(a); b.style.px = 17;
  assert.strictEqual(B.sameKey(a, 'style.px', clone, setPath), B.sameKey(b, 'style.px', clone, setPath));
  const c = clone(a); c.adj.contrast = 5;
  assert.notStrictEqual(B.sameKey(a, 'style.px', clone, setPath), B.sameKey(c, 'style.px', clone, setPath));
  assert.strictEqual(a.style.px, 3, 'Eingabe bleibt unveraendert');
});

test('Einbau: Dateien eingetragen (index.html, csproj, Scanner), ctl.css vor calm.css', () => {
  const html = read('index.html'), proj = read('desktop/DotLab.csproj');
  for (const f of ['ctlstrip.js', 'ctlxy.js', 'ctlhist.js', 'ctlbind.js']) {
    assert.ok(html.includes('src="' + f + '"'), f + ' in index.html'); assert.ok(proj.includes('..\\' + f), f + ' in csproj');
    assert.ok(read('tools/wordscan.js').includes("'" + f + "'"), f + ' in wordscan');
  }
  assert.ok(proj.includes('..\\ctl.css') && read('tools/cssscan.js').includes("'ctl.css'"));
  const links = html.match(/<link rel="stylesheet" href="[^"]+">/g).map(l => l.match(/href="([^"]+)"/)[1]);
  assert.ok(links.indexOf('ctl.css') > -1 && links.indexOf('ctl.css') < links.indexOf('calm.css'));
  assert.strictEqual(links[links.length - 1], 'calm.css');
  /* Reihenfolge der Skripte: Module vor ctlbind vor app.js */
  const o = f => html.indexOf('src="' + f + '"');
  assert.ok(o('ctlstrip.js') < o('ctlbind.js') && o('ctlxy.js') < o('ctlbind.js') && o('ctlhist.js') < o('ctlbind.js') && o('ctlbind.js') < o('app.js'));
});

test('Einbau: ctl.css nutzt nur Tokens (keine festen Farben)', () => {
  const css = read('ctl.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css) && !/rgba?\(/.test(css) && !/gradient/.test(css));
});
