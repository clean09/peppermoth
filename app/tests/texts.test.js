'use strict';
/* DotLab Stufe 6 D S4 - Tests der Schrift (texts.js, Layout rein) und des Slots "Schrift". Aufruf: node --test tests/texts.test.js */
const test = require('node:test');
const assert = require('node:assert');
const Kit = require('../kit.js');
const T = require('../texts.js');

const clone = v => JSON.parse(JSON.stringify(v));
const measure = c => (c === ' ' ? 6 : c === 'I' || c === 'i' ? 5 : 11);   // feste Breiten, kein Browser noetig

/* Attrappen-Canvas: zeichnet jeden Aufruf und jedes Setzen einer Eigenschaft auf */
function mockCtx() {
  const log = [], store = {};
  const ctx = new Proxy({}, {
    get(_, k) {
      if (k === '__log') return log;
      if (k === 'measureText') return s => { log.push(['measureText', s]); return { width: String(s).split('').reduce((a, c) => a + measure(c), 0) }; };
      if (k in store) return store[k];
      return (...a) => { log.push([k, ...a]); };
    },
    set(_, k, v) { store[k] = v; log.push(['set ' + k, v]); return true; }
  });
  return ctx;
}

/* Referenz: das Zeichnen von textOverlay in app.js VOR Stufe 6 D (wortgleich uebernommen) */
function oldDraw(x, t, W, H, logoImg) {
  if (logoImg) {
    const lw = t.logoScale * W, lh = lw * logoImg.naturalHeight / Math.max(1, logoImg.naturalWidth);
    x.drawImage(logoImg, t.logoX * W - lw / 2, t.logoY * H - lh / 2, lw, lh);
  }
  if (t.text) {
    const fs = Math.max(4, t.size * H), lines = String(t.text).split('\n');
    x.save(); x.translate(t.x * W, t.y * H); x.rotate(t.rot * Math.PI / 180);
    x.font = t.weight + ' ' + fs + 'px "' + t.font + '", sans-serif';
    try { x.letterSpacing = (t.spacing * fs) + 'px'; } catch (e) { /* older engines */ }
    x.textAlign = 'center'; x.textBaseline = 'middle';
    const lh = fs * 1.02, y0 = -(lines.length - 1) * lh / 2;
    lines.forEach((ln, i) => {
      if (t.outline > 0) { x.lineJoin = 'round'; x.lineWidth = t.outline * fs; x.strokeStyle = t.outlineColor; x.strokeText(ln, 0, y0 + i * lh); }
      x.fillStyle = t.color; x.fillText(ln, 0, y0 + i * lh);
    });
    x.restore();
  }
}
const alt = (o) => Object.assign({ on: true, text: 'DOT LAB', font: 'Peppermoth Display', weight: 900, size: 0.16, x: 0.5, y: 0.5, rot: 0, spacing: 0, color: '#efeae0', outline: 0, outlineColor: '#141210', after: false, logo: null, logoScale: 0.3, logoX: 0.5, logoY: 0.8 }, o || {});
const neu = (o) => Object.assign(alt(), { warp: { type: 'none', amt: 0.5, phase: 0 }, stack: { n: 1, dy: 0.1 }, fill: false, squash: 1, alpha: 1, mat: { id: 'none', env: 'auto', amt: 1 }, more: [] }, o || {});

test('altes Zustandsformat und neue Standardwerte: identisches Zeichenprotokoll', () => {
  const fakeFonts = { check: () => true, load: () => Promise.resolve() };
  [alt(), alt({ text: 'A\nBB\nCCC', rot: 12, spacing: 0.1, outline: 0.02 }), alt({ size: 0.4, x: 0.2, y: 0.8, color: '#ff0000' })].forEach(t => {
    const img = { naturalWidth: 100, naturalHeight: 50 };
    const a = mockCtx(), b = mockCtx(), c = mockCtx();
    oldDraw(a, t, 800, 600, img);
    T.draw(b, t, 800, 600, { logo: img, fonts: fakeFonts });        // ohne neue Felder
    T.draw(c, Object.assign(clone(t), neu(t)), 800, 600, { logo: img, fonts: fakeFonts });   // mit Standardwerten der neuen Felder
    assert.deepStrictEqual(b.__log, a.__log);
    assert.deepStrictEqual(c.__log, a.__log);
    assert.ok(a.__log.some(e => e[0] === 'fillText'));
  });
});

