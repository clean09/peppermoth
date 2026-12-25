'use strict';
/* DotLab - Stufe 13 F1: Bildleiste (window.DotCtlStrip).
   Eine Reihe kleiner Vorschauen eines Werts (z. B. Rastergroesse 4..24). Ueber die Leiste fahren zeigt den Wert live (vorlaeufig, onInput ohne Verlauf),
   Klick/Loslassen uebernimmt (onCommit, ein Verlaufsschritt), Verlassen ohne Klick stellt den alten Wert her (onInput(alt) + onCancel).
   Zwischenwerte stufenlos (zwischen den Kachelmitten wird linear interpoliert). Tastatur: Pfeile wechseln, Umschalt/Bild = Kachelschritt, Enter uebernimmt, Esc verwirft.
   Teil 1 (rein, per Node testbar): snap, parse, tileValues, posToValue, valueToPos, nearestTile, nudge, createCache, createLoader.
   Teil 2 (Browser): mount(container, opt) -> { set(v), get(), invalidate(), setRender(fn), destroy() }.
   Aufrufe: onBegin(base) beim Beginn einer Vorschau-Sitzung, onInput(v) bei jedem Wert, danach genau eines von onCommit(v) oder onCancel(base).
   Stil siehe ctl.css. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B2: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);   /* i18n-done */
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const dec = st => { const s = String(st); if (s.indexOf('e-') >= 0) return +s.split('e-')[1]; return s.includes('.') ? s.split('.')[1].length : 0; };

  /* ---------- Teil 1: rein ---------- */
  /* auf den Rasterschritt runden (vom Minimum aus), ohne Fliesskomma-Rauschen */
  function snap(v, min, max, step) {
    v = clamp(v, min, max);
    if (!(step > 0)) return v;
    let r = min + Math.round((v - min) / step) * step;
    if (r > max) r = min + Math.floor((max - min) / step + 1e-9) * step;
    return +clamp(r, min, max).toFixed(Math.min(10, dec(step) + dec(min)));
  }
  /* Text -> Zahl oder null (Komma und Punkt, Einheit am Rand ignoriert) */
  function parse(text, min, max, step) {
    if (text == null) return null;
    const m = String(text).replace(/−/g, '-').replace(/\s+/g, '').match(/^[-+]?(?:\d+[.,]?\d*|[.,]\d+)/);
    if (!m) return null;
    const v = parseFloat(m[0].replace(',', '.'));
    return isFinite(v) ? snap(v, min, max, step) : null;
  }
  /* Stuetzwerte der n Kacheln (gleichmaessig verteilt, auf den Schritt gerundet) */
  function tileValues(n, min, max, step) {
    const out = [];
    for (let i = 0; i < n; i++) out.push(snap(n > 1 ? min + (max - min) * i / (n - 1) : min, min, max, step));
    return out;
  }
  /* Position x (Pixel in der Leiste der Breite w) -> Wert. Die Kachelmitten sind die Stuetzstellen, dazwischen stufenlos; ausserhalb geklemmt. */
  function posToValue(x, w, n, min, max, step) {
    const half = w / n / 2, span = w - 2 * half;
    const t = span > 0 ? clamp((x - half) / span, 0, 1) : 0;
    return snap(min + t * (max - min), min, max, step);
  }
  function valueToPos(v, w, n, min, max) {
    const half = w / n / 2, span = w - 2 * half, t = max > min ? clamp((v - min) / (max - min), 0, 1) : 0;
    return half + t * span;
  }
  function nearestTile(v, n, min, max) { return max > min ? clamp(Math.round((v - min) / (max - min) * (n - 1)), 0, n - 1) : 0; }
  /* Pfeil: dir = +-1; big = eine Kachel weiter (auf Vielfache des Schritts gerundet) */
  function nudge(v, dir, big, min, max, step, n) {
    const st = big ? Math.max(step, Math.round((max - min) / Math.max(1, n - 1) / step) * step) : step;
    return snap(v + dir * st, min, max, step);
  }
  function fmtNum(v, step) { return (+v).toFixed(dec(step)).replace('.', globalThis.I18n.decimal); }

  /* kleiner LRU-Zwischenspeicher */
  function createCache(max) {
    const m = new Map(); max = max || 64;
    return {
      get(k) { if (!m.has(k)) return undefined; const v = m.get(k); m.delete(k); m.set(k, v); return v; },
      set(k, v) { if (m.has(k)) m.delete(k); m.set(k, v); while (m.size > max) m.delete(m.keys().next().value); },
      has: k => m.has(k), clear: () => m.clear(), get size() { return m.size; }
    };
  }
  /* gedrosselter, abbrechbarer Lader: ein Auftrag zugleich, der dem Fokuswert naechste zuerst, Treffer kommen aus dem Speicher.
     request(value, w, h) -> Promise<Bild|null>; null, wenn abgebrochen oder fehlgeschlagen. */
  function createLoader(opt) {
    const render = opt.render, cache = opt.cache || createCache(opt.max || 64), gap = opt.gap == null ? 0 : opt.gap;
    let queue = [], running = false, focus = 0, version = 0, dead = false;
    const key = (v, w, h) => v + '|' + w + 'x' + h + '|' + version;
    function pump() {
      if (running || dead || !queue.length) return;
      queue.sort((a, b) => Math.abs(a.v - focus) - Math.abs(b.v - focus));
      const job = queue.shift(); running = true;
      const ver = version;
      Promise.resolve().then(() => render(job.v, job.w, job.h)).then(img => {
        if (ver === version && img) cache.set(job.k, img);
        job.res.forEach(r => r(ver === version ? img || null : null));
      }, () => job.res.forEach(r => r(null))).then(() => { running = false; setTimeout(pump, gap); });
    }
    return {
      request(v, w, h) {
        const k = key(v, w, h), hit = cache.get(k);
        if (hit) return Promise.resolve(hit);
        return new Promise(res => {
          const q = queue.find(j => j.k === k);
          if (q) q.res.push(res); else queue.push({ k, v, w, h, res: [res] });
          pump();
        });
      },
      focus(v) { focus = v; },
      cancelAll() { queue.forEach(j => j.res.forEach(r => r(null))); queue = []; },
      invalidate() { this.cancelAll(); version++; cache.clear(); },
      destroy() { dead = true; this.cancelAll(); cache.clear(); },
      get pending() { return queue.length + (running ? 1 : 0); }, cache
    };
  }
  const API = { snap, parse, tileValues, posToValue, valueToPos, nearestTile, nudge, fmtNum, createCache, createLoader, dec };

  /* ---------- Teil 2: Browser ---------- */
  if (typeof document !== 'undefined') {
    API.mount = function (container, o) {
      const doc = container.ownerDocument || document;
      o = Object.assign({ min: 0, max: 1, step: 1, value: 0, tiles: 7, aspect: 0, label: '', unit: '', def: null, bare: false, lazy: false, crop: 1 }, o);
      const N = clamp(Math.round(o.tiles), 2, 12), min = o.min, max = o.max, step = o.step;
      const fmt = v => (o.format ? o.format(v) : fmtNum(v, step)) + (o.unit || '');
      const mk = (tag, cls, attrs) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
      let value = snap(o.value, min, max, step), session = null, down = false, armed = true, aborted = false, lastX = -99, dead = false;

      const wrap = mk('div', 'ctl ctl-strip'), head = mk('div', 'ctl-head'), label = mk('span', 'ctl-label'), num = mk('input', 'ctl-num', { type: 'text', inputmode: 'decimal', autocomplete: 'off', spellcheck: 'false' });
      label.textContent = o.label; num.setAttribute('aria-label', tr('{regler} tippen, {min} bis {max}', { regler: o.label || tr('Wert'), min: fmt(min), max: fmt(max) }));
      const track = mk('div', 'ctl-strip-track', { role: 'slider', tabindex: '0', 'aria-label': o.label || tr('Wert'), 'aria-valuemin': String(min), 'aria-valuemax': String(max) });
      const tiles = [], vals = tileValues(N, min, max, step);
      vals.forEach(v => {
        const t = mk('div', 'ctl-tile'), cv = mk('canvas'), b = mk('b'); b.textContent = fmtNum(v, step); t.append(cv, b); track.append(t); tiles.push({ t, cv, v });
      });
      const mark = mk('i', 'ctl-strip-mark'), tip = mk('span', 'ctl-strip-tip'); track.append(mark, tip);
      const scale = mk('div', 'ctl-scale'), s0 = mk('span'), s1 = mk('span'); s0.textContent = fmt(min); s1.textContent = fmt(max); scale.append(s0, s1);
      if (o.bare) wrap.append(track); else { head.append(label, num); wrap.append(head, track, scale); }
      if (o.bare) wrap.classList.add('is-bare');
      container.append(wrap);

      const loader = createLoader({ render: (v, w, h) => o.render(v, w, h), max: 96, gap: 0 });
      let tw = 0, th = 0, rzT = 0, active = !o.lazy, io = null;
      const crop = clamp(o.crop || 1, 0.05, 1);
      function draw(tile, img) {
        if (!img || dead) return;
        const c = tile.cv; if (c.width !== tw || c.height !== th) { c.width = tw; c.height = th; }
        const x = c.getContext('2d'), iw = img.width, ih = img.height; if (!iw || !ih) return;
        const s = Math.max(tw / (iw * crop), th / (ih * crop)), dw = iw * s, dh = ih * s;   /* crop < 1: nur die Mitte des Bildes, gross gezogen */
        x.clearRect(0, 0, tw, th); x.drawImage(img, (tw - dw) / 2, (th - dh) / 2, dw, dh); tile.t.classList.add('is-ready');
      }
      function loadAll() {
        if (!o.render || dead || !active) return;
        const r = tiles[0].t.getBoundingClientRect(), dpr = Math.min(2, root.devicePixelRatio || 1);
        const w = Math.max(8, Math.round(r.width * dpr)), h = Math.max(8, Math.round((o.aspect ? r.width / o.aspect : r.height) * dpr));
        if (!r.width) return; tw = w; th = h; loader.focus(value);
        tiles.slice().sort((a, b) => Math.abs(a.v - value) - Math.abs(b.v - value)).forEach(tile => loader.request(tile.v, Math.round(w / crop), Math.round(h / crop)).then(img => draw(tile, img)));
      }
      function show() {
        const w = track.clientWidth || 1, x = valueToPos(value, w, N, min, max), n = nearestTile(value, N, min, max);
        mark.style.left = x + 'px';
        tip.textContent = fmt(value); tip.style.left = clamp(x - tip.offsetWidth / 2, 0, Math.max(0, w - tip.offsetWidth)) + 'px';
        tiles.forEach((t, i) => t.t.classList.toggle('is-near', i === n));
        track.setAttribute('aria-valuenow', String(value)); track.setAttribute('aria-valuetext', fmt(value));
        if (doc.activeElement !== num) num.value = fmtNum(value, step);
        num.removeAttribute('aria-invalid');
      }
      const live = on => wrap.classList.toggle('is-live', on);
      function begin(via) { if (session) return; session = { base: value, via }; live(true); if (o.onBegin) o.onBegin(value); }
      function preview(v) { v = snap(v, min, max, step); if (v === value && session && session.sent) return; value = v; if (session) session.sent = true; show(); if (o.onInput) o.onInput(value); }
      function commit() {
        if (!session) return; const s = session; session = null; live(false);
        if (value === s.base) { if (o.onCancel) o.onCancel(s.base); } else if (o.onCommit) o.onCommit(value, s.base);
        show();
      }
      function cancel() {
        if (!session) return; const s = session; session = null; live(false);
        const changed = value !== s.base; value = s.base; show();
        if (changed && o.onInput) o.onInput(value);
        if (o.onCancel) o.onCancel(s.base);
      }
      const xOf = e => e.clientX - track.getBoundingClientRect().left;
      const valOf = e => posToValue(xOf(e), track.getBoundingClientRect().width, N, min, max, step);

      track.addEventListener('pointermove', e => {
        if (down) { if (!aborted) preview(valOf(e)); return; }
        if (e.pointerType === 'touch' || e.buttons) return;
        if (!armed) { if (Math.abs(xOf(e) - lastX) < 6) return; armed = true; }
        if (!session) begin('hover');
        if (session.via === 'hover') preview(valOf(e));
      });
      track.addEventListener('pointerdown', e => {
        if (e.button > 0) return;
        down = true; aborted = false; track.focus({ preventScroll: true });
        try { track.setPointerCapture(e.pointerId); } catch (_) {}
        if (session && session.via === 'key') commit();
        if (!session) begin('pointer'); else session.via = 'pointer';
        preview(valOf(e));
      });
      const end = e => {
        if (!down) return; down = false;
        try { track.releasePointerCapture(e.pointerId); } catch (_) {}
        if (!aborted) { preview(valOf(e)); lastX = xOf(e); armed = false; commit(); }
      };
      track.addEventListener('pointerup', end);
      track.addEventListener('pointercancel', e => { if (!down) return; down = false; cancel(); });
      track.addEventListener('pointerleave', () => { armed = true; if (!down && session && session.via === 'hover') cancel(); });
      track.addEventListener('keydown', e => {
        if (e.ctrlKey || e.altKey || e.metaKey) return;
        const k = e.key; let v = null;
        if (k === 'ArrowRight' || k === 'ArrowUp') v = nudge(value, 1, e.shiftKey, min, max, step, N);
        else if (k === 'ArrowLeft' || k === 'ArrowDown') v = nudge(value, -1, e.shiftKey, min, max, step, N);
        else if (k === 'PageUp') v = nudge(value, 1, true, min, max, step, N);
        else if (k === 'PageDown') v = nudge(value, -1, true, min, max, step, N);
        else if (k === 'Home') v = min; else if (k === 'End') v = max;
        else if (k === 'Enter') { if (session) { e.preventDefault(); commit(); } return; }
        else if (k === 'Escape') { if (session) { e.preventDefault(); e.stopPropagation(); cancel(); } return; }
        else return;
        e.preventDefault();
        if (!session) begin('key');
        preview(v);
      });
      track.addEventListener('blur', () => { if (session && session.via === 'key') commit(); });
      /* Esc waehrend einer Mausgeste verwirft sie */
      const onDocKey = e => { if (e.key === 'Escape' && down && session) { aborted = true; cancel(); } };
      doc.addEventListener('keydown', onDocKey, true);

      const applyNum = () => {
        const p = parse(num.value, min, max, step);
        if (p == null) { num.setAttribute('aria-invalid', 'true'); return; }
        if (p !== value) { begin('num'); preview(p); commit(); } else show();
      };
      num.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'Enter') { e.preventDefault(); applyNum(); num.blur(); }
        else if (e.key === 'Escape') { e.preventDefault(); num.value = fmtNum(value, step); num.blur(); }
        else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const c = parse(num.value, min, max, step), b = c == null ? value : c; num.value = fmtNum(nudge(b, e.key === 'ArrowUp' ? 1 : -1, e.shiftKey, min, max, step, N), step); num.select(); }
      });
      num.addEventListener('blur', () => { if (!dead) applyNum(); });
      num.addEventListener('focus', () => num.select());
      if (o.def != null) track.addEventListener('dblclick', () => { begin('num'); preview(snap(o.def, min, max, step)); commit(); });

      let ro = null;
      if (root.ResizeObserver) { ro = new root.ResizeObserver(() => { show(); clearTimeout(rzT); rzT = setTimeout(() => { const r = tiles[0].t.getBoundingClientRect(); const dpr = Math.min(2, root.devicePixelRatio || 1); if (active && Math.round(r.width * dpr) !== tw) { loader.invalidate(); loadAll(); } }, 120); }); ro.observe(track); }
      show();
      const activate = () => { if (active || dead) return; active = true; loadAll(); };
      if (o.lazy) {   /* Vorschauen erst rechnen, wenn die Leiste im Bild steht (und der Browser Luft hat) */
        const later = () => (root.requestIdleCallback ? root.requestIdleCallback(activate, { timeout: 600 }) : setTimeout(activate, 200));
        if (root.IntersectionObserver) { io = new root.IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); io = null; later(); } }); io.observe(track); } else later();
      } else loadAll();
      return {
        set(v) { if (session) return; value = snap(v, min, max, step); show(); },
        get() { return value; },
        invalidate() { loader.invalidate(); tiles.forEach(t => t.t.classList.remove('is-ready')); active = true; loadAll(); },
        activate,
        setRender(fn) { o.render = fn; this.invalidate(); },
        loader,
        destroy() { dead = true; clearTimeout(rzT); if (ro) ro.disconnect(); if (io) io.disconnect(); doc.removeEventListener('keydown', onDocKey, true); loader.destroy(); wrap.remove(); }
      };
    };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotCtlStrip = API;
  if (typeof window !== 'undefined') window.DotCtlStrip = API;
})(typeof self !== 'undefined' ? self : this);
