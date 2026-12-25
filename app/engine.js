/* DOT LAB - WebGL2 render engine */
(function (root) {
  'use strict';
  const SH = root.DotShaders;

  const ALGO_ID = { bayer2: 0, bayer4: 1, bayer8: 2, bayer16: 3, cluster: 4, blue: 5, white: 6, ign: 7, 'lines-h': 8, 'lines-v': 9, 'lines-d': 10,
    cross: 11, checker: 12, brick: 13, wave: 14, dots: 15, weave: 16, spiral: 17, rings: 18, moire: 19, organic: 20, threshold: 21, custom: 22 };
  const MODE_ID = { raster: 0, ed: 1, halftone: 2, ascii: 3, mosaic: 4, none: 5, contour: 6 };
  const CMODE_ID = { luma: 0, nearest: 1, channels: 2, gradient: 3, original: 4 };
  const HTMODE_ID = { mono: 0, color: 1, cmyk: 2, rgb: 3 };
  const SHAPE_ID = { circle: 0, square: 1, diamond: 2, line: 3, ellipse: 4, cross: 5, triangle: 6, wave: 7, ring: 8, custom: 9 };
  const GEN_ID = { noise: 0, flow: 1, cellular: 2, gyroid: 3, truchet: 4, interfere: 5, kaleido: 6, lines: 7, grid: 8, golden: 9, smoke: 10, crystal: 11, honeycomb: 12, bloom: 13, sweep: 14,
    marble: 15, plaid: 16, curtain: 17, stitch: 18, chladni: 19, cassini: 20, topo: 21, eddy: 22, strata: 23, terrazzo: 24, woodgrain: 25 };
  const LENS_ID = { none: 0, z2: 1, inv: 2, mobius: 3, droste: 4, julia: 5, z3: 6, exp: 7, sine: 8, joukowski: 9, logpolar: 10, tile: 11 };
  const FINISH_ID = { none: 0, metal: 1, glass: 2, liquid: 3, molten: 4, paint: 5, watercolor: 6, charcoal: 7, ink: 8, ceramic: 9 };
  const SURF_ID = { none: 0, canvas: 1, paper: 2, concrete: 3, stone: 4, wood: 5, plaster: 6 };
  const SS_SHAPES = ['circle', 'square', 'diamond', 'triangle', 'plus', 'x', 'star', 'heart', 'ring', 'hexagon', 'hline', 'vline', 'slash', 'dot', 'empty'];
  const D2R = Math.PI / 180;
  const TRANSFER_ID = { srgb: 0, linear: 1, pq: 2, hlg: 3, slog3: 4, vlog: 5, logc3: 6, clog3: 7, gamma24: 8 };
  const GAMUT_ID = { rec709: 0, rec2020: 1, p3: 2, sgamut3cine: 3, vgamut: 4, awg3: 5 };
  const TONE_ID = { clip: 0, aces: 1, agx: 2, reinhard: 3, hable: 4 };
  const BLEND_ID = root.DotData.BLEND_ID; /* Quelle: D.BLEND_MODES (data.js) */

  const hex = h => { const n = parseInt(String(h).replace('#', ''), 16) || 0; return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  const lumOf = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

  function Engine(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 wird nicht unterstützt.');
    this.gl = gl; this.canvas = canvas;
    this.shaderErrors = {};
    const GC = root.DotGpuCaps;   /* Freigabe R4: Test-Schalter (nur mit ?gputest=...), Faehigkeiten einmal abfragen */
    if (GC) {
      let st = ''; try { st = root.localStorage ? root.localStorage.getItem('peppermoth.gputest') : ''; } catch (e) { /* ignore */ }
      const sw = GC.parseTest(root.location ? root.location.search : '', st); GC.patch(gl, sw); this.testSw = sw;
      if (sw.lose) setTimeout(() => { try { const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } catch (e) { /* ignore */ } }, sw.lose);
    }
    this.floatOK = !!gl.getExtension('EXT_color_buffer_float');
    gl.getExtension('OES_texture_float_linear');
    this.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    this.caps = GC ? GC.query(gl) : null;
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.progs = {}; this.rts = {};
    this.dummy = this._tex(1, 1, new Uint8Array([0, 0, 0, 255]));
    this.srcTex = this._tex(1, 1, new Uint8Array([128, 128, 128, 255]), true); this.srcSize = [1, 1];
    this.imgTex = null; this.imgSize = [1, 1];
    this.edTex = gl.createTexture(); this.edOk = false; this.edSize = [0, 0];
    this.atlas = null; this.atlasInfo = { n: 1, total: 5 };
    this.fluid = null;
    this.LT = {}; this.srcMix = 0; this.lut = null;
  }
  const E = Engine.prototype;

  E._tex = function (w, h, data, linear) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    const f = linear ? gl.LINEAR : gl.NEAREST;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };

  // start compiling in the driver's background threads (KHR_parallel_shader_compile) without blocking
  E.warm = function (names) {
    const gl = this.gl; this.pending = this.pending || {};
    if (!this.parExt) this.parExt = gl.getExtension('KHR_parallel_shader_compile') || false;
    for (const name of names) {
      if (this.progs[name] || this.pending[name] || !SH[name]) continue;
      const mk = (type, s) => { const sh = gl.createShader(type); gl.shaderSource(sh, s); gl.compileShader(sh); return sh; };
      const vs = mk(gl.VERTEX_SHADER, SH.vert), fs = mk(gl.FRAGMENT_SHADER, SH[name]), p = gl.createProgram();
      gl.attachShader(p, vs); gl.attachShader(p, fs); gl.bindAttribLocation(p, 0, 'aPos'); gl.linkProgram(p);
      this.pending[name] = { p, vs, fs };
    }
  };
  E.warmReady = function (name) {
    const pd = this.pending && this.pending[name];
    if (!pd) return true;
    return !this.parExt || this.gl.getProgramParameter(pd.p, this.parExt.COMPLETION_STATUS_KHR);
  };
  E.prog = function (name) {
    let P = this.progs[name]; if (P) return P;
    const gl = this.gl, src = SH[name]; if (!src) throw new Error('Shader fehlt: ' + name);
    let p;
    const pd = this.pending && this.pending[name];
    if (pd) {
      delete this.pending[name]; p = pd.p;
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ': ' + (gl.getShaderInfoLog(pd.fs) || gl.getProgramInfoLog(p)));
    } else {
      const mk = (type, s) => { const sh = gl.createShader(type); gl.shaderSource(sh, s); gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(name + ': ' + gl.getShaderInfoLog(sh)); return sh; };
      p = gl.createProgram();
      gl.attachShader(p, mk(gl.VERTEX_SHADER, SH.vert)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, src));
      gl.bindAttribLocation(p, 0, 'aPos'); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ': ' + gl.getProgramInfoLog(p));
    }
    const U = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); U[info.name.replace(/\[0\]$/, '')] = { loc: gl.getUniformLocation(p, info.name), type: info.type, size: info.size }; }
    P = this.progs[name] = { p, U };
    return P;
  };

  E.rt = function (name, w, h, opt) {
    opt = opt || {}; w = Math.max(1, w | 0); h = Math.max(1, h | 0);
    const gl = this.gl, f16 = opt.f16 && this.floatOK;
    let r = this.rts[name];
    if (r && r.w === w && r.h === h && r.f16 === f16) return r;
    if (!r) { r = this.rts[name] = { tex: gl.createTexture(), fb: gl.createFramebuffer() }; }
    gl.bindTexture(gl.TEXTURE_2D, r.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, f16 ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, f16 ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    const lin = opt.nearest ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, opt.mip ? gl.LINEAR_MIPMAP_LINEAR : lin);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, lin);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (opt.mip) gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindFramebuffer(gl.FRAMEBUFFER, r.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, r.tex, 0);
    r.w = w; r.h = h; r.f16 = f16; r.mip = !!opt.mip;
    return r;
  };

  /* Shader-Fehler auf fremden Treibern: nicht still schwarz. Einmal je Shader protokollieren (DotLog, in der Exe auch peppermoth.log) und der Oberflaeche melden. */
  E._shaderFail = function (name, er) {
    if (!this.shaderErrors) this.shaderErrors = {};
    if (this.shaderErrors[name]) return;
    const msg = String(er && er.message || er).slice(0, 600); this.shaderErrors[name] = msg;
    try { if (root.DotLog) root.DotLog.add('gpu', 'Shader ' + name + ' nicht uebersetzbar', msg); } catch (e) { /* ignore */ }
    try { const b = root.chrome && root.chrome.webview; if (b) b.postMessage({ cmd: 'log', text: 'Shader ' + name + ' nicht uebersetzbar: ' + msg.replace(/\s+/g, ' ') }); } catch (e) { /* ignore */ }
    try { if (typeof this.onShaderError === 'function') this.onShaderError(name, msg); } catch (e) { /* ignore */ }
  };

  E.pass = function (name, target, uni) {
    const gl = this.gl;
    if (this.shaderErrors && this.shaderErrors[name]) return;   /* auf dieser Grafikkarte nicht uebersetzbar: Durchgang entfaellt (Meldung kam schon) */
    let P;
    try { P = this.prog(name); } catch (er) { if (gl.isContextLost && gl.isContextLost()) return; this._shaderFail(name, er); return; }
    gl.useProgram(P.p);
    let unit = 0;
    for (const k in P.U) {
      const u = P.U[k]; let v = uni[k];
      if (u.type === gl.SAMPLER_2D) {
        const t = v ? (v.tex || v) : this.dummy;
        gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u.loc, unit); unit++;
        continue;
      }
      if (u.type === gl.SAMPLER_3D) {
        gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_3D, v || this.dummy3()); gl.uniform1i(u.loc, unit); unit++;
        continue;
      }
      if (v === undefined) continue;
      switch (u.type) {
        case gl.FLOAT: if (u.size > 1) gl.uniform1fv(u.loc, v); else gl.uniform1f(u.loc, +v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(u.loc, v); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(u.loc, v); break;
        case gl.FLOAT_VEC4: gl.uniform4fv(u.loc, v); break;
        case gl.INT: case gl.BOOL: gl.uniform1i(u.loc, v | 0); break;
        default: break;
      }
    }
    if (target) { gl.bindFramebuffer(gl.FRAMEBUFFER, target.fb); gl.viewport(0, 0, target.w, target.h); }
    else { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height); }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  E.mips = function (r) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, r.tex); gl.generateMipmap(gl.TEXTURE_2D); };

  /* ---------- sources ---------- */
  E.setSource = function (el, w, h) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.srcTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, el);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    this.srcSize = [w, h];
  };
  // upload helper: DOM drawable (img/canvas/video/ImageBitmap) or float RGBA data (bottom-up) as RGBA16F
  E._upload = function (tex, src, w, h, floatData) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (floatData) {
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.FLOAT, floatData);
    } else {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  };
  E.setSourceFloat = function (data, w, h) { this._upload(this.srcTex, null, w, h, data); this.srcSize = [w, h]; this.srcMix = 0; };
  E.setSource2 = function (el, mix) {
    if (!this.src2Tex) this.src2Tex = this._tex(1, 1, new Uint8Array(4), true);
    if (el && mix > 0) this._upload(this.src2Tex, el);
    this.srcMix = el ? mix : 0;
  };
  /* media layers: up to two frames per layer (for seamless crossfades) */
  E.layerFrame = function (uid, slot, src, w, h, floatData) {
    const L = this.LT[uid] || (this.LT[uid] = { t: [null, null], w: 1, h: 1, mix: 0 });
    if (!L.t[slot]) L.t[slot] = this.gl.createTexture();
    this._upload(L.t[slot], src, w, h, floatData);
    if (slot === 0) { L.w = w; L.h = h; }
  };
  E.layerMix = function (uid, mix) { const L = this.LT[uid]; if (L) L.mix = mix; };
  E.dropLayer = function (uid) { const L = this.LT[uid]; if (!L) return; L.t.forEach(t => t && this.gl.deleteTexture(t)); delete this.LT[uid]; };
  E.dummy3 = function () {
    if (this._d3) return this._d3;
    const gl = this.gl, t = this._d3 = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_3D, t); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, 1, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    return t;
  };
  E.setLut = function (lut) {
    const gl = this.gl;
    if (!lut) { this.lut = null; this.lutData = null; return; }
    this.lutData = lut.data;
    if (!this.lutTex) this.lutTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_3D, this.lutTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA16F, lut.size, lut.size, lut.size, 0, gl.RGBA, gl.FLOAT, lut.data);
    [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R].forEach(k => gl.texParameteri(gl.TEXTURE_3D, k, gl.CLAMP_TO_EDGE));
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this.lut = { size: lut.size, min: lut.min, max: lut.max };
  };
  E.setBlendImage = function (el, w, h) {
    const gl = this.gl;
    if (!this.imgTex) this.imgTex = this._tex(1, 1, new Uint8Array(4), true);
    gl.bindTexture(gl.TEXTURE_2D, this.imgTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, el);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
    this.imgSize = [w, h];
  };
  /* Stufe 10 F: Mischbild = Quelle, auf der GPU kopiert statt das Canvas ein zweites Mal hochzuladen (gleiche Bytes: beide Texturen mit gespiegelter Zeilenfolge aus demselben Canvas) */
  E.copySourceToBlend = function (w, h) {
    const gl = this.gl;
    if (!this.imgTex) this.imgTex = this._tex(1, 1, new Uint8Array(4), true);
    if (!this._cpFB) this._cpFB = gl.createFramebuffer();
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this._cpFB);
    gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.srcTex, 0);
    if (gl.checkFramebufferStatus(gl.READ_FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); return false; }
    gl.bindTexture(gl.TEXTURE_2D, this.imgTex);
    gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 0, 0, w, h, 0);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
    this.imgSize = [w, h];
    return true;
  };
  E.setBlue = function (t, n) {
    const d = new Uint8Array(n * n * 4);
    for (let i = 0; i < n * n; i++) { const v = Math.round(t[i] * 255); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
    this.blue = this._tex(n, n, d, false);
  };
  /* I7: eigene Matrix (Raster) und eigene Punktform (Halftone) als kleine Texturen. Hochgeladen wird nur bei geaenderter Matrix/Form (Schluessel),
     nicht bei jedem Bild. Rueckgabe: Matrix-Textur, wenn der Raster-Algorithmus "custom" aktiv ist, sonst null. customStats zaehlt Uploads (Tests). */
  E._texUpd = function (t, w, h, data, linear) {
    const gl = this.gl; if (!t) t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    const f = linear ? gl.LINEAR : gl.NEAREST;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  E.syncCustom = function (S) {
    const cm = root.DotCustom; if (!cm) return null;
    const st = this.customStats || (this.customStats = { matrix: 0, shape: 0 });
    if (S.mode === 'raster' && S.algo === 'custom') {
      const key = cm.matrixKey(S.matrix);
      if (key !== this.cmKey || !this.cmTex) { const m = cm.normalizeMatrix(S.matrix); this.cmTex = this._texUpd(this.cmTex, m.n, m.n, cm.matrixBytes(m), false); this.cmN = m.n; this.cmKey = key; st.matrix++; }
      return this.cmTex;
    }
    if (S.mode === 'halftone' && S.ht && S.ht.shape === 'custom') {
      const key = cm.shapeKey(S.ht.custom);
      if (key !== this.cshKey || !this.cshTex) { this.cshTex = this._texUpd(this.cshTex, cm.SN, cm.SN, cm.sdfBytes(cm.shapeBytes(S.ht.custom)), true); this.cshKey = key; st.shape++; }
    }
    return null;
  };
  // ascii error diffusion over the cell grid. lum: Float32Array top-down rows (0..1, already inverted/gamma'd),
  // dens: glyph ink coverage light->dark normalised 0..1. Serpentine Floyd-Steinberg, returns glyph index per cell.
  root.DotAsciiED = function (lum, cols, rows, dens, amt) {
    const n = dens.length, out = new Uint8Array(cols * rows), err = new Float32Array((cols + 2) * 2);
    let cur = 0, nxt = cols + 2; amt = Math.max(0, Math.min(1, amt));
    for (let y = 0; y < rows; y++) {
      err.fill(0, nxt, nxt + cols + 2);
      const rev = y & 1;
      for (let k = 0; k < cols; k++) {
        const x = rev ? cols - 1 - k : k, i = y * cols + x, t = lum[i] + err[cur + x + 1];
        let lo = 0, hi = n - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (dens[m] < t) lo = m + 1; else hi = m; }
        if (lo > 0 && Math.abs(dens[lo - 1] - t) < Math.abs(dens[lo] - t)) lo--;
        out[i] = lo;
        const q = (t - dens[lo]) * amt, d = rev ? -1 : 1;
        err[cur + x + 1 + d] += q * 7 / 16; err[nxt + x + 1 - d] += q * 3 / 16; err[nxt + x + 1] += q * 5 / 16; err[nxt + x + 1 + d] += q / 16;
      }
      err.fill(0, cur, cur + cols + 2);
      const tmp = cur; cur = nxt; nxt = tmp;
    }
    return out;
  };
  E.setAtlas = function (cv, n, total, dens) {
    const gl = this.gl;
    if (!this.atlas) this.atlas = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.atlas);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.atlasInfo = { n, total };
    if (dens) { const mx = Math.max(1e-6, dens[dens.length - 1]); this.atlasDens = Float32Array.from(dens, d => d / mx); }
  };
  E.uploadAIdx = function (data, w, h) {
    const gl = this.gl;
    if (!this.aIdxTex) this.aIdxTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.aIdxTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, data);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  };
  /* Text-Ebene ueber ein Bild legen (Stufe 6 D S4): mit tl.mat ueber DotMaterial.shade (Material nur innerhalb der Schrift), sonst Pass compose wie bisher */
  E.textCompose = function (tl, cv, inTex, out, g) {
    const ps = cv && cv.parts;
    if (!ps || !ps.length) return this.textCompose1(tl, cv, inTex, out, g);
    /* Stufe 12 A2: Bloecke mit Maske "Wo?" (texts.js parts) liegen auf eigenen Canvas: zuerst alles ohne Maske, dann je Block durch seine Maske darueber.
       Fehlt die Maske des Bildes (z. B. "Motiv" ohne Freistellen), wirkt der Block wie "Ueberall". */
    const T = g.T, W = g.W, H = g.H, Mk = typeof window !== 'undefined' ? window.DotMasks : null;
    let acc = this.textCompose1(tl, cv, inTex, this.rt(T('txb'), W, H), g);
    ps.forEach((p, i) => {
      const blk = p.id === 'main' ? tl : (tl.more || [])[+p.id.slice(1)], spec = blk && Mk ? Mk.normalize(blk.mask) : null;
      const full = this.textCompose1(tl, p.cv, acc, this.rt(T('txq' + i), W, H), g);
      acc = spec && g.R && this.maskAvail && this.maskAvail(spec, g.R) ? this.maskedMix(spec, acc, full, { W, H, T, R: g.R, k: g.k || 1 }, 'txm' + i) : full;
    });
    this.pass('copy', out, { uTex: acc });
    return out;
  };
  E.textCompose1 = function (tl, cv, inTex, out, g) {
    const M =typeof window !== 'undefined' && window.DotTexts && window.DotMaterial && window.DotMaterial.shade ? window.DotTexts.matOf(tl) : null;
    if (M) {
      const T = g.T;
      return window.DotMaterial.shade(this, { alpha: cv, chan: 'a', key: 'txMatAlpha', base: inTex, back: inTex, photo: inTex, mat: M.mat, env: M.env, amt: M.amt, relief: 1, W: g.W, H: g.H, k: g.k || 1, T: s => T('tx_' + s), out });
    }
    this.pass('compose', out, { uTex: inTex, uOver: this.overlayTex(cv, 'textTex') });
    return out;
  };
  E.overlayTex = function (cv, key) {
    const gl = this.gl;
    if (!this[key]) this[key] = this._tex(1, 1, new Uint8Array(4), true);
    gl.bindTexture(gl.TEXTURE_2D, this[key]);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    return this[key];
  };
  E.uploadED = function (data, w, h) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.edTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    this.edOk = true; this.edSize = [w, h];
  };
  E.readRegion = function (r, x, y, w, h) {
    const gl = this.gl, out = new Uint8Array(w * h * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, r.fb); gl.readPixels(x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, out);
    return out;
  };
  E.read = function (r) {
    const gl = this.gl, out = new Uint8Array(r.w * r.h * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, r.fb); gl.readPixels(0, 0, r.w, r.h, gl.RGBA, gl.UNSIGNED_BYTE, out);
    return out;
  };

  /* ---------- fluid (stable fluids, used to liquify the frame) ---------- */
  E.fluidInit = function (aspect) {
    if (!this.floatOK) return false;
    const sh = 160, sw = Math.max(16, Math.round(sh * aspect)), mh = 512, mw = Math.max(16, Math.round(mh * aspect));
    const f = this.fluid;
    if (f && f.sw === sw && f.sh === sh) return true;
    const o = { f16: true };
    this.fluid = { sw, sh, mw, mh, vel: [this.rt('flV0', sw, sh, o), this.rt('flV1', sw, sh, o)], pr: [this.rt('flP0', sw, sh, o), this.rt('flP1', sw, sh, o)],
      div: this.rt('flD', sw, sh, o), curl: this.rt('flC', sw, sh, o), map: [this.rt('flM0', mw, mh, o), this.rt('flM1', mw, mh, o)] };
    this.fluidReset();
    return true;
  };
  E.fluidReset = function () {
    const f = this.fluid; if (!f) return;
    const gl = this.gl;
    [f.vel[0], f.vel[1], f.pr[0], f.pr[1]].forEach(r => { gl.bindFramebuffer(gl.FRAMEBUFFER, r.fb); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); });
    this.pass('fl_ident', f.map[0], {}); this.pass('fl_ident', f.map[1], {});
    f.energy = 0;
  };
  E.fluidStep = function (dt, splats, p) {
    const f = this.fluid; if (!f) return;
    const tx = [1 / f.sw, 1 / f.sh], asp = f.sw / f.sh;
    let v = f.vel;
    const swapV = () => { v.reverse(); };
    for (const s of splats) {
      this.pass('fl_splat', v[1], { uSrc: v[0], uTexel: tx, uPt: [s.x, s.y], uVal: [s.dx, s.dy, 0], uRad: s.r, uAsp: asp }); swapV();
    }
    if (p.curl > 0) {
      this.pass('fl_curl', f.curl, { uVel: v[0], uTexel: tx });
      this.pass('fl_vort', v[1], { uVel: v[0], uCurl: f.curl, uCurlK: p.curl, uDt: dt, uTexel: tx }); swapV();
    }
    this.pass('fl_div', f.div, { uVel: v[0], uTexel: tx });
    this.pass('fl_scale', f.pr[1], { uSrc: f.pr[0], uK: 0.8, uTexel: tx }); f.pr.reverse();
    for (let i = 0; i < 18; i++) { this.pass('fl_pres', f.pr[1], { uP: f.pr[0], uDiv: f.div, uTexel: tx }); f.pr.reverse(); }
    this.pass('fl_grad', v[1], { uP: f.pr[0], uVel: v[0], uTexel: tx }); swapV();
    this.pass('fl_advect', v[1], { uVel: v[0], uSrc: v[0], uDt: dt, uDiss: p.diss, uTexel: tx }); swapV();
    this.pass('fl_map', f.map[1], { uVel: v[0], uSrc: f.map[0], uDt: dt, uRelax: p.relax, uTexel: tx }); f.map.reverse();
  };

  /* ---------- palette helpers ---------- */
  function palUniform(colors, mode) {
    let cols = colors.map(hex);
    if (mode === 'luma' || mode === 'gradient') cols = cols.slice().sort((a, b) => lumOf(a) - lumOf(b));
    const arr = new Float32Array(96);
    cols.slice(0, 32).forEach((c, i) => { arr[i * 3] = c[0]; arr[i * 3 + 1] = c[1]; arr[i * 3 + 2] = c[2]; });
    return { arr, n: Math.max(1, Math.min(32, cols.length)) };
  }
  E.palUniform = palUniform;

  /* ---------- main pipeline ---------- */
  // R = resolved settings, o = { ref:[RW,RH], k, time, frame, tag, toScreen, split, edMode:'async'|'sync', edSync(fn), edRequest(fn) }
  E.render = function (R, o) {
    if (R.xfade && !o.noFade && this.renderFade) return this.renderFade(R, o);   // F2: Stilwechsel-Ueberblendung (stylefade.js)
    if (!o.classic && this.renderGraph) {
      const CH = root.DotChain, G = R.graph;
      if (G && G.on && CH && CH.isFree(G)) return this.renderGraph(R, o);                       // freier Graph (Labor)
      if (G && G.on && !CH) return this.renderGraph(R, o);
      if (CH && !CH.mode.classic) return this.renderGraph(Object.assign({}, R, { graph: CH.forRender(R) }), o);   // T6: Studio-Kette
    }
    const k = o.k || 1, RW = o.ref[0], RH = o.ref[1];
    const W = Math.max(1, Math.round(RW * k)), H = Math.max(1, Math.round(RH * k));
    const T = n => (o.tag || '') + n;
    const time = o.time || 0;
    const baseIn = this.stageSource(R, o, W, H, T, time);
    const L = this.stageLook(R, o, baseIn, { W, H, k, T, time, RW, RH, R });
    let f = L.f;
    if (this.impStage) { const fi = this.impStage(f, { W, H, k, T, time, R, o, baseOrig: L.baseOrig }); if (fi) f = fi; }   /* Stufe 10 A: Haken fuer C (wandernde Zone nach Stil und Effekten): Textur oder null */
    if (this.macro) f = this.macro(R, f, L.baseOrig, { W, H, k, time, T, o });
    if (o.toScreen) {
      if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
      this.pass('final', null, { uTex: f, uOrig: o.cmp || L.baseOrig, uSplit: o.split == null ? -1 : o.split });
      this.last = { out: f, W, H };
    }
    return { out: f, W, H, LW: L.LW, LH: L.LH };
  };

  // 1-2: source (generator / image / video) placed into the frame, colour managed, plus "source" media layers
  E.stageSource = function (R, o, W, H, T, time, opt) {
    opt = opt || {};
    let src = this.srcTex, srcSize = this.srcSize;
    const gen = opt.gen || (R.src.kind === 'gen' ? R.gen : null);
    if (gen) {
      const G = gen, g = this.rt(T('gen'), W, H), grad = new Float32Array(24), gc = G.colors.slice(0, 8).map(hex);
      gc.forEach((c, i) => grad.set(c, i * 3));
      this.pass('gen', g, { uRes: [W, H], uTime: time * G.speed, uZoom: G.zoom, uWarp: G.warp, uSeed: G.seed, uCon: G.contrast, uType: GEN_ID[G.type] || 0, uOct: G.detail | 0,
        uGN: gc.length, uGrad: grad, uImg: this.imgTex, uImgSize: this.imgSize, uHasImg: this.imgTex && G.imgMix + G.liquify > 0 ? 1 : 0, uImgMix: G.imgMix, uLiq: G.liquify, uImgMode: G.imgMode, uGrain: G.grain,
        uType2: GEN_ID[G.type2] || 0, uMix2: G.mix2, uZoom2: G.zoom2, uBlend2: ['normal', 'multiply', 'screen', 'add', 'difference', 'overlay'].indexOf(G.blend2),
        uLens: LENS_ID[G.lens] || 0, uLensAmt: G.lensAmt, uSym: G.sym | 0, uFinish: FINISH_ID[G.finish] || 0, uFinAmt: G.finAmt, uRelief: G.relief,
        uSurf: SURF_ID[G.surf] || 0, uSurfAmt: G.surfAmt, uSurfSize: G.surfSize, uFour: 4, uOne: 1 });
      if (opt.gen) return g;
      src = g; srcSize = [W, H];
    }
    // place (format, crop, fluid map)
    const F = R.frame, base = this.rt(T('base'), W, H);
    const useMap = !!(this.fluid && R.fluid.on && !o.noFluid);
    const sMix = R.src.kind !== 'gen' && this.srcMix > 0 && this.src2Tex ? this.srcMix : 0;
    this.pass('place', base, { uSrc: src, uSrc2: sMix ? this.src2Tex : null, uMix: sMix, uMap: useMap ? this.fluid.map[0] : null, uUseMap: useMap ? 1 : 0, uSrcSize: srcSize, uOut: [W, H],
      uZoom: F.zoom, uRot: F.rot * D2R, uFit: F.fit === 'contain' ? 1 : 0, uOff: [F.ox, F.oy], uFlip: [F.flipX ? -1 : 1, F.flipY ? -1 : 1], uBg: hex(F.bg) });
    if (this.attrPlace && !opt.gen) this.attrPlace(R, o, W, H, T, useMap);   /* Stufe 9 D: Attribute des Erzeugers wie die Quelle platzieren (nur ASCII) */
    let baseIn = this.depthStage ? this.depthStage(R, o, base, W, H, T, useMap) : base;   // I2: Tiefen-Ebenen + Parallaxe (depth.js); ohne S.depth.on unveraendert
    // input colour management (HDR / log footage) + 3D LUT
    const CI = R.cin;
    if (CI && ((CI.transfer && CI.transfer !== 'srgb' && R.src.kind !== 'gen') || (CI.lut && this.lut && CI.lutAmt > 0))) {
      const bc = this.rt(T('basec'), W, H), lt = this.lut;
      this.pass('colorin', bc, { uTex: baseIn, uTr: R.src.kind === 'gen' ? 0 : TRANSFER_ID[CI.transfer] || 0, uGa: GAMUT_ID[CI.gamut] || 0, uTm: TONE_ID[CI.tone] || 0, uEv: CI.ev,
        uLut: CI.lut && lt ? this.lutTex : null, uLutOn: CI.lut && lt ? 1 : 0, uLutAmt: CI.lutAmt, uLutN: lt ? lt.size : 2, uLutMin: lt ? lt.min : [0, 0, 0], uLutMax: lt ? lt.max : [1, 1, 1] });
      baseIn = bc;
    }
    // media layers that become part of the source (they get stylised)
    if (!opt.noLayers) baseIn = this.layers(R, 'src', baseIn, W, H, o.k || 1, T);
    return baseIn;
  };

  // 3. adjust: tone/colour, blur, kuwahara, sharpen -> mipmapped image
  E.stageAdjust = function (A, input, W, H, k, T) {
    const a1 = this.rt(T('a1'), W, H, { mip: true }), a2 = this.rt(T('a2'), W, H, { mip: true });
    this.pass('adjust', a1, { uTex: input, uExp: A.exposure, uBright: A.bright / 200, uCon: Math.pow(2, A.contrast / 50), uGam: A.gamma, uSat: A.sat, uVib: A.vib,
      uHue: A.hue * D2R, uTemp: A.temp / 100, uTint: A.tint / 100, uInv: A.invert ? 1 : 0, uBlack: A.black / 255, uWhite: A.white / 255 });
    let cur = a1, oth = a2; const sw = () => { const t = cur; cur = oth; oth = t; };
    if (A.blur > 0.05) {
      this.pass('blur', oth, { uTex: cur, uDir: [1 / W, 0], uSigma: A.blur * k }); sw();
      this.pass('blur', oth, { uTex: cur, uDir: [0, 1 / H], uSigma: A.blur * k }); sw();
    }
    if (A.kuwa && A.kuwa !== 'off') {
      let ten = null;
      if (A.kuwa === 'aniso' && this.floatOK) {
        const t1 = this.rt(T('ten1'), W, H, { f16: true }), t2 = this.rt(T('ten2'), W, H, { f16: true });
        this.pass('tensor', t1, { uTex: cur, uPx: [1 / W, 1 / H] });
        this.pass('blur', t2, { uTex: t1, uDir: [1 / W, 0], uSigma: 2 * k }); this.pass('blur', t1, { uTex: t2, uDir: [0, 1 / H], uSigma: 2 * k });
        ten = t1;
      }
      this.pass('kuwahara', oth, { uTex: cur, uTen: ten, uPx: [1 / W, 1 / H], uR: Math.min(ten ? 12 : 24, A.kuwaR * k), uHard: A.kuwaHard, uQ: A.kuwaQ, uAlpha: A.kuwaAlpha,
        uAniso: ten ? 1 : 0, uZeta: A.kuwaZeta, uZero: 0.58 }); sw();
    }
    if (A.sharp > 0 || A.cas > 0) { this.pass('sharpen', oth, { uTex: cur, uPx: [1 / W, 1 / H], uSharp: A.sharp, uCas: A.cas }); sw(); }
    this.mips(cur);
    return cur;
  };

  // 4-5. pixel grid + stylisation (dither / halftone / ascii / mosaic / contour / shapes)
  E.stageStyle = function (S, C, img, o, g) {
    if (this.weatherStage) { const wi = this.weatherStage(img, g, o); if (wi) img = wi; }   /* Stufe 10 A: Haken fuer B (Wetter/Teilchen VOR dem Stil, forcesgl.js -> DotParticles.stage): Textur oder null */
    const r = this.styleCore(S, C, img, o, g);
    let sty = r.sty;
    /* Stufe 12 A2: Farbzone (C.mask, Chip "Wo?" im Fach Farbe): innen der Stil mit der echten Palette, aussen derselbe Stil mit neutraler Farbe (kit.js neutralCol).
       Nur mit gesetzter Zone, einem Stil, in dem die Palette wirkt (kit.js colorZoneOk) und vorhandener Maske; sonst genau der eine Lauf wie bisher. */
    const KT = root.DotKit, MK = root.DotMasks, cm = C && C.mask, sp = cm && MK ? MK.normalize(cm) : null;
    if (sp && g.R && KT && KT.colorZoneOk && KT.colorZoneOk({ style: S, col: C }) && this.maskAvail && this.maskAvail(sp, g.R)) {
      const g2 = Object.assign({}, g, { T: s => g.T('cz' + s) }), o2 = Object.assign({}, o, { grid: null });
      const r2 = this.styleCore(S, KT.neutralCol(C), img, o2, g2);
      sty = this.maskedMix(sp, r2.sty, sty, { W: g.W, H: g.H, T: g.T, R: g.R, k: g.k }, 'czm');
    }
    const sf = this.forceStage ? this.forceStage(sty, g, g.T) : null;   /* Stufe 10 A: Haken Kraefte "Federnd" (forcesgl.js): Textur oder null */
    return { sty: sf || sty, LW: r.LW, LH: r.LH };
  };
  E.styleCore = function (S, C, img, o, g) {
    const { W, H, k, T, time, RW, RH } = g;
    const mode = S.mode, px = Math.max(1, Math.round(S.px));
    const LW = Math.ceil(RW / px), LH = Math.ceil(RH / px);
    let low = null;
    if (mode === 'raster' || mode === 'ed' || mode === 'none') {
      low = this.rt(T('low'), LW, LH, { nearest: true });
      this.pass('down', low, { uTex: img, uSrcPx: [1 / W, 1 / H], uBlock: px * k });
      if (mode === 'ed') {
        if (o.edSync) { const out = o.edSync(this.read(low), LW, LH, S, C); this.uploadED(out, LW, LH); }
        else if (o.edRequest) o.edRequest(this, low, LW, LH, S, C);
      }
    }
    const pu = palUniform(C.colors, C.mode), sty = this.rt(T('sty'), W, H);
    const ht = S.ht, as = S.ascii, mo = S.mosaic, co = S.contour;
    const edOk = mode === 'ed' && this.edOk && this.edSize[0] === LW && this.edSize[1] === LH;
    const ai = this.atlasInfo;
    const at = mode === 'ascii' && this.attrStage ? this.attrStage(S, img, o, g) : null;   /* Stufe 9 D: Zellen-Textur der Erzeuger-Attribute, sonst null (dann unveraendert) */
    let aIdxOk = 0;
    if (mode === 'ascii' && as.render === 'diffuse' && as.diffuse > 0 && this.atlasDens && this.atlasDens.length === ai.n) {
      const cw = Math.max(2, as.cell), CW = Math.ceil(RW / cw), CH = Math.ceil(RH / cw);
      if (CW * CH <= 400000) {
        const al = this.rt(T('alow'), CW, CH, { nearest: true });
        this.pass('ascii_down', al, { uImg: img, uRef: [RW, RH], uCw: cw, uK: k });
        const px = this.read(al), L = new Float32Array(CW * CH), gm = as.gamma || 1;
        for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {   // gpu rows are bottom-up; diffuse top-down
          const i = ((CH - 1 - y) * CW + x) * 4; let l = (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255;
          if (as.invert) l = 1 - l; L[y * CW + x] = Math.pow(Math.min(1, Math.max(0, l)), gm);
        }
        const id = root.DotAsciiED(L, CW, CH, this.atlasDens, as.diffuse), up = new Uint8Array(CW * CH);
        for (let y = 0; y < CH; y++) up.set(id.subarray(y * CW, y * CW + CW), (CH - 1 - y) * CW);
        this.uploadAIdx(up, CW, CH); aIdxOk = 1;
      }
    }
    if (mode === 'sep') {     // I1: Separation in 1 bis 5 Platten (separation.js): Deckungen je Bildpunkt, Mipmaps, dann Raster je Platte
      const DS = root.DotSep, sp = S.sep, u = DS.uniforms(sp, C.colors, [RW, RH], sp.only | 0);
      let cA = null, cB = null;
      if (u.uN > 0) {
        cA = this.rt(T('sepA'), W, H, { mip: true });
        this.pass('sep_cov', cA, { uImg: img, uInk: u.uInk, uPaper: u.uPaper, uN: u.uN, uHalf: 0, uRidge: DS.RIDGE }); this.mips(cA);
        if (u.uN > 4) { cB = this.rt(T('sepB'), W, H, { mip: true }); this.pass('sep_cov', cB, { uImg: img, uInk: u.uInk, uPaper: u.uPaper, uN: u.uN, uHalf: 1, uRidge: DS.RIDGE }); this.mips(cB); }
      }
      this.pass('sep', sty, Object.assign({ uCovA: cA, uCovB: cB, uRef: [RW, RH], uK: k, uLod: Math.log2(Math.max(1, sp.cell * k * 0.7)) }, u));
    } else if (mode === 'shapes') {
      const ss = S.shapes, n = Math.max(1, Math.min(6, ss.bands.length)), sh = new Float32Array(6), sz = new Float32Array(6), th = new Float32Array(6), cl = new Float32Array(18);
      const tot = ss.bands.slice(0, n).reduce((a, b) => a + Math.max(0.01, b.w), 0); let acc = 0;
      ss.bands.slice(0, n).forEach((b, i) => { acc += Math.max(0.01, b.w); th[i] = i === n - 1 ? 1.01 : acc / tot; sh[i] = Math.max(0, SS_SHAPES.indexOf(b.shape)); sz[i] = b.size; cl.set(hex(b.color), i * 3); });
      this.pass('shapes', sty, { uImg: img, uRef: [RW, RH], uK: k, uCell: ss.cell, uJit: ss.jitter, uRot: ss.rot * D2R, uSpin: ss.spin, uHex: ss.hex ? 1 : 0, uSizeLum: ss.sizeLum,
        uColMode: ss.color === 'source' ? 1 : 0, uTime: time, uSwirl: ss.swirl, uN: n, uOne: 1, uShape: sh, uSize: sz, uT: th, uCol: cl, uBg: hex(ss.bg) });
    } else {
    const SU = {
      uImg: img, uLow: low, uEd: edOk ? this.edTex : null, uBlue: this.blue, uAtlas: this.atlas, uCMat: this.syncCustom(S), uCSdf: this.cshTex, uCMatN: this.cmN || 8,
      uRef: [RW, RH], uLowSize: [LW, LH], uK: k, uPx: px, uTime: time, uFrame: o.frame || 0, uSeed: S.seed,
      uLod: Math.log2(Math.max(1, ht.cell * k * 0.5)),
      uMode: MODE_ID[mode] != null ? MODE_ID[mode] : 0,
      uPal: pu.arr, uN: pu.n, uCMode: CMODE_ID[C.mode] || 0, uSpread: S.spread, uBias: S.bias, uLevels: C.levels, uCycle: C.cycle, uEdOk: edOk ? 1 : 0,
      uAlgo: ALGO_ID[S.algo] != null ? ALGO_ID[S.algo] : 2, uPat: S.period, uPatAng: S.angle * D2R, uTemporal: S.temporal ? 1 : 0, uScale: S.scale,
      uHtMode: HTMODE_ID[ht.mode] || 0, uHtShape: SHAPE_ID[ht.shape] || 0, uHtCell: ht.cell, uHtScale: ht.dot, uRough: ht.rough, uSoft: ht.soft, uMis: ht.mis,
      uHtInv: ht.invert ? 1 : 0, uGcr: ht.gcr, uHtAngM: ht.angle * D2R, uHtAng: [ht.angC * D2R, ht.angM * D2R, ht.angY * D2R, ht.angK * D2R],
      uInk: hex(ht.ink), uPaper: hex(ht.paper), uInkC: hex(ht.inkC), uInkM: hex(ht.inkM), uInkY: hex(ht.inkY), uInkK: hex(ht.inkK),
      uAcell: as.cell, uAn: ai.n, uAtotal: ai.total, uAoff: as.offset, uAedge: as.edges ? 1 : 0, uAthr: as.edgeThr, uAinv: as.invert ? 1 : 0, uAgam: as.gamma,
      uAcol: as.color === 'source' ? 1 : as.color === 'palette' ? 2 : 0, uFg: hex(as.fg), uBg: hex(as.bg),
      uAidx: aIdxOk ? this.aIdxTex : null, uAidxOk: aIdxOk, uAbgImg: +as.bgImg || 0, uAlift: +as.lift || 0, uAbold: 1 + Math.max(0, Math.min(3, +as.bold || 0)), uAar: Math.max(1, Math.min(3, +as.ar || 1)), uAcr: Math.max(0, Math.min(3, +as.crisp || 0)), uAblk: Math.max(0, Math.min(0.6, +as.black || 0)), uAhue: Math.max(0, Math.min(1, +as.hue || 0)), uAvz: Math.max(0.4, Math.min(1, +as.vz || 1)), uAdump: 0,
      uAttr: at ? at.cells : null, uAttrOk: at ? 1 : 0, uAttrRows: at ? at.rows : 0, uWord: at ? at.word : null, uWn: at ? at.wn : 0, uPartCol: at ? at.cols : undefined, uStarCol: at && at.cols && at.cols.star ? at.cols.star : [0.94, 0.92, 0.88],
      uMoType: mo.type === 'hex' ? 1 : mo.type === 'led' ? 2 : 0, uMoCell: mo.cell, uMoGap: mo.gap, uMoQuant: mo.quant ? 1 : 0, uGapCol: hex(mo.gapColor),
      uCoLevels: co.levels, uCoWidth: co.width, uCoFlow: co.flow, uCoMode: co.type === 'engrave' ? 1 : 0, uCoColor: co.color ? 1 : 0, uCoBlur: co.blur,
      uCoCell: co.cell, uCoWarp: co.warp, uCoInk: hex(co.ink), uCoPaper: hex(co.paper)
    };
    this.pass('style', sty, SU);
    /* Stufe 12 B (HTML-Export): dieselben Zeilen des ASCII-Shaders liefern je Zelle Zeichen, Zeichenfarbe und Zellengrund (ein Pixel je Zelle); gilt nur mit o.grid */
    if (mode === 'ascii' && o && o.grid && o.grid.CW) {
      const gr = o.grid, rd = m => { const r = this.rt(T('adump' + m), gr.CW, gr.CH, { nearest: true }); this.pass('style', r, Object.assign({}, SU, { uAdump: m })); return this.read(r); };
      gr.dump = { glyph: rd(1), fg: rd(2), bg: rd(3) };   /* spaetere Laeufe setzen uAdump wieder ueber SU (0) */
    }
    }
    return { sty, LW, LH };
  };

  // the full classic "look": text, lens, adjust, style, effects, overlay text, bg/top media layers
  E.stageLook = function (R, o, baseIn, g) {
    const { W, H, k, T, time } = g;
    const baseOrig = baseIn;
    const tl = R.text;
    if (tl && tl.on && !tl.after && o.textOverlay) {
      const cv = o.textOverlay(W, H, k, tl);
      if (cv) { const b2 = this.rt(T('base2'), W, H); this.textCompose(tl, cv, baseIn, b2, g); baseIn = b2; }
    }
    if (o.lens && o.lens.on) { const b3 = this.rt(T('base3'), W, H); this.pass('fx_lens', b3, { uTex: baseIn, uRes: [W, H], uTime: time, uPt: o.lens.pt, uRad: o.lens.rad, uStr: o.lens.str, uMode: o.lens.mode }); baseIn = b3; }
    const img = this.stageAdjust(R.adj, baseIn, W, H, k, T);
    /* Stufe 12 F, W5: Effekte mit pre: true laufen zwischen Bildkorrektur und Stil (fxpre.js); ohne solche Effekte ist alles wie vorher */
    const PF = root.DotFxPre, preL = PF && this.preFx ? PF.pre(R.fx) : null, hasPre = !!(preL && preL.length);
    const simg = hasPre ? this.preFx(preL, img, { W, H, k, time, base: baseOrig, img, T, overlay: o.overlay, geo: o.geo, R }) : img;
    const st = this.stageStyle(R.style, R.col, simg, o, g);
    let f = this.runFx(PF && this.preFx ? PF.post(R.fx) : R.fx, st.sty, { W, H, k, time, base: baseOrig, img, T, overlay: o.overlay, geo: o.geo, R });
    if (tl && tl.on && tl.after && o.textOverlay) { const cv = o.textOverlay(W, H, k, tl); if (cv) { const d = this.rt(T('txa'), W, H); this.textCompose(tl, cv, f, d, g); f = d; } }
    if (!g.noLayers) {
      const pp = [this.rt(T('lA'), W, H), this.rt(T('lB'), W, H)];
      const next = () => (f === pp[0] ? pp[1] : pp[0]);
      f = this.layers(R, 'bg', f, W, H, k, T, next);
      f = this.layers(R, 'top', f, W, H, k, T, next);
    }
    return { f, baseOrig, img, LW: st.LW, LH: st.LH };
  };

  // run an effect list on a texture (ping-pong targets per tag)
  E.runFx = function (list, f, ctx) {
    const { W, H, T } = ctx;
    ctx.prevUsed = false;
    const pp = [this.rt(T('fA'), W, H, { mip: true }), this.rt(T('fB'), W, H, { mip: true })];
    const next = () => (f === pp[0] ? pp[1] : pp[0]);
    for (const e of list || []) { if (e.on === false) continue; f = this.effect(e, f, next, ctx); }
    if (ctx.prevUsed) { const pv = this.rt(T('prev'), W, H); this.pass('copy', pv, { uTex: f }); }
    return f;
  };

  // O1: Uniforms des Pass 'layer' (gemeinsam fuer E.layers und die Ebenen mit eigenem Look in objects.js); outMode 1 = Ebene allein als Farbe + Alpha
  E.layerUni = function (R, L, tx, f, W, H, k, role, outMode) {
    const pc = role === 'bg' ? this.paperColor(R, L.paper, L.paperCol) : [0, 0, 0];
    const u = {
      uTex: f, uL0: tx.t[0], uL1: tx.mix > 0 ? tx.t[1] : null, uMixAB: tx.t[1] ? tx.mix : 0, uRes: [W, H], uLSize: [tx.w, tx.h],
      uPos: [L.x, L.y], uFlip: [L.flipX ? -1 : 1, L.flipY ? -1 : 1], uScale: L.scale, uAspect: L.stretch || 1, uRot: L.rot * D2R, uFit: { contain: 0, cover: 1, stretch: 2, free: 3 }[L.fit] || 0,
      uOpacity: L.opacity, uBlend: BLEND_ID[L.blend] || 0, uTile: L.tile ? 1 : 0,
      uExp: L.exp, uCon: Math.pow(2, L.con / 50), uSat: L.sat, uHue: L.hue * D2R, uTemp: L.temp / 100, uInv: L.invert ? 1 : 0, uDuo: L.duo, uDuoA: hex(L.duoA), uDuoB: hex(L.duoB),
      uKey: { none: 0, chroma: 1, luma: 2 }[L.key] || 0, uKeyCol: hex(L.keyCol), uKeyTol: L.keyTol, uKeySoft: L.keySoft, uSpill: L.spill, uLuma: [L.lumaLo, L.lumaHi],
      uMask: { rect: 0, ellipse: 1, rounded: 2, diamond: 3 }[L.mask] || 0, uFeather: L.feather, uRound: L.round, uEdge: { soft: 0, halftone: 1, bayer: 2, lines: 3 }[L.edge] || 0, uCell: L.cell, uK: k,
      uCrop: [L.cropL, L.cropR, L.cropT, L.cropB], uUnder: role === 'bg' ? 1 : 0, uPaper: pc, uPaperTol: L.paperTol,
      uTr: TRANSFER_ID[L.transfer] || 0, uGa: GAMUT_ID[L.gamut] || 0, uTm: TONE_ID[L.tone] || 0, uEv: L.ev, uPremul: 0
    };
    u.uOutMode = outMode ? 1 : 0;
    if (outMode) { u.uOpacity = 1; u.uBlend = 0; u.uUnder = 0; }
    return Object.assign(u, this.objUni ? this.objUni(L, R, k) : null);
  };
  // composite all visible layers of one role; returns the new frame texture
  E.layers = function (R, role, f, W, H, k, T, next) {
    const list = R.layers; if (!list || !list.length) return f;
    let flip = 0;
    for (const L of list) {
      if (!L.on || L.role !== role || L.opacity <= 0) continue;
      const tx = this.LT[L.uid]; if (!tx || !tx.t[0]) continue;
      let d;
      if (next) { d = next(); if (d === f) d = this.rt(T('lyx'), W, H); } else d = this.rt(T('ly' + (flip ^= 1)), W, H);
      this.pass('layer', d, this.layerUni(R, L, tx, f, W, H, k, role, 0));
      f = d;
    }
    return f;
  };
  // the colour a "background" layer replaces
  E.paperColor = function (R, mode, custom) {
    if (mode === 'custom') return hex(custom);
    const S = R.style, cols = R.col.colors.map(hex).sort((a, b) => lumOf(a) - lumOf(b));
    let dark = cols[0], light = cols[cols.length - 1];
    if (S.mode === 'halftone' && S.ht.mode !== 'rgb') { const a = hex(S.ht.ink), b = hex(S.ht.paper); if (lumOf(a) < lumOf(b)) { dark = a; light = b; } else { dark = b; light = a; } }
    else if (S.mode === 'ascii') { const a = hex(S.ascii.bg), b = hex(S.ascii.fg); dark = lumOf(a) < lumOf(b) ? a : b; light = lumOf(a) < lumOf(b) ? b : a; }
    else if (S.mode === 'shapes') dark = light = hex(S.shapes.bg);
    else if (S.mode === 'sep') dark = light = hex(S.sep.paper);
    else if (S.mode === 'mosaic') dark = light = hex(S.mosaic.gapColor);
    else if (S.mode === 'contour') { dark = hex(S.contour.ink); light = hex(S.contour.paper); }
    if (mode === 'light') return light;
    if (mode === 'dark') return dark;
    // auto: the ground of the style (ascii/shapes/mosaic), otherwise the colour that dominates the picture
    if (S.mode === 'ascii') return hex(S.ascii.bg);
    if (S.mode === 'shapes' || S.mode === 'mosaic' || S.mode === 'sep') return dark;
    const lum = R.srcLum == null ? 0.5 : R.srcLum;
    return lum < 0.5 ? dark : light;
  };

  E.effect = function (e, f, next, c) {
    // fA/fB (und die Pools der Masken) sind Mip-Ziele: nach dem Beschreiben ist die Mip-Kette veraltet (leer oder vom vorigen Effekt). Effekte, die verkleinernd lesen
    // (Glühen halbiert), sahen so ein falsches Bild ("Effekt nach Filmkorn wirkt nicht"). Hier, weil auch die Studio-Kette (chain.js) E.effect direkt aufruft.
    if (f && f.mip) this.mips(f);
    const p = e.p, W = c.W, H = c.H, k = c.k, res = [W, H], t = c.time;
    const run = (name, u) => { const d = next(); u.uTex = f; u.uRes = res; u.uTime = t; u.uK = k; this.pass(name, d, u); return d; };
    switch (e.id) {
      case 'glow': {
        const w2 = Math.ceil(W / 2), h2 = Math.ceil(H / 2), g1 = this.rt(c.T('g1'), w2, h2), g2 = this.rt(c.T('g2'), w2, h2);
        this.pass('fx_bright', g1, { uTex: f, uThr: p.thr });
        const s = p.rad * k / 2;
        this.pass('blur', g2, { uTex: g1, uDir: [1 / w2, 0], uSigma: s }); this.pass('blur', g1, { uTex: g2, uDir: [0, 1 / h2], uSigma: s });
        this.pass('blur', g2, { uTex: g1, uDir: [2 / w2, 0], uSigma: s }); this.pass('blur', g1, { uTex: g2, uDir: [0, 2 / h2], uSigma: s });
        return run('fx_add', { uGlow: g1, uAmt: p.amt, uTint: hex(p.tint), uDith: p.dith ? 1 : 0 });
      }
      case 'chroma': return run('fx_chroma', { uAmt: p.amt });
      case 'rgbsplit': return run('fx_split', { uAmt: p.amt * k, uAng: p.ang * D2R, uJit: p.jit });
      case 'scan': return run('fx_scan', { uPer: p.per, uDark: p.dark, uSpeed: p.speed });
      case 'crt': return run('fx_crt', { uCurve: p.curve, uMask: p.mask, uVig: p.vig, uScan: p.scan });
      case 'vhs': return run('fx_vhs', { uJit: p.jit, uBleed: p.bleed * k, uNoise: p.noise });
      case 'jpeg': { this.mips(f); return run('fx_jpeg', { uBlock: p.block, uAmt: p.amt, uShift: p.shift, uQ: p.q, uRate: p.rate, uSeed: p.seed }); }
      case 'sort': {
        const n = Math.round(p.len) | 0, dir = p.dir === 'v' ? 1 : 0;
        const a = this.rt(c.T('sA'), W, H, { nearest: true }), b = this.rt(c.T('sB'), W, H, { nearest: true });
        this.pass('copy', a, { uTex: f });
        let x = a, y = b;
        for (let i = 0; i < n; i++) { this.pass('fx_sort', y, { uTex: x, uParity: i & 1, uDir: dir, uLo: p.lo, uHi: p.hi, uRev: p.rev ? 1 : 0 }); const tt = x; x = y; y = tt; }
        const d = next(); this.pass('copy', d, { uTex: x, uRes: res, uTime: t, uK: k }); return d;   // run() wuerde uTex wieder auf f setzen und das sortierte Bild verwerfen
      }
      case 'wave': return run('fx_wave', { uAmp: p.amp, uFreq: p.freq, uSpeed: p.speed, uAxis: p.axis === 'y' ? 1 : 0 });
      case 'kaleido': return run('fx_kaleido', { uSeg: p.seg, uRot: p.rot * D2R, uZoom: p.zoom });
      case 'mirror': return run('fx_mirror', { uMode: ['x', 'y', 'xy'].indexOf(p.mode) });
      case 'grain': return run('fx_grain', { uAmt: p.amt, uSize: p.size, uColor: p.color ? 1 : 0 });
      case 'vignette': return run('fx_vig', { uAmt: p.amt, uSoft: p.soft, uCol: hex(p.col) });
      case 'tone': return run('fx_tone', { uOp: ['aces', 'reinhard', 'hable', 'uchimura', 'clamp'].indexOf(p.op), uExp: p.exp });
      case 'hue': return run('fx_hue', { uHue: p.hue * D2R, uSat: p.sat, uBri: p.bri });
      case 'ink': {
        const s1 = p.sigma * k, e1 = this.rt(c.T('e1'), W, H), e2 = this.rt(c.T('e2'), W, H);
        this.pass('dog', e1, { uTex: c.img, uDir: [1 / W, 0], uS1: s1, uS2: s1 * p.kk, uFirst: 1 });
        this.pass('dog', e2, { uTex: e1, uDir: [0, 1 / H], uS1: s1, uS2: s1 * p.kk, uFirst: 0 });
        this.pass('xdog', e1, { uTex: e2, uP: p.p, uEps: p.eps, uPhi: p.phi });
        return run('fx_ink', { uEdge: e1, uAmt: p.amt, uOnly: p.only ? 1 : 0, uInk: hex(p.ink), uPaperC: hex(p.paper) });
      }
      case 'blend': return run('fx_blend', { uOrig: c.base, uMode: p.mode in BLEND_ID ? BLEND_ID[p.mode] : -1, uAmt: p.amt });
      case 'edge': return run('fx_edge', { uThr: p.thr, uAmt: p.amt, uCol: hex(p.col) });
      case 'pixel': return run('fx_pixel', { uSize: p.size });
      case 'echo': {
        const pv = this.rts[c.T('prev')];
        c.prevUsed = true;
        if (!pv || pv.w !== W || pv.h !== H) return f;
        return run('fx_echo', { uPrev: pv, uMode: ['mix', 'trail', 'mosh'].indexOf(p.mode), uDecay: p.decay, uThr: p.thr });
      }
      case 'dots': return run('fx_bloomdots', { uCell: p.cell, uAmt: p.amt, uCol: hex(p.col) });
      case 'thermal': return run('fx_thermal', { uAmt: p.amt });
      case 'plexus': return run('fx_plexus', { uCell: p.cell, uThr: p.thr, uAmt: p.amt, uLine: p.line, uOnly: p.only ? 1 : 0, uCol: hex(p.col), uBgc: hex(p.bg) });
      case 'frame': {
        const gl = this.gl, m = p.margin * Math.min(W, H);
        if (!this.overTex) this.overTex = this._tex(1, 1, new Uint8Array(4), true);
        const cv = c.overlay ? c.overlay(W, H, k, p, m) : null;
        gl.bindTexture(gl.TEXTURE_2D, this.overTex);
        if (cv) { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); }
        else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
        return run('fx_frame', { uOver: this.overTex, uM: [m / W, m / H], uPaperC: hex(p.paper) });
      }
      case 'neoglow': return run('fx_neoglow', { uLen: p.len, uBri: p.bri, uRest: p.rest, uAng: p.ang * D2R, uThr: p.thr, uUsePal: p.pal ? 1 : 0, uBands: p.bands, uCol: hex(p.col) });
      case 'fire': return run('fx_fire', { uInt: p.int, uHeat: p.heat, uMotion: p.motion, uKeep: p.keep, uEdge: p.place === 'edges' ? 1 : 0, uPal: ['ember', 'inferno', 'blue'].indexOf(p.look) });
      case 'smear': return run('fx_smear', { uLen: p.len, uScale: p.scale, uAmt: p.amt, uRidge: p.ridge });
      case 'paper': return run('fx_paper', { uAmt: p.amt, uScale: p.scale, uAng: p.ang * D2R, uInk: p.ink });
      case 'slice': return run('fx_slice', { uAmt: p.amt, uCount: p.count, uRate: p.rate, uDens: p.dens, uRgb: p.rgb ? 1 : 0 });
      case 'sweep': return run('fx_sweep', { uSpeed: p.speed, uWidth: p.width, uAmt: p.amt, uDisp: p.disp, uCol: hex(p.col) });
      case 'curtain': return run('fx_curtain', { uLen: p.len, uThr: p.thr, uAmt: p.amt, uDir: ['down', 'up', 'both'].indexOf(p.dir) });
      case 'memory': { this.mips(f); const ai = this.atlasInfo; return run('fx_memory', { uAtlas: this.atlas, uAn: ai.n, uAtotal: ai.total, uMode: ['binary', 'echo', 'glyph'].indexOf(p.mode), uPitch: p.pitch, uCut: p.cut, uFeed: p.feed, uEnt: p.ent, uAmt: p.amt, uInkC: hex(p.ink), uPaperC: hex(p.paper), uAccC: hex(p.acc) }); }
      case 'bokeh': return run('fx_bokeh', { uRad: p.rad, uFocus: p.focus, uTilt: p.tilt, uHi: p.hi });
      case 'cvd': return run('fx_cvd', { uType: ['protan', 'deutan', 'tritan', 'achro'].indexOf(p.type), uAmt: p.amt });
      case 'geo': {
        if (!c.geo) return f;
        const ew = 192, eh = Math.max(8, Math.round(192 * H / W)), em = this.rt(c.T('em'), ew, eh, { nearest: true });
        this.pass('edgemap', em, { uTex: c.img, uPx: [1 / ew, 1 / eh] });
        const cv = c.geo(W, H, k, p, this.read(em), ew, eh, c.time);
        if (!cv) return f;
        return run('fx_over', { uOver: this.overlayTex(cv, 'geoTex'), uMode: ['normal', 'screen', 'multiply', 'overlay', 'difference', 'add'].indexOf(p.blend), uAmt: p.opacity });
      }
      default: { const X = root.DotFxExt && root.DotFxExt[e.id]; return X ? X(this, e, f, next, c, run) : f; }
    }
  };

  /* small separate engine for the decorative background */
  function BgRenderer(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: false });
    if (!gl) { this.ok = false; return; }
    this.ok = true;
    const eng = Object.create(Engine.prototype);
    eng.gl = gl; eng.canvas = canvas; eng.progs = {};
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    eng.vao = gl.createVertexArray(); gl.bindVertexArray(eng.vao); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    this.eng = eng;
  }
  BgRenderer.prototype.draw = function (u) {
    const gl = this.eng.gl; gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    this.eng.pass('bg', null, u);
  };

  root.DotEngine = Engine;
  root.DotBg = BgRenderer;
  root.DotHex = hex;
})(typeof self !== 'undefined' ? self : this);