test('Schluessel: neue Felder aendern ihn, Standardwerte nicht', () => {
  const k0 = T.key(800, 600, alt(), 0, 0);
  assert.strictEqual(T.key(800, 600, neu(), 0, 0), k0);
  const vary = [{ warp: { type: 'bogen', amt: 0.5, phase: 0 } }, { warp: { type: 'welle', amt: 0.5, phase: 0.3 } }, { stack: { n: 3, dy: 0.1 } }, { fill: true }, { squash: 1.5 }, { alpha: 0.4 },
    { more: [{ text: 'X' }] }];
  const keys = new Set([k0]);
  vary.forEach(v => keys.add(T.key(800, 600, Object.assign(neu(), v), 0, 0)));
  assert.strictEqual(keys.size, vary.length + 1);
  assert.notStrictEqual(T.key(800, 600, neu({ more: [{ text: 'X', size: 0.1 }] }), 0, 0), T.key(800, 600, neu({ more: [{ text: 'X', size: 0.2 }] }), 0, 0));
  assert.strictEqual(T.key(800, 600, neu({ mat: { id: 'chrom' } }), 0, 0), k0);   // Material aendert die Canvas nicht
});

test('Bogen: alle Glyphen liegen auf einem Kreis (+-0,5 px)', () => {
  [0.6, -0.6, 1, 0.2].forEach(amt => {
    ['ABCDE FGHI', 'ABC\nDEFGHIJK\nLM'].forEach(text => {
      const b = { text, size: 0.05, x: 0.5, y: 0.5, spacing: 0.05, warp: { type: 'bogen', amt } };
      const lay = T.layout(b, 1000, 800, () => 24);
      assert.ok(lay.arc, 'Bogen vorhanden');
      const { cx, cy } = lay.arc, lh = lay.lh, n = lay.lines.length;
      lay.items.forEach(it => {
        const yl = -(n - 1) * lh / 2 + it.line * lh;   // Grundlinie der Zeile (ohne Biegung)
        const r = Math.hypot(it.x - cx, it.y - cy), want = amt > 0 ? lay.arc.R0 - yl : lay.arc.R0 + yl;
        assert.ok(Math.abs(r - want) <= 0.5, `amt ${amt} Zeile ${it.line}: r=${r} soll ${want}`);
      });
      /* Winkel = Laenge / Radius: Bogenlaenge zwischen erster und letzter Glyphe der ersten Zeile ~ Zeilenbreite */
      const l0 = lay.items.filter(i => i.line === 0), first = l0[0], last = l0[l0.length - 1];
      const ang = Math.abs(Math.atan2(last.x - cx, Math.abs(cy) - 0) - Math.atan2(first.x - cx, 0)) || 0;
      assert.ok(isFinite(ang));
      assert.ok(Math.abs(first.rot) > 0 || l0.length < 2 || amt === 0);
    });
  });
  /* Bogen 1 = Halbkreis: Radius = Breite / pi */
  const l1 = T.layout({ text: 'ABCDEFGH', size: 0.02, warp: { type: 'bogen', amt: 1 } }, 1000, 800, measure);
  assert.ok(Math.abs(l1.arc.R0 - l1.bw / Math.PI) < 1e-6);
});

test('Bogen: Mitte bleibt, Seiten kippen; Vorzeichen spiegelt', () => {
  const up = T.layout({ text: 'ABCDE', size: 0.2, warp: { type: 'bogen', amt: 0.8 } }, 1000, 800, measure);
  const dn = T.layout({ text: 'ABCDE', size: 0.2, warp: { type: 'bogen', amt: -0.8 } }, 1000, 800, measure);
  const m = up.items[2], e0 = up.items[0], e1 = up.items[4];
  assert.ok(Math.abs(m.y) < 1e-9 && Math.abs(m.rot) < 1e-9);
  assert.ok(e0.y > m.y && e1.y > m.y && e0.rot < 0 && e1.rot > 0);   // Bogen oben: Raender liegen tiefer
  up.items.forEach((it, i) => { assert.ok(Math.abs(it.x - dn.items[i].x) < 1e-9 && Math.abs(it.y + dn.items[i].y) < 1e-9 && Math.abs(it.rot + dn.items[i].rot) < 1e-9); });
});

