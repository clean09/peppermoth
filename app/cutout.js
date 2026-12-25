/* DotCutout – Ausschneiden (Stufe 8 A2). Schmale Hülle: Vorbereitung, open().
   Der Editor selbst steht in cutedit.js (angedockt über der Vorschau), die Verfahren in cutops.js.
   API: DotCutout.open({src,w,h,name,actions,mask,dock,styled,okLabel}) -> Promise<null | {action, mask:{data,w,h}|null, canvas?}>
     dock    Element, über dem der Editor sitzt (die Vorschau-Fläche); ohne dock: Vollbild
     styled  {snap(): Canvas der Vorschau mit Stil, toFrame(nx,ny): Bildpunkt (0..1, y nach unten) -> Pixel in snap()} für die Ansicht "Mit Stil"
     actions Liste [id,Beschriftung] für "Weitere …" (Einbrenn-Wege); der Hauptknopf liefert action 'ok' nur mit Maske
   Reine Masken-Funktionen (ohne DOM testbar): DotCutout._ops */
(function (root) {
  'use strict';

  /* bilineare Skalierung (Pixelmitten) */
  function resizeMask(src, sw, sh, dw, dh) {
    var out = new Uint8Array(dw * dh);
    if (sw === dw && sh === dh) { out.set(src); return out; }
    var xs = new Int32Array(dw), xf = new Float32Array(dw), x, y;
    var fx = sw / dw, fy = sh / dh;
    for (x = 0; x < dw; x++) {
      var u = (x + 0.5) * fx - 0.5; if (u < 0) u = 0; if (u > sw - 1) u = sw - 1;
      var iu = Math.floor(u); if (iu > sw - 2) iu = Math.max(0, sw - 2);
      xs[x] = iu; xf[x] = sw > 1 ? u - iu : 0;
    }
    for (y = 0; y < dh; y++) {
      var v = (y + 0.5) * fy - 0.5; if (v < 0) v = 0; if (v > sh - 1) v = sh - 1;
      var iv = Math.floor(v); if (iv > sh - 2) iv = Math.max(0, sh - 2);
      var tv = sh > 1 ? v - iv : 0, r0 = iv * sw, r1 = (sh > 1 ? iv + 1 : iv) * sw, o = y * dw;
      for (x = 0; x < dw; x++) {
        var i0 = xs[x], i1 = sw > 1 ? i0 + 1 : i0, tu = xf[x];
        var top = src[r0 + i0] + (src[r0 + i1] - src[r0 + i0]) * tu;
        var bot = src[r1 + i0] + (src[r1 + i1] - src[r1 + i0]) * tu;
        out[o + x] = top + (bot - top) * tv + 0.5;
      }
    }
    return out;
  }

  /* Anteil (0..1) der Pixel >= 128 */
  function coverage(mask) {
    var c = 0;
    for (var i = 0; i < mask.length; i++) if (mask[i] >= 128) c++;
    return mask.length ? c / mask.length : 0;
  }

  /* runder Pinselstempel in die Maske, gibt betroffenes Rechteck zurück */
  function stamp(mask, w, h, cx, cy, r, hard, erase) {
    var ri = Math.min(r * hard, r - 1); if (ri < 0) ri = 0;
    var span = r - ri;
    var x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(w - 1, Math.ceil(cx + r));
    var y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(h - 1, Math.ceil(cy + r));
    for (var y = y0; y <= y1; y++) {
      var dy = y + 0.5 - cy, row = y * w;
      for (var x = x0; x <= x1; x++) {
        var dx = x + 0.5 - cx, d = Math.sqrt(dx * dx + dy * dy);
        if (d >= r) continue;
        var a = d <= ri ? 1 : (r - d) / span;
        if (a < 1) a = a * a * (3 - 2 * a);
        var v = (a * 255 + 0.5) | 0, i = row + x;
        if (erase) { if (mask[i] > 255 - v) mask[i] = 255 - v; }
        else if (mask[i] < v) mask[i] = v;
      }
    }
    return [x0, y0, x1 + 1, y1 + 1];
  }

  var ops = { resizeMask: resizeMask, coverage: coverage, stamp: stamp };

  /* ================= Editor öffnen ================= */

  var active = null;

  function open(opts) {
    opts = opts || {};
    if (active) active(null, true);
    return new Promise(function (resolve, reject) {
      try { root.DotCutEdit.build(opts, resolve, function (fn) { active = fn; }); } catch (e) {
        active = null;
        Array.prototype.slice.call(document.querySelectorAll('.co-root')).forEach(function (n) { n.remove(); });
        reject(e);
      }
    });
  }

  root.DotCutout = { open: open, _ops: ops };
})(window);
