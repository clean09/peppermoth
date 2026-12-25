'use strict';
/* DOT LAB - Stufe 9 D: GPU-Seite der Erzeuger-Attribute (Richtung, Teil, Alter), siehe makeattr.js fuer das Format.
   Laedt nach engine.js und den Shadern. Haken in engine.js: stageSource ruft attrPlace, stageStyle ruft attrStage (nur im ASCII-Stil).

   Ablauf je Bild (nur wenn Quelle = Erzeuger mit Attributen und Stil = ASCII bzw. o.attr):
     E.setAttr(data, w, h, cols, word)   Attribut-Textur (RGBA8, NEAREST) hochladen, vom Erzeuger-Haken in makesrc.js, nur bei Aenderung
     attr_place   dieselbe Platzierung wie die Quelle (Format, Zuschnitt, Zoom, Drehung), ohne Glaettung: Platz/Richtung/Alter bleiben ganzzahlig
     attr_cells   je ASCII-Zelle ein Pixel: Richtung (Mittel des doppelten Winkels), haeufigster Platz, Alter, Deckung
     Der Shader (ascii() in shaders.js, attrPick aus makeattr.js) liest nur diese Zellen-Textur.
   Nicht beachtet (Attribute aus): Fluid-Verzerrung, Linsen-Effekt, Tiefen-Ebenen. Dort stimmt die Zuordnung zum Bild nicht mehr. */
