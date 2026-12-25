/* toolrail.js - Werkzeugreihe oben rechts im Bild (Leisten B).
   Haengt die vorhandenen Werkzeug-Knoepfe (dieselben DOM-Elemente, IDs und data-tool bleiben) in eine Reihe oben rechts auf der Buehne und setzt sie im Labor,
   am Handy und in schmalen Fenstern wieder an ihren alten Platz in der Leiste unter dem Bild zurueck. Dazu: eigener Hinweis (Name + Taste) unter dem Knopf,
   Bedienung mit den Pfeiltasten, gedaempfte Reihe im Leerzustand.
   DotToolRail.mount(host) / unmount() / setEmpty(b) / roving(container, selector) / attachTip(btn, infoFn, side) / hideTip() / toolInfo(btn) */
(function (root) {
  'use strict';
  const tr = (s, v) => (root.I18n && root.I18n.t ? root.I18n.t(s, v) : s);
  const doc = root.document;

  /* ---------- Hinweis (Tooltip) ---------- */
  let tip = null, tipTimer = 0, tipOwner = null;
  function ensureTip() {
    if (tip) return tip;
    tip = doc.createElement('div'); tip.id = 'pmTip'; tip.className = 'pm-tip'; tip.setAttribute('role', 'tooltip'); tip.hidden = true;
    doc.body.append(tip); return tip;
  }
  function hideTip() { clearTimeout(tipTimer); tipOwner = null; if (tip) tip.hidden = true; }
  function showTip(btn, info, side) {
    const t = ensureTip(), i = info(); if (!i || !i.name) { hideTip(); return; }
    t.textContent = '';
    const b = doc.createElement('b'); b.textContent = i.name; t.append(b);
    if (i.key) { const k = doc.createElement('kbd'); k.textContent = i.key; t.append(k); }
    if (i.sub) { const s = doc.createElement('small'); s.textContent = i.sub; t.append(s); }
    t.dataset.side = side; t.hidden = false; tipOwner = btn;
    const r = btn.getBoundingClientRect();
    if (side === 'bottom') {
      const w = t.offsetWidth, cw = doc.documentElement.clientWidth, cx = Math.min(Math.max(r.left + r.width / 2, w / 2 + 6), cw - w / 2 - 6);
      t.style.right = 'auto'; t.style.left = Math.round(cx) + 'px'; t.style.top = Math.round(r.bottom + 8) + 'px'; return;
    }
    t.style.top = Math.round(r.top + r.height / 2) + 'px';
    if (side === 'left') { t.style.left = 'auto'; t.style.right = Math.round(doc.documentElement.clientWidth - r.left + 8) + 'px'; }
    else { t.style.right = 'auto'; t.style.left = Math.round(r.right + 8) + 'px'; }
  }
  function attachTip(btn, info, side) {
    side = side || 'right';
    btn.addEventListener('pointerenter', e => { if (e.pointerType === 'touch') return; clearTimeout(tipTimer); tipTimer = setTimeout(() => showTip(btn, info, side), 260); });
    btn.addEventListener('pointerleave', () => { if (tipOwner === btn || tipTimer) hideTip(); });
    btn.addEventListener('pointerdown', hideTip);
    btn.addEventListener('focus', () => { let vis = false; try { vis = btn.matches(':focus-visible'); } catch (e) { vis = false; } if (vis) showTip(btn, info, side); });
    btn.addEventListener('blur', () => { if (tipOwner === btn) hideTip(); });
    btn.addEventListener('keydown', e => { if (e.key === 'Escape' && tipOwner === btn) { hideTip(); e.stopPropagation(); } });
  }

  /* Name und Taste eines Werkzeug-Knopfs: der Name steht in aria-label, die Taste in Klammern am Ende des Titels; der Titel wandert in data-tip, damit nicht zwei Hinweise erscheinen */
  function toolInfo(b) {
    const t0 = b.getAttribute('title'); if (t0) { b.dataset.tip = t0; b.removeAttribute('title'); }
    const t = b.dataset.tip || '', m = /\(([^()]+)\)\s*$/.exec(t);
    return { name: b.getAttribute('aria-label') || t.replace(/\s*\([^()]*\)\s*$/, '').split(':')[0], key: m ? m[1] : '' };
  }

  /* ---------- Pfeiltasten in einer Leiste (ein Tabstopp) ---------- */
  function roving(box, sel, horizontal) {
    const items = () => Array.from(box.querySelectorAll(sel)).filter(b => !b.hidden && b.offsetParent !== null);
    const mark = cur => { Array.from(box.querySelectorAll(sel)).forEach(b => { b.tabIndex = b === cur ? 0 : -1; }); };
    function init() { const l = items(); const cur = l.find(b => b.getAttribute('aria-pressed') === 'true') || l[0]; if (cur) mark(cur); }
    box.addEventListener('focusin', e => { if (e.target.matches && e.target.matches(sel)) mark(e.target); });
    box.addEventListener('keydown', e => {
      const l = items(), i = l.indexOf(e.target); if (i < 0) return;
      let n = -1;
      if (e.key === (horizontal ? 'ArrowRight' : 'ArrowDown')) n = (i + 1) % l.length; else if (e.key === (horizontal ? 'ArrowLeft' : 'ArrowUp')) n = (i - 1 + l.length) % l.length;
      else if (e.key === 'Home') n = 0; else if (e.key === 'End') n = l.length - 1;
      if (n < 0) return;
      e.preventDefault(); e.stopPropagation(); l[n].focus();
    });
    init();
    return { init, mark };
  }

  /* ---------- die Leiste ---------- */
  const GROUPS = [
    { id: 'g1', tools: ['[data-tool="hand"]', '[data-tool="layer"]'] },
    { id: 'g2', tools: ['[data-tool="zonepaint"]', '[data-tool="force"]', '[data-tool="fluid"]', '[data-tool="draw"]'] },
    { id: 'g3', tools: ['[data-tool="pick"]', '[data-tool="lens"]', '#btnProbe'] },
    { id: 'g4', tools: ['#btnKeys'] }
  ];
  let rail = null, moved = [], rov = null, empty = false;

  function mount(host) {
    if (rail || !host) return rail;
    rail = doc.createElement('div'); rail.id = 'toolrail'; rail.className = 'toolrail';
    rail.setAttribute('role', 'toolbar'); rail.setAttribute('aria-orientation', 'horizontal'); rail.setAttribute('aria-label', tr('Werkzeuge'));
    GROUPS.forEach((g, gi) => {
      const box = doc.createElement('div'); box.className = 'tr-g tr-' + g.id; rail.append(box);
      g.tools.forEach(sel => {
        const b = doc.querySelector('.toolbar ' + sel) || doc.querySelector(sel); if (!b) return;
        const ph = doc.createComment('toolrail'); b.parentNode.insertBefore(ph, b);
        moved.push({ b, ph, cls: b.classList.contains('tb') }); b.classList.add('tr-btn'); box.append(b);
        attachTip(b, () => toolInfo(b), 'bottom'); toolInfo(b);
      });
    });
    rail.addEventListener('click', e => { if (empty && e.target.closest && e.target.closest('.tr-btn')) { e.preventDefault(); e.stopPropagation(); } }, true);
    host.append(rail);
    rov = roving(rail, '.tr-btn', true); setEmpty(empty);
    return rail;
  }
  function unmount() {
    if (!rail) return;
    hideTip();
    moved.forEach(m => { m.b.classList.remove('tr-btn'); m.b.removeAttribute('tabindex'); m.b.removeAttribute('aria-disabled'); m.ph.replaceWith(m.b); });
    moved = []; rail.remove(); rail = null; rov = null;
  }
  function setEmpty(v) {
    empty = !!v; if (!rail) return;
    rail.classList.toggle('is-empty', empty);
    moved.forEach(m => { if (empty) m.b.setAttribute('aria-disabled', 'true'); else m.b.removeAttribute('aria-disabled'); });
  }
  function refresh() { if (rov) rov.init(); }

  root.DotToolRail = { mount, unmount, setEmpty, refresh, roving, attachTip, hideTip, toolInfo, el: () => rail, buttons: () => moved.map(m => m.b) };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.DotToolRail;
})(typeof window !== 'undefined' ? window : globalThis);
