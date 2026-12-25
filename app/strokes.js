/* i18n-done (Stufe 15 B4): Strichstile und Regler: Namen und Beschriftungen stehen als Daten (Schluessel) auf Deutsch, die Anzeige uebersetzt sie; englische Eintraege in lang/en-g4.js */
/* DotLab strokes.js - freehand stroke "regeneration" styles + cable styles. Canvas 2D, no deps.
   root.DotStrokes = { STYLES, PARAMS, defaults, drawPath, render, smooth } */
(function (root) {
'use strict';
var PI = Math.PI, TAU = PI * 2, abs = Math.abs, sin = Math.sin, cos = Math.cos, min = Math.min, max = Math.max,
    sqrt = Math.sqrt, atan2 = Math.atan2, floor = Math.floor, exp = Math.exp;

/* ---------- small helpers ---------- */
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function rng(seed) {
  var a = (seed | 0) + 0x6D2B79F5 | 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function h1(i, seed) { var x = sin(i * 127.1 + seed * 311.7) * 43758.5453; return x - floor(x); }
function noise1(x, seed) {
  var i = floor(x), f = x - i; f = f * f * (3 - 2 * f);
  return lerp(h1(i, seed), h1(i + 1, seed), f);
}
var CC = {};
function parse(c) {
  var r = CC[c]; if (r) return r;
  var s = String(c || '#000'), m;
  if (s.charAt(0) === '#') {
    if (s.length === 4) s = '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
    r = [parseInt(s.substr(1, 2), 16) || 0, parseInt(s.substr(3, 2), 16) || 0, parseInt(s.substr(5, 2), 16) || 0];
  } else if ((m = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(s))) r = [+m[1], +m[2], +m[3]];
  else r = [0, 0, 0];
  CC[c] = r; return r;
}
function rgba(c, a) { var q = parse(c); return 'rgba(' + q[0] + ',' + q[1] + ',' + q[2] + ',' + (a == null ? 1 : Math.round(clamp(a, 0, 1) * 1000) / 1000) + ')'; }
function mix(a, b, t) {
  var p = parse(a), q = parse(b);
  return 'rgb(' + Math.round(lerp(p[0], q[0], t)) + ',' + Math.round(lerp(p[1], q[1], t)) + ',' + Math.round(lerp(p[2], q[2], t)) + ')';
}
function shade(c, f) { return f < 0 ? mix(c, '#000000', -f) : mix(c, '#ffffff', f); }
function stopColor(stops, u) {
  var i;
  if (u <= stops[0][0]) return stops[0][1];
  for (i = 1; i < stops.length; i++) if (u <= stops[i][0]) {
    return mix(stops[i - 1][1], stops[i][1], (u - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0] || 1));
  }
  return stops[stops.length - 1][1];
}

/* ---------- smoothing / resampling of raw input ---------- */
function dedupe(pts) {
  var out = [], i, q, l;
  for (i = 0; i < pts.length; i++) {
    q = pts[i]; if (!q || !(q[0] === q[0] && q[1] === q[1])) continue;
    l = out[out.length - 1];
    if (l && abs(q[0] - l[0]) < 0.01 && abs(q[1] - l[1]) < 0.01) continue;
    out.push([q[0], q[1], q[2] == null ? 1 : q[2]]);
  }
  return out;
}
function smooth(pts, amount) {
  var a = amount == null ? 0.5 : amount, out = dedupe(pts || []), n, i, k, passes, nx, L, cum, step, N, s, j, f, res;
  if (out.length < 3) return out;
  passes = Math.round(a * 8);
  for (k = 0; k < passes; k++) {
    nx = [out[0]];
    for (i = 1; i < out.length - 1; i++) {
      nx.push([out[i - 1][0] * 0.25 + out[i][0] * 0.5 + out[i + 1][0] * 0.25,
               out[i - 1][1] * 0.25 + out[i][1] * 0.5 + out[i + 1][1] * 0.25,
               out[i - 1][2] * 0.25 + out[i][2] * 0.5 + out[i + 1][2] * 0.25]);
    }
    nx.push(out[out.length - 1]); out = nx;
  }
  n = out.length; cum = [0];
  for (i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]);
  L = cum[n - 1]; if (L < 1) return out;
  step = 3; N = max(2, Math.ceil(L / step) + 1); res = []; j = 0;
  for (i = 0; i < N; i++) {
    s = L * i / (N - 1);
    while (j < n - 2 && cum[j + 1] < s) j++;
    f = (s - cum[j]) / ((cum[j + 1] - cum[j]) || 1); f = clamp(f, 0, 1);
    res.push([lerp(out[j][0], out[j + 1][0], f), lerp(out[j][1], out[j + 1][1], f), lerp(out[j][2], out[j + 1][2], f)]);
  }
  return res;
}

/* ---------- path preparation ---------- */
function catmull(pts) { // few control points -> dense curve
  var out = [], n = pts.length, i, t, p0, p1, p2, p3, t2, t3;
  for (i = 0; i < n - 1; i++) {
    p0 = pts[max(0, i - 1)]; p1 = pts[i]; p2 = pts[i + 1]; p3 = pts[min(n - 1, i + 2)];
    for (t = 0; t < 1; t += 0.125) {
      t2 = t * t; t3 = t2 * t;
      out.push([0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
                0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
                lerp(p1[2], p2[2], t)]);
    }
  }
  out.push(pts[n - 1]); return out;
}
function prep(pts, o) {
  var d = dedupe(pts), i, k, n0, X = [], Y = [], Pr = [], cum = [0], L0, step, N, s, j, f, x, y, P, S, tl, m, t, g;
  if (d.length < 2) return null;
  if (d.length <= 6) d = catmull(d);
  n0 = d.length;
  for (i = 1; i < n0; i++) cum[i] = cum[i - 1] + Math.hypot(d[i][0] - d[i - 1][0], d[i][1] - d[i - 1][1]);
  L0 = cum[n0 - 1]; if (L0 < 0.5) return null;
  step = clamp(L0 / 110, 2, 7); N = max(2, Math.ceil(L0 / step) + 1); j = 0;
  for (i = 0; i < N; i++) {
    s = L0 * i / (N - 1);
    while (j < n0 - 2 && cum[j + 1] < s) j++;
    f = clamp((s - cum[j]) / ((cum[j + 1] - cum[j]) || 1), 0, 1);
    X.push(lerp(d[j][0], d[j + 1][0], f)); Y.push(lerp(d[j][1], d[j + 1][1], f)); Pr.push(lerp(d[j][2], d[j + 1][2], f));
  }
  for (k = 0; k < 2; k++) {
    x = X.slice(); y = Y.slice(); var pp = Pr.slice();
    for (i = 1; i < N - 1; i++) {
      X[i] = (x[i - 1] + 2 * x[i] + x[i + 1]) * 0.25; Y[i] = (y[i - 1] + 2 * y[i] + y[i + 1]) * 0.25;
      Pr[i] = (pp[i - 1] + 2 * pp[i] + pp[i + 1]) * 0.25;
    }
  }
  S = [0];
  for (i = 1; i < N; i++) S[i] = S[i - 1] + Math.hypot(X[i] - X[i - 1], Y[i] - Y[i - 1]);
  g = o.grow == null ? 1 : o.grow;
  if (g < 0.999) {
    if (g <= 0.002) return null;
    var Lg = S[N - 1] * g, e = 1; while (e < N - 1 && S[e] < Lg) e++;
    f = clamp((Lg - S[e - 1]) / ((S[e] - S[e - 1]) || 1), 0, 1);
    X[e] = lerp(X[e - 1], X[e], f); Y[e] = lerp(Y[e - 1], Y[e], f); Pr[e] = lerp(Pr[e - 1], Pr[e], f); S[e] = Lg;
    N = e + 1; X.length = Y.length = Pr.length = S.length = N;
    if (N < 2) return null;
  }
  P = { n: N, x: X, y: Y, p: Pr, s: S, L: S[N - 1], nx: new Array(N), ny: new Array(N), tx: new Array(N), ty: new Array(N),
        hw: new Array(N), m: new Array(N), pw: new Array(N) };
  var ltx = 1, lty = 0;
  for (i = 0; i < N; i++) {
    var a = max(0, i - 1), b = min(N - 1, i + 1), dx = X[b] - X[a], dy = Y[b] - Y[a], dl = Math.hypot(dx, dy);
    if (dl > 1e-6) { ltx = dx / dl; lty = dy / dl; }
    P.tx[i] = ltx; P.ty[i] = lty; P.nx[i] = -lty; P.ny[i] = ltx;
  }
  tl = min(P.L * 0.5, max(1, o.width) * (1.5 + o.taper * 9));
  var pr = o.pressure, base = o.width * 0.5;
  for (i = 0; i < N; i++) {
    m = 1;
    if (o.taper > 0.001) {
      t = min(1, S[i] / tl, (P.L - S[i]) / tl); if (t < 0) t = 0;
      m = Math.pow(sin(t * PI / 2), 0.75);
      m = lerp(1, m, min(1, o.taper * 1.4));
    }
    P.m[i] = m;
    P.pw[i] = (1 - pr) + pr * (0.2 + 0.8 * clamp(Pr[i], 0, 1));
    P.hw[i] = base * P.pw[i] * m;
  }
  return P;
}
var TMP = {};
function at(P, s, r) {
  var lo = 0, hi = P.n - 1, f, d, tx, ty, l;
  if (s <= 0) { hi = 1; } else if (s >= P.L) { lo = P.n - 2; } else {
    while (hi - lo > 1) { var m = (lo + hi) >> 1; if (P.s[m] <= s) lo = m; else hi = m; }
  }
  d = P.s[hi] - P.s[lo]; f = d > 0 ? clamp((s - P.s[lo]) / d, 0, 1) : 0;
  r.x = lerp(P.x[lo], P.x[hi], f); r.y = lerp(P.y[lo], P.y[hi], f);
  tx = lerp(P.tx[lo], P.tx[hi], f); ty = lerp(P.ty[lo], P.ty[hi], f); l = Math.hypot(tx, ty) || 1;
  r.tx = tx / l; r.ty = ty / l; r.nx = -r.ty; r.ny = r.tx;
  r.p = lerp(P.p[lo], P.p[hi], f); r.hw = lerp(P.hw[lo], P.hw[hi], f); r.m = lerp(P.m[lo], P.m[hi], f);
  r.pw = lerp(P.pw[lo], P.pw[hi], f); r.i = lo; r.s = s; r.ang = atan2(r.ty, r.tx);
  return r;
}

/* ---------- geometry helpers ---------- */
function edgeArr(P, a, mm, off, add) {
  var n = P.n, ex = new Array(n), ey = new Array(n), i, d;
  for (i = 0; i < n; i++) {
    d = (off || 0) + a * (P.hw[i] * mm + (add || 0) * P.m[i]);
    ex[i] = P.x[i] + P.nx[i] * d; ey[i] = P.y[i] + P.ny[i] * d;
  }
  return [ex, ey];
}
function pathEdges(c, A, B) {
  var ax = A[0], ay = A[1], bx = B[0], by = B[1], n = ax.length, i;
  c.moveTo(ax[0], ay[0]);
  for (i = 1; i < n - 1; i++) c.quadraticCurveTo(ax[i], ay[i], (ax[i] + ax[i + 1]) / 2, (ay[i] + ay[i + 1]) / 2);
  c.lineTo(ax[n - 1], ay[n - 1]); c.lineTo(bx[n - 1], by[n - 1]);
  for (i = n - 2; i > 0; i--) c.quadraticCurveTo(bx[i], by[i], (bx[i] + bx[i - 1]) / 2, (by[i] + by[i - 1]) / 2);
  c.lineTo(bx[0], by[0]); c.closePath();
}
function fillBand(c, P, a, b, mm, off, color, add) {
  c.beginPath(); pathEdges(c, edgeArr(P, a, mm, off, add), edgeArr(P, b, mm, off, add));
  c.fillStyle = color; c.fill();
}
function strokeEdge(c, P, a, mm, off, color, lw) {
  var E = edgeArr(P, a, mm, off, 0), i, n = P.n;
  c.beginPath(); c.moveTo(E[0][0], E[1][0]);
  for (i = 1; i < n - 1; i++) c.quadraticCurveTo(E[0][i], E[1][i], (E[0][i] + E[0][i + 1]) / 2, (E[1][i] + E[1][i + 1]) / 2);
  c.lineTo(E[0][n - 1], E[1][n - 1]);
  c.strokeStyle = color; c.lineWidth = lw; c.stroke();
}
function polyline(c, xs, ys) { // xs, ys arrays; no begin/stroke
  var i; c.moveTo(xs[0], ys[0]); for (i = 1; i < xs.length; i++) c.lineTo(xs[i], ys[i]);
}
/* tapered blade: heading rotates by `turn` towards the tip. mid -> [x,y,heading] at half */
function blade(c, bx, by, ang, len, turn, w0, steps, mid) {
  steps = steps || 6;
  var ds = len / steps, x = bx, y = by, h, i, t, w, nx, ny, L = [], R = [];
  for (i = 0; i <= steps; i++) {
    t = i / steps; h = ang + turn * t * t; w = w0 * (1 - t); nx = -sin(h); ny = cos(h);
    L.push(x + nx * w, y + ny * w); R.push(x - nx * w, y - ny * w);
    if (mid && i === (steps >> 1)) { mid[0] = x; mid[1] = y; mid[2] = h; }
    x += cos(h) * ds; y += sin(h) * ds;
  }
  c.moveTo(L[0], L[1]);
  for (i = 2; i < L.length; i += 2) c.lineTo(L[i], L[i + 1]);
  for (i = R.length - 2; i >= 0; i -= 2) c.lineTo(R[i], R[i + 1]);
  c.closePath();
}
function circle(c, x, y, r) { c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU); }
function env(t) { return Math.pow(sin(PI * clamp(t, 0, 1)), 0.6); }

