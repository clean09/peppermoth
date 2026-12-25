'use strict';
/* DOT LAB - Stufe 12 F, W1: sichtbare Startwerte beim Hinzufuegen eines Effekts.
   Manche Standardwerte (D.fxDefaults, data.js) zeigen beim Hinzufuegen fast nichts: Kantenleuchten, Chromatische Aberration, Welle, Bokeh ohne Tilt.
   Nur beim Hinzufuegen (Menue "+ Baustein", Befehlspalette) nimmt der neue Effekt die Werte aus START; sie ueberschreiben einzelne Standardwerte.
   Unveraendert bleiben D.fxDefaults selbst, Looks, Rezepte, gespeicherte Staende und Baselines (alle lesen die Standardwerte). Die Werte sind am Testbild
   (_test/img102.jpg) gemessen: mittlere Abweichung zum Bild ohne Effekt vorher/nachher in _test/stufe12/F/fxmeasure-*.json. */
(function (root) {
  const START = {
    glow: { thr: 0.45, amt: 1.4, rad: 12 },
    bokeh: { rad: 12, tilt: 3 },
    edge: { thr: 0.05, amt: 2 },
    chroma: { amt: 0.035 },
    rgbsplit: { amt: 9 },
    wave: { amp: 0.018, freq: 7 },
    pixel: { size: 6 },
    slice: { amt: 0.14, dens: 0.5 },
    sweep: { width: 0.22, amt: 1, disp: 1 },
    curtain: { len: 260, thr: 0.06 },
    displace: { amt: 55, block: 50 },
    scanner: { amt: 0.8, rows: 50 },
    starglint: { thr: 0.55, amt: 1.2, len: 90 }
  };
  /* Parameter eines neu hinzugefuegten Effekts: Standardwerte, einzelne durch START ersetzt */
  const params = id => { const p = root.DotData.fxDefaults(id); return START[id] ? Object.assign(p, START[id]) : p; };
  const API = { START, params };
  root.DotFxStart = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : this);
