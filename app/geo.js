/* DOT LAB - geometry layer: edge nodes, shapes, links (Delaunay etc.), motifs, labels, circle chains, grid systems */
(function (root) {
  'use strict';
  const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

  // edge map: RGBA rows bottom-up; R = gradient magnitude, G = luminance, B = angle
  function extract(px, ew, eh, p) {
    const target = Math.max(4, p.dens | 0), cell = Math.max(2, Math.sqrt(ew * eh / (target * 1.6)));
    const pts = [];
    for (let cy = 0; cy < eh; cy += cell) for (let cx = 0; cx < ew; cx += cell) {
      let best = -1, bx = 0, by = 0, ba = 0;
      for (let y = Math.floor(cy); y < Math.min(eh, cy + cell); y++) for (let x = Math.floor(cx); x < Math.min(ew, cx + cell); x++) {
        const i = (y * ew + x) * 4, m = px[i];
        if (m > best) { best = m; bx = x; by = y; ba = px[i + 2]; }
      }
      if (best / 255 > p.thr) pts.push({ x: (bx + 0.5) / ew, y: 1 - (by + 0.5) / eh, m: best / 255, a: (ba / 255 - 0.5) * Math.PI * 2 });
    }
    pts.sort((a, b) => b.m - a.m);
    return pts.slice(0, target);
  }

  // Bowyer-Watson triangulation, returns unique edges as index pairs
  function delaunay(P) {
    const n = P.length; if (n < 3) return [];
    let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
    P.forEach(p => { minX = Math.min(minX, p.X); minY = Math.min(minY, p.Y); maxX = Math.max(maxX, p.X); maxY = Math.max(maxY, p.Y); });
    const d = Math.max(maxX - minX, maxY - minY) * 20, mx = (minX + maxX) / 2, my = (minY + maxY) / 2;
    const V = P.map(p => [p.X, p.Y]).concat([[mx - d, my - d], [mx, my + d], [mx + d, my - d]]);
    let tris = [[n, n + 1, n + 2]];
    const circ = t => {
      const [ax, ay] = V[t[0]], [bx, by] = V[t[1]], [cx, cy] = V[t[2]];
      const D2 = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by)) || 1e-9;
      const ux = ((ax * ax + ay * ay) * (by - cy) + (bx * bx + by * by) * (cy - ay) + (cx * cx + cy * cy) * (ay - by)) / D2;
      const uy = ((ax * ax + ay * ay) * (cx - bx) + (bx * bx + by * by) * (ax - cx) + (cx * cx + cy * cy) * (bx - ax)) / D2;
      return [ux, uy, (ax - ux) ** 2 + (ay - uy) ** 2];
    };
    let cc = tris.map(circ);
    for (let i = 0; i < n; i++) {
      const [px, py] = V[i], bad = [], keep = [], keepC = [];
      tris.forEach((t, j) => { const c = cc[j]; if ((px - c[0]) ** 2 + (py - c[1]) ** 2 < c[2]) bad.push(t); else { keep.push(t); keepC.push(c); } });
      const edges = new Map();
      bad.forEach(t => { [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]].forEach(e => { const k = Math.min(e[0], e[1]) + '_' + Math.max(e[0], e[1]); edges.set(k, edges.has(k) ? null : e); }); });
      tris = keep; cc = keepC;
      edges.forEach(e => { if (e) { const t = [e[0], e[1], i]; tris.push(t); cc.push(circ(t)); } });
    }
    const out = new Map();
    tris.forEach(t => { if (t[0] >= n || t[1] >= n || t[2] >= n) return; [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]].forEach(e => { const a = Math.min(e[0], e[1]), b = Math.max(e[0], e[1]); out.set(a * 100000 + b, [a, b]); }); });
    return Array.from(out.values());
  }

  function drawShape(x, ctx, type, cx, cy, s, ang) {
    x.beginPath();
    switch (type) {
      case 'circle': x.arc(cx, cy, s, 0, Math.PI * 2); break;
      case 'square': x.rect(cx - s, cy - s, s * 2, s * 2); break;
      case 'diamond': x.moveTo(cx, cy - s); x.lineTo(cx + s, cy); x.lineTo(cx, cy + s); x.lineTo(cx - s, cy); x.closePath(); break;
      case 'cross': x.moveTo(cx - s, cy); x.lineTo(cx + s, cy); x.moveTo(cx, cy - s); x.lineTo(cx, cy + s); break;
      default: { const l = s * 0.6; x.moveTo(cx - s, cy - s + l); x.lineTo(cx - s, cy - s); x.lineTo(cx - s + l, cy - s); x.moveTo(cx + s, cy + s - l); x.lineTo(cx + s, cy + s); x.lineTo(cx + s - l, cy + s); }
    }
    x.stroke();
  }

  function draw(cv, W, H, k, p, px, ew, eh, t) {
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const x = cv.getContext('2d');
    x.clearRect(0, 0, W, H);
    const pts = extract(px, ew, eh, p);
    const N = pts.length, lw = Math.max(0.5, p.lineW * k);
    // motion program
    const loop = (t % 6) / 6;
    pts.forEach((q, i) => {
      q.X = q.x * W; q.Y = q.y * H; q.vis = 1; q.sc = 1;
      if (p.motion === 'pulse') q.sc = 1 + 0.35 * Math.sin(t * 3 + i * 0.7);
      else if (p.motion === 'orbit') { q.X += Math.cos(t * 1.4 + i) * 4 * k; q.Y += Math.sin(t * 1.4 + i) * 4 * k; }
      else if (p.motion === 'wave') q.X += Math.sin(q.y * 12 + t * 2.5) * 6 * k;
      else if (p.motion === 'scan') { const sy = ((t * 0.18) % 1.2) - 0.1; q.vis = q.y < sy ? 1 : Math.max(0, 1 - (q.y - sy) * 12); }
      else if (p.motion === 'assemble') q.vis = i / Math.max(1, N) < loop * 1.3 ? 1 : 0;
    });
    const V = pts.filter(q => q.vis > 0.02);
    x.lineCap = 'round'; x.lineJoin = 'round';
    // grid system
    if (p.grid !== 'none') drawGrid(x, W, H, k, p, px, ew, eh, t);
    // links
    x.strokeStyle = p.ink; x.lineWidth = lw;
    const maxD = p.maxDist * k;
    const seg = (a, b, alpha) => { x.globalAlpha = alpha * Math.min(a.vis, b.vis); x.beginPath(); x.moveTo(a.X, a.Y); x.lineTo(b.X, b.Y); x.stroke(); };
    const links = p.links;
    if (links === 'proximity' || links === 'hybrid') {
      V.forEach((a, i) => {
        const near = [];
        V.forEach((b, j) => { if (i !== j) { const d = Math.hypot(a.X - b.X, a.Y - b.Y); if (d < maxD) near.push([d, b]); } });
        near.sort((u, v) => u[0] - v[0]).slice(0, 3).forEach(([d, b]) => seg(a, b, (1 - d / maxD) * 0.9));
      });
    }
    if (links === 'delaunay' || links === 'hybrid') {
      delaunay(V).forEach(([i, j]) => { const a = V[i], b = V[j], d = Math.hypot(a.X - b.X, a.Y - b.Y); if (d < maxD * 1.6) seg(a, b, links === 'hybrid' ? 0.3 : Math.max(0.25, 1 - d / (maxD * 1.6))); });
    }
    if (links === 'chain') {
      const left = V.slice(); let cur = left.shift();
      while (left.length) {
        let bi = 0, bd = 1e9; left.forEach((b, j) => { const d = Math.hypot(cur.X - b.X, cur.Y - b.Y); if (d < bd) { bd = d; bi = j; } });
        const nx = left.splice(bi, 1)[0]; if (bd < maxD) seg(cur, nx, 0.9); cur = nx;
      }
    }
    if (links === 'radial' && V.length) { const c = V[0]; V.slice(1).forEach(b => { if (Math.hypot(c.X - b.X, c.Y - b.Y) < maxD * 4) seg(c, b, 0.45); }); }
    if (links === 'orthogonal') {
      V.forEach((a, i) => {
        let bd = 1e9, bb = null; V.forEach((b, j) => { if (i !== j) { const d = Math.hypot(a.X - b.X, a.Y - b.Y); if (d < bd) { bd = d; bb = b; } } });
        if (bb && bd < maxD) { x.globalAlpha = 0.85 * a.vis; x.beginPath(); x.moveTo(a.X, a.Y); x.lineTo(bb.X, a.Y); x.lineTo(bb.X, bb.Y); x.stroke(); }
      });
    }
    x.globalAlpha = 1;
    // shapes with size hierarchy (small / medium / hero)
    if (p.shape !== 'none') {
      V.forEach((q, i) => {
        const r = i / Math.max(1, V.length);
        const tier = r < 0.06 ? 1 : r < 0.28 ? 0.55 : 0.18;
        const base = p.minS + (p.maxS - p.minS) * (tier * p.hier + q.m * (1 - p.hier));
        const s = Math.max(1, base * k * 0.5 * q.sc);
        let type = p.shape;
        if (type === 'mixed') type = ['circle', 'square', 'diamond', 'cross', 'bracket'][Math.floor(hash(q.x * 97, q.y * 31) * 5)];
        x.globalAlpha = q.vis; x.strokeStyle = r < 0.06 ? p.acc : p.ink; x.lineWidth = lw * (r < 0.06 ? 1.6 : 1);
        drawShape(x, null, type, q.X, q.Y, s, q.a);
        if (p.tang) { const ta = q.a + Math.PI / 2, L = s * 1.8; x.beginPath(); x.moveTo(q.X - Math.cos(ta) * L, q.Y + Math.sin(ta) * L); x.lineTo(q.X + Math.cos(ta) * L, q.Y - Math.sin(ta) * L); x.globalAlpha = q.vis * 0.5; x.stroke(); }
      });
      x.globalAlpha = 1;
    }
    // anchor motifs on the strongest points
    // pick well separated anchor points for motifs and the circle chain
    const anchors = [];
    for (const q of V) { if (anchors.every(a => Math.hypot(a.X - q.X, a.Y - q.Y) > Math.min(W, H) * 0.22)) anchors.push(q); if (anchors.length >= 5) break; }
    if (p.motifs) {
      x.strokeStyle = p.acc; x.fillStyle = p.acc; x.lineWidth = lw;
      anchors.forEach((q, i) => {
        x.globalAlpha = q.vis;
        const R = (16 + i * 6) * k * q.sc, g = 5 * k;
        x.beginPath(); x.moveTo(q.X - R * 2.2, q.Y); x.lineTo(q.X - g, q.Y); x.moveTo(q.X + g, q.Y); x.lineTo(q.X + R * 2.2, q.Y);
        x.moveTo(q.X, q.Y - R * 2.2); x.lineTo(q.X, q.Y - g); x.moveTo(q.X, q.Y + g); x.lineTo(q.X, q.Y + R * 2.2); x.stroke();
        x.beginPath(); x.arc(q.X, q.Y, R, -Math.PI * 0.15 + t * 0.4, Math.PI * 0.55 + t * 0.4); x.stroke();
        x.setLineDash([3 * k, 3 * k]); x.strokeRect(q.X - R * 1.4, q.Y - R * 1.4, R * 2.8, R * 2.8); x.setLineDash([]);
      });
      x.globalAlpha = 1;
    }
    // coordinate labels
    if (p.labels) {
      const fs = Math.max(7, 8.5 * k);
      x.font = '700 ' + fs + 'px "Peppermoth Mono", monospace'; x.textBaseline = 'bottom';
      V.slice(0, 26).forEach((q, i) => {
        x.globalAlpha = q.vis * 0.9;
        const s = 'N' + String(i + 1).padStart(3, '0') + ' ' + String(Math.round(q.x * 1000)).padStart(4, '0') + '·' + String(Math.round((1 - q.y) * 1000)).padStart(4, '0');
        const tx = q.X + 6 * k, ty = q.Y - 5 * k, tw = x.measureText(s).width;
        x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(tx - 2 * k, ty - fs - 1 * k, tw + 4 * k, fs + 3 * k);
        x.fillStyle = i < 5 ? p.acc : p.ink; x.fillText(s, tx, ty);
      });
      x.globalAlpha = 1;
    }
    // circle chain growing from the strongest point
    if (p.chain && V.length) {
      const o = anchors[anchors.length > 1 ? 1 : 0] || V[0], ang = p.chainAng * Math.PI / 180 + (p.motion !== 'none' ? Math.sin(t * 0.3) * 0.15 : 0);
      let cx = o.X, cy = o.Y, r = p.chainR * k * 0.5;
      const circles = [];
      for (let i = 0; i < p.chainN; i++) {
        circles.push([cx, cy, r]);
        const r2 = r * p.chainRatio, d = (r + r2) * 0.82;
        cx += Math.cos(ang) * d; cy -= Math.sin(ang) * d; r = r2;
      }
      x.strokeStyle = p.ink; x.lineWidth = lw;
      circles.forEach(([a, b, rr]) => { x.beginPath(); x.arc(a, b, rr, 0, Math.PI * 2); x.stroke(); });
      x.fillStyle = p.acc;
      for (let i = 0; i < circles.length - 1; i++) {
        const [x0, y0, r0] = circles[i], [x1, y1, r1] = circles[i + 1], d = Math.hypot(x1 - x0, y1 - y0);
        if (d >= r0 + r1 || d <= Math.abs(r0 - r1)) continue;
        const a = (r0 * r0 - r1 * r1 + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, r0 * r0 - a * a));
        const mx = x0 + a * (x1 - x0) / d, my = y0 + a * (y1 - y0) / d;
        [[mx + hh * (y1 - y0) / d, my - hh * (x1 - x0) / d], [mx - hh * (y1 - y0) / d, my + hh * (x1 - x0) / d]].forEach(([ix, iy]) => { x.beginPath(); x.arc(ix, iy, 2.5 * k, 0, Math.PI * 2); x.fill(); });
      }
    }
    return cv;
  }

  function drawGrid(x, W, H, k, p, px, ew, eh, t) {
    const mods = p.gridMods | 0, gut = p.gutter * k;
    x.strokeStyle = p.ink; x.fillStyle = p.ink; x.lineWidth = Math.max(0.5, 0.6 * k);
    const fs = Math.max(6, 7.5 * k); x.font = '400 ' + fs + 'px "Peppermoth Mono", monospace';
    if (p.grid === 'drafting') {
      const step = Math.min(W, H) / mods;
      x.globalAlpha = 0.35;
      for (let gx = 0; gx <= W; gx += step / 4) { x.beginPath(); x.moveTo(gx, 0); x.lineTo(gx, H); x.lineWidth = Math.abs(gx % step) < 1 ? 0.9 * k : 0.35 * k; x.stroke(); }
      for (let gy = 0; gy <= H; gy += step / 4) { x.beginPath(); x.moveTo(0, gy); x.lineTo(W, gy); x.lineWidth = Math.abs(gy % step) < 1 ? 0.9 * k : 0.35 * k; x.stroke(); }
      x.globalAlpha = 0.9;
      for (let i = 0, gx = 0; gx <= W; gx += step, i++) { x.fillText(String(i).padStart(2, '0'), gx + 2 * k, fs + 2 * k); x.beginPath(); x.moveTo(gx, 0); x.lineTo(gx, 8 * k); x.stroke(); }
      for (let i = 0, gy = 0; gy <= H; gy += step, i++) { x.fillText(String(i).padStart(2, '0'), 2 * k, gy - 2 * k); }
      x.globalAlpha = 1; return;
    }
    // edge density lookup in the small map (rows bottom-up)
    const dens = (x0, y0, x1, y1) => {
      const ax = Math.floor(x0 / W * ew), bx = Math.ceil(x1 / W * ew), ay = Math.floor((1 - y1 / H) * eh), by = Math.ceil((1 - y0 / H) * eh);
      let s = 0, n = 0;
      for (let yy = Math.max(0, ay); yy < Math.min(eh, by); yy += 2) for (let xx = Math.max(0, ax); xx < Math.min(ew, bx); xx += 2) { s += px[(yy * ew + xx) * 4]; n++; }
      return n ? s / n / 255 : 0;
    };
    const rects = [];
    const minSz = Math.min(W, H) / mods;
    (function split(x0, y0, x1, y1, depth) {
      const w = x1 - x0, hgt = y1 - y0, d = dens(x0, y0, x1, y1);
      const want = depth < 2 || (d > p.thr * 0.6 && Math.max(w, hgt) > minSz * 1.5 && depth < 9);
      if (!want || rects.length > mods * 6) { rects.push([x0, y0, x1, y1, d, depth]); return; }
      const r = 0.35 + hash(x0 * 0.013 + depth, y0 * 0.017) * 0.3;
      if (w > hgt) { const m = x0 + w * r; split(x0, y0, m, y1, depth + 1); split(m, y0, x1, y1, depth + 1); }
      else { const m = y0 + hgt * r; split(x0, y0, x1, m, depth + 1); split(x0, m, x1, y1, depth + 1); }
    })(0, 0, W, H, 0);
    rects.forEach(([x0, y0, x1, y1, d, depth], i) => {
      const a = x0 + gut / 2, b = y0 + gut / 2, w = x1 - x0 - gut, hh = y1 - y0 - gut;
      if (w < 2 || hh < 2) return;
      const h1 = hash(i * 1.3, depth * 7.1);
      if (p.grid === 'fragment' && h1 < 0.18) { x.globalAlpha = 0.22; x.fillStyle = h1 < 0.06 ? p.acc : p.ink; x.fillRect(a, b, w, hh); x.fillStyle = p.ink; }
      x.globalAlpha = p.grid === 'editorial' ? 0.85 : 0.6; x.lineWidth = Math.max(0.5, 0.8 * k);
      x.strokeRect(a, b, w, hh);
      if (p.grid === 'data' || p.grid === 'editorial') {
        x.globalAlpha = 0.9; x.fillText((p.grid === 'data' ? 'IDX ' : '') + String(i + 1).padStart(2, '0') + (p.grid === 'data' ? ' · ' + d.toFixed(2) : ''), a + 3 * k, b + fs + 2 * k);
        if (p.grid === 'data') { x.globalAlpha = 0.5; x.fillRect(a + 3 * k, b + hh - 5 * k, (w - 6 * k) * Math.min(1, d * 3), 2 * k); }
      }
    });
    x.globalAlpha = 1;
  }

  root.DotGeo = { draw, delaunay, extract };
})(typeof self !== 'undefined' ? self : this);
