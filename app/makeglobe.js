'use strict';
/* i18n-done (Stufe 16): Erzeuger- und Reglernamen als Daten (Schluessel) auf Deutsch, englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16 (Runde 4): Erzeuger "Schneekugel" (id 'snowglobe'). Meldet sich ueber DotMakers.register an (Hilfen: makeloop.js).

   Gemalte Schneekugel auf einem Holzsockel: im Glas eine verschneite Nacht mit kleinem Haus (Fenster leuchten, Rauch steigt aus dem Schornstein), Tannen mit Lichtern,
   Schnee, der in der Kugel wirbelt; aussen Rand-Abdunklung, Glanzlicht, Spiegelung und Lichtschein auf dem Tisch. Schleife 8 oder 12 s: Schneeflocken fallen
   1 bis 3 Kugelhoehen und pendeln ganzzahlig, Rauch 1 Umlauf, Lichter funkeln mit 1 bis 3. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const M = root.DotMakers || (typeof require !== 'undefined' ? require('./makers.js') : null);
  const L = root.DotMakeLoop || (typeof require !== 'undefined' ? require('./makeloop.js') : null);
  if (!M || !L) return;
  const { TAU, clamp, lerp, fract, mix, rgba, glow, poly, vgrad } = L;

  const MOODS = {
    night: { top: '#07123a', bot: '#1a3a80', snow: '#e4eeff', shade: '#6a82c8', bg0: '#04081c', bg1: '#060e2c', bok: '#ffb060' },
    dusk: { top: '#2a1058', bot: '#a04a98', snow: '#fff0f8', shade: '#9a70c0', bg0: '#0c0620', bg1: '#1a0c38', bok: '#ff8ab0' },
    mint: { top: '#06283a', bot: '#1a7a8a', snow: '#e8fff8', shade: '#5aa0a8', bg0: '#02121c', bg1: '#041e28', bok: '#7affc8' }
  };
  const CX = 0.5, CY = 0.42, RR = 0.36;   /* Kugel: Mitte (Buehnenanteil), Radius (Buehnenbreite) */

  function build(p, seed, W, H) {
    const R = M.rng(seed * 6007 + 13), flakes = [], bokeh = [], stars = [], lights = [];
    for (let i = 0; i < 260; i++) { const z = R(); flakes.push({ x: R(), y: R(), z, k: 1 + Math.floor(z * 2.99), n: 1 + Math.floor(R() * 2), ph: R(), amp: 0.3 + R() * 0.7, rank: R() }); }
    for (let i = 0; i < 18; i++) bokeh.push({ x: R(), y: R() * 0.8, r: 0.02 + R() * 0.05, a: 0.06 + R() * 0.12, ph: R(), k: 1 + Math.floor(R() * 2) });
    for (let i = 0; i < 26; i++) stars.push({ x: R(), y: R() * 0.5, ph: R(), a: 0.4 + R() * 0.6 });
    for (let i = 0; i < 12; i++) lights.push({ u: (i + 0.5) / 12, tier: Math.floor(R() * 3), col: Math.floor(R() * 4), ph: R(), k: 1 + Math.floor(R() * 3) });
    return { W, H, flakes, bokeh, stars, lights };
  }

  function draw(ctx, m, p, W, H, t, prog, env) {
    const ph = L.tph(t), st = L.stage(W, H), w = st.w, u = st.u, mood = MOODS[p.mood] || MOODS.night;
    const fx = sx => st.x + sx * st.w, fy = sy => st.y + sy * st.h;
    const cx = fx(CX), cy = fy(CY), R0 = RR * w;
    const wl = (0.88 + 0.07 * Math.sin(TAU * 2 * ph) + 0.05 * Math.sin(TAU * 3 * ph + 1.4)) * p.glow;   /* Fensterlicht */
    ctx.save();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.fillStyle = vgrad(ctx, 0, H, [[0, mood.bg0], [0.7, mood.bg1], [1, mood.bg0]]); ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    m.bokeh.forEach(b => glow(ctx, fx(b.x), fy(b.y), b.r * w * 1.7, mood.bok, b.a * (0.6 + 0.4 * Math.sin(TAU * (b.k * ph + b.ph))) * 1.6));
    glow(ctx, cx, cy, R0 * 1.9, mood.bot, 0.3);
    ctx.globalCompositeOperation = 'source-over';
    /* Tisch */
    const ty = fy(0.8);
    ctx.fillStyle = vgrad(ctx, ty, H, [[0, '#1a1018'], [1, '#05030a']]); ctx.fillRect(0, ty, W, H - ty);
    ctx.fillStyle = rgba('#ffffff', 0.06); ctx.fillRect(0, ty, W, 0.003 * st.h);
    ctx.globalCompositeOperation = 'lighter';
    ctx.save(); ctx.translate(cx, ty + 0.05 * st.h); ctx.scale(1, 0.28); glow(ctx, 0, 0, w * 0.55, '#ffb060', 0.5 * wl); ctx.restore();
    ctx.save(); ctx.translate(cx, ty + 0.1 * st.h); ctx.scale(0.5, 1); glow(ctx, 0, 0, st.h * 0.16, mood.bot, 0.4); ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
    /* Sockel: Holz mit Messingringen */
    const by0 = cy + R0 * 0.88, by1 = ty + 0.012 * st.h, bw0 = R0 * 0.78, bw1 = R0 * 1.02;
    const bg = ctx.createLinearGradient(cx - bw1, 0, cx + bw1, 0); bg.addColorStop(0, '#120804'); bg.addColorStop(0.25, '#4a2a14'); bg.addColorStop(0.45, '#7a4a28'); bg.addColorStop(0.7, '#3a2010'); bg.addColorStop(1, '#0c0608');
    ctx.fillStyle = bg; poly(ctx, [cx - bw0, by0, cx + bw0, by0, cx + bw1, by1, cx - bw1, by1]); ctx.fill();
    const ring = (y, ww, hh) => { const g = ctx.createLinearGradient(cx - ww, 0, cx + ww, 0); g.addColorStop(0, '#5a4018'); g.addColorStop(0.35, '#ffe8a0'); g.addColorStop(0.6, '#c89a40'); g.addColorStop(1, '#3a2808'); ctx.fillStyle = g; ctx.fillRect(cx - ww, y, ww * 2, hh); };
    ring(by0 - 0.004 * st.h, bw0 * 1.04, 0.016 * st.h); ring(by1 - 0.02 * st.h, bw1 * 0.99, 0.016 * st.h);
    ctx.fillStyle = rgba('#ffe0a0', 0.5); ctx.fillRect(cx - bw0 * 0.45, (by0 + by1) / 2 - 0.012 * st.h, bw0 * 0.9, 0.024 * st.h);
    /* Innenleben der Kugel */
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R0 * 0.985, 0, TAU); ctx.clip();
    const sky = ctx.createLinearGradient(0, cy - R0, 0, cy + R0); sky.addColorStop(0, mood.top); sky.addColorStop(1, mood.bot);
    ctx.fillStyle = sky; ctx.fillRect(cx - R0, cy - R0, R0 * 2, R0 * 2);
    m.stars.forEach(s => { const sx = cx + (s.x - 0.5) * 1.5 * R0, sy = cy - R0 * 0.2 - s.y * R0 * 1.0; if (Math.hypot(sx - cx, sy - cy) < R0 * 0.95) { ctx.fillStyle = rgba('#ffffff', s.a * (0.5 + 0.5 * Math.sin(TAU * (ph + s.ph)))); ctx.fillRect(sx, sy, 2.2 * u, 2.2 * u); } });
    /* ferne Huegel und Boden */
    ctx.fillStyle = mood.shade; ctx.beginPath(); ctx.moveTo(cx - R0, cy + R0 * 0.35); ctx.quadraticCurveTo(cx - R0 * 0.45, cy + R0 * 0.08, cx, cy + R0 * 0.3); ctx.quadraticCurveTo(cx + R0 * 0.5, cy + R0 * 0.12, cx + R0, cy + R0 * 0.34); ctx.lineTo(cx + R0, cy + R0); ctx.lineTo(cx - R0, cy + R0); ctx.closePath(); ctx.fill();
    const gy = cy + R0 * 0.52, snowg = ctx.createLinearGradient(0, gy - R0 * 0.1, 0, cy + R0); snowg.addColorStop(0, mood.snow); snowg.addColorStop(1, mix(mood.snow, mood.shade, 0.7));
    ctx.fillStyle = snowg; ctx.beginPath(); ctx.moveTo(cx - R0, gy + R0 * 0.06); ctx.quadraticCurveTo(cx - R0 * 0.3, gy - R0 * 0.1, cx + R0 * 0.1, gy); ctx.quadraticCurveTo(cx + R0 * 0.6, gy + R0 * 0.1, cx + R0, gy - R0 * 0.02); ctx.lineTo(cx + R0, cy + R0); ctx.lineTo(cx - R0, cy + R0); ctx.closePath(); ctx.fill();
    /* Haus */
    const hx = cx - R0 * 0.36, hw = R0 * 0.5, hh = R0 * 0.34, hy = gy - hh + R0 * 0.02;
    const hg = ctx.createLinearGradient(hx - hw / 2, 0, hx + hw / 2, 0); hg.addColorStop(0, '#e8c898'); hg.addColorStop(1, '#8a5a3a');
    ctx.fillStyle = hg; ctx.fillRect(hx - hw / 2, hy, hw, hh);
    ctx.fillStyle = '#6a2a1c'; poly(ctx, [hx - hw * 0.62, hy + 0.01 * w, hx, hy - hh * 0.62, hx + hw * 0.62, hy + 0.01 * w]); ctx.fill();
    ctx.fillStyle = '#ffffff'; poly(ctx, [hx - hw * 0.64, hy + 0.012 * w, hx, hy - hh * 0.66, hx + hw * 0.64, hy + 0.012 * w, hx + hw * 0.54, hy + 0.012 * w, hx, hy - hh * 0.5, hx - hw * 0.54, hy + 0.012 * w]); ctx.fill();
    ctx.fillStyle = '#4a2418'; ctx.fillRect(hx + hw * 0.22, hy - hh * 0.62, hw * 0.12, hh * 0.4); ctx.fillStyle = '#fff'; ctx.fillRect(hx + hw * 0.2, hy - hh * 0.66, hw * 0.16, hh * 0.06);
    const win = (wx, wy, ww, wh) => { ctx.fillStyle = mix('#ff9a30', '#ffe8a0', 0.3 + 0.3 * wl); ctx.fillRect(wx, wy, ww, wh); ctx.fillStyle = '#4a2418'; ctx.fillRect(wx + ww / 2 - 0.5 * u, wy, 1 * u, wh); ctx.fillRect(wx, wy + wh / 2 - 0.5 * u, ww, 1 * u); };
    win(hx - hw * 0.36, hy + hh * 0.2, hw * 0.24, hh * 0.3); win(hx + hw * 0.12, hy + hh * 0.2, hw * 0.24, hh * 0.3);
    ctx.fillStyle = '#5a2a18'; ctx.fillRect(hx - hw * 0.1, hy + hh * 0.5, hw * 0.2, hh * 0.5);
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, hx - hw * 0.24, hy + hh * 0.35, R0 * 0.2, '#ffa040', 0.7 * wl); glow(ctx, hx + hw * 0.24, hy + hh * 0.35, R0 * 0.2, '#ffa040', 0.7 * wl);
    ctx.save(); ctx.translate(hx, gy + R0 * 0.06); ctx.scale(1, 0.3); glow(ctx, 0, 0, R0 * 0.45, '#ffb050', 0.55 * wl); ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
    /* Rauch: drei Wolken steigen auf (1 Umlauf) */
    for (let i = 0; i < 3; i++) { const q = fract(ph + i / 3), sx = hx + hw * 0.27 + Math.sin(q * 5 + i) * R0 * 0.03 * q + q * R0 * 0.06, sy = hy - hh * 0.66 - q * R0 * 0.34; ctx.fillStyle = rgba('#e8eaff', 0.55 * (1 - q) * Math.min(1, q * 6)); ctx.beginPath(); ctx.arc(sx, sy, R0 * (0.018 + 0.03 * q), 0, TAU); ctx.fill(); }
    /* Tannen mit Lichtern */
    const tree = (tx, ty0, s) => {
      const tw0 = R0 * s;
      ctx.fillStyle = '#4a2a14'; ctx.fillRect(tx - tw0 * 0.04, ty0 - tw0 * 0.1, tw0 * 0.08, tw0 * 0.12);
      for (let i = 0; i < 3; i++) { const apexY = ty0 - tw0 * (1.5 - i * 0.42), baseY = ty0 - tw0 * (0.55 - i * 0.42) + tw0 * 0.45 * 0.2, hwT = tw0 * (0.2 + i * 0.12) * 0.9; const g = ctx.createLinearGradient(tx - hwT, 0, tx + hwT, 0); g.addColorStop(0, '#0a5a38'); g.addColorStop(0.4, '#1f9c5c'); g.addColorStop(1, '#063e28'); ctx.fillStyle = g; poly(ctx, [tx, apexY, tx + hwT, baseY, tx - hwT, baseY]); ctx.fill(); ctx.fillStyle = '#f4f8ff'; poly(ctx, [tx, apexY, tx + hwT * 0.4, apexY + (baseY - apexY) * 0.4, tx - hwT * 0.4, apexY + (baseY - apexY) * 0.4]); ctx.fill(); }
    };
    tree(cx + R0 * 0.38, gy + R0 * 0.1, 0.62); tree(cx + R0 * 0.62, gy + R0 * 0.0, 0.42); tree(cx - R0 * 0.72, gy - R0 * 0.02, 0.4);
    const lc = ['#ff4a4a', '#ffd24a', '#5ac0ff', '#ff7af0'];
    ctx.globalCompositeOperation = 'lighter';
    m.lights.forEach(l => { const tw = 0.3 + 0.7 * Math.pow(0.5 + 0.5 * Math.sin(TAU * (l.k * ph + l.ph)), 2), lx = cx + R0 * 0.38 + (l.u - 0.5) * R0 * (0.2 + 0.1 * l.tier) * 1.2, ly = gy + R0 * 0.1 - R0 * (0.55 + 0.42 * l.tier) * 0.62 - R0 * 0.1; glow(ctx, lx, ly, R0 * 0.045, lc[l.col], 0.9 * tw); });
    ctx.globalCompositeOperation = 'source-over';
    /* Schnee im Glas: faellt und wirbelt, nur innerhalb der Kugel (Klappe) */
    const n = Math.round(260 * p.snow), sw = 0.03 + 0.13 * p.swirl;
    m.flakes.forEach((f, i) => {
      if (i >= n) return;
      const q = fract(f.y + f.k * ph), x = cx + (f.x - 0.5) * 2 * R0 + Math.sin(TAU * (f.n * ph + f.ph + q)) * sw * R0 * f.amp * 2, y = cy - R0 + q * 2 * R0, r = (1.3 + 2.8 * f.z * f.z) * u * (w / 900) * 1.0;
      ctx.fillStyle = rgba('#ffffff', 0.4 + 0.55 * f.z); ctx.beginPath(); ctx.arc(x, y, Math.max(1.4 * u, r), 0, TAU); ctx.fill();
    });
    ctx.restore();
    /* Glas: Randverdunkelung, Rand, Glanzlicht, Spiegelungen */
    const eg = ctx.createRadialGradient(cx, cy, R0 * 0.72, cx, cy, R0); eg.addColorStop(0, rgba('#000000', 0)); eg.addColorStop(0.85, rgba('#02061a', 0.35)); eg.addColorStop(1, rgba('#9ac0ff', 0.45));
    ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(cx, cy, R0, 0, TAU); ctx.fill();
    ctx.strokeStyle = rgba('#e4f0ff', 0.95); ctx.lineWidth = 0.011 * w; ctx.beginPath(); ctx.arc(cx, cy, R0, 0, TAU); ctx.stroke(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = rgba(mood.bot, 0.35); ctx.lineWidth = 0.035 * w; ctx.beginPath(); ctx.arc(cx, cy, R0 * 1.02, 0, TAU); ctx.stroke(); ctx.globalCompositeOperation = 'source-over';
    ctx.globalCompositeOperation = 'lighter';
    const gl = ctx.createLinearGradient(cx - R0 * 0.8, cy - R0 * 0.8, cx - R0 * 0.2, cy - R0 * 0.2); gl.addColorStop(0, rgba('#ffffff', 0.85)); gl.addColorStop(1, rgba('#ffffff', 0));
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(cx, cy, R0 * 0.9, Math.PI * 1.08, Math.PI * 1.45); ctx.arc(cx, cy, R0 * 0.8, Math.PI * 1.45, Math.PI * 1.08, true); ctx.closePath(); ctx.fill();
    glow(ctx, cx - R0 * 0.55, cy - R0 * 0.62, R0 * 0.1, '#ffffff', 0.7); glow(ctx, cx + R0 * 0.6, cy + R0 * 0.5, R0 * 0.08, '#ffffff', 0.35);
    const g2 = ctx.createLinearGradient(cx + R0 * 0.3, cy - R0 * 0.2, cx + R0 * 0.8, cy + R0 * 0.5); g2.addColorStop(0, rgba('#ffffff', 0)); g2.addColorStop(0.5, rgba('#ffffff', 0.1)); g2.addColorStop(1, rgba('#ffffff', 0));
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R0 * 0.97, 0, TAU); ctx.clip(); ctx.fillStyle = g2; ctx.fillRect(cx - R0, cy - R0, R0 * 2, R0 * 2); ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
    const vg = ctx.createRadialGradient(cx, cy, R0 * 0.9, cx, cy, Math.max(W, H) * 0.7); vg.addColorStop(0, rgba('#000000', 0)); vg.addColorStop(1, rgba('#000000', 0.5));
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  L.reg('snowglobe', {
    label: 'Schneekugel', code: 'SK', thumbSeed: 3,
    params: [
      { k: 'snow', label: 'Schnee', min: 0, max: 1, step: 0.01, def: 0.6 },
      { k: 'mood', label: 'Farbstimmung', opts: [['night', 'Nacht'], ['dusk', 'Dämmerung'], ['mint', 'Minze']], def: 'night' },
      { k: 'swirl', label: 'Wirbel', min: 0, max: 1, step: 0.01, def: 0.5 },
      { k: 'glow', label: 'Fensterlicht', min: 0.2, max: 1, step: 0.01, def: 0.85 }
    ],
    build, draw,
    info(m, p) { return tr('{n} Flocken · Schleife {s} s', { n: Math.round(260 * p.snow), s: L.PERIOD }); }
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = { MOODS };
})(typeof self !== 'undefined' ? self : this);
