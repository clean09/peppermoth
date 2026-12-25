'use strict';
/* Erzeugt desktop/MothMark.cs aus dem Motten-Zeichen in brand.js (nur gelesen): die Umrisse als Punktlisten fuer das native Startbild der Exe.
   Aufruf: node desktop/make-moth.js   (nach einer Aenderung des Zeichens in brand.js; die erzeugte Datei steht im Repository) */
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'brand.js'), 'utf8');
const m = /const SVG = (".*");/.exec(SRC); if (!m) throw new Error('SVG nicht in brand.js');
const svg = JSON.parse(m[1]);

function parsePath(d) {
  const polys = []; let cur = null, x = 0, y = 0;
  const re = /([MLQaZ])([^MLQaZ]*)/g; let mm;
  while ((mm = re.exec(d))) {
    const c = mm[1], n = (mm[2].match(/-?\d*\.?\d+(?:e-?\d+)?/g) || []).map(Number);
    if (c === 'M') { cur = [[n[0], n[1]]]; polys.push(cur); x = n[0]; y = n[1]; for (let i = 2; i + 1 < n.length; i += 2) { cur.push([n[i], n[i + 1]]); x = n[i]; y = n[i + 1]; } }
    else if (c === 'L') { for (let i = 0; i + 1 < n.length; i += 2) { cur.push([n[i], n[i + 1]]); x = n[i]; y = n[i + 1]; } }
    else if (c === 'Q') { for (let i = 0; i + 3 < n.length; i += 4) { for (let k = 1; k <= 12; k++) { const t = k / 12, u = 1 - t; cur.push([u * u * x + 2 * u * t * n[i] + t * t * n[i + 2], u * u * y + 2 * u * t * n[i + 1] + t * t * n[i + 3]]); } x = n[i + 2]; y = n[i + 3]; } }
    else if (c === 'a') { const rx = n[0], ry = n[1], cx = cur[0][0] + rx, cy = cur[0][1]; cur.length = 0; for (let k = 0; k < 40; k++) { const a = k / 40 * 2 * Math.PI; cur.push([cx - Math.cos(a) * rx, cy + Math.sin(a) * ry]); } return polys; }
  }
  return polys;
}
const parseSub = d => d.split(/(?=M)/).filter(s => s.trim()).flatMap(parsePath);
const vb = /viewBox="([^"]+)"/.exec(svg)[1].split(/\s+/).map(Number);
const mask = /<mask[^>]*>(.*?)<\/mask>/s.exec(svg);
const holes = parseSub(/<path d="([^"]+)" fill="#000"\/>/.exec(mask[1])[1]);
const wings = [], body = [], ants = []; let antW = 0.55;
for (const p of svg.matchAll(/<path d="([^"]+)"([^>]*)\/>/g)) {
  if (mask[0].includes(p[1])) continue;
  if (/stroke=/.test(p[2])) { antW = +(/stroke-width="([^"]+)"/.exec(p[2]) || [0, 0.55])[1]; ants.push(...parseSub(p[1])); }
  else if (/mask=/.test(p[2])) wings.push(...parseSub(p[1]));
  else body.push(...parseSub(p[1]));
}
const fmt = list => 'new float[][] {\n' + list.map(pl => '        new float[] { ' + pl.map(q => q[0].toFixed(2) + 'f, ' + q[1].toFixed(2) + 'f').join(', ') + ' }').join(',\n') + '\n    }';
const out = `// Erzeugt von desktop/make-moth.js aus brand.js (Zeichen "Motte"); nicht von Hand aendern.
namespace DotLab;

/* Umrisse des Motten-Zeichens: je Polygon abwechselnd x, y im Koordinatensystem des Zeichens (ViewBox). */
static class MothMark
{
    public const float X = ${vb[0]}f, Y = ${vb[1]}f, W = ${vb[2]}f, H = ${vb[3]}f, AntennaWidth = ${antW}f;
    public static readonly float[][] Wings = ${fmt(wings)};
    public static readonly float[][] Holes = ${fmt(holes)};
    public static readonly float[][] Body = ${fmt(body)};
    public static readonly float[][] Antennae = ${fmt(ants)};
}
`;
fs.writeFileSync(path.join(__dirname, 'MothMark.cs'), out);
console.log('MothMark.cs: Fluegel ' + wings.length + ', Loecher ' + holes.length + ', Koerper ' + body.length + ', Fuehler ' + ants.length);
