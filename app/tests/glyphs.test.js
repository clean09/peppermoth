'use strict';
/* Stufe 6 F S6: Zeichen-Bibliothek und Erzeuger "zeichen" (glyphs.js) */
const test = require('node:test');
const assert = require('node:assert');
const LG = require('../linegen.js');
const G = require('../glyphs.js');

const W = 128, H = 96;
const json = v => JSON.stringify(v);
/* linke Haelfte dunkel, rechte hell (weicher Verlauf dazwischen) */
const lum = new Float32Array(W * H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) lum[y * W + x] = Math.min(1, Math.max(0, 0.5 + (x - W / 2) / 24)) * 0.8 + 0.1 + 0.05 * Math.sin(y * 0.5);
const input = { w: W, h: H, lum, edge: null, mask: null };
const mask = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) mask[y * W + x] = Math.hypot(x - W / 2, y - H / 2) < 30 ? 1 : 0;

test('12 Zeichen der Mischung plus 8 neue (Stufe 11 F), eindeutige Ids, Namen', () => {
  const l = G.list(); assert.strictEqual(l.length, 20);
  assert.strictEqual(G.GLYPHS.length, 12); assert.strictEqual(G.GLYPHS2.length, 8);
  assert.strictEqual(new Set(l.map(g => g.id)).size, 20);
  l.forEach(g => assert.ok(g.label));
});

test('jeder Pfad parst: Rahmen im Einheitsquadrat, Flaeche > 0, ausgewogen im Quadrat', () => {
  G.GLYPHS.forEach(g => {
    const subs = G.flatten(g.d, 10); assert.ok(subs.length >= 1, g.id);
    let x0 = 9, y0 = 9, x1 = -9, y1 = -9, area = 0;
    subs.forEach(sp => {
      assert.ok(sp.length >= 3, g.id);
      sp.forEach(([x, y]) => { assert.ok(isFinite(x) && isFinite(y), g.id); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); });
      let a = 0; for (let i = 0; i < sp.length; i++) { const p = sp[i], q = sp[(i + 1) % sp.length]; a += p[0] * q[1] - q[0] * p[1]; } area += a / 2;
    });
    assert.ok(x0 >= 0 && y0 >= 0 && x1 <= 1 && y1 <= 1, g.id + ' Rahmen ' + [x0, y0, x1, y1]);
    assert.ok(Math.abs(area) > 0.02, g.id + ' Flaeche ' + area);
    assert.ok(x1 - x0 > 0.55 && y1 - y0 > 0.4, g.id + ' fuellt das Quadrat');
    assert.ok(Math.abs((x0 + x1) / 2 - 0.5) < 0.1 && Math.abs((y0 + y1) / 2 - 0.5) < 0.1, g.id + ' zentriert');
  });
});

test('Erzeuger steht im Register', () => {
  assert.ok(LG.list().some(g => g.id === 'zeichen' && g.label === 'Zeichen'));
});

test('deterministisch je Startwert, anderer Startwert gibt andere Verteilung', () => {
  const p = { dens: 0.5, glyph: 'mix', gsize: 0.06, gwhere: 'hell' };
  const a = LG.run('zeichen', input, p, 3), b = LG.run('zeichen', input, p, 3), c = LG.run('zeichen', input, p, 4);
  assert.ok(a.length > 5); assert.strictEqual(json(a), json(b)); assert.notStrictEqual(json(a), json(c));
  assert.ok(new Set(a.map(z => z.glyph)).size > 3, 'gemischt');
  const one = LG.run('zeichen', input, Object.assign({}, p, { glyph: 'herz' }), 3);
  assert.ok(one.length && one.every(z => z.glyph === 'herz'));
});

