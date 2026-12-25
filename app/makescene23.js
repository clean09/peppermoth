'use strict';
/* i18n-done (Stufe 16): Szenennamen: Namen und Beschriftungen stehen als Daten (Schluessel) auf Deutsch, die Anzeige uebersetzt sie; englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16, Runde 11: Erzaehl-Storys mit der Motte als fester Figur (window.DotMakeScene23): Schneezaehler (makesnowcount.js), Lichtermotte (makemothlights.js).
   Harte Schnitte (7 bis 9 Einstellungen in 22 s), versteckt p.story = '1' spielt die Story (Laenge 22 s, danach harter Schnitt zurueck zum Anfang), ohne story ruhige 8-s-Schleife
   der ersten Einstellung; p.intro = '1' wie gehabt. Look wie Runde 10 (Zeichenfarbe Original, hue 0). */
(function (root) {
  const SC = root.DotMakeScene || (typeof require === 'function' ? require('./makescene.js') : null);
  const S16 = root.DotMakeScene16 || (typeof require === 'function' ? require('./makescene16.js') : null);
  const look = (a, g) => { const l = S16.look(a); if (g) Object.assign(l.fx[0].p, g); return l; };
  const NIGHT = { cell: 5, gamma: 0.3, lift: 0.5, hue: 0, black: 0.0, bold: 4, bgImg: 1 }, GL = { thr: 0.4, amt: 0.8 };
  const SCENES = [
    { id: 'schneezaehler', label: 'Schneezähler', sub: 'Motte · Laterne · Zählwerk · Schnee', kind: 'snowcount', fmt: 'story', ground: 'night', seed: 3, p: {}, look: look(NIGHT, GL) },
    { id: 'lichtermotte', label: 'Lichtermotte', sub: 'Motte · Schalter · Lichterketten · Schnee', kind: 'mothlights', fmt: 'story', ground: 'night', seed: 3, p: {}, look: look(NIGHT, GL) }
  ];
  const API = { SCENES, NIGHT, GL, STORY_S: 45 };
  if (SC && SC.add) SC.add(SCENES);
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.DotMakeScene23 = API;
})(typeof self !== 'undefined' ? self : this);
