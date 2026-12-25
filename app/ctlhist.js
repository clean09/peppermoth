'use strict';
/* DotLab - Stufe 13 F1: Tonwerte am Histogramm (window.DotCtlHist).
   Histogramm der Quelle als feine Saeulen, drei ziehbare Marken direkt darunter (Schwarz, Mitte = Gamma, Weiss), optional Ausgabe-Schwarz und -Weiss.
   Beim Ziehen zeigt das Histogramm die Wirkung (umgerechnete Verteilung als zweite, hellere Ebene). Zahlenfelder zum Tippen, Doppelklick auf eine Marke = Standard,
   Taste A (oder Knopf Auto) = Perzentile wie autotone.js (DotTone.autoLevels). Esc verwirft eine Geste. Eine Geste = onBegin, onInput(werte, marke), dann onCommit(werte, start) oder onCancel(start).
   Rechnung wie der Shader (shaders.js): c = (x - schwarz) / (weiss - schwarz); c = c ^ (1 / gamma); Ausgabe = ausSchwarz + c * (ausWeiss - ausSchwarz).
   Teil 1 (rein, per Node testbar): defaults, levelOut, applyLevels, midInput, gammaFromMid, setMark, normalize, nearestMark, nudgeMark, autoValues.
   Teil 2 (Browser): mount(container, opt) -> { set(v), get(), setHist(h), destroy() }. Stil siehe ctl.css. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B2: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);   /* i18n-done */
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const LIM = { black: [0, 200], white: [55, 255], gamma: [0.3, 3], out: [0, 255] };   /* wie autotone.js und die Regler adj.black/white/gamma */
  const GAP = 4;   /* kleinster Abstand zwischen Schwarz und Weiss (und zwischen den Ausgabe-Marken) */
  const NAMES = { black: tr('Schwarzpunkt'), mid: tr('Mitte (Gamma)'), white: tr('Weißpunkt'), outBlack: tr('Ausgabe Schwarz'), outWhite: tr('Ausgabe Weiß') };

  /* ---------- Teil 1: rein ---------- */
  const defaults = () => ({ black: 0, gamma: 1, white: 255, outBlack: 0, outWhite: 255 });
  /* Eingabestufe 0..255 -> Ausgabestufe 0..255 */
  function levelOut(x, v) {
    const c = clamp((x - v.black) / Math.max(0.01, v.white - v.black), 0, 1);
    return v.outBlack + Math.pow(c, 1 / v.gamma) * (v.outWhite - v.outBlack);
  }
  /* Histogramm nach der Umrechnung (256 Stufen, Summe bleibt gleich) */
  function applyLevels(h, v) {
    const out = new Float64Array(256);
    for (let i = 0; i < 256; i++) if (h[i]) out[clamp(Math.round(levelOut(i, v)), 0, 255)] += h[i];
    return out;
  }
  /* Eingabestufe, die auf Ausgabe-Mitte (0,5 des Bereichs) faellt: dort sitzt die Mitte-Marke */
  const midInput = v => v.black + (v.white - v.black) * Math.pow(0.5, v.gamma);
  function gammaFromMid(x, black, white) {
    const c = clamp((x - black) / Math.max(0.01, white - black), 0.02, 0.98);
    return +clamp(Math.log(c) / Math.log(0.5), LIM.gamma[0], LIM.gamma[1]).toFixed(2);
  }
  /* Marke which auf Wert val setzen (Eingabestufe 0..255, bei mid die Position); haelt Grenzen und Mindestabstand ein, gibt neue Werte zurueck */
  function setMark(v, which, val) {
    const r = Object.assign({}, v);
    if (which === 'black') r.black = Math.round(clamp(val, LIM.black[0], Math.min(LIM.black[1], v.white - GAP)));
    else if (which === 'white') r.white = Math.round(clamp(val, Math.max(LIM.white[0], v.black + GAP), LIM.white[1]));
    else if (which === 'mid') r.gamma = gammaFromMid(val, v.black, v.white);
    else if (which === 'gamma') r.gamma = +clamp(val, LIM.gamma[0], LIM.gamma[1]).toFixed(2);
    else if (which === 'outBlack') r.outBlack = Math.round(clamp(val, LIM.out[0], v.outWhite - GAP));
    else if (which === 'outWhite') r.outWhite = Math.round(clamp(val, v.outBlack + GAP, LIM.out[1]));
    return r;
  }
  /* Position (0..255) einer Marke */
  const markPos = (v, which) => which === 'mid' ? midInput(v) : v[which];
  /* Saeulenhoehen 0..1: Wurzel-Skala, gekappt beim 98. Perzentil der belegten Stufen (damit Spitzen an 0 und 255 den Rest nicht plattdruecken) */
  function normalize(h) {
    const out = new Float32Array(256), vals = [];
    for (let i = 0; i < 256; i++) if (h[i] > 0) vals.push(Math.sqrt(h[i]));
    if (!vals.length) return out;
    vals.sort((a, b) => a - b);
    const cap = Math.max(1e-9, vals[Math.min(vals.length - 1, Math.floor(vals.length * 0.98))] * 1.25);
    for (let i = 0; i < 256; i++) out[i] = h[i] > 0 ? Math.min(1, Math.sqrt(h[i]) / cap) : 0;
    return out;
  }
  /* naechste Marke zur Stufe x (0..255) aus der Liste which[] */
  function nearestMark(x, v, which) {
    let best = null, bd = Infinity;
    which.forEach(w => { const d = Math.abs(markPos(v, w) - x); if (d < bd) { bd = d; best = w; } });
    return best;
  }
  /* Pfeil auf eine Marke: dir +-1, big = 10 Schritte */
  function nudgeMark(v, which, dir, big) {
    if (which === 'mid') return setMark(v, 'gamma', v.gamma + dir * (big ? 0.1 : 0.01));
    return setMark(v, which, v[which] + dir * (big ? 10 : 1));
  }
  /* Auto: tone ist ein Objekt mit autoLevels(h) (autotone.js); null, wenn das Bild keine Unterschiede hat */
  function autoValues(h, v, tone) {
    const r = tone && tone.autoLevels ? tone.autoLevels(h) : null;
    return r ? Object.assign({}, v, { black: r.black, white: r.white, gamma: r.gamma }) : null;
  }
  const same = (a, b) => a.black === b.black && a.white === b.white && a.gamma === b.gamma && a.outBlack === b.outBlack && a.outWhite === b.outWhite;
  const fmtG = g => (+g).toFixed(2).replace('.', globalThis.I18n.decimal);
  const API = { LIM, GAP, NAMES, defaults, levelOut, applyLevels, midInput, gammaFromMid, setMark, markPos, normalize, nearestMark, nudgeMark, autoValues, same };

  /* ---------- Teil 2: Browser ---------- */
  if (typeof document !== 'undefined') {
    API.mount = function (container, o) {
      const doc = container.ownerDocument || document;
      o = Object.assign({ output: false, label: tr('Tonwerte') }, o);
      const mk = (tag, cls, attrs) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
      let val = Object.assign(defaults(), o.value || {}), hist = o.hist || new Uint32Array(256), session = null, down = false, aborted = false, g = null, dead = false, raf = 0, active = null, norm = null, srcNorm = null;
      const marks = o.output ? ['black', 'mid', 'white', 'outBlack', 'outWhite'] : ['black', 'mid', 'white'];

      const wrap = mk('div', 'ctl ctl-hist', { role: 'group', 'aria-label': o.label });
      const plot = mk('div', 'ctl-hist-plot'), cv = mk('canvas'); plot.append(cv);
      const lines = {}; ['black', 'mid', 'white'].forEach(w => { lines[w] = mk('i', 'ctl-hist-line'); plot.append(lines[w]); });
      const tip = mk('span', 'ctl-hist-tip'); plot.append(tip);
      const rail = mk('div', 'ctl-hist-rail'), wedge = mk('div', 'ctl-hist-wedge'), wcv = mk('canvas'); wedge.append(wcv); rail.append(wedge);
      const markEl = {};
      const addMark = (w, parent) => {
        const m = mk('div', 'ctl-hist-mark', { role: 'slider', tabindex: '0', 'data-m': w, 'aria-label': NAMES[w], 'aria-orientation': 'horizontal' });
        m.innerHTML = '<svg viewBox="0 0 18 16" aria-hidden="true"><path d="M9 1.5 16.5 14.5H1.5Z"/></svg>'; parent.append(m); markEl[w] = m;
      };
      ['black', 'mid', 'white'].forEach(w => addMark(w, rail));
      let rail2 = null, wcv2 = null;
      if (o.output) {
        rail2 = mk('div', 'ctl-hist-rail'); const w2 = mk('div', 'ctl-hist-wedge'); wcv2 = mk('canvas'); w2.append(wcv2); rail2.append(w2);
        addMark('outBlack', rail2); addMark('outWhite', rail2);
      }
      const nums = mk('div', 'ctl-hist-nums'), inp = {};
      const addNum = (w, text) => {
        const l = mk('label', 'ctl-num-wrap'), s = mk('span'), i = mk('input', 'ctl-num', { type: 'text', inputmode: 'decimal', autocomplete: 'off', spellcheck: 'false', 'aria-label': tr('{regler} tippen', { regler: NAMES[w] }) });
        s.textContent = text; l.append(s, i); nums.append(l); inp[w] = i;
      };
      addNum('black', tr('Schwarz')); addNum('mid', tr('Mitte')); addNum('white', tr('Weiß'));
      if (o.output) { addNum('outBlack', tr('Aus Schwarz')); addNum('outWhite', tr('Aus Weiß')); }
      const autoBtn = mk('button', 'ctl-btn', { type: 'button', title: tr('Schwarz-, Weißpunkt und Gamma aus dem Bild (Taste A)') }); autoBtn.innerHTML = tr('Auto') + '<kbd>A</kbd>';
      const foot = mk('div', 'ctl-head'); const fl = mk('span', 'ctl-label'); fl.textContent = o.label; foot.append(fl, autoBtn);
      wrap.append(foot, plot, rail);
      if (rail2) { const ol = mk('div', 'ctl-hist-out'), ot = mk('span', 'ctl-label'); ot.textContent = tr('Ausgabe'); ol.append(ot, rail2); wrap.append(ol); }
      wrap.append(nums); container.append(wrap);

      const numText = (w, v) => w === 'mid' ? fmtG(v.gamma) : String(v[w]);
      function show(redrawOnly) {
        const m = { black: val.black, mid: midInput(val), white: val.white, outBlack: val.outBlack, outWhite: val.outWhite };
        marks.forEach(w => { markEl[w].style.setProperty('--p', m[w] / 255 * 100 + '%'); });
        ['black', 'mid', 'white'].forEach(w => { lines[w].style.setProperty('--p', m[w] / 255 * 100 + '%'); lines[w].classList.toggle('is-active', active === w); });
        const rng = {
          black: [LIM.black[0], Math.min(LIM.black[1], val.white - GAP)], white: [Math.max(LIM.white[0], val.black + GAP), LIM.white[1]], mid: LIM.gamma,
          outBlack: [0, val.outWhite - GAP], outWhite: [val.outBlack + GAP, 255]
        };
        marks.forEach(w => {
          const e = markEl[w], v = w === 'mid' ? val.gamma : val[w];
          e.setAttribute('aria-valuemin', String(rng[w][0])); e.setAttribute('aria-valuemax', String(rng[w][1])); e.setAttribute('aria-valuenow', String(v));
          e.setAttribute('aria-valuetext', NAMES[w] + ' ' + (w === 'mid' ? fmtG(v) : v)); e.classList.toggle('is-active', active === w);
          if (doc.activeElement !== inp[w]) inp[w].value = numText(w, val); inp[w].removeAttribute('aria-invalid');
        });
        if (active) { tip.textContent = (active === 'mid' ? 'Gamma ' : '') + (active === 'mid' ? fmtG(val.gamma) : val[active]); tip.style.setProperty('--p', m[active] / 255 * 100 + '%'); }
        tip.classList.toggle('is-on', !!active && !!session && (session.via === 'pointer' || session.via === 'key'));
        schedule();
      }
      function schedule() { if (raf || dead) return; raf = (root.requestAnimationFrame || (f => setTimeout(f, 16)))(() => { raf = 0; paint(); }); }
      function size(c, el) { const dpr = Math.min(2, root.devicePixelRatio || 1), w = Math.max(1, Math.round(el.clientWidth * dpr)), h = Math.max(1, Math.round(el.clientHeight * dpr)); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; return true; } return false; }
      function paint() {
        if (dead) return; size(cv, plot);
        const x = cv.getContext('2d'), W = cv.width, H = cv.height, cs = root.getComputedStyle(plot), ink = cs.color;
        x.clearRect(0, 0, W, H);
        const bar = (n, alpha) => {
          x.globalAlpha = alpha; const bw = W / 256;
          for (let i = 0; i < 256; i++) { const hh = Math.round(n[i] * (H - 2)); if (hh > 0) x.fillRect(Math.floor(i * bw), H - hh, Math.max(1, Math.ceil(bw) - (bw > 2.5 ? 1 : 0)), hh); }
        };
        x.fillStyle = ink;
        x.globalAlpha = 0.08; x.fillRect(0, 0, val.black / 255 * W, H); x.fillRect(val.white / 255 * W, 0, W - val.white / 255 * W, H);
        if (!same(val, defaults()) || session) bar(normalize(applyLevels(hist, val)), 0.22);
        bar(srcNorm || (srcNorm = normalize(hist)), 0.6);
        x.globalAlpha = 1;
        const ww = [wcv].concat(wcv2 ? [wcv2] : []);
        ww.forEach(c => { if (size(c, c.parentNode) || !c._ok) { const k = c.getContext('2d'), n = 32; for (let i = 0; i < n; i++) { const g = Math.round(i / (n - 1) * 255); k.fillStyle = 'rgb(' + g + ',' + g + ',' + g + ')'; k.fillRect(Math.floor(i * c.width / n), 0, Math.ceil(c.width / n), c.height); } c._ok = true; } });
      }

      const copy = () => Object.assign({}, val);
      const live = on => wrap.classList.toggle('is-live', on);
      function begin(via) { if (session) return; session = { base: copy(), via }; live(true); if (o.onBegin) o.onBegin(copy()); }
      function preview(v, which) { val = Object.assign({}, v); show(); if (o.onInput) o.onInput(copy(), which || null); }
      function commit() {
        if (!session) return; const s = session; session = null; live(false);
        if (same(val, s.base)) { if (o.onCancel) o.onCancel(s.base); } else if (o.onCommit) o.onCommit(copy(), s.base);
        show();
      }
      function cancel() {
        if (!session) return; const s = session; session = null; live(false);
        const ch = !same(val, s.base); val = Object.assign({}, s.base); show();
        if (ch && o.onInput) o.onInput(copy(), null); if (o.onCancel) o.onCancel(s.base);
      }
      /* ---- Zeigergesten ---- */
      const stepOf = w => w === 'mid' ? 0 : 1;
      function startDrag(e, el, which) {
        if (e.button > 0) return;
        if (session && session.via === 'key') commit();
        const r = el.getBoundingClientRect();
        down = true; aborted = false; active = which; markEl[which].focus({ preventScroll: true });
        try { el.setPointerCapture(e.pointerId); } catch (_) {}
        const px = e.clientX - r.left - el.clientLeft, cur = markPos(val, which) / 255 * el.clientWidth, onMark = !!(e.target.closest && e.target.closest('.ctl-hist-mark'));
        g = { el, which, left: r.left + el.clientLeft, w: el.clientWidth, off: onMark ? cur - px : 0 };
        begin('pointer'); if (!onMark) drag(e); else show();
        e.preventDefault();
      }
      function drag(e) {
        const x = clamp((e.clientX - g.left + g.off) / g.w, 0, 1) * 255;
        preview(setMark(val, g.which, x), g.which);
      }
      const bind = (el, list) => {
        el.addEventListener('pointerdown', e => {
          const r = el.getBoundingClientRect(), t = e.target.closest && e.target.closest('.ctl-hist-mark');
          const which = t ? t.getAttribute('data-m') : nearestMark((e.clientX - r.left - el.clientLeft) / el.clientWidth * 255, val, list);
          startDrag(e, el, which);
        });
        el.addEventListener('pointermove', e => { if (down && g && g.el === el && !aborted) drag(e); });
        el.addEventListener('pointerup', e => {
          if (!down || !g || g.el !== el) return; down = false; try { el.releasePointerCapture(e.pointerId); } catch (_) {}
          if (!aborted) { drag(e); commit(); } active = null; show();
        });
        el.addEventListener('pointercancel', () => { if (!down || !g || g.el !== el) return; down = false; cancel(); active = null; show(); });
        /* Doppelklick: durch das Pointer-Capture landet er auf der Leiste, nicht auf der Marke; Marke aus dem Ziel oder der Naehe bestimmen */
        el.addEventListener('dblclick', e => {
          const r = el.getBoundingClientRect(), t = e.target.closest && e.target.closest('.ctl-hist-mark');
          if (el === plot) return;
          def(t ? t.getAttribute('data-m') : nearestMark((e.clientX - r.left - el.clientLeft) / el.clientWidth * 255, val, list));
        });
      };
      bind(plot, ['black', 'mid', 'white']); bind(rail, ['black', 'mid', 'white']); if (rail2) bind(rail2, ['outBlack', 'outWhite']);
      const def = w => { begin('dbl'); const d = defaults(); preview(w === 'mid' ? Object.assign({}, val, { gamma: 1 }) : Object.assign({}, val, { [w]: d[w] }), w); commit(); };
      marks.forEach(w => {
        const e = markEl[w];
        e.addEventListener('focus', () => { if (!down) { active = w; show(); } });
        e.addEventListener('blur', () => { if (session && session.via === 'key') commit(); if (!down) { active = null; show(); } });
        e.addEventListener('keydown', ev => {
          if (ev.ctrlKey || ev.altKey || ev.metaKey) return;
          if (ev.key === 'Enter') { if (session) { ev.preventDefault(); commit(); } return; }
          if (ev.key === 'Escape') { if (session) { ev.preventDefault(); ev.stopPropagation(); cancel(); } return; }
          if (ev.key === 'Home') { ev.preventDefault(); def(w); return; }
          const dir = ev.key === 'ArrowRight' || ev.key === 'ArrowUp' ? 1 : ev.key === 'ArrowLeft' || ev.key === 'ArrowDown' ? -1 : 0;
          if (!dir) return; ev.preventDefault();
          begin('key'); preview(nudgeMark(val, w, dir, ev.shiftKey), w);
        });
        e.addEventListener('keyup', ev => { if (session && session.via === 'key' && /^Arrow/.test(ev.key)) commit(); });
      });
      const onDocKey = e => { if (e.key === 'Escape' && down && session) { aborted = true; cancel(); active = null; show(); } };
      doc.addEventListener('keydown', onDocKey, true);
      /* ---- Auto ---- */
      function auto() {
        if (o.onAuto) { o.onAuto(); return true; }   /* die App setzt Auto selbst (eigener Verlaufsschritt, Meldung) */
        const tone = o.tone || root.DotTone, r = autoValues(hist, val, tone);
        if (!r) { if (o.onAutoFail) o.onAutoFail(); return false; }
        if (session) commit(); begin('auto'); preview(r, 'auto'); commit(); return true;
      }
      autoBtn.addEventListener('click', auto);
      wrap.addEventListener('keydown', e => {
        if ((e.key === 'a' || e.key === 'A') && !e.ctrlKey && !e.altKey && !e.metaKey && !(e.target.tagName === 'INPUT')) { e.preventDefault(); auto(); }
      });
      /* ---- Zahlenfelder ---- */
      marks.forEach(w => {
        const i = inp[w];
        const apply = () => {
          const t = String(i.value).replace(/−/g, '-').replace(/\s+/g, '').match(/^[-+]?(?:\d+[.,]?\d*|[.,]\d+)/);
          if (!t) { i.setAttribute('aria-invalid', 'true'); return; }
          const n = parseFloat(t[0].replace(',', '.')); if (!isFinite(n)) { i.setAttribute('aria-invalid', 'true'); return; }
          const nv = w === 'mid' ? setMark(val, 'gamma', n) : setMark(val, w, n);
          if (!same(nv, val)) { begin('num'); preview(nv, w); commit(); } else show();
        };
        i.addEventListener('keydown', e => {
          e.stopPropagation();
          if (e.key === 'Enter') { e.preventDefault(); apply(); i.blur(); }
          else if (e.key === 'Escape') { e.preventDefault(); i.value = numText(w, val); i.blur(); }
          else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const nv = nudgeMark(val, w, e.key === 'ArrowUp' ? 1 : -1, e.shiftKey); i.value = numText(w, nv); i.select(); }
        });
        i.addEventListener('blur', () => { if (!dead) apply(); });
        i.addEventListener('focus', () => i.select());
      });
      let ro = null;
      if (root.ResizeObserver) { ro = new root.ResizeObserver(() => { wcv._ok = false; if (wcv2) wcv2._ok = false; schedule(); }); ro.observe(plot); }
      show();
      return {
        set(v) { if (session || !v) return; val = Object.assign({}, val, v); show(); },
        get() { return copy(); },
        setHist(h) { hist = h; srcNorm = null; schedule(); },
        auto,
        destroy() { dead = true; if (ro) ro.disconnect(); doc.removeEventListener('keydown', onDocKey, true); wrap.remove(); }
      };
    };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotCtlHist = API;
  if (typeof window !== 'undefined') window.DotCtlHist = API;
})(typeof self !== 'undefined' ? self : this);
