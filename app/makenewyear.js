'use strict';
/* i18n-done (Stufe 16): Erzeuger- und Reglernamen als Daten (Schluessel) auf Deutsch, englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16 (Runde 8): Erzeuger "Silvester" (id 'newyear'). Meldet sich ueber DotMakers.register an (Hilfen: makeloop.js, makeland.js; Feuerwerkstechnik wie makefw.js).

   Gemalte Stadt am Fluss um Mitternacht: Skyline mit vielen Fenstern, ein Uhrturm mit lesbarem Zifferblatt, eine Bruecke mit Laternen, Spiegelung von allem im Wasser
   (Wellen, Glitzern), vorn eine Dachkante mit Gelaender und zwei Menschen mit Glaesern. Feuerwerk: Raketen mit Funkenspur, Strahlenkugeln (Kugel, Weide), Nachgluehen,
   Rauch, Konfetti. Schleife 8 oder 12 s: jede Rakete hat eine feste Startphase, ihr Ablauf ist eine Funktion von (t - Start) / Schleife; alles andere ganzzahlig.
   Geschichte (versteckter Regler story = '1', einmalig 20 s): die Uhr steht bei 23:59:50 und laeuft, die letzten 10 Sekunden zaehlen herunter (countdown 10 bis 0; bei 10 s ist
   Mitternacht, die Uhr bleibt auf 00:00:00), Glaeser klingen, dann Feuerwerk, das sich bis 20 s steigert (Raketen: ab 10 s zuerst ein Viertel, bis 20 s alle, Konfetti ab 10 s);
   danach Endzustand als Schleife. Ohne story laeuft das volle Feuerwerk als Schleife (Uhr 00:00:00). */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const M = root.DotMakers || (typeof require !== 'undefined' ? require('./makers.js') : null);
  const L = root.DotMakeLoop || (typeof require !== 'undefined' ? require('./makeloop.js') : null);
  const D = root.DotMakeLand || (typeof require !== 'undefined' ? require('./makeland.js') : null);
  if (!M || !L || !D) return;
  const { TAU, clamp, lerp, mix, rgba, fract, glow, vgrad, sm } = L;
  const STORY = 20, WARM = '#ffc870', RISE = 0.1, LIFE = 0.54, NR = 14;
  const ramp = (s, a, d) => clamp((s - a) / (d || 0.6), 0, 1);
  const PAL = [['#ff4a6a', '#ffd23a'], ['#4ac8ff', '#ffffff'], ['#7aff8a', '#ffe08a'], ['#ff7af0', '#7ac8ff'], ['#ffb040', '#ff6a3a'], ['#fff0b0', '#ffd870'], ['#a08aff', '#5affd8']];
  const YW = 0.6;   /* Wasserlinie */

  function build(p, seed, W, H) {
    const R = M.rng(seed * 6521 + 31), blds = [], stars = [], rockets = [], conf = [], lamps = [];
    let x = -0.03; while (x < 1.03) { const bw = 0.045 + R() * 0.07, bh = 0.09 + 0.3 * R() * R() + 0.05, cols = Math.max(2, Math.round(bw / 0.016)), rows = Math.max(2, Math.round(bh / 0.022)), win = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) win.push({ c, r, th: 0.5 + 8 * R(), on: R() < 0.62 }); blds.push({ x, w: bw, h: bh, cols, rows, win, col: ['#1c2650', '#2a2250', '#1a3258', '#2a2a5a'][Math.floor(R() * 4)], ant: R() < 0.15 }); x += bw * (0.92 + R() * 0.1); }
    for (let i = 0; i < 90; i++) stars.push({ x: R(), y: R() * 0.4, r: 0.6 + R() * 1.2, ph: R(), a: 0.3 + 0.7 * R() });
    for (let i = 0; i < NR; i++) { const parts = []; for (let j = 0; j < 100; j++) parts.push({ a: (j + R() * 0.8) / 100 * TAU, v: 0.65 + 0.35 * R(), ph: R(), w: R() }); rockets.push({ start: (i + 0.5 * R()) / NR, x: 0.12 + 0.76 * ((i * 0.618 + 0.1 * R()) % 1), yb: 0.1 + 0.24 * R(), type: i % 3 === 2 ? 'willow' : 'sphere', pal: PAL[i % PAL.length], parts, R: 0.26 + 0.1 * R() }); }
    for (let i = 0; i < 110; i++) conf.push({ x: R(), y: R(), k: 1 + Math.floor(R() * 2), ph: R(), c: ['#ff4a6a', '#ffd23a', '#4ac8ff', '#7aff8a', '#ff7af0'][i % 5], r: R() * TAU, s: 0.6 + R() });
    for (let i = 0; i < 9; i++) lamps.push({ x: 0.06 + i * 0.11, th: 1 + i * 0.5 });
    return { W, H, blds, stars, rockets, conf, lamps, clouds: [0, 1, 2].map(i => ({ x: R(), y: 0.1 + 0.2 * R(), s: 0.15 + 0.1 * R() })) };
  }

  function draw(ctx, m, p, W, H, t, prog, env) {
    const ph = L.tph(t), st = L.stage(W, H), w = st.w, h = st.h, u = st.u, X = sx => st.x + sx * w, Y = sy => st.y + sy * h, P = L.PERIOD;
    const SO = D.storyOf(p, t, 15), story = SO.on, tt = +t || 0, s = SO.s, lv = D.lvOf(s), yW = Y(YW);
    /* Uhr: laeuft von 23:59:50 bis Mitternacht (10 s); im Rueckweg verdeckt Rauch das Zifferblatt (bei 0 s und 20 s ganz), unter dem Rauch springt die Anzeige auf 23:59:50 zurueck */
    const ht = story ? (s < 10 ? 50 + s : (s < 19 ? 60 : 50)) : 60, countdown = story ? (s >= 10 ? 0 : 10 - Math.floor(s)) : 0, atMid = ht >= 60, secs = ht, cover = story ? Math.max(ramp(s, 17.2, 1.5), 1 - ramp(s, 0.3, 1.6)) : 0;
    const clockTxt = atMid ? '00:00:00' : '23:59:' + String(Math.floor(ht)).padStart(2, '0');
    let winLit = 0, rocketsN = 0, burstsN = 0, sparksN = 0, confN = 0;
    const flashes = [], refl = [], act = [];
    /* aktive Raketen: Startzeit L = (Schleife + Startphase) * P, Ablauf q = (t - L) / P */
    const n0 = Math.floor(tt / P), nRock = Math.ceil(NR * clamp(+p.fireworks, 0, 1));
    if (story) { for (let i = 0; i < 12 && i < nRock; i++) { const Lt = 10 + 0.4 * i + 0.1 * ((i * 0.618) % 1), q = (s - Lt) / 8; if (q >= 0 && q < RISE + LIFE) act.push({ R: m.rockets[i], i, q, ci: 0 }); } }   /* einmalige Raketen 10 bis 14,5 s, alle spaetestens bei 19,6 s verglueht */
    else for (let ci = n0 - 1; ci <= n0; ci++) m.rockets.forEach((R, i) => {
      const Lt = (ci + R.start) * P, q = (tt - Lt) / P; if (q < 0 || q >= RISE + LIFE) return;
      if (i >= nRock) return;
      act.push({ R, i, q, ci });
    });
    ctx.save();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.fillStyle = vgrad(ctx, 0, yW, [[0, '#060d30'], [0.55, '#14246a'], [1, '#3a3a86']]); ctx.fillRect(0, 0, W, yW + 2);
    m.stars.forEach(q => { const a = q.a * (0.4 + 0.6 * Math.sin(TAU * (ph + q.ph)) ** 2); ctx.fillStyle = rgba('#ffffff', a); ctx.fillRect(X(q.x), Y(q.y), q.r * 2 * u, q.r * 2 * u); });
    m.clouds.forEach(c => { ctx.fillStyle = rgba('#3a4a8a', 0.3); const cx = X(fract(c.x + ph) * 1.5 - 0.25); [[-1, 0.1, 1.1, 0.4], [0, 0, 1.3, 0.5], [1, 0.1, 1, 0.38]].forEach(e => { ctx.beginPath(); ctx.ellipse(cx + e[0] * c.s * w * 0.5, Y(c.y) + e[1] * c.s * w * 0.4, e[2] * c.s * w * 0.5, e[3] * c.s * w * 0.3, 0, 0, TAU); ctx.fill(); }); });
    /* Raketen und Kugeln (hinter der Skyline) */
    ctx.globalCompositeOperation = 'lighter';
    act.forEach(a => {
      const R = a.R;
      if (a.q < RISE) { rocketsN++; const e = 1 - (1 - a.q / RISE) ** 2, x = X(R.x) + Math.sin(a.q * 80) * 0.004 * w, y = lerp(yW, Y(R.yb), e); for (let k = 0; k < 8; k++) { const e2 = 1 - (1 - Math.max(0, a.q - k * 0.004) / RISE) ** 2; glow(ctx, X(R.x), lerp(yW, Y(R.yb), e2), 0.012 * w * (1 - k / 9), '#ffd890', 0.7 * (1 - k / 8)); } glow(ctx, x, y, 0.025 * w, '#fff0c0', 0.95); return; }
      burstsN++;
      const tau = (a.q - RISE) / LIFE, cx = X(R.x), cy = Y(R.yb), Rm = R.R * w * (R.type === 'willow' ? 1.25 : 1), grav = R.type === 'willow' ? 0.32 : 0.15, flash = Math.exp(-tau * 9);
      glow(ctx, cx, cy, w * 0.3 * (0.4 + 0.6 * flash), '#ffffff', 0.5 * flash); glow(ctx, cx, cy, w * 0.07, '#fff4d0', 0.8 * Math.exp(-tau * 3)); glow(ctx, cx, cy, w * 0.34, R.pal[0], 0.22 * Math.exp(-tau * 2.8));
      flashes.push({ x: cx, c: R.pal[0], f: Math.exp(-tau * 2.2) * (1 - tau * 0.5), cy });
      R.parts.forEach((Pt, j) => {
        let ox = Math.cos(Pt.a), oy = Math.sin(Pt.a), v = Pt.v, col = j % 3 ? R.pal[0] : R.pal[1];
        if (R.type === 'willow') { ox *= 0.8; oy = oy * 0.6 - 0.15; v = 0.7 + 0.3 * Pt.v; col = j % 3 ? '#ffd070' : '#fff0b0'; } else { const sp = Math.sqrt(Math.max(0.02, 1 - (2 * Pt.w - 1) ** 2)); ox *= sp; oy *= sp; }
        const pos = tq => { const k = (1 - Math.exp(-4.2 * tq)) / (1 - Math.exp(-4.2)); return [cx + ox * v * Rm * k, cy + oy * v * Rm * k + grav * tq * tq * w]; };
        const al = Math.min(1, 2.2 * Math.pow(1 - tau, 0.75)) * (0.6 + 0.4 * Math.sin(TAU * (tau * (3 + 6 * tau) + Pt.ph)) ** 2); if (al < 0.03) return;
        const c = mix(mix(col, '#ffffff', 0.2 * (1 - tau)), '#ff8a30', 0.3 * tau), head = pos(tau);
        ctx.strokeStyle = rgba(c, al * 0.85); ctx.lineWidth = (R.type === 'willow' ? 2.2 : 2.6) * u; ctx.beginPath(); ctx.moveTo(head[0], head[1]); for (let k = 1; k <= (R.type === 'willow' ? 11 : 7); k++) { const pp = pos(Math.max(0, tau - k * (R.type === 'willow' ? 0.034 : 0.022))); ctx.lineTo(pp[0], pp[1]); } ctx.stroke();
        ctx.fillStyle = rgba(mix(c, '#ffffff', 0.4), al); ctx.beginPath(); ctx.arc(head[0], head[1], (2.2 + 2 * Pt.w) * u * (1.2 - 0.5 * tau), 0, TAU); ctx.fill(); sparksN++;
        if (j % 4 === 0) glow(ctx, head[0], head[1], 0.02 * w, c, al * 0.45);
        if (head[1] < yW) refl.push([head[0], head[1], al, c]);
      });
    });
    ctx.globalCompositeOperation = 'source-over';
    /* Himmelsblitz der Explosionen */
    ctx.globalCompositeOperation = 'lighter'; flashes.forEach(f => { glow(ctx, f.x, f.cy, w * 0.6, f.c, 0.1 * f.f); }); ctx.globalCompositeOperation = 'source-over';
    /* Skyline, Uhrturm (als Funktion, fuer die Spiegelung wiederverwendet) */
    const clockX = X(0.3), clockY = Y(0.34), clockR = 0.1 * w;
    const city = (mirror) => {
      m.blds.forEach(b => {
        const bx = X(b.x), bw = b.w * w, bh = b.h * h, top = yW - 0.04 * h - bh;
        ctx.fillStyle = b.col; ctx.fillRect(bx, top, bw + 1, yW - top);
        if (b.ant) { ctx.fillStyle = '#2a3270'; ctx.fillRect(bx + bw / 2 - 1.5 * u, top - 0.04 * h, 3 * u, 0.04 * h); if (!mirror) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, bx + bw / 2, top - 0.04 * h, 0.014 * w, '#ff4a4a', 0.5 + 0.5 * Math.sin(TAU * 2 * ph)); ctx.globalCompositeOperation = 'source-over'; } }
        b.win.forEach(wn => { if (!wn.on) return; const on = lv(wn.th * 0.5, 0.6); if (on < 0.2) return; const wx = bx + (wn.c + 0.25) * bw / b.cols, wy = top + (wn.r + 0.25) * bh / b.rows; ctx.fillStyle = rgba('#ffd890', 0.9 * on); ctx.fillRect(wx, wy, bw / b.cols * 0.5, bh / b.rows * 0.5); if (!mirror) winLit++; });
      });
      const tw = 0.15 * w, tx0 = clockX - tw / 2, tTop = clockY - clockR * 1.35;
      ctx.fillStyle = '#242c5e'; ctx.fillRect(tx0, tTop, tw, yW - tTop); ctx.fillStyle = '#3a3470'; ctx.beginPath(); ctx.moveTo(tx0 - 0.01 * w, tTop); ctx.lineTo(clockX, tTop - 0.12 * h); ctx.lineTo(tx0 + tw + 0.01 * w, tTop); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#e8d890'; ctx.fillRect(clockX - 1.5 * u, tTop - 0.15 * h, 3 * u, 0.04 * h);
    };
    city(false);
    /* Zifferblatt (nur oben, nicht gespiegelt): lesbar, Zeiger nach der Uhrzeit */
    const midGlow = story ? (s >= 10 && s < 19 ? ramp(s, 10, 0.4) * (0.6 + 0.4 * Math.exp(-(s - 10) * 0.5)) * (1 - ramp(s, 16.5, 2.3)) : 0) : 0.6;
    ctx.fillStyle = mix('#f4ecd0', '#fff6c0', midGlow); ctx.beginPath(); ctx.arc(clockX, clockY, clockR, 0, TAU); ctx.fill(); ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 0.012 * w; ctx.stroke();
    ctx.fillStyle = '#2a1a0a'; ctx.font = 'bold ' + Math.round(0.034 * w) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    [['12', 0], ['3', 3], ['6', 6], ['9', 9]].forEach(q => { const a = q[1] * TAU / 12; ctx.fillText(q[0], clockX + Math.sin(a) * clockR * 0.72, clockY - Math.cos(a) * clockR * 0.72); });
    for (let i = 0; i < 12; i++) { if (i % 3 === 0) continue; const a = i * TAU / 12; ctx.fillRect(clockX + Math.sin(a) * clockR * 0.84 - 1.6 * u, clockY - Math.cos(a) * clockR * 0.84 - 1.6 * u, 3.2 * u, 3.2 * u); }
    const secA = TAU * (atMid ? 0 : (secs - 0) / 60), minA = TAU * (atMid ? 0 : 59.83 / 60 + (secs - 50) / 3600), hrA = TAU * (atMid ? 0 : 11.99 / 12);
    ctx.strokeStyle = '#1a1008'; ctx.lineCap = 'round'; ctx.lineWidth = 0.014 * w; ctx.beginPath(); ctx.moveTo(clockX, clockY); ctx.lineTo(clockX + Math.sin(hrA) * clockR * 0.45, clockY - Math.cos(hrA) * clockR * 0.45); ctx.stroke();
    ctx.lineWidth = 0.009 * w; ctx.beginPath(); ctx.moveTo(clockX, clockY); ctx.lineTo(clockX + Math.sin(minA) * clockR * 0.78, clockY - Math.cos(minA) * clockR * 0.78); ctx.stroke();
    ctx.strokeStyle = '#d02a2a'; ctx.lineWidth = 0.005 * w; ctx.beginPath(); ctx.moveTo(clockX - Math.sin(secA) * clockR * 0.15, clockY + Math.cos(secA) * clockR * 0.15); ctx.lineTo(clockX + Math.sin(secA) * clockR * 0.85, clockY - Math.cos(secA) * clockR * 0.85); ctx.stroke();
    ctx.globalCompositeOperation = 'lighter'; glow(ctx, clockX, clockY, clockR * 2.3, WARM, 0.35 + 0.4 * midGlow); ctx.globalCompositeOperation = 'source-over';
    /* Wasser: Verlauf, Spiegelung der Stadt, Wellen, Glitzern, Spiegelung des Feuerwerks */
    ctx.fillStyle = vgrad(ctx, yW, H, [[0, '#26388a'], [0.5, '#162670'], [1, '#101a58']]); ctx.fillRect(0, yW, W, H - yW);
    ctx.save(); ctx.beginPath(); ctx.rect(0, yW, W, H - yW); ctx.clip(); ctx.translate(0, yW); ctx.scale(1, -0.75); ctx.translate(0, -yW); ctx.globalAlpha = 0.4; city(true); ctx.restore();
    ctx.globalAlpha = 1; ctx.strokeStyle = rgba('#5a6ad0', 0.3); ctx.lineWidth = 2.4 * u; for (let i = 0; i < 12; i++) { const y = yW + (i + 0.5) * (H - yW) / 12 * 0.75, amp = (1 + i * 0.5) * u; ctx.beginPath(); for (let k = 0; k <= 40; k++) { const x = W * k / 40, yy = y + Math.sin(k * 0.7 + TAU * ((1 + i % 2) * ph + i * 0.13)) * amp; if (k) ctx.lineTo(x, yy); else ctx.moveTo(x, yy); } ctx.stroke(); }
    ctx.globalCompositeOperation = 'lighter';
    refl.forEach(r => { const ry = yW + (yW - r[1]) * 0.55 + Math.sin(r[0] * 0.05 + ph * TAU * 3) * 2 * u; if (ry > H) return; ctx.fillStyle = rgba(r[3], r[2] * 0.5); ctx.fillRect(r[0] - 8 * u, ry, 16 * u, 2.4 * u); });
    flashes.forEach(f => { ctx.save(); ctx.translate(f.x, yW + 0.08 * h); ctx.scale(0.5, 1); glow(ctx, 0, 0, w * 0.3, f.c, 0.5 * f.f); ctx.restore(); });
    m.lamps.forEach(l => { const on = lv(l.th, 0.8); if (on < 0.05) return; ctx.save(); ctx.translate(X(l.x), yW + 0.07 * h); ctx.scale(0.35, 1); glow(ctx, 0, 0, 0.1 * h, WARM, 0.5 * on); ctx.restore(); });
    ctx.globalCompositeOperation = 'source-over';
    /* Bruecke mit Laternen */
    const by = Y(0.655); ctx.fillStyle = '#10163e'; ctx.fillRect(0, by, W, 0.018 * h); ctx.fillStyle = '#1c2458'; ctx.fillRect(0, by + 0.018 * h, W, 0.012 * h);
    ctx.fillStyle = '#10163e'; for (let i = 0; i < 6; i++) { const ax = X(i * 0.18 - 0.02), aw = 0.14 * w; ctx.beginPath(); ctx.moveTo(ax, by + 0.03 * h); ctx.arc(ax + aw / 2, by + 0.07 * h, aw / 2, Math.PI, 0); ctx.lineTo(ax + aw, by + 0.03 * h); ctx.lineTo(ax + aw, by + 0.03 * h); ctx.closePath(); ctx.fill(); }
    ctx.fillStyle = '#0a0f30'; ctx.fillRect(0, by + 0.03 * h, W, 0.08 * h - 0.03 * h); m.lamps.forEach(l => { const on = lv(l.th, 0.8), x = X(l.x); ctx.strokeStyle = '#0a0f30'; ctx.lineWidth = 3 * u; ctx.beginPath(); ctx.moveTo(x, by + 0.002 * h); ctx.lineTo(x, by - 0.04 * h); ctx.stroke(); ctx.fillStyle = mix('#2a2a50', '#ffe0a0', on); ctx.beginPath(); ctx.arc(x, by - 0.044 * h, 0.009 * w, 0, TAU); ctx.fill(); if (on > 0.05) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, x, by - 0.044 * h, 0.05 * w, WARM, 0.9 * on); ctx.globalCompositeOperation = 'source-over'; winLit++; } });
    /* Rauch der Raketen (leichter Dunst nach den Explosionen) und Konfetti */
    ctx.globalCompositeOperation = 'lighter'; act.forEach(a => { if (a.q >= RISE) { const tau = (a.q - RISE) / LIFE; glow(ctx, X(a.R.x), Y(a.R.yb) + tau * 0.04 * h, w * 0.18, '#5a6ab0', 0.12 * Math.sin(Math.PI * Math.min(1, tau * 1.1))); } }); ctx.globalCompositeOperation = 'source-over';
    const confK = story ? ramp(s, 10, 3) * (1 - ramp(s, 16.5, 3)) : 1;
    m.conf.forEach((c, i) => { if (i >= Math.round(m.conf.length * clamp(+p.confetti, 0, 1) * confK)) return; const y = Y(-0.05) + fract(c.y + c.k * ph) * h * 1.1, x = X(c.x) + Math.sin(TAU * (2 * ph + c.ph)) * 20 * u; if (y < 0 || y > H) return; ctx.save(); ctx.translate(x, y); ctx.rotate(c.r + TAU * c.k * ph * 3); ctx.fillStyle = c.c; ctx.fillRect(-4 * u, -2 * u, 8 * u, 4 * u * Math.abs(Math.cos(TAU * (3 * ph + c.ph)))); ctx.restore(); confN++; });
    /* Countdown-Ziffer am Himmel */
    if (story && s < 10 && s > 0.5) { const dg = String(countdown), pulse = (1 - (s - Math.floor(s))) * ramp(s, 0.5, 0.6); ctx.save(); ctx.font = 'bold ' + Math.round(0.34 * w) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = rgba('#ffe8a0', 0.55 + 0.35 * pulse); ctx.fillText(dg, X(0.72), Y(0.2)); ctx.globalCompositeOperation = 'lighter'; glow(ctx, X(0.72), Y(0.2), 0.3 * w, WARM, 0.35 * pulse); ctx.restore(); }
    /* Rauch vor der Uhr (Rueckweg und Beginn): deckt das Zifferblatt ab, solange die Anzeige zurueckspringt */
    if (cover > 0.01) { for (let k = 0; k < 9; k++) { const a = k * TAU / 9 + 0.5, rr = clockR * (k % 2 ? 0.7 : 0.35), px = clockX + Math.cos(a) * rr + Math.sin(TAU * (ph + k * 0.1)) * 0.004 * w, py = clockY + Math.sin(a) * rr; ctx.fillStyle = rgba(mix('#3a4478', '#5a6498', (k % 3) / 3), cover); ctx.beginPath(); ctx.arc(px, py, clockR * (0.62 + 0.1 * (k % 3)), 0, TAU); ctx.fill(); } ctx.globalCompositeOperation = 'lighter'; glow(ctx, clockX, clockY, clockR * 1.8, '#6a74b8', 0.25 * cover); ctx.globalCompositeOperation = 'source-over'; }
    /* Dachkante vorn mit Gelaender und zwei Menschen mit Glaesern */
    ctx.fillStyle = '#0a0e2a'; ctx.fillRect(0, Y(0.9), W, H - Y(0.9)); ctx.fillStyle = '#1c2458'; ctx.fillRect(0, Y(0.9), W, 0.01 * h); ctx.fillStyle = '#0a0e2a'; ctx.fillRect(0, Y(0.86), W, 0.014 * h); for (let i = 0; i < 24; i++) ctx.fillRect(X(i / 23) - 2.5 * u, Y(0.86), 5 * u, 0.04 * h);
    const clink = story ? ramp(s, 8.6, 1.0) * (1 - ramp(s, 10.4, 1.2)) : 0;
    [[0.34, 1, '#ff7a8a'], [0.52, -1, '#7ac8ff']].forEach((pr, i) => {
      const x = X(pr[0]), y0 = Y(0.9), hh = 0.2 * h, lift = 0.04 * h * clink, gx = x + pr[1] * 0.06 * w * (1 - 0.7 * clink);
      ctx.fillStyle = '#07091e'; ctx.beginPath(); ctx.ellipse(x, y0 - hh * 0.25, 0.07 * w, hh * 0.3, 0, Math.PI, 0); ctx.lineTo(x + 0.07 * w, y0 + 2); ctx.lineTo(x - 0.07 * w, y0 + 2); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.arc(x, y0 - hh * 0.62, 0.032 * w, 0, TAU); ctx.fill(); ctx.strokeStyle = '#07091e'; ctx.lineWidth = 0.022 * w; ctx.beginPath(); ctx.moveTo(x + pr[1] * 0.04 * w, y0 - hh * 0.4); ctx.lineTo(gx, y0 - hh * 0.62 - lift); ctx.stroke();
      ctx.strokeStyle = rgba('#fff0d0', 0.9); ctx.lineWidth = 2.4 * u; ctx.beginPath(); ctx.moveTo(gx - 0.012 * w, y0 - hh * 0.68 - lift); ctx.lineTo(gx - 0.007 * w, y0 - hh * 0.62 - lift); ctx.lineTo(gx + 0.007 * w, y0 - hh * 0.62 - lift); ctx.lineTo(gx + 0.012 * w, y0 - hh * 0.68 - lift); ctx.stroke(); ctx.globalCompositeOperation = 'lighter'; glow(ctx, gx, y0 - hh * 0.66 - lift, 0.03 * w, pr[2], 0.7); if (clink > 0.7) glow(ctx, x + pr[1] * 0.03 * w, y0 - hh * 0.66 - lift, 0.05 * w, '#ffffff', 0.9 * clink); ctx.globalCompositeOperation = 'source-over';
    });
    ctx.restore();
    D.writeStats({ story: story ? 1 : 0, storyTime: Math.round(s * 100) / 100, clock: clockTxt, countdown, rockets: rocketsN, bursts: burstsN, sparks: sparksN, windowsLit: winLit, confetti: confN });
  }

  L.reg('newyear', {
    circle: true,
    label: 'Silvester', code: 'SV', thumbSeed: 3,
    params: [
      { k: 'fireworks', label: 'Feuerwerk', min: 0, max: 1, step: 0.01, def: 1 },
      { k: 'confetti', label: 'Konfetti', min: 0, max: 1, step: 0.01, def: 0.8 },
      { k: 'story', label: 'Geschichte', type: 'txt', max: 1, def: '', hidden: true }
    ],
    build, draw,
    info(m, p) { return p.story === '1' ? tr('Geschichte 20 s') : tr('Schleife {n} s', { n: L.PERIOD }); }
  });
})(typeof self !== 'undefined' ? self : this);
