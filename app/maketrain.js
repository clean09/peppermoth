'use strict';
/* i18n-done (Stufe 16): Erzeuger- und Reglernamen als Daten (Schluessel) auf Deutsch, englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16 (Runde 10): Erzeuger "Modellbahn" (id 'toytrain'). Meldet sich ueber DotMakers.register an (Hilfen: makeloop.js, makeland.js).

   Gemalter Blick von schraeg oben auf den Fuss eines Weihnachtsbaums: eine Spielzeugeisenbahn (Lok mit Scheinwerfer und Dampf, Kohlewagen, Geschenkwagen, Personenwagen mit
   leuchtenden Fenstern) faehrt auf einem ovalen Gleis um den Stamm: vorn gross und nah, hinten klein und hinter Geschenken, Stamm und Aesten verdeckt. Dazu Holzboden mit Lichtkegel,
   haengende Aeste mit spiegelnden Kugeln (blitzen, wenn der Scheinwerfer sie trifft), Lametta, das zittert, Nussknacker, Teddy, Geschenkstapel, Signal.
   Grundbeleuchtung von Anfang an (Deckenlicht, Lok-Scheinwerfer), die Geschichte steigert nur. Schleife 8 oder 12 s: der Zug faehrt in einer Runde je Schleife.
   Geschichte (versteckter Regler story = '1', 20 s als Kreis, alle Bewegungen Periode 10 s): der Zug steht, bei 3 s Signal auf Gruen, faehrt an, dreht zwei Runden (Dampfstoss
   als Pfiff beim Anfahren und bei 11 s), die Lichter am Baum gehen an (6 bis 12 s), haelt bei 17 s wieder an derselben Stelle, Signal auf Rot; Lichter gehen im Rueckweg aus. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const M = root.DotMakers || (typeof require !== 'undefined' ? require('./makers.js') : null);
  const L = root.DotMakeLoop || (typeof require !== 'undefined' ? require('./makeloop.js') : null);
  const D = root.DotMakeLand || (typeof require !== 'undefined' ? require('./makeland.js') : null);
  if (!M || !L || !D) return;
  const { TAU, clamp, lerp, mix, rgba, fract, glow, vgrad, sm } = L;
  const WARM = '#ffb45a', HOT = '#ffe2a0', CX = 0.5, CY = 0.66, RX = 0.43, RY = 0.17, TH0 = 2.5, STEP = 0.6;

  function build(p, seed, W, H) {
    const R = M.rng(seed * 6803 + 17), branches = [], balls = [], tinsel = [], bulbs = [], puffs = [], needles = [], planks = [], gifts = [];
    for (let i = 0; i < 7; i++) branches.push({ x: 0.04 + i * 0.15 + 0.05 * R(), len: 0.12 + 0.12 * R(), w: 0.1 + 0.05 * R(), sw: R(), tone: R() });
    for (let i = 0; i < 16; i++) balls.push({ x: 0.03 + 0.94 * R(), y: 0.02 + 0.2 * R(), r: 0.018 + 0.016 * R(), c: ['#e0384a', '#ffd23a', '#4a8ae0', '#c05af0', '#3aa86a', '#e8dcc8'][Math.floor(R() * 6)], ph: R() });
    for (let i = 0; i < 12; i++) tinsel.push({ x: 0.05 + 0.9 * R(), y: 0.0, l: 0.1 + 0.12 * R(), ph: R(), k: 1 + (i % 2) });
    for (let i = 0; i < 40; i++) bulbs.push({ f: i / 39, c: ['#ffd070', '#ff7a5a', '#7ac8ff', '#a0f0a0'][i % 4], ph: R() });
    for (let i = 0; i < 14; i++) puffs.push({ ph: R(), s: 0.7 + 0.6 * R(), dx: (R() - 0.5) * 0.6 });
    for (let i = 0; i < 160; i++) needles.push({ x: R(), y: R(), a: R() * TAU, l: 0.02 + 0.03 * R() });
    for (let i = 0; i < 12; i++) planks.push({ y: i / 11, off: R() });
    [[0.2, 0.52, 0.09, '#c8303a', '#ffd23a'], [0.3, 0.5, 0.07, '#2a8a4a', '#e8dcc8'], [0.72, 0.51, 0.08, '#3a6ac8', '#ffd23a'], [0.82, 0.53, 0.1, '#e8b03a', '#c8303a'], [0.62, 0.49, 0.06, '#b04ae0', '#e8dcc8']].forEach(g => gifts.push({ x: g[0], y: g[1], w: g[2], c: g[3], r: g[4] }));
    return { W, H, branches, balls, tinsel, bulbs, puffs, needles, planks, gifts, crown: D.mkFall(R, 20) };
  }

  function draw(ctx, m, p, W, H, t, prog, env) {
    const ph = L.tph(t), st = L.stage(W, H), w = st.w, h = st.h, u = st.u, X = sx => st.x + sx * w, Y = sy => st.y + sy * h, P = L.PERIOD, tt = +t || 0;
    const SO = D.storyOf(p, t, 15), story = SO.on, s = SO.s, lv = D.lvOf(s), cx = X(CX), cy = Y(CY), rx = RX * w, ry = RY * h;
    /* Zugbewegung: Geschichte = zwei Runden zwischen 3 und 17 s (sanft anfahren und bremsen), Schleife = eine Runde je Schleife */
    const th = tm => story ? TH0 + 2 * TAU * sm((tm - 3) / 14) : TH0 + TAU * (tm / P), spd = (tm) => story ? (th(tm + 0.05) - th(tm - 0.05)) / 0.1 : TAU / P;
    const tNow = story ? s : tt, thetaHead = th(tNow), speed = spd(tNow), lights = [];
    const signalGreen = story ? (s >= 3 && s < 17.5) : true, treeOn = a => lv(a, 0.5), mostly = tm => (story ? sm(clamp((tm - 3) / 2, 0, 1)) * (1 - sm(clamp((tm - 15) / 2, 0, 1))) : 1);
    let treeLit = 0, puffN = 0, wagonsN = 0;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    /* Holzboden mit Lichtkegel */
    ctx.fillStyle = vgrad(ctx, 0, H, [[0, '#2a1a22'], [0.35, '#4a2e28'], [1, '#6a4430']]); ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = rgba('#1a0e10', 0.55); ctx.lineWidth = 2.6 * u; m.planks.forEach(pl => { const y = Y(0.1 + pl.y * 0.9); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); ctx.beginPath(); for (let k = 0; k < 3; k++) { const x = X((pl.off + k * 0.37) % 1); ctx.moveTo(x, y); ctx.lineTo(x, y + (Y(0.1 + (pl.y + 0.09) * 0.9) - y)); } ctx.stroke(); });
    ctx.strokeStyle = rgba('#8a5a38', 0.2); ctx.lineWidth = 1.6 * u; for (let i = 0; i < 40; i++) { const y = Y(0.1 + ((i * 0.137) % 1) * 0.9), x0 = X((i * 0.311) % 1); ctx.beginPath(); ctx.bezierCurveTo(x0 + 0.1 * w, y - 2 * u, x0 + 0.2 * w, y + 2 * u, x0 + 0.3 * w, y); ctx.stroke(); }
    ctx.globalCompositeOperation = 'lighter'; ctx.save(); ctx.translate(cx, cy + 0.02 * h); ctx.scale(1, 0.42); glow(ctx, 0, 0, w * 0.75, '#ffc880', 0.5); ctx.restore(); ctx.globalCompositeOperation = 'source-over';
    /* Gleis: Schwellen und Schienen (hintere Haelfte zuerst) */
    const trackHalf = back => { for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, sa = Math.sin(a); if ((sa < 0) !== back) continue; const x = cx + Math.cos(a) * rx, y = cy + sa * ry, sc = 0.75 + 0.25 * (sa + 1) / 2 * 1.0 + 0.1 * (sa > 0 ? sa : 0), nx = Math.cos(a) * ry, ny = sa * rx, nl = Math.hypot(nx, ny); ctx.strokeStyle = '#2a1a10'; ctx.lineWidth = 0.014 * w * sc; ctx.beginPath(); ctx.moveTo(x - nx / nl * 0.03 * w * sc, y - ny / nl * 0.03 * w * sc * 0.55); ctx.lineTo(x + nx / nl * 0.03 * w * sc, y + ny / nl * 0.03 * w * sc * 0.55); ctx.stroke(); }
      [-1, 1].forEach(sd => { ctx.strokeStyle = '#9aa0b0'; ctx.lineWidth = 3.2 * u; ctx.beginPath(); for (let i = 0; i <= 60; i++) { const a = (back ? Math.PI : 0) + i / 60 * Math.PI, sc = 1 + 0.05 * sd * 0.5; ctx.lineTo(cx + Math.cos(a) * (rx + sd * 0.012 * w), cy + Math.sin(a) * (ry + sd * 0.01 * h)); } ctx.stroke(); }); };
    trackHalf(true);
    /* Zug: Wagen auf dem Oval, Verdeckung ueber die Reihenfolge (hinten vor dem Baum, vorn danach) */
    const wag = [{ t: 'loco', c: '#c8302a' }, { t: 'coal', c: '#2a4a8a' }, { t: 'gift', c: '#2a8a4a' }, { t: 'pass', c: '#8a3a8a' }];
    const drawWagon = (wg, i, a) => {
      const sa = Math.sin(a), x = cx + Math.cos(a) * rx, y = cy + sa * ry, sc = 0.7 + 0.7 * (sa + 1) / 2, ang = Math.atan2(Math.cos(a) * ry, -Math.sin(a) * rx), len = 0.3 * w * sc * 0.8, hh = 0.12 * w * sc * 0.8;
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(1, 0.85);
      ctx.fillStyle = rgba('#000000', 0.3); ctx.beginPath(); ctx.ellipse(0, hh * 0.65, len * 0.52, hh * 0.18, 0, 0, TAU); ctx.fill();
      for (let k = 0; k < 2; k++) { ctx.fillStyle = '#1a1a26'; ctx.beginPath(); ctx.arc(-len * 0.3 + k * len * 0.6, hh * 0.5, hh * 0.22, 0, TAU); ctx.fill(); ctx.strokeStyle = '#d8c070'; ctx.lineWidth = 2 * u; ctx.beginPath(); ctx.arc(-len * 0.3 + k * len * 0.6, hh * 0.5, hh * 0.1, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-len * 0.3 + k * len * 0.6, hh * 0.5); ctx.lineTo(-len * 0.3 + k * len * 0.6 + Math.cos(thetaHead * 6 + k) * hh * 0.1, hh * 0.5 + Math.sin(thetaHead * 6 + k) * hh * 0.1); ctx.stroke(); }
      if (wg.t === 'loco') {
        ctx.fillStyle = wg.c; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-len * 0.5, -hh * 0.2, len * 0.62, hh * 0.72, hh * 0.3) : ctx.rect(-len * 0.5, -hh * 0.2, len * 0.62, hh * 0.72); ctx.fill(); ctx.fillStyle = '#1a1a26'; ctx.fillRect(-len * 0.5, hh * 0.3, len * 0.62, hh * 0.14); ctx.fillStyle = '#2a2a3a'; ctx.fillRect(len * 0.04, -hh * 0.75, len * 0.38, hh * 1.25); ctx.fillStyle = mix('#3a3a50', '#ffe2a0', 1); ctx.fillRect(len * 0.14, -hh * 0.55, len * 0.18, hh * 0.4); ctx.fillStyle = '#e8c070'; ctx.fillRect(-len * 0.4, -hh * 0.5, hh * 0.28, hh * 0.35); ctx.fillStyle = '#d8d0c0'; ctx.fillRect(len * 0.02, -hh * 0.82, len * 0.44, hh * 0.1);
        ctx.fillStyle = '#e8c070'; ctx.beginPath(); ctx.arc(-len * 0.52, hh * 0.05, hh * 0.18, 0, TAU); ctx.fill();
      } else if (wg.t === 'coal') { ctx.fillStyle = wg.c; ctx.fillRect(-len * 0.5, -hh * 0.15, len, hh * 0.65); ctx.fillStyle = '#d8c070'; ctx.fillRect(-len * 0.5, -hh * 0.15, len, hh * 0.08); ctx.fillStyle = '#16161e'; for (let k = 0; k < 9; k++) { ctx.beginPath(); ctx.arc(-len * 0.4 + k * len * 0.1, -hh * 0.2 - (k % 3) * hh * 0.06, hh * 0.13, 0, TAU); ctx.fill(); } }
      else if (wg.t === 'gift') { ctx.fillStyle = wg.c; ctx.fillRect(-len * 0.5, -hh * 0.05, len, hh * 0.55); ctx.fillStyle = '#d8d0c0'; ctx.fillRect(-len * 0.5, -hh * 0.05, len, hh * 0.07); [['#e0384a', -0.3], ['#ffd23a', 0.0], ['#4a8ae0', 0.3]].forEach(g => { ctx.fillStyle = g[0]; ctx.fillRect(len * g[1] - hh * 0.26, -hh * 0.5, hh * 0.52, hh * 0.45); ctx.fillStyle = '#fff4d0'; ctx.fillRect(len * g[1] - hh * 0.03, -hh * 0.5, hh * 0.06, hh * 0.45); }); }
      else { ctx.fillStyle = wg.c; ctx.fillRect(-len * 0.5, -hh * 0.4, len, hh * 0.9); ctx.fillStyle = '#e8dcc8'; ctx.fillRect(-len * 0.5, -hh * 0.4, len, hh * 0.08); for (let k = 0; k < 4; k++) { const on = 0.85 + 0.15 * Math.sin(TAU * (2 * ph + k * 0.3)); ctx.fillStyle = mix('#3a2a40', '#ffe0a0', on); ctx.fillRect(-len * 0.42 + k * len * 0.22, -hh * 0.22, len * 0.16, hh * 0.38); } }
      ctx.restore();
      wagonsN++;
      if (wg.t === 'loco') { const fx = x + Math.cos(ang) * len * 0.62, fy = y + Math.sin(ang) * len * 0.62 * 0.85 - hh * 0.1; lights.push([fx, fy, 0.16 * w * sc, '#fff0c0', 0.9], [fx + Math.cos(ang) * 0.12 * w, fy + Math.sin(ang) * 0.12 * w * 0.6, 0.24 * w, WARM, 0.3]); }
      if (wg.t === 'pass') for (let k = 0; k < 4; k++) lights.push([x + Math.cos(ang) * (-0.19 + k * 0.064) * w * sc * 0.8, y + Math.sin(ang) * (-0.19 + k * 0.064) * w * sc * 0.7, 0.05 * w * sc, '#ffd080', 0.6]);
    };
    const wagons = wag.map((wg, i) => ({ wg, i, a: thetaHead - i * STEP }));
    wagons.filter(q => Math.sin(q.a) < 0).forEach(q => drawWagon(q.wg, q.i, q.a));
    /* Stamm und Geschenke hinter dem Zug-Vordergrund */
    const tx = X(0.5), tyT = Y(0.18), tyB = Y(0.62), tw = 0.15 * w; ctx.fillStyle = '#3a2214'; ctx.beginPath(); ctx.moveTo(tx - tw * 0.5, tyT); ctx.quadraticCurveTo(tx - tw * 0.42, Y(0.45), tx - tw * 0.75, tyB); ctx.lineTo(tx + tw * 0.75, tyB); ctx.quadraticCurveTo(tx + tw * 0.42, Y(0.45), tx + tw * 0.5, tyT); ctx.closePath(); ctx.fill(); ctx.strokeStyle = rgba('#7a5030', 0.5); ctx.lineWidth = 3 * u; for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.moveTo(tx - tw * 0.4 + k * tw * 0.16, tyT); ctx.quadraticCurveTo(tx - tw * 0.3 + k * tw * 0.12, Y(0.4), tx - tw * 0.6 + k * tw * 0.24, tyB); ctx.stroke(); }
    ctx.fillStyle = '#5a3a24'; ctx.beginPath(); ctx.ellipse(tx, tyB + 0.01 * h, tw * 1.05, 0.03 * h, 0, 0, TAU); ctx.fill();
    m.gifts.forEach(g => { const x = X(g.x), y = Y(g.y), gw = g.w * w; ctx.fillStyle = g.c; ctx.fillRect(x - gw / 2, y - gw * 0.8, gw, gw * 0.8); ctx.fillStyle = rgba('#000000', 0.2); ctx.fillRect(x, y - gw * 0.8, gw / 2, gw * 0.8); ctx.fillStyle = g.r; ctx.fillRect(x - gw * 0.07, y - gw * 0.8, gw * 0.14, gw * 0.8); ctx.fillRect(x - gw / 2, y - gw * 0.45, gw, gw * 0.12); ctx.beginPath(); ctx.arc(x - gw * 0.12, y - gw * 0.88, gw * 0.1, 0, TAU); ctx.arc(x + gw * 0.12, y - gw * 0.88, gw * 0.1, 0, TAU); ctx.fill(); });
    /* haengende Aeste mit Kugeln, Lichterkette, Lametta */
    const headX = cx + Math.cos(thetaHead) * rx, headY = cy + Math.sin(thetaHead) * ry;
    m.branches.forEach((b, i) => { const bx = X(b.x), sw = Math.sin(TAU * (ph + b.sw)) * 0.006 * w, len = b.len * h; ctx.fillStyle = mix('#0e4a2c', '#1a6a3a', b.tone); ctx.beginPath(); ctx.moveTo(bx - b.w * w * 0.5, -2); ctx.quadraticCurveTo(bx - b.w * w * 0.3 + sw, len * 0.6, bx + sw * 2, len); ctx.quadraticCurveTo(bx + b.w * w * 0.3 + sw, len * 0.6, bx + b.w * w * 0.5, -2); ctx.closePath(); ctx.fill(); ctx.strokeStyle = rgba('#3aa070', 0.6); ctx.lineWidth = 2.4 * u; for (let k = 0; k < 9; k++) { const f = k / 8; ctx.beginPath(); ctx.moveTo(bx + (f - 0.5) * b.w * w * 0.8, len * f * 0.9); ctx.lineTo(bx + (f - 0.5) * b.w * w * 1.6 + sw, len * f * 0.9 + 0.02 * h); ctx.stroke(); } });
    let flashN = 0;
    m.balls.forEach((b, i) => { const x = X(b.x) + Math.sin(TAU * (ph + b.ph)) * 0.004 * w, y = Y(b.y), r = b.r * w; ctx.strokeStyle = '#d8c070'; ctx.lineWidth = 1.6 * u; ctx.beginPath(); ctx.moveTo(x, y - r - 0.03 * h); ctx.lineTo(x, y - r); ctx.stroke(); const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r); g.addColorStop(0, mix(b.c, '#ffffff', 0.5)); g.addColorStop(0.6, b.c); g.addColorStop(1, mix(b.c, '#000000', 0.5)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); const dA = ((thetaHead - i * TAU / 16) % TAU + TAU + Math.PI) % TAU - Math.PI, fl = Math.exp(-dA * dA / 0.06) * mostly(tNow) * (0.7 + 0.3 * Math.sin(TAU * (4 * ph + b.ph)));   /* der Scheinwerfer streicht beim Umrunden ueber die Kugeln */ if (fl > 0.25) flashN++; ctx.fillStyle = rgba('#ffffff', 0.55 + 0.4 * fl); ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.35, r * (0.18 + 0.12 * fl), 0, TAU); ctx.fill(); if (fl > 0.05) lights.push([x, y, r * 4.5, '#fff0c0', 0.9 * fl]); });
    m.bulbs.forEach((b, i) => { const f = b.f, bx = X(0.04 + f * 0.92), by = Y(0.05 + 0.13 * Math.sin(f * 14) * 0.5 + 0.1 + 0.03 * Math.sin(f * 40)), on = treeOn(6 + f * 6); if (on < 0.05) return; ctx.fillStyle = '#fff4c8'; ctx.beginPath(); ctx.arc(bx, by, 0.006 * w, 0, TAU); ctx.fill(); lights.push([bx, by, 0.045 * w, b.c, 0.85 * on * (0.7 + 0.3 * Math.sin(TAU * (2 * ph + b.ph)))]); treeLit++; });
    ctx.lineWidth = 1.8 * u; m.tinsel.slice(0, Math.round(m.tinsel.length * clamp(+p.tinsel, 0, 1))).forEach(ti => { const x = X(ti.x), l = ti.l * h, sh = Math.sin(TAU * (ti.k * ph + ti.ph)) * 0.01 * w * (0.4 + Math.abs(speed) * 0.4); ctx.strokeStyle = rgba('#e8e0c8', 0.8); ctx.beginPath(); ctx.moveTo(x, Y(0.08)); ctx.bezierCurveTo(x + sh, Y(0.08) + l * 0.4, x - sh, Y(0.08) + l * 0.7, x + sh * 0.6, Y(0.08) + l); ctx.stroke(); ctx.strokeStyle = rgba('#d8c060', 0.6); ctx.beginPath(); ctx.moveTo(x + 2 * u, Y(0.08)); ctx.bezierCurveTo(x + sh + 2 * u, Y(0.08) + l * 0.4, x - sh + 2 * u, Y(0.08) + l * 0.7, x + sh * 0.6 + 2 * u, Y(0.08) + l); ctx.stroke(); });
    /* vordere Zughaelfte, Dampf, Signal, Nussknacker, Teddy, Vordergrundgeschenke */
    trackHalf(false);
    wagons.filter(q => Math.sin(q.a) >= 0).sort((a, b) => Math.sin(a.a) - Math.sin(b.a)).forEach(q => drawWagon(q.wg, q.i, q.a));
    ctx.globalCompositeOperation = 'lighter';
    const chimney = tm => { const a = th(tm), sa = Math.sin(a), sc = 0.7 + 0.7 * (sa + 1) / 2, ang = Math.atan2(Math.cos(a) * ry, -Math.sin(a) * rx), len = 0.3 * w * sc * 0.8, x = cx + Math.cos(a) * rx, y = cy + sa * ry; return [x + Math.cos(ang) * len * 0.3 + Math.sin(ang) * 0.0, y + Math.sin(ang) * len * 0.3 * 0.85 - 0.075 * w * sc * 0.85, sc]; };
    for (let j = 0; j < 14; j++) { const age = j / 14 * 0.28, tm = tNow - age * P, c = chimney(tm), q = age / 0.28, burst = story ? (Math.exp(-Math.pow(tm - 3.4, 2) / 0.4) + Math.exp(-Math.pow(tm - 11, 2) / 0.4)) : Math.exp(-Math.pow(fract(tm / P + 0.5) - 0.5, 2) / 0.003), big = 1 + 1.6 * burst, x = c[0] + (q * 0.05 + Math.sin(TAU * (ph + j * 0.13)) * 0.01) * w, y = c[1] - q * 0.13 * h * big, a = 0.6 * clamp(+p.steam, 0, 1) * (1 - q) * mostly(tm) * (story && tm < 3 ? 0.35 : 1); glow(ctx, x, y, (0.016 + 0.04 * q) * w * c[2] * big, '#e8eef8', a); if (a > 0.12) puffN++; }
    ctx.globalCompositeOperation = 'source-over';
    const sgx = X(0.1), sgy = Y(0.74); ctx.fillStyle = '#2a2a38'; ctx.fillRect(sgx - 0.007 * w, sgy - 0.17 * h, 0.014 * w, 0.17 * h); ctx.fillStyle = '#1a1a26'; ctx.fillRect(sgx - 0.03 * w, sgy - 0.2 * h, 0.06 * w, 0.075 * h); [['#ff3a2a', !signalGreen, -0.0], ['#3aff6a', signalGreen, 0.0]].forEach((q, k) => { const y = sgy - 0.185 * h + k * 0.035 * h; ctx.fillStyle = q[1] ? q[0] : mix(q[0], '#1a1a26', 0.85); ctx.beginPath(); ctx.arc(sgx, y, 0.012 * w, 0, TAU); ctx.fill(); if (q[1]) lights.push([sgx, y, 0.08 * w, q[0], 0.9]); });
    const nx = X(0.88), ny = Y(0.94); ctx.fillStyle = '#c0282a'; ctx.beginPath(); ctx.moveTo(nx - 0.05 * w, ny); ctx.lineTo(nx - 0.04 * w, ny - 0.15 * h); ctx.lineTo(nx + 0.04 * w, ny - 0.15 * h); ctx.lineTo(nx + 0.05 * w, ny); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#e8c070'; ctx.fillRect(nx - 0.045 * w, ny - 0.09 * h, 0.09 * w, 0.012 * h); ctx.fillStyle = '#e8c8a0'; ctx.beginPath(); ctx.arc(nx, ny - 0.185 * h, 0.036 * w, 0, TAU); ctx.fill(); ctx.fillStyle = '#c0282a'; ctx.fillRect(nx - 0.04 * w, ny - 0.255 * h, 0.08 * w, 0.06 * h); ctx.fillStyle = '#e8c070'; ctx.beginPath(); for (let k = 0; k < 4; k++) ctx.rect(nx - 0.04 * w + k * 0.0225 * w, ny - 0.275 * h, 0.012 * w, 0.025 * h); ctx.fill(); ctx.fillStyle = '#f4f0e8'; ctx.fillRect(nx - 0.028 * w, ny - 0.168 * h, 0.056 * w, 0.03 * h); ctx.fillStyle = '#2a1a10'; ctx.fillRect(nx - 0.052 * w, ny - 0.07 * h, 0.014 * w, 0.07 * h); ctx.fillRect(nx + 0.038 * w, ny - 0.07 * h, 0.014 * w, 0.07 * h); ctx.fillStyle = '#1a1a26'; ctx.fillRect(nx - 0.02 * w, ny - 0.195 * h, 0.012 * w, 0.01 * h); ctx.fillRect(nx + 0.008 * w, ny - 0.195 * h, 0.012 * w, 0.01 * h);
    const bx0 = X(0.13), by0 = Y(0.93); ctx.fillStyle = '#a86a38'; ctx.beginPath(); ctx.ellipse(bx0, by0 - 0.04 * h, 0.07 * w, 0.055 * h, 0, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(bx0, by0 - 0.115 * h, 0.05 * w, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(bx0 - 0.04 * w, by0 - 0.15 * h, 0.018 * w, 0, TAU); ctx.arc(bx0 + 0.04 * w, by0 - 0.15 * h, 0.018 * w, 0, TAU); ctx.fill(); ctx.fillStyle = '#d8b080'; ctx.beginPath(); ctx.ellipse(bx0, by0 - 0.105 * h, 0.022 * w, 0.017 * h, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#1a1a26'; ctx.beginPath(); ctx.arc(bx0 - 0.016 * w, by0 - 0.125 * h, 0.005 * w, 0, TAU); ctx.arc(bx0 + 0.016 * w, by0 - 0.125 * h, 0.005 * w, 0, TAU); ctx.arc(bx0, by0 - 0.108 * h, 0.006 * w, 0, TAU); ctx.fill(); ctx.fillStyle = '#c0282a'; ctx.fillRect(bx0 - 0.05 * w, by0 - 0.085 * h, 0.1 * w, 0.014 * h); ctx.beginPath(); ctx.arc(bx0 + 0.06 * w, by0 - 0.015 * h, 0.022 * w, 0, TAU); ctx.fill();
    [[0.3, 0.97, 0.12, '#2a6ac8', '#ffd23a'], [0.43, 0.99, 0.09, '#c8303a', '#e8dcc8'], [0.62, 0.975, 0.14, '#3aa86a', '#c8303a']].forEach(g => { const x = X(g[0]), y = Y(g[1]), gw = g[2] * w; ctx.fillStyle = g[3]; ctx.fillRect(x - gw / 2, y - gw * 0.75, gw, gw * 0.75); ctx.fillStyle = rgba('#000000', 0.2); ctx.fillRect(x, y - gw * 0.75, gw / 2, gw * 0.75); ctx.fillStyle = g[4]; ctx.fillRect(x - gw * 0.06, y - gw * 0.75, gw * 0.12, gw * 0.75); ctx.fillRect(x - gw / 2, y - gw * 0.42, gw, gw * 0.1); ctx.beginPath(); ctx.arc(x - gw * 0.12, y - gw * 0.82, gw * 0.1, 0, TAU); ctx.arc(x + gw * 0.12, y - gw * 0.82, gw * 0.1, 0, TAU); ctx.fill(); });
    /* Licht: Grundbeleuchtung von Anfang an, Lichtpunkte additiv */
    ctx.fillStyle = rgba('#100810', 0.22 * (1 - Math.min(1, 0.4 + 0.6 * treeLit / 30))); ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter'; lights.forEach(q => glow(ctx, q[0], q[1], q[2], q[3], q[4])); glow(ctx, X(0.5), Y(0.04), 0.5 * w, '#ffd8a0', 0.25); ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
    const deg = ((thetaHead / TAU) % 1 + 1) % 1 * 360, laps = story ? Math.floor((thetaHead - TH0) / TAU + 1e-6) : Math.floor(tt / P);
    D.writeStats({ story: story ? 1 : 0, storyTime: Math.round(s * 100) / 100, trainAngleDeg: Math.round(deg * 100) / 100, speed: Math.round(Math.abs(speed) / TAU * 360 * 100) / 100, laps, steamPuffs: puffN, signal: signalGreen ? 'green' : 'red', treeLights: treeLit, wagons: wagonsN, ballFlashes: flashN });
  }

  L.reg('toytrain', {
    circle: true,
    label: 'Modellbahn', code: 'MB', thumbSeed: 3,
    params: [
      { k: 'steam', label: 'Dampf', min: 0, max: 1, step: 0.01, def: 0.8 },
      { k: 'tinsel', label: 'Lametta', min: 0, max: 1, step: 0.01, def: 0.8 },
      { k: 'story', label: 'Geschichte', type: 'txt', max: 1, def: '', hidden: true }
    ],
    build, draw,
    info(m, p) { return p.story === '1' ? tr('Geschichte 20 s') : tr('Schleife {n} s', { n: L.PERIOD }); }
  });
})(typeof self !== 'undefined' ? self : this);
