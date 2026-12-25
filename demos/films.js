'use strict';
/* The demo films as cut lists. 150 BPM at 30 frames per second: one beat = 12 frames, a sixteenth = 3 frames.
   A clip is one shot rendered by Peppermoth: form + ink + look, t = start in the 8 s loop, v = speed, zoom and cell = [from, to] over the shot, mag = magnifies picture and raster together.
   A film is a list of cuts [frames, layout, clip or clips, options]; the layouts are in stage.js. */
(function (root) {
  const BEAT = 12, clips = {}, films = {};
  const INK = { textBits: 'signal', textKana: 'acid', textRunes: 'cobalt', textMath: 'candy', textBlock: 'acid', textArrows: 'signal', textSource: 'candy', cmyk: 'candy', hex: 'candy', led: 'candy' };   /* colours of the body, where the look keeps them */
  const clip = (name, form, look, o) => { clips[name] = Object.assign({ form, look, ink: INK[look] || 'mono', seed: 3, t: 0, v: 1, n: BEAT }, o); return name; };
  let u = 0; const c = (form, look, o) => clip('c' + String(u++).padStart(3, '0'), form, look, o);

  /* ---- MATCH: one body turns, the look changes on every half beat (seamless 8 s loop) ---- */
  const run = (form, looks, frames, o) => looks.map((l, i) => { const x = typeof l === 'string' ? [l] : l; return [frames, 'full', c(form, x[0], Object.assign({ t: i * frames / 30, n: frames }, o, x[1])), {}]; });
  films.match = { title: 'MATCH', cuts: run('knot', ['bit', 'dotsRed', 'engrave', 'bitCobalt', 'dotsBig', 'cmyk', 'ink', 'textBits', 'contour', 'dotsAcid', 'squares', 'hex', 'inkRed', 'lines', 'textRunes', 'bitCandy', 'rings', 'dotsCobalt', 'shapes', 'blueAcid',
    'bitBig', 'linesRed', 'text', 'led', 'inkCobalt', 'dots', 'textBlock', 'bitRed', 'diamonds', 'engrave', 'dotsBig', 'textKana', 'contour', 'dotsPink', 'blue', 'textSource', 'linesAcid', 'dotsRedInk', 'textArrows', 'bitCobalt'], 6, { zoom: [1.12, 1.12] }) };

  /* ---- TUNNEL: a flight, a new raster on every beat ---- */
  films.tunnel = { title: 'TUNNEL', cuts: run('tunnel', ['dotsBig', 'bitRed', 'lines', 'textBits', 'inkCobalt', 'squares', 'dotsAcid', 'engrave', 'bitCandy', 'rings', 'ink', 'linesRed', 'textBraille', 'dotsCobalt', 'shapes', 'bitBig', 'dotsRed', 'contour', 'blueAcid', 'dots'], 12, { seed: 7 }) };

  /* ---- TYPE: only characters ---- */
  const ty = [['tunnel', 'textBits'], ['gyro', 'text'], ['spike', 'textKana'], ['waves', 'textBraille'], ['knot', 'textSource'], ['ribbon', 'textRunes'], ['pillars', 'textBlock'], ['orbs', 'textMath'], ['cubes', 'textArrows'], ['rings', 'text']];
  films.type = { title: 'TYPE', cuts: ty.flatMap(([f, l], i) => { const o = { t: i * 0.7, n: 18 }; return i % 2 ? [[18, 'full', c(f, l, Object.assign(o, { zoom: [1.1, 1.35] })), {}], [6, 'full', c(f, l, Object.assign({}, o, { n: 6, t: o.t + 0.6, zoom: [1.35, 1.35], mag: 4 })), {}]] : [[24, 'full', c(f, l, Object.assign(o, { n: 24, zoom: [1.5, 1.1] })), {}]]; }) };

  /* ---- PULSE: the dot size jumps on the beat and falls back ---- */
  const pu = [['orbs', 'dots'], ['gyro', 'dotsRed'], ['ribbon', 'squares'], ['spike', 'dotsCobalt'], ['pillars', 'bit'], ['slices', 'lines'], ['knot', 'dotsAcid'], ['cubes', 'rings'], ['tower', 'dotsPink'], ['waves', 'dotsRedInk']];
  films.pulse = { title: 'PULSE', cuts: pu.flatMap(([f, l], i) => [0, 1].map(k => [12, 'full', c(f, l, { t: i * 0.8 + k * 0.4, n: 12, zoom: [1.15, 1.15], cell: l === 'bit' ? [48, 5] : [k ? 150 : 100, 14] }), {}])) };

  /* ---- CUTS: the long one ---- */
  const X = []; const add = (...a) => X.push(a);
  const S = (f, l, n, o) => c(f, l, Object.assign({ n }, o));
  /* 0-4: out of one dot */
  add(24, 'full', S('orbs', 'dots', 24, { cell: [420, 60], zoom: [1.7, 1.5], t: 1 })); add(12, 'full', S('orbs', 'dots', 12, { cell: [60, 26], zoom: [1.5, 1.4], t: 1.8 })); add(6, 'full', S('orbs', 'dotsRed', 6, { t: 2.2, zoom: [1.4, 1.4] })); add(6, 'full', S('orbs', 'bit', 6, { t: 2.4, zoom: [1.4, 1.4] }));
  /* 4-12: one body per beat */
  [['spike', 'bitRed'], ['tunnel', 'dotsBig'], ['knot', 'bitCobalt'], ['pillars', 'ink'], ['ribbon', 'dotsCobalt'], ['gyro', 'inkRed'], ['rings', 'rings'], ['slices', 'dotsAcid']].forEach(([f, l], i) => add(12, 'full', S(f, l, 12, { t: i * 0.9, v: 2, zoom: i % 2 ? [1.7, 1.15] : [1.05, 1.45] })));
  /* 12-16: match cuts */
  ['engrave', 'dotsRed', 'textBits', 'contour', 'squares', 'bitCandy', 'lines', 'inkCobalt'].forEach((l, i) => add(6, 'full', S('ribbon', l, 6, { t: 3 + i * 0.2, zoom: [1.25, 1.25] })));
  /* 16-18: flicker */
  ['spike', 'cubes', 'gyro', 'orbs', 'tower', 'knot', 'slices', 'rings'].forEach((f, i) => add(3, 'full', S(f, ['bitBig', 'dotsAcid', 'ink', 'dotsRedInk', 'lines', 'dotsPink', 'bit', 'dotsCobalt'][i], 3, { t: 2 + i, zoom: [1.3, 1.3] })));
  /* 18-22: DOT as a window */
  add(12, 'word', S('tunnel', 'dots', 12, { t: 5, v: 2 }), { text: 'DOT', bg: R(), fg: null }); add(12, 'word', S('gyro', 'dotsBig', 12, { t: 5, v: 2, zoom: [1.8, 2.4] }), { text: 'DOT', bg: '#0b0a09', fg: null, k: 1.25 });
  add(12, 'word', S('pillars', 'lines', 12, { t: 1, v: 2, zoom: [1.4, 1.8] }), { text: 'LINE', bg: '#2440ff', fg: null }); add(12, 'word', S('waves', 'engrave', 12, { t: 2, v: 2 }), { text: 'LINE', bg: '#0b0a09', fg: '#2440ff', k: 1.1 });
  /* 22-26: strips */
  const st = ['dotsRed', 'bit', 'dotsAcid', 'lines', 'inkCobalt', 'bitCandy'].map((l, i) => S('knot', l, 48, { t: 1, v: 1.5, zoom: [1.3, 1.6] }));
  add(12, 'strips', st.slice(0, 2), { off: 0 }); add(12, 'strips', st.slice(1, 4), { off: 12 }); add(12, 'strips', st, { off: 24 }); add(12, 'bars', st, { off: 36 });
  /* 26-30: TYPE */
  add(12, 'full', S('tunnel', 'textBits', 12, { t: 6, v: 2 })); add(12, 'full', S('spike', 'textKana', 12, { t: 1, zoom: [1.4, 1.6], mag: 5 })); add(12, 'full', S('spike', 'textKana', 12, { t: 1.4, zoom: [1.4, 1.6] })); add(12, 'word', S('waves', 'textBraille', 12, { t: 3, v: 2 }), { text: 'TYPE', bg: R(), fg: null });
  /* 30-34: out of the raster */
  add(24, 'zoom', S('pillars', 'ink', 24, { t: 4, v: 1, png: 1 }), { from: 26, to: 1 }); add(12, 'zoom', S('gyro', 'bitRed', 12, { t: 2, zoom: [1.3, 1.3], png: 1 }), { from: 1, to: 9 }); add(12, 'zoom', S('gyro', 'inkCobalt', 12, { t: 2.4, zoom: [1.3, 1.3], png: 1 }), { from: 9, to: 1 });
  /* 34-38: the wall */
  const wl = [['orbs', 'dots'], ['knot', 'dotsRed'], ['rings', 'bit'], ['spike', 'dotsAcid'], ['pillars', 'blue'], ['tunnel', 'dotsCobalt'], ['cubes', 'bitCandy'], ['slices', 'lines'], ['ribbon', 'inkRed'], ['gyro', 'dotsPink'], ['waves', 'contour'], ['tower', 'bitCobalt']].map(([f, l], i) => S(f, l, 48, { t: i * 0.6, v: 1.5, zoom: [1.2, 1.2] }));
  add(12, 'wall', wl, { off: 0, cols: 2, step: 3 }); add(12, 'wall', wl, { off: 12, cols: 3, step: 1.3 }); add(12, 'wall', wl, { off: 24, cols: 4, step: 0.7 }); add(12, 'wall', wl, { off: 36, cols: 8, step: 0.18 });
  /* 38-42: color */
  [['orbs', 'cmyk'], ['cubes', 'bitCandy'], ['knot', 'hex'], ['waves', 'dotsPink'], ['tower', 'shapes'], ['spike', 'blueAcid'], ['rings', 'textBlock'], ['gyro', 'dotsCobalt']].forEach(([f, l], i) => add(6, 'full', S(f, l, 6, { t: i * 0.7, v: 2, zoom: i % 2 ? [1.6, 1.3] : [1.2, 1.5] })));
  /* 42-45: faster */
  const fl = ['dotsBig', 'bitRed', 'lines', 'dotsAcid', 'ink', 'textBits', 'dotsCobalt', 'squares', 'bitCandy', 'contour', 'dotsRed', 'engrave'];
  fl.forEach((l, i) => add(3, 'full', S(['tunnel', 'tunnel', 'spike', 'spike', 'gyro', 'gyro'][i % 6], l, 3, { t: 3 + i * 0.1, v: 2, zoom: [1.2 + i * 0.06, 1.2 + i * 0.06] })));
  /* 45-50: the name */
  add(6, 'word', S('pillars', 'bitBig', 6, { t: 1, zoom: [1.6, 1.6] }), { text: 'NOISE', bg: '#d8ff2a', fg: null }); add(54, 'end', S('tunnel', 'dots', 54, { t: 0, v: 1.5, zoom: [1, 1], cell: [140, 16] }));
  films.cuts = { title: 'CUTS', cuts: X };
  function R() { return '#ff3b1f'; }

  const API = { BEAT, FPS: 30, clips, films };
  if (typeof module !== 'undefined') module.exports = API; else root.DemoFilms = API;
})(typeof self !== 'undefined' ? self : this);
