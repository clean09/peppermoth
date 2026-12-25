'use strict';
/* DOT LAB - Stufe 12 F, J10: Abnutzung als ein Regler.
   S.macro.wear (0..1) legt am Ende der Effektkette virtuelle Effekte an: Ausbleichen (Farbrotation mit weniger Saettigung), Farbversatz (RGB-Versatz),
   Knicke und Kratzer (Knitterpapier), Kompressionsrisse (JPEG-Glitch, erst ab etwa 40 %) und Korn. resolve() in app.js haengt sie an die Kopie R.fx;
   die Effektliste des Nutzers (S.fx) bleibt unveraendert. 0 = keine virtuellen Effekte = pixelgleich. Alles zeitdeterministisch (Startwerte fest, kein Wechsel). */
(function (root) {
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const ramp = (w, a, b) => clamp((w - a) / (b - a), 0, 1);
  const UID0 = 900001;   /* oberhalb aller Nutzer-Kennungen; chain.js bildet daraus Knoten-Nummern 100 + uid */
  function effects(w) {
    w = clamp(+w || 0, 0, 1); if (w < 0.004) return [];
    const D = root.DotData, L = [];
    const add = (id, p) => L.push({ uid: UID0 + L.length, id, on: true, virtual: true, p: Object.assign(D.fxDefaults(id), p) });
    add('hue', { hue: 0, sat: 1 - 0.55 * w, bri: 1 + 0.07 * w });                                                    /* Ausbleichen */
    if (w > 0.12) add('rgbsplit', { amt: 0.4 + 3.6 * ramp(w, 0.12, 1), ang: 20, jit: 0 });                            /* Versatz */
    if (w > 0.1) add('paper', { amt: 0.15 + 0.6 * ramp(w, 0.1, 1), scale: 7, ang: 135, ink: 0 });                            /* Knicke, Kratzer */
    if (w > 0.4) add('jpeg', { block: 16, amt: 0.02 + 0.1 * ramp(w, 0.4, 1), shift: 0.35, q: Math.round(14 - 6 * ramp(w, 0.4, 1)), rate: 0, seed: 3 });   /* Risse */
    add('grain', { amt: 0.03 + 0.2 * w * w + 0.05 * w, size: 1.5, color: false });                                                   /* Korn */
    return L;
  }
  const API = { effects, UID0 };
  root.DotWear = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : this);
