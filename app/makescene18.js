'use strict';
/* i18n-done (Stufe 16): Szenennamen: Namen und Beschriftungen stehen als Daten (Schluessel) auf Deutsch, die Anzeige uebersetzt sie; englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16, Runde 5: fuenf weitere ASCII-Szenen (window.DotMakeScene18) im Look aus makescene16.js:
   Feuerwerk (makefw.js), Wunderkerze (makesparkler.js), Uhr (makeclock.js), Regenfenster (makerain.js), Lagerfeuer (makecamp.js). Haengen sich wie makescene17.js an
   DotMakeScene an. Schleife 8 s; p.loop = '12' (dann look.anim.loop 12 mitgeben) und p.intro = '1' (Aufbau in den ersten 2 s) wie bei allen Szenen. */
(function (root) {
  const SC = root.DotMakeScene || (typeof require === 'function' ? require('./makescene.js') : null);
  const S16 = root.DotMakeScene16 || (typeof require === 'function' ? require('./makescene16.js') : null);
  const look = (a, g) => { const l = S16.look(a); if (g) Object.assign(l.fx[0].p, g); return l; };   /* Look aus makescene16.js, je Szene mit eigenen ASCII- und Glueh-Werten */
  const SCENES = [
    { id: 'feuerwerk', label: 'Feuerwerk', sub: 'Raketen · Stadt · Funkenregen', kind: 'fireworks', fmt: 'story', ground: 'night', seed: 3, p: {}, look: look() },
    { id: 'wunderkerze', label: 'Wunderkerze', sub: 'Funkenstern · Schein · Funken', kind: 'sparkler', fmt: 'story', ground: 'night', seed: 3, p: {}, look: look() },
    { id: 'uhr', label: 'Uhr kurz vor zwölf', sub: 'Zifferblatt · Konfetti · Glanz', kind: 'clock', fmt: 'story', ground: 'night', seed: 3, p: {}, look: look({ bgImg: 0.9 }) },
    { id: 'regenfenster', label: 'Regenfenster', sub: 'Tropfen · Stadtlichter · Nacht', kind: 'rainwindow', fmt: 'story', ground: 'night', seed: 3, p: {}, look: look({ gamma: 0.28, hue: 0.1, lift: 0.6, bold: 3, black: 0.02 }, { thr: 0.45, amt: 1.1 }) },
    { id: 'lagerfeuer', label: 'Lagerfeuer', sub: 'Flammen · Sterne · Tannen', kind: 'campfire', fmt: 'story', ground: 'night', seed: 3, p: {}, look: look({ gamma: 0.36, lift: 0.35 }) }
  ];
  const API = { SCENES };
  if (SC && SC.add) SC.add(SCENES);
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.DotMakeScene18 = API;
})(typeof self !== 'undefined' ? self : this);
