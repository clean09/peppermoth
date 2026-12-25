'use strict';
/* i18n-done (Stufe 15 B4): Teilnamen: Namen und Beschriftungen stehen als Daten (Schluessel) auf Deutsch, die Anzeige uebersetzt sie; englische Eintraege in lang/en-g4.js */
/* DOT LAB - Stufe 9 D: Attribute der Erzeuger (Richtung, Teil, Alter) und ihre Zeichenwahl im ASCII-Stil. Rein, ohne DOM, in Node testbar.

   ATTRIBUT-TEXTUR (je Bildpunkt, RGBA8, Zeile 0 oben; die GPU bekommt sie mit umgedrehten Zeilen)
     R  Richtung der Linie, Winkel mod PI mit y nach OBEN gemessen (0 = waagerecht, PI/2 = senkrecht), als Byte 0..255 (255 = PI)
     G  Teil-Platz 0..9 (0 = Hintergrund). Plaetze: 1 Staengel, 2 Blatt, 3 Knospe, 4 Bluete, 5 Mitte (Staubbeutel), 6/7 Bluete Farbe 2/3, 8 Blatt Farbe 2, 9 Bluetenscheibe.
        Teil (PART_OF): 0 Hintergrund, 1 Staengel, 2 Blatt, 3 Knospe, 4 Bluete, 5 Mitte. Jede Farbvariante ist ein eigener Platz, damit jeder Teil seine Farbe aus dem Erzeuger bekommt.
     B  Alter = wann der Teil fertig gewachsen ist (0..1 als Byte): junge (spaet gewachsene) Teile hell, alte dunkler
     A  255 = Figur, 0 = nichts. Ohne Kantenglaettung: der Zeichner (raster) fuellt Pixelmitten, nie Mischwerte.
   Je ASCII-Zelle fasst die GPU (makeattrgl.js, Pass attr_cells) den Block zusammen: R mittlere Richtung (doppelter Winkel gemittelt), G haeufigster Platz,
   B mittleres Alter, A Deckung (Anteil der Figur-Punkte im Block, Byte). Diese Zellen-Textur ist die einzige Grundlage der Zeichenwahl: pick() hier und
   attrPick() im Shader (GLSL aus denselben Zahlen, ATTR_GLSL) entscheiden damit gleich; der HTML-Export liest dieselben Zellen.

   ZEICHENWAHL (nur Zellen mit Deckung >= COV; sonst bleibt der normale ASCII-Weg)
     Staengel            Strichzeichen nach Richtung: - / | \
     Blatt               Deckung < LEAF: Strichzeichen (Blattrand), sonst mittlere Zeichen
     Knospe, Bluete      dichte Zeichen (Bluete mit Wort: die Buchstaben, zyklisch (x + 3 y) mod Laenge); dünn gedeckte Bluetenzellen mittelstark
     Mitte               dichtestes Zeichen
   Zeichen aus der Rampe (hell -> dunkel) nach festem Zellenmuster hh(x, y), nicht nach Bildhelligkeit, damit CPU und GPU gleich wählen.
   Farbe: Platz-Farbe des Erzeugers * (0.85 + 0.15 * Alter). */
