'use strict';
/* i18n-done (Stufe 16): keine Anzeigetexte, nur Zeichenhilfen */
/* DOT LAB - Stufe 16 (Runde 7): gemeinsame Hilfen der drei Landschafts-Szenen (window.DotMakeLand): Seesteg (makepier.js), Huegel (makehill.js), Gartenfenster (makegarden.js).
   Rein, ohne DOM, in Node testbar.

   Jahreszeit: Regler season 0 bis 3 (0 Fruehling, 1 Sommer, 2 Herbst, 3 Winter). Gleitkommawerte blenden weich zwischen den benachbarten Jahreszeiten: Farben (Himmel, Gras,
   Laub, Wasser), Laubmenge, Bluetenmenge, fallendes Laub, Schnee und Schneedecke stellen sich gemeinsam um. Versteckt: seasonrun = '1' laesst season ueber die Schleife einmal
   von 0 bis 3 laufen (dann ist die Schleife nicht nahtlos: am Ende springt das Bild vom Winter zurueck in den Fruehling).
   Zaehler: jede Szene schreibt nach jedem Bild window.DotLab.S.make.stats = { ... } mit den im Bild tatsaechlich gezeichneten Mengen (writeStats). */
(function (root) {
  const L = root.DotMakeLoop || (typeof require !== 'undefined' ? require('./makeloop.js') : null);
  const M = root.DotMakers || (typeof require !== 'undefined' ? require('./makers.js') : null);
  if (!L || !M) return;
  const { TAU, clamp, lerp, mix, rgba, fract } = L;
  const WORDS = ['spring', 'summer', 'autumn', 'winter'];

  /* Jahreszeit als Zahl 0..3 (seasonrun: Lauf ueber die Schleife) */
  const seasonOf = (p, ph) => { let s = +(p && p.season); if (!(s >= 0)) s = 1; s = clamp(s, 0, 3); if (p && String(p.seasonrun) === '1') s = 3 * ph; return s; };
  const seg = s => { const i = Math.min(2, Math.floor(s)); return [i, s - i]; };
  const sn = (a, s) => { const q = seg(s); return lerp(a[q[0]], a[q[0] + 1], q[1]); };
  const sc = (a, s) => { const q = seg(s); return mix(a[q[0]], a[q[0] + 1], q[1]); };
  const word = s => WORDS[clamp(Math.round(s), 0, 3)];

  /* Reihen je Jahreszeit: [Fruehling, Sommer, Herbst, Winter] */
  const T = {
    skyTop: ['#3fa8f0', '#1f8fee', '#5b9fd6', '#9cc4e8'], skyBot: ['#d8f1ff', '#b8e8ff', '#fbe3b8', '#d4e2f2'], haze: ['#c4ecd6', '#b0e6ee', '#f6d8a8', '#c8d8ec'],
    hill1: ['#7fd3a0', '#5fc48c', '#cdae62', '#b8cce4'], hill2: ['#6cc84c', '#3fb24c', '#c68e34', '#c4d6ea'],
    grass: ['#82d63c', '#4cbb3a', '#c8b034', '#c4d4ea'], grass2: ['#5cb62c', '#2f9a35', '#a8801f', '#a8bcd8'],
    leaf: ['#98e04c', '#3fb040', '#f09a2c', '#c8d8ea'], leaf2: ['#5fc23a', '#1f8f38', '#cc4a1e', '#b9cfe0'],
    water: ['#46c2e6', '#1fa8dc', '#4aa4c0', '#8cc0e0'], water2: ['#7fdcf0', '#5ac6ec', '#82c0d4', '#b4d4ec'],
    reed: ['#8cc83c', '#4a9a30', '#b8964a', '#d8d0b8'], cloud: ['#ffffff', '#ffffff', '#f6eef0', '#d4e0ee'], sun: ['#fff2b0', '#fff6c8', '#ffd890', '#e0ecff'],
    wall: ['#f6ead4', '#f8eccc', '#f2dcb8', '#d6dce6']
  };
  const N = { sunA: [0.5, 0.8, 0.6, 0.35], leafAmt: [0.85, 1, 0.7, 0], blossom: [1, 0, 0, 0], fall: [0, 0, 1, 0], petals: [0.6, 0, 0, 0], snow: [0, 0, 0, 1], cover: [0, 0, 0, 1], cloudAmt: [0.7, 0.55, 0.8, 0.8], flowers: [1, 0.9, 0.25, 0] };
  function pal(s) {
    const o = { s, word: word(s) };
    Object.keys(T).forEach(k => { o[k] = sc(T[k], s); });
    Object.keys(N).forEach(k => { o[k] = sn(N[k], s); });
    return o;
  }
  const wind = (p, ph) => clamp(+(p && p.wind != null ? p.wind : 0.5), 0, 1) * (0.55 + 0.45 * Math.sin(TAU * ph + 0.6));

  /* ---------- Listen ---------- */
  const mkClouds = (R, n) => { const a = []; for (let i = 0; i < n; i++) a.push({ x: R(), y: 0.05 + 0.25 * R(), s: 0.09 + 0.1 * R(), rank: i / n + 0.001, k: 1 }); return a; };
  const mkFall = (R, n) => { const a = []; for (let i = 0; i < n; i++) a.push({ x: R(), y: R(), z: R(), k: 1 + Math.floor(R() * 2), ph: R(), n: 1 + Math.floor(R() * 2), c: Math.floor(R() * 4), rank: i / n, rot: R() * TAU }); return a; };
  const mkCrown = (R, n) => { const a = []; for (let i = 0; i < n; i++) { const an = R() * TAU, d = Math.sqrt(R()); a.push({ a: an, d, r: 0.16 + 0.16 * R(), rank: R(), rank2: R(), tone: R(), tone2: R() }); } return a.sort((x, y) => Math.sin(x.a) * x.d - Math.sin(y.a) * y.d); };
  const mkBranches = (R, depth) => {
    const out = [];
    (function rec(x, y, ang, len, w, d) {
      if (d > depth) return;
      const x1 = x + Math.sin(ang) * len, y1 = y - Math.cos(ang) * len; out.push({ x0: x, y0: y, x1, y1, w, d });
      const n = d === 0 ? 3 : 2;
      for (let i = 0; i < n; i++) rec(x1, y1, ang + (i - (n - 1) / 2) * (0.55 + 0.35 * R()) + (R() - 0.5) * 0.3, len * (0.66 + 0.1 * R()), w * 0.62, d + 1);
    })(0, 0, 0, 1, 1, 0);
    return out;
  };

  /* ---------- Zeichnen ---------- */
  function cloudShape(ctx, x, y, s, col, a) {
    ctx.save(); ctx.globalAlpha = a;
    ctx.fillStyle = mix(col, '#b8c8e0', 0.35);
    [[-0.9, 0.12, 0.9, 0.5], [0, 0.18, 1.2, 0.55], [0.9, 0.12, 0.85, 0.46]].forEach(c => { ctx.beginPath(); ctx.ellipse(x + c[0] * s, y + c[1] * s, c[2] * s, c[3] * s, 0, 0, TAU); ctx.fill(); });
    ctx.fillStyle = col;
    [[-0.85, 0.02, 0.8, 0.46], [-0.2, -0.22, 0.85, 0.62], [0.55, -0.08, 0.8, 0.52], [1.0, 0.04, 0.6, 0.38], [0.1, 0.06, 1.2, 0.5]].forEach(c => { ctx.beginPath(); ctx.ellipse(x + c[0] * s, y + c[1] * s, c[2] * s, c[3] * s, 0, 0, TAU); ctx.fill(); });
    ctx.restore();
  }
  /* Wolkenzug: jede wandert einmal je Schleife (x = fract) durch das Bild; liefert die Zahl der sichtbaren */
  function drawClouds(ctx, list, P, st, ph, ymax) {
    let vis = 0; const mg = 0.34, amt = P.cloudAmt;
    list.forEach(c => {
      if (c.rank > amt) return;
      const sx = fract(c.x + c.k * ph) * (1 + 2 * mg) - mg;
      if (sx > -0.08 && sx < 1.08) vis++;
      cloudShape(ctx, st.x + sx * st.w, st.y + Math.min(c.y, ymax == null ? 1 : ymax) * st.h, c.s * st.w, P.cloud, 0.96);
    });
    return vis;
  }
  /* Laub- und Bluetenkrone aus Klumpen: sichtbar nach Laubmenge; Fruehling mit Bluetenpunkten. Liefert die Zahl der gezeichneten Klumpen (Laub) */
  function drawCrown(ctx, list, o) {
    const P = o.P; let n = 0, bl = 0;
    list.forEach(c => {
      if (c.rank > P.leafAmt) return;
      const x = o.cx + Math.cos(c.a) * c.d * o.rx + o.sway * (0.4 + c.d), y = o.cy + Math.sin(c.a) * c.d * o.ry + 0.3 * o.sway * c.d, r = c.r * o.r;
      const col = mix(mix(P.leaf, P.leaf2, c.tone * 0.9), P.s > 1.2 && P.s < 2.8 ? '#f4c030' : P.leaf, c.tone2 * 0.55 * clamp(P.s - 1.2, 0, 1));
      ctx.fillStyle = mix(col, P.leaf2, 0.45); ctx.beginPath(); ctx.arc(x + r * 0.08, y + r * 0.14, r, 0, TAU); ctx.fill();
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r * 0.92, 0, TAU); ctx.fill();
      ctx.fillStyle = mix(col, '#ffffff', 0.32); ctx.beginPath(); ctx.arc(x - r * 0.24, y - r * 0.28, r * 0.5, 0, TAU); ctx.fill();
      n++;
      if (P.blossom > 0.02 && c.rank2 < P.blossom) { ctx.fillStyle = rgba('#ffc4de', 0.95); for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(x + Math.cos(c.a * 3 + k * 2.1) * r * 0.6, y + Math.sin(c.a * 3 + k * 2.1) * r * 0.55, r * 0.2, 0, TAU); ctx.fill(); } bl++; }
    });
    return { leaves: n, blossoms: bl };
  }
  /* Aeste (aus mkBranches), Wuchs in Pixeln: Fuss (x, y), Laenge L, Breite; sway biegt nach oben zunehmend */
  function drawBranches(ctx, br, o) {
    const P = o.P; ctx.lineCap = 'round';
    br.forEach(b => {
      const k0 = -b.y0 / 4, k1 = -b.y1 / 4, x0 = o.x + b.x0 * o.len + o.sway * Math.max(0, k0), y0 = o.y + b.y0 * o.len, x1 = o.x + b.x1 * o.len + o.sway * Math.max(0, k1), y1 = o.y + b.y1 * o.len;
      ctx.strokeStyle = o.col || '#7a5230'; ctx.lineWidth = Math.max(1.6 * o.u, o.wid * b.w); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      if (P.cover > 0.03) { ctx.strokeStyle = rgba('#e2ecf8', 0.9 * P.cover); ctx.lineWidth = Math.max(1.2 * o.u, o.wid * b.w * 0.45); ctx.beginPath(); ctx.moveTo(x0, y0 - o.wid * b.w * 0.18); ctx.lineTo(x1, y1 - o.wid * b.w * 0.18); ctx.stroke(); }
    });
  }
  /* Fallendes: Fruehlingsblueten, Herbstlaub und Schnee ueber das ganze Bild (oder eine Box). Alles mit ganzzahligen Umlaeufen. Liefert Zaehler (nur im Bild liegende) */
  function drawFalling(ctx, lists, P, W, H, u, ph, box) {
    const c = { leaves: 0, petals: 0, snow: 0 }, bx = box || { x: 0, y: 0, w: W, h: H }, m = 30 * u;
    const inb = (x, y) => x >= bx.x && x <= bx.x + bx.w && y >= bx.y && y <= bx.y + bx.h;
    const put = (list, amt, kind) => {
      const n = Math.round(list.length * clamp(amt, 0, 1));
      for (let i = 0; i < n; i++) {
        const f = list[i], y = bx.y + fract(f.y + f.k * ph) * (bx.h + 2 * m) - m, x = bx.x + f.x * bx.w + Math.sin(TAU * (f.n * ph + f.ph)) * (10 + 30 * f.z) * u;
        if (!inb(x, y)) continue;
        if (kind === 'snow') {
          const r = (1.4 + 4.2 * f.z * f.z) * u; ctx.globalAlpha = clamp(0.5 + 0.5 * f.z, 0, 1); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; c.snow++;
        } else {
          const ang = f.rot + TAU * f.k * ph * 2, r = (4 + 6 * f.z) * u;
          ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
          ctx.fillStyle = kind === 'leaf' ? ['#f09a2c', '#d6402a', '#f4c030', '#a85a1c'][f.c] : ['#ffc4de', '#ffffff', '#ffadd0', '#ffd8e8'][f.c];
          ctx.beginPath(); ctx.ellipse(0, 0, r, r * (kind === 'leaf' ? 0.55 : 0.7), 0, 0, TAU); ctx.fill(); ctx.restore();
          if (kind === 'leaf') c.leaves++; else c.petals++;
        }
      }
    };
    put(lists.leaf, P.fall, 'leaf'); put(lists.petal, P.petals, 'petal'); put(lists.snow, P.snow, 'snow');
    return c;
  }
  /* Flamme in drei Lagen (aussen, mittel, Kern): Fuss (x, y), Hoehe hh, Breite ww, seitliche Auslenkung sx, Farben c = [aussen, mitte, kern] (Technik aus makefire.js/makecandle.js) */
  function flame(ctx, x, y, hh, ww, sx, c) {
    [[1.15, c[0], c[0]], [0.85, c[1], c[0]], [0.5, c[2], c[1]]].forEach(q => {
      const h2 = hh * q[0], w2 = ww * q[0], g = ctx.createLinearGradient(0, y, 0, y - h2); g.addColorStop(0, rgba(q[1], 0.95)); g.addColorStop(0.55, rgba(q[2], 0.7)); g.addColorStop(1, rgba(q[2], 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - w2, y); ctx.bezierCurveTo(x - w2 * 1.1, y - h2 * 0.45, x + sx * 0.4 - w2 * 0.3, y - h2 * 0.75, x + sx, y - h2); ctx.bezierCurveTo(x + sx * 0.4 + w2 * 0.3, y - h2 * 0.75, x + w2 * 1.1, y - h2 * 0.45, x + w2, y); ctx.closePath(); ctx.fill();
    });
  }
  /* Schnee in einer Box (Liste aus mkFall): liefert die Zahl der gezeichneten Flocken; weiche (unscharfe) Flocken ab z > soft */
  function snowIn(ctx, list, n, box, ph, u, soft) {
    let c = 0; const m = 20 * u;
    for (let i = 0; i < Math.min(n, list.length); i++) {
      const f = list[i], y = box.y + fract(f.y + f.k * ph) * (box.h + 2 * m) - m, x = box.x + f.x * box.w + Math.sin(TAU * (f.n * ph + f.ph)) * (6 + 22 * f.z) * u, r = (1.2 + 5 * Math.pow(f.z, 2.4)) * u;
      if (x < box.x || x > box.x + box.w || y < box.y || y > box.y + box.h) continue; c++;
      if (f.z > (soft == null ? 0.8 : soft)) { const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.4); g.addColorStop(0, 'rgba(225,236,250,0.75)'); g.addColorStop(1, 'rgba(225,236,250,0)'); ctx.fillStyle = g; ctx.fillRect(x - r * 2.4, y - r * 2.4, r * 4.8, r * 4.8); continue; }
      ctx.globalAlpha = clamp(0.45 + 0.55 * f.z, 0, 1); ctx.fillStyle = '#e2ecf8'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    }
    return c;
  }
  /* Geschichte als Kreis (Runde 9): s = t mod 20 (der Clip ist ein Kreis, Bild bei 20 s = Bild bei 0 s) mit story, sonst der Hoehepunkt PEAK (alles an, Rueckweg beginnt erst bei 16 s).
     lv(s)(a, d): Licht, das bei a ueber d Sekunden angeht und in umgekehrter Reihenfolge (frueher an = spaeter aus) im Rueckweg 16 bis 19,8 s wieder erlischt; bei s = 0 und s = 20 ist es aus. */
  const ramp = (s, a, d) => clamp((s - a) / (d || 0.6), 0, 1);
  const storyOf = (p, t, peak) => (p && String(p.story) === '1' && !L.reduced() ? { on: true, s: (((+t || 0) % 20) + 20) % 20 } : { on: false, s: peak == null ? 15 : peak });
  const lvOf = s => (a, d) => ramp(s, a, d) * (1 - ramp(s, 19.3 - 3.3 * clamp(a / 15, 0, 1), 0.5));
  function writeStats(o) { try { const D = globalThis.DotLab; if (D && D.S && D.S.make) D.S.make.stats = o; } catch (e) { /* ohne Oberflaeche */ } return o; }

  const API = { WORDS, T, N, seasonOf, seg, sn, sc, word, pal, wind, mkClouds, mkFall, mkCrown, mkBranches, cloudShape, drawClouds, drawCrown, drawBranches, drawFalling, flame, snowIn, ramp, storyOf, lvOf, writeStats };
  root.DotMakeLand = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : this);
