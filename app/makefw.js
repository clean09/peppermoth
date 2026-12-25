'use strict';
/* i18n-done (Stufe 16): Erzeuger- und Reglernamen als Daten (Schluessel) auf Deutsch, englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16 (Runde 5): Erzeuger "Feuerwerk" (id 'fireworks'). Meldet sich ueber DotMakers.register an (Hilfen: makeloop.js).

   Gemaltes Feuerwerk ueber einer Stadtsilhouette am Fluss: Raketen steigen mit Funkenschweif, platzen zu Kugeln, Weiden, Ringen und Doppelkugeln, die Funken
   ziehen Schweife, sinken und verglimmen; Blitz, Rauch, Widerschein auf den Daechern und im Wasser. Schleife 8 oder 12 s: Jede Rakete hat eine feste Startphase
   in der Schleife, ihr Ablauf (Aufstieg, Platzen, Verglimmen, Ruhe) ist eine Funktion von fract(ph - Start): am Ende ist der Himmel genau wie am Anfang. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const M = root.DotMakers || (typeof require !== 'undefined' ? require('./makers.js') : null);
  const L = root.DotMakeLoop || (typeof require !== 'undefined' ? require('./makeloop.js') : null);
  if (!M || !L) return;
  const { TAU, clamp, lerp, fract, mix, rgba, glow, vgrad } = L;

  const MOODS = {
    mixed: ['#ff4a6a', '#ffd23a', '#4ac8ff', '#7aff8a', '#ff7af0', '#ff9a3a'],
    gold: ['#ffd870', '#ffb030', '#fff0b8', '#ff9a40', '#ffe08a'],
    cold: ['#7ab8ff', '#bfe0ff', '#ffffff', '#9a8aff', '#5affd8']
  };
  const TYPES = ['sphere', 'willow', 'ring', 'double', 'sphere', 'willow'];
  const SKY = 0.86;   /* Fusslinie der Stadt (Buehnenhoehe) */

  function build(p, seed, W, H) {
    const R = M.rng(seed * 7351 + 19), shows = [], stars = [], blds = [];
    for (let i = 0; i < 6; i++) {
      const parts = [];
      for (let j = 0; j < 150; j++) parts.push({ a: (j + R() * 0.8) / 150 * TAU, v: 0.65 + 0.35 * R(), ph: R(), w: R() });
      shows.push({ x: 0.16 + 0.68 * ((i * 0.38197 + R() * 0.12) % 1), yb: 0.2 + 0.3 * R(), jit: R() * 0.3, type: TYPES[i], c: Math.floor(R() * 6), c2: Math.floor(R() * 6), parts, tilt: (R() - 0.5) * 1.2 });
    }
    for (let i = 0; i < 70; i++) stars.push({ x: R(), y: R() * 0.6, ph: R(), a: 0.3 + R() * 0.6 });
    let x = -0.03; while (x < 1.03) { const bw = 0.04 + R() * 0.07, bh = 0.03 + 0.12 * R() * R() + 0.02; blds.push({ x, w: bw, h: bh, win: Math.floor(R() * 4), wr: R(), step: R() < 0.2 }); x += bw * (0.9 + R() * 0.2); }
    return { W, H, shows, stars, blds };
  }

  function draw(ctx, m, p, W, H, t, prog, env) {
    const ph = L.tph(t), st = L.stage(W, H), w = st.w, u = st.u, pal = MOODS[p.mood] || MOODS.mixed;
    const fx = sx => st.x + sx * st.w, fy = sy => st.y + sy * st.h, yS = fy(SKY);
    const nShow = Math.round(3 + 3 * p.rockets), act = [];
    ctx.save();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.fillStyle = vgrad(ctx, 0, yS, [[0, '#02030c'], [0.7, '#050816'], [1, '#0a1030']]); ctx.fillRect(0, 0, W, yS + 1);
    m.stars.forEach(s => { const a = s.a * (0.4 + 0.6 * Math.sin(TAU * (ph + s.ph)) ** 2), r = 1.4 * u; ctx.fillStyle = rgba('#ffffff', a); ctx.fillRect(fx(s.x), fy(s.y), r * 2, r * 2); });
    /* Ablauf je Rakete */
    for (let i = 0; i < nShow; i++) {
      const S = m.shows[i], q = fract(ph + 0.27 - (i / nShow + S.jit / nShow * 0.8)), cx = fx(S.x), cy = fy(S.yb), col = pal[S.c % pal.length], col2 = pal[S.c2 % pal.length];
      const rise = 0.15, life = 0.66;
      if (q < rise) act.push({ i, mode: 'rise', q, S, cx, cy, col });
      else if (q < rise + life) act.push({ i, mode: 'burst', tau: (q - rise) / life, S, cx, cy, col, col2 });
    }
    /* Rauch der Explosionen (weich, bleibt kurz) */
    ctx.globalCompositeOperation = 'lighter';
    act.forEach(a => { if (a.mode === 'burst') { const f = Math.exp(-a.tau * 2.2); glow(ctx, a.cx, a.cy + a.tau * 0.04 * st.h, w * (0.18 + 0.1 * p.size * 2) , a.col, 0.05 * f * (1 - a.tau)); } });
    /* Aufsteigende Raketen */
    act.forEach(a => {
      if (a.mode !== 'rise') return;
      const e = u2 => 1 - (1 - u2) * (1 - u2), at = s => { const uu = clamp(s / 0.15, 0, 1); return [fx(a.S.x) + Math.sin(uu * 9 + a.i) * 0.006 * w, lerp(yS, a.cy, e(uu))]; }, head = at(a.q);
      ctx.lineWidth = 2.2 * u; for (let k = 1; k <= 6; k++) { const p0 = at(a.q - (k - 1) * 0.008), p1 = at(a.q - k * 0.008); if (a.q - k * 0.008 < 0) break; ctx.strokeStyle = rgba('#ffd890', 0.7 * (1 - k / 7)); ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke(); }
      glow(ctx, head[0], head[1], 0.02 * w, '#fff0c0', 0.9);
    });
    /* Explosionen */
    const light = [], refl = [];
    act.forEach(a => {
      if (a.mode !== 'burst') return;
      const S = a.S, tau = a.tau, Rm = (S.type === 'willow' ? 0.44 : 0.38 + 0.06 * S.c / 6) * w * (0.5 + 0.6 * p.size), grav = S.type === 'willow' ? 0.3 : 0.14;
      const flash = Math.exp(-tau * 9); glow(ctx, a.cx, a.cy, w * (0.16 + 0.16 * p.size) * (0.4 + 0.6 * flash), '#ffffff', 0.5 * flash); glow(ctx, a.cx, a.cy, w * 0.07, '#fff4d0', 0.75 * Math.exp(-tau * 3.2)); glow(ctx, a.cx, a.cy, w * 0.3 * p.size, a.col, 0.2 * Math.exp(-tau * 3.2));
      light.push({ x: a.cx, c: a.col, f: Math.exp(-tau * 2.4) * (1 - tau * 0.5) });
      S.parts.forEach((P, j) => {
        let ang = P.a, v = P.v, ox = 0, oy = 0, col = a.col;
        if (S.type === 'ring') { const r = 0.9; ox = Math.cos(ang) * r; oy = Math.sin(ang) * r * Math.cos(S.tilt); v = 1; }
        else if (S.type === 'willow') { ox = Math.cos(ang) * 0.8; oy = Math.sin(ang) * 0.6 - 0.15; v = 0.7 + 0.3 * P.v; col = j % 3 ? '#ffd070' : '#fff0b0'; }
        else if (S.type === 'double') { const inner = j % 2; v = inner ? 0.5 : 1; col = inner ? a.col2 : a.col; ox = Math.cos(ang); oy = Math.sin(ang); }
        else { ox = Math.cos(ang); oy = Math.sin(ang); }
        if (S.type === 'sphere' || S.type === 'double') { const sp = Math.sqrt(Math.max(0.02, 1 - (2 * P.w - 1) ** 2)); ox *= sp; oy *= sp; }
        const pos = tt => { const k = (1 - Math.exp(-4.2 * tt)) / (1 - Math.exp(-4.2)); return [a.cx + ox * v * Rm * k * (S.type === 'ring' ? 1 : 1), a.cy + oy * v * Rm * k + grav * tt * tt * w]; };
        const al = Math.min(1, 2.2 * Math.pow(1 - tau, 0.75)) * (0.6 + 0.4 * Math.sin(TAU * (tau * (3 + 6 * tau) + P.ph)) ** 2), c = mix(mix(col, '#ffffff', 0.55 * (1 - tau)), '#ff8a30', 0.45 * tau);
        const head = pos(tau); if (al < 0.03) return;
        ctx.strokeStyle = rgba(c, al * 0.8); ctx.lineWidth = (S.type === 'willow' ? 2.2 : 2.6) * u; ctx.beginPath(); ctx.moveTo(head[0], head[1]);
        for (let k = 1; k <= (S.type === 'willow' ? 12 : 8); k++) { const pp = pos(Math.max(0, tau - k * (S.type === 'willow' ? 0.034 : 0.022))); ctx.lineTo(pp[0], pp[1]); }
        ctx.stroke();
        ctx.fillStyle = rgba(mix(c, '#ffffff', 0.4), al); ctx.beginPath(); ctx.arc(head[0], head[1], (2.2 + 2 * P.w) * u * (1.2 - 0.5 * tau), 0, TAU); ctx.fill(); if (head[1] < yS) refl.push([head[0], head[1], al, c]);
        if (j % 4 === 0) glow(ctx, head[0], head[1], 0.02 * w, c, al * 0.45);
      });
    });
    /* Stadt: Silhouette mit Fenstern, Widerschein auf den Daechern, Fluss mit Spiegelung */
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = vgrad(ctx, yS, H, [[0, '#070a1c'], [1, '#02030a']]); ctx.fillRect(0, yS, W, H - yS);
    m.blds.forEach(b => {
      const bx = fx(b.x), bw = b.w * w, bh = b.h * st.h;
      ctx.fillStyle = '#0a0e22'; ctx.fillRect(bx, yS - bh, bw + 1, bh + 1); ctx.fillStyle = rgba('#6a80d0', 0.55); ctx.fillRect(bx, yS - bh, bw + 1, 2.5 * u); if (b.step) ctx.fillRect(bx + bw * 0.25, yS - bh - 0.02 * st.h, bw * 0.4, 0.02 * st.h + 1);
      const cols = Math.max(1, Math.floor(bw / (0.014 * w))), rows = Math.max(1, Math.floor(bh / (0.012 * st.h)));
      for (let r = 0; r < rows; r += 2) for (let c = 0; c < cols; c += 2) { const hv = ((r * 7 + c * 13 + b.win * 5) % 11) / 11; if (hv < 0.45 + 0.4 * b.wr) { ctx.fillStyle = rgba('#ffd890', 0.85 * (0.5 + 0.5 * hv)); ctx.fillRect(bx + (c + 0.5) * bw / cols, yS - bh + (r + 0.6) * bh / rows, 0.01 * w, 0.008 * st.h); } }
    });
    ctx.globalCompositeOperation = 'lighter';
    light.forEach(l => { glow(ctx, l.x, yS - 0.05 * st.h, w * 0.32, l.c, 0.26 * p.glow * l.f); ctx.save(); ctx.translate(l.x, yS + 0.04 * st.h); ctx.scale(0.4, 1); glow(ctx, 0, 0, st.h * 0.12, l.c, 0.35 * l.f); ctx.restore(); });
    ctx.globalCompositeOperation = 'lighter';
    refl.forEach(r => { const ry = yS + (yS - r[1]) * 0.28 + Math.sin(r[0] * 0.05 + ph * TAU * 3) * 2 * u; if (ry > H) return; ctx.fillStyle = rgba(r[3], r[2] * 0.4); ctx.fillRect(r[0] - 7 * u, ry, 14 * u, 2.2 * u); });
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = rgba('#8aa0ff', 0.12); ctx.lineWidth = 2 * u; for (let i = 0; i < 6; i++) { const y = yS + (i + 1) * (H - yS) / 7 + Math.sin(TAU * (ph + i * 0.17)) * 2 * u; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    const vg = ctx.createRadialGradient(W / 2, fy(0.45), w * 0.4, W / 2, fy(0.45), Math.max(W, H) * 0.7); vg.addColorStop(0, rgba('#000000', 0)); vg.addColorStop(1, rgba('#000000', 0.5)); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  L.reg('fireworks', {
    label: 'Feuerwerk', code: 'FW', thumbSeed: 3,
    params: [
      { k: 'rockets', label: 'Raketen', min: 0, max: 1, step: 0.01, def: 0.7 },
      { k: 'mood', label: 'Farbstimmung', opts: [['mixed', 'Bunt'], ['gold', 'Gold'], ['cold', 'Kalt']], def: 'mixed' },
      { k: 'size', label: 'Größe', min: 0.4, max: 1, step: 0.01, def: 0.8 },
      { k: 'glow', label: 'Widerschein', min: 0.2, max: 1, step: 0.01, def: 0.8 }
    ],
    build, draw,
    info(m, p) { return tr('{n} Raketen · Schleife {s} s', { n: Math.round(3 + 3 * p.rockets), s: L.PERIOD }); }
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = { MOODS };
})(typeof self !== 'undefined' ? self : this);
