'use strict';
/* DOT LAB - Stufe 8 Z2: Zonen malen, Motiv und Hintergrund trennen (window.DotZonePaint).
   Teil 1 (rein, ohne DOM/GL, per Node testbar):
     - Abbildung Zeiger -> Maske der Pixel-Zone ueber die Rahmen-Platzierung (Zoom, Drehung, Spiegeln, Versatz, Einpassen) mit DotZones.outToImg
     - Pinselstempel (rund, Haerte, Radieren) und Strich-Interpolation; Kanten folgen laeuft ueber DotCutOps.edgeStamp (optional)
     - Objekte aus der Quelle: splitLayer (Motiv und Hintergrund trennen), zoneLayer (Anderer Stil in einer Zone), setLayerMode (Stil-Schnellwahl)
   Teil 2 (Browser): Buehnenwerkzeug "Zone malen" (Leiste, Pinselkreis, Live-Schimmer, Menue "Was soll hier anders sein?", Stil-Schnellwahl).
   Haken (init): dieselben wie DotZonesUI plus srcPixels, addMaskedEffect, makeZoneObject, makeSubjectObject, objectMode, objectLook, styleModes, looks, fxList, setTool, curTool. */
(function (root) {
  /* i18n-done: Datennamen (Ebenennamen "Motiv", "Objekt", VIDEO_NOTE) bleiben Deutsch, die Anzeige uebersetzt mit tr() */
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B3: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);
  const Z = root.DotZones || (typeof require !== 'undefined' ? require('./zones.js') : null);
  const O = root.DotObjects || (typeof require !== 'undefined' ? require('./objects.js') : null);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const PIX_MAX = 512;

  /* ---------- Teil 1: rein ---------- */
  // Groesse der Pixel-Zone: laengste Seite max, Seitenverhaeltnis der Quelle
  function pixSize(sw, sh, max) {
    max = max || PIX_MAX; const f = max / Math.max(sw, sh);
    return { w: Math.max(1, Math.round(sw * f)), h: Math.max(1, Math.round(sh * f)) };
  }
  // Zeiger (fx, fy: 0..1 in der Vorschau, oben links) -> Punkt in Maskenpixeln (mw x mh). g = DotZones.placeGeom(...)
  function toMask(g, fx, fy, mw, mh) { const p = Z.outToImg(g, fx, fy); return [p[0] * mw, p[1] * mh]; }
  // Pinselradius in Maskenpixeln aus dem Radius in Vorschauhoehen (rOut), an der Stelle (fx, fy)
  function radiusMask(g, fx, fy, rOut, mw, mh) {
    const a = Z.outToImg(g, fx, fy), b = Z.outToImg(g, fx + rOut / g.A, fy);
    return Math.max(0.5, Math.hypot((b[0] - a[0]) * mw, (b[1] - a[1]) * mh));
  }
  // runder Stempel (wie cutout.js stamp); gibt das betroffene Rechteck [x0, y0, x1, y1] zurueck
  function stamp(mask, w, h, cx, cy, r, hard, erase) {
    let ri = Math.min(r * hard, r - 1); if (ri < 0) ri = 0;
    const span = r - ri, x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(w - 1, Math.ceil(cx + r)), y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(h - 1, Math.ceil(cy + r));
    for (let y = y0; y <= y1; y++) {
      const dy = y + 0.5 - cy, row = y * w;
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx, d = Math.sqrt(dx * dx + dy * dy); if (d >= r) continue;
        let a = d <= ri ? 1 : (r - d) / span; if (a < 1) a = a * a * (3 - 2 * a);
        const v = (a * 255 + 0.5) | 0, i = row + x;
        if (erase) { if (mask[i] > 255 - v) mask[i] = 255 - v; } else if (mask[i] < v) mask[i] = v;
      }
    }
    return [x0, y0, x1 + 1, y1 + 1];
  }
  // Strich von a nach b (Maskenpixel) mit Stempeln im Abstand ~ 0,28 r; stampFn(x, y) stempelt (Standard: runder Stempel)
  function strokeTo(a, b, r, stampFn) {
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy), step = Math.max(1, r * 0.28), n = Math.max(1, Math.ceil(len / step));
    for (let i = 1; i <= n; i++) stampFn(a[0] + dx * i / n, a[1] + dy * i / n);
    return n;
  }
  const coverage = (mask, thr) => { let c = 0; for (let i = 0; i < mask.length; i++) if (mask[i] >= (thr || 128)) c++; return mask.length ? c / mask.length : 0; };

  /* Motiv und Hintergrund trennen: L = frische Ebene aus derselben Quelle. Ergebnis: Objekt "Motiv" mit eigenem Look (Kopie des Projekt-Looks),
     Form = Freistellmaske der Quelle ('subject'), folgt dem Rahmen der Quelle (deckungsgleich). Der Hintergrund ist das Projekt selbst. */
  function splitLayer(L, S, name) {
    L.name = name || 'Motiv'; L.follow = true; L.opacity = 1; L.blend = 'normal';
    O.setPlace(L, 'own', S);
    L.shape = O.normalizeShape({ zone: 'subject', inv: false, soft: 0, str: 1 });
    return L;
  }
  // Anderer Stil in einer Zone: wie splitLayer, aber Form = Kopie der gemalten Zone (Bytefeld w*h)
  function zoneLayer(L, S, data, w, h, name) {
    L.name = name || 'Objekt'; L.follow = true; L.opacity = 1; L.blend = 'normal';
    O.setPlace(L, 'own', S);
    return O.setShape(L, new Uint8Array(data), w, h) ? L : null;
  }
  // Stil-Schnellwahl: Stilart des Objekts setzen (Rest des Looks bleibt)
  function setLayerMode(L, S, mode) { O.ensureLook(L, S); L.look.style.mode = mode; return L; }
  // Look aus einem Teilzustand (adj, style, col, fx) uebernehmen; Masken gehoeren zur Quelle und werden verworfen
  function setLayerLook(L, st, def, fxDefaults) {
    const look = { adj: st.adj, style: st.style, col: st.col, fx: st.fx };
    L.look = O.fillLook(JSON.parse(JSON.stringify(look)), def, fxDefaults);
    delete L.look.style.mask; L.look.fx.forEach(e => { delete e.mask; delete e.open; });
    return L;
  }

  const API = { PIX_MAX, pixSize, toMask, radiusMask, stamp, strokeTo, coverage, splitLayer, zoneLayer, setLayerMode, setLayerLook };
  root.DotZonePaint = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (typeof document === 'undefined') return;

  /* ---------- Teil 2: Browser ---------- */
  let H = null, bar = null, cap = null, ring = null, menu = null, ui = null;
  const st = { active: false, size: 0.1, hard: 0.6, follow: false, erase: false, target: null, drag: null, edges: null, px: null, lastR: 0 };
  const ZUI = () => root.DotZonesUI;
  const zones = () => { const S = H.S(); if (!Array.isArray(S.zones)) S.zones = []; return S.zones; };
  const pixZoneList = () => zones().filter(z => z.kind === 'mask');
  const geom = () => { const r = H.ref(), s = H.srcSize(), R = H.curR(); return Z.placeGeom((R && R.frame) || H.frame(), r[0], r[1], s[0], s[1]); };
  const fracOf = e => { const r = H.vp.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };

  function ensureUI() {
    if (cap) return;
    const h = H.h;
    ring = h('div', { class: 'zp-ring', 'aria-hidden': 'true' });
    cap = h('div', { class: 'zp-cap stage-ui', 'aria-hidden': 'true', hidden: '' }, ring);
    H.vp.append(cap);
    cap.addEventListener('pointerdown', down); cap.addEventListener('pointermove', hover); cap.addEventListener('pointerleave', () => { if (!st.drag) ring.classList.remove('on'); });
    bar = h('div', { class: 'zp-bar stage-ui', role: 'group', 'aria-label': tr('Zone malen'), hidden: '' });
    H.stage.append(bar);
    addEventListener('keydown', keys, true);
  }

  /* Stufe 12 B: gemalte Zonen liegen im Bildraum der Quelle (Rahmen, Zoom, Verschieben, Keyframes nehmen sie mit); es gibt aber keine Maske je Videobild. */
  const VIDEO_NOTE = 'Video: Die Zone wandert mit Rahmen, Zoom und Verschieben mit, steht aber still im Video (folgt keiner Bewegung im Clip).';
  const isVid = () => { const S = H && H.S(); return !!(S && S.src && S.src.kind === 'video'); };
  function renderBar() {
    if (!bar) return; const h = H.h; bar.textContent = '';
    const sw = (label, on, fn, title) => { const b = h('button', { type: 'button', class: 'zp-seg' + (on ? ' on' : ''), 'aria-pressed': String(on), text: tr(label), title: title ? tr(title) : title }); b.addEventListener('click', fn); return b; };
    const rng = (label, min, max, step, val, fmt, set) => {
      label = tr(label);
      const inp = h('input', { type: 'range', min, max, step, value: val, 'aria-label': label }), outp = h('output', { text: fmt(val) });
      inp.addEventListener('input', () => { const v = +inp.value; outp.textContent = fmt(v); set(v); });
      return h('label', { class: 'zp-rng' }, h('span', { text: label }), outp, inp);
    };
    const tgt = h('select', { 'aria-label': tr('Wohin malen'), class: 'zp-sel' }, h('option', { value: '', text: tr('Neue Zone') }));
    pixZoneList().forEach(z => tgt.append(h('option', { value: z.id, text: z.name, selected: st.target === z.id ? '' : null })));
    tgt.value = st.target && pixZoneList().some(z => z.id === st.target) ? st.target : ''; tgt.addEventListener('change', () => { st.target = tgt.value || null; st.edges = null; syncShimmer(); });
    bar.append(
      h('div', { class: 'zp-row' }, h('b', { class: 'zp-t', text: tr('Zone malen') }), sw('Malen', !st.erase, () => { st.erase = false; renderBar(); }, 'Malen (E wechselt)'), sw('Radieren', st.erase, () => { st.erase = true; renderBar(); }, 'Radieren (Alt beim Malen, E wechselt)'),
        sw('Kanten folgen', st.follow, () => { st.follow = !st.follow; renderBar(); }, 'Der Pinsel bleibt auf einer Seite von Bildkanten')),
      h('div', { class: 'zp-row' }, rng('Größe', 2, 40, 1, Math.round(st.size * 100), v => v + ' %', v => { st.size = v / 100; }), rng('Härte', 0, 100, 1, Math.round(st.hard * 100), v => v + ' %', v => { st.hard = v / 100; })),
      h('div', { class: 'zp-row' }, tgt, H.btn(tr('Fertig'), () => H.setTool('hand'), 'small primary', tr('Malen beenden (Esc)'))));
    if (isVid()) bar.append(h('div', { class: 'zp-row' }, h('p', { class: 'hint zp-vid', text: tr(VIDEO_NOTE) })));
  }

  function activate(on) {
    if (on === st.active) return;
    ensureUI(); st.active = on; closeMenu(false); st.edges = null; st.px = null;
    cap.hidden = !on; bar.hidden = !on;
    if (on) {
      const z = ZUI().state.sel && zones().find(q => q.id === ZUI().state.sel && q.kind === 'mask'); st.target = z ? z.id : null;
      ZUI().cancelMode(); renderBar(); syncShimmer(); H.toast(tr('Auf der Vorschau malen. Alt oder E radiert. Esc beendet.') + (isVid() ? ' ' + tr('Im Video steht die Zone still.') : ''));
    } else { ZUI().shimmer(null, false); st.drag = null; }
  }
  function syncShimmer() {
    const z = st.target && zones().find(q => q.id === st.target);
    ZUI().shimmer(z && st.active ? { src: z.id, inv: false, soft: 0, flat: true } : null, !!z);
  }
  function setRing(e) {
    const r = H.vp.getBoundingClientRect(), d = st.size * H.vp.offsetHeight;
    ring.style.width = ring.style.height = d + 'px'; ring.style.left = ((e.clientX - r.left) / r.width * 100) + '%'; ring.style.top = ((e.clientY - r.top) / r.height * 100) + '%';
    ring.classList.add('on'); ring.classList.toggle('erase', st.erase || !!e.altKey);
  }
  function hover(e) { if (!st.drag) setRing(e); }

  /* Ziel-Zone: gewaehlte Pixel-Zone oder eine neue (leer, in Bildgroesse der Quelle) */
  function targetZone() {
    let z = st.target && zones().find(q => q.id === st.target && q.kind === 'mask');
    if (z && H.masks.get(Z.pixKey(z))) return { z, fresh: false };
    const s = H.srcSize(), sz = pixSize(s[0], s[1]);
    if (z) { Z.setPix(z, H.masks, new Uint8Array(sz.w * sz.h), sz.w, sz.h); return { z, fresh: false }; }
    z = ZUI().newPixelZone(sz.w, sz.h); if (!z) return null;
    st.target = z.id; st.edges = null; return { z, fresh: true };
  }

  function down(e) {
    if (!st.active || (e.button != null && e.button !== 0)) return;
    e.stopPropagation(); e.preventDefault(); closeMenu(false);
    const tz = targetZone(); if (!tz) { H.toast(tr('Die Zone ließ sich nicht anlegen.'), true); return; }
    const z = tz.z, old = H.masks.get(Z.pixKey(z)), w = old.w, hh = old.h, buf = new Uint8Array(old.data);
    z.rev = (z.rev || 1) + 1; z.w = w; z.h = hh;   // neuer Schluessel: Rueckgaengig holt die alten Pixel zurueck
    const erase = st.erase || e.altKey, g = geom(), f0 = fracOf(e), r0 = radiusMask(g, f0[0], f0[1], st.size / 2, w, hh);
    let ref = null;
    if (st.follow) {
      try { if (!st.px || st.px.w !== w || st.px.h !== hh) { const d = H.srcPixels(w, hh); st.px = d ? { d, w, h: hh } : null; st.edges = null; } } catch (er) { st.px = null; }
      const Ops = root.DotCutOps;
      if (st.px && Ops) { if (!st.edges) st.edges = Ops.edgeMap(st.px.d, w, hh); const m0 = toMask(g, f0[0], f0[1], w, hh); ref = Ops.pickLab(st.px.d, w, hh, clamp(Math.floor(m0[0]), 0, w - 1), clamp(Math.floor(m0[1]), 0, hh - 1)); }
      else st.follow = false, renderBar();
    }
    st.drag = { z, buf, w, h: hh, erase, last: toMask(g, f0[0], f0[1], w, hh), fresh: tz.fresh, ref, moved: 0, raf: 0, pid: e.pointerId };
    try { cap.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
    cap.addEventListener('pointermove', move); cap.addEventListener('pointerup', up); cap.addEventListener('pointercancel', up);
    document.body.classList.add('zov-drag');
    ZUI().shimmer({ src: z.id, inv: false, soft: 0, flat: true }, true);
    dab(g, f0, f0); push(); setRing(e);
  }
  function dab(g, a, b) {
    const d = st.drag, w = d.w, h = d.h, ra = radiusMask(g, b[0], b[1], st.size / 2, w, h), pb = toMask(g, b[0], b[1], w, h), Ops = root.DotCutOps;
    const fn = (x, y) => {
      if (st.follow && st.edges && st.px && Ops) Ops.edgeStamp(d.buf, st.px.d, st.edges, w, h, x, y, ra, { sens: 0.6, erase: d.erase, ref: d.ref });
      else stamp(d.buf, w, h, x, y, ra, st.hard, d.erase);
    };
    strokeTo(d.last, pb, ra, fn); if (a === b) fn(pb[0], pb[1]); d.last = pb; d.moved++;
  }
  function push() {   // Puffer in die Registerzone schreiben (Textur laedt neu) und neu zeichnen; Schimmer folgt ueber DotZonesUI.tick
    const d = st.drag; if (!d) return;
    H.masks.set(Z.pixKey(d.z), d.buf, d.w, d.h); H.redraw();
  }
  function move(e) {
    const d = st.drag; if (!d || e.pointerId !== d.pid) return; setRing(e);
    const g = geom(), evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    let prev = null; (evs.length ? evs : [e]).forEach(ev => { const f = fracOf(ev); dab(g, prev || f, f); prev = f; });
    push();
  }
  function up(e) {
    const d = st.drag; if (!d) return;
    cap.removeEventListener('pointermove', move); cap.removeEventListener('pointerup', up); cap.removeEventListener('pointercancel', up);
    document.body.classList.remove('zov-drag'); try { cap.releasePointerCapture(d.pid); } catch (er) { /* ignore */ }
    st.drag = null; push();
    H.invalidate(); H.commit(); ZUI().select(d.z.id, false); renderBar(); syncShimmer();
    if (d.fresh && !d.erase) openMenu(d.z, e);
  }

  /* ---------- Menue "Was soll hier anders sein?" ---------- */
  function closeMenu(keep) {
    if (!menu) return; menu.remove(); menu = null;
    document.removeEventListener('pointerdown', outside, true);
    if (st.active) syncShimmer(); else ZUI().shimmer(null, false);
  }
  const outside = ev => { if (menu && !menu.contains(ev.target)) closeMenu(true); };
  function placeMenu(ev) {
    const r = H.stage.getBoundingClientRect(), mw = Math.min(290, r.width - 16);
    menu.style.width = mw + 'px';
    let x = ev && ev.clientX != null ? ev.clientX - r.left : r.width / 2, y = ev && ev.clientY != null ? ev.clientY - r.top : r.height / 2;
    x = clamp(x - mw / 2, 8, Math.max(8, r.width - mw - 8)); menu.style.left = x + 'px';
    const mh = menu.offsetHeight || 220; y = clamp(y + 18, 44, Math.max(44, r.height - mh - 8)); menu.style.top = y + 'px';
  }
  function openMenu(z, ev, mode, extra) {
    closeMenu(true); const h = H.h;
    menu = h('div', { class: 'zp-menu stage-ui', role: 'dialog', 'aria-label': tr('Was soll hier anders sein?') }); menu._z = z; menu._ev = ev;
    H.stage.append(menu);
    const item = (t, small, fn) => { const b = h('button', { type: 'button', class: 'zp-it' }, h('b', { text: tr(t) }), small ? h('small', { text: tr(small) }) : null); b.addEventListener('click', fn); return b; };
    const head = t => h('p', { class: 'zp-q', text: tr(t) });
    if (!mode) {
      menu.append(head('Was soll hier anders sein?'),
        item('Effekt hinzufügen', 'Ein Effekt wirkt nur in dieser Zone', () => openMenu(z, ev, 'fx')),
        item('Anderer Stil', 'Hier bekommt das Bild einen eigenen Stil', () => styled(z, ev)),
        item('Hier kein Stil', 'Der Stil wirkt überall außer hier', () => { const S = H.S(); root.DotMasks.setSrc(S.style, z.id, true); H.invalidate(); H.commit(); H.refresh(['style', 'zones']); closeMenu(false); H.toast(tr('Hier ist kein Stil: die Zone ist vom Stil ausgenommen.')); }),
        h('p', { class: 'zp-hint', text: tr('Esc oder daneben tippen: nur die Zone behalten.') }));
    } else if (mode === 'fx') {
      menu.append(head('Welcher Effekt?'));
      const list = h('div', { class: 'zp-list' });
      H.fxList().forEach(f => { const b = h('button', { type: 'button', class: 'zp-it small' }, h('b', { text: tr(f.label) }), h('small', { text: tr(f.cat || '') })); b.addEventListener('click', () => { H.addMaskedEffect(f.id, z.id); closeMenu(false); }); list.append(b); });
      menu.append(list, item('Zurück', '', () => openMenu(z, ev)));
    } else if (mode === 'style') {
      const L = extra; menu.append(h('p', { class: 'zp-q', text: tr('Welcher Stil für „{name}“?', { name: tr(L.name) }) }));
      const list = h('div', { class: 'zp-list' });
      H.styleModes().forEach(m => { const b = h('button', { type: 'button', class: 'zp-it small' }, h('b', { text: tr(m[1]) }), h('small', { text: tr(m[2] || '') })); b.addEventListener('click', () => { H.objectMode(L, m[0]); closeMenu(false); }); list.append(b); });
      list.append(h('p', { class: 'zp-sub', text: tr('Looks') }));
      H.looks().forEach((lk, i) => { const b = h('button', { type: 'button', class: 'zp-it small' }, h('b', { text: tr(lk.name) })); b.addEventListener('click', () => { H.objectLook(L, i); closeMenu(false); }); list.append(b); });
      menu.append(list, item('So lassen', 'Der Look des Projekts bleibt als Startwert', () => closeMenu(false)));
    }
    document.addEventListener('pointerdown', outside, true);
    placeMenu(ev); const f = menu.querySelector('.zp-it'); if (f && !H.coarse) f.focus({ preventScroll: true });
    menu.addEventListener('keydown', k => { if (k.key === 'Escape') { k.stopPropagation(); closeMenu(true); } });
  }
  function styled(z, ev) {
    const m = H.masks.get(Z.pixKey(z)); if (!m) return;
    const L = H.makeZoneObject(z, m.data, m.w, m.h); if (!L) { H.toast(tr('Das Objekt ließ sich nicht anlegen.'), true); closeMenu(false); return; }
    openMenu(z, ev, 'style', L);
  }
  /* Stil-Schnellwahl fuer ein vorhandenes Objekt (Motiv nach dem Trennen) */
  function pickStyle(L, ev) {
    ensureUI(); const z = { id: '' }; openMenu(z, ev || { clientX: 0, clientY: 0, noPos: true }, 'style', L);
    if (menu && (!ev || ev.noPos)) { const r = H.stage.getBoundingClientRect(); menu.style.left = Math.max(8, r.width / 2 - 145) + 'px'; menu.style.top = '60px'; }
  }

  function keys(e) {
    if (!st.active || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || '')) return;
    if (e.ctrlKey || e.metaKey) return;
    if (e.key === 'Escape') { if (menu) closeMenu(true); else H.setTool('hand'); e.stopPropagation(); return; }
    if (e.key === 'e' || e.key === 'E') { st.erase = !st.erase; renderBar(); e.stopPropagation(); e.preventDefault(); }
    else if (e.key === '[') { st.size = clamp(st.size - 0.01, 0.02, 0.4); renderBar(); } else if (e.key === ']') { st.size = clamp(st.size + 0.01, 0.02, 0.4); renderBar(); }
  }

  /* ---------- Motiv und Hintergrund trennen ---------- */
  async function split() {
    if (!H) return null;
    const S = H.S();
    if (S.src.kind !== 'image' && S.src.kind !== 'video') { H.toast(tr('Zum Trennen erst ein Bild oder Video als Quelle öffnen.'), true); return null; }
    if (!H.hasSubject()) { await H.openCutout(); if (!H.hasSubject()) { H.toast(tr('Erst das Motiv freistellen, dann trennen.')); return null; } }
    const L = H.makeSubjectObject(); if (!L) { H.toast(tr('Das Motiv ließ sich nicht abtrennen.'), true); return null; }
    H.invalidate(); H.commit(); H.refresh(['media', 'zones']);
    H.toast(tr('Getrennt: Das Projekt bleibt der Hintergrund, „Motiv“ liegt deckungsgleich darüber. Jetzt dem Motiv einen Stil geben.'));
    ensureUI(); const r = H.stage.getBoundingClientRect(); pickStyle(L, { clientX: r.left + r.width / 2, clientY: r.top + 40 });
    return L;
  }

  function init(hooks) { H = hooks; ui = true; }
  function toolChanged(t) { if (!H) return; if (t === 'zonepaint') activate(true); else if (st.active) activate(false); }
  Object.assign(API, { init, toolChanged, split, pickStyle, state: st, open: () => H && H.setTool('zonepaint') });
})(typeof self !== 'undefined' ? self : this);
