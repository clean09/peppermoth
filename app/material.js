'use strict';
/* i18n-done (Stufe 15 B4): Materialnamen und Regler: Namen und Beschriftungen stehen als Daten (Schluessel) auf Deutsch, die Anzeige uebersetzt sie; englische Eintraege in lang/en-g4.js */
/* DOT LAB - Stufe 6 C S3: Material als Eigenschaft (Effekt "material", Baukasten-Slot "Material").
   Aus einer Alpha-Form wird eine Hoehe (Rand flach, Mitte hoch: zwei verschieden stark weichgezeichnete Kopien), daraus eine Normale;
   darauf spiegelt sich eine Umgebung (ein Verlauf aus D.GRADIENTS als 1D-Textur oder das eigene Foto). Das Material wirkt nur innerhalb
   der Alpha und liegt danach ueber dem Bild (ausserhalb bleibt jeder Pixel unveraendert). Materialien sind nur Parametersaetze, es gibt
   genau einen Shader (mat_shade). Lichtrichtung fest (oben links).
   Schnittstelle fuer andere Module (z. B. Schrift, Block D):
     DotMaterial.shade(eng, { alpha: Canvas | Textur, chan: 'a' | 'r' | 'one', base: Textur, back: Textur (Hintergrund fuer Glas, sonst base), photo: Textur, mat: 'chrom' | Parametersatz,
                              env: 'chrome' | ... | 'foto', amt: 0..1, relief: 0.1..2, W, H, k, T: name => eindeutiger RT-Name, out: RT (optional) }) -> RT
   Eine Text-Canvas geht direkt als alpha (chan 'a'). */
