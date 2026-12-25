'use strict';
/* i18n-done (Stufe 16): Szenennamen: Namen und Beschriftungen stehen als Daten (Schluessel) auf Deutsch, die Anzeige uebersetzt sie; englische Eintraege in lang/en-g8.js */
/* DOT LAB - Stufe 16: ASCII-Szenen (window.DotMakeScene16). Rein (Daten), in Node testbar; haengt sich wie makescene10.js an DotMakeScene (makescene.js) an.

   Vier gezeichnete Szenen (Erzeuger aus makestreet.js, makeeye.js, maketree.js, makecity.js) im Look "farbige Zeichen mit Leuchten":
   ASCII-Stil mit Zeichenfarbe Original (jedes Zeichen traegt die Farbe des Motivs an dieser Stelle), dunkler Grund, feine Zelle (Story 900 px breit,
   Zelle 6,5 px = 138 Zeichen je Zeile, Zeichenhoehe doppelt (ar 2), Zeichensatz Lesbar) und dem vorhandenen Effekt "Glühen". Jede Szene laeuft als nahtlose Schleife von 8 Sekunden (look.anim.loop). */
(function (root) {
  const SC = root.DotMakeScene || (typeof require === 'function' ? require('./makescene.js') : null);
  /* feine Zelle, Zeichenfarbe Original, dunkler Grund; gamma < 1 hebt die Mitteltoene, lift laesst die Zeichen leicht leuchten, bold (neu, Stufe 16, shaders.js/engine.js) macht die Zeichen kraeftiger: bei feiner Zelle verlieren die duennen Striche in der Mip-Stufe sonst fast allen Ton */
  const ASCII_GLOW = { set: 'lesbar', font: 'mono', render: 'classic', cell: 6.5, ar: 2, crisp: 1, black: 0.04, offset: 0, gamma: 0.4, edges: false, bgImg: 1, hue: 0.85, vz: 0.55, lift: 0.25, bold: 2.8, invert: false, color: 'source', bg: '#03040a', fg: '#efeae0' };
  const GLOW = { id: 'glow', on: true, p: { thr: 0.55, amt: 1.0, rad: 9, tint: '#ffffff' } };
  const look = over => ({ adj: { sat: 1.4 }, style: { mode: 'ascii', ascii: Object.assign({}, ASCII_GLOW, over || {}) }, fx: [JSON.parse(JSON.stringify(GLOW))], anim: { play: true, loop: 8 } });

  const SCENES = [
    { id: 'nachtstrasse', label: 'Nachtstraße im Schnee', sub: 'Straße · Laterne · Schneefall', kind: 'nightroad', fmt: 'story', ground: 'night', seed: 3, p: {}, look: look() },
    { id: 'auge', label: 'Das Auge', sub: 'Auge · Wimpern · Lidschlag', kind: 'eye', fmt: 'story', ground: 'night', seed: 3, p: {}, look: look() },
    { id: 'tannenbaum', label: 'Tannenbaum', sub: 'Baum · Lichter · Stern', kind: 'xmastree', fmt: 'story', ground: 'night', seed: 3, p: {}, look: look() },
    { id: 'stadtnacht', label: 'Stadt bei Nacht', sub: 'Hochhäuser · Fenster · Autolichter', kind: 'nightcity', fmt: 'story', ground: 'night', seed: 3, p: {}, look: look() }
  ];

  const API = { SCENES, ASCII_GLOW, GLOW, look, PERIOD: 8 };
  if (SC && SC.add) SC.add(SCENES);
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.DotMakeScene16 = API;
})(typeof self !== 'undefined' ? self : this);
