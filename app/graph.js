/* DOT LAB - node graph: node types + graph renderer (Lab mode) */
(function (root) {
  'use strict';
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B2: Node-Tests */
  /* i18n-done: Knotentypen (Namen, Rubriken, Hinweise, Reglernamen) bleiben Deutsch (Quelle); lab.js uebersetzt sie beim Anzeigen, label() hier ebenfalls */
  const tr = (s, v) => globalThis.I18n.t(s, v);
  const SH = root.DotShaders, D = root.DotData, E = root.DotEngine.prototype;
  const D2R = Math.PI / 180;
  const hex = h => { const n = parseInt((h || '#000000').slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  const clone = o => JSON.parse(JSON.stringify(o));

  /* ---------- extra shaders owned by the graph ---------- */
  const H = SH._H;
  SH.n_feedback = H + `uniform sampler2D uTex, uPrev; uniform float uDecay, uZoom, uRot, uHue, uMode, uThr; uniform vec2 uShift;
vec3 hrot(vec3 c, float a){ const vec3 k = vec3(.57735); float ca = cos(a); return c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1. - ca); }
void main(){
  vec3 c = texture(uTex, vUv).rgb;
  vec2 p = (vUv - .5 - uShift) * rot(uRot) / uZoom + .5;
  vec3 pv = (p.x < 0. || p.y < 0. || p.x > 1. || p.y > 1.) ? vec3(0.) : hrot(texture(uPrev, p).rgb, uHue) * uDecay;
  vec3 r;
  if (uMode < .5) r = max(c, pv);                                  // trails
  else if (uMode < 1.5) r = mix(pv, c, smoothstep(uThr, uThr + .1, dot(c, vec3(.333)))); // key bright over feedback
  else r = 1. - (1. - c) * (1. - pv);                              // screen
  o = vec4(r, 1.);
}`;
  SH.n_blur = H + `uniform sampler2D uTex; uniform vec2 uDir; uniform float uSigma;
void main(){ float s = max(uSigma, .001); vec3 acc = vec3(0.); float w = 0.;
  for (int i = -12; i <= 12; i++){ float x = float(i); float g = exp(-x * x / (2. * s * s / 16.)); acc += texture(uTex, vUv + uDir * x * s / 4.).rgb * g; w += g; }
  o = vec4(acc / w, 1.); }`;
  SH.n_thumb = H + `uniform sampler2D uTex; void main(){ o = vec4(texture(uTex, vUv).rgb, 1.); }`;

  /* ---------- parameter schema helpers (same shape as D.FX params) ---------- */
  const n = (k, label, min, max, step, def) => ({ k, label, min, max, step, def });
  const sel = (k, label, options, def) => ({ k, label, type: 'select', options, def });
  const chk = (k, label, def) => ({ k, label, type: 'check', def });
  const col = (k, label, def) => ({ k, label, type: 'color', def });
  const txt = (k, label, def) => ({ k, label, type: 'text', def });
  const MIX_MODES = D.MIX_MODES; /* Quelle: D.BLEND_MODES (data.js) */
  const GRAD_OPTS = () => (D.GRADIENTS || []).map(g => [g[0], g[1]]);
  const gradOf = (key, custom) => key === 'custom' && custom ? custom : ((D.GRADIENTS || []).find(g => g[0] === key) || D.GRADIENTS[0])[2];
  const gradArr = cols => { const a = new Float32Array(24); cols.slice(0, 8).forEach((c, i) => a.set(hex(c), i * 3)); return a; };
  const defaultsOf = params => { const o = {}; params.forEach(q => { o[q.k] = clone(q.def); }); return o; };

  /* render helpers: every node owns its targets, named by tag */
  function tgt(eng, g, n, name, opt) { return eng.rt(g.T('n' + n.id + '_' + name), g.W, g.H, opt); }
  function blank(eng, g, n, rgb) { const d = tgt(eng, g, n, 'bl'); eng.pass('n_solid', d, { uMode: 0, uGrad: gradArr([rgb || '#000000']), uGN: 1 }); return d; }
  function mipCopy(eng, g, n, src) { const d = tgt(eng, g, n, 'mip', { mip: true }); eng.pass('copy', d, { uTex: src }); eng.mips(d); return d; }
  // canvas-drawn nodes (text / draw / shape): app supplies the canvas, we compose it over the input
  function canvasNode(eng, n, ins, g) {
    const fn = g.o.nodeCanvas || eng.nodeCanvasFn;
    const cv = fn ? fn(n, g.W, g.H, g.k, g.time) : null;
    const base = ins.in || blank(eng, g, n, n.p.bg || '#000000');
    if (!cv) return base;
    const key = 'ncv' + n.id;
    const tex = eng[key] && eng[key + 'v'] === cv._ver && eng[key + 'c'] === cv ? eng[key] : (eng[key + 'v'] = cv._ver, eng[key + 'c'] = cv, eng.overlayTex(cv, key));
    const d = tgt(eng, g, n, 'out');
    eng.pass('compose', d, { uTex: base, uOver: tex });
    return d;
  }

  /* ---------- node types ---------- */
  const T = {};
  // sources
  T.source = { label: 'Quelle', cat: 'Quellen', inputs: [], params: [], hint: 'Bild, Video oder Generator aus dem Studio (Tab 01)',
    run(eng, n, ins, g) { return eng.stageSource(g.R, g.o, g.W, g.H, s => g.T('n' + n.id + '_' + s), g.time); } };
  T.gen = { label: 'Fluid-Generator', cat: 'Quellen', inputs: [],
    params: [sel('type', 'Feld', D.GEN_TYPES || [['flow', 'Strömung']], 'flow'), sel('grad', 'Verlauf', GRAD_OPTS(), 'aurora'), n('zoom', 'Zoom', 0.2, 6, 0.01, 1), n('warp', 'Verwirbelung', 0, 2, 0.01, 0.6),
      n('speed', 'Tempo', 0, 3, 0.01, 0.5), n('detail', 'Detail', 1, 8, 1, 5), n('contrast', 'Kontrast', 0.3, 3, 0.01, 1.15), n('seed', 'Startwert', 0, 100, 1, 1), n('sym', 'Symmetrie', 0, 12, 1, 0)],
    run(eng, n, ins, g) {
      const G = Object.assign({}, g.R.gen, n.p, { colors: gradOf(n.p.grad), imgMix: 0, liquify: 0, mix2: 0, lens: 'none', finish: 'none', surf: 'none' });
      return eng.stageSource(g.R, g.o, g.W, g.H, s => g.T('n' + n.id + '_' + s), g.time, { gen: G });
    } };
  T.pattern = { label: 'Muster', cat: 'Quellen', inputs: [],
    get params() { return (root.DotPattern && root.DotPattern.PARAMS) || []; },
    run(eng, n, ins, g) {
      const P = n.p, types = (root.DotPattern && root.DotPattern.TYPES) || [], ti = Math.max(0, types.findIndex(t => t[0] === P.type));
      const d = tgt(eng, g, n, 'out');
      eng.pass('n_pattern', d, { uType: ti, uSeed: P.seed, uScale: P.scale, uDetail: P.detail, uSpeed: P.speed, uWarp: P.warp, uLine: P.line, uGlow: P.glow, uTime: g.time,
        uRes: [g.W, g.H], uColA: hex(P.colA), uColB: hex(P.colB), uColC: hex(P.colC) });
      return d;
    } };
  T.solid = { label: 'Farbe & Verlauf', cat: 'Quellen', inputs: [],
    params: [sel('mode', 'Art', [['0', 'Vollfarbe'], ['1', 'Linear'], ['2', 'Radial'], ['3', 'Konisch'], ['4', 'Raute']], '1'), sel('grad', 'Verlauf', GRAD_OPTS().concat([['custom', 'Eigene Farben']]), 'sunset'),
      col('c1', 'Farbe 1', '#ff3b1f'), col('c2', 'Farbe 2', '#ffe600'), col('c3', 'Farbe 3', '#00aeef'), n('ang', 'Winkel', 0, 360, 1, 90), n('scale', 'Skalierung', 0.2, 4, 0.01, 1),
      n('speed', 'Tempo', -2, 2, 0.01, 0), n('dither', 'Dithering', 0, 1, 0.01, 0)],
    run(eng, n, ins, g) {
      const P = n.p, cols = P.mode === '0' ? [P.c1] : gradOf(P.grad, [P.c1, P.c2, P.c3]), d = tgt(eng, g, n, 'out');
      eng.pass('n_solid', d, { uMode: +P.mode, uGrad: gradArr(cols), uGN: cols.length, uAng: P.ang * D2R, uCenter: [0.5, 0.5], uScale: P.scale, uTime: g.time, uSpeed: P.speed, uDither: P.dither, uRes: [g.W, g.H] });
      return d;
    } };
  T.media = { label: 'Medien-Ebene', cat: 'Quellen', inputs: ['in'], params: [sel('layer', 'Ebene', [], ''), sel('mode', 'Auf Eingang', [['over', 'Darüberlegen'], ['alone', 'Allein (schwarz)']], 'over')],
    hint: 'Nimmt eine Ebene aus dem Medien-Tab – mit Position, Maske, Keying und Schleife.',
    run(eng, n, ins, g) {
      const L = (g.R.layers || []).find(l => String(l.uid) === String(n.p.layer));
      const base = n.p.mode === 'alone' || !ins.in ? blank(eng, g, n) : ins.in;
      if (!L) return base;
      const R2 = Object.assign({}, g.R, { layers: [Object.assign({}, L, { on: true, role: 'top' })] });
      return eng.layers(R2, 'top', base, g.W, g.H, g.k, s => g.T('n' + n.id + '_' + s));
    } };
  T.text = { label: 'Text', cat: 'Gestalten', inputs: ['in'], canvas: true,
    params: [txt('text', 'Text', ''), sel('font', 'Schrift', [['Peppermoth Display', 'Display'], ['Segoe UI', 'System'], ['Peppermoth Mono', 'Mono'], ['Peppermoth Pixel', 'Pixel'], ['Impact', 'Impact'], ['Georgia', 'Serif']], 'Peppermoth Display'),
      sel('look', 'Stil', [['fill', 'Vollfarbe'], ['outline', 'Kontur'], ['chrome', 'Chrom'], ['stack', 'Gestapelt'], ['glitch', 'Zerschnitten'], ['wave', 'Welle'], ['acid', 'Acid-Verlauf'], ['sticker', 'Sticker']], 'chrome'),
      n('size', 'Größe', 0.02, 0.6, 0.005, 0.18), n('x', 'X', 0, 1, 0.005, 0.5), n('y', 'Y', 0, 1, 0.005, 0.5), n('rot', 'Drehung', -180, 180, 1, 0), n('track', 'Laufweite', -0.2, 0.6, 0.01, 0),
      n('lineh', 'Zeilenabstand', 0.6, 2, 0.01, 0.95), col('color', 'Farbe', '#efeae0'), col('color2', 'Akzent', '#ff3b1f'), n('amt', 'Effektstärke', 0, 1, 0.01, 0.5), n('anim', 'Bewegung', 0, 1, 0.01, 0), col('bg', 'Hintergrund (ohne Eingang)', '#141210')],
    run: canvasNode };
  T.draw = { label: 'Zeichnen', cat: 'Gestalten', inputs: ['in'], canvas: true, draw: true,
    get params() {
      const S = root.DotStrokes; if (!S) return [];
      return [sel('style', 'Linienstil', S.STYLES, 'cybersigil')].concat(S.PARAMS.common || []).concat([col('bg', 'Hintergrund (ohne Eingang)', '#0b0a12')]);
    },
    hint: 'Knoten auswählen, dann direkt auf der Bühne zeichnen. Der Stil generiert deine Linien neu.',
    run: canvasNode };
  T.shape = { label: 'Form', cat: 'Gestalten', inputs: ['in'], canvas: true,
    params: [sel('shape', 'Form', [['circle', 'Kreis'], ['ring', 'Ring'], ['poly', 'Vieleck'], ['star', 'Stern'], ['burst', 'Strahlen'], ['cross', 'Kreuz'], ['spiral', 'Spirale'], ['arch', 'Bogen'], ['blob', 'Blob'], ['sigil', 'Sigille']], 'star'),
      n('sides', 'Ecken', 3, 16, 1, 5), n('size', 'Größe', 0.02, 1, 0.005, 0.3), n('inner', 'Innenradius', 0.05, 1, 0.01, 0.45), n('x', 'X', 0, 1, 0.005, 0.5), n('y', 'Y', 0, 1, 0.005, 0.5),
      n('rot', 'Drehung', -180, 180, 1, 0), n('spin', 'Rotation (animiert)', -2, 2, 0.01, 0), n('count', 'Wiederholen', 1, 24, 1, 1), n('spread', 'Abstand', 0, 0.5, 0.005, 0.2),
      sel('fill', 'Füllung', [['fill', 'Gefüllt'], ['stroke', 'Kontur'], ['both', 'Beides'], ['dots', 'Punktiert']], 'fill'), n('line', 'Linienstärke', 0.5, 30, 0.5, 4),
      col('color', 'Farbe', '#ff3b1f'), col('color2', 'Kontur', '#efeae0'), col('bg', 'Hintergrund (ohne Eingang)', '#141210')],
    run: canvasNode };
  // processing
  T.adjust = { label: 'Anpassen', cat: 'Bearbeiten', inputs: ['in'],
    params: [n('exposure', 'Belichtung', -3, 3, 0.01, 0), n('contrast', 'Kontrast', -100, 100, 1, 0), n('bright', 'Helligkeit', -100, 100, 1, 0), n('gamma', 'Gamma', 0.2, 3, 0.01, 1),
      n('sat', 'Sättigung', 0, 3, 0.01, 1), n('vib', 'Dynamik', -1, 1, 0.01, 0), n('hue', 'Farbton', -180, 180, 1, 0), n('temp', 'Temperatur', -100, 100, 1, 0), n('tint', 'Tönung', -100, 100, 1, 0),
      n('blur', 'Weichzeichnen', 0, 30, 0.1, 0), n('sharp', 'Schärfen', 0, 3, 0.01, 0), sel('kuwa', 'Malfilter', [['off', 'Aus'], ['basic', 'Kuwahara'], ['aniso', 'Anisotrop']], 'off'), n('kuwaR', 'Malfilter-Radius', 2, 16, 1, 6), chk('invert', 'Invertieren', false)],
    run(eng, n, ins, g) {
      if (!ins.in) return null;
      const A = Object.assign({ black: 0, white: 255, cas: 0, kuwaHard: 8, kuwaQ: 8, kuwaAlpha: 1, kuwaZeta: 1 }, n.p);
      return eng.stageAdjust(A, ins.in, g.W, g.H, g.k, s => g.T('n' + n.id + '_' + s));
    } };
  T.style = { label: 'Stil', cat: 'Bearbeiten', inputs: ['in'], params: [], styleNode: true,
    hint: 'Dither, Halftone, ASCII, Mosaik, Kontur, Formen – wie im Studio, aber nur für diesen Zweig.',
    run(eng, n, ins, g) {
      if (!ins.in || !n.p.style) return ins.in || null;
      const T2 = s => g.T('n' + n.id + '_' + s), img = mipCopy(eng, g, n, ins.in);
      return eng.stageStyle(n.p.style, n.p.col, img, g.o, Object.assign({}, g, { T: T2 })).sty;
    } };
  T.studio = { label: 'Studio-Look', cat: 'Bearbeiten', inputs: ['in'], params: [],
    hint: 'Die komplette Einstellung aus dem Studio (Anpassen, Stil, Effekte, Ebenen) als ein Knoten.',
    run(eng, n, ins, g) {
      if (!ins.in) return null;
      return eng.stageLook(g.R, g.o, ins.in, Object.assign({}, g, { T: s => g.T('n' + n.id + '_' + s) })).f;
    } };
  T.look = { label: 'Look', cat: 'Bearbeiten', inputs: ['in'], params: [sel('look', 'Look', [], '0')],
    hint: 'Ein fertiger Look. „Aufbrechen“ zerlegt ihn in einzelne Knoten.',
    run(eng, n, ins, g) {
      if (!ins.in || !n._R) return ins.in || null;
      return eng.stageLook(n._R, g.o, ins.in, Object.assign({}, g, { T: s => g.T('n' + n.id + '_' + s), noLayers: true })).f;
    } };
  T.fx = { label: 'Effekt', cat: 'Effekte', inputs: ['in', 'orig'], params: [],
    run(eng, n, ins, g) {
      if (!ins.in) return null;
      const T2 = s => g.T('n' + n.id + '_' + s), img = ins.orig || ins.in;
      const e = { id: n.p.fx, on: true, p: n.p };
      return eng.runFx([e], ins.in, { W: g.W, H: g.H, k: g.k, time: g.time, base: img, img: mipCopy(eng, g, n, img), T: T2, overlay: g.o.overlay, geo: g.o.geo, R: g.R });
    } };
  T.gradmap = { label: 'Verlaufskarte', cat: 'Farbe', inputs: ['in'],
    params: [sel('grad', 'Verlauf', GRAD_OPTS().concat([['custom', 'Eigene Farben']]), 'sunset'), col('c1', 'Farbe 1', '#0b0a12'), col('c2', 'Farbe 2', '#ec008c'), col('c3', 'Farbe 3', '#ffe600'),
      n('amt', 'Stärke', 0, 1, 0.01, 1), n('off', 'Versatz', 0, 1, 0.01, 0), n('cycles', 'Wiederholungen', 0.25, 8, 0.05, 1), n('speed', 'Tempo', -2, 2, 0.01, 0), n('holo', 'Holo-Schimmer', 0, 1, 0.01, 0)],
    run(eng, n, ins, g) {
      if (!ins.in) return null;
      const P = n.p, cols = gradOf(P.grad, [P.c1, P.c2, P.c3]), d = tgt(eng, g, n, 'out');
      eng.pass('n_gradmap', d, { uTex: ins.in, uGrad: gradArr(cols), uGN: cols.length, uAmt: P.amt, uOff: P.off, uCycles: P.cycles, uSpeed: P.speed, uTime: g.time, uHolo: P.holo, uRes: [g.W, g.H] });
      return d;
    } };
  T.mix = { label: 'Mischen', cat: 'Kombinieren', inputs: ['a', 'b', 'mask'],
    params: [sel('mode', 'Modus', MIX_MODES, 'screen'), n('amt', 'Deckkraft', 0, 1, 0.01, 1), chk('inv', 'Maske umkehren', false)],
    run(eng, n, ins, g) {
      if (!ins.a && !ins.b) return null;
      if (!ins.a || !ins.b) return ins.a || ins.b;
      const d = tgt(eng, g, n, 'out');
      eng.pass('n_mix', d, { uTex: ins.a, uB: ins.b, uMask: ins.mask, uHasMask: ins.mask ? 1 : 0, uMaskInv: n.p.inv ? 1 : 0, uMode: Math.max(0, MIX_MODES.findIndex(m => m[0] === n.p.mode)), uAmt: n.p.amt, uRes: [g.W, g.H] });
      return d;
    } };
  T.transform = { label: 'Transformieren', cat: 'Kombinieren', inputs: ['in'],
    params: [n('x', 'Versatz X', -1, 1, 0.005, 0), n('y', 'Versatz Y', -1, 1, 0.005, 0), n('scale', 'Skalierung', 0.05, 8, 0.01, 1), n('rot', 'Drehung', -180, 180, 1, 0), n('spin', 'Rotation (animiert)', -2, 2, 0.01, 0),
      sel('tile', 'Rand', [['0', 'Leer'], ['1', 'Wiederholen'], ['2', 'Spiegeln']], '0'), col('bg', 'Randfarbe', '#000000')],
    run(eng, n, ins, g) {
      if (!ins.in) return null;
      const P = n.p, d = tgt(eng, g, n, 'out');
      eng.pass('n_transform', d, { uTex: ins.in, uOff: [P.x, P.y], uScale: P.scale, uRot: (P.rot + g.time * P.spin * 60) * D2R, uTile: +P.tile, uRes: [g.W, g.H], uBg: hex(P.bg) });
      return d;
    } };
  T.channel = { label: 'Maske & Kanal', cat: 'Kombinieren', inputs: ['in', 'b'],
    params: [sel('mode', 'Operation', [['0', 'Graustufen'], ['1', 'Schwelle (Maske)'], ['2', 'Invertieren'], ['3', 'Tontrennung'], ['4', 'Maske × Maske'], ['5', 'Kanten']], '1'),
      n('thr', 'Schwelle', 0, 1, 0.01, 0.5), n('soft', 'Weichheit', 0, 0.5, 0.005, 0.05), n('levels', 'Stufen', 2, 16, 1, 4)],
    run(eng, n, ins, g) {
      if (!ins.in) return null;
      const d = tgt(eng, g, n, 'out');
      eng.pass('n_channel', d, { uTex: ins.in, uB: ins.b || ins.in, uMode: +n.p.mode, uThr: n.p.thr, uSoft: n.p.soft, uLevels: n.p.levels, uRes: [g.W, g.H] });
      return d;
    } };
  T.blur = { label: 'Weichzeichnen', cat: 'Bearbeiten', inputs: ['in'], params: [n('rad', 'Radius', 0, 60, 0.5, 8), sel('dir', 'Richtung', [['both', 'Rund'], ['h', 'Horizontal'], ['v', 'Vertikal']], 'both')],
    run(eng, n, ins, g) {
      if (!ins.in) return null;
      const a = tgt(eng, g, n, 'b1'), b = tgt(eng, g, n, 'b2'), s = n.p.rad * g.k, dir = n.p.dir;
      let cur = ins.in;
      if (dir !== 'v') { eng.pass('n_blur', a, { uTex: cur, uDir: [1 / g.W, 0], uSigma: s }); cur = a; }
      if (dir !== 'h') { const t = cur === a ? b : a; eng.pass('n_blur', t, { uTex: cur, uDir: [0, 1 / g.H], uSigma: s }); cur = t; }
      return cur;
    } };
  T.feedback = { label: 'Rückkopplung', cat: 'Generativ', inputs: ['in'],
    params: [sel('mode', 'Art', [['0', 'Spuren'], ['1', 'Helles drüber'], ['2', 'Leuchten']], '0'), n('decay', 'Nachleuchten', 0, 1, 0.005, 0.92), n('zoom', 'Zoom', 0.9, 1.1, 0.001, 1.01),
      n('rot', 'Drehung', -5, 5, 0.05, 0.4), n('hue', 'Farbdrift', -0.3, 0.3, 0.005, 0.03), n('x', 'Drift X', -0.02, 0.02, 0.0005, 0), n('y', 'Drift Y', -0.02, 0.02, 0.0005, 0), n('thr', 'Schwelle', 0, 1, 0.01, 0.3)],
    hint: 'Das Bild fließt in sich selbst zurück: Tunnel, Spuren, Unendlichkeit. Läuft nur in Bewegung.',
    run(eng, n, ins, g) {
      if (!ins.in) return null;
      const key = 'n' + n.id + '_fbp', A = eng.rt(g.T(key + 'A'), g.W, g.H), B = eng.rt(g.T(key + 'B'), g.W, g.H);
      const NS = eng.nodeState || (eng.nodeState = {}), k2 = g.T(key), flip = (NS[k2] = (NS[k2] || 0) ^ 1), prev = flip ? A : B, d = flip ? B : A;
      eng.pass('n_feedback', d, { uTex: ins.in, uPrev: prev, uDecay: n.p.decay, uZoom: n.p.zoom, uRot: n.p.rot * D2R, uHue: n.p.hue, uMode: +n.p.mode, uThr: n.p.thr, uShift: [n.p.x, n.p.y] });
      return d;
    } };
  T.out = { label: 'Ausgabe', cat: 'Ausgabe', inputs: ['in'], params: [], single: true, run(eng, n, ins) { return ins.in; } };

  // one "fx" node per existing effect, so the palette lists every effect by name
  const NODES = {
    TYPES: T, MIX_MODES,
    fxList: () => D.FX,
    init(type, extra) {
      const def = T[type], p = defaultsOf(def.params || []);
      if (type === 'fx' && extra) Object.assign(p, D.fxDefaults(extra), { fx: extra });
      return p;
    },
    label(nd) { if (nd.type === 'fx') { const f = D.fxDef(nd.p.fx); return f ? tr(f.label) : tr('Effekt'); } return T[nd.type] ? tr(T[nd.type].label) : nd.type; },
    paramsOf(nd) { if (nd.type === 'fx') { const f = D.fxDef(nd.p.fx); return f ? f.params : []; } const d = T[nd.type]; return d ? d.params || [] : []; },
    inputsOf(nd) { const d = T[nd.type]; return d ? d.inputs : []; }
  };
  root.DotNodes = NODES;

  /* ---------- graph renderer ---------- */
  // easy-mode macros: one post pass over any result (chaos glitch, colour, overall intensity)
  E.macro = function (R, f, orig, c) {
    const M = R.macro; if (!M || !f) return f;
    const ch = +M.chaos || 0, hue = +M.hue || 0, sat = M.sat == null ? 1 : +M.sat, it = M.int == null ? 1 : +M.int;
    if (ch <= 0.001 && Math.abs(hue) < 0.5 && Math.abs(sat - 1) < 0.005 && it >= 0.999) return f;
    const T = s => c.T('mc' + s), list = [];
    if (ch > 0.001) list.push(
      { id: 'warp', on: true, p: { amt: ch * 0.35, scale: 1.6, speed: 0.4 } },
      { id: 'displace', on: true, p: { amt: ch * 70, block: 90 - ch * 50, rate: 2 + ch * 10, rgb: true, seed: 7 } },
      { id: 'rgbsplit', on: true, p: { amt: ch * 9, ang: 20, jit: ch * 0.6 } });
    if (Math.abs(hue) >= 0.5 || Math.abs(sat - 1) >= 0.005) list.push({ id: 'hue', on: true, p: { hue, sat, bri: 1 } });
    const D = root.DotData; if (D && D.fxDefaults) list.forEach(e => { e.p = Object.assign(D.fxDefaults(e.id), e.p); });
    let r = list.length ? this.runFx(list, f, { W: c.W, H: c.H, k: c.k, time: c.time, base: orig, img: orig, T, overlay: c.o.overlay, geo: c.o.geo, R }) : f;
    if (it < 0.999) { const d = this.rt(T('int'), c.W, c.H); this.pass('n_mix', d, { uTex: orig, uB: r, uMask: null, uHasMask: 0, uMaskInv: 0, uMode: 0, uAmt: Math.max(0, it), uRes: [c.W, c.H] }); r = d; }
    return r;
  };
  E.renderGraph = function (R, o) {
    const G = R.graph, k = o.k || 1, RW = o.ref[0], RH = o.ref[1];
    const W = Math.max(1, Math.round(RW * k)), H = Math.max(1, Math.round(RH * k));
    const tag = (o.tag || '') + 'g';
    const g = { W, H, k, RW, RH, time: o.time || 0, o, R, T: s => tag + s, ch: { chain: !!G.chain } };   // ch: Zwischenstand der Studio-Kette (T6)
    const byId = {}; G.nodes.forEach(nd => { byId[nd.id] = nd; });
    const memo = {}, busy = {};
    const evalNode = id => {
      if (id in memo) return memo[id];
      const nd = byId[id]; if (!nd || busy[id]) return null;
      busy[id] = 1;
      const def = T[nd.type], ins = {};
      for (const port of (def ? def.inputs : [])) { const s = nd.in && nd.in[port]; ins[port] = s != null ? evalNode(s) : null; }
      let r = null;
      if (!def) r = null;
      else if (nd.bypass) r = ins[def.inputs[0]] || null;
      else { const ER = this.nodeErr || (this.nodeErr = {}); try { r = def.run(this, nd, ins, g); if (!o.tag) ER[nd.id] = null; } catch (e) { ER[nd.id] = e.message; r = ins[def.inputs[0]] || null; } }
      memo[id] = r; busy[id] = 0;
      return r;
    };
    const outNode = G.nodes.find(nd => nd.type === 'out');
    const viewId = o.view != null && byId[o.view] ? o.view : null;
    let f = viewId != null ? evalNode(viewId) : outNode ? evalNode(outNode.id) : null;
    if (!f) { f = this.rt(g.T('empty'), W, H); this.pass('n_solid', f, { uMode: 0, uGrad: gradArr(['#0b0a12']), uGN: 1 }); }
    if (o.toScreen) G.nodes.forEach(nd => { if (!(nd.id in memo)) evalNode(nd.id); });   // loose nodes still get live thumbnails
    this.graphMemo = memo;
    if (G.chain && viewId == null && g.ch.fxctx && g.ch.fxctx.prevUsed && !g.ch.prevDone) { g.ch.prevDone = true; this.pass('copy', this.rt((o.tag || '') + 'prev', W, H), { uTex: f }); }   // Echo: Kette ohne Text/Ebenen
    if (viewId == null && this.impStage) { const fi = this.impStage(f, { W, H, k, T: G.chain ? (s => (o.tag || '') + 'im' + s) : g.T, time: g.time, R, o, baseOrig: G.chain && g.ch.baseOrig ? g.ch.baseOrig : f }); if (fi) f = fi; }   /* Stufe 10 A: Haken fuer C (wandernde Zone), wie in E.render */
    if (viewId == null) f = this.macro(R, f, G.chain && g.ch.baseOrig ? g.ch.baseOrig : f, { W, H, k, time: g.time, T: G.chain ? (s => (o.tag || '') + 'mc' + s) : g.T, o });
    if (o.toScreen) {
      if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
      const src = G.chain && g.ch.baseOrig || Object.values(memo).find(t => t && G.nodes.some(nd => nd.type === 'source' && memo[nd.id] === t));
      this.pass('final', null, { uTex: f, uOrig: o.cmp || src || f, uSplit: o.split == null ? -1 : o.split });
      this.last = { out: f, W, H };
    }
    return { out: f, W, H, LW: g.ch.LW || W, LH: g.ch.LH || H };
  };
  // small preview of a node's last result (for thumbnails in the editor)
  E.nodeThumb = function (id, w, h) {
    const t = this.graphMemo && this.graphMemo[id]; if (!t) return null;
    if (t.mip) this.mips(t);
    const r = this.rt('thumb_' + w + 'x' + h, w, h);
    this.pass('n_thumb', r, { uTex: t });
    return this.read(r);
  };
  // free render targets of removed nodes
  E.dropNodeTargets = function (id) {
    const gl = this.gl, re = new RegExp('g(n' + id + '_|ncv' + id + ')');
    for (const key in this.rts) if (re.test(key)) { const r = this.rts[key]; gl.deleteTexture(r.tex); gl.deleteFramebuffer(r.fb); delete this.rts[key]; }
    if (this['ncv' + id]) { gl.deleteTexture(this['ncv' + id]); delete this['ncv' + id]; }
  };
})(typeof self !== 'undefined' ? self : this);
