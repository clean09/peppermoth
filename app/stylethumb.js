'use strict';
/* DotLab - Stufe 13 U10: Stil-Kacheln zeigen das eigene Bild im jeweiligen Stil (window.DotStyleThumb).
   Statt eines Symbols steht in jeder Kachel der Karte "Stil" eine kleine Vorschau des aktuellen Bildes in diesem Stil. Die Vorschauen rechnen nacheinander
   (ein Bild je Zeitscheibe, Pause dazwischen: der Browser bleibt bedienbar), erst wenn die Kacheln sichtbar sind, und werden zwischengespeichert,
   solange sich Bild und Einstellungen nicht aendern. Wer die Karte neu baut, bricht den laufenden Lauf ab.
   Teil 1 (rein, per Node testbar): keyOf, Zwischenspeicher (makeCache). Teil 2 (Browser): fill(grid, opt).
   opt: { tiles: [{ mode, cv }], S(): Zustand, ver(): Quellversion, thumb(state, cv, {w,h,t}): Promise, prep(state, mode), busy(): bool, done(), w, h }. */
(function (root) {
  /* ---------- Teil 1: rein ---------- */
  /* Schluessel einer Vorschau: alles, was das Bild im Stil veraendert (ohne den Stil-Modus selbst, der steht in mode) */
  function keyOf(S, ver, mode) {
    S = S || {};
    let parts;
    try { parts = JSON.stringify([ver, mode, S.src && S.src.kind, S.adj, S.cin, S.col, S.fx, S.text, S.frame, S.style && Object.assign({}, S.style, { mode: 0 }), S.depth, S.make, S.layers && S.layers.length]); } catch (e) { parts = String(Math.random()); }
    return parts;
  }
  /* kleiner Zwischenspeicher mit Hoechstzahl (aeltester faellt zuerst) */
  function makeCache(max) {
    const m = new Map();
    return {
      get: k => m.get(k), has: k => m.has(k), size: () => m.size,
      set(k, v) { if (m.has(k)) m.delete(k); m.set(k, v); while (m.size > (max || 48)) m.delete(m.keys().next().value); }
    };
  }

  /* ---------- Teil 2: Browser ---------- */
  const cache = makeCache(48);
  let run = 0;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const reduced = () => { try { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } };
  function paint(cv, src) {
    const w = cv.width, h = cv.height, x = cv.getContext('2d'); x.clearRect(0, 0, w, h); x.drawImage(src, 0, 0, w, h);
    cv.classList.add('ready');
  }
  function fill(grid, o) {
    const my = ++run, W = o.w || 176, H = o.h || 110;
    const tiles = (o.tiles || []).slice();
    tiles.forEach(t => { t.cv.width = W; t.cv.height = H; });
    let running = false, seen = false, lastSig = null, stable = 0;
    const sigNow = () => keyOf(o.S(), o.ver(), 'x');
    const go = async () => {
      if (running) return; running = true; lastSig = sigNow();
      let did = false;
      for (const t of tiles) {
        if (my !== run || !grid.isConnected) break;
        const S = o.S(), key = keyOf(S, o.ver(), t.mode), hit = cache.get(key);
        if (hit) { paint(t.cv, hit); continue; }
        if (o.busy && o.busy()) { await wait(200); if (my !== run) break; if (o.busy()) continue; }
        try {
          const st = JSON.parse(JSON.stringify(S)); st.style.mode = t.mode; if (o.prep) o.prep(st, t.mode);
          const tmp = document.createElement('canvas');
          const r = await o.thumb(st, tmp, { w: W, h: H, t: 2, tag: 'sty' });
          if (r === 'text') { t.cv.classList.add('ready'); continue; }
          cache.set(key, tmp); paint(t.cv, tmp); did = true;
        } catch (e) { if (root.console) console.warn('stylethumb', e); }
        await wait(reduced() ? 40 : 24);
      }
      if (did && o.done) { try { o.done(); } catch (e) { /* egal */ } }
      running = false;
    };
    /* gedrosselt nachziehen: aendern sich Bild oder Einstellungen, rechnen die Kacheln neu, sobald es 2 Pruefungen (ca. 1,6 s) ruhig war */
    const watch = setInterval(() => {
      if (my !== run || !grid.isConnected) { clearInterval(watch); return; }
      if (!seen || running || document.hidden) return;
      const sg = sigNow();
      if (sg === lastSig) { stable = 0; return; }
      if (++stable >= 2) { stable = 0; go(); }
    }, 800);
    /* erst rechnen, wenn die Kacheln zu sehen sind (zugeklappte Karte kostet nichts) */
    if (root.IntersectionObserver) {
      const io = new IntersectionObserver(es => { const vis = es.some(e => e.isIntersecting); if (vis && !seen) { seen = true; go(); } else if (!vis) seen = false; });
      io.observe(grid);
      const stop = setInterval(() => { if (!grid.isConnected || my !== run) { io.disconnect(); clearInterval(stop); } }, 1000);
    } else { seen = true; go(); }
  }
  const API = { keyOf, makeCache, fill, clear: () => { run++; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotStyleThumb = API;
})(typeof self !== 'undefined' ? self : this);
