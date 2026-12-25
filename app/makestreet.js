'use strict';
/* i18n-done (Stufe 16): Erzeuger- und Reglernamen als Daten (Schluessel) auf Deutsch, englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16: Erzeuger "Nachtstrasse" (id 'nightroad'). Meldet sich ueber DotMakers.register an (Hilfen: makeloop.js).

   Gemalte Nachtszene (Runde 2): Strasse in Fluchtperspektive mit nasser, verschneiter Fahrbahn (Spiegelungen, Pfuetzen), Laternen als lesbare Masten
   mit Ausleger, Lampenkopf und Lichtkegel mit Abfall, Stromleitungen mit Masten, Haeuser mit erleuchteten Fenstern und Tannen am Rand, rosa-violetter
   Horizont mit Dunst, Schnee in drei Tiefenebenen. Schleife von 8 Sekunden (alles ganzzahlig je Schleife).
   Perspektive: Tiefe D (1 = unterer Bildrand), Querrichtung L (+-1 = Strassenrand), Hoehe hg in Kamerahoehen. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const M = root.DotMakers || (typeof require !== 'undefined' ? require('./makers.js') : null);
  const L = root.DotMakeLoop || (typeof require !== 'undefined' ? require('./makeloop.js') : null);
  if (!M || !L) return;
  const { TAU, clamp, mix, rgba, glow, poly, vgrad } = L;

  const MOODS = {
    dusk: { top: '#04061a', mid: '#1b0f4e', hor: '#7a2d98', glow: '#ff5fb0', glow2: '#9a52ff', edge: '#ff93d4', line: '#ffe0b8', lamp: '#ffd27a', flake: '#ffeaf6', roof: '#0a0722' },
    ice: { top: '#030818', mid: '#0b2458', hor: '#1c5aa8', glow: '#43c6ff', glow2: '#5a74ff', edge: '#8fe4ff', line: '#e8f7ff', lamp: '#c4ecff', flake: '#eaf8ff', roof: '#050c20' },
    amber: { top: '#0b0612', mid: '#3a1030', hor: '#8a2a3a', glow: '#ff8a3c', glow2: '#e0306a', edge: '#ffb470', line: '#ffecc0', lamp: '#ffc864', flake: '#fff0dc', roof: '#0d0610' }
  };
  const HOR = 0.47;   /* Horizont (Bruchteil der Buehnenhoehe) */

  function build(p, seed, W, H) {
    const R = M.rng(seed * 6151 + 29), st = L.stage(W, H);
    const stars = [], trees = [], houses = [], pdl = [], poles = [];
    for (let i = 0; i < 46; i++) stars.push({ x: R(), y: R() * 0.34, r: 0.6 + R() * 1.1, ph: R(), a: 0.35 + R() * 0.55 });
    let x = -0.06;
    while (x < 1.08) { const w = 0.012 + R() * 0.02, h = 0.012 + 0.055 * R() * R(); trees.push({ x, w, h }); x += w * (0.55 + R() * 0.5); }
    [30, 22, 16, 12, 9, 7, 5.2].forEach(D => [-1, 1].forEach(sd => {
      if (R() < 0.25) return;
      houses.push({ D, sd, off: 1.9 + R() * 1.4, wl: 1.0 + R() * 0.8, hg: 0.9 + R() * 0.9, roof: R() < 0.7, win: [R() < 0.8, R() < 0.5, R() < 0.6], wc: R() < 0.5 ? 0 : 1 });
    }));
    for (let i = 0; i < 7; i++) pdl.push({ D: 1.7 + R() * 5, Lq: R() * 2 - 1, rx: 0.5 + R() * 0.9, a: 0.5 + R() * 0.5 });
    [3.2, 5.0, 7.6, 11.5, 17, 26].forEach(D => poles.push({ D }));
    return { W, H, vx: 0.5 + (R() - 0.5) * 0.06, stars, trees, houses, pdl, poles, flakes: L.flakes(R, 520), unit: st.u };
  }

  function draw(ctx, m, p, W, H, t, prog, env) {
    const ph = L.tph(t), st = L.stage(W, H), u = st.u, w = st.w, mood = MOODS[p.mood] || MOODS.dusk, tempo = p.tempo === 'fast' ? 2 : 1;
    const fx = sx => st.x + sx * st.w, fy = sy => st.y + sy * st.h, vx = m.vx;
    const P = (D, Lq, hg) => [vx + 0.64 * Lq / D, HOR + (1 - HOR) * (1 - (hg || 0)) / D];
    const pt = a => [fx(a[0]), fy(a[1])];
    const yH = fy(HOR), br = 0.93 + 0.07 * Math.sin(TAU * ph);
    ctx.save();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    /* Himmel mit Dunst am Horizont */
    ctx.fillStyle = vgrad(ctx, 0, yH, [[0, mood.top], [0.45, mix(mood.top, mood.mid, 0.75)], [0.8, mood.mid], [1, mood.hor]]);
    ctx.fillRect(0, 0, W, yH + 1);
    ctx.fillStyle = vgrad(ctx, yH, H, [[0, '#0a0620'], [1, '#04030c']]); ctx.fillRect(0, yH, W, H - yH);
    ctx.globalCompositeOperation = 'lighter';
    ctx.save(); ctx.translate(fx(vx), yH); ctx.scale(1, 0.34);
    glow(ctx, 0, 0, w * 1.3, mood.glow2, 0.75 * br); glow(ctx, 0, 0, w * 0.82, mood.glow, 0.95 * br); glow(ctx, 0, 0, w * 0.3, '#ffffff', 0.35 * br);
    ctx.restore(); ctx.globalCompositeOperation = 'source-over';
    m.stars.forEach(s => { const a = s.a * (0.55 + 0.45 * Math.sin(TAU * (ph + s.ph))); ctx.fillStyle = rgba('#ffffff', a); ctx.fillRect(fx(s.x), fy(s.y), s.r * 2 * u, s.r * 2 * u); });
    /* Waldband (Tannen) mit Dunst */
    ctx.fillStyle = mood.roof;
    m.trees.forEach(q => { poly(ctx, [fx(q.x - q.w), fy(HOR + 0.006), fx(q.x), fy(HOR - q.h), fx(q.x + q.w), fy(HOR + 0.006)]); ctx.fill(); });
    ctx.fillRect(0, fy(HOR - 0.002), W, st.h * 0.012);
    /* Haeuser am Rand: ferne zuerst, mit kleinen erleuchteten Fenstern */
    m.houses.forEach(h => {
      const bc = pt(P(h.D, h.sd * h.off, 0)), tp = pt(P(h.D, h.sd * h.off, h.hg)), ww = st.w * 0.64 * h.wl / h.D, x0 = bc[0] - ww / 2, hh = bc[1] - tp[1];
      const fog = clamp(h.D / 34, 0.05, 0.8);
      ctx.fillStyle = mix(mood.roof, mood.hor, fog * 0.5); ctx.fillRect(x0, tp[1], ww, hh);
      if (h.roof) { poly(ctx, [x0 - ww * 0.06, tp[1], x0 + ww / 2, tp[1] - hh * 0.4, x0 + ww * 1.06, tp[1]]); ctx.fill(); }
      const wc = h.wc ? '#ffd98a' : '#ffb85a';
      h.win.forEach((on, i) => { if (!on) return; const wx = x0 + ww * (0.15 + i * 0.3), wy = tp[1] + hh * 0.25; ctx.fillStyle = rgba(wc, 0.9 * (1 - fog * 0.6)); ctx.fillRect(wx, wy, ww * 0.18, hh * 0.22); });
      ctx.globalCompositeOperation = 'lighter';
      h.win.forEach((on, i) => { if (on) glow(ctx, x0 + ww * (0.24 + i * 0.3), tp[1] + hh * 0.36, ww * 0.35, wc, 0.3 * (1 - fog * 0.6)); });
      ctx.globalCompositeOperation = 'source-over';
    });
    /* Schneeufer */
    [-1, 1].forEach(sd => {
      const a = pt(P(40, sd * 1.0)), b = pt(P(0.5, sd * 1.0)), c = pt(P(0.5, sd * 4)), d = pt(P(40, sd * 4));
      ctx.fillStyle = vgrad(ctx, yH, H, [[0, mix('#0a0620', mood.hor, 0.25)], [0.35, '#0e0c38'], [1, '#07061e']]);
      poly(ctx, [a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1]]); ctx.fill();
      ctx.strokeStyle = rgba(mood.edge, 0.25); ctx.lineWidth = 2 * u; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    });
    /* Strasse: nass, spiegelt Himmel und Laternen */
    {
      const a = pt(P(60, -1)), b = pt(P(0.5, -1)), c = pt(P(0.5, 1)), d = pt(P(60, 1));
      ctx.fillStyle = vgrad(ctx, yH, H, [[0, mix(mood.hor, '#120a30', 0.3)], [0.12, mix(mood.glow2, '#1a1040', 0.55)], [0.5, '#0f0c2c'], [1, '#06051a']]);
      poly(ctx, [a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1]]); ctx.fill();
      ctx.save(); poly(ctx, [a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1]]); ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      ctx.save(); ctx.translate(fx(vx), fy(HOR + 0.12)); ctx.scale(0.3, 1); glow(ctx, 0, 0, st.h * 0.34, mood.glow, 0.5 * br); ctx.restore();
      m.pdl.forEach(q => {
        const g = pt(P(q.D, q.Lq, 0)), rx = st.w * 0.64 * q.rx / q.D * 0.6, ry = rx * 0.16;
        ctx.save(); ctx.translate(g[0], g[1]); ctx.scale(1, ry / rx); glow(ctx, 0, 0, rx, mix(mood.glow, mood.glow2, 0.4), 0.38 * q.a); ctx.restore();
      });
      ctx.restore();
    }
    const ribbon = (Lc, hw, D0, D1, col, minPx) => {
      const wd = D => (minPx ? Math.max(hw, minPx * u * D / (st.w * 0.64 * 2)) : hw), h0 = wd(D0), h1 = wd(D1);
      const a = pt(P(D0, Lc - h0)), b = pt(P(D0, Lc + h0)), c = pt(P(D1, Lc + h1)), d = pt(P(D1, Lc - h1));
      ctx.fillStyle = col; poly(ctx, [a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1]]); ctx.fill();
    };
    [-1, 1].forEach(sd => { ribbon(sd, 0.07, 80, 0.5, rgba(mood.edge, 0.2), 12); ribbon(sd, 0.026, 80, 0.5, rgba(mood.edge, 0.9), 8); });
    {
      const N = 10, Dn = 0.55, Df = 15, S = (Df - Dn) / N;
      for (let i = 0; i < N; i++) { const k = (((i - tempo * ph) % N) + N) % N, D0 = Dn + S * k; ribbon(0, 0.04, D0 + S * 0.5, D0, rgba(mood.line, clamp((Df - D0) / (Df * 0.35), 0, 1) * 0.9)); }
    }
    /* Stromleitungen: Masten rechts am Rand, Drahtbogen zwischen den Masten */
    {
      const prev = [];
      m.poles.forEach((q, i) => {
        const base = pt(P(q.D, 1.75, 0)), top = pt(P(q.D, 1.75, 2.9)), k = 1 / q.D, lw = Math.max(1.5 * u, 12 * u * Math.pow(k, 0.8));
        ctx.strokeStyle = mix('#2a2560', mood.hor, clamp(q.D / 40, 0, 0.6)); ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(base[0], base[1]); ctx.lineTo(top[0], top[1]); ctx.stroke();
        const cr = [pt(P(q.D, 1.75 - 0.55, 2.7)), pt(P(q.D, 1.75 + 0.2, 2.7))];
        ctx.lineWidth = lw * 0.7; ctx.beginPath(); ctx.moveTo(cr[0][0], cr[0][1]); ctx.lineTo(cr[1][0], cr[1][1]); ctx.stroke();
        const wires = [cr[0], [lerpa(cr[0][0], cr[1][0], 0.55), cr[0][1]], cr[1]];
        if (prev.length) { ctx.strokeStyle = rgba(mood.edge, 0.4); ctx.lineWidth = Math.max(1.2 * u, 3 * u * k * 4); wires.forEach((wp, j) => { const pw = prev[j]; ctx.beginPath(); ctx.moveTo(pw[0], pw[1]); ctx.quadraticCurveTo((pw[0] + wp[0]) / 2, (pw[1] + wp[1]) / 2 + 0.05 * st.h * k * 3, wp[0], wp[1]); ctx.stroke(); }); }
        prev.length = 0; wires.forEach(q2 => prev.push(q2));
      });
    }
    /* Laternen: ferne zuerst */
    const lamps = [{ D: 8.5, Lq: -1.55, sd: -1, a: 0.55 }, { D: 4.6, Lq: 1.25, sd: 1, a: 0.75 }, { D: 2.1, Lq: -1.55, sd: -1, a: 1, arm: 1.0 }];
    const flick = 1 + 0.05 * Math.sin(TAU * 3 * ph) + 0.035 * Math.sin(TAU * 7 * ph + 1.3), lampK = p.lamp * flick;
    lamps.forEach(lp => {
      const base = pt(P(lp.D, lp.Lq, 0)), top = pt(P(lp.D, lp.Lq, 2.05)), head = pt(P(lp.D, lp.Lq - lp.sd * (lp.arm || 0.75), 2.0)), g = pt(P(lp.D, lp.Lq - lp.sd * (lp.arm || 0.75), 0));
      const k = 1 / lp.D, lw = Math.max(5 * u, 30 * u * Math.pow(k, 0.85)), rx = st.w * 0.64 * 1.0 * k, ry = rx * 0.2;
      /* Lichtkegel mit Abfall (additiv, innerer Kern heller) und Lichtfleck auf der nassen Strasse */
      ctx.globalCompositeOperation = 'lighter';
      const cone = ctx.createLinearGradient(0, head[1], 0, g[1]);
      cone.addColorStop(0, rgba(mood.lamp, 0.55 * lampK * lp.a)); cone.addColorStop(0.6, rgba(mood.lamp, 0.2 * lampK * lp.a)); cone.addColorStop(1, rgba(mood.lamp, 0.07 * lampK * lp.a));
      ctx.fillStyle = cone; poly(ctx, [head[0], head[1], g[0] - rx, g[1], g[0] + rx, g[1]]); ctx.fill();
      const core = ctx.createLinearGradient(0, head[1], 0, g[1]); core.addColorStop(0, rgba('#fff4d8', 0.35 * lampK * lp.a)); core.addColorStop(1, rgba(mood.lamp, 0.02));
      ctx.fillStyle = core; poly(ctx, [head[0], head[1], g[0] - rx * 0.45, g[1], g[0] + rx * 0.45, g[1]]); ctx.fill();
      ctx.save(); ctx.translate(g[0], g[1]); ctx.scale(1, ry / rx); glow(ctx, 0, 0, rx * 1.25, mood.lamp, 0.7 * lampK * lp.a); glow(ctx, 0, 0, rx * 0.5, '#fff4d8', 0.55 * lampK * lp.a); ctx.restore();
      ctx.save(); ctx.translate(g[0], g[1] + ry * 1.6); ctx.scale(0.2, 1); glow(ctx, 0, 0, st.h * 0.2 * Math.pow(k, 0.6), mood.lamp, 0.4 * lampK * lp.a); ctx.restore();   /* Spiegelung */
      ctx.globalCompositeOperation = 'source-over';
      /* Mast: sich verjuengende Flaeche mit Licht von links und Schatten rechts, Sockel */
      const wb = lw * 1.25, wt = lw * 0.7, pg = ctx.createLinearGradient(base[0] - wb, 0, base[0] + wb, 0);
      pg.addColorStop(0, '#e0d8ff'); pg.addColorStop(0.45, '#9c90e8'); pg.addColorStop(1, '#4a42a0');
      ctx.fillStyle = pg; poly(ctx, [base[0] - wb / 2, base[1], top[0] - wt / 2, top[1], top[0] + wt / 2, top[1], base[0] + wb / 2, base[1]]); ctx.fill();
      ctx.fillStyle = '#3a3480'; poly(ctx, [base[0] - wb * 0.9, base[1], base[0] - wb * 0.5, base[1] - lw * 3.2, base[0] + wb * 0.5, base[1] - lw * 3.2, base[0] + wb * 0.9, base[1]]); ctx.fill();
      /* Ausleger mit Verstrebung */
      ctx.strokeStyle = '#d0c6ff'; ctx.lineWidth = lw * 0.75;
      ctx.beginPath(); ctx.moveTo(top[0], top[1]); ctx.quadraticCurveTo(top[0] + (head[0] - top[0]) * 0.55, top[1] - lw * 2.4, head[0], head[1] - lw * 0.5); ctx.stroke();
      ctx.lineWidth = lw * 0.3; ctx.beginPath(); ctx.moveTo(top[0], top[1] + lw * 4.5); ctx.lineTo(top[0] + (head[0] - top[0]) * 0.5, top[1] - lw * 0.4); ctx.stroke();
      /* Lampenkopf: dunkles Gehaeuse mit heller Unterseite (Linse) */
      const hx = head[0], hy = head[1] - lw * 0.4, hw = lw * 2.3, hh = lw * 0.95;
      const hg = ctx.createLinearGradient(0, hy - hh, 0, hy + hh); hg.addColorStop(0, '#6a5fc0'); hg.addColorStop(1, '#241f58');
      ctx.fillStyle = hg; ctx.beginPath(); ctx.moveTo(hx - hw, hy + hh * 0.2); ctx.quadraticCurveTo(hx - hw * 0.8, hy - hh * 1.2, hx, hy - hh * 1.2); ctx.quadraticCurveTo(hx + hw * 0.8, hy - hh * 1.2, hx + hw, hy + hh * 0.2); ctx.lineTo(hx + hw * 0.8, hy + hh * 0.8); ctx.lineTo(hx - hw * 0.8, hy + hh * 0.8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = rgba(mix(mood.lamp, '#ffffff', 0.6), clamp(0.7 + 0.3 * lampK * lp.a, 0, 1)); ctx.beginPath(); ctx.ellipse(hx, hy + hh * 0.85, hw * 0.72, hh * 0.38, 0, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, hx, hy + hh * 1.1, st.w * 0.18 * Math.pow(k, 0.75), mood.lamp, 0.85 * lampK * lp.a);
      glow(ctx, hx, hy + hh * 1.0, st.w * 0.045 * Math.pow(k, 0.75) + 3 * u, '#ffffff', 0.95 * lampK * lp.a);
      ctx.globalCompositeOperation = 'source-over';
    });
    /* Dunst ueber der Ferne */
    ctx.globalCompositeOperation = 'lighter';
    ctx.save(); ctx.translate(W / 2, yH + st.h * 0.01); ctx.scale(1, 0.12); glow(ctx, 0, 0, W * 0.8, mood.glow2, 0.45); ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
    L.drawFlakes(ctx, m.flakes, 520 * p.snow, W, H, u, ph, tempo, mood.flake, 0.95);
    ctx.restore();
  }
  const lerpa = (a, b, t) => a + (b - a) * t;

  L.reg('nightroad', {
    label: 'Nachtstraße', code: 'NS', thumbSeed: 3,
    params: [
      { k: 'snow', label: 'Schneemenge', min: 0, max: 1, step: 0.01, def: 0.55 },
      { k: 'mood', label: 'Farbstimmung', opts: [['dusk', 'Dämmerung'], ['ice', 'Eis'], ['amber', 'Bernstein']], def: 'dusk' },
      { k: 'lamp', label: 'Laternenlicht', min: 0.2, max: 1.2, step: 0.01, def: 0.9 },
      { k: 'tempo', label: 'Tempo', opts: [['calm', 'Ruhig'], ['fast', 'Lebhaft']], def: 'calm' }
    ],
    build, draw,
    info(m, p) { return tr('{n} Flocken · Schleife {s} s', { n: Math.round(520 * p.snow), s: L.PERIOD / (p.tempo === 'fast' ? 2 : 1) }); }
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = { MOODS };
})(typeof self !== 'undefined' ? self : this);
