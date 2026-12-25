'use strict';
/* i18n-done (Stufe 15 B4): Erzeugernamen: Namen und Beschriftungen stehen als Daten (Schluessel) auf Deutsch, die Anzeige uebersetzt sie; englische Eintraege in lang/en-g4.js */
/* DOT LAB - Stufe 6 B S2: Linien-Erzeuger (window.DotLineGen). Rein, ohne DOM, in Node testbar.

   Ein Erzeuger bekommt ein kleines Bild und liefert Linien, die DotStrokes (strokes.js) zeichnen kann.
     run(id, input, params, seed) -> [{ pts: [[x, y, druck], ...], w, closed }]
     input  = { w, h, lum: Float32Array(w*h, Zeile 0 = oben, 0..1), edge: Float32Array|null, mask: Float32Array|null (0..1, Motiv = 1) }
     params = { dens: 0..1, ... }        seed = ganze Zahl (Startwert, gleicher Startwert = gleiche Linien)
     Ausgabe: x, y normiert 0..1 (Bildbreite/-hoehe), druck 0..1, w = Breitenfaktor (1 = normal), closed = geschlossene Linie
              (erster Punkt = letzter Punkt). Das ist genau das Format von DotStrokes.render(ctx, strokes, opt).

   Andockpunkt fuer Stufe 7 (Wuchs-Motor): Der Erzeuger "wuchs" wird NICHT hier gebaut, sondern dort registriert:
       DotLineGen.register('wuchs', { label: 'Wuchs', fn: (input, params, seed) => [ { pts: [[x, y, druck], ...], w: 1 }, ... ] });
   Gleiche Ein- und Ausgabe wie unten, der Startwert macht die Auswahl reproduzierbar. Danach erscheint er in list() und damit in der
   Erzeuger-Auswahl des Effekts "Linien" (linie.js liest list() beim Aufbau der Oberflaeche); am Effekt selbst aendert sich nichts.
   Wer mehrere Wuchs-Schritte zeigen will (Animation), liefert pro Aufruf den Endstand und beschneidet ueber die Zeit in der Zeichnung
   (DotStrokes kennt dafuer opt.grow). */
