'use strict';
/* DOT LAB - Stufe 6 D S4: Schrift als Baukasten-Slot (window.DotTexts).
   Zeichnet die Text-Ebene (Canvas 2D) fuer app.js textOverlay: Logo, Haupttext S.text und bis zu 3 weitere Bloecke S.text.more.
   Neue, optionale Felder je Block (fehlen sie, wird EXAKT wie vor Stufe 6 gezeichnet, dieselben Canvas-Aufrufe):
     warp   { type: 'none' | 'bogen' | 'welle', amt, phase }   Bogen: amt -1..1 (Winkel = Laenge / Radius, 1 = Halbkreis), Welle: amt = Hoehe in 0.5 Schrifthoehen
     stack  { n, dy }                                        n Kopien, Versatz dy (Schrifthoehen) je Kopie, Deckkraft nimmt ab (Echo)
     fill   bool                                             Text als versetztes Raster ueber die ganze Flaeche (Warp und Stapel entfallen dann)
     squash Zahl                                             Breite stauchen / strecken (1 = unveraendert)
     alpha  Zahl                                             Deckkraft des Blocks (1 = deckend)
   Haupttext-Feld mat { id, env, amt } wirkt nicht beim Zeichnen: Chain/Engine schicken die Text-Canvas durch DotMaterial.shade (ein Material fuer die
   ganze Canvas, also auch fuer weitere Bloecke). Die Layout-Rechnung (layout) ist rein und per Node testbar (measure als Funktion).
   Die Schrift muss geladen sein, bevor gemessen wird (ensureFont); Nachladen loest in app.js ueber fontsTick ein Neuzeichnen aus. */
