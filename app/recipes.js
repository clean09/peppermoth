/* DOT LAB - node recipes: curated aesthetics built from nodes (open them up, change everything) */
(function (root) {
  'use strict';
  const N = (id, type, x, y, p, inp, fx) => ({ id, type, x, y, p, in: inp || {}, fx });
  root.DotRecipes = [
    { name: 'Cybersigilism', cable: 'sigil', nodes: [
      N('s', 'source', 0, 0), N('a', 'adjust', 230, 0, { sat: 0, contrast: 45, exposure: -0.4 }, { in: 's' }),
      N('d', 'draw', 230, 200, { style: 'cybersigil', sym: 2, width: 7, color: '#e9ecf5', bg: '#000000' }),
      N('m', 'mix', 460, 60, { mode: 'screen', amt: 1 }, { a: 'a', b: 'd' }), N('g', 'fx', 690, 60, { thr: 0.6, amt: 1.1, rad: 8, tint: '#cfd8ff', dith: false }, { in: 'm' }, 'glow'),
      N('o', 'out', 920, 60, {}, { in: 'g' })] },
    { name: 'Y2K Chrome', cable: 'bone', nodes: [
      N('p', 'pattern', 0, 0, { type: 'liquidchrome', scale: 1.2, speed: 0.5, glow: 0.4, colA: '#05060c', colB: '#5d6a8a', colC: '#2a6fa0' }),
      N('t', 'text', 230, 0, { text: 'Y2K\nFOREVER', look: 'chrome', font: 'Peppermoth Display', size: 0.17, color2: '#7fd4ff', anim: 0.4 }, { in: 'p' }),
      N('h', 'fx', 460, 0, { amt: 0.25, scale: 2, speed: 0.6 }, { in: 't' }, 'holo'), N('sg', 'fx', 690, 0, { thr: 0.93, len: 70, amt: 0.6, rays: '4' }, { in: 'h' }, 'starglint'),
      N('o', 'out', 920, 0, {}, { in: 'sg' })] },
    { name: 'Acidwave', cable: 'vein', nodes: [
      N('s', 'source', 0, 0), N('gm', 'gradmap', 230, 0, { grad: 'custom', c1: '#0b0a12', c2: '#39ff14', c3: '#ff00e6', cycles: 2, speed: 0.15, holo: 0.3 }, { in: 's' }),
      N('w', 'fx', 460, 0, { amt: 0.35, scale: 1.4, speed: 0.4 }, { in: 'gm' }, 'warp'),
      N('p', 'pattern', 460, 200, { type: 'plasma', speed: 0.6, colA: '#0b0a12', colB: '#ff00e6', colC: '#39ff14' }),
      N('m', 'mix', 690, 60, { mode: 'overlay', amt: 0.55 }, { a: 'w', b: 'p' }), N('o', 'out', 920, 60, {}, { in: 'm' })] },
    { name: 'Cybercore', cable: 'sigil', nodes: [
      N('s', 'source', 0, 0), N('st', 'style', 230, 0, { style: { mode: 'ascii', ascii: { cell: 9, color: 'fg', fg: '#39ff14', bg: '#021006', edges: true } } }, { in: 's' }),
      N('p', 'pattern', 230, 200, { type: 'coderain', speed: 1.2, scale: 1.4, colA: '#000000', colB: '#39ff14', colC: '#b6ffb0' }),
      N('m', 'mix', 460, 60, { mode: 'screen', amt: 0.7 }, { a: 'st', b: 'p' }), N('r', 'fx', 690, 60, { amt: 4, ang: 0, jit: 0.3 }, { in: 'm' }, 'rgbsplit'),
      N('c', 'fx', 920, 60, { curve: 0.3, mask: 0.4, vig: 0.5, scan: 0.4 }, { in: 'r' }, 'crt'), N('o', 'out', 1150, 60, {}, { in: 'c' })] },
    { name: 'Zweiplattendruck', cable: 'mycel', nodes: [
      N('s', 'source', 0, 100),
      N('p1', 'style', 230, 0, { style: { mode: 'halftone', ht: { mode: 'mono', cell: 7, angle: 15, ink: '#ff48b0', paper: '#f4efe4' } } }, { in: 's' }),
      N('p2', 'style', 230, 220, { style: { mode: 'halftone', ht: { mode: 'mono', cell: 7, angle: 75, ink: '#0078bf', paper: '#f4efe4', mis: 0.4 } } }, { in: 's' }),
      N('m', 'mix', 460, 100, { mode: 'multiply', amt: 1 }, { a: 'p1', b: 'p2' }), N('g', 'fx', 690, 100, { amt: 0.8, size: 1.6, shift: 6 }, { in: 'm' }, 'risograin'),
      N('o', 'out', 920, 100, {}, { in: 'g' })] },
    { name: 'Synthwave', cable: 'vein', nodes: [
      N('p', 'pattern', 0, 0, { type: 'synthwave', speed: 0.8, colA: '#120024', colB: '#ff2bd6', colC: '#ffb000' }),
      N('s', 'source', 0, 200), N('gm', 'gradmap', 230, 200, { grad: 'custom', c1: '#1a0033', c2: '#ff2bd6', c3: '#ffe600' }, { in: 's' }),
      N('m', 'mix', 460, 60, { mode: 'screen', amt: 0.85 }, { a: 'p', b: 'gm' }), N('sc', 'fx', 690, 60, { per: 4, dark: 0.35, speed: 0.2 }, { in: 'm' }, 'scan'),
      N('g', 'fx', 920, 60, { thr: 0.5, amt: 1, rad: 14, tint: '#ff9be8' }, { in: 'sc' }, 'glow'), N('o', 'out', 1150, 60, {}, { in: 'g' })] },
    { name: 'Glitch-Kunst', cable: 'vein', nodes: [
      N('s', 'source', 0, 0), N('d', 'fx', 230, 0, { amt: 45, block: 70, rate: 6, rgb: true }, { in: 's' }, 'displace'),
      N('sc', 'fx', 460, 0, { amt: 0.55, rows: 36, dir: 'h' }, { in: 'd' }, 'scanner'), N('r', 'fx', 690, 0, { amt: 6, ang: 0, jit: 0.6 }, { in: 'sc' }, 'rgbsplit'),
      N('j', 'fx', 920, 0, {}, { in: 'r' }, 'jpeg'), N('o', 'out', 1150, 0, {}, { in: 'j' })] },
    { name: 'Grunge-Neuauflage', cable: 'mycel', nodes: [
      N('s', 'source', 0, 0), N('pc', 'fx', 230, 0, { amt: 0.85, thr: 0.48, toner: 0.6, streak: 0.5, gens: 3 }, { in: 's' }, 'photocopy'),
      N('pp', 'fx', 460, 0, { amt: 0.7 }, { in: 'pc' }, 'paper'), N('gr', 'fx', 690, 0, { amt: 0.35, size: 1.6 }, { in: 'pp' }, 'grain'),
      N('v', 'fx', 920, 0, { amt: 0.55, soft: 0.6 }, { in: 'gr' }, 'vignette'), N('o', 'out', 1150, 0, {}, { in: 'v' })] },
    { name: 'Hexatron', cable: 'sigil', nodes: [
      N('s', 'source', 0, 0), N('a', 'adjust', 230, 0, { exposure: -0.6, sat: 0.6, temp: -30 }, { in: 's' }),
      N('p', 'pattern', 230, 200, { type: 'hexgrid', scale: 1.6, speed: 0.6, glow: 1.4, colA: '#000000', colB: '#00e5ff', colC: '#ffb000' }),
      N('m', 'mix', 460, 60, { mode: 'screen', amt: 0.9 }, { a: 'a', b: 'p' }), N('g', 'fx', 690, 60, { thr: 0.55, amt: 1.3, rad: 12, tint: '#7fefff' }, { in: 'm' }, 'glow'),
      N('o', 'out', 920, 60, {}, { in: 'g' })] },
    { name: 'Hypnose-Poster', cable: 'bone', nodes: [
      N('s', 'source', 0, 0), N('p', 'pattern', 0, 200, { type: 'spiral', speed: 0.6, scale: 1.4, colA: '#000000', colB: '#ffffff', colC: '#ff3b1f' }),
      N('m', 'mix', 230, 80, { mode: 'difference', amt: 1 }, { a: 's', b: 'p' }), N('ps', 'fx', 460, 80, { levels: 2, duo: true, thr: 0.5, lo: '#0b0a12', hi: '#efeae0' }, { in: 'm' }, 'posterize'),
      N('o', 'out', 690, 80, {}, { in: 'ps' })] },
    { name: 'Dunkles Ornament', cable: 'thorn', nodes: [
      N('s', 'source', 0, 0), N('st', 'style', 230, 0, { style: { mode: 'contour', contour: { type: 'engrave', levels: 22, width: 1, ink: '#e9e4d8', paper: '#0b0a0a' } } }, { in: 's' }),
      N('t', 'text', 460, 0, { text: 'Memento', font: 'Georgia', look: 'fill', size: 0.14, y: 0.84, color: '#e9e4d8' }, { in: 'st' }),
      N('v', 'fx', 690, 0, { amt: 0.75, soft: 0.5 }, { in: 't' }, 'vignette'), N('o', 'out', 920, 0, {}, { in: 'v' })] },
    { name: 'Vaporwave', cable: 'vein', nodes: [
      N('s', 'source', 0, 0), N('gm', 'gradmap', 230, 0, { grad: 'custom', c1: '#2b1055', c2: '#ff71ce', c3: '#01cdfe' }, { in: 's' }),
      N('p', 'pattern', 230, 200, { type: 'grid', scale: 2, colA: '#000000', colB: '#ff71ce', colC: '#01cdfe' }),
      N('m', 'mix', 460, 60, { mode: 'screen', amt: 0.4 }, { a: 'gm', b: 'p' }), N('sc', 'fx', 690, 60, { per: 3, dark: 0.25, speed: 0 }, { in: 'm' }, 'scan'),
      N('o', 'out', 920, 60, {}, { in: 'sc' })] },
    { name: 'Topografie (Gorpcore)', cable: 'mycel', nodes: [
      N('s', 'source', 0, 0), N('a', 'adjust', 230, 0, { sat: 0.55, temp: 18, contrast: 10 }, { in: 's' }),
      N('p', 'pattern', 230, 200, { type: 'topo', scale: 1.3, speed: 0.1, colA: '#efe6d2', colB: '#6b4f2a', colC: '#c4572a' }),
      N('m', 'mix', 460, 60, { mode: 'multiply', amt: 0.85 }, { a: 'a', b: 'p' }), N('o', 'out', 690, 60, {}, { in: 'm' })] },
    { name: 'Bauhaus-Neuauflage', cable: 'bone', nodes: [
      N('p', 'pattern', 0, 0, { type: 'bauhaus', scale: 1.2, speed: 0.2, colA: '#efe6d2', colB: '#d62828', colC: '#003f88' }),
      N('s', 'source', 0, 200), N('st', 'style', 230, 200, { style: { mode: 'halftone', ht: { mode: 'mono', cell: 9, ink: '#141210', paper: '#ffffff' } } }, { in: 's' }),
      N('m', 'mix', 460, 80, { mode: 'multiply', amt: 1 }, { a: 'p', b: 'st' }), N('o', 'out', 690, 80, {}, { in: 'm' })] },
    { name: 'Neo-Tribal', cable: 'thorn', nodes: [
      N('s', 'source', 0, 0), N('ps', 'fx', 230, 0, { levels: 2, duo: true, thr: 0.55, lo: '#141210', hi: '#efeae0' }, { in: 's' }, 'posterize'),
      N('d', 'draw', 460, 0, { style: 'neotribal', sym: 2, color: '#141210', bg: '#efeae0' }, { in: 'ps' }), N('o', 'out', 690, 0, {}, { in: 'd' })] },
    { name: 'Cyber-Goth', cable: 'thorn', nodes: [
      N('s', 'source', 0, 0), N('a', 'adjust', 230, 0, { sat: 0, contrast: 55 }, { in: 's' }),
      N('gm', 'gradmap', 460, 0, { grad: 'custom', c1: '#050505', c2: '#2a0b3e', c3: '#39ff14' }, { in: 'a' }),
      N('d', 'draw', 460, 200, { style: 'barbed', color: '#39ff14', bg: '#000000' }),
      N('m', 'mix', 690, 60, { mode: 'screen', amt: 1 }, { a: 'gm', b: 'd' }), N('st', 'fx', 920, 60, { amt: 0.35, roll: 0.4, lines: 0.3 }, { in: 'm' }, 'static'),
      N('o', 'out', 1150, 60, {}, { in: 'st' })] },
    { name: 'Gewitter', cable: 'vein', nodes: [
      N('s', 'source', 0, 0), N('a', 'adjust', 230, 0, { exposure: -0.8, temp: -40 }, { in: 's' }),
      N('p', 'pattern', 230, 200, { type: 'lightning', speed: 1, glow: 1.6, colA: '#000000', colB: '#cfe3ff', colC: '#8a5cff' }),
      N('m', 'mix', 460, 60, { mode: 'screen', amt: 1 }, { a: 'a', b: 'p' }), N('sg', 'fx', 690, 60, { thr: 0.8, len: 90, amt: 1.2, rays: '6' }, { in: 'm' }, 'starglint'),
      N('o', 'out', 920, 60, {}, { in: 'sg' })] },
    { name: 'Endlos-Tunnel', cable: 'mycel', nodes: [
      N('p', 'pattern', 0, 0, { type: 'rays', speed: 0.8, scale: 1, colA: '#000000', colB: '#ff3b1f', colC: '#ffe600' }),
      N('t', 'transform', 230, 0, { scale: 0.55, spin: 0.15 }, { in: 'p' }),
      N('f', 'feedback', 460, 0, { mode: '0', decay: 0.95, zoom: 1.025, rot: 1.2, hue: 0.04 }, { in: 't' }),
      N('gm', 'gradmap', 690, 0, { grad: 'sunset', cycles: 2, speed: 0.1, amt: 0.7 }, { in: 'f' }), N('o', 'out', 920, 0, {}, { in: 'gm' })] }
  ];
})(typeof self !== 'undefined' ? self : this);
