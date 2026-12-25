'use strict';
/* i18n-done (Stufe 15 B4): Erzeuger-, Format- und Reglernamen: Namen und Beschriftungen stehen als Daten (Schluessel) auf Deutsch, die Anzeige uebersetzt sie; englische Eintraege in lang/en-g4.js */
/* DOT LAB - Stufe 9 A: Erzeuger (window.DotMakers). Rein, ohne DOM, in Node testbar.

   Ein Erzeuger ist eine Bildquelle, die ihr Bild selbst zeichnet (Canvas 2D). makesrc.js macht das Canvas zur Quelle,
   danach laeuft alles wie bei einem Foto (Stil, Baukasten, Zonen, Buehne, Export). Dieses Modul kennt nur Register, Formate, Gruende und Kennung.

   register(id, def)   def = {
       label, family ('muster' | 'wuchs' | ...), animated: bool (Wachstum 0..1 wirkt), live: bool oder (p) => bool (optional: draw haengt von t ab, dann rechnet die Vorschau dauernd; als Funktion je nach Reglern, z. B. Wind an/aus),
       forceable: true (optional, Stufe 10 A: Erzeuger mit Geruest, der sich im Kraftfeld biegt; draw liest dann env.force = {F, extra, zoneAt} und nutzt DotForces.fieldAt),
       code: 'PF' (optional, 2 Buchstaben fuer die Kennung), thumbSeed: Zahl (optional, Startwert der Kachel-Vorschau),
       params: [ {k, label, min, max, step, def} | {k, label, opts:[[wert,'Text'],...], def} | {k, label, type:'chk', def} | {k, label, type:'txt', max (Zeichen), def} ],
       build(p, seed, W, H)                      -> model   (deterministisch: nur rng(seed), nie Math.random; Masse ueber unit(W, H))
       draw(ctx, model, p, W, H, t, prog, env)   zeichnet nur (prog 0..1 = Wachstum; t = Sekunden; env = {ink, paper, dark, ground})
       svg?(model, p, W, H, env)                 -> vollstaendiger SVG-Text (Hilfen: svgDoc, ground-Hintergrund)
       info?(model, p, prog)                     -> kurzer Text fuer die Statuszeile
       attr?(ras, model, p, W, H, t, prog, env)  zeichnet dieselbe Figur in einen Attribut-Zeichner (makeattr.js, Richtung/Teil/Alter ohne Kantenglaettung); attrColors?(model, p, env) -> 10 Hex-Farben je Teil-Platz }
   get(id), list(family?) (Reihenfolge der Anmeldung), defaults(id), norm(id, p) (fehlende Regler auffuellen, Zahlen begrenzen)
   formats() / format(id)    Plakat 2:3, Story 9:16, Desktop 16:10, Quadrat 1:1; lange Seite 1600 px (passt zu "Aufloesung 1600 px" und zum Demo-Bild 1600 x 1000)
   grounds() / groundEnv(id) / drawGround(ctx, ground, W, H, seed) / groundSvg(ground, W, H, seed)
   code(id, seed, p)         Kennung "PF-0042·3A": Erzeuger-Kuerzel, Startwert (4 Stellen), 2 Zeichen aus den Reglern
   model(id, p, seed, W, H)  Modell, je Erzeuger genau ein Eintrag zwischengespeichert (Schluessel id + seed + W + H + Regler)
   paint(ctx, state, W, H, t, opt)  Grund + Erzeuger in ein Canvas: state = {kind, seed, ground, grow, p:{<kind>:{...}}}; opt.cache === false: ohne Zwischenspeicher (Kachel-Vorschauen)
   toSvg(state, W, H)        SVG des Erzeugers (null, wenn er kein svg() hat)
   unit(W, H)                Massstab: lange Seite / 1600 (Reglerwerte in px gelten fuer 1600 px) */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B4: Node-Tests */
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const locale = () => (globalThis.I18n && globalThis.I18n.lang === 'en' ? 'en' : 'de');
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  /* ---------- gesaete Zufallsfolge (Mulberry32) ---------- */
  function rng(seed) {
    let a = (Math.floor(+seed || 0) ^ 0x9e3779b9) >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(str) {   // FNV-1a, 32 Bit
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  const unit = (W, H) => Math.max(W, H) / 1600;

  /* ---------- Register ---------- */
  const REG = {}, ORDER = [], CACHE = {};
  function register(id, def) {
    if (!id || typeof id !== 'string') throw new Error('Erzeuger: Kennung fehlt');
    if (!def || typeof def.build !== 'function' || typeof def.draw !== 'function') throw new Error('Erzeuger ' + id + ': build und draw fehlen');
    const d = Object.assign({}, def, { id, label: def.label || id, family: def.family || 'muster', animated: !!def.animated, params: (def.params || []).slice() });
    d.code = String(def.code || id.slice(0, 2)).toUpperCase().slice(0, 2).padEnd(2, 'X');
    if (!(id in REG)) ORDER.push(id);
    REG[id] = d; delete CACHE[id];
    return d;
  }
  const get = id => REG[id] || null;
  /* live darf ein Wahrheitswert oder eine Funktion der (geprueften) Regler sein */
  const isLive = (d, p) => { if (typeof d === 'string') d = REG[d]; if (!d) return false; const v = d.live; return typeof v === 'function' ? !!v(norm(d.id, p)) : !!v; };
  const list = family => ORDER.map(id => REG[id]).filter(d => !family || d.family === family);

  function defaults(id) {
    const d = REG[id], o = {};
    if (d) d.params.forEach(q => { o[q.k] = q.def; });
    return o;
  }
  function norm(id, p) {
    const d = REG[id], o = {}; p = p || {};
    if (!d) return Object.assign({}, p);
    d.params.forEach(q => {
      let v = p[q.k];
      if (q.type === 'chk') o[q.k] = v == null ? !!q.def : !!v;
      else if (q.type === 'txt') o[q.k] = typeof v === 'string' ? v.replace(/[\x00-\x1f]/g, '').slice(0, q.max || 12) : String(q.def || '');
      else if (q.opts) o[q.k] = q.opts.some(x => x[0] === v) ? v : q.def;
      else { v = +v; o[q.k] = v === v ? clamp(v, q.min, q.max) : q.def; }
    });
    return o;
  }

  /* ---------- Formate ---------- */
  const FORMATS = [
    { id: 'poster', label: 'Plakat', ratio: '2:3', w: 1067, h: 1600 },
    { id: 'story', label: 'Story', ratio: '9:16', w: 900, h: 1600 },
    { id: 'desk', label: 'Desktop', ratio: '16:10', w: 1600, h: 1000 },
    { id: 'square', label: 'Quadrat', ratio: '1:1', w: 1600, h: 1600 }
  ];
  const formats = () => FORMATS.map(f => Object.assign({}, f));
  const format = id => FORMATS.find(f => f.id === id) || FORMATS[0];

  /* ---------- Gruende ---------- */
  const GROUNDS = [
    { id: 'paper', label: 'Papier', paper: '#efeae0', ink: '#141210', dark: false },
    { id: 'night', label: 'Nacht', paper: '#0d0e12', ink: '#efeae0', dark: true },
    { id: 'gradient', label: 'Verlauf', paper: '#e9dfce', paper2: '#b9c6d0', ink: '#141210', dark: false },
    { id: 'stars', label: 'Sterne', paper: '#06070c', paper2: '#121624', ink: '#efeae0', dark: true }
  ];
  const grounds = () => GROUNDS.map(g => Object.assign({}, g));
  const groundEnv = id => { const g = GROUNDS.find(x => x.id === id) || GROUNDS[0]; return { ground: g.id, paper: g.paper, ink: g.ink, dark: g.dark }; };

  /* Sterne: gesaet, feine Punkte unterschiedlicher Helligkeit (ein paar etwas groesser, leicht getoent) */
  function starList(seed, W, H) {
    const R = rng((Math.floor(+seed || 0) * 2654435761 + 0x5a17) >>> 0), n = Math.round(W * H / 1200), u = unit(W, H), out = [];
    for (let i = 0; i < n; i++) {
      const big = R() < 0.045, b = Math.pow(R(), big ? 0.5 : 1.7);
      out.push({ x: R() * W, y: R() * H, r: (big ? 1.2 + R() * 1.0 : 0.55 + R() * 0.5) * u, a: clamp(0.28 + b * 0.72, 0, 1), tint: R() });
    }
    return out;
  }
  function drawGround(ctx, ground, W, H, seed) {
    const g = GROUNDS.find(x => x.id === ground) || GROUNDS[0];
    if (g.paper2) {
      const gr = ctx.createLinearGradient(W * 0.15, 0, W * 0.85, H);
      gr.addColorStop(0, g.paper); gr.addColorStop(1, g.paper2); ctx.fillStyle = gr;
    } else ctx.fillStyle = g.paper;
    ctx.fillRect(0, 0, W, H);
    if (g.id === 'stars') {
      const st = starList(seed, W, H);
      for (let i = 0; i < st.length; i++) {
        const s = st[i];
        ctx.fillStyle = s.tint < 0.18 ? 'rgba(190,210,255,' + s.a.toFixed(3) + ')' : s.tint > 0.86 ? 'rgba(255,224,190,' + s.a.toFixed(3) + ')' : 'rgba(239,234,224,' + s.a.toFixed(3) + ')';
        if (s.r < 0.8) ctx.fillRect(Math.round(s.x), Math.round(s.y), Math.max(1, Math.round(s.r * 2)), Math.max(1, Math.round(s.r * 2)));
        else { ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.fill(); }
      }
    }
  }
  const f2 = v => (Math.round(v * 100) / 100).toString();
  function groundSvg(ground, W, H, seed) {
    const g = GROUNDS.find(x => x.id === ground) || GROUNDS[0];
    let s = '';
    if (g.paper2) s += '<defs><linearGradient id="dl-ground" gradientUnits="userSpaceOnUse" x1="' + f2(W * 0.15) + '" y1="0" x2="' + f2(W * 0.85) + '" y2="' + H + '"><stop offset="0" stop-color="' + g.paper + '"/><stop offset="1" stop-color="' + g.paper2 + '"/></linearGradient></defs><rect width="' + W + '" height="' + H + '" fill="url(#dl-ground)"/>';
    else s += '<rect width="' + W + '" height="' + H + '" fill="' + g.paper + '"/>';
    if (g.id === 'stars') {
      s += '<g fill="#efeae0">' + starList(seed, W, H).map(t => '<circle cx="' + f2(t.x) + '" cy="' + f2(t.y) + '" r="' + f2(Math.max(0.4, t.r)) + '" fill-opacity="' + t.a.toFixed(2) + '"/>').join('') + '</g>';
    }
    return s;
  }
  /* Rahmen fuer def.svg: inner = Markup der Figur; Grund wird vorangestellt */
  function svgDoc(inner, W, H, env, seed) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '">' + groundSvg(env.ground, W, H, seed) + inner + '</svg>';
  }

  /* ---------- Kennung ---------- */
  function stable(o) { return JSON.stringify(Object.keys(o).sort().filter(k => o[k] !== '').map(k => [k, o[k]])); }   // leere Textfelder zaehlen nicht: Kennungen aelterer Bilder bleiben
  function code(id, seed, p) {
    const d = REG[id], pre = d ? d.code : String(id).slice(0, 2).toUpperCase().padEnd(2, 'X');
    const n = String(Math.abs(Math.floor(+seed || 0)) % 10000).padStart(4, '0');
    const tail = (hash(id + '|' + stable(norm(id, p))) % 1296).toString(36).toUpperCase().padStart(2, '0');
    return pre + '-' + n + '·' + tail;
  }

  /* ---------- Modell mit Zwischenspeicher ---------- */
  function model(id, p, seed, W, H, nocache) {
    const d = REG[id]; if (!d) return null;
    const pn = norm(id, p);
    if (nocache) return d.build(pn, seed, W, H);
    const key = id + '|' + seed + '|' + W + '|' + H + '|' + stable(pn), c = CACHE[id];
    if (c && c.key === key) return c.model;
    const m = d.build(pn, seed, W, H); CACHE[id] = { key, model: m };
    return m;
  }

  /* Grund + Erzeuger in ein Canvas; Rueckgabe {model, p, env, def} */
  function paint(ctx, st, W, H, t, opt) {
    const d = REG[st.kind]; if (!d) return null;
    const p = norm(st.kind, st.p && st.p[st.kind]), env = groundEnv(st.ground), seed = st.seed;
    if (st.force) env.force = st.force;   /* Stufe 10 A: Kraftfeld {F, extra, aspect, zoneAt} fuer Erzeuger mit Geruest (makeflora.js biegt sich daran) */
    if (st.crawl) env.crawl = st.crawl;   /* Stufe 10 D: kriechende Farbe [{x, y, age, life, col, gain}] (makereact.js) */
    drawGround(ctx, st.ground, W, H, seed);
    const m = model(st.kind, p, seed, W, H, !!(opt && opt.cache === false));
    d.draw(ctx, m, p, W, H, t || 0, clamp(st.grow == null ? 1 : +st.grow, 0, 1), env);
    return { model: m, p, env, def: d };
  }
  /* Attribute (Richtung, Teil, Alter) in einen Attribut-Zeichner ras (makeattr.js); null, wenn der Erzeuger keine hat. Rueckgabe {model, p, env, def} */
  function paintAttr(ras, st, W, H, t) {
    const d = REG[st.kind]; if (!d || typeof d.attr !== 'function') return null;
    const p = norm(st.kind, st.p && st.p[st.kind]), env = groundEnv(st.ground), m = model(st.kind, p, st.seed, W, H);
    if (st.force) env.force = st.force;
    if (st.crawl) env.crawl = st.crawl;
    /* Stufe 12 B: Sterne des Grundes als eigener Teil (Platz 10) in die Attribute, damit der ASCII-Stil sie als Zeichen setzt (. + *); zuerst, die Figur ueberschreibt sie.
       Scheibe mindestens 1,1 Einheiten gross: sonst faellt der Stern zwischen die Stichproben der Zelle. Helligkeit des Sterns im Alter-Byte. */
    if (env.ground === 'stars' && typeof ras.dot === 'function') { const u = unit(W, H); starList(st.seed, W, H).forEach(s => ras.dot(s.x, s.y, Math.max(1.1 * u, s.r * 1.1), 10, Math.round(clamp(s.a, 0, 1) * 255))); }
    d.attr(ras, m, p, W, H, t || 0, clamp(st.grow == null ? 1 : +st.grow, 0, 1), env);
    return { model: m, p, env, def: d };
  }
  function toSvg(st, W, H) {
    const d = REG[st.kind]; if (!d || typeof d.svg !== 'function') return null;
    const p = norm(st.kind, st.p && st.p[st.kind]), env = groundEnv(st.ground);
    return d.svg(model(st.kind, p, st.seed, W, H), p, W, H, env, st.seed);
  }

  const API = { rng, hash, unit, register, get, list, defaults, norm, formats, format, grounds, groundEnv, drawGround, groundSvg, svgDoc, code, model, paint, paintAttr, isLive, toSvg, TAU, clamp };

  /* ---------- Punktfeld (Durchstich, R15): Rasterpunkte mit Abfall ----------
     Weg der Groesse: radial von einem gesaeten Mittelpunkt oder entlang einer gesaeten Achse; Punkte wachsen von dort nach aussen ein. */
  register('dots', {
    label: 'Punktfeld', family: 'muster', animated: true, code: 'PF', thumbSeed: 4,
    params: [
      { k: 'cell', label: 'Gittergröße', min: 10, max: 90, step: 1, def: 34 },
      { k: 'gap', label: 'Abstand', min: 0, max: 0.6, step: 0.01, def: 0.14 },
      { k: 'fall', label: 'Abfall', opts: [['radial', 'Radial'], ['axis', 'Achse']], def: 'radial' },
      { k: 'amt', label: 'Stärke des Abfalls', min: 0, max: 1, step: 0.01, def: 0.86 },
      { k: 'shape', label: 'Form', opts: [['round', 'Rund'], ['square', 'Quadrat']], def: 'round' },
      { k: 'noise', label: 'Unruhe', min: 0, max: 1, step: 0.01, def: 0.12 },
      { k: 'inv', label: 'Umkehren', type: 'chk', def: false }
    ],
    build(p, seed, W, H) {
      const R = rng(seed * 7919 + 13), u = unit(W, H), cell = Math.max(3, p.cell * u), mar = Math.max(cell * 1.5, Math.min(W, H) * 0.05);
      const cols = Math.max(1, Math.floor((W - 2 * mar) / cell)), rows = Math.max(1, Math.floor((H - 2 * mar) / cell));
      const ox = (W - cols * cell) / 2 + cell / 2, oy = (H - rows * cell) / 2 + cell / 2;
      const cx = W * (0.18 + 0.64 * R()), cy = H * (0.18 + 0.64 * R()), two = R() < 0.45, g = 1.05 + R() * 1.1;
      const c2x = W - cx + (R() - 0.5) * W * 0.3, c2y = H - cy + (R() - 0.5) * H * 0.3, w2 = 0.55 + R() * 0.4;   // zweiter Mittelpunkt (nur bei Startwerten, die ihn wuerfeln)
      const ang = [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4, R() * Math.PI][Math.floor(R() * 5)] + (R() - 0.5) * 0.1, flip = R() < 0.5;
      const ax = Math.cos(ang), ay = Math.sin(ang);
      const corners = [[0, 0], [W, 0], [0, H], [W, H]];
      let maxd = 1, umin = 1e9, umax = -1e9;
      corners.forEach(c => { maxd = Math.max(maxd, Math.hypot(c[0] - cx, c[1] - cy), two ? Math.hypot(c[0] - c2x, c[1] - c2y) : 0); const q = c[0] * ax + c[1] * ay; umin = Math.min(umin, q); umax = Math.max(umax, q); });
      const radial = p.fall === 'radial', n0 = cols * rows, xs = new Float32Array(n0), ys = new Float32Array(n0), ss = new Float32Array(n0), dl = new Float32Array(n0);
      let n = 0;
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const x = ox + i * cell, y = oy + j * cell, r1 = R(), r2 = R();
        let d = radial ? Math.min(Math.hypot(x - cx, y - cy), two ? Math.hypot(x - c2x, y - c2y) / w2 : 1e9) / maxd : ((x * ax + y * ay) - umin) / (umax - umin || 1);
        if (!radial && flip) d = 1 - d;
        d = clamp(d, 0, 1);
        let s = (1 - p.amt) + p.amt * Math.pow(1 - d, g);
        if (p.inv) s = 1 - s;
        s *= 1 + (r1 - 0.5) * p.noise * 1.4;
        s = clamp(s, 0, 1);
        if (s < 0.05) continue;
        xs[n] = x; ys[n] = y; ss[n] = s; dl[n] = clamp(d + r2 * 0.08, 0, 1); n++;
      }
      return { W, H, cell, cols, rows, n, x: xs.subarray(0, n), y: ys.subarray(0, n), s: ss.subarray(0, n), dl: dl.subarray(0, n), cx, cy, ang };
    },
    draw(ctx, m, p, W, H, t, prog, env) {
      const half = m.cell * (1 - p.gap) * 0.5, TAU2 = Math.PI * 2;
      ctx.fillStyle = env.ink;
      const k = i => { const v = clamp((prog - m.dl[i] * 0.7) / 0.3, 0, 1); return v * v * (3 - 2 * v); };
      if (p.shape === 'square') {
        for (let i = 0; i < m.n; i++) { const r = half * m.s[i] * k(i); if (r > 0.15) ctx.fillRect(m.x[i] - r, m.y[i] - r, r * 2, r * 2); }
      } else {
        ctx.beginPath();
        for (let i = 0; i < m.n; i++) { const r = half * m.s[i] * k(i); if (r > 0.15) { ctx.moveTo(m.x[i] + r, m.y[i]); ctx.arc(m.x[i], m.y[i], r, 0, TAU2); } }
        ctx.fill();
      }
    },
    svg(m, p, W, H, env, seed) {
      const half = m.cell * (1 - p.gap) * 0.5; let s = '<g fill="' + env.ink + '">';
      for (let i = 0; i < m.n; i++) {
        const r = half * m.s[i]; if (r <= 0.15) continue;
        s += p.shape === 'square' ? '<rect x="' + f2(m.x[i] - r) + '" y="' + f2(m.y[i] - r) + '" width="' + f2(r * 2) + '" height="' + f2(r * 2) + '"/>' : '<circle cx="' + f2(m.x[i]) + '" cy="' + f2(m.y[i]) + '" r="' + f2(r) + '"/>';
      }
      return svgDoc(s + '</g>', W, H, env, seed);
    },
    info(m, p, prog) { return tr('{n} Punkte · Gitter {c} × {r}', { n: m.n.toLocaleString(locale()), c: m.cols, r: m.rows }); }
  });

  root.DotMakers = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : this);
