'use strict';
/* DOT LAB - Phase 5 F6: Druck. Reine Funktionen (Node-testbar): Masse in cm/dpi/Pixel, PNG-Dichte (pHYs), minimaler PDF-Schreiber.
   Keine DOM-/Canvas-Aufrufe; Bytes sind Uint8Array. */
(function (root) {
  /* i18n-done: keine sichtbaren Texte; die Treffer des Scanners sind PDF-Syntax (Operatoren, Objektnummern) */
  const CM_PER_IN = 2.54, PT_PER_IN = 72;
  const cmToPx = (cm, dpi) => Math.max(1, Math.round(cm / CM_PER_IN * dpi));
  const pxToCm = (px, dpi) => px / dpi * CM_PER_IN;
  const cmToPt = cm => cm / CM_PER_IN * PT_PER_IN;

  /* Druckgroesse aus Breite (cm), dpi und Bildseitenverhaeltnis. ref = [Breite, Hoehe] des Bildes (1x).
     Liefert Pixel, so wie der Renderer sie rechnet (Breite = round(cm/2,54*dpi); Hoehe = round(refH * k)), und k (Massstab gegenueber 1x). */
  function printSize(cmW, dpi, ref) {
    const pxW = cmToPx(cmW, dpi), k = pxW / ref[0], pxH = Math.max(1, Math.round(ref[1] * k));
    return { k, pxW, pxH, cmW, cmH: cmW * ref[1] / ref[0] };
  }

  /* ---- CRC32 und PNG ---- */
  let CRC_T = null;
  function crc32(b, from, to) {
    if (!CRC_T) { CRC_T = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC_T[n] = c >>> 0; } }
    let c = 0xFFFFFFFF; from = from || 0; to = to == null ? b.length : to;
    for (let i = from; i < to; i++) c = CRC_T[(c ^ b[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  const ppm = dpi => Math.round(dpi / 0.0254);
  function pHYsChunk(dpi) {
    const c = new Uint8Array(21), v = new DataView(c.buffer), p = ppm(dpi);
    v.setUint32(0, 9); c.set([0x70, 0x48, 0x59, 0x73], 4);   // Laenge 9, "pHYs"
    v.setUint32(8, p); v.setUint32(12, p); c[16] = 1;          // Pixel pro Meter x, y; Einheit Meter
    v.setUint32(17, crc32(c, 4, 17));
    return c;
  }
  /* Setzt die Dichte in ein PNG: ein vorhandenes pHYs wird ersetzt, das neue steht vor dem ersten IDAT. */
  function pngSetDpi(png, dpi) {
    const sig = [137, 80, 78, 71, 13, 10, 26, 10];
    for (let i = 0; i < 8; i++) if (png[i] !== sig[i]) throw new Error('Kein PNG');
    const v = new DataView(png.buffer, png.byteOffset, png.byteLength), parts = [png.subarray(0, 8)];
    let pos = 8, done = false;
    while (pos + 12 <= png.length) {
      const len = v.getUint32(pos), type = String.fromCharCode(png[pos + 4], png[pos + 5], png[pos + 6], png[pos + 7]), end = pos + 12 + len;
      if (type === 'pHYs') { pos = end; continue; }
      if (type === 'IDAT' && !done) { parts.push(pHYsChunk(dpi)); done = true; }
      parts.push(png.subarray(pos, end)); pos = end;
    }
    if (!done) throw new Error('PNG ohne Bilddaten');
    return concat(parts);
  }
  /* JPEG: Dichte im JFIF-Kopf (APP0) setzen; ohne JFIF-Kopf bleibt die Datei unveraendert. */
  function jpegSetDpi(jpg, dpi) {
    const ok = jpg[0] === 0xFF && jpg[1] === 0xD8 && jpg[2] === 0xFF && jpg[3] === 0xE0 && jpg[6] === 0x4A && jpg[7] === 0x46 && jpg[8] === 0x49 && jpg[9] === 0x46;
    if (!ok) return jpg;
    const o = jpg.slice(), d = Math.min(65535, Math.round(dpi));
    o[13] = 1; o[14] = d >> 8; o[15] = d & 255; o[16] = d >> 8; o[17] = d & 255;
    return o;
  }
  function concat(parts) {
    let n = 0; parts.forEach(p => { n += p.length; });
    const o = new Uint8Array(n); let q = 0; parts.forEach(p => { o.set(p, q); q += p.length; }); return o;
  }

  /* ---- PDF: eine Seite, ein JPEG-Bild ---- */
  const num = x => { const s = (Math.round(x * 100) / 100).toFixed(2); return s.replace(/\.?0+$/, '') || '0'; };
  const latin1 = s => { const o = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i) & 255; return o; };
  /* jpeg: Uint8Array einer JPEG-Datei (Graustufen/RGB laut gray). wPt/hPt: Seitengroesse in Punkt (1 pt = 1/72 Zoll). */
  function pdfFromJpeg(jpeg, pxW, pxH, wPt, hPt, opt) {
    opt = opt || {};
    const cs = opt.gray ? '/DeviceGray' : '/DeviceRGB', content = 'q ' + num(wPt) + ' 0 0 ' + num(hPt) + ' 0 0 cm /Im0 Do Q';
    const objs = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + num(wPt) + ' ' + num(hPt) + '] /Resources << /XObject << /Im0 4 0 R >> /ProcSet [/PDF /ImageC] >> /Contents 5 0 R >>',
      null,
      '<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream'
    ];
    const out = [latin1('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n')], off = [];
    let len = out[0].length;
    const push = b => { out.push(b); len += b.length; };
    objs.forEach((o, i) => {
      off.push(len);
      if (o === null) {
        push(latin1('4 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + pxW + ' /Height ' + pxH + ' /ColorSpace ' + cs + ' /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpeg.length + ' >>\nstream\n'));
        push(jpeg); push(latin1('\nendstream\nendobj\n'));
      } else push(latin1((i + 1) + ' 0 obj\n' + o + '\nendobj\n'));
    });
    const xref = len, pad = n => String(n).padStart(10, '0');
    let t = 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n';
    off.forEach(o => { t += pad(o) + ' 00000 n \n'; });
    t += 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R /Info << /Producer (Peppermoth) >> >>\nstartxref\n' + xref + '\n%%EOF\n';
    push(latin1(t));
    return concat(out);
  }

  const API = { CM_PER_IN, cmToPx, pxToCm, cmToPt, printSize, crc32, ppm, pHYsChunk, pngSetDpi, jpegSetDpi, pdfFromJpeg, concat };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.DotPrint = API;
})(typeof window !== 'undefined' ? window : globalThis);
