'use strict';
/* i18n-done: scene names are data (keys) in German, the English entries are in lang/en-g8.js */
/* Abstract scenes: bodies from makeform.js in twelve very different rasters. Landscape, seamless 8 s loop. They hook into DotMakeScene like the other scene files. */
(function (root) {
  const SC = root.DotMakeScene || (typeof require === 'function' ? require('./makescene.js') : null);
  const K = '#0b0a09', B = '#efeae0', R = '#ff3b1f', Y = '#d8ff2a', C = '#2440ff', P = '#ff5fc4';
  const anim = { play: true, loop: 8 };
  const dots = (cell, ink, paper, o) => ({ style: { mode: 'halftone', px: 1, ht: Object.assign({ mode: 'mono', shape: 'circle', cell, dot: 1.05, angle: 45, ink, paper, invert: true }, o) }, anim });
  const grid = (px, algo, colors) => ({ style: { mode: 'raster', px, algo }, col: { mode: 'luma', colors }, anim });
  const err = (px, kernel, colors) => ({ style: { mode: 'ed', px, ed: { kernel, serp: true, strength: 1, jitter: 0 } }, col: { mode: 'luma', colors }, anim });
  const text = (cell, set) => ({ style: { mode: 'ascii', px: 1, ascii: { set, font: 'mono', render: 'classic', cell, ar: 1.35, color: 'source', fg: B, bg: K, gamma: 0.7, bold: 3, lift: 0.35, hue: 0.6, bgImg: 0.45, black: 0.04, invert: false } }, anim });
  const scene = (id, label, sub, form, look, p) => ({ id, label, sub, kind: 'form', fmt: 'desk', ground: 'night', seed: 3, p: Object.assign({ form }, p), look });
  const SCENES = [
    scene('punktkoerper', 'Punktkörper', 'Tropfen · Halbton', 'orbs', dots(13, B, K), { zoom: 1.4 }),
    scene('gitterkugel', 'Gitterkugel in Rot', 'Hohlkugel · Fehlerstreuung', 'gyro', err(3, 'fs', [K, R, B]), { zoom: 1.15 }),
    scene('kobaltknoten', 'Kobaltknoten', 'Knoten · Raster 4 × 4', 'knot', grid(5, 'bayer4', ['#02030a', C, '#9fb0ff', '#ffffff']), { zoom: 1.2 }),
    scene('stachel', 'Säurestachel', 'Stachelball · Blaues Rauschen', 'spike', grid(3, 'blue', [K, Y]), { zoom: 1.25 }),
    scene('saeulenfeld', 'Säulenfeld', 'Würfelwellen · Atkinson', 'pillars', err(3, 'atkinson', [K, B]), { zoom: 1.2 }),
    scene('punkttunnel', 'Punkttunnel', 'Flug · große Punkte', 'tunnel', dots(26, B, K, { angle: 20 })),
    scene('bitwuerfel', 'Bitwürfel', 'Würfel · Pixelraster', 'cubes', grid(6, 'bayer4', ['#12041c', '#7a1fa0', P, '#ffe14a']), { zoom: 1.35 }),
    scene('scheiben', 'Scheibenturm', 'Scheiben · Halbton auf Säuregelb', 'slices', dots(16, K, Y), { zoom: 1.1 }),
    scene('linienband', 'Linienband', 'Band · Linienraster', 'ribbon', dots(11, B, K, { shape: 'line', angle: 0 }), { zoom: 1.2 }),
    scene('kanasturm', 'Kana-Sturm', 'Stachelball · Schriftzeichen', 'spike', text(24, 'kana'), { zoom: 1.6, ink: 'acid' }),
    scene('bittunnel', 'Bittunnel', 'Flug · Nullen und Einsen', 'tunnel', text(20, 'binary'), { ink: 'signal' }),
    scene('punktband', 'Kobaltband', 'Band · Halbton auf Kobalt', 'ribbon', dots(14, B, C), { zoom: 1.2 })
  ];
  if (SC && SC.add) SC.add(SCENES);
  if (typeof module !== 'undefined' && module.exports) module.exports = { SCENES };
})(typeof self !== 'undefined' ? self : this);
