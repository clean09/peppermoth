'use strict';
/* i18n-done (Stufe 15 B4): Regelnamen: Namen und Beschriftungen stehen als Daten (Schluessel) auf Deutsch, die Anzeige uebersetzt sie; englische Eintraege in lang/en-g4.js */
/* DOT LAB - Stufe 7 A: Wuchs-Motor (window.DotGrow). Rein, ohne DOM, in Node testbar.

   Linien wachsen schrittweise aus Keimen (Motivkante bzw. starke Kanten), statt aus Mustern zu entstehen.
     grow(input, rule, opts, seed) -> [{ pts: [[x, y, druck, alter], ...], w, gen, t0, t1, id, parent, copy }]
       input = wie bei DotLineGen.run (w, h, lum, edge|null, mask|null; Zeile 0 = oben)
       rule  = ein Regelsatz aus RULES (gleiche Schluessel fuer alle Wuchsarten)
       opts  = { dens: 0..1 (Zahl der Keime, Verzweigung), wild: 0..1 (Kruemmungsvarianz), sym: 'auto'|'none'|'axis'|3|4|6 }
       seed  = ganze Zahl; gleicher Startwert + gleiches Bild = identische Punktlisten (nur rng, kein Zeitlimit)
     Ausgabe wie DotLineGen: x, y normiert 0..1, druck 0..1 (Verjuengung), w = Breitenfaktor (Rangordnung).
     Zusatzfelder je Linie: gen = Ebene (0 = Stamm), t0/t1 = Wuchsrunde Anfang/Ende, id = Nummer der Ursprungslinie,
       parent = id der Elternlinie (-1 = Stamm), at = Punktindex am Eltern, copy = Nummer der Kopie (Symmetrie).
     Je Punkt ein 4. Wert = Wuchsrunde (Alter) fuer die Animation; strokes.js liest nur die ersten drei Werte.
     Das Ergebnisfeld hat .meta = { ax, cx, cy, sym, rounds, points, A }.
   Einheiten der Regelwerte: 1/1000 der kleineren Bildkante (wie die Strichbreiten in strokes.js). */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B4: Node-Tests */
  const LG = root.DotLineGen || (typeof require !== 'undefined' ? require('./linegen.js') : null);
  if (!LG) return;
  const rng = LG._rng, noise2 = LG._noise2, sample = LG._sample, blur = LG._blur, signedDistance = LG._signedDistance;

  const TAU = Math.PI * 2, DEG = Math.PI / 180;
  const MAXPOINTS = 12000, MAXROUNDS = 2600;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const wrapA = a => { a %= TAU; if (a > Math.PI) a -= TAU; else if (a < -Math.PI) a += TAU; return a; };
  const num = (v, d) => { v = +v; return v === v ? v : d; };

  /* ---------- Regelsaetze (gleiche Schluessel; Zahlen am Testbild abgestimmt) ----------
     step: Schrittlaenge, len: Stammlaenge, lenVar: Streuung (0..1), seeds: Keime bei dens 0.5 (im gewachsenen Teil)
     curv0/swing: Peitschenschwung (Amplitude rad/Schritt, Periode in Schritten), curvVar/curvDamp: gedaempfter Zufallsgang
     kinkProb/kinkAngle(Grad)/grid(Grad, 0 = aus): harter Knick und Winkelraster; spiral: Kruemmung waechst mit der Laenge
     branchProb/branchAng/pair/alternate/maxGen/lenDecay/widthDecay/genFall: Verzweigung und Rangordnung
     brStart/brEnd: Bereich am Stamm (0..1) mit Abzweigen; minBranchGap: Schritte zwischen Abzweigen; lenShape: Kinder in der Mitte laenger
     minGap: Freiraum; onHit: 'avoid' (ausweichen) | 'stop' | 'touch'; crowd: Punktzahl in 3x3 Zellen, ab der nicht mehr verzweigt wird
     end: 'kringel' | 'nadel' | 'stumpf'; curlN/curlP[gen]/curlC0/curlC1: Einrollung am Ende
     taper/tipP: Verjuengung ueber den Druck (Endwert tipP); edge: 'follow' | 'repel' | 'seed'; edgePull/followLen/hold/reach/edgeGen
     seedOut: Keimrichtung (0 Tangente .. 1 nach aussen); inside/inDepth: Wuchs im Motiv; sym; jitter: Handschrift
     Stufe 7 C, neue optionale Schluessel (fehlen = aus, ranke bleibt unveraendert):
     fork: Trieb endet an brStart..brEnd und teilt sich in zwei ungleiche Kinder (Ast); forkTip: Druck am Gabelende (Murray-Naehe);
     bottom: ohne Freistellen wachsen die Staemme vom unteren Rand (Feld aus), mit Freistellen von der Motivkante, unten bevorzugt;
     up: Zug nach oben (Phototropismus); minW: kleinste Breite; cand: Zahl der Kandidaten, der ausgewogenste (scoreFigure) wird genommen;
     beadEvery/beadGen/dropLen/bead: Filigran, alle beadEvery Schritte ein haengender Tropfen (dropLen Schritte) mit Perle (Ring, Radius bead);
     engine 'flow' (Stroemung, Schluessel dsep0/dsep1 bei dens 0/1, stepF, testF, len, minPts, margin) und
     engine 'circuit' (Schaltkreis, Schluessel pitch, bendMin/bendMax, jog, busP, stagger, sub, clear, hold, reach, inDepth, seeds, branchProb ...)
     laufen ueber eigene Raster-Erzeuger, ignorieren die Symmetrie und liefern gen/parent wie die anderen. */
  const RULES = {
    ranke: {
      label: 'Ranke', step: 5.5, len: 520, lenVar: 0.35, seeds: 6,
      curv0: 0.042, swing: 78, curvVar: 0.014, curvDamp: 0.09, kinkProb: 0, kinkAngle: 0, spiral: 0, grid: 0,
      branchProb: 0.1, branchAng: 34, pair: false, alternate: true, maxGen: 3, lenDecay: 0.48, widthDecay: 0.62, genFall: 0.8,
      brStart: 0.12, brEnd: 0.8, minBranchGap: 9, lenShape: false, thornCurve: null,
      minGap: 9, onHit: 'avoid', crowd: 16,
      end: 'kringel', curlN: 38, curlP: [1, 0.75, 0.5, 0.35], curlC0: 0.07, curlC1: 0.46,
      taper: 0.9, tipP: 0.28,
      edge: 'follow', edgePull: 0.08, followLen: 110, hold: 14, reach: 70, edgeGen: 0, seedOut: 0.62, inside: 'avoid', inDepth: 40,
      sym: 'axis', jitter: 2.2
    },
    dorn: {
      label: 'Dorn', step: 6.5, len: 720, lenVar: 0.3, seeds: 4,
      curv0: 0.05, swing: 105, curvVar: 0.004, curvDamp: 0.12, kinkProb: 0, kinkAngle: 0, spiral: 0, grid: 0,
      branchProb: 0.3, branchAng: 42, pair: true, alternate: false, maxGen: 1, lenDecay: 0.3, widthDecay: 0.88, genFall: 0.05,
      brStart: 0.12, brEnd: 0.85, minBranchGap: 7, lenShape: true, thornCurve: 0.022,
      minGap: 12, onHit: 'avoid', crowd: 14,
      end: 'nadel', curlN: 0, curlP: [0, 0, 0], curlC0: 0, curlC1: 0,
      taper: 0.9, tipP: 0,
      edge: 'follow', edgePull: 0.1, followLen: 160, hold: 18, reach: 80, edgeGen: 0, seedOut: 0.8, inside: 'avoid', inDepth: 30,
      sym: 'axis', jitter: 0.8, cand: 3
    },
    filigran: {
      label: 'Filigran', step: 5, len: 950, lenVar: 0.25, seeds: 7,
      curv0: 0.065, swing: 58, curvVar: 0.004, curvDamp: 0.14, kinkProb: 0, kinkAngle: 0, spiral: 0, grid: 0,
      branchProb: 0.08, branchAng: 40, pair: false, alternate: true, maxGen: 2, lenDecay: 0.5, widthDecay: 0.8, genFall: 0.6,
      brStart: 0.15, brEnd: 0.75, minBranchGap: 14, lenShape: false, thornCurve: null,
      minGap: 6, onHit: 'avoid', crowd: 18,
      end: 'kringel', curlN: 34, curlP: [1, 1, 0.7], curlC0: 0.08, curlC1: 0.5,
      taper: 0.35, tipP: 0.55,
      edge: 'follow', edgePull: 0.1, followLen: 200, hold: 16, reach: 70, edgeGen: 0, seedOut: 0.5, inside: 'avoid', inDepth: 36,
      beadEvery: 16, beadGen: 0, dropLen: 13, bead: 6.5, minW: 0.3,
      sym: 'axis', jitter: 0, cand: 3
    },
    ast: {
      label: 'Ast', step: 6, len: 640, lenVar: 0.2, seeds: 4,
      curv0: 0.012, swing: 90, curvVar: 0.035, curvDamp: 0.1, kinkProb: 0, kinkAngle: 0, spiral: 0, grid: 0,
      branchProb: 0, branchAng: 34, pair: true, alternate: false, maxGen: 4, lenDecay: 0.78, widthDecay: 0.72, genFall: 1,
      brStart: 0.25, brEnd: 0.6, minBranchGap: 0, lenShape: false, thornCurve: null,
      minGap: 7, onHit: 'avoid', crowd: 20,
      end: 'nadel', curlN: 0, curlP: [0, 0, 0], curlC0: 0, curlC1: 0,
      taper: 1.1, tipP: 0, forkTip: 0.8, fork: true, minW: 0.1,
      edge: 'seed', edgePull: 0, followLen: 100, hold: 20, reach: 70, edgeGen: 0, seedOut: 1, inside: 'avoid', inDepth: 30,
      bottom: true, up: 0.035,
      sym: 'none', jitter: 1.4, cand: 3
    },
    strom: {
      label: 'Strömung', engine: 'flow', dsep0: 26, dsep1: 17, stepF: 0.5, testF: 0.62, len: 1500, minPts: 6, margin: 14
    },
    schaltkreis: {
      label: 'Schaltkreis', engine: 'circuit', pitch: 8, len: 650, lenVar: 0.35, seeds: 24, free: 0.85, bendMin: 7, bendMax: 26, jog: 0.5,
      branchProb: 0.08, maxGen: 2, lenDecay: 0.5, widthDecay: 0.8, minBranchGap: 7, clear: 1, hold: 20, reach: 90, inDepth: 260,
      busP: [0.5, 0.25, 0.15, 0.1], stagger: 1.2, sub: 2
    }
  };

  /* Stufe 13 L5: Varianten "am Bild": Keime nach Kantenstaerke und Helligkeit (where 'bild'), keine feste Symmetrie, keine Bevorzugung der Mitte.
     Zwei Fotos ergeben verschiedene Figuren, weil Keime und Ausweichfeld aus dem Bild kommen. Die uebrigen Regelsaetze bleiben unveraendert. */
  RULES['filigran-bild'] = Object.assign({}, RULES.filigran, { label: 'Filigran am Bild', where: 'bild', sym: 'none', seeds: 9, len: 700 });
  RULES['dorn-bild'] = Object.assign({}, RULES.dorn, { label: 'Dorn am Bild', where: 'bild', sym: 'none', seeds: 7 });

  /* ---------- Feld aus Maske bzw. Helligkeit ---------- */
  function buildField(input) {
    const w = input.w, h = input.h, n = w * h;
    let bin = null, real = false, mx = 0, my = 0;
    const m = input.mask;
    if (m && m.length === n) {
      let c = 0, sx = 0, sy = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x] >= 0.5) { c++; sx += x; sy += y; }
      const f = c / n;
      if (f > 0.005 && f < 0.995) { real = true; bin = m; mx = (sx / c + 0.5) / h; my = (sy / c + 0.5) / h; }
    }
    if (!real) {   // kein Freistellen: grobe Hell/Dunkel-Aufteilung als Ersatz-Motiv
      const f = Float32Array.from(input.lum); blur(f, w, h, Math.max(2, Math.round(w * 0.025)), 2);
      const hist = new Uint32Array(128); let lo = 1e9, hi = -1e9;
      for (let i = 0; i < n; i++) { if (f[i] < lo) lo = f[i]; if (f[i] > hi) hi = f[i]; }
      const span = hi - lo || 1;
      for (let i = 0; i < n; i++) hist[Math.min(127, ((f[i] - lo) / span * 128) | 0)]++;
      let acc = 0, b = 0; while (b < 127 && acc + hist[b] < n / 2) acc += hist[b++];
      const thr = lo + span * (b + 0.5) / 128;
      bin = new Float32Array(n); for (let i = 0; i < n; i++) bin[i] = f[i] >= thr ? 1 : 0;
    }
    const sd = signedDistance(bin, w, h);
    const D = Float32Array.from(sd); blur(D, w, h, 2, 2);
    return { sd, D, real, mx, my };
  }

  /* ---------- Motor ---------- */
  function growTip(input, rule, opts, seed) {
    opts = opts || {};
    const w = input.w, h = input.h, A = w / h, M = Math.min(A, 1), U = M / 1000, ps = 1 / h;
    const R = rng((seed | 0) * 7919 + 17);
    const dens = clamp(num(opts.dens, 0.5), 0, 1), wild = clamp(num(opts.wild, 0.5), 0, 1);
    const wf = 0.4 + 1.2 * wild, densF = 0.5 + dens;

    let symv = opts.sym == null || opts.sym === 'auto' ? rule.sym : opts.sym;
    let symKind = 'none', symN = 1;
    if (symv === 'axis' || symv === 2) { symKind = 'axis'; symN = 2; }
    else if (+symv === 3 || +symv === 4 || +symv === 6) { symKind = 'rot'; symN = +symv; }

    const F = buildField(input);
    const Dm = F.D;
    const radial = symKind === 'rot' && !F.real;   // Drehsymmetrie ohne Freistellen: Keime auf einem Ring um die Mitte, Wuchs nach aussen
    const noField = (!!rule.bottom || radial) && !F.real;   // Ast ohne Freistellen: Feld abschalten, Staemme wachsen vom unteren Rand
    const Ds = noField ? () => -1 : (x, y) => sample(Dm, w, h, x / A, y) * ps;   // Abstand zur Motivkante in u (innen positiv)
    const gradD = (x, y) => {
      if (noField) return null;
      const e = 2.5 * ps, gx = Ds(x + e, y) - Ds(x - e, y), gy = Ds(x, y + e) - Ds(x, y - e), l = Math.hypot(gx, gy);
      return l < 1e-9 ? null : [gx / l, gy / l];   // zeigt nach innen
    };
    const ax = F.real ? F.mx : A / 2, cxm = F.real ? F.mx : A / 2, cym = F.real ? F.my : 0.5;
    const wedge = TAU / symN, phi0 = -Math.PI / 2;
    const inRegion = (x, y) => {
      if (symKind === 'axis') return x < ax;
      if (symKind === 'rot') { const r = Math.hypot(x - cxm, y - cym); if (r < 8 * U) return false; let p = Math.atan2(y - cym, x - cxm) - phi0; p = ((p % TAU) + TAU) % TAU; return p < wedge; }
      return true;
    };

    /* Kopien: Funktionen (x,y)->[x',y'] */
    const copies = [(x, y) => [x, y]];
    if (symKind === 'axis') copies.push((x, y) => [2 * ax - x, y]);
    else if (symKind === 'rot') for (let k = 1; k < symN; k++) { const c = Math.cos(wedge * k), s = Math.sin(wedge * k); copies.push((x, y) => { const dx = x - cxm, dy = y - cym; return [cxm + dx * c - dy * s, cym + dx * s + dy * c]; }); }

    /* ---- Gitter ---- */
    const gapMax = rule.minGap * U, cell = Math.max(gapMax, 0.004), gx = Math.ceil(A / cell) + 2, gy = Math.ceil(1 / cell) + 2;
    const cells = new Array(gx * gy);
    const PX = [], PY = [], PF = [], PI = [];
    const lines = [], famParent = [], famAt = [];
    let total = 0;
    function gridAdd(fam, idx, x, y) {
      for (let k = 0; k < copies.length; k++) {
        const q = k ? copies[k](x, y) : [x, y];
        if (q[0] < 0 || q[0] > A || q[1] < 0 || q[1] > 1) continue;
        const id = PX.length; PX.push(q[0]); PY.push(q[1]); PF.push(fam); PI.push(idx);
        const ci = ((q[1] / cell) | 0) * gx + ((q[0] / cell) | 0);
        (cells[ci] || (cells[ci] = [])).push(id);
      }
    }
    function crowded(x, y, lim) {
      const cx = (x / cell) | 0, cy = (y / cell) | 0; let c = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const a = cells[(cy + j) * gx + cx + i]; if (a) c += a.length; }
      return c > lim;
    }
    function hits(t, x, y, gap, curling) {
      const cx = (x / cell) | 0, cy = (y / cell) | 0, g2 = gap * gap, kOwn = t.kOwn;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const a = cells[(cy + j) * gx + cx + i]; if (!a) continue;
        for (let n = 0; n < a.length; n++) {
          const id = a[n], dx = PX[id] - x, dy = PY[id] - y;
          if (dx * dx + dy * dy >= g2) continue;
          const fam = PF[id];
          if (fam === t.li && (curling || t.idx - PI[id] <= kOwn)) continue;
          if (t.parent >= 0 && t.age < t.exN && (fam === t.parent || (famParent[fam] === t.parent && famAt[fam] === t.at))) continue;
          if (famParent[fam] === t.li && t.idx - famAt[fam] <= t.exN) continue;   // eigene junge Kinder
          return true;
        }
      }
      return false;
    }

    /* ---- Keime ---- */
    const sd = F.sd, E = input.edge && input.edge.length === w * h ? input.edge : null;
    let eMax = 0; if (E) for (let i = 0; i < E.length; i++) if (E[i] > eMax) eMax = E[i];
    const cand = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (Math.abs(sd[y * w + x]) > 0.6) continue;
      const px = (x + 0.5) * ps, py = (y + 0.5) * ps;
      const sm = (F.real ? 24 : 70) * U;
      if (px < sm || px > A - sm || py < sm || py > 1 - sm) continue;
      if (!inRegion(px, py)) continue;
      if (symKind === 'axis' && px > ax - 2 * rule.minGap * U) continue;
      cand.push(y * w + x);
    }
    const nReg = clamp(Math.round(rule.seeds * (0.35 + 1.3 * dens)), 2, 40);
    const seeds = [];
    if (radial) {
      for (let k = 0; k < nReg; k++) {
        const an = phi0 + wedge * (k + 0.5 + (R() - 0.5) * 0.6) / nReg, r = (0.07 + 0.08 * R()) * Math.min(1, A), px = cxm + Math.cos(an) * r, py = cym + Math.sin(an) * r;
        seeds.push([px, py, k, an]);
      }
    } else if (noField) {   // Staemme am unteren Rand, gleichmaessig verteilt mit Streuung
      const lo = 0.1 * A, hi = 0.9 * A, sl = (hi - lo) / nReg;
      for (let k = 0; k < nReg; k++) seeds.push([lo + sl * (k + 0.5 + (R() - 0.5) * 0.7), 1 - 4 * U, k]);
    }
    /* Stufe 13 L5: where 'bild' - Keime folgen Kanten und hellen Stellen des Bildes (Helligkeit geglaettet, 0..1) */
    const byImage = rule.where === 'bild' && !noField && !radial;
    let lumN = null;
    if (byImage) { lumN = Float32Array.from(input.lum); blur(lumN, w, h, Math.max(2, Math.round(w * 0.02)), 2); let lo = 1e9, hi = -1e9; for (let i = 0; i < lumN.length; i++) { if (lumN[i] < lo) lo = lumN[i]; if (lumN[i] > hi) hi = lumN[i]; } const sp = hi - lo || 1; for (let i = 0; i < lumN.length; i++) lumN[i] = (lumN[i] - lo) / sp; }
    const perim = cand.length * ps;
    let dmin = 0.5 * perim / nReg, tries = 0;
    while (!noField && seeds.length < nReg && cand.length && tries < 600) {
      tries++; if (tries % 100 === 0) dmin *= 0.8;
      const ci = cand[(R() * cand.length) | 0], px = ((ci % w) + 0.5) * ps, py = (((ci / w) | 0) + 0.5) * ps;
      let wgt = (E && eMax > 0 ? 0.35 + 0.65 * Math.min(1, E[ci] / (0.5 * eMax)) : 1) * (rule.bottom ? 0.25 + 0.75 * py : 1);
      let cw = F.real ? 1 : 0.15 + 0.85 * Math.max(0, 1 - Math.hypot((px - A / 2) / (0.55 * A), (py - 0.5) / 0.55));   // ohne Freistellen: Mitte bevorzugen
      if (byImage) { cw = 1; wgt = (E && eMax > 0 ? 0.08 + 0.92 * Math.min(1, E[ci] / (0.35 * eMax)) : 1) * (0.2 + 0.8 * lumN[ci]); }   // Stufe 13 L5: Keime nach Kantenstaerke und Helligkeit des Bildes, keine Bevorzugung der Mitte
      if (R() > wgt * cw) continue;
      let ok = true; for (const s of seeds) if (Math.hypot(s[0] - px, s[1] - py) < dmin) { ok = false; break; }
      if (ok) seeds.push([px, py]);
    }
    if (seeds.length < 2 && !noField) {   // Ersatz: Kantenpixel bzw. verteilte Punkte, nie leer
      for (let k = 0; k < nReg * 4 && seeds.length < nReg; k++) {
        const px = (0.1 + 0.8 * R()) * A, py = 0.1 + 0.8 * R();
        if (!inRegion(px, py)) continue;
        if (symKind === 'axis' && px > ax - 2 * rule.minGap * U) continue;
        seeds.push([px, py]);
      }
    }

    /* ---- Spitzen ---- */
    function newLine(gen, parent, at, x, y, round) {
      lines.push({ pts: [[x, y, 1, round]], gen, parent, at, t0: round, t1: round, w: 1, endKind: rule.end });
      famParent.push(parent); famAt.push(at);
      return lines.length - 1;
    }
    function makeTip(li, x, y, ang, gen, budget, step, side, parent, at, round) {
      const curlN = rule.end === 'kringel' && R() < ((rule.curlP && rule.curlP[gen]) || 0) ? Math.min(Math.round(rule.curlN * (gen ? 0.6 : 1)), Math.floor(budget * 0.5)) : 0;
      return {
        li, x, y, ang, curv: 0, gen, budget, budget0: budget, step, side, parent, at, s: 0, j: 0, age: 0, idx: 0,
        swingSign: gen === 0 ? (R() < 0.5 ? -1 : 1) : -side, phase: gen === 0 ? R() * TAU * 0.3 : 0,
        swingLen: rule.swing * (gen ? 0.7 : 0.85 + 0.3 * R()), curlN, curlSign: gen === 0 ? (R() < 0.5 ? -1 : 1) : side,
        sinceBranch: 0, avoidSign: R() < 0.5 ? -1 : 1, kOwn: Math.ceil(2 * rule.minGap / step) + 1, exN: Math.ceil(2.4 * rule.minGap / step) + 2,
        round0: round, drop: false, forkAt: rule.fork ? Math.round(budget * (rule.brStart + (rule.brEnd - rule.brStart) * R())) : 0, forkTry: 0
      };
    }
    let tips = [];
    seeds.forEach(sp => {
      const g = gradD(sp[0], sp[1]);
      const out = g ? Math.atan2(-g[1], -g[0]) : noField ? (sp.length > 3 ? sp[3] : -Math.PI / 2) : R() * TAU, sgn = R() < 0.5 ? -1 : 1;
      const ang = noField ? out + (R() - 0.5) * 0.5 : out + sgn * (Math.PI / 2) * (1 - rule.seedOut) + (R() - 0.5) * 0.5;
      const budget = Math.max(12, Math.round(rule.len * (1 - rule.lenVar + 2 * rule.lenVar * R()) / rule.step));
      const li = newLine(0, -1, -1, sp[0], sp[1], 0);
      gridAdd(li, 0, sp[0], sp[1]);
      tips.push(makeTip(li, sp[0], sp[1], ang, 0, budget, rule.step, sgn, -1, -1, 0));
    });

    let round = 0, spawned = [];
    const gapU = (gen) => rule.minGap * U * (1 - 0.15 * Math.min(gen, 3));
    const angMax = 50 * DEG;

    function spawnDrop(t, len) {   // haengender Tropfen: kurzer gerader Stiel nach unten, endet in einer Perle
      const li = newLine(t.gen + 1, t.li, t.idx, t.x, t.y, round);
      lines[li].bead = true;
      const c = makeTip(li, t.x, t.y, Math.PI / 2 + (R() - 0.5) * 0.12, t.gen + 1, len, t.step * 0.6, 1, t.li, t.idx, round);
      c.drop = true; spawned.push(c);
    }
    function spawn(t, side, frac, lenMul, angMul) {
      const bud = Math.round(t.budget0 * rule.lenDecay * lenMul * (0.8 + 0.4 * R()));
      if (bud < 6) return;
      const ba = Math.min(angMax, rule.branchAng * DEG * (0.8 + 0.4 * R()) * (angMul || 1));
      const li = newLine(t.gen + 1, t.li, t.idx, t.x, t.y, round);
      const c = makeTip(li, t.x, t.y, t.ang + side * ba, t.gen + 1, bud, t.step * 0.92, side, t.li, t.idx, round);
      c.curv = t.curv * 0.4; c.avoidSign = -side;
      spawned.push(c);
    }

    function advance(t) {
      const L = lines[t.li];
      if (t.budget <= 0 || total >= MAXPOINTS) return false;
      const curling = t.curlN > 0 && t.budget <= t.curlN, k = curling ? 1 - t.budget / t.curlN : 0;
      /* Kruemmung */
      if (t.drop) {
        t.curv = 0;
      } else if (curling) {
        const target = t.curlSign * (rule.curlC0 + (rule.curlC1 - rule.curlC0) * k);
        t.curv += (target - t.curv) * 0.45;
      } else if (rule.grid) {
        t.curv = 0;
      } else {
        let bias;
        if (t.gen > 0 && rule.thornCurve != null) bias = -t.side * rule.thornCurve;
        else bias = rule.curv0 * t.swingSign * Math.sin(TAU * t.j / t.swingLen + t.phase) + (rule.spiral ? Math.min(0.5, rule.spiral * t.j) * t.swingSign : 0);
        t.curv += (R() - 0.5) * 2 * rule.curvVar * wf - rule.curvDamp * (t.curv - bias);
      }
      if (rule.kinkProb && R() < rule.kinkProb) {
        t.ang += (R() < 0.5 ? -1 : 1) * rule.kinkAngle * DEG;
        if (rule.grid) { const g = rule.grid * DEG; t.ang = Math.round(t.ang / g) * g; }
        t.curv = 0;
      }
      let steer = 0;
      const d = Ds(t.x, t.y);
      /* Bild: Kante folgen / abstossen, Motiv meiden */
      if (!t.drop && d > -rule.reach * U) {
        const g = gradD(t.x, t.y);
        if (g) {
          const inAng = Math.atan2(g[1], g[0]);
          if (t.gen <= (rule.edgeGen | 0) && rule.edge !== 'seed') {
            const wg = Math.exp(-t.s / (rule.followLen * U));
            let desired;
            if (rule.edge === 'follow') {
              const tg = [-g[1], g[0]], sgn = Math.cos(t.ang) * tg[0] + Math.sin(t.ang) * tg[1] >= 0 ? 1 : -1, c = clamp((d + rule.hold * U) / (rule.reach * U), -1, 1);
              desired = Math.atan2(sgn * tg[1] - g[1] * c, sgn * tg[0] - g[0] * c);
            } else desired = inAng + Math.PI;
            steer += wrapA(desired - t.ang) * rule.edgePull * wg;
          }
          if (d > 0 && rule.inside === 'avoid') steer += wrapA(inAng + Math.PI - t.ang) * 0.25 * Math.min(1, d / (30 * U));
        }
      }
      /* Rand des Bildes meiden */
      const mg = 45 * U, bx = Math.min(t.x, A - t.x), by = rule.bottom ? t.y : Math.min(t.y, 1 - t.y), bm = Math.min(bx, by);
      if (rule.up && !t.drop) steer += wrapA(-Math.PI / 2 - t.ang) * rule.up;   // Wachstum nach oben (Phototropismus)
      if (!t.drop && bm < mg) steer += wrapA(Math.atan2(0.5 - t.y, A / 2 - t.x) - t.ang) * 0.4 * (1 - bm / mg);
      t.ang += t.curv + steer;
      const stepU = t.step * (curling ? 1 - 0.35 * k : 1) * U;
      let nx = t.x + Math.cos(t.ang) * stepU, ny = t.y + Math.sin(t.ang) * stepU;
      if (nx < 0 || nx > A || ny < 0 || ny > 1) return false;
      if (rule.inside === 'avoid' && Ds(nx, ny) > rule.inDepth * U) return false;
      /* Symmetrie: Achse bzw. Keilgrenze beendet */
      let snapEnd = false;
      if (symKind === 'axis' && nx >= ax - 0.5 * rule.minGap * U) { nx = ax; snapEnd = true; }
      else if (symKind === 'rot' && !inRegion(nx, ny)) return false;
      /* Freiraum */
      const gap = gapU(t.gen) * (rule.onHit === 'touch' ? 0.5 : 1);
      if (!snapEnd && gap > 0 && hits(t, nx, ny, gap, curling)) {
        if (rule.onHit === 'avoid') {
          let ok = false;
          for (let a = 1; a <= 3 && !ok; a++) for (let s = 0; s < 2 && !ok; s++) {
            const off = (s ? -1 : 1) * t.avoidSign * 0.3 * a, an = t.ang + off, qx = t.x + Math.cos(an) * stepU, qy = t.y + Math.sin(an) * stepU;
            if (qx < 0 || qx > A || qy < 0 || qy > 1) continue;
            if (symKind === 'rot' && !inRegion(qx, qy)) continue;
            if (symKind === 'axis' && qx >= ax - 0.5 * rule.minGap * U) continue;
            if (!hits(t, qx, qy, gap, curling)) { ok = true; t.ang = an; t.curv *= 0.3; nx = qx; ny = qy; }
          }
          if (!ok) return false;
        } else if (rule.onHit === 'touch') {
          t.x = nx; t.y = ny; L.pts.push([nx, ny, 1, round]); t.idx++; total++; L.t1 = round;
          return false;
        } else return false;
      }
      t.x = nx; t.y = ny; t.s += stepU; t.j++; t.age++; t.budget--; t.sinceBranch++;
      L.pts.push([nx, ny, 1, round]); t.idx++; total++; L.t1 = round;
      gridAdd(t.li, t.idx, nx, ny);
      if (snapEnd) return false;
      if (t.drop) return true;
      /* fester Takt: haengende Tropfen (Filigran) an nahezu waagrechten Abschnitten */
      if (rule.beadEvery && t.gen <= (rule.beadGen | 0) && t.j > 0 && t.j % rule.beadEvery === 0 && t.budget > 8 && Math.abs(Math.sin(t.ang)) < 0.62) {
        spawnDrop(t, Math.round(rule.dropLen * ((t.j / rule.beadEvery) % 2 ? 1 : 0.55) * (t.gen ? 0.7 : 1)));
      }
      /* Gabelung (Ast): der Trieb endet und teilt sich in zwei ungleiche Kinder */
      if (rule.fork) {
        if (t.gen < rule.maxGen && t.j >= t.forkAt && t.budget > 8) {
          if (!crowded(t.x, t.y, rule.crowd) || t.forkTry > 3) {
            const lead = R() < 0.5 ? 1 : -1;
            spawn(t, lead, 0, 1.08, 0.55 + 0.35 * R());
            spawn(t, -lead, 0, 0.8, 1.15 + 0.3 * R());
            lines[t.li].forked = true;
            return false;
          }
          t.forkTry++; t.forkAt += 3;
        }
        return true;
      }
      /* Verzweigung */
      const tt = 1 - t.budget / t.budget0;
      if (t.gen < rule.maxGen && t.sinceBranch >= rule.minBranchGap && tt >= rule.brStart && tt <= rule.brEnd && t.budget > 8) {
        const p = rule.branchProb * densF * Math.pow(rule.genFall, t.gen);
        if (R() < p && !crowded(t.x, t.y, rule.crowd)) {
          const shape = rule.lenShape ? 0.5 + 0.9 * Math.sin(Math.PI * tt) : 1;
          t.sinceBranch = 0;
          if (rule.pair) { spawn(t, 1, tt, shape); spawn(t, -1, tt, shape); }
          else { const side = rule.alternate ? (t.side = -t.side) : (R() < 0.5 ? -1 : 1); spawn(t, side, tt, shape); }
        }
      }
      return true;
    }

    while (tips.length && total < MAXPOINTS && round < MAXROUNDS) {
      round++; spawned = [];
      const nxt = [];
      for (let i = 0; i < tips.length; i++) { if (advance(tips[i])) nxt.push(tips[i]); }
      tips = nxt.concat(spawned);
    }

    /* ---- Druck (Verjuengung) und Breite (Rangordnung), Eltern vor Kindern ---- */
    const PR = [];
    lines.forEach((L, li) => {
      const n = L.pts.length, pr = new Array(n);
      for (let i = 0; i < n; i++) {
        const t = n > 1 ? i / (n - 1) : 0;
        const tipP = L.forked ? rule.forkTip : rule.tipP;
        let p = tipP + (1 - tipP) * Math.pow(1 - t, rule.taper);
        p *= 0.92 + 0.16 * noise2(i * 0.35, li * 3.7, (seed | 0) + 5);
        pr[i] = clamp(p, 0.03, 1);
      }
      if (rule.tipP <= 0 && n > 1 && !L.forked) pr[n - 1] = 0.02;
      PR.push(pr);
      if (L.parent >= 0) {
        const P = lines[L.parent];
        L.w = Math.max(rule.minW || 0.18, P.w * PR[L.parent][Math.min(L.at, PR[L.parent].length - 1)] * rule.widthDecay);
      }
      for (let i = 0; i < n; i++) L.pts[i][2] = pr[i];
    });

    /* ---- Ausgabe: Kopien, Zuschnitt, Handschrift ---- */
    const keep = [], remap = new Array(lines.length).fill(-1);
    lines.forEach((L, li) => {
      if (L.pts.length < 3) return;
      let len = 0; for (let i = 1; i < L.pts.length; i++) len += Math.hypot(L.pts[i][0] - L.pts[i - 1][0], L.pts[i][1] - L.pts[i - 1][1]);
      if (len < 12 * U) return;
      remap[li] = keep.length; keep.push(li);
    });
    const jit = (rule.jitter || 0) * U, lam = 90 * U, out = [];
    keep.forEach((li, id) => {
      const L = lines[li];
      for (let c = 0; c < copies.length; c++) {
        let seg = [];
        const flush = () => { if (seg.length >= 3) out.push({ pts: seg, w: L.w, gen: L.gen, t0: L.t0, t1: L.t1, id, parent: L.parent >= 0 ? remap[L.parent] : -1, at: L.at, copy: c }); seg = []; };
        for (let i = 0; i < L.pts.length; i++) {
          const p = L.pts[i], q = c ? copies[c](p[0], p[1]) : [p[0], p[1]];
          let x = q[0], y = q[1];
          if (x < -1e-9 || x > A + 1e-9 || y < -1e-9 || y > 1 + 1e-9) { flush(); continue; }
          if (jit) {
            x += (noise2(x / lam + 11.3, y / lam, (seed | 0) + 101) - 0.5) * 2 * jit;
            y += (noise2(x / lam, y / lam + 7.9, (seed | 0) + 202) - 0.5) * 2 * jit;
            x = clamp(x, 0, A); y = clamp(y, 0, 1);
          }
          seg.push([x / A, y, p[2], p[3]]);
        }
        flush();
        if (L.bead && L.pts.length >= 3) {   // Perle: kleiner Ring am Ende des Stiels
          const a = L.pts[L.pts.length - 2], b = L.pts[L.pts.length - 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, r = (rule.bead || 4) * U;
          const cx = b[0] + dx / l * r, cy = b[1] + dy / l * r, a0 = Math.atan2(-dy, -dx), ring = []; let okr = true;
          for (let k = 0; k <= 16; k++) {
            const an = a0 + k / 16 * TAU, q = c ? copies[c](cx + Math.cos(an) * r, cy + Math.sin(an) * r) : [cx + Math.cos(an) * r, cy + Math.sin(an) * r];
            if (q[0] < 0 || q[0] > A || q[1] < 0 || q[1] > 1) { okr = false; break; }
            ring.push([q[0] / A, q[1], 1, b[3]]);
          }
          if (okr) out.push({ pts: ring, w: Math.max(0.3, L.w), gen: L.gen + 1, t0: L.t1, t1: L.t1, id: keep.length + id, parent: id, at: L.pts.length - 1, copy: c, ring: true });
        }
      }
    });
    out.meta = { ax: ax / A, cx: cxm / A, cy: cym, sym: symKind === 'rot' ? symN : symKind, rounds: round, points: total, A };
    return out;
  }

  /* ---------- gemeinsame Helfer der Raster-Erzeuger (Stroemung, Schaltkreis) ---------- */
  function fieldFns(F, w, h, A) {
    const ps = 1 / h, Dm = F.D;
    const Ds = (x, y) => sample(Dm, w, h, x / A, y) * ps;
    const gradD = (x, y) => {
      const e = 2.5 * ps, gx = Ds(x + e, y) - Ds(x - e, y), gy = Ds(x, y + e) - Ds(x, y - e), l = Math.hypot(gx, gy);
      return l < 1e-9 ? null : [gx / l, gy / l];
    };
    return { Ds, gradD };
  }
  /* Keime nahe der Motivkante (Kantenstaerke bevorzugt), mit Mindestabstand */
  function edgeSeeds(F, input, R, nReg, A, U, margin) {
    const w = input.w, h = input.h, ps = 1 / h, sd = F.sd, E = input.edge && input.edge.length === w * h ? input.edge : null;
    let eMax = 0; if (E) for (let i = 0; i < E.length; i++) if (E[i] > eMax) eMax = E[i];
    const cand = [], sm = margin * U;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (Math.abs(sd[y * w + x]) > 0.6) continue;
      const px = (x + 0.5) * ps, py = (y + 0.5) * ps;
      if (px < sm || px > A - sm || py < sm || py > 1 - sm) continue;
      cand.push(y * w + x);
    }
    const seeds = [];
    let dmin = 0.5 * cand.length * ps / nReg, tries = 0;
    while (seeds.length < nReg && cand.length && tries < 600) {
      tries++; if (tries % 100 === 0) dmin *= 0.8;
      const ci = cand[(R() * cand.length) | 0], px = ((ci % w) + 0.5) * ps, py = (((ci / w) | 0) + 0.5) * ps;
      const wgt = E && eMax > 0 ? 0.35 + 0.65 * Math.min(1, E[ci] / (0.5 * eMax)) : 1;
      const cw = F.real ? 1 : 0.15 + 0.85 * Math.max(0, 1 - Math.hypot((px - A / 2) / (0.55 * A), (py - 0.5) / 0.55));
      if (R() > wgt * cw) continue;
      let ok = true; for (const s of seeds) if (Math.hypot(s[0] - px, s[1] - py) < dmin) { ok = false; break; }
      if (ok) seeds.push([px, py]);
    }
    for (let k = 0; k < nReg * 4 && seeds.length < Math.min(nReg, 2); k++) seeds.push([(0.15 + 0.7 * R()) * A, 0.15 + 0.7 * R()]);
    return seeds;
  }

  /* ---------- Stroemung: gleichmaessig verteilte Stromlinien (Jobard-Lefebvre) im Bildfluss ---------- */
  function growFlow(input, rule, opts, seed) {
    const w = input.w, h = input.h, n = w * h, A = w / h, M = Math.min(A, 1), U = M / 1000;
    const R = rng((seed | 0) * 7919 + 17);
    const dens = clamp(num(opts.dens, 0.5), 0, 1), wild = clamp(num(opts.wild, 0.5), 0, 1);
    /* Feld: Strukturtensor der geglaetteten Helligkeit; Richtung = Kantentangente (Gradient um 90 Grad gedreht), als doppelter Winkel */
    const f = Float32Array.from(input.lum); blur(f, w, h, Math.max(1, Math.round(w * 0.008)), 2);
    const Jxx = new Float32Array(n), Jxy = new Float32Array(n), Jyy = new Float32Array(n);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, gx = f[y * w + Math.min(w - 1, x + 1)] - f[y * w + Math.max(0, x - 1)], gy = f[Math.min(h - 1, y + 1) * w + x] - f[Math.max(0, y - 1) * w + x];
      Jxx[i] = gx * gx; Jxy[i] = gx * gy; Jyy[i] = gy * gy;
    }
    const tr = Math.max(2, Math.round(w * (0.03 + 0.025 * wild)));
    blur(Jxx, w, h, tr, 2); blur(Jxy, w, h, tr, 2); blur(Jyy, w, h, tr, 2);
    let mean = 0; for (let i = 0; i < n; i++) mean += Jxx[i] + Jyy[i];
    const tau = 0.7 * mean / n + 1e-9, swW = 0.12 + 0.55 * wild;
    const VX = new Float32Array(n), VY = new Float32Array(n);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, t = Jxx[i] + Jyy[i] + tau, c2 = Jxx[i] - Jyy[i], s2 = 2 * Jxy[i];
      const phi = TAU * noise2(x / w * A * 1.6 + 3.1, y / h * 1.6 + 9.7, (seed | 0) + 11);
      VX[i] = -c2 / t + swW * Math.cos(2 * phi) * tau / t; VY[i] = -s2 / t + swW * Math.sin(2 * phi) * tau / t;
    }
    blur(VX, w, h, 1, 1); blur(VY, w, h, 1, 1);
    let lo = 1e9, hi = -1e9; for (let i = 0; i < n; i++) { if (f[i] < lo) lo = f[i]; if (f[i] > hi) hi = f[i]; }
    const lspan = hi - lo || 1, cdf = new Float32Array(65);   // Helligkeit ueber die Summenverteilung spreizen (Dicke nutzt den ganzen Bereich)
    for (let i = 0; i < n; i++) cdf[1 + Math.min(63, ((f[i] - lo) / lspan * 64) | 0)]++;
    for (let k = 1; k <= 64; k++) cdf[k] += cdf[k - 1];
    const lnOf = v => { const t = clamp((v - lo) / lspan, 0, 1) * 64, k = Math.min(63, t | 0); return (cdf[k] + (cdf[k + 1] - cdf[k]) * (t - k)) / n; };
    const hasMask = input.mask && input.mask.length === n, F = hasMask ? buildField(input) : null, real = !!(F && F.real);
    const Ds = real ? fieldFns(F, w, h, A).Ds : null, margin = rule.margin * U;
    const valid = (x, y) => x >= 0 && x <= A && y >= 0 && y <= 1 && (!real || Ds(x, y) > -margin);
    const dir = (x, y, pdx, pdy, out) => {
      const th = 0.5 * Math.atan2(sample(VY, w, h, x / A, y), sample(VX, w, h, x / A, y));
      let dx = Math.cos(th), dy = Math.sin(th);
      if (dx * pdx + dy * pdy < 0) { dx = -dx; dy = -dy; }
      out[0] = dx; out[1] = dy;
    };
    const dsep = (rule.dsep0 + (rule.dsep1 - rule.dsep0) * dens) * U * (0.88 + 0.24 * R()), step = rule.stepF * dsep, dtest = rule.testF * dsep, dt2 = dtest * dtest;
    const maxSteps = Math.round(rule.len * U / step / 2), win = Math.ceil(dtest / step) + 1;
    /* Gitter */
    const cell = dsep, gx = Math.ceil(A / cell) + 2, gy = Math.ceil(1 / cell) + 2, cells = new Array(gx * gy);
    const PX = [], PY = [], PL = [], PO = [];
    let total = 0;
    const add = (x, y, li, o) => { const id = PX.length; PX.push(x); PY.push(y); PL.push(li); PO.push(o); const ci = ((y / cell) | 0) * gx + ((x / cell) | 0); (cells[ci] || (cells[ci] = [])).push(id); return ci; };
    const free = (x, y, li, o) => {
      const cx = (x / cell) | 0, cy = (y / cell) | 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const a = cells[(cy + j) * gx + cx + i]; if (!a) continue;
        for (let k = 0; k < a.length; k++) {
          const id = a[k], dx = PX[id] - x, dy = PY[id] - y;
          if (dx * dx + dy * dy >= dt2) continue;
          if (PL[id] === li) { const po = PO[id], arc = (po >= 0) === (o >= 0) || po === 0 || o === 0 ? Math.abs(po - o) : Math.abs(po) + Math.abs(o); if (arc <= win) continue; }
          return false;
        }
      }
      return true;
    };
    const lines = [], queue = [], d = [0, 0];
    function trace(sx, sy) {
      const li = lines.length;
      if (!valid(sx, sy) || !free(sx, sy, -1, 0)) return;
      const added = [add(sx, sy, li, 0)], fw = [], bw = [];
      dir(sx, sy, 1, 0, d); const d0x = d[0], d0y = d[1];
      for (let side = 1; side >= -1; side -= 2) {
        let x = sx, y = sy, pdx = side * d0x, pdy = side * d0y;
        const arr = side > 0 ? fw : bw;
        for (let k = 1; k <= maxSteps; k++) {
          dir(x, y, pdx, pdy, d); const dx = d[0], dy = d[1];
          dir(x + dx * step / 2, y + dy * step / 2, dx, dy, d);
          const nx = x + d[0] * step, ny = y + d[1] * step;
          if (!valid(nx, ny) || total + added.length >= MAXPOINTS || !free(nx, ny, li, side * k)) break;
          added.push(add(nx, ny, li, side * k)); arr.push([nx, ny]);
          x = nx; y = ny; pdx = d[0]; pdy = d[1];
        }
      }
      const pts = bw.reverse().concat([[sx, sy]], fw);
      if (pts.length < rule.minPts) {   // zu kurz: Punkte wieder aus dem Gitter nehmen
        for (let k = added.length - 1; k >= 0; k--) { cells[added[k]].pop(); PX.pop(); PY.pop(); PL.pop(); PO.pop(); }
        return;
      }
      total += pts.length; lines.push(pts);
      const every = Math.max(1, Math.round(dsep / step));
      for (let i = 0; i < pts.length; i += every) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1;
        for (let sg = -1; sg <= 1; sg += 2) { const qx = pts[i][0] - ty / l * dsep * sg, qy = pts[i][1] + tx / l * dsep * sg; if (valid(qx, qy)) queue.push(qx, qy); }
      }
    }
    let head = 0, guard = 0;
    for (let round = 0; round < 40 && total < MAXPOINTS; round++) {
      let found = false;
      for (let t = 0; t < 120 && !found; t++) {   // neuer Keim irgendwo im freien Gebiet
        const x = (0.03 + 0.94 * R()) * A, y = 0.03 + 0.94 * R(), before = lines.length;
        trace(x, y); if (lines.length > before) found = true;
      }
      if (!found) break;
      while (head < queue.length && total < MAXPOINTS && guard++ < 60000) { const x = queue[head], y = queue[head + 1]; head += 2; trace(x, y); }
    }
    /* Ausgabe: Druck nach Helligkeit (dunkel = dick), weiches Auslaufen an beiden Enden */
    const out = [];
    lines.forEach((pts, li) => {
      const m = pts.length, ramp = Math.max(3, m * 0.16), r0 = Math.floor(li * 1.3), q = [];
      for (let i = 0; i < m; i++) {
        const ln = lnOf(sample(f, w, h, pts[i][0] / A, pts[i][1]));
        const e = Math.min(1, Math.min(i, m - 1 - i) / ramp), p = (0.14 + 0.86 * Math.pow(1 - ln, 1.15)) * (0.04 + 0.96 * Math.sin(e * Math.PI / 2));
        q.push([pts[i][0] / A, pts[i][1], clamp(p, 0.04, 1), r0 + i]);
      }
      out.push({ pts: q, w: 1, gen: 0, t0: r0, t1: r0 + m - 1, id: li, parent: -1, at: -1, copy: 0 });
    });
    out.meta = { ax: 0.5, cx: 0.5, cy: 0.5, sym: 'none', rounds: lines.length, points: total, A };
    return out;
  }

  /* ---------- Schaltkreis: Bahnen auf einem Raster, nur 0/45/90 Grad ---------- */
  function growCircuit(input, rule, opts, seed) {
    const w = input.w, h = input.h, A = w / h, M = Math.min(A, 1), U = M / 1000, ps = 1 / h;
    const R = rng((seed | 0) * 7919 + 17);
    const dens = clamp(num(opts.dens, 0.5), 0, 1), wild = clamp(num(opts.wild, 0.5), 0, 1), densF = 0.5 + dens;
    const F = buildField(input), FF = fieldFns(F, w, h, A), Ds = FF.Ds, gradD = FF.gradD;
    const P = rule.pitch * U, nx = Math.floor(A / P), ny = Math.floor(1 / P), NW = nx + 1;
    const occ = new Int32Array(NW * (ny + 1)).fill(-1), occS = new Int32Array(NW * (ny + 1));
    const DX = [1, 1, 0, -1, -1, -1, 0, 1], DY = [0, 1, 1, 1, 0, -1, -1, -1], QA = Math.PI / 4;
    const nReg = clamp(Math.round(rule.seeds * (0.35 + 1.3 * dens)), 2, 30);
    const seeds = edgeSeeds(F, input, R, nReg, A, U, 24);
    const queue = [];
    let nid = 0, total = 0;
    const busOf = r => r < rule.busP[0] ? 1 : r < rule.busP[0] + rule.busP[1] ? 2 : r < rule.busP[0] + rule.busP[1] + rule.busP[2] ? 3 : 4;
    seeds.forEach(sp => {
      const g = gradD(sp[0], sp[1]), sgn = R() < 0.5 ? -1 : 1;
      const ang = g ? Math.atan2(sgn * g[0], -sgn * g[1]) : R() * TAU;   // Tangente
      const lanes = busOf(R());
      const free = rule.free ? R() < rule.free : false;   // Stufe 7 E2: freie Bahnen ignorieren die Kontur und laufen mit festem Kurs quer durchs Bild (nur wenn rule.free gesetzt, sonst unveraendert)
      const fAng = free ? (R() < 0.7 ? 2 * Math.floor(R() * 4) : 1 + 2 * Math.floor(R() * 4)) * QA : 0;
      queue.push({ i: clamp(Math.round(sp[0] / P), 1, nx - 1), j: clamp(Math.round(sp[1] / P), 1, ny - 1), d: free ? Math.round(fAng / QA) % 8 : ((Math.round(ang / QA) % 8) + 8) % 8, free, fAng, gen: 0, parent: -1, parentId: -1, sgn, lanes, round: 0,
        budget: Math.max(12, Math.round(rule.len * U / P * (1 - rule.lenVar + 2 * rule.lenVar * R()))) });
    });
    const traces = [];
    function nodeFree(i, j, tr, step) {
      if (i < 1 || j < 1 || i >= nx || j >= ny) return false;
      if (Ds(i * P, j * P) > rule.inDepth * U) return false;
      const rad = rule.clear + tr.rm;
      for (let dj = -rad; dj <= rad; dj++) for (let di = -rad; di <= rad; di++) {
        const a = i + di, b = j + dj; if (a < 0 || b < 0 || a > nx || b > ny) continue;
        const o = occ[b * NW + a]; if (o < 0) continue;
        if (o === tr.id) { if (step - occS[b * NW + a] > 3) return false; continue; }
        if (o === tr.parentId && step < tr.grace) continue;
        return false;
      }
      return true;
    }
    function mark(i, j, tr, step) {
      for (let dj = -tr.rm; dj <= tr.rm; dj++) for (let di = -tr.rm; di <= tr.rm; di++) {
        const a = i + di, b = j + dj; if (a < 0 || b < 0 || a > nx || b > ny) continue;
        occ[b * NW + a] = tr.id; occS[b * NW + a] = step;
      }
    }
    function desired(tr, i, j) {
      if (tr.gen > 0) return tr.dAng;
      if (tr.free) return tr.fAng;
      const x = i * P, y = j * P, g = gradD(x, y); if (!g) return null;
      const dd = Ds(x, y), c = clamp((dd + rule.hold * U) / (rule.reach * U), -1, 1), tg = [-g[1], g[0]];
      return Math.atan2(tr.sgn * tg[1] - g[1] * c, tr.sgn * tg[0] - g[0] * c);
    }
    function run(tr) {
      tr.id = nid++; tr.rm = Math.ceil((tr.lanes - 1) / 2); tr.grace = (tr.parentRm | 0) + rule.clear + 3;
      let i = tr.i, j = tr.j, d = tr.d, step = 0, run = 0, nextRun = rule.bendMin + Math.floor(R() * (rule.bendMax - rule.bendMin)), sinceBr = 0, round = tr.round;
      const path = [[i, j, round]];
      tr.dAng = d * QA;
      if (tr.gen === 0 && !nodeFree(i, j, tr, 0)) { tr.path = []; return; }
      mark(i, j, tr, 0);
      while (tr.budget > 0 && total < MAXPOINTS) {
        if (run >= nextRun && run >= (tr.lanes > 1 ? 4 : 2)) {   // Knick
          const des = desired(tr, i, j); let td = 0;
          if (des != null) {
            const err = t => Math.abs(wrapA(des - (d + t) * QA)) + (R() - 0.5) * wild * 0.7;
            const jog = R() < rule.jog * (0.4 + 1.2 * wild);
            const cands = jog ? [-1, 1] : [-1, 0, 1];
            let best = 1e9; for (const t of cands) { const e = err(t); if (e < best) { best = e; td = t; } }
            if (Math.abs(wrapA(des - d * QA)) > 1.9 && tr.gen === 0) { td = wrapA(des - d * QA) > 0 ? 1 : -1; }
          } else td = R() < 0.5 ? -1 : 1;
          d = (d + td + 8) % 8;
          run = 0;
          nextRun = td && Math.abs(wrapA((des == null ? d * QA : des) - d * QA)) > 0.5 ? 2 + Math.floor(R() * 4) : rule.bendMin + Math.floor(R() * (rule.bendMax - rule.bendMin));
        }
        let moved = false;
        const dsg = tr.gen === 0 ? desired(tr, i, j) : null, sg = dsg != null && wrapA(dsg - d * QA) < 0 ? -1 : 1, order = [0, sg, -sg];
        for (const t of order) {   // geradeaus; sonst um 45 Grad ausweichen
          const dd = (d + t + 8) % 8, ni = i + DX[dd], nj = j + DY[dd];
          if (nodeFree(ni, nj, tr, step + 1)) {
            if (t) { run = 0; nextRun = 3 + Math.floor(R() * 4); }
            d = dd; i = ni; j = nj; moved = true; break;
          }
        }
        if (!moved) break;
        step++; run++; sinceBr++; tr.budget--; total++; round++;
        mark(i, j, tr, step); path.push([i, j, round]);
        /* T-Abzweig 90 Grad */
        if (tr.lanes === 1 && tr.gen < rule.maxGen && sinceBr >= rule.minBranchGap && tr.budget > 8 && R() < rule.branchProb * densF) {
          const dl = (d + 2) % 8, dr = (d + 6) % 8, pl = Ds((i + DX[dl] * 5) * P, (j + DY[dl] * 5) * P), pr = Ds((i + DX[dr] * 5) * P, (j + DY[dr] * 5) * P);
          const left = R() < 0.75 ? pl < pr : R() < 0.5, nd = left ? dl : dr;
          sinceBr = 0;
          queue.push({ i, j, d: nd, gen: tr.gen + 1, parent: tr.id, parentId: tr.id, parentRm: tr.rm, sgn: 1, lanes: R() < 0.2 ? 2 : 1, round, dAng: nd * QA, parentOut: tr.outIdx,
            budget: Math.max(8, Math.round(tr.budget0 * rule.lenDecay * (0.7 + 0.6 * R()))) });
        }
      }
      tr.path = path;
    }
    let qh = 0;
    while (qh < queue.length && nid < 400) {
      const tr = queue[qh++]; tr.budget0 = tr.budget; tr.outIdx = -1;
      run(tr);
      tr.outIdx = traces.length; traces.push(tr);
      if (tr.path.length < 4) { traces.pop(); continue; }
    }
    /* Ausgabe: Ecken (kollineare Schritte zusammengefasst), Parallelbahnen per Versatz, wieder unterteilt */
    const out = [];
    const dirOf = (a, b) => { const dx = Math.sign(b[0] - a[0]), dy = Math.sign(b[1] - a[1]); return dx + 3 * dy; };
    traces.forEach(tr => {
      const p = tr.path, cor = [p[0]];
      for (let k = 1; k < p.length - 1; k++) if (dirOf(p[k - 1], p[k]) !== dirOf(p[k], p[k + 1])) cor.push(p[k]);
      cor.push(p[p.length - 1]);
      const seg = []; for (let k = 0; k + 1 < cor.length; k++) { const dx = cor[k + 1][0] - cor[k][0], dy = cor[k + 1][1] - cor[k][1], l = Math.hypot(dx, dy); seg.push([dx / l, dy / l]); }
      for (let m = 0; m < tr.lanes; m++) {
        const off = (m - (tr.lanes - 1) / 2) * P, poly = [];
        for (let k = 0; k < cor.length; k++) {
          const c = cor[k], x = c[0] * P, y = c[1] * P;
          let nxv, nyv;
          if (k === 0) { nxv = -seg[0][1]; nyv = seg[0][0]; }
          else if (k === cor.length - 1) { nxv = -seg[k - 1][1]; nyv = seg[k - 1][0]; }
          else { const a = [-seg[k - 1][1], seg[k - 1][0]], b = [-seg[k][1], seg[k][0]], q = 1 + a[0] * b[0] + a[1] * b[1]; nxv = (a[0] + b[0]) / q; nyv = (a[1] + b[1]) / q; }
          poly.push([x + nxv * off, y + nyv * off, c[2]]);
        }
        /* Enden gestaffelt kuerzen (Kabel) */
        let ls = tr.lanes > 1 ? (tr.lanes - 1 - m) * rule.stagger * P : 0, le = tr.lanes > 1 ? m * rule.stagger * P : 0;
        let pl = poly;
        { const lens = [0]; for (let k = 1; k < pl.length; k++) lens.push(lens[k - 1] + Math.hypot(pl[k][0] - pl[k - 1][0], pl[k][1] - pl[k - 1][1]));
          const tot = lens[lens.length - 1];
          if ((ls > 0 || le > 0) && tot - ls - le > 3 * P) {
            const at = s => { let k = 1; while (k < lens.length - 1 && lens[k] < s) k++; const f = (s - lens[k - 1]) / ((lens[k] - lens[k - 1]) || 1); return [pl[k - 1][0] + (pl[k][0] - pl[k - 1][0]) * f, pl[k - 1][1] + (pl[k][1] - pl[k - 1][1]) * f, pl[k - 1][2] + (pl[k][2] - pl[k - 1][2]) * f, k]; };
            const a = at(ls), b = at(tot - le), np = [[a[0], a[1], a[2]]];
            for (let k = a[3]; k < b[3]; k++) np.push(pl[k]);
            np.push([b[0], b[1], b[2]]); pl = np;
          } }
        const pts = [], last = pl.length - 1; let arc = 0;
        for (let k = 0; k <= last; k++) {
          if (k > 0) {
            const x0 = pl[k - 1][0], y0 = pl[k - 1][1], x1 = pl[k][0], y1 = pl[k][1], len = Math.hypot(x1 - x0, y1 - y0), nsub = Math.max(1, Math.ceil(len / (P * rule.sub)));
            for (let s = 1; s <= nsub; s++) { const f = s / nsub; pts.push([(x0 + (x1 - x0) * f) / A, y0 + (y1 - y0) * f, 1, tr.round + Math.round(arc + len * f / P)]); }
            arc += len / P;
          } else pts.push([pl[0][0] / A, pl[0][1], 1, tr.round]);
        }
        for (let k = 1; k < pts.length; k++) if (pts[k][3] < pts[k - 1][3]) pts[k][3] = pts[k - 1][3];
        out.push({ pts, w: Math.pow(rule.widthDecay, tr.gen), gen: tr.gen, t0: pts[0][3], t1: pts[pts.length - 1][3], id: out.length, parent: -1, parentOut: tr.parentOut, at: 0, copy: 0, lane: m });
      }
      tr.firstOut = out.length - tr.lanes;
    });
    const byTrace = new Map(); traces.forEach(tr => byTrace.set(tr.id, tr));
    out.forEach(l => { delete l.parentOut; });
    traces.forEach(tr => { if (tr.parent >= 0 && byTrace.has(tr.parent)) { for (let m = 0; m < tr.lanes; m++) out[tr.firstOut + m].parent = byTrace.get(tr.parent).firstOut; } });
    out.forEach(l => { if (l.parent >= 0 && out[l.parent].t0 > l.t0) l.t0 = out[l.parent].t0; });
    out.meta = { ax: 0.5, cx: 0.5, cy: 0.5, sym: 'none', rounds: 0, points: total, A };
    return out;
  }

  /* ---------- Kandidaten und Auswahl ---------- */
  function growBest(input, rule, opts, seed) {
    const n = rule.cand | 0;
    if (n < 2) return growTip(input, rule, opts, seed);
    let best = null, bs = -1;
    for (let k = 0; k < n; k++) {
      const r = growTip(input, rule, opts, k ? (seed | 0) * 31 + k * 977 : seed), sc = scoreFigure(r).score;
      if (sc > bs + 1e-9) { bs = sc; best = r; }
    }
    best.meta.cand = n; best.meta.score = bs;
    return best;
  }
  function grow(input, rule, opts, seed) {
    opts = opts || {};
    if (rule.engine === 'flow') return growFlow(input, rule, opts, seed);
    if (rule.engine === 'circuit') return growCircuit(input, rule, opts, seed);
    return growBest(input, rule, opts, seed);
  }

  /* ---------- Bewertung einer Figur (noch nicht in der Auswahl verwendet) ----------
     occ: Anteil belegter Zellen (24 x 24), lr: Laengenanteil links, balance: 1 = gleich viel links/rechts,
     gens: Zahl der Linien je Ebene, score 0..1 */
  function scoreFigure(lines) {
    const G = 24, occ = new Uint8Array(G * G), gens = []; let left = 0, right = 0, cnt = 0;
    (lines || []).forEach(l => {
      const g = l.gen | 0; gens[g] = (gens[g] || 0) + 1;
      const pts = l.pts || [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[i + 1] || pts[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(len * G * 2));
        for (let k = 0; k < n; k++) {
          const x = a[0] + (b[0] - a[0]) * k / n, y = a[1] + (b[1] - a[1]) * k / n;
          occ[clamp((y * G) | 0, 0, G - 1) * G + clamp((x * G) | 0, 0, G - 1)] = 1;
        }
        if (i < pts.length - 1) { if ((a[0] + b[0]) / 2 < 0.5) left += len; else right += len; }
      }
      cnt++;
    });
    for (let g = 0; g < gens.length; g++) if (!gens[g]) gens[g] = 0;
    let used = 0; for (let i = 0; i < occ.length; i++) used += occ[i];
    const o = used / occ.length, tot = left + right, balance = tot > 0 ? 1 - Math.abs(left - right) / tot : 0;
    const occScore = o < 0.25 ? o / 0.25 : o <= 0.5 ? 1 : Math.max(0, 1 - (o - 0.5) / 0.5);
    const rank = gens.length > 1 && gens[1] > gens[0] ? 1 : gens.length > 1 ? 0.6 : 0.4;
    return { occ: o, lr: tot > 0 ? left / tot : 0.5, balance, gens, lines: cnt, score: cnt ? occScore * (0.5 + 0.5 * balance) * rank : 0 };
  }

  /* ---------- Registrierung ---------- */
  Object.keys(RULES).forEach(id => {
    LG.register('wuchs-' + id, {
      label: globalThis.I18n.t('Wuchs: {name}', { name: globalThis.I18n.t(RULES[id].label) }),
      fn: (input, params, seed) => grow(input, RULES[id], { dens: params.dens, wild: params.wild != null ? params.wild : 0.5, sym: params.sym != null ? params.sym : 'auto' }, seed)
    });
  });

  const API = { grow, RULES, scoreFigure, MAXPOINTS, MAXROUNDS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotGrow = API;
})(typeof self !== 'undefined' ? self : this);
