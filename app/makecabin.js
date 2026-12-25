'use strict';
/* i18n-done (Stufe 16): Erzeuger- und Reglernamen als Daten (Schluessel) auf Deutsch, englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16 (Runde 10): Erzeuger "Blockhuette" (id 'cabin'). Meldet sich ueber DotMakers.register an (Hilfen: makeloop.js, makeland.js).

   Gemalte einsame Blockhuette am Waldrand im Schneetreiben, blaue Stunde: vorn ein verschneiter Zaun und ein Briefkasten (angeschnitten), eine Spur im Schnee zur Tuer, die Huette
   aus Rundstaemmen mit Schneedach, Eiszapfen, Steinschornstein und zwei Fenstern (ein Schattenriss geht am Fenster vorbei), Laterne an der Tuer (schwankt), Holzstapel, hohe Tannen
   (biegen sich im Wind), Bergkamm mit hellen Flanken, Wolkendecke, Schneetreiben in drei Tiefen mit Boeen und Streifen. Grundbeleuchtung von Anfang an (Fenster, Laterne, blauer Schnee).
   Schleife 8 oder 12 s: Wind mit zwei Boeen je Schleife. Geschichte (versteckter Regler story = '1', 20 s als Kreis, Periode 10 s): ruhiger Schneefall, der Wind frischt bis etwa 10 s
   zum Sturm auf (Flocken fast waagrecht, Tannen biegen sich, Laterne schwankt stark), im Haus geht bei 11 s ein zweites Licht an, bei 11 bis 14 s reisst der Himmel auf (Sterne, Mond,
   glitzernder Schnee); im Rueckweg ziehen die Wolken wieder zu, der Wind legt sich, das zweite Licht geht aus. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const M = root.DotMakers || (typeof require !== 'undefined' ? require('./makers.js') : null);
  const L = root.DotMakeLoop || (typeof require !== 'undefined' ? require('./makeloop.js') : null);
  const D = root.DotMakeLand || (typeof require !== 'undefined' ? require('./makeland.js') : null);
  if (!M || !L || !D) return;
  const { TAU, clamp, lerp, mix, rgba, fract, glow, vgrad, sm } = L;
  const WARM = '#ffb45a', HOT = '#ffe2a0', ramp = D.ramp;

  function build(p, seed, W, H) {
    const R = M.rng(seed * 6481 + 29), stars = [], flakes = [], peaks = [], firs = [], logs = [], wood = [], tracks = [], glit = [], clouds = [], puffs = [], icicles = [];
    for (let i = 0; i < 140; i++) stars.push({ x: R(), y: R() * 0.42, r: 0.6 + R() * 1.4, ph: R(), a: 0.4 + 0.6 * R() });
    for (let i = 0; i < 300; i++) { const z = R(); flakes.push({ x: R(), y: R(), z, k: 1 + Math.floor(z * 2.999), ph: R(), n: 1 + Math.floor(R() * 2) }); }
    for (let i = 0; i < 16; i++) peaks.push({ x: i / 15 + (R() - 0.5) * 0.04, h: 0.04 + 0.1 * R() * R() + 0.03, w: 0.07 + 0.05 * R(), lit: R() });
    [[0.08, 0.95, 0.3, 0.78, 8], [0.95, 0.96, 0.3, 0.82, 8], [0.25, 0.78, 0.13, 0.5, 6], [0.9, 0.74, 0.12, 0.46, 6], [0.04, 0.72, 0.1, 0.4, 5], [0.34, 0.74, 0.1, 0.34, 5]].forEach(f => firs.push({ x: f[0], by: f[1], w: f[2], h: f[3], tiers: f[4], ph: R() }));
    for (let r = 0; r < 9; r++) logs.push({ c: R(), off: (R() - 0.5) * 0.01 });
    for (let i = 0; i < 12; i++) wood.push({ x: (i % 4) * 0.027, y: Math.floor(i / 4) * 0.026, c: R() });
    for (let i = 0; i < 12; i++) tracks.push({ t: i / 11, side: i % 2 });
    for (let i = 0; i < 70; i++) glit.push({ x: R(), y: 0.78 + R() * 0.2, ph: R(), k: 2 + (i % 3) });
    for (let i = 0; i < 7; i++) clouds.push({ x: R(), y: 0.02 + 0.3 * R(), s: 0.25 + 0.2 * R(), ph: R() });
    for (let i = 0; i < 14; i++) puffs.push({ ph: R(), s: 0.7 + 0.6 * R(), dy: R() });
    for (let i = 0; i < 10; i++) icicles.push({ x: i / 9, l: 0.012 + 0.025 * R() });
    return { W, H, stars, flakes, peaks, firs, logs, wood, tracks, glit, clouds, puffs, icicles };
  }

  function draw(ctx, m, p, W, H, t, prog, env) {
    const ph = L.tph(t), st = L.stage(W, H), w = st.w, h = st.h, u = st.u, X = sx => st.x + sx * w, Y = sy => st.y + sy * h, tt = +t || 0;
    const SO = D.storyOf(p, t, 15), story = SO.on, s = SO.s, lv = D.lvOf(s);
    const clear = sm(ramp(s, 11, 3)) * (1 - ramp(s, 16, 3.3)), storm = story ? Math.exp(-Math.pow((s - 10) / 3.4, 2)) : 0.15, gust = 0.78 + 0.22 * Math.sin(TAU * 2 * ph + 0.5);
    const wind = clamp((0.22 + 0.78 * storm) * clamp(+p.wind, 0.2, 1) * gust, 0, 1.2), light2 = lv(11, 0.8);
    let flakesN = 0, starsN = 0, smokeN = 0, winLit = 1 + (light2 > 0.3 ? 1 : 0);
    ctx.save();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    /* Himmel der blauen Stunde, Sterne, Mond, Wolkendecke */
    ctx.fillStyle = vgrad(ctx, 0, Y(0.55), [[0, '#101e4a'], [0.5, '#2a4686'], [1, '#6a7ab4']]); ctx.fillRect(0, 0, W, H);
    m.stars.forEach(q => { const a = q.a * clear * (0.4 + 0.6 * Math.sin(TAU * (ph + q.ph)) ** 2); if (a < 0.25) return; ctx.fillStyle = rgba('#e8f0ff', a); ctx.fillRect(X(q.x), Y(q.y), q.r * 2 * u, q.r * 2 * u); starsN++; });
    ctx.globalCompositeOperation = 'lighter'; glow(ctx, X(0.24), Y(0.13), 0.16 * w, '#9ab8f0', 0.5 * clear); glow(ctx, X(0.24), Y(0.13), 0.05 * w, '#d8e4ff', 0.6 * clear); ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = rgba('#d8e0c8', clear); ctx.beginPath(); ctx.arc(X(0.24), Y(0.13), 0.045 * w, 0, TAU); ctx.fill(); ctx.fillStyle = rgba('#2a4686', 0.95 * clear); ctx.beginPath(); ctx.arc(X(0.24) + 0.02 * w, Y(0.13) - 0.006 * h, 0.04 * w, 0, TAU); ctx.fill();
    m.clouds.forEach(c => { const cx = X(fract(c.x + ph * (wind > 0.5 ? 2 : 1)) * 1.5 - 0.25), cy = Y(c.y), dark = 0.8 * (1 - clear); if (dark < 0.02) return; [[-1, 0.1, 1.1, 0.4], [0, 0, 1.3, 0.5], [1, 0.1, 1, 0.38], [0.3, 0.25, 1.4, 0.3]].forEach(e => { ctx.fillStyle = rgba(mix('#4a5688', '#2a3258', c.ph), dark * 0.7); ctx.beginPath(); ctx.ellipse(cx + e[0] * c.s * w * 0.5, cy + e[1] * c.s * w * 0.3, e[2] * c.s * w * 0.5, e[3] * c.s * w * 0.22, 0, 0, TAU); ctx.fill(); }); });
    ctx.fillStyle = rgba('#3a4676', 0.45 * (1 - clear)); ctx.fillRect(0, 0, W, Y(0.5));
    /* Berge mit hellen Flanken und Felsrinnen, Waldband */
    const ridge = (y0, a, f, col, lit) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, H); for (let i = 0; i <= 50; i++) { const q = i / 50; ctx.lineTo(X(q), Y(y0 - a * (0.5 + 0.5 * Math.abs(Math.sin(q * f + 0.8)) ** 1.4) - 0.012 * Math.sin(q * 31) - 0.006 * Math.sin(q * 77))); } ctx.lineTo(W, H); ctx.closePath(); ctx.fill(); ctx.fillStyle = rgba('#dce8ff', lit); m.peaks.forEach(pk => { const x = X(pk.x), top = Y(y0 - a * (0.5 + 0.5 * Math.abs(Math.sin(pk.x * f + 0.8)) ** 1.4) - 0.012 * Math.sin(pk.x * 31)); ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x + pk.w * w * 0.5, top + pk.h * h * 1.4); ctx.lineTo(x + pk.w * w * 0.1, top + pk.h * h * 1.2); ctx.lineTo(x, top + pk.h * h * 0.6); ctx.closePath(); ctx.fill(); ctx.strokeStyle = rgba('#10183a', 0.35); ctx.lineWidth = 2.4 * u; ctx.beginPath(); ctx.moveTo(x - 0.01 * w, top + 0.02 * h); ctx.lineTo(x - pk.w * w * 0.3, top + pk.h * h * 1.2); ctx.stroke(); }); };
    ridge(0.5, 0.17, 5.4, '#4a5e9a', 0.35); ridge(0.57, 0.1, 8.1, '#384c86', 0.25);
    ctx.fillStyle = '#1a2a5a'; for (let i = 0; i < 46; i++) { const x = X(i / 45), hh = (0.03 + 0.03 * ((i * 0.37) % 1)) * h, b = Y(0.62); ctx.beginPath(); ctx.moveTo(x, b - hh); ctx.lineTo(x + 0.014 * w, b); ctx.lineTo(x - 0.014 * w, b); ctx.closePath(); ctx.fill(); }
    ctx.fillStyle = vgrad(ctx, Y(0.62), H, [[0, '#6a7eb8'], [0.4, '#8aa0d0'], [1, '#aabce4']]); ctx.fillRect(0, Y(0.62), W, H - Y(0.62));
    /* Tannen: biegen sich im Wind (Spitze weiter verschoben) */
    let bendMax = 0;
    const fir = f => { const bx = X(f.x), by = Y(f.by), hh = f.h * h, ww = f.w * w, bend = wind * 0.06 * w * (0.7 + 0.3 * Math.sin(TAU * (2 * ph + f.ph))); bendMax = Math.max(bendMax, Math.atan2(bend, hh) * 180 / Math.PI); ctx.fillStyle = '#2a1a14'; ctx.fillRect(bx - ww * 0.04, by - hh * 0.08, ww * 0.08, hh * 0.1);
      for (let k = 0; k < f.tiers; k++) { const q0 = k / f.tiers, q1 = (k + 1.5) / f.tiers, ya = by - hh * (1 - q0), yb = by - hh * (1 - Math.min(1, q1)), hw = ww * (0.2 + 0.8 * q1) * 0.5, off0 = bend * Math.pow(1 - q0, 2), off1 = bend * Math.pow(1 - q1, 2); ctx.fillStyle = mix('#102a3a', '#0a1a2a', q0); ctx.beginPath(); ctx.moveTo(bx + off0, ya); ctx.lineTo(bx + hw + off1, yb); ctx.lineTo(bx - hw + off1, yb); ctx.closePath(); ctx.fill(); ctx.fillStyle = rgba('#e0eaff', 0.92); ctx.beginPath(); ctx.moveTo(bx + off0, ya); ctx.lineTo(bx + hw * 0.6 + off1 * 0.8, ya + (yb - ya) * 0.5); ctx.lineTo(bx + hw * 0.15 + off1 * 0.8, ya + (yb - ya) * 0.42); ctx.lineTo(bx - hw * 0.25 + off1 * 0.8, ya + (yb - ya) * 0.6); ctx.lineTo(bx - hw * 0.6 + off1 * 0.8, ya + (yb - ya) * 0.48); ctx.closePath(); ctx.fill(); } };
    m.firs.slice(2).forEach(fir);
    /* Huette */
    const cx0 = X(0.4), cw = 0.46 * w, cy1 = Y(0.76), wh = 0.14 * h, rh = 0.1 * h;
    ctx.fillStyle = rgba('#10183a', 0.35); ctx.beginPath(); ctx.ellipse(cx0 + cw / 2, cy1 + 0.005 * h, cw * 0.58, 0.015 * h, 0, 0, TAU); ctx.fill();
    for (let r = 0; r < 9; r++) { const y = cy1 - (r + 1) * wh / 9, lg = m.logs[r]; ctx.fillStyle = mix('#7a4a2a', '#a8683a', lg.c); ctx.fillRect(cx0, y, cw, wh / 9 + 1); ctx.fillStyle = rgba('#000000', 0.22); ctx.fillRect(cx0, y + wh / 9 * 0.7, cw, wh / 9 * 0.3 + 1); ctx.fillStyle = rgba('#ffd8a0', 0.2); ctx.fillRect(cx0, y, cw, 2 * u); [0, 1].forEach(sd => { ctx.fillStyle = mix('#8a5a30', '#c88a50', lg.c); ctx.beginPath(); ctx.ellipse(cx0 + sd * cw + (sd ? 0.004 * w : -0.004 * w), y + wh / 18, 0.012 * w, wh / 17, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = rgba('#3a2010', 0.6); ctx.lineWidth = 1.4 * u; ctx.beginPath(); ctx.arc(cx0 + sd * cw + (sd ? 0.004 * w : -0.004 * w), y + wh / 18, 0.005 * w, 0, TAU); ctx.stroke(); }); }
    const win = (sx, on, label) => { const x = X(sx), y = cy1 - wh * 0.78, ww = 0.09 * w, hh = wh * 0.5; ctx.fillStyle = mix('#1a2448', '#ffcf7a', clamp(on, 0, 1)); ctx.fillRect(x, y, ww, hh); if (on > 0.2) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, x + ww / 2, y + hh / 2, ww * 1.8, WARM, 0.6 * on * (0.9 + 0.1 * Math.sin(TAU * (3 * ph + sx * 7)))); ctx.globalCompositeOperation = 'source-over'; } ctx.strokeStyle = '#3a2010'; ctx.lineWidth = 3.4 * u; ctx.strokeRect(x, y, ww, hh); ctx.beginPath(); ctx.moveTo(x + ww / 2, y); ctx.lineTo(x + ww / 2, y + hh); ctx.moveTo(x, y + hh / 2); ctx.lineTo(x + ww, y + hh / 2); ctx.stroke(); ctx.fillStyle = rgba('#dce8ff', 0.9); ctx.fillRect(x - 3 * u, y + hh, ww + 6 * u, 4 * u); ctx.fillStyle = '#6a2a30'; ctx.fillRect(x - 0.012 * w, y, 0.012 * w, hh); ctx.fillRect(x + ww, y, 0.012 * w, hh); return { x, y, ww, hh }; };
    const wl = win(0.45, 0.95, 'links'), wr = win(0.72, light2, 'rechts');
    /* Schattenriss am linken Fenster: Geschichte 6,5 bis 9,5 s, Schleife in Phase 0,1 bis 0,4 */
    { const q = story ? (s >= 6.5 && s <= 9.5 ? (s - 6.5) / 3 : -1) : ((ph - 0.1) / 0.3); if (q >= 0 && q <= 1) { ctx.save(); ctx.beginPath(); ctx.rect(wl.x, wl.y, wl.ww, wl.hh); ctx.clip(); const px = wl.x + wl.ww * (1.1 - 1.2 * q), py = wl.y + wl.hh, bob = Math.sin(q * 40) * 0.003 * h; ctx.fillStyle = '#1a0e10'; ctx.beginPath(); ctx.ellipse(px, py + bob + 0.02 * h, 0.03 * w, 0.06 * h, 0, Math.PI, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(px, py - 0.03 * h + bob, 0.016 * w, 0, TAU); ctx.fill(); ctx.fillRect(px - 0.012 * w, py - 0.016 * h + bob, 0.024 * w, 0.03 * h); ctx.restore(); } }
    ctx.fillStyle = '#e0eaff'; ctx.beginPath(); ctx.moveTo(cx0 - 0.04 * w, cy1 - wh); ctx.lineTo(cx0 + cw / 2, cy1 - wh - rh); ctx.lineTo(cx0 + cw + 0.04 * w, cy1 - wh); ctx.lineTo(cx0 + cw + 0.03 * w, cy1 - wh + 0.012 * h); ctx.lineTo(cx0 + cw / 2, cy1 - wh - rh + 0.03 * h); ctx.lineTo(cx0 - 0.03 * w, cy1 - wh + 0.012 * h); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#4a2a20'; ctx.beginPath(); ctx.moveTo(cx0 - 0.03 * w, cy1 - wh + 0.012 * h); ctx.lineTo(cx0 + cw / 2, cy1 - wh - rh + 0.03 * h); ctx.lineTo(cx0 + cw + 0.03 * w, cy1 - wh + 0.012 * h); ctx.lineTo(cx0 + cw, cy1 - wh + 0.03 * h); ctx.lineTo(cx0, cy1 - wh + 0.03 * h); ctx.closePath(); ctx.fill();
    ctx.fillStyle = rgba('#e8f2ff', 0.95); m.icicles.forEach(ic => { const x = cx0 - 0.02 * w + ic.x * (cw + 0.04 * w); ctx.beginPath(); ctx.moveTo(x - 3 * u, cy1 - wh + 0.028 * h); ctx.lineTo(x + 3 * u, cy1 - wh + 0.028 * h); ctx.lineTo(x, cy1 - wh + 0.028 * h + ic.l * h); ctx.fill(); });
    const chx = cx0 + cw * 0.78, chy = cy1 - wh - rh * 0.55; ctx.fillStyle = '#5a4a5a'; ctx.fillRect(chx, chy - 0.08 * h, 0.06 * w, 0.12 * h); ctx.fillStyle = '#7a6a7a'; for (let k = 0; k < 4; k++) ctx.fillRect(chx + (k % 2) * 0.02 * w, chy - 0.08 * h + k * 0.03 * h, 0.04 * w, 0.012 * h); ctx.fillStyle = '#e0eaff'; ctx.fillRect(chx - 0.006 * w, chy - 0.092 * h, 0.072 * w, 0.016 * h);
    ctx.globalCompositeOperation = 'lighter'; m.puffs.forEach((pf, i) => { const q = fract(ph * (1 + (i % 2)) + pf.ph), x = chx + 0.03 * w + q * (0.05 + 0.4 * wind) * w + Math.sin(TAU * ph + pf.ph * 6) * 0.01 * w, y = chy - 0.095 * h - q * (0.12 - 0.04 * wind) * h, a = Math.sin(Math.PI * q) * 0.55; if (a > 0.12) smokeN++; glow(ctx, x, y, (0.016 + 0.04 * q) * w * pf.s, '#d4dcf4', a); }); ctx.globalCompositeOperation = 'source-over';
    /* Tuer mit schwankender Laterne, Holzstapel */
    const dx = X(0.575), dy = cy1 - wh * 0.8, dw = 0.07 * w; ctx.fillStyle = '#4a2a1a'; ctx.fillRect(dx, dy, dw, wh * 0.8); ctx.strokeStyle = '#2a1408'; ctx.lineWidth = 2.4 * u; for (let k = 1; k < 4; k++) { ctx.beginPath(); ctx.moveTo(dx + dw * k / 4, dy); ctx.lineTo(dx + dw * k / 4, cy1); ctx.stroke(); } ctx.fillStyle = '#d8b060'; ctx.beginPath(); ctx.arc(dx + dw * 0.82, cy1 - wh * 0.38, 0.006 * w, 0, TAU); ctx.fill();
    const lA = (35 * wind * Math.sin(TAU * 3 * ph + 0.5) + 6 * wind) * Math.PI / 180, bx = dx + dw + 0.04 * w, by = dy - 0.012 * h, ll = 0.05 * h; ctx.strokeStyle = '#2a1a10'; ctx.lineWidth = 3 * u; ctx.beginPath(); ctx.moveTo(dx + dw + 0.002 * w, by); ctx.lineTo(bx, by); ctx.stroke(); const lx = bx + Math.sin(lA) * ll, ly = by + Math.cos(lA) * ll;
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(lx, ly); ctx.stroke(); ctx.save(); ctx.translate(lx, ly); ctx.rotate(lA); ctx.fillStyle = '#1a1208'; ctx.fillRect(-0.016 * w, 0, 0.032 * w, 0.006 * h); ctx.fillStyle = '#ffe8b0'; ctx.fillRect(-0.012 * w, 0.006 * h, 0.024 * w, 0.034 * h); ctx.fillStyle = '#1a1208'; ctx.beginPath(); ctx.moveTo(-0.018 * w, 0.006 * h); ctx.lineTo(0, -0.014 * h); ctx.lineTo(0.018 * w, 0.006 * h); ctx.fill(); ctx.restore();
    ctx.globalCompositeOperation = 'lighter'; glow(ctx, lx, ly + 0.025 * h, 0.2 * w, WARM, 0.85); glow(ctx, lx, ly + 0.025 * h, 0.05 * w, '#fff4d0', 0.9); ctx.fillStyle = rgba(WARM, 0.1); ctx.beginPath(); ctx.moveTo(dx - 0.02 * w, cy1); ctx.lineTo(dx + dw + 0.02 * w, cy1); ctx.lineTo(X(0.78), H); ctx.lineTo(X(0.4), H); ctx.closePath(); ctx.fill(); [[wl, 0.9], [wr, light2]].forEach(q => { if (q[1] > 0.05) { ctx.fillStyle = rgba(WARM, 0.1 * q[1]); ctx.beginPath(); ctx.moveTo(q[0].x, cy1); ctx.lineTo(q[0].x + q[0].ww, cy1); ctx.lineTo(q[0].x + q[0].ww * 1.8, H); ctx.lineTo(q[0].x - q[0].ww * 0.6, H); ctx.closePath(); ctx.fill(); } }); ctx.globalCompositeOperation = 'source-over';
    m.wood.forEach(wd => { const x = X(0.31) + wd.x * w, y = cy1 - wd.y * h; ctx.fillStyle = mix('#7a4a2a', '#a8683a', wd.c); ctx.beginPath(); ctx.arc(x, y - 0.012 * h, 0.013 * w, 0, TAU); ctx.fill(); ctx.strokeStyle = rgba('#3a2010', 0.6); ctx.lineWidth = 1.4 * u; ctx.beginPath(); ctx.arc(x, y - 0.012 * h, 0.006 * w, 0, TAU); ctx.stroke(); }); ctx.fillStyle = rgba('#e0eaff', 0.95); ctx.beginPath(); ctx.ellipse(X(0.31) + 0.04 * w, cy1 - 0.07 * h, 0.055 * w, 0.014 * h, 0, 0, TAU); ctx.fill();
    m.firs.slice(0, 2).forEach(fir);
    /* Vordergrund: Spur, Zaun, Briefkasten, Glitzern */
    ctx.fillStyle = '#7a8ec0'; ctx.fillRect(0, Y(0.86), W, H - Y(0.86)); ctx.fillStyle = vgrad(ctx, Y(0.84), H, [[0, '#9ab0dc'], [1, '#7a90c4']]); ctx.beginPath(); ctx.moveTo(0, Y(0.88)); ctx.quadraticCurveTo(X(0.3), Y(0.83), X(0.55), Y(0.87)); ctx.quadraticCurveTo(X(0.8), Y(0.9), W, Y(0.86)); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    m.tracks.forEach(tr0 => { const x = lerp(dx + dw / 2, X(0.5), tr0.t) + (tr0.side ? 0.012 : -0.012) * w, y = lerp(cy1 + 0.02 * h, Y(0.97), tr0.t), sc = 0.5 + tr0.t; ctx.fillStyle = rgba('#4a5a94', 0.6); ctx.beginPath(); ctx.ellipse(x, y, 0.012 * w * sc, 0.008 * h * sc, 0.3, 0, TAU); ctx.fill(); });
    ctx.fillStyle = '#3a2418'; for (let i = 0; i < 6; i++) { const x = i < 3 ? X(0.02 + i * 0.16) : X(0.68 + (i - 3) * 0.16), y = Y(0.93) + (i % 3) * 0.004 * h; ctx.fillRect(x, y - 0.1 * h, 0.04 * w, 0.14 * h); ctx.fillStyle = rgba('#e8f0ff', 0.95); ctx.beginPath(); ctx.ellipse(x + 0.02 * w, y - 0.1 * h, 0.03 * w, 0.012 * h, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#3a2418'; }
    ctx.fillRect(0, Y(0.87), X(0.5), 0.018 * h); ctx.fillRect(X(0.68), Y(0.87), W - X(0.68), 0.018 * h); ctx.fillRect(0, Y(0.91), X(0.5), 0.018 * h); ctx.fillRect(X(0.68), Y(0.91), W - X(0.68), 0.018 * h); ctx.fillStyle = rgba('#e8f0ff', 0.95); ctx.fillRect(0, Y(0.862), X(0.5), 0.008 * h); ctx.fillRect(X(0.68), Y(0.862), W - X(0.68), 0.008 * h);
    { const mx = X(0.9), my = Y(0.84); ctx.fillStyle = '#2a1a10'; ctx.fillRect(mx - 0.012 * w, my, 0.024 * w, 0.2 * h); ctx.fillStyle = '#c8302a'; ctx.beginPath(); ctx.moveTo(mx - 0.07 * w, my); ctx.lineTo(mx - 0.07 * w, my - 0.04 * h); ctx.quadraticCurveTo(mx, my - 0.09 * h, mx + 0.07 * w, my - 0.04 * h); ctx.lineTo(mx + 0.07 * w, my); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#3a1410'; ctx.fillRect(mx + 0.05 * w, my - 0.04 * h, 0.02 * w, 0.04 * h); ctx.fillStyle = '#e8c060'; ctx.fillRect(mx + 0.07 * w, my - 0.09 * h, 0.014 * w, 0.06 * h); ctx.fillRect(mx + 0.07 * w, my - 0.09 * h, 0.04 * w, 0.02 * h); ctx.fillStyle = rgba('#e8f0ff', 0.95); ctx.beginPath(); ctx.ellipse(mx, my - 0.058 * h, 0.07 * w, 0.02 * h, 0, Math.PI, TAU); ctx.fill(); }
    ctx.globalCompositeOperation = 'lighter'; m.glit.forEach(g => { const q = Math.sin(TAU * (g.k * ph + g.ph)) ** 6 * clear; if (q > 0.1) glow(ctx, X(g.x), Y(g.y), 0.012 * w, '#e8f2ff', 0.8 * q); }); ctx.globalCompositeOperation = 'source-over';
    /* Schneetreiben in drei Tiefen: schraeg und mit Streifen bei Wind */
    const nF = Math.round(m.flakes.length * clamp(+p.snow, 0, 1)), slant = wind * 0.9;
    m.flakes.slice(0, nF).forEach(f => { const yf = fract(f.y + f.k * ph), y = Y(-0.05) + yf * h * 1.1, x = X(f.x + slant * (yf - 0.5) * 0.8 * (0.5 + f.z)) + Math.sin(TAU * (f.n * ph + f.ph)) * (5 + 22 * f.z) * u * (1 - 0.5 * wind), r = (1.2 + 5 * Math.pow(f.z, 2.6)) * u; if (x < 0 || x > W || y < 0 || y > H) return; flakesN++; if (wind > 0.55 && f.z > 0.3) { ctx.strokeStyle = rgba('#e8f0ff', clamp(0.4 + 0.6 * f.z, 0, 1)); ctx.lineWidth = Math.max(1.4 * u, r * 0.7); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - slant * 0.05 * w * (0.4 + f.z), y - 0.012 * h * (0.4 + f.z)); ctx.stroke(); return; } if (f.z > 0.82) { glow(ctx, x, y, r * 2.2, '#dce8f8', 0.65); return; } ctx.globalAlpha = clamp(0.4 + 0.6 * f.z, 0, 1); ctx.fillStyle = '#e2ecf8'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; });
    ctx.restore();
    D.writeStats({ story: story ? 1 : 0, storyTime: Math.round(s * 100) / 100, windSpeed: Math.round(wind * 20 * 100) / 100, snowflakes: flakesN, lanternDeg: Math.round(lA * 180 / Math.PI * 100) / 100, treeBendDeg: Math.round(bendMax * 100) / 100, windowsLit: winLit, smokePuffs: smokeN, stars: starsN });
  }

  L.reg('cabin', {
    circle: true,
    label: 'Blockhütte', code: 'BH', thumbSeed: 3,
    params: [
      { k: 'snow', label: 'Schneefall', min: 0, max: 1, step: 0.01, def: 0.8 },
      { k: 'wind', label: 'Wind', min: 0.2, max: 1, step: 0.01, def: 0.8 },
      { k: 'story', label: 'Geschichte', type: 'txt', max: 1, def: '', hidden: true }
    ],
    build, draw,
    info(m, p) { return p.story === '1' ? tr('Geschichte 20 s') : tr('Schleife {n} s', { n: L.PERIOD }); }
  });
})(typeof self !== 'undefined' ? self : this);
