'use strict';
/* i18n-done (Stufe 15 B4): Szenennamen: Namen und Beschriftungen stehen als Daten (Schluessel) auf Deutsch, die Anzeige uebersetzt sie; englische Eintraege in lang/en-g4.js */
/* DOT LAB - Stufe 10 E: Szenen im Zusammenspiel (P7), window.DotMakeScene10. Rein (Daten), in Node testbar; haengt sich an DotMakeScene (makescene.js) an.

   Eine Szene setzt wie die Szenen aus Stufe 9 mit einem Klick Erzeuger + Format + Grund + Startwert + Regler + Stil und zusaetzlich Wetter, Kraefte,
   eine feste Impuls-Aufnahme (look.imp.rec) bzw. "Von selbst" (look.imp.auto) und eine Schleife (look.anim.loop, Sekunden). Sie laeuft nach dem Klick
   ohne Zutun und wiederholt sich. Alles ist eine Funktion von (Startwert, Zeit): gleiche Zeit = gleiches Bild, Export = Vorschau.
   Der Zustand kommt wie bei den Szenen aus Stufe 9 ueber lookState/applyState (app.js, Haken look); kein Eintrag in D.LOOKS/Rezepten.
   Impuls-Ereignis: { t, id, x, y, dx, dy, str } (Sekunden Animationszeit, x/y Bildanteil, y nach unten; Richtung (dx, dy), Staerke 0,2..1).
   zone: { kind, opt, weather, swarm }  legt eine Zone an ("Szenen-Form") und macht sie zum Hindernis des Wetters bzw. Schwarms (makescene.js, sceneExtras). */
(function (root) {
  const SC = root.DotMakeScene || (typeof require === 'function' ? require('./makescene.js') : null);
  const ev = (id, t, x, y, dx, dy, str) => ({ t, id, x, y, dx, dy, str });
  const ASCII_NIGHT = { set: 'classic', font: 'auto', render: 'classic', cell: 10, offset: 0, gamma: 1, edges: false, bgImg: 0, lift: 0, invert: false, color: 'source', bg: '#06070c', fg: '#efeae0' };

  const SCENES = [
    { id: 'sturm', label: 'Strauß im Sturm', sub: 'Lilie · Sturm · Windstöße', kind: 'strauss', fmt: 'poster', ground: 'night', seed: 3, p: { art: 'lily', wind: 'off' },
      look: { col: { mode: 'luma' }, adj: { exposure: 0.5, contrast: 15 }, style: { mode: 'ascii', ascii: Object.assign({}, ASCII_NIGHT, { cell: 9 }) }, weather: { id: 'sturm', str: 0.5, seed: 2 }, forces: { hold: 0.25 },
        imp: { rec: [ev('gust', 1.2, 0, 0.42, 1, 0.05, 0.75), ev('gust', 6.2, 1, 0.35, -1, 0.08, 0.7)] }, anim: { play: true, loop: 10 } } },
    { id: 'sigil', label: 'Farbe steigt', sub: 'Lilie · Nacht · Farbtropfen', kind: 'strauss', fmt: 'poster', ground: 'stars', seed: 3, p: { art: 'lily', wind: 'off' },
      look: { style: { mode: 'none' }, weather: { id: 'brise', str: 0.35, seed: 3 },
        imp: { rec: [ev('drop', 0.5, 0.5, 0.8, 1, 0, 0.9)] }, anim: { play: true, loop: 8 } } },
    { id: 'winter', label: 'Winterfenster', sub: 'Kirschzweig · Schnee · Licht-Scan', kind: 'strauss', fmt: 'poster', ground: 'night', seed: 4, p: { art: 'cherry', wind: 'off' },
      zone: { kind: 'shape', opt: { form: 'rect', x: 0.5, y: 0.737, w: 0.13, h: 0.04, rot: 0, soft: 0 }, weather: true },
      look: { style: { mode: 'none' }, weather: { id: 'schnee', str: 0.7, seed: 2 },
        imp: { rec: [ev('scan', 0.5, 0.5, 0.05, 0, 1, 0.9)] }, anim: { play: true, loop: 8 } } },
    { id: 'stilwelle', label: 'Stilwechsel als Ereignis', sub: 'Verlauf von Halbton zu Mosaik', kind: 'flow', fmt: 'poster', ground: 'paper', seed: 5, p: { speed: 0.3 },
      look: { style: { mode: 'halftone', ht: { mode: 'mono', shape: 'circle', cell: 9, angle: 45, dot: 1, rough: 0 } },
        imp: { rec: [ev('stylewave', 0.5, 0.5, 0.5, 1, 0, 0.7)], set: { stylewave: { width: 0.5, soft: 0.1, style: 'mosaic' } } }, anim: { play: true, loop: 6 } } }
  ];

  const API = { SCENES, ev, ASCII_NIGHT };
  if (SC && SC.add) SC.add(SCENES);
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.DotMakeScene10 = API;
})(typeof self !== 'undefined' ? self : this);
