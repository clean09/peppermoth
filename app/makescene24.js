'use strict';
/* i18n-done (Stufe 16): Szenennamen: Namen und Beschriftungen stehen als Daten (Schluessel) auf Deutsch, die Anzeige uebersetzt sie; englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16, Runde 12: lange Erzaehl-Storys (60 s) mit der Motte (window.DotMakeScene24): Mondmotte (makemoonmoth.js), spaeter Geschenkmotte (makegiftmoth.js).
   Harte Schnitte (7 bis 9 Einstellungen in 22 s), versteckt p.story = '1' spielt die Story (Laenge 22 s, danach harter Schnitt zurueck zum Anfang), ohne story ruhige 8-s-Schleife
   der ersten Einstellung; p.intro = '1' wie gehabt. Look wie Runde 10 (Zeichenfarbe Original, hue 0). */
(function (root) {
  const SC = root.DotMakeScene || (typeof require === 'function' ? require('./makescene.js') : null);
  const S16 = root.DotMakeScene16 || (typeof require === 'function' ? require('./makescene16.js') : null);
  const look = (a, g) => { const l = S16.look(a); if (g) Object.assign(l.fx[0].p, g); return l; };
  const NIGHT = { cell: 5, gamma: 0.3, lift: 0.5, hue: 0, black: 0.0, bold: 4, bgImg: 1 }, GL = { thr: 0.4, amt: 0.8 };
  const SCENES = [
    { id: 'mondmotte', label: 'Mondmotte', sub: 'Motte · Mond · Rakete · Zugschnur', kind: 'moonmoth', fmt: 'story', ground: 'night', seed: 3, p: {}, look: look(NIGHT, GL) },
    { id: 'geschenkmotte', label: 'Geschenkmotte', sub: 'Motte · Schlitten · Glühbirnen · Pullover', kind: 'giftmoth', fmt: 'story', ground: 'night', seed: 3, p: {}, look: look(NIGHT, GL) },
    { id: 'silvestermotte', label: 'Silvestermotte', sub: 'Motte · Rakete · Feuerwerk · Schneemann', kind: 'newyearmoth', fmt: 'story', ground: 'night', seed: 3, p: {}, look: look(NIGHT, GL) },
    { id: 'kerzenmotte', label: 'Kerzenmotte', sub: 'Motte · Adventskranz · Wachmütze · Kerzen', kind: 'candlemoth', fmt: 'story', ground: 'night', seed: 3, p: {}, look: look(NIGHT, GL) },
    { id: 'baummotte', label: 'Baummotte', sub: 'Motte · Weihnachtsbaum · Katze · Lichterkette', kind: 'treemoth', fmt: 'story', ground: 'night', seed: 3, p: {}, look: look(NIGHT, GL) }
  ];
  const API = { SCENES, NIGHT, GL, STORY_S: 65 };
  if (SC && SC.add) SC.add(SCENES);
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.DotMakeScene24 = API;
})(typeof self !== 'undefined' ? self : this);
