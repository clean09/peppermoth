'use strict';
/* i18n-done (Stufe 15 B4): Erzeuger- und Reglernamen: Namen und Beschriftungen stehen als Daten (Schluessel) auf Deutsch, die Anzeige uebersetzt sie; englische Eintraege in lang/en-g4.js */
/* DOT LAB - Stufe 9 C: Muster-Erzeuger (R15 Bogenraster, Wellenfeld; R16 bewegter Verlauf). Meldet sich ueber DotMakers.register an.
   Alle Erzeuger sind startwert-deterministisch (nur DotMakers.rng), Masse in px gelten fuer 1600 px (DotMakers.unit).
   Das Punktfeld (id 'dots') liegt als Durchstich in makers.js. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B4: Node-Tests */
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const locale = () => (globalThis.I18n && globalThis.I18n.lang === 'en' ? 'en' : 'de');
  const M = root.DotMakers || (typeof require !== 'undefined' ? require('./makers.js') : null);
  if (!M) return;
  const { rng, unit, svgDoc, clamp, TAU } = M;
  const HP = Math.PI / 2;
  const f1 = v => (Math.round(v * 10) / 10).toString();
  const f2 = v => (Math.round(v * 100) / 100).toString();
  const ease = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };

  /* =====================================================================
     Bogenraster (R15): Viertel-/Halbkreisbogen je Zelle, Drehung (0-3 x 90 Grad) folgt einem gesaeten Feld
     ===================================================================== */
  function arcField(p, R, W, H) {
    const Lm = Math.max(W, H), type = p.field;
    const cx = W * (0.25 + 0.5 * R()), cy = H * (0.25 + 0.5 * R()), a1 = R() * TAU, a2 = a1 + 0.9 + R() * 1.4;
    const l1 = Lm * (0.8 + 0.6 * R()), l2 = Lm * (0.55 + 0.5 * R()), ph1 = R() * TAU, ph2 = R() * TAU;
    const bands = 3.5 + R() * 3, turns = 1 + Math.floor(R() * 2), twist = 1.5 + R() * 2.5, dia = 3 + R() * 3;
    const c1 = Math.cos(a1), s1 = Math.sin(a1), c2 = Math.cos(a2), s2 = Math.sin(a2);
    const maxd = Math.max(Math.hypot(cx, cy), Math.hypot(W - cx, cy), Math.hypot(cx, H - cy), Math.hypot(W - cx, H - cy));
    const g = (x, y) => {
      if (type === 'radial') return Math.hypot(x - cx, y - cy) / maxd * bands * 0.75;
      if (type === 'swirl') return Math.atan2(y - cy, x - cx) / TAU * 4 * turns + Math.hypot(x - cx, y - cy) / Lm * twist;
      if (type === 'diag') return (x * c1 + y * s1) / Lm * dia;
      return 1.25 * Math.sin(TAU * (x * c1 + y * s1) / l1 + ph1) + 0.7 * Math.sin(TAU * (x * c2 + y * s2) / l2 + ph2);
    };
    return { g, cx, cy, maxd };
  }
  M.register('arcs', {
    label: 'Bogenfeld', family: 'muster', animated: true, code: 'BO', thumbSeed: 3,
    params: [
      { k: 'form', label: 'Form', opts: [['truchet', 'Bögen'], ['half', 'Halbkreise'], ['fan', 'Fächer']], def: 'truchet' },
      { k: 'cell', label: 'Zellgröße', min: 36, max: 140, step: 1, def: 84 },
      { k: 'rings', label: 'Linien je Bogen', min: 1, max: 4, step: 1, def: 2 },
      { k: 'sw', label: 'Strichstärke', min: 0.12, max: 0.92, step: 0.01, def: 0.5 },
      { k: 'order', label: 'Ordnung', min: 0, max: 1, step: 0.01, def: 0.93 },
      { k: 'field', label: 'Drehfeld', opts: [['wave', 'Wellen'], ['radial', 'Ringe'], ['swirl', 'Wirbel'], ['diag', 'Diagonale']], def: 'wave' }
    ],
    build(p, seed, W, H) {
      const R = rng(seed * 104729 + 7), u = unit(W, H), c = Math.max(8, p.cell * u), mar = Math.min(W, H) * 0.07;
      const cols = Math.max(1, Math.floor((W - 2 * mar) / c)), rows = Math.max(1, Math.floor((H - 2 * mar) / c));
      const ox = (W - cols * c) / 2, oy = (H - rows * c) / 2, F = arcField(p, R, W, H);
      const n = Math.round(p.rings), form = p.form;
      const s = form === 'fan' ? c / n : c / (2 * n), lw = p.sw * s;
      const radii = [];
      for (let k = 0; k < n; k++) radii.push(form === 'truchet' ? c / 2 + (k - (n - 1) / 2) * s : (k + 1) * s - lw / 2);
      const A = [];   // cx, cy, r, a0, a1, delay
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const x0 = ox + i * c, y0 = oy + j * c, mx = x0 + c / 2, my = y0 + c / 2, ru = R(), rr = R();
        let r = Math.round(F.g(mx, my)); r = ((r % 4) + 4) % 4;
        if (ru > p.order) r = Math.floor(rr * 4);
        const dl = Math.hypot(mx - F.cx, my - F.cy) / F.maxd;
        let parts;   // [mittelpunkt x, y, a0]
        if (form === 'truchet') parts = (r % 2 === 0) ? [[x0, y0, 0], [x0 + c, y0 + c, Math.PI]] : [[x0 + c, y0, HP], [x0, y0 + c, 3 * HP]];
        else if (form === 'half') parts = [[[mx, y0, 0], [x0 + c, my, HP], [mx, y0 + c, 2 * HP], [x0, my, 3 * HP]][r]];
        else parts = [[[x0, y0, 0], [x0 + c, y0, HP], [x0 + c, y0 + c, 2 * HP], [x0, y0 + c, 3 * HP]][r]];
        const span = form === 'half' ? Math.PI : HP;
        for (const q of parts) for (const rad of radii) A.push(q[0], q[1], rad, q[2], q[2] + span, dl);
      }
      return { W, H, c, cols, rows, lw, n: A.length / 6, a: Float32Array.from(A) };
    },
    draw(ctx, m, p, W, H, t, prog, env) {
      ctx.strokeStyle = env.ink; ctx.lineWidth = m.lw; ctx.lineCap = 'butt';
      ctx.beginPath();
      const a = m.a;
      for (let i = 0; i < m.n; i++) {
        const o = i * 6, v = prog >= 1 ? 1 : ease((prog - a[o + 5] * 0.7) / 0.3);
        if (v < 0.01) continue;
        const a1 = a[o + 3] + (a[o + 4] - a[o + 3]) * v;
        ctx.moveTo(a[o] + a[o + 2] * Math.cos(a[o + 3]), a[o + 1] + a[o + 2] * Math.sin(a[o + 3]));
        ctx.arc(a[o], a[o + 1], a[o + 2], a[o + 3], a1);
      }
      ctx.stroke();
    },
    svg(m, p, W, H, env, seed) {
      const a = m.a; let d = '';
      for (let i = 0; i < m.n; i++) {
        const o = i * 6, r = a[o + 2];
        d += 'M' + f1(a[o] + r * Math.cos(a[o + 3])) + ' ' + f1(a[o + 1] + r * Math.sin(a[o + 3])) + 'A' + f1(r) + ' ' + f1(r) + ' 0 0 1 ' + f1(a[o] + r * Math.cos(a[o + 4])) + ' ' + f1(a[o + 1] + r * Math.sin(a[o + 4]));
      }
      return svgDoc('<path d="' + d + '" fill="none" stroke="' + env.ink + '" stroke-width="' + f2(m.lw) + '" stroke-linecap="butt"/>', W, H, env, seed);
    },
    info(m) { return tr('{c} × {r} Zellen · {n} Bögen', { c: m.cols, r: m.rows, n: m.n.toLocaleString(locale()) }); }
  });

  /* =====================================================================
     Wellenfeld (R15): parallele Linien, von gesaeten Stoerzentren verbogen; Strichdicke folgt dem Linienabstand
     ===================================================================== */
  M.register('waves', {
    label: 'Wellenfeld', family: 'muster', animated: true, code: 'WF', thumbSeed: 2,
    params: [
      { k: 'kind', label: 'Art', opts: [['rings', 'Ringwellen'], ['swell', 'Dünung'], ['lens', 'Linse']], def: 'rings' },
      { k: 'lines', label: 'Linienzahl', min: 16, max: 80, step: 1, def: 44 },
      { k: 'amp', label: 'Amplitude', min: 0, max: 2.5, step: 0.01, def: 1.2 },
      { k: 'freq', label: 'Frequenz', min: 1, max: 14, step: 0.1, def: 5 },
      { k: 'sw', label: 'Strichstärke', min: 0.1, max: 0.9, step: 0.01, def: 0.42 },
      { k: 'swell', label: 'Dicke folgt Abstand', min: 0, max: 1, step: 0.01, def: 0.6 }
    ],
    build(p, seed, W, H) {
      const R = rng(seed * 7907 + 31), u = unit(W, H), Lm = Math.max(W, H), Ln = Math.min(W, H), mar = Ln * 0.07;
      const n = Math.round(p.lines), sp = (H - 2 * mar) / (n - 1), x0 = mar, x1 = W - mar;
      const m = clamp(Math.round((x1 - x0) / (5 * u)), 40, 110), nC = 2 + (R() < 0.5 ? 1 : 0);
      const C = [];
      for (let i = 0; i < nC; i++) C.push({ x: W * (0.15 + 0.7 * R()), y: H * (0.15 + 0.7 * R()), s: R() < 0.5 ? -1 : 1, sg: 0.45 + 0.3 * R(), ph: R() * TAU, k: 0.8 + 0.4 * R() });
      const Wv = [];
      for (let i = 0; i < 3; i++) { const a = R() * TAU; Wv.push({ c: Math.cos(a), s: Math.sin(a), ph: R() * TAU, l: 0.7 + 0.6 * R(), a: [1, 0.7, 0.5][i] }); }
      const A = p.amp * sp, lam = Ln / p.freq, sigL = Ln * 1.6 / (p.freq + 3);
      const Yb = new Float32Array(n * m), Yd = new Float32Array(n * m), Th = new Float32Array(n * m), X = new Float32Array(m);
      for (let i = 0; i < m; i++) X[i] = x0 + (x1 - x0) * i / (m - 1);
      for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) {
        const x = X[i], y = mar + j * sp; let d = 0;
        if (p.kind === 'rings') {
          for (const c of C) { const r = Math.hypot(x - c.x, y - c.y), q = r / (c.sg * Lm); d += c.s * Math.exp(-q * q) * Math.sin(TAU * r / (lam * c.k) + c.ph); }
          d *= A / 1.4;
        } else if (p.kind === 'swell') {
          for (const w of Wv) d += w.a * Math.sin(TAU * (x * w.c + y * w.s) / (lam * w.l) + w.ph);
          d *= A / 1.6;
        } else {
          const K = p.amp * 0.55;
          for (const c of C) { const r2 = ((x - c.x) * (x - c.x) + (y - c.y) * (y - c.y)) / (sigL * sigL * c.k * c.k); d += c.s * K * (y - c.y) * Math.exp(-r2); }
        }
        Yb[j * m + i] = y; Yd[j * m + i] = y + d;
      }
      const lw0 = sp * p.sw;
      for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) {
        const a = Yd[Math.max(0, j - 1) * m + i], b = Yd[Math.min(n - 1, j + 1) * m + i];
        const ratio = clamp((b - a) / ((j > 0 && j < n - 1 ? 2 : 1) * sp), 0.12, 3.2);
        Th[j * m + i] = Math.min(lw0 * (1 + (ratio - 1) * p.swell), ratio * sp * 0.95);
      }
      return { W, H, n, m, sp, lw0, X, Yb, Yd, Th };
    },
    draw(ctx, md, p, W, H, t, prog, env) {
      const k = ease(prog), { n, m, X, Yb, Yd, Th } = md;
      ctx.fillStyle = env.ink; ctx.beginPath();
      for (let j = 0; j < n; j++) {
        const o = j * m, yy = i => Yb[o + i] + (Yd[o + i] - Yb[o + i]) * k, tt = i => (md.lw0 + (Th[o + i] - md.lw0) * k) / 2;
        ctx.moveTo(X[0], yy(0) - tt(0));
        for (let i = 1; i < m; i++) ctx.lineTo(X[i], yy(i) - tt(i));
        for (let i = m - 1; i >= 0; i--) ctx.lineTo(X[i], yy(i) + tt(i));
        ctx.closePath();
      }
      ctx.fill();
    },
    svg(md, p, W, H, env, seed) {
      const { n, m, X, Yd, Th } = md; let d = '';
      for (let j = 0; j < n; j++) {
        const o = j * m;
        for (let i = 0; i < m; i++) d += (i ? 'L' : 'M') + f1(X[i]) + ' ' + f1(Yd[o + i] - Th[o + i] / 2);
        for (let i = m - 1; i >= 0; i--) d += 'L' + f1(X[i]) + ' ' + f1(Yd[o + i] + Th[o + i] / 2);
        d += 'Z';
      }
      return svgDoc('<path d="' + d + '" fill="' + env.ink + '"/>', W, H, env, seed);
    },
    info(md) { return tr('{n} Linien · {p} Punkte', { n: md.n, p: (md.n * md.m * 2).toLocaleString(locale()) }); }
  });

  /* =====================================================================
     Verlauf (R16): weiche Farbflecken auf Lissajous-Bahnen, klein gerechnet und weich hochskaliert
     ===================================================================== */
  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const PALS = {
    ember: { lt: '#f3e6d3', dk: '#140b0a', c: ['#e0402a', '#f5a24b', '#6a1730', '#fbe7c6'] },
    tide: { lt: '#e4eee9', dk: '#06121a', c: ['#1c6b8c', '#6cc3bd', '#0a2f48', '#e8f4e4'] },
    dusk: { lt: '#efe3ea', dk: '#0e0b1a', c: ['#5b34a0', '#ee6a80', '#f6bd86', '#241f63'] },
    moss: { lt: '#ece9d2', dk: '#0a110c', c: ['#2f7048', '#cdbf4c', '#123a2c', '#f1e6a8'] }
  };
  Object.keys(PALS).forEach(k => { const q = PALS[k]; q.ltR = hex(q.lt); q.dkR = hex(q.dk); q.cR = q.c.map(hex); });

  function flowPixels(m, p, t, w, h, env) {
    const pal = PALS[p.pal] || PALS.ember, dark = !!(env && env.dark), base = dark ? pal.dkR : pal.ltR, tt = t * p.speed, Lm = Math.max(w, h);
    const sig0 = Lm * (0.12 + 0.28 * p.soft), nb = m.n, ex = [], ey = [], col = [];
    for (let i = 0; i < nb; i++) {
      const b = m.b[i], x = (b.x + b.ax * Math.sin(b.w1 * tt + b.p1)) * w, y = (b.y + b.ay * Math.cos(b.w2 * tt + b.p2)) * h, kk = 1 / (2 * sig0 * sig0 * b.sg * b.sg);
      const ax = new Float32Array(w), ay = new Float32Array(h);
      for (let q = 0; q < w; q++) ax[q] = Math.exp(-(q + 0.5 - x) * (q + 0.5 - x) * kk);
      for (let q = 0; q < h; q++) ay[q] = Math.exp(-(q + 0.5 - y) * (q + 0.5 - y) * kk);
      ex.push(ax); ey.push(ay);
      const c = pal.cR[b.ci % pal.cR.length]; col.push(dark ? [c[0] * 0.62 + base[0] * 0.38, c[1] * 0.62 + base[1] * 0.38, c[2] * 0.62 + base[2] * 0.38] : c);
    }
    /* Stufe 9 E: Tonwerte. Erst die ungestreckte Mischung (Flaeche in Gleitkomma), dann je Bild die Helligkeit auf einen festen Bereich dehnen
       (3 %- bis 97 %-Wert), mit leichter S-Kurve nach "Kontrast": helle Flaechen, Mitteltoene und wenige dunkle Flecken, egal welche Palette. Die Farbe bleibt (Verschiebung je Kanal). */
    const w0 = 0.03, n = w * h, fl = new Float32Array(n * 3), lum = new Float32Array(n);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let sr = base[0] * w0, sg = base[1] * w0, sb = base[2] * w0, sw = w0;
      for (let i = 0; i < nb; i++) { const wt = ex[i][x] * ey[i][y], c = col[i]; sr += c[0] * wt; sg += c[1] * wt; sb += c[2] * wt; sw += wt; }
      const o = y * w + x; fl[o * 3] = sr / sw; fl[o * 3 + 1] = sg / sw; fl[o * 3 + 2] = sb / sw; lum[o] = (0.2126 * fl[o * 3] + 0.7152 * fl[o * 3 + 1] + 0.0722 * fl[o * 3 + 2]) / 255;
    }
    const srt = Float32Array.from(lum).sort(), lo = srt[Math.floor((n - 1) * 0.03)], hi = Math.max(lo + 0.04, srt[Math.floor((n - 1) * 0.97)]);
    const LO = dark ? 0.05 : 0.14, HI = dark ? 0.82 : 0.97, cs = p.contrast == null ? 0.3 : p.contrast, out = new Uint8ClampedArray(n * 4);
    for (let o = 0; o < n; o++) {
      let a = 0, z = n - 1; while (a < z) { const m2 = (a + z) >> 1; if (srt[m2] < lum[o]) a = m2 + 1; else z = m2; }   // Rang (Verteilungsfunktion): gleichmaessig vom hellsten zum dunkelsten Ton
      let q = clamp((lum[o] - lo) / (hi - lo), 0, 1); q = 0.65 * (a / (n - 1)) + 0.35 * q; q = Math.pow(q, dark ? 1 : 0.5); q = q + (q * q * (3 - 2 * q) - q) * (0.35 + 0.65 * cs);
      const d = (LO + (HI - LO) * q - lum[o]) * 255;
      out[o * 4] = fl[o * 3] + d; out[o * 4 + 1] = fl[o * 3 + 1] + d; out[o * 4 + 2] = fl[o * 3 + 2] + d; out[o * 4 + 3] = 255;
    }
    return out;
  }
  const flow = M.register('flow', {
    label: 'Verlauf', family: 'verlauf', animated: false, live: p => p.speed > 0, code: 'VL', thumbSeed: 5,
    params: [
      { k: 'pal', label: 'Palette', opts: [['ember', 'Glut'], ['tide', 'Meer'], ['dusk', 'Dämmerung'], ['moss', 'Moos']], def: 'ember' },
      { k: 'speed', label: 'Tempo', min: 0, max: 1, step: 0.01, def: 0.3 },
      { k: 'soft', label: 'Weichheit', min: 0, max: 1, step: 0.01, def: 0.55 },
      { k: 'contrast', label: 'Kontrast', min: 0, max: 1, step: 0.01, def: 0.3 },
      { k: 'blobs', label: 'Flecken', min: 3, max: 7, step: 1, def: 5 }
    ],
    build(p, seed, W, H) {
      const R = rng(seed * 6007 + 17), n = Math.round(p.blobs), b = [], shift = Math.floor(R() * 4), ph0 = R() * TAU;
      for (let i = 0; i < n; i++) {
        const jitter = () => (R() - 0.5);
        b.push({ x: clamp(0.5 + 0.5 * Math.cos(i / n * TAU + ph0) * 1.1 + jitter() * 0.2, -0.05, 1.05), y: clamp(0.5 + 0.5 * Math.sin(i / n * TAU + ph0) * 1.1 + jitter() * 0.2, -0.05, 1.05), ax: 0.1 + 0.14 * R(), ay: 0.1 + 0.14 * R(),
          w1: 0.35 + 0.55 * R(), w2: 0.35 + 0.55 * R(), p1: R() * TAU, p2: R() * TAU, sg: 0.75 + 0.5 * R(), ci: shift + i });
      }
      return { W, H, n, b, key: '' };
    },
    draw(ctx, m, p, W, H, t, prog, env) {
      const Ls = Math.min(128, Math.max(W, H)), sw = Math.max(2, Math.round(W / Math.max(W, H) * Ls)), sh = Math.max(2, Math.round(H / Math.max(W, H) * Ls));
      const key = [p.pal, p.soft, p.speed, p.speed > 0 ? Math.round(t * 1000) : 0, env.dark ? 1 : 0, sw, sh].join('|');
      if (typeof document === 'undefined') {   // ohne DOM (Tests): grob aus Rechtecken
        const q = flowPixels(m, p, t, 24, Math.max(2, Math.round(24 * H / W)), env), cw = W / 24, ch = H / Math.max(2, Math.round(24 * H / W));
        for (let y = 0; y < Math.round(24 * H / W); y++) for (let x = 0; x < 24; x++) { const o = (y * 24 + x) * 4; ctx.fillStyle = 'rgb(' + (q[o] | 0) + ',' + (q[o + 1] | 0) + ',' + (q[o + 2] | 0) + ')'; ctx.fillRect(x * cw, y * ch, cw + 1, ch + 1); }
        return;
      }
      if (!m.cv) { m.cv = document.createElement('canvas'); m.cv.width = sw; m.cv.height = sh; m.cx = m.cv.getContext('2d'); m.key = ''; }
      if (m.cv.width !== sw || m.cv.height !== sh) { m.cv.width = sw; m.cv.height = sh; m.key = ''; }
      if (m.key !== key) {
        m.key = key; const px = flowPixels(m, p, t, sw, sh, env), id = m.cx.createImageData(sw, sh); id.data.set(px); m.cx.putImageData(id, 0, 0);
      }
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(m.cv, 0, 0, sw, sh, 0, 0, W, H);
    },
    info(m, p) { return tr('{n} Flecken', { n: m.n }) + ' · ' + (p.speed > 0 ? tr('Tempo {v} %', { v: Math.round(p.speed * 100) }) : tr('steht')); }
  });
  flow.pixels = flowPixels;
})(typeof self !== 'undefined' ? self : this);
