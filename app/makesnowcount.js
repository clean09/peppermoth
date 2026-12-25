'use strict';
/* i18n-done (Stufe 16): Erzeuger- und Reglernamen als Daten (Schluessel) auf Deutsch, englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16 (Runde 11): Erzaehl-Story "Schneezaehler" (id 'snowcount'): Tag 1 des Versuchs, jede Schneeflocke zu zaehlen. Die Motte (makemothfig.js) sitzt auf einem Laternenmast
   und fuehrt ein Zaehlwerk (Siebensegmentanzeige im Bild). Hartes Schnittbild, 8 Einstellungen in 22 s (Schnittzeiten stats.cuts):
   1 Totale Laterne (0 s) - 2 Nahaufnahme, die Augen folgen einer Flocke, Zaehler 1 (2,5 s) - 3 der Zaehler rast, Fuehler zeigt, Augen zucken (5 s) - 4 Zeitsprung, Nacht, Augenringe,
   Schneehaube, Zaehler vierstellig (8 s) - 5 Nahaufnahme 9997, 9998, triumphierend (11 s) - 6 Totale, ein Windstoss fegt alles durcheinander (14 s) - 7 Nahaufnahme, starr, ein Auge
   zuckt, Zaehler 0 (17 s) - 8 wie 1, zerzaust: Tag 2 (19,5 s). Ohne story: ruhige 8-s-Schleife der ersten Einstellung. Das untere Drittel bleibt ruhig (Schnee, Boden). Die Schleife
   der Story ist ein harter Schnitt von Einstellung 8 zu 1. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const M = root.DotMakers || (typeof require !== 'undefined' ? require('./makers.js') : null);
  const L = root.DotMakeLoop || (typeof require !== 'undefined' ? require('./makeloop.js') : null);
  const D = root.DotMakeLand || (typeof require !== 'undefined' ? require('./makeland.js') : null);
  const F = root.DotMothFig || (typeof require !== 'undefined' ? require('./makemothfig.js') : null);
  if (!M || !L || !D || !F) return;
  const { TAU, clamp, lerp, mix, rgba, fract, glow, vgrad, sm } = L;
  const CUTS = [0, 2.5, 5, 8, 11, 14, 17, 19.5], TOTAL = 22, WARM = '#ffb45a', AMBER = '#ffb040';
  const MOODOF = ['determined', 'curious', 'wow', 'tired', 'triumphant', 'panic', 'stiff', 'sad'];

  function build(p, seed, W, H) {
    const R = M.rng(seed * 3217 + 41), houses = [], stars = [], vort = [];
    let x = -0.03; while (x < 1.03) { const bw = 0.06 + 0.07 * R(), bh = 0.04 + 0.1 * R(), cols = 2 + Math.floor(R() * 2); houses.push({ x, w: bw, h: bh, cols, rows: 2, col: ['#1c2a58', '#2a2458', '#1a3260', '#2e2c60'][Math.floor(R() * 4)], lit: [R() < 0.6, R() < 0.5, R() < 0.5, R() < 0.4, R() < 0.5, R() < 0.5], roof: 0.02 + 0.03 * R() }); x += bw * 0.95; }
    for (let i = 0; i < 90; i++) stars.push({ x: R(), y: R() * 0.4, r: 0.6 + R() * 1.4, ph: R() });
    for (let i = 0; i < 70; i++) vort.push({ a: R() * TAU, r: R(), z: R(), k: 1 + Math.floor(R() * 2) });
    return { W, H, houses, stars, vort, crown: D.mkFall(R, 220) };
  }

  function draw(ctx, m, p, W, H, t, prog, env) {
    const ph = L.tph(t), st = L.stage(W, H), w = st.w, h = st.h, u = st.u, X = sx => st.x + sx * w, Y = sy => st.y + sy * h;
    const story = p.story === '1' && !L.reduced(), sh = story ? F.shotOf(CUTS, TOTAL, t) : { shot: 1, shotTime: (+t || 0) % L.PERIOD, count: 8, s: (+t || 0) % L.PERIOD }, q = story ? clamp(sh.shotTime / ((CUTS[sh.shot] || TOTAL) - CUTS[sh.shot - 1]), 0, 1) : 0, tm = sh.shotTime;
    let flakes = 0, counted = 0, mood = MOODOF[sh.shot - 1], wind = 0.2, day = sh.shot === 8 ? 2 : 1;
    const night = sh.shot === 4 || sh.shot === 5 || sh.shot === 7;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const sky = night ? [['#0a1440'], ['#1c3070'], ['#3a4a90']] : [['#16286a'], ['#2e4a92'], ['#8a7aa8']];
    ctx.fillStyle = vgrad(ctx, 0, Y(0.66), [[0, sky[0][0]], [0.55, sky[1][0]], [1, sky[2][0]]]); ctx.fillRect(0, 0, W, H);
    const closeUp = sh.shot === 2 || sh.shot === 5 || sh.shot === 7;
    if (night || sh.shot === 1) m.stars.forEach(s0 => { const a = 0.3 + 0.7 * Math.sin(TAU * (ph + s0.ph)) ** 2; ctx.fillStyle = rgba('#e8f0ff', a * (night ? 1 : 0.6)); ctx.fillRect(X(s0.x), Y(s0.y), s0.r * 2 * u, s0.r * 2 * u); });
    if (night) { ctx.fillStyle = '#e0e4c8'; ctx.beginPath(); ctx.arc(X(0.8), Y(0.14), 0.12 * w, 0, TAU); ctx.fill(); ctx.fillStyle = rgba('#2a4690', 0.9); ctx.beginPath(); ctx.arc(X(0.8) + 0.05 * w, Y(0.14) - 0.012 * h, 0.105 * w, 0, TAU); ctx.fill(); }
    /* Haeuserband (nur in Totalen deutlich), Boden */
    const sc = closeUp ? 1.6 : 1;
    if (night) { [[0.62, '#3a4a88', 1.7], [0.66, '#5a6aa8', 2.3]].forEach((hl, i) => { ctx.fillStyle = hl[1]; ctx.beginPath(); ctx.moveTo(0, Y(0.7)); for (let k = 0; k <= 20; k++) ctx.lineTo(X(k / 20), Y(hl[0] - 0.05 - 0.04 * Math.sin(k / 20 * hl[2] * 3 + i * 2))); ctx.lineTo(W, Y(0.7)); ctx.closePath(); ctx.fill(); }); }
    else m.houses.forEach(hs => { const bx = X(hs.x), bw = hs.w * w * sc, bh = hs.h * h * sc, by = Y(0.64); ctx.fillStyle = mix(hs.col, '#0a1230', closeUp ? 0.4 : 0); ctx.fillRect(bx, by - bh, bw, bh); ctx.fillStyle = mix('#3a2a50', '#1a1030', 0.3); ctx.beginPath(); ctx.moveTo(bx - 2 * u, by - bh); ctx.lineTo(bx + bw / 2, by - bh - hs.roof * h * sc); ctx.lineTo(bx + bw + 2 * u, by - bh); ctx.closePath(); ctx.fill(); ctx.fillStyle = rgba('#e0eaff', 0.9); ctx.beginPath(); ctx.moveTo(bx - 2 * u, by - bh); ctx.lineTo(bx + bw / 2, by - bh - hs.roof * h * sc); ctx.lineTo(bx + bw + 2 * u, by - bh); ctx.lineTo(bx + bw / 2, by - bh - hs.roof * h * sc * 0.6); ctx.closePath(); ctx.fill(); hs.lit.forEach((on, k) => { if (!on) return; const c = k % hs.cols, r = Math.floor(k / hs.cols); if (r > 1) return; ctx.fillStyle = closeUp ? rgba('#ffd890', 0.5) : '#ffcf7a'; ctx.fillRect(bx + (c + 0.25) * bw / hs.cols, by - bh + (r + 0.25) * bh / 2, bw / hs.cols * 0.5, bh / 2 * 0.5); }); });
    ctx.fillStyle = vgrad(ctx, Y(0.64), H, [[0, '#7a90c8'], [0.5, '#8aa0d4'], [1, '#a8b8e0']]); ctx.fillRect(0, Y(0.64), W, H - Y(0.64));
    /* Laternenmast mit Tagesschild (Ziffer) */
    const swayK = sh.shot === 6 ? 1 : 0.15, sway = Math.sin(TAU * 2 * ph) * 0.012 * w * swayK + (sh.shot === 6 ? Math.sin(TAU * 5 * ph) * 0.008 * w : 0), lx = X(closeUp ? 0.88 : 0.5) + sway, ltop = Y(closeUp ? 0.06 : 0.26), lbase = Y(0.66);
    ctx.fillStyle = '#10163a'; ctx.fillRect(lx - 0.012 * w, ltop + 0.03 * h, 0.024 * w, lbase - ltop); ctx.fillRect(lx - 0.025 * w, lbase - 0.01 * h, 0.05 * w, 0.014 * h);
    ctx.fillStyle = '#ffe8b0'; ctx.fillRect(lx - 0.035 * w, ltop - 0.01 * h, 0.07 * w, 0.045 * h); ctx.fillStyle = '#10163a'; ctx.beginPath(); ctx.moveTo(lx - 0.05 * w, ltop - 0.008 * h); ctx.lineTo(lx, ltop - 0.045 * h); ctx.lineTo(lx + 0.05 * w, ltop - 0.008 * h); ctx.closePath(); ctx.fill();
    ctx.globalCompositeOperation = 'lighter'; glow(ctx, lx, ltop + 0.012 * h, 0.3 * w, WARM, clamp(+p.warm, 0.3, 1) * (0.94 + 0.06 * Math.sin(TAU * 3 * ph))); ctx.fillStyle = rgba(WARM, 0.1); ctx.beginPath(); ctx.moveTo(lx - 0.03 * w, ltop + 0.03 * h); ctx.lineTo(lx + 0.03 * w, ltop + 0.03 * h); ctx.lineTo(lx + 0.3 * w, lbase); ctx.lineTo(lx - 0.3 * w, lbase); ctx.closePath(); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
    if (!closeUp) { ctx.fillStyle = '#e8dcc0'; ctx.fillRect(lx + 0.02 * w, Y(0.44), 0.09 * w, 0.075 * h); ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 3 * u; ctx.strokeRect(lx + 0.02 * w, Y(0.44), 0.09 * w, 0.075 * h); F.digit(ctx, lx + 0.065 * w, Y(0.4775), 0.05 * h, day, '#a02a2a', 'rgba(0,0,0,0.08)'); }
    /* Zaehlwerk */
    const counter = (cx, cy, sz, val, n) => { const dh = sz * 0.058 * h, dw = dh * 0.7; ctx.fillStyle = '#2a2a3a'; ctx.fillRect(cx - (n * dw * 1.1) / 2 - 0.02 * w, cy - dh * 0.8, n * dw * 1.1 + 0.04 * w, dh * 1.6); ctx.strokeStyle = '#c8a050'; ctx.lineWidth = 4 * u; ctx.strokeRect(cx - (n * dw * 1.1) / 2 - 0.02 * w, cy - dh * 0.8, n * dw * 1.1 + 0.04 * w, dh * 1.6); const s2 = String(Math.max(0, val)).padStart(n, '0'); for (let i = 0; i < n; i++) F.digit(ctx, cx - (n - 1) * dw * 0.55 + i * dw * 1.1, cy, dh, +s2[i], AMBER, 'rgba(255,176,64,0.07)'); ctx.globalCompositeOperation = 'lighter'; glow(ctx, cx, cy, sz * 0.4 * w, AMBER, 0.2); ctx.globalCompositeOperation = 'source-over'; counted = val; };
    const flakeSet = (n, slant, big) => { flakes += D.snowIn(ctx, m.crown, n, { x: 0, y: 0, w: W, h: Y(0.7) }, ph, u * (big || 1), 0.8); };
    const fig = (o) => F.draw(ctx, Object.assign({ t: tm, mood, glow: 0.0 }, o));
    const wing = a => 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(TAU * a * ph + 1));
    const sn = Math.round(m.crown.length * clamp(+p.snow, 0, 1));
    if (sh.shot === 1 || sh.shot === 8) {
      flakeSet(Math.round(sn * 0.7), 0); const dis = sh.shot === 8; wind = dis ? 0.4 : 0.2;
      fig({ x: lx - sway * 0.3, y: ltop - 0.05 * h, size: 0.34 * w, mood, gaze: [0, -1], flap: wing(2), tilt: dis ? 0.18 + 0.03 * Math.sin(TAU * 3 * ph) : 0, scruff: dis ? 0.9 : 0, antenna: dis ? 'curl' : 'up', sign: dis ? 'sweat' : 'none', cap: dis ? 0.5 : 0 });
      counter(X(0.5), Y(0.56), 0.0, 0, 4);
    } else if (sh.shot === 2) {
      const fx = 0.12 + 0.76 * q, fy = 0.08 + 0.34 * q * q + 0.08 * Math.sin(q * 5), gz = [clamp((fx - 0.45) * 3, -1, 1), clamp((fy - 0.33) * 4, -1, 1)]; wind = 0.2;
      flakeSet(Math.round(sn * 0.3), 0, 1.4); ctx.fillStyle = '#e8f0ff'; ctx.beginPath(); ctx.arc(X(fx), Y(fy), 0.022 * w, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = 'lighter'; glow(ctx, X(fx), Y(fy), 0.07 * w, '#c8d8ff', 0.8); ctx.globalCompositeOperation = 'source-over';
      fig({ x: X(0.42), y: Y(0.4), size: 0.95 * w, mood: q < 0.5 ? 'curious' : 'determined', gaze: gz, flap: wing(1), blink: Math.max(0, 1 - Math.abs(q - 0.8) * 12) * 0.9, pointAngle: -0.9 + q * 0.4 }); mood = q < 0.5 ? 'curious' : 'determined';
      counter(X(0.74), Y(0.13), 0.9, q > 0.55 ? 1 : 0, 4);
    } else if (sh.shot === 3) {
      const val = 1 + Math.floor(sm(q) * 212); wind = 0.35; flakeSet(sn, 0, 1.1);
      fig({ x: X(0.36), y: Y(0.4), size: 0.62 * w, mood: 'wow', gaze: [Math.sin(TAU * 3 * (q * 2.5)) * 1, Math.cos(TAU * 5 * q) * 0.6], flap: wing(5), antenna: 'point', pointAngle: -0.9 + 0.7 * Math.sin(TAU * 2 * q), sign: 'exclaim', tilt: 0.05 * Math.sin(TAU * 4 * q) }); mood = 'wow';
      counter(X(0.74), Y(0.18), 1.0, val, 4);
    } else if (sh.shot === 4) {
      wind = 0.25; flakeSet(sn, 0, 1.2);
      fig({ x: X(0.5), y: Y(0.4), size: 0.72 * w, mood: 'tired', gaze: [0.1, 0.3], flap: 0.6 + 0.08 * Math.sin(TAU * ph), bags: 1, cap: 1, blink: 0.5 * (0.5 + 0.5 * Math.sin(TAU * 2 * ph)) });
      counter(X(0.5), Y(0.13), 1.0, 4812 + Math.floor(q * 40), 4);
    } else if (sh.shot === 5) {
      const up = q >= 0.45; wind = 0.2; flakeSet(Math.round(sn * 0.35), 0, 1.5); mood = up ? 'triumphant' : 'wow';
      fig({ x: X(0.45), y: Y(0.4), size: 0.95 * w, mood, gaze: [0, up ? -0.4 : 0.2], flap: wing(up ? 4 : 1), antenna: 'up', sign: up ? 'sparkle' : 'none', tilt: up ? 0.04 * Math.sin(TAU * 4 * q) : 0, bags: 0.6 });
      counter(X(0.78), Y(0.12), 1.1, up ? 9998 : 9997, 4); if (up && q < 0.6) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, X(0.78), Y(0.12), 0.25 * w, '#fff0b0', 0.6 * (1 - (q - 0.45) / 0.15)); ctx.globalCompositeOperation = 'source-over'; }
    } else if (sh.shot === 6) {
      wind = 1.0; const g = 0.8 + 0.2 * Math.sin(TAU * 4 * ph);
      D.snowIn && null; for (let i = 0; i < Math.round(sn * 0.9); i++) { const f = m.crown[i], yf = fract(f.y + f.k * ph * 2), x = X(fract(f.x + 2.2 * (yf - 0.3) * (0.5 + f.z) * g + 3 * ph * (0.3 + f.z))), y = Y(0.7 * yf), r = (1.4 + 4 * f.z) * u; ctx.strokeStyle = rgba('#e8f0ff', 0.4 + 0.5 * f.z); ctx.lineWidth = r; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 0.06 * w * (0.4 + f.z), y - 0.008 * h); ctx.stroke(); flakes++; }
      m.vort.forEach((v, i) => { const a = v.a + TAU * v.k * ph * 3, rr = (0.06 + 0.16 * v.r) * w, x = lx + Math.cos(a) * rr * 1.6, y = ltop + 0.1 * h + Math.sin(a) * rr * 0.9; ctx.fillStyle = rgba('#e8f0ff', 0.7); ctx.beginPath(); ctx.arc(x, y, (2 + 3 * v.z) * u, 0, TAU); ctx.fill(); flakes++; });
      fig({ x: lx - sway * 0.3, y: ltop - 0.04 * h, size: 0.36 * w, mood: 'panic', gaze: [Math.sin(TAU * 6 * ph), 0.3], flap: wing(7), tilt: 0.3 * Math.sin(TAU * 4 * ph), antenna: 'curl', sign: 'sweat', scruff: 1 });
      const scr = Math.floor(tm * 20); counter(X(0.2), Y(0.5), 0.75, (scr * 7919 + 1234) % 9999, 4);
    } else if (sh.shot === 7) {
      wind = 0.1; mood = 'stiff';
      ctx.fillStyle = rgba('#7a90c8', 0.0); fig({ x: X(0.45), y: Y(0.4), size: 0.95 * w, mood: 'stiff', gaze: [0, 0], flap: 0.9, twitch: 1, bags: 0.8, scruff: 0.6, sign: 'sweat' });
      counter(X(0.78), Y(0.12), 1.1, 0, 4);
    }
    /* ruhiges unteres Drittel: Schnee (kein weiterer Inhalt), weicher Lichtfall */
    ctx.restore();
    D.writeStats({ story: story ? 1 : 0, shot: sh.shot, shotTime: Math.round(sh.shotTime * 100) / 100, shotCount: 8, mood, cuts: CUTS.slice(1), counted, day, snowflakes: flakes, wind });
  }

  L.reg('snowcount', {
    label: 'Schneezähler', code: 'SZ', thumbSeed: 3,
    params: [
      { k: 'snow', label: 'Schneefall', min: 0.2, max: 1, step: 0.01, def: 0.8 },
      { k: 'warm', label: 'Laternenlicht', min: 0.3, max: 1, step: 0.01, def: 0.8 },
      { k: 'story', label: 'Geschichte', type: 'txt', max: 1, def: '', hidden: true }
    ],
    build, draw,
    info(m, p) { return p.story === '1' ? tr('Geschichte 22 s') : tr('Schleife {n} s', { n: L.PERIOD }); }
  });
})(typeof self !== 'undefined' ? self : this);
