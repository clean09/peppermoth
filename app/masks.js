'use strict';
/* DOT LAB - Phase 4 F1: Masken pro Effekt und Stil (window.DotMasks).
   Eine Maske sagt, WO ein Effekt oder der Stil wirkt: "Alles" (keine Maske), "Nur Motiv", "Nur Hintergrund" oder (Stufe 8 Z1) eine Zone aus zones.js (src = Zonen-ID).
   Quelle der Maske ist das Freistellen (cutout.js): Bytefeld w*h, 255 = Motiv. Sie liegt im Koordinatensystem der Quelle und wird
   mit demselben Shader platziert wie die Quelle (Format, Zoom, Drehung, Spiegeln, Ausschnitt) - Maske und Bild bleiben deckungsgleich.
   Zustand (optional, fehlt = Alles): S.fx[i].mask und S.style.mask = { src:'subject'|Zonen-ID, inv:false, soft:0, str:1 }; str (Staerke 0..1) fehlt = 1.
   Teil 1 (rein, ohne DOM/GL, per Node testbar): Normalisierung, Modus, Pixelwandlung.
   Teil 2 (Engine): E.setMask / E.maskRT / E.maskedMix, E.effect und E.stageStyle werden um die Maske erweitert.
   Teil 3 (Browser): Chip "Wo?" aus zonesui.js (ohne dieses Modul die alte Auswahlzeile). */
