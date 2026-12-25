'use strict';
/* i18n-done (Stufe 15 B4): Namen: Namen und Beschriftungen stehen als Daten (Schluessel) auf Deutsch, die Anzeige uebersetzt sie; englische Eintraege in lang/en-g4.js */
/* DOT LAB - Stufe 11 F, Baustein 1: Wellenlinien-Erzeuger "Rücken" und "Guilloche" (registriert in DotLineGen). Rein, ohne DOM, in Node testbar.

   Gleiche Ein- und Ausgabe wie alle Erzeuger (siehe linegen.js): run(id, input, { dens }, seed) -> [{ pts: [[x, y, druck], ...], w, closed }].
   Beide Erzeuger sind startwert-deterministisch (nur rng/noise mit dem Startwert, keine Zeit, kein Math.random).

   ruecken  ("Rücken", Gebirgsprofil): 40 bis 92 waagerechte Linien (nach Dichte). Jede Linie wird an jeder Stelle um die Helligkeit des Bildes
            nach oben ausgelenkt (hell = hoher Berg). Von unten (vorn) nach oben (hinten) gezeichnet: Stellen, die hinter einer weiter vorn liegenden
            Linie verschwinden, werden verworfen (Verdeckung, an den Kreuzungen auf die Spalte genau geschnitten). Die Linie wird dort dicker (Druck),
            wo der Berg hoch ist. Mit Freistell-Maske bleibt der Hintergrund flach, nur das Motiv wirft Berge.
   guilloche ("Guilloche", Banknotenmuster): 22 bis 42 Sinusbänder, die sich je Nachbar im Gegentakt verschlingen. Auslenkung und Strichdicke (Druck) kommen
            aus der Helligkeit: helle Stellen = weite, kräftige Schlingen, dunkle = enge, feine. Eine zweite, höhere Schwingung je Band erzeugt die
            Spitzenmuster-Kreuzungen.
   Ausgelesen wird immer das kleine Eingabebild (256 breit), die Erzeugung braucht deshalb nur wenige Millisekunden. */