/* ---------- styles ---------- */
var S = {};

S.ink = function (c, P, o, R) {
  var i, Q = P, j = o.jitter;
  if (j > 0.01) {
    Q = {}; for (var k in P) Q[k] = P[k]; Q.hw = P.hw.slice();
    for (i = 0; i < P.n; i++) Q.hw[i] *= 1 + j * 0.9 * (noise1(P.s[i] * 0.06, o.seed) - 0.5);
  }
  fillBand(c, Q, -1, 1, 1.18, 0, rgba(o.color, 0.16));
  fillBand(c, Q, -1, 1, 1, 0, o.color);
  if (P.hw[0] > 0.8 || P.hw[P.n - 1] > 0.8) {
    c.beginPath(); circle(c, P.x[0], P.y[0], P.hw[0]); circle(c, P.x[P.n - 1], P.y[P.n - 1], P.hw[P.n - 1]);
    c.fillStyle = o.color; c.fill();
  }
};

S.cybersigil = function (c, P, o, R) {
  var U = o._u, w = o.width, col = o.color, dens = 0.25 + o.density * 1.4, gap = 19 * U / dens, s, side = R() < 0.5 ? 1 : -1,
      A = {}, mid = [0, 0, 0], t, e, len, ang, turn, w0, L = P.L;
  fillBand(c, P, -1, 1, 1, 0, col);
  c.beginPath();
  s = gap * 0.35 + R() * gap * 0.4;
  while (s < L - 6 * U) {
    at(P, s, A); t = s / L; e = env(t);
    len = (14 + R() * 46) * U * (0.4 + e * 0.9) * (0.7 + o.jitter * 0.6);
    ang = A.ang + side * (0.45 + R() * 0.75); turn = -side * (0.6 + R() * 1.5);
    w0 = max(0.9 * U, w * 0.7 * (0.5 + A.pw * 0.5));
    blade(c, A.x, A.y, ang, len, turn, w0, 7, mid);
    if (R() < 0.4) blade(c, mid[0], mid[1], mid[2] - side * (0.6 + R() * 0.5), len * 0.42, side * (1.6 + R() * 1.4), w0 * 0.55, 5); // hooked offshoot
    if (R() < 0.18) blade(c, A.x, A.y, A.ang - side * (0.7 + R() * 0.5), len * 0.55, side * 0.8, w0 * 0.7, 5);
    if (R() < 0.12) circle(c, A.x, A.y, w * 0.9);
    side = R() < 0.78 ? -side : side;
    s += gap * (0.5 + R() * 0.95);
  }
  // forked needle tail + start thorn
  at(P, L, A);
  blade(c, A.x, A.y, A.ang + 0.2, 20 * U, 0.7, w * 0.35, 6);
  blade(c, A.x, A.y, A.ang - 0.2, 20 * U, -0.7, w * 0.35, 6);
  at(P, 0, A); blade(c, A.x, A.y, A.ang + PI + 0.35, 11 * U, 0.6, w * 0.3, 5);
  c.fillStyle = col; c.fill();
};