(function (root) {
  /* i18n-done: MODES bleibt Deutsch (Quelle), die Anzeige uebersetzt mit tr() */
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B3: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);
  const SOFT_MAX = 20;                                   // weicher Rand in Pixeln (bei k = 1)
  const MODES = [['all', 'Alles'], ['subject', 'Nur Motiv'], ['bg', 'Nur Hintergrund']];
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);

  /* ---------- Teil 1 ---------- */
  function normalize(m) {
    if (!isObj(m)) return null;
    const soft = Math.min(SOFT_MAX, Math.max(0, +m.soft || 0));
    const o = { src: typeof m.src === 'string' && m.src ? m.src : 'subject', inv: !!m.inv, soft };
    if (m.str != null && +m.str < 1) o.str = Math.min(1, Math.max(0, +m.str || 0));   // Z1: Staerke 0..1; fehlt = 1 (wie bisher)
    return o;
  }
  const modeOf = m => (isObj(m) ? (m.inv ? 'bg' : 'subject') : 'all');
  // Modus setzen: "all" entfernt das Feld (altes Format), sonst wird die Maske angelegt/geaendert; Rand bleibt erhalten
  function setMode(owner, mode) {
    if (mode === 'all') { delete owner.mask; return owner; }
    const cur = normalize(owner.mask) || { src: 'subject', inv: false, soft: 0 };
    cur.inv = mode === 'bg';
    owner.mask = cur; return owner;
  }
  // Z1: Zone waehlen (src = 'subject' oder Zonen-ID), Umkehren, Staerke; Rand und Staerke bleiben erhalten
  function setSrc(owner, src, inv) { const cur = normalize(owner.mask) || { src: 'subject', inv: false, soft: 0 }; cur.src = src || 'subject'; cur.inv = !!inv; owner.mask = cur; return owner; }
  function setInv(owner, inv) { const m = normalize(owner.mask); if (!m) return owner; m.inv = !!inv; owner.mask = m; return owner; }
  function setStr(owner, v) { const m = normalize(owner.mask); if (!m) return owner; const x = Math.min(1, Math.max(0, +v)); if (x >= 1) delete m.str; else m.str = x; owner.mask = m; return owner; }
  function setSoft(owner, v) { const m = normalize(owner.mask); if (!m) return owner; m.soft = Math.min(SOFT_MAX, Math.max(0, +v || 0)); owner.mask = m; return owner; }
  // wirkt die Maske? (Angabe vorhanden UND Maskenbild geladen); sonst verhaelt sich "Nur Motiv" wie "Alles"
  const isActive = (m, hasMask) => !!normalize(m) && !!hasMask;
  // Gleitkomma-Sigma des weichen Rands fuer Ausgabebild mit Skalierung k (gedeckelt: Weichzeichner hat hoechstens 60 Taps je Seite)
  const softSigma = (m, k) => Math.min(24, (normalize(m) || { soft: 0 }).soft * (k || 1));
  // Maske (oben nach unten, 1 Byte je Punkt) -> RGBA-Graustufen, Zeilen gespiegelt (GL-Zeile 0 = unten wie bei der Quelle)
  function toRGBA(data, w, h) {
    const out = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      const src = (h - 1 - y) * w, dst = y * w * 4;
      for (let x = 0; x < w; x++) { const v = data[src + x], o = dst + x * 4; out[o] = v; out[o + 1] = v; out[o + 2] = v; out[o + 3] = 255; }
    }
    return out;
  }
  // Anteil Motivpunkte (>= 128), fuer Hinweise
  function coverage(data) { let c = 0; for (let i = 0; i < data.length; i++) if (data[i] >= 128) c++; return data.length ? c / data.length : 0; }
  // Kopie der Maske fuer die Projektdatei / aus der Projektdatei
  const packMask = mk => (mk && mk.data ? { bytes: mk.data, w: mk.w, h: mk.h } : null);
  const validMask = (bytes, w, h) => !!bytes && Number.isInteger(w) && Number.isInteger(h) && w > 0 && h > 0 && bytes.length === w * h;

  /* ---------- Teil 2: Engine ---------- */
  const DE = root.DotEngine && root.DotEngine.prototype;
  if (DE) {
    const E = DE;
    E.setMask = function (key, bytes, w, h) {
      const gl = this.gl; this.masks = this.masks || {};
      const old = this.masks[key];
      if (!bytes) { if (old) { gl.deleteTexture(old.tex); delete this.masks[key]; } return false; }
      if (!validMask(bytes, w, h)) return false;
      if (old && old.src === bytes && old.w === w && old.h === h) return true;
      const tex = old ? old.tex : gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, toRGBA(bytes, w, h));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.masks[key] = { tex, w, h, src: bytes };
      return true;
    };
    E.hasMask = function (key) { return !!(this.masks && this.masks[key || 'subject']); };
    // Textur einer Pixel-Maske (zones.js erweitert um Pixel-Zonen); null = keine
    E.maskTex = function (R, key) { return (this.masks && this.masks[key || 'subject']) || null; };
    // Gibt es die Maske der Verwendung spec? Sonst verhaelt sich die Verwendung wie "Ueberall"
    E.maskAvail = function (spec, R) { const k = spec.src || 'subject'; return !!this.maskTex(R, k) || !!(this.zoneAvail && this.zoneAvail(k, R)); };
    // Maske im Ausgaberaum (W x H): Pixel-Maske mit der Quelle-Platzierung wie stageSource, analytische Zone (zones.js) per eigenem Pass, danach optional weicher Rand
    E.maskRT = function (R, spec, W, H, k, T) {
      const m = this.maskTex(R, spec.src || 'subject');
      let a;
      if (m) {
        const F = R.frame, useMap = !!(this.fluid && R.fluid && R.fluid.on);
        a = this.rt((T)('mkA'), W, H);
        this.pass('place', a, { uSrc: m.tex, uSrc2: null, uMix: 0, uMap: useMap ? this.fluid.map[0] : null, uUseMap: useMap ? 1 : 0, uSrcSize: [m.w, m.h], uOut: [W, H],
          uZoom: F.zoom, uRot: F.rot * Math.PI / 180, uFit: F.fit === 'contain' ? 1 : 0, uOff: [F.ox, F.oy], uFlip: [F.flipX ? -1 : 1, F.flipY ? -1 : 1], uBg: [0, 0, 0] });
      } else a = this.maskAnalytic ? this.maskAnalytic(R, spec, W, H, T) : null;
      if (!a) return null;
      const s = softSigma(spec, k);
      if (s >= 0.3) {
        const b = this.rt((T)('mkB'), W, H);
        this.pass('blur', b, { uTex: a, uDir: [1 / W, 0], uSigma: s });
        this.pass('blur', a, { uTex: b, uDir: [0, 1 / H], uSigma: s });
      }
      return a;
    };
    // before/after durch die Maske mischen (innen after, aussen before; inv vertauscht; Staerke str 0..1, fehlt = 1); Ziel ist weder before noch after
    E.maskedMix = function (spec, before, after, c, name) {
      const W = c.W, H = c.H, T = c.T, R = c.R;
      if (!R || !before || !after || before === after) return after;
      const mk = this.maskRT(R, spec, W, H, c.k || 1, T); if (!mk) return after;
      const pool = [this.rt((T)(name + '0'), W, H, { mip: true }), this.rt((T)(name + '1'), W, H, { mip: true })];
      const d = pool[0] === before || pool[0] === after ? pool[1] : pool[0];
      this.pass('n_mix', d, { uTex: before, uB: after, uMask: mk, uHasMask: 1, uMaskInv: spec.inv ? 1 : 0, uMode: 0, uAmt: spec.str == null ? 1 : Math.min(1, Math.max(0, spec.str)), uRes: [W, H] });
      return d;
    };
    const effect0 = E.effect;
    E.effect = function (e, f, next, c) {
      const r = effect0.call(this, e, f, next, c);
      const m = e && e.mask;
      if (!m || !this.maskAvail(normalize(m), c.R)) return r;
      return this.maskedMix(normalize(m), f, r, c, 'fm');
    };
    const style0 = E.stageStyle;
    E.stageStyle = function (S, C, img, o, g) {
      const st = style0.call(this, S, C, img, o, g);
      const m = S && S.mask;
      if (!m || !g || !g.R || !this.maskAvail(normalize(m), g.R)) return st;
      const sty = this.maskedMix(normalize(m), img, st.sty, { W: g.W, H: g.H, T: g.T, R: g.R, k: g.k }, 'stm');
      return sty === st.sty ? st : Object.assign({}, st, { sty });
    };
  }

  /* ---------- Teil 3: Auswahlzeile ---------- */
  let uidN = 0;
  /* ctx = { h, btn }, owner = Objekt mit optionalem Feld mask (Effekt-Eintrag bzw. S.style),
     o = { has(): Maskenbild vorhanden?, changed(): neu rechnen, rebuild(): Karte neu aufbauen, cut(): Freistellen oeffnen } */
  function control(ctx, owner, o) {
    if (root.DotZonesUI && root.DotZonesUI.chip) return root.DotZonesUI.chip(ctx, owner, o);   // Z1: Chip "Wo?" (zonesui.js)
    const h = ctx.h, mode = modeOf(owner.mask), id = 'mk' + (uidN++);
    const sel = h('select', { id, 'aria-label': tr('Wirkt auf') }, MODES.map(m => h('option', { value: m[0], text: tr(m[1]) })));
    sel.value = mode;
    sel.addEventListener('change', () => { setMode(owner, sel.value); o.changed(); o.rebuild(); });
    const wrap = h('div', { class: 'maskrow' }, h('div', { class: 'row' }, h('label', { for: id, text: tr('Wirkt auf') }), sel));
    if (mode !== 'all') {
      const sid = id + 's', cur = normalize(owner.mask).soft;
      const inp = h('input', { type: 'range', id: sid, min: 0, max: SOFT_MAX, step: 1, value: cur, 'aria-label': tr('Weicher Rand der Maske') });
      const outp = h('output', { for: sid, text: cur + ' px' });
      const track = h('div', { class: 'sl' }, inp);
      const show = v => { outp.textContent = v + ' px'; track.style.setProperty('--pf', v / SOFT_MAX); };
      show(cur);
      inp.addEventListener('input', () => { const v = +inp.value; show(v); setSoft(owner, v); o.changed(); });
      if (window.DotNum) { DotNum.attach(outp, inp); DotNum.keys(inp); }
      wrap.append(h('div', { class: 'row sld' }, h('label', { for: sid, text: tr('Weicher Rand') }), outp, track));
      if (!o.has()) {
        wrap.append(h('p', { class: 'hint maskhint', role: 'status', text: tr('Erst freistellen: Ohne Maske wirkt „{modus}“ wie „{alles}“.', { modus: tr(mode === 'bg' ? 'Nur Hintergrund' : 'Nur Motiv'), alles: tr('Alles') }) }),
          h('div', { class: 'btns' }, ctx.btn([DotIcons.el('scissors', { size: 14 }), ' ' + tr('Motiv freistellen')], o.cut, 'small primary', tr('Maske aus dem Freistellen holen (Zauberstab, Lasso, Pinsel)'))));
      }
    }
    return wrap;
  }

  const API = { SOFT_MAX, MODES, normalize, modeOf, setMode, setSrc, setInv, setStr, setSoft, isActive, softSigma, toRGBA, coverage, packMask, validMask, control };
  root.DotMasks = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : this);
