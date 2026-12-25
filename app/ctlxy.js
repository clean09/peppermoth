'use strict';
/* DotLab - Stufe 13 F1: Zwei-Achsen-Feld (window.DotCtlXY).
   Quadratisches Feld fuer zwei zusammengehoerige Werte (Kontrast x Helligkeit, Winkel x Abstand ...). Griff ziehen (Pointer Events mit Capture: Maus, Touch, Stift),
   Doppelklick = Standard, Umschalt = nur eine Achse (die mit dem groesseren Weg), Pfeiltasten (Umschalt = grosser Schritt), Esc verwirft, zwei Zahlenfelder zum Tippen.
   Eine Geste = onBegin(start), onInput({x,y}) je Bewegung, dann genau eines von onCommit({x,y}, start) oder onCancel(start).
   Teil 1 (rein): snap, parse, toPoint, fromPoint, lockAxis, nudgeXY, gridLines, fmtNum.  Teil 2 (Browser): mount(container, opt) -> { set({x,y}), get(), destroy() }.
   opt = { x: {min,max,step,label,def,format,unit}, y: {...}, value: {x,y}, label, onBegin, onInput, onCommit, onCancel }. Y waechst nach oben. Stil siehe ctl.css. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B2: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);   /* i18n-done */
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const dec = st => { const s = String(st); if (s.indexOf('e-') >= 0) return +s.split('e-')[1]; return s.includes('.') ? s.split('.')[1].length : 0; };

  /* ---------- Teil 1: rein ---------- */
  function snap(v, min, max, step) {
    v = clamp(v, min, max);
    if (!(step > 0)) return v;
    let r = min + Math.round((v - min) / step) * step;
    if (r > max) r = min + Math.floor((max - min) / step + 1e-9) * step;
    return +clamp(r, min, max).toFixed(Math.min(10, dec(step) + dec(min)));
  }
  function parse(text, min, max, step) {
    if (text == null) return null;
    const m = String(text).replace(/−/g, '-').replace(/\s+/g, '').match(/^[-+]?(?:\d+[.,]?\d*|[.,]\d+)/);
    if (!m) return null;
    const v = parseFloat(m[0].replace(',', '.'));
    return isFinite(v) ? snap(v, min, max, step) : null;
  }
  const fmtNum = (v, step) => (+v).toFixed(dec(step)).replace('.', globalThis.I18n.decimal);
  /* Wert -> Punkt im Feld (Pixel; y waechst im Feld nach unten, im Wert nach oben) */
  function toPoint(v, w, h, X, Y) {
    return { px: X.max > X.min ? (v.x - X.min) / (X.max - X.min) * w : 0, py: Y.max > Y.min ? (1 - (v.y - Y.min) / (Y.max - Y.min)) * h : 0 };
  }
  /* Punkt -> Wert (gerundet, geklemmt) */
  function fromPoint(px, py, w, h, X, Y) {
    return { x: snap(X.min + clamp(px / w, 0, 1) * (X.max - X.min), X.min, X.max, X.step), y: snap(Y.min + (1 - clamp(py / h, 0, 1)) * (Y.max - Y.min), Y.min, Y.max, Y.step) };
  }
  /* Umschalt: welche Achse zaehlt, aus dem Weg seit dem Start; null, solange der Weg unter der Schwelle bleibt */
  function lockAxis(dx, dy, thr) { thr = thr == null ? 4 : thr; if (Math.max(Math.abs(dx), Math.abs(dy)) < thr) return null; return Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y'; }
  /* Pfeiltaste -> neuer Wert; Umschalt = 10 Schritte */
  function nudgeXY(v, key, big, X, Y) {
    const f = big ? 10 : 1; let x = v.x, y = v.y;
    if (key === 'ArrowLeft') x -= X.step * f; else if (key === 'ArrowRight') x += X.step * f;
    else if (key === 'ArrowDown') y -= Y.step * f; else if (key === 'ArrowUp') y += Y.step * f; else return v;
    return { x: snap(x, X.min, X.max, X.step), y: snap(y, Y.min, Y.max, Y.step) };
  }
  /* Rasterlinien in 0..100 (Prozent): n Teile, jede zweite kraeftig */
  function gridLines(n) { const out = []; for (let i = 1; i < n; i++) out.push({ p: i / n * 100, major: n % 2 === 0 && i === n / 2 }); return out; }
  const API = { snap, parse, fmtNum, toPoint, fromPoint, lockAxis, nudgeXY, gridLines, dec };

  /* ---------- Teil 2: Browser ---------- */
  if (typeof document !== 'undefined') {
    API.mount = function (container, o) {
      const doc = container.ownerDocument || document;
      o = Object.assign({ label: '', value: null, grid: 8 }, o);
      const X = Object.assign({ min: 0, max: 100, step: 1, label: 'X', def: null, unit: '' }, o.x), Y = Object.assign({ min: 0, max: 100, step: 1, label: 'Y', def: null, unit: '' }, o.y);
      const fx = v => (X.format ? X.format(v) : fmtNum(v, X.step)) + (X.unit || ''), fy = v => (Y.format ? Y.format(v) : fmtNum(v, Y.step)) + (Y.unit || '');
      const mk = (tag, cls, attrs) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
      const iv = o.value || { x: X.def != null ? X.def : (X.min + X.max) / 2, y: Y.def != null ? Y.def : (Y.min + Y.max) / 2 };
      let val = { x: snap(iv.x, X.min, X.max, X.step), y: snap(iv.y, Y.min, Y.max, Y.step) };
      let session = null, down = false, aborted = false, g = null, dead = false, pend = null;   /* pend: ein Klick mit Sprung wartet kurz auf einen zweiten (Doppelklick = ein Verlaufsschritt) */
      const CLICK_MS = 350;
      const defVal = () => ({ x: X.def != null ? snap(X.def, X.min, X.max, X.step) : val.x, y: Y.def != null ? snap(Y.def, Y.min, Y.max, Y.step) : val.y });
      const flushPend = () => { if (!pend) return; clearTimeout(pend.timer); pend = null; commit(); };

      const wrap = mk('div', 'ctl ctl-xy' + (o.side ? ' is-side' : ''));
      const field = mk('div', 'ctl-xy-field', { role: 'group', 'aria-label': o.label || tr('{x} und {y}', { x: X.label, y: Y.label }) });
      const NS = 'http://www.w3.org/2000/svg', svg = doc.createElementNS(NS, 'svg'); svg.setAttribute('class', 'ctl-xy-grid'); svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true');
      gridLines(o.grid).forEach(l => {
        const a = doc.createElementNS(NS, 'line'), b = doc.createElementNS(NS, 'line'), c = l.major ? 'is-major' : '';
        a.setAttribute('x1', l.p); a.setAttribute('x2', l.p); a.setAttribute('y1', 0); a.setAttribute('y2', 100);
        b.setAttribute('y1', l.p); b.setAttribute('y2', l.p); b.setAttribute('x1', 0); b.setAttribute('x2', 100);
        if (c) { a.setAttribute('class', c); b.setAttribute('class', c); } svg.append(a, b);
      });
      const hx = mk('i', 'ctl-xy-hx'), vy = mk('i', 'ctl-xy-vy'), lx = mk('span', 'ctl-xy-lx'), ly = mk('span', 'ctl-xy-ly'), defMark = mk('i', 'ctl-xy-def');
      const handle = mk('div', 'ctl-xy-handle', { role: 'slider', tabindex: '0', 'aria-label': o.label || tr('{x} und {y}', { x: X.label, y: Y.label }), 'aria-roledescription': tr('Zwei-Achsen-Feld'), 'aria-valuemin': String(X.min), 'aria-valuemax': String(X.max) });
      field.append(svg, hx, vy, defMark, lx, ly, handle);
      if (X.def != null && Y.def != null) { const p = toPoint({ x: X.def, y: Y.def }, 100, 100, X, Y); defMark.style.setProperty('--dx', p.px + '%'); defMark.style.setProperty('--dy', p.py + '%'); } else defMark.hidden = true;

      const nums = mk('div', 'ctl-xy-nums');
      const field2 = (ax, A, which) => {
        const w = mk('label', 'ctl-num-wrap'), s = mk('span'), inp = mk('input', 'ctl-num', { type: 'text', inputmode: 'decimal', autocomplete: 'off', spellcheck: 'false' });
        s.textContent = A.label; inp.setAttribute('aria-label', tr('{regler} tippen, {min} bis {max}', { regler: A.label, min: (which === 'x' ? fx : fy)(A.min), max: (which === 'x' ? fx : fy)(A.max) })); w.append(s, inp); nums.append(w); return inp;
      };
      const nx = field2('x', X, 'x'), ny = field2('y', Y, 'y');
      wrap.append(field, nums); container.append(wrap);

      function show() {
        const p = toPoint(val, 100, 100, X, Y);
        field.style.setProperty('--px', p.px + '%'); field.style.setProperty('--py', p.py + '%');
        lx.textContent = X.label + ' ' + fx(val.x); ly.textContent = Y.label + ' ' + fy(val.y);
        handle.setAttribute('aria-valuenow', String(val.x)); handle.setAttribute('aria-valuetext', X.label + ' ' + fx(val.x) + ', ' + Y.label + ' ' + fy(val.y));
        if (doc.activeElement !== nx) nx.value = fmtNum(val.x, X.step); if (doc.activeElement !== ny) ny.value = fmtNum(val.y, Y.step);
        nx.removeAttribute('aria-invalid'); ny.removeAttribute('aria-invalid');
      }
      /* Das Feld bekommt die Werte ueber px/py am Wrapper; die Hilfslinien lesen sie dort */
      const live = on => wrap.classList.toggle('is-live', on);
      function begin(via) { if (pend) flushPend(); if (session) return; session = { base: { x: val.x, y: val.y }, via }; live(true); if (o.onBegin) o.onBegin({ x: val.x, y: val.y }); }
      function preview(v) { if (session && session.sent && v.x === val.x && v.y === val.y) return; val = { x: v.x, y: v.y }; if (session) session.sent = true; show(); if (o.onInput) o.onInput({ x: val.x, y: val.y }); }
      function commit() {
        if (!session) return; const s = session; session = null; live(false);
        if (val.x === s.base.x && val.y === s.base.y) { if (o.onCancel) o.onCancel(s.base); } else if (o.onCommit) o.onCommit({ x: val.x, y: val.y }, s.base);
        show();
      }
      function cancel() {
        if (!session) return; const s = session; session = null; live(false);
        const ch = val.x !== s.base.x || val.y !== s.base.y; val = { x: s.base.x, y: s.base.y }; show();
        if (ch && o.onInput) o.onInput({ x: val.x, y: val.y }); if (o.onCancel) o.onCancel(s.base);
      }
      const rect = () => field.getBoundingClientRect();
      const local = e => { const r = rect(); return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height }; };
      function target(e) {
        const l = local(e), px = l.x + g.ox, py = l.y + g.oy;
        let v = fromPoint(px, py, l.w, l.h, X, Y);
        if (e.shiftKey) {
          const ax = g.axis || lockAxis(l.x - g.sx, l.y - g.sy);
          g.axis = ax; if (ax === 'x') v.y = g.base.y; else if (ax === 'y') v.x = g.base.x; else v = { x: g.base.x, y: g.base.y };
        } else g.axis = null;
        return v;
      }
      field.addEventListener('pointerdown', e => {
        if (e.button > 0) return;
        if (session && session.via === 'key') commit();
        down = true; aborted = false; handle.focus({ preventScroll: true });
        try { field.setPointerCapture(e.pointerId); } catch (_) {}
        const l = local(e);
        if (pend) {   /* zweiter Klick kurz nach einem Sprung-Klick: Doppelklick = Standard, in derselben Sitzung (ein Verlaufsschritt vom Stand vor dem ersten Klick aus) */
          const near = Math.hypot(l.x - pend.x, l.y - pend.y) < 10;
          if (near) { clearTimeout(pend.timer); pend = null; preview(defVal()); commit(); aborted = true; e.preventDefault(); return; }
          flushPend();
        }
        const hp = toPoint(val, l.w, l.h, X, Y), onH = Math.hypot(hp.px - l.x, hp.py - l.y) < 22;
        g = { t0: e.timeStamp, moved: 0, sx: l.x, sy: l.y, ox: onH || e.shiftKey ? hp.px - l.x : 0, oy: onH || e.shiftKey ? hp.py - l.y : 0, base: { x: val.x, y: val.y }, axis: null };
        begin('pointer'); preview(e.shiftKey && !onH ? val : target(e));
        e.preventDefault();
      });
      field.addEventListener('pointermove', e => { if (down && !aborted) { const l = local(e); if (g) g.moved = Math.max(g.moved, Math.hypot(l.x - g.sx, l.y - g.sy)); preview(target(e)); } });
      field.addEventListener('pointerup', e => {
        if (!down) return; down = false; try { field.releasePointerCapture(e.pointerId); } catch (_) {}
        if (!aborted) {
          preview(target(e));
          const l = local(e), click = g && g.moved < 4 && e.timeStamp - g.t0 < CLICK_MS && session && session.via === 'pointer' && (val.x !== session.base.x || val.y !== session.base.y);
          if (click) pend = { x: l.x, y: l.y, timer: setTimeout(() => { pend = null; commit(); }, CLICK_MS) }; else commit();
        }
      });
      field.addEventListener('pointercancel', () => { if (!down) return; down = false; cancel(); });
      field.addEventListener('pointerleave', () => { if (pend && !down) flushPend(); });
      field.addEventListener('dblclick', () => {
        const d = { x: X.def != null ? X.def : val.x, y: Y.def != null ? Y.def : val.y };
        begin('dbl'); preview({ x: snap(d.x, X.min, X.max, X.step), y: snap(d.y, Y.min, Y.max, Y.step) }); commit();
      });
      const onDocKey = e => { if (e.key === 'Escape' && down && session) { aborted = true; cancel(); } };
      doc.addEventListener('keydown', onDocKey, true);
      handle.addEventListener('keydown', e => {
        if (e.ctrlKey || e.altKey || e.metaKey) return;
        if (e.key === 'Enter') { if (session) { e.preventDefault(); commit(); } return; }
        if (e.key === 'Escape') { if (session) { e.preventDefault(); e.stopPropagation(); cancel(); } return; }
        if (e.key === 'Home') { e.preventDefault(); begin('key'); preview({ x: X.def != null ? snap(X.def, X.min, X.max, X.step) : val.x, y: Y.def != null ? snap(Y.def, Y.min, Y.max, Y.step) : val.y }); commit(); return; }
        if (!/^Arrow(Left|Right|Up|Down)$/.test(e.key)) return;
        e.preventDefault(); begin('key'); preview(nudgeXY(val, e.key, e.shiftKey, X, Y));
      });
      handle.addEventListener('keyup', e => { if (session && session.via === 'key' && /^Arrow/.test(e.key)) commit(); });
      handle.addEventListener('blur', () => { if (session && session.via === 'key') commit(); });

      const bindNum = (inp, A, axis) => {
        const apply = () => {
          const p = parse(inp.value, A.min, A.max, A.step);
          if (p == null) { inp.setAttribute('aria-invalid', 'true'); return; }
          if (p !== val[axis]) { begin('num'); preview(axis === 'x' ? { x: p, y: val.y } : { x: val.x, y: p }); commit(); } else show();
        };
        inp.addEventListener('keydown', e => {
          e.stopPropagation();
          if (e.key === 'Enter') { e.preventDefault(); apply(); inp.blur(); }
          else if (e.key === 'Escape') { e.preventDefault(); inp.value = fmtNum(val[axis], A.step); inp.blur(); }
          else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const c = parse(inp.value, A.min, A.max, A.step), b = c == null ? val[axis] : c; inp.value = fmtNum(snap(b + (e.key === 'ArrowUp' ? 1 : -1) * A.step * (e.shiftKey ? 10 : 1), A.min, A.max, A.step), A.step); inp.select(); }
        });
        inp.addEventListener('blur', () => { if (!dead) apply(); });
        inp.addEventListener('focus', () => inp.select());
      };
      bindNum(nx, X, 'x'); bindNum(ny, Y, 'y');
      show();
      return {
        set(v) { if (session || !v) return; val = { x: snap(v.x != null ? v.x : val.x, X.min, X.max, X.step), y: snap(v.y != null ? v.y : val.y, Y.min, Y.max, Y.step) }; show(); },
        get() { return { x: val.x, y: val.y }; },
        destroy() { dead = true; if (pend) flushPend(); doc.removeEventListener('keydown', onDocKey, true); wrap.remove(); }
      };
    };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotCtlXY = API;
  if (typeof window !== 'undefined') window.DotCtlXY = API;
})(typeof self !== 'undefined' ? self : this);
