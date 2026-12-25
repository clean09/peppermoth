'use strict';
/* i18n-done (Stufe 16): Erzeuger- und Reglernamen als Daten (Schluessel) auf Deutsch, englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16: Erzeuger "Stadt bei Nacht" (id 'nightcity'). Meldet sich ueber DotMakers.register an (Hilfen: makeloop.js).

   Gemalte Stadt (Runde 2): Mond mit Hof, ziehende Wolkenbaender, blinkendes Flugzeuglicht, drei Haeuserreihen mit Dunst dazwischen, Fenster, die einzeln an und
   aus gehen, Antennen mit Blinklicht, Leuchtschrift, nasse Strasse, die die Haeuser spiegelt, Autolichter mit Spuren. Schleife von 8 Sekunden: Wolken und Autos
   ziehen ganzzahlig oft, das Flugzeug fliegt einmal durch, Fenster haben feste An-Zeiten innerhalb der Schleife. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const M = root.DotMakers || (typeof require !== 'undefined' ? require('./makers.js') : null);
  const L = root.DotMakeLoop || (typeof require !== 'undefined' ? require('./makeloop.js') : null);
  if (!M || !L) return;
  const { TAU, clamp, lerp, fract, mix, rgba, glow, vgrad } = L;

  const MOODS = {
    warm: { top: '#05041a', mid: '#3a1c74', hor: '#e0507e', glow: '#ff8a4a', cloud: '#8a4a9a', win: ['#ffd26a', '#ffb347', '#fff0b8', '#ff9a5a'], edge: '#ffa6d6', neon: '#ff5a8a', moon: '#ffe9c8' },
    neon: { top: '#04031a', mid: '#34108a', hor: '#c02ad0', glow: '#ff3fd0', cloud: '#6a2ab0', win: ['#3ff0ff', '#ff3fd0', '#a98cff', '#7dff6a'], edge: '#5ff0ff', neon: '#ff3fd0', moon: '#e0e8ff' },
    cool: { top: '#030a1c', mid: '#123a78', hor: '#3a8ad0', glow: '#5ac8ff', cloud: '#3a6aa8', win: ['#bfe9ff', '#7ad0ff', '#ffffff', '#ffe6a8'], edge: '#9fdcff', neon: '#7ad0ff', moon: '#f4fbff' }
  };
  const BASE = 0.80;   /* Fusslinie der Haeuser (Bruchteil der Buehnenhoehe) */
  /* Reihen: Breite, Hoehe (Bruchteile der Buehnenbreite bzw. -hoehe), Fenstermass, Anteil beleuchteter Fenster, Farbe, Dunst, Kante */
  const LAYERS = [
    { bw: [0.05, 0.10], bh: [0.12, 0.30], cw: 0.022, ch: 0.0125, lit: 0.5, fill: ['#4a42a0', '#38308a'], fog: 0.45, edge: 0.35 },
    { bw: [0.07, 0.13], bh: [0.18, 0.40], cw: 0.026, ch: 0.0145, lit: 0.8, fill: ['#352f86', '#262068'], fog: 0.25, edge: 0.5 },
    { bw: [0.10, 0.17], bh: [0.24, 0.50], cw: 0.032, ch: 0.017, lit: 1.0, fill: ['#241e62', '#171244'], fog: 0.0, edge: 0.7 }
  ];

  function build(p, seed, W, H) {
    const R = M.rng(seed * 4813 + 23), layers = [], stars = [], clouds = [], cars = [];
    for (let i = 0; i < 50; i++) stars.push({ x: R(), y: R() * 0.36, r: 0.5 + R() * 0.9, ph: R(), a: 0.3 + R() * 0.6 });
    for (let i = 0; i < 6; i++) clouds.push({ x: R(), y: 0.1 + R() * 0.2 + i * 0.012, w: 0.25 + R() * 0.3, h: 0.012 + R() * 0.018, a: 0.35 + R() * 0.4, k: 1 });
    LAYERS.forEach((Ly, li) => {
      const bl = []; let x = -0.04 + R() * 0.03;
      while (x < 1.04) {
        const bw = lerp(Ly.bw[0], Ly.bw[1], R()), bh = lerp(Ly.bh[0], Ly.bh[1], Math.pow(R(), 0.8));
        const cols = Math.max(1, Math.floor((bw - 0.012) / Ly.cw)), rows = Math.max(1, Math.floor((bh - 0.02) / Ly.ch / 1.45));
        const wins = [];
        for (let k = 0; k < cols * rows; k++) wins.push({ r: R(), c: Math.floor(R() * 4), f: R() < 0.45, o: R(), d: 0.3 + R() * 0.6 });
        bl.push({ x, w: bw, h: bh, cols, rows, wins, ant: R() < 0.16 && li > 0, aph: R(), neon: R() < 0.1 && li === 2, step: R() < 0.3, box: R() < 0.4, bx: 0.1 + R() * 0.5, tint: R() });
        x += bw * (0.9 + R() * 0.2);
      }
      layers.push(bl);
    });
    for (let lane = 0; lane < 3; lane++) for (let i = 0; i < 9; i++) cars.push({ lane, x: R(), c: 1 + Math.floor(R() * 2.999), len: 0.12 + R() * 0.14, rank: R(), tint: R() });
    return { W, H, layers, stars, clouds, cars, planeY: 0.07 + R() * 0.05, moonX: 0.62 + R() * 0.2 };
  }

  function draw(ctx, m, p, W, H, t, prog, env) {
    const ph = L.tph(t), st = L.stage(W, H), w = st.w, u = st.u, mood = MOODS[p.mood] || MOODS.warm;
    const fx = sx => st.x + sx * st.w, fy = sy => st.y + sy * st.h, yB = fy(BASE);
    ctx.save();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.fillStyle = vgrad(ctx, 0, yB, [[0, mood.top], [0.3, mix(mood.top, mood.mid, 0.6)], [0.6, mood.mid], [0.9, mood.hor], [1, mood.hor]]); ctx.fillRect(0, 0, W, yB + 1);
    m.stars.forEach(s => { const a = s.a * (0.5 + 0.5 * Math.sin(TAU * (ph + s.ph))); const r = s.r * 1.5 * u; ctx.fillStyle = rgba('#ffffff', a); ctx.fillRect(fx(s.x) - r, fy(s.y) - r, r * 2, r * 2); });
    /* Mond mit Hof */
    {
      const mx = fx(m.moonX), my = fy(0.15), mr = 0.055 * w;
      ctx.globalCompositeOperation = 'lighter'; glow(ctx, mx, my, mr * 7, mood.moon, 0.35); glow(ctx, mx, my, mr * 3, mood.moon, 0.5); ctx.globalCompositeOperation = 'source-over';
      const g = ctx.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, mr * 0.1, mx, my, mr); g.addColorStop(0, '#ffffff'); g.addColorStop(1, mix(mood.moon, '#c8c0e8', 0.5));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(mx, my, mr, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba('#8a80b8', 0.35); [[0.3, 0.2, 0.2], [-0.35, 0.3, 0.15], [0.1, -0.4, 0.12], [-0.1, 0.5, 0.1]].forEach(c => { ctx.beginPath(); ctx.arc(mx + c[0] * mr, my + c[1] * mr, c[2] * mr, 0, TAU); ctx.fill(); });
    }
    /* Wolkenbaender ziehen (einmal ueber das Bild je Schleife) */
    ctx.globalCompositeOperation = 'lighter';
    m.clouds.forEach(c => {
      const x = fract(c.x + ph) * (W + 0.6 * w) - 0.3 * w, y = fy(c.y);
      ctx.save(); ctx.translate(x, y); ctx.scale(1, c.h * st.h / (c.w * w * 0.25)); glow(ctx, 0, 0, c.w * w * 0.5, mood.cloud, c.a * 0.55); ctx.restore();
    });
    ctx.globalCompositeOperation = 'source-over';
    /* Flugzeuglicht fliegt einmal durch, blinkt 4-mal je Schleife */
    {
      const px = fract(ph * 1 + 0.2) * (W + 0.2 * w) - 0.1 * w, py = fy(m.planeY), bl = Math.pow(Math.max(0, Math.sin(TAU * 4 * ph)), 3);
      ctx.fillStyle = rgba('#ffffff', 0.35); ctx.fillRect(px - 1.5 * u, py - 1.5 * u, 3 * u, 3 * u);
      ctx.globalCompositeOperation = 'lighter'; glow(ctx, px, py, 0.05 * w, '#ff3a3a', 0.9 * bl); glow(ctx, px + 0.03 * w, py, 0.03 * w, '#ffffff', 0.8 * (1 - bl)); ctx.globalCompositeOperation = 'source-over';
    }
    /* Schein am Horizont */
    ctx.globalCompositeOperation = 'lighter';
    ctx.save(); ctx.translate(W / 2, fy(0.7)); ctx.scale(1, 0.5); glow(ctx, 0, 0, Math.max(W, w) * 0.85, mood.glow, 0.7 * p.haze * (0.95 + 0.05 * Math.sin(TAU * ph))); ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
    /* Haeuser: hinten zuerst, Dunst zwischen den Reihen */
    m.layers.forEach((bl, li) => {
      const Ly = LAYERS[li];
      bl.forEach(b => {
        const x0 = fx(b.x), bw = b.w * w, bh = b.h * st.h, y0 = yB - bh;
        const fg = ctx.createLinearGradient(x0, 0, x0 + bw, 0); fg.addColorStop(0, mix(Ly.fill[0], mood.hor, 0.12 + 0.1 * b.tint)); fg.addColorStop(1, Ly.fill[1]);
        ctx.fillStyle = fg; ctx.fillRect(x0, y0, bw + 1, bh + 1);
        if (b.step) ctx.fillRect(x0 + bw * 0.2, y0 - bh * 0.07, bw * 0.55, bh * 0.07 + 1);
        if (b.box) ctx.fillRect(x0 + bw * b.bx, y0 - bh * 0.04, bw * 0.22, bh * 0.04 + 1);
        ctx.strokeStyle = rgba(mood.edge, Ly.edge); ctx.lineWidth = (li === 2 ? 0.006 : 0.004) * w;
        ctx.beginPath(); ctx.moveTo(x0, yB); ctx.lineTo(x0, y0); if (b.step) { ctx.lineTo(x0 + bw * 0.2, y0); ctx.lineTo(x0 + bw * 0.2, y0 - bh * 0.07); ctx.lineTo(x0 + bw * 0.75, y0 - bh * 0.07); ctx.lineTo(x0 + bw * 0.75, y0); }
        ctx.lineTo(x0 + bw, y0); ctx.stroke();
        /* Fenster: manche immer an, andere gehen im Lauf der Schleife einzeln an und aus */
        const gx = (b.w - b.cols * Ly.cw) / 2;
        const lw = [];
        for (let r = 0; r < b.rows; r++) for (let c = 0; c < b.cols; c++) {
          const q = b.wins[r * b.cols + c];
          if (q.r > p.windows * Ly.lit) continue;
          if (q.f && fract(ph + q.o) >= q.d) continue;
          const wx = x0 + (gx + c * Ly.cw + Ly.cw * 0.2) * w, wy = y0 + st.h * (0.018 + r * Ly.ch * 1.45), col = mood.win[q.c];
          ctx.fillStyle = mix(col, '#04030c', 0.45 * (1 - li * 0.4) + (li === 0 ? 0.3 : 0)); ctx.fillRect(wx, wy, Ly.cw * 0.6 * w, Ly.ch * st.h);
          if (li === 2) lw.push([wx + Ly.cw * 0.3 * w, wy + Ly.ch * 0.5 * st.h, col]);
        }
        if (lw.length) { ctx.globalCompositeOperation = 'lighter'; lw.forEach(q => glow(ctx, q[0], q[1], 0.03 * w, q[2], 0.28)); ctx.globalCompositeOperation = 'source-over'; }
        if (b.neon) {
          const a = 0.7 + 0.3 * Math.sin(TAU * 3 * ph + b.aph * TAU);
          ctx.strokeStyle = rgba(mood.neon, a); ctx.lineWidth = 0.008 * w; ctx.strokeRect(x0 + bw * 0.18, y0 + bh * 0.08, bw * 0.64, bh * 0.07);
          ctx.globalCompositeOperation = 'lighter'; glow(ctx, x0 + bw / 2, y0 + bh * 0.115, bw * 0.7, mood.neon, 0.5 * a); ctx.globalCompositeOperation = 'source-over';
        }
        if (b.ant) {
          const ax = x0 + bw * 0.5, ay = y0 - (b.step ? bh * 0.07 : 0), al = 0.1 * st.h;
          ctx.strokeStyle = rgba(mood.edge, 0.8); ctx.lineWidth = 0.004 * w; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax, ay - al); ctx.stroke();
          const bk = Math.pow(Math.max(0, Math.sin(TAU * 2 * ph + b.aph * TAU)), 2);
          ctx.fillStyle = rgba('#ff4a4a', 0.35 + 0.65 * bk); ctx.beginPath(); ctx.arc(ax, ay - al, 0.008 * w, 0, TAU); ctx.fill();
          ctx.globalCompositeOperation = 'lighter'; glow(ctx, ax, ay - al, 0.06 * w, '#ff4a4a', 0.9 * bk); ctx.globalCompositeOperation = 'source-over';
        }
      });
      if (Ly.fog > 0) { ctx.fillStyle = vgrad(ctx, yB - 0.45 * st.h, yB, [[0, rgba(mood.hor, 0)], [1, rgba(mood.hor, Ly.fog * p.haze)]]); ctx.fillRect(0, yB - 0.45 * st.h, W, 0.45 * st.h); }
    });
    /* nasse Strasse: Spiegelung der Stadt, dunkler Schleier, Wellenstreifen */
    ctx.fillStyle = '#080720'; ctx.fillRect(0, yB, W, H - yB);
    if (ctx.canvas && ctx.canvas.width && typeof ctx.drawImage === 'function') {
      ctx.save(); ctx.beginPath(); ctx.rect(0, yB, W, H - yB); ctx.clip();
      ctx.globalAlpha = 0.42; ctx.translate(0, 2 * yB); ctx.scale(1, -1);
      try { ctx.drawImage(ctx.canvas, 0, 0, W, yB, 0, 0, W, yB); } catch (e) { /* ohne Spiegelung */ }
      ctx.restore();
    }
    ctx.fillStyle = vgrad(ctx, yB, H, [[0, rgba('#0a0826', 0.25)], [1, rgba('#04030c', 0.88)]]); ctx.fillRect(0, yB, W, H - yB);
    ctx.strokeStyle = rgba(mood.edge, 0.9); ctx.lineWidth = 0.005 * w; ctx.beginPath(); ctx.moveTo(0, yB); ctx.lineTo(W, yB); ctx.stroke();
    ctx.strokeStyle = rgba(mood.edge, 0.18); ctx.lineWidth = 0.003 * w; for (let i = 0; i < 9; i++) { const y = yB + (i + 1) * (H - yB) / 10 + Math.sin(TAU * (ph + i * 0.13)) * 0.004 * w; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 9; i++) { const lx = fx(0.06 + i * 0.11); glow(ctx, lx, yB + 0.012 * w, 0.045 * w, mood.win[0], 0.6); }
    /* Autolichter mit Spuren */
    const laneY = [0.855, 0.91, 0.965], padX = 0.3 * w;
    m.cars.forEach(c => {
      if (c.rank > 0.15 + 0.85 * p.traffic) return;
      const dir = c.lane === 1 ? -1 : 1, y = fy(laneY[c.lane]), big = c.lane === 2 ? 1.4 : 1, span = W + 2 * padX;
      const x = fract(c.x + dir * c.c * ph) * span - padX, ln = c.len * w * big;
      const head = c.lane === 1 ? '#ff3a3a' : (c.tint < 0.5 ? '#fff2c8' : '#cfe6ff'), tail = c.lane === 1 ? '#ff2a4a' : '#ffd98a';
      const g = ctx.createLinearGradient(x, 0, x - dir * ln, 0); g.addColorStop(0, rgba(tail, 0.85)); g.addColorStop(1, rgba(tail, 0));
      ctx.fillStyle = g; const hh = 0.0075 * w * big; ctx.fillRect(Math.min(x, x - dir * ln), y - hh, ln, hh * 2);
      glow(ctx, x, y, 0.05 * w * big, head, 0.95);
      if (c.lane === 2) glow(ctx, x, y + 0.02 * w, 0.04 * w, head, 0.7);
      ctx.save(); ctx.translate(x, y + 0.03 * w * big); ctx.scale(1, 0.25); glow(ctx, 0, 0, 0.06 * w * big, head, 0.4); ctx.restore();
    });
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
  }

  L.reg('nightcity', {
    label: 'Stadt bei Nacht', code: 'SN', thumbSeed: 3,
    params: [
      { k: 'windows', label: 'Fenster', min: 0, max: 1, step: 0.01, def: 0.55 },
      { k: 'mood', label: 'Farbstimmung', opts: [['warm', 'Warmlicht'], ['neon', 'Neon'], ['cool', 'Kühl']], def: 'warm' },
      { k: 'traffic', label: 'Verkehr', min: 0, max: 1, step: 0.01, def: 0.55 },
      { k: 'haze', label: 'Dunst', min: 0, max: 1, step: 0.01, def: 0.7 }
    ],
    build, draw,
    info(m, p) { return tr('{n} Häuser · Schleife {s} s', { n: m.layers.reduce((a, b) => a + b.length, 0), s: L.PERIOD }); }
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = { MOODS, LAYERS };
})(typeof self !== 'undefined' ? self : this);
