'use strict';
/* i18n-done (Stufe 16): Erzeuger- und Reglernamen als Daten (Schluessel) auf Deutsch, englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16 (Runde 5): Erzeuger "Wunderkerze" (id 'sparkler'). Meldet sich ueber DotMakers.register an (Hilfen: makeloop.js).

   Gemalte Wunderkerze schraeg im Bild: Metalldraht mit Abbrandzone (graue Kruste, gluehende Kante), am brennenden Ende ein Funkenstern aus sternfoermig fliegenden
   Funken mit Gabelung, die sich in Schweifen abkruemmen und verloeschen, weicher warmer Schein auf Bokeh im Hintergrund. Keine Hand (sie ueberzeugte nicht).
   Schleife 8 oder 12 s: jeder Funke hat eine feste Lebensdauer-Phase fract(k * ph + Versatz), die Spitze kreist einmal in kleinem Kreis. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const M = root.DotMakers || (typeof require !== 'undefined' ? require('./makers.js') : null);
  const L = root.DotMakeLoop || (typeof require !== 'undefined' ? require('./makeloop.js') : null);
  if (!M || !L) return;
  const { TAU, clamp, lerp, fract, mix, rgba, glow, vgrad } = L;

  const MOODS = {
    gold: { core: '#fffbe8', mid: '#ffd870', out: '#ff9a30', glow: '#ffb050', bg: '#080408', bg1: '#1c0e10', bok: '#ff9a50' },
    silver: { core: '#ffffff', mid: '#dcecff', out: '#8ab4ff', glow: '#9ac0ff', bg: '#040610', bg1: '#0c1630', bok: '#7ab0ff' },
    rose: { core: '#fff4f8', mid: '#ffc0d8', out: '#ff6aa0', glow: '#ff7ab0', bg: '#0a0410', bg1: '#240c28', bok: '#ff7ab8' }
  };

  function build(p, seed, W, H) {
    const R = M.rng(seed * 4219 + 31), sparks = [], bokeh = [], motes = [];
    for (let i = 0; i < 160; i++) sparks.push({ a: R() * TAU, v: 0.45 + 0.55 * R(), k: 1 + Math.floor(R() * 2), ph: R(), fork: R() < 0.35, rank: R(), fa: (R() - 0.5) * 1.2, w: R() });
    for (let i = 0; i < 18; i++) bokeh.push({ x: R(), y: R() * 0.9, r: 0.02 + R() * 0.05, a: 0.04 + R() * 0.09, ph: R(), k: 1 + Math.floor(R() * 2) });
    for (let i = 0; i < 30; i++) motes.push({ x: R(), y: R(), ph: R(), a: 0.3 + R() * 0.7 });
    return { W, H, sparks, bokeh, motes };
  }

  function draw(ctx, m, p, W, H, t, prog, env) {
    const ph = L.tph(t), st = L.stage(W, H), w = st.w, u = st.u, mood = MOODS[p.mood] || MOODS.gold;
    const fx = sx => st.x + sx * st.w, fy = sy => st.y + sy * st.h;
    const ang = -2.25, L0 = 0.62 * w;   /* Draht zeigt von rechts unten zur Spitze links oben */
    const tx = fx(0.4) + 0.012 * w * Math.cos(TAU * ph), ty = fy(0.36) + 0.012 * w * Math.sin(TAU * ph), fk = 0.88 + 0.07 * Math.sin(TAU * 5 * ph) + 0.05 * Math.sin(TAU * 8 * ph + 1);
    const dx = Math.cos(ang + Math.PI), dy = Math.sin(ang + Math.PI);   /* Richtung von der Spitze weg, den Draht entlang */
    ctx.save();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.fillStyle = vgrad(ctx, 0, H, [[0, mood.bg], [0.45, mood.bg1], [1, mood.bg]]); ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    m.bokeh.forEach(b => { const bx = fx(b.x), by = fy(b.y), near = clamp(1 - Math.hypot(bx - tx, by - ty) / (0.8 * w), 0, 1); glow(ctx, bx, by, b.r * w * 1.6, mood.bok, (b.a + 0.12 * near) * (0.6 + 0.4 * Math.sin(TAU * (b.k * ph + b.ph))) * 1.5); });
    glow(ctx, tx, ty, w * 0.5, mood.glow, 0.14 * p.glow * fk);
    ctx.globalCompositeOperation = 'source-over';
    /* Draht und Kruste */
    const ex = tx + dx * L0, ey = ty + dy * L0, nx = -dy, ny = dx;
    const wg = ctx.createLinearGradient(tx + nx * 5 * u, ty + ny * 5 * u, tx - nx * 5 * u, ty - ny * 5 * u); wg.addColorStop(0, '#e8e8f0'); wg.addColorStop(0.5, '#8a8a98'); wg.addColorStop(1, '#2a2a34');
    ctx.strokeStyle = wg; ctx.lineWidth = 7 * u; ctx.beginPath(); ctx.moveTo(tx + dx * 0.2 * w, ty + dy * 0.2 * w); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.strokeStyle = rgba('#ffffff', 0.5); ctx.lineWidth = 1.2 * u; ctx.beginPath(); ctx.moveTo(tx + dx * 0.2 * w + nx * 1.5 * u, ty + dy * 0.2 * w + ny * 1.5 * u); ctx.lineTo(ex + nx * 1.5 * u, ey + ny * 1.5 * u); ctx.stroke();
    const crust = ctx.createLinearGradient(tx, ty, tx + dx * 0.2 * w, ty + dy * 0.2 * w); crust.addColorStop(0, '#fff0b0'); crust.addColorStop(0.08, '#ff9a30'); crust.addColorStop(0.2, '#5a3a2a'); crust.addColorStop(1, '#2a2430');
    ctx.strokeStyle = crust; ctx.lineWidth = 15 * u; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx + dx * 0.2 * w, ty + dy * 0.2 * w); ctx.stroke();
    ctx.strokeStyle = rgba('#1a1018', 0.7); ctx.lineWidth = 2 * u; for (let i = 1; i < 8; i++) { const q = 0.03 + i * 0.022, cx0 = tx + dx * q * w, cy0 = ty + dy * q * w; ctx.beginPath(); ctx.moveTo(cx0 + nx * 5 * u, cy0 + ny * 5 * u); ctx.lineTo(cx0 - nx * 5 * u, cy0 - ny * 5 * u); ctx.stroke(); }
    /* Funkenstern */
    ctx.globalCompositeOperation = 'lighter';
    const nS = Math.round(160 * p.sparks), sz = 0.4 * w * (0.6 + 0.8 * p.size);
    m.sparks.forEach((S, i) => {
      if (i >= nS) return;
      const q = fract(S.k * ph + S.ph), pos = tt => { const e = 1 - Math.exp(-3.4 * tt); return [tx + Math.cos(S.a) * sz * S.v * e, ty + Math.sin(S.a) * sz * S.v * e + 0.16 * w * tt * tt]; };
      const al = Math.min(1, 1.6 * Math.pow(1 - q, 0.9)) * (0.6 + 0.4 * Math.sin(TAU * (q * 5 + S.w)) ** 2); if (al < 0.03) return;
      const head = pos(q), c = mix(mix(mood.core, mood.mid, clamp(q * 2, 0, 1)), mood.out, clamp((q - 0.4) * 1.6, 0, 1));
      ctx.strokeStyle = rgba(c, al * 0.85); ctx.lineWidth = 5 * u; ctx.beginPath(); ctx.moveTo(head[0], head[1]); for (let k = 1; k <= 6; k++) { const pp = pos(Math.max(0, q - k * 0.03)); ctx.lineTo(pp[0], pp[1]); } ctx.stroke();
      ctx.fillStyle = rgba(c, al); ctx.beginPath(); ctx.arc(head[0], head[1], (3.4 + 3 * S.w) * u, 0, TAU); ctx.fill(); if (i % 2 === 0) glow(ctx, head[0], head[1], 0.02 * w, c, al * 0.6);
      if (S.fork && q > 0.25 && q < 0.75) { const f0 = pos(0.25 + (q - 0.25) * 0.1), fa = Math.atan2(head[1] - f0[1], head[0] - f0[0]) + S.fa, fl = (q - 0.25) * 0.09 * w; ctx.strokeStyle = rgba(c, al * 0.7); ctx.lineWidth = 2.2 * u; ctx.beginPath(); ctx.moveTo(head[0], head[1]); ctx.lineTo(head[0] + Math.cos(fa) * fl, head[1] + Math.sin(fa) * fl); ctx.stroke(); }
    });
    glow(ctx, tx, ty, w * 0.09, mood.core, 0.95 * fk); glow(ctx, tx, ty, w * 0.2, mood.mid, 0.4 * p.glow * fk); glow(ctx, tx, ty, w * 0.035, '#ffffff', 1);
    m.motes.forEach(mo => { const a = clamp(1 - Math.hypot(fx(mo.x) - tx, fy(mo.y) - ty) / (0.6 * w), 0, 1) * mo.a * (0.5 + 0.5 * Math.sin(TAU * (2 * ph + mo.ph)) ** 2); if (a > 0.03) glow(ctx, fx(mo.x), fy(mo.y), 0.007 * w * 2, mood.mid, a); });
    ctx.globalCompositeOperation = 'source-over';
    const vg = ctx.createRadialGradient(tx, ty, w * 0.3, tx, ty, Math.max(W, H) * 0.75); vg.addColorStop(0, rgba('#000000', 0)); vg.addColorStop(1, rgba('#000000', 0.55)); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  L.reg('sparkler', {
    label: 'Wunderkerze', code: 'WK', thumbSeed: 3,
    params: [
      { k: 'sparks', label: 'Funken', min: 0.3, max: 1, step: 0.01, def: 0.9 },
      { k: 'mood', label: 'Farbstimmung', opts: [['gold', 'Gold'], ['silver', 'Silber'], ['rose', 'Rosé']], def: 'gold' },
      { k: 'size', label: 'Größe', min: 0.4, max: 1, step: 0.01, def: 0.8 },
      { k: 'glow', label: 'Schein', min: 0.2, max: 1, step: 0.01, def: 0.8 }
    ],
    build, draw,
    info(m, p) { return tr('{n} Funken · Schleife {s} s', { n: Math.round(160 * p.sparks), s: L.PERIOD }); }
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = { MOODS };
})(typeof self !== 'undefined' ? self : this);
