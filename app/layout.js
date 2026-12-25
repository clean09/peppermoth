'use strict';
/* i18n-done (Stufe 15 B4): Vorlagen- und Reglernamen: Namen und Beschriftungen stehen als Daten (Schluessel) auf Deutsch, die Anzeige uebersetzt sie; englische Eintraege in lang/en-g4.js; BILD.EXE, Info, Hinweis, "1 Objekt", Bild sind Bildinhalt und bleiben */
/* DOT LAB - Stufe 6 E S5: Effekt "Aufbau" (id aufbau) und Belegungen des Baukasten-Slots "Aufbau".
   Der Aufbau ordnet das fertig behandelte Bild (alles in der Kette vor ihm) neu an: als Fenster mit Pop-ups, als Collage aus gerissenem Papier
   oder als strenges Raster. Die Schrift "nach dem Stil" liegt darueber.
   Aufbau in drei Teilen:
     1. plan(vorlage, A, { gap, seed }): REINE Geometrie (Node-testbar) im Planraum, Breite A = W/H, Hoehe 1, y nach unten.
        Ergebnis: Stuecke (Bildfelder mit Quellausschnitt, Drehung, Schatten), Fenster, Klebestreifen, Module.
     2. Zwei Canvas-Ebenen (nur Browser): "unten" (Papiergrund, Raster, Pop-up-Rahmen) und "oben" (Fensterrahmen des Hauptfensters,
        Klebestreifen, Index-Ziffern). Alle Masse haengen an der Hoehe (1 Planeinheit = H Pixel): ein Export in 2x sieht gleich proportioniert aus.
     3. Ein GPU-Pass (fx_layout): unten, dann die Stuecke der Reihe nach (das Bild wird als Textur in mehrere Felder gezeichnet; gerissene
        Kanten aus Rauschen mit festem Startwert, Papierrand, weicher Schatten), dann oben.
   Vereinfachung gegenueber dem Konzept (Slots je Vorlage fuer Bild, Schrift, Linie): Der Aufbau behandelt das fertige Bild als ein Ganzes;
   Schrift und Linie liegen ueber bzw. unter dem Aufbau, je nach Reihenfolge der Kette. */
