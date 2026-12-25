'use strict';
/* PEPPERMOTH - Marke (window.DotBrand): Zeichen "Motte" und Wortmarke. Keine Abhaengigkeiten.
   VORLAEUFIG: Das Zeichen ist ein Entwurf (Birkenspanner von oben, Ruhehaltung, aus dem Seed 11 der Vermarktungs-Skizze abgeleitet) und kann noch ersetzt werden.
   Diese Datei wird von tools/mothmark.js erzeugt (node tools/mothmark.js); nicht von Hand aendern.
     mark(size)   -> SVG-Element (einfarbig currentColor, Breite size in px oder als CSS-Laenge, Standard 24px; Hoehe folgt)
     markSvg(px)  -> SVG als Text (fuer innerHTML, Export, Favicon); unter 32 px eine von Hand gezeichnete Kleinfassung (16, 20 oder 24 px, ohne Sprenkel)
     wordmark(o)  -> Element: Zeichen + "Peppermoth" ({ size, tag })
     about()      -> Ueber-Dialog
     mount()      -> Zeichen in die Kopfzeile (laeuft beim Laden von selbst)
     faviconUrl() -> Daten-URI des Zeichens (Tinte auf Papier) fuer <link rel="icon">
     NAME         -> "Peppermoth" */
(function (root) {
  const NAME = 'Peppermoth';
  if (typeof require === 'function' && !root.I18n) require('./i18n.js');   /* Stufe 15 A: Node-Tests */
  const t = (s, v) => root.I18n.t(s, v);
  const SVG = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"3.09 2.4 26.81 20.44\" fill=\"currentColor\" aria-hidden=\"true\" focusable=\"false\"><mask id=\"pm-moth-mask\" maskUnits=\"userSpaceOnUse\" x=\"3.09\" y=\"2.4\" width=\"26.81\" height=\"20.44\"><rect x=\"3.09\" y=\"2.4\" width=\"26.81\" height=\"20.44\" fill=\"#fff\"/><path d=\"M22.38 14.45a0.5 0.5 0 1 0 1 0a0.5 0.5 0 1 0 -1 0ZM21.27 16.16a0.45 0.45 0 1 0 0.9 0a0.45 0.45 0 1 0 -0.9 0ZM18.59 15.65a0.4 0.4 0 1 0 0.8 0a0.4 0.4 0 1 0 -0.8 0ZM17.17 13.62a0.36 0.36 0 1 0 0.72 0a0.36 0.36 0 1 0 -0.72 0ZM25.18 14.79a0.34 0.34 0 1 0 0.68 0a0.34 0.34 0 1 0 -0.68 0ZM9.62 14.45a0.5 0.5 0 1 0 1 0a0.5 0.5 0 1 0 -1 0ZM10.83 16.16a0.45 0.45 0 1 0 0.9 0a0.45 0.45 0 1 0 -0.9 0ZM13.61 15.65a0.4 0.4 0 1 0 0.8 0a0.4 0.4 0 1 0 -0.8 0ZM15.11 13.62a0.36 0.36 0 1 0 0.72 0a0.36 0.36 0 1 0 -0.72 0ZM7.14 14.79a0.34 0.34 0 1 0 0.68 0a0.34 0.34 0 1 0 -0.68 0Z\" fill=\"#000\"/></mask><path d=\"M17.5 13.72L22.55 19.21L22.98 20.22L23.11 20.98L22.62 20.98L22.14 20.94L21.77 21.03L21.52 21.34L21.32 21.8L21.05 22.14L20.67 22.24L20.2 22.06L19.71 21.7L19.26 21.33L18.87 21.11L18.55 21.13L18.25 21.35L17.93 21.63L17.6 21.79L17.25 21.71L16.93 21.38L16.65 20.89L16.42 20.41L16.19 20.08L15.93 19.96L15.63 20L15.3 20.09L15 20.07L14.77 19.85L14.65 19.45L14.61 18.94L14.61 18.46L14.57 18.09L14.45 17.87L14.25 17.76L14.05 17.66L13.91 17.47L13.96 17.12ZM15.5 13.72L10.45 19.21L10.02 20.22L9.89 20.98L10.38 20.98L10.86 20.94L11.23 21.03L11.48 21.34L11.68 21.8L11.95 22.14L12.33 22.24L12.8 22.06L13.29 21.7L13.74 21.33L14.13 21.11L14.45 21.13L14.75 21.35L15.07 21.63L15.4 21.79L15.75 21.71L16.07 21.38L16.35 20.89L16.58 20.41L16.81 20.08L17.07 19.96L17.37 20L17.7 20.09L18 20.07L18.23 19.85L18.35 19.45L18.39 18.94L18.39 18.46L18.43 18.09L18.55 17.87L18.75 17.76L18.95 17.66L19.09 17.47L19.04 17.12ZM17.5 9.41L29.11 12.59L29.24 13.2L29.31 13.82L28.99 14.3L28.68 14.78L28.19 15.14L27.46 15.34L26.73 15.49L26.24 15.75L26 16.18L25.85 16.69L25.57 17.12L25.08 17.32L24.42 17.32L23.77 17.26L23.26 17.33L22.92 17.62L22.66 18.04L22.33 18.39L21.88 18.5L21.32 18.35L20.77 18.12L20.29 18L19.9 18.12L19.55 18.4L19.17 18.65L18.75 18.68L18.31 18.44L17.88 18.07L17.49 17.79L17.12 17.74L16.73 17.87L16.32 18.01L15.94 17.95L15.61 17.65L15.34 17.2L15.09 16.77ZM15.5 9.41L3.89 12.59L3.76 13.2L3.69 13.82L4.01 14.3L4.32 14.78L4.81 15.14L5.54 15.34L6.27 15.49L6.76 15.75L7 16.18L7.15 16.69L7.43 17.12L7.92 17.32L8.58 17.32L9.23 17.26L9.74 17.33L10.08 17.62L10.34 18.04L10.67 18.39L11.12 18.5L11.68 18.35L12.23 18.12L12.71 18L13.1 18.12L13.45 18.4L13.83 18.65L14.25 18.68L14.69 18.44L15.12 18.07L15.51 17.79L15.88 17.74L16.27 17.87L16.68 18.01L17.06 17.95L17.39 17.65L17.66 17.2L17.91 16.77Z\" mask=\"url(#pm-moth-mask)\"/><path d=\"M15 7.5a1.5 0.8 0 1 0 3 0a1.5 0.8 0 1 0 -3 0ZM15.15 9.7a1.35 2.1 0 1 0 2.7 0a1.35 2.1 0 1 0 -2.7 0ZM15.7 14a0.8 2.9 0 1 0 1.6 0a0.8 2.9 0 1 0 -1.6 0ZM14.6 17.3a1.9 3.3 0 1 0 3.8 0a1.9 3.3 0 1 0 -3.8 0Z\"/><path d=\"M17.1 7.5Q18.21 4.1 24.5 3.5M15.9 7.5Q14.79 4.1 8.5 3.5\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"0.55\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>";
  const SMALL = {"16":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 16 12\" fill=\"currentColor\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M7 5L4.5 2.6L1.5 1.6L0 3.2L0 5.6L1.6 7.6L4.2 8L7 7ZM9 5L11.5 2.6L14.5 1.6L16 3.2L16 5.6L14.4 7.6L11.8 8L9 7ZM7 8.2L4 8.9L2.6 10.2L3.4 11.9L5.6 11.8L7 10.6ZM9 8.2L12 8.9L13.4 10.2L12.6 11.9L10.4 11.8L9 10.6ZM7 3L8 2L9 3L9.4 6L9 11L8 12L7 11L6.6 6Z\"/><path d=\"M7.3 2.2L6 0.6L4.4 0.2M8.7 2.2L10 0.6L11.6 0.2\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>","20":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 20 15\" fill=\"currentColor\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M8.5 6L5.5 3L2 2L0 4L0 7L2 9.4L5.4 10L8.5 8.8ZM11.5 6L14.5 3L18 2L20 4L20 7L18 9.4L14.6 10L11.5 8.8ZM8.5 10.2L5 11L3.2 12.6L4.2 14.8L7 14.6L8.5 13ZM11.5 10.2L15 11L16.8 12.6L15.8 14.8L13 14.6L11.5 13ZM8.5 3.8L10 2.2L11.5 3.8L11.9 7.5L11.4 13.6L10 15L8.6 13.6L8.1 7.5Z\"/><path d=\"M9.2 2.8L7.6 0.9L5.4 0.3M10.8 2.8L12.4 0.9L14.6 0.3\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>","24":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 18\" fill=\"currentColor\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M10.2 7L6.5 3.6L2.5 2.4L0 4.8L0 8.4L2.4 11.2L6.4 12L10.2 10.6ZM13.8 7L17.5 3.6L21.5 2.4L24 4.8L24 8.4L21.6 11.2L17.6 12L13.8 10.6ZM10.2 12.4L6 13.4L3.8 15.2L5 17.8L8.4 17.6L10.2 15.6ZM13.8 12.4L18 13.4L20.2 15.2L19 17.8L15.6 17.6L13.8 15.6ZM10.2 4.6L12 2.8L13.8 4.6L14.3 9L13.7 16.4L12 18L10.3 16.4L9.7 9Z\"/><path d=\"M11 3.4L9 1.1L6.4 0.4M13 3.4L15 1.1L17.6 0.4\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>"};   /* Kleinfassungen von Hand, je Breite 16 / 20 / 24 px */
  let n = 0;
  function markSvg(px) { return px > 0 && px < 32 ? SMALL[px < 18 ? 16 : px < 22 ? 20 : 24] : SVG.replace(/pm-moth-mask/g, 'pm-moth-mask' + (n++)); }
  function pxOf(size, el) {   /* Breite in px: Zahl, 'NNpx' oder em (nach der Schriftgroesse des Elements) */
    if (typeof size === 'number') return size;
    const m = /^([0-9.]+)(px|em)?$/.exec(size || ''); if (!m) return 0;
    return m[2] === 'em' ? parseFloat(m[1]) * (parseFloat(getComputedStyle(el || document.body).fontSize) || 16) : parseFloat(m[1]);
  }
  function mark(size, host) {
    const s = typeof size === 'string' ? size : (size || 24) + 'px', t = document.createElement('span');
    t.className = 'pm-mark'; t.setAttribute('aria-hidden', 'true');
    t.style.cssText = 'display:inline-block;width:' + s + ';line-height:0;flex:none';
    t.innerHTML = markSvg(pxOf(size || 24, host)).replace('<svg ', '<svg style="display:block;width:100%;height:auto" ');
    return t;
  }
  function wordmark(o) {
    o = o || {};
    const el = document.createElement(o.tag || 'span');
    el.className = 'pm-wordmark';
    el.appendChild(mark(o.size || '1.2em'));
    const tx = document.createElement('span'); tx.className = 'pm-wordmark-text'; tx.textContent = NAME; el.appendChild(tx);
    return el;
  }
  function faviconUrl() {
    const svg = markSvg(16).replace('<svg ', '<svg width="64" height="64" ').replace('fill="currentColor"', 'fill="#141210"').replace(/stroke="currentColor"/g, 'stroke="#141210"');
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  /* Ueber-Dialog (natives <dialog>, Esc und Klick daneben schliessen) */
  function about() {
    let d = document.getElementById('pmAbout');
    if (!d) {
      d = document.createElement('dialog'); d.id = 'pmAbout'; d.className = 'pm-about'; d.setAttribute('aria-label', t('Über {name}', { name: NAME }));
      const big = mark(88), h = document.createElement('div'), p = document.createElement('p'), b = document.createElement('button');
      h.className = 'pm-about-name'; h.textContent = NAME;
      p.className = 'pm-about-text'; p.textContent = t('Dither, Halbton und ASCII für Bild und Bewegung.');
      b.type = 'button'; b.className = 'pm-about-close'; b.textContent = t('Schließen'); b.onclick = () => d.close();
      d.append(big, h, p, b);
      d.addEventListener('click', e => { if (e.target === d) d.close(); });
      document.body.appendChild(d);
    }
    if (d.showModal) d.showModal(); else d.setAttribute('open', '');
    return d;
  }
  /* Kopfzeile: Zeichen vor die Wortmarke (index.html liefert den Namen als Text, damit er auch ohne Skript steht) */
  function mount() {
    const w = document.querySelector('#title .wordmark'); if (!w || w.dataset.pm) return;
    w.dataset.pm = '1'; const m = mark('1.15em', w); m.classList.add('pm-head-mark'); w.parentNode.insertBefore(m, w);
    const l = document.querySelector('link[rel="icon"]'); if (l) l.href = faviconUrl();
  }
  if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount(); }
  const api = { NAME, mark, markSvg, wordmark, faviconUrl, about, mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DotBrand = api;
})(typeof window !== 'undefined' ? window : globalThis);
