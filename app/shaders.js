/* i18n-done (Stufe 15 B4): Treffer sind GLSL-Quelltext, keine Oberflaeche */
/* DOT LAB - GLSL shader sources (WebGL2) */
(function (root) {
  'use strict';
  const SH = {};
  SH.vert = `#version 300 es
in vec2 aPos; out vec2 vUv;
void main(){ vUv = aPos * .5 + .5; gl_Position = vec4(aPos, 0., 1.); }`;

  const H = `#version 300 es
precision highp float; precision highp int;
in vec2 vUv; out vec4 o;
#define PI 3.14159265359
#define TAU 6.28318530718
float lum(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + 1.), u.x), u.y); }
float tri(float x){ return 1. - abs(2. * fract(x) - 1.); }
`;

  SH.copy = H + `uniform sampler2D uTex; void main(){ o = vec4(texture(uTex, vUv).rgb, 1.); }`;

  /* source -> frame (format, crop, zoom, rotate, fluid uv map) */
  SH.place = H + `
uniform sampler2D uSrc, uMap; uniform float uUseMap, uZoom, uRot, uFit;
uniform vec2 uSrcSize, uOut, uOff, uFlip; uniform vec3 uBg;
void main(){
  vec2 uv = uUseMap > .5 ? texture(uMap, vUv).xy : vUv;
  float A = uOut.x / uOut.y, sa = uSrcSize.x / uSrcSize.y;
  vec2 p = (uv - .5) * vec2(A, 1.);
  p = rot(-uRot) * p; p /= uZoom; p *= uFlip;
  float hs = uFit > .5 ? min(1., A / sa) : max(1., A / sa);
  vec2 sz = vec2(sa * hs, hs);
  vec2 su = p / sz + .5;
  vec2 slack = max(vec2(0.), 1. - vec2(A, 1.) / (sz * uZoom)) * .5;
  su += uOff * slack;
  if (any(lessThan(su, vec2(0.))) || any(greaterThan(su, vec2(1.)))) { o = vec4(uBg, 1.); return; }
  o = vec4(texture(uSrc, su).rgb, 1.);
}`;

  SH.adjust = H + `
uniform sampler2D uTex;
uniform float uExp, uBright, uCon, uGam, uSat, uVib, uHue, uTemp, uTint, uInv, uBlack, uWhite;
vec3 hueRot(vec3 c, float a){ const vec3 k = vec3(.57735); float ca = cos(a); return c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1. - ca); }
void main(){
  vec3 c = texture(uTex, vUv).rgb;
  c *= exp2(uExp);
  c *= vec3(1. + .3 * uTemp, 1. + .15 * uTint, 1. - .3 * uTemp) / (1. + .1 * abs(uTint));
  c = (c - uBlack) / max(uWhite - uBlack, .01);
  c += uBright;
  c = (c - .5) * uCon + .5;
  c = pow(clamp(c, 0., 1.), vec3(1. / uGam));
  c = hueRot(c, uHue);
  float l = lum(c); c = mix(vec3(l), c, uSat);
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
  c = mix(vec3(l), c, 1. + uVib * (1. - (mx - mn)));
  c = clamp(c, 0., 1.);
  if (uInv > .5) c = 1. - c;
  o = vec4(c, 1.);
}`;

  SH.blur = H + `
uniform sampler2D uTex; uniform vec2 uDir; uniform float uSigma;
void main(){
  if (uSigma < .3) { o = texture(uTex, vUv); return; }
  int R = int(ceil(uSigma * 2.5)); vec4 s = vec4(0.); float ws = 0.;
  for (int i = -60; i <= 60; i++) { if (i < -R || i > R) continue;
    float w = exp(-float(i * i) / (2. * uSigma * uSigma)); s += texture(uTex, vUv + uDir * float(i)) * w; ws += w; }
  o = s / ws;
}`;

  SH.sharpen = H + `
uniform sampler2D uTex; uniform vec2 uPx; uniform float uSharp, uCas;
void main(){
  vec3 c = texture(uTex, vUv).rgb;
  vec3 n = texture(uTex, vUv + vec2(0, uPx.y)).rgb, s = texture(uTex, vUv - vec2(0, uPx.y)).rgb;
  vec3 e = texture(uTex, vUv + vec2(uPx.x, 0)).rgb, w = texture(uTex, vUv - vec2(uPx.x, 0)).rgb;
  if (uCas > 0.) {
    vec3 mn = min(c, min(min(n, s), min(e, w))), mx = max(c, max(max(n, s), max(e, w)));
    vec3 amp = sqrt(clamp(min(mn, 1. - mx) / max(mx, vec3(1e-4)), 0., 1.));
    vec3 wg = -amp / mix(8., 4.5, clamp(uCas, 0., 1.));
    vec3 r = (c + (n + s + e + w) * wg) / (1. + 4. * wg);
    c = mix(c, r, min(uCas, 1.) + max(uCas - 1., 0.) * 0.);
  }
  c += (c - (n + s + e + w) * .25) * uSharp * 2.;
  o = vec4(clamp(c, 0., 1.), 1.);
}`;

  /* structure tensor (Sobel) for the anisotropic Kuwahara filter */
  SH.tensor = H + `
uniform sampler2D uTex; uniform vec2 uPx;
vec3 t(float x, float y){ return texture(uTex, vUv + vec2(x, y) * uPx).rgb; }
void main(){
  vec3 gx = (-t(-1.,-1.) - 2.*t(-1.,0.) - t(-1.,1.) + t(1.,-1.) + 2.*t(1.,0.) + t(1.,1.)) * .25;
  vec3 gy = (-t(-1.,-1.) - 2.*t(0.,-1.) - t(1.,-1.) + t(-1.,1.) + 2.*t(0.,1.) + t(1.,1.)) * .25;
  o = vec4(dot(gx, gx), dot(gy, gy), dot(gx, gy), 1.);
}`;

  /* generalized / anisotropic Kuwahara with polynomial sector weights */
  SH.kuwahara = H + `
uniform sampler2D uTex, uTen; uniform vec2 uPx;
uniform float uR, uHard, uQ, uAlpha, uAniso, uZeta, uZero;
void main(){
  float A = 0., phi = 0.;
  if (uAniso > .5) {
    vec3 t = texture(uTen, vUv).xyz; float E = t.x, G = t.y, F = t.z;
    float D = sqrt((E - G) * (E - G) + 4. * F * F);
    float l1 = .5 * (E + G + D), l2 = .5 * (E + G - D);
    vec2 v = vec2(l1 - E, -F);
    v = length(v) > 1e-6 ? normalize(v) : vec2(0., 1.);
    phi = -atan(v.y, v.x);
    A = (l1 + l2 > 1e-6) ? (l1 - l2) / (l1 + l2) : 0.;
  }
  float a = uR * clamp((uAlpha + A) / uAlpha, .1, 2.), b = uR * clamp(uAlpha / (uAlpha + A), .1, 2.);
  float cp = cos(phi), sp = sin(phi);
  mat2 SR = mat2(.5 / a, 0., 0., .5 / b) * mat2(cp, -sp, sp, cp);
  int mx = int(ceil(sqrt(a * a * cp * cp + b * b * sp * sp)));
  int my = int(ceil(sqrt(a * a * sp * sp + b * b * cp * cp)));
  float zeta = uZeta, sz = sin(uZero), eta = (zeta + cos(uZero)) / (sz * sz);
  vec4 m[8]; vec3 s[8];
  for (int k = 0; k < 8; k++) { m[k] = vec4(0.); s[k] = vec3(0.); }
  for (int y = -26; y <= 26; y++) { if (y < -my || y > my) continue;
    for (int x = -26; x <= 26; x++) { if (x < -mx || x > mx) continue;
      vec2 v = SR * vec2(x, y);
      if (dot(v, v) > .25) continue;
      vec3 c = clamp(texture(uTex, vUv + vec2(x, y) * uPx).rgb, 0., 1.);
      float w[8]; float sum = 0., z, vxx, vyy;
      vxx = zeta - eta * v.x * v.x; vyy = zeta - eta * v.y * v.y;
      z = max(0., v.y + vxx); w[0] = z * z;
      z = max(0., -v.x + vyy); w[2] = z * z;
      z = max(0., -v.y + vxx); w[4] = z * z;
      z = max(0., v.x + vyy); w[6] = z * z;
      vec2 v2 = .70710678 * vec2(v.x - v.y, v.x + v.y);
      vxx = zeta - eta * v2.x * v2.x; vyy = zeta - eta * v2.y * v2.y;
      z = max(0., v2.y + vxx); w[1] = z * z;
      z = max(0., -v2.x + vyy); w[3] = z * z;
      z = max(0., -v2.y + vxx); w[5] = z * z;
      z = max(0., v2.x + vyy); w[7] = z * z;
      for (int k = 0; k < 8; k++) sum += w[k];
      float g = exp(-3.125 * dot(v, v)) / max(sum, 1e-6);
      for (int k = 0; k < 8; k++) { float wk = w[k] * g; m[k] += vec4(c * wk, wk); s[k] += c * c * wk; }
    }
  }
  vec4 outc = vec4(0.);
  for (int k = 0; k < 8; k++) {
    if (m[k].w <= 0.) continue;
    vec3 mu = m[k].rgb / m[k].w;
    vec3 va = abs(s[k] / m[k].w - mu * mu);
    float sig = va.r + va.g + va.b;
    float wk = 1. / (1. + pow(uHard * 1000. * sig, .5 * uQ));
    outc += vec4(mu * wk, wk);
  }
  o = vec4(outc.rgb / max(outc.w, 1e-6), 1.);
}`;

  /* box downsample into the pixel grid */
  // one sample per ascii cell, same lookup as the ascii stage (for cpu error diffusion)
  SH.ascii_down = H + `
uniform sampler2D uImg; uniform vec2 uRef; uniform float uCw, uK;
void main(){ vec2 cc = (floor(gl_FragCoord.xy) + .5) * uCw; o = vec4(textureLod(uImg, cc / uRef, log2(max(uCw * uK * .6, 1.))).rgb, 1.); }`;
  SH.down = H + `
uniform sampler2D uTex; uniform vec2 uSrcPx; uniform float uBlock;
void main(){
  int N = int(clamp(uBlock, 1., 6.)); vec3 s = vec3(0.);
  for (int j = 0; j < 6; j++) { if (j >= N) break;
    for (int i = 0; i < 6; i++) { if (i >= N) break;
      vec2 off = (vec2(i, j) + .5) / float(N) - .5;
      s += texture(uTex, vUv + off * uBlock * uSrcPx).rgb; } }
  o = vec4(s / float(N * N), 1.);
}`;

  /* XDoG: two gaussians of luminance in one separable pass */
  SH.dog = H + `
uniform sampler2D uTex; uniform vec2 uDir; uniform float uS1, uS2, uFirst;
void main(){
  int R = int(ceil(uS2 * 2.5)); float a1 = 0., a2 = 0., w1 = 0., w2 = 0.;
  for (int i = -40; i <= 40; i++) { if (i < -R || i > R) continue;
    vec4 t = texture(uTex, vUv + uDir * float(i));
    float v1 = uFirst > .5 ? lum(t.rgb) : t.r, v2 = uFirst > .5 ? v1 : t.g;
    float fi = float(i * i), k1 = exp(-fi / (2. * uS1 * uS1)), k2 = exp(-fi / (2. * uS2 * uS2));
    a1 += v1 * k1; w1 += k1; a2 += v2 * k2; w2 += k2; }
  o = vec4(a1 / w1, a2 / w2, 0., 1.);
}`;
  SH.xdog = H + `
uniform sampler2D uTex; uniform float uP, uEps, uPhi;
void main(){
  vec2 g = texture(uTex, vUv).rg;
  float D = (1. + uP) * g.x - uP * g.y;
  float e = D >= uEps ? 1. : 1. + tanh(uPhi * (D - uEps));
  o = vec4(vec3(clamp(e, 0., 1.)), 1.);
}`;

  /* Stufe 9 D: Richtung/Teil/Alter eines Erzeugers im ASCII-Stil (GLSL aus makeattr.js; ohne das Modul ein Rumpf, der nie greift) */
  const ATTR_GLSL = root.DotMakeAttr && root.DotMakeAttr.GLSL ? root.DotMakeAttr.GLSL : 'uniform sampler2D uAttr, uWord; uniform float uAttrOk, uWn, uAttrRows; uniform vec3 uPartCol[10]; vec4 attrPick(vec2 ci, float rows, float n, float wn){ return vec4(0.); } vec3 attrCol(float sl, float age){ return vec3(1.); }';
  /* main stylisation: raster dither / error diffusion / halftone / ascii / mosaic */
  SH.style = H + `
uniform sampler2D uImg, uLow, uEd, uBlue, uAtlas, uAidx;
uniform vec2 uRef, uLowSize; uniform float uK, uPx, uTime, uFrame, uSeed, uLod;
uniform int uMode;
// palette
uniform vec3 uPal[32]; uniform int uN, uCMode; uniform float uSpread, uBias, uLevels, uCycle, uEdOk;
// raster
uniform int uAlgo; uniform float uPat, uPatAng, uTemporal, uScale;
// halftone
uniform sampler2D uFld; uniform float uFldOn, uFldLo, uFldHi;   // I3: Feld steuert die Punktgroesse (Wert je Zelle)
uniform sampler2D uCMat, uCSdf; uniform int uCMatN;   // I7: eigene Matrix (Schwellwerte) und eigene Punktform (Distanzfeld 64x64)
uniform int uHtMode, uHtShape; uniform float uHtCell, uHtScale, uRough, uSoft, uMis, uHtInv, uGcr, uHtAngM;
uniform vec4 uHtAng; uniform vec3 uInk, uPaper, uInkC, uInkM, uInkY, uInkK;
// ascii
uniform float uAcell, uAn, uAoff, uAedge, uAthr, uAinv, uAtotal, uAgam, uAcol, uAidxOk, uAbgImg, uAlift, uAdump, uAbold, uAar, uAcr, uAblk, uAhue, uAvz; uniform vec3 uFg, uBg;
// mosaic
uniform int uMoType; uniform float uMoCell, uMoGap, uMoQuant; uniform vec3 uGapCol;

float bayer(ivec2 p, int lev){
  int v = 0;
  for (int i = 0; i < 4; i++) { if (i >= lev) break;
    int xi = (p.x >> i) & 1, yi = (p.y >> i) & 1; v = v * 4 + 2 * (xi ^ yi) + yi; }
  return (float(v) + .5) / float(1 << (2 * lev));
}
float fbm2(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 7.1; a *= .5; } return s / .9375; }
float thr(vec2 ip){
  float sc = max(1., floor(uScale));
  vec2 q = floor(ip / sc);
  ivec2 iq = ivec2(mod(q, 4096.));
  float P = max(2., uPat);
  vec2 r = rot(uPatAng) * ip / P;
  vec2 c = uLowSize * .5; vec2 d = ip - c;
  float t;
  if (uAlgo <= 3) t = bayer(iq, uAlgo + 1);
  else if (uAlgo == 4) { vec2 rr = rot(.7854) * ip / P; t = 1. - (.5 + .25 * (cos(TAU * rr.x) + cos(TAU * rr.y))); t = t * .98 + bayer(ivec2(ip), 2) * .02; }
  else if (uAlgo == 5) t = texelFetch(uBlue, ivec2(mod(q, 64.)), 0).r;
  else if (uAlgo == 6) t = hash12(q + uSeed * 17.31 + (uTemporal > .5 ? uFrame * 7.13 : 0.));
  else if (uAlgo == 7) t = fract(52.9829189 * fract(dot(q + (uTemporal > .5 ? vec2(5.588238 * uFrame) : vec2(0.)), vec2(.06711056, .00583715))));
  else if (uAlgo == 8) t = tri(r.y);
  else if (uAlgo == 9) t = tri(r.x);
  else if (uAlgo == 10) t = tri((r.x + r.y) * .7071);
  else if (uAlgo == 11) t = max(tri((r.x + r.y) * .7071), .55 * tri((r.x - r.y) * .7071));
  else if (uAlgo == 12) t = .5 * mod(floor(r.x) + floor(r.y), 2.) + .5 * bayer(iq, 2);
  else if (uAlgo == 13) { float y = r.y; float x = r.x + .5 * floor(y); vec2 f = fract(vec2(x, y)); t = min(1., min(min(f.x, 1. - f.x) * 3., min(f.y, 1. - f.y) * 5.)); }
  else if (uAlgo == 14) t = tri(r.y + .3 * sin(r.x * TAU));
  else if (uAlgo == 15) t = 1. - (.5 + .25 * (cos(TAU * r.x) + cos(TAU * r.y)));
  else if (uAlgo == 16) { vec2 cl = floor(r * 2.), f = fract(r * 2.); t = mod(cl.x + cl.y, 2.) < .5 ? tri(f.y * 2.) : tri(f.x * 2.); }
  else if (uAlgo == 17) t = tri(length(d) / P + atan(d.y, d.x) / TAU * 2.);
  else if (uAlgo == 18) t = tri(length(d) / P);
  else if (uAlgo == 19) { float a1 = .35, a2 = .395; t = .5 * tri((ip.x * cos(a1) + ip.y * sin(a1)) / P) + .5 * tri((ip.x * cos(a2) + ip.y * sin(a2)) / (P * 1.05)); }
  else if (uAlgo == 20) t = fbm2(ip / P + uSeed);
  else if (uAlgo == 22) { ivec2 cq = ivec2(mod(q, float(uCMatN))); t = texelFetch(uCMat, ivec2(cq.x, uCMatN - 1 - cq.y), 0).r; }   // I7: eigene Matrix, hell wenn Grau > Schwelle; Zeile 0 liegt oben (GL zaehlt von unten)
  else t = .5;
  if (uTemporal > .5 && uAlgo != 6 && uAlgo != 7) t = fract(t + uFrame * .618034);
  return t;
}
vec3 quant(vec3 c, float t){
  float tt = (t - .5) * uSpread;
  if (uCMode == 0) {
    float l = clamp(lum(c) + uBias * .5, 0., 1.) * float(uN - 1);
    float i0 = floor(l), f = l - i0;
    int idx = int(i0) + (f > .5 + tt ? 1 : 0);
    idx = clamp(idx, 0, uN - 1);
    if (uCycle != 0.) idx = int(mod(float(idx) + floor(uCycle), float(uN)));
    return uPal[idx];
  } else if (uCMode == 1) {
    vec3 cc = c + tt / pow(float(uN), 1. / 3.) + uBias * .5;
    float bd = 1e9; int bi = 0;
    for (int i = 0; i < 32; i++) { if (i >= uN) break;
      vec3 e = cc - uPal[i]; float dd = dot(e * e, vec3(.3, .59, .11));
      if (dd < bd) { bd = dd; bi = i; } }
    if (uCycle != 0.) bi = int(mod(float(bi) + floor(uCycle), float(uN)));
    return uPal[bi];
  } else if (uCMode == 2) {
    float L = max(uLevels, 2.) - 1.;
    return clamp(floor(c * L + .5 + tt + uBias * .5) / L, 0., 1.);
  } else if (uCMode == 3) {
    float l = fract(clamp(lum(c) + uBias * .5, 0., .9999) + uCycle / float(uN)) * float(uN - 1);
    int i0 = int(floor(l)); int i1 = min(i0 + 1, uN - 1);
    return mix(uPal[i0], uPal[i1], fract(l));
  }
  return c;
}
/* ---- halftone ---- */
float shapeD(vec2 l, float v, float cell, vec2 w, float s){
  float d;
  if (uHtShape == 0) d = length(l) - .7071 * cell * sqrt(v) * s;
  else if (uHtShape == 1) d = max(abs(l.x), abs(l.y)) - .5 * cell * sqrt(v) * s;
  else if (uHtShape == 2) d = (abs(l.x) + abs(l.y)) * .7071 - .7071 * cell * sqrt(v) * s;
  else if (uHtShape == 3) d = abs(l.y) - .5 * cell * v * s;
  else if (uHtShape == 4) d = (length(l * vec2(.72, 1.4)) - .62 * cell * sqrt(v) * s) * .8;
  else if (uHtShape == 5) { float wd = .5 * cell * v * .62 * s; d = min(max(abs(l.x) - .5 * cell, abs(l.y) - wd), max(abs(l.y) - .5 * cell, abs(l.x) - wd)); }
  else if (uHtShape == 6) { float r = .62 * cell * sqrt(v) * s; vec2 p = l; p.y += r * .25; const float k = 1.7320508; p.x = abs(p.x) - r; p.y = p.y + r / k;
    if (p.x + k * p.y > 0.) p = vec2(p.x - k * p.y, -k * p.x - p.y) / 2.; p.x -= clamp(p.x, -2. * r, 0.); d = -length(p) * sign(p.y); }
  else if (uHtShape == 7) d = abs(l.y + sin(w.x / cell * 1.3) * .22 * cell) - .5 * cell * v * s;
  else if (uHtShape == 9) { float sd = max(cell * sqrt(v) * s * 1.4142, 1e-4);   // I7: eigene Form; Distanzfeld 64x64, +-16 Pixel = 0..1, Seite = Durchmesser des Kreises
    vec2 uv = vec2(l.x / sd + .5, .5 - l.y / sd);
    d = (textureLod(uCSdf, clamp(uv, 0., 1.), 0.).r - .5) * .5 * sd + length(max(abs(l) - .5 * sd, 0.)); }
  else d = abs(length(l) - .3 * cell) - .25 * cell * v * s;
  return d;
}
float ink(vec3 c, int ch){
  if (ch == 0) return uHtInv > .5 ? lum(c) : 1. - lum(c);
  if (ch >= 5) return c[ch - 5];
  float K = (1. - max(c.r, max(c.g, c.b))) * uGcr;
  if (ch == 4) return K;
  float v = 1. - c[ch - 1];
  return clamp((v - K) / max(1. - K, 1e-3), 0., 1.);
}
float htChan(vec2 P, float ang, int ch, out vec3 dc){
  mat2 R = rot(ang), Ri = rot(-ang);
  vec2 q = Ri * P / uHtCell, ci = floor(q);
  float dmin = 1e9; dc = vec3(0.);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = ci + vec2(i, j) + .5;
    vec2 wc = R * (c * uHtCell);
    vec3 col = textureLod(uImg, wc / uRef, uLod).rgb;
    float v = ink(col, ch);
    if (v < .004) continue;
    float sc = uFldOn > .5 ? mix(uFldLo, uFldHi, textureLod(uFld, wc / uRef, 0.).r) : uHtScale;
    float d = shapeD((q - c) * uHtCell, v, uHtCell, P, sc);
    if (d < dmin) { dmin = d; dc = col; }
  }
  dmin += (fbm2(P * .25 + float(ch) * 13.7) - .5) * uRough * uHtCell * .6;
  float aa = .7 / uK + uSoft * uHtCell * .35;
  return 1. - smoothstep(-aa, aa, dmin);
}
vec3 halftone(vec2 P){
  vec3 dc;
  if (uHtMode <= 1) {
    float a = htChan(P, uHtAngM, 0, dc);
    vec3 ic = uHtMode == 1 ? dc : uInk;
    return mix(uPaper, ic, a);
  }
  if (uHtMode == 2) {
    vec3 col = uPaper;
    vec2 m = vec2(uMis);
    col *= mix(vec3(1.), uInkY, htChan(P + vec2(-m.x, -m.y * .5), uHtAng.z, 3, dc));
    col *= mix(vec3(1.), uInkC, htChan(P + vec2(m.x, 0.), uHtAng.x, 1, dc));
    col *= mix(vec3(1.), uInkM, htChan(P + vec2(0., m.y), uHtAng.y, 2, dc));
    col *= mix(vec3(1.), uInkK, htChan(P, uHtAng.w, 4, dc));
    return col;
  }
  vec3 col = uPaper * .08;
  float m = uMis;
  col = 1. - (1. - col) * (1. - vec3(1., 0., 0.) * htChan(P + vec2(m, 0.), uHtAng.x, 5, dc));
  col = 1. - (1. - col) * (1. - vec3(0., 1., 0.) * htChan(P + vec2(0., m), uHtAng.y, 6, dc));
  col = 1. - (1. - col) * (1. - vec3(0., 0., 1.) * htChan(P - vec2(m), uHtAng.z, 7, dc));
  return col;
}
/* ---- ascii ---- */
${ATTR_GLSL}
vec3 ascii(vec2 P){
  float cw = uAcell; vec2 cs = vec2(cw, cw * uAar), ci = floor(P / cs), cc = (ci + .5) * cs;   /* Stufe 16: uAar = Zellhoehe / Zellbreite (Standard 1) */
  float lod = log2(max(cw * uK * .6, 1.));
  vec3 col = textureLod(uImg, cc / uRef, lod).rgb;
  float l = lum(col); if (uAinv > .5) l = 1. - l;
  l = clamp((l - uAblk) / (1. - uAblk), 0., 1.);   /* Stufe 16: Schwarzpunkt (ascii.black, Standard 0 = unveraendert): dunkle Flaechen bleiben leer */
  l = pow(clamp(l, 0., 1.), uAgam);
  float n = uAn;
  float idx = floor(min(l, .9999) * n);
  if (uAidxOk > .5) idx = floor(texelFetch(uAidx, ivec2(ci), 0).r * 255. + .5);   // error-diffused glyph choice (cpu)
  idx = mod(idx + floor(uAoff), n);
  float g = idx;
  if (uAedge > .5) {
    float lx1 = lum(textureLod(uImg, (cc + vec2(cs.x, 0.)) / uRef, lod).rgb), lx0 = lum(textureLod(uImg, (cc - vec2(cs.x, 0.)) / uRef, lod).rgb);
    float ly1 = lum(textureLod(uImg, (cc + vec2(0., cs.y)) / uRef, lod).rgb), ly0 = lum(textureLod(uImg, (cc - vec2(0., cs.y)) / uRef, lod).rgb);
    vec2 gr = vec2(lx1 - lx0, ly1 - ly0);
    if (length(gr) > uAthr) {
      float a = mod(atan(gr.y, gr.x) + PI * .5, PI);
      g = n + mod(floor(a / (PI * .25) + .5), 4.);
    }
  }
  vec4 ak = vec4(0.);   // Erzeuger-Attribute (Richtung/Teil): nur mit uAttrOk, sonst bleibt alles wie oben
  if (uAttrOk > .5) { ak = attrPick(ci, uAttrRows, n, uWn); if (ak.y > .5 && ak.y < 1.5) g = ak.x; }
  vec2 lp = fract(P / cs);
  /* Stufe 16: bei hohen Zellen nur die mittlere Streifenbreite 1/uAar des Zeichenfeldes (Zeichen sind schmal); uAcr > 0 liest eine schaerfere Mip-Stufe (bei Standard unveraendert) */
  float grw = 1. / uAar;
  vec2 gu = vec2((g + .5 - grw * .5 + grw * lp.x) / uAtotal, .5 + (lp.y - .5) * uAvz);   /* uAvz < 1: nur die mittlere Hoehe des Zeichenfeldes (ascii.vz), die Zeichen fuellen die Zeile, weniger Zwischenraum */
  float gl = uAcr > 0. ? textureLod(uAtlas, gu, max(0., log2(64. / max(cs.y * uK, 1.)) - uAcr)).r : texture(uAtlas, gu).r;
  if (ak.y > 1.5) gl = texture(uWord, vec2((ak.x + lp.x) / uWn, lp.y)).r;
  gl = min(1., gl * uAbold);   /* Stufe 16: Zeichen kraeftiger (ascii.bold, Standard 0 = Faktor 1, Bild unveraendert); die Mip-Stufe nimmt duennen Strichen sonst den Kontrast */
  if (ak.y > .5) gl = min(1., gl * 1.7);   // kleine Zeichen der Form kraeftiger (die Mip-Stufe nimmt duennen Strichen den Kontrast)
  vec3 fg = uFg;
  if (uAcol > .5 && uAcol < 1.5) fg = ak.y > .5 ? attrCol(ak.w, ak.z) : col;
  if (uAhue > 0. && uAcol > .5 && uAcol < 1.5 && ak.y < .5) { float hm = max(fg.r, max(fg.g, fg.b)); fg = mix(fg, fg / max(hm, .04), uAhue * smoothstep(.03, .3, hm)); }   /* Stufe 16: Farbton der Quelle in voller Helligkeit (ascii.hue, Standard 0 = unveraendert) */
  else if (uAcol > 1.5) fg = quant(col, .5);
  // diffusor: the picture glows through the cell ground, glyphs light up like etched glass
  vec3 bg = mix(uBg, col * .55, uAbgImg);
  fg = mix(fg, 1. - (1. - fg) * (1. - fg), uAlift);
  /* Stufe 12 B: Auslesen fuer den HTML-Export (uAdump 1 = Zeichen, 2 = Zeichenfarbe, 3 = Zellengrund); Zelle ci aus gl_FragCoord (siehe main), sonst unveraendert */
  if (uAdump > .5) { if (uAdump < 1.5) return vec3(g / 255., ak.y > 1.5 ? 1. : 0., ak.y > 1.5 ? ak.x / 255. : 0.); return uAdump < 2.5 ? fg : bg; }
  return mix(bg, fg, gl);
}
/* ---- mosaic ---- */
vec3 mosaic(vec2 P){
  float cs = uMoCell; vec2 center; float edge;
  if (uMoType == 1) {
    vec2 s = vec2(1., 1.7320508) * cs;
    vec2 a = mod(P, s) - s * .5, b = mod(P - s * .5, s) - s * .5;
    vec2 g = dot(a, a) < dot(b, b) ? a : b;
    center = P - g;
    vec2 h = abs(g); edge = max(dot(h, normalize(vec2(1., 1.7320508))), h.x);
    edge = cs * .5 - edge;
  } else {
    vec2 ci = floor(P / cs); center = (ci + .5) * cs; vec2 l = P - center;
    edge = uMoType == 2 ? cs * .5 - length(l) : cs * .5 - max(abs(l.x), abs(l.y));
  }
  vec3 col = textureLod(uImg, center / uRef, log2(max(cs * uK * .5, 1.))).rgb;
  if (uMoQuant > .5) col = quant(col, .5);
  float gap = uMoGap * cs * .5;
  float aa = .7 / uK;
  float m = smoothstep(gap - aa, gap + aa, edge);
  if (uMoType == 2) col *= .85 + .15 * smoothstep(0., cs * .5, edge);
  return mix(uGapCol, col, m);
}
/* ---- contour lines / engraving ---- */
uniform float uCoLevels, uCoWidth, uCoFlow, uCoMode, uCoColor, uCoBlur, uCoCell, uCoWarp; uniform vec3 uCoInk, uCoPaper;
vec3 contour(vec2 P){
  float lod = log2(max(uCoBlur * uK, 1.));
  vec3 col = textureLod(uImg, P / uRef, lod).rgb; float l = lum(col);
  vec3 inkc = uCoColor > .5 ? col * .85 : uCoInk;
  float a;
  if (uCoMode < .5) {
    float v = l * uCoLevels + uTime * uCoFlow;
    float dv = abs(fract(v + .5) - .5);
    float pd = dv / max(fwidth(v), 1e-4);
    float w = uCoWidth * .5 * uK;
    a = 1. - smoothstep(w - .7, w + .7, pd);
    if (uCoColor > .5) inkc = col;
  } else {
    float cs = uCoCell;
    float v = (P.y + (l - .5) * uCoWarp * cs * 3. + sin(P.x / cs * .12 + l * 2.) * cs * .12 * uCoWarp) / cs + uTime * uCoFlow;
    float dv = abs(fract(v + .5) - .5);
    float th = (1. - l) * .5 * uCoWidth;
    float fw = max(fwidth(v), 1e-4);
    a = 1. - smoothstep(th - fw * .8, th + fw * .8, dv);
  }
  return mix(uCoPaper, inkc, a);
}
void main(){
  vec2 P = gl_FragCoord.xy / uK;
  if (uAdump > .5) P = (floor(gl_FragCoord.xy) + .5) * vec2(uAcell, uAcell * uAar);   /* Stufe 12 B: ein Pixel je ASCII-Zelle */
  vec3 c;
  if (uMode == 0 || uMode == 1 || uMode == 5) {
    vec2 ip = min(floor(P / uPx), uLowSize - 1.);
    vec3 src = texelFetch(uLow, ivec2(ip), 0).rgb;
    if (uMode == 1 && uEdOk > .5) c = texelFetch(uEd, ivec2(ip), 0).rgb;
    else if (uMode == 5) c = src;
    else c = quant(src, uMode == 1 ? .5 : thr(ip));
  }
  else if (uMode == 2) c = halftone(P);
  else if (uMode == 3) c = ascii(P);
  else if (uMode == 6) c = contour(P);
  else c = mosaic(P);
  o = vec4(c, 1.);
}`;

  /* ---------- post effects ---------- */
  const FX = H + `uniform sampler2D uTex; uniform vec2 uRes; uniform float uTime;\n` +
    `uniform sampler2D uFld; uniform float uFldOn, uFldLo, uFldHi;   // I3: Feld steuert einen Regler je Bildpunkt\nfloat fldv(float b){ return uFldOn > .5 ? mix(uFldLo, uFldHi, textureLod(uFld, vUv, 0.).r) : b; }\n`;
  SH.fx_bright = FX + `uniform float uThr;
void main(){ vec3 c = texture(uTex, vUv).rgb; float l = lum(c); float k = smoothstep(uThr, uThr + .25, l); o = vec4(c * k, 1.); }`;
  SH.fx_add = FX + `uniform sampler2D uGlow; uniform float uAmt; uniform vec3 uTint;
void main(){ vec3 c = texture(uTex, vUv).rgb, g = texture(uGlow, vUv).rgb; o = vec4(1. - (1. - c) * (1. - g * uTint * uAmt), 1.); }`;
  SH.fx_chroma = FX + `uniform float uAmt;
void main(){ vec2 d = (vUv - .5) * fldv(uAmt); o = vec4(texture(uTex, vUv + d).r, texture(uTex, vUv).g, texture(uTex, vUv - d).b, 1.); }`;
  SH.fx_split = FX + `uniform float uAmt, uAng, uJit;
void main(){ float j = 1. + uJit * (hash12(vec2(floor(uTime * 12.), 3.)) * 2. - 1.) * 2.;
  vec2 d = vec2(cos(uAng), sin(uAng)) * uAmt * j / uRes;
  o = vec4(texture(uTex, vUv + d).r, texture(uTex, vUv).g, texture(uTex, vUv - d).b, 1.); }`;
  SH.fx_scan = FX + `uniform float uPer, uDark, uSpeed, uK;
void main(){ vec3 c = texture(uTex, vUv).rgb; float y = gl_FragCoord.y / uK + uTime * uSpeed * 20.;
  float s = .5 + .5 * cos(TAU * y / uPer); o = vec4(c * (1. - uDark * s), 1.); }`;
  SH.fx_crt = FX + `uniform float uCurve, uMask, uVig, uScan, uK;
void main(){ vec2 cc = vUv - .5; float r2 = dot(cc, cc);
  vec2 uv = .5 + cc * (1. + uCurve * r2) / (1. + uCurve * .25);
  if (any(lessThan(uv, vec2(0.))) || any(greaterThan(uv, vec2(1.)))) { o = vec4(0., 0., 0., 1.); return; }
  vec3 c = texture(uTex, uv).rgb;
  int ph = int(mod(floor(gl_FragCoord.x / max(uK, 1.)), 3.));
  vec3 m = vec3(1. - uMask); m[ph] = 1.; c *= m * (1. + uMask * .6);
  c *= 1. - uScan * (.5 + .5 * cos(uv.y * uRes.y / uK * PI));
  vec2 q = uv * (1. - uv); float v = pow(q.x * q.y * 16., uVig * .6); c *= v;
  vec2 e = abs(uv - .5) * 2.; float corner = 1. - smoothstep(.96, 1., max(e.x * e.x * e.x, e.y * e.y * e.y) * 1.02);
  o = vec4(c * corner, 1.); }`;
  SH.fx_vhs = FX + `uniform float uJit, uBleed, uNoise, uK;
void main(){ float row = floor(gl_FragCoord.y / (2. * uK));
  float j = (vnoise(vec2(row * .07, uTime * 9.)) - .5) * uJit * .012;
  float band = smoothstep(.0, .04, abs(fract(vUv.y - uTime * .07) - .5) ); j += (1. - band) * uJit * .02 * (hash12(vec2(row, floor(uTime * 20.))) - .5);
  vec2 uv = vUv + vec2(j, 0.);
  vec3 c = texture(uTex, uv).rgb; vec3 acc = vec3(0.);
  for (int i = -4; i <= 4; i++) acc += texture(uTex, uv + vec2(float(i) * uBleed / uRes.x, 0.)).rgb;
  acc /= 9.;
  float y = lum(c); vec3 ch = acc - lum(acc);
  c = vec3(y) + ch * 1.15;
  c.r = mix(c.r, texture(uTex, uv + vec2(uBleed * 1.5 / uRes.x, 0.)).r, .5);
  float n = hash12(gl_FragCoord.xy + floor(uTime * 30.) * 31.);
  c += (n - .5) * uNoise * .35;
  if (hash12(vec2(row, floor(uTime * 24.))) > 1. - uNoise * .012) c += .5;
  o = vec4(clamp(c, 0., 1.), 1.); }`;
  SH.fx_jpeg = FX + `uniform float uBlock, uAmt, uShift, uQ, uRate, uSeed, uK;
vec3 toY(vec3 c){ return vec3(lum(c), (c.b - lum(c)) * .565, (c.r - lum(c)) * .713); }
vec3 fromY(vec3 y){ return vec3(y.x + 1.403 * y.z, y.x - .344 * y.y - .714 * y.z, y.x + 1.770 * y.y); }
void main(){ float B = uBlock * uK; vec2 P = gl_FragCoord.xy; vec2 b = floor(P / B);
  float ts = floor(uTime * uRate); float r = hash12(b + ts * 13.1 + uSeed);
  vec2 uv = vUv;
  if (r < uAmt) { vec2 sh = (hash22(b + 7. + ts) - .5) * uShift * B * vec2(6., 1.); uv += sh / uRes; }
  vec3 c = texture(uTex, uv).rgb;
  if (r < uAmt * 1.8) { vec3 y = toY(c); vec3 bc = toY(textureLod(uTex, (floor(uv * uRes / B) + .5) * B / uRes, log2(max(B, 1.))).rgb);
    y.yz = mix(y.yz, bc.yz, .85); y.x = floor(y.x * uQ + .5) / uQ;
    vec2 f = fract(P / B); y.x += (cos(f.x * PI * 7.) * cos(f.y * PI * 7.)) * .04 * (1. - r / (uAmt * 1.8));
    c = fromY(y); }
  if (r > 1. - uAmt * .25) c = c.gbr;
  o = vec4(clamp(c, 0., 1.), 1.); }`;
  SH.fx_sort = H + `uniform sampler2D uTex; uniform int uParity, uDir; uniform float uLo, uHi, uRev;
void main(){ ivec2 p = ivec2(gl_FragCoord.xy); ivec2 sz = textureSize(uTex, 0);
  int coord = uDir == 0 ? p.x : p.y;
  bool left = ((coord + uParity) & 1) == 0;
  ivec2 q = p + (uDir == 0 ? ivec2(left ? 1 : -1, 0) : ivec2(0, left ? 1 : -1));
  vec4 a = texelFetch(uTex, p, 0);
  if (q.x < 0 || q.y < 0 || q.x >= sz.x || q.y >= sz.y) { o = a; return; }
  vec4 b = texelFetch(uTex, q, 0);
  float la = lum(a.rgb), lb = lum(b.rgb);
  if (la < uLo || la > uHi || lb < uLo || lb > uHi) { o = a; return; }
  bool asc = uRev < .5;
  bool sw = left ? (asc ? la > lb : la < lb) : (asc ? lb > la : lb < la);
  o = sw ? b : a; }`;
  SH.fx_wave = FX + `uniform float uAmp, uFreq, uSpeed, uAxis;
void main(){ vec2 uv = vUv;
  if (uAxis < .5) uv.x += sin(uv.y * uFreq * TAU + uTime * uSpeed) * fldv(uAmp); else uv.y += sin(uv.x * uFreq * TAU + uTime * uSpeed) * fldv(uAmp);
  o = vec4(texture(uTex, uv).rgb, 1.); }`;
  SH.fx_kaleido = FX + `uniform float uSeg, uRot, uZoom;
void main(){ float A = uRes.x / uRes.y; vec2 p = (vUv - .5) * vec2(A, 1.);
  float r = length(p) / uZoom, a = atan(p.y, p.x) + uRot; float s = TAU / uSeg;
  a = mod(a, s); a = abs(a - s * .5);
  vec2 q = r * vec2(cos(a), sin(a)); vec2 uv = q / vec2(A, 1.) + .5;
  uv = abs(mod(uv + 1., 2.) - 1.);
  o = vec4(texture(uTex, uv).rgb, 1.); }`;
  SH.fx_grain = FX + `uniform float uAmt, uSize, uColor, uK;
void main(){ vec3 c = texture(uTex, vUv).rgb; vec2 g = floor(gl_FragCoord.xy / (uSize * uK)); float t = floor(uTime * 24.);
  vec3 n = uColor > .5 ? vec3(hash12(g + t), hash12(g + t + 17.), hash12(g + t + 41.)) : vec3(hash12(g + t * 1.7));
  o = vec4(clamp(c + (n - .5) * fldv(uAmt), 0., 1.), 1.); }`;
  SH.fx_vig = FX + `uniform float uAmt, uSoft; uniform vec3 uCol;
void main(){ vec3 c = texture(uTex, vUv).rgb; vec2 d = (vUv - .5) * vec2(uRes.x / uRes.y, 1.);
  float v = smoothstep(.85 - uSoft * .5, .25 - uSoft * .2, length(d)); o = vec4(mix(uCol, c, mix(1., v, uAmt)), 1.); }`;
  SH.fx_tone = FX + `uniform float uOp, uExp;
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
vec3 hable(vec3 x){ const float A = .15, B = .5, C = .1, D = .2, E = .02, F = .3; return ((x * (A * x + C * B) + D * E) / (x * (A * x + B) + D * F)) - E / F; }
vec3 uchimura(vec3 x){ const float P = 1., a = 1., m = .22, l = .4, c = 1.33, b = 0.;
  float l0 = ((P - m) * l) / a, S0 = m + l0, S1 = m + a * l0, C2 = (a * P) / (P - S1), CP = -C2 / P;
  vec3 w0 = 1. - smoothstep(0., m, x), w2 = step(m + l0, x), w1 = 1. - w0 - w2;
  vec3 T = m * pow(max(x / m, vec3(0.)), vec3(c)) + b, Sv = P - (P - S1) * exp(CP * (x - S0)), L = m + a * (x - m);
  return T * w0 + L * w1 + Sv * w2; }
void main(){ vec3 c = texture(uTex, vUv).rgb * exp2(uExp); int op = int(uOp + .5);
  if (op == 0) c = aces(c * .8);
  else if (op == 1) c = c / (1. + c) * 1.6;
  else if (op == 2) { c = hable(c * 4.) / hable(vec3(11.2)); }
  else if (op == 3) c = uchimura(c);
  else c = clamp(c, 0., 1.);
  o = vec4(clamp(c, 0., 1.), 1.); }`;
  SH.fx_hue = FX + `uniform float uHue, uSat, uBri;
vec3 hueRot(vec3 c, float a){ const vec3 k = vec3(.57735); float ca = cos(a); return c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1. - ca); }
void main(){ vec3 c = hueRot(texture(uTex, vUv).rgb, uHue); c = mix(vec3(lum(c)), c, uSat) * uBri; o = vec4(clamp(c, 0., 1.), 1.); }`;
  SH.fx_ink = FX + `uniform sampler2D uEdge; uniform float uAmt, uOnly; uniform vec3 uInk, uPaperC;
void main(){ vec3 c = texture(uTex, vUv).rgb; float e = texture(uEdge, vUv).r;
  vec3 base = uOnly > .5 ? uPaperC : c; o = vec4(mix(base, uInk, (1. - e) * uAmt), 1.); }`;
  SH.fx_edge = FX + `uniform float uThr, uAmt; uniform vec3 uCol;
float L(vec2 o){ return lum(texture(uTex, vUv + o / uRes).rgb); }
void main(){ vec3 c = texture(uTex, vUv).rgb; float gx = L(vec2(1, 0)) - L(vec2(-1, 0)), gy = L(vec2(0, 1)) - L(vec2(0, -1));
  float e = smoothstep(uThr, uThr + .15, length(vec2(gx, gy))); o = vec4(clamp(c + uCol * e * uAmt, 0., 1.), 1.); }`;
  SH.fx_pixel = FX + `uniform float uSize, uK;
void main(){ vec2 b = vec2(uSize * uK); vec2 p = (floor(gl_FragCoord.xy / b) + .5) * b; o = vec4(texture(uTex, p / uRes).rgb, 1.); }`;
  SH.fx_echo = FX + `uniform sampler2D uPrev; uniform float uMode, uDecay, uThr;
void main(){ vec3 c = texture(uTex, vUv).rgb; int m = int(uMode + .5);
  if (m == 0) { vec3 p = texture(uPrev, vUv).rgb; o = vec4(mix(c, p, uDecay), 1.); return; }
  if (m == 1) { vec3 p = texture(uPrev, vUv).rgb; o = vec4(max(c, p * uDecay), 1.); return; }
  vec2 fl = (vec2(vnoise(vUv * 6. + uTime * .3), vnoise(vUv * 6. + 9.1 - uTime * .3)) - .5) * .006;
  vec3 p = texture(uPrev, vUv + fl).rgb;
  o = vec4(length(c - p) > uThr ? c : mix(p, c, 1. - uDecay), 1.); }`;
  SH.fx_bloomdots = FX + `uniform float uCell, uAmt, uK; uniform vec3 uCol;
void main(){ vec3 c = texture(uTex, vUv).rgb; float cs = uCell * uK; vec2 P = rot(.785) * gl_FragCoord.xy / cs;
  vec2 l = fract(P) - .5; float r = sqrt(clamp(1. - lum(c), 0., 1.)) * .62; float d = length(l) - r;
  float a = 1. - smoothstep(-.06, .06, d); o = vec4(mix(c, c * mix(vec3(1.), uCol, a), uAmt), 1.); }`;
  SH.fx_mirror = FX + `uniform float uMode;
void main(){ vec2 uv = vUv; int m = int(uMode + .5);
  if (m == 0 || m == 2) uv.x = uv.x > .5 ? 1. - uv.x : uv.x;
  if (m == 1 || m == 2) uv.y = uv.y > .5 ? 1. - uv.y : uv.y;
  o = vec4(texture(uTex, uv).rgb, 1.); }`;
  SH.fx_thermal = FX + `uniform float uAmt;
vec3 pal(float t){ return clamp(vec3(1.5 * t - .2, sin(t * PI) * 1.1, 1. - 2. * abs(t - .25)), 0., 1.); }
void main(){ vec3 c = texture(uTex, vUv).rgb; o = vec4(mix(c, pal(lum(c)), uAmt), 1.); }`;

  SH.fx_plexus = FX + `uniform float uCell, uThr, uAmt, uLine, uK, uOnly; uniform vec3 uCol, uBgc;
vec2 pt(vec2 c, float cs){ vec2 h = hash22(c + 1.7); return (c + .5 + (h - .5) * .75 + .18 * vec2(sin(uTime * .7 + h.x * TAU), cos(uTime * .6 + h.y * TAU))) * cs; }
float segD(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-4), 0., 1.); return length(pa - ba * h); }
float br(vec2 q){ return lum(texture(uTex, q / uRes).rgb); }
void main(){ vec3 c = texture(uTex, vUv).rgb; float cs = uCell * uK; vec2 P = gl_FragCoord.xy; vec2 ci = floor(P / cs);
  float a = 0.; float lw = uLine * uK;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 cc = ci + vec2(i, j); vec2 p0 = pt(cc, cs); float b0 = br(p0);
    if (b0 < uThr) continue;
    a = max(a, 1. - smoothstep(lw * 1.6 - .7, lw * 1.6 + .7, length(P - p0)));
    vec2 nb[4]; nb[0] = vec2(1, 0); nb[1] = vec2(0, 1); nb[2] = vec2(1, 1); nb[3] = vec2(1, -1);
    for (int k = 0; k < 4; k++) { vec2 p1 = pt(cc + nb[k], cs); float b1 = br(p1); if (b1 < uThr) continue;
      float d = segD(P, p0, p1); a = max(a, (1. - smoothstep(lw * .5 - .6, lw * .5 + .6, d)) * min(b0, b1)); }
  }
  vec3 base = uOnly > .5 ? uBgc : c;
  o = vec4(mix(base, uCol, clamp(a * uAmt, 0., 1.)), 1.); }`;
  SH.fx_frame = FX + `uniform sampler2D uOver; uniform vec2 uM; uniform vec3 uPaperC;
void main(){ vec2 uv = (vUv - uM) / max(1. - 2. * uM, 1e-4); vec3 c = (any(lessThan(uv, vec2(0.))) || any(greaterThan(uv, vec2(1.)))) ? uPaperC : texture(uTex, uv).rgb;
  vec4 ov = texture(uOver, vUv); o = vec4(mix(c, ov.rgb, ov.a), 1.); }`;

  SH.final = H + `uniform sampler2D uTex, uOrig; uniform float uSplit;
void main(){ vec3 c = texture(uTex, vUv).rgb; if (uSplit >= 0. && vUv.x < uSplit) c = texture(uOrig, vUv).rgb; o = vec4(c, 1.); }`;

  /* ---------- generator (fluid-like fields) ---------- */
  SH.gen = H + `
uniform vec2 uRes; uniform float uTime, uZoom, uWarp, uSeed, uCon, uImgMix, uLiq, uHasImg, uImgMode, uGrain;
uniform int uType, uOct, uGN; uniform vec3 uGrad[8]; uniform sampler2D uImg; uniform vec2 uImgSize;
float fbm(vec2 p){ float a = .5, s = 0., n = 0.; for (int i = 0; i < 7; i++) { if (i >= uOct) break; s += a * vnoise(p); n += a; p = rot(.5) * p * 2.03 + 11.7; a *= .5; } return s / n; }
vec3 grad(float v){ v = clamp(v, 0., 1.) * float(uGN - 1); int i = int(floor(v)); int j = min(i + 1, uGN - 1); return mix(uGrad[i], uGrad[j], smoothstep(0., 1., fract(v))); }
float field(vec2 p, float t){
  if (uWarp > 0. && uType != 1) p += (vec2(fbm(p * .7 + t * .07), fbm(p * .7 + 5.3 - t * .07)) - .5) * uWarp * 2.;
  if (uType == 0) return fbm(p + vec2(t * .15, -t * .1));
  if (uType == 1) { vec2 q = vec2(fbm(p + t * .08), fbm(p + 5.2 - t * .08));
    vec2 r = vec2(fbm(p + 4. * q * max(uWarp, .3) + vec2(1.7, 9.2) + .15 * t), fbm(p + 4. * q * max(uWarp, .3) + vec2(8.3, 2.8) + .126 * t));
    return fbm(p + 4. * r * max(uWarp, .3)); }
  if (uType == 2) { vec2 g = floor(p), f = fract(p); float d1 = 8., d2 = 8.;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 b = vec2(i, j); vec2 h = hash22(g + b + uSeed);
      vec2 pt = b + .5 + .4 * sin(t * .8 + TAU * h) - f; float d = dot(pt, pt);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    return clamp(sqrt(d2) - sqrt(d1), 0., 1.) * 1.4 + sqrt(d1) * .3; }
  if (uType == 3) { vec3 q = vec3(p * 2.2, t * .25); float g = dot(sin(q), cos(q.yzx)); return .5 + .32 * g; }
  if (uType == 4) { vec2 g = floor(p * 1.5), f = fract(p * 1.5); if (hash12(g + uSeed) > .5) f.x = 1. - f.x;
    float d = min(abs(length(f) - .5), abs(length(f - 1.) - .5)); float a = atan(f.y, f.x);
    return smoothstep(.22, 0., d) * (.6 + .4 * sin(a * 4. - t * 2. + hash12(g) * TAU)); }
  if (uType == 5) { float s = 0.; for (int i = 0; i < 4; i++) { float fi = float(i);
      vec2 c = vec2(sin(t * .3 + fi * 1.7), cos(t * .27 + fi * 2.3)) * 1.3; s += sin(length(p - c) * 7. - t * 2.); }
    return .5 + s * .125; }
  if (uType == 6) { float r = length(p), a = atan(p.y, p.x); float seg = 6.; float sa = TAU / seg; a = mod(a + t * .05, sa); a = abs(a - sa * .5);
    vec2 q = r * vec2(cos(a), sin(a)); return fbm(q * 1.6 + vec2(t * .12, 0.)); }
  if (uType == 7) return .5 + .5 * sin((p.y + fbm(p * .8 + t * .1) * 2.5) * 9.);
  if (uType == 8) { vec2 q = p + (vec2(fbm(p + t * .1), fbm(p + 3.3 - t * .1)) - .5) * 1.5; vec2 f = abs(fract(q * 2.) - .5);
    return smoothstep(.12, .0, min(f.x, f.y)) * .8 + fbm(q) * .4; }
  float r = length(p) + 1e-4, a = atan(p.y, p.x);
  return .5 + .5 * sin(a * 5. + log(r) * 6.5 - t * 1.2) * smoothstep(0., .3, r) + .15 * (fbm(p * 2.) - .5);
}
void main(){
  float A = uRes.x / uRes.y;
  vec2 p = (vUv - .5) * vec2(A, 1.) * uZoom * 3. + uSeed * 3.17;
  float v = field(p, uTime);
  v = clamp((v - .5) * uCon + .5, 0., 1.);
  vec3 c = grad(v);
  if (uHasImg > .5 && (uImgMix > 0. || uLiq > 0.)) {
    float ia = uImgSize.x / uImgSize.y; vec2 iu = (vUv - .5) * vec2(A / max(A, ia) * (A >= ia ? 1. : 1.), 1.);
    vec2 sc = A > ia ? vec2(1., ia / A) : vec2(A / ia, 1.); iu = (vUv - .5) * sc + .5;
    vec2 dv = vec2(field(p + vec2(.05, 0.), uTime) - v, field(p + vec2(0., .05), uTime) - v);
    iu += dv * uLiq * .6 + (vec2(fbm(p * .5 + uTime * .1), fbm(p * .5 + 7.7)) - .5) * uLiq * .15;
    vec3 im = texture(uImg, iu).rgb; int m = int(uImgMode + .5); vec3 r;
    if (m == 0) r = im; else if (m == 1) r = c * im * 1.4;
    else if (m == 2) r = mix(2. * c * im, 1. - 2. * (1. - c) * (1. - im), step(.5, im));
    else r = grad(lum(im) * .8 + v * .2);
    c = mix(c, clamp(r, 0., 1.), uImgMix);
  }
  c += (hash12(gl_FragCoord.xy + fract(uTime) * 100.) - .5) * uGrain;
  o = vec4(clamp(c, 0., 1.), 1.);
}`;

  /* ---------- stable fluid (liquify) ---------- */
  const FL = H + `uniform vec2 uTexel;\n`;
  SH.fl_advect = FL + `uniform sampler2D uVel, uSrc; uniform float uDt, uDiss;
void main(){ vec2 c = vUv - uDt * texture(uVel, vUv).xy * uTexel; o = uDiss * texture(uSrc, c); }`;
  SH.fl_map = FL + `uniform sampler2D uVel, uSrc; uniform float uDt, uRelax;
void main(){ vec2 c = vUv - uDt * texture(uVel, vUv).xy * uTexel; vec2 m = texture(uSrc, c).xy; o = vec4(mix(m, vUv, clamp(uRelax * uDt, 0., 1.)), 0., 1.); }`;
  SH.fl_splat = FL + `uniform sampler2D uSrc; uniform vec2 uPt; uniform vec3 uVal; uniform float uRad, uAsp;
void main(){ vec2 d = vUv - uPt; d.x *= uAsp; vec3 s = uVal * exp(-dot(d, d) / uRad); o = vec4(texture(uSrc, vUv).xyz + s, 1.); }`;
  SH.fl_curl = FL + `uniform sampler2D uVel;
void main(){ float L = texture(uVel, vUv - vec2(uTexel.x, 0.)).y, R = texture(uVel, vUv + vec2(uTexel.x, 0.)).y;
  float T = texture(uVel, vUv + vec2(0., uTexel.y)).x, B = texture(uVel, vUv - vec2(0., uTexel.y)).x; o = vec4(.5 * (R - L - T + B), 0., 0., 1.); }`;
  SH.fl_vort = FL + `uniform sampler2D uVel, uCurl; uniform float uCurlK, uDt;
void main(){ float L = texture(uCurl, vUv - vec2(uTexel.x, 0.)).x, R = texture(uCurl, vUv + vec2(uTexel.x, 0.)).x;
  float T = texture(uCurl, vUv + vec2(0., uTexel.y)).x, B = texture(uCurl, vUv - vec2(0., uTexel.y)).x, C = texture(uCurl, vUv).x;
  vec2 f = .5 * vec2(abs(T) - abs(B), abs(R) - abs(L)); f /= length(f) + 1e-4; f *= uCurlK * C; f.y *= -1.;
  vec2 v = texture(uVel, vUv).xy + f * uDt; o = vec4(clamp(v, -1000., 1000.), 0., 1.); }`;
  SH.fl_div = FL + `uniform sampler2D uVel;
void main(){ float L = texture(uVel, vUv - vec2(uTexel.x, 0.)).x, R = texture(uVel, vUv + vec2(uTexel.x, 0.)).x;
  float T = texture(uVel, vUv + vec2(0., uTexel.y)).y, B = texture(uVel, vUv - vec2(0., uTexel.y)).y;
  vec2 C = texture(uVel, vUv).xy;
  if (vUv.x - uTexel.x < 0.) L = -C.x; if (vUv.x + uTexel.x > 1.) R = -C.x; if (vUv.y + uTexel.y > 1.) T = -C.y; if (vUv.y - uTexel.y < 0.) B = -C.y;
  o = vec4(.5 * (R - L + T - B), 0., 0., 1.); }`;
  SH.fl_pres = FL + `uniform sampler2D uP, uDiv;
void main(){ float L = texture(uP, vUv - vec2(uTexel.x, 0.)).x, R = texture(uP, vUv + vec2(uTexel.x, 0.)).x;
  float T = texture(uP, vUv + vec2(0., uTexel.y)).x, B = texture(uP, vUv - vec2(0., uTexel.y)).x;
  o = vec4((L + R + B + T - texture(uDiv, vUv).x) * .25, 0., 0., 1.); }`;
  SH.fl_grad = FL + `uniform sampler2D uP, uVel;
void main(){ float L = texture(uP, vUv - vec2(uTexel.x, 0.)).x, R = texture(uP, vUv + vec2(uTexel.x, 0.)).x;
  float T = texture(uP, vUv + vec2(0., uTexel.y)).x, B = texture(uP, vUv - vec2(0., uTexel.y)).x;
  vec2 v = texture(uVel, vUv).xy - vec2(R - L, T - B) * .5; o = vec4(v, 0., 1.); }`;
  SH.fl_scale = FL + `uniform sampler2D uSrc; uniform float uK; void main(){ o = texture(uSrc, vUv) * uK; }`;
  SH.fl_ident = H + `void main(){ o = vec4(vUv, 0., 1.); }`;

  /* ---------- background halftone blob (decoration) ---------- */
  SH.bg = H + `uniform vec2 uRes, uMouse; uniform float uTime, uDark; uniform vec3 uInkC, uAcc;
void main(){ float cell = 11.; vec2 P = gl_FragCoord.xy; vec2 g = rot(.26) * P / cell; vec2 ci = floor(g) + .5; vec2 wc = rot(-.26) * ci * cell;
  vec2 b = uRes * vec2(.72 + .05 * sin(uTime * .11), .38 + .06 * cos(uTime * .09)); float R = min(uRes.x, uRes.y) * .62;
  float d = length(wc - b) / R; float v = max(0., 1. - d); v *= v;
  v += .12 * (vnoise(wc / 180. + uTime * .05) - .3);
  float m = length((wc - uMouse) / min(uRes.x, uRes.y)); v += max(0., .2 - m) * 2.4;
  float r = clamp(sqrt(max(v, 0.)) * .62, 0., .66);
  float dd = length(g - ci) - r; float a = 1. - smoothstep(-.06, .06, dd);
  vec3 col = d < .55 ? uAcc : uInkC; float al = d < .55 ? .33 : .15;
  o = vec4(col, a * al); }`;

  SH._H = H; SH._FX = FX;
  root.DotShaders = SH;
})(typeof self !== 'undefined' ? self : this);
