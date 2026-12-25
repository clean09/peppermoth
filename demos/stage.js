'use strict';
/* Puts the rendered clips together, one film frame at a time. draw(ctx, film, frame, get): get(clip name, frame) returns the picture.
   Layouts: full, word (type as a window), strips, bars, zoom, wall, end. */
(function (root) {
  const W = 1920, H = 1080, K = '#0b0a09', B = '#efeae0', R = '#ff3b1f';
  const FONT = '"PM Display"', MONO = '"PM Mono"';
  const length = f => f.cuts.reduce((a, c) => a + c[0], 0);
  function find(film, n) { let a = 0; for (const c of film.cuts) { if (n < a + c[0]) return { cut: c, i: n - a }; a += c[0]; } return null; }
  /* the pictures one frame needs: [[clip, frame], ...] */
  function needs(film, n, clips) {
    const f = find(film, n), o = f.cut[3] || {}, names = [].concat(f.cut[2]);
    return names.map(k => [k, Math.min(clips[k].n - 1, f.i + (o.off || 0))]);
  }
  function word(x, img, o, punch) {
    x.fillStyle = o.bg; x.fillRect(0, 0, W, H);
    const c = word.c || (word.c = document.createElement('canvas')); c.width = W; c.height = H; const g = c.getContext('2d');
    g.font = '400 400px ' + FONT; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    let m = g.measureText(o.text); const w0 = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, h0 = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    const sx = W * (o.w || 0.94) / w0 * punch, sy = Math.min(H * (o.h || 0.86) / h0 * punch, sx * (o.stretch || 1.9));
    g.setTransform(sx, 0, 0, sy, W / 2 - (w0 / 2 - m.actualBoundingBoxLeft) * sx, (o.y || H / 2) + (m.actualBoundingBoxAscent - h0 / 2) * sy); g.fillText(o.text, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-in';
    if (o.fg) { g.fillStyle = o.fg; g.fillRect(0, 0, W, H); if (img) { g.globalCompositeOperation = 'source-atop'; const l = word.l || (word.l = document.createElement('canvas')); l.width = W; l.height = H; const y = l.getContext('2d'); y.fillStyle = o.fg; y.fillRect(0, 0, W, H); y.globalCompositeOperation = 'lighten'; y.drawImage(img, 0, 0, W, H); g.drawImage(l, 0, 0); } } else g.drawImage(img, 0, 0, W, H);   /* fg = colour of the shadows */
    x.drawImage(c, 0, 0);
  }
  function draw(x, film, n, get) {
    const { cut, i } = find(film, n), [len, layout, clip, opt] = cut, o = opt || {}, q = len > 1 ? i / (len - 1) : 1, f = i + (o.off || 0);
    const list = [].concat(clip), im = k => get(k, f);
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.fillStyle = K; x.fillRect(0, 0, W, H);
    if (layout === 'full') x.drawImage(im(list[0]), 0, 0, W, H);
    else if (layout === 'word') word(x, im(list[0]), o, (o.k || 1) * (1 + 0.05 * q));
    else if (layout === 'strips') { const m = list.length, w = W / m; list.forEach((k, j) => x.drawImage(im(k), j * w, 0, w, H, j * w, 0, w, H)); }
    else if (layout === 'bars') {
      const m = list.length * 2, h = H / m;
      for (let j = 0; j < m; j++) { const d = Math.round((j % 2 ? 1 : -1) * W * 0.32 * Math.pow(q, 3)), k = im(list[j % list.length]); x.drawImage(k, 0, j * h, W, h, d, j * h, W, h); if (d) x.drawImage(k, 0, j * h, W, h, d - Math.sign(d) * W, j * h, W, h); }
    } else if (layout === 'zoom') {
      const s = o.from * Math.pow(o.to / o.from, 1 - Math.pow(1 - q, 2)), w = W / s, h = H / s; x.imageSmoothingEnabled = s < 1.6;
      x.drawImage(im(list[0]), W * 0.52 - w * 0.52, H * 0.5 - h * 0.5, w, h, 0, 0, W, H);
    } else if (layout === 'wall') {
      const m = o.cols, w = W / m, h = H / m, off = Math.floor(i / 3);
      for (let j = 0; j < m * m; j++) x.drawImage(im(list[(j * 5 + Math.floor(j / m) + off) % list.length]), (j % m) * w, Math.floor(j / m) * h, w, h);
    } else if (layout === 'end') {
      const T = { text: 'PEPPERMOTH', w: 0.95, stretch: 3.4 };
      if (i < 3) word(x, null, Object.assign(T, { bg: R, fg: K }), 1.9); else if (i < 6) word(x, null, Object.assign(T, { bg: B, fg: K }), 1.35); else {
        word(x, im(list[0]), Object.assign(T, { bg: i < 9 ? B : K, fg: R }), 1);
        if (i >= 18) { x.fillStyle = B; x.font = '400 30px ' + MONO; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; const s = 'every frame made in the browser, by the app itself'; x.fillText(s.slice(0, (i - 17) * 4), W * 0.025, H - 52); x.textAlign = 'right'; if (i > 28) x.fillText('MIT', W * 0.975, H - 52); }
      }
    }
  }
  const API = { W, H, length, find, needs, draw };
  if (typeof module !== 'undefined') module.exports = API; else root.DemoStage = API;
})(typeof self !== 'undefined' ? self : this);
