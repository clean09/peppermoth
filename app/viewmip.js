/* viewmip.js - Vorschau unter 100 % Zoom ohne Moiré (Stufe 13, U8).
   Das Raster der Vorschau ist so fein, dass die Browser-Verkleinerung (Bilinear) bei 25-99 % ein Schachbrett zeigt.
   Loesung: nach jedem Bild der Buehne wird das Ergebnis ueber eine Zwischenflaeche (Halbieren mit Flaechenmittel,
   zuletzt ein Schritt unter Faktor 2) auf die Zielgroesse in Bildschirmpixeln verkleinert und als zweite Flaeche
   ueber die Hauptflaeche gelegt. Ab 100 % bleibt alles wie bisher (pixelgenau, Zwischenflaeche ausgeblendet).
   Export und Render-Ergebnis bleiben unberuehrt: es wird nur die Anzeige ersetzt.
   DotViewMip.attach(outCanvas, viewportEl)  - einmalig
   DotViewMip.after(z)                       - direkt nach eng.render(...toScreen) aufrufen (gleicher Aufruf, Puffer ist noch lesbar)
   DotViewMip.active(z)                      - braucht die Ansicht bei diesem Zoom die Zwischenflaeche?
   DotViewMip.plan(srcW, srcH, tw, th)       - reine Rechnung: Halbierungsschritte [{w,h}...] bis zur Zielgroesse (getestet) */
