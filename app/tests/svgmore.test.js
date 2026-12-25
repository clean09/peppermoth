'use strict';
/* Phase 5 F6: svgmore.js (Kontur- und ASCII-SVG) */
const test = require('node:test'), assert = require('node:assert'), path = require('path');
const M = require(path.join(__dirname, '..', 'svgmore.js'));

/* Grundgeruest eines wohlgeformten SVG: ein Wurzelelement, Tags paarig/selbstschliessend, keine rohen & oder < im Text */
function wellFormed(svg) {
  assert.ok(svg.startsWith('<svg ') && svg.endsWith('</svg>'));
  const stack = [], re = /<(\/?)([a-zA-Z]+)([^<>]*?)(\/?)>/g; let m, last = 0;
  while ((m = re.exec(svg))) {
    const text = svg.slice(last, m.index); assert.ok(!/[<>]/.test(text) && !/&(?!amp;|lt;|gt;|quot;)/.test(text), 'Text: ' + text);
    last = re.lastIndex;
    if (m[4]) continue;
    if (m[1]) assert.strictEqual(stack.pop(), m[2]); else stack.push(m[2]);
  }
  assert.strictEqual(stack.length, 0);
}
/* Verlauf links dunkel -> rechts hell, RGBA */
function ramp(W, H) { const d = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = Math.round(x / (W - 1) * 255), i = (y * W + x) * 4; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; } return d; }
function disc(W, H) { const d = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const r = Math.hypot(x - W / 2, y - H / 2) / (W / 2), v = Math.round(Math.max(0, 1 - r) * 255), i = (y * W + x) * 4; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; } return d; }

test('isolines: senkrechte Linien bei einem Verlauf, Schleifen bei einer Kuppe', () => {
  const gw = 5, gh = 4, g = new Float32Array(gw * gh); for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) g[y * gw + x] = x * 0.5;   // Werte 0..2
  const L = M.isolines(g, gw, gh);
  assert.deepStrictEqual(L.map(l => l.k).sort(), [1, 2]);
  const k1 = L.find(l => l.k === 1);
  assert.ok(k1 && k1.pts.every(p => Math.abs(p[0] - 2) < 1e-9), 'Linie bei x = 2');
  assert.strictEqual(k1.pts.length, gh);
  // Kuppe: geschlossene Schleife
  const n = 9, h = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = 2 - Math.hypot(x - 4, y - 4) / 2;
  const loop = M.isolines(h, n, n).find(l => l.k === 1);
  assert.ok(loop.pts.length > 6);
  assert.deepStrictEqual(loop.pts[0], loop.pts[loop.pts.length - 1]);
});

test('contourSvg topo: Geruest, Pfade vorhanden, Strichstaerke und Farben', () => {
  const r = M.contourSvg(ramp(64, 40), 64, 40, { type: 'topo', levels: 8, width: 1.5, blur: 0, ink: '#141210', paper: '#efeae0', cell: 5, warp: 1, flow: 0, time: 0, color: false });
  wellFormed(r.svg);
  assert.ok(r.count >= 7, 'Linien: ' + r.count);
  assert.ok(/<path stroke="#141210" stroke-width="1.5" d="[ML\d. ]+"\/>/.test(r.svg));
  assert.ok(r.svg.includes('fill="#efeae0"') && r.svg.includes('viewBox="0 0 64 40"'));
  const d = disc(80, 80), r2 = M.contourSvg(d, 80, 80, { type: 'topo', levels: 6, width: 1, blur: 2, ink: '#000000', paper: '#ffffff', cell: 5, warp: 1, flow: 0, time: 0, color: true });
  wellFormed(r2.svg); assert.ok(r2.count > 5);
  assert.ok(/stroke="#[0-9a-f]{6}"/.test(r2.svg));
});

test('contourSvg Kupferstich: Linien mit unterschiedlicher Staerke', () => {
  const r = M.contourSvg(disc(120, 90), 120, 90, { type: 'engrave', width: 1, blur: 1, ink: '#101010', paper: '#f0f0f0', cell: 6, warp: 1, flow: 0, time: 0, color: false, levels: 16 });
  wellFormed(r.svg);
  const widths = new Set([...r.svg.matchAll(/stroke-width="([\d.]+)"/g)].map(m => m[1]));
  assert.ok(widths.size >= 2, 'Staerken: ' + [...widths]);
  assert.ok(r.count > 10);
});

test('asciiSvg: Text je Zeile, Maskierung, Farbe je Zeichen', () => {
  const lines = ['a<b&', '    ', ' -/|\\ '];
  const r = M.asciiSvg({ lines, cell: 10, W: 40, H: 30, fg: '#efeae0', bg: '#141210', font: 'Consolas, monospace' });
  wellFormed(r.svg);
  assert.strictEqual((r.svg.match(/<text /g) || []).length, 2, 'leere Zeile entfaellt');
  assert.ok(r.svg.includes('a&lt;b&amp;') && r.svg.includes('textLength="40"') && r.svg.includes('xml:space="preserve"'));
  assert.ok(r.svg.includes('fill="#141210"') && r.svg.includes('font-family="Consolas, monospace"'));
  const c = M.asciiSvg({ lines: ['abc'], colors: [['#112233', '#112233', '#445566']], cell: 8, W: 24, H: 8, fg: '#fff', bg: '#000' });
  wellFormed(c.svg);
  assert.ok(c.svg.includes('<tspan fill="#112233">ab</tspan><tspan fill="#445566">c</tspan>'));
});
