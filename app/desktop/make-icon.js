'use strict';
/* Erzeugt desktop/app.ico aus dem Motten-Zeichen (brand.js, nur gelesen; Quelle des Zeichens: tools/mothmark.js).
   Aufruf: node desktop/make-icon.js            -> schreibt desktop/app.ico (16, 24, 32, 48, 64, 128, 256 px)
           node desktop/make-icon.js --png <ordner>   -> schreibt zusaetzlich je Groesse eine PNG-Datei (zum Ansehen)
   Ohne Fremdbibliothek: ein kleiner Pfad-Rasterer (Polygone, Ellipsen, Bezier-Linien) mit 8x8-Ueberabtastung, dann PNG per zlib.
   Bis 24 px dienen die handgesetzten Kleinformen SMALL aus brand.js (sauber bei 16 px), darueber das vollstaendige Zeichen. */
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'brand.js'), 'utf8');
const grab = name => { const m = new RegExp('const ' + name + ' = (".*"|\\{.*\\});').exec(SRC); if (!m) throw new Error(name + ' nicht in brand.js'); return JSON.parse(m[1]); };
const FULL = grab('SVG'), SMALL = grab('SMALL');

/* ---- Pfade lesen: M, L, Z, a (volle Ellipse), Q ---- */
function parsePath(d) {
  const polys = []; let cur = null, x = 0, y = 0;
  const re = /([MLQaZ])([^MLQaZ]*)/g; let m;
  while ((m = re.exec(d))) {
    const c = m[1], n = (m[2].match(/-?\d*\.?\d+(?:e-?\d+)?/g) || []).map(Number);
    if (c === 'M') { cur = [[n[0], n[1]]]; polys.push(cur); x = n[0]; y = n[1]; for (let i = 2; i + 1 < n.length; i += 2) { cur.push([n[i], n[i + 1]]); x = n[i]; y = n[i + 1]; } }
    else if (c === 'L') { for (let i = 0; i + 1 < n.length; i += 2) { cur.push([n[i], n[i + 1]]); x = n[i]; y = n[i + 1]; } }
    else if (c === 'Q') { for (let i = 0; i + 3 < n.length; i += 4) { const x1 = n[i], y1 = n[i + 1], x2 = n[i + 2], y2 = n[i + 3]; for (let k = 1; k <= 16; k++) { const t = k / 16, u = 1 - t; cur.push([u * u * x + 2 * u * t * x1 + t * t * x2, u * u * y + 2 * u * t * y1 + t * t * y2]); } x = x2; y = y2; } }
    else if (c === 'a') {
      /* Muster der Zeichen-Dateien: "M<x> <y>a rx ry 0 1 0 2rx 0 a rx ry 0 1 0 -2rx 0Z" = Ellipse mit Mittelpunkt (x+rx, y) */
      const rx = n[0], ry = n[1], cx = cur[0][0] + rx, cy = cur[0][1];
      cur.length = 0; for (let k = 0; k < 48; k++) { const a = k / 48 * 2 * Math.PI; cur.push([cx - Math.cos(a) * rx, cy + Math.sin(a) * ry]); }
      return polys;   // der zweite Halbbogen ist damit schon enthalten
    } else if (c === 'Z') { cur = null; }
  }
  return polys;
}
/* mehrere Ellipsen in einem Pfad ("...ZM...a..."): je Teilpfad einzeln lesen */
function parseSub(d) { const out = []; d.split(/(?=M)/).forEach(p => { if (p.trim()) out.push(...parsePath(p)); }); return out; }

/* ---- Rasterer ---- */
function makeCanvas(n) { return { n, a: new Uint8Array(n * n) }; }
function fillPoly(cv, pts, v) {   // Nonzero-Fuellung mit Scanlines; Koordinaten in Canvas-Pixeln
  const n = cv.n; let ymin = Infinity, ymax = -Infinity;
  for (const p of pts) { ymin = Math.min(ymin, p[1]); ymax = Math.max(ymax, p[1]); }
  for (let y = Math.max(0, Math.floor(ymin)); y <= Math.min(n - 1, Math.ceil(ymax)); y++) {
    const yc = y + 0.5, xs = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      if ((p[1] <= yc && q[1] > yc) || (q[1] <= yc && p[1] > yc)) xs.push([p[0] + (yc - p[1]) / (q[1] - p[1]) * (q[0] - p[0]), q[1] > p[1] ? 1 : -1]);
    }
    xs.sort((a, b) => a[0] - b[0]);
    let w = 0;
    for (let i = 0; i < xs.length - 1; i++) { w += xs[i][1]; if (w !== 0) { const x0 = Math.max(0, Math.round(xs[i][0])), x1 = Math.min(n, Math.round(xs[i + 1][0])); for (let x = x0; x < x1; x++) cv.a[y * n + x] = v; } }
  }
}
function strokeLine(cv, pts, wpx) {   // runde Enden und Ecken: Kreise entlang der Linie
  const r = wpx / 2, n = cv.n;
  const stamp = (cx, cy) => { for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(n - 1, Math.ceil(cy + r)); y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(n - 1, Math.ceil(cx + r)); x++) if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) cv.a[y * n + x] = 1; };
  for (let i = 0; i + 1 < pts.length; i++) { const p = pts[i], q = pts[i + 1], len = Math.hypot(q[0] - p[0], q[1] - p[1]), st = Math.max(1, Math.ceil(len / (r * 0.4))); for (let k = 0; k <= st; k++) stamp(p[0] + (q[0] - p[0]) * k / st, p[1] + (q[1] - p[1]) * k / st); }
}