S.neotribal = function (c, P, o, R) {
  var U = o._u, w = o.width, col = o.color, Q = {}, k, i, L = P.L, A = {}, s, side = R() < 0.5 ? 1 : -1, gap, len, ang, turn, w0, dens = 0.2 + o.density;
  for (k in P) Q[k] = P[k]; Q.hw = P.hw.slice();
  for (i = 0; i < P.n; i++) Q.hw[i] *= 0.25 + 0.95 * Math.pow(sin(PI * clamp(P.s[i] / L, 0, 1)), 0.7);
  c.beginPath(); pathEdges(c, edgeArr(Q, -1, 1, 0, 0), edgeArr(Q, 1, 1, 0, 0));
  c.fillStyle = col; c.fill();
  gap = w * (1.6 + (1.3 - dens) * 2.6);
  c.beginPath();
  s = gap * 0.5;
  while (s < L - gap * 0.3) {
    at(Q, s, A);
    len = w * (1.8 + R() * 2.8) * (0.5 + env(s / L) * 0.8);
    ang = A.ang + side * (0.55 + R() * 0.7); turn = -side * (0.7 + R() * 1.3);
    w0 = max(A.hw * 1.0, w * 0.25);
    blade(c, A.x, A.y, ang, len, turn, w0, 10);
    if (R() < 0.35) blade(c, A.x, A.y, A.ang - side * (0.6 + R() * 0.6), len * 0.55, side * 0.9, w0 * 0.7, 8); // counter barb
    side = -side; s += gap * (0.7 + R() * 0.7);
  }
  at(Q, L, A); blade(c, A.x, A.y, A.ang, w * 2.2, side * 1.1, max(1, w * 0.12), 8);
  at(Q, 0, A); blade(c, A.x, A.y, A.ang + PI, w * 1.4, -side * 0.9, max(1, w * 0.1), 8);
  c.fillStyle = col; c.fill();
  if (o.slit) {
    c.beginPath(); var n = P.n, a0 = floor(n * 0.14), a1 = floor(n * 0.86);
    c.moveTo(P.x[a0], P.y[a0]); for (i = a0 + 1; i <= a1; i++) c.lineTo(P.x[i], P.y[i]);
    c.strokeStyle = o.color2; c.lineWidth = max(0.8, w * 0.1); c.lineCap = 'round'; c.stroke();
  }
};

S.biomech = function (c, P, o, R) {
  var U = o._u, w = o.width, col = o.color, c2 = o.color2, A = {}, s, k = 0, sp, hwm = 0, i, lw = max(1, w * 0.07);
  fillBand(c, P, -1, 1, 1, 0, shade(col, -0.82));
  fillBand(c, P, -0.86, 0.86, 1, 0, shade(col, -0.55));
  fillBand(c, P, -0.6, 0.15, 1, 0, shade(col, -0.2));
  fillBand(c, P, -0.45, -0.15, 1, 0, rgba('#ffffff', 0.35));
  c.lineJoin = 'round'; c.lineCap = 'round';
  strokeEdge(c, P, -1, 1, 0, col, lw); strokeEdge(c, P, 1, 1, 0, col, lw);
  strokeEdge(c, P, -0.74, 1, 0, rgba(col, 0.55), lw * 0.7); strokeEdge(c, P, 0.74, 1, 0, rgba(col, 0.55), lw * 0.7);
  for (i = 0; i < P.n; i++) hwm = max(hwm, P.hw[i]);
  sp = max(hwm * (0.55 + (1 - o.density) * 1.1), 4 * U);
  c.beginPath(); var c2p = [];
  s = sp * 0.5;
  while (s < P.L) {
    at(P, s, A);
    if (A.hw > 0.6) {
      var hw = A.hw * 0.95, bx = A.x + A.nx * hw, by = A.y + A.ny * hw, cx2 = A.x - A.nx * hw, cy2 = A.y - A.ny * hw,
          qx = A.x + A.tx * hw * 0.6, qy = A.y + A.ty * hw * 0.6;
      c.moveTo(bx, by); c.quadraticCurveTo(qx, qy, cx2, cy2);
      if (k % 3 === 0) c2p.push(qx, qy, hw);
    }
    s += sp; k++;
  }
  c.strokeStyle = rgba(col, 0.9); c.lineWidth = lw; c.stroke();
  c.beginPath();
  for (i = 0; i < c2p.length; i += 3) circle(c, c2p[i], c2p[i + 1], max(0.8, c2p[i + 2] * 0.16));
  c.fillStyle = c2; c.fill();
};

S.chrome = function (c, P, o) {
  var col = o.color, c2 = o.color2, hi = mix(col, '#ffffff', 0.85), dk = shade(col, -0.62), dk2 = shade(c2, -0.72), rf = mix(c2, '#ffffff', 0.3),
      stops = [[-1, '#06070b'], [-0.82, dk], [-0.55, hi], [-0.25, col], [-0.02, '#161b27'], [0.12, '#3a4660'], [0.45, rf], [0.82, dk2], [1, '#06070b']],
      NB = 14, i, a, u;
  for (i = 0; i < NB; i++) {
    a = -1 + 2 * i / NB; u = a + 1 / NB;
    fillBand(c, P, a - (i ? 0.02 : 0), 1, 1, 0, stopColor(stops, u));
  }
  fillBand(c, P, -0.66, -0.5, 0.96, 0, rgba('#ffffff', 0.92 * (0.4 + o.shine * 0.6)));
  fillBand(c, P, -0.6, -0.56, 0.96, 0, '#ffffff');
  fillBand(c, P, 0.5, 0.62, 0.96, 0, rgba('#ffffff', 0.35 * o.shine));
};

S.neon = function (c, P, o) {
  var tm = o.time || 0, sd = o.seed | 0, fl, w = o.width, g = 0.4 + o.glow * 1.2, col = o.color, core = mix(o.color2, '#ffffff', 0.8);
  fl = 1 - o.flicker * (0.1 - 0.1 * sin(tm * 23 + sd) * sin(tm * 7.1));
  if (noise1(tm * 3.1, sd) > 0.93) fl *= 1 - 0.45 * o.flicker;
  fillBand(c, P, -1, 1, 1, 0, rgba(col, 0.045 * fl), w * 2.6 * g);
  fillBand(c, P, -1, 1, 1, 0, rgba(col, 0.08 * fl), w * 1.6 * g);
  fillBand(c, P, -1, 1, 1, 0, rgba(col, 0.16 * fl), w * 0.9 * g);
  fillBand(c, P, -1, 1, 1, 0, rgba(col, 0.55 * fl), w * 0.35 * g);
  fillBand(c, P, -1, 1, 0.62, 0, rgba(mix(col, core, 0.6), fl));
  fillBand(c, P, -1, 1, 0.3, 0, rgba(core, fl));
};

S.vine = function (c, P, o, R) {
  var U = o._u, w = o.width, tm = o.time || 0, sd = o.seed | 0, i, Q = {}, k, A = {}, s, side = R() < 0.5 ? 1 : -1, L = P.L,
      amp = o.sway * 7 * U, d, gap, len, wid, ang, dens = 0.3 + o.density, col = o.color, lc = o.color2,
      lcs = [shade(lc, -0.2), lc, shade(lc, 0.18)], mid = [0, 0, 0], tend = [];
  for (k in P) Q[k] = P[k]; Q.x = P.x.slice(); Q.y = P.y.slice();
  if (amp > 0) for (i = 0; i < P.n; i++) {
    d = sin(P.s[i] * 0.022 + tm * 1.6 + sd) * amp * clamp(P.s[i] / (L * 0.5 + 1), 0, 1);
    Q.x[i] += P.nx[i] * d; Q.y[i] += P.ny[i] * d;
  }
  P = Q;
  fillBand(c, P, -1, 1, 1.25, 0, shade(col, -0.55));
  fillBand(c, P, -1, 1, 1, 0, col);
  fillBand(c, P, -0.6, -0.1, 0.9, 0, shade(col, 0.3));
  gap = 24 * U / dens; s = gap * 0.4; var ci = 0, flowers = [];
  while (s < L - 8 * U) {
    at(P, s, A);
    len = (9 + R() * 15) * U * (0.55 + env(s / L) * 0.7) * o.leaf;
    wid = len * (0.34 + R() * 0.1);
    ang = A.ang + side * (0.75 + R() * 0.45) + sin(tm * 2 + s * 0.05 + sd) * 0.12 * (s / L);
    var dx = cos(ang), dy = sin(ang), px = -dy, py = dx, bend = side * len * 0.18;
    var tx = A.x + dx * len + px * bend, ty = A.y + dy * len + py * bend, mx = A.x + dx * len * 0.5 + px * bend * 0.5, my = A.y + dy * len * 0.5 + py * bend * 0.5;
    c.beginPath(); c.moveTo(A.x, A.y);
    c.quadraticCurveTo(mx + px * wid * 1.35, my + py * wid * 1.35, tx, ty);
    c.quadraticCurveTo(mx - px * wid * 1.35, my - py * wid * 1.35, A.x, A.y);
    c.fillStyle = lcs[ci++ % 3]; c.fill();
    c.beginPath(); c.moveTo(A.x, A.y); c.quadraticCurveTo(mx, my, tx, ty);
    c.strokeStyle = rgba(shade(lc, -0.6), 0.55); c.lineWidth = max(0.6, w * 0.22); c.stroke();
    if (R() < 0.3 * o.tendril) tend.push(A.x, A.y, A.ang - side * (0.9 + R() * 0.5), -side, 16 + floor(R() * 12));
    if (R() < o.flowers * 0.16) flowers.push(tx, ty, (4 + R() * 3) * U, R() * TAU);
    side = -side; s += gap * (0.6 + R() * 0.8);
  }
  at(P, L, A);
  if (o.flowers > 0.25) flowers.push(A.x + A.tx * 3 * U, A.y + A.ty * 3 * U, 6 * U * (0.8 + o.flowers * 0.5), R() * TAU);
  if (o.tendril > 0.05) tend.push(A.x, A.y, A.ang + 0.3, side, 22);
  // tendrils (spirals)
  c.beginPath();
  for (i = 0; i < tend.length; i += 5) {
    var x = tend[i], y = tend[i + 1], h = tend[i + 2], sg = tend[i + 3], steps = tend[i + 4], j, rate = 0.07 * sg;
    c.moveTo(x, y);
    for (j = 0; j < steps; j++) { h += rate * (1 + j * 0.2) ; x += cos(h) * 2.1 * U; y += sin(h) * 2.1 * U; c.lineTo(x, y); }
  }
  c.strokeStyle = shade(col, 0.25); c.lineWidth = max(0.7, w * 0.3); c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke();
  // flowers
  for (i = 0; i < flowers.length; i += 4) {
    var fx = flowers[i], fy = flowers[i + 1], fr = flowers[i + 2], fa = flowers[i + 3], pt;
    c.beginPath();
    for (pt = 0; pt < 5; pt++) {
      var a2 = fa + pt * TAU / 5; c.moveTo(fx + cos(a2) * fr * 0.9 + fr * 0.62, fy + sin(a2) * fr * 0.9);
      c.ellipse(fx + cos(a2) * fr * 0.9, fy + sin(a2) * fr * 0.9, fr * 0.62, fr * 0.4, a2, 0, TAU);
    }
    c.fillStyle = o.flower; c.fill();
    c.beginPath(); circle(c, fx, fy, fr * 0.38); c.fillStyle = '#ffd86b'; c.fill();
  }
};

