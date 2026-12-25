'use strict';
/* i18n-done (Stufe 16): Erzeuger- und Reglernamen als Daten (Schluessel) auf Deutsch, englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16: Erzeuger "Auge" (id 'eye'). Meldet sich ueber DotMakers.register an (Hilfen: makeloop.js).

   Gemaltes Auge (Runde 2): Hautton um das Auge mit Lidschatten und Lidfalte, Braue aus einzelnen Haaren, Augapfel mit Schattierung unter dem Oberlid und
   zarten Aederchen in den Winkeln, Iris mit radialen Fasern, Kragenrand und dunklem Irisrand, Pupille mit Glanzpunkten, feuchter Lidrand, einzelne Wimpern.
   Schleife von 8 Sekunden: langsamer Lidschlag (die Wimpern folgen dem Oberlid), Blick und Pupille bewegen sich leicht, ein Schimmer laeuft ueber die
   Fasern. Masse in Bruchteilen der Buehnenbreite (w-Einheiten), Mitte des Auges bei (0,5; 0,889). */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const M = root.DotMakers || (typeof require !== 'undefined' ? require('./makers.js') : null);
  const L = root.DotMakeLoop || (typeof require !== 'undefined' ? require('./makeloop.js') : null);
  if (!M || !L) return;
  const { TAU, clamp, lerp, sm, fract, mix, rgba, glow } = L;

  const IRIS = {
    blue: ['#f0ffff', '#6ad4ff', '#2a74e8'], green: ['#f2ffc0', '#56e890', '#1a9060'],
    amber: ['#fff4b8', '#ffb848', '#b05a14'], violet: ['#ffe6ff', '#c88cff', '#6a38c8']
  };
  /* Lidkurven (w-Einheiten, relativ zur Mitte): Anfang, zwei Stuetzpunkte, Ende */
  const P0 = [-0.44, 0.03], P1 = [0.44, -0.04], U1 = [-0.22, -0.38], U2 = [0.22, -0.36], D1 = [-0.20, 0.20], D2 = [0.22, 0.19];
  const bez = (a, b, c, d, t) => { const u = 1 - t; return [u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]]; };
  const mixp = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
  /* Lidschlag 0 (offen) .. 1 (zu): schliesst in einer knappen Sekunde, bleibt kurz zu, oeffnet langsamer; bei Phase 0 und 1 offen */
  function blink(ph) {
    const a = 0.58, b = 0.70, c = 0.74, d = 0.88;
    if (ph <= a || ph >= d) return 0;
    if (ph < b) return sm((ph - a) / (b - a));
    if (ph <= c) return 1;
    return 1 - sm((ph - c) / (d - c));
  }

  function build(p, seed, W, H) {
    const R = M.rng(seed * 7727 + 11), up = [], lo = [], spark = [], fib = [], brow = [], vein = [];
    for (let i = 0; i < 44; i++) up.push({ j: R(), c: R(), g: R() });
    for (let i = 0; i < 16; i++) lo.push({ j: R(), c: R() });
    for (let i = 0; i < 6; i++) { const a = R() * TAU, r = 0.52 + R() * 0.2; spark.push({ x: Math.cos(a) * r * 0.95, y: Math.sin(a) * r * 0.62, s: 0.012 + R() * 0.014, ph: R() }); }
    for (let i = 0; i < 150; i++) fib.push({ a: (i + R() * 0.8) / 150 * TAU, r1: 0.04 + R() * 0.08, r2: 0.78 + R() * 0.2, w: 0.0025 + R() * 0.003, dark: R() < 0.4, o: R() });
    for (let i = 0; i < 110; i++) brow.push({ q: R(), j: R(), l: 0.035 + R() * 0.035, w: 0.003 + R() * 0.0025, c: R(), dy: R() - 0.5 });
    for (let i = 0; i < 8; i++) vein.push({ side: i % 2 ? 1 : -1, a: (R() - 0.5) * 0.9, l: 0.07 + R() * 0.08, k: R() - 0.5 });
    return { W, H, up, lo, spark, fib, brow, vein };
  }

  function draw(ctx, m, p, W, H, t, prog, env) {
    const ph0 = L.tph(t), st = L.stage(W, H), w = st.w, ir = IRIS[p.iris] || IRIS.blue;
    const bph = p.blink === 'twice' ? fract(ph0 * 2) : ph0, c = p.blink === 'none' ? 0 : blink(bph), ph = ph0;
    const cx = st.x + w * 0.5, cy = st.y + w * 0.889;
    const X = ux => cx + ux * w, Y = uy => cy + uy * w;
    const gx = 0.03 * Math.sin(TAU * ph + 0.5) + 0.008 * Math.sin(TAU * 3 * ph), gy = 0.012 * Math.sin(TAU * 2 * ph);
    const upC1 = mixp(U1, D1, c), upC2 = mixp(U2, D2, c);
    const upper = tt => bez(P0, upC1, upC2, P1, tt), lower = tt => bez(P0, D1, D2, P1, tt);
    ctx.save();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.fillStyle = '#05030f'; ctx.fillRect(0, 0, W, H);
    /* Hautton und Umgebungslicht */
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, cx, cy - w * 0.06, w * 0.95, '#6a3a58', 0.55);
    glow(ctx, cx, cy - w * 0.22, w * 0.5, '#8a5a6a', 0.3);
    glow(ctx, cx, cy, w * 0.9, '#3a2a9a', 0.35 + 0.05 * Math.sin(TAU * ph));
    ctx.globalCompositeOperation = 'source-over';
    /* Braue aus einzelnen Haaren */
    m.brow.forEach(h => {
      const x = lerp(-0.46, 0.46, h.q), y = -0.50 + 0.17 * Math.pow(Math.abs(x) / 0.46, 1.8) - 0.07 * (1 - Math.abs(x) / 0.46) + 0.012 * c + h.dy * 0.045 * Math.sin(Math.PI * clamp(h.q * 0.95 + 0.03, 0, 1));
      const slope = (x < 0 ? -0.5 : 0.35) * (1 - Math.abs(x) / 0.6) + 0.5 * (x < 0 ? 1 : -1) * 0.2, dx = Math.cos(-0.55 + h.j * 0.3 + (x > 0 ? 1.2 : 0)) * h.l, dy = Math.sin(-0.55 + h.j * 0.3 + (x > 0 ? 1.2 : 0)) * h.l;
      ctx.strokeStyle = mix('#5a4a8a', '#c0a8ff', h.c * 0.8); ctx.lineWidth = h.w * w; ctx.beginPath(); ctx.moveTo(X(x), Y(y)); ctx.lineTo(X(x + dx * (x < 0 ? 1 : 1)), Y(y + dy * 0.7 + slope * 0.01)); ctx.stroke();
    });
    /* Lidfalte und Lidschatten */
    {
      const lift = 0.085 * (1 - 0.55 * c);
      const crease = (k, o) => { ctx.beginPath(); for (let i = 0; i <= 24; i++) { const q = i / 24, a = upper(q), s = Math.sin(Math.PI * q); const x = a[0] * 1.02, y = a[1] - (lift * k) * (0.3 + 0.7 * s) - o; if (i === 0) ctx.moveTo(X(x), Y(y)); else ctx.lineTo(X(x), Y(y)); } };
      ctx.strokeStyle = rgba('#d0b0ff', 0.7); ctx.lineWidth = 0.008 * w; crease(1, 0.02); ctx.stroke();
      ctx.strokeStyle = rgba('#8a68d8', 0.45); ctx.lineWidth = 0.012 * w; crease(1.7, 0.03); ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i <= 8; i++) { const a = upper(i / 8), s = Math.sin(Math.PI * i / 8); glow(ctx, X(a[0]), Y(a[1] - lift * 0.7 * s), 0.1 * w, '#9a6a98', 0.22 * s); }
      ctx.globalCompositeOperation = 'source-over';
    }
    /* Augenoeffnung */
    ctx.save();
    ctx.beginPath(); ctx.moveTo(X(P0[0]), Y(P0[1]));
    for (let i = 1; i <= 28; i++) { const a = upper(i / 28); ctx.lineTo(X(a[0]), Y(a[1])); }
    for (let i = 27; i >= 0; i--) { const a = lower(i / 28); ctx.lineTo(X(a[0]), Y(a[1])); }
    ctx.closePath(); ctx.clip();
    const sg = ctx.createRadialGradient(cx, cy + 0.02 * w, 0, cx, cy, w * 0.47);
    sg.addColorStop(0, '#9aa2d8'); sg.addColorStop(0.55, '#6a70ac'); sg.addColorStop(0.85, '#454c88'); sg.addColorStop(1, '#2a3068');
    ctx.fillStyle = sg; ctx.fillRect(X(-0.5), Y(-0.5), w, w);
    ctx.globalCompositeOperation = 'lighter'; glow(ctx, X(-0.4), Y(0.04), 0.1 * w, '#ff7a9a', 0.5); glow(ctx, X(0.41), Y(-0.03), 0.07 * w, '#ff7a9a', 0.3); ctx.globalCompositeOperation = 'source-over';
    m.vein.forEach(v => {
      const bx = v.side < 0 ? -0.43 : 0.43, by = v.side < 0 ? 0.03 : -0.035; ctx.strokeStyle = rgba('#d05a7a', 0.4); ctx.lineWidth = 0.0028 * w;
      ctx.beginPath(); ctx.moveTo(X(bx), Y(by)); ctx.quadraticCurveTo(X(bx - v.side * v.l * 0.5), Y(by + v.k * 0.05), X(bx - v.side * v.l), Y(by + v.a * 0.14)); ctx.stroke();
    });
    const ix = X(gx), iy = Y(gy + 0.005), ri = 0.2 * w, rp = (0.072 + 0.008 * Math.sin(TAU * ph)) * w;
    const ig = ctx.createRadialGradient(ix, iy, rp * 0.8, ix, iy, ri);
    ig.addColorStop(0, ir[0]); ig.addColorStop(0.3, mix(ir[0], ir[1], 0.7)); ig.addColorStop(0.62, ir[1]); ig.addColorStop(0.86, mix(ir[1], ir[2], 0.7)); ig.addColorStop(0.96, ir[2]); ig.addColorStop(1, '#05030c');
    ctx.fillStyle = ig; ctx.beginPath(); ctx.arc(ix, iy, ri, 0, TAU); ctx.fill();
    /* Fasern; der Schimmer laeuft genau einmal rund (ganzzahlig) */
    const sh = p.shimmer, NF = m.fib.length;
    ctx.lineCap = 'butt';
    m.fib.forEach((f, k) => {
      const wave = 0.5 + 0.5 * Math.sin(TAU * (ph + 3 * k / NF)), al = f.dark ? 0.5 : 0.28 + 0.5 * sh * Math.pow(wave, 3);
      const r1 = f.r1 * ri / 0.1 * 0.6 + rp * 1.05, r2 = f.r2 * ri, ca = Math.cos(f.a), sa = Math.sin(f.a);
      ctx.strokeStyle = rgba(f.dark ? ir[2] : ir[0], al); ctx.lineWidth = f.w * w * 1.4;
      ctx.beginPath(); ctx.moveTo(ix + ca * r1, iy + sa * r1); ctx.lineTo(ix + ca * r2, iy + sa * r2); ctx.stroke();
    });
    ctx.lineCap = 'round';
    ctx.strokeStyle = rgba(ir[0], 0.55); ctx.lineWidth = 0.005 * w; ctx.beginPath();
    for (let i = 0; i <= 64; i++) { const a = TAU * i / 64, r = ri * (0.5 + 0.03 * Math.sin(a * 9)); if (i === 0) ctx.moveTo(ix + Math.cos(a) * r, iy + Math.sin(a) * r); else ctx.lineTo(ix + Math.cos(a) * r, iy + Math.sin(a) * r); }
    ctx.stroke();
    const pg = ctx.createRadialGradient(ix, iy, rp * 0.55, ix, iy, rp * 1.08); pg.addColorStop(0, '#000000'); pg.addColorStop(0.85, '#000000'); pg.addColorStop(1, rgba('#000000', 0));
    ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(ix, iy, rp * 1.08, 0, TAU); ctx.fill();
    /* Glanzpunkte: grosser mit weichem Hof, kleiner darunter */
    const hl = 0.85 + 0.15 * Math.sin(TAU * 2 * ph), hx = X(-0.068 + gx * 0.4), hy = Y(-0.082 + gy * 0.4);
    ctx.globalCompositeOperation = 'lighter'; glow(ctx, hx, hy, 0.07 * w, '#ffffff', 0.35 * hl); ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = rgba('#ffffff', 0.97 * hl); ctx.beginPath(); ctx.ellipse(hx, hy, 0.03 * w, 0.026 * w, -0.4, 0, TAU); ctx.fill();
    ctx.fillStyle = rgba('#ffffff', 0.75); ctx.beginPath(); ctx.arc(X(0.062 + gx * 0.4), Y(0.066 + gy * 0.4), 0.011 * w, 0, TAU); ctx.fill();
    /* Schatten des Oberlids auf Augapfel und Iris */
    const up0 = upper(0.5), sh2 = ctx.createLinearGradient(0, Y(up0[1]), 0, Y(up0[1]) + 0.15 * w);
    sh2.addColorStop(0, rgba('#05030f', 0.8)); sh2.addColorStop(0.5, rgba('#05030f', 0.3)); sh2.addColorStop(1, rgba('#05030f', 0));
    ctx.fillStyle = sh2; ctx.fillRect(X(-0.5), Y(up0[1]) - 0.02 * w, w, 0.17 * w);
    const lo0 = lower(0.5), sh3 = ctx.createLinearGradient(0, Y(lo0[1]), 0, Y(lo0[1]) - 0.07 * w); sh3.addColorStop(0, rgba('#05030f', 0.5)); sh3.addColorStop(1, rgba('#05030f', 0));
    ctx.fillStyle = sh3; ctx.fillRect(X(-0.5), Y(lo0[1]) - 0.07 * w, w, 0.08 * w);
    ctx.restore();
    /* Lidraender: Oberlid kraeftig, unten feuchter heller Rand */
    const stroke = (fn, n, wd, col, a) => { ctx.strokeStyle = rgba(col, a); ctx.lineWidth = wd * w; ctx.beginPath(); for (let i = 0; i <= n; i++) { const q = fn(i / n); if (i === 0) ctx.moveTo(X(q[0]), Y(q[1])); else ctx.lineTo(X(q[0]), Y(q[1])); } ctx.stroke(); };
    ctx.globalCompositeOperation = 'lighter'; stroke(upper, 32, 0.045, '#9b6cff', 0.18); ctx.globalCompositeOperation = 'source-over';
    stroke(upper, 32, 0.017, '#e8dcff', 0.95); stroke(upper, 32, 0.006, '#ffffff', 0.9);
    stroke(lower, 32, 0.012, '#d0bff0', 0.85);
    stroke(t2 => { const q = lower(t2); return [q[0], q[1] - 0.012 * Math.sin(Math.PI * t2)]; }, 32, 0.005, '#ffffff', 0.7);
    ctx.fillStyle = '#ff9ac4'; ctx.beginPath(); ctx.ellipse(X(P0[0] + 0.03), Y(P0[1] + 0.012), 0.02 * w, 0.013 * w, 0.2, 0, TAU); ctx.fill();
    /* Wimpern: einzelne, spitz zulaufend; oben folgen sie dem Lid und kippen beim Schliessen nach unten */
    const sc = 0.65 + 0.55 * p.lashes, nU = Math.round(16 + 28 * p.lashes), nL = Math.round(5 + 9 * p.lashes);
    const lash = (B, tg, d, len, bw, curl, col) => {
      const n = [-d[1], d[0]], bx = X(B[0]), by = Y(B[1]), tx = tg[0] * bw * w, ty = tg[1] * bw * w;
      const tipx = bx + (d[0] * len + n[0] * len * 0.22 * curl) * w, tipy = by + (d[1] * len + n[1] * len * 0.22 * curl) * w;
      const kx = bx + (d[0] * len * 0.55 + n[0] * len * 0.1 * curl) * w, ky = by + (d[1] * len * 0.55 + n[1] * len * 0.1 * curl) * w;
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(bx - tx, by - ty); ctx.quadraticCurveTo(kx - tx * 0.35, ky - ty * 0.35, tipx, tipy); ctx.quadraticCurveTo(kx + tx * 0.35 + n[0] * 0.003 * w, ky + ty * 0.35 + n[1] * 0.003 * w, bx + tx, by + ty); ctx.closePath(); ctx.fill();
    };
    for (let i = 0; i < nU; i++) {
      const jt = m.up[i % m.up.length], u = clamp(0.04 + 0.93 * Math.pow((i + 0.5) / nU, 0.85) + (jt.g - 0.5) * 0.012, 0.03, 0.97), B = upper(u), B2 = upper(Math.min(1, u + 0.01));
      let tx = B2[0] - B[0], ty = B2[1] - B[1]; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
      const sweep = (u - 0.45) * 1.15 + (jt.c - 0.5) * 0.18, nx = ty, ny = -tx;
      const dOpen = [nx * Math.cos(sweep) - ny * Math.sin(sweep), nx * Math.sin(sweep) + ny * Math.cos(sweep)];
      const dClosed = [(u - 0.45) * 0.7, 1], dl = Math.hypot(dClosed[0], dClosed[1]), cc = sm(c * 1.1);
      const d0 = [lerp(dOpen[0], dClosed[0] / dl, cc), lerp(dOpen[1], dClosed[1] / dl, cc)], d0l = Math.hypot(d0[0], d0[1]) || 1;
      const clump = i % 4 === 0 ? 1.25 : 1;
      const len = (0.05 + 0.09 * Math.pow(Math.sin(Math.PI * u), 0.7) * (0.5 + 0.5 * u)) * (0.7 + 0.55 * jt.j) * sc * clump;
      lash(B, [tx, ty], [d0[0] / d0l, d0[1] / d0l], len, 0.0038, 1 + jt.c * 0.8, rgba('#e8dcff', 0.95));
    }
    for (let i = 0; i < nL; i++) {
      const jt = m.lo[i % m.lo.length], u = 0.2 + 0.72 * (i + 0.5) / nL, B = lower(u), B2 = lower(Math.min(1, u + 0.01));
      let tx = B2[0] - B[0], ty = B2[1] - B[1]; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
      const sweep = (u - 0.4) * 0.8, dd = [Math.sin(sweep), Math.cos(sweep)];
      lash(B, [tx, ty], dd, (0.025 + 0.026 * jt.j) * sc, 0.0028, 0.6, rgba('#cdbcf0', 0.85));
    }
    /* Funkeln */
    ctx.globalCompositeOperation = 'lighter';
    m.spark.forEach(s => {
      const a = Math.pow(Math.max(0, Math.sin(TAU * (ph + s.ph))), 3); if (a < 0.02) return;
      const x = X(s.x), y = Y(s.y), r = s.s * w * (0.6 + 0.6 * a);
      ctx.strokeStyle = rgba(ir[0], a); ctx.lineWidth = 0.004 * w; ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x + r, y); ctx.moveTo(x, y - r); ctx.lineTo(x, y + r); ctx.stroke();
      glow(ctx, x, y, r * 1.8, ir[1], a * 0.5);
    });
    ctx.restore();
  }

  L.reg('eye', {
    label: 'Auge', code: 'AU', thumbSeed: 3,
    params: [
      { k: 'iris', label: 'Irisfarbe', opts: [['blue', 'Blau'], ['green', 'Grün'], ['amber', 'Bernstein'], ['violet', 'Violett']], def: 'blue' },
      { k: 'blink', label: 'Lidschlag', opts: [['once', 'Einmal'], ['twice', 'Zweimal'], ['none', 'Nie']], def: 'once' },
      { k: 'shimmer', label: 'Schimmer', min: 0, max: 1, step: 0.01, def: 0.6 },
      { k: 'lashes', label: 'Wimpern', min: 0, max: 1, step: 0.01, def: 0.7 }
    ],
    build, draw,
    info(m, p) { return tr('{n} Wimpern · Schleife {s} s', { n: Math.round(16 + 28 * p.lashes) + Math.round(5 + 9 * p.lashes), s: L.PERIOD }); }
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = { blink };
})(typeof self !== 'undefined' ? self : this);
