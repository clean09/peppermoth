'use strict';
/* DOT LAB - Stufe 10 B: zeit-deterministische Teilchen (window.DotParticles). Der rechnende Teil ist rein (per Node testbar), die Darstellung (Canvas 2D + ein GPU-Pass) steht unten.

   Alles ist eine Funktion von (Startwert, Zeit t, Zustand): kein Math.random, keine Wanduhr, kein Gedaechtnis. Gleiche Zeit = gleiches Bild, Springen ist billig.
   - Regen und Schnee: jedes Teilchen i hat aus einem Ganzzahl-Hash Startort, Tempo und Tiefe; sein Ort zur Zeit t ist eine Formel, die Wiedergeburt laeuft ueber den
     Zyklus-Index floor((t + Phase) / Lebensdauer). Der Wind (Kraftfeld, forces.js) wirkt als Verschiebung: die Verschiebung ist das Zeitintegral des Feldes ueber das
     bisherige Leben des Teilchens (aus 8 verzoegerten Feldgittern genaehert) - ein Windstoss biegt die Tropfen und treibt die Flocken, ohne dass etwas springt.
     Seitlich laeuft die Welt ringfoermig (Rand ausserhalb des Bildes), darum bleibt die Dichte bei jedem Wind gleich.
   - Hindernis (Motiv oder Zone): Tabelle "erste Maske-Zeile von oben" je Spalte (nur bei Maskenaenderung neu). Regen endet dort mit einem kleinen Spritzer,
     Schnee bleibt oben auf der Kontur liegen: die Schneehoehe je Spalte ist Profil * g(t) mit wachsendem, gedeckeltem g(t).
   - Schwarm (R17): feste Schritte 1/30 s ab t = 0 (Boids: Abstand, Gleichlauf, Zusammenhalt, Irrflug, Wind, Hindernis), Zwischenstaende je Sekunde im Speicher.
     Bild zur Zeit t = vom naechsten Zwischenstand vorrechnen. Nach 60 s wiederholt sich der Abschnitt 30..60 s (Kosten gedeckelt).
   Koordinaten: x, y = Bildanteil (0..1, y nach unten); Laengen "in Hoehen" (1 = Bildhoehe), asp = Breite / Hoehe. */
