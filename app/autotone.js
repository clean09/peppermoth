'use strict';
/* DOT LAB - Stufe 12 G, W3: Auto-Tonwert (window.DotTone).
   Dunkle oder flaue Fotos lassen Halftone, ASCII und Co. fast schwarz oder grau aussehen, weil nur Kontrast fehlt. Der Knopf "Auto-Tonwert" (Karte Bild, Gruppe Licht)
   liest das Bild verkleinert (128 px), bildet das Helligkeits-Histogramm und setzt Schwarzpunkt (1. Perzentil), Weißpunkt (99. Perzentil) und Gamma
   (Median nach dem Strecken auf Mittelgrau). Nur diese drei Regler ändern sich; ein Verlaufseintrag.
   Teil 1 ist rein (Node-Test tests/autotone.test.js), Teil 2 liest das Bild im Browser. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B2: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);   /* i18n-done */
  const SIZE = 128;
  const LIM = { black: [0, 200], white: [55, 255], gamma: [0.3, 3] };   /* Regler-Bereiche in app.js (adj.black, adj.white, adj.gamma) */

  /* ---------- Teil 1: rein ---------- */
  /* Helligkeits-Histogramm (256 Stufen, Rec.709 auf den kodierten Werten wie der Shader) aus RGBA-Bytes; durchsichtige Punkte (Alpha < 8) zählen nicht */
  function histogram(rgba) {
    const h = new Uint32Array(256);
    for (let i = 0; i < rgba.length; i += 4) { if (rgba[i + 3] < 8) continue; h[Math.min(255, Math.round(0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2]))]++; }
    return h;
  }
  /* Perzentil p (0..1) als Wert 0..255 (linear zwischen den Stufen) */
  function percentile(h, p) {
    let n = 0; for (let i = 0; i < 256; i++) n += h[i];
    if (!n) return 0;
    const t = p * n; let c = 0;
    for (let i = 0; i < 256; i++) { if (c + h[i] >= t) return i + (h[i] ? (t - c) / h[i] : 0) - 0.5; c += h[i]; }
    return 255;
  }
  const clamp = (v, r) => Math.min(r[1], Math.max(r[0], v));
  /* Schwarz-/Weißpunkt/Gamma aus dem Histogramm; null, wenn das Bild fast einfarbig ist */
  function autoLevels(h) {
    const lo = Math.max(0, percentile(h, 0.01)), hi = Math.min(255, percentile(h, 0.99));
    if (hi - lo < 24) return null;
    const black = Math.round(clamp(lo, LIM.black)); let white = Math.round(clamp(hi, LIM.white));
    if (white - black < 40) white = Math.min(LIM.white[1], black + 40);
    /* Median nach dem Strecken (Shader: (c - black) / (white - black), dann pow(c, 1 / gamma)); Ziel Mittelgrau */
    const med = percentile(h, 0.5), m = Math.min(0.98, Math.max(0.02, (med - black) / (white - black)));
    const gamma = +clamp(Math.log(m) / Math.log(0.5), [0.6, 2.2]).toFixed(2);
    return { black, white, gamma: clamp(gamma, LIM.gamma) };
  }
  const API = { SIZE, LIM, histogram, percentile, autoLevels };

  /* ---------- Teil 2: Browser ---------- */
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    /* RGBA des Bildes auf 128 px */
    API.read = function (el, w, h) {
      const s = SIZE / Math.max(w, h), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s));
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(el, 0, 0, c.width, c.height);
      return x.getImageData(0, 0, c.width, c.height).data;
    };
    /* ctx = { S: () => S, src: () => ({el, w, h, kind}), commit, invalidate, refresh, toast } */
    API.apply = function (ctx) {
      const si = ctx.src(), S = ctx.S();
      if (!si || !si.el || S.src.kind === 'gen') { ctx.toast(tr('Auto-Tonwert braucht ein Bild oder Video als Quelle.'), true); return null; }
      let r; try { r = autoLevels(histogram(API.read(si.el, si.w, si.h))); } catch (e) { ctx.toast(tr('Auto-Tonwert: Bild nicht lesbar.'), true); return null; }
      if (!r) { ctx.toast(tr('Auto-Tonwert: Das Bild hat kaum Helligkeitsunterschiede.'), true); return null; }
      ctx.commit();
      S.adj.black = r.black; S.adj.white = r.white; S.adj.gamma = r.gamma;
      ctx.invalidate(); ctx.commit(); ctx.refresh(['img']);
      ctx.toast(tr('Auto-Tonwert: Schwarz {schwarz}, Weiß {weiss}, Gamma {gamma} – Strg+Z macht es rückgängig', { schwarz: r.black, weiss: r.white, gamma: String(r.gamma).replace('.', globalThis.I18n.decimal) }));
      return r;
    };
    API.actions = function (DL) {
      return [{ label: 'Auto-Tonwert', hint: 'Bild',   /* Bezeichnungen der Palette-Eintraege bleiben Deutsch, palette.js uebersetzt sie */ keys: 'auto tonwert kontrast dunkel hell schwarzpunkt weisspunkt gamma ausgleich', run: () => DL.autoTone() }];
    };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotTone = API;
  if (typeof window !== 'undefined') window.DotTone = API;
})(typeof self !== 'undefined' ? self : this);
