/* DotCutEdit - Stufe 8 A2: Ausschneiden auf der Bühne (angedockter Editor über der Vorschau).
   Wird von cutout.js (DotCutout.open) aufgerufen. Rechnet auf einer Arbeitsgröße (MAXWORK), gibt die Form in Ausgabegröße zurück.
   Verfahren stammen aus cutops.js (DotCutOps). Teure Schritte (Graph-Schnitt, Rand verfeinern) laufen in einem Web Worker.
   Nichts wird eingebrannt: das Ergebnis ist eine Maske (Form); Einbrenn-Aktionen kommen über opts.actions ("Weitere …"). */
(function (root) {
  'use strict';
  /* i18n-done: TOOLS, HELP und SW bleiben Deutsch (Quelle), die Anzeige uebersetzt mit tr() */
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B3: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);
  /* Kontextschluessel: Deutsch gibt s zurueck, Englisch sucht 's{c}' (fuer deutsche Woerter mit zwei englischen Entsprechungen) */
  function trc(s) { var k = s + CTX; return tr(k, { c: '' }); }
  var CTX = '{c}';
  function tn(t) { return t.id === 'rect' ? trc(t.name) : tr(t.name); }
  function keyName(k) { var v = tr(k); return v !== k ? v : k.replace(/Strg|Umschalt|Leertaste|Eingabetaste|Rücktaste|Ziehen|Mausrad/g, function (m) { return tr(m); }); }

  var MAXWORK = 2048, MAXOUT = 4096, UNDO_BYTES = 64e6, UNDO_MAX = 30;
  var OPS = function () { return root.DotCutOps; };

  var TOOLS = [
    { id: 'brush', name: 'Pinsel', key: 'B', ic: '<path d="M4 20c0-3 2-4 4-4l9-9 3 3-9 9c-2 2-5 2-7 1z"/><path d="m14 10 3 3"/>', tip: 'Auswahl hinzumalen (optional: Kanten folgen)' },
    { id: 'eraser', name: 'Radierer', key: 'E', ic: '<path d="m3 16 9-9 7 7-5 5H7z"/><path d="M10 20h11"/>', tip: 'Auswahl wegradieren' },
    { id: 'wand', name: 'Zauberstab', key: 'W', ic: '<path d="M4 20 15 9"/><path d="M17 3v4M15 5h4M20 11v3M18.5 12.5h3"/>', tip: 'Wählt ähnliche Farben per Klick (zusammenhängend oder im ganzen Bild)' },
    { id: 'lasso', name: 'Lasso', key: 'L', ic: '<path d="M12 4C6.5 4 3 6.5 3 9.5S7 15 12 15s9-2 9-5.5S17.5 4 12 4z"/><path d="M9.5 15c0 3-2 4.5-4.5 5"/>', tip: 'Frei, Vieleck oder magnetisch (folgt Kanten). Erneut L wechselt die Art.' },
    { id: 'rect', name: 'Rahmen', key: 'M', ic: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/><circle cx="12" cy="12" r="2.5"/>', tip: 'Rahmen um ein Motiv ziehen: das Motiv darin wird gefunden' },
    { id: 'shape', name: 'Form', key: 'U', ic: '<rect x="3" y="4" width="11" height="11"/><circle cx="15.5" cy="15.5" r="5.5"/>', tip: 'Rechteck oder Ellipse ziehen (Umschalt = gleichseitig). Erneut U wechselt die Art.' },
    { id: 'luma', name: 'Helligkeit', key: 'H', ic: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>', tip: 'Bereiche nach Helligkeit: Lichter, Mitten, Schatten' },
    { id: 'refine', name: 'Rand fein', key: 'R', ic: '<path d="M5 19c0-3 2-4 4-4l7-7 3 3-7 7c-2 2-5 2-7 1z"/><path d="M17 4l2-1.5M19 7.5l2.5.2M14.5 3l.3-2"/>', tip: 'Über Haare und Fell malen: der Rand wird fein nachgezogen' },
    { id: 'edge', name: 'Kante', key: 'N', ic: '<circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="9" stroke-dasharray="2.5 2.5"/>', tip: 'Erweitern, Verkleinern, Glätten, Weiche Kante, Verfeinern, Umkehren und mehr' }
  ];
  var SELTOOLS = { wand: 1, lasso: 1, rect: 1, shape: 1, luma: 1 };
  var SW = [['--accent', 'Rot'], ['--cyan', 'Cyan'], ['--mag', 'Magenta'], ['--yel', 'Gelb']];
  var HELP = [
    ['B', 'Pinsel'], ['E', 'Radierer'], ['X', 'Pinsel / Radierer wechseln'], ['W', 'Zauberstab'], ['L', 'Lasso (erneut: frei, Vieleck, magnetisch)'],
    ['M', 'Rahmen: Motiv im Rahmen finden'], ['U', 'Form (erneut: Rechteck, Ellipse)'], ['H', 'Helligkeit'], ['R', 'Rand fein (Pinsel)'], ['N', 'Kante'],
    ['[ ]', 'Pinselgröße'], ['I', 'Auswahl umkehren'], ['Strg+A', 'Alles'], ['Strg+D', 'Nichts'], ['V', 'Ansicht wechseln'], ['F', 'Einpassen'],
    ['Strg+Z', 'Rückgängig'], ['Strg+Umschalt+Z / Strg+Y', 'Wiederholen'], ['Leertaste + Ziehen', 'Verschieben (auch mittlere Maustaste, zwei Finger)'],
    ['Mausrad / Pinch', 'Zoomen'], ['Umschalt / Alt', 'Auswahl hinzu / weg'], ['Eingabetaste', 'Übernehmen (beim Lasso: Pfad schließen)'], ['Rücktaste', 'Letzten Anker zurück'], ['Esc', 'Abbrechen'], ['?', 'Diese Hilfe']
  ];

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function svg(ic, sz) { return '<svg viewBox="0 0 24 24" width="' + (sz || 20) + '" height="' + (sz || 20) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true">' + ic + '</svg>'; }
  function hex2rgb(h) {
    h = String(h || '').trim(); var m = /^#?([0-9a-f]{6})$/i.exec(h) || /^#?([0-9a-f]{3})$/i.exec(h);
    if (!m) return [255, 59, 31];
    var s = m[1]; if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    var n = parseInt(s, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255];
  }

  /* ---------- Worker für teure Schritte ---------- */
  var worker = null, workerBad = false, wjob = null;
  function workerURL() {
    var sc = document.querySelector('script[src*="cutops.js"]');
    return sc ? sc.src : null;
  }
  function getWorker() {
    if (workerBad) return null;
    if (worker) return worker;
    try {
      var url = workerURL(); if (!url) { workerBad = true; return null; }
      var src = 'self.onmessage=function(e){var d=e.data;try{importScripts(d.url);var r=self.DotCutOps[d.fn].apply(null,d.args);var t=[];' +
        'if(r&&r.buffer)t.push(r.buffer);else if(r&&r.alpha)t.push(r.alpha.buffer,r.rgb.buffer);self.postMessage({id:d.id,res:r},t);}catch(err){self.postMessage({id:d.id,err:String(err&&err.message||err)});}};';
      var b = new Blob([src], { type: 'text/javascript' });
      worker = new Worker(URL.createObjectURL(b));
      worker.onerror = function () { workerBad = true; if (wjob) { var j = wjob; wjob = null; j.fail(tr('Worker-Fehler')); } };
      worker.onmessage = function (e) {
        var d = e.data; if (!wjob || wjob.id !== d.id) return;
        var j = wjob; wjob = null;
        if (d.err) j.fail(d.err); else j.ok(d.res);
      };
    } catch (err) { workerBad = true; worker = null; }
    return worker;
  }
  var jobN = 0;
  /* fn: Name in DotCutOps; args: Liste (Typed Arrays werden kopiert). Gibt {promise, cancel} zurück. */
  function heavy(fn, args) {
    var job = { id: ++jobN }, w = getWorker();
    var p = new Promise(function (ok, fail) {
      job.ok = ok; job.fail = fail;
      if (w) {
        wjob = job;
        try { w.postMessage({ id: job.id, fn: fn, args: args, url: workerURL() }); } catch (e) { wjob = null; workerBad = true; w = null; }
      }
      if (!w) {
        /* kein Worker: kurz warten, damit der Hinweis erscheint, dann am Stück rechnen */
        requestAnimationFrame(function () { requestAnimationFrame(function () {
          try { ok(OPS()[fn].apply(null, args)); } catch (e) { fail(e.message || String(e)); }
        }); });
      }
    });
    job.promise = p;
    job.cancel = function () {
      if (wjob === job) { wjob = null; try { worker.terminate(); } catch (e) { /* */ } worker = null; job.fail('abgebrochen'); }
    };
    return job;
  }

  function fnv(m) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < m.length; i++) { h ^= m[i]; h = Math.imul(h, 16777619) >>> 0; }
    return ('00000000' + h.toString(16)).slice(-8);
  }

  /* ================= Editor ================= */
  function build(opts, resolve, setActive) {
    var Ops = OPS();
    if (!Ops) throw new Error('DotCutEdit: cutops.js fehlt');
    var src = opts.src;
    var sw0 = opts.w || src.naturalWidth || src.videoWidth || src.width;
    var sh0 = opts.h || src.naturalHeight || src.videoHeight || src.height;
    if (!src || !sw0 || !sh0) throw new Error('DotCutout: Quelle/Maße fehlen');
    var actions = opts.actions || [];
    var reduce = false;
    try { reduce = root.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* */ }

    /* --- Arbeitsbild --- */
    var ws = Math.min(1, MAXWORK / Math.max(sw0, sh0));
    var ww = Math.max(1, Math.round(sw0 * ws)), wh = Math.max(1, Math.round(sh0 * ws)), N = ww * wh;
    var wc = document.createElement('canvas'); wc.width = ww; wc.height = wh;
    var wctx = wc.getContext('2d', { willReadFrequently: true });
    wctx.drawImage(src, 0, 0, ww, wh);
    var px = wctx.getImageData(0, 0, ww, wh).data;
    var mask = new Uint8Array(N);
    if (opts.mask && opts.mask.data) {
      var om = opts.mask;
      mask = om.w === ww && om.h === wh ? Uint8Array.from(om.data) : Ops && root.DotCutout._ops.resizeMask(om.data, om.w, om.h, ww, wh);
    }
    var hadMask = false; for (var q0 = 0; q0 < N; q0++) if (mask[q0]) { hadMask = true; break; }
    var hash0 = fnv(mask);

    /* --- Zustand --- */
    var P = { size: 48, hard: 70, follow: false, sens: 50, tol: 32, contig: true, soft: 30, lo: 66, hi: 100, lsoft: 8, er: 5 };
    var tool = 'wand', selMode = 'new', lassoKind = 'free', shapeKind = 'rect', viewMode = 0, bgMode = 'orig', swIdx = 0;
    var undoS = [], redoS = [], maxU = clamp(Math.floor(UNDO_BYTES / N), 6, UNDO_MAX);
    var view = { s: 1, ox: 0, oy: 0 }, fitted = true, dpr = 1, cw = 0, ch = 0;
    var spaceDown = false, closed = false, busyJob = null, busyKind = '';
    var ptrs = new Map(), drag = null, gest = null, hover = null, lastTap = 0;
    var edges = null, cost = null, labCache = null;
    var lassoPts = [], poly = [], mag = { anchors: [], segs: [], live: [] };
    var dirtyDraw = true, edgeDirty = true, edgeT = 0, msgTimer = 0, cancelArm = 0, raf = 0, prevFocus = document.activeElement;
    var cs = getComputedStyle(document.documentElement);
    function tok(n, d) { return (cs.getPropertyValue(n) || d).trim() || d; }
    var colInk = tok('--fix-ink', '#141210'), colPaper = tok('--fix-paper', '#efeae0');
    var docked = !!opts.dock;

    /* --- DOM --- */
    var rootEl = document.createElement('div');
    rootEl.className = 'co-root stage-ui' + (docked ? ' co-dock' : '') + (reduce ? ' co-calm' : '');
    rootEl.setAttribute('role', 'dialog'); rootEl.setAttribute('aria-label', tr('Ausschneiden')); rootEl.tabIndex = -1;
    var toolsHTML = TOOLS.map(function (t) {
      return '<button class="co-tool" type="button" data-tool="' + t.id + '" aria-pressed="false" title="' + esc(tn(t) + ' [' + t.key + '] – ' + tr(t.tip)) + '" aria-label="' + esc(tr('{name}, Taste {key}', { name: tn(t), key: t.key })) + '">' +
        svg(t.ic) + '<span class="co-tl">' + esc(tn(t)) + '</span><kbd>' + t.key + '</kbd></button>';
    }).join('');
    var swHTML = SW.map(function (s, k) {
      return '<button class="co-swb" type="button" data-sw="' + k + '" aria-pressed="' + (k === 0) + '" title="' + esc(tr('Schimmer: {farbe}', { farbe: tr(s[1]) })) + '" aria-label="' + esc(tr('Schimmerfarbe {farbe}', { farbe: tr(s[1]) })) + '" style="--c:var(' + s[0] + ')"></button>';
    }).join('');
    var moreHTML = actions.map(function (a) { return '<button class="co-mi" type="button" role="menuitem" data-act="' + esc(a[0]) + '">' + esc(a[1]) + '</button>'; }).join('');
    var hasStyled = !!(opts.styled && opts.styled.snap);
    rootEl.innerHTML =
      '<div class="co-top"><div class="co-r1"><div class="co-ttl"><b>' + esc(tr('Ausschneiden')) + '</b><span class="co-name">' + esc(opts.name || '') + '</span></div><span class="co-sp"></span>' +
      '<button class="btn small icon" type="button" data-cmd="undo" title="' + esc(tr('Rückgängig [Strg+Z]')) + '" aria-label="' + esc(tr('Rückgängig')) + '">' + DotIcons.svg('undo') + '</button>' +
      '<button class="btn small icon" type="button" data-cmd="redo" title="' + esc(tr('Wiederholen [Strg+Umschalt+Z]')) + '" aria-label="' + esc(tr('Wiederholen')) + '">' + DotIcons.svg('redo') + '</button>' +
      (actions.length ? '<div class="co-morew"><button class="btn small" type="button" data-more aria-haspopup="menu" aria-expanded="false" title="' + esc(tr('Weitere Wege: Motiv als Ebene, Hintergrund entfernen …')) + '"><span>' + esc(tr('Weitere …')) + '</span></button><div class="co-menu" role="menu" hidden>' + moreHTML + '</div></div>' : '') +
      '<button class="btn small ghost" type="button" data-cancel title="' + esc(tr('Abbrechen [Esc]')) + '"><span>' + esc(tr('Abbrechen')) + '</span></button>' +
      '<button class="btn small primary" type="button" data-ok title="' + esc(tr('Form speichern [Eingabetaste]. Das Bild bleibt unberührt.')) + '"><span>' + esc(opts.okLabel || tr('Übernehmen')) + '</span></button></div>' +
      '<div class="co-r2"><div class="co-seg" role="group" aria-label="' + esc(tr('Hintergrund')) + '"><button type="button" data-bg="orig" aria-pressed="true" title="' + esc(tr('Das Bild, wie es ist')) + '">' + esc(tr('Original')) + '</button>' +
      '<button type="button" data-bg="style" aria-pressed="false"' + (hasStyled ? ' title="' + esc(tr('Die Vorschau mit Stil, deckungsgleich')) + '"' : ' disabled title="' + esc(opts.styledWhy || tr('Nicht verfügbar: diese Ebene liegt nicht deckungsgleich mit der Quelle.')) + '"') + '>' + esc(tr('Mit Stil')) + '</button></div>' +
      '<div class="co-seg" role="group" aria-label="' + esc(tr('Ansicht [V]')) + '"><button type="button" data-view="0" aria-pressed="true" title="' + esc(tr('Auswahl als farbiger Schimmer mit Randlinie')) + '">' + esc(tr('Schimmer')) + '</button>' +
      '<button type="button" data-view="1" aria-pressed="false" title="' + esc(tr('Nur die Auswahl, der Rest abgedunkelt')) + '">' + esc(tr('Nur Auswahl')) + '</button>' +
      '<button type="button" data-view="2" aria-pressed="false" title="' + esc(tr('Die Maske in Schwarz und Weiß')) + '">' + esc(tr('Maske')) + '</button></div>' +
      '<div class="co-sw" role="group" aria-label="' + esc(tr('Schimmerfarbe')) + '">' + swHTML + '</div>' +
      '<button class="btn small" type="button" data-cmd="fit" title="' + esc(tr('Einpassen [F]')) + '"><span>' + esc(tr('Einpassen')) + '</span></button>' +
      '<button class="btn small icon" type="button" data-cmd="help" title="' + esc(tr('Tastenkürzel [?]')) + '" aria-label="' + esc(tr('Tastenkürzel')) + '">?</button></div></div>' +
      '<div class="co-main"><nav class="co-bar" aria-label="' + esc(tr('Werkzeuge')) + '">' + toolsHTML + '</nav>' +
      '<div class="co-area"><div class="co-opts" aria-label="' + esc(tr('Werkzeug-Optionen')) + '"></div>' +
      '<div class="co-stage"><canvas class="co-cv" tabindex="0" aria-label="' + esc(tr('Bildfläche')) + '"></canvas><div class="co-busy" hidden><span class="co-bt"></span><button class="btn small" type="button" data-stop><span>' + esc(tr('Abbrechen')) + '</span></button></div>' +
      '<div class="co-help" hidden role="dialog" aria-label="' + esc(tr('Tastenkürzel')) + '"><div class="co-hh"><b>' + esc(tr('Tastenkürzel')) + '</b><button class="btn small icon" type="button" data-cmd="help" aria-label="' + esc(tr('Schließen')) + '">×</button></div><dl>' +
      HELP.map(function (r) { return '<dt><kbd>' + esc(keyName(r[0])) + '</kbd></dt><dd>' + esc(tr(r[1])) + '</dd>'; }).join('') + '</dl></div></div></div></div>' +
      '<footer class="co-status" role="status" aria-live="polite"></footer>';
    (docked ? opts.dock : document.body).appendChild(rootEl);
    function $(sel) { return rootEl.querySelector(sel); }
    function $$(sel) { return Array.prototype.slice.call(rootEl.querySelectorAll(sel)); }
    var stageEl = $('.co-stage'), cv = $('.co-cv'), ctx = cv.getContext('2d'), optsEl = $('.co-opts'), statusEl = $('.co-status');
    var busyEl = $('.co-busy'), helpEl = $('.co-help'), menuEl = $('.co-menu');

    /* --- abgeleitete Bilder --- */
    var bgCv = wc;                                         // Hintergrund in Arbeitsgröße
    var ovlCv = document.createElement('canvas'); ovlCv.width = ww; ovlCv.height = wh;
    var ovlCtx = ovlCv.getContext('2d'), ovlImg = ovlCtx.createImageData(ww, wh);
    var edgeCv = document.createElement('canvas'); edgeCv.width = ww; edgeCv.height = wh;
    var edgeCtx = edgeCv.getContext('2d'), edgeImg = edgeCtx.createImageData(ww, wh);
    var col = hex2rgb(tok(SW[0][0], '#ff3b1f'));
    function setCol(k) { swIdx = k; col = hex2rgb(tok(SW[k][0], '#ff3b1f')); fullOverlay(); $$('[data-sw]').forEach(function (b) { b.setAttribute('aria-pressed', String(+b.dataset.sw === k)); }); }

    function overlayRect(x0, y0, x1, y1) {
      x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); x1 = Math.min(ww, Math.ceil(x1)); y1 = Math.min(wh, Math.ceil(y1));
      if (x1 <= x0 || y1 <= y0) return;
      var d = ovlImg.data, r = col[0], g = col[1], b = col[2], vm = viewMode;
      for (var y = y0; y < y1; y++) {
        var row = y * ww;
        for (var x = x0; x < x1; x++) {
          var k = row + x, m = mask[k], o = k << 2;
          if (vm === 0) { d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = (m * 0.42) | 0; }
          else if (vm === 1) { d[o] = 0; d[o + 1] = 0; d[o + 2] = 0; d[o + 3] = ((255 - m) * 0.82) | 0; }
          else { d[o] = m; d[o + 1] = m; d[o + 2] = m; d[o + 3] = 255; }
        }
      }
      ovlCtx.putImageData(ovlImg, 0, 0, x0, y0, x1 - x0, y1 - y0);
      dirtyDraw = true; edgeDirty = true;
    }
    function fullOverlay() { overlayRect(0, 0, ww, wh); }
    function rebuildEdge() {
      edgeDirty = false;
      var d = edgeImg.data, r = col[0], g = col[1], b = col[2], x, y, k, on;
      d.fill(0);
      for (y = 0; y < wh; y++) for (x = 0; x < ww; x++) {
        k = y * ww + x; on = mask[k] >= 128;
        var edge = on ? ((x === 0 || mask[k - 1] < 128) || (x === ww - 1 || mask[k + 1] < 128) || (y === 0 || mask[k - ww] < 128) || (y === wh - 1 || mask[k + ww] < 128)) : false;
        if (on && edge) { var o = k << 2; d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255; }
      }
      edgeCtx.putImageData(edgeImg, 0, 0);
      dirtyDraw = true;
    }

    /* --- Hintergrund "Mit Stil": Vorschau über die Rahmen-Abbildung auf Bildkoordinaten gebracht --- */
    function setBg(m) {
      if (m === 'style' && !hasStyled) return;
      if (m === 'style') {
        try {
          var st = opts.styled.snap(), f = opts.styled.toFrame;
          var p00 = f(0, 0), p10 = f(1, 0), p01 = f(0, 1);
          // Bildpunkt (x,y in Arbeitsgröße) -> Vorschaupunkt: [a b c d e g]
          var a = (p10[0] - p00[0]) / ww, b = (p10[1] - p00[1]) / ww, c = (p01[0] - p00[0]) / wh, d = (p01[1] - p00[1]) / wh, e = p00[0], g = p00[1];
          var det = a * d - b * c;
          if (!st || Math.abs(det) < 1e-12) throw new Error('Abbildung nicht umkehrbar');
          var ia = d / det, ib = -b / det, ic = -c / det, id = a / det, ie = (c * g - d * e) / det, ig = (b * e - a * g) / det;
          var cvs = document.createElement('canvas'); cvs.width = ww; cvs.height = wh;
          var x = cvs.getContext('2d');
          x.drawImage(wc, 0, 0); x.fillStyle = colInk; x.globalAlpha = 0.55; x.fillRect(0, 0, ww, wh); x.globalAlpha = 1;   // Bereiche außerhalb des Rahmens: Bild abgedunkelt
          x.imageSmoothingQuality = 'high';
          x.setTransform(ia, ib, ic, id, ie, ig); x.drawImage(st, 0, 0);
          bgCv = cvs;
        } catch (err) { setMsg(tr('Ansicht „Mit Stil“ nicht möglich: {msg}', { msg: err.message }), 5000); m = 'orig'; bgCv = wc; }
      } else bgCv = wc;
      bgMode = m;
      $$('[data-bg]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.bg === m)); });
      dirtyDraw = true;
    }

    /* --- Maske, Rückgängig --- */
    function pushUndo() {
      undoS.push(mask.slice()); if (undoS.length > maxU) undoS.shift();
      redoS.length = 0; updateButtons();
    }
    function undo() {
      if (!undoS.length || busyJob) return;
      redoS.push(mask); mask = undoS.pop(); fullOverlay(); updateButtons(); setMsg(tr('Rückgängig'), 900);
    }
    function redo() {
      if (!redoS.length || busyJob) return;
      undoS.push(mask); mask = redoS.pop(); fullOverlay(); updateButtons(); setMsg(tr('Wiederholt'), 900);
    }
    function setMask(m, label) { pushUndo(); mask = m; fullOverlay(); updateButtons(); if (label) setMsg(label, 1600); }
    function applySel(sel, mode, label) {
      var m = mode === 'add' ? Ops.combine(mask, sel, 'add') : mode === 'sub' ? Ops.combine(mask, sel, 'sub') : sel;
      setMask(m, label);
    }
    function cover() { var c = 0; for (var i = 0; i < N; i++) if (mask[i] >= 128) c++; return c / N; }
    function hasSel() { for (var i = 0; i < N; i++) if (mask[i]) return true; return false; }
    function getEdges() { if (!edges) edges = Ops.edgeMap(px, ww, wh); return edges; }
    function getCost() { if (!cost) cost = Ops.liveCost(getEdges()); return cost; }
    function getLab() { if (!labCache) labCache = Ops.labOf(px, ww, wh); return labCache; }
    function modeOf(e) { return e && e.shiftKey ? 'add' : (e && e.altKey ? 'sub' : selMode); }

    /* --- Meldungen --- */
    var msg = '';
    function setMsg(t, ms) { msg = t; clearTimeout(msgTimer); updateStatus(); if (ms) msgTimer = setTimeout(function () { msg = ''; updateStatus(); }, ms); }
    function updateStatus() {
      if (closed) return;
      var t = TOOLS.filter(function (x) { return x.id === tool; })[0];
      statusEl.textContent = (msg ? msg + '   ·   ' : '') + (t ? tn(t) : '') + '   ·   ' + tr('{p} % ausgewählt   ·   Zoom {z} %', { p: (cover() * 100).toFixed(1).replace('.', globalThis.I18n.decimal), z: Math.round(view.s / (ww / sw0) * 100) });
    }
    function updateButtons() {
      var u = $('[data-cmd="undo"]'), r = $('[data-cmd="redo"]');
      u.disabled = !undoS.length || !!busyJob; r.disabled = !redoS.length || !!busyJob;
      if (!closed) updateStatus();
    }

    /* --- Ansicht --- */
    function sizeCanvas() {
      var r = stageEl.getBoundingClientRect(); dpr = Math.min(2, root.devicePixelRatio || 1);
      cw = Math.max(1, Math.round(r.width)); ch = Math.max(1, Math.round(r.height));
      cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); dirtyDraw = true;
    }
    function fit() {
      if (!cw || !ch) return;
      var s = Math.min(cw / ww, ch / wh) * 0.95;
      view.s = s; view.ox = (cw - ww * s) / 2; view.oy = (ch - wh * s) / 2; fitted = true; dirtyDraw = true; updateStatus();
    }
    function zoomAt(mx, my, ns) {
      ns = clamp(ns, 0.03, 40);
      view.ox = mx - (mx - view.ox) * ns / view.s; view.oy = my - (my - view.oy) * ns / view.s; view.s = ns; fitted = false; dirtyDraw = true; updateStatus();
    }
    function cssPt(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    function toWork(c) { return { x: (c.x - view.ox) / view.s, y: (c.y - view.oy) / view.s }; }
    function toScr(x, y) { return { x: view.ox + x * view.s, y: view.oy + y * view.s }; }

    /* --- Zeichnen --- */
    function pathLine(pts, closePath) {
      ctx.beginPath();
      for (var i = 0; i < pts.length; i++) { var s = toScr(pts[i].x, pts[i].y); if (i) ctx.lineTo(s.x, s.y); else ctx.moveTo(s.x, s.y); }
      if (closePath) ctx.closePath();
    }
    function strokeTwice(w1) { ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = colInk; ctx.globalAlpha = 0.7; ctx.lineWidth = w1 + 2.5; ctx.stroke(); ctx.globalAlpha = 1; ctx.strokeStyle = colPaper; ctx.lineWidth = w1; ctx.stroke(); }
    function draw() {
      dirtyDraw = false;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, cw, ch);
      var s = view.s;
      ctx.imageSmoothingEnabled = s < 1.6;
      ctx.drawImage(bgCv, view.ox, view.oy, ww * s, wh * s);
      ctx.drawImage(ovlCv, view.ox, view.oy, ww * s, wh * s);
      if (viewMode !== 2) { if (edgeDirty && !edgeT) edgeT = setTimeout(function () { edgeT = 0; if (!closed && edgeDirty) rebuildEdge(); }, drag && drag.paint ? 160 : 10); ctx.drawImage(edgeCv, view.ox, view.oy, ww * s, wh * s); }
      ctx.strokeStyle = colInk; ctx.lineWidth = 1; ctx.strokeRect(view.ox - 0.5, view.oy - 0.5, ww * s + 1, wh * s + 1);
      /* Werkzeug-Überlagerungen */
      if (drag && drag.type === 'free' && lassoPts.length > 1) { pathLine(lassoPts, true); strokeTwice(1.5); }
      if (tool === 'lasso' && lassoKind === 'poly' && poly.length) {
        var pp = poly.slice(); if (hover) pp.push(hover); pathLine(pp, false); strokeTwice(1.5); anchors(poly);
      }
      if (tool === 'lasso' && lassoKind === 'mag' && mag.anchors.length) {
        var all = []; mag.segs.forEach(function (sg) { all = all.concat(sg); }); all = all.concat(mag.live);
        if (all.length > 1) { pathLine(all, false); strokeTwice(1.5); }
        anchors(mag.anchors);
      }
      if (drag && (drag.type === 'rect' || drag.type === 'shape')) {
        var r = dragRect(drag, drag.last || drag.a, drag.shift), a1 = toScr(r.x, r.y), a2 = toScr(r.x + r.w, r.y + r.h);
        ctx.beginPath();
        if (drag.type === 'shape' && shapeKind === 'ellipse') ctx.ellipse((a1.x + a2.x) / 2, (a1.y + a2.y) / 2, Math.abs(a2.x - a1.x) / 2, Math.abs(a2.y - a1.y) / 2, 0, 0, 7);
        else ctx.rect(a1.x, a1.y, a2.x - a1.x, a2.y - a1.y);
        ctx.setLineDash([7, 5]); strokeTwice(1.5); ctx.setLineDash([]);
      }
      if (drag && drag.type === 'refine' && drag.trail.length) {
        ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgb(' + col.join(',') + ')'; ctx.globalAlpha = 0.45; ctx.lineWidth = Math.max(2, P.size * s);
        pathLine(drag.trail, false); ctx.stroke(); ctx.globalAlpha = 1;
      }
      /* Pinsel-Kreis */
      if (hover && (tool === 'brush' || tool === 'eraser' || tool === 'refine') && !spaceDown && !(gest)) {
        var c = toScr(hover.x, hover.y), rr = P.size / 2 * s;
        ctx.beginPath(); ctx.arc(c.x, c.y, Math.max(2, rr), 0, 7); ctx.strokeStyle = colInk; ctx.globalAlpha = 0.7; ctx.lineWidth = 3; ctx.stroke(); ctx.globalAlpha = 1; ctx.strokeStyle = colPaper; ctx.lineWidth = 1.5; ctx.stroke();
        if (tool !== 'refine' && !P.follow && P.hard < 95) { ctx.beginPath(); ctx.arc(c.x, c.y, Math.max(1, rr * P.hard / 100), 0, 7); ctx.setLineDash([3, 3]); ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]); }
        if (tool === 'eraser' || (drag && drag.erase)) { ctx.beginPath(); ctx.moveTo(c.x - 4, c.y); ctx.lineTo(c.x + 4, c.y); ctx.strokeStyle = colPaper; ctx.stroke(); }
      }
    }
    function anchors(list) {
      for (var i = 0; i < list.length; i++) {
        var s = toScr(list[i].x, list[i].y), sz = i ? 4 : 6;
        ctx.fillStyle = i ? colPaper : 'rgb(' + col.join(',') + ')'; ctx.strokeStyle = colInk; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.rect(s.x - sz, s.y - sz, sz * 2, sz * 2); ctx.fill(); ctx.stroke();
      }
    }
    function loop() { if (closed) return; if (dirtyDraw) draw(); raf = requestAnimationFrame(loop); }

    /* --- Werkzeug wählen, Optionen --- */
    function setTool(t) {
      if (tool === 'lasso' && t !== 'lasso') resetLasso();
      tool = t;
      $$('.co-tool').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.tool === t)); });
      cv.style.cursor = (t === 'brush' || t === 'eraser' || t === 'refine') ? 'none' : 'crosshair';
      renderOpts(); dirtyDraw = true; updateStatus();
    }
    function sl(id, label, min, max, unit) {
      return '<label class="co-sl"><span class="co-sn">' + esc(tr(label)) + '</span><output>' + P[id] + unit + '</output><input type="range" data-p="' + id + '" data-u="' + esc(unit) + '" min="' + min + '" max="' + max + '" step="1" value="' + P[id] + '" style="--pf:' + ((P[id] - min) / (max - min)) + '" aria-label="' + esc(tr(label)) + '"></label>';
    }
    function chip(attr, val, label, on, tip) { return '<button type="button" class="co-chip" ' + attr + '="' + val + '" aria-pressed="' + on + '"' + (tip ? ' title="' + esc(tr(tip)) + '"' : '') + '>' + esc(tr(label)) + '</button>'; }
    function modeChips() {
      return '<span class="co-grpx" role="group" aria-label="' + esc(tr('Wirkung auf die Auswahl')) + '">' + chip('data-sel', 'new', 'Neu', selMode === 'new', 'Ersetzt die Auswahl') + chip('data-sel', 'add', '+ Hinzu', selMode === 'add', 'Fügt zur Auswahl hinzu (Umschalt)') + chip('data-sel', 'sub', '− Weg', selMode === 'sub', 'Zieht von der Auswahl ab (Alt)') + '</span>';
    }
    function renderOpts() {
      var h = '';
      if (tool === 'brush' || tool === 'eraser') {
        h = sl('size', 'Größe', 2, 400, ' px') + (P.follow ? '' : sl('hard', 'Härte', 0, 100, ' %')) +
          chip('data-follow', '', 'Kanten folgen', P.follow, 'Der Pinsel bleibt auf seiner Farbe und stoppt an Kanten') + (P.follow ? sl('sens', 'Empfindlichkeit', 0, 100, ' %') : '') +
          '<span class="co-tx">' + esc(tr(tool === 'brush' ? 'Auswahl hinzumalen · Alt = radieren · X wechselt' : 'Auswahl wegradieren · X wechselt')) + '</span>';
      } else if (tool === 'refine') {
        h = sl('size', 'Größe', 2, 400, ' px') + '<span class="co-tx">' + esc(tr('Über Haare und Fell malen: der Rand wird fein nachgezogen.')) + '</span>';
      } else if (tool === 'wand') {
        h = modeChips() + sl('tol', 'Toleranz', 0, 100, '') + sl('soft', 'Weich', 0, 100, ' %') +
          chip('data-contig', '', 'Zusammenhängend', P.contig, 'Aus: gleiche Farben im ganzen Bild (Farbbereich)');
      } else if (tool === 'lasso') {
        h = '<span class="co-grpx" role="group" aria-label="' + esc(tr('Art des Lassos')) + '">' + chip('data-lk', 'free', trc('Frei'), lassoKind === 'free') + chip('data-lk', 'poly', 'Vieleck', lassoKind === 'poly') + chip('data-lk', 'mag', 'Magnetisch', lassoKind === 'mag', 'Folgt Kanten, Anker setzen durch Klicken') + '</span>' + modeChips();
        if (lassoKind !== 'free') h += '<button type="button" class="btn small" data-cmd="lclose" title="' + esc(tr('Pfad schließen [Eingabetaste]')) + '"><span>' + esc(tr('Schließen')) + '</span></button><button type="button" class="btn small" data-cmd="lback" title="' + esc(tr('Letzten Anker zurücknehmen [Rücktaste]')) + '"><span>' + esc(tr('Anker zurück')) + '</span></button>';
        h += '<span class="co-tx">' + esc(lassoKind === 'free' ? tr('Um das Motiv ziehen.') : lassoKind === 'poly' ? tr('Ecken anklicken, Doppelklick oder Eingabetaste schließt.') : tr('Anker anklicken, der Pfad rastet an Kanten ein. Doppelklick oder Eingabetaste schließt.')) + '</span>';
      } else if (tool === 'rect') {
        h = modeChips() + '<span class="co-tx">' + esc(tr('Rahmen um das Motiv ziehen. Das Motiv darin wird gefunden.')) + '</span>';
      } else if (tool === 'shape') {
        h = '<span class="co-grpx" role="group" aria-label="' + esc(tr('Art der Form')) + '">' + chip('data-sk', 'rect', 'Rechteck', shapeKind === 'rect') + chip('data-sk', 'ellipse', 'Ellipse', shapeKind === 'ellipse') + '</span>' + modeChips() + '<span class="co-tx">' + esc(tr('Ziehen · Umschalt = gleichseitig')) + '</span>';
      } else if (tool === 'luma') {
        h = '<span class="co-grpx" role="group" aria-label="' + esc(tr('Bereich')) + '">' + chip('data-lp', 'highlights', 'Lichter', false) + chip('data-lp', 'mids', 'Mitten', false) + chip('data-lp', 'shadows', trc('Schatten'), false) + '</span>' +
          sl('lo', 'Von', 0, 100, ' %') + sl('hi', 'Bis', 0, 100, ' %') + sl('lsoft', 'Weich', 0, 30, ' %') + modeChips() +
          '<button type="button" class="btn small primary" data-cmd="luma"><span>' + esc(tr('Anwenden')) + '</span></button>';
      } else if (tool === 'edge') {
        h = sl('er', 'Stärke', 1, 60, ' px') +
          '<span class="co-grpx co-wrapx" role="group" aria-label="' + esc(tr('Kante')) + '">' +
          cmdB('grow', 'Erweitern', 'Auswahl rund um die Stärke größer') + cmdB('shrink', 'Verkleinern', 'Auswahl rund um die Stärke kleiner') + cmdB('smooth', 'Glätten', 'Ecken und Zacken glätten') + cmdB('feather', 'Weiche Kante', 'Rand weich auslaufen lassen') +
          cmdB('graph', 'Verfeinern', 'Sucht die Kante des Motivs im Bereich um die Auswahl (kann einen Moment dauern)') + cmdB('matte', 'Rand fein', 'Haare und Fell am Rand fein nachziehen (kann einen Moment dauern)') +
          cmdB('inv', trc('Umkehren'), 'Auswahl umkehren [I]') + cmdB('all', 'Alles', 'Alles auswählen [Strg+A]') + cmdB('none', 'Nichts', 'Nichts auswählen [Strg+D]') + cmdB('holes', 'Löcher füllen', 'Löcher in der Auswahl schließen') + cmdB('islands', 'Inseln weg', 'Kleine abgetrennte Stücke entfernen') + '</span>';
      }
      optsEl.innerHTML = h;
    }
    function cmdB(c, label, tip) { return '<button type="button" class="btn small" data-cmd="' + c + '" title="' + esc(tr(tip)) + '"><span>' + esc(tr(label)) + '</span></button>'; }

    /* --- Busy / teure Schritte --- */
    function showBusy(text, job) {
      busyJob = job || { cancel: function () { } }; busyKind = text; busyEl.hidden = false; $('.co-bt').textContent = text; stageEl.classList.add('is-busy'); updateButtons();
    }
    function hideBusy() { busyJob = null; busyEl.hidden = true; stageEl.classList.remove('is-busy'); updateButtons(); }
    function runHeavy(fn, args, text, done) {
      if (busyJob) return;
      var job = heavy(fn, args); showBusy(text, job);
      var t0 = performance.now();
      job.promise.then(function (res) {
        hideBusy(); if (closed) return;
        done(res, Math.round(performance.now() - t0));
      }, function (err) { hideBusy(); if (!closed && err !== 'abgebrochen') setMsg(tr('Fehlgeschlagen: {msg}', { msg: err }), 5000); else if (!closed) setMsg(tr('Abgebrochen'), 1500); });
    }

    function cmd(c, e) {
      var Q = Ops;
      if (busyJob && c !== 'help') return;
      if (c === 'undo') undo(); else if (c === 'redo') redo(); else if (c === 'fit') fit(); else if (c === 'help') { helpEl.hidden = !helpEl.hidden; }
      else if (c === 'all') { setMask(new Uint8Array(N).fill(255), tr('Alles ausgewählt')); }
      else if (c === 'none') { setMask(new Uint8Array(N), tr('Nichts ausgewählt')); }
      else if (c === 'inv') { setMask(Q.invert(mask), tr('Umgekehrt')); }
      else if (c === 'grow') setMask(Q.grow(mask, ww, wh, P.er), tr('Erweitert um {n} px', { n: P.er }));
      else if (c === 'shrink') setMask(Q.grow(mask, ww, wh, -P.er), tr('Verkleinert um {n} px', { n: P.er }));
      else if (c === 'smooth') setMask(Q.smooth(mask, ww, wh, P.er), tr('Geglättet'));
      else if (c === 'feather') setMask(Q.feather(mask, ww, wh, P.er), tr('Weiche Kante {n} px', { n: P.er }));
      else if (c === 'holes') setMask(Q.fillHoles(mask, ww, wh, {}), tr('Löcher gefüllt'));
      else if (c === 'islands') { var a = Math.max(100, Math.round(cover() * N * 0.02)); setMask(Q.removeSmall(mask, ww, wh, a, 128), tr('Kleine Inseln entfernt')); }
      else if (c === 'graph') {
        if (!hasSel()) return setMsg(tr('Erst etwas auswählen'), 2500);
        runHeavy('refineGraph', [px, ww, wh, mask.slice(), { band: Math.max(8, P.er * 2), maxPixels: 200000, maxNodes: 80000 }], tr('Kante wird gesucht …'), function (r, ms) { setMask(r, tr('Verfeinert ({ms} ms)', { ms: ms })); });
      } else if (c === 'matte') {
        if (!hasSel()) return setMsg(tr('Erst etwas auswählen'), 2500);
        runHeavy('refineEdge', [px, ww, wh, mask.slice(), Math.max(3, P.er)], tr('Rand wird nachgezogen …'), function (r, ms) { setMask(r.alpha, tr('Rand verfeinert ({ms} ms)', { ms: ms })); });
      } else if (c === 'luma') {
        var lo = Math.min(P.lo, P.hi) / 100, hi = Math.max(P.lo, P.hi) / 100;
        applySel(Q.byLuma(px, ww, wh, lo, hi, P.lsoft / 100), modeOf(e), tr('Helligkeitsbereich'));
      } else if (c === 'lclose') closeLasso(); else if (c === 'lback') lassoBack();
    }

    /* --- Lasso --- */
    function resetLasso() { lassoPts = []; poly = []; mag = { anchors: [], segs: [], live: [] }; dirtyDraw = true; }
    function closeLasso() {
      var pts = null, mode = selMode;
      if (lassoKind === 'poly' && poly.length >= 3) pts = poly.slice();
      else if (lassoKind === 'mag' && mag.anchors.length >= 3) {
        var last = mag.anchors[mag.anchors.length - 1], first = mag.anchors[0];
        var seg = Ops.livewire(getCost(), ww, wh, last, first); pts = [];
        mag.segs.forEach(function (sg) { pts = pts.concat(sg); }); pts = pts.concat(seg);
      } else { setMsg(tr('Mindestens drei Anker setzen'), 2500); return; }
      var sel = Ops.polyToMask(pts, ww, wh);
      resetLasso(); applySel(sel, mode, tr('Lasso angewendet'));
    }
    function lassoBack() {
      if (lassoKind === 'poly') { poly.pop(); }
      else if (lassoKind === 'mag') { mag.anchors.pop(); mag.segs.pop(); mag.live = []; }
      dirtyDraw = true;
    }
    function magAdd(w) {
      var snap = Ops.snapToEdge(getEdges(), ww, wh, w.x, w.y, 8) || w;
      if (mag.anchors.length) {
        var seg = Ops.livewire(getCost(), ww, wh, mag.anchors[mag.anchors.length - 1], snap);
        mag.segs.push(seg);
      } else mag.segs.push([{ x: snap.x, y: snap.y }]);
      mag.anchors.push({ x: snap.x, y: snap.y }); mag.live = []; dirtyDraw = true;
    }
    function magLive(w) {
      if (!mag.anchors.length) return;
      var snap = Ops.snapToEdge(getEdges(), ww, wh, w.x, w.y, 8) || w;
      mag.live = Ops.livewire(getCost(), ww, wh, mag.anchors[mag.anchors.length - 1], snap); dirtyDraw = true;
    }

    /* --- Zeigerereignisse --- */
    function dragRect(d, b, shift) {
      var a = d.a, x0 = a.x, y0 = a.y, x1 = b.x, y1 = b.y;
      if (shift) { var d = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); x1 = x0 + (x1 >= x0 ? d : -d); y1 = y0 + (y1 >= y0 ? d : -d); }
      return { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) };
    }
    function stampAt(x, y, erase) {
      var r = P.size / 2, rect;
      if (P.follow) {
        rect = Ops.edgeStamp(mask, px, getEdges(), ww, wh, x, y, r, { sens: P.sens / 100, erase: erase, ref: drag.ref });
      } else rect = root.DotCutout._ops.stamp(mask, ww, wh, x, y, r, P.hard / 100, erase);
      if (rect[2] > rect[0]) {
        overlayRect(rect[0], rect[1], rect[2], rect[3]);
        if (drag.bb) { drag.bb[0] = Math.min(drag.bb[0], rect[0]); drag.bb[1] = Math.min(drag.bb[1], rect[1]); drag.bb[2] = Math.max(drag.bb[2], rect[2]); drag.bb[3] = Math.max(drag.bb[3], rect[3]); }
      }
    }
    function paintTo(w) {
      var l = drag.last, dx = w.x - l.x, dy = w.y - l.y, len = Math.hypot(dx, dy), step = Math.max(1, P.size / 2 * 0.28), n = Math.max(1, Math.ceil(len / step));
      for (var i = 1; i <= n; i++) stampAt(l.x + dx * i / n, l.y + dy * i / n, drag.erase);
      drag.last = w;
    }
    function onDown(e) {
      if (closed) return;
      try { cv.setPointerCapture(e.pointerId); } catch (er) { /* */ }
      var c = cssPt(e); ptrs.set(e.pointerId, { x: c.x, y: c.y, type: e.pointerType });
      cv.focus({ preventScroll: true });
      if (!helpEl.hidden) helpEl.hidden = true;
      closeMenu();
      if (ptrs.size === 2) { cancelStroke(); startGesture(); return; }
      if (ptrs.size > 2 || gest) return;
      if (e.button === 1 || (e.button === 0 && spaceDown)) { drag = { type: 'pan', sx: c.x, sy: c.y, ox: view.ox, oy: view.oy }; cv.classList.add('is-pan'); e.preventDefault(); return; }
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (busyJob) return;
      var w = toWork(c), me = modeOf(e);
      if (tool === 'brush' || tool === 'eraser') {
        pushUndo();
        drag = { type: 'paint', paint: true, erase: tool === 'eraser' || e.altKey, last: w, bb: null, ref: P.follow ? Ops.pickLab(px, ww, wh, Math.floor(w.x), Math.floor(w.y)) : null };
        stampAt(w.x, w.y, drag.erase);
      } else if (tool === 'refine') {
        drag = { type: 'refine', trail: [w], bb: [w.x, w.y, w.x, w.y] };
      } else if (tool === 'wand') {
        if (w.x < 0 || w.y < 0 || w.x >= ww || w.y >= wh) return;
        var sel = Ops.byColor(px, ww, wh, { x: w.x, y: w.y }, P.tol, { contiguous: P.contig, soft: P.soft / 100, lab: getLab() });
        applySel(sel, me, tr('Zauberstab'));
      } else if (tool === 'lasso') {
        if (lassoKind === 'free') { lassoPts = [w]; drag = { type: 'free' }; }
        else drag = { type: 'lclick', sx: c.x, sy: c.y, w: w, moved: false };
      } else if (tool === 'rect' || tool === 'shape') {
        drag = { type: tool, a: w, last: w, shift: e.shiftKey, mode: me };
      }
    }
    function onMove(e) {
      if (closed) return;
      var c = cssPt(e), pr = ptrs.get(e.pointerId);
      if (pr) { pr.x = c.x; pr.y = c.y; }
      if (gest) { moveGesture(); return; }
      var w = toWork(c); hover = (e.pointerType === 'mouse' || drag) ? w : hover;
      if (!drag) {
        if (tool === 'lasso' && lassoKind === 'mag' && mag.anchors.length && e.pointerType === 'mouse') magLive(w);
        else if (tool === 'lasso' && lassoKind === 'poly') { /* Linie zur Maus wird beim Zeichnen angehängt */ }
        dirtyDraw = true; return;
      }
      if (drag.type === 'pan') { view.ox = drag.ox + c.x - drag.sx; view.oy = drag.oy + c.y - drag.sy; fitted = false; dirtyDraw = true; return; }
      if (drag.type === 'paint') { paintTo(w); }
      else if (drag.type === 'refine') {
        drag.trail.push(w); var r = P.size / 2; drag.bb[0] = Math.min(drag.bb[0], w.x - r); drag.bb[1] = Math.min(drag.bb[1], w.y - r); drag.bb[2] = Math.max(drag.bb[2], w.x + r); drag.bb[3] = Math.max(drag.bb[3], w.y + r);
      } else if (drag.type === 'free') { var l = lassoPts[lassoPts.length - 1]; if (Math.hypot(w.x - l.x, w.y - l.y) * view.s >= 2) lassoPts.push(w); }
      else if (drag.type === 'lclick') {
        if (Math.hypot(c.x - drag.sx, c.y - drag.sy) > 6) drag.moved = true;
        if (lassoKind === 'mag') magLive(w);
      } else if (drag.type === 'rect' || drag.type === 'shape') { drag.last = w; drag.shift = e.shiftKey; }
      dirtyDraw = true;
    }
    function cancelStroke() {
      if (drag && drag.type === 'paint') { mask = undoS.pop() || mask; fullOverlay(); updateButtons(); }
      if (drag && drag.type === 'free') lassoPts = [];
      drag = null; cv.classList.remove('is-pan'); dirtyDraw = true;
    }
    function onUp(e) {
      if (closed) return;
      var c = cssPt(e); ptrs.delete(e.pointerId);
      if (gest) { if (ptrs.size < 2) gest = null; if (!ptrs.size) drag = null; return; }
      if (!drag) return;
      var d = drag; drag = null; cv.classList.remove('is-pan');
      var w = toWork(c), me = e.type === 'pointercancel' ? null : modeOf(e);
      if (d.type === 'paint') { updateButtons(); edgeDirty = true; setMsg(tr(d.erase ? 'Radiert' : 'Gemalt'), 700); }
      else if (d.type === 'refine') {
        var bb = d.bb, rect = { x: clamp(bb[0], 0, ww), y: clamp(bb[1], 0, wh), w: 0, h: 0 };
        rect.w = clamp(bb[2], 0, ww) - rect.x; rect.h = clamp(bb[3], 0, wh) - rect.y;
        if (rect.w < 2 || rect.h < 2) return;
        var band = clamp(Math.round(P.size / 5), 3, 16);
        runHeavy('refineEdge', [px, ww, wh, mask.slice(), band, { rect: rect }], tr('Rand wird nachgezogen …'), function (r, ms) { setMask(r.alpha, tr('Rand verfeinert ({ms} ms)', { ms: ms })); });
      } else if (d.type === 'free') {
        var pts = lassoPts; lassoPts = [];
        if (pts.length >= 3) applySel(Ops.polyToMask(pts, ww, wh), me, tr('Lasso angewendet')); dirtyDraw = true;
      } else if (d.type === 'lclick') {
        var tgt = d.moved ? w : d.w, first = lassoKind === 'poly' ? poly[0] : mag.anchors[0], n = lassoKind === 'poly' ? poly.length : mag.anchors.length;
        if (first && n >= 3 && Math.hypot((tgt.x - first.x) * view.s, (tgt.y - first.y) * view.s) < 12) { closeLasso(); return; }
        if (lassoKind === 'poly') poly.push({ x: tgt.x, y: tgt.y }); else magAdd(tgt);
        dirtyDraw = true; lastTap = performance.now();
      } else if (d.type === 'rect') {
        var r2 = dragRect(d, w, e.shiftKey);
        if (r2.w * view.s < 8 || r2.h * view.s < 8) { setMsg(tr('Rahmen zu klein'), 1500); return; }
        var rr = { x: Math.max(0, Math.round(r2.x)), y: Math.max(0, Math.round(r2.y)), w: 0, h: 0 }; rr.w = Math.min(ww - rr.x, Math.round(r2.w)); rr.h = Math.min(wh - rr.y, Math.round(r2.h));
        runHeavy('refineGraph', [px, ww, wh, null, { rect: rr, maxPixels: 160000, maxNodes: 60000 }], tr('Motiv im Rahmen wird gesucht …'), function (r, ms) { applySel(r, d.mode, tr('Motiv gefunden ({ms} ms)', { ms: ms })); });
      } else if (d.type === 'shape') {
        var r3 = dragRect(d, w, e.shiftKey);
        if (r3.w * view.s < 4 || r3.h * view.s < 4) return;
        var sel2 = shapeKind === 'ellipse' ? Ops.ellipseMask(ww, wh, r3.x + r3.w / 2, r3.y + r3.h / 2, r3.w / 2, r3.h / 2) : Ops.rectMask(ww, wh, r3.x, r3.y, r3.w, r3.h);
        applySel(sel2, d.mode, tr(shapeKind === 'ellipse' ? 'Ellipse' : 'Rechteck'));
      }
      dirtyDraw = true;
    }
    function onLeave() { hover = null; dirtyDraw = true; }
    function onDbl(e) {
      if (tool === 'lasso' && lassoKind !== 'free' && performance.now() - lastTap < 600) {
        /* der zweite Klick hat schon einen Anker gesetzt, der dem ersten gleicht: entfernen */
        var l = lassoKind === 'poly' ? poly : mag.anchors;
        if (l.length >= 2 && Math.hypot(l[l.length - 1].x - l[l.length - 2].x, l[l.length - 1].y - l[l.length - 2].y) * view.s < 6) lassoBack();
        closeLasso();
      }
    }
    function startGesture() {
      var a = Array.from(ptrs.values()), c = { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 };
      gest = { d0: Math.max(10, Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y)), c0: c, s0: view.s, ox0: view.ox, oy0: view.oy };
    }
    function moveGesture() {
      var a = Array.from(ptrs.values()); if (a.length < 2) return;
      var c = { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 }, d = Math.max(10, Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y));
      var ns = clamp(gest.s0 * d / gest.d0, 0.03, 40), wx = (gest.c0.x - gest.ox0) / gest.s0, wy = (gest.c0.y - gest.oy0) / gest.s0;
      view.s = ns; view.ox = c.x - wx * ns; view.oy = c.y - wy * ns; fitted = false; dirtyDraw = true; updateStatus();
    }
    function onWheel(e) {
      e.preventDefault(); var c = cssPt(e);
      zoomAt(c.x, c.y, view.s * Math.exp(-e.deltaY * (e.ctrlKey ? 0.006 : 0.0015)));
    }

    /* --- Ergebnis --- */
    function outMask() {
      var os = Math.min(1, MAXOUT / Math.max(sw0, sh0)), tw = Math.max(1, Math.round(sw0 * os)), th = Math.max(1, Math.round(sh0 * os));
      return { data: root.DotCutout._ops.resizeMask(mask, ww, wh, tw, th), w: tw, h: th };
    }
    function bake(m) {
      var cvx = document.createElement('canvas'); cvx.width = m.w; cvx.height = m.h;
      var x = cvx.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, m.w, m.h);
      var id = x.getImageData(0, 0, m.w, m.h), dd = id.data;
      for (var k = 0, n = m.w * m.h; k < n; k++) dd[(k << 2) + 3] = m.data[k];
      x.putImageData(id, 0, 0); return cvx;
    }
    function commit(action) {
      if (closed || busyJob) return;
      if (!hasSel()) {
        if (action === 'ok' && hadMask) { finish({ action: 'clear', mask: null }); return; }
        setMsg(tr('Nichts ausgewählt – erst ein Motiv markieren'), 3500); return;
      }
      var m = (action === 'ok' || action === 'mask') ? { data: mask.slice(), w: ww, h: wh } : outMask(), res = { action: action, mask: m };   // Form in Arbeitsgröße (verlustfrei beim erneuten Öffnen), Einbrennen in Ausgabegröße
      if (action !== 'ok' && action !== 'mask') res.canvas = bake(m);
      else if (action === 'mask') res.canvas = null;
      finish(res);
    }
    function dirtyNow() { return undoS.length > 0 && fnv(mask) !== hash0; }
    function cancel() {
      if (closed) return;
      if (dirtyNow() && !cancelArm) { cancelArm = setTimeout(function () { cancelArm = 0; }, 3500); setMsg(tr('Es gibt Änderungen. Esc oder Abbrechen nochmal drücken, um sie zu verwerfen.'), 3500); return; }
      finish(null);
    }
    function finish(res, silent) {
      if (closed) return;
      closed = true; setActive(null, false);
      cancelAnimationFrame(raf); clearTimeout(msgTimer); clearTimeout(edgeT); clearTimeout(cancelArm);
      if (busyJob && busyJob.cancel) busyJob.cancel();
      document.removeEventListener('keydown', onKey, true); document.removeEventListener('keyup', onKeyUp, true);
      root.removeEventListener('blur', onBlur);
      if (ro) ro.disconnect();
      if (rootEl.parentNode) rootEl.parentNode.removeChild(rootEl);
      try { if (!silent && prevFocus && prevFocus.focus) prevFocus.focus({ preventScroll: true }); } catch (e) { /* */ }
      root.DotCutout._cur = null;
      resolve(res);
    }
    setActive(function (r, silent) { finish(r, silent); });

    /* --- Menü --- */
    function closeMenu() { if (menuEl) { menuEl.hidden = true; var b = $('[data-more]'); if (b) b.setAttribute('aria-expanded', 'false'); } }
    function toggleMenu() { var h = menuEl.hidden; closeMenu(); if (h) { menuEl.hidden = false; $('[data-more]').setAttribute('aria-expanded', 'true'); var f = menuEl.querySelector('button'); if (f) f.focus(); } }

    /* --- UI-Ereignisse --- */
    function onClick(e) {
      var b = e.target.closest ? e.target.closest('button') : null; if (!b || !rootEl.contains(b)) return;
      if (b.hasAttribute('data-cancel')) return cancel();
      if (b.hasAttribute('data-ok')) return commit('ok');
      if (b.hasAttribute('data-more')) return toggleMenu();
      if (b.hasAttribute('data-stop')) { if (busyJob && busyJob.cancel) busyJob.cancel(); return; }
      if (b.dataset.act) { closeMenu(); return commit(b.dataset.act); }
      if (b.dataset.tool) return setTool(b.dataset.tool);
      if (b.dataset.cmd) return cmd(b.dataset.cmd, e);
      if (b.dataset.bg) return setBg(b.dataset.bg);
      if (b.dataset.view != null) return setView(+b.dataset.view);
      if (b.dataset.sw != null) return setCol(+b.dataset.sw);
      if (b.dataset.sel) { selMode = b.dataset.sel; return renderOpts(); }
      if (b.dataset.lk) { if (lassoKind !== b.dataset.lk) resetLasso(); lassoKind = b.dataset.lk; return renderOpts(); }
      if (b.dataset.sk) { shapeKind = b.dataset.sk; return renderOpts(); }
      if (b.hasAttribute('data-follow')) { P.follow = !P.follow; return renderOpts(); }
      if (b.hasAttribute('data-contig')) { P.contig = !P.contig; return renderOpts(); }
      if (b.dataset.lp) {
        var pr = Ops.LUMA_PRESETS[b.dataset.lp]; P.lo = Math.round(pr[0] * 100); P.hi = Math.round(pr[1] * 100); renderOpts(); return cmd('luma', e);
      }
    }
    function setView(m) { viewMode = m; $$('[data-view]').forEach(function (b) { b.setAttribute('aria-pressed', String(+b.dataset.view === m)); }); fullOverlay(); updateStatus(); }
    function onInput(e) {
      var t = e.target; if (!t || t.type !== 'range' || !t.dataset.p) return;
      var v = +t.value, k = t.dataset.p; P[k] = v; t.style.setProperty('--pf', (v - t.min) / (t.max - t.min));
      var o = t.parentNode.querySelector('output'); if (o) o.textContent = v + (t.dataset.u || '');
      dirtyDraw = true;
    }
    function setSize(v) { P.size = clamp(Math.round(v), 2, 400); var r = optsEl.querySelector('[data-p="size"]'); if (r) { r.value = P.size; r.style.setProperty('--pf', (P.size - r.min) / (r.max - r.min)); r.parentNode.querySelector('output').textContent = P.size + ' px'; } dirtyDraw = true; }

    function onKey(e) {
      if (closed) return;
      var k = e.key, lk = k.length === 1 ? k.toLowerCase() : k, altGr = e.ctrlKey && e.altKey, ctrl = (e.ctrlKey || e.metaKey) && !altGr, tg = e.target, tag = tg && tg.tagName;
      var typing = tag === 'TEXTAREA' || tag === 'SELECT' || (tag === 'INPUT' && tg.type !== 'range' && tg.type !== 'checkbox' && tg.type !== 'button');
      if (typing) return;
      if (k === 'Control' || k === 'Shift' || k === 'Meta' || k === 'Tab') return;
      if (ctrl && (lk === 'k' || lk === 's' || lk === 'o')) return;   // App-Befehle (Palette, Speichern) nicht abfangen
      e.stopPropagation();
      if (k === 'Alt') { e.preventDefault(); return; }
      if (k === ' ' || k === 'Spacebar') { e.preventDefault(); if (!spaceDown) { spaceDown = true; cv.classList.add('is-grab'); dirtyDraw = true; } return; }
      if (k === 'Escape') {
        e.preventDefault();
        if (!helpEl.hidden) { helpEl.hidden = true; return; }
        if (!menuEl.hidden) { closeMenu(); return; }
        if (busyJob) { if (busyJob.cancel) busyJob.cancel(); return; }
        if (tool === 'lasso' && (poly.length || mag.anchors.length || lassoPts.length)) { resetLasso(); return; }
        cancel(); return;
      }
      if (k === 'Enter') {
        if (tag === 'BUTTON') return;
        e.preventDefault();
        if (tool === 'lasso' && lassoKind !== 'free' && (poly.length || mag.anchors.length)) closeLasso(); else commit('ok');
        return;
      }
      if (k === 'Backspace' || k === 'Delete') { e.preventDefault(); if (tool === 'lasso') lassoBack(); return; }
      if (ctrl) {
        e.preventDefault();
        if (lk === 'z') { e.shiftKey ? redo() : undo(); } else if (lk === 'y') redo();
        else if (lk === 'a') cmd('all'); else if (lk === 'd') cmd('none'); else if (lk === 'i' && e.shiftKey) cmd('inv');
        return;
      }
      if (e.altKey && !altGr) return;   // AltGr (deutsche Tastatur: [ ] { }) zählt wie eine normale Taste
      if (lk === 'b') setTool('brush'); else if (lk === 'e') setTool('eraser');
      else if (lk === 'x') setTool(tool === 'eraser' ? 'brush' : 'eraser');
      else if (lk === 'w') setTool('wand');
      else if (lk === 'l') { if (tool === 'lasso') { var o = ['free', 'poly', 'mag']; resetLasso(); lassoKind = o[(o.indexOf(lassoKind) + 1) % 3]; renderOpts(); setMsg(tr('Lasso: {art}', { art: ({ free: trc('frei'), poly: tr('Vieleck'), mag: tr('magnetisch') })[lassoKind] }), 1500); } else setTool('lasso'); }
      else if (lk === 'm') setTool('rect');
      else if (lk === 'u') { if (tool === 'shape') { shapeKind = shapeKind === 'rect' ? 'ellipse' : 'rect'; renderOpts(); } else setTool('shape'); }
      else if (lk === 'h') setTool('luma'); else if (lk === 'r') setTool('refine'); else if (lk === 'n') setTool('edge');
      else if (lk === 'i') cmd('inv'); else if (lk === 'v') setView((viewMode + 1) % 3);
      else if (lk === 'f' || lk === '0') fit();
      else if (k === '[') setSize(P.size - Math.max(2, P.size * 0.12)); else if (k === ']') setSize(P.size + Math.max(2, P.size * 0.12));
      else if (k === '?') helpEl.hidden = !helpEl.hidden;
      else if (k === '+' || k === '=') zoomAt(cw / 2, ch / 2, view.s * 1.25); else if (k === '-') zoomAt(cw / 2, ch / 2, view.s * 0.8);
    }
    function onKeyUp(e) {
      if (closed) return;
      if (e.key === ' ' || e.key === 'Spacebar') { e.stopPropagation(); spaceDown = false; cv.classList.remove('is-grab'); dirtyDraw = true; }
    }
    function onBlur() { spaceDown = false; cv.classList.remove('is-grab'); }
    function onOutside(e) { if (!menuEl.hidden && !e.target.closest('.co-morew')) closeMenu(); }

    document.addEventListener('keydown', onKey, true); document.addEventListener('keyup', onKeyUp, true);
    root.addEventListener('blur', onBlur);
    cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointermove', onMove); cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onUp); cv.addEventListener('pointerleave', onLeave); cv.addEventListener('wheel', onWheel, { passive: false });
    cv.addEventListener('dblclick', onDbl); cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    rootEl.addEventListener('click', onClick); rootEl.addEventListener('input', onInput); rootEl.addEventListener('pointerdown', onOutside, true);
    ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'dblclick', 'click', 'contextmenu', 'keydown'].forEach(function (t) { rootEl.addEventListener(t, function (e) { e.stopPropagation(); }); });
    var ro = null;
    if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(function () { if (closed) return; var s0 = view.s; sizeCanvas(); if (fitted) fit(); else dirtyDraw = true; }); ro.observe(stageEl); }

    /* --- Start --- */
    sizeCanvas(); setTool('wand'); fullOverlay(); fit(); updateButtons();
    setMsg(tr('Bereit'), 1500);
    raf = requestAnimationFrame(loop);
    try { cv.focus({ preventScroll: true }); } catch (e) { /* */ }

    /* Zugriff für Prüfungen (nur lesen) */
    root.DotCutout._cur = {
      hash: function () { return fnv(mask); }, mask: function () { return mask.slice(); }, work: function () { return { w: ww, h: wh }; }, cover: cover,
      tool: function () { return tool; }, view: function () { return { s: view.s, ox: view.ox, oy: view.oy }; }, props: function () { return { lassoKind: lassoKind, shapeKind: shapeKind, viewMode: viewMode, bgMode: bgMode, size: P.size, undo: undoS.length, redo: redoS.length, selMode: selMode }; },
      toClient: function (x, y) { var r = cv.getBoundingClientRect(); return { x: r.left + view.ox + x * view.s, y: r.top + view.oy + y * view.s }; }, ready: function () { return !busyJob; }
    };
  }

  root.DotCutEdit = { build: build };
})(window);
