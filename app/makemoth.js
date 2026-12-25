'use strict';
/* i18n-done (Stufe 16): Erzeuger- und Reglernamen als Daten (Schluessel) auf Deutsch, englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16 (Runde 4): Erzeuger "Motte" (id 'mothlamp'), das Markenmotiv von Peppermoth. Meldet sich ueber DotMakers.register an (Hilfen: makeloop.js).

   Gemalter Nachtfalter (Pfeffermotte: helle Fluegel mit dunklen Sprenkeln und Baendern) kreist um eine haengende Lampe, die leicht pendelt: Lampenschirm mit Glanz und
   leuchtender Birne, Lichtkegel mit Abfall, Staub, der im Licht schwebt, Lichthof. Schleife 8 oder 12 s: die Motte fliegt einmal rund (Acht), der Fluegelschlag hat
   32 oder 48 Schlaege je Schleife, die Lampe pendelt einmal, der Staub zieht geschlossene Bahnen. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const M = root.DotMakers || (typeof require !== 'undefined' ? require('./makers.js') : null);
  const L = root.DotMakeLoop || (typeof require !== 'undefined' ? require('./makeloop.js') : null);
  if (!M || !L) return;
  const { TAU, clamp, lerp, mix, rgba, glow, poly, vgrad } = L;

  const MOODS = {
    warm: { lamp: '#ffd890', hot: '#fff6dc', halo: '#ffa850', bg0: '#030208', bg1: '#0c0820', bok: '#ff9a50' },
    cold: { lamp: '#bfe0ff', hot: '#f4faff', halo: '#6aa8ff', bg0: '#02040c', bg1: '#060c24', bok: '#7ab4ff' },
    rose: { lamp: '#ffc0d8', hot: '#fff4f8', halo: '#ff6aa0', bg0: '#060208', bg1: '#160820', bok: '#ff7ab8' }
  };

  function build(p, seed, W, H) {
    const R = M.rng(seed * 9091 + 3), bokeh = [], dust = [], specks = [], scales = [];
    for (let i = 0; i < 16; i++) bokeh.push({ x: R(), y: 0.35 + R() * 0.6, r: 0.02 + R() * 0.05, a: 0.03 + R() * 0.06, ph: R(), k: 1 + Math.floor(R() * 2) });
    for (let i = 0; i < 90; i++) dust.push({ x: R(), y: R(), a: 0.01 + 0.03 * R(), b: 0.01 + 0.03 * R(), k: 1 + Math.floor(R() * 2), ph: R(), s: 0.5 + R(), rank: R() });
    for (let i = 0; i < 70; i++) specks.push({ x: R(), y: R(), r: 0.006 + 0.018 * R() * R(), a: 0.5 + 0.5 * R() });
    for (let i = 0; i < 10; i++) scales.push({ ph: R(), dx: (R() - 0.5) * 0.1, s: 0.5 + R() });
    return { W, H, bokeh, dust, specks, scales };
  }

  /* Fluegelumrisse (linke Seite, Einheiten der Spannweite, y nach unten): breite dreieckige Vorderfluegel, kleinere Hinterfluegel */
  const FORE = (c) => { c.moveTo(-0.04, -0.06); c.quadraticCurveTo(-0.27, -0.28, -0.53, -0.04); c.quadraticCurveTo(-0.51, 0.05, -0.45, 0.14); c.quadraticCurveTo(-0.24, 0.17, -0.04, 0.07); c.closePath(); };
  const HIND = (c) => { c.moveTo(-0.04, 0.03); c.quadraticCurveTo(-0.22, 0.06, -0.37, 0.17); c.quadraticCurveTo(-0.36, 0.3, -0.27, 0.35); c.quadraticCurveTo(-0.1, 0.31, -0.04, 0.14); c.closePath(); };
  const eyespot = (ctx, x, y, r) => { ctx.fillStyle = '#1a120a'; ctx.beginPath(); ctx.arc(x, y, r * 1.25, 0, TAU); ctx.fill(); ctx.fillStyle = '#e8d8a8'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.fillStyle = '#2a1a10'; ctx.beginPath(); ctx.arc(x, y, r * 0.62, 0, TAU); ctx.fill(); ctx.fillStyle = '#f0c870'; ctx.beginPath(); ctx.arc(x - r * 0.2, y - r * 0.2, r * 0.22, 0, TAU); ctx.fill(); };

  function draw(ctx, m, p, W, H, t, prog, env) {
    const ph = L.tph(t), st = L.stage(W, H), w = st.w, u = st.u, mood = MOODS[p.mood] || MOODS.warm;
    const fx = sx => st.x + sx * st.w, fy = sy => st.y + sy * st.h;
    const amp = 0.02 + 0.1 * p.swing, th = amp * Math.sin(TAU * ph), pivX = fx(0.5), pivY = st.y - 0.01 * st.h, cord = 0.2 * st.h;
    const lx = pivX + Math.sin(th) * cord, ly = pivY + Math.cos(th) * cord;   /* Aufhaengepunkt der Lampe */
    const sw = 0.13 * w, sh = 0.075 * st.h;   /* Schirm: halbe Breite, Hoehe */
    const bx = lx + Math.sin(th) * 0.0, by = ly + sh * 0.95, fk = 0.96 + 0.03 * Math.sin(TAU * 3 * ph);
    ctx.save();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.fillStyle = vgrad(ctx, 0, H, [[0, mood.bg0], [0.5, mood.bg1], [1, mood.bg0]]); ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    m.bokeh.forEach(b => glow(ctx, fx(b.x), fy(b.y), b.r * w * 1.7, mood.bok, b.a * (0.6 + 0.4 * Math.sin(TAU * (b.k * ph + b.ph))) * 1.5));
    glow(ctx, bx, by, w * 0.7, mood.halo, 0.26 * fk);
    /* Lichtkegel mit Abfall: breite Spitze unter dem Schirm, nach unten ausfaechernd */
    const cone = ctx.createLinearGradient(0, by, 0, fy(0.98)); cone.addColorStop(0, rgba(mood.lamp, 0.34 * fk)); cone.addColorStop(0.45, rgba(mood.lamp, 0.09)); cone.addColorStop(1, rgba(mood.lamp, 0.01));
    ctx.fillStyle = cone; poly(ctx, [bx - sw * 0.9, by, bx + sw * 0.9, by, bx + w * 0.62, fy(0.98), bx - w * 0.62, fy(0.98)]); ctx.fill();
    ctx.save(); ctx.translate(bx, fy(0.95)); ctx.scale(1, 0.14); glow(ctx, 0, 0, w * 0.6, mood.lamp, 0.18); ctx.restore();
    /* Staub im Licht: geschlossene Bahnen */
    m.dust.forEach(d => {
      if (d.rank > p.dust) return;
      const x = fx(d.x) + d.a * w * Math.sin(TAU * (d.k * ph + d.ph)), y = fy(0.18 + d.y * 0.75) + d.b * st.h * Math.cos(TAU * (d.k * ph + d.ph));
      const dy = (y - by) / st.h, spread = (0.1 + 0.9 * clamp(dy / 0.8, 0, 1.2)) * w * 0.62, inCone = dy > 0 ? clamp(1 - Math.abs(x - bx) / spread, 0, 1) : 0;
      const a = inCone * (1 - clamp(dy / 0.85, 0, 1)) * (0.4 + 0.6 * Math.sin(TAU * (2 * ph + d.ph)) ** 2);
      if (a > 0.02) glow(ctx, x, y, (0.004 + 0.005 * d.s) * w * 2.4, mood.hot, a);
    });
    ctx.globalCompositeOperation = 'source-over';
    /* Schnur und Lampe (pendelt um den Aufhaengepunkt oben) */
    ctx.strokeStyle = '#2a2430'; ctx.lineWidth = 0.006 * w; ctx.beginPath(); ctx.moveTo(pivX, pivY); ctx.lineTo(lx, ly); ctx.stroke();
    ctx.save(); ctx.translate(lx, ly); ctx.rotate(th);
    ctx.fillStyle = '#4a4458'; ctx.fillRect(-0.012 * w, -0.012 * st.h, 0.024 * w, 0.02 * st.h);
    const sg = ctx.createLinearGradient(-sw, 0, sw, 0); sg.addColorStop(0, '#2a2a3a'); sg.addColorStop(0.3, '#d8d4c4'); sg.addColorStop(0.5, '#fffaf0'); sg.addColorStop(0.75, '#a8a498'); sg.addColorStop(1, '#2a2832');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.moveTo(-sw, sh); ctx.bezierCurveTo(-sw * 0.95, sh * 0.25, -sw * 0.45, 0.02 * st.h, 0, 0.01 * st.h); ctx.bezierCurveTo(sw * 0.45, 0.02 * st.h, sw * 0.95, sh * 0.25, sw, sh); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = rgba('#ffffff', 0.7); ctx.lineWidth = 0.004 * w; ctx.beginPath(); ctx.moveTo(-sw * 0.97, sh * 0.9); ctx.bezierCurveTo(-sw * 0.9, sh * 0.3, -sw * 0.5, 0.025 * st.h, -0.01 * w, 0.014 * st.h); ctx.stroke();
    ctx.fillStyle = mix(mood.lamp, '#ffffff', 0.5); ctx.beginPath(); ctx.ellipse(0, sh, sw, 0.012 * st.h, 0, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, bx, by + 0.005 * st.h, w * 0.2, mood.lamp, 0.95 * fk); glow(ctx, bx, by + 0.005 * st.h, w * 0.08, '#ffffff', 1);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = rgba(mood.hot, 0.95); ctx.beginPath(); ctx.arc(bx, by + 0.012 * st.h, 0.032 * w, 0, TAU); ctx.fill();
    /* Motte (Runde 6b): eine klare Silhouette in Draufsicht - Fluegel als breites Dreieck (Delta), dicker kurzer Koerper, zwei kurze gefiederte Fuehler.
       Grosse Flaechen und Kanten statt Muster: helle cremegraue Fluegel, zwei dunkle Querbaender, dunkler Rand. Flug als Ellipse um die Lampe, Kopf neigt sich in Flugrichtung,
       Fluegelschlag nur als leichtes Oeffnen und Schliessen (16 oder 24 Schlaege je Schleife). */
    const S = 0.42 * w, ang = TAU * ph + 0.4, mx = bx + 0.2 * w * Math.cos(ang), my = by + 0.2 * st.h + 0.15 * st.h * Math.sin(ang);
    const head = -0.6 * Math.sin(ang);   /* Kopf neigt sich in Flugrichtung */
    const beats = p.wings === 'fast' ? 24 : 16, fl = Math.sin(TAU * beats * ph), wv = 0.8 + 0.2 * (0.5 + 0.5 * fl);
    ctx.save(); ctx.translate(mx, my); ctx.rotate(head); ctx.scale(S, S); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const DELTA = c => { c.moveTo(-0.03, -0.08); c.quadraticCurveTo(-0.22, 0.04, -0.46, 0.42); c.quadraticCurveTo(-0.4, 0.52, -0.26, 0.53); c.quadraticCurveTo(-0.12, 0.52, -0.03, 0.46); c.closePath(); };
    [-1, 1].forEach(side => {
      ctx.save(); ctx.scale(side * wv, 1);
      const g = ctx.createLinearGradient(-0.5, 0, 0, 0); g.addColorStop(0, '#d6cdb8'); g.addColorStop(1, '#f2ead6');
      ctx.fillStyle = g; ctx.beginPath(); DELTA(ctx); ctx.fill();
      ctx.save(); ctx.beginPath(); DELTA(ctx); ctx.clip();
      ctx.strokeStyle = '#3a2c20'; ctx.lineCap = 'butt'; ctx.lineWidth = 0.075; ctx.beginPath(); ctx.moveTo(-0.5, 0.2); ctx.quadraticCurveTo(-0.25, 0.15, 0, 0.24); ctx.stroke();
      ctx.lineWidth = 0.065; ctx.beginPath(); ctx.moveTo(-0.5, 0.38); ctx.quadraticCurveTo(-0.25, 0.33, 0, 0.4); ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = '#1e140c'; ctx.lineWidth = 0.035; ctx.beginPath(); DELTA(ctx); ctx.stroke();
      ctx.restore();
    });
    ctx.fillStyle = '#2c2016'; ctx.beginPath(); ctx.ellipse(0, 0.2, 0.075, 0.24, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#7a6448'; ctx.beginPath(); ctx.ellipse(0, 0.03, 0.1, 0.11, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#4a3a28'; ctx.beginPath(); ctx.arc(0, -0.1, 0.06, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#2c2016'; ctx.lineWidth = 0.03;
    [-1, 1].forEach(sd => {
      ctx.beginPath(); ctx.moveTo(sd * 0.03, -0.14); ctx.quadraticCurveTo(sd * 0.1, -0.27, sd * 0.17, -0.28); ctx.stroke();
      ctx.lineWidth = 0.018; for (let k = 1; k <= 4; k++) { const q = k / 5, ax = sd * (0.03 + 0.14 * q), ay = -0.14 - 0.14 * Math.sin(q * 1.4); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + sd * 0.035, ay - 0.045); ctx.stroke(); }
      ctx.lineWidth = 0.03;
    });
    ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
    const vg = ctx.createRadialGradient(bx, by, w * 0.3, bx, by, Math.max(W, H) * 0.75); vg.addColorStop(0, rgba('#000000', 0)); vg.addColorStop(1, rgba('#000000', 0.5));
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  L.reg('mothlamp', {
    label: 'Motte', code: 'MO', thumbSeed: 3,
    params: [
      { k: 'wings', label: 'Flügelschlag', opts: [['calm', 'Ruhig'], ['fast', 'Lebhaft']], def: 'calm' },
      { k: 'mood', label: 'Farbstimmung', opts: [['warm', 'Warmlicht'], ['cold', 'Kalt'], ['rose', 'Rosé']], def: 'warm' },
      { k: 'dust', label: 'Staub', min: 0, max: 1, step: 0.01, def: 0.7 },
      { k: 'swing', label: 'Pendel', min: 0, max: 1, step: 0.01, def: 0.5 }
    ],
    build, draw,
    info(m, p) { return tr('{n} Flügelschläge · Schleife {s} s', { n: p.wings === 'fast' ? 24 : 16, s: L.PERIOD }); }
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = { MOODS };
})(typeof self !== 'undefined' ? self : this);