S.chain = function (c, P, o) {
  var U = o._u, w = o.width, ll = w * o.linkSize, sp = ll * 0.74, k, s, A = {}, L = P.L, col = o.color, dk = shade(col, -0.7), hi = mix(col, o.color2, 0.8),
      lw, ry, ang, ex, ey, g, th, pass, list = [];
  for (s = ll * 0.5, k = 0; s <= L - ll * 0.4 || k === 0; s += sp, k++) { list.push(s); if (s > L) break; }
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (pass = 1; pass >= 0; pass--) {
    for (k = pass; k < list.length; k += 2) {
      at(P, list[k], A);
      var sc = 0.75 + 0.25 * A.pw; th = ll * 0.17 * sc; var hl = ll * 0.5 * sc;
      if (pass === 1) { // edge-on link: bar
        ex = A.tx * hl; ey = A.ty * hl;
        c.beginPath(); c.moveTo(A.x - ex, A.y - ey); c.lineTo(A.x + ex, A.y + ey);
        c.strokeStyle = dk; c.lineWidth = th * 1.5 + 1.6 * U; c.stroke();
        g = c.createLinearGradient(A.x - A.nx * th, A.y - A.ny * th, A.x + A.nx * th, A.y + A.ny * th);
        g.addColorStop(0, shade(col, -0.45)); g.addColorStop(0.35, hi); g.addColorStop(1, shade(col, -0.35));
        c.strokeStyle = g; c.lineWidth = th * 1.5; c.stroke();
      } else { // face-on link: ring
        ry = ll * 0.28 * sc;
        c.beginPath(); c.ellipse(A.x, A.y, hl - th * 0.5, ry, A.ang, 0, TAU);
        c.strokeStyle = dk; c.lineWidth = th + 1.8 * U; c.stroke();
        g = c.createLinearGradient(A.x - A.nx * ry, A.y - A.ny * ry, A.x + A.nx * ry, A.y + A.ny * ry);
        g.addColorStop(0, shade(col, -0.5)); g.addColorStop(0.3, hi); g.addColorStop(0.55, col); g.addColorStop(1, shade(col, -0.55));
        c.strokeStyle = g; c.lineWidth = th; c.stroke();
        c.beginPath(); c.ellipse(A.x, A.y, hl - th * 0.5, ry, A.ang, PI * 1.05, PI * 1.55);
        c.strokeStyle = rgba('#ffffff', 0.75); c.lineWidth = max(0.7, th * 0.28); c.stroke();
      }
    }
  }
};

S.rope = function (c, P, o, R) {
  var U = o._u, A = {}, s, col = o.color, dk = shade(col, -0.62), lt = o.color2, hw0 = 0, i, k = 0, sp, lw, bx, by, cx, cy, adv, hatch = [];
  for (i = 0; i < P.n; i++) hw0 = max(hw0, P.hw[i]);
  sp = max(3 * U, hw0 * 2 * 0.4 * 3 / o.strands); lw = sp * 1.25;
  c.lineCap = 'butt'; c.lineJoin = 'round';
  for (s = sp * 0.3; s < P.L; s += sp, k++) {
    at(P, s, A);
    if (A.hw < 0.5) continue;
    adv = A.hw * 1.25;
    bx = A.x + A.nx * A.hw - A.tx * adv * 0.5; by = A.y + A.ny * A.hw - A.ty * adv * 0.5;
    cx = A.x - A.nx * A.hw + A.tx * adv * 0.5; cy = A.y - A.ny * A.hw + A.ty * adv * 0.5;
    c.beginPath(); c.moveTo(bx, by); c.lineTo(cx, cy);
    c.strokeStyle = dk; c.lineWidth = lw + 1.5 * U; c.stroke();
    c.strokeStyle = (k % o.strands === 0) ? shade(col, 0.1) : col; c.lineWidth = lw; c.stroke();
    // highlight along leading third
    c.beginPath(); c.moveTo(lerp(bx, cx, 0.12) + A.tx * lw * 0.28, lerp(by, cy, 0.12) + A.ty * lw * 0.28);
    c.lineTo(lerp(bx, cx, 0.88) + A.tx * lw * 0.28, lerp(by, cy, 0.88) + A.ty * lw * 0.28);
    c.strokeStyle = rgba(lt, 0.5); c.lineWidth = lw * 0.28; c.stroke();
    // fibre hatching
    c.beginPath();
    for (i = 1; i <= 4; i++) {
      var f = i / 5 + (R() - 0.5) * 0.08, hx = lerp(bx, cx, f), hy = lerp(by, cy, f);
      c.moveTo(hx - A.tx * lw * 0.3, hy - A.ty * lw * 0.3); c.lineTo(hx + A.tx * lw * 0.15 + A.nx * lw * 0.12, hy + A.ty * lw * 0.15 + A.ny * lw * 0.12);
    }
    c.strokeStyle = rgba(dk, 0.45); c.lineWidth = max(0.5, U * 0.7); c.stroke();
  }
};

S.barbed = function (c, P, o, R) {
  var U = o._u, w = o.width, col = o.color, A = {}, s, i, ph, amp, wl = 11 * U + w * 2, gap = (1.7 - o.density) * 30 * U + 14 * U, a, blen = w * 3 + 4 * U, base = R() * TAU;
  c.lineCap = 'round'; c.lineJoin = 'round';
  function strand(sg) {
    c.beginPath();
    for (i = 0; i < P.n; i++) {
      ph = P.s[i] * TAU / wl; amp = w * 0.7 * P.m[i];
      var d = sg * sin(ph) * amp;
      if (i) c.lineTo(P.x[i] + P.nx[i] * d, P.y[i] + P.ny[i] * d); else c.moveTo(P.x[i] + P.nx[i] * d, P.y[i] + P.ny[i] * d);
    }
  }
  strand(1); c.strokeStyle = shade(col, -0.7); c.lineWidth = w * 0.95 + 1.4 * U; c.stroke();
  strand(-1); c.stroke();
  strand(1); c.strokeStyle = col; c.lineWidth = w * 0.95; c.stroke();
  strand(-1); c.strokeStyle = shade(col, -0.2); c.stroke();
  strand(1); c.strokeStyle = rgba(o.color2, 0.55); c.lineWidth = w * 0.28; c.stroke();
  c.beginPath();
  for (s = gap * 0.5; s < P.L - 6 * U; s += gap * (0.85 + R() * 0.3)) {
    at(P, s, A); a = A.ang + base + (R() - 0.5) * 0.5;
    var bl = blen * (0.8 + R() * 0.4) * (0.5 + 0.5 * A.m);
    blade(c, A.x, A.y, a + 0.65, bl, 0.1, w * 0.75, 4); blade(c, A.x, A.y, a - 0.65, bl, -0.1, w * 0.75, 4);
    blade(c, A.x, A.y, a + 0.65 + PI, bl, 0.1, w * 0.75, 4); blade(c, A.x, A.y, a - 0.65 + PI, bl, -0.1, w * 0.75, 4);
  }
  c.fillStyle = shade(col, -0.1); c.fill(); c.strokeStyle = shade(col, -0.7); c.lineWidth = max(0.6, U * 0.7); c.stroke();
};

