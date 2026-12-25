'use strict';
/* i18n-done (Stufe 16): Erzeuger- und Reglernamen als Daten (Schluessel) auf Deutsch, englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16 (Runde 9): Erzeuger "Heiligabend" (id 'xmaseve'). Meldet sich ueber DotMakers.register an (Hilfen: makeloop.js, makeland.js).

   Gemaltes Wohnzimmer am Abend: grosses Sprossenfenster mit Schneefall, Laterne und verschneiter Strasse, Kerzen auf dem Fensterbrett, Kamin mit Feuer (Technik aus makefire.js)
   und Struempfen, Standuhr mit Pendel, Bilderrahmen, Sessel mit schlafender Katze (der Schwanz zuckt), Tasse mit Dampf, Teppich, geschmueckter Baum mit Lichterkette, Stern und
   Geschenken. Ebenen mit eigener Bewegung: Feuer und Funken, Schnee (drei Tiefen), Pendel, Katze (Atem, Schwanz), Dampf, Kerzenflammen, Baumlichter (Wellen), Vorhang, Struempfe.
   Schleife 8 oder 12 s: alles ganzzahlig. Geschichte (versteckter Regler story = '1', einmalig 20 s): Raum nur vom Kaminfeuer beleuchtet; Kerzen auf dem Fensterbrett zuenden bei
   3, 4,5, 6 und 7,5 s; die Lichterkette am Baum laeuft ab 12 s in Wellen von unten nach oben an, der Stern leuchtet bei 15,5 s; bei 17 bis 18,5 s faellt draussen ein Geschenk an
   das Fenster und bleibt auf dem Fensterbrett (aussen) liegen. Danach Endzustand als Schleife (ohne story laeuft der Endzustand). */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const M = root.DotMakers || (typeof require !== 'undefined' ? require('./makers.js') : null);
  const L = root.DotMakeLoop || (typeof require !== 'undefined' ? require('./makeloop.js') : null);
  const D = root.DotMakeLand || (typeof require !== 'undefined' ? require('./makeland.js') : null);
  if (!M || !L || !D) return;
  const { TAU, clamp, lerp, mix, rgba, fract, glow, vgrad, sm } = L;
  const STORY = 20, WARM = '#ffb45a', HOT = '#ffe2a0', FIRE = ['#e8441c', '#ffb232', '#fff2b8'];
  const ramp = (s, a, d) => clamp((s - a) / (d || 0.6), 0, 1);
  const WIN = { x0: 0.47, x1: 0.95, y0: 0.07, y1: 0.5 }, CANDLES = [3, 4.5, 6, 7.5];

  function build(p, seed, W, H) {
    const R = M.rng(seed * 7001 + 13), orn = [], chain = [], sparks = [], tongues = [], stock = [], gifts = [], houses = [], steam = [], stars = [];
    for (let i = 0; i < 34; i++) orn.push({ f: 0.1 + 0.8 * R(), a: R() * 2 - 1, c: ['#e0384a', '#ffd23a', '#4a8ae0', '#e8dcc8', '#b04ae0'][Math.floor(R() * 5)], r: 0.011 + 0.008 * R() });
    for (let i = 0; i < 64; i++) chain.push({ f: i / 63, c: ['#ffd070', '#ff7a5a', '#7ac8ff', '#ffe8a0'][i % 4] });
    for (let i = 0; i < 28; i++) sparks.push({ x: 0.1 + 0.18 * R(), k: 1 + Math.floor(R() * 2), s: 0.5 + R(), ph: R(), a: 0.5 + 0.5 * R() });
    for (let i = 0; i < 8; i++) tongues.push({ x: 0.13 + 0.16 * (i + R() * 0.5) / 8, w: 0.018 + 0.016 * R(), h: 0.5 + 0.5 * R(), k: [2, 3, 5, 7][Math.floor(R() * 4)], k2: [3, 4, 6][Math.floor(R() * 3)], ph: R(), ph2: R(), sw: 0.01 + 0.014 * R() });
    for (let i = 0; i < 5; i++) stock.push({ x: 0.06 + i * 0.062, c: ['#d8303a', '#2a8a4a', '#e8b03a', '#3a6ac8', '#c84a9a'][i], ph: R(), l: 0.05 + 0.02 * R() });
    [[0.56, 0.9, 0.07, 0.05, '#c8303a', '#ffd23a'], [0.64, 0.92, 0.09, 0.06, '#2a8a4a', '#e8dcc8'], [0.72, 0.94, 0.06, 0.045, '#3a6ac8', '#ffd23a'], [0.88, 0.93, 0.1, 0.07, '#e8b03a', '#c8303a'], [0.95, 0.95, 0.07, 0.05, '#b04ae0', '#e8dcc8'], [0.8, 0.96, 0.05, 0.04, '#e86a3a', '#e8dcc8'], [0.6, 0.96, 0.05, 0.04, '#4ac8c8', '#c8303a']].forEach(g => gifts.push({ x: g[0], y: g[1], w: g[2], h: g[3], c: g[4], r: g[5] }));
    for (let i = 0; i < 7; i++) houses.push({ x: WIN.x0 + 0.02 + i * 0.07, h: 0.03 + 0.04 * R(), w: 0.055, th: R() });
    for (let i = 0; i < 6; i++) steam.push({ ph: R(), s: 0.7 + 0.6 * R(), dx: (R() - 0.5) * 0.4 });
    for (let i = 0; i < 40; i++) stars.push({ x: WIN.x0 + (WIN.x1 - WIN.x0) * R(), y: WIN.y0 + 0.2 * R(), r: 0.6 + R(), ph: R() });
    return { W, H, orn, chain, sparks, tongues, stock, gifts, houses, steam, stars, crown: D.mkFall(R, 150), clouds: D.mkClouds(R, 3) };
  }

  function draw(ctx, m, p, W, H, t, prog, env) {
    const ph = L.tph(t), st = L.stage(W, H), w = st.w, h = st.h, u = st.u, X = sx => st.x + sx * w, Y = sy => st.y + sy * h;
    const SO = D.storyOf(p, t, 15), story = SO.on, s = SO.s, lv = D.lvOf(s);
    const cOn = CANDLES.map(c => lv(c, 0.5)), candlesLit = cOn.filter(v => v > 0.3).length, treeF = ramp(s, 11, 3) * (1 - ramp(s, 17.5, 2.3)), starOn = ramp(s, 14, 0.8) * (1 - ramp(s, 16, 0.5));
    const lvl = 0.42 + 0.3 * (cOn.reduce((a, b) => a + b, 0) / 4) + 0.28 * treeF, lights = [], wx0 = X(WIN.x0), wx1 = X(WIN.x1), wy0 = Y(WIN.y0), wy1 = Y(WIN.y1);
    let treeLit = 0, flakes = 0, flameSum = 0;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    /* Wand mit Tapete */
    ctx.fillStyle = vgrad(ctx, 0, H, [[0, '#4a2a3a'], [0.7, '#3a2234'], [1, '#2a1a28']]); ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = rgba('#8a5a5a', 0.22); for (let i = 0; i < 12; i++) ctx.fillRect(X(i / 11 - 0.01), 0, 0.012 * w, Y(0.78)); ctx.fillStyle = rgba('#c8a06a', 0.1); for (let j = 0; j < 14; j++) for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(X(0.04 + i * 0.18 + (j % 2) * 0.09), Y(0.04 + j * 0.055), 0.012 * w, 0, TAU); ctx.fill(); }
    /* Fenster: draussen (abgeschnitten) */
    ctx.save(); ctx.beginPath(); ctx.rect(wx0, wy0, wx1 - wx0, wy1 - wy0); ctx.clip();
    ctx.fillStyle = vgrad(ctx, wy0, wy1, [[0, '#0e2050'], [0.6, '#2a4a8a'], [1, '#4a6aa8']]); ctx.fillRect(wx0, wy0, wx1 - wx0, wy1 - wy0);
    m.stars.forEach(q => { const a = 0.3 + 0.7 * Math.sin(TAU * (ph + q.ph)) ** 2; ctx.fillStyle = rgba('#e8f0ff', a); ctx.fillRect(X(q.x), Y(q.y), q.r * 2 * u, q.r * 2 * u); });
    ctx.fillStyle = '#1a2850'; m.houses.forEach(hs => { const x = X(hs.x), bw = hs.w * w, bh = hs.h * h, by = Y(0.4); ctx.fillRect(x, by - bh, bw, bh + 0.02 * h); ctx.beginPath(); ctx.moveTo(x - 3 * u, by - bh); ctx.lineTo(x + bw / 2, by - bh - 0.025 * h); ctx.lineTo(x + bw + 3 * u, by - bh); ctx.closePath(); ctx.fill(); ctx.fillStyle = rgba('#dce8f8', 0.85); ctx.beginPath(); ctx.moveTo(x - 3 * u, by - bh); ctx.lineTo(x + bw / 2, by - bh - 0.025 * h); ctx.lineTo(x + bw + 3 * u, by - bh); ctx.lineTo(x + bw / 2, by - bh - 0.012 * h); ctx.closePath(); ctx.fill(); ctx.fillStyle = mix('#ffcf7a', '#1a2850', 0.1 + 0.5 * hs.th); ctx.fillRect(x + bw * 0.3, by - bh * 0.7, bw * 0.4, bh * 0.35); ctx.fillStyle = '#1a2850'; });
    ctx.fillStyle = vgrad(ctx, Y(0.38), wy1, [[0, '#8aa4d4'], [1, '#6a84b8']]); ctx.fillRect(wx0, Y(0.4), wx1 - wx0, wy1 - Y(0.4));
    const lx = X(0.6); ctx.fillStyle = '#10163a'; ctx.fillRect(lx - 3 * u, Y(0.22), 6 * u, Y(0.42) - Y(0.22)); ctx.fillStyle = '#ffe8b0'; ctx.fillRect(lx - 0.012 * w, Y(0.2), 0.024 * w, 0.03 * h); ctx.globalCompositeOperation = 'lighter'; glow(ctx, lx, Y(0.21), 0.14 * w, WARM, 0.9); ctx.fillStyle = rgba(WARM, 0.14); ctx.beginPath(); ctx.moveTo(lx - 0.01 * w, Y(0.23)); ctx.lineTo(lx + 0.01 * w, Y(0.23)); ctx.lineTo(lx + 0.14 * w, Y(0.47)); ctx.lineTo(lx - 0.14 * w, Y(0.47)); ctx.closePath(); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
    flakes = D.snowIn(ctx, m.crown, Math.round(m.crown.length * clamp(+p.snow, 0, 1)), { x: wx0, y: wy0, w: wx1 - wx0, h: wy1 - wy0 }, ph, u, 0.78);
    /* Geschenk draussen: faellt bei 13 bis 14,2 s auf das Fensterbrett, wird bei 17 bis 19 s an einem Faden wieder hinaufgezogen */
    const gq = ramp(s, 13, 1.2), gup = ramp(s, 17, 2), gy = lerp(wy0 - 0.05 * h, Y(0.455), gq * gq) - gup * gup * (Y(0.455) - wy0 + 0.12 * h), gx = X(0.84);
    if (s >= 13 && s < 19.3) { if (gup > 0) { ctx.strokeStyle = rgba('#e8dcc8', 0.9); ctx.lineWidth = 2 * u; ctx.beginPath(); ctx.moveTo(gx, wy0 - 0.02 * h); ctx.lineTo(gx, gy - 0.03 * w); ctx.stroke(); } ctx.save(); ctx.translate(gx, gy); ctx.rotate(0.3 * (1 - gq)); ctx.fillStyle = '#e0384a'; ctx.fillRect(-0.03 * w, -0.03 * w, 0.06 * w, 0.045 * w); ctx.fillStyle = '#ffd23a'; ctx.fillRect(-0.006 * w, -0.03 * w, 0.012 * w, 0.045 * w); ctx.fillRect(-0.03 * w, -0.012 * w, 0.06 * w, 0.01 * w); ctx.beginPath(); ctx.arc(-0.01 * w, -0.036 * w, 0.01 * w, 0, TAU); ctx.arc(0.01 * w, -0.036 * w, 0.01 * w, 0, TAU); ctx.fill(); ctx.restore(); if (gq < 1) { ctx.globalCompositeOperation = 'lighter'; for (let k = 0; k < 8; k++) glow(ctx, gx + Math.sin(k * 2) * 0.02 * w, gy - k * 0.02 * h, 0.012 * w, '#fff0b0', 0.8 * (1 - k / 8)); ctx.globalCompositeOperation = 'source-over'; } }
    ctx.restore();
    const gifts = 7 + (s >= 14.2 && s < 18.8 ? 1 : 0);
    /* Fensterrahmen, Sprossen, Vorhaenge, Fensterbrett mit Kerzen */
    ctx.strokeStyle = '#e8dcc8'; ctx.lineWidth = 0.014 * w; ctx.strokeRect(wx0, wy0, wx1 - wx0, wy1 - wy0); ctx.lineWidth = 0.008 * w; for (let i = 1; i < 3; i++) { ctx.beginPath(); ctx.moveTo(wx0 + (wx1 - wx0) * i / 3, wy0); ctx.lineTo(wx0 + (wx1 - wx0) * i / 3, wy1); ctx.stroke(); } for (let j = 1; j < 4; j++) { ctx.beginPath(); ctx.moveTo(wx0, wy0 + (wy1 - wy0) * j / 4); ctx.lineTo(wx1, wy0 + (wy1 - wy0) * j / 4); ctx.stroke(); }
    ctx.strokeStyle = rgba('#ffffff', 0.1); ctx.lineWidth = 0.02 * w; ctx.beginPath(); ctx.moveTo(wx0 + 0.05 * w, wy0 + 0.05 * h); ctx.lineTo(wx0 + 0.2 * w, wy0 + 0.35 * h); ctx.stroke();
    [-1, 1].forEach(sd => { const bx = sd < 0 ? wx0 - 0.02 * w : wx1 + 0.02 * w, sw = Math.sin(TAU * ph + (sd < 0 ? 0 : 1.4)) * 0.006 * w; ctx.fillStyle = '#1f5a3a'; ctx.beginPath(); ctx.moveTo(bx - sd * 0.0, wy0 - 0.02 * h); ctx.lineTo(bx + sd * 0.07 * w, wy0 - 0.02 * h); for (let i = 0; i <= 12; i++) { const y = wy0 - 0.02 * h + (wy1 - wy0 + 0.1 * h) * i / 12; ctx.lineTo(bx + sd * (0.06 + 0.012 * Math.sin(i * 1.4)) * w * (1 - i / 40) + sw * i / 12, y); } ctx.lineTo(bx, wy1 + 0.08 * h); ctx.closePath(); ctx.fill(); ctx.strokeStyle = rgba('#0a2a1a', 0.6); ctx.lineWidth = 2.4 * u; for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(bx + sd * i * 0.013 * w, wy0); ctx.lineTo(bx + sd * i * 0.013 * w + sw, wy1 + 0.05 * h); ctx.stroke(); } });
    ctx.fillStyle = '#d8b888'; ctx.fillRect(wx0 - 0.03 * w, wy1, wx1 - wx0 + 0.06 * w, 0.03 * h); ctx.fillStyle = '#f0d8a8'; ctx.fillRect(wx0 - 0.03 * w, wy1, wx1 - wx0 + 0.06 * w, 0.008 * h);
    CANDLES.forEach((c, i) => { const x = X(0.55 + i * 0.1), by = wy1, ch = 0.06 * h, on = cOn[i]; ctx.fillStyle = ['#f0e4c8', '#e8c8c8', '#f0e4c8', '#c8e0d0'][i]; ctx.fillRect(x - 0.014 * w, by - ch, 0.028 * w, ch); ctx.fillStyle = '#c8a050'; ctx.fillRect(x - 0.02 * w, by - 0.006 * h, 0.04 * w, 0.006 * h); const off = 19.3 - 3.3 * clamp(c / 15, 0, 1), sm0 = s >= off ? clamp(Math.min((s - off) / 0.3, (off + 1.4 - s) / 0.6, (19.95 - s) / 0.4), 0, 1) : 0; if (sm0 > 0.02) { ctx.globalCompositeOperation = 'lighter'; for (let k = 0; k < 7; k++) { const q = k / 6, sy = by - ch - q * 0.1 * h, sx = x + Math.sin(q * 9 + TAU * (3 * ph + i)) * 0.012 * w * (0.4 + q); glow(ctx, sx, sy, (0.006 + 0.012 * q) * w, '#d8e0f0', 0.45 * sm0 * (1 - q * 0.6)); } ctx.globalCompositeOperation = 'source-over'; }
      if (on > 0.05) { const fh = (0.03 + 0.008 * Math.sin(TAU * ((2 + i) * ph + i))) * h * on; flameSum += fh; D.flame(ctx, x, by - ch, fh, 0.008 * w, Math.sin(TAU * ((3 + i) * ph + i * 0.3)) * 0.004 * w, FIRE); lights.push([x, by - ch - fh * 0.4, 0.075 * w, HOT, 0.5 * on]); } });
    /* Kamin */
    const kx0 = X(0.02), kx1 = X(0.34), ky0 = Y(0.44), ky1 = Y(0.78);
    ctx.fillStyle = '#7a6a64'; ctx.fillRect(kx0, ky0, kx1 - kx0, ky1 - ky0); ctx.strokeStyle = rgba('#4a3a38', 0.7); ctx.lineWidth = 2.4 * u; for (let j = 0; j < 9; j++) for (let i = 0; i < 6; i++) { ctx.strokeRect(kx0 + (i + (j % 2) * 0.5) * (kx1 - kx0) / 5.5 - 0.02 * w, ky0 + j * (ky1 - ky0) / 9, (kx1 - kx0) / 5.5, (ky1 - ky0) / 9); }
    ctx.fillStyle = '#120a0a'; ctx.fillRect(X(0.07), Y(0.52), X(0.29) - X(0.07), ky1 - Y(0.52)); ctx.fillStyle = '#2a1a14'; ctx.fillRect(X(0.07), Y(0.52), X(0.29) - X(0.07), 0.012 * h);
    ctx.fillStyle = '#6a4a30'; ctx.fillRect(kx0 - 0.02 * w, ky0 - 0.02 * h, kx1 - kx0 + 0.04 * w, 0.022 * h); ctx.fillStyle = '#8a6a44'; ctx.fillRect(kx0 - 0.02 * w, ky0 - 0.02 * h, kx1 - kx0 + 0.04 * w, 0.006 * h);
    ctx.globalCompositeOperation = 'lighter'; glow(ctx, X(0.18), Y(0.74), 0.34 * w, '#ff8030', 0.5); ctx.globalCompositeOperation = 'source-over';
    const fl = 0.85 + 0.08 * Math.sin(TAU * 3 * ph) + 0.05 * Math.sin(TAU * 5 * ph + 1.1) + 0.04 * Math.sin(TAU * 7 * ph + 2.3), baseY = Y(0.775), fh0 = (0.1 + 0.1 * clamp(+p.fire, 0, 1)) * h;
    ctx.fillStyle = '#4a2a18'; [[0.09, 0.015], [0.15, 0.03], [0.2, 0.012]].forEach((lg, i) => { ctx.save(); ctx.translate(X(lg[0] + 0.05), baseY + 0.004 * h); ctx.rotate(i % 2 ? 0.08 : -0.06); ctx.fillRect(-0.08 * w, -0.012 * h, 0.16 * w, 0.024 * h); ctx.restore(); });
    m.tongues.forEach(T => { const hh = fh0 * T.h * (0.72 + 0.2 * Math.sin(TAU * (T.k * ph + T.ph)) + 0.1 * Math.sin(TAU * (T.k2 * ph + T.ph2))); flameSum += hh; D.flame(ctx, X(T.x), baseY, hh, T.w * w, T.sw * w * Math.sin(TAU * (T.k * ph + T.ph + 0.25)) * (hh / fh0), FIRE); });
    ctx.globalCompositeOperation = 'lighter'; glow(ctx, X(0.18), Y(0.7), 0.1 * w, HOT, 0.3 * fl); m.sparks.forEach(sp => { const q = fract(sp.ph + sp.k * ph), x = X(sp.x) + Math.sin(TAU * (sp.k * ph + sp.ph)) * 0.03 * w * q, y = lerp(Y(0.74), Y(0.5), q); glow(ctx, x, y, 0.008 * w * sp.s, HOT, (1 - q) * sp.a); }); ctx.globalCompositeOperation = 'source-over';
    lights.push([X(0.18), Y(0.7), 0.7 * w, '#ff8030', 0.55 * fl]);
    m.stock.forEach(sk => { const x = X(sk.x), y = ky0 - 0.015 * h, l = sk.l * h * 1.2, sw = Math.sin(TAU * (2 * ph + sk.ph)) * 0.008 * w; ctx.fillStyle = sk.c; ctx.beginPath(); ctx.moveTo(x - 0.014 * w, y); ctx.lineTo(x + 0.014 * w, y); ctx.lineTo(x + 0.012 * w + sw, y + l); ctx.quadraticCurveTo(x + 0.03 * w + sw, y + l + 0.012 * h, x + 0.025 * w + sw, y + l + 0.02 * h); ctx.lineTo(x - 0.012 * w + sw, y + l + 0.016 * h); ctx.lineTo(x - 0.014 * w + sw * 0.5, y + l); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#e8dcc8'; ctx.fillRect(x - 0.017 * w, y, 0.034 * w, 0.008 * h); });
    /* Standuhr mit Pendel, Bilderrahmen */
    const cx0 = X(0.2), cx1 = X(0.31), cy0 = Y(0.12), cy1 = Y(0.4), pend = 11 * Math.sin(TAU * 4 * ph);
    ctx.fillStyle = '#5a3a22'; ctx.fillRect(cx0, cy0 + 0.02 * h, cx1 - cx0, cy1 - cy0 - 0.02 * h); ctx.beginPath(); ctx.moveTo(cx0 - 0.008 * w, cy0 + 0.02 * h); ctx.lineTo((cx0 + cx1) / 2, cy0 - 0.012 * h); ctx.lineTo(cx1 + 0.008 * w, cy0 + 0.02 * h); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8dcc0'; ctx.beginPath(); ctx.arc((cx0 + cx1) / 2, cy0 + 0.062 * h, 0.04 * w, 0, TAU); ctx.fill(); ctx.strokeStyle = '#2a1a0a'; ctx.lineWidth = 2.2 * u; const ca = -TAU * ph, ha = -TAU * (0.1 + 0.004 * Math.sin(TAU * ph)), ccx = (cx0 + cx1) / 2, ccy = cy0 + 0.062 * h; ctx.beginPath(); ctx.moveTo(ccx, ccy); ctx.lineTo(ccx + Math.sin(ca) * 0.032 * w, ccy - Math.cos(ca) * 0.032 * w); ctx.moveTo(ccx, ccy); ctx.lineTo(ccx + Math.sin(ha) * 0.02 * w, ccy - Math.cos(ha) * 0.02 * w); ctx.stroke();
    ctx.fillStyle = '#1a0e08'; ctx.fillRect(cx0 + 0.012 * w, cy0 + 0.12 * h, cx1 - cx0 - 0.024 * w, cy1 - cy0 - 0.15 * h); const pa = pend * Math.PI / 180, ppx = ccx, ppy = cy0 + 0.135 * h, pl = 0.12 * h; ctx.strokeStyle = '#d8b870'; ctx.lineWidth = 2 * u; ctx.beginPath(); ctx.moveTo(ppx, ppy); ctx.lineTo(ppx + Math.sin(pa) * pl, ppy + Math.cos(pa) * pl); ctx.stroke(); ctx.fillStyle = '#e8c870'; ctx.beginPath(); ctx.arc(ppx + Math.sin(pa) * pl, ppy + Math.cos(pa) * pl, 0.018 * w, 0, TAU); ctx.fill();
    [[0.04, 0.2, 0.13, 0.12, '#3a6aa8'], [0.35, 0.2, 0.09, 0.14, '#a85a3a']].forEach(fr => { const x = X(fr[0]), y = Y(fr[1]), fw = fr[2] * w, fh = fr[3] * h; ctx.fillStyle = '#b8903a'; ctx.fillRect(x, y, fw, fh); ctx.fillStyle = '#e8d8b0'; ctx.fillRect(x + 0.008 * w, y + 0.008 * w, fw - 0.016 * w, fh - 0.016 * w); ctx.fillStyle = fr[4]; ctx.fillRect(x + 0.014 * w, y + 0.014 * w, fw - 0.028 * w, (fh - 0.028 * w) * 0.6); ctx.fillStyle = '#4a7a4a'; ctx.beginPath(); ctx.moveTo(x + 0.014 * w, y + fh - 0.014 * w); ctx.quadraticCurveTo(x + fw * 0.4, y + fh * 0.45, x + fw - 0.014 * w, y + fh - 0.014 * w); ctx.fill(); });
    /* Boden, Teppich */
    ctx.fillStyle = vgrad(ctx, Y(0.78), H, [[0, '#5a3a24'], [1, '#3a2418']]); ctx.fillRect(0, Y(0.78), W, H - Y(0.78)); ctx.strokeStyle = rgba('#1a0e08', 0.5); ctx.lineWidth = 2 * u; for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.moveTo(0, Y(0.78 + i * 0.026)); ctx.lineTo(W, Y(0.78 + i * 0.026)); ctx.stroke(); }
    ctx.fillStyle = '#8a2a3a'; ctx.beginPath(); ctx.ellipse(X(0.42), Y(0.91), 0.46 * w, 0.065 * h, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = '#e8c070'; ctx.lineWidth = 3 * u; ctx.beginPath(); ctx.ellipse(X(0.42), Y(0.91), 0.4 * w, 0.052 * h, 0, 0, TAU); ctx.stroke(); ctx.strokeStyle = '#2a7a5a'; ctx.beginPath(); ctx.ellipse(X(0.42), Y(0.91), 0.3 * w, 0.038 * h, 0, 0, TAU); ctx.stroke();
    /* Sessel mit schlafender Katze */
    const sx0 = X(0.28), sx1 = X(0.58);
    ctx.fillStyle = '#7a2034'; ctx.beginPath(); ctx.moveTo(sx0 + 0.01 * w, Y(0.84)); ctx.lineTo(sx0 + 0.01 * w, Y(0.66)); ctx.quadraticCurveTo((sx0 + sx1) / 2, Y(0.6), sx1 - 0.01 * w, Y(0.66)); ctx.lineTo(sx1 - 0.01 * w, Y(0.84)); ctx.closePath(); ctx.fill(); ctx.fillStyle = rgba('#000000', 0.15); ctx.fillRect(sx0 + 0.04 * w, Y(0.68), 0.01 * w, 0.14 * h); ctx.fillRect(sx1 - 0.05 * w, Y(0.68), 0.01 * w, 0.14 * h);
    ctx.fillStyle = '#9a2a44'; [sx0, sx1 - 0.05 * w].forEach(ax => { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(ax, Y(0.74), 0.05 * w, 0.14 * h, 0.02 * w) : ctx.rect(ax, Y(0.74), 0.05 * w, 0.14 * h); ctx.fill(); }); ctx.fillStyle = '#b03a58'; ctx.fillRect(sx0 + 0.03 * w, Y(0.8), sx1 - sx0 - 0.06 * w, 0.07 * h); ctx.fillStyle = '#4a1020'; ctx.fillRect(sx0 + 0.01 * w, Y(0.87), 0.02 * w, 0.05 * h); ctx.fillRect(sx1 - 0.03 * w, Y(0.87), 0.02 * w, 0.05 * h);
    const cxm = (sx0 + sx1) / 2, cym = Y(0.79), br = 1 + 0.025 * Math.sin(TAU * 4 * ph), tail = 14 * Math.sin(TAU * 3 * ph) * (0.55 + 0.45 * Math.sin(TAU * ph));
    ctx.fillStyle = '#c8884a'; ctx.beginPath(); ctx.ellipse(cxm, cym, 0.12 * w, 0.034 * h * br, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#a8683a'; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.ellipse(cxm - 0.07 * w + i * 0.035 * w, cym - 0.002 * h, 0.006 * w, 0.025 * h * br, 0.2, 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#c8884a'; ctx.beginPath(); ctx.ellipse(cxm + 0.11 * w, cym + 0.006 * h, 0.04 * w, 0.03 * h, 0, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.moveTo(cxm + 0.095 * w, cym - 0.014 * h); ctx.lineTo(cxm + 0.1 * w, cym - 0.04 * h); ctx.lineTo(cxm + 0.115 * w, cym - 0.018 * h); ctx.moveTo(cxm + 0.125 * w, cym - 0.018 * h); ctx.lineTo(cxm + 0.138 * w, cym - 0.04 * h); ctx.lineTo(cxm + 0.145 * w, cym - 0.006 * h); ctx.fill(); ctx.strokeStyle = '#2a1a10'; ctx.lineWidth = 2 * u; ctx.beginPath(); ctx.arc(cxm + 0.1 * w, cym + 0.004 * h, 0.008 * w, 0.2, Math.PI - 0.2); ctx.arc(cxm + 0.128 * w, cym + 0.004 * h, 0.008 * w, 0.2, Math.PI - 0.2); ctx.stroke();
    const ta = tail * Math.PI / 180; ctx.strokeStyle = '#c8884a'; ctx.lineWidth = 0.018 * w; ctx.beginPath(); ctx.moveTo(cxm - 0.1 * w, cym + 0.012 * h); ctx.quadraticCurveTo(cxm - 0.17 * w, cym + 0.05 * h, cxm - 0.12 * w + Math.sin(ta) * 0.05 * w, cym + 0.1 * h + Math.cos(ta) * 0.02 * h); ctx.stroke(); ctx.strokeStyle = '#6a4020'; ctx.lineWidth = 0.008 * w; ctx.beginPath(); ctx.arc(cxm - 0.12 * w + Math.sin(ta) * 0.05 * w, cym + 0.1 * h + Math.cos(ta) * 0.02 * h, 0.006 * w, 0, TAU); ctx.stroke();
    /* Tischchen mit Tasse und Dampf */
    const tx = X(0.14), ty = Y(0.9); ctx.fillStyle = '#5a3a22'; ctx.beginPath(); ctx.ellipse(tx, ty, 0.07 * w, 0.014 * h, 0, 0, TAU); ctx.fill(); ctx.fillRect(tx - 0.006 * w, ty, 0.012 * w, 0.06 * h); ctx.fillStyle = '#e8dcc8'; ctx.fillRect(tx - 0.022 * w, ty - 0.038 * h, 0.044 * w, 0.038 * h); ctx.strokeStyle = '#e8dcc8'; ctx.lineWidth = 3 * u; ctx.beginPath(); ctx.arc(tx + 0.026 * w, ty - 0.02 * h, 0.012 * w, -1.2, 1.2); ctx.stroke(); ctx.fillStyle = '#4a2a1a'; ctx.fillRect(tx - 0.019 * w, ty - 0.036 * h, 0.038 * w, 0.006 * h);
    ctx.globalCompositeOperation = 'lighter'; m.steam.forEach(sp => { const q = fract(ph * (1 + (sp.s > 1 ? 1 : 0)) + sp.ph); glow(ctx, tx + Math.sin(TAU * ph + q * 5 + sp.ph * 6) * 0.012 * w + sp.dx * q * 0.02 * w, ty - 0.045 * h - q * 0.1 * h, (0.012 + 0.03 * q) * w * sp.s, '#e8eeff', Math.sin(Math.PI * q) * 0.5); }); ctx.globalCompositeOperation = 'source-over';
    /* Baum mit Kugeln, Lichterkette in Wellen, Stern; Geschenke */
    const tcx = X(0.8), tby = Y(0.87), tth = 0.55 * h, hwAt = f => (1 - f) * 0.17 * w + 0.01 * w, sway = Math.sin(TAU * ph) * 0.003 * w;
    ctx.fillStyle = '#4a2a18'; ctx.fillRect(tcx - 0.02 * w, tby, 0.04 * w, 0.04 * h);
    for (let k = 0; k < 5; k++) { const f0 = k * 0.17, yb = tby - f0 * tth, yt = tby - (f0 + 0.36) * tth, hw = hwAt(f0 * 1.05); ctx.fillStyle = mix('#145a3c', '#0c3a2a', k * 0.2); ctx.beginPath(); ctx.moveTo(tcx + sway * (1 - f0), yt); ctx.lineTo(tcx + hw, yb); ctx.lineTo(tcx - hw, yb); ctx.closePath(); ctx.fill(); ctx.fillStyle = rgba('#3aa070', 0.4); ctx.beginPath(); ctx.moveTo(tcx + sway * (1 - f0), yt); ctx.lineTo(tcx - hw * 0.1, yb); ctx.lineTo(tcx - hw, yb); ctx.closePath(); ctx.fill(); }
    m.orn.forEach(o => { const y = tby - o.f * tth * 0.9, x = tcx + o.a * hwAt(o.f) * 0.8; ctx.fillStyle = o.c; ctx.beginPath(); ctx.arc(x, y, o.r * w, 0, TAU); ctx.fill(); ctx.fillStyle = rgba('#ffffff', 0.55); ctx.beginPath(); ctx.arc(x - o.r * w * 0.3, y - o.r * w * 0.3, o.r * w * 0.28, 0, TAU); ctx.fill(); });
    m.chain.forEach((c, i) => { const f = 0.05 + c.f * 0.88, y = tby - f * tth, x = tcx + Math.sin(f * 20) * hwAt(f) * 0.9, on = ramp(s, 11 + c.f * 2.5, 0.5) * (1 - ramp(s, 16 + 3.3 * (1 - c.f), 0.5)); if (on < 0.05) return; const wave = 0.6 + 0.4 * Math.sin(TAU * (2 * ph - c.f * 2)); ctx.fillStyle = '#fff4c8'; ctx.beginPath(); ctx.arc(x, y, 0.005 * w, 0, TAU); ctx.fill(); lights.push([x, y, 0.045 * w, c.c, 0.9 * on * wave]); treeLit++; });
    ctx.fillStyle = mix('#6a5a2a', '#ffe8a0', starOn); ctx.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.014 * w : 0.034 * w, a = -Math.PI / 2 + i * Math.PI / 5; ctx.lineTo(tcx + Math.cos(a) * r, tby - tth - 0.012 * h + Math.sin(a) * r); } ctx.closePath(); ctx.fill(); if (starOn > 0.05) lights.push([tcx, tby - tth - 0.012 * h, 0.14 * w, HOT, 0.9 * starOn]);
    m.gifts.forEach(g => { const x = X(g.x), y = Y(g.y), gw = g.w * w, gh = g.h * w; ctx.fillStyle = g.c; ctx.fillRect(x - gw / 2, y - gh, gw, gh); ctx.fillStyle = rgba('#000000', 0.18); ctx.fillRect(x, y - gh, gw / 2, gh); ctx.fillStyle = g.r; ctx.fillRect(x - gw * 0.07, y - gh, gw * 0.14, gh); ctx.fillRect(x - gw / 2, y - gh * 0.55, gw, gh * 0.12); ctx.beginPath(); ctx.arc(x - gw * 0.1, y - gh - gw * 0.07, gw * 0.1, 0, TAU); ctx.arc(x + gw * 0.1, y - gh - gw * 0.07, gw * 0.1, 0, TAU); ctx.fill(); });
    /* Dunkelheit des Raums (nur Feuer erhellt zu Beginn), danach die Lichter additiv darueber */
    ctx.fillStyle = rgba('#060416', 0.5 * (1 - lvl)); ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter'; lights.forEach(q => glow(ctx, q[0], q[1], q[2], q[3], q[4])); ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
    D.writeStats({ story: story ? 1 : 0, storyTime: Math.round(s * 100) / 100, candlesLit, treeLights: treeLit, flameHeight: Math.round(flameSum / (m.tongues.length + candlesLit) / h * 10000) / 10000, snowflakes: flakes, pendulumDeg: Math.round(pend * 100) / 100, catTailDeg: Math.round(tail * 100) / 100, gifts, starLit: starOn > 0.5 ? 1 : 0 });
  }

  L.reg('xmaseve', {
    circle: true,
    label: 'Heiligabend', code: 'HA', thumbSeed: 3,
    params: [
      { k: 'snow', label: 'Schneefall', min: 0, max: 1, step: 0.01, def: 0.8 },
      { k: 'fire', label: 'Feuer', min: 0.3, max: 1, step: 0.01, def: 0.8 },
      { k: 'story', label: 'Geschichte', type: 'txt', max: 1, def: '', hidden: true }
    ],
    build, draw,
    info(m, p) { return p.story === '1' ? tr('Geschichte 20 s') : tr('Schleife {n} s', { n: L.PERIOD }); }
  });
})(typeof self !== 'undefined' ? self : this);
