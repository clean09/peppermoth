'use strict';
/* DOT LAB - F10/T12: bildgenauer Video-Export ueber WebCodecs (window.DotVideoExport).
   Rendert Bild fuer Bild (Zeit t = i / fps), kodiert mit VideoEncoder (VP9, sonst VP8) und verpackt mit DotWebM.
   Unabhaengig von der Rechnerlast: Die Datei hat genau `frames` Bilder mit Abstand 1/fps.
     await DotVideoExport.supported()   -> { ok, codec: 'vp9'|'vp8'|null, reason }
     await DotVideoExport.encode({ width, height, fps, frames, bitrate, renderFrame: async (i, t) => canvas, onProgress(i, frames), signal, keyEvery })
        -> Blob (video/webm). Bricht bei signal.abort() mit Error name 'AbortError' ab.
   Wenn supported().ok false ist, nutzt der Aufrufer den alten MediaRecorder-Weg. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B2: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);   /* i18n-done */
  const hasWC = () => typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';
  const CODECS = [['vp9', 'vp09.00.10.08'], ['vp8', 'vp8']];
  const even = n => Math.max(2, Math.floor(n / 2) * 2);
  const abortErr = () => { const e = new Error('Export abgebrochen'); e.name = 'AbortError'; return e; };

  async function pickCodec(width, height, fps, bitrate) {
    for (const [name, str] of CODECS) {
      try {
        const cfg = { codec: str, width, height, framerate: fps, bitrate };
        const r = await VideoEncoder.isConfigSupported(cfg);
        if (r && r.supported) return { name, str, cfg: r.config || cfg };
      } catch (e) { /* naechster Codec */ }
    }
    return null;
  }

  async function supported(probe) {
    if (!hasWC()) return { ok: false, codec: null, reason: 'WebCodecs (VideoEncoder) fehlt' };
    if (typeof DotWebM === 'undefined' && !(root.DotWebM)) return { ok: false, codec: null, reason: tr('webm.js nicht geladen') };
    const p = probe || {}; const c = await pickCodec(even(p.width || 640), even(p.height || 360), p.fps || 30, p.bitrate || 2e6);
    return c ? { ok: true, codec: c.name, reason: '' } : { ok: false, codec: null, reason: tr('Weder VP9 noch VP8 kodierbar') };
  }

  async function encode(o) {
    if (!hasWC()) throw new Error('WebCodecs nicht verfuegbar');
    const W = root.DotWebM; if (!W) throw new Error('webm.js nicht geladen');
    const width = even(o.width), height = even(o.height), fps = o.fps > 0 ? o.fps : 30, frames = Math.max(1, o.frames | 0);
    const bitrate = o.bitrate > 0 ? o.bitrate : Math.round(width * height * fps * 0.1);
    const keyEvery = Math.max(1, o.keyEvery | 0 || Math.round(fps)), signal = o.signal;
    if (typeof o.renderFrame !== 'function') throw new Error('renderFrame fehlt');
    if (signal && signal.aborted) throw abortErr();
    const codec = await pickCodec(width, height, fps, bitrate);
    if (!codec) throw new Error('Kein unterstuetzter Videocodec (VP9/VP8)');
    const mux = W.create({ width, height, codec: codec.name, fps });
    let encErr = null, out = 0;
    const enc = new VideoEncoder({
      output: (chunk) => { const buf = new Uint8Array(chunk.byteLength); chunk.copyTo(buf); mux.addFrame(buf, chunk.timestamp / 1000, chunk.type === 'key'); out++; },
      error: (e) => { encErr = e; }
    });
    enc.configure(Object.assign({}, codec.cfg, { latencyMode: 'quality' }));
    const dur = Math.round(1e6 / fps);
    let scratch = null, sctx = null;
    const check = () => { if (encErr) throw encErr; if (signal && signal.aborted) throw abortErr(); };
    try {
      for (let i = 0; i < frames; i++) {
        check();
        while (enc.encodeQueueSize > 8) { await new Promise(r => setTimeout(r, 4)); check(); } // Gegendruck
        const t = i / fps; let src = await o.renderFrame(i, t);
        check();
        if (!src) throw new Error('renderFrame lieferte kein Bild (Bild ' + i + ')');
        if (src.width !== width || src.height !== height) { // anpassen (gerade Masse / abweichende Groesse)
          if (!scratch) { scratch = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(width, height) : Object.assign(document.createElement('canvas'), { width, height }); sctx = scratch.getContext('2d'); }
          sctx.drawImage(src, 0, 0, width, height); src = scratch;
        }
        const vf = new VideoFrame(src, { timestamp: Math.round(i * 1e6 / fps), duration: dur });
        try { enc.encode(vf, { keyFrame: i % keyEvery === 0 }); } finally { vf.close(); }
        if (o.onProgress) o.onProgress(i + 1, frames);
      }
      await enc.flush(); check();
      if (out !== frames) throw new Error(tr('Encoder lieferte {out} statt {frames} Bilder', { out: out, frames: frames }));
      return mux.finishBlob();
    } finally {
      try { if (enc.state !== 'closed') enc.close(); } catch (e) { /* ignore */ }
    }
  }

  /* Planung (rein): Bildzahl = Dauer x Bilder/s (mindestens 1), Groesse = Bezugsgroesse x Faktor, begrenzt auf maxSide (laengste Seite), gerade Masse */
  function plan(dur, fps, ref, scale, maxSide) {
    const f = fps > 0 ? fps : 30, side = Math.max(ref[0], ref[1]), lim = maxSide > 0 ? maxSide : 2560;
    const k = Math.max(0.25, Math.min(scale > 0 ? scale : 1, lim / side));
    return { fps: f, frames: Math.max(1, Math.round(f * Math.max(0, dur))), k, W: even(ref[0] * k), H: even(ref[1] * k) };
  }

  /* ---------- Stufe 12 D (M26): PNG-Folge als ZIP (STORE, ohne Kompression), eigener kleiner Schreiber ---------- */
  const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); t[n] = c >>> 0; } return t; })();
  /* CRC-32 (IEEE, wie ZIP/PNG); crc = bisheriger Wert fuer stueckweises Rechnen */
  function crc32(buf, crc) { let c = ((crc == null ? 0 : crc) ^ 0xFFFFFFFF) >>> 0; for (let i = 0; i < buf.length; i++) c = CRC_T[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  const dosTime = d => ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF;
  const dosDate = d => ((Math.max(0, d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;
  /* createZip({ date }) -> { add(name, bytes), finish() -> Uint8Array[] (Teile), bytes() -> Uint8Array, blob() -> Blob }. Bis 65535 Dateien, je Datei und gesamt unter 4 GB. */
  function createZip(o) {
    const when = (o && o.date) || new Date(), tm = dosTime(when), dt = dosDate(when), enc = new TextEncoder();
    const parts = [], cen = []; let off = 0, done = false;
    const u16 = (v, n, x) => { v.setUint16(n, x, true); }, u32 = (v, n, x) => { v.setUint32(n, x >>> 0, true); };
    return {
      add(name, data) {
        if (done) throw new Error('ZIP ist abgeschlossen');
        if (cen.length >= 65535) throw new Error('ZIP: zu viele Dateien (mehr als 65535)');
        if (off + data.length + 4096 > 0xFFFFFFFF) throw new Error('ZIP: Datei zu gross (ueber 4 GB)');
        const nb = enc.encode(String(name)), flag = nb.length === String(name).length ? 0 : 0x0800, crc = crc32(data);
        const h = new Uint8Array(30), v = new DataView(h.buffer);
        u32(v, 0, 0x04034b50); u16(v, 4, 20); u16(v, 6, flag); u16(v, 8, 0); u16(v, 10, tm); u16(v, 12, dt); u32(v, 14, crc); u32(v, 18, data.length); u32(v, 22, data.length); u16(v, 26, nb.length); u16(v, 28, 0);
        parts.push(h, nb, data); cen.push({ nb, flag, crc, size: data.length, off }); off += 30 + nb.length + data.length;
      },
      get count() { return cen.length; },
      finish() {
        if (!done) {
          done = true; const start = off; let size = 0;
          cen.forEach(c => {
            const h = new Uint8Array(46), v = new DataView(h.buffer);
            u32(v, 0, 0x02014b50); u16(v, 4, 20); u16(v, 6, 20); u16(v, 8, c.flag); u16(v, 10, 0); u16(v, 12, tm); u16(v, 14, dt); u32(v, 16, c.crc); u32(v, 20, c.size); u32(v, 24, c.size);
            u16(v, 28, c.nb.length); u16(v, 30, 0); u16(v, 32, 0); u16(v, 34, 0); u16(v, 36, 0); u32(v, 38, 0); u32(v, 42, c.off);
            parts.push(h, c.nb); size += 46 + c.nb.length;
          });
          const e = new Uint8Array(22), v = new DataView(e.buffer);
          u32(v, 0, 0x06054b50); u16(v, 4, 0); u16(v, 6, 0); u16(v, 8, cen.length); u16(v, 10, cen.length); u32(v, 12, size); u32(v, 16, start); u16(v, 20, 0);
          parts.push(e);
        }
        return parts;
      },
      bytes() { const p = this.finish(); let n = 0; p.forEach(x => { n += x.length; }); const out = new Uint8Array(n); let q = 0; p.forEach(x => { out.set(x, q); q += x.length; }); return out; },
      blob() { return new Blob(this.finish(), { type: 'application/zip' }); }
    };
  }
  /* Dateiname einer Folge: bild_0001.png (mindestens vier Stellen, bei mehr als 9999 Bildern entsprechend mehr) */
  function pngName(i, frames) { const w = Math.max(4, String(Math.max(1, frames | 0)).length); return 'bild_' + String(i + 1).padStart(w, '0') + '.png'; }

  /* Gleiche Bildschleife wie encode(), aber jedes Bild als PNG in eine ZIP-Datei (kein Videocodec noetig). Gibt einen Blob (application/zip) zurueck. */
  async function encodePngZip(o) {
    const width = even(o.width), height = even(o.height), frames = Math.max(1, o.frames | 0), fps = o.fps > 0 ? o.fps : 30, signal = o.signal;
    if (typeof o.renderFrame !== 'function') throw new Error('renderFrame fehlt');
    if (signal && signal.aborted) throw abortErr();
    const zip = createZip(); let scratch = null, sctx = null;
    for (let i = 0; i < frames; i++) {
      if (signal && signal.aborted) throw abortErr();
      let src = await o.renderFrame(i, i / fps);
      if (signal && signal.aborted) throw abortErr();
      if (!src) throw new Error('renderFrame lieferte kein Bild (Bild ' + i + ')');
      if (src.width !== width || src.height !== height) {
        if (!scratch) { scratch = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(width, height) : Object.assign(document.createElement('canvas'), { width, height }); sctx = scratch.getContext('2d'); }
        sctx.drawImage(src, 0, 0, width, height); src = scratch;
      }
      const blob = src.convertToBlob ? await src.convertToBlob({ type: 'image/png' }) : await new Promise((res, rej) => src.toBlob(b => (b ? res(b) : rej(new Error('PNG-Kodierung fehlgeschlagen'))), 'image/png'));
      zip.add(pngName(i, frames), new Uint8Array(await blob.arrayBuffer()));
      if (o.onProgress) o.onProgress(i + 1, frames);
    }
    return zip.blob();
  }

  const api = { supported, encode, encodePngZip, plan, crc32, createZip, pngName };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DotVideoExport = api;
})(typeof window !== 'undefined' ? window : globalThis);