S.calligraphy = function (c, P, o) {
  var ang = o.nib * PI / 180, ux = cos(ang), uy = sin(ang), n = P.n, i, lx = [], ly = [], rx = [], ry = [], hn, th = 0.12, ar;
  c.beginPath();
  for (i = 0; i < n; i++) {
    hn = max(P.hw[i] * 1.0, 0.4);
    lx[i] = P.x[i] + ux * hn; ly[i] = P.y[i] + uy * hn; rx[i] = P.x[i] - ux * hn; ry[i] = P.y[i] - uy * hn;
  }
  for (i = 0; i < n - 1; i++) {
    ar = (lx[i] * ly[i + 1] - lx[i + 1] * ly[i]) + (lx[i + 1] * ry[i + 1] - rx[i + 1] * ly[i + 1]) + (rx[i + 1] * ry[i] - rx[i] * ry[i + 1]) + (rx[i] * ly[i] - lx[i] * ry[i]);
    if (ar >= 0) { c.moveTo(lx[i], ly[i]); c.lineTo(lx[i + 1], ly[i + 1]); c.lineTo(rx[i + 1], ry[i + 1]); c.lineTo(rx[i], ry[i]); }
    else { c.moveTo(lx[i], ly[i]); c.lineTo(rx[i], ry[i]); c.lineTo(rx[i + 1], ry[i + 1]); c.lineTo(lx[i + 1], ly[i + 1]); }
    c.closePath();
  }
  c.fillStyle = o.color; c.fill();
  c.lineJoin = 'round'; c.strokeStyle = o.color; c.lineWidth = 0.7; c.stroke();
};

S.sketch = function (c, P, o, R) {
  var U = o._u, w = o.width, passes = 3 + floor(o.density * 2.99), amp = (1.6 + o.jitter * 6) * U, k, i, j, sd, e0, e1, a, step = 2, sec = 8;
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (k = 0; k < passes; k++) {
    sd = (o.seed | 0) * 13 + k * 17.3; e0 = R() * 9 * U; e1 = R() * 9 * U;
    var xs = [], ys = [], ps = [];
    xs.push(P.x[0] - P.tx[0] * e0); ys.push(P.y[0] - P.ty[0] * e0); ps.push(P.pw[0] * P.m[0]);
    for (i = 0; i < P.n; i += step) {
      a = (noise1(P.s[i] * 0.025, sd) - 0.5) * 2 * amp + (R() - 0.5) * 0.9 * U;
      xs.push(P.x[i] + P.nx[i] * a); ys.push(P.y[i] + P.ny[i] * a); ps.push(P.pw[i] * (0.3 + 0.7 * P.m[i]));
    }
    i = P.n - 1; a = (noise1(P.s[i] * 0.025, sd) - 0.5) * 2 * amp;
    xs.push(P.x[i] + P.tx[i] * e1 + P.nx[i] * a); ys.push(P.y[i] + P.ty[i] * e1 + P.ny[i] * a); ps.push(P.pw[i] * P.m[i]);
    var al = 0.55 + R() * 0.4, lwb = max(0.5 * U, w * 0.5) * (0.6 + R() * 0.6);
    for (i = 0; i < xs.length - 1; i += sec) {
      var e = min(xs.length - 1, i + sec), pav = 0;
      c.beginPath(); c.moveTo(xs[i], ys[i]);
      for (j = i + 1; j <= e; j++) { c.lineTo(xs[j], ys[j]); pav += ps[j]; }
      pav /= (e - i);
      c.strokeStyle = rgba(o.color, al * (0.5 + 0.5 * pav)); c.lineWidth = max(0.4, lwb * (0.4 + 0.8 * pav)); c.stroke();
    }
  }
};

S.circuit = function (c, P, o, R) {
  var U = o._u, w = o.width, g = max(7 * U, w * 3), keys = [], s, A = {}, i, kx, ky, out, a, b, dx, dy, adx, ady, m, sx, sy, v = 0,
      col = o.color, cum = [0], L = P.L;
  function snap(v) { return Math.round(v / g) * g; }
  function push(x, y) { var l = keys[keys.length - 1]; if (!l || l[0] !== x || l[1] !== y) keys.push([x, y]); }
  for (s = 0; s < L; s += g * 0.9) { at(P, s, A); push(snap(A.x), snap(A.y)); }
  push(snap(P.x[P.n - 1]), snap(P.y[P.n - 1]));
  if (keys.length < 2) { keys = [[P.x[0], P.y[0]], [P.x[P.n - 1], P.y[P.n - 1]]]; }
  out = [keys[0]];
  for (i = 1; i < keys.length; i++) {
    a = keys[i - 1]; b = keys[i]; dx = b[0] - a[0]; dy = b[1] - a[1]; adx = abs(dx); ady = abs(dy);
    if (adx < 1e-6 || ady < 1e-6 || abs(adx - ady) < 1e-6) { out.push(b); continue; }
    m = min(adx, ady); sx = dx < 0 ? -1 : 1; sy = dy < 0 ? -1 : 1; v ^= 1;
    if (adx > ady) out.push(v ? [a[0] + sx * (adx - m), a[1]] : [a[0] + sx * m, a[1] + sy * m]);
    else out.push(v ? [a[0], a[1] + sy * (ady - m)] : [a[0] + sx * m, a[1] + sy * m]);
    out.push(b);
  }
  c.lineJoin = 'miter'; c.miterLimit = 3; c.lineCap = 'round';
  function trace() { c.beginPath(); c.moveTo(out[0][0], out[0][1]); for (i = 1; i < out.length; i++) c.lineTo(out[i][0], out[i][1]); }
  trace(); c.strokeStyle = rgba(col, 0.13); c.lineWidth = w * 3; c.stroke();
  c.strokeStyle = col; c.lineWidth = w; c.stroke();
  c.strokeStyle = rgba(mix(col, '#ffffff', 0.6), 0.55); c.lineWidth = max(0.5, w * 0.25); c.stroke();
  // pads, vias, stubs
  c.beginPath(); var pads = [[out[0][0], out[0][1], 1.9], [out[out.length - 1][0], out[out.length - 1][1], 1.9]];
  cum = [0];
  for (i = 1; i < out.length; i++) {
    cum[i] = cum[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]);
    if (i < out.length - 1 && R() < 0.12 + o.density * 0.3) pads.push([out[i][0], out[i][1], 1.3]);
    if (R() < 0.1 + o.density * 0.35) { // stub
      var mx = (out[i][0] + out[i - 1][0]) / 2, my = (out[i][1] + out[i - 1][1]) / 2, ex = out[i][0] - out[i - 1][0], ey = out[i][1] - out[i - 1][1], el = Math.hypot(ex, ey) || 1,
          sg = R() < 0.5 ? 1 : -1, sl = g * (1 + floor(R() * 2));
      var tx2 = mx - ey / el * sl * sg, ty2 = my + ex / el * sl * sg;
      c.moveTo(mx, my); c.lineTo(tx2, ty2); pads.push([tx2, ty2, 1.1]);
    }
  }
  c.strokeStyle = col; c.lineWidth = w * 0.8; c.stroke();
  c.beginPath(); for (i = 0; i < pads.length; i++) circle(c, pads[i][0], pads[i][1], w * pads[i][2]);
  c.fillStyle = col; c.fill();
  c.beginPath(); for (i = 0; i < pads.length; i++) circle(c, pads[i][0], pads[i][1], w * pads[i][2] * 0.45);
  c.fillStyle = o.color2; c.fill();
  if (o.pulse) { // travelling signal dot
    var T = cum[cum.length - 1], f = ((o.time || 0) * 0.4 + (o.seed | 0) * 0.37) % 1; if (f < 0) f += 1;
    var pd = f * T; for (i = 1; i < cum.length - 1 && cum[i] < pd; i++);
    var ff = (pd - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1), px = lerp(out[i - 1][0], out[i][0], ff), py = lerp(out[i - 1][1], out[i][1], ff);
    c.beginPath(); circle(c, px, py, w * 2.4); c.fillStyle = rgba(col, 0.25); c.fill();
    c.beginPath(); circle(c, px, py, w * 1.1); c.fillStyle = '#ffffff'; c.fill();
  }
};

