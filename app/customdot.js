'use strict';
/* DOT LAB - Phase 5 I7: Eigene Rasterpunkte und Matrizen zeichnen (window.DotCustom).
   Zwei Dinge, die der Nutzer selbst zeichnet und die mit dem Stil gespeichert werden:
   1. Eigene Matrix  S.style.matrix = { n, data }   n = 4 | 8 | 16, data = n*n Schwellwerte 0..1 (Zeile fuer Zeile).
      Algorithmus "custom" im Raster: ein Bildpunkt wird hell, wenn seine Helligkeit ueber dem Schwellwert der Zelle liegt
      (genau wie bei Bayer; die Matrix wiederholt sich im Raster mit der Periode n). null = Bayer 8x8.
   2. Eigene Punktform  S.style.ht.custom = { n: 64, data }   Alphamaske 64x64 (lauflaengenkodiert, base64). Form "custom" im Halftone.
      Fuer den Shader wird die Maske in ein vorzeichenbehaftetes Distanzfeld umgerechnet (scharfe Kanten in jeder Groesse, Weichheit
      und Rauheit des Halftones wirken wie bei den eingebauten Formen). null = Kreis.
   Teil 1 (rein, ohne DOM/GL, per Node testbar): Matrix, Maske, Distanzfeld, Umriss fuer SVG.
   Teil 2 (Browser): Karten fuer die Seitenleiste und die Zeichenfenster (dialog). */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B4: Node-Tests */
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const SIZES = [4, 8, 16], DEF_N = 8, SN = 64, SPREAD = 16;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);

  /* ---------- Teil 1: Matrix ---------- */
  /* Wert auf 8 Bit runden (so liest ihn der Shader) und mit 4 Nachkommastellen speichern: stabil beim erneuten Normalisieren */
  const q8 = v => +(Math.round(clamp(+v || 0, 0, 1) * 255) / 255).toFixed(4);
  /* Bayer-Matrix exakt wie bayer() im Shader (Bits verschraenkt); Werte (v+0,5)/n^2 */
  function bayer(n) {
    const lev = Math.round(Math.log2(n)), out = new Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let v = 0; const sy = n - 1 - y;   // Zeile 0 liegt oben im Bild, der Shader zaehlt von unten
      for (let i = 0; i < lev; i++) { const xi = (x >> i) & 1, yi = (sy >> i) & 1; v = v * 4 + 2 * (xi ^ yi) + yi; }
      out[y * n + x] = q8((v + 0.5) / (1 << (2 * lev)));
    }
    return out;
  }
  const defaultMatrix = n => { n = SIZES.includes(n) ? n : DEF_N; return { n, data: bayer(n) }; };
  /* beliebige Eingabe -> gueltige Matrix (neues Objekt). Ungueltig -> Bayer mit der passenden Groesse */
  function normalizeMatrix(m) {
    if (!isObj(m) || !Array.isArray(m.data)) return defaultMatrix();
    let n = +m.n;
    if (!SIZES.includes(n)) { const g = Math.round(Math.sqrt(m.data.length)); n = SIZES.includes(g) ? g : DEF_N; }
    if (m.data.length !== n * n) return defaultMatrix(n);
    return { n, data: m.data.map(q8) };
  }
  const matrixKey = m => (isObj(m) && Array.isArray(m.data) ? m.n + ':' + m.data.join(',') : 'bayer8');
  /* RGBA-Bytes fuer die Textur (r = g = b = Schwellwert * 255) */
  function matrixBytes(m) {
    const k = normalizeMatrix(m), out = new Uint8Array(k.n * k.n * 4);
    k.data.forEach((v, i) => { const b = Math.round(v * 255); out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = b; out[i * 4 + 3] = 255; });
    return out;
  }
  const isBayer = m => { const b = bayer(m.n); return m.data.every((v, i) => Math.abs(v - b[i]) < 0.003); };
  /* andere Groesse: Bayer bleibt Bayer, sonst naechster Nachbar */
  function resizeMatrix(m, n2) {
    const k = normalizeMatrix(m);
    if (!SIZES.includes(n2) || n2 === k.n) return k;
    if (isBayer(k)) return defaultMatrix(n2);
    const out = new Array(n2 * n2);
    for (let y = 0; y < n2; y++) for (let x = 0; x < n2; x++) out[y * n2 + x] = k.data[Math.floor(y * k.n / n2) * k.n + Math.floor(x * k.n / n2)];
    return { n: n2, data: out };
  }
  function rng(seed) { let a = (seed | 0) + 0x6D2B79F5; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  /* Zufall mit festem Startwert: jede Schwelle kommt genau einmal vor (gleichmaessige Verteilung) */
  function randomMatrix(n, seed) {
    n = SIZES.includes(n) ? n : DEF_N;
    const N = n * n, idx = Array.from({ length: N }, (_, i) => i), r = rng(seed == null ? 1 : seed);
    for (let i = N - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = idx[i]; idx[i] = idx[j]; idx[j] = t; }
    return { n, data: idx.map(p => q8((p + 0.5) / N)) };
  }
  const invertMatrix = m => { const k = normalizeMatrix(m); return { n: k.n, data: k.data.map(v => q8(1 - v)) }; };
  const clearMatrix = n => { n = SIZES.includes(n) ? n : DEF_N; return { n, data: new Array(n * n).fill(q8(0.5)) }; };
  /* Zelle (Index) setzen bzw. um delta aendern; Rueckgabe: neuer Wert */
  function setCell(m, i, v) { if (i < 0 || i >= m.data.length) return null; m.data[i] = q8(v); return m.data[i]; }
  function stepCell(m, i, d) { return i < 0 || i >= m.data.length ? null : setCell(m, i, m.data[i] + d); }
  /* welche Zellen sind bei konstanter Grauflaeche g gesetzt (hell)? Gleiche Regel wie im Shader: g > Schwelle */
  const litCells = (m, g) => normalizeMatrix(m).data.map(v => (g > v ? 1 : 0));

  /* ---------- Teil 1: Punktform ---------- */
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  function b64enc(u) {
    let s = '';
    for (let i = 0; i < u.length; i += 3) {
      const n = (u[i] << 16) | ((u[i + 1] || 0) << 8) | (u[i + 2] || 0);
      s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < u.length ? B64[(n >> 6) & 63] : '=') + (i + 2 < u.length ? B64[n & 63] : '=');
    }
    return s;
  }
  function b64dec(s) {
    const clean = String(s).replace(/=+$/, ''), out = [];
    let acc = 0, bits = 0;
    for (let i = 0; i < clean.length; i++) {
      const v = B64.indexOf(clean[i]); if (v < 0) return null;
      acc = (acc << 6) | v; bits += 6;
      if (bits >= 8) { bits -= 8; out.push((acc >> bits) & 255); acc &= (1 << bits) - 1; }
    }
    return Uint8Array.from(out);
  }
  /* Lauflaengen (Anzahl 1..255, Wert) -> base64 */
  function rleEnc(a) {
    const o = [];
    for (let i = 0; i < a.length;) { let j = i + 1; while (j < a.length && a[j] === a[i] && j - i < 255) j++; o.push(j - i, a[i]); i = j; }
    return b64enc(Uint8Array.from(o));
  }
  function rleDec(s, total) {
    const p = b64dec(s); if (!p || p.length % 2) return null;
    const out = new Uint8Array(total); let k = 0;
    for (let i = 0; i < p.length; i += 2) { if (!p[i] || k + p[i] > total) return null; out.fill(p[i + 1], k, k + p[i]); k += p[i]; }
    return k === total ? out : null;
  }
  function presetShape(kind) {
    const a = new Uint8Array(SN * SN), c = SN / 2;
    for (let y = 0; y < SN; y++) for (let x = 0; x < SN; x++) {
      const dx = x + 0.5 - c, dy = y + 0.5 - c;
      const on = kind === 'diamond' ? Math.abs(dx) + Math.abs(dy) <= c - 0.5 : Math.hypot(dx, dy) <= c - 0.5;
      a[y * SN + x] = on ? 255 : 0;
    }
    return a;
  }
  const shapeFromBytes = a => ({ n: SN, data: rleEnc(a) });
  const isShape = s => isObj(s) && s.n === SN && typeof s.data === 'string' && !!rleDec(s.data, SN * SN);
  /* gueltige Form -> Bytes (Kopie), sonst Kreis */
  const shapeBytes = s => (isObj(s) && s.n === SN && typeof s.data === 'string' && rleDec(s.data, SN * SN)) || presetShape('circle');
  const normalizeShape = s => (isShape(s) ? { n: SN, data: s.data } : shapeFromBytes(presetShape('circle')));
  const shapeKey = s => (isObj(s) && typeof s.data === 'string' ? s.data : 'circle');
  const shapeEmpty = a => { for (let i = 0; i < a.length; i++) if (a[i] >= 128) return false; return true; };
  const invertShape = a => a.map(v => (v >= 128 ? 0 : 255));
  /* Spiegelpunkte zu (x, y): mode 'lr' | 'ud' | 'quad' | 'none' (Mittelpunkte der Pixel: x -> n-1-x) */
  function symPoints(x, y, mode) {
    const X = SN - 1 - x, Y = SN - 1 - y;
    if (mode === 'lr') return [[x, y], [X, y]];
    if (mode === 'ud') return [[x, y], [x, Y]];
    if (mode === 'quad') return [[x, y], [X, y], [x, Y], [X, Y]];
    return [[x, y]];
  }
  /* runder Pinsel mit Durchmesser d (in Pixeln) an Pixel (x, y); value 255 = malen, 0 = radieren. Rueckgabe: Anzahl geaenderter Pixel */
  function stamp(a, x, y, d, value, mode) {
    let ch = 0; const r = Math.max(0.5, d / 2), R = Math.ceil(r);
    for (const p of symPoints(x, y, mode))
      for (let yy = p[1] - R; yy <= p[1] + R; yy++) for (let xx = p[0] - R; xx <= p[0] + R; xx++) {
        if (xx < 0 || yy < 0 || xx >= SN || yy >= SN || Math.hypot(xx - p[0], yy - p[1]) > r) continue;
        if (a[yy * SN + xx] !== value) { a[yy * SN + xx] = value; ch++; }
      }
    return ch;
  }
  /* Linie von (x0,y0) nach (x1,y1) mit dem Pinsel */
  function strokeLine(a, x0, y0, x1, y1, d, value, mode) {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))); let ch = 0;
    for (let i = 0; i <= steps; i++) ch += stamp(a, Math.round(x0 + (x1 - x0) * i / steps), Math.round(y0 + (y1 - y0) * i / steps), d, value, mode);
    return ch;
  }

  /* exaktes Distanzfeld (Felzenszwalb): f[i] = 0 in der Menge, sonst gross; Ergebnis = quadrierter Abstand zur Menge */
  const BIG = 1e20;
  function edt1(f, n, d, v, z) {
    let k = 0; v[0] = 0; z[0] = -BIG; z[1] = BIG;
    for (let q = 1; q < n; q++) {
      let s;
      for (;;) { const p = v[k]; s = ((f[q] + q * q) - (f[p] + p * p)) / (2 * q - 2 * p); if (s <= z[k]) k--; else break; }
      k++; v[k] = q; z[k] = s; z[k + 1] = BIG;
    }
    k = 0;
    for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + f[v[k]]; }
  }
  function edt2(f, P) {
    const g = new Float64Array(P * P), col = new Float64Array(P), dd = new Float64Array(P), v = new Int32Array(P), z = new Float64Array(P + 1);
    for (let x = 0; x < P; x++) { for (let y = 0; y < P; y++) col[y] = f[y * P + x]; edt1(col, P, dd, v, z); for (let y = 0; y < P; y++) g[y * P + x] = dd[y]; }
    for (let y = 0; y < P; y++) { for (let x = 0; x < P; x++) col[x] = g[y * P + x]; edt1(col, P, dd, v, z); for (let x = 0; x < P; x++) g[y * P + x] = dd[x]; }
    return g;
  }
  /* Alphamaske (64x64, >= 128 = innen) -> RGBA-Bytes eines Distanzfelds: 0,5 = Kante, > 0,5 = ausserhalb, +-SPREAD Pixel = voller Bereich.
     Ausserhalb der Zeichenflaeche gilt als leer. */
  function sdfBytes(a) {
    const P = SN + 2, inF = new Float64Array(P * P).fill(BIG), outF = new Float64Array(P * P).fill(0);
    for (let y = 0; y < SN; y++) for (let x = 0; x < SN; x++) {
      const i = (y + 1) * P + x + 1;
      if (a[y * SN + x] >= 128) { inF[i] = 0; outF[i] = BIG; }
    }
    const dOut = edt2(inF, P), dIn = edt2(outF, P), out = new Uint8Array(SN * SN * 4);
    for (let y = 0; y < SN; y++) for (let x = 0; x < SN; x++) {
      const i = (y + 1) * P + x + 1, inside = a[y * SN + x] >= 128;
      const sd = inside ? -(Math.sqrt(dIn[i]) - 0.5) : Math.sqrt(dOut[i]) - 0.5;
      const b = Math.round(clamp(0.5 + sd / (2 * SPREAD), 0, 1) * 255), o = (y * SN + x) * 4;
      out[o] = out[o + 1] = out[o + 2] = b; out[o + 3] = 255;
    }
    return out;
  }

  /* Umriss der Maske fuer SVG: Marching Squares, Schleifen in Einheitskoordinaten (-0,5 .. 0,5; y nach unten), vereinfacht. */
  const CASE_SEG = { 1: [['L', 'T']], 2: [['T', 'R']], 3: [['L', 'R']], 4: [['R', 'B']], 5: [['L', 'T'], ['R', 'B']], 6: [['T', 'B']], 7: [['L', 'B']], 8: [['L', 'B']], 9: [['T', 'B']], 10: [['T', 'R'], ['L', 'B']], 11: [['R', 'B']], 12: [['L', 'R']], 13: [['T', 'R']], 14: [['L', 'T']] };
  function rdp(pts, eps) {
    if (pts.length < 3) return pts;
    const a = pts[0], b = pts[pts.length - 1], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1e-9;
    let mi = -1, md = 0;
    for (let i = 1; i < pts.length - 1; i++) { const dd = Math.abs((pts[i][0] - a[0]) * dy - (pts[i][1] - a[1]) * dx) / L; if (dd > md) { md = dd; mi = i; } }
    if (md <= eps) return [a, b];
    return rdp(pts.slice(0, mi + 1), eps).slice(0, -1).concat(rdp(pts.slice(mi), eps));
  }
  function traceLoops(a, eps) {
    eps = eps == null ? 0.45 : eps;
    const f = (x, y) => (x < 0 || y < 0 || x >= SN || y >= SN ? 0 : a[y * SN + x] >= 128 ? 1 : 0);
    const adj = new Map(), key = (X, Y) => X + ',' + Y;
    const link = (p, q) => { for (const [u, w] of [[p, q], [q, p]]) { const k = key(u[0], u[1]); if (!adj.has(k)) adj.set(k, { p: u, n: [] }); adj.get(k).n.push(w); } };
    for (let y = -1; y < SN; y++) for (let x = -1; x < SN; x++) {
      const c = f(x, y) | (f(x + 1, y) << 1) | (f(x + 1, y + 1) << 2) | (f(x, y + 1) << 3), segs = CASE_SEG[c];
      if (!segs) continue;
      const node = { T: [2 * x + 1, 2 * y], R: [2 * x + 2, 2 * y + 1], B: [2 * x + 1, 2 * y + 2], L: [2 * x, 2 * y + 1] };
      for (const s of segs) link(node[s[0]], node[s[1]]);
    }
    const seen = new Set(), loops = [];
    for (const [k0, e0] of adj) {
      if (seen.has(k0)) continue;
      const pts = []; let cur = e0.p, prev = null, guard = 0;
      for (;;) {
        const k = key(cur[0], cur[1]); if (seen.has(k)) break;
        seen.add(k); pts.push(cur);
        const nx = adj.get(k).n.find(q => !prev || key(q[0], q[1]) !== key(prev[0], prev[1])) || adj.get(k).n[0];
        prev = cur; cur = nx; if (++guard > 20000) break;
      }
      if (pts.length < 3) continue;
      const mp = pts.map(p => [p[0] / 2 + 0.5, p[1] / 2 + 0.5]);
      let fj = 0, fd = -1;   // geschlossene Schleife: am entferntesten Punkt teilen, beide Haelften vereinfachen
      for (let i = 1; i < mp.length; i++) { const dd = Math.hypot(mp[i][0] - mp[0][0], mp[i][1] - mp[0][1]); if (dd > fd) { fd = dd; fj = i; } }
      const simp = rdp(mp.slice(0, fj + 1), eps).slice(0, -1).concat(rdp(mp.slice(fj).concat([mp[0]]), eps).slice(0, -1));
      if (simp.length < 3) continue;
      let ar = 0; for (let i = 0; i < simp.length; i++) { const p = simp[i], q = simp[(i + 1) % simp.length]; ar += p[0] * q[1] - q[0] * p[1]; }
      if (Math.abs(ar) / 2 < 1) continue;
      loops.push(simp.map(p => [+(p[0] / SN - 0.5).toFixed(4), +(p[1] / SN - 0.5).toFixed(4)]));
    }
    return loops;
  }
  /* SVG-Pfad (Einheitsquadrat -0,5..0,5) aus den Schleifen */
  const loopsPath = loops => loops.map(l => 'M' + l.map(p => p[0] + ' ' + p[1]).join('L') + 'Z').join('');

  const API = { SIZES, SN, SPREAD, DEF_N, q8, bayer, defaultMatrix, normalizeMatrix, matrixKey, matrixBytes, isBayer, resizeMatrix, randomMatrix, invertMatrix, clearMatrix, setCell, stepCell, litCells,
    b64enc, b64dec, rleEnc, rleDec, presetShape, shapeFromBytes, isShape, shapeBytes, normalizeShape, shapeKey, shapeEmpty, invertShape, symPoints, stamp, strokeLine, sdfBytes, traceLoops, loopsPath };

  /* ---------- Teil 2: Oberflaeche ---------- */
  let uidN = 0;
  const cssv = (n, d) => { try { return getComputedStyle(document.documentElement).getPropertyValue(n).trim() || d; } catch (e) { return d; } };
  const parseCol = s => { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = '#000'; c.fillStyle = s; const v = c.fillStyle; c.fillStyle = v; c.fillRect(0, 0, 1, 1); const d = c.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; };
  const pct = v => Math.round(v * 100) + ' %';

  function openDialog(ctx, title, build) {
    const h = ctx.h, opener = document.activeElement;
    const dlg = h('dialog', { class: 'cd-dlg', 'aria-label': title });
    const body = h('div', { class: 'cd-b' });
    dlg.append(h('div', { class: 'cd-h' }, h('b', { text: title }), h('button', { type: 'button', class: 'x', 'aria-label': tr('Schließen'), text: '×', onclick: () => dlg.close() })), body);
    document.body.append(dlg);
    dlg.addEventListener('keydown', e => { if (e.key !== 'Escape') e.stopPropagation(); });   // App-Tastenkuerzel ruhen, solange das Fenster offen ist
    dlg.addEventListener('mousedown', e => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('close', () => { dlg.remove(); if (ctx.closed) ctx.closed(); if (opener && opener.isConnected && opener.focus) opener.focus(); });
    build(body, dlg);
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
    return dlg;
  }
  const slider = (ctx, lab, min, max, step, val, fmt, on) => {
    const h = ctx.h, id = 'cd' + (uidN++), inp = h('input', { type: 'range', id, min, max, step, value: val, 'aria-label': lab }), out = h('output', { for: id, text: fmt(val) });
    inp.addEventListener('input', () => { out.textContent = fmt(+inp.value); on(+inp.value); });
    return { row: h('div', { class: 'row' }, h('label', { for: id, text: lab }), out, h('div', { class: 'sl plain' }, inp)), inp, out };
  };
  const segCtl = (ctx, lab, opts, cur, on) => {
    const h = ctx.h, wrap = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': lab });
    opts.forEach(o => {
      const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(o[0] === cur), text: o[1] });
      b.addEventListener('click', () => { wrap.querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', 'false')); b.setAttribute('aria-checked', 'true'); on(o[0]); });
      wrap.append(b);
    });
    return wrap;
  };

  /* Vorschau-Kachel der Matrix (Graustufen, 3x3 Wiederholungen) */
  function drawMatrixTiles(cv, m) {
    const n = m.n, W = n * 3, ctx = cv.getContext('2d'); cv.width = W; cv.height = W;
    const im = ctx.createImageData(W, W);
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const g = Math.round(m.data[(y % n) * n + (x % n)] * 255), o = (y * W + x) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = g; im.data[o + 3] = 255; }
    ctx.putImageData(im, 0, 0);
  }
  /* Vorschau: Helligkeitsverlauf von dunkel nach hell, durch die Matrix gerastert (hell = Papier, dunkel = Tinte) */
  function drawMatrixRamp(cv, m) {
    const W = 64, H = 16, ctx = cv.getContext('2d'), ink = parseCol(cssv('--ink', '#141210')), pap = parseCol(cssv('--paper', '#efeae0')); cv.width = W; cv.height = H;
    const im = ctx.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const on = (x + 0.5) / W > m.data[(y % m.n) * m.n + (x % m.n)], c = on ? pap : ink, o = (y * W + x) * 4; im.data[o] = c[0]; im.data[o + 1] = c[1]; im.data[o + 2] = c[2]; im.data[o + 3] = 255; }
    ctx.putImageData(im, 0, 0);
  }
  function drawMask(cv, a, ink, bg) {
    const ctx = cv.getContext('2d'); cv.width = SN; cv.height = SN;
    const im = ctx.createImageData(SN, SN);
    for (let i = 0; i < SN * SN; i++) { const on = a[i] >= 128, c = on ? ink : bg, o = i * 4; im.data[o] = c[0]; im.data[o + 1] = c[1]; im.data[o + 2] = c[2]; im.data[o + 3] = on || bg ? 255 : 0; }
    ctx.putImageData(im, 0, 0);
  }

  /* ----- Matrix-Zeichenfenster ----- */
  function openMatrix(style, ctx) {
    const h = ctx.h;
    return openDialog(ctx, tr('Eigene Matrix'), (body, dlg) => {
      let m = normalizeMatrix(style.matrix), tool = 'paint', val = 0.5, step = 0.1, seed = 1, cur = 0, drag = null, cells = [];
      style.matrix = m;
      const hintEl = h('p', { class: 'hint', id: 'cdh' + uidN, text: '' });
      const setHint = () => { hintEl.textContent = tool === 'paint' ? tr('Malen: Klick oder Ziehen setzt den Wert. Rechtsklick oder Alt setzt auf 50 %.') : tr('Stufen: Klick erhöht, Rechtsklick oder Alt senkt. Ziehen geht über mehrere Zellen.'); };
      const tiles = h('canvas', { class: 'cd-prev', width: 24, height: 24, 'aria-label': tr('Vorschau: Matrix als Graustufen-Kacheln') });
      const ramp = h('canvas', { class: 'cd-prev wide', width: 64, height: 16, 'aria-label': tr('Vorschau: Verlauf durch die Matrix') });
      const changed = () => { drawMatrixTiles(tiles, m); drawMatrixRamp(ramp, m); ctx.changed(); };
      const paintEl = (i) => {
        const el = cells[i]; if (!el) return;
        const v = m.data[i]; el.style.setProperty('--v', v); el.style.setProperty('--vi', v > 0.5 ? 'var(--black)' : 'var(--white)');
        if (m.n <= 8) el.textContent = Math.round(v * 100);
        el.setAttribute('aria-label', tr('Zeile {r}, Spalte {c}: {v}', { r: Math.floor(i / m.n) + 1, c: i % m.n + 1, v: pct(v) }));
      };
      const grid = h('div', { class: 'cd-mgrid', role: 'grid', 'aria-label': tr('Schwellwerte der Matrix'), 'aria-describedby': hintEl.id });
      const build = () => {
        grid.textContent = ''; cells = []; grid.style.setProperty('--n', m.n); cur = clamp(cur, 0, m.n * m.n - 1);
        for (let y = 0; y < m.n; y++) {
          const row = h('div', { class: 'cd-mrow', role: 'row' });
          for (let x = 0; x < m.n; x++) { const i = y * m.n + x, c = h('div', { class: 'cd-cell', role: 'gridcell', tabindex: i === cur ? 0 : -1, 'data-i': i }); cells.push(c); row.append(c); }
          grid.append(row);
        }
        for (let i = 0; i < cells.length; i++) paintEl(i);
        changed();
      };
      const apply = (i, lower) => {
        if (i < 0) return;
        const before = m.data[i];
        if (tool === 'paint') setCell(m, i, lower ? 0.5 : val); else stepCell(m, i, lower ? -step : step);
        if (m.data[i] !== before) { paintEl(i); changed(); }
      };
      const cellAt = e => { const el = document.elementFromPoint(e.clientX, e.clientY), c = el && el.closest && el.closest('.cd-cell'); return c && grid.contains(c) ? +c.dataset.i : -1; };
      const focusCell = i => { cur = clamp(i, 0, m.n * m.n - 1); cells.forEach((c, k) => { c.tabIndex = k === cur ? 0 : -1; }); cells[cur].focus(); };
      grid.addEventListener('pointerdown', e => {
        const i = cellAt(e); if (i < 0) return;
        e.preventDefault(); try { grid.setPointerCapture(e.pointerId); } catch (x) { /* egal */ }
        drag = { lower: e.button === 2 || e.altKey, last: i }; focusCell(i); apply(i, drag.lower);
      });
      grid.addEventListener('pointermove', e => { if (!drag) return; const i = cellAt(e); if (i >= 0 && i !== drag.last) { drag.last = i; apply(i, drag.lower); } });
      const end = () => { drag = null; };
      grid.addEventListener('pointerup', end); grid.addEventListener('pointercancel', end);
      grid.addEventListener('contextmenu', e => e.preventDefault());
      grid.addEventListener('keydown', e => {
        const n = m.n, x = cur % n, y = Math.floor(cur / n); let t = null;
        if (e.key === 'ArrowRight') t = y * n + Math.min(n - 1, x + 1); else if (e.key === 'ArrowLeft') t = y * n + Math.max(0, x - 1);
        else if (e.key === 'ArrowDown') t = Math.min(n - 1, y + 1) * n + x; else if (e.key === 'ArrowUp') t = Math.max(0, y - 1) * n + x;
        else if (e.key === 'Home') t = y * n; else if (e.key === 'End') t = y * n + n - 1;
        if (t != null) { e.preventDefault(); focusCell(t); return; }
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); apply(cur, e.shiftKey); }
        else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); const b = m.data[cur]; setCell(m, cur, 0.5); if (m.data[cur] !== b) { paintEl(cur); changed(); } }
        else if (e.key === 'PageUp' || e.key === 'PageDown') { e.preventDefault(); const b = m.data[cur]; stepCell(m, cur, e.key === 'PageUp' ? step : -step); if (m.data[cur] !== b) { paintEl(cur); changed(); } }
      });
      const replace = nm => { m = nm; style.matrix = m; build(); };
      const sizes = segCtl(ctx, tr('Größe'), SIZES.map(n => [n, n + '×' + n]), m.n, n => replace(resizeMatrix(m, n)));
      const tools = segCtl(ctx, tr('Werkzeug'), [['paint', tr('Malen')], ['step', tr('Stufen')]], tool, t => { tool = t; setHint(); valRow.row.hidden = t !== 'paint'; stepRow.row.hidden = t === 'paint'; });
      const valRow = slider(ctx, tr('Wert'), 0, 1, 0.01, val, pct, v => { val = v; });
      const stepRow = slider(ctx, tr('Schritt'), 0.01, 0.5, 0.01, step, pct, v => { step = v; }); stepRow.row.hidden = true;
      const seedIn = h('input', { type: 'number', min: 0, max: 9999, step: 1, value: seed, 'aria-label': tr('Startwert für Zufall'), class: 'cd-seed' });
      seedIn.addEventListener('change', () => { seed = clamp(Math.round(+seedIn.value || 0), 0, 9999); seedIn.value = seed; });
      const acts = h('div', { class: 'btns' },
        ctx.btn(tr('Bayer laden'), () => replace(defaultMatrix(m.n)), 'small', tr('Standardmatrix mit dieser Größe')),
        ctx.btn(tr('Zufall'), () => { replace(randomMatrix(m.n, seed)); seed = Math.min(9999, seed + 1); seedIn.value = seed; }, 'small', tr('Zufällige Anordnung mit dem Startwert; danach zählt der Startwert hoch')),
        ctx.btn(tr('Umkehren'), () => replace(invertMatrix(m)), 'small', tr('Hell und dunkel vertauschen')),
        ctx.btn(tr('Leeren'), () => replace(clearMatrix(m.n)), 'small', tr('Alle Zellen auf 50 %')));
      body.append(h('div', { class: 'row cd-r2' }, h('label', { text: tr('Größe') }), sizes), h('div', { class: 'row cd-r2' }, h('label', { text: tr('Werkzeug') }), tools), valRow.row, stepRow.row, hintEl, grid, acts,
        h('div', { class: 'cd-prevs' }, h('figure', {}, tiles, h('figcaption', { text: tr('Kacheln') })), h('figure', {}, ramp, h('figcaption', { text: tr('Verlauf') })), h('label', { class: 'cd-seedl' }, h('span', { text: tr('Startwert') }), seedIn)),
        h('div', { class: 'btns cd-done' }, ctx.btn(tr('Fertig'), () => dlg.close(), 'primary')));
      setHint(); build();
    });
  }

  /* ----- Formen-Zeichenfeld ----- */
  function openShape(ht, ctx) {
    const h = ctx.h;
    return openDialog(ctx, tr('Eigene Punktform'), (body, dlg) => {
      let a = shapeBytes(ht.custom), tool = 'brush', size = 6, sym = 'none', cx = 32, cy = 32, drag = null, raf = 0;
      if (!ht.custom) ht.custom = shapeFromBytes(a);
      const ink = parseCol(cssv('--ink', '#141210'));
      const cv = h('canvas', { class: 'cd-draw', width: SN, height: SN, tabindex: 0, role: 'application', 'aria-label': tr('Zeichenfeld 64 mal 64. Pfeiltasten bewegen den Pinsel, Leertaste malt, Umschalt plus Pfeiltasten malt beim Gehen, Entfernen löscht.') });
      const cursor = h('div', { class: 'cd-cursor', 'aria-hidden': 'true' });
      const wrap = h('div', { class: 'cd-drawwrap' }, cv, cursor);
      const prev = h('div', { class: 'cd-prevs' });
      const pcv = [0.35, 0.65, 1].map(v => { const c = h('canvas', { class: 'cd-prev dot', width: 48, height: 48, 'aria-label': tr('Vorschau bei {v} Deckung', { v: pct(v) }) }); prev.append(h('figure', {}, c, h('figcaption', { text: pct(v) }))); return [c, v]; });
      const drawPrev = () => {
        pcv.forEach(([c, v]) => {
          const g = c.getContext('2d'); g.clearRect(0, 0, 48, 48);
          const off = document.createElement('canvas'); drawMask(off, a, ink, null);
          const side = 44 * Math.sqrt(v) ; g.imageSmoothingEnabled = true; g.drawImage(off, 24 - side / 2, 24 - side / 2, side, side);
        });
      };
      const redraw = () => { raf = 0; drawMask(cv, a, ink, null); ht.custom = shapeFromBytes(a); drawPrev(); ctx.changed(); };
      const queue = () => { if (!raf) raf = requestAnimationFrame(redraw); };
      const showCursor = () => { const s = 100 / SN; cursor.style.setProperty('--cs', (size * s) + '%'); cursor.style.left = ((cx + 0.5) * s) + '%'; cursor.style.top = ((cy + 0.5) * s) + '%'; };
      const pos = e => { const r = cv.getBoundingClientRect(); return [clamp(Math.floor((e.clientX - r.left) / r.width * SN), 0, SN - 1), clamp(Math.floor((e.clientY - r.top) / r.height * SN), 0, SN - 1)]; };
      const value = lower => ((tool === 'brush') !== !!lower ? 255 : 0);
      cv.addEventListener('pointerdown', e => {
        e.preventDefault(); cv.focus(); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* egal */ }
        const p = pos(e); cx = p[0]; cy = p[1]; drag = { v: value(e.button === 2 || e.altKey), x: cx, y: cy };
        if (stamp(a, cx, cy, size, drag.v, sym)) queue(); showCursor();
      });
      cv.addEventListener('pointermove', e => {
        const p = pos(e); cx = p[0]; cy = p[1]; showCursor();
        if (drag) { if (strokeLine(a, drag.x, drag.y, cx, cy, size, drag.v, sym)) queue(); drag.x = cx; drag.y = cy; }
      });
      const end = () => { drag = null; };
      cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
      cv.addEventListener('contextmenu', e => e.preventDefault());
      cv.addEventListener('focus', () => { wrap.classList.add('kb'); showCursor(); }); cv.addEventListener('blur', () => wrap.classList.remove('kb'));
      cv.addEventListener('pointerenter', () => wrap.classList.add('hov')); cv.addEventListener('pointerleave', () => wrap.classList.remove('hov'));
      cv.addEventListener('keydown', e => {
        const mv = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
        if (mv) {
          e.preventDefault(); const nx = clamp(cx + mv[0], 0, SN - 1), ny = clamp(cy + mv[1], 0, SN - 1);
          if (e.shiftKey && strokeLine(a, cx, cy, nx, ny, size, value(false), sym)) queue();
          cx = nx; cy = ny; showCursor();
        } else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (stamp(a, cx, cy, size, value(e.altKey), sym)) queue(); }
        else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); if (stamp(a, cx, cy, size, 0, sym)) queue(); }
      });
      const setAll = na => { a = na; queue(); };
      const tools = segCtl(ctx, tr('Werkzeug'), [['brush', tr('Pinsel')], ['eraser', tr('Radierer')]], tool, t => { tool = t; });
      const syms = segCtl(ctx, tr('Spiegeln'), [['none', tr('Aus')], ['lr', tr('Waagerecht')], ['ud', tr('Senkrecht')], ['quad', tr('4fach')]], sym, s => { sym = s; });
      const sz = slider(ctx, tr('Pinselgröße'), 1, 16, 1, size, v => v + ' px', v => { size = v; showCursor(); });
      const acts = h('div', { class: 'btns' },
        ctx.btn(tr('Kreis'), () => setAll(presetShape('circle')), 'small', tr('Vorlage Kreis')),
        ctx.btn(tr('Raute'), () => setAll(presetShape('diamond')), 'small', tr('Vorlage Raute')),
        ctx.btn(tr('Umkehren'), () => setAll(invertShape(a)), 'small', tr('Gemalt und leer vertauschen')),
        ctx.btn(tr('Leeren'), () => setAll(new Uint8Array(SN * SN)), 'small', tr('Alles löschen')));
      body.append(h('div', { class: 'row cd-r2' }, h('label', { text: tr('Werkzeug') }), tools), h('div', { class: 'row cd-r2' }, h('label', { text: tr('Spiegeln') }), syms), sz.row,
        h('p', { class: 'hint', text: tr('Rechtsklick oder Alt wirkt umgekehrt zum Werkzeug. Die Form füllt die Zelle; Größe und Deckung kommen aus dem Bild.') }),
        wrap, acts, prev, h('div', { class: 'btns cd-done' }, ctx.btn(tr('Fertig'), () => dlg.close(), 'primary')));
      drawMask(cv, a, ink, null); drawPrev(); showCursor();
    });
  }

  /* ----- Karten fuer die Seitenleiste ----- */
  /* ctx = { h, btn, changed() }. Die Karte zeigt eine kleine Vorschau und einen Knopf zum Zeichnen. */
  function matrixCard(par, style, ctx) {
    const h = ctx.h;
    if (!isObj(style.matrix)) style.matrix = defaultMatrix();
    const prev = h('canvas', { class: 'cd-thumb', width: 24, height: 24, 'aria-hidden': 'true' });
    const info = h('span', { class: 'cd-info' });
    const upd = () => { const m = normalizeMatrix(style.matrix); drawMatrixTiles(prev, m); info.textContent = m.n + '×' + m.n + (isBayer(m) ? ' · Bayer' : tr(' · eigene Werte')); };
    upd();
    const card = h('div', { class: 'cd-card' }, prev, info, ctx.btn(tr('Matrix zeichnen …'), () => openMatrix(style, Object.assign({}, ctx, { closed: upd })), 'small primary', tr('Schwellwerte der Matrix per Klick setzen')));
    par.append(card); return card;
  }
  function shapeCard(par, ht, ctx) {
    const h = ctx.h;
    if (!isObj(ht.custom)) ht.custom = shapeFromBytes(presetShape('circle'));
    const prev = h('canvas', { class: 'cd-thumb', width: SN, height: SN, 'aria-hidden': 'true' });
    const info = h('span', { class: 'cd-info' });
    const upd = () => { const a = shapeBytes(ht.custom); drawMask(prev, a, parseCol(cssv('--ink', '#141210')), null); info.textContent = shapeEmpty(a) ? tr('leer – es werden keine Punkte gezeichnet') : tr('eigene Punktform'); };
    upd();
    const card = h('div', { class: 'cd-card' }, prev, info, ctx.btn(tr('Form zeichnen …'), () => openShape(ht, Object.assign({}, ctx, { closed: upd })), 'small primary', tr('Punktform auf einem 64×64-Feld zeichnen')));
    par.append(card); return card;
  }

  Object.assign(API, { openMatrix, openShape, matrixCard, shapeCard });
  root.DotCustom = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : this);