(function (root) {
  'use strict';
  const M = {};
  let out = null, vp = null, mip = null, mctx = null, tmpA = null, tmpB = null, lastZ = 0;
  /* Schritte: halbieren, solange die naechste Haelfte noch >= Ziel ist; dann ein letzter Schritt (Faktor < 2) auf das Ziel */
  M.plan = function (sw, sh, tw, th) {
    const steps = []; let w = sw, h = sh;
    while (Math.ceil(w / 2) >= tw && Math.ceil(h / 2) >= th && w > 1 && h > 1) { w = Math.ceil(w / 2); h = Math.ceil(h / 2); steps.push({ w, h }); }
    if (w !== tw || h !== th) steps.push({ w: tw, h: th });
    return steps;
  };
  M.active = z => z < 0.995;
  const mk = () => { const c = document.createElement('canvas'); return c; };
  M.attach = function (outEl, vpEl) {
    out = outEl; vp = vpEl;
    mip = mk(); mip.id = 'outMip'; mip.setAttribute('aria-hidden', 'true');
    mctx = mip.getContext('2d', { alpha: false });
    tmpA = mk(); tmpB = mk();
    vp.insertBefore(mip, out.nextSibling);
    mip.style.display = 'none';
  };
  /* Exaktes Flaechenmittel (Kastenfilter mit Bruchteilen) von RGBA nach RGBA; reine Rechnung, getestet.
     sw x sh -> tw x th, jeder Zielpunkt mittelt genau das Rechteck, das er im Quellbild bedeckt. */
  let f32 = null;
  M.box = function (src, sw, sh, tw, th) {
    const out = new Uint8ClampedArray(tw * th * 4), sx = sw / tw, sy = sh / th;
    if (!f32 || f32.length < sh * tw * 3) f32 = new Float32Array(sh * tw * 3);
    const tmp = f32;
    for (let y = 0; y < sh; y++) {   /* waagerecht */
      const row = y * sw * 4, o = y * tw * 3;
      for (let x = 0; x < tw; x++) {
        const x0 = x * sx, x1 = (x + 1) * sx, i0 = Math.floor(x0), i1 = Math.min(sw, Math.ceil(x1));
        let r = 0, g = 0, b = 0;
        for (let i = i0; i < i1; i++) { const w = Math.min(i + 1, x1) - Math.max(i, x0), p = row + i * 4; r += src[p] * w; g += src[p + 1] * w; b += src[p + 2] * w; }
        const q = o + x * 3; tmp[q] = r / sx; tmp[q + 1] = g / sx; tmp[q + 2] = b / sx;
      }
    }
    const acc = new Float32Array(tw * 3), n3 = tw * 3;
    for (let y = 0; y < th; y++) {   /* senkrecht */
      const y0 = y * sy, y1 = (y + 1) * sy, j0 = Math.floor(y0), j1 = Math.min(sh, Math.ceil(y1));
      acc.fill(0);
      for (let j = j0; j < j1; j++) { const w = Math.min(j + 1, y1) - Math.max(j, y0), o = j * n3; for (let k = 0; k < n3; k++) acc[k] += tmp[o + k] * w; }
      const q = y * tw * 4;
      for (let x = 0; x < tw; x++) { out[q + x * 4] = acc[x * 3] / sy + 0.5; out[q + x * 4 + 1] = acc[x * 3 + 1] / sy + 0.5; out[q + x * 4 + 2] = acc[x * 3 + 2] / sy + 0.5; out[q + x * 4 + 3] = 255; }
    }
    return out;
  };
  M.after = function (z) {
    if (!mip || !out) return;
    if (!M.active(z) || !out.width || !out.height) { if (mip.style.display !== 'none') mip.style.display = 'none'; lastZ = z; return; }
    const cw = parseFloat(out.style.width) || out.width, ch = parseFloat(out.style.height) || out.height;   /* Groesse der Vorschau in Bildpunkten */
    const tw = Math.max(1, Math.ceil(cw * z - 1e-6)), th = Math.max(1, Math.ceil(ch * z - 1e-6));   /* aufrunden: die Flaeche deckt die Buehne ganz, nichts scheint am Rand durch */
    const steps = M.plan(out.width, out.height, tw, th);
    let src = out, a = tmpA, b = tmpB;
    /* Halbieren (jeder Schritt mittelt genau 2 x 2 Punkte), zuletzt ein exaktes Flaechenmittel auf die Zielgroesse */
    for (let i = 0; i < steps.length - 1; i++) {
      const st = steps[i];
      if (a.width !== st.w || a.height !== st.h) { a.width = st.w; a.height = st.h; }
      const c = a.getContext('2d', { alpha: false }); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'low';
      c.drawImage(src, 0, 0, src.width, src.height, 0, 0, st.w, st.h);
      src = a; const t = a; a = b; b = t;
    }
    if (mip.width !== tw || mip.height !== th) { mip.width = tw; mip.height = th; }
    try {
      const sc = steps.length > 1 ? src : tmpA;   /* WebGL-Flaeche in eine 2D-Flaeche kopieren, dann Punkte lesen */
      if (steps.length <= 1) { if (tmpA.width !== out.width || tmpA.height !== out.height) { tmpA.width = out.width; tmpA.height = out.height; } tmpA.getContext('2d', { alpha: false, willReadFrequently: true }).drawImage(out, 0, 0); }
      const sctx = sc.getContext('2d', { alpha: false, willReadFrequently: true }), id = sctx.getImageData(0, 0, sc.width, sc.height);
      const res = M.box(id.data, sc.width, sc.height, tw, th);
      mctx.putImageData(new ImageData(res, tw, th), 0, 0);
    } catch (e) {   /* Notloesung: Browser-Verkleinerung */
      mctx.imageSmoothingEnabled = true; mctx.imageSmoothingQuality = 'high'; mctx.drawImage(src, 0, 0, src.width, src.height, 0, 0, tw, th);
    }
    /* auf dem Bildschirm genau tw x th Pixel: CSS-Groesse vor der Skalierung der Buehne */
    mip.style.width = (tw / z) + 'px'; mip.style.height = (th / z) + 'px';
    mip.style.display = 'block'; lastZ = z;
  };
  M.lastZoom = () => lastZ;
  root.DotViewMip = M;
  if (typeof module !== 'undefined' && module.exports) module.exports = M;
})(typeof window !== 'undefined' ? window : globalThis);
