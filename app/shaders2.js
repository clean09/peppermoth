/* i18n-done (Stufe 15 B4): Treffer sind GLSL-Quelltext, keine Oberflaeche */
/* DOT LAB - shader set v3: generator layers/lenses/finishes, shape shifter, new effects */
(function (root) {
  'use strict';
  const SH = root.DotShaders, H = SH._H, FX = SH._FX;

  /* ---------- generator ---------- */
  SH.gen = H + `
uniform vec2 uRes; uniform float uTime, uZoom, uWarp, uSeed, uCon, uImgMix, uLiq, uHasImg, uImgMode, uGrain;
uniform int uType, uOct, uGN, uType2, uBlend2, uLens, uSym, uFinish, uSurf, uFour, uOne;
uniform float uMix2, uZoom2, uLensAmt, uFinAmt, uSurfAmt, uSurfSize, uRelief;
uniform vec3 uGrad[8]; uniform sampler2D uImg; uniform vec2 uImgSize;
float fbm(vec2 p){ float a = .5, s = 0., n = 0.; for (int i = 0; i < uOct; i++) { s += a * vnoise(p); n += a; p = rot(.5) * p * 2.03 + 11.7; a *= .5; } return s / max(n, .001); }
float fbm4(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < uFour; i++) { s += a * vnoise(p); p = rot(.5) * p * 2.03 + 11.7; a *= .5; } return s / .9375; }
vec3 grad(float v){ v = clamp(v, 0., 1.) * float(uGN - 1); int i = int(floor(v)); int j = min(i + 1, uGN - 1); return mix(uGrad[i], uGrad[j], smoothstep(0., 1., fract(v))); }
vec2 cmul(vec2 a, vec2 b){ return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
vec2 cdiv(vec2 a, vec2 b){ float d = dot(b, b) + 1e-6; return vec2(a.x * b.x + a.y * b.y, a.y * b.x - a.x * b.y) / d; }
vec2 lensMap(vec2 z, float t){
  if (uLens == 0) return z;
  vec2 w = z * .4, r;
  if (uLens == 1) r = cmul(w, w) * 2.;
  else if (uLens == 2) r = cdiv(vec2(1., 0.), w) * .5;
  else if (uLens == 3) { vec2 a = vec2(cos(t * .1), sin(t * .13)) * .45; r = cdiv(w - a, vec2(1., 0.) - cmul(vec2(a.x, -a.y), w)) * 2.; }
  else if (uLens == 4) { float lr = log(length(w) + 1e-4), an = atan(w.y, w.x); vec2 q = rot(.42) * vec2(lr, an); q.x = mod(q.x - t * .08, 1.3); r = exp(q.x) * vec2(cos(q.y), sin(q.y)) * 2.; }
  else if (uLens == 5) { r = w * 1.6; for (int i = 0; i < 3; i++) r = cmul(r, r) + vec2(-.42 + .08 * sin(t * .2), .58); }
  else if (uLens == 6) r = cmul(w, cmul(w, w)) * 4.;
  else if (uLens == 7) r = exp(w.x * 1.5) * vec2(cos(w.y * 3.), sin(w.y * 3.));
  else if (uLens == 8) r = vec2(sin(w.x * 2.) * cosh(w.y * 2.), cos(w.x * 2.) * sinh(w.y * 2.));
  else if (uLens == 9) r = (w + cdiv(vec2(.12, 0.), w)) * 2.;
  else if (uLens == 10) r = vec2(log(length(w) + 1e-4), atan(w.y, w.x) / PI) * 2.;
  else { vec2 q = abs(fract(w * 2.5) - .5); r = q * 4.; }
  return mix(z, r, uLensAmt);
}
vec2 hexDist(vec2 p){ vec2 s = vec2(1., 1.7320508); vec2 a = mod(p, s) - s * .5, b = mod(p - s * .5, s) - s * .5; vec2 g = dot(a, a) < dot(b, b) ? a : b; vec2 h = abs(g); return vec2(max(dot(h, normalize(s)), h.x), hash12(floor((p - g) * 3.))); }
vec3 voro(vec2 p, float t){ vec2 g = floor(p), f = fract(p); float d1 = 8., d2 = 8.; vec2 id = vec2(0.);
  for (int j = -uOne; j <= uOne; j++) for (int i = -uOne; i <= uOne; i++) { vec2 b = vec2(i, j); vec2 h = hash22(g + b + uSeed);
    vec2 pt = b + .5 + .4 * sin(t * .8 + TAU * h) - f; float d = dot(pt, pt);
    if (d < d1) { d2 = d1; d1 = d; id = g + b; } else if (d < d2) d2 = d; }
  return vec3(sqrt(d1), sqrt(d2), hash12(id + 3.1)); }
float field(vec2 p, float t, int ty){
  if (uWarp > 0. && ty != 1) p += (vec2(fbm(p * .7 + t * .07), fbm(p * .7 + 5.3 - t * .07)) - .5) * uWarp * 2.;
  if (ty == 0) return fbm(p + vec2(t * .15, -t * .1));
  if (ty == 1) { float w = max(uWarp, .3); vec2 q = vec2(fbm(p + t * .08), fbm(p + 5.2 - t * .08));
    vec2 r = vec2(fbm(p + 4. * q * w + vec2(1.7, 9.2) + .15 * t), fbm(p + 4. * q * w + vec2(8.3, 2.8) + .126 * t));
    return fbm(p + 4. * r * w); }
  if (ty == 2) { vec3 v = voro(p, t); return clamp(v.y - v.x, 0., 1.) * 1.4 + v.x * .3; }
  if (ty == 3) { vec3 q = vec3(p * 2.2, t * .25); return .5 + .32 * dot(sin(q), cos(q.yzx)); }
  if (ty == 4) { vec2 g = floor(p * 1.5), f = fract(p * 1.5); if (hash12(g + uSeed) > .5) f.x = 1. - f.x;
    float d = min(abs(length(f) - .5), abs(length(f - 1.) - .5)); float a = atan(f.y, f.x);
    return smoothstep(.22, 0., d) * (.6 + .4 * sin(a * 4. - t * 2. + hash12(g) * TAU)); }
  if (ty == 5) { float s = 0.; for (int i = 0; i < 4; i++) { float fi = float(i);
      vec2 c = vec2(sin(t * .3 + fi * 1.7), cos(t * .27 + fi * 2.3)) * 1.3; s += sin(length(p - c) * 7. - t * 2.); } return .5 + s * .125; }
  if (ty == 6) { float r = length(p), a = atan(p.y, p.x); float sa = TAU / 6.; a = mod(a + t * .05, sa); a = abs(a - sa * .5);
    return fbm(r * vec2(cos(a), sin(a)) * 1.6 + vec2(t * .12, 0.)); }
  if (ty == 7) return .5 + .5 * sin((p.y + fbm(p * .8 + t * .1) * 2.5) * 9.);
  if (ty == 8) { vec2 q = p + (vec2(fbm(p + t * .1), fbm(p + 3.3 - t * .1)) - .5) * 1.5; vec2 f = abs(fract(q * 2.) - .5);
    return smoothstep(.12, .0, min(f.x, f.y)) * .8 + fbm(q) * .4; }
  if (ty == 9) { float r = length(p) + 1e-4, a = atan(p.y, p.x);
    return .5 + .5 * sin(a * 5. + log(r) * 6.5 - t * 1.2) * smoothstep(0., .3, r) + .15 * (fbm(p * 2.) - .5); }
  if (ty == 10) { vec2 q = p + vec2(0., -t * .25); q += (vec2(fbm4(q * 1.3 + t * .1), fbm4(q * 1.3 + 4.)) - .5) * 2.2; return pow(1. - abs(fbm(q) * 2. - 1.), 2.2); }
  if (ty == 11) { vec3 v = voro(p * 1.3, t * .3); return v.z * .75 + smoothstep(.0, .08, v.y - v.x) * .25; }
  if (ty == 12) { vec2 h = hexDist(p * 2.); return smoothstep(.5, .42, h.x) * (.45 + .55 * fbm4(p + t * .1)) + h.y * .1; }
  if (ty == 13) { float r = length(p), a = atan(p.y, p.x); return .5 + .5 * cos(a * 7. + sin(r * 5. - t) * 1.5) * exp(-r * .35) + .2 * fbm4(p * 2. + t * .1) - .1; }
  if (ty == 14) { float a = atan(p.y, p.x); return fract(a / TAU + t * .04 + fbm4(p * .8) * .35); }
  if (ty == 15) return .5 + .5 * sin(p.x * 2.5 + fbm(p * 1.2 + t * .05) * 7.);
  if (ty == 16) { float sx = sin(p.x * 5. + t * .2) * .5 + .5, sy = sin(p.y * 5.) * .5 + .5, f = step(.5, fract(p.x * 10.)) * step(.5, fract(p.y * 10.)); return sx * .45 + sy * .45 + f * .1; }
  if (ty == 17) { float fold = sin(p.x * 4. + fbm4(vec2(p.x * .7, t * .15)) * 4.); return .5 + .45 * fold * (.6 + .4 * fbm4(vec2(p.x * 3., p.y * .3))); }
  if (ty == 18) { vec2 g = floor(p * 4.), f = fract(p * 4.) - .5; float on = step(.42, fbm4(g * .15 + t * .05));
    float x = min(abs(f.x - f.y), abs(f.x + f.y)); return on * smoothstep(.12, .04, x) * step(max(abs(f.x), abs(f.y)), .38) + (1. - on) * .1; }
  if (ty == 19) { float n = 3. + floor(2. + 2. * sin(t * .07)), m = 5. + floor(2. * cos(t * .05)); vec2 q = p * .6;
    float v = sin(n * PI * q.x) * sin(m * PI * q.y) - sin(m * PI * q.x) * sin(n * PI * q.y); return smoothstep(.0, .35, abs(v)); }
  if (ty == 20) { vec2 f1 = vec2(cos(t * .2), sin(t * .2)) * 1.1; float v = length(p - f1) * length(p + f1); return fract(v * 1.4 - t * .1); }
  if (ty == 21) { float h = fbm(p * .9 + t * .03); float l = fract(h * 12.); return h * .7 + smoothstep(.06, .0, abs(l - .5) - .44) * .3; }
  if (ty == 22) { vec2 q = p; for (int i = 0; i < 3; i++) { vec2 c = vec2(sin(float(i) * 2.1 + t * .2), cos(float(i) * 1.7 + t * .17)) * 1.4; vec2 d = q - c;
      float r = length(d); q = c + rot(1.6 / (r + .4)) * d; } return fbm(q * 1.4); }
  if (ty == 23) { float y = p.y + fbm4(p * vec2(.4, .9) + t * .03) * 1.6; return fract(y * 1.3) * .5 + fbm4(vec2(y * 6., p.x * .2)) * .5; }
  if (ty == 24) { vec3 v = voro(p * 2.5, 0.); float chip = step(v.z, .55) * smoothstep(.36, .3, v.x); return mix(.35 + .1 * fbm4(p * 8.), .55 + v.z * .8, chip); }
  vec2 q = p * vec2(1., .18) + (vec2(fbm4(p * .5 + t * .02), fbm4(p * .5 + 2.)) - .5) * .8;
  return .5 + .5 * sin(length(q + vec2(0., 2.)) * 28. + fbm4(p * 3.) * 4.);
}
vec3 blend2(vec3 a, vec3 b){
  if (uBlend2 == 1) return a * b; if (uBlend2 == 2) return 1. - (1. - a) * (1. - b); if (uBlend2 == 3) return min(a + b, 1.);
  if (uBlend2 == 4) return abs(a - b); if (uBlend2 == 5) return mix(2. * a * b, 1. - 2. * (1. - a) * (1. - b), step(.5, a)); return b; }
float tone(float v){ return clamp((v - .5) * uCon + .5, 0., 1.); }
float surfTex(vec2 q){
  q *= uSurfSize;
  if (uSurf == 1) return .5 + .22 * sin(q.x * 380.) * sin(q.y * 380.) + .2 * (vnoise(q * 300.) - .5);
  if (uSurf == 2) return .5 + .35 * (fbm4(q * 40.) - .5) + .15 * (vnoise(q * 400.) - .5);
  if (uSurf == 3) return .5 + .45 * (fbm4(q * 12.) - .5) - .3 * step(.82, vnoise(q * 90.));
  if (uSurf == 4) { vec3 v = voro(q * 6., 0.); return .45 + .3 * v.z - .25 * smoothstep(.06, .0, v.y - v.x); }
  if (uSurf == 5) return .5 + .18 * sin(q.y * 140. + fbm4(q * vec2(2., 30.)) * 9.) + .15 * (fbm4(q * 20.) - .5);
  return .5 + .25 * (fbm4(q * 6.) - .5);
}
void main(){
  float A = uRes.x / uRes.y;
  vec2 p0 = (vUv - .5) * vec2(A, 1.);
  if (uSym >= 2) { float r = length(p0), a = atan(p0.y, p0.x), sa = TAU / float(uSym); a = mod(a, sa); a = abs(a - sa * .5); p0 = r * vec2(cos(a), sin(a)); }
  vec2 p = lensMap(p0 * uZoom * 3., uTime) + uSeed * 3.17;
  float vals[2]; vals[0] = 0.; vals[1] = 0.;
  int layers = uMix2 > 0. ? 2 : 1;
  for (int L = 0; L < layers; L++) { bool f0 = L == 0; vals[L] = tone(field(f0 ? p : p * uZoom2 + 7.3, f0 ? uTime : uTime * .9, f0 ? uType : uType2)); }
  float v = vals[0];
  vec3 c = grad(v);
  if (layers > 1) c = mix(c, blend2(c, grad(vals[1])), uMix2);
  if (uFinish > 0) {
    vec2 g = vec2(dFdx(v), dFdy(v)) / (uZoom * 3. / uRes.y);
    vec3 N = normalize(vec3(-g * .08 * uRelief, 1.)), L = normalize(vec3(-.5, .6, .75)), Hh = normalize(L + vec3(0., 0., 1.));
    float diff = max(dot(N, L), 0.), spec = pow(max(dot(N, Hh), 0.), 48.), rim = pow(max(1. - N.z, 0.), 2.);
    vec3 f = c;
    if (uFinish == 1) f = c * .25 + mix(vec3(lum(c)), c, .6) * diff * .75 + vec3(spec) * 1.3 + .25 * (.5 + .5 * sin(N.x * 9. + N.y * 4.)) * c;
    else if (uFinish == 2) f = grad(v + N.x * .35) * .65 + c * .2 + vec3(spec) * 1.6 + rim * .6;
    else if (uFinish == 3) f = c * (.55 + .45 * diff) + vec3(pow(max(dot(N, Hh), 0.), 120.)) * 2. + rim * c * .8;
    else if (uFinish == 4) f = c * 1.25 * (.55 + .45 * diff) + spec * vec3(1., .75, .45) * 1.4 + smoothstep(.6, 1., v) * vec3(1., .6, .2) * .5;
    else if (uFinish == 5) f = c * (.72 + .38 * diff) * (.9 + .2 * vnoise(p * vec2(60., 6.) + g * 2.)) + spec * .25;
    else if (uFinish == 6) { float pool = smoothstep(.0, 2.5, length(g)); f = mix(vec3(1.), c, .75 + .25 * fbm4(p * 6.)) * (1. - pool * .35); }
    else if (uFinish == 7) { float l = lum(c); f = vec3(l) * (.7 + .5 * vnoise(gl_FragCoord.xy * .7)) * (.8 + .3 * diff); }
    else if (uFinish == 8) { float l = lum(c); f = mix(vec3(.96, .94, .9), c * .5, smoothstep(.55, .35, l + (vnoise(p * 40.) - .5) * .1)); }
    else if (uFinish == 9) { vec3 vv = voro(p * 4., 0.); f = c * (.6 + .4 * diff) + vec3(spec) * 1.4 - smoothstep(.03, .0, vv.y - vv.x) * .35; }
    else f = c * (.6 + .5 * diff) + spec * .5;
    c = mix(c, clamp(f, 0., 1.), uFinAmt);
  }
  if (uHasImg > .5 && (uImgMix > 0. || uLiq > 0.)) {
    float ia = uImgSize.x / uImgSize.y; vec2 sc = A > ia ? vec2(1., ia / A) : vec2(A / ia, 1.); vec2 iu = (vUv - .5) * sc + .5;
    vec2 dv = vec2(dFdx(v), dFdy(v)) / (uZoom * 3. / uRes.y) * .05;
    iu += dv * uLiq * .6 + (vec2(fbm(p * .5 + uTime * .1), fbm(p * .5 + 7.7)) - .5) * uLiq * .15;
    vec3 im = texture(uImg, iu).rgb; int m = int(uImgMode + .5); vec3 r;
    if (m == 0) r = im; else if (m == 1) r = c * im * 1.4;
    else if (m == 2) r = mix(2. * c * im, 1. - 2. * (1. - c) * (1. - im), step(.5, im));
    else r = grad(lum(im) * .8 + v * .2);
    c = mix(c, clamp(r, 0., 1.), uImgMix);
  }
  if (uSurf > 0) { float st = surfTex(vUv * vec2(A, 1.)); c *= 1. - uSurfAmt * (.5 - st) * 1.2; }
  c += (hash12(gl_FragCoord.xy + fract(uTime) * 100.) - .5) * uGrain;
  o = vec4(clamp(c, 0., 1.), 1.);
}`;

  /* ---------- shape shifter: luminance bands -> shapes ---------- */
  SH.shapes = H + `
uniform sampler2D uImg; uniform vec2 uRef; uniform float uK, uCell, uJit, uRot, uSpin, uHex, uSizeLum, uColMode, uTime, uSwirl;
uniform int uN, uOne; uniform float uShape[6], uSize[6], uT[6]; uniform vec3 uCol[6], uBg;
float sdShape(int s, vec2 p, float r){
  if (s == 0) return length(p) - r;
  if (s == 1) return max(abs(p.x), abs(p.y)) - r * .85;
  if (s == 2) return (abs(p.x) + abs(p.y)) * .7071 - r * .72;
  if (s == 3) { const float k = 1.7320508; p.y += r * .25; p.x = abs(p.x) - r; p.y = p.y + r / k; if (p.x + k * p.y > 0.) p = vec2(p.x - k * p.y, -k * p.x - p.y) / 2.; p.x -= clamp(p.x, -2. * r, 0.); return -length(p) * sign(p.y); }
  if (s == 4 || s == 5) { if (s == 5) p = rot(.7854) * p; vec2 a = abs(p); return min(max(a.x - r, a.y - r * .3), max(a.y - r, a.x - r * .3)); }
  if (s == 6) { float a = atan(p.y, p.x); float m = .55 + .45 * pow(abs(cos(a * 2.5)), 2.); return (length(p) - r * m) * .8; }
  if (s == 7) { vec2 q = p / r; q.y = -q.y * 1.1 + .25; q.x = abs(q.x); float d = length(q - vec2(.35, .25)) - .45; float d2 = (q.x + q.y * .8 - .55) * .7; return (q.y < .25 ? max(d2, -q.y - 1.) : d) * r; }
  if (s == 8) return abs(length(p) - r * .7) - r * .2;
  if (s == 9) { const vec3 k = vec3(-.866025, .5, .57735); vec2 q = abs(p); float rr = r * .85; q -= 2. * min(dot(k.xy, q), 0.) * k.xy; q -= vec2(clamp(q.x, -k.z * rr, k.z * rr), rr); return length(q) * sign(q.y); }
  if (s == 10) return max(abs(p.y) - r * .25, abs(p.x) - r * 1.05);
  if (s == 11) return max(abs(p.x) - r * .25, abs(p.y) - r * 1.05);
  if (s == 12) { p = rot(.7854) * p; return max(abs(p.y) - r * .22, abs(p.x) - r * 1.3); }
  if (s == 13) return length(p) - r * .35;
  return 1e9;
}
void main(){
  vec2 P = gl_FragCoord.xy / uK; float cs = uCell;
  vec2 q = P / cs;
  float rowOff = uHex > .5 ? .5 * mod(floor(q.y), 2.) : 0.;
  vec2 ci = floor(vec2(q.x - rowOff, q.y));
  float lod = log2(max(cs * uK * .6, 1.));
  float best = 1e9; vec3 bc = uBg;
  for (int j = -uOne; j <= uOne; j++) for (int i = -uOne; i <= uOne; i++) {
    vec2 c = ci + vec2(i, j);
    vec2 h = hash22(c + 7.7);
    float off = uHex > .5 ? .5 * mod(c.y, 2.) : 0.;
    vec2 cen = c + .5 + vec2(off, 0.) + (h - .5) * uJit;
    vec3 sc = textureLod(uImg, cen * cs / uRef, lod).rgb; float l = lum(sc);
    int b = uN - 1; float lo = 0.;
    for (int k = 0; k < 6; k++) { if (k >= uN) break; if (l <= uT[k]) { b = k; break; } lo = uT[k]; }
    float hi = uT[b]; float inBand = clamp((l - lo) / max(hi - lo, 1e-3), 0., 1.);
    float size = uSize[b] * mix(1., .35 + .65 * (1. - inBand), uSizeLum);
    float ang = uRot + (h.x - .5) * uSpin * TAU + uSwirl * uTime * (h.y - .5) * 2.;
    vec2 lp = rot(-ang) * ((q - cen) * cs);
    float d = sdShape(int(uShape[b] + .5), lp, size * cs * .5);
    if (d < best) { best = d; bc = uColMode > .5 ? sc : uCol[b]; }
  }
  float aa = .7 / uK;
  o = vec4(mix(uBg, bc, 1. - smoothstep(-aa, aa, best)), 1.);
}`;

  /* ---------- new post effects ---------- */
  SH.fx_add = FX + `uniform sampler2D uGlow; uniform float uAmt, uDith, uK; uniform vec3 uTint;
float b4(vec2 p){ ivec2 q = ivec2(mod(p, 4.)); int v = 0; for (int i = 0; i < 2; i++) { int xi = (q.x >> i) & 1, yi = (q.y >> i) & 1; v = v * 4 + 2 * (xi ^ yi) + yi; } return (float(v) + .5) / 16.; }
void main(){ vec3 c = texture(uTex, vUv).rgb, g = texture(uGlow, vUv).rgb * uTint * fldv(uAmt);
  if (uDith > .5) { float t = b4(floor(gl_FragCoord.xy / max(uK * 2., 1.))); g = floor(g * 3. + t) / 3.; }
  o = vec4(1. - (1. - c) * (1. - clamp(g, 0., 1.)), 1.); }`;
  SH.fx_blend = FX + `uniform sampler2D uOrig; uniform float uMode, uAmt;
vec3 ov(vec3 a, vec3 b){ return mix(2. * a * b, 1. - 2. * (1. - a) * (1. - b), step(.5, a)); }
void main(){ vec3 a = texture(uTex, vUv).rgb, b = texture(uOrig, vUv).rgb; int m = int(uMode + .5); vec3 r;
  if (m == 0) r = b; else if (m == 1) r = a * b; else if (m == 2) r = 1. - (1. - a) * (1. - b);
  else if (m == 3) r = ov(a, b); else if (m == 4) r = (1. - 2. * b) * a * a + 2. * b * a; else if (m == 5) r = ov(b, a);
  else if (m == 6) r = a / max(1. - b, 1e-3); else if (m == 7) r = 1. - (1. - a) / max(b, 1e-3);
  else if (m == 8) r = max(a, b); else if (m == 9) r = min(a, b);
  else if (m == 10) r = abs(a - b); else if (m == 11) r = a + b - 2. * a * b;
  else if (m == 12) r = a + (lum(b) - lum(a)); else r = vec3(lum(a)) + (b - lum(b));
  o = vec4(mix(a, clamp(r, 0., 1.), uAmt), 1.); }`;
  SH.fx_neoglow = FX + `uniform float uLen, uBri, uRest, uAng, uThr, uUsePal, uK, uBands; uniform vec3 uCol;
void main(){ vec3 c = texture(uTex, vUv).rgb; vec2 dir = vec2(cos(uAng), sin(uAng)); vec2 d = dir / uRes * uLen * uK / 24.;
  vec3 acc = vec3(0.); float w = 0.;
  for (int i = 0; i < 24; i++) { float f = float(i); vec3 s = texture(uTex, vUv - d * f).rgb; float m = smoothstep(uThr, uThr + .15, lum(s)); float k = exp(-f * .11); acc += s * m * k; w += k; }
  vec3 g = acc / w * uBri * 2.6;
  if (uUsePal < .5) g = lum(g) * uCol * 1.6;
  float pos = dot(gl_FragCoord.xy / uK, dir) * .012 * uBands;
  float band = smoothstep(.35, 1., .5 + .5 * sin(pos - uTime * 2.2)) * .9 + .25;
  float self = smoothstep(uThr, uThr + .15, lum(c));
  o = vec4(clamp(c * uRest + g * band + c * self * band * .8, 0., 1.), 1.); }`;
  SH.fx_fire = FX + `uniform float uInt, uHeat, uMotion, uKeep, uEdge, uPal;
float fb(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.07 + 3.1; a *= .5; } return s / .9375; }
float L(vec2 q){ return lum(texture(uTex, q).rgb); }
float mask(vec2 q){ if (uEdge > .5) { vec2 e = 1.5 / uRes; float gx = L(q + vec2(e.x, 0.)) - L(q - vec2(e.x, 0.)), gy = L(q + vec2(0., e.y)) - L(q - vec2(0., e.y)); return smoothstep(.015, .12, length(vec2(gx, gy))); }
  return smoothstep(.45, 1., L(q)) * .55; }
vec3 firePal(float t){ int p = int(uPal + .5); t = clamp(t, 0., 1.);
  if (p == 2) return mix(mix(vec3(.02, .03, .12), vec3(.1, .35, 1.), smoothstep(0., .5, t)), vec3(.85, 1., 1.), smoothstep(.5, 1., t));
  vec3 c = mix(vec3(.05, 0., 0.), vec3(.85, .12, .02), smoothstep(0., .35, t)); c = mix(c, vec3(1., .55, .08), smoothstep(.3, .7, t)); c = mix(c, vec3(1., .95, .7), smoothstep(.7, 1., t));
  return p == 1 ? c * 1.25 : c; }
void main(){ float A = uRes.x / uRes.y; vec2 P = vUv * vec2(A, 1.) * 4.; float t = uTime * (.3 + uMotion * 2.);
  vec2 dist = (vec2(fb(P * 2. + vec2(0., -t * 1.5)), fb(P * 2. + vec2(5., -t * 1.3))) - .5) * .025 * uHeat;
  vec3 c = texture(uTex, vUv + dist * smoothstep(.0, .2, uInt)).rgb;
  float f = 0.;
  float jit = hash12(gl_FragCoord.xy + fract(t) * 37.);
  for (int i = 0; i < 16; i++) { float fi = float(i) + jit;
    float sway = (fb(vec2(vUv.x * 6. + fi * .3, vUv.y * 3. - t * 1.2)) - .5) * .05 * (fi / 16.);
    vec2 q = vUv - vec2(sway, fi * .012 * (.5 + uInt)); f += mask(q) * exp(-fi * .16); }
  float n = fb(P * vec2(2.2, 1.) + vec2(0., -t * 2.6)), n2 = fb(P * vec2(4.5, 2.2) + vec2(3., -t * 3.4));
  f = smoothstep(.08, .9, f * .55 * (n * 1.5 + n2 * .6 - .1));
  f = clamp(f * (.4 + uInt * 1.2), 0., 1.);
  vec3 base = c * mix(1., .25 + .75 * uKeep, uInt);
  o = vec4(clamp(base + firePal(f) * f * 1.05, 0., 1.), 1.); }`;
  SH.fx_smear = FX + `uniform float uLen, uScale, uAmt, uK, uRidge;
void main(){ vec3 c = texture(uTex, vUv).rgb; float A = uRes.x / uRes.y; vec2 q = vUv * vec2(A, 1.) * uScale;
  float ang = vnoise(q) * TAU * 1.5 + vnoise(q * 2.3 + 7.) * 2.;
  vec2 d = vec2(cos(ang), sin(ang)) * uLen * uK / uRes / 16.;
  vec3 acc = c; float w = 1.;
  for (int i = 1; i < 16; i++) { float f = float(i); float k = 1. - f / 16.; acc += texture(uTex, vUv - d * f).rgb * k; w += k; }
  vec3 s = acc / w;
  float h = vnoise(q * 18. + vec2(cos(ang), sin(ang)) * 3.); float ridge = (vnoise(q * 18. + .05) - h) * uRidge * 1.1;
  o = vec4(clamp(mix(c, s, uAmt) * (1. + ridge), 0., 1.), 1.); }`;
  SH.fx_paper = FX + `uniform float uAmt, uScale, uAng, uInk;
vec3 vor(vec2 p){ vec2 g = floor(p), f = fract(p); float d1 = 8., d2 = 8.; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 b = vec2(i, j); vec2 pt = b + hash22(g + b) - f; float d = dot(pt, pt); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; } return vec3(sqrt(d1), sqrt(d2), 0.); }
float hgt(vec2 p){ vec3 v = vor(p); float crease = smoothstep(0., .12, v.y - v.x); vec3 v2 = vor(p * 2.3 + 4.); return crease * .7 + smoothstep(0., .1, v2.y - v2.x) * .3 + vnoise(p * 8.) * .15; }
void main(){ vec3 c = texture(uTex, vUv).rgb; float A = uRes.x / uRes.y; vec2 p = vUv * vec2(A, 1.) * uScale; float e = .01;
  float h = hgt(p), hx = hgt(p + vec2(e, 0.)), hy = hgt(p + vec2(0., e));
  vec3 N = normalize(vec3(-(hx - h) / e * .05, -(hy - h) / e * .05, 1.)); vec3 Ld = normalize(vec3(cos(uAng), sin(uAng), .9));
  float sh = dot(N, Ld) / Ld.z; float pool = 1. - smoothstep(.0, .5, h);
  vec3 r = c * (.75 + .3 * sh) * (1. - pool * uInk * .45 * (1. - lum(c) * .5));
  o = vec4(clamp(mix(c, r, uAmt), 0., 1.), 1.); }`;
  SH.fx_slice = FX + `uniform float uAmt, uCount, uRate, uDens, uRgb;
void main(){ float ts = floor(uTime * uRate); float band = floor(vUv.y * uCount + hash12(vec2(ts, 1.)) * 3.);
  float h = hash12(vec2(band, ts)); vec2 uv = vUv;
  if (h > 1. - uDens) uv.x += (hash12(vec2(band, ts + 9.)) - .5) * uAmt;
  vec3 c = texture(uTex, fract(uv)).rgb;
  if (h > 1. - uDens * .5 && uRgb > .5) c = vec3(c.r, texture(uTex, fract(uv + vec2(.01, 0.))).g, c.b);
  o = vec4(c, 1.); }`;
  SH.fx_sweep = FX + `uniform float uSpeed, uWidth, uAmt, uDisp; uniform vec3 uCol;
void main(){ float y = fract(1. - uTime * uSpeed * .15); float d = (vUv.y - y); float bar = exp(-d * d / (uWidth * uWidth * .002 + 1e-6));
  float trail = d > 0. ? exp(-d / (uWidth * .3 + .001)) * .35 : 0.;
  vec2 uv = vUv + vec2((vnoise(vec2(vUv.y * 80., uTime * 10.)) - .5) * uDisp * .03 * bar, 0.);
  vec3 c = texture(uTex, uv).rgb; c += uCol * (bar + trail) * uAmt; o = vec4(clamp(c, 0., 1.), 1.); }`;
  SH.fx_curtain = FX + `uniform float uLen, uThr, uAmt, uDir, uK;
float L(vec2 q){ return lum(texture(uTex, q).rgb); }
float edge(vec2 q){ vec2 e = 1. / uRes; return length(vec2(L(q + vec2(e.x, 0.)) - L(q - vec2(e.x, 0.)), L(q + vec2(0., e.y)) - L(q - vec2(0., e.y)))); }
vec4 scan(float sgn){ for (int i = 1; i <= 40; i++) { float f = float(i) / 40.; vec2 q = vUv + vec2(0., sgn * f * uLen * uK / uRes.y);
    if (q.y < 0. || q.y > 1.) break; if (edge(q) > uThr) return vec4(texture(uTex, q).rgb, 1. - f); } return vec4(0.); }
void main(){ vec3 c = texture(uTex, vUv).rgb; int d = int(uDir + .5); vec4 a = vec4(0.);
  if (d == 0 || d == 2) a = scan(1.); if (d == 1 || d == 2) { vec4 b = scan(-1.); if (b.a > a.a) a = b; }
  float m = a.a * a.a * uAmt; o = vec4(mix(c, max(c, a.rgb), m), 1.); }`;
  SH.fx_memory = FX + `uniform sampler2D uAtlas; uniform float uMode, uPitch, uCut, uFeed, uEnt, uAmt, uK, uAn, uAtotal; uniform vec3 uInkC, uPaperC, uAccC;
void main(){ vec3 c = texture(uTex, vUv).rgb; float cs = uPitch * uK; vec2 P = gl_FragCoord.xy; int m = int(uMode + .5); vec3 r;
  if (m == 0) { vec2 ci = floor(P / cs); vec3 cc = textureLod(uTex, (ci + .5) * cs / uRes, log2(max(cs, 1.))).rgb; float l = lum(cc);
    float fl = hash12(ci + floor(uTime * 8.)); bool on = l > uCut; if (fl < uEnt * .15) on = !on;
    vec2 lp = fract(P / cs); float inner = step(.08, lp.x) * step(.08, lp.y);
    r = on ? uInkC : uPaperC; if (hash12(ci * 1.7) < .03 + uEnt * .05) r = uAccC; r = mix(uPaperC, r, inner); }
  else if (m == 1) { float row = floor(P.y / cs); float len = hash12(vec2(row, 3.)) * uFeed * .4 + uFeed * .05; vec3 acc = vec3(0.); float w = 0.;
    for (int i = 0; i < 20; i++) { float f = float(i) / 20.; vec3 s = texture(uTex, vec2(vUv.x - f * len - uTime * uEnt * .02 * hash12(vec2(row, 5.)), (row + .5) * cs / uRes.y)).rgb; float k = exp(-f * 3.); acc += s * k; w += k; }
    r = max(c * .6, acc / w); }
  else { vec2 ci = floor(P / cs); vec3 cc = textureLod(uTex, (ci + .5) * cs / uRes, log2(max(cs, 1.))).rgb; float l = lum(cc);
    float idx = floor(min(l, .999) * uAn); idx = mod(idx + floor(hash12(ci + floor(uTime * 4.)) * uEnt * 3.), uAn);
    vec2 lp = fract(P / cs); float g = texture(uAtlas, vec2((idx + lp.x) / uAtotal, lp.y)).r; r = mix(uPaperC, mix(uInkC, cc, .35), g); }
  o = vec4(mix(c, r, uAmt), 1.); }`;
  SH.fx_bokeh = FX + `uniform float uRad, uFocus, uTilt, uHi, uK;
void main(){ float r = uRad * uK; if (uTilt > 0.) r *= clamp(abs(vUv.y - uFocus) * uTilt * 3., 0., 1.);
  vec3 c = texture(uTex, vUv).rgb; if (r < .5) { o = vec4(c, 1.); return; }
  vec3 acc = vec3(0.); float w = 0.;
  for (int i = 0; i < 64; i++) { float f = float(i) + .5; float a = f * 2.39996; float rr = sqrt(f / 64.) * r;
    vec3 s = texture(uTex, vUv + vec2(cos(a), sin(a)) * rr / uRes).rgb; float k = 1. + pow(lum(s), 4.) * uHi * 8.; acc += s * k; w += k; }
  o = vec4(acc / w, 1.); }`;
  SH.fx_cvd = FX + `uniform float uType, uAmt;
void main(){ vec3 c = texture(uTex, vUv).rgb; int t = int(uType + .5); mat3 M;
  if (t == 0) M = mat3(.152286, .114503, -.003882, 1.052583, .786281, -.048116, -.204868, .099216, 1.051998);
  else if (t == 1) M = mat3(.367322, .280085, -.011820, .860646, .672501, .042940, -.227968, .047413, .968881);
  else if (t == 2) M = mat3(1.255528, -.078411, .004733, -.076749, .930809, .691367, -.178779, .147602, .303900);
  else { o = vec4(mix(c, vec3(lum(c)), uAmt), 1.); return; }
  o = vec4(mix(c, clamp(M * c, 0., 1.), uAmt), 1.); }`;
  SH.fx_over = FX + `uniform sampler2D uOver; uniform float uMode, uAmt;
vec3 ov(vec3 a, vec3 b){ return mix(2. * a * b, 1. - 2. * (1. - a) * (1. - b), step(.5, a)); }
void main(){ vec3 a = texture(uTex, vUv).rgb; vec4 g = texture(uOver, vUv); vec3 b = g.rgb; int m = int(uMode + .5); vec3 r;
  if (m == 1) r = 1. - (1. - a) * (1. - b); else if (m == 2) r = a * b; else if (m == 3) r = ov(a, b); else if (m == 4) r = abs(a - b); else if (m == 5) r = min(a + b, 1.); else r = b;
  o = vec4(mix(a, r, g.a * uAmt), 1.); }`;
  SH.fx_lens = FX + `uniform vec2 uPt; uniform float uRad, uStr, uMode;
void main(){ vec2 A = vec2(uRes.x / uRes.y, 1.); vec2 d = (vUv - uPt) * A; float r = length(d) / uRad; vec2 uv = vUv;
  if (r < 1.) { int m = int(uMode + .5);
    if (m == 0) uv = uPt + d / A * mix(1. - uStr * .6, 1., smoothstep(0., 1., r));
    else uv += normalize(d + 1e-5) / A * sin(r * 18. - uTime * 8.) * .006 * uStr * (1. - r); }
  o = vec4(texture(uTex, uv).rgb, 1.); }`;
  SH.edgemap = H + `uniform sampler2D uTex; uniform vec2 uPx;
float L(vec2 o){ return lum(texture(uTex, vUv + o * uPx).rgb); }
void main(){ float gx = L(vec2(1, 0)) - L(vec2(-1, 0)) + .5 * (L(vec2(1, 1)) - L(vec2(-1, 1)) + L(vec2(1, -1)) - L(vec2(-1, -1)));
  float gy = L(vec2(0, 1)) - L(vec2(0, -1)) + .5 * (L(vec2(1, 1)) - L(vec2(1, -1)) + L(vec2(-1, 1)) - L(vec2(-1, -1)));
  o = vec4(clamp(length(vec2(gx, gy)) * 1.5, 0., 1.), L(vec2(0.)), atan(gy, gx) / 6.2832 + .5, 1.); }`;
  SH.compose = H + `uniform sampler2D uTex, uOver; void main(){ vec3 a = texture(uTex, vUv).rgb; vec4 b = texture(uOver, vUv); o = vec4(mix(a, b.rgb, b.a), 1.); }`;
})(typeof self !== 'undefined' ? self : this);
