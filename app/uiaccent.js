'use strict';
/* DOT LAB Stufe 8b G1 (R9): die Akzentfarbe der Oberfläche folgt dezent der Palette des aktuellen Looks.
   Teil 1 (rein, ohne DOM, per Node testbar): aus den Palettenfarben die auffälligste wählen (Sättigung × Abstand zu Papier/Tinte),
   Ton übernehmen, Helligkeit so anpassen, dass alle Textpaare ≥ 4,5:1 haben (hell und dunkel getrennt gerechnet).
   Graue/1-Bit-Paletten ergeben null = Standard-Signalrot (Tokens aus style.css bleiben unberührt).
   Teil 2 (Browser): setzt Hilfsvariablen --ua-* am <html>; style.css leitet --accent, --accent-text, --accent-on-ink daraus ab
   (Rückfall = Signalrot). Wechsel hart, nur wenn sich die Palette ändert. Das gerenderte Bild liest diese Werte nie. */
(function (root) {
  const PAPER = { l: ['#efeae0', '#e5dfd2', '#d9d2c2'], d: ['#121110', '#1b1917', '#2a2723'] };   /* --paper, --paper2, --paper3 je Thema */
  const INK = { l: '#141210', d: '#efeae0' };                                                         /* --ink je Thema */
  const ON_ACCENT = '#141210';                                                                        /* --on-accent: Text auf Akzentfläche */
  const MIN = 4.5, GOAL = 4.6, GRAY_MIN = 0.2;
  const LS_KEY = 'dotlab.uiaccent';

  const hex2rgb = h => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h).trim()); if (!m) return null; const n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const rgb2hex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const lum = c => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  function contrast(a, b) { const A = lum(hex2rgb(a)), B = lum(hex2rgb(b)), hi = Math.max(A, B), lo = Math.min(A, B); return (hi + 0.05) / (lo + 0.05); }
  function rgb2hsl(c) {
    const r = c[0] / 255, g = c[1] / 255, b = c[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (!d) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1)); let h;
    if (mx === r) h = ((g - b) / d + 6) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    return [h * 60, s, l];
  }
  function hsl2hex(h, s, l) {
    h = ((h % 360) + 360) % 360; const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
    return rgb2hex([f(0) * 255, f(8) * 255, f(4) * 255]);
  }

  /* Auffälligste Farbe: Farbigkeit (Sättigung, bei sehr hellen/dunklen Tönen gedämpft) × Abstand zu Papier und Tinte. Gibt { h, s, score, color } oder null (zu grau). */
  function pick(colors) {
    const pap = hex2rgb(PAPER.l[0]), ink = hex2rgb(INK.l);
    const dist = (a, b) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2) / 441.7;
    let best = null;
    (Array.isArray(colors) ? colors : []).forEach(c => {
      const rgb = hex2rgb(c); if (!rgb) return;
      const [h, s, l] = rgb2hsl(rgb), chroma = s * (1 - Math.abs(2 * l - 1));   /* HSL-Chroma: 0 für Grau, Weiß, Schwarz */
      if (chroma < GRAY_MIN * 0.6) return;
      const score = chroma * Math.min(dist(rgb, pap), dist(rgb, ink)) * (0.5 + 0.5 * s);
      if (!best || score > best.score + 1e-9) best = { h, s, score, color: String(c).toLowerCase() };
    });
    return best;
  }

  function search(h, s, from, step, ok) {   /* Helligkeit von 'from' in Richtung 'step' verschieben, bis ok(hex) gilt */
    let l = from; for (let i = 0; i < 200; i++) { const hx = hsl2hex(h, s, l); if (ok(hx)) return hx; l += step; if (l < 0 || l > 1) break; }
    return step < 0 ? '#000000' : '#ffffff';
  }

  /* Leitet alle Token-Werte für Farbton h und Sättigung s ab. */
  function derive(h, s) {
    s = Math.max(0.55, Math.min(0.9, s));   /* dezent: weder grau noch grell */
    /* Akzentfläche: Leuchtdichte so, dass dunkler Text (--on-accent) ≥ 4,5 hat und die Fläche auf hellem Papier noch ≥ ~3 trägt */
    let lo = 0.05, hi = 0.95;
    for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (lum(hex2rgb(hsl2hex(h, s, m))) < 0.222) lo = m; else hi = m; }
    let accent = hsl2hex(h, s, (lo + hi) / 2);
    if (contrast(ON_ACCENT, accent) < GOAL) accent = search(h, s, (lo + hi) / 2, 0.005, x => contrast(ON_ACCENT, x) >= GOAL);
    const accL = rgb2hsl(hex2rgb(accent))[2];
    const textL = search(h, s, accL, -0.005, x => PAPER.l.every(p => contrast(x, p) >= GOAL));
    const textD = search(h, s, accL, 0.005, x => PAPER.d.every(p => contrast(x, p) >= GOAL));
    const onInkL = contrast(accent, INK.l) >= GOAL ? accent : search(h, s, accL, 0.005, x => contrast(x, INK.l) >= GOAL);
    const onInkD = search(h, s, accL, -0.005, x => contrast(x, INK.d) >= GOAL);
    return { accent, textL, textD, onInkL, onInkD, onAccent: ON_ACCENT };
  }

  /* Palette → Tokens oder null (Standard-Signalrot) */
  function compute(colors) { const p = pick(colors); return p ? Object.assign({ from: p.color }, derive(p.h, p.s)) : null; }

  /* Prüft eine Token-Menge: kleinstes Kontrastverhältnis aller Textpaare */
  function minContrast(t) {
    if (!t) return Infinity;
    const v = [contrast(t.onAccent, t.accent)];
    PAPER.l.forEach(p => v.push(contrast(t.textL, p))); PAPER.d.forEach(p => v.push(contrast(t.textD, p)));
    v.push(contrast(t.onInkL, INK.l), contrast(t.onInkD, INK.d));
    return Math.min.apply(null, v);
  }

  /* ---------------- Teil 2: Browser ---------------- */
  const VARS = { '--ua-accent': 'accent', '--ua-text-l': 'textL', '--ua-text-d': 'textD', '--ua-onink-l': 'onInkL', '--ua-onink-d': 'onInkD' };
  let enabled = true, lastKey = null, hardT = 0;
  try { enabled = !(root.localStorage && root.localStorage.getItem(LS_KEY) === '0'); } catch (e) { /* ignore */ }

  function setVars(t) {
    const el = root.document && root.document.documentElement; if (!el) return;
    el.classList.add('ua-hard');   /* Wechsel hart: Übergänge für einen Moment aus */
    Object.keys(VARS).forEach(k => { if (t) el.style.setProperty(k, t[VARS[k]]); else el.style.removeProperty(k); });
    clearTimeout(hardT); hardT = setTimeout(() => el.classList.remove('ua-hard'), 60);
  }
  /* Wird aus app.js (updateHud) mit S.col.colors aufgerufen; ändert nur etwas, wenn sich die Palette oder der Schalter ändert. */
  function sync(colors) {
    const key = enabled ? (Array.isArray(colors) ? colors.join(',') : '') : 'off';
    if (key === lastKey) return false;
    lastKey = key; setVars(enabled ? compute(colors) : null); return true;
  }
  function setEnabled(on, colors) { enabled = !!on; try { root.localStorage.setItem(LS_KEY, enabled ? '1' : '0'); } catch (e) { /* ignore */ } lastKey = null; if (colors) sync(colors); else setVars(null); }
  function isEnabled() { return enabled; }

  const api = { pick, derive, compute, minContrast, contrast, hex2rgb, rgb2hex, hsl2hex, rgb2hsl, sync, setEnabled, isEnabled, PAPER, INK, ON_ACCENT, MIN, LS_KEY, VARS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DotUIAccent = api;
})(typeof window !== 'undefined' ? window : globalThis);
