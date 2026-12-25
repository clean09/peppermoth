'use strict';
/* i18n-done (Stufe 16): Erzeuger- und Reglernamen als Daten (Schluessel) auf Deutsch, englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16 (Runde 4): Erzeuger "Kerze" (id 'candle'). Meldet sich ueber DotMakers.register an (Hilfen: makeloop.js).

   Gemalte Kerze im Dunkeln: Wachskoerper mit Rundung und Licht von oben, Schmelzsee, Tropfen, Messingteller mit Tannenzweig und Beeren, Tisch mit Spiegelung,
   Flamme in vier Lagen (blauer Fuss, Aussenmantel, Mitte, weisser Kern), weicher Lichthof und Funken im Licht. Schleife 8 oder 12 s: Flackern mit 3 bis 7,
   Staub und Funken 1 Umlauf, alles ganzzahlig. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const M = root.DotMakers || (typeof require !== 'undefined' ? require('./makers.js') : null);
  const L = root.DotMakeLoop || (typeof require !== 'undefined' ? require('./makeloop.js') : null);
  if (!M || !L) return;
  const { TAU, clamp, lerp, fract, mix, rgba, glow, vgrad } = L;

  const MOODS = {
    warm: { outer: '#ff9a30', mid: '#ffd060', core: '#fffbe0', glow: '#ffa040', wax: '#f6e2c0' },
    rose: { outer: '#ff5a7a', mid: '#ffa0b0', core: '#fff0f2', glow: '#ff6a8a', wax: '#f8d8dc' },
    cold: { outer: '#5a98ff', mid: '#a8d0ff', core: '#f0f8ff', glow: '#6aa8ff', wax: '#dce8f8' }
  };
  const TOP = 0.46, BASE = 0.73, CX = 0.5, CW = 0.085;   /* Kerze: Oberkante, Fuss (Buehnenhoehe), Mitte, halbe Breite (Buehnenbreite) */

  function build(p, seed, W, H) {
    const R = M.rng(seed * 2711 + 7), bokeh = [], motes = [], drips = [], berries = [], needles = [];
    for (let i = 0; i < 14; i++) bokeh.push({ x: R(), y: 0.05 + R() * 0.55, r: 0.02 + R() * 0.05, a: 0.05 + R() * 0.1, ph: R(), k: 1 + Math.floor(R() * 2) });
    for (let i = 0; i < 46; i++) motes.push({ x: R(), y: R(), k: 1, s: 0.4 + R(), ph: R(), a: 0.3 + R() * 0.7 });
    for (let i = 0; i < 3; i++) drips.push({ x: lerp(-0.8, 0.8, (i + 0.5 + (R() - 0.5) * 0.5) / 3), len: 0.04 + R() * 0.09, w: 0.011 + R() * 0.006 });
    for (let i = 0; i < 3; i++) berries.push({ x: 0.14 + i * 0.03 + R() * 0.01, y: 0.008 * R() });
    for (let i = 0; i < 18; i++) needles.push({ a: (i / 18) * 1.2 - 0.6, l: 0.07 + R() * 0.05 });
    return { W, H, bokeh, motes, drips, berries, needles };
  }

  function draw(ctx, m, p, W, H, t, prog, env) {
    const ph = L.tph(t), st = L.stage(W, H), w = st.w, u = st.u, mood = MOODS[p.mood] || MOODS.warm;
    const fx = sx => st.x + sx * st.w, fy = sy => st.y + sy * st.h;
    const fk = 0.9 + 0.06 * Math.sin(TAU * 3 * ph) + 0.05 * Math.sin(TAU * 5 * ph + 0.7) + 0.04 * Math.sin(TAU * 7 * ph + 1.9);
    const fxc = fx(CX), flameBase = fy(TOP) - 0.006 * st.h, fhh = (0.075 + 0.085 * p.flame) * st.h * (0.9 + 0.22 * Math.sin(TAU * 4 * ph) + 0.1 * Math.sin(TAU * 7 * ph + 1));
    const sway = 0.012 * w * (Math.sin(TAU * 3 * ph) + 0.6 * Math.sin(TAU * 5 * ph + 1.3));
    const tipX = fxc + sway, tipY = flameBase - fhh;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.fillStyle = '#060409'; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    m.bokeh.forEach(b => glow(ctx, fx(b.x), fy(b.y), b.r * w * 1.6, mood.glow, b.a * (0.6 + 0.4 * Math.sin(TAU * (b.k * ph + b.ph))) * 1.5));
    glow(ctx, fxc, flameBase, w * (0.3 + 0.3 * p.halo), mood.glow, 0.3 * p.halo * fk);
    ctx.globalCompositeOperation = 'source-over';
    /* Tisch mit Spiegelung */
    const ty = fy(BASE - 0.012);
    ctx.fillStyle = vgrad(ctx, ty, H, [[0, '#2a1a10'], [0.4, '#150c08'], [1, '#07040a']]); ctx.fillRect(0, ty, W, H - ty);
    ctx.fillStyle = rgba('#ffffff', 0.07); ctx.fillRect(0, ty, W, 0.003 * st.h);
    ctx.globalCompositeOperation = 'lighter';
    ctx.save(); ctx.translate(fxc, ty + 0.03 * st.h); ctx.scale(1, 0.22); glow(ctx, 0, 0, w * 0.6, mood.glow, 0.7 * p.halo * fk); ctx.restore();
    ctx.save(); ctx.translate(fxc, ty + 0.14 * st.h); ctx.scale(0.14, 1); glow(ctx, 0, 0, st.h * 0.26, mood.mid, 0.3 * fk); ctx.restore();   /* Spiegelung der Flamme */
    ctx.globalCompositeOperation = 'source-over';
    /* Teller (Messing) mit Tannenzweig und Beeren */
    const px = fxc, py = fy(BASE), pw = 0.2 * w;
    ctx.save(); ctx.translate(px, py); ctx.scale(1, 0.2);
    const pg = ctx.createRadialGradient(-pw * 0.2, -pw * 0.2, pw * 0.1, 0, 0, pw); pg.addColorStop(0, '#fff0b0'); pg.addColorStop(0.5, '#c89a40'); pg.addColorStop(1, '#4a3010');
    ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(0, 0, pw, 0, TAU); ctx.fill(); ctx.strokeStyle = rgba('#ffe8a0', 0.7); ctx.lineWidth = 0.006 * w / 0.2; ctx.beginPath(); ctx.arc(0, 0, pw * 0.97, 0, TAU); ctx.stroke(); ctx.restore();
    ctx.strokeStyle = '#0c6a34'; ctx.lineWidth = 0.008 * w;
    m.needles.forEach(n => { ctx.beginPath(); ctx.moveTo(px - 0.12 * w, py - 0.004 * w); ctx.lineTo(px - 0.12 * w - Math.cos(n.a) * n.l * w, py - 0.004 * w - Math.sin(n.a) * n.l * w * 0.5 - 0.01 * w); ctx.stroke(); });
    m.berries.forEach(b => { const bx = px - b.x * w - 0.02 * w, by = py - 0.012 * w - b.y * w, g = ctx.createRadialGradient(bx - 0.003 * w, by - 0.003 * w, 0, bx, by, 0.013 * w); g.addColorStop(0, '#ff8a8a'); g.addColorStop(1, '#7a0a18'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(bx, by, 0.012 * w, 0, TAU); ctx.fill(); });
    /* Wachskoerper */
    const cx0 = fx(CX - CW), cx1 = fx(CX + CW), y0 = fy(TOP), y1 = fy(BASE);
    const wg = ctx.createLinearGradient(cx0, 0, cx1, 0);
    wg.addColorStop(0, mix(mood.wax, '#2a1808', 0.7)); wg.addColorStop(0.28, mix(mood.wax, mood.glow, 0.35)); wg.addColorStop(0.5, mix(mood.wax, '#ffffff', 0.5)); wg.addColorStop(0.75, mix(mood.wax, '#6a4a30', 0.4)); wg.addColorStop(1, mix(mood.wax, '#14080a', 0.8));
    ctx.fillStyle = wg; ctx.fillRect(cx0, y0, cx1 - cx0, y1 - y0);
    ctx.save(); ctx.translate(fxc, y1); ctx.scale(1, 0.18); ctx.fillStyle = wg; ctx.beginPath(); ctx.arc(0, 0, (cx1 - cx0) / 2, 0, Math.PI); ctx.fill(); ctx.restore();
    const lg = ctx.createLinearGradient(0, y0, 0, y1); lg.addColorStop(0, rgba(mood.glow, 0.5 * fk)); lg.addColorStop(0.45, rgba(mood.glow, 0.12)); lg.addColorStop(1, rgba('#000000', 0.72));
    ctx.fillStyle = lg; ctx.fillRect(cx0, y0, cx1 - cx0, y1 - y0);
    /* Tropfen */
    const nd = Math.round(p.wax * 3);
    m.drips.forEach((d, i) => {
      if (i >= nd) return;
      const dx = fxc + d.x * (cx1 - cx0) / 2, dw = d.w * w, dl = d.len * st.h, g = ctx.createLinearGradient(dx - dw, 0, dx + dw, 0); g.addColorStop(0, mix(mood.wax, '#3a2410', 0.5)); g.addColorStop(0.4, '#fff6e8'); g.addColorStop(1, mix(mood.wax, '#3a2410', 0.6));
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(dx - dw, y0 + 0.004 * st.h); ctx.lineTo(dx - dw * 0.8, y0 + dl); ctx.arc(dx, y0 + dl, dw * 0.85, Math.PI, 0, true); ctx.lineTo(dx + dw, y0 + 0.004 * st.h); ctx.closePath(); ctx.fill();
      ctx.fillStyle = rgba('#ffffff', 0.7); ctx.beginPath(); ctx.arc(dx - dw * 0.25, y0 + dl, dw * 0.28, 0, TAU); ctx.fill();
    });
    /* Oberseite mit Schmelzsee */
    const ew = (cx1 - cx0) / 2;
    ctx.save(); ctx.translate(fxc, y0); ctx.scale(1, 0.2);
    ctx.fillStyle = mix(mood.wax, '#ffffff', 0.3); ctx.beginPath(); ctx.arc(0, 0, ew, 0, TAU); ctx.fill();
    const mg = ctx.createRadialGradient(0, 0, 0, 0, 0, ew * 0.85); mg.addColorStop(0, mix(mood.mid, '#ffffff', 0.5)); mg.addColorStop(0.7, rgba(mood.outer, 0.7)); mg.addColorStop(1, rgba(mood.wax, 0.2));
    ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(0, 0, ew * 0.82, 0, TAU); ctx.fill(); ctx.restore();
    ctx.strokeStyle = '#2a1a10'; ctx.lineWidth = 0.004 * w; ctx.beginPath(); ctx.moveTo(fxc, y0); ctx.lineTo(fxc + sway * 0.1, flameBase + 0.004 * st.h); ctx.stroke();
    /* Flamme: vier Lagen, additiv */
    ctx.globalCompositeOperation = 'lighter';
    const flame = (k, col, a) => {
      const hh = fhh * k, ww = 0.04 * w * (0.55 + 0.45 * k), tx = fxc + sway * k;
      const g = ctx.createLinearGradient(0, flameBase, 0, flameBase - hh); g.addColorStop(0, rgba(col, a)); g.addColorStop(0.6, rgba(col, a * 0.7)); g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(fxc - ww, flameBase); ctx.bezierCurveTo(fxc - ww * 1.15, flameBase - hh * 0.35, tx - ww * 0.35, flameBase - hh * 0.75, tx, flameBase - hh);
      ctx.bezierCurveTo(tx + ww * 0.35, flameBase - hh * 0.75, fxc + ww * 1.15, flameBase - hh * 0.35, fxc + ww, flameBase); ctx.closePath(); ctx.fill();
    };
    flame(1.1, mood.outer, 0.9); flame(0.82, mood.mid, 0.9); flame(0.5, mood.core, 1);
    glow(ctx, fxc, flameBase - fhh * 0.12, 0.02 * w, '#4a7aff', 0.55);
    glow(ctx, fxc + sway * 0.5, flameBase - fhh * 0.4, w * 0.12, mood.core, 0.55 * fk);
    glow(ctx, fxc + sway * 0.5, flameBase - fhh * 0.4, w * 0.2, mood.glow, 0.3 * p.halo * fk);
    /* Funken und Staub im Licht */
    m.motes.forEach(s => {
      const q = fract(s.y + s.k * ph), x = fx(s.x), y = lerp(H, 0, q);
      const dd = Math.hypot((x - fxc) / w, (y - flameBase) / w * 0.9), a = clamp(1 - dd / (0.55 + 0.3 * p.halo), 0, 1) * s.a * (0.5 + 0.5 * Math.sin(TAU * (2 * ph + s.ph)));
      if (a > 0.02) glow(ctx, x + Math.sin(TAU * (ph + s.ph)) * 0.02 * w, y, (0.005 + 0.006 * s.s) * w * 2, mood.core, a);
    });
    ctx.globalCompositeOperation = 'source-over';
    const vg = ctx.createRadialGradient(fxc, flameBase, w * 0.25, fxc, flameBase, Math.max(W, H) * 0.75); vg.addColorStop(0, rgba('#000000', 0)); vg.addColorStop(1, rgba('#000000', 0.5));
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  L.reg('candle', {
    label: 'Kerze', code: 'KE', thumbSeed: 3,
    params: [
      { k: 'flame', label: 'Flamme', min: 0.2, max: 1, step: 0.01, def: 0.7 },
      { k: 'mood', label: 'Farbstimmung', opts: [['warm', 'Warmlicht'], ['rose', 'Rosé'], ['cold', 'Kalt']], def: 'warm' },
      { k: 'halo', label: 'Lichthof', min: 0.2, max: 1, step: 0.01, def: 0.8 },
      { k: 'wax', label: 'Wachs', min: 0, max: 1, step: 0.01, def: 0.67 }
    ],
    build, draw,
    info(m, p) { return tr('{n} Tropfen · Schleife {s} s', { n: Math.round(p.wax * 3), s: L.PERIOD }); }
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = { MOODS };
})(typeof self !== 'undefined' ? self : this);
