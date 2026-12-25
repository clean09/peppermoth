'use strict';
/* mixn.js - Stufe 13 F2: Mischlogik fuer drei oder vier Looks (global: DotMixN).
   Rein, ohne DOM und GL, per Node testbar. Ergaenzt mixer.js (zwei Looks, S.mix.look/amt), ersetzt es nicht.

   Zustand (optional, S.mix.n; fehlt = aus):
     { on, shape: 'tri' | 'quad', looks: [id, ...], w: [gewicht, ...] }
     looks   Kennung je Ecke ('look:12' wie bei S.mix.look); '' = der aktuelle Stil des Studios
     w       Mischgewichte je Ecke, >= 0, Summe 1 (die Wahrheit; der Punkt im Feld wird daraus abgeleitet)
   Ecken: tri = oben, links unten, rechts unten (Raum 0..1, y nach unten); quad = links oben, rechts oben, rechts unten, links unten.
   Gewichte aus dem Punkt: tri baryzentrisch, quad bilinear. Ausserhalb der Form wird der Punkt auf den naechsten Formpunkt gesetzt.

   Rendern: heute mischt resolve0 (app.js) zwei Zustaende ueber R.xfade = { amt, from } (stylefade.js, Shader n_mix, amt = Anteil des Zustands, der xfade traegt).
   Mehrere Looks gehen ueber verschachtelte xfade: chain(items) liefert je Schritt den Anteil amt = w / (Summe bisher), so dass
   ((S1 * (1-t2) + S2 * t2) * (1-t3) + S3 * t3) ... genau das gewichtete Mittel ergibt (getestet). */
