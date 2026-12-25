'use strict';
/* DOT LAB - Stufe 10 A: GPU-Seite der Kraefte ("Federnd") und Haken fuer B und C. Laedt nach engine.js, shaders.js und masks.js/zones.js.

   Federnd (P1): Nach dem Stil verschiebt ein Pass jeden Bildpunkt um die Antwort des Kraftfelds an seiner Stelle zur Zeit t:
     forces_field  rechnet das Feld (dieselbe Formel wie forces.js, gleiche Hash-Funktion mit ganzen Zahlen) in kleiner Aufloesung (96 Zellen breit,
                   RGBA16F) als gewichtete Summe von 12 verzoegerten Feldwerten (gedaempfter Schwinger: Nachhinken und Zurueckfedern);
                   die "Wo?"-Zonen der Kraefte kommen als Masken derselben kleinen Groesse hinein (hoechstens 4 verschiedene Zonen)
     forces_move   Bild bei (uv - Feld * DISP) abtasten: Punkte, Zeichen und Linien wandern mit dem Wind und federn zurueck
   Stelle: am Ende von E.stageStyle (engine.js), also in jedem Renderweg (klassisch, Studio-Kette, freier Graph) direkt nach dem Stil und vor den Effekten.
   Begruendung: so wandern die Punkte als Ganzes (Raster bleibt Raster), Glow/Echo/Koernung der Effekte liegen danach ueber dem bewegten Bild,
   Ebenen/Text bleiben stehen. Ohne wirkende Kraefte (R.forces.on aus, Verhalten "Starr", Erzeuger biegt sich selbst) kein Pass, kein Mehraufwand.

   Haken fuer die Folgebloecke (nur Aufrufer, die Module liefern den Inhalt):
     E.weatherStage(img, g, o) -> DotParticles.stage(eng, img, g, o)   Teilchen-Ebene VOR dem Stil (g = {W, H, k, T, time, RW, RH, R}); Textur oder null
     E.impStage(f, c)          -> DotImpulse.stage(eng, f, c)          wandernde Zone NACH Stil und Effekten (c = {W, H, k, T, time, R, o, baseOrig}); Textur oder null */
