'use strict';
/* ctltext.js - Stufe 13 F2: Griffe fuer den Haupttext im Bild (global: DotCtlText). Einbau von ctlhandles.js in die Buehne.
   Der Rahmen erscheint, wenn die Karte "Text" offen und der Text an ist. Verschieben, Ecke (Groesse), Drehgriff und Tastatur laufen ueber
   onSet() von app.js (also Schluessel und Modulation wie bei den Reglern); eine Geste = ein Verlaufsschritt (begin/end wie ctlbind.js).
   hooks = { stage, S(), cur() (aufgeloester Zustand der Vorschau), view, ref() -> [W, H], onSet(path, v), begin(), end(), keys(), restoreKeys(json, paths),
             cardOpen(id), refresh(ids), edit() -> Objekt-Modus an? } */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B2: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);   /* i18n-done: Beschriftungen kommen aus app.js, hier nur der Abgleich in beiden Sprachen */
  const CH = root.DotCtlHandles || (typeof require !== 'undefined' ? require('./ctlhandles.js') : null);
  const FIELDS = ['x', 'y', 'size', 'rot'];
  let H = null, hh = null, shown = false, snap = null, mc = null, act = -1, nMore = -1, actShown = -2, touched = null, wasOpen = false;   // touched: zuletzt bediente Karte (data-card), null = noch keine   // act: -1 = Haupttext, 0..2 = S.text.more[act]
  const thing = { kind: 'text', ref: null };

  /* ---------- Teil 1: rein (Node-testbar) ---------- */
  // Aenderungen eines Patches am Textblock als [[Pfad, Wert], ...] (nur Felder, die sich wirklich aendern); b = Block, ctx wie ctlhandles.adapters.text
  function diffOf(b, patch, ctx, prefix) {
    const tmp = Object.assign({}, b); CH.adapters.text.set(tmp, patch, ctx);
    if (tmp.size !== b.size) tmp.size = Math.min(0.8, Math.max(0.02, tmp.size));   // Bereich des Reglers
    return FIELDS.filter(k => tmp[k] !== b[k]).map(k => [(prefix || 'text.') + k, tmp[k]]);
  }
  // Fuer den Rahmen bei Flaechenfuellung oder fehlendem Text gibt es keinen sinnvollen Kasten
  const framed = b => !!(b && b.on && !b.fill);
  // Weitere Bloecke (S.text.more): "on" fehlt dort meist (gilt dann als an), ohne Text gibt es nichts zu rahmen
  const framedMore = m => !!(m && m.on !== false && m.text && !m.fill);
  // Welcher Block ist gemeint? Pfad "text.more.1.x" -> 1, "text.size" -> -1, sonst null; Beschriftung "Text von Block 3" -> 1
  function blockOfPath(p) { const m = /^text\.more\.(\d+)\./.exec(p || ''); return m ? +m[1] : (/^text\.[A-Za-z]+$/.test(p || '') ? -1 : null); }
  /* Die Beschriftung kommt in der Sprache der Oberflaeche (app.js: tr('Text von Block {n}')): deutsche und uebersetzte Fassung erkennen */
  const BLOCK_RE = [/^Text von Block (\d+)$/, new RegExp('^' + tr('Text von Block {n}').replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace('{n}', '(\\d+)') + '$')];
  function blockOfLabel(s) { if (s === 'Text' || s === tr('Text')) return -1; const m = BLOCK_RE[0].exec(s || '') || BLOCK_RE[1].exec(s || ''); return m ? +m[1] - 2 : null; }

  /* ---------- Teil 2: Browser ---------- */
  function measureCtx() { if (!mc) mc = document.createElement('canvas').getContext('2d'); return mc; }
  function ctx() {
    const ref = H.ref(), W = ref[0], Hh = ref[1];
    return { W, H: Hh, box: b => {
      const x = measureCtx(), t = root.DotTexts, fs = Math.max(4, b.size * Hh);
      if (!t || !t.layout) return { w: fs * 4, h: fs * 1.2 };
      if (t.ensureFont) t.ensureFont(b, fs);   // Schrift anfordern; nach dem Laden zieht der Rahmen nach (fonts-Ereignis unten)
      x.font = (b.weight || 700) + ' ' + fs + 'px "' + (b.font || 'sans-serif') + '", sans-serif';
      const lay = t.layout(Object.assign({}, b, { text: b.text || ' ' }), W, Hh, c => x.measureText(c).width);
      return { w: Math.max(fs * 0.8, lay.bw), h: Math.max(fs * 0.9, lay.bh) };
    } };
  }
  // Der Rahmen folgt dem Stand S (sofort); nur wenn Text animiert ist (Modulation/Schluessel), dem aufgeloesten Zustand der Vorschau
  function moreOf(S, i) { return S.text && Array.isArray(S.text.more) ? S.text.more[i] : null; }
  function blockNow() {
    const S = H.S();
    if (act >= 0) return moreOf(S, act);   // weitere Bloecke haben weder Modulation noch Schluessel
    const anim = ['mod', 'keys'].some(k => S[k] && Object.keys(S[k]).some(p => p.indexOf('text.') === 0 && (k === 'mod' || (S.keys[p] && S.keys[p].length))));
    return (anim && H.cur() && H.cur().text) || S.text;
  }
  const isFramed = b => (act >= 0 ? framedMore(b) : framed(b));
  // Aktiver Block: wird gesetzt, wenn im Panel an einem Feld des Blocks gearbeitet wird oder im Bild in den Kasten eines Blocks geklickt wird
  function setActive(i) {
    if (i == null || i === act) return;
    const S = H.S(), n = S.text && Array.isArray(S.text.more) ? S.text.more.length : 0;
    if (i >= n) return;
    act = i; update();
  }
  function hitBlock(ev) {
    const S = H.S(), t = S.text; if (!t) return null;
    const r = H.stage.getBoundingClientRect(), c = ctx(), z = H.view.z || 1;
    const p = [(ev.clientX - r.left - H.view.x) / z, (ev.clientY - r.top - H.view.y) / z];
    const list = [{ i: -1, b: t, ok: framed(t) }].concat((Array.isArray(t.more) ? t.more : []).map((m, i) => ({ i, b: m, ok: framedMore(m) })));
    for (let k = list.length - 1; k >= 0; k--) {
      if (!list[k].ok) continue;
      const g = CH.adapters.text.get(list[k].b, c), q = CH.geo.toLocal(g, p), pad = 10 / z;
      if (Math.abs(q[0]) <= g.w / 2 + pad && Math.abs(q[1]) <= g.h / 2 + pad) return list[k].i;
    }
    return null;
  }
  function wire() {
    // Panel: Feld eines Blocks angefasst -> dieser Block ist aktiv (Zeiger und Tastatur)
    const fromPanel = e => {
      const t = e.target; if (!t || !t.closest || !t.closest('#panels')) return;
      const row = t.closest('[data-path]'), lab = t.getAttribute && t.getAttribute('aria-label');
      const i = row ? blockOfPath(row.getAttribute('data-path')) : blockOfLabel(lab);
      if (i != null) setActive(i);
    };
    document.addEventListener('pointerdown', fromPanel, true); document.addEventListener('focusin', fromPanel, true);
    // Stufe 14 D2B (B2-06): zuletzt bedient wurde eine andere Karte -> die Griffe des Textes verschwinden, auch wenn die Karte Text noch offen steht
    const fromCard = e => {
      const c = e.target && e.target.closest ? e.target.closest('#panels .scard') : null; if (!c) return;
      const id = c.getAttribute('data-card'); if (id && id !== touched) { touched = id; update(); }
    };
    document.addEventListener('pointerdown', fromCard, true); document.addEventListener('focusin', fromCard, true);
    // Bild: Klick in den Kasten eines anderen Blocks waehlt ihn (der Griffrahmen des aktiven Blocks faengt seine eigenen Klicks selbst)
    H.stage.addEventListener('pointerdown', ev => {
      if (!shown || (ev.target.closest && ev.target.closest('.ch'))) return;
      const i = hitBlock(ev); if (i != null && i !== act) { act = i; update(); }
    }, true);
  }
  function create() {
    hh = CH.create({
      host: H.stage,
      toView: p => [p[0] * H.view.z + H.view.x, p[1] * H.view.z + H.view.y],
      toImg: v => [(v[0] - H.view.x) / H.view.z, (v[1] - H.view.y) / H.view.z],
      get: () => { const b = blockNow(); return isFramed(b) ? CH.adapters.text.get(b, ctx()) : null; },
      set: (t, patch) => { const pre = act >= 0 ? 'text.more.' + act + '.' : 'text.', b = act >= 0 ? moreOf(H.S(), act) : H.S().text; if (b) diffOf(b, patch, ctx(), pre).forEach(d => H.onSet(d[0], d[1])); },
      bounds: () => { const r = H.ref(); return { W: r[0], H: r[1] }; },
      onBegin: () => { snap = H.keys ? H.keys() : null; H.begin(); },
      onCommit: () => { snap = null; H.end(); H.refresh(['src', 'text']); },
      onCancel: () => { if (snap !== null && act < 0 && H.restoreKeys && H.keys() !== snap) H.restoreKeys(snap, FIELDS.map(k => 'text.' + k)); snap = null; H.end(); H.refresh(['src', 'text']); }
    });
    hh.el.classList.add('stage-ui');
  }
  function update() {
    if (!H) return;
    const S = H.S(), more = S.text && Array.isArray(S.text.more) ? S.text.more : [];
    // Neuer Block (+ Textblock) wird aktiv; entfernter Block: zurueck zum Haupttext
    if (nMore >= 0 && more.length > nMore) act = more.length - 1; else if ((nMore >= 0 && more.length < nMore) || act >= more.length) act = -1;
    nMore = more.length;
    const open = !!(H.cardOpen && H.cardOpen('text'));
    if (open && !wasOpen) touched = 'text';   // Karte frisch geoeffnet (auch per Taste oder Befehlspalette): sie ist die bediente Karte
    wasOpen = open;
    const base = !!(S.text && S.text.on && !(H.edit && H.edit()) && open && (touched == null || touched === 'text'));
    const on = base && (act >= 0 ? framedMore(more[act]) : !S.text.fill);
    if (!on) { if (shown && hh) { hh.select(null); shown = false; actShown = -2; } return; }
    if (!hh) create();
    thing.ref = act >= 0 ? more[act] : S.text;
    if (!shown || actShown !== act) { hh.select(thing); shown = true; actShown = act; } else hh.update();
  }
  const API = { diffOf, framed, framedMore, blockOfPath, blockOfLabel, init: h => { H = h; wire(); if (typeof document !== 'undefined' && document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', () => update()); }, update, handles: () => hh, active: () => act };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotCtlText = API;
})(typeof self !== 'undefined' ? self : this);
