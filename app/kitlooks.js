'use strict';
/* DOT LAB - Stufe 6 H: Looks als Baukasten-Kombinationen (D.KIT_LOOKS).
   Jeder Look hat statt "s" das Feld "kit" (Belegungs-IDs je Fach, siehe kit.js / DotKit.presets) und wird von library.js per DotKit.compose zum Zustand.
   Sie liegen bewusst NICHT in D.LOOKS: die 37 alten Looks, ihre Reihenfolge und ihre Bildvergleichswerte (f13/k3) bleiben unveraendert.
   Optional je Look: "adj" (Teilzustand der Bildkorrektur, wird nach compose daruebergelegt; nur Feinschliff), "needs: 'motiv'" (S7: wirkt am besten mit freigestelltem Motiv, Etikett „bringt dein Foto mit“). */
(function (root) {
  /* i18n-done: Look-Namen bleiben Deutsch (Quelle und Schluessel); die Anzeige uebersetzt (library.js, lab.js, palette.js), Englisch steht in lang/en-g2.js */
  let D = root.DotData; if (!D && typeof require !== 'undefined') D = require('./data.js').DotData;
  if (!D) return;
  /* Alle Kombinationen sind am Testbild _test/img102.jpg angesehen und ohne Feinschliff-Patch gebaut: nur Belegungs-IDs (Stufe 6 H). */
  const LOOKS = [
    { name: 'Cyber-Sigil', kit: { bild: 'ascii-diffusor', linie: 'sigil', material: 'chrom', schrift: 'chrom-titel' } },
    { name: 'Y2K-Fenster', kit: { bild: '15-bit-konsole', farbe: 'vapor', aufbau: 'fenster', linie: 'funkeln', material: 'holo' } },
    { name: 'Siebdruck-Collage', kit: { bild: 'siebdruck-duo', farbe: 'riso', aufbau: 'collage', schrift: 'echo-stapel' } },
    { name: 'Swiss-Raster', adj: { bright: 40, gamma: 1.8 }, kit: { bild: 'zeitung', aufbau: 'raster', schrift: 'system-etikett' } },   /* adj: Feinschliff (Stufe 6 I), das Testbild ist dunkel, das Zeitungsraster sonst fast schwarz */
    { name: 'Gold-Tribal', kit: { bild: 'kupferstich', linie: 'tribal-klingen', material: 'gold', aufbau: 'werkrahmen' } },
    { name: 'Neon-Schaltkreis', kit: { bild: '15-bit-konsole', farbe: 'phosphor', linie: 'schaltkreis', material: 'neon' } },
    { name: 'Tusche-Falter', needs: 'motiv', kit: { bild: 'tusche', linie: 'schmetterlinge', material: 'plastik' } }   /* Falter nur ausserhalb des Motivs: ohne Freistell-Maske verteilen sie sich ueber das ganze Bild */
    ,
    /* Stufe 7 E: Wuchs-Looks (Linie = Wuchs-Belegung, jede Variante waechst anders; "Neu wachsen" im Fach Linie). Am Testbild mit zwei Startwerten angesehen. */
    { name: 'Jugendstil-Ranke', kit: { bild: 'aquarell', linie: 'rankenwuchs', aufbau: 'werkrahmen' } },
    { name: 'Gold-Filigran', kit: { bild: 'kupferstich', linie: 'filigran-rosette', material: 'gold' } },
    { name: 'Tusche-Geäst', kit: { bild: 'tusche', linie: 'geaest', schrift: 'system-etikett' } },
    { name: 'Strömungs-Gravur', kit: { bild: 'aquarell', linie: 'stroemungs-gravur', aufbau: 'werkrahmen' } },
    { name: 'Neon-Leiterbahnen', kit: { bild: 'led-wand', linie: 'leiterbahnen', schrift: 'system-etikett' } },
    { name: 'Chrom-Dornen', kit: { bild: 'cmyk-poster', linie: 'dornenkrone', material: 'chrom' } }
  ];
  D.KIT_LOOKS = LOOKS;
  if (typeof module !== 'undefined' && module.exports) module.exports = LOOKS;
})(typeof self !== 'undefined' ? self : this);
