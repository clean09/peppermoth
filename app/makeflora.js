'use strict';
/* i18n-done (Stufe 15 B4): Erzeuger- und Reglernamen: Namen und Beschriftungen stehen als Daten (Schluessel) auf Deutsch, die Anzeige uebersetzt sie; englische Eintraege in lang/en-g4.js */
/* DOT LAB - Stufe 9 B: Wuchs-Erzeuger "Strauss" (DotMakers.register('strauss', ...)). Rein, ohne DOM, in Node testbar.

   Ein Strauss waechst in Phasen: Stengel -> Blaetter -> Knospen -> Bluete (prog 0..1). Eigener Regelsatz, kein grow.js.
   Vorbild nur im Prinzip (Zeichen nach Richtung und Teil), nichts uebernommen.

   MODELL (fuer Block D: ASCII-Zeichen nach Richtung und Farbe je Teil)
   model = { W, H, Hb (Strausshoehe px), foot {x, y} (Mitte der Vase-Muendung), vase {...}, art, cross, mix,
             parts: [ ... ] (Zeichenreihenfolge, hinten nach vorn), nStem (Anzahl fuehrender Stengel-Teile, vor der Vase gezeichnet),
             sites: [ { x, y, open: bool, a0, a1 } ] (Bluetenorte: open = oeffnet sich, sonst bleibt es Knospe),
             counts: { stems, leaves, buds, flowers } (Endwerte) }
   Jeder Teil hat:
     part   'stem' | 'leaf' | 'bud' | 'flower' | 'center'   (flower = ein Bluetenblatt, center = Staubfaden, Staubbeutel, Bluetenmitte)
     shape  'line' (Linienzug pts) | 'blade' (Blatt/Blaetter: Fusspunkt x,y, Richtung dir, Laenge len, Breite wid, Kruemmung bend) | 'dot' (Kreis x,y,r)
     dir    Winkel in Bogenmass am Ende des Teils (0 = rechts, -PI/2 = oben, y zeigt nach unten); bei 'line' Richtung der Spitze,
            je Segment aus pts ablesbar (atan2 der Nachbarpunkte)
     a0, a1 Wachstumsfenster in prog: davor nicht da, danach voll gewachsen; age = a1 (wann fertig). Zwischen a0 und a1 waechst
            der Teil weich (Laenge/Groesse), Bluetenblaetter klappen dabei von der Knospe (dir0) auf (dir)
     tone   -1..1 Helligkeitsabweichung dieses Teils; ci Farbwahl (0..2) der Bluete; group = Nummer der Pflanzeneinheit
            (Stengel: Stengel-Nr., Blatt: Stengel-Nr., Knospe/Bluete: Bluetenort-Nr.)
     stem:  pts [x0,y0,x1,y1,...], cum [0..1 Bogenlaenge], w0, w1 (Breite px), parent (-1 = Hauptstengel), s (Ansatz am Elternstengel)
     blade: x, y, dir0 (Richtung geschlossen), len, wid, bend, pa, pb (Profil), layer (Bluetenblatt-Schicht), rib (Mittelrippe ja/nein)
     bud:   x, y, dir, len, wid; o0, o1 = Fenster, in dem sich die Knospe oeffnet (null: bleibt Knospe), tint
     dot:   x, y, r, kind 'anther' | 'disc'
   Farbe je Teil: Palette der Art (stem, leaf, bud, petals[0..2], anther, disc, fil), Hell/Dunkel nach env.dark. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B4: Node-Tests */
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const M = root.DotMakers || (typeof require !== 'undefined' ? require('./makers.js') : null);
  if (!M) return;
  const PI = Math.PI, TAU = PI * 2, clamp = M.clamp;
  const lerp = (a, b, m) => a * (1 - m) + b * m;
  const r1 = v => Math.round(v * 10) / 10, r3 = v => Math.round(v * 1000) / 1000;
  const smooth = v => { v = v < 0 ? 0 : v > 1 ? 1 : v; return v * v * (3 - 2 * v); };
  const grow = (prog, a0, a1) => smooth((prog - a0) / (a1 - a0 || 1e-6));
  const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d; };
  const lerpAng = (a, b, m) => a + angDiff(a, b) * m;

  /* ---------- Farben ---------- */
  function hexRgb(h) { h = h.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
  function rgbHex(c) { return '#' + c.map(v => ('0' + Math.round(clamp(v, 0, 255)).toString(16)).slice(-2)).join(''); }
  const mixHex = (a, b, m) => { const x = hexRgb(a), y = hexRgb(b); return rgbHex([lerp(x[0], y[0], m), lerp(x[1], y[1], m), lerp(x[2], y[2], m)]); };
  const HSL = {};
  function hsl(hex) {
    if (HSL[hex]) return HSL[hex];
    const c = hexRgb(hex), r = c[0] / 255, g = c[1] / 255, b = c[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    let h = 0, s = 0;
    if (d > 1e-6) { s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360; }
    return (HSL[hex] = [h, s, l]);
  }
  const cssHsl = (h, s, l, a) => 'hsla(' + Math.round(h) + ',' + Math.round(clamp(s, 0, 1) * 100) + '%,' + Math.round(clamp(l, 0, 1) * 1000) / 10 + '%,' + (a == null ? 1 : a) + ')';
  /* Farbe fuer Papier (tiefer, satter) oder Nacht (heller, leuchtender); tone = Abweichung je Teil */
  function adapt(hex, dark) {
    const c = hsl(hex);
    return dark ? [c[0], c[1] * 0.92, Math.min(0.92, c[2] * 0.86 + 0.15)] : [c[0], Math.min(1, c[1] * 1.04), c[2] * 0.94];
  }
  const fillCss = (hex, tone, dark, a) => { const c = adapt(hex, dark); return cssHsl(c[0], c[1], c[2] + tone * 0.075, a); };
  const edgeCss = (hex, tone, dark, a) => { const c = adapt(hex, dark); return cssHsl(c[0], Math.min(1, c[1] * 1.1 + 0.05), (c[2] + tone * 0.05) * (dark ? 0.7 : 0.58), a); };

  /* ---------- Arten: Zahlenwerte (alles Zahlen, damit Kreuzen mischen kann) ---------- */
  const ART = {
    lily: {
      label: 'Lilie',
      n: 5, hMin: 0.72, hMax: 1.0, curve: 0.10, sw: 9, spr: 1.5,
      leaves: 6, lenL: 0.17, widL: 0.15, lStart: 0.08, lEnd: 0.50, lAng: 0.80, lDroop: 0.32,
      basal: 0, basalLen: 0.4, basalWid: 0.05, basalBend: 0.3,
      branch: 2, brFrom: 0.72, brTo: 0.93, brLen: 0.20, brAng: 0.72, budShare: 0.40,
      R: 0.135, np: 3, layers: 2, pWid: 0.34, pa: 0.95, pb: 0.72, open: 1.22, curl: 0.62, facing: 0.8, tilt: 0.30,
      st: 6, stLen: 0.80, cr: 0, budLen: 0.78, budWid: 0.34,
      vH: 0.20, vM: 0.085, vB: 0.115, vBase: 0.08,
      pal: { stem: '#4d8c4f', leaf: '#5aa65a', leaf2: '#3f8250', bud: '#7fb36a', petals: ['#f19cc0', '#fde6ee', '#e66f9f'], anther: '#a6461c', disc: '#e8a640', fil: '#f3dfb0' }
    },
    tulip: {
      label: 'Tulpe',
      n: 7, hMin: 0.70, hMax: 1.0, curve: 0.16, sw: 10, spr: 1.1,
      leaves: 2, lenL: 0.32, widL: 0.19, lStart: 0.10, lEnd: 0.34, lAng: 0.32, lDroop: 0.22,
      basal: 5, basalLen: 0.50, basalWid: 0.075, basalBend: 0.24,
      branch: 0, brFrom: 0.7, brTo: 0.9, brLen: 0.1, brAng: 0.7, budShare: 0.22,
      R: 0.150, np: 3, layers: 2, pWid: 0.66, pa: 0.60, pb: 0.46, open: 0.44, curl: -0.26, facing: 0.22, tilt: 0.12,
      st: 3, stLen: 0.25, cr: 0, budLen: 0.92, budWid: 0.52,
      vH: 0.22, vM: 0.068, vB: 0.08, vBase: 0.068,
      pal: { stem: '#4f8f56', leaf: '#5aa263', leaf2: '#3f8b60', bud: '#8cb86e', petals: ['#e8472f', '#f48a3c', '#f7c94a'], anther: '#3a2a1f', disc: '#2f241c', fil: '#d8c9a0' }
    },
    meadow: {
      label: 'Wiese',
      n: 15, hMin: 0.52, hMax: 1.0, curve: 0.12, sw: 5.2, spr: 1.15,
      leaves: 3, lenL: 0.11, widL: 0.13, lStart: 0.12, lEnd: 0.50, lAng: 0.6, lDroop: 0.25,
      basal: 11, basalLen: 0.46, basalWid: 0.032, basalBend: 0.40,
      branch: 0, brFrom: 0.7, brTo: 0.9, brLen: 0.1, brAng: 0.7, budShare: 0.20,
      R: 0.070, np: 8, layers: 1, pWid: 0.30, pa: 0.72, pb: 0.5, open: 1.45, curl: 0.10, facing: 0.5, tilt: 1.0,
      st: 0, stLen: 0.5, cr: 0.30, budLen: 0.9, budWid: 0.55,
      vH: 0.18, vM: 0.095, vB: 0.125, vBase: 0.095,
      pal: { stem: '#5b9a4a', leaf: '#6aab52', leaf2: '#4f9248', bud: '#8dbf6a', petals: ['#ffffff', '#f6d046', '#b99cec'], anther: '#d89a1c', disc: '#eaa71e', fil: '#f3e3a0' }
    },
    cherry: {
      label: 'Kirschzweig',
      n: 4, hMin: 0.80, hMax: 1.04, curve: 0.07, sw: 9, spr: 1.3,
      leaves: 3, lenL: 0.075, widL: 0.40, lStart: 0.30, lEnd: 0.80, lAng: 0.8, lDroop: 0.10,
      basal: 0, basalLen: 0.4, basalWid: 0.05, basalBend: 0.3,
      branch: 6, brFrom: 0.26, brTo: 0.96, brLen: 0.25, brAng: 0.95, budShare: 0.30,
      R: 0.058, np: 5, layers: 1, pWid: 0.86, pa: 0.5, pb: 0.5, open: 1.45, curl: 0.08, facing: 0.6, tilt: 0.85,
      st: 9, stLen: 0.62, cr: 0.05, budLen: 0.9, budWid: 0.62,
      vH: 0.27, vM: 0.055, vB: 0.07, vBase: 0.055,
      pal: { stem: '#6f4d3b', leaf: '#8aa05c', leaf2: '#a77b4e', bud: '#c88a8c', petals: ['#f9cddb', '#fde9ef', '#f2a6c0'], anther: '#d6537c', disc: '#e68aa6', fil: '#f6d8e0' }
    }
  };
  const ART_IDS = Object.keys(ART);
  /* Farbwahl ueberschreibt nur Bluetenfarben (Stengel und Blaetter bleiben passend zur Art) */
  const BLOOM = {
    rose: { petals: ['#ee6b93', '#f6a9c0', '#fde3ea'], anther: '#b5532a', disc: '#f0c04a' },
    sun: { petals: ['#f6b21c', '#f48a1e', '#ffd966'], anther: '#7a3d10', disc: '#8a4b12' },
    dusk: { petals: ['#8d68d4', '#c0a2f2', '#5f86d8'], anther: '#e8c64c', disc: '#f1d46a' }
  };
  function mixArt(a, b, m) {
    const o = {};
    Object.keys(a).forEach(k => {
      if (k === 'label') o[k] = a[k];
      else if (k === 'pal') {
        const pa = a.pal, pb = b.pal, q = {};
        Object.keys(pa).forEach(c => { q[c] = Array.isArray(pa[c]) ? pa[c].map((h, i) => mixHex(h, pb[c][i], m)) : mixHex(pa[c], pb[c], m); });
        o.pal = q;
      } else o[k] = a[k] * (1 - m) + b[k] * m;
    });
    return o;
  }

  /* ---------- Hilfen: Stengel ---------- */
  /* Stengel/Zweig als Linienzug: Start (x,y), Anfangsrichtung a, Zielrichtung aT (dreht allmaehlich), Laenge L */
  function growStem(x, y, a, aT, L, rate, bw) {
    const N = 14, st = L / N, pts = [r1(x), r1(y)], len = [0];
    let acc = 0;
    for (let i = 0; i < N; i++) {
      a += angDiff(a, aT) * rate + bw;
      x += Math.cos(a) * st; y += Math.sin(a) * st; acc += st;
      pts.push(r1(x), r1(y)); len.push(acc);
    }
    return { pts, cum: len.map(v => r3(v / acc)), dir: r3(a), len: acc };
  }
  function stemAt(sm, s) {
    const c = sm.cum, n = c.length;
    let i = 1; while (i < n - 1 && c[i] < s) i++;
    const f = clamp((s - c[i - 1]) / ((c[i] - c[i - 1]) || 1), 0, 1), p = sm.pts;
    return { x: lerp(p[(i - 1) * 2], p[i * 2], f), y: lerp(p[(i - 1) * 2 + 1], p[i * 2 + 1], f), ang: Math.atan2(p[i * 2 + 1] - p[(i - 1) * 2 + 1], p[i * 2] - p[(i - 1) * 2]) };
  }

  /* ---------- Bauen ---------- */
  const PH = { stem: [0, 0.36], leaf: [0.20, 0.62], bud: [0.46, 0.74], flower: [0.62, 1] };

  /* ov (Stufe 9 E, Saeen): { x, y (Fusspunkt = Mitte der Vasenmuendung, px), kmax (groesster Massstab), salt } - ohne ov unveraendert wie vor Block E.
     Der Massstab k schrumpft, bis Strauss und Vase ins Bild passen (Hoehe oberhalb/unterhalb des Fusspunkts). */
  function buildOne(p, seed, W, H, ov) {
    const R = M.rng((seed + (ov && ov.salt ? ov.salt * 977 : 0)) * 104729 + 7);
    const A = ART[p.art] || ART.lily, B = p.cross !== 'none' && ART[p.cross] ? ART[p.cross] : null, mx = B ? p.mix : 0;
    const g = B ? mixArt(A, B, mx) : A, pal = Object.assign({}, g.pal);
    if (p.pal !== 'art' && BLOOM[p.pal]) { pal.petals = BLOOM[p.pal].petals.slice(); pal.anther = BLOOM[p.pal].anther; pal.disc = BLOOM[p.pal].disc; }
    const Hb0 = Math.min(H * 0.62, W * 0.95);
    const k = ov ? clamp(Math.min(ov.kmax, (ov.y - 0.03 * H) / (Hb0 * 1.12), (0.985 * H - ov.y) / (g.vH * Hb0)), 0.25, 1) : 1, u = M.unit(W, H) * k;
    const Hb = Hb0 * k, vh = g.vH * Hb, total = vh + Hb * 1.1;
    const bottom = ov ? ov.y + vh : Math.min(H * 0.96, (H + total) / 2), mouthY = bottom - vh, cx = ov ? ov.x : W / 2;
    const vase = { x: r1(cx), top: r1(mouthY), bottom: r1(bottom), hm: r1(g.vM * Hb), hb: r1(g.vB * Hb), hbase: r1(g.vBase * Hb) };
    const parts = [], sites = [], stems = [];
    const add = o => { o.id = parts.length; parts.push(o); return o; };

    /* Hauptstengel: Faecher mit Kuppel (Mitte hoeher), abwechselnd etwas kuerzer */
    const nS = Math.max(2, Math.round(g.n * (0.55 + 0.9 * p.full)));
    const maxAng = (0.10 + 0.55 * p.spread) * g.spr;
    for (let i = 0; i < nS; i++) {
      const q = (i + 0.5) / nS * 2 - 1 + (R() - 0.5) * (1.2 / nS), psi = q * maxAng;
      const hf = g.hMax - (g.hMax - g.hMin) * Math.pow(Math.abs(q), 1.4) * 0.9 - R() * 0.10 - (i % 2 ? 0.07 : 0);
      const x0 = cx + q * vase.hm * 0.55, y0 = mouthY + vh * 0.10;
      const sm = growStem(x0, y0, -PI / 2 + psi, -PI / 2 + psi * 0.35, hf * Hb / 0.9, g.curve, (R() - 0.5) * 0.05);
      const a0 = 0.02 + R() * 0.10, a1 = a0 + 0.22 + R() * 0.04;
      const st = add({ part: 'stem', shape: 'line', group: i, parent: -1, s: 0, pts: sm.pts, cum: sm.cum, w0: r1(g.sw * (0.9 + R() * 0.25)), w1: 0, dir: sm.dir, a0: r3(a0), a1: r3(a1), age: r3(a1), tone: r3((R() - 0.5) * 1.2) });
      st.w1 = r1(st.w0 * 0.55); st.sm = sm; stems.push(st);
    }
    /* Seitenzweige (Lilie: Bluetenstiele, Kirsche: Zweige) und Bluetenorte */
    const nBr = Math.round(g.branch * (0.6 + 0.8 * p.full));
    const siteList = [];
    stems.forEach((st, si) => {
      const sm = st.sm, tip = stemAt(sm, 1);
      siteList.push({ x: tip.x, y: tip.y, dir: sm.dir, top: true, a1: st.a1, stem: si });
      let side = R() < 0.5 ? 1 : -1;
      for (let k = 0; k < nBr; k++) {
        const s = g.brFrom + (g.brTo - g.brFrom) * (k + 0.3 + 0.4 * R()) / nBr, at = stemAt(sm, s); side = -side;
        const ang = at.ang + side * g.brAng * (0.8 + 0.4 * R()), L = g.brLen * Hb * (1.15 - 0.5 * s) * (0.8 + 0.4 * R());
        const bs = growStem(at.x, at.y, ang, -PI / 2 + side * 0.55, L, 0.09, (R() - 0.5) * 0.04);
        const a0 = Math.min(0.30, st.a0 + (st.a1 - st.a0) * s * 0.9 + 0.02), a1 = Math.min(0.40, a0 + 0.12 + R() * 0.04);
        const b = add({ part: 'stem', shape: 'line', group: si, parent: st.id, s: r3(s), pts: bs.pts, cum: bs.cum, w0: r1(st.w0 * 0.62), w1: r1(st.w0 * 0.34), dir: bs.dir, a0: r3(a0), a1: r3(a1), age: r3(a1), tone: r3((R() - 0.5) * 1.2) });
        const e = stemAt(bs, 1); siteList.push({ x: e.x, y: e.y, dir: bs.dir, top: false, a1: b.a1, stem: si });
      }
    });

    /* Blaetter entlang der Stengel (wechselnd) */
    const nL = Math.round(g.leaves * (0.7 + 0.6 * p.full));
    stems.forEach((st, si) => {
      let side = R() < 0.5 ? 1 : -1;
      for (let k = 0; k < nL; k++) {
        const s = g.lStart + (g.lEnd - g.lStart) * (k + 0.2 + 0.6 * R()) / Math.max(1, nL), at = stemAt(st.sm, s); side = -side;
        const dir = at.ang + side * g.lAng * (0.8 + 0.4 * R()), len = g.lenL * Hb * (1 - 0.45 * s) * (0.8 + 0.4 * R());
        const reach = st.a0 + (st.a1 - st.a0) * s, a0 = Math.max(PH.leaf[0] + R() * 0.26, reach + 0.03), a1 = Math.min(PH.leaf[1] + 0.02, a0 + 0.12 + R() * 0.05);
        add({ part: 'leaf', shape: 'blade', group: si, x: r1(at.x), y: r1(at.y), dir: r3(dir), dir0: r3(dir), len: r1(len), wid: r1(len * g.widL * (0.9 + 0.2 * R())), bend: r3(g.lDroop * (Math.cos(dir) >= 0 ? 1 : -1) * (0.7 + 0.6 * R())), pa: 0.9, pb: 0.6, rib: true, layer: 0, a0: r3(a0), a1: r3(Math.max(a1, a0 + 0.05)), age: r3(Math.max(a1, a0 + 0.05)), tone: r3((R() - 0.5) * 1.6), ci: R() < 0.5 ? 0 : 1 });
      }
    });
    /* Grundblaetter / Graeser direkt aus der Vase */
    const nB = Math.round(g.basal * (0.6 + 0.8 * p.full));
    for (let k = 0; k < nB; k++) {
      const psi = (R() - 0.5) * (0.5 + p.spread * 1.3), dir = -PI / 2 + psi, len = g.basalLen * Hb * (0.55 + 0.5 * R());
      const a0 = 0.10 + R() * 0.30, a1 = Math.min(0.62, a0 + 0.22);
      add({ part: 'leaf', shape: 'blade', group: -1, x: r1(cx + (R() - 0.5) * vase.hm * 1.3), y: r1(mouthY + vh * 0.06), dir: r3(dir), dir0: r3(dir), len: r1(len), wid: r1(len * g.basalWid * 2 * (0.9 + 0.2 * R())), bend: r3(g.basalBend * (psi >= 0 ? 1 : -1) * (0.6 + 0.8 * R())), pa: 0.8, pb: 0.35, rib: true, layer: 0, a0: r3(a0), a1: r3(a1), age: r3(a1), tone: r3((R() - 0.5) * 1.6), ci: R() < 0.5 ? 0 : 1 });
    }

    /* Bluetenorte: Knospe oder Bluete */
    let nOpen = 0, nBud = 0;
    const flowers = [];
    siteList.forEach((s, fi) => { s.stay = R() < g.budShare * (s.top ? 1.5 : 0.8); });
    { let over = siteList.filter(s => s.stay).length - Math.floor(siteList.length * 0.5); for (let i = siteList.length - 1; i >= 0 && over > 0; i--) if (siteList[i].stay && !siteList[i].top) { siteList[i].stay = false; over--; } for (let i = 0; i < siteList.length && over > 0; i++) if (siteList[i].stay) { siteList[i].stay = false; over--; } }
    if (!siteList.some(s => !s.stay)) siteList[0].stay = false;
    if (!siteList.some(s => s.stay)) siteList[siteList.length - 1].stay = true;
    siteList.forEach((s, fi) => {
      const open = !s.stay, Rf = g.R * Hb * (0.85 + 0.3 * R()) * (s.top ? 1 : 0.88);
      const b0 = Math.min(0.58, Math.max(s.a1 + 0.01, PH.bud[0] + 0.12 * R())), b1 = b0 + 0.14;
      const f0 = open ? Math.max(b1 + 0.01, PH.flower[0] + 0.12 * R()) : null, f1 = open ? Math.min(1, f0 + 0.22) : null;
      const ci = Math.floor(R() * 3), tone = (R() - 0.5) * 0.9;
      const side = Math.abs(s.x - cx) < 4 ? (R() < 0.5 ? -1 : 1) : Math.sign(s.x - cx);
      const th = s.dir + side * g.facing * (0.5 + R() * 0.5), tau = g.tilt * (0.6 + 0.8 * R());
      const ax = Math.cos(th) * Math.cos(tau), ay = Math.sin(th) * Math.cos(tau), az = Math.sin(tau);
      const site = { x: r1(s.x), y: r1(s.y), open, a0: open ? r3(f0) : r3(b0), a1: open ? r3(f1) : r3(b1), fz: R() };
      sites.push(site); flowers.push(site);
      const bl = Rf * g.budLen;
      add({ part: 'bud', shape: 'blade', group: fi, x: r1(s.x), y: r1(s.y), dir: r3(th), dir0: r3(th), len: r1(bl), wid: r1(bl * g.budWid), bend: r3(0.08 * side), pa: 0.75, pb: 0.9, rib: false, layer: 0, o0: open ? r3(f0) : null, o1: open ? r3(f1) : null, tint: open ? 0.38 : 0.72, ci, a0: r3(b0), a1: r3(b1), age: r3(b1), tone: r3(tone), fk: fi, sub: 0.0 });
      if (!open) { nBud++; return; }
      nOpen++;
      /* 3D-Achse -> Basis fuer die Blattrichtungen */
      let e1x = -ay, e1y = ax, e1z = 0; const e1l = Math.hypot(e1x, e1y);
      if (e1l < 0.05) { e1x = 1; e1y = 0; } else { e1x /= e1l; e1y /= e1l; }
      const e2x = ay * e1z - az * e1y, e2y = az * e1x - ax * e1z, e2z = ax * e1y - ay * e1x;
      const dirOf = (al, ph) => {
        const c = Math.cos(al), sn = Math.sin(al), cp = Math.cos(ph), sp = Math.sin(ph);
        return [ax * c + (e1x * cp + e2x * sp) * sn, ay * c + (e1y * cp + e2y * sp) * sn, az * c + (e1z * cp + e2z * sp) * sn];
      };
      for (let l = 0; l < g.layers; l++) {
        const sl = 1 - 0.15 * l, off = l * PI / g.np + (R() - 0.5) * 0.2;
        for (let j = 0; j < Math.round(g.np); j++) {
          const ph = TAU * j / Math.round(g.np) + off + (R() - 0.5) * 0.18, al = g.open * (0.8 + 0.2 * R()) * (1 - 0.2 * l), d = dirOf(al, ph);
          const proj = Math.hypot(d[0], d[1]), dir = Math.atan2(d[1], d[0]), Lp = Rf * sl * (0.88 + 0.24 * R()) * (0.4 + 0.6 * Math.max(0.35, proj));
          const nx = -Math.sin(dir), ny = Math.cos(dir), sign = (nx * -Math.cos(th) + ny * -Math.sin(th)) >= 0 ? 1 : -1;
          const pa0 = f0 + l * 0.03 + R() * 0.03;
          add({ part: 'flower', shape: 'blade', group: fi, x: r1(s.x), y: r1(s.y), dir: r3(dir), dir0: r3(th), len: r1(Lp), wid: r1(Lp * g.pWid), bend: r3(g.curl * sign * (0.8 + 0.4 * R())), pa: r3(g.pa), pb: r3(g.pb), rib: g.pb > 0.6, layer: l, ci, a0: r3(pa0), a1: r3(Math.min(1, pa0 + 0.17)), age: r3(Math.min(1, pa0 + 0.17)), tone: r3(tone + (R() - 0.5) * 0.35), fk: fi, sub: clamp(0.5 + 0.35 * d[2] + 0.22 * l, 0.02, 0.95) });
        }
      }
      for (let k = 0; k < Math.round(g.st); k++) {
        const ph = TAU * (k / Math.round(g.st)) + R(), al = 0.12 + R() * 0.38, d = dirOf(al, ph), Ls = Rf * g.stLen * (0.8 + 0.3 * R());
        const ex = s.x + d[0] * Ls, ey = s.y + d[1] * Ls, mxp = s.x + d[0] * Ls * 0.5 + (R() - 0.5) * Ls * 0.15, myp = s.y + d[1] * Ls * 0.5 + (R() - 0.5) * Ls * 0.15;
        const sa0 = f0 + 0.07 + R() * 0.04, sa1 = Math.min(1, sa0 + 0.16);
        add({ part: 'center', shape: 'line', kind: 'fil', group: fi, pts: [r1(s.x), r1(s.y), r1(mxp), r1(myp), r1(ex), r1(ey)], cum: [0, 0.5, 1], w0: 1.5, w1: 1.1, dir: r3(Math.atan2(d[1], d[0])), a0: r3(sa0), a1: r3(sa1), age: r3(sa1), tone: 0, fk: fi, sub: 1.2 });
        add({ part: 'center', shape: 'dot', kind: 'anther', group: fi, x: r1(ex), y: r1(ey), r: r1(Math.max(1.6, Rf * 0.05)), dir: 0, a0: r3(sa0 + 0.05), a1: r3(sa1), age: r3(sa1), tone: r3((R() - 0.5) * 0.6), fk: fi, sub: 1.4 });
      }
      if (g.cr > 0.02) add({ part: 'center', shape: 'dot', kind: 'disc', group: fi, x: r1(s.x), y: r1(s.y), r: r1(Rf * g.cr), dir: 0, a0: r3(f0 + 0.04), a1: r3(Math.min(1, f0 + 0.18)), age: r3(Math.min(1, f0 + 0.18)), tone: r3(tone * 0.5), fk: fi, sub: 1.1 });
    });

    /* Zeichenreihenfolge: Stengel, Blaetter, Knospen, Bluetengruppen (nach gewuerfelter Tiefe, je Gruppe Blaetter hinten -> vorn, Mitte zuletzt) */
    const rank = {}; flowers.map((f, i) => [f.fz, i]).sort((a, b) => a[0] - b[0]).forEach((v, r) => { rank[v[1]] = r; });
    const key = o => o.part === 'stem' ? o.id * 1e-3 : o.part === 'leaf' ? 1e4 + (o.group < 0 ? 0 : 1) * 1e3 + o.id * 1e-3 : o.part === 'bud' ? 2e4 + o.id * 1e-3 : 3e4 + rank[o.fk] * 2 + o.sub;
    parts.sort((a, b) => key(a) - key(b));
    const nStem = parts.filter(o => o.part === 'stem').length;
    sites.forEach(s => { delete s.fz; }); stems.forEach(st => { delete st.sm; });
    return { W, H, u, Hb: r1(Hb), foot: { x: r1(cx), y: r1(mouthY) }, vase, art: p.art, cross: B ? p.cross : 'none', mix: B ? p.mix : 0, pal, parts, nStem, sites, counts: { stems: stems.length, leaves: parts.filter(o => o.part === 'leaf').length, buds: nBud, flowers: nOpen } };
  }

  /* ---------- Saeen (Stufe 9 E, V7) ----------
     p.seeds = Text "x,y;x,y;x,y" (Tausendstel der Bildbreite/-hoehe, hoechstens MAX_SEEDS Keime). Leer: ein Strauss in der Mitte wie bisher.
     Mit Keimen waechst je Keim ein eigener Strauss mit dem Fusspunkt (Vasenmuendung) an der Stelle; mehrere Straeusse sind kleiner (Massstab), alle ins Bild eingepasst.
     Das Modell bekommt dann bundles (hinten nach vorn nach Fusspunkt-y). */
  const MAX_SEEDS = 3, KMAX = [1, 1, 0.8, 0.68];
  function parseSeeds(s) {
    const out = [];
    String(s || '').split(';').forEach(t => {
      const m = /^\s*(\d{1,4})\s*,\s*(\d{1,4})\s*$/.exec(t); if (!m || out.length >= MAX_SEEDS) return;
      out.push({ x: clamp(+m[1], 0, 1000), y: clamp(+m[2], 0, 1000) });
    });
    return out;
  }
  const seedText = list => list.slice(0, MAX_SEEDS).map(q => Math.round(clamp(q.x, 0, 1000)) + ',' + Math.round(clamp(q.y, 0, 1000))).join(';');
  function build(p, seed, W, H) {
    const sd = parseSeeds(p.seeds);
    if (!sd.length) return buildOne(p, seed, W, H);
    const bundles = sd.map((q, i) => buildOne(p, seed, W, H, { x: q.x / 1000 * W, y: q.y / 1000 * H, kmax: KMAX[sd.length], salt: i })).sort((a, b) => a.foot.y - b.foot.y);
    const m = Object.assign({}, bundles[0]);
    m.bundles = bundles;
    m.counts = { stems: 0, leaves: 0, buds: 0, flowers: 0 };
    bundles.forEach(b => { Object.keys(m.counts).forEach(k => { m.counts[k] += b.counts[k]; }); });
    m.foots = bundles.map(b => b.foot);
    return m;
  }

  /* ---------- Zeichnen ---------- */
  const BX = new Float64Array(64), BY = new Float64Array(64), CX = new Float64Array(64), CY = new Float64Array(64), HW = new Float64Array(64);
  const MB = 9;
  /* Blatt/Bluetenblatt: Mittellinie mit Kruemmung, Breite nach Profil t^b (1-t)^a; wf = Windverschiebung oder null */
  function blade(ctx, bx, by, dir, L, Wd, bend, pa, pb, wf, fill, edge, ew, rib) {
    if (L < 0.8) return;
    if (ctx.hint) ctx.hint(dir);   // Attribut-Zeichner (makeattr.js): Richtung dieses Blatts
    const c = Math.cos(dir), s = Math.sin(dir), nx = -s, ny = c, nrm = Math.pow(pb / (pa + pb), pb) * Math.pow(pa / (pa + pb), pa);
    for (let k = 0; k <= MB; k++) {
      const t = k / MB, px = bx + L * t * c + nx * bend * L * t * t, py = by + L * t * s + ny * bend * L * t * t;
      const tx = c * L + nx * 2 * bend * L * t, ty = s * L + ny * 2 * bend * L * t, tl = Math.hypot(tx, ty) || 1;
      const hw = 0.5 * Wd * Math.pow(t, pb) * Math.pow(1 - t, pa) / nrm, qx = -ty / tl, qy = tx / tl;
      let lx = px + qx * hw, ly = py + qy * hw, rx = px - qx * hw, ry = py - qy * hw;
      if (wf) { lx += wf(lx, ly); rx += wf(rx, ry); const w0 = wf(px, py); CX[k] = px + w0; } else CX[k] = px;
      CY[k] = py; BX[k] = lx; BY[k] = ly; HW[k] = rx; CX[k + 16] = ry;
    }
    ctx.beginPath(); ctx.moveTo(BX[0], BY[0]);
    for (let k = 1; k <= MB; k++) ctx.lineTo(BX[k], BY[k]);
    for (let k = MB; k >= 0; k--) ctx.lineTo(HW[k], CX[k + 16]);
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = ew; ctx.stroke(); }
    if (rib) {
      ctx.beginPath(); ctx.moveTo(CX[0], CY[0]);
      for (let k = 1; k <= MB - 1; k++) ctx.lineTo(CX[k], CY[k]);
      ctx.strokeStyle = rib; ctx.lineWidth = ew * 0.9; ctx.stroke();
    }
  }
  /* Stengel als sich verjuengendes Band bis zum Anteil f */
  function ribbon(ctx, pts, cum, f, w0, w1, wf, fill) {
    const n = cum.length; let m = 1; while (m < n - 1 && cum[m] < f) m++;
    const xs = [], ys = [], ws = [];
    for (let i = 0; i < m; i++) { xs.push(pts[i * 2]); ys.push(pts[i * 2 + 1]); ws.push(lerp(w0, w1, cum[i])); }
    const fl = clamp((f - cum[m - 1]) / ((cum[m] - cum[m - 1]) || 1), 0, 1);
    xs.push(lerp(pts[(m - 1) * 2], pts[m * 2], fl)); ys.push(lerp(pts[(m - 1) * 2 + 1], pts[m * 2 + 1], fl)); ws.push(lerp(w0, w1, f));
    const k = xs.length; if (k < 2) return;
    if (wf) for (let i = 0; i < k; i++) xs[i] += wf(xs[i], ys[i]);
    const lx = [], ly = [], rx = [], ry = [];
    for (let i = 0; i < k; i++) {
      const a = Math.max(0, i - 1), b = Math.min(k - 1, i + 1), tx = xs[b] - xs[a], ty = ys[b] - ys[a], tl = Math.hypot(tx, ty) || 1, h = ws[i] * 0.5;
      lx.push(xs[i] - ty / tl * h); ly.push(ys[i] + tx / tl * h); rx.push(xs[i] + ty / tl * h); ry.push(ys[i] - tx / tl * h);
    }
    if (ctx.seg) {   // Attribut-Zeichner: Band in Stuecke mit eigener Richtung (gebogene Staengel)
      for (let i = 0; i < k - 1; i++) ctx.seg([lx[i], ly[i], lx[i + 1], ly[i + 1], rx[i + 1], ry[i + 1], rx[i], ry[i]], Math.atan2(ys[i + 1] - ys[i], xs[i + 1] - xs[i]));
      return;
    }
    ctx.beginPath(); ctx.moveTo(lx[0], ly[0]);
    for (let i = 1; i < k; i++) ctx.lineTo(lx[i], ly[i]);
    ctx.lineTo(xs[k - 1] + 0.01, ys[k - 1]);
    for (let i = k - 1; i >= 0; i--) ctx.lineTo(rx[i], ry[i]);
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  }
  function disc(ctx, x, y, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU); }

  function drawVase(ctx, m, env) {
    const v = m.vase, h = v.bottom - v.top, cx = v.x, dark = env.dark;
    const body = mixHex(env.paper, env.ink, dark ? 0.20 : 0.22), rim = mixHex(env.paper, env.ink, dark ? 0.34 : 0.34), line = mixHex(env.paper, env.ink, 0.62);
    ctx.beginPath();
    ctx.moveTo(cx - v.hm, v.top); ctx.lineTo(cx - v.hm * 0.92, v.top + h * 0.12);
    ctx.quadraticCurveTo(cx - v.hm * 0.94, v.top + h * 0.45, cx - v.hb, v.top + h * 0.62);
    ctx.quadraticCurveTo(cx - v.hb * 1.02, v.top + h * 0.95, cx - v.hbase, v.bottom);
    ctx.lineTo(cx + v.hbase, v.bottom);
    ctx.quadraticCurveTo(cx + v.hb * 1.02, v.top + h * 0.95, cx + v.hb, v.top + h * 0.62);
    ctx.quadraticCurveTo(cx + v.hm * 0.94, v.top + h * 0.45, cx + v.hm * 0.92, v.top + h * 0.12);
    ctx.lineTo(cx + v.hm, v.top); ctx.closePath();
    ctx.fillStyle = body; ctx.fill(); ctx.strokeStyle = line; ctx.lineWidth = Math.max(1, v.hm * 0.03); ctx.lineJoin = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - v.hm * 1.04, v.top - h * 0.015); ctx.lineTo(cx + v.hm * 1.04, v.top - h * 0.015); ctx.lineTo(cx + v.hm * 0.95, v.top + h * 0.075); ctx.lineTo(cx - v.hm * 0.95, v.top + h * 0.075); ctx.closePath();
    ctx.fillStyle = rim; ctx.fill(); ctx.strokeStyle = line; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - v.hb * 0.62, v.top + h * 0.30); ctx.quadraticCurveTo(cx - v.hb * 0.78, v.top + h * 0.62, cx - v.hbase * 0.7, v.top + h * 0.88); ctx.lineTo(cx - v.hbase * 0.45, v.top + h * 0.88); ctx.quadraticCurveTo(cx - v.hb * 0.52, v.top + h * 0.6, cx - v.hb * 0.42, v.top + h * 0.30); ctx.closePath();
    ctx.fillStyle = dark ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.28)'; ctx.fill();
  }

  const WIND = { off: 0, soft: 0.5, strong: 1 };
  function drawOne(ctx, m, p, W, H, t, prog, env) {
    const dark = env.dark, u = m.u, P = m.pal, amp = (WIND[p.wind] || 0) * 0.022 * m.Hb * smooth((prog - 0.92) / 0.08);
    let wf = null, fm = null;
    const FZ = env.force, DF = root.DotForces, famp = FZ && DF && FZ.active !== false ? 0.1 * m.Hb * smooth((prog - 0.92) / 0.08) : 0;
    /* Stufe 10 D (makereact.js): losgeloeste Blaetter (Flug, Liegen) und kriechende Farbe; ohne Kraefte und Impulse ist alles null und das Bild bleibt wie vorher */
    const RX = reactMod(), det = RX && FZ && prog >= 0.98 ? RX.detach(m, FZ, W, H, t, famp) : null;
    const cws = RX && env.crawl && env.crawl.length && !ctx.part && prog >= 0.98 ? env.crawl.map(e => RX.crawlState(m, e, W, H)).filter(c => c.amt > 0.002) : null;
    const tint = (hex, id) => { if (!cws || !cws.length) return hex; let h = hex; cws.forEach(c => { const a = RX.partAmt(c, id); if (a > 0.004) h = mixHex(h, c.col, a); }); return h; };
    if (famp > 0) {
      /* Stufe 10 A: Biegsam - die Verschiebung kommt aus dem Kraftfeld (forces.js) an der Stelle des Punktes. Der Ausschlag waechst mit dem Quadrat der Hoehe ueber dem Fusspunkt;
         die Spitze bekommt das Feld um 0,3 s * Hoehe verspaetet (die Biegung laeuft von der Wurzel zur Spitze), darum sieht man die Boe durch den Strauss wandern. Der alte Regler p.wind bleibt unten unveraendert. */
      const fy = m.foot.y, hb = m.Hb, o = { aspect: W / H, zoneAt: FZ.zoneAt, extra: FZ.extra };
      wf = (x, y) => { const h = clamp((fy - y) / hb, 0, 1.3); return famp * h * h * DF.fieldAt(FZ.F, x / W, y / H, t - 0.3 * h, o)[0]; };
      fm = (x, y) => { const v = DF.fieldAt(FZ.F, x / W, y / H, t, o); return Math.hypot(v[0], v[1]); };
    } else if (amp > 0) {
      const fy = m.foot.y, hb = m.Hb, w1 = 1.7, w2 = 2.9;
      wf = (x, y) => { const h = clamp((fy - y) / hb, 0, 1.3); return amp * h * h * (0.72 * Math.sin(w1 * t + h * 2.2 + x * 0.004) + 0.28 * Math.sin(w2 * t + h * 3.4 + x * 0.007 + 1.3)); };
    }
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const ew = Math.max(0.8, 1.15 * u), parts = m.parts, n = parts.length;
    let i = 0;
    for (; i < m.nStem; i++) {
      const o = parts[i], g = grow(prog, o.a0, o.a1); if (g <= 0.002) continue;
      if (ctx.part) ctx.part(o);
      ribbon(ctx, o.pts, o.cum, g, Math.max(1, o.w0 * u * (0.45 + 0.55 * g)), Math.max(0.8, o.w1 * u * (0.45 + 0.55 * g)), wf, fillCss(P.stem, o.tone, dark));
      if (cws && cws.length) cws.forEach(c => RX.stemSegs(c, i).forEach(sg => crawlSeg(ctx, o, sg, g, u, wf, mixHex(P.stem, c.col, sg[3]), dark)));
    }
    if (ctx.part) ctx.part(null);   // Vase: im Attribut-Zeichner Hintergrund (loescht die Staengel dahinter)
    drawVase(ctx, m, env);
    for (; i < n; i++) {
      const o = parts[i], g = grow(prog, o.a0, o.a1); if (g <= 0.004) continue;
      if (det && det.gone(o.id)) continue;
      if (ctx.part) ctx.part(o);
      switch (o.part) {
        case 'leaf': {
          const hex = tint(o.ci ? P.leaf2 : P.leaf, o.id), wob = wf ? (fm ? 0.1 * Math.min(fm(o.x, o.y), 2) * Math.sin(t * 3.1 + o.id) : 0.06 * Math.sin(t * 2.3 + o.id)) : 0;   /* Blaetter flattern im Kraftfeld staerker */
          blade(ctx, o.x, o.y, o.dir + wob, o.len * (0.15 + 0.85 * g), o.wid * (0.3 + 0.7 * g), o.bend, o.pa, o.pb, wf, fillCss(hex, o.tone, dark), edgeCss(hex, o.tone, dark, 0.75), ew, fillCss(hex, o.tone + 0.6, dark, 0.55));
          break;
        }
        case 'bud': {
          let s = 1; if (o.o0 != null) s = 1 - 0.72 * grow(prog, o.o0, o.o1);
          const hex = tint(mixHex(P.bud, P.petals[o.ci], o.tint), o.id), sg = 0.2 + 0.8 * g;
          blade(ctx, o.x, o.y, o.dir, o.len * sg * s, o.wid * sg * (s * 0.6 + 0.4), o.bend, o.pa, o.pb, wf, fillCss(hex, o.tone * 0.6, dark), edgeCss(hex, o.tone * 0.6, dark, 0.85), ew, null);
          break;
        }
        case 'flower': {
          const hex = tint(P.petals[o.ci], o.id), dn = lerpAng(o.dir0, o.dir, g), wob = wf ? (fm ? 0.08 * Math.min(fm(o.x, o.y), 2) * Math.sin(t * 2.8 + o.id * 1.7) : 0.05 * Math.sin(t * 2.6 + o.id * 1.7)) : 0;
          blade(ctx, o.x, o.y, dn + wob, o.len * (0.25 + 0.75 * g), o.wid * (0.35 + 0.65 * g), o.bend * g, o.pa, o.pb, wf, fillCss(hex, o.tone + (o.layer ? 0.18 : 0), dark), edgeCss(hex, o.tone, dark, 0.8), ew, o.rib ? edgeCss(hex, o.tone, dark, 0.45) : null);
          break;
        }
        default: {
          if (o.shape === 'line') {
            const q = o.pts, k = Math.max(0.05, g); ctx.beginPath();
            const px = (x, y) => x + (wf ? wf(x, y) : 0);
            ctx.moveTo(px(q[0], q[1]), q[1]); ctx.lineTo(px(lerp(q[0], q[2], Math.min(1, k * 2)), lerp(q[1], q[3], Math.min(1, k * 2))), lerp(q[1], q[3], Math.min(1, k * 2)));
            if (k > 0.5) { const f = (k - 0.5) * 2; ctx.lineTo(px(lerp(q[2], q[4], f), lerp(q[3], q[5], f)), lerp(q[3], q[5], f)); }
            ctx.strokeStyle = fillCss(tint(P.fil, o.id), 0, dark); ctx.lineWidth = Math.max(0.8, o.w0 * u); ctx.stroke();
          } else {
            const hex = tint(o.kind === 'disc' ? P.disc : P.anther, o.id), x = o.x + (wf ? wf(o.x, o.y) : 0);
            disc(ctx, x, o.y, o.r * (0.3 + 0.7 * g)); ctx.fillStyle = fillCss(hex, o.tone, dark); ctx.fill();
            if (o.kind === 'disc') { ctx.strokeStyle = edgeCss(hex, 0, dark, 0.7); ctx.lineWidth = ew; ctx.stroke(); }
          }
        }
      }
    }
    /* losgeloeste Teile: vor der Vase gezeichnet, fliegen mit dem Feld, trudeln und bleiben auf der Bodenlinie liegen */
    if (det) det.list.forEach(c => {
      const o = c.o, q = det.pose(o.id), dir = o.dir + q.rot;
      if (ctx.part) ctx.part(o);
      if (o.part === 'leaf') { const hex = tint(o.ci ? P.leaf2 : P.leaf, o.id); blade(ctx, q.x, q.y, dir, o.len, o.wid, o.bend, o.pa, o.pb, null, fillCss(hex, o.tone, dark), edgeCss(hex, o.tone, dark, 0.75), ew, fillCss(hex, o.tone + 0.6, dark, 0.55)); }
      else { const hex = tint(P.petals[o.ci], o.id); blade(ctx, q.x, q.y, dir, o.len, o.wid, o.bend, o.pa, o.pb, null, fillCss(hex, o.tone + (o.layer ? 0.18 : 0), dark), edgeCss(hex, o.tone, dark, 0.8), ew, o.rib ? edgeCss(hex, o.tone, dark, 0.45) : null); }
    });
  }
  const reactMod = () => root.DotReact || (typeof require !== 'undefined' ? (() => { try { return require('./makereact.js'); } catch (e) { return null; } })() : null);
  /* ein Stueck eines Staengels (Knoten k bis k+1, Anteil a..b) in der Farbe des Tropfens */
  function crawlSeg(ctx, o, sg, g, u, wf, hex, dark) {
    const k = sg[0], a = sg[1], b = sg[2], q = o.pts, x0 = q[k * 2], y0 = q[k * 2 + 1], x1 = q[k * 2 + 2], y1 = q[k * 2 + 3], c0 = o.cum[k], c1 = o.cum[k + 1];
    const wd = c => lerp(Math.max(1, o.w0 * u * (0.45 + 0.55 * g)), Math.max(0.8, o.w1 * u * (0.45 + 0.55 * g)), c);
    const ca = lerp(c0, c1, a), cb = lerp(c0, c1, b);
    ribbon(ctx, [lerp(x0, x1, a), lerp(y0, y1, a), lerp(x0, x1, b), lerp(y0, y1, b)], [0, 1], 1, wd(ca) * 1.02, wd(cb) * 1.02, wf, fillCss(hex, o.tone, dark));
  }

  function draw(ctx, m, p, W, H, t, prog, env) {
    if (m.bundles) m.bundles.forEach(b => drawOne(ctx, b, p, W, H, t, prog, env)); else drawOne(ctx, m, p, W, H, t, prog, env);
  }
  function info(m, p, prog) {
    return infoOne(m.bundles ? Object.assign({}, m, { parts: [].concat(...m.bundles.map(b => b.parts)), sites: [].concat(...m.bundles.map(b => b.sites)) }) : m, p, prog) + (m.bundles ? ' · ' + tr('{n} Sträuße', { n: m.bundles.length }) : '');
  }
  function infoOne(m, p, prog) {
    const vis = (o, d) => grow(prog, o.a0, o.a1) > (d || 0.04);
    let stems = 0, leaves = 0, buds = 0;
    m.parts.forEach(o => {
      if (o.part === 'stem' && o.parent < 0 && vis(o)) stems++;
      else if (o.part === 'leaf' && vis(o)) leaves++;
      else if (o.part === 'bud' && vis(o) && (o.o0 == null || prog < o.o0 + 0.02)) buds++;
    });
    let fl = 0; m.sites.forEach(s => { if (s.open && prog > s.a0 - 0.02) fl++; });
    const ph = prog < 0.05 ? tr('Keimen') : prog < 0.24 ? tr('Stängel') : prog < 0.46 ? tr('Blätter') : prog < 0.62 ? tr('Knospen') : tr('Blüte');
    return ph + ' · ' + tr('{n} Stängel', { n: stems }) + (leaves ? ' · ' + tr('{n} Blätter', { n: leaves }) : '') + (buds ? ' · ' + tr('{n} Knospen', { n: buds }) : '') + (fl ? ' · ' + tr('{n} Blüten', { n: fl }) : '');
  }

  /* ---------- SVG: dieselbe Zeichnung ueber einen Schreiber mit Canvas-Schnittstelle ---------- */
  function recorder() {
    let d = '', out = '';
    const n = v => (Math.round(v * 10) / 10).toString(), o = { fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, lineJoin: 'round', lineCap: 'round' };
    const colAttr = (c, k) => { const m = /^hsla\((\d+),(\d+)%,([\d.]+)%,([\d.]+)\)$/.exec(c); return m ? k + '="hsl(' + m[1] + ',' + m[2] + '%,' + m[3] + '%)"' + (+m[4] < 1 ? ' ' + k + '-opacity="' + m[4] + '"' : '') : k + '="' + c + '"'; };
    const rgba = c => { const m = /^rgba\((\d+),(\d+),(\d+),([\d.]+)\)$/.exec(c); return m ? 'rgb(' + m[1] + ',' + m[2] + ',' + m[3] + ')" fill-opacity="' + m[4] : c; };
    const fl = c => /^rgba/.test(c) ? 'fill="' + rgba(c) + '"' : colAttr(c, 'fill');
    return Object.assign(o, {
      beginPath() { d = ''; },
      moveTo(x, y) { d += 'M' + n(x) + ' ' + n(y); },
      lineTo(x, y) { d += 'L' + n(x) + ' ' + n(y); },
      quadraticCurveTo(a, b, x, y) { d += 'Q' + n(a) + ' ' + n(b) + ' ' + n(x) + ' ' + n(y); },
      arc(x, y, r) { d += 'M' + n(x + r) + ' ' + n(y) + 'A' + n(r) + ' ' + n(r) + ' 0 1 0 ' + n(x - r) + ' ' + n(y) + 'A' + n(r) + ' ' + n(r) + ' 0 1 0 ' + n(x + r) + ' ' + n(y); },
      closePath() { d += 'Z'; },
      fill() { out += '<path d="' + d + '" ' + fl(o.fillStyle) + '/>'; },
      stroke() { out += '<path d="' + d + '" fill="none" ' + (/^rgba/.test(o.strokeStyle) ? 'stroke="' + rgba(o.strokeStyle).replace('fill-opacity', 'stroke-opacity') + '"' : colAttr(o.strokeStyle, 'stroke')) + ' stroke-width="' + n(o.lineWidth) + '" stroke-linejoin="round" stroke-linecap="round"/>'; },
      result() { return out; }
    });
  }

  /* ---------- Attribute fuer den ASCII-Stil (makeattr.js): dieselbe Zeichnung ueber den Attribut-Zeichner ---------- */
  const slotOf = o => o.part === 'stem' ? 1 : o.part === 'leaf' ? (o.ci ? 8 : 2) : o.part === 'bud' ? 3 : o.part === 'flower' ? (o.ci === 1 ? 6 : o.ci === 2 ? 7 : 4) : o.kind === 'disc' ? 9 : 5;
  const attrOf = o => ({ slot: slotOf(o), age: o.age != null ? o.age : o.a1, dir: o.dir, line: o.part === 'center' && o.shape === 'line' });
  function attr(ras, m, p, W, H, t, prog, env) { ras.attrOf = attrOf; draw(ras, m, p, W, H, t, prog, env); }
  function hslHex(c) {
    const h = c[0] / 360, s = c[1], l = c[2], q = l < 0.5 ? l * (1 + s) : l + s - l * s, pp = 2 * l - q;
    const f = t => { t = (t % 1 + 1) % 1; return t < 1 / 6 ? pp + (q - pp) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? pp + (q - pp) * (2 / 3 - t) * 6 : pp; };
    return rgbHex([f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255]);
  }
  /* Farbe je Platz (Reihenfolge wie in makeattr.js): wie gezeichnet, fuer duenne Zeichen auf Grund kraeftiger (Papier dunkler, Nacht heller) */
  function attrColors(m, p, env) {
    const P = m.pal, c = (hex, tone) => { const a = adapt(hex, env.dark); return hslHex([a[0], clamp(a[1] * (env.dark ? 1 : 1.12), 0, 1), clamp(a[2] * (env.dark ? 1 : 0.8) + (tone || 0) * 0.075 + (env.dark ? 0.08 : 0), 0, 1)]); };
    return ['#000000', c(P.stem), c(P.leaf), c(mixHex(P.bud, P.petals[0], 0.3)), c(P.petals[0]), c(P.anther), c(P.petals[1] || P.petals[0]), c(P.petals[2] || P.petals[0]), c(P.leaf2 || P.leaf), c(P.disc)];
  }

  const artOpts = ART_IDS.map(k => [k, ART[k].label]);
  M.register('strauss', {
    label: 'Strauß', family: 'wuchs', animated: true, forceable: true, live: p => p.wind !== 'off', code: 'ST', thumbSeed: 3,   /* live nur, solange Wind weht */
    params: [
      { k: 'art', label: 'Pflanze', opts: artOpts, def: 'lily' },
      { k: 'cross', label: 'Kreuzen mit', opts: [['none', 'Keine']].concat(artOpts), def: 'none' },
      { k: 'mix', label: 'Mischanteil', min: 0, max: 1, step: 0.01, def: 0.5 },
      { k: 'full', label: 'Fülle', min: 0, max: 1, step: 0.01, def: 0.5 },
      { k: 'spread', label: 'Spreizung', min: 0, max: 1, step: 0.01, def: 0.5 },
      { k: 'pal', label: 'Farbe', opts: [['art', 'Zur Art'], ['rose', 'Rosa'], ['sun', 'Sonne'], ['dusk', 'Dämmerung']], def: 'art' },
      { k: 'wind', label: 'Wind', opts: [['off', 'Aus'], ['soft', 'Leicht'], ['strong', 'Kräftig']], def: 'off' },
      { k: 'word', label: 'Blüten-Wort', type: 'txt', max: 12, def: '', hint: 'Im ASCII-Stil bestehen die Blüten aus diesen Buchstaben. Leer: übliche Zeichen.' },
      { k: 'seeds', label: 'Keime', type: 'txt', max: 40, def: '', hidden: true }   /* Stufe 9 E: Saeen, "x,y;x,y" in Tausendsteln; wird nicht als Regler gezeigt (Werkzeug "Säen") */
    ],
    build,
    draw,
    attr,
    attrColors,
    svg(m, p, W, H, env, seed) {
      const rc = recorder(); draw(rc, m, Object.assign({}, p, { wind: 'off' }), W, H, 0, 1, env);
      return M.svgDoc(rc.result(), W, H, env, seed);
    },
    info
  });
  const API = { ART, ART_IDS, build, draw, info, parseSeeds, seedText, MAX_SEEDS };
  root.DotFlora = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : this);
