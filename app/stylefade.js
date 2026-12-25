'use strict';
/* DOT LAB - Phase 4 F2: Stilwechsel ueberblenden (Engine-Haken).
   resolve() in app.js setzt R.xfade = { amt, from } nur im Uebergangsfenster eines Stil-Schluessels (style.mode).
   E.render ruft dann renderFade: der neue und der alte Zustand werden getrennt gerechnet (eigene Ziel-Namen)
   und mit dem vorhandenen Shader n_mix (uAmt = Fortschritt) gemischt. Ohne R.xfade bleibt alles unveraendert.
   Stufe 14 M2: Misch-Feld mit mehreren Looks (F.nest): Das Mittel mehrerer verschieden gezeichneter Bilder (Raster, Linien, Flaechen) hat weniger Kontrast und
   Saettigung als die Einzelbilder und wirkt grau. Nach der letzten Mischung hebt ein Durchlauf des Bildkorrektur-Shaders den Kontrast wieder an (restoreGain,
   aus den Gewichten) um das mittlere Hell des Ergebnisses an. Das Mittel jedes Looks wird kurz gemessen (zwei Verkleinerungen, wenige hundert Pixel zurueckgelesen,
   hoechstens alle 0,8 s je Look), damit die Helligkeit gleich bleibt. Eine einzelne Ecke (Gewicht 1) bleibt pixelgleich. */
(function (root) {
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const RHO = 0.25, GMAX = 1.6;   /* RHO: angenommene Aehnlichkeit der Einzelbilder (gemessen an 40 Mischungen: 0 bis 0,5, Mittel 0,25) */
  /* Gewichte der Looks einer verschachtelten Mischung (R.xfade.nest): letzter Eintrag = Anteil der aeussersten Ebene */
  function nestWeights(R) {
    if (!(R && R.xfade && R.xfade.nest)) return [1];
    const a = clamp(+R.xfade.amt || 0, 0, 1);
    return nestWeights(R.xfade.from).map(x => x * (1 - a)).concat([a]);
  }
  /* Kontrastgewinn nach der Mischung: 1 bei einem Look, steigt mit der Streuung der Gewichte (gleiche Gewichte = groesster Verlust) */
  function restoreGain(w) {
    const s2 = w.reduce((a, x) => a + x * x, 0);
    return s2 >= 0.9995 ? 1 : Math.min(GMAX, 1 / Math.sqrt(s2 + RHO * (1 - s2)));
  }
  /* Werte fuer den Bildkorrektur-Shader (shaders.js adjust): Kontrast um den Drehpunkt mu (mittleres Hell 0..1); die Saettigung waechst mit dem Kontrast (Kanalwerte werden mitgestreckt).
     Der Shader rechnet erst + uBright, dann (c - 0,5) * uCon + 0,5; fuer (c - mu) * g + mu ist uBright = (mu - 0,5) * (1 - g) / g. */
  function restoreUniforms(g, mu) {
    const p = mu == null || !(mu >= 0 && mu <= 1) ? 0.5 : mu;
    return { uExp: 0, uBright: ((p - 0.5) * (1 - g)) / g, uCon: g, uGam: 1, uSat: 1, uVib: 0, uHue: 0, uTemp: 0, uTint: 0, uInv: 0, uBlack: 0, uWhite: 1 };
  }
  const API = { nestWeights, restoreGain, restoreUniforms, RHO, GMAX };
  root.DotStyleFade = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  const Eng = root.DotEngine; if (!Eng) return;
  const E = Eng.prototype;
  /* mittleres Hell (0..1) eines Ergebnisbilds: zweimal durch 'down' (6 x 6 Mittel) verkleinert, dann ausgelesen; der Mittelwert bleibt dabei erhalten. Ergebnis je Schluessel 0,8 s gemerkt. */
  E.fadeMean = function (rt, key) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now(), C = this._fdMean || (this._fdMean = {}), k = key + ':' + rt.w + 'x' + rt.h, c = C[k];
    if (c && now - c.t < 800) return c.v;
    let src = rt, w = rt.w, h = rt.h, n = 0;
    while ((w > 24 || h > 24) && n < 3) { const nw = Math.max(1, Math.ceil(w / 6)), nh = Math.max(1, Math.ceil(h / 6)), d = this.rt(key + 'q' + n, nw, nh); this.pass('down', d, { uTex: src, uSrcPx: [1 / w, 1 / h], uBlock: 6 }); src = d; w = nw; h = nh; n++; }
    const px = this.read(src); let s = 0; for (let i = 0; i < px.length; i += 4) s += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
    const v = s / (px.length / 4) / 255; C[k] = { t: now, v }; return v;
  };
  E.renderFade = function (R, o) {
    const F = R.xfade, tag = o.tag || '', amt = Math.min(1, Math.max(0, +F.amt || 0));
    const base = { toScreen: false, split: null, cmp: null, noFade: true };
    /* Stufe 13 F2: F.nest (Misch-Feld mit 3-4 Looks, mixn.js): der alte Zustand traegt selbst ein xfade und wird verschachtelt gerechnet; sonst wie bisher ohne */
    const ra = this.render(F.nest ? Object.assign({}, F.from) : Object.assign({}, F.from, { xfade: null }), Object.assign({}, o, base, { tag: tag + 'fdA', noFade: !(F.nest && F.from.xfade), mixInner: !!F.nest }));   // alter Zustand
    const rb = this.render(Object.assign({}, R, { xfade: null }), Object.assign({}, o, base, { tag: tag + 'fdB' }));        // neuer Zustand
    const W = rb.W, H = rb.H;
    let d = this.rt(tag + 'fdM', W, H), mu = null;
    this.pass('n_mix', d, { uTex: ra.out, uB: rb.out, uMask: null, uHasMask: 0, uMaskInv: 0, uMode: 0, uAmt: amt, uRes: [W, H] });
    if (F.nest) {   /* Stufe 14 M2: mittleres Hell der Mischung = gewichtetes Mittel der Looks; die aeusserste Ebene hebt Kontrast und Saettigung an */
      const mb = this.fadeMean(rb.out, tag + 'fdB'), ma = ra.mu != null ? ra.mu : this.fadeMean(ra.out, tag + 'fdA');
      mu = (1 - amt) * ma + amt * mb;
      if (!o.mixInner) {
        const g = restoreGain(nestWeights(R));
        if (g > 1.001) { const d2 = this.rt(tag + 'fdG', W, H); this.pass('adjust', d2, Object.assign({ uTex: d }, restoreUniforms(g, mu))); d = d2; }
      }
    }
    if (o.toScreen) {
      if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
      this.pass('final', null, { uTex: d, uOrig: o.cmp || d, uSplit: o.split == null ? -1 : o.split });
      this.last = { out: d, W, H };
    }
    return { out: d, W, H, LW: rb.LW, LH: rb.LH, mu };
  };
})(typeof window !== 'undefined' ? window : globalThis);
