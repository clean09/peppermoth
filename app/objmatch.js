'use strict';
/* DOT LAB - Stufe 8 B2: Angleichen (window.DotObjMatch).
   Das Objekt wird an den Untergrund angepasst, auf dem es liegt: Helligkeit, Kontrast, Saettigung, Farbtemperatur und Farbton der Ebene
   (die vorhandenen Felder exp, con, sat, temp, hue der Ebene) werden so gesetzt, dass Mittel und Streuung des Objekts in Lab dem Untergrund unter der Form
   entsprechen (Reinhard-artig, aber ueber die normalen Ebenen-Regler statt ueber eingebrannte Pixel: danach alles weiter aenderbar).
   Untergrund = das gerechnete Bild ohne dieses Objekt (Projekt, Stil, Effekte, darunterliegende Objekte), nur innerhalb der Form des Objekts.
   Objekt = die Ebene vor ihrem eigenen Look, in der Ebenen-Rechnung des Shaders (grade() spiegelt sie auf der CPU).
   Teil 1 (rein, per Node testbar): Lab, Statistik, grade, solve. Teil 2 (Browser): Stichprobe ueber die Engine, Anwenden mit einem Verlaufseintrag. */
(function (root) {
  /* i18n-done */
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B3: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lin = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const fl = t => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);

  /* ---------- Teil 1 ---------- */
  // sRGB (0..1) -> Lab (D65)
  function lab(r, g, b) {
    const R = lin(r), G = lin(g), B = lin(b);
    const x = (0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / 0.95047, y = 0.2126729 * R + 0.7151522 * G + 0.072175 * B, z = (0.0193339 * R + 0.119192 * G + 0.9503041 * B) / 1.08883;
    const fx = fl(x), fy = fl(y), fz = fl(z);
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
  }
  // Spiegel der Ebenen-Rechnung im Shader (shaders3.js, Abschnitt "grading"): Belichtung, Kontrast um 0,5, Saettigung, Farbton (YIQ), Temperatur
  function hueRot(c, h) {
    const Y = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2], I = 0.596 * c[0] - 0.274 * c[1] - 0.322 * c[2], Q = 0.211 * c[0] - 0.523 * c[1] + 0.312 * c[2];
    const cs = Math.cos(h), sn = Math.sin(h), I2 = cs * I - sn * Q, Q2 = sn * I + cs * Q;
    return [Y + 0.956 * I2 + 0.621 * Q2, Y - 0.272 * I2 - 0.647 * Q2, Y - 1.106 * I2 + 1.703 * Q2];
  }
  function grade(c, p) {
    const f = Math.pow(2, p.exp), cf = Math.pow(2, p.con / 50);
    let r = c[0] * f, g = c[1] * f, b = c[2] * f;
    r = (r - 0.5) * cf + 0.5; g = (g - 0.5) * cf + 0.5; b = (b - 0.5) * cf + 0.5;
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    r = l + (r - l) * p.sat; g = l + (g - l) * p.sat; b = l + (b - l) * p.sat;
    if (Math.abs(p.hue) > 1e-6) { const v = hueRot([r, g, b], p.hue * Math.PI / 180); r = v[0]; g = v[1]; b = v[2]; }
    const t = p.temp / 100 * 0.12;
    return [clamp(r + t, 0, 1), clamp(g, 0, 1), clamp(b - t, 0, 1)];
  }
  // Statistik in Lab: Mittel und Streuung der Helligkeit, Mittel von a und b, mittlere Buntheit. px = Array von [r,g,b,w] (0..1, w = Gewicht)
  function stats(px) {
    let n = 0, L = 0, a = 0, b = 0, C = 0;
    const labs = px.map(p => { const q = lab(p[0], p[1], p[2]); n += p[3]; L += q[0] * p[3]; a += q[1] * p[3]; b += q[2] * p[3]; C += Math.hypot(q[1], q[2]) * p[3]; return q; });
    if (n <= 0) return null;
    L /= n; a /= n; b /= n; C /= n;
    let v = 0; labs.forEach((q, i) => { v += (q[0] - L) * (q[0] - L) * px[i][3]; });
    return { n, L, Ls: Math.sqrt(v / n), a, b, C };
  }
  const gradeAll = (px, p) => px.map(q => { const c = grade(q, p); return [c[0], c[1], c[2], q[3]]; });
  const NEUTRAL = { exp: 0, con: 0, sat: 1, hue: 0, temp: 0 };
  const LIMITS = { exp: [-3, 3], con: [-100, 100], sat: [0, 2.5], hue: [-180, 180], temp: [-100, 100] };
  // Ziel: stats des Untergrunds. Newton je Regler (numerische Ableitung) in fester Reihenfolge, drei Runden.
  function solve(objPx, target, start) {
    const p = Object.assign({}, NEUTRAL, start || {});
    const steps = [
      ['exp', s => s.L, 0.15, 0.8, 1], ['con', s => s.Ls, 4, 0.7, 25], ['temp', s => s.b, 4, 0.8, 35], ['hue', s => Math.atan2(s.b, s.a), 4, 0.7, 20], ['sat', s => s.C, 0.06, 0.8, 0.5], ['exp', s => s.L, 0.15, 0.8, 0.6]
    ];
    const tv = { exp: target.L, con: target.Ls, sat: target.C, temp: target.b, hue: Math.atan2(target.b, target.a) };
    for (let round = 0; round < 5; round++) {
      steps.forEach(([k, get, d, damp, trust]) => {
        const f0 = get(stats(gradeAll(objPx, p))), q = Object.assign({}, p); q[k] += d;
        const f1 = get(stats(gradeAll(objPx, q))), slope = (f1 - f0) / d;
        if (Math.abs(slope) < 1e-6) return;
        let diff = tv[k] - f0; if (k === 'hue') diff = Math.atan2(Math.sin(diff), Math.cos(diff));   // Winkel: kuerzester Weg
        const step = clamp(diff / slope * damp, -trust, trust);
        p[k] = clamp(p[k] + step, LIMITS[k][0], LIMITS[k][1]);
        if (k === 'hue') p[k] = clamp(p[k], -60, 60);
      });
    }
    const r = { exp: +p.exp.toFixed(2), con: Math.round(p.con), sat: +p.sat.toFixed(2), hue: Math.round(p.hue), temp: Math.round(p.temp) };
    return { params: r, before: stats(gradeAll(objPx, start || NEUTRAL)), after: stats(gradeAll(objPx, r)), target };
  }
  // gleichmaessige Stichprobe (hoechstens max Punkte) aus RGBA-Bytes; w = Alpha des Punkts (nur Alpha > 0,5 zaehlt)
  function sample(rgba, mask, max) {
    const n = rgba.length / 4, step = Math.max(1, Math.floor(n / (max || 4000))), out = [];
    for (let i = 0; i < n; i += step) { const a = mask ? mask[i * 4 + 3] / 255 : 1; if (a > 0.5) out.push([rgba[i * 4] / 255, rgba[i * 4 + 1] / 255, rgba[i * 4 + 2] / 255, 1]); }
    return out;
  }
  const API = { lab, grade, hueRot, stats, gradeAll, solve, sample, NEUTRAL, LIMITS };

  /* ---------- Teil 2: Browser ---------- */
  let H = null;
  const DE = root.DotEngine && root.DotEngine.prototype;
  if (DE && DE.objRender) {
    // Objekt allein (Farbe + Alpha) ohne eigene Ebenen-Regler, auf Groesse W x H wie das Bild; Rueckgabe RGBA-Bytes
    DE.objSample = function (R, L, base, W, H2, k) {
      const tx = this.LT[L.uid]; if (!tx || !tx.t[0]) return null;
      const Lc = Object.assign({}, L, { exp: 0, con: 0, sat: 1, hue: 0, temp: 0, invert: false, duo: 0, opacity: 1 });
      const A = this.rt('ang_A', W, H2);
      this.pass('layer', A, this.layerUni(R, Lc, tx, base, W, H2, k, 'top', 1));
      return this.read(A);
    };
  }
  const fmt = v => String(v).replace('.', globalThis.I18n.decimal);
  function run(uid) {
    if (!H) return false;
    const S = H.S(); uid = uid == null ? (S.edit ? S.edit.uid : H.sel()) : uid;
    const L = (S.layers || []).find(l => l.uid === uid);
    if (!L || L.role === 'bg') { H.toast(tr('Zum Angleichen ein Objekt wählen.'), true); return false; }
    try {
      const R = H.resolve(), ref = H.ref(), k = Math.min(1, 220 / Math.max(ref[0], ref[1]));
      const Rg = Object.assign({}, R, { layers: R.layers.map(l => (l.uid === uid ? Object.assign({}, l, { on: false }) : l)) });
      const res = H.render(k, Rg), W = res.W, Hh = res.H;
      const ground = H.eng.read(res.out), Rl = R.layers.find(l => l.uid === uid) || L;
      const obj = H.eng.objSample(R, Rl, res.out, W, Hh, W / ref[0]);
      if (!obj) { H.toast(tr('Das Bild des Objekts fehlt.'), true); return false; }
      const gPx = sample(ground, obj, 4000), oPx = sample(obj, obj, 4000);
      if (oPx.length < 20) { H.toast(tr('Das Objekt ist im Bild kaum sichtbar, nichts zum Angleichen.'), true); return false; }
      const target = stats(gPx), cur = { exp: 0, con: 0, sat: 1, hue: 0, temp: 0 };
      const r = solve(oPx, target, cur);
      H.snap();
      Object.assign(L, r.params);
      H.invalidate(); H.snap(); H.refresh(['media']);
      H.toast(tr('„{name}“ angeglichen: Belichtung {exp} EV, Kontrast {con}, Sättigung {sat}, Temperatur {temp}. Die Regler unter „Farbe & Look“ ändern es weiter.', { name: L.name, exp: fmt(r.params.exp), con: r.params.con, sat: fmt(r.params.sat), temp: r.params.temp }));
      return r;
    } catch (e) { console.error(e); H.toast(tr('Angleichen fehlgeschlagen: {msg}', { msg: e.message }), true); return false; } finally { if (H.done) H.done(); }
  }
  API.init = hooks => { H = hooks; };
  API.run = run;
  root.DotObjMatch = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : this);
