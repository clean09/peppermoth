'use strict';
/* i18n-done (Stufe 16): Erzeuger- und Reglernamen als Daten (Schluessel) auf Deutsch, englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16 (Runde 5): Erzeuger "Uhr" (id 'clock'). Meldet sich ueber DotMakers.register an (Hilfen: makeloop.js).

   Grosse festliche Wanduhr kurz vor zwölf (Stunden- und Minutenzeiger stehen bei 23:59, mit leichtem Zittern des Minutenzeigers): Zierrand mit Glanz, Zifferblatt
   mit Ziffern und Strichen, Glasreflex, Sekundenzeiger, Konfetti und Glitzer, Bokeh im Hintergrund. Loesung fuer die Schleife (8 oder 12 s): der Sekundenzeiger
   macht je Schleife genau eine volle Umdrehung (zeitgerafft), "Tickend" in 16 bzw. 24 Schritten mit Ueberschwingen (wie eine Uhr, die kurz vor Mitternacht
   hochdreht) oder "Gleitend" gleichmaessig; am Ende steht er wieder am Anfang. Konfetti faellt ganzzahlig oft, der Glanz laeuft einmal um den Rand. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const M = root.DotMakers || (typeof require !== 'undefined' ? require('./makers.js') : null);
  const L = root.DotMakeLoop || (typeof require !== 'undefined' ? require('./makeloop.js') : null);
  if (!M || !L) return;
  const { TAU, clamp, lerp, fract, mix, rgba, glow, poly, vgrad } = L;

  const MOODS = {
    gold: { rim: ['#fff0b0', '#d8a838', '#6a4810'], face: ['#26346a', '#0e1434'], ink: '#ffe8a8', hand: '#ffe2a0', bg0: '#04030a', bg1: '#1a1230', bok: '#ffc060', conf: ['#ffd24a', '#ff5a7a', '#5ac8ff', '#ffffff', '#7aff9a'] },
    silver: { rim: ['#ffffff', '#a8b4d0', '#3a4258'], face: ['#203458', '#0a1226'], ink: '#e8f0ff', hand: '#f0f6ff', bg0: '#03050c', bg1: '#101c3c', bok: '#8ab8ff', conf: ['#bfe0ff', '#ffffff', '#9a8aff', '#5affd8', '#ff8ac8'] },
    rose: { rim: ['#ffe8f0', '#e890b0', '#6a2a48'], face: ['#44244e', '#1a0c26'], ink: '#ffd8e8', hand: '#ffdcea', bg0: '#08030a', bg1: '#28102c', bok: '#ff8ab8', conf: ['#ffc0d8', '#ffd24a', '#ffffff', '#ff6aa0', '#c8a0ff'] }
  };
  const CX = 0.5, CY = 0.42, RR = 0.38;

  function build(p, seed, W, H) {
    const R = M.rng(seed * 6481 + 29), conf = [], bokeh = [], stars = [], glit = [];
    for (let i = 0; i < 220; i++) conf.push({ x: R(), y: R(), k: 1 + Math.floor(R() * 3), n: 1 + Math.floor(R() * 2), ph: R(), rot: 1 + Math.floor(R() * 3), rp: R(), c: Math.floor(R() * 5), s: 0.7 + R() * 0.8, back: R() < 0.4, rank: R(), amp: 0.2 + R() * 0.8 });
    for (let i = 0; i < 18; i++) bokeh.push({ x: R(), y: R(), r: 0.02 + R() * 0.05, a: 0.05 + R() * 0.1, ph: R(), k: 1 + Math.floor(R() * 2) });
    for (let i = 0; i < 40; i++) stars.push({ x: R(), y: R() * 0.9, ph: R(), a: 0.3 + R() * 0.7 });
    for (let i = 0; i < 24; i++) glit.push({ a: R() * TAU, r: 1.1 + R() * 0.35, ph: R() });
    return { W, H, conf, bokeh, stars, glit };
  }
  /* Ueberschwingen eines Schrittes: 0..1 -> 0..1 mit kleinem Ueberschuss */
  const step = x => { x = clamp(x, 0, 1); const c = 2.2; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };

  function draw(ctx, m, p, W, H, t, prog, env) {
    const ph = L.tph(t), st = L.stage(W, H), w = st.w, u = st.u, mood = MOODS[p.mood] || MOODS.gold;
    const fx = sx => st.x + sx * st.w, fy = sy => st.y + sy * st.h, cx = fx(CX), cy = fy(CY), R0 = RR * w;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.fillStyle = vgrad(ctx, 0, H, [[0, mood.bg0], [0.5, mood.bg1], [1, mood.bg0]]); ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    m.bokeh.forEach(b => glow(ctx, fx(b.x), fy(b.y), b.r * w * 1.7, mood.bok, b.a * (0.6 + 0.4 * Math.sin(TAU * (b.k * ph + b.ph))) * 1.6));
    m.stars.forEach(s => { const a = s.a * (0.4 + 0.6 * Math.sin(TAU * (ph + s.ph)) ** 2); glow(ctx, fx(s.x), fy(s.y), 0.01 * w * 2, '#ffffff', a * 0.6); });
    glow(ctx, cx, cy, R0 * 1.9, mood.rim[1], 0.22);
    ctx.globalCompositeOperation = 'source-over';
    const confetti = back => {
      const n = Math.round(220 * p.confetti), mg = 30 * u;
      m.conf.forEach((c, i) => {
        if (i >= n || c.back !== back) return;
        const y = fract(c.y + c.k * ph) * (H + 2 * mg) - mg, x = c.x * W + Math.sin(TAU * (c.n * ph + c.ph)) * 0.04 * w * c.amp, rot = TAU * (c.rot * ph + c.rp), fl = Math.cos(rot * 1.0), cw = 0.016 * w * c.s;
        ctx.save(); ctx.translate(x, y); ctx.rotate(rot * 0.5); ctx.scale(Math.max(0.12, Math.abs(fl)), 1); ctx.fillStyle = mood.conf[c.c % mood.conf.length]; ctx.globalAlpha = back ? 0.7 : 1; ctx.fillRect(-cw / 2, -cw, cw, cw * 2); ctx.restore();
      });
      ctx.globalAlpha = 1;
    };
    confetti(true);
    /* Schatten, Zierrand, Zifferblatt */
    ctx.save(); ctx.translate(cx + 0.02 * w, cy + 0.04 * w); const sg = ctx.createRadialGradient(0, 0, R0 * 0.9, 0, 0, R0 * 1.35); sg.addColorStop(0, rgba('#000000', 0.55)); sg.addColorStop(1, rgba('#000000', 0)); ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(0, 0, R0 * 1.35, 0, TAU); ctx.fill(); ctx.restore();
    const rg = ctx.createLinearGradient(cx - R0, cy - R0, cx + R0, cy + R0); rg.addColorStop(0, mood.rim[0]); rg.addColorStop(0.45, mood.rim[1]); rg.addColorStop(0.7, mood.rim[2]); rg.addColorStop(1, mood.rim[1]);
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(cx, cy, R0 * 1.13, 0, TAU); ctx.fill();
    ctx.strokeStyle = rgba('#ffffff', 0.55); ctx.lineWidth = 0.008 * w; ctx.beginPath(); ctx.arc(cx, cy, R0 * 1.12, 0, TAU); ctx.stroke(); ctx.strokeStyle = rgba('#000000', 0.45); ctx.lineWidth = 0.008 * w; ctx.beginPath(); ctx.arc(cx, cy, R0 * 1.02, 0, TAU); ctx.stroke();
    const fg = ctx.createRadialGradient(cx - R0 * 0.2, cy - R0 * 0.25, R0 * 0.1, cx, cy, R0); fg.addColorStop(0, mood.face[0]); fg.addColorStop(1, mood.face[1]);
    ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(cx, cy, R0, 0, TAU); ctx.fill();
    /* Striche und Ziffern */
    ctx.strokeStyle = mood.ink;
    for (let i = 0; i < 60; i++) { const a = TAU * i / 60, big = i % 5 === 0, r0 = R0 * (big ? 0.84 : 0.9), r1 = R0 * 0.96; ctx.lineWidth = (big ? 0.016 : 0.006) * w; ctx.beginPath(); ctx.moveTo(cx + Math.sin(a) * r0, cy - Math.cos(a) * r0); ctx.lineTo(cx + Math.sin(a) * r1, cy - Math.cos(a) * r1); ctx.stroke(); }
    ctx.fillStyle = mood.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '700 ' + Math.round(R0 * 0.27) + 'px Georgia, "Times New Roman", serif';
    for (let i = 1; i <= 12; i++) { const a = TAU * i / 12; ctx.fillText(String(i), cx + Math.sin(a) * R0 * 0.7, cy - Math.cos(a) * R0 * 0.7); }
    
    /* Zeiger: 23:59 (Stunde knapp vor zwoelf, Minute bei 59, Minutenzeiger zittert leicht), Sekundenzeiger macht eine Umdrehung je Schleife */
    const hand = (ang, len, wd, tail, col) => {
      const sx = Math.sin(ang), sy = -Math.cos(ang), nx = -sy, ny = sx, bx = cx - sx * tail, by = cy - sy * tail, ex = cx + sx * len, ey = cy + sy * len;
      const g = ctx.createLinearGradient(cx + nx * wd, cy + ny * wd, cx - nx * wd, cy - ny * wd); g.addColorStop(0, mix(col, '#ffffff', 0.35)); g.addColorStop(0.5, col); g.addColorStop(1, mix(col, '#000000', 0.5));
      ctx.fillStyle = g; poly(ctx, [bx + nx * wd * 0.6, by + ny * wd * 0.6, cx + nx * wd, cy + ny * wd, ex, ey, cx - nx * wd, cy - ny * wd, bx - nx * wd * 0.6, by - ny * wd * 0.6]); ctx.fill();
    };
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.4)';
    hand(TAU * (11 + 59 / 60) / 12 + 0.0, R0 * 0.5, 0.032 * w, R0 * 0.1, mood.hand);
    hand(TAU * 59 / 60 + 0.012 * Math.sin(TAU * 3 * ph), R0 * 0.8, 0.022 * w, R0 * 0.12, mood.hand);
    ctx.restore();
    const NT = Math.round(L.PERIOD * 2), sa = p.second === 'sweep' ? TAU * ph : TAU * (Math.floor(ph * NT) + step(fract(ph * NT) / 0.3)) / NT;
    ctx.strokeStyle = '#e02a38'; ctx.lineWidth = 0.005 * w; ctx.beginPath(); ctx.moveTo(cx - Math.sin(sa) * R0 * 0.2, cy + Math.cos(sa) * R0 * 0.2); ctx.lineTo(cx + Math.sin(sa) * R0 * 0.92, cy - Math.cos(sa) * R0 * 0.92); ctx.stroke();
    ctx.fillStyle = '#e02a38'; ctx.beginPath(); ctx.arc(cx + Math.sin(sa) * R0 * 0.6, cy - Math.cos(sa) * R0 * 0.6, 0.012 * w, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(cx - Math.sin(sa) * R0 * 0.2, cy + Math.cos(sa) * R0 * 0.2, 0.01 * w, 0, TAU); ctx.fill();
    const cg = ctx.createRadialGradient(cx - 0.004 * w, cy - 0.004 * w, 0, cx, cy, 0.03 * w); cg.addColorStop(0, mood.rim[0]); cg.addColorStop(1, mood.rim[2]); ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(cx, cy, 0.028 * w, 0, TAU); ctx.fill();
    /* Glasreflex und Glanz, der einmal um den Rand laeuft */
    ctx.globalCompositeOperation = 'lighter';
    const gl = ctx.createLinearGradient(cx - R0, cy - R0, cx, cy); gl.addColorStop(0, rgba('#ffffff', 0.35)); gl.addColorStop(1, rgba('#ffffff', 0));
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(cx, cy, R0 * 0.97, Math.PI * 1.05, Math.PI * 1.5); ctx.arc(cx, cy, R0 * 0.8, Math.PI * 1.5, Math.PI * 1.05, true); ctx.closePath(); ctx.fill();
    const ga = TAU * ph - Math.PI / 2; glow(ctx, cx + Math.cos(ga) * R0 * 1.08, cy + Math.sin(ga) * R0 * 1.08, R0 * 0.28, '#ffffff', 0.7 * p.shine); glow(ctx, cx + Math.cos(ga + Math.PI) * R0 * 1.08, cy + Math.sin(ga + Math.PI) * R0 * 1.08, R0 * 0.16, mood.rim[0], 0.5 * p.shine);
    m.glit.forEach(g => { const a = Math.pow(Math.max(0, Math.sin(TAU * (2 * ph + g.ph))), 4); if (a > 0.05) { const gx = cx + Math.cos(g.a) * R0 * g.r, gy = cy + Math.sin(g.a) * R0 * g.r; glow(ctx, gx, gy, 0.03 * w, '#ffffff', a * 0.8 * p.shine); ctx.strokeStyle = rgba('#ffffff', a * 0.8 * p.shine); ctx.lineWidth = 1.6 * u; ctx.beginPath(); ctx.moveTo(gx - 0.02 * w * a, gy); ctx.lineTo(gx + 0.02 * w * a, gy); ctx.moveTo(gx, gy - 0.02 * w * a); ctx.lineTo(gx, gy + 0.02 * w * a); ctx.stroke(); } });
    ctx.globalCompositeOperation = 'source-over';
    confetti(false);
    const vg = ctx.createRadialGradient(cx, cy, R0 * 1.2, cx, cy, Math.max(W, H) * 0.75); vg.addColorStop(0, rgba('#000000', 0)); vg.addColorStop(1, rgba('#000000', 0.5)); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  L.reg('clock', {
    label: 'Uhr', code: 'UH', thumbSeed: 3,
    params: [
      { k: 'second', label: 'Sekundenzeiger', opts: [['tick', 'Tickend'], ['sweep', 'Gleitend']], def: 'tick' },
      { k: 'mood', label: 'Farbstimmung', opts: [['gold', 'Gold'], ['silver', 'Silber'], ['rose', 'Rosé']], def: 'gold' },
      { k: 'confetti', label: 'Konfetti', min: 0, max: 1, step: 0.01, def: 0.6 },
      { k: 'shine', label: 'Glanz', min: 0, max: 1, step: 0.01, def: 0.8 }
    ],
    build, draw,
    info(m, p) { return tr('23:59 · Schleife {s} s', { s: L.PERIOD }); }
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = { MOODS };
})(typeof self !== 'undefined' ? self : this);