(function (root) {
  const LG = root.DotLineGen || (typeof require !== 'undefined' ? require('./linegen.js') : null);
  if (!LG) return;
  const rng = LG._rng, noise2 = LG._noise2, blur = LG._blur, clamp = LG._clamp;
  const TAU = Math.PI * 2;
  const densOf = p => { const d = +(p && p.dens); return d === d ? clamp(d, 0, 1) : 0.5; };

  /* Eingabe gleichmaessig weich gezeichnet vorbereiten (Kopie, Original bleibt unberuehrt) */
  function prep(input, r) {
    const w = input && input.w | 0, h = input && input.h | 0;
    if (w < 8 || h < 8 || !input.lum || input.lum.length < w * h) return null;
    const f = Float32Array.from(input.lum.subarray ? input.lum.subarray(0, w * h) : input.lum.slice(0, w * h));
    blur(f, w, h, r, 2);
    let mk = null;
    if (input.mask && input.mask.length >= w * h) {
      let c = 0; for (let i = 0; i < w * h; i++) if (input.mask[i] >= 0.5) c++;
      const fr = c / (w * h); if (fr > 0.003 && fr < 0.997) { mk = Float32Array.from(input.mask.subarray ? input.mask.subarray(0, w * h) : input.mask.slice(0, w * h)); blur(mk, w, h, 2, 1); }
    }
    return { w, h, f, mk };
  }
  /* bilinear, u/v 0..1 */
  function at(G, arr, u, v) {
    const w = G.w, h = G.h, px = clamp(u * w - 0.5, 0, w - 1), py = clamp(v * h - 0.5, 0, h - 1), x0 = Math.floor(px), y0 = Math.floor(py), x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1), fx = px - x0, fy = py - y0;
    const a = arr[y0 * w + x0], b = arr[y0 * w + x1], c = arr[y1 * w + x0], d = arr[y1 * w + x1];
    return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fy;
  }
  /* Kontrast der Helligkeit strecken: der Erzeuger arbeitet am Tonumfang des Bildes (2 % .. 98 %), damit auch dunkle oder flaue Bilder Berge werfen */
  function range(f) {
    const s = Float32Array.from(f).sort(), lo = s[Math.floor(0.02 * (s.length - 1))], hi = s[Math.floor(0.985 * (s.length - 1))];
    return { lo, span: Math.max(0.08, hi - lo) };
  }

  /* ---------- Rücken ---------- */
  function ruecken(input, params, seed) {
    const G = prep(input, 2); if (!G) return [];
    const dens = densOf(params), rnd = rng(seed * 7919 + 4243), N = Math.round(40 + dens * 52), NX = 200;
    const R = range(G.f), top = 0.1, bot = 0.965, sp = (bot - top) / (N - 1);
    const amp = 0.205 * (0.92 + 0.16 * rnd()), shift = (rnd() - 0.5) * 0.5 * sp, ns = (seed | 0) + 11, fr = 1.8 + rnd() * 1.4;
    const U = new Float32Array(NX + 1).fill(2), out = [], ys = new Float32Array(NX + 1), ds = new Float32Array(NX + 1);
    for (let i = 0; i < N; i++) {
      const yb = clamp(bot - sp * i + (i === 0 ? 0 : shift), 0.02, 0.99);
      for (let j = 0; j <= NX; j++) {
        const x = j / NX;
        let l = clamp((at(G, G.f, x, yb) - R.lo) / R.span, 0, 1);
        l = l * l * (3 - 2 * l) * 0.55 + l * 0.45;                       // Tonwerte etwas steiler: flache Teile bleiben ruhig
        const m = G.mk ? 0.12 + 0.88 * at(G, G.mk, x, yb) : 1;
        const rip = (noise2(x * 22 * fr, i * 0.7, ns) - 0.5) * 0.012 * (0.4 + l);   // feines Zittern der Linie, je Startwert anders
        const d = amp * l * m;
        ds[j] = d; ys[j] = clamp(yb - d + rip, 0.004, 0.996);
      }
      let run = null;
      const flush = () => { if (run && run.length > 1) out.push({ pts: run, w: 1, closed: false }); run = null; };
      const pt = j => [j / NX, ys[j], clamp(0.5 + 2.2 * ds[j] / amp * 0.5, 0.35, 1)];
      for (let j = 0; j <= NX; j++) {
        const vis = ys[j] < U[j] - 1e-4;
        if (j > 0) {
          const pv = ys[j - 1] < U[j - 1] - 1e-4;
          if (vis !== pv) {   // Kreuzung zwischen den Spalten j-1 und j: auf den Schnittpunkt kuerzen
            const a = ys[j - 1] - U[j - 1], b = ys[j] - U[j], t = clamp(a / (a - b || 1e-9), 0, 1);
            const x = (j - 1 + t) / NX, y = ys[j - 1] + (ys[j] - ys[j - 1]) * t, q = [x, y, 0.5];
            if (vis) { flush(); run = [q]; } else if (run) { run.push(q); flush(); }
          }
        }
        if (vis) { if (!run) run = []; run.push(pt(j)); }
        else if (j === 0 || ys[j - 1] >= U[j - 1] - 1e-4) { /* verdeckt */ }
      }
      flush();
      for (let j = 0; j <= NX; j++) if (ys[j] < U[j]) U[j] = ys[j];
    }
    return out;
  }

  /* ---------- Guilloche ---------- */
  function guilloche(input, params, seed) {
    const G = prep(input, 3); if (!G) return [];
    const dens = densOf(params), rnd = rng(seed * 104729 + 31), N = Math.round(40 + dens * 30), NP = 360;
    const R = range(G.f), top = 0.045, bot = 0.955, sp = (bot - top) / (N - 1);
    const cyc = 4 + rnd() * 2, cyc2 = 2.6 + rnd() * 0.7, ph0 = rnd() * TAU, ph2 = rnd() * TAU, drift = 0.17 + rnd() * 0.12, ns = (seed | 0) + 5;
    const out = [];
    for (let i = 0; i < N; i++) {
      const yb = top + sp * i, pts = [];
      for (let j = 0; j < NP; j++) {
        const x = j / (NP - 1);
        let l = clamp((at(G, G.f, x, yb) - R.lo) / R.span, 0, 1);
        const m = G.mk ? 0.25 + 0.75 * at(G, G.mk, x, yb) : 1;
        l = l * m;
        const A = sp * (1.6 + 3.4 * l), th = TAU * cyc * x + ph0 + i * (0.42 + drift * 0.6);
        const y = yb + A * Math.sin(th) + A * 0.33 * Math.sin(TAU * cyc * cyc2 * x + ph2 + i * 1.9) + (noise2(x * 3, i * 0.31, ns) - 0.5) * sp * 0.12;
        pts.push([x, clamp(y, 0.003, 0.997), clamp(0.12 + 0.95 * l * l, 0.1, 1)]);
      }
      out.push({ pts, w: 1, closed: false });
    }
    return out;
  }

  LG.register('ruecken', { label: 'Rücken', fn: ruecken });
  LG.register('guilloche', { label: 'Guilloche', fn: guilloche });
  const API = { ruecken, guilloche };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotWellen = API;
})(typeof self !== 'undefined' ? self : this);
