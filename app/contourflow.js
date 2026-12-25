'use strict';
/* i18n-done (Stufe 15 B4): Reglernamen: Namen und Beschriftungen stehen als Daten (Schluessel) auf Deutsch, die Anzeige uebersetzt sie; englische Eintraege in lang/en-g4.js */
/* DOT LAB - Stufe 10 D (R18): Effekt "Konturfluss" (id konturfluss). Linien stroemen entlang der Kontur des Motivs, wie fluessiges Metall.

   Ablauf je Bild:
     1. Distanzfeld der Kontur (CPU, nur wenn sich die Quelle aendert): klein (192 Zellen breit), vorzeichenbehaftet (innen negativ), in Bildhoehen als Einheit,
        mit cutops.js (Distanztransformation). Quelle der Kontur (Regler "Kontur von"):
          Motiv oder Zone  Maske der "Wo?"-Zone dieses Effekts, sonst das freigestellte Motiv (eng.maskRT)
          Silhouette       alles, was sich vom Rand-/Grundton des Bildes abhebt (Erzeuger-Bilder wie der Strauss, einfarbige Gruende)
          Bildkanten       Kanten der Helligkeit (Pass edgemap): jede Kante ist eine Kontur
          Automatisch      Motiv/Zone, wenn es sie gibt; sonst Silhouette bei Erzeuger-Bildern; sonst Bildkanten
     2. Textur RGBA16F (R = Abstand), Zwischenspeicher mit Schluessel (Quelle, Format, Zone) -> kein Auslesen im Normalfall.
     3. Pass fx_konturfluss: Isolinien des Abstands d: Phase = d / Abstand - Tempo * Zeit (Richtung: nach aussen / innen; "entlang": Linien stehen, nur das Muster stroemt),
        Tangente = senkrecht zum Gefaelle des Abstands; ein mit der Zeit entlang der Tangente verschobenes Rauschen bricht die Linien auf und laesst sie die Kontur
        entlang laufen (Regler "Stroemen"); Metallprofil quer zur Linie (dunkler Rand, helle Mitte, Glanzstreifen); weiche Abnahme mit dem Abstand (Reichweite).
   Zeit-deterministisch: nur eine Funktion von (Bild, Zeit uTime). Wo? (Maske des Effekts) wirkt wie bei jedem Effekt ueber masks.js. */
