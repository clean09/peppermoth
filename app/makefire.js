'use strict';
/* i18n-done (Stufe 16): Erzeuger- und Reglernamen als Daten (Schluessel) auf Deutsch, englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16 (Runde 4): Erzeuger "Kamin" (id 'fireplace'). Meldet sich ueber DotMakers.register an (Hilfen: makeloop.js).

   Gemaltes Kaminfeuer: Backsteinwand im Schein des Feuers, Sims mit Lichterkette, aufgehaengte Struempfe, Kaminoeffnung mit Steinrahmen, Holzscheite mit Glut,
   drei Flammenlagen aus zuengelnden Zungen, aufsteigende Funken, warmer Schein auf Wand, Sims und Dielenboden. Schleife 8 oder 12 s: jede Bewegung hat
   ganzzahlig viele Umlaeufe (Flackern 2 bis 7, Funken 1 bis 2, Pendeln der Struempfe 1). */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const M = root.DotMakers || (typeof require !== 'undefined' ? require('./makers.js') : null);
  const L = root.DotMakeLoop || (typeof require !== 'undefined' ? require('./makeloop.js') : null);
  if (!M || !L) return;
  const { TAU, clamp, lerp, fract, mix, rgba, glow, poly, vgrad } = L;

  const MOODS = {
    warm: { core: '#fff2b8', mid: '#ffb232', outer: '#e8441c', glow: '#ff8030', ember: '#ff6a20' },
    glut: { core: '#ffd47a', mid: '#ff6a24', outer: '#b01a08', glow: '#ff4a1a', ember: '#ff3a10' },
    blue: { core: '#eefaff', mid: '#62c4ff', outer: '#2462e8', glow: '#4a94ff', ember: '#3a7aff' }
  };
  const SOCKS = [['#d8232f', '#ffffff'], ['#1f8a4c', '#f4e8c8'], ['#f4e8c8', '#d8232f'], ['#2a5ad0', '#ffffff'], ['#d8232f', '#ffd24a']];
  const SOCK_X = { 1: [0.5], 2: [0.34, 0.66], 3: [0.22, 0.5, 0.78], 4: [0.15, 0.38, 0.62, 0.85], 5: [0.14, 0.32, 0.5, 0.68, 0.86] };
  const MANTEL = 0.33, HY0 = 0.47, HY1 = 0.80, HX0 = 0.25, HX1 = 0.75, FLOOR = 0.80;

  function build(p, seed, W, H) {
    const R = M.rng(seed * 3911 + 41), bricks = [], tongues = [], sparks = [], planks = [], lights = [];
    const bh = 0.03, bw = 0.1;
    for (let row = 0; row * bh < MANTEL + 0.02; row++) for (let i = -1; i < 11; i++) bricks.push({ x: i * bw + (row % 2 ? bw / 2 : 0), y: row * bh, h: R(), t: R() });
    for (let i = 0; i < 9; i++) tongues.push({ x: lerp(0.34, 0.66, (i + R() * 0.5) / 9), w: 0.022 + 0.022 * R(), h: 0.45 + 0.55 * R(), k: [2, 3, 5, 7][Math.floor(R() * 4)], k2: [3, 4, 6][Math.floor(R() * 3)], ph: R(), ph2: R(), sw: 0.01 + 0.025 * R() });
    for (let i = 0; i < 40; i++) sparks.push({ x: lerp(0.33, 0.67, R()), y: R(), k: 1 + Math.floor(R() * 2), s: 0.5 + R() * 1.0, ph: R(), a: 0.4 + R() * 0.6, rank: R() });
    for (let i = 0; i < 9; i++) planks.push({ x: i / 9, h: R() });
    for (let i = 0; i < 16; i++) lights.push({ u: (i + 0.5) / 16, col: Math.floor(R() * 4), ph: R(), k: 1 + Math.floor(R() * 3) });
    return { W, H, bricks, tongues, sparks, planks, lights, sockPh: [R(), R(), R(), R(), R()] };
  }

  function draw(ctx, m, p, W, H, t, prog, env) {
    const ph = L.tph(t), st = L.stage(W, H), w = st.w, u = st.u, mood = MOODS[p.mood] || MOODS.warm;
    const fx = sx => st.x + sx * st.w, fy = sy => st.y + sy * st.h;
    const fl = 0.86 + 0.08 * Math.sin(TAU * 3 * ph) + 0.06 * Math.sin(TAU * 5 * ph + 1.1) + 0.04 * Math.sin(TAU * 7 * ph + 2.3);   /* Gesamtflackern des Scheins */
    const fireX = fx(0.5), fireY = fy(0.7);
    ctx.save();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.fillStyle = '#080404'; ctx.fillRect(0, 0, W, H);
    /* Backsteine: heller, je naeher am Feuer */
    m.bricks.forEach(b => {
      const bx = fx(b.x), by = fy(b.y), bw = 0.1 * w, bh = 0.03 * st.h, cx = bx + bw / 2, cy = by + bh / 2;
      const d = Math.hypot((cx - fireX) / w, (cy - fireY) / w * 0.8), f = Math.pow(clamp(1 - d / 0.7, 0, 1), 1.3) * fl * 0.85;
      ctx.fillStyle = mix('#160a08', mix('#7a2e1c', '#c0603a', b.t), f * (0.55 + 0.45 * b.h)); ctx.fillRect(bx + 0.004 * w, by + 0.003 * st.h, bw - 0.008 * w, bh - 0.006 * st.h);
    });
    /* Sims */
    {
      const y0 = fy(MANTEL), y1 = fy(MANTEL + 0.028), x0 = fx(0.06), x1 = fx(0.94);
      const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, '#8a5a30'); g.addColorStop(0.5, '#5a3418'); g.addColorStop(1, '#2a1608');
      ctx.fillStyle = g; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      ctx.fillStyle = rgba('#ffd0a0', 0.35); ctx.fillRect(x0, y0, x1 - x0, 0.003 * st.h);
      ctx.fillStyle = '#3a2210'; ctx.fillRect(x0 + 0.02 * w, y1, x1 - x0 - 0.04 * w, 0.014 * st.h);
    }
    /* Kaminrahmen: Steine, Oeffnung, Rueckwand */
    const hx0 = fx(HX0), hx1 = fx(HX1), hy0 = fy(HY0), hy1 = fy(HY1), fr = 0.035 * w;
    ctx.fillStyle = vgrad(ctx, hy0 - fr, hy1, [[0, '#4a4040'], [1, '#2a2222']]);
    ctx.beginPath(); ctx.rect(hx0 - fr, hy0 - fr, hx1 - hx0 + 2 * fr, hy1 - hy0 + fr); ctx.fill();
    for (let i = 0; i < 9; i++) { ctx.fillStyle = rgba('#000000', 0.25); ctx.fillRect(hx0 - fr, hy0 - fr + i * (hy1 - hy0 + fr) / 9, fr, 1.5 * u); ctx.fillRect(hx1, hy0 - fr + i * (hy1 - hy0 + fr) / 9, fr, 1.5 * u); }
    const inner = ctx.createRadialGradient(fireX, fy(0.74), 0, fireX, fy(0.7), w * 0.34);
    inner.addColorStop(0, mix('#3a1204', mood.outer, 0.5 * fl)); inner.addColorStop(0.6, '#1a0806'); inner.addColorStop(1, '#0a0404');
    ctx.fillStyle = inner; ctx.fillRect(hx0, hy0, hx1 - hx0, hy1 - hy0);
    ctx.save(); ctx.beginPath(); ctx.rect(hx0, hy0, hx1 - hx0, hy1 - hy0); ctx.clip();
    /* Holzscheite mit Glut */
    const log = (x0, y0, x1, y1, r) => { const g = ctx.createLinearGradient(0, y0 - r, 0, y0 + r); g.addColorStop(0, '#6a4020'); g.addColorStop(0.5, '#3a2010'); g.addColorStop(1, '#1a0c06'); ctx.strokeStyle = g; ctx.lineWidth = r * 2; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };
    log(fx(0.31), fy(0.785), fx(0.69), fy(0.765), 0.028 * w); log(fx(0.34), fy(0.755), fx(0.64), fy(0.79), 0.022 * w);
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, fireX, fy(0.775), w * 0.3, mood.ember, 0.5 * fl);
    for (let i = 0; i < 6; i++) glow(ctx, fx(0.34 + i * 0.065), fy(0.775 + 0.006 * Math.sin(i * 2.1)), w * 0.06, mood.ember, 0.6 * (0.7 + 0.3 * Math.sin(TAU * (2 * ph + i / 6))));
    /* Flammen: drei Lagen je Zunge, Spitze schwingt, Hoehe flackert */
    const baseY = fy(0.78), fh = (0.16 + 0.26 * p.flame) * st.h;
    const tongue = (T, k, col0, col1) => {
      const hh = fh * T.h * (0.72 + 0.2 * Math.sin(TAU * (T.k * ph + T.ph)) + 0.1 * Math.sin(TAU * (T.k2 * ph + T.ph2))) * k, sx = T.sw * w * Math.sin(TAU * (T.k * ph + T.ph + 0.25)) * (hh / fh), ww = T.w * w * k;
      const x = fx(T.x), g = ctx.createLinearGradient(0, baseY, 0, baseY - hh);
      g.addColorStop(0, rgba(col0, 0.95)); g.addColorStop(0.55, rgba(col1, 0.7)); g.addColorStop(1, rgba(col1, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - ww, baseY); ctx.bezierCurveTo(x - ww * 1.1, baseY - hh * 0.45, x + sx * 0.4 - ww * 0.3, baseY - hh * 0.75, x + sx, baseY - hh);
      ctx.bezierCurveTo(x + sx * 0.4 + ww * 0.3, baseY - hh * 0.75, x + ww * 1.1, baseY - hh * 0.45, x + ww, baseY); ctx.closePath(); ctx.fill();
    };
    m.tongues.forEach(T => tongue(T, 1.15, mood.outer, mood.outer));
    m.tongues.forEach(T => tongue(T, 0.85, mood.mid, mood.outer));
    m.tongues.forEach(T => tongue(T, 0.5, mood.core, mood.mid));
    glow(ctx, fireX, fy(0.74), w * 0.14, mood.core, 0.16 * fl);
    /* Funken */
    m.sparks.forEach(s => {
      if (s.rank > p.sparks) return;
      const q = fract(s.y + s.k * ph), x = fx(s.x) + Math.sin(TAU * (s.k * ph + s.ph)) * 0.04 * w * q, y = lerp(fy(0.77), fy(0.49), q), a = (1 - q) * s.a;
      glow(ctx, x, y, (0.006 + 0.008 * s.s) * w * 2.2, mood.core, a * 0.9);
    });
    ctx.restore();
    /* Boden: Dielen im Feuerschein, Steinplatte vor dem Kamin */
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = vgrad(ctx, fy(FLOOR), H, [[0, '#2a1608'], [1, '#0c0604']]); ctx.fillRect(0, fy(FLOOR), W, H - fy(FLOOR));
    m.planks.forEach((pl, i) => { ctx.fillStyle = rgba('#000000', 0.35); ctx.fillRect(fx(pl.x) + pl.h * 0.01 * w, fy(FLOOR), 0.004 * w, H - fy(FLOOR)); });
    ctx.fillStyle = vgrad(ctx, fy(FLOOR), fy(FLOOR + 0.07), [[0, '#5a504c'], [1, '#2c2624']]); ctx.fillRect(hx0 - fr * 1.6, fy(FLOOR), hx1 - hx0 + fr * 3.2, 0.07 * st.h);
    ctx.fillStyle = rgba('#ffffff', 0.18); ctx.fillRect(hx0 - fr * 1.6, fy(FLOOR), hx1 - hx0 + fr * 3.2, 0.004 * st.h);
    /* Girlande und Lichter auf dem Sims */
    ctx.strokeStyle = '#0e5a30'; ctx.lineWidth = 0.022 * w; ctx.beginPath();
    for (let i = 0; i <= 40; i++) { const q = i / 40, x = fx(lerp(0.08, 0.92, q)), y = fy(MANTEL) - 0.012 * st.h + Math.sin(q * Math.PI * 6) * 0.004 * st.h + 0.012 * st.h * Math.pow(Math.sin(q * Math.PI * 3), 2); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.stroke();
    const lc = ['#ff4a4a', '#ffd24a', '#5ac0ff', '#7aff9a'];
    m.lights.forEach(l => {
      const x = fx(lerp(0.09, 0.91, l.u)), y = fy(MANTEL) - 0.012 * st.h + 0.012 * st.h * Math.pow(Math.sin(l.u * Math.PI * 3), 2), tw = 0.3 + 0.7 * Math.pow(0.5 + 0.5 * Math.sin(TAU * (l.k * ph + l.ph)), 2);
      ctx.fillStyle = rgba(lc[l.col], 0.5 + 0.5 * tw); ctx.beginPath(); ctx.arc(x, y, 0.008 * w, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'lighter'; glow(ctx, x, y, 0.035 * w, lc[l.col], 0.8 * tw); ctx.globalCompositeOperation = 'source-over';
    });
    /* Struempfe: pendeln um den Aufhaengepunkt */
    const n = 1 + Math.round(p.socks * 4);
    SOCK_X[n].forEach((sxp, i) => {
      const cols = SOCKS[i % SOCKS.length], px = fx(sxp), py = fy(MANTEL + 0.028) + 0.012 * st.h, ang = 0.04 * Math.sin(TAU * (ph + m.sockPh[i]));
      ctx.save(); ctx.translate(px, py); ctx.rotate(ang); ctx.scale(w * 1.3, w * 1.3);
      const body = [-0.036, 0, 0.036, 0, 0.036, 0.12, 0.095, 0.135, 0.108, 0.172, 0.062, 0.2, -0.036, 0.19];
      ctx.save(); poly(ctx, body); ctx.clip();
      const gg = ctx.createLinearGradient(-0.04, 0, 0.1, 0); gg.addColorStop(0, mix(cols[0], '#ffffff', 0.25)); gg.addColorStop(1, mix(cols[0], '#000000', 0.35)); ctx.fillStyle = gg; ctx.fillRect(-0.05, 0, 0.2, 0.25);
      ctx.fillStyle = cols[1]; [0.045, 0.075].forEach(y => ctx.fillRect(-0.05, y, 0.2, 0.012)); ctx.fillRect(0.03, 0.11, 0.1, 0.12);
      ctx.restore();
      ctx.fillStyle = '#fff8ee'; ctx.beginPath(); ctx.rect(-0.046, -0.014, 0.092, 0.03); ctx.fill(); for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.arc(-0.04 + k * 0.02, 0.016, 0.012, 0, TAU); ctx.fill(); }
      ctx.restore();
    });
    /* Schein ueber allem: Wand, Sims, Struempfe, Boden */
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, fireX, fy(0.62), w * 0.8, mood.glow, 0.22 * fl);
    ctx.save(); ctx.translate(fireX, fy(0.9)); ctx.scale(1, 0.4); glow(ctx, 0, 0, w * 0.7, mood.glow, 0.4 * fl); ctx.restore();
    glow(ctx, fireX, fy(0.4), w * 0.5, mood.glow, 0.08 * fl);
    ctx.globalCompositeOperation = 'source-over';
    const vg = ctx.createRadialGradient(W / 2, fy(0.55), w * 0.3, W / 2, fy(0.55), Math.max(W, H) * 0.7); vg.addColorStop(0, rgba('#000000', 0)); vg.addColorStop(1, rgba('#000000', 0.75));
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  L.reg('fireplace', {
    label: 'Kamin', code: 'KA', thumbSeed: 3,
    params: [
      { k: 'flame', label: 'Feuer', min: 0.2, max: 1, step: 0.01, def: 0.75 },
      { k: 'mood', label: 'Farbstimmung', opts: [['warm', 'Warmlicht'], ['glut', 'Glut'], ['blue', 'Blau']], def: 'warm' },
      { k: 'socks', label: 'Strümpfe', min: 0, max: 1, step: 0.01, def: 0.6 },
      { k: 'sparks', label: 'Funken', min: 0, max: 1, step: 0.01, def: 0.6 }
    ],
    build, draw,
    info(m, p) { return tr('{n} Strümpfe · Schleife {s} s', { n: 1 + Math.round(p.socks * 4), s: L.PERIOD }); }
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = { MOODS };
})(typeof self !== 'undefined' ? self : this);
