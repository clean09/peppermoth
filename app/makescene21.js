'use strict';
/* i18n-done (Stufe 16): Szenennamen: Namen und Beschriftungen stehen als Daten (Schluessel) auf Deutsch, die Anzeige uebersetzt sie; englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16, Runde 9: drei weitere aufwendige Weihnachts-Szenen mit Ablauf (window.DotMakeScene21) im Look aus makescene16.js:
   Heiligabend (makexmaseve.js), spaeter Schlittenflug und Adventskranz. Haengen sich wie makescene20.js an DotMakeScene an. Schleife 8 s; versteckt p.loop = '12',
   p.intro = '1' und p.story = '1' (einmalige Geschichte ueber 20 s, danach Endzustand als Schleife). */
(function (root) {
  const SC = root.DotMakeScene || (typeof require === 'function' ? require('./makescene.js') : null);
  const S16 = root.DotMakeScene16 || (typeof require === 'function' ? require('./makescene16.js') : null);
  const look = (a, g) => { const l = S16.look(a); if (g) Object.assign(l.fx[0].p, g); return l; };
  const NIGHT = { cell: 5.5, gamma: 0.35, lift: 0.5, hue: 0.3, black: 0.0, bold: 3.6, bgImg: 1 }, GL = { thr: 0.6, amt: 0.6 };
  const SCENES = [
    { id: 'heiligabend', label: 'Heiligabend', sub: 'Kamin · Baum · Katze · Schneefall', kind: 'xmaseve', fmt: 'story', ground: 'night', seed: 3, p: {}, look: look(NIGHT, GL) },
    { id: 'schlittenflug', label: 'Schlittenflug', sub: 'Dächer · Mond · Schlitten · Schnee', kind: 'sleighride', fmt: 'story', ground: 'night', seed: 3, p: {}, look: look(NIGHT, GL) },
    { id: 'adventskranz', label: 'Adventskranz', sub: 'Kranz · Kerzen · Flammen · Schnee', kind: 'adventwreath', fmt: 'story', ground: 'night', seed: 3, p: {}, look: look(NIGHT, GL) }
  ];
  const API = { SCENES, NIGHT, GL, STORY_S: 20 };
  if (SC && SC.add) SC.add(SCENES);
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.DotMakeScene21 = API;
})(typeof self !== 'undefined' ? self : this);
