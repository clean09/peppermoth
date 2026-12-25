'use strict';
/* DOT LAB - Phase 4 F2: Kurven fuer die Zeitleiste (window.DotCurves).
   Teil 1 (rein, ohne DOM, per Node testbar): Bezier-Kurve (Newton, Rueckfall Bisektion), Ease-Funktion, Vorgaben, Stilwechsel-Fenster (fadeAt).
   Teil 2 (Browser): kleines Kurvenfeld (openEditor) mit zwei ziehbaren Griffen, Vorgaben und Tastaturbedienung.
   Schluessel: [t, wert, ease, bz]  ease 0 weich, 1 linear, 2 halten, 3 Kurve (bz = [x1,y1,x2,y2]); das 4. Element ist optional,
   alte Projekte mit 3 Elementen laden unveraendert. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B2: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);   /* i18n-done */
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const SMOOTH = [1 / 3, 0, 2 / 3, 1], LINEAR = [1 / 3, 1 / 3, 2 / 3, 2 / 3];   /* als Bezier: weich = Smoothstep, linear = Gerade */
  const PRESETS = [
    { id: 'smooth', label: tr('Weich'), ease: 0 },
    { id: 'linear', label: tr('Linear'), ease: 1 },
    { id: 'hold', label: tr('Halten'), ease: 2 },
    { id: 'in', label: tr('Ein'), ease: 3, bz: [0.42, 0, 1, 1] },
    { id: 'out', label: tr('Aus'), ease: 3, bz: [0, 0, 0.58, 1] },
    { id: 'inout', label: tr('Ein-Aus'), ease: 3, bz: [0.42, 0, 0.58, 1] },
    { id: 'over', label: tr('Überschwingen'), ease: 3, bz: [0.34, 1.56, 0.64, 1] }
  ];
  const MIN_Y = -0.5, MAX_Y = 1.5;

  /* bz bereinigen: vier endliche Zahlen, x in 0..1, y in -0.5..1.5; sonst null */
  function cleanBz(bz) {
    if (!Array.isArray(bz) || bz.length < 4) return null;
    const n = bz.slice(0, 4).map(Number);
    if (n.some(x => !isFinite(x))) return null;
    return [clamp(n[0], 0, 1), clamp(n[1], MIN_Y, MAX_Y), clamp(n[2], 0, 1), clamp(n[3], MIN_Y, MAX_Y)];
  }

  /* y-Wert der kubischen Bezier-Kurve (0,0)-(x1,y1)-(x2,y2)-(1,1) bei Zeit u in 0..1 */
  function cubicBezier(u, bz) {
    const c = cleanBz(bz); if (!c) return u;
    if (u <= 0) return 0; if (u >= 1) return 1;
    const x1 = c[0], y1 = c[1], x2 = c[2], y2 = c[3];
    const ax = 1 + 3 * x1 - 3 * x2, bx = 3 * x2 - 6 * x1, cx = 3 * x1;
    const ay = 1 + 3 * y1 - 3 * y2, by = 3 * y2 - 6 * y1, cy = 3 * y1;
    const X = s => ((ax * s + bx) * s + cx) * s, Y = s => ((ay * s + by) * s + cy) * s, dX = s => (3 * ax * s + 2 * bx) * s + cx;
    let s = u, ok = false;
    for (let i = 0; i < 8; i++) {   /* Newton */
      const e = X(s) - u; if (Math.abs(e) < 1e-6) { ok = true; break; }
      const d = dX(s); if (Math.abs(d) < 1e-6) break;
      s -= e / d;
      if (s < 0 || s > 1) break;
    }
    if (!ok) {   /* Bisektion als Rueckfall */
      let lo = 0, hi = 1; s = u;
      for (let i = 0; i < 40; i++) { const x = X(s); if (Math.abs(x - u) < 1e-6) break; if (x < u) lo = s; else hi = s; s = (lo + hi) / 2; }
    }
    return Y(s);
  }

  /* Gewicht fuer Fortschritt u (0..1) eines Schluessels: e = ease, bz = Griffe. Halten wird vom Aufrufer behandelt. */
  function ease(u, e, bz) {
    if (e === 1) return u;
    if (e === 3) { const c = cleanBz(bz); if (c) return cubicBezier(u, c); }
    return u * u * (3 - 2 * u);
  }

  /* Griffe, die zu einem Schluessel passen (fuer das Kurvenfeld) */
  function bzOf(k) {
    const e = k[2] || 0;
    if (e === 3) { const c = cleanBz(k[3]); if (c) return c; }
    return (e === 1 ? LINEAR : SMOOTH).slice();
  }
  /* Schluessel auf Vorgabe / eigene Griffe setzen; das 4. Element gibt es nur bei ease 3 */
  function setCurve(k, e, bz) {
    k[2] = e;
    if (e === 3) { k[3] = (cleanBz(bz) || SMOOTH).map(x => +x.toFixed(3)); } else { k.length = Math.min(k.length, 3); }
    return k;
  }
  function presetOf(k) {
    const e = k[2] || 0;
    for (const p of PRESETS) {
      if (p.ease !== e) continue;
      if (e !== 3) return p;
      const c = cleanBz(k[3]); if (c && p.bz.every((x, i) => Math.abs(x - c[i]) < 0.0005)) return p;
    }
    return null;
  }

  /* Stilwechsel (Textwerte, z. B. style.mode): der neue Wert ist zur Schluesselzeit erreicht, davor laeuft ein Uebergangsfenster win (s).
     Rueckgabe { mode, from, amt }: from = alter Wert und 0 < amt < 1 nur im Fenster (dann zwei Zustaende mischen), sonst from = null.
     Schluessel mit ease 2 (Halten) springen ohne Ueberblendung. */
  function fadeAt(ks, t, win) {
    if (!ks || !ks.length) return null;
    const n = ks.length;
    if (t <= ks[0][0]) return { mode: ks[0][1], from: null, amt: 1 };
    if (t >= ks[n - 1][0]) return { mode: ks[n - 1][1], from: null, amt: 1 };
    let i = 1; while (ks[i][0] < t) i++;
    const a = ks[i - 1], b = ks[i];
    if (t >= b[0]) return { mode: b[1], from: null, amt: 1 };
    const w = +win;
    if (a[1] === b[1] || a[2] === 2 || !(w > 0)) return { mode: a[1], from: null, amt: 0 };
    const start = Math.max(a[0], b[0] - w);
    if (t <= start) return { mode: a[1], from: null, amt: 0 };
    const u = clamp((t - start) / (b[0] - start), 0, 1), amt = u * u * (3 - 2 * u);
    if (amt >= 0.9999) return { mode: b[1], from: null, amt: 1 };
    return { mode: b[1], from: a[1], amt };
  }

  /* ---------- Teil 2: Kurvenfeld (Browser) ---------- */
  const NS = 'http://www.w3.org/2000/svg';
  const VX = u => 20 + u * 160, VY = v => 100 - (v - 0.5) * 80;   /* viewBox 200x200: v=0 -> 140, v=1 -> 60 */
  const UX = x => (x - 20) / 160, UY = y => 0.5 - (y - 100) / 80;
  const sv = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs || {}) e.setAttribute(k, attrs[k]); return e; };
  const hh = (tag, attrs, ...kids) => { const e = document.createElement(tag); for (const k in attrs || {}) { if (k === 'text') e.textContent = attrs[k]; else if (k === 'class') e.className = attrs[k]; else e.setAttribute(k, attrs[k]); } kids.forEach(c => c && e.append(c)); return e; };

  /* o: { key, label, discrete, onChange(ease, bz), onClose() } -> { el, close, focus } */
  function openEditor(o) {
    const k = o.key, discrete = !!o.discrete;
    let e = k[2] || 0, bz = bzOf(k);
    const pop = hh('div', { class: 'curve-pop stage-ui', role: 'dialog', 'aria-label': tr('Kurve: {name}', { name: o.label || tr('Keyframe') }) });
    const head = hh('div', { class: 'cp-h' }, hh('b', { text: discrete ? tr('Übergang') : tr('Kurve') }), hh('small', { text: o.label || '' }));
    const done = hh('button', { type: 'button', class: 'cp-x', 'aria-label': tr('Kurvenfeld schließen'), text: '×' });
    head.append(done);
    const chips = hh('div', { class: 'cp-chips', role: 'group', 'aria-label': tr('Vorgaben') });
    const list = discrete ? [{ id: 'fade', label: tr('Überblenden'), ease: 0 }, { id: 'hold', label: tr('Springen'), ease: 2 }] : PRESETS;
    const chipEls = list.map(p => {
      const b = hh('button', { type: 'button', class: 'cp-chip', 'data-p': p.id, 'aria-pressed': 'false', text: p.label });
      b.addEventListener('click', () => { e = p.ease; bz = p.ease === 3 ? p.bz.slice() : (p.ease === 1 ? LINEAR.slice() : SMOOTH.slice()); commit(); b.focus(); });
      chips.append(b); return b;
    });
    pop.append(head, chips);
    let svg = null, curve = null, l1 = null, l2 = null, h1 = null, h2 = null, out = null;
    if (!discrete) {
      svg = sv('svg', { viewBox: '0 0 200 200', class: 'cp-svg', role: 'img', 'aria-label': tr('Verlauf') });
      svg.append(sv('rect', { x: 20, y: VY(1), width: 160, height: 80, class: 'cp-box' }));
      svg.append(sv('line', { x1: 20, y1: VY(0), x2: 180, y2: VY(1), class: 'cp-diag' }));
      curve = sv('path', { class: 'cp-curve', fill: 'none' });
      l1 = sv('line', { class: 'cp-arm' }); l2 = sv('line', { class: 'cp-arm' });
      svg.append(curve, l1, l2);
      const mk = i => {
        const g = sv('g', { class: 'cp-h' + i, tabindex: '0', role: 'slider', 'aria-label': tr('Griff {n}', { n: i }) });
        g.append(sv('circle', { r: 16, class: 'cp-hit' }), sv('circle', { r: 7, class: 'cp-dot' }));
        svg.append(g); return g;
      };
      h1 = mk(1); h2 = mk(2);
      out = hh('output', { class: 'cp-out', 'aria-live': 'off' });
      pop.append(svg, out, hh('small', { class: 'cp-hint', text: tr('Gilt bis zum nächsten Keyframe. Griffe ziehen oder mit den Pfeiltasten bewegen (Umschalt: groß).') }));
      const move = (i, nx, ny) => {
        if (e === 2) return;
        if (e !== 3) e = 3;
        nx = clamp(nx, 0, 1); ny = clamp(ny, MIN_Y, MAX_Y);
        if (i === 1) { bz[0] = nx; bz[1] = ny; } else { bz[2] = nx; bz[3] = ny; }
        commit(true);
      };
      [h1, h2].forEach((g, idx) => {
        const i = idx + 1;
        g.addEventListener('pointerdown', ev => {
          if (e === 2) return;
          ev.preventDefault(); g.focus(); g.setPointerCapture(ev.pointerId);
          const at = pe => { const r = svg.getBoundingClientRect(), sc = 200 / r.width; move(i, UX((pe.clientX - r.left) * sc), UY((pe.clientY - r.top) * sc)); };
          const mv = pe => at(pe), up = () => { g.removeEventListener('pointermove', mv); g.removeEventListener('pointerup', up); g.removeEventListener('pointercancel', up); commit(); };
          g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
        });
        g.addEventListener('keydown', ev => {
          const st = ev.shiftKey ? 0.1 : 0.02, cur = i === 1 ? [bz[0], bz[1]] : [bz[2], bz[3]];
          let dx = 0, dy = 0;
          if (ev.key === 'ArrowLeft') dx = -st; else if (ev.key === 'ArrowRight') dx = st; else if (ev.key === 'ArrowUp') dy = st; else if (ev.key === 'ArrowDown') dy = -st; else return;
          ev.preventDefault(); ev.stopPropagation();
          move(i, cur[0] + dx, cur[1] + dy);
        });
      });
    }
    const f2 = v => (+v).toFixed(2);
    function draw() {
      chipEls.forEach((b, i) => b.setAttribute('aria-pressed', String(list[i].ease === e && (e !== 3 || (cleanBz(bz) && list[i].bz.every((x, j) => Math.abs(x - bz[j]) < 0.0005))))));
      if (discrete) return;
      let d = '';
      if (e === 2) d = 'M' + VX(0) + ' ' + VY(0) + 'H' + VX(1) + 'V' + VY(1);
      else for (let s = 0; s <= 48; s++) { const u = s / 48; d += (s ? 'L' : 'M') + VX(u).toFixed(1) + ' ' + VY(ease(u, e, bz)).toFixed(1); }
      curve.setAttribute('d', d);
      const hs = [[h1, l1, VX(0), VY(0), bz[0], bz[1]], [h2, l2, VX(1), VY(1), bz[2], bz[3]]];
      hs.forEach(([g, ln, ox, oy, px, py], i) => {
        g.setAttribute('transform', 'translate(' + VX(px).toFixed(1) + ' ' + VY(py).toFixed(1) + ')');
        g.setAttribute('aria-valuetext', 'x ' + f2(px) + ', y ' + f2(py));
        g.setAttribute('aria-valuenow', f2(px)); g.setAttribute('aria-valuemin', '0'); g.setAttribute('aria-valuemax', '1');
        g.classList.toggle('off', e === 2);
        ln.setAttribute('x1', ox); ln.setAttribute('y1', oy); ln.setAttribute('x2', VX(px).toFixed(1)); ln.setAttribute('y2', VY(py).toFixed(1));
      });
      out.textContent = e === 2 ? tr('Halten: springt am nächsten Schlüssel') : (e === 3 ? bz.map(f2).join(' · ') : (e === 1 ? tr('Linear') : tr('Weich')));
    }
    function commit(live) {
      draw();
      if (e === 3) bz = bz.map(x => +x.toFixed(3));
      o.onChange && o.onChange(e, e === 3 ? bz.slice() : null, !!live);
    }
    let closed = false;
    function close() { if (closed) return; closed = true; pop.remove(); o.onClose && o.onClose(); }
    done.addEventListener('click', close);
    pop.addEventListener('keydown', ev => { if (ev.key === 'Escape') { ev.stopPropagation(); ev.preventDefault(); close(); } });
    draw();
    return { el: pop, close, focus: () => { const t = (h1 && e !== 2) ? h1 : chipEls[0]; t && t.focus(); } };
  }

  const API = { PRESETS, SMOOTH, LINEAR, cleanBz, cubicBezier, ease, bzOf, setCurve, presetOf, fadeAt, openEditor };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.DotCurves = API;
})(typeof window !== 'undefined' ? window : globalThis);
