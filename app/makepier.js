'use strict';
/* i18n-done (Stufe 16): Erzeuger- und Reglernamen als Daten (Schluessel) auf Deutsch, englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16 (Runde 7): Erzeuger "Seesteg" (id 'lakepier'). Meldet sich ueber DotMakers.register an (Hilfen: makeloop.js, makeland.js).

   Gemalte Landschaft am Tag: See mit Holzsteg und Ruderboot, fernes Ufer mit Baeumen und Huegeln, Wolkenzug, Wellenglitzern, Schilf im Wind, Voegel; Regler season (0 bis 3)
   blendet Fruehling bis Winter. Ebenen (je eigene Bewegung): Wolken, Ufer und Baeume (leichtes Wiegen), Wasserglitzern und Wellen, Boot (Schaukeln), Schilf (Wind), Voegel,
   fallende Bluetenblaetter, Laub oder Schnee. Schleife 8 oder 12 s: Wolken, Voegel und Fallendes 1 bis 2 Umlaeufe, Boot 2 und 3, Schilf 1 und 2, Glitzern 2 bis 4. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const M = root.DotMakers || (typeof require !== 'undefined' ? require('./makers.js') : null);
  const L = root.DotMakeLoop || (typeof require !== 'undefined' ? require('./makeloop.js') : null);
  const D = root.DotMakeLand || (typeof require !== 'undefined' ? require('./makeland.js') : null);
  if (!M || !L || !D) return;
  const { TAU, clamp, lerp, mix, rgba, fract, glow, vgrad } = L;
  const YH = 0.43;   /* Horizont: fernes Ufer */

  function build(p, seed, W, H) {
    const R = M.rng(seed * 4409 + 71), trees = [], glints = [], reeds = [], birds = [], waves = [];
    for (let i = 0; i < 15; i++) trees.push({ x: -0.02 + i * 0.075 + R() * 0.04, s: 0.04 + 0.04 * R(), crown: D.mkCrown(R, 6), ph: R(), br: D.mkBranches(R, 3) });
    for (let i = 0; i < 120; i++) glints.push({ x: R(), d: Math.pow(R(), 0.8), ph: R(), k: 2 + Math.floor(R() * 3), s: 0.5 + R() });
    for (let i = 0; i < 16; i++) waves.push({ d: (i + R() * 0.6) / 16, ph: R(), a: 0.4 + 0.6 * R(), k: 1 + (i % 2) });
    for (let i = 0; i < 46; i++) { const left = i < 26; reeds.push({ x: left ? 0.0 + R() * 0.2 : 0.8 + R() * 0.2, h: 0.2 + 0.26 * R(), bend: (R() - 0.5) * 0.08 + (left ? 0.03 : -0.03), k: 1 + (i % 2), ph: R(), tip: R() < 0.3, z: R() }); }
    reeds.sort((a, b) => a.z - b.z);
    for (let i = 0; i < 3; i++) birds.push({ x: R(), y: 0.12 + 0.14 * R(), ph: R(), s: 0.016 + 0.008 * R() });
    return { W, H, trees, glints, reeds, birds, waves, clouds: D.mkClouds(R, 6), fall: { leaf: D.mkFall(R, 70), petal: D.mkFall(R, 60), snow: D.mkFall(R, 150) } };
  }

  function draw(ctx, m, p, W, H, t, prog, env) {
    const ph = L.tph(t), st = L.stage(W, H), w = st.w, h = st.h, u = st.u, s = D.seasonOf(p, ph), P = D.pal(s), wd = D.wind(p, ph);
    const X = sx => st.x + sx * w, Y = sy => st.y + sy * h, yH = Y(YH);
    ctx.save();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    /* Himmel, Sonne */
    ctx.fillStyle = vgrad(ctx, 0, yH, [[0, P.skyTop], [1, P.skyBot]]); ctx.fillRect(0, 0, W, yH + 2);
    ctx.globalCompositeOperation = 'lighter'; glow(ctx, X(0.8), Y(0.12), w * 0.5, P.sun, P.sunA * 0.9); glow(ctx, X(0.8), Y(0.12), w * 0.12, mix(P.sun, '#ffffff', 0.3), P.sunA); ctx.globalCompositeOperation = 'source-over';
    const nClouds = D.drawClouds(ctx, m.clouds, P, st, ph, 0.3);
    /* ferne Huegel */
    ctx.fillStyle = mix(P.hill1, P.haze, 0.45); ctx.beginPath(); ctx.moveTo(0, yH + 3); for (let i = 0; i <= 24; i++) { const sx = i / 24; ctx.lineTo(X(sx - 0.02) + (W - w) * 0 + (sx - 0.02 < 0 ? 0 : 0), Y(YH - 0.04 - 0.032 * Math.sin(sx * 7 + 1) - 0.018 * Math.sin(sx * 17 + 2))); } ctx.lineTo(W, yH + 3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = mix(P.hill2, P.haze, 0.3); ctx.beginPath(); ctx.moveTo(0, yH + 3); for (let i = 0; i <= 24; i++) { const sx = i / 24; ctx.lineTo(X(sx), Y(YH - 0.015 - 0.02 * Math.sin(sx * 5 + 2.4) - 0.01 * Math.sin(sx * 13))); } ctx.lineTo(W, yH + 3); ctx.closePath(); ctx.fill();
    /* Uferstreifen mit Baeumen (wiegen leicht) */
    let leafClusters = 0, blossoms = 0;
    ctx.fillStyle = P.grass2; ctx.fillRect(0, yH - 0.002 * h, W, 0.016 * h);
    m.trees.forEach(tr0 => {
      const bx = X(tr0.x), by = yH + 0.004 * h, sz = tr0.s * w, sway = Math.sin(TAU * (ph + tr0.ph)) * 0.01 * w * (0.4 + wd);
      ctx.strokeStyle = '#6a4a2a'; ctx.lineWidth = Math.max(2 * u, sz * 0.12); ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + sway * 0.4, by - sz * 1.0); ctx.stroke();
      if (P.leafAmt < 0.5) D.drawBranches(ctx, tr0.br, { P, x: bx + sway * 0.4, y: by - sz * 0.9, len: sz * 0.55, wid: sz * 0.07, sway: sway, u, col: '#6a4a2a' });
      const c = D.drawCrown(ctx, tr0.crown, { P, cx: bx + sway * 0.6, cy: by - sz * 1.45, rx: sz * 0.85, ry: sz * 0.55, r: sz * 0.62, sway: sway * 0.6 }); leafClusters += c.leaves; blossoms += c.blossoms;
    });
    ctx.fillStyle = P.grass; ctx.fillRect(0, yH + 0.006 * h, W, 0.008 * h);
    /* Wasser mit Spiegelung der Ufertoene */
    ctx.fillStyle = vgrad(ctx, yH + 0.012 * h, H, [[0, P.water2], [0.35, P.water], [1, mix(P.water, '#0b5a8c', 0.35)]]); ctx.fillRect(0, yH + 0.012 * h, W, H - yH);
    const refl = ctx.createLinearGradient(0, yH + 0.012 * h, 0, yH + 0.1 * h); refl.addColorStop(0, rgba(P.leaf2, 0.5)); refl.addColorStop(1, rgba(P.leaf2, 0)); ctx.fillStyle = refl; ctx.fillRect(0, yH + 0.012 * h, W, 0.1 * h);
    /* Wellenlinien und Glitzern */
    ctx.lineWidth = 2 * u;
    m.waves.forEach(wv => { const y = Y(YH + 0.03 + wv.d * 0.95), amp = (1 + 5 * wv.d) * u; ctx.strokeStyle = rgba('#ffffff', 0.2 + 0.18 * wv.a); ctx.beginPath(); for (let i = 0; i <= 40; i++) { const x = W * i / 40, yy = y + Math.sin(i * 0.7 + TAU * wv.k * ph + wv.ph * 6) * amp; if (i) ctx.lineTo(x, yy); else ctx.moveTo(x, yy); } ctx.stroke(); });
    let glints = 0;
    m.glints.forEach(g => {
      const b = Math.pow(Math.max(0, Math.sin(TAU * (g.k * ph + g.ph))), 3); if (b < 0.3) return;
      const y = Y(YH + 0.035 + g.d * 0.93), len = (0.012 + 0.05 * g.d) * w * g.s;
      ctx.fillStyle = rgba('#ffffff', Math.min(1, b)); ctx.beginPath(); ctx.ellipse(X(g.x), y, len, (1.2 + 2.2 * g.d) * u, 0, 0, TAU); ctx.fill(); glints++;
    });
    /* Steg: Holzplanken in Perspektive */
    const far = { y: 0.6, l: 0.4, r: 0.49 }, near = { y: 1.03, l: 0.06, r: 0.66 }, ex = (a, b, tt) => lerp(a, b, tt);
    ctx.fillStyle = rgba('#0b3a5c', 0.28); ctx.beginPath(); ctx.moveTo(X(far.l - 0.005), Y(far.y)); ctx.lineTo(X(far.r + 0.07), Y(far.y + 0.01)); ctx.lineTo(X(near.r + 0.1), Y(near.y)); ctx.lineTo(X(near.l + 0.06), Y(near.y)); ctx.closePath(); ctx.fill();
    for (let i = 0; i < 16; i++) {
      const t0 = Math.pow(i / 16, 1.55), t1 = Math.pow((i + 1) / 16, 1.55), y0 = ex(far.y, near.y, t0), y1 = ex(far.y, near.y, t1);
      const l0 = ex(far.l, near.l, t0), r0 = ex(far.r, near.r, t0), l1 = ex(far.l, near.l, t1), r1 = ex(far.r, near.r, t1);
      ctx.fillStyle = mix(i % 2 ? '#c8935a' : '#b9824a', '#ffe8c0', 0.12 * ((i * 7) % 3)); ctx.beginPath(); ctx.moveTo(X(l0), Y(y0)); ctx.lineTo(X(r0), Y(y0)); ctx.lineTo(X(r1), Y(y1 + 0.001)); ctx.lineTo(X(l1), Y(y1 + 0.001)); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = rgba('#5a381c', 0.55); ctx.lineWidth = Math.max(1.2 * u, 1.4 * u + 2.5 * u * t1); ctx.beginPath(); ctx.moveTo(X(l1), Y(y1)); ctx.lineTo(X(r1), Y(y1)); ctx.stroke();
      if (P.cover > 0.03) { ctx.fillStyle = rgba('#e2ecf8', 0.7 * P.cover); ctx.beginPath(); ctx.moveTo(X(l0 + 0.012), Y(y0 + 0.002)); ctx.lineTo(X(r0 - 0.012), Y(y0 + 0.002)); ctx.lineTo(X(r1 - 0.014), Y(y1 - 0.003)); ctx.lineTo(X(l1 + 0.014), Y(y1 - 0.003)); ctx.closePath(); ctx.fill(); }
    }
    ctx.strokeStyle = '#5a381c'; ctx.lineWidth = 3 * u; ctx.beginPath(); ctx.moveTo(X(far.l), Y(far.y)); ctx.lineTo(X(near.l), Y(near.y)); ctx.moveTo(X(far.r), Y(far.y)); ctx.lineTo(X(near.r), Y(near.y)); ctx.stroke();
    [far.l, far.r].forEach((px, i) => { const x = X(px) + (i ? 0.01 * w : -0.01 * w); ctx.fillStyle = '#7a5030'; ctx.fillRect(x - 0.012 * w, Y(far.y - 0.06), 0.024 * w, 0.075 * h); ctx.fillStyle = '#9a6a3c'; ctx.fillRect(x - 0.016 * w, Y(far.y - 0.066), 0.032 * w, 0.012 * h); if (P.cover > 0.03) { ctx.fillStyle = rgba('#e2ecf8', 0.95 * P.cover); ctx.fillRect(x - 0.017 * w, Y(far.y - 0.074), 0.034 * w, 0.01 * h); } });
    /* Boot (schaukelt) */
    const bobA = 3.2 * Math.sin(TAU * 2 * ph + 0.8) + 1.4 * Math.sin(TAU * 3 * ph), bx = X(0.76), by = Y(0.69) + 0.005 * h * Math.sin(TAU * 3 * ph), bw = 0.27 * w;
    ctx.fillStyle = rgba('#0b3a5c', 0.3); ctx.beginPath(); ctx.ellipse(bx, by + 0.03 * h, bw * 0.55, 0.012 * h, 0, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(bx, by); ctx.rotate(bobA * Math.PI / 180);
    ctx.fillStyle = '#e9573f'; ctx.beginPath(); ctx.moveTo(-bw * 0.5, -bw * 0.06); ctx.quadraticCurveTo(-bw * 0.42, bw * 0.2, -bw * 0.1, bw * 0.22); ctx.lineTo(bw * 0.18, bw * 0.22); ctx.quadraticCurveTo(bw * 0.44, bw * 0.18, bw * 0.52, -bw * 0.08); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(-bw * 0.47, bw * 0.0); ctx.quadraticCurveTo(-bw * 0.4, bw * 0.08, -bw * 0.12, bw * 0.1); ctx.lineTo(bw * 0.2, bw * 0.1); ctx.quadraticCurveTo(bw * 0.42, bw * 0.08, bw * 0.49, bw * -0.02); ctx.lineTo(bw * 0.49, bw * -0.05); ctx.lineTo(-bw * 0.5, bw * -0.05); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8a4e2a'; ctx.beginPath(); ctx.ellipse(0, -bw * 0.07, bw * 0.5, bw * 0.05, 0, 0, TAU); ctx.fill();
    if (P.cover > 0.03) { ctx.fillStyle = rgba('#e2ecf8', 0.92 * P.cover); ctx.beginPath(); ctx.ellipse(0, -bw * 0.085, bw * 0.45, bw * 0.04, 0, 0, TAU); ctx.fill(); }
    ctx.strokeStyle = '#6a4020'; ctx.lineWidth = 3.4 * u; ctx.beginPath(); ctx.moveTo(-bw * 0.15, -bw * 0.1); ctx.lineTo(-bw * 0.62, bw * 0.24); ctx.stroke();
    ctx.fillStyle = '#6a4020'; ctx.beginPath(); ctx.ellipse(-bw * 0.64, bw * 0.26, bw * 0.06, bw * 0.02, 0.8, 0, TAU); ctx.fill();
    ctx.restore();
    /* Voegel */
    const birdsN = m.birds.length;
    m.birds.forEach(b => { const x = X(fract(b.x + ph) * 1.2 - 0.1), y = Y(b.y) + Math.sin(TAU * (2 * ph + b.ph)) * 0.012 * h, f = Math.sin(TAU * 8 * ph + b.ph * 6), sz = b.s * w; ctx.strokeStyle = '#2a3a4a'; ctx.lineWidth = 2.4 * u; ctx.beginPath(); ctx.moveTo(x - sz, y - sz * 0.2 * f - sz * 0.15); ctx.quadraticCurveTo(x - sz * 0.4, y - sz * 0.5 * f - sz * 0.35, x, y); ctx.quadraticCurveTo(x + sz * 0.4, y - sz * 0.5 * f - sz * 0.35, x + sz, y - sz * 0.2 * f - sz * 0.15); ctx.stroke(); });
    /* Schilf im Wind */
    let reedsN = 0;
    m.reeds.forEach(r => {
      const bx0 = X(r.x), by0 = Y(1.02), hh = r.h * h * (0.8 + 0.3 * r.z), sw = wd * 0.05 * w * Math.sin(TAU * (r.k * ph + r.ph)) + r.bend * w, tx = bx0 + sw * (0.8 + r.z * 0.5), ty = by0 - hh;
      ctx.strokeStyle = r.z > 0.5 ? P.reed : mix(P.reed, '#1f6a2a', 0.3 * (1 - clamp(P.s - 2, 0, 1)));
      ctx.lineWidth = (3 + 3 * r.z) * u; ctx.beginPath(); ctx.moveTo(bx0, by0); ctx.quadraticCurveTo(bx0 + sw * 0.1, by0 - hh * 0.55, tx, ty); ctx.stroke();
      if (r.tip) { ctx.fillStyle = '#7a4a22'; ctx.beginPath(); ctx.ellipse(tx, ty + 0.014 * h, 0.009 * w, 0.024 * h, Math.atan2(sw, hh) * 0.6, 0, TAU); ctx.fill(); if (P.cover > 0.03) { ctx.fillStyle = rgba('#e2ecf8', P.cover); ctx.beginPath(); ctx.ellipse(tx, ty - 0.006 * h, 0.01 * w, 0.01 * h, 0, 0, TAU); ctx.fill(); } }
      reedsN++;
    });
    /* Uferrand vorn */
    ctx.fillStyle = P.grass; ctx.beginPath(); ctx.moveTo(0, Y(0.965)); ctx.quadraticCurveTo(X(0.12), Y(0.94), X(0.24), Y(0.975)); ctx.lineTo(X(0.24), H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(W, Y(0.97)); ctx.quadraticCurveTo(X(0.9), Y(0.945), X(0.76), Y(0.985)); ctx.lineTo(X(0.76), H); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    ctx.fillStyle = rgba(P.grass2, 0.7); ctx.fillRect(0, Y(0.99), W, H);
    const fl = D.drawFalling(ctx, m.fall, P, W, H, u, ph, null);
    ctx.restore();
    D.writeStats({ season: P.word, seasonValue: Math.round(s * 100) / 100, windStrength: Math.round(wd * 1000) / 1000, boatAngleDeg: Math.round(bobA * 100) / 100, glints, clouds: nClouds, leafClusters, blossoms, reeds: reedsN, birds: birdsN, fallingLeaves: fl.leaves, petals: fl.petals, snowflakes: fl.snow });
  }

  L.reg('lakepier', {
    label: 'Seesteg', code: 'SE', thumbSeed: 3,
    params: [
      { k: 'season', label: 'Jahreszeit', min: 0, max: 3, step: 0.01, def: 1 },
      { k: 'wind', label: 'Wind', min: 0, max: 1, step: 0.01, def: 0.5 },
      { k: 'seasonrun', label: 'Jahreszeit läuft', type: 'txt', max: 1, def: '', hidden: true }
    ],
    build, draw,
    info(m, p) { return tr('Jahreszeit {s} · Schleife {n} s', { s: tr(['Frühling', 'Sommer', 'Herbst', 'Winter'][Math.round(D.seasonOf(p, 0))]), n: L.PERIOD }); }
  });
})(typeof self !== 'undefined' ? self : this);
