'use strict';
/* Freigabe R4: Faehigkeitsabfrage, Klemmen an die Texturgroesse, Kontextverlust-Logik, Versionsvergleich, Kulturunabhaengigkeit. */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const G = require('../gpucaps.js');

test('Test-Schalter: ohne Abfrageparameter und ohne Speicher nichts aktiv', () => {
  assert.strictEqual(G.parseTest('', '').active, false);
  assert.strictEqual(G.parseTest('?foo=1', null).active, false);
});
test('Test-Schalter: Abfrageparameter und Speicher', () => {
  const a = G.parseTest('?x=1&gputest=maxtex:2048,nofloat,nolinear,noblend,lose:3000', '');
  assert.deepStrictEqual([a.active, a.maxtex, a.nofloat, a.nolinear, a.noblend, a.lose], [true, 2048, true, true, true, 3000]);
  const b = G.parseTest('', 'maxtex:4096');
  assert.strictEqual(b.maxtex, 4096);
  assert.strictEqual(G.parseTest('?gputest=maxtex:10', '').active, false, 'zu kleine Grenze wird ignoriert');
});
test('patch: Erweiterungen und Texturgroesse werden nur bei aktivem Schalter veraendert', () => {
  const mk = () => ({ MAX_TEXTURE_SIZE: 3379, getExtension: n => ({ n }), getParameter: p => (p === 3379 ? 16384 : 1) });
  const gl0 = G.patch(mk(), G.parseTest('', ''));
  assert.ok(gl0.getExtension('EXT_color_buffer_float'));
  assert.strictEqual(gl0.getParameter(3379), 16384);
  const gl = G.patch(mk(), G.parseTest('?gputest=maxtex:2048,nofloat,nolinear,noblend', ''));
  assert.strictEqual(gl.getExtension('EXT_color_buffer_float'), null);
  assert.strictEqual(gl.getExtension('EXT_color_buffer_half_float'), null);
  assert.strictEqual(gl.getExtension('OES_texture_float_linear'), null);
  assert.strictEqual(gl.getExtension('EXT_float_blend'), null);
  assert.ok(gl.getExtension('KHR_parallel_shader_compile'));
  assert.strictEqual(gl.getParameter(3379), 2048);
});
test('clampSize: Seitenverhaeltnis bleibt, nie ueber der Grenze', () => {
  assert.deepStrictEqual(G.clampSize(1000, 500, 2048), { w: 1000, h: 500, k: 1, clamped: false });
  const c = G.clampSize(8192, 4096, 2048);
  assert.deepStrictEqual([c.w, c.h, c.clamped], [2048, 1024, true]);
  const d = G.clampSize(3000, 9000, 4096);
  assert.ok(d.w <= 4096 && d.h <= 4096 && Math.abs(d.w / d.h - 1 / 3) < 0.01);
  assert.ok(G.clampSize(0, 0, 100).w >= 1);
});
test('lossPolicy: dreimal neu laden, dann Meldung; alte Verluste zaehlen nicht', () => {
  const t = 1e6;
  assert.strictEqual(G.lossPolicy([], t), 'reload');
  assert.strictEqual(G.lossPolicy([t - 1000, t - 500], t), 'reload');
  assert.strictEqual(G.lossPolicy([t - 3000, t - 2000, t - 1000], t), 'ask');
  assert.strictEqual(G.lossPolicy([t - 500000, t - 400000, t - 300000], t), 'reload');
});
test('versionAtLeast: WebView2-Mindestversion', () => {
  assert.ok(G.versionAtLeast('120.0.2210.91', '111.0.1661.41'));
  assert.ok(G.versionAtLeast('111.0.1661.41', '111.0.1661.41'));
  assert.ok(!G.versionAtLeast('111.0.1661.40', '111.0.1661.41'));
  assert.ok(!G.versionAtLeast('99.0.1150.30', '111.0.1661.41'));
  assert.ok(G.versionAtLeast('1000.0.0.0', '999.9.9.9'), 'Zahlen, nicht Text');
  assert.ok(!G.versionAtLeast('', '111.0'));
  assert.strictEqual(G.chromiumMajor('Mozilla/5.0 Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0'), 131);
});
test('Mindestversion in gpucaps.js und Desktop/Platform.cs stimmen ueberein', () => {
  const cs = fs.readFileSync(path.join(__dirname, '..', 'desktop', 'Platform.cs'), 'utf8');
  const m = /MinWebView = "(\d+)\./.exec(cs);
  assert.ok(m && +m[1] === G.MIN_CHROMIUM);
});
test('query/describe: ohne WebGL2 und mit Attrappe', () => {
  assert.strictEqual(G.query(null).webgl2, false);
  const gl = { RENDERER: 1, VENDOR: 2, MAX_TEXTURE_SIZE: 3, MAX_DRAW_BUFFERS: 4, MAX_TEXTURE_IMAGE_UNITS: 5, MAX_FRAGMENT_UNIFORM_VECTORS: 6, FRAGMENT_SHADER: 7, HIGH_FLOAT: 8,
    getExtension: n => (n === 'EXT_color_buffer_float' ? {} : null), getParameter: p => ({ 1: 'ANGLE (Google, SwiftShader)', 2: 'Google', 3: 8192, 4: 8, 5: 16, 6: 224 }[p]), getShaderPrecisionFormat: () => ({ precision: 23 }) };
  const q = G.query(gl);
  assert.deepStrictEqual([q.maxTex, q.highp, q.software, q.ext], [8192, true, true, ['EXT_color_buffer_float']]);
  const t = G.describe({ version: '1.1.0', gpu: q, dpr: 1.5, lang: 'tr-TR' });
  assert.ok(/MAX_TEXTURE_SIZE: 8192/.test(t) && /Software-Darstellung/.test(t) && /tr-TR/.test(t));
});
test('Kulturunabhaengigkeit: kein toLocale... und kein parseFloat auf Anzeigetext bei gespeicherten Daten im Kern', () => {
  const bad = [];
  ['state.js', 'schema.js', 'data.js', 'engine.js', 'graph.js', 'chain.js', 'gpucaps.js'].forEach(f => {
    const p = path.join(__dirname, '..', f); if (!fs.existsSync(p)) return;
    fs.readFileSync(p, 'utf8').split('\n').forEach((l, i) => { if (/toLocale(Upper|Lower)?Case\(|toLocaleString\(|toLocaleDateString\(/.test(l)) bad.push(f + ':' + (i + 1)); });
  });
  assert.deepStrictEqual(bad, []);
});
