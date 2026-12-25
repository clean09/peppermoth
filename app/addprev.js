'use strict';
/* DotLab - Stufe 13 U23: Vorschau am eigenen Bild, wenn man in „+ Baustein“ einen Effekt ueberfaehrt oder anwaehlt (window.DotAddPrev).
   Neben dem offenen Menue erscheint eine kleine Kachel: das aktuelle Bild mit dem Effekt (Startwerte wie beim Hinzufuegen). Sie rechnet erst, wenn der Zeiger
   kurz auf einem Eintrag bleibt (Verzoegerung), jeweils nur ein Bild, ein neuer Eintrag bricht den alten Lauf ab; fertige Bilder liegen im Zwischenspeicher.
   Teil 1 (rein, per Node testbar): withEffect, key. Teil 2 (Browser): init(hooks), bind(el, id, label), hide(). hooks:
     S() -> Zustand   ver() -> Quellversion   thumb(state, cv, {w,h,t}) -> Promise   params(id) -> Startwerte   busy() -> bool   done()   host() -> Menue-Element */
(function (root) {
  /* ---------- Teil 1: rein ---------- */
  /* Kopie des Zustands mit dem Effekt am Ende der Kette; das Original bleibt unveraendert */
  function withEffect(S, id, params) {
    const c = JSON.parse(JSON.stringify(S));
    if (!Array.isArray(c.fx)) c.fx = [];
    c.fx.push({ uid: 900001, id, on: true, p: JSON.parse(JSON.stringify(params || {})), open: false });
    return c;
  }
  const key = (S, ver, id) => { let k; try { k = JSON.stringify([ver, id, S.src && S.src.kind, S.adj, S.cin, S.col, S.fx, S.style, S.text, S.frame, S.make]); } catch (e) { k = String(Math.random()); } return k; };

  /* ---------- Teil 2: Browser ---------- */
  const DELAY = 220, W = 240, HGT = 150;
  let H = null, box = null, cv = null, cap = null, timer = 0, my = 0;
  const cache = new Map();
  const hoverOk = () => { try { return !(root.matchMedia && root.matchMedia('(hover: none)').matches); } catch (e) { return true; } };
  function build() {
    if (box) return;
    box = document.createElement('div'); box.className = 'ap-pv'; box.setAttribute('aria-hidden', 'true'); box.hidden = true;
    cv = document.createElement('canvas'); cv.width = W; cv.height = HGT; cv.className = 'ap-pv-cv';
    cap = document.createElement('span'); cap.className = 'ap-pv-t';
    box.append(cv, cap); document.body.append(box);
  }
  function place() {
    const host = H && H.host && H.host(); if (!host || !box) return;
    const r = host.getBoundingClientRect(), pad = 10;
    let left = r.right + pad; if (left + W + 2 > innerWidth - pad) left = Math.max(pad, r.left - W - pad - 2);
    let top = Math.max(pad, Math.min(r.top, innerHeight - HGT - 40 - pad));
    box.style.left = left + 'px'; box.style.top = top + 'px';
  }
  function hide() { clearTimeout(timer); timer = 0; my++; if (box) box.hidden = true; }
  function show(id, label) {
    if (!H || !hoverOk()) return;
    build(); clearTimeout(timer); const mine = ++my;
    timer = setTimeout(() => {
      timer = 0; if (mine !== my) return;
      const host = H.host && H.host(); if (host && host.hidden) return;
      const S = H.S(), k = key(S, H.ver(), id), hit = cache.get(k);
      place(); cap.textContent = label; box.hidden = false;
      if (hit) { cv.getContext('2d').drawImage(hit, 0, 0, W, HGT); box.classList.add('ready'); return; }
      if (H.busy && H.busy()) return;
      box.classList.remove('ready');
      try {
        const tmp = document.createElement('canvas');
        Promise.resolve(H.thumb(withEffect(S, id, H.params(id)), tmp, { w: W, h: HGT, t: 2, tag: 'apv' })).then(r => {
          if (mine !== my || r === 'text') return;
          cache.set(k, tmp); if (cache.size > 40) cache.delete(cache.keys().next().value);
          cv.getContext('2d').drawImage(tmp, 0, 0, W, HGT); box.classList.add('ready');
          if (H.done) H.done();
        }, e => { if (root.console) console.warn('addprev', e); });
      } catch (e) { if (root.console) console.warn('addprev', e); }
    }, DELAY);
  }
  /* an einen Eintrag haengen: Zeiger ueber dem Eintrag oder Fokus zeigt die Vorschau, Verlassen blendet sie aus */
  function bind(el, id, label) {
    el.addEventListener('pointerenter', () => show(id, label));
    el.addEventListener('focus', () => show(id, label));
    el.addEventListener('pointerleave', hide);
    el.addEventListener('blur', hide);
  }
  function init(hooks) { H = hooks; }
  const API = { withEffect, key, init, bind, hide, show, DELAY };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotAddPrev = API;
})(typeof self !== 'undefined' ? self : this);
