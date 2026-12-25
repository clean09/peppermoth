'use strict';
/* DOT LAB - Phase 5 F6: SVG fuer weitere Stile (Linien/Kontur und ASCII). Reine Funktionen, Node-testbar.
   contourSvg: Marching Squares auf einem Helligkeitsraster (CPU), Linien als Pfade.
   asciiSvg:   ein <text> je Zeile (Monospace, feste Zellbreite per textLength), optional Farbe je Zeichen. */
(function (root) {
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const r1 = x => Math.round(x * 10) / 10;
  const hex2 = v => (v < 16 ? '0' : '') + v.toString(16);

  /* Marching-Squares-Faelle -> Kantenpaare. Kanten: 0 oben, 1 rechts, 2 unten, 3 links. Ecken a(x,y) b(x+1,y) c(x+1,y+1) d(x,y+1). */
  const CASES = [[], [[3, 0]], [[0, 1]], [[3, 1]], [[1, 2]], null, [[0, 2]], [[3, 2]], [[2, 3]], [[0, 2]], null, [[1, 2]], [[3, 1]], [[0, 1]], [[3, 0]], []];

  /* Linien einer Skalarflaeche g (gw x gh) bei allen ganzzahligen Werten. Liefert pro Wert Polylinien als [[x,y],...] in Gitterkoordinaten. */
  function isolines(g, gw, gh) {
    const byLevel = new Map();
    const add = (k, e1, e2) => { let a = byLevel.get(k); if (!a) byLevel.set(k, a = []); a.push(e1, e2); };
    const E = (kind, x, y) => kind * gw * gh + y * gw + x;   // kind 0: waagerechte Kante (x,y)-(x+1,y); 1: senkrecht (x,y)-(x,y+1)
    const edge = (side, x, y) => side === 0 ? E(0, x, y) : side === 1 ? E(1, x + 1, y) : side === 2 ? E(0, x, y + 1) : E(1, x, y);
    for (let y = 0; y < gh - 1; y++) for (let x = 0; x < gw - 1; x++) {
      const a = g[y * gw + x], b = g[y * gw + x + 1], c = g[(y + 1) * gw + x + 1], d = g[(y + 1) * gw + x];
      const lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d); if (hi - lo < 1e-9) continue;
      for (let k = Math.ceil(lo); k <= Math.floor(hi); k++) {
        const ci = (a >= k ? 1 : 0) | (b >= k ? 2 : 0) | (c >= k ? 4 : 0) | (d >= k ? 8 : 0);
        let segs = CASES[ci];
        if (segs === null) { const mid = (a + b + c + d) / 4 >= k; segs = ci === 5 ? (mid ? [[0, 1], [3, 2]] : [[3, 0], [1, 2]]) : (mid ? [[3, 0], [1, 2]] : [[0, 1], [3, 2]]); }
        for (const s of segs) add(k, edge(s[0], x, y), edge(s[1], x, y));
      }
    }
    const pt = (k, e) => {   // Lage des Schnittpunkts auf der Kante e bei Wert k
      const kind = (e / (gw * gh)) | 0, r = e - kind * gw * gh, y = (r / gw) | 0, x = r - y * gw;
      const v1 = g[y * gw + x], v2 = kind === 0 ? g[y * gw + x + 1] : g[(y + 1) * gw + x], t = v2 === v1 ? 0.5 : (k - v1) / (v2 - v1);
      return kind === 0 ? [x + t, y] : [x, y + t];
    };
    const out = [];
    byLevel.forEach((segs, k) => {
      const nb = new Map();
      for (let i = 0; i < segs.length; i += 2) {
        const p = segs[i], q = segs[i + 1];
        (nb.get(p) || nb.set(p, []).get(p)).push(q); (nb.get(q) || nb.set(q, []).get(q)).push(p);
      }
      const seen = new Set(), lines = [];
      const walk = start => {
        const seq = [start]; seen.add(start);
        for (let cur = start; ;) {
          const nx = (nb.get(cur) || []).find(n => !seen.has(n)); if (nx === undefined) break;
          seq.push(nx); seen.add(nx); cur = nx;
        }
        return seq;
      };
      nb.forEach((n, e) => { if (n.length === 1 && !seen.has(e)) lines.push(walk(e)); });   // offene Linien
      nb.forEach((n, e) => { if (!seen.has(e)) { const s = walk(e); s.push(s[0]); lines.push(s); } });   // geschlossene Schleifen
      lines.forEach(seq => out.push({ k, pts: seq.map(e => pt(k, e)) }));
    });
    return out;
  }

  function boxBlur(src, gw, gh, r) {
    if (r < 1) return src;
    r = Math.round(r);
    const tmp = new Float32Array(src.length), dst = new Float32Array(src.length);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { let s = 0, n = 0; for (let i = Math.max(0, x - r); i <= Math.min(gw - 1, x + r); i++) { s += src[y * gw + i]; n++; } tmp[y * gw + x] = s / n; }
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { let s = 0, n = 0; for (let j = Math.max(0, y - r); j <= Math.min(gh - 1, y + r); j++) { s += tmp[j * gw + x]; n++; } dst[y * gw + x] = s / n; }
    return dst;
  }

  /* rgba: Pixel des Bildes ohne Stil (W x H). o: type topo|engrave, levels, width, blur, cell, warp, flow, time, color, ink, paper. */
  function contourSvg(rgba, W, H, o) {
    const step = Math.max(1, Math.ceil(Math.max(W, H) / 900)), gw = Math.max(2, Math.ceil(W / step) + 1), gh = Math.max(2, Math.ceil(H / step) + 1);
    const px = (i, j) => (Math.min(H - 1, j * step) * W + Math.min(W - 1, i * step)) * 4;
    let L = new Float32Array(gw * gh);
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const p = px(i, j); L[j * gw + i] = (0.2126 * rgba[p] + 0.7152 * rgba[p + 1] + 0.0722 * rgba[p + 2]) / 255; }
    L = boxBlur(L, gw, gh, (o.blur || 0) / 2 / step);
    const engrave = o.type === 'engrave', cs = Math.max(1, o.cell || 5), phase = (o.time || 0) * (o.flow || 0), g = new Float32Array(gw * gh);
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      const l = L[j * gw + i];
      if (!engrave) g[j * gw + i] = l * (o.levels || 16) + phase;
      else { const X = Math.min(W, i * step), Y = H - Math.min(H, j * step); g[j * gw + i] = (Y + (l - 0.5) * o.warp * cs * 3 + Math.sin(X / cs * 0.12 + l * 2) * cs * 0.12 * o.warp) / cs + phase; }
    }
    const lines = isolines(g, gw, gh), groups = new Map(), CH = 24;
    let count = 0;
    const lumAt = (x, y) => L[Math.min(gh - 1, Math.round(y)) * gw + Math.min(gw - 1, Math.round(x))];
    for (const ln of lines) {
      const P = ln.pts;
      for (let s = 0; s < P.length - 1; s += CH - 1) {
        const part = P.slice(s, s + CH); if (part.length < 2) continue;
        const mid = part[part.length >> 1];
        let w = o.width, col = o.ink;
        if (engrave) { w = (1 - lumAt(mid[0], mid[1])) * o.width * cs; w = Math.round(w * 4) / 4; if (w < 0.15) continue; }
        if (o.color) { const p = px(Math.round(mid[0]), Math.round(mid[1])), f = engrave ? 0.85 : 1; col = '#' + [0, 1, 2].map(c => hex2(Math.min(255, (Math.round(rgba[p + c] * f) >> 4 << 4) + 8))).join(''); }
        const key = w + '|' + col;
        let d = 'M' + part.map(q => r1(q[0] * step) + ' ' + r1(q[1] * step)).join('L');
        const gp = groups.get(key); if (gp) gp.d += d; else groups.set(key, { w, col, d });
        count++;
      }
    }
    let svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '"><rect width="' + W + '" height="' + H + '" fill="' + esc(o.paper) + '"/><g fill="none" stroke-linecap="round" stroke-linejoin="round">';
    groups.forEach(gp => { svg += '<path stroke="' + esc(gp.col) + '" stroke-width="' + r1(gp.w * 100) / 100 + '" d="' + gp.d + '"/>'; });
    return { svg: svg + '</g></svg>', count };
  }

  /* lines: Textzeilen (volle Breite, mit Leerzeichen). colors: optional Zeilen von Hex-Farben je Zeichen. */
  function asciiSvg(o) {
    const cell = o.cell, W = o.W, H = o.H, font = o.font || '"Peppermoth Mono", Consolas, "DejaVu Sans Mono", Menlo, monospace', fs = r1(cell * 0.95);
    let s = '<svg xmlns="http://www.w3.org/2000/svg" xml:space="preserve" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '"><rect width="' + W + '" height="' + H + '" fill="' + esc(o.bg) + '"/>' +
      '<g font-family="' + esc(font) + '" font-size="' + fs + '" fill="' + esc(o.fg) + '">';
    let count = 0;
    o.lines.forEach((line, row) => {
      const txt = line.replace(/\s+$/, ''); if (!txt) return;
      let body = '';
      if (o.colors) {
        const cl = o.colors[row]; let i = 0;
        while (i < txt.length) { let j = i; while (j < txt.length && cl[j] === cl[i]) j++; body += '<tspan fill="' + cl[i] + '">' + esc(txt.slice(i, j)) + '</tspan>'; i = j; }
      } else body = esc(txt);
      s += '<text x="0" y="' + r1((row + 0.8) * cell) + '" textLength="' + r1(txt.length * cell) + '" lengthAdjust="spacing">' + body + '</text>'; count += txt.length;
    });
    return { svg: s + '</g></svg>', count };
  }

  const API = { isolines, boxBlur, contourSvg, asciiSvg };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.DotSvgMore = API;
})(typeof window !== 'undefined' ? window : globalThis);