/* das Zeichen als Maske (Byte je Unterpixel) in einem Quadrat der Kantenlaenge n; Rand: Anteil der Kante, der frei bleibt */
function mothMask(svg, n, fill) {
  const vb = /viewBox="([^"]+)"/.exec(svg)[1].split(/\s+/).map(Number), [vx, vy, vw, vh] = vb;
  const k = n * fill / Math.max(vw, vh), ox = (n - vw * k) / 2 - vx * k, oy = (n - vh * k) / 2 - vy * k;
  const tr = pts => pts.map(p => [p[0] * k + ox, p[1] * k + oy]);
  const cv = makeCanvas(n);
  const paths = [...svg.matchAll(/<path d="([^"]+)"([^>]*)\/>/g)];
  const maskInner = /<mask[^>]*>(.*?)<\/mask>/s.exec(svg);
  let holes = [];
  if (maskInner) { const h = /<path d="([^"]+)" fill="#000"\/>/.exec(maskInner[1]); if (h) holes = parseSub(h[1]); }
  for (const p of paths) {
    if (maskInner && maskInner[0].includes(p[1])) continue;   // Pfad der Maske selbst
    const attrs = p[2], isStroke = /stroke=/.test(attrs), masked = /mask=/.test(attrs);
    const polys = parseSub(p[1]);
    if (isStroke) { const sw = +(/stroke-width="([^"]+)"/.exec(attrs) || [0, 1])[1]; for (const pl of polys) strokeLine(cv, tr(pl), sw * k); continue; }
    if (masked) {
      const wing = makeCanvas(n); for (const pl of polys) fillPoly(wing, tr(pl), 1);
      for (const h of holes) fillPoly(wing, tr(h), 0);
      for (let i = 0; i < cv.a.length; i++) if (wing.a[i]) cv.a[i] = 1;
    } else for (const pl of polys) fillPoly(cv, tr(pl), 1);
  }
  return cv.a;
}

const SS = 8;
function icon(px) {
  const small = px <= 24 ? SMALL[px <= 16 ? '16' : '24'] : null;
  const N = px * SS, svg = small || FULL;
  const bg = [20, 18, 16], ink = [239, 234, 224];   // Tokens: Tinte #141210, Papier #efeae0
  const mask = mothMask(svg, N, small ? (px <= 16 ? 0.94 : 0.86) : 0.74);
  const rad = px * (px <= 16 ? 0.16 : 0.22) * SS;
  const buf = Buffer.alloc(px * px * 4);
  for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
    let cov = 0, tile = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const X = x * SS + sx + 0.5, Y = y * SS + sy + 0.5;
      const dx = Math.max(rad - X, 0, X - (N - rad)), dy = Math.max(rad - Y, 0, Y - (N - rad));
      if (dx * dx + dy * dy <= rad * rad) { tile++; if (mask[(y * SS + sy) * N + x * SS + sx]) cov++; }
    }
    const t = tile / (SS * SS), c = tile ? cov / tile : 0, o = (y * px + x) * 4;
    buf[o] = Math.round(bg[0] + (ink[0] - bg[0]) * c); buf[o + 1] = Math.round(bg[1] + (ink[1] - bg[1]) * c); buf[o + 2] = Math.round(bg[2] + (ink[2] - bg[2]) * c); buf[o + 3] = Math.round(255 * t);
  }
  return buf;
}
function png(px, rgba) {
  const crcT = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c >>> 0; }
  const crc = b => { let c = 0xffffffff; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(px, 0); ih.writeUInt32BE(px, 4); ih[8] = 8; ih[9] = 6;
  const raw = Buffer.alloc((px * 4 + 1) * px); for (let y = 0; y < px; y++) { raw[y * (px * 4 + 1)] = 0; rgba.copy(raw, y * (px * 4 + 1) + 1, y * px * 4, (y + 1) * px * 4); }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const sizes = [16, 24, 32, 48, 64, 128, 256], pngs = sizes.map(s => png(s, icon(s)));
const head = Buffer.alloc(6 + 16 * sizes.length); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
let off = head.length;
sizes.forEach((s, i) => { const o = 6 + 16 * i; head[o] = s >= 256 ? 0 : s; head[o + 1] = s >= 256 ? 0 : s; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(pngs[i].length, o + 8); head.writeUInt32LE(off, o + 12); off += pngs[i].length; });
fs.writeFileSync(path.join(__dirname, 'app.ico'), Buffer.concat([head, ...pngs]));
const pi = process.argv.indexOf('--png');
if (pi > 0) { const dir = process.argv[pi + 1]; fs.mkdirSync(dir, { recursive: true }); sizes.forEach((s, i) => fs.writeFileSync(path.join(dir, 'icon-' + s + '.png'), pngs[i])); }
console.log('app.ico: ' + sizes.join(', ') + ' px, ' + (off) + ' Byte');
