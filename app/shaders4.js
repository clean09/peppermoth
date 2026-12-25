/* i18n-done (Stufe 15 B4): Effekt- und Reglernamen: Namen und Beschriftungen stehen als Daten (Schluessel) auf Deutsch, die Anzeige uebersetzt sie; englische Eintraege in lang/en-g4.js */
/* DOT LAB - shaders v5: lab nodes, generators, new effects */
(function (root) {
  'use strict';
  const SH = root.DotShaders, H = SH._H, FX = SH._FX, D = root.DotData;

  const hex = h => { const n = parseInt(String(h).replace('#', ''), 16) || 0; return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  const D2R = Math.PI / 180;

  /* ---------- shared GLSL chunks ---------- */
  // resolution fallback: when uRes is not provided derive it from screen-space derivatives of vUv
  const NH = H + `
uniform vec2 uRes;
vec2 resOf(){ return uRes.x > 1. ? uRes : vec2(1. / max(abs(dFdx(vUv.x)), 1e-6), 1. / max(abs(dFdy(vUv.y)), 1e-6)); }
`;
  const GRAD = `
uniform float uGrad[24]; uniform float uGN;
vec3 gradAt(float t){
  int n = int(clamp(uGN + .5, 1., 8.));
  if (n < 2) return vec3(uGrad[0], uGrad[1], uGrad[2]);
  float x = clamp(t, 0., 1.) * float(n - 1);
  int i = int(min(floor(x), float(n - 2)));
  float f = x - float(i);
  vec3 a = vec3(uGrad[i * 3], uGrad[i * 3 + 1], uGrad[i * 3 + 2]);
  vec3 b = vec3(uGrad[i * 3 + 3], uGrad[i * 3 + 4], uGrad[i * 3 + 5]);
  return mix(a, b, f);
}
`;

  /* ================= NODE SHADERS ================= */

  SH.n_solid = NH + GRAD + `
uniform float uMode, uAng, uScale, uTime, uSpeed, uDither; uniform vec2 uCenter;
float bayer8(vec2 fc){
  ivec2 q = ivec2(mod(fc, 8.)); int v = 0;
  for (int i = 0; i < 3; i++) { int xb = (q.x >> i) & 1, yb = (q.y >> i) & 1; v = (v << 2) | (((xb ^ yb) << 1) | yb); }
  return (float(v) + .5) / 64.;
}
void main(){
  vec2 res = resOf(); float asp = res.x / res.y;
  float sc = max(uScale, .001);
  int m = int(uMode + .5);
  vec3 c;
  if (m == 0) c = gradAt(0.);
  else {
    vec2 p = (vUv - uCenter) * vec2(asp, 1.);
    float t = 0.;
    if (m == 1) { vec2 d = vec2(cos(uAng), sin(uAng)); t = dot(p, d) / (sc * (abs(d.x) * asp + abs(d.y))) + .5; }
    else if (m == 2) t = length(p) / (sc * .7);
    else if (m == 3) t = fract((atan(p.y, p.x) - uAng) / TAU + .5) * max(1., floor(sc + .5));
    else { vec2 q = rot(uAng) * p; t = (abs(q.x) + abs(q.y)) / (sc * .7); }
    float sp = uTime * uSpeed;
    if (m == 3) t = fract(t - sp);
    else if (abs(uSpeed) > 1e-4) t = tri((t - sp) * .5);
    c = gradAt(t);
    if (m == 3) { // smooth wrap: blend the seam when first/last colours differ
      const float bw = .08;
      if (t > 1. - bw) c = mix(c, gradAt(0.), .5 * smoothstep(1. - bw, 1., t));
      else if (t < bw) c = mix(c, gradAt(1.), .5 * (1. - smoothstep(0., bw, t)));
    }
  }
  if (uDither > 0.) {
    float L = mix(64., 4., uDither);
    float b = bayer8(gl_FragCoord.xy);
    c = floor(c * (L - 1.) + b) / (L - 1.);
  }
  o = vec4(c, 1.);
}`;

  SH.n_mix = NH + `
uniform sampler2D uTex, uB, uMask; uniform float uHasMask, uMaskInv, uMode, uAmt;
float sat3(vec3 c){ return max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b)); }
vec3 setLum(vec3 c, float l){
  c += l - lum(c);
  float L = lum(c), n = min(c.r, min(c.g, c.b)), x = max(c.r, max(c.g, c.b));
  if (n < 0.) c = L + (c - L) * L / (L - n + 1e-5);
  if (x > 1.) c = L + (c - L) * (1. - L) / (x - L + 1e-5);
  return c;
}
vec3 setSat(vec3 c, float s){
  float mn = min(c.r, min(c.g, c.b)), mx = max(c.r, max(c.g, c.b));
  if (mx > mn) return (c - mn) * s / (mx - mn);
  return vec3(0.);
}
float softc(float a, float b){
  if (b <= .5) return a - (1. - 2. * b) * a * (1. - a);
  float d = a <= .25 ? ((16. * a - 12.) * a + 4.) * a : sqrt(a);
  return a + (2. * b - 1.) * (d - a);
}
vec3 hardl(vec3 a, vec3 b){ return mix(2. * a * b, 1. - 2. * (1. - a) * (1. - b), step(.5, b)); }
vec3 blend(vec3 a, vec3 b, int m){
  if (m == 0) return b;
  if (m == 1) return a * b;
  if (m == 2) return 1. - (1. - a) * (1. - b);
  if (m == 3) return hardl(b, a);
  if (m == 4) return vec3(softc(a.r, b.r), softc(a.g, b.g), softc(a.b, b.b));
  if (m == 5) return hardl(a, b);
  if (m == 6) return min(vec3(1.), a / max(1. - b, 1e-3));
  if (m == 7) return 1. - min(vec3(1.), (1. - a) / max(b, 1e-3));
  if (m == 8) return max(a, b);
  if (m == 9) return min(a, b);
  if (m == 10) return abs(a - b);
  if (m == 11) return a + b - 2. * a * b;
  if (m == 12) return setLum(a, lum(b));
  if (m == 13) return setLum(b, lum(a));
  if (m == 14) return min(a + b, vec3(1.));
  if (m == 15) return max(a - b, vec3(0.));
  if (m == 16) return setLum(setSat(b, sat3(a)), lum(a));
  float k = smoothstep(.25, .6, lum(b));
  return mix(a, b, k);
}
void main(){
  vec3 a = texture(uTex, vUv).rgb, b = texture(uB, vUv).rgb;
  float mk = uHasMask > .5 ? lum(texture(uMask, vUv).rgb) : 1.;
  if (uMaskInv > .5) mk = 1. - mk;
  vec3 r = clamp(blend(a, b, int(uMode + .5)), 0., 1.);
  o = vec4(mix(a, r, clamp(uAmt, 0., 1.) * mk), 1.);
}`;

  SH.n_gradmap = NH + GRAD + `
uniform sampler2D uTex; uniform float uAmt, uOff, uCycles, uSpeed, uTime, uHolo;
vec3 rainbow(float t){ return .5 + .5 * cos(TAU * (t + vec3(0., .33, .67))); }
void main(){
  vec2 res = resOf(); vec2 px = 1. / res;
  vec3 src = texture(uTex, vUv).rgb;
  float l = lum(src);
  float cy = max(uCycles, .0001);
  float t = l * cy + uOff + uTime * uSpeed;
  bool rep = cy > 1.001 || abs(uSpeed) > 1e-4;
  t = rep ? fract(t) : clamp(t, 0., 1.);
  vec3 g = gradAt(t);
  if (uHolo > 0.) {
    float lx = lum(texture(uTex, vUv + vec2(2., 0.) * px).rgb) - lum(texture(uTex, vUv - vec2(2., 0.) * px).rgb);
    float ly = lum(texture(uTex, vUv + vec2(0., 2.) * px).rgb) - lum(texture(uTex, vUv - vec2(0., 2.) * px).rgb);
    float mag = length(vec2(lx, ly));
    float ang = atan(ly, lx + 1e-5);
    vec3 h = rainbow(l * 1.3 + ang / TAU + uTime * uSpeed * .5 + uOff);
    float k = clamp(uHolo * (.35 + min(mag * 6., .65)), 0., 1.);
    g = mix(g, h * (.4 + .9 * lum(g)), k);
  }
  o = vec4(mix(src, g, clamp(uAmt, 0., 1.)), 1.);
}`;

  SH.n_transform = NH + `
uniform sampler2D uTex; uniform vec2 uOff; uniform float uScale, uRot, uTile; uniform vec3 uBg;
void main(){
  vec2 res = resOf(); float asp = res.x / res.y;
  vec2 p = (vUv - .5) * vec2(asp, 1.);
  p = rot(uRot) * p;
  p /= max(uScale, .0001);
  vec2 uv = p / vec2(asp, 1.) + .5 - uOff;
  int tm = int(uTile + .5);
  if (tm == 1) uv = fract(uv);
  else if (tm == 2) uv = 1. - abs(1. - mod(uv, 2.));
  else if (any(lessThan(uv, vec2(0.))) || any(greaterThan(uv, vec2(1.)))) { o = vec4(uBg, 1.); return; }
  o = vec4(texture(uTex, uv).rgb, 1.);
}`;

  SH.n_channel = NH + `
uniform sampler2D uTex, uB; uniform float uMode, uThr, uSoft, uLevels;
void main(){
  vec2 px = 1. / resOf();
  vec3 c = texture(uTex, vUv).rgb;
  int m = int(uMode + .5);
  vec3 r;
  float l = lum(c);
  if (m == 0) r = vec3(l);
  else if (m == 1) r = vec3(smoothstep(uThr - uSoft * .5 - 1e-4, uThr + uSoft * .5 + 1e-4, l));
  else if (m == 2) r = 1. - c;
  else if (m == 3) { float L = max(uLevels, 2.); r = floor(c * (L - 1.) + .5) / (L - 1.); }
  else if (m == 4) r = vec3(lum(texture(uB, vUv).rgb) * l);
  else {
    float tl = lum(texture(uTex, vUv + px * vec2(-1., 1.)).rgb), t0 = lum(texture(uTex, vUv + px * vec2(0., 1.)).rgb), tr = lum(texture(uTex, vUv + px * vec2(1., 1.)).rgb);
    float l0 = lum(texture(uTex, vUv + px * vec2(-1., 0.)).rgb), r0 = lum(texture(uTex, vUv + px * vec2(1., 0.)).rgb);
    float bl = lum(texture(uTex, vUv + px * vec2(-1., -1.)).rgb), b0 = lum(texture(uTex, vUv + px * vec2(0., -1.)).rgb), br = lum(texture(uTex, vUv + px * vec2(1., -1.)).rgb);
    float gx = (tr + 2. * r0 + br) - (tl + 2. * l0 + bl), gy = (tl + 2. * t0 + tr) - (bl + 2. * b0 + br);
    r = vec3(clamp(length(vec2(gx, gy)), 0., 1.));
  }
  o = vec4(r, 1.);
}`;

  /* ---------- procedural pattern generator ---------- */
  SH.n_pattern = NH + `
uniform float uType, uSeed, uScale, uDetail, uSpeed, uWarp, uLine, uGlow, uTime;
uniform vec3 uColA, uColB, uColC;
float px, SD, TT, SCL, DT, WP, LN, GL, ASP; vec3 cA, cB, cC; vec2 RES;
float aaL(float d, float w, float pp){ return 1. - smoothstep(w - pp, w + pp, abs(d)); }
float fil(float d, float pp){ return 1. - smoothstep(-pp, pp, d); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = rot(.6) * p * 2.03 + 17.1; a *= .5; } return s / .96875; }
float fbm3(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 3; i++) { s += a * vnoise(p); p = rot(.6) * p * 2.03 + 17.1; a *= .5; } return s / .875; }
vec3 rainbow(float t){ return .5 + .5 * cos(TAU * (t + vec3(0., .33, .67))); }
float sdSeg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); return length(pa - ba * h); }
float h11(float x){ return hash12(vec2(x, 3.17)); }

/* 0 hexgrid */
vec3 t_hex(vec2 p){
  p *= 1.6 + SCL * 1.4;
  p += WP * 2. * (vec2(fbm3(p * .4 + TT * .1 + SD), fbm3(p * .4 + 7. - TT * .08)) - .5);
  vec2 s = vec2(1.7320508, 1.);
  vec4 hc = floor(vec4(p, p - vec2(1., .5)) / s.xyxy) + .5;
  vec4 h = vec4(p - hc.xy * s, p - (hc.zw + .5) * s);
  vec4 r = dot(h.xy, h.xy) < dot(h.zw, h.zw) ? vec4(h.xy, hc.xy) : vec4(h.zw, hc.zw + .5);
  vec2 q = abs(r.xy);
  float e = .5 - max(dot(q, s * .5), q.y);
  vec2 id = r.zw;
  float hh = hash12(id + SD);
  float pul = .5 + .5 * sin(TT * 2. + hh * TAU);
  float wave = smoothstep(.45, 1., .5 + .5 * sin(length(id) * .45 - TT * 2.2 + hh * 2.));
  float pp = px * (1.6 + SCL * 1.4);
  float w = .015 + LN * .06;
  float edge = aaL(e, w, pp);
  float fill = smoothstep(0., pp * 2., e);
  vec3 c = cA;
  c += cB * (.06 + .22 * pul * hh) * fill * smoothstep(.5, .1, e);
  c += cB * exp(-e * 9.) * GL * (.18 + .35 * pul) * fill;
  c += cB * edge * (.75 + .45 * pul);
  c += cC * wave * fill * (.12 + .4 * smoothstep(.0, .5, e));
  c += cC * edge * wave * (.9 + GL * .4);
  c += (cB + cC) * .5 * exp(-e * 40.) * wave * GL * .4;
  return c;
}

/* 1 synthwave */
vec3 t_synth(vec2 p){
  float yh = .12;
  float y = yh - p.y;
  float sk = clamp((p.y - yh) / (1. - yh), 0., 1.);
  vec3 sky = mix(cC * .35 + cB * .3, cA, pow(sk, .5));
  vec2 sg = floor(p * 38. + SD);
  float sh = hash12(sg);
  sky += step(.985, sh) * (.5 + .5 * sin(TT * 3. + sh * 40.)) * smoothstep(.1, .45, sk) * .8;
  vec2 sc = vec2(0., yh + .36); float R = .4 * (.6 + .4 * SCL);
  vec2 s = (p - sc) / R; float sd = length(s);
  float yy = s.y * .5 + .5;
  float gap = smoothstep(.62, 0., yy) * .75;
  float f = fract(yy * 9. - TT * .06);
  float vis = yy < .62 ? smoothstep(gap, gap + .09, f) : 1.;
  vec3 sunC = mix(cB, mix(cB, vec3(1., .92, .5), .85), clamp(yy, 0., 1.));
  float sun = fil((sd - 1.) * R, px);
  sky += sunC * sun * vis;
  sky += cB * exp(-max(sd - 1., 0.) * 2.4) * .55 * GL * (1. - sun);
  float z = 1. / max(y, .002);
  float lu = p.x * z * SCL * .5, lv = (z + TT * 1.5) * SCL * .5;
  float du = abs(fract(lu - .5) - .5), dv = abs(fract(lv - .5) - .5);
  float fu = fwidth(lu), fv = fwidth(lv);
  float th = .02 + LN * .07;
  float g = max(1. - smoothstep(th, th + fu * 1.3, du), 1. - smoothstep(th, th + fv * 1.3, dv));
  g *= 1. - smoothstep(.25, .65, max(fu, fv));
  vec3 fl = mix(cA * .7, cC * .2, exp(-y * 5.));
  fl += cC * g * 1.1 + cC * g * exp(-y * 6.) * GL;
  fl += cC * exp(-y * 9.) * .35 * GL;
  vec3 c = mix(fl, sky, smoothstep(-px, px, p.y - yh));
  c += mix(cB, cC, .5) * exp(-abs(p.y - yh) * 70.) * (.6 + GL * .5);
  return c;
}

/* 2 topo */
vec3 t_topo(vec2 p){
  vec2 q = p * (.9 * SCL);
  q += WP * 1.5 * (vec2(fbm(q * .7 + SD), fbm(q * .7 + 13. - SD)) - .5);
  float n = fbm(q * .8 + vec2(SD * .37, TT * .04));
  float f = (n - .15) * (4. + DT * 12.);
  float fw = max(fwidth(f), 1e-4);
  float wd = .5 + LN * 1.6;
  float d1 = abs(fract(f - .5) - .5) / fw;
  float l1 = 1. - smoothstep(wd, wd + 1., d1);
  float f5 = f / 5.;
  float d5 = abs(fract(f5 - .5) - .5) / max(fwidth(f5), 1e-4);
  float l5 = 1. - smoothstep(wd * 1.8, wd * 1.8 + 1., d5);
  vec3 c = cA;
  c = mix(c, cC * .12 + cA * .9, smoothstep(.40, .34, n));
  c += cB * .07 * smoothstep(.55, .8, n);
  c = mix(c, cB * .55, l1 * (1. - l5) * .75);
  c = mix(c, cB, l5);
  c += cB * (l1 + l5) * GL * .12;
  vec2 cp = (fract(p * 2.2) - .5) / 2.2;
  float cr = max(aaL(cp.x, px * .9, px) * step(abs(cp.y), .03), aaL(cp.y, px * .9, px) * step(abs(cp.x), .03));
  c += cC * cr * .6;
  return c;
}

/* 3 spiral */
float spStripe(float f, float aw, float duty){
  return 1. - smoothstep(duty * .5 - aw, duty * .5 + aw, abs(fract(f) - .5));
}
vec3 t_spiral(vec2 p){
  p += WP * .15 * vec2(sin(p.y * 3. + TT), cos(p.x * 3. + TT * 1.3));
  float r = length(p) + 1e-4, a = atan(p.y, p.x);
  float arms = floor(1. + DT * 7.);
  float K = 2.4 * SCL;
  float f = r * K + a * arms / TAU - TT * .6;
  float aw = clamp(px * sqrt(K * K + (arms * arms) / (TAU * TAU * r * r)), 0., .5);
  float duty = .25 + LN * .7;
  float v = spStripe(f, aw, duty);
  float v2 = spStripe(f - .13, aw, duty);
  vec3 c = mix(cA, cB, v);
  c += cC * max(v2 - v, 0.) * .65 * min(GL, 1.2);
  c += cC * GL * .22 * exp(-r * 3.);
  return c;
}

/* 4 moire */
float ringSet(vec2 p, vec2 c, float fr){
  float d = length(p - c) * fr;
  float s = cos(TAU * d);
  float w = max(fwidth(s), 1e-3);
  return clamp(s / w * .5 + .5, 0., 1.);
}
vec3 t_moire(vec2 p){
  p += WP * .25 * vec2(sin(p.y * 2.3 + TT), cos(p.x * 2.1 + TT * .8));
  float fr = 7. * SCL;
  vec2 c1 = vec2(cos(TT * .3), sin(TT * .4)) * .3 + (vec2(h11(SD), h11(SD + 4.)) - .5) * .4;
  float a = ringSet(p, c1, fr), b = ringSet(p, -c1, fr);
  float x = a + b - 2. * a * b;
  float thr = (LN - .5) * .0;
  vec3 c = mix(cA, cB, x);
  if (DT > .35) { float cc = ringSet(p, vec2(sin(TT * .2), cos(TT * .27)) * .6, fr * .93); x = abs(x - cc); c = mix(cA, cB, x); }
  c += cC * a * b * (1. - x) * .4 * (.3 + DT);
  c += cB * x * GL * .12;
  return c;
}

/* 5 opart */
vec3 t_opart(vec2 p){
  float r = length(p);
  vec2 q = p * (2.2 * SCL);
  q *= 1. + WP * .9 * exp(-r * r * 2.);
  q += WP * vec2(sin(q.y * .7 + TT * .7), cos(q.x * .7 + TT * .5)) * 1.1;
  q += DT * .6 * vec2(sin(q.y * 1.7 + TT), cos(q.x * 1.3 - TT * .8));
  float s = cos(PI * q.x) * cos(PI * q.y);
  float w = max(fwidth(s), 1e-3);
  float v = clamp(s / w * .5 + .5, 0., 1.);
  vec3 c = mix(cA, cB, v);
  c += cC * (1. - smoothstep(0., .12 + LN * .2, abs(s))) * GL * .55;
  return c;
}

/* 6 stars */
vec3 t_stars(vec2 p){
  vec3 c = cA + (cC * .5 + cB * .25) * .12 * fbm3(p * 1.3 + SD) * fbm3(p * .8 - SD + 5.);
  c += cC * pow(fbm(p * 1.1 + SD), 3.) * .3 * DT;
  for (int L = 0; L < 3; L++) {
    float fl = float(L);
    float cs = (7. + fl * 9.) * SCL * .7;
    vec2 q = p * cs + SD * (fl + 1.) + vec2(TT * (.08 + fl * .06), 0.);
    vec2 id = floor(q), f = fract(q) - .5;
    vec2 h = hash22(id + fl * 31.7);
    float on = step(hash12(id + fl * 7.7), .3 + .35 * DT);
    vec2 off = (h - .5) * .6;
    float d = length(f - off);
    float sz = .018 + h.x * h.x * .07 * (1. + DT);
    float tw = .65 + .35 * sin(TT * 3. + h.y * 40.);
    float core = smoothstep(sz, sz * .15, d);
    float glow = sz * sz / (d * d + sz * sz) * .25 * GL * (1. - smoothstep(.3, .48, d));
    vec3 sc = mix(vec3(1.), mix(cB, cC, h.y), .5);
    c += sc * (core + glow) * tw * on * (.5 + h.x);
  }
  float ca = .9;
  vec2 q2 = rot(ca) * p;
  float cols = 9. * SCL;
  float id = floor(q2.x * cols), lx = fract(q2.x * cols) - .5;
  float r = hash12(vec2(id, SD));
  float spd = .25 + r * .5;
  float hp = 3. - fract(TT * spd * .35 + r * 7.) * 6.;
  float td = q2.y - hp;
  float wd = abs(lx) / cols;
  float core = smoothstep(.004 * (1. + LN * 3.), 0., wd);
  float tail = step(0., td) * exp(-td * (4. + r * 4.)) * smoothstep(0., .02, td);
  float head = smoothstep(.03, 0., length(vec2(wd, td)));
  float on = step(.72 - .3 * DT, r);
  c += mix(cC, vec3(1.), .6) * (core * tail + head * core * 2.) * on * (1. + GL * .6);
  return c;
}

/* 7 lightning */
float bx(float y, float s){
  float x = (vnoise(vec2(y * 2.2, s)) - .5) * .55;
  x += (vnoise(vec2(y * 6.5, s + 9.)) - .5) * .22;
  x += (vnoise(vec2(y * 17., s + 19.)) - .5) * .08;
  x += (vnoise(vec2(y * 41., s + 27.)) - .5) * .03;
  return x;
}
vec3 t_light(vec2 p){
  vec3 c = cA;
  int nb = 1 + int(DT * 4. + .5);
  vec3 gc = mix(cC, cB, .2);
  vec3 cc = mix(vec3(1.), gc, .25);
  float flash = 0.;
  for (int i = 0; i < 5; i++) {
    if (i >= nb) break;
    float fi = float(i);
    float per = (1.1 + hash12(vec2(fi, SD)) * .8) / max(.3, 1.);
    float tt = TT / per + fi * .37;
    float ts = floor(tt), age = fract(tt) * per;
    float r = hash12(vec2(ts * 1.7 + fi * 13., SD));
    float x0 = (r - .5) * ASP * 1.3;
    float seed = ts * 3.1 + fi * 17. + SD;
    float env = exp(-age * 3.2) * (.65 + .35 * step(0., sin(age * 70.)));
    float amp = 1. + WP * 1.2;
    float slant = (hash12(vec2(seed, 4.)) - .5) * .5;
    float y = p.y;
    float xp = x0 + bx(y, seed) * amp + (1. - y) * slant;
    float d = abs(p.x - xp);
    d += smoothstep(-.85, -1., p.y) * .1 + max(0., -.95 - p.y);
    float db = 9.;
    for (int b = 0; b < 2; b++) {
      float fb = float(b);
      float yb = mix(.7, -.5, hash12(vec2(seed, fb * 7. + 1.)));
      float dir = hash12(vec2(seed, fb * 5. + 2.)) > .5 ? 1. : -1.;
      float xyb = x0 + bx(yb, seed) * amp + (1. - yb) * slant;
      float k = yb - y;
      float xb = xyb + dir * k * (.25 + .3 * hash12(vec2(seed, fb + 8.))) + (bx(y, seed + 5. + fb) - bx(yb, seed + 5. + fb)) * .9;
      float dd = abs(p.x - xb) + k * .03;
      if (k > 0. && k < .55) db = min(db, dd);
    }
    float w = .003 + LN * .007;
    float core = 1. - smoothstep(w, w + px * 2., d);
    float coreB = (1. - smoothstep(w * .6, w * .6 + px * 2., db)) * .7;
    float glow = (exp(-d * 14.) * .5 + exp(-d * 55.) * .5) + (exp(-db * 18.) * .5 + exp(-db * 60.) * .5) * .45;
    c += (cc * (core + coreB) + gc * glow * GL * .6) * env;
    flash += env;
  }
  c += cC * flash * .1 * (.5 + .5 * p.y);
  return c;
}

/* 8 lens flare */
vec3 t_flare(vec2 p){
  vec2 L = vec2(sin(TT * .35 + SD) * .55 * ASP * .6, cos(TT * .27 + SD * 1.3) * .28);
  vec2 d = p - L; float r = length(d);
  vec3 col = cA;
  float s2 = SCL * SCL;
  float core = 1. / (1. + r * r * 900. / s2);
  col += mix(vec3(1.), cB, .35) * core * (1. + GL * .5);
  col += cB * .5 * exp(-r * 6. / SCL) * GL;
  float a = atan(d.y, d.x);
  float N = 2. * floor(3. + DT * 9.);
  float rn = vnoise(vec2(a * 6. + SD, TT * .3));
  float rays = .3 + .7 * pow(abs(cos(a * N * .5 + rn * 3.)), 12. - LN * 8.);
  col += cB * rays * exp(-r * 2.5 / SCL) * .75 * GL;
  col += cC * exp(-abs(d.y) * (60. - LN * 40.)) * exp(-abs(d.x) * 1.3) * .8 * GL;
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    vec2 g = L * (.6 - fi * .55);
    float hr = h11(fi + SD * .1);
    float rr = (.07 + hr * .16) * SCL;
    float dg = length(p - g);
    float ring = aaL(dg - rr, .006 + LN * .01, px);
    float disc = smoothstep(rr, rr * .6, dg);
    vec3 tint = mix(rainbow(fi * .19 + hr), mix(cB, cC, hr), .5);
    col += tint * (ring * .45 + disc * .12 * (.3 + hr)) * GL;
  }
  float R = .55 * SCL;
  float ht = (r - R) / .1;
  col += rainbow(ht * .35 + .5) * exp(-ht * ht * 2.5) * .28 * GL;
  return col;
}

/* 9 wireframe terrain */
float terr(vec2 q){
  float h = vnoise(q * .35 + SD) + vnoise(q * .8 + SD * .5) * .4 + vnoise(q * 1.9) * .12;
  float v = smoothstep(.8, 4.2, abs(q.x));
  return (h - .55) * v * (1.4 + WP * 2.);
}
vec3 t_wire(vec2 p){
  vec3 ro = vec3(0., 1.4, TT * 1.8);
  vec3 rd = normalize(vec3(p.x * .8, p.y * .8 - .26, 1.));
  float t = .3; bool hit = false;
  for (int i = 0; i < 72; i++) {
    vec3 q = ro + rd * t;
    float h = q.y - terr(q.xz);
    if (h < .004 * t) { hit = true; break; }
    t += h * .5 + .012 * t;
    if (t > 42.) break;
  }
  float hz = exp(-abs(p.y + .05) * 7.);
  vec3 hor = cC * .35 * hz + cB * .12 * hz;
  vec3 sky = cA + hor;
  if (!hit) return sky;
  vec3 q = ro + rd * t;
  float fog = exp(-t * .075);
  vec2 gp = q.xz * (.9 * SCL);
  vec2 dd = abs(fract(gp - .5) - .5);
  float wl = t * px * .8 * .9 * SCL;
  float ww = .03 + LN * .09;
  float lin = 1. - smoothstep(ww, ww + wl * 1.3 + 1e-3, min(dd.x, dd.y));
  lin *= 1. - smoothstep(.25, .75, wl);
  float hh = clamp(terr(q.xz) * .8 + .35, 0., 1.);
  vec3 wc = mix(cB, cC, smoothstep(.45, 1., hh));
  vec3 fillc = cA * .6 + wc * .035;
  vec3 c = fillc + wc * lin * (1. + GL * .6);
  c += wc * exp(-min(dd.x, dd.y) * 18.) * .12 * GL * (1. - smoothstep(.25, .75, wl)) * fog;
  return mix(sky, c, fog);
}

/* 10 code rain */
vec3 t_code(vec2 p){
  // column width: 2 size classes chosen per column, detail -> more small glyphs
  float cols0 = floor(34. * SCL + 12.);
  float cs0 = RES.x / cols0;
  vec2 fp = vec2(vUv.x * RES.x, (1. - vUv.y) * RES.y);
  float big = step(.8 - DT * .35, hash12(vec2(floor(fp.x / (cs0 * 2.)), SD + 9.)));
  float cs = cs0 * mix(1., 2., big) * mix(1.1, .85, DT);
  vec2 fc = fp / cs;
  vec2 id = floor(fc), f = fract(fc);
  float r = hash12(vec2(id.x, SD));
  float r2 = hash12(vec2(id.x, SD + 2.));
  float spd = .35 + r * .9;
  float rows = RES.y / cs;
  float trail = 8. + 18. * r2;
  vec3 col = cA;
  float acc = 0.;
  for (int k = 0; k < 2; k++) {
    float fk = float(k);
    float head = fract(TT * spd * .12 + r * 5. + fk * .47) * (rows + trail);
    float dist = head - id.y - .5;
    float on = step(-.5, dist) * step(dist, trail) * step(fk * .5, hash12(vec2(id.x, SD + 5.)) + .45 - fk * .1);
    float inten = on * exp(-max(dist, 0.) * (3.2 / trail));
    float isHead = on * (1. - smoothstep(0., 1.6, dist));
    vec2 gp = floor((f - vec2(.12, .08)) / vec2(.76, .84) * vec2(4., 6.));
    float inside = step(.12, f.x) * step(f.x, .88) * step(.08, f.y) * step(f.y, .92);
    float chg = floor(TT * (1.2 + r * 3.) + hash12(id) * 9. + fk * 3.);
    float bit = step(.42 - DT * .12, hash12(id * 1.37 + gp * 7.1 + chg * 3.3 + fk * 5.));
    // glyph hint: add bars so it reads as symbols
    float bar = step(.5, hash12(vec2(gp.y, id.x) + chg)) * step(abs(f.y - .5), .08) * step(.18, f.x) * step(f.x, .82);
    float gl = max(inside * bit, bar);
    float flick = .75 + .25 * hash12(id + floor(TT * 8.) + fk);
    vec3 body = mix(cB, cC, .25 * hash12(id + 3.)) * (.55 + .45 * flick);
    col += body * gl * inten * 1.15;
    col += mix(cC, vec3(1.), .75) * gl * isHead * 1.6;
    // soft glow trail around the column / head halo
    vec2 cc = (f - .5) * cs / RES.y * 2.;
    col += cB * inten * .07 * GL * (1. - gl);
    col += mix(cC, vec3(1.), .5) * isHead * exp(-length(f - .5) * 2.6) * .45 * GL;
    acc += inten;
  }
  float ph = step(.5, hash12(id + SD));
  col += cB * .018 * ph * step(.12, f.x) * step(f.x, .88) * step(.08, f.y) * step(.5, hash12(id * 2.1 + SD)) * (1. - clamp(acc, 0., 1.));
  return col;
}

/* 11 static */
vec3 t_static(vec2 p){
  float ps = max(1., floor(SCL * 1.5));
  vec2 fc = gl_FragCoord.xy;
  float barY = fract(-TT * .12);
  float dB = vUv.y - barY;
  float bar = smoothstep(.09, 0., abs(dB)) + smoothstep(.09, 0., abs(dB + 1.)) * 0.;
  float row = floor(fc.y / ps);
  float jit = (hash12(vec2(row, floor(TT * 30.))) - .5) * WP * .08 * (.3 + bar * 3.);
  vec2 g = floor((fc + vec2(jit * RES.x, 0.)) / ps);
  float fr = floor(TT * 40.);
  float n = hash12(g + fr * 13.7);
  float n2 = mix(n, hash12(g * 1.7 + fr * 5.1 + 9.), .3);
  vec3 col = mix(cA, mix(cB, vec3(1.), .7), pow(n2, 1.1 + (1. - DT) * .8));
  col += (vec3(hash12(g + fr * 3.1), hash12(g + fr * 7.7), hash12(g + fr * 11.3)) - .5) * .15 * DT;
  col += cC * bar * (.25 + .15 * n);
  float sl = .5 + .5 * sin(fc.y / ps * PI);
  col *= 1. - (.25 + LN * .4) * sl;
  float lineHit = step(1. - .06 * LN * 2. - .01, hash12(vec2(row, floor(TT * 20.))));
  col = mix(col, vec3(1.), lineHit * .5);
  col += cC * GL * .08;
  return col;
}

/* 12 liquid chrome */
float chf(vec2 q){
  q += vec2(vnoise(q * .55 + TT * .08 + SD), vnoise(q * .55 + 5.2 - TT * .07)) * (.8 + 1.4 * WP);
  return vnoise(q * .5 + vec2(0., TT * .06)) * .7 + vnoise(q * 1.05 - TT * .04 + 3.) * .3;
}
vec3 t_chrome(vec2 p){
  vec2 q = p * (1.5 * SCL);
  float e = .03;
  float h0 = chf(q), hx = chf(q + vec2(e, 0.)), hy = chf(q + vec2(0., e));
  float k = .5 * (1. + DT);
  vec3 n = normalize(vec3((h0 - hx) / e * k, (h0 - hy) / e * k, 1.));
  vec3 r = vec3(2. * n.z * n.xy, 2. * n.z * n.z - 1.);
  // environment: horizon-style mercury sky (dark floor, bright sky, sharp horizon line)
  float bands = 2. + DT * 6.;
  float ev = (r.y * .5 + .5) * bands + h0 * 1.4 + r.x * .6;
  float w = fwidth(ev) * 1.2 + .02 + (1. - LN) * .14;
  float saw = abs(fract(ev) - .5) * 2.;
  float band = smoothstep(.45 - w, .45 + w, saw);
  float shade = .5 + .5 * cos(ev * PI);
  vec3 dark = mix(cA * .25, cA * .55 + cC * .12, shade);
  vec3 lite = mix(vec3(.62, .64, .7), vec3(.97), smoothstep(.2, 1., shade));
  vec3 c = mix(dark, lite, band);
  c = mix(c, c * (.55 + .9 * mix(cB, cC, h0)) , .25);
  c += cC * pow(max(1. - n.z, 0.), 1.5) * 1.6 * GL * .35;
  vec3 L = normalize(vec3(.4, .6, .7));
  float sp = pow(max(dot(normalize(r), L), 0.), 220.);
  c += vec3(1.) * smoothstep(.35, .6, sp) * 1.6;
  c += vec3(1.) * pow(max(dot(normalize(r), normalize(vec3(-.5, .3, .8))), 0.), 90.) * .5;
  return c;
}

/* 13 bauhaus */
vec2 rot90(vec2 q, int k){
  for (int i = 0; i < 3; i++) { if (i < k) q = vec2(1. - q.y, q.x); }
  return q;
}
vec3 t_bauhaus(vec2 p){
  float n = floor(2. + SCL * 2.5);
  vec2 q = (p * .5 + .5 * vec2(1., 1.)) ;
  vec2 g = vec2(vUv.x * ASP, vUv.y) * n;
  vec2 id = floor(g), f = fract(g);
  float h1 = hash12(id + SD), h2 = hash12(id + SD + 41.), h3 = hash12(id + SD + 83.), h4 = hash12(id + SD + 17.);
  int k = int(mod(floor(h2 * 4. + TT * .35 * step(.5, h4)), 4.));
  vec2 lq = rot90(f, k);
  int shape = int(floor(h1 * 6.));
  float pp = px * n * .5;
  float d = 1.;
  if (shape == 0) d = length(lq - .5) - .42;
  else if (shape == 1) d = length(lq) - .98;
  else if (shape == 2) d = lq.x + lq.y - 1.;
  else if (shape == 3) d = length(lq - vec2(.5, 1.)) - .5;
  else if (shape == 4) d = abs(length(lq - .5) - .3) - .12;
  else d = max(abs(lq.x - .5), abs(lq.y - .5)) - .3;
  float m = fil(d, pp);
  vec3 yel = vec3(.97, .78, .1), ink = vec3(.06, .055, .07), paper = vec3(.95, .92, .85);
  float sel = h3 * 5.;
  vec3 sc = sel < 1. ? cB : sel < 2. ? cC : sel < 3. ? yel : sel < 4. ? ink : paper;
  vec3 bg = h4 > .78 ? yel * .9 : (h4 > .6 ? paper * .96 : cA);
  vec3 c = mix(bg, sc, m);
  if (shape == 1 && h4 > .5) { float d2 = length(lq) - .5; c = mix(c, bg, fil(d2, pp)); }
  return c;
}

/* 14 sigil */
vec3 t_sigil(vec2 p){
  float rs = SD;
  p /= max(SCL, .2);
  float n = 5. + floor(h11(rs) * 3.);
  float rotA = TT * .12 + h11(rs + 2.) * TAU;
  float r = length(p), a = atan(p.y, p.x);
  float w = .003 + LN * .011;
  float dB = 9., dC = 9.;
  dB = min(dB, abs(r - .90)); dB = min(dB, abs(r - .84) + .0); dB = min(dB, abs(r - .52)); dC = min(dC, abs(r - .18));
  float t1 = length(vec2(max(abs(r - .87) - .03, 0.), (fract((a - rotA * .5) / TAU * 72.) - .5) * TAU / 72. * r));
  dB = min(dB, t1 + w * .6);
  float t2 = length(vec2(max(abs(r - .56) - .06, 0.), (fract((a + rotA) / TAU * 12.) - .5) * TAU / 12. * r));
  dC = min(dC, t2 + w * .4);
  for (int i = 0; i < 8; i++) {
    float fi = float(i);
    if (fi >= n) break;
    float a1 = rotA + fi * TAU / n;
    float a2 = rotA + mod(fi + 2., n) * TAU / n;
    vec2 v1 = .84 * vec2(cos(a1), sin(a1)), v2 = .84 * vec2(cos(a2), sin(a2));
    dB = min(dB, sdSeg(p, v1, v2));
    dC = min(dC, abs(length(p - v1) - .045) + .0);
    dB = min(dB, length(p - v1) * .5);
  }
  float ni = 3. + floor(h11(rs + 5.) * 2.);
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    if (fi >= ni) break;
    float a1 = -rotA * 1.5 + fi * TAU / ni, a2 = -rotA * 1.5 + (fi + 1.) * TAU / ni;
    dC = min(dC, sdSeg(p, .52 * vec2(cos(a1), sin(a1)), .52 * vec2(cos(a2), sin(a2))));
  }
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float ang = h11(rs + fi * 3. + 7.) * PI;
    vec2 dir = vec2(cos(ang), sin(ang));
    float off = (h11(rs + fi * 5. + 11.) - .5) * .6;
    float dl = abs(dot(p, vec2(-dir.y, dir.x)) - off) + .004;
    if (r < .5) dB = min(dB, dl + w * .5);
  }
  dB = min(dB, length(p) - .015 + .0);
  float lb = 1. - smoothstep(w - px, w + px, dB);
  float lc = 1. - smoothstep(w - px, w + px, dC);
  vec3 c = cA;
  c += cB * (lb + exp(-dB * 28.) * .5 * GL);
  c += cC * (lc + exp(-dC * 28.) * .5 * GL);
  c += cB * .04 * fil(r - .9, px);
  return c;
}

/* 15 rays */
vec3 t_rays(vec2 p){
  float r = length(p) + 1e-3;
  float a = atan(p.y, p.x);
  a += WP * .5 * sin(r * 6. - TT * 2.);
  float N = 2. * floor(4. + DT * 24.);
  float s = cos((a - TT * .15) * N * .5 * 2. * .5 * 2.);
  float thr = (LN - .5) * 1.4;
  float k = N * px / r * 1.2 + .01;
  float v = smoothstep(thr - k, thr + k, s);
  vec3 c = mix(cA, cB, v);
  c = mix(c, c * .6, smoothstep(.2, 1.6, r) * .5);
  c += cC * exp(-r * 3.2 / SCL) * GL * .6;
  c = mix(c, cC + .3, fil(r - .06 * SCL, px));
  return c;
}

/* 16 plasma */
vec3 t_plasma(vec2 p){
  vec2 q = p * (1.5 * SCL);
  q += WP * 1.2 * vec2(sin(q.y * 1.3 + TT * .8), cos(q.x * 1.1 - TT * .6));
  float v = sin(q.x * 1.7 + TT) + sin(q.y * 1.3 - TT * 1.2) + sin((q.x + q.y) * 1.1 + TT * .7) + sin(length(q + vec2(sin(TT * .5), cos(TT * .4)) * 1.5) * 2.2 - TT);
  v += DT * 2. * sin(q.x * 3.1 + q.y * 2.7 + v + TT * .5);
  float t = v * (.12 + DT * .1) + .5;
  float w0 = .5 + .5 * cos(TAU * t), w1 = .5 + .5 * cos(TAU * (t - .3333)), w2 = .5 + .5 * cos(TAU * (t - .6667));
  float ws = w0 + w1 + w2;
  vec3 c = (cA * w0 + cB * w1 + cC * w2) / ws;
  float bands = 1. - smoothstep(0., .1 + LN * .1, abs(fract(t * 6.) - .5) - .35 + .15);
  c = mix(c, c * 1.3, bands * .25);
  c += (cB + cC) * .5 * pow(max(w0 - .6, 0.), 2.) * GL;
  return c;
}

/* 17 graph paper / swiss grid */
vec3 t_grid(vec2 p){
  vec2 q = p * (2. * SCL);
  q += vec2(TT * .05, TT * .03);
  q *= 1. + WP * .5 * dot(p, p);
  float pq = px * 2. * SCL * (1. + WP * .5 * dot(p, p));
  float M = 5.;
  float wd = (.5 + LN * 1.4) * pq;
  vec2 dM = abs(fract(q - .5) - .5);
  vec2 dm = abs(fract(q * M - .5) - .5) / M;
  float maj = max(aaL(dM.x, wd, pq), aaL(dM.y, wd, pq));
  float mnr = max(aaL(dm.x, wd * .6, pq), aaL(dm.y, wd * .6, pq));
  vec3 c = cA;
  c += (cB - cA * 0.) * mnr * .22 * mix(.6, 1.6, DT);
  c = mix(c, cB * .85 + cA * .15, maj * .7);
  vec2 cp = fract(q + .5) - .5;
  float cr = max(aaL(cp.x, wd * 1.4, pq) * step(abs(cp.y), .1), aaL(cp.y, wd * 1.4, pq) * step(abs(cp.x), .1));
  c = mix(c, cB, cr);
  float ax = max(aaL(q.x + TT * .0 - (TT * .05), wd * 1.5, pq), aaL(q.y - (TT * .03), wd * 1.5, pq));
  c = mix(c, cC, ax * .9);
  vec2 id = floor(q);
  float hl = step(.965, hash12(id + floor(TT * 1.5) * 3.1 + SD));
  vec2 f = fract(q);
  float bx2 = max(abs(f.x - .5), abs(f.y - .5)) - .5;
  c = mix(c, cC, hl * (.18 + aaL(bx2 + 2. * pq, wd * 1.2, pq) * .8));
  c += cC * GL * .06 * ax;
  return c;
}

void main(){
  RES = resOf(); ASP = RES.x / RES.y; px = 2. / RES.y;
  SD = uSeed; TT = uTime * uSpeed; SCL = max(uScale, .05); DT = clamp(uDetail, 0., 1.); WP = clamp(uWarp, 0., 1.); LN = clamp(uLine, 0., 1.); GL = max(uGlow, 0.);
  cA = uColA; cB = uColB; cC = uColC;
  vec2 p = (vUv - .5) * vec2(ASP, 1.) * 2.;
  int ty = int(uType + .5);
  vec3 c;
  if (ty == 0) c = t_hex(p);
  else if (ty == 1) c = t_synth(p);
  else if (ty == 2) c = t_topo(p);
  else if (ty == 3) c = t_spiral(p);
  else if (ty == 4) c = t_moire(p);
  else if (ty == 5) c = t_opart(p);
  else if (ty == 6) c = t_stars(p);
  else if (ty == 7) c = t_light(p);
  else if (ty == 8) c = t_flare(p);
  else if (ty == 9) c = t_wire(p);
  else if (ty == 10) c = t_code(p);
  else if (ty == 11) c = t_static(p);
  else if (ty == 12) c = t_chrome(p);
  else if (ty == 13) c = t_bauhaus(p);
  else if (ty == 14) c = t_sigil(p);
  else if (ty == 15) c = t_rays(p);
  else if (ty == 16) c = t_plasma(p);
  else c = t_grid(p);
  o = vec4(clamp(c, 0., 1.), 1.);
}`;

  /* ================= EFFECT SHADERS ================= */
  const FXK = FX + 'uniform float uK;\n';

  SH.fx4_displace = FXK + `uniform float uAmt, uBlock, uRate, uRgb, uSeed;
void main(){
  vec2 fc = gl_FragCoord.xy; float bs = max(uBlock * uK, 2.);
  float st = floor(uTime * uRate);
  float row = floor(fc.y / (bs * .4));
  float wm = 1. + floor(hash12(vec2(row, uSeed)) * 4.);
  vec2 id = vec2(floor(fc.x / (bs * wm)), row);
  float r = hash12(id + vec2(st * 7.3, uSeed * 1.7));
  float a = clamp(uAmt / 100., 0., 1.);
  float on = step(r, .12 + a * .55);
  float h1 = hash12(id + 17. + st), h2 = hash12(id + 29. + st * 3.), h3 = hash12(id + 41. + st);
  vec2 d = vec2((h1 - .5) * 2. * a * .3, (h2 - .5) * 2. * a * .06 * step(.8, h3)) * on;
  vec2 uv = vUv + d;
  vec3 c;
  if (uRgb > .5) {
    vec2 e = vec2(.02 * a * (.4 + h3), 0.) * on;
    c = vec3(texture(uTex, uv + e).r, texture(uTex, uv).g, texture(uTex, uv - e).b);
  } else c = texture(uTex, uv).rgb;
  o = vec4(c, 1.);
}`;

  SH.fx4_scanner = FXK + `uniform float uAmt, uRows, uVert, uSeed;
void main(){
  float c = uVert > .5 ? vUv.x : vUv.y, s = uVert > .5 ? vUv.y : vUv.x;
  float ts = floor(uTime * 6.);
  float rr = c * uRows;
  float b1 = floor(rr), b2 = floor(rr / 3.);
  float big = step(.6, hash12(vec2(b2, uSeed + ts * .1)));
  float band = big > .5 ? b2 + 1000. : b1;
  float hh = hash12(vec2(band, uSeed + ts * .13));
  float a = clamp(pow(hash12(vec2(band, uSeed + 5.)), 2.) * uAmt * 1.3, 0., 1.) * step(hash12(vec2(band, uSeed + 9. + ts * .07)), .35 + uAmt * .55);
  float cut = hash12(vec2(band, uSeed + 3.));
  float s2 = s > cut ? cut + (s - cut) * (1. - a) : s;
  s2 += (hash12(vec2(band, uSeed + 7.)) - .5) * .06 * uAmt * a;
  vec2 uv = uVert > .5 ? vec2(c, s2) : vec2(s2, c);
  vec2 uv2 = uVert > .5 ? vec2(c, mix(s2, s, .5)) : vec2(mix(s2, s, .5), c);
  vec3 col = mix(texture(uTex, uv).rgb, texture(uTex, uv2).rgb, .35);
  col *= 1. + a * (hh - .3) * .35;
  col += a * (hash12(gl_FragCoord.xy / max(uK, 1.) + ts) - .5) * .08;
  o = vec4(col, 1.);
}`;

  SH.fx4_static = FXK + `uniform float uAmt, uRoll, uLines;
void main(){
  vec2 fc = gl_FragCoord.xy; float ps = max(uK, 1.);
  float barY = fract(-uTime * .12);
  float bar = smoothstep(.1, 0., abs(vUv.y - barY)) * uRoll;
  float row = floor(fc.y / ps);
  float fr = floor(uTime * 40.);
  float rowJ = hash12(vec2(row, floor(uTime * 30.)));
  float jit = (rowJ - .5) * (bar * .06 + uLines * .01);
  float lineHit = step(1. - uLines * .05, hash12(vec2(row, floor(uTime * 20.) + 77.)));
  vec2 uv = vUv + vec2(jit + lineHit * (rowJ - .5) * .08 * uLines, 0.);
  vec3 c = texture(uTex, uv).rgb;
  float n = hash12(floor(fc / ps) + fr * 13.7);
  c = mix(c, vec3(n), uAmt * .55) + (n - .5) * uAmt * .35;
  c += bar * (.2 + .1 * n);
  c = mix(c, vec3(1.), lineHit * .45 * uLines);
  float sl = .5 + .5 * sin(fc.y / ps * 3.14159 + uTime * 6.);
  c *= 1. - uLines * .15 * sl;
  o = vec4(clamp(c, 0., 1.), 1.);
}`;

  SH.fx4_photocopy = FXK + `uniform float uAmt, uThr, uToner, uStreak, uGens;
void main(){
  vec2 px = uK / uRes; vec2 fc = gl_FragCoord.xy;
  vec3 oc = texture(uTex, vUv).rgb;
  float rad = .6 + uGens * .45;
  float v = 0., ws = 0.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    float w = (i == 0 && j == 0) ? 2. : 1.;
    v += lum(texture(uTex, vUv + vec2(float(i), float(j)) * px * rad).rgb) * w; ws += w;
  }
  v /= ws;
  // local mean (two rings) -> adaptive threshold so midtones keep structure
  float lm = 0.;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * .7853982;
    vec2 d = vec2(cos(a), sin(a));
    lm += lum(texture(uTex, vUv + d * px * 9.).rgb) + lum(texture(uTex, vUv + d * px * 22.).rgb);
  }
  lm = lm / 16. * .8 + v * .2;
  float ed = abs(lum(texture(uTex, vUv + vec2(px.x, 0.)).rgb) - lum(texture(uTex, vUv - vec2(px.x, 0.)).rgb))
           + abs(lum(texture(uTex, vUv + vec2(0., px.y)).rgb) - lum(texture(uTex, vUv - vec2(0., px.y)).rgb));
  float x0 = (v - lm) * 1.6 + (v - uThr) * .55 + .56;
  float vv = clamp(x0, 0., 1.);
  for (int g = 0; g < 6; g++) {
    if (float(g) >= uGens) break;
    float fg = float(g);
    float gn = hash12(floor(fc / max(uK, 1.)) + fg * 17.3);
    vv = clamp((vv - .5) * (1.5 + fg * .55) + .5, 0., 1.);
    vv = clamp(vv + (gn - .5) * uToner * (.3 + fg * .1), 0., 1.);
  }
  v = vv;
  v = smoothstep(.38, .62, v);
  float blot = vnoise(fc / (7. * max(uK, 1.)) + 3.);
  v = mix(v, 1., smoothstep(.62, .8, blot) * uToner * .5 * step(.5, v));
  float ink = 1. - v;
  ink += clamp(ed * 3., 0., 1.) * .35 * uToner;
  vec2 e = min(vUv, 1. - vUv);
  float eb = smoothstep(0., .035 + .02 * uGens, min(e.x, e.y));
  ink = max(ink, (1. - eb) * (.6 + uToner * .4));
  float col = floor(fc.x / max(uK, 1.));
  float sr = hash12(vec2(col, 5.1));
  float st = step(1. - uStreak * .08, sr) * (.3 + .7 * vnoise(vec2(col, fc.y / (max(uK, 1.) * 60.))));
  ink += st * .8;
  ink = clamp(ink, 0., 1.);
  vec3 paper = vec3(.9, .9, .87) - hash12(fc) * .02, inkc = vec3(.07);
  vec3 cp = mix(paper, inkc, ink);
  o = vec4(mix(oc, cp, clamp(uAmt, 0., 1.)), 1.);
}`;

  SH.fx4_risograin = FXK + `uniform float uAmt, uSize, uShift;
void main(){
  vec2 sh = uShift * uK / uRes;
  vec3 oc = texture(uTex, vUv).rgb;
  float cy = 1. - texture(uTex, vUv + sh * vec2(-.6, .4)).r;
  float mg = 1. - texture(uTex, vUv + sh * vec2(.5, .6)).g;
  float ye = 1. - texture(uTex, vUv + sh * vec2(.1, -.8)).b;
  vec2 gp = floor(gl_FragCoord.xy / (max(uSize, .3) * max(uK, 1.)));
  vec2 bl = gl_FragCoord.xy / (max(uSize, .3) * max(uK, 1.) * 3.);
  float n1 = mix(hash12(gp + 11.), vnoise(bl + 4.), .3);
  float n2 = mix(hash12(gp + 37.), vnoise(bl + 14.), .3);
  float n3 = mix(hash12(gp + 71.), vnoise(bl + 24.), .3);
  float i1 = smoothstep(n1 - .1, n1 + .1, cy) * (.85 + .15 * hash12(gp + 3.));
  float i2 = smoothstep(n2 - .1, n2 + .1, mg) * (.85 + .15 * hash12(gp + 5.));
  float i3 = smoothstep(n3 - .1, n3 + .1, ye) * (.85 + .15 * hash12(gp + 9.));
  vec3 c = vec3(.96, .94, .88);
  c *= mix(vec3(1.), vec3(0., .47, .75), i1);
  c *= mix(vec3(1.), vec3(1., .28, .69), i2);
  c *= mix(vec3(1.), vec3(1., .91, 0.), i3);
  o = vec4(mix(oc, c, clamp(uAmt, 0., 1.)), 1.);
}`;

  SH.fx4_chrome = FXK + `uniform float uAmt, uBands, uSharp; uniform vec3 uTint;
float hgt(vec2 uv, vec2 ps){
  float s = 0.;
  s += lum(texture(uTex, uv).rgb) * 2.;
  s += lum(texture(uTex, uv + vec2(ps.x, 0.)).rgb) + lum(texture(uTex, uv - vec2(ps.x, 0.)).rgb);
  s += lum(texture(uTex, uv + vec2(0., ps.y)).rgb) + lum(texture(uTex, uv - vec2(0., ps.y)).rgb);
  return s / 6.;
}
void main(){
  vec3 oc = texture(uTex, vUv).rgb;
  vec2 ps = 2. * uK / uRes;
  float hL = hgt(vUv - vec2(ps.x, 0.), ps), hR = hgt(vUv + vec2(ps.x, 0.), ps), hD = hgt(vUv - vec2(0., ps.y), ps), hU = hgt(vUv + vec2(0., ps.y), ps);
  float h0 = hgt(vUv, ps);
  vec3 n = normalize(vec3((hL - hR) * 5., (hD - hU) * 5., 1.));
  vec3 r = vec3(2. * n.z * n.xy, 2. * n.z * n.z - 1.);
  float ev = (r.y * .5 + .5) * uBands * TAU * .5 + r.x * 1.5 + h0 * 3.;
  float v = .5 + .5 * sin(ev + .5 * sin(ev * 2.3 + h0 * 6.));
  float s = .03 + (1. - uSharp) * .5;
  float band = smoothstep(.5 - s * .5, .5 + s * .5, v);
  float gm = length(n.xy);
  vec3 tint = uTint;
  // dark core, tinted midtones, white highlights
  vec3 ti = tint * tint * 1.05;
  vec3 c = mix(vec3(.01, .01, .02), ti, smoothstep(.1, .7, v));
  c = mix(c, mix(ti, vec3(1.), .85), band * smoothstep(.7, .95, v));
  c *= mix(vec3(1.), tint * 1.5, (1. - abs(v - .5) * 2.) * .5);
  c = c * c * (3. - 2. * clamp(c, 0., 1.));
  c *= 1. - smoothstep(.12, .6, gm) * .85;      // dark rims along slopes
  c += pow(max(dot(normalize(r), normalize(vec3(.4, .6, .7))), 0.), 50.) * 1.3;
  o = vec4(mix(oc, clamp(c, 0., 1.), clamp(uAmt, 0., 1.)), 1.);
}`;

  SH.fx4_holo = FXK + `uniform float uAmt, uScale, uSpeed;
vec3 rainbow(float t){ return .5 + .5 * cos(TAU * (t + vec3(0., .33, .67))); }
void main(){
  vec2 px = 1.5 * uK / uRes;
  vec3 c = texture(uTex, vUv).rgb;
  float l = lum(c);
  float lx = lum(texture(uTex, vUv + vec2(px.x, 0.)).rgb) - lum(texture(uTex, vUv - vec2(px.x, 0.)).rgb);
  float ly = lum(texture(uTex, vUv + vec2(0., px.y)).rgb) - lum(texture(uTex, vUv - vec2(0., px.y)).rgb);
  float ang = atan(ly, lx + 1e-5);
  float mag = length(vec2(lx, ly));
  float t = uTime * uSpeed * .2;
  vec3 rb = rainbow(l * uScale + ang / TAU * .5 + (vUv.x + vUv.y) * .5 * uScale * .5 + t);
  float sheen = pow(.5 + .5 * sin(dot(vUv, vec2(1., .7)) * uScale * 6. + t * 8.), 3.);
  float k = clamp(uAmt, 0., 1.) * (.35 + min(mag * 8., .45) + sheen * .45);
  vec3 foil = c * .6 + rb * (.3 + .7 * l);
  o = vec4(clamp(mix(c, foil, clamp(k, 0., 1.)) + rb * sheen * uAmt * .12, 0., 1.), 1.);
}`;

  SH.fx4_starglint = FXK + `uniform float uThr, uLen, uAmt, uRays;
void main(){
  vec3 c = texture(uTex, vUv).rgb;
  vec3 acc = vec3(0.);
  float off = uRays > 5.5 && uRays < 6.5 ? PI * .5 : 0.;
  float jit = hash12(gl_FragCoord.xy) * .9;
  for (int r = 0; r < 8; r++) {
    if (float(r) >= uRays) break;
    float ang = float(r) * TAU / uRays + off;
    vec2 dir = vec2(cos(ang), sin(ang)) * (uLen * uK / 16.) / uRes;
    for (int k = 1; k <= 16; k++) {
      float fk = float(k) - jit;
      vec3 s = texture(uTex, vUv - dir * fk).rgb;
      float w = pow(1. - fk / 17., 2.2);
      acc += s * smoothstep(uThr - .05, uThr + .1, lum(s)) * w;
    }
  }
  acc *= uAmt * .3 * (4. / uRays);
  o = vec4(1. - (1. - clamp(c, 0., 1.)) * (1. - clamp(acc, 0., 1.)), 1.);
}`;

  SH.fx4_warp = FXK + `uniform float uAmt, uScale, uSpeed;
float fb(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 3; i++) { s += a * vnoise(p); p = rot(.5) * p * 2.03 + 11.7; a *= .5; } return s / .875; }
void main(){
  float asp = uRes.x / uRes.y; float t = uTime * uSpeed;
  vec2 p = vUv * vec2(asp, 1.) * uScale * 2.;
  vec2 d = vec2(fb(p + vec2(0., t)), fb(p + 7.3 - vec2(t, 0.))) - .5;
  vec2 uv = vUv + d * uAmt * .25 / vec2(asp, 1.);
  o = vec4(texture(uTex, uv).rgb, 1.);
}`;

  SH.fx4_polar = FXK + `uniform float uMode, uAmt;
void main(){
  float asp = uRes.x / uRes.y;
  vec2 p = (vUv - .5) * vec2(asp, 1.);
  int m = int(uMode + .5);
  float k = clamp(uAmt, -1., 1.);
  vec2 uv = vUv;
  if (m == 0) {
    float rn = length(p) / (.5 * length(vec2(asp, 1.)));
    vec2 q = vec2(atan(p.y, p.x) / TAU + .5, rn);
    uv = mix(vUv, q, abs(k));
  } else if (m == 1) {
    float an = vUv.x * TAU, rr = vUv.y;
    vec2 q = .5 + vec2(cos(an), sin(an)) * rr * .5;
    uv = mix(vUv, q, abs(k));
  } else {
    float r = length(p);
    float fall = max(0., 1. - r / (.5 * length(vec2(asp, 1.))));
    float a = k * 4. * PI * fall * fall;
    vec2 q = rot(a) * p;
    uv = q / vec2(asp, 1.) + .5;
  }
  o = vec4(texture(uTex, uv).rgb, 1.);
}`;

  SH.fx4_tile = FXK + `uniform float uN, uMirror, uGap; uniform vec3 uGapCol;
void main(){
  vec2 t = vUv * max(uN, 1.);
  vec2 id = floor(t), f = fract(t);
  if (uMirror > .5) f = mix(f, 1. - f, mod(id, 2.));
  float g = clamp(uGap, 0., .45) * .5;
  vec2 q = (f - g) / (1. - 2. * g);
  if (any(lessThan(q, vec2(0.))) || any(greaterThan(q, vec2(1.)))) { o = vec4(uGapCol, 1.); return; }
  o = vec4(texture(uTex, q).rgb, 1.);
}`;

  SH.fx4_posterize = FXK + `uniform float uLevels, uDuo, uThr; uniform vec3 uLo, uHi;
void main(){
  vec3 c = texture(uTex, vUv).rgb;
  if (uDuo > .5) {
    float w = fwidth(lum(c)) + .01;
    o = vec4(mix(uLo, uHi, smoothstep(uThr - w, uThr + w, lum(c))), 1.);
  } else {
    float L = max(uLevels, 2.);
    o = vec4(floor(c * (L - 1.) + .5) / (L - 1.), 1.);
  }
}`;

  /* ================= JS hooks ================= */
  root.DotFxExt = root.DotFxExt || {};
  const X = root.DotFxExt;

  X.displace = (eng, e, f, next, c, run) => { const p = e.p; return run('fx4_displace', { uAmt: p.amt, uBlock: p.block, uRate: p.rate, uRgb: p.rgb ? 1 : 0, uSeed: p.seed }); };
  X.scanner = (eng, e, f, next, c, run) => { const p = e.p; return run('fx4_scanner', { uAmt: p.amt, uRows: p.rows, uVert: p.dir === 'v' ? 1 : 0, uSeed: p.seed }); };
  X.static = (eng, e, f, next, c, run) => { const p = e.p; return run('fx4_static', { uAmt: p.amt, uRoll: p.roll, uLines: p.lines }); };
  X.photocopy = (eng, e, f, next, c, run) => { const p = e.p; return run('fx4_photocopy', { uAmt: p.amt, uThr: p.thr, uToner: p.toner, uStreak: p.streak, uGens: Math.round(p.gens) }); };
  X.risograin = (eng, e, f, next, c, run) => { const p = e.p; return run('fx4_risograin', { uAmt: p.amt, uSize: p.size, uShift: p.shift }); };
  X.chrome = (eng, e, f, next, c, run) => { const p = e.p; return run('fx4_chrome', { uAmt: p.amt, uBands: p.bands, uTint: hex(p.tint), uSharp: p.sharp }); };
  X.holo = (eng, e, f, next, c, run) => { const p = e.p; return run('fx4_holo', { uAmt: p.amt, uScale: p.scale, uSpeed: p.speed }); };
  X.starglint = (eng, e, f, next, c, run) => { const p = e.p; return run('fx4_starglint', { uThr: p.thr, uLen: p.len, uAmt: p.amt, uRays: +p.rays || 4 }); };
  X.warp = (eng, e, f, next, c, run) => { const p = e.p; return run('fx4_warp', { uAmt: p.amt, uScale: p.scale, uSpeed: p.speed }); };
  X.polar = (eng, e, f, next, c, run) => { const p = e.p; return run('fx4_polar', { uMode: { r2p: 0, p2r: 1, twirl: 2 }[p.mode] || 0, uAmt: p.amt }); };
  X.tile = (eng, e, f, next, c, run) => { const p = e.p; return run('fx4_tile', { uN: Math.round(p.n), uMirror: p.mirror ? 1 : 0, uGap: p.gap, uGapCol: hex(p.gapcol) }); };
  X.posterize = (eng, e, f, next, c, run) => { const p = e.p; return run('fx4_posterize', { uLevels: Math.round(p.levels), uDuo: p.duo ? 1 : 0, uThr: p.thr, uLo: hex(p.lo), uHi: hex(p.hi) }); };

  /* ---------- effect definitions (German labels) ---------- */
  const n = (k, label, min, max, step, def) => ({ k, label, min, max, step, def });
  const sel = (k, label, options, def) => ({ k, label, type: 'select', options, def });
  const chk = (k, label, def) => ({ k, label, type: 'check', def });
  const col = (k, label, def) => ({ k, label, type: 'color', def });

  D.FX.push(
    { id: 'displace', label: 'Error-Displacement', cat: 'Glitch', params: [n('amt', 'Stärke', 0, 100, 1, 40), n('block', 'Blockgröße', 8, 200, 1, 60), n('rate', 'Rate (Hz)', 0, 30, 0.5, 8), chk('rgb', 'RGB-Versatz', true), n('seed', 'Seed', 0, 100, 1, 7)] },
    { id: 'scanner', label: 'Scanner-Trash', cat: 'Glitch', params: [n('amt', 'Stärke', 0, 1, 0.01, 0.6), n('rows', 'Streifen', 2, 200, 1, 40), sel('dir', 'Richtung', [['h', 'Horizontal'], ['v', 'Vertikal']], 'h'), n('seed', 'Seed', 0, 100, 1, 3)] },
    { id: 'static', label: 'Rauschen & Störung', cat: 'Glitch', params: [n('amt', 'Stärke', 0, 1, 0.01, 0.5), n('roll', 'Rollbalken', 0, 1, 0.01, 0.5), n('lines', 'Störlinien', 0, 1, 0.01, 0.4)] },
    { id: 'photocopy', label: 'Fotokopie', cat: 'Druck', params: [n('amt', 'Stärke', 0, 1, 0.01, 1), n('thr', 'Schwelle', 0, 1, 0.01, 0.5), n('toner', 'Toner-Rauschen', 0, 1, 0.01, 0.5), n('streak', 'Streifen', 0, 1, 0.01, 0.4), n('gens', 'Generationen', 1, 6, 1, 2)] },
    { id: 'risograin', label: 'Siebdruck-Korn', cat: 'Druck', params: [n('amt', 'Stärke', 0, 1, 0.01, 0.85), n('size', 'Korngröße', 0.5, 8, 0.1, 1.5), n('shift', 'Versatz', 0, 30, 0.5, 5)] },
    { id: 'chrome', label: 'Flüssigchrom', cat: 'Oberfläche', params: [n('amt', 'Stärke', 0, 1, 0.01, 1), n('bands', 'Bänder', 1, 12, 0.1, 4), col('tint', 'Tönung', '#b8c7ff'), n('sharp', 'Schärfe', 0, 1, 0.01, 0.6)] },
    { id: 'holo', label: 'Holo-Folie', cat: 'Oberfläche', params: [n('amt', 'Stärke', 0, 1, 0.01, 0.6), n('scale', 'Skalierung', 0.2, 8, 0.1, 2), n('speed', 'Tempo', 0, 3, 0.01, 1)] },
    { id: 'starglint', label: 'Sternfilter', cat: 'Oberfläche', params: [n('thr', 'Schwelle', 0, 1, 0.01, 0.75), n('len', 'Länge', 4, 200, 1, 60), n('amt', 'Stärke', 0, 3, 0.01, 1.2), sel('rays', 'Strahlen', [['4', '4 Strahlen'], ['6', '6 Strahlen'], ['8', '8 Strahlen']], '4')] },
    { id: 'warp', label: 'Flüssig-Verzerrung', cat: 'Form', params: [n('amt', 'Stärke', 0, 1, 0.01, 0.5), n('scale', 'Skalierung', 0.2, 8, 0.1, 1.5), n('speed', 'Tempo', 0, 3, 0.01, 0.5)] },
    { id: 'polar', label: 'Polar-Koordinaten', cat: 'Form', params: [sel('mode', 'Modus', [['r2p', 'Rechteck zu Polar'], ['p2r', 'Polar zu Rechteck'], ['twirl', 'Strudel']], 'r2p'), n('amt', 'Stärke', -1, 1, 0.01, 0.8)] },
    { id: 'tile', label: 'Kacheln', cat: 'Form', params: [n('n', 'Anzahl', 1, 12, 1, 3), chk('mirror', 'Spiegeln', true), n('gap', 'Abstand', 0, 0.3, 0.005, 0), col('gapcol', 'Fugenfarbe', '#000000')] },
    { id: 'posterize', label: 'Tontrennung', cat: 'Druck', params: [n('levels', 'Stufen', 2, 16, 1, 4), chk('duo', 'Zweifarbig', false), n('thr', 'Schwelle', 0, 1, 0.01, 0.5), col('lo', 'Farbe dunkel', '#0b0a12'), col('hi', 'Farbe hell', '#ff3b1f')] }
  );

  /* ---------- pattern schema for the node inspector ---------- */
  root.DotPattern = {
    TYPES: [['hexgrid', 'Hexatron (Hex-Gitter)'], ['synthwave', 'Synthwave-Horizont'], ['topo', 'Topografie-Linien'], ['spiral', 'Hypno-Spirale'], ['moire', 'Moiré-Ringe'],
      ['opart', 'Op-Art-Schachbrett'], ['stars', 'Sternenhimmel'], ['lightning', 'Blitze'], ['flare', 'Linsenreflex'], ['wireframe', 'Drahtgitter-Gelände'],
      ['coderain', 'Code-Regen'], ['static', 'TV-Rauschen'], ['liquidchrome', 'Flüssigchrom'], ['bauhaus', 'Bauhaus-Raster'], ['sigil', 'Sigille / Okkult'],
      ['rays', 'Strahlenkranz'], ['plasma', 'Säure-Plasma'], ['grid', 'Millimeterpapier / Raster']],
    PARAMS: [
      sel('type', 'Muster', [['hexgrid', 'Hexatron (Hex-Gitter)'], ['synthwave', 'Synthwave-Horizont'], ['topo', 'Topografie-Linien'], ['spiral', 'Hypno-Spirale'], ['moire', 'Moiré-Ringe'],
        ['opart', 'Op-Art-Schachbrett'], ['stars', 'Sternenhimmel'], ['lightning', 'Blitze'], ['flare', 'Linsenreflex'], ['wireframe', 'Drahtgitter-Gelände'],
        ['coderain', 'Code-Regen'], ['static', 'TV-Rauschen'], ['liquidchrome', 'Flüssigchrom'], ['bauhaus', 'Bauhaus-Raster'], ['sigil', 'Sigille / Okkult'],
        ['rays', 'Strahlenkranz'], ['plasma', 'Säure-Plasma'], ['grid', 'Millimeterpapier / Raster']], 'hexgrid'),
      n('scale', 'Skalierung', 0.2, 8, 0.01, 1), n('detail', 'Detail', 0, 1, 0.01, 0.5), n('speed', 'Tempo', 0, 3, 0.01, 1), n('warp', 'Verzerrung', 0, 1, 0.01, 0.3),
      n('line', 'Linienstärke', 0, 1, 0.01, 0.5), n('glow', 'Leuchten', 0, 2, 0.01, 1), n('seed', 'Seed', 0, 100, 1, 7),
      col('colA', 'Hintergrund', '#0b0a12'), col('colB', 'Hauptfarbe', '#ff3b1f'), col('colC', 'Akzentfarbe', '#00aeef')
    ]
  };
})(typeof self !== 'undefined' ? self : this);
