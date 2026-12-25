'use strict';
/* DOT LAB - Stufe 8 A1: Masken-Verfahren zum Ausschneiden (window.DotCutOps), rein, ohne DOM, ohne Netz-Modelle.
   Alles deterministisch (fester Startwert), keine Abhaengigkeiten, Node-testbar (tests/cutops.test.js).

   Formate:  Maske = Uint8Array(w*h), 0..255, 255 = Auswahl, Zeile 0 oben.
             Bild   = RGBA Uint8ClampedArray(w*h*4) (px).  Koordinaten: Pixelraum, Pixel (i,j) deckt [i,i+1]x[j,j+1],
             die Pixelmitte ist (i+0.5, j+0.5). Mit opts.norm=true gelten Koordinaten als 0..1 (x*w, y*h; Radien: rx*w, ry*h).
   Funktionen geben immer neue Arrays zurueck (Eingaben werden nicht veraendert), ausser edgeStamp (veraendert mask).

   --- Abstand und runde Kanten ---
   sdf(mask,w,h)                       vorzeichenbehafteter Abstand Float32Array (<0 innen), Randpixel mit Teilabdeckung genau
   grow(mask,w,h,r)                    r>0 erweitern, r<0 verkleinern, Kommazahl erlaubt, runde Kante, 1 px weich; Bildrand erodiert nicht
   shiftEdge(mask,w,h,d)               Kante um d px verschieben (= grow)
   smooth(mask,w,h,r)                  Kante glaetten (Gauss + Schwelle, Kante bleibt 1 px weich), Details < r verschwinden
   feather(mask,w,h,r)                 weiche Kante (Gauss, sigma = r/2), Bildrand bleibt erhalten
   --- Bereiche ---
   labOf(px,w,h)                       Float32Array(3*w*h) CIE-Lab (zum Wiederverwenden: opts.lab)
   byColor(px,w,h,pick,tol,opts)       pick = {x,y} | {rgb:[r,g,b]} | Liste davon (Mehrfach-Pipette); tol 0..100 (Lab-Abstand = tol*0.6);
                                       opts {contiguous (braucht x,y), soft 0..1 (Uebergangsanteil, 0.3), lab}
   byLuma(px,w,h,lo,hi,soft)           Helligkeit lo..hi (0..1), soft = Breite des Uebergangs (0.08); LUMA_PRESETS = shadows/mids/highlights
   bySharp(px,w,h,thr,soft,opts)       scharfe Bereiche (Mass 0..1 aus Laplace, opts.radius 4); sharpMap(px,w,h,radius)
   --- Kanten-Pinsel ---
   edgeMap(px,w,h)                     Uint8Array Farbkanten (Sobel ueber RGB, 0..255) - einmal je Bild berechnen
   edgeStamp(mask,px,edges,w,h,cx,cy,r,{sens 0..1 (0.5), tol (Lab), erase, ref (Lab aus pickLab: Mitte muss diese Farbe haben)}) -> [x0,y0,x1,y1]  Flutfuellung im Kreis, stoppt an Kanten/Farbe
   --- Magnetisches Lasso ---
   liveCost(edges,{gain})              Float32Array Kostenbild (niedrig auf Kanten)
   snapToEdge(edges,w,h,x,y,rad)       naechster/staerkster Kantenpunkt {x,y} im Radius
   livewire(cost,w,h,a,b,{margin})     kuerzester Pfad a->b (Dijkstra, begrenzt auf Rechteck) -> [{x,y}] (Pixelmitten)
   livewirePath(cost,w,h,anchors,closed,opts)  Pfad durch mehrere Anker
   polyToMask(pts,w,h,{norm})          Vieleck (gerade Kanten, antialiased, automatisch geschlossen) -> Maske
   --- Graph-Schnitt und Rand ---
   refineGraph(px,w,h,mask|null,{iter 2, band 12 | bandIn/bandOut, rect {x,y,w,h} (statt mask), gamma 25, k 5, maxPixels 600000, maxNodes 250000})
                                       Grabcut-aehnlich, nur im Unsicherheitsband -> Maske
   refineEdge(px,w,h,mask,band,{rect,minDiff}) -> {alpha:Uint8Array, rgb:Uint8ClampedArray(w*h*3)} Matting mit Farbreinigung
   --- Formen und Verlaeufe ---
   rectMask(w,h,x,y,rw,rh,{norm,rot})  ellipseMask(w,h,cx,cy,rx,ry,{norm,rot})  polygonMask = polyToMask
   pathToMask(path,w,h,{norm})         path = {pts:[{x,y,hx1,hy1,hx2,hy2}],closed}; (hx1,hy1) = Eingangs-, (hx2,hy2) = Ausgangs-Griff, absolut;
                                       fehlt ein Griff, liegt er auf dem Anker; bezierToPoly(path,w,h,opts) liefert die Punktliste
   linearGradient(w,h,x0,y0,x1,y1,{norm,ease})   255 bei Punkt 0, 0 bei Punkt 1
   radialGradient(w,h,cx,cy,r0,r1,{norm,aspect,ease})  255 innerhalb r0, 0 ab r1 (norm: Radien relativ zur Breite)
   --- Verknuepfen ---
   combine(a,b,mode)  'add' (max) | 'sub' | 'intersect' (min) | 'replace' | 'xor';  invert(m);  threshold(m,t,soft)
   componentAt(m,w,h,x,y,thr)  largestComponent(m,w,h,thr)  fillHoles(m,w,h,{maxArea,thr})  removeSmall(m,w,h,minArea,thr) */
