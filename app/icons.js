/* icons.js - eigene Symbolfamilie (Stufe 13, U18). Global: DotIcons.
   24er-Raster, Strichstaerke 1,5, currentColor, keine Fuellung, eckige Enden: ruhig und technisch.
   DotIcons.svg(name, {size, rotate, cls})  -> SVG-Text (aria-hidden)
   DotIcons.el(name, opts)                  -> SVG-Element
   DotIcons.set(el, name, opts)             -> ersetzt den Inhalt eines Elements durch das Symbol
   DotIcons.hydrate(root)                   -> ersetzt <i data-icon="name"> durch das Symbol
   DotIcons.has(name), DotIcons.names()
   Nur Symbole, die die Oberflaeche braucht. Kein Emoji, keine Schriftzeichen als Symbol. */
(function (root) {
  'use strict';
  const D = {};
  const P = d => '<path d="' + d + '"/>';
  const C = (x, y, r) => '<circle cx="' + x + '" cy="' + y + '" r="' + r + '"/>';
  const R = (x, y, w, h) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '"/>';
  const DOT = (x, y) => P('M' + x + ' ' + y + 'h.01');
  const I = {
    /* Transport und Aufnahme */
    play: P('M8 5v14l11-7z'),
    pause: P('M9 5v14M15 5v14'),
    stop: P('M6.5 6.5h11v11h-11z'),
    rec: C(12, 12, 6.5),
    /* Bearbeiten */
    undo: P('M9 7 4.5 11.5 9 16M4.5 11.5h9a4.5 4.5 0 0 1 0 9H10'),
    redo: P('M15 7l4.5 4.5L15 16M19.5 11.5h-9a4.5 4.5 0 0 0 0 9H14'),
    plus: P('M12 5v14M5 12h14'),
    minus: P('M5 12h14'),
    close: P('M6 6l12 12M18 6 6 18'),
    check: P('M5 12.5l4.5 4.5L19 7'),
    dice: R(4.5, 4.5, 15, 15) + DOT(9, 9) + DOT(15, 9) + DOT(12, 12) + DOT(9, 15) + DOT(15, 15),
    scissors: C(6.5, 6.5, 2.5) + C(6.5, 17.5, 2.5) + P('M8.5 8 20 18.5M8.5 16 20 5.5'),
    rotate: P('M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4'),
    'flip-h': P('M12 4v16M8 7 3.5 17H8zM16 7l4.5 10H16z'),
    'flip-v': P('M4 12h16M7 8 17 3.5V8zM7 16l10 4.5V16z'),
    'mirror-h': P('M3.5 12h17M7 8l-3.5 4L7 16M17 8l3.5 4-3.5 4'),
    'mirror-v': P('M12 3.5v17M8 7l4-3.5L16 7M8 17l4 3.5 4-3.5'),
    'mirror-quad': R(4, 4, 16, 16) + P('M12 4v16M4 12h16'),
    /* Pfeile (arrow zeigt nach oben, mit {rotate} drehbar) */
    arrow: P('M12 19V5M6 11l6-6 6 6'),
    chevron: P('M6 9l6 6 6-6'),
    'chevron-r': P('M9 6l6 6-6 6'),
    'chevron-l': P('M15 6l-6 6 6 6'),
    'chevron-u': P('M6 15l6-6 6 6'),
    enter: P('M19 5v8H6M10 9l-4 4 4 4'),
    'marker-in': P('M6 4v16M10 12h9M15 8l4 4-4 4'),
    'marker-out': P('M18 4v16M14 12H5M9 8l-4 4 4 4'),
    /* Werkzeuge der Buehne */
    hand: P('M8 12V6.5a1.5 1.5 0 0 1 3 0V11M11 11V5a1.5 1.5 0 0 1 3 0v6M14 11V6.5a1.5 1.5 0 0 1 3 0V14c0 4-2.5 6.5-6 6.5-2.5 0-4-1-5.5-3.5L4 14a1.5 1.5 0 0 1 2.4-1.7L8 14'),
    fluid: P('M3 7.5q2.25-3 4.5 0t4.5 0 4.5 0 4.5 0M3 12q2.25-3 4.5 0t4.5 0 4.5 0 4.5 0M3 16.5q2.25-3 4.5 0t4.5 0 4.5 0 4.5 0'),
    lens: C(12, 12, 8) + C(12, 12, 3),
    pick: P('M14.5 6.5l3 3M16.5 3.5a2.1 2.1 0 0 1 3 3L9 17l-4 1 1-4z'),
    draw: P('M5 19l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L9 18zM14.5 6.5l3 3'),
    select: P('M6 4l12 6.5-5.2 1.6L10.5 18z'),
    layers: P('M12 4l8.5 4.5L12 13 3.5 8.5zM3.5 12.5 12 17l8.5-4.5M3.5 16.5 12 21l8.5-4.5'),
    zone: '<rect x="4.5" y="4.5" width="15" height="15" stroke-dasharray="2 2.5"/>' + C(12, 12, 3),
    force: C(6, 18, 1.8) + P('M7.5 16.5 19 5M12 5h7v7'),
    key: P('M12 4.5 19.5 12 12 19.5 4.5 12z'),
    probe: C(12, 12, 6) + P('M12 3v5M12 16v5M3 12h5M16 12h5'),
    split: R(4, 4.5, 16, 15) + P('M12 4.5v15'),
    zoom: C(10.5, 10.5, 6) + P('M15 15l5.5 5.5'),
    fit: P('M4 4h6M4 4v6M4 4l6 6M20 20h-6M20 20v-6M20 20l-6-6'),
    /* Zustaende */
    eye: P('M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z') + C(12, 12, 2.8),
    'eye-off': P('M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM4 4l16 16'),
    lock: R(5.5, 11, 13, 9) + P('M8.5 11V8a3.5 3.5 0 0 1 7 0v3'),
    unlock: R(5.5, 11, 13, 9) + P('M8.5 11V8a3.5 3.5 0 0 1 6.8-1.2'),
    power: P('M12 3.5v8M7 6.5a7.5 7.5 0 1 0 10 0'),
    solo: C(12, 12, 8) + C(12, 12, 2.5),
    contrast: C(12, 12, 8) + '<path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>',
    half: C(12, 12, 8) + P('M12 4v16'),
    clock: C(12, 12, 8) + P('M12 7v5l3 2'),
    history: P('M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5M12 8v4.5l3 1.5'),
    warn: P('M12 4 21.5 20h-19zM12 10v4.5') + DOT(12, 17.2),
    /* Modulation und Klang */
    wave: P('M3 12c3-9 6-9 9 0s6 9 9 0'),
    music: P('M9 18V6l10-2v12') + C(6.5, 18, 2.5) + C(16.5, 16, 2.5),
    /* Datei und Ablage */
    export: P('M12 15V4M7.5 8.5 12 4l4.5 4.5M5 14v6h14v-6'),
    bookmark: P('M6.5 4h11v16.5L12 16.5l-5.5 4z'),
    library: P('M5 4v16M9.5 4v16M14 6l4.5-1.5 3 14.5-4.5 1.5z'),
    snapshot: R(3.5, 6.5, 17, 13) + C(12, 13, 3.5) + P('M9 6.5l1-2.5h4l1 2.5'),
    image: R(3.5, 5, 17, 14) + C(8.5, 10, 1.5) + P('M4 18l5-5 4 4 3-3 4 4'),
    grid: P('M9 4v16M15 4v16M4 9h16M4 15h16'),
    panel: R(5, 5, 14, 14),
    /* Punktformen (Auswahl der Rasterpunkt-Form) */
    's-circle': C(12, 12, 7),
    's-square': R(5.5, 5.5, 13, 13),
    's-diamond': P('M12 4.5 19.5 12 12 19.5 4.5 12z'),
    's-bar': R(3.5, 10, 17, 4),
    's-ellipse': '<ellipse cx="12" cy="12" rx="9" ry="5"/>',
    's-cross': P('M12 4.5v15M4.5 12h15'),
    's-triangle': P('M12 5 19.5 18.5h-15z'),
    's-ring': C(12, 12, 7.5) + C(12, 12, 3),
    's-plus': P('M12 4.5v15M4.5 12h15'),
    's-x': P('M6 6l12 12M18 6 6 18'),
    's-star': P('M12 4l2.5 5.2 5.7.8-4.1 4 1 5.7L12 17l-5.1 2.7 1-5.7-4.1-4 5.7-.8z'),
    's-heart': P('M12 19.5 4.8 12.2a4.2 4.2 0 0 1 6-6L12 7.4l1.2-1.2a4.2 4.2 0 0 1 6 6z'),
    's-hexagon': P('M12 4l7 4v8l-7 4-7-4V8z'),
    's-hline': R(3.5, 10.5, 17, 3),
    's-vline': R(10.5, 3.5, 3, 17),
    's-slash': P('M6 18 18 6'),
    's-dot': C(12, 12, 1.6),
    's-empty': '<circle cx="12" cy="12" r="7" stroke-dasharray="2 2.4"/>',
    's-wave': P('M3 12c3-9 6-9 9 0s6 9 9 0'),
    /* Leisten B: Dock und Karten-Koepfe */
    kit: R(4, 3.5, 7, 5) + R(13, 3.5, 7, 5) + R(4, 9.5, 7, 5) + R(13, 9.5, 7, 5) + R(4, 15.5, 7, 5) + R(13, 15.5, 7, 5),
    frames: R(3.5, 8.5, 12, 11) + P('M8.5 8.5V4.5h12v11h-5'),
    grip: C(9, 6, .8) + C(15, 6, .8) + C(9, 12, .8) + C(15, 12, .8) + C(9, 18, .8) + C(15, 18, .8),
    's-custom': P('M5 19l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L9 18z'),
    /* Knotenarten im Labor */
    n_source: R(3.5, 5, 17, 14) + C(8.5, 10, 1.5) + P('M4 18l5-5 4 4 3-3 4 4'),
    n_pattern: P('M9 4v16M15 4v16M4 9h16M4 15h16'),
    n_solid: R(4, 4, 16, 16) + P('M4 14 14 4M4 20 20 4M10 20 20 10'),
    n_media: P('M12 4l8.5 4.5L12 13 3.5 8.5zM3.5 12.5 12 17l8.5-4.5M3.5 16.5 12 21l8.5-4.5'),
    n_draw: P('M5 19l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L9 18zM14.5 6.5l3 3'),
    n_shape: P('M12 4l7 5-2.7 8.5H7.7L5 9z'),
    n_adjust: P('M4 8h16M4 16h16') + C(9, 8, 2) + C(15, 16, 2),
    n_style: DOT(6, 6) + DOT(12, 6) + DOT(18, 6) + DOT(6, 12) + DOT(12, 12) + DOT(18, 12) + DOT(6, 18) + DOT(12, 18) + DOT(18, 18),
    n_studio: P('M12 3.5l2.6 5.5 6 .8-4.4 4.1 1.1 6L12 17l-5.3 2.9 1.1-6L3.4 9.8l6-.8z'),
    n_look: C(9.5, 12, 6) + C(14.5, 12, 6),
    n_fx: P('M12 3.5c.8 5.2 3.3 7.7 8.5 8.5-5.2.8-7.7 3.3-8.5 8.5-.8-5.2-3.3-7.7-8.5-8.5 5.2-.8 7.7-3.3 8.5-8.5z'),
    n_gradmap: R(4, 7, 16, 10) + P('M8 7v10M12 7v10M16 7v10'),
    n_transform: P('M4 4h6M4 4v6M4 4l6 6M20 20h-6M20 20v-6M20 20l-6-6'),
    n_channel: R(4, 5, 16, 14) + P('M12 5v14M12 9h8M12 14h8'),
    n_blur: '<circle cx="12" cy="12" r="7.5" stroke-dasharray="2 2.4"/>',
    n_out: P('M12 15V4M7.5 8.5 12 4l4.5 4.5M5 14v6h14v-6'),
    n_gen: P('M3 7.5q2.25-3 4.5 0t4.5 0 4.5 0 4.5 0M3 12q2.25-3 4.5 0t4.5 0 4.5 0 4.5 0M3 16.5q2.25-3 4.5 0t4.5 0 4.5 0 4.5 0'),
    n_text: P('M5 6h14M12 6v13M9 19h6'),
    n_mix: R(4, 4, 11, 11) + R(9, 9, 11, 11),
    n_feedback: P('M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4'),
    n_other: C(12, 12, 6)
  };
  const SVG_OPEN = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true" focusable="false"';
  D.has = n => Object.prototype.hasOwnProperty.call(I, n);
  D.names = () => Object.keys(I);
  D.markup = n => I[n];
  D.svg = function (name, o) {
    o = o || {};
    const inner = D.has(name) ? I[name] : I.n_other;
    const sz = o.size ? ' width="' + o.size + '" height="' + o.size + '"' : '';
    const cls = o.cls ? ' ' + o.cls : '';
    const rot = o.rotate ? ' style="transform:rotate(' + (+o.rotate) + 'deg)"' : '';
    return SVG_OPEN.replace('class="ic"', 'class="ic' + cls + '"') + ' data-ic="' + name + '"' + sz + rot + '>' + inner + '</svg>';
  };
  D.el = function (name, o) {
    const t = document.createElement('template'); t.innerHTML = D.svg(name, o);
    return t.content.firstChild;
  };
  D.set = function (el, name, o) { if (!el) return el; el.textContent = ''; el.append(D.el(name, o)); return el; };
  /* Knoten-Symbol aus der Knotenart (Labor); unbekannte Arten bekommen n_other */
  const NODE_ALIAS = { stsrc: 'source', stadjust: 'adjust', ststyle: 'style', stfx: 'fx', stlayers: 'media', sttext: 'text' };   /* Knoten der Studio-Kette (chain.js) */
  D.node = type => { const t = NODE_ALIAS[type] || type; return D.has('n_' + t) ? 'n_' + t : 'n_other'; };
  D.hydrate = function (rootEl) {
    (rootEl || document).querySelectorAll('i[data-icon]').forEach(e => {
      const n = e.getAttribute('data-icon'); const s = D.el(n, { size: e.getAttribute('data-size') || null, rotate: e.getAttribute('data-rotate') || null });
      e.replaceWith(s);
    });
  };
  root.DotIcons = D;
  if (typeof document !== 'undefined') { try { D.hydrate(document); } catch (e) { /* DOM noch nicht da: unten erneut */ } document.addEventListener('DOMContentLoaded', () => D.hydrate(document)); }
  if (typeof module !== 'undefined' && module.exports) module.exports = D;
})(typeof window !== 'undefined' ? window : globalThis);
