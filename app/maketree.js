'use strict';
/* i18n-done (Stufe 16): Erzeuger- und Reglernamen als Daten (Schluessel) auf Deutsch, englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16: Erzeuger "Tannenbaum" (id 'xmastree'). Meldet sich ueber DotMakers.register an (Hilfen: makeloop.js).

   Gemalter Tannenbaum (Runde 2): fuenf Zweiglagen aus Hunderten einzelner Nadelstriche mit Licht von der Lichterkette, Schattenwurf der oberen Lage auf die
   untere, Lichterkette mit flackernden Kugeln und Lichtschein auf den Zweigen, glaenzende Christbaumkugeln, Schnee auf den Aesten, Geschenke am Fuss,
   Stern mit Strahlen, Bokeh im Hintergrund, fallender Schnee in drei Tiefenebenen. Schleife von 8 Sekunden, alles ganzzahlig je Schleife. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const M = root.DotMakers || (typeof require !== 'undefined' ? require('./makers.js') : null);
  const L = root.DotMakeLoop || (typeof require !== 'undefined' ? require('./makeloop.js') : null);
  if (!M || !L) return;
  const { TAU, clamp, lerp, mix, rgba, glow, poly, vgrad } = L;

  const MOODS = {
    mixed: ['#ff3b4e', '#ffd23a', '#38b6ff', '#ff5cf0', '#3aff9a', '#ff9a2e'],
    warm: ['#ffd23a', '#ff9a2e', '#fff0b0', '#ff6a4a', '#ffc65a'],
    cold: ['#38b6ff', '#8fe8ff', '#ffffff', '#7a8cff', '#c6a0ff']
  };
  /* Zweiglagen: Spitze y, Fuss y (Bruchteile der Buehnenhoehe), halbe Breite (Bruchteil der Buehnenbreite) */
  const TIERS = [[0.215, 0.35, 0.14], [0.30, 0.46, 0.21], [0.385, 0.57, 0.28], [0.475, 0.68, 0.35], [0.565, 0.79, 0.42]];
  const GIFTS = [{ x: -0.30, w: 0.15, h: 0.10, c: '#d02a3a', r: '#ffd24a' }, { x: -0.13, w: 0.1, h: 0.07, c: '#2a6ad0', r: '#e8f0ff' }, { x: 0.20, w: 0.17, h: 0.12, c: '#1f9a5a', r: '#ff5a5a' }, { x: 0.36, w: 0.1, h: 0.075, c: '#8a3ad0', r: '#ffd24a' }];

  function build(p, seed, W, H) {
    const R = M.rng(seed * 5393 + 17), stars = [], bulbs = [], snow = [], needles = [], balls = [], bokeh = [];
    for (let i = 0; i < 70; i++) stars.push({ x: R(), y: R() * 0.7, r: 0.5 + R() * 1.0, ph: R(), a: 0.3 + R() * 0.6 });
    for (let i = 0; i < 16; i++) bokeh.push({ x: R(), y: 0.1 + R() * 0.65, r: 0.02 + R() * 0.05, col: Math.floor(R() * 6), ph: R(), k: 1 + Math.floor(R() * 2), a: 0.08 + R() * 0.14 });
    TIERS.forEach((tr0, i) => {
      const n = 9 + 3 * i;
      for (let j = 0; j < n; j++) bulbs.push({ tier: i, u: clamp((j + 0.5 + (R() - 0.5) * 0.5) / n, 0.02, 0.98), col: Math.floor(R() * 6), ph: R(), k: 1 + Math.floor(R() * 3), rank: R(), big: R() < 0.12 });
      for (let j = 0; j < 12; j++) snow.push({ tier: i, side: j % 2 ? 1 : -1, t: 0.1 + 0.85 * R(), s: 0.7 + 0.8 * R(), rank: R() });
      const nn = 150 + 70 * i, arr = [];
      for (let j = 0; j < nn; j++) { const v = Math.sqrt(R()), uu = (R() * 2 - 1); arr.push({ v: 0.04 + 0.95 * v, u: uu, a: R(), s: R(), l: 0.8 + R() * 0.7 }); }
      needles.push(arr);
      if (i > 0) for (let j = 0; j < 3; j++) balls.push({ tier: i, u: (j + 0.5 + (R() - 0.5) * 0.5) / 3 * 2 - 1, col: Math.floor(R() * 6), r: 0.02 + R() * 0.012, len: 0.02 + R() * 0.025 });
    });
    return { W, H, stars, bulbs, snow, needles, balls, bokeh, flakes: L.flakes(R, 520) };
  }

  const tierPath = (ctx, cx, ya, yb, hw, ns, dy) => {
    ctx.beginPath(); ctx.moveTo(cx, ya + dy); ctx.lineTo(cx + hw, yb + dy);
    for (let k = ns - 1; k >= 0; k--) { const x0 = cx - hw + (2 * hw) * (k + 1) / ns, x1 = cx - hw + (2 * hw) * k / ns; ctx.quadraticCurveTo((x0 + x1) / 2, yb + dy + (yb - ya) * 0.2, x1, yb + dy); }
    ctx.closePath();
  };

  function draw(ctx, m, p, W, H, t, prog, env) {
    const ph = L.tph(t), st = L.stage(W, H), w = st.w, u = st.u, tempo = p.twinkle === 'fast' ? 2 : 1;
    const fx = sx => st.x + sx * st.w, fy = sy => st.y + sy * st.h, cols = MOODS[p.mood] || MOODS.mixed, cx = fx(0.5);
    ctx.save();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.fillStyle = vgrad(ctx, 0, H, [[0, '#03061a'], [0.55, '#0a1244'], [1, '#121c60']]); ctx.fillRect(0, 0, W, H);
    m.stars.forEach(s => { const a = s.a * (0.5 + 0.5 * Math.sin(TAU * (ph * tempo + s.ph))); ctx.fillStyle = rgba('#ffffff', a); const r = s.r * 1.5 * u; ctx.fillRect(fx(s.x) - r, fy(s.y) - r, r * 2, r * 2); });
    /* Bokeh: ferne Lichter ausser Fokus */
    ctx.globalCompositeOperation = 'lighter';
    m.bokeh.forEach(b => { const a = b.a * (0.6 + 0.4 * Math.sin(TAU * (b.k * ph + b.ph))); glow(ctx, fx(b.x), fy(b.y), b.r * w * 1.6, cols[b.col % cols.length], a * 1.6); });
    ctx.globalCompositeOperation = 'source-over';
    /* ferne verschneite Huegel */
    ctx.fillStyle = vgrad(ctx, fy(0.72), fy(0.86), [[0, '#2a3a8a'], [1, '#141c58']]); ctx.beginPath(); ctx.moveTo(0, fy(0.86)); ctx.lineTo(0, fy(0.76)); ctx.quadraticCurveTo(fx(0.25), fy(0.7), fx(0.5), fy(0.76)); ctx.quadraticCurveTo(fx(0.8), fy(0.8), W, fy(0.72)); ctx.lineTo(W, fy(0.86)); ctx.closePath(); ctx.fill();
    /* Schneeboden mit Lichtschein vom Baum */
    {
      ctx.fillStyle = vgrad(ctx, fy(0.8), H, [[0, '#9aa8e8'], [0.25, '#4a58b0'], [1, '#141a50']]);
      ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, fy(0.88)); ctx.quadraticCurveTo(fx(0.25), fy(0.8), fx(0.5), fy(0.82)); ctx.quadraticCurveTo(fx(0.78), fy(0.85), W, fy(0.79)); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
      ctx.save(); ctx.translate(cx, fy(0.86)); ctx.scale(1, 0.22); ctx.globalCompositeOperation = 'lighter'; glow(ctx, 0, 0, w * 0.75, '#ffb070', 0.3); ctx.restore();
      ctx.globalCompositeOperation = 'source-over';
      ctx.save(); ctx.translate(cx, fy(0.835)); ctx.scale(1, 0.12); const sg = ctx.createRadialGradient(0, 0, 0, 0, 0, w * 0.5); sg.addColorStop(0, rgba('#0a1040', 0.7)); sg.addColorStop(1, rgba('#0a1040', 0)); ctx.fillStyle = sg; ctx.fillRect(-w * 0.5, -w * 0.5, w, w); ctx.restore();
    }
    /* Stamm */
    ctx.fillStyle = '#7a4424'; ctx.fillRect(cx - 0.04 * w, fy(0.76), 0.08 * w, st.h * 0.075);
    /* Zweiglagen von unten nach oben; die obere wirft Schatten auf die untere */
    const lit = [];
    m.bulbs.forEach(b => { if (b.rank > p.lights) return; lit.push(b); });
    for (let i = TIERS.length - 1; i >= 0; i--) {
      const T = TIERS[i], ya = fy(T[0]), yb = fy(T[1]), hw = T[2] * w, ns = 4 + i, hh = yb - ya;
      if (i < TIERS.length - 1) {
        const T2 = TIERS[i + 1]; ctx.save(); tierPath(ctx, cx, fy(T2[0]), fy(T2[1]), T2[2] * w, 4 + i + 1, 0); ctx.clip();
        [0.05, 0.1, 0.16].forEach(o => { ctx.fillStyle = rgba('#00140a', 0.28); tierPath(ctx, cx, ya, yb, hw * (1 + o * 0.5), ns, hh * o); ctx.fill(); });
        ctx.restore();
      }
      const g = ctx.createLinearGradient(cx - hw, 0, cx + hw, 0);
      g.addColorStop(0, '#0a5a38'); g.addColorStop(0.35, '#1f9c5c'); g.addColorStop(0.7, '#127a46'); g.addColorStop(1, '#063e28');
      ctx.fillStyle = g; tierPath(ctx, cx, ya, yb, hw, ns, 0); ctx.fill();
      ctx.save(); tierPath(ctx, cx, ya, yb, hw, ns, 0); ctx.clip();
      const sh = ctx.createLinearGradient(0, ya, 0, yb + hh * 0.2); sh.addColorStop(0, rgba('#00140a', 0)); sh.addColorStop(0.7, rgba('#00140a', 0.1)); sh.addColorStop(1, rgba('#00140a', 0.55));
      ctx.fillStyle = sh; ctx.fillRect(cx - hw, ya, hw * 2, hh * 1.25);
      /* Nadeln: kurze Striche nach aussen und unten, links heller */
      m.needles[i].forEach(nd => {
        const x = cx + nd.u * hw * nd.v, y = ya + hh * nd.v, ang = Math.PI / 2 + Math.sign(nd.u || 1) * (0.35 + 0.55 * Math.abs(nd.u)) + (nd.a - 0.5) * 0.5, len = (0.016 + 0.018 * nd.l) * w;
        const lightness = clamp(0.5 - nd.u * 0.4 + (nd.s - 0.5) * 0.7 - nd.v * 0.1, 0, 1);
        ctx.strokeStyle = mix('#04402a', '#6af0a0', lightness); ctx.lineWidth = 0.0045 * w * (0.7 + nd.l * 0.4);
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); ctx.stroke();
      });
      /* Lichtschein der Kugeln auf den Nadeln */
      ctx.globalCompositeOperation = 'lighter';
      lit.forEach(b => { if (b.tier !== i) return; const tw = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(TAU * (b.k * tempo * ph + b.ph)), 2), q = garland(b.tier, b.u); glow(ctx, q[0], q[1] + 0.012 * w, 0.1 * w, cols[b.col % cols.length], 0.4 * tw); });
      ctx.restore();
      ctx.strokeStyle = rgba('#8affc0', 0.28); ctx.lineWidth = 0.005 * w; ctx.beginPath(); ctx.moveTo(cx, ya); ctx.lineTo(cx - hw, yb); ctx.stroke();
    }
    function garland(i, uu) { const T = TIERS[i], yl = lerp(T[0], T[1], 0.62), hwl = T[2] * 0.6; const x = lerp(-hwl, hwl, uu); return [cx + x * w, fy(yl) + st.h * (0.03 + 0.004 * i) * (1 - Math.pow(2 * uu - 1, 2))]; }
    /* Schnee auf den Aesten */
    m.snow.forEach(s => {
      if (s.rank > p.snow * 1.5) return;
      const T = TIERS[s.tier], x = cx + s.side * T[2] * w * s.t, y = fy(T[0]) + (fy(T[1]) - fy(T[0])) * s.t;
      const g = ctx.createRadialGradient(x, y - 0.004 * w, 0, x, y, 0.03 * w * s.s); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#b8c8f0');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, 0.027 * w * s.s, 0.013 * w * s.s, s.side * 0.5, 0, TAU); ctx.fill();
    });
    /* Kette: Seil, Kugeln mit Funkeln */
    ctx.strokeStyle = rgba('#fff4d0', 0.55); ctx.lineWidth = 0.004 * w;
    TIERS.forEach((T, i) => { ctx.beginPath(); for (let k = 0; k <= 20; k++) { const q = garland(i, k / 20); if (k === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); } ctx.stroke(); });
    const bl = [];
    lit.forEach(b => {
      const q = garland(b.tier, b.u), col = cols[b.col % cols.length], tw = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(TAU * (b.k * tempo * ph + b.ph)), 2), r = (b.big ? 0.022 : 0.015) * w;
      ctx.fillStyle = rgba(mix(col, '#ffffff', 0.25 * tw), 0.6 + 0.4 * tw); ctx.beginPath(); ctx.arc(q[0], q[1] + r, r, 0, TAU); ctx.fill();
      bl.push([q[0], q[1] + r, r, col, tw]);
    });
    ctx.globalCompositeOperation = 'lighter';
    bl.forEach(b => { glow(ctx, b[0], b[1], b[2] * 3.4, b[3], 0.9 * b[4]); glow(ctx, b[0], b[1], b[2] * 1.2, '#ffffff', 0.7 * b[4]); });
    ctx.globalCompositeOperation = 'source-over';
    /* Christbaumkugeln mit Glanzpunkt */
    m.balls.forEach(b => {
      const T = TIERS[b.tier], v = 0.92, x = cx + b.u * T[2] * w * 0.82, y = fy(lerp(T[0], T[1], v)) + 0.02 * st.h, col = cols[(b.col + 2) % cols.length], r = b.r * w;
      ctx.strokeStyle = rgba('#fff4d0', 0.6); ctx.lineWidth = 0.003 * w; ctx.beginPath(); ctx.moveTo(x, y - b.len * w); ctx.lineTo(x, y); ctx.stroke();
      const g = ctx.createRadialGradient(x - r * 0.35, y + r - r * 0.35, r * 0.1, x, y + r, r * 1.05); g.addColorStop(0, mix(col, '#ffffff', 0.55)); g.addColorStop(0.5, col); g.addColorStop(1, mix(col, '#000000', 0.55));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y + r, r, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba('#ffffff', 0.9); ctx.beginPath(); ctx.arc(x - r * 0.38, y + r - r * 0.42, r * 0.2, 0, TAU); ctx.fill();
    });
    /* Geschenke am Fuss */
    GIFTS.forEach(gf => {
      const gw = gf.w * w, gh = gf.h * w, x0 = cx + gf.x * w - gw / 2, y1 = fy(0.865) + (gf.x > 0 ? 0.012 : 0.02) * st.h, y0 = y1 - gh, top = gw * 0.12;
      ctx.save(); ctx.translate(x0 + gw / 2, y1); ctx.scale(1, 0.2); ctx.fillStyle = rgba('#050a30', 0.5); ctx.beginPath(); ctx.arc(0, 0, gw * 0.62, 0, TAU); ctx.fill(); ctx.restore();
      const g = ctx.createLinearGradient(x0, 0, x0 + gw, 0); g.addColorStop(0, mix(gf.c, '#ffffff', 0.2)); g.addColorStop(0.7, gf.c); g.addColorStop(1, mix(gf.c, '#000000', 0.45));
      ctx.fillStyle = g; ctx.fillRect(x0, y0, gw, gh);
      ctx.fillStyle = mix(gf.c, '#ffffff', 0.35); poly(ctx, [x0, y0, x0 + top, y0 - top, x0 + gw + top, y0 - top, x0 + gw, y0]); ctx.fill();
      ctx.fillStyle = gf.r; ctx.fillRect(x0 + gw * 0.42, y0, gw * 0.16, gh); poly(ctx, [x0 + gw * 0.42, y0, x0 + gw * 0.42 + top * 0.8, y0 - top * 0.8, x0 + gw * 0.58 + top * 0.8, y0 - top * 0.8, x0 + gw * 0.58, y0]); ctx.fill();
      ctx.fillStyle = gf.r; [-1, 1].forEach(sd => { ctx.beginPath(); ctx.ellipse(x0 + gw * 0.5 + sd * gw * 0.13, y0 - top * 0.9 - gw * 0.05, gw * 0.14, gw * 0.07, sd * 0.5, 0, TAU); ctx.fill(); });
    });
    /* Stern mit Strahlen */
    {
      const sx0 = cx, sy0 = fy(0.19), pulse = 1 + 0.07 * Math.sin(TAU * ph), Ro = 0.058 * w * pulse, Ri = Ro * 0.45;
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, sx0, sy0, w * 0.16, '#ffcf55', 0.4 * pulse); glow(ctx, sx0, sy0, w * 0.08, '#fff4c0', 0.8);
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 4 + 0.12 * Math.sin(TAU * ph), rl = w * (k % 2 ? 0.12 : 0.2) * pulse; const g = ctx.createLinearGradient(sx0 - Math.cos(a) * rl, sy0 - Math.sin(a) * rl, sx0 + Math.cos(a) * rl, sy0 + Math.sin(a) * rl); g.addColorStop(0, rgba('#fff0b0', 0)); g.addColorStop(0.5, rgba('#fff0b0', 0.7)); g.addColorStop(1, rgba('#fff0b0', 0)); ctx.strokeStyle = g; ctx.lineWidth = 0.006 * w; ctx.beginPath(); ctx.moveTo(sx0 - Math.cos(a) * rl, sy0 - Math.sin(a) * rl); ctx.lineTo(sx0 + Math.cos(a) * rl, sy0 + Math.sin(a) * rl); ctx.stroke(); }
      ctx.globalCompositeOperation = 'source-over';
      const pts = []; for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? Ri : Ro; pts.push(sx0 + Math.cos(a) * r, sy0 + Math.sin(a) * r); }
      const sg = ctx.createLinearGradient(sx0 - Ro, sy0 - Ro, sx0 + Ro, sy0 + Ro); sg.addColorStop(0, '#fff2a0'); sg.addColorStop(1, '#e8a020');
      ctx.fillStyle = sg; poly(ctx, pts); ctx.fill(); ctx.strokeStyle = '#fff6c0'; ctx.lineWidth = 0.005 * w; ctx.stroke();
      ctx.strokeStyle = rgba('#a06010', 0.5); ctx.lineWidth = 0.003 * w; ctx.beginPath(); for (let k = 0; k < 10; k += 2) { ctx.moveTo(sx0, sy0); ctx.lineTo(pts[k * 2], pts[k * 2 + 1]); } ctx.stroke();
    }
    L.drawFlakes(ctx, m.flakes, 520 * p.snow, W, H, u, ph, tempo === 2 ? 2 : 1, '#f2f6ff', 0.95);
    ctx.restore();
  }

  L.reg('xmastree', {
    label: 'Tannenbaum', code: 'TB', thumbSeed: 3,
    params: [
      { k: 'lights', label: 'Lichter', min: 0, max: 1, step: 0.01, def: 0.8 },
      { k: 'mood', label: 'Farbstimmung', opts: [['mixed', 'Bunt'], ['warm', 'Warmlicht'], ['cold', 'Kalt']], def: 'mixed' },
      { k: 'snow', label: 'Schnee', min: 0, max: 1, step: 0.01, def: 0.35 },
      { k: 'twinkle', label: 'Funkeln', opts: [['calm', 'Ruhig'], ['fast', 'Lebhaft']], def: 'calm' }
    ],
    build, draw,
    info(m, p) { return tr('{n} Lichter · Schleife {s} s', { n: m.bulbs.filter(b => b.rank <= p.lights).length, s: L.PERIOD }); }
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = { MOODS, TIERS };
})(typeof self !== 'undefined' ? self : this);
