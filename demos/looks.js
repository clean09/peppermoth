'use strict';
/* Looks for the demo films: ordinary Peppermoth style settings, the same ones the panels write.
   K black, B bone, R signal red, Y acid, C cobalt, P pink */
(function (root) {
  const K = '#0b0a09', B = '#efeae0', R = '#ff3b1f', Y = '#d8ff2a', C = '#2440ff', P = '#ff5fc4';
  const dots = (cell, ink, paper, o) => ({ style: { mode: 'halftone', px: 1, ht: Object.assign({ mode: 'mono', shape: 'circle', cell, dot: 1.05, angle: 45, ink, paper, invert: true }, o) } });
  const grid = (px, algo, colors) => ({ style: { mode: 'raster', px, algo }, col: { mode: 'luma', colors } });
  const err = (px, kernel, colors) => ({ style: { mode: 'ed', px, ed: { kernel, serp: true, strength: 1, jitter: 0 } }, col: { mode: 'luma', colors } });
  /* characters take the light and the colour of the body; the ink of the clip decides the colours */
  const text = (cell, set, o) => ({ style: { mode: 'ascii', px: 1, ascii: Object.assign({ set, font: 'mono', render: 'classic', cell, ar: 1.35, color: 'source', fg: B, bg: K, gamma: 0.7, bold: 3, lift: 0.35, hue: 0.6, bgImg: 0.45, black: 0.04, invert: false }, o) } });
  const LOOKS = {
    dots: dots(18, B, K), dotsBig: dots(44, B, K, { angle: 20 }), dotsRed: dots(24, K, R), dotsRedInk: dots(20, R, K), dotsCobalt: dots(20, B, C), dotsAcid: dots(26, K, Y), dotsPink: dots(22, K, P),
    lines: dots(18, B, K, { shape: 'line', angle: 0 }), linesRed: dots(22, K, R, { shape: 'line', angle: 30 }), linesAcid: dots(16, Y, K, { shape: 'line', angle: 90 }), squares: dots(26, B, K, { shape: 'square', angle: 0 }), rings: dots(38, B, K, { shape: 'ring', angle: 0 }), diamonds: dots(24, P, K, { shape: 'diamond' }),
    cmyk: { style: { mode: 'halftone', px: 1, ht: { mode: 'cmyk', shape: 'circle', cell: 16, dot: 1 } } },
    bit: grid(6, 'bayer8', [K, B]), bitBig: grid(15, 'bayer4', [K, B]), bitRed: grid(7, 'bayer8', [K, R, B]), bitCobalt: grid(8, 'bayer4', ['#02030a', C, '#9fb0ff', '#ffffff']), bitCandy: grid(9, 'bayer4', ['#12041c', '#7a1fa0', P, '#ffe14a']), blue: grid(4, 'blue', [K, B]), blueAcid: grid(5, 'blue', [K, Y]),
    ink: err(4, 'atkinson', [K, B]), inkRed: err(5, 'fs', [K, R, B]), inkCobalt: err(5, 'atkinson', [C, B]),
    text: text(20, 'classic'), textSource: text(19, 'lesbar'), textBlock: text(24, 'blocks'), textBits: text(23, 'binary'), textBraille: text(16, 'braille'), textKana: text(27, 'kana'), textRunes: text(28, 'runes'), textArrows: text(28, 'arrows'), textMath: text(26, 'math'),
    contour: { style: { mode: 'contour', px: 1, contour: { type: 'topo', levels: 20, width: 2.2, ink: K, paper: B, blur: 4 } } }, engrave: { style: { mode: 'contour', px: 1, contour: { type: 'engrave', cell: 13, width: 1.2, ink: K, paper: B, warp: 1.4 } } },
    hex: { style: { mode: 'mosaic', px: 1, mosaic: { type: 'hex', cell: 34, gap: 0.12, gapColor: K } } }, led: { style: { mode: 'mosaic', px: 1, mosaic: { type: 'led', cell: 20, gap: 0.2, gapColor: '#050505' } }, adj: { exposure: 0.6 } },
    shapes: { style: { mode: 'shapes', px: 1, shapes: { cell: 34, sizeLum: 0.7, bg: K, color: 'band', bands: [{ shape: 'dot', w: 1, size: 0.35, color: '#4a453e' }, { shape: 'plus', w: 1, size: 0.8, color: R }, { shape: 'circle', w: 1, size: 0.9, color: B }, { shape: 'square', w: 0.8, size: 1, color: Y }] } } }
  };
  if (typeof module !== 'undefined') module.exports = LOOKS; else root.DemoLooks = LOOKS;
})(typeof self !== 'undefined' ? self : this);
