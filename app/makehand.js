'use strict';
/* DOT LAB - Stufe 9 E: Erzeugen mit der Hand (V7 Saeen) und "Als Ebene dazulegen" (V6). window.DotMakeHand; die reinen Teile laufen auch in Node.

   Saeen: Klick in die Vorschau setzt einen Keim (Fusspunkt eines Strausses, Tausendstel der Bildbreite/-hoehe); hoechstens MAX Keime, der aelteste faellt weg.
   Der Zustand ist der Text S.make.p.<Art>.seeds ("x,y;x,y"): deterministisch, im Autosave, im Rueckgaengig-Verlauf (ein Schritt je Klick).
   Nach dem Klick waechst das Bild von 0 (DotMakeSrc.growStart; bei reduzierter Bewegung sofort fertig).
   Der Klickpunkt geht ueber DotZones.placeGeom/outToImg (Zoom, Drehung, Spiegelung, Ausschnitt des Rahmens), wie beim Zonen-Malen.
   Die Eingabe liegt in einer eigenen Haube ueber der Vorschau (Klasse stage-ui): Hand-Werkzeug und Buehnen-Griffe bekommen nichts davon mit.
   Esc, erneuter Klick auf den Schalter, Werkzeugwechsel oder ein anderes Quellbild beenden. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B4: Node-Tests */
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const MAX = 3, CLOSE = 45;   /* hoechstens 3 Keime; ein Klick naeher als 4,5 % an einem Keim versetzt diesen */
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  function parse(s) {
    const out = [];
    String(s || '').split(';').forEach(t => { const m = /^\s*(\d{1,4})\s*,\s*(\d{1,4})\s*$/.exec(t); if (m && out.length < MAX) out.push([clamp(+m[1], 0, 1000), clamp(+m[2], 0, 1000)]); });
    return out;
  }
  const format = list => list.slice(0, MAX).map(q => Math.round(clamp(q[0], 0, 1000)) + ',' + Math.round(clamp(q[1], 0, 1000))).join(';');
  /* x, y in 0..1 (Bildanteil): neuer Keim; Rueckgabe der neuen Textform */
  function add(s, x, y) {
    const list = parse(s), q = [Math.round(clamp(x, 0, 1) * 1000), Math.round(clamp(y, 0, 1) * 1000)];
    const i = list.findIndex(o => Math.hypot(o[0] - q[0], o[1] - q[1]) < CLOSE);
    if (i >= 0) list[i] = q; else { list.push(q); if (list.length > MAX) list.shift(); }
    return format(list);
  }
  const API = { MAX, parse, format, add };
  if (typeof document === 'undefined') { if (typeof module !== 'undefined' && module.exports) module.exports = API; return; }

  /* ================= Browser ================= */
  let H = null, on = false, cap = null, ring = null, btnSow = null, cnt = null;
  const Z = () => root.DotZones, MS = () => root.DotMakeSrc;
  const cur = () => { const S = H.S(), d = root.DotMakers && root.DotMakers.get(S.make.kind); return S.src.kind === 'make' && d && d.params.some(q => q.k === 'seeds') ? d : null; };
  const pOf = () => { const S = H.S(); return S.make.p[S.make.kind] || (S.make.p[S.make.kind] = {}); };
  const geom = () => { const r = H.ref(), s = H.srcSize(), R = H.curR(); return Z().placeGeom((R && R.frame) || H.frame(), r[0], r[1], s[0], s[1]); };
  const frac = e => { const r = H.vp.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };

  function ensureCap() {
    if (cap) return;
    ring = H.h('i', { class: 'mk-sow-ring' });
    cap = H.h('div', { class: 'mk-sow stage-ui', 'aria-hidden': 'true', hidden: '' }, ring);
    H.vp.append(cap);
    cap.addEventListener('pointerdown', down);
    cap.addEventListener('pointermove', e => { const f = frac(e); ring.style.left = f[0] * 100 + '%'; ring.style.top = f[1] * 100 + '%'; ring.classList.add('on'); });
    cap.addEventListener('pointerleave', () => ring.classList.remove('on'));
    addEventListener('keydown', e => { if (on && e.key === 'Escape' && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || '')) { e.stopPropagation(); e.preventDefault(); stop(); } }, true);
  }
  function down(e) {
    if (!on || (e.button != null && e.button !== 0)) return;
    e.stopPropagation(); e.preventDefault();
    const d = cur(); if (!d) { stop(); return; }
    const f = frac(e), p = Z().outToImg(geom(), f[0], f[1]);
    if (p[0] < 0 || p[0] > 1 || p[1] < 0 || p[1] > 1) { H.toast(tr('Außerhalb des Bildes.'), true); return; }
    sow(p[0], p[1]);
  }
  /* Keim setzen (auch fuer Tests): x, y als Bildanteil 0..1; ein Verlaufsschritt, dann waechst das Bild von vorn */
  function sow(x, y) {
    const S = H.S(), d = cur(); if (!d) return false;
    H.commit();                                   /* Zustand vor dem Klick festhalten */
    const m = S.make, p = pOf(); p.seeds = add(p.seeds, x, y); m.grow = 1;
    H.invalidate(); H.commit();                   /* Zustand mit Keim: ein Verlaufsschritt je Klick */
    H.refresh(['make']);
    if (MS()) MS().growStart();
    updateUi();
    return true;
  }
  function clearSeeds() {
    const d = cur(); if (!d) return; const p = pOf(); if (!p.seeds) return;
    H.commit(); p.seeds = ''; H.invalidate(); H.commit(); H.refresh(['make']); updateUi();
  }
  function start() {
    if (on || !cur()) return;
    ensureCap(); on = true; cap.hidden = false; H.setTool('hand');   /* Hand-Werkzeug: kein Buehnen-Griff gleichzeitig */
    updateUi(); H.toast(tr('Säen: In das Bild klicken. Esc beendet.'));
  }
  function stop() { if (!on) return; on = false; if (cap) { cap.hidden = true; ring.classList.remove('on'); } updateUi(); }
  function toolChanged(t) { if (on && t !== 'hand') stop(); }
  function updateUi() {
    if (btnSow && btnSow.isConnected) { btnSow.setAttribute('aria-pressed', String(on)); btnSow.classList.toggle('on', on); }
    if (cnt && cnt.isConnected) { const n = parse(pOf().seeds).length; cnt.textContent = n ? tr('{n} von {max} Keimen', { n, max: MAX }) : tr('Kein Keim: Strauß in der Mitte'); }
  }

  /* aktuelles Erzeuger-Bild als statische Ebene; Mischmodus Normal (Stufe 14 R2, B1-14: ein verstecktes Multiplizieren/Negativ-Multiplizieren verwirrte, der Nutzer waehlt den Modus selbst in der Karte Ebenen) */
  async function asLayer() {
    const cv = MS() && MS().canvas(), S = H.S(); if (!cv || S.src.kind !== 'make') { H.toast(tr('Kein Erzeuger-Bild vorhanden.'), true); return null; }
    const blob = await new Promise(res => cv.toBlob(res, 'image/png'));
    if (!blob) { H.toast(tr('Das Bild ließ sich nicht umwandeln.'), true); return null; }
    const name = (root.DotMakers.get(S.make.kind).label ? tr(root.DotMakers.get(S.make.kind).label) : tr('Erzeuger')) + ' ' + root.DotMakers.code(S.make.kind, S.make.seed, S.make.p[S.make.kind]);
    const L = await H.layerFrom(new File([blob], name + '.png', { type: 'image/png' }), 'top', 'normal');
    if (L) H.toast(tr('Als Ebene dazugelegt: {name}', { name }));
    return L;
  }

  function build(par, d) {
    if (!H) return;
    const h = H.h, row = h('div', { class: 'btns mk-hand' });
    if (d.params.some(q => q.k === 'seeds')) {
      btnSow = H.btn(tr('Säen'), () => (on ? stop() : start()), 'small', tr('In das Bild klicken: dort wächst ein Strauß (bis zu 3). Esc beendet.'));
      btnSow.setAttribute('aria-pressed', String(on));
      row.append(btnSow, H.btn(tr('Keime löschen'), clearSeeds, 'small ghost', tr('Zurück zum Strauß in der Mitte')));
      cnt = h('p', { class: 'hint mk-seedinfo' });
    }
    row.append(H.btn(tr('Als Ebene dazulegen'), asLayer, 'small ghost', tr('Dieses Bild als eigene Ebene über oder unter ein Foto legen')));
    par.append(row); if (cnt) par.append(cnt);
    if (btnSow) updateUi();
  }
  function init(hooks) { H = hooks; }
  Object.assign(API, { init, build, start, stop, sow, clearSeeds, asLayer, toolChanged, active: () => on });
  root.DotMakeHand = API;
})(typeof self !== 'undefined' ? self : this);