(function (root) {
  const D = root.DotData || (typeof require !== 'undefined' ? require('./data.js').DotData : null);
  if (!D || !D.FX) return;
  const SH = root.DotShaders || null;
  const Stats = { call: 0, shade: 0 };

  /* ---------- Parametersaetze ---------- */
  /* bands: Wiederholungen der Umgebung ueber die Spiegelrichtung, contrast: Kontrast der Umgebung, hmix: Anteil Hoehe statt Spiegelung
     (Neon), tmin: tiefster Verlaufswert bei hmix, metal: Anteil Spiegelung (1 = Metall), diff: eigene Farbe mit Licht, specPow/spec: Glanzpunkt,
     fres: Randlicht, refr: Brechung in Pixeln (Glas), holo: Regenbogen nach Normale, grain: Koernung, sat: Saettigung der Umgebung,
     glow: heller Kern (Neon), gain: Normalenstaerke, env: passende Umgebung,
     Stufe 11 F (Praegung): emb = Praegelicht (Hell-Dunkel je nach Neigung der Kante zum Licht, 0 = aus), brush = Staerke der gebuersteten Struktur (0 = aus) */
  const MATERIALS = {
    chrom:   { label: 'Chrom',   env: 'chrome', bands: 2, contrast: 1.55, hmix: 0, tmin: 0, metal: 1, diff: 0, specPow: 80, spec: 1.1, fres: 0.3, refr: 0, holo: 0, grain: 0, sat: 1, glow: 0, gain: 2, emb: 0, brush: 0 },
    gold:    { label: 'Gold',    env: 'gold',   bands: 1.5, contrast: 1.4, hmix: 0, tmin: 0, metal: 1, diff: 0, specPow: 50, spec: 0.9, fres: 0.25, refr: 0, holo: 0, grain: 0, sat: 1.1, glow: 0, gain: 1.5, emb: 0, brush: 0 },
    glas:    { label: 'Glas',    env: 'ocean',  bands: 1.0, contrast: 1.15, hmix: 0, tmin: 0, metal: 0.1, diff: 0, specPow: 110, spec: 1.3, fres: 1.6, refr: 26, holo: 0, grain: 0, sat: 0.9, glow: 0, gain: 2.2, emb: 0, brush: 0 },
    plastik: { label: 'Plastik', env: 'chrome', bands: 0.7, contrast: 0.8, hmix: 0, tmin: 0, metal: 0.12, diff: 1, specPow: 26, spec: 0.75, fres: 0.18, refr: 0, holo: 0, grain: 0, sat: 1, glow: 0, gain: 1.1, emb: 0, brush: 0 },
    holo:    { label: 'Holo',    env: 'iris',   bands: 1.2, contrast: 1.2, hmix: 0.25, tmin: 0.15, metal: 0.7, diff: 0, specPow: 60, spec: 0.8, fres: 0.35, refr: 0, holo: 0.6, grain: 0, sat: 0.9, glow: 0, gain: 1.7, emb: 0, brush: 0 },
    praegung: { label: 'Prägung', env: 'chrome', bands: 1.25, contrast: 1.3, hmix: 0, tmin: 0, metal: 0.7, diff: 0.55, specPow: 38, spec: 0.85, fres: 0.12, refr: 0, holo: 0, grain: 0.3, sat: 0.55, glow: 0, gain: 2.3, emb: 1, brush: 0.25 },
    neon:    { label: 'Neon',    env: 'neon',   bands: 1, contrast: 1.15, hmix: 1, tmin: 0.36, metal: 1, diff: 0, specPow: 30, spec: 0, fres: 0, refr: 0, holo: 0, grain: 0, sat: 1.15, glow: 0.9, gain: 1, emb: 0, brush: 0 }
  };
  const LICHT0 = 127;   /* Standard-Lichtwinkel in Grad = die feste Richtung oben links (-.45, .6) */
  const MAT_IDS = Object.keys(MATERIALS);
  const matDef = m => (typeof m === 'string' ? MATERIALS[m] : m) || MATERIALS.chrom;
  const gradIds = () => (D.GRADIENTS || []).map(g => g[0]);

  /* Ziel waehlen: auto = Linien-Ebene (falls ein Effekt "linie" davor lag), sonst freigestelltes Motiv, sonst Bild.
     Ein ausdruecklich gewaehltes Ziel ohne Grundlage (kein linie davor, keine Maske) ergibt null = Effekt tut nichts. */
  function chooseTarget(target, st) {
    const t = target || 'auto', has = { linie: !!(st && st.line), motiv: !!(st && st.mask), bild: true };
    if (t === 'auto') return has.linie ? 'linie' : has.motiv ? 'motiv' : 'bild';
    return has[t] ? t : null;
  }

  /* Verlauf (Stuetzfarben) -> RGBA-Bytes der Breite n (linear zwischen den Stuetzen) */
  function gradBytes(stops, n) {
    n = n || 256; const out = new Uint8Array(n * 4), c = stops.map(s => { const v = parseInt(String(s).replace('#', ''), 16) || 0; return [v >> 16 & 255, v >> 8 & 255, v & 255]; });
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1) * (c.length - 1), a = Math.min(c.length - 2, Math.floor(t)), f = t - a;
      for (let j = 0; j < 3; j++) out[i * 4 + j] = Math.round(c[a][j] * (1 - f) + c[a + 1][j] * f);
      out[i * 4 + 3] = 255;
    }
    return out;
  }

  /* ---------- Shader ---------- */
  if (SH && SH._H) {
    const H = SH._H;
    /* Alpha und Hoehenquelle: r = Abdeckung, g = Hoehenquelle (Alpha bzw. Helligkeit des Bildes), chan 0 = a, 1 = r, 2 = ganzes Bild */
    SH.mat_alpha = H + `uniform sampler2D uAl, uTex; uniform float uChan;
void main(){ int ch = int(uChan + .5); float a; float h;
  if (ch == 2) { a = 1.; h = lum(texture(uTex, vUv).rgb); }
  else { vec4 s = texture(uAl, vUv); a = ch == 1 ? s.r : s.a; h = a; }
  o = vec4(a, h, 0., 1.); }`;
    SH.mat_shade = H + `uniform sampler2D uTex, uBack, uE, uB1, uB2, uB3, uB4, uEnv, uPhoto; uniform vec2 uRes;
uniform vec4 uA, uB, uC, uD; uniform vec4 uS; uniform vec4 uP; uniform float uAmt, uFoto;
vec4 cub(sampler2D t, vec2 uv){ vec2 sz = vec2(textureSize(t, 0)), p = uv * sz - .5, f = fract(p); p = floor(p);
  vec2 f2 = f * f, f3 = f2 * f, w0 = (1. - f) * (1. - f) * (1. - f) / 6., w1 = (4. - 6. * f2 + 3. * f3) / 6., w2 = (1. + 3. * f + 3. * f2 - 3. * f3) / 6., w3 = f3 / 6.;
  vec2 g0 = w0 + w1, g1 = w2 + w3, h0 = (p - 1. + w1 / g0 + .5) / sz, h1 = (p + 1. + w3 / g1 + .5) / sz;
  return g0.y * (g0.x * texture(t, vec2(h0.x, h0.y)) + g1.x * texture(t, vec2(h1.x, h0.y))) + g1.y * (g0.x * texture(t, vec2(h0.x, h1.y)) + g1.x * texture(t, vec2(h1.x, h1.y))); }
vec4 hv(vec2 uv){ return vec4(clamp(texture(uB1, uv).g, 0., 1.), clamp(texture(uB2, uv).g * 2.2, 0., 1.), clamp(cub(uB3, uv).g * 1.2, 0., 1.), clamp(cub(uB4, uv).g * 1.2, 0., 1.)); }
vec3 photo(vec2 uv){ vec2 px = 6. / uRes; return (texture(uPhoto, uv).rgb * 2. + texture(uPhoto, uv + px).rgb + texture(uPhoto, uv - px).rgb + texture(uPhoto, uv + vec2(px.x, -px.y)).rgb + texture(uPhoto, uv + vec2(-px.x, px.y)).rgb) / 6.; }
void main(){
  vec3 base = texture(uTex, vUv).rgb;
  float a = max(texture(uE, vUv).r, smoothstep(.22, .42, texture(uB1, vUv).r));   // Volumen: duenne Linien werden ein wenig dicker (ca. 2 px)
  if (a <= 0.) { o = vec4(base, 1.); return; }
  vec2 px = 1. / uRes;
  vec4 h3 = hv(vUv); float h = dot(h3, vec4(.25, .25, .25, .25));
  vec4 gx = hv(vUv + vec2(px.x, 0.)) - hv(vUv - vec2(px.x, 0.)), gy = hv(vUv + vec2(0., px.y)) - hv(vUv - vec2(0., px.y));
  vec4 wg = uS * vec4(.3, .35, .8, 1.) * .5;
  vec3 n = normalize(vec3(-dot(gx, wg) * uD.x, -dot(gy, wg) * uD.x, 1.));
  vec3 L = normalize(vec3(-.45, .6, .65));
  if (uP.x >= 0.) L = normalize(vec3(cos(uP.x) * .75, sin(uP.x) * .75, .65));   // Lichtwinkel (Stufe 11 F); Standard = die feste Richtung oben links
  float bn = 0.;
  if (uP.y > 0.) {   // gebuerstete Struktur: lange waagerechte Streifen stoeren die Normale quer zur Strichrichtung
    vec2 q = gl_FragCoord.xy / (uRes.y / 900.);
    bn = vnoise(vec2(q.x * .012, q.y * .7)) + .5 * vnoise(vec2(q.x * .03 + 7., q.y * 1.9)) - .75;
    n = normalize(n + vec3(0., bn * uP.y * .3, 0.));
  }
  vec3 r = vec3(2. * n.z * n.xy, 2. * n.z * n.z - 1.);
  float tr = .5 + .5 * clamp(r.y * .85 + r.x * .35, -1., 1.);
  float t = mix(tr, mix(uD.y, 1., h), uA.z);
  float tt = .5 + (t - .5) * uA.x * 1.4;
  float m = 1. - abs(fract(tt * .5) * 2. - 1.);
  vec3 ec = uFoto > .5 ? photo(vUv + r.xy * .35) : texture(uEnv, vec2(m, .5)).rgb;
  ec = clamp((ec - .5) * uA.y + .5, 0., 1.);
  ec = mix(vec3(lum(ec)), ec, uC.w);
  float ndl = max(dot(n, L), 0.);
  vec3 dc = base * (1. - uB.x * .7 + uB.x * ndl * 1.05);
  if (uC.x > 0.) { vec3 rc = texture(uBack, vUv + n.xy * uC.x * px).rgb; dc = rc * mix(vec3(1.), base, .35) * (.86 + .3 * ndl) + .12; }
  vec3 col = mix(dc, ec, uA.w);
  float fr = pow(1. - n.z, 1.6);
  col += ec * fr * uB.w * 1.6;
  col += vec3(pow(max(dot(n, normalize(L + vec3(0., 0., 1.))), 0.), uB.y) * uB.z);
  if (uC.y > 0.) { float ang = atan(n.y, n.x) / TAU; vec3 rb = .5 + .5 * cos(TAU * (vec3(0., .33, .67) + ang + h * 1.3 + length(n.xy) * 2.2)); rb = mix(rb, vec3(1.), .22); col = mix(col, rb * (.5 + .55 * lum(ec)), uC.y); }
  col += ec * uD.z * h * h * h;
  if (uD.w > 0.) col *= 1. + uD.w * clamp(dot(n.xy, normalize(L.xy + 1e-4)) * 2.4, -.65, .65);   // Praegelicht: Kanten zum Licht hell, abgewandte dunkel
  if (uP.y > 0.) col *= 1. + bn * uP.y * .3;
  if (uC.z > 0.) col *= 1. + uC.z * (vnoise(gl_FragCoord.xy * .9) - .5) * .9 + uC.z * (hash12(gl_FragCoord.xy) - .5) * .35;
  o = vec4(mix(base, clamp(col, 0., 1.), clamp(a * uAmt, 0., 1.)), 1.);
}`;
  }

  /* ---------- Umgebungs-Textur je Verlauf (zwischengespeichert an der Engine) ---------- */
  function envTex(eng, id) {
    const cache = eng.matEnv || (eng.matEnv = {});
    if (cache[id]) return cache[id];
    const g = (D.GRADIENTS || []).find(x => x[0] === id) || (D.GRADIENTS || [])[0];
    return (cache[id] = eng._tex(256, 1, gradBytes(g[2], 256), true));
  }

  /* ---------- Hauptfunktion ---------- */
  function shade(eng, o) {
    const m = matDef(o.mat), W = o.W, H = o.H, k = o.k || 1, RTN = o.T || (s => 'mt_' + s);
    Stats.shade++;
    const relief = Math.max(0.1, Math.min(2.5, o.relief == null ? 1 : +o.relief));
    const lichtLegacy = o.licht == null || Math.abs(+o.licht - LICHT0) < 0.5, brush = Math.min(1, (m.brush || 0) + 0.75 * Math.min(1, Math.max(0, +o.buerste || 0)));
    let alpha = o.alpha, chan = o.chan || 'a';
    if (alpha && typeof alpha.getContext === 'function') alpha = eng.overlayTex(alpha, o.key || 'matAlphaTex');
    const E = eng.rt(RTN('mtE'), W, H, { f16: true }), B0 = eng.rt(RTN('mtT'), W, H, { f16: true }), B1 = eng.rt(RTN('mtB1'), W, H, { f16: true }), B2 = eng.rt(RTN('mtB2'), W, H, { f16: true });
    const Wq = Math.ceil(W / 4), Hq = Math.ceil(H / 4), Q0 = eng.rt(RTN('mtQ0'), Wq, Hq, { f16: true }), B3 = eng.rt(RTN('mtB3'), Wq, Hq, { f16: true });
    const Wr = Math.ceil(W / 16), Hr = Math.ceil(H / 16), R0 = eng.rt(RTN('mtR0'), Wr, Hr, { f16: true }), B4 = eng.rt(RTN('mtB4'), Wr, Hr, { f16: true });
    eng.pass('mat_alpha', E, { uAl: alpha, uTex: o.base, uChan: chan === 'one' ? 2 : chan === 'r' ? 1 : 0 });
    const s1 = Math.min(22, Math.max(0.8, 2.2 * relief * k)), s2 = Math.min(22, Math.max(2, 6 * relief * k)), sd = Math.sqrt(Math.max(0.5, s2 * s2 - s1 * s1));
    eng.pass('blur', B0, { uTex: E, uDir: [1 / W, 0], uSigma: s1 }); eng.pass('blur', B1, { uTex: B0, uDir: [0, 1 / H], uSigma: s1 });
    eng.pass('blur', B0, { uTex: B1, uDir: [1 / W, 0], uSigma: sd }); eng.pass('blur', B2, { uTex: B0, uDir: [0, 1 / H], uSigma: sd });
    const s3 = Math.min(22, Math.max(3, 16 * relief * Math.min(1, k * 1.2)));
    eng.pass('blur', Q0, { uTex: E, uDir: [1 / Wq, 0], uSigma: s3 }); eng.pass('blur', B3, { uTex: Q0, uDir: [0, 1 / Hq], uSigma: s3 });
    const s4 = Math.min(22, Math.max(2, 12 * relief * Math.min(1, k * 1.2)));
    eng.pass('blur', R0, { uTex: B3, uDir: [1 / Wr, 0], uSigma: s4 }); eng.pass('blur', B4, { uTex: R0, uDir: [0, 1 / Hr], uSigma: s4 });
    const foto = o.env === 'foto' && !!o.photo, out = o.out || eng.rt(RTN('mtO'), W, H);
    eng.pass('mat_shade', out, {
      uTex: o.base, uBack: o.back || o.base, uE: E, uB1: B1, uB2: B2, uB3: B3, uB4: B4, uS: [s1, s2, s3 * 4, s4 * 16], uEnv: foto ? null : envTex(eng, o.env && o.env !== 'foto' ? o.env : m.env), uPhoto: foto ? o.photo : null, uRes: [W, H],
      uA: [m.bands, m.contrast, m.hmix, m.metal], uB: [m.diff, m.specPow, m.spec, m.fres], uC: [m.refr * k, m.holo, m.grain, m.sat], uD: [m.gain * (chan === 'one' ? 0.4 : 1), m.tmin, m.glow, m.emb || 0], uP: [lichtLegacy ? -1 : (((+o.licht % 360) + 360) % 360) * Math.PI / 180, brush, 0, 0],
      uAmt: o.amt == null ? 1 : o.amt, uFoto: foto ? 1 : 0
    });
    return out;
  }

  /* ---------- Effekt "material" ---------- */
  const n = (k, label, min, max, step, def) => ({ k, label, min, max, step, def });
  const sel = (k, label, options, def) => ({ k, label, type: 'select', options, def });
  const envOptions = () => [['auto', 'Passend']].concat((D.GRADIENTS || []).map(g => [g[0], g[1]]), [['foto', 'Eigenes Foto']]);
  const envParam = sel('env', 'Umgebung', [['auto', 'Passend']], 'auto');
  Object.defineProperty(envParam, 'options', { enumerable: true, get: envOptions });
  if (!D.FX.some(f => f.id === 'material')) {
    D.FX.push({ id: 'material', label: 'Material', cat: 'Oberfläche', params: [
      sel('mat', 'Material', MAT_IDS.map(id => [id, MATERIALS[id].label]), 'chrom'),
      envParam,
      n('amt', 'Stärke', 0, 1, 0.01, 1),
      n('relief', 'Relief', 0.2, 2, 0.05, 1),
      n('licht', 'Lichtwinkel', 0, 360, 1, 127),
      n('buerste', 'Bürsten', 0, 1, 0.01, 0),
      sel('target', 'Ziel', [['auto', 'Automatisch'], ['linie', 'Linien'], ['motiv', 'Motiv'], ['bild', 'Bild']], 'auto')
    ] });
  }

  function hook(eng, e, f, next, c) {
    const p = e.p; if (!SH || !SH.mat_shade) return f;
    Stats.call++;
    const W = c.W, H = c.H, L = root.DotLinie && root.DotLinie.layer ? root.DotLinie.layer(c) : null;
    const hasMask = !!(c.R && eng.hasMask && eng.hasMask('subject'));
    const tgt = chooseTarget(p.target, { line: !!L, mask: hasMask });
    if (!tgt) return f;
    const o = { mat: p.mat, env: p.env === 'auto' ? null : p.env, amt: p.amt, relief: p.relief, licht: p.licht, buerste: p.buerste, W, H, k: c.k || 1, T: c.T, base: f, photo: c.img || c.base, back: tgt === 'bild' ? f : (c.img || f), out: next() };
    if (tgt === 'linie') { o.alpha = L.tex; o.chan = 'a'; }
    else if (tgt === 'motiv') {
      const mk = eng.maskRT(c.R, { src: 'subject', inv: false, soft: 0 }, W, H, c.k || 1, nm => c.T('mt' + nm));
      if (!mk) return f;
      o.alpha = mk; o.chan = 'r';
    } else { o.alpha = null; o.chan = 'one'; }
    return shade(eng, o);
  }
  root.DotFxExt = root.DotFxExt || {};
  root.DotFxExt.material = hook;

  /* ---------- Baukasten-Slot "Material" ---------- */
  const KIT = root.DotKit || (typeof require !== 'undefined' ? require('./kit.js') : null);
  const mk = o => ({ id: 'material', on: true, p: Object.assign(D.fxDefaults('material'), o) });
  /* Belegungen: am Testbild _test/img102.jpg angesehen und eingestellt (siehe UMBAU-PROTOKOLL, Stufe 6 C) */
  const PRESETS = [
    { id: 'chrom', label: 'Chrom', fx: [mk({ mat: 'chrom', env: 'chrome', amt: 1, relief: 1 })] },
    { id: 'gold', label: 'Gold', fx: [mk({ mat: 'gold', env: 'gold', amt: 1, relief: 1 })] },
    { id: 'glas', label: 'Glas', fx: [mk({ mat: 'glas', env: 'ocean', amt: 1, relief: 1 })] },
    { id: 'plastik', label: 'Plastik', fx: [mk({ mat: 'plastik', env: 'chrome', amt: 1, relief: 1 })] },
    { id: 'holo', label: 'Holo', fx: [mk({ mat: 'holo', env: 'iris', amt: 1, relief: 1 })] },
    { id: 'neon', label: 'Neon', fx: [mk({ mat: 'neon', env: 'neon', amt: 1, relief: 1 })] }
  ];
  if (KIT && KIT.ownFx) {
    KIT.ownFx('material', ['material']);
    KIT.addPresets('material', PRESETS.map(x => ({ id: x.id, label: x.label, patch: { fx: x.fx } })));
  }

  const API = { Stats, LICHT0, MATERIALS, MAT_IDS, PRESETS, chooseTarget, gradBytes, shade, envTex, matDef, gradIds };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotMaterial = API;
})(typeof self !== 'undefined' ? self : this);
