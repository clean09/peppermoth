'use strict';
/* DOT LAB - Phase 5 I1: Separations-Modus (Riso / Siebdruck). Stil 'sep': das Bild wird in 1 bis 5 Platten zerlegt, jede Platte ist ein Raster
   (Winkel gestaffelt), Anzeige = Platten multiplikativ uebereinander auf Papier. Dieser Teil ist reine Logik (Node-testbar) plus die Shader-Quellen.
   Farbzuordnung: pro Bildpunkt wird die Deckung jeder Platte so gewaehlt, dass Papier x Produkt(1 - Deckung x (1 - Tinte)) dem Bildpunkt moeglichst
   nahe kommt (Koordinatenabstieg mit kleinem Strafterm). Eine Platte allein ergibt die "naechste Palettenfarbe" in Tonwerten, mehrere ergeben Ueberdruck. */
(function (root) {
  const MAXP = 5, RIDGE = 0.012, SWEEPS = 5;
  const ANGLES = [45, 75, 15, 0, 30];            // nach Helligkeit der Tinte: dunkelste Platte 45 Grad, hellste (bei 4 Platten) 0 Grad
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const hex3 = h => { h = String(h || '#000000').replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); const n = parseInt(h, 16) || 0; return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  const lumaOf = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

  /* Anzahl Platten: Regler 1 bis 5, nie mehr als Farben in der Palette */
  function plateCount(palLen, want) {
    const n = Math.min(MAXP, Math.floor(palLen) || 0, Math.round(+want || 1));
    return Math.max(0, n);
  }
  /* Rasterwinkel (Grad) je Platte in Palettenreihenfolge; Rang nach Helligkeit der Tinte */
  function plateAngles(colors, n) {
    const cols = colors.slice(0, n).map(hex3), order = cols.map((c, i) => i).sort((a, b) => lumaOf(cols[a]) - lumaOf(cols[b]) || a - b);
    const out = new Array(cols.length);
    order.forEach((idx, rank) => { out[idx] = ANGLES[rank]; });
    return out;
  }
  /* Versatz je Platte (Passerungenauigkeit), Platte 1 sitzt; die anderen weichen in feste, verschiedene Richtungen ab */
  function plateOffsets(n, mis) {
    const o = [];
    for (let i = 0; i < MAXP; i++) { const a = 2.4 * i + 0.6; o.push(i === 0 || i >= n ? [0, 0] : [Math.cos(a) * mis, Math.sin(a) * mis]); }
    return o;
  }

  /* Deckungen a[i] fuer den Bildpunkt t (RGB 0..1): Papier x Produkt(1 - a[i] x (1 - Tinte[i])) ~ t */
  function unmix(t, paper, inks, n, ridge, sweeps) {
    ridge = ridge == null ? RIDGE : ridge; sweeps = sweeps || SWEEPS;
    const T = [0, 1, 2].map(c => clamp(t[c] / Math.max(paper[c], 0.02), 0, 1));
    const k = inks.slice(0, n).map(c => [1 - c[0], 1 - c[1], 1 - c[2]]), a = new Array(n).fill(0);
    for (let s = 0; s < sweeps; s++) {
      for (let i = 0; i < n; i++) {
        const B = [1, 1, 1];
        for (let j = 0; j < n; j++) if (j !== i) for (let c = 0; c < 3; c++) B[c] *= 1 - a[j] * k[j][c];
        let num = 0, den = ridge;
        for (let c = 0; c < 3; c++) { const g = B[c] * k[i][c]; num += g * (B[c] - T[c]); den += g * g; }
        a[i] = clamp(num / den, 0, 1);
      }
    }
    return a;
  }
  /* Farbe, die die Platten bei den Deckungen a auf dem Papier ergeben (Ueberdruck) */
  function overprint(a, paper, inks) {
    const c = paper.slice();
    for (let i = 0; i < a.length; i++) for (let j = 0; j < 3; j++) c[j] *= 1 - a[i] * (1 - inks[i][j]);
    return c;
  }

  /* Passermarken: Kreuz mit Kreis in den vier Ecken. W, H in logischen Pixeln (Bild ohne Ausgabefaktor). Die Marken sind fuer alle Platten gleich. */
  function regMarks(W, H) {
    const s = Math.min(W, H), m = Math.max(10, Math.round(s * 0.05)), r = Math.max(4, Math.round(m * 0.42)), lw = Math.max(1, Math.round(s * 0.0025 * 10) / 10);
    return {
      m, r, lw, arm: r * 1.7, zone: r * 2,
      centers: [[m, m], [W - m, m], [W - m, H - m], [m, H - m]]
    };
  }

  /* Dateinamen der Platten: <name>-platte1-<farbe>.png; Farbnamen ohne Umlaute, doppelte bekommen die Platten-Nummer nicht noch mal sondern -2, -3 ... */
  function colorName(hexStr) {
    const c = hex3(hexStr), mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]), d = mx - mn, l = (mx + mn) / 2;
    if (mx < 0.16) return 'schwarz';
    if (d < 0.08) return l > 0.9 ? 'weiss' : 'grau';
    let hu;
    if (mx === c[0]) hu = ((c[1] - c[2]) / d + 6) % 6; else if (mx === c[1]) hu = (c[2] - c[0]) / d + 2; else hu = (c[0] - c[1]) / d + 4;
    hu *= 60;
    if (hu < 12 || hu >= 345) return l > 0.7 ? 'rosa' : 'rot';
    if (hu < 40) return mx < 0.6 ? 'braun' : 'orange';
    if (hu < 70) return 'gelb';
    if (hu < 165) return 'gruen';
    if (hu < 200) return 'tuerkis';
    if (hu < 255) return 'blau';
    if (hu < 290) return 'violett';
    return 'pink';
  }
  function plateFileNames(base, colors, ext) {
    ext = ext || 'png'; const seen = {};
    return colors.map((c, i) => {
      let nm = colorName(c); seen[nm] = (seen[nm] || 0) + 1; if (seen[nm] > 1) nm += '-' + seen[nm];
      return base + '-platte' + (i + 1) + '-' + nm + '.' + ext;
    });
  }

  /* Uniforme fuer die Shader 'sep_cov' und 'sep' (Namen wie im GLSL). sp = S.style.sep, colors = Palette (Hex), ref = [Breite, Hoehe] in logischen Pixeln. */
  function uniforms(sp, colors, ref, only) {
    const n = plateCount(colors.length, sp.plates), inks = new Float32Array(MAXP * 3), ang = new Float32Array(MAXP), off = new Float32Array(MAXP * 2);
    colors.slice(0, n).forEach((c, i) => inks.set(hex3(c), i * 3));
    plateAngles(colors, n).forEach((a, i) => { ang[i] = a * Math.PI / 180; });
    plateOffsets(n, only ? 0 : sp.mis).forEach((o, i) => off.set(o, i * 2));
    const mk = regMarks(ref[0], ref[1]);
    return {
      uN: n, uInk: inks, uAng: ang, uOff: off, uPaper: hex3(sp.paper), uCell: Math.max(2, sp.cell),
      uGrain: only ? 0 : sp.grain, uMarkOn: sp.marks ? 1 : 0, uMarkM: mk.m, uMarkR: mk.r, uMarkLw: mk.lw, uOnly: only || 0
    };
  }
  /* sinnvolle Startpalette beim ersten Waehlen: nur wenn die Palette noch die Voreinstellung (1-Bit, weniger als 3 Farben) ist */
  const needsPalette = col => !col || !col.colors || col.colors.length < 3;

  /* ---- Shader ---- */
  /* Tonwert -> Schwellenwert: Umkehrung der Flaechenverteilung der Rasterfunktion 0,5 - 0,25 (cos x + cos y), damit Deckung = Tonwert */
  const TBL = '0.0,0.0479,0.0935,0.1367,0.1777,0.2165,0.2531,0.2876,0.32,0.3504,0.3787,0.4049,0.429,0.4509,0.4704,0.4873,0.5,0.5127,0.5296,0.5491,0.571,0.5951,0.6213,0.6496,0.68,0.7124,0.7469,0.7835,0.8223,0.8633,0.9065,0.9521,1.0';
  const SHADERS = {
    sep_cov: `
uniform sampler2D uImg; uniform vec3 uInk[5], uPaper; uniform int uN; uniform float uHalf, uRidge;
void main(){
  vec3 t = clamp(texture(uImg, vUv).rgb / max(uPaper, vec3(.02)), 0., 1.);
  float a[5]; vec3 k[5];
  for (int i = 0; i < 5; i++) { a[i] = 0.; k[i] = 1. - uInk[i]; }
  for (int s = 0; s < 5; s++) for (int i = 0; i < 5; i++) {
    if (i >= uN) break;
    vec3 B = vec3(1.);
    for (int j = 0; j < 5; j++) { if (j >= uN) break; if (j != i) B *= 1. - a[j] * k[j]; }
    vec3 g = B * k[i];
    a[i] = clamp(dot(g, B - t) / (dot(g, g) + uRidge), 0., 1.);
  }
  o = uHalf > .5 ? vec4(a[4], 0., 0., 1.) : vec4(a[0], a[1], a[2], a[3]);
}`,
    sep: `
const float TBL[33] = float[33](${TBL});
uniform sampler2D uCovA, uCovB; uniform vec2 uRef, uOff[5]; uniform float uK, uCell, uGrain, uLod, uMarkOn, uMarkM, uMarkR, uMarkLw, uOnly, uAng[5];
uniform int uN; uniform vec3 uInk[5], uPaper;
float tone(float v){ float x = clamp(v, 0., 1.) * 32.; int i = int(min(x, 31.)); return mix(TBL[i], TBL[i + 1], x - float(i)); }
float covOf(int i, vec2 uv){
  if (i == 4) return textureLod(uCovB, uv, uLod).r;
  vec4 c = textureLod(uCovA, uv, uLod); return c[i];
}
/* Passermarken: Kreuz mit Kreis in den vier Ecken; x = Marke, y = freigestellte Zone */
vec2 marks(vec2 P){
  vec2 q = abs(P - .5 * uRef), c = .5 * uRef - vec2(uMarkM), d = q - c;
  float L = length(d), hw = uMarkLw * .5;
  float sd = min(abs(L - uMarkR) - hw, min(max(abs(d.y) - hw, abs(d.x) - uMarkR * 1.7), max(abs(d.x) - hw, abs(d.y) - uMarkR * 1.7)));
  float aa = .7 / uK;
  return vec2(1. - smoothstep(-aa, aa, sd), 1. - smoothstep(uMarkR * 2. - aa, uMarkR * 2. + aa, L));
}
float plate(int i, vec2 P){
  vec2 Pp = P - uOff[i];
  mat2 R = rot(uAng[i]), Ri = rot(-uAng[i]);
  vec2 q = Ri * Pp / uCell, ci = floor(q);
  float v = covOf(i, R * ((ci + .5) * uCell) / uRef);
  v *= smoothstep(.012, .045, v);
  vec2 d = fract(q) - .5;
  float thr = .5 - .25 * (cos(TAU * d.x) + cos(TAU * d.y));
  float lv = tone(v);
  lv = mix(lv, 1.06, smoothstep(.96, 1., v));
  lv = mix(-.06, lv, smoothstep(.0, .02, v));
  float gn = hash12(floor(gl_FragCoord.xy / max(1., floor(uK + .5))) + float(i) * 37.1);
  float lo = vnoise(Pp * .35 + float(i) * 11.3);
  lv += (lo - .5) * uGrain * .22;
  float fw = max(.25 * TAU / (uCell * uK) * length(vec2(sin(TAU * d.x), sin(TAU * d.y))), 2e-3);   // Steigung der Rasterfunktion je Bildschirmpixel (fwidth waere in der Schleife nicht verlaesslich)
  float a = clamp((lv - thr) / fw + .5, 0., 1.);
  a *= 1. - uGrain * smoothstep(.62, .95, mix(gn, lo, .35)) * .9;
  if (uMarkOn > .5) { vec2 mk = marks(Pp); a = mix(a, mk.x, mk.y); }
  return a;
}
void main(){
  vec2 P = gl_FragCoord.xy / uK; vec3 col;
  if (uOnly > .5) col = vec3(1. - plate(int(uOnly + .5) - 1, P));
  else { col = uPaper; for (int i = 0; i < 5; i++) { if (i >= uN) break; col *= mix(vec3(1.), uInk[i], plate(i, P)); } }
  o = vec4(col, 1.);
}`
  };
  /* in die gemeinsame Shaderliste einhaengen (H = gemeinsamer Kopf mit rot, hash12, vnoise) */
  if (root.DotShaders && root.DotShaders._H) { Object.keys(SHADERS).forEach(k => { root.DotShaders[k] = root.DotShaders._H + SHADERS[k]; }); }

  const API = { MAXP, RIDGE, SWEEPS, ANGLES, hex3, plateCount, plateAngles, plateOffsets, unmix, overprint, regMarks, colorName, plateFileNames, uniforms, needsPalette, SHADERS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.DotSep = API;
})(typeof window !== 'undefined' ? window : globalThis);
