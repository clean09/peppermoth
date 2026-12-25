/* DOT LAB - media: decoders (HDR/EXR/PFM/TIFF/TGA/PNM/QOI, animated images), seamless clips, auto-loop, .cube LUTs */
(function (root) {
  'use strict';
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B2: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);   /* i18n-done */
  const M = {};
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const extOf = n => ((/\.([^.]+)$/.exec(n || '') || [])[1] || '').toLowerCase();
  M.extOf = extOf;

  M.VIDEO_EXT = /^(mp4|m4v|mov|qt|webm|mkv|ogv|avi|wmv|flv|f4v|mpg|mpeg|m2v|m2ts|mts|ts|3gp|3g2|mxf|vob|asf|divx|y4m|hevc|h264|h265|ivf)$/;
  M.NATIVE_IMG = /^(jpe?g|jfif|pjpeg|pjp|png|apng|gif|webp|avif|bmp|ico|cur|svg)$/;
  M.JS_IMG = /^(hdr|pic|rgbe|exr|pfm|tiff?|tga|icb|vda|vst|pnm|ppm|pgm|pbm|pam|qoi)$/;
  M.HOST_IMG = /^(heic|heif|hif|jxl|jxr|wdp|hdp|psd|psb|dds|dng|cr2|cr3|crw|nef|nrw|arw|srf|sr2|orf|rw2|raf|pef|srw|x3f|3fr|erf|kdc|mos|mrw|iiq|j2k|jp2|jpx|jpf|sgi|rgb|ras|sun|pcx|xbm|xpm|fits|fit|webm)$/;
  M.ACCEPT = 'image/*,video/*,.hdr,.pic,.exr,.pfm,.tif,.tiff,.tga,.ppm,.pgm,.pbm,.pnm,.pam,.qoi,.heic,.heif,.hif,.avif,.jxl,.jxr,.wdp,.psd,.dds,.dng,.cr2,.cr3,.nef,.arw,.orf,.rw2,.raf,.pef,.srw,.j2k,.jp2,.mkv,.avi,.wmv,.flv,.mpg,.mpeg,.m2ts,.mts,.ts,.3gp,.mxf,.vob,.ogv,.mov,.m4v,.y4m';
  M.isVideoFile = f => (f.type || '').startsWith('video/') || M.VIDEO_EXT.test(extOf(f.name));
  M.host = null; // set by the app when running inside the desktop host: async (file, opts) => { ok, url, kind, info }

  /* ---------------- float helpers ---------------- */
  const _f = new Float32Array(1), _i = new Int32Array(_f.buffer);
  function half(h) {
    const s = (h & 0x8000) >> 15, e = (h & 0x7c00) >> 10, f = h & 0x03ff;
    if (e === 0) return (s ? -1 : 1) * Math.pow(2, -14) * (f / 1024);
    if (e === 31) return f ? NaN : (s ? -Infinity : Infinity);
    return (s ? -1 : 1) * Math.pow(2, e - 15) * (1 + f / 1024);
  }
  M.half = half;
  const HALF = new Float32Array(65536); for (let i = 0; i < 65536; i++) HALF[i] = half(i);
  void _i;

  // quick global tonemap for previews / thumbnails (linear float RGBA -> sRGB canvas)
  const srgbEnc = x => (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055);
  function autoExposure(fl) {
    const d = fl.data, n = fl.w * fl.h, step = Math.max(1, Math.floor(n / 40000));
    let s = 0, c = 0;
    for (let i = 0; i < n; i += step) { const j = i * 4, l = 0.2126 * d[j] + 0.7152 * d[j + 1] + 0.0722 * d[j + 2]; if (l > 0 && isFinite(l)) { s += Math.log(l + 1e-6); c++; } }
    const avg = c ? Math.exp(s / c) : 0.18;
    return clamp(Math.log2(0.18 / Math.max(1e-5, avg)), -10, 10);
  }
  M.autoExposure = autoExposure;
  function previewCanvas(fl, ev, display) {
    const maxS = 1024, sc = Math.min(1, maxS / Math.max(fl.w, fl.h)), w = Math.max(1, Math.round(fl.w * sc)), h = Math.max(1, Math.round(fl.h * sc));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'), im = x.createImageData(w, h), o = im.data, d = fl.data, g = Math.pow(2, ev);
    for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
      const si = (Math.min(fl.h - 1, Math.floor(y / sc)) * fl.w + Math.min(fl.w - 1, Math.floor(xx / sc))) * 4, oi = (y * w + xx) * 4;
      for (let k = 0; k < 3; k++) { let v = Math.max(0, d[si + k] * g); if (display) { o[oi + k] = Math.round(clamp(v, 0, 1) * 255); continue; } v = v * (2.51 * v + 0.03) / (v * (2.43 * v + 0.59) + 0.14); o[oi + k] = Math.round(clamp(srgbEnc(v), 0, 1) * 255); }
      o[oi + 3] = Math.round(clamp(isFinite(d[si + 3]) ? d[si + 3] : 1, 0, 1) * 255);
    }
    x.putImageData(im, 0, 0); return c;
  }
  M.previewCanvas = previewCanvas;
  function rgbaCanvas(u8, w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(u8.buffer, u8.byteOffset, w * h * 4), w, h), 0, 0); return c; }

  /* ---------------- Radiance HDR (RGBE) ---------------- */
  function decodeHDR(buf) {
    const b = new Uint8Array(buf); let p = 0;
    const line = () => { let s = ''; while (p < b.length && b[p] !== 10) s += String.fromCharCode(b[p++]); p++; return s; };
    const magic = line(); if (!/^#\?(RADIANCE|RGBE)/.test(magic)) throw new Error('Keine Radiance-HDR-Datei');
    let l; while ((l = line()) !== '') { if (p >= b.length) throw new Error('HDR-Kopfzeile defekt'); }
    const res = line(), m = /([-+])Y\s+(\d+)\s+([-+])X\s+(\d+)/.exec(res); if (!m) throw new Error('HDR-Auflösung unbekannt');
    const h = +m[2], w = +m[4], flipY = m[1] === '+', out = new Float32Array(w * h * 4), sl = new Uint8Array(w * 4);
    for (let y = 0; y < h; y++) {
      if (w >= 8 && w < 32768 && b[p] === 2 && b[p + 1] === 2 && !(b[p + 2] & 0x80)) {
        p += 4;
        for (let c = 0; c < 4; c++) {
          let x = 0;
          while (x < w) { let n = b[p++]; if (n > 128) { n -= 128; const v = b[p++]; while (n--) sl[(x++) * 4 + c] = v; } else { while (n--) sl[(x++) * 4 + c] = b[p++]; } }
        }
      } else { for (let x = 0; x < w; x++) { sl[x * 4] = b[p++]; sl[x * 4 + 1] = b[p++]; sl[x * 4 + 2] = b[p++]; sl[x * 4 + 3] = b[p++]; } }
      const yy = flipY ? h - 1 - y : y;
      for (let x = 0; x < w; x++) {
        const e = sl[x * 4 + 3], o = (yy * w + x) * 4;
        if (e) { const f = Math.pow(2, e - 136); out[o] = sl[x * 4] * f; out[o + 1] = sl[x * 4 + 1] * f; out[o + 2] = sl[x * 4 + 2] * f; }
        out[o + 3] = 1;
      }
    }
    return { w, h, data: out, info: tr('Radiance HDR · 32-Bit-Gleitkomma (RGBE)') };
  }

  /* ---------------- PFM ---------------- */
  function decodePFM(buf) {
    const b = new Uint8Array(buf); let p = 0;
    const tok = () => { while (b[p] === 32 || b[p] === 10 || b[p] === 13 || b[p] === 9) p++; let s = ''; while (p < b.length && !(b[p] === 32 || b[p] === 10 || b[p] === 13 || b[p] === 9)) s += String.fromCharCode(b[p++]); return s; };
    const t = tok(), w = +tok(), h = +tok(), sc = +tok(); p++;
    const ch = t === 'PF' ? 3 : t === 'Pf' ? 1 : 0; if (!ch) throw new Error('Keine PFM-Datei');
    const dv = new DataView(buf, p), le = sc < 0, out = new Float32Array(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const si = ((y * w + x) * ch) * 4, o = ((h - 1 - y) * w + x) * 4;
      for (let c = 0; c < 3; c++) out[o + c] = dv.getFloat32(si + (ch === 3 ? c : 0) * 4, le);
      out[o + 3] = 1;
    }
    return { w, h, data: out, info: tr('Portable FloatMap · 32-Bit-Gleitkomma') };
  }

  /* ---------------- zlib / deflate via DecompressionStream ---------------- */
  async function inflate(u8, raw) {
    const ds = new DecompressionStream(raw ? 'deflate-raw' : 'deflate');
    const r = new Response(new Blob([u8]).stream().pipeThrough(ds));
    return new Uint8Array(await r.arrayBuffer());
  }

  /* ---------------- OpenEXR (NONE / RLE / ZIPS / ZIP; half, float, uint) ---------------- */
  async function decodeEXR(buf) {
    const dv = new DataView(buf), b = new Uint8Array(buf);
    if (dv.getUint32(0, true) !== 20000630) throw new Error('Keine OpenEXR-Datei');
    const flags = dv.getUint32(4, true);
    if (flags & 0x200) throw new Error('Gekachelte EXR-Datei');
    if (flags & 0x1000) throw new Error('Multipart-EXR');
    let p = 8; const str = () => { let s = ''; while (b[p]) s += String.fromCharCode(b[p++]); p++; return s; };
    const hdr = {};
    for (;;) {
      const name = str(); if (!name) break;
      const type = str(), size = dv.getUint32(p, true); p += 4; const s = p;
      if (type === 'chlist') {
        const ch = []; let q = s;
        while (b[q]) { let n = ''; while (b[q]) n += String.fromCharCode(b[q++]); q++; ch.push({ name: n, type: dv.getInt32(q, true), xs: dv.getInt32(q + 8, true), ys: dv.getInt32(q + 12, true) }); q += 16; }
        hdr[name] = ch;
      } else if (type === 'compression') hdr[name] = b[s];
      else if (type === 'box2i') hdr[name] = [dv.getInt32(s, true), dv.getInt32(s + 4, true), dv.getInt32(s + 8, true), dv.getInt32(s + 12, true)];
      else if (type === 'lineOrder') hdr[name] = b[s];
      p = s + size;
    }
    const comp = hdr.compression, LPB = { 0: 1, 1: 1, 2: 1, 3: 16 }[comp];
    if (LPB == null) { const nm = ['NONE', 'RLE', 'ZIPS', 'ZIP', 'PIZ', 'PXR24', 'B44', 'B44A', 'DWAA', 'DWAB'][comp] || comp; const e = new Error(tr('EXR-Kompression {name} wird im Browser nicht dekodiert', { name: nm })); e.host = true; throw e; }
    const dw = hdr.dataWindow, w = dw[2] - dw[0] + 1, h = dw[3] - dw[1] + 1;
    const chans = hdr.channels.slice().sort((a, c) => (a.name < c.name ? -1 : a.name > c.name ? 1 : 0));
    const bytesOf = t => (t === 1 ? 2 : 4);
    const lineBytes = chans.reduce((a, c) => a + w * bytesOf(c.type), 0);
    const nChunks = Math.ceil(h / LPB), offs = [];
    for (let i = 0; i < nChunks; i++) offs.push(Number(dv.getBigUint64(p + i * 8, true)));
    const out = new Float32Array(w * h * 4);
    const find = n => chans.findIndex(c => c.name === n || c.name.endsWith('.' + n));
    const iR = find('R'), iG = find('G'), iB = find('B'), iA = find('A'), iY = find('Y');
    const undo = async (raw, expect) => {
      let t;
      if (comp === 1) { // RLE
        t = new Uint8Array(expect); let ip = 0, op = 0;
        while (ip < raw.length && op < expect) { const c = (raw[ip] << 24) >> 24; ip++; if (c < 0) { let n = -c; while (n--) t[op++] = raw[ip++]; } else { let n = c + 1; const v = raw[ip++]; while (n--) t[op++] = v; } }
      } else t = await inflate(raw);
      for (let i = 1; i < t.length; i++) t[i] = (t[i - 1] + t[i] - 128) & 255;
      const o = new Uint8Array(t.length), half2 = (t.length + 1) >> 1;
      for (let i = 0, a = 0, c = half2; i < t.length; i += 2) { o[i] = t[a++]; if (i + 1 < t.length) o[i + 1] = t[c++]; }
      return o;
    };
    const jobs = offs.map(async off => {
      const y0 = dv.getInt32(off, true) - dw[1], size = dv.getInt32(off + 4, true);
      const lines = Math.min(LPB, h - y0), expect = lines * lineBytes;
      let data = b.subarray(off + 8, off + 8 + size);
      if (comp !== 0 && size < expect) data = await undo(data, expect);
      const ddv = new DataView(data.buffer, data.byteOffset, data.byteLength);
      let q = 0;
      for (let ly = 0; ly < lines; ly++) {
        const y = y0 + ly, row = (h - 1 - y) * w; // store bottom-up like GL
        chans.forEach((c, ci) => {
          const bs = bytesOf(c.type), slot = ci === iR ? 0 : ci === iG ? 1 : ci === iB ? 2 : ci === iA ? 3 : ci === iY ? 4 : -1;
          if (slot >= 0) for (let x = 0; x < w; x++) {
            const v = c.type === 1 ? HALF[ddv.getUint16(q + x * 2, true)] : c.type === 2 ? ddv.getFloat32(q + x * 4, true) : ddv.getUint32(q + x * 4, true) / 4294967295;
            const o = (row + x) * 4;
            if (slot === 4) { out[o] = out[o + 1] = out[o + 2] = v; } else out[o + slot] = v;
          }
          q += w * bs;
        });
      }
    });
    await Promise.all(jobs);
    if (iA < 0) for (let i = 3; i < out.length; i += 4) out[i] = 1;
    const types = [...new Set(chans.map(c => ['uint', 'half', 'float'][c.type]))].join('/');
    return { w, h, data: out, info: 'OpenEXR · ' + types + ' · ' + [tr('unkomprimiert'), 'RLE', 'ZIPS', 'ZIP'][comp], bottomUp: true };
  }

  /* ---------------- TIFF (none / LZW / deflate / packbits; 1-32 bit, uint/float, strips & tiles) ---------------- */
  function lzwTIFF(src, expect) {
    const out = new Uint8Array(expect); let op = 0, bitPos = 0;
    const dict = []; let codeLen = 9, prev = null;
    const read = () => { let v = 0; for (let i = 0; i < codeLen; i++) { const by = src[(bitPos >> 3)]; v = (v << 1) | ((by >> (7 - (bitPos & 7))) & 1); bitPos++; } return v; };
    const reset = () => { dict.length = 258; for (let i = 0; i < 256; i++) dict[i] = [i]; codeLen = 9; prev = null; };
    reset();
    while ((bitPos >> 3) < src.length && op < expect) {
      const code = read();
      if (code === 257) break;
      if (code === 256) { reset(); continue; }
      let entry;
      if (code < dict.length) entry = dict[code]; else if (prev) entry = prev.concat([prev[0]]); else break;
      for (let i = 0; i < entry.length && op < expect; i++) out[op++] = entry[i];
      if (prev) dict.push(prev.concat([entry[0]]));
      prev = entry;
      if (dict.length + 1 >= (1 << codeLen) && codeLen < 12) codeLen++;
    }
    return out;
  }
  function packbits(src, expect) { const out = new Uint8Array(expect); let ip = 0, op = 0; while (ip < src.length && op < expect) { const n = (src[ip++] << 24) >> 24; if (n >= 0) { for (let i = 0; i <= n; i++) out[op++] = src[ip++]; } else if (n !== -128) { const v = src[ip++]; for (let i = 0; i < 1 - n; i++) out[op++] = v; } } return out; }
  async function decodeTIFF(buf) {
    const dv = new DataView(buf), b = new Uint8Array(buf);
    const le = dv.getUint16(0) === 0x4949; if (!le && dv.getUint16(0) !== 0x4d4d) throw new Error('Keine TIFF-Datei');
    if (dv.getUint16(2, le) !== 42) { const e = new Error('BigTIFF'); e.host = true; throw e; }
    const ifd = dv.getUint32(4, le), n = dv.getUint16(ifd, le), T = {};
    const SZ = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 16: 8 };
    for (let i = 0; i < n; i++) {
      const e = ifd + 2 + i * 12, tag = dv.getUint16(e, le), type = dv.getUint16(e + 2, le), cnt = dv.getUint32(e + 4, le), sz = (SZ[type] || 1) * cnt;
      const at = sz <= 4 ? e + 8 : dv.getUint32(e + 8, le), vals = [];
      for (let k = 0; k < Math.min(cnt, 1 << 20); k++) {
        if (type === 3 || type === 8) vals.push(dv.getUint16(at + k * 2, le));
        else if (type === 4 || type === 9) vals.push(dv.getUint32(at + k * 4, le));
        else if (type === 16) vals.push(Number(dv.getBigUint64(at + k * 8, le)));
        else if (type === 11) vals.push(dv.getFloat32(at + k * 4, le));
        else if (type === 5) vals.push(dv.getUint32(at + k * 8, le) / (dv.getUint32(at + k * 8 + 4, le) || 1));
        else vals.push(b[at + k]);
      }
      T[tag] = vals;
    }
    const g = (t, d) => (T[t] ? T[t][0] : d);
    const w = g(256), h = g(257), bps = g(258, 1), spp = g(277, 1), comp = g(259, 1), photo = g(262, 1), fmt = g(339, 1), pred = g(317, 1), planar = g(284, 1);
    if (planar !== 1 && spp > 1) { const e = new Error('TIFF mit getrennten Ebenen'); e.host = true; throw e; }
    if (![1, 5, 8, 32946, 32773].includes(comp)) { const e = new Error('TIFF-Kompression ' + comp); e.host = true; throw e; }
    const tiled = !!T[322], tw = tiled ? g(322) : w, th = tiled ? g(323) : g(278, h);
    const offs = tiled ? T[324] : T[273], cnts = tiled ? T[325] : T[279];
    const bpp = bps * spp / 8, rowB = Math.ceil(tw * bps * spp / 8);
    const isF = fmt === 3, hdr = isF || bps > 8;
    const out = hdr ? new Float32Array(w * h * 4) : null, out8 = hdr ? null : new Uint8Array(w * h * 4);
    const across = Math.ceil(w / tw);
    const cmap = T[320];
    for (let s = 0; s < offs.length; s++) {
      let raw = b.subarray(offs[s], offs[s] + cnts[s]);
      const expect = rowB * th;
      if (comp === 5) raw = lzwTIFF(raw, expect); else if (comp === 8 || comp === 32946) raw = await inflate(raw); else if (comp === 32773) raw = packbits(raw, expect);
      const ddv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
      const ox = tiled ? (s % across) * tw : 0, oy = tiled ? Math.floor(s / across) * th : s * th;
      for (let y = 0; y < th; y++) {
        const yy = oy + y; if (yy >= h) break;
        if (pred === 2 && bps === 8) for (let x = spp; x < tw * spp; x++) raw[y * rowB + x] = (raw[y * rowB + x] + raw[y * rowB + x - spp]) & 255;
        if (pred === 2 && bps === 16) for (let x = spp; x < tw * spp; x++) { const a = y * rowB + x * 2; ddv.setUint16(a, (ddv.getUint16(a, le) + ddv.getUint16(a - spp * 2, le)) & 0xffff, le); }
        for (let x = 0; x < tw; x++) {
          const xx = ox + x; if (xx >= w) break;
          const px = [0, 0, 0, 1];
          for (let c = 0; c < Math.min(spp, 4); c++) {
            let v;
            if (bps === 8) v = raw[y * rowB + x * spp + c] / 255;
            else if (bps === 16) v = isF ? HALF[ddv.getUint16((y * rowB) + (x * spp + c) * 2, le)] : ddv.getUint16((y * rowB) + (x * spp + c) * 2, le) / 65535;
            else if (bps === 32) v = isF ? ddv.getFloat32((y * rowB) + (x * spp + c) * 4, le) : ddv.getUint32((y * rowB) + (x * spp + c) * 4, le) / 4294967295;
            else if (bps < 8) { const bit = (x * spp + c) * bps, by = raw[y * rowB + (bit >> 3)]; v = ((by >> (8 - bps - (bit & 7))) & ((1 << bps) - 1)) / ((1 << bps) - 1); }
            else v = 0;
            px[c] = v;
          }
          if (photo === 3 && cmap) { const i = Math.round(px[0] * ((1 << bps) - 1)), N = 1 << bps; px[0] = cmap[i] / 65535; px[1] = cmap[N + i] / 65535; px[2] = cmap[2 * N + i] / 65535; px[3] = 1; }
          else if (spp < 3) { if (photo === 0) px[0] = 1 - px[0]; const a = spp === 2 ? px[1] : 1; px[1] = px[2] = px[0]; px[3] = a; }
          if (spp === 3 || (spp === 1 && photo !== 3)) px[3] = spp === 2 ? px[3] : 1;
          const o = ((h - 1 - yy) * w + xx) * 4;
          if (hdr) { out[o] = px[0]; out[o + 1] = px[1]; out[o + 2] = px[2]; out[o + 3] = px[3]; }
          else { const o8 = (yy * w + xx) * 4; out8[o8] = px[0] * 255; out8[o8 + 1] = px[1] * 255; out8[o8 + 2] = px[2] * 255; out8[o8 + 3] = px[3] * 255; }
        }
      }
    }
    const info = 'TIFF · ' + bps + '-bit ' + (isF ? 'float' : 'int') + ' · ' + (spp >= 3 ? 'RGB' : tr('Grau')) + (spp === 4 ? 'A' : '');
    if (hdr) return { w, h, data: out, info, bottomUp: true, linear: isF };
    return { w, h, canvas: rgbaCanvas(out8, w, h), info };
  }

  /* ---------------- TGA ---------------- */
  function decodeTGA(buf) {
    const b = new Uint8Array(buf), idl = b[0], cmt = b[1], type = b[2], w = b[12] | (b[13] << 8), h = b[14] | (b[15] << 8), bpp = b[16], desc = b[17];
    if (![2, 3, 10, 11].includes(type) || cmt) { const e = new Error('TGA-Variante ' + type); e.host = true; throw e; }
    const Bp = bpp >> 3, n = w * h, px = new Uint8Array(n * Bp); let p = 18 + idl;
    if (type < 9) px.set(b.subarray(p, p + n * Bp)); else { let o = 0; while (o < n * Bp) { const c = b[p++]; if (c & 128) { const cnt = (c & 127) + 1, v = b.subarray(p, p + Bp); p += Bp; for (let i = 0; i < cnt; i++) { px.set(v, o); o += Bp; } } else { const cnt = (c + 1) * Bp; px.set(b.subarray(p, p + cnt), o); p += cnt; o += cnt; } } }
    const out = new Uint8Array(n * 4), top = desc & 32;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const si = (y * w + x) * Bp, yy = top ? y : h - 1 - y, o = (yy * w + x) * 4;
      if (Bp === 1) { out[o] = out[o + 1] = out[o + 2] = px[si]; out[o + 3] = 255; }
      else if (Bp === 2) { const v = px[si] | (px[si + 1] << 8); out[o] = ((v >> 10) & 31) * 8.226; out[o + 1] = ((v >> 5) & 31) * 8.226; out[o + 2] = (v & 31) * 8.226; out[o + 3] = 255; }
      else { out[o] = px[si + 2]; out[o + 1] = px[si + 1]; out[o + 2] = px[si]; out[o + 3] = Bp === 4 ? px[si + 3] : 255; }
    }
    return { w, h, canvas: rgbaCanvas(out, w, h), info: 'TGA · ' + bpp + '-bit' };
  }

  /* ---------------- PNM / PAM ---------------- */
  function decodePNM(buf) {
    const b = new Uint8Array(buf); let p = 2; const t = String.fromCharCode(b[0], b[1]);
    const tok = () => { for (;;) { while (b[p] === 32 || b[p] === 10 || b[p] === 13 || b[p] === 9) p++; if (b[p] === 35) { while (b[p] !== 10) p++; } else break; } let s = ''; while (p < b.length && !(b[p] === 32 || b[p] === 10 || b[p] === 13 || b[p] === 9)) s += String.fromCharCode(b[p++]); return s; };
    let w, h, mx = 1, ch;
    if (t === 'P7') { const H = {}; let k; while ((k = tok()) !== 'ENDHDR') H[k] = tok(); w = +H.WIDTH; h = +H.HEIGHT; mx = +H.MAXVAL; ch = +H.DEPTH; p++; }
    else { w = +tok(); h = +tok(); if (t !== 'P1' && t !== 'P4') mx = +tok(); p++; ch = (t === 'P3' || t === 'P6') ? 3 : 1; }
    const out = new Uint8Array(w * h * 4), wide = mx > 255, ascii = t === 'P1' || t === 'P2' || t === 'P3';
    if (t === 'P4') { const rb = Math.ceil(w / 8); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = (b[p + y * rb + (x >> 3)] >> (7 - (x & 7))) & 1 ? 0 : 255, o = (y * w + x) * 4; out[o] = out[o + 1] = out[o + 2] = v; out[o + 3] = 255; } }
    else for (let i = 0; i < w * h; i++) {
      const v = [];
      for (let c = 0; c < ch; c++) { let x; if (ascii) x = +tok(); else if (wide) { x = (b[p] << 8) | b[p + 1]; p += 2; } else x = b[p++]; v.push(t === 'P1' ? (x ? 0 : 255) : x / mx * 255); }
      const o = i * 4; if (ch >= 3) { out[o] = v[0]; out[o + 1] = v[1]; out[o + 2] = v[2]; out[o + 3] = ch === 4 ? v[3] : 255; } else { out[o] = out[o + 1] = out[o + 2] = v[0]; out[o + 3] = ch === 2 ? v[1] : 255; }
    }
    return { w, h, canvas: rgbaCanvas(out, w, h), info: 'Netpbm ' + t + (wide ? ' · 16-bit' : '') };
  }

  /* ---------------- QOI ---------------- */
  function decodeQOI(buf) {
    const b = new Uint8Array(buf), dv = new DataView(buf);
    if (dv.getUint32(0) !== 0x716f6966) throw new Error('Keine QOI-Datei');
    const w = dv.getUint32(4), h = dv.getUint32(8), n = w * h, out = new Uint8Array(n * 4), idx = new Uint8Array(256);
    let p = 14, r = 0, g = 0, bl = 0, a = 255, run = 0;
    for (let i = 0; i < n; i++) {
      if (run > 0) run--;
      else {
        const b1 = b[p++];
        if (b1 === 0xfe) { r = b[p++]; g = b[p++]; bl = b[p++]; }
        else if (b1 === 0xff) { r = b[p++]; g = b[p++]; bl = b[p++]; a = b[p++]; }
        else if ((b1 & 0xc0) === 0x00) { const j = b1 * 4; r = idx[j]; g = idx[j + 1]; bl = idx[j + 2]; a = idx[j + 3]; }
        else if ((b1 & 0xc0) === 0x40) { r = (r + ((b1 >> 4) & 3) - 2) & 255; g = (g + ((b1 >> 2) & 3) - 2) & 255; bl = (bl + (b1 & 3) - 2) & 255; }
        else if ((b1 & 0xc0) === 0x80) { const b2 = b[p++], vg = (b1 & 0x3f) - 32; r = (r + vg - 8 + ((b2 >> 4) & 15)) & 255; g = (g + vg) & 255; bl = (bl + vg - 8 + (b2 & 15)) & 255; }
        else run = b1 & 0x3f;
        const j = ((r * 3 + g * 5 + bl * 7 + a * 11) % 64) * 4; idx[j] = r; idx[j + 1] = g; idx[j + 2] = bl; idx[j + 3] = a;
      }
      const o = i * 4; out[o] = r; out[o + 1] = g; out[o + 2] = bl; out[o + 3] = a;
    }
    return { w, h, canvas: rgbaCanvas(out, w, h), info: 'QOI' };
  }

  /* ---------------- frame clip (animated images, boomerang cache) ---------------- */
  // loop mapping shared by all clips: elapsed time e -> { ta, tb, mix } (pure function, used for realtime and exports)
  function loopState(cfg, dur, e) {
    const inP = clamp(cfg.in || 0, 0, dur), outP = cfg.out > inP + 0.05 ? Math.min(cfg.out, dur) : dur, len = Math.max(0.04, outP - inP);
    const sp = cfg.speed || 1, x = Math.max(0, e * sp), mode = cfg.loop || 'xfade';
    if (mode === 'once') return { ta: Math.min(inP + x, outP - 0.001), tb: 0, mix: 0, inP, outP };
    if (mode === 'boomerang') { const ph = x % (2 * len); return { ta: ph < len ? inP + ph : outP - (ph - len), tb: 0, mix: 0, inP, outP }; }
    if (mode === 'xfade') {
      const F = Math.min(cfg.fade || 0.5, len * 0.5), P = len - F, ta = inP + F + (x % Math.max(0.02, P));
      if (ta > outP - F && F > 0.001) { const m = (ta - (outP - F)) / F; return { ta, tb: inP + (ta - (outP - F)), mix: m * m * (3 - 2 * m), inP, outP }; }
      return { ta, tb: 0, mix: 0, inP, outP };
    }
    return { ta: inP + (x % len), tb: 0, mix: 0, inP, outP };
  }
  M.loopState = loopState;

  class FrameClip {
    constructor(frames, w, h, name) { this.frames = frames; this.w = w; this.h = h; this.name = name; this.kind = 'frames'; this.e = 0; this.cfg = { in: 0, out: 0, speed: 1, loop: 'xfade', fade: 0.3 }; this.playing = true; this.ready = Promise.resolve(); this.isReady = true;
      let t = 0; frames.forEach(f => { f.t = t; t += f.dur; }); this.duration = t; this.last = null; }
    frameAt(t) { const fr = this.frames; let lo = 0, hi = fr.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (fr[m].t <= t) lo = m; else hi = m - 1; } return fr[lo]; }
    get time() { return loopState(this.cfg, this.duration, this.e).ta; }
    update(dt, play) {
      if (play && this.playing) this.e += dt;
      const s = loopState(this.cfg, this.duration, this.e), a = this.frameAt(s.ta), b = s.mix > 0 ? this.frameAt(s.tb) : null;
      const key = a.t + ':' + (b ? b.t : -1) + ':' + s.mix.toFixed(3);
      const changed = key !== this.last; this.last = key;
      return { a: a.bmp, b: b && b.bmp, mix: s.mix, changed, w: this.w, h: this.h };
    }
    seek(t) { const s = loopState(this.cfg, this.duration, 0); this.e = Math.max(0, (t - s.inP) / (this.cfg.speed || 1)); this.last = null; }
    restart() { this.e = 0; this.last = null; }
    async renderAt(e) { const s = loopState(this.cfg, this.duration, e), a = this.frameAt(s.ta), b = s.mix > 0 ? this.frameAt(s.tb) : null; return { a: a.bmp, b: b && b.bmp, mix: s.mix, w: this.w, h: this.h }; }
    resume() { this.last = null; }
    async sample(n) { const out = []; for (let i = 0; i < n; i++) out.push(this.frameAt(i / n * this.duration).bmp); return out; }
    destroy() { this.frames.forEach(f => { try { f.bmp.close && f.bmp.close(); } catch (e) { /* ignore */ } }); this.frames = []; }
  }
  M.FrameClip = FrameClip;

  /* ---------------- video clip: two elements, crossfade at the loop seam, cached boomerang ---------------- */
  class VideoClip {
    constructor(url, name) {
      this.url = url; this.name = name; this.kind = 'video';
      this.cfg = { in: 0, out: 0, speed: 1, loop: 'xfade', fade: 0.6 }; this.playing = true;
      const mk = () => { const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.crossOrigin = 'anonymous'; v.src = url; v.loop = false; return v; };
      this.A = mk(); this.B = mk(); this.cur = this.A; this.oth = this.B;
      this.fading = false; this.mix = 0; this.lastKey = ''; this.isReady = false; this.cache = null; this.note = '';
      this.ready = new Promise((res, rej) => {
        this.A.addEventListener('loadeddata', () => { this.w = this.A.videoWidth; this.h = this.A.videoHeight; this.duration = this.A.duration || 0; this.isReady = this.w > 0; if (this.isReady) res(this); else rej(new Error('Video ohne Bildspur oder Codec nicht unterstützt')); }, { once: true });
        this.A.addEventListener('error', () => rej(new Error('Video-Codec wird nicht unterstützt')), { once: true });
      });
      this.ready.then(() => { this.prime(); }).catch(() => {});
    }
    get time() { return this.fclip ? this.range()[0] + this.fclip.time : this.cur.currentTime; }
    range() { const d = this.duration || 0, inP = clamp(this.cfg.in || 0, 0, d), outP = this.cfg.out > inP + 0.05 ? Math.min(this.cfg.out, d) : d; return [inP, outP]; }
    prime() { const [inP] = this.range(); try { this.oth.pause(); this.oth.currentTime = inP; } catch (e) { /* ignore */ } }
    play(on) {
      this.playing = on;
      const rate = clamp(this.cfg.speed || 1, 0.0625, 16);
      [this.A, this.B].forEach(v => { v.playbackRate = rate; });
      if (on) { this.cur.play().catch(() => {}); if (this.fading) this.oth.play().catch(() => {}); } else { this.A.pause(); this.B.pause(); }
    }
    seek(t) { const [inP, outP] = this.range(); this.cur.currentTime = clamp(t, inP, outP - 0.01); this.fading = false; this.mix = 0; this.prime(); this.lastKey = ''; if (this.frameMode) this.fe = Math.max(0, (t - inP) / (this.cfg.speed || 1)); }
    restart() { const [inP] = this.range(); this.seek(inP); }
    // boomerang: capture frames once (forward pass), then ping-pong from memory
    startCache() {
      const [inP, outP] = this.range(), len = outP - inP;
      if (len > 15) { this.note = tr('Bumerang braucht ≤ 15 s – mit In/Out kürzen. Solange wird überblendet.'); this.cache = { fail: true, key: inP + ':' + outP }; return; }
      const est = Math.max(1, len * 30), budget = 520e6, sc = Math.min(1, Math.sqrt(budget / (est * this.w * this.h * 4)));
      const cw = Math.max(16, Math.round(this.w * sc)), ch = Math.max(16, Math.round(this.h * sc));
      this.cache = { frames: [], done: false, inP, outP, cw, ch, key: inP + ':' + outP };
      this.note = tr('Bumerang: Bilder werden gepuffert …');
      this.cur.currentTime = inP; this.cur.play().catch(() => {});
    }
    // called every tick while the forward pass runs: grab each new video frame into memory
    cacheGrab() {
      const c = this.cache, v = this.cur;
      if (!c || c.done || c.fail || v.readyState < 2 || v.seeking) return;
      const t = v.currentTime;
      if (t >= c.inP - 0.02 && t <= c.outP + 0.02 && (!c.frames.length || t > c.frames[c.frames.length - 1].t + 0.004)) {
        const fr = { t, bmp: null }; c.frames.push(fr);
        createImageBitmap(v, { resizeWidth: c.cw, resizeHeight: c.ch, resizeQuality: 'high' }).then(b => { fr.bmp = b; }).catch(() => {});
      }
      if (t >= c.outP - 0.04 || v.ended) { c.done = true; v.pause(); this.note = ''; setTimeout(() => this.buildFrames(), 80); }
    }
    buildFrames() {
      const c = this.cache; if (!c || !c.frames || this.fclip) return; const fr = c.frames.filter(f => f.bmp);
      if (fr.length < 4) { this.note = tr('Bumerang-Puffer fehlgeschlagen'); this.cache = { fail: true, key: c.key }; return; }
      const t0 = fr[0].t; fr.forEach((f, i) => { f.dur = i < fr.length - 1 ? fr[i + 1].t - f.t : (fr[i].t - fr[Math.max(0, i - 1)].t) || 1 / 30; f.t -= t0; });
      this.fclip = new FrameClip(fr.map(f => ({ bmp: f.bmp, dur: f.dur })), c.cw, c.ch, this.name);
      this.fclip.cfg = { in: 0, out: 0, speed: this.cfg.speed, loop: 'boomerang', fade: 0 };
      this.fclip.e = this.fclip.duration / (this.cfg.speed || 1); // continue seamlessly: the forward pass just ended, so play backwards now
    }
    dropCache() { if (this.fclip) { this.fclip.destroy(); this.fclip = null; } if (this.cache && this.cache.frames) this.cache.frames.forEach(f => f.bmp && f.bmp.close()); this.cache = null; this.note = ''; }
    update(dt, play) {
      if (!this.isReady) return { changed: false };
      const want = play && this.playing, [inP, outP] = this.range(), mode = this.cfg.loop;
      const rate = clamp(this.cfg.speed || 1, 0.0625, 16);
      if (this.A.playbackRate !== rate) { this.A.playbackRate = rate; this.B.playbackRate = rate; }
      // boomerang from cache
      if (mode === 'boomerang') {
        if (this.cache && this.cache.key && this.cache.key !== inP + ':' + outP) this.dropCache();
        if (!this.cache) this.startCache();
        if (this.fclip) { this.fclip.cfg.speed = this.cfg.speed; this.A.pause(); this.B.pause(); return this.fclip.update(dt, want); }
        if (this.cache && !this.cache.fail) { this.cacheGrab(); if (this.cur.paused && !this.cache.done) this.cur.play().catch(() => {}); const v = this.cur; const key = 'c' + v.currentTime; const ch = key !== this.lastKey && v.readyState >= 2; this.lastKey = key; return { a: v, b: null, mix: 0, changed: ch, w: this.w, h: this.h }; }
      } else if (this.cache) this.dropCache();
      const effMode = mode === 'boomerang' ? 'xfade' : mode;
      const cur = this.cur;
      if (want && cur.paused && !(effMode === 'once' && cur.currentTime >= outP - 0.05)) cur.play().catch(() => {});
      if (!want && !cur.paused) { cur.pause(); this.oth.pause(); }
      const t = cur.currentTime;
      if (t < inP - 0.05 || t > outP + 0.05) { cur.currentTime = inP; }
      if (effMode === 'once') { if (t >= outP - 0.03) cur.pause(); }
      else if (effMode === 'cut') { if (t >= outP - 0.03 || cur.ended) { cur.currentTime = inP; if (want) cur.play().catch(() => {}); } }
      else {
        const F = Math.min(this.cfg.fade || 0.5, (outP - inP) * 0.5);
        if (!this.fading && t >= outP - F && F > 0.01) { this.fading = true; if (Math.abs(this.oth.currentTime - inP) > 0.05) this.oth.currentTime = inP; if (want) this.oth.play().catch(() => {}); }
        if (this.fading) {
          const m = clamp((t - (outP - F)) / F, 0, 1); this.mix = m * m * (3 - 2 * m);
          if (!want && !this.oth.paused) this.oth.pause();
          if (want && this.oth.paused) this.oth.play().catch(() => {});
          if (t >= outP - 0.03 || cur.ended) { const o = this.oth; this.oth = cur; this.cur = o; this.fading = false; this.mix = 0; cur.pause(); this.prime(); }
        } else this.mix = 0;
      }
      const a = this.cur, b = this.fading && this.oth.readyState >= 2 ? this.oth : null;
      const key = a.currentTime.toFixed(4) + '|' + (b ? b.currentTime.toFixed(4) : '') + '|' + this.mix.toFixed(3);
      const changed = key !== this.lastKey && a.readyState >= 2 && !a.seeking; if (changed) this.lastKey = key;
      return { a, b, mix: b ? this.mix : 0, changed, w: this.w, h: this.h };
    }
    async renderAt(e) {
      if (this.fclip) return this.fclip.renderAt(e);
      const s = loopState(this.cfg, this.duration, e);
      const seek = (v, t) => new Promise(r => { if (Math.abs(v.currentTime - t) < 0.001 && v.readyState >= 2) { r(); return; } const done = () => { v.removeEventListener('seeked', done); r(); }; v.addEventListener('seeked', done); v.currentTime = t; setTimeout(done, 1500); });
      this.A.pause(); this.B.pause();
      await Promise.all([seek(this.A, s.ta), s.mix > 0 ? seek(this.B, s.tb) : null]);
      return { a: this.A, b: s.mix > 0 ? this.B : null, mix: s.mix, w: this.w, h: this.h };
    }
    resume() { this.cur = this.A; this.oth = this.B; this.fading = false; this.lastKey = ''; this.prime(); if (this.playing) this.A.play().catch(() => {}); }
    async sample(n, size) {
      const v = document.createElement('video'); v.muted = true; v.src = this.url; v.preload = 'auto';
      await new Promise((r, j) => { v.onloadeddata = r; v.onerror = j; });
      const out = [], sz = size || [160, 90];
      for (let i = 0; i < n; i++) {
        await new Promise(r => { const done = () => { v.removeEventListener('seeked', done); r(); }; v.addEventListener('seeked', done); v.currentTime = Math.min(this.duration - 0.01, (i + 0.5) / n * this.duration); setTimeout(done, 1200); });
        const c = document.createElement('canvas'); c.width = sz[0]; c.height = sz[1]; c.getContext('2d').drawImage(v, 0, 0, sz[0], sz[1]); out.push(c);
      }
      v.removeAttribute('src'); v.load();
      return out;
    }
    destroy() { this.dropCache(); [this.A, this.B].forEach(v => { v.pause(); v.removeAttribute('src'); v.load(); }); }
  }
  M.VideoClip = VideoClip;

  /* ---------------- auto loop: find the two most similar moments (appearance + motion) ---------------- */
  M.findLoop = async function (clip, onProgress) {
    const dur = clip.duration; if (!dur || dur < 0.6) throw new Error('Clip zu kurz');
    const N = Math.max(24, Math.min(180, Math.round(dur * 12))), gw = 24, gh = 14;
    const vecs = [], cv = document.createElement('canvas'); cv.width = gw; cv.height = gh; const cx = cv.getContext('2d', { willReadFrequently: true });
    const grab = el => { cx.drawImage(el, 0, 0, gw, gh); const d = cx.getImageData(0, 0, gw, gh).data, v = new Float32Array(gw * gh * 3); for (let i = 0, j = 0; i < d.length; i += 4) { v[j++] = d[i]; v[j++] = d[i + 1]; v[j++] = d[i + 2]; } return v; };
    if (clip.kind === 'frames') { for (let i = 0; i < N; i++) vecs.push(grab(clip.frameAt(i / N * dur).bmp)); }
    else {
      const v = document.createElement('video'); v.muted = true; v.src = clip.url; v.preload = 'auto';
      await new Promise((r, j) => { v.onloadeddata = r; v.onerror = () => j(new Error('Video nicht lesbar')); });
      for (let i = 0; i < N; i++) {
        await new Promise(r => { const done = () => { v.removeEventListener('seeked', done); r(); }; v.addEventListener('seeked', done); v.currentTime = Math.min(dur - 0.02, i / N * dur); setTimeout(done, 1500); });
        vecs.push(grab(v)); if (onProgress && i % 4 === 0) onProgress(i / N);
      }
      v.removeAttribute('src'); v.load();
    }
    const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length / 255; };
    const minGap = Math.max(3, Math.round(N * Math.max(0.25, Math.min(0.6, 1.2 / dur)))), dt = dur / N;
    let best = null;
    for (let i = 0; i < N - minGap - 1; i++) for (let j = i + minGap; j < N - 1; j++) {
      const c = diff(vecs[i], vecs[j]) * 0.65 + diff(vecs[i + 1], vecs[j + 1]) * 0.35 + 0.015 * (1 - (j - i) / N);
      if (!best || c < best.c) best = { c, i, j };
    }
    if (!best) throw new Error('Keine Schleife gefunden');
    const score = clamp(1 - best.c * 4, 0, 1);
    return { in: best.i * dt, out: best.j * dt, score, len: (best.j - best.i) * dt };
  };

  /* ---------------- .cube LUT ---------------- */
  M.parseCube = function (text) {
    let N = 0, min = [0, 0, 0], max = [1, 1, 1], one = 0; const vals = [];
    for (const raw of text.split(/\r?\n/)) {
      const l = raw.trim(); if (!l || l[0] === '#') continue;
      const p = l.split(/\s+/);
      if (p[0] === 'LUT_3D_SIZE') N = +p[1];
      else if (p[0] === 'LUT_1D_SIZE') one = +p[1];
      else if (p[0] === 'DOMAIN_MIN') min = p.slice(1, 4).map(Number);
      else if (p[0] === 'DOMAIN_MAX') max = p.slice(1, 4).map(Number);
      else if (/^[-\d.eE+]+$/.test(p[0]) && p.length >= 3) vals.push(+p[0], +p[1], +p[2]);
    }
    if (one && !N) { // expand 1D to 3D (size 33)
      const S = 33, d = new Float32Array(S * S * S * 4), at = (c, x) => { const f = x * (one - 1), i = Math.floor(f), k = f - i, a = vals[Math.min(one - 1, i) * 3 + c], b = vals[Math.min(one - 1, i + 1) * 3 + c]; return a + (b - a) * k; };
      for (let b = 0; b < S; b++) for (let g = 0; g < S; g++) for (let r = 0; r < S; r++) { const o = ((b * S + g) * S + r) * 4; d[o] = at(0, r / (S - 1)); d[o + 1] = at(1, g / (S - 1)); d[o + 2] = at(2, b / (S - 1)); d[o + 3] = 1; }
      return { size: S, data: d, min, max };
    }
    if (!N || vals.length < N * N * N * 3) throw new Error('Ungültige .cube-Datei');
    const d = new Float32Array(N * N * N * 4);
    for (let i = 0; i < N * N * N; i++) { d[i * 4] = vals[i * 3]; d[i * 4 + 1] = vals[i * 3 + 1]; d[i * 4 + 2] = vals[i * 3 + 2]; d[i * 4 + 3] = 1; }
    return { size: N, data: d, min, max };
  };

  /* ---------------- animated images via WebCodecs ImageDecoder ---------------- */
  async function decodeAnimated(file, type) {
    if (!('ImageDecoder' in root)) return null;
    try { if (!(await ImageDecoder.isTypeSupported(type))) return null; } catch (e) { return null; }
    const dec = new ImageDecoder({ data: await file.arrayBuffer(), type });
    await dec.tracks.ready; try { await dec.completed; } catch (e) { /* ignore */ } const tr = dec.tracks.selectedTrack;
    if (!tr || !tr.animated || tr.frameCount < 2) { dec.close(); return null; }
    const n = Math.min(tr.frameCount, 600), frames = []; let w = 0, h = 0, sc = 1;
    for (let i = 0; i < n; i++) {
      const r = await dec.decode({ frameIndex: i }), im = r.image;
      if (!i) { w = im.displayWidth; h = im.displayHeight; sc = Math.min(1, Math.sqrt(500e6 / (n * w * h * 4)), 2048 / Math.max(w, h)); }
      const bmp = await createImageBitmap(im, sc < 1 ? { resizeWidth: Math.round(w * sc), resizeHeight: Math.round(h * sc) } : {});
      frames.push({ bmp, dur: Math.max(0.02, (im.duration || 100000) / 1e6) }); im.close();
    }
    dec.close();
    return new FrameClip(frames, Math.round(w * sc), Math.round(h * sc), file.name);
  }

  /* ---------------- main entry ---------------- */
  // returns asset: { kind: 'image'|'video'|'frames', name, w, h, el (drawable), float?: {data,w,h,bottomUp}, clip?, info, hdr, url?, file }
  M.decode = async function (file, opts) {
    opts = opts || {};
    const name = file.name.replace(/\.[^.]+$/, ''), ext = extOf(file.name), type = file.type || '';
    const fromHost = async why => {
      if (!M.host) { const e = new Error(why + (why ? ' – ' : '') + tr('dieses Format braucht die Desktop-App (ffmpeg/Windows-Codecs).')); throw e; }
      const r = await M.host(file, opts);
      if (!r || !r.ok) throw new Error((r && r.error) || tr('Konvertierung fehlgeschlagen'));
      const blob = await (await fetch(r.url)).blob();
      const f2 = new File([blob], file.name.replace(/\.[^.]+$/, '') + '.' + (r.ext || 'png'), { type: r.mime || blob.type });
      const a = await M.decode(f2, Object.assign({}, opts, { noHost: true }));
      a.info = (r.info ? r.info + ' · ' : '') + a.info; a.name = name; a.file = file; a.converted = true;
      return a;
    };
    // video
    if (M.isVideoFile(file)) {
      const url = URL.createObjectURL(file), clip = new VideoClip(url, name);
      try { await clip.ready; } catch (e) { clip.destroy(); URL.revokeObjectURL(url); if (opts.noHost) throw e; return fromHost(tr('Video-Codec im Browser nicht abspielbar')); }
      return { kind: 'video', name, w: clip.w, h: clip.h, el: clip.A, clip, url, file, info: 'Video · ' + clip.w + '×' + clip.h + ' · ' + clip.duration.toFixed(1) + ' s' };
    }
    // own decoders
    if (M.JS_IMG.test(ext)) {
      const buf = await file.arrayBuffer();
      let r;
      try {
        if (ext === 'hdr' || ext === 'pic' || ext === 'rgbe') r = decodeHDR(buf);
        else if (ext === 'exr') r = await decodeEXR(buf);
        else if (ext === 'pfm') r = decodePFM(buf);
        else if (ext === 'tif' || ext === 'tiff') r = await decodeTIFF(buf);
        else if (ext === 'tga' || ext === 'icb' || ext === 'vda' || ext === 'vst') r = decodeTGA(buf);
        else if (ext === 'qoi') r = decodeQOI(buf);
        else r = decodePNM(buf);
      } catch (e) { if (e.host && !opts.noHost) return fromHost(e.message); throw e; }
      if (r.data) {
        // float data is stored bottom-up (GL order); preview canvas is top-down
        const fl = { data: r.data, w: r.w, h: r.h };
        if (!r.bottomUp) { const row = r.w * 4, f2 = new Float32Array(r.data.length); for (let y = 0; y < r.h; y++) f2.set(r.data.subarray(y * row, (y + 1) * row), (r.h - 1 - y) * row); fl.data = f2; }
        const top = { data: new Float32Array(fl.data.length), w: r.w, h: r.h }, row = r.w * 4;
        for (let y = 0; y < r.h; y++) top.data.set(fl.data.subarray(y * row, (y + 1) * row), (r.h - 1 - y) * row);
        let mx = 0; for (let i = 0; i < fl.data.length; i += 16) if (fl.data[i] > mx) mx = fl.data[i];
        const isHdr = r.linear !== false || mx > 1.001;
        const ev = isHdr ? autoExposure(fl) : 0;
        const el = isHdr ? previewCanvas(top, ev) : previewCanvas(top, 0, true);
        return { kind: 'image', name, w: r.w, h: r.h, el, float: fl, hdr: isHdr, autoEV: ev, linear: r.linear !== false, file, info: r.info + ' · ' + r.w + '×' + r.h + (isHdr ? ' · HDR (max ' + mx.toFixed(1) + ')' : '') };
      }
      return { kind: 'image', name, w: r.w, h: r.h, el: r.canvas, file, info: r.info + ' · ' + r.w + '×' + r.h };
    }
    // animated images
    if (/^(gif|webp|png|apng|avif)$/.test(ext) || /image\/(gif|webp|apng|png|avif)/.test(type)) {
      const t = type.startsWith('image/') ? type : 'image/' + (ext === 'apng' ? 'png' : ext === 'jpg' ? 'jpeg' : ext);
      const anim = await decodeAnimated(file, t).catch(() => null);
      if (anim) return { kind: 'frames', name, w: anim.w, h: anim.h, el: anim.frames[0].bmp, clip: anim, file, info: tr('{ext} animiert · {n} Bilder · {s} s', { ext: ext.toUpperCase(), n: anim.frames.length, s: anim.duration.toFixed(1) }) };
    }
    // native still images (includes HDR AVIF, 16-bit PNG, wide-gamut JPEG - the browser maps them to sRGB)
    if (M.NATIVE_IMG.test(ext) || (type.startsWith('image/') && !M.HOST_IMG.test(ext))) {
      const url = URL.createObjectURL(file);
      try {
        const im = new Image();
        await new Promise((res, rej) => { im.onload = res; im.onerror = () => rej(new Error('decode')); im.src = url; });
        let w = im.naturalWidth, h = im.naturalHeight;
        if (!w || !h) { w = 1600; h = 1000; } // svg without size
        let el = im;
        if (ext === 'svg' || type === 'image/svg+xml') { const sc = 2048 / Math.max(w, h); const c = document.createElement('canvas'); c.width = Math.round(w * sc); c.height = Math.round(h * sc); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); el = c; w = c.width; h = c.height; }
        return { kind: 'image', name, w, h, el, url, file, info: (ext || type.replace('image/', '')).toUpperCase() + ' · ' + w + '×' + h };
      } catch (e) { URL.revokeObjectURL(url); if (opts.noHost) throw new Error('Bild konnte nicht dekodiert werden'); return fromHost(tr('Bildformat im Browser nicht lesbar')); }
    }
    if (opts.noHost) throw new Error('Format nicht unterstützt: .' + ext);
    return fromHost('');
  };

  root.DotMedia = M;
})(typeof self !== 'undefined' ? self : this);
