'use strict';
/* DOT LAB - Stufe 8b B: Zahl am Regler zum Tippen (window.DotNum).
   Teil 1 (rein, per Node testbar): parse(text, min, max, step) und nudge(v, dir, big, min, max, step).
   Teil 2 (Browser): attach(outEl, rangeEl, opt) - ein Klick (oder Eingabetaste) auf die Zahl ersetzt sie durch ein Eingabefeld
     an gleicher Stelle; Eingabetaste/Tab/Fokusverlust uebernimmt, Esc bricht ab, Pfeile +-Schritt, mit Umschalt x10.
     Uebernommen wird ueber das normale 'input'-Ereignis des Reglers (ein Wert = ein Verlaufsschritt, wie beim Ziehen);
     opt.set(v) ersetzt das, opt.begin()/opt.end() klammern die Uebernahme (z. B. Verlauf anhalten). */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B2: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);   /* i18n-done */
  const dec = st => { const s = String(st); if (s.indexOf('e-') >= 0) return +s.split('e-')[1]; return s.includes('.') ? s.split('.')[1].length : 0; };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  /* auf den Rasterschritt runden (vom Minimum aus gezaehlt, wie der Browser beim Regler), ohne Fliesskomma-Rauschen */
  function snap(v, min, max, step) {
    v = clamp(v, min, max);
    if (!(step > 0)) return v;
    let r = min + Math.round((v - min) / step) * step;
    if (r > max) r = min + Math.floor((max - min) / step + 1e-9) * step;
    return +clamp(r, min, max).toFixed(Math.min(10, dec(step) + dec(min)));
  }
  /* Text -> Zahl oder null. Komma und Punkt als Dezimaltrenner, Einheit/Leerzeichen am Rand ignoriert. */
  function parse(text, min, max, step) {
    if (text == null) return null;
    const m = String(text).replace(/−/g, '-').replace(/\s+/g, '').match(/^[-+]?(?:\d+[.,]?\d*|[.,]\d+)/);
    if (!m) return null;
    const v = parseFloat(m[0].replace(',', '.'));
    if (!isFinite(v)) return null;
    return snap(v, min, max, step);
  }
  function nudge(v, dir, big, min, max, step) { return snap(v + dir * step * (big ? 10 : 1), min, max, step); }
  const API = { parse, nudge, snap, dec };

  if (typeof document !== 'undefined') {
    API.attach = function (out, rng, opt) {
      opt = opt || {};
      out.classList.add('numb');
      out.tabIndex = 0; out.setAttribute('role', 'button');
      out.title = out.title || tr('Klicken und Wert tippen');
      let ed = null;
      const k = opt.scale || 1;   /* Anzeige = Wert x scale (z. B. 100 bei "50 %" fuer 0.5) */
      const lim = () => ({ min: +rng.min * k, max: +rng.max * k, step: (+rng.step || 1) * k });
      const fix = x => +(+x).toFixed(10);
      const set = v => {
        if (opt.begin) opt.begin();
        if (opt.set) opt.set(v); else { rng.value = v; rng.dispatchEvent(new Event('input', { bubbles: true })); }
        if (opt.end) opt.end();
      };
      function open() {
        if (ed) return;
        const L = lim(), inp = document.createElement('input');
        inp.type = 'text'; inp.className = 'numin'; inp.inputMode = 'decimal'; inp.autocomplete = 'off'; inp.spellcheck = false;
        inp.value = fix(+rng.value * k).toFixed(dec(fix(L.step)));
        inp.setAttribute('aria-label', tr('{regler} tippen, {min} bis {max}', { regler: rng.getAttribute('aria-label') || tr('Wert'), min: fix(L.min), max: fix(L.max) }));
        ed = inp; let done = false;
        const close = (apply, refocus) => {
          if (done) return; done = true;
          if (apply) { const p = parse(inp.value, L.min, L.max, L.step), v = p == null ? null : fix(p / k); if (v != null && v !== +rng.value) set(v); }
          ed = null; inp.remove(); out.hidden = false;
          if (refocus) out.focus({ preventScroll: true });
        };
        inp.addEventListener('keydown', e => {
          e.stopPropagation();
          if (e.key === 'Enter') { e.preventDefault(); close(true, true); }
          else if (e.key === 'Escape') { e.preventDefault(); close(false, true); }
          else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const cur = parse(inp.value, L.min, L.max, L.step), base = cur == null ? fix(+rng.value * k) : cur;
            inp.value = nudge(base, e.key === 'ArrowUp' ? 1 : -1, e.shiftKey, L.min, L.max, L.step).toFixed(dec(fix(L.step))); inp.select();
          }
        });
        inp.addEventListener('blur', () => close(true, false));
        inp.addEventListener('pointerdown', e => e.stopPropagation());
        out.hidden = true; out.after(inp); inp.focus(); inp.select();
      }
      out.addEventListener('click', e => { e.preventDefault(); open(); });
      out.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
      return { open };
    };
    /* Tastatur am Regler: Umschalt+Pfeil und Bild auf/ab = x10 Schritte (Pfeile und Pos1/Ende macht der Browser selbst). */
    API.keys = function (rng, opt) {
      rng.addEventListener('keydown', e => {
        const dir = e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'PageUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'PageDown' ? -1 : 0;
        if (!dir || !(e.shiftKey || e.key === 'PageUp' || e.key === 'PageDown') || e.ctrlKey || e.altKey || e.metaKey) return;
        e.preventDefault(); e.stopPropagation();
        const min = +rng.min, max = +rng.max, step = +rng.step || 1, v = nudge(+rng.value, dir, true, min, max, step);
        if (v !== +rng.value) { rng.value = v; rng.dispatchEvent(new Event('input', { bubbles: true })); rng.dispatchEvent(new Event('change', { bubbles: true })); }
      });
    };
  }

  root.DotNum = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : this);
