/* easy.js - Karte "Regler" der Einfach-Ansicht (Stufe 13, U6).
   Einfach zeigt nur: Bild (Quelle), Stil (Bibliothek mit Vorschau), diese Karte mit hoechstens vier Reglern und dem Speichern.
   Alles andere (Baukasten, Mischpult, Wetter, Feinschliff, Plakat, Schrift-Textur ...) gibt es erst im Studio.
   Reine Ansicht: die Regler schreiben dieselben Pfade wie im Studio, der Zustand bleibt unveraendert.
   DotEasy.sliders(mode) -> Liste der Reglerbeschreibungen [pfad, name, min, max, schritt, optionen]
   DotEasy.build(p, C)   -> baut die Karte; C = { h, btn, slider, S(), EXP, exportImage } */
(function (root) {
  'use strict';
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B2: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);   /* i18n-done */
  const PX = ['style.px', tr('Pixelgröße'), 1, 24, 1, { def: 2, unit: ' px' }];
  /* der eine Hauptregler je Stil: Groesse der Zelle, des Punkts oder des Strichs */
  const SIZE = {
    raster: PX, ed: PX, none: PX,
    halftone: ['style.ht.cell', tr('Zellgröße'), 2, 60, 0.5, { def: 8, unit: ' px' }],
    sep: ['style.sep.cell', tr('Punktabstand'), 3, 40, 0.5, { def: 9, unit: ' px' }],
    ascii: ['style.ascii.cell', tr('Zellgröße'), 4, 48, 0.5, { def: 10, unit: ' px' }],
    contour: ['style.contour.width', tr('Strichstärke'), 0.2, 4, 0.05, { def: 1.2 }],
    mosaic: ['style.mosaic.cell', tr('Zellgröße'), 3, 80, 0.5, { def: 12, unit: ' px' }]
  };
  const COMMON = [
    ['adj.contrast', tr('Kontrast'), -100, 100, 1, { def: 0 }],
    ['adj.bright', tr('Helligkeit'), -100, 100, 1, { def: 0 }],
    ['macro.int', tr('Intensität'), 0, 1, 0.01, { def: 1, fmt: v => Math.round(v * 100) + ' %' }]   /* Stufe 14 C3: ganze Zahlen statt "1.00" */
  ];
  const MAX = 4;
  const isOriginal = S => S.style.mode === 'none' && !(S.fx && S.fx.length) && S.col.mode === 'original';
  function sliders(mode) { const s = SIZE[mode]; return (s ? [s] : []).concat(COMMON).slice(0, MAX); }
  function build(p, C) {
    const h = C.h, S = C.S();
    /* Leisten A: ein neues Bild startet unveraendert; solange kein Stil und kein Effekt gewaehlt ist, sagt die Karte das und zeigt den Weg zur Bibliothek */
    if (isOriginal(S) && C.openLibrary) p.append(h('p', { class: 'hint', text: tr('Das Bild ist unverändert. Ein Stil macht daraus Punkte, Pixel, Zeichen oder Linien.') }), h('div', { class: 'btns' }, C.btn(tr('Stil wählen'), C.openLibrary, 'small', tr('Zur Stil-Bibliothek: Looks, Rezepte und Voreinstellungen'))));
    sliders(S.style.mode).forEach(a => C.slider.apply(null, [p].concat(a)));
    const EXP = C.EXP, fmt = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': tr('Dateiformat') });
    [['png', 'PNG'], ['jpg', 'JPG'], ['webp', 'WebP']].forEach(f => {
      const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(EXP.fmt === f[0]), text: f[1] });
      b.onclick = () => { EXP.fmt = f[0]; fmt.querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', String(x === b))); };
      fmt.append(b);
    });
    /* Stufe 14 C3 (B1-21): Speichern bzw. Exportieren gibt es nur oben rechts; hier nur das Dateiformat dafuer */
    p.append(h('div', { class: 'row easy-save' }, h('label', { text: tr('Dateiformat') }), fmt),
      h('div', { class: 'btns' }, C.btn(tr('Alle Bausteine im Studio'), () => { const b = document.querySelector('#modeSw [data-mode="studio"]'); if (b) b.click(); }, 'small ghost', tr('Zum Studio wechseln: alle Karten, Effekte und Regler'))));
  }
  const API = { sliders, build, SIZE, COMMON, MAX, isOriginal };
  root.DotEasy = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