(function (root) {
  const INF = 1e10, BIG = 1e5;
  const clamp = (v, a, b) => (v < a ? a : (v > b ? b : v));
  const smoothstep = (e0, e1, x) => { if (x <= e0) return 0; if (x >= e1) return 1; const t = (x - e0) / (e1 - e0); return t * t * (3 - 2 * t); };

  function mulberry32(a) {
    return function () {
      a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ================= Abstandstransformation (Felzenszwalb) ================= */

  function edt1d(f, d, n, v, z) {
    let k = 0, q, p, s;
    v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (q = 1; q < n; q++) {
      for (;;) {
        p = v[k]; s = ((f[q] + q * q) - (f[p] + p * p)) / (2 * q - 2 * p);
        if (s <= z[k]) { k--; if (k < 0) { k = 0; break; } } else break;
      }
      if (k === 0 && s <= z[0]) { v[0] = q; z[0] = -Infinity; z[1] = Infinity; continue; }
      k++; v[k] = q; z[k] = s; z[k + 1] = Infinity;
    }
    k = 0;
    for (q = 0; q < n; q++) { while (z[k + 1] < q) k++; p = q - v[k]; d[q] = p * p + f[v[k]]; }
  }

  /* quadrierter Abstand zum naechsten Pixel mit site=1 (INF, wenn keiner existiert) */
  function edtSq(site, w, h) {
    const out = new Float32Array(w * h), m = Math.max(w, h);
    const f = new Float64Array(m), d = new Float64Array(m), v = new Int32Array(m), z = new Float64Array(m + 1);
    let x, y;
    for (x = 0; x < w; x++) {
      for (y = 0; y < h; y++) f[y] = site[y * w + x] ? 0 : INF;
      edt1d(f, d, h, v, z);
      for (y = 0; y < h; y++) out[y * w + x] = d[y];
    }
    for (y = 0; y < h; y++) {
      const o = y * w;
      for (x = 0; x < w; x++) f[x] = out[o + x];
      edt1d(f, d, w, v, z);
      for (x = 0; x < w; x++) out[o + x] = d[x];
    }
    return out;
  }

  /* sides: 1 = nur Aussenabstand (Erweitern), 2 = nur Innenabstand (Verkleinern), 3 = beides.
     Nicht berechnete Seite: +-BIG. Innen negativ. Der Bildrand zaehlt nicht als "aussen". */
  function sdfSides(mask, w, h, sides) {
    const n = w * h, sd = new Float32Array(n), site = new Uint8Array(n);
    let i, e;
    if (sides & 1) {
      for (i = 0; i < n; i++) site[i] = mask[i] >= 128 ? 1 : 0;
      e = edtSq(site, w, h);
      for (i = 0; i < n; i++) sd[i] = mask[i] >= 128 ? -BIG : (e[i] >= INF * 0.5 ? BIG : Math.sqrt(e[i]) - 0.5);
    } else for (i = 0; i < n; i++) sd[i] = mask[i] >= 128 ? -BIG : BIG;
    if (sides & 2) {
      for (i = 0; i < n; i++) site[i] = mask[i] >= 128 ? 0 : 1;
      e = edtSq(site, w, h);
      for (i = 0; i < n; i++) if (mask[i] >= 128) sd[i] = e[i] >= INF * 0.5 ? -BIG : -(Math.sqrt(e[i]) - 0.5);
    }
    for (i = 0; i < n; i++) { const m = mask[i]; if (m > 0 && m < 255) sd[i] = 0.5 - m / 255; }
    return sd;
  }
  const sdf = (mask, w, h) => sdfSides(mask, w, h, 3);

  function grow(mask, w, h, r) {
    const n = w * h, out = new Uint8Array(n);
    r = +r || 0;
    if (r === 0) { out.set(mask); return out; }
    const sd = sdfSides(mask, w, h, r > 0 ? 1 : 2);
    for (let i = 0; i < n; i++) { const a = 0.5 - (sd[i] - r); out[i] = a <= 0 ? 0 : (a >= 1 ? 255 : (a * 255 + 0.5) | 0); }
    return out;
  }
  const shiftEdge = grow;

  /* ================= Weichzeichnen (3x Box ~ Gauss, Rand wird wiederholt) ================= */

  function boxH(src, dst, w, h, r) {
    const inv = 1 / (2 * r + 1);
    for (let y = 0; y < h; y++) {
      const o = y * w; let s = (r + 1) * src[o];
      for (let k = 1; k <= r; k++) s += src[o + (k < w ? k : w - 1)];
      for (let x = 0; x < w; x++) {
        dst[o + x] = s * inv;
        const a = x + r + 1, b = x - r;
        s += src[o + (a < w ? a : w - 1)] - src[o + (b > 0 ? b : 0)];
      }
    }
  }
  function boxV(src, dst, w, h, r) {
    const inv = 1 / (2 * r + 1), acc = new Float64Array(w);
    let x, y, k;
    for (x = 0; x < w; x++) acc[x] = (r + 1) * src[x];
    for (k = 1; k <= r; k++) { const o = (k < h ? k : h - 1) * w; for (x = 0; x < w; x++) acc[x] += src[o + x]; }
    for (y = 0; y < h; y++) {
      const o = y * w, a = (y + r + 1 < h ? y + r + 1 : h - 1) * w, b = (y - r > 0 ? y - r : 0) * w;
      for (x = 0; x < w; x++) { dst[o + x] = acc[x] * inv; acc[x] += src[a + x] - src[b + x]; }
    }
  }
  /* Float32Array in place, sigma in px */
  function blurF32(data, w, h, sigma) {
    if (!(sigma >= 0.35)) return data;
    const wi = Math.sqrt(12 * sigma * sigma / 3 + 1);
    let wl = Math.floor(wi); if (wl % 2 === 0) wl--; if (wl < 1) wl = 1;
    const wu = wl + 2, m = Math.round((12 * sigma * sigma - 3 * wl * wl - 12 * wl - 9) / (-4 * wl - 4));
    const tmp = new Float32Array(data.length);
    for (let i = 0; i < 3; i++) {
      const r = ((i < m ? wl : wu) - 1) >> 1;
      if (r < 1) continue;
      boxH(data, tmp, w, h, r); boxV(tmp, data, w, h, r);
    }
    return data;
  }
  function toF32(mask) { const f = new Float32Array(mask.length); for (let i = 0; i < mask.length; i++) f[i] = mask[i]; return f; }
  function toU8(f) { const o = new Uint8Array(f.length); for (let i = 0; i < f.length; i++) { const v = f[i]; o[i] = v <= 0 ? 0 : (v >= 255 ? 255 : (v + 0.5) | 0); } return o; }

  function feather(mask, w, h, r) {
    if (!(r > 0)) return mask.slice();
    return toU8(blurF32(toF32(mask), w, h, r * 0.5));
  }
  function smooth(mask, w, h, r) {
    if (!(r > 0)) return mask.slice();
    const f = blurF32(toF32(mask), w, h, r), k = Math.max(1, r * 2.5);
    for (let i = 0; i < f.length; i++) f[i] = 127.5 + (f[i] - 127.5) * k;
    return toU8(f);
  }

  /* ================= Farbe, Helligkeit, Schaerfe ================= */

  const LIN = new Float32Array(256), FT = new Float32Array(4096);
  for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  for (let i = 0; i < 4096; i++) { const t = i / 4095; FT[i] = t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116; }
  function rgb2lab(r, g, b, o, j) {
    const lr = LIN[r], lg = LIN[g], lb = LIN[b];
    let x = (0.4124564 * lr + 0.3575761 * lg + 0.1804375 * lb) * (1 / 0.95047);
    let y = 0.2126729 * lr + 0.7151522 * lg + 0.072175 * lb;
    let z = (0.0193339 * lr + 0.119192 * lg + 0.9503041 * lb) * (1 / 1.08883);
    x = FT[(clamp(x, 0, 1) * 4095 + 0.5) | 0]; y = FT[(clamp(y, 0, 1) * 4095 + 0.5) | 0]; z = FT[(clamp(z, 0, 1) * 4095 + 0.5) | 0];
    o[j] = 116 * y - 16; o[j + 1] = 500 * (x - y); o[j + 2] = 200 * (y - z);
  }
  function labOf(px, w, h) {
    const n = w * h, out = new Float32Array(n * 3);
    for (let i = 0, s = 0, d = 0; i < n; i++, s += 4, d += 3) rgb2lab(px[s], px[s + 1], px[s + 2], out, d);
    return out;
  }
  function meanRGB(px, w, h, x, y) {
    let r = 0, g = 0, b = 0, c = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = clamp(x + dx, 0, w - 1), yy = clamp(y + dy, 0, h - 1), s = (yy * w + xx) * 4;
      r += px[s]; g += px[s + 1]; b += px[s + 2]; c++;
    }
    return [Math.round(r / c), Math.round(g / c), Math.round(b / c)];
  }

  function labOfPick(px, w, h, p) {
    let rgb;
    if (p.rgb) rgb = p.rgb; else rgb = meanRGB(px, w, h, clamp(Math.floor(p.x), 0, w - 1), clamp(Math.floor(p.y), 0, h - 1));
    const o = [0, 0, 0]; rgb2lab(rgb[0] | 0, rgb[1] | 0, rgb[2] | 0, o, 0); return o;
  }

  /* zusammenhaengender Teil: 4er-Nachbarschaft ab den Startpunkten ueber Pixel mit v>0 */
  function keepConnected(vals, w, h, seeds) {
    const n = w * h, out = new Uint8Array(n), q = new Int32Array(n);
    let qh = 0, qt = 0;
    for (const s of seeds) { if (vals[s] > 0 && !out[s]) { out[s] = 1; q[qt++] = s; } }
    while (qh < qt) {
      const p = q[qh++], x = p % w, y = (p / w) | 0;
      if (x > 0 && !out[p - 1] && vals[p - 1] > 0) { out[p - 1] = 1; q[qt++] = p - 1; }
      if (x < w - 1 && !out[p + 1] && vals[p + 1] > 0) { out[p + 1] = 1; q[qt++] = p + 1; }
      if (y > 0 && !out[p - w] && vals[p - w] > 0) { out[p - w] = 1; q[qt++] = p - w; }
      if (y < h - 1 && !out[p + w] && vals[p + w] > 0) { out[p + w] = 1; q[qt++] = p + w; }
    }
    const res = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (out[i]) res[i] = vals[i];
    return res;
  }

  function byColor(px, w, h, pick, tol, opts) {
    opts = opts || {};
    const picks = Array.isArray(pick) ? pick : [pick], n = w * h, out = new Uint8Array(n);
    const labs = picks.map(p => labOfPick(px, w, h, p));
    const lab = opts.lab || labOf(px, w, h);
    const T = clamp(+tol || 0, 0, 100) * 0.6, soft = clamp(opts.soft == null ? 0.3 : opts.soft, 0, 1);
    const T2 = T * T, T0 = T * (1 - soft), T02 = T0 * T0, span = T - T0;
    const np = labs.length;
    for (let i = 0, j = 0; i < n; i++, j += 3) {
      const L = lab[j], A = lab[j + 1], B = lab[j + 2];
      let best = Infinity;
      for (let k = 0; k < np; k++) {
        const c = labs[k], dl = L - c[0], da = A - c[1], db = B - c[2], d = dl * dl + da * da + db * db;
        if (d < best) best = d;
      }
      if (best <= T02) out[i] = 255;
      else if (best < T2 && span > 1e-6) { const t = 1 - (Math.sqrt(best) - T0) / span; out[i] = (t * t * (3 - 2 * t) * 255 + 0.5) | 0; }
    }
    if (opts.contiguous) {
      const seeds = [];
      for (const p of picks) if (p.x != null && p.y != null) seeds.push(clamp(Math.floor(p.y), 0, h - 1) * w + clamp(Math.floor(p.x), 0, w - 1));
      if (seeds.length) return keepConnected(out, w, h, seeds);
    }
    return out;
  }

  const LUMA_PRESETS = { shadows: [0, 0.33], mids: [0.33, 0.66], highlights: [0.66, 1] };
  function byLuma(px, w, h, lo, hi, soft) {
    if (typeof lo === 'string') { const p = LUMA_PRESETS[lo] || LUMA_PRESETS.mids; lo = p[0]; hi = p[1]; }
    soft = soft == null ? 0.08 : Math.max(0, +soft); const s = soft * 0.5;
    const n = w * h, out = new Uint8Array(n);
    for (let i = 0, j = 0; i < n; i++, j += 4) {
      const y = (0.2126 * px[j] + 0.7152 * px[j + 1] + 0.0722 * px[j + 2]) / 255;
      let a = 1;
      if (lo > 0) a = s > 0 ? smoothstep(lo - s, lo + s, y) : (y >= lo ? 1 : 0);
      if (hi < 1) { const b = s > 0 ? 1 - smoothstep(hi - s, hi + s, y) : (y <= hi ? 1 : 0); if (b < a) a = b; }
      out[i] = (a * 255 + 0.5) | 0;
    }
    return out;
  }

  function sharpMap(px, w, h, radius) {
    const n = w * h, L = new Float32Array(n), m = new Float32Array(n);
    for (let i = 0, j = 0; i < n; i++, j += 4) L[i] = 0.2126 * px[j] + 0.7152 * px[j + 1] + 0.0722 * px[j + 2];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, c = L[i];
      const l = L[x > 0 ? i - 1 : i], r = L[x < w - 1 ? i + 1 : i], u = L[y > 0 ? i - w : i], d = L[y < h - 1 ? i + w : i];
      m[i] = Math.abs(4 * c - l - r - u - d);
    }
    blurF32(m, w, h, Math.max(0.5, (radius == null ? 4 : radius) / 1.5));
    for (let i = 0; i < n; i++) m[i] = Math.min(1, m[i] / 64);
    return m;
  }
  function bySharp(px, w, h, thr, soft, opts) {
    const m = sharpMap(px, w, h, opts && opts.radius), n = w * h, out = new Uint8Array(n);
    thr = thr == null ? 0.15 : thr; soft = soft == null ? 0.1 : soft; const s = soft * 0.5;
    for (let i = 0; i < n; i++) out[i] = ((s > 0 ? smoothstep(thr - s, thr + s, m[i]) : (m[i] >= thr ? 1 : 0)) * 255 + 0.5) | 0;
    return out;
  }

  /* ================= Kanten ================= */

  function edgeMap(px, w, h) {
    const n = w * h, out = new Uint8Array(n);
    for (let y = 0; y < h; y++) {
      const ym = (y > 0 ? y - 1 : y) * w, y0 = y * w, yp = (y < h - 1 ? y + 1 : y) * w;
      for (let x = 0; x < w; x++) {
        const xm = x > 0 ? x - 1 : x, xp = x < w - 1 ? x + 1 : x;
        const a = (ym + xm) * 4, b = (ym + x) * 4, c = (ym + xp) * 4, d = (y0 + xm) * 4, f = (y0 + xp) * 4,
          g = (yp + xm) * 4, hh = (yp + x) * 4, k = (yp + xp) * 4;
        let s = 0;
        for (let ch = 0; ch < 3; ch++) {
          const gx = (px[c + ch] + 2 * px[f + ch] + px[k + ch]) - (px[a + ch] + 2 * px[d + ch] + px[g + ch]);
          const gy = (px[g + ch] + 2 * px[hh + ch] + px[k + ch]) - (px[a + ch] + 2 * px[b + ch] + px[c + ch]);
          s += gx * gx + gy * gy;
        }
        const v = Math.sqrt(s) * 0.25;
        out[y0 + x] = v >= 255 ? 255 : (v + 0.5) | 0;
      }
    }
    return out;
  }

  function edgeStamp(mask, px, edges, w, h, cx, cy, r, opts) {
    opts = opts || {};
    const sens = clamp(opts.sens == null ? 0.5 : opts.sens, 0, 1);
    const tol = opts.tol == null ? 10 + 40 * (1 - sens) : opts.tol, thr = 12 + 150 * (1 - sens);
    const val = opts.erase ? 0 : 255;
    const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(w - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(h - 1, Math.ceil(cy + r));
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    if (bw <= 0 || bh <= 0) return [x0, y0, x0, y0];
    const sx = clamp(Math.floor(cx), x0, x1), sy = clamp(Math.floor(cy), y0, y1);
    const c0 = opts.ref || labOfPick(px, w, h, { x: sx, y: sy }), tol2 = tol * tol, r2 = r * r;
    const seen = new Uint8Array(bw * bh), q = new Int32Array(bw * bh), tmp = [0, 0, 0];
    let qh = 0, qt = 0;
    function ok(x, y) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      if (dx * dx + dy * dy > r2) return false;
      const s = (y * w + x) * 4; rgb2lab(px[s], px[s + 1], px[s + 2], tmp, 0);
      const a = tmp[0] - c0[0], b = tmp[1] - c0[1], c = tmp[2] - c0[2];
      return a * a + b * b + c * c <= tol2;
    }
    if (opts.ref && !ok(sx, sy)) return [x0, y0, x0, y0];   // Bezugsfarbe gesetzt: Mitte liegt auf anderer Farbe -> nichts tun (Strich bleibt auf seiner Seite der Kante)
    seen[(sy - y0) * bw + (sx - x0)] = 1; q[qt++] = (sy - y0) * bw + (sx - x0);
    while (qh < qt) {
      const p = q[qh++], lx = p % bw, ly = (p / bw) | 0, x = lx + x0, y = ly + y0, gi = y * w + x;
      mask[gi] = val;
      if (edges[gi] > thr && !(x === sx && y === sy)) continue;     // Kantenpixel: wird aufgenommen, breitet sich nicht weiter aus
      for (let k = 0; k < 4; k++) {
        const nx = x + (k === 0 ? 1 : k === 1 ? -1 : 0), ny = y + (k === 2 ? 1 : k === 3 ? -1 : 0);
        if (nx < x0 || nx > x1 || ny < y0 || ny > y1) continue;
        const li = (ny - y0) * bw + (nx - x0);
        if (seen[li]) continue; seen[li] = 1;
        if (ok(nx, ny)) q[qt++] = li;
      }
    }
    return [x0, y0, x1 + 1, y1 + 1];
  }

  /* ================= Magnetisches Lasso ================= */

  function liveCost(edges, opts) {
    const gain = opts && opts.gain ? opts.gain : 64, out = new Float32Array(edges.length);
    for (let i = 0; i < edges.length; i++) { const e = Math.min(1, edges[i] / gain), u = 1 - e; out[i] = 0.02 + u * u; }
    return out;
  }
  function snapToEdge(edges, w, h, x, y, rad) {
    rad = rad == null ? 6 : rad;
    let bx = clamp(Math.floor(x), 0, w - 1), by = clamp(Math.floor(y), 0, h - 1), best = -1;
    for (let yy = Math.max(0, by - rad); yy <= Math.min(h - 1, by + rad); yy++) for (let xx = Math.max(0, bx - rad); xx <= Math.min(w - 1, bx + rad); xx++) {
      const dx = xx - x, dy = yy - y, d2 = dx * dx + dy * dy; if (d2 > rad * rad) continue;
      const v = edges[yy * w + xx] - Math.sqrt(d2) * 0.5;
      if (v > best) { best = v; bx = xx; by = yy; }
    }
    return { x: bx + 0.5, y: by + 0.5 };
  }

  function livewire(cost, w, h, a, b, opts) {
    const ax = clamp(Math.floor(a.x), 0, w - 1), ay = clamp(Math.floor(a.y), 0, h - 1);
    const bx = clamp(Math.floor(b.x), 0, w - 1), by = clamp(Math.floor(b.y), 0, h - 1);
    if (ax === bx && ay === by) return [{ x: ax + 0.5, y: ay + 0.5 }];
    const len = Math.hypot(bx - ax, by - ay), margin = opts && opts.margin != null ? opts.margin : Math.round(24 + 0.2 * len);
    const rx0 = Math.max(0, Math.min(ax, bx) - margin), rx1 = Math.min(w - 1, Math.max(ax, bx) + margin);
    const ry0 = Math.max(0, Math.min(ay, by) - margin), ry1 = Math.min(h - 1, Math.max(ay, by) + margin);
    const rw = rx1 - rx0 + 1, rh = ry1 - ry0 + 1, N = rw * rh;
    const dist = new Float32Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), pos = new Int32Array(N).fill(-1);
    const done = new Uint8Array(N), heap = new Int32Array(N);
    let hs = 0;
    function up(i) {
      const it = heap[i], dv = dist[it];
      while (i > 0) { const p = (i - 1) >> 1; if (dist[heap[p]] <= dv) break; heap[i] = heap[p]; pos[heap[i]] = i; i = p; }
      heap[i] = it; pos[it] = i;
    }
    function down(i) {
      const it = heap[i], dv = dist[it];
      for (;;) {
        let c = 2 * i + 1; if (c >= hs) break;
        if (c + 1 < hs && dist[heap[c + 1]] < dist[heap[c]]) c++;
        if (dist[heap[c]] >= dv) break;
        heap[i] = heap[c]; pos[heap[i]] = i; i = c;
      }
      heap[i] = it; pos[it] = i;
    }
    const src = (ay - ry0) * rw + (ax - rx0), dst = (by - ry0) * rw + (bx - rx0);
    dist[src] = 0; heap[hs++] = src; pos[src] = 0;
    const SQ = Math.SQRT2;
    while (hs > 0) {
      const u = heap[0]; hs--;
      if (hs > 0) { heap[0] = heap[hs]; pos[heap[0]] = 0; down(0); }
      pos[u] = -1; done[u] = 1;
      if (u === dst) break;
      const ux = u % rw, uy = (u / rw) | 0, du = dist[u];
      for (let dy = -1; dy <= 1; dy++) {
        const vy = uy + dy; if (vy < 0 || vy >= rh) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const vx = ux + dx; if (vx < 0 || vx >= rw) continue;
          const v = vy * rw + vx; if (done[v]) continue;
          const nd = du + cost[(vy + ry0) * w + vx + rx0] * (dx && dy ? SQ : 1);
          if (nd < dist[v]) {
            dist[v] = nd; prev[v] = u;
            if (pos[v] < 0) { heap[hs] = v; pos[v] = hs; hs++; up(hs - 1); } else up(pos[v]);
          }
        }
      }
    }
    const path = [];
    for (let p = dst; p !== -1; p = prev[p]) { path.push({ x: rx0 + (p % rw) + 0.5, y: ry0 + ((p / rw) | 0) + 0.5 }); if (p === src) break; }
    return path.reverse();
  }
  function livewirePath(cost, w, h, anchors, closed, opts) {
    const out = [], n = anchors.length;
    if (n < 2) return anchors.map(a => ({ x: a.x, y: a.y }));
    const segs = closed ? n : n - 1;
    for (let i = 0; i < segs; i++) {
      const p = livewire(cost, w, h, anchors[i], anchors[(i + 1) % n], opts);
      for (let k = out.length ? 1 : 0; k < p.length; k++) out.push(p[k]);
    }
    return out;
  }

  /* ================= Rastern (antialiased, Flaechenabdeckung) ================= */

  function rasterPolys(polys, w, h) {
    const st = w + 2, acc = new Float64Array(st * h + 2);
    function line(X0, Y0, X1, Y1) {
      if (Y0 === Y1) return;
      let dir = 1, x0 = X0, y0 = Y0, x1 = X1, y1 = Y1;
      if (y0 > y1) { dir = -1; x0 = X1; y0 = Y1; x1 = X0; y1 = Y0; }
      if (y1 <= 0 || y0 >= h) return;
      const dxdy = (x1 - x0) / (y1 - y0);
      let x = x0;
      if (y0 < 0) x -= y0 * dxdy;
      const ys = y0 > 0 ? Math.floor(y0) : 0, ye = Math.min(h, Math.ceil(y1));
      for (let y = ys; y < ye; y++) {
        const ls = y * st, dy = Math.min(y + 1, y1) - Math.max(y, y0), xn = x + dxdy * dy, d = dy * dir;
        const xa = x < xn ? x : xn, xb = x < xn ? xn : x;
        const xaf = Math.floor(xa), xai = xaf, xbc = Math.ceil(xb), xbi = xbc;
        if (xbi <= xai + 1) {
          const xmf = 0.5 * (x + xn) - xaf;
          acc[ls + xai] += d - d * xmf; acc[ls + xai + 1] += d * xmf;
        } else {
          const s = 1 / (xb - xa), xaF = xa - xaf, a0 = 0.5 * s * (1 - xaF) * (1 - xaF);
          const xbF = xb - xbc + 1, am = 0.5 * s * xbF * xbF;
          acc[ls + xai] += d * a0;
          if (xbi === xai + 2) acc[ls + xai + 1] += d * (1 - a0 - am);
          else {
            const a1 = s * (1.5 - xaF);
            acc[ls + xai + 1] += d * (a1 - a0);
            for (let xi = xai + 2; xi < xbi - 1; xi++) acc[ls + xi] += d * s;
            const a2 = a1 + (xbi - xai - 3) * s;
            acc[ls + xbi - 1] += d * (1 - a2 - am);
          }
          acc[ls + xbi] += d * am;
        }
        x = xn;
      }
    }
    function seg(x0, y0, x1, y1) {
      if (x0 <= 0 && x1 <= 0) return line(0, y0, 0, y1);
      if (x0 >= w && x1 >= w) return line(w, y0, w, y1);
      if (x0 >= 0 && x0 <= w && x1 >= 0 && x1 <= w) return line(x0, y0, x1, y1);
      const ts = [0, 1];
      if ((x0 < 0) !== (x1 < 0)) ts.push((0 - x0) / (x1 - x0));
      if ((x0 > w) !== (x1 > w)) ts.push((w - x0) / (x1 - x0));
      ts.sort((a, b) => a - b);
      for (let i = 0; i + 1 < ts.length; i++) {
        const xa = x0 + (x1 - x0) * ts[i], ya = y0 + (y1 - y0) * ts[i], xb = x0 + (x1 - x0) * ts[i + 1], yb = y0 + (y1 - y0) * ts[i + 1];
        const mid = (xa + xb) * 0.5;
        if (mid <= 0) line(0, ya, 0, yb); else if (mid >= w) line(w, ya, w, yb); else line(clamp(xa, 0, w), ya, clamp(xb, 0, w), yb);
      }
    }
    for (const pts of polys) {
      const n = pts.length; if (n < 3) continue;
      for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; seg(p.x, p.y, q.x, q.y); }
    }
    const out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      let s = 0; const ls = y * st, lo = y * w;
      for (let x = 0; x < w; x++) { s += acc[ls + x]; const c = Math.abs(s); out[lo + x] = c >= 1 ? 255 : (c * 255 + 0.5) | 0; }
    }
    return out;
  }
  function scalePts(pts, w, h, norm) { return norm ? pts.map(p => ({ x: p.x * w, y: p.y * h })) : pts; }
  function polyToMask(pts, w, h, opts) { return rasterPolys([scalePts(pts, w, h, opts && opts.norm)], w, h); }

  function rotPts(pts, cx, cy, rot) {
    if (!rot) return pts;
    const c = Math.cos(rot), s = Math.sin(rot);
    return pts.map(p => { const dx = p.x - cx, dy = p.y - cy; return { x: cx + dx * c - dy * s, y: cy + dx * s + dy * c }; });
  }
  function rectMask(w, h, x, y, rw, rh, opts) {
    opts = opts || {}; if (opts.norm) { x *= w; y *= h; rw *= w; rh *= h; }
    const pts = [{ x: x, y: y }, { x: x + rw, y: y }, { x: x + rw, y: y + rh }, { x: x, y: y + rh }];
    return rasterPolys([rotPts(pts, x + rw / 2, y + rh / 2, opts.rot)], w, h);
  }
  function ellipseMask(w, h, cx, cy, rx, ry, opts) {
    opts = opts || {}; if (opts.norm) { cx *= w; cy *= h; rx *= w; ry *= h; }
    const N = clamp(Math.ceil(2 * Math.PI * Math.max(rx, ry) / 1.2), 48, 1440), f = Math.sqrt(2 * Math.PI / (N * Math.sin(2 * Math.PI / N)));
    const pts = [];
    for (let i = 0; i < N; i++) { const a = i / N * 2 * Math.PI; pts.push({ x: cx + Math.cos(a) * rx * f, y: cy + Math.sin(a) * ry * f }); }
    return rasterPolys([rotPts(pts, cx, cy, opts.rot)], w, h);
  }
  function bezierToPoly(path, w, h, opts) {
    const norm = opts && opts.norm, P = path.pts, n = P.length, out = [];
    if (n < 2) return out;
    const sx = norm ? w : 1, sy = norm ? h : 1;
    const g = (p, k, d) => (p[k] == null ? d : p[k]);
    const segs = path.closed ? n : n - 1;
    for (let i = 0; i < segs; i++) {
      const a = P[i], b = P[(i + 1) % n];
      const x0 = a.x * sx, y0 = a.y * sy, x3 = b.x * sx, y3 = b.y * sy;
      const x1 = g(a, 'hx2', a.x) * sx, y1 = g(a, 'hy2', a.y) * sy, x2 = g(b, 'hx1', b.x) * sx, y2 = g(b, 'hy1', b.y) * sy;
      const L = Math.hypot(x1 - x0, y1 - y0) + Math.hypot(x2 - x1, y2 - y1) + Math.hypot(x3 - x2, y3 - y2);
      const steps = clamp(Math.ceil(L / 1.5), 6, 400);
      for (let k = 0; k < steps; k++) {
        const t = k / steps, u = 1 - t, b0 = u * u * u, b1 = 3 * u * u * t, b2 = 3 * u * t * t, b3 = t * t * t;
        out.push({ x: b0 * x0 + b1 * x1 + b2 * x2 + b3 * x3, y: b0 * y0 + b1 * y1 + b2 * y2 + b3 * y3 });
      }
    }
    if (!path.closed) out.push({ x: P[n - 1].x * sx, y: P[n - 1].y * sy });
    return out;
  }
  function pathToMask(path, w, h, opts) { return rasterPolys([bezierToPoly(path, w, h, opts)], w, h); }

  function easeFn(e, t) { t = clamp(t, 0, 1); return e === 'smooth' ? t * t * (3 - 2 * t) : t; }
  function linearGradient(w, h, x0, y0, x1, y1, opts) {
    opts = opts || {}; if (opts.norm) { x0 *= w; x1 *= w; y0 *= h; y1 *= h; }
    const out = new Uint8Array(w * h), dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const t = ((x + 0.5 - x0) * dx + (y + 0.5 - y0) * dy) / l2;
      out[y * w + x] = ((1 - easeFn(opts.ease, t)) * 255 + 0.5) | 0;
    }
    return out;
  }
  function radialGradient(w, h, cx, cy, r0, r1, opts) {
    opts = opts || {}; if (opts.norm) { cx *= w; cy *= h; r0 *= w; r1 *= w; }
    const asp = opts.aspect || 1, out = new Uint8Array(w * h), span = Math.max(1e-6, r1 - r0);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = Math.hypot(x + 0.5 - cx, (y + 0.5 - cy) / asp);
      out[y * w + x] = ((1 - easeFn(opts.ease, (d - r0) / span)) * 255 + 0.5) | 0;
    }
    return out;
  }

  /* ================= Verknuepfen ================= */

  function combine(a, b, mode) {
    const n = a.length, o = new Uint8Array(n);
    let i;
    if (mode === 'add') for (i = 0; i < n; i++) o[i] = a[i] > b[i] ? a[i] : b[i];
    else if (mode === 'intersect') for (i = 0; i < n; i++) o[i] = a[i] < b[i] ? a[i] : b[i];
    else if (mode === 'sub') for (i = 0; i < n; i++) o[i] = (a[i] * (255 - b[i]) / 255 + 0.5) | 0;
    else if (mode === 'xor') for (i = 0; i < n; i++) o[i] = ((a[i] * (255 - b[i]) + b[i] * (255 - a[i])) / 255 + 0.5) | 0;
    else o.set(b);
    return o;
  }
  function invert(m) { const o = new Uint8Array(m.length); for (let i = 0; i < m.length; i++) o[i] = 255 - m[i]; return o; }
  function threshold(m, t, soft) {
    t = t == null ? 128 : t; const o = new Uint8Array(m.length), s = (soft || 0) * 0.5;
    for (let i = 0; i < m.length; i++) o[i] = s > 0 ? (smoothstep(t - s, t + s, m[i]) * 255 + 0.5) | 0 : (m[i] >= t ? 255 : 0);
    return o;
  }

  /* Zusammenhangskomponenten (4er) von bin; liefert {labels (0 = keine), sizes[1..]} */
  function labelComponents(bin, w, h) {
    const n = w * h, lab = new Int32Array(n), q = new Int32Array(n), sizes = [0];
    let cnt = 0;
    for (let s = 0; s < n; s++) {
      if (!bin[s] || lab[s]) continue;
      cnt++; let qh = 0, qt = 0; lab[s] = cnt; q[qt++] = s;
      while (qh < qt) {
        const p = q[qh++], x = p % w, y = (p / w) | 0;
        if (x > 0 && bin[p - 1] && !lab[p - 1]) { lab[p - 1] = cnt; q[qt++] = p - 1; }
        if (x < w - 1 && bin[p + 1] && !lab[p + 1]) { lab[p + 1] = cnt; q[qt++] = p + 1; }
        if (y > 0 && bin[p - w] && !lab[p - w]) { lab[p - w] = cnt; q[qt++] = p - w; }
        if (y < h - 1 && bin[p + w] && !lab[p + w]) { lab[p + w] = cnt; q[qt++] = p + w; }
      }
      sizes.push(qt);
    }
    return { labels: lab, sizes: sizes, count: cnt };
  }
  /* Teilmaske: Werte der Komponenten, bei denen keep[label] gilt, samt weichem Saum (Pixel 0<v<thr direkt daneben) */
  function pickComponents(mask, w, h, thr, labels, keep) {
    const n = w * h, o = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (labels[i] && keep(labels[i])) o[i] = mask[i];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, v = mask[i];
      if (v <= 0 || v >= thr || labels[i]) continue;
      if ((x > 0 && o[i - 1] >= thr) || (x < w - 1 && o[i + 1] >= thr) || (y > 0 && o[i - w] >= thr) || (y < h - 1 && o[i + w] >= thr)) o[i] = v;
    }
    return o;
  }
  function binOf(mask, thr) { const b = new Uint8Array(mask.length); for (let i = 0; i < mask.length; i++) b[i] = mask[i] >= thr ? 1 : 0; return b; }
  function componentAt(mask, w, h, x, y, thr) {
    thr = thr || 128; const L = labelComponents(binOf(mask, thr), w, h);
    const id = L.labels[clamp(Math.floor(y), 0, h - 1) * w + clamp(Math.floor(x), 0, w - 1)];
    if (!id) return new Uint8Array(w * h);
    return pickComponents(mask, w, h, thr, L.labels, c => c === id);
  }
  function largestComponent(mask, w, h, thr) {
    thr = thr || 128; const L = labelComponents(binOf(mask, thr), w, h);
    let best = 0; for (let c = 1; c <= L.count; c++) if (L.sizes[c] > L.sizes[best]) best = c;
    if (!best) return new Uint8Array(w * h);
    return pickComponents(mask, w, h, thr, L.labels, c => c === best);
  }
  function removeSmall(mask, w, h, minArea, thr) {
    thr = thr || 128; const L = labelComponents(binOf(mask, thr), w, h);
    return pickComponents(mask, w, h, thr, L.labels, c => L.sizes[c] >= minArea);
  }
  function fillHoles(mask, w, h, opts) {
    opts = opts || {}; const thr = opts.thr || 128, maxArea = opts.maxArea == null ? Infinity : opts.maxArea;
    const bg = new Uint8Array(w * h); for (let i = 0; i < bg.length; i++) bg[i] = mask[i] < thr ? 1 : 0;
    const L = labelComponents(bg, w, h), border = new Uint8Array(L.count + 1);
    for (let x = 0; x < w; x++) { border[L.labels[x]] = 1; border[L.labels[(h - 1) * w + x]] = 1; }
    for (let y = 0; y < h; y++) { border[L.labels[y * w]] = 1; border[L.labels[y * w + w - 1]] = 1; }
    const o = mask.slice();
    for (let i = 0; i < o.length; i++) { const c = L.labels[i]; if (c && !border[c] && L.sizes[c] <= maxArea) o[i] = 255; }
    return o;
  }

  /* ================= Hilfen: Skalieren ================= */

  /* Flaechenmittel auf (w2,h2); ch Kanaele; Ergebnis Uint8Array */
  function boxDown(src, w, h, ch, w2, h2) {
    const tmp = new Float32Array(w2 * h * ch), out = new Uint8Array(w2 * h2 * ch), sxr = w / w2, syr = h / h2;
    for (let y = 0; y < h; y++) for (let x = 0; x < w2; x++) {
      const a = x * sxr, b = (x + 1) * sxr, i0 = Math.floor(a), i1 = Math.min(w - 1, Math.ceil(b) - 1);
      for (let c = 0; c < ch; c++) {
        let s = 0, ws = 0;
        for (let i = i0; i <= i1; i++) { const wt = Math.min(i + 1, b) - Math.max(i, a); if (wt <= 0) continue; s += wt * src[(y * w + i) * ch + c]; ws += wt; }
        tmp[(y * w2 + x) * ch + c] = s / ws;
      }
    }
    for (let y = 0; y < h2; y++) {
      const a = y * syr, b = (y + 1) * syr, j0 = Math.floor(a), j1 = Math.min(h - 1, Math.ceil(b) - 1);
      for (let x = 0; x < w2; x++) for (let c = 0; c < ch; c++) {
        let s = 0, ws = 0;
        for (let j = j0; j <= j1; j++) { const wt = Math.min(j + 1, b) - Math.max(j, a); if (wt <= 0) continue; s += wt * tmp[(j * w2 + x) * ch + c]; ws += wt; }
        out[(y * w2 + x) * ch + c] = (s / ws + 0.5) | 0;
      }
    }
    return out;
  }
  function resizeBilinear(src, sw, sh, dw, dh) {
    const out = new Uint8Array(dw * dh);
    for (let y = 0; y < dh; y++) {
      const fy = clamp((y + 0.5) * sh / dh - 0.5, 0, sh - 1), y0 = Math.floor(fy), y1 = Math.min(sh - 1, y0 + 1), ty = fy - y0;
      for (let x = 0; x < dw; x++) {
        const fx = clamp((x + 0.5) * sw / dw - 0.5, 0, sw - 1), x0 = Math.floor(fx), x1 = Math.min(sw - 1, x0 + 1), tx = fx - x0;
        const a = src[y0 * sw + x0] * (1 - tx) + src[y0 * sw + x1] * tx, b = src[y1 * sw + x0] * (1 - tx) + src[y1 * sw + x1] * tx;
        out[y * dw + x] = (a * (1 - ty) + b * ty + 0.5) | 0;
      }
    }
    return out;
  }

  /* ================= Grabcut-aehnlich: GMM + Graph-Schnitt ================= */

  function kmeans(S, m, K, seed, iters) {
    const rnd = mulberry32(seed), C = new Float64Array(3 * K), asg = new Uint8Array(m);
    for (let k = 0; k < K; k++) { const i = Math.floor(rnd() * m) * 3; C[3 * k] = S[i]; C[3 * k + 1] = S[i + 1]; C[3 * k + 2] = S[i + 2]; }
    const sum = new Float64Array(3 * K), cnt = new Int32Array(K);
    for (let it = 0; it < iters; it++) {
      sum.fill(0); cnt.fill(0);
      for (let i = 0; i < m; i++) {
        const r = S[3 * i], g = S[3 * i + 1], b = S[3 * i + 2]; let best = 0, bd = Infinity;
        for (let k = 0; k < K; k++) { const dr = r - C[3 * k], dg = g - C[3 * k + 1], db = b - C[3 * k + 2], d = dr * dr + dg * dg + db * db; if (d < bd) { bd = d; best = k; } }
        asg[i] = best; cnt[best]++; sum[3 * best] += r; sum[3 * best + 1] += g; sum[3 * best + 2] += b;
      }
      for (let k = 0; k < K; k++) {
        if (cnt[k] > 0) { C[3 * k] = sum[3 * k] / cnt[k]; C[3 * k + 1] = sum[3 * k + 1] / cnt[k]; C[3 * k + 2] = sum[3 * k + 2] / cnt[k]; }
        else { const i = Math.floor(rnd() * m) * 3; C[3 * k] = S[i]; C[3 * k + 1] = S[i + 1]; C[3 * k + 2] = S[i + 2]; }
      }
    }
    return asg;
  }
  /* Gauss-Mischung aus Proben (RGB), k Komponenten, feste Startwerte */
  function fitGMM(S, m, K, seed) {
    if (m < 1) return null;
    K = Math.max(1, Math.min(K, Math.floor(m / 12)));
    const asg = kmeans(S, m, K, seed, 8), ridge = 8, comps = [];
    for (let k = 0; k < K; k++) {
      let n = 0, mr = 0, mg = 0, mb = 0;
      for (let i = 0; i < m; i++) if (asg[i] === k) { n++; mr += S[3 * i]; mg += S[3 * i + 1]; mb += S[3 * i + 2]; }
      if (n < 2) continue;
      mr /= n; mg /= n; mb /= n;
      let c11 = 0, c12 = 0, c13 = 0, c22 = 0, c23 = 0, c33 = 0;
      for (let i = 0; i < m; i++) if (asg[i] === k) {
        const a = S[3 * i] - mr, b = S[3 * i + 1] - mg, c = S[3 * i + 2] - mb;
        c11 += a * a; c12 += a * b; c13 += a * c; c22 += b * b; c23 += b * c; c33 += c * c;
      }
      c11 = c11 / n + ridge; c12 /= n; c13 /= n; c22 = c22 / n + ridge; c23 /= n; c33 = c33 / n + ridge;
      const A = c22 * c33 - c23 * c23, B = c13 * c23 - c12 * c33, C2 = c12 * c23 - c13 * c22;
      const det = c11 * A + c12 * B + c13 * C2;
      if (!(det > 1e-9)) continue;
      const id = 1 / det;
      comps.push({
        mu: [mr, mg, mb], w: n / m,
        i11: A * id, i12: B * id, i13: C2 * id, i22: (c11 * c33 - c13 * c13) * id, i23: (c12 * c13 - c11 * c23) * id, i33: (c11 * c22 - c12 * c12) * id,
        lc: Math.log(n / m) - 0.5 * Math.log(Math.pow(2 * Math.PI, 3) * det)
      });
    }
    return comps.length ? comps : null;
  }
  function gmmCost(g, r, gg, b) {
    if (!g) return 20;
    let mx = -Infinity; const t = gmmCost._t || (gmmCost._t = new Float64Array(16));
    for (let k = 0; k < g.length; k++) {
      const c = g[k], a = r - c.mu[0], d = gg - c.mu[1], e = b - c.mu[2];
      const q = c.i11 * a * a + c.i22 * d * d + c.i33 * e * e + 2 * (c.i12 * a * d + c.i13 * a * e + c.i23 * d * e);
      t[k] = c.lc - 0.5 * q; if (t[k] > mx) mx = t[k];
    }
    let s = 0; for (let k = 0; k < g.length; k++) s += Math.exp(t[k] - mx);
    return -(mx + Math.log(s));
  }

  const DX8 = [1, -1, 0, 0, 1, -1, 1, -1], DY8 = [0, 0, 1, -1, 1, -1, -1, 1], LW8 = [1, 1, 1, 1, Math.SQRT1_2, Math.SQRT1_2, Math.SQRT1_2, Math.SQRT1_2];

  /* Max-Flow (Dinic) auf Knoten mit Ueberschuss e (>0 Quelle, <0 Senke) und symmetrischen Nachbarkapazitaeten cap[8*p+d].
     Gibt Uint8Array: 1 = Quellseite (Vordergrund). */
  function maxflowSide(m, nbr, cap, exc) {
    const eps = 1e-9, supply = new Float64Array(m), demand = new Float64Array(m);
    for (let p = 0; p < m; p++) { if (exc[p] > 0) supply[p] = exc[p]; else demand[p] = -exc[p]; }
    const level = new Int32Array(m), queue = new Int32Array(m), it = new Uint8Array(m);
    const pathN = new Int32Array(m + 1), pathD = new Int8Array(m + 1);
    for (let phase = 0; phase < 5000; phase++) {
      level.fill(-1); let qh = 0, qt = 0;
      for (let p = 0; p < m; p++) if (supply[p] > eps) { level[p] = 0; queue[qt++] = p; }
      if (!qt) break;
      let Ls = -1;
      while (qh < qt) {
        const u = queue[qh++];
        if (Ls >= 0 && level[u] >= Ls) break;
        if (demand[u] > eps) { Ls = level[u]; break; }
        const lu = level[u] + 1;
        for (let d = 0; d < 8; d++) {
          const v = nbr[8 * u + d];
          if (v >= 0 && cap[8 * u + d] > eps && level[v] < 0) { level[v] = lu; queue[qt++] = v; }
        }
      }
      if (Ls < 0) break;
      it.fill(0);
      for (let s = 0; s < m; s++) {
        if (supply[s] <= eps || level[s] !== 0) continue;
        while (supply[s] > eps) {
          let u = s, depth = 0, found = false;
          for (;;) {
            if (demand[u] > eps) { found = true; break; }
            let adv = false;
            while (it[u] < 8) {
              const d = it[u], v = nbr[8 * u + d];
              if (v >= 0 && cap[8 * u + d] > eps && level[v] === level[u] + 1 && level[u] < Ls) { pathN[depth] = u; pathD[depth] = d; depth++; u = v; adv = true; break; }
              it[u]++;
            }
            if (adv) continue;
            if (depth === 0) break;
            level[u] = -1; depth--; u = pathN[depth]; it[u]++;
          }
          if (!found) break;
          let f = Math.min(supply[s], demand[u]);
          for (let k = 0; k < depth; k++) { const c = cap[8 * pathN[k] + pathD[k]]; if (c < f) f = c; }
          for (let k = 0; k < depth; k++) {
            const a = pathN[k], d = pathD[k], v = nbr[8 * a + d];
            cap[8 * a + d] -= f; cap[8 * v + (d ^ 1)] += f;
          }
          supply[s] -= f; demand[u] -= f;
        }
      }
    }
    const side = new Uint8Array(m), queue2 = queue; let qh = 0, qt = 0;
    for (let p = 0; p < m; p++) if (supply[p] > eps) { side[p] = 1; queue2[qt++] = p; }
    while (qh < qt) {
      const u = queue2[qh++];
      for (let d = 0; d < 8; d++) { const v = nbr[8 * u + d]; if (v >= 0 && !side[v] && cap[8 * u + d] > eps) { side[v] = 1; queue2[qt++] = v; } }
    }
    return side;
  }

  /* Trimap: 0 sicher hinten, 1 unsicher, 2 sicher vorn. lab: Startproben (1 vorn, 0 hinten, 2 unbenutzt) */
  function buildTrimap(w, h, mask, rect, bandIn, bandOut) {
    const n = w * h, tri = new Uint8Array(n), lab = new Uint8Array(n).fill(2);
    let unknown = 0;
    if (mask) {
      const sd = sdf(mask, w, h), near = Math.max(48, 4 * Math.max(bandIn, bandOut));
      for (let i = 0; i < n; i++) {
        const s = sd[i];
        if (s < -bandIn) { tri[i] = 2; if (s > -near) lab[i] = 1; }
        else if (s > bandOut) { tri[i] = 0; if (s < near) lab[i] = 0; }
        else { tri[i] = 1; unknown++; }
      }
    } else {
      const rx0 = clamp(Math.round(rect.x), 0, w), ry0 = clamp(Math.round(rect.y), 0, h);
      const rx1 = clamp(Math.round(rect.x + rect.w), 0, w), ry1 = clamp(Math.round(rect.y + rect.h), 0, h);
      const mx = Math.round((rx1 - rx0) * 0.25), my = Math.round((ry1 - ry0) * 0.25);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (x >= rx0 && x < rx1 && y >= ry0 && y < ry1) {
          tri[i] = 1; unknown++;
          if (x >= rx0 + mx && x < rx1 - mx && y >= ry0 + my && y < ry1 - my) lab[i] = 1;
        } else { tri[i] = 0; lab[i] = 0; }
      }
    }
    return { tri: tri, lab: lab, unknown: unknown };
  }

  function gatherSamples(px, lab, want, maxS) {
    let cnt = 0; const n = lab.length;
    for (let i = 0; i < n; i++) if (lab[i] === want) cnt++;
    if (!cnt) return { S: null, m: 0 };
    const stride = Math.max(1, Math.ceil(cnt / maxS)), S = new Float32Array(Math.ceil(cnt / stride) * 3);
    let m = 0, c = 0;
    for (let i = 0; i < n; i++) if (lab[i] === want) {
      if (c++ % stride === 0) { S[3 * m] = px[4 * i]; S[3 * m + 1] = px[4 * i + 1]; S[3 * m + 2] = px[4 * i + 2]; m++; }
    }
    return { S: S, m: m };
  }

  /* Schnitt auf einer Aufloesung; Ergebnis Uint8Array 255/0 */
  function cutCore(px, w, h, T, opts) {
    const n = w * h, tri = T.tri, idx = new Int32Array(T.unknown), nodeId = new Int32Array(n).fill(-1);
    let m = 0;
    for (let i = 0; i < n; i++) if (tri[i] === 1) { nodeId[i] = m; idx[m++] = i; }
    const result = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (tri[i] === 2) result[i] = 255;
    if (!m) return result;
    // Glattheit: beta aus dem mittleren Farbabstand benachbarter Pixel im Band
    let sumD = 0, cntD = 0;
    for (let k = 0; k < m; k++) {
      const i = idx[k], x = i % w, y = (i / w) | 0;
      for (let d = 0; d < 8; d += 2) {
        const nx = x + DX8[d], ny = y + DY8[d]; if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
        const j = ny * w + nx, a = px[4 * i] - px[4 * j], b = px[4 * i + 1] - px[4 * j + 1], c = px[4 * i + 2] - px[4 * j + 2];
        sumD += a * a + b * b + c * c; cntD++;
      }
    }
    const beta = 1 / (2 * (sumD / Math.max(1, cntD)) + 1e-6), gamma = opts.gamma;
    const nbr = new Int32Array(8 * m).fill(-1), cap = new Float64Array(8 * m), exc0 = new Float64Array(m);
    for (let k = 0; k < m; k++) {
      const i = idx[k], x = i % w, y = (i / w) | 0;
      for (let d = 0; d < 8; d++) {
        const nx = x + DX8[d], ny = y + DY8[d]; if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
        const j = ny * w + nx, a = px[4 * i] - px[4 * j], b = px[4 * i + 1] - px[4 * j + 1], c = px[4 * i + 2] - px[4 * j + 2];
        const wt = gamma * Math.exp(-beta * (a * a + b * b + c * c)) * LW8[d];
        if (nodeId[j] >= 0) { nbr[8 * k + d] = nodeId[j]; cap[8 * k + d] = wt; }
        else if (tri[j] === 2) exc0[k] += wt; else exc0[k] -= wt;
      }
    }
    const lab = T.lab.slice(), exc = new Float64Array(m), LIM = 60;
    for (let it = 0; it < opts.iter; it++) {
      const sf = gatherSamples(px, lab, 1, 20000), sb = gatherSamples(px, lab, 0, 20000);
      const gf = fitGMM(sf.S, sf.m, opts.k, opts.seed + it), gb = fitGMM(sb.S, sb.m, opts.k, opts.seed + 101 + it);
      for (let k = 0; k < m; k++) {
        const i = idx[k], r = px[4 * i], g = px[4 * i + 1], b = px[4 * i + 2];
        exc[k] = exc0[k] + clamp(gmmCost(gb, r, g, b) - gmmCost(gf, r, g, b), -LIM, LIM);
      }
      const capc = cap.slice(), side = maxflowSide(m, nbr, capc, exc);
      for (let k = 0; k < m; k++) lab[idx[k]] = side[k];
      for (let i = 0; i < n; i++) if (tri[i] === 2) lab[i] = 1; else if (tri[i] === 0) lab[i] = 0;
      if (it + 1 < opts.iter) { for (let i = 0; i < n; i++) if (tri[i] === 1 && T.lab[i] === 2 && false) lab[i] = 2; }
    }
    for (let k = 0; k < m; k++) result[idx[k]] = lab[idx[k]] === 1 ? 255 : 0;
    return result;
  }

  function refineGraph(px, w, h, mask, opts) {
    opts = opts || {};
    const o = {
      iter: clamp(Math.round(opts.iter || 2), 1, 5), k: opts.k || 5, gamma: opts.gamma == null ? 25 : opts.gamma, seed: opts.seed == null ? 12345 : opts.seed
    };
    const bandIn = opts.bandIn != null ? opts.bandIn : (opts.band != null ? opts.band : 12);
    const bandOut = opts.bandOut != null ? opts.bandOut : (opts.band != null ? opts.band : 12);
    const maxPixels = opts.maxPixels || 600000, maxNodes = opts.maxNodes || 250000, rect = mask ? null : opts.rect;
    if (!mask && !rect) throw new Error('refineGraph: mask oder opts.rect noetig');
    const n = w * h, T0 = buildTrimap(w, h, mask, rect, bandIn, bandOut);
    if (!T0.unknown) { const r0 = new Uint8Array(n); for (let i = 0; i < n; i++) r0[i] = T0.tri[i] === 2 ? 255 : 0; return r0; }
    const f = Math.min(1, Math.sqrt(maxPixels / n), Math.sqrt(maxNodes / T0.unknown));
    if (f >= 0.999) {
      if (!mask) o.iter = Math.max(o.iter, 3);
      return smooth(cutCore(px, w, h, T0, o), w, h, 0.75);
    }
    const w2 = Math.max(8, Math.round(w * f)), h2 = Math.max(8, Math.round(h * f)), fx = w2 / w, fy = h2 / h;
    const px2 = boxDown(px, w, h, 4, w2, h2);
    let T2;
    if (mask) T2 = buildTrimap(w2, h2, boxDown(mask, w, h, 1, w2, h2), null, Math.max(1.5, bandIn * fx), Math.max(1.5, bandOut * fx));
    else { T2 = buildTrimap(w2, h2, null, { x: rect.x * fx, y: rect.y * fy, w: rect.w * fx, h: rect.h * fy }, 0, 0); o.iter = Math.max(o.iter, 3); }
    const low = smooth(cutCore(px2, w2, h2, T2, o), w2, h2, 0.75), up = resizeBilinear(low, w2, h2, w, h), out = new Uint8Array(n);
    for (let i = 0; i < n; i++) out[i] = T0.tri[i] === 2 ? 255 : (T0.tri[i] === 0 ? 0 : up[i]);
    return out;
  }

  /* ================= Rand verfeinern (Matting, Blur-Fusion-artig) ================= */

  function refineEdgeCore(px, w, h, mask, band, minDiff) {
    const n = w * h, sd = sdf(mask, w, h), sigma = Math.max(1.5, band * 0.8);
    const wf = new Float32Array(n), wb = new Float32Array(n), F = new Float32Array(3 * n), Bk = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) {
      if (sd[i] < -band) { wf[i] = 1; F[3 * i] = px[4 * i]; F[3 * i + 1] = px[4 * i + 1]; F[3 * i + 2] = px[4 * i + 2]; }
      else if (sd[i] > band) { wb[i] = 1; Bk[3 * i] = px[4 * i]; Bk[3 * i + 1] = px[4 * i + 1]; Bk[3 * i + 2] = px[4 * i + 2]; }
    }
    const chans = [];
    for (let c = 0; c < 3; c++) {
      const a = new Float32Array(n), b = new Float32Array(n);
      for (let i = 0; i < n; i++) { a[i] = F[3 * i + c]; b[i] = Bk[3 * i + c]; }
      chans.push(blurF32(a, w, h, sigma), blurF32(b, w, h, sigma));
    }
    blurF32(wf, w, h, sigma); blurF32(wb, w, h, sigma);
    const alpha = new Uint8Array(n), rgb = new Uint8ClampedArray(3 * n);
    for (let i = 0; i < n; i++) {
      const r = px[4 * i], g = px[4 * i + 1], b = px[4 * i + 2], a0 = mask[i] / 255;
      rgb[3 * i] = r; rgb[3 * i + 1] = g; rgb[3 * i + 2] = b; alpha[i] = mask[i];
      if (Math.abs(sd[i]) > band) continue;
      if (wf[i] < 1e-4 || wb[i] < 1e-4) continue;
      const fr = chans[0][i] / wf[i], fg = chans[2][i] / wf[i], fb = chans[4][i] / wf[i];
      const br = chans[1][i] / wb[i], bg = chans[3][i] / wb[i], bb = chans[5][i] / wb[i];
      const dr = fr - br, dg = fg - bg, db = fb - bb, den = dr * dr + dg * dg + db * db;
      const conf = smoothstep(minDiff * 0.4, minDiff, Math.sqrt(den));
      const ap = den > 1e-6 ? clamp(((r - br) * dr + (g - bg) * dg + (b - bb) * db) / den, 0, 1) : a0;
      const al = conf * ap + (1 - conf) * a0;
      alpha[i] = (al * 255 + 0.5) | 0;
      if (conf > 0 && al > 0.02) {
        const t = smoothstep(0.02, 0.3, al) * conf, ia = 1 / al;
        const cr = clamp((r - (1 - al) * br) * ia, 0, 255), cg = clamp((g - (1 - al) * bg) * ia, 0, 255), cb = clamp((b - (1 - al) * bb) * ia, 0, 255);
        rgb[3 * i] = t * cr + (1 - t) * (conf * fr + (1 - conf) * r);
        rgb[3 * i + 1] = t * cg + (1 - t) * (conf * fg + (1 - conf) * g);
        rgb[3 * i + 2] = t * cb + (1 - t) * (conf * fb + (1 - conf) * b);
      }
    }
    return { alpha: alpha, rgb: rgb, sd: sd };
  }
  function refineEdge(px, w, h, mask, band, opts) {
    opts = opts || {}; band = band > 0 ? band : 6;
    const minDiff = opts.minDiff == null ? 40 : opts.minDiff, n = w * h;
    // Teilbereich: Rechteck (Pinsel) oder Umgebung des Bandes, jeweils mit Rand fuer die Weichzeichnung
    const pad = Math.ceil(3 * Math.max(1.5, band * 0.8)) + 2 + Math.ceil(band);
    let x0 = 0, y0 = 0, x1 = w, y1 = h;
    if (opts.rect) {
      x0 = clamp(Math.floor(opts.rect.x) - pad, 0, w); y0 = clamp(Math.floor(opts.rect.y) - pad, 0, h);
      x1 = clamp(Math.ceil(opts.rect.x + opts.rect.w) + pad, 0, w); y1 = clamp(Math.ceil(opts.rect.y + opts.rect.h) + pad, 0, h);
    }
    const cw = x1 - x0, ch = y1 - y0;
    const alpha = mask.slice(), rgb = new Uint8ClampedArray(3 * n);
    for (let i = 0; i < n; i++) { rgb[3 * i] = px[4 * i]; rgb[3 * i + 1] = px[4 * i + 1]; rgb[3 * i + 2] = px[4 * i + 2]; }
    if (cw <= 0 || ch <= 0) return { alpha: alpha, rgb: rgb };
    const cpx = new Uint8ClampedArray(cw * ch * 4), cm = new Uint8Array(cw * ch);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const s = (y + y0) * w + x + x0, d = y * cw + x; cm[d] = mask[s];
      cpx[4 * d] = px[4 * s]; cpx[4 * d + 1] = px[4 * s + 1]; cpx[4 * d + 2] = px[4 * s + 2]; cpx[4 * d + 3] = 255;
    }
    const R = refineEdgeCore(cpx, cw, ch, cm, band, minDiff);
    const rx0 = opts.rect ? clamp(Math.floor(opts.rect.x), 0, w) : 0, ry0 = opts.rect ? clamp(Math.floor(opts.rect.y), 0, h) : 0;
    const rx1 = opts.rect ? clamp(Math.ceil(opts.rect.x + opts.rect.w), 0, w) : w, ry1 = opts.rect ? clamp(Math.ceil(opts.rect.y + opts.rect.h), 0, h) : h;
    for (let y = ry0; y < ry1; y++) for (let x = rx0; x < rx1; x++) {
      const s = (y - y0) * cw + (x - x0), d = y * w + x;
      alpha[d] = R.alpha[s]; rgb[3 * d] = R.rgb[3 * s]; rgb[3 * d + 1] = R.rgb[3 * s + 1]; rgb[3 * d + 2] = R.rgb[3 * s + 2];
    }
    return { alpha: alpha, rgb: rgb };
  }

  const pickLab = (px, w, h, x, y) => labOfPick(px, w, h, { x: x, y: y });   // Lab-Farbe um einen Punkt (Bezugsfarbe fuer edgeStamp opts.ref)
  const API = {
    pickLab, sdf, grow, shiftEdge, smooth, feather, labOf, byColor, LUMA_PRESETS, byLuma, sharpMap, bySharp,
    edgeMap, edgeStamp, liveCost, snapToEdge, livewire, livewirePath,
    polyToMask, polygonMask: polyToMask, rectMask, ellipseMask, bezierToPoly, pathToMask, linearGradient, radialGradient,
    refineGraph, refineEdge, combine, invert, threshold, componentAt, largestComponent, removeSmall, fillHoles,
    _internal: { edtSq, blurF32, labelComponents, boxDown, resizeBilinear, fitGMM, maxflowSide, buildTrimap }
  };
  root.DotCutOps = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : this);
