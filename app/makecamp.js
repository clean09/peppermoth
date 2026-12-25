'use strict';
/* i18n-done (Stufe 16): Erzeuger- und Reglernamen als Daten (Schluessel) auf Deutsch, englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16 (Runde 5): Erzeuger "Lagerfeuer" (id 'campfire'). Meldet sich ueber DotMakers.register an (Hilfen: makeloop.js).

   Gemaltes Lagerfeuer unter Sternenhimmel: Milchstrasse und Sterne, zwei Reihen Tannensilhouetten mit warmem Randlicht, ein Zelt im Feuerschein, Steinring und
   uebereinanderliegende Holzscheite mit Glut, drei Lagen zuengelnder Flammen, aufsteigende Funken und Rauch, warmer Schein auf Boden und Baumstaemmen.
   Schleife 8 oder 12 s: Flackern 2 bis 7, Funken und Rauch 1 bis 2 Umlaeufe, Sterne funkeln 1. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const M = root.DotMakers || (typeof require !== 'undefined' ? require('./makers.js') : null);
  const L = root.DotMakeLoop || (typeof require !== 'undefined' ? require('./makeloop.js') : null);
  if (!M || !L) return;
  const { TAU, clamp, lerp, fract, mix, rgba, glow, poly, vgrad } = L;

  const MOODS = {
    warm: { core: '#fff2b8', mid: '#ffb232', outer: '#e8441c', glow: '#ff8030', ember: '#ff6a20' },
    glut: { core: '#ffd47a', mid: '#ff6a24', outer: '#b01a08', glow: '#ff4a1a', ember: '#ff3a10' },
    blue: { core: '#eefaff', mid: '#62c4ff', outer: '#2462e8', glow: '#4a94ff', ember: '#3a7aff' }
  };
  const GY = 0.8;   /* Boden-Mitte (Buehnenhoehe) */

  function build(p, seed, W, H) {
    const R = M.rng(seed * 3187 + 53), stars = [], trees = [], tongues = [], sparks = [], stones = [], smoke = [];
    for (let i = 0; i < 190; i++) stars.push({ x: R(), y: R() * 0.66, r: 0.6 + R() * R() * 1.8, ph: R(), a: 0.3 + R() * 0.7, rank: R(), c: R() });
    for (let layer = 0; layer < 2; layer++) { let x = -0.06; while (x < 1.06) { const h = (layer ? 0.18 : 0.12) + R() * (layer ? 0.2 : 0.14), w0 = h * (0.28 + R() * 0.1); trees.push({ x, h, w: w0, layer, tiers: 5 + Math.floor(R() * 2) }); x += w0 * (layer ? 1.5 : 1.1) * (0.8 + R() * 0.5); } }
    for (let i = 0; i < 9; i++) tongues.push({ x: lerp(0.4, 0.6, (i + R() * 0.5) / 9), w: 0.02 + 0.02 * R(), h: 0.45 + 0.55 * R(), k: [2, 3, 5, 7][Math.floor(R() * 4)], k2: [3, 4, 6][Math.floor(R() * 3)], ph: R(), ph2: R(), sw: 0.01 + 0.02 * R() });
    for (let i = 0; i < 70; i++) sparks.push({ x: R(), y: R(), k: 1 + Math.floor(R() * 2), s: 0.5 + R(), ph: R(), a: 0.4 + R() * 0.6, rank: R(), dx: (R() - 0.5) * 0.3 });
    for (let i = 0; i < 12; i++) stones.push({ a: (i / 12) * TAU, r: 0.012 + 0.006 * R(), g: R() });
    for (let i = 0; i < 6; i++) smoke.push({ x: (R() - 0.5) * 0.04, ph: R() });
    return { W, H, stars, trees, tongues, sparks, stones, smoke };
  }

  function draw(ctx, m, p, W, H, t, prog, env) {
    const ph = L.tph(t), st = L.stage(W, H), w = st.w, u = st.u, mood = MOODS[p.mood] || MOODS.warm;
    const fx = sx => st.x + sx * st.w, fy = sy => st.y + sy * st.h, fireX = fx(0.5), fireY = fy(0.77), yG = fy(0.72);
    const fl = 0.86 + 0.08 * Math.sin(TAU * 3 * ph) + 0.06 * Math.sin(TAU * 5 * ph + 1.1) + 0.04 * Math.sin(TAU * 7 * ph + 2.3);
    ctx.save();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.fillStyle = vgrad(ctx, 0, yG, [[0, '#01030c'], [0.6, '#06101e'], [1, '#12243a']]); ctx.fillRect(0, 0, W, yG + 1);
    ctx.globalCompositeOperation = 'lighter';
    ctx.save(); ctx.translate(fx(0.62), fy(0.22)); ctx.rotate(0.5); ctx.scale(1, 0.18); glow(ctx, 0, 0, w * 1.2, '#5a78c8', 0.15); glow(ctx, 0, 0, w * 0.5, '#c8d8ff', 0.08); ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
    m.stars.forEach(s => { if (s.rank > p.stars) return; const a = s.a * (0.45 + 0.55 * Math.sin(TAU * (ph + s.ph)) ** 2), r = s.r * 1.3 * u; ctx.fillStyle = rgba(s.c < 0.2 ? '#cfe0ff' : s.c > 0.85 ? '#ffe8c8' : '#ffffff', a); ctx.fillRect(fx(s.x), fy(s.y), r * 2, r * 2); });
    const tree = (x, base, h, wd, tiers, lit, layer) => {
      ctx.fillStyle = layer ? '#030609' : '#060c14';
      for (let i = 0; i < tiers; i++) { const q0 = i / tiers, q1 = (i + 1.4) / tiers, ya = base - h * (1 - q0), yb = base - h * (1 - q1), hw = wd * (0.25 + 0.85 * q1); poly(ctx, [x, ya, x + hw, yb, x - hw, yb]); ctx.fill(); }
      ctx.fillRect(x - wd * 0.07, base - h * 0.08, wd * 0.14, h * 0.1);
      if (lit > 0.02) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = rgba(mood.glow, 0.22 * lit * fl); for (let i = Math.floor(tiers / 2); i < tiers; i++) { const q0 = i / tiers, q1 = (i + 1.4) / tiers, ya = base - h * (1 - q0), yb = base - h * (1 - q1), hw = wd * (0.25 + 0.85 * q1); poly(ctx, [x, ya + (yb - ya) * 0.6, x + hw, yb, x - hw, yb]); ctx.fill(); } ctx.globalCompositeOperation = 'source-over'; }
    };
    m.trees.filter(T => T.layer === 0).forEach(T => tree(fx(T.x), fy(0.72), T.h * st.h, T.w * w, T.tiers, clamp(1 - Math.abs(fx(T.x) - fireX) / (0.7 * w), 0, 1) * 0.5, 0));
    /* Boden mit Feuerschein */
    ctx.fillStyle = vgrad(ctx, yG, H, [[0, '#0a0e14'], [0.3, '#05070b'], [1, '#020306']]); ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, fy(0.74)); ctx.quadraticCurveTo(fx(0.3), fy(0.7), fx(0.5), fy(0.72)); ctx.quadraticCurveTo(fx(0.8), fy(0.7), W, fy(0.74)); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    m.trees.filter(T => T.layer === 1).forEach(T => tree(fx(T.x), fy(0.76), T.h * st.h * 1.4, T.w * w * 1.4, T.tiers, clamp(1 - Math.abs(fx(T.x) - fireX) / (0.6 * w), 0, 1) * 0.9, 1));
    ctx.globalCompositeOperation = 'lighter';
    ctx.save(); ctx.translate(fireX, fy(0.82)); ctx.scale(1, 0.3); glow(ctx, 0, 0, w * 0.8, mood.glow, 0.5 * fl); ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
    /* Zelt rechts im Schein */
    {
      const tx = fx(0.84), ty = fy(0.79), tw = 0.2 * w, th = 0.2 * w, g = ctx.createLinearGradient(tx - tw, 0, tx + tw, 0); g.addColorStop(0, mix('#c8603a', '#201016', 0.15 + 0.2 * (1 - fl))); g.addColorStop(0.6, '#4a2a2a'); g.addColorStop(1, '#10080c');
      ctx.fillStyle = g; poly(ctx, [tx, ty - th, tx + tw, ty, tx - tw, ty]); ctx.fill(); ctx.fillStyle = '#05030a'; poly(ctx, [tx - 0.012 * w, ty, tx, ty - th * 0.55, tx + 0.04 * w, ty]); ctx.fill();
      ctx.strokeStyle = rgba('#ffb070', 0.45 * fl); ctx.lineWidth = 0.004 * w; ctx.beginPath(); ctx.moveTo(tx, ty - th); ctx.lineTo(tx - tw, ty); ctx.stroke();
    }
    /* Steinring und Holzscheite */
    m.stones.forEach(s => { const x = fireX + Math.cos(s.a) * 0.14 * w, y = fireY + 0.025 * st.h + Math.sin(s.a) * 0.035 * w, r = s.r * w, lit = 0.3 + 0.7 * (0.5 - 0.5 * Math.sin(s.a)); const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.4, r * 0.1, x, y, r); g.addColorStop(0, mix('#7a7a86', mood.glow, 0.5 * lit * fl)); g.addColorStop(1, '#1a1a22'); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r * 1.3, r, 0, 0, TAU); ctx.fill(); });
    const log = (x0, y0, x1, y1, r) => { const g = ctx.createLinearGradient(0, y0 - r, 0, y0 + r); g.addColorStop(0, '#6a4020'); g.addColorStop(0.5, '#3a2010'); g.addColorStop(1, '#140a06'); ctx.strokeStyle = g; ctx.lineWidth = r * 2; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.strokeStyle = rgba('#ffb060', 0.35 * fl); ctx.lineWidth = r * 0.5; ctx.beginPath(); ctx.moveTo(x0, y0 - r * 0.6); ctx.lineTo(x1, y1 - r * 0.6); ctx.stroke(); };
    log(fx(0.4), fy(0.785), fx(0.6), fy(0.765), 0.02 * w); log(fx(0.42), fy(0.765), fx(0.58), fy(0.79), 0.018 * w); log(fx(0.44), fy(0.75), fx(0.56), fy(0.775), 0.014 * w);
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, fireX, fy(0.775), w * 0.22, mood.ember, 0.7 * fl);
    const baseY = fy(0.775), fh = (0.11 + 0.2 * p.fire) * st.h;
    const tongue = (T, k, c0, c1) => { const hh = fh * T.h * (0.72 + 0.2 * Math.sin(TAU * (T.k * ph + T.ph)) + 0.1 * Math.sin(TAU * (T.k2 * ph + T.ph2))) * k, sx = T.sw * w * Math.sin(TAU * (T.k * ph + T.ph + 0.25)) * (hh / fh), ww = T.w * w * k, x = fx(T.x), g = ctx.createLinearGradient(0, baseY, 0, baseY - hh); g.addColorStop(0, rgba(c0, 0.95)); g.addColorStop(0.55, rgba(c1, 0.7)); g.addColorStop(1, rgba(c1, 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - ww, baseY); ctx.bezierCurveTo(x - ww * 1.1, baseY - hh * 0.45, x + sx * 0.4 - ww * 0.3, baseY - hh * 0.75, x + sx, baseY - hh); ctx.bezierCurveTo(x + sx * 0.4 + ww * 0.3, baseY - hh * 0.75, x + ww * 1.1, baseY - hh * 0.45, x + ww, baseY); ctx.closePath(); ctx.fill(); };
    m.tongues.forEach(T => tongue(T, 1.15, mood.outer, mood.outer)); m.tongues.forEach(T => tongue(T, 0.85, mood.mid, mood.outer)); m.tongues.forEach(T => tongue(T, 0.5, mood.core, mood.mid));
    glow(ctx, fireX, fy(0.75), w * 0.1, mood.core, 0.18 * fl); glow(ctx, fireX, fy(0.7), w * 0.5, mood.glow, 0.18 * fl);
    /* Funken steigen hoch in den Himmel, Rauch zieht duenn mit */
    m.sparks.forEach(s => { if (s.rank > p.sparks) return; const q = fract(s.y + s.k * ph), x = fireX + (s.x - 0.5) * 0.1 * w + s.dx * w * q + Math.sin(TAU * (s.k * ph + s.ph)) * 0.03 * w * q, y = lerp(fy(0.74), fy(0.1), Math.pow(q, 0.85)), a = (1 - q) * s.a * (0.6 + 0.4 * Math.sin(TAU * (3 * q + s.ph)) ** 2); glow(ctx, x, y, (0.005 + 0.005 * s.s) * w * 2.2, q < 0.5 ? mood.core : mood.mid, a); });
    m.smoke.forEach(s => { const q = fract(ph + s.ph); glow(ctx, fireX + s.x * w + Math.sin(q * 5 + s.ph * 6) * 0.04 * w * q, lerp(fy(0.66), fy(0.2), q), (0.04 + 0.1 * q) * w, '#8090b0', 0.08 * (1 - q) * Math.min(1, q * 5)); });
    ctx.globalCompositeOperation = 'source-over';
    const vg = ctx.createRadialGradient(fireX, fy(0.7), w * 0.3, fireX, fy(0.7), Math.max(W, H) * 0.75); vg.addColorStop(0, rgba('#000000', 0)); vg.addColorStop(1, rgba('#000000', 0.5)); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  L.reg('campfire', {
    label: 'Lagerfeuer', code: 'LF', thumbSeed: 3,
    params: [
      { k: 'fire', label: 'Feuer', min: 0.2, max: 1, step: 0.01, def: 0.75 },
      { k: 'mood', label: 'Farbstimmung', opts: [['warm', 'Warmlicht'], ['glut', 'Glut'], ['blue', 'Blau']], def: 'warm' },
      { k: 'stars', label: 'Sterne', min: 0, max: 1, step: 0.01, def: 0.8 },
      { k: 'sparks', label: 'Funken', min: 0, max: 1, step: 0.01, def: 0.7 }
    ],
    build, draw,
    info(m, p) { return tr('{n} Sterne · Schleife {s} s', { n: m.stars.filter(s => s.rank <= p.stars).length, s: L.PERIOD }); }
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = { MOODS };
})(typeof self !== 'undefined' ? self : this);
