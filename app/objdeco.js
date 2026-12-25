'use strict';
/* DOT LAB - Stufe 8 B2: Schatten, Kontur und Leuchtrand eines Objekts (window.DotObjDeco).
   Feld L.deco = null | { shadow?, outline?, glow? }. Ein fehlendes Feld heisst: aus. Ohne L.deco (oder leer) rechnet nichts mit, das Bild bleibt pixelgleich.
     shadow:  { dx, dy, blur, op, col }   Versatz und Unschaerfe in Bildpunkten (der Vorschau-Groesse, Exporte skalieren mit); blur 0 = harter Versatz-Schatten
     outline: { w, col }                  Kontur ausserhalb des Umrisses, Breite in Bildpunkten
     glow:    { r, op, col }              weicher Leuchtrand, Weite in Bildpunkten
   Quelle ist Alpha x Form des Objekts (nach eigenem Look, vor Deckkraft); alles liegt unter dem Objekt und folgt dessen Umriss, die Deckkraft des Objekts gilt mit.
   Wirkt bei Objekten mit eigenem Look und bei "Bleibt wie es ist" (Rolle 'top'); ein Objekt, das mit dem Projekt-Look geht, hat keinen eigenen Umriss.
   Teil 1 (rein): Normalisieren, Vorgaben, Grenzen. Teil 2: Shader und E.objDeco (aufgerufen von E.objRender in objects.js), Bedienelemente fuer die Ebenen-Karte. */
