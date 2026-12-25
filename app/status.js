'use strict';
/* DOT LAB - Stufe 8b E: Statuszeile mit Live-Zaehler (window.DotStatus).
   Teil 1 (rein, per Node testbar): fmt, cellsOf, build, shorten, text.
   Teil 2 (Browser): mount(el) - gedrosselte Anzeige; es werden nur echte, gemessene oder aus Groesse und Zellgroesse
   abgeleitete Werte gezeigt, fehlt ein Wert, fehlt der Teil. Keine Zaehl-Animation, Textknoten nur bei geaendertem Text. */
(function (root) {
  /* i18n-done: NAMES und Einheiten bleiben Deutsch (Quelle), tr() uebersetzt in build() */
  const MS_MIN = 250;   // hoechstens 4 Aktualisierungen pro Sekunde
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 A: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);

  /* Zahl mit Tausenderzeichen der Sprache (Deutsch Punkt, Englisch Komma; ohne Intl, damit Node und Browser gleich rechnen) */
  const fmt = n => String(Math.round(+n)).replace(/\B(?=(\d{3})+(?!\d))/g, globalThis.I18n.thousands);

  const NAMES = { raster: 'Raster', ed: 'Diffusion', halftone: 'Halftone', ascii: 'ASCII', contour: 'Höhenlinien', mosaic: 'Mosaik', shapes: 'Formwandler', sep: 'Separation', none: 'Ohne Stil' };

  /* Zellen des Stils aus Ausgabegroesse und Zellgroesse (Zellen liegen im Bezugsraster, nicht im Skalierungs-Pixelraster k).
     Rueckgabe { n, unit, approx } oder null, wenn die Ableitung fuer den Stil nicht sicher ist. */
  function cellsOf(st, ref) {
    if (!st || !ref) return null;
    const W = +ref[0], H = +ref[1]; if (!(W > 0 && H > 0)) return null;
    const grid = c => (c > 0 ? Math.ceil(W / c) * Math.ceil(H / c) : 0);
    switch (st.mode) {
      case 'raster': case 'ed': { const px = Math.max(1, Math.round(st.px)); return { n: grid(px), unit: 'Pixel', approx: false }; }
      case 'ascii': { const c = st.ascii && +st.ascii.cell; return c > 0 ? { n: grid(c), unit: 'Zeichen', approx: false } : null; }
      case 'mosaic': { const m = st.mosaic; return m && m.type === 'square' && +m.cell > 0 ? { n: grid(+m.cell), unit: 'Zellen', approx: false } : null; }
      case 'shapes': { const s = st.shapes; return s && !s.hex && +s.cell > 0 ? { n: grid(+s.cell), unit: 'Formen', approx: false } : null; }
      case 'halftone': { const h = st.ht; return h && h.mode === 'mono' && +h.cell > 0 ? { n: Math.round(W * H / (h.cell * h.cell)), unit: 'Rasterpunkte', approx: true } : null; }
      default: return null;   // Linien, Separation, Ohne: nicht sicher ableitbar
    }
  }

  /* info: { w, h, mode, cells:{n,unit,approx}|null, lines, points, layers, ms, fps, live }
     Ergebnis: Liste { k, v, u } (Wert, Einheit); k ist auch die CSS-Klasse. */
  function build(info) {
    const it = [];
    if (info.w > 0 && info.h > 0) it.push({ k: 'size', v: info.w + ' × ' + info.h, u: '' });
    if (NAMES[info.mode]) it.push({ k: 'style', v: tr(NAMES[info.mode]), u: '' });
    if (info.cells && info.cells.n > 0) it.push({ k: 'cells', v: (info.cells.approx ? '≈ ' : '') + fmt(info.cells.n), u: tr(info.cells.unit) });
    if (info.lines > 0) it.push({ k: 'lines', v: fmt(info.lines), u: info.lines === 1 ? tr('Linie') : tr('Linien') });
    if (info.points > 0) it.push({ k: 'points', v: fmt(info.points), u: tr('Punkte') });
    if (info.make && info.make.code) { it.push({ k: 'make', v: info.make.code, u: '' }); if (info.make.info) it.push({ k: 'makeinfo', v: info.make.info, u: '' }); }   /* Stufe 9 A: Erzeuger-Kennung und Zaehler */
    if (info.layers > 1) it.push({ k: 'layers', v: fmt(info.layers), u: tr('Ebenen') });
    if (info.ms > 0) it.push({ k: 'ms', v: fmt(Math.max(1, info.ms)), u: 'ms' });
    if (info.fps > 0 && info.live) it.push({ k: 'fps', v: fmt(info.fps), u: 'fps' });
    if (info.live) it.push({ k: 'live', v: tr('Live'), u: '' });
    return it;
  }

  /* Schmale Fassung: Groesse, wichtigster Zaehler (Linien, sonst Zellen), Rechenzeit, Live */
  function shorten(items) {
    const keep = ['size', 'make', 'ms', 'live'], first = items.find(x => x.k === 'lines') || items.find(x => x.k === 'cells');
    return items.filter(x => keep.indexOf(x.k) >= 0 || x === first);
  }
  const text = items => items.map(x => x.v + (x.u ? ' ' + x.u : '')).join(' · ');

  const API = { fmt, cellsOf, build, shorten, text, NAMES, MS_MIN };
  if (typeof module !== 'undefined' && module.exports) { module.exports = API; return; }

  /* ---------- Browser ---------- */
  /* mount(el, narrowFn): liefert { set(info) }. set() ruft hoechstens alle MS_MIN ms den DOM an, der letzte Stand gewinnt. */
  function mount(el, narrowFn) {
    let last = 0, pend = null, timer = 0, key = null, cur = null;
    function apply(info) {
      const items = build(info), narrow = narrowFn ? narrowFn() : false, shown = narrow ? shorten(items) : items;
      const k = (narrow ? 'n|' : 'w|') + shown.map(x => x.k + ':' + x.v + ':' + x.u).join('|');
      if (k === key) return; key = k;
      el.textContent = '';
      shown.forEach((x, i) => {
        const s = document.createElement('span'); s.className = 'st-i st-' + x.k;
        if (x.k === 'live') { s.textContent = tr('Live'); s.setAttribute('aria-hidden', 'true'); }
        else { const b = document.createElement('b'); b.textContent = x.v; s.append(b); if (x.u) s.append(' ' + x.u); }
        el.append(s);
      });
      el.setAttribute('aria-label', tr('Status') + ': ' + text(shown.filter(x => x.k !== 'live')) + (items.some(x => x.k === 'live') ? ' · ' + tr('läuft') : ''));
    }
    function set(info) {
      cur = info; const now = performance.now();
      if (now - last >= MS_MIN) { last = now; if (timer) { clearTimeout(timer); timer = 0; } apply(cur); }
      else if (!timer) timer = setTimeout(() => { timer = 0; last = performance.now(); apply(cur); }, MS_MIN - (now - last));
    }
    return { set, flush: () => { if (cur) apply(cur); } };
  }
  root.DotStatus = Object.assign(API, { mount });
})(typeof self !== 'undefined' ? self : this);