(function (root) {
  const D = root.DotData || (typeof require !== 'undefined' ? require('./data.js').DotData : null);
  if (!D || !D.FX) return;
  const CO = () => root.DotCutOps || (typeof require !== 'undefined' ? require('./cutops.js') : null);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const BIG = 1e5, GW = 192;

  const n = (k, label, min, max, step, def) => ({ k, label, min, max, step, def });
  const sel = (k, label, options, def) => ({ k, label, type: 'select', options, def });
  const col = (k, label, def) => ({ k, label, type: 'color', def });
  if (!D.FX.some(f => f.id === 'konturfluss')) {
    D.FX.push({ id: 'konturfluss', label: 'Konturfluss', cat: 'Zeichnung', params: [
      sel('from', 'Kontur von', [['auto', 'Automatisch'], ['mask', 'Motiv oder Zone'], ['sil', 'Silhouette'], ['edges', 'Bildkanten']], 'auto'),
      sel('dir', 'Richtung', [['out', 'Nach außen'], ['in', 'Nach innen'], ['along', 'Entlang der Kontur']], 'out'),
      n('gap', 'Abstand', 0.008, 0.12, 0.001, 0.035),
      n('speed', 'Tempo', 0, 3, 0.01, 0.5),
      n('width', 'Breite', 0.05, 0.95, 0.01, 0.4),
      n('reach', 'Reichweite', 0.03, 1, 0.01, 0.3),
      n('flow', 'Strömen', 0, 1, 0.01, 0.5),
      col('col', 'Farbe', '#e8e2d2'),
      n('amt', 'Stärke', 0, 1, 0.01, 0.9)
    ] });
  }

  /* ---------- reiner Teil (Node-testbar) ---------- */
  /* 3x3-Mittelung eines Feldes (glaettet die Treppen der Distanztransformation) */
  function blur3(a, w, h) {
    const o = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0, k = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const xx = x + i, yy = y + j; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; s += a[yy * w + xx]; k++; }
      o[y * w + x] = s / k;
    }
    return o;
  }
  /* Maske (Bytes, 255 = Motiv, Zeile 0 oben) -> Abstand in Bildhoehen (innen negativ), geglaettet; null, wenn die Maske leer oder voll ist */
  function fieldFromMask(mask, w, h) {
    const C = CO(); if (!C || !C.sdf) return null;
    let any = 0, all = 0; for (let i = 0; i < mask.length; i++) { if (mask[i] >= 128) any++; else all++; }
    if (!any || !all) return null;
    const sd = C.sdf(mask, w, h), out = new Float32Array(w * h), lim = 1.5 * h;
    for (let i = 0; i < out.length; i++) out[i] = clamp(sd[i], -lim, lim) / h;
    return blur3(out, w, h);
  }
  /* Kantenstaerke (0..1, Zeile 0 oben) -> unsigned Abstand in Bildhoehen zur naechsten Kante; null ohne Kanten */
  function fieldFromEdges(edge, w, h) {
    const C = CO(); if (!C || !C._internal) return null;
    let s = 0, s2 = 0; for (let i = 0; i < edge.length; i++) { s += edge[i]; s2 += edge[i] * edge[i]; }
    const mean = s / edge.length, sd = Math.sqrt(Math.max(0, s2 / edge.length - mean * mean)), thr = Math.max(0.12, mean + 1.1 * sd);
    const site = new Uint8Array(w * h); let cnt = 0; for (let i = 0; i < site.length; i++) if (edge[i] > thr) { site[i] = 1; cnt++; }
    if (cnt < 4) return null;
    const e = C._internal.edtSq(site, w, h), out = new Float32Array(w * h), lim = 1.5 * h;
    for (let i = 0; i < out.length; i++) out[i] = clamp(Math.sqrt(e[i]) - 0.5, 0, lim) / h;
    return blur3(out, w, h);
  }
  /* Silhouette: Punkte, die sich vom Grundton (Mittel der Randpunkte) abheben; rgb = Bytes RGBA, Zeile 0 oben */
  function silhouette(rgb, w, h, thr) {
    thr = thr == null ? 0.1 : thr;
    let r = 0, g = 0, b = 0, k = 0;
    const add = (x, y) => { const o = (y * w + x) * 4; r += rgb[o]; g += rgb[o + 1]; b += rgb[o + 2]; k++; };
    for (let x = 0; x < w; x++) { add(x, 0); add(x, h - 1); }
    for (let y = 1; y < h - 1; y++) { add(0, y); add(w - 1, y); }
    r /= k; g /= k; b /= k;
    const m = new Uint8Array(w * h);
    for (let i = 0; i < m.length; i++) { const o = i * 4, d = Math.hypot(rgb[o] - r, rgb[o + 1] - g, rgb[o + 2] - b) / 441.7; m[i] = d > thr ? 255 : 0; }
    return m;
  }
  /* Abstandsfeld -> Float32Array RGBA (R = Abstand), Zeilen fuer GL gedreht (Zeile 0 unten) */
  function toGL(d, w, h) {
    const o = new Float32Array(w * h * 4);
    for (let y = 0; y < h; y++) { const s = y * w, t = (h - 1 - y) * w * 4; for (let x = 0; x < w; x++) o[t + x * 4] = d[s + x]; }
    return o;
  }
  /* Linienstaerke 0..1 an einer Stelle mit Abstand d zur Kontur (dieselbe Rechnung wie der Shader, ohne Weichzeichnung): Phase = d / gap - Tempo * Zeit * Vorzeichen */
  function bandAt(d, t, p) {
    const sg = p.dir === 'in' ? -1 : p.dir === 'along' ? 0 : 1, ph = d / p.gap - sg * p.speed * t, f = ph - Math.floor(ph), lw = p.width * 0.5;
    return Math.abs(f - 0.5) < lw ? 1 : 0;
  }
  /* wie weit reicht die Wirkung? (0..1 nach Abstand) */
  const reachAt = (d, reach) => { const a = Math.abs(d), u = clamp((a - reach * 0.35) / (reach * 0.65), 0, 1); return 1 - u * u * (3 - 2 * u); };

  const API = { GW, fieldFromMask, fieldFromEdges, silhouette, toGL, bandAt, reachAt, blur3 };
  root.DotContourFlow = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;

  /* ---------- Shader und Haken (Browser) ---------- */
  const SH = root.DotShaders, Eng = root.DotEngine;
  if (!SH || !SH._H || !Eng) return;
  SH.fx_konturfluss = SH._H + `
uniform sampler2D uTex, uDist; uniform vec2 uRes, uFpx; uniform float uTime, uK, uAspect, uGap, uSpeed, uWidth, uReach, uFlow, uAmt, uDirM, uIn; uniform vec3 uCol;
float Dd(vec2 uv){ return texture(uDist, uv).r; }
void main(){
  vec3 base = texture(uTex, vUv).rgb;
  float d = Dd(vUv);
  float ad = abs(d);
  vec2 e = uFpx * 1.5;
  vec2 g = vec2((Dd(vUv + vec2(e.x, 0.)) - Dd(vUv - vec2(e.x, 0.))) / (2. * e.x * uAspect), (Dd(vUv + vec2(0., e.y)) - Dd(vUv - vec2(0., e.y))) / (2. * e.y));
  float gl = length(g); vec2 nrm = gl > 1e-4 ? g / gl : vec2(1., 0.), tg = vec2(-nrm.y, nrm.x);
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  float sg = uDirM < .5 ? 1. : (uDirM < 1.5 ? -1. : 0.);
  float q = uGap * 5.;
  float flowT = uTime * (uSpeed * .6 + .12) * (1. + 1.5 * uFlow);
  float wob = vnoise(p / q * .7 + tg * flowT * .55 + vec2(3.1, 7.7)) - .5;
  float dw = d + wob * uFlow * uGap * 1.1;
  float ph = dw / uGap - sg * uSpeed * uTime;
  float f = fract(ph), lw = uWidth * .5, aa = max(fwidth(ph) * .9, .02);
  float cd = abs(f - .5);
  float band = 1. - smoothstep(lw - aa, lw + aa, cd);
  float dash = 1.;
  if (uFlow > 0.) { float dn = vnoise(p / q * vec2(1., 1.) - tg * flowT + vec2(11.3, 2.9)); dash = mix(1., smoothstep(.28, .58, dn), uFlow * .85); }
  float fall = 1. - smoothstep(uReach * .35, uReach, ad);
  float t = clamp(cd / max(lw, 1e-3), 0., 1.), hl = pow(1. - t, 3.);
  vec3 ink = uCol * .16;
  vec3 mc = mix(uCol, ink, smoothstep(.45, 1., t)) + vec3(.4) * hl * hl;
  float a = clamp(band * dash * fall * uAmt * (d < 0. ? uIn : 1.) * smoothstep(.15, .6, gl), 0., 1.);   /* flache Zonen (Kantengewirr, Spitze der Mittelachse) bleiben ohne Linien */
  o = vec4(mix(base, clamp(mc, 0., 1.), a), 1.);
}`;

  const E = Eng.prototype;
  const idOf = (() => { const m = new WeakMap(); let k = 0; return o => { if (!o || typeof o !== 'object') return 0; if (!m.has(o)) m.set(o, ++k); return m.get(o); }; })();
  /* Distanzfeld-Textur holen: { tex, w, h } oder null */
  function fieldFor(eng, e, c) {
    const R = c.R, p = e.p, W = c.W, H = c.H, gw = GW, gh = Math.max(24, Math.min(256, Math.round(gw * H / W)));
    const spec = { src: e.mask && e.mask.src ? e.mask.src : 'subject', inv: false, soft: 0 };
    const avail = !!(R && eng.maskAvail && eng.maskAvail(spec, R));
    let mode = p.from || 'auto';
    if (mode === 'auto') mode = avail ? 'mask' : (R && R.src && R.src.kind === 'make' ? 'sil' : 'edges');
    if (mode === 'mask' && !avail) mode = R && R.src && R.src.kind === 'make' ? 'sil' : 'edges';
    const fr = JSON.stringify(R && R.frame || {}), sk = R && R.src ? R.src.kind + '|' + (R.src.name || '') + '|' + (R.src.w || 0) : '';
    let key;
    if (mode === 'mask') {
      const z = (R.zones || []).find(q => q.id === spec.src), mt = eng.maskTex(R, spec.src);
      key = ['m', spec.src, z ? JSON.stringify(z) : '', fr, mt ? idOf(mt.src || mt) + ':' + (mt.ver || 0) + ':' + (mt.w || 0) : '', gw, gh, sk].join('|');
    } else {
      const live = R && R.src && R.src.kind !== 'image' ? Math.floor((c.time || 0) * 4) : 0;
      key = [mode, sk, fr, JSON.stringify(R && R.adj || {}), R && R.src && R.src.kind === 'make' ? JSON.stringify(R.make && R.make.p || {}) + (R.make && R.make.seed) : '', gw, gh, live].join('|');
    }
    eng._cfList = eng._cfList || [];
    const hit = eng._cfList.find(q => q.key === key); if (hit) return hit.fld;
    let d = null;
    if (mode === 'mask') {
      const rt = eng.maskRT(R, spec, gw, gh, (c.k || 1) * gw / W, s => 'cfm' + s);
      if (rt) { const px = eng.read(rt), m = new Uint8Array(gw * gh); for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) m[y * gw + x] = px[((gh - 1 - y) * gw + x) * 4]; d = fieldFromMask(m, gw, gh); }
    } else if (mode === 'sil') {
      const rt = eng.rt('cfi', gw, gh); eng.pass('copy', rt, { uTex: c.img });
      const px = eng.read(rt), rgb = new Uint8Array(gw * gh * 4);
      for (let y = 0; y < gh; y++) rgb.set(px.subarray((gh - 1 - y) * gw * 4, (gh - y) * gw * 4), y * gw * 4);
      d = fieldFromMask(silhouette(rgb, gw, gh), gw, gh);
    } else {
      const em = eng.rt('cfe', gw, gh, { nearest: true }); eng.pass('edgemap', em, { uTex: c.img, uPx: [1 / gw, 1 / gh] });
      const px = eng.read(em), ed = new Float32Array(gw * gh);
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) ed[y * gw + x] = px[((gh - 1 - y) * gw + x) * 4] / 255;
      d = fieldFromEdges(ed, gw, gh);
    }
    let fld = null;
    if (d) {
      const gl = eng.gl, tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, gw, gh, 0, gl.RGBA, gl.FLOAT, toGL(d, gw, gh));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      fld = { tex, w: gw, h: gh, mode };
    }
    eng._cfList.unshift({ key, fld });
    while (eng._cfList.length > 4) { const old = eng._cfList.pop(); if (old.fld) eng.gl.deleteTexture(old.fld.tex); }
    return fld;
  }
  const hexRGB = h => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); const v = m ? parseInt(m[1], 16) : 0xe8e2d2; return [(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255]; };
  function hook(eng, e, f, next, c, run) {
    const p = e.p; if (!eng.floatOK && !eng.gl) return f;
    const fld = fieldFor(eng, e, c); if (!fld) return f;
    eng._cfLast = fld.mode;   /* Pruefung: welche Quelle gerade gilt */
    return run('fx_konturfluss', { uDist: fld.tex, uFpx: [1 / fld.w, 1 / fld.h], uAspect: c.W / c.H, uGap: p.gap, uSpeed: p.speed, uWidth: p.width, uReach: p.reach, uFlow: p.flow, uAmt: p.amt, uDirM: ['out', 'in', 'along'].indexOf(p.dir), uIn: fld.mode === 'sil' ? 0.25 : 1, uCol: hexRGB(p.col) });
  }
  root.DotFxExt = root.DotFxExt || {};
  root.DotFxExt.konturfluss = hook;
  void E;
})(typeof self !== 'undefined' ? self : this);
