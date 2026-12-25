'use strict';
/* i18n-done (Stufe 16): Erzeuger- und Reglernamen als Daten (Schluessel) auf Deutsch, englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16 (Runde 7): Erzeuger "Gartenfenster" (id 'gardenwindow'). Meldet sich ueber DotMakers.register an (Hilfen: makeloop.js, makeland.js).

   Gemalter Blick von innen durch ein Fenster in den Garten: Vorhang (bewegt sich im Wind), Fensterkreuz, Fensterbank mit Topfpflanze im Vordergrund, draussen Baum, Zaun,
   Wiese, Huegel und Wolken; Regler season (0 bis 3) blendet Fruehling bis Winter (im Winter Eisblumen am Glas, Schnee draussen). Schleife 8 oder 12 s: Wolken 1 Umlauf,
   Vorhang 1 und 2 Schwingungen, Pflanze 1 und 2, Baum 1, Fallendes 1 bis 2, Sonnenlicht atmet 1. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const M = root.DotMakers || (typeof require !== 'undefined' ? require('./makers.js') : null);
  const L = root.DotMakeLoop || (typeof require !== 'undefined' ? require('./makeloop.js') : null);
  const D = root.DotMakeLand || (typeof require !== 'undefined' ? require('./makeland.js') : null);
  if (!M || !L || !D) return;
  const { TAU, clamp, lerp, mix, rgba, fract, glow, vgrad } = L;
  const WIN = { x0: 0.13, x1: 0.87, y0: 0.1, y1: 0.69 };   /* Fensteroeffnung (Buehnenanteile) */
  const SILL = 0.7;

  function build(p, seed, W, H) {
    const R = M.rng(seed * 6007 + 29), leaves = [], flowers = [], pickets = [], beds = [], folds = [];
    for (let i = 0; i < 14; i++) leaves.push({ a: -1.25 + 2.5 * (i + R() * 0.5) / 14, l: 0.07 + 0.05 * R(), k: 1 + (i % 2), ph: R(), tone: R() });
    for (let i = 0; i < 6; i++) flowers.push({ a: -0.9 + 1.8 * (i + 0.4 * R()) / 6, l: 0.1 + 0.05 * R(), c: i % 3, rank: (i + 0.5) / 6, ph: R() });
    for (let i = 0; i < 18; i++) pickets.push({ x: 0.0 + i / 17, h: 0.07 + 0.012 * R() });
    for (let i = 0; i < 26; i++) beds.push({ x: R(), c: Math.floor(R() * 4), rank: R(), r: 0.008 + 0.008 * R() });
    for (let i = 0; i < 8; i++) folds.push({ t: (i + 0.5) / 8, ph: R() });
    return { W, H, leaves, flowers, pickets, beds, folds, crown: D.mkCrown(R, 40), br: D.mkBranches(R, 4), clouds: D.mkClouds(R, 5), fall: { leaf: D.mkFall(R, 70), petal: D.mkFall(R, 60), snow: D.mkFall(R, 150) } };
  }

  function draw(ctx, m, p, W, H, t, prog, env) {
    const ph = L.tph(t), st = L.stage(W, H), w = st.w, h = st.h, u = st.u, s = D.seasonOf(p, ph), P = D.pal(s), wd = D.wind(p, ph);
    const X = sx => st.x + sx * w, Y = sy => st.y + sy * h;
    const wx0 = X(WIN.x0), wx1 = X(WIN.x1), wy0 = Y(WIN.y0), wy1 = Y(WIN.y1), midX = (wx0 + wx1) / 2, midY = Y(0.4);
    ctx.save();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    /* Zimmerwand */
    const wall = mix(P.wall, '#f2e0c0', 0.2 * (1 - P.cover)); ctx.fillStyle = vgrad(ctx, 0, H, [[0, mix(wall, '#ffffff', 0.15)], [1, mix(wall, '#d8b88a', 0.35)]]); ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = rgba('#ffffff', 0.35 * (1 - 0.6 * P.cover)); for (let i = 0; i < 8; i++) { ctx.fillRect(X(i / 8 + 0.02), 0, 0.006 * w, H); }
    /* draussen (am Fensterausschnitt abgeschnitten) */
    ctx.save(); ctx.beginPath(); ctx.rect(wx0, wy0, wx1 - wx0, wy1 - wy0); ctx.clip();
    ctx.fillStyle = vgrad(ctx, wy0, wy1, [[0, P.skyTop], [0.55, P.skyBot], [1, P.skyBot]]); ctx.fillRect(wx0, wy0, wx1 - wx0, wy1 - wy0);
    ctx.globalCompositeOperation = 'lighter'; glow(ctx, X(0.72), Y(0.18), w * 0.34, P.sun, P.sunA * 0.9); ctx.globalCompositeOperation = 'source-over';
    const nClouds = D.drawClouds(ctx, m.clouds, P, st, ph, 0.28);
    ctx.fillStyle = mix(P.hill1, P.haze, 0.35); ctx.beginPath(); ctx.moveTo(wx0, wy1); for (let i = 0; i <= 20; i++) { const sx = WIN.x0 + (WIN.x1 - WIN.x0) * i / 20; ctx.lineTo(X(sx), Y(0.45 + 0.03 * Math.sin(sx * 9 + 1) + 0.015 * Math.sin(sx * 21))); } ctx.lineTo(wx1, wy1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = vgrad(ctx, Y(0.5), wy1, [[0, P.grass], [1, mix(P.grass, P.grass2, 0.6)]]); ctx.beginPath(); ctx.moveTo(wx0, wy1); for (let i = 0; i <= 20; i++) { const sx = WIN.x0 + (WIN.x1 - WIN.x0) * i / 20; ctx.lineTo(X(sx), Y(0.52 + 0.02 * Math.sin(sx * 6 + 2))); } ctx.lineTo(wx1, wy1); ctx.closePath(); ctx.fill();
    /* Baum (wiegt) */
    const tx = X(0.3), tby = Y(0.6), sway = wd * 0.025 * w * Math.sin(TAU * ph + 0.5) + 0.004 * w * Math.sin(TAU * 2 * ph);
    ctx.fillStyle = '#7a5230'; ctx.beginPath(); ctx.moveTo(tx - 0.03 * w, tby + 0.02 * h); ctx.lineTo(tx - 0.014 * w, tby - 0.12 * h); ctx.lineTo(tx + 0.016 * w + sway * 0.1, tby - 0.12 * h); ctx.lineTo(tx + 0.034 * w, tby + 0.02 * h); ctx.closePath(); ctx.fill();
    D.drawBranches(ctx, m.br, { P, x: tx + sway * 0.1, y: tby - 0.11 * h, len: 0.09 * h, wid: 0.012 * w, sway, u, col: '#7a5230' });
    const cr = D.drawCrown(ctx, m.crown, { P, cx: tx + sway * 0.5, cy: tby - 0.2 * h, rx: 0.17 * w, ry: 0.07 * h, r: 0.085 * w, sway: sway * 0.8 });
    /* Zaun und Beet */
    m.pickets.forEach(pk => { const x = X(WIN.x0 + (WIN.x1 - WIN.x0) * pk.x), y = Y(0.58), pw = 0.034 * w; ctx.fillStyle = mix('#fbf6e6', '#c8d2e0', P.cover); ctx.beginPath(); ctx.moveTo(x - pw / 2, y + pk.h * h * 0.6); ctx.lineTo(x - pw / 2, y - pk.h * h * 0.3); ctx.lineTo(x, y - pk.h * h * 0.6); ctx.lineTo(x + pw / 2, y - pk.h * h * 0.3); ctx.lineTo(x + pw / 2, y + pk.h * h * 0.6); ctx.closePath(); ctx.fill(); ctx.fillStyle = rgba('#b0a080', 0.5); ctx.fillRect(x + pw * 0.15, y - pk.h * h * 0.3, pw * 0.35, pk.h * h * 0.9); if (P.cover > 0.03) { ctx.fillStyle = rgba('#e2ecf8', P.cover); ctx.beginPath(); ctx.moveTo(x - pw / 2 - 1, y - pk.h * h * 0.28); ctx.lineTo(x, y - pk.h * h * 0.62); ctx.lineTo(x + pw / 2 + 1, y - pk.h * h * 0.28); ctx.lineTo(x, y - pk.h * h * 0.4); ctx.closePath(); ctx.fill(); } });
    ctx.fillStyle = '#e8dcc0'; ctx.fillRect(wx0, Y(0.585), wx1 - wx0, 0.012 * h);
    let beds = 0;
    m.beds.forEach(b => { if (b.rank > P.flowers) return; const x = X(WIN.x0 + (WIN.x1 - WIN.x0) * b.x), y = Y(0.64) + b.x * 0.01 * h + (b.rank - 0.5) * 0.02 * h, r = b.r * w; ctx.fillStyle = P.s > 1.6 ? ['#f09a2c', '#d6402a', '#f4c030', '#fff0c8'][b.c] : ['#ff5a8a', '#ffd23a', '#ffffff', '#b07aff'][b.c]; ctx.beginPath(); ctx.arc(x + wd * 0.004 * w * Math.sin(TAU * (ph + b.x * 3)), y, r, 0, TAU); ctx.fill(); beds++; });
    const fl = D.drawFalling(ctx, m.fall, P, W, H, u, ph, { x: wx0, y: wy0, w: wx1 - wx0, h: wy1 - wy0 });
    ctx.restore();
    /* Sonnenlicht ueber die Fensterbank in den Raum (atmet mit den Wolken) */
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = rgba(P.sun, (0.2 + 0.08 * Math.sin(TAU * ph)) * P.sunA); ctx.beginPath(); ctx.moveTo(X(0.2), wy1); ctx.lineTo(X(0.8), wy1); ctx.lineTo(X(0.96), H); ctx.lineTo(X(0.04), H); ctx.closePath(); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
    /* Eisblumen im Winter */
    if (P.cover > 0.03) { [[wx0, wy0], [wx1, wy0], [wx0, wy1], [wx1, wy1]].forEach(c => { const g = ctx.createRadialGradient(c[0], c[1], 0, c[0], c[1], 0.3 * w); g.addColorStop(0, rgba('#e2ecf8', 0.6 * P.cover)); g.addColorStop(1, rgba('#ffffff', 0)); ctx.save(); ctx.beginPath(); ctx.rect(wx0, wy0, wx1 - wx0, wy1 - wy0); ctx.clip(); ctx.fillStyle = g; ctx.fillRect(c[0] - 0.3 * w, c[1] - 0.3 * w, 0.6 * w, 0.6 * w); ctx.restore(); }); }
    /* Fensterrahmen, Kreuz */
    const fr = 0.028 * w; ctx.fillStyle = mix('#fbfaf2', '#c8d2e0', P.cover); ctx.fillRect(wx0 - fr, wy0 - fr, wx1 - wx0 + 2 * fr, fr); ctx.fillRect(wx0 - fr, wy1, wx1 - wx0 + 2 * fr, fr * 0.6); ctx.fillRect(wx0 - fr, wy0, fr, wy1 - wy0); ctx.fillRect(wx1, wy0, fr, wy1 - wy0);
    ctx.fillRect(midX - 0.014 * w, wy0, 0.028 * w, wy1 - wy0); ctx.fillRect(wx0, midY - 0.011 * h, wx1 - wx0, 0.022 * h);
    ctx.strokeStyle = rgba('#8a7a60', 0.55); ctx.lineWidth = 2 * u; ctx.strokeRect(wx0 - fr, wy0 - fr, wx1 - wx0 + 2 * fr, wy1 - wy0 + 1.6 * fr); ctx.strokeRect(wx0, wy0, wx1 - wx0, wy1 - wy0);
    /* Fensterbank */
    ctx.fillStyle = '#e0b070'; ctx.fillRect(X(0.07), Y(SILL), 0.86 * w, 0.034 * h); ctx.fillStyle = '#f2cf98'; ctx.fillRect(X(0.07), Y(SILL), 0.86 * w, 0.01 * h); ctx.fillStyle = rgba('#5a3a1a', 0.25); ctx.fillRect(X(0.07), Y(SILL) + 0.034 * h, 0.86 * w, 0.012 * h);
    /* untere Wandvertaefelung */
    ctx.fillStyle = '#8fd8cc'; ctx.fillRect(0, Y(0.77), W, H - Y(0.77)); ctx.fillStyle = rgba('#ffffff', 0.5); ctx.fillRect(0, Y(0.77), W, 0.01 * h); ctx.strokeStyle = rgba('#3a8a80', 0.4); ctx.lineWidth = 2 * u; for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(X(i / 5), Y(0.78)); ctx.lineTo(X(i / 5), H); ctx.stroke(); }
    ctx.fillStyle = rgba('#ffffff', 0.18); ctx.fillRect(0, Y(0.9), W, 0.01 * h);
    /* Topfpflanze auf der Bank */
    const pxc = X(0.58), pyb = Y(SILL), potW = 0.15 * w, potH = 0.085 * h;
    let flowersN = 0;
    m.leaves.forEach(lf => {
      const a = lf.a + wd * 0.09 * Math.sin(TAU * (lf.k * ph + lf.ph)), len = lf.l * h * 1.25, ex = pxc + Math.sin(a) * len, ey = pyb - potH * 0.9 - Math.cos(a) * len;
      ctx.strokeStyle = mix('#2fa83a', '#6fd44a', lf.tone); ctx.lineWidth = 0.034 * w; ctx.beginPath(); ctx.moveTo(pxc, pyb - potH * 0.8); ctx.quadraticCurveTo(pxc + Math.sin(a) * len * 0.3, pyb - potH * 0.9 - Math.cos(a) * len * 0.8, ex, ey); ctx.stroke();
    });
    m.flowers.forEach(f => {
      const a = f.a + wd * 0.07 * Math.sin(TAU * (ph + f.ph)), len = f.l * h * 1.5, ex = pxc + Math.sin(a) * len, ey = pyb - potH * 0.9 - Math.cos(a) * len - 0.04 * h;
      ctx.strokeStyle = '#2f8a30'; ctx.lineWidth = 3 * u; ctx.beginPath(); ctx.moveTo(pxc, pyb - potH * 0.85); ctx.lineTo(ex, ey); ctx.stroke();
      if (f.rank > clamp(P.flowers + 0.15, 0, 1)) return;
      ctx.fillStyle = ['#ff5a8a', '#ffd23a', '#ff8a3a'][f.c]; for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.arc(ex + Math.cos(k * 1.047) * 0.016 * w, ey + Math.sin(k * 1.047) * 0.016 * w, 0.011 * w, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#fff3a0'; ctx.beginPath(); ctx.arc(ex, ey, 0.009 * w, 0, TAU); ctx.fill(); flowersN++;
    });
    ctx.fillStyle = '#d8643a'; ctx.beginPath(); ctx.moveTo(pxc - potW * 0.5, pyb - potH); ctx.lineTo(pxc + potW * 0.5, pyb - potH); ctx.lineTo(pxc + potW * 0.36, pyb); ctx.lineTo(pxc - potW * 0.36, pyb); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ec7a4a'; ctx.fillRect(pxc - potW * 0.55, pyb - potH * 1.12, potW * 1.1, potH * 0.2); ctx.fillStyle = rgba('#000000', 0.12); ctx.beginPath(); ctx.moveTo(pxc + potW * 0.1, pyb - potH); ctx.lineTo(pxc + potW * 0.5, pyb - potH); ctx.lineTo(pxc + potW * 0.36, pyb); ctx.lineTo(pxc + potW * 0.1, pyb); ctx.closePath(); ctx.fill();
    /* kleiner Kaktus links auf der Bank */
    const kx = X(0.34); ctx.fillStyle = '#e8c04a'; ctx.beginPath(); ctx.moveTo(kx - 0.04 * w, pyb - 0.05 * h); ctx.lineTo(kx + 0.04 * w, pyb - 0.05 * h); ctx.lineTo(kx + 0.03 * w, pyb); ctx.lineTo(kx - 0.03 * w, pyb); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3fb050'; ctx.beginPath(); ctx.ellipse(kx, pyb - 0.09 * h, 0.028 * w, 0.045 * h, 0, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(kx + 0.04 * w, pyb - 0.085 * h, 0.014 * w, 0.025 * h, 0.4, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#f4f8d8'; ctx.lineWidth = 1.5 * u; for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.moveTo(kx + (k - 2.5) * 0.009 * w, pyb - 0.1 * h + (k % 2) * 0.02 * h); ctx.lineTo(kx + (k - 2.5) * 0.014 * w, pyb - 0.11 * h + (k % 2) * 0.02 * h); ctx.stroke(); }
    /* Vorhaenge: Stange, zwei Bahnen mit Falten, Kante schwingt im Wind */
    const rodY = Y(0.075); ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 6 * u; ctx.beginPath(); ctx.moveTo(X(0.06), rodY); ctx.lineTo(X(0.94), rodY); ctx.stroke(); ctx.fillStyle = '#e8b050'; [0.06, 0.94].forEach(x => { ctx.beginPath(); ctx.arc(X(x), rodY, 0.014 * w, 0, TAU); ctx.fill(); });
    const yTop = rodY, yBot = Y(0.78), len = yBot - yTop; let swingDeg = 0;
    [-1, 1].forEach(side => {
      const base = side < 0 ? wx0 - 0.03 * w : wx1 + 0.03 * w, inner = side < 0 ? 0.22 : 0.78, a0 = wd * 0.04 * w, edge = y => { const q = (y - yTop) / len; return X(inner) + side * 0.0 + a0 * Math.sin(TAU * ph + q * 3.2 + (side < 0 ? 0 : 1.6)) * q; };
      const col = ['#ffe08a', '#ffc94a'];
      const g = ctx.createLinearGradient(Math.min(base, edge(yBot)), 0, Math.max(base, edge(yBot)), 0); g.addColorStop(side < 0 ? 0 : 1, col[1]); g.addColorStop(side < 0 ? 1 : 0, col[0]);
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(base, yTop); ctx.lineTo(side < 0 ? X(inner) : X(inner), yTop); for (let i = 0; i <= 20; i++) { const y = yTop + len * i / 20; ctx.lineTo(edge(y) + side * 0.012 * w * Math.sin(i * 1.3), y); } ctx.lineTo(base, yBot); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = rgba('#d09420', 0.55); ctx.lineWidth = 3 * u; m.folds.forEach(f => { const x0 = lerp(base, X(inner), f.t); ctx.beginPath(); ctx.moveTo(x0, yTop); for (let i = 1; i <= 12; i++) { const y = yTop + len * i / 12, q = i / 12; ctx.lineTo(lerp(x0, edge(y) + (x0 - base) * 0.0, q * q * 0.6) + a0 * 0.2 * Math.sin(TAU * ph + q * 3.2 + f.ph) * q, y); } ctx.stroke(); });
      ctx.fillStyle = rgba('#ffffff', 0.6); for (let i = 0; i < 9; i++) { const y = yTop + len * (0.12 + 0.09 * i), q = (y - yTop) / len; ctx.beginPath(); ctx.arc(lerp(base, edge(y), 0.3 + 0.4 * ((i * 5) % 7) / 7), y, 0.008 * w, 0, TAU); ctx.fill(); void q; }
      swingDeg = Math.max(swingDeg, Math.atan2(Math.abs(edge(yBot) - X(inner)), len) * 180 / Math.PI);
    });
    ctx.restore();
    D.writeStats({ season: P.word, seasonValue: Math.round(s * 100) / 100, windStrength: Math.round(wd * 1000) / 1000, curtainSwingDeg: Math.round(swingDeg * 100) / 100, leafClusters: cr.leaves, blossoms: cr.blossoms, clouds: nClouds, plantFlowers: flowersN, bedFlowers: beds, fallingLeaves: fl.leaves, petals: fl.petals, snowflakes: fl.snow });
  }

  L.reg('gardenwindow', {
    label: 'Gartenfenster', code: 'GF', thumbSeed: 3,
    params: [
      { k: 'season', label: 'Jahreszeit', min: 0, max: 3, step: 0.01, def: 1 },
      { k: 'wind', label: 'Wind', min: 0, max: 1, step: 0.01, def: 0.5 },
      { k: 'seasonrun', label: 'Jahreszeit läuft', type: 'txt', max: 1, def: '', hidden: true }
    ],
    build, draw,
    info(m, p) { return tr('Jahreszeit {s} · Schleife {n} s', { s: tr(['Frühling', 'Sommer', 'Herbst', 'Winter'][Math.round(D.seasonOf(p, 0))]), n: L.PERIOD }); }
  });
})(typeof self !== 'undefined' ? self : this);
