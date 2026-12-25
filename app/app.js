/* DOT LAB - app: state, sources, render loop, UI, export */
(function () {
  'use strict';
  const C = window.DotCore, D = window.DotData, SCHEMA = (window.DotSchema && window.DotSchema.SCHEMA) || {};
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const rmMedia = matchMedia('(prefers-reduced-motion: reduce)');   /* Stufe 15 D: live (settings.js kann die Abfrage erzwingen), darum Funktion statt Konstante */
  const reduceMotion = () => rmMedia.matches;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const clone = o => JSON.parse(JSON.stringify(o));
  const tr = (s, v) => I18n.t(s, v);
  const trx = (s, ctx) => { if (I18n.lang === 'de') return s; const d = (window.PMLang && window.PMLang.en) || {}, k = s + '@' + ctx; return Object.prototype.hasOwnProperty.call(d, k) ? d[k] : tr(s); };   /* Kontextschluessel: derselbe deutsche Text, andere englische Fassung (Eintrag 'Text@Kontext') */
  /* Stufe 15 B5: Beschriftungen von slider/select/seg/toggle/color uebersetzen sich selbst; schon uebersetzter Text (steht als Wert im Woerterbuch) bleibt unveraendert, damit nichts doppelt laeuft ('Erzeuger' -> 'Generator' -> 'Color fields') */
  let enVals = null;
  const capL = s => (typeof s === 'string' && /^[a-z]{3}/.test(s) && !/^(dpi|fps|rgb|cmyk|hdr|lut|px)/.test(s) ? s.charAt(0).toUpperCase() + s.slice(1) : s);   /* Eintraege wie 'Linien' -> 'lines' stehen klein im Woerterbuch (Mitte eines Satzes); als Beschriftung beginnen sie gross */
  const trc = (s, v) => capL(tr(s, v));
  const trl = s => { if (typeof s !== 'string' || !s || I18n.lang === 'de') return s; if (!enVals) enVals = new Set(Object.values((window.PMLang && window.PMLang.en) || {})); return capL(enVals.has(s) ? s : tr(s)); };
  const trOpts = o => o.map(x => (Array.isArray(x[1]) ? [tr(x[0]), trOpts(x[1])] : [x[0], tr(x[1])].concat(x.slice(2))));   /* Optionslisten aus den Daten (Name Deutsch) fuer select()/seg() uebersetzen */   /* Stufe 15 A: Sprachgeruest (i18n.js); hier tr statt t, weil t in vielen Funktionen ein Zeitwert ist */
  /* i18n-auto: item sub: */   /* tools/i18nscan.js: item(...) (Datei-Menue) und sub: uebersetzen ihr Argument selbst */
  let uid = 1;

  /* ================= state ================= */
  const gradColors = key => (D.GRADIENTS.find(g => g[0] === key) || D.GRADIENTS[0])[2].slice();
  function defaults() {
    return {
      src: { kind: 'image' },
      gen: { type: 'flow', grad: 'aurora', colors: gradColors('aurora'), speed: 0.5, zoom: 1, warp: 0.6, detail: 5, contrast: 1.15, seed: 1, imgMix: 0, imgMode: 0, liquify: 0, grain: 0.015,
        type2: 'cellular', mix2: 0, zoom2: 1, blend2: 'overlay', lens: 'none', lensAmt: 1, sym: 0, finish: 'none', finAmt: 1, relief: 1, surf: 'none', surfAmt: 0.5, surfSize: 1 },
      text: { on: false, text: '', font: 'Peppermoth Display', weight: 900, size: 0.16, x: 0.5, y: 0.5, rot: 0, spacing: 0, color: '#efeae0', outline: 0, outlineColor: '#141210', after: false, logo: null, logoScale: 0.3, logoX: 0.5, logoY: 0.8,
        warp: { type: 'none', amt: 0.5, phase: 0 }, stack: { n: 1, dy: 0.1 }, fill: false, squash: 1, alpha: 1, mat: { id: 'none', env: 'auto', amt: 1 }, more: [] },
      lens: { mode: 'lens', rad: 0.18, str: 0.8 },
      frame: { aspect: 'orig', res: 1280, fit: 'cover', zoom: 1, ox: 0, oy: 0, rot: 0, flipX: false, flipY: false, bg: '#141210', autoCenter: true },
      adj: { exposure: 0, bright: 0, contrast: 0, gamma: 1, black: 0, white: 255, sat: 1, vib: 0, hue: 0, temp: 0, tint: 0, invert: false,
        blur: 0, sharp: 0, cas: 0, kuwa: 'off', kuwaR: 6, kuwaHard: 8, kuwaQ: 8, kuwaAlpha: 1, kuwaZeta: 1 },
      style: {
        mode: 'raster', px: 2, algo: 'bayer8', spread: 1, bias: 0, scale: 1, period: 6, angle: 0, temporal: false, seed: 1, matrix: null,
        ed: { kernel: 'fs', serp: true, strength: 1, jitter: 0 },
        ht: { mode: 'mono', shape: 'circle', custom: null, cell: 8, dot: 1, angle: 45, angC: 15, angM: 75, angY: 0, angK: 45, rough: 0, soft: 0, mis: 0, gcr: 1, invert: false,
          ink: '#141210', paper: '#efeae0', inkC: '#00a0e3', inkM: '#e6007e', inkY: '#ffe500', inkK: '#1d1c1b' },
        ascii: { set: 'classic', custom: 'PEPPERMOTH', font: 'auto', cell: 10, offset: 0, gamma: 1, edges: false, edgeThr: 0.12, color: 'fg', fg: '#efeae0', bg: '#141210', invert: false, render: 'classic', diffuse: 1, bgImg: 0, lift: 0 },
        mosaic: { type: 'square', cell: 12, gap: 0.12, gapColor: '#141210', quant: false },
        contour: { type: 'topo', levels: 16, width: 1.2, flow: 0, color: false, blur: 2, cell: 5, warp: 1, ink: '#141210', paper: '#efeae0' },
        shapes: { cell: 14, jitter: 0, rot: 0, spin: 0, swirl: 0, hex: false, sizeLum: 0.6, color: 'band', bg: '#141210',
          bands: [{ shape: 'dot', w: 1, size: 0.7, color: '#4a453e' }, { shape: 'plus', w: 1, size: 0.85, color: '#ff3b1f' }, { shape: 'circle', w: 1, size: 0.95, color: '#efeae0' }, { shape: 'square', w: 0.7, size: 1, color: '#ffe600' }] },
        sep: { plates: 4, cell: 9, mis: 0.6, marks: true, grain: 0.35, paper: '#f2eee3' }
      },
      col: { key: 'bw', colors: ['#141210', '#efeae0'], mode: 'luma', levels: 4, cycle: 0, cycleSpeed: 0 },   /* cycleSpeed: Palettenlauf in Umlaeufen pro Sekunde (Stufe 12 F, M8), 0 = aus */
      fx: [],
      mod: {},
      anim: { play: true, speed: 1, loop: 0 },
      fluid: { on: false, brush: 0.05, force: 1, curl: 18, diss: 0.98, relax: 0.25, auto: false, mode: 'push' },
      layers: [],
      cin: { transfer: 'srgb', gamut: 'rec709', tone: 'aces', ev: 0, lut: null, lutAmt: 1 },
      vloop: { in: 0, out: 0, speed: 1, loop: 'xfade', fade: 0.6 },
      keys: {},
      graph: { on: false, nodes: [], nid: 1, cable: 'thorn', route: 'curve', solo: null, view: null },
      macro: { int: 1, chaos: 0, hue: 0, sat: 1, wear: 0 },   /* wear: Abnutzung (Stufe 12 F, J10), 0 = aus */
      mix: { look: '', amt: 0, era: false, year: 1965 },   /* Stufe 12 F, J1/J9: Stil-Mischpult (zweiter Look + Mischung) und Zeitreise (era an: year 1900-2030 waehlt zwei Epochen-Looks) (mixer.js) */
      depth: { on: false, amt: 0.5, layers: 2, auto: true, mouse: true },   /* I2: Tiefen-Ebenen aus Freistell-Maske + Parallaxe (depth.js) */
      zones: [],   /* Stufe 8 Z1: benannte Zonen "Wo?" (zones.js); Verwendungen stehen als mask an Stil und Effekten */
      make: { on: false, kind: 'dots', seed: 1, fmt: 'poster', ground: 'paper', grow: 1, play: false, p: {} }   /* Stufe 9 A: Erzeuger als Quelle (makers.js, makesrc.js); p = Regler je Erzeuger, werden beim Anlegen aufgefuellt */,
      forces: { on: false, beh: 'auto', show: true, hold: 0.5, items: [] },   /* Stufe 10 A: Kraefte (forces.js, forcesui.js); beh: auto|spring|bend|rigid; items je {type, x, y, dx, dy, str, gust, turb, size, spin, zone, inv, sd} */
      weather: { id: 'none', str: 0.5, seed: 1, obst: 'none', mode: 'avoid' },   /* Stufe 10 A: Wetter (Block B fuellt: weather.js, weatherui.js, particles.js) */
      imp: { bar: ['gust', 'shock', 'glitch', 'stylewave', 'scan', 'drop'], rec: [], on: true }   /* Stufe 10 A: Impulse (Block C fuellt: impulse.js, impulseui.js); bar = 6 Felder der Leiste, rec = Aufnahme */
    };
  }
  let S = defaults();
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  function merge(t, s) { for (const k in s) { if (isObj(s[k]) && isObj(t[k])) merge(t[k], s[k]); else t[k] = clone(s[k]); } return t; }
  /* ---- Versionierung von Projekt, Autosave und Presets (T14) ----
     Version steckt im Inhalt (Feld __v im State, head.v in der Projektdatei); Schluessel und Magic bleiben gleich.
     Fehlendes Feld = Version 1. Neuere Version als bekannt -> Fehler, Aufrufer aendert nichts. */
  const STATE_VERSION = 16;
  const MIGRATIONS = {
    1: s => s, /* 1->2: Identitaet; Stand 1 und 2 sind inhaltlich gleich, Defaults/uid/Logo normalisiert der Bestand beim Laden */
    2: s => s /* 2->3 (T6/K1): S.graph.nodes darf eine an das Studio gebundene Kette enthalten (Knoten mit bind); freie Graphen bleiben unveraendert, die Kette wird beim Laden aus S abgeleitet */,
    3: s => s, /* 3->4 (F1): optionale Felder S.fx[i].mask und S.style.mask ({src, inv, soft}); fehlend = Alles, daher Identitaet. Die Freistellmaske liegt als Medium 'mask' in der Projektdatei */
    4: s => s, /* 4->5 (F2): Zeitleisten-Schluessel duerfen ein 4. Element haben ([t, v, ease, bz], ease 3 = Bezier-Kurve) und S.anim.xfade (Ueberblendzeit Stilwechsel); Schluessel mit 3 Elementen bleiben gueltig, daher Identitaet */
    5: s => s /* 5->6 (I1): neue Felder S.style.sep ({plates, cell, mis, marks, grain, paper}) und Stil 'sep'; fehlende Felder fuellt der Ladevorgang aus den Defaults, daher Identitaet */,
    6: s => s, /* 6->7 (I7): neue Felder S.style.matrix ({n, data}, Algorithmus 'custom') und S.style.ht.custom ({n, data}, Punktform 'custom'); null/fehlend = Bayer 8x8 bzw. Kreis, daher Identitaet. Ein Stand 7 mit eigener Matrix/Form soll von aelteren Versionen nicht stillschweigend falsch dargestellt werden */
    7: s => s, /* 7->8 (I2): neues Feld S.depth ({on, amt, layers, auto, mouse}, Tiefen-Ebenen aus der Freistell-Maske mit Parallaxe); fehlend = aus (Defaults beim Laden), daher Identitaet. Ein Stand 8 mit eingeschalteter Tiefe soll von aelteren Versionen nicht stillschweigend ohne Parallaxe dargestellt werden */
    8: s => s /* 8->9 (S4): optionale Felder S.text.warp/stack/fill/squash/mat/more (Verformung, Stapeln, Flaeche fuellen, Material, weitere Textbloecke); fehlend = wie bisher gezeichnet (Defaults beim Laden), daher Identitaet. Ein Stand 9 mit Verformung soll von aelteren Versionen nicht stillschweigend als flacher Text dargestellt werden */,
    9: s => { (s.layers || []).forEach(L => { if (L && L.place == null && (L.role === 'src' || L.role === 'top')) L.place = L.role === 'src' ? 'with' : 'asis'; }); return s; } /* 9->10 (O1): Ebenen duerfen die Felder place ('with'|'own'|'asis'), look, shape, follow haben (Objektmodell, objects.js). Eine alte Ebene bekommt nur place aus ihrer Rolle (src -> with, top -> asis; bg bleibt ohne), das ist dieselbe Darstellung wie vorher; look/shape/follow fehlen = null/aus und werden beim Laden normalisiert. Ein Stand 10 mit eigenem Look soll von aelteren Versionen nicht stillschweigend ohne ihn dargestellt werden */,
    11: s => s, /* 11->12 (B2): Ebenen duerfen das Feld deco ({shadow, outline, glow}: Schatten, Kontur, Leuchtrand, objdeco.js) haben; fehlend = aus, daher Identitaet. Ein Stand 12 mit Schatten soll von aelteren Versionen nicht stillschweigend ohne Schatten dargestellt werden */
    12: s => { if (!s.make) s.make = { on: false, kind: 'dots', seed: 1, fmt: 'poster', ground: 'paper', grow: 1, play: false, p: {} }; return s; }, /* 12->13 (Stufe 9 A): neues Feld S.make (Erzeuger als Quelle, makesrc.js); fehlend = aus, die Quelle bleibt wie gespeichert */
    13: s => { /* 13->14 (Stufe 10 A): neue Felder S.forces (Kraefte), S.weather (Wetter), S.imp (Impulse); fehlend = aus, daher sieht ein alter Stand unveraendert aus */
      if (!s.forces) s.forces = { on: false, beh: 'auto', show: true, items: [] };
      if (!s.weather) s.weather = { id: 'none', str: 0.5, seed: 1, obst: 'none', mode: 'avoid' };
      if (!s.imp) s.imp = { bar: ['gust', 'shock', 'glitch', 'stylewave', 'scan', 'drop'], rec: [], on: true };
      return s;
    },
    14: s => { /* 14->15 (Stufe 12 F): neue Felder S.col.cycleSpeed (Palettenlauf, M8), S.macro.wear (Abnutzung, J10), S.mix (Stil-Mischpult und Zeitreise, J1/J9) und je Effekt optional pre (vor dem Stil, W5; fehlt = nach dem Stil); alle Standardwerte = aus, daher zeigt ein alter Stand dasselbe Bild */
      if (s.col && s.col.cycleSpeed == null) s.col.cycleSpeed = 0;   /* fehlendes col/macro fuellt der Ladevorgang aus den Vorgaben */
      if (s.macro && s.macro.wear == null) s.macro.wear = 0;
      if (!s.mix) s.mix = { look: '', amt: 0, era: false, year: 1965 };
      return s;
    },
    15: s => s /* 15->16 (Stufe 13 F2): optionales Feld S.mix.n (Misch-Feld mit 3 oder 4 Looks: { on, shape, looks, w }, mixn.js); fehlend = aus, daher sieht ein alter Stand dasselbe Bild. Ein Stand 16 mit S.mix.n soll von aelteren Versionen nicht stillschweigend als Zwei-Looks-Mischung gezeigt werden */,
    10: s => s /* 10->11 (Z1): neues Feld S.zones (benannte Zonen: mask, shape, grad, luma, color), Staerke str an Masken (fehlt = 1); alte mask { src:'subject', inv, soft } bleibt gueltig; fehlend = [] */
  };
  const cloneOut = () => clone(window.DotObjEdit ? DotObjEdit.outward(S) : S);   /* B2: Zustand im Draussen-Format (ohne Objekt-Modus) fuer Speichern, Autosave, Packen */
  function stateVer(s) { const v = s && s.__v; return typeof v === 'number' && v >= 1 ? Math.floor(v) : 1; }
  function migrate(state, from) {
    let v = typeof from === 'number' && from >= 1 ? Math.floor(from) : stateVer(state);
    if (v > STATE_VERSION) throw new Error('Datei stammt aus einer neueren Version von Peppermoth');
    let s = JSON.parse(JSON.stringify(state));
    while (v < STATE_VERSION) { const f = MIGRATIONS[v]; if (!f) throw new Error('Keine Migration für Version ' + v); s = f(s) || s; v++; }
    s.__v = STATE_VERSION;
    if (typeof DotFonts !== 'undefined') DotFonts.canonState(s);   /* alte Netzschrift-Namen (Stufe 13 D2), kein Versionssprung */
    return s;
  }
  function getPath(o, path) {
    const ks = path.split('.'); let cur = o;
    for (const k of ks) {
      if (cur == null) return undefined;
      if (k.startsWith('fx#')) { const id = +k.slice(3); cur = (cur.fx || []).find(e => e.uid === id); cur = cur && cur.p; }
      else if (k.startsWith('ly#')) { const id = +k.slice(3); cur = (cur.layers || []).find(e => e.uid === id); }
      else if (k.startsWith('nd#')) { const id = +k.slice(3); cur = (cur.nodes || []).find(e => e.id === id); cur = cur && cur.p; }
      else if (k.startsWith('zone#')) cur = DotZones.getStep(cur, k);   /* Z1: zone#<id>.<feld> */
      else cur = cur[k];
    }
    return cur;
  }
  function setPath(o, path, v) {
    const ks = path.split('.'); let cur = o;
    for (let i = 0; i < ks.length - 1; i++) {
      const k = ks[i];
      if (k.startsWith('fx#')) { const id = +k.slice(3); const e = (cur.fx || []).find(f => f.uid === id); cur = e && e.p; }
      else if (k.startsWith('ly#')) { const id = +k.slice(3); cur = (cur.layers || []).find(f => f.uid === id); }
      else if (k.startsWith('nd#')) { const id = +k.slice(3); const e = (cur.nodes || []).find(f => f.id === id); cur = e && e.p; }
      else if (k.startsWith('zone#')) cur = DotZones.getStep(cur, k);
      else cur = cur[k];
      if (cur == null) return;
    }
    cur[ks[ks.length - 1]] = v;
  }

  /* parameter ranges (for modulation) */
  const REG = {};
  /* T16: Bereich/Label eines Slider-Pfads. Quelle ist SCHEMA (schema.js, direkt nach dem Laden bekannt), Rueckfall REG (beim Bau der Panels gefuellt).
     Bei Pfaden mit widerspruechlichen Slidern (conflict) zaehlt der zuletzt gebaute Regler (REG), wie bisher. */
  function schemaRange(path) {
    const e = SCHEMA[path];
    return e && e.type === 'num' && e.min != null ? e : null;
  }
  function paramInfo(path) {
    const e = schemaRange(path);
    if (e && !(e.conflict && REG[path])) return e;
    return REG[path] || null;
  }
  function rangeOf(path) {
    const lo = typeof window !== 'undefined' && window.DotObjEdit && DotObjEdit.splitOutPath(path);   /* B2: ly#<uid>.look.<pfad> = Look-Pfad eines Objekts */
    if (lo) {
      const fm = /^fx#(\d+)\.(\w+)$/.exec(lo.rest);
      if (!fm) return paramInfo(lo.rest);
      const Lx = S.layers.find(l => l.uid === lo.uid), e = Lx && Lx.look && (Lx.look.fx || []).find(f => f.uid === +fm[1]), pp = e && D.fxDef(e.id).params.find(q => q.k === fm[2]);
      return pp && pp.min != null ? pp : null;
    }
    const sc = paramInfo(path);
    if (sc) return sc;
    if (path.startsWith('zone#')) { const zr = DotZones.rangeOf(path); if (zr) return zr; }
    const m = /fx#(\d+)\.(\w+)$/.exec(path);
    if (m) { const e = S.fx.find(f => f.uid === +m[1]); if (e) { const p = D.fxDef(e.id).params.find(q => q.k === m[2]); if (p && p.min != null) return p; } }
    const g = /^graph\.nd#(\d+)\.(.+)$/.exec(path);   /* ehemals gebundene Kettenknoten: Bereich wie im Studio, auch ohne offenen Regler */
    if (g) {
      const nd = (S.graph.nodes || []).find(f => f.id === +g[1]);
      if (nd && nd.type === 'stadjust') return paramInfo('adj.' + g[2]);
      if (nd && nd.type === 'ststyle') return paramInfo(g[2]);
      if (nd && nd.type === 'stfx' && nd.fxId) { const p = D.fxDef(nd.fxId).params.find(q => q.k === g[2]); if (p && p.min != null) return p; }
    }
    return null;
  }

  /* modulation (LFO on any slider) */
  function fract(x) { return x - Math.floor(x); }
  function wave(shape, x) {
    switch (shape) {
      case 'tri': return 1 - 4 * Math.abs(fract(x + 0.25) - 0.5);
      case 'saw': return 2 * fract(x) - 1;
      case 'sq': return fract(x) < 0.5 ? 1 : -1;
      case 'rnd': { const i = Math.floor(x), f = fract(x), h = n => fract(Math.sin(n * 127.1 + 31.7) * 43758.5453) * 2 - 1, u = f * f * (3 - 2 * f); return h(i) * (1 - u) + h(i + 1) * u; }
      default: return Math.sin(x * Math.PI * 2);
    }
  }
  function effRate(r) { const L = S.anim.loop; if (L > 0) return Math.max(1, Math.round(r * L)) / L; return r; }
  const AUDIO_SHAPES = { bass: 1, mid: 1, high: 1, level: 1, beat: 1 };
  const AU = { ctx: null, an: null, data: null, el: null, src: null, mic: null, dest: null, active: false, sens: 1, avg: 0.2, lastBeat: 0, vals: { bass: 0, mid: 0, high: 0, level: 0, beat: 0 }, name: '' };
  const macroNeutral = m => !m || (Math.abs(m.int - 1) < 0.005 && Math.abs(m.chaos) < 0.005 && Math.abs(m.hue) < 0.5 && Math.abs(m.sat - 1) < 0.005 && !(Math.abs(m.wear) >= 0.005));
  const paletteRuns = C0 => !!C0 && C0.mode !== 'channels' && C0.mode !== 'original';   /* Palettenlauf wirkt nur, wenn der Farbzyklus wirkt (wie der Regler Farbzyklus) */
  const macroActive = () => !(LAB && LAB.mode === 'lab') && !macroNeutral(S.macro);   /* K4: Feinschliff wirkt in Einfach und Studio (U2), nicht im Labor */
  /* B2: im Objekt-Modus (S.edit) rendert alles das Draussen-Format (objedit.js outward) */
  function resolve(t) { if (!S.edit || !window.DotObjEdit) return resolve0(t); const keep = S; S = DotObjEdit.outward(S); try { return resolve0(t); } finally { S = keep; } }
  /* Stufe 12 F, J1/J9: Stil-Mischpult. R = der Zustand mit den Reglern der Karte (Mischung darf moduliert/keyframed sein); der zweite Look wird als eigener Zustand aufgeloest
     (swap von S, mixer.js stateOf) und ueber R.xfade (stylefade.js) hineingemischt. R bleibt der aktuelle Zustand: Exporte, die R lesen (SVG, Text), sehen die Mischung nicht. */
  let mixBusy = false;
  function resolve0(t) {
    const R = resolveBase(t);
    if (mixBusy || !window.DotMix || !R.mix || R.xfade || (R.graph && R.graph.on && DotChain.isFree(R.graph))) return R;
    if (!R.mix.era && window.DotMixN && R.mix.n) { const pn = DotMixN.plan(R.mix.n); if (pn) return resolveMixN(R, pn, t); }   /* Stufe 13 F2: Misch-Feld mit 3-4 Looks (Zeitreise hat Vorrang) */
    const pl = DotMix.plan(R.mix); if (!pl) return R;
    mixBusy = true; const keep = S;
    try {
      let RA = R;
      if (pl.from) { const sa = DotMix.stateOf(keep, pl.from); if (!sa) return R; S = sa; RA = resolveBase(t); }
      if (!pl.to) return RA;
      const sb = DotMix.stateOf(keep, pl.to); if (!sb) return RA;
      S = sb; const RB = resolveBase(t);
      RA.xfade = { amt: 1 - pl.amt, from: RB, nest: true };   /* Stufe 14 R4: gleiche Kontrasthebung wie das Misch-Feld (stylefade.js); bei 0 und 100 % unveraendert */
      return RA;
    } finally { S = keep; mixBusy = false; }
  }
  /* Stufe 13 F2: Misch-Feld (mixn.js). Der aktuelle Stil bleibt R (Exporte lesen R wie bisher); die anderen Looks werden je als eigener Zustand aufgeloest und ueber verschachtelte
     xfade (nest, stylefade.js) zu einem Bild gemittelt: gewichtetes Mittel der Ergebnisbilder, drei bis vier Renderdurchlaeufe statt einem. Looks mit Schrift ohne Text bekommen den Text des Projekts. */
  function resolveMixN(R, pn, t) {
    mixBusy = true; const keep = S;
    try {
      const own = pn.items.find(i => i.id === ''), others = [];
      pn.items.forEach(it => {
        if (it.id === '') return;
        let sa = DotMix.stateOf(keep, it.id); if (!sa) return;
        if (window.DotLookText && DotLookText.needs(sa)) { const tx = (keep.text && keep.text.text) || DotLookText.nameToText(srcInfo.name || ''); if (tx) sa = DotLookText.withText(sa, tx); }
        S = sa; others.push({ w: it.w, R: resolveBase(t) });
      });
      if (!others.length) return R;
      const sum = others.reduce((a, o) => a + o.w, 0), ch = DotMixN.chain(others.map(o => ({ id: '', w: o.w / sum })));
      let acc = others[0].R;
      for (let k = 1; k < others.length; k++) { others[k].R.xfade = { amt: ch[k].amt, from: acc, nest: true }; acc = others[k].R; }
      if (!own) return acc;
      R.xfade = { amt: own.w, from: acc, nest: true };
      return R;
    } finally { S = keep; mixBusy = false; }
  }
  function resolveBase(t) {
    const R = clone(S);
    let fade = null;   /* F2: Stilwechsel im Uebergangsfenster -> zwei Zustaende mischen (stylefade.js) */
    if (S.keys) {
      const d = S.anim.kdur || 8, kt = ((t % d) + d) % d; applyKeys(R, kt);
      const sk = S.keys['style.mode'];
      if (sk && sk.length && !(S.graph && S.graph.on && DotChain.isFree(S.graph))) { const f = DotCurves.fadeAt(sk, kt, S.anim.xfade == null ? 0.5 : S.anim.xfade); if (f) { R.style.mode = f.mode; if (f.from) fade = f; } }
    }
    for (const path in S.mod) {
      const m = S.mod[path], info = rangeOf(path), base = getPath(R, path);
      if (!info || typeof base !== 'number') continue;
      if (m.field) { DotFields.attach(R, path, m, info, base); continue; }   /* I3: Feld statt LFO, Wert je Bildpunkt (fields.js) */
      const span = info.max - info.min;
      let v;
      if (m.shape === 'time') v = base + DotTime.value(m) * m.amp * span;   /* I9: Tageszeit (reactive.js) */ else if (AUDIO_SHAPES[m.shape]) v = base + AU.vals[m.shape] * m.amp * span;
      else if (m.shape === 'saw' && m.amp >= 1) v = info.min + fract(t * effRate(m.rate) + (base - info.min) / span) * span;
      else v = base + wave(m.shape, t * effRate(m.rate)) * m.amp * span * 0.5;
      setPath(R, path, clamp(v, info.min, info.max));
    }
    if (R.style.ascii.set) R.style.ascii.offset = R.style.ascii.offset;
    if (R.layers) R.layers.forEach(L => layerMotion(L, t));
    R.srcLum = srcLum;
    if (window.DotWeather && DotWeather.adjust) DotWeather.adjust(R, t);   /* Stufe 10 A: Haken fuer B: Licht-Zuschlag des Wetters auf R.adj (aendert nur R, nie S) */
    if (S.src.kind === 'make' && window.DotMakeSrc) DotMakeSrc.sync(R.make, t, false, R);   /* Stufe 10 A: R mitgeben (Kraefte biegen den Strauss) */   /* Stufe 9 A: Erzeuger-Canvas nach dem aufgeloesten Zustand (Keyframes, Modulation) zeichnen und hochladen, nur bei Aenderung */
    if (R.depth && R.depth.on) R.depth.v = srcVersion;   /* I2: Schluessel fuer die Tiefenkarte (neues Bild = neu rechnen) */
    if (!macroActive()) R.macro = null; /* Feinschliff (Makros) wirkt nur ausserhalb des Labors und nur wenn nicht neutral; S.macro bleibt immer erhalten */
    if (R.macro && window.DotWear && R.macro.wear > 0.004) R.fx = R.fx.concat(DotWear.effects(R.macro.wear));   /* Stufe 12 F, J10: Abnutzung als virtuelle Effekte am Ende der Kette (R ist eine Kopie, S.fx bleibt unveraendert) */
    if (R.col && R.col.cycleSpeed > 0 && paletteRuns(R.col)) R.col.cycle = (+R.col.cycle || 0) + t * effRate(R.col.cycleSpeed) * Math.min(32, Math.max(2, R.col.colors.length));   /* Stufe 12 F, M8: Palettenlauf = Farbzyklus + Zeit * Umlaeufe/s * Farbenzahl (zeitdeterministisch, daher Video/GIF = Vorschau) */
    if (R.graph && R.graph.on) R.graph.nodes.forEach(n => { if (n.type === 'look') n._R = lookResolved(+n.p.look); });
    if (fade) { const R2 = clone(R); R2.style.mode = fade.from; R.xfade = { amt: fade.amt, from: R2 }; }
    return R;
  }

  /* ================= engine ================= */
  const out = $('#out');
  let eng;
  try { eng = new DotEngine(out); } catch (e) {
    if (window.DotGpuCaps) DotGpuCaps.showNoWebgl(e.message);   /* Freigabe R4: verstaendliche Meldung, Startbild weicht, die Exe erfaehrt es */
    else document.body.innerHTML = '<p style="padding:40px;font:16px sans-serif">' + tr('WebGL2 nicht verfügbar: {m}', { m: e.message }) + '</p>';
    return;
  }
  eng.onShaderError = name => { if (window.DotLab && DotLab.toast) DotLab.toast(tr('Ein Teil der Darstellung konnte auf dieser Grafikkarte nicht berechnet werden ({n}). Details stehen im Fehlerprotokoll.', { n: name }), true); };   /* Freigabe R4 */
  eng.setBlue(C.blueNoise(64), 64);
  setTimeout(() => { try { eng.warm(['gen', 'kuwahara', 'shapes', 'sep_cov', 'sep', 'fx_fire', 'fx_memory', 'fx_neoglow', 'fx_bokeh', 'fx_smear', 'fx_paper', 'fx_curtain', 'tensor', 'dog', 'xdog', 'fx_jpeg', 'fx_crt', 'fx_vhs']); } catch (e) { /* ignore */ } }, 400);
  // if the GPU driver resets, reload once (state is autosaved)
  out.addEventListener('webglcontextlost', e => { e.preventDefault(); try { const s = cloneOut(); delete s.src; delete s.layers; s.__v = STATE_VERSION; if (!asNewer) localStorage.setItem('dotlab.state.v2', JSON.stringify(s)); } catch (er) { /* ignore */ } const verdict = window.DotGpuCaps ? DotGpuCaps.noteLoss(Date.now()) : 'reload'; if (window.DotLog) DotLog.add('gpu', 'Grafik-Kontext verloren (' + verdict + ')'); if (window.DotGpuCaps) DotGpuCaps.hostLog('Grafik-Kontext verloren (' + verdict + ')'); if (verdict === 'ask') { DotGpuCaps.showLoss(); return; } (window.DotRecover ? DotRecover.beforeReload(3000) : Promise.resolve()).then(() => setTimeout(() => location.reload(), 1200)); });   /* Stufe 12 G, M50: erst Bild und Ebenen sichern, dann neu laden; beim Start kommt das Angebot */

  /* ---------- ED worker ---------- */
  function edRun(d, w, h, cfg, Cc) {
    // flip to top-down rows for natural diffusion direction
    const row = w * 4, a = new Uint8ClampedArray(d.length);
    for (let y = 0; y < h; y++) a.set(d.subarray((h - 1 - y) * row, (h - y) * row), y * row);
    if (cfg.jitter > 0) {
      let s = (cfg.seed * 9301 + 49297) % 233280 || 1;
      for (let i = 0; i < a.length; i += 4) { s = (s * 9301 + 49297) % 233280; const n = (s / 233280 - 0.5) * cfg.jitter * 160; a[i] += n; a[i + 1] += n; a[i + 2] += n; }
    }
    let pal = cfg.palette, luma = cfg.mode === 'luma' || cfg.mode === 'gradient';
    if (cfg.mode === 'channels') {
      const L = Math.max(2, Math.min(6, cfg.levels | 0)), p = [];
      for (let r = 0; r < L; r++) for (let g = 0; g < L; g++) for (let b = 0; b < L; b++) p.push([r, g, b].map(v => Math.round(v / (L - 1) * 255)));
      pal = p; luma = false;
    }
    const res = Cc.ditherImage(a, w, h, { algo: cfg.kernel, palette: pal, luma, serp: cfg.serp, strength: cfg.strength });
    const o = new Uint8Array(res.length);
    for (let y = 0; y < h; y++) o.set(res.subarray(y * row, (y + 1) * row), (h - 1 - y) * row);
    return o;
  }
  let worker = null, edBusy = false, edDirty = true;
  try {
    const code = 'var DotCore=(' + window.DotCoreFactory.toString() + ')();' + edRun.toString() +
      ';self.onmessage=function(e){var m=e.data;var r=edRun(new Uint8Array(m.buf),m.w,m.h,m.cfg,DotCore);self.postMessage({buf:r.buffer,w:m.w,h:m.h,id:m.id},[r.buffer]);};';
    worker = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
    worker.onmessage = e => { edBusy = false; eng.uploadED(new Uint8Array(e.data.buf), e.data.w, e.data.h); dirty = true; };
    worker.onerror = () => { worker = null; edBusy = false; };
  } catch (e) { worker = null; }
  const edCfg = R => ({ kernel: R.style.ed.kernel, serp: R.style.ed.serp, strength: R.style.ed.strength, jitter: R.style.ed.jitter, seed: frameN, palette: R.col.colors, mode: R.col.mode, levels: R.col.levels });
  let curR = null;
  function edRequest(e, low, w, h) {
    if (!edDirty) return;
    if (edBusy) return;
    edDirty = false;
    const px = e.read(low), cfg = edCfg(curR);
    if (worker) { edBusy = true; worker.postMessage({ buf: px.buffer, w, h, cfg }, [px.buffer]); }
    else { e.uploadED(edRun(px, w, h, cfg, C), w, h); }
  }
  const edSyncFor = R => (px, w, h) => edRun(px, w, h, edCfg(R), C);
  /* Stufe 8 E: Fehlerverteilung (Stil "ed") eines Objekts mit eigenem Look: Kern und Farben aus dessen Look (S, C), nicht aus dem Projekt */
  eng.edSyncObj = (px, w, h, S, C2) => edRun(px, w, h, { kernel: S.ed.kernel, serp: S.ed.serp, strength: S.ed.strength, jitter: S.ed.jitter, seed: frameN, palette: C2.colors, mode: C2.mode, levels: C2.levels }, C);

  /* ================= sources ================= */
  const vid = $('#vid');
  let srcInfo = { w: 1600, h: 1000, name: 'demo', el: null };
  let camStream = null, srcVersion = 0;
  function demoCanvas() {
    const c = document.createElement('canvas'); c.width = 1600; c.height = 1000; const x = c.getContext('2d');
    let g = x.createLinearGradient(0, 0, 1600, 1000); g.addColorStop(0, '#20124d'); g.addColorStop(0.5, '#e84a5f'); g.addColorStop(1, '#ffd166');
    x.fillStyle = g; x.fillRect(0, 0, 1600, 1000);
    g = x.createRadialGradient(560, 420, 30, 620, 470, 380); g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#7fd6ff'); g.addColorStop(1, '#0a2a6b');
    x.fillStyle = g; x.beginPath(); x.arc(620, 480, 360, 0, 7); x.fill();
    [['#ff3b1f', 1150, 300, 180], ['#141210', 1250, 660, 130], ['#efeae0', 1000, 720, 95]].forEach(s => { x.fillStyle = s[0]; x.beginPath(); x.arc(s[1], s[2], s[3], 0, 7); x.fill(); });
    x.fillStyle = '#141210'; x.save(); x.translate(0, 880); x.rotate(-0.05); for (let i = -2; i < 50; i++) x.fillRect(i * 64, 0, 32, 240); x.restore();
    x.fillStyle = '#efeae0'; x.font = '700 200px "Peppermoth Display", "Arial Black", sans-serif'; x.fillText('DOT', 90, 230);
    return c;
  }
  function fitImage(el, w, h) {
    const max = Math.min(4096, eng.maxTex);
    if (Math.max(w, h) <= max) return { el, w, h };
    const s = max / Math.max(w, h), c = document.createElement('canvas'); c.width = Math.round(w * s); c.height = Math.round(h * s);
    c.getContext('2d').drawImage(el, 0, 0, c.width, c.height);
    return { el: c, w: c.width, h: c.height };
  }
  /* F1: Freistellmaske der Quelle (srcInfo.subject = {data,w,h}) als Maske "subject" in die Engine; nur bei Bild/Video-Quelle */
  function maskSync() {
    const m = (srcInfo && srcInfo.subject) || (WP.on && WP.mask) || null, on = !!m && (S.src.kind === 'image' || S.src.kind === 'video');   /* WP.mask: Maske aus der Wallpaper-Konfiguration (I2) */
    eng.setMask('subject', on ? m.data : null, on ? m.w : 0, on ? m.h : 0);
  }
  let mainClip = null; // DotMedia.VideoClip | FrameClip for the main video source (seamless loops)
  function dropMainClip() { if (mainClip && !mainClip.shared) mainClip.destroy(); else if (mainClip && mainClip.A) { mainClip.A.pause(); mainClip.B.pause(); } mainClip = null; eng.setSource2(null, 0); }
  function useStill(el, w, h, name, keepCin) {
    stopCam(); vid.pause(); vid.removeAttribute('src'); vid.load(); dropMainClip();
    const f = fitImage(el, w, h);
    srcInfo = { w: f.w, h: f.h, name: name || tr('bild'), el: f.el, kind: 'image' };
    eng.setSource(f.el, f.w, f.h); eng.setBlendImage(f.el, f.w, f.h);
    if (!keepCin && S.cin.transfer === 'linear') S.cin.transfer = 'srgb';
    S.src.kind = 'image';
    afterSourceChange();
  }
  /* Stufe 9 A: Erzeuger als Quelle (makesrc.js): sein Canvas ist die Quelle, Hochladen bei Aenderung macht DotMakeSrc.sync (Haken in resolve0) */
  function useMake(el, w, h, name) {
    stopCam(); vid.pause(); vid.removeAttribute('src'); vid.load(); dropMainClip();
    srcInfo = { w, h, name: name || tr('erzeuger'), el, kind: 'image' };
    eng.setSource(el, w, h); eng.setBlendImage(el, w, h);
    if (S.cin.transfer === 'linear') S.cin.transfer = 'srgb';
    S.src.kind = 'make';
    afterSourceChange();
  }
  // HDR / high bit depth stills: float texture + input transform instead of an 8-bit copy
  function useFloat(a) {
    stopCam(); vid.pause(); dropMainClip();
    const fl = a.float; let data = fl.data, w = fl.w, h = fl.h;
    const max = Math.min(8192, eng.maxTex);
    if (Math.max(w, h) > max) { const sc = max / Math.max(w, h), w2 = Math.round(w * sc), h2 = Math.round(h * sc), d2 = new Float32Array(w2 * h2 * 4); for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) { const si = (Math.floor(y / sc) * w + Math.floor(x / sc)) * 4, o = (y * w2 + x) * 4; d2[o] = data[si]; d2[o + 1] = data[si + 1]; d2[o + 2] = data[si + 2]; d2[o + 3] = data[si + 3]; } data = d2; w = w2; h = h2; }
    eng.setSourceFloat(data, w, h); eng.setBlendImage(a.el, a.el.width, a.el.height);
    srcInfo = { w, h, name: a.name, el: a.el, kind: 'image', info: a.info };
    if (a.hdr && a.linear) { S.cin.transfer = 'linear'; S.cin.ev = +(a.autoEV || 0).toFixed(2); if (S.cin.tone === 'clip') S.cin.tone = 'aces'; toast(tr('HDR erkannt – Tonemapping aktiv (unter Bild: Farbraum & HDR)')); }
    else if (S.cin.transfer === 'linear') S.cin.transfer = 'srgb';
    S.src.kind = 'image';
    afterSourceChange(); refreshPanels(['img']);
  }
  function useClip(a, keepLoop) {
    stopCam(); vid.pause(); if (mainClip !== a.clip) dropMainClip();
    mainClip = a.clip;
    if (!keepLoop) S.vloop = { in: 0, out: 0, speed: 1, loop: a.kind === 'frames' ? 'cut' : 'xfade', fade: a.kind === 'frames' ? 0.25 : 0.6 };
    mainClip.cfg = S.vloop;
    const subj = srcInfo.kind === 'video' && srcInfo.el === a.el ? srcInfo.subject : undefined;   // F1: dieselbe Videoquelle behaelt ihre Maske
    srcInfo = { w: a.w, h: a.h, name: a.name || 'video', el: a.el, kind: 'video', file: a.converted ? null : a.file, info: a.info, subject: subj };
    eng.setSource(a.el, a.w, a.h);
    if (S.cin.transfer === 'linear') S.cin.transfer = 'srgb';
    S.src.kind = 'video'; if (mainClip.play) mainClip.play(S.anim.play); afterSourceChange(); updateTransport();
  }
  let lastFile = null;
  function useVideo(url, name) {
    const clip = new DotMedia.VideoClip(url, name || 'video');
    clip.ready.then(() => useClip({ kind: 'video', clip, w: clip.w, h: clip.h, el: clip.A, name: name || 'video', file: lastFile, info: 'Video' }, true))
      .catch(e => toast(tr('Video konnte nicht geladen werden: {m}', { m: e.message }), true));
  }
  async function startCam(screen) {   /* screen === true: Bildschirm oder Fenster (Stufe 12 G, M15, screencap.js); der Klick-Ereignis-Parameter der Kachel Kamera zaehlt nicht */
    const scr = screen === true && window.DotScreen;
    try {
      const prev = camStream;
      camStream = scr ? await navigator.mediaDevices.getDisplayMedia(DotScreen.constraints()) : await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } } });
      if (prev && prev !== camStream) prev.getTracks().forEach(t => t.stop());
      const mine = camStream;
      vid.removeAttribute('src'); vid.srcObject = camStream; vid.muted = true; await vid.play();
      srcInfo = { w: vid.videoWidth, h: vid.videoHeight, name: scr ? DotScreen.NAME : 'webcam', el: vid, kind: 'cam' };
      eng.setSource(vid, vid.videoWidth, vid.videoHeight);
      if (scr) mine.getVideoTracks().forEach(t => t.addEventListener('ended', () => { if (camStream !== mine) return; stopCam(); const c = demoCanvas(); useStill(c, c.width, c.height, 'demo'); toast(tr('Bildschirm-Aufnahme beendet.')); }));
      startOriginal(); S.src.kind = 'cam'; afterSourceChange(); updateTransport();
    } catch (e) { if (scr) { const r = DotScreen.classify(e); toast(r.text, !r.abort); } else toast(tr('Webcam nicht verfügbar: {m}', { m: e.message }), true); }
  }
  function stopCam() { if (camStream) { camStream.getTracks().forEach(t => t.stop()); camStream = null; vid.srcObject = null; } }
  function loadFile(f) { if (f) importFiles([f], 'src'); }
  /* Leisten A: im unberuehrten Programm startet die erste Bildquelle unveraendert (original.js); eigene Arbeit bleibt. Der Wechsel ersetzt den Kopf des Verlaufs (kein eigener Rueckgaengig-Schritt). */
  function startOriginal() { if (!window.DotOriginal || !DotOriginal.onSource(S, defaults(), 'image')) return; if (hist.length) hist[histPos] = JSON.stringify(S); refreshPanels(); }
  function useAsset(a) {
    lastFile = a.file || null;
    if (a.clip) useClip(a);
    else if (a.float) useFloat(a);
    else useStill(a.el, a.w, a.h, a.name);
    srcInfo.info = a.info;
  }
  function useGenerator() { lookGenBack = null; stopCam(); vid.pause(); if (mainClip && mainClip.play) mainClip.play(false); S.src.kind = 'gen'; afterSourceChange(); }
  // mean luminance of the source (decides which colour a "background" layer replaces)
  let srcLum = 0.5;
  function measureSrcLum() {
    srcLum = 0.5; const el = srcInfo.el; if (!el || S.src.kind === 'gen') return;
    try { const c = document.createElement('canvas'); c.width = 32; c.height = 20; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(el, 0, 0, 32, 20); const d = x.getImageData(0, 0, 32, 20).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; srcLum = s / (d.length / 4) / 255; } catch (e) { /* ignore */ }
  }
  function afterSourceChange() {
    srcVersion++; measureSrcLum();
    document.dispatchEvent(new CustomEvent('pm:source', { detail: { version: srcVersion } }));   /* Stufe 15 D: neue Quelle fertig geladen (sfxwire.js) */
    if (S.make) S.make.on = S.src.kind === 'make';   /* Stufe 9 A: nur dann entsteht das Bild nach dem Neuladen wieder aus dem Erzeuger */
    if (S.frame.autoCenter && S.src.kind === 'image') autoCenter(true); else { S.frame.ox = 0; S.frame.oy = 0; }
    eng.fluidReset(); freeExportTargets();   // K3: Export-/Vorschau-Ziele sind nach Quellwechsel veraltet (frueher nebenbei durch die Look-Vorschauen)
    refreshPanels(['src']); invalidate(); fitSoon(); updateTransport();
  }

  /* ---------- frame / format ---------- */
  function aspectOf() {
    const a = S.frame.aspect;
    if (a !== 'orig') { const p = a.split(':'); return +p[0] / +p[1]; }
    if (S.src.kind === 'gen') return 16 / 10;
    let r = srcInfo.w / srcInfo.h;
    if (Math.round(S.frame.rot / 90) % 2) r = 1 / r;
    return r;
  }
  function refSize() {
    const a = aspectOf(), L = Math.min(S.frame.res, (eng && eng.maxTex) || 16384);   /* Freigabe R4: nie groesser als die Texturgrenze der Grafikkarte */
    return a >= 1 ? [L, Math.max(16, Math.round(L / a))] : [Math.max(16, Math.round(L * a)), L];
  }
  // centre the crop on the most "interesting" area (edges + saturation)
  function autoCenter(silent) {
    if (!srcInfo.el || S.src.kind === 'gen') return;
    const n = 96, c = document.createElement('canvas'), s = n / Math.max(srcInfo.w, srcInfo.h);
    c.width = Math.max(8, Math.round(srcInfo.w * s)); c.height = Math.max(8, Math.round(srcInfo.h * s));
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(srcInfo.el, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height).data, w = c.width, h = c.height;
    let sx = 0, sy = 0, sw = 0;
    const L = i => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    for (let y = 1; y < h - 1; y++) for (let xx = 1; xx < w - 1; xx++) {
      const i = (y * w + xx) * 4, gx = L(i + 4) - L(i - 4), gy = L(i + w * 4) - L(i - w * 4);
      const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
      const cb = 1 - 0.6 * Math.hypot(xx / w - 0.5, y / h - 0.5);
      const wt = (Math.hypot(gx, gy) + (mx - mn) * 0.35) * cb;
      sx += xx * wt; sy += y * wt; sw += wt;
    }
    if (sw <= 0) return;
    const cx = sx / sw / w, cy = sy / sw / h;
    const A = aspectOf(), sa = srcInfo.w / srcInfo.h, hs = S.frame.fit === 'contain' ? Math.min(1, A / sa) : Math.max(1, A / sa);
    const szx = sa * hs, szy = hs, z = S.frame.zoom;
    const slx = Math.max(0, 1 - A / (szx * z)) * 0.5, sly = Math.max(0, 1 - 1 / (szy * z)) * 0.5;
    S.frame.ox = slx > 1e-3 ? clamp((cx - 0.5) / slx, -1, 1) : 0;
    S.frame.oy = sly > 1e-3 ? clamp(((1 - cy) - 0.5) / sly, -1, 1) : 0;
    if (!silent) { refreshPanels(['src']); invalidate(); toast(tr('Motiv zentriert')); }
  }

  /* ================= render loop ================= */
  let LAB = null, LABA = null;
  let dirty = true, animT = 0, frameN = 0, lastTs = performance.now(), fps = 0, fpsAcc = 0, fpsN = 0;
  let recorder = null, busyExport = false;
  let flipRun = false, flipQuiet = false;   /* Stufe 8b F: Daumenkino laeuft (kein Autosave, keine Zwischen-Toasts), flipbook.js */
  const split = { on: false, pos: 0.5 };
  const snapCmp = { id: null, name: '', state: null, rt: null, ver: -1 };   // F8: Vergleichsseite der Teilungsansicht (null = Original)
  const ANIM_FX = { vhs: 1, jpeg: 1, grain: 1, echo: 1, plexus: 1, neoglow: 1, fire: 1, slice: 1, sweep: 1, memory: 1, displace: 1, scanner: 1, static: 1, warp: 1, holo: 1, risograin: 1, konturfluss: 1 };
  function graphAnim() {
    return S.graph.nodes.some(n => !n.bypass && (n.type === 'gen' || n.type === 'feedback' || n.type === 'studio' || n.type === 'source' && S.src.kind !== 'image' || (n.type === 'pattern' && n.p.speed > 0) || (n.type === 'fx' && ANIM_FX[n.p.fx]) || (n.type === 'stfx' && ANIM_FX[n.fxId || n.p.fx]) || (n.type === 'stsrc' && S.src.kind !== 'image') ||
      ((n.type === 'solid' || n.type === 'gradmap') && n.p.speed) || (n.type === 'transform' && n.p.spin) || (n.type === 'shape' && (n.p.spin || n.p.shape === 'blob')) || (n.type === 'text' && n.p.anim > 0) || n.type === 'draw'));
  }
  function needsAnim() {
    if (!S.anim.play) return false;
    if (S.keys && Object.keys(S.keys).length) return true;
    if (S.graph.on && graphAnim()) return true;
    if (macroActive() && S.macro && S.macro.chaos > 0.001) return true;
    if (S.col && S.col.cycleSpeed > 0 && paletteRuns(S.col)) return true;   /* Stufe 12 F, M8: Palettenlauf bewegt das Bild */
    if (Object.values(S.mod).some(m => !m.field && m.shape !== 'time')) return true;   /* I9: Tageszeit allein braucht kein Dauer-Rendern (DotTime.watch meldet je Minute) */
    if (S.src.kind === 'gen') return true;
    if (S.src.kind === 'make' && window.DotMakeSrc && DotMakeSrc.live()) return true;   /* Stufe 9 A: nur Erzeuger mit zeitabhaengigem draw */
    if (window.DotForces && DotForces.mode(S.forces, !!(window.DotMakeSrc && DotMakeSrc.canBend && DotMakeSrc.canBend(S)), false) !== 'off') return true;   /* Stufe 10 A: wirkende Kraefte laufen als Animation */
    if (window.DotWeather && DotWeather.needsAnim && DotWeather.needsAnim(S)) return true;   /* Stufe 10 A: Haken fuer B (Teilchen, Wetter) */
    if (window.DotImpulse && DotImpulse.needsAnim && DotImpulse.needsAnim(S)) return true;   /* Stufe 10 A: Haken fuer C (laufende Impulse, Wiedergabe der Aufnahme) */
    if (AU.active) return true;
    if (S.layers.some(L => L.on && L.motion !== 'none')) return true;
    if (S.style.mode === 'shapes' && S.style.shapes.swirl) return true;
    if (S.text.on && Object.keys(S.mod).some(k => k.startsWith('text.'))) return true;
    if (S.style.temporal && S.style.mode === 'raster') return true;
    if (S.style.mode === 'ed' && S.style.ed.jitter > 0) return true;
    if (S.style.mode === 'contour' && S.style.contour.flow !== 0) return true;
    for (const e of S.fx) {
      if (!e.on) continue;
      if (ANIM_FX[e.id]) return true;
      if (e.id === 'geo' && e.p.motion !== 'none') return true;
      if (e.id === 'wave' && e.p.speed !== 0) return true;
      if (e.id === 'scan' && e.p.speed !== 0) return true;
      if (e.id === 'rgbsplit' && e.p.jit > 0) return true;
    }
    return false;
  }
  function invalidate() { dirty = true; edDirty = true; histSoon(); }
  let lastVidTime = -1, refCache = [0, 0];
  function renderPreview() {
    const ref = refSize();
    curR = resolve(animT);
    if (window.DotZonesUI) DotZonesUI.tick(curR);   /* Z1: Griffe/Schimmer an die Platzierung anpassen */
    if (curR.depth && curR.depth.on) DotDepth.attach(curR.depth);   /* I2: Blickposition (Maus/Eigenbewegung) nur fuer die Vorschau; Exporte bleiben ruhig */
    maskSync();
    if (split.on && snapCmp.state && snapCmp.ver !== srcVersion) snapRenderCmp();   // F8: neues Bild -> Vergleichsseite neu rechnen
    if (window.DotChain) DotChain.tick(S, !!LAB && LAB.mode === 'lab');   // K1: Labor-Ansicht der Studio-Kette abgleichen, Banner
    if (window.DotObjEdit) DotObjEdit.previewR(curR);   /* B2: nur Vorschau: im Modus "Nur dieses Objekt" die anderen ausblenden */
    if (window.DotLinie) DotLinie.resetStats();
    const t0 = performance.now();
    try {
      eng.render(curR, { ref, k: 1, time: animT, frame: frameN, toScreen: true, split: split.on ? split.pos : null, cmp: split.on ? snapCmp.rt : null, edRequest, overlay: frameOverlay, textOverlay, geo: geoOverlay, lens: lensState(), view: S.graph.on ? S.graph.solo : null });
    } catch (e) { console.error(e); toast(tr('Renderfehler: {m}', { m: e.message }), true); }
    if (window.DotViewMip) DotViewMip.after(view.z);   /* U8: Anzeige unter 100 % ueber eine Zwischenflaeche mit Flaechenmittel (viewmip.js) */
    statMs.push(performance.now() - t0); if (statMs.length > 10) statMs.shift();   // R8: Rechenzeit (CPU) des Bildes, Mittel ueber 10 Bilder
    statLines = window.DotLinie ? DotLinie.stats() : null; updateHud();
    dirtyRendered = true;
    if (window.DotCtlText) DotCtlText.update();   /* Stufe 13 F2: Rahmen nach dem Bild nachziehen (animierter Text, nachgeladene Schrift) */
    if (ref[0] !== refCache[0] || ref[1] !== refCache[1]) { refCache = ref; out.style.width = ref[0] + 'px'; out.style.height = ref[1] + 'px'; vpEl.style.width = ref[0] + 'px'; vpEl.style.height = ref[1] + 'px'; if (view.fit) fitView(true); }
  }
  // fluid input
  const fluidSplats = [];
  let autoPhase = 0;
  function tick(now) { tickOnce(now); requestAnimationFrame(tick); }
  function tickOnce(now) {
    const dt = Math.min(0.1, (now - lastTs) / 1000); lastTs = now;
    fpsAcc += dt; fpsN++; if (fpsAcc > 0.5) { fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; updateHud(); }
    cursorTick(dt);
    if (LAB) LAB.frame(now);
    if (window.__ktl) ktlTick();
    if (!WP.on) bgTick(now);
    audioTick(now); if (DotTime.watch(S.mod, now)) { dirty = true; edDirty = true; }   /* I9: neue Minute -> Tageszeit-Regler neu rechnen */
    if (WP.on && (WP.paused || now - WP.last < 1000 / WP.fps - 2)) return;
    if (WP.on) WP.last = now;
    if (!busyExport) {
      if (needsAnim()) { animT += dt * S.anim.speed; frameN++; dirty = true; edDirty = true; }
      if (S.src.kind === 'video' && mainClip) {
        mainClip.cfg = S.vloop;
        const fr = mainClip.update(dt, S.anim.play);
        if (fr.changed && fr.a) { eng.setSource(fr.a, fr.w, fr.h); eng.setSource2(fr.b, fr.mix); dirty = true; edDirty = true; }
        updateTimeline();
      } else if (S.src.kind === 'cam' && vid.readyState >= 2 && !vid.seeking) {
        lastVidTime = vid.currentTime; eng.setSource(vid, vid.videoWidth, vid.videoHeight); dirty = true; edDirty = true;
      }
      if (mediaTick(dt)) { dirty = true; edDirty = true; }
      if (S.fluid.on && eng.fluidInit(aspectOf())) {
        if (S.fluid.auto && S.anim.play) {
          autoPhase += dt * S.anim.speed;
          const x = 0.5 + 0.32 * Math.sin(autoPhase * 0.9), y = 0.5 + 0.28 * Math.sin(autoPhase * 1.3 + 1);
          const dx = 0.32 * 0.9 * Math.cos(autoPhase * 0.9), dy = 0.28 * 1.3 * Math.cos(autoPhase * 1.3 + 1);
          fluidSplats.push({ x, y, dx: dx * 600 * S.fluid.force, dy: dy * 600 * S.fluid.force, r: S.fluid.brush * S.fluid.brush * 0.5 });
        }
        eng.fluidStep(1 / 60 * (S.anim.play ? S.anim.speed : 1), fluidSplats.splice(0), { curl: S.fluid.curl, diss: S.fluid.diss, relax: S.fluid.relax });
        dirty = true; edDirty = true;
      }
      if (S.depth.on && eng.hasMask('subject') && (S.src.kind === 'image' || S.src.kind === 'video') && !WP.paused && DotDepth.step(S.depth, dt, now, reduceMotion())) { dirty = true; edDirty = true; }   /* I2: Parallaxe-Blickposition glaetten */
      if (tool === 'lens' && lensHover && S.lens.mode === 'ripple') dirty = true;
      if (dirty) { dirty = false; renderPreview(); }
      updateModIndicators();
      probeTick();
      trimTick(); if (tool === 'layer') updateLayerBox();
    }
  }

  /* ================= view (zoom/pan/fit/split/tools) ================= */
  const stage = $('#stage'), vpEl = $('#viewport'), hud = $('#hud');
  const view = { x: 0, y: 0, z: 1, fit: true };
  let tool = 'hand';
  if (window.DotViewMip) DotViewMip.attach(out, vpEl);
  function applyView(anim) {
    vpEl.classList.toggle('anim', !!anim && !reduceMotion());
    const snap = window.DotViewMip && DotViewMip.active(view.z) ? Math.round : (v => v);   /* U8: unter 100 % auf ganze Pixel setzen, sonst verwischt die verkleinerte Anzeige */
    vpEl.style.transform = 'translate(' + snap(view.x) + 'px,' + snap(view.y) + 'px) scale(' + view.z + ')';
    vpEl.style.setProperty('--z', view.z);
    if (window.DotCtlText) DotCtlText.update();   /* Stufe 13 F2: Griffe folgen Zoom und Verschieben */
    vpEl.classList.toggle('smooth', view.z < 1);
    if (window.DotViewMip && DotViewMip.lastZoom() !== view.z) dirty = true;   /* U8: Zwischenflaeche fuer den neuen Zoom neu rechnen */
    $('#zoomVal').textContent = Math.round(view.z * 100) + '%';
    positionSplit();
    if (anim) setTimeout(() => vpEl.classList.remove('anim'), 520);
  }
  /* Stufe 13 U4: ab 601 px ist die Werkzeugleiste eine feste Zeile unter dem Bild; ihre Hoehe wird freigehalten (darunter schwebt sie wie bisher, 40 px) */
  const barH = () => { const tb = document.querySelector('.stage > .toolbar'); return tb && window.matchMedia && matchMedia('(min-width: 601px)').matches && tb.offsetHeight ? tb.offsetHeight : 40; };
  function fitView(anim) {
    const r = stage.getBoundingClientRect(), [w, h] = refCache[0] ? refCache : refSize();
    const pad = Math.min(56, r.width * 0.06), tbH = barH();
    view.z = Math.min((r.width - pad * 2) / w, (r.height - pad * 2 - tbH) / h);
    view.x = (r.width - w * view.z) / 2; view.y = (r.height - tbH - h * view.z) / 2 + 4; view.fit = true; applyView(anim);
  }
  let fitT = 0; function fitSoon() { view.fit = true; clearTimeout(fitT); fitT = setTimeout(() => fitView(true), 30); }
  function zoomAt(mx, my, nz) { nz = clamp(nz, 0.05, 32); view.x = mx - (mx - view.x) * nz / view.z; view.y = my - (my - view.y) * nz / view.z; view.z = nz; view.fit = false; applyView(); }
  function zoomCenter(f) { const r = stage.getBoundingClientRect(); zoomAt(r.width / 2, r.height / 2, view.z * f); }
  stage.addEventListener('wheel', e => { e.preventDefault(); if (tool === 'layer' && selLayer() && (e.altKey || e.ctrlKey || e.shiftKey)) { const L = selLayer(); if (e.altKey) L.rot += e.deltaY > 0 ? -2 : 2; else L.scale = clamp(L.scale * Math.exp(-e.deltaY * 0.0015), 0.02, 20); invalidate(); refreshLayerPanel(); return; } const r = stage.getBoundingClientRect(); zoomAt(e.clientX - r.left, e.clientY - r.top, view.z * Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
  /* I2: Parallaxe-Vorschau - Mausposition ueber der Bildflaeche steuert die Blickposition (nur wenn Tiefe an ist; abschaltbar mit depth.mouse) */
  stage.addEventListener('pointermove', e => { if (!S.depth.on || !S.depth.mouse || e.pointerType === 'touch' || e.buttons) return; const n = DotDepth.fromRect(vpEl.getBoundingClientRect(), e.clientX, e.clientY); DotDepth.mouse(n[0], n[1], performance.now()); });
  stage.addEventListener('pointerleave', () => { if (S.depth.on) DotDepth.leave(performance.now()); });
  let drag = null;
  function frameUV(e) { const r = vpEl.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height]; }
  stage.addEventListener('pointerdown', e => {
    if (e.target.closest('.stage-ui')) return;
    if (e.button === 0 && window.DotImpulseUI && DotImpulseUI.armed && DotImpulseUI.armed() && DotImpulseUI.click(e, frameUV(e))) return;   /* Stufe 10 A: Haken fuer C: Klick ins Bild, wenn ein Impuls-Feld gewaehlt ist (uv = frameUV: x links->rechts, y UNTEN->oben); true = verbraucht */
    if (e.button === 0 && tool === 'hand' && LAB && LAB.mode === 'easy' && !S.edit && window.DotImpulseUI && DotImpulseUI.easyClick && DotImpulseUI.easyClick(e, frameUV(e))) return;   /* Stufe 10 E: Einfach-Modus: Klick ins Bild = Windstoss */
    if (tool === 'layer' && e.button === 0 && layerPointerDown(e)) { drag = { layer: true }; stage.classList.add('dragging'); stage.setPointerCapture(e.pointerId); return; }
    if (tool === 'draw' && e.button === 0 && LABA && LABA.drawDown(e)) { drag = { draw: true }; stage.setPointerCapture(e.pointerId); return; }
    if (e.target.closest('#splitLine')) { drag = { split: true }; stage.setPointerCapture(e.pointerId); return; }
    if (tool === 'pick' && e.button === 0) { pickColor(); return; }
    const fluidMode = tool === 'fluid' && e.button === 0 && !e.altKey;
    if (fluidMode && !S.fluid.on) { S.fluid.on = true; refreshPanels(['motion']); }
    drag = fluidMode ? { fluid: true, uv: frameUV(e) } : { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
    stage.setPointerCapture(e.pointerId); stage.classList.add('dragging');
  });
  stage.addEventListener('pointermove', e => {
    if (tool === 'fluid') updateBrush(e);
    probeMove(e);
    if (!drag) return;
    if (drag.layer) { layerPointerMove(e); return; }
    if (drag.draw) { LABA.drawMove(e); return; }
    if (drag.split) { const r = vpEl.getBoundingClientRect(); split.pos = clamp((e.clientX - r.left) / r.width, 0, 1); positionSplit(); dirty = true; return; }
    if (drag.fluid) {
      const uv = frameUV(e), dx = uv[0] - drag.uv[0], dy = uv[1] - drag.uv[1]; drag.uv = uv;
      fluidPush(uv, dx, dy);
      return;
    }
    view.x = drag.vx + e.clientX - drag.x; view.y = drag.vy + e.clientY - drag.y; view.fit = false; applyView();
    updateLayerBox();
  });
  const endDrag = () => { if (drag && drag.draw) LABA.drawUp(); if (drag && drag.layer && window.DotStage) DotStage.up(); drag = null; stage.classList.remove('dragging'); };
  stage.addEventListener('pointerup', endDrag); stage.addEventListener('pointercancel', endDrag);
  stage.addEventListener('dblclick', e => { if (e.target.closest('.stage-ui')) return; if (window.DotStage && DotStage.dblclick(e)) return; fitView(true); });
  function positionSplit() {
    const sl = $('#splitLine'); sl.hidden = !split.on; if (!split.on) return;
    const cm = !!snapCmp.rt; sl.querySelector('.sl-a').textContent = cm ? snapCmp.name.toUpperCase() : tr('VORHER'); sl.querySelector('.sl-b').textContent = cm ? tr('JETZT') : tr('NACHHER');
    const r = vpEl.getBoundingClientRect(), sr = stage.getBoundingClientRect();
    sl.style.left = (r.left - sr.left + r.width * split.pos) + 'px'; sl.style.top = Math.max(0, r.top - sr.top) + 'px'; sl.style.height = Math.min(sr.height, r.height) + 'px';
  }
  new ResizeObserver(() => { if (view.fit) fitView(); else positionSplit(); }).observe(stage);
  // fluid cursor modes: push / vortex / ripple
  function fluidPush(uv, dx, dy) {
    const f = 5200 * S.fluid.force, r = S.fluid.brush * S.fluid.brush * 0.5, m = S.fluid.mode;
    if (m === 'vortex') {
      const sp = Math.hypot(dx, dy) * f * 0.9 + 60 * S.fluid.force, rr = S.fluid.brush * 0.6;
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; fluidSplats.push({ x: uv[0] + Math.cos(a) * rr, y: uv[1] + Math.sin(a) * rr, dx: -Math.sin(a) * sp, dy: Math.cos(a) * sp, r: r * 0.6 }); }
    } else if (m === 'ripple') {
      const sp = Math.hypot(dx, dy) * f * 0.7 + 40 * S.fluid.force, rr = S.fluid.brush * 0.5;
      for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; fluidSplats.push({ x: uv[0] + Math.cos(a) * rr, y: uv[1] + Math.sin(a) * rr, dx: Math.cos(a) * sp, dy: Math.sin(a) * sp, r: r * 0.5 }); }
    } else fluidSplats.push({ x: uv[0], y: uv[1], dx: dx * f, dy: dy * f, r });
  }
  function setTool(t) {
    tool = t; $$('[data-tool]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tool === t)));
    stage.dataset.tool = t; cursorEl.classList.toggle('brush', t === 'fluid'); if (t !== 'lens') { lensHover = false; dirty = true; }
    updateLayerBox(); if (window.DotZonePaint) DotZonePaint.toolChanged(t); if (window.DotMakeHand) DotMakeHand.toolChanged(t);   /* Stufe 9 E */
    if (window.DotForcesUI) DotForcesUI.toolChanged(t);   /* Stufe 10 A: Werkzeug "Kraft" */
    if (t === 'fluid' && !S.fluid.on) { S.fluid.on = true; refreshPanels(['motion']); invalidate(); }
  }
  function updateBrush() { /* brush size shown by cursor ring */ const r = vpEl.getBoundingClientRect(); cursorEl.style.setProperty('--brush', Math.max(14, S.fluid.brush * r.height * 1.1) + 'px'); }
  ['dragenter', 'dragover'].forEach(n => stage.addEventListener(n, e => { e.preventDefault(); stage.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(n => stage.addEventListener(n, e => { e.preventDefault(); if (n === 'drop' || !stage.contains(e.relatedTarget)) stage.classList.remove('over'); }));
  stage.addEventListener('drop', e => {
    if (window.DotStage && DotStage.drop(e)) return;   /* B1: mit geladenem Bild landet die Datei als Objekt an der Loslass-Stelle */
    const fs = Array.from(e.dataTransfer.files || []); if (!fs.length) return;
    const r = stage.getBoundingClientRect(), zx = (e.clientX - r.left) / r.width, target = zx < 1 / 3 ? 'src' : zx < 2 / 3 ? 'top' : 'bg';
    importFiles(fs, target);
  });
  stage.addEventListener('dragover', e => { if (window.DotStage && DotStage.dragover(e)) return; const r = stage.getBoundingClientRect(), zx = (e.clientX - r.left) / r.width; $$('#dropZones > div').forEach((z, i) => z.classList.toggle('hot', Math.floor(zx * 3) === i)); });
  addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => e.preventDefault());

  /* R8: Statuszeile (status.js): Groesse, Stil, Zellen, Linien/Punkte, Rechenzeit, fps; gedrosselt auf 4 Aktualisierungen pro Sekunde */
  const statMs = []; let statLines = null;
  const statusLine = window.DotStatus ? DotStatus.mount(hud, () => innerWidth <= 700) : null;
  function updateHud() {
    if (window.DotUIAccent) DotUIAccent.sync(S.col.colors);   /* G1 (R9): Oberflächen-Akzent folgt der Palette; ändert nur bei neuer Palette */
    if (!statusLine) return;
    const ref = refCache[0] ? refCache : refSize(), live = needsAnim();
    statusLine.set({ w: ref[0], h: ref[1], mode: S.style.mode, cells: DotStatus.cellsOf(S.style, ref),
      lines: statLines ? statLines.lines : 0, points: statLines ? statLines.points : 0, layers: S.layers.length + 1,
      ms: statMs.length ? statMs.reduce((a, b) => a + b, 0) / statMs.length : 0, fps: fps, live: live,
      make: window.DotMakeSrc && S.src.kind === 'make' ? DotMakeSrc.statusText() : null });   /* Stufe 9 A: Kennung und Zaehler des Erzeugers */
  }

  /* ---------- transport (video / animation) ---------- */
  function updateTransport() {
    const isVid = S.src.kind === 'video';
    $('#tlWrap').hidden = !isVid;
    $('#btnPlay').setAttribute('aria-pressed', String(S.anim.play));
    DotIcons.set($('#btnPlay'), S.anim.play ? 'pause' : 'play');
  }
  function updateTimeline() {
    if (S.src.kind !== 'video' || !mainClip || !mainClip.duration) return;
    const tl = $('#timeline'), t = mainClip.time, d = mainClip.duration; if (document.activeElement !== tl) tl.value = t / d * 1000;
    $('#tlTime').textContent = fmtTime(t) + ' / ' + fmtTime(d);
  }
  const fmtTime = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  function togglePlay() {
    S.anim.play = !S.anim.play;
    if (S.src.kind === 'video' && mainClip && mainClip.play) mainClip.play(S.anim.play);
    updateTransport(); refreshPanels(['motion']); dirty = true;
  }

  /* ================= UI builder ================= */
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const k in props || {}) {
      const v = props[k]; if (v == null || v === false) continue;
      if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k === 'html') e.innerHTML = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'value' || k === 'checked') e[k] = v; else e.setAttribute(k, v === true ? '' : v);
    }
    kids.flat().forEach(c => { if (c != null && c !== false) e.append(c); });
    return e;
  }
  const ic = (n, o) => DotIcons.el(n, o);   /* eigene Symbolfamilie (icons.js) */
  const dec = st => { const s = String(st); return s.includes('.') ? s.split('.')[1].length : 0; };
  let fid = 0;
  function onSet(path, v, after) { setPath(S, path, v); if (S.keys && S.keys[path] && S.keys[path].length) setKey(path, v); invalidate(); if (after) after(v); }
  // slider row with modulation button and live indicator
  function slider(par, path, label, min, max, step, o) {
    o = o || {}; label = trl(label);
    const sc = schemaRange(path);
    if (sc && !sc.conflict) { min = sc.min; max = sc.max; step = sc.step; }  // T16: Bereich aus schema.js (gleich den Aufruf-Argumenten; bei Widerspruechen zaehlen die eigenen)
    REG[path] = { min, max, step, label };
    const id = 'c' + (fid++), val = getPath(S, path);
    const inp = h('input', { type: 'range', id, min, max, step, value: val, 'aria-label': label });
    const outp = h('output', { for: id });
    const track = h('div', { class: 'sl' }, inp, h('i', { class: 'mv' }));
    const modBtn = o.noMod ? null : h('button', { type: 'button', class: 'modb', title: tr('Animieren (LFO) (am Regler: Taste M)'), 'aria-label': tr('{name} animieren', { name: label }) }, ic('wave'));
    const keyBtn = o.noMod ? null : h('button', { type: 'button', class: 'keyb', title: tr('Keyframe setzen oder entfernen (am Regler: Taste K)'), 'aria-label': tr('{name} Keyframe', { name: label }) }, ic('key'));
    if (keyBtn) keyBtn.addEventListener('click', ev => { ev.stopPropagation(); toggleKey(path); });
    const row = h('div', { class: 'row sld' + (S.keys && S.keys[path] && S.keys[path].length ? ' keyed' : ''), 'data-path': path }, h('label', { for: id, text: label }), outp, keyBtn, modBtn, track);
    const show = v => { outp.textContent = o.fmt ? o.fmt(v) : (+v).toFixed(dec(step)) + (o.unit || ''); track.style.setProperty('--pf', (v - min) / (max - min)); };
    inp.addEventListener('input', () => { const v = +inp.value; show(v); onSet(path, v, o.on); });
    if (window.DotNum) { DotNum.attach(outp, inp, { scale: o.pct ? 100 : 1 }); DotNum.keys(inp); }   /* 8b B: Zahl anklicken und tippen; Umschalt+Pfeil/Bild auf-ab = x10 */
    /* Stufe 14 A1c/B1-18: ein Tab-Stopp je Regler (der Regler selbst). Zahl: Eingabetaste; Keyframe: K; Animieren: M; Maus wie bisher. */
    outp.tabIndex = -1; if (keyBtn) keyBtn.tabIndex = -1; if (modBtn) modBtn.tabIndex = -1;
    outp.addEventListener('focus', () => { if (document.activeElement === outp) inp.focus(); });   /* nach der Zahleneingabe zurueck auf den Regler */
    inp.addEventListener('keydown', e => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
      if (e.key === 'Enter' && window.DotNum) { e.preventDefault(); outp.click(); }
      else if (!o.noMod && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); toggleKey(path); }
      else if (!o.noMod && modBtn && (e.key === 'm' || e.key === 'M')) { e.preventDefault(); modBtn.click(); }
    });
    row.addEventListener('dblclick', e => { if (e.target === row.querySelector('label') && o.def != null) { inp.value = o.def; show(o.def); onSet(path, o.def, o.on); } });
    if (modBtn) modBtn.addEventListener('click', ev => { ev.stopPropagation(); openMod(path, label, modBtn); });
    show(val); row.classList.toggle('mod', !!S.mod[path]); markFld(row, path);
    par.append(row); return row;
  }
  function select(par, path, label, options, after, cls) {
    const id = 'c' + (fid++); label = trl(label); options = options.map(op => (Array.isArray(op[1]) ? [trl(op[0]), op[1].map(q => [q[0], trl(q[1])].concat(q.slice(2)))] : [op[0], trl(op[1])].concat(op.slice(2))));
    const s = h('select', { id }, options.map(op => Array.isArray(op[1]) ? h('optgroup', { label: op[0] }, op[1].map(q => h('option', { value: q[0], text: q[1] }))) : h('option', { value: op[0], text: op[1] })));
    s.value = getPath(S, path);
    s.addEventListener('change', () => onSet(path, isNaN(+s.value) || s.value === '' || typeof getPath(S, path) === 'string' ? s.value : +s.value, after));
    par.append(h('div', { class: 'row ' + (cls || '') }, h('label', { for: id, text: label }), s)); return s;
  }
  function seg(par, path, label, options, after) {
    label = trl(label); options = options.map(op => [op[0], trl(op[1])].concat(op.slice(2)));
    const cur = getPath(S, path), wrap = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label });
    options.forEach(op => {
      const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(op[0] === cur), text: op[1] });
      b.addEventListener('click', () => { $$('button', wrap).forEach(x => x.setAttribute('aria-checked', 'false')); b.setAttribute('aria-checked', 'true'); onSet(path, op[0], after); });
      wrap.append(b);
    });
    par.append(h('div', { class: 'row' }, label ? h('label', { text: label }) : null, wrap)); return wrap;
  }
  function toggle(par, path, label, after) {
    label = trl(label);
    const id = 'c' + (fid++), c = h('input', { type: 'checkbox', id, checked: !!getPath(S, path), role: 'switch' });
    c.addEventListener('change', () => onSet(path, c.checked, after));
    par.append(h('div', { class: 'row inline tog' }, h('label', { for: id, text: label }), c)); return c;
  }
  function color(par, path, label, after) {
    label = trl(label);
    const id = 'c' + (fid++), c = h('input', { type: 'color', id, value: getPath(S, path) });
    c.addEventListener('input', () => onSet(path, c.value, after));
    par.append(h('div', { class: 'row inline' }, h('label', { for: id, text: label }), c)); return c;
  }
  /* Knopf-Arten (D7): primary, secondary (Standard), icon; Groesse nur ueber den Modifier .sm; Zustand .rec.
     Alte Klassenstrings ('small', 'ghost', 'small primary', 'small ghost', 'ib' ...) werden hier abgebildet (lab.js, cutout.js). */
  const BTN_MAP = { primary: 'primary', secondary: '', icon: 'icon', ib: 'icon sm', small: 'sm', sm: 'sm', ghost: '', rec: 'rec' };
  const btn = (label, fn, kind, title) => {
    const c = ['btn'];
    String(kind || '').split(/\s+/).forEach(k => { if (!k) return; const m = k in BTN_MAP ? BTN_MAP[k] : k; if (m) c.push(m); });
    return h('button', { class: [...new Set(c.join(' ').split(' '))].sort((a, b) => (a === 'sm') - (b === 'sm')).join(' '), type: 'button', onclick: fn, title }, typeof label === 'string' ? h('span', { text: label }) : h('span', {}, label));
  };
  const cdCtx = () => ({ h, btn, changed: invalidate });   /* I7: Bausteine fuer customdot.js (Matrix- und Formen-Zeichenfenster) */
  const ibtn = (t, title, fn) => { const b = btn(t, fn, 'icon sm', title); b.setAttribute('aria-label', title); return b; };
  const grpState = new Map();   /* Stufe 14 R1 (B1-11): Auf-/Zuklapp-Wahl je Panel und Titel; die Panels werden bei Aenderungen neu gebaut, die Wahl des Nutzers bleibt */
  function group(par, title, open, note) {
    title = trl(title);
    const body = h('div', { class: 'grp-b' });
    const pn = par && par.closest ? par.closest('[data-panel]') : null, gkey = (pn ? pn.dataset.panel : '') + '|' + title;
    if (grpState.has(gkey)) open = grpState.get(gkey);
    const head = h('button', { type: 'button', class: 'grp-h', 'aria-expanded': String(open !== false) }, h('span', { text: title }), note ? h('em', { text: note }) : null);
    const g = h('div', { class: 'grp' + (open === false ? ' closed' : '') }, head, body);
    head.addEventListener('click', () => { const o = g.classList.toggle('closed'); head.setAttribute('aria-expanded', String(!o)); grpState.set(gkey, !o); });
    par.append(g); return body;
  }
  const hint = (par, t) => par.append(h('p', { class: 'hint', text: t }));
  /* Stufe 13 F1: Bildleiste, Zwei-Achsen-Feld und Tonwerte-Histogramm (ctlbind.js) setzen die alten Regler per input-Ereignis; eine Geste = ein Verlaufsschritt (histHold wie bei B1) */
  if (window.DotCtlBind) DotCtlBind.init({ S: () => S, h, slider, clone, setPath, getPath, ver: () => srcVersion, src: () => srcInfo, busy: () => busyExport || !!recorder,
    begin: () => { clearTimeout(histT); pushHist(); histHold = true; }, end: () => { histHold = false; clearTimeout(histT); pushHist(); },
    keys: () => JSON.stringify(S.keys || {}), restoreKeys: (j, paths) => { S.keys = JSON.parse(j); (paths || []).forEach(p => markKeyed(p)); ktlBuild(); invalidate(); },   /* verworfene Geste: neu angelegte Schluessel entfernen */
    thumb: (st, cv, o) => thumbOne({ kind: 'state', data: st }, cv, o), autoTone: () => (window.DotLab && DotLab.autoTone ? DotLab.autoTone() : null) });
  /* Stufe 13 F2: Griffe fuer den Haupttext direkt im Bild (ctltext.js, ctlhandles.js); gleiche Verlaufsregel wie ctlbind (eine Geste = ein Schritt) */
  if (window.DotCtlText) DotCtlText.init({ stage, S: () => S, cur: () => curR, view, ref: () => (refCache[0] ? refCache : refSize()), onSet: (p, v) => onSet(p, v), edit: () => !!S.edit,
    begin: () => { clearTimeout(histT); pushHist(); histHold = true; }, end: () => { histHold = false; clearTimeout(histT); pushHist(); },
    keys: () => JSON.stringify(S.keys || {}), restoreKeys: (j, paths) => { S.keys = JSON.parse(j); (paths || []).forEach(p => markKeyed(p)); ktlBuild(); invalidate(); },
    cardOpen: id => { const c = stackCards.find(x => x.id === id); return !!(c && !c.hidden && cardIsOpen(c)); }, refresh: ids => refreshPanels(ids) });
  const ctlStrip = row => { if (window.DotCtlBind) DotCtlBind.strip(row); return row; };   /* Hauptgroesse des Stils als Bildleiste (der alte Regler bleibt darunter das Modell) */

  /* ---------- modulation popover ---------- */
  const modPop = $('#modPop');
  let modPath = null;
  function openMod(path, label, anchor) {
    if (!S.mod[path]) { S.mod[path] = { amp: 0.3, rate: 0.25, shape: 'sin' }; markMod(path, true); invalidate(); }
    modPath = path;
    const m = S.mod[path];
    modPop.innerHTML = '';
    modPop.append(h('div', { class: 'mp-h' }, h('b', {}, ic(m.field ? 'half' : DotTime.isTime(m) ? 'clock' : 'wave'), ' ' + label), h('button', { type: 'button', class: 'x', 'aria-label': tr('Schließen'), text: '×', onclick: closeMod })));
    const info = rangeOf(path), fOk = DotFields.supported(path, S.fx), kind = m.field ? 'field' : DotTime.isTime(m) ? 'time' : 'lfo';   /* I3/I9: Reiter Bewegung | Feld | Tageszeit */
    const art = h('div', { class: 'seg fld-art', role: 'radiogroup', 'aria-label': tr('Art der Steuerung') });
    [[tr('Bewegung'), 'lfo'], [tr('Feld'), 'field'], [tr('Tageszeit'), 'time']].forEach(a => {
      const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(kind === a[1]), text: a[0] });
      if (a[1] === 'field' && !fOk) { b.disabled = true; b.title = tr('Für diesen Regler gibt es kein Feld. Möglich: Punktgröße (Rasterpunkte), Glühen, Welle, Chromatische Aberration, Filmkorn (jeweils Stärke).'); }
      b.onclick = () => { if (kind === a[1]) return; S.mod[path] = a[1] === 'field' ? DotFields.make(+getPath(S, path), info, 'edge') : a[1] === 'time' ? DotTime.make() : { amp: 0.3, rate: 0.25, shape: 'sin' }; markMod(path, true); invalidate(); openMod(path, label, anchor); };
      art.append(b);
    });
    modPop.append(art);
    if (m.field) {
      modPop.append(...DotFields.panel({ h, btn, fmt: v => (+v).toFixed(dec(info.step)) }, m, info, { changed: () => invalidate(), rebuild: () => openMod(path, label, anchor), hasMask: () => eng.hasMask('subject'), cut: () => openCutout('src'), zones: () => S.zones || [] }));
      modPop.append(h('div', { class: 'btns' }, btn(tr('Entfernen'), () => { delete S.mod[path]; markMod(path, false); closeMod(); invalidate(); refreshPanels(['motion']); }, 'small')));
      placeMod(anchor); refreshPanels(['motion']); return;
    }
    if (kind === 'time') {   /* I9: Tageszeit statt Bewegung (reactive.js) */
      modPop.append(...DotTime.panel({ h, btn }, m, { changed: () => invalidate(), rebuild: () => openMod(path, label, anchor) }));
      modPop.append(h('div', { class: 'btns' }, btn(tr('Entfernen'), () => { delete S.mod[path]; markMod(path, false); closeMod(); invalidate(); refreshPanels(['motion']); }, 'small')));
      placeMod(anchor); refreshPanels(['motion']); return;
    }
    const shapes = h('div', { class: 'seg' });
    [['sin', tr('Sinus')], ['tri', tr('Dreieck')], ['saw', tr('Säge')], ['sq', trx('Rechteck', 'Welle')], ['rnd', tr('Zufall')]].forEach(s => {
      const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(m.shape === s[0]), text: s[1] });
      b.onclick = () => { m.shape = s[0]; $$('button', modPop).forEach(x => { if (x.getAttribute('role') === 'radio') x.setAttribute('aria-checked', String(x === b)); }); invalidate(); };
      shapes.append(b);
    });
    modPop.append(shapes);
    const ash = h('div', { class: 'seg audio' });
    [['bass', tr('Bass')], ['mid', tr('Mitten')], ['high', tr('Höhen')], ['level', tr('Pegel')], ['beat', tr('Beat')]].forEach(s => {
      const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(m.shape === s[0]), text: s[1] });
      b.onclick = () => { m.shape = s[0]; $$('button', modPop).forEach(x => { if (x.getAttribute('role') === 'radio') x.setAttribute('aria-checked', String(x === b)); }); invalidate(); if (!AU.active) toast(tr('Tipp: Unter „Bewegung“ im Bereich „Audio“ eine Audiodatei oder das Mikrofon starten.')); };
      ash.append(b);
    });
    modPop.append(ash);
    const mk = (lab, key, min, max, step, fmt) => {
      const i = h('input', { type: 'range', min, max, step, value: m[key] }), o = h('output', { text: fmt(m[key]) });
      i.oninput = () => { m[key] = +i.value; o.textContent = fmt(+i.value); invalidate(); };
      modPop.append(h('div', { class: 'row' }, h('label', { text: lab }), o, h('div', { class: 'sl plain' }, i)));
    };
    mk(tr('Stärke'), 'amp', 0.02, 1, 0.01, v => Math.round(v * 100) + '%');
    mk(tr('Tempo'), 'rate', 0.02, 4, 0.01, v => v.toFixed(2) + ' Hz');
    modPop.append(h('div', { class: 'btns' }, btn(tr('Entfernen'), () => { delete S.mod[path]; markMod(path, false); closeMod(); invalidate(); refreshPanels(['motion']); }, 'small')));
    placeMod(anchor);
    refreshPanels(['motion']);
  }
  function placeMod(anchor) {
    modPop.hidden = false;
    const r = anchor.getBoundingClientRect();
    modPop.style.left = Math.max(8, Math.min(innerWidth - 270, r.right + 8)) + 'px'; modPop.style.top = Math.max(8, Math.min(innerHeight - Math.max(240, modPop.offsetHeight) - 8, r.top - 20)) + 'px';
  }
  function closeMod() { modPop.hidden = true; modPath = null; }
  function markMod(path, on) { $$('.row.sld').forEach(r => { if (r.dataset.path === path) { r.classList.toggle('mod', on); markFld(r, path); } }); }
  /* I3: Regler mit Feld statt LFO: Klasse "fld" und Knopf-Zeichen "◐" (statt "∿") */
  function markFld(row, path) {
    const f = !!(S.mod[path] && S.mod[path].field), b = row.querySelector('.modb');
    row.classList.toggle('fld', f); row.classList.toggle('tim', DotTime.isTime(S.mod[path]));   /* I9: Kennzeichnung Tageszeit (CSS reactive.css) */
    if (b) { DotIcons.set(b, f ? 'half' : 'wave'); b.title = f ? tr('Feld steuert den Regler') : tr('Animieren (LFO)'); b.setAttribute('aria-label', (f ? tr('{name} per Feld steuern', { name: row.querySelector('label').textContent }) : tr('{name} animieren', { name: row.querySelector('label').textContent }))); }
  }
  addEventListener('pointerdown', e => { if (!modPop.hidden && !modPop.contains(e.target) && !e.target.closest('.modb')) closeMod(); });
  function updateModIndicators() {
    if (!curR) return;
    for (const r of $$('.row.sld.mod:not(.fld)')) {
      const p = r.dataset.path, info = rangeOf(p); if (!info) continue;
      const v = getPath(curR, p); if (typeof v !== 'number') continue;
      r.querySelector('.sl').style.setProperty('--mv', (v - info.min) / (info.max - info.min));
    }
  }

  /* ---------- Karten (K2): Stapel der genutzten Bausteine statt acht Tabs ---------- */
  /* Welche Karten es gibt, bestimmt DotStack.layout(DotChain.fromStudio(S)) – Reihenfolge = Reihenfolge der Kette.
     Jede Karte haengt die vorhandenen BUILD.*-Teile in ihre Panels. UI-Zustand (auf/zu) liegt nicht in S, sondern in localStorage. */
  const HAS_BRIDGE = !!(window.chrome && window.chrome.webview);
  const panels = $('#panels');
  const BUILD = {};
  const stackBar = h('div', { class: 'stackbar' });
  const stackEl = h('div', { class: 'stack', role: 'list', 'aria-label': tr('Bearbeitungsschritte') });
  panels.append(stackBar, stackEl);
  const stackEls = {}, panelEls = {};
  const unbuilt = new Set();
  let viewMode = 'studio';
  let stackCards = [], stackKey = '', activeTab = 'style', stackFxCount = -1;
  const seen = new Set();            // Karten, die in dieser Sitzung schon gezeigt wurden: sie bleiben stehen (fliegen nicht raus, wenn ein Regler zurueckgesetzt wird)
  let openMap = {}, openStored = false;
  try { const raw = localStorage.getItem('dotlab.stack'); openStored = raw != null; openMap = DotStack.parseOpen(raw); } catch (e) { /* ignore */ }
  const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const fxOfCard = id => S.fx.find((e, i) => 'fx#' + (e.uid != null ? e.uid : 5000 + i) === id) || null;
  const fxIndexOf = id => S.fx.findIndex((e, i) => 'fx#' + (e.uid != null ? e.uid : 5000 + i) === id);
  function stackCtx() {
    const d0 = defaults();
    return {
      view: LAB && LAB.mode === 'easy' ? 'simple' : 'studio',
      obj: !!S.edit,
      used: { finish: !macroNeutral(S.macro), adj: !sameJson(S.adj, d0.adj) || !sameJson(S.cin, d0.cin), text: !!S.text.on, media: S.layers.length > 0,
        motion: Object.keys(S.mod).length > 0 || !!S.fluid.on || S.src.kind === 'video',
        /* Stufe 13 U9: Sonderkarten zeigen sich, sobald sie etwas tun (auch beim Laden eines alten Stands) */
        zones: (S.zones || []).length > 0, forces: !!(S.forces && (S.forces.on || (S.forces.items || []).length)), weather: !!(S.weather && S.weather.id && S.weather.id !== 'none'),
        imp: !!(S.imp && ((S.imp.rec || []).length || (S.imp.auto && S.imp.auto.on) || (S.imp.beat && S.imp.beat.on))), mix: !!(S.mix && (S.mix.amt > 0 || S.mix.era || (S.mix.n && S.mix.n.on))) },
      pinned: seen, bridge: HAS_BRIDGE && !window.DotLabNative, kit: !!(window.DotKitUI && window.DotKit && DotKit.apply), zones: !!window.DotZonesUI, make: S.src.kind === 'make' && !!window.DotMakeSrc,
      forces: !!window.DotForcesUI, weather: !!(window.DotWeatherUI && DotWeatherUI.card), imp: !!(window.DotImpulseUI && DotImpulseUI.card), mix: !!(window.DotMixUI && DotMixUI.card && window.DotMix),   /* Stufe 10 A: Karten Kraefte; Wetter/Impulse erscheinen, sobald B/C `card: true` setzen */
      fxLabel: id => { const f = D.fxDef(id); return f ? tr(f.label) : ''; }
    };
  }
  function emptyNow() { return !!(window.DotStage && DotStage.emptyActive && DotStage.emptyActive()); }
  function cardIsOpen(c) { if (c.kind === 'fx') { const e = fxOfCard(c.id); return !!(e && e.open); } return DotStack.isOpen(openMap, c.id, LAB && LAB.mode === 'easy' ? 'simple' : 'studio', emptyNow()); }   /* Stufe 14 R1 (B1-20): im Leerzustand steht nur die Quelle offen */
  document.addEventListener('dotlab:empty-changed', () => { stackCards.forEach(c => { const el = stackEls[c.id]; if (el && c.kind !== 'fx') paintOpen(el, cardIsOpen(c)); }); refreshPanels(['src']); });   /* Leerzustand beginnt oder endet: Karten neu nach dem gemerkten Zustand bzw. nur die Quelle offen */
  function paintOpen(el, v) {
    el.dataset.open = String(v);
    if (window.DotCtlText) setTimeout(() => DotCtlText.update(), 0);   /* Stufe 13 F2: Griffe nur bei offener Karte Text */
    el.querySelector('.sc-t').setAttribute('aria-expanded', String(v));
    el.querySelector('.sc-wrap').inert = !v;
  }
  function setCardOpen(c, v) {
    const el = stackEls[c.id]; if (!el) return;
    if (c.kind === 'fx') { const e = fxOfCard(c.id); if (e) e.open = v; }
    else { openMap = DotStack.setOpen(openMap, c.id, v); try { localStorage.setItem('dotlab.stack', DotStack.serializeOpen(openMap)); openStored = true; } catch (e) { /* ignore */ } }
    paintOpen(el, v);
    if (v && c.id === 'media') refreshPanels(['media']);   /* Auswahl kann sich bei zugeklappter Karte geaendert haben */
  }
  function rememberTab() { try { localStorage.setItem('dotlab.tab', activeTab); } catch (e) { /* ignore */ } }
  function fillCard(el, c) {
    el._card = c; el.hidden = !!c.hidden;
    el._parts.name.textContent = trc(c.label); el._parts.sub.textContent = tr(c.hint);
    el.querySelector('.sc-t').title = tr(c.tip || '');   /* Stufe 13 U16: die ausfuehrliche Erklaerung steht im Tooltip */
    paintOpen(el, cardIsOpen(c));
  }
  function mkCard(c) {
    const bid = 'sc-' + c.id.replace('#', '-');
    const name = h('span', { class: 'sc-name' }), sub = h('small', { class: 'sc-hint' });
    const tgl = h('button', { type: 'button', class: 'sc-t', 'aria-controls': bid, 'aria-expanded': 'false' }, name, sub, h('i', { class: 'sc-chev', 'aria-hidden': 'true' }));
    { const ico = window.DotDock && DotDock.cardIcon(c.id); if (ico) tgl.prepend(ico); }   /* Leisten B: Symbol der Karte im Dock-Kopf (nur sichtbar mit body.pm-dock) */
    const lead = h('span', { class: 'sc-lead' }), acts = h('span', { class: 'sc-acts' });
    const inner = h('div', { class: 'sc-in' });
    const wrap = h('div', { class: 'sc-wrap', id: bid, role: 'region', 'aria-label': tr(c.label) }, inner);
    const el = h('article', { class: 'scard', role: 'listitem', 'data-card': c.id, 'data-kind': c.kind }, h('div', { class: 'sc-h' }, lead, tgl, acts), wrap);
    el._parts = { name, sub, lead, acts };
    tgl.addEventListener('click', () => {
      const cc = el._card; setCardOpen(cc, !cardIsOpen(cc));
      document.body.dataset.zone = cc.zone; activeTab = cc.kind === 'fx' ? 'fx' : cc.id; rememberTab();
    });
    c.panels.forEach(pid => { const s = h('section', { class: 'panel', 'data-panel': pid }); panelEls[pid] = s; inner.append(s); });
    if (c.kind === 'fx') { /* Sortieren per Ziehen: nur der Griff startet das Ziehen, Regler in der Karte bleiben bedienbar */
      el.addEventListener('pointerdown', ev => { if (ev.target.closest && ev.target.closest('.grip')) el.draggable = true; });
      el.addEventListener('pointerup', () => { el.draggable = false; });
      el.addEventListener('dragstart', ev => { if (!el.draggable) { ev.preventDefault(); return; } ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('application/x-dotlab-fx', String(fxIndexOf(el._card.id))); el.classList.add('dragging'); });
      el.addEventListener('dragend', () => { el.draggable = false; el.classList.remove('dragging'); });
      el.addEventListener('dragover', ev => { ev.preventDefault(); el.classList.add('dragover'); });
      el.addEventListener('dragleave', () => el.classList.remove('dragover'));
      el.addEventListener('drop', ev => {
        ev.preventDefault(); ev.stopPropagation(); el.classList.remove('dragover');
        const raw = ev.dataTransfer.getData('application/x-dotlab-fx'); if (raw === '') return;
        const from = +raw, to = fxIndexOf(el._card.id);
        if (isNaN(from) || from === to || to < 0 || from < 0) { refreshPanels(['fx']); return; }
        S.fx.splice(to, 0, S.fx.splice(from, 1)[0]); invalidate(); refreshPanels(['fx']);
      });
    }
    fillCard(el, c);
    return el;
  }
  /* Struktur abgleichen: Karten dazu, weg, umsortiert. Gibt die IDs neuer Karten zurueck. */
  function syncStack() {
    const ctx = stackCtx(), cards = DotStack.layout(window.DotChain ? DotChain.fromStudio(S) : null, ctx);
    if (ctx.view === 'studio') cards.forEach(c => { if (c.kind !== 'fx' && !c.hidden) seen.add(c.id); });
    const fresh = new Set(), key = DotStack.keyOf(cards), changed = key !== stackKey;
    stackCards = cards;
    if (changed) {
      Object.keys(stackEls).forEach(id => { if (!cards.some(c => c.id === id)) { stackEls[id].remove(); delete stackEls[id]; (DotStack.panelsOf(id) || []).forEach(pid => { delete panelEls[pid]; }); } });
      cards.forEach((c, i) => {
        let el = stackEls[c.id];
        if (!el) { el = stackEls[c.id] = mkCard(c); fresh.add(c.id); unbuilt.add(c.id); } else fillCard(el, c);
        const ref = stackEl.children[i]; if (ref !== el) stackEl.insertBefore(el, ref || null);
      });
      stackKey = key;
    } else cards.forEach(c => fillCard(stackEls[c.id], c));
    if (!stackBar.firstChild) buildStackBar();   /* Menue wird beim Oeffnen frisch gebaut (openAddMenu): Umschalten Einfach/Studio baut nichts neu */
    return fresh;
  }
  function buildPanel(pid, p) {
    if (pid === 'kit') { BUILD.kit(p); return; }   /* Baukasten lebt in place (Fokus bleibt beim Wechseln), wird nicht geleert */
    p.textContent = '';
    if (DotStack.isFx(pid)) { const i = fxIndexOf(pid); if (i >= 0) buildFxCard(p, S.fx[i], i); if (window.DotHints) DotHints.trim(p); return; }
    if (pid === 'color') p.append(h('h3', { class: 'sc-subh', text: tr('Farbe') }));
    BUILD[pid](p);
    if (window.DotHints) DotHints.trim(p);   /* Stufe 13 U16: je Karte ein kurzer Hinweis, der Rest als Tooltip */
  }
  function refreshPanels(ids) {
    if (S.edit) selUid = S.edit.uid;   /* B2: im Objekt-Modus ist das Objekt gewaehlt (auch nach Rueckgaengig) */
    if (window.DotObjEdit) DotObjEdit.paint();
    if (window.DotStage) DotStage.refresh();
    if (window.DotCtlText) DotCtlText.update();   /* Stufe 13 F2 */
    const keep = panels.scrollTop;
    syncStack();
    const want = new Set(ids ? DotStack.expand(ids, stackCards) : []);
    stackCards.forEach(c => c.panels.forEach(pid => { if (!ids || want.has(pid) || unbuilt.has(c.id)) { const p = panelEls[pid]; if (p) buildPanel(pid, p); } }));
    unbuilt.clear();
    panels.scrollTop = keep;
    if (window.DotObjEasy) DotObjEasy.update();   /* B2: Einfach-Modus in drei Schritten nachfuehren */
    if (window.DotKitUI) DotKitUI.soon();   /* Baukasten-Anzeige nach jeder Aenderung nachziehen (zusammengefasst, kein Polling) */
    if (window.__ktl) window.__ktl();
  }
  /* Karte aufklappen und hinscrollen (Befehlspalette, Kuerzel, Quelle-Wechsel ...). Alte Tab-Namen funktionieren weiter ('color' = Stil, 'fx' = letzte Effekt-Karte). */
  function showTab(id, quiet) {
    syncStack();
    let cid = DotStack.cardOf(id, stackCards);
    if (id === 'fx' && !cid) { openAddMenu(); return; }
    if (!cid || !DotStack.DEFS[cid] && !DotStack.isFx(cid)) cid = 'style';
    if (LAB && LAB.mode === 'easy' && !DotStack.visible({ id: cid }, { view: 'simple' })) LAB.applyMode('studio');   /* Karte gehoert zu „Mehr“ */
    if (!DotStack.isFx(cid)) seen.add(cid);
    refreshPanels([]);   /* neue Karten bauen, Sichtbarkeit nachziehen */
    const c = stackCards.find(x => x.id === cid), el = stackEls[cid]; if (!c || !el) return;
    setCardOpen(c, true);
    document.dispatchEvent(new CustomEvent('pm:showtab', { detail: { id: cid } }));   /* Leisten C: die rechte Spalte zeigt zuerst die gewaehlte Karte (dock.js) */
    document.body.dataset.zone = c.zone; activeTab = id === 'color' ? 'style' : (c.kind === 'fx' ? 'fx' : c.id);
    rememberTab();
    if (!quiet) requestAnimationFrame(() => {
      const target = id === 'color' && panelEls.color ? panelEls.color : el;
      try { target.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' }); } catch (e) { /* ignore */ }
    });
  }

  /* ---------- „+ Baustein“: fehlende Bausteine und Effekte hinzufuegen ---------- */
  let addPop = null, addBtn = null;
  function closeAddMenu(focus) {
    if (!addPop || addPop.hidden) return;
    addPop.hidden = true; addBtn.setAttribute('aria-expanded', 'false'); if (window.DotAddPrev) DotAddPrev.hide();
    document.removeEventListener('pointerdown', onAddOutside, true); document.removeEventListener('keydown', onAddKey, true);
    if (focus) addBtn.focus();
  }
  function onAddOutside(ev) { if (!addPop.contains(ev.target) && !addBtn.contains(ev.target)) closeAddMenu(false); }
  function onAddKey(ev) { if (ev.key === 'Escape') { ev.stopPropagation(); closeAddMenu(true); } }
  function openAddMenu() {
    buildStackBar();
    addPop.hidden = false; addBtn.setAttribute('aria-expanded', 'true');
    document.addEventListener('pointerdown', onAddOutside, true); document.addEventListener('keydown', onAddKey, true);
    if (DotStack.fitMenu) DotStack.fitMenu(addPop);   /* Stufe 14 R1 (B1-26): Menue endet im sichtbaren Bereich, der Rest scrollt darin */
    const first = addPop.querySelector('button'); if (first) first.focus();
  }
  function addBlock(a) {
    closeAddMenu(false);
    if (a.action === 'text') { S.text.on = true; invalidate(); seen.add('text'); refreshPanels(['text']); showTab('text'); return; }
    seen.add(a.id); refreshPanels([a.id]); showTab(a.id);
  }
  function addEffect(id) {
    closeAddMenu(false);
    const e = { uid: uid++, id, on: true, p: window.DotFxStart ? DotFxStart.params(id) : D.fxDefaults(id), open: true };   /* Stufe 12 F, W1: sichtbare Startwerte nur beim Hinzufuegen */
    S.fx.push(e); invalidate(); refreshPanels(['fx']); showTab('fx');
  }
  function buildStackBar() {
    const wasOpen = addPop && !addPop.hidden;
    if (!addBtn) {
      addBtn = btn(tr('+ Baustein'), () => { if (addPop.hidden) openAddMenu(); else closeAddMenu(true); }, 'primary sm', tr('Baustein oder Effekt hinzufügen'));
      addBtn.setAttribute('aria-haspopup', 'true'); addBtn.setAttribute('aria-expanded', 'false'); addBtn.setAttribute('aria-controls', 'addPop');
      addPop = h('div', { class: 'addpop', id: 'addPop', role: 'group', 'aria-label': tr('Baustein hinzufügen'), hidden: true });
      const more = btn(tr('Mehr'), () => { if (LAB) LAB.setMode('studio'); }, 'sm', tr('Alle Bausteine zeigen (Studio)')); more.classList.add('sb-more');
      stackBar.append(h('span', { class: 'sb-t', text: tr('Kette') }), addBtn, more, addPop);
      /* Stufe 13 U23: Vorschau am eigenen Bild beim Ueberfahren der Effekte (addprev.js) */
      if (window.DotAddPrev) DotAddPrev.init({ S: () => S, ver: () => srcVersion, host: () => addPop, busy: () => busyExport || recorder, done: () => { freeExportTargets(); dirty = true; },
        params: id => (window.DotFxStart ? DotFxStart.params(id) : D.fxDefaults(id)), thumb: (st, cv, o) => thumbOne({ kind: 'state', data: st }, cv, o) });
    }
    addPop.textContent = '';
    const adds = DotStack.addables(stackCards, stackCtx());
    addPop.append(h('p', { class: 'ap-h', text: tr('Bausteine') }));
    if (adds.length) {
      const l = h('div', { class: 'ap-list' });
      adds.forEach(a => l.append(h('button', { type: 'button', class: 'ap-item', title: a.tip ? tr(a.tip) : null, onclick: () => addBlock(a) }, h('b', { text: tr(a.label) }), h('small', { text: tr(a.hint) }))));
      addPop.append(l);
    } else addPop.append(h('p', { class: 'ap-none', text: tr('Alle Bausteine sind schon da') }));
    addPop.append(h('p', { class: 'ap-h', text: tr('Effekte') }));
    const cats = window.DotFxGroups ? DotFxGroups.pickerEntries(D.FX) : (() => { const o = {}; D.FX.forEach(f => { (o[f.cat] = o[f.cat] || []).push(f); }); return o; })();
    const add = h('div', { class: 'fxadd' });
    for (const c in cats) {
      add.append(h('small', { text: tr(c) }));
      const row = h('div', { class: 'chips' });
      cats[c].forEach(f => { const chip = h('button', { type: 'button', class: 'chip', text: trc(f.label), onclick: () => addEffect(f.id) }); if (window.DotAddPrev) DotAddPrev.bind(chip, f.id, tr(f.label)); row.append(chip); });
      add.append(row);
    }
    addPop.append(add);
    if (S.fx.length) addPop.append(h('div', { class: 'btns' }, btn(tr('Alle Effekte entfernen'), () => { closeAddMenu(false); S.fx = []; Object.keys(S.mod).forEach(k => { if (k.startsWith('fx#')) delete S.mod[k]; }); invalidate(); refreshPanels(['fx']); }, 'sm')));
    addPop.hidden = !wasOpen;
  }
  function stackReset() { seen.clear(); }
  function stackStart() {
    let tabStart = 'style'; try { tabStart = localStorage.getItem('dotlab.tab') || 'style'; } catch (e) { /* ignore */ }
    const m = DotStack.mapOldTab(tabStart, stackCards);
    if (m.pin) { seen.add(m.id); refreshPanels([]); }
    const c = stackCards.find(x => x.id === m.id);
    if (c && !openStored && c.id !== 'style') setCardOpen(c, true);   /* alter Stand ohne Kartenspeicher: die Karte zum zuletzt offenen Tab aufklappen */
    document.body.dataset.zone = (c || stackCards[0] || { zone: 'riso' }).zone; activeTab = m.id;
  }

  /* ---------- 01 source ---------- */
  BUILD.src = p => {
    const k = S.src.kind;
    const tiles = h('div', { class: 'tiles' });
    const isScr = !!window.DotScreen && DotScreen.isScreen(srcInfo) && k === 'cam';
    const tile = (id, label, sub, fn, on) => tiles.append(h('button', { type: 'button', class: 'tile t-' + id + ((on != null ? on : k === id) ? ' on' : ''), onclick: fn }, h('b', { text: label }), h('small', { text: sub })));
    tile('image', tr('Datei'), tr('Bild, Video, HDR, RAW …'), () => $('#file').click());
    tile('cam', tr('Kamera'), tr('Live-Bild'), () => startCam(), k === 'cam' && !isScr);
    if (window.DotScreen && DotScreen.available(navigator)) tile('screen', tr('Bildschirm'), tr('Fenster live'), () => startCam(true), isScr);   /* Stufe 12 G, M15 */
    tile('gen', tr('Generator'), tr('Bewegte Farbfelder'), useGenerator);
    tile('demo', tr('Demo'), tr('Beispielbild'), () => { const c = demoCanvas(); startOriginal(); useStill(c, c.width, c.height, 'demo'); });
    p.append(tiles);
    if (emptyNow()) return;   /* Stufe 14 D2A (B2-01): im Leerzustand nur die Quellen, keine Demo-Angabe und keine Freistell-Knoepfe ohne Bild */
    const info = S.src.kind === 'gen' ? tr('Generator · {name}', { name: tr((D.GEN_TYPES.find(g => g[0] === S.gen.type) || ['', ''])[1]) }) : (srcInfo.name + ' · ' + srcInfo.w + '×' + srcInfo.h + (S.src.kind === 'video' ? tr(' · Video') : S.src.kind === 'cam' ? tr(' · Live') : ''));
    p.append(h('p', { class: 'srcinfo', text: info }));
    if (isScr) hint(p, DotScreen.HINT);
    if (k === 'image' || k === 'video') p.append(h('div', { class: 'btns' }, btn(tr('Motiv freistellen'), () => openCutout('src'), 'small primary', tr('Motiv ausschneiden: Zauberstab, Lasso, Pinsel')), window.DotZonePaint ? btn(tr('Motiv und Hintergrund trennen'), () => DotZonePaint.split(), 'small', tr('Zwei Objekte daraus machen, jedes mit eigenem Stil')) : null));
    if (k === 'gen') {
      let g = group(p, tr('Generator'));
      select(g, 'gen.type', tr('Feld'), trOpts(D.GEN_TYPES), () => refreshPanels(['src']));
      const gr = h('div', { class: 'grads' });
      D.GRADIENTS.forEach(G => {
        const b = h('button', { type: 'button', class: 'grad' + (S.gen.grad === G[0] ? ' on' : ''), title: G[1], style: 'background:linear-gradient(90deg,' + G[2].join(',') + ')' }, h('span', { text: G[1] }));
        b.onclick = () => { S.gen.grad = G[0]; S.gen.colors = G[2].slice(); invalidate(); refreshPanels(['src']); };
        gr.append(b);
      });
      const pb = h('button', { type: 'button', class: 'grad' + (S.gen.grad === 'palette' ? ' on' : ''), style: 'background:linear-gradient(90deg,' + S.col.colors.join(',') + ')' }, h('span', { text: tr('Palette') }));
      pb.onclick = () => { S.gen.grad = 'palette'; S.gen.colors = S.col.colors.slice(0, 8); invalidate(); refreshPanels(['src']); };
      gr.append(pb);
      g.append(gr);
      slider(g, 'gen.speed', tr('Tempo'), 0, 3, 0.01);
      slider(g, 'gen.zoom', tr('Zoom'), 0.2, 5, 0.01);
      slider(g, 'gen.warp', tr('Verzerrung'), 0, 3, 0.01);
      slider(g, 'gen.detail', tr('Detail'), 1, 7, 1);
      slider(g, 'gen.contrast', tr('Kontrast'), 0.3, 3, 0.01);
      slider(g, 'gen.grain', tr('Korn'), 0, 0.2, 0.001);
      slider(g, 'gen.seed', tr('Startwert'), 0, 100, 0.01);
      g.append(h('div', { class: 'btns' }, btn(tr('Zufälliges Feld'), randomGen, 'small')));
      g = group(p, tr('Raum & Linse'), S.gen.lens !== 'none' || S.gen.sym > 0);
      select(g, 'gen.lens', tr('Linse'), trOpts(D.LENSES));
      slider(g, 'gen.lensAmt', tr('Linsen-Stärke'), 0, 1, 0.01, { def: 1 });
      slider(g, 'gen.sym', tr('Symmetrie (Segmente)'), 0, 16, 1, { def: 0, fmt: v => (v < 2 ? tr('aus') : v) });
      g = group(p, tr('Zweite Ebene'), S.gen.mix2 > 0);
      select(g, 'gen.type2', tr('Feld'), trOpts(D.GEN_TYPES));
      select(g, 'gen.blend2', tr('Mischmodus'), [['normal', tr('Normal')], ['multiply', tr('Multiplizieren')], ['screen', tr('Negativ multipl.')], ['add', tr('Addieren')], ['difference', tr('Differenz')], ['overlay', tr('Überlagern')]]);
      slider(g, 'gen.mix2', tr('Mischung'), 0, 1, 0.01, { def: 0 });
      slider(g, 'gen.zoom2', tr('Maßstab'), 0.2, 4, 0.01, { def: 1 });
      g = group(p, tr('Oberfläche & Material'), S.gen.finish !== 'none' || S.gen.surf !== 'none');
      select(g, 'gen.finish', tr('Material'), trOpts(D.FINISHES));
      slider(g, 'gen.finAmt', tr('Material-Stärke'), 0, 1, 0.01, { def: 1 });
      slider(g, 'gen.relief', tr('Relief'), 0, 4, 0.01, { def: 1 });
      select(g, 'gen.surf', tr('Untergrund'), trOpts(D.SURFACES));
      slider(g, 'gen.surfAmt', tr('Untergrund-Stärke'), 0, 1, 0.01, { def: 0.5 });
      slider(g, 'gen.surfSize', tr('Texturgröße'), 0.2, 4, 0.01, { def: 1 });
      g = group(p, tr('Bild einmischen'), !!(srcInfo.el));
      if (!srcInfo.el) hint(g, tr('Lade zuerst ein Bild (Datei), dann zurück zum Generator.'));
      slider(g, 'gen.imgMix', tr('Mischung'), 0, 1, 0.01);
      seg(g, 'gen.imgMode', tr('Modus'), [[0, tr('Normal')], [1, tr('Multipl.')], [2, tr('Überlag.')], [3, tr('Verlauf')]]);
      slider(g, 'gen.liquify', tr('Verflüssigen'), 0, 2, 0.01);
    }
    if (k === 'video' && mainClip) {
      const g = group(p, mainClip.kind === 'frames' ? tr('Animation & Schleife') : tr('Video & Schleife'));
      buildClipUI(g, 'vloop', mainClip, () => refreshPanels(['src']), togglePlay, () => S.anim.play);
    }
    if (k !== 'gen' && srcInfo.info) p.querySelector('.srcinfo').textContent = srcInfo.info;
    let g = group(p, tr('Format & Ausschnitt'));
    const asp = h('div', { class: 'chips' });
    D.ASPECTS.forEach(a => {
      const b = h('button', { type: 'button', class: 'chip' + (S.frame.aspect === a[0] ? ' on' : ''), text: a[1] });
      b.onclick = () => { S.frame.aspect = a[0]; if (S.frame.autoCenter) autoCenter(true); invalidate(); fitSoon(); refreshPanels(['src']); };
      asp.append(b);
    });
    g.append(asp);
    select(g, 'frame.res', tr('Auflösung (lange Seite)'), [[720, '720 px'], [1080, '1080 px'], [1280, '1280 px'], [1600, '1600 px'], [2048, '2048 px'], [2560, '2560 px']], () => { fitSoon(); });
    seg(g, 'frame.fit', tr('Einpassen'), [['cover', tr('Füllen')], ['contain', tr('Ganz zeigen')]], () => { if (S.frame.autoCenter) autoCenter(true); refreshPanels(['src']); });
    slider(g, 'frame.zoom', tr('Zoom'), 0.5, 4, 0.01, { def: 1 });
    slider(g, 'frame.ox', tr('Ausschnitt X'), -1, 1, 0.01, { def: 0 });
    slider(g, 'frame.oy', tr('Ausschnitt Y'), -1, 1, 0.01, { def: 0 });
    slider(g, 'frame.rot', tr('Drehung'), -180, 180, 1, { unit: '°', def: 0, on: () => fitSoon() });
    g.append(h('div', { class: 'btns' },
      btn(tr('Motiv zentrieren'), () => autoCenter(false), 'small'),
      btn(tr('90° drehen'), () => { S.frame.rot = ((S.frame.rot + 90 + 180) % 360) - 180; invalidate(); fitSoon(); refreshPanels(['src']); }, 'small'),
      btn(tr('Spiegeln'), () => { S.frame.flipX = !S.frame.flipX; invalidate(); }, 'small'),
      btn(tr('Zurücksetzen'), () => { Object.assign(S.frame, { zoom: 1, ox: 0, oy: 0, rot: 0, flipX: false, flipY: false }); invalidate(); fitSoon(); refreshPanels(['src']); }, 'small')));
    toggle(g, 'frame.autoCenter', tr('Automatisch zentrieren'), v => { if (v) { autoCenter(true); refreshPanels(['src']); } });
    color(g, 'frame.bg', tr('Rand-Farbe'));
    if (k === 'image' || k === 'video') buildDepthGroup(p);
  };
  /* I2: Karte "Tiefe (Parallaxe)" im Quell-Bereich (Logik in depth.js) */
  function buildDepthGroup(p) {
    const D2 = DotDepth, has = eng.hasMask('subject'), g = group(p, tr('Tiefe (Parallaxe)'), !!S.depth.on, S.depth.on ? 'an' : '');
    hint(g, D2.TXT.intro);
    toggle(g, 'depth.on', tr('Tiefe nutzen'), () => refreshPanels(['src']));
    if (!has) {
      hint(g, D2.TXT.nomask);
      g.append(h('div', { class: 'btns' }, btn(tr('Motiv freistellen'), () => openCutout('src'), 'small primary', tr('Maske aus dem Freistellen holen (Zauberstab, Lasso, Pinsel)'))));
    }
    slider(g, 'depth.amt', tr('Tiefenwirkung'), 0, 1, 0.01, { def: 0.5, pct: true, fmt: v => Math.round(v * 100) + ' %' });
    seg(g, 'depth.layers', tr('Ebenen'), [[2, '2'], [3, '3']]);
    hint(g, D2.TXT.layers[S.depth.layers === 3 ? 3 : 2]);
    toggle(g, 'depth.mouse', tr('Maus über der Vorschau'));
    toggle(g, 'depth.auto', tr('Sanfte Eigenbewegung'));
    if (reduceMotion()) hint(g, D2.TXT.reduced);
    const sg = h('div', { class: 'depthstyle' });
    sg.append(h('p', { class: 'hint', text: tr('Stil wirkt auf:') }), DotMasks.control({ h, btn }, S.style, { has: () => eng.hasMask('subject'), changed: () => invalidate(), rebuild: () => refreshPanels(['src', 'style']), cut: () => openCutout('src') }));
    g.append(sg);
    hint(g, D2.TXT.style);
  }

  /* ---------- 02 image ---------- */
  BUILD.img = p => {
    let g = group(p, tr('Licht'));
    slider(g, 'adj.exposure', tr('Belichtung'), -3, 3, 0.01, { def: 0, unit: ' EV' });
    if (window.DotCtlBind && window.DotCtlXY && window.DotCtlHist) {   /* Stufe 13 F1: Kontrast x Helligkeit als Feld, Tonwerte am Histogramm; die Einzelregler stehen hinter "Einzelregler" */
      DotCtlBind.xy(g, { key: 'licht-xy', x: { path: 'adj.contrast', label: tr('Kontrast'), min: -100, max: 100, step: 1, def: 0 }, y: { path: 'adj.bright', label: tr('Helligkeit'), min: -100, max: 100, step: 1, def: 0 } });
      DotCtlBind.levels(g, { key: 'licht-ton', label: tr('Tonwerte'), black: { path: 'adj.black', label: tr('Schwarzpunkt'), min: 0, max: 200, step: 1, def: 0 }, gamma: { path: 'adj.gamma', label: 'Gamma', min: 0.3, max: 3, step: 0.01, def: 1 }, white: { path: 'adj.white', label: tr('Weißpunkt'), min: 55, max: 255, step: 1, def: 255 } });
    } else {
    slider(g, 'adj.bright', tr('Helligkeit'), -100, 100, 1, { def: 0 });
    slider(g, 'adj.contrast', tr('Kontrast'), -100, 100, 1, { def: 0 });
    slider(g, 'adj.gamma', 'Gamma', 0.3, 3, 0.01, { def: 1 });
    slider(g, 'adj.black', tr('Schwarzpunkt'), 0, 200, 1, { def: 0 });
    slider(g, 'adj.white', tr('Weißpunkt'), 55, 255, 1, { def: 255 });
    if (window.DotTone) { g.append(h('div', { class: 'btns' }, btn(tr('Auto-Tonwert'), () => DotLab.autoTone(), 'small', tr('Schwarzpunkt, Weißpunkt und Gamma aus dem Bild setzen (Rückgängig möglich)')))); }   /* Stufe 12 G, W3 */
    }
    g = group(p, tr('Farbe'));
    if (window.DotCtlBind && window.DotCtlXY) DotCtlBind.xy(g, { key: 'farbe-xy', x: { path: 'adj.sat', label: tr('Sättigung'), min: 0, max: 2.5, step: 0.01, def: 1 }, y: { path: 'adj.vib', label: tr('Dynamik'), min: -1, max: 1, step: 0.01, def: 0 } });
    else {
    slider(g, 'adj.sat', tr('Sättigung'), 0, 2.5, 0.01, { def: 1 });
    slider(g, 'adj.vib', tr('Dynamik'), -1, 1, 0.01, { def: 0 });
    }
    slider(g, 'adj.hue', tr('Farbton'), -180, 180, 1, { def: 0, unit: '°' });
    slider(g, 'adj.temp', tr('Temperatur'), -100, 100, 1, { def: 0 });
    slider(g, 'adj.tint', tr('Tönung'), -100, 100, 1, { def: 0 });
    toggle(g, 'adj.invert', tr('Invertieren'));
    g = group(p, tr('Details'));
    slider(g, 'adj.blur', tr('Weichzeichnen'), 0, 20, 0.1, { def: 0 });
    slider(g, 'adj.sharp', tr('Schärfen'), 0, 3, 0.01, { def: 0 });
    slider(g, 'adj.cas', tr('CAS (adaptiv)'), 0, 1, 0.01, { def: 0 });
    g = group(p, tr('Malfilter (Kuwahara)'), S.adj.kuwa !== 'off');
    seg(g, 'adj.kuwa', tr('Modus'), [['off', tr('Aus')], ['gen', tr('Generalisiert')], ['aniso', tr('Anisotrop')]], () => refreshPanels(['img']));
    if (S.adj.kuwa !== 'off') {
      slider(g, 'adj.kuwaR', tr('Radius'), 1, S.adj.kuwa === 'aniso' ? 12 : 24, 0.5);
      slider(g, 'adj.kuwaHard', tr('Härte'), 1, 100, 0.5);
      slider(g, 'adj.kuwaQ', tr('Schärfe (q)'), 1, 18, 0.5);
      slider(g, 'adj.kuwaZeta', 'Zeta', 0.1, 3, 0.01);
      if (S.adj.kuwa === 'aniso') slider(g, 'adj.kuwaAlpha', tr('Anisotropie α'), 0.1, 4, 0.01);
      hint(g, tr('Anisotrop folgt den Bildkanten wie Pinselstriche. Große Radien sind rechenintensiv.'));
    }
    /* Stufe 14 D2A (B2-14): Fachbegriff zuletzt, vor dem Zuruecksetzen; bei HDR-Material steht er offen */
    g = group(p, tr('Farbraum & HDR (Eingang)'), S.cin.transfer !== 'srgb' || !!S.cin.lut, S.cin.transfer !== 'srgb' ? tr('aktiv') : null);
    select(g, 'cin.transfer', tr('Kennlinie'), TRANSFERS, () => refreshPanels(['img']));
    if (S.cin.transfer !== 'srgb') {
      select(g, 'cin.gamut', tr('Farbraum'), GAMUTS);
      select(g, 'cin.tone', tr('Tonemapping'), TONES);
      slider(g, 'cin.ev', tr('HDR-Belichtung'), -8, 8, 0.01, { def: 0, unit: ' EV' });
    }
    hint(g, tr('Für HDR-Fotos (EXR, HDR), HDR10/HLG-Videos und Log-Material von Sony, Panasonic, ARRI und Canon. Wird beim Laden von HDR automatisch gesetzt.'));
    const lutRow = h('div', { class: 'btns' }, btn(S.cin.lut ? 'LUT: ' + S.cin.lut : tr('LUT laden (.cube) …'), () => $('#lutFile').click(), 'small'),
      S.cin.lut ? btn(tr('Entfernen'), () => { S.cin.lut = null; eng.setLut(null); invalidate(); refreshPanels(['img']); }, 'small ghost') : null);
    g.append(lutRow);
    if (S.cin.lut) slider(g, 'cin.lutAmt', tr('LUT-Stärke'), 0, 1, 0.01, { def: 1 });
    p.append(h('div', { class: 'btns' }, btn(tr('Bild-Einstellungen zurücksetzen'), () => { if (window.DotReset) DotReset.adj(window.DotLab); else { S.adj = defaults().adj; invalidate(); refreshPanels(['img']); } }, 'small ghost', tr('Licht, Farbe, Details und Malfilter auf Standard (Rückgängig möglich)'))));
  };

  /* ---------- 03 style ---------- */
  const STYLE_MODES = [['raster', tr('Raster'), tr('Bayer, Rauschen, Muster')], ['ed', tr('Diffusion'), tr('Floyd-Steinberg & Co')], ['halftone', 'Halftone', tr('Punkte, CMYK, Formen')],
    ['ascii', 'ASCII', tr('Zeichen & Glyphen')], ['contour', trc('Linien'), tr('Höhenlinien, Stich')], ['mosaic', tr('Mosaik'), tr('Quadrat, Hex, LED')], ['shapes', tr('Formwandler'), tr('Eigene Formen je Helligkeit')], ['sep', tr('Separation'), tr('Siebdruck, 1–5 Platten')], ['none', tr('Ohne'), tr('Nur Bild + Effekte')]];
  /* Stilart waehlen (Kachel im Stil-Panel und Liste in der linken Spalte, dock.js) */
  function pickStyleMode(mode) {
    S.style.mode = mode; if (S.keys && S.keys['style.mode'] && S.keys['style.mode'].length) setKey('style.mode', mode);
    let ids = ['style', 'export', 'easy'];
    if (window.DotOriginal && DotOriginal.leaveOriginal(S, mode)) ids.push('color');   /* Leisten A: aus dem Original-Zustand wieder eine Palette, sonst aendert Raster nichts */
    if (mode === 'sep' && window.DotSep && DotSep.needsPalette(S.col)) { const pl = D.PALETTES.find(x => x[0] === 'risosep'); if (pl) { S.col.key = pl[0]; S.col.colors = pl[3].slice(); S.col.mode = pl[2]; ids.push('color'); } }   // I1: Riso-Farben beim ersten Wählen
    invalidate(); refreshPanels(ids); updateHud();
  }
  BUILD.style = p => {
    const m = S.style.mode, grid = h('div', { class: 'modes' }), thumbs = [];
    STYLE_MODES.forEach(sm => {
      /* Stufe 13 U10: die Kachel zeigt das eigene Bild in diesem Stil (stylethumb.js), keinen Symbolkasten; die Kurzbeschreibung steht im Tooltip */
      const cv = h('canvas', { class: 'mode-cv', 'aria-hidden': 'true' }); thumbs.push({ mode: sm[0], cv });
      const b = h('button', { type: 'button', class: 'mode' + (m === sm[0] ? ' on' : ''), 'data-m': sm[0], title: sm[1] + ': ' + sm[2], 'aria-pressed': String(m === sm[0]) }, cv, h('b', { text: sm[1] }));
      b.onclick = () => pickStyleMode(sm[0]);
      grid.append(b);
    });
    p.append(grid);
    if (window.DotStyleThumb && !(window.DotDock && DotDock.mounted())) DotStyleThumb.fill(grid, { tiles: thumbs, S: () => S, ver: () => srcVersion, thumb: (st, cv, o) => thumbOne({ kind: 'state', data: st }, cv, o), busy: () => busyExport || recorder, done: () => { freeExportTargets(); dirty = true; },
      prep: (st, mode) => { if (mode === 'sep' && window.DotSep && DotSep.needsPalette(st.col)) { const pl = D.PALETTES.find(x => x[0] === 'risosep'); if (pl) { st.col.key = pl[0]; st.col.colors = pl[3].slice(); st.col.mode = pl[2]; } } } });
    { const sk = h('div', { class: 'row stylekey' + (S.keys && S.keys['style.mode'] && S.keys['style.mode'].length ? ' keyed' : ''), 'data-path': 'style.mode' }, h('span', { text: tr('Stilwechsel animieren') }), h('button', { type: 'button', class: 'keyb keyb-txt', title: tr('Stil an dieser Zeit als Keyframe setzen oder entfernen: der Wechsel wird überblendet'), 'aria-label': tr('Stil Keyframe') }, ic('key'), h('span', { text: tr('Keyframe') }))); sk.querySelector('button').onclick = ev => { ev.stopPropagation(); toggleKey('style.mode'); }; p.append(sk); }
    if (window.DotMasks) p.append(maskControl(S.style, 'style'));
    const s = S.style;
    if (m === 'raster' || m === 'ed' || m === 'none') { const g = group(p, tr('Pixel')); ctlStrip(slider(g, 'style.px', tr('Pixelgröße'), 1, 24, 1, { def: 2, unit: ' px' })); }
    if (m === 'raster') {
      const g = group(p, tr('Raster-Dithering'));
      select(g, 'style.algo', tr('Algorithmus'), trOpts(D.ALGOS), () => refreshPanels(['style']));
      if (s.algo === 'custom' && window.DotCustom) DotCustom.matrixCard(g, s, cdCtx());   /* I7: eigene Matrix zeichnen */
      slider(g, 'style.spread', tr('Spreizung'), 0, 2, 0.01, { def: 1 });
      slider(g, 'style.bias', tr('Schwelle'), -1, 1, 0.01, { def: 0 });
      slider(g, 'style.scale', tr('Matrix-Skalierung'), 1, 8, 1, { def: 1 });
      slider(g, 'style.period', tr('Musterabstand'), 2, 40, 0.5, { def: 6 });
      slider(g, 'style.angle', tr('Musterwinkel'), 0, 180, 1, { unit: '°', def: 0 });
      slider(g, 'style.seed', tr('Startwert'), 0, 100, 1, { def: 1 });
      toggle(g, 'style.temporal', tr('Zeitliches Dithering (flimmert in Animationen)'));
    }
    if (m === 'ed') {
      const g = group(p, tr('Fehlerdiffusion'));
      select(g, 'style.ed.kernel', tr('Kernel'), trOpts(D.KERNELS));
      slider(g, 'style.ed.strength', tr('Diffusionsstärke'), 0, 1, 0.01, { def: 1 });
      slider(g, 'style.ed.jitter', tr('Zittern (animiert)'), 0, 1, 0.01, { def: 0 });
      toggle(g, 'style.ed.serp', tr('Serpentinen-Scan'));
      hint(g, tr('Läuft im Hintergrundprozess. Bei großen Pixeln am schnellsten.'));
    }
    if (m === 'halftone') {
      const t = s.ht; let g = group(p, tr('Rasterpunkte'));
      seg(g, 'style.ht.mode', tr('Farbmodus'), [['mono', 'Mono'], ['color', tr('Farbpunkte')], ['cmyk', 'CMYK'], ['rgb', 'RGB']], () => refreshPanels(['style']));
      const shapes = h('div', { class: 'shapes' });
      [['circle', 's-circle'], ['square', 's-square'], ['diamond', 's-diamond'], ['line', 's-bar'], ['ellipse', 's-ellipse'], ['cross', 's-cross'], ['triangle', 's-triangle'], ['wave', 's-wave'], ['ring', 's-ring']].concat(window.DotCustom ? [['custom', 's-custom', tr('Eigene Form')]] : []).forEach(sh => {
        const b = h('button', { type: 'button', class: 'shape' + (t.shape === sh[0] ? ' on' : ''), title: sh[2] || sh[0], 'aria-label': sh[2] || sh[0] }, ic(sh[1]));
        if (sh[2]) b.setAttribute('aria-label', sh[2]);
        b.onclick = () => { const was = t.shape; t.shape = sh[0]; if (sh[0] === 'custom' && !t.custom) t.custom = DotCustom.shapeFromBytes(DotCustom.presetShape('circle')); invalidate(); $$('.shape', shapes).forEach(x => x.classList.toggle('on', x === b)); if ((was === 'custom') !== (sh[0] === 'custom')) refreshPanels(['style']); };
        shapes.append(b);
      });
      g.append(h('div', { class: 'row' }, h('label', { text: tr('Punktform') }), shapes));
      if (t.shape === 'custom' && window.DotCustom) DotCustom.shapeCard(g, t, cdCtx());   /* I7: eigene Punktform zeichnen */
      ctlStrip(slider(g, 'style.ht.cell', tr('Zellgröße'), 2, 60, 0.5, { def: 8, unit: ' px' }));
      slider(g, 'style.ht.dot', tr('Punktgröße'), 0.2, 2, 0.01, { def: 1 });
      if (t.mode === 'mono' || t.mode === 'color') slider(g, 'style.ht.angle', tr('Winkel'), 0, 180, 1, { unit: '°', def: 45 });
      else { ['angC', 'angM', 'angY', 'angK'].forEach((k, i) => { if (t.mode === 'rgb' && i === 3) return; slider(g, 'style.ht.' + k, tr('Winkel {c}', { c: (t.mode === 'rgb' ? 'RGB'[i] : 'CMYK'[i]) }), 0, 180, 1, { unit: '°' }); }); }
      g = group(p, tr('Druck'));
      slider(g, 'style.ht.rough', tr('Rauheit'), 0, 1, 0.01, { def: 0 });
      slider(g, 'style.ht.soft', tr('Weichheit'), 0, 1, 0.01, { def: 0 });
      if (t.mode === 'cmyk' || t.mode === 'rgb') slider(g, 'style.ht.mis', tr('Passer-Versatz'), 0, 6, 0.05, { def: 0, unit: ' px' });
      if (t.mode === 'cmyk') slider(g, 'style.ht.gcr', tr('Schwarzaufbau (GCR)'), 0, 1, 0.01, { def: 1 });
      if (t.mode === 'mono') { toggle(g, 'style.ht.invert', tr('Hell auf dunkel')); color(g, 'style.ht.ink', tr('Tinte')); }
      if (t.mode !== 'rgb') color(g, 'style.ht.paper', tr('Papier'));
      if (t.mode === 'cmyk') { color(g, 'style.ht.inkC', tr('Cyan')); color(g, 'style.ht.inkM', tr('Magenta')); color(g, 'style.ht.inkY', tr('Gelb')); color(g, 'style.ht.inkK', tr('Schwarz')); }
    }
    if (m === 'sep') {
      let g = group(p, tr('Platten'));
      const np = window.DotSep ? DotSep.plateCount(S.col.colors.length, s.sep.plates) : s.sep.plates;
      slider(g, 'style.sep.plates', tr('Platten'), 1, 5, 1, { def: 4 });
      hint(g, tr('Jede Platte druckt eine Palettenfarbe, in Palettenreihenfolge. Aktuell {np} von {n} Farben. Mehr Farben stehen in der Karte „Farbe“.', { np, n: S.col.colors.length }));
      ctlStrip(slider(g, 'style.sep.cell', tr('Punktabstand'), 3, 40, 0.5, { def: 9, unit: ' px' }));
      color(g, 'style.sep.paper', tr('Papier'));
      g = group(p, tr('Druck'));
      slider(g, 'style.sep.mis', tr('Versatz'), 0, 8, 0.1, { def: 0.6, unit: ' px' });
      slider(g, 'style.sep.grain', tr('Körnung'), 0, 1, 0.01, { def: 0.35 });
      toggle(g, 'style.sep.marks', tr('Passermarken in den Ecken'));
      hint(g, tr('Der Versatz zeigt nur im Gesamtbild, wie schlecht die Platten aufeinander sitzen. Die Einzelplatten (Karte „Ausgabe“) sind immer deckungsgleich und ohne Körnung.'));
    }
    if (m === 'ascii') {
      const a = s.ascii; let g = group(p, tr('Zeichensatz'));
      const cs = h('div', { class: 'charsets' });
      D.CHARSETS.forEach(c => {
        const glyphs = c[0] === 'custom' ? (a.custom || '?') : c[2].trim();
        const b = h('button', { type: 'button', class: 'cset' + (a.set === c[0] ? ' on' : ''), title: tr(c[1]) }, h('span', { class: 'cs-g f-' + c[3], text: glyphs.slice(-7) }), h('small', { text: tr(c[1]) }));
        b.onclick = () => { a.set = c[0]; buildAtlas(); invalidate(); refreshPanels(['style']); };
        cs.append(b);
      });
      g.append(cs);
      if (a.set === 'custom') {
        const t = h('input', { type: 'text', maxlength: 10, value: a.custom, 'aria-label': tr('Eigene Zeichen') });
        t.oninput = () => { a.custom = t.value.slice(0, 10); buildAtlas(); invalidate(); };
        g.append(h('div', { class: 'row' }, h('label', { text: tr('Eigene Zeichen (bis 10, z. B. Initialen)') }), t));
      }
      select(g, 'style.ascii.font', tr('Schrift'), [['auto', tr('Passend zum Satz')], ['mono', 'Mono'], ['grotesk', tr('Grotesk')], ['serif', 'Serif'], ['pixel', tr('Pixel')]], () => { buildAtlas(); });
      g = group(p, trx('Darstellung', 'ASCII'));
      seg(g, 'style.ascii.render', tr('Modus'), [['classic', tr('Klassisch')], ['diffuse', tr('Diffusor')]], () => { const a = S.style.ascii, v = a.render;
        if (v === 'diffuse') { if (a.color === 'fg') a.color = 'source'; if (!(a.bgImg > 0)) a.bgImg = 0.55; if (!(a.lift > 0)) a.lift = 0.35; if (!(a.diffuse > 0)) a.diffuse = 1; }
        refreshPanels(['style']); invalidate();
      });
      if (a.render === 'diffuse') {
        hint(g, tr('Diffusor: Zeichen werden per Fehlerstreuung nach echter Tintendichte gewählt – das Bild bleibt in allen Tönen lesbar und scheint durch.'));
        slider(g, 'style.ascii.diffuse', tr('Fehlerstreuung'), 0, 1, 0.01, { def: 1 });
      }
      g = group(p, tr('Gitter'));
      ctlStrip(slider(g, 'style.ascii.cell', tr('Zellgröße'), 4, 48, 0.5, { def: 10, unit: ' px' }));
      slider(g, 'style.ascii.offset', tr('Zeichen-Versatz'), 0, 40, 1, { def: 0 });
      slider(g, 'style.ascii.gamma', tr('Tiefe (Gamma)'), 0.3, 3, 0.01, { def: 1 });
      toggle(g, 'style.ascii.invert', tr('Umkehren'));
      toggle(g, 'style.ascii.edges', tr('Kanten-Glyphen  / | \\ —'), () => refreshPanels(['style']));
      if (a.edges) slider(g, 'style.ascii.edgeThr', tr('Kantenschwelle'), 0.01, 0.6, 0.005, { def: 0.12 });
      if (S.src.kind === 'make' && window.DotMakeSrc) hint(g, tr('Erzeuger als Quelle: Die Zeichen folgen der Richtung der Form, Blüten sind dichter. Mit Zeichenfarbe „Original“ bekommt jeder Teil seine Farbe.'));
      g = group(p, tr('Farbe'));
      seg(g, 'style.ascii.color', tr('Zeichenfarbe'), [['fg', tr('Einfarbig')], ['source', tr('Original')], ['palette', tr('Palette')]], () => refreshPanels(['style']));
      if (a.color === 'fg') color(g, 'style.ascii.fg', tr('Zeichen'));
      color(g, 'style.ascii.bg', tr('Hintergrund'));
      slider(g, 'style.ascii.bgImg', tr('Bild im Hintergrund'), 0, 1, 0.01, { def: 0 });
      slider(g, 'style.ascii.lift', tr('Zeichen leuchten'), 0, 1, 0.01, { def: 0 });
    }
    if (m === 'contour') {
      const c = s.contour, g = group(p, tr('Linien'));
      seg(g, 'style.contour.type', tr('Art'), [['topo', tr('Höhenlinien')], ['engrave', tr('Kupferstich')]], () => refreshPanels(['style']));
      if (c.type === 'topo') slider(g, 'style.contour.levels', tr('Anzahl Linien'), 2, 60, 1, { def: 16 });
      else { slider(g, 'style.contour.cell', tr('Linienabstand'), 2, 20, 0.1, { def: 5, unit: ' px' }); slider(g, 'style.contour.warp', tr('Verbiegung'), 0, 3, 0.01, { def: 1 }); }
      slider(g, 'style.contour.width', tr('Strichstärke'), 0.2, 4, 0.05, { def: 1.2 });
      slider(g, 'style.contour.blur', tr('Glättung'), 0, 8, 0.1, { def: 2 });
      slider(g, 'style.contour.flow', tr('Fließen'), -2, 2, 0.01, { def: 0 });
      toggle(g, 'style.contour.color', tr('Originalfarben'));
      color(g, 'style.contour.ink', tr('Tinte')); color(g, 'style.contour.paper', tr('Papier'));
    }
    if (m === 'shapes') buildShapesUI(p);
    if (m === 'mosaic') {
      const g = group(p, tr('Mosaik'));
      seg(g, 'style.mosaic.type', tr('Gitter'), [['square', tr('Quadrat')], ['hex', tr('Hexagon')], ['led', 'LED']]);
      ctlStrip(slider(g, 'style.mosaic.cell', tr('Zellgröße'), 3, 80, 0.5, { def: 12, unit: ' px' }));
      slider(g, 'style.mosaic.gap', tr('Fuge'), 0, 0.8, 0.01, { def: 0.12 });
      color(g, 'style.mosaic.gapColor', tr('Fugenfarbe'));
      toggle(g, 'style.mosaic.quant', tr('Palette anwenden'));
    }
  };
  /* ---------- 04 color ---------- */
  let palName = '';   // F3: Eingabe im Feld "Name" ueberlebt das Neuaufbauen des Panels
  BUILD.color = p => {
    const P = S.col;
    if (window.DotColorVar) DotColorVar.build(group(p, tr('Farbe finden')));   /* G2/G3: Farbvarianten und Knallfarbe */
    let g = group(p, tr('Palette'));
    const pals = h('div', { class: 'pals' });
    D.PALETTES.forEach(pl => {
      const b = h('button', { type: 'button', class: 'pal' + (P.key === pl[0] ? ' on' : ''), title: tr(pl[1]) },
        h('span', { class: 'pal-sw' }, pl[3].slice(0, 8).map(c => h('i', { style: 'background:' + c }))), h('small', { text: tr(pl[1]) }));
      b.onclick = () => { P.key = pl[0]; P.colors = pl[3].slice(); P.mode = pl[2]; invalidate(); refreshPanels(['color']); };
      pals.append(b);
    });
    g.append(pals);
    const mine = window.DotPalettes ? DotPalettes.own() : [];
    if (mine.length) {   // F3: eigene Paletten als zweiter Abschnitt (D.PALETTES bleibt unveraendert)
      g.append(h('p', { class: 'pals-h', text: tr('Eigene') }));
      const op = h('div', { class: 'pals own', role: 'list', 'aria-label': tr('Eigene Paletten') });
      mine.forEach(it => {
        const b = h('button', { type: 'button', class: 'pal' + (P.key === it.id ? ' on' : ''), title: tr('{name} anwenden', { name: it.name }) },
          h('span', { class: 'pal-sw' }, it.colors.slice(0, 8).map(c => h('i', { style: 'background:' + c }))), h('small', { text: it.name }));
        b.onclick = () => { P.key = it.id; P.colors = it.colors.slice(); P.mode = it.mode; invalidate(); refreshPanels(['color']); };
        const x = h('button', { type: 'button', class: 'pal-x', 'aria-label': tr('Palette „{name}“ löschen', { name: it.name }), title: tr('Löschen'), text: '×' });
        x.onclick = () => { if (DotPalettes.del(it.id)) { if (P.key === it.id) P.key = 'custom'; refreshPanels(['color']); toast(tr('Palette gelöscht: {name}', { name: it.name })); } };
        op.append(h('div', { class: 'pal-own', role: 'listitem' }, b, x));
      });
      g.append(op);
    }
    g = group(p, tr('Zuordnung'));
    select(g, 'col.mode', tr('Modus'), [['luma', tr('Helligkeitsrampe (Duoton)')], ['nearest', tr('Nächste Farbe')], ['channels', tr('Kanäle (Stufen pro Farbe)')], ['gradient', tr('Verlauf (ohne Dither)')], ['original', tr('Originalfarben')]], () => refreshPanels(['color']));
    if (P.mode === 'channels') slider(g, 'col.levels', tr('Stufen pro Kanal'), 2, 32, 1, { def: 4 });
    if (P.mode !== 'channels' && P.mode !== 'original') slider(g, 'col.cycle', tr('Farbzyklus'), 0, 32, 1, { def: 0 });
    if (P.mode !== 'channels' && P.mode !== 'original') slider(g, 'col.cycleSpeed', tr('Palettenlauf'), 0, 2, 0.01, { def: 0, noMod: true, fmt: v => (v > 0 ? (+v).toFixed(2) + ' ×/s' : tr('aus')) });   /* Stufe 12 F, M8: Umlaeufe pro Sekunde */
    hint(g, tr('Die Palette wirkt auf Raster, Diffusion, ASCII (Palette) und Mosaik.'));
    g = group(p, tr('Farben bearbeiten'), false);
    const sw = h('div', { class: 'sw' });
    P.colors.forEach((c, i) => {
      const inp = h('input', { type: 'color', value: c, 'aria-label': tr('Farbe {n}', { n: i + 1 }) });
      const kp = 'col.colors.' + i;   /* F2: Palettenfarbe animierbar (Schluessel je Index) */
      inp.oninput = () => { P.colors[i] = inp.value; P.key = 'custom'; sp.style.background = inp.value; if (S.keys && S.keys[kp] && S.keys[kp].length) setKey(kp, inp.value); invalidate(); };
      const kb = h('button', { type: 'button', class: 'sk', title: tr('Keyframe für Farbe {n} setzen oder entfernen', { n: i + 1 }), 'aria-label': tr('Farbe {n} Keyframe', { n: i + 1 }) }, ic('key'));
      kb.onclick = ev => { ev.stopPropagation(); toggleKey(kp); };
      const rm = h('button', { type: 'button', 'aria-label': tr('Farbe entfernen'), text: '×' });
      rm.onclick = () => { if (P.colors.length > 2) { P.colors.splice(i, 1); P.key = 'custom'; invalidate(); refreshPanels(['color']); } };
      const sp = h('span', { style: 'background:' + c, 'data-path': kp, class: S.keys && S.keys[kp] && S.keys[kp].length ? 'keyed' : null }, inp, rm, kb); sw.append(sp);
    });
    g.append(sw);
    g.append(h('div', { class: 'btns' },
      btn(tr('+ Farbe'), () => { if (P.colors.length < 32) { P.colors.push('#888888'); P.key = 'custom'; invalidate(); refreshPanels(['color']); } }, 'small'),
      btn(tr('Umkehren'), () => { P.colors.reverse(); P.key = 'custom'; invalidate(); refreshPanels(['color']); }, 'small'),
      btn(tr('Zufällig'), () => { randomPalette(); refreshPanels(['color']); }, 'small')));
    if (window.DotPalettes) {   // F3: aktuelle Farben unter einem Namen merken
      const nm = h('input', { type: 'text', maxlength: DotPalettes.MAX_NAME, value: palName, placeholder: tr('Name der Palette'), 'aria-label': tr('Name der Palette'), autocomplete: 'off' });
      const doSave = () => {
        const r = DotPalettes.save(nm.value, P.colors, P.mode);
        if (!r.ok) { toast(r.error, true); nm.focus(); return; }
        palName = ''; P.key = r.item.id; refreshPanels(['color']);
        toast((r.replaced ? tr('Palette ersetzt: ') : tr('Palette gespeichert: ')) + r.item.name + (r.stored ? '' : tr(' (nur für diese Sitzung)')), !r.stored);
      };
      nm.oninput = () => { palName = nm.value; };
      nm.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); doSave(); } };
      g.append(h('div', { class: 'row pal-save' }, h('label', { text: tr('Name') }), h('div', { class: 'pal-save-in' }, nm, btn(tr('Palette speichern'), doSave, 'small primary'))));
    }
    g = group(p, tr('Aus dem Bild'), false);
    const ex = { n: 6, m: 'kmeans' };
    const i = h('input', { type: 'range', min: 2, max: 16, step: 1, value: ex.n }), o = h('output', { text: ex.n });
    i.oninput = () => { ex.n = +i.value; o.textContent = ex.n; };
    g.append(h('div', { class: 'row' }, h('label', { text: tr('Anzahl Farben') }), o, h('div', { class: 'sl plain' }, i)));
    g.append(h('div', { class: 'btns' }, btn(tr('Palette extrahieren'), () => extractPalette(ex.n), 'small primary'),
      btn(tr('Export JSON'), () => saveBlob('palette.json', new Blob([JSON.stringify({ name: palName.trim() || 'peppermoth', mode: P.mode, colors: P.colors }, null, 1)], { type: 'application/json' })), 'small'),
      btn(tr('Import JSON'), () => $('#palFile').click(), 'small')));
  };
  function extractPalette(n) {
    if (!srcInfo.el && S.src.kind !== 'gen') return;
    const r = eng.rts.a1 || eng.rts.base; if (!r) return;
    const d = eng.read(r), cols = C.extractPalette(new Uint8ClampedArray(d.buffer), n, 'kmeans');
    S.col.colors = cols; S.col.key = 'custom'; if (S.col.mode === 'luma' && n > 4) S.col.mode = 'nearest';
    invalidate(); refreshPanels(['color']); toast(tr('{n} Farben extrahiert', { n }));
  }
  function focusPaletteName() {   // Befehlspalette: zum Feld "Name" der Farb-Karte springen
    showTab('color');
    setTimeout(() => { const i = document.querySelector('.pal-save input'); if (i) { i.scrollIntoView({ block: 'center' }); i.focus(); } }, 80);
  }
  function randomPalette() {
    const n = 2 + Math.floor(Math.random() * 4), h0 = Math.random() * 360, cols = [];
    for (let i = 0; i < n; i++) { const t = i / (n - 1); cols.push(hsl(h0 + t * (60 + Math.random() * 200), 0.5 + Math.random() * 0.4, 0.08 + t * 0.84)); }
    S.col.colors = cols; S.col.key = 'custom'; S.col.mode = 'luma'; invalidate();
  }
  function hsl(hh, s, l) { hh = ((hh % 360) + 360) % 360; const a = s * Math.min(l, 1 - l), f = n => { const k = (n + hh / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; return '#' + [f(0), f(8), f(4)].map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join(''); }

  /* ---------- 05 effects: je Effekt eine Karte (Kopfzeile = Schalter, Sortieren, Duplizieren, Entfernen; Inhalt = Regler) ---------- */
  BUILD.text = p => buildTextGroup(p);
  /* K4: Stil-Bibliothek (Einfach-Ansicht) und Feinschliff (die vier Makro-Regler; auch im Studio sichtbar) */
  BUILD.library = p => {
    p.append(
      h('div', { class: 'btns' }, btn(tr('Bibliothek öffnen'), () => { if (window.DotLibrary) DotLibrary.open(); }, 'primary'),
        btn(tr('Zufall'), () => randomizeAll(), 'sm'), btn(tr('Varianten'), () => $('#btnVar').click(), 'sm')));
  };
  BUILD.easy = p => { if (window.DotEasy) DotEasy.build(p, { h, btn, slider: (par, path, ...a) => { const r = slider(par, path, ...a); if (/^style.(px|(ht|sep|ascii|mosaic).cell)$/.test(path)) ctlStrip(r); return r; }, S: () => S, EXP, exportImage, openLibrary: () => showTab('library') }); };   /* Stufe 13 F1: der Groessen-Regler als Bildleiste */   /* U6: Karte Regler der Einfach-Ansicht (easy.js) */
  /* Stufe 6 G: Karte „Baukasten“ (kitui.js). Die Haken greifen erst beim Bedienen auf KIT (unten) zu. */
  let kitApi = null;
  BUILD.kit = p => { if (window.DotKitUI) DotKitUI.mount(p); };
  if (window.DotKitUI) DotKitUI.init({
    values: () => { if (!kitApi) return null; const o = {}; DotKit.ids.forEach(id => { o[id] = kitApi.read(id); }); return o; },
    apply: (slot, id) => kitApi && kitApi.apply(slot, id), roll: () => kitApi && kitApi.roll(), rollSlot: slot => kitApi && kitApi.rollSlot(slot),
    ignored: slot => !!kitApi && kitApi.ignored(slot),
    locked: slot => !!kitApi && kitApi.locked(slot), lock: slot => kitApi && kitApi.lock(slot),
    preview: (slot, id, cv, o) => kitApi.preview(slot, id, cv, o), previewDone: () => { freeExportTargets(); dirty = true; }, busy: () => busyExport || recorder,
    fine: slot => DotKitUI.fineTarget(slot, S, ['linie', 'material', 'aufbau'].includes(slot) ? DotKit.ownFx(slot) : []),
    regrow: () => regrowLinie(), canRegrow: () => DotKitUI.regrowTarget(S) != null,
    go: t => showTab(t),
    zoneOwner: slot => { if (slot === 'bild') return { owner: S.style, panel: 'style' };
      if (slot === 'schrift') return S.text && S.text.on ? { owner: S.text, panel: 'text' } : null;   /* Stufe 12 A2: Text nur in der Zone (engine.js textCompose) */
      if (slot === 'farbe') return S.col && (S.col.mask || DotKit.colorZoneOk(S)) ? { owner: S.col, panel: 'col' } : null;   /* Farbe nur in der Zone (engine.js stageStyle, zweiter Stillauf) */
      if (!['linie', 'material', 'aufbau'].includes(slot)) return null; const ids = DotKit.ownFx(slot), e = S.fx.find(f => ids.includes(f.id) && f.on !== false); return e ? { owner: e, panel: 'fx' } : null; },
    zoneChanged: () => invalidate(), zoneList: () => S.zones
  });
  /* ---------- Stufe 8 Z1: Zonen "Wo?" (zones.js, zonesui.js) ---------- */
  BUILD.zones = p => { if (window.DotZonesUI) DotZonesUI.mount(p); };
  /* Stufe 9 A: Karte "Erzeuger" und Anbindung an makesrc.js */
  BUILD.make = p => { if (window.DotMakeSrc) DotMakeSrc.build(p); };
  if (window.DotMakeSrc) DotMakeSrc.init({ S: () => S, h, btn, slider, select, seg, toggle, group, toast, invalidate, quiet: () => { dirty = true; edDirty = true; }, refresh: ids => refreshPanels(ids), fitSoon, saveBlob, reduceMotion, useMake,
    upload: (el, w, h) => { eng.setSource(el, w, h); if (!(eng.copySourceToBlend && eng.copySourceToBlend(w, h))) eng.setBlendImage(el, w, h); },   /* Stufe 10 F: Mischbild auf der GPU kopieren, nicht zweimal hochladen */
    attr: (d, w, h, c, wd) => eng.setAttr(d, w, h, c, wd), wantAttr: () => S.style.mode === 'ascii',   /* Stufe 9 D: Richtung/Teil/Alter nur, wenn der ASCII-Stil sie liest */
    resized: (el, w, h, name) => { if (el) srcInfo.el = el; srcInfo.w = w; srcInfo.h = h; if (name) srcInfo.name = name; dirty = true; edDirty = true; fitSoon(); },
    look: patch => applyState(lookState(patch), false),   /* Stufe 9 E: Szenen-Vorlage setzt Stil/Farbe/Effekte wie ein Look, das Bild (Erzeuger, Rahmen, Ebenen) bleibt */
    commit: () => zoneCommit() });
  if (window.DotMakeScene) DotMakeScene.init({ S: () => S, h, toast, invalidate, refresh: ids => refreshPanels(ids) });
  const zoneCommit = () => { clearTimeout(histT); pushHist(); };   /* ein abgeschlossener Schritt = ein Verlaufseintrag */
  async function zoneCutMask(prev) {   /* Editor an der Vorschau: Maske in Bildkoordinaten der Quelle, null bei Abbruch */
    if (!window.DotCutout) { toast(tr('Ausschneiden ist nicht geladen.'), true); return null; }
    if (S.src.kind !== 'image' && S.src.kind !== 'video') { toast(tr('Zum Ausschneiden erst ein Bild oder Video als Quelle öffnen.'), true); return null; }
    const a = srcInfo.cut, el = a ? a.orig : srcInfo.el, w = srcInfo.w, h = srcInfo.h;
    if (!el || !w || !h) { toast(tr('Diese Quelle lässt sich nicht ausschneiden (HDR/Gleitkomma?).'), true); return null; }
    const orig = el instanceof HTMLCanvasElement ? el : stillOf(el, w, h);
    const res = await DotCutout.open({ src: orig, w, h, name: srcInfo.name || tr('quelle'), actions: [], mask: prev || null, dock: stage, styled: { snap: cutSnap, toFrame: cutToFrame }, okLabel: tr('Als Zone speichern') });
    return res && res.mask ? res.mask : null;
  }
  const zoneHooks = {
    h, btn, ibtn, toast, slider, hint, S: () => S, invalidate, commit: zoneCommit, refresh: ids => refreshPanels(ids), redraw: () => { dirty = true; },
    stage, vp: vpEl, view, reduceMotion, ref: () => (refCache[0] ? refCache : refSize()), frame: () => S.frame, curR: () => curR, isVideo: () => S.src.kind === 'video',
    srcSize: () => (S.src.kind === 'gen' || !eng.srcSize ? (refCache[0] ? refCache : refSize()) : eng.srcSize), hasSubject: () => eng.hasMask('subject'), subject: () => srcInfo.subject || null,
    cutMask: zoneCutMask, openCutout: () => openCutout('src'), masks: DotObjects.masks,
    previewMask: (spec, W, H) => { if (!curR) return null; try { const rt = eng.zonePreviewRT(curR, spec, W, H); return rt ? rtToCanvas(rt, W, H) : null; } catch (e) { return null; } },
    sample: (fx, fy) => { try { return eng.zoneSample(fx, fy); } catch (e) { return null; } },
    isKeyed: path => !!(S.keys && S.keys[path] && S.keys[path].length), setKey: (path, v) => setKey(path, v), onSet: (path, v) => onSet(path, v),
    getPath: p => getPath(S, p), setPath: (p, v) => setPath(S, p, v)
  };
  if (window.DotZonesUI) DotZonesUI.init(zoneHooks);
  if (window.DotMakeHand) DotMakeHand.init(Object.assign({}, zoneHooks, {
    layerFrom: async (file, role, blend) => { try { const a = await DotMedia.decode(file); a.file = a.file || file; const L = addLayer(a, role); if (blend) L.blend = blend; invalidate(); refreshPanels(['media']); return L; } catch (e) { console.error(e); toast(tr('Ebene: {m}', { m: e.message }), true); return null; } },
    setTool: t => setTool(t), commit: () => zoneCommit() }));
  /* ---------- Stufe 10 A: Kraefte (forces.js, forcesui.js), Huellen fuer Wetter (B) und Impulse (C) ---------- */
  BUILD.forces = p => { if (window.DotForcesUI) DotForcesUI.build(p); };
  BUILD.weather = p => { if (window.DotWeatherUI) DotWeatherUI.build(p); };   /* Stufe 10 A: Haken fuer B (Karte "Wetter") */
  BUILD.imp = p => { if (window.DotImpulseUI) DotImpulseUI.build(p); };   /* Stufe 10 A: Haken fuer C (Karte "Impulse") */
  const fxHooks = Object.assign({}, zoneHooks, { select, seg, toggle, group, color, tool: () => tool, setTool: t => setTool(t), commit: () => zoneCommit(), cardOpen: id => { const c = stackCards.find(x => x.id === id); return !!(c && !c.hidden && cardIsOpen(c)); }, showCard: id => showTab(id), maskCtl: (owner, panel) => maskControl(owner, panel), time: () => animT,
    mixnBegin: () => { clearTimeout(histT); pushHist(); histHold = true; }, mixnEnd: () => { histHold = false; clearTimeout(histT); pushHist(); },   /* Stufe 13 F2: eine Geste = ein Verlaufsschritt (wie ctlbind) */
    mixnThumb: (entry, cv, o) => thumbOne(entry, cv, o) });
  if (window.DotForcesUI) DotForcesUI.init(fxHooks);
  if (window.DotWeatherUI && DotWeatherUI.init) DotWeatherUI.init(fxHooks);   /* B, C: dieselben Haken wie die Kraefte (S, h, btn, slider, select, seg, toggle, group, toast, invalidate, commit, refresh(ids), stage, vp, tool/setTool, curR, ...) */
  if (window.DotImpulseUI && DotImpulseUI.init) DotImpulseUI.init(fxHooks);
  BUILD.mix = p => { if (window.DotMixUI) DotMixUI.build(p); };   /* Stufe 12 F, J1/J9: Karte "Mischpult" (mixui.js, mixer.js) */
  if (window.DotMixUI && DotMixUI.init) DotMixUI.init(fxHooks);
  /* ---------- Stufe 8 Z2: Zonen malen, Motiv und Hintergrund trennen (zonepaint.js) ---------- */
  function zpObject(name) {   /* neue Ebene aus derselben Quelle (Standbild bei Video); Datei fuer die Projektdatei */
    if ((S.src.kind !== 'image' && S.src.kind !== 'video') || !srcInfo.el) { toast(tr('Dafür erst ein Bild oder Video als Quelle öffnen.'), true); return null; }
    const a = { kind: 'image', name, w: srcInfo.w, h: srcInfo.h, el: srcInfo.el, file: S.src.kind === 'image' ? (lastFile || srcInfo.file || null) : null, info: tr('Quelle · {w}×{h}', { w: srcInfo.w, h: srcInfo.h }) };
    if (!a.file) { const c = stillOf(srcInfo.el, srcInfo.w, srcInfo.h); a.el = c; canvasFile(c, name).then(f => { a.file = f; }); }
    return addLayer(a, 'top', true);
  }
  Object.assign(zoneHooks, {
    setTool: t => setTool(t), fxList: () => D.FX, styleModes: () => STYLE_MODES,
    looks: () => D.LOOKS.concat(D.KIT_LOOKS || []).filter(l => l.s),
    srcPixels: (w, hh) => { const c = document.createElement('canvas'); c.width = w; c.height = hh; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(srcInfo.el, 0, 0, w, hh); return x.getImageData(0, 0, w, hh).data; },
    addMaskedEffect: (id, zid) => {
      const e = { uid: uid++, id, on: true, p: D.fxDefaults(id), open: true, mask: DotMasks.normalize({ src: zid, inv: false, soft: 0 }) };
      S.fx.push(e); invalidate(); zoneCommit(); refreshPanels(['fx', 'zones']); toast(tr('Effekt „{name}“ wirkt nur in der Zone.', { name: tr(((D.FX.find(f => f.id === id) || {}).label || id)) }));
    },
    makeZoneObject: (z, data, w, hh) => {
      const L = zpObject(tr('Stil: {name}', { name: z.name })); if (!L) return null;
      if (!DotZonePaint.zoneLayer(L, S, data, w, hh, tr('Stil: {name}', { name: z.name }))) { removeLayer(L.uid); return null; }
      invalidate(); zoneCommit(); refreshPanels(['media', 'zones']); return L;
    },
    makeSubjectObject: () => { const L = zpObject(tr('Motiv')); if (!L) return null; DotZonePaint.splitLayer(L, S, tr('Motiv')); invalidate(); refreshPanels(['media']); return L; },
    objectMode: (L, mode) => { DotZonePaint.setLayerMode(L, S, mode); invalidate(); zoneCommit(); refreshPanels(['media']); toast('„' + L.name + '“: ' + ((STYLE_MODES.find(m => m[0] === mode) || [])[1] || mode)); },
    objectLook: (L, i) => {
      const lk = zoneHooks.looks()[i]; if (!lk) return;
      DotZonePaint.setLayerLook(L, lookState(lk.s), defaults(), id => D.fxDefaults(id)); invalidate(); zoneCommit(); refreshPanels(['media']); toast(tr('„{name}“: Look {look}', { name: L.name, look: tr(lk.name) }));
    }
  });
  if (window.DotZonePaint) DotZonePaint.init(zoneHooks);
  BUILD.finish = p => {
    slider(p, 'macro.int', tr('Intensität'), 0, 1, 0.01, { def: 1 });
    slider(p, 'macro.chaos', tr('Chaos'), 0, 1, 0.01, { def: 0 });
    slider(p, 'macro.hue', tr('Farbe'), -180, 180, 1, { def: 0, unit: '°' });
    slider(p, 'macro.sat', tr('Sättigung'), 0, 2, 0.01, { def: 1 });
    slider(p, 'macro.wear', tr('Abnutzung'), 0, 1, 0.01, { def: 0 });   /* Stufe 12 F, J10: Korn, Knitter, Versatz, Ausbleichen und JPEG-Risse gemeinsam (wear.js) */
    hint(p, tr('Abnutzung lässt das Bild altern: Korn, Knicke, Farbversatz, Ausbleichen und Kompressionsrisse. Auf 0 bleibt alles wie es ist.'));
    p.append(h('div', { class: 'btns' }, btn(tr('Zurücksetzen'), () => { S.macro = { int: 1, chaos: 0, hue: 0, sat: 1, wear: 0 }; invalidate(); refreshPanels(['finish']); }, 'sm')));
  };
  /* F1: Auswahl "Wirkt auf: Alles / Nur Motiv / Nur Hintergrund" fuer Effekt-Eintrag oder Stil (Logik in masks.js) */
  function maskControl(owner, panel) {
    return DotMasks.control({ h, btn }, owner, { has: () => eng.hasMask('subject'), changed: () => invalidate(), rebuild: () => refreshPanels([panel]), cut: () => openCutout('src') });
  }
  /* Stufe 7 B: Startwert des Linien-Effekts weiterzaehlen (Karte, Baukasten, Befehlspalette); ohne Angabe der erste aktive Linien-Effekt */
  function regrowLinie(e) {
    e = e || S.fx.find(f => f.id === 'linie' && f.on !== false); if (!e) return false;
    e.p.seed = DotLinie.regrowSeed(e.p.seed); invalidate(); refreshPanels(['fx']); toast(tr('Neu gewachsen: Variante {n}', { n: e.p.seed })); return true;
  }
  /* Stufe 7 D: "Wachsen zeigen" - prog von 0 bis zum eingestellten Wert in ~2,5 s. Kein Undo-Eintrag je Bild (kein invalidate), nur neu
     rendern (dirty); der Erzeuger laeuft nicht neu, es wird nur die Linien-Ebene gezeichnet. Am Ende steht der alte Wert wieder da. */
  let growShowRun = null;
  function growShow(e) {
    if (growShowRun) growShowRun.stop(false);
    const target = e.p.prog, t0 = performance.now(), dur = 2500;
    if (reduceMotion() || !(target > 0.02) || !S.fx.includes(e)) return;
    let last = -1, id = 0;
    const run = growShowRun = { stop(restore) { cancelAnimationFrame(id); if (growShowRun === run) growShowRun = null; if (restore && S.fx.includes(e) && e.p.prog === last) e.p.prog = target; dirty = true; } };
    e.p.prog = last = 0; dirty = true;
    const step = now => {
      if (e.p.prog !== last || !S.fx.includes(e)) { run.stop(false); return; }   /* Regler/Undo waehrenddessen bedient: abbrechen, nichts zurueckschreiben */
      const f = Math.min(1, (now - t0) / dur);
      if (f >= 1) { run.stop(true); return; }
      e.p.prog = last = target * f; dirty = true; id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
  }
  function buildFxCard(p, e, i) {
    const el = stackEls['fx#' + (e.uid != null ? e.uid : 5000 + i)]; if (!el) return;
    const def = D.fxDef(e.id), pr = el._parts;
    el.classList.toggle('off', !e.on);
    const tg = h('input', { type: 'checkbox', checked: e.on, role: 'switch', 'aria-label': tr('{name} an/aus', { name: trc(def.label) }) });
    tg.onchange = () => { e.on = tg.checked; el.classList.toggle('off', !e.on); invalidate(); };
    const mv = d => () => { const j = i + d; if (j < 0 || j >= S.fx.length) return; S.fx.splice(j, 0, S.fx.splice(i, 1)[0]); invalidate(); refreshPanels(['fx']); };
    pr.lead.textContent = ''; pr.lead.append(h('span', { class: 'grip', title: tr('Ziehen zum Sortieren') }, ic('grip')), tg);
    pr.acts.textContent = '';
    pr.acts.append(
      ibtn(ic('arrow'), tr('Nach oben'), mv(-1)), ibtn(ic('arrow', { rotate: 180 }), tr('Nach unten'), mv(1)),
      ibtn('⧉', tr('Duplizieren'), () => { S.fx.splice(i + 1, 0, Object.assign({ uid: uid++, id: e.id, on: true, p: clone(e.p), open: true }, e.mask ? { mask: clone(e.mask) } : {}, e.pre ? { pre: true } : {})); invalidate(); refreshPanels(['fx']); }),
      ibtn('×', tr('Entfernen'), () => { Object.keys(S.mod).forEach(k => { if (k.startsWith('fx#' + e.uid + '.')) delete S.mod[k]; }); S.fx.splice(i, 1); invalidate(); refreshPanels(['fx']); }));
    const body = h('div', { class: 'fxb' });
    const grp = window.DotFxGroups && DotFxGroups.groupOf(e.id);
    if (grp) { /* F13: verwandte Effekte als eine Gruppe mit Art-Wahl */
      const sid = 'c' + (fid++), sk = h('select', { id: sid }, grp.kinds.map(k => h('option', { value: k[0], text: tr(k[1]) })));
      sk.value = e.id;
      sk.addEventListener('change', () => { const j = S.fx.indexOf(e); if (j < 0) return; S.mod = DotFxGroups.dropMod(S.mod, e.uid); S.fx[j] = DotFxGroups.switchKind(e, sk.value, D.fxDefaults); invalidate(); refreshPanels(['fx']); });
      body.append(h('div', { class: 'row' }, h('label', { for: sid, text: tr('Art') }), sk));
    }
    def.params.forEach(q => {
      const path = 'fx#' + e.uid + '.' + q.k;
      if (typeof q.when === 'function' && !q.when(e.p)) return;   /* Stufe 7 B: bedingte Sichtbarkeit (nur Studio-Karte; Wert, Schema und Kette bleiben) */
      if (q.type === 'select') select(body, path, tr(q.label), trOpts(q.options), q.k === 'gen' ? () => refreshPanels(['fx']) : undefined);
      else if (q.type === 'check') toggle(body, path, tr(q.label));
      else if (q.type === 'color') color(body, path, tr(q.label));
      else slider(body, path, tr(q.label), q.min, q.max, q.step, { def: q.def });
    });
    if (e.id === 'linie') body.append(h('div', { class: 'btns' }, btn(tr('Neu wachsen'), () => regrowLinie(e), 'small', tr('Neue Variante: gleiche Einstellungen, neuer Startwert'))));
    if (e.id === 'linie' && DotLinie.isWuchs(e.p.gen) && !reduceMotion()) body.lastChild.append(btn(tr('Wachsen zeigen'), () => growShow(e), 'small', tr('Spielt das Wachstum von 0 bis zum eingestellten Wert ab (ändert nichts)')));
    if (e.id === 'sort' && !e.pre && (S.style.mode === 'raster' || S.style.mode === 'ed') && window.DotFxPre && DotFxPre.can(e.id)) {   /* Stufe 14 R5 (T1-11): nach Raster und Diffusion gibt es nur Schwarz und Weiss, das Sortieren braucht Zwischentoene */
      hint(body, tr('Wirkt hier kaum: Der Stil liefert nur Schwarz und Weiß. Setze den Effekt vor den Stil.'));
      body.append(h('div', { class: 'btns' }, btn(tr('Vor den Stil setzen'), () => { e.pre = true; invalidate(); refreshPanels(['fx']); }, 'small', tr('Der Effekt sortiert dann das Bild, bevor der Stil es in Punkte zerlegt'))));
    }
    if (window.DotFxPre && DotFxPre.can(e.id)) {   /* Stufe 12 F, W5: Effekt vor dem Stil (fxpre.js) */
      const pid = 'c' + (fid++), pc = h('input', { type: 'checkbox', id: pid, checked: !!e.pre, role: 'switch' });
      pc.addEventListener('change', () => { if (pc.checked) e.pre = true; else delete e.pre; invalidate(); refreshPanels(['fx']); });
      body.append(h('div', { class: 'row inline tog' }, h('label', { for: pid, text: tr('Vor dem Stil') }), pc));
      hint(body, tr('Wirkt auf das Bild, bevor es in Punkte, Pixel oder Zeichen zerfällt, etwa Weichzeichner, Verzerrung oder Korn vor dem Raster.'));
    }
    if (window.DotMasks) body.append(maskControl(e, 'fx'));
    if (window.DotReset) body.append(DotReset.fxRow({ h, btn, toast: (m, err) => toast(m, err), commit: zoneCommit, refresh: ids => refreshPanels(ids), invalidate, defaults: D.fxDefaults, groups: window.DotFxGroups ? DotFxGroups.GROUPS : null }, S, e));   /* Stufe 12 G, M49: Auf Standard je Effekt */
    p.append(body);
  }

  /* ---------- 06 motion ---------- */
  BUILD.motion = p => {
    let g = group(p, tr('Wiedergabe'));
    g.append(h('div', { class: 'btns' }, btn(S.anim.play ? tr('Pause') : tr('Abspielen'), togglePlay, 'small primary'), btn(tr('Zeit auf 0'), () => { animT = 0; frameN = 0; eng.fluidReset(); invalidate(); }, 'small')));
    slider(g, 'anim.speed', tr('Tempo'), 0, 4, 0.01, { noMod: true, def: 1 });
    slider(g, 'anim.loop', tr('Schleifendauer'), 0, 20, 0.5, { noMod: true, fmt: v => (v > 0 ? v + ' s' : tr('aus')) });
    hint(g, tr('Mit der Schleifendauer rasten alle Modulationen auf ganze Zyklen ein. So entstehen nahtlose Schleifen für Video und GIF.'));
    g = group(p, tr('Modulation'));
    const keys = Object.keys(S.mod);
    if (!keys.length) hint(g, tr('Klicke auf das Wellen-Symbol neben einem Regler, um ihn zu animieren. Funktioniert mit allen Reglern, auch in Effekten.'));
    keys.forEach(k => {
      const info = rangeOf(k), m = S.mod[k];
      const name = (info && info.label) ? tr(info.label) : k;
      const fxLab = (D.fxDef((S.fx.find(f => 'fx#' + f.uid === k.split('.')[0]) || {}).id || 'glow') || {}).label;
      const where = k.startsWith('fx#') ? tr(fxLab) : [['src', tr('Quelle')], ['img', tr('Bild')], ['style', tr('Stil')], ['color', tr('Farbe')]].find(t => k.startsWith({ src: 'gen', img: 'adj', style: 'style', color: 'col' }[t[0]] || '§'));
      const lab = (Array.isArray(where) ? where[1] : where || tr('Rahmen')) + ' › ' + name;
      if (m.field) { const fm = v => (+v).toFixed(dec(info ? info.step : 0.01)); g.append(h('div', { class: 'modrow' }, h('span', { text: lab }), h('em', { text: DotFields.summary(m, fm) }), ibtn('×', tr('Entfernen'), () => { delete S.mod[k]; markMod(k, false); invalidate(); refreshPanels(['motion']); }))); return; }
      if (DotTime.isTime(m)) { g.append(h('div', { class: 'modrow' }, h('span', { text: lab }), h('em', { text: DotTime.summary(m) }), ibtn('×', tr('Entfernen'), () => { delete S.mod[k]; markMod(k, false); invalidate(); refreshPanels(['motion']); }))); return; }
      g.append(h('div', { class: 'modrow' }, h('span', { text: lab }), h('em', { text: { sin: tr('Sinus'), tri: tr('Dreieck'), saw: tr('Säge'), sq: trx('Rechteck', 'Welle'), rnd: tr('Zufall'), bass: tr('Bass'), mid: tr('Mitten'), high: tr('Höhen'), level: tr('Pegel'), beat: tr('Beat') }[m.shape] + ' · ' + tr('{rate} Hz', { rate: m.rate.toFixed(2) }) + ' · ' + Math.round(m.amp * 100) + '%' }),
        ibtn('×', tr('Entfernen'), () => { delete S.mod[k]; markMod(k, false); invalidate(); refreshPanels(['motion']); })));
    });
    g.append(h('div', { class: 'btns' },
      btn(tr('Zufällig animieren'), randomMods, 'small'),
      keys.length ? btn(tr('Alle entfernen'), () => { keys.forEach(k => markMod(k, false)); S.mod = {}; invalidate(); refreshPanels(['motion']); }, 'small ghost') : null));
    g = group(p, tr('Fluid (Verflüssigen)'), S.fluid.on);
    if (!eng.floatOK) hint(g, tr('Diese Grafikkarte unterstützt keine Gleitkomma-Texturen. Fluid ist nicht verfügbar.'));
    toggle(g, 'fluid.on', tr('Fluid aktiv'), v => { if (v) setTool('fluid'); else setTool('hand'); });
    hint(g, tr('Mit dem Fluid-Werkzeug (unten auf der Bühne) durch das Bild ziehen. Alt + Ziehen verschiebt die Ansicht.'));
    slider(g, 'fluid.brush', tr('Pinselgröße'), 0.01, 0.25, 0.005, { noMod: true });
    slider(g, 'fluid.force', tr('Kraft'), 0.1, 4, 0.01, { noMod: true });
    slider(g, 'fluid.curl', tr('Wirbel'), 0, 60, 0.5, { noMod: true });
    slider(g, 'fluid.diss', tr('Zähigkeit'), 0.9, 1, 0.001, { noMod: true });
    slider(g, 'fluid.relax', tr('Rückstellung'), 0, 3, 0.01, { noMod: true });
    seg(g, 'fluid.mode', tr('Pinsel'), [['push', tr('Schieben')], ['vortex', tr('Wirbel')], ['ripple', tr('Wellen')]]);
    toggle(g, 'fluid.auto', tr('Automatisch rühren'));
    g.append(h('div', { class: 'btns' }, btn(tr('Fluid zurücksetzen'), () => { eng.fluidReset(); invalidate(); }, 'small')));
    g = group(p, tr('Cursor-Linse'), tool === 'lens');
    hint(g, tr('Werkzeug „Cursor-Linse“ (K) auf der Bühne: Die Linse folgt der Maus (Lupe oder Wellen).'));
    seg(g, 'lens.mode', tr('Art'), [['lens', tr('Lupe')], ['ripple', tr('Wellen')]]);
    slider(g, 'lens.rad', tr('Radius'), 0.03, 0.5, 0.005, { noMod: true });
    slider(g, 'lens.str', tr('Stärke'), 0, 1.5, 0.01, { noMod: true });
    buildAudioGroup(p);
  };
  function randomMods() {
    const cands = Object.keys(REG).filter(k => !k.startsWith('frame.') && !k.startsWith('anim.') && !k.startsWith('fluid.') && !k.startsWith('fx#') && document.querySelector('.row.sld[data-path="' + k + '"]'));
    const vis = cands.filter(k => $('.panel[data-panel="style"] .row.sld[data-path="' + k + '"]') || k.startsWith('gen.') && S.src.kind === 'gen');
    const pool = vis.length ? vis : cands;
    for (let i = 0; i < 2; i++) { const k = pool[Math.floor(Math.random() * pool.length)]; if (k) S.mod[k] = { amp: 0.15 + Math.random() * 0.4, rate: 0.08 + Math.random() * 0.5, shape: ['sin', 'tri', 'rnd'][Math.floor(Math.random() * 3)] }; }
    refreshPanels(); invalidate(); toast(tr('Zufällige Modulation gesetzt'));
  }

  /* ---------- 07 export ---------- */
  const EXP = { fmt: 'png', scale: 1, mode: 'factor', cmW: 20, dpi: 300, q: 0.92, gifW: 480, gifFps: 15, gifDur: 3, vfmt: 'auto', audio: true, exact: true, exactOk: false, exactWhy: '', exactSet: false, vfps: 30 };   // F10: exact = bildgenauer WebM-Export (WebCodecs)
  BUILD.export = p => {
    let g = group(p, tr('Bild'));
    const fmt = h('div', { class: 'seg' });
    [['png', 'PNG'], ['jpg', 'JPG'], ['webp', 'WebP']].forEach(f => { const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(EXP.fmt === f[0]), text: f[1] }); b.onclick = () => { EXP.fmt = f[0]; $$('button', fmt).forEach(x => x.setAttribute('aria-checked', String(x === b))); }; fmt.append(b); });
    g.append(h('div', { class: 'row' }, h('label', { text: tr('Format') }), fmt));
    if (window.DotAlpha) g.append(DotAlpha.row({ h, S, EXP }));   /* Stufe 12 G, M21: Hintergrund transparent */
    const sc = h('div', { class: 'seg' });
    [1, 2, 3, 4].forEach(f => { const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(EXP.scale === f), text: f + '×' }); b.onclick = () => { EXP.scale = f; $$('button', sc).forEach(x => x.setAttribute('aria-checked', String(x === b))); paintSizeInfo(scInfo); }; sc.append(b); });
    const scInfo = h('em', { class: 'meta', id: 'expSizeInfo', text: sizeInfo() }); paintSizeInfo(scInfo);
    /* F6: Druckgröße in cm und dpi (Breite und Höhe gekoppelt an das Seitenverhältnis des Bildes) */
    const md = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': tr('Größenart') }), facBox = h('div', {}, h('div', { class: 'row' }, h('label', { text: tr('Faktor') }), sc)), prBox = h('div', {});
    const showMode = () => { facBox.hidden = printOn(); prBox.hidden = !printOn(); $$('button', md).forEach(x => x.setAttribute('aria-checked', String(x.dataset.m === EXP.mode))); paintSizeInfo(scInfo); };
    [['factor', tr('Faktor')], ['print', tr('Druckgröße')]].forEach(f => { const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(EXP.mode === f[0]), text: f[1] }); b.dataset.m = f[0]; b.onclick = () => { EXP.mode = f[0]; showMode(); }; md.append(b); });
    const num = (id, val, min, max, step, label) => h('input', { type: 'number', id, min, max, step, value: val, inputmode: 'decimal', 'aria-label': label });
    const wI = num('expCmW', '', 1, 1000, 0.1, tr('Breite in cm')), hI = num('expCmH', '', 1, 1000, 0.1, tr('Höhe in cm')), dI = num('expDpi', EXP.dpi, 36, 2400, 1, tr('Auflösung in dpi'));
    const fmtCm = v => String(Math.round(v * 100) / 100);
    const syncCm = () => { const r = refSize(); wI.value = fmtCm(EXP.cmW); hI.value = fmtCm(EXP.cmW * r[1] / r[0]); };
    const dseg = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': tr('dpi-Vorgaben') });
    const markDpi = () => $$('button', dseg).forEach(x => x.setAttribute('aria-checked', String(+x.dataset.d === EXP.dpi)));
    [150, 300, 600].forEach(d => { const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(EXP.dpi === d), text: d + ' dpi' }); b.dataset.d = d; b.onclick = () => { EXP.dpi = d; dI.value = d; markDpi(); paintSizeInfo(scInfo); }; dseg.append(b); });
    wI.oninput = () => { const v = parseFloat(wI.value); if (v > 0) { EXP.cmW = v; const r = refSize(); hI.value = fmtCm(v * r[1] / r[0]); paintSizeInfo(scInfo); } };
    hI.oninput = () => { const v = parseFloat(hI.value), r = refSize(); if (v > 0) { EXP.cmW = v * r[0] / r[1]; wI.value = fmtCm(EXP.cmW); paintSizeInfo(scInfo); } };
    dI.oninput = () => { const v = parseFloat(dI.value); if (v >= 36) { EXP.dpi = Math.min(2400, v); markDpi(); paintSizeInfo(scInfo); } };
    prBox.append(h('div', { class: 'row' }, h('label', { for: 'expCmW', text: tr('Breite (cm)') }), wI), h('div', { class: 'row' }, h('label', { for: 'expCmH', text: tr('Höhe (cm)') }), hI),
      h('div', { class: 'row' }, h('label', { for: 'expDpi', text: tr('Auflösung (dpi)') }), dI, dseg));
    syncCm();
    g.append(h('div', { class: 'row' }, h('label', { text: tr('Größe') }), md), facBox, prBox, scInfo); showMode();
    g.append(h('div', { class: 'btns' }, btn(tr('Bild exportieren'), exportImage, 'primary'), btn(tr('PDF exportieren'), exportPDF, '', tr('Seite in Originalgröße (cm), Bild als JPEG'))));
    hint(g, tr('Druckgröße: Pixel = cm ÷ 2,54 × dpi. PNG und JPG bekommen die dpi im Dateikopf.'));
    if (S.style.mode === 'sep' && window.DotSep) {
      g = group(p, tr('Platten (Separation)'));
      const np = DotSep.plateCount(S.col.colors.length, S.style.sep.plates);
      g.append(h('div', { class: 'btns' }, btn(tr('Platten einzeln exportieren'), exportPlates, 'primary', tr('Je Platte eine PNG, Schwarz auf Weiß, plus Gesamtbild'))));
      hint(g, tr('{np} Platten, je eine Datei in der Größe von „Bild exportieren“ (bei Druckgröße mit dpi im Dateikopf). Schwarz auf Weiß, ohne Versatz und Körnung; die Passermarken sitzen auf allen Platten gleich. Dazu das Gesamtbild (mit Effekten; die Platten haben keine).', { np }));
    }
    g = group(p, tr('Vektor & Text'));
    const asc = S.style.mode === 'ascii', bTxt = btn(tr('TXT (ASCII)'), exportTXT, '', asc ? tr('Die Zeichen des Bildes als Textdatei') : tr('Nur im ASCII-Stil verfügbar')), bHtml = btn(tr('HTML (farbig)'), exportHTML, '', asc ? tr('Gleiche Zeichen und Farben wie im Bild') : tr('Nur im ASCII-Stil verfügbar'));
    if (!asc) { bTxt.disabled = true; bHtml.disabled = true; }
    g.append(h('div', { class: 'btns' }, btn(tr('SVG exportieren'), exportSVG), bTxt, bHtml));
    hint(g, tr('SVG: Halftone (Mono/Farbe/CMYK) als echte Punkte, Raster/Diffusion als Pixelflächen, Linien als Pfade, ASCII als Text. Ideal für Druck, Plotter und Stick.') + (mixOn() ? ' ' + MIX_NOTE : ''));
    g = group(p, 'Video', false);
    const vf = h('div', { class: 'seg' });
    [['auto', tr('Auto')], ['mp4', 'MP4'], ['webm', 'WebM']].forEach(f => { const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(EXP.vfmt === f[0]), text: f[1] }); b.onclick = () => { EXP.vfmt = f[0]; $$('button', vf).forEach(x => x.setAttribute('aria-checked', String(x === b))); }; vf.append(b); });
    g.append(h('div', { class: 'row' }, h('label', { text: tr('Format') }), vf));
    { const id = 'expAudio', c = h('input', { type: 'checkbox', id, checked: EXP.audio, role: 'switch' }); c.onchange = () => { EXP.audio = c.checked; }; g.append(h('div', { class: 'row inline tog' }, h('label', { for: id, text: tr('Ton mit aufnehmen'), title: tr('Nur wenn unter „Bewegung“ eine Audiodatei oder das Mikrofon läuft') }), c)); }
    { /* F10: bildgenauer Export */
      const id = 'expExact', c = h('input', { type: 'checkbox', id, checked: EXP.exact && EXP.exactOk, disabled: !EXP.exactOk, role: 'switch' });
      c.onchange = () => { EXP.exact = c.checked; EXP.exactSet = true; };
      g.append(h('div', { class: 'row inline tog' }, h('label', { for: id, text: tr('Bild für Bild rechnen (WebM, ohne Ton)'), title: tr('Rechnet jedes Bild einzeln: ruckelfrei, aber ohne Ton') }), c));
      const ff = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': tr('Bilder pro Sekunde') });
      [24, 30, 60].forEach(f => { const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(EXP.vfps === f), text: String(f) }); b.onclick = () => { EXP.vfps = f; $$('button', ff).forEach(x => x.setAttribute('aria-checked', String(x === b))); }; ff.append(b); });
      g.append(h('div', { class: 'row' }, h('label', { text: tr('Bilder/s') }), ff));
      hint(g, EXP.exactOk ? tr('Bildgenau rechnet Bild für Bild: genau Dauer × Bilder/s Bilder, auch wenn der Rechner dabei langsam ist. „Live aufnehmen“ bleibt in Echtzeit (mit Ton).') : tr('Bildgenau ist hier nicht verfügbar ({why}) – es bleibt die Aufnahme in Echtzeit.', { why: (EXP.exactWhy || tr('wird geprüft')) }));
    }
    recBtn = btn(recorder ? tr('Stopp {t}', { t: recTime() }) : tr('Live aufnehmen'), toggleRec, recorder ? 'rec' : '', recorder ? tr('Aufnahme beenden und speichern') : tr('Nimmt das Bild in Echtzeit auf, bis du auf Stopp klickst'));
    g.append(h('div', { class: 'btns' }, recBtn,
      btn(tr('Schleife aufnehmen'), recordLoop, '', tr('Nimmt genau eine Schleifendauer ab Zeit 0 auf')),
      S.src.kind === 'video' ? btn(tr('Ganzes Video rendern'), recordFullVideo) : null));
    g.append(h('div', { class: 'btns' }, btn(tr('PNG-Folge (ZIP)'), recordPngSeq, '', tr('Eine Schleifendauer als einzelne PNG-Bilder in einer ZIP-Datei (bild_0001.png …), Bildrate wie oben'))));
    hint(g, tr('Schleife aufnehmen nutzt die Schleifendauer aus „Bewegung“ (sonst 4 s).'));
    if (window.DotShowreel) {   /* Stufe 12 D (R2) */
      g = group(p, tr('Showreel'), false);
      g.append(h('div', { class: 'btns' }, btn(tr('Showreel exportieren …'), () => DotShowreel.open(), '', tr('Eine Folge von Looks mit festem Takt und harten Schnitten als Video, GIF oder PNG-Folge'))));
      hint(g, tr('Mehrere Looks nacheinander, jeder so wie in der Bibliothek, harte Schnitte im gewählten Takt. Dein Stand bleibt unverändert.'));
    }
    g = group(p, 'GIF', false);
    const mk = (lab, key, min, max, step, unit) => { const i = h('input', { type: 'range', min, max, step, value: EXP[key] }), o = h('output', { text: EXP[key] + unit }); i.oninput = () => { EXP[key] = +i.value; o.textContent = i.value + unit; }; g.append(h('div', { class: 'row' }, h('label', { text: lab }), o, h('div', { class: 'sl plain' }, i))); };
    mk(tr('Breite'), 'gifW', 160, 1280, 16, ' px'); mk(tr('Bilder/s'), 'gifFps', 5, 30, 1, ''); mk(tr('Dauer'), 'gifDur', 0.5, 12, 0.5, ' s');
    g.append(h('div', { class: 'btns' }, btn(tr('GIF erstellen'), exportGIF)));
    if (!window.DotLabNative) {   /* iPhone: keine Ordnerwahl, also keine Stapelverarbeitung */
      g = group(p, tr('Stapelverarbeitung'), false);
      hint(g, tr('Mehrere Bilder mit den aktuellen Einstellungen verarbeiten. Format, Größe und Dateityp wie oben.'));
      g.append(h('div', { class: 'btns' }, btn(tr('Bilder wählen …'), () => $('#batchFile').click())));
    }
  };
  /* Grenzprüfung für Export: Texturgröße, max. 16384 px, Speicher (Readback + Canvas = 2 × W·H·4 ≤ 512 MB) */
  function exportLimit(W, H) {
    const lim = Math.min(eng.maxTex || 4096, 16384), MEM = 512 * 1024 * 1024;
    const fits = (w, h) => w <= lim && h <= lim && w * h * 8 <= MEM;
    W = Math.round(W); H = Math.round(H);
    if (fits(W, H)) return { ok: true, maxScale: null, reason: '' };
    const r = refSize(); let ms = 0;
    for (let s = Math.min(curScale(), 4); s >= 0.1; s = Math.round((s - 0.1) * 10) / 10) { if (fits(Math.round(r[0] * s), Math.round(r[1] * s))) { ms = s; break; } }
    const reason = tr('Zu groß für die Grafikkarte ({W} × {H} px, Grenze {lim} px bzw. 512 MB)', { W, H, lim }) + (ms >= 1 ? tr(': maximal {ms}× bei diesem Bild', { ms: ms.toFixed(1) }) : tr(': Bildgröße im Rahmen verkleinern'));
    if (printOn()) return { ok: false, maxScale: ms, reason: tr('Zu groß für die Grafikkarte ({W} × {H} px, Grenze {lim} px bzw. 512 MB): Breite oder dpi verringern', { W, H, lim }) };
    return { ok: false, maxScale: ms, reason };
  }
  const exportCheck = k => { const r = refSize(), L = exportLimit(r[0] * k, r[1] * k); if (!L.ok) { toast(L.reason, true); if (window.DotLog) DotLog.add('export', L.reason); } return L.ok; };
  /* Stichprobe (8×8 Raster): komplett RGBA 0 = fehlgeschlagener Render */
  function sampleBlank(rt) {
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
      const x = Math.min(rt.w - 1, Math.floor((i + 0.5) * rt.w / 8)), y = Math.min(rt.h - 1, Math.floor((j + 0.5) * rt.h / 8));
      const p = eng.readRegion(rt, x, y, 1, 1); if (p[0] | p[1] | p[2] | p[3]) return false;
    }
    return true;
  }
  /* Rendert und prüft; wirft bei GL-Fehler oder leerem Ergebnis, obwohl ein 1×-Render Inhalt hat */
  function renderChecked(k, R) {
    const gl = eng.gl; while (gl.getError() !== gl.NO_ERROR) { /* alte Fehler leeren */ }
    const res = renderOffscreen(k, R), err = gl.getError();
    if (err !== gl.NO_ERROR) throw new Error(tr('Grafikfehler 0x{code} beim Rendern ({W} × {H} px) – Größe reduzieren', { code: err.toString(16), W: res.W, H: res.H }));
    if (sampleBlank(res.out)) {
      if (k === 1) return res;
      const ref = renderOffscreen(1, R);
      if (!sampleBlank(ref.out)) throw new Error(tr('Berechnung ergab ein leeres Bild ({W} × {H} px) – Größe reduzieren', { W: res.W, H: res.H }));
    }
    return res;
  }
  /* F6: Ausgabegröße. Faktor: Bildgröße × EXP.scale. Druckgröße: Breite in cm und dpi (print.js), Pixel = cm ÷ 2,54 × dpi. */
  const printOn = () => EXP.mode === 'print' && !!window.DotPrint;
  const curSize = () => { const r = refSize(); return printOn() ? DotPrint.printSize(EXP.cmW, EXP.dpi, r) : { k: EXP.scale, pxW: Math.round(r[0] * EXP.scale), pxH: Math.round(r[1] * EXP.scale) }; };
  const curScale = () => curSize().k;
  const sizeInfo = () => { const z = curSize(), L = exportLimit(z.pxW, z.pxH); return z.pxW + ' × ' + z.pxH + ' px' + (L.ok ? '' : tr(' – über der Grenze')); };
  const paintSizeInfo = el => { el.textContent = sizeInfo(); const z = curSize(); el.style.color = exportLimit(z.pxW, z.pxH).ok ? '' : 'var(--mag)'; };

  /* ================= export implementation ================= */
  let recBtn = null;
  function stamp() { const d = new Date(), z = n => String(n).padStart(2, '0'); return d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate()) + '-' + z(d.getHours()) + z(d.getMinutes()) + z(d.getSeconds()); }
  const baseName = () => 'peppermoth-' + (S.src.kind === 'gen' ? 'gen' : (srcInfo.name || tr('bild'))).replace(/[^\w-]+/g, '_').slice(0, 30) + '-' + stamp();
  function renderOffscreen(k, R, extra) {
    R = R || resolve(animT);
    const ref = refSize();
    const res = eng.render(R, Object.assign({ ref, k, time: animT, frame: frameN, tag: 'x', edSync: edSyncFor(R), overlay: frameOverlay, textOverlay, geo: geoOverlay }, extra || {}));
    return res;
  }
  function rtToCanvas(rt, W, H) {
    const px = eng.read(rt), c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d'), img = x.createImageData(W, H), row = W * 4;
    for (let y = 0; y < H; y++) img.data.set(px.subarray((H - 1 - y) * row, (H - y) * row), y * row);
    x.putImageData(img, 0, 0); return c;
  }
  function freeExportTargets() {
    const gl = eng.gl;
    Object.keys(eng.rts).forEach(k => { if (k[0] === 'x' || k.startsWith('th')) { const r = eng.rts[k]; gl.deleteTexture(r.tex); gl.deleteFramebuffer(r.fb); delete eng.rts[k]; } });
  }
  /* PNG/JPG-Blob aus dem Canvas; im Druckmodus mit dpi im Dateikopf (pHYs bzw. JFIF) */
  async function imageBlob(c) {
    const type = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' }[EXP.fmt];
    const blob = await new Promise(r => c.toBlob(r, type, EXP.q));
    if (!printOn() || !blob || (EXP.fmt !== 'png' && EXP.fmt !== 'jpg')) return blob;
    try {
      const b = new Uint8Array(await blob.arrayBuffer());
      return new Blob([EXP.fmt === 'png' ? DotPrint.pngSetDpi(b, EXP.dpi) : DotPrint.jpegSetDpi(b, EXP.dpi)], { type });
    } catch (e) { console.error(e); return blob; }
  }
  /* I1: Platten einzeln. Je Platte eine PNG (Schwarz auf Weiß, ohne Versatz und Körnung, Passermarken gleich), in der Ausgabegröße von „Bild exportieren“, plus Gesamtbild. */
  async function pngBlob(c) {
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    if (!printOn() || !blob) return blob;
    try { return new Blob([DotPrint.pngSetDpi(new Uint8Array(await blob.arrayBuffer()), EXP.dpi)], { type: 'image/png' }); } catch (e) { console.error(e); return blob; }
  }
  function plateState(R, only) {
    const R2 = clone(R);
    R2.fx = []; delete R2.xfade; R2.layers = (R2.layers || []).filter(L => L.role === 'src'); R2.macro = defaults().macro;
    if (R2.text && R2.text.after) R2.text.on = false;
    delete R2.style.mask; R2.style.sep.only = only;
    return R2;
  }
  async function exportPlates() {
    if (S.style.mode !== 'sep') { toast(tr('Plattenexport gibt es nur im Stil „Separation“.'), true); return; }
    if (window.DotChain && DotChain.isFree(S.graph)) { toast(tr('Die Kette ist verzweigt: Platten gibt es nur mit der Studio-Kette („Zur Studio-Kette zurück“).'), true); return; }
    const z0 = curSize(), n = DotSep.plateCount(S.col.colors.length, S.style.sep.plates);
    if (n < 1) { toast(tr('Keine Platten: die Palette hat keine Farben.'), true); return; }
    if (!exportCheck(z0.k)) return;
    let dir = null;
    if (bridge) { dir = await bridgeCall({ cmd: 'pickFolder' }).then(r => r && r.path).catch(() => null); if (!dir) return; }
    const base = baseName(), names = DotSep.plateFileNames(base, S.col.colors.slice(0, n));
    busy(true, tr('Platte 1 / {n}', { n })); await nextFrame();
    let okN = 0;
    try {
      for (let i = 0; i < n; i++) {
        setBusyText(tr('Platte {i} / {n}', { i: i + 1, n })); await nextFrame();
        const res = renderChecked(z0.k, plateState(resolve(animT), i + 1)), c = rtToCanvas(res.out, res.W, res.H);
        await saveBlob(names[i], await pngBlob(c), dir); okN++;
        freeExportTargets();
      }
      setBusyText(tr('Gesamtbild')); await nextFrame();
      const res = renderChecked(z0.k), c = rtToCanvas(res.out, res.W, res.H);
      await saveBlob(base + '-gesamt.png', await pngBlob(c), dir);
      toast(dir ? tr('{n} Platten + Gesamtbild gespeichert in {dir}', { n, dir }) : tr('{n} Platten + Gesamtbild gespeichert', { n }));
    } catch (e) { console.error(e); toast(tr('Plattenexport fehlgeschlagen ({ok} von {n}): {m}', { ok: okN, n, m: e.message }), true); if (window.DotLog) DotLog.add('export', e.message); }
    freeExportTargets(); busy(false); dirty = true;
  }
  async function exportPDF() {
    const z0 = curSize(); if (!exportCheck(z0.k)) return;
    busy(true, tr('Erzeuge PDF …'));
    await nextFrame();
    try {
      const res = renderChecked(z0.k), c = rtToCanvas(res.out, res.W, res.H), w = document.createElement('canvas'); w.width = res.W; w.height = res.H;
      const x = w.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, res.W, res.H); x.drawImage(c, 0, 0);   // JPEG kennt keine Transparenz: Papier weiß
      const jpg = new Uint8Array(await (await new Promise(r => w.toBlob(r, 'image/jpeg', Math.max(EXP.q, 0.9)))).arrayBuffer());
      const r = refSize(), cmW = printOn() ? EXP.cmW : DotPrint.pxToCm(res.W, EXP.dpi), cmH = printOn() ? EXP.cmW * r[1] / r[0] : DotPrint.pxToCm(res.H, EXP.dpi);
      const pdf = DotPrint.pdfFromJpeg(jpg, res.W, res.H, DotPrint.cmToPt(cmW), DotPrint.cmToPt(cmH));
      await saveBlob(baseName() + '.pdf', new Blob([pdf], { type: 'application/pdf' }));
      toast(tr('PDF {w} × {h} cm gespeichert', { w: (Math.round(cmW * 10) / 10), h: (Math.round(cmH * 10) / 10) }));
    } catch (e) { console.error(e); toast(tr('PDF fehlgeschlagen: {m}', { m: e.message }), true); if (window.DotLog) DotLog.add('export', e.message); }
    freeExportTargets(); busy(false); dirty = true;
  }
  async function exportImage() {
    if (!exportCheck(curScale())) return;
    if (window.DotAlpha && !DotAlpha.check({ EXP, eng, R: resolve(animT), toast: (m, err) => toast(m, err) })) return;   /* Stufe 12 G, M21 */
    busy(true, tr('Rendere Bild …'));
    await nextFrame();
    try {
      const k = curScale(), res = renderChecked(k), c = rtToCanvas(res.out, res.W, res.H);
      if (window.DotAlpha) DotAlpha.apply({ canvas: c, res, EXP, eng, R: resolve(animT), k });   /* Stufe 12 G, M21: Alpha aus der Maske */
      const blob = await imageBlob(c);
      await saveBlob(baseName() + '.' + EXP.fmt, blob);
    } catch (e) { console.error(e); toast(tr('Export fehlgeschlagen: {m}', { m: e.message }), true); if (window.DotLog) DotLog.add('export', e.message); }
    freeExportTargets(); busy(false); dirty = true;
  }
  function readAdjusted() {
    const res = renderOffscreen(1), img = rtToCanvas(eng.rts.xa1 && res ? findImgRT() : res.out, res.W, res.H);
    return { canvas: img, W: res.W, H: res.H, res };
  }
  function findImgRT() { // the adjusted image is in xa1 or xa2 (whichever was last written); re-render style none to be safe
    return eng.rts.xa1;
  }
  /* I7: Umriss der eigenen Punktform fuer SVG (nur bei Form 'custom') */
  const customLoops = t => (t.shape === 'custom' && window.DotCustom ? DotCustom.traceLoops(DotCustom.shapeBytes(t.custom)) : null);
  const MIX_NOTE = tr('Die aktive Mischung ist in SVG, TXT und HTML nur teilweise enthalten, ganz sehen sie PNG und Video.');   /* Stufe 14 D2A (T2-04): diese Wege rechnen das Bild unter dem Stil (mit Mischung), nicht aber die gemischten Stile */
  const mixOn = () => !!(S.mix && (S.mix.amt > 0 || S.mix.era || (S.mix.n && S.mix.n.on)));   /* Stufe 14 A1b/B1-09: die Mischung rechnet nur die Bildwege (PNG, Video); SVG und Text zeigen sie nicht vollstaendig */
  async function exportSVG() {
    const R = resolve(animT), m = R.style.mode;
    busy(true, tr('Erzeuge SVG …')); await nextFrame();
    try {
      let svg, count;
      if (m === 'halftone') {
        // render the adjusted image without stylisation to sample dot sizes on the CPU
        const R2 = clone(R); R2.style.mode = 'none'; R2.style.px = 1; R2.fx = [];
        const res = renderOffscreen(1, R2), cv = rtToCanvas(res.out, res.W, res.H);
        const d = cv.getContext('2d').getImageData(0, 0, res.W, res.H).data, W = res.W, H = res.H, t = R.style.ht;
        const scale = t.dot * 1.25;
        const head = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '">';
        if (t.mode === 'cmyk') {
          let s = head + '<rect width="' + W + '" height="' + H + '" fill="' + t.paper + '"/>'; count = 0;
          [['y', t.angY, t.inkY], ['c', t.angC, t.inkC], ['m', t.angM, t.inkM], ['k', t.angK, t.inkK]].forEach(ch => {
            const dots = C.halftoneChannel(d, W, H, { outW: W, outH: H, cell: t.cell, angle: ch[1], sel: ch[0] });
            const part = C.svgDots(dots, { shape: svgShape(t.shape), loops: customLoops(t), cell: t.cell, scale, angle: ch[1], ink: ch[2], paper: 'none', colored: false, W, H });
            s += '<g style="mix-blend-mode:multiply">' + part.svg.replace(/^<svg[^>]*>/, '').replace(/<rect[^>]*\/>/, '').replace(/<\/svg>$/, '') + '</g>'; count += part.count;
          });
          svg = s + '</svg>';
        } else {
          const dots = C.halftoneChannel(d, W, H, { outW: W, outH: H, cell: t.cell, angle: t.angle, sel: 'lum', invert: t.invert });
          const r = C.svgDots(dots, { shape: svgShape(t.shape), loops: customLoops(t), cell: t.cell, scale, angle: t.angle, ink: t.ink, paper: t.paper, colored: t.mode === 'color', W, H });
          svg = r.svg; count = r.count;
        }
      } else if (m === 'raster' || m === 'ed') {
        const res = renderOffscreen(1, R), px = Math.max(1, Math.round(R.style.px));
        const full = rtToCanvas(res.out, res.W, res.H), LW = Math.ceil(res.W / px), LH = Math.ceil(res.H / px);
        const c = document.createElement('canvas'); c.width = LW; c.height = LH; const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
        x.drawImage(full, 0, 0, LW * px, LH * px, 0, 0, LW, LH);
        const r = C.svgBitmap(x.getImageData(0, 0, LW, LH).data, LW, LH, { scale: px }); svg = r.svg; count = r.count;
      } else if (m === 'contour' && window.DotSvgMore) {   // F6: Marching Squares auf der CPU, Pfade
        const R2 = clone(R); R2.style.mode = 'none'; R2.style.px = 1; R2.fx = [];
        const res = renderOffscreen(1, R2), cv = rtToCanvas(res.out, res.W, res.H), c = R.style.contour;
        const r = DotSvgMore.contourSvg(cv.getContext('2d').getImageData(0, 0, res.W, res.H).data, res.W, res.H, Object.assign({ time: animT }, c)); svg = r.svg; count = r.count;
      } else if (m === 'ascii' && window.DotSvgMore) {   // F6: Text je Zeile, Zeichen wie im TXT-Export
        const gr = await asciiGrid(R), a = R.style.ascii, hx = v => (v < 16 ? '0' : '') + v.toString(16);
        const colors = a.color === 'fg' ? null : gr.lines.map((l, y) => Array.from({ length: gr.cols }, (_, xx) => { const i = (y * gr.cols + xx) * 4; return '#' + hx(gr.d[i] >> 4 << 4 | 8) + hx(gr.d[i + 1] >> 4 << 4 | 8) + hx(gr.d[i + 2] >> 4 << 4 | 8); }));
        const font = D.FONTS[a.font === 'auto' ? (D.CHARSETS.find(c => c[0] === a.set) || D.CHARSETS[0])[3] : a.font] || D.FONTS.mono;
        const r = DotSvgMore.asciiSvg({ lines: gr.lines, colors, cell: a.cell, W: gr.W, H: gr.H, fg: a.fg, bg: a.bg, font }); svg = r.svg; count = r.count;
      } else { busy(false); toast(tr('SVG gibt es für Halftone, Raster, Diffusion, Linien und ASCII.'), true); return; }
      if (count > 400000 && !confirm(tr('Das SVG hat {n} Elemente. Trotzdem speichern?', { n: count.toLocaleString(I18n.lang) }))) { busy(false); return; }
      await saveBlob(baseName() + '.svg', new Blob([svg], { type: 'image/svg+xml' }));
      toast(tr('SVG mit {n} Elementen gespeichert', { n: count.toLocaleString(I18n.lang) }) + (mixOn() ? tr(' – die Mischung ist nur teilweise enthalten, ganz sehen sie PNG und Video') : ''));
    } catch (e) { console.error(e); toast(tr('SVG fehlgeschlagen: {m}', { m: e.message }), true); }
    freeExportTargets(); busy(false); dirty = true;
  }
  const svgShape = s => ({ circle: 'circle', square: 'square', diamond: 'diamond', line: 'line', ellipse: 'ellipse', cross: 'cross', custom: window.DotCustom ? 'custom' : 'circle' }[s] || 'circle');
  /* Zeichenraster des ASCII-Stils (für TXT und SVG): Zeilen in voller Breite, Pixel der verkleinerten Zeichenzellen (d) */
  async function asciiGrid(R) {
    const R2 = clone(R); R2.style.mode = 'none'; R2.style.px = 1; R2.fx = [];
    const res = renderOffscreen(1, R2), cv = rtToCanvas(res.out, res.W, res.H), W = res.W, H = res.H, a = R.style.ascii;
    const cols = Math.ceil(W / a.cell), rows = Math.ceil(H / a.cell);
    const sm = document.createElement('canvas'); sm.width = cols; sm.height = rows; const x = sm.getContext('2d'); x.drawImage(cv, 0, 0, cols, rows);
    const d = x.getImageData(0, 0, cols, rows).data, ramp = atlasRamp, n = ramp.length, lines = [];
    const L = (cx, cy) => { cx = clamp(cx, 0, cols - 1); cy = clamp(cy, 0, rows - 1); const i = (cy * cols + cx) * 4; return (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255; };
    let edI = null;
    if (a.render === 'diffuse' && a.diffuse > 0 && atlasDens && atlasDens.length === n) {
      const mx = Math.max(1e-6, atlasDens[n - 1]), dn = atlasDens.map(v => v / mx), lu = new Float32Array(cols * rows);
      for (let y = 0; y < rows; y++) for (let xx = 0; xx < cols; xx++) { let l = L(xx, y); if (a.invert) l = 1 - l; lu[y * cols + xx] = Math.pow(l, a.gamma); }
      edI = DotAsciiED(lu, cols, rows, dn, a.diffuse);
    }
    for (let y = 0; y < rows; y++) {
      let line = '';
      for (let xx = 0; xx < cols; xx++) {
        let l = L(xx, y); if (a.invert) l = 1 - l; l = Math.pow(l, a.gamma);
        let idx = edI ? edI[y * cols + xx] : Math.floor(Math.min(l, 0.9999) * n); idx = (idx + Math.floor(a.offset)) % n;
        let ch = ramp[idx];
        if (a.edges) {
          const gx = L(xx + 1, y) - L(xx - 1, y), gy = L(xx, y - 1) - L(xx, y + 1);
          if (Math.hypot(gx, gy) > a.edgeThr) { let an = Math.atan2(gy, gx) + Math.PI / 2; an = ((an % Math.PI) + Math.PI) % Math.PI; ch = ['-', '/', '|', '\\'][Math.round(an / (Math.PI / 4)) % 4]; }
        }
        line += ch;
      }
      lines.push(line);
    }
    return { lines, cols, rows, W, H, d };
  }
  async function exportTXT() {
    const R = resolve(animT);
    if (R.style.mode !== 'ascii') { toast(tr('TXT-Export gibt es nur im ASCII-Stil.'), true); return; }
    busy(true, tr('Erzeuge Text …')); await nextFrame();
    try {
      const lines = (await asciiGrid(R)).lines.map(l => l.replace(/\s+$/, ''));
      await saveBlob(baseName() + '.txt', new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }));
      if (mixOn()) toast(tr('Text gespeichert – die Mischung ist nur teilweise enthalten, ganz sehen sie PNG und Video'));
    } catch (e) { console.error(e); toast(tr('TXT fehlgeschlagen: {m}', { m: e.message }), true); }
    freeExportTargets(); busy(false); dirty = true;
  }
  /* Stufe 9 D: ASCII als farbiges HTML (makeattrgl.js: gleiche Zeichenwahl je Zelle wie im Shader; gilt fuer jede Quelle) */
  async function exportHTML() {
    const R = resolve(animT);
    if (R.style.mode !== 'ascii' || !window.DotMakeAttr || !DotMakeAttr.exportGrid) { toast(tr('HTML-Export gibt es nur im ASCII-Stil.'), true); return; }
    busy(true, tr('Erzeuge HTML …')); await nextFrame();
    try {
      const r = DotMakeAttr.exportGrid(eng, R, atlasRamp, extra => renderOffscreen(1, R, extra), { title: baseName() });
      await saveBlob(baseName() + '.html', new Blob([r.html], { type: 'text/html;charset=utf-8' }));
      toast(tr('HTML gespeichert · {c} × {r} Zeichen', { c: r.cols, r: r.rows }) + (mixOn() ? tr(' – die Mischung ist nur teilweise enthalten, ganz sehen sie PNG und Video') : ''));
    } catch (e) { console.error(e); toast(tr('HTML fehlgeschlagen: {m}', { m: e.message }), true); }
    freeExportTargets(); busy(false); dirty = true;
  }
  function pickMime() {
    const want = EXP.vfmt;
    const mp4 = ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1', 'video/mp4'], webm = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    const list = want === 'webm' ? webm : want === 'mp4' ? mp4.concat(webm) : mp4.concat(webm);
    return list.find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
  }
  function startRecorder(onDone) {
    if (!window.MediaRecorder) { toast(tr('Videoaufnahme wird hier nicht unterstützt.'), true); return null; }
    const mime = pickMime(), stream = out.captureStream(60), chunks = [];
    /* Stufe 14 A1b/T1-04: bei stehendem Bild liefert captureStream keine Bilder (leere Datei); ein Takt zeichnet die Buehne neu (ohne Verlaufseintrag) und fordert ein Bild an */
    const vt = stream.getVideoTracks()[0], tick = vt && vt.requestFrame ? setInterval(() => { dirty = true; try { vt.requestFrame(); } catch (e) { /* Spur schon beendet */ } }, 100) : 0;
    if (AU.active && AU.dest && EXP.audio) AU.dest.stream.getAudioTracks().forEach(t => stream.addTrack(t));
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 16e6 } : { videoBitsPerSecond: 16e6 });
    rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = async () => {
      const ext = (rec.mimeType || mime).includes('mp4') ? 'mp4' : 'webm';
      clearInterval(tick); recorder = null; refreshRecUi();
      if (!chunks.some(c => c.size)) { toast(tr('Die Aufnahme ist leer geblieben, es wurde nichts gespeichert.'), true); if (onDone) onDone(); return; }
      await saveBlob(baseName() + '.' + ext, new Blob(chunks, { type: ext === 'mp4' ? 'video/mp4' : 'video/webm' }));
      if (onDone) onDone();
    };
    rec.start(250); recorder = rec; refreshRecUi();
    return rec;
  }
  /* Stufe 14 A1b/B1-10: Laufzeit im Knopf ("Stopp 0:03") */
  let recT0 = 0, recTimer = 0;
  const recTime = () => { const t = Math.floor((performance.now() - recT0) / 1000); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
  function refreshRecUi() {
    document.body.classList.toggle('recording', !!recorder);
    if (recorder && !recTimer) { recT0 = performance.now(); recTimer = setInterval(refreshRecUi, 500); } else if (!recorder && recTimer) { clearInterval(recTimer); recTimer = 0; }
    if (recBtn) { recBtn.firstChild.textContent = recorder ? tr('Stopp {t}', { t: recTime() }) : tr('Live aufnehmen'); recBtn.title = recorder ? tr('Aufnahme beenden und speichern') : ''; recBtn.classList.toggle('rec', !!recorder); }
  }
  function toggleRec() { if (recorder) { recorder.stop(); return; } if (startRecorder()) toast(tr('Aufnahme läuft …')); }
  const exactOn = () => !!(window.DotVideoExport && EXP.exact && EXP.exactOk && EXP.vfmt !== 'mp4');
  function recordLoop() {
    if (recorder) return;
    const dur = S.anim.loop > 0 ? S.anim.loop : S.keys && Object.keys(S.keys).length ? (S.anim.kdur || 8) : 4;
    if (exactOn()) { exportVideoExact(dur); return; }
    animT = 0; frameN = 0; S.anim.play = true; updateTransport(); eng.fluidReset();
    const rec = startRecorder(); if (!rec) return;
    toast(tr('Nehme {dur} s Schleife auf …', { dur }));
    setTimeout(() => { if (rec.state === 'recording') rec.stop(); }, dur * 1000 / Math.max(0.05, S.anim.speed) + 120);
  }
  // one seamless loop period of a clip (what a GIF / loop recording should contain)
  function clipPeriod(cfg, dur) {
    const ls = DotMedia.loopState(cfg, dur, 0), len = ls.outP - ls.inP, sp = cfg.speed || 1;
    if (cfg.loop === 'xfade') return Math.max(0.1, len - Math.min(cfg.fade || 0.5, len * 0.5)) / sp;
    if (cfg.loop === 'boomerang') return 2 * len / sp;
    return len / sp;
  }
  /* Stufe 12 D (M26): eine Schleifendauer als PNG-Folge (ZIP, bild_0001.png ...) auf derselben bildgenauen Schleife wie das Video */
  function recordPngSeq() {
    if (recorder || busyExport) return;
    if (!window.DotVideoExport) { toast(tr('Bildgenauer Export ist nicht geladen.'), true); return; }
    exportVideoExact(S.anim.loop > 0 ? S.anim.loop : S.keys && Object.keys(S.keys).length ? (S.anim.kdur || 8) : 4, { format: 'png' });
  }
  function recordFullVideo() {
    if (recorder || S.src.kind !== 'video' || !mainClip) return;
    const dur = clipPeriod(S.vloop, mainClip.duration);
    if (exactOn()) { exportVideoExact(dur); return; }
    mainClip.restart(); S.anim.play = true; if (mainClip.play) mainClip.play(true); updateTransport();
    const rec = startRecorder(); if (!rec) return;
    setTimeout(() => { if (rec.state === 'recording') rec.stop(); }, dur * 1000 + 120);
    toast(tr('Berechne eine Schleife in Echtzeit ({dur} s) …', { dur: dur.toFixed(1) }));
  }
  async function exportGIF() { return exportGIFWith({}); }
  /* Stufe 12 D: opt (Showreel): frames, fps, label, name, save (false = nicht speichern), groups (Abschnitt je Bild: eigene Farbtabelle je Abschnitt), delays (1/100 s je Bild),
     resolveAt(i, t) vor jedem Bild, onProgress(i, n), beforeSave(). Gibt die GIF-Bytes zurueck (null bei Abbruch oder Fehler). */
  async function exportGIFWith(opt) {
    if (opt.resolveAt && (busyExport || recorder)) return null;
    const vidLoop = S.src.kind === 'video' && mainClip ? Math.min(12, clipPeriod(S.vloop, mainClip.duration)) : 0;
    const fps = opt.fps || EXP.gifFps, dur = S.anim.loop > 0 ? S.anim.loop : S.keys && Object.keys(S.keys).length ? (S.anim.kdur || 8) : vidLoop || EXP.gifDur, frames = opt.frames > 0 ? opt.frames | 0 : Math.max(1, Math.round(fps * dur));
    const ref = refSize(), k = Math.min(1, EXP.gifW / ref[0]), lab = (opt.label ? opt.label + ' ' : '') + 'GIF', ac = new AbortController();
    busy(true, tr('{lab}: Bild 0 / {n}', { lab, n: frames }), () => ac.abort()); await nextFrame();
    const wasPlay = S.anim.play, t0 = animT, isVid = S.src.kind === 'video' && !!mainClip;
    if (opt.resolveAt) { S.anim.play = false; eng.fluidReset(); }
    const raw = []; let W = 0, H = 0, bytes = null;
    const aborted = () => { if (!ac.signal.aborted) return; const e = new Error('Export abgebrochen'); e.name = 'AbortError'; throw e; };
    /* Farbtabelle fuer eine Gruppe von Bildern: genau, wenn hoechstens 256 Farben vorkommen, sonst Median-Schnitt ueber Stichproben */
    const gifPalette = fr => {
      const seen = new Map(); let exact = true;
      for (const f of fr) { for (let i = 0; i < f.length; i += 4) { const key = (f[i] << 16) | (f[i + 1] << 8) | f[i + 2]; if (!seen.has(key)) { seen.set(key, seen.size); if (seen.size > 256) { exact = false; break; } } } if (!exact) break; }
      let pal, lookup;
      if (exact) { pal = []; seen.forEach((v, key) => { pal[v] = [key >> 16 & 255, key >> 8 & 255, key & 255]; }); lookup = (r, g, b) => seen.get((r << 16) | (g << 8) | b); }
      else {
        const sample = new Uint8ClampedArray(Math.min(fr.length, 8) * 4096 * 4); let o2 = 0;
        for (let fi = 0; fi < Math.min(fr.length, 8); fi++) { const f = fr[Math.floor(fi * fr.length / Math.min(fr.length, 8))]; for (let s = 0; s < 4096; s++) { const i = Math.floor(Math.random() * (f.length / 4)) * 4; sample[o2++] = f[i]; sample[o2++] = f[i + 1]; sample[o2++] = f[i + 2]; sample[o2++] = 255; } }
        pal = C.extractPalette(sample, 255, 'median').map(hx => C.hexToRgb(hx));
        const cache = new Map();
        lookup = (r, g, b) => { const key = (r << 16) | (g << 8) | b; let v = cache.get(key); if (v !== undefined) return v; let bd = 1e9; v = 0; for (let j = 0; j < pal.length; j++) { const dr = r - pal[j][0], dg = g - pal[j][1], db = b - pal[j][2], dd = dr * dr * 3 + dg * dg * 4 + db * db * 2; if (dd < bd) { bd = dd; v = j; } } cache.set(key, v); return v; };
      }
      return { pal, lookup };
    };
    try {
      for (let i = 0; i < frames; i++) {
        aborted();
        const t = i / fps;
        if (opt.resolveAt) opt.resolveAt(i, t);
        if (isVid) { const fr = await mainClip.renderAt(t); eng.setSource(fr.a, fr.w, fr.h); eng.setSource2(fr.b, fr.mix); }
        await mediaAt(t);
        animT = t0 + t;
        const R = resolve(animT);
        const res = eng.render(R, { ref, k, time: animT, frame: i, tag: 'x', edSync: edSyncFor(R), noFluid: false, overlay: frameOverlay, textOverlay, geo: geoOverlay });
        W = res.W; H = res.H;
        const px = eng.read(res.out), fr = new Uint8Array(W * H * 4), row = W * 4;
        for (let y = 0; y < H; y++) fr.set(px.subarray((H - 1 - y) * row, (H - y) * row), y * row);
        raw.push(fr);
        if (opt.onProgress) opt.onProgress(i + 1, frames);
        if (i % 3 === 0) { setBusyText(tr('{lab}: Bild {i} / {n}', { lab, i: i + 1, n: frames })); await nextFrame(); }
      }
      aborted(); setBusyText(tr('{lab}: Farben …', { lab })); await nextFrame();
      const gmap = new Map();
      raw.forEach((f, i) => { const g = opt.groups ? opt.groups[i] : 0; if (!gmap.has(g)) gmap.set(g, []); gmap.get(g).push(i); });
      const idx = new Array(raw.length), pals = gmap.size > 1 ? new Array(raw.length) : null; let pal0 = null;
      for (const ids of gmap.values()) {
        aborted();
        const P = gifPalette(ids.map(i => raw[i])); if (!pal0) pal0 = P.pal;
        ids.forEach(i => { const f = raw[i], o3 = new Uint8Array(W * H); for (let q = 0, j = 0; q < f.length; q += 4, j++) o3[j] = P.lookup(f[q], f[q + 1], f[q + 2]); idx[i] = o3; if (pals) pals[i] = P.pal; });
      }
      setBusyText(tr('{lab}: Kodieren …', { lab })); await nextFrame();
      bytes = DotGif.encode(W, H, idx, pal0, opt.delays || Math.round(100 / fps), pals ? { palettes: pals } : undefined);
      if (opt.save !== false) {
        if (opt.beforeSave) opt.beforeSave();
        await saveBlob((opt.name ? 'peppermoth-' + opt.name + '-' + stamp() : baseName()) + '.gif', new Blob([bytes], { type: 'image/gif' }));
        toast(tr('GIF gespeichert ({W}×{H}, {n} Bilder, {kb} KB)', { W, H, n: frames, kb: Math.round(bytes.length / 1024) }));
      }
    } catch (e) {
      bytes = null;
      if (e && e.name === 'AbortError') toast(tr('GIF-Export abgebrochen'));
      else { console.error(e); toast(tr('GIF fehlgeschlagen: {m}', { m: e.message }), true); }
    }
    animT = t0; if (isVid) { mainClip.resume(); if (mainClip.play) mainClip.play(wasPlay); } mediaResume();
    freeExportTargets(); busy(false); dirty = true;
    return bytes;
  }
  /* F10: bildgenauer Video-Export (WebM). Bild i hat die Zeit i/fps; Quelle (Video), Ebenen-Clips und Animation werden genau auf diese Zeit gesetzt.
     Die Dauer der Datei haengt damit nicht von der Rechenleistung ab. Abbrechen ueber die Schaltflaeche im Hinweis. Gibt den Blob zurueck (opt.save = false: nicht speichern). */
  if (window.DotVideoExport) DotVideoExport.supported().then(s => { EXP.exactOk = !!s.ok; EXP.exactWhy = s.reason || ''; if (!EXP.exactSet) EXP.exact = !!s.ok; if (s.ok) { const c = document.getElementById('expExact'); if (c) { c.disabled = false; c.checked = EXP.exact; } } }).catch(() => { /* bleibt aus */ });
  async function exportVideoExact(dur, opt) {
    opt = opt || {};   /* Stufe 12 D: format 'png' (PNG-Folge als ZIP statt WebM), frames, label, name, save, resolveAt(i, t), onProgress(i, n), beforeSave() */
    const VE = window.DotVideoExport; if (!VE) { toast(tr('Bildgenauer Export ist nicht geladen.'), true); return null; }
    if (busyExport || recorder) return null;
    const ref = refSize(), P = VE.plan(dur, opt.fps || EXP.vfps, ref, EXP.scale, 2560), { fps, k, W, H } = P, frames = opt.frames > 0 ? opt.frames | 0 : P.frames;
    const png = opt.format === 'png', lab = (opt.label ? opt.label + ' ' : '') + (png ? tr('PNG-Folge') : 'Video');
    if (!exportCheck(k)) return null;
    const ac = new AbortController();
    busy(true, tr('{lab}: Bild 0 / {n}', { lab, n: frames }), () => ac.abort()); await nextFrame();
    maskSync();
    const wasPlay = S.anim.play, t0 = animT, isVid = S.src.kind === 'video' && !!mainClip;
    S.anim.play = false; eng.fluidReset();
    let blob = null;
    try {
      blob = await (png ? VE.encodePngZip : VE.encode).call(VE, { width: W, height: H, fps, frames, bitrate: Math.round(W * H * fps * 0.2), signal: ac.signal, onProgress: opt.onProgress,
        renderFrame: async (i, t) => {
          if (opt.resolveAt) opt.resolveAt(i, t);
          if (isVid) { const fr = await mainClip.renderAt(t); eng.setSource(fr.a, fr.w, fr.h); eng.setSource2(fr.b, fr.mix); }
          await mediaAt(t);
          animT = t0 + t;
          const R = resolve(animT);
          const res = eng.render(R, { ref, k, time: animT, frame: i, tag: 'x', edSync: edSyncFor(R), noFluid: false, overlay: frameOverlay, textOverlay, geo: geoOverlay });
          const cv = rtToCanvas(res.out, res.W, res.H);
          if (i % 5 === 0) { setBusyText(tr('{lab}: Bild {i} / {n}', { lab, i: i + 1, n: frames })); await nextFrame(); }
          return cv;
        } });
      if (opt.save !== false) {
        if (opt.beforeSave) opt.beforeSave();
        setBusyText(tr('{lab}: Speichern …', { lab })); await nextFrame();
        await saveBlob((opt.name ? 'peppermoth-' + opt.name + '-' + stamp() : baseName()) + (png ? '.zip' : '.webm'), blob);
        toast(tr('{lab} gespeichert ({W}×{H}, {n} Bilder, {fps} Bilder/s, {kb} KB)', { lab, W, H, n: frames, fps, kb: Math.round(blob.size / 1024) }));
      }
    } catch (e) {
      blob = null;
      if (e && e.name === 'AbortError') toast(png ? tr('PNG-Folge abgebrochen') : tr('Video-Export abgebrochen'));
      else { console.error(e); toast(tr('{what} fehlgeschlagen: {m}', { what: (png ? tr('PNG-Folge') : 'Video'), m: e.message }), true); }
    }
    animT = t0; S.anim.play = wasPlay; if (isVid) { mainClip.resume(); if (mainClip.play) mainClip.play(wasPlay); } mediaResume(); updateTransport();
    freeExportTargets(); busy(false); dirty = true;
    return blob;
  }
  async function runBatch(files) {
    files = Array.from(files).filter(f => f.type.startsWith('image/'));
    if (!files.length) return;
    let dir = null;
    if (bridge) { dir = await bridgeCall({ cmd: 'pickFolder' }).then(r => r && r.path).catch(() => null); if (!dir) return; }
    const keep = { el: srcInfo.el, w: srcInfo.w, h: srcInfo.h, name: srcInfo.name, subject: srcInfo.subject, kind: S.src.kind, ox: S.frame.ox, oy: S.frame.oy };
    busy(true, tr('Stapel 0 / {n}', { n: files.length })); await nextFrame();
    let okN = 0;
    for (let i = 0; i < files.length; i++) {
      try {
        const im = await loadImg(files[i]);
        const f = fitImage(im, im.naturalWidth, im.naturalHeight);
        srcInfo = { w: f.w, h: f.h, name: files[i].name.replace(/\.[^.]+$/, ''), el: f.el, kind: 'image' };
        S.src.kind = 'image'; eng.setSource(f.el, f.w, f.h);
        if (S.frame.autoCenter) autoCenter(true);
        if (!exportCheck(curScale())) throw new Error('Größe über der Grenze: ' + files[i].name);
        const res = renderChecked(curScale()), c = rtToCanvas(res.out, res.W, res.H);
        const blob = await imageBlob(c);
        await saveBlob(srcInfo.name + '-peppermoth.' + EXP.fmt, blob, dir);
        okN++;
      } catch (e) { console.error(e); }
      setBusyText(tr('Stapel {i} / {n}', { i: i + 1, n: files.length })); await nextFrame();
    }
    srcInfo = { w: keep.w, h: keep.h, name: keep.name, el: keep.el, kind: keep.kind, subject: keep.subject };
    S.src.kind = keep.kind; S.frame.ox = keep.ox; S.frame.oy = keep.oy;
    if (keep.el && keep.kind === 'image') eng.setSource(keep.el, keep.w, keep.h);
    freeExportTargets(); busy(false); invalidate();
    toast(dir ? tr('{ok} von {n} Bildern verarbeitet in {dir}', { ok: okN, n: files.length, dir }) : tr('{ok} von {n} Bildern verarbeitet', { ok: okN, n: files.length }));
  }
  const loadImg = f => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(f); });

  /* artwork frame overlay (canvas drawn on top in the "Werkrahmen" effect) */
  let ovCache = { key: '', cv: null };
  function frameOverlay(W, H, k, p, m) {
    const key = [W, H, k, p.ink, p.marks, p.info, m, S.style.mode, srcInfo.name].join('|');
    if (ovCache.key === key) return ovCache.cv;
    const c = ovCache.cv && ovCache.cv.width === W && ovCache.cv.height === H ? ovCache.cv : document.createElement('canvas');
    c.width = W; c.height = H; const x = c.getContext('2d'); x.clearRect(0, 0, W, H);
    x.strokeStyle = x.fillStyle = p.ink; x.lineWidth = Math.max(1, 1.2 * k);
    const L = m * 0.5;
    if (p.marks && m > 6) {
      [[m, m], [W - m, m], [m, H - m], [W - m, H - m]].forEach(([cx, cy]) => {
        x.beginPath(); x.moveTo(cx - L * (cx < W / 2 ? 1.6 : -0.2), cy); x.lineTo(cx + L * (cx < W / 2 ? -0.2 : 1.6) * -1 + (cx < W / 2 ? 0 : 0), cy); x.stroke();
        x.beginPath(); x.moveTo(cx, cy - L * (cy < H / 2 ? 1.6 : -0.2)); x.lineTo(cx, cy + (cy < H / 2 ? 0.2 : -0.2) * L); x.stroke();
      });
      const r = Math.min(m * 0.22, 14 * k);
      [[W / 2, m / 2], [W / 2, H - m / 2]].forEach(([cx, cy]) => { x.beginPath(); x.arc(cx, cy, r, 0, 7); x.stroke(); x.beginPath(); x.moveTo(cx - r * 1.6, cy); x.lineTo(cx + r * 1.6, cy); x.moveTo(cx, cy - r * 1.6); x.lineTo(cx, cy + r * 1.6); x.stroke(); });
      const bw = Math.min(m * 0.5, 22 * k), cols = ['#00aeef', '#ec008c', '#fff200', '#141210'];
      cols.forEach((cc, i) => { x.fillStyle = cc; x.fillRect(W - m - (4 - i) * bw, H - m * 0.72, bw, m * 0.32); });
      x.fillStyle = p.ink;
    }
    if (p.info && m > 10) {
      const fs = Math.max(7, Math.min(m * 0.26, 13 * k));
      x.font = '700 ' + fs + 'px "Peppermoth Mono", monospace'; x.textBaseline = 'middle';
      const mode = { raster: tr('RASTER') + '/' + S.style.algo.toUpperCase(), ed: 'DIFFUSION/' + S.style.ed.kernel.toUpperCase(), halftone: 'HALFTONE/' + S.style.ht.mode.toUpperCase(), ascii: 'ASCII/' + S.style.ascii.set.toUpperCase(), mosaic: tr('MOSAIK'), none: tr('BILD'), contour: tr('LINIEN'), shapes: tr('FORMWANDLER'), sep: 'SEPARATION/' + (window.DotSep ? DotSep.plateCount(S.col.colors.length, S.style.sep.plates) : 0) }[S.style.mode] || '';
      x.fillText(S.src.kind === 'gen' ? 'GENERATOR' : (srcInfo.name || '').toUpperCase(), m, m / 2);
      const r1 = mode + ' · ' + Math.round(W / k) + '×' + Math.round(H / k);
      x.fillText(r1, W - m - x.measureText(r1).width, m / 2);
      x.fillText(new Date().toLocaleDateString(I18n.lang === 'de' ? 'de-DE' : 'en-US') + tr(' · NR. ') + String(srcVersion).padStart(3, '0'), m, H - m / 2);
    }
    ovCache = { key, cv: c };
    return c;
  }

  /* ================= saving (browser or desktop bridge) ================= */
  const bridge = window.chrome && window.chrome.webview ? window.chrome.webview : null;
  let bridgeId = 0; const bridgeWait = {};
  if (bridge) bridge.addEventListener('message', e => { const m = e.data; if (m && bridgeWait[m.id]) { bridgeWait[m.id](m); delete bridgeWait[m.id]; } });
  if (bridge) { try { bridge.postMessage({ cmd: 'lang', lang: I18n.lang }); } catch (e) { /* ignore */ } }   /* Stufe 15 B5: Exe (Tray, Dialoge, Meldungen) folgt der gewaehlten Sprache */
  function bridgeTimeout(msg) {
    const c = msg.cmd;
    if (c === 'pickFolder' || c === 'saveBegin' || (c === 'save' && !msg.dir)) return 0;
    if (c === 'wallpaperStart') return 600000;
    if (c === 'saveAppend' || c === 'setStatic') return 120000;
    return 30000;
  }
  /* Wartet auf Antwort der Desktop-App; löst bei Ablauf mit {ok:false,error} auf (kein reject). ms 0 = ohne Zeitgrenze. */
  function bridgeWaitFor(id, cmd, ms, start) {
    return new Promise(res => {
      let timer = 0;
      const arm = () => {
        clearTimeout(timer);
        if (ms > 0) timer = setTimeout(() => {
          delete bridgeWait[id];
          const error = tr('Zeitüberschreitung: Desktop-App antwortet nicht ({cmd})', { cmd });
          window.DotLog && DotLog.add('bridge', error);
          res({ ok: false, error });
        }, ms);
      };
      bridgeWait[id] = m => { clearTimeout(timer); res(m); };
      bridgeWait[id].beat = arm;
      arm();
      try { start(); } catch (e) { clearTimeout(timer); delete bridgeWait[id]; res({ ok: false, error: tr('Senden an die Desktop-App fehlgeschlagen') }); }
    });
  }
  function bridgeCall(msg, ms) {
    msg.id = ++bridgeId;
    return bridgeWaitFor(msg.id, msg.cmd, ms === undefined ? bridgeTimeout(msg) : ms, () => bridge.postMessage(msg));
  }
  const blobB64 = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = rej; r.readAsDataURL(b); });
  async function saveBlob(name, blob, dir) {
    if (bridge) {
      const r = await bridgeCall({ cmd: 'save', name, dir: dir || null, b64: await blobB64(blob) });
      if (r && r.ok && !dir) toast(tr('Gespeichert: {p}', { p: r.path })); else if (r && !r.ok && r.error) toast(tr('Speichern fehlgeschlagen: {m}', { m: r.error }), true);
      return r;
    }
    const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 8000);
    if (!dir) toast(tr('Gespeichert: {p}', { p: name }));
  }

  /* ================= looks (presets with live thumbnails) ================= */
  /* Stufe 14 A1a: Bereiche, die ein Look setzen kann (style, adj, col, fx, mod, text, src, gen), starten immer bei den Standardwerten; nur was zum Bild gehoert
     (Quelle, Rahmen, Ebenen, Zonen, Erzeuger) und die Bedienung (Wiedergabe, Fluid, Grading) bleibt stehen. Der Generator-Regler (gen) bleibt nur stehen, wenn der
     Nutzer den Generator selbst als Quelle gewaehlt hat; hat ein Look die Quelle auf den Generator gestellt, kehrt der naechste Look zur Foto-Quelle zurueck. */
  let lookGenBack = null;   /* Quelle (image/video/make), von der ein Look auf den Generator umgeschaltet hat; null = Generator ist Wahl des Nutzers */
  function lookState(L) {
    const base = defaults(), back = S.src.kind !== 'gen' ? S.src.kind : lookGenBack, ownGen = !!(L.src && L.src.kind === 'gen');
    base.src = clone(S.src); base.frame = clone(S.frame); if (S.src.kind === 'gen' && !back && !ownGen) base.gen = clone(S.gen); base.anim = clone(S.anim); base.fluid = clone(S.fluid);
    base.layers = clone(S.layers); base.cin = clone(S.cin); base.vloop = clone(S.vloop); base.graph = clone(S.graph); base.depth = clone(S.depth); if (S.edit) base.edit = clone(S.edit); base.zones = clone(S.zones); base.make = clone(S.make);   /* Z1: Zonen gehoeren zum Bild, nicht zum Look; Stufe 9 A: Erzeuger auch */
    const s = merge(base, L);
    if (L.gen && L.gen.grad) s.gen.colors = gradColors(L.gen.grad);
    s.fx = (L.fx || []).map(e => ({ uid: uid++, id: e.id, on: e.on !== false, p: Object.assign(D.fxDefaults(e.id), e.p) }));
    s.mod = clone(L.mod || {});
    if (s.src.kind === 'gen' && !ownGen && back) s.src.kind = back;
    return s;
  }
  function stateForPreset() { const s = clone(S); delete s.edit; delete s.src; delete s.frame; delete s.layers; delete s.vloop; delete s.depth; delete s.forces; delete s.imp; delete s.make; delete s.zones; DotZones.stripUses(s); Object.keys(s.mod).concat(Object.keys(s.keys || {})).forEach(k => { if (k.startsWith('zone#')) { delete s.mod[k]; if (s.keys) delete s.keys[k]; } }); s.fx.forEach(e => { delete e.open; }); Object.keys(s.mod).forEach(k => { if (k.startsWith('ly#')) delete s.mod[k]; }); s.__v = STATE_VERSION; return s; }
  function applyState(st, isPreset) {
    st = migrate(st); delete st.__v; // wirft bei neuerer Version, bevor etwas veraendert wird
    lookGenBack = null;   /* nur applyLook setzt es neu */
    if (isPreset && S.edit && !st.edit) st.edit = clone(S.edit);   /* B2: Voreinstellung im Objekt-Modus wirkt auf den Look des Objekts */
    const keep = { src: S.src, frame: S.frame, layers: S.layers, vloop: S.vloop, graph: S.graph, macro: S.macro, depth: S.depth, zones: S.zones, make: S.make };
    const fxOld = (st.fx || []).map(e => ({ old: e.uid, e }));
    S = merge(defaults(), st);
    if (isPreset) { S.src = keep.src; S.frame = keep.frame; S.depth = keep.depth; }
    if (isPreset || !st.layers) S.layers = keep.layers;
    normLayers(S.layers);   // O1: place/look/shape/follow ergaenzen (look aus den Defaults aufgefuellt)
    if (isPreset) S.make = keep.make;   // Stufe 9 A: Voreinstellungen lassen den Erzeuger des Bildes stehen
    if (isPreset || !st.zones) S.zones = keep.zones;   // Z1: Presets und Looks lassen die Zonen des Bildes stehen
    S.zones = DotZones.normalizeAll(S.zones);
    if (isPreset) DotZones.stripUses(S);
    DotZones.prune(S);
    if (isPreset || !st.vloop) S.vloop = keep.vloop;
    if (!st.graph || !st.graph.nodes || !st.graph.nodes.length) S.graph = keep.graph;
    if (!st.macro) S.macro = keep.macro;
    S.graph.on = graphShouldOn();
    if (!S.src || !S.src.kind) S.src = keep.src;
    // re-key fx uids (and their modulation paths)
    const mod = {};
    S.fx = fxOld.map(({ old, e }) => { const n = uid++; Object.keys(st.mod || {}).forEach(k => { if (k.startsWith('fx#' + old + '.')) mod['fx#' + n + k.slice(('fx#' + old).length)] = st.mod[k]; }); return Object.assign({ uid: n, id: e.id, on: e.on !== false, p: Object.assign(D.fxDefaults(e.id), e.p) }, e.mask ? { mask: clone(e.mask) } : {}, e.pre ? { pre: true } : {}); });
    Object.keys(st.mod || {}).forEach(k => { if (!k.startsWith('fx#')) mod[k] = st.mod[k]; });
    S.mod = mod;
    if (S.src.kind === 'gen') { /* keep */ } else if (keep.src.kind !== 'gen' && S.src.kind !== keep.src.kind) S.src.kind = keep.src.kind;
    buildAtlas(); refreshPanels(); invalidate(); fitSoon(); updateTransport(); updateHud();
  }
  function applyLook(L, i) {
    const back = S.src.kind !== 'gen' ? S.src.kind : lookGenBack, s = lookState(L.s), wasKind = S.src.kind;
    applyState(s, false);
    if (L.s.src && L.s.src.kind === 'gen') { stopCam(); vid.pause(); if (mainClip && mainClip.play) mainClip.play(false); if (back && back !== 'cam') lookGenBack = back; }
    else if (wasKind === 'gen' && S.src.kind === 'video' && mainClip && mainClip.play) mainClip.play(S.anim.play);   /* Rueckkehr zum Video */
    panels.scrollTop = 0; requestAnimationFrame(() => { panels.scrollTop = 0; });   /* Stufe 14 D2A (B2-10): die linke Spalte beginnt oben, damit man sieht, was der Look gesetzt hat */
    toast(tr('Look angewendet: {name}', { name: tr(L.name) }));   /* Stufe 14 D2A (B2-08/B2-09): eine Meldung, auch wenn die Bibliothek danach schliesst */
    if (L.needs) needsNotice(L.needs);
  }
  /* S7 Ehrliche Grenze: nur Hinweis, keine Sperre. Ohne Freistell-Maske (Maske „subject“ der Engine) erscheint ein Toast, der auf „Freistellen“ verweist. */
  function needsNotice(needs) {
    const msg = window.DotKit && DotKit.needsNotice ? DotKit.needsNotice(needs, eng.hasMask('subject')) : '';
    if (msg) setTimeout(() => toast(msg), 60);
    return msg;
  }
  /* K3: ein Vorschau-Renderer fuer Bibliothek und Einfach-Modus. entry: {kind:'look'|'recipe'|'preset', data}; o: {w, h, tag, skipAscii}.
     Rueckgabe: 'ok' oder 'text' (ASCII-Stil bei skipAscii: keine Vorschau). */
  async function thumbOne(entry, cv, o) {
    const W = o.w, H = o.h, ref0 = refSize(); let st; const opt = { ref: ref0, k: W / ref0[0], time: (o.t != null ? o.t : 2), frame: 0, tag: o.tag || ('th' + W), noFluid: true, overlay: frameOverlay, textOverlay, geo: geoOverlay };
    if (entry.kind === 'recipe') { st = clone(S); st.graph = LAB.recipeGraph(entry.data); st.graph.on = true; st.mod = {}; st.keys = {}; }
    else if (entry.kind === 'state') { st = clone(entry.data); st.fx.forEach(e => { e.p = Object.assign(D.fxDefaults(e.id), e.p); }); st.mod = {}; st.keys = {}; }   /* G: Baukasten-Auswahl – der aktuelle Zustand mit einer Belegung */
    else {
      const L = entry.data; st = lookState(L);
      if (entry.kind === 'preset') st.src = clone(S.src);
      const ownGen = !!(L.src && L.src.kind === 'gen');
      if (st.src.kind === 'gen' && S.src.kind !== 'gen' && !ownGen) st.src.kind = S.src.kind;
      if (ownGen && S.src.kind !== 'gen') { opt.ref = [1600, 1000]; opt.k = W / 1600; }
      opt.classic = true;
    }
    st.macro = { int: 1, chaos: 0, hue: 0, sat: 1, wear: 0 };
    st.mix = null;   /* Stufe 12 F: Kacheln zeigen den Look allein, ohne Mischpult */
    const ascii = st.style.mode === 'ascii' && entry.kind !== 'recipe';
    if (ascii && o.skipAscii) return 'text';
    const atlasBefore = atlasKey;
    if (ascii) buildAtlas(st);
    let res;
    try { res = eng.render(resolveFor(st, o.t != null ? o.t : 2), Object.assign(opt, { edSync: edSyncFor(st) })); }
    finally { if (ascii && atlasKey !== atlasBefore) buildAtlas(); }
    const src = rtToCanvas(res.out, res.W, res.H), x = cv.getContext('2d');
    cv.width = W; cv.height = H; x.fillStyle = '#141210'; x.fillRect(0, 0, W, H);
    const s = Math.max(W / res.W, H / res.H); x.drawImage(src, (W - res.W * s) / 2, (H - res.H * s) / 2, res.W * s, res.H * s);
    return 'ok';
  }
  function resolveFor(st, t) { const keep = S; S = st; const R = resolve(t); S = keep; return R; }

  /* ================= ASCII glyph atlas ================= */
  let atlasKey = '', atlasRamp = [' '];
  let atlasDens = null;
  function buildAtlas(st) {
    const a = (st || S).style.ascii, cs = D.CHARSETS.find(c => c[0] === a.set) || D.CHARSETS[0];
    let glyphs = a.set === 'custom' ? ' ' + (a.custom || 'DOT') : cs[2];
    const fontKey = a.font === 'auto' ? cs[3] : a.font, font = D.FONTS[fontKey] || D.FONTS.mono;
    const key = glyphs + '|' + fontKey;
    if (key === atlasKey) return;
    const G = 64, arr = Array.from(new Set(Array.from(glyphs)));
    // measure ink density and sort light -> dark
    const m = document.createElement('canvas'); m.width = G; m.height = G; const mx = m.getContext('2d', { willReadFrequently: true });
    const draw = (x, ch, f, size) => { x.font = size + 'px ' + f; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(ch, G / 2, G / 2 + (fontKey === 'fraktur' ? 2 : 1)); };
    const size = fontKey === 'fraktur' ? G * 0.86 : fontKey === 'pixel' ? G * 0.62 : G * 0.8;
    const dens = arr.map(ch => { mx.clearRect(0, 0, G, G); mx.fillStyle = '#fff'; draw(mx, ch, font, size); const d = mx.getImageData(0, 0, G, G).data; let s = 0; for (let i = 3; i < d.length; i += 4) s += d[i]; return { ch, s }; });
    dens.sort((p, q) => p.s - q.s);
    const ramp = dens.map(d => d.ch), edges = ['-', '/', '|', '\\'];
    const cv = document.createElement('canvas'); cv.width = G * (ramp.length + 4); cv.height = G; const x = cv.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0, 0, cv.width, cv.height); x.fillStyle = '#fff';
    ramp.concat(edges).forEach((ch, i) => { x.save(); x.translate(i * G, 0); draw(x, ch, i < ramp.length ? font : D.FONTS.mono, i < ramp.length ? size : G * 0.8); x.restore(); });
    atlasDens = dens.map(d => d.s - dens[0].s);
    eng.setAtlas(cv, ramp.length, ramp.length + 4, atlasDens);
    eng.atlasFont = { css: font, k: size / G, dy: fontKey === 'fraktur' ? 2 : 1 };   /* Stufe 9 D: Schrift fuer das Bluetenwort */
    atlasKey = key; atlasRamp = ramp;
    if (!st) dirty = true;
  }

  /* ================= random / history / keys ================= */
  function randomGen() {
    S.gen.type = D.GEN_TYPES[Math.floor(Math.random() * D.GEN_TYPES.length)][0];
    const G = D.GRADIENTS[Math.floor(Math.random() * D.GRADIENTS.length)]; S.gen.grad = G[0]; S.gen.colors = G[2].slice();
    S.gen.zoom = +(0.5 + Math.random() * 2).toFixed(2); S.gen.warp = +(Math.random() * 1.6).toFixed(2); S.gen.seed = +(Math.random() * 100).toFixed(2);
    invalidate(); refreshPanels(['src']);
  }
  /* F7: der Wurf selbst liegt in randomize.js (eine Teilfunktion je Gruppe); hier nur der Haken. Ein Wurf = ein Verlaufseintrag (invalidate -> histSoon). */
  function randomizeAll() {
    const lk = DotRandom.locks();
    if (DotRandom.count() >= DotRandom.IDS.length) { toast(tr('Alle Gruppen sind gesperrt. Unter „Sperren“ eine freigeben.'), true); return; }
    const r = DotRandom.roll(S, lk, { D, rng: Math.random, uid: () => uid++ });
    buildAtlas(); refreshPanels(); invalidate(); updateHud();
    toast(r.skipped.length ? tr('Zufall – gesperrt: {s}', { s: DotRandom.summary(lk) }) : tr('Alles zufällig'));
  }
  let hist = [], histPos = -1, histT = 0, histLock = false;
  let histHold = false;   /* B1: waehrend einer Geste kein Zwischenstand im Verlauf */
  function histSoon() { if (histLock || histHold) return; clearTimeout(histT); histT = setTimeout(pushHist, 450); }
  function pushHist() { const j = JSON.stringify(S); if (hist[histPos] === j) return; if (window.DotKitUI) DotKitUI.soon(); hist = hist.slice(0, histPos + 1); hist.push(j); if (hist.length > 80) hist.shift(); histPos = hist.length - 1; updUndo(); }
  function undo(dir) {
    const np = histPos + dir; if (np < 0 || np >= hist.length) return;
    histPos = np; histLock = true; S = JSON.parse(hist[np]); buildAtlas(); refreshPanels(); dirty = true; edDirty = true; fitSoon(); updUndo();
    setTimeout(() => { histLock = false; }, 0);
  }
  /* Stufe 14 D2A (B2-11): Kurzbeschriftung eines Verlaufsstandes aus dem Unterschied zum Vorgaenger ("Look", "Mischung", "Text" ...); Stand 0 heisst "Anfang" */
  const HIST_LAB = [['mix', tr('Mischung')], ['text', 'Text'], ['make', tr('Erzeuger')], ['src', tr('Quelle')], ['layers', tr('Ebene')], ['zones', tr('Zone')], ['forces', tr('Kraft')], ['weather', tr('Wetter')], ['imp', tr('Impuls')], ['fx', tr('Effekt')], ['style', tr('Stil')], ['col', tr('Farbe')], ['adj', tr('Bild')], ['cin', tr('Bild')], ['macro', tr('Feinschliff')], ['frame', tr('Ausschnitt')], ['depth', tr('Tiefe')], ['mod', tr('Bewegung')], ['keys', tr('Bewegung')], ['anim', tr('Bewegung')], ['fluid', tr('Bewegung')], ['gen', tr('Generator')]];
  function histLabel(i) {
    if (i <= 0 || !hist[i] || !hist[i - 1]) return i === 0 ? tr('Anfang') : '';
    let a, b; try { a = JSON.parse(hist[i - 1]); b = JSON.parse(hist[i]); } catch (e) { return ''; }
    const ch = HIST_LAB.filter(k => JSON.stringify(a[k[0]]) !== JSON.stringify(b[k[0]])).map(k => k[1]).filter((v, j, arr) => arr.indexOf(v) === j);
    if (!ch.length) return '';
    return ch.length >= 3 && ch.indexOf(tr('Stil')) >= 0 ? tr('Look') : ch.slice(0, 2).join(' + ');
  }
  const histMark = () => histPos + ':' + hist.length;   /* B1: Marke fuer "letzter Eintrag ist noch der eigene" */
  function histAmend() { clearTimeout(histT); if (histPos >= 0) { hist[histPos] = JSON.stringify(S); if (window.DotKitUI) DotKitUI.soon(); updUndo(); } }
  function updUndo() { $('#btnUndo').disabled = histPos <= 0; $('#btnRedo').disabled = histPos >= hist.length - 1; if (window.DotUndoStrip) DotUndoStrip.changed(); }
  addEventListener('keydown', e => {
    if (e.target && e.target.matches && e.target.matches('input[type=text], textarea')) return;
    const c = e.ctrlKey || e.metaKey;
    if (c && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(e.shiftKey ? 1 : -1); return; }
    if (c && e.key.toLowerCase() === 'y') { e.preventDefault(); undo(1); return; }
    if (c && e.shiftKey && e.key.toLowerCase() === 's') { e.preventDefault(); saveProject(); return; }
    if (c && e.shiftKey && e.key.toLowerCase() === 'o') { e.preventDefault(); $('#projFile').click(); return; }
    if (c && e.key.toLowerCase() === 's') { e.preventDefault(); exportImage(); return; }
    if (c && e.key.toLowerCase() === 'o') { e.preventDefault(); $('#file').click(); return; }
    if (c || e.altKey) return;   /* Stufe 14 A1c/T1-07: Alt+Taste gehoert anderen Kuerzeln (Alt+L Ebene sperren), nicht den Werkzeug-Tasten */
    if (e.target.matches && e.target.matches('input, select') && e.key !== 'Escape') return;
    if (LAB && LAB.mode === 'lab' && e.target.closest && e.target.closest('#lab')) return;
    if (e.key === 't' || e.key === 'T') { $('#btnKeys').click(); return; }
    if (e.key === 'g' || e.key === 'G') { $('#btnVar').click(); return; }
    if ((e.key === 'd' || e.key === 'D') && LAB && LAB.mode === 'lab') { setTool(tool === 'draw' ? 'hand' : 'draw'); return; }
    if (e.key === 'Tab' && e.shiftKey && LAB) { e.preventDefault(); LAB.setMode({ easy: 'studio', studio: 'lab', lab: 'easy' }[LAB.mode] || 'studio'); return; }
    if (e.key === ' ') { if (e.target.closest && e.target.closest('button, a, [role=button]')) return; /* Leertaste bedient fokussierte Knoepfe (auch Kartenkoepfe) selbst */ e.preventDefault(); togglePlay(); }
    else if (e.key === 'f' || e.key === 'F') fitView(true);
    else if (e.key === 'b' || e.key === 'B') toggleSplit();
    else if (e.key === 'r' || e.key === 'R') randomizeAll();
    else if (e.key === 'h' || e.key === 'H') setTool('hand');
    else if (e.key === 'l' || e.key === 'L') setTool(tool === 'fluid' ? 'hand' : 'fluid');
    else if (e.key === 'p' || e.key === 'P') setTool('pick');
    else if (e.key === 'k' || e.key === 'K') setTool(tool === 'lens' ? 'hand' : 'lens');
    else if (e.key === 'i' || e.key === 'I') toggleProbe();
    else if (e.key === '+' || e.key === '=') zoomCenter(1.25);
    else if (e.key === '-') zoomCenter(0.8);
    else if (e.key === '0') { view.fit = false; const r = stage.getBoundingClientRect(); view.z = 1; view.x = (r.width - refCache[0]) / 2; view.y = (r.height - barH() - refCache[1]) / 2; applyView(true); }
    else if (e.key === 'Escape') closeMod();
    else if (e.key === 'v' || e.key === 'V') setTool(tool === 'layer' ? 'hand' : 'layer');
    else if (e.key === 'z' || e.key === 'Z') setTool(tool === 'zonepaint' ? 'hand' : 'zonepaint');
    else if (e.key === 'w' || e.key === 'W') setTool(tool === 'force' ? 'hand' : 'force');   /* Stufe 10 A: Werkzeug "Kraft" (W wie Wind) */
    else if (/^[1-9]$/.test(e.key) && window.DotImpulseUI && DotImpulseUI.key && DotImpulseUI.key(e)) { /* Stufe 10 A: Haken fuer C: Zifferntaste fuer ein Impuls-Feld; true = verbraucht (sonst gilt die Karten-Kuerzel darunter) */ }
    else if (/^[1-9]$/.test(e.key) && DotStack.byDigit(stackCards.filter(c => !c.hidden), +e.key)) showTab(DotStack.byDigit(stackCards.filter(c => !c.hidden), +e.key).id);
  });
  function toggleSplit() { setSplit(!split.on); }
  function setSplit(on) {
    split.on = on; $('#btnSplit').setAttribute('aria-pressed', String(on));
    if (on && snapCmp.state) snapRenderCmp();
    positionSplit(); dirty = true; if (window.DotSnapshots) DotSnapshots.sync();
  }
  /* F8: Schnappschuss als Vergleichsseite. Der Zustand wird einmal mit dem aktuellen Bild gerechnet (Animationszeit eingefroren) und als Ziel 'cmp' gehalten;
     die Endpass (engine.js/graph.js) zeigt es links statt des Originals. Neu gerechnet wird beim Einschalten der Teilung und bei neuem Bild. */
  function snapRenderCmp() {
    if (!snapCmp.state) { snapCmp.rt = null; return; }
    try {
      const st0 = migrate(clone(snapCmp.state)); delete st0.__v;
      const st = lookState(st0), ascii = st.style.mode === 'ascii', before = atlasKey;
      if (ascii) buildAtlas(st);
      let res; try { res = renderOffscreen(1, resolveFor(st, animT), { tag: 'cmp' }); } finally { if (ascii && atlasKey !== before) buildAtlas(); }
      snapCmp.rt = res.out; snapCmp.ver = srcVersion;
    } catch (e) { snapCmp.rt = null; toast(tr('Vergleich fehlgeschlagen: {m}', { m: e.message }), true); }
    dirty = true;
  }
  function snapSetCompare(c) {
    if (!c) { snapCmp.id = null; snapCmp.name = ''; snapCmp.state = null; snapCmp.rt = null; positionSplit(); dirty = true; return; }
    snapCmp.id = c.id; snapCmp.name = c.name; snapCmp.state = c.state; snapCmp.rt = null;
    if (split.on) { snapRenderCmp(); positionSplit(); dirty = true; if (window.DotSnapshots) DotSnapshots.sync(); } else setSplit(true);
  }
  function snapThumb() {   // kleines JPEG des aktuellen Standes
    const ref = refSize(), W = 160, res = renderOffscreen(W / ref[0], null, { tag: 'thsn' }), src = rtToCanvas(res.out, res.W, res.H);
    const c = document.createElement('canvas'); c.width = W; c.height = Math.max(1, Math.round(res.H * W / res.W));
    const x = c.getContext('2d'); x.fillStyle = '#141210'; x.fillRect(0, 0, c.width, c.height); x.drawImage(src, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.62);
  }
  function snapInit() {
    if (!window.DotSnapshots) return;
    DotSnapshots.init({
      capture: () => stateForPreset(), thumb: snapThumb, apply: st => applyState(st, true), setCompare: snapSetCompare,
      renameCompare: n => { snapCmp.name = n; positionSplit(); }, compareShown: () => split.on && !!snapCmp.state, toast
    });
    const sb = $('#btnSnap'); if (sb) sb.onclick = () => DotSnapshots.press();   /* Stufe 13 U15: Knopf in der Werkzeugleiste statt dauernder Leiste */
  }

  /* ================= misc ui ================= */
  function toast(msg, err) {
    if (flipQuiet && !err) return;
    const t = h('div', { class: 'toast' + (err ? ' err' : ''), role: 'status' }, h('i'), h('span', { text: tr(msg) }));
    $('#toasts').append(t); requestAnimationFrame(() => t.classList.add('in'));
    setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 400); }, err ? 5200 : 2600);
  }
  function busy(on, text, onCancel) {
    busyExport = on; $('#busy').hidden = !on; if (text) setBusyText(text);
    const cb = $('#busyCancel'); if (cb) { cb.disabled = false; cb.hidden = !(on && onCancel); cb.onclick = on && onCancel ? () => { cb.disabled = true; setBusyText(tr('Abbrechen …')); onCancel(); } : null; }   // F10: abbrechbare Vorgaenge
  }
  function setBusyText(t) { $('#busyText').textContent = t; }
  const nextFrame = () => new Promise(r => { requestAnimationFrame(() => r()); setTimeout(r, 120); });

  /* ---------- cursor (dot exact, ring smoothed frame-rate independent) ---------- */
  const cursorEl = $('#cursor'), cDot = $('.c-dot'), cRing = $('.c-ring'), cLabel = $('.c-label');
  const cur = { x: -100, y: -100, rx: -100, ry: -100, on: false, fine: matchMedia('(pointer: fine)').matches };
  if (cur.fine) document.documentElement.classList.add('cc');
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') { cursorEl.classList.remove('on'); return; }
    cur.x = e.clientX; cur.y = e.clientY;
    if (!cur.on) { cur.rx = cur.x; cur.ry = cur.y; cur.on = true; cursorEl.classList.add('on'); }
    cDot.style.transform = 'translate3d(' + cur.x + 'px,' + cur.y + 'px,0)';
    const t = e.target;
    const hot = t.closest && t.closest('button, a, select, input, .tile, .lib-tile, label');
    const onStage = t.closest && t.closest('#stage') && !t.closest('.stage-ui');
    cursorEl.classList.toggle('hot', !!hot);
    cursorEl.classList.toggle('onstage', !!onStage);
    cLabel.textContent = onStage ? (tool === 'fluid' ? 'FLUID' : drag ? '' : tr('ZIEHEN')) : '';
  }, { passive: true });
  document.addEventListener('pointerleave', () => { cursorEl.classList.remove('on'); cur.on = false; });
  addEventListener('blur', () => { cursorEl.classList.remove('on'); cur.on = false; });
  function cursorTick(dt) {
    if (!cur.on) return;
    const k = 1 - Math.exp(-dt * 24);
    cur.rx += (cur.x - cur.rx) * k; cur.ry += (cur.y - cur.ry) * k;
    if (Math.abs(cur.x - cur.rx) < 0.05) cur.rx = cur.x;
    if (Math.abs(cur.y - cur.ry) < 0.05) cur.ry = cur.y;
    cRing.style.transform = 'translate3d(' + cur.rx + 'px,' + cur.ry + 'px,0)';
  }

  /* ---------- decorative background ---------- */
  const bgCanvas = $('#bg'); let bg = null, bgLast = 0;
  try { bg = new DotBg(bgCanvas); if (!bg.ok) bg = null; } catch (e) { bg = null; }
  const bgMouse = [innerWidth * 0.7, innerHeight * 0.4];
  addEventListener('pointermove', e => { bgMouse[0] = e.clientX; bgMouse[1] = e.clientY; }, { passive: true });
  /* Zierde und Ruhe (D8, D9): Laufband, Stempel, Siegel und bewegter Hintergrund nur mit „Zierde“ (Standard aus).
     body.calm (Standard): der Hintergrund wird nur noch bei Groessen- oder Themenwechsel einmal gezeichnet, Daueranimationen
     neben der Stage stehen. prefers-reduced-motion erzwingt calm. Begruendung: das Arbeitsbild ist der Fokus, in allen Modi. */
  let decor = false; try { decor = localStorage.getItem('dotlab.decor') === '1'; } catch (e) { /* ignore */ }
  const rmq = matchMedia('(prefers-reduced-motion: reduce)');
  let calm = true, bgDraws = 0, bgKey = '';
  function applyDecor() { calm = !decor || rmq.matches; document.body.classList.toggle('decor', decor); document.body.classList.toggle('calm', calm); bgKey = ''; }
  function setDecor(on) { decor = !!on; try { localStorage.setItem('dotlab.decor', decor ? '1' : '0'); } catch (e) { /* ignore */ } applyDecor(); }
  if (rmq.addEventListener) rmq.addEventListener('change', applyDecor);
  applyDecor();
  function bgTick(now) {
    if (!bg || document.hidden) return;
    const dark = document.documentElement.dataset.theme === 'dark';
    if (calm) { const key = innerWidth + 'x' + innerHeight + (dark ? 'd' : 'l'); if (key === bgKey) return; bgKey = key; }
    else if (now - bgLast < 33 && bgLast) return;
    bgLast = now; bgDraws++;
    const dpr = Math.min(1.5, devicePixelRatio || 1), W = Math.round(innerWidth * dpr), H = Math.round(innerHeight * dpr);
    if (bgCanvas.width !== W || bgCanvas.height !== H) { bgCanvas.width = W; bgCanvas.height = H; }
    bg.draw({ uRes: [W, H], uMouse: [bgMouse[0] * dpr, (innerHeight - bgMouse[1]) * dpr], uTime: calm ? 4 : now / 1000, uDark: dark ? 1 : 0, uInkC: dark ? [0.94, 0.92, 0.88] : [0.08, 0.07, 0.06], uAcc: [1, 0.23, 0.12] });
  }

  /* ---------- intro: title assembles from halftone dots ---------- */
  function intro() {
    document.body.classList.add('ready');
    const cv = $('#intro');
    if (reduceMotion()) { cv.remove(); return; }
    if (innerWidth < 50 || innerHeight < 50) { cv.remove(); return; }
    const dpr = Math.min(2, devicePixelRatio || 1); cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
    const cx = cv.getContext('2d'); cx.scale(dpr, dpr);
    const off = document.createElement('canvas'); off.width = innerWidth; off.height = innerHeight; const ox = off.getContext('2d', { willReadFrequently: true });
    ox.fillStyle = '#000'; ox.textBaseline = 'alphabetic';
    $$('.title .t1, .title .t2').forEach(el => { const r = el.getBoundingClientRect(), cs = getComputedStyle(el); if (!r.width) return; ox.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily; ox.letterSpacing = cs.letterSpacing; const m = ox.measureText(el.textContent); ox.fillText(el.textContent, r.left, r.top + (r.height + m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2); });
    const d = ox.getImageData(0, 0, off.width, off.height).data, pts = [], g = 4;
    for (let y = 0; y < off.height; y += g) for (let x = 0; x < off.width; x += g) if (d[((y + 1) * off.width + x + 1) * 4 + 3] > 110) {
      const a = Math.random() * Math.PI * 2, r = 80 + Math.random() * 380;
      pts.push({ x: x + 1.5, y: y + 1.5, sx: x + Math.cos(a) * r, sy: y + Math.sin(a) * r, delay: Math.random() * 0.35 + x / off.width * 0.35 });
    }
    const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || '#141210';
    const acc = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#ff3b1f';
    const title = $('.title'); title.style.opacity = '0';
    const t0 = performance.now(), ease = t => 1 - Math.pow(1 - t, 4);
    (function fr(now) {
      const t = (now - t0) / 1000; cx.clearRect(0, 0, innerWidth, innerHeight);
      for (const pass of [0, 1]) {
        cx.fillStyle = pass ? ink : acc; cx.beginPath();
        for (const p of pts) {
          const k = clamp((t - p.delay - pass * 0.08) / 0.9, 0, 1); if (k <= 0) continue;
          const e = ease(k), x = p.sx + (p.x - p.sx) * e + (pass ? 0 : 2 * (1 - e)), y = p.sy + (p.y - p.sy) * e, r = g * 0.55 * (0.3 + 0.7 * e);
          cx.moveTo(x + r, y); cx.arc(x, y, r, 0, 6.2832);
        }
        cx.fill();
      }
      if (t < 1.75) requestAnimationFrame(fr);
      else { title.style.opacity = ''; cv.classList.add('out'); setTimeout(() => cv.remove(), 700); }
    })(t0);
  }

  /* ================= wiring ================= */
  $('#file').addEventListener('change', e => { loadFile(e.target.files[0]); e.target.value = ''; });
  $('#batchFile').addEventListener('change', e => { runBatch(e.target.files); e.target.value = ''; });
  $('#palFile').addEventListener('change', e => {
    const f = e.target.files[0]; if (!f) return;
    f.text().then(t => {
      try {
        // F3: Name aus der Datei (oder Dateiname) steht danach im Feld "Name"; ein Klick auf "Palette speichern" legt sie unter "Eigene" ab
        const j = window.DotPalettes ? DotPalettes.parseImport(t, f.name.replace(/\.json$/i, '')) : null;
        const cols = j ? j.colors : (() => { const r = JSON.parse(t); return (Array.isArray(r) ? r : r.colors).filter(c => /^#[0-9a-f]{6}$/i.test(c)).slice(0, 32); })();
        if (cols.length < 2) throw new Error('zu wenige Farben');
        S.col.colors = cols.slice(0, 32); S.col.key = 'custom'; if (j && j.mode) S.col.mode = j.mode;
        if (j) palName = DotPalettes.freeName({ items: DotPalettes.own() }, j.name);
        invalidate(); refreshPanels(['color']); toast(tr('Palette importiert') + (j ? tr(' – mit „Palette speichern“ unter „Eigene“ ablegen') : ''));
      } catch (err) { toast(tr('Palette ungültig: {m}', { m: err.message }), true); }
    });
    e.target.value = '';
  });
  $('#presetFile').addEventListener('change', e => {
    const f = e.target.files[0]; if (!f) return;
    f.text().then(t => { try { const j = JSON.parse(t); if (!j.style) throw new Error('keine Peppermoth-Voreinstellung'); applyState(j, true); toast(tr('Voreinstellung importiert')); } catch (err) { toast(tr('Voreinstellung ungültig: {m}', { m: err.message }), true); } });
    e.target.value = '';
  });
  $('#btnOpen').onclick = () => $('#file').click();
  /* ---------- Menü „Datei“ (Projekt, Fehlerprotokoll) ---------- */
  const fileBtn = $('#btnFile'), fileMenu = $('#fileMenu');
  const fileMenuItems = () => $$('[role^="menuitem"]', fileMenu).filter(b => !b.disabled && !b.closest('[hidden]'));
  let fmSubOpen = false;
  function fileMenuBuild() {
    fileMenu.textContent = '';
    const nLog = window.DotLog ? DotLog.list().length : 0;
    let tgt = fileMenu;   /* Stufe 13 U17: Einträge landen im Untermenue „Einstellungen“, sobald es angelegt ist */
    const item = (label, fn, opt) => { const b = h('button', { type: 'button', role: opt && opt.check ? 'menuitemcheckbox' : 'menuitem', class: 'fm-item', tabindex: '-1', disabled: opt && opt.off, 'aria-checked': opt && opt.check ? String(!!opt.on) : null }, h('span', { text: tr(label) }), opt && opt.sub ? h('small', { text: opt.subRaw ? opt.sub : tr(opt.sub) }) : null); b.onclick = () => { if (!(opt && opt.check)) fileMenuClose(true); fn(b); }; tgt.append(b); return b; };
    if (window.DotMakeSrc) { item('Von Grund auf …', () => DotMakeSrc.openDialog(), { sub: 'Erzeuger' }); fileMenu.append(h('hr', { class: 'fm-sep', role: 'separator' })); }   /* Stufe 9 A */
    if (window.DotReset) item('Neues Projekt', () => DotReset.newProject(), { sub: 'Einstellungen zurück' });   /* Stufe 12 G, M49 */
    if (window.DotUndoStrip) item('Verlauf als Bildstreifen', () => DotUndoStrip.toggle(), { sub: 'letzte 20 Stände' });   /* Stufe 12 G, J12 */
    item('Projekt speichern', saveProject, { sub: '.dotlab' });
    item('Projekt öffnen …', () => $('#projFile').click(), { sub: 'Strg+Umschalt+O' });
    fileMenu.append(h('hr', { class: 'fm-sep', role: 'separator' }));
    /* Stufe 13 U17: Entwickler- und Zier-Einträge in ein Untermenue „Einstellungen“ (klappt unter dem Eintrag auf; Pfeiltasten laufen hindurch) */
    const subId = 'fmSub', sub = h('div', { class: 'fm-sub', id: subId, role: 'group', 'aria-label': tr('Einstellungen'), hidden: !fmSubOpen });
    const subBtn = h('button', { type: 'button', role: 'menuitem', class: 'fm-item fm-subbtn', tabindex: '-1', 'aria-haspopup': 'true', 'aria-expanded': String(fmSubOpen), 'aria-controls': subId }, h('span', { text: tr('Einstellungen') }), ic('chevron', { size: 12, rotate: fmSubOpen ? 180 : 0 }));
    subBtn.onclick = () => { fmSubOpen = !fmSubOpen; sub.hidden = !fmSubOpen; subBtn.setAttribute('aria-expanded', String(fmSubOpen)); const sv = subBtn.querySelector('svg'); if (sv) sv.style.transform = 'rotate(' + (fmSubOpen ? 180 : 0) + 'deg)'; };
    fileMenu.append(subBtn, sub); tgt = sub;
    if (window.DotUIScale) sub.append(DotUIScale.menuRow(() => fileMenuClose(true)));   /* Stufe 12 G, M45 */
    item('Zierde: Laufband, Stempel, Siegel', b => { setDecor(!decor); b.setAttribute('aria-checked', String(decor)); b.lastChild.textContent = tr(decor ? 'an' : 'aus'); }, { check: true, on: decor, sub: decor ? 'an' : 'aus' });
    if (window.DotUIAccent) item('Farbe der Oberfläche folgt dem Look', b => { const on = !DotUIAccent.isEnabled(); DotUIAccent.setEnabled(on, S.col.colors); b.setAttribute('aria-checked', String(on)); b.lastChild.textContent = tr(on ? 'an' : 'aus'); }, { check: true, on: DotUIAccent.isEnabled(), sub: DotUIAccent.isEnabled() ? 'an' : 'aus' });   /* G1 (R9) */
    item('Fehlerprotokoll kopieren', async () => {
      const t = window.DotLog ? DotLog.text() : '';
      try { await navigator.clipboard.writeText(t); }
      catch (e) { const ta = h('textarea', { style: 'position:fixed;left:-9999px' }); ta.value = t; document.body.append(ta); ta.select(); try { document.execCommand('copy'); } catch (e2) { /* ignore */ } ta.remove(); }
      toast(tr('Protokoll kopiert'));
    }, { sub: nLog ? tr('{n} Einträge', { n: nLog }) : tr('leer'), subRaw: true });
    item('Fehlerprotokoll leeren', () => { if (window.DotLog) DotLog.clear(); toast('Protokoll geleert'); }, { off: !nLog });
    if (window.DotBrand) item('Über Peppermoth', () => { fileMenuClose(false); DotBrand.about(); });
  }
  function fileMenuOpen(focusFirst) {
    fmSubOpen = false; fileMenuBuild(); fileMenu.hidden = false; fileBtn.setAttribute('aria-expanded', 'true');
    if (focusFirst) { const it = fileMenuItems()[0]; if (it) it.focus(); }
  }
  function fileMenuClose(back) { if (fileMenu.hidden) return; fileMenu.hidden = true; fileBtn.setAttribute('aria-expanded', 'false'); if (back) fileBtn.focus(); }
  fileBtn.onclick = () => { if (fileMenu.hidden) fileMenuOpen(false); else fileMenuClose(false); };
  fileBtn.addEventListener('keydown', e => { if (e.key === 'Escape' && !fileMenu.hidden) { e.preventDefault(); e.stopPropagation(); fileMenuClose(true); return; } if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); fileMenuOpen(true); if (e.key === 'ArrowUp') { const l = fileMenuItems(); l[l.length - 1].focus(); } } });
  fileMenu.addEventListener('keydown', e => {
    const l = fileMenuItems(), i = l.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fileMenuClose(true); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); l[(i + 1) % l.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); l[(i - 1 + l.length) % l.length].focus(); }
    else if (e.key === 'Home') { e.preventDefault(); l[0].focus(); }
    else if (e.key === 'End') { e.preventDefault(); l[l.length - 1].focus(); }
    else if (e.key === 'Tab') fileMenuClose(false);
  });
  document.addEventListener('pointerdown', e => { if (!fileMenu.hidden && !e.target.closest('.filemenu')) fileMenuClose(false); }, true);
  window.addEventListener('blur', () => fileMenuClose(false));
  $('#btnRandom').onclick = randomizeAll;
  /* F7: Popover "Sperren" am Zufallsknopf. Gewaehlt statt Schloesser in den Kartenkoepfen: ein Ort fuer alle fuenf Gruppen (auch Bewegung und Bild anpassen haben keine eigene Karte),
     und bei schmaler Breite (Zufallsknopf ausgeblendet) bleibt hier der Weg zum Wuerfeln. */
  const lockBtn = $('#btnLocks'), lockPop = $('#rndMenu');
  function lockLabel() { const n = DotRandom.count(); lockBtn.querySelector('.l-full').textContent = n ? tr('Sperren ({n})', { n }) : tr('Sperren'); lockBtn.setAttribute('aria-label', tr('Zufall: Gruppen sperren') + (n ? ', ' + tr('{n} gesperrt', { n }) : '')); }
  function lockPopBuild() {
    lockPop.textContent = '';
    DotRandom.GROUPS.forEach(([id, name]) => {
      const on = DotRandom.isLocked(id);
      const b = h('button', { type: 'button', class: 'fm-item', 'aria-pressed': String(on), 'data-lock': id, title: on ? tr('{name} beim Würfeln beibehalten – zum Freigeben klicken', { name: tr(name) }) : tr('{name} beim Würfeln beibehalten', { name: tr(name) }) }, h('span', {}, ic(on ? 'lock' : 'unlock'), ' ' + tr(name)), h('small', { text: tr(on ? 'gesperrt' : 'frei') }));
      b.onclick = () => { DotRandom.toggle(id); lockPopBuild(); lockLabel(); const nb = lockPop.querySelector('[data-lock="' + id + '"]'); if (nb) nb.focus(); };
      lockPop.append(b);
    });
    lockPop.append(h('hr', { class: 'fm-sep', role: 'separator' }));
    const roll = h('button', { type: 'button', class: 'fm-item roll' }, h('span', { text: tr('Jetzt würfeln') }));
    roll.onclick = () => randomizeAll();
    lockPop.append(roll);
  }
  function lockPopPlace() {
    const r = lockBtn.getBoundingClientRect(), w = Math.min(320, innerWidth - 24);
    lockPop.style.top = (r.bottom + 6) + 'px'; lockPop.style.left = Math.max(12, Math.min(r.left, innerWidth - w - 12)) + 'px';
  }
  function lockPopOpen() { lockPopBuild(); lockPop.hidden = false; lockBtn.setAttribute('aria-expanded', 'true'); lockPopPlace(); }
  function lockPopClose(back) { if (lockPop.hidden) return; lockPop.hidden = true; lockBtn.setAttribute('aria-expanded', 'false'); if (back) lockBtn.focus(); }
  lockBtn.onclick = () => { if (lockPop.hidden) lockPopOpen(); else lockPopClose(false); };
  lockPop.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); lockPopClose(true); } else if (e.key === 'Tab' && !e.shiftKey && document.activeElement === lockPop.lastElementChild) lockPopClose(false); });
  lockBtn.addEventListener('keydown', e => { if (e.key === 'Escape' && !lockPop.hidden) { e.preventDefault(); e.stopPropagation(); lockPopClose(true); } });
  document.addEventListener('pointerdown', e => { if (!lockPop.hidden && !e.target.closest('.rndmenu')) lockPopClose(false); }, true);
  addEventListener('resize', () => { if (!lockPop.hidden) lockPopPlace(); });
  lockLabel();
  snapInit();
  $('#btnExport').onclick = exportImage;
  $('#btnUndo').onclick = () => undo(-1); $('#btnRedo').onclick = () => undo(1);
  /* Stufe 14 A1c/B1-17: Thema nennt seinen Zustand (aria-pressed plus Text); ohne gespeicherte Wahl folgt es dem System (prefers-color-scheme) */
  function paintTheme() {
    const dark = document.documentElement.dataset.theme === 'dark', b = $('#btnTheme'), lb = b.querySelector('.lbl-m');
    b.setAttribute('aria-pressed', String(dark)); b.setAttribute('aria-label', tr('Dunkles Thema')); b.title = tr(dark ? 'Dunkles Thema ist an – klicken für das helle' : 'Helles Thema ist an – klicken für das dunkle');
    if (lb) lb.textContent = tr(dark ? 'Dunkles Thema: an' : 'Dunkles Thema: aus');
  }
  $('#btnTheme').onclick = () => {
    const dark = document.documentElement.dataset.theme !== 'dark'; document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    paintTheme(); try { localStorage.setItem('dotlab.theme', dark ? 'dark' : 'light'); } catch (er) { /* ignore */ }
    syncTitlebar();
  };
  /* Stufe 15 A: Sprache im Menue "Mehr" (vorerst; eine Einstellungsseite folgt). Eintrag zeigt die aktuelle Sprache zuerst; Klick wechselt und laedt neu. */
  { const lb = $('#btnLang');
    if (lb) { lb.querySelector('.l-full').textContent = tr('Sprache: Deutsch / English'); lb.querySelector('.l-short').textContent = tr('DE / EN'); lb.title = tr('Sprache wechseln: Deutsch oder English'); lb.setAttribute('aria-label', lb.title); lb.onclick = () => { I18n.toggle(); }; } }
  // desktop host: colour the native title bar like the app (instead of the Windows accent colour)
  function syncTitlebar() { if (bridge && !WP.on) bridgeCall({ cmd: 'titlebar', dark: document.documentElement.dataset.theme === 'dark' }).catch(() => {}); }
  $('#btnFit').onclick = () => fitView(true);
  $('#btnZoomIn').onclick = () => zoomCenter(1.25);
  $('#btnZoomOut').onclick = () => zoomCenter(0.8);
  $('#btnSplit').onclick = toggleSplit;
  $('#btnPlay').onclick = togglePlay;
  $$('[data-tool]').forEach(b => { b.onclick = () => setTool(b.dataset.tool); });
  $('#timeline').addEventListener('input', e => { if (mainClip && mainClip.duration) mainClip.seek(e.target.value / 1000 * mainClip.duration); });
  $('#sheetHandle').onclick = () => { const o = document.body.classList.toggle('sheet-open'); $('#sheetHandle').setAttribute('aria-expanded', String(o)); };
  const words = ['DITHER', 'HALFTONE', '1-BIT', 'FLOYD–STEINBERG', 'BAYER', 'RISOGRAPH', 'CMYK', 'ASCII', tr('BLAUES RAUSCHEN'), 'KUWAHARA', tr('PIXELSORTIERUNG'), 'XDoG', 'FLUID', tr('KUPFERSTICH'), tr('MOSAIK')];
  const mq = words.map(w => tr(w) + ' · ').join('');
  { const mqTrack = $('.marquee .track'); if (mqTrack) mqTrack.append(h('span', { text: mq }), h('span', { text: mq })); }


  /* ================= v3: stage probe (crosshair, loupe, colour), pick + lens tools ================= */
  const probe = { on: false, inside: false, pending: false, sx: 0, sy: 0, uv: [0, 0], hex: '#000000' };
  let lensHover = false, lensPt = [0.5, 0.5];
  const xhEl = $('#xhair'), prEl = $('#probe'), loupe = $('#loupe'), lctx = loupe.getContext('2d');
  function probeMove(e) {
    const sr = stage.getBoundingClientRect();
    probe.sx = e.clientX - sr.left; probe.sy = e.clientY - sr.top; probe.uv = frameUV(e);
    probe.inside = probe.uv[0] >= 0 && probe.uv[0] <= 1 && probe.uv[1] >= 0 && probe.uv[1] <= 1 && !e.target.closest('.stage-ui');
    probe.pending = true;
    if (tool === 'lens') { lensHover = probe.inside; lensPt = probe.uv; dirty = true; }
  }
  stage.addEventListener('pointerleave', () => { probe.inside = false; probe.pending = true; if (lensHover) { lensHover = false; dirty = true; } });
  function lensState() {
    if (tool === 'lens' && lensHover) return { on: true, pt: lensPt, rad: S.lens.rad, str: S.lens.str, mode: S.lens.mode === 'ripple' ? 1 : 0 };
    return null;
  }
  /* Stufe 14 A1c/B1-19: Lupe und Fadenkreuz nur mit Pipette, gehaltener Alt-Taste oder wenn der Knopf (I) sie eingeschaltet hat */
  let altDown = false;
  addEventListener('keydown', e => { if (e.key === 'Alt' && !altDown) { altDown = true; probe.pending = true; } });
  addEventListener('keyup', e => { if (e.key === 'Alt' && altDown) { altDown = false; probe.pending = true; } });
  addEventListener('blur', () => { if (altDown) { altDown = false; probe.pending = true; } });
  function toggleProbe() { probe.on = !probe.on; $('#btnProbe').setAttribute('aria-pressed', String(probe.on)); probe.pending = true; try { localStorage.setItem('dotlab.probe', probe.on ? '1' : '0'); } catch (e) { /* ignore */ } }
  function probeTick() {
    if (!probe.pending && !(probe.inside && dirtyRendered)) return;
    probe.pending = false; dirtyRendered = false;
    const show = (probe.on || altDown || tool === 'pick') && probe.inside && !(drag && drag.split);
    stage.classList.toggle('onimg', probe.inside);
    xhEl.hidden = !show; prEl.hidden = !show;
    if (!show) return;
    xhEl.style.setProperty('--x', probe.sx + 'px'); xhEl.style.setProperty('--y', probe.sy + 'px');
    const L = eng.last; if (!L) return;
    const W = L.W, H = L.H, n = 11, cx = clamp(Math.floor(probe.uv[0] * W), 0, W - 1), cy = clamp(Math.floor(probe.uv[1] * H), 0, H - 1);
    const x0 = clamp(cx - 5, 0, Math.max(0, W - n)), y0 = clamp(cy - 5, 0, Math.max(0, H - n));
    let d;
    try { d = eng.readRegion(L.out, x0, y0, n, n); } catch (e) { return; }
    const cs = loupe.width / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const q = ((n - 1 - j) * n + i) * 4; lctx.fillStyle = 'rgb(' + d[q] + ',' + d[q + 1] + ',' + d[q + 2] + ')'; lctx.fillRect(i * cs, j * cs, cs, cs);
    }
    lctx.strokeStyle = 'rgba(128,128,128,.35)'; lctx.lineWidth = 1; lctx.beginPath();
    for (let i = 1; i < n; i++) { lctx.moveTo(i * cs + 0.5, 0); lctx.lineTo(i * cs + 0.5, loupe.height); lctx.moveTo(0, i * cs + 0.5); lctx.lineTo(loupe.width, i * cs + 0.5); }
    lctx.stroke();
    const ci = cx - x0, cj = n - 1 - (cy - y0), q = ((cy - y0) * n + ci) * 4;
    lctx.strokeStyle = '#ff3b1f'; lctx.lineWidth = 2; lctx.strokeRect(ci * cs + 1, cj * cs + 1, cs - 2, cs - 2);
    probe.hex = '#' + [d[q], d[q + 1], d[q + 2]].map(v => v.toString(16).padStart(2, '0')).join('');
    const ref = refCache[0] ? refCache : refSize();
    $('#prXY').textContent = 'X ' + String(Math.round(probe.uv[0] * ref[0])).padStart(4, '0') + '  Y ' + String(Math.round((1 - probe.uv[1]) * ref[1])).padStart(4, '0');
    $('#prHex').textContent = probe.hex.toUpperCase(); $('#prSw').style.background = probe.hex;
    $('#prLum').textContent = 'L ' + Math.round((0.2126 * d[q] + 0.7152 * d[q + 1] + 0.0722 * d[q + 2]) / 2.55) + '%';
    const sr = stage.getBoundingClientRect(), bw = prEl.offsetWidth || 170, bh = prEl.offsetHeight || 190;
    let lx = probe.sx + 26, ly = probe.sy + 26;
    if (lx + bw > sr.width - 8) lx = probe.sx - bw - 26;
    if (ly + bh > sr.height - 60) ly = probe.sy - bh - 26;
    prEl.style.transform = 'translate(' + Math.max(6, lx) + 'px,' + Math.max(6, ly) + 'px)';
  }
  let dirtyRendered = false;
  function pickColor() {
    probeTick();
    const hx = probe.hex;
    if (S.col.colors.length < 32) { S.col.colors.push(hx); S.col.key = 'custom'; invalidate(); refreshPanels(['color']); }
    try { navigator.clipboard.writeText(hx.toUpperCase()); } catch (e) { /* ignore */ }
    toast(tr('Farbe {c} zur Palette hinzugefügt und kopiert', { c: hx.toUpperCase() }));
  }

  /* ================= v3: text & logo layer ================= */
  const TEXT_FONTS = [['Peppermoth Display', 'Display'], ['Segoe UI', 'System'], ['Peppermoth Mono', 'Mono'], ['Peppermoth Pixel', tr('Pixel')], ['Georgia', 'Serif'], ['Impact', 'Impact']];
  let txtCache = { key: '', cv: null }, logoImg = null, logoSrc = null;
  /* Logo-Speicher: S.text.logo ist null oder 'logo:<hash>'; die Data-URL liegt in LOGOS (RAM) und IndexedDB. */
  const LOGOS = {};
  let idbP = null;
  function idbOpen() {
    if (!idbP) idbP = new Promise((res, rej) => {
      try { const q = indexedDB.open('dotlab', 1); q.onupgradeneeded = () => q.result.createObjectStore('blobs'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); } catch (e) { rej(e); }
    });
    return idbP;
  }
  function idbPut(key, val) { return idbOpen().then(db => new Promise((res, rej) => { const tx = db.transaction('blobs', 'readwrite'); tx.objectStore('blobs').put(val, key); tx.oncomplete = () => res(true); tx.onerror = () => rej(tx.error); })).catch(e => { window.DotLog && DotLog.add('idb', 'Logo nicht gespeichert: ' + (e && e.message || e)); return false; }); }
  function idbGet(key) { return idbOpen().then(db => new Promise((res, rej) => { const q = db.transaction('blobs').objectStore('blobs').get(key); q.onsuccess = () => res(q.result || null); q.onerror = () => rej(q.error); })).catch(() => null); }
  function logoHash(u) { let h = 0x811c9dc5; for (let i = 0; i < u.length; i++) { h ^= u.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16) + '-' + u.length.toString(16); }
  function logoStore(dataUrl) { const k = 'logo:' + logoHash(dataUrl); LOGOS[k] = dataUrl; idbPut(k, dataUrl); return k; }
  async function inlineLogo(st) {
    const l = st && st.text && st.text.logo;
    if (typeof l === 'string' && l.startsWith('logo:')) { const u = LOGOS[l] || await idbGet(l); st.text.logo = u || null; }
    return st;
  }
  function syncLogo() {
    let src = S.text.logo;
    if (typeof src === 'string' && src.startsWith('data:')) { src = S.text.logo = logoStore(src); }
    if (src === logoSrc) return;
    logoSrc = src; logoImg = null;
    if (!src) return;
    const load = u => { if (logoSrc !== src) return; const im = new Image(); im.onload = () => { if (logoSrc === src) { logoImg = im; txtCache.key = ''; dirty = true; } }; im.src = u; };
    if (LOGOS[src]) load(LOGOS[src]);
    else idbGet(src).then(u => { if (u) { LOGOS[src] = u; load(u); } });
  }
  function textOverlay(W, H, k, t) {
    syncLogo();
    const key = DotTexts.key(W, H, t, logoImg ? logoSrc : 0, fontsTick);
    if (txtCache.key === key) return txtCache.cv;
    const cv = txtCache.cv && txtCache.cv.width === W && txtCache.cv.height === H ? txtCache.cv : document.createElement('canvas');
    cv.width = W; cv.height = H;
    const x = cv.getContext('2d'); x.clearRect(0, 0, W, H);
    const ids = DotTexts.parts(t);   // Stufe 12 A2: Bloecke mit Maske "Wo?" liegen auf eigenen Canvas (cv.parts), engine.js textCompose mischt sie durch ihre Maske
    DotTexts.draw(x, t, W, H, { logo: logoImg, fonts: document.fonts, part: ids.length ? 'plain' : undefined });   // Zeichnen und Layout: texts.js
    const pool = txtCache.pool || [];
    cv.parts = ids.map((id, i) => {
      const pc = pool[i] || (pool[i] = document.createElement('canvas')); pc.width = W; pc.height = H;
      const px = pc.getContext('2d'); px.clearRect(0, 0, W, H);
      DotTexts.draw(px, t, W, H, { logo: null, fonts: document.fonts, part: id });
      return { id, cv: pc };
    });
    txtCache = { key, cv, pool };
    return cv;
  }
  let fontsTick = 0;
  if (document.fonts) document.fonts.addEventListener('loadingdone', () => { fontsTick++; dirty = true; });
  function buildTextGroup(p) {
    const t = S.text, g = group(p, tr('Text & Logo'), t.on);
    toggle(g, 'text.on', tr('Ebene aktiv'));
    const ta = h('textarea', { rows: 2, 'aria-label': 'Text', value: t.text });
    ta.oninput = () => { t.text = ta.value; if (!t.on) { t.on = true; } invalidate(); };
    g.append(h('div', { class: 'row' }, h('label', { text: tr('Text (Zeilenumbruch erlaubt)') }), ta));
    select(g, 'text.font', tr('Schrift'), TEXT_FONTS, () => { if (document.fonts) document.fonts.load('700 40px "' + S.text.font + '"').then(() => { fontsTick++; dirty = true; }).catch(() => {}); });
    seg(g, 'text.weight', tr('Stärke'), [[400, tr('Normal')], [700, tr('Fett')], [900, 'Black']]);
    slider(g, 'text.size', tr('Größe'), 0.02, 0.8, 0.005, { def: 0.16 });
    slider(g, 'text.x', tr('Position X'), 0, 1, 0.005, { def: 0.5 });
    slider(g, 'text.y', tr('Position Y'), 0, 1, 0.005, { def: 0.5 });
    slider(g, 'text.rot', tr('Drehung'), -180, 180, 1, { def: 0, unit: '°' });
    slider(g, 'text.spacing', tr('Laufweite'), -0.2, 1, 0.005, { def: 0 });
    color(g, 'text.color', tr('Farbe'));
    slider(g, 'text.outline', tr('Kontur'), 0, 0.1, 0.001, { def: 0 });
    color(g, 'text.outlineColor', tr('Konturfarbe'));
    toggle(g, 'text.after', tr('Über dem Stil (ohne Stilwirkung)'));
    /* Stufe 6 D S4: Verformung, Stapeln, Fläche füllen, Material (texts.js) */
    const rebuild = () => refreshPanels(['text']);
    select(g, 'text.warp.type', tr('Biegen'), [['none', tr('Aus')], ['bogen', tr('Bogen')], ['welle', tr('Welle')]], rebuild);
    if (t.warp && t.warp.type !== 'none') slider(g, 'text.warp.amt', tr('Biegen-Stärke'), -1, 1, 0.01, { def: 0.5 });
    slider(g, 'text.stack.n', tr('Stapeln'), 1, 12, 1, { def: 1 });
    if (t.stack && t.stack.n > 1) slider(g, 'text.stack.dy', tr('Stapel-Abstand'), -0.5, 0.5, 0.01, { def: 0.1 });
    slider(g, 'text.squash', tr('Breite'), 0.4, 2.5, 0.01, { def: 1 });
    slider(g, 'text.alpha', tr('Deckkraft'), 0.05, 1, 0.01, { def: 1 });
    toggle(g, 'text.fill', tr('Fläche füllen (versetzte Zeilen)'));
    if (window.DotMaterial) {
      select(g, 'text.mat.id', tr('Material'), [['none', tr('Aus')]].concat(DotMaterial.MAT_IDS.map(id => [id, tr(DotMaterial.MATERIALS[id].label)])), rebuild);
      if (t.mat && t.mat.id !== 'none') slider(g, 'text.mat.amt', tr('Material-Stärke'), 0, 1, 0.01, { def: 1 });
    }
    buildMoreBlocks(g, t);
    g.append(h('div', { class: 'btns' }, btn(tr('Logo laden …'), () => $('#logoFile').click(), 'small'), t.logo ? btn(tr('Logo entfernen'), () => { t.logo = null; invalidate(); refreshPanels(['text']); }, 'small ghost') : null));
    if (t.logo) { slider(g, 'text.logoScale', tr('Logo-Größe'), 0.02, 1, 0.005); slider(g, 'text.logoX', tr('Logo X'), 0, 1, 0.005); slider(g, 'text.logoY', tr('Logo Y'), 0, 1, 0.005); }
    hint(g, tr('Text und Logo werden vor dem Stil eingefügt und mit dem Stil bearbeitet (Dither, Halftone, ASCII …). Transparente PNG/SVG-Logos wirken am besten.'));
  }
  /* Weitere Textblöcke (höchstens 3): Text, Größe, Position; alles Weitere (Biegen, Stapeln …) über die Belegungen der Schrift */
  function buildMoreBlocks(g, t) {
    if (!Array.isArray(t.more)) t.more = [];
    t.more.forEach((m, i) => {
      const box = h('div', { class: 'row' }, h('label', { text: tr('Textblock {n}', { n: i + 2 }) }));
      const inp = h('input', { type: 'text', 'aria-label': tr('Text von Block {n}', { n: i + 2 }), value: m.text || '' });
      inp.oninput = () => { m.text = inp.value; invalidate(); };
      box.append(inp); g.append(box);
      slider(g, 'text.more.' + i + '.size', tr('Größe'), 0.02, 0.8, 0.005, { def: 0.05, noMod: true });
      slider(g, 'text.more.' + i + '.x', tr('Position X'), 0, 1, 0.005, { def: 0.5, noMod: true });
      slider(g, 'text.more.' + i + '.y', tr('Position Y'), 0, 1, 0.005, { def: 0.2, noMod: true });
      slider(g, 'text.more.' + i + '.rot', tr('Drehung'), -180, 180, 1, { def: 0, unit: '°', noMod: true });   /* Stufe 14 D2A (B2-05): Drehung und Farbe wie beim ersten Block */
      if (!m.color) m.color = t.color;
      color(g, 'text.more.' + i + '.color', tr('Farbe'));
      g.append(h('div', { class: 'btns' }, btn(tr('Block entfernen'), () => { t.more.splice(i, 1); invalidate(); refreshPanels(['text']); }, 'small ghost')));
    });
    if (t.more.length < DotTexts.MAX_MORE) g.append(h('div', { class: 'btns' }, btn(tr('+ Textblock'), () => {
      /* Stufe 14 D2A (B2-05): der neue Block sitzt unter dem untersten Block (Rand 0,08), mit der Farbe des ersten */
      const lowest = t.more.reduce((a, q) => Math.max(a, +q.y || 0), +t.y || 0.5);
      t.more.push(Object.assign({}, DotTexts.DEF, { text: 'TEXT', size: Math.max(0.05, Math.round((+t.size || 0.085) * 0.7 * 1000) / 1000), x: +t.x || 0.5, y: Math.min(0.92, Math.round((lowest + 0.12) * 100) / 100), weight: 700, font: t.font, color: t.color }));
      t.on = true; invalidate(); refreshPanels(['text']);
      const lab = tr('Text von Block {n}', { n: t.more.length + 1 });
      setTimeout(() => { const nb = $('input[aria-label="' + lab + '"]'); if (nb) { nb.scrollIntoView({ block: 'nearest' }); nb.focus(); nb.select(); } }, 80);   /* sofort bearbeitbar (nach dem Neuaufbau der Karte) */
    }, 'small')));
  }
  $('#logoFile').addEventListener('change', e => {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader(); r.onload = () => { S.text.logo = logoStore(String(r.result)); S.text.on = true; invalidate(); refreshPanels(['text']); toast(tr('Logo geladen')); }; r.readAsDataURL(f);
    e.target.value = '';
  });

  /* ================= v3: geometry layer ================= */
  const geoCanvas = document.createElement('canvas');
  function geoOverlay(W, H, k, p, px, ew, eh, t) { return window.DotGeo ? DotGeo.draw(geoCanvas, W, H, k, p, px, ew, eh, t) : null; }

  /* ================= v3: shape shifter UI ================= */
  function buildShapesUI(p) {
    const ss = S.style.shapes;
    let g = group(p, tr('Formwandler · Bänder'));
    hint(g, tr('Jedes Helligkeitsband (von dunkel bis hell) bekommt eine eigene Form, Größe und Farbe. So entstehen eigene Dither-Verfahren.'));
    const n = ss.bands.length;
    ss.bands.forEach((b, i) => {
      const card = h('div', { class: 'band' });
      const c = h('input', { type: 'color', value: b.color, 'aria-label': tr('Farbe Band {n}', { n: i + 1 }) });
      c.oninput = () => { b.color = c.value; invalidate(); };
      const lo = Math.round(i / n * 100), hi = Math.round((i + 1) / n * 100);
      card.append(h('div', { class: 'band-h' }, h('b', { text: tr('Band {n}', { n: i + 1 }) }), h('em', { text: i === 0 ? tr('dunkelste') : i === n - 1 ? tr('hellste') : tr('mittel') }), c,
        n > 2 ? ibtn('×', tr('Band entfernen'), () => { ss.bands.splice(i, 1); invalidate(); refreshPanels(['style']); }) : null));
      const pick = h('div', { class: 'shapepick' });
      D.SS_SHAPES.forEach(sh => {
        const bt = h('button', { type: 'button', class: 'shape' + (b.shape === sh[0] ? ' on' : ''), title: sh[2], 'aria-label': sh[2] }, ic('s-' + sh[0]));
        bt.onclick = () => { b.shape = sh[0]; $$('.shape', pick).forEach(x => x.classList.toggle('on', x === bt)); invalidate(); };
        pick.append(bt);
      });
      card.append(pick);
      slider(card, 'style.shapes.bands.' + i + '.w', tr('Bandgröße'), 0.1, 3, 0.01, { def: 1 });
      slider(card, 'style.shapes.bands.' + i + '.size', tr('Formgröße'), 0.1, 2.2, 0.01, { def: 1 });
      void lo; void hi;
      g.append(card);
    });
    g.append(h('div', { class: 'btns' },
      n < 6 ? btn(tr('+ Band'), () => { ss.bands.push({ shape: 'circle', w: 1, size: 1, color: '#ffffff' }); invalidate(); refreshPanels(['style']); }, 'small') : null,
      btn(tr('Zufallsformen'), () => { ss.bands.forEach(b => { b.shape = D.SS_SHAPES[Math.floor(Math.random() * (D.SS_SHAPES.length - 1))][0]; b.size = +(0.6 + Math.random() * 0.7).toFixed(2); }); invalidate(); refreshPanels(['style']); }, 'small'),
      btn(tr('Farben aus Palette'), () => { const pc = S.col.colors.slice().sort((a, b) => lumHex(a) - lumHex(b)); ss.bands.forEach((b, i) => { b.color = pc[Math.round(i / Math.max(1, ss.bands.length - 1) * (pc.length - 1))]; }); ss.bg = pc[0]; invalidate(); refreshPanels(['style']); }, 'small'),
      btn(tr('Umkehren'), () => { ss.bands.reverse(); invalidate(); refreshPanels(['style']); }, 'small')));
    g = group(p, tr('Formwandler · Gitter'));
    ctlStrip(slider(g, 'style.shapes.cell', tr('Zellgröße'), 3, 80, 0.5, { def: 14, unit: ' px' }));
    slider(g, 'style.shapes.sizeLum', tr('Größe nach Helligkeit'), 0, 1, 0.01, { def: 0.6 });
    slider(g, 'style.shapes.jitter', tr('Streuung'), 0, 1, 0.01, { def: 0 });
    slider(g, 'style.shapes.rot', tr('Drehung'), 0, 360, 1, { def: 0, unit: '°' });
    slider(g, 'style.shapes.spin', tr('Zufallsdrehung'), 0, 1, 0.01, { def: 0 });
    slider(g, 'style.shapes.swirl', tr('Drehbewegung (animiert)'), 0, 3, 0.01, { def: 0 });
    toggle(g, 'style.shapes.hex', tr('Wabenversatz'));
    seg(g, 'style.shapes.color', tr('Farbe'), [['band', tr('Bandfarben')], ['source', tr('Bildfarben')]]);
    color(g, 'style.shapes.bg', tr('Hintergrund'));
    g = group(p, tr('Form-Code'), false);
    hint(g, tr('Teile oder speichere deine Formkombination als kurzen Code.'));
    const code = h('input', { type: 'text', value: shapeCode(), 'aria-label': tr('Form-Code'), readonly: true });
    g.append(h('div', { class: 'row' }, code));
    g.append(h('div', { class: 'btns' }, btn(tr('Kopieren'), () => { try { navigator.clipboard.writeText(code.value); toast(tr('Form-Code kopiert')); } catch (e) { code.select(); } }, 'small'),
      btn(tr('Code einfügen …'), () => { const v = prompt(tr('Form-Code einfügen')); if (!v) return; try { const o = JSON.parse(decodeURIComponent(escape(atob(v.trim().replace(/^DL1:/, ''))))); Object.assign(ss, o); invalidate(); refreshPanels(['style']); toast(tr('Form-Code übernommen')); } catch (e) { toast(tr('Code ungültig'), true); } }, 'small')));
  }
  function shapeCode() { const ss = S.style.shapes; return 'DL1:' + btoa(unescape(encodeURIComponent(JSON.stringify({ bands: ss.bands, cell: ss.cell, hex: ss.hex, sizeLum: ss.sizeLum, bg: ss.bg, spin: ss.spin })))); }
  const lumHex = c => { const v = DotHex(c); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };

  /* ================= v3: audio reactive ================= */
  function audioInit() {
    if (AU.ctx) { if (AU.ctx.state === 'suspended') AU.ctx.resume(); return; }
    AU.ctx = new (window.AudioContext || window.webkitAudioContext)();
    AU.an = AU.ctx.createAnalyser(); AU.an.fftSize = 2048; AU.an.smoothingTimeConstant = 0.55;
    AU.data = new Uint8Array(AU.an.frequencyBinCount);
    AU.dest = AU.ctx.createMediaStreamDestination();
    if (AU.ctx.state === 'suspended') AU.ctx.resume().catch(() => { /* ohne Nutzeraktion ggf. gesperrt */ });
  }
  function audioStop() {
    if (AU.el) { AU.el.pause(); AU.el = null; }
    if (AU.mic) { AU.mic.getTracks().forEach(t => t.stop()); AU.mic = null; }
    if (AU.src) { try { AU.src.disconnect(); } catch (e) { /* ignore */ } AU.src = null; }
    AU.active = false; AU.name = ''; Object.keys(AU.vals).forEach(k => { AU.vals[k] = 0; });
    invalidate(); refreshPanels(['motion']);
  }
  function audioFile(f) {
    audioStop(); audioInit();
    const el = new Audio(); el.src = URL.createObjectURL(f); el.loop = true;
    AU.el = el; AU.src = AU.ctx.createMediaElementSource(el);
    AU.src.connect(AU.an); AU.src.connect(AU.ctx.destination); AU.src.connect(AU.dest);
    el.play().catch(() => {}); AU.active = true; AU.name = f.name;
    if (!Object.values(S.mod).some(m => AUDIO_SHAPES[m.shape])) audioQuickMap();
    refreshPanels(['motion']); invalidate(); toast(tr('Audio: {name}', { name: f.name }));
  }
  async function audioMic() {
    try {
      audioStop(); audioInit();
      AU.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      AU.src = AU.ctx.createMediaStreamSource(AU.mic); AU.src.connect(AU.an);
      AU.active = true; AU.name = tr('Mikrofon');
      if (!Object.values(S.mod).some(m => AUDIO_SHAPES[m.shape])) audioQuickMap();
      refreshPanels(['motion']); invalidate(); toast(tr('Mikrofon aktiv'));
    } catch (e) { toast(tr('Mikrofon nicht verfügbar: {m}', { m: e.message }), true); }
  }
  // sensible default: bass drives the main "size" control of the current style
  function audioQuickMap() {
    const m = S.style.mode;
    const path = { halftone: 'style.ht.dot', ascii: 'style.ascii.gamma', raster: 'style.bias', ed: 'adj.exposure', shapes: 'style.shapes.sizeLum', contour: 'style.contour.levels', mosaic: 'style.mosaic.gap', none: 'adj.exposure' }[m] || 'adj.exposure';
    if (!rangeOf(path)) return;
    S.mod[path] = { amp: 0.5, rate: 1, shape: 'bass' };
    const fx = S.fx.find(e => e.on && (e.id === 'glow' || e.id === 'rgbsplit'));
    if (fx) S.mod['fx#' + fx.uid + '.' + (fx.id === 'glow' ? 'amt' : 'amt')] = { amp: 0.6, rate: 1, shape: 'beat' };
    refreshPanels(); markMod(path, true);
  }
  function audioTick(now) {
    if (!AU.active || !AU.an) return;
    AU.an.getByteFrequencyData(AU.data);
    const hz = AU.ctx.sampleRate / AU.an.fftSize, band = (lo, hi) => { let s = 0, n = 0; for (let i = Math.max(1, Math.floor(lo / hz)); i <= Math.min(AU.data.length - 1, Math.ceil(hi / hz)); i++) { s += AU.data[i]; n++; } return n ? s / n / 255 : 0; };
    const sens = AU.sens, sh = v => Math.min(1, Math.pow(v * sens * 1.35, 1.4));
    const nb = sh(band(25, 160)), nm = sh(band(160, 2200)), nh = sh(band(2200, 12000)), nl = sh(band(25, 12000));
    const V = AU.vals, rel = 0.86;
    V.bass = Math.max(nb, V.bass * rel); V.mid = Math.max(nm, V.mid * rel); V.high = Math.max(nh, V.high * rel); V.level = Math.max(nl, V.level * rel);
    if (nb > AU.avg * 1.32 && nb > 0.28 && now - AU.lastBeat > 180) { V.beat = 1; AU.lastBeat = now; } else V.beat *= 0.86;
    AU.avg = AU.avg * 0.97 + nb * 0.03;
    const cv = $('#auMeter');
    if (cv && cv.offsetParent) {
      const x = cv.getContext('2d'), w = cv.width, hh = cv.height; x.clearRect(0, 0, w, hh);
      [['BASS', V.bass], [tr('MITTE'), V.mid], [tr('HÖHE'), V.high], [tr('PEGEL'), V.level], ['BEAT', V.beat]].forEach(([l, v], i) => {
        const bw = w / 5 - 6, bx = i * (w / 5) + 3, bh = (hh - 14) * v;
        x.fillStyle = 'rgba(128,128,128,.25)'; x.fillRect(bx, 0, bw, hh - 14);
        x.fillStyle = i === 4 ? '#ec008c' : '#ff3b1f'; x.fillRect(bx, hh - 14 - bh, bw, bh);
        x.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--ink'); x.font = '700 9px "Peppermoth Mono", monospace'; x.fillText(l, bx, hh - 3);
      });
    }
  }
  function buildAudioGroup(p) {
    const g = group(p, tr('Audio-Reaktion'), AU.active);
    hint(g, tr('Musik oder Mikrofon steuern jeden Regler: das Wellen-Symbol am Regler anklicken und eine Tonquelle (Bass, Mitten, Höhen, Pegel, Beat) wählen.'));
    g.append(h('div', { class: 'btns' }, btn(tr('Audiodatei …'), () => $('#audioFile').click(), 'small primary'), btn(tr('Mikrofon'), audioMic, 'small'), AU.active ? btn(tr('Stopp'), audioStop, 'small ghost') : null));
    if (AU.active) {
      g.append(h('p', { class: 'srcinfo', text: AU.name }));
      g.append(h('canvas', { id: 'auMeter', class: 'meter', width: 300, height: 64 }));
      const mk = (lab, get, set, min, max, step, fmt) => { const i = h('input', { type: 'range', min, max, step, value: get() }), o = h('output', { text: fmt(get()) }); i.oninput = () => { set(+i.value); o.textContent = fmt(+i.value); }; g.append(h('div', { class: 'row' }, h('label', { text: lab }), o, h('div', { class: 'sl plain' }, i))); };
      mk(tr('Empfindlichkeit'), () => AU.sens, v => { AU.sens = v; }, 0.2, 4, 0.01, v => v.toFixed(2) + '×');
      if (AU.el) mk(tr('Lautstärke'), () => AU.el.volume, v => { AU.el.volume = v; }, 0, 1, 0.01, v => Math.round(v * 100) + '%');
      g.append(h('div', { class: 'btns' }, btn(tr('Bass auf Hauptregler'), () => { audioQuickMap(); invalidate(); toast(tr('Bass steuert jetzt den Hauptregler')); }, 'small')));
    }
  }
  $('#audioFile').addEventListener('change', e => { const f = e.target.files[0]; if (f) audioFile(f); e.target.value = ''; });

  /* ================= v3: Windows live wallpaper ================= */
  const WP = { on: /[?&]wp=1/.test(location.search), fps: 30, scale: 0.75, mouse: true, paused: false, last: 0, prev: null };
  const WPO = { fps: 30, scale: 0.75, mouse: true, pauseFull: true, monitor: 'primary', audio: 'off' };   /* I9: audio = Musik im Hintergrund: 'off' | 'mic' */
  try { Object.assign(WPO, JSON.parse(localStorage.getItem('dotlab.wpo') || '{}')); } catch (e) { /* ignore */ }
  const saveWPO = () => { try { localStorage.setItem('dotlab.wpo', JSON.stringify(WPO)); } catch (e) { /* ignore */ } };
  BUILD.desktop = p => buildWallpaperGroup(p);
  function buildWallpaperGroup(p) {
    const g = group(p, tr('Windows-Hintergrund'), !!bridge, tr('Live'));
    if (!bridge) { hint(g, tr('Nur in der Desktop-App: Die aktuelle Einstellung läuft dann animiert hinter den Desktop-Symbolen.')); return; }
    const st = h('p', { class: 'wpstat', text: tr('Status wird geprüft …') }); g.append(st);
    hint(g, tr('Quelle, Stil, Effekte, Modulation und Fluid laufen live hinter den Desktop-Symbolen weiter. Bewegst du die Maus über den Desktop, reagiert das Fluid.'));
    const segL = (label, key, opts) => { const w = h('div', { class: 'seg' }); opts.forEach(o => { const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(WPO[key] === o[0]), text: o[1] }); b.onclick = () => { WPO[key] = o[0]; saveWPO(); $$('button', w).forEach(x => x.setAttribute('aria-checked', String(x === b))); }; w.append(b); }); g.append(h('div', { class: 'row' }, h('label', { text: label }), w)); };
    segL(tr('Bildrate'), 'fps', [[15, '15'], [30, '30'], [60, '60 FPS']]);
    segL(tr('Qualität'), 'scale', [[0.5, '50%'], [0.75, '75%'], [1, '100%']]);
    segL(tr('Bildschirm'), 'monitor', [['primary', tr('Hauptbildschirm')], ['all', tr('Alle')]]);
    const tg = (label, key) => { const id = 'c' + (fid++), c = h('input', { type: 'checkbox', id, checked: !!WPO[key], role: 'switch' }); c.onchange = () => { WPO[key] = c.checked; saveWPO(); }; g.append(h('div', { class: 'row inline tog' }, h('label', { for: id, text: label }), c)); };
    segL(tr('Musik'), 'audio', [['off', tr('Aus')], ['mic', tr('Mikrofon')]]);
    hint(g, tr('Musik: Mit „Mikrofon“ hört der Hintergrund auf den Ton und bewegt jeden Regler mit einer Tonquelle. Für den Ton des Computers wähle in den Windows-Toneinstellungen „Stereomix“ als Standard-Aufnahmegerät, falls dein Gerät das anbietet. Die Tageszeit braucht nichts davon.'));
    tg(tr('Maus-Interaktion (Fluid folgt der Maus)'), 'mouse');
    tg(tr('Bei Vollbild-Programmen pausieren'), 'pauseFull');
    g.append(h('div', { class: 'btns' }, btn(tr('Als Live-Hintergrund'), wallpaperStart, 'primary'), btn(tr('Stoppen'), async () => { await bridgeCall({ cmd: 'wallpaperStop' }); toast(tr('Live-Hintergrund gestoppt')); refreshPanels(['desktop']); }, 'small'),
      btn(tr('Standbild als Hintergrund'), setStaticWallpaper, 'small')));
    const aid = 'c' + (fid++), auto = h('input', { type: 'checkbox', id: aid, role: 'switch' });
    auto.onchange = async () => { const r = await bridgeCall({ cmd: 'autostart', on: auto.checked }); toast(r && r.ok ? (auto.checked ? tr('Startet jetzt mit Windows') : tr('Autostart entfernt')) : tr('Autostart fehlgeschlagen'), !(r && r.ok)); };
    g.append(h('div', { class: 'row inline tog' }, h('label', { for: aid, text: tr('Live-Hintergrund mit Windows starten') }), auto));
    bridgeCall({ cmd: 'wallpaperStatus' }).then(r => { if (!r) return; st.textContent = r.running ? tr('Live-Hintergrund läuft') : tr('Kein Live-Hintergrund aktiv'); st.classList.toggle('on', !!r.running); auto.checked = !!r.autostart; });
  }
  async function wallpaperStart() {
    if (!bridge) return;
    let b64 = null, mime = null;
    if (S.src.kind === 'cam') { toast(tr('Die Webcam kann nicht als Hintergrund laufen. Nutze Bild, Video oder Generator.'), true); return; }
    busy(true, tr('Starte Live-Hintergrund …')); await nextFrame();
    try {
      if (S.src.kind === 'video' && (srcInfo.file || (mainClip && mainClip.url))) {
        const vb = srcInfo.file || await (await fetch(mainClip.url)).blob();
        if (vb.size > 600e6) throw new Error('Video ist größer als 600 MB');
        b64 = await blobB64(vb); mime = vb.type || 'video/mp4';
      } else if (S.src.kind !== 'gen' && srcInfo.el) {
        const c = document.createElement('canvas'); c.width = srcInfo.w; c.height = srcInfo.h; c.getContext('2d').drawImage(srcInfo.el, 0, 0);
        b64 = await blobB64(await new Promise(r => c.toBlob(r, 'image/png'))); mime = 'image/png';
      }
      const r = await bridgeCall({ cmd: 'wallpaperStart', config: JSON.stringify({ state: Object.assign(await inlineLogo(cloneOut()), { __v: STATE_VERSION }), opts: WPO, name: srcInfo.name, mask: S.depth.on && srcInfo.subject ? DotDepth.packMask(srcInfo.subject) : null }), b64, mime });
      if (r && r.ok) toast(tr('Live-Hintergrund läuft. Stoppen über das Tray-Symbol oder hier.')); else toast(tr('Fehler: {m}', { m: ((r && r.error) || tr('unbekannt')) }), true);
    } catch (e) { toast(tr('Fehler: {m}', { m: e.message }), true); }
    busy(false); refreshPanels(['desktop']);
  }
  async function setStaticWallpaper() {
    if (!bridge) return;
    const si = await bridgeCall({ cmd: 'screenInfo' }); if (!si || !si.w) return;
    const keep = { a: S.frame.aspect, res: S.frame.res };
    S.frame.aspect = si.w + ':' + si.h; S.frame.res = Math.max(si.w, si.h);
    busy(true, tr('Rendere Hintergrundbild {w}×{h} …', { w: si.w, h: si.h })); await nextFrame();
    try {
      const res = renderOffscreen(1), c = rtToCanvas(res.out, res.W, res.H);
      const r = await bridgeCall({ cmd: 'setStatic', b64: await blobB64(await new Promise(rr => c.toBlob(rr, 'image/png'))) });
      if (r && r.ok) toast(tr('Hintergrundbild gesetzt')); else toast(tr('Fehler: {m}', { m: ((r && r.error) || tr('unbekannt')) }), true);
    } catch (e) { toast(tr('Fehler: {m}', { m: e.message }), true); }
    S.frame.aspect = keep.a; S.frame.res = keep.res; freeExportTargets(); busy(false); invalidate();
  }
  // wallpaper page: receive state from the host, render fullscreen without UI
  async function wpBoot() {
    document.body.classList.add('wp');
    document.body.append(out);
    if (!bridge) return;
    const r = await bridgeCall({ cmd: 'wallpaperGet' });
    if (!r || !r.ok) return;
    const cfg = JSON.parse(r.config), st = cfg.state, opts = cfg.opts || {};
    if (stateVer(st) > STATE_VERSION) return;
    WP.fps = opts.fps || 30; WP.scale = opts.scale || 0.75; WP.mouse = opts.mouse !== false;
    applyState(st, false);
    S.graph.on = !!(st.graph && st.graph.on && st.graph.nodes && st.graph.nodes.length);
    S.src = clone(st.src || { kind: 'gen' });
    const setFrame = () => { S.frame.aspect = innerWidth + ':' + innerHeight; S.frame.res = Math.max(64, Math.round(Math.max(innerWidth, innerHeight) * (devicePixelRatio || 1) * WP.scale)); S.frame.fit = 'cover'; dirty = true; edDirty = true; };
    setFrame(); addEventListener('resize', setFrame);
    if (WP.mouse) { S.fluid.on = true; S.fluid.relax = Math.max(S.fluid.relax, 0.35); }
    S.anim.play = true;
    if (cfg.mask) WP.mask = DotDepth.unpackMask(cfg.mask);   /* I2: Freistellmaske fuer die Tiefen-Ebenen */
    if (r.b64 && r.mime) {
      const blob = await (await fetch('data:' + r.mime + ';base64,' + r.b64)).blob();
      if (r.mime.startsWith('video/')) { lastFile = null; useVideo(URL.createObjectURL(blob), cfg.name); }
      else { const im = new Image(); im.onload = () => { const k = S.src.kind; useStill(im, im.naturalWidth, im.naturalHeight, cfg.name); if (k === 'gen') S.src.kind = 'gen'; setFrame(); }; im.src = URL.createObjectURL(blob); }
    }
    buildAtlas(); invalidate();
    if (opts.audio === 'mic') audioMic();   /* I9: Musikpegel im Live-Hintergrund (Mikrofon-Erlaubnis erteilt die Exe selbst) */
  }
  if (bridge) bridge.addEventListener('message', e => {
    const m = e.data; if (!m || !m.type) return;
    if (m.type === 'pause') { WP.paused = !!m.on; if (!m.on) { dirty = true; lastTs = performance.now(); } }
    else if (m.type === 'mouse' && WP.on && WP.mouse) {
      const uv = [m.x, 1 - m.y];
      if (WP.prev && S.fluid.on) { const dx = uv[0] - WP.prev[0], dy = uv[1] - WP.prev[1]; if (Math.abs(dx) + Math.abs(dy) > 0.0005 && Math.abs(dx) + Math.abs(dy) < 0.3) fluidPush(uv, dx, dy); }
      WP.prev = uv;
    }
    if (m.type === 'mouse' && WP.on && WP.mouse && S.depth.on) DotDepth.mouse(m.x * 2 - 1, 1 - m.y * 2, performance.now());   /* I2: Parallaxe folgt der Maus ueber dem Desktop */
  });
  $('#btnProbe').onclick = toggleProbe;
  $('#btnProbe').setAttribute('aria-pressed', 'false');
  try { if (localStorage.getItem('dotlab.probe') === '1') toggleProbe(); } catch (e) { /* ignore */ }

  /* ================= media layers (images / videos placed on the stage) ================= */
  const TRANSFERS = [['srgb', tr('sRGB / Rec.709 (Standard)')], ['linear', tr('Linear (HDR-Foto, EXR)')], ['pq', tr('PQ · HDR10 / Dolby Vision')], ['hlg', tr('HLG (HDR-TV, Handy)')],
    ['slog3', 'Sony S-Log3'], ['vlog', 'Panasonic V-Log'], ['logc3', 'ARRI LogC3'], ['clog3', 'Canon Log 3'], ['gamma24', tr('Gamma 2.4 (Rec.1886)')]];
  const GAMUTS = [['rec709', 'Rec.709 / sRGB'], ['rec2020', 'Rec.2020 (HDR)'], ['p3', 'Display P3 / DCI-P3'], ['sgamut3cine', 'S-Gamut3.Cine'], ['vgamut', 'V-Gamut'], ['awg3', 'ARRI Wide Gamut 3']];
  const TONES = [['aces', tr('ACES (filmisch)')], ['agx', tr('AgX (natürlich)')], ['hable', tr('Hable (Filmic)')], ['reinhard', tr('Reinhard (weich)')], ['clip', tr('Hart abschneiden')]];
  const ROLES = [['src', tr('In Quelle')], ['top', tr('Oben')], ['bg', tr('Hintergrund')]];
  const ROLE_TXT = { src: tr('läuft durch den Stil und alle Effekte'), top: tr('liegt über dem fertigen Bild'), bg: tr('erscheint dort, wo der Stil Papier lässt') };
  const MOTIONS = [['none', tr('Keine')], ['float', tr('Schweben')], ['drift', tr('Driften')], ['orbit', tr('Kreisen')], ['spin', tr('Drehen')], ['pulse', tr('Pulsieren')], ['zoom', 'Ken Burns'], ['shake', tr('Stop-Motion')]];
  const LOOPS = [['xfade', tr('Überblenden')], ['boomerang', tr('Bumerang')], ['cut', tr('Hart')], ['once', tr('Einmal')]];
  const LOOP_HINT = { xfade: tr('Das Ende blendet weich in den Anfang – kein harter Sprung.'), boomerang: tr('Vorwärts und rückwärts, ruckelfrei aus dem Speicher (Clips bis 15 s).'), cut: tr('Springt direkt zurück zum Anfang (ideal für GIFs, die schon als Schleife laufen).'), once: tr('Spielt einmal und bleibt auf dem letzten Bild stehen.') };
  const MEDIA = {}; // uid -> { asset, clip, w, h }
  let selUid = null, importRole = 'top';
  const histNow = () => { clearTimeout(histT); pushHist(); };
  const DotDObjSync = () => DotObjEdit.syncLook(S);
  const selLayer = () => S.layers.find(L => L.uid === selUid) || null;
  const fract1 = x => x - Math.floor(x);

  function layerMotion(L, t) {
    if (!L.motion || L.motion === 'none') return;
    const a = L.mAmt, tt = t * L.mSpeed;
    switch (L.motion) {
      case 'float': L.y += Math.sin(tt * 1.3) * 0.035 * a; L.x += Math.sin(tt * 0.7) * 0.025 * a; L.rot += Math.sin(tt * 0.9) * 3 * a; break;
      case 'drift': L.x += Math.sin(tt * 0.21) * 0.25 * a; L.y += Math.sin(tt * 0.17 + 1) * 0.12 * a; break;
      case 'orbit': L.x += Math.cos(tt) * 0.22 * a; L.y += Math.sin(tt) * 0.22 * a; break;
      case 'spin': L.rot += tt * 30 * a; break;
      case 'pulse': L.scale *= 1 + Math.sin(tt * 2.4) * 0.08 * a; break;
      case 'zoom': L.scale *= 1 + (0.5 - 0.5 * Math.cos(tt * 0.25)) * 0.3 * a; L.x += Math.sin(tt * 0.13) * 0.05 * a; L.y += Math.sin(tt * 0.11 + 2) * 0.03 * a; break;
      case 'shake': { const k = Math.floor(tt * 8), r = n => fract1(Math.sin(n * 127.1 + L.uid * 31.7) * 43758.5453) - 0.5; L.x += r(k) * 0.03 * a; L.y += r(k + 7) * 0.03 * a; L.rot += r(k + 3) * 5 * a; break; }
    }
  }
  const normLayers = ls => DotObjects.normalizeAll(ls, defaults(), id => D.fxDefaults(id));
  function newLayer(a, role) {
    const cols = S.col.colors.slice().sort((p, q) => lumHex(p) - lumHex(q));
    return {
      uid: uid++, name: a.name || tr('Ebene'), kind: a.kind, on: true, role, play: true, place: role === 'src' ? 'with' : role === 'top' ? 'asis' : undefined, look: null, shape: null, follow: false, locked: false,
      x: 0, y: 0, scale: role === 'top' ? 0.6 : 1, rot: 0, fit: role === 'top' ? 'contain' : 'cover', stretch: 1, flipX: false, flipY: false, tile: false,
      opacity: 1, blend: 'normal',
      exp: 0, con: 0, sat: 1, hue: 0, temp: 0, invert: false, duo: 0, duoA: cols[0] || '#141210', duoB: cols[cols.length - 1] || '#efeae0',
      key: 'none', keyCol: '#00b140', keyTol: 0.12, keySoft: 0.08, spill: 0.5, lumaLo: 0, lumaHi: 1,
      mask: 'rect', feather: 0, round: 0.3, edge: 'soft', cell: 8, cropL: 0, cropR: 0, cropT: 0, cropB: 0,
      paper: 'auto', paperCol: '#efeae0', paperTol: 0.18,
      transfer: a.hdr && a.linear ? 'linear' : 'srgb', gamut: 'rec709', tone: 'aces', ev: +(a.autoEV || 0).toFixed(2),
      motion: 'none', mAmt: 0.6, mSpeed: 1,
      v: { in: 0, out: 0, speed: 1, loop: a.kind === 'frames' ? 'cut' : 'xfade', fade: a.kind === 'frames' ? 0.25 : 0.6 }
    };
  }
  function shrinkFloat(fl, max) {
    if (Math.max(fl.w, fl.h) <= max) return fl;
    const sc = max / Math.max(fl.w, fl.h), w = Math.round(fl.w * sc), h = Math.round(fl.h * sc), d = new Float32Array(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const si = (Math.floor(y / sc) * fl.w + Math.floor(x / sc)) * 4, o = (y * w + x) * 4; d[o] = fl.data[si]; d[o + 1] = fl.data[si + 1]; d[o + 2] = fl.data[si + 2]; d[o + 3] = fl.data[si + 3]; }
    return { data: d, w, h };
  }
  function uploadLayerStill(id, a) {
    if (a.float) { const fl = shrinkFloat(a.float, Math.min(4096, eng.maxTex)); eng.layerFrame(id, 0, null, fl.w, fl.h, fl.data); }
    else { const f = fitImage(a.el, a.w, a.h); eng.layerFrame(id, 0, f.el, f.w, f.h); }
  }
  function addLayer(a, role, silent) {
    if (!ROLE_TXT[role]) role = 'top';   /* Stufe 12 A2: unbekannte Rolle (z. B. 'layer' aus Testskripten) zeigte unter „Rolle“ den Text „undefined.“; jetzt gilt 'top' */
    const L = newLayer(a, role);
    MEDIA[L.uid] = { asset: a, clip: a.clip || null, w: a.w, h: a.h };
    if (a.clip) { a.clip.cfg = L.v; eng.layerFrame(L.uid, 0, a.el, a.w, a.h); if (a.clip.play) a.clip.play(S.anim.play); } else uploadLayerStill(L.uid, a);
    S.layers.push(L); selUid = L.uid;
    invalidate();
    if (!silent) { showTab('media'); refreshPanels(['media']); setTool('layer'); }
    return L;
  }
  function removeLayer(id) {
    if (S.edit && S.edit.uid === id && window.DotObjEdit) DotObjEdit.leave(true);   /* B2: erst aus dem Objekt herausgehen */
    const gone = S.layers.find(L => L.uid === id); if (gone) DotObjects.clearShape(gone);
    S.layers = S.layers.filter(L => L.uid !== id);
    Object.keys(S.mod).forEach(k => { if (k.startsWith('ly#' + id + '.')) delete S.mod[k]; });
    const m = MEDIA[id]; if (m && m.clip && m.clip.A) { m.clip.A.pause(); m.clip.B.pause(); }
    if (selUid === id) selUid = null;
    invalidate(); refreshPanels(['media']); updateLayerBox();
  }
  function duplicateLayer(L) {
    const m = MEDIA[L.uid]; if (!m) return;
    if (S.edit && S.edit.uid === L.uid) DotDObjSync();
    const n = clone(L); n.uid = uid++; n.name = tr('{name} Kopie', { name: L.name }); n.x += 0.04; n.y -= 0.04;
    if (L.shape && L.shape.zone === DotObjects.ownKey(L)) { const zm = DotObjects.masks.get(L.shape.zone); if (zm) DotObjects.masks.set(DotObjects.ownKey(n), zm.data, zm.w, zm.h); n.shape.zone = DotObjects.ownKey(n); }   // O1: eigene Form mitkopieren
    let clip = null;
    if (m.clip && m.clip.kind === 'video') { clip = new DotMedia.VideoClip(m.clip.url, L.name); clip.cfg = n.v; clip.ready.then(() => { if (clip.play) clip.play(S.anim.play); }).catch(() => {}); }
    else if (m.clip) { clip = new DotMedia.FrameClip(m.clip.frames, m.clip.w, m.clip.h, L.name); clip.shared = true; clip.e = 0.37; }
    MEDIA[n.uid] = { asset: m.asset, clip, w: m.w, h: m.h };
    if (clip) eng.layerFrame(n.uid, 0, m.asset.el, m.w, m.h); else uploadLayerStill(n.uid, m.asset);
    S.layers.splice(S.layers.indexOf(L) + 1, 0, n); selUid = n.uid; invalidate(); refreshPanels(['media']);
  }
  function promoteLayer(L) {
    const m = MEDIA[L.uid]; if (!m) return;
    const a = m.asset, v = clone(L.v);
    delete MEDIA[L.uid]; removeLayer(L.uid);
    if (a.clip) { S.vloop = v; useClip(a, true); } else useAsset(a);
    srcInfo.info = a.info; showTab('src'); toast(tr('Ebene ist jetzt die Hauptquelle'));
  }
  // advance all layer clips; returns true if a new frame was uploaded
  function mediaTick(dt) {
    let ch = false; const live = new Set();
    for (const L of S.layers) {
      const m = MEDIA[L.uid]; if (!m || !m.clip || !L.on) continue;
      live.add(L.uid);
      m.clip.cfg = L.v;
      const fr = m.clip.update(dt, S.anim.play && L.play !== false);
      if (fr.changed && fr.a) { eng.layerFrame(L.uid, 0, fr.a, fr.w, fr.h); if (fr.b) eng.layerFrame(L.uid, 1, fr.b, fr.w, fr.h); eng.layerMix(L.uid, fr.b ? fr.mix : 0); ch = true; }
    }
    for (const id in MEDIA) { if (!live.has(+id)) { const c = MEDIA[id].clip; if (c && c.A && !c.A.paused) { c.A.pause(); c.B.pause(); } } }
    return ch;
  }
  async function mediaAt(t) {
    for (const L of S.layers) {
      const m = MEDIA[L.uid]; if (!m || !m.clip || !L.on) continue;
      const fr = await m.clip.renderAt(t);
      eng.layerFrame(L.uid, 0, fr.a, fr.w, fr.h); if (fr.b) eng.layerFrame(L.uid, 1, fr.b, fr.w, fr.h); eng.layerMix(L.uid, fr.b ? fr.mix : 0);
    }
  }
  function mediaResume() { for (const id in MEDIA) { const c = MEDIA[id].clip; if (c) c.resume(); } }

  /* ---------- import (file dialog, drag & drop, desktop host conversion) ---------- */
  let convertId = 0;
  function hostConvert(file) {
    const id = ++bridgeId; convertId = id;
    return bridgeWaitFor(id, 'convert', 600000, () => bridge.postMessageWithAdditionalObjects({ cmd: 'convert', id, name: file.name }, [file]))
      .then(r => { if (r && r.ok === false && /^Senden/.test(r.error || '')) r.error = tr('Datei-Übergabe an die Desktop-App fehlgeschlagen'); if (convertId === id) convertId = 0; return r; });
  }
  DotMedia.host = bridge && bridge.postMessageWithAdditionalObjects ? hostConvert : null;
  if (bridge) bridge.addEventListener('message', e => { const m = e.data; if (m && m.type === 'convertProgress') { const w = bridgeWait[convertId]; if (w && w.beat) w.beat(); if (busyExport) setBusyText(m.text); } });
  async function importFiles(files, target) {
    files = Array.from(files || []); if (!files.length) return;
    for (let i = 0; i < files.length; i++) {
      const f = files[i], tgt = target === 'src' && i > 0 ? 'top' : target;
      busy(true, tr('Lade {name} …', { name: f.name })); await nextFrame();
      try {
        if (/\.dotlab$/i.test(f.name)) { busy(false); await loadProject(f); continue; }
        const a = await DotMedia.decode(f); a.file = a.file || f;
        if (tgt === 'src') { startOriginal(); useAsset(a); toast(tr('Geladen: {info}', { info: a.info })); }
        else { addLayer(a, tgt, i < files.length - 1); toast(tr('Ebene „{name}“ · {info}', { name: a.name, info: a.info })); }
      } catch (e) { console.error(e); toast(f.name + ': ' + e.message, true); }
    }
    busy(false); dirty = true;
  }
  $('#file').accept = DotMedia.ACCEPT + ',.dotlab'; $('#mediaFile').accept = DotMedia.ACCEPT;
  $('#mediaFile').addEventListener('change', e => { importFiles(e.target.files, importRole); e.target.value = ''; });
  $('#lutFile').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { const lut = DotMedia.parseCube(await f.text()); eng.setLut(lut); S.cin.lut = f.name.replace(/\.[^.]+$/, ''); S.cin.lutAmt = 1; invalidate(); refreshPanels(['img']); toast(tr('LUT geladen: {name} ({n}³)', { name: S.cin.lut, n: lut.size })); }
    catch (er) { toast('LUT: ' + er.message, true); }
  });

  /* ---------- on-stage transform box (tool "layer", key V) ---------- */
  const lbox = $('#lbox');
  function layerGeom(L) {
    const W = refCache[0] || refSize()[0], H = refCache[1] || refSize()[1], A = W / H, m = MEDIA[L.uid];
    const la = (m ? m.w / m.h : 1) * (L.stretch || 1);
    const sz = L.fit === 'cover' ? (la > A ? [la, 1] : [A, A / la]) : L.fit === 'stretch' ? [A, 1] : L.fit === 'free' ? [la * 0.5, 0.5] : (la > A ? [A, A / la] : [la, 1]);
    return { cx: W / 2 + L.x * H, cy: H / 2 - L.y * H, w: sz[0] * L.scale * H, h: sz[1] * L.scale * H, rot: L.rot, W, H };
  }
  const resolvedLayer = id => (curR && curR.layers && curR.layers.find(l => l.uid === id)) || S.layers.find(l => l.uid === id);
  function updateLayerBox() { if (window.DotStage) DotStage.updateBox(); else lbox.hidden = true; }
  function framePt(e) { const r = vpEl.getBoundingClientRect(), W = refCache[0], H = refCache[1]; return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; }
  /* Stufe 8 B1: Anfassen (Treffer, Griffe, Einrasten, Rueckgaengig je Geste) liegt in stage.js */
  let lpT = 0;
  const layerPointerDown = e => !!window.DotStage && DotStage.down(e);
  const layerPointerMove = e => DotStage.move(e);
  function refreshLayerPanel() { if (stackEls.media && cardIsOpen({ id: 'media', kind: 'media' })) refreshPanels(['media']); }

  /* ---------- clip transport + trim + loop UI (shared by the main video and video layers) ---------- */
  const TRIMS = [];
  const fmtT = s => { s = Math.max(0, s || 0); return Math.floor(s / 60) + ':' + (s % 60).toFixed(2).padStart(5, '0'); };
  function buildClipUI(g, base, clip, refresh, toggle, isPlaying) {
    const cfg = () => getPath(S, base) || {}, dur = clip.duration || 0, c = cfg();
    g.append(h('div', { class: 'btns' },
      btn(isPlaying() ? tr('Pause') : tr('Abspielen'), () => { toggle(); refresh(); }, 'small'),
      btn(tr('Von vorn'), () => clip.restart(), 'small'),
      btn(tr('Anfang hier'), () => { const ci = cfg(); ci.in = +Math.min(clip.time, (ci.out || dur) - 0.1).toFixed(3); invalidate(); refresh(); }, 'small ghost', tr('Schleifenanfang auf die aktuelle Position')),
      btn(tr('Ende hier'), () => { const ci = cfg(); ci.out = +Math.max(clip.time, (ci.in || 0) + 0.1).toFixed(3); invalidate(); refresh(); }, 'small ghost', tr('Schleifenende auf die aktuelle Position'))));
    // trim strip with filmstrip thumbnails, in/out handles, crossfade zone and playhead
    const strip = h('canvas', { class: 'strip', width: 480, height: 54, 'aria-hidden': 'true' });
    const sel = h('i', { class: 'trsel' }), fz = h('i', { class: 'trfade' }), ph = h('i', { class: 'trph' });
    const iIn = h('input', { type: 'range', min: 0, max: dur, step: 0.01, value: c.in || 0, 'aria-label': tr('Schleifenanfang') });
    const iOut = h('input', { type: 'range', min: 0, max: dur, step: 0.01, value: c.out > 0 ? c.out : dur, 'aria-label': tr('Schleifenende') });
    const lab = h('div', { class: 'trlab' });
    const lay = () => {
      const ci = cfg(), a = (ci.in || 0) / dur, b = (ci.out > 0 ? ci.out : dur) / dur, len = (b - a) * dur, F = ci.loop === 'xfade' ? Math.min(ci.fade || 0.5, len / 2) : 0;
      sel.style.left = a * 100 + '%'; sel.style.width = (b - a) * 100 + '%';
      fz.style.left = (b - F / dur) * 100 + '%'; fz.style.width = F / dur * 100 + '%'; fz.hidden = !F;
      lab.innerHTML = '<span>' + tr('IN {t}', { t: fmtT(ci.in) }) + '</span><b>' + tr('SCHLEIFE {len} s', { len: len.toFixed(2) }) + '</b><span>' + tr('OUT {t}', { t: fmtT(ci.out > 0 ? ci.out : dur) }) + '</span>';
    };
    iIn.addEventListener('input', () => { let v = +iIn.value; if (v > +iOut.value - 0.1) { v = +iOut.value - 0.1; iIn.value = v; } cfg().in = +v.toFixed(3); invalidate(); lay(); });
    iOut.addEventListener('input', () => { let v = +iOut.value; if (v < +iIn.value + 0.1) { v = +iIn.value + 0.1; iOut.value = v; } cfg().out = v >= dur - 0.01 ? 0 : +v.toFixed(3); invalidate(); lay(); });
    [iIn, iOut].forEach(i => i.addEventListener('change', () => clip.restart()));
    const trim = h('div', { class: 'trim' }, strip, sel, fz, ph, iIn, iOut);
    g.append(trim, lab); lay();
    const drawStrip = cs => { const x = strip.getContext('2d'), n = cs.length, w = strip.width / n; cs.forEach((cv, i) => { try { x.drawImage(cv, i * w, 0, w + 1, strip.height); } catch (e) { /* ignore */ } }); };
    if (clip._strip) drawStrip(clip._strip); else if (dur > 0) clip.sample(10, [96, 54]).then(cs => { clip._strip = cs; if (strip.isConnected) drawStrip(cs); }).catch(() => {});
    TRIMS.push({ clip, ph, dur });
    slider(g, base + '.speed', tr('Tempo'), 0.1, 4, 0.01, { def: 1, unit: '×', noMod: true });
    seg(g, base + '.loop', tr('Schleife'), LOOPS, () => { clip.restart(); refresh(); });
    if (c.loop === 'xfade') slider(g, base + '.fade', tr('Überblendung'), 0.05, 3, 0.01, { def: 0.6, unit: ' s', noMod: true, on: lay });
    g.append(h('div', { class: 'btns' },
      btn(tr('Schleife automatisch finden'), async () => {
        busy(true, tr('Suche die nahtloseste Schleife …')); await nextFrame();
        try {
          const r = await DotMedia.findLoop(clip, f => setBusyText(tr('Suche die nahtloseste Schleife … {p} %', { p: Math.round(f * 100) })));
          const ci = cfg(); ci.in = +r.in.toFixed(3); ci.out = +r.out.toFixed(3); ci.loop = 'xfade'; ci.fade = +clamp(r.len * 0.12, 0.15, 0.8).toFixed(2);
          clip.restart(); toast(tr('Schleife: {a} bis {b} · Übereinstimmung {p} %', { a: fmtT(r.in), b: fmtT(r.out), p: Math.round(r.score * 100) }));
        } catch (e) { toast(tr('Automatische Schleife: {m}', { m: e.message }), true); }
        busy(false); invalidate(); refresh();
      }, 'small primary', tr('Findet zwei möglichst gleiche Momente (Bild + Bewegung) und blendet sie ineinander')),
      btn(tr('Trim zurücksetzen'), () => { const ci = cfg(); ci.in = 0; ci.out = 0; clip.restart(); invalidate(); refresh(); }, 'small ghost')));
    hint(g, LOOP_HINT[c.loop] || '');
    if (clip.note) hint(g, tr('Hinweis: {note}', { note: clip.note }));
  }
  function trimTick() {
    for (let i = TRIMS.length - 1; i >= 0; i--) {
      const t = TRIMS[i]; if (!t.ph.isConnected) { TRIMS.splice(i, 1); continue; }
      if (t.dur > 0) t.ph.style.left = clamp(t.clip.time / t.dur, 0, 1) * 100 + '%';
    }
  }

  /* ---------- 02 media panel ---------- */
  function drawThumb(cv, el, w, h) {
    const x = cv.getContext('2d'); x.fillStyle = '#141210'; x.fillRect(0, 0, cv.width, cv.height);
    if (!el || !w || !h) return;
    const s = Math.max(cv.width / w, cv.height / h); try { x.drawImage(el, (cv.width - w * s) / 2, (cv.height - h * s) / 2, w * s, h * s); } catch (e) { /* ignore */ }
  }
  const KIND_BADGE = { image: tr('BILD'), video: 'VIDEO', frames: 'ANIM' };
  BUILD.media = p => {
    const dz = h('button', { type: 'button', class: 'dropzone' }, h('i', { class: 'dz-dots', 'aria-hidden': 'true' }), h('b', { text: tr('+ Medien importieren') }),
      h('small', { text: tr('Bild · Video · GIF · HDR · EXR · TIFF · RAW · HEIC · ProRes …') }));
    dz.onclick = () => $('#mediaFile').click();
    p.append(dz);
    const rs = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': tr('Neue Medien als') });
    ROLES.forEach(r => { const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(importRole === r[0]), text: r[1] }); b.onclick = () => { importRole = r[0]; refreshPanels(['media']); }; rs.append(b); });
    p.append(h('div', { class: 'row' }, h('label', { text: tr('Neu als') }), rs));
    p.append(h('p', { class: 'hint rolehint', text: ROLE_TXT[importRole] + tr('. Tipp: Dateien auf die Bühne ziehen – links Quelle, Mitte Ebene, rechts Hintergrund.') }));
    const list = h('div', { class: 'lylist', role: 'list' });
    if (!S.layers.length) list.append(h('p', { class: 'empty', text: tr('Noch keine Ebenen. Eigene Bilder und Videos laufen durch den Stil (In Quelle), liegen darüber (Oben) oder scheinen durch das Papier (Hintergrund).') }));
    S.layers.slice().reverse().forEach(L => {
      const m = MEDIA[L.uid], i = S.layers.indexOf(L);
      const th = h('canvas', { class: 'lythumb', width: 72, height: 46 }); if (m) drawThumb(th, m.asset.el, m.w, m.h);
      const mv = d => ev => { ev.stopPropagation(); const j = i + d; if (j < 0 || j >= S.layers.length) return; S.layers.splice(j, 0, S.layers.splice(i, 1)[0]); invalidate(); refreshPanels(['media']); };
      const ib = ibtn;
      const card = h('div', { class: 'lyc' + (L.uid === selUid ? ' sel' : '') + (L.on ? '' : ' off') + (m ? '' : ' missing'), role: 'listitem', tabindex: '0' },
        h('span', { class: 'lyth' }, th, h('em', { class: 'kb k-' + L.kind, text: KIND_BADGE[L.kind] || '' })),
        h('div', { class: 'lyt' }, h('b', { text: L.name }), h('small', { text: m ? m.w + '×' + m.h + (m.clip ? ' · ' + (m.clip.duration || 0).toFixed(1) + ' s' : '') : tr('Medium fehlt (neu laden)') })),
        h('button', { type: 'button', class: 'rolechip r-' + L.role, text: (ROLES.find(r => r[0] === L.role) || ['', ''])[1], title: tr('Rolle wechseln: {role}', { role: ROLE_TXT[L.role] }), onclick: ev => { ev.stopPropagation(); const k = ROLES.findIndex(r => r[0] === L.role); L.role = ROLES[(k + 1) % ROLES.length][0]; invalidate(); refreshPanels(['media']); } }),
        h('div', { class: 'lyb' },
          ib(ic(L.on ? 'eye' : 'eye-off'), L.on ? tr('Ausblenden') : tr('Einblenden'), ev => { ev.stopPropagation(); L.on = !L.on; invalidate(); refreshPanels(['media']); updateLayerBox(); }),
          ib(ic('arrow'), tr('Nach oben'), mv(1)), ib(ic('arrow', { rotate: 180 }), tr('Nach unten'), mv(-1)),
          ib('⧉', tr('Duplizieren'), ev => { ev.stopPropagation(); duplicateLayer(L); }),
          ib('×', tr('Entfernen'), ev => { ev.stopPropagation(); removeLayer(L.uid); })));
      const pick = () => { selUid = L.uid; setTool('layer'); refreshPanels(['media']); };
      card.addEventListener('click', pick); card.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pick(); } });
      list.append(card);
    });
    p.append(list);
    const L = selLayer(); if (L) buildLayerProps(p, L);
  };
  function buildLayerProps(p, L) {
    const P = 'ly#' + L.uid + '.', m = MEDIA[L.uid], R = () => refreshPanels(['media']);
    let g = group(p, tr('Ebene · {name}', { name: L.name }), true, m ? m.asset.info : null);
    seg(g, P + 'role', tr('Rolle'), ROLES, R);
    if (ROLE_TXT[L.role]) hint(g, ROLE_TXT[L.role] + '.');   /* alte Projekte mit unbekannter Rolle: kein „undefined.“ */
    if (L.role === 'bg') {
      select(g, P + 'paper', tr('Ersetzt'), [['auto', tr('Papier (automatisch)')], ['dark', tr('Dunkelste Farbe')], ['light', tr('Hellste Farbe')], ['custom', tr('Eigene Farbe')]], R);
      if (L.paper === 'custom') color(g, P + 'paperCol', tr('Farbe'));
      slider(g, P + 'paperTol', tr('Toleranz'), 0, 1, 0.01, { def: 0.18 });
    }
    select(g, P + 'blend', tr('Mischmodus'), trOpts(D.BLEND13));
    slider(g, P + 'opacity', tr('Deckkraft'), 0, 1, 0.01, { def: 1 });
    if (m && (m.asset.el || m.asset.cut)) g.append(h('div', { class: 'btns' }, btn(tr('Freistellen'), () => openCutout(L.uid), 'small primary', tr('Motiv aus dieser Ebene ausschneiden'))));
    g = group(p, tr('Platzierung'), true);
    seg(g, P + 'fit', tr('Größe'), [['contain', tr('Einpassen')], ['cover', tr('Füllen')], ['stretch', tr('Strecken')], ['free', tr('Frei')]], R);
    slider(g, P + 'scale', tr('Skalierung'), 0.05, 4, 0.01, { def: 1 });
    slider(g, P + 'x', tr('Position X'), -1.5, 1.5, 0.001, { def: 0 });
    slider(g, P + 'y', tr('Position Y'), -1, 1, 0.001, { def: 0 });
    slider(g, P + 'rot', tr('Drehung'), -180, 180, 0.5, { def: 0, unit: '°' });
    slider(g, P + 'stretch', tr('Seitenverhältnis'), 0.25, 4, 0.01, { def: 1, unit: '×' });
    toggle(g, P + 'tile', tr('Kacheln (endloses Muster)'));
    g.append(h('div', { class: 'btns' },
      btn(tr('Zentrieren'), () => { L.x = 0; L.y = 0; invalidate(); R(); }, 'small'),
      btn(tr('Formatfüllend'), () => { Object.assign(L, { fit: 'cover', scale: 1, x: 0, y: 0, rot: 0, stretch: 1 }); invalidate(); R(); }, 'small'),
      btn(ic('flip-h'), () => { L.flipX = !L.flipX; invalidate(); }, 'small', tr('Horizontal spiegeln')),
      btn(ic('flip-v'), () => { L.flipY = !L.flipY; invalidate(); }, 'small', tr('Vertikal spiegeln'))));
    hint(g, tr('Auf der Bühne (Werkzeug „Ebenen bewegen“, V): ziehen = verschieben, Ecken = skalieren, Knopf oben = drehen (Shift rastet 15° ein), Pfeiltasten = 1 px, Entf = löschen.'));
    g = group(p, tr('Farbe & Look'), L.exp !== 0 || L.con !== 0 || L.sat !== 1 || L.duo > 0);
    if (window.DotObjMatch && L.role !== 'bg') g.append(h('div', { class: 'btns' }, btn(tr('Angleichen'), () => DotObjMatch.run(L.uid), 'small primary', tr('Helligkeit, Kontrast, Sättigung, Farbton und Temperatur an den Untergrund unter dem Objekt anpassen'))));
    slider(g, P + 'exp', tr('Belichtung'), -3, 3, 0.01, { def: 0, unit: ' EV' });
    slider(g, P + 'con', tr('Kontrast'), -100, 100, 1, { def: 0 });
    slider(g, P + 'sat', tr('Sättigung'), 0, 2.5, 0.01, { def: 1 });
    slider(g, P + 'hue', tr('Farbton'), -180, 180, 1, { def: 0, unit: '°' });
    slider(g, P + 'temp', tr('Temperatur'), -100, 100, 1, { def: 0 });
    toggle(g, P + 'invert', tr('Invertieren'));
    slider(g, P + 'duo', tr('Duoton (Siebdruck)'), 0, 1, 0.01, { def: 0 });
    if (L.duo > 0) { color(g, P + 'duoA', tr('Tiefen')); color(g, P + 'duoB', tr('Lichter')); }
    g.append(h('div', { class: 'btns' }, btn(tr('Duoton aus Palette'), () => { const cs = S.col.colors.slice().sort((a, b) => lumHex(a) - lumHex(b)); L.duoA = cs[0]; L.duoB = cs[cs.length - 1]; if (!L.duo) L.duo = 1; invalidate(); R(); }, 'small')));
    if (window.DotObjDeco && L.role !== 'bg' && DotObjects.placeOf(L) !== 'with') DotObjDeco.build({ p, L, group, slider, color, h, btn, change: fn => { histNow(); fn(); invalidate(); histNow(); R(); } });   /* B2: Schatten und Kontur */
    g = group(p, tr('Freistellen (Keying)'), L.key !== 'none');
    seg(g, P + 'key', tr('Modus'), [['none', tr('Aus')], ['chroma', tr('Farbe')], ['luma', tr('Helligkeit')]], R);
    if (L.key === 'chroma') {
      color(g, P + 'keyCol', tr('Keyfarbe'));
      g.append(h('div', { class: 'btns' },
        btn('Greenscreen', () => { L.keyCol = '#00b140'; invalidate(); R(); }, 'small'), btn('Bluescreen', () => { L.keyCol = '#0047bb'; invalidate(); R(); }, 'small'),
        btn(tr('Aus Ecke'), () => { const c = sampleCorner(m); if (c) { L.keyCol = c; invalidate(); R(); } }, 'small', tr('Farbe oben links aus der Ebene übernehmen'))));
      slider(g, P + 'keyTol', tr('Toleranz'), 0, 0.6, 0.005, { def: 0.12 });
      slider(g, P + 'keySoft', tr('Weichheit'), 0, 0.3, 0.005, { def: 0.08 });
      slider(g, P + 'spill', tr('Farbsaum entfernen'), 0, 1, 0.01, { def: 0.5 });
    } else if (L.key === 'luma') {
      slider(g, P + 'lumaLo', tr('Dunkles ausblenden bis'), 0, 1, 0.01, { def: 0 });
      slider(g, P + 'lumaHi', tr('Helles ausblenden ab'), 0, 1, 0.01, { def: 1 });
      slider(g, P + 'keySoft', tr('Weichheit'), 0, 0.3, 0.005, { def: 0.08 });
    }
    g = group(p, tr('Maske & Kante'), L.mask !== 'rect' || L.feather > 0 || L.cropL + L.cropR + L.cropT + L.cropB > 0);
    seg(g, P + 'mask', tr('Form'), [['rect', tr('Rechteck')], ['ellipse', tr('Oval')], ['rounded', tr('Rund')], ['diamond', tr('Raute')]], R);
    if (L.mask === 'rounded') slider(g, P + 'round', tr('Eckenradius'), 0, 1, 0.01, { def: 0.3 });
    slider(g, P + 'feather', tr('Weiche Kante'), 0, 0.5, 0.002, { def: 0 });
    seg(g, P + 'edge', tr('Kantenstil'), [['soft', tr('Weich')], ['halftone', tr('Punkte')], ['bayer', 'Bayer'], ['lines', tr('Linien')]], R);
    if (L.edge !== 'soft') slider(g, P + 'cell', tr('Punktabstand'), 2, 40, 0.5, { def: 8 });
    if (L.edge !== 'soft' && L.feather === 0) hint(g, tr('Kantenstil wirkt in der weichen Kante – „Weiche Kante“ erhöhen.'));
    slider(g, P + 'cropL', tr('Beschnitt links'), 0, 0.48, 0.002, { def: 0 });
    slider(g, P + 'cropR', tr('Beschnitt rechts'), 0, 0.48, 0.002, { def: 0 });
    slider(g, P + 'cropT', tr('Beschnitt oben'), 0, 0.48, 0.002, { def: 0 });
    slider(g, P + 'cropB', tr('Beschnitt unten'), 0, 0.48, 0.002, { def: 0 });
    g = group(p, tr('Bewegung'), L.motion !== 'none');
    select(g, P + 'motion', tr('Animation'), MOTIONS, R);
    if (L.motion !== 'none') { slider(g, P + 'mAmt', tr('Stärke'), 0, 2, 0.01, { def: 0.6 }); slider(g, P + 'mSpeed', tr('Tempo'), 0, 4, 0.01, { def: 1 }); }
    hint(g, tr('Jeder Regler hier lässt sich zusätzlich mit dem Wellen-Symbol animieren oder an Audio koppeln.'));
    if (m && m.clip) {
      g = group(p, m.clip.kind === 'frames' ? tr('Animation & Schleife') : tr('Video & Schleife'), true);
      buildClipUI(g, P + 'v', m.clip, R, () => { L.play = !L.play; }, () => L.play !== false);
    }
    g = group(p, tr('Farbraum & HDR'), L.transfer !== 'srgb');
    select(g, P + 'transfer', tr('Kennlinie'), TRANSFERS, R);
    if (L.transfer !== 'srgb') { select(g, P + 'gamut', tr('Farbraum'), GAMUTS); select(g, P + 'tone', tr('Tonemapping'), TONES); slider(g, P + 'ev', tr('HDR-Belichtung'), -8, 8, 0.01, { def: 0, unit: ' EV' }); }
    g = group(p, tr('Verwenden als'), false);
    g.append(h('div', { class: 'btns' },
      btn(tr('Als Hauptquelle'), () => promoteLayer(L), 'small', tr('Die Ebene wird zum Quellbild (Format, Stil, Effekte)')),
      btn(tr('Als Misch-Textur'), () => { if (!m) return; const f = fitImage(m.asset.el, m.w, m.h); eng.setBlendImage(f.el, f.w, f.h); invalidate(); toast(tr('Misch-Textur gesetzt (Generator, Bild einmischen)')); }, 'small', tr('Für „Bild einmischen“ im Generator')),
      btn(tr('Palette aus Ebene'), () => paletteFromLayer(m), 'small')));
    hint(g, tr('Mehrere Ebenen stapeln sich in Listenreihenfolge (oben = vorne). Rolle per Klick auf das Etikett wechseln.'));
  }
  function sampleCorner(m) {
    if (!m) return null;
    const c = document.createElement('canvas'); c.width = c.height = 8; const x = c.getContext('2d', { willReadFrequently: true });
    try { x.drawImage(m.asset.el, 0, 0, m.w * 0.06, m.h * 0.06, 0, 0, 8, 8); } catch (e) { return null; }
    const d = x.getImageData(0, 0, 8, 8).data; let r = 0, gg = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
    const n = d.length / 4, hx = v => Math.round(v / n).toString(16).padStart(2, '0'); return '#' + hx(r) + hx(gg) + hx(b);
  }
  function paletteFromLayer(m) {
    if (!m) return;
    const c = document.createElement('canvas'), s = 160 / Math.max(m.w, m.h); c.width = Math.max(4, Math.round(m.w * s)); c.height = Math.max(4, Math.round(m.h * s));
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(m.asset.el, 0, 0, c.width, c.height);
    const cols = C.extractPalette(x.getImageData(0, 0, c.width, c.height).data, 6, 'kmeans');
    S.col.colors = cols; S.col.key = 'custom'; if (S.col.mode === 'luma') S.col.mode = 'nearest';
    invalidate(); refreshPanels(['color']); toast(tr('6 Farben aus der Ebene'));
  }
  /* ---------- init ---------- */
  { let saved = null; try { saved = localStorage.getItem('dotlab.theme'); } catch (e) { /* ignore */ }
    const mq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
    if (saved === 'dark' || saved === 'light') document.documentElement.dataset.theme = saved;
    else if (mq && mq.matches) document.documentElement.dataset.theme = 'dark';
    paintTheme();
    if (mq && !(saved === 'dark' || saved === 'light') && mq.addEventListener) mq.addEventListener('change', e => { let sv = null; try { sv = localStorage.getItem('dotlab.theme'); } catch (er) { /* ignore */ } if (sv) return; document.documentElement.dataset.theme = e.matches ? 'dark' : 'light'; paintTheme(); syncTitlebar(); });
  }
  let asNewer = false;
  try { let s = JSON.parse(localStorage.getItem('dotlab.state.v2') || 'null'); if (s && stateVer(s) > STATE_VERSION) { asNewer = true; s = null; toast(tr('Gespeicherter Stand stammt aus einer neueren Version von Peppermoth und wird nicht geladen'), true); } if (s) { s = migrate(s); delete s.__v; } if (s && s.style) { const k = S.src.kind; S = merge(defaults(), s); S.src = { kind: k }; S.fluid.on = false; S.fx.forEach(e => { e.uid = e.uid || uid; uid = Math.max(uid, e.uid + 1); e.p = Object.assign(D.fxDefaults(e.id), e.p); }); normLayers(S.layers); S.zones = DotZones.normalizeAll(S.zones); DotZones.prune(S); DotZones.storeLoad(S.zones, DotObjects.masks, localStorage); } } catch (e) { /* ignore */ }
  let asFail = false;
  const autosaveNow = () => { if (WP.on || asNewer || growShowRun || flipRun || (window.DotMakeSrc && DotMakeSrc.running())) return; try { const s = cloneOut();   /* Stufe 7 E: waehrend "Wachsen zeigen" (2,5 s) nicht speichern, sonst landet ein Zwischenwert von prog im Autosave */ delete s.src; delete s.layers; s.cin.lut = null; s.__v = STATE_VERSION; Object.keys(s.mod).forEach(k => { if (k.startsWith('ly#')) delete s.mod[k]; }); localStorage.setItem('dotlab.state.v2', JSON.stringify(s)); DotZones.storeSave(S.zones, DotObjects.masks, localStorage); asFail = false; } catch (e) { if (!asFail) { asFail = true; toast(tr('Automatisches Speichern fehlgeschlagen: Speicher voll?'), true); window.DotLog && DotLog.add('autosave', 'Autosave fehlgeschlagen', String(e && e.message || e)); } } };
  setInterval(autosaveNow, 2500);
  /* Stufe 15 A: vor dem Sprachwechsel (Seite laedt neu) Einstellungen in den Autosave und Bild samt Ebenen in die Absturzsicherung schreiben; recover.js holt sie ohne Rueckfrage zurueck */
  I18n.onBeforeSwitch(() => { autosaveNow(); return window.DotRecover && DotRecover.beforeReload ? DotRecover.beforeReload(2500) : null; });
  const demo = demoCanvas(); srcInfo = { w: demo.width, h: demo.height, name: 'demo', el: demo, kind: 'image' };
  eng.setSource(demo, demo.width, demo.height); eng.setBlendImage(demo, demo.width, demo.height);
  if (WP.on) wpBoot();
  buildAtlas(); refreshPanels(); if (!WP.on) libInit();
  stackStart();
  setTool('hand'); updateTransport(); pushHist(); syncTitlebar();
  if (S.make && S.make.on && window.DotMakeSrc) { try { DotMakeSrc.activate({ restore: true }); } catch (e) { console.error(e); S.make.on = false; } }   /* Stufe 9 A: Erzeuger-Bild nach dem Neuladen wieder zeichnen */
  requestAnimationFrame(tick);
  if (window.PMSplash) PMSplash.mark('state');   /* Freigabe R3: gesicherter Stand ist wiederhergestellt (Startbild-Fortschritt) */
  const fontsReady =document.fonts && document.fonts.ready ? Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1800))]) : Promise.resolve();
  fontsReady.then(() => {
    (window.DotFonts ? DotFonts.ready() : Promise.resolve()).then(() => { atlasKey = ''; buildAtlas(); });
    const d2 = demoCanvas(); if (srcInfo.name === 'demo') { srcInfo.el = d2; eng.setSource(d2, d2.width, d2.height); eng.setBlendImage(d2, d2.width, d2.height); invalidate(); }
    if (window.PMSplash) PMSplash.mark('fonts');
    /* Freigabe R3: Mit Startbild wandert die Motte samt Schriftzug in den Kopf (splash in index.html), die Punkt-Einleitung entfaellt; ohne Startbild bleibt sie */
    if (!WP.on) { if (!(window.PMSplash && PMSplash.active())) intro(); fitView(); }
    /* bedienbar: Schriften da, Ansicht eingepasst, mindestens ein Bild gezeichnet (Zeitgeber, falls das Fenster verborgen ist und rAF ruht) */
    let rdy = false; const rdyGo = () => { if (rdy) return; rdy = true; if (window.PMSplash) { PMSplash.mark('frame'); PMSplash.ready(); } else window.__pmReady = true; };
    requestAnimationFrame(() => requestAnimationFrame(rdyGo)); setTimeout(rdyGo, 200);
  });


  /* ================= KEYFRAMES ================= */
  // S.keys = { path: [[t, value, ease], ...] }  ease: 0 smooth, 1 linear, 2 hold
  const kdur = () => S.anim.kdur || 8;
  const hasKeys = () => S.keys && Object.keys(S.keys).some(k => S.keys[k].length);
  const keyTime = () => { const d = kdur(); return ((animT % d) + d) % d; };
  function hexLerp(a, b, t) { const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16); const c = s => Math.round(((A >> s) & 255) * (1 - t) + ((B >> s) & 255) * t); return '#' + ((1 << 24) | (c(16) << 16) | (c(8) << 8) | c(0)).toString(16).slice(1); }
  function keyValue(ks, t) {
    if (!ks.length) return undefined;
    if (t <= ks[0][0]) return ks[0][1];
    if (t >= ks[ks.length - 1][0]) return ks[ks.length - 1][1];
    let i = 1; while (ks[i][0] < t) i++;
    const a = ks[i - 1], b = ks[i], u = (t - a[0]) / ((b[0] - a[0]) || 1), e = a[2] || 0;
    if (e === 2 || typeof a[1] !== typeof b[1] || typeof a[1] === 'boolean') return a[1];
    const w = DotCurves.ease(u, e, a[3]);   /* F2: 0 weich, 1 linear, 3 Bezier-Kurve a[3] */
    if (typeof a[1] === 'number') return a[1] + (b[1] - a[1]) * w;
    if (typeof a[1] === 'string' && a[1][0] === '#' && b[1][0] === '#') return hexLerp(a[1], b[1], w);
    return w < 0.5 ? a[1] : b[1];
  }
  function applyKeys(R, t) {
    if (!S.keys) return;
    for (const p in S.keys) {
      const m = /^col\.colors\.(\d+)$/.exec(p);
      if (m && +m[1] >= R.col.colors.length) continue;   /* F2: Farbe wurde entfernt, Schluessel ignorieren statt Loch ins Feld zu schreiben */
      const v = keyValue(S.keys[p], t); if (v !== undefined) setPath(R, p, v);
    }
  }
  function setKey(path, v, t) {
    S.keys = S.keys || {};
    const ks = S.keys[path] || (S.keys[path] = []);
    t = t == null ? keyTime() : t;
    const i = ks.findIndex(k => Math.abs(k[0] - t) < 0.06);
    if (i >= 0) ks[i][1] = v; else { ks.push([+t.toFixed(3), v, 0]); ks.sort((a, b) => a[0] - b[0]); }
    markKeyed(path); ktlBuild();
  }
  function toggleKey(path) {
    S.keys = S.keys || {};
    const ks = S.keys[path], t = keyTime(), i = ks ? ks.findIndex(k => Math.abs(k[0] - t) < 0.06) : -1;
    if (i >= 0) { ks.splice(i, 1); if (!ks.length) delete S.keys[path]; toast(tr('Keyframe entfernt')); }
    else { setKey(path, getPath(S, path), t); toast(tr('Keyframe bei {t} s – Wert ändern setzt automatisch weitere', { t: t.toFixed(2) })); }
    markKeyed(path); ktlBuild(); invalidate();
  }
  function markKeyed(path) { $$('.row[data-path="' + CSS.escape(path) + '"], .sw > span[data-path="' + CSS.escape(path) + '"]').forEach(r => r.classList.toggle('keyed', !!(S.keys && S.keys[path] && S.keys[path].length))); }

  /* timeline strip at the bottom of the stage */
  const ktl = h('div', { class: 'ktl stage-ui', id: 'ktl', hidden: true, role: 'group', 'aria-label': tr('Keyframe-Zeitleiste') });
  stage.append(ktl);
  let ktlSel = null, ktlDrag = null;
  const keyLabel = p => {
    if (p === 'style.mode') return tr('Stil');
    const m = /^col\.colors\.(\d+)$/.exec(p); if (m) return tr('Farbe {n}', { n: +m[1] + 1 });
    const i = paramInfo(p); return (i && i.label) || p.split('.').pop();
  };
  /* F2: Kurvenfeld fuer einen Schluessel (Doppelklick, Enter auf der Raute oder Knopf "Kurve") */
  let curveEd = null;
  function closeCurveEd() { if (curveEd) { const c = curveEd; curveEd = null; c.close(); } }
  function openCurve(p, i) {
    const ks = S.keys && S.keys[p], k = ks && ks[i]; if (!k || !window.DotCurves) return;
    closeCurveEd();
    const discrete = typeof k[1] !== 'number' && !(typeof k[1] === 'string' && k[1][0] === '#');
    const ed = DotCurves.openEditor({
      key: k, discrete, label: tr('{name} @ {t} s', { name: tr(keyLabel(p)), t: k[0].toFixed(2) }),
      onChange: (e, bz, live) => { DotCurves.setCurve(k, e, bz); invalidate(); if (!live) ktlBuild(); },
      onClose: () => { if (curveEd === ed) curveEd = null; const b = $('.kd.sel', ktl) || $('.kd', ktl); b && b.focus(); }
    });
    curveEd = ed; stage.append(ed.el); ed.focus();
  }
  function ktlBuild() {
    const on = hasKeys() || ktl.classList.contains('pinned');
    ktl.hidden = !on; stage.classList.toggle('has-ktl', on); $('#btnKeys').setAttribute('aria-pressed', String(on));   /* T1-08 */
    if (!on) return;
    ktl.textContent = '';
    const d = kdur(), paths = Object.keys(S.keys || {}).filter(p => S.keys[p].length);
    const dur = h('input', { type: 'number', min: 1, max: 120, step: 0.5, value: d, title: tr('Länge der Zeitleiste in Sekunden'), 'aria-label': tr('Dauer') });
    dur.onchange = () => { S.anim.kdur = clamp(+dur.value || 8, 1, 120); ktlBuild(); invalidate(); };
    const xf = h('input', { type: 'number', min: 0, max: 5, step: 0.1, value: S.anim.xfade == null ? 0.5 : S.anim.xfade, 'aria-label': tr('Stil-Übergang in Sekunden') });
    xf.onchange = () => { S.anim.xfade = clamp(isNaN(+xf.value) ? 0.5 : +xf.value, 0, 5); invalidate(); };
    const head = h('div', { class: 'ktl-h' }, h('b', { text: tr('Keyframes') }), h('em', { class: 'ktl-t', text: '0.00 s' }), h('label', {}, h('span', { text: tr('Länge') }), dur, h('span', { text: 's' })),
      h('label', { title: tr('Dauer der Überblendung bei einem Stilwechsel (s)') }, h('span', { text: tr('Stil-Übergang') }), xf, h('span', { text: 's' })),
      btn(tr('Kurve…'), () => { if (!ktlSel || !(S.keys[ktlSel.p] || [])[ktlSel.i]) { toast(tr('Erst einen Keyframe in der Zeitleiste wählen'), true); return; } openCurve(ktlSel.p, ktlSel.i); }, 'small'),
      btn(tr('Alle löschen'), () => { if (confirm(tr('Alle Keyframes löschen?'))) { closeCurveEd(); S.keys = {}; $$('.row.keyed').forEach(r => r.classList.remove('keyed')); ktlBuild(); invalidate(); } }, 'small ghost'));
    const lanes = h('div', { class: 'ktl-lanes' });
    const ruler = h('div', { class: 'ktl-ruler' });
    for (let s = 0; s <= d; s += d > 20 ? 5 : d > 8 ? 2 : 1) { const tk = h('i', { text: s + 's' }); tk.style.left = (s / d * 100) + '%'; ruler.append(tk); }
    lanes.append(ruler);
    paths.slice(0, 8).forEach(p => {
      const lane = h('div', { class: 'ktl-lane', 'data-path': p }, h('small', { text: tr(keyLabel(p)) }));
      S.keys[p].forEach((k, i) => {
        const dm = h('button', { type: 'button', class: 'kd e' + (k[2] || 0) + (ktlSel && ktlSel.p === p && ktlSel.i === i ? ' sel' : ''), title: tr('{name} @ {t} s · Doppelklick oder Eingabetaste: Kurve bearbeiten · Entf: löschen', { name: tr(keyLabel(p)), t: k[0].toFixed(2) }), 'aria-label': tr('Keyframe {t} s, {kind}', { t: k[0].toFixed(2), kind: [tr('weich'), tr('linear'), tr('halten'), tr('Kurve')][k[2] || 0] }) });
        dm.style.left = (k[0] / d * 100) + '%';
        dm.addEventListener('pointerdown', e => { e.stopPropagation(); ktlSel = { p, i }; ktlDrag = { p, k, lane }; dm.setPointerCapture(e.pointerId); $$('.kd.sel', ktl).forEach(x => x.classList.remove('sel')); dm.classList.add('sel'); });
        dm.addEventListener('pointermove', e => { if (!ktlDrag || ktlDrag.k !== k) return; ktlDrag.moved = true; const r = lane.getBoundingClientRect(); k[0] = +clamp((e.clientX - r.left) / r.width * d, 0, d).toFixed(3); dm.style.left = (k[0] / d * 100) + '%'; invalidate(); });
        dm.addEventListener('pointerup', () => { if (ktlDrag) { const mv = ktlDrag.moved; ktlDrag = null; if (mv) { S.keys[p].sort((a, b) => a[0] - b[0]); ktlBuild(); } } });   /* ohne Ziehen nicht neu bauen, sonst geht der Doppelklick verloren */
        dm.addEventListener('dblclick', () => { ktlSel = { p, i }; openCurve(p, i); });
        dm.addEventListener('click', ev => { if (ev.detail === 0) { ktlSel = { p, i }; openCurve(p, i); } });   /* Tastatur: Enter/Leertaste auf der fokussierten Raute */
        lane.append(dm);
      });
      lanes.append(lane);
    });
    const ph = h('i', { class: 'ktl-ph' });
    lanes.append(ph);
    // scrub on the ruler / empty lane area
    lanes.addEventListener('pointerdown', e => {
      if (e.target.closest('.kd')) return;
      const r = lanes.getBoundingClientRect(); const set = ev => { animT = clamp((ev.clientX - r.left - 90) / (r.width - 90), 0, 1) * d; dirty = true; ktlTick(true); };
      if (S.anim.play) togglePlay();
      set(e); lanes.setPointerCapture(e.pointerId);
      const mv = ev => set(ev), up = () => { lanes.removeEventListener('pointermove', mv); lanes.removeEventListener('pointerup', up); };
      lanes.addEventListener('pointermove', mv); lanes.addEventListener('pointerup', up);
    });
    ktl.append(head, lanes);
    ktlTick(true);
  }
  let ktlLast = -1;
  function ktlTick(force) {
    if (ktl.hidden) return;
    const t = keyTime(); if (!force && Math.abs(t - ktlLast) < 0.01) return; ktlLast = t;
    const ph = $('.ktl-ph', ktl), tt = $('.ktl-t', ktl);
    if (ph) ph.style.left = 'calc(90px + (100% - 90px) * ' + (t / kdur()) + ')';
    if (tt) tt.textContent = t.toFixed(2) + ' s';
  }
  addEventListener('keydown', e => {
    if (!ktlSel || (e.target.matches && e.target.matches('input, textarea, select')) || (e.target.closest && e.target.closest('.curve-pop'))) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { closeCurveEd(); const ks = S.keys[ktlSel.p]; if (ks) { ks.splice(ktlSel.i, 1); if (!ks.length) { delete S.keys[ktlSel.p]; markKeyed(ktlSel.p); } } ktlSel = null; ktlBuild(); invalidate(); e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);

  /* ================= VARIANTS: 9 mutations to pick from ================= */
  const varEl = h('div', { class: 'vargrid stage-ui', id: 'vargrid', hidden: true, role: 'dialog', 'aria-label': tr('Varianten') });
  stage.append(varEl);
  let varAmt = 0.18;
  function hueShift(hx, deg) {
    const n = parseInt(hx.slice(1), 16); let r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let hh = 0, s2 = 0;
    if (mx !== mn) { const d = mx - mn; s2 = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); hh = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; hh /= 6; }
    hh = (hh + deg / 360 + 1) % 1;
    const f = (p, q, t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
    const q = l < 0.5 ? l * (1 + s2) : l + s2 - l * s2, p = 2 * l - q;
    const to = v => Math.round(v * 255).toString(16).padStart(2, '0');
    return s2 === 0 ? hx : '#' + to(f(p, q, hh + 1 / 3)) + to(f(p, q, hh)) + to(f(p, q, hh - 1 / 3));
  }
  function mutateNum(v, q, amt) { const span = q.max - q.min; let x = v + (Math.random() * 2 - 1) * span * amt; return +clamp(Math.round(x / q.step) * q.step, q.min, q.max).toFixed(4); }
  /* Stufe 13 U12: Varianten unterscheiden sich deutlich. Neben den Zahlen aendert jede Variante (ab Stufe Mittel) mit Absicht Palette, Stil oder beides:
     reihum je Platz 0 = Palette, 1 = Stil, 2 = beides; Sanft bleibt bei Zahlen und Farbton. Der Ersatz-Stil kommt aus der Liste der Stile ohne Ohne und Separation. */
  const VAR_STYLES = ['raster', 'ed', 'halftone', 'ascii', 'contour', 'mosaic', 'shapes'];
  let varOff = [0, 0];   /* Startversatz je Durchgang: die Plaetze waehlen verschiedene Stile und Paletten, nie zweimal dieselbe */
  function varSignature(st, amt, slot) {
    if (amt < 0.1) return;
    const what = slot % 3, key0 = st.col && st.col.key;
    if (what !== 1) { const pls = D.PALETTES.filter(x => x[0] !== key0 && x[0] !== 'risosep'); const pl = pls[(varOff[1] + [0, 2, 3, 5, 6].indexOf(slot) * 7) % pls.length]; if (pl && st.col) { st.col.colors = pl[3].slice(); st.col.mode = pl[2]; st.col.key = pl[0]; } }
    if (what !== 0) { const ms = VAR_STYLES.filter(x => x !== st.style.mode); st.style.mode = ms[(varOff[0] + [1, 2, 4, 5, 7].indexOf(slot)) % ms.length]; }
  }
  function mutateState(st, amt, slot) {
    const lab = LAB && LAB.mode === 'lab';
    if (lab) {
      const sel = LAB.st.sel, nodes = st.graph.nodes.filter(n => sel == null || n.id === sel);
      nodes.forEach(nd => {
        DotNodes.paramsOf(nd).forEach(q => {
          const v = nd.p[q.k];
          if (q.min != null && typeof v === 'number' && Math.random() < 0.7) nd.p[q.k] = mutateNum(v, q, amt);
          else if (q.type === 'color' && Math.random() < amt * 2) nd.p[q.k] = hueShift(v, (Math.random() * 2 - 1) * 160 * amt);
          else if (q.type === 'select' && q.k !== 'layer' && q.k !== 'look' && q.k !== 'font' && Math.random() < amt * 0.6 && q.options.length) nd.p[q.k] = q.options[Math.random() * q.options.length | 0][0];
        });
        if (nd.type === 'style' && Math.random() < amt) { const pl = D.PALETTES[Math.random() * D.PALETTES.length | 0]; nd.p.col.colors = pl[3].slice(); nd.p.col.mode = pl[2]; nd.p.col.key = pl[0]; }
        if (nd.type === 'draw' || (nd.type === 'pattern' && Math.random() < 0.5)) nd.p.seed = 1 + (Math.random() * 99 | 0);
      });
    } else {
      for (const p in REG) {
        if (p.startsWith('graph.') || p.startsWith('ly#') || p.startsWith('frame.') || p.startsWith('text.') || p.startsWith('fluid.') || p.startsWith('anim.') || /\.(seed|res|px)$/.test(p) && Math.random() < 0.5) continue;
        const v = getPath(st, p); if (typeof v !== 'number' || Math.random() > 0.45) continue;
        setPath(st, p, mutateNum(v, Object.assign({ step: 0.01 }, paramInfo(p)), amt));
      }
      if (Math.random() < amt * 1.5) st.col.colors = st.col.colors.map(c => hueShift(c, (Math.random() * 2 - 1) * 120 * amt));
      if (slot != null) varSignature(st, amt, slot);
    }
    return st;
  }
  function showVariants() {
    varEl.hidden = false; varEl.textContent = '';
    const lab = LAB && LAB.mode === 'lab', sel = lab && LAB.st.sel != null;
    const amtSeg = h('div', { class: 'seg' }, [[0.08, tr('Sanft')], [0.18, tr('Mittel')], [0.38, tr('Wild')]].map(o => { const b = h('button', { type: 'button', 'aria-checked': String(varAmt === o[0]), role: 'radio', text: o[1] }); b.onclick = () => { varAmt = o[0]; showVariants(); }; return b; }));
    varEl.append(h('div', { class: 'vg-h' }, h('b', { text: tr('Varianten') }), h('small', { text: lab ? (sel ? tr('nur gewählter Knoten') : tr('alle Knoten')) : tr('Studio-Regler') }), amtSeg,
      btn(tr('Neu würfeln'), showVariants, 'small'), btn('×', hideVariants, 'small ghost', tr('Schließen (Esc)'))));
    const grid = h('div', { class: 'vg-grid' });
    varEl.append(grid);
    const ref = refSize(), k = Math.min(1, 420 / Math.max(ref[0], ref[1]));
    const base = clone(S);
    varOff = [Math.random() * 7 | 0, Math.random() * 97 | 0];
    const sts = Array.from({ length: 9 }, (_, i) => i === 4 ? clone(base) : mutateState(clone(base), varAmt, i < 4 ? i : i - 1));
    let i = 0;
    const next = () => {
      if (varEl.hidden) return;
      if (i >= 9) { freeExportTargets(); dirty = true; return; }
      const st = sts[i], cell = h('button', { type: 'button', class: 'vg-c' + (i === 4 ? ' cur' : ''), title: i === 4 ? tr('Aktueller Stand') : tr('Diese Variante übernehmen') });
      try {
        /* Stufe 13 U12: ueber den Kachel-Weg (thumbOne): kennt Zeichensatz und Fehlerdiffusion, falls eine Variante den Stil wechselt */
        const cv = document.createElement('canvas'); thumbOne({ kind: 'state', data: st }, cv, { w: Math.round(ref[0] * k), h: Math.round(ref[1] * k), t: animT, tag: 'var' });
        cv.className = 'vg-img'; cell.append(cv);
      } catch (e) { cell.append(h('small', { text: tr('Fehler') })); }
      cell.append(h('em', { text: i === 4 ? tr('JETZT') : String(i < 4 ? i + 1 : i).padStart(2, '0') }));
      if (i !== 4) cell.onclick = () => { const keep = { src: S.src, layers: S.layers, frame: S.frame }; S = st; Object.assign(S, keep); S.graph.on = graphShouldOn(); if (LAB) { LAB.build(); LAB.buildInspector(); } refreshPanels(); invalidate(); hideVariants(); toast(tr('Variante übernommen')); };
      else cell.onclick = hideVariants;
      grid.append(cell); i++;
      requestAnimationFrame(next);
    };
    next();
  }
  function hideVariants() { varEl.hidden = true; varEl.textContent = ''; dirty = true; }
  addEventListener('keydown', e => { if (e.key === 'Escape' && !varEl.hidden) { hideVariants(); $('#btnVar').focus(); } }, true);   /* Stufe 14 A1c/T1-03: Aufnahmephase, damit das Mehr-Menue den Esc nicht schluckt */

  window.__ktl = ktlBuild; ktlBuild();
  $('#btnKeys').onclick = () => { ktl.classList.toggle('pinned'); ktlBuild(); };
  addEventListener('keydown', e => {   /* T1-08 (Stufe 14 R3): Esc schliesst die Zeitleiste, wenn der Fokus darin, auf ihrem Knopf oder frei im Fenster liegt und kein anderes Fenster offen ist */
    if (e.key !== 'Escape' || e.defaultPrevented || ktl.hidden || !ktl.classList.contains('pinned')) return;
    const ae = document.activeElement, free = !ae || ae === document.body || ae.id === 'btnKeys';
    if (!ktl.contains(ae) && !(free && !(window.DotSnapshots && DotSnapshots.overlayOpen()))) return;
    ktl.classList.remove('pinned'); ktlBuild(); if (!free) $('#btnKeys').focus();
  });
  $('#btnVar').onclick = () => (varEl.hidden ? showVariants() : hideVariants());


  /* ================= PROJECT FILE (.dotlab): settings + all media in one file ================= */
  const PMAGIC = 'DOTLABPRJ1';
  async function saveBig(name, blob) {
    if (!bridge) { saveBlob(name, blob); return true; }
    const r = await bridgeCall({ cmd: 'saveBegin', name });
    if (!r || !r.ok) { if (r && r.error) toast(r.error, true); return false; }
    const CH = 6 * 1024 * 1024;
    for (let i = 0; i < blob.size; i += CH) {
      busy(true, tr('Speichere Projekt … {p} %', { p: Math.round(i / blob.size * 100) }));
      const a = await bridgeCall({ cmd: 'saveAppend', token: r.token, b64: await blobB64(blob.slice(i, i + CH)) });
      if (!a || !a.ok) throw new Error((a && a.error) || tr('Schreiben fehlgeschlagen'));
    }
    await bridgeCall({ cmd: 'saveEnd', token: r.token });
    toast(tr('Projekt gespeichert: {p}', { p: r.path }));
    return true;
  }
  /* Stufe 12 G, M50: die Teile des Projekts (Zustand, Medien-Liste, Blobs). o.maxBytes: Quelle/Ebene darueber werden ausgelassen (skipped); o.cache: Bild der Quelle nur bei neuer Quelle neu kodieren (Absturzsicherung, recover.js) */
  async function packParts(o) {
      o = o || {}; const skipped = [];
      const st = await inlineLogo(cloneOut()); st.__v = STATE_VERSION;
      st.graph.nodes.forEach(n => { delete n._live; delete n._R; });
      const media = [], blobs = []; let off = 0;
      const add = (key, blob, name, type, extra) => { if (o.maxBytes && blob.size > o.maxBytes && (key === 'src' || key.startsWith('ly'))) { skipped.push(key); return; } media.push(Object.assign({ key, name, type: type || blob.type || '', size: blob.size, offset: off }, extra || {})); blobs.push(blob); off += blob.size; };
      if (S.src.kind === 'image' || S.src.kind === 'video') {
        const f = lastFile || srcInfo.file;
        if (f) add('src', f, f.name || 'quelle', f.type);
        else if (S.src.kind === 'image' && srcInfo.el) {
          let sb = o.cache && o.cache.src && o.cache.src.ver === srcVersion ? o.cache.src.blob : null;
          if (!sb) { const c = document.createElement('canvas'); c.width = srcInfo.w; c.height = srcInfo.h; c.getContext('2d').drawImage(srcInfo.el, 0, 0); sb = await new Promise(r => c.toBlob(r, 'image/png')); if (o.cache) o.cache.src = { ver: srcVersion, blob: sb }; }
          add('src', sb, (srcInfo.name || 'quelle') + '.png', 'image/png');
        }
      }
      if (srcInfo.subject && DotMasks.validMask(srcInfo.subject.data, srcInfo.subject.w, srcInfo.subject.h) && (S.src.kind === 'image' || S.src.kind === 'video')) add('mask', new Blob([srcInfo.subject.data]), 'maske.bin', 'application/octet-stream', { mask: { w: srcInfo.subject.w, h: srcInfo.subject.h } });   // F1
      S.layers.forEach(L => { const m = MEDIA[L.uid], f = m && m.asset && m.asset.file; if (f) add('ly' + L.uid, f, f.name || L.name, f.type); });
      DotZones.packPix(S.zones, DotObjects.masks).forEach(z => add(DotObjects.zoneMediaKey(z.key), new Blob([z.bytes]), 'zone.bin', 'application/octet-stream', { zone: { key: z.key, w: z.w, h: z.h } }));   // Z1: Pixel-Zonen
      DotObjects.packZones(S.layers).forEach(z => add(DotObjects.zoneMediaKey(z.key), new Blob([z.bytes]), 'form.bin', 'application/octet-stream', { zone: { key: z.key, w: z.w, h: z.h } }));   // O1: Formmasken der Ebenen
      if (eng.lut && eng.lutData && S.cin.lut) add('lut', new Blob([eng.lutData.buffer]), S.cin.lut, 'application/octet-stream', { lut: eng.lut });
      const mode = LAB ? LAB.mode : 'studio', saved = new Date().toISOString();
      if (o.parts) return { st, media, blobs, skipped, mode, saved, name: srcInfo.name || tr('projekt') };
      const hb = new TextEncoder().encode(JSON.stringify({ v: STATE_VERSION, app: 'DotLab', mode, saved, state: st, media }));
      const lenb = new Uint8Array(4); new DataView(lenb.buffer).setUint32(0, hb.length, true);
      const name = ((srcInfo.name || tr('projekt')).replace(/\.[^.]+$/, '').replace(/[^\w\-äöüÄÖÜß ]+/g, '') || tr('projekt')) + '.dotlab';
      return { name, blob: new Blob([PMAGIC, lenb, hb].concat(blobs)) };
  }
  const packProject = packParts;
  async function saveProject() {
    busy(true, tr('Projekt wird gepackt …')); await nextFrame();
    try {
      const p = await packProject();
      await saveBig(p.name, p.blob);
    } catch (e) { console.error(e); toast(tr('Projekt: {m}', { m: e.message }), true); }
    busy(false);
  }
  function restoreLayer(L, a) {
    normLayers([L]);
    MEDIA[L.uid] = { asset: a, clip: a.clip || null, w: a.w, h: a.h };
    if (a.clip) { a.clip.cfg = L.v; eng.layerFrame(L.uid, 0, a.el, a.w, a.h); if (a.clip.play) a.clip.play(S.anim.play); } else uploadLayerStill(L.uid, a);
    S.layers.push(L);
  }
  async function loadProject(file) {
    busy(true, tr('Öffne Projekt …')); await nextFrame();
    try {
      if (await file.slice(0, PMAGIC.length).text() !== PMAGIC) throw new Error('keine Peppermoth-Projektdatei');
      const len = new DataView(await file.slice(10, 14).arrayBuffer()).getUint32(0, true);
      const head = JSON.parse(await file.slice(14, 14 + len).text()), base = 14 + len;
      const pv = Math.max(stateVer({ __v: head.v }), stateVer(head.state));
      if (pv > STATE_VERSION) throw new Error('Datei stammt aus einer neueren Version von Peppermoth');
      const st = migrate(head.state, pv);
      const part = m => new File([file.slice(base + m.offset, base + m.offset + m.size)], m.name, { type: m.type });
      S.layers.slice().forEach(L => removeLayer(L.uid));
      const layers = st.layers || [];
      applyState(Object.assign({}, st, { layers: [] }), false);
      S.layers = []; S.keys = clone(st.keys || {}); S.vloop = clone(st.vloop || S.vloop); S.macro = Object.assign({ int: 1, chaos: 0, hue: 0, sat: 1, wear: 0 }, st.macro || {});
      const ms = head.media.find(m => m.key === 'src');
      if (ms) { busy(true, tr('Lade Quelle …')); const f = part(ms), a = await DotMedia.decode(f); a.file = a.file || f; useAsset(a); }
      else if (st.src && st.src.kind === 'gen') useGenerator();
      else if (st.src && st.src.kind === 'make' && st.make && st.make.on && window.DotMakeSrc) DotMakeSrc.activate({ restore: true });   /* Stufe 9 A */
      S.src = Object.assign(S.src, st.src.kind === 'cam' ? {} : { kind: st.src.kind });
      const mmask = head.media.find(m => m.key === 'mask');   // F1: Freistellmaske der Quelle
      if (mmask && mmask.mask) { try { const bytes = new Uint8Array(await part(mmask).arrayBuffer()); if (DotMasks.validMask(bytes, mmask.mask.w, mmask.mask.h)) { srcInfo.subject = { data: bytes, w: mmask.mask.w, h: mmask.mask.h }; maskSync(); } } catch (e) { toast(tr('Maske: {m}', { m: e.message }), true); } }
      for (const mz of head.media.filter(m => DotObjects.isZoneMedia(m.key) && m.zone)) {   // O1: Formmasken vor den Ebenen ins Register
        try { const bytes = new Uint8Array(await part(mz).arrayBuffer()); if (!DotObjects.masks.set(mz.zone.key, bytes, mz.zone.w, mz.zone.h)) throw new Error('ungueltige Form'); } catch (e) { toast(tr('Form: {m}', { m: e.message }), true); }
      }
      for (const L of layers) {
        const mm = head.media.find(m => m.key === 'ly' + L.uid); if (!mm) continue;
        busy(true, tr('Lade Ebene „{name}“ …', { name: L.name }));
        try { const f = part(mm), a = await DotMedia.decode(f); a.file = a.file || f; restoreLayer(L, a); } catch (e) { toast(L.name + ': ' + e.message, true); }
      }
      const ml = head.media.find(m => m.key === 'lut');
      if (ml) eng.setLut(Object.assign({ data: new Float32Array(await part(ml).arrayBuffer()) }, ml.lut));
      S.frame = clone(st.frame);
      uid = Math.max(uid, ...layers.map(l => l.uid + 1), ...S.fx.map(e => e.uid + 1), 1);
      if (LAB) { if (head.mode && head.mode !== LAB.mode) LAB.applyMode(head.mode); else { LAB.build(); LAB.buildInspector(); } S.graph.on = graphShouldOn(); }
      stackReset(); refreshPanels(); invalidate(); fitSoon(); updateTransport();
      toast(tr('Projekt geöffnet: {name} ({n} Medien)', { name: file.name, n: head.media.length }));
    } catch (e) { console.error(e); toast(tr('Projekt: {m}', { m: e.message }), true); }
    busy(false);
  }
  $('#projFile').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) loadProject(f); });
  /* Freigabe R3: .dotlab-Datei, mit der die Exe gestartet wurde (Doppelklick, "Oeffnen mit"): beim Start per Befehl launchFile abholen, spaeter als Nachricht {type:'openFile', name, b64};
     laedt wie "Projekt oeffnen"; ist schon gearbeitet worden (Verlauf nicht leer), kommt vorher eine Rueckfrage. Dieselbe Datei wird nicht doppelt geladen (Abholen und Nachricht koennen sich kreuzen). */
  let lastLaunch = '';
  function openLaunch(name, b64) {
    if (WP.on || typeof b64 !== 'string' || !b64) return;
    const key = (name || '') + ':' + b64.length + ':' + b64.slice(0, 64) + b64.slice(-64); if (key === lastLaunch) return;
    if (histPos > 0 && !confirm(tr('Das aktuelle Projekt wird durch „{name}“ ersetzt. Ungespeicherte Änderungen gehen verloren. Fortfahren?', { name: name || 'Projekt' }))) return;
    lastLaunch = key;
    try { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); loadProject(new File([u], name || 'projekt.dotlab')); }
    catch (e) { console.error(e); toast(tr('Projekt: {m}', { m: e.message }), true); }
  }
  if (bridge) {
    bridge.addEventListener('message', e => { const m = e.data; if (m && m.type === 'openFile') openLaunch(m.name, m.b64); });
    document.addEventListener('pm:ready', () => { if (!WP.on) bridgeCall({ cmd: 'launchFile' }, 8000).then(r => { if (r && r.ok && r.b64) openLaunch(r.name, r.b64); }).catch(() => {}); }, { once: true });
  }


  /* ================= EINFACH-MODUS (K4): Ansicht der Studio-Karten – Quelle, Bibliothek, Feinschliff, Ausgabe; kein eigener Container ================= */
  const graphShouldOn = () => !!LAB && (LAB.mode === 'lab' || (LAB.mode === 'easy' && !!S.graph.easy && S.graph.nodes.length > 0));

  /* ================= FREISTELLEN: cut a subject out of the source or a layer ================= */
  async function canvasFile(cv, name) {
    const b = await new Promise(r => cv.toBlob(r, 'image/png'));
    return new File([b], (name || tr('motiv')).replace(/\.[^.]+$/, '') + tr('-frei') + '.png', { type: 'image/png' });
  }
  function stillOf(el, w, h) { // freeze the current frame (video) or copy the image so later edits start from the original
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(el, 0, 0, w, h); return c;
  }
  /* A2: Ansicht "Mit Stil" im Ausschneide-Editor: Vorschau als Bild plus Abbildung Bildpunkt (0..1, y nach unten) -> Vorschaupixel.
     Umkehrung der Platzierung im Shader 'place' (Zoom, Drehung, Versatz, Spiegeln, Einpassen). */
  function cutSnap() {
    renderPreview();   // gleich danach lesen: der Zeichenpuffer ist nur im selben Durchlauf gültig
    const c = document.createElement('canvas'); c.width = out.width; c.height = out.height; c.getContext('2d').drawImage(out, 0, 0); return c;
  }
  function cutToFrame(nx, ny) {
    const F = S.frame, W = out.width, H = out.height, A = aspectOf(), sa = srcInfo.w / srcInfo.h;
    const hs = F.fit === 'contain' ? Math.min(1, A / sa) : Math.max(1, A / sa), szx = sa * hs, szy = hs, z = F.zoom;
    const slx = Math.max(0, 1 - A / (szx * z)) * 0.5, sly = Math.max(0, 1 - 1 / (szy * z)) * 0.5;
    let px = (nx - 0.5 - F.ox * slx) * szx, py = ((1 - ny) - 0.5 - F.oy * sly) * szy;
    px *= (F.flipX ? -1 : 1) * z; py *= (F.flipY ? -1 : 1) * z;
    const r = F.rot * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r), qx = c * px - sn * py, qy = sn * px + c * py;
    return [(qx / A + 0.5) * W, (1 - (qy + 0.5)) * H];
  }
  async function openCutout(target) {
    if (!window.DotCutout) { toast(tr('Ausschneiden ist nicht geladen.'), true); return; }
    let el, w, h, name, prev = null, L = null;
    if (target === 'src') {
      if (S.src.kind !== 'image' && S.src.kind !== 'video') { toast(tr('Zum Ausschneiden erst ein Bild oder Video als Quelle öffnen.'), true); return; }
      const a = srcInfo.cut; if (a) { el = a.orig; prev = srcInfo.subject || a.mask; } else { el = srcInfo.el; prev = srcInfo.subject || null; }
      w = srcInfo.w; h = srcInfo.h; name = srcInfo.name || 'quelle';
    } else {
      L = S.layers.find(l => l.uid === target); const m = L && MEDIA[L.uid]; if (!m) return;
      const a = m.asset; if (a.cut) { el = a.cut.orig; prev = a.cut.mask; } else el = a.el;
      w = a.w; h = a.h; name = L.name;
      const sh = L.shape && L.shape.zone === DotObjects.ownKey(L) && DotObjects.masks.get(L.shape.zone);
      if (sh) prev = { data: sh.data, w: sh.w, h: sh.h };
    }
    if (!el || !w || !h) { toast(tr('Diese Quelle lässt sich nicht ausschneiden (HDR/Gleitkomma?).'), true); return; }
    const orig = el instanceof HTMLCanvasElement ? el : stillOf(el, w, h);
    const isVid = target === 'src' ? S.src.kind === 'video' : !!(MEDIA[target] && MEDIA[target].clip);
    const actions = target === 'src'
      ? (isVid ? [['mask', tr('Als Maske nutzen: Stil nur auf das Motiv (Video läuft weiter)')], ['top', tr('Motiv als Standbild-Ebene darüber (eingebrannt)')], ['src', tr('Hintergrund entfernen, Standbild (eingebrannt)')]]
        : [['top', tr('Motiv als Ebene darüber (eingebrannt)')], ['src', tr('Hintergrund entfernen (eingebrannt)')], ['mask', tr('Als Maske nutzen: Stil nur auf das Motiv')]])
      : isVid ? [['dup', tr('Als neue Ebene (Standbild, eingebrannt)')]] : [['apply', tr('Ebene freistellen (eingebrannt)')], ['dup', tr('Als neue Ebene (eingebrannt)')]];
    // "Mit Stil": nur wo die Vorschau deckungsgleich zum Bild liegt (Quelle; Ebene, die der Quelle folgt und dasselbe Seitenverhältnis hat)
    let styled = null, styledWhy = '';
    if (target === 'src') styled = { snap: cutSnap, toFrame: cutToFrame };
    else if (L.follow && Math.abs(w / h - srcInfo.w / srcInfo.h) < 0.01) styled = { snap: cutSnap, toFrame: cutToFrame };
    else styledWhy = tr('Diese Ebene hat eine eigene Lage und eigenen Look: die Vorschau lässt sich nicht deckungsgleich unterlegen. Das Original genügt zum Ausschneiden.');
    const res = await DotCutout.open({ src: orig, w, h, name, actions, mask: prev, dock: stage, styled, styledWhy });
    if (!res) return;
    if (res.action === 'ok' || res.action === 'clear') {   // O2: nichts wird eingebrannt, nur die Form gespeichert
      if (target === 'src') {
        srcInfo.subject = res.mask || undefined; maskSync();
        toast(res.mask ? tr('Form gespeichert. Effekt-Karte, „Wirkt auf“: Nur Motiv') + (isVid ? tr(' (aus dem aktuellen Standbild, Video läuft weiter)') : '') : tr('Form entfernt'));
      } else if (res.mask) { DotObjects.setShape(L, res.mask.data, res.mask.w, res.mask.h, L.shape ? { inv: L.shape.inv, soft: L.shape.soft, str: L.shape.str } : null); toast(tr('Form der Ebene gespeichert – das Bild bleibt unberührt')); }
      else { DotObjects.clearShape(L); toast(tr('Form der Ebene entfernt')); }
      invalidate(); refreshPanels(); dirty = true; return;
    }
    busy(true, tr('Übernehme Freistellung …')); await nextFrame();
    try {
      const cv = res.canvas, file = await canvasFile(cv, name);
      const asset = { kind: 'image', name: tr('{name} · frei', { name: name.replace(/\.[^.]+$/, '') }), w: cv.width, h: cv.height, el: cv, file, info: tr('Freigestellt · {w}×{h}', { w: cv.width, h: cv.height }), cut: { orig, mask: res.mask } };
      if (target === 'src' && res.action !== 'src' && res.mask) { srcInfo.subject = res.mask; maskSync(); }   // F1: Maske wirkt auf Stil/Effekte (bei Video auch im Export)
      if (res.action === 'mask') {
        S.style.mask = DotMasks.normalize(S.style.mask) || { src: 'subject', inv: false, soft: 0 };
        toast(tr('Maske gespeichert – der Stil wirkt jetzt nur auf das Motiv (Effekte: Karte, „Wirkt auf“)'));
      } else if (res.action === 'top' || res.action === 'dup') {
        addLayer(asset, res.action === 'top' ? 'top' : (L ? L.role : 'top'));
        toast(res.action === 'top' ? tr('Motiv liegt jetzt als Ebene über dem Stil') : tr('Neue Ebene: {name}', { name: asset.name }));
      } else if (res.action === 'apply' && L) {
        MEDIA[L.uid] = { asset, clip: null, w: asset.w, h: asset.h }; uploadLayerStill(L.uid, asset); L.name = asset.name;
        toast(tr('Ebene freigestellt'));
      } else if (res.action === 'src') {
        // the empty part becomes the style's paper so only the subject gets stylised
        let pc = [1, 1, 1]; try { pc = eng.paperColor(resolve(animT), 'auto'); } catch (e) { /* default white */ }
        const c2 = document.createElement('canvas'); c2.width = cv.width; c2.height = cv.height; const x = c2.getContext('2d');
        x.fillStyle = 'rgb(' + pc.map(v => Math.round(v * 255)).join(',') + ')'; x.fillRect(0, 0, c2.width, c2.height); x.drawImage(cv, 0, 0);
        const keepFrame = clone(S.frame);
        useAsset({ kind: 'image', name: asset.name, w: c2.width, h: c2.height, el: c2, file: await canvasFile(c2, name), info: asset.info });
        srcInfo.cut = asset.cut; srcInfo.subject = res.mask; maskSync(); S.frame = keepFrame;
        toast(tr('Hintergrund entfernt'));
      }
      invalidate(); refreshPanels(); dirty = true;
    } catch (e) { console.error(e); toast(tr('Freistellen: {m}', { m: e.message }), true); }
    busy(false);
  }

  /* ================= LAB (node editor) ================= */
  const lookCache = {};
  function lookResolved(i) { if (!D.LOOKS[i]) return null; if (!lookCache[i]) { const s = lookState(D.LOOKS[i].s); s.layers = []; s.text = Object.assign({}, s.text, { on: false }); s.srcLum = srcLum; lookCache[i] = s; } lookCache[i].srcLum = srcLum; return lookCache[i]; }
  try {
    LABA = { $, $$, h, clone, clamp, toast, slider, select, toggle, color, group, hint, btn, invalidate, refreshPanels, getPath, setPath, frameUV, eng, D,
      get S() { return S; }, defaults, setTool: t => setTool(t), tool: () => tool, dirty: () => { dirty = true; },
      openMedia: () => $('#mediaFile').click(), openFile: () => $('#file').click(), lookStateOf: i => lookResolved(i),
      setMode: m => LAB.setMode(m),
      onModeChange: m => { /* K4: Einfach <-> Studio blendet nur Karten ein/aus (kein Neuaufbau); Werte aus dem Labor werden in allen Karten gezeigt */
        const prev = viewMode; viewMode = m;
        S.graph.on = graphShouldOn(); invalidate();
        if (prev === 'lab' || m === 'lab') refreshPanels(m === 'lab' ? ['style'] : undefined); else syncStack();
        fitSoon(); updateHud();
      } };
    LAB = DotLabInstall(LABA);
    if (window.DotChain) DotChain.initUI({ S: () => S, h, btn, toast, invalidate, lab: () => LAB });
    S.graph.on = false;
    let m0 = 'studio'; try { m0 = localStorage.getItem('dotlab.mode') || 'studio'; } catch (e) { /* ignore */ }
    if (!WP.on && (m0 === 'lab' || m0 === 'easy')) setTimeout(() => LAB.applyMode(m0), 50);
  } catch (e) { console.error('Lab', e); }
  /* ---------- K3: Stil-Bibliothek anbinden ---------- */
  function libInit() {
    if (!window.DotLibrary || libInit.done) return; libInit.done = true;
    DotLibrary.init({
      h, btn, toast: (m, err) => toast(m, err), stateVersion: STATE_VERSION,
      looks: () => D.LOOKS.concat(D.KIT_LOOKS || []), recipes: () => window.DotRecipes || [],
      applyLook: (L, i) => { applyLook(L, i); if (LAB && LAB.mode === 'easy') { S.graph.easy = false; S.graph.on = graphShouldOn(); invalidate(); } }, applyRecipe: rc => LAB.applyRecipe(rc), applyPreset: st => applyState(st, true),
      reveal: e => { if (e.kind === 'recipe' && LAB && LAB.mode === 'studio') LAB.setMode('lab'); },
      currentPreset: () => stateForPreset(), currentRecipe: name => LAB.currentRecipe(name),
      exportPreset: async () => saveBlob('peppermoth-preset.json', new Blob([JSON.stringify(await inlineLogo(stateForPreset()), null, 1)], { type: 'application/json' })),
      importPreset: () => $('#presetFile').click(),
      busy: () => busyExport || recorder, thumb: (e, cv, o) => thumbOne(e, cv, o), thumbsDone: () => { freeExportTargets(); dirty = true; }
    });
    if (window.DotMix) { DotMix.init({ entries: () => DotLibrary.all().filter(e => e.kind === 'look'), part: e => { const st = lookState(e.data), o = { adj: st.adj, style: st.style, col: st.col, fx: st.fx, mod: st.mod, keys: {} }; if (e.data.text) o.text = st.text; return o; } }); refreshPanels(['mix']); }   /* Stufe 12 F, J1: Looks fuer das Mischpult; die Karte war schon ohne Auswahl gebaut */
    const lb = $('#btnLib'); if (lb) lb.onclick = () => DotLibrary.open();
    const cnt = () => { if (lb) lb.title = tr('Stil-Bibliothek öffnen – {n} Einträge (Looks, Rezepte, Voreinstellungen)', { n: DotLibrary.all().length }); };
    DotLibrary.onChange(() => cnt());
    cnt();
  }
  /* Stufe 6 A S1: Anbindung des Stil-Baukastens (kit.js). Belegungen laufen ueber applyState (ein Undo-Eintrag, Neuzeichnen, Kartenstapel). Sperren: DotRandom (Unterschluessel kit). */
  const KIT = (() => {
    if (!window.DotKit || !DotKit.apply) return null;
    DotKit.configure({ defaults, gradColors });
    D.LOOKS.forEach(L => { if (!L.s && L.kit) L.s = DotKit.compose(L.kit); });
    const commit = (ns, gen) => { ns.__v = STATE_VERSION; applyState(ns, false); if (gen) { stopCam(); vid.pause(); if (mainClip && mainClip.play) mainClip.play(false); } };
    const label = (slot, id) => { const b = DotKit.presets(slot).find(p => p.id === id); return tr(DotKit.slot(slot).label) + (b ? ': ' + tr(b.label) : ''); };
    return {
      slots: () => DotKit.SLOTS.map(sl => ({ id: sl.id, label: sl.label, locked: DotRandom.isKitLocked(sl.id), value: DotKit.read(S, sl.id), presets: sl.presets.map(p => ({ id: p.id, label: p.label })) })),
      read: slot => DotKit.read(S, slot),
      ignored: slot => slot === 'farbe' && DotKit.colorIgnored(S),
      apply: (slot, id) => { const b = DotKit.presets(slot).find(p => p.id === id); if (!b) return false; commit(DotKit.apply(S, slot, id), !!(b.patch.src && b.patch.src.kind === 'gen')); toast(label(slot, id)); if (b.needs) needsNotice(b.needs); return true; },
      roll: seed => {
        const lk = DotRandom.kitLocks();
        if (DotKit.ids.every(id => lk[id])) { toast(tr('Alle Fächer sind gesperrt.'), true); return null; }
        const r = DotKit.roll(S, lk, seed === undefined ? (Math.random() * 4294967296) >>> 0 : seed);
        commit(r.state, false); toast(tr('Würfel: {s}', { s: Object.keys(r.picks).map(k => label(k, r.picks[k])).join(', ') }));
        return r.picks;
      },
      rollSlot: slot => {   /* nur dieses Fach wuerfeln (alle anderen gelten als gesperrt); ein ausdruecklicher Klick gilt auch fuer ein gesperrtes Fach */
        const lk = {}; DotKit.ids.forEach(id => { lk[id] = id !== slot; });
        const r = DotKit.roll(S, lk, (Math.random() * 4294967296) >>> 0);
        if (!r.picks[slot]) { toast(tr('Für dieses Fach gibt es keine andere Belegung zum Würfeln.'), true); return null; }
        commit(r.state, false); toast(tr('Würfel: {s}', { s: label(slot, r.picks[slot]) })); return r.picks;
      },
      preview: (slot, id, cv, o) => thumbOne({ kind: 'state', data: DotKit.apply(S, slot, id) }, cv, o),
      lock: slot => DotRandom.toggleKit(slot),
      locked: slot => DotRandom.isKitLocked(slot),
      regrow: () => regrowLinie(), canRegrow: () => !!(window.DotKitUI && DotKitUI.regrowTarget(S) != null)
    };
  })();
  kitApi = KIT; if (window.DotKitUI) DotKitUI.update();
  /* ---------- Stufe 8 B1: Buehne (stage.js) ---------- */
  if (window.DotStage) DotStage.init({
    h, btn, toast: (m, err) => toast(m, err), S: () => S, MEDIA, view, vp: vpEl, stage, ref: () => (refCache[0] ? refCache : refSize()), tool: () => tool, setTool: t => setTool(t),
    sel: () => selUid, select: uid => { if (S.edit && uid !== S.edit.uid) { if (uid != null) DotObjEdit.enter(uid); return; } selUid = uid; updateLayerBox(); refreshPanels(['media']); },
    editUid: () => (S.edit ? S.edit.uid : null), enterObj: uid => DotObjEdit.enter(uid), leaveObj: () => DotObjEdit.leave(),
    invalidate, commit: zoneCommit, amend: histAmend, histMark, hold: on => { histHold = !!on; if (on) clearTimeout(histT); }, refresh: ids => refreshPanels(ids),
    layerGeom, resolved: id => resolvedLayer(id), drawThumb, srcInfo: () => srcInfo, subject: () => srcInfo.subject || null,
    followPts: () => (srcInfo.w ? [cutToFrame(0.5, 0.5), cutToFrame(1, 0.5), cutToFrame(0.5, 1)] : null),
    blendModes: () => D.BLEND_MODES, pickStyle: (L, ev) => DotZonePaint.pickStyle(L, ev), openCutout: uid => openCutout(uid),
    duplicate: L => duplicateLayer(L), remove: id => removeLayer(id), openMedia: () => $('#mediaFile').click(), openFile: () => $('#mediaFile').click(), importFiles: (fs, t) => importFiles(fs, t),
    coarse: matchMedia('(pointer: coarse)').matches,
    importObject: async f => { busy(true, tr('Lade {name} …', { name: f.name })); await nextFrame(); try { const a = await DotMedia.decode(f); a.file = a.file || f; const L = addLayer(a, 'top', true); toast(tr('Objekt „{name}“ · {info}', { name: a.name, info: a.info })); return L; } finally { busy(false); dirty = true; } }
  });
  if (window.DotStage && window.DotObjEdit) DotStage.onDouble(L => { DotObjEdit.enter(L.uid); return true; });   /* B2: Doppelklick auf ein Objekt = hineingehen */
  if (window.DotObjMatch) DotObjMatch.init({ S: () => S, sel: () => selUid, toast: (m, err) => toast(m, err), resolve: () => resolve(animT), ref: () => (refCache[0] ? refCache : refSize()), render: (k, R) => renderOffscreen(k, R, { tag: 'ang' }), eng, snap: () => histNow(), invalidate, refresh: ids => refreshPanels(ids), done: () => freeExportTargets() });
  if (window.DotObjEasy) DotObjEasy.init({   /* B2 (B10): Einfach-Modus in drei Schritten */
    h, btn, toast: (m, err) => toast(m, err), S: () => S, opened: () => S.src.kind === 'image' || S.src.kind === 'video', openFile: () => $('#file').click(), openLibrary: () => $('#btnLib').click(),
    pickSubject: () => DotZonePaint.split(), looks: () => zoneHooks.looks(), objectLook: (L, i) => zoneHooks.objectLook(L, i), invalidate, commit: zoneCommit,
    projectLook: i => { const lk = zoneHooks.looks()[i]; if (!lk) return; applyLook(lk, i); if (LAB && LAB.mode === 'easy') { S.graph.easy = false; S.graph.on = graphShouldOn(); } }
  });
  if (window.DotObjEdit) DotObjEdit.init({
    h, btn, toast: (m, err) => toast(m, err), S: () => S, stage, vp: vpEl, ref: () => (refCache[0] ? refCache : refSize()), tool: () => tool, sel: () => selUid, setSel: uid => { selUid = uid; },
    snap: () => { clearTimeout(histT); pushHist(); }, rebuild: () => { buildAtlas(); refreshPanels(); invalidate(); updateLayerBox(); }, invalidate,
    labMode: () => (LAB ? LAB.mode : 'studio'), studio: () => { if (LAB) LAB.applyMode('studio'); }
  });
  window.DotLab = { showTab: (id, quiet) => showTab(id, quiet), refreshPanels: ids => refreshPanels(ids), styleModes: () => STYLE_MODES, pickStyleMode, srcKind: () => S.src.kind, srcInfo: () => srcInfo, srcActions: { file: () => $('#file').click(), cam: () => startCam(), screen: () => startCam(true), gen: () => useGenerator(), demo: () => { const c = demoCanvas(); startOriginal(); useStill(c, c.width, c.height, 'demo'); } }, addMenu: () => openAddMenu(), toast: (m, err) => toast(m, err), sourceName: () => (S.src.kind === 'gen' ? '' : (srcInfo.name || '')), objEdit: window.DotObjEdit, undoDepth: () => histPos, stage: window.DotStage, zoneHooks, zonePaint: window.DotZonePaint, forces: window.DotForcesUI, objects: DotObjects, zones: window.DotZonesUI, zoneLib: DotZones, normLayers, kit: KIT, resolveAt: t => resolve(t), bgDraws: () => bgDraws, get calm() { return calm; }, get animT() { return animT; }, set animT(v) { animT = v; }, get frameN() { return frameN; }, set frameN(v) { frameN = v; }, setDecor, loadProject, STATE_VERSION, thumb: (st, cv, o) => thumbOne({ kind: 'state', data: st }, cv, o), thumbsDone: () => { freeExportTargets(); dirty = true; }, hist: { label: histLabel, len: () => hist.length, pos: () => histPos, at: i => hist[i], jump: i => undo(i - histPos), ver: () => srcVersion }, defaults: () => defaults(), autoTone: () => (window.DotTone ? DotTone.apply({ S: () => S, src: () => srcInfo, commit: zoneCommit, invalidate, refresh: ids => refreshPanels(ids), toast: (m, err) => toast(m, err) }) : null), rangeOf, SCHEMA, step: n => { for (let i = 0; i < (n || 1); i++) { const now = performance.now(); lastTs = now - 16.7; tickOnce(now); } },   /* genau ein Bild (16,7 ms), unabhaengig davon, wann zuletzt gezeichnet wurde */ get S() { return S; }, set S(v) { S = v; }, loadFile, makeNew: () => (window.DotMakeSrc ? DotMakeSrc.openDialog() : null), applyLook: i => applyLook(D.LOOKS[i], i), applyKitLook: i => { const L = D.KIT_LOOKS[i]; if (!L.s && L.kit) { L.s = DotKit.compose(L.kit); if (L.adj) L.s.adj = Object.assign({}, L.s.adj, L.adj); } applyLook(L, 1000 + i); }, applyState: (s, p) => applyState(s, p), libInit, refresh: () => { refreshPanels(); invalidate(); }, invalidate, eng, snapCmp, randomizeAll, toggleRandomLock: id => { const on = DotRandom.toggle(id); lockLabel(); toast(on ? tr('Zufall: {name} gesperrt', { name: tr(DotRandom.LABEL[id]) }) : tr('Zufall: {name} freigegeben', { name: tr(DotRandom.LABEL[id]) })); }, focusPaletteName, exportImage, exportSVG, exportTXT, exportHTML, get atlasRamp() { return atlasRamp; }, exportGIF, setTool, toggleSplit, fps: () => fps, useGenerator, autoCenter, renderOffscreen, rtToCanvas, view, AU, WP, probe: () => probe, wallpaperStart, geoOverlay, textOverlay, importFiles, addLayer, MEDIA, get mainClip() { return mainClip; }, selLayer, removeLayer, layerGeom, mediaTick, showTab, refreshPanels, cards: () => DotStack.paletteTabs(stackCards, stackCtx()), exportGIFRaw: null, get lab() { return LAB; }, packProject, loadProject, saveProject, openCutout, cutStyled: () => ({ snap: cutSnap, toFrame: cutToFrame }), exportVideoExact, EXP, setSubjectMask: m => { srcInfo.subject = m || undefined; maskSync(); invalidate(); refreshPanels(['fx', 'style']); }, get subjectMask() { return srcInfo.subject || null; } };
  /* ---------- Stufe 8b F: Daumenkino (flipbook.js). Haken: ein Lauf = kein Verlaufseintrag und kein Autosave; Uebernehmen = ein Eintrag, Abbrechen = Zustand davor ---------- */
  if (window.DotColorVar) DotColorVar.init({   /* G2/G3 (R3, R4): Farbvarianten-Streifen, Knallfarbe */
    h, btn, toast: (m, err) => toast(m, err), S: () => S,
    list: () => D.PALETTES.map(p => ({ key: p[0], name: p[1], mode: p[2], colors: p[3] })).concat((window.DotPalettes ? DotPalettes.own() : []).map(it => ({ key: it.id, name: it.name, mode: it.mode, colors: it.colors }))),
    thumb: (st, cv, o) => thumbOne({ kind: 'state', data: st }, cv, o), thumbsDone: () => { freeExportTargets(); dirty = true; },
    ignored: () => !!(window.DotKit && DotKit.colorIgnored(S)),
    blocked: () => (S.edit ? tr('Im Objekt-Modus nicht möglich. Erst „Zurück zum Projekt“.') : (busyExport || recorder) ? tr('Gerade läuft ein Export.') : ''),
    commit: zoneCommit, invalidate, refresh: () => refreshPanels(['color'])
  });
  if (window.DotColorVar) refreshPanels(['color']);   /* die Karte „Farbe“ wurde schon vor init gebaut */
  if (window.DotFlip) DotFlip.init({
    h, btn, toast: (m, err) => toast(m, err),
    entries: () => (window.DotLibrary ? DotLibrary.all().filter(e => e.kind === 'look') : []),
    apply: e => DotLibrary.apply(e),
    blocked: () => (S.edit ? tr('Im Objekt-Modus nicht möglich. Erst „Zurück zum Projekt“.') : (busyExport || recorder) ? tr('Gerade läuft ein Export.') : ''),
    rendered: () => !dirty,
    snapshot: () => ({ json: JSON.stringify(S), tab: activeTab, play: S.anim.play }),
    begin: () => { clearTimeout(histT); pushHist(); histHold = true; flipRun = flipQuiet = true; },
    restore: sn => {
      S = JSON.parse(sn.json); buildAtlas(); refreshPanels(); dirty = true; edDirty = true; fitSoon(); updUndo(); updateTransport(); updateHud();
      if (S.src.kind === 'video' && mainClip && mainClip.play) mainClip.play(S.anim.play);
      if (activeTab !== sn.tab) showTab(sn.tab, true);
    },
    end: (accepted, e, silent) => {
      histHold = false; flipRun = flipQuiet = false; clearTimeout(histT);
      if (accepted) { pushHist(); toast(tr('Look: {name}', { name: (e ? tr(e.name) : '') })); if (e && e.needs) needsNotice(e.needs); }
      else { dirty = true; if (!silent) toast(tr('Daumenkino abgebrochen')); }
    }
  });
  /* ---------- Stufe 12 D: Showreel (showreel.js). Ein Lauf wendet die Looks nacheinander an (wie die Bibliothek) und rechnet dazwischen die Bilder; Zustand davor wird exakt
     wiederhergestellt, kein Verlaufseintrag, kein Autosave, keine Zwischen-Toasts. ---------- */
  if (window.DotShowreel) DotShowreel.init({
    h, btn, toast: (m, err) => toast(m, err),
    entries: () => (window.DotLibrary ? DotLibrary.all().filter(e => e.kind === 'look') : []),
    apply: e => { DotLibrary.apply(e); eng.fluidReset(); },
    blocked: () => (S.edit ? tr('Im Objekt-Modus nicht möglich. Erst „Zurück zum Projekt“.') : (busyExport || recorder) ? tr('Gerade läuft ein Export.') : ''),
    snapshot: () => ({ json: JSON.stringify(S), tab: activeTab, play: S.anim.play }),
    begin: () => { clearTimeout(histT); pushHist(); histHold = true; flipRun = flipQuiet = true; },
    restore: sn => {
      S = JSON.parse(sn.json); buildAtlas(); refreshPanels(); dirty = true; edDirty = true; fitSoon(); updUndo(); updateTransport(); updateHud();
      if (S.src.kind === 'video' && mainClip && mainClip.play) mainClip.play(S.anim.play);
      if (activeTab !== sn.tab) showTab(sn.tab, true);
    },
    end: () => { histHold = false; flipRun = flipQuiet = false; clearTimeout(histT); dirty = true; },   /* Stufe 12 F7: der frueher noetige Behelf (Verlaufseintrag nachziehen, weil impulseui.js Schluessel umordnete) entfaellt */
    fps: f => (f === 'gif' ? EXP.gifFps : EXP.vfps),
    size: f => { const r = refSize(); if (f === 'gif') { const k = Math.min(1, EXP.gifW / r[0]); return [Math.round(r[0] * k), Math.round(r[1] * k)]; } const p = window.DotVideoExport ? DotVideoExport.plan(1, EXP.vfps, r, EXP.scale, 2560) : { W: r[0], H: r[1] }; return [p.W, p.H]; },
    exactOk: () => !!(window.DotVideoExport && EXP.exactOk),
    render: (f, o) => (f === 'gif' ? exportGIFWith(o) : exportVideoExact(o.frames / o.fps, Object.assign({}, o, { format: f === 'png' ? 'png' : 'webm' }))),
    cancel: () => { const b = $('#busyCancel'); if (b && !b.hidden) b.click(); }
  });
  if (window.DotRecover) DotRecover.init({   /* Stufe 12 G, M50: Absturzsicherung (recover.js); packParts liefert Zustand und Medien, restore baut daraus eine Projektdatei und laedt sie wie 'Projekt oeffnen' */
    pack: o => packParts(o), toast: (m, err) => toast(m, err),
    blocked: () => !!(WP.on || asNewer || growShowRun || flipRun || busyExport || recorder || (window.DotMakeSrc && DotMakeSrc.running())),
    restore: async p => {
      const hb = new TextEncoder().encode(JSON.stringify({ v: p.v, app: 'DotLab', mode: p.mode, saved: p.saved, state: p.st, media: p.media })), lenb = new Uint8Array(4); new DataView(lenb.buffer).setUint32(0, hb.length, true);
      await loadProject(new File([PMAGIC, lenb, hb].concat(p.blobs), (p.name || tr('wiederhergestellt')) + '.dotlab'));
    }
  });
  if (window.DotPalette) { const pa = DotPalette.apiFromGlobals(window); [window.DotReset, window.DotTone, window.DotUndoStrip, window.DotUIScale].forEach(m => { if (m && m.actions) pa.actions.push(...m.actions(window.DotLab)); });   /* Stufe 12 G: Eintraege der neuen Module */ pa.toast = (m, err) => toast(m, err); DotPalette.init(pa); }
})();