(function (root) {
  const SH = root.DotShaders, A = root.DotMakeAttr, Eng = root.DotEngine;
  if (!SH || !A || !Eng) return;
  const E = Eng.prototype, H = SH._H, D2R = Math.PI / 180, N = 6;

  SH.attr_place = H + `
uniform sampler2D uSrc; uniform float uZoom, uRot, uFit; uniform vec2 uSrcSize, uOut, uOff, uFlip;
void main(){
  float Ar = uOut.x / uOut.y, sa = uSrcSize.x / uSrcSize.y;
  vec2 p = (vUv - .5) * vec2(Ar, 1.);
  p = rot(-uRot) * p; p /= uZoom; p *= uFlip;
  float hs = uFit > .5 ? min(1., Ar / sa) : max(1., Ar / sa);
  vec2 sz = vec2(sa * hs, hs);
  vec2 su = p / sz + .5;
  vec2 slack = max(vec2(0.), 1. - vec2(Ar, 1.) / (sz * uZoom)) * .5;
  su += uOff * slack;
  if (any(lessThan(su, vec2(0.))) || any(greaterThan(su, vec2(1.)))) { o = vec4(0.); return; }
  o = texture(uSrc, su);
}`;

  /* Block je Zelle: ${N} x ${N} Stichproben (NEAREST), Zelle ci wie in ascii(): P = Bildpunkte in Referenzgroesse, von unten */
  SH.attr_cells = H + `
uniform sampler2D uAttr; uniform vec2 uRef; uniform float uCw;
void main(){
  vec2 ci = floor(gl_FragCoord.xy);
  float cnt[${A.SLOTS + 1}]; for (int i = 0; i < ${A.SLOTS + 1}; i++) cnt[i] = 0.;
  float tot = 0., hit = 0.;
  for (int j = 0; j < ${N}; j++) for (int i = 0; i < ${N}; i++) {
    vec2 uv = (ci * uCw + (vec2(float(i), float(j)) + .5) / ${N}. * uCw) / uRef; tot += 1.;
    if (uv.x >= 1. || uv.y >= 1.) continue;
    vec4 a = texture(uAttr, uv); float sl = floor(a.g * 255. + .5);
    if (a.a < .5 || sl < .5) continue;
    hit += 1.; cnt[int(sl)] += 1.;
  }
  if (hit < .5) { o = vec4(0.); return; }
  float best = 0., bc = 0.;
  for (int i = 1; i < ${A.SLOTS}; i++) if (cnt[i] > bc) { bc = cnt[i]; best = float(i); }
  if (best < .5) best = ${A.STAR}.;   /* Sterne des Grundes (Platz ${A.STAR}) nur, wo keine Figur ist */
  float sc = 0., ss = 0., ag = 0., k = 0.;
  for (int j = 0; j < ${N}; j++) for (int i = 0; i < ${N}; i++) {
    vec2 uv = (ci * uCw + (vec2(float(i), float(j)) + .5) / ${N}. * uCw) / uRef;
    if (uv.x >= 1. || uv.y >= 1.) continue;
    vec4 a = texture(uAttr, uv);
    if (a.a < .5 || floor(a.g * 255. + .5) != best) continue;
    float an = floor(a.r * 255. + .5) / 255. * PI;
    sc += cos(2. * an); ss += sin(2. * an); ag += floor(a.b * 255. + .5); k += 1.;
  }
  float ang = atan(ss, sc) * .5; if (ang < 0.) ang += PI;
  o = vec4(floor(ang / PI * 255. + .5) / 255., best / 255., floor(ag / max(k, 1.) + .5) / 255., floor(hit / tot * 255. + .5) / 255.);
}`;

  /* Pruefpass: Glyph-Wahl des Shaders je Zelle als Bytes (x = Index, y = Art, z = Alter, w = Platz); fuer Vergleichstests gegen pick() in makeattr.js */
  SH.attr_pick = H + A.GLSL + `
uniform float uN, uRows;
void main(){ vec4 r = attrPick(floor(gl_FragCoord.xy), uRows, uN, uWn); o = vec4(r.x / 255., r.y / 255., r.z, r.w / 255.); }`;

  /* ---------- Attribut-Textur ---------- */
  E.setAttr = function (data, w, h, cols, word) {   /* cols.star = Farbe der Sterne [r,g,b] 0..1 (Eigenschaft am Feld) */
    const gl = this.gl;
    if (!data) { this.attrSrc = null; return; }
    if (!this.attrTex) this.attrTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.attrTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);   /* Stufe 10 F: Zeilen beim Hochladen spiegeln (gleiche Bytes wie das fruehere Umkopieren, ohne 6,8 MB Kopie je Bild) */
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data instanceof Uint8Array ? data : new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.attrSrc = { tex: this.attrTex, w, h, cols: cols || A.colsArray([]), word: A.wordLetters(word) };
  };
  /* Buchstaben der Bluete als kleiner Atlas (wie der Zeichenatlas: 64 px je Zeichen, weiss auf schwarz, Schrift des Zeichensatzes) */
  E.wordSync = function (letters) {
    const gl = this.gl, f = this.atlasFont || { css: 'monospace', k: 0.8, dy: 1 }, key = letters.join('') + '|' + f.css + '|' + f.k;
    if (this.wordKey === key && this.wordTex) return;
    const G = 64, cv = document.createElement('canvas'); cv.width = G * letters.length; cv.height = G; const x = cv.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0, 0, cv.width, cv.height); x.fillStyle = '#fff'; x.font = Math.round(G * f.k) + 'px ' + f.css; x.textAlign = 'center'; x.textBaseline = 'middle';
    letters.forEach((ch, i) => x.fillText(ch, i * G + G / 2, G / 2 + f.dy));
    if (!this.wordTex) this.wordTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.wordTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.wordKey = key;
  };

  /* ---------- Haken von stageSource: Attribute wie die Quelle platzieren ---------- */
  E.attrPlace = function (R, o, W, H2, T, useMap) {
    this.attrCur = null;
    const s = this.attrSrc;
    if (!s || R.src.kind !== 'make' || useMap) return;
    if (!(R.style && R.style.mode === 'ascii') && !(o && o.attr)) return;
    if ((o && o.lens && o.lens.on) || (R.depth && R.depth.on)) return;
    const F = R.frame, rt = this.rt(T('attr'), W, H2, { nearest: true });
    this.pass('attr_place', rt, { uSrc: s.tex, uSrcSize: [s.w, s.h], uOut: [W, H2], uZoom: F.zoom, uRot: F.rot * D2R, uFit: F.fit === 'contain' ? 1 : 0, uOff: [F.ox, F.oy], uFlip: [F.flipX ? -1 : 1, F.flipY ? -1 : 1] });
    this.attrCur = { rt, w: W, h: H2, cols: s.cols, word: s.word };
  };
  /* ---------- Haken von stageStyle (nur ASCII): Zellen-Textur + Uniforms, oder null ---------- */
  E.attrStage = function (S, img, o, g) {
    const a = this.attrCur, as = S.ascii, cw = as.cell, CW = Math.ceil(g.RW / cw), CH = Math.ceil(g.RH / (cw * Math.max(1, Math.min(3, +as.ar || 1)))), grid = o && o.grid;
    const ok = a && a.w === g.W && a.h === g.H && CW * CH <= 400000;
    if (!ok && !grid) return null;
    let cells = null, wn = 0;
    if (ok) {
      cells = this.rt(g.T('acell'), CW, CH, { nearest: true });
      this.pass('attr_cells', cells, { uAttr: a.rt, uRef: [g.RW, g.RH], uCw: cw });
      if (a.word.length) { this.wordSync(a.word); wn = a.word.length; }
    }
    if (grid) {   // HTML-Export (gilt fuer jede Quelle): Farbe je Zelle wie ascii() sie liest (ascii_down = dieselbe Abfrage) + Zellen-Textur, falls vorhanden
      const col = this.rt(g.T('agrid'), CW, CH, { nearest: true });
      this.pass('ascii_down', col, { uImg: img, uRef: [g.RW, g.RH], uCw: cw, uK: g.k });
      Object.assign(grid, { cells, col, CW, CH, cw, cols: ok ? a.cols : null, word: ok ? a.word : [], RW: g.RW, RH: g.RH });
    }
    return ok ? { cells, rows: CH, wn, word: wn ? this.wordTex : null, cols: a.cols } : null;
  };
  /* Pruefung: Glyph-Wahl des Shaders je Zelle (Bytes, GL-Reihenfolge von unten) */
  E.attrPickRead = function (cells, n, wn) {
    const rt = this.rt('attrpick', cells.w, cells.h, { nearest: true });
    this.pass('attr_pick', rt, { uAttr: cells, uAttrOk: 1, uN: n, uRows: cells.h, uWn: wn || 0, uPartCol: new Float32Array(A.SLOTS * 3) });
    return this.read(rt);
  };

  /* ---------- Export als farbiges HTML ----------
     Seit Stufe 12 B liest engine.js Zeichen, Zeichenfarbe und Zellengrund je Zelle aus dem ASCII-Shader selbst (grid.dump, uAdump in ascii()): exportDump() unten.
     Bleibende Abweichung zum Bild: Farben sind 8 Bit (Hex). Der alte CPU-Weg (Helligkeit aus 8-Bit-Farbe, pick()) bleibt als Rueckfall (opt.cpu = true, oder wenn es mehr als 251 Zeichen gibt):
     er wich in rund 0,6 % der Zellen von der Zeichenwahl des Shaders ab (Rampenindex an Grenzen), behandelte Palette wie Original und kannte "Zeichen leuchten" und "Bild im Hintergrund" nicht.
     renderFn(extra) rendert den ASCII-Stil in Bildgroesse und fuellt extra.grid; ramp = Zeichen hell -> dunkel (atlasRamp aus app.js) */
  /* Stufe 12 B: Zeichenwahl je Zelle = Shader (engine.js liest dieselben Zeilen von ascii() mit uAdump aus): Zeichen (Rampe, Kantenzeichen, Wort, Sterne), Zeichenfarbe
     (Original/Palette/Feste, mit "Zeichen leuchten") und Zellengrund ("Bild im Hintergrund": nur wenn bgImg > 0). Ergebnis ist dasselbe Raster wie im Bild; es bleibt nur die 8-Bit-Farbe. */
  function exportDump(eng, grid, R, ramp, res, opt) {
    const as = R.style.ascii, n = ramp.length, CW = grid.CW, CH = grid.CH, dd = grid.dump, wl = grid.word || [], srcCol = as.color !== 'fg', bgOn = (+as.bgImg || 0) > 0;
    const at = (x, y) => ((CH - 1 - y) * CW + x) * 4, rgb = (a, i) => [a[i], a[i + 1], a[i + 2]];
    const bgQ = v => (opt.bgBits ? (v >> (8 - opt.bgBits) << (8 - opt.bgBits)) | (1 << (7 - opt.bgBits)) : v);
    const stats = { cells: CW * CH, attr: 0, dump: true }; let word = '';
    const chars = [], colors = [], bgs = [], ab = grid.cells ? eng.read(grid.cells) : null;   /* ab nur fuer die Zahl der Erzeuger-Zellen (stats.attr) */
    for (let y = 0; y < CH; y++) {
      const line = [];
      for (let x = 0; x < CW; x++) {
        const i = at(x, y), gi = dd.glyph[i], isW = dd.glyph[i + 1] > 127, wi = dd.glyph[i + 2];
        const ch = isW ? (wl[wi] || ' ') : gi < n ? ramp[gi] : A.EDGE[gi - n];
        if (ab) { const j = i; if (A.pick({ r: ab[j], g: ab[j + 1], b: ab[j + 2], a: ab[j + 3] }, x, y, n, wl.length)) stats.attr++; }
        line.push(ch); colors.push(srcCol ? rgb(dd.fg, i) : null); bgs.push(bgOn ? rgb(dd.bg, i).map(bgQ) : null);
      }
      chars.push(line);
    }
    word = wl.join('');
    const fgHex = srcCol ? as.fg : A.rgbHex(rgb(dd.fg, 0));
    const g = { cols: CW, rows: CH, ch: (x, y) => chars[y][x], col: (x, y) => colors[y * CW + x] };
    if (bgOn) g.bgc = (x, y) => bgs[y * CW + x];
    const html = A.html(g, { cell: as.cell, bg: as.bg, fg: fgHex, title: opt.title || 'Peppermoth ASCII' });
    return { html, chars: chars.map(r => r.join('')), cols: CW, rows: CH, stats, res, word, glyphs: dd.glyph, colors, bgs };
  }
  A.exportGrid = function (eng, R, ramp, renderFn, opt) {
    opt = opt || {};
    const grid = {}, res = renderFn({ grid, attr: true }), as = R.style.ascii, n = ramp.length;
    if (!grid.col) throw new Error('Kein ASCII-Raster erzeugt');
    if (grid.dump && !opt.cpu && n + A.EDGE.length <= 255) return exportDump(eng, grid, R, ramp, res, opt);   /* Stufe 12 B: Zeichen, Farbe und Grund aus dem Shader selbst */
    const CW = grid.CW, CH = grid.CH, cb = eng.read(grid.col), ab = grid.cells ? eng.read(grid.cells) : null, wl = grid.word || [], wn = wl.length;
    const lumAt = (x, y) => { x = Math.max(0, Math.min(CW - 1, x)); y = Math.max(0, Math.min(CH - 1, y)); const i = ((CH - 1 - y) * CW + x) * 4; return (0.2126 * cb[i] + 0.7152 * cb[i + 1] + 0.0722 * cb[i + 2]) / 255; };
    let edI = null;
    const prep = (x, y) => { let l = lumAt(x, y); if (as.invert) l = 1 - l; return Math.pow(Math.min(1, Math.max(0, l)), as.gamma); };
    if (as.render === 'diffuse' && as.diffuse > 0 && eng.atlasDens && eng.atlasDens.length === n) {
      const L = new Float32Array(CW * CH);
      for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) L[y * CW + x] = prep(x, y);
      edI = root.DotAsciiED(L, CW, CH, eng.atlasDens, as.diffuse);
    }
    const chars = [], colors = [], word = wl.join(''), srcCol = as.color !== 'fg', stats = { cells: CW * CH, attr: 0 };
    for (let y = 0; y < CH; y++) {
      const line = [];
      for (let x = 0; x < CW; x++) {
        let idx = edI ? edI[y * CW + x] : Math.floor(Math.min(prep(x, y), 0.9999) * n);
        idx = (idx + Math.floor(as.offset)) % n;
        let g = idx;
        if (as.edges) {
          const gx = lumAt(x + 1, y) - lumAt(x - 1, y), gy = lumAt(x, y - 1) - lumAt(x, y + 1);
          if (Math.hypot(gx, gy) > as.edgeThr) { let a = (Math.atan2(gy, gx) + Math.PI / 2) % Math.PI; if (a < 0) a += Math.PI; g = n + Math.floor(a / (Math.PI / 4) + 0.5) % 4; }
        }
        let pk = null;
        if (ab) { const i = ((CH - 1 - y) * CW + x) * 4; pk = A.pick({ r: ab[i], g: ab[i + 1], b: ab[i + 2], a: ab[i + 3] }, x, y, n, wn); }
        let ch;
        if (pk) { stats.attr++; ch = A.glyph(pk, ramp, word); } else ch = g < n ? ramp[g] : A.EDGE[g - n];
        line.push(ch);
        if (srcCol) {
          if (pk && as.color === 'source') colors.push(A.color(pk, grid.cols));
          else { const i = ((CH - 1 - y) * CW + x) * 4; colors.push([cb[i], cb[i + 1], cb[i + 2]]); }
        } else colors.push(null);
      }
      chars.push(line);
    }
    const html = A.html({ cols: CW, rows: CH, ch: (x, y) => chars[y][x], col: (x, y) => colors[y * CW + x] }, { cell: as.cell, bg: as.bg, fg: as.fg, title: opt.title || 'Peppermoth ASCII' });
    return { html, chars: chars.map(r => r.join('')), cols: CW, rows: CH, stats, res };
  };
})(typeof self !== 'undefined' ? self : this);
