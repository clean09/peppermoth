'use strict';
/* i18n-done (Stufe 16): Erzeuger- und Reglernamen als Daten (Schluessel) auf Deutsch, englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16 (Runde 8): Erzeuger "Weihnachtsmarkt" (id 'xmasmarket'). Meldet sich ueber DotMakers.register an (Hilfen: makeloop.js, makeland.js).

   Gemalter Marktplatz in der blauen Stunde bei Schneefall: vorn angeschnitten eine Bude mit gestreiftem Dach, Lichterkette und dampfenden Tassen, in der Mitte ein grosser
   geschmueckter Baum mit Stern, dahinter eine Budenreihe, ein Riesenrad, Fachwerkhaeuser mit leuchtenden Fenstern, ein Kirchturm mit Uhr, Menschen als Schattenrisse,
   Lichtergirlanden quer ueber den Platz, Schnee in drei Tiefen. Ebenen mit eigener Bewegung: Sterne, Riesenrad, Uhrzeiger, Menschen, Girlanden, Dampf, Baum und Lichter,
   Schneefall (drei Tiefen), Funkeln der Lichter. Schleife 8 oder 12 s: alles mit ganzzahligen Umlaeufen.
   Geschichte (versteckter Regler story = '1'): einmalig ueber 20 s (t 0 bis 20): dunkler Platz in der Daemmerung, dann gehen nacheinander Fenster, Budenlichter und Girlanden
   an (1,5 bis 12 s), die Lichterkette am Baum laeuft von unten nach oben (11 bis 14 s), der Stern zuendet bei 14 s, danach volles Leuchten. Ohne story laeuft die Schleife
   im Endzustand der Geschichte; nach 20 s bleibt der Endzustand (die Bewegung der Schleife laeuft aus t weiter, darum kein Sprung am Uebergang). */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const M = root.DotMakers || (typeof require !== 'undefined' ? require('./makers.js') : null);
  const L = root.DotMakeLoop || (typeof require !== 'undefined' ? require('./makeloop.js') : null);
  const D = root.DotMakeLand || (typeof require !== 'undefined' ? require('./makeland.js') : null);
  if (!M || !L || !D) return;
  const { TAU, clamp, lerp, mix, rgba, fract, glow, vgrad, sm } = L;
  const STORY = 20;
  const ramp = (s, a, d) => clamp((s - a) / (d || 0.6), 0, 1);   /* Einblenden ab Zeitpunkt a ueber d Sekunden */
  const WARM = '#ffb45a', HOT = '#ffe2a0';

  function build(p, seed, W, H) {
    const R = M.rng(seed * 8123 + 11), stars = [], houses = [], stalls = [], people = [], garlands = [], ornaments = [], chain = [], flakes = [], gond = [], awning = [], puffs = [], hearts = [], clouds = [];
    for (let i = 0; i < 130; i++) stars.push({ x: R(), y: R() * 0.42, r: 0.6 + R() * 1.4, ph: R(), a: 0.4 + 0.6 * R(), th: 1 + R() * 9 });
    for (let i = 0; i < 6; i++) clouds.push({ x: R(), y: 0.08 + 0.2 * R(), s: 0.12 + 0.1 * R(), ph: R() });
    let x = -0.04; const base = ['#2a3a6a', '#3a2f5a', '#2a4a5a', '#4a3552', '#2e3d66'];
    for (let i = 0; i < 8; i++) { const w0 = 0.13 + 0.05 * R(), h0 = 0.11 + 0.11 * R(), cols = 2 + Math.floor(R() * 2), rows = 2 + Math.floor(R() * 2), win = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) win.push({ c, r, th: 1.5 + 5.5 * R(), tw: R() }); houses.push({ x, w: w0, h: h0, col: base[i % base.length], roof: 0.05 + 0.04 * R(), cols, rows, win, step: R() < 0.4, chim: R() < 0.5 }); x += w0 * (0.9 + 0.1 * R()); }
    for (let i = 0; i < 6; i++) { const sx = 0.02 + i * 0.17 + 0.03 * R(); stalls.push({ x: sx, w: 0.12, col: ['#e04a4a', '#3aa86a', '#e0b030', '#4a8ae0', '#c04aa0', '#e07a3a'][i], th: 6 + 4 * R(), steam: i % 3 === 1 }); }
    for (let i = 0; i < 11; i++) people.push({ x: R(), row: R(), dir: R() < 0.5 ? -1 : 1, ph: R(), hat: R() < 0.5, kid: R() < 0.2, lantern: R() < 0.2, bag: R() < 0.4 });
    for (let g = 0; g < 3; g++) { const bulbs = []; for (let i = 0; i < 24; i++) bulbs.push({ c: ['#ffd070', '#ff6a5a', '#7adf8a', '#7ac0ff'][(i + g) % 4], ph: R() }); garlands.push({ y0: 0.3 + 0.05 * g, y1: 0.36 + 0.04 * g, sag: 0.04 + 0.02 * g, k: 1 + (g % 2), ph: R(), bulbs, th: 8 + g * 1.2 }); }
    for (let i = 0; i < 38; i++) ornaments.push({ f: 0.12 + 0.8 * R(), a: R() * 2 - 1, c: ['#ff4a4a', '#ffd23a', '#5aa8ff', '#ffffff', '#c05af0'][Math.floor(R() * 5)], r: 0.011 + 0.008 * R() });
    for (let i = 0; i < 50; i++) chain.push({ f: i / 49 });
    for (let i = 0; i < 240; i++) { const z = R(); flakes.push({ x: R(), y: R(), z, k: 1 + Math.floor(z * 2.999), ph: R(), n: 1 + Math.floor(R() * 2) }); }
    for (let i = 0; i < 12; i++) gond.push({ a: i / 12 * TAU, c: ['#ff5a6a', '#ffd23a', '#5ad0ff', '#7adf8a'][i % 4] });
    for (let i = 0; i < 16; i++) awning.push({ ph: R(), c: ['#ffd070', '#ff8a5a', '#fff0b0'][i % 3] });
    for (let i = 0; i < 18; i++) puffs.push({ m: i % 6, ph: R(), s: 0.7 + 0.6 * R(), dx: (R() - 0.5) * 0.5 });
    for (let i = 0; i < 7; i++) hearts.push({ x: 0.04 + i * 0.065, y: R(), c: ['#ff5a5a', '#e0a040', '#fff0d0'][i % 3] });
    return { W, H, stars, houses, stalls, people, garlands, ornaments, chain, flakes, gond, awning, puffs, hearts, clouds };
  }

  function draw(ctx, m, p, W, H, t, prog, env) {
    const ph = L.tph(t), st = L.stage(W, H), w = st.w, h = st.h, u = st.u, X = sx => st.x + sx * w, Y = sy => st.y + sy * h;
    const SO = D.storyOf(p, t, 15), s = SO.s, lv = D.lvOf(s);
    const night = sm(s / 9) * (1 - ramp(s, 16.5, 3.3)), lamp = sm(lv(4, 8));   /* Himmel dunkelt nach, Lampenlicht waechst */
    let lit = 0, litWin = 0, treeLit = 0, peopleN = 0, puffN = 0, flakesN = 0;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    /* Himmel: Daemmerung -> blaue Nacht */
    const top = mix('#27407a', '#0c1a4a', night), mid = mix('#4a5f9a', '#1c3470', night), low = mix('#e09a78', '#4a6aa8', night * 0.8);
    ctx.fillStyle = vgrad(ctx, 0, Y(0.62), [[0, top], [0.55, mid], [1, low]]); ctx.fillRect(0, 0, W, H);
    m.stars.forEach(q => { const a = q.a * ramp(s, q.th * 0.5, 2) * (1 - ramp(s, 17, 2.8)) * (0.5 + 0.5 * Math.sin(TAU * (ph + q.ph)) ** 2); if (a < 0.03) return; ctx.fillStyle = rgba('#ffffff', a); ctx.fillRect(X(q.x), Y(q.y), q.r * 2 * u, q.r * 2 * u); });
    m.clouds.forEach(c => { const cx = X(fract(c.x + ph) * 1.5 - 0.25); ctx.fillStyle = rgba(mix('#6a7ab0', '#2a3a6a', night), 0.35); [[-1, 0.1, 1.1, 0.4], [0, 0, 1.3, 0.5], [1, 0.1, 1, 0.38]].forEach(e => { ctx.beginPath(); ctx.ellipse(cx + e[0] * c.s * w * 0.5, Y(c.y) + e[1] * c.s * w * 0.4, e[2] * c.s * w * 0.5, e[3] * c.s * w * 0.3, 0, 0, TAU); ctx.fill(); }); });
    /* Kirchturm mit Uhr (hinter den Haeusern) */
    const tx = X(0.17), tw = 0.1 * w, ty = Y(0.2), tb = Y(0.58);
    ctx.fillStyle = mix('#3a4a7a', '#1a2448', night * 0.6); ctx.fillRect(tx - tw / 2, ty, tw, tb - ty);
    ctx.fillStyle = mix('#5a3a4a', '#2a1a3a', night * 0.6); ctx.beginPath(); ctx.moveTo(tx - tw * 0.62, ty); ctx.lineTo(tx, ty - 0.1 * h); ctx.lineTo(tx + tw * 0.62, ty); ctx.closePath(); ctx.fill();
    ctx.fillStyle = rgba('#ffffff', 0.85); ctx.beginPath(); ctx.moveTo(tx - tw * 0.62, ty); ctx.lineTo(tx - tw * 0.3, ty - 0.04 * h); ctx.lineTo(tx + tw * 0.3, ty - 0.04 * h); ctx.lineTo(tx + tw * 0.62, ty); ctx.lineTo(tx + tw * 0.4, ty - 0.012 * h); ctx.lineTo(tx - tw * 0.4, ty - 0.012 * h); ctx.closePath(); ctx.fill();
    const cy = ty + 0.07 * h, cr = tw * 0.32, cl = lv(2.5, 1);
    ctx.fillStyle = mix('#2a3050', '#fff4d0', cl); ctx.beginPath(); ctx.arc(tx, cy, cr, 0, TAU); ctx.fill(); ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 2.5 * u; ctx.stroke();
    ctx.strokeStyle = '#2a1a10'; ctx.lineWidth = 2.2 * u; ctx.beginPath(); const hr = -TAU * (4 / 12 + 0.004 * Math.sin(TAU * ph)), mr = -TAU * ph; ctx.moveTo(tx, cy); ctx.lineTo(tx + Math.sin(hr) * cr * 0.5, cy - Math.cos(hr) * cr * 0.5); ctx.moveTo(tx, cy); ctx.lineTo(tx + Math.sin(mr) * cr * 0.8, cy - Math.cos(mr) * cr * 0.8); ctx.stroke();
    for (let i = 0; i < 12; i++) { const a = i * TAU / 12; ctx.fillStyle = '#3a2a1a'; ctx.fillRect(tx + Math.sin(a) * cr * 0.88 - 1.2 * u, cy - Math.cos(a) * cr * 0.88 - 1.2 * u, 2.4 * u, 2.4 * u); }
    ctx.globalCompositeOperation = 'lighter'; glow(ctx, tx, cy, cr * 2.2, HOT, 0.4 * cl); ctx.globalCompositeOperation = 'source-over'; if (cl > 0.5) lit++;
    /* Riesenrad (hinter den Haeusern): Felge, Speichen, Gondeln bleiben aufrecht, Felgenlichter laufen an */
    const wx = X(0.8), wy = Y(0.37), wr = 0.2 * w, wa = TAU * ph;
    ctx.strokeStyle = mix('#8a9ad0', '#5a6a9a', night * 0.5); ctx.lineWidth = 3.4 * u; ctx.beginPath(); ctx.arc(wx, wy, wr, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.arc(wx, wy, wr * 0.55, 0, TAU); ctx.stroke();
    for (let i = 0; i < 12; i++) { const a = wa + i * TAU / 12; ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(wx + Math.cos(a) * wr, wy + Math.sin(a) * wr); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(wx - 0.08 * w, Y(0.58)); ctx.moveTo(wx, wy); ctx.lineTo(wx + 0.08 * w, Y(0.58)); ctx.stroke();
    let wheelLit = 0;
    for (let i = 0; i < 36; i++) { const a = wa + i * TAU / 36, on = lv(9 + i * 0.08, 0.4); if (on < 0.05) continue; const bx = wx + Math.cos(a) * wr, by = wy + Math.sin(a) * wr; ctx.globalCompositeOperation = 'lighter'; glow(ctx, bx, by, 0.02 * w, i % 2 ? '#ffe0a0' : '#ff9a6a', 0.9 * on * (0.7 + 0.3 * Math.sin(TAU * (2 * ph + i / 6)))); wheelLit++; }
    ctx.globalCompositeOperation = 'source-over';
    m.gond.forEach(g => { const a = wa + g.a, bx = wx + Math.cos(a) * wr, by = wy + Math.sin(a) * wr; ctx.strokeStyle = '#2a3458'; ctx.lineWidth = 2 * u; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by + 0.02 * w); ctx.stroke(); ctx.fillStyle = mix(g.c, '#1a2040', 0.45 * (1 - lamp)); ctx.fillRect(bx - 0.016 * w, by + 0.02 * w, 0.032 * w, 0.022 * w); ctx.fillStyle = rgba(HOT, 0.9 * lamp); ctx.fillRect(bx - 0.008 * w, by + 0.025 * w, 0.016 * w, 0.01 * w); });
    lit += wheelLit;
    /* Fachwerkhaeuser mit Fenstern, Daechern, Schnee */
    const gy = Y(0.585);
    m.houses.forEach(hs => {
      const hx = X(hs.x), hw = hs.w * w, hh = hs.h * h, top = gy - hh;
      ctx.fillStyle = mix(hs.col, '#05081a', 0.3 * (1 - lamp) + 0.15); ctx.fillRect(hx, top, hw, hh);
      ctx.strokeStyle = rgba('#1a1020', 0.7); ctx.lineWidth = 2.4 * u; ctx.beginPath(); ctx.moveTo(hx, top + hh * 0.5); ctx.lineTo(hx + hw, top + hh * 0.5); for (let c = 0; c <= hs.cols; c++) { ctx.moveTo(hx + c * hw / hs.cols, top); ctx.lineTo(hx + c * hw / hs.cols, gy); } ctx.moveTo(hx, top); ctx.lineTo(hx + hw / hs.cols, top + hh * 0.5); ctx.moveTo(hx + hw, top); ctx.lineTo(hx + hw - hw / hs.cols, top + hh * 0.5); ctx.stroke();
      ctx.fillStyle = mix('#5a3040', '#1a1030', 0.4); ctx.beginPath(); ctx.moveTo(hx - 0.01 * w, top); ctx.lineTo(hx + hw / 2, top - hs.roof * h); ctx.lineTo(hx + hw + 0.01 * w, top); ctx.closePath(); ctx.fill();
      ctx.fillStyle = rgba('#e8f0ff', 0.92); ctx.beginPath(); ctx.moveTo(hx - 0.012 * w, top + 0.002 * h); ctx.lineTo(hx + hw / 2, top - hs.roof * h - 0.006 * h); ctx.lineTo(hx + hw + 0.012 * w, top + 0.002 * h); ctx.lineTo(hx + hw * 0.86, top - 0.004 * h); ctx.lineTo(hx + hw / 2, top - hs.roof * h + 0.012 * h); ctx.lineTo(hx + hw * 0.14, top - 0.004 * h); ctx.closePath(); ctx.fill();
      hs.win.forEach(wn => {
        const cw = hw / hs.cols, rh = hh / hs.rows, x0 = hx + wn.c * cw + cw * 0.22, y0 = top + wn.r * rh + rh * 0.2 + (wn.r === 0 ? 0 : 0), ww = cw * 0.56, wh = rh * 0.52, on = lv(wn.th, 0.7) * (0.85 + 0.15 * Math.sin(TAU * (2 * ph + wn.tw)));
        ctx.fillStyle = mix('#1a2448', '#ffcf7a', clamp(on, 0, 1)); ctx.fillRect(x0, y0, ww, wh);
        if (on > 0.2) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, x0 + ww / 2, y0 + wh / 2, ww * 1.5, WARM, 0.55 * on); ctx.globalCompositeOperation = 'source-over'; litWin++; }
        ctx.strokeStyle = '#2a1a10'; ctx.lineWidth = 1.6 * u; ctx.strokeRect(x0, y0, ww, wh); ctx.beginPath(); ctx.moveTo(x0 + ww / 2, y0); ctx.lineTo(x0 + ww / 2, y0 + wh); ctx.moveTo(x0, y0 + wh / 2); ctx.lineTo(x0 + ww, y0 + wh / 2); ctx.stroke();
        ctx.fillStyle = rgba('#e8f0ff', 0.85); ctx.fillRect(x0 - 2 * u, y0 + wh, ww + 4 * u, 2.4 * u);
      });
    });
    lit += litWin;
    /* Boden: Schnee mit Lichtpfuetzen */
    ctx.fillStyle = vgrad(ctx, gy, H, [[0, mix('#3a4c84', '#2a3a70', night)], [0.45, mix('#5a70a8', '#3a4f8a', night)], [1, mix('#7a90c4', '#566ca6', night)]]); ctx.fillRect(0, gy, W, H - gy);
    ctx.globalCompositeOperation = 'lighter';
    m.stalls.forEach(sl => { const on = lv(sl.th, 1); if (on > 0.02) { ctx.save(); ctx.translate(X(sl.x + sl.w / 2), Y(0.66)); ctx.scale(1, 0.25); glow(ctx, 0, 0, w * 0.2, WARM, 0.45 * on); ctx.restore(); } });
    ctx.globalCompositeOperation = 'source-over';
    /* Budenreihe hinten */
    let stallBulbs = 0;
    m.stalls.forEach(sl => {
      const bx = X(sl.x), bw = sl.w * w, by = Y(0.585), on = lv(sl.th, 1);
      ctx.fillStyle = mix('#2a1a20', '#7a4a30', on * 0.7); ctx.fillRect(bx + bw * 0.06, by - 0.05 * h, bw * 0.88, 0.05 * h);
      ctx.fillStyle = mix(mix(sl.col, '#101830', 0.5), sl.col, on * 0.9); ctx.beginPath(); ctx.moveTo(bx, by - 0.05 * h); ctx.lineTo(bx + bw / 2, by - 0.085 * h); ctx.lineTo(bx + bw, by - 0.05 * h); ctx.closePath(); ctx.fill();
      ctx.fillStyle = rgba('#e8f0ff', 0.9); ctx.beginPath(); ctx.moveTo(bx - 0.004 * w, by - 0.0505 * h); ctx.lineTo(bx + bw / 2, by - 0.089 * h); ctx.lineTo(bx + bw + 0.004 * w, by - 0.0505 * h); ctx.lineTo(bx + bw / 2, by - 0.078 * h); ctx.closePath(); ctx.fill();
      if (on > 0.05) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, bx + bw / 2, by - 0.025 * h, bw * 0.55, HOT, 0.75 * on); for (let i = 0; i < 6; i++) { glow(ctx, bx + bw * (0.1 + i * 0.16), by - 0.049 * h, 0.012 * w, i % 2 ? '#ffd070' : '#ff7a5a', 0.9 * on); stallBulbs++; } ctx.globalCompositeOperation = 'source-over'; }
    });
    lit += stallBulbs;
    /* Menschen (hinten) */
    const person = q => {
      const dep = lerp(0.62, 0.8, q.row), sc = lerp(0.55, 1.15, q.row), x = X(fract(q.x + q.dir * ph * (1) / 1) * 1.25 - 0.12), y = Y(dep + 0.04), hgt = 0.1 * h * sc * (q.kid ? 0.65 : 1), wk = Math.sin(TAU * (8 * ph + q.ph));
      if (x > -0.05 * w && x < 1.05 * w + st.x) peopleN++;
      ctx.fillStyle = '#0a1024'; ctx.strokeStyle = '#0a1024'; ctx.lineWidth = hgt * 0.1;
      ctx.beginPath(); ctx.moveTo(x - hgt * 0.1, y - hgt * 0.38); ctx.lineTo(x - hgt * 0.1 + wk * hgt * 0.12 * q.dir, y); ctx.moveTo(x + hgt * 0.1, y - hgt * 0.38); ctx.lineTo(x + hgt * 0.1 - wk * hgt * 0.12 * q.dir, y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - hgt * 0.17, y - hgt * 0.36); ctx.quadraticCurveTo(x - hgt * 0.2, y - hgt * 0.7, x - hgt * 0.08, y - hgt * 0.78); ctx.lineTo(x + hgt * 0.08, y - hgt * 0.78); ctx.quadraticCurveTo(x + hgt * 0.2, y - hgt * 0.7, x + hgt * 0.17, y - hgt * 0.36); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(x, y - hgt * 0.88, hgt * 0.1, 0, TAU); ctx.fill(); if (q.hat) { ctx.fillRect(x - hgt * 0.115, y - hgt * 0.95, hgt * 0.23, hgt * 0.05); ctx.fillStyle = rgba('#ff6a5a', 0.9); ctx.fillRect(x - hgt * 0.115, y - hgt * 0.96, hgt * 0.23, hgt * 0.025); }
      if (q.bag) { ctx.fillStyle = '#0a1024'; ctx.fillRect(x + q.dir * hgt * 0.17, y - hgt * 0.5, hgt * 0.1, hgt * 0.16); }
      ctx.globalCompositeOperation = 'lighter'; glow(ctx, x, y - hgt * 0.5, hgt * 0.7, WARM, 0.12 * lamp); if (q.lantern) glow(ctx, x + q.dir * hgt * 0.3, y - hgt * 0.4, hgt * 0.25, '#ffc060', 0.9 * lamp); ctx.globalCompositeOperation = 'source-over';
    };
    const nPeople = Math.round(3 + 8 * clamp(+p.crowd, 0, 1)), nFlakes = Math.round(m.flakes.length * clamp(+p.snow, 0, 1)), crowd = m.people.slice(0, nPeople);
    crowd.filter(q => q.row < 0.45).forEach(person);
    /* Tisch-Dampf siehe unten; grosser Baum in der Mitte */
    const cx = X(0.62), baseY = Y(0.88), th = 0.5 * h, sway = Math.sin(TAU * ph) * 0.004 * w;
    ctx.globalCompositeOperation = 'lighter'; glow(ctx, cx, baseY - th * 0.4, w * 0.35, '#ffa850', 0.18 * lamp); ctx.globalCompositeOperation = 'source-over';
    const hwAt = f => (1 - f) * 0.2 * w + 0.012 * w;
    for (let k = 0; k < 4; k++) {
      const f0 = k * 0.2, f1 = f0 + 0.42, yb = baseY - f0 * th, yt = baseY - Math.min(1, f1) * th, hw = hwAt(f0 * 1.05);
      ctx.fillStyle = mix('#0e3a2c', '#0a2a22', k * 0.2); ctx.beginPath(); ctx.moveTo(cx + sway * (1 - f0), yt); ctx.lineTo(cx + hw, yb); ctx.lineTo(cx - hw, yb); ctx.closePath(); ctx.fill();
      ctx.fillStyle = rgba('#2a8a5a', 0.55); ctx.beginPath(); ctx.moveTo(cx + sway * (1 - f0), yt); ctx.lineTo(cx - hw * 0.1, yb); ctx.lineTo(cx - hw, yb); ctx.closePath(); ctx.fill();
      ctx.fillStyle = rgba('#e8f0ff', 0.9); for (let i = 0; i < 6; i++) { const sx2 = cx - hw + i * hw / 3 + hw / 6; ctx.beginPath(); ctx.ellipse(sx2, yb - 2 * u, hw / 6.5, 0.007 * h, 0, 0, TAU); ctx.fill(); }
    }
    ctx.fillStyle = '#3a2418'; ctx.fillRect(cx - 0.02 * w, baseY, 0.04 * w, 0.04 * h);
    ctx.fillStyle = '#7a1a2a'; ctx.fillRect(cx - 0.06 * w, baseY + 0.03 * h, 0.12 * w, 0.03 * h); ctx.fillStyle = rgba('#e8f0ff', 0.95); ctx.fillRect(cx - 0.065 * w, baseY + 0.028 * h, 0.13 * w, 0.01 * h);
    const chainF = ramp(s, 11, 3) * (1 - ramp(s, 16, 3.6));
    m.ornaments.forEach(o => { const y = baseY - o.f * th * 0.9, x = cx + o.a * hwAt(o.f) * 0.85; ctx.fillStyle = o.c; ctx.beginPath(); ctx.arc(x, y, o.r * w, 0, TAU); ctx.fill(); ctx.fillStyle = rgba('#ffffff', 0.7); ctx.beginPath(); ctx.arc(x - o.r * w * 0.3, y - o.r * w * 0.3, o.r * w * 0.3, 0, TAU); ctx.fill(); if (chainF > 0.99) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, x, y, o.r * w * 2.5, o.c, 0.35); ctx.globalCompositeOperation = 'source-over'; } });
    m.chain.forEach((c, i) => {
      const f = 0.06 + c.f * 0.86, y = baseY - f * th, x = cx + Math.sin(f * 21) * hwAt(f) * 0.9;
      if (chainF <= 0 || f - 0.06 > chainF * 0.86 + 0.001) return;
      const tw = 0.75 + 0.25 * Math.sin(TAU * (2 * ph + i * 0.37)), head = chainF < 1 && f - 0.06 > chainF * 0.86 - 0.06 ? 1.6 : 1;
      ctx.globalCompositeOperation = 'lighter'; glow(ctx, x, y, 0.024 * w * head, i % 3 ? '#ffd070' : '#ff8a6a', 0.95 * tw); ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#fff4c8'; ctx.beginPath(); ctx.arc(x, y, 0.005 * w, 0, TAU); ctx.fill(); treeLit++;
    });
    const sa = ramp(s, 14, 0.5) * (1 - ramp(s, 15.6, 0.5)), sy = baseY - th - 0.012 * h, flash = s >= 14 && s < 15 ? 1 - (s - 14) : 0;
    ctx.fillStyle = mix('#6a5a2a', '#fff0a0', sa); ctx.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.014 * w : 0.034 * w, a = -Math.PI / 2 + i * Math.PI / 5; ctx.lineTo(cx + sway * 0.1 + Math.cos(a) * r, sy + Math.sin(a) * r); } ctx.closePath(); ctx.fill();
    if (sa > 0.05) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, cx, sy, w * (0.1 + 0.12 * flash), '#fff0b0', 0.9 * sa); glow(ctx, cx, sy, w * 0.04, '#ffffff', sa); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4 + TAU * ph * 0.25; ctx.strokeStyle = rgba('#fff4c8', 0.5 * sa); ctx.lineWidth = 1.5 * u; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * 0.09 * w, sy + Math.sin(a) * 0.09 * w); ctx.lineTo(cx - Math.cos(a) * 0.09 * w, sy - Math.sin(a) * 0.09 * w); ctx.stroke(); } ctx.globalCompositeOperation = 'source-over'; lit++; }
    lit += treeLit;
    crowd.filter(q => q.row >= 0.45).forEach(person);
    /* Girlanden quer ueber den Platz, schwingen leicht, laufen nacheinander an */
    let garBulbs = 0;
    m.garlands.forEach(g => {
      const pt = q => ({ x: X(-0.02 + 1.04 * q), y: lerp(Y(g.y0), Y(g.y1), q) + Math.sin(q * Math.PI) * (g.sag + 0.008 * Math.sin(TAU * (g.k * ph + g.ph))) * h });
      ctx.strokeStyle = rgba('#1a1020', 0.9); ctx.lineWidth = 2 * u; ctx.beginPath(); for (let i = 0; i <= 30; i++) { const q = pt(i / 30); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); } ctx.stroke();
      g.bulbs.forEach((b, i) => { const q = pt((i + 0.5) / g.bulbs.length), on = lv(g.th + i * 0.06, 0.4) * (0.75 + 0.25 * Math.sin(TAU * (2 * ph + b.ph))); ctx.fillStyle = mix('#2a2a3a', b.c, clamp(on, 0, 1)); ctx.beginPath(); ctx.arc(q.x, q.y + 3 * u, 0.0075 * w, 0, TAU); ctx.fill(); if (on > 0.1) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, q.x, q.y + 3 * u, 0.03 * w, b.c, 0.85 * on); ctx.globalCompositeOperation = 'source-over'; garBulbs++; } });
    });
    lit += garBulbs;
    /* Vordergrund: angeschnittene Bude links mit gestreiftem Dach, Lichterkette, Tassen und Dampf */
    const fx0 = X(-0.06), fw = 0.56 * w, fy0 = Y(0.7), fy1 = Y(0.77), on0 = lv(6.5, 1.2);
    ctx.fillStyle = mix('#1a1018', '#5a2a20', on0); ctx.fillRect(fx0, fy1, fw, H - fy1);
    ctx.fillStyle = mix('#0a0810', '#3a1a14', on0); ctx.fillRect(fx0 + fw * 0.04, fy1, fw * 0.92, 0.12 * h);
    m.hearts.forEach(q => { const x = fx0 + 0.04 * w + q.x * w * 0.9, y = fy1 + 0.02 * h + q.y * 0.07 * h + Math.sin(TAU * (ph + q.x * 3)) * 0.003 * h; ctx.strokeStyle = '#d8b070'; ctx.lineWidth = 1.5 * u; ctx.beginPath(); ctx.moveTo(x, fy1); ctx.lineTo(x, y); ctx.stroke(); ctx.fillStyle = mix('#2a1a20', q.c, on0); ctx.beginPath(); ctx.arc(x - 0.008 * w, y + 0.006 * h, 0.011 * w, 0, TAU); ctx.arc(x + 0.008 * w, y + 0.006 * h, 0.011 * w, 0, TAU); ctx.moveTo(x - 0.019 * w, y + 0.01 * h); ctx.lineTo(x, y + 0.03 * h); ctx.lineTo(x + 0.019 * w, y + 0.01 * h); ctx.fill(); if (on0 > 0.3) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, x, y + 0.012 * h, 0.03 * w, WARM, 0.3 * on0); ctx.globalCompositeOperation = 'source-over'; } });
    ctx.globalCompositeOperation = 'lighter'; glow(ctx, fx0 + fw * 0.5, fy1 + 0.07 * h, fw * 0.6, '#ff9a4a', 0.55 * on0); ctx.globalCompositeOperation = 'source-over';
    const stripes = 14, sw = fw / stripes;
    for (let i = 0; i < stripes; i++) { ctx.fillStyle = mix(i % 2 ? '#8a8aa8' : '#7a1a2a', i % 2 ? '#f4f0f0' : '#e0384a', 0.25 + 0.5 * lamp + 0.25 * on0); ctx.beginPath(); ctx.moveTo(fx0 + i * sw, fy0 - 0.02 * h + 0.0 * i); ctx.lineTo(fx0 + (i + 1) * sw, fy0 - 0.02 * h); ctx.lineTo(fx0 + (i + 1) * sw, fy1 - 0.004 * h); ctx.quadraticCurveTo(fx0 + (i + 0.5) * sw, fy1 + 0.028 * h, fx0 + i * sw, fy1 - 0.004 * h); ctx.closePath(); ctx.fill(); }
    ctx.fillStyle = mix('#8a98c0', '#f4f8ff', 0.6); ctx.beginPath(); ctx.moveTo(fx0, fy0 - 0.02 * h); ctx.lineTo(fx0 + fw, fy0 - 0.02 * h); ctx.lineTo(fx0 + fw * 1.02, fy0 - 0.045 * h); ctx.lineTo(fx0 - 0.02 * w, fy0 - 0.05 * h); ctx.closePath(); ctx.fill();
    for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.ellipse(fx0 + (i + 0.5) * fw / 9, fy0 - 0.048 * h, fw / 20, 0.012 * h, 0, 0, TAU); ctx.fill(); }
    let awN = 0; m.awning.forEach((a, i) => { const x = fx0 + (i + 0.5) * fw / m.awning.length, y = fy1 + 0.026 * h * Math.sin(Math.PI * ((i + 0.5) % 1)) + 0.012 * h, on = lv(6 + i * 0.1, 0.5) * (0.75 + 0.25 * Math.sin(TAU * (3 * ph + a.ph))); if (on < 0.05) return; ctx.globalCompositeOperation = 'lighter'; glow(ctx, x, y + 0.008 * h, 0.04 * w, a.c, 0.95 * on); ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#fff6d0'; ctx.beginPath(); ctx.arc(x, y + 0.008 * h, 0.006 * w, 0, TAU); ctx.fill(); awN++; });
    lit += awN;
    const cy1 = Y(0.9); ctx.fillStyle = '#5a3a24'; ctx.fillRect(fx0, cy1, fw, 0.03 * h); ctx.fillStyle = '#8a5a34'; ctx.fillRect(fx0, cy1, fw, 0.008 * h); ctx.fillStyle = '#2a1810'; ctx.fillRect(fx0, cy1 + 0.03 * h, fw, H); ctx.fillStyle = rgba('#e8f0ff', 0.95); ctx.fillRect(fx0, cy1 - 0.006 * h, fw * 0.5, 0.008 * h);
    const mugs = [0.14, 0.3, 0.44, 0.58, 0.72, 0.86];
    mugs.forEach((q, i) => { const x = fx0 + fw * q, y = cy1; ctx.fillStyle = ['#d8503a', '#f0e0c0', '#3a7ad0'][i % 3]; ctx.fillRect(x - 0.022 * w, y - 0.046 * h, 0.044 * w, 0.046 * h); ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 3 * u; ctx.beginPath(); ctx.arc(x + 0.026 * w, y - 0.026 * h, 0.014 * w, -1.2, 1.2); ctx.stroke(); ctx.fillStyle = '#a02a1a'; ctx.fillRect(x - 0.019 * w, y - 0.043 * h, 0.038 * w, 0.008 * h); });
    ctx.globalCompositeOperation = 'lighter';
    m.puffs.forEach(pf => { const q = fract(ph * (1 + (pf.m % 2)) + pf.ph), x = fx0 + fw * mugs[pf.m] + Math.sin(TAU * (ph + pf.ph) * 1 + q * 5) * 0.012 * w + pf.dx * q * 0.03 * w, y = cy1 - 0.05 * h - q * 0.12 * h, a = Math.sin(Math.PI * q) * 0.55; if (a > 0.12) puffN++; glow(ctx, x, y, (0.016 + 0.034 * q) * w * pf.s, '#e8eeff', a); });
    ctx.globalCompositeOperation = 'source-over';
    /* Geschenke am Baum, Laterne rechts vorn, Schneewehe, Fussspuren */
    [[-0.14, '#e0384a', '#ffd23a'], [0.12, '#3a8ae0', '#ffffff'], [0.2, '#3aa86a', '#ff8a5a']].forEach((g, i) => { const bw = (0.05 + 0.012 * i) * w, bx = cx + g[0] * w, by = baseY + 0.075 * h; ctx.fillStyle = g[1]; ctx.fillRect(bx, by - bw * 0.8, bw, bw * 0.8); ctx.fillStyle = g[2]; ctx.fillRect(bx + bw * 0.42, by - bw * 0.8, bw * 0.16, bw * 0.8); ctx.fillRect(bx, by - bw * 0.48, bw, bw * 0.12); ctx.beginPath(); ctx.arc(bx + bw * 0.4, by - bw * 0.88, bw * 0.12, 0, TAU); ctx.arc(bx + bw * 0.6, by - bw * 0.88, bw * 0.12, 0, TAU); ctx.fill(); ctx.fillStyle = rgba('#e8f0ff', 0.9); ctx.fillRect(bx, by - bw * 0.84, bw, bw * 0.05); if (lamp > 0.3) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, bx + bw / 2, by - bw * 0.4, bw * 1.4, WARM, 0.3 * lamp); ctx.globalCompositeOperation = 'source-over'; } });
    ctx.fillStyle = rgba('#1a2448', 0.35); for (let i = 0; i < 14; i++) { const q = i / 13, x = lerp(X(0.52), X(0.86), q) + (i % 2 ? 0.012 : -0.012) * w, y = lerp(Y(0.97), Y(0.75), q); ctx.beginPath(); ctx.ellipse(x, y, 0.012 * w * (1.3 - q * 0.6), 0.006 * h * (1.3 - q * 0.6), 0.3, 0, TAU); ctx.fill(); }
    const lx = X(0.9), ly0 = Y(0.44), ly1 = Y(0.93), lon = lv(5, 1.2);
    ctx.fillStyle = '#0e1430'; ctx.fillRect(lx - 0.008 * w, ly0 + 0.03 * h, 0.016 * w, ly1 - ly0); ctx.fillRect(lx - 0.02 * w, ly1 - 0.01 * h, 0.04 * w, 0.012 * h);
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = rgba(WARM, 0.2 * lon); ctx.beginPath(); ctx.moveTo(lx - 0.02 * w, ly0 + 0.03 * h); ctx.lineTo(lx + 0.02 * w, ly0 + 0.03 * h); ctx.lineTo(lx + 0.3 * w, ly1 + 0.04 * h); ctx.lineTo(lx - 0.3 * w, ly1 + 0.04 * h); ctx.closePath(); ctx.fill(); ctx.save(); ctx.translate(lx, ly1); ctx.scale(1, 0.28); glow(ctx, 0, 0, 0.34 * w, WARM, 0.5 * lon); ctx.restore(); glow(ctx, lx, ly0 + 0.01 * h, 0.22 * w, WARM, 0.75 * lon * (0.92 + 0.08 * Math.sin(TAU * 3 * ph))); glow(ctx, lx, ly0 + 0.01 * h, 0.05 * w, '#ffffff', lon); ctx.globalCompositeOperation = 'source-over'; if (lon > 0.4) lit++;
    ctx.fillStyle = '#0e1430'; ctx.beginPath(); ctx.moveTo(lx - 0.03 * w, ly0 - 0.012 * h); ctx.lineTo(lx, ly0 - 0.04 * h); ctx.lineTo(lx + 0.03 * w, ly0 - 0.012 * h); ctx.closePath(); ctx.fill(); ctx.fillStyle = mix('#2a2a40', '#ffe8b0', lon); ctx.fillRect(lx - 0.022 * w, ly0 - 0.012 * h, 0.044 * w, 0.045 * h); ctx.fillStyle = rgba('#e8f0ff', 0.95); ctx.fillRect(lx - 0.034 * w, ly0 - 0.02 * h, 0.068 * w, 0.01 * h);
    const mg = ctx.createLinearGradient(0, Y(0.84), 0, H); mg.addColorStop(0, '#b8c8ec'); mg.addColorStop(1, '#6a80b8'); ctx.fillStyle = mg; ctx.beginPath(); ctx.moveTo(W, Y(0.86)); ctx.quadraticCurveTo(X(0.84), Y(0.88), X(0.72), Y(0.97)); ctx.quadraticCurveTo(X(0.7), Y(0.99), X(0.66), H); ctx.lineTo(W, H); ctx.closePath(); ctx.fill(); ctx.fillStyle = rgba('#ffffff', 0.5); ctx.beginPath(); ctx.moveTo(W, Y(0.86)); ctx.quadraticCurveTo(X(0.86), Y(0.875), X(0.78), Y(0.93)); ctx.quadraticCurveTo(X(0.86), Y(0.9), W, Y(0.9)); ctx.closePath(); ctx.fill();
    for (let i = 0; i < 26; i++) { const q = Math.sin(TAU * (3 * ph + i * 0.41)) ** 2, x = X(0.04 + ((i * 0.381) % 1) * 0.92), y = Y(0.7 + ((i * 0.713) % 1) * 0.29); if (y < gy || q < 0.5 || (x < fx0 + fw && y > Y(0.7))) continue; ctx.globalCompositeOperation = 'lighter'; glow(ctx, x, y, 0.012 * w, '#ffffff', 0.8 * q); ctx.globalCompositeOperation = 'source-over'; }
    /* Schnee in drei Tiefen */
    m.flakes.slice(0, nFlakes).forEach(f => { const y = Y(-0.05) + fract(f.y + f.k * ph) * (h * 1.1), x = X(f.x) + Math.sin(TAU * (f.n * ph + f.ph)) * (5 + 22 * f.z) * u, r = (1.2 + 5.5 * Math.pow(f.z, 2.6)) * u; if (x < 0 || x > W || y < 0 || y > H) return; flakesN++; if (f.z > 0.82) { glow(ctx, x, y, r * 2.2, '#ffffff', 0.7); return; } ctx.globalAlpha = clamp(0.4 + 0.6 * f.z, 0, 1); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; });
    /* Daemmerung: am Anfang dunkler (Stimmung), mit den Lichtern heller */
    ctx.fillStyle = rgba('#050a20', 0.36 * (1 - lamp)); ctx.fillRect(0, 0, W, H);
    ctx.restore();
    D.writeStats({ story: p.story === '1' ? 1 : 0, storyTime: Math.round(s * 100) / 100, lightsOn: lit, windowsLit: litWin, snowflakes: flakesN, people: peopleN, wheelAngleDeg: Math.round((ph * 360) * 100) / 100, steamPuffs: puffN, treeLights: treeLit, starLit: sa > 0.5 ? 1 : 0 });
  }

  L.reg('xmasmarket', {
    circle: true,
    label: 'Weihnachtsmarkt', code: 'WM', thumbSeed: 3,
    params: [
      { k: 'snow', label: 'Schneefall', min: 0, max: 1, step: 0.01, def: 0.9 },
      { k: 'crowd', label: 'Gedränge', min: 0, max: 1, step: 0.01, def: 0.8 },
      { k: 'story', label: 'Geschichte', type: 'txt', max: 1, def: '', hidden: true }
    ],
    build, draw,
    info(m, p) { return p.story === '1' ? tr('Geschichte 20 s') : tr('Schleife {n} s', { n: L.PERIOD }); }
  });
})(typeof self !== 'undefined' ? self : this);
