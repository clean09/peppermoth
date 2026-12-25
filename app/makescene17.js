'use strict';
/* i18n-done (Stufe 16): Szenennamen: Namen und Beschriftungen stehen als Daten (Schluessel) auf Deutsch, die Anzeige uebersetzt sie; englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16, Runde 4: fuenf weitere ASCII-Szenen (window.DotMakeScene17) im Look der vier aus makescene16.js ("farbige Zeichen mit Leuchten"):
   Kamin (makefire.js), Kerze (makecandle.js), Schneekugel (makeglobe.js), Leuchtturm (makelight.js), Motte (makemoth.js). Haengen sich wie makescene16.js an DotMakeScene an.
   Schleife 8 s; mit p.loop = '12' laeuft jede Szene 12 s (dann look.anim.loop 12 mitgeben), mit p.intro = '1' bauen sich in den ersten 2 s die Zeichen auf (einmalig vor der Schleife). */
(function (root) {
  const SC = root.DotMakeScene || (typeof require === 'function' ? require('./makescene.js') : null);
  const S16 = root.DotMakeScene16 || (typeof require === 'function' ? require('./makescene16.js') : null);
  const look = S16.look;
  const SCENES = [
    { id: 'kamin', label: 'Kamin', sub: 'Feuer · Strümpfe · Funken', kind: 'fireplace', fmt: 'story', ground: 'night', seed: 3, p: {}, look: look() },
    { id: 'kerze', label: 'Kerze im Dunkeln', sub: 'Flamme · Wachs · Lichthof', kind: 'candle', fmt: 'story', ground: 'night', seed: 3, p: {}, look: look() },
    { id: 'schneekugel', label: 'Schneekugel', sub: 'Haus · Tannen · Schneegestöber', kind: 'snowglobe', fmt: 'story', ground: 'night', seed: 3, p: {}, look: look() },
    { id: 'leuchtturm', label: 'Leuchtturm', sub: 'Fels · Lichtkegel · Wellen', kind: 'lighthouse', fmt: 'story', ground: 'night', seed: 3, p: {}, look: look() },
    { id: 'motte', label: 'Motte am Licht', sub: 'Nachtfalter · Lampe · Staub', kind: 'mothlamp', fmt: 'story', ground: 'night', seed: 3, p: {}, look: look({ bgImg: 0.92 }) }
  ];
  const API = { SCENES };
  if (SC && SC.add) SC.add(SCENES);
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.DotMakeScene17 = API;
})(typeof self !== 'undefined' ? self : this);
