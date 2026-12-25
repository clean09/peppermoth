'use strict';
/* Peppermoth - Stufe 13 F1: Einbau der Bedienelemente in die Seitenleiste (window.DotCtlBind).
   Verdrahtet ctlstrip.js (Bildleiste), ctlxy.js (Zwei-Achsen-Feld) und ctlhist.js (Tonwerte am Histogramm) mit den vorhandenen Reglern.
   Grundsatz: Der alte Regler (slider() in app.js) bleibt das Modell. Er wird mitgebaut, aber nicht angezeigt; die neuen Elemente stellen ihn per 'input'-Ereignis,
   so laufen Schluessel (setKey), Modulation, Zahl tippen und alle Anzeigen unveraendert ueber onSet(). Wo ein Pfad Schluessel oder Modulation hat, klappt "Feinregler" von selbst auf:
   dort stehen die alten Regler mit ihren Knoepfen weiter bereit.
   Verlauf: eine Geste = ein Schritt. begin() sichert den Stand und haelt den Verlauf an, end() schliesst ihn (stellt eine verworfene Geste den Wert her, entsteht kein Schritt).
   Teil 1 (rein, per Node testbar): sameWithout, hasKeyOrMod, pickMode.  Teil 2 (Browser): init(ctx), strip(row), xy(par, spec), levels(par, spec).
   ctx = { S(), h, slider(par, path, label, min, max, step, opts), clone, setPath, getPath, begin(), end(), keys() -> Text der Schluessel, restoreKeys(text, paths), thumb(state, canvas, {w,h,t,tag}) -> Promise, busy(), ver(), src(), autoTone() } */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B2: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);   /* i18n-done */
  /* ---------- Teil 1: rein ---------- */
  /* Hat einer der Pfade Schluessel oder Modulation? */
  function hasKeyOrMod(S, paths) {
    return paths.some(p => !!(S && ((S.keys && S.keys[p] && S.keys[p].length) || (S.mod && S.mod[p]))));
  }
  /* Zustand als Text ohne den Wert eines Pfades (zum Erkennen, ob sich die Leistenvorschauen ueberholt haben) */
  function sameKey(S, path, clone, setPath) {
    const c = clone(S); setPath(c, path, 0); return JSON.stringify(c);
  }
  const API = { hasKeyOrMod, sameKey };

  /* ---------- Teil 2: Browser ---------- */
  if (typeof document !== 'undefined') {
    let C = null; const open = {};   /* "Feinregler" je Block: Zustand ueber Neuaufbauten hinweg */
    API.init = function (ctx) { C = ctx; };
    API.ctx = () => C;   /* fuer Messskripte */
    const mk = (tag, cls, attrs) => { const e = document.createElement(tag); if (cls) e.className = cls; if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
    const rangeOf = row => row.querySelector('input[type=range]');
    /* Wert in den alten Regler schreiben (loest dessen input-Ereignis aus: onSet, Schluessel, Anzeige); gleiche Werte werden nicht erneut gesetzt */
    function drive(row, v) { const inp = rangeOf(row); if (!inp || +inp.value === v) return; inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); }
    const hist = { ver: -1, h: null };
    function sourceHist() {
      const ver = C.ver();
      if (hist.ver === ver && hist.h) return hist.h;
      let h = new Uint32Array(256);
      try { const si = C.src(); if (si && si.el && window.DotTone && C.S().src.kind !== 'gen') h = DotTone.histogram(DotTone.read(si.el, si.w, si.h)); } catch (e) { /* Quelle nicht lesbar: leeres Histogramm */ }
      hist.ver = ver; hist.h = h; return h;
    }
    /* Block: Element oben, darunter "Feinregler" mit den alten Reglern */
    function toggle(key, paths, legacy, title) {
      const km = hasKeyOrMod(C.S(), paths), memo = open[key] != null ? open[key] : km;
      const t = mk('button', 'ctl-more', { type: 'button', 'aria-expanded': String(memo) }), lab = mk('span'); lab.textContent = tr('Feinregler'); t.title = title; t.append(lab);
      if (km) { const em = mk('em'); em.textContent = 'animiert'; t.append(em); }
      legacy.hidden = !memo;
      t.addEventListener('click', () => { const o = legacy.hidden; legacy.hidden = !o; open[key] = o; t.setAttribute('aria-expanded', String(o)); });
      return t;
    }
    function block(par, key, paths, fine) {
      const b = mk('div', 'ctl-block'), host = mk('div', 'ctl-host'), legacy = fine ? fine.legacy : mk('div', 'ctl-legacy');
      if (fine) b.append(host); else b.append(host, toggle(key, paths, legacy, tr('Die einzelnen Regler dieses Blocks')), legacy);
      par.append(b);
      return { b, host, legacy };
    }
    /* Gemeinsamer Feinregler-Block fuer mehrere Elemente untereinander (Labor-Knoten): spec.fine = API.fine(); nach den Elementen fine.attach(par, key, paths) */
    API.fine = function () {
      const legacy = mk('div', 'ctl-legacy');
      return { legacy, attach: (par, key, paths) => { if (!C) return; const blk = mk('div', 'ctl-block'); blk.append(toggle(key, paths, legacy, tr('Die einzelnen Regler dieses Knotens')), legacy); par.append(blk); } };
    };
    /* Eine verworfene Geste (Esc, Hover verlassen) laesst auch neu angelegte Schluessel nicht stehen: Stand der Schluessel bei begin merken und bei onCancel zuruecksetzen */
    function gesture(paths) {
      let snap = null;
      return { onBegin: () => { snap = C.keys ? C.keys() : null; C.begin(); }, onCommit: () => { snap = null; C.end(); },
        onCancel: () => { if (snap !== null && C.keys && C.restoreKeys && C.keys() !== snap) C.restoreKeys(snap, paths); snap = null; C.end(); } };
    }

    /* ---- Bildleiste an einer Reglerzeile ---- */
    API.strip = function (row, o) {
      if (!C || !row || row.querySelector('.ctl-strip')) return null;
      o = o || {};
      const inp = rangeOf(row), sl = row.querySelector('.sl'), path = row.dataset.path;
      if (!inp || !sl || !path || !window.DotCtlStrip) return null;
      const min = +inp.min, max = +inp.max, step = +inp.step || 1, lab = row.querySelector('label'), host = mk('div', 'ctl-host');
      sl.hidden = true; row.append(host);
      let sig = null, ctl = null;
      const ro = Object.assign(gesture([path]), {
        label: lab ? lab.textContent : path, value: +inp.value, min, max, step, tiles: o.tiles || 7, bare: true, lazy: true, crop: o.crop || 0.2, aspect: 1.15,
        render: (v, w, h) => {
          if (C.busy()) return Promise.resolve(null);
          const st = C.clone(C.S()); C.setPath(st, path, v); const cv = document.createElement('canvas');
          return C.thumb(st, cv, { w, h, t: 2, tag: 'ctl' }).then(r => r === 'ok' ? cv : null, () => null);
        },
        onInput: v => drive(row, v)
      });
      ctl = DotCtlStrip.mount(host, ro);
      inp.addEventListener('input', () => ctl.set(+inp.value));   /* Zahl getippt, Einzelregler, Neuaufbau */
      /* Vorschauen veralten, wenn sich anderes am Bild geaendert hat: beim Hineinfahren pruefen */
      const check = () => { const s = sameKey(C.S(), path, C.clone, C.setPath) + '|' + C.ver(); if (sig !== null && s !== sig) { sig = s; ctl.invalidate(); } else { sig = s; ctl.activate(); } };
      host.addEventListener('pointerenter', check); host.addEventListener('focusin', check);
      sig = sameKey(C.S(), path, C.clone, C.setPath) + '|' + C.ver();
      return ctl;
    };

    /* ---- Zwei-Achsen-Feld: spec = { key, x: {path,label,min,max,step,def,unit}, y: {...} } ---- */
    API.xy = function (par, spec) {
      if (!C || !window.DotCtlXY) return null;
      const X = spec.x, Y = spec.y, B = block(par, spec.key || X.path, [X.path, Y.path], spec.fine);
      const rx = C.slider(B.legacy, X.path, X.label, X.min, X.max, X.step, { def: X.def, unit: X.unit }), ry = C.slider(B.legacy, Y.path, Y.label, Y.min, Y.max, Y.step, { def: Y.def, unit: Y.unit });
      const ix = rangeOf(rx), iy = rangeOf(ry);
      const ctl = DotCtlXY.mount(B.host, Object.assign(gesture([X.path, Y.path]), {
        side: true, label: tr('{x} und {y}', { x: X.label, y: Y.label }), value: { x: +ix.value, y: +iy.value },
        x: { min: X.min, max: X.max, step: X.step, label: X.label, def: X.def, unit: X.unit || '' }, y: { min: Y.min, max: Y.max, step: Y.step, label: Y.label, def: Y.def, unit: Y.unit || '' },
        onInput: v => { drive(rx, v.x); drive(ry, v.y); }
      }));
      const sync = () => ctl.set({ x: +ix.value, y: +iy.value });
      ix.addEventListener('input', sync); iy.addEventListener('input', sync);
      return ctl;
    };

    /* ---- Tonwerte: spec = { key, black: {path,min,max,step,def}, gamma: {...}, white: {...}, label } ---- */
    API.levels = function (par, spec) {
      if (!C || !window.DotCtlHist) return null;
      const A = spec.black, G = spec.gamma, W = spec.white, B = block(par, spec.key || A.path, [A.path, G.path, W.path], spec.fine);
      const rb = C.slider(B.legacy, A.path, A.label, A.min, A.max, A.step, { def: A.def }), rg = C.slider(B.legacy, G.path, G.label, G.min, G.max, G.step, { def: G.def }), rw = C.slider(B.legacy, W.path, W.label, W.min, W.max, W.step, { def: W.def });
      const ib = rangeOf(rb), ig = rangeOf(rg), iw = rangeOf(rw);
      const ctl = DotCtlHist.mount(B.host, Object.assign(gesture([A.path, G.path, W.path]), {
        label: spec.label || tr('Tonwerte'), output: false, hist: sourceHist(), tone: root.DotTone,
        value: { black: +ib.value, gamma: +ig.value, white: +iw.value },
        onInput: v => { drive(rb, v.black); drive(rg, v.gamma); drive(rw, v.white); },
        onAuto: () => { if (C.autoTone) C.autoTone(); }
      }));
      const sync = () => ctl.set({ black: +ib.value, gamma: +ig.value, white: +iw.value });
      [ib, ig, iw].forEach(i => i.addEventListener('input', sync));
      return ctl;
    };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotCtlBind = API;
  if (typeof window !== 'undefined') window.DotCtlBind = API;
})(typeof self !== 'undefined' ? self : this);