test('keine Ueberlappung bei 3 Dichten und allen Orten', () => {
  ['hell', 'kante', 'aussen', 'innen'].forEach(where => [0.2, 0.55, 1].forEach(dens => {
    const z = LG.run('zeichen', { w: W, h: H, lum, edge: null, mask }, { dens, glyph: 'mix', gsize: 0.07, gwhere: where }, 7);
    for (let i = 0; i < z.length; i++) {
      assert.ok(z[i].x >= 0 && z[i].x <= 1 && z[i].y >= 0 && z[i].y <= 1);
      for (let j = i + 1; j < z.length; j++) {
        const d = Math.hypot((z[i].x - z[j].x) * W, (z[i].y - z[j].y) * H), rr = (z[i].r + z[j].r) * W;
        assert.ok(d >= rr - 1e-9, where + ' ' + dens + ' Abstand ' + d + ' < ' + rr);
      }
    }
  }));
});

test('Dichte waechst mit dem Regler', () => {
  const n = d => LG.run('zeichen', input, { dens: d, glyph: 'mix', gsize: 0.05, gwhere: 'aussen' }, 2).length;
  assert.ok(n(0.2) < n(0.55) && n(0.55) < n(1), [n(0.2), n(0.55), n(1)].join(','));
});

test('Dichte nach Helligkeit: helle Haelfte deutlich dichter (Verhaeltnis)', () => {
  let hell = 0, dunkel = 0;
  for (let s = 1; s <= 6; s++) LG.run('zeichen', input, { dens: 0.5, glyph: 'mix', gsize: 0.05, gwhere: 'hell' }, s).forEach(z => { if (z.x > 0.5) hell++; else dunkel++; });
  console.log('Helligkeit: hell ' + hell + ' dunkel ' + dunkel + ' Verhaeltnis ' + (hell / Math.max(1, dunkel)).toFixed(1));
  assert.ok(hell > 3 * Math.max(1, dunkel), hell + ' vs ' + dunkel);
});

test('aussen / innen folgen der Maske', () => {
  const m = { w: W, h: H, lum, edge: null, mask };
  const inside = z => mask[Math.min(H - 1, Math.floor(z.y * H)) * W + Math.min(W - 1, Math.floor(z.x * W))] >= 0.5;
  const a = LG.run('zeichen', m, { dens: 0.6, gsize: 0.05, gwhere: 'aussen' }, 1), i = LG.run('zeichen', m, { dens: 0.6, gsize: 0.05, gwhere: 'innen' }, 1);
  assert.ok(a.length && i.length);
  assert.ok(a.every(z => !inside(z))); assert.ok(i.every(inside));
});

/* ---------- Stufe 11 F, Baustein 4: acht neue Zeichen ---------- */
const crypto = require('node:crypto');
test('neue Zeichen: Pfade parsen, Rahmen im Einheitsquadrat, Flaeche > 0, zentriert, auswaehlbar', () => {
  const ids = ['kringel', 'zickzack', 'dreieck', 'kreis', 'halbkreis', 'fluegel', 'tropfen', 'sonne'];
  assert.deepStrictEqual(G.GLYPHS2.map(g => g.id), ids);
  ids.forEach(id => {
    const g = G.get(id); assert.ok(g && g.label, id);
    const subs = G.flatten(g.d, 10); assert.ok(subs.length >= 1, id);
    let x0 = 9, y0 = 9, x1 = -9, y1 = -9, area = 0;
    subs.forEach(sp => { assert.ok(sp.length >= 3, id); sp.forEach(([x, y]) => { assert.ok(isFinite(x) && isFinite(y), id); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }); let a = 0; for (let i = 0; i < sp.length; i++) { const p = sp[i], q = sp[(i + 1) % sp.length]; a += p[0] * q[1] - q[0] * p[1]; } area += Math.abs(a / 2); });
    assert.ok(x0 >= 0 && y0 >= 0 && x1 <= 1 && y1 <= 1, id + ' Rahmen ' + [x0, y0, x1, y1]);
    assert.ok(area > 0.04, id + ' Flaeche ' + area);
    assert.ok(x1 - x0 > 0.55 && y1 - y0 > 0.3, id + ' fuellt das Quadrat');
    assert.ok(Math.abs((x0 + x1) / 2 - 0.5) < 0.1 && Math.abs((y0 + y1) / 2 - 0.5) < 0.2, id + ' zentriert');
  });
  assert.ok(G.list().some(g => g.id === 'sonne'));
});