S.lightning = function (c, P, o) {
  var tm = o.time || 0, k = floor(tm * o.rate), ph = tm * o.rate - k, R = rng((o.seed | 0) * 7 + k * 131), I = 0.55 + 0.45 * exp(-ph * 3.2),
      U = o._u, w = o.width, seg = max(5, 7 * U), amp = (2 + o.jag * 10) * U, L = P.L, lv = [[], [], []], A = {}, pts = [], s, e, off, col = o.color,
      bp = o.branches, v, l, sc, pass, i, p;
  for (s = 0; s < L; s += seg) {
    at(P, s, A); e = (s === 0) ? 0 : Math.pow(sin(PI * s / L), 0.5); off = (R() - 0.5) * 2 * amp * e;
    pts.push(A.x + A.nx * off, A.y + A.ny * off, A.ang);
  }
  at(P, L, A); pts.push(A.x, A.y, A.ang);
  lv[0].push(pts);
  function branch(x, y, ang, len, lvl) {
    var bp2 = [x, y, ang], h = ang, n = floor(len / seg), i2;
    for (i2 = 0; i2 < n; i2++) {
      h += (R() - 0.5) * 1.1; x += cos(h) * seg * (0.6 + R() * 0.7); y += sin(h) * seg * (0.6 + R() * 0.7); bp2.push(x, y, h);
      if (lvl < 2 && R() < bp * 0.12) branch(x, y, h + (R() < 0.5 ? 1 : -1) * (0.4 + R() * 0.6), len * (1 - i2 / n) * 0.7, lvl + 1);
    }
    lv[lvl].push(bp2);
  }
  for (i = 3; i < pts.length - 3; i += 3) {
    if (R() < bp * 0.42) branch(pts[i], pts[i + 1], pts[i + 2] + (R() < 0.5 ? 1 : -1) * (0.35 + R() * 0.7), (24 + R() * 75) * U * (0.5 + bp * 0.7), 1);
  }
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (l = 0; l < 3; l++) {
    if (!lv[l].length) continue;
    sc = [1, 0.6, 0.35][l];
    for (pass = 0; pass < 3; pass++) {
      c.beginPath();
      for (v = 0; v < lv[l].length; v++) {
        p = lv[l][v]; c.moveTo(p[0], p[1]);
        for (i = 3; i + 1 < p.length; i += 3) c.lineTo(p[i], p[i + 1]);
        if (l > 0) { /* branches stored as x,y,h triples after first pair */ }
      }
      if (pass === 0) { c.strokeStyle = rgba(col, 0.14 * I); c.lineWidth = w * 5 * sc; }
      else if (pass === 1) { c.strokeStyle = rgba(col, 0.6 * I); c.lineWidth = w * 1.8 * sc; }
      else { c.strokeStyle = rgba(o.color2, I); c.lineWidth = max(0.7, w * 0.6 * sc); }
      c.stroke();
    }
  }
};

S.woodcut = function (c, P, o, R) {
  var U = o._u, w = o.width, K = o.lines, lw = max(0.9, w * 0.07), k, i, u, E;
  c.lineCap = 'butt'; c.lineJoin = 'round';
  strokeEdge(c, P, -1, 1, 0, o.color, lw * 1.5); strokeEdge(c, P, 1, 1, 0, o.color, lw * 1.5);
  for (k = 1; k < K; k++) {
    u = -1 + 2 * k / K; E = edgeArr(P, u, 1, 0, 0);
    c.beginPath(); polyline(c, E[0], E[1]);
    if (c.setLineDash) c.setLineDash([(25 + R() * 90) * U, (1 + R() * 6) * U, (10 + R() * 40) * U, (1 + R() * 4) * U]);
    c.lineDashOffset = -R() * 60 * U;
    c.strokeStyle = o.color; c.lineWidth = lw * (0.45 + 0.95 * (u + 1) / 2); c.stroke();
  }
  if (c.setLineDash) c.setLineDash([]);
  // end ticks
  c.beginPath();
  var n = P.n;
  for (k = 1; k < 4; k++) {
    var ii = floor(n * (0.04 + k * 0.025)); if (P.hw[ii] < 1) continue;
    c.moveTo(P.x[ii] + P.nx[ii] * P.hw[ii], P.y[ii] + P.ny[ii] * P.hw[ii]); c.lineTo(P.x[ii] - P.nx[ii] * P.hw[ii], P.y[ii] - P.ny[ii] * P.hw[ii]);
  }
  c.strokeStyle = o.color; c.lineWidth = lw * 0.8; c.stroke();
};

S.dots = function (c, P, o, R) {
  var U = o._u, w = o.width, rows = 1 + 2 * floor(o.density * 2.99), sp = max(3 * U, w * 0.9), A = {}, B = {}, s, r, u, rr, base, lat, jt = o.jitter * U, x, y;
  lat = rows > 1 ? 0.8 * w / (rows - 1) : w;
  base = 0.5 * min(sp, lat) * 0.96;
  c.beginPath(); var cen = [];
  for (s = sp * 0.5; s < P.L; s += sp) {
    for (r = 0; r < rows; r++) {
      at(P, s + ((r & 1) ? sp * 0.5 : 0), A);
      u = rows === 1 ? 0 : (r / (rows - 1) * 2 - 1) * 0.8;
      rr = base * (A.hw / (w * 0.5)) * (1 - 0.18 * abs(u)); if (rr < 0.35) continue;
      x = A.x + A.nx * u * A.hw * (w * 0.5 > 0 ? 1 : 1) + (R() - 0.5) * jt; y = A.y + A.ny * u * A.hw + (R() - 0.5) * jt;
      if (r === (rows - 1) / 2 && rows > 1) cen.push(x, y, rr); else circle(c, x, y, rr);
    }
  }
  c.fillStyle = o.color; c.fill();
  if (cen.length) { c.beginPath(); for (r = 0; r < cen.length; r += 3) circle(c, cen[r], cen[r + 1], cen[r + 2]); c.fillStyle = o.color2; c.fill(); }
};

S.ribbon = function (c, P, o) {
  var U = o._u, n = P.n, pitch = lerp(120, 34, o.twist) * U, tm = o.time || 0, ph = [], hv = [], cs = [], i, g, a, bins = [], col = o.color, c2 = o.color2, fc;
  for (i = 0; i < n; i++) { ph[i] = P.s[i] * TAU / pitch + tm * o.speed + (o.seed | 0) * 0.7; cs[i] = cos(ph[i]); hv[i] = P.hw[i] * cs[i]; }
  for (i = 0; i < n - 1; i++) {
    var cm = (cs[i] + cs[i + 1]) / 2; a = abs(cm);
    bins[i] = (cm >= 0 ? 0 : 3) + (a > 0.66 ? 2 : a > 0.33 ? 1 : 0);
  }
  var tones = [shade(col, -0.5), shade(col, -0.22), shade(col, 0.08), shade(c2, -0.6), shade(c2, -0.35), shade(c2, -0.1)];
  c.lineJoin = 'round';
  for (g = 0; g < 6; g++) {
    c.beginPath();
    for (i = 0; i < n - 1; i++) {
      if (bins[i] !== g) continue;
      c.moveTo(P.x[i] + P.nx[i] * hv[i], P.y[i] + P.ny[i] * hv[i]);
      c.lineTo(P.x[i + 1] + P.nx[i + 1] * hv[i + 1], P.y[i + 1] + P.ny[i + 1] * hv[i + 1]);
      c.lineTo(P.x[i + 1] - P.nx[i + 1] * hv[i + 1], P.y[i + 1] - P.ny[i + 1] * hv[i + 1]);
      c.lineTo(P.x[i] - P.nx[i] * hv[i], P.y[i] - P.ny[i] * hv[i]);
      c.closePath();
    }
    c.fillStyle = tones[g]; c.fill(); c.strokeStyle = tones[g]; c.lineWidth = 0.7; c.stroke();
  }
  for (var sg = -1; sg <= 1; sg += 2) {
    c.beginPath();
    for (i = 0; i < n; i++) { var xx = P.x[i] + P.nx[i] * hv[i] * sg, yy = P.y[i] + P.ny[i] * hv[i] * sg; if (i) c.lineTo(xx, yy); else c.moveTo(xx, yy); }
    c.strokeStyle = rgba('#000000', 0.4); c.lineWidth = max(0.7, o.width * 0.05); c.stroke();
  }
};

S.thorns = function (c, P, o, R) {
  var U = o._u, w = o.width, A = {}, s, side = R() < 0.5 ? 1 : -1, L = P.L, gap = (w * 2.6 + 14 * U) / (0.35 + o.density), tl, ang, wb, col = o.color, c2 = o.color2;
  c.beginPath();
  s = gap * 0.45;
  while (s < L - gap * 0.3) {
    at(P, s, A);
    tl = (w * (1.6 + R() * 1.5) + 4 * U) * o.thornSize * (0.6 + 0.4 * A.m);
    ang = A.ang + side * (1.15 + R() * 0.25); wb = max(A.hw * 0.95, w * 0.3) * o.thornSize;
    blade(c, A.x, A.y, ang, tl, side * (0.7 + R() * 0.6), wb, 9);
    side = R() < 0.82 ? -side : side; s += gap * (0.65 + R() * 0.7);
  }
  c.fillStyle = c2; c.fill();
  c.strokeStyle = shade(c2, -0.6); c.lineWidth = max(0.6, U * 0.8); c.lineJoin = 'round'; c.stroke();
  fillBand(c, P, -1, 1, 1.18, 0, shade(col, -0.6));
  fillBand(c, P, -1, 1, 1, 0, col);
  fillBand(c, P, -0.62, -0.18, 0.95, 0, shade(col, 0.35));
  c.beginPath(); // nodes
  for (s = gap * 0.45; s < L - gap * 0.3; s += gap * 0.9) { at(P, s, TMP); if (TMP.hw > 1) circle(c, TMP.x, TMP.y, TMP.hw * 1.12); }
  c.fillStyle = shade(col, -0.25); c.fill();
};

