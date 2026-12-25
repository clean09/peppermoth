/* DOT LAB - shaders v4: media layers, colour management (HDR / log / gamut / tonemap), 3D LUT, crossfaded source */
(function (root) {
  'use strict';
  const SH = root.DotShaders, H = SH._H;

  /* ---- colour management chunk: transfer -> linear, gamut -> Rec.709, exposure, tonemap, sRGB encode ---- */
  const CM = `
vec3 srgbDec(vec3 c){ return mix(c / 12.92, pow(max((c + .055) / 1.055, vec3(0.)), vec3(2.4)), step(.04045, c)); }
vec3 srgbEnc(vec3 c){ c = max(c, 0.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
vec3 pqDec(vec3 e){ const float m1 = .1593017578125, m2 = 78.84375, c1 = .8359375, c2 = 18.8515625, c3 = 18.6875;
  vec3 p = pow(clamp(e, 0., 1.), vec3(1. / m2)); return pow(max(p - c1, 0.) / (c2 - c3 * p), vec3(1. / m1)) * 10000. / 203.; }
vec3 hlgDec(vec3 e){ const float a = .17883277, b = .28466892, c = .55991073;
  vec3 lo = e * e / 3., hi = (exp((e - c) / a) + b) / 12.; return mix(lo, hi, step(.5, e)) * 3.77; }
float slog3(float x){ return x >= 171.2102946929 / 1023. ? pow(10., (x * 1023. - 420.) / 261.5) * (.18 + .01) - .01 : (x * 1023. - 95.) * .01125 / (171.2102946929 - 95.); }
float vlog(float x){ return x < .181 ? (x - .125) / 5.6 : pow(10., (x - .598206) / .241514) - .00873; }
float logc3(float x){ return x > .1496582 ? (pow(10., (x - .385537) / .24719) - .052272) / 5.555556 : (x - .092809) / 5.367655; }
float clog3(float x){ return x < .097465473 ? -(pow(10., (.12783901 - x) / .36726845) - 1.) / 14.98325 : x <= .15277891 ? (x - .12512219) / 1.9754798 : (pow(10., (x - .12240537) / .36726845) - 1.) / 14.98325; }
vec3 toLinear(vec3 c, int t){
  if (t == 1) return c;
  if (t == 2) return pqDec(c);
  if (t == 3) return hlgDec(c);
  if (t == 4) return vec3(slog3(c.r), slog3(c.g), slog3(c.b));
  if (t == 5) return vec3(vlog(c.r), vlog(c.g), vlog(c.b));
  if (t == 6) return vec3(logc3(c.r), logc3(c.g), logc3(c.b));
  if (t == 7) return vec3(clog3(c.r), clog3(c.g), clog3(c.b)) * .9;
  if (t == 8) return pow(max(c, 0.), vec3(2.4));
  return srgbDec(c);
}
vec3 gamutTo709(vec3 c, int g){
  if (g == 1) return mat3(1.6605, -.1246, -.0182, -.5876, 1.1329, -.1006, -.0728, -.0083, 1.1187) * c;
  if (g == 2) return mat3(1.2249, -.0420, -.0197, -.2247, 1.0419, -.0786, 0., 0., 1.0979) * c;
  if (g == 3) return mat3(1.6269, -.1785, -.0444, -.5401, 1.4179, -.1959, -.0868, -.2394, 1.2404) * c;
  if (g == 4) return mat3(1.5890, -.0447, -.0080, -.5137, 1.1557, -.0939, -.0753, -.1110, 1.1019) * c;
  if (g == 5) return mat3(1.6175, -.0706, -.0211, -.5373, 1.3346, -.2270, -.0802, -.2640, 1.2481) * c;
  return c;
}
vec3 hable(vec3 x){ const float A = .15, B = .5, C = .1, D = .2, E = .02, F = .3; return ((x * (A * x + C * B) + D * E) / (x * (A * x + B) + D * F)) - E / F; }
vec3 agx(vec3 c){
  const mat3 i = mat3(.842479062253094, .0423282422610123, .0423756549057051, .0784335999999992, .878468636469772, .0784336, .0792237451477643, .0791661274605434, .879142973793104);
  const mat3 o = mat3(1.19687900512017, -.0528968517574562, -.0529716355144438, -.0980208811401368, 1.15190312990417, -.0980434501171241, -.0990297440797205, -.0989611768448433, 1.15107367264116);
  c = i * max(c, 1e-10); c = clamp(log2(c), -12.47393, 4.026069); c = (c + 12.47393) / 16.5;
  vec3 x2 = c * c, x4 = x2 * x2; c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + .4298 * x2 + .1191 * c - .00232;
  return pow(max(o * c, 0.), vec3(2.2));
}
vec3 tonemap(vec3 c, int t){
  c = max(c, 0.);
  if (t == 1) return clamp((c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14), 0., 1.);
  if (t == 2) return clamp(agx(c), 0., 1.);
  if (t == 3) return c / (1. + c);
  if (t == 4) return clamp(hable(c * 2.) / hable(vec3(11.2)), 0., 1.);
  return clamp(c, 0., 1.);
}
vec3 colorIn(vec3 c, int tr, int ga, int tm, float ev){
  if (tr == 0) return c;
  vec3 l = gamutTo709(toLinear(c, tr), ga) * exp2(ev);
  return srgbEnc(tonemap(l, tm));
}
`;
  SH._CM = CM;

  /* source -> frame, now with a second (crossfade) source */
  SH.place = H + `
uniform sampler2D uSrc, uSrc2, uMap; uniform float uUseMap, uZoom, uRot, uFit, uMix;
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
  vec4 c = texture(uSrc, su);
  if (uMix > 0.) c = mix(c, texture(uSrc2, su), uMix);
  o = vec4(mix(uBg, c.rgb, c.a), 1.);
}`;

  /* input colour transform + creative/technical 3D LUT */
  SH.colorin = H + CM + `
uniform sampler2D uTex; uniform highp sampler3D uLut; uniform float uTr, uGa, uTm, uEv, uLutOn, uLutAmt, uLutN; uniform vec3 uLutMin, uLutMax;
void main(){
  vec3 c = texture(uTex, vUv).rgb;
  c = colorIn(c, int(uTr + .5), int(uGa + .5), int(uTm + .5), uEv);
  if (uLutOn > .5) {
    vec3 q = clamp((c - uLutMin) / (uLutMax - uLutMin), 0., 1.);
    vec3 l = texture(uLut, q * (uLutN - 1.) / uLutN + .5 / uLutN).rgb;
    c = mix(c, l, uLutAmt);
  }
  o = vec4(clamp(c, 0., 1.), 1.);
}`;

  /* Mischmodi (gemeinsam fuer SH.layer und SH.objmix) */
  const BL = `
vec3 ov(vec3 a, vec3 b){ return mix(2. * a * b, 1. - 2. * (1. - a) * (1. - b), step(.5, a)); }
vec3 blendM(vec3 a, vec3 b, int m){
  if (m == 1) return a * b; if (m == 2) return 1. - (1. - a) * (1. - b); if (m == 3) return ov(a, b);
  if (m == 4) return (1. - 2. * b) * a * a + 2. * b * a; if (m == 5) return ov(b, a);
  if (m == 6) return a / max(1. - b, 1e-3); if (m == 7) return 1. - (1. - a) / max(b, 1e-3);
  if (m == 8) return max(a, b); if (m == 9) return min(a, b); if (m == 10) return abs(a - b); if (m == 11) return a + b - 2. * a * b;
  if (m == 12) return a + (lum(b) - lum(a)); if (m == 13) return vec3(lum(a)) + (b - lum(b));
  return b;
}
`;

  /* one media layer composited over (or under) the current frame */
  SH.layer = H + CM + `
uniform sampler2D uTex, uL0, uL1; uniform float uMixAB;
uniform vec2 uRes, uLSize, uPos, uFlip; uniform float uScale, uAspect, uRot, uFit, uOpacity, uBlend, uTile;
uniform float uExp, uCon, uSat, uHue, uTemp, uInv, uDuo; uniform vec3 uDuoA, uDuoB;
uniform float uKey, uKeyTol, uKeySoft, uSpill; uniform vec3 uKeyCol; uniform vec2 uLuma;
uniform float uMask, uFeather, uEdge, uRound, uCell, uK; uniform vec4 uCrop;
uniform float uUnder, uPaperTol; uniform vec3 uPaper;
uniform float uTr, uGa, uTm, uEv, uPremul;
/* O1: Ausgabeart (1 = Ebene allein: Farbe + Alpha), Form der Ebene, Platzierung wie die Quelle (follow) */
uniform float uOutMode, uHasShape, uShapeInv, uShapeSoft, uShapeStr, uFollow, uFZoom, uFRot, uFFit; uniform sampler2D uShape; uniform vec2 uFOff, uFFlip;
${BL}
vec3 hueRot(vec3 c, float h){ const mat3 toY = mat3(.299, .596, .211, .587, -.274, -.523, .114, -.322, .312), toR = mat3(1., 1., 1., .956, -.272, -1.106, .621, -.647, 1.703);
  vec3 y = toY * c; float cs = cos(h), sn = sin(h); y.yz = mat2(cs, sn, -sn, cs) * y.yz; return toR * y; }
float bayer4(vec2 p){ ivec2 q = ivec2(mod(p, 4.)); int i = q.x + q.y * 4;
  int v[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5); return (float(v[i]) + .5) / 16.; }
float sdRound(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
void main(){
  vec3 base = texture(uTex, vUv).rgb;
  float A = uRes.x / uRes.y, la = uLSize.x / uLSize.y * uAspect;
  vec2 sz = uFit < .5 ? (la > A ? vec2(A, A / la) : vec2(la, 1.)) : uFit < 1.5 ? (la > A ? vec2(la, 1.) : vec2(A, A / la)) : uFit < 2.5 ? vec2(A, 1.) : vec2(la, 1.) * .5;
  sz *= uScale;
  vec2 p = rot(-uRot) * ((vUv - .5) * vec2(A, 1.) - uPos);
  vec2 lu = p / sz + .5;
  if (uTile > .5) lu = abs(mod(lu + 1., 2.) - 1.);
  bool fol = uFollow > .5;
  if (fol) {   // O1 follow: genau wie die Quelle (SH.place) mit dem Rahmen S.frame platziert
    float sa = uLSize.x / uLSize.y;
    vec2 pf = (vUv - .5) * vec2(A, 1.);
    pf = rot(-uFRot) * pf; pf /= uFZoom; pf *= uFFlip;
    float hs = uFFit > .5 ? min(1., A / sa) : max(1., A / sa);
    vec2 szf = vec2(sa * hs, hs);
    lu = pf / szf + .5;
    lu += uFOff * (max(vec2(0.), 1. - vec2(A, 1.) / (szf * uFZoom)) * .5);
    sz = szf * uFZoom;
  }
  // visible (cropped) window in layer uv, and the shape mask in frame units
  vec2 c0 = vec2(uCrop.x, uCrop.w), c1 = vec2(1. - uCrop.y, 1. - uCrop.z);
  vec2 hc = (c1 - c0) * .5 * sz, mc = ((c0 + c1) * .5 - .5) * sz, q = (lu - .5) * sz - mc;
  int mk = int(uMask + .5); float d;
  if (mk == 1) { vec2 e = q / max(hc, 1e-4); d = (1. - length(e)) * min(hc.x, hc.y); }
  else if (mk == 2) d = -sdRound(q, hc, uRound * min(hc.x, hc.y));
  else if (mk == 3) { vec2 e = abs(q) / max(hc, 1e-4); d = (1. - e.x - e.y) * min(hc.x, hc.y) * .7071; }
  else d = min(hc.x - abs(q.x), hc.y - abs(q.y));
  if (uTile > .5 && mk == 0) d = 1.;
  float a = uFeather > 1e-4 ? smoothstep(0., uFeather, d) : step(0., d);
  if (fol) a = (all(greaterThanEqual(lu, vec2(0.))) && all(lessThanEqual(lu, vec2(1.)))) ? 1. : 0.;
  if (a <= 0. && uOutMode < .5) { o = vec4(base, 1.); return; }
  vec2 tu = clamp(lu, 0., 1.); if (!fol) { if (uFlip.x < 0.) tu.x = 1. - tu.x; if (uFlip.y < 0.) tu.y = 1. - tu.y; }
  float sh = 1.;
  if (uHasShape > .5) {   // O1 Form: Pixelmaske in Bildkoordinaten der Ebene, optional weich, umgekehrt, mit Staerke
    float m = texture(uShape, tu).r;
    if (uShapeSoft > .3) {
      vec2 rd = uShapeSoft / max(sz * uRes.y, vec2(1e-4)); float acc = m;
      for (int i = 0; i < 12; i++) { float fi = float(i) + .5, an = fi * 2.39996, rr = sqrt(fi / 12.); acc += texture(uShape, clamp(tu + vec2(cos(an), sin(an)) * rr * rd, 0., 1.)).r; }
      m = acc / 13.;
    }
    if (uShapeInv > .5) m = 1. - m;
    sh = mix(1., m, uShapeStr);
  }
  vec4 lc = texture(uL0, tu);
  if (uMixAB > 0.) lc = mix(lc, texture(uL1, tu), uMixAB);
  if (uPremul > .5 && lc.a > 0.) lc.rgb /= lc.a;
  vec3 c = colorIn(lc.rgb, int(uTr + .5), int(uGa + .5), int(uTm + .5), uEv);
  // keying (before grading so the key colour matches the footage)
  float ka = 1.;
  int km = int(uKey + .5);
  if (km == 1) {
    vec2 cb = vec2(dot(c, vec3(-.1687, -.3313, .5)), dot(c, vec3(.5, -.4187, -.0813)));
    vec2 kb = vec2(dot(uKeyCol, vec3(-.1687, -.3313, .5)), dot(uKeyCol, vec3(.5, -.4187, -.0813)));
    float dd = length(cb - kb);
    ka = smoothstep(uKeyTol, uKeyTol + uKeySoft + 1e-4, dd);
    float sp = (1. - smoothstep(uKeyTol, uKeyTol + uKeySoft * 3. + .1, dd)) * uSpill;
    c = mix(c, vec3(lum(c)), sp);
  } else if (km == 2) {
    float l = lum(c); ka = smoothstep(uLuma.x - uKeySoft, uLuma.x + uKeySoft + 1e-4, l) * (1. - smoothstep(uLuma.y - uKeySoft - 1e-4, uLuma.y + uKeySoft, l));
  }
  // grading
  c *= exp2(uExp);
  c = (c - .5) * uCon + .5;
  c = mix(vec3(lum(c)), c, uSat);
  if (abs(uHue) > 1e-4) c = hueRot(c, uHue);
  c += vec3(uTemp, 0., -uTemp) * .12;
  c = clamp(c, 0., 1.);
  if (uInv > .5) c = 1. - c;
  if (uDuo > 0.) c = mix(c, mix(uDuoA, uDuoB, smoothstep(.05, .95, lum(c))), uDuo);
  // edge style: soft / halftone dots / bayer / lines (dissolves the soft edge into print patterns)
  int es = int(uEdge + .5);
  if (es > 0 && a < .999) {
    float cell = max(2., uCell * uK);
    if (es == 1) { vec2 g = rot(.7854) * gl_FragCoord.xy / cell; float r = length(fract(g) - .5) / .7071; a = 1. - smoothstep(sqrt(a) - .08, sqrt(a) + .08, r); }
    else if (es == 2) a = step(bayer4(floor(gl_FragCoord.xy / max(1., cell * .25))), a);
    else a = step(fract(gl_FragCoord.y / cell), a);
  }
  a *= lc.a * ka * uOpacity * sh;
  if (uOutMode > .5) { o = vec4(c, clamp(a, 0., 1.)); return; }
  if (uUnder > .5) a *= 1. - smoothstep(uPaperTol, uPaperTol + .1, distance(base, uPaper));
  vec3 r = clamp(blendM(base, c, int(uBlend + .5)), 0., 1.);
  o = vec4(mix(base, r, clamp(a, 0., 1.)), 1.);
}`;

  /* O1: Ebene mit eigenem Look auf den Stand legen: Look-Ergebnis (uObj) mit Alpha der Ebene (uA.a, enthaelt Form), Deckkraft und Mischmodus */
  SH.objmix = H + BL + `
uniform sampler2D uTex, uObj, uA; uniform float uBlend, uOpacity;
void main(){
  vec3 base = texture(uTex, vUv).rgb, c = texture(uObj, vUv).rgb;
  float a = clamp(texture(uA, vUv).a * uOpacity, 0., 1.);
  vec3 r = clamp(blendM(base, c, int(uBlend + .5)), 0., 1.);
  o = vec4(mix(base, r, a), 1.);
}`;
})(typeof self !== 'undefined' ? self : this);
