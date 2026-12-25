'use strict';
/* i18n-done (Stufe 16): Szenennamen: Namen und Beschriftungen stehen als Daten (Schluessel) auf Deutsch, die Anzeige uebersetzt sie; englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16, Runde 7: drei ASCII-Szenen als ganze Landschaften am Tag mit Jahreszeiten-Regler (window.DotMakeScene19) im Look aus makescene16.js:
   Seesteg (makepier.js), Hügel (makehill.js), Gartenfenster (makegarden.js). Haengen sich wie makescene18.js an DotMakeScene an. Schleife 8 s; p.loop = '12' (dann look.anim.loop 12
   mitgeben), p.intro = '1' (Aufbau in den ersten 2 s), p.seasonrun = '1' (Jahreszeit laeuft ueber die Schleife von 0 bis 3, dann nicht nahtlos). Regler season 0 bis 3. */
(function (root) {
  const SC = root.DotMakeScene || (typeof require === 'function' ? require('./makescene.js') : null);
  const S16 = root.DotMakeScene16 || (typeof require === 'function' ? require('./makescene16.js') : null);
  const look = (a, g) => { const l = S16.look(a); if (g) Object.assign(l.fx[0].p, g); return l; };   /* Tageslook: helle Zeichen auf Bildgrund, Gluehen nur leicht */
  const DAY = { cell: 5, gamma: 0.6, lift: 0.3, hue: 0, black: 0.0, bold: 4, bgImg: 1 };
  const SCENES = [
    { id: 'seesteg', label: 'Seesteg', sub: 'See · Steg · Boot · Jahreszeiten', kind: 'lakepier', fmt: 'story', ground: 'paper', seed: 3, p: {}, look: look(Object.assign({}, DAY, { lift: 0.34 }), { thr: 0.38, amt: 0.95 }) },
    { id: 'huegel', label: 'Hügel mit Baum', sub: 'Hügel · Baum · Wäscheleine · Jahreszeiten', kind: 'hill', fmt: 'story', ground: 'paper', seed: 3, p: {}, look: look(DAY, { thr: 0.4, amt: 0.9 }) },
    { id: 'gartenfenster', label: 'Gartenfenster', sub: 'Fenster · Vorhang · Garten · Jahreszeiten', kind: 'gardenwindow', fmt: 'story', ground: 'paper', seed: 3, p: {}, look: look(DAY, { thr: 0.4, amt: 0.9 }) }
  ];
  const API = { SCENES, DAY };
  if (SC && SC.add) SC.add(SCENES);
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.DotMakeScene19 = API;
})(typeof self !== 'undefined' ? self : this);