(function (root) {
  const PI = Math.PI, TAU = PI * 2;
  const SLOTS = 10, STAR = 10, PART_OF = [0, 1, 2, 3, 4, 5, 4, 4, 2, 5];   /* STAR = Platz 10: Sterne des Grundes (Stufe 12 B), eigener Teil neben den zehn Plaetzen der Figur */
  const PART_NAMES = ['Hintergrund', 'Stängel', 'Blatt', 'Knospe', 'Blüte', 'Mitte'];
  const EDGE = ['-', '/', '|', '\\'];
  /* Schwellen (Bytes bzw. Anteile), gemeinsam fuer CPU und Shader */
  const C = { cov: 30, leaf: 150, flower: 110, leafLo: 0.26, leafHi: 0.58, budLo: 0.5, budHi: 0.82, flLo: 0.64, flHi: 1, flThinLo: 0.3, flThinHi: 0.55, ctrLo: 0.9, ctrHi: 1, ageBase: 0.85, ageGain: 0.15,
    starCov: 1, starA1: 0.42, starA2: 0.72, starI0: 0.12, starI1: 0.52, starI2: 0.62, starBase: 0.4, starGain: 0.6 };
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  /* ---------- Zeichenwahl (CPU) ---------- */
  const hh = (ix, iy) => ((ix * 7 + iy * 13 + ((ix * iy) % 5) * 3) % 11) / 10;
  const edgeIdx = r => Math.floor(r / 255 * 4 + 0.5) % 4;
  /* Zelle {r,g,b,a} (Bytes) -> {k: 1 Hauptatlas | 2 Wort, i: Index (Hauptatlas: Rampe 0..n-1, Strich n..n+3; Wort 0..wn-1), slot, age (0..1)} oder null */
  function pick(c, ix, iy, n, wn) {
    const sl = c.g | 0;
    if (sl === STAR) {   /* Stern: eigenes Zeichen je Helligkeit (Alter-Byte = Helligkeit des Sterns): . + * (bei der klassischen Rampe), schon bei einer getroffenen Stichprobe */
      if (c.a < C.starCov) return null;
      const age = c.b / 255, f = age < C.starA1 ? C.starI0 : age < C.starA2 ? C.starI1 : C.starI2;
      return { k: 1, i: Math.min(n - 1, Math.floor(n * f)), slot: STAR, age };
    }
    if (sl < 1 || sl >= SLOTS || c.a < C.cov) return null;
    const part = PART_OF[sl], h = hh(ix, iy), age = c.b / 255;
    const ramp = (lo, hi) => ({ k: 1, i: Math.min(n - 1, Math.floor(n * (lo + (hi - lo) * h))), slot: sl, age });
    const edge = () => ({ k: 1, i: n + edgeIdx(c.r), slot: sl, age });
    if (part === 1) return edge();
    if (part === 2) return c.a < C.leaf ? edge() : ramp(C.leafLo, C.leafHi);
    if (part === 3) return ramp(C.budLo, C.budHi);
    if (part === 4) {
      if (c.a < C.flower) return ramp(C.flThinLo, C.flThinHi);
      if (wn > 0) return { k: 2, i: (ix + 3 * iy) % wn, slot: sl, age };
      return ramp(C.flLo, C.flHi);
    }
    return ramp(C.ctrLo, C.ctrHi);
  }
  /* Zeichen (CPU): ramp = Zeichenfolge/Array hell -> dunkel, word = Zeichenfolge der Buchstaben (ohne Leerzeichen) */
  function glyph(pk, ramp, word) {
    if (!pk) return null;
    if (pk.k === 2) return Array.from(word)[pk.i];
    return pk.i < ramp.length ? ramp[pk.i] : EDGE[pk.i - ramp.length];
  }
  const wordLetters = w => Array.from(String(w || '')).filter(ch => !/\s/.test(ch)).slice(0, 16);
  /* Farbe je Zelle (0..255) aus Platz-Farben cols (Array von [r,g,b] 0..1 oder Float32Array(30)) und Alter */
  function color(pk, cols) {
    if (pk.slot === STAR) { const sc = cols.star || [0.94, 0.92, 0.88], f = C.starBase + C.starGain * pk.age; return sc.map(v => Math.round(clamp(v * f, 0, 1) * 255)); }
    const o = pk.slot * 3, f = C.ageBase + C.ageGain * pk.age;
    const g = Array.isArray(cols[0]) ? cols[pk.slot] : [cols[o], cols[o + 1], cols[o + 2]];
    return [Math.round(clamp(g[0] * f, 0, 1) * 255), Math.round(clamp(g[1] * f, 0, 1) * 255), Math.round(clamp(g[2] * f, 0, 1) * 255)];
  }

  /* ---------- Zellen aus einer Attribut-Textur (CPU-Gegenstueck zu attr_cells; nur fuer Tests, die GPU rechnet es selbst) ---------- */
  function cells(data, W, H, cw, N) {
    N = N || 6;
    const CW = Math.ceil(W / cw), CH = Math.ceil(H / cw), out = new Uint8Array(CW * CH * 4);
    for (let cy = 0; cy < CH; cy++) for (let cx = 0; cx < CW; cx++) {
      const cnt = new Array(SLOTS + 1).fill(0); let tot = 0, hit = 0;
      const pts = [];
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const x = Math.floor(cx * cw + (i + 0.5) / N * cw), y = Math.floor(cy * cw + (j + 0.5) / N * cw); tot++;
        if (x >= W || y >= H) continue;
        const o = (y * W + x) * 4; if (data[o + 3] < 128 || !data[o + 1]) continue;
        hit++; cnt[data[o + 1]]++; pts.push(o);
      }
      let best = 0, bc = 0; for (let s = 1; s < SLOTS; s++) if (cnt[s] > bc) { bc = cnt[s]; best = s; }
      if (!best && cnt[STAR]) best = STAR;   /* Sterne nur, wo keine Figur ist */
      const q = (cy * CW + cx) * 4;
      if (!hit) continue;
      let sc = 0, ss = 0, ag = 0, k = 0;
      pts.forEach(o => { if (data[o + 1] !== best) return; const a = data[o] / 255 * PI; sc += Math.cos(2 * a); ss += Math.sin(2 * a); ag += data[o + 2]; k++; });
      let a = Math.atan2(ss, sc) / 2; if (a < 0) a += PI;
      out[q] = Math.round(a / PI * 255) % 256; out[q + 1] = best; out[q + 2] = Math.round(ag / (k || 1)); out[q + 3] = Math.round(hit / tot * 255);
    }
    return { data: out, cols: CW, rows: CH };
  }

  /* ---------- Zeichner ohne Kantenglaettung ----------
     Gibt eine Canvas-aehnliche Schnittstelle (beginPath, moveTo, lineTo, quadraticCurveTo, arc, closePath, fill, stroke) und schreibt Attribut-Pixel.
     Haken, die der Erzeuger in seinem draw() aufruft, wenn vorhanden:
       ctx.part(o)      naechster Teil (o = Teil des Modells; null = Hintergrund/Vase: loescht darunter liegende Figur); ctx.attrOf(o) -> {slot, age (0..1), dir (Bogenmass, y nach unten), line?}
       ctx.hint(dir)    Richtung des naechsten Fuellens (Blatt/Blueten)
       ctx.seg(quad, ang) ein Stueck eines Bands (Staengel) mit eigener Richtung */
  function raster(W, H) {
    W = Math.max(1, W | 0); H = Math.max(1, H | 0);
    const data = new Uint8Array(W * H * 4);
    let subs = [], cur = null, cp = null, part = null, dirOv = null;
    const ras = { data, W, H, fillStyle: '', strokeStyle: '', lineWidth: 1, lineJoin: 'round', lineCap: 'round', attrOf: null };
    const dirByte = ang => { let a = (-ang) % PI; if (a < 0) a += PI; return Math.round(a / PI * 255) % 256; };
    function fillPoly(polys, dirB) {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      polys.forEach(q => { for (let i = 0; i < q.length; i += 2) { if (q[i] < x0) x0 = q[i]; if (q[i] > x1) x1 = q[i]; if (q[i + 1] < y0) y0 = q[i + 1]; if (q[i + 1] > y1) y1 = q[i + 1]; } });
      if (!(x1 >= 0 && x0 < W && y1 >= 0 && y0 < H)) return;
      const ys = Math.max(0, Math.floor(y0 - 0.5)), ye = Math.min(H - 1, Math.ceil(y1 - 0.5));
      const edges = [];
      polys.forEach(q => { const n = q.length / 2; for (let i = 0; i < n; i++) { const j = (i + 1) % n, ax = q[i * 2], ay = q[i * 2 + 1], bx = q[j * 2], by = q[j * 2 + 1]; if (ay !== by) edges.push(ay < by ? [ax, ay, bx, by, 1] : [bx, by, ax, ay, -1]); } });
      const erase = !part, sl = part ? part.slot : 0, ag = part ? Math.round(clamp(part.age, 0, 1) * 255) : 0;
      const xs = [];
      for (let y = ys; y <= ye; y++) {
        const yc = y + 0.5; xs.length = 0;
        for (let k = 0; k < edges.length; k++) { const e = edges[k]; if (yc >= e[1] && yc < e[3]) xs.push([e[0] + (yc - e[1]) / (e[3] - e[1]) * (e[2] - e[0]), e[4]]); }
        if (xs.length < 2) continue;
        xs.sort((p, q) => p[0] - q[0]);
        let w = 0;
        for (let k = 0; k < xs.length - 1; k++) {
          w += xs[k][1];
          if (w === 0) continue;
          const a = Math.max(0, Math.ceil(xs[k][0] - 0.5)), b = Math.min(W - 1, Math.ceil(xs[k + 1][0] - 0.5) - 1);
          for (let x = a; x <= b; x++) { const o = (y * W + x) * 4; if (erase) { data[o] = data[o + 1] = data[o + 2] = data[o + 3] = 0; } else { data[o] = dirB; data[o + 1] = sl; data[o + 2] = ag; data[o + 3] = 255; } }
        }
      }
    }
    const dirNow = () => dirByte(dirOv != null ? dirOv : part && part.dir != null ? part.dir : 0);
    Object.assign(ras, {
      beginPath() { subs = []; cur = null; cp = null; },
      moveTo(x, y) { cur = [x, y]; subs.push(cur); cp = [x, y]; },
      lineTo(x, y) { if (!cur) { this.moveTo(x, y); return; } cur.push(x, y); cp = [x, y]; },
      quadraticCurveTo(ax, ay, x, y) {
        if (!cur) { this.moveTo(x, y); return; }
        const x0 = cp[0], y0 = cp[1];
        for (let i = 1; i <= 8; i++) { const t = i / 8, u = 1 - t; cur.push(u * u * x0 + 2 * u * t * ax + t * t * x, u * u * y0 + 2 * u * t * ay + t * t * y); }
        cp = [x, y];
      },
      arc(x, y, r) {   // nur ganze Kreise (wie der Erzeuger sie zeichnet): Polygon, das an (x + r, y) beginnt
        const n = Math.max(12, Math.min(48, Math.ceil(r * 1.5)));
        cur = []; subs.push(cur);
        for (let i = 0; i < n; i++) cur.push(x + r * Math.cos(i / n * TAU), y + r * Math.sin(i / n * TAU));
        cp = [x + r, y];
      },
      closePath() {},
      /* Stufe 12 B: kleine Scheibe (Stern des Grundes) mit Platz und Alter-Byte, ohne Rueckgriff auf den Teil; nur auf leere Pixel (Figur kommt danach und ueberschreibt) */
      dot(x, y, r, slot, ageB) {
        const x0 = Math.max(0, Math.floor(x - r)), x1 = Math.min(W - 1, Math.ceil(x + r)), y0 = Math.max(0, Math.floor(y - r)), y1 = Math.min(H - 1, Math.ceil(y + r)), rr = r * r;
        for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) { const dx = xx + 0.5 - x, dy = yy + 0.5 - y; if (dx * dx + dy * dy > rr) continue; const o = (yy * W + xx) * 4; data[o] = 0; data[o + 1] = slot; data[o + 2] = ageB; data[o + 3] = 255; }
      },
      fill() { if (subs.length) fillPoly(subs.filter(q => q.length >= 6), dirNow()); },
      stroke() {
        if (!part || !part.line) return;   // Staubfaeden: Linie mit Strichstaerke; sonst nur Fuellungen
        const hw = Math.max(0.5, ras.lineWidth / 2);
        subs.forEach(q => { for (let i = 0; i + 3 < q.length; i += 2) { const ax = q[i], ay = q[i + 1], bx = q[i + 2], by = q[i + 3], dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1, nx = -dy / l * hw, ny = dx / l * hw; fillPoly([[ax + nx, ay + ny, bx + nx, by + ny, bx - nx, by - ny, ax - nx, ay - ny]], dirByte(Math.atan2(dy, dx))); } });
      },
      part(o) { part = o && ras.attrOf ? ras.attrOf(o) : null; dirOv = null; },
      hint(d) { dirOv = d; },
      seg(quad, ang) { const keep = dirOv; dirOv = ang; fillPoly([quad], dirNow()); dirOv = keep; }
    });
    return ras;
  }

  /* ---------- Texte: Farben, GLSL ---------- */
  /* hex-Farbe -> [r,g,b] 0..1 */
  const hexRgb1 = h => { h = String(h).replace('#', ''); return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255]; };
  const colsArray = list => { const a = new Float32Array(SLOTS * 3); for (let i = 0; i < SLOTS; i++) { const c = list && list[i] ? (typeof list[i] === 'string' ? hexRgb1(list[i]) : list[i]) : [0, 0, 0]; a[i * 3] = c[0]; a[i * 3 + 1] = c[1]; a[i * 3 + 2] = c[2]; } return a; };

  /* GLSL: dieselbe Wahl wie pick(). Eingabe ci = Zelle (ganzzahlig, GL-Zeilen von unten, wie uAidx), n = Rampenlaenge, wn = Wortlaenge.
     Rueckgabe x = Glyph-Index (Hauptatlas oder Wort), y = Art (0 keine, 1 Hauptatlas, 2 Wort), z = Alter, w = Platz.
     Die Zellen-Textur liegt unten-nach-oben wie die GPU-Ziele; die Zeilen-Zaehlung fuer hh() (iy) beginnt oben: iy = Zeilen - 1 - ci.y. */
  const f1 = v => { const s = String(v); return s.indexOf('.') < 0 && s.indexOf('e') < 0 ? s + '.' : s; };
  const GLSL = `
uniform sampler2D uAttr, uWord; uniform float uAttrOk, uWn, uAttrRows; uniform vec3 uPartCol[${SLOTS}], uStarCol;
float attrHh(float ix, float iy){ return mod(ix * 7. + iy * 13. + mod(ix * iy, 5.) * 3., 11.) / 10.; }
vec4 attrPick(vec2 ci, float rows, float n, float wn){
  vec4 at = texelFetch(uAttr, ivec2(ci), 0);
  float sl = floor(at.g * 255. + .5), cv = floor(at.a * 255. + .5), rb = floor(at.r * 255. + .5);
  if (sl > ${STAR - 1}.5 && sl < ${STAR}.5) { if (cv < ${f1(C.starCov)}) return vec4(0.); float ag = floor(at.b * 255. + .5) / 255.; return vec4(min(n - 1., floor(n * (ag < ${f1(C.starA1)} ? ${f1(C.starI0)} : ag < ${f1(C.starA2)} ? ${f1(C.starI1)} : ${f1(C.starI2)}))), 1., ag, sl); }   /* Stern (Platz 10) */
  if (sl < .5 || sl > ${SLOTS - 1}.5 || cv < ${f1(C.cov)}) return vec4(0.);
  float part = sl < 5.5 ? sl : (sl < 7.5 ? 4. : (sl < 8.5 ? 2. : 5.));
  float h = attrHh(ci.x, rows - 1. - ci.y), age = floor(at.b * 255. + .5) / 255.;
  float edge = n + mod(floor(rb / 255. * 4. + .5), 4.);
  float lo = 0., hi = 0.;
  if (part < 1.5) return vec4(edge, 1., age, sl);
  if (part < 2.5) { if (cv < ${f1(C.leaf)}) return vec4(edge, 1., age, sl); lo = ${f1(C.leafLo)}; hi = ${f1(C.leafHi)}; }
  else if (part < 3.5) { lo = ${f1(C.budLo)}; hi = ${f1(C.budHi)}; }
  else if (part < 4.5) {
    if (cv < ${f1(C.flower)}) { lo = ${f1(C.flThinLo)}; hi = ${f1(C.flThinHi)}; }
    else if (wn > .5) return vec4(mod(ci.x + 3. * (rows - 1. - ci.y), wn), 2., age, sl);
    else { lo = ${f1(C.flLo)}; hi = ${f1(C.flHi)}; }
  } else { lo = ${f1(C.ctrLo)}; hi = ${f1(C.ctrHi)}; }
  return vec4(min(n - 1., floor(n * (lo + (hi - lo) * h))), 1., age, sl);
}
vec3 attrCol(float sl, float age){ if (sl > ${STAR - 1}.5) return uStarCol * (${f1(C.starBase)} + ${f1(C.starGain)} * age); return uPartCol[int(sl + .5)] * (${f1(C.ageBase)} + ${f1(C.ageGain)} * age); }
`;

  /* ---------- farbiges HTML ----------
     g = { cols, rows, ch(x, y) -> Zeichen, col(x, y) -> [r,g,b] 0..255 oder null (= Grundfarbe) }; opt = { cell, bg '#rrggbb', fg '#rrggbb', title, font } */
  const esc = ch => (ch === '&' ? '&amp;' : ch === '<' ? '&lt;' : ch === '>' ? '&gt;' : ch);
  const escS = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const hex2 = v => (v < 16 ? '0' : '') + v.toString(16);
  const rgbHex = c => '#' + hex2(c[0]) + hex2(c[1]) + hex2(c[2]);
  /* Zeile -> Laeufe gleicher Farbe: [{c: '#rrggbb', t: 'text'}] (Leerzeichen erben die Farbe des Laufs, damit Laeufe lang bleiben) */
  function runs(cols, ch, col, y) {
    const out = []; let cc = null, t = '';
    for (let x = 0; x < cols; x++) {
      const c = ch(x, y); if (c === ' ') { t += ' '; continue; }
      const k = col(x, y), hx = k ? rgbHex(k) : '';
      if (cc === null) { cc = hx; t += c; continue; }
      if (hx === cc) { t += c; continue; }
      out.push({ c: cc, t }); cc = hx; t = c;
    }
    if (t) out.push({ c: cc === null ? '' : cc, t });
    return out;
  }
  /* Wie runs(), mit Zellengrund: g.bgc(x, y) -> [r,g,b] oder null (= Grund der Seite); Leerzeichen erben die Zeichenfarbe, aber nicht den Zellengrund (Stufe 12 B, "Bild im Hintergrund") */
  function runsBg(cols, ch, col, bgc, y) {
    const out = []; let cur = null;
    for (let x = 0; x < cols; x++) {
      const c = ch(x, y), sp = c === ' ', k = sp ? null : (col(x, y) ? rgbHex(col(x, y)) : ''), b = bgc(x, y) ? rgbHex(bgc(x, y)) : '';
      if (cur && cur.b === b && (sp || cur.c === null || cur.c === k)) { cur.t += c; if (!sp && cur.c === null) cur.c = k; continue; }
      cur = { c: sp ? null : k, b, t: c }; out.push(cur);
    }
    return out.map(r => ({ c: r.c === null ? '' : r.c, b: r.b, t: r.t }));
  }
  function html(g, opt) {
    opt = opt || {};
    const cell = opt.cell || 10, bg = opt.bg || '#0a0908', fg = opt.fg || '#e8e4dc', title = opt.title || 'Peppermoth ASCII';
    const rowsHtml = [];
    for (let y = 0; y < g.rows; y++) {
      const rs = g.bgc ? runsBg(g.cols, g.ch, g.col, g.bgc, y) : runs(g.cols, g.ch, g.col, y);
      let s = '';
      rs.forEach(r => {
        const t = Array.from(r.t).map(esc).join(''), st = (r.c && r.c !== fg ? 'color:' + r.c : '') + (r.b ? (r.c && r.c !== fg ? ';' : '') + 'background:' + r.b : '');
        s += st ? '<span style="' + st + '">' + t + '</span>' : t;
      });
      rowsHtml.push(s.replace(/\s+$/, ''));
    }
    const decl = o => Object.keys(o).map(k => k + ':' + o[k]).join(';'), SP = ' ';
    const css = 'html,body{' + decl({ margin: '0', background: bg }) + '}pre{' + decl({ margin: '0', padding: cell + 'px', color: fg, font: (cell * 1.1).toFixed(1) + 'px/' + cell + 'px ' + (opt.font || 'ui-monospace,Consolas,"Courier New",monospace'), 'letter-spacing': 'calc(' + cell + 'px' + SP + '-' + SP + '1ch)', 'white-space': 'pre', overflow: 'auto' }) + '}';
    return '<!DOCTYPE html>\n<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + escS(title) + '</title>\n<style>' + css + '</style></head>\n<body><pre>' + rowsHtml.join('\n') + '</pre></body></html>\n';
  }

  const API = { SLOTS, STAR, PART_OF, PART_NAMES, EDGE, C, GLSL, hh, edgeIdx, pick, glyph, wordLetters, color, cells, raster, colsArray, hexRgb1, runs, runsBg, html, rgbHex };
  root.DotMakeAttr = Object.assign(root.DotMakeAttr || {}, API);
  if (typeof module !== 'undefined' && module.exports) module.exports = root.DotMakeAttr;
})(typeof self !== 'undefined' ? self : this);
