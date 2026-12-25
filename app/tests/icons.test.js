'use strict';
/* Stufe 13 (U18, U8): Symbolfamilie, Zwischenflaeche der Vorschau, Emoji-Pruefung */
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const Icons = require('../icons.js');
const Mip = require('../viewmip.js');
const Scan = require('../tools/emojiscan.js');

test('icons: jedes Symbol ist ein wohlgeformtes Strichsymbol im 24er-Raster', () => {
  const names = Icons.names();
  assert.ok(names.length > 60, 'Anzahl ' + names.length);
  names.forEach(n => {
    const m = Icons.markup(n);
    assert.ok(/^(<(path|circle|rect|ellipse)\b[^>]*\/>)+$/.test(m), n + ': nur path/circle/rect/ellipse, selbstschliessend');
    assert.ok(!/(stroke|fill)="(?!currentColor|none)/.test(m) || /stroke-dasharray/.test(m), n + ': keine festen Farben');
    const fills = m.match(/fill="[^"]+"/g) || [];
    fills.forEach(f => assert.ok(f === 'fill="currentColor"', n + ': ' + f));
    const nums = (m.match(/-?\d*\.?\d+/g) || []).map(Number);
    assert.ok(nums.every(v => v >= -26 && v <= 26), n + ': Zahlen im Raster');
    const s = Icons.svg(n, { size: 16 });
    assert.ok(s.includes('viewBox="0 0 24 24"') && s.includes('stroke="currentColor"') && s.includes('stroke-width="1.5"') && s.includes('aria-hidden="true"') && s.includes('fill="none"'), n);
  });
});

test('icons: Drehung und Groesse, unbekannter Name faellt auf n_other', () => {
  assert.ok(Icons.svg('arrow', { rotate: 90 }).includes('rotate(90deg)'));
  assert.ok(Icons.svg('arrow', { size: 20 }).includes('width="20"'));
  assert.ok(Icons.svg('gibtsnicht').includes(Icons.markup('n_other')));
  assert.strictEqual(Icons.node('shape'), 'n_shape');
  assert.strictEqual(Icons.node('xyz'), 'n_other');
  assert.strictEqual(Icons.node('stsrc'), 'n_source');
});

test('icons: alle im Quelltext benutzten Symbolnamen gibt es', () => {
  const files = fs.readdirSync(root).filter(f => /\.(js|html)$/.test(f) && f !== 'icons.js');
  const used = new Set();
  files.forEach(f => {
    const s = fs.readFileSync(path.join(root, f), 'utf8');
    for (const m of s.matchAll(/DotIcons\.(?:el|svg|set)\((?:[^,()]+,\s*)?'([a-z0-9_-]+)'/g)) used.add(m[1]);
    for (const m of s.matchAll(/\bic\('([a-z0-9_-]+)'/g)) used.add(m[1]);
    for (const m of s.matchAll(/data-icon="([a-z0-9_-]+)"/g)) used.add(m[1]);
  });
  assert.ok(used.size > 20, 'gefunden ' + used.size);
  used.forEach(n => { if (!/[-_]$/.test(n)) assert.ok(Icons.has(n), 'Symbol fehlt: ' + n); });
});

test('icons: Punktformen und Knotenarten sind abgedeckt', () => {
  const data = fs.readFileSync(path.join(root, 'data.js'), 'utf8');
  const blk = data.slice(data.indexOf('D.SS_SHAPES'), data.indexOf(']];', data.indexOf('D.SS_SHAPES')));
  const ids = [...blk.matchAll(/\['([a-z]+)',/g)].map(m => m[1]);
  assert.ok(ids.length >= 15, ids.join());
  ids.forEach(i => assert.ok(Icons.has('s-' + i), 'Form ohne Symbol: ' + i));
  const g = fs.readFileSync(path.join(root, 'graph.js'), 'utf8');
  const types = [...g.matchAll(/^\s*T\.([a-z]+) = \{/gm)].map(m => m[1]);
  assert.ok(types.length > 12, types.join());
  types.forEach(t => assert.ok(Icons.has('n_' + t), 'Knotenart ohne Symbol: ' + t));
});

test('viewmip: Halbierungsschritte enden genau auf der Zielgroesse, letzter Schritt unter Faktor 2', () => {
  [[1920, 1200, 998, 624], [1920, 1200, 480, 300], [1000, 800, 520, 416], [1920, 1200, 100, 63], [640, 480, 631, 473]].forEach(([w, h, tw, th]) => {
    const st = Mip.plan(w, h, tw, th), last = st[st.length - 1];
    assert.deepStrictEqual([last.w, last.h], [tw, th]);
    let pw = w, ph = h;
    st.forEach((s, i) => { if (i < st.length - 1) { assert.ok(s.w === Math.ceil(pw / 2) && s.h === Math.ceil(ph / 2)); } else { assert.ok(pw / s.w < 2.0001 && ph / s.h < 2.0001, 'letzter Faktor ' + pw / s.w); } pw = s.w; ph = s.h; });
  });
  assert.strictEqual(Mip.active(1), false); assert.strictEqual(Mip.active(0.999), false); assert.strictEqual(Mip.active(0.99), true); assert.strictEqual(Mip.active(0.52), true);
});

test('emojiscan: Dateien der Oberflaeche ohne Emoji und Symbolzeichen', () => {
  const own = ['index.html', 'toolrail.js', 'toolrail.css', 'dock.js', 'dock.css', 'original.js', 'style.css', 'app.js', 'lab.css', 'lab.js', 'stack.js', 'make.css', 'makers.js', 'makesrc.js', 'makescene.js', 'makescene10.js', 'status.js', 'status.css', 'palette.js', 'palette.css', 'stage.js', 'stage.css', 'kitui.js', 'kitui.css', 'zonesui.js', 'zonesui.css', 'zonepaint.js', 'zonepaint.css', 'forcesui.js', 'forces.css', 'weatherui.js', 'weather.css', 'impulseui.js', 'impulse.css', 'flipbook.js', 'flipbook.css', 'showreel.js', 'showreel.css', 'plakat.js', 'plakat.css', 'objedit.js', 'objedit.css', 'objeasy.js', 'objeasy.css', 'cutout.css', 'cutedit.js', 'curves.js', 'curves.css', 'colorvar.js', 'colorvar.css', 'customdot.js', 'customdot.css', 'recover.js', 'recover.css', 'undostrip.js', 'snapshots.js', 'reset.js', 'mixui.js', 'uiscale.js', 'numedit.js', 'uiaccent.js', 'fxgroups.js', 'media.js', 'errlog.js', 'icons.js', 'viewmip.js'];
  const r = Scan.run(['--only', own.join(',')]);
  assert.strictEqual(r.hits.filter(h => !h.excepted).length, 0, JSON.stringify(r.hits.slice(0, 5)));
});

test('emojiscan: erkennt Emoji, Pfeile, Dingbats und CSS-Escapes, ignoriert Kommentare', () => {
  const sc = (src, f) => Scan.scan(src, f, { all: false });
  assert.strictEqual(sc("const a = 'x ✦ y';", 'a.js').length, 1);
  assert.strictEqual(sc("const a = 'x \u{1F512} y';", 'a.js')[0].cat, 'emoji');
  assert.strictEqual(sc("const a = 'ab';  // → Kommentar", 'a.js').length, 0);
  assert.strictEqual(sc('a::after { content: "\\2715"; }', 'a.css').length, 1);
  assert.strictEqual(sc("const a = 'Preis × 2 – − · …';", 'a.js').length, 0);
});

test('viewmip: Flaechenmittel mittelt exakt (Schachbrett wird grau, Mittelwert bleibt, Fuellfarbe bleibt)', () => {
  const mk = (w, h, f) => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = f(x, y), p = (y * w + x) * 4; d[p] = d[p + 1] = d[p + 2] = v; d[p + 3] = 255; } return d; };
  const mean = (d, n) => { let s = 0; for (let i = 0; i < n; i++) s += d[i * 4]; return s / n; };
  const chk = mk(64, 64, (x, y) => ((x + y) & 1) ? 255 : 0);
  [[32, 32], [21, 21], [13, 17], [40, 40]].forEach(([tw, th]) => {
    const r = Mip.box(chk, 64, 64, tw, th);
    let mx = 0; for (let i = 0; i < tw * th; i++) mx = Math.max(mx, Math.abs(r[i * 4] - 127.5));
    if (tw <= 32) assert.ok(mx < 45, tw + 'x' + th + ' Abweichung ' + mx);   // kein Schachbrett mehr (bei Teilern exakt)
    assert.ok(Math.abs(mean(r, tw * th) - 127.5) < 1.5, 'Mittelwert');
  });
  const exact = Mip.box(chk, 64, 64, 32, 32); for (let i = 0; i < 32 * 32; i++) assert.ok(Math.abs(exact[i * 4] - 127.5) <= 1);
  const flat = mk(50, 30, () => 83), f = Mip.box(flat, 50, 30, 17, 9); for (let i = 0; i < 17 * 9; i++) assert.strictEqual(f[i * 4], 83);
  const grad = mk(100, 4, x => x * 2), g = Mip.box(grad, 100, 4, 10, 1); assert.ok(Math.abs(g[0] - 9) <= 1 && Math.abs(g[9 * 4] - 189) <= 1, g[0] + ' ' + g[36]);
});