(function (root) {
  let FONTS = root.DotFonts || null;
  if (!FONTS && typeof require === 'function') { try { FONTS = require('./fonts.js'); } catch (e) { FONTS = null; } }
  const canon = (n) => FONTS ? FONTS.canon(n) : n;   /* alte Netzschrift-Namen aus gespeicherten Staenden -> eigene Schriften (fonts.js) */
  const DEF = { text: '', font: 'Peppermoth Display', weight: 900, size: 0.16, x: 0.5, y: 0.5, rot: 0, spacing: 0, color: '#efeae0', outline: 0, outlineColor: '#141210', fill: false, squash: 1, alpha: 1 };
  const MAX_MORE = 3, MAX_TILES = 2500, MAX_STACK = 16;
  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);

  /* Block mit allen Feldern (fehlende aus DEF) */
  function norm(b) {
    b = b || {};
    const w = isObj(b.warp) ? b.warp : {}, s = isObj(b.stack) ? b.stack : {};
    return {
      text: b.text == null ? '' : String(b.text), font: canon(b.font || DEF.font), weight: num(+b.weight, DEF.weight), size: num(b.size, DEF.size), x: num(b.x, DEF.x), y: num(b.y, DEF.y),
      rot: num(b.rot, 0), spacing: num(b.spacing, 0), color: b.color || DEF.color, outline: num(b.outline, 0), outlineColor: b.outlineColor || DEF.outlineColor,
      warp: { type: w.type === 'bogen' || w.type === 'welle' ? w.type : 'none', amt: num(w.amt, 0.5), phase: num(w.phase, 0) },
      stack: { n: Math.max(1, Math.min(MAX_STACK, Math.round(num(s.n, 1)))), dy: num(s.dy, 0.1) },
      fill: !!b.fill, squash: Math.max(0.2, Math.min(4, num(b.squash, 1))), alpha: Math.max(0, Math.min(1, num(b.alpha, 1)))
    };
  }
  /* "flach" = keine Verformung ausser eventuell Stauchen: wird wie frueher als ganze Zeilen gezeichnet */
  function isFlat(b) {
    const n = norm(b);
    return !n.fill && n.stack.n <= 1 && (n.warp.type === 'none' || Math.abs(n.warp.amt) < 0.005);
  }
  const FALLBACK = { 'Georgia': 'serif', 'Peppermoth Pixel': 'monospace', 'Peppermoth Mono': 'monospace' };
  const fontStr = (b, fs) => b.weight + ' ' + fs + 'px "' + b.font + '", ' + (FALLBACK[b.font] || 'sans-serif');

  /* ---------- Layout (rein) ---------- */
  /* measure(zeichen) -> Breite in px bei gesetzter Schrift. Positionen relativ zum Ankerpunkt des Blocks (vor der Drehung), Mitte der Zeile = y. */
  function layout(b0, W, H, measure) {
    const b = norm(b0), fs = Math.max(4, b.size * H), lh = fs * 1.02, sx = b.squash, sp = b.spacing * fs;
    const lines = b.text.split('\n'), y0 = -(lines.length - 1) * lh / 2;
    const L = lines.map((ln, i) => {
      const ch = Array.from(ln), wid = ch.map(c => measure(c) * sx), adv = wid.map(w => w + sp * sx);
      return { ch, wid, adv, w: Math.max(0, adv.reduce((a, c) => a + c, 0) - (ch.length ? sp * sx : 0)), y: y0 + i * lh };
    });
    const bw = Math.max(fs * 0.5, ...L.map(l => l.w));
    const out = { fs, lh, sx, lines, items: [], copies: [{ dx: 0, dy: 0, alpha: 1 }], tiles: null, bw, bh: lines.length * lh, arc: null, wave: null };
    if (b.fill) {   /* Kacheln: versetzte Zeilen, nur sichtbare */
      const px = bw + fs * 0.5, py = out.bh + fs * 0.25, ax = b.x * W, ay = b.y * H, c = Math.cos(b.rot * Math.PI / 180), s = Math.sin(b.rot * Math.PI / 180);
      const dm = Math.max(Math.hypot(ax, ay), Math.hypot(W - ax, ay), Math.hypot(ax, H - ay), Math.hypot(W - ax, H - ay)) + px;
      const nr = Math.ceil(dm / py), nc = Math.ceil(dm / px), tiles = [];
      for (let j = -nr; j <= nr; j++) for (let i = -nc - 1; i <= nc + 1; i++) {
        const tx = i * px + (((j % 2) + 2) % 2 ? px / 2 : 0), ty = j * py, wx = ax + tx * c - ty * s, wy = ay + tx * s + ty * c;
        if (wx > -px && wx < W + px && wy > -py && wy < H + py) tiles.push({ x: tx, y: ty });
      }
      out.tiles = tiles.length > MAX_TILES ? tiles.slice(0, MAX_TILES) : tiles; out.px = px; out.py = py;
      L.forEach(l => { let cum = -l.w / 2; l.ch.forEach((ch, k) => { out.items.push({ ch, x: cum + l.wid[k] / 2, y: l.y, rot: 0, line: 0 }); cum += l.adv[k]; }); });
      return out;
    }
    const wt = b.warp.type, am = b.warp.amt;
    let R0 = 0;
    if (wt === 'bogen' && Math.abs(am) >= 0.005) { R0 = Math.max(fs, bw) / (Math.min(1, Math.abs(am)) * Math.PI); out.arc = { cx: 0, cy: am > 0 ? R0 : -R0, R0 }; }
    const lam = fs * 3.6, A = am * fs * 0.5;
    if (wt === 'welle' && Math.abs(am) >= 0.005) out.wave = { A, lam, phase: b.warp.phase };
    L.forEach((l, li) => {
      let cum = -l.w / 2;
      l.ch.forEach((ch, k) => {
        const xc = cum + l.wid[k] / 2; cum += l.adv[k];
        let it = { ch, x: xc, y: l.y, rot: 0, line: li };
        if (out.arc) {
          const up = am > 0, r = Math.max(fs * 0.2, up ? R0 - l.y : R0 + l.y), a = xc / r;
          it = { ch, x: r * Math.sin(a), y: up ? R0 - r * Math.cos(a) : -R0 + r * Math.cos(a), rot: up ? a : -a, line: li };
        } else if (out.wave) {
          const ph = 2 * Math.PI * xc / lam + 2 * Math.PI * b.warp.phase;
          it.y = l.y + A * Math.sin(ph); it.rot = Math.atan(A * 2 * Math.PI / lam * Math.cos(ph));
        }
        out.items.push(it);
      });
    });
    if (b.stack.n > 1) {
      out.copies = [];
      for (let j = 0; j < b.stack.n; j++) out.copies.push({ dx: 0, dy: j * b.stack.dy * fs, alpha: j === 0 ? 1 : Math.pow(1 - j / b.stack.n, 1.3) });
    }
    return out;
  }

  /* ---------- Schrift laden ---------- */
  function ensureFont(b, fs, fonts) {
    fonts = fonts === undefined ? (typeof document !== 'undefined' ? document.fonts : null) : fonts;
    if (!fonts || !fonts.check) return;
    const f = fontStr(b, fs);
    try { if (!fonts.check(f)) fonts.load(f).catch(() => {}); } catch (e) { /* Schrift unbekannt: Rueckfallschrift */ }
  }

  /* ---------- Zeichnen ---------- */
  function setFont(x, b, fs, ls) {   // Reihenfolge wie vor Stufe 6: font, letterSpacing, textAlign, textBaseline
    x.font = fontStr(b, fs);
    try { x.letterSpacing = ls; } catch (e) { /* older engines */ }
    x.textAlign = 'center'; x.textBaseline = 'middle';
  }
  function drawLine(x, b, fs, ln, px, py) {
    if (b.outline > 0) { x.lineJoin = 'round'; x.lineWidth = b.outline * fs; x.strokeStyle = b.outlineColor; x.strokeText(ln, px, py); }
    x.fillStyle = b.color; x.fillText(ln, px, py);
  }

  function drawBlock(x, b0, W, H, fonts) {
    const b = norm(b0), fs = Math.max(4, b.size * H), lines = b.text.split('\n');
    ensureFont(b, fs, fonts);
    x.save(); x.translate(b.x * W, b.y * H); x.rotate(b.rot * Math.PI / 180);
    if (b.alpha < 1) x.globalAlpha = b.alpha;
    if (isFlat(b)) {   /* wie bisher (Aufrufe unveraendert, ausser Stauchen und Deckkraft) */
      if (b.squash !== 1) x.scale(b.squash, 1);
      setFont(x, b, fs, (b.spacing * fs) + 'px');
      const lh = fs * 1.02, y0 = -(lines.length - 1) * lh / 2;
      lines.forEach((ln, i) => drawLine(x, b, fs, ln, 0, y0 + i * lh));
      x.restore(); return;
    }
    setFont(x, b, fs, '0px');
    const lay = layout(b, W, H, c => x.measureText(c).width);   /* ohne Stauchen gemessen, layout rechnet sx selbst */
    const glyph = (it, ox, oy) => {
      x.save(); x.translate(it.x + ox, it.y + oy); x.rotate(it.rot); if (lay.sx !== 1) x.scale(lay.sx, 1);
      drawLine(x, b, fs, it.ch, 0, 0); x.restore();
    };
    if (lay.tiles) {
      try { x.letterSpacing = (b.spacing * fs) + 'px'; } catch (e) { /* older engines */ }
      const y0 = -(lines.length - 1) * lay.lh / 2;
      lay.tiles.forEach(t => {
        x.save(); x.translate(t.x, t.y); if (lay.sx !== 1) x.scale(lay.sx, 1);
        lines.forEach((ln, i) => drawLine(x, b, fs, ln, 0, y0 + i * lay.lh));
        x.restore();
      });
    } else {
      for (let j = lay.copies.length - 1; j >= 0; j--) {
        const cp = lay.copies[j]; x.save(); x.globalAlpha *= cp.alpha;
        lay.items.forEach(it => glyph(it, cp.dx, cp.dy));
        x.restore();
      }
    }
    x.restore();
  }

  /* Stufe 12 A2: ein Block darf eine eigene Maske "Wo?" haben (Feld mask wie bei Effekten, masks.js). Solche Bloecke zeichnet draw() nur auf Anforderung auf eine eigene Canvas
     (opts.part = 'main' | 'm0'..'m2'); die Maske selbst wendet engine.js textCompose an. Ohne mask-Feld bleibt alles wie vor Stufe 12. */
  const hasMask = b => isObj(b) && isObj(b.mask);
  /* Kennungen der Bloecke mit Maske: 'main' (Haupttext) und 'm<Index>' (weitere Bloecke); leer = alles wie bisher in einer Canvas */
  function parts(t) {
    const out = []; if (!t) return out;
    if (t.text && hasMask(t)) out.push('main');
    (Array.isArray(t.more) ? t.more : []).slice(0, MAX_MORE).forEach((m, i) => { if (m && m.on !== false && m.text && hasMask(m)) out.push('m' + i); });
    return out;
  }
  /* opts: { logo: Image | null, fonts: document.fonts-aehnlich | null, part: undefined (alles) | 'plain' (alles ohne Bloecke mit Maske, mit Logo) | Kennung aus parts() (nur dieser Block) } */
  function draw(x, t, W, H, opts) {
    opts = opts || {}; const logo = opts.logo, part = opts.part;
    const want = (b, id) => (!part ? true : part === 'plain' ? !hasMask(b) : part === id);
    if (logo && (!part || part === 'plain')) {
      const lw = t.logoScale * W, lh = lw * logo.naturalHeight / Math.max(1, logo.naturalWidth);
      x.drawImage(logo, t.logoX * W - lw / 2, t.logoY * H - lh / 2, lw, lh);
    }
    if (t.text && want(t, 'main')) drawBlock(x, t, W, H, opts.fonts);
    (Array.isArray(t.more) ? t.more : []).slice(0, MAX_MORE).forEach((m, i) => { if (m && m.on !== false && m.text && want(m, 'm' + i)) drawBlock(x, m, W, H, opts.fonts); });
  }

  /* Cache-Schluessel: alle Felder, die das Bild der Canvas bestimmen (mat gehoert nicht dazu) */
  function key(W, H, t, logoKey, fontsTick) {
    const f = b => { b = norm(b); return [b.text, b.font, b.weight, b.size, b.x, b.y, b.rot, b.spacing, b.color, b.outline, b.outlineColor, b.warp.type, b.warp.amt, b.warp.phase, b.stack.n, b.stack.dy, b.fill ? 1 : 0, b.squash, b.alpha].join('~'); };
    const more = (Array.isArray(t.more) ? t.more : []).slice(0, MAX_MORE).filter(m => m && m.on !== false && m.text).map(f).join('^');
    const ps = parts(t).join(',');   // welche Bloecke auf eigener Canvas liegen (nur mit Maske; sonst bleibt der Schluessel wie vor Stufe 12)
    return [W, H, t.text, t.font, t.weight, t.size, t.x, t.y, t.rot, t.spacing, t.color, t.outline, t.outlineColor, t.logoScale, t.logoX, t.logoY, logoKey, fontsTick,
      isFlat(t) && norm(t).squash === 1 && norm(t).alpha === 1 ? '' : f(t), more].join('|') + (ps ? '|P' + ps : '');
  }

  /* Material fuer die Text-Canvas: { mat, env, amt } oder null */
  function matOf(t) {
    const m = t && t.mat; if (!isObj(m) || !m.id || m.id === 'none') return null;
    return { mat: m.id, env: !m.env || m.env === 'auto' ? null : m.env, amt: num(m.amt, 1) };
  }

  const API = { DEF, MAX_MORE, norm, isFlat, layout, draw, drawBlock, key, matOf, ensureFont, parts, hasMask };

  /* ---------- Baukasten-Slot "Schrift" ---------- */
  /* Belegungen enthalten KEINEN Wortlaut und kein Logo (kit.js behaelt text, logo*). Sie setzen alle Verformungsfelder, damit nichts von der vorigen Belegung stehen bleibt. */
  const base = { on: true, after: false };
  const B = (o) => Object.assign({ warp: { type: 'none', amt: 0.5, phase: 0 }, stack: { n: 1, dy: 0.1 }, fill: false, squash: 1, alpha: 1, mat: { id: 'none', env: 'auto', amt: 1 }, more: [], outline: 0, spacing: 0, rot: 0 }, base, o);
  const PRESETS = [
    { id: 'chrom-titel', label: 'Chrom-Titel', patch: { text: B({ font: 'Peppermoth Display', weight: 900, size: 0.17, x: 0.5, y: 0.74, after: true, color: '#d8d8d8', warp: { type: 'bogen', amt: 0.3, phase: 0 }, spacing: 0.02, mat: { id: 'chrom', env: 'auto', amt: 1 } }) } },
    { id: 'echo-stapel', label: 'Echo-Stapel', patch: { text: B({ font: 'Peppermoth Display', weight: 900, size: 0.2, x: 0.5, y: 0.45, color: '#efeae0', stack: { n: 7, dy: 0.16 } }) } },
    { id: 'text-tapete', label: 'Text-Tapete', patch: { text: B({ font: 'Segoe UI', weight: 700, size: 0.055, x: 0.5, y: 0.5, rot: -12, color: '#ffffff', fill: true, spacing: 0.05, alpha: 0.2 }) } },
    { id: 'welle', label: 'Welle', patch: { text: B({ font: 'Peppermoth Display', weight: 900, size: 0.14, x: 0.5, y: 0.5, color: '#efeae0', warp: { type: 'welle', amt: 0.7, phase: 0 } }) } },
    { id: 'system-etikett', label: 'System-Etikett', patch: { text: B({ font: 'Peppermoth Mono', weight: 700, size: 0.032, x: 0.2, y: 0.94, after: true, color: '#efeae0', spacing: 0.08 }) } }
  ];
  const KIT = root.DotKit || (typeof require !== 'undefined' ? (() => { try { return require('./kit.js'); } catch (e) { return null; } })() : null);
  if (KIT && KIT.addPresets) KIT.addPresets('schrift', PRESETS.map(p => ({ id: p.id, label: p.label, patch: p.patch })));
  API.PRESETS = PRESETS;

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotTexts = API;
})(typeof self !== 'undefined' ? self : this);
