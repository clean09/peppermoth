'use strict';
/* i18n-done (Stufe 15 B4): Zeichennamen: Namen und Beschriftungen stehen als Daten (Schluessel) auf Deutsch, die Anzeige uebersetzt sie; englische Eintraege in lang/en-g4.js; "max L" und "min L" sind Beschriftungen im Bild und bleiben */
/* DOT LAB - Stufe 6 F S6: Kleine Motiv-Bibliothek "Zeichen" (window.DotGlyphs). Rein, in Node testbar (Zeichnen braucht Path2D).

   12 (Stufe 11 F: plus 8 in GLYPHS2) selbst gezeichnete Vektorzeichen als SVG-Pfadstrings im Quelltext, alle im Einheitsquadrat 0..1 (y nach unten),
   Fuellregel "nonzero" (Loecher sind gegenlaeufig gezeichnet). Erlaubte Befehle: M L H V C Q Z, nur absolut.
     DotGlyphs.list()                      -> [{ id, label }]
     DotGlyphs.get(id)                     -> { id, label, d } oder null
     DotGlyphs.draw(ctx, id, cx, cy, size, rot, { fill, stroke, lw })   Mitte (cx, cy) in Pixeln, size = Kantenlaenge in Pixeln,
                                           rot im Bogenmass, lw = Linienbreite in Pixeln (Umriss), fill/stroke = Farbe oder null
     DotGlyphs.flatten(d, steps)           -> Teilpfade [[ [x, y], ... ], ...] (fuer Tests, Rahmen, Flaeche)
   Erzeuger "zeichen" (registriert im Linien-Register DotLineGen, wie spaeter "wuchs"):
     run('zeichen', input, { dens, glyph, gsize, gwhere }, seed) -> [{ glyph, x, y, s, rot, r, w }]
     Ausgabeformat: KEINE Striche (kein pts), sondern Zeichen. x, y = Mitte, normiert 0..1 (Bildbreite/-hoehe);
     s = Kantenlaenge als Bruchteil der Bildbreite; rot = Drehung im Bogenmass; r = Kreisradius der Sperrzone als Bruchteil der
     Bildbreite (zwei Zeichen haben immer Mittenabstand >= r1 + r2, gemessen in Pixeln des Eingangsbildes).
     linie.js zeichnet solche Eintraege mit DotGlyphs.draw, Eintraege mit pts weiter mit DotStrokes.
     glyph = Zeichen-Id oder 'mix' (gemischt); gsize = mittlere Groesse (Bruchteil der Bildbreite);
     gwhere = 'hell' (Dichte nach Helligkeit), 'kante' (nach Kantenstaerke), 'aussen' / 'innen' (ausserhalb / innerhalb der Freistell-Maske;
     ohne Maske ueberall gleich dicht), 'licht' (Stufe 13 L3: nur die hellsten Stellen des Bildes; die Groesse waechst mit der Helligkeit, kleine Zeichen am Rand der Lichter). */
