'use strict';
/* DOT LAB - Stufe 12 G, J12: Rückgängig als Bildstreifen (window.DotUndoStrip).
   Die letzten 20 Verlaufsstände als kleine Bilder in einem Streifen unter der Vorschau. Ein Klick springt dorthin: derselbe Weg wie Rückgängig/Wiederholen
   (kein neuer Verlaufseintrag, Wiederholen bleibt möglich). Die Bilder entstehen träge (eines je Takt), nur solange der Streifen offen ist, und werden
   zwischengespeichert (Schlüssel: Prüfsumme des Zustands + Bild-Version). Esc schließt. Einstieg: Knopf neben Rückgängig/Wiederholen und Befehlspalette.
   "Zwei mischen" aus dem Konzept entfällt (kein sinnvoller Mischweg zwischen zwei Zuständen).
   Teil 1 ist rein (Node-Test tests/undostrip.test.js). app.js liefert DotLab.hist = { len, pos, at, jump, ver } und ruft changed() aus updUndo. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 A: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);
  const N = 20, TW = 96, TH = 60, CACHE_MAX = 80;

  /* ---------- Teil 1: rein ---------- */
  /* Fenster der angezeigten Stände: höchstens n, enthält pos; bevorzugt die letzten */
  function windowOf(len, pos, n) {
    n = n || N; if (len <= n || pos >= len - n) return { from: Math.max(0, len - n), to: len };
    const from = Math.max(0, pos - 9); return { from, to: from + n };
  }
  function fnv(s) { let x = 0x811c9dc5; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 0x01000193) >>> 0; } return x.toString(16); }
  const API = { N, TW, TH, windowOf, fnv };

  /* ---------- Teil 2: Browser ---------- */
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    let strip = null, row = null, btn = null, open = false, timer = 0, gen = 0, work = 0, items = [];
    const cache = new Map();
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const H = () => (window.DotLab && window.DotLab.hist) || null;

    function ensure() {
      if (strip) return;
      strip = el('div', 'ustrip'); strip.setAttribute('role', 'region'); strip.setAttribute('aria-label', tr('Verlauf als Bildstreifen')); strip.hidden = true;
      const head = el('div', 'us-head'), t = el('b', 'us-t', tr('Verlauf (Stände)')), hint = el('small', 'us-hint', tr('Klick springt zu diesem Stand – Rückgängig und Wiederholen bleiben möglich')), x = el('button', 'btn icon small', '×');
      x.type = 'button'; x.setAttribute('aria-label', tr('Verlauf schließen')); x.onclick = () => API.close(true);
      head.append(t, hint, x); row = el('div', 'us-row'); row.setAttribute('role', 'list');
      strip.append(head, row);
      row.addEventListener('keydown', e => {
        const b = [...row.querySelectorAll('button')], i = b.indexOf(document.activeElement);
        if (e.key === 'ArrowLeft' && i > 0) { e.preventDefault(); b[i - 1].focus(); }
        else if (e.key === 'ArrowRight' && i >= 0 && i < b.length - 1) { e.preventDefault(); b[i + 1].focus(); }
      });
    }
    /* Platz: am Desktop zwischen Vorschau und Schnappschuss-Leiste, bei höchstens 600 px (mobile.css blendet dort alles ausser der Vorschau aus) als Leiste über dem Einstellungsblatt */
    function place() {
      const mob = window.matchMedia('(max-width: 600px)').matches, snap = document.getElementById('snapbar');
      strip.classList.toggle('mob', mob);
      if (mob || !snap || !snap.parentNode) { if (strip.parentNode !== document.body) document.body.append(strip); } else if (strip.nextSibling !== snap) snap.parentNode.insertBefore(strip, snap);
    }
    function ensureBtn() {
      if (btn) return;
      const redo = document.getElementById('btnRedo'); if (!redo) return;
      btn = el('button', 'btn icon'); btn.type = 'button'; btn.id = 'btnHist'; btn.setAttribute('aria-pressed', 'false'); btn.setAttribute('aria-label', tr('Verlauf als Bildstreifen'));
      btn.title = tr('Verlauf als Bildstreifen: die letzten 20 Stände ansehen und anspringen'); const s = el('span', null); s.append(DotIcons.el('history')); btn.append(s);
      btn.onclick = () => API.toggle(); redo.after(btn);
    }
    const stateKey = (h, i) => fnv(h.at(i)) + ':' + h.ver() + ':' + h.at(i).length;
    function build() {
      const h = H(); if (!open || !h) return;
      const len = h.len(), pos = h.pos(), w = windowOf(len, pos);
      row.textContent = ''; items = [];
      for (let i = w.from; i < w.to; i++) {
        const b = el('button', 'us-item' + (i === pos ? ' on' : '')); b.type = 'button'; b.setAttribute('role', 'listitem'); b.dataset.i = i;
        b.setAttribute('aria-label', tr('Stand {n} von {len}', { n: i + 1, len: len }) + (i === pos ? tr(' (jetzt)') : i > pos ? tr(' (wiederholbar)') : ''));
        if (i === pos) b.setAttribute('aria-current', 'true'); if (i > pos) b.classList.add('redo');
        const cv = el('canvas'); cv.width = TW; cv.height = TH; const lb = h.label ? h.label(i) : ''; const n = el('em', null, String(i + 1) + (lb ? ' ' + lb : '')); if (lb) b.title = tr('Stand {n}: {name}', { n: i + 1, name: lb });
        b.append(cv, n); b.onclick = () => { h.jump(i); };
        row.append(b); items.push({ i, cv, key: stateKey(h, i), done: false });
        const hit = cache.get(items[items.length - 1].key); if (hit) { cv.getContext('2d').drawImage(hit, 0, 0); items[items.length - 1].done = true; }
      }
      const cur = row.querySelector('.on'); if (cur) row.scrollLeft = Math.max(0, cur.offsetLeft - (row.clientWidth - cur.offsetWidth) / 2);
      paint();
    }
    /* Bilder träge nachziehen: eines je Takt, neueste zuerst */
    function paint() {
      clearTimeout(work); const my = ++gen;
      const step = () => {
        if (!open || my !== gen) return;
        const h = H(), it = items.slice().reverse().find(x => !x.done); if (!it || !h) { if (h && window.DotLab.thumbsDone) window.DotLab.thumbsDone(); return; }
        try {
          const st = JSON.parse(h.at(it.i)); window.DotLab.thumb(st, it.cv, { w: TW, h: TH, tag: 'th96', t: 2 });
          const keep = document.createElement('canvas'); keep.width = TW; keep.height = TH; keep.getContext('2d').drawImage(it.cv, 0, 0);
          cache.set(it.key, keep); if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
        } catch (e) { /* Bild bleibt leer */ }
        it.done = true; work = setTimeout(step, 30);
      };
      work = setTimeout(step, 30);
    }
    API.changed = function () { if (!open) return; clearTimeout(timer); timer = setTimeout(build, 350); };
    API.isOpen = () => open;
    API.open = function () {
      if (!H()) return; ensure(); ensureBtn(); place(); open = true; strip.hidden = false; if (btn) btn.setAttribute('aria-pressed', 'true');
      document.addEventListener('keydown', onKey, true); build();
      const cur = row.querySelector('.on'); if (cur && !window.matchMedia('(pointer: coarse)').matches) { try { cur.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    };
    API.close = function (focusBtn) {
      if (!open) return; open = false; ++gen; clearTimeout(work); clearTimeout(timer); strip.hidden = true; if (btn) btn.setAttribute('aria-pressed', 'false');
      document.removeEventListener('keydown', onKey, true); if (focusBtn && btn) btn.focus();
      if (window.DotLab && window.DotLab.thumbsDone) window.DotLab.thumbsDone();
    };
    API.toggle = () => (open ? API.close(true) : API.open());
    function onKey(e) { if (e.key === 'Escape' && !e.defaultPrevented) { if (document.querySelector('.rst-back, .dp-on')) return; e.preventDefault(); e.stopPropagation(); API.close(true); } }
    API.actions = () => [{ label: tr('Verlauf als Bildstreifen'), hint: tr('Datei'), keys: 'verlauf rueckgaengig zurueck streifen staende zurueckspringen', run: () => API.toggle() }];
    const boot = () => { ensureBtn(); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotUndoStrip = API;
  if (typeof window !== 'undefined') window.DotUndoStrip = API;
})(typeof self !== 'undefined' ? self : this);
