/* HALFTONE // DOT LAB - pure core (browser + node). Original code. */
(function (root) {
  'use strict';
  /* i18n-done: Verfahrens- und Gruppennamen (KERNELS, ALGOS) bleiben Deutsch/Eigennamen (Quelle); die Anzeige uebersetzt (lab.js, app.js), Englisch steht in lang/en-g2.js */
  function factory() {
    const C = {};
    const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
    const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
    C.clamp = clamp; C.luma = luma;

    function mulberry32(a) {
      return function () {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }
    function hash2(x, y, s) {
      let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0;
      h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
      return (h >>> 0) / 4294967296;
    }
    C.mulberry32 = mulberry32; C.hash2 = hash2;
    C.hexToRgb = function (h) {
      h = String(h).replace('#', '');
      if (h.length === 3) h = h.split('').map(c => c + c).join('');
      const n = parseInt(h, 16) || 0;
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    };
    C.rgbToHex = (r, g, b) => '#' + [r, g, b].map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');

    /* ---------- data ---------- */
    function row(dy, dx0, ws) { return ws.map((w, i) => [dx0 + i, dy, w]); }
    function mk(div, taps) { return { dx: taps.map(t => t[0]), dy: taps.map(t => t[1]), w: taps.map(t => t[2] / div) }; }
    C.KERNELS = {
      fs: mk(16, [[1, 0, 7], [-1, 1, 3], [0, 1, 5], [1, 1, 1]]),
      atkinson: mk(8, [[1, 0, 1], [2, 0, 1], [-1, 1, 1], [0, 1, 1], [1, 1, 1], [0, 2, 1]]),
      jjn: mk(48, [].concat(row(0, 1, [7, 5]), row(1, -2, [3, 5, 7, 5, 3]), row(2, -2, [1, 3, 5, 3, 1]))),
      stucki: mk(42, [].concat(row(0, 1, [8, 4]), row(1, -2, [2, 4, 8, 4, 2]), row(2, -2, [1, 2, 4, 2, 1]))),
      burkes: mk(32, [].concat(row(0, 1, [8, 4]), row(1, -2, [2, 4, 8, 4, 2]))),
      sierra3: mk(32, [].concat(row(0, 1, [5, 3]), row(1, -2, [2, 4, 5, 4, 2]), row(2, -1, [2, 3, 2]))),
      sierra2: mk(16, [].concat(row(0, 1, [4, 3]), row(1, -2, [1, 2, 3, 2, 1]))),
      sierralite: mk(4, [[1, 0, 2], [-1, 1, 1], [0, 1, 1]]),
      stevenson: mk(200, [[2, 0, 32], [-3, 1, 12], [-1, 1, 26], [1, 1, 30], [3, 1, 16], [-2, 2, 12], [0, 2, 26], [2, 2, 12],
        [-3, 3, 5], [-1, 3, 12], [1, 3, 12], [3, 3, 5]]),
      falsefs: mk(8, [[1, 0, 3], [0, 1, 3], [1, 1, 2]])
    };
    C.ALGOS = [
      { id: 'ed', label: 'Fehlerdiffusion', items: [['fs', 'Floyd-Steinberg'], ['atkinson', 'Atkinson'], ['jjn', 'Jarvis-Judice-Ninke'], ['stucki', 'Stucki'], ['burkes', 'Burkes'], ['sierra3', 'Sierra-3'], ['sierra2', 'Sierra-2'], ['sierralite', 'Sierra Lite'], ['stevenson', 'Stevenson-Arce'], ['falsefs', 'False Floyd-Steinberg']] },
      { id: 'ord', label: 'Geordnet', items: [['bayer2', 'Bayer 2x2'], ['bayer4', 'Bayer 4x4'], ['bayer8', 'Bayer 8x8'], ['bayer16', 'Bayer 16x16'], ['cluster', 'Cluster-Dot'], ['blue', 'Blue Noise'], ['white', 'White Noise']] },
      { id: 'pat', label: 'Muster', items: [['lines-h', 'Linien horizontal'], ['lines-v', 'Linien vertikal'], ['lines-d', 'Linien diagonal'], ['cross', 'Kreuzschraffur'], ['checker', 'Schachbrett'], ['tile-brick', 'Ziegel'], ['tile-wave', 'Wellen'], ['tile-dots', 'Punkte'], ['tile-weave', 'Gewebe']] },
      { id: 'ht', label: 'Halftone', items: [['ht-mono', 'Mono-Halftone'], ['ht-cmyk', 'CMYK-Halftone']] },
      { id: 'asc', label: 'ASCII / Glyphen', items: [['ascii', 'ASCII-Glyphen']] },
      { id: 'glitch', label: 'Spezial', items: [['ign', 'Interleaved Gradient Noise'], ['moire', 'Moiré-Gitter'], ['spiral', 'Spirale']] }
    ];
    C.groupOf = function (id) {
      for (const g of C.ALGOS) if (g.items.some(i => i[0] === id)) return g.id;
      return 'ed';
    };
    C.isVector = id => { const g = C.groupOf(id); return g === 'ht' || g === 'asc'; };
    C.allPixelAlgos = () => C.ALGOS.filter(g => g.id !== 'ht' && g.id !== 'asc').flatMap(g => g.items.map(i => i[0]));

    C.PALETTES = [
      { id: 'bw', label: '1-Bit S/W', luma: true, colors: ['#000000', '#ffffff'] },
      { id: 'gameboy', label: 'Vier Grüntöne', luma: true, colors: ['#0f380f', '#306230', '#8bac0f', '#9bbc0f'] },
      { id: 'cga', label: 'Vier Farben Cyan', luma: false, colors: ['#000000', '#55ffff', '#ff55ff', '#ffffff'] },
      { id: 'pico8', label: 'Spielfarben 16', luma: false, colors: ['#000000', '#1d2b53', '#7e2553', '#008751', '#ab5236', '#5f574f', '#c2c3c7', '#fff1e8', '#ff004d', '#ffa300', '#ffec27', '#00e436', '#29adff', '#83769c', '#ff77a8', '#ffccaa'] },
      { id: 'c64', label: 'Heimcomputer 16', luma: false, colors: ['#000000', '#ffffff', '#880000', '#aaffee', '#cc44cc', '#00cc55', '#0000aa', '#eeee77', '#dd8855', '#664400', '#ff7777', '#333333', '#777777', '#aaff66', '#0088ff', '#bbbbbb'] },
      { id: 'sepia', label: 'Sepia', luma: true, colors: ['#2b1d0e', '#6b4a2b', '#b58b5a', '#efe0c0'] },
      { id: 'riso', label: 'Siebdruck Blau/Papier', luma: true, colors: ['#0b2d8f', '#efeae0'] },
      { id: 'fluoro', label: 'Neon-Rot/Nacht', luma: true, colors: ['#1a0b2e', '#ff3b1f'] },
      { id: 'mint', label: 'Mint/Tinte', luma: true, colors: ['#06242b', '#7ff0c5'] },
      { id: 'sunset', label: 'Sunset Duo', luma: true, colors: ['#2b0a3d', '#ffb347'] }
    ];

    C.CHARSETS = [
      ['classic', 'Klassisch', ' .:-=+*#%@'],
      ['blocks', 'Blöcke', ' ░▒▓█'],
      ['braille', 'Braille', ' ⠁⠃⠇⠧⠷⠿⡿⣿'],
      ['numbers', 'Zahlen', ' 1732546980'],
      ['symbols', 'Symbole', ' ·-+×*#%&@'],
      ['geo', 'Geometrisch', ' ○◐●'],
      ['dots', 'Punkte', ' .·:•●'],
      ['letters', 'Buchstaben', ' .coCOQ0@'],
      ['lines', 'Linien', ' -=≡╬█'],
      ['binary', 'Binär', ' 01'],
      ['custom', 'Eigene (max. 10)', '']
    ];

    /* ---------- basic image ops ---------- */
    function boxBlur(src, w, h, r) {
      if (r < 1) return src.slice();
      const tmp = new Uint8ClampedArray(src.length), out = new Uint8ClampedArray(src.length);
      const pass = (a, b, horiz) => {
        const len = horiz ? w : h, lines = horiz ? h : w, step = horiz ? 4 : w * 4, ls = horiz ? w * 4 : 4, div = 2 * r + 1;
        for (let l = 0; l < lines; l++) {
          const base = l * ls;
          for (let ch = 0; ch < 3; ch++) {
            let sum = 0;
            for (let k = -r; k <= r; k++) sum += a[base + clamp(k, 0, len - 1) * step + ch];
            for (let i = 0; i < len; i++) {
              b[base + i * step + ch] = sum / div;
              sum += a[base + Math.min(len - 1, i + r + 1) * step + ch] - a[base + Math.max(0, i - r) * step + ch];
            }
          }
        }
      };
      pass(src, tmp, true); pass(tmp, out, false);
      for (let i = 3; i < out.length; i += 4) out[i] = 255;
      return out;
    }
    C.boxBlur = boxBlur;

    // Original generalized-Kuwahara style filter: sectors around the pixel, gaussian weighted
    C.kuwahara = function (d, w, h, mode, rad) {
      rad = Math.max(1, Math.round(rad));
      const out = new Uint8ClampedArray(d.length);
      const lum = new Float32Array(w * h);
      for (let i = 0; i < w * h; i++) lum[i] = luma(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
      const S = mode === 1 ? 4 : 8;
      const sm = new Float64Array(S * 5);
      const sig = rad * 0.5, inv2 = 1 / (2 * sig * sig);
      // precompute sector index per offset and weights
      const size = 2 * rad + 1, secOf = new Int8Array(size * size).fill(-1), wt = new Float32Array(size * size);
      for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
        const k = (dy + rad) * size + dx + rad;
        if (dx * dx + dy * dy > rad * rad) continue;
        if (mode === 1) {
          // 4 overlapping quadrants: pick by sign; center pixel belongs to all (use quadrant 0)
          secOf[k] = (dx >= 0 ? 0 : 1) + (dy >= 0 ? 0 : 2);
          wt[k] = 1;
        } else {
          let a = Math.atan2(dy, dx); if (a < 0) a += Math.PI * 2;
          secOf[k] = Math.floor(((a + Math.PI / 8) % (Math.PI * 2)) / (Math.PI / 4)) % 8;
          wt[k] = Math.exp(-(dx * dx + dy * dy) * inv2);
        }
      }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        sm.fill(0);
        for (let dy = -rad; dy <= rad; dy++) {
          const yy = clamp(y + dy, 0, h - 1);
          for (let dx = -rad; dx <= rad; dx++) {
            const k = (dy + rad) * size + dx + rad, s = secOf[k];
            if (s < 0) continue;
            const j = yy * w + clamp(x + dx, 0, w - 1), q = wt[k], p = j * 4, o = s * 5;
            const L = lum[j];
            sm[o] += q; sm[o + 1] += q * d[p]; sm[o + 2] += q * d[p + 1]; sm[o + 3] += q * d[p + 2]; sm[o + 4] += q * L * L;
          }
        }
        // second pass needed for variance: use mean of squares trick
        let best = 0, bv = 1e18;
        for (let s = 0; s < S; s++) {
          const o = s * 5, q = sm[o]; if (q <= 0) continue;
          const mr = sm[o + 1] / q, mg = sm[o + 2] / q, mb = sm[o + 3] / q, ml = luma(mr, mg, mb);
          const v = sm[o + 4] / q - ml * ml;
          if (v < bv) { bv = v; best = s; }
        }
        const o = best * 5, q = sm[o] || 1, p = (y * w + x) * 4;
        out[p] = sm[o + 1] / q; out[p + 1] = sm[o + 2] / q; out[p + 2] = sm[o + 3] / q; out[p + 3] = 255;
      }
      return out;
    };

    // Contrast adaptive sharpen (own formulation): strength adapts to local min/max
    C.cas = function (d, w, h, amt) {
      const out = new Uint8ClampedArray(d.length);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const p = (y * w + x) * 4;
        const n = ((Math.max(0, y - 1)) * w + x) * 4, s = ((Math.min(h - 1, y + 1)) * w + x) * 4;
        const e = (y * w + Math.min(w - 1, x + 1)) * 4, wv = (y * w + Math.max(0, x - 1)) * 4;
        for (let c = 0; c < 3; c++) {
          const a = d[n + c], b = d[s + c], l = d[e + c], r = d[wv + c], m = d[p + c];
          const mn = Math.min(a, b, l, r, m), mx = Math.max(a, b, l, r, m);
          const amp = Math.sqrt(clamp(Math.min(mn, 255 - mx) / (mx || 1), 0, 1));
          const k = -amp * (0.125 + 0.075 * amt) * 1.0;
          const v = (m + k * (a + b + l + r)) / (1 + 4 * k);
          out[p + c] = v;
        }
        out[p + 3] = 255;
      }
      return out;
    };

    // o: {px unused, bright, contrast, gamma, sat, blur, sharp, cas, kuwa(0/1/2), kuwaR, invert}
    C.adjust = function (d, w, h, o) {
      if (o.kuwa) { const k = C.kuwahara(d, w, h, o.kuwa, o.kuwaR || 3); d.set(k); }
      if (o.blur > 0) d.set(boxBlur(d, w, h, Math.round(o.blur)));
      if (o.sharp > 0) {
        const b = boxBlur(d, w, h, 1);
        for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) d[i + c] = d[i + c] + o.sharp * (d[i + c] - b[i + c]);
      }
      if (o.cas > 0) d.set(C.cas(d, w, h, o.cas));
      const lut = new Uint8ClampedArray(256), g = 1 / Math.max(0.05, o.gamma || 1);
      const cc = clamp(o.contrast || 0, -99, 99) * 2.55, f = (259 * (cc + 255)) / (255 * (259 - cc)), br = (o.bright || 0) * 2.55;
      for (let i = 0; i < 256; i++) {
        let v = Math.pow(i / 255, g) * 255;
        v = (v - 128) * f + 128 + br;
        lut[i] = o.invert ? 255 - clamp(v, 0, 255) : v;
      }
      const sat = o.sat == null ? 1 : o.sat;
      for (let i = 0; i < d.length; i += 4) {
        let r = d[i], gg = d[i + 1], b = d[i + 2];
        if (sat !== 1) { const l = luma(r, gg, b); r = clamp(l + (r - l) * sat, 0, 255); gg = clamp(l + (gg - l) * sat, 0, 255); b = clamp(l + (b - l) * sat, 0, 255); }
        d[i] = lut[r | 0]; d[i + 1] = lut[gg | 0]; d[i + 2] = lut[b | 0]; d[i + 3] = 255;
      }
      return d;
    };

    /* ---------- palette extraction ---------- */
    function medianCut(px, n) {
      let boxes = [px];
      while (boxes.length < n) {
        let bi = -1, bs = -1, bch = 0;
        boxes.forEach((b, i) => {
          if (b.length < 2) return;
          const mn = [255, 255, 255], mx = [0, 0, 0];
          for (const p of b) for (let c = 0; c < 3; c++) { if (p[c] < mn[c]) mn[c] = p[c]; if (p[c] > mx[c]) mx[c] = p[c]; }
          for (let c = 0; c < 3; c++) { const s = (mx[c] - mn[c]) * Math.sqrt(b.length); if (s > bs) { bs = s; bi = i; bch = c; } }
        });
        if (bi < 0 || bs <= 0) break;
        const b = boxes[bi].slice().sort((a, c) => a[bch] - c[bch]), m = b.length >> 1;
        boxes.splice(bi, 1, b.slice(0, m), b.slice(m));
      }
      return boxes.map(b => { const s = [0, 0, 0]; for (const p of b) { s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; } return s.map(v => Math.round(v / b.length)); });
    }
    C.extractPalette = function (d, n, method) {
      n = clamp(n | 0, 2, 16);
      const total = d.length / 4, step = Math.max(1, Math.floor(total / 20000)), px = [];
      for (let i = 0; i < total; i += step) px.push([d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]);
      let pal = medianCut(px, n);
      if (method === 'kmeans') {
        for (let it = 0; it < 8; it++) {
          const sums = pal.map(() => [0, 0, 0, 0]);
          const sp = new Float32Array(pal.length * 3); pal.forEach((p, i) => { sp[i * 3] = p[0]; sp[i * 3 + 1] = p[1]; sp[i * 3 + 2] = p[2]; });
          for (const p of px) { const k = nearest(sp, pal.length, p[0], p[1], p[2]); const s = sums[k]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; }
          pal = pal.map((p, i) => sums[i][3] ? [Math.round(sums[i][0] / sums[i][3]), Math.round(sums[i][1] / sums[i][3]), Math.round(sums[i][2] / sums[i][3])] : p);
        }
      }
      pal.sort((a, b) => luma(a[0], a[1], a[2]) - luma(b[0], b[1], b[2]));
      return pal.map(p => C.rgbToHex(p[0], p[1], p[2]));
    };

    /* ---------- threshold maps ---------- */
    function nearest(sp, n, r, g, b) {
      let bi = 0, bd = 1e12;
      for (let k = 0, j = 0; k < n; k++, j += 3) {
        const dr = r - sp[j], dg = g - sp[j + 1], db = b - sp[j + 2], dd = dr * dr + dg * dg + db * db;
        if (dd < bd) { bd = dd; bi = k; }
      }
      return bi;
    }
    const _bay = {};
    function bayer(n) {
      if (_bay[n]) return _bay[n];
      let M = [[0, 2], [3, 1]], s = 2;
      while (s < n) {
        const N = s * 2, R = [];
        for (let y = 0; y < N; y++) { R.push([]); for (let x = 0; x < N; x++) {
          const v = 4 * M[y % s][x % s], q = (y >= s ? 1 : 0) * 2 + (x >= s ? 1 : 0);
          R[y].push(v + [0, 2, 3, 1][q]);
        } }
        M = R; s = N;
      }
      const out = new Float32Array(n * n);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) out[y * n + x] = (M[y][x] + 0.5) / (n * n);
      return (_bay[n] = out);
    }
    function rankMap(vals) {
      const n = vals.length, idx = Array.from({ length: n }, (_, i) => i);
      const key = vals.map((v, i) => v + hash2(i, 3, 7) * 1e-4);
      idx.sort((a, b) => key[a] - key[b]);
      const out = new Float32Array(n);
      idx.forEach((id, r) => { out[id] = (r + 0.5) / n; });
      return out;
    }
    let _cluster = null;
    function clusterTile() {
      if (_cluster) return _cluster;
      const v = [];
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) v.push(Math.cos(2 * Math.PI * (x + 0.5) / 8) + Math.cos(2 * Math.PI * (y + 0.5) / 8));
      return (_cluster = rankMap(v));
    }
    const _tiles = {};
    function tileMap(name) {
      if (_tiles[name]) return _tiles[name];
      const v = [];
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        let q = 0;
        if (name === 'brick') { const xs = (x + ((y >> 2) & 1) * 4) & 7; q = Math.min(y & 3, 3 - (y & 3), xs, 7 - xs); }
        else if (name === 'wave') q = (y + Math.round(2 * Math.sin(x * Math.PI / 4))) & 7;
        else if (name === 'dots') q = -Math.hypot(x - 3.5, y - 3.5);
        else q = ((x + y) & 3) + (((x >> 1) + (y >> 1)) & 1) * 4;
        v.push(q);
      }
      return (_tiles[name] = rankMap(v));
    }
    // void-and-cluster blue noise, generated once
    let _blue = null;
    C.blueNoise = function (n) {
      n = n || 64;
      if (_blue && _blue.n === n) return _blue.t;
      const N = n * n, R = 5, sigma = 1.5, rnd = mulberry32(12345);
      const kern = [];
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) kern.push([dx, dy, Math.exp(-(dx * dx + dy * dy) / (2 * sigma * sigma))]);
      let bin = new Uint8Array(N), en = new Float32Array(N);
      const add = (i, s) => {
        const x = i % n, y = (i / n) | 0;
        for (let k = 0; k < kern.length; k++) {
          const q = kern[k], j = ((y + q[1] + n) % n) * n + ((x + q[0] + n) % n);
          en[j] += s * q[2];
        }
      };
      const tightest = () => { let b = -1, bv = -1; for (let i = 0; i < N; i++) if (bin[i] && en[i] > bv) { bv = en[i]; b = i; } return b; };
      const voidest = () => { let b = -1, bv = 1e18; for (let i = 0; i < N; i++) if (!bin[i] && en[i] < bv) { bv = en[i]; b = i; } return b; };
      const K = Math.floor(N * 0.1);
      for (let c = 0; c < K;) { const i = (rnd() * N) | 0; if (!bin[i]) { bin[i] = 1; add(i, 1); c++; } }
      for (let it = 0; it < N; it++) {
        const c = tightest(); bin[c] = 0; add(c, -1);
        const v = voidest();
        if (v === c) { bin[c] = 1; add(c, 1); break; }
        bin[v] = 1; add(v, 1);
      }
      const protoBin = bin.slice(), protoEn = en.slice(), rank = new Float32Array(N);
      for (let r = K - 1; r >= 0; r--) { const c = tightest(); bin[c] = 0; add(c, -1); rank[c] = r; }
      bin = protoBin; en = protoEn;
      for (let r = K; r < N; r++) { const v = voidest(); bin[v] = 1; add(v, 1); rank[v] = r; }
      const t = new Float32Array(N);
      for (let i = 0; i < N; i++) t[i] = (rank[i] + 0.5) / N;
      _blue = { n, t };
      return t;
    };

    const fract = v => v - Math.floor(v);
    const tri = v => 1 - Math.abs(2 * fract(v) - 1);
    C.thresholdFn = function (algo, o) {
      o = o || {};
      const s = Math.max(1, Math.round(o.scale || 1)), seed = o.seed | 0, W = o.w || 64, H = o.h || 64;
      const tile = (M, tw, th) => (x, y) => M[(((y / s) | 0) % th) * tw + (((x / s) | 0) % tw)];
      let m = /^bayer(\d+)$/.exec(algo);
      if (m) { const n = +m[1]; return tile(bayer(n), n, n); }
      if (algo === 'cluster') return tile(clusterTile(), 8, 8);
      if (algo === 'custom') { const cm = o.matrix && Array.isArray(o.matrix.data) && o.matrix.data.length === o.matrix.n * o.matrix.n ? o.matrix : { n: 8, data: bayer(8) }; return tile(cm.data.map(v => 1 - v), cm.n, cm.n); }   // I7: eigene Matrix (Schwellwerte 0..1), ohne Angabe Bayer 8x8; hell, wenn Grau > Schwelle (wie im Shader; die CPU-Schwelle ist umgekehrt, daher 1 - v)
      if (algo === 'blue') return tile(C.blueNoise(64), 64, 64);
      if (algo === 'white') return (x, y) => hash2((x / s) | 0, (y / s) | 0, seed);
      if (algo.startsWith('tile-')) return tile(tileMap(algo.slice(5)), 8, 8);
      const p = Math.max(2, s);
      if (algo === 'lines-h') return (x, y) => tri(y / p);
      if (algo === 'lines-v') return (x, y) => tri(x / p);
      if (algo === 'lines-d') { const q = p * 1.414; return (x, y) => tri((x + y) / q); }
      if (algo === 'cross') { const q = p * 1.414; return (x, y) => Math.max(tri((x + y) / q), 0.55 * tri((x - y) / q)); }
      if (algo === 'checker') { const B = bayer(4); return (x, y) => 0.5 * ((((x / p) | 0) + ((y / p) | 0)) & 1) + 0.5 * B[(y & 3) * 4 + (x & 3)]; }
      if (algo === 'ign') return (x, y) => { x = (x / s) | 0; y = (y / s) | 0; return fract(52.9829189 * fract(0.06711056 * x + 0.00583715 * y)); };
      if (algo === 'moire') {
        const a = 0.35, b = 0.35 + 0.045, q = Math.max(3, s);
        return (x, y) => 0.5 * tri((x * Math.cos(a) + y * Math.sin(a)) / q) + 0.5 * tri((x * Math.cos(b) + y * Math.sin(b)) / (q * 1.05));
      }
      if (algo === 'spiral') {
        const q = Math.max(3, s), cx = W / 2, cy = H / 2;
        return (x, y) => tri(Math.hypot(x - cx, y - cy) / q + Math.atan2(y - cy, x - cx) / (Math.PI * 2) * 2);
      }
      throw new Error('unknown algo ' + algo);
    };

    /* ---------- dither engines ---------- */
    function prep(cfg) {
      const pal = cfg.palette.map(c => (typeof c === 'string' ? C.hexToRgb(c) : c));
      const n = pal.length, op = new Float32Array(n * 3), sp = new Float32Array(n * 3);
      pal.forEach((c, i) => {
        op[i * 3] = c[0]; op[i * 3 + 1] = c[1]; op[i * 3 + 2] = c[2];
        const l = cfg.luma ? luma(c[0], c[1], c[2]) : null;
        sp[i * 3] = l == null ? c[0] : l; sp[i * 3 + 1] = l == null ? c[1] : l; sp[i * 3 + 2] = l == null ? c[2] : l;
      });
      return { n, op, sp };
    }
    function toGray(src) {
      const d = new Uint8ClampedArray(src.length);
      for (let i = 0; i < src.length; i += 4) { const l = luma(src[i], src[i + 1], src[i + 2]); d[i] = d[i + 1] = d[i + 2] = l; d[i + 3] = 255; }
      return d;
    }
    function errorDiffusion(d, w, h, kern, P, strength, serp) {
      const N = w * h, R = new Float32Array(N), G = new Float32Array(N), B = new Float32Array(N);
      for (let i = 0; i < N; i++) { R[i] = d[i * 4]; G[i] = d[i * 4 + 1]; B[i] = d[i * 4 + 2]; }
      const out = new Uint8ClampedArray(N * 4), T = kern.dx.length, kdx = kern.dx, kdy = kern.dy, kw = kern.w;
      for (let y = 0; y < h; y++) {
        const rev = serp && (y & 1);
        for (let xi = 0; xi < w; xi++) {
          const x = rev ? w - 1 - xi : xi, i = y * w + x;
          const r = clamp(R[i], 0, 255), g = clamp(G[i], 0, 255), b = clamp(B[i], 0, 255);
          const bi = nearest(P.sp, P.n, r, g, b), o = bi * 3, j4 = i * 4;
          out[j4] = P.op[o]; out[j4 + 1] = P.op[o + 1]; out[j4 + 2] = P.op[o + 2]; out[j4 + 3] = 255;
          const er = (r - P.sp[o]) * strength, eg = (g - P.sp[o + 1]) * strength, eb = (b - P.sp[o + 2]) * strength;
          for (let t = 0; t < T; t++) {
            const nx = rev ? x - kdx[t] : x + kdx[t], ny = y + kdy[t];
            if (nx < 0 || nx >= w || ny >= h) continue;
            const j = ny * w + nx, q = kw[t];
            R[j] += er * q; G[j] += eg * q; B[j] += eb * q;
          }
        }
      }
      return out;
    }
    function ordered(d, w, h, fn, P, spread, bias) {
      const out = new Uint8ClampedArray(w * h * 4), amp = 255 * spread / (P.n <= 2 ? 1 : Math.cbrt(P.n)), b0 = bias * 127;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4, off = (fn(x, y) - 0.5) * amp + b0;
        const bi = nearest(P.sp, P.n, d[i] + off, d[i + 1] + off, d[i + 2] + off), o = bi * 3;
        out[i] = P.op[o]; out[i + 1] = P.op[o + 1]; out[i + 2] = P.op[o + 2]; out[i + 3] = 255;
      }
      return out;
    }
    // gradient map: luminance bands -> sorted palette entries (alternative to nearest quantization)
    C.gradientMap = function (d, w, h, palette, smooth) {
      const pal = palette.map(c => (typeof c === 'string' ? C.hexToRgb(c) : c)).sort((a, b) => luma(a[0], a[1], a[2]) - luma(b[0], b[1], b[2]));
      const n = pal.length, out = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < w * h; i++) {
        const l = luma(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) / 255 * (n - 1);
        let a, b, t = 0;
        if (smooth) { a = Math.min(n - 1, Math.floor(l)); b = Math.min(n - 1, a + 1); t = l - a; } else { a = b = Math.min(n - 1, Math.round(l)); }
        for (let c = 0; c < 3; c++) out[i * 4 + c] = pal[a][c] + (pal[b][c] - pal[a][c]) * t;
        out[i * 4 + 3] = 255;
      }
      return out;
    };
    // cfg: {algo, palette[], luma, serp, strength, spread, bias, scale, seed, mapMode}
    C.ditherImage = function (src, w, h, cfg) {
      if (cfg.mapMode === 'gradient') return C.gradientMap(src, w, h, cfg.palette, false);
      const P = prep(cfg), d = cfg.luma ? toGray(src) : src;
      const k = C.KERNELS[cfg.algo];
      if (k) return errorDiffusion(d, w, h, k, P, cfg.strength == null ? 1 : cfg.strength, cfg.serp !== false);
      const fn = C.thresholdFn(cfg.algo, { scale: cfg.scale, seed: cfg.seed, w, h, matrix: cfg.matrix });
      return ordered(d, w, h, fn, P, cfg.spread == null ? 1 : cfg.spread, cfg.bias || 0);
    };

    /* ---------- halftone ---------- */
    C.cmykFromRgb = function (r, g, b) {
      const k = 1 - Math.max(r, g, b) / 255;
      if (k >= 1) return [0, 0, 0, 1];
      return [(1 - r / 255 - k) / (1 - k), (1 - g / 255 - k) / (1 - k), (1 - b / 255 - k) / (1 - k), k];
    };
    // o: {outW,outH,cell,angle,sel:'lum'|'c'|'m'|'y'|'k', invert} -> Float32 stride 6: x,y,amt,r,g,b
    C.halftoneChannel = function (d, w, h, o) {
      const OW = o.outW, OH = o.outH, cell = Math.max(1, o.cell), a = o.angle * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
      const sx = w / OW, sy = h / OH, cx = OW / 2, cy = OH / 2, n = Math.ceil(Math.hypot(OW, OH) / 2 / cell) + 1, out = [];
      const sub = cell > 4 ? 1 : 0;
      for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
        const u = i * cell, v = j * cell, x = cx + u * ca - v * sa, y = cy + u * sa + v * ca;
        if (x < -cell || x > OW + cell || y < -cell || y > OH + cell) continue;
        let r = 0, g = 0, b = 0, c = 0;
        for (let q = -sub; q <= sub; q++) for (let p = -sub; p <= sub; p++) {
          const px = clamp(Math.floor((x + p * cell / 3) * sx), 0, w - 1), py = clamp(Math.floor((y + q * cell / 3) * sy), 0, h - 1), k = (py * w + px) * 4;
          r += d[k]; g += d[k + 1]; b += d[k + 2]; c++;
        }
        r /= c; g /= c; b /= c;
        let amt;
        if (o.sel === 'lum') { amt = 1 - luma(r, g, b) / 255; if (o.invert) amt = 1 - amt; }
        else amt = C.cmykFromRgb(r, g, b)['cmyk'.indexOf(o.sel)];
        if (amt < 0.02) continue;
        out.push(x, y, amt, r, g, b);
      }
      return out;
    };
    // geometry of one dot; returns null when too small
    C.dotGeom = function (shape, x, y, amt, cell, sc, angDeg) {
      amt = clamp(amt, 0, 1);
      const a = angDeg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
      const rot = (px, py) => [x + px * ca - py * sa, y + px * sa + py * ca];
      const poly = pts => ({ t: 'p', pts: pts.map(p => rot(p[0], p[1])) });
      let g;
      switch (shape) {
        case 'square': { const q = cell * 0.5 * Math.sqrt(amt) * sc; if (q < 0.1) return null; g = poly([[-q, -q], [q, -q], [q, q], [-q, q]]); break; }
        case 'diamond': { const q = cell * Math.sqrt(amt / 2) * sc; if (q < 0.1) return null; g = poly([[q, 0], [0, q], [-q, 0], [0, -q]]); break; }
        case 'line': { const L = cell * 0.55, t = cell * 0.5 * amt * sc; if (t < 0.08) return null; g = poly([[-L, -t], [L, -t], [L, t], [-L, t]]); break; }
        case 'cross': {
          const L = cell * 0.5 * sc, t = Math.min(L, cell * 0.45 * amt * sc); if (t < 0.08) return null;
          g = poly([[-t, -L], [t, -L], [t, -t], [L, -t], [L, t], [t, t], [t, L], [-t, L], [-t, t], [-L, t], [-L, -t], [-t, -t]]); break;
        }
        case 'ellipse': { const r = cell * 0.564 * Math.sqrt(amt) * sc; if (r < 0.1) return null; g = { t: 'e', x, y, rx: r * 1.45, ry: r / 1.45, a }; break; }
        default: { const r = cell * 0.564 * Math.sqrt(amt) * sc; if (r < 0.1) return null; g = { t: 'c', x, y, r }; }
      }
      return g;
    };

    /* ---------- ASCII ---------- */
    // o: {outW,outH,cell,ramp,offset,invert,dark(bool: ink is bright),edges,edgeThr}
    C.asciiCells = function (d, w, h, o) {
      const ramp = Array.from(o.ramp && o.ramp.length ? o.ramp : ' .:-=+*#%@'), L = ramp.length;
      const cw = o.cell * 0.62, ch = o.cell, cols = Math.max(1, Math.floor(o.outW / cw)), rows = Math.max(1, Math.floor(o.outH / ch));
      const x0 = (o.outW - cols * cw) / 2, y0 = (o.outH - rows * ch) / 2, sx = w / o.outW, sy = h / o.outH;
      const chars = new Array(cols * rows), rgb = new Uint8Array(cols * rows * 3), lines = [];
      const lumAt = (px, py) => { px = clamp(px | 0, 0, w - 1); py = clamp(py | 0, 0, h - 1); const k = (py * w + px) * 4; return luma(d[k], d[k + 1], d[k + 2]); };
      for (let r = 0; r < rows; r++) {
        let line = '';
        for (let c = 0; c < cols; c++) {
          const X0 = (x0 + c * cw) * sx, Y0 = (y0 + r * ch) * sy, X1 = X0 + cw * sx, Y1 = Y0 + ch * sy;
          let R = 0, G = 0, B = 0, n = 0;
          const stx = Math.max(1, (X1 - X0) / 3), sty = Math.max(1, (Y1 - Y0) / 3);
          for (let y = Y0; y < Y1; y += sty) for (let x = X0; x < X1; x += stx) {
            const px = clamp(x | 0, 0, w - 1), py = clamp(y | 0, 0, h - 1), k = (py * w + px) * 4;
            R += d[k]; G += d[k + 1]; B += d[k + 2]; n++;
          }
          n = n || 1; R /= n; G /= n; B /= n;
          let dens = luma(R, G, B) / 255;
          if (!o.dark) dens = 1 - dens;
          if (o.invert) dens = 1 - dens;
          let idx = Math.floor(dens * (L - 1) + 0.5);
          idx = ((idx + (o.offset | 0)) % L + L) % L;
          let glyph = ramp[idx];
          if (o.edges) {
            // Sobel on the cell centre picks a glyph along the edge direction
            const cx = (X0 + X1) / 2, cy = (Y0 + Y1) / 2, e = Math.max(1, sty);
            const tl = lumAt(cx - e, cy - e), t = lumAt(cx, cy - e), tr = lumAt(cx + e, cy - e), l = lumAt(cx - e, cy), rr = lumAt(cx + e, cy),
              bl = lumAt(cx - e, cy + e), b = lumAt(cx, cy + e), br = lumAt(cx + e, cy + e);
            const gx = (tr + 2 * rr + br) - (tl + 2 * l + bl), gy = (bl + 2 * b + br) - (tl + 2 * t + tr), mag = Math.hypot(gx, gy) / 4;
            if (mag > (o.edgeThr == null ? 40 : o.edgeThr)) {
              // edge direction is perpendicular to the gradient
              let ang = Math.atan2(gy, gx) + Math.PI / 2; ang = ((ang % Math.PI) + Math.PI) % Math.PI;
              const q = Math.round(ang / (Math.PI / 4)) % 4;
              glyph = ['-', '\\', '|', '/'][q];
            }
          }
          chars[r * cols + c] = glyph; line += glyph;
          const k = (r * cols + c) * 3; rgb[k] = R; rgb[k + 1] = G; rgb[k + 2] = B;
        }
        lines.push(line);
      }
      return { cols, rows, cw, ch, x0, y0, chars, rgb, lines };
    };

    /* ---------- SVG ---------- */
    C.svgBitmap = function (d, w, h, o) {
      const sc = (o && o.scale) || 1, key = i => (d[i] << 16) | (d[i + 1] << 8) | d[i + 2], freq = new Map();
      for (let i = 0; i < w * h; i++) { const k = key(i * 4); freq.set(k, (freq.get(k) || 0) + 1); }
      let bg = 0, bc = -1; freq.forEach((c, k) => { if (c > bc) { bc = c; bg = k; } });
      const paths = new Map(); let count = 0;
      for (let y = 0; y < h; y++) {
        let x = 0;
        while (x < w) {
          const k = key((y * w + x) * 4); let x2 = x + 1;
          while (x2 < w && key((y * w + x2) * 4) === k) x2++;
          if (k !== bg) { if (!paths.has(k)) paths.set(k, []); paths.get(k).push('M' + x + ' ' + y + 'h' + (x2 - x) + 'v1h-' + (x2 - x) + 'z'); count++; }
          x = x2;
        }
      }
      const hex = k => '#' + k.toString(16).padStart(6, '0');
      let s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '" width="' + w * sc + '" height="' + h * sc + '" shape-rendering="crispEdges"><rect width="' + w + '" height="' + h + '" fill="' + hex(bg) + '"/>';
      paths.forEach((p, k) => { s += '<path fill="' + hex(k) + '" d="' + p.join('') + '"/>'; });
      return { svg: s + '</svg>', count };
    };
    // dots: Float32/array stride 6; o:{shape,cell,scale,angle,ink,paper,colored,W,H}
    C.svgDots = function (dots, o) {
      const f = v => Math.round(v * 100) / 100;
      let s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + o.W + ' ' + o.H + '" width="' + o.W + '" height="' + o.H + '"><rect width="' + o.W + '" height="' + o.H + '" fill="' + o.paper + '"/><g fill="' + o.ink + '">';
      let count = 0;
      const cust = o.shape === 'custom' && o.loops && o.loops.length ? o.loops : null;   // I7: eigene Form als Pfad in <defs>, je Punkt ein <use> (Position, Drehung, Groesse)
      if (cust) s += '<defs><path id="cs" fill-rule="evenodd" d="' + cust.map(l => 'M' + l.map(p => p[0] + ' ' + p[1]).join('L') + 'Z').join('') + '"/></defs>';
      for (let i = 0; i < dots.length; i += 6) {
        if (cust) {
          const side = o.cell * 1.128 * Math.sqrt(clamp(dots[i + 2], 0, 1)) * o.scale; if (side < 0.2) continue;
          const fl = o.colored ? ' fill="' + C.rgbToHex(dots[i + 3], dots[i + 4], dots[i + 5]) + '"' : '';
          s += '<use href="#cs" transform="translate(' + f(dots[i]) + ' ' + f(dots[i + 1]) + ') rotate(' + f(o.angle) + ') scale(' + f(side) + ')"' + fl + '/>'; count++; continue;
        }
        const g = C.dotGeom(o.shape, dots[i], dots[i + 1], dots[i + 2], o.cell, o.scale, o.angle);
        if (!g) continue;
        const fill = o.colored ? ' fill="' + C.rgbToHex(dots[i + 3], dots[i + 4], dots[i + 5]) + '"' : '';
        if (g.t === 'c') s += '<circle cx="' + f(g.x) + '" cy="' + f(g.y) + '" r="' + f(g.r) + '"' + fill + '/>';
        else if (g.t === 'e') s += '<ellipse cx="' + f(g.x) + '" cy="' + f(g.y) + '" rx="' + f(g.rx) + '" ry="' + f(g.ry) + '" transform="rotate(' + f(g.a * 180 / Math.PI) + ' ' + f(g.x) + ' ' + f(g.y) + ')"' + fill + '/>';
        else s += '<polygon points="' + g.pts.map(p => f(p[0]) + ',' + f(p[1])).join(' ') + '"' + fill + '/>';
        count++;
      }
      return { svg: s + '</g></svg>', count };
    };

    return C;
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else { root.DotCore = factory(); root.DotCoreFactory = factory; }
})(typeof self !== 'undefined' ? self : this);