(function (root) {
  const REG = new Map();
  function register(id, def) {
    if (typeof id !== 'string' || !id || !def || typeof def.fn !== 'function') throw new Error('DotLineGen: ungueltiger Erzeuger');
    REG.set(id, { id, label: typeof def.label === 'string' ? def.label : id, fn: def.fn });
  }
  const list = () => Array.from(REG.values()).map(g => ({ id: g.id, label: g.label }));
  function run(id, input, params, seed) {
    const g = REG.get(id); if (!g || !input) return [];
    const out = g.fn(input, params || {}, seed | 0);
    return Array.isArray(out) ? out : [];
  }

  /* ---------- kleine Helfer ---------- */
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  function rng(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function hash2(ix, iy, seed) { let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263) ^ Math.imul(seed | 0, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function noise2(x, y, seed) {
    const ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed), c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
    return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fy;
  }
  /* bilinear, u/v 0..1 ueber das ganze Bild (Pixelmitten) */
  function sample(arr, w, h, u, v) {
    const px = clamp(u * w - 0.5, 0, w - 1), py = clamp(v * h - 0.5, 0, h - 1), x0 = Math.floor(px), y0 = Math.floor(py), x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1), fx = px - x0, fy = py - y0;
    const a = arr[y0 * w + x0], b = arr[y0 * w + x1], c = arr[y1 * w + x0], d = arr[y1 * w + x1];
    return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fy;
  }
  /* auf ein Gitter nx x ny abtasten, das die x-Spanne 0..x1 und y 0..1 mit gleichem Abstand abdeckt */
  function resample(arr, w, h, nx, ny, x1) {
    const out = new Float32Array(nx * ny);
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) out[y * nx + x] = sample(arr, w, h, x1 * x / (nx - 1), y / (ny - 1));
    return out;
  }
  /* Kastenunschaerfe (r ganzzahlig >= 1), getrennt in x/y, mehrere Durchgaenge naehern ein Gauss an */
  function blur(f, nx, ny, r, passes) {
    r = Math.max(1, Math.round(r)); const tmp = new Float32Array(nx * ny), n = 2 * r + 1;
    for (let p = 0; p < (passes || 2); p++) {
      for (let y = 0; y < ny; y++) {
        let s = 0; const o = y * nx;
        for (let k = -r; k <= r; k++) s += f[o + clamp(k, 0, nx - 1)];
        for (let x = 0; x < nx; x++) { tmp[o + x] = s / n; s += f[o + clamp(x + r + 1, 0, nx - 1)] - f[o + clamp(x - r, 0, nx - 1)]; }
      }
      for (let x = 0; x < nx; x++) {
        let s = 0;
        for (let k = -r; k <= r; k++) s += tmp[clamp(k, 0, ny - 1) * nx + x];
        for (let y = 0; y < ny; y++) { f[y * nx + x] = s / n; s += tmp[clamp(y + r + 1, 0, ny - 1) * nx + x] - tmp[clamp(y - r, 0, ny - 1) * nx + x]; }
      }
    }
    return f;
  }
  /* vorzeichenbehafteter Abstand (innen positiv) per Fasenabstand; die Bildkante zaehlt nicht als Rand */
  function signedDistance(mask, nx, ny) {
    const INF = 1e9, W1 = 1, W2 = Math.SQRT2, dIn = new Float32Array(nx * ny), dOut = new Float32Array(nx * ny);
    for (let i = 0; i < nx * ny; i++) { const inside = mask[i] >= 0.5; dIn[i] = inside ? INF : 0; dOut[i] = inside ? 0 : INF; }
    function pass(d) {
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
        const i = y * nx + x; let v = d[i];
        if (x > 0) v = Math.min(v, d[i - 1] + W1);
        if (y > 0) { v = Math.min(v, d[i - nx] + W1); if (x > 0) v = Math.min(v, d[i - nx - 1] + W2); if (x < nx - 1) v = Math.min(v, d[i - nx + 1] + W2); }
        d[i] = v;
      }
      for (let y = ny - 1; y >= 0; y--) for (let x = nx - 1; x >= 0; x--) {
        const i = y * nx + x; let v = d[i];
        if (x < nx - 1) v = Math.min(v, d[i + 1] + W1);
        if (y < ny - 1) { v = Math.min(v, d[i + nx] + W1); if (x < nx - 1) v = Math.min(v, d[i + nx + 1] + W2); if (x > 0) v = Math.min(v, d[i + nx - 1] + W2); }
        d[i] = v;
      }
    }
    pass(dIn); pass(dOut);
    const sd = new Float32Array(nx * ny);
    for (let i = 0; i < nx * ny; i++) sd[i] = mask[i] >= 0.5 ? Math.min(dIn[i], 1e4) - 0.5 : -(Math.min(dOut[i], 1e4) - 0.5);
    return sd;
  }

  /* ---------- Marching Squares: Iso-Linie bei lv als Polylinien in Gitterkoordinaten ---------- */
  function iso(f, nx, ny, lv) {
    const pt = new Map(), adj = new Map(), HV = nx * ny;
    const hp = (x, y) => { const id = y * nx + x; if (!pt.has(id)) { const a = f[id], b = f[id + 1]; pt.set(id, [x + (lv - a) / (b - a), y]); } return id; };
    const vp = (x, y) => { const id = HV + y * nx + x; if (!pt.has(id)) { const a = f[y * nx + x], b = f[(y + 1) * nx + x]; pt.set(id, [x, y + (lv - a) / (b - a)]); } return id; };
    const link = (a, b) => { (adj.get(a) || adj.set(a, []).get(a)).push(b); (adj.get(b) || adj.set(b, []).get(b)).push(a); };
    for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
      const a = f[y * nx + x] >= lv, b = f[y * nx + x + 1] >= lv, c = f[(y + 1) * nx + x + 1] >= lv, d = f[(y + 1) * nx + x] >= lv;
      const cs = (a ? 1 : 0) | (b ? 2 : 0) | (c ? 4 : 0) | (d ? 8 : 0);
      if (cs === 0 || cs === 15) continue;
      const T = () => hp(x, y), B = () => hp(x, y + 1), L = () => vp(x, y), R = () => vp(x + 1, y);
      switch (cs) {
        case 1: case 14: link(T(), L()); break;
        case 2: case 13: link(T(), R()); break;
        case 3: case 12: link(L(), R()); break;
        case 4: case 11: link(R(), B()); break;
        case 6: case 9: link(T(), B()); break;
        case 7: case 8: link(L(), B()); break;
        case 5: case 10: {
          const mid = (f[y * nx + x] + f[y * nx + x + 1] + f[(y + 1) * nx + x + 1] + f[(y + 1) * nx + x]) / 4 >= lv;
          if ((cs === 5) === mid) { link(T(), R()); link(L(), B()); } else { link(T(), L()); link(R(), B()); }
          break;
        }
      }
    }
    const used = new Set(), out = [];
    function walk(start) {
      const path = [start]; used.add(start); let prev = -1, cur = start, closed = false;
      for (;;) {
        const nb = adj.get(cur); let nxt = -1;
        for (let i = 0; i < nb.length; i++) if (nb[i] !== prev && !used.has(nb[i])) { nxt = nb[i]; break; }
        if (nxt < 0) { closed = path.length > 2 && nb.indexOf(start) >= 0 && cur !== start; break; }
        used.add(nxt); path.push(nxt); prev = cur; cur = nxt;
      }
      const pts = path.map(id => pt.get(id));
      if (closed) pts.push(pts[0].slice());
      out.push({ pts, closed });
    }
    adj.forEach((nb, id) => { if (nb.length === 1 && !used.has(id)) walk(id); });
    adj.forEach((nb, id) => { if (!used.has(id)) walk(id); });
    return out;
  }

  /* ---------- Vereinfachen und Glaetten ---------- */
  function dp(pts, eps) {
    const n = pts.length; if (n < 3) return pts.slice();
    const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1;
    const stack = [[0, n - 1]];
    while (stack.length) {
      const [a, b] = stack.pop(); let md = -1, mi = -1;
      const ax = pts[a][0], ay = pts[a][1], dx = pts[b][0] - ax, dy = pts[b][1] - ay, l2 = dx * dx + dy * dy;
      for (let i = a + 1; i < b; i++) {
        let d;
        if (l2 < 1e-12) d = Math.hypot(pts[i][0] - ax, pts[i][1] - ay);
        else { const t = clamp(((pts[i][0] - ax) * dx + (pts[i][1] - ay) * dy) / l2, 0, 1); d = Math.hypot(pts[i][0] - ax - t * dx, pts[i][1] - ay - t * dy); }
        if (d > md) { md = d; mi = i; }
      }
      if (md > eps) { keep[mi] = 1; stack.push([a, mi], [mi, b]); }
    }
    return pts.filter((_, i) => keep[i]);
  }
  function chaikin(pts, closed, iters) {
    for (let it = 0; it < iters; it++) {
      const n = pts.length; if (n < 3) return pts;
      const out = [], m = closed ? n - 1 : n;   // geschlossen: letzter Punkt = erster
      if (!closed) out.push(pts[0].slice());
      for (let i = 0; i < (closed ? m : m - 1); i++) {
        const p = pts[i], q = pts[(i + 1) % m];
        out.push([0.75 * p[0] + 0.25 * q[0], 0.75 * p[1] + 0.25 * q[1]], [0.25 * p[0] + 0.75 * q[0], 0.25 * p[1] + 0.75 * q[1]]);
      }
      if (closed) out.push(out[0].slice()); else out.push(pts[n - 1].slice());
      pts = out;
    }
    return pts;
  }
  const plen = pts => { let s = 0; for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return s; };

  /* Druck: an den offenen Enden auslaufend, entlang der Linie leicht wechselnd (Ortsrauschen; im Spiegelfall an der Achse gefaltet) */
  function pressure(pts, closed, seed, fold) {
    const n = pts.length, cum = [0];
    for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const L = cum[n - 1] || 1;
    return pts.map((q, i) => {
      const t = cum[i] / L;
      let env = 1;
      if (!closed) { const e = Math.min(1, t / 0.16, (1 - t) / 0.16); env = 0.12 + 0.88 * e * e * (3 - 2 * e); }
      const nz = 0.74 + 0.26 * noise2((fold ? Math.min(q[0], 1 - q[0]) : q[0]) * 7, q[1] * 7, seed);
      return [q[0], q[1], clamp(env * nz, 0.06, 1)];
    });
  }

  /* ---------- Vorbereitung ---------- */
  function prepare(input, half) {
    const w = input.w | 0, h = input.h | 0;
    if (w < 8 || h < 8 || !input.lum || input.lum.length < w * h) return null;
    const nx = half ? (w >> 1) + 1 : w, ny = h, x1 = half ? 0.5 : 1;
    let mask = null;
    if (input.mask && input.mask.length >= w * h) {
      let c = 0; for (let i = 0; i < w * h; i++) if (input.mask[i] >= 0.5) c++;
      const fr = c / (w * h);
      if (fr > 0.003 && fr < 0.997) mask = resample(input.mask, w, h, nx, ny, x1);
    }
    return { nx, ny, x1, M: Math.max(w, h), lum: resample(input.lum, w, h, nx, ny, x1), mask, half };
  }
  function percentile(f, q) {
    const s = Float32Array.from(f).sort(); return s[clamp(Math.round(q * (s.length - 1)), 0, s.length - 1)];
  }

  /* Rohlinien -> fertige Linien (Gitter -> normiert, vereinfacht, geglaettet, ggf. gespiegelt, mit Druck) */
  function finish(raw, G, seed, minLen, wOf) {
    const { nx, ny, x1, half } = G, X = x1 / (nx - 1), Y = 1 / (ny - 1), AX = x1;
    const lines = [];
    raw.forEach(r => {
      if (plen(r.pts) < minLen) return;
      let pts = dp(r.pts, 0.55);
      if (pts.length < 3 && !r.closed) pts = r.pts.length > 1 ? [r.pts[0], r.pts[r.pts.length - 1]] : pts;
      pts = chaikin(pts, r.closed, 2);
      pts = pts.map(q => [q[0] * X, q[1] * Y]);
      if (half) pts.forEach(q => { if (Math.abs(q[0] - AX) < 1e-9 * 10 + X * 1e-6) q[0] = AX; });
      lines.push({ pts, closed: r.closed, w: wOf ? wOf(r) : 1 });
    });
    lines.sort((a, b) => plen(b.pts) - plen(a.pts));
    if (lines.length > 220) lines.length = 220;
    const out = [], mir = pts => pts.map(q => [1 - q[0], q[1]]);
    lines.forEach(l => {
      if (!half) { out.push(l); return; }
      const p = l.pts;
      if (l.closed) { out.push(l, { pts: mir(p), closed: true, w: l.w }); return; }
      const onS = p[0][0] === AX, onE = p[p.length - 1][0] === AX;
      if (!onS && !onE) { out.push(l, { pts: mir(p), closed: false, w: l.w }); return; }
      const base = onS && !onE ? p.slice().reverse() : p;   // Achsenende hinten
      const back = mir(base).reverse().slice(1);
      const all = base.concat(back);
      const closed = onS && onE;
      if (closed) all[all.length - 1] = all[0].slice();
      out.push({ pts: all, closed, w: l.w });
    });
    return out.map(l => ({ pts: pressure(l.pts, l.closed, seed, half), w: l.w, closed: l.closed }));
  }

  /* ---------- Erzeuger ---------- */
  function kontur(input, params, seed, half) {
    const G = prepare(input, half); if (!G) return [];
    const rnd = rng(seed * 7919 + 17), dens = clamp(+params.dens, 0, 1) || (params.dens === 0 ? 0 : 0.5), nLev = 1 + Math.round(dens * 2);
    const { nx, ny, M } = G; let f, levels;
    if (G.mask) {
      f = signedDistance(G.mask, nx, ny); blur(f, nx, ny, 1, 2);
      const step = 0.032 * M; levels = [(rnd() * 2 - 1) * 0.25];
      for (let k = 1; k < nLev; k++) levels.push(k * step + (rnd() - 0.5) * 0.3);
    } else {
      f = Float32Array.from(G.lum); blur(f, nx, ny, Math.max(2, Math.round(0.012 * M)), 2);
      const lo = percentile(f, 0.02), hi = percentile(f, 0.98);
      if (hi - lo < 0.02) return [];
      levels = []; for (let i = 0; i < nLev; i++) levels.push(percentile(f, clamp((i + 1) / (nLev + 1) + (rnd() - 0.5) * 0.06, 0.03, 0.97)));
    }
    const raw = []; levels.forEach((lv, i) => iso(f, nx, ny, lv).forEach(r => { r.lvl = i; raw.push(r); }));
    return finish(raw, G, seed, M * (0.1 - 0.06 * dens), r => (r.lvl === 0 ? 1 : 0.7));
  }

  function hoehen(input, params, seed) {
    const G = prepare(input, false); if (!G) return [];
    const rnd = rng(seed * 104729 + 3), dens = clamp(+params.dens, 0, 1), n = Math.round(6 + (isNaN(dens) ? 0.5 : dens) * 24);
    const { nx, ny, M } = G, f = Float32Array.from(G.lum); blur(f, nx, ny, Math.max(2, Math.round(0.01 * M)), 2);
    const lo = percentile(f, 0.04), hi = percentile(f, 0.96); if (hi - lo < 0.03) return [];
    const sp = (hi - lo) / n, shift = (rnd() - 0.5) * 0.6 * sp, raw = [];
    for (let i = 0; i < n; i++) iso(f, nx, ny, lo + sp * (i + 0.5) + shift).forEach(r => { r.lvl = i; raw.push(r); });
    let src = raw;
    if (G.mask) {   // nur Linien im Motiv: an der Maske abschneiden
      src = [];
      raw.forEach(r => {
        const inside = r.pts.map(q => G.mask[clamp(Math.round(q[1]), 0, ny - 1) * nx + clamp(Math.round(q[0]), 0, nx - 1)] >= 0.5);
        if (inside.every(Boolean)) { src.push(r); return; }
        let run = [];
        const flush = () => { if (run.length > 1) src.push({ pts: run, closed: false, lvl: r.lvl }); run = []; };
        r.pts.forEach((q, i) => { if (inside[i]) run.push(q); else flush(); }); flush();
      });
    }
    return finish(src, G, seed, M * 0.035, r => (r.lvl % 5 === 2 ? 1.6 : 0.8));
  }

  register('kontur', { label: 'Kontur', fn: (input, params, seed) => kontur(input, params, seed, false) });
  register('spiegel', { label: 'Spiegel-Kontur', fn: (input, params, seed) => kontur(input, params, seed, true) });
  register('hoehen', { label: 'Höhenlinien', fn: hoehen });

  const API = { register, list, run, _iso: iso, _signedDistance: signedDistance, _rng: rng, _noise2: noise2, _sample: sample, _blur: blur, _clamp: clamp };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotLineGen = API;
})(typeof self !== 'undefined' ? self : this);
