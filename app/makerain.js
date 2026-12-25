'use strict';
/* i18n-done (Stufe 16): Erzeuger- und Reglernamen als Daten (Schluessel) auf Deutsch, englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16 (Runde 5): Erzeuger "Regenfenster" (id 'rainwindow'). Meldet sich ueber DotMakers.register an (Hilfen: makeloop.js).

   Gemaltes Fenster bei Nacht im Regen: dahinter unscharfe Stadtlichter (Bokeh-Scheiben mit hellem Rand, verschwommene Haeuserreihen, ziehende Scheinwerfer),
   auf der Scheibe Beschlag, ruhende Tropfen als kleine Linsen mit Glanzpunkt, und laufende Tropfen mit nassem Schweif, die an der Scheibe herabrinnen;
   Fensterrahmen und Fensterbank. Schleife 8 oder 12 s: jeder laufende Tropfen legt in der Schleife ganzzahlig viele Hoehen zurueck (er ist beim Springen ausserhalb
   des Bildes), die Scheinwerfer ziehen einmal durch, das Bokeh atmet. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const M = root.DotMakers || (typeof require !== 'undefined' ? require('./makers.js') : null);
  const L = root.DotMakeLoop || (typeof require !== 'undefined' ? require('./makeloop.js') : null);
  if (!M || !L) return;
  const { TAU, clamp, lerp, fract, mix, rgba, glow, vgrad } = L;

  const MOODS = {
    warm: { bg0: '#05060e', bg1: '#141830', pal: ['#ffb050', '#ffd890', '#ff7a40', '#ffe8c0', '#ff9aa0'], tint: '#ffb870' },
    cool: { bg0: '#030610', bg1: '#0c1c34', pal: ['#7ab8ff', '#bfe0ff', '#5affd8', '#ffffff', '#9a8aff'], tint: '#9ac8ff' },
    neon: { bg0: '#06030e', bg1: '#1c0c34', pal: ['#ff3fd0', '#3ff0ff', '#a98cff', '#ffe03a', '#ff6a8a'], tint: '#d890ff' }
  };

  function build(p, seed, W, H) {
    const R = M.rng(seed * 5779 + 11), disc = [], beads = [], runs = [], cars = [], blds = [], fogs = [];
    for (let i = 0; i < 90; i++) { const y = 0.3 + 0.62 * Math.pow(R(), 0.8); disc.push({ x: R(), y, r: 0.02 + 0.07 * R() * R() + 0.012, c: Math.floor(R() * 5), a: 0.25 + 0.5 * R(), ph: R(), rank: R() }); }
    for (let i = 0; i < 260; i++) beads.push({ x: R(), y: R(), r: 0.003 + 0.011 * R() * R(), rank: R(), c: Math.floor(R() * 5) });
    for (let i = 0; i < 22; i++) runs.push({ x: 0.08 + 0.84 * R(), y: R(), k: 1 + Math.floor(R() * 2), r: 0.011 + 0.01 * R(), a: 0.012 + 0.02 * R(), f: 5 + 8 * R(), ph: R() * TAU, len: 0.18 + 0.18 * R(), rank: R() });
    for (let i = 0; i < 4; i++) cars.push({ x: R(), y: 0.74 + 0.08 * R(), red: i % 2 === 0, k: 1, s: 0.6 + R() * 0.6 });
    let x = -0.05; while (x < 1.05) { const bw = 0.08 + R() * 0.12; blds.push({ x, w: bw, y: 0.3 + 0.35 * R() }); x += bw * 0.8; }
    for (let i = 0; i < 16; i++) fogs.push({ x: R(), y: R(), r: 0.15 + R() * 0.25, a: 0.3 + R() * 0.7 });
    return { W, H, disc, beads, runs, cars, blds, fogs };
  }

  function draw(ctx, m, p, W, H, t, prog, env) {
    const ph = L.tph(t), st = L.stage(W, H), w = st.w, u = st.u, mood = MOODS[p.mood] || MOODS.warm;
    const fx = sx => st.x + sx * st.w, fy = sy => st.y + sy * st.h, fr = 0.05 * w;
    const x0 = fx(0), x1 = fx(1), y0 = fy(0), y1 = fy(1);
    ctx.save();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.fillStyle = vgrad(ctx, 0, H, [[0, mood.bg0], [0.6, mood.bg1], [1, mood.bg0]]); ctx.fillRect(0, 0, W, H);
    /* verschwommene Haeuserreihe hinter dem Glas */
    m.blds.forEach((b, i) => { const g = ctx.createLinearGradient(0, fy(b.y), 0, fy(0.95)); g.addColorStop(0, rgba('#04060c', 0)); g.addColorStop(0.2, rgba('#04060c', 0.55)); g.addColorStop(1, rgba('#04060c', 0.8)); ctx.fillStyle = g; ctx.fillRect(fx(b.x), fy(b.y), b.w * w, fy(0.95) - fy(b.y)); });
    /* Bokeh: Scheiben mit hellem Rand */
    ctx.globalCompositeOperation = 'lighter';
    const nD = Math.round(90 * (0.35 + 0.65 * p.bokeh));
    m.disc.forEach(d => {
      if (d.rank > nD / 90) return;
      const x = fx(d.x), y = fy(d.y), r = d.r * w * (0.8 + 0.5 * p.bokeh), col = mood.pal[d.c % mood.pal.length], br = 0.75 + 0.25 * Math.sin(TAU * (ph + d.ph));
      const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba(col, 0.34 * d.a * br)); g.addColorStop(0.8, rgba(col, 0.4 * d.a * br)); g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      ctx.strokeStyle = rgba(col, 0.1 * d.a * br); ctx.lineWidth = 0.004 * w; ctx.beginPath(); ctx.arc(x, y, r * 0.9, 0, TAU); ctx.stroke();
    });
    m.cars.forEach(c => { const x = fract(c.x + ph) * (W + 0.6 * w) - 0.3 * w, y = fy(c.y), col = c.red ? '#ff3a3a' : '#fff2c8'; ctx.save(); ctx.translate(x, y); ctx.scale(3.2, 1); glow(ctx, 0, 0, 0.06 * w * c.s, col, 0.55); ctx.restore(); });
    ctx.globalCompositeOperation = 'source-over';
    /* Beschlag auf der Scheibe */
    ctx.globalCompositeOperation = 'lighter'; m.fogs.forEach(f => glow(ctx, fx(f.x), fy(f.y), f.r * w, '#c8d8f0', 0.1 * p.fog * f.a)); ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = vgrad(ctx, y0, y1, [[0, rgba('#9ab0d0', 0.02 * p.fog)], [1, rgba('#9ab0d0', 0.1 * p.fog)]]); ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    /* ruhende Tropfen: Linsen */
    const nB = Math.round(50 * p.rain);
    m.beads.forEach((b, i) => {
      if (i >= nB) return;
      const x = fx(b.x), y = fy(b.y), r = b.r * w, col = mood.pal[b.c % mood.pal.length];
      const g = ctx.createRadialGradient(x - r * 0.2, y - r * 0.2, r * 0.1, x, y, r); g.addColorStop(0, rgba('#ffffff', 0.05)); g.addColorStop(0.7, rgba('#0a1020', 0.25)); g.addColorStop(1, rgba('#ffffff', 0.28));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba(col, 0.5); ctx.beginPath(); ctx.arc(x + r * 0.15, y + r * 0.45, r * 0.38, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba('#ffffff', 0.85); ctx.beginPath(); ctx.arc(x - r * 0.4, y - r * 0.4, Math.max(1.1 * u, r * 0.2), 0, TAU); ctx.fill();
    });
    /* laufende Tropfen mit Schweif */
    const nR = Math.round(22 * (0.3 + 0.7 * p.rain)), mg = 0.1 * st.h;
    m.runs.forEach((r0, i) => {
      if (r0.rank > nR / 22) return;
      const q = fract(r0.y + r0.k * ph), hy = lerp(y0 - mg, y1 + mg, q), xAt = yy => fx(r0.x) + Math.sin(yy / st.h * r0.f + r0.ph) * r0.a * w, hx = xAt(hy), rr = r0.r * w, tl = r0.len * st.h;
      const tg = ctx.createLinearGradient(0, hy - tl, 0, hy); tg.addColorStop(0, rgba('#c8d8f0', 0)); tg.addColorStop(1, rgba('#c8d8f0', 0.3));
      ctx.strokeStyle = tg; ctx.lineWidth = rr * 0.7; ctx.beginPath(); for (let k = 0; k <= 12; k++) { const yy = hy - tl * (1 - k / 12), xx = xAt(yy); if (k === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy); } ctx.stroke();
      for (let k = 1; k <= 3; k++) { const yy = hy - tl * (0.25 * k), a = 0.25 * (1 - k / 4); ctx.fillStyle = rgba('#e8f0ff', a); ctx.beginPath(); ctx.arc(xAt(yy), yy, rr * 0.28, 0, TAU); ctx.fill(); }
      const g = ctx.createRadialGradient(hx - rr * 0.25, hy - rr * 0.25, rr * 0.1, hx, hy, rr * 1.25); g.addColorStop(0, rgba('#ffffff', 0.12)); g.addColorStop(0.7, rgba('#0a1020', 0.35)); g.addColorStop(1, rgba('#e8f0ff', 0.5));
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(hx, hy, rr, rr * 1.35, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba(mood.tint, 0.55); ctx.beginPath(); ctx.ellipse(hx + rr * 0.1, hy + rr * 0.6, rr * 0.45, rr * 0.4, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba('#ffffff', 0.9); ctx.beginPath(); ctx.arc(hx - rr * 0.38, hy - rr * 0.5, Math.max(1.4 * u, rr * 0.22), 0, TAU); ctx.fill();
    });
    /* Fensterrahmen und Fensterbank */
    const fg = ctx.createLinearGradient(0, y0, 0, y1); fg.addColorStop(0, '#10161f'); fg.addColorStop(1, '#06080d');
    ctx.fillStyle = fg; ctx.fillRect(x0, y0, x1 - x0, fr); ctx.fillRect(x0, y0, fr, y1 - y0); ctx.fillRect(x1 - fr, y0, fr, y1 - y0);
    const sill = ctx.createLinearGradient(0, fy(0.93), 0, y1); sill.addColorStop(0, '#2a3446'); sill.addColorStop(0.2, '#10151f'); sill.addColorStop(1, '#05070b'); ctx.fillStyle = sill; ctx.fillRect(x0, fy(0.93), x1 - x0, y1 - fy(0.93));
    ctx.fillStyle = rgba('#c8d8f0', 0.5); ctx.fillRect(x0, fy(0.93), x1 - x0, 0.004 * st.h); ctx.fillRect(x0 + fr, y0 + fr, x1 - x0 - 2 * fr, 0.004 * st.h); ctx.fillRect(x0 + fr, y0 + fr, 0.004 * w, y1 - y0 - fr); ctx.fillRect(x1 - fr - 0.004 * w, y0 + fr, 0.004 * w, y1 - y0 - fr);
    ctx.globalCompositeOperation = 'lighter'; ctx.save(); ctx.translate(W / 2, fy(0.93)); ctx.scale(1, 0.12); glow(ctx, 0, 0, w * 0.6, mood.pal[0], 0.3); ctx.restore(); ctx.globalCompositeOperation = 'source-over';
    const vg = ctx.createRadialGradient(W / 2, fy(0.5), w * 0.4, W / 2, fy(0.5), Math.max(W, H) * 0.7); vg.addColorStop(0, rgba('#000000', 0)); vg.addColorStop(1, rgba('#000000', 0.45)); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  L.reg('rainwindow', {
    label: 'Regenfenster', code: 'RF', thumbSeed: 3,
    params: [
      { k: 'rain', label: 'Regen', min: 0.2, max: 1, step: 0.01, def: 0.75 },
      { k: 'mood', label: 'Farbstimmung', opts: [['warm', 'Warmlicht'], ['cool', 'Kühl'], ['neon', 'Neon']], def: 'warm' },
      { k: 'bokeh', label: 'Stadtlichter', min: 0.3, max: 1, step: 0.01, def: 0.8 },
      { k: 'fog', label: 'Beschlag', min: 0, max: 1, step: 0.01, def: 0.5 }
    ],
    build, draw,
    info(m, p) { return tr('{n} Tropfen · Schleife {s} s', { n: Math.round(22 * (0.3 + 0.7 * p.rain)), s: L.PERIOD }); }
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = { MOODS };
})(typeof self !== 'undefined' ? self : this);
