/* DOT LAB - tiny animated GIF89a encoder (global palette, LZW) */
(function (root) {
  'use strict';
  function lzw(ind, minCode, out) {
    const clear = 1 << minCode, eoi = clear + 1;
    let size = minCode + 1, next = eoi + 1, buf = 0, cnt = 0;
    const dict = new Map(), bytes = [];
    const emit = c => { buf |= c << cnt; cnt += size; while (cnt >= 8) { bytes.push(buf & 255); buf >>>= 8; cnt -= 8; } };
    emit(clear);
    let prefix = ind[0];
    for (let i = 1; i < ind.length; i++) {
      const k = ind[i], key = prefix * 4096 + k, v = dict.get(key);
      if (v !== undefined) { prefix = v; continue; }
      emit(prefix);
      if (next === 4096) { emit(clear); dict.clear(); next = eoi + 1; size = minCode + 1; }
      else { if (next >= (1 << size)) size++; dict.set(key, next++); }
      prefix = k;
    }
    emit(prefix); emit(eoi);
    if (cnt > 0) bytes.push(buf & 255);
    out.push(minCode);
    for (let i = 0; i < bytes.length; i += 255) { const n = Math.min(255, bytes.length - i); out.push(n); for (let j = 0; j < n; j++) out.push(bytes[i + j]); }
    out.push(0);
  }
  // frames: array of Uint8Array index maps (w*h), palette: [[r,g,b],...] (<=256), delay in 1/100 s (Zahl oder Liste je Bild).
  // Stufe 12 D: opts.palettes (Liste je Bild, null = globale Palette) gibt einzelnen Bildern eine eigene lokale Farbtabelle (Showreel: je Look eine).
  const bitsFor = n => { let b = 1; while ((1 << b) < Math.max(2, n)) b++; return b; };
  function encode(w, h, frames, palette, delay, opts) {
    const locals = opts && opts.palettes, allLocal = !!locals && frames.every((f, i) => locals[i]);
    const bits = bitsFor(palette.length), tsize = 1 << bits, out = [];
    const str = s => { for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i)); };
    const u16 = v => { out.push(v & 255, (v >> 8) & 255); };
    const table = (pal, n) => { for (let i = 0; i < n; i++) { const c = pal[i] || [0, 0, 0]; out.push(c[0], c[1], c[2]); } };
    str('GIF89a'); u16(w); u16(h); out.push(allLocal ? 0x70 : (0x80 | 0x70 | (bits - 1)), 0, 0);
    if (!allLocal) table(palette, tsize);
    out.push(0x21, 0xff, 0x0b); str('NETSCAPE2.0'); out.push(3, 1, 0, 0, 0);
    frames.forEach((f, i) => {
      const d = Array.isArray(delay) ? delay[i] : delay, lp = locals && locals[i], lb = lp ? bitsFor(lp.length) : 0;
      out.push(0x21, 0xf9, 4, 0x04); u16(d); out.push(0, 0);
      out.push(0x2c); u16(0); u16(0); u16(w); u16(h);
      if (lp) { out.push(0x80 | (lb - 1)); table(lp, 1 << lb); } else out.push(0);
      lzw(f, Math.max(2, lp ? lb : bits), out);
    });
    out.push(0x3b);
    return new Uint8Array(out);
  }
  root.DotGif = { encode };
})(typeof self !== 'undefined' ? self : this);