S.dna = function (c, P, o) {
  var U = o._u, w = o.width, n = P.n, rad = o.radius * U, pitch = o.pitch * U, tm = o.time || 0, i, ph = [], am = [], sd = (o.seed | 0) * 0.9, col = o.color, c2 = o.color2,
      A = {}, k, k0, k1, s, ph0, sp0 = o.speed, a, ax, ay, bx, by, gs, cx2;
  for (i = 0; i < n; i++) { ph[i] = P.s[i] * TAU / pitch + tm * sp0 + sd; am[i] = rad * P.m[i] * (0.6 + 0.4 * P.pw[i]); }
  c.lineCap = 'round'; c.lineJoin = 'round';
  function strands(front, strand) { // strand 1 = A (col), -1 = B (c2)
    c.beginPath();
    for (i = 0; i < n - 1; i++) {
      var d0 = strand * sin(ph[i]) * am[i], d1 = strand * sin(ph[i + 1]) * am[i + 1], depth = strand * (cos(ph[i]) + cos(ph[i + 1]));
      if ((depth > 0) !== front) continue;
      c.moveTo(P.x[i] + P.nx[i] * d0, P.y[i] + P.ny[i] * d0); c.lineTo(P.x[i + 1] + P.nx[i + 1] * d1, P.y[i + 1] + P.ny[i + 1] * d1);
    }
  }
  strands(false, 1); c.strokeStyle = shade(col, -0.45); c.lineWidth = w * 0.6; c.stroke();
  strands(false, -1); c.strokeStyle = shade(c2, -0.45); c.stroke();
  // rungs
  var kmin = Math.ceil((P.s[0] * TAU / pitch + tm * sp0 + sd) / (PI / 6)), kmax = floor((P.L * TAU / pitch + tm * sp0 + sd) / (PI / 6));
  var rl = [];
  for (k = kmin; k <= kmax; k++) {
    s = (k * PI / 6 - tm * sp0 - sd) * pitch / TAU; at(P, s, A);
    a = sin(k * PI / 6) * rad * A.m * (0.6 + 0.4 * A.pw);
    rl.push(A.x + A.nx * a, A.y + A.ny * a, A.x - A.nx * a, A.y - A.ny * a);
  }
  c.beginPath(); for (i = 0; i < rl.length; i += 4) { c.moveTo(rl[i], rl[i + 1]); c.lineTo((rl[i] + rl[i + 2]) / 2, (rl[i + 1] + rl[i + 3]) / 2); }
  c.strokeStyle = rgba(col, 0.9); c.lineWidth = w * 0.55; c.stroke();
  c.beginPath(); for (i = 0; i < rl.length; i += 4) { c.moveTo((rl[i] + rl[i + 2]) / 2, (rl[i + 1] + rl[i + 3]) / 2); c.lineTo(rl[i + 2], rl[i + 3]); }
  c.strokeStyle = rgba(c2, 0.9); c.stroke();
  c.beginPath(); for (i = 0; i < rl.length; i += 4) { circle(c, rl[i], rl[i + 1], w * 0.55); circle(c, rl[i + 2], rl[i + 3], w * 0.55); }
  c.fillStyle = rgba('#ffffff', 0.6); c.fill();
  strands(true, 1); c.strokeStyle = col; c.lineWidth = w * 1.25; c.stroke();
  strands(true, -1); c.strokeStyle = c2; c.stroke();
  strands(true, 1); c.strokeStyle = rgba('#ffffff', 0.45); c.lineWidth = w * 0.35; c.stroke();
  strands(true, -1); c.stroke();
};

S.stitches = function (c, P, o, R) {
  var U = o._u, w = o.width, st = o.stitch, A = {}, B = {}, C = {}, ls = max(5 * U, w * 3), gp = ls * 0.65, s, k = 0, th = max(1.1 * U, w * 0.45), pass, sh, col = o.color, i;
  c.lineCap = 'round'; c.lineJoin = 'round';
  function build() {
    c.beginPath();
    if (st === 'cross') {
      var sp = ls * 0.95, a = ls * 0.4;
      for (s = sp * 0.5; s < P.L; s += sp) { at(P, s, A); if (A.m < 0.2) continue; a = ls * 0.4 * (0.6 + 0.4 * A.pw);
        c.moveTo(A.x - A.tx * a - A.nx * a, A.y - A.ty * a - A.ny * a); c.lineTo(A.x + A.tx * a + A.nx * a, A.y + A.ty * a + A.ny * a);
        c.moveTo(A.x - A.tx * a + A.nx * a, A.y - A.ty * a + A.ny * a); c.lineTo(A.x + A.tx * a - A.nx * a, A.y + A.ty * a - A.ny * a); }
    } else if (st === 'zigzag') {
      var zs = ls * 0.55, sg = 1, first = true;
      for (s = 0; s <= P.L; s += zs) { at(P, s, A); var hh = max(w * 1.2, 3 * U) * A.m * (0.6 + 0.4 * A.pw);
        var zx = A.x + A.nx * hh * sg, zy = A.y + A.ny * hh * sg; if (first) { c.moveTo(zx, zy); first = false; } else c.lineTo(zx, zy); sg = -sg; }
    } else {
      for (s = ls * 0.2; s + ls < P.L + 1; s += ls + gp) {
        at(P, s, A); at(P, s + ls * 0.5, B); at(P, s + ls, C);
        c.moveTo(A.x, A.y); c.quadraticCurveTo(B.x * 2 - (A.x + C.x) / 2, B.y * 2 - (A.y + C.y) / 2, C.x, C.y);
        if (st === 'blanket') { c.moveTo(A.x, A.y); c.lineTo(A.x + A.nx * ls * 0.7, A.y + A.ny * ls * 0.7); }
      }
    }
  }
  for (pass = 0; pass < 3; pass++) {
    build();
    if (pass === 0) { c.save(); c.translate(0.9 * U, 1.1 * U); c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = th * 1.1; c.stroke(); c.restore(); }
    else if (pass === 1) { c.strokeStyle = col; c.lineWidth = th; c.stroke(); }
    else { c.strokeStyle = rgba(o.color2, 0.55); c.lineWidth = max(0.5, th * 0.3); c.stroke(); }
  }
};