(function (root) {
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const EPS = 1e-9, DROP = 0.002;      // unter DROP Gewicht wird eine Ecke nicht gerechnet (spart einen Durchlauf)
  const SHAPES = {
    tri: { n: 3, verts: [[0.5, 0], [0, 1], [1, 1]], names: ['A', 'B', 'C'] },
    quad: { n: 4, verts: [[0, 0], [1, 0], [1, 1], [0, 1]], names: ['A', 'B', 'C', 'D'] }
  };
  const shapeOf = s => SHAPES[s] || SHAPES.tri;
  const num = (v, d) => (Number.isFinite(+v) && v !== null && v !== '' ? +v : d);

  /* ---------- Gewichte ---------- */
  // Gewichte >= 0, Summe 1. Unbrauchbar (leer, alles 0) -> erste Ecke 1. n Eintraege.
  function normalize(w, n) {
    const out = []; let s = 0;
    for (let i = 0; i < n; i++) { const v = Math.max(0, num(w && w[i], 0)); out.push(v); s += v; }
    if (s < EPS) { out.fill(0); out[0] = 1; return out; }
    for (let i = 0; i < n; i++) out[i] /= s;
    return out;
  }
  // Gewicht i auf v setzen, die uebrigen im Verhaeltnis mitnehmen (Summe bleibt 1)
  function setWeight(w, i, v) {
    const n = w.length; v = clamp(num(v, 0), 0, 1);
    let rest = 0; for (let k = 0; k < n; k++) if (k !== i) rest += w[k];
    const out = new Array(n);
    for (let k = 0; k < n; k++) out[k] = k === i ? v : rest < EPS ? (n > 1 ? (1 - v) / (n - 1) : 0) : w[k] * (1 - v) / rest;
    return normalize(out, n);
  }

  /* ---------- Punkt <-> Gewichte ---------- */
  // naechster Punkt im Dreieck a,b,c (Ericson, Real-Time Collision Detection)
  function closestInTri(p, a, b, c) {
    const sub = (u, v) => [u[0] - v[0], u[1] - v[1]], dot = (u, v) => u[0] * v[0] + u[1] * v[1];
    const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
    if (d1 <= 0 && d2 <= 0) return a.slice();
    const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
    if (d3 >= 0 && d4 <= d3) return b.slice();
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return [a[0] + v * ab[0], a[1] + v * ab[1]]; }
    const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
    if (d6 >= 0 && d5 <= d6) return c.slice();
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return [a[0] + w * ac[0], a[1] + w * ac[1]]; }
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return [b[0] + w * (c[0] - b[0]), b[1] + w * (c[1] - b[1])]; }
    return p.slice();
  }
  // Punkt auf die Form begrenzen
  function clampPoint(shape, p) {
    if (shape === 'quad') return [clamp(p[0], 0, 1), clamp(p[1], 0, 1)];
    const V = SHAPES.tri.verts; return closestInTri(p, V[0], V[1], V[2]);
  }
  function weightsAt(shape, p) {
    const q = clampPoint(shape, p);
    if (shape === 'quad') { const u = q[0], v = q[1]; return normalize([(1 - u) * (1 - v), u * (1 - v), u * v, (1 - u) * v], 4); }
    const V = SHAPES.tri.verts, x = q[0], y = q[1];
    const den = (V[1][1] - V[2][1]) * (V[0][0] - V[2][0]) + (V[2][0] - V[1][0]) * (V[0][1] - V[2][1]);
    const l0 = ((V[1][1] - V[2][1]) * (x - V[2][0]) + (V[2][0] - V[1][0]) * (y - V[2][1])) / den;
    const l1 = ((V[2][1] - V[0][1]) * (x - V[2][0]) + (V[0][0] - V[2][0]) * (y - V[2][1])) / den;
    return normalize([l0, l1, 1 - l0 - l1], 3);
  }
  // Punkt zu gegebenen Gewichten (tri exakt; quad: naechster bilinearer Punkt, die Gewichte koennen dann leicht abweichen)
  function pointOf(shape, w) {
    if (shape === 'quad') { const k = normalize(w, 4); return [k[1] + k[2], k[2] + k[3]]; }
    const V = SHAPES.tri.verts, k = normalize(w, 3);
    return [k[0] * V[0][0] + k[1] * V[1][0] + k[2] * V[2][0], k[0] * V[0][1] + k[1] * V[1][1] + k[2] * V[2][1]];
  }
  const centerOf = shape => (shape === 'quad' ? [0.5, 0.5] : pointOf('tri', [1 / 3, 1 / 3, 1 / 3]));
  // magnetisch: nahe an einer Ecke oder der Mitte (Abstand im Raum 0..1) rastet der Punkt dort ein
  function snapPoint(shape, p, rCorner, rCenter) {
    const V = shapeOf(shape).verts;
    for (const v of V) if (Math.hypot(p[0] - v[0], p[1] - v[1]) <= rCorner) return v.slice();
    const c = centerOf(shape); if (Math.hypot(p[0] - c[0], p[1] - c[1]) <= rCenter) return c;
    return p;
  }

  /* ---------- Zustand ---------- */
  function defaults(shape) {
    shape = SHAPES[shape] ? shape : 'tri'; const n = SHAPES[shape].n;
    return { on: false, shape, looks: new Array(n).fill(''), w: normalize(new Array(n).fill(1), n) };
  }
  // fehlende oder kaputte Felder auffuellen; gibt immer einen vollstaendigen Zustand zurueck (Eingabe bleibt unberuehrt)
  function sanitize(m) {
    const shape = m && SHAPES[m.shape] ? m.shape : 'tri', n = SHAPES[shape].n, looks = [];
    for (let i = 0; i < n; i++) looks.push(m && typeof m.looks?.[i] === 'string' ? m.looks[i] : '');
    return { on: !!(m && m.on), shape, looks, w: normalize(m && Array.isArray(m.w) ? m.w : new Array(n).fill(1), n) };
  }
  // Form wechseln: Ecken bleiben, neue Ecke bekommt '' und Gewicht 0; ueberzaehlige fallen weg
  function setShape(m, shape) {
    const s = sanitize(m); if (!SHAPES[shape] || shape === s.shape) return s;
    const n = SHAPES[shape].n, looks = s.looks.slice(0, n), w = s.w.slice(0, n);
    while (looks.length < n) { looks.push(''); w.push(0); }
    return { on: s.on, shape, looks, w: normalize(w, n) };
  }
  // Startgewichte beim ersten Einschalten (Stufe 14 M1/M2): der aktuelle Stil traegt, die anderen Looks faerben ihn; gleiche Gewichte machen jedes Bild zur grauen Mitte
  const START = { tri: [0.6, 0.25, 0.15], quad: [0.5, 0.25, 0.15, 0.1] };
  const startWeights = shape => normalize((START[shape] || START.tri).slice(), shapeOf(shape).n);
  // n Kennungen fuer die Ecken: die erste ist der aktuelle Stil (''), die uebrigen verteilen sich ueber die Liste ids (Abstand, nicht die ersten) und lassen die Kennungen in taken aus
  function pickLooks(ids, n, taken) {
    const skip = new Set(taken || []), pool = (ids || []).filter(x => x && !skip.has(x)), out = [''];
    for (let k = 1; k < n; k++) out.push(pool.length ? pool[Math.min(pool.length - 1, Math.floor(((k - 0.5) * pool.length) / n)) % pool.length] : '');
    for (let k = 1; k < n; k++) if (out.indexOf(out[k]) !== k && pool.length >= n) { let j = 0; while (out.indexOf(pool[j]) >= 0) j++; out[k] = pool[j]; }
    return out;
  }
  function swapLook(m, i, id) { const s = sanitize(m); if (i >= 0 && i < s.looks.length) s.looks[i] = String(id || ''); return s; }

  /* ---------- Plan zum Rendern ---------- */
  // { items: [{ id, w }], single } oder null (aus / nur der aktuelle Stil). Gleiche Kennungen werden zusammengelegt, Gewichte unter DROP entfallen,
  // der aktuelle Stil ('') steht vorn (er ist R selbst, kein Tausch noetig). single = Kennung, wenn nur eine Ecke zaehlt ('' = aktuell).
  function plan(m) {
    if (!m || !m.on) return null;
    const s = sanitize(m), acc = new Map();
    s.looks.forEach((id, i) => { if (s.w[i] >= DROP) acc.set(id, (acc.get(id) || 0) + s.w[i]); });
    if (!acc.size) return null;
    let items = Array.from(acc, ([id, w]) => ({ id, w }));
    const tot = items.reduce((a, b) => a + b.w, 0);
    items = items.map(it => ({ id: it.id, w: it.w / tot }));
    items.sort((a, b) => (a.id === '' ? -1 : b.id === '' ? 1 : b.w - a.w));
    if (items.length === 1) return items[0].id === '' ? null : { items, single: items[0].id };
    return { items, single: null };
  }
  // Verschachtelung fuer R.xfade: [{ id, amt }], amt des ersten = null (Basis), danach Anteil des neuen Zustands am bisherigen Ergebnis
  function chain(items) {
    let cum = 0;
    return items.map((it, i) => { cum += it.w; return { id: it.id, amt: i === 0 ? null : it.w / cum }; });
  }
  // Probe fuer Tests und Vorschau: gewichtetes Mittel zweier-zu-zwei gefaltet wie der Renderweg (vals = Zahl je Eintrag)
  function foldMix(items, vals) {
    const ch = chain(items); let acc = vals[0];
    for (let i = 1; i < ch.length; i++) acc = acc * (1 - ch[i].amt) + vals[i] * ch[i].amt;
    return acc;
  }
  // gewichtetes Mittel mehrerer RGBA-Felder (Uint8ClampedArray gleicher Laenge) in dst; w = Gewichte (Summe 1)
  function blendPixels(dst, srcs, w) {
    const n = dst.length;
    for (let i = 0; i < n; i++) { let a = 0; for (let k = 0; k < srcs.length; k++) a += srcs[k][i] * w[k]; dst[i] = a; }
    return dst;
  }
  // Stufe 14 M2: Kontrast der Mischung wie im Renderweg anheben (stylefade.js restoreGain, Drehpunkt = Mittel des Ergebnisses), damit das Feldbild der Buehne gleicht.
  // dst = RGBA des gemischten Bildes (wird veraendert), m = Zustand { looks, w, shape }
  function restorePixels(dst, m) {
    const SF = root.DotStyleFade || (typeof require !== 'undefined' ? require('./stylefade.js') : null), pl = SF ? plan(Object.assign({}, sanitize(m), { on: true })) : null;
    if (!pl || pl.items.length < 2) return dst;
    const g = SF.restoreGain(pl.items.map(i => i.w)); if (g <= 1.001) return dst;
    let s = 0; const n = dst.length / 4;
    for (let i = 0; i < dst.length; i += 4) s += 0.2126 * dst[i] + 0.7152 * dst[i + 1] + 0.0722 * dst[i + 2];
    const p = s / n;
    for (let i = 0; i < dst.length; i += 4) for (let c = 0; c < 3; c++) dst[i + c] = (dst[i + c] - p) * g + p;   // Uint8ClampedArray begrenzt selbst
    return dst;
  }
  const pct = v => Math.round(v * 100);

  const API = { SHAPES, DROP, normalize, setWeight, closestInTri, clampPoint, weightsAt, pointOf, centerOf, snapPoint, defaults, START, startWeights, pickLooks, sanitize, setShape, swapLook, plan, chain, foldMix, blendPixels, restorePixels, pct };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotMixN = API;
})(typeof self !== 'undefined' ? self : this);