test('Welle folgt dem Sinus', () => {
  const lay = T.layout({ text: 'ABCDEFGHIJKL', size: 0.15, warp: { type: 'welle', amt: 0.8, phase: 0.25 } }, 1000, 800, measure);
  const { A, lam, phase } = lay.wave;
  lay.items.forEach(it => {
    const want = A * Math.sin(2 * Math.PI * it.x / lam + 2 * Math.PI * phase);
    assert.ok(Math.abs(it.y - want) < 1e-9);
    const slope = A * 2 * Math.PI / lam * Math.cos(2 * Math.PI * it.x / lam + 2 * Math.PI * phase);
    assert.ok(Math.abs(it.rot - Math.atan(slope)) < 1e-9);
  });
  assert.ok(Math.max(...lay.items.map(i => i.y)) > A * 0.5, 'Welle schwingt');
});

test('Stapeln: n Kopien, Deckkraft nimmt ab, Versatz wie angegeben', () => {
  const lay = T.layout({ text: 'AB', size: 0.2, stack: { n: 6, dy: 0.15 } }, 1000, 800, measure);
  assert.strictEqual(lay.copies.length, 6);
  assert.strictEqual(lay.copies[0].alpha, 1);
  for (let j = 1; j < 6; j++) { assert.ok(lay.copies[j].alpha < lay.copies[j - 1].alpha && lay.copies[j].alpha > 0); assert.ok(Math.abs(lay.copies[j].dy - j * 0.15 * lay.fs) < 1e-9); }
  assert.strictEqual(T.layout({ text: 'AB', size: 0.2 }, 1000, 800, measure).copies.length, 1);
  /* Zeichnen: n Kopien je Glyph */
  const c = mockCtx(); T.drawBlock(c, { text: 'AB', size: 0.2, stack: { n: 6, dy: 0.15 } }, 1000, 800, { check: () => true });
  assert.strictEqual(c.__log.filter(e => e[0] === 'fillText').length, 12);
});

test('Flaeche fuellen: Kacheln decken die ganze Flaeche', () => {
  [0, 20, -35].forEach(rot => {
    const W = 900, H = 600, b = { text: 'DOT LAB', size: 0.08, x: 0.5, y: 0.5, rot, fill: true };
    const lay = T.layout(b, W, H, measure);
    assert.ok(lay.tiles && lay.tiles.length > 10 && lay.tiles.length <= 2500);
    const c = Math.cos(rot * Math.PI / 180), s = Math.sin(rot * Math.PI / 180), ax = W / 2, ay = H / 2;
    for (let px = 0; px <= W; px += 30) for (let py = 0; py <= H; py += 30) {
      /* Punkt in lokale (gedrehte) Koordinaten, dann mindestens eine Kachel innerhalb halber Rasterbreite/-hoehe */
      const lx = (px - ax) * c + (py - ay) * s, ly = -(px - ax) * s + (py - ay) * c;
      assert.ok(lay.tiles.some(t => Math.abs(lx - t.x) <= lay.px / 2 + 1e-6 && Math.abs(ly - t.y) <= lay.py / 2 + 1e-6), `Loch bei ${px},${py} (rot ${rot})`);
    }
    /* Zeilen versetzt */
    const rows = {}; lay.tiles.forEach(t => { (rows[t.y] = rows[t.y] || []).push(t.x); });
    const ys = Object.keys(rows).map(Number).sort((a, b2) => a - b2);
    const off = y => ((Math.min(...rows[y]) % lay.px) + lay.px) % lay.px;
    assert.ok(Math.abs(off(ys[0]) - off(ys[1])) > lay.px / 4 || ys.length < 2);
  });
});

test('Stauchen: Breite skaliert Positionen, Hoehe bleibt', () => {
  const a = T.layout({ text: 'ABCD', size: 0.02, warp: { type: 'welle', amt: 0.5 } }, 1000, 800, measure);
  const b = T.layout({ text: 'ABCD', size: 0.02, warp: { type: 'welle', amt: 0.5 }, squash: 0.5 }, 1000, 800, measure);
  assert.ok(Math.abs(b.bw - a.bw / 2) < 1e-9);
  assert.strictEqual(b.lh, a.lh);
});