(function (root) {
  const DF = root.DotForces || (typeof require !== 'undefined' ? require('./forces.js') : null);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const H = (i, sd) => DF.hash(i, sd);
  const M0 = 0.12, Y0 = -0.12, LIFE_Y = 1.3, SPLASH = 0.26;   /* Rand ausserhalb des Bildes, Start ueber dem Bild, Fallweg, Dauer des Spritzers (s) */
  const LAGS = [0, 0.25, 0.5, 1, 2, 3.5, 6, 10], GX = 9, GY = 6;

  /* ---------- Wind als Verschiebung ---------- */
  /* Gitter des Feldes zu 8 Zeitpunkten t - lag; cum = Zeitintegral (in Hoehen) ueber die letzten `lag` Sekunden. fieldFn(x, y, t) -> [fx, fy] */
  function driftField(fieldFn, asp, t, vel) {
    const NL = LAGS.length, cells = GX * GY, cum = new Float32Array(NL * cells * 2), last = new Float32Array(cells * 2);
    let prev = new Float32Array(cells * 2);
    for (let j = 0; j < NL; j++) {
      const cur = j === NL - 1 ? last : new Float32Array(cells * 2);
      for (let cy = 0; cy < GY; cy++) for (let cx = 0; cx < GX; cx++) {
        const f = fieldFn(cx / (GX - 1), cy / (GY - 1), t - LAGS[j]), c = (cy * GX + cx) * 2;
        cur[c] = f[0] * vel; cur[c + 1] = f[1] * vel;
        if (j > 0) { const dl = (LAGS[j] - LAGS[j - 1]) * 0.5; cum[(j * cells) * 2 + c] = cum[((j - 1) * cells) * 2 + c] + dl * (prev[c] + cur[c]); cum[(j * cells) * 2 + c + 1] = cum[((j - 1) * cells) * 2 + c + 1] + dl * (prev[c + 1] + cur[c + 1]); }
      }
      prev = cur;
    }
    const out = [0, 0];
    /* Verschiebung (in Hoehen) eines Teilchens, das an (x, y) geboren wurde und `age` Sekunden alt ist */
    function disp(x, y, age) {
      if (!(age > 0)) { out[0] = 0; out[1] = 0; return out; }
      const gx = clamp(x, 0, 1) * (GX - 1), gy = clamp(y, 0, 1) * (GY - 1), ix = Math.min(GX - 2, Math.floor(gx)), iy = Math.min(GY - 2, Math.floor(gy)), fx = gx - ix, fy = gy - iy;
      const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
      let j = 0; while (j < NL - 2 && age > LAGS[j + 1]) j++;
      const fr = age >= LAGS[NL - 1] ? 1 : (age - LAGS[j]) / (LAGS[j + 1] - LAGS[j]);
      let rx = 0, ry = 0;
      for (let c = 0; c < 2; c++) {
        const bI = j * cells * 2, bJ = (j + 1) * cells * 2;
        const o0 = (iy * GX + ix) * 2 + c, o1 = o0 + 2, o2 = o0 + GX * 2, o3 = o2 + 2;
        const a = cum[bI + o0] * w00 + cum[bI + o1] * w10 + cum[bI + o2] * w01 + cum[bI + o3] * w11;
        const b = cum[bJ + o0] * w00 + cum[bJ + o1] * w10 + cum[bJ + o2] * w01 + cum[bJ + o3] * w11;
        let v = a + (b - a) * fr;
        if (age > LAGS[NL - 1]) { const l = last[o0] * w00 + last[o1] * w10 + last[o2] * w01 + last[o3] * w11; v = b + (age - LAGS[NL - 1]) * l; }
        if (c === 0) rx = v; else ry = v;
      }
      out[0] = rx; out[1] = ry; return out;
    }
    return { disp };
  }
  const DOM = 1 + 2 * M0;
  const wrapX = x => { let v = (x + M0) % DOM; if (v < 0) v += DOM; return v - M0; };

  /* ---------- Hindernis ---------- */
  /* Maske (Uint8Array 0/1, Zeile 0 = oben, gw x gh) -> Tabelle: top[c] = Bildanteil (0..1) der ersten Zeile von oben mit Maske in Spalte c, 9 = keine */
  function obstacleFromMask(m, gw, gh, key) {
    const top = new Float32Array(gw); let any = false, minTop = 9;
    for (let c = 0; c < gw; c++) {
      top[c] = 9;
      for (let y = 0; y < gh - 1; y++) if (m[y * gw + c] && m[(y + 1) * gw + c]) { top[c] = y / gh; any = true; if (top[c] < minTop) minTop = top[c]; break; }
    }
    return { gw, gh, m, cols: gw, top, any, minTop, key: key || '', sw: null };
  }
  const topAt = (ob, x) => ob.top[clamp(Math.floor(x * ob.cols), 0, ob.cols - 1)];
  /* Schneeprofil: Hoehe je Spalte bei voller Auflage (Bildhoehen); auf steilen Flanken bleibt kein Schnee; Auflage ist glatt und leicht unruhig */
  function snowProfile(ob, seed, s, asp) {
    const n = ob.cols, p = new Float32Array(n), cap = 0.03 * (0.55 + s), colH = asp / n;
    for (let c = 0; c < n; c++) {
      if (ob.top[c] > 5) continue;
      const l = ob.top[Math.max(0, c - 1)] > 5 ? ob.top[c] : ob.top[Math.max(0, c - 1)], r = ob.top[Math.min(n - 1, c + 1)] > 5 ? ob.top[c] : ob.top[Math.min(n - 1, c + 1)];
      const steep = Math.abs(r - l) / (2 * colH), f = clamp(1.25 - steep / 1.5, 0, 1);
      p[c] = cap * f * (0.6 + 0.4 * DF.noise1(c * 0.35, seed * 5 + 3)) * (0.85 + 0.3 * DF.noise1(c * 0.09 + 11, seed * 5 + 4));
    }
    const q = new Float32Array(n);   /* glaetten */
    for (let c = 0; c < n; c++) q[c] = (p[Math.max(0, c - 2)] + 2 * p[Math.max(0, c - 1)] + 3 * p[c] + 2 * p[Math.min(n - 1, c + 1)] + p[Math.min(n - 1, c + 2)]) / 9;
    for (let c = 0; c < n; c++) if (ob.top[c] > 5) q[c] = 0;
    return q;
  }
  /* wachsende, gedeckelte Auflage 0..1 (nie fallend in t); schon bei t = 0 liegt ein Rest */
  const snowG = (t, s) => { const T = 16 / (0.4 + s); return Math.min(1, 0.2 + 0.8 * (1 - Math.exp(-Math.max(0, t) / T))); };

  /* ---------- fallende Teilchen (Regen, Schnee, Staub) ---------- */
  /* P: { kind: 'rain'|'snow'|'mote', n (Anzahl, gebrochen), speed (Hoehen/s), len (Regenlaenge in Hoehen), size (Flockenradius in Hoehen), alpha, sd }
     dr = driftField; ob = Hindernis oder null; snow = { prof, g } (Schneeauflage) oder null.
     Rueckgabe { d: Float32Array-Liste [x, y, tx, ty, alpha, z] je Teilchen, s: Spritzer [x, y, alter 0..1, alpha] } */
  function fall(P, t, asp, dr, ob, snow) {
    const n = P.n, cnt = Math.ceil(n * DOM), sd = P.sd * 13 + (P.kind === 'rain' ? 101 : P.kind === 'mote' ? 301 : 201), d = [], sp = [];
    const rain = P.kind === 'rain', mote = P.kind === 'mote', L = mote ? 1 : LIFE_Y, hasOb = !!(ob && ob.any);
    const surf = x => { const c = clamp(Math.floor(x * ob.cols), 0, ob.cols - 1), tp = ob.top[c]; return tp > 5 ? 9 : (snow && !rain ? tp - snow.prof[c] * snow.g : tp); };
    for (let i = 0; i < cnt; i++) {
      const hz = H(i, sd + 1), z = 0.4 + 0.6 * hz;
      const v = mote ? 0.02 : P.speed * (rain ? 0.65 + 0.45 * z : 0.55 + 0.7 * z) * (0.93 + 0.14 * H(i, sd + 2));
      const tau = mote ? 14 : L / v, q = t / tau + H(i, sd + 3), cyc = Math.floor(q), u = q - cyc, a = u * tau;
      const x0 = H(i + cyc * 40009, sd + 4) * DOM - M0, ys = mote ? 0.04 + 0.92 * H(i + cyc * 40009, sd + 5) : Y0;
      const sway = rain ? 0 : (0.011 + 0.014 * H(i, sd + 6)) * (mote ? 2 : 1), sf = 0.25 + 0.35 * H(i, sd + 7), sph = H(i, sd + 8);
      const pos = (age, out) => {
        const by = mote ? ys + 0.025 * Math.sin(6.2832 * (0.09 * age + sph)) : ys + v * age, w = dr.disp(clamp(x0, 0, 1), clamp(by, 0, 1), age);
        out[0] = wrapX(x0 + (w[0] + sway * Math.sin(6.2832 * (sf * t + sph))) / asp);
        out[1] = by + w[1];
      };
      const hp = [0, 0], tp = [0, 0];
      pos(a, hp);
      let hit = false, ax = 0, ay = 0, aHit = 0;
      if (hasOb && !mote && hp[1] >= ob.minTop - 0.06) {   /* schon am Hindernis angekommen? Weg ab Start in 10 Stuecken pruefen */
        const st = 10, pp = [0, 0]; let pa = 0, py = Y0, px = x0;
        for (let k = 1; k <= st; k++) {
          const ak = Math.min(a, a * k / st); pos(ak, pp);
          const sy = surf(pp[0]);
          if (pp[1] >= sy) { const fr = clamp((sy - py) / Math.max(1e-6, pp[1] - py), 0, 1); aHit = pa + (ak - pa) * fr; ax = px + (pp[0] - px) * fr; ay = sy; hit = true; break; }
          pa = ak; py = pp[1]; px = pp[0];
        }
      }
      const al = mote ? Math.sin(Math.PI * u) * P.alpha : P.alpha * (0.35 + 0.65 * z);
      if (hit) {
        if (rain) { const age = a - aHit; if (age < SPLASH) sp.push(ax, ay, age / SPLASH, P.alpha * (0.4 + 0.6 * z)); }
        continue;   /* Flocken verschwinden auf der Auflage */
      }
      if (rain) pos(Math.max(0, a - P.len * (0.6 + 0.8 * z) / v), tp); else { tp[0] = hp[0]; tp[1] = hp[1]; }
      if (Math.abs(tp[0] - hp[0]) > 0.5) continue;   /* Linie ueber den Rand der ringfoermigen Welt */
      d.push(hp[0], hp[1], tp[0], tp[1], al, z);
    }
    return { d, s: sp };
  }

  /* ---------- Schwarm ---------- */
  const KIND = {
    falter: { vmin: 0.07, vmax: 0.21, sep: 1.6, ali: 0.15, coh: 0.04, wan: 1.0, flap: 7.5, frames: 4, sr: 0.07 },
    vogel: { vmin: 0.24, vmax: 0.44, sep: 2.4, ali: 1.4, coh: 0.22, wan: 0.3, flap: 3.2, frames: 3, sr: 0.09 },
    punkt: { vmin: 0.03, vmax: 0.12, sep: 1.0, ali: 0.05, coh: 0.03, wan: 0.7, flap: 0.9, frames: 2, sr: 0.06 }
  };
  const SW_STEP = 1 / 30, SW_SEC = 30, SW_HORIZON = 60, SW_LOOP = 30;
  /* Gradientenfelder der Hindernis-Maske fuer den Schwarm (klein = Rand, gross = Fernwirkung); einmal je Hindernis */
  function boxBlur(src, w, h, r) {
    const tmp = new Float32Array(w * h), out = new Float32Array(w * h), k = 2 * r + 1;
    for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x <= r; x++) s += src[y * w + clamp(x, 0, w - 1)]; for (let x = 0; x < w; x++) { tmp[y * w + x] = s / k; s += src[y * w + clamp(x + r + 1, 0, w - 1)] - src[y * w + clamp(x - r, 0, w - 1)]; } }
    for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += tmp[clamp(y, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { out[y * w + x] = s / k; s += tmp[clamp(y + r + 1, 0, h - 1) * w + x] - tmp[clamp(y - r, 0, h - 1) * w + x]; } }
    return out;
  }
  function swarmField(ob) {
    if (ob.sw) return ob.sw;
    const w = ob.gw, h = ob.gh, f = new Float32Array(w * h); for (let i = 0; i < w * h; i++) f[i] = ob.m[i] ? 1 : 0;
    const rS = Math.max(1, Math.round(h * 0.05)), rL = Math.max(2, Math.round(h * 0.2));
    let S = boxBlur(boxBlur(f, w, h, rS), w, h, rS), Lg = boxBlur(boxBlur(f, w, h, rL), w, h, rL);
    const grad = (a) => { const gx = new Float32Array(w * h), gy = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { gx[y * w + x] = (a[y * w + Math.min(w - 1, x + 1)] - a[y * w + Math.max(0, x - 1)]) * 0.5 * h; gy[y * w + x] = (a[Math.min(h - 1, y + 1) * w + x] - a[Math.max(0, y - 1) * w + x]) * 0.5 * h; } return [gx, gy]; };
    const gS = grad(S), gL = grad(Lg);
    ob.sw = { S, L: Lg, gxS: gS[0], gyS: gS[1], gxL: gL[0], gyL: gL[1] };
    return ob.sw;
  }
  /* Schwarm anlegen. P: { n, kind, mode: 'avoid'|'gather', sd }, asp, ob (oder null), fieldFn(x, y, t) -> [fx, fy] (oder null), key */
  function swarmNew(P, asp, ob, fieldFn, key) {
    const n = Math.max(0, Math.min(240, P.n | 0)), K = KIND[P.kind] || KIND.falter, sd = (P.sd || 1) * 17 + 401;
    const sim = { P, K, n, asp, ob: ob && ob.any ? ob : null, F: fieldFn, key: key || '', sd, snaps: [], A: null, B: null, aStep: -1, };
    const x = new Float64Array(n), y = new Float64Array(n), vx = new Float64Array(n), vy = new Float64Array(n), wx = new Float64Array(n), wy = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      x[i] = H(i, sd + 1) * asp; y[i] = H(i, sd + 2); const ang = 6.2832 * H(i, sd + 3), sp = K.vmin + (K.vmax - K.vmin) * (0.3 + 0.5 * H(i, sd + 4));
      vx[i] = Math.cos(ang) * sp; vy[i] = Math.sin(ang) * sp;
      if (sim.ob && sim.ob.m[clamp(Math.floor(y[i] * sim.ob.gh), 0, sim.ob.gh - 1) * sim.ob.gw + clamp(Math.floor(x[i] / asp * sim.ob.gw), 0, sim.ob.gw - 1)]) { x[i] = (x[i] + asp * 0.5) % asp; y[i] = (y[i] + 0.5) % 1; }
    }
    sim.A = { x, y, vx, vy, wx, wy }; sim.aStep = 0; sim.snaps[0] = copyState(sim.A);
    sim.B = copyState(sim.A); stepState(sim, sim.B, 0);
    return sim;
  }
  const copyState = s => ({ x: Float64Array.from(s.x), y: Float64Array.from(s.y), vx: Float64Array.from(s.vx), vy: Float64Array.from(s.vy), wx: Float64Array.from(s.wx), wy: Float64Array.from(s.wy) });
  const SWX0 = -0.06;
  function stepState(sim, s, step) {
    const n = sim.n, K = sim.K, asp = sim.asp, dt = SW_STEP, tt = step * dt, W = asp + 0.12, ob = sim.ob, sw = ob ? swarmField(ob) : null, gather = sim.P.mode === 'gather';
    const rho = 0.1, gw = Math.ceil(W / rho) + 1, gh = Math.ceil(1.12 / rho) + 1, head = new Int32Array(gw * gh).fill(-1), next = new Int32Array(n);
    const cellOf = i => Math.min(gw - 1, Math.floor((s.x[i] - SWX0) / rho)) + Math.min(gh - 1, Math.floor((s.y[i] + 0.06) / rho)) * gw;
    for (let i = 0; i < n; i++) { const c = cellOf(i); next[i] = head[c]; head[c] = i; }
    const nx = new Float64Array(n), ny = new Float64Array(n), nvx = new Float64Array(n), nvy = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const px = s.x[i], py = s.y[i], cx = Math.min(gw - 1, Math.floor((px - SWX0) / rho)), cy = Math.min(gh - 1, Math.floor((py + 0.06) / rho));
      let sx = 0, sy = 0, avx = 0, avy = 0, ccx = 0, ccy = 0, nn = 0;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const gx2 = cx + ox, gy2 = cy + oy; if (gx2 < 0 || gy2 < 0 || gx2 >= gw || gy2 >= gh) continue;
        for (let j = head[gx2 + gy2 * gw]; j >= 0; j = next[j]) {
          if (j === i) continue;
          const dx = s.x[j] - px, dy = s.y[j] - py, d2 = dx * dx + dy * dy; if (d2 > rho * rho) continue;
          const d = Math.sqrt(d2) + 1e-6; nn++; avx += s.vx[j]; avy += s.vy[j]; ccx += dx; ccy += dy;
          if (d < K.sr) { sx -= dx / d * (K.sr - d) / K.sr; sy -= dy / d * (K.sr - d) / K.sr; }
        }
      }
      let ax = sx * K.sep * 2, ay = sy * K.sep * 2;
      if (nn) { ax += (avx / nn - s.vx[i]) * K.ali + ccx / nn * K.coh; ay += (avy / nn - s.vy[i]) * K.ali + ccy / nn * K.coh; }
      const th = 6.2832 * 1.5 * DF.noise1(tt * 0.55 + i * 7.3, sim.sd + 9);
      ax += Math.cos(th) * K.wan * 0.35; ay += Math.sin(th) * K.wan * 0.35;
      if (sim.F && (step + i) % 3 === 0) { const f = sim.F(clamp(px / asp, 0, 1), clamp(py, 0, 1), tt); s.wx[i] = f[0]; s.wy[i] = f[1]; }
      ax += s.wx[i] * 0.9; ay += s.wy[i] * 0.9;
      if (sw) {
        const c = clamp(Math.floor(px / asp * ob.gw), 0, ob.gw - 1) + clamp(Math.floor(py * ob.gh), 0, ob.gh - 1) * ob.gw;
        const gxS = sw.gxS[c], gyS = sw.gyS[c], gxL = sw.gxL[c], gyL = sw.gyL[c], mS = sw.S[c];
        if (!gather) { ax -= gxS * 0.8 + gxL * 0.55; ay -= gyS * 0.8 + gyL * 0.55; if (ob.m[c]) { const l = Math.hypot(gxL, gyL) + 1e-4; ax -= gxL / l * 3; ay -= gyL / l * 3; } }
        else {
          const l = Math.hypot(gxL, gyL) + 0.05; ax += gxL / l * 1.1; ay += gyL / l * 1.1;
          const o = clamp((mS - 0.35) / 0.4, 0, 1), ls = Math.hypot(gxS, gyS) + 1e-3; ax -= gxS / ls * o * 4.5; ay -= gyS / ls * o * 4.5;   /* nahe am Rand nach aussen, so kreisen sie um die Kontur */
        }
      }
      let vx = s.vx[i] + ax * dt, vy = s.vy[i] + ay * dt, sp = Math.hypot(vx, vy);
      const vmax = K.vmax * (0.85 + 0.3 * H(i, sim.sd + 5)), vmin = K.vmin;
      if (sp > vmax) { vx *= vmax / sp; vy *= vmax / sp; } else if (sp < vmin) { if (sp < 1e-6) { vx = vmin; vy = 0; } else { vx *= vmin / sp; vy *= vmin / sp; } }
      let x = px + vx * dt, y = py + vy * dt;
      if (x < SWX0) x += W; else if (x >= SWX0 + W) x -= W;
      if (y < -0.06) y += 1.12; else if (y >= 1.06) y -= 1.12;
      nx[i] = x; ny[i] = y; nvx[i] = vx; nvy[i] = vy;
    }
    s.x.set(nx); s.y.set(ny); s.vx.set(nvx); s.vy.set(nvy);
  }
  /* Zustand zu Schritt s in sim.A (Schritt s) und sim.B (Schritt s + 1) bereitstellen */
  function swarmSeek(sim, s) {
    if (s === sim.aStep) return;
    if (s === sim.aStep + 1) { sim.A = sim.B; sim.aStep = s; sim.B = copyState(sim.A); stepState(sim, sim.B, s); return; }
    const k = Math.min(Math.floor(s / SW_SEC), sim.snaps.length - 1), base = k * SW_SEC;
    if (s < sim.aStep || base > sim.aStep) { sim.A = copyState(sim.snaps[k]); sim.aStep = base; }   /* rueckwaerts oder weit vor: vom Zwischenstand */
    while (sim.aStep < s) {
      stepState(sim, sim.A, sim.aStep); sim.aStep++;
      if (sim.aStep % SW_SEC === 0 && !sim.snaps[sim.aStep / SW_SEC]) sim.snaps[sim.aStep / SW_SEC] = copyState(sim.A);
    }
    sim.B = copyState(sim.A); stepState(sim, sim.B, sim.aStep);
  }
  const swarmTime = t => { t = Math.max(0, t); return t <= SW_HORIZON ? t : SW_LOOP + ((t - SW_LOOP) % SW_LOOP); };
  /* Orte und Fluggeschwindigkeiten zur Zeit t: Float64Array [x (in Hoehen), y, vx, vy] je Figur */
  function swarmAt(sim, t) {
    const tf = swarmTime(t) * 30, s = Math.floor(tf), fr = tf - s, n = sim.n, out = new Float64Array(n * 4);
    swarmSeek(sim, s);
    const A = sim.A, B = sim.B, W = sim.asp + 0.12;
    for (let i = 0; i < n; i++) {
      let dx = B.x[i] - A.x[i], dy = B.y[i] - A.y[i];
      if (dx > W / 2) dx -= W; else if (dx < -W / 2) dx += W; if (dy > 0.56) dy -= 1.12; else if (dy < -0.56) dy += 1.12;
      out[i * 4] = A.x[i] + dx * fr; out[i * 4 + 1] = A.y[i] + dy * fr; out[i * 4 + 2] = A.vx[i]; out[i * 4 + 3] = A.vy[i];
    }
    return out;
  }

  /* ---------- Mindestgroesse nach Stil: Zellen, die kleiner sind als eine Stilzelle, verschwinden im Stil ---------- */
  function cellPx(style, k) {
    if (!style) return 0;
    const m = style.mode, kk = k || 1;
    if (m === 'halftone') return (style.ht && style.ht.cell || 8) * kk;
    if (m === 'ascii') return (style.ascii && style.ascii.cell || 10) * kk;
    if (m === 'mosaic') return (style.mosaic && style.mosaic.cell || 10) * kk;
    if (m === 'shapes') return (style.shapes && style.shapes.cell || 14) * kk;
    if (m === 'contour') return (style.contour && style.contour.cell || 5) * kk;
    if (m === 'sep') return (style.sep && style.sep.cell || 8) * kk;
    if (m === 'raster' || m === 'ed') return Math.max(1, Math.round(style.px || 1)) * kk;
    return 0;
  }

  /* ---------- Sprites des Schwarms (7 x 5 Bildpunkte) ---------- */
  const SPR = {
    falter: [['.X...X.', 'XXX.XXX', 'XXXXXXX', '.XX.XX.', '..X.X..'], ['.......', 'XX.X.XX', 'XXXXXXX', '.XX.XX.', '.......'], ['...X...', '..XXX..', '..XXX..', '..XXX..', '...X...'], ['.......', 'XX.X.XX', 'XXXXXXX', '.XX.XX.', '.......']],
    vogel: [['X.....X', 'XX...XX', '.XX.XX.', '..XXX..', '...X...'], ['.......', 'XXX.XXX', '..XXX..', '...X...', '.......'], ['...X...', '..XXX..', '.XXXXX.', 'XX...XX', 'X.....X']],
    punkt: [['.X.', 'XXX', '.X.'], ['...', '.X.', '...']]
  };
  const SPR_CELLS = {};
  Object.keys(SPR).forEach(k => { SPR_CELLS[k] = SPR[k].map(f => { const o = []; f.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] === 'X') o.push([x - (row.length - 1) / 2, y - (f.length - 1) / 2]); }); return o; }); });

  /* ---------- Darstellung ---------- */
  const rgba = (c, a) => 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a.toFixed(3) + ')';
  const hexRgb = h => { const n = parseInt(String(h).replace('#', ''), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const RAIN_COL = [212, 226, 242], SNOW_COL = [255, 255, 255];
  function drawFall(ctx, W, Hh, k, res, P, cell) {
    const d = res.d, nb = 3, buckets = [[], [], []];
    for (let i = 0; i < d.length; i += 6) buckets[Math.min(nb - 1, Math.floor((d[i + 5] - 0.4) / 0.6 * nb))].push(i);
    const rain = P.kind === 'rain';
    ctx.lineCap = 'round';
    buckets.forEach((b, bi) => {
      if (!b.length) return;
      const zm = 0.4 + 0.6 * (bi + 0.5) / nb;
      if (rain) {
        const wpx = Math.max(1.25 * k * (0.55 + 0.9 * zm), 0.3 * cell * (0.45 + zm));
        ctx.lineWidth = wpx; ctx.strokeStyle = rgba(RAIN_COL, Math.min(1, P.alpha * (0.35 + 0.65 * zm) * 1.0)); ctx.beginPath();
        b.forEach(i => { ctx.moveTo(d[i + 2] * W, d[i + 3] * Hh); ctx.lineTo(d[i] * W, d[i + 1] * Hh); });
        ctx.stroke();
      } else {
        const r = Math.max(P.size * Hh * (0.5 + 0.9 * zm), 0.46 * cell * (0.5 + 0.5 * zm), 1.1 * k);
        if (P.kind === 'mote') { b.forEach(i => { ctx.fillStyle = rgba(SNOW_COL, Math.min(1, d[i + 4])); ctx.beginPath(); ctx.arc(d[i] * W, d[i + 1] * Hh, r, 0, 6.2832); ctx.fill(); }); return; }
        ctx.fillStyle = rgba(SNOW_COL, Math.min(1, P.alpha * (0.55 + 0.45 * zm))); ctx.beginPath();
        b.forEach(i => { const x = d[i] * W, y = d[i + 1] * Hh; ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.2832); });
        ctx.fill();
      }
    });
    if (rain && res.s.length) {
      const s = res.s, wpx = Math.max(1.4 * k, 0.28 * cell);
      ctx.fillStyle = rgba(RAIN_COL, 0.9);
      for (let i = 0; i < s.length; i += 4) {
        const a = s[i + 2], r = (0.005 + 0.013 * a) * Hh, x = s[i] * W, y = s[i + 1] * Hh, al = s[i + 3] * (1 - a);
        ctx.fillStyle = rgba(RAIN_COL, Math.min(1, al * 1.6));
        for (let j = -1; j <= 1; j++) { const px = x + j * r * 1.1, py = y - r * 2.4 * a * (1 - a) * 2 * (1 - 0.35 * Math.abs(j)); ctx.fillRect(px - wpx / 2, py - wpx / 2, wpx, wpx); }
      }
    }
  }
  function drawSnowLayer(ctx, W, Hh, ob, prof, g, cell) {
    const n = ob.cols, cw = W / n;
    ctx.fillStyle = 'rgba(255,255,255,0.97)'; ctx.beginPath(); let open = false;
    for (let c = 0; c < n; c++) {
      const tp = ob.top[c];
      if (tp > 5 || prof[c] * g < 0.0015) { if (open) { ctx.lineTo(c * cw, ob.top[c - 1] * Hh + 2); ctx.closePath(); open = false; } continue; }
      const yt = (tp - prof[c] * g) * Hh;
      if (!open) { ctx.moveTo(c * cw, tp * Hh + 2); open = true; }
      ctx.lineTo(c * cw, yt); ctx.lineTo((c + 1) * cw, yt);
    }
    if (open) { ctx.lineTo(n * cw, ob.top[n - 1] * Hh + 2); ctx.closePath(); }
    ctx.fill();
  }
  function drawSwarm(ctx, W, Hh, k, asp, pos, n, kind, colorHex, t, cell) {
    const frames = SPR_CELLS[kind] || SPR_CELLS.falter, K = KIND[kind] || KIND.falter, rgb = hexRgb(colorHex);
    const p = Math.max(3, Math.round(Hh * 0.007), Math.ceil(cell * 0.5)) * (kind === 'punkt' ? 1.4 : 1), lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
    const outl = lum > 0.5 ? 'rgb(20,18,16)' : 'rgb(239,234,224)', rects = [];
    for (let i = 0; i < n; i++) {
      const px = pos[i * 4] / asp * W, py = pos[i * 4 + 1] * Hh; if (px < -p * 5 || py < -p * 5 || px > W + p * 5 || py > Hh + p * 5) continue;
      const fi = Math.floor(t * K.flap * (0.85 + 0.3 * H(i, 55)) + H(i, 56) * 8) % frames.length, cells = frames[(fi + frames.length) % frames.length];
      const ox = Math.round(px / p) * p, oy = Math.round(py / p) * p;
      for (let c = 0; c < cells.length; c++) rects.push(ox + cells[c][0] * p, oy + cells[c][1] * p);
    }
    ctx.fillStyle = outl; ctx.beginPath();
    for (let i = 0; i < rects.length; i += 2) { const x = rects[i], y = rects[i + 1]; ctx.rect(x - p * 1.5, y - p * 0.5, p * 3, p); ctx.rect(x - p * 0.5, y - p * 1.5, p, p * 3); }
    ctx.fill();
    ctx.fillStyle = rgba(rgb, 1); ctx.beginPath();
    for (let i = 0; i < rects.length; i += 2) ctx.rect(rects[i] - p / 2, rects[i + 1] - p / 2, p, p);
    ctx.fill();
  }

  /* ---------- GPU: Nebel, Teilchen-Ebene und Blitz in einem Pass ---------- */
  const SH = root.DotShaders;
  if (SH && SH._H) {
    SH.wx_mix = SH._H + `
uniform sampler2D uTex, uPart;
uniform float uFog, uFlash, uAsp, uHasPart;
uniform vec2 uOff;
float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hh(i), hh(i + vec2(1., 0.)), f.x), mix(hh(i + vec2(0., 1.)), hh(i + vec2(1., 1.)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * vn(p); p = p * 2.03 + vec2(17.3, 9.1); a *= .5; } return s; }
void main(){
  vec3 c = texture(uTex, vUv).rgb;
  if (uFog > 0.) {
    vec2 p = vec2(vUv.x * uAsp, 1. - vUv.y);
    float n = fbm(p * 1.7 + uOff) * .65 + fbm(p * 3.1 - uOff * 1.7 + 5.) * .35;
    float d = smoothstep(.28, .78, n);
    float low = .55 + .45 * (1. - vUv.y);
    float amt = clamp(uFog * (.3 + .7 * d) * low * 1.35, 0., .94);
    c = mix(c, vec3(.84, .87, .9), amt);
  }
  if (uHasPart > .5) { vec4 q = texture(uPart, vUv); c = mix(c, q.rgb, q.a); }
  if (uFlash > 0.) c = mix(c, vec3(1., 1., 1.), clamp(uFlash * .62, 0., 1.));
  o = vec4(c, 1.);
}`;
  }

  /* Hindernis-Tabelle aus der Maske (GPU-Maske klein auslesen); nur bei Aenderung neu */
  let WM = null;
  const idOf = (() => { const m = new WeakMap(); let n = 0; return o => { if (!o || typeof o !== 'object') return 0; if (!m.has(o)) m.set(o, ++n); return m.get(o); }; })();
  function getObstacle(eng, R, g, src) {
    if (!src || src === 'none' || !eng.maskRT || !eng.maskAvail) return null;
    const spec = { src, inv: false, soft: 0 };
    if (!eng.maskAvail(spec, R)) return null;
    const z = (R.zones || []).find(q => q.id === src), mt = eng.maskTex(R, src), gw = 160, gh = Math.max(24, Math.min(200, Math.round(gw * g.H / g.W)));
    const key = [src, z ? JSON.stringify(z) : '', JSON.stringify(R.frame || {}), mt ? idOf(mt.src || mt) + ':' + (mt.ver || 0) + ':' + (mt.w || 0) : '', gw, gh, R.src ? (R.src.kind + (R.src.name || '')) : ''].join('|');
    eng._wxOb = eng._wxOb || { list: [] };
    const hit = eng._wxOb.list.find(e => e.key === key); if (hit) return hit.ob;
    const rt = eng.maskRT(R, spec, gw, gh, (g.k || 1) * gw / g.W, s => 'wxo' + s); if (!rt) return null;
    const px = eng.read(rt), m = new Uint8Array(gw * gh);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) m[y * gw + x] = px[((gh - 1 - y) * gw + x) * 4] > 127 ? 1 : 0;
    const ob = obstacleFromMask(m, gw, gh, key);
    eng._wxOb.list.unshift({ key, ob }); eng._wxOb.list.length = Math.min(eng._wxOb.list.length, 4);
    return ob;
  }
  /* Teilchen fuer eine Wetter-Art aus dem Datensatz bauen */
  const partOf = (kind, p, sd) => Object.assign({ kind, sd, alpha: kind === 'rain' ? p.alpha : (p.mote ? 0.75 : 0.95) }, p);
  let SIM = null;
  function stage(eng, img, g, o) {
    const R = g && g.R, DW = root.DotWeather; if (!R || !R.weather || !DW || !DF || typeof document === 'undefined') return null;
    const Wx = DW.ensure(R.weather), P = DW.params(Wx), sw = Wx.swarm, wantSw = !!(sw.on && sw.dens > 0);
    if (!P.rain && !P.snow && !P.fog && !P.flash && !wantSw) return null;
    const W = g.W, Hh = g.H, k = g.k || 1, asp = W / Hh, t = g.time || 0, cell = cellPx(R.style, k);
    const exC = {}, F = (x, y, tt) => { const key = Math.round(tt * 1000); let ex = exC[key]; if (!ex) ex = exC[key] = DF.extraAt(R, tt); return DF.fieldAt(R.forces, x, y, tt, { aspect: asp, extra: ex }); };
    const fallers = [];
    if (P.rain) fallers.push(partOf('rain', P.rain, P.seed)); if (P.snow) fallers.push(partOf(P.snow.mote ? 'mote' : 'snow', P.snow, P.seed));
    let cv = eng._wxCv; if (!cv) cv = eng._wxCv = document.createElement('canvas');
    if (cv.width !== W || cv.height !== Hh) { cv.width = W; cv.height = Hh; }
    const ctx = cv.getContext('2d'); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, Hh);
    let drawn = false;
    if (fallers.length) {
      const ob = getObstacle(eng, R, g, Wx.obst), drs = {};
      fallers.forEach(Q => {
        let snow = null, obq = null;
        if (Q.kind === 'snow' && ob && Q.accum) {
          eng._wxSnow = eng._wxSnow || {}; const sk = ob.key + '|' + P.seed + '|' + P.s.toFixed(3) + '|' + asp.toFixed(3);
          if (eng._wxSnow.key !== sk) eng._wxSnow = { key: sk, prof: snowProfile(ob, P.seed, P.s, asp) };
          snow = { prof: eng._wxSnow.prof, g: snowG(t, P.s) }; obq = ob;
        } else if (Q.kind === 'rain' && ob) obq = ob;
        const vel = Q.kind === 'rain' ? 1.6 : Q.kind === 'mote' ? 0.9 : 1.0;
        const dr = drs[vel] || (drs[vel] = driftField(F, asp, t, vel));
        const res = fall(Q, t, asp, dr, obq, snow);
        if (snow) drawSnowLayer(ctx, W, Hh, ob, snow.prof, snow.g, cell);
        drawFall(ctx, W, Hh, k, res, Q, cell);
      });
      drawn = true;
    }
    if (wantSw) {
      const sob = getObstacle(eng, R, g, sw.obst), n = DW.swarmCount(sw);
      const key = [n, sw.kind, Wx.mode, sob ? sob.key : '', asp.toFixed(3), P.seed, JSON.stringify(R.forces), R.imp ? JSON.stringify(R.imp) : ''].join('|');
      if (!SIM || SIM.key !== key || SIM.eng !== eng) { SIM = swarmNew({ n, kind: sw.kind, mode: Wx.mode, sd: Wx.seed }, asp, sob, F, key); SIM.eng = eng; }
      SIM.F = F;
      drawSwarm(ctx, W, Hh, k, asp, swarmAt(SIM, t), SIM.n, sw.kind, sw.color, t, cell); drawn = true;
    }
    const part = drawn ? eng.overlayTex(cv, 'wxTex') : null;
    const out = eng.rt(g.T('wxo'), W, Hh), fl = P.flash ? DW.flashAt(P.seed, t, P.s) : 0;
    const off = [P.fog ? P.fog.speed * t : 0, P.fog ? 0.4 * Math.sin(t * 0.21) * 0.1 + 0.02 * t * P.fog.speed : 0];
    eng.pass('wx_mix', out, { uTex: img, uPart: part, uHasPart: part ? 1 : 0, uFog: P.fog ? Math.min(1, P.fog.dens) : 0, uFlash: fl, uAsp: asp, uOff: off });
    return out;
  }

  const API = { LAGS, GX, GY, M0, driftField, wrapX, obstacleFromMask, topAt, snowProfile, snowG, fall, KIND, SW_STEP, SW_SEC, SW_HORIZON, SW_LOOP, swarmField, swarmNew, swarmAt, swarmTime, cellPx, SPR, stage, getObstacle };
  root.DotParticles = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : this);