(function (root) {
  /* i18n-done */
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B3: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const num = (v, d) => (Number.isFinite(+v) && v !== null && v !== '' ? +v : d);
  const hex = (v, d) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : d);

  const RANGE = { dx: [-120, 120], dy: [-120, 120], blur: [0, 80], op: [0, 1], w: [0.5, 40], r: [1, 100] };
  const DEF = {
    shadow: { dx: 8, dy: 12, blur: 16, op: 0.55, col: '#141210' },
    outline: { w: 4, col: '#efeae0' },
    glow: { r: 18, op: 0.9, col: '#ffe600' }
  };
  const KINDS = ['shadow', 'outline', 'glow'];

  function normShadow(s) { if (!isObj(s)) return null; const d = DEF.shadow; return { dx: clamp(num(s.dx, d.dx), RANGE.dx[0], RANGE.dx[1]), dy: clamp(num(s.dy, d.dy), RANGE.dy[0], RANGE.dy[1]), blur: clamp(num(s.blur, d.blur), RANGE.blur[0], RANGE.blur[1]), op: clamp(num(s.op, d.op), 0, 1), col: hex(s.col, d.col) }; }
  function normOutline(s) { if (!isObj(s)) return null; const d = DEF.outline; return { w: clamp(num(s.w, d.w), RANGE.w[0], RANGE.w[1]), col: hex(s.col, d.col) }; }
  function normGlow(s) { if (!isObj(s)) return null; const d = DEF.glow; return { r: clamp(num(s.r, d.r), RANGE.r[0], RANGE.r[1]), op: clamp(num(s.op, d.op), 0, 1), col: hex(s.col, d.col) }; }
  // vollstaendig und begrenzt; null, wenn nichts an ist
  function normalize(d) {
    if (!isObj(d)) return null;
    const o = {}; const s = normShadow(d.shadow), l = normOutline(d.outline), g = normGlow(d.glow);
    if (s) o.shadow = s; if (l) o.outline = l; if (g) o.glow = g;
    return Object.keys(o).length ? o : null;
  }
  const has = L => !!L && L.role === 'top' && L.on !== false && !!normalize(L.deco);
  // ein-/ausschalten: legt die Vorgabe an bzw. entfernt das Feld (L.deco wird null, wenn nichts mehr an ist)
  function toggle(L, kind) {
    if (KINDS.indexOf(kind) < 0) return false;
    const d = isObj(L.deco) ? L.deco : (L.deco = {});
    if (isObj(d[kind])) delete d[kind]; else d[kind] = JSON.parse(JSON.stringify(DEF[kind]));
    if (!Object.keys(d).length) L.deco = null;
    return !!(L.deco && L.deco[kind]);
  }
  // harter Versatz-Schatten bzw. weicher Schatten als Voreinstellung
  function shadowStyle(L, hard) {
    const d = isObj(L.deco) ? L.deco : (L.deco = {}), s = isObj(d.shadow) ? d.shadow : (d.shadow = JSON.parse(JSON.stringify(DEF.shadow)));
    if (hard) { s.blur = 0; s.op = 1; s.dx = Math.abs(s.dx) < 3 ? 8 : s.dx; s.dy = Math.abs(s.dy) < 3 ? 8 : s.dy; } else { s.blur = DEF.shadow.blur; s.op = DEF.shadow.op; }
    return s;
  }
  const API = { RANGE, DEF, KINDS, normalize, has, toggle, shadowStyle };

  /* ---------- Teil 2: Engine ---------- */
  const SH = root.DotShaders, DE = root.DotEngine && root.DotEngine.prototype;
  if (SH && SH._H && DE && DE.objRender) {
    const H = SH._H;
    // Alpha (A.a) in einer Richtung weichzeichnen (Gauss, 25 Taps); uOff verschiebt die Abtastung (Schattenversatz in Pixeln)
    SH.objblur = H + `
uniform sampler2D uTex; uniform vec2 uRes, uDir, uOff; uniform float uRad;
void main(){
  vec2 px = 1. / uRes, uv = vUv - uOff * px;
  if (uRad < .5) { o = vec4(0., 0., 0., texture(uTex, uv).a); return; }
  float s = uRad * .5, st = s / 4., acc = 0., wsum = 0.;
  for (int i = -12; i <= 12; i++) { float d = float(i) * st, w = exp(-.5 * d * d / (s * s)); acc += w * texture(uTex, uv + uDir * px * d).a; wsum += w; }
  o = vec4(0., 0., 0., acc / wsum);
}`;
    // Umriss: Alpha weiten (Maximum auf Ringen) fuer die Kontur
    SH.objring = H + `
uniform sampler2D uTex; uniform vec2 uRes; uniform float uRad;
void main(){
  vec2 px = 1. / uRes; float m = texture(uTex, vUv).a;
  for (int r = 1; r <= 3; r++) { float rr = uRad * float(r) / 3.;
    for (int i = 0; i < 24; i++) { float a = float(i) * .261799; m = max(m, texture(uTex, vUv + vec2(cos(a), sin(a)) * px * rr).a); } }
  o = vec4(0., 0., 0., m);
}`;
    // Farbe mit Maske (uM.a) unter das Objekt legen; uSub schneidet das Objekt selbst aus (Kontur), uMode 1 = Aufhellen (Leuchtrand)
    SH.objpaint = H + `
uniform sampler2D uTex, uM, uA; uniform vec3 uCol; uniform float uAmt, uSub, uMode;
void main(){
  vec3 base = texture(uTex, vUv).rgb; float m = texture(uM, vUv).a;
  if (uSub > .5) m *= 1. - texture(uA, vUv).a;
  m = clamp(m * uAmt, 0., 1.);
  vec3 c = uMode > .5 ? 1. - (1. - base) * (1. - uCol) : uCol;
  o = vec4(mix(base, c, m), 1.);
}`;
    const hx = s => { const n = parseInt(s.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
    // Deko unter das Objekt legen: f bleibt unberuehrt, Rueckgabe ist die neue Textur. A = Objekt allein (Farbe + Alpha, Alpha enthaelt Form).
    DE.objDeco = function (L, f, A, W, H2, k, T2) {
      const dc = normalize(L.deco); if (!dc) return f;
      const op = L.opacity == null ? 1 : L.opacity, tg = [this.rt(T2('dc0'), W, H2), this.rt(T2('dc1'), W, H2)];
      let n = 0, cur = f;
      const dest = () => tg[n++ & 1];
      const blur = (rad, ox, oy) => {
        const bh = this.rt(T2('bh'), W, H2), bv = this.rt(T2('bv'), W, H2);
        this.pass('objblur', bh, { uTex: A, uRes: [W, H2], uDir: [1, 0], uOff: [0, 0], uRad: rad });
        this.pass('objblur', bv, { uTex: bh, uRes: [W, H2], uDir: [0, 1], uOff: [ox, oy], uRad: rad });
        return bv;
      };
      const paint = (m, col, amt, sub, mode) => { const d = dest(); this.pass('objpaint', d, { uTex: cur, uM: m, uA: A, uCol: hx(col), uAmt: amt, uSub: sub ? 1 : 0, uMode: mode || 0 }); cur = d; };
      if (dc.shadow) { const s = dc.shadow; paint(blur(s.blur * k, s.dx * k, -s.dy * k), s.col, s.op * op, false); }
      if (dc.glow) { const g = dc.glow; paint(blur(g.r * k, 0, 0), g.col, Math.min(1, g.op * 1.6) * op, false, 1); }
      if (dc.outline) { const o = dc.outline, ring = this.rt(T2('rg'), W, H2); this.pass('objring', ring, { uTex: A, uRes: [W, H2], uRad: Math.max(0.5, o.w * k) }); paint(ring, o.col, op, true); }
      return cur;
    };
  }

  /* ---------- Teil 3: Bedienelemente (Karte "Ebenen", Abschnitt der gewaehlten Ebene) ---------- */
  // c: { p, L, group, slider, color, h, btn, change(fn), refresh }
  function build(c) {
    const L = c.L, P = 'ly#' + L.uid + '.deco.', on = k => !!(isObj(L.deco) && isObj(L.deco[k]));
    const g = c.group(c.p, tr('Schatten & Kontur'), !!normalize(L.deco), tr('Schatten, Kontur und Leuchtrand folgen dem Umriss des Objekts'));
    const row = (k, label, tip) => {
      const b = c.h('button', { type: 'button', class: 'btn small' + (on(k) ? ' primary' : ''), 'aria-pressed': String(on(k)), title: tip, text: label });
      b.addEventListener('click', () => c.change(() => { toggle(L, k); })); return b;
    };
    g.append(c.h('div', { class: 'btns' }, row('shadow', tr('Schatten'), tr('Weicher Schatten hinter dem Objekt')), row('outline', tr('Kontur'), tr('Linie um den Umriss')), row('glow', tr('Leuchtrand'), tr('Weicher heller Schein um das Objekt'))));
    if (!on('shadow') && !on('outline') && !on('glow')) { g.append(c.h('p', { class: 'hint', text: tr('Alles aus: das Objekt bleibt wie es ist.') })); return; }
    if (on('shadow')) {
      g.append(c.h('div', { class: 'btns' }, c.btn(tr('Weich'), () => c.change(() => { shadowStyle(L, false); }), 'small ghost', tr('Weicher Schatten')), c.btn(tr('Hart'), () => c.change(() => { shadowStyle(L, true); }), 'small ghost', tr('Harter Versatz-Schatten ohne Unschärfe'))));
      c.slider(g, P + 'shadow.dx', tr('Schatten: nach rechts'), RANGE.dx[0], RANGE.dx[1], 1, { def: DEF.shadow.dx });
      c.slider(g, P + 'shadow.dy', tr('Schatten: nach unten'), RANGE.dy[0], RANGE.dy[1], 1, { def: DEF.shadow.dy });
      c.slider(g, P + 'shadow.blur', tr('Schatten: Unschärfe'), RANGE.blur[0], RANGE.blur[1], 1, { def: DEF.shadow.blur });
      c.slider(g, P + 'shadow.op', tr('Schatten: Deckkraft'), 0, 1, 0.01, { def: DEF.shadow.op });
      c.color(g, P + 'shadow.col', tr('Schatten: Farbe'));
    }
    if (on('outline')) {
      c.slider(g, P + 'outline.w', tr('Kontur: Breite'), RANGE.w[0], RANGE.w[1], 0.5, { def: DEF.outline.w });
      c.color(g, P + 'outline.col', tr('Kontur: Farbe'));
    }
    if (on('glow')) {
      c.slider(g, P + 'glow.r', tr('Leuchtrand: Weite'), RANGE.r[0], RANGE.r[1], 1, { def: DEF.glow.r });
      c.slider(g, P + 'glow.op', tr('Leuchtrand: Stärke'), 0, 1, 0.01, { def: DEF.glow.op });
      c.color(g, P + 'glow.col', tr('Leuchtrand: Farbe'));
    }
  }
  API.build = build;

  root.DotObjDeco = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : this);
