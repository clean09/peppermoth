'use strict';
/* i18n-done (Stufe 16): Erzeuger- und Reglernamen als Daten (Schluessel) auf Deutsch, englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16 (Runde 8): Erzeuger "Winterdorf" (id 'wintervillage'). Meldet sich ueber DotMakers.register an (Hilfen: makeloop.js, makeland.js).

   Gemaltes verschneites Bergdorf im Tal bei Nacht: vorn angeschnittene verschneite Tannen, Haeuser am Hang mit leuchtenden Fenstern und Rauch aus den Schornsteinen, ein
   zugefrorener Teich mit drei Schlittschuhlaeufern (Bogenspuren auf dem Eis), ein steinernes Viadukt mit einem Dampfzug (erleuchtete Fenster, Rauchfahne), Berge,
   Sternenhimmel mit wabernden Polarlicht-Baendern, Schneefall in drei Tiefen. Ebenen mit eigener Bewegung: Sterne, Polarlicht, Zug samt Rauch, Schornsteinrauch, Laeufer,
   Schnee, Fenster. Schleife 8 oder 12 s: der Zug faehrt in jeder Schleife einmal durch (Phase 0,12 bis 0,88; ausserhalb nicht im Bild), alles andere ganzzahlig.
   Geschichte (versteckter Regler story = '1', einmalig 20 s): Polarlicht erscheint (0 bis 5 s), Fenster gehen an (2 bis 15 s, mehr, wenn der Zug kommt), der Zug faehrt
   in der Schleife 8 bis 16 s (9,2 bis 14,8 s) einmal ueber das Viadukt, bei 17,5 bis 19 s zieht eine Sternschnuppe; danach Endzustand als Schleife (der Zug faehrt erst ab der
   Schleife 3, also ab 24,96 s, wieder; die Sternschnuppe der Schleife erscheint ab 21,6 s). Ohne story: Endzustand. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const M = root.DotMakers || (typeof require !== 'undefined' ? require('./makers.js') : null);
  const L = root.DotMakeLoop || (typeof require !== 'undefined' ? require('./makeloop.js') : null);
  const D = root.DotMakeLand || (typeof require !== 'undefined' ? require('./makeland.js') : null);
  if (!M || !L || !D) return;
  const { TAU, clamp, lerp, mix, rgba, fract, glow, vgrad, sm } = L;
  const STORY = 20, WARM = '#ffbe60';
  const ramp = (s, a, d) => clamp((s - a) / (d || 0.6), 0, 1);
  const T0 = 0.12, T1 = 0.88, TL = 0.5;   /* Zug: Fahrtfenster in der Schleife, Zuglaenge in Buehnenbreiten */

  function build(p, seed, W, H) {
    const R = M.rng(seed * 7919 + 23), stars = [], houses = [], pines = [], flakes = [], skaters = [], aur = [], chims = [], fgTrees = [], arches = [];
    for (let i = 0; i < 170; i++) stars.push({ x: R(), y: R() * 0.4, r: 0.6 + R() * 1.5, ph: R(), a: 0.4 + 0.6 * R(), th: R() * 8 });
    for (let i = 0; i < 8; i++) houses.push({ x: i % 2 ? 0.02 + (i >> 1) * 0.26 + 0.03 * R() : 0.1 + (i >> 1) * 0.25 + 0.03 * R(), y: i % 2 ? 0.795 + 0.02 * R() : 0.69 + 0.02 * R(), w: 0.1 + 0.03 * R(), h: 0.05 + 0.02 * R(), sc: i % 2 ? 1.75 : 1.05, roof: 0.04 + 0.02 * R(), wins: [0, 1, 2].map(k => ({ k, th: 2 + 12 * R(), tw: R() })), smoke: R() < 0.8, col: ['#4a3a62', '#3a4a68', '#5a3a58', '#3a5668'][i % 4] });
    for (let i = 0; i < 40; i++) pines.push({ x: -0.02 + i * 0.027 + 0.01 * R(), h: 0.03 + 0.035 * R(), w: 0.016 + 0.01 * R() });
    for (let i = 0; i < 260; i++) { const z = R(); flakes.push({ x: R(), y: R(), z, k: 1 + Math.floor(z * 2.999), ph: R(), n: 1 + Math.floor(R() * 2) }); }
    for (let i = 0; i < 3; i++) skaters.push({ cx: 0.38 + 0.12 * i, ax: 0.16 - 0.03 * i, ay: 0.03 + 0.008 * i, k: 1 + (i % 2), ph: R(), col: ['#ff6a5a', '#5ac8ff', '#ffd23a'][i] });
    for (let i = 0; i < 4; i++) aur.push({ y: 0.06 + 0.06 * i, k: 1 + (i % 2), ph: R(), c0: ['#3af0b0', '#5af08a', '#8a6af0', '#3ac8f0'][i], c1: ['#7a5af0', '#3ac8d0', '#f05ab0', '#5a7af0'][i], th: i * 1.2, a: 0.55 - 0.08 * i });
    for (let i = 0; i < 12; i++) chims.push({ ph: R(), s: 0.7 + 0.6 * R(), dx: (R() - 0.5) * 0.6 });
    for (let i = 0; i < 2; i++) fgTrees.push({ x: i ? 1.0 : 0.0, w: 0.34, h: 0.62, tiers: 7 });
    for (let i = 0; i < 8; i++) arches.push(i);
    return { W, H, stars, houses, pines, flakes, skaters, aur, chims, fgTrees, arches };
  }

  function draw(ctx, m, p, W, H, t, prog, env) {
    const ph = L.tph(t), st = L.stage(W, H), w = st.w, h = st.h, u = st.u, X = sx => st.x + sx * w, Y = sy => st.y + sy * h;
    const SO = D.storyOf(p, t, 15), story = SO.on, s = SO.s, lv = D.lvOf(s), P = L.PERIOD, tt = +t || 0;
    let winLit = 0, smokeN = 0, starsN = 0, flakesN = 0, aurN = 0, trainX = -1;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.fillStyle = vgrad(ctx, 0, Y(0.62), [[0, '#0b1a4a'], [0.5, '#16327a'], [1, '#2a4a96']]); ctx.fillRect(0, 0, W, H);
    m.stars.forEach(q => { const a = q.a * ramp(s, q.th * 0.3, 1.5) * (1 - ramp(s, 17, 2.8)) * (0.5 + 0.5 * Math.sin(TAU * (ph + q.ph)) ** 2); if (a < 0.3) return; ctx.fillStyle = rgba('#ffffff', a); ctx.fillRect(X(q.x), Y(q.y), q.r * 2 * u, q.r * 2 * u); starsN++; });
    /* Polarlicht: Vorhaenge aus senkrechten Streifen, wabern */
    const aurAmt = clamp(+p.aurora, 0, 1), aurK = ramp(s, 0.5, 4.5) * (1 - ramp(s, 16.5, 3.3));
    ctx.globalCompositeOperation = 'lighter';
    m.aur.forEach(b => {
      const on = ramp(s, b.th * 0.6, 2.5) * (story ? 1 : 1) * aurK * aurAmt; if (on < 0.08) return; aurN++;
      for (let i = 0; i < 48; i++) {
        const q = i / 47, x = X(q), top = Y(b.y) + Math.sin(q * 5 + TAU * b.k * ph + b.ph * 6) * 0.04 * h + Math.sin(q * 11 + TAU * (b.k + 1) * ph) * 0.012 * h, hh = (0.11 + 0.07 * Math.sin(q * 7 + TAU * ph * b.k + b.ph * 4)) * h;
        const g = ctx.createLinearGradient(0, top, 0, top + hh); g.addColorStop(0, rgba(b.c1, 0)); g.addColorStop(0.35, rgba(b.c1, 0.5 * b.a * on)); g.addColorStop(0.75, rgba(b.c0, 0.7 * b.a * on)); g.addColorStop(1, rgba(b.c0, 0));
        ctx.fillStyle = g; ctx.fillRect(x - w / 94, top, w / 47 + 1, hh);
      }
    });
    ctx.globalCompositeOperation = 'source-over';
    /* Sternschnuppe: Geschichte 17,5 bis 19 s, Schleife ab 21,6 s in Phase 0,7 bis 0,78 */
    let shoot = 0; if (story) { if (s >= 15.2 && s < 16.6) shoot = (s - 15.2) / 1.4; } else { const q = (ph - 0.7) / 0.08; if (q >= 0 && q < 1) shoot = q; }
    if (shoot > 0) { const x = X(0.85 - 0.5 * shoot), y = Y(0.06 + 0.22 * shoot); ctx.globalCompositeOperation = 'lighter'; for (let k = 0; k < 14; k++) { const q = k / 14; glow(ctx, x + q * 0.1 * w, y - q * 0.044 * h, 0.012 * w * (1 - q * 0.6), '#d8ecff', (1 - q) * Math.sin(Math.PI * shoot) * 0.9); } ctx.globalCompositeOperation = 'source-over'; }
    /* Berge */
    const ridge = (y0, a, f, col, snow) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, H); for (let i = 0; i <= 40; i++) { const q = i / 40; ctx.lineTo(X(q), Y(y0 - a * (0.5 + 0.5 * Math.abs(Math.sin(q * f + 0.8)) ** 1.5) - 0.015 * Math.sin(q * 23))); } ctx.lineTo(W, H); ctx.closePath(); ctx.fill(); };
    ridge(0.52, 0.2, 5.2, '#5a78b8'); ridge(0.56, 0.12, 7.3, '#445fa0');
    { const sg = ctx.createLinearGradient(0, Y(0.36), 0, Y(0.52)); sg.addColorStop(0, rgba('#e8f2ff', 0.28)); sg.addColorStop(1, rgba('#e8f2ff', 0)); ctx.fillStyle = sg; ctx.fillRect(0, Y(0.36), W, 0.16 * h); }
    /* Viadukt mit Zug */
    const vy = Y(0.5), vh = 0.085 * h, vw = w;
    ctx.fillStyle = '#4a5a92'; ctx.fillRect(0, vy, W, 0.02 * h); ctx.fillStyle = '#34447a'; ctx.fillRect(0, vy + 0.02 * h, W, vh - 0.02 * h);
    ctx.fillStyle = '#1a2250'; m.arches.forEach(i => { const ax = X(-0.02 + i * 0.146), aw = 0.11 * w; ctx.beginPath(); ctx.moveTo(ax, vy + vh + 0.02 * h); ctx.lineTo(ax, vy + 0.045 * h + 0.02 * h); ctx.arc(ax + aw / 2, vy + 0.065 * h, aw / 2, Math.PI, 0); ctx.lineTo(ax + aw, vy + vh + 0.02 * h); ctx.closePath(); ctx.fill(); });
    ctx.strokeStyle = rgba('#8aa0d8', 0.4); ctx.lineWidth = 1.6 * u; for (let i = 0; i < 20; i++) { ctx.beginPath(); ctx.moveTo(X(i * 0.052), vy + 0.02 * h); ctx.lineTo(X(i * 0.052), vy + 0.02 * h + vh * 0.45); ctx.stroke(); }
    ctx.strokeStyle = '#10163a'; ctx.lineWidth = 3 * u; ctx.beginPath(); ctx.moveTo(0, vy - 0.002 * h); ctx.lineTo(W, vy - 0.002 * h); ctx.stroke();
    const trainAt = tm => { if (story) return tm >= 9 && tm <= 15 ? lerp(1.12, -0.68, (tm - 9) / 6) : null; const pp = fract(tm / P); return pp >= T0 && pp <= T1 ? lerp(1.12, -0.68, (pp - T0) / (T1 - T0)) : null; };
    const tNow = story ? s : tt, tx = trainAt(tNow);
    /* Rauchfahne des Zuges: Puffs, die an frueheren Phasen am Schornstein entstanden sind */
    ctx.globalCompositeOperation = 'lighter';
    for (let j = 0; j < 34; j++) { const age = j * 0.007, px = trainAt(tNow - age * P); if (px === null) continue; const x = X(px + 0.021 + age * 0.9), y = vy - 0.095 * h - age * 0.9 * h * (0.5 + j * 0.01), r = (0.018 + age * 0.34) * w; glow(ctx, x, y, r, '#c8d4f0', 0.5 * (1 - age / 0.24)); smokeN++; }
    ctx.globalCompositeOperation = 'source-over';
    if (tx !== null) {
      trainX = Math.round(tx * 1000) / 1000;
      const lx = X(tx), cy0 = vy - 0.002 * h, inF = x => { const xx = lx + (x - lx) * 1.4; return xx > 0 && xx < W; }; ctx.save(); ctx.translate(lx, cy0); ctx.scale(1.4, 1.4); ctx.translate(-lx, -cy0);
      /* Lok (Kopf links) */
      ctx.fillStyle = '#0c1030'; ctx.fillRect(lx, cy0 - 0.05 * h, 0.1 * w, 0.045 * h); ctx.fillRect(lx + 0.07 * w, cy0 - 0.075 * h, 0.04 * w, 0.07 * h); ctx.fillRect(lx + 0.012 * w, cy0 - 0.085 * h, 0.018 * w, 0.04 * h); ctx.beginPath(); ctx.arc(lx + 0.05 * w, cy0 - 0.05 * h, 0.03 * w, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#c03a3a'; ctx.fillRect(lx, cy0 - 0.018 * h, 0.12 * w, 0.012 * h);
      ctx.fillStyle = mix('#2a2a40', '#ffd890', 1); ctx.fillRect(lx + 0.078 * w, cy0 - 0.065 * h, 0.022 * w, 0.02 * h); if (inF(lx + 0.09 * w)) winLit++;
      ctx.globalCompositeOperation = 'lighter'; glow(ctx, lx - 0.005 * w, cy0 - 0.035 * h, 0.05 * w, '#fff0c0', 1); ctx.fillStyle = rgba('#fff0c0', 0.12); ctx.beginPath(); ctx.moveTo(lx, cy0 - 0.04 * h); ctx.lineTo(lx - 0.35 * w, cy0 - 0.09 * h); ctx.lineTo(lx - 0.35 * w, cy0 + 0.04 * h); ctx.closePath(); ctx.fill(); glow(ctx, lx + 0.09 * w, cy0 - 0.065 * h, 0.04 * w, WARM, 0.7); ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = '#0c1030'; ctx.lineWidth = 3 * u; for (let i = 0; i < 3; i++) { const wx = lx + (0.02 + 0.04 * i) * w; ctx.fillStyle = '#10163a'; ctx.beginPath(); ctx.arc(wx, cy0 - 0.006 * h, 0.012 * w, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.moveTo(wx, cy0 - 0.006 * h); ctx.lineTo(wx + Math.cos(TAU * ph * 12 + i) * 0.01 * w, cy0 - 0.006 * h + Math.sin(TAU * ph * 12 + i) * 0.01 * w); ctx.stroke(); }
      /* vier Wagen mit erleuchteten Fenstern */
      for (let c = 0; c < 4; c++) {
        const cx0 = lx + (0.13 + c * 0.095) * w; ctx.fillStyle = ['#7a2a3a', '#2a4a7a', '#2a6a4a', '#7a2a3a'][c]; ctx.fillRect(cx0, cy0 - 0.045 * h, 0.088 * w, 0.04 * h); ctx.fillStyle = '#0c1030'; ctx.fillRect(cx0, cy0 - 0.005 * h, 0.088 * w, 0.006 * h); ctx.fillStyle = rgba('#e8f0ff', 0.9); ctx.fillRect(cx0 - 0.002 * w, cy0 - 0.049 * h, 0.092 * w, 0.006 * h);
        for (let k = 0; k < 4; k++) { const wx = cx0 + (0.008 + k * 0.02) * w; ctx.fillStyle = '#ffd890'; ctx.fillRect(wx, cy0 - 0.037 * h, 0.014 * w, 0.017 * h); ctx.globalCompositeOperation = 'lighter'; glow(ctx, wx + 0.007 * w, cy0 - 0.028 * h, 0.03 * w, WARM, 0.55); ctx.globalCompositeOperation = 'source-over'; if (inF(wx + 0.007 * w)) winLit++; }
      }
      ctx.restore();
    }
    /* Waldband */
    ctx.fillStyle = '#16264e'; m.pines.forEach(q => { const x = X(q.x), b = Y(0.66), hh = q.h * h, ww = q.w * w; ctx.beginPath(); ctx.moveTo(x, b - hh); ctx.lineTo(x + ww, b); ctx.lineTo(x - ww, b); ctx.closePath(); ctx.fill(); }); ctx.fillStyle = rgba('#dceaff', 0.5); m.pines.forEach(q => { const x = X(q.x), b = Y(0.66), hh = q.h * h; ctx.beginPath(); ctx.moveTo(x, b - hh); ctx.lineTo(x + q.w * w * 0.5, b - hh * 0.45); ctx.lineTo(x - q.w * w * 0.5, b - hh * 0.45); ctx.closePath(); ctx.fill(); });
    /* Boden, Teich */
    ctx.fillStyle = vgrad(ctx, Y(0.66), H, [[0, '#5a76b8'], [0.5, '#7a94d0'], [1, '#9ab4e8']]); ctx.fillRect(0, Y(0.66), W, H);
    const px0 = X(0.5), py0 = Y(0.915), prx = 0.4 * w, pry = 0.05 * h;
    ctx.fillStyle = '#c8daf8'; ctx.beginPath(); ctx.ellipse(px0, py0, prx * 1.06, pry * 1.15, 0, 0, TAU); ctx.fill();
    const ig = ctx.createLinearGradient(0, py0 - pry, 0, py0 + pry); ig.addColorStop(0, '#6aa8e8'); ig.addColorStop(1, '#2a5aa8'); ctx.fillStyle = ig; ctx.beginPath(); ctx.ellipse(px0, py0, prx, pry, 0, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'lighter'; const ref = ctx.createLinearGradient(0, py0 - pry, 0, py0); ref.addColorStop(0, rgba('#5af0c0', 0.35 * aurK * aurAmt)); ref.addColorStop(1, rgba('#7a5af0', 0.1)); ctx.fillStyle = ref; ctx.beginPath(); ctx.ellipse(px0, py0, prx, pry, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = rgba('#ffffff', 0.25); ctx.lineWidth = 1.4 * u; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.ellipse(px0 + 0.02 * w * i - 0.06 * w, py0, prx * (0.3 + 0.1 * i), pry * (0.3 + 0.1 * i), 0, 0.2, 2.2); ctx.stroke(); }
    ctx.globalCompositeOperation = 'source-over';
    /* Schlittschuhlaeufer mit Bogenspuren (Lissajous, ganzzahlig) */
    let skN = 0;
    m.skaters.forEach(k => {
      const pos = q => ({ x: X(k.cx) + Math.sin(TAU * (k.k * q + k.ph)) * k.ax * w, y: Y(0.915) + Math.sin(TAU * (2 * k.k * q + k.ph * 2)) * k.ay * h * 0.8 });
      ctx.strokeStyle = rgba('#ffffff', 0.55); ctx.lineWidth = 2 * u; ctx.beginPath(); for (let j = 0; j <= 40; j++) { const q = pos(ph - j * 0.006); if (j) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); } ctx.stroke();
      const c = pos(ph), n = pos(ph + 0.004), dir = Math.sign(n.x - c.x) || 1, ph2 = Math.sin(TAU * (12 * ph + k.ph)), hh = 0.085 * h;
      ctx.fillStyle = '#0a1030'; ctx.strokeStyle = '#0a1030'; ctx.lineWidth = hh * 0.1;
      ctx.beginPath(); ctx.moveTo(c.x, c.y - hh * 0.38); ctx.lineTo(c.x - dir * hh * 0.18 - ph2 * hh * 0.08, c.y); ctx.moveTo(c.x, c.y - hh * 0.38); ctx.lineTo(c.x + dir * hh * 0.2 + ph2 * hh * 0.08, c.y - hh * 0.02); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(c.x, c.y - hh * 0.58, hh * 0.13, hh * 0.22, dir * 0.15, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(c.x, c.y - hh * 0.9, hh * 0.1, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(c.x - hh * 0.1, c.y - hh * 0.65); ctx.lineTo(c.x - dir * hh * 0.5, c.y - hh * 0.6 + ph2 * hh * 0.06); ctx.moveTo(c.x + hh * 0.1, c.y - hh * 0.65); ctx.lineTo(c.x + dir * hh * 0.5, c.y - hh * 0.75); ctx.stroke();
      ctx.strokeStyle = k.col; ctx.lineWidth = hh * 0.07; ctx.beginPath(); ctx.moveTo(c.x - dir * hh * 0.1, c.y - hh * 0.8); ctx.quadraticCurveTo(c.x - dir * hh * 0.4, c.y - hh * 0.78, c.x - dir * hh * 0.5, c.y - hh * 0.62 + ph2 * hh * 0.05); ctx.stroke();
      if (c.x > 0 && c.x < W) skN++;
    });
    /* Haeuser am Hang: Fenster (Geschichte), Rauch */
    m.houses.forEach((hs, hi) => {
      const hx = X(hs.x), hw = hs.w * w * hs.sc, hh = hs.h * h * hs.sc, by = Y(hs.y);
      ctx.fillStyle = rgba('#0a1030', 0.3); ctx.beginPath(); ctx.ellipse(hx + hw / 2, by + 0.004 * h, hw * 0.6, 0.008 * h, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = hs.col; ctx.fillRect(hx, by - hh, hw, hh);
      ctx.fillStyle = '#2a1a30'; ctx.beginPath(); ctx.moveTo(hx - hw * 0.08, by - hh); ctx.lineTo(hx + hw / 2, by - hh - hs.roof * h * hs.sc); ctx.lineTo(hx + hw * 1.08, by - hh); ctx.closePath(); ctx.fill();
      ctx.fillStyle = rgba('#f0f6ff', 0.96); ctx.beginPath(); ctx.moveTo(hx - hw * 0.1, by - hh + 0.002 * h); ctx.lineTo(hx + hw / 2, by - hh - hs.roof * h * hs.sc - 0.005 * h); ctx.lineTo(hx + hw * 1.1, by - hh + 0.002 * h); ctx.lineTo(hx + hw * 0.9, by - hh - 0.004 * h); ctx.lineTo(hx + hw / 2, by - hh - hs.roof * h * hs.sc + 0.012 * h * hs.sc); ctx.lineTo(hx + hw * 0.1, by - hh - 0.004 * h); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8f0ff'; ctx.fillRect(hx + hw * 0.7, by - hh - hs.roof * h * hs.sc * 0.7, hw * 0.1, hs.roof * h * hs.sc * 0.5); ctx.fillStyle = '#4a3a50'; ctx.fillRect(hx + hw * 0.7, by - hh - hs.roof * h * hs.sc * 0.7 - 0.003 * h, hw * 0.1, 0.004 * h);
      hs.wins.forEach(wn => { const ww = hw * 0.18, wh = hh * 0.34, x0 = hx + hw * (0.12 + wn.k * 0.3), y0 = by - hh * 0.65, on = lv(wn.th * (hi % 2 ? 1 : 0.8), 0.8) * (0.88 + 0.12 * Math.sin(TAU * (2 * ph + wn.tw))); ctx.fillStyle = mix('#1a2450', '#ffcf7a', clamp(on, 0, 1)); ctx.fillRect(x0, y0, ww, wh); if (on > 0.2) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, x0 + ww / 2, y0 + wh / 2, ww * 2.2, WARM, 0.5 * on); ctx.globalCompositeOperation = 'source-over'; winLit++; } ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 1.4 * u; ctx.strokeRect(x0, y0, ww, wh); });
      if (hs.smoke) { const on = lv(3 + hi * 0.7, 1.5); ctx.globalCompositeOperation = 'lighter'; for (let j = 0; j < 4; j++) { const c = m.chims[(hi * 4 + j) % 12], q = fract(ph * (1 + (hi % 2)) + c.ph + j / 4), x = hx + hw * 0.75 + (0.02 * q + 0.012 * Math.sin(TAU * (ph + c.ph) * 1 + q * 6)) * w * (1 + c.dx), y = by - hh - hs.roof * h * hs.sc * 0.8 - q * 0.1 * h, a = Math.sin(Math.PI * q) * 0.5 * on; if (a > 0.1) smokeN++; glow(ctx, x, y, (0.012 + 0.03 * q) * w * c.s, '#d0daf4', a); } ctx.globalCompositeOperation = 'source-over'; }
    });
    /* Schnee-Vordergrund: angeschnittene Tannen links und rechts */
    m.fgTrees.forEach((tr0, i) => {
      const bx = X(tr0.x), by = Y(1.02), hh = tr0.h * h, ww = tr0.w * w, sw = Math.sin(TAU * (ph + i * 0.3)) * 0.004 * w;
      for (let k = 0; k < tr0.tiers; k++) { const q = k / tr0.tiers, y1 = by - hh * q, y0 = by - hh * (q + 0.22), half = ww * (1 - q) * 0.55 + 0.02 * w, tipx = bx + sw * (q + 0.3); ctx.fillStyle = mix('#0e2a4a', '#0a1a38', q); ctx.beginPath(); ctx.moveTo(tipx, y0); ctx.lineTo(bx + half, y1); ctx.lineTo(bx - half, y1); ctx.closePath(); ctx.fill(); ctx.fillStyle = rgba('#f0f6ff', 0.95); ctx.beginPath(); ctx.moveTo(tipx, y0); ctx.lineTo(bx + half * 0.55, y0 + (y1 - y0) * 0.55); ctx.lineTo(bx + half * 0.2, y0 + (y1 - y0) * 0.5); ctx.lineTo(bx, y0 + (y1 - y0) * 0.68); ctx.lineTo(bx - half * 0.3, y0 + (y1 - y0) * 0.5); ctx.lineTo(bx - half * 0.55, y0 + (y1 - y0) * 0.58); ctx.closePath(); ctx.fill(); }
    });
    ctx.fillStyle = '#aec4f0'; ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, Y(0.95)); ctx.quadraticCurveTo(X(0.5), Y(0.92), W, Y(0.96)); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    ctx.globalCompositeOperation = 'lighter'; for (let i = 0; i < 30; i++) { const q = Math.sin(TAU * (3 * ph + i * 0.37)) ** 2; if (q < 0.55) continue; glow(ctx, X(((i * 0.381) % 1)), Y(0.72 + ((i * 0.713) % 1) * 0.27), 0.012 * w, '#ffffff', 0.8 * q); } ctx.globalCompositeOperation = 'source-over';
    /* Schnee */
    const nF = Math.round(m.flakes.length * clamp(+p.snow, 0, 1));
    m.flakes.slice(0, nF).forEach(f => { const y = Y(-0.05) + fract(f.y + f.k * ph) * (h * 1.1), x = X(f.x) + Math.sin(TAU * (f.n * ph + f.ph)) * (5 + 22 * f.z) * u, r = (1.2 + 5.5 * Math.pow(f.z, 2.6)) * u; if (x < 0 || x > W || y < 0 || y > H) return; flakesN++; if (f.z > 0.82) { glow(ctx, x, y, r * 2.2, '#ffffff', 0.7); return; } ctx.globalAlpha = clamp(0.4 + 0.6 * f.z, 0, 1); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; });
    ctx.restore();
    D.writeStats({ story: story ? 1 : 0, storyTime: Math.round(s * 100) / 100, windowsLit: winLit, smokePuffs: smokeN, skaters: skN, trainX, auroraBands: aurN, stars: starsN, snowflakes: flakesN, shootingStar: shoot > 0 ? 1 : 0 });
  }

  L.reg('wintervillage', {
    circle: true,
    label: 'Winterdorf', code: 'WD', thumbSeed: 3,
    params: [
      { k: 'aurora', label: 'Polarlicht', min: 0, max: 1, step: 0.01, def: 0.85 },
      { k: 'snow', label: 'Schneefall', min: 0, max: 1, step: 0.01, def: 0.8 },
      { k: 'story', label: 'Geschichte', type: 'txt', max: 1, def: '', hidden: true }
    ],
    build, draw,
    info(m, p) { return p.story === '1' ? tr('Geschichte 20 s') : tr('Schleife {n} s', { n: L.PERIOD }); }
  });
})(typeof self !== 'undefined' ? self : this);
