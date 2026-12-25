'use strict';
/* i18n-done (Stufe 16): Erzeuger- und Reglernamen als Daten (Schluessel) auf Deutsch, englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16 (Runde 9): Erzeuger "Adventskranz" (id 'adventwreath'). Meldet sich ueber DotMakers.register an (Hilfen: makeloop.js, makeland.js; Flammen wie makecandle.js).

   Gemalte Nahaufnahme: ein dichter Kranz aus Tannengruen mit vier dicken Kerzen, Zapfen, Beeren, Orangenscheiben, Goldkugeln, Zimtstangen und roter Schleife auf einem
   Holztisch (Plätzchen, Streichholzschachtel, Glöckchen); dahinter ein unscharfes Fenster mit Lichtpunkten und grossen weichen Schneeflocken. Jede Flamme flackert eigenstaendig,
   der Lichtschein auf Kranz und Tisch waechst mit jeder Kerze, Wachs laeuft. Regler candles 1 bis 4 (Zahl der brennenden Kerzen der Schleife: die vier Adventssonntage).
   Geschichte (versteckter Regler story = '1', 20 s als Kreis): die Kerzen zuenden nacheinander bei 2, 6, 10 und 14 s (kurzer Aufflammen, Rauchfaden), im Rueckweg (16 bis 19,8 s)
   loescht ein Windstoss sie in umgekehrter Reihenfolge (die Flammen legen sich um, Rauchfaeden), bei 20 s ist alles wieder wie bei 0 s. Alle Bewegungen haben die Periode 10 s. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const M = root.DotMakers || (typeof require !== 'undefined' ? require('./makers.js') : null);
  const L = root.DotMakeLoop || (typeof require !== 'undefined' ? require('./makeloop.js') : null);
  const D = root.DotMakeLand || (typeof require !== 'undefined' ? require('./makeland.js') : null);
  if (!M || !L || !D) return;
  const { TAU, clamp, lerp, mix, rgba, fract, glow, vgrad } = L;
  const HOT = '#ffe2a0', WARM = '#ffb45a', FIRE = ['#e8641c', '#ffc040', '#fff4c0'], IG = [2, 6, 10, 14];
  const ramp = D.ramp, CX = 0.5, CY = 0.66, RX = 0.43, RY = 0.15, ANG = [205, 245, 295, 335].map(a => a * Math.PI / 180);

  function build(p, seed, W, H) {
    const R = M.rng(seed * 9173 + 7), needles = [], cones = [], berries = [], slices = [], balls = [], sticks = [], bokeh = [], drips = [], cookies = [], flakes = [];
    for (let i = 0; i < 760; i++) { const a = R() * TAU, off = (R() - 0.5) * 2; needles.push({ a, off, l: 0.03 + 0.03 * R(), rot: R() * TAU, c: R(), back: Math.sin(a) < 0.05 }); }
    needles.sort((x, y) => Math.sin(x.a) - Math.sin(y.a));
    for (let i = 0; i < 9; i++) cones.push({ a: (i + R() * 0.7) / 9 * TAU, off: (R() - 0.5) * 0.6, r: 0.03 + 0.012 * R(), rot: R() * TAU });
    for (let i = 0; i < 30; i++) berries.push({ a: R() * TAU, off: (R() - 0.5) * 1.6, r: 0.008 + 0.006 * R() });
    for (let i = 0; i < 6; i++) slices.push({ a: (i + 0.3) / 6 * TAU + 0.2, r: 0.032 + 0.006 * R() });
    for (let i = 0; i < 8; i++) balls.push({ a: R() * TAU, off: (R() - 0.5) * 1.2, r: 0.012 + 0.006 * R() });
    for (let i = 0; i < 4; i++) sticks.push({ a: (i + 0.6) / 4 * TAU, rot: R() * 0.8 - 0.4 });
    for (let i = 0; i < 18; i++) bokeh.push({ x: R(), y: 0.04 + 0.3 * R(), r: 0.03 + 0.07 * R(), c: ['#ffcf7a', '#ff8a5a', '#7ac8ff', '#ffe8b0', '#a0e8a0'][i % 5], ph: R(), k: 1 + Math.floor(R() * 2), a: 0.2 + 0.25 * R() });
    for (let c = 0; c < 4; c++) for (let j = 0; j < 3; j++) drips.push({ c, x: (j - 1) * 0.35 + (R() - 0.5) * 0.15, len: 0.04 + 0.05 * R(), a: 0 });
    for (let i = 0; i < 3; i++) cookies.push({ x: 0.1 + i * 0.07, y: 0.93 + 0.02 * (i % 2), r: 0.03 });
    for (let i = 0; i < 90; i++) { const z = R(); flakes.push({ x: R(), y: R(), z, k: 1 + Math.floor(z * 2.999), ph: R(), n: 1 + Math.floor(R() * 2) }); }
    return { W, H, needles, cones, berries, slices, balls, sticks, bokeh, drips, cookies, flakes };
  }

  function draw(ctx, m, p, W, H, t, prog, env) {
    const ph = L.tph(t), st = L.stage(W, H), w = st.w, h = st.h, u = st.u, X = sx => st.x + sx * w, Y = sy => st.y + sy * h;
    const SO = D.storyOf(p, t, 16), story = SO.on, s = SO.s, lv = D.lvOf(s), nC = Math.round(clamp(+p.candles, 1, 4));
    const cOn = IG.map((a, i) => (i < nC ? lv(a, 0.5) : 0)), ambient = 0.55 + 0.45 * (cOn.reduce((q, v) => q + v, 0) / 4), cx = X(CX), cy = Y(CY), rx = RX * w, ry = RY * h;
    const lit = cOn.filter(v => v > 0.3).length, heights = [0, 0, 0, 0], lights = [];
    let drops = 0, flakesN = 0;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    /* Hintergrund: unscharfes Fenster mit Lichtpunkten und weichem Schnee */
    ctx.fillStyle = vgrad(ctx, 0, Y(0.5), [[0, '#0e1a44'], [0.6, '#233c78'], [1, '#3a2a48']]); ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = rgba('#8aa0d8', 0.12); ctx.fillRect(X(0.06), Y(0.03), 0.4 * w, 0.38 * h); ctx.fillRect(X(0.54), Y(0.03), 0.4 * w, 0.38 * h);
    ctx.fillStyle = rgba('#1a1a30', 0.5); ctx.fillRect(X(0.48), 0, 0.04 * w, Y(0.45)); ctx.fillRect(0, Y(0.2), W, 0.03 * h);
    ctx.globalCompositeOperation = 'lighter'; m.bokeh.forEach(b => glow(ctx, X(b.x), Y(b.y), b.r * w, b.c, b.a * (0.7 + 0.3 * Math.sin(TAU * (b.k * ph + b.ph))))); ctx.globalCompositeOperation = 'source-over';
    flakesN = D.snowIn(ctx, m.flakes, Math.round(m.flakes.length * clamp(+p.snow, 0, 1)), { x: 0, y: 0, w: W, h: Y(0.46) }, ph, u * 1.6, 0.35);
    ctx.fillStyle = rgba('#2a1a2a', 0.45); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(X(0.12), 0); ctx.quadraticCurveTo(X(0.06), Y(0.25), X(0.1), Y(0.48)); ctx.lineTo(0, Y(0.48)); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(X(0.88), 0); ctx.quadraticCurveTo(X(0.94), Y(0.25), X(0.9), Y(0.48)); ctx.lineTo(W, Y(0.48)); ctx.closePath(); ctx.fill();
    /* Holztisch */
    ctx.fillStyle = vgrad(ctx, Y(0.47), H, [[0, '#6a4426'], [0.5, '#5a3820'], [1, '#3a2414']]); ctx.fillRect(0, Y(0.47), W, H - Y(0.47)); ctx.strokeStyle = rgba('#2a160a', 0.5); ctx.lineWidth = 2.4 * u; for (let i = 0; i < 9; i++) { const yy = Y(0.5 + i * 0.058 * (1 + i * 0.06)); ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke(); } ctx.strokeStyle = rgba('#8a6038', 0.25); ctx.lineWidth = 1.6 * u; for (let i = 0; i < 40; i++) { const yy = Y(0.49 + ((i * 0.137) % 1) * 0.5), x0 = X(((i * 0.311) % 1)); ctx.beginPath(); ctx.moveTo(x0, yy); ctx.bezierCurveTo(x0 + 0.1 * w, yy - 2 * u, x0 + 0.2 * w, yy + 2 * u, x0 + 0.3 * w, yy); ctx.stroke(); }
    ctx.fillStyle = rgba('#2a1408', 0.3); ctx.beginPath(); ctx.ellipse(cx, cy + ry * 0.3, rx * 1.0, ry * 1.25, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#8a6a34'; ctx.beginPath(); ctx.ellipse(cx, cy + 0.01 * h, rx * 0.5, ry * 0.6, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#b8924c'; ctx.beginPath(); ctx.ellipse(cx, cy + 0.004 * h, rx * 0.46, ry * 0.52, 0, 0, TAU); ctx.fill();
    [[-0.085, 0.012, '#e8781c'], [0.085, 0.014, '#e8781c'], [-0.03, 0.036, '#f09428'], [0.035, 0.034, '#f09428'], [0.0, -0.004, '#e8781c'], [-0.16, 0.018, '#6a4020'], [-0.19, 0.03, '#7a5028'], [0.17, 0.02, '#6a4020'], [0.2, 0.032, '#7a5028'], [0.0, 0.056, '#7a5028'], [-0.12, -0.01, '#7a5028'], [0.13, -0.008, '#6a4020']].forEach((o, i) => { const rr = (i < 5 ? 0.038 : 0.02) * w, x = cx + o[0] * w, y = cy + o[1] * h; const g = ctx.createRadialGradient(x - rr * 0.3, y - rr * 0.3, rr * 0.1, x, y, rr); g.addColorStop(0, mix(o[2], '#ffffff', 0.35)); g.addColorStop(1, o[2]); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rr, 0, TAU); ctx.fill(); });
    const pt = (a, off) => ({ x: cx + Math.cos(a) * (rx + off * 0.075 * w), y: cy + Math.sin(a) * (ry + off * 0.045 * h) });
    const needle = nd => { const q = pt(nd.a, nd.off), len = nd.l * w, rot = nd.rot, c = mix(['#0e4a2c', '#1a6a3a', '#2a8a4a', '#0a3a22'][Math.floor(nd.c * 4)], '#7ab87a', Math.sin(nd.a) < 0 ? 0 : 0.12); ctx.strokeStyle = c; ctx.lineWidth = 3.2 * u; ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x + Math.cos(rot) * len, q.y + Math.sin(rot) * len * 0.55); ctx.stroke(); };
    /* hintere Haelfte der Nadeln, Kerzen, vordere Haelfte */
    m.needles.forEach(nd => { if (nd.back) needle(nd); });
    ctx.strokeStyle = '#0a3a22'; ctx.lineWidth = 0.05 * w; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, Math.PI, TAU); ctx.stroke();
    IG.forEach((a, i) => {
      const bx = cx + Math.cos(ANG[i]) * rx, by = cy + Math.sin(ANG[i]) * ry, cw = 0.06 * w, ch = 0.25 * h, top = by - ch, on = cOn[i], offT = 19.3 - 3.3 * clamp(a / 15, 0, 1);
      const g = ctx.createLinearGradient(bx - cw / 2, 0, bx + cw / 2, 0); g.addColorStop(0, '#7a1620'); g.addColorStop(0.35, '#c42838'); g.addColorStop(1, '#6a1018'); ctx.fillStyle = g; ctx.fillRect(bx - cw / 2, top, cw, ch); ctx.beginPath(); ctx.ellipse(bx, top, cw / 2, cw * 0.17, 0, 0, TAU); ctx.fillStyle = '#d83a4a'; ctx.fill();
      if (i < nC) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, bx - cw * 0.2, top + ch * 0.35, ch * 0.7, '#ffb060', 0.28 * on); ctx.globalCompositeOperation = 'source-over'; }
      ctx.strokeStyle = '#2a1a10'; ctx.lineWidth = 2.4 * u; ctx.beginPath(); ctx.moveTo(bx, top); ctx.lineTo(bx + 1.5 * u, top - 0.018 * h); ctx.stroke();
      m.drips.filter(d => d.c === i).forEach(d => { const k = clamp((s - a - 0.8) / 5, 0, 1) * (1 - ramp(s, offT - 0.6, 1.2)) * (i < nC ? 1 : 0), len = d.len * h * k; if (len > 1) { ctx.fillStyle = '#f0d8c8'; ctx.beginPath(); ctx.moveTo(bx + d.x * cw - 3 * u, top); ctx.lineTo(bx + d.x * cw + 3 * u, top); ctx.lineTo(bx + d.x * cw + 2.4 * u, top + len); ctx.arc(bx + d.x * cw, top + len, 3 * u, 0, Math.PI); ctx.closePath(); ctx.fill(); if (k > 0.2) drops++; } });
      /* Zuendung: Aufflammen und Rauchfaden; Rueckweg: Windstoss legt die Flamme um, Rauchfaden */
      const flare = i < nC ? Math.exp(-Math.max(0, s - a) * 3) * ramp(s, a, 0.2) * (s < 8 + a ? 1 : 0) * (1 - ramp(s, offT, 0.5)) : 0, gust = ramp(s, offT - 0.7, 0.7) * (1 - ramp(s, offT, 0.3));
      if (on > 0.03) {
        const k = [2, 3, 5, 7][i], hh = (0.075 + 0.014 * Math.sin(TAU * (k * ph + i * 0.3)) + 0.008 * Math.sin(TAU * ((k + 2) * ph + i))) * h * on * (1 + 0.6 * flare), sx = (Math.sin(TAU * ((k + 1) * ph + i * 0.2)) * 0.008 + 0.03 * gust) * w;
        heights[i] = Math.round(hh / h * 10000) / 10000; D.flame(ctx, bx, top - 0.012 * h, hh, 0.015 * w * (1 + 0.4 * flare), sx, FIRE); lights.push([bx, top - hh * 0.5, 0.24 * w, HOT, 0.4 * on * (0.9 + 0.1 * Math.sin(TAU * (k * ph + i)))], [bx, top - hh * 0.4, 0.06 * w, '#fff0c0', 0.3 * on]);
        ctx.fillStyle = rgba('#fff4d0', 0.9 * on); ctx.beginPath(); ctx.ellipse(bx, top - 0.02 * h, 0.004 * w, 0.012 * h * on, 0, 0, TAU); ctx.fill();
      }
      const sm0 = i < nC ? Math.max(ramp(s, a + 0.4, 0.3) * (1 - ramp(s, a + 1.4, 0.5)) * 0.8, s >= offT ? clamp(Math.min((s - offT) / 0.3, (offT + 1.6 - s) / 0.6, (19.95 - s) / 0.4), 0, 1) : 0) : 0;
      if (sm0 > 0.02) { ctx.globalCompositeOperation = 'lighter'; for (let q = 0; q < 8; q++) { const f = q / 7, sx = bx + Math.sin(f * 9 + TAU * (2 * ph + i)) * 0.016 * w * (0.4 + f) + 0.01 * w * f * (gust > 0 || s > offT ? 2 : 0), sy = top - 0.02 * h - f * 0.14 * h; glow(ctx, sx, sy, (0.006 + 0.014 * f) * w, '#dce4f4', 0.5 * sm0 * (1 - f * 0.7)); } ctx.globalCompositeOperation = 'source-over'; }
    });
    m.needles.forEach(nd => { if (!nd.back) needle(nd); });
    /* Schmuck: Zimtstangen, Zapfen, Orangenscheiben, Goldkugeln, Beeren, Schleife */
    m.sticks.forEach(sk => { const q = pt(sk.a, 0.1), len = 0.1 * w; ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(sk.a + Math.PI / 2 + sk.rot); ctx.fillStyle = '#8a4a28'; ctx.fillRect(-len / 2, -0.007 * w, len, 0.014 * w); ctx.fillStyle = '#a8663a'; ctx.fillRect(-len / 2, -0.007 * w, len, 0.005 * w); ctx.fillStyle = '#d8c8a8'; ctx.fillRect(-0.004 * w, -0.012 * w, 0.008 * w, 0.024 * w); ctx.restore(); });
    m.cones.forEach(c => { const q = pt(c.a, c.off), r = c.r * w; ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(c.rot); ctx.fillStyle = '#5a3418'; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.8, r * 1.25, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 2.4 * u; for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.arc(0, k * r * 0.4, r * 0.7, 0.2, Math.PI - 0.2); ctx.stroke(); } ctx.fillStyle = rgba('#d8e4f8', 0.7); ctx.beginPath(); ctx.ellipse(0, -r * 1.0, r * 0.6, r * 0.25, 0, 0, TAU); ctx.fill(); ctx.restore(); });
    m.slices.forEach(sl => { const q = pt(sl.a, 0.2), r = sl.r * w; ctx.fillStyle = '#e07a1c'; ctx.beginPath(); ctx.ellipse(q.x, q.y, r, r * 0.8, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#f4a838'; ctx.beginPath(); ctx.ellipse(q.x, q.y, r * 0.88, r * 0.7, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = '#fbe2b0'; ctx.lineWidth = 2.2 * u; for (let k = 0; k < 8; k++) { const a = k * TAU / 8; ctx.beginPath(); ctx.moveTo(q.x + Math.cos(a) * r * 0.12, q.y + Math.sin(a) * r * 0.1); ctx.lineTo(q.x + Math.cos(a) * r * 0.82, q.y + Math.sin(a) * r * 0.64); ctx.stroke(); } });
    m.balls.forEach(b => { const q = pt(b.a, b.off), r = b.r * w; const g = ctx.createRadialGradient(q.x - r * 0.3, q.y - r * 0.3, r * 0.1, q.x, q.y, r); g.addColorStop(0, '#fff0b0'); g.addColorStop(0.5, '#d8a830'); g.addColorStop(1, '#6a4a10'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, TAU); ctx.fill(); });
    m.berries.forEach(b => { const q = pt(b.a, b.off), r = b.r * w; ctx.fillStyle = '#c4202e'; ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, TAU); ctx.fill(); ctx.fillStyle = rgba('#ffd0d0', 0.8); ctx.beginPath(); ctx.arc(q.x - r * 0.3, q.y - r * 0.3, r * 0.3, 0, TAU); ctx.fill(); });
    const bw0 = pt(Math.PI / 2, 0.1), bwx = bw0.x, bwy = bw0.y + 0.01 * h, bk = 0.1 * w;
    ctx.fillStyle = '#b01828'; [-1, 1].forEach(sd => { ctx.beginPath(); ctx.moveTo(bwx, bwy); ctx.bezierCurveTo(bwx + sd * bk * 0.6, bwy - bk * 0.7, bwx + sd * bk * 1.5, bwy - bk * 0.5, bwx + sd * bk * 1.35, bwy + bk * 0.1); ctx.bezierCurveTo(bwx + sd * bk * 1.5, bwy + bk * 0.6, bwx + sd * bk * 0.6, bwy + bk * 0.5, bwx, bwy); ctx.fill(); ctx.strokeStyle = rgba('#600a14', 0.6); ctx.lineWidth = 2.4 * u; ctx.beginPath(); ctx.moveTo(bwx + sd * bk * 0.2, bwy); ctx.lineTo(bwx + sd * bk * 1.1, bwy - bk * 0.1); ctx.moveTo(bwx + sd * bk * 0.2, bwy + bk * 0.05); ctx.lineTo(bwx + sd * bk * 1.0, bwy + bk * 0.3); ctx.stroke(); ctx.beginPath(); ctx.moveTo(bwx, bwy); ctx.quadraticCurveTo(bwx + sd * bk * 0.3, bwy + bk * 0.7, bwx + sd * bk * 0.7, bwy + bk * 1.1); ctx.lineTo(bwx + sd * bk * 0.35, bwy + bk * 0.9); ctx.lineTo(bwx, bwy + bk * 0.3); ctx.fill(); });
    ctx.fillStyle = '#d02a3a'; ctx.beginPath(); ctx.ellipse(bwx, bwy, bk * 0.2, bk * 0.25, 0, 0, TAU); ctx.fill();
    /* Tischdetails: Plaetzchen, Streichholzschachtel, Gloeckchen */
    m.cookies.forEach(c => { const x = X(c.x), y = Y(c.y), r = c.r * w; ctx.fillStyle = '#d8a050'; ctx.beginPath(); for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.55 : r, a = -Math.PI / 2 + i * Math.PI / 5; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.6); } ctx.closePath(); ctx.fill(); ctx.fillStyle = rgba('#fff0d0', 0.6); ctx.beginPath(); ctx.arc(x - r * 0.2, y - r * 0.12, r * 0.14, 0, TAU); ctx.fill(); });
    ctx.fillStyle = '#c8302a'; ctx.fillRect(X(0.76), Y(0.925), 0.1 * w, 0.04 * h); ctx.fillStyle = '#e8d8a8'; ctx.fillRect(X(0.78), Y(0.935), 0.06 * w, 0.02 * h); ctx.fillStyle = '#e8c060'; ctx.beginPath(); ctx.moveTo(X(0.91), Y(0.97)); ctx.quadraticCurveTo(X(0.89), Y(0.9), X(0.93), Y(0.9)); ctx.quadraticCurveTo(X(0.97), Y(0.9), X(0.95), Y(0.97)); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#6a4a10'; ctx.beginPath(); ctx.arc(X(0.93), Y(0.972), 0.008 * w, 0, TAU); ctx.fill();
    /* Licht und Dunkelheit: ohne Kerzen dunkler Raum, jede Kerze wirft Schein auf Kranz und Tisch */
    ctx.fillStyle = rgba('#080616', 0.55 * (1 - ambient)); ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter'; lights.forEach(q => glow(ctx, q[0], q[1], q[2], q[3], q[4]));
    cOn.forEach((on, i) => { if (on > 0.02) glow(ctx, cx + (Math.cos(ANG[i]) * 0.9) * rx, cy + 0.2 * ry, 0.5 * w, '#ff9a4a', 0.2 * on); }); ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
    D.writeStats({ story: story ? 1 : 0, storyTime: Math.round(s * 100) / 100, candlesLit: lit, flameHeights: heights, glow: Math.round(cOn.reduce((q, v) => q + v, 0) * 1000) / 1000, waxDrops: drops, snowflakes: flakesN });
  }

  L.reg('adventwreath', {
    circle: true,
    label: 'Adventskranz', code: 'AK', thumbSeed: 3,
    params: [
      { k: 'candles', label: 'Kerzen', min: 1, max: 4, step: 1, def: 4 },
      { k: 'snow', label: 'Schneefall', min: 0, max: 1, step: 0.01, def: 0.8 },
      { k: 'story', label: 'Geschichte', type: 'txt', max: 1, def: '', hidden: true }
    ],
    build, draw,
    info(m, p) { return p.story === '1' ? tr('Geschichte 20 s') : tr('Schleife {n} s', { n: L.PERIOD }); }
  });
})(typeof self !== 'undefined' ? self : this);