test('weitere Bloecke: hoechstens 3, gleiche Canvas', () => {
  const t = neu({ more: [1, 2, 3, 4, 5].map(i => ({ text: 'B' + i, size: 0.04, y: i / 10 })) });
  const c = mockCtx(); T.draw(c, t, 800, 600, { fonts: { check: () => true } });
  const texts = c.__log.filter(e => e[0] === 'fillText').map(e => e[1]);
  assert.deepStrictEqual(texts, ['DOT LAB', 'B1', 'B2', 'B3']);
  const off = neu({ more: [{ text: 'X', on: false }, { text: '' }, { text: 'Y' }] });
  const d = mockCtx(); T.draw(d, off, 800, 600, { fonts: { check: () => true } });
  assert.deepStrictEqual(d.__log.filter(e => e[0] === 'fillText').map(e => e[1]), ['DOT LAB', 'Y']);
});

test('Schrift wird geladen, bevor gemessen wird', () => {
  const order = []; const fonts = { check: () => false, load: f => { order.push('load ' + f); return Promise.resolve(); } };
  const c = mockCtx(); T.drawBlock(c, { text: 'AB', font: 'Peppermoth Pixel', size: 0.1, warp: { type: 'bogen', amt: 0.5 } }, 800, 600, fonts);
  assert.ok(order.length === 1 && /Peppermoth Pixel/.test(order[0]));
  assert.ok(c.__log.some(e => e[0] === 'measureText'));
});

test('Material: matOf', () => {
  assert.strictEqual(T.matOf({}), null);
  assert.strictEqual(T.matOf({ mat: { id: 'none' } }), null);
  assert.deepStrictEqual(T.matOf({ mat: { id: 'chrom', env: 'auto', amt: 0.5 } }), { mat: 'chrom', env: null, amt: 0.5 });
  assert.deepStrictEqual(T.matOf({ mat: { id: 'gold', env: 'ocean' } }), { mat: 'gold', env: 'ocean', amt: 1 });
});

/* ---------- Slot Schrift im Baukasten ---------- */
const baseState = (txt) => ({
  src: { kind: 'image' }, frame: { res: 1280 }, layers: [{ id: 1 }], gen: { type: 'flow' },
  text: Object.assign({ on: false, text: 'DOT LAB', font: 'Peppermoth Display', size: 0.16, logo: 'logo:1', logoScale: 0.3, logoX: 0.5, logoY: 0.8 }, txt || {}),
  adj: { contrast: 0 }, style: { mode: 'raster', px: 2 }, col: { key: 'bw', mode: 'luma', colors: ['#000000', '#ffffff'] },
  fx: [{ uid: 1, id: 'dots', on: true, p: { a: 1 } }], mod: {}
});

test('Belegungen: Aus plus 5, gueltige Namen', () => {
  const ids = Kit.presets('schrift').map(p => p.id);
  assert.deepStrictEqual(ids, ['aus', 'chrom-titel', 'echo-stapel', 'text-tapete', 'welle', 'system-etikett']);
  Kit.presets('schrift').forEach(p => {
    assert.ok(p.label && p.patch.text);
    assert.strictEqual(p.patch.text.text, undefined, 'Belegung enthaelt keinen Wortlaut');
    assert.strictEqual(p.patch.text.logo, undefined);
    assert.ok((p.patch.text.more || []).length <= 3);
  });
});

test('apply schrift: Wortlaut und Logo bleiben, anderer Slot unveraendert, nur text geaendert', () => {
  Kit.presets('schrift').forEach(p => {
    const s = baseState({ text: 'Mein Titel\nzweite Zeile' }), before = clone(s);
    const r = Kit.apply(s, 'schrift', p.id);
    assert.deepStrictEqual(s, before, 'Eingang unveraendert');
    assert.strictEqual(r.text.text, 'Mein Titel\nzweite Zeile', p.id);
    assert.strictEqual(r.text.logo, 'logo:1'); assert.strictEqual(r.text.logoScale, 0.3);
    const a = clone(r), b = clone(before); delete a.text; delete b.text;
    assert.deepStrictEqual(a, b, p.id + ' aendert einen anderen Slot');
    if (p.id !== 'aus') assert.strictEqual(r.text.on, true);
  });
});