(function (root) {
  const D = root.DotData || (typeof require !== 'undefined' ? require('./data.js').DotData : null);
  if (!D || !D.FX) return;
  const SH = root.DotShaders || null;
  const Stats = { call: 0, draw: 0, upload: 0 };
  const MAXP = 16;   // Stuecke je Pass (Raster begrenzt sich selbst)
  const TPL_SEED = { fenster: 11, collage: 23, raster: 37, block: 41, strahlen: 53, keil: 67 };
  const TPLS = [['fenster', 'Fenster'], ['collage', 'Collage'], ['raster', 'Raster'], ['block', 'Block'], ['strahlen', 'Strahlen'], ['keil', 'Keil']];

  const n = (k, label, min, max, step, def) => ({ k, label, min, max, step, def });
  const sel = (k, label, options, def) => ({ k, label, type: 'select', options, def });
  const col = (k, label, def) => ({ k, label, type: 'color', def });
  if (!D.FX.some(f => f.id === 'aufbau')) {
    D.FX.push({ id: 'aufbau', label: 'Aufbau', cat: 'Form', params: [
      sel('tpl', 'Vorlage', TPLS, 'collage'),
      n('gap', 'Abstand', 0, 1, 0.01, 0.5),
      col('paper', 'Papier', '#e8e2d4'), col('acc', 'Akzent', '#ff4a1c'),
      n('seed', 'Variante', 1, 99, 1, 1)
    ] });
  }

  /* ---------- Hilfen ---------- */
  function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const hexRgb = h => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h || '')); const v = m ? parseInt(m[1], 16) : 0x808080; return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
  const mixC = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  const css = (c, a) => 'rgba(' + c.map(x => Math.round(clamp(x, 0, 255))).join(',') + ',' + (a == null ? 1 : a) + ')';

  /* Quellausschnitt (Bildkoordinaten 0..1, y nach unten), der ein Feld cw x ch ausfuellt (cover), mit Zoom >= 1 um den Punkt (fx, fy) */
  function coverSrc(cw, ch, A, zoom, fx, fy) {
    const k = Math.max(cw / A, ch) * Math.max(1, zoom), uw = Math.min(1, cw / (k * A)), vh = Math.min(1, ch / k);
    const cx = clamp(fx, uw / 2, 1 - uw / 2), cy = clamp(fy, vh / 2, 1 - vh / 2);
    return [cx - uw / 2, cy - vh / 2, cx + uw / 2, cy + vh / 2];
  }
  const rectPiece = (kind, x0, y0, x1, y1, extra) => Object.assign({ kind, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0, rot: 0, src: [0, 0, 1, 1], tone: 0, shadow: 0, torn: 0 }, extra || {});

  /* ---------- Vorlage Fenster ---------- */
  function planFenster(A, gap, rng) {
    const m = 0.035 + 0.03 * gap, pw = Math.min(A * 0.34, 0.34), peek = pw - 0.014 - 0.03 * gap, flip = rng() < 0.5;
    const main = { x0: flip ? m + peek : m, y0: m, x1: flip ? A - m : A - m - peek, y1: 1 - m, bw: 0.006, tb: 0.05, sb: 0.03, title: 'BILD.EXE', main: true };
    const inner = w => [w.x0 + w.bw, w.y0 + w.bw + w.tb, w.x1 - w.bw, w.y1 - w.bw - (w.sb || 0)];
    const mkPop = (w, h, top, inset, title) => {
      const x0 = flip ? m + inset : A - m - inset - w;
      return { x0, y0: top, x1: x0 + w, y1: top + h, bw: 0.005, tb: 0.04, sb: 0, title, main: false };
    };
    const w1 = pw, w2 = pw * 0.85;
    const p1 = mkPop(w1, w1 * 0.8, m + 0.02 + rng() * 0.04, 0, 'Info');
    const h2 = w2 * 0.8, p2 = mkPop(w2, h2, 1 - m - 0.03 - rng() * 0.04 - h2, rng() * 0.02, 'Hinweis');
    const content = (w, zoom, fx, fy) => { const c = inner(w); return { c, src: coverSrc(c[2] - c[0], c[3] - c[1], A, zoom, fx, fy) }; };
    const pieces = [], windows = [p2, p1, main];
    [p2, p1].forEach(w => { const r = content(w, 2.4 + rng() * 1.0, 0.3 + rng() * 0.4, 0.3 + rng() * 0.4); pieces.push(rectPiece('img', r.c[0], r.c[1], r.c[2], r.c[3], { src: r.src })); w.content = r.c; });
    const mr = content(main, 1, 0.5, 0.5); main.content = mr.c;
    pieces.push(rectPiece('shadow', main.x0, main.y0, main.x1, main.y1, { shadow: 0.5 }));
    pieces.push(rectPiece('img', mr.c[0], mr.c[1], mr.c[2], mr.c[3], { src: mr.src }));
    return { tpl: 'fenster', A, pieces, windows, tapes: [], modules: null, flip };
  }

  /* ---------- Vorlage Collage ---------- */
  function planCollage(A, gap, rng) {
    const pieces = [], dom = { cx: A * (0.5 + (rng() - 0.5) * 0.03), cy: 0.5 + (rng() - 0.5) * 0.03, w: A * (0.74 - 0.08 * gap), h: 0.76 - 0.08 * gap, rot: (rng() - 0.5) * 0.08 };
    const smalls = 2 + (rng() < 0.5 ? 1 : 0);
    const anchors = [[0.2, 0.22], [0.82, 0.2], [0.84, 0.82], [0.17, 0.8]];
    for (let i = anchors.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = anchors[i]; anchors[i] = anchors[j]; anchors[j] = t; }
    const tones = [1, 2, 0], mkSmall = i => {
      const sw = Math.min(0.36, A * 0.4) * (0.85 + rng() * 0.3), sh = sw * (0.75 + rng() * 0.3), sgn = rng() < 0.5 ? -1 : 1;
      const a = anchors[i];
      return { kind: 'torn', cx: a[0] * A, cy: a[1], w: sw, h: sh, rot: sgn * (0.12 + rng() * 0.16), src: coverSrc(sw, sh, A, 1.6 + rng() * 1.0, 0.25 + rng() * 0.5, 0.25 + rng() * 0.5), tone: tones[i % 3], shadow: 0.4, torn: 0.011 };
    };
    const back = [];
    for (let i = 0; i < smalls - 1; i++) back.push(mkSmall(i));
    const front = mkSmall(smalls - 1);
    front.tone = 0; front.cx = (front.cx < A / 2 ? 0.16 : 0.84) * A; front.cy = front.cy < 0.5 ? 0.17 : 0.84;
    back.forEach(p => pieces.push(p));
    pieces.push({ kind: 'torn', cx: dom.cx, cy: dom.cy, w: dom.w, h: dom.h, rot: dom.rot, src: coverSrc(dom.w, dom.h, A, 1, 0.5, 0.5), tone: 0, shadow: 0.5, torn: 0.011, dominant: true });
    pieces.push(front);
    pieces.forEach((p, i) => { p.seed = Math.round(rng() * 90 + 3 + i); });
    /* Klebestreifen: zwei an den oberen Ecken des grossen Stuecks, einer am vordersten kleinen */
    const tapes = [], cr = Math.cos(dom.rot), sr = Math.sin(dom.rot);
    [-1, 1].forEach(sx => { const lx = sx * dom.w * 0.42, ly = -dom.h * 0.5; tapes.push({ cx: dom.cx + lx * cr - ly * sr, cy: dom.cy + lx * sr + ly * cr, w: 0.12, h: 0.034, rot: dom.rot + sx * (0.5 + rng() * 0.25) }); });
    tapes.push({ cx: front.cx, cy: front.cy - front.h * 0.48, w: 0.1, h: 0.03, rot: front.rot + (rng() - 0.5) * 0.4 });
    return { tpl: 'collage', A, pieces, windows: [], tapes, modules: null, dom };
  }

  /* ---------- Vorlage Raster ---------- */
  function planRaster(A, gap, rng) {
    const ax0 = 0.075, ay0 = 0.075, ax1 = A - 0.04, ay1 = 1 - 0.04, aw = ax1 - ax0, ah = ay1 - ay0, g = 0.006 + 0.02 * gap;
    const rows = 3, cols = clamp(Math.round(2.4 * aw / ah), 2, 4);
    const mw = (aw - (cols - 1) * g) / cols, mh = (ah - (rows - 1) * g) / rows, accent = Math.floor(rng() * cols * rows);
    const modules = [], pieces = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x0 = ax0 + c * (mw + g), y0 = ay0 + r * (mh + g), x1 = x0 + mw, y1 = y0 + mh, i = r * cols + c, flat = i === accent;
      modules.push({ i, c, r, x0, y0, x1, y1, flat });
      pieces.push(rectPiece(flat ? 'flat' : 'img', x0, y0, x1, y1, { src: [(x0 - ax0) / aw, (y0 - ay0) / ah, (x1 - ax0) / aw, (y1 - ay0) / ah] }));
    }
    return { tpl: 'raster', A, pieces, windows: [], tapes: [], modules, grid: { ax0, ay0, ax1, ay1, g, cols, rows } };
  }

  /* ---------- Stufe 11 F: Vorlage Block (harter Rahmen, versetzter Schatten, Farbflaeche) ---------- */
  function planBlock(A, gap, rng) {
    const off = 0.016 + 0.014 * gap, flip = rng() < 0.5, w = Math.min(A * 0.7, 0.9), h = 0.64;
    const cx = A * 0.5 + (flip ? -1 : 1) * A * 0.06 + (rng() - 0.5) * 0.03, cy = 0.55 + (rng() - 0.5) * 0.03;
    const x0 = cx - w / 2, y0 = cy - h / 2, x1 = cx + w / 2, y1 = cy + h / 2, aw = A * 0.46;
    const acc = { x0: flip ? A - 0.05 - aw : 0.05, y0: 0.07, w: aw, h: 0.56 };
    const pieces = [rectPiece('img', x0, y0, x1, y1, { src: coverSrc(w, h, A, 1, 0.5, 0.5) })];
    return { tpl: 'block', A, pieces, windows: [], tapes: [], modules: null, blk: { img: { x0, y0, x1, y1 }, acc, off, sticker: { cx: flip ? x0 + 0.02 : x1 - 0.02, cy: y0 + 0.01, r: 0.062 + 0.01 * rng() }, flip } };
  }

  /* ---------- Stufe 11 F: Vorlage Strahlen (Faecher/Sonne hinter dem Bild, Stufenrahmen) ---------- */
  function planStrahlen(A, gap, rng) {
    const w = Math.min(A * 0.74, 1.2), h = 0.78 - 0.04 * gap, cx = A / 2, cy = 0.5;   /* Stufe 13 L9: das Bild fuellt gut die Haelfte der Flaeche (vorher knapp ein Drittel) */
    const pieces = [rectPiece('img', cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2, { src: coverSrc(w, h, A, 1, 0.5, 0.5) })];
    const nr = 18 + 2 * Math.round(rng() * 4), ph = rng() * Math.PI / nr;
    return { tpl: 'strahlen', A, pieces, windows: [], tapes: [], modules: null, sun: { cx, cy, n: nr, ph }, rect: { x0: cx - w / 2, y0: cy - h / 2, x1: cx + w / 2, y1: cy + h / 2 }, steps: 3 };
  }

  /* ---------- Stufe 11 F: Vorlage Keil (Diagonale in Akzentfarbe, Teilbild gekippt) ---------- */
  function planKeil(A, gap, rng) {
    const rot = -(0.26 + 0.1 * rng()), w = Math.min(A * 0.5, 0.62), h = 0.56, cx = A * (0.56 + (rng() - 0.5) * 0.04), cy = 0.5 + (rng() - 0.5) * 0.04, off = 0.014 + 0.012 * gap;
    const pieces = [rectPiece('img', cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2, { rot, src: coverSrc(w, h, A, 1.15, 0.5, 0.5) })];
    const k = 0.5 + rng() * 0.2;
    return { tpl: 'keil', A, pieces, windows: [], tapes: [], modules: null, img: { cx, cy, w, h, rot }, off, wedge: [[-0.02 * A, 1.02], [A * 1.02, 0.04 + 0.06 * rng()], [A * 1.02, k]], circle: { cx: A * (0.12 + 0.05 * rng()), cy: 0.17 + 0.05 * rng(), r: 0.085 } };
  }

  function plan(tpl, A, o) {
    o = o || {}; const gap = clamp(o.gap == null ? 0.5 : +o.gap, 0, 1), seed = Math.round(o.seed || 1);
    const rng = mulberry32(seed * 7919 + (TPL_SEED[tpl] || 1));
    A = Math.max(0.2, +A || 1);
    if (tpl === 'fenster') return planFenster(A, gap, rng);
    if (tpl === 'raster') return planRaster(A, gap, rng);
    if (tpl === 'block') return planBlock(A, gap, rng);
    if (tpl === 'strahlen') return planStrahlen(A, gap, rng);
    if (tpl === 'keil') return planKeil(A, gap, rng);
    return planCollage(A, gap, rng);
  }

  /* Ausserer Rahmen eines gedrehten Stuecks */
  function bounds(pc) {
    const c = Math.abs(Math.cos(pc.rot)), s = Math.abs(Math.sin(pc.rot)), bw = pc.w * c + pc.h * s, bh = pc.w * s + pc.h * c;
    return { x0: pc.cx - bw / 2, y0: pc.cy - bh / 2, x1: pc.cx + bw / 2, y1: pc.cy + bh / 2 };
  }

  /* Uniform-Felder fuer den Pass */
  function toUniforms(pl, paper, acc) {
    const P = new Float32Array(MAXP * 4), Q = new Float32Array(MAXP * 4), S = new Float32Array(MAXP * 4), K = new Float32Array(MAXP * 4);
    const kinds = { img: 0, torn: 1, shadow: 2, flat: 3 }, list = pl.pieces.slice(0, MAXP);
    list.forEach((p, i) => {
      P.set([p.cx, p.cy, p.w / 2, p.h / 2], i * 4);
      Q.set([p.rot, p.torn || 0, (p.seed || 1) * 13.37 + i * 7.1, p.shadow || 0], i * 4);
      S.set(p.src, i * 4);
      K.set([kinds[p.kind] || 0, p.tone || 0, 0, 0], i * 4);
    });
    return { uN: list.length, uA: pl.A, uPc: P, uQc: Q, uSc: S, uKd: K, uPaper: hexRgb(paper).map(x => x / 255), uAcc: hexRgb(acc).map(x => x / 255) };
  }

  /* ---------- Shader ---------- */
  if (SH && SH._FX) {
    SH.fx_layout = SH._FX + `uniform sampler2D uUnder, uOver; uniform float uA, uN; uniform vec3 uPaper, uAcc;
uniform vec4 uPc[${MAXP}], uQc[${MAXP}], uSc[${MAXP}], uKd[${MAXP}];
float sdBox(vec2 p, vec2 h){ vec2 d = abs(p) - h; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }
void main(){
  vec2 P = vec2(vUv.x * uA, 1. - vUv.y);
  float aa = 1.5 / uRes.y;
  vec3 col = texture(uUnder, vUv).rgb;
  for (int i = 0; i < ${MAXP}; i++) {
    if (float(i) >= uN) break;
    vec4 p = uPc[i], q = uQc[i], s = uSc[i], k = uKd[i];
    int kind = int(k.x + .5);
    mat2 R = rot(-q.x);
    vec2 d = P - p.xy;
    if (q.w > 0.) {
      float sd = sdBox(R * (d - vec2(.004, .008)), p.zw);
      col *= 1. - q.w * (1. - smoothstep(-.012, .014, sd)) * .55;
    }
    if (kind == 2) continue;
    vec2 l = R * d;
    float sd = sdBox(l, p.zw);
    if (kind == 3) { col = mix(col, uAcc, 1. - smoothstep(-aa, 0., sd)); continue; }
    vec2 t = clamp(l / (2. * p.zw) + .5, 0., 1.);
    float lod = max(0., log2(max(1., ((s.z - s.x) * uRes.x) / max(1., 2. * p.z * uRes.y))));
    vec3 im = textureLod(uTex, vec2(mix(s.x, s.z, t.x), 1. - mix(s.y, s.w, t.y)), lod).rgb;
    float tone = k.y;
    if (tone > .5) {
      float g = clamp((lum(im) - .5) * 1.5 + .5, 0., 1.);
      im = tone < 1.5 ? vec3(g) : mix(uAcc * .12, mix(uAcc, vec3(1.), .55), smoothstep(.1, .9, g));
    }
    if (kind == 1) {
      float nz = vnoise(P * 70. + q.z) * .7 + vnoise(P * 210. + q.z * 3.) * .3;
      float e = -sd + (nz - .5) * q.y * 2.;
      float rim = q.y * .9 + (vnoise(P * 55. + q.z * 2.) - .5) * q.y * .8;
      vec3 pap = uPaper * (.9 + .1 * vnoise(P * 380.));
      vec3 c = mix(pap, im, smoothstep(rim - aa, rim + aa, e));
      col = mix(col, c, smoothstep(0., aa * 2., e));
    } else {
      col = mix(col, im, 1. - smoothstep(-aa, 0., sd));
    }
  }
  vec4 ov = texture(uOver, vUv);
  o = vec4(mix(col, ov.rgb, ov.a), 1.);
}`;
  }

  /* ---------- Canvas-Ebenen (nur Browser) ---------- */
  function drawWindow(ctx, w, s, o, hole) {
    const x0 = w.x0 * s, y0 = w.y0 * s, x1 = w.x1 * s, y1 = w.y1 * s, bw = w.bw * s, tb = w.tb * s, sb = (w.sb || 0) * s, lw = Math.max(1, 0.0022 * s);
    const c = w.content.map(v => v * s);
    ctx.save();
    if (hole) { ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.rect(c[0], c[1], c[2] - c[0], c[3] - c[1]); ctx.clip('evenodd'); }
    ctx.fillStyle = css(o.face); ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    ctx.fillStyle = css(o.light); ctx.fillRect(x0, y0, x1 - x0, lw); ctx.fillRect(x0, y0, lw, y1 - y0);
    ctx.fillStyle = css(o.shade); ctx.fillRect(x0, y1 - lw * 2, x1 - x0, lw * 2); ctx.fillRect(x1 - lw * 2, y0, lw * 2, y1 - y0);
    ctx.strokeStyle = css(o.ink); ctx.lineWidth = lw; ctx.strokeRect(x0 - lw / 2, y0 - lw / 2, x1 - x0 + lw, y1 - y0 + lw);
    /* Titelleiste mit Verlauf und Titel */
    const tx0 = x0 + bw, ty0 = y0 + bw, tw = x1 - x0 - 2 * bw, gr = ctx.createLinearGradient(tx0, 0, tx0 + tw, 0);
    gr.addColorStop(0, css(o.bar)); gr.addColorStop(1, css(mixC(o.bar, [20, 20, 24], 0.55)));
    ctx.fillStyle = gr; ctx.fillRect(tx0, ty0, tw, tb);
    ctx.fillStyle = css([255, 255, 255]); ctx.font = '700 ' + Math.round(tb * 0.52) + 'px "Peppermoth Mono", Consolas, monospace'; ctx.textBaseline = 'middle';
    ctx.fillText(w.title, tx0 + tb * 0.45, ty0 + tb * 0.54);
    const bs = tb * 0.72, by = ty0 + (tb - bs) / 2;
    for (let i = 0; i < 3; i++) {
      const bx = tx0 + tw - (3 - i) * (bs + tb * 0.12) - tb * 0.1;
      ctx.fillStyle = css(o.face); ctx.fillRect(bx, by, bs, bs);
      ctx.fillStyle = css(o.light); ctx.fillRect(bx, by, bs, lw); ctx.fillRect(bx, by, lw, bs);
      ctx.fillStyle = css(o.shade); ctx.fillRect(bx, by + bs - lw * 1.5, bs, lw * 1.5); ctx.fillRect(bx + bs - lw * 1.5, by, lw * 1.5, bs);
      ctx.strokeStyle = css(o.ink); ctx.lineWidth = Math.max(1, lw * 1.1); ctx.beginPath();
      const m = bs * 0.28, cx = bx + bs / 2, cy = by + bs / 2;
      if (i === 0) { ctx.moveTo(bx + m, by + bs - m * 1.2); ctx.lineTo(bx + bs - m, by + bs - m * 1.2); }
      else if (i === 1) ctx.rect(bx + m, by + m, bs - 2 * m, bs - 2 * m);
      else { ctx.moveTo(cx - bs * 0.2, cy - bs * 0.2); ctx.lineTo(cx + bs * 0.2, cy + bs * 0.2); ctx.moveTo(cx + bs * 0.2, cy - bs * 0.2); ctx.lineTo(cx - bs * 0.2, cy + bs * 0.2); }
      ctx.stroke();
    }
    /* Inhaltsrahmen (eingesunken) */
    ctx.fillStyle = css(o.shade); ctx.fillRect(c[0] - lw * 1.5, c[1] - lw * 1.5, c[2] - c[0] + lw * 3, lw * 1.5); ctx.fillRect(c[0] - lw * 1.5, c[1] - lw * 1.5, lw * 1.5, c[3] - c[1] + lw * 3);
    ctx.fillStyle = css(o.light); ctx.fillRect(c[0] - lw * 1.5, c[3], c[2] - c[0] + lw * 3, lw * 1.5); ctx.fillRect(c[2], c[1] - lw * 1.5, lw * 1.5, c[3] - c[1] + lw * 3);
    if (!hole) { ctx.fillStyle = css(mixC(o.face, [40, 40, 44], 0.5)); ctx.fillRect(c[0], c[1], c[2] - c[0], c[3] - c[1]); }
    if (sb > 0) {
      ctx.fillStyle = css(o.ink); ctx.font = '500 ' + Math.round(sb * 0.5) + 'px "Peppermoth Mono", Consolas, monospace';
      ctx.fillText('1 Objekt', c[0] + sb * 0.3, c[3] + lw * 2 + (y1 - bw - c[3] - lw * 2) * 0.5);
      ctx.fillText('Bild', c[2] - sb * 2.2, c[3] + lw * 2 + (y1 - bw - c[3] - lw * 2) * 0.5);
    }
    ctx.restore();
  }

  function drawTape(ctx, t, s) {
    ctx.save(); ctx.translate(t.cx * s, t.cy * s); ctx.rotate(t.rot);
    const w = t.w * s, h = t.h * s, z = h * 0.18;
    ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2);
    ctx.lineTo(w / 2, -h / 2);
    for (let i = 0; i < 5; i++) ctx.lineTo(w / 2 + (i % 2 ? -z : z * 0.3), -h / 2 + (i + 1) * h / 5);
    ctx.lineTo(-w / 2, h / 2);
    for (let i = 4; i >= 0; i--) ctx.lineTo(-w / 2 + (i % 2 ? z : -z * 0.3), -h / 2 + i * h / 5);
    ctx.closePath();
    ctx.fillStyle = 'rgba(244,232,176,0.62)'; ctx.fill();
    ctx.strokeStyle = 'rgba(120,100,40,0.22)'; ctx.lineWidth = Math.max(1, s * 0.0016); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.beginPath();
    for (let i = -w / 2 + h; i < w / 2; i += h * 0.9) { ctx.moveTo(i, -h / 2); ctx.lineTo(i - h * 0.5, h / 2); }
    ctx.stroke(); ctx.restore();
  }

  function colors(p) {
    const paper = hexRgb(p.paper), acc = hexRgb(p.acc), lum = (paper[0] * 0.3 + paper[1] * 0.59 + paper[2] * 0.11);
    const ink = lum > 120 ? [22, 20, 18] : [240, 238, 232];
    return { paper, acc, ink, face: mixC(paper, [150, 150, 154], 0.32), light: [250, 250, 250], shade: [70, 70, 76], bar: acc };
  }

  function drawUnder(ctx, pl, p, W, H) {
    const s = H, C = colors(p), A = pl.A;
    ctx.fillStyle = css(C.paper); ctx.fillRect(0, 0, W, H);
    if (pl.tpl === 'fenster') {
      /* Schreibtisch: feines Punktgitter */
      ctx.fillStyle = css(C.ink, 0.22);
      const st = 0.03 * s, r = Math.max(1, 0.0016 * s);
      for (let y = st / 2; y < H; y += st) for (let x = st / 2; x < W; x += st) ctx.fillRect(x, y, r, r);
      pl.windows.filter(w => !w.main).forEach(w => {
        ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.38)'; ctx.shadowBlur = 0.012 * s; ctx.shadowOffsetX = 0.006 * s; ctx.shadowOffsetY = 0.008 * s;
        ctx.fillStyle = css(C.face); ctx.fillRect(w.x0 * s, w.y0 * s, (w.x1 - w.x0) * s, (w.y1 - w.y0) * s); ctx.restore();
        drawWindow(ctx, w, s, Object.assign({}, C, { bar: mixC(C.acc, [96, 96, 104], 0.55) }), false);
      });
    } else if (pl.tpl === 'collage') {
      const rng = mulberry32((Math.round(p.seed) | 0) * 31 + 5);
      ctx.save(); ctx.translate(A * s * (0.3 + rng() * 0.4), s * (0.35 + rng() * 0.3)); ctx.rotate(-0.12 + rng() * 0.24);
      ctx.fillStyle = css(C.acc); ctx.fillRect(-A * s * 0.42, -s * 0.2, A * s * 0.84, s * 0.4); ctx.restore();
      ctx.fillStyle = css(C.ink, 0.1);
      for (let i = 0; i < 260; i++) { const x = rng() * W, y = rng() * H, r = (0.0006 + rng() * rng() * 0.0025) * s; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill(); }
    } else if (pl.tpl === 'block') {
      const B = pl.blk, a = B.acc, lw = Math.max(2, 0.011 * s), off = B.off * s, im = B.img;
      ctx.fillStyle = css(C.ink); ctx.fillRect((a.x0 + B.off) * s, (a.y0 + B.off) * s, a.w * s, a.h * s);
      ctx.fillStyle = css(C.acc); ctx.fillRect(a.x0 * s, a.y0 * s, a.w * s, a.h * s);
      ctx.strokeStyle = css(C.ink); ctx.lineWidth = lw; ctx.strokeRect(a.x0 * s, a.y0 * s, a.w * s, a.h * s);
      ctx.fillStyle = css(C.ink); ctx.fillRect(im.x0 * s + off, im.y0 * s + off, (im.x1 - im.x0) * s, (im.y1 - im.y0) * s);
    } else if (pl.tpl === 'strahlen') {
      const S = pl.sun, R = Math.hypot(A, 1) * s, g = ctx.createRadialGradient(S.cx * s, S.cy * s, 0.2 * s, S.cx * s, S.cy * s, R * 0.75);
      g.addColorStop(0, css(C.acc, 0.85)); g.addColorStop(1, css(C.acc, 0.16));
      ctx.fillStyle = g;
      for (let i = 0; i < S.n; i++) {
        const a0 = S.ph + (i * 2) * Math.PI / S.n, a1 = a0 + Math.PI / S.n;
        ctx.beginPath(); ctx.moveTo(S.cx * s, S.cy * s); ctx.lineTo(S.cx * s + Math.cos(a0) * R, S.cy * s + Math.sin(a0) * R); ctx.lineTo(S.cx * s + Math.cos(a1) * R, S.cy * s + Math.sin(a1) * R); ctx.closePath(); ctx.fill();
      }
    } else if (pl.tpl === 'keil') {
      const lw = Math.max(2, 0.009 * s), I = pl.img, W0 = pl.wedge;
      ctx.fillStyle = css(C.acc); ctx.beginPath(); W0.forEach((q, i) => (i ? ctx.lineTo(q[0] * s, q[1] * s) : ctx.moveTo(q[0] * s, q[1] * s))); ctx.closePath(); ctx.fill();
      ctx.fillStyle = css(C.ink); ctx.beginPath(); ctx.arc(pl.circle.cx * s, pl.circle.cy * s, pl.circle.r * s, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = css(C.ink); ctx.lineWidth = lw * 0.55; ctx.beginPath(); ctx.moveTo(W0[0][0] * s, (W0[0][1] - 0.07) * s); ctx.lineTo(W0[1][0] * s, (W0[1][1] - 0.07) * s); ctx.stroke();
      ctx.save(); ctx.translate((I.cx + pl.off) * s, (I.cy + pl.off) * s); ctx.rotate(I.rot); ctx.fillStyle = css(C.ink); ctx.fillRect(-I.w / 2 * s, -I.h / 2 * s, I.w * s, I.h * s); ctx.restore();
    } else if (pl.tpl === 'raster') {
      const G = pl.grid, lw = Math.max(1, 0.0014 * s);
      ctx.strokeStyle = css(C.ink, 0.55); ctx.lineWidth = lw; ctx.beginPath();
      const xs = [], ys = [];
      pl.modules.forEach(m => { if (m.r === 0) { xs.push(m.x0, m.x1); } if (m.c === 0) { ys.push(m.y0, m.y1); } });
      xs.forEach(x => { ctx.moveTo(x * s, 0.03 * s); ctx.lineTo(x * s, H - 0.012 * s); });
      ys.forEach(y => { ctx.moveTo(0.02 * s, y * s); ctx.lineTo(W - 0.012 * s, y * s); });
      ctx.stroke();
      /* Passkreuze in den Ecken */
      ctx.lineWidth = lw * 1.4; ctx.beginPath(); const cr = 0.012 * s;
      [[G.ax0, G.ay0], [G.ax1, G.ay0], [G.ax0, G.ay1], [G.ax1, G.ay1]].forEach(([x, y]) => { ctx.moveTo(x * s - cr, y * s); ctx.lineTo(x * s + cr, y * s); ctx.moveTo(x * s, y * s - cr); ctx.lineTo(x * s, y * s + cr); });
      ctx.stroke();
    }
  }

  function drawOver(ctx, pl, p, W, H) {
    const s = H, C = colors(p);
    ctx.clearRect(0, 0, W, H);
    if (pl.tpl === 'fenster') {
      const w = pl.windows.find(x => x.main);
      if (w) drawWindow(ctx, w, s, C, true);
    } else if (pl.tpl === 'collage') {
      pl.tapes.forEach(t => drawTape(ctx, t, s));
    } else if (pl.tpl === 'block') {
      const B = pl.blk, im = B.img, lw = Math.max(2, 0.011 * s), st = B.sticker;
      ctx.strokeStyle = css(C.ink); ctx.lineWidth = lw; ctx.lineJoin = 'miter'; ctx.strokeRect(im.x0 * s, im.y0 * s, (im.x1 - im.x0) * s, (im.y1 - im.y0) * s);
      ctx.beginPath(); ctx.arc((st.cx + B.off * 0.5) * s, (st.cy + B.off * 0.5) * s, st.r * s, 0, 6.2832); ctx.fillStyle = css(C.ink); ctx.fill();
      ctx.beginPath(); ctx.arc(st.cx * s, st.cy * s, st.r * s, 0, 6.2832); ctx.fillStyle = css(C.paper); ctx.fill(); ctx.stroke();
      ctx.fillStyle = css(C.ink); ctx.font = '800 ' + Math.round(st.r * s * 0.9) + 'px "Peppermoth Mono", Consolas, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('01', st.cx * s, st.cy * s + st.r * s * 0.04); ctx.textAlign = 'left';
    } else if (pl.tpl === 'strahlen') {
      const r = pl.rect, st = 0.016 * s, ch = 0.028 * s, lw = Math.max(1.5, 0.0035 * s);
      ctx.strokeStyle = css(C.acc); ctx.lineJoin = 'miter';
      for (let k = 0; k < pl.steps; k++) {
        const d = (0.006 + k * 0.016) * s, x0 = r.x0 * s - d, y0 = r.y0 * s - d, x1 = r.x1 * s + d, y1 = r.y1 * s + d, c = ch + k * st * 0.4;
        ctx.lineWidth = k === 0 ? lw * 2.2 : lw;
        ctx.beginPath(); ctx.moveTo(x0 + c, y0); ctx.lineTo(x1 - c, y0); ctx.lineTo(x1, y0 + c); ctx.lineTo(x1, y1 - c); ctx.lineTo(x1 - c, y1); ctx.lineTo(x0 + c, y1); ctx.lineTo(x0, y1 - c); ctx.lineTo(x0, y0 + c); ctx.closePath(); ctx.stroke();
      }
      ctx.fillStyle = css(C.acc);
      [[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]].forEach(q => { const dd = 0.03 * s; ctx.save(); ctx.translate(q[0] * s + (q[0] < pl.A / 2 ? -dd : dd), q[1] * s + (q[1] < 0.5 ? -dd : dd)); ctx.rotate(Math.PI / 4); const e = 0.0075 * s; ctx.fillRect(-e, -e, 2 * e, 2 * e); ctx.restore(); });
    } else if (pl.tpl === 'keil') {
      const I = pl.img, lw = Math.max(2, 0.009 * s);
      ctx.save(); ctx.translate(I.cx * s, I.cy * s); ctx.rotate(I.rot); ctx.strokeStyle = css(C.ink); ctx.lineWidth = lw; ctx.lineJoin = 'miter'; ctx.strokeRect(-I.w / 2 * s, -I.h / 2 * s, I.w * s, I.h * s); ctx.restore();
    } else if (pl.tpl === 'raster') {
      const fs = Math.round(0.017 * s), mono = ' "Peppermoth Mono", Consolas, monospace';
      ctx.textBaseline = 'middle';
      pl.modules.forEach(m => {
        const num = String(m.i + 1).padStart(2, '0');
        if (m.flat) {
          ctx.fillStyle = css(C.paper); ctx.font = '700 ' + Math.round(0.1 * s) + 'px' + mono;
          ctx.fillText(num, m.x0 * s + 0.012 * s, m.y1 * s - 0.06 * s);
        } else {
          const cw = 0.036 * s, ch = 0.022 * s;
          ctx.fillStyle = css(C.paper); ctx.fillRect(m.x0 * s, m.y0 * s, cw, ch);
          ctx.fillStyle = css(C.ink); ctx.font = '600 ' + fs + 'px' + mono; ctx.fillText(num, m.x0 * s + 0.006 * s, m.y0 * s + ch * 0.55);
        }
        if (m.r === 0) { ctx.fillStyle = css(C.ink); ctx.font = '500 ' + fs + 'px' + mono; ctx.fillText(String(m.c + 1), (m.x0 + 0.004) * s, 0.04 * s); }
        if (m.c === 0) { ctx.fillStyle = css(C.ink); ctx.font = '500 ' + fs + 'px' + mono; ctx.fillText('ABCDEFG'[m.r], 0.03 * s, (m.y0 + 0.014) * s); }
      });
    }
  }

  /* ---------- Hook ---------- */
  const caches = new Map();
  function hook(eng, e, f, next, c, run) {
    const p = e.p; if (!SH || !SH.fx_layout || typeof document === 'undefined') return f;
    Stats.call++;
    const W = c.W, H = c.H, id = String(e.uid != null ? e.uid : 'x'), seed = Math.round(p.seed) | 0;
    let slot = caches.get(id); if (!slot) { slot = { key: '', U: null, cvU: null, cvO: null }; caches.set(id, slot); }
    const key = [p.tpl, (+p.gap).toFixed(3), seed, p.paper, p.acc, W, H].join('|');
    const kU = 'aufU' + id, kO = 'aufO' + id;
    if (slot.key !== key || !eng[kU] || eng[kU + 'K'] !== key) {
      if (slot.key !== key) {
        const pl = plan(p.tpl, W / H, { gap: +p.gap, seed });
        if (!slot.cvU) { slot.cvU = document.createElement('canvas'); slot.cvO = document.createElement('canvas'); }
        slot.cvU.width = slot.cvO.width = W; slot.cvU.height = slot.cvO.height = H;
        drawUnder(slot.cvU.getContext('2d'), pl, p, W, H); drawOver(slot.cvO.getContext('2d'), pl, p, W, H);
        slot.U = toUniforms(pl, p.paper, p.acc); slot.key = key; Stats.draw++;
      }
      eng.overlayTex(slot.cvU, kU); eng.overlayTex(slot.cvO, kO); eng[kU + 'K'] = key; Stats.upload++;
    }
    if (f.mip) eng.mips(f);
    return run('fx_layout', Object.assign({ uUnder: eng[kU], uOver: eng[kO] }, slot.U));
  }
  root.DotFxExt = root.DotFxExt || {};
  root.DotFxExt.aufbau = hook;

  /* ---------- Baukasten-Slot "Aufbau" ---------- */
  const KIT = root.DotKit || (typeof require !== 'undefined' ? require('./kit.js') : null);
  const mk = (id, o) => ({ id, on: true, p: Object.assign(D.fxDef(id) ? D.fxDefaults(id) : {}, o) });   // "tile" wird erst in shaders4.js definiert: seine Werte stehen darum vollstaendig da
  /* Eigene Effekte des Slots: der neue Effekt "aufbau" und vier vorhandene, die das Bild neu anordnen (in keinem Look und keiner Bild-Belegung enthalten). */
  const OWN = ['aufbau', 'mirror', 'tile', 'frame', 'kaleido'];
  /* Belegungen: am Testbild _test/img102.jpg angesehen und eingestellt (siehe UMBAU-PROTOKOLL, Stufe 6 E) */
  const PRESETS = [
    { id: 'fenster', label: 'Fenster', fx: [mk('aufbau', { tpl: 'fenster', gap: 0.5, seed: 1 })] },
    { id: 'collage', label: 'Collage', fx: [mk('aufbau', { tpl: 'collage', gap: 0.5, seed: 1 })] },
    { id: 'raster', label: 'Raster', fx: [mk('aufbau', { tpl: 'raster', gap: 0.5, seed: 1, paper: '#f2f0ea' })] },
    { id: 'symmetrie', label: 'Symmetrie', fx: [mk('mirror', { mode: 'x' })] },
    { id: 'kacheln', label: 'Kacheln', fx: [mk('tile', { n: 2, mirror: true, gap: 0.02, gapcol: '#141210' })] },
    { id: 'werkrahmen', label: 'Werkrahmen', fx: [mk('frame', {})] }

  ];
  if (KIT && KIT.ownFx) {
    KIT.ownFx('aufbau', OWN);
    KIT.addPresets('aufbau', PRESETS.map(x => ({ id: x.id, label: x.label, patch: { fx: x.fx } })));
  }

  const API = { Stats, PRESETS, OWN, TPLS, MAXP, plan, bounds, toUniforms, coverSrc, caches };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotLayout = API;
})(typeof self !== 'undefined' ? self : this);
