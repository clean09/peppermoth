'use strict';
/* DOT LAB - Stufe 10 D: Reaktionen des Strausses (window.DotReact / globalThis). Rein, ohne DOM und GL, per Node testbar.
   makeflora.js ruft nur auf; hier steht die Rechnung, gezeichnet wird dort.

   1. BLAETTER LOESEN SICH (P5, Kraft -> Biegsam)
      Ablösezeit je Teil (Blütenblatt, Blatt am Stengel) = der ERSTE Zeitpunkt auf einem festen Raster (DT = 1/15 s, ab 0), an dem das Kraftfeld an seinem Ort
      (Ruhelage, mit Hoehenfaktor und einem festen Zufallsfaktor je Teil) eine Schwelle ueberschreitet. Die Suche laeuft inkrementell mit Zwischenspeicher je Modell:
      gleiche Zeit -> gleiche Ablösezeiten, auch nach Sprung vor und zurueck (die Suche beginnt immer bei 0 und geht in gleicher Reihenfolge weiter).
      Obergrenze: hoechstens CAPF * (1 - Halt) aller loesbaren Teile (Halt = F.hold, 0..1; bei Halt >= 0,995 loest sich nichts), damit die Bluete nicht kahl wird.
      Flugbahn ab der Ablösung in festen Schritten (FDT = 1/30 s): Geschwindigkeit aus dem Feld (Windmitnahme), Luftwiderstand, Schwerkraft, seitliches Flattern,
      Drehung (trudeln); sie endet auf der Bodenlinie (Fuss der Vase mit kleiner Streuung je Teil, nie ausserhalb des Bildes) und bleibt dort liegen (die Drehung
      dreht sich in die Waagerechte). Alles ist eine Funktion von (Modell, Kraefte, Zeit): kein Math.random, keine Wanduhr.
   2. FARBE KRIECHT (P5, Farbe -> Biegsam)
      Ein Farbtropfen-Impuls gibt Quelle (Treffstelle), Alter und Lebensdauer. Gerüst = Stengel-Knoten (Linienzug je Stengel), Aeste haengen am Elternstengel,
      die Haupt-Stengel sind am Fuss (in der Vase) verbunden. Abstand je Knoten = kuerzester Weg ab der Quelle (Dijkstra); die Front wandert mit Tempo ab t0 des Impulses
      durch die Stengel in Blaetter und Bluetenblaetter, bleibt stehen und verblasst gegen Ende der Lebensdauer. */