test('einzeln waehlbar: jedes neue Zeichen als glyph liefert nur dieses Zeichen', () => {
  G.GLYPHS2.forEach(g => {
    const z = LG.run('zeichen', input, { dens: 0.5, glyph: g.id, gsize: 0.07, gwhere: 'hell' }, 3);
    assert.ok(z.length > 3 && z.every(q => q.glyph === g.id), g.id);
  });
});

test('Mischung "mix" unveraendert: keine neuen Zeichen, Hash der Streuung wie vor Stufe 11 F', () => {
  const lum2 = new Float32Array(128 * 96); for (let y = 0; y < 96; y++) for (let x = 0; x < 128; x++) lum2[y * 128 + x] = 0.5 + 0.4 * Math.sin(x / 9) * Math.cos(y / 7);
  const r = [];
  ['hell', 'kante', 'aussen', 'innen'].forEach(w => [1, 3, 9].forEach(sd => r.push(G.zeichen({ w: 128, h: 96, lum: lum2, edge: null, mask: null }, { dens: 0.6, glyph: 'mix', gsize: 0.06, gwhere: w }, sd))));
  assert.strictEqual(crypto.createHash('sha1').update(JSON.stringify(r)).digest('hex').slice(0, 12), 'd4329977b579');
  const neu = new Set(G.GLYPHS2.map(g => g.id));
  r.forEach(z => z.forEach(q => assert.ok(!neu.has(q.glyph))));
});

test('Messwerte (Stufe 13 L13): echte Werte aus dem Bild, hellste und dunkelste Stelle, gleiche Eingabe gleiche Marken', () => {
  const z = LG.run('messwerte', input, { dens: 0.6 }, 3), z2 = LG.run('messwerte', input, { dens: 0.6 }, 3);
  assert.strictEqual(json(z), json(z2));
  assert.ok(z.length >= 6 && z.length <= 24, 'Anzahl ' + z.length);
  assert.ok(G.list().length === 20, 'die Zeichen-Auswahl bleibt unveraendert');
  z.forEach(m => {
    assert.strictEqual(m.glyph, 'messwert');
    const px = Math.min(W - 1, Math.floor(m.x * W)), py = Math.min(H - 1, Math.floor(m.y * H));
    assert.strictEqual(m.text, 'X' + String(Math.round((px + 0.5) / W * 1000)).padStart(4, '0') + ' Y' + String(Math.round((py + 0.5) / H * 1000)).padStart(4, '0'), 'Koordinate stimmt mit der Stelle ueberein');
    const l = +m.text2.split(' ').pop(); assert.ok(Math.abs(l - lum[py * W + px]) < 0.08, 'Helligkeit ' + m.text2);
  });
  const mx = z.find(m => /^max/.test(m.text2)), mn = z.find(m => /^min/.test(m.text2));
  assert.ok(mx && mn && mx.lum > mn.lum, 'hellste Stelle heller als dunkelste');
  for (let i = 0; i < z.length; i++) for (let j = i + 1; j < z.length; j++) assert.ok(Math.abs(z[i].x - z[j].x) * W >= 0.21 * W - 1 || Math.abs(z[i].y - z[j].y) * W >= 0.08 * W - 1, 'Etiketten ueberdecken sich nicht');
  for (let i = 0; i < z.length; i++) for (let j = i + 1; j < z.length; j++) assert.ok(Math.hypot((z[i].x - z[j].x) * W, (z[i].y - z[j].y) * H) > 4, 'Marken liegen nicht aufeinander');
  assert.strictEqual(LG.run('messwerte', { w: 4, h: 4, lum: new Float32Array(16) }, { dens: 0.5 }, 1).length, 0);
});
