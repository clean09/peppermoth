'use strict';
/* DotLab - Stufe 13 U3: Leitmotiv des leeren Zustands (window.DotEmptyViz).
   Ein Strauss waechst gross auf einem Blatt (Erzeuger "strauss", makeflora.js), darunter zaehlt eine Mono-Zeile live mit, was gerade entsteht
   (Stengel, Blaetter, Knospen, Bluten: echte Werte aus DotFlora.info). Nach dem Bluehen und einer Pause waechst der naechste mit neuem Startwert.
   Mit "weniger Bewegung" steht er voll gewachsen still. Kein Teil des Exports; wer das Blatt entfernt, beendet die Schleife.
   Teil 1 (rein, per Node testbar): easeGrow, phaseAt, counts. Teil 2 (Browser): mount(host, opt) -> { el, stop }. */
(function (root) {
  /* ---------- Teil 1: rein ---------- */
  const GROW = 9000, HOLD = 4200;   /* ms: Wachsen, Stehen */
  const SEEDS = [7, 23, 41, 58, 12, 96];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  /* Zeit seit Start -> { cycle, grow 0..1 }: sanft anlaufend und auslaufend, dann Pause */
  function phaseAt(ms) {
    const total = GROW + HOLD, cycle = Math.floor(ms / total), t = ms - cycle * total, u = clamp(t / GROW, 0, 1);
    return { cycle, grow: u * u * (3 - 2 * u) };
  }
  /* "Bluete · 9 Stängel · 14 Blätter" -> [{ phase }, { n: 9, name: 'Stängel' }, ...] */
  function counts(text) {
    const parts = String(text || '').split(' · ').map(s => s.trim()).filter(Boolean), out = { phase: parts[0] || '', items: [] };
    parts.slice(1).forEach(p => { const m = /^(\d+)\s+(.+)$/.exec(p); if (m) out.items.push({ n: +m[1], name: m[2] }); });
    return out;
  }

  /* ---------- Teil 2: Browser ---------- */
  function mount(host, opt) {
    opt = opt || {};
    const M = root.DotMakers, F = root.DotFlora;
    if (!M || !F || !M.get || !M.get('strauss')) return null;
    const doc = root.document, W = 480, H = 600;
    const fig = doc.createElement('figure'); fig.className = 'ev';
    const cv = doc.createElement('canvas'); cv.className = 'ev-cv'; cv.width = W; cv.height = H; cv.setAttribute('aria-hidden', 'true');
    const cap = doc.createElement('figcaption'); cap.className = 'ev-cap'; cap.setAttribute('aria-hidden', 'true');
    fig.append(cv, cap); host.append(fig);
    const ctx = cv.getContext('2d');
    const reduced = () => { try { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } };
    const isDark = () => doc.documentElement.dataset.theme === 'dark';
    let raf = 0, t0 = 0, last = 0, sig = '', stopped = false;
    function draw(grow, cycle) {
      const seed = SEEDS[cycle % SEEDS.length], ground = isDark() ? 'night' : 'paper';
      const p = Object.assign(M.defaults('strauss'), { art: F.ART_IDS[cycle % F.ART_IDS.length] });
      const st = { kind: 'strauss', seed, ground, grow, p: { strauss: p } };
      let r = null;
      try { r = M.paint(ctx, st, W, H, 0, {}); } catch (e) { r = null; }
      let info = '';
      try { if (r && r.model) info = F.info(r.model, r.p, grow); } catch (e) { info = ''; }
      const c = counts(info), key = c.phase + '|' + c.items.map(i => i.n + i.name).join(',');
      if (key !== sig) {
        sig = key; cap.textContent = '';
        const ph = doc.createElement('span'); ph.className = 'ev-ph'; ph.textContent = c.phase; cap.append(ph);
        c.items.forEach(i => { const s = doc.createElement('span'); const b = doc.createElement('b'); b.textContent = String(i.n); s.append(b, ' ' + i.name); cap.append(s); });
      }
    }
    function frame(ts) {
      if (stopped || !fig.isConnected) { stopped = true; return; }
      raf = root.requestAnimationFrame(frame);
      if (doc.hidden || ts - last < 40) return;   /* hoechstens 25 Bilder je Sekunde */
      last = ts; if (!t0) t0 = ts;
      const ph = phaseAt(ts - t0); draw(ph.grow, ph.cycle);
    }
    if (reduced()) draw(1, 0); else raf = root.requestAnimationFrame(frame);
    /* Themawechsel: Blatt neu zeichnen (auch im Stillstand) */
    const mo = root.MutationObserver ? new MutationObserver(() => { if (reduced()) draw(1, 0); }) : null;
    if (mo) mo.observe(doc.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return { el: fig, stop() { stopped = true; if (raf) root.cancelAnimationFrame(raf); if (mo) mo.disconnect(); } };
  }
  const API = { phaseAt, counts, mount, GROW, HOLD };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotEmptyViz = API;
})(typeof self !== 'undefined' ? self : this);
