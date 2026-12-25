'use strict';
/* DOT LAB - Stufe 12 F, W5: Effekt "vor dem Stil".
   Ein Effekt-Eintrag S.fx[i] darf das optionale Feld pre: true haben (fehlt = false, wie bisher). Ein solcher Effekt laeuft zwischen Bildkorrektur
   ("Anpassen") und Stil: der Stil sieht das schon weichgezeichnete, verzerrte oder gekornte Bild. Ohne Flag aendert sich nichts (pixelgleich).
   Nur Effekte, die auf einem Bild arbeiten, ohne vom Stil oder vom Vorbild abzuhaengen (Liste OK); alle anderen bieten den Schalter nicht an,
   ein altes Flag an ihnen wird ignoriert.
   Beide Wege nutzen dieselbe Reihenfolge: klassisch (engine.js stageLook ruft pre()/post()/preFx) und Kette (chain.js specOf ordnet die Knoten). */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B2: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);   /* i18n-done */
  const OK = { glow: 1, bokeh: 1, edge: 1, tone: 1, vignette: 1, hue: 1, thermal: 1, cvd: 1, chroma: 1, rgbsplit: 1, wave: 1, kaleido: 1, mirror: 1, scan: 1, crt: 1, vhs: 1,
    grain: 1, jpeg: 1, sort: 1, slice: 1, displace: 1, scanner: 1, static: 1, photocopy: 1, risograin: 1, warp: 1, polar: 1, tile: 1, posterize: 1, smear: 1, paper: 1, dots: 1, chrome: 1, holo: 1 };
  const can = id => !!OK[id];
  const isPre = e => !!e && e.pre === true && !!OK[e.id];
  /* die Effekte vor dem Stil (an, in Listenreihenfolge) bzw. die uebrigen; ohne Vor-Effekte gibt post() dieselbe Liste zurueck */
  const pre = list => (list || []).filter(e => isPre(e) && e.on !== false);
  const hasPre = list => (list || []).some(isPre);
  const post = list => (hasPre(list) ? list.filter(e => !isPre(e)) : list);

  const E = root.DotEngine && root.DotEngine.prototype;
  if (E) {
    /* die Vor-Effekte auf das Bild nach der Bildkorrektur anwenden; das Ergebnis geht (mit Mip-Kette) in den Stil */
    E.preFx = function (list, img, ctx) {
      const f = this.runFx(list, img, ctx);
      if (f && f.mip) this.mips(f);
      return f;
    };
  }
  const API = { OK, can, isPre, pre, post, hasPre, label: tr('Vor dem Stil') };
  root.DotFxPre = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : this);
