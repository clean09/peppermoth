'use strict';
/* i18n-done (Stufe 16): Erzeuger- und Reglernamen als Daten (Schluessel) auf Deutsch, englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16 (Runde 4): Erzeuger "Leuchtturm" (id 'lighthouse'). Meldet sich ueber DotMakers.register an (Hilfen: makeloop.js).

   Gemalter Leuchtturm auf einem Fels bei Nacht: Sternenhimmel mit Milchstrasse und ziehenden Wolken, gestreifter Turm mit Galerie und Laternenhaus, zwei kreisende
   Lichtkegel (ein voller Umlauf je Schleife: sie schwenken nach links und rechts, beim Blick zum Betrachter blitzt die Laterne auf), Meer mit Wellenreihen,
   Spiegelung des Lichts, Brandung und Gischt am Fels. Schleife 8 oder 12 s, alles ganzzahlig je Schleife. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const M = root.DotMakers || (typeof require !== 'undefined' ? require('./makers.js') : null);
  const L = root.DotMakeLoop || (typeof require !== 'undefined' ? require('./makeloop.js') : null);
  if (!M || !L) return;
  const { TAU, clamp, lerp, fract, mix, rgba, glow, poly, vgrad } = L;

  const MOODS = {
    night: { top: '#020816', hor: '#2a5fa8', sea0: '#123a6e', sea1: '#040e24', foam: '#cfe8ff', rock: '#1a2438' },
    violet: { top: '#080218', hor: '#7a3aa8', sea0: '#3a1a6a', sea1: '#0c0620', foam: '#f0d8ff', rock: '#241838' },
    emerald: { top: '#01100c', hor: '#2a8a78', sea0: '#0e4a48', sea1: '#02140f', foam: '#d0fff0', rock: '#12302a' }
  };
  const HOR = 0.6, LX = 0.7, LBASE = 0.575, LTOP = 0.2;   /* Horizont, Turm: Mitte, Fusspunkt, Spitze (Buehnenanteile) */

  function build(p, seed, W, H) {
    const R = M.rng(seed * 8123 + 5), stars = [], rock = [], waves = [], clouds = [], spray = [], glints = [];
    for (let i = 0; i < 110; i++) stars.push({ x: R(), y: R() * 0.58, r: 0.5 + R() * 1.1, ph: R(), a: 0.3 + R() * 0.7, rank: R() });
    const rx0 = 0.5, rx1 = 1.08; for (let i = 0; i <= 12; i++) { const q = i / 12; rock.push([lerp(rx0, rx1, q), LBASE + 0.005 - Math.sin(q * Math.PI) * (0.03 + 0.03 * R()) * (q < 0.4 ? 0.6 : 1)]); }
    for (let j = 0; j < 14; j++) waves.push({ y: HOR + 0.4 * Math.pow((j + 0.5) / 14, 1.6), k: 1 + (j % 2), ph: R(), f: 2.5 + R() * 2.5 - j * 0.12, a: 0.3 + R() * 0.7 });
    for (let i = 0; i < 5; i++) clouds.push({ x: R(), y: 0.12 + R() * 0.3, w: 0.35 + R() * 0.3, a: 0.1 + R() * 0.12 });
    for (let i = 0; i < 24; i++) spray.push({ x: lerp(0.5, 0.8, R()), s: 0.5 + R(), ph: R(), k: 1 + Math.floor(R() * 2) });
    for (let i = 0; i < 40; i++) glints.push({ x: R(), y: R(), ph: R() });
    return { W, H, stars, rock, waves, clouds, spray, glints };
  }

  function draw(ctx, m, p, W, H, t, prog, env) {
    const ph = L.tph(t), st = L.stage(W, H), w = st.w, u = st.u, mood = MOODS[p.mood] || MOODS.night;
    const fx = sx => st.x + sx * st.w, fy = sy => st.y + sy * st.h, yH = fy(HOR);
    const lx = fx(LX), lyTop = fy(LTOP), lyBase = fy(LBASE), lanY = lyTop + 0.012 * st.h, th = TAU * ph + 0.35;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.fillStyle = vgrad(ctx, 0, yH, [[0, mood.top], [0.6, mix(mood.top, mood.hor, 0.1)], [0.9, mix(mood.top, mood.hor, 0.4)], [1, mix(mood.hor, mood.top, 0.3)]]); ctx.fillRect(0, 0, W, yH + 1);
    ctx.globalCompositeOperation = 'lighter';
    ctx.save(); ctx.translate(fx(0.3), fy(0.3)); ctx.rotate(-0.5); ctx.scale(1, 0.22); glow(ctx, 0, 0, w * 1.1, mood.hor, 0.2); glow(ctx, 0, 0, w * 0.5, '#ffffff', 0.1); ctx.restore();   /* Milchstrasse */
    m.clouds.forEach(c => { const x = fract(c.x + ph) * (W + 0.8 * w) - 0.4 * w; ctx.save(); ctx.translate(x, fy(c.y)); ctx.scale(1, 0.09); glow(ctx, 0, 0, c.w * w * 0.6, mood.hor, c.a * 1.4); ctx.restore(); });
    ctx.globalCompositeOperation = 'source-over';
    m.stars.forEach(s => { if (s.rank > p.stars) return; const a = s.a * (0.45 + 0.55 * Math.sin(TAU * (ph + s.ph) * 1) ** 2), r = s.r * 1.6 * u; ctx.fillStyle = rgba('#ffffff', a); ctx.fillRect(fx(s.x) - r, fy(s.y) - r, r * 2, r * 2); });
    /* Meer: Verlauf, Wellenreihen (Phase ganzzahlig), Dunst am Horizont */
    ctx.fillStyle = vgrad(ctx, yH, H, [[0, mood.sea0], [0.35, mix(mood.sea0, mood.sea1, 0.6)], [1, mood.sea1]]); ctx.fillRect(0, yH, W, H - yH);
    ctx.globalCompositeOperation = 'lighter'; ctx.save(); ctx.translate(W / 2, yH); ctx.scale(1, 0.1); glow(ctx, 0, 0, W * 0.8, mood.hor, 0.4); ctx.restore(); ctx.globalCompositeOperation = 'source-over';
    m.waves.forEach((wv, j) => {
      const y0 = fy(wv.y), amp = (0.003 + 0.012 * (j / 14)) * st.h * (0.3 + p.waves * 1.4) * wv.a;
      ctx.beginPath(); for (let i = 0; i <= 48; i++) { const x = (i / 48) * W, y = y0 + amp * Math.sin(TAU * (x / w * wv.f + wv.k * ph + wv.ph)); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      ctx.strokeStyle = rgba(mood.foam, 0.1 + 0.2 * (j / 14)); ctx.lineWidth = (0.8 + 2.4 * (j / 14)) * u * 1.4; ctx.stroke();
      ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fillStyle = rgba(mood.sea1, 0.18); ctx.fill();
    });
    /* Fels mit Brandung */
    const rg = ctx.createLinearGradient(fx(0.5), 0, fx(1.0), 0); rg.addColorStop(0, mix(mood.rock, '#8aa0c8', 0.35)); rg.addColorStop(0.4, mood.rock); rg.addColorStop(1, mix(mood.rock, '#000000', 0.5));
    ctx.fillStyle = rg; ctx.beginPath(); ctx.moveTo(fx(0.5), fy(0.66)); m.rock.forEach(q => ctx.lineTo(fx(q[0]), fy(q[1]))); ctx.lineTo(fx(1.08), fy(0.7)); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = rgba('#cfe0ff', 0.35); ctx.lineWidth = 0.004 * w; ctx.beginPath(); m.rock.forEach((q, i) => { if (i < 6) { if (i === 0) ctx.moveTo(fx(q[0]), fy(q[1])); else ctx.lineTo(fx(q[0]), fy(q[1])); } }); ctx.stroke();
    ctx.fillStyle = rgba('#0a1020', 0.5); poly(ctx, [fx(0.6), fy(0.62), fx(0.75), fy(0.575), fx(0.9), fy(0.6), fx(0.85), fy(0.68), fx(0.62), fy(0.67)]); ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) { const q = 0.5 + 0.5 * Math.sin(TAU * (2 * ph + i / 4)); ctx.save(); ctx.translate(fx(0.56 + i * 0.1), fy(0.665)); ctx.scale(1, 0.12); glow(ctx, 0, 0, w * (0.08 + 0.04 * q), mood.foam, 0.3 + 0.35 * q); ctx.restore(); }
    m.spray.forEach(s => { const q = fract(s.k * ph + s.ph), x = fx(s.x) + Math.sin(TAU * s.ph) * 0.02 * w, y = fy(0.665) - Math.sin(q * Math.PI) * 0.05 * st.h * s.s; glow(ctx, x, y, 0.008 * w * 2, mood.foam, 0.5 * Math.sin(q * Math.PI)); });
    ctx.globalCompositeOperation = 'source-over';
    /* Turm: gestreift, mit Licht von der Laterne, Galerie, Laternenhaus, Dach */
    const wb = 0.075 * w, wt = 0.048 * w, bands = 5;
    for (let b = 0; b < bands; b++) {
      const q0 = b / bands, q1 = (b + 1) / bands, y0 = lerp(lyBase, lyTop + 0.05 * st.h, q0), y1 = lerp(lyBase, lyTop + 0.05 * st.h, q1), w0 = lerp(wb, wt, q0), w1 = lerp(wb, wt, q1);
      const g = ctx.createLinearGradient(lx - w0, 0, lx + w0, 0), c = b % 2 ? '#f0ece4' : '#d8202c'; g.addColorStop(0, mix(c, '#ffffff', 0.12)); g.addColorStop(0.55, c); g.addColorStop(1, mix(c, '#000000', 0.6));
      ctx.fillStyle = g; poly(ctx, [lx - w0, y0, lx + w0, y0, lx + w1, y1, lx - w1, y1]); ctx.fill();
    }
    const gal = lyTop + 0.05 * st.h;
    ctx.fillStyle = '#1a1c26'; ctx.fillRect(lx - 0.062 * w, gal - 0.008 * st.h, 0.124 * w, 0.01 * st.h);
    ctx.strokeStyle = '#2a2c3a'; ctx.lineWidth = 0.003 * w; ctx.beginPath(); for (let i = 0; i <= 8; i++) { const x = lx - 0.06 * w + i * 0.015 * w; ctx.moveTo(x, gal - 0.008 * st.h); ctx.lineTo(x, gal - 0.026 * st.h); } ctx.moveTo(lx - 0.06 * w, gal - 0.026 * st.h); ctx.lineTo(lx + 0.06 * w, gal - 0.026 * st.h); ctx.stroke();
    const lw = 0.04 * w; ctx.fillStyle = '#ffe8a0'; ctx.fillRect(lx - lw, lanY, lw * 2, gal - lanY - 0.008 * st.h);
    ctx.strokeStyle = '#1a1c26'; ctx.lineWidth = 0.003 * w; ctx.beginPath(); ctx.moveTo(lx, lanY); ctx.lineTo(lx, gal - 0.008 * st.h); ctx.moveTo(lx - lw, lanY); ctx.lineTo(lx - lw, gal - 0.008 * st.h); ctx.moveTo(lx + lw, lanY); ctx.lineTo(lx + lw, gal - 0.008 * st.h); ctx.stroke();
    ctx.fillStyle = '#7a1018'; poly(ctx, [lx - lw * 1.25, lanY, lx, lanY - 0.04 * st.h, lx + lw * 1.25, lanY]); ctx.fill(); ctx.fillStyle = '#e8c860'; ctx.beginPath(); ctx.arc(lx, lanY - 0.042 * st.h, 0.006 * w, 0, TAU); ctx.fill();
    ctx.fillStyle = '#3a1a10'; ctx.fillRect(lx - 0.012 * w, lyBase - 0.03 * st.h, 0.024 * w, 0.03 * st.h);
    ctx.fillStyle = '#ffd890'; ctx.fillRect(lx - 0.006 * w, lerp(lyBase, gal, 0.5), 0.012 * w, 0.014 * st.h);
    /* Lichtkegel: zwei gegenueberliegende, ein voller Umlauf je Schleife */
    const pivY = lanY + 0.012 * st.h;
    ctx.globalCompositeOperation = 'lighter';
    [0, Math.PI].forEach(off => {
      const a = th + off, dx = Math.cos(a), dz = Math.sin(a), len = w * (0.12 + 0.95 * Math.abs(dx) ** 0.8), spread = 0.03 + 0.05 * (1 - Math.abs(dx)), I = (0.2 + 0.8 * dx * dx) * p.beam;
      const sgn = dx >= 0 ? 1 : -1, ex = lx + sgn * len, yy = 0.055 * w;
      const g = ctx.createLinearGradient(lx, 0, ex, 0); g.addColorStop(0, rgba('#fff4c8', 0.75 * I)); g.addColorStop(1, rgba('#fff4c8', 0));
      ctx.fillStyle = g; poly(ctx, [lx, pivY - 0.004 * w, ex, pivY + yy - len * spread * 0.5, ex, pivY + yy + len * spread * 0.9, lx, pivY + 0.004 * w]); ctx.fill();
      const flare = Math.max(0, dz) ** 3; glow(ctx, lx, pivY, w * (0.12 + 0.35 * flare), '#fff4d0', (0.35 + 0.65 * flare) * p.beam);
      /* Spiegelung auf dem Wasser: Lichtflecken entlang des Strahls */
      for (let i = 0; i < 6; i++) { const q = (i + 0.5) / 6, gx = lx + sgn * len * q * 1.05, gy = fy(0.7 + 0.2 * q); ctx.save(); ctx.translate(gx, gy); ctx.scale(1, 0.12); glow(ctx, 0, 0, w * (0.1 + 0.1 * q), '#ffeebb', 0.35 * I * (1 - q * 0.5)); ctx.restore(); }
    });
    glow(ctx, lx, pivY, w * 0.07, '#ffffff', 0.9);
    ctx.save(); ctx.translate(lx, fy(0.68)); ctx.scale(0.1, 1); glow(ctx, 0, 0, st.h * 0.25, '#ffe8a0', 0.28 * p.beam); ctx.restore();
    m.glints.forEach(g => { const a = Math.pow(Math.max(0, Math.sin(TAU * (ph + g.ph))), 4) * 0.8; if (a > 0.05) glow(ctx, fx(g.x), fy(0.64 + g.y * 0.34), 0.012 * w * 2, '#ffffff', a); });
    ctx.globalCompositeOperation = 'source-over';
    const vg = ctx.createRadialGradient(W / 2, fy(0.45), w * 0.5, W / 2, fy(0.45), Math.max(W, H) * 0.75); vg.addColorStop(0, rgba('#000000', 0)); vg.addColorStop(1, rgba('#000000', 0.45));
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  L.reg('lighthouse', {
    label: 'Leuchtturm', code: 'LT', thumbSeed: 3,
    params: [
      { k: 'beam', label: 'Lichtkegel', min: 0.3, max: 1, step: 0.01, def: 0.85 },
      { k: 'mood', label: 'Farbstimmung', opts: [['night', 'Nacht'], ['violet', 'Violett'], ['emerald', 'Smaragd']], def: 'night' },
      { k: 'waves', label: 'Wellen', min: 0, max: 1, step: 0.01, def: 0.6 },
      { k: 'stars', label: 'Sterne', min: 0, max: 1, step: 0.01, def: 0.75 }
    ],
    build, draw,
    info(m, p) { return tr('{n} Sterne · Schleife {s} s', { n: m.stars.filter(s => s.rank <= p.stars).length, s: L.PERIOD }); }
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = { MOODS };
})(typeof self !== 'undefined' ? self : this);
