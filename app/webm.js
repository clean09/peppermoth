'use strict';
/* DOT LAB - F10/T12: kleiner eigener WebM-Muxer (window.DotWebM / module.exports), ohne fremde Bibliothek.
   Schreibt EBML-Header, Segment (Info, Tracks, Cluster mit SimpleBlocks, Cues) mit ein Video-Track (V_VP8 / V_VP9 / V_AV1).
     const m = DotWebM.create({ width, height, codec: 'vp9'|'vp8'|'av1', fps });
     m.addFrame(Uint8Array data, timestampMs, isKey);   // Zeitstempel in ms, nicht fallend
     const bytes = m.finish();                          // Uint8Array
     const blob  = m.finishBlob();                      // Blob (nur im Browser)
   Neuer Cluster bei Keyframe oder spaetestens nach CLUSTER_MS. Cues zeigen auf jeden Cluster (Springen im Player). */
(function (root) {
  const CLUSTER_MS = 5000;
  const CODEC_ID = { vp8: 'V_VP8', vp9: 'V_VP9', av1: 'V_AV1' };

  // ---- EBML-Bausteine ----
  function sizeBytes(n) { // kleinstmoegliche Vint-Laenge (1..8 Byte)
    let len = 1; while (n >= Math.pow(2, 7 * len) - 1 && len < 8) len++;
    const out = new Uint8Array(len); let v = n;
    for (let i = len - 1; i >= 0; i--) { out[i] = v % 256; v = Math.floor(v / 256); }
    out[0] |= 1 << (8 - len); return out;
  }
  function size8(n) { // feste 8 Byte (fuer Segment)
    const out = new Uint8Array(8); let v = n;
    for (let i = 7; i >= 1; i--) { out[i] = v % 256; v = Math.floor(v / 256); }
    out[0] = 0x01; return out;
  }
  function concat(parts) {
    let n = 0; for (const p of parts) n += p.length;
    const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
  }
  const idb = id => { const a = []; let v = id; while (v > 0) { a.unshift(v & 255); v = Math.floor(v / 256); } return Uint8Array.from(a); };
  function el(id, payload) { const p = payload instanceof Uint8Array ? payload : concat(payload); return concat([idb(id), sizeBytes(p.length), p]); }
  function uint(id, v) { let len = 1; while (v >= Math.pow(2, 8 * len) && len < 8) len++; const b = new Uint8Array(len); let x = v; for (let i = len - 1; i >= 0; i--) { b[i] = x % 256; x = Math.floor(x / 256); } return el(id, b); }
  function str(id, s) { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 127; return el(id, b); }
  function f64(id, v) { const b = new Uint8Array(8); new DataView(b.buffer).setFloat64(0, v); return el(id, b); }

  function create(opts) {
    const o = opts || {}, width = o.width | 0, height = o.height | 0, codec = String(o.codec || 'vp9').toLowerCase();
    if (!CODEC_ID[codec]) throw new Error('DotWebM: Codec nicht unterstuetzt: ' + codec);
    if (!(width > 0 && height > 0)) throw new Error('DotWebM: Breite/Hoehe fehlt');
    const fps = o.fps > 0 ? o.fps : 30;
    const clusters = []; // { start, blocks: [Uint8Array] }
    let cur = null, lastTs = -1, count = 0;

    function addFrame(data, timestampMs, isKey) {
      if (!(data instanceof Uint8Array)) data = new Uint8Array(data);
      let ts = Math.round(timestampMs);
      if (ts < lastTs) ts = lastTs; // monoton halten
      if (count === 0) isKey = true; // erstes Bild muss Keyframe sein
      if (!cur || isKey || ts - cur.start >= CLUSTER_MS) { cur = { start: ts, blocks: [] }; clusters.push(cur); }
      const rel = ts - cur.start;
      const head = Uint8Array.of(0x81, (rel >> 8) & 255, rel & 255, isKey ? 0x80 : 0x00);
      cur.blocks.push(el(0xA3, [head, data]));
      lastTs = ts; count++;
    }

    function finish() {
      if (!count) throw new Error('DotWebM: keine Bilder');
      const duration = lastTs + Math.round(1000 / fps);
      const ebml = el(0x1A45DFA3, [uint(0x4286, 1), uint(0x42F7, 1), uint(0x42F2, 4), uint(0x42F3, 8), str(0x4282, 'webm'), uint(0x4287, 4), uint(0x4285, 2)]);
      const info = el(0x1549A966, [uint(0x2AD7B1, 1000000), str(0x4D80, 'Peppermoth'), str(0x5741, 'Peppermoth'), f64(0x4489, duration)]);
      const video = el(0xE0, [uint(0xB0, width), uint(0xBA, height)]);
      const track = el(0xAE, [uint(0xD7, 1), uint(0x73C5, 1), uint(0x83, 1), uint(0x9C, 0), str(0x86, CODEC_ID[codec]), video]);
      const tracks = el(0x1654AE6B, [track]);
      const clBytes = clusters.map(c => el(0x1F43B675, [uint(0xE7, c.start)].concat(c.blocks)));
      // Cues: Clusterposition relativ zum Segment-Datenanfang
      let pos = info.length + tracks.length; const cuePoints = [];
      clusters.forEach((c, i) => { cuePoints.push(el(0xBB, [uint(0xB3, c.start), el(0xB7, [uint(0xF7, 1), uint(0xF1, pos)])])); pos += clBytes[i].length; });
      const cues = el(0x1C53BB6B, cuePoints);
      const segPayload = concat([info, tracks].concat(clBytes, [cues]));
      return concat([ebml, idb(0x18538067), size8(segPayload.length), segPayload]);
    }
    function finishBlob() { return new Blob([finish()], { type: 'video/webm' }); }
    return { addFrame, finish, finishBlob, get frameCount() { return count; } };
  }

  const api = { create, CLUSTER_MS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DotWebM = api;
})(typeof window !== 'undefined' ? window : globalThis);
