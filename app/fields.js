'use strict';
/* DOT LAB - Phase 5 I3: Steuerfelder statt fester Werte (window.DotFields).
   Zweite Modulationsart neben dem LFO: ein Regler bekommt statt eines festen Werts einen Wert je Bildpunkt,
   v = mix(von, bis, feld(uv)). Feldquellen: Helligkeit, Kante, Maske (Freistellen), Verlauf (Linie im Bild mit Winkel).
   Zustand (additiv, im bestehenden S.mod): S.mod[pfad] = { field:'edge'|'luma'|'mask'|'grad', lo, hi, amt, gain, soft, ang, inv }.
     lo = Wert bei Feld 0, hi = Wert bei Feld 1 (in Einheiten des Reglers), amt = Staerke (0 = Regler gilt, 1 = Feld bestimmt allein),
     zone = ID einer Zone (S.zones, Feldquelle 'zone': innen 1, aussen 0; Z2),
     gain = Kontrast des Felds, soft = Weichzeichnen bzw. Kantenbreite in Bildpunkten, ang = Winkel des Verlaufs in Grad, inv = umkehren.
   Aufgeloest wird im resolve() der App: attach() haengt die Angabe an den betroffenen Eintrag (S.style.fld bzw. fx[i].fld); der LFO-Teil
   von resolve() ueberspringt Felder. Ohne Feld laufen alle Shader mit denselben Werten wie zuvor (uFldOn = 0).
   Teil 1 (rein, ohne DOM/GL, per Node testbar): Ziele, Normalisierung, Verlauf, Kontrast/Umkehren.
   Teil 2 (Engine): E.fieldTex berechnet die Feldtextur nur bei Aenderung (Signatur), E.stageStyle / E.effect reichen sie an den Shader.
   Teil 3 (Browser): Oberflaeche fuer das Modulationsfenster. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B4: Node-Tests */
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const KINDS = [['luma', tr('Helligkeit')], ['edge', tr('Kante')], ['mask', tr('Maske')], ['grad', tr('Verlauf')], ['zone', tr('Zone')]];
  const KIND_ID = { luma: 0, edge: 1, mask: 2, grad: 3, zone: 5 };
  const ENDS = { luma: [tr('Dunkel'), tr('Hell')], edge: [tr('Flach'), tr('Kante')], mask: [tr('Hintergrund'), tr('Motiv')], grad: [tr('Anfang'), tr('Ende')], zone: [tr('Außerhalb'), tr('Innerhalb')] };
  const SOFT_MAX = 20, EDGE_SOFT = 6, GAIN_MIN = 0.25, GAIN_MAX = 4, EDGE_GAIN = 24;
  /* Regler, die je Bildpunkt wirken koennen. Stil: nur Rasterpunkt-Punktgroesse (Wert je Zelle, kein Gitter-Neuaufbau noetig).
     Effekte: Glueh-Staerke, Wellen-Amplitude, Farbsaum-Staerke, Filmkorn-Staerke. Passname = Shader, der den Wert je Bildpunkt liest. */
  const STYLE_FIELDS = { 'style.ht.dot': { key: 'ht.dot', pass: 'style' } };
  const FX_FIELDS = { glow: { param: 'amt', pass: 'fx_add' }, wave: { param: 'amp', pass: 'fx_wave' }, chroma: { param: 'amt', pass: 'fx_chroma' }, grain: { param: 'amt', pass: 'fx_grain' } };
  const FLD_PASSES = { style: 1, fx_add: 1, fx_wave: 1, fx_chroma: 1, fx_grain: 1 };
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);

  /* ---------- Teil 1 ---------- */
  const isField = m => !!m && isObj(m) && typeof m.field === 'string' && m.field in KIND_ID;
  /* Ziel eines Reglerpfads: { owner:'style', key, pass } | { owner:'fx', uid, param, pass, fxId } | null (nicht unterstuetzt).
     fxList = Effektliste (S.fx), um aus der Nummer die Effektart zu finden. */
  function target(path, fxList) {
    if (typeof path !== 'string') return null;
    if (STYLE_FIELDS[path]) return Object.assign({ owner: 'style' }, STYLE_FIELDS[path]);
    const m = /^fx#(\d+)\.(\w+)$/.exec(path);
    if (!m) return null;
    const e = (fxList || []).find(f => f && f.uid === +m[1]);
    const t = e && FX_FIELDS[e.id];
    return t && t.param === m[2] ? { owner: 'fx', uid: +m[1], param: t.param, pass: t.pass, fxId: e.id } : null;
  }
  const supported = (path, fxList) => !!target(path, fxList);
  /* Eintrag bereinigen (fehlende/kaputte Werte -> sinnvolle Standardwerte); info = { min, max } des Reglers */
  function normalize(m, info) {
    const mn = info ? info.min : 0, mx = info ? info.max : 1;
    const o = isObj(m) ? m : {};
    const f = o.field in KIND_ID ? o.field : 'edge';
    return Object.assign({
      field: f,
      lo: clamp(num(o.lo, mn), mn, mx), hi: clamp(num(o.hi, mx), mn, mx),
      amt: clamp(num(o.amt, 1), 0, 1), gain: clamp(num(o.gain, 1), GAIN_MIN, GAIN_MAX),
      soft: clamp(num(o.soft, o.field === 'edge' || o.field == null ? EDGE_SOFT : 0), 0, SOFT_MAX), ang: ((num(o.ang, 0) % 360) + 360) % 360, inv: !!o.inv
    }, f === 'zone' ? { zone: typeof o.zone === 'string' ? o.zone.slice(0, 12) : '' } : null);
  }
  /* Standardeintrag fuer einen Regler mit aktuellem Wert base: Von = aktueller Wert, Bis = nahe am unteren Ende (an Kanten kleiner) */
  function make(base, info, kind) {
    const mn = info.min, mx = info.max, span = mx - mn;
    let hi = mn + span * 0.15;
    if (Math.abs(base - hi) < span * 0.1) hi = mx - span * 0.15;
    const k = kind in KIND_ID ? kind : 'edge';
    return normalize({ field: k, lo: base, hi, amt: 1, gain: 1, soft: k === 'edge' ? EDGE_SOFT : 0, ang: 0, inv: false }, info);
  }
  /* Wirksame Endwerte unter Beruecksichtigung der Staerke: mix(base, lo|hi, amt) */
  function ends(spec) {
    const b = num(spec.base, spec.lo), a = clamp(num(spec.amt, 1), 0, 1);
    return a >= 1 ? [spec.lo, spec.hi] : [b + (spec.lo - b) * a, b + (spec.hi - b) * a];
  }
  /* Verlaufsfeld an Bildposition (u, v in 0..1, v nach oben wie in GL): 0 am Anfang, 1 am Ende; Winkel 0 = links nach rechts, 90 = oben nach unten */
  function gradValue(u, v, angDeg) {
    const a = angDeg * Math.PI / 180, dx = Math.cos(a), dy = -Math.sin(a);
    return clamp(0.5 + ((u - 0.5) * dx + (v - 0.5) * dy) / (Math.abs(dx) + Math.abs(dy)), 0, 1);
  }
  /* Kontrast um 0,5 und Umkehren, wie im Shader */
  const finish = (v, gain, inv) => { const x = clamp((v - 0.5) * gain + 0.5, 0, 1); return inv ? 1 - x : x; };
  /* Wert des Reglers an einer Stelle mit Feldwert f (0..1) */
  const valueAt = (spec, f) => { const e = ends(spec); return e[0] + (e[1] - e[0]) * f; };
  /* Eintrag fuer den Zustand R (von resolve): haengt die Angabe an Stil bzw. Effekt. Rueckgabe true, wenn angehaengt. */
  function attach(R, path, m, info, base) {
    const t = target(path, R && R.fx); if (!t || !isField(m)) return false;
    const spec = Object.assign(normalize(m, info), { base });
    if (t.owner === 'style') { if (!R.style) return false; R.style.fld = Object.assign({}, R.style.fld); R.style.fld[t.key] = spec; return true; }
    const e = (R.fx || []).find(f => f.uid === t.uid); if (!e) return false;
    e.fld = Object.assign({}, e.fld); e.fld[t.param] = spec; return true;
  }
  const label = kind => (KINDS.find(k => k[0] === kind) || KINDS[1])[1];
  // Kurztext fuer die Liste im Bewegungsbereich
  const summary = (m, fmt) => tr('Feld') + ' ' + label(m.field) + ' · ' + (fmt ? fmt(m.lo) + ' ' + tr('bis') + ' ' + fmt(m.hi) : '') + (m.inv ? ' · ' + tr('umgekehrt') : '') + ' · ' + Math.round(num(m.amt, 1) * 100) + '%';

  /* ---------- Teil 2: Engine ---------- */
  const SH = root.DotShaders;
  if (SH && SH._H) {
    SH.fld = SH._H + `
uniform sampler2D uTex; uniform vec2 uRes; uniform float uKind, uInv, uGain, uAng, uEdge;
void main(){
  float v;
  if (uKind < .5) v = lum(texture(uTex, vUv).rgb);
  else if (uKind < 1.5) { vec2 g = texture(uTex, vUv).rg; v = clamp(abs(g.x - g.y) * uEdge, 0., 1.); }
  else if (uKind < 2.5) v = texture(uTex, vUv).r;
  else if (uKind < 3.5) { float a = uAng; vec2 d = vec2(cos(a), -sin(a)); v = clamp(.5 + dot(vUv - .5, d) / (abs(d.x) + abs(d.y)), 0., 1.); }
  else v = texture(uTex, vUv).r;
  v = clamp((v - .5) * uGain + .5, 0., 1.);
  if (uInv > .5) v = 1. - v;
  o = vec4(v, v, v, 1.);
}`;
  }
  const DE = root.DotEngine && root.DotEngine.prototype;
  if (DE) {
    const E = DE;
    E.fldStats = { computed: 0, cached: 0 };
    let idN = 0; const ids = new WeakMap();
    const idOf = o => { if (!o) return 0; let i = ids.get(o); if (!i) { i = ++idN; ids.set(o, i); } return i; };
    // Quelle hat sich geaendert -> Feldtexturen aus Helligkeit/Kante sind veraltet
    ['setSource', 'setSource2', 'setSourceFloat'].forEach(n => {
      const f0 = E[n]; if (!f0) return;
      E[n] = function () { this.srcVer = (this.srcVer | 0) + 1; return f0.apply(this, arguments); };
    });
    const src0 = E.stageSource;
    E.stageSource = function (R, o) { this.fldO = o; return src0.apply(this, arguments); };
    /* Feldtextur fuer spec aus dem Bild img; c = { W, H, k, T, R }. Die Textur hat die Groesse des Bezugsbilds (W/k x H/k).
       Rueckgabe null, wenn das Feld nicht berechnet werden kann (Maske fehlt). Neu gerechnet wird nur, wenn sich die Signatur aendert. */
    E.fieldTex = function (spec, img, c, key) {
      const k = c.k || 1, FW = Math.max(1, Math.round(c.W / k)), FH = Math.max(1, Math.round(c.H / k)), kind = spec.field, R = c.R || {};
      const T = n => c.T('fld' + key + n), oname = T('o');
      let mk = null, zs = '';
      if (kind === 'zone') { if (!this.maskRT || !this.zoneAvail || !this.zoneAvail(spec.zone, R)) return null; zs = JSON.stringify([spec.zone, (R.zones || []).find(z => z.id === spec.zone) || 0, (this.masks && this.masks['z:' + spec.zone] && this.masks['z:' + spec.zone].ver) || 0, R.srcLum || 0]); }
      if (kind === 'mask') { mk = this.masks && this.masks.subject; if (!mk || !c.R || !c.R.frame) return null; }
      const vid = kind === 'luma' || kind === 'edge';
      const dyn = kind === 'zone' || vid && (!R.src || R.src.kind !== 'image' || (R.fluid && R.fluid.on) || (R.layers && R.layers.length));
      const lens = this.fldO && this.fldO.lens && this.fldO.lens.on ? this.fldO.lens : 0;
      const place = kind === 'grad' ? '' : kind === 'zone' ? zs + JSON.stringify(R.frame) : JSON.stringify([R.frame, R.fluid && R.fluid.on]);
      const body = vid ? JSON.stringify([R.adj, R.text && R.text.on ? R.text : 0, R.graph && R.graph.nodes ? R.graph.nodes.map(n => n.p) : 0, lens]) + '|' + (this.srcVer | 0) : '';
      const sig = [kind, spec.inv ? 1 : 0, spec.gain, spec.soft, spec.ang, FW, FH, kind === 'mask' ? idOf(mk.src) + ':' + mk.w + 'x' + mk.h : '', place, body].join('|');
      const out = this.rt(oname, FW, FH);
      this.fldC = this.fldC || {};
      const ent = this.fldC[oname];
      if (!dyn && ent && ent.sig === sig) { this.fldStats.cached++; return out; }
      this.fldStats.computed++;
      const soft = kind === 'grad' ? 0 : spec.soft, finalU = { uGain: spec.gain, uInv: spec.inv ? 1 : 0, uAng: spec.ang * Math.PI / 180, uEdge: EDGE_GAIN, uRes: [FW, FH] };
      const blurIt = (a, b, s) => { this.pass('blur', b, { uTex: a, uDir: [1 / FW, 0], uSigma: s }); this.pass('blur', a, { uTex: b, uDir: [0, 1 / FH], uSigma: s }); };
      if (kind === 'grad') this.pass('fld', out, Object.assign({ uKind: 3 }, finalU));
      else if (kind === 'edge') {
        const s1 = Math.max(0.8, soft * 0.5), e1 = this.rt(T('e1'), FW, FH), e2 = this.rt(T('e2'), FW, FH);
        this.pass('dog', e1, { uTex: img, uDir: [1 / FW, 0], uS1: s1, uS2: s1 * 1.6, uFirst: 1 });
        this.pass('dog', e2, { uTex: e1, uDir: [0, 1 / FH], uS1: s1, uS2: s1 * 1.6, uFirst: 0 });
        this.pass('fld', out, Object.assign({ uKind: 1 }, finalU, { uTex: e2 }));
      } else if (kind === 'zone') {
        const mr = this.maskRT(R, { src: spec.zone, inv: false, soft }, FW, FH, 1, n => T('m' + n));
        if (!mr) return null;
        this.pass('fld', out, Object.assign({ uKind: 2 }, finalU, { uTex: mr }));
      } else if (kind === 'mask') {
        const mr = this.maskRT ? this.maskRT(R, { src: 'subject', soft }, FW, FH, 1, n => T('m' + n)) : null;
        if (!mr) return null;
        this.pass('fld', out, Object.assign({ uKind: 2 }, finalU, { uTex: mr }));
      } else if (soft < 0.3) this.pass('fld', out, Object.assign({ uKind: 0 }, finalU, { uTex: img }));
      else {
        const a = this.rt(T('a'), FW, FH), b = this.rt(T('b'), FW, FH);
        this.pass('fld', a, { uKind: 0, uTex: img, uGain: 1, uInv: 0, uAng: 0, uEdge: EDGE_GAIN, uRes: [FW, FH] });
        blurIt(a, b, soft);
        this.pass('fld', out, Object.assign({ uKind: 4 }, finalU, { uTex: a }));
      }
      this.fldC[oname] = { sig };
      return out;
    };
    // Uniformen eines Passes ergaenzen, solange ein Feld aktiv ist (this._fldU = { pass, u })
    const pass0 = E.pass;
    E.pass = function (name, target, uni) {
      const f = this._fldU;
      if (f && f.pass === name) uni = Object.assign({}, uni, f.u);
      else if (FLD_PASSES[name] && uni.uFldOn === undefined) uni = Object.assign({}, uni, { uFldOn: 0 });   // Uniformen bleiben im Programm stehen: ohne Feld ausdruecklich aus
      return pass0.call(this, name, target, uni);
    };
    const fieldU = (spec, tex) => { const e = ends(spec); return { uFld: tex, uFldOn: 1, uFldLo: e[0], uFldHi: e[1] }; };
    const style0 = E.stageStyle;
    E.stageStyle = function (S, C, img, o, g) {
      const spec = S && S.mode === 'halftone' && S.fld && S.fld['ht.dot'];
      const tex = spec && g && g.T ? this.fieldTex(spec, img, { W: g.W, H: g.H, k: g.k, T: g.T, R: g.R }, 'S') : null;
      if (!tex) return style0.call(this, S, C, img, o, g);
      this._fldU = { pass: 'style', u: fieldU(spec, tex) };
      try { return style0.call(this, S, C, img, o, g); } finally { this._fldU = null; }
    };
    const effect0 = E.effect;
    E.effect = function (e, f, next, c) {
      const t = e && e.fld && FX_FIELDS[e.id], spec = t && e.fld[t.param];
      const tex = spec && c && c.img && c.T ? this.fieldTex(spec, c.img, { W: c.W, H: c.H, k: c.k, T: c.T, R: c.R }, 'F' + (e.uid != null ? e.uid : e.id)) : null;
      if (!tex) return effect0.call(this, e, f, next, c);
      this._fldU = { pass: t.pass, u: fieldU(spec, tex) };
      try { return effect0.call(this, e, f, next, c); } finally { this._fldU = null; }
    };
  }

  /* ---------- Teil 3: Oberflaeche ---------- */
  /* ctx = { h, fmt(v) }, m = Eintrag (S.mod[pfad]), info = { min, max, step }
     o = { changed(), rebuild(), hasMask(), cut() }; Rueckgabe: Liste von Elementen fuer das Modulationsfenster */
  let uidN = 0;
  function panel(ctx, m, info, o) {
    const h = ctx.h, id = 'fp' + (uidN++), out = [];
    const seg = h('div', { class: 'seg fld-kinds', role: 'radiogroup', 'aria-label': tr('Feldquelle') });
    KINDS.forEach(k => {
      const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(m.field === k[0]), text: k[1] });
      b.addEventListener('click', () => { if (m.field === k[0]) return; m.field = k[0]; m.soft = k[0] === 'edge' ? EDGE_SOFT : 0; if (k[0] === 'zone') { const zl = o.zones ? o.zones() : []; m.zone = m.zone || (zl[0] ? zl[0].id : ''); } o.changed(); o.rebuild(); });
      seg.append(b);
    });
    out.push(seg);
    const slider = (lab, key, min, max, step, fmt) => {
      const sid = id + key, cur = m[key];
      const inp = h('input', { type: 'range', id: sid, min, max, step, value: cur, 'aria-label': lab });
      const outp = h('output', { for: sid, text: fmt(cur) });
      inp.addEventListener('input', () => { m[key] = +inp.value; outp.textContent = fmt(+inp.value); o.changed(); });
      return h('div', { class: 'row' }, h('label', { for: sid, text: lab }), outp, h('div', { class: 'sl plain' }, inp));
    };
    if (m.field === 'zone') {
      const zl = o.zones ? o.zones() : [], zid = id + 'zone';
      if (!zl.length) out.push(h('p', { class: 'hint maskhint', role: 'status', text: tr('Erst eine Zone anlegen (Karte „Zonen“): Ohne Zone gilt der Wert des Reglers.') }));
      else {
        const sel = h('select', { id: zid, 'aria-label': tr('Zone') }); zl.forEach(z => sel.append(h('option', { value: z.id, text: z.name, selected: z.id === m.zone ? '' : null })));
        if (!zl.some(z => z.id === m.zone)) { m.zone = zl[0].id; sel.value = m.zone; o.changed(); }
        sel.addEventListener('change', () => { m.zone = sel.value; o.changed(); });
        out.push(h('div', { class: 'row' }, h('label', { for: zid, text: tr('Zone') }), sel));
      }
    }
    const e = ENDS[m.field] || ENDS.edge, f = ctx.fmt || (v => String(v));
    out.push(slider(tr('Wert bei „{n}“', { n: e[0] }), 'lo', info.min, info.max, info.step, f));
    out.push(slider(tr('Wert bei „{n}“', { n: e[1] }), 'hi', info.min, info.max, info.step, f));
    out.push(slider(tr('Stärke'), 'amt', 0, 1, 0.01, v => Math.round(v * 100) + '%'));
    out.push(slider(tr('Kontrast'), 'gain', GAIN_MIN, GAIN_MAX, 0.05, v => v.toFixed(2) + '×'));
    if (m.field === 'edge') out.push(slider(tr('Kantenbreite'), 'soft', 1, SOFT_MAX, 1, v => v + ' px'));
    else if (m.field === 'luma' || m.field === 'mask' || m.field === 'zone') out.push(slider(tr('Weicher Rand'), 'soft', 0, SOFT_MAX, 1, v => v + ' px'));
    if (m.field === 'grad') out.push(slider(tr('Winkel'), 'ang', 0, 359, 1, v => v + '°'));
    const iid = id + 'inv', inv = h('input', { type: 'checkbox', id: iid, checked: !!m.inv, role: 'switch' });
    inv.addEventListener('change', () => { m.inv = inv.checked; o.changed(); });
    out.push(h('div', { class: 'row inline tog' }, h('label', { for: iid, text: tr('Umkehren') }), inv));
    if (m.field === 'mask' && !o.hasMask()) {
      out.push(h('p', { class: 'hint maskhint', role: 'status', text: tr('Erst freistellen: Ohne Maske gilt der Wert des Reglers.') }));
      if (o.cut) out.push(h('div', { class: 'btns' }, ctx.btn([DotIcons.el('scissors', { size: 14 }), tr(' Motiv freistellen')], o.cut, 'small primary', tr('Maske aus dem Freistellen holen'))));
    }
    return out;
  }

  const API = { EDGE_SOFT, KINDS, KIND_ID, ENDS, SOFT_MAX, GAIN_MIN, GAIN_MAX, STYLE_FIELDS, FX_FIELDS, isField, target, supported, normalize, make, ends, gradValue, finish, valueAt, attach, label, summary, panel };
  root.DotFields = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : this);
