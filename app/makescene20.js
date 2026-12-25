'use strict';
/* i18n-done (Stufe 16): Szenennamen: Namen und Beschriftungen stehen als Daten (Schluessel) auf Deutsch, die Anzeige uebersetzt sie; englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16, Runde 8: aufwendige Winter-Szenen mit Ablauf (window.DotMakeScene20) im Look aus makescene16.js:
   Weihnachtsmarkt (makemarket.js), spaeter Winterdorf und Silvester. Haengen sich wie makescene19.js an DotMakeScene an. Schleife 8 s; versteckt p.loop = '12'
   (dann look.anim.loop 12 mitgeben), p.intro = '1' (Aufbau in den ersten 2 s) und p.story = '1' (einmalige Geschichte ueber 20 s, t 0 bis 20; danach bleibt der Endzustand als Schleife).
   Ohne story laeuft die Schleife im Endzustand der Geschichte. */
(function (root) {
  const SC = root.DotMakeScene || (typeof require === 'function' ? require('./makescene.js') : null);
  const S16 = root.DotMakeScene16 || (typeof require === 'function' ? require('./makescene16.js') : null);
  const look = (a, g) => { const l = S16.look(a); if (g) Object.assign(l.fx[0].p, g); return l; };
  const NIGHT = { cell: 5.5, gamma: 0.5, lift: 0.36, hue: 0.3, black: 0.0, bold: 3.6, bgImg: 1 };
  const SCENES = [
    { id: 'weihnachtsmarkt', label: 'Weihnachtsmarkt', sub: 'Markt · Baum · Riesenrad · Schneefall', kind: 'xmasmarket', fmt: 'story', ground: 'night', seed: 3, p: {}, look: look(NIGHT, { thr: 0.5, amt: 0.9 }) }
    ,{ id: 'winterdorf', label: 'Winterdorf', sub: 'Dorf · Teich · Zug · Polarlicht', kind: 'wintervillage', fmt: 'story', ground: 'night', seed: 3, p: {}, look: look(Object.assign({}, NIGHT, { lift: 0.46, gamma: 0.45 }), { thr: 0.4, amt: 1.0 }) }
    ,{ id: 'silvester', label: 'Silvester', sub: 'Stadt · Fluss · Uhrturm · Feuerwerk', kind: 'newyear', fmt: 'story', ground: 'night', seed: 3, p: {}, look: look(Object.assign({}, NIGHT, { gamma: 0.35, lift: 0.5 }), { thr: 0.6, amt: 0.6 }) }
  ];
  const API = { SCENES, NIGHT, STORY_S: 20 };
  if (SC && SC.add) SC.add(SCENES);
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.DotMakeScene20 = API;
})(typeof self !== 'undefined' ? self : this);