/* ---------- registry ---------- */
var STYLES = [
  ['ink', 'Tusche'], ['cybersigil', 'Cybersigilism'], ['neotribal', 'Neo-Tribal'], ['biomech', 'Biomechanik'],
  ['chrome', 'Chrom'], ['neon', 'Neon'], ['vine', 'Ranke'], ['chain', 'Kette'], ['rope', 'Seil'], ['barbed', 'Stacheldraht'],
  ['calligraphy', 'Kalligrafie'], ['sketch', 'Skizze'], ['circuit', 'Platine'], ['lightning', 'Blitz'], ['woodcut', 'Holzschnitt'],
  ['dots', 'Rasterpunkte'], ['ribbon', 'Band'], ['thorns', 'Dornen'], ['dna', 'DNA-Helix'], ['stitches', 'Naehte']
];
STYLES[STYLES.length - 1][1] = 'Nähte';
function N(k, label, min_, max_, step, def) { return { k: k, label: label, min: min_, max: max_, step: step, def: def }; }
function Chk(k, label, def) { return { k: k, label: label, type: 'check', def: def }; }
function Col(k, label, def) { return { k: k, label: label, type: 'color', def: def }; }
function Sel(k, label, options, def) { return { k: k, label: label, type: 'select', options: options, def: def }; }
var PARAMS = {
  common: [
    N('width', 'Breite', 1, 60, 0.5, 8), N('taper', 'Spitzen', 0, 1, 0.05, 0.7), N('pressure', 'Druckstärke', 0, 1, 0.05, 0.7),
    N('smooth', 'Glättung', 0, 1, 0.05, 0.5), N('jitter', 'Zittern', 0, 1, 0.05, 0.2), N('density', 'Dichte', 0, 1, 0.05, 0.5),
    Sel('sym', 'Symmetrie', [[0, 'Aus'], [2, 'Spiegel'], [3, '3'], [4, '4'], [6, '6'], [8, '8']], 0), Chk('mirrorY', 'Vertikal spiegeln', false),
    Col('color', 'Farbe', '#ffffff'), Col('color2', 'Farbe 2', '#888888')
  ],
  ink: [], cybersigil: [], neotribal: [Chk('slit', 'Schlitz', false)], biomech: [],
  chrome: [N('shine', 'Glanz', 0, 1, 0.05, 0.8)],
  neon: [N('glow', 'Leuchten', 0, 1, 0.05, 0.6), N('flicker', 'Flackern', 0, 1, 0.05, 0.4)],
  vine: [N('sway', 'Schwanken', 0, 1, 0.05, 0.5), N('leaf', 'Blattgröße', 0.3, 2, 0.05, 1), N('tendril', 'Ranken', 0, 1, 0.05, 0.6),
         N('flowers', 'Blüten', 0, 1, 0.05, 0.4), Col('flower', 'Blütenfarbe', '#ff9ec7')],
  chain: [N('linkSize', 'Gliedlänge', 2, 6, 0.1, 3.4)],
  rope: [N('strands', 'Stränge', 2, 5, 1, 3)],
  barbed: [], calligraphy: [N('nib', 'Federwinkel', 0, 180, 1, 40)], sketch: [],
  circuit: [Chk('pulse', 'Signalpuls', true)],
  lightning: [N('branches', 'Äste', 0, 1, 0.05, 0.6), N('jag', 'Zackigkeit', 0, 1, 0.05, 0.5), N('rate', 'Blitze/s', 0.5, 8, 0.1, 2.5)],
  woodcut: [N('lines', 'Linien', 2, 9, 1, 5)], dots: [],
  ribbon: [N('twist', 'Drehung', 0, 1, 0.05, 0.5), N('speed', 'Tempo', 0, 6, 0.1, 1.5)],
  thorns: [N('thornSize', 'Dornengröße', 0.4, 2, 0.05, 1)],
  dna: [N('radius', 'Radius', 4, 40, 1, 14), N('pitch', 'Ganghoehe', 20, 120, 1, 48), N('speed', 'Tempo', 0, 6, 0.1, 1.5)],
  stitches: [Sel('stitch', 'Art', [['running', 'Heftstich'], ['cross', 'Kreuzstich'], ['blanket', 'Langettenstich'], ['zigzag', 'Zickzack']], 'running')]
};
PARAMS.dna[1].label = 'Ganghöhe';
var BASE = { // per-style default overrides of common params
  ink: { width: 8, taper: 0.7, color: '#f4f1ea', color2: '#8a8a99' },
  cybersigil: { width: 2.6, taper: 0.95, color: '#e9f0ff', color2: '#9fb4ff', density: 0.55 },
  neotribal: { width: 16, taper: 0.9, color: '#f2f2f2', color2: '#ff3b3b' },
  biomech: { width: 22, taper: 0.3, color: '#9fb2c8', color2: '#ffb347' },
  chrome: { width: 20, taper: 0.3, color: '#cfd6e6', color2: '#7aa2ff' },
  neon: { width: 6, taper: 0.25, color: '#ff2bd6', color2: '#00e5ff' },
  vine: { width: 4, taper: 0.5, color: '#3c8a4b', color2: '#8fd16a' },
  chain: { width: 7, taper: 0, color: '#c7ccd6', color2: '#ffffff' },
  rope: { width: 14, taper: 0.15, color: '#c8a46a', color2: '#f2dfae' },
  barbed: { width: 3, taper: 0.2, color: '#b9bfca', color2: '#ffffff' },
  calligraphy: { width: 16, taper: 0.1, color: '#f4efe2', color2: '#aaa' },
  sketch: { width: 2.6, taper: 0.5, color: '#e8e8e8', color2: '#aaaaaa' },
  circuit: { width: 3, taper: 0, color: '#2ee6a6', color2: '#0b0f14' },
  lightning: { width: 3, taper: 0, color: '#7aa7ff', color2: '#ffffff' },
  woodcut: { width: 24, taper: 0.5, color: '#f1e9d8', color2: '#aa9' },
  dots: { width: 16, taper: 0.6, color: '#f4f4f4', color2: '#ff4d6d' },
  ribbon: { width: 26, taper: 0.4, color: '#ff4d8d', color2: '#7a1fff' },
  thorns: { width: 7, taper: 0.35, color: '#3f8f55', color2: '#c0314a' },
  dna: { width: 2.6, taper: 0.4, color: '#3ee0ff', color2: '#ff5ad9' },
  stitches: { width: 4.5, taper: 0, color: '#f0d9a0', color2: '#ffffff' }
};
var DEFS = {};
(function () {
  var i, j, id, d, arr;
  for (i = 0; i < STYLES.length; i++) {
    id = STYLES[i][0]; d = { style: id, seed: 1, time: 0, grow: 1, sym: 0, mirrorY: false };
    arr = PARAMS.common.concat(PARAMS[id] || []);
    for (j = 0; j < arr.length; j++) d[arr[j].k] = arr[j].def;
    for (j in BASE[id]) d[j] = BASE[id][j];
    DEFS[id] = d;
  }
  for (i = 0; i < STYLES.length; i++) { // reflect per-style base values into common schema copies
    id = STYLES[i][0];
  }
})();
function defaults(style) {
  var d = DEFS[style] || DEFS.ink, o = {}, k; for (k in d) o[k] = d[k]; return o;
}
function merge(opt) {
  var st = opt && DEFS[opt.style] ? opt.style : 'ink', o = Object.create(DEFS[st]), k;
  if (opt) for (k in opt) if (opt[k] !== undefined && opt[k] !== null) o[k] = opt[k];
  o.style = st;
  if (!o._u) o._u = (opt && opt.W && opt.H) ? min(opt.W, opt.H) / 1000 : 1;
  return o;
}

function dot(c, pts, o) {
  var q = pts[0]; if (!q) return;
  c.beginPath(); c.arc(q[0], q[1], max(0.5, o.width * 0.5 * (q[2] == null ? 1 : q[2])), 0, TAU); c.fillStyle = o.color; c.fill();
}
function drawPath(ctx, pts, opt) {
  if (!pts || !pts.length) return;
  var o = merge(opt || {}), P, fn = S[o.style], R;
  ctx.save();
  try {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.globalAlpha = 1;
    P = prep(pts, o);
    if (!P) { if (o.grow > 0.002 && pts.length) dot(ctx, pts, o); return; }
    R = rng((o.seed | 0) * 2654435 + 12345);
    fn(ctx, P, o, R);
  } finally { ctx.restore(); }
}
function render(ctx, strokes, opt) {
  opt = opt || {};
  var W = opt.W || (ctx.canvas && ctx.canvas.width) || 1000, H = opt.H || (ctx.canvas && ctx.canvas.height) || 1000, u = min(W, H) / 1000,
      o = merge(opt), i, j, k, st, pts, oo, sym = o.sym | 0, cx = (opt.cx == null ? 0.5 : opt.cx) * W, cy = (opt.cy == null ? 0.5 : opt.cy) * H,
      copies = [], my, key;
  if (!strokes) return;
  if (sym === 2) copies.push(0, 1); else if (sym > 2) for (k = 0; k < sym; k++) copies.push(k, 0); else copies.push(0, 0);
  // copies: [index/mirrorX flag pairs] -> we expand below
  for (i = 0; i < strokes.length; i++) {
    st = strokes[i]; if (!st || !st.pts || st.pts.length < 1) continue;
    pts = new Array(st.pts.length);
    for (j = 0; j < st.pts.length; j++) pts[j] = [st.pts[j][0] * W, st.pts[j][1] * H, st.pts[j][2] == null ? 1 : st.pts[j][2]];
    if (o.smooth > 0 && pts.length > 2) pts = smooth(pts, o.smooth);
    oo = {}; for (key in opt) oo[key] = opt[key];
    oo.style = o.style; oo.W = W; oo.H = H; oo._u = u; oo.width = o.width * u * (st.w == null ? 1 : st.w);
    oo.seed = (o.seed | 0) + i * 977;
    for (j = 0; j < copies.length; j += 2) {
      for (my = 0; my < (o.mirrorY ? 2 : 1); my++) {
        ctx.save();
        if (my) { ctx.translate(0, cy); ctx.scale(1, -1); ctx.translate(0, -cy); }
        if (sym === 2) { if (copies[j + 1]) { ctx.translate(cx, 0); ctx.scale(-1, 1); ctx.translate(-cx, 0); } }
        else if (sym > 2) { ctx.translate(cx, cy); ctx.rotate(TAU * copies[j] / sym); ctx.translate(-cx, -cy); }
        drawPath(ctx, pts, oo);
        ctx.restore();
      }
    }
  }
}

root.DotStrokes = { STYLES: STYLES, PARAMS: PARAMS, defaults: defaults, drawPath: drawPath, render: render, smooth: smooth };
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this);