(function (root) {
  const SH = root.DotShaders, Eng = root.DotEngine, DF = root.DotForces;
  if (!SH || !SH._H || !Eng) return;
  const E = Eng.prototype, H = SH._H, FW = 96;

  SH.forces_field = H + `
uniform vec4 uF[48];
uniform int uN;
uniform float uT, uAspect, uDt, uSpring;
uniform float uW[12];
uniform sampler2D uZ0, uZ1, uZ2, uZ3;
const float MAXF = 3., GV = ${DF ? DF.GUST_V : 0.45};
uint hsh(int i, int sd){
  uint h = (uint(i) * 0x9E3779B1u) ^ (uint(sd) * 0x85EBCA6Bu);
  h ^= h >> 15u; h *= 0x2C1B3C6Du; h ^= h >> 12u; h *= 0x297A2D39u; h ^= h >> 15u;
  return h;
}
float hf(int i, int sd){ return float(hsh(i, sd) >> 8u) / 16777216.; }
float hf2(int ix, int iy, int sd){ int j = int(uint(ix) * 0x27D4EB2Fu + uint(iy) * 0x165667B1u); return hf(j, sd); }
float n1(float x, int sd){ float fl = floor(x); int i = int(fl); float f = x - fl; float u = f * f * (3. - 2. * f); return mix(hf(i, sd), hf(i + 1, sd), u); }
float n2(vec2 p, int sd){
  vec2 fl = floor(p); int ix = int(fl.x), iy = int(fl.y); vec2 f = p - fl; vec2 u = f * f * (3. - 2. * f);
  float a = hf2(ix, iy, sd), b = hf2(ix + 1, iy, sd), c = hf2(ix, iy + 1, sd), d = hf2(ix + 1, iy + 1, sd);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float zs(int s, vec2 uv){ if (s == 0) return texture(uZ0, uv).r; if (s == 1) return texture(uZ1, uv).r; if (s == 2) return texture(uZ2, uv).r; return texture(uZ3, uv).r; }
vec2 field(vec2 p, vec2 uv, float t){
  vec2 acc = vec2(0.);
  for (int i = 0; i < 8; i++) {
    if (i >= uN) break;
    vec4 A = uF[i * 6], B = uF[i * 6 + 1], C = uF[i * 6 + 2], D = uF[i * 6 + 3], Q = uF[i * 6 + 4];
    float ty = A.x, str = A.w;
    if (ty < .5 || str <= 0.) continue;
    float e = 1.;
    if (D.y > 0.) { float u = (t - D.x) / D.y; e = (u <= 0. || u >= 1.) ? 0. : (ty > 4.5 ? 1. : sin(PI * u)); }
    if (e <= 0.) continue;
    int sd = int(D.z + .5);
    vec2 v = vec2(0.);
    if (ty < 1.5) {
      vec2 dir = B.xy; float dl = length(dir); dir = dir / max(dl, 1e-6);
      vec2 pp = vec2(p.x * uAspect, p.y);
      float lam = .25 + 1.25 * B.z, s = dot(pp, dir), c = -pp.x * dir.y + pp.y * dir.x;
      float sw = s + lam * .8 * (n1(c / (lam * 1.3), sd + 11) - .5);
      float w = n1((sw - GV * t) / lam + 3.7, sd);
      float a = str * (1. - .6 * B.w + 1.5 * B.w * w * w);
      vec2 vv = dir;
      if (C.x > 0.) { float f = 2.6, k = .6 * C.x; vv += k * vec2(n2(vec2(pp.x * f + .55 * t, pp.y * f), sd + 21) - .5, n2(vec2(pp.x * f + 31.7, pp.y * f - .5 * t), sd + 22) - .5) * 2.; }
      v = vv * a;
    } else if (ty > 3.5 && ty < 4.5) {
      vec2 dir = B.xy; float dl = length(dir); dir = dir / max(dl, 1e-6); v = dir * str * .8;
    } else if (ty > 4.5) {
      float age = t - D.x;
      vec2 q = vec2((p.x - A.y) * uAspect, p.y - A.z); float L = length(q);
      if (age >= 0. && L > 1e-6) {
        float spd = Q.x, wd = Q.y, sf = max(Q.z, 1e-4), rch = Q.w, r = spd >= 0. ? spd * age : rch + spd * age, dd = L - r;
        float w = (1. - smoothstep(-.5 * sf, .5 * sf, dd)) * smoothstep(-wd - sf, -wd, dd) * (1. - smoothstep(rch - .15, rch, L));
        vec2 rd = q / L;
        float gm = 1. - .5 * B.w + B.w * n1(L * 2.5 - 1.2 * t + 7.3, sd + 31);
        if (ty < 5.5) {
          vec2 dir = B.xy; float dl = length(dir); dir = dir / max(dl, 1e-6);
          float cc = cos(uF[i * 6 + 5].x), wc = w * smoothstep(cc - .08, cc + .08, dot(rd, dir));
          vec2 vv = dir + .55 * rd; vv /= max(length(vv), 1e-6);
          v = vv * (str * 1.3 * wc * gm);
        } else { float sp = C.y < 0. ? -1. : 1.; v = -rd * (str * 1.2 * w * gm) * sp; }
      }
    } else {
      vec2 d = vec2((p.x - A.y) * uAspect, p.y - A.z); float r = length(d);
      if (r > 1e-6) {
        float R = .05 + .6 * B.z, q = r / R, f = q * exp(.5 * (1. - q * q));
        float gm = 1. - .5 * B.w + B.w * n1(t * .45 + 5.1, sd), m = str * 1.2 * f * gm, sp = C.y < 0. ? -1. : 1.;
        v = ty < 2.5 ? vec2(-d.y / r * m * sp, d.x / r * m * sp) : vec2(-d.x / r * m * sp, -d.y / r * m * sp);
      }
    }
    int zsl = int(floor(C.z + .5)); float z = 1.;
    if (zsl >= 0) { z = clamp(zs(zsl, uv), 0., 1.); if (C.w > .5) z = 1. - z; z *= D.w; }
    acc += v * e * z;
  }
  float m = length(acc); if (m > MAXF) acc *= MAXF / m;
  return acc;
}
void main(){
  vec2 p = vec2(vUv.x, 1. - vUv.y), acc = vec2(0.);
  if (uSpring > .5) { for (int j = 0; j < 12; j++) acc += uW[j] * field(p, vUv, uT - (float(j) + .5) * uDt); }
  else acc = field(p, vUv, uT);
  o = vec4(acc, 0., 1.);
}`;

  SH.forces_move = H + `
uniform sampler2D uTex, uFld; uniform float uAmp, uAspect;
void main(){
  vec2 d = texture(uFld, vUv).rg;
  vec2 duv = vec2(d.x / uAspect, -d.y) * uAmp;
  o = vec4(texture(uTex, vUv - duv).rgb, 1.);
}`;

  /* Feld in kleiner Aufloesung rechnen (RGBA16F, rg = Feld bzw. Antwort in Hoehen-Einheiten; Zeile 0 = unten). W, H = Ausgabegroesse, k = Skalierung gegen die Referenzgroesse.
     spring = true: Antwort des Schwingers (gewichtete Summe), false: Feld zur Zeit t selbst. Rueckgabe { rt, FW, FH } oder null (kein Gleitkomma-Ziel). */
  E.forceField = function (R, F, extra, t, W, Hh, k, T, spring) {
    if (!DF || !this.floatOK) return null;
    const pk = DF.pack(F, { extra }), fw = FW, fh = Math.max(8, Math.round(FW * Hh / W)), u = pk.u;
    const rt = this.rt(T('ffld'), fw, fh, { f16: true }), zt = [null, null, null, null];
    pk.specs.forEach((sp, i) => {
      const spec = { src: sp.src, inv: false, soft: sp.soft || 0 };
      if (this.maskAvail && this.maskAvail(spec, R)) zt[i] = this.maskRT(R, spec, fw, fh, (k || 1) * fw / W, s => T('fz' + i + s));
    });
    for (let j = 0; j < DF.MAX; j++) { const sl = u[j * DF.STRIDE + 10]; if (sl >= 0 && !zt[sl]) u[j * DF.STRIDE + 10] = -1; }   /* Zone gibt es nicht (mehr): Kraft wirkt ueberall */
    this.pass('forces_field', rt, { uF: u, uN: pk.n, uT: t, uAspect: W / Hh, uDt: DF.TAP_DT, uSpring: spring === false ? 0 : 1, uW: new Float32Array(DF.SW), uZ0: zt[0], uZ1: zt[1], uZ2: zt[2], uZ3: zt[3] });
    return { rt, FW: fw, FH: fh };
  };
  /* Pruefung: das Feld als Float32Array (RGBA je Zelle, Zeile 0 = unten) zuruecklesen */
  E.forceFieldRead = function (R, F, extra, t, W, Hh, spring) {
    const f = this.forceField(R, F, extra, t, W, Hh, 1, s => 'fr' + s, spring); if (!f) return null;
    const gl = this.gl, a = new Float32Array(f.FW * f.FH * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f.rt.fb); gl.readPixels(0, 0, f.FW, f.FH, gl.RGBA, gl.FLOAT, a);
    return { data: a, FW: f.FW, FH: f.FH };
  };

  /* Haken in stageStyle: verschobenes Bild oder null (dann bleibt der Stil unveraendert) */
  E.forceStage = function (sty, g, T) {
    const R = g && g.R, F = R && R.forces; if (!DF || !F) return null;
    const extra = DF.extraAt(R, g.time), MS = root.DotMakeSrc, canBend = !!(MS && MS.canBend && MS.canBend(R));
    if (DF.mode(F, canBend, extra.length > 0) !== 'spring') return null;
    const f = this.forceField(R, F, extra, g.time, g.W, g.H, g.k, T, true); if (!f) return null;
    const d = this.rt(T('stf'), g.W, g.H);
    this.pass('forces_move', d, { uTex: sty, uFld: f.rt, uAmp: DF.DISP, uAspect: g.W / g.H });
    return d;
  };

  /* Haken fuer B und C: rufen nur, was die Module liefern */
  E.weatherStage = function (img, g, o) { const P = root.DotParticles; return P && typeof P.stage === 'function' ? P.stage(this, img, g, o) || null : null; };
  E.impStage = function (f, c) { const I = root.DotImpulse; return I && typeof I.stage === 'function' ? I.stage(this, f, c) || null : null; };
})(typeof self !== 'undefined' ? self : this);