(function (root) {
  const GLYPHS = [
    { id: 'pfeil', label: 'Pfeil', d: 'M0.06 0.4H0.58V0.18L0.94 0.5L0.58 0.82V0.6H0.06Z' },
    { id: 'stern4', label: 'Funkelstern', d: 'M0.5 0.02Q0.54 0.46 0.98 0.5Q0.54 0.54 0.5 0.98Q0.46 0.54 0.02 0.5Q0.46 0.46 0.5 0.02Z' },
    { id: 'stern5', label: 'Stern', d: 'M0.5 0.05L0.612 0.376L0.957 0.382L0.681 0.589L0.782 0.918L0.5 0.72L0.218 0.918L0.319 0.589L0.043 0.382L0.388 0.376Z' },
    { id: 'kreuz', label: 'Kreuz', d: 'M0.38 0.06H0.62V0.38H0.94V0.62H0.62V0.94H0.38V0.62H0.06V0.38H0.38Z' },
    { id: 'faden', label: 'Fadenkreuz', d: 'M0.8 0.5C0.8 0.666 0.666 0.8 0.5 0.8C0.334 0.8 0.2 0.666 0.2 0.5C0.2 0.334 0.334 0.2 0.5 0.2C0.666 0.2 0.8 0.334 0.8 0.5ZM0.72 0.5C0.72 0.378 0.622 0.28 0.5 0.28C0.378 0.28 0.28 0.378 0.28 0.5C0.28 0.622 0.378 0.72 0.5 0.72C0.622 0.72 0.72 0.622 0.72 0.5ZM0.47 0.02H0.53V0.36H0.47ZM0.47 0.64H0.53V0.98H0.47ZM0.02 0.47H0.36V0.53H0.02ZM0.64 0.47H0.98V0.53H0.64Z' },
    { id: 'barcode', label: 'Barcode', d: 'M0.06 0.14H0.11V0.86H0.06ZM0.15 0.14H0.17V0.86H0.15ZM0.21 0.14H0.28V0.86H0.21ZM0.32 0.14H0.34V0.86H0.32ZM0.38 0.14H0.46V0.86H0.38ZM0.5 0.14H0.52V0.86H0.5ZM0.56 0.14H0.63V0.86H0.56ZM0.67 0.14H0.69V0.86H0.67ZM0.73 0.14H0.81V0.86H0.73ZM0.85 0.14H0.88V0.86H0.85ZM0.91 0.14H0.94V0.86H0.91Z' },
    { id: 'blume', label: 'Blume', d: 'M0.5 0.5C0.36 0.38 0.38 0.08 0.5 0.03C0.62 0.08 0.64 0.38 0.5 0.5ZM0.5 0.5C0.534 0.319 0.804 0.186 0.907 0.265C0.924 0.394 0.674 0.561 0.5 0.5ZM0.5 0.5C0.674 0.439 0.924 0.606 0.907 0.735C0.804 0.814 0.534 0.681 0.5 0.5ZM0.5 0.5C0.64 0.62 0.62 0.92 0.5 0.97C0.38 0.92 0.36 0.62 0.5 0.5ZM0.5 0.5C0.466 0.681 0.196 0.814 0.093 0.735C0.076 0.606 0.326 0.439 0.5 0.5ZM0.5 0.5C0.326 0.561 0.076 0.394 0.093 0.265C0.196 0.186 0.466 0.319 0.5 0.5Z' },
    { id: 'schmetterling', label: 'Schmetterling', d: 'M0.5 0.5C0.58 0.24 0.8 0.03 0.96 0.07C1 0.3 0.86 0.5 0.58 0.53C0.86 0.56 0.96 0.72 0.86 0.89C0.72 0.98 0.56 0.8 0.5 0.58ZM0.5 0.58C0.44 0.8 0.28 0.98 0.14 0.89C0.04 0.72 0.14 0.56 0.42 0.53C0.14 0.5 0 0.3 0.04 0.07C0.2 0.03 0.42 0.24 0.5 0.5ZM0.5 0.27C0.54 0.27 0.545 0.5 0.53 0.78C0.52 0.84 0.48 0.84 0.47 0.78C0.455 0.5 0.46 0.27 0.5 0.27ZM0.49 0.3Q0.45 0.16 0.37 0.07Q0.47 0.13 0.51 0.3ZM0.51 0.3Q0.55 0.16 0.63 0.07Q0.53 0.13 0.49 0.3Z' },
    { id: 'fenster', label: 'Fenster', d: 'M0.06 0.12H0.94V0.88H0.06ZM0.12 0.32V0.82H0.88V0.32ZM0.64 0.18V0.24H0.7V0.18ZM0.72 0.18V0.24H0.78V0.18ZM0.8 0.18V0.24H0.86V0.18Z' },
    { id: 'herz', label: 'Herz', d: 'M0.5 0.9C0.1 0.62 0.04 0.4 0.08 0.28C0.14 0.08 0.4 0.06 0.5 0.28C0.6 0.06 0.86 0.08 0.92 0.28C0.96 0.4 0.9 0.62 0.5 0.9Z' },
    { id: 'blitz', label: 'Blitz', d: 'M0.58 0.02L0.2 0.55H0.46L0.38 0.98L0.8 0.4H0.54Z' },
    { id: 'auge', label: 'Auge', d: 'M0.02 0.5C0.2 0.2 0.8 0.2 0.98 0.5C0.8 0.8 0.2 0.8 0.02 0.5ZM0.67 0.5C0.67 0.406 0.594 0.33 0.5 0.33C0.406 0.33 0.33 0.406 0.33 0.5C0.33 0.594 0.406 0.67 0.5 0.67C0.594 0.67 0.67 0.594 0.67 0.5ZM0.57 0.5C0.57 0.539 0.539 0.57 0.5 0.57C0.461 0.57 0.43 0.539 0.43 0.5C0.43 0.461 0.461 0.43 0.5 0.43C0.539 0.43 0.57 0.461 0.57 0.5Z' }
  ];
  /* Stufe 11 F: acht weitere, selbst gezeichnete Zeichen (Memphis, Art Deco, Aero). Sie stehen in der Auswahl, gehoeren aber NICHT zur Mischung "mix" (dort bleiben die zwoelf oben,
     damit alle vorhandenen Bilder mit "Gemischt" und alle Startwerte gleich bleiben). */
  const GLYPHS2 = [
    { id: 'kringel', label: 'Kringel', d: 'M0.053 0.522L0.075 0.569L0.099 0.615L0.123 0.656L0.151 0.692L0.186 0.719L0.233 0.732L0.281 0.719L0.316 0.692L0.343 0.656L0.368 0.615L0.391 0.569L0.414 0.522L0.436 0.476L0.457 0.435L0.477 0.402L0.493 0.38L0.503 0.372L0.5 0.372L0.497 0.372L0.507 0.38L0.523 0.402L0.543 0.435L0.564 0.476L0.586 0.522L0.609 0.569L0.632 0.615L0.657 0.656L0.684 0.692L0.719 0.719L0.767 0.732L0.814 0.719L0.849 0.692L0.877 0.656L0.901 0.615L0.925 0.569L0.947 0.522L0.853 0.478L0.831 0.524L0.81 0.565L0.79 0.598L0.773 0.62L0.764 0.628L0.767 0.628L0.769 0.628L0.76 0.62L0.743 0.598L0.723 0.565L0.702 0.524L0.68 0.478L0.658 0.431L0.635 0.385L0.61 0.344L0.582 0.308L0.547 0.281L0.5 0.268L0.453 0.281L0.418 0.308L0.39 0.344L0.365 0.385L0.342 0.431L0.32 0.478L0.298 0.524L0.277 0.565L0.257 0.598L0.24 0.62L0.231 0.628L0.233 0.628L0.236 0.628L0.227 0.62L0.21 0.598L0.19 0.565L0.169 0.524L0.147 0.478Z' },
    { id: 'zickzack', label: 'Zickzack', d: 'M0.01 0.2L0.178 0.8L0.346 0.2L0.514 0.8L0.682 0.2L0.85 0.8L0.99 0.8L0.822 0.2L0.654 0.8L0.486 0.2L0.318 0.8L0.15 0.2Z' },
    { id: 'dreieck', label: 'Dreieck', d: 'M0.5 0.08L0.95 0.9H0.05Z' },
    { id: 'kreis', label: 'Kreis', d: 'M0.94 0.5C0.94 0.743 0.743 0.94 0.5 0.94C0.257 0.94 0.06 0.743 0.06 0.5C0.06 0.257 0.257 0.06 0.5 0.06C0.743 0.06 0.94 0.257 0.94 0.5Z' },
    { id: 'halbkreis', label: 'Halbkreis', d: 'M0.04 0.7C0.04 0.427 0.245 0.2 0.5 0.2C0.755 0.2 0.96 0.427 0.96 0.7Z' },
    { id: 'fluegel', label: 'Flügel', d: 'M0.05 0.8C0.08 0.45 0.35 0.14 0.95 0.1C0.85 0.3 0.72 0.38 0.62 0.42C0.78 0.42 0.84 0.44 0.86 0.46C0.78 0.58 0.66 0.62 0.55 0.64C0.68 0.66 0.74 0.7 0.74 0.72C0.62 0.82 0.46 0.84 0.34 0.84C0.26 0.86 0.16 0.86 0.05 0.8Z' },
    { id: 'tropfen', label: 'Tropfen', d: 'M0.5 0.04C0.58 0.26 0.84 0.46 0.84 0.66C0.84 0.84 0.69 0.96 0.5 0.96C0.31 0.96 0.16 0.84 0.16 0.66C0.16 0.46 0.42 0.26 0.5 0.04Z' },
    { id: 'sonne', label: 'Sonne', d: 'M0.72 0.5C0.72 0.6 0.6 0.72 0.5 0.72C0.4 0.72 0.28 0.6 0.28 0.5C0.28 0.4 0.4 0.28 0.5 0.28C0.6 0.28 0.72 0.4 0.72 0.5ZM0.824 0.438L0.98 0.5L0.824 0.562ZM0.812 0.608L0.916 0.74L0.749 0.716ZM0.716 0.749L0.74 0.916L0.608 0.812ZM0.562 0.824L0.5 0.98L0.438 0.824ZM0.392 0.812L0.26 0.916L0.284 0.749ZM0.251 0.716L0.084 0.74L0.188 0.608ZM0.176 0.562L0.02 0.5L0.176 0.438ZM0.188 0.392L0.084 0.26L0.251 0.284ZM0.284 0.251L0.26 0.084L0.392 0.188ZM0.438 0.176L0.5 0.02L0.562 0.176ZM0.608 0.188L0.74 0.084L0.716 0.251ZM0.749 0.284L0.916 0.26L0.812 0.392Z' }
  ];
  const BY_ID = new Map(GLYPHS.concat(GLYPHS2).map(g => [g.id, g]));
  const list = () => GLYPHS.concat(GLYPHS2).map(g => ({ id: g.id, label: g.label }));
  const get = id => BY_ID.get(id) || null;

  /* ---------- Pfad lesen (M L H V C Q Z absolut) ---------- */
  function flatten(d, steps) {
    steps = steps || 8;
    const tok = String(d).match(/[MLHVCQZ]|-?\d*\.?\d+(?:e-?\d+)?/g) || [], subs = [];
    let i = 0, cur = null, cx = 0, cy = 0, sx = 0, sy = 0, cmd = '';
    const num = () => parseFloat(tok[i++]);
    const isCmd = t => /^[MLHVCQZ]$/.test(t);
    while (i < tok.length) {
      if (isCmd(tok[i])) cmd = tok[i++];
      if (cmd === 'Z') { if (cur) cur.push([sx, sy]); cx = sx; cy = sy; cur = null; continue; }
      if (cmd === 'M') { cx = num(); cy = num(); sx = cx; sy = cy; cur = [[cx, cy]]; subs.push(cur); cmd = 'L'; continue; }
      if (!cur) { cur = [[cx, cy]]; subs.push(cur); }
      if (cmd === 'L') { cx = num(); cy = num(); cur.push([cx, cy]); }
      else if (cmd === 'H') { cx = num(); cur.push([cx, cy]); }
      else if (cmd === 'V') { cy = num(); cur.push([cx, cy]); }
      else if (cmd === 'C') {
        const x1 = num(), y1 = num(), x2 = num(), y2 = num(), x = num(), y = num();
        for (let k = 1; k <= steps; k++) { const t = k / steps, u = 1 - t; cur.push([u * u * u * cx + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x, u * u * u * cy + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y]); }
        cx = x; cy = y;
      } else if (cmd === 'Q') {
        const x1 = num(), y1 = num(), x = num(), y = num();
        for (let k = 1; k <= steps; k++) { const t = k / steps, u = 1 - t; cur.push([u * u * cx + 2 * u * t * x1 + t * t * x, u * u * cy + 2 * u * t * y1 + t * t * y]); }
        cx = x; cy = y;
      } else throw new Error('DotGlyphs: Befehl ' + cmd);
    }
    return subs;
  }

  /* ---------- Zeichnen ---------- */
  const P2D = new Map();
  function path2d(id) {
    if (typeof Path2D === 'undefined') return null;
    let p = P2D.get(id); if (!p) { const g = BY_ID.get(id); if (!g) return null; p = new Path2D(g.d); P2D.set(id, p); }
    return p;
  }
  function draw(ctx, id, cx, cy, size, rot, opt) {
    const p = path2d(id); if (!p || !(size > 0)) return;
    opt = opt || {};
    ctx.save();
    ctx.translate(cx, cy); if (rot) ctx.rotate(rot); ctx.scale(size, size); ctx.translate(-0.5, -0.5);
    if (opt.fill) { ctx.fillStyle = opt.fill; ctx.fill(p, 'nonzero'); }
    if (opt.stroke && opt.lw > 0) { ctx.lineWidth = opt.lw / size; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = opt.stroke; ctx.stroke(p); }
    ctx.restore();
  }

  /* ---------- Streuung ---------- */
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  function rng(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function boxBlur(f, w, h, r) {
    const tmp = new Float32Array(w * h), n = 2 * r + 1;
    for (let y = 0; y < h; y++) { let s = 0; const o = y * w; for (let k = -r; k <= r; k++) s += f[o + clamp(k, 0, w - 1)]; for (let x = 0; x < w; x++) { tmp[o + x] = s / n; s += f[o + clamp(x + r + 1, 0, w - 1)] - f[o + clamp(x - r, 0, w - 1)]; } }
    const out = new Float32Array(w * h);
    for (let x = 0; x < w; x++) { let s = 0; for (let k = -r; k <= r; k++) s += tmp[clamp(k, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { out[y * w + x] = s / n; s += tmp[clamp(y + r + 1, 0, h - 1) * w + x] - tmp[clamp(y - r, 0, h - 1) * w + x]; } }
    return out;
  }
  function percentile(f, q) { const s = Float32Array.from(f).sort(); return s[clamp(Math.round(q * (s.length - 1)), 0, s.length - 1)]; }

  /* Dichtefeld 0..1 (w*h) je nach gwhere */
  function densityField(input, where) {
    const w = input.w | 0, h = input.h | 0, N = w * h, r = Math.max(1, Math.round(w * 0.012)), f = new Float32Array(N);
    let mask = null;
    if (input.mask && input.mask.length >= N) { let c = 0; for (let i = 0; i < N; i++) if (input.mask[i] >= 0.5) c++; const fr = c / N; if (fr > 0.003 && fr < 0.997) mask = input.mask; }
    if (where === 'aussen' || where === 'innen') {
      for (let i = 0; i < N; i++) f[i] = mask ? (where === 'innen' ? (mask[i] >= 0.5 ? 1 : 0) : (mask[i] >= 0.5 ? 0 : 1)) : 1;
      return f;
    }
    if (where === 'kante') {
      let e = input.edge;
      if (!e || e.length < N) { e = new Float32Array(N); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; e[i] = Math.hypot(input.lum[i + 1] - input.lum[i - 1], input.lum[i + w] - input.lum[i - w]); } }
      const b = boxBlur(e, w, h, r), hi = percentile(b, 0.97) || 1;
      for (let i = 0; i < N; i++) f[i] = Math.pow(clamp(b[i] / hi, 0, 1), 0.9);
      return f;
    }
    if (where === 'licht') {   // nur die hellsten Stellen (oberste Fuenftel), weich ansteigend; der Wert steuert auch die Zeichengroesse
      const b = boxBlur(input.lum, w, h, Math.max(2, Math.round(w * 0.02))), lo = percentile(b, 0.8), hi = percentile(b, 0.995), span = Math.max(1e-3, hi - lo);
      for (let i = 0; i < N; i++) { const v = clamp((b[i] - lo) / span, 0, 1); f[i] = v * v * (3 - 2 * v); }
      return f;
    }
    const b = boxBlur(input.lum, w, h, r), lo = percentile(b, 0.05), hi = percentile(b, 0.95), span = Math.max(1e-3, hi - lo);
    for (let i = 0; i < N; i++) { const v = clamp((b[i] - lo) / span, 0, 1); f[i] = v * v; }
    return f;
  }

  function zeichen(input, params, seed) {
    const w = input.w | 0, h = input.h | 0;
    if (w < 8 || h < 8 || !input.lum || input.lum.length < w * h) return [];
    const rnd = rng((seed | 0) * 6151 + 29), dens = clamp(isNaN(+params.dens) ? 0.5 : +params.dens, 0, 1);
    const size = clamp(+params.gsize || 0.06, 0.01, 0.4), where = params.gwhere || 'hell';
    const ids = params.glyph && params.glyph !== 'mix' && BY_ID.has(params.glyph) ? [params.glyph] : GLYPHS.map(g => g.id);
    const F = densityField(input, where);
    const cover = 0.02 + 0.22 * dens;                                  // Anteil der Bildflaeche, den die Zeichen (Quadrate) fuellen
    const target = clamp(Math.round(cover * h / (w * size * size)), 0, 400);
    const out = [], R = 0.56;                                          // Sperrkreis-Radius = R * Kantenlaenge
    if (where === 'licht') {   // Groesse nach Helligkeit gestaffelt: die hellsten Stellen tragen die groessten Zeichen
      for (let n = 0; n < target * 2.4 && out.length < 400; n++) {
        for (let t = 0; t < 60; t++) {
          const x = rnd(), y = rnd(), ac = rnd(), id = ids[Math.floor(rnd() * ids.length) % ids.length], rot = (rnd() - 0.5) * 0.7, jit = 0.85 + 0.3 * rnd();
          const fv = F[Math.min(h - 1, Math.floor(y * h)) * w + Math.min(w - 1, Math.floor(x * w))];
          if (fv <= 0.02 || ac >= fv) continue;
          const s = size * (0.3 + 1.5 * fv) * jit, r = R * s, rpx = r * w, px = x * w, py = y * h;
          if (px < rpx || px > w - rpx || py < rpx || py > h - rpx) continue;
          let ok = true;
          for (let k = 0; k < out.length; k++) { const o = out[k]; if (Math.hypot(px - o.x * w, py - o.y * h) < rpx + o.r * w) { ok = false; break; } }
          if (!ok) continue;
          out.push({ glyph: id, x, y, s, rot, r, w: 1 }); break;
        }
      }
      return out;
    }
    for (let n = 0; n < target; n++) {
      const s = size * (0.7 + 0.6 * rnd()), r = R * s, rpx = r * w, id = ids[Math.floor(rnd() * ids.length) % ids.length], rot = (rnd() - 0.5) * 0.7;
      for (let t = 0; t < 80; t++) {
        const x = rnd(), y = rnd(), px = x * w, py = y * h, ac = rnd();
        if (px < rpx || px > w - rpx || py < rpx || py > h - rpx) continue;
        const fv = F[Math.min(h - 1, Math.floor(y * h)) * w + Math.min(w - 1, Math.floor(x * w))];
        if (fv <= 0 || ac >= Math.max(0.015, fv)) continue;
        let ok = true;
        for (let k = 0; k < out.length; k++) { const o = out[k]; if (Math.hypot(px - o.x * w, py - o.y * h) < rpx + o.r * w) { ok = false; break; } }
        if (!ok) continue;
        out.push({ glyph: id, x, y, s, rot, r, w: 1 }); break;
      }
    }
    return out;
  }

  /* ---------- Messwerte (Stufe 13 B-L, L13) ----------
     Erzeuger "messwerte": Fadenkreuze mit Etikett an den markantesten Stellen des Bildes. Die Werte sind echte Messwerte aus dem Eingangsbild:
     Koordinate (Promille von Breite und Hoehe, "X0421 Y0733") und Helligkeit ("L 0.62", 0 = schwarz, 1 = weiss); die Stellen sind die staerksten
     Kanten (mit Mindestabstand), dazu die hellste und die dunkelste Stelle (Etikett "max" / "min"). Ausgabe: Eintraege { glyph: 'messwert', text, text2, x, y, r, w, side }
     (x, y = Fadenkreuz, side = -1: Etikett links davon, 1: rechts); linie.js zeichnet sie. Dichte = Anzahl der Stellen (6 bis 24). */
  function messwerte(input, params, seed) {
    const w = input.w | 0, h = input.h | 0;
    if (w < 8 || h < 8 || !input.lum || input.lum.length < w * h) return [];
    const lum = input.lum, dens = clamp(isNaN(+params.dens) ? 0.5 : +params.dens, 0, 1), N = Math.round(6 + 18 * dens);
    let e = input.edge;
    if (!e || e.length < w * h) { e = new Float32Array(w * h); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; e[i] = Math.hypot(lum[i + 1] - lum[i - 1], lum[i + w] - lum[i - w]); } }
    const rb = Math.max(1, Math.round(w * 0.012)), be = boxBlur(e, w, h, rb), bl = boxBlur(lum, w, h, Math.max(2, Math.round(w * 0.02)));
    const margin = Math.round(w * 0.06), minX = w * 0.21, minY = w * 0.08;   // Mindestabstand: ein Etikett ist etwa 0,2 Bildbreiten breit und 0,07 hoch
    const taken = [], out = [], rnd = rng((seed | 0) * 7919 + 13);
    const near = (x, y) => taken.some(t => Math.abs(t[0] - x) < minX && Math.abs(t[1] - y) < minY);
    const at = (f, x, y) => { let s = 0, n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { s += f[clamp(y + dy, 0, h - 1) * w + clamp(x + dx, 0, w - 1)]; n++; } return s / n; };
    const add = (x, y, tag) => {
      taken.push([x, y]);
      const l = at(lum, x, y), fx = (x + 0.5) / w, fy = (y + 0.5) / h, p3 = v => String(Math.round(v * 1000)).padStart(4, '0');
      out.push({ glyph: 'messwert', text: 'X' + p3(fx) + ' Y' + p3(fy), text2: (tag || 'L') + ' ' + l.toFixed(2), x: fx, y: fy, r: 0.05, w: 1, side: fx > 0.62 ? -1 : 1, lum: +l.toFixed(4) });
    };
    // hellste und dunkelste Stelle zuerst, dann die staerksten Kanten (gleichmaessig verteilt durch den Mindestabstand)
    let hi = -1, hx = 0, hy = 0, lo = 2, lx = 0, ly = 0;
    for (let y = margin; y < h - margin; y++) for (let x = margin; x < w - margin; x++) { const v = bl[y * w + x]; if (v > hi) { hi = v; hx = x; hy = y; } if (v < lo) { lo = v; lx = x; ly = y; } }
    add(hx, hy, 'max L'); if (!near(lx, ly)) add(lx, ly, 'min L');
    const cand = [];
    for (let y = margin; y < h - margin; y += 2) for (let x = margin; x < w - margin; x += 2) cand.push([be[y * w + x] + 1e-4 * rnd(), x, y]);
    cand.sort((a, b) => b[0] - a[0]);
    for (let i = 0; i < cand.length && out.length < N; i++) { const c = cand[i]; if (c[0] < 0.004) break; if (!near(c[1], c[2])) add(c[1], c[2], ''); }
    return out;
  }

  const LG = root.DotLineGen || (typeof require !== 'undefined' ? require('./linegen.js') : null);
  if (LG) { LG.register('zeichen', { label: 'Zeichen', fn: zeichen }); LG.register('messwerte', { label: 'Messwerte', fn: messwerte }); }

  const API = { GLYPHS, GLYPHS2, list, get, flatten, draw, zeichen, messwerte };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotGlyphs = API;
})(typeof self !== 'undefined' ? self : this);
