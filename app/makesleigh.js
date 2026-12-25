'use strict';
/* i18n-done (Stufe 16): Erzeuger- und Reglernamen als Daten (Schluessel) auf Deutsch, englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16 (Runde 9): Erzeuger "Schlittenflug" (id 'sleighride'). Meldet sich ueber DotMakers.register an (Hilfen: makeloop.js, makeland.js).

   Gemalter Blick ueber die verschneiten Daecher einer Altstadt bei Vollmond: vorn angeschnitten Schornsteine mit Rauch und Dachgauben mit leuchtenden Fenstern, gestaffelte
   Dachreihen in die Tiefe (Ziegelreihen, Schnee), zwei Kirchtuerme mit Uhr, grosser Mond mit Kratern, ziehende Wolken, Sterne, Schneefall. Ebenen mit eigener Bewegung: Sterne
   (funkeln), Wolken, Rauch, Schnee, Fensterlicht. Schleife 8 oder 12 s: alles ganzzahlig; der Schlitten ist in der Schleife nicht im Bild.
   Geschichte (versteckter Regler story = '1', einmalig 20 s): von 6 bis 14 s zieht ein Schlitten mit sechs Rentieren und Funkenschweif in einem Bogen vor dem Mond durch (Schattenriss
   mit Mondlicht am Rand, Rentiere im Galopp, die vorderste mit leuchtender Nase); wo er vorbeikommt, gehen die Fenster an und Funken rieseln auf die Daecher. Danach Endzustand
   (alle Fenster an) als Schleife; ohne story laeuft dieser Endzustand. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const M = root.DotMakers || (typeof require !== 'undefined' ? require('./makers.js') : null);
  const L = root.DotMakeLoop || (typeof require !== 'undefined' ? require('./makeloop.js') : null);
  const D = root.DotMakeLand || (typeof require !== 'undefined' ? require('./makeland.js') : null);
  if (!M || !L || !D) return;
  const { TAU, clamp, lerp, mix, rgba, fract, glow, vgrad } = L;
  const STORY = 20, WARM = '#ffbe60', T0 = 6, T1 = 14, MOON = { x: 0.66, y: 0.2, r: 0.2 };
  const ramp = (s, a, d) => clamp((s - a) / (d || 0.6), 0, 1);
  const pathX = q => lerp(-0.2, 1.2, q), pathY = q => 0.5 - 0.32 * Math.sin(Math.PI * clamp(q, 0, 1)) ** 0.9;   /* Bogen vor dem Mond */
  const tPass = sx => T0 + (T1 - T0) * clamp((sx + 0.2) / 1.4, 0, 1);

  function build(p, seed, W, H) {
    const R = M.rng(seed * 4231 + 5), rows = [], stars = [], chims = [], craters = [], clouds = [], flakes = [];
    const spec = [[0.55, 0.4, 0.07, 18, 0.05], [0.63, 0.65, 0.1, 12, 0.08], [0.76, 1.0, 0.15, 7, 0.1]];
    spec.forEach((sp, ri) => { const row = []; let x = -0.05 - 0.06 * R(); while (x < 1.06) { const hw = sp[2] * (0.8 + 0.5 * R()), wins = []; const nW = ri === 0 ? 1 : 2 + (ri === 2 ? 1 : 0); for (let k = 0; k < nW; k++) wins.push({ k, pre: R() < 0.2, off: R() < 0.16, tw: R() }); row.push({ x, w: hw, h: (0.035 + 0.05 * R()) * sp[1] * 1.6, roof: (0.04 + 0.04 * R()) * sp[1] * 1.7, col: ['#242c5e', '#2e2a5e', '#1e3260', '#2a2a58'][Math.floor(R() * 4)], wins, chim: R() < 0.55, dorm: ri === 2 && R() < 0.5, cx: 0.2 + 0.6 * R() }); x += hw * 0.95; } rows.push(row); });
    for (let i = 0; i < 150; i++) stars.push({ x: R(), y: R() * 0.46, r: 0.6 + R() * 1.4, ph: R(), a: 0.4 + 0.6 * R() });
    for (let i = 0; i < 14; i++) craters.push({ a: R() * TAU, d: Math.sqrt(R()) * 0.8, r: 0.04 + 0.1 * R() });
    for (let i = 0; i < 5; i++) clouds.push({ x: R(), y: 0.08 + 0.3 * R(), s: 0.13 + 0.12 * R(), k: 1 });
    for (let i = 0; i < 200; i++) { const z = R(); flakes.push({ x: R(), y: R(), z, k: 1 + Math.floor(z * 2.999), ph: R(), n: 1 + Math.floor(R() * 2) }); }
    for (let i = 0; i < 24; i++) chims.push({ ph: R(), s: 0.7 + 0.6 * R(), dx: (R() - 0.5) * 0.5 });
    return { W, H, rows, stars, craters, clouds, flakes, chims };
  }

  function draw(ctx, m, p, W, H, t, prog, env) {
    const ph = L.tph(t), st = L.stage(W, H), w = st.w, h = st.h, u = st.u, X = sx => st.x + sx * w, Y = sy => st.y + sy * h;
    const SO = D.storyOf(p, t, 15), story = SO.on, s = SO.s, lv = D.lvOf(s);
    let winLit = 0, starsN = 0, flakesN = 0, chimN = 0, sparkN = 0, sleighX = -1, sleighY = -1, reindeerN = 0;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.fillStyle = vgrad(ctx, 0, Y(0.62), [[0, '#0c1848'], [0.5, '#1e3278'], [1, '#4a5a9a']]); ctx.fillRect(0, 0, W, H);
    m.stars.forEach(q => { const a = q.a * (0.35 + 0.65 * Math.sin(TAU * (ph + q.ph)) ** 2); if (a < 0.3) return; ctx.fillStyle = rgba('#e8f0ff', a); ctx.fillRect(X(q.x), Y(q.y), q.r * 2 * u, q.r * 2 * u); starsN++; });
    /* Mond mit Hof und Kratern */
    const mx = X(MOON.x), my = Y(MOON.y), mr = MOON.r * w;
    ctx.globalCompositeOperation = 'lighter'; glow(ctx, mx, my, mr * 3.2, '#8ab0e8', 0.35); glow(ctx, mx, my, mr * 1.7, '#c8d8f0', 0.35); ctx.globalCompositeOperation = 'source-over';
    const mg = ctx.createRadialGradient(mx - mr * 0.25, my - mr * 0.25, mr * 0.1, mx, my, mr); mg.addColorStop(0, '#f0f0d8'); mg.addColorStop(1, '#c8cca8'); ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx, my, mr, 0, TAU); ctx.fill();
    m.craters.forEach(c => { ctx.fillStyle = rgba('#8a90a8', 0.35); ctx.beginPath(); ctx.arc(mx + Math.cos(c.a) * c.d * mr, my + Math.sin(c.a) * c.d * mr, c.r * mr, 0, TAU); ctx.fill(); ctx.strokeStyle = rgba('#f4f4e0', 0.4); ctx.lineWidth = 1.6 * u; ctx.beginPath(); ctx.arc(mx + Math.cos(c.a) * c.d * mr - c.r * mr * 0.12, my + Math.sin(c.a) * c.d * mr - c.r * mr * 0.12, c.r * mr, 3.6, 5.6); ctx.stroke(); });
    /* Wolken (ziehen, vom Mond beleuchtet) */
    m.clouds.slice(0, Math.ceil(m.clouds.length * clamp(+p.clouds, 0, 1))).forEach(c => { const cx = X(fract(c.x + ph) * 1.6 - 0.3), cy = Y(c.y), d = Math.hypot(cx - mx, cy - my) / w, lit = clamp(1 - d * 1.6, 0, 1); [[-1, 0.1, 1.1, 0.4], [0, 0, 1.3, 0.5], [1, 0.1, 1, 0.38]].forEach(e => { ctx.fillStyle = rgba(mix('#2e3e7e', '#a8b8dc', lit), 0.55); ctx.beginPath(); ctx.ellipse(cx + e[0] * c.s * w * 0.5, cy + e[1] * c.s * w * 0.4, e[2] * c.s * w * 0.5, e[3] * c.s * w * 0.3, 0, 0, TAU); ctx.fill(); }); });
    /* Kirchtuerme (hinter der fernen Dachreihe) */
    [[0.16, 0.2, 0.07], [0.84, 0.27, 0.06]].forEach((tw, i) => { const x = X(tw[0]), top = Y(tw[1]), bw = tw[2] * w, by = Y(0.58); ctx.fillStyle = '#1c2656'; ctx.fillRect(x - bw / 2, top, bw, by - top); ctx.fillStyle = '#26306a'; ctx.beginPath(); ctx.moveTo(x - bw * 0.68, top); ctx.lineTo(x, top - 0.1 * h); ctx.lineTo(x + bw * 0.68, top); ctx.closePath(); ctx.fill(); ctx.fillStyle = rgba('#dce8f8', 0.8); ctx.beginPath(); ctx.moveTo(x - bw * 0.68, top); ctx.lineTo(x - bw * 0.3, top - 0.04 * h); ctx.lineTo(x + bw * 0.3, top - 0.04 * h); ctx.lineTo(x + bw * 0.68, top); ctx.lineTo(x + bw * 0.4, top - 0.01 * h); ctx.lineTo(x - bw * 0.4, top - 0.01 * h); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#d8c070'; ctx.lineWidth = 2.4 * u; ctx.beginPath(); ctx.moveTo(x, top - 0.1 * h); ctx.lineTo(x, top - 0.125 * h); ctx.moveTo(x - 0.01 * w, top - 0.112 * h); ctx.lineTo(x + 0.01 * w, top - 0.112 * h); ctx.stroke(); ctx.fillStyle = '#f4ecc8'; ctx.beginPath(); ctx.arc(x, top + 0.04 * h, bw * 0.3, 0, TAU); ctx.fill(); ctx.strokeStyle = '#2a1a0a'; ctx.lineWidth = 2 * u; ctx.beginPath(); ctx.moveTo(x, top + 0.04 * h); ctx.lineTo(x + Math.sin(TAU * ph * (i ? 1 : 1)) * bw * 0.22, top + 0.04 * h - Math.cos(TAU * ph) * bw * 0.22); ctx.moveTo(x, top + 0.04 * h); ctx.lineTo(x, top + 0.04 * h - bw * 0.15); ctx.stroke(); ctx.fillStyle = '#ffd890'; ctx.fillRect(x - bw * 0.1, top + 0.11 * h, bw * 0.2, 0.04 * h); ctx.globalCompositeOperation = 'lighter'; glow(ctx, x, top + 0.04 * h, bw * 0.8, WARM, 0.3); ctx.globalCompositeOperation = 'source-over'; winLit += 2; });
    /* Dachreihen von hinten nach vorn */
    const sparkJobs = [];
    m.rows.forEach((row, ri) => {
      const baseY = [0.58, 0.7, 0.9][ri], scl = [0.5, 0.8, 1.35][ri], haze = [0.45, 0.2, 0][ri];
      row.forEach((hs, hi) => {
        const hx = X(hs.x), hw = hs.w * w * 1.1, hh = hs.h * h * 1.4, rh = hs.roof * h * 1.2 * (ri === 2 ? 1.2 : 1), by = Y(baseY) - (hi % 3) * 0.006 * h * (ri + 1), top = by - hh;
        ctx.fillStyle = mix(hs.col, '#4a5a9a', haze); ctx.fillRect(hx, top, hw, by - top + 0.04 * h);
        ctx.fillStyle = mix('#3a3a78', '#5a6aa8', haze + 0.1); ctx.beginPath(); ctx.moveTo(hx - hw * 0.06, top); ctx.lineTo(hx + hw / 2, top - rh); ctx.lineTo(hx + hw * 1.06, top); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = rgba('#141a48', 0.45); ctx.lineWidth = 1.6 * u; for (let k = 1; k < 5; k++) { const f = k / 5; ctx.beginPath(); ctx.moveTo(hx - hw * 0.06 + f * hw * 0.56, top - rh + f * rh); ctx.lineTo(hx + hw * 1.06 - f * hw * 0.56, top - rh + f * rh); ctx.stroke(); }
        ctx.fillStyle = rgba('#d8e4f8', 0.96); ctx.beginPath(); ctx.moveTo(hx - hw * 0.08, top + 0.004 * h); ctx.lineTo(hx + hw / 2, top - rh - 0.006 * h); ctx.lineTo(hx + hw * 1.08, top + 0.004 * h); ctx.lineTo(hx + hw * 0.92, top - 0.004 * h); ctx.lineTo(hx + hw / 2, top - rh + 0.016 * h * scl); ctx.lineTo(hx + hw * 0.08, top - 0.004 * h); ctx.closePath(); ctx.fill();
        if (hs.chim) { const cx = hx + hw * (0.2 + 0.1 * hs.cx), cw = hw * 0.12, cy0 = top - rh * 0.55, ch = rh * 0.7; ctx.fillStyle = '#3a2a4a'; ctx.fillRect(cx, cy0 - ch * 0.5, cw, ch); ctx.fillStyle = rgba('#d8e4f8', 0.95); ctx.fillRect(cx - 2 * u, cy0 - ch * 0.5 - 3 * u, cw + 4 * u, 5 * u); const on = ri === 0 ? 0.4 : 1; ctx.globalCompositeOperation = 'lighter'; for (let j = 0; j < 3; j++) { const c = m.chims[(hi * 3 + ri * 8 + j) % 24], q = fract(ph * (1 + (hi % 2)) + c.ph + j / 3), x = cx + cw / 2 + (0.02 * q + 0.014 * Math.sin(TAU * (ph + c.ph) + q * 6)) * w * (1 + c.dx), y = cy0 - ch * 0.5 - q * (0.08 + 0.05 * ri) * h, a = Math.sin(Math.PI * q) * 0.5 * on; glow(ctx, x, y, (0.01 + 0.03 * q) * w * c.s * (0.6 + 0.4 * ri), '#c8d4f0', a); if (a > 0.1) chimN++; } ctx.globalCompositeOperation = 'source-over'; }
        hs.wins.forEach(wn => {
          const wx = hx + hw * (0.15 + wn.k * (0.7 / Math.max(1, hs.wins.length - 0.4))), ww = hw * 0.16, wh = hh * 0.34, wy = top + hh * 0.3, sx = hs.x + hw / w / 2, pass = story ? (wn.pre ? 2 : tPass(sx)) : -99, on = (wn.off ? 0 : lv(pass, 0.8)) * (0.88 + 0.12 * Math.sin(TAU * (2 * ph + wn.tw)));
          ctx.fillStyle = mix('#141a48', '#ffcf7a', clamp(on, 0, 1)); ctx.fillRect(wx, wy, ww, wh); if (on > 0.25) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, wx + ww / 2, wy + wh / 2, ww * 2.2, WARM, 0.5 * on); ctx.globalCompositeOperation = 'source-over'; winLit++; if (ri === 2 || (ri === 1 && story)) sparkJobs.push(sx); } ctx.strokeStyle = '#0a0e2a'; ctx.lineWidth = 1.5 * u; ctx.strokeRect(wx, wy, ww, wh); ctx.beginPath(); ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2, wy + wh); ctx.stroke(); ctx.fillStyle = rgba('#d8e4f8', 0.9); ctx.fillRect(wx - 2 * u, wy + wh, ww + 4 * u, 2.6 * u);
        });
        if (hs.dorm) { const dx = hx + hw * 0.62, dw = hw * 0.22, dy = top - rh * 0.25, dpass = story ? tPass(hs.x) : -99, on = lv(dpass, 0.8); ctx.fillStyle = '#2a2a5a'; ctx.fillRect(dx, dy, dw, rh * 0.5); ctx.beginPath(); ctx.moveTo(dx - 3 * u, dy); ctx.lineTo(dx + dw / 2, dy - rh * 0.3); ctx.lineTo(dx + dw + 3 * u, dy); ctx.closePath(); ctx.fill(); ctx.fillStyle = rgba('#d8e4f8', 0.95); ctx.beginPath(); ctx.moveTo(dx - 3 * u, dy); ctx.lineTo(dx + dw / 2, dy - rh * 0.3 - 3 * u); ctx.lineTo(dx + dw + 3 * u, dy); ctx.lineTo(dx + dw / 2, dy - rh * 0.22); ctx.closePath(); ctx.fill(); ctx.fillStyle = mix('#141a48', '#ffcf7a', on); ctx.fillRect(dx + dw * 0.2, dy + rh * 0.08, dw * 0.6, rh * 0.34); if (on > 0.25) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, dx + dw / 2, dy + rh * 0.25, dw * 1.6, WARM, 0.55 * on); ctx.globalCompositeOperation = 'source-over'; winLit++; } }
      });
      ctx.fillStyle = mix('#2a3470', '#5a6aa8', haze); ctx.fillRect(0, Y(baseY) + 0.02 * h, W, 0.02 * h);
    });
    /* Schlitten mit Rentieren (Geschichte 6 bis 14 s) und Funkenschweif */
    if (story && s >= T0 && s <= T1) {
      const q = (s - T0) / (T1 - T0), pq = tq => ({ x: X(pathX(tq)), y: Y(pathY(tq)) }), c = pq(q), c2 = pq(Math.min(1, q + 0.01)), ang = Math.atan2(c2.y - c.y, c2.x - c.x), L0 = 0.36 * w;
      sleighX = Math.round(pathX(q) * 1000) / 1000; sleighY = Math.round(pathY(q) * 1000) / 1000; reindeerN = 6;
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 60; k++) { const tq = q - k * 0.004; if (tq < 0) break; const pp = pq(tq), age = k / 60, fall = age * age * 0.18 * h; glow(ctx, pp.x - 0.1 * w * (1 - age), pp.y + fall + Math.sin(k * 3.1) * 0.01 * w, (0.016 + 0.01 * (1 - age)) * w, k % 3 ? '#ffd890' : '#fff4c8', (1 - age) * 0.85); sparkN++; }
      ctx.globalCompositeOperation = 'source-over';
      ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(ang * 0.8); const sc = L0 / 400; ctx.scale(sc, sc);
      const gal = Math.sin(TAU * 8 * ph);
      for (let r = 0; r < 6; r++) {
        const rx = 170 - (r >> 1) * 100, ry = (r & 1) * 18 - 30, lp = Math.sin(TAU * (8 * ph + r * 0.13));
        ctx.save(); ctx.translate(rx, ry + 10 * Math.sin(TAU * (8 * ph + r * 0.13) + 1)); ctx.fillStyle = '#0c1030'; ctx.strokeStyle = '#0c1030'; ctx.lineWidth = 7;
        ctx.beginPath(); ctx.ellipse(0, 0, 34, 15, -0.08, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.moveTo(30, -8); ctx.lineTo(48, -30); ctx.lineTo(58, -24); ctx.lineTo(40, 2); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.ellipse(56, -29, 11, 7, 0.3, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-24, 6); ctx.lineTo(-34 + lp * 10, 32); ctx.moveTo(-14, 10); ctx.lineTo(-18 - lp * 12, 32); ctx.moveTo(20, 10); ctx.lineTo(28 + lp * 12, 32); ctx.moveTo(28, 6); ctx.lineTo(42 - lp * 10, 30); ctx.stroke();
        ctx.lineWidth = 3.2; ctx.beginPath(); ctx.moveTo(52, -34); ctx.lineTo(54, -52); ctx.lineTo(66, -62); ctx.moveTo(54, -52); ctx.lineTo(44, -62); ctx.moveTo(56, -40); ctx.lineTo(70, -46); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-34, -4); ctx.lineTo(-44, -10); ctx.stroke();
        ctx.fillStyle = rgba('#c8d8f8', 0.5); ctx.beginPath(); ctx.ellipse(0, -14, 30, 3, -0.08, 0, TAU); ctx.fill();
        if (r === 5) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, 68, -28, 26, '#ff4a3a', 0.95); ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#ff5a4a'; ctx.beginPath(); ctx.arc(68, -28, 4, 0, TAU); ctx.fill(); }
        ctx.restore();
      }
      ctx.strokeStyle = rgba('#e8c870', 0.7); ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(-70, -10); ctx.lineTo(0, 0); ctx.stroke();
      ctx.save(); ctx.translate(-120, 20); ctx.fillStyle = '#0c1030'; ctx.beginPath(); ctx.moveTo(-70, 0); ctx.quadraticCurveTo(-80, -50, -40, -52); ctx.lineTo(60, -52); ctx.quadraticCurveTo(70, -30, 50, 0); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#0c1030'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-80, 12); ctx.quadraticCurveTo(-20, 22, 70, 10); ctx.quadraticCurveTo(95, 2, 90, -20); ctx.stroke();
      ctx.fillStyle = '#0c1030'; ctx.beginPath(); ctx.ellipse(-20, -66, 22, 20, 0, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(-20, -92, 12, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.moveTo(-34, -96); ctx.lineTo(-20, -126); ctx.lineTo(-6, -98); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.arc(-20, -128, 5, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(30, -62, 24, 20, 0.3, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba('#e8f0ff', 0.55); ctx.fillRect(-34, -98, 28, 3); ctx.restore();
      ctx.restore(); void gal;
      ctx.globalCompositeOperation = 'lighter'; glow(ctx, c.x - 0.12 * w, c.y, 0.14 * w, '#ffe8a0', 0.3); ctx.globalCompositeOperation = 'source-over';
      /* Funken rieseln auf die Daecher darunter */
      ctx.globalCompositeOperation = 'lighter'; for (let k = 0; k < 40; k++) { const tq = q - 0.02 - k * 0.006; if (tq < 0) break; const pp = pq(tq), age = (q - tq) / 0.26, y = lerp(pp.y, Y(0.78), clamp(age * 1.1, 0, 1)); glow(ctx, pp.x + Math.sin(k * 5.3) * 0.03 * w, y, 0.008 * w, '#fff0b0', (1 - age) * 0.8); if (age < 1) sparkN++; } ctx.globalCompositeOperation = 'source-over';
    }
    void sparkJobs;
    /* Vordergrund: grosse Daecher angeschnitten mit Schornsteinen links und rechts */
    [[-1, 0.0], [1, 1.0]].forEach((sd, i) => {
      const bx = X(sd[1]), by = Y(1.0);
      ctx.fillStyle = '#2a3068'; ctx.beginPath(); if (i === 0) { ctx.moveTo(bx - 0.02 * w, by); ctx.lineTo(bx - 0.02 * w, Y(0.8)); ctx.lineTo(X(0.34), Y(0.92)); ctx.lineTo(X(0.34), by); } else { ctx.moveTo(bx + 0.02 * w, by); ctx.lineTo(bx + 0.02 * w, Y(0.84)); ctx.lineTo(X(0.7), Y(0.94)); ctx.lineTo(X(0.7), by); } ctx.closePath(); ctx.fill();
      ctx.strokeStyle = rgba('#141a48', 0.5); ctx.lineWidth = 2 * u; for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.moveTo(i === 0 ? 0 : W, Y(0.83 + k * 0.03)); ctx.lineTo(i === 0 ? X(0.34) : X(0.7), Y(0.93 + k * 0.012)); ctx.stroke(); }
      ctx.fillStyle = rgba('#d8e4f8', 0.95); ctx.beginPath(); if (i === 0) { ctx.moveTo(0, Y(0.8)); ctx.lineTo(X(0.34), Y(0.92)); ctx.lineTo(X(0.34), Y(0.95)); ctx.lineTo(0, Y(0.84)); } else { ctx.moveTo(W, Y(0.84)); ctx.lineTo(X(0.7), Y(0.94)); ctx.lineTo(X(0.7), Y(0.97)); ctx.lineTo(W, Y(0.88)); } ctx.closePath(); ctx.fill();
      const cx = i === 0 ? X(0.08) : X(0.82), cy = i === 0 ? Y(0.86) : Y(0.9); ctx.fillStyle = '#4a3a5a'; ctx.fillRect(cx, cy - 0.12 * h, 0.1 * w, 0.14 * h); ctx.fillStyle = '#3a2a48'; ctx.fillRect(cx + 0.05 * w, cy - 0.12 * h, 0.05 * w, 0.14 * h); ctx.fillStyle = rgba('#d8e4f8', 0.96); ctx.fillRect(cx - 0.008 * w, cy - 0.134 * h, 0.116 * w, 0.02 * h); ctx.strokeStyle = rgba('#1a1030', 0.5); ctx.lineWidth = 2 * u; for (let k = 1; k < 5; k++) { ctx.beginPath(); ctx.moveTo(cx, cy - 0.12 * h + k * 0.026 * h); ctx.lineTo(cx + 0.1 * w, cy - 0.12 * h + k * 0.026 * h); ctx.stroke(); }
      ctx.globalCompositeOperation = 'lighter'; for (let j = 0; j < 5; j++) { const c = m.chims[(i * 5 + j + 14) % 24], q = fract(ph * (1 + i) + c.ph + j / 5), x = cx + 0.05 * w + (0.03 * q + 0.02 * Math.sin(TAU * (ph + c.ph) + q * 6)) * w * (1 + c.dx), y = cy - 0.134 * h - q * 0.2 * h, a = Math.sin(Math.PI * q) * 0.6; glow(ctx, x, y, (0.02 + 0.05 * q) * w * c.s, '#d4dcf4', a); if (a > 0.1) chimN++; } ctx.globalCompositeOperation = 'source-over';
    });
    /* Schnee in drei Tiefen */
    const nF = Math.round(m.flakes.length * clamp(+p.snow, 0, 1));
    m.flakes.slice(0, nF).forEach(f => { const y = Y(-0.05) + fract(f.y + f.k * ph) * (h * 1.1), x = X(f.x) + Math.sin(TAU * (f.n * ph + f.ph)) * (5 + 22 * f.z) * u, r = (1.2 + 5 * Math.pow(f.z, 2.6)) * u; if (x < 0 || x > W || y < 0 || y > H) return; flakesN++; if (f.z > 0.82) { glow(ctx, x, y, r * 2.2, '#dce8f8', 0.65); return; } ctx.globalAlpha = clamp(0.4 + 0.6 * f.z, 0, 1); ctx.fillStyle = '#e2ecf8'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; });
    ctx.restore();
    D.writeStats({ story: story ? 1 : 0, storyTime: Math.round(s * 100) / 100, sleighX, sleighY, reindeer: reindeerN, trailSparks: sparkN, windowsLit: winLit, chimneys: chimN, stars: starsN, snowflakes: flakesN });
  }

  L.reg('sleighride', {
    circle: true,
    label: 'Schlittenflug', code: 'SF', thumbSeed: 3,
    params: [
      { k: 'snow', label: 'Schneefall', min: 0, max: 1, step: 0.01, def: 0.7 },
      { k: 'clouds', label: 'Wolken', min: 0, max: 1, step: 0.01, def: 0.8 },
      { k: 'story', label: 'Geschichte', type: 'txt', max: 1, def: '', hidden: true }
    ],
    build, draw,
    info(m, p) { return p.story === '1' ? tr('Geschichte 20 s') : tr('Schleife {n} s', { n: L.PERIOD }); }
  });
})(typeof self !== 'undefined' ? self : this);