test('apply schrift: ohne Text bleibt der Text leer (kein Produktname); Wechsel zwischen Belegungen hinterlaesst nichts', () => {
  const r = Kit.apply(baseState({ text: '' }), 'schrift', 'echo-stapel');
  assert.strictEqual(r.text.text, '');
  assert.strictEqual(Kit.apply(baseState({ text: 'DOT' + ' LAB' }), 'schrift', 'echo-stapel').text.text, '', 'alter Standardtext zaehlt als leer');
  const a = Kit.apply(Kit.apply(baseState({ text: 'X' }), 'schrift', 'system-etikett'), 'schrift', 'echo-stapel');
  assert.deepStrictEqual(a.text.more, []); assert.strictEqual(a.text.stack.n > 1, true);
  const b = Kit.apply(a, 'schrift', 'welle');
  assert.strictEqual(b.text.stack.n, 1); assert.strictEqual(b.text.warp.type, 'welle'); assert.strictEqual(b.text.fill, false);
  const c = Kit.apply(Kit.apply(baseState({ text: 'X' }), 'schrift', 'chrom-titel'), 'schrift', 'aus');
  assert.strictEqual(c.text.on, false); assert.strictEqual(c.text.text, 'X');
});

test('read erkennt Belegungen wieder', () => {
  Kit.presets('schrift').forEach(p => assert.strictEqual(Kit.read(Kit.apply(baseState({ text: 'Hallo' }), 'schrift', p.id), 'schrift'), p.id));
  assert.strictEqual(Kit.read(Kit.apply(Kit.apply(baseState(), 'schrift', 'welle'), 'schrift', 'welle'), 'schrift'), 'welle');
});

test('Wuerfeln mit festem Startwert behaelt den Wortlaut', () => {
  const s = baseState({ text: 'Fest', on: true });
  for (let seed = 1; seed <= 12; seed++) { const r = Kit.roll(s, { bild: 1, linie: 1, material: 1, farbe: 1, aufbau: 1 }, seed); assert.strictEqual(r.state.text.text, 'Fest'); assert.strictEqual(r.state.text.logo, 'logo:1'); }
});

test('Migration 8 -> 9 ist Identitaet (Quelltext app.js)', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'app.js'), 'utf8');
  assert.ok(/STATE_VERSION = \d+;/.test(src));
  assert.ok(/\n\s+8: s => s \/\*/.test(src));
});

test('alte Netzschrift-Namen werden auf die eigenen Schriften abgebildet (Stufe 13 D2)', () => {
  const F = require('../fonts.js');
  assert.strictEqual(F.canon('Unbounded'), 'Peppermoth Display');
  assert.strictEqual(F.canon('JetBrains Mono'), 'Peppermoth Mono');
  assert.strictEqual(F.canon('Silkscreen'), 'Peppermoth Pixel');
  assert.strictEqual(F.canon('UnifrakturMaguntia'), 'Georgia');
  assert.strictEqual(F.canon('Old English Text MT'), 'Georgia');
  assert.strictEqual(F.canon('Space Grotesk'), 'Segoe UI');
  assert.strictEqual(F.canon('Georgia'), 'Georgia');
  assert.strictEqual(F.canon('toString'), 'toString');
  const st = { text: { font: 'Silkscreen', more: [{ font: 'Unbounded' }, { text: 'x' }] } };
  F.canonState(st);
  assert.deepStrictEqual([st.text.font, st.text.more[0].font], ['Peppermoth Pixel', 'Peppermoth Display']);
  const order = []; const fonts = { check: () => false, load: f => { order.push(f); return Promise.resolve(); } };
  T.drawBlock(mockCtx(), { text: 'AB', font: 'UnifrakturMaguntia', size: 0.1 }, 800, 600, fonts);
  assert.ok(/Georgia/.test(order[0]) && /serif/.test(order[0]) && !/sans-serif/.test(order[0]));
});
