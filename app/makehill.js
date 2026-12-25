'use strict';
/* i18n-done (Stufe 16): Erzeuger- und Reglernamen als Daten (Schluessel) auf Deutsch, englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16 (Runde 7): Erzeuger "Huegel" (id 'hill'). Meldet sich ueber DotMakers.register an (Hilfen: makeloop.js, makeland.js).

   Gemalte Landschaft am Tag: sanfte Huegel mit einem einzelnen grossen Baum und einer Waescheleine, Gras in Wellen (laufende Lichtbaender), ziehende Wolkenschatten, Wolken,
   Voegel, flatternde Waesche, Blumen im Vordergrund; Regler season (0 bis 3) blendet Fruehling bis Winter. Schleife 8 oder 12 s: Wolken und Schatten 1 Umlauf, Grasbaender 2,
   Waesche 2 bis 3 Schwingungen, Baum wiegt 1 und 2, Voegel 1, Fallendes 1 bis 2. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const M = root.DotMakers || (typeof require !== 'undefined' ? require('./makers.js') : null);
  const L = root.DotMakeLoop || (typeof require !== 'undefined' ? require('./makeloop.js') : null);
  const D = root.DotMakeLand || (typeof require !== 'undefined' ? require('./makeland.js') : null);
  if (!M || !L || !D) return;
  const { TAU, clamp, lerp, mix, rgba, fract, glow, vgrad } = L;
  /* Huegelkanten (Buehnenhoehe 0..1 an Stelle sx) */
  const hA = x => 0.43 + 0.035 * Math.sin(3.1 * x + 0.4) + 0.015 * Math.sin(8 * x);
  const hB = x => 0.52 + 0.04 * Math.sin(2.3 * x + 1.8) + 0.012 * Math.sin(7 * x + 1);
  const hC = x => 0.64 + 0.07 * Math.sin(1.7 * x + 3.4) + 0.012 * Math.sin(6 * x);
  const hD = x => 0.86 + 0.03 * Math.sin(2.2 * x + 0.3);
  const TX = 0.66, LX = 0.15;   /* Baum, Waeschestange */
  const CLOTH = ['#ff5a5a', '#ffffff', '#ffd23a', '#2fc8d8', '#6fd44a', '#ff8fc0'];

  function build(p, seed, W, H) {
    const R = M.rng(seed * 5231 + 17), blades = [], flowers = [], birds = [], cloth = [];
    for (let i = 0; i < 90; i++) blades.push({ x: R(), y: 0.9 + 0.1 * R(), h: 0.03 + 0.05 * R(), k: 1 + (i % 2), ph: R(), z: R() });
    for (let i = 0; i < 60; i++) flowers.push({ x: R(), y: 0.88 + 0.12 * R(), c: Math.floor(R() * 4), rank: R(), s: 0.008 + 0.01 * R(), ph: R() });
    for (let i = 0; i < 5; i++) birds.push({ x: 0.1 * i + R() * 0.08, y: 0.14 + 0.06 * R() + 0.012 * i, ph: R(), s: 0.015 + 0.006 * R() });
    for (let i = 0; i < 6; i++) cloth.push({ t: 0.1 + 0.8 * (i + R() * 0.4) / 6, w: 0.05 + 0.03 * R(), h: 0.07 + 0.06 * R(), ph: R(), k: 2 + (i % 2), c: i });
    return { W, H, blades, flowers, birds, cloth, crown: D.mkCrown(R, 48), br: D.mkBranches(R, 4), clouds: D.mkClouds(R, 6), shadows: [{ x: 0.1, y: 0.7, s: 0.26 }, { x: 0.62, y: 0.86, s: 0.2 }, { x: 0.38, y: 0.58, s: 0.16 }], fall: { leaf: D.mkFall(R, 70), petal: D.mkFall(R, 60), snow: D.mkFall(R, 150) } };
  }

  function draw(ctx, m, p, W, H, t, prog, env) {
    const ph = L.tph(t), st = L.stage(W, H), w = st.w, h = st.h, u = st.u, s = D.seasonOf(p, ph), P = D.pal(s), wd = D.wind(p, ph);
    const X = sx => st.x + sx * w, Y = sy => st.y + sy * h;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.fillStyle = vgrad(ctx, 0, Y(0.62), [[0, P.skyTop], [1, P.skyBot]]); ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter'; glow(ctx, X(0.22), Y(0.1), w * 0.5, P.sun, P.sunA * 0.85); glow(ctx, X(0.22), Y(0.1), w * 0.11, mix(P.sun, '#ffffff', 0.3), P.sunA); ctx.globalCompositeOperation = 'source-over';
    const nClouds = D.drawClouds(ctx, m.clouds, P, st, ph, 0.3);
    /* Huegel von hinten nach vorn; auf jedem: laufende Lichtbaender (Gras in Wellen) und Wolkenschatten */
    const hills = [[hA, mix(P.hill1, P.haze, 0.35), 0.1, 1], [hB, mix(P.hill2, P.haze, 0.18), 0.12, 2], [hC, P.grass, 0.16, 2], [hD, mix(P.grass, P.grass2, 0.3), 0.2, 3]];
    let bands = 0;
    hills.forEach((hl, hi) => {
      const path = () => { ctx.beginPath(); ctx.moveTo(0, H); for (let i = 0; i <= 40; i++) { const sx = i / 40; ctx.lineTo(X(sx), Y(hl[0](sx))); } ctx.lineTo(W, H); ctx.closePath(); };
      path(); ctx.fillStyle = hl[1]; ctx.fill();
      ctx.save(); path(); ctx.clip();
      const g = ctx.createLinearGradient(0, Y(hl[0](0.5) - 0.02), 0, Y(hl[0](0.5) + 0.3)); g.addColorStop(0, rgba('#ffffff', 0.2)); g.addColorStop(1, rgba(P.grass2, 0.28)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      if (hi > 0) {
        const nb = 7;
        for (let k = 0; k < nb; k++) { const x0 = fract(k / nb + hl[3] * ph) * (W + 0.5 * w) - 0.25 * w; ctx.fillStyle = rgba(hi === 3 ? '#e2ecf8' : P.sun, 0.13 + 0.05 * Math.sin(TAU * (ph + k * 0.3))); ctx.beginPath(); ctx.moveTo(x0, Y(0.4)); ctx.lineTo(x0 + 0.12 * w, Y(0.4)); ctx.lineTo(x0 + 0.02 * w, H); ctx.lineTo(x0 - 0.1 * w, H); ctx.closePath(); ctx.fill(); if (hi === 2 && x0 > -0.1 * w && x0 < W) bands++; }
      }
      if (hi > 0) m.shadows.forEach((sh, si) => { const sx = fract(sh.x + ph) * 1.6 - 0.3; ctx.fillStyle = rgba('#0b3a4a', 0.15 + 0.05 * hi / 3); ctx.beginPath(); ctx.ellipse(X(sx), Y(sh.y + 0.04 * hi), sh.s * w, 0.04 * h, 0, 0, TAU); ctx.fill(); });
      ctx.restore();
    });
    /* Baum auf dem mittleren Huegel */
    const bx = X(TX), by = Y(hC(TX)) + 0.01 * h, sway = wd * 0.03 * w * Math.sin(TAU * ph + 1) + 0.006 * w * Math.sin(TAU * 2 * ph);
    ctx.fillStyle = rgba('#0b3a4a', 0.2); ctx.beginPath(); ctx.ellipse(bx + 0.06 * w, by + 0.004 * h, 0.2 * w, 0.014 * h, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#7a5230'; ctx.beginPath(); ctx.moveTo(bx - 0.03 * w, by); ctx.quadraticCurveTo(bx - 0.016 * w, by - 0.12 * h, bx - 0.014 * w + sway * 0.1, by - 0.24 * h); ctx.lineTo(bx + 0.016 * w + sway * 0.1, by - 0.24 * h); ctx.quadraticCurveTo(bx + 0.02 * w, by - 0.12 * h, bx + 0.034 * w, by); ctx.closePath(); ctx.fill();
    ctx.fillStyle = rgba('#3a2412', 0.4); ctx.beginPath(); ctx.moveTo(bx + 0.006 * w, by); ctx.quadraticCurveTo(bx + 0.01 * w, by - 0.12 * h, bx + 0.006 * w + sway * 0.1, by - 0.24 * h); ctx.lineTo(bx + 0.016 * w + sway * 0.1, by - 0.24 * h); ctx.quadraticCurveTo(bx + 0.02 * w, by - 0.12 * h, bx + 0.034 * w, by); ctx.closePath(); ctx.fill();
    D.drawBranches(ctx, m.br, { P, x: bx + sway * 0.1, y: by - 0.23 * h, len: 0.1 * h, wid: 0.016 * w, sway, u, col: '#7a5230' });
    const cr = D.drawCrown(ctx, m.crown, { P, cx: bx + sway * 0.5, cy: by - 0.36 * h, rx: 0.27 * w, ry: 0.13 * h, r: 0.14 * w, sway: sway * 0.8 });
    /* Waescheleine: Stange links, Leine zum Stamm, Waesche flattert */
    const px = X(LX), pyBase = Y(hC(LX)) + 0.005 * h, pyTop = pyBase - 0.17 * h, tx = bx - 0.015 * w, ty = by - 0.13 * h, sag = 0.022 * h;
    ctx.strokeStyle = '#6a4a2a'; ctx.lineWidth = 5 * u; ctx.beginPath(); ctx.moveTo(px, pyBase); ctx.lineTo(px, pyTop); ctx.stroke();
    const lp = tt => [lerp(px, tx, tt), lerp(pyTop, ty, tt) + Math.sin(tt * Math.PI) * sag];
    ctx.strokeStyle = rgba('#2a2a2a', 0.85); ctx.lineWidth = 1.8 * u; ctx.beginPath(); for (let i = 0; i <= 24; i++) { const q = lp(i / 24); if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); } ctx.stroke();
    let swingSum = 0;
    m.cloth.forEach(c => {
      const q = lp(c.t), ang = wd * 26 * Math.sin(TAU * (c.k * ph + c.ph)) + 4 * Math.sin(TAU * (c.k * ph + c.ph) * 2), cw = c.w * w, ch = c.h * h, col = CLOTH[c.c];
      swingSum += Math.abs(ang);
      ctx.save(); ctx.translate(q[0], q[1]); ctx.rotate(ang * Math.PI / 180);
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(-cw / 2, 0); ctx.lineTo(cw / 2, 0); ctx.lineTo(cw / 2 + cw * 0.08 * Math.sin(TAU * (c.k * ph + c.ph + 0.2)), ch * 0.96); ctx.quadraticCurveTo(0, ch * (1.06 + 0.06 * Math.sin(TAU * (2 * ph + c.ph))), -cw / 2 - cw * 0.08 * Math.sin(TAU * (c.k * ph + c.ph)), ch * 0.96); ctx.closePath(); ctx.fill();
      ctx.fillStyle = rgba('#000000', 0.08); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(cw / 2, 0); ctx.lineTo(cw / 2, ch * 0.96); ctx.lineTo(0, ch * 1.03); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8d8b0'; ctx.fillRect(-cw * 0.3, -0.008 * h, 0.012 * w, 0.02 * h); ctx.fillRect(cw * 0.3 - 0.012 * w, -0.008 * h, 0.012 * w, 0.02 * h);
      ctx.restore();
    });
    const clothAngleDeg = swingSum / m.cloth.length;
    /* Voegel */
    m.birds.forEach(b => { const x = X(fract(b.x + ph) * 1.3 - 0.15), y = Y(b.y) + Math.sin(TAU * (2 * ph + b.ph)) * 0.015 * h, f = Math.sin(TAU * 8 * ph + b.ph * 6), sz = b.s * w; ctx.strokeStyle = '#2a3a4a'; ctx.lineWidth = 2.4 * u; ctx.beginPath(); ctx.moveTo(x - sz, y - sz * 0.2 * f - sz * 0.15); ctx.quadraticCurveTo(x - sz * 0.4, y - sz * 0.5 * f - sz * 0.35, x, y); ctx.quadraticCurveTo(x + sz * 0.4, y - sz * 0.5 * f - sz * 0.35, x + sz, y - sz * 0.2 * f - sz * 0.15); ctx.stroke(); });
    /* Vordergrund: Grashalme (wiegen) und Blumen */
    ctx.fillStyle = P.grass2; ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, Y(0.93)); ctx.quadraticCurveTo(X(0.5), Y(0.9), W, Y(0.94)); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    let blades = 0, flowers = 0;
    ctx.lineWidth = 3.4 * u;
    m.blades.forEach(b => { const x = X(b.x), y = Y(b.y), sw = (wd * 0.025 * w + 0.004 * w) * Math.sin(TAU * (b.k * ph + b.ph - b.x * 2)); ctx.strokeStyle = mix(P.grass2, P.grass, b.z); ctx.beginPath(); ctx.moveTo(x, y + 0.02 * h); ctx.quadraticCurveTo(x + sw * 0.2, y - b.h * h * 0.5, x + sw, y - b.h * h); ctx.stroke(); blades++; });
    m.flowers.forEach(f => {
      if (f.rank > P.flowers) return; const x = X(f.x) + wd * 0.01 * w * Math.sin(TAU * (ph + f.ph)), y = Y(f.y), r = f.s * w;
      ctx.strokeStyle = P.grass2; ctx.lineWidth = 2.4 * u; ctx.beginPath(); ctx.moveTo(x, y + 0.04 * h); ctx.lineTo(x, y); ctx.stroke();
      const col = P.s > 1.6 ? ['#f09a2c', '#d6402a', '#f4c030', '#fff0c8'][f.c] : ['#ff5a8a', '#ffd23a', '#ffffff', '#b07aff'][f.c];
      ctx.fillStyle = col; for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.arc(x + Math.cos(k * 1.2566) * r * 0.9, y + Math.sin(k * 1.2566) * r * 0.9, r * 0.7, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#ffe14a'; ctx.beginPath(); ctx.arc(x, y, r * 0.6, 0, TAU); ctx.fill(); flowers++;
    });
    if (P.cover > 0.03) { ctx.fillStyle = rgba('#e2ecf8', 0.75 * P.cover); ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, Y(0.95)); ctx.quadraticCurveTo(X(0.5), Y(0.92), W, Y(0.96)); ctx.lineTo(W, H); ctx.closePath(); ctx.fill(); }
    const fl = D.drawFalling(ctx, m.fall, P, W, H, u, ph, null);
    ctx.restore();
    D.writeStats({ season: P.word, seasonValue: Math.round(s * 100) / 100, windStrength: Math.round(wd * 1000) / 1000, clothAngleDeg: Math.round(clothAngleDeg * 100) / 100, leafClusters: cr.leaves, blossoms: cr.blossoms, clouds: nClouds, grassBands: bands, grassBlades: blades, flowers, birds: m.birds.length, fallingLeaves: fl.leaves, petals: fl.petals, snowflakes: fl.snow });
  }

  L.reg('hill', {
    label: 'Hügel', code: 'HU', thumbSeed: 3,
    params: [
      { k: 'season', label: 'Jahreszeit', min: 0, max: 3, step: 0.01, def: 1 },
      { k: 'wind', label: 'Wind', min: 0, max: 1, step: 0.01, def: 0.5 },
      { k: 'seasonrun', label: 'Jahreszeit läuft', type: 'txt', max: 1, def: '', hidden: true }
    ],
    build, draw,
    info(m, p) { return tr('Jahreszeit {s} · Schleife {n} s', { s: tr(['Frühling', 'Sommer', 'Herbst', 'Winter'][Math.round(D.seasonOf(p, 0))]), n: L.PERIOD }); }
  });
})(typeof self !== 'undefined' ? self : this);