(function (root) {
  let DF = root.DotForces || null;
  if (!DF && typeof require === 'function') { try { DF = require('./forces.js'); } catch (e) { DF = null; } }
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const sstep = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
  const PI = Math.PI;
  const DET = { DT: 1 / 15, FDT: 1 / 30, TMAX: 60, CAPF: 0.6, FLY_MAX: 7, G: 1.1, KW: 0.8, DRAG: 2.8, THR0: 0.35, THR1: 0.9, STEADY: 3.6, LAND_BLEND: 0.25 };
  const hs = (i, sd) => (DF ? DF.hash(i, sd) : 0.5);

  /* ---------- 1. Ablösen ---------- */
  const DETS = new WeakMap();
  /* loesbare Teile eines Modells: Bluetenblaetter und Blaetter an Stengeln (keine Grundblaetter) */
  function candidates(m) {
    const c = [], fy = m.foot.y, hb = m.Hb || 1;
    m.parts.forEach((o, idx) => {
      if (!(o.part === 'flower' || (o.part === 'leaf' && o.group >= 0)) || o.shape !== 'blade') return;
      const h = clamp((fy - o.y) / hb, 0, 1.2);
      c.push({ o, id: o.id, idx, x: o.x, y: o.y, k: (0.7 + 0.6 * h) * (0.6 + 0.8 * hs(o.id, 101)) / (o.part === 'leaf' ? 1.25 : 1), td: null, fl: null });
    });
    return c;
  }
  /* Zustand des Modells (neu, wenn sich Kraefte, Impulse oder Bildgroesse aendern: sig); FZ = { F, extra, extraAt(s), sig, aspect } */
  function stateOf(m, FZ, W, H) {
    const F = FZ.F || {}, hold = clamp(F.hold == null ? 0.5 : +F.hold, 0, 1);
    const sig = [JSON.stringify([F.on, F.beh, hold, F.items]), FZ.sig == null ? '' : FZ.sig, W, H].join('|');
    let st = DETS.get(m);
    if (st && st.sig === sig) return st;
    const cand = candidates(m), byId = {};
    cand.forEach(c => { byId[c.id] = c; });
    st = { sig, hold, cand, byId, k: 0, nDet: 0, cap: hold >= 0.995 ? 0 : Math.floor(DET.CAPF * (1 - hold) * cand.length + 1e-9) };
    DETS.set(m, st);
    return st;
  }
  const exAt = (FZ, s) => (typeof FZ.extraAt === 'function' ? FZ.extraAt(s) : FZ.extra || []);
  /* Suche bis zur Zeit t fortsetzen */
  function advance(st, m, FZ, W, H, t) {
    if (!DF || st.cap <= 0) return;
    const kmax = Math.min(Math.floor(t / DET.DT + 1e-9), Math.floor(DET.TMAX / DET.DT)), thr0 = DET.THR0 + DET.THR1 * st.hold, asp = W / H;
    for (; st.k <= kmax; st.k++) {
      if (st.nDet >= st.cap) { st.k = kmax + 1; break; }
      const s = st.k * DET.DT, ex = exAt(FZ, s);
      if (!DF.active(FZ.F, ex.length > 0)) continue;
      const opt = { aspect: asp, extra: ex }, hit = [], thr = thr0 * (ex.length ? 1 : DET.STEADY);   /* Dauerkraefte loesen erst bei voller Staerke (Impulse: normale Schwelle) */
      for (let i = 0; i < st.cand.length; i++) {
        const c = st.cand[i]; if (c.td != null) continue;
        const v = DF.fieldAt(FZ.F, c.x / W, c.y / H, s, opt), mag = Math.hypot(v[0], v[1]) * c.k;
        if (mag > thr) hit.push([mag - thr, c]);
      }
      if (!hit.length) continue;
      hit.sort((a, b) => b[0] - a[0] || a[1].id - b[1].id);
      for (let j = 0; j < hit.length && st.nDet < st.cap; j++) { hit[j][1].td = s; st.nDet++; }
    }
  }
  /* Flugbahn eines abgeloesten Teils bis zur Zeit t in festen Schritten fortsetzen (Zwischenspeicher je Teil) */
  function fly(c, m, FZ, W, H, t, famp) {
    const U = m.Hb || 1, asp = W / H, td = c.td;
    if (!c.fl) {
      const hh = clamp((m.foot.y - c.y) / U, 0, 1.3);
      let dx0 = 0;
      if (famp > 0 && DF) { const s0 = td - 0.3 * hh; dx0 = famp * hh * hh * DF.fieldAt(FZ.F, c.x / W, c.y / H, s0, { aspect: asp, extra: exAt(FZ, s0) })[0]; }
      const v0 = DF ? DF.fieldAt(FZ.F, c.x / W, c.y / H, td, { aspect: asp, extra: exAt(FZ, td) }) : [0, 0];
      const bottom = m.vase ? m.vase.bottom : H * 0.95, gy = Math.min(H - 3, bottom + (hs(c.id, 103) - 0.4) * 0.03 * H);
      c.fl = { x: [c.x + dx0], y: [c.y], r: [0], dr: DET.DRAG * (0.7 + 0.6 * hs(c.id, 108)), vx: DET.KW * v0[0] * U / DET.DRAG * (0.2 + 0.5 * hs(c.id, 109)) + (hs(c.id, 110) - 0.5) * 0.25 * U, vy: (hs(c.id, 111) - 0.6) * 0.2 * U, land: -1, gy, ph: hs(c.id, 104) * 2 * PI, spin: (hs(c.id, 105) < 0.5 ? -1 : 1) * (3 + 3 * hs(c.id, 106)), tilt: (hs(c.id, 107) - 0.5) * 0.5 };
      if (c.fl.y[0] >= gy) c.fl.land = 0;
    }
    const f = c.fl, need = Math.min(Math.ceil((t - td) / DET.FDT), Math.ceil(DET.FLY_MAX / DET.FDT));
    let j = f.x.length - 1;
    while (f.land < 0 && j < need) {
      const s = td + j * DET.FDT, tau = j * DET.FDT, v = DF ? DF.fieldAt(FZ.F, f.x[j] / W, f.y[j] / H, s, { aspect: asp, extra: exAt(FZ, s) }) : [0, 0];
      const flut = 0.7 * U * Math.sin(5.2 * tau + f.ph) * Math.exp(-0.4 * tau);
      f.vx += (DET.KW * v[0] * U - f.dr * f.vx + flut) * DET.FDT;
      f.vy += (DET.KW * v[1] * U - f.dr * f.vy + DET.G * U * (0.8 + 0.4 * hs(c.id, 112))) * DET.FDT;
      let nx = f.x[j] + f.vx * DET.FDT, ny = f.y[j] + f.vy * DET.FDT;
      const nr = f.r[j] + f.spin * (1 - 0.5 * Math.min(1, tau / 2)) * DET.FDT;
      j++;
      if (ny >= f.gy || j * DET.FDT >= DET.FLY_MAX) { ny = f.gy; f.land = j; }
      f.x.push(nx); f.y.push(ny); f.r.push(nr);
    }
  }
  /* Haltung eines Teils zur Zeit t: { x, y, rot (zu o.dir addieren), landed } */
  function pose(c, m, FZ, W, H, t, famp) {
    fly(c, m, FZ, W, H, t, famp);
    const f = c.fl, u = Math.max(0, (t - c.td)) / DET.FDT, j = Math.min(Math.floor(u), f.x.length - 1), j1 = Math.min(j + 1, f.x.length - 1), a = f.land >= 0 && j >= f.land ? 0 : u - Math.floor(u);
    const x = f.x[j] + (f.x[j1] - f.x[j]) * a, y = f.y[j] + (f.y[j1] - f.y[j]) * a;
    let rot = f.r[j] + (f.r[j1] - f.r[j]) * a, landed = false;
    if (f.land >= 0 && j >= f.land) {
      landed = true;
      const rl = f.r[f.land], dl = c.o.dir + rl, tgt = Math.round(dl / PI) * PI + f.tilt, b = sstep(0, 1, (t - (c.td + f.land * DET.FDT)) / DET.LAND_BLEND);
      rot = rl + (tgt - dl) * b;
    }
    return { x, y, rot, landed };
  }
  /* Haupteinstieg fuer makeflora.drawOne: Rueckgabe null (nichts moeglich) oder { gone(id) -> bool, pose(id) -> Haltung, ids: [abgeloeste Teile bei t] } */
  function detach(m, FZ, W, H, t, famp) {
    if (!DF || !FZ || !FZ.F) return null;
    const st = stateOf(m, FZ, W, H);
    if (st.cap <= 0) return null;
    advance(st, m, FZ, W, H, t);
    if (!st.nDet) return null;
    const live = st.cand.filter(c => c.td != null && c.td <= t);
    if (!live.length) return null;
    const byId = {}; live.forEach(c => { byId[c.id] = c; });
    return { st, list: live, gone: id => !!byId[id], pose: id => pose(byId[id], m, FZ, W, H, t, famp), count: live.length };
  }
  /* Pruefung / Test: Ablösezeiten (null = bleibt dran) bis zur Zeit t */
  function detachTimes(m, FZ, W, H, t) {
    const st = stateOf(m, FZ, W, H); advance(st, m, FZ, W, H, t);
    return st.cand.map(c => (c.td != null && c.td <= t ? c.td : null));
  }

  /* ---------- 2. Farbe kriecht ---------- */
  const NETS = new WeakMap();
  function netOf(m) {
    let n = NETS.get(m); if (n) return n;
    const nodes = [], off = [], idx = new Map(), edges = [], mainBase = [];
    for (let i = 0; i < m.nStem; i++) {
      const o = m.parts[i]; idx.set(o.id, i); off[i] = nodes.length;
      for (let k = 0; k < o.pts.length; k += 2) nodes.push({ x: o.pts[k], y: o.pts[k + 1], stem: i });
      for (let k = off[i]; k < nodes.length - 1; k++) edges.push([k, k + 1, Math.hypot(nodes[k + 1].x - nodes[k].x, nodes[k + 1].y - nodes[k].y)]);
    }
    const nearest = (x, y, lo, hi) => { let b = lo, bd = 1e30; for (let k = lo; k < hi; k++) { const d = (nodes[k].x - x) ** 2 + (nodes[k].y - y) ** 2; if (d < bd) { bd = d; b = k; } } return [b, Math.sqrt(bd)]; };
    for (let i = 0; i < m.nStem; i++) {
      const o = m.parts[i];
      if (o.parent >= 0 && idx.has(o.parent)) { const pi = idx.get(o.parent), r = nearest(nodes[off[i]].x, nodes[off[i]].y, off[pi], off[pi] + m.parts[pi].pts.length / 2); edges.push([off[i], r[0], r[1] * 0.5]); }
      else mainBase.push(i);
    }
    mainBase.sort((a, b) => nodes[off[a]].x - nodes[off[b]].x);
    for (let q = 0; q + 1 < mainBase.length; q++) { const a = off[mainBase[q]], b = off[mainBase[q + 1]]; edges.push([a, b, Math.hypot(nodes[a].x - nodes[b].x, nodes[a].y - nodes[b].y)]); }
    const adj = nodes.map(() => []); edges.forEach(e => { adj[e[0]].push([e[1], e[2]]); adj[e[1]].push([e[0], e[2]]); });
    const anchor = {};
    m.parts.forEach((o, i) => {
      if (i < m.nStem) return;
      const x = o.shape === 'line' ? o.pts[0] : o.x, y = o.shape === 'line' ? o.pts[1] : o.y, r = nearest(x, y, 0, nodes.length);
      anchor[o.id] = { node: r[0], e: r[1] };
    });
    n = { nodes, off, adj, anchor, mainBase, dists: new Map() };
    NETS.set(m, n);
    return n;
  }
  function distFrom(net, src) {
    let r = net.dists.get(src); if (r) return r;
    const N = net.nodes.length, d = new Float64Array(N).fill(1e30), done = new Uint8Array(N); d[src] = 0;
    for (let it = 0; it < N; it++) {
      let b = -1, bd = 1e30; for (let k = 0; k < N; k++) if (!done[k] && d[k] < bd) { bd = d[k]; b = k; }
      if (b < 0) break; done[b] = 1;
      net.adj[b].forEach(e => { if (d[b] + e[1] < d[e[0]]) d[e[0]] = d[b] + e[1]; });
    }
    let mx = 0; for (let k = 0; k < N; k++) if (d[k] < 1e29 && d[k] > mx) mx = d[k];
    r = { d, max: mx }; net.dists.set(src, r);
    return r;
  }
  /* Quelle: naechster Stengel-Knoten zur Treffstelle (px); liegt der Treffer weit vom Gestaengel (> 0,3 Bildhoehen), der Fuss des naechsten Hauptstengels */
  function sourceOf(net, hx, hy, H) {
    let b = 0, bd = 1e30; net.nodes.forEach((n, k) => { const d = (n.x - hx) ** 2 + (n.y - hy) ** 2; if (d < bd) { bd = d; b = k; } });
    if (Math.sqrt(bd) <= 0.3 * H || !net.mainBase.length) return b;
    let bb = net.off[net.mainBase[0]], bbd = 1e30; net.mainBase.forEach(i => { const n = net.nodes[net.off[i]], d = (n.x - hx) ** 2 + (n.y - hy) ** 2; if (d < bbd) { bbd = d; bb = net.off[i]; } });
    return bb;
  }
  const FADE_A = 0.72;
  /* Verlauf einer Kriech-Front: ev = { x, y (Bildanteil), age, life, col, gain }; Rueckgabe { R (Frontabstand px), env 0..1, amt (0..1), d (Knotenabstaende), soft (px) } */
  function crawlState(m, ev, W, H) {
    const net = netOf(m), src = sourceOf(net, ev.x * W, ev.y * H, H), r = distFrom(net, src);
    const speed = Math.max(0.3 * H, r.max / (0.5 * Math.max(ev.life, 0.5))), R = speed * Math.max(0, ev.age);
    const env = 1 - sstep(FADE_A * ev.life, ev.life + 0.5, ev.age);
    return { R, env, amt: clamp(ev.gain == null ? 1 : ev.gain, 0, 1) * 0.9 * env, d: r.d, soft: 0.04 * H, net, src, max: r.max, col: ev.col };
  }
  /* Staerke 0..1 der Faerbung eines Teils (Blatt, Blueten, Knospe, Mitte) */
  function partAmt(cs, id) {
    const a = cs.net.anchor[id]; if (!a) return 0;
    const D = cs.d[a.node] + a.e; return D >= 1e29 ? 0 : sstep(0, 1, (cs.R - D) / cs.soft) * cs.amt;
  }
  /* Stengel i (Index im Modell): Teilstuecke [k, a, b, amt]: Knoten k bis k+1, Anteil a..b der Strecke gefaerbt */
  function stemSegs(cs, i) {
    const net = cs.net, o0 = net.off[i], n = (i + 1 < net.off.length ? net.off[i + 1] : net.nodes.length) - o0, out = [];
    for (let k = 0; k + 1 < n; k++) {
      const d0 = cs.d[o0 + k], d1 = cs.d[o0 + k + 1], R = cs.R; let a = 0, b = 0;
      if (d0 < R && d1 < R) { a = 0; b = 1; }
      else if (d0 < R && d1 >= R) { b = clamp((R - d0) / ((d1 - d0) || 1), 0, 1); }
      else if (d1 < R && d0 >= R) { a = 1 - clamp((R - d1) / ((d0 - d1) || 1), 0, 1); b = 1; }
      if (b > a) out.push([k, a, b, cs.amt]);
    }
    return out;
  }

  const API = { DET, detach, detachTimes, stateOf, advance, candidates, netOf, distFrom, sourceOf, crawlState, partAmt, stemSegs };
  root.DotReact = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : this);
