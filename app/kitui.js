'use strict';
/* DOT LAB - Stufe 6 G: Bedienung des Stil-Baukastens (window.DotKitUI).
   Die Karte „Baukasten“ zeigt sechs Zeilen (Bild, Linie, Material, Schrift, Farbe, Aufbau): Name der Belegung, ‹ ›, Wuerfel, Schloss,
   Klick auf den Namen oeffnet eine Auswahl mit kleinen Vorschaubildern. Die Karte ist eine Ansicht (kein Kettenglied) und lebt in-place:
   die Elemente bleiben stehen, update() setzt nur Texte und Zustaende (Fokus geht beim Wechseln nicht verloren).
   Teil 1 (rein, per Node testbar): usable, rowModel, cycle, fineTarget.
   Teil 2 (DOM): init(hooks), mount(panel), update(), closePicker(). hooks:
     values() -> { slot: belegungsId } | null     apply(slot, id)      roll()      rollSlot(slot)
     locked(slot) -> bool   lock(slot) -> bool    preview(slot, id, canvas, {w,h}) -> Promise   previewDone()   busy() -> bool
     regrow() / canRegrow() -> bool (Fach Linie: Startwert des Linien-Effekts weiterzaehlen)
     ignored(slot) -> bool (Farbe ohne Wirkung)   fine(slot) -> Ziel | null    go(Ziel)        presets(slot) / labels(slot) kommen aus window.DotKit */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B2: Node-Tests */
  const trc = (s, v) => { const x = globalThis.I18n.t(s, v); return x.charAt(0).toUpperCase() + x.slice(1); };   /* wie tr, aber gross am Anfang: 'Linie' steht im Woerterbuch klein */
  const tr = (s, v) => globalThis.I18n.t(s, v);   /* i18n-done */
  /* ---------- Teil 1: rein ---------- */
  /* Belegungen, die ‹ › und die Auswahl anbieten: Quellenwechsel (Generator-Looks) gehoeren nicht dazu (wie beim Wuerfeln) */
  const usable = p => !!p && !(p.patch && (p.patch.src || p.patch.gen));
  function rowModel(slot, label, presets, value, locked) {
    const p = (presets || []).find(x => x.id === value);
    return { slot, label: trc(label), value: p ? p.id : 'eigen', name: p ? tr(p.label) : tr('Eigen'), own: !p, off: !!p && p.id === 'aus', locked: !!locked };
  }
  /* Farbe ohne Wirkung: dezenter Hinweis unter der Zeile „Farbe“ (Bedingung: DotKit.colorIgnored) */
  const COLOR_NOTE = tr('wirkt bei diesem Bild-Stil nicht');
  const colorNote = (slot, ignored) => (slot === 'farbe' && ignored ? COLOR_NOTE : '');
  /* naechste/vorige Belegung mit Umlauf; „Eigen“ (value nicht in der Liste): › = erste, ‹ = letzte */
  function cycle(list, value, dir) {
    const n = (list || []).length; if (!n) return null;
    const i = list.findIndex(p => p.id === value);
    if (i < 0) return list[dir > 0 ? 0 : n - 1].id;
    return list[(((i + (dir > 0 ? 1 : -1)) % n) + n) % n].id;
  }
  /* Sprung „Feinheiten“: Zielkarte zum Fach oder null (Fach aus / kein Effekt vorhanden) */
  function fineTarget(slot, S, fxIds) {
    S = S || {};
    if (slot === 'schrift') return S.text && S.text.on ? 'text' : null;
    if (slot !== 'linie' && slot !== 'material' && slot !== 'aufbau') return null;
    const fx = S.fx || [];
    for (let i = 0; i < fx.length; i++) if ((fxIds || []).includes(fx[i].id) && fx[i].on !== false) return 'fx#' + (fx[i].uid != null ? fx[i].uid : 5000 + i);
    return null;
  }

  /* Stufe 7 B: „Neu wachsen“ im Fach Linie - Uid des ersten eingeschalteten Linien-Effekts oder null (dann ist der Knopf verborgen) */
  function regrowTarget(S) {
    const fx = (S && S.fx) || [];
    for (let i = 0; i < fx.length; i++) if (fx[i].id === 'linie' && fx[i].on !== false) return fx[i].uid != null ? fx[i].uid : 5000 + i;
    return null;
  }

  /* ---------- Teil 2: DOM ---------- */
  let H = null, rootEl = null, rows = {}, openSlot = null, job = 0, pending = 0;
  const KIT = () => root.DotKit;
  const LABEL_EIGEN = tr('Eigen');
  function el(tag, cls, text, attrs) {
    const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text;
    Object.keys(attrs || {}).forEach(k => e.setAttribute(k, attrs[k])); return e;
  }
  const ICON = {
    dice: '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><rect x="1.5" y="1.5" width="13" height="13" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="5.2" cy="5.2" r="1.2" fill="currentColor"/><circle cx="10.8" cy="5.2" r="1.2" fill="currentColor"/><circle cx="8" cy="8" r="1.2" fill="currentColor"/><circle cx="5.2" cy="10.8" r="1.2" fill="currentColor"/><circle cx="10.8" cy="10.8" r="1.2" fill="currentColor"/></svg>',
    grow: '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path d="M8 14.5V7.5M8 9.5C8 6 5.5 4.5 2.5 4.5 2.5 8 4.5 9.5 8 9.5ZM8 7.5C8 4.5 10 2.5 13.5 2.5 13.5 6 11.5 7.5 8 7.5Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>',
    lock: '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><rect x="2.5" y="7" width="11" height="7.5" fill="currentColor"/><path class="kit-sh" d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>'
  };
  function iconBtn(cls, icon, label, title) {
    const b = el('button', 'kit-b ' + cls, null, { type: 'button', 'aria-label': label, title: title || label });
    b.innerHTML = icon; return b;
  }
  const presetsOf = slot => (KIT() ? KIT().presets(slot) : []);
  const listOf = slot => presetsOf(slot).filter(usable);
  const slotLabel = slot => trc(KIT().slot(slot).label);

  function build() {
    rootEl = el('div', 'kit', null, { 'data-kit': '1' });
    const top = el('div', 'kit-top');
    /* Stufe 13 U16: kein Erklaersatz; der Hinweis steht als Tooltip am Knopf */
    const all = el('button', 'btn sm kit-all', null, { type: 'button', title: tr('Alle Fächer würfeln, die nicht gesperrt sind. Wer nichts anfasst, behält seinen Stil; das Schloss schützt ein Fach.') });
    all.append(el('span', null, tr('Alles würfeln')));
    all.addEventListener('click', () => { if (H) H.roll(); });
    top.append(all); rootEl.append(top);
    const list = el('div', 'kit-rows', null, { role: 'list', 'aria-label': tr('Fächer des Baukastens') });
    KIT().SLOTS.forEach(sl => list.append(buildRow(sl.id, trc(sl.label))));
    rootEl.append(list);
  }

  function buildRow(slot, label) {
    const row = el('div', 'kit-row', null, { role: 'listitem', 'data-slot': slot });
    const head = el('div', 'kit-hd');
    const fine = el('button', 'kit-fine', tr('Feinheiten'), { type: 'button', 'aria-label': tr('{fach}: Feinheiten', { fach: label }), title: tr('Zur Karte mit allen Reglern dieses Fachs'), hidden: '' });
    fine.addEventListener('click', () => { const t = H && H.fine(slot); if (t) H.go(t); });
    head.append(el('span', 'kit-slot', label));
    let regrow = null;
    if (slot === 'linie') {
      regrow = el('button', 'kit-regrow', null, { type: 'button', 'aria-label': tr('Linien neu wachsen lassen'), title: tr('Neue Variante: gleiche Einstellungen, neuer Startwert'), hidden: '' });
      regrow.innerHTML = ICON.grow; regrow.append(el('span', null, tr('Neu wachsen')));
      regrow.addEventListener('click', () => { if (H && H.regrow) H.regrow(); });
      head.append(regrow);
    }
    head.append(fine);
    const ctl = el('div', 'kit-ctl');
    const prev = el('button', 'kit-b kit-prev', null, { type: 'button' }), next = el('button', 'kit-b kit-next', null, { type: 'button' });
    if (root.DotIcons) { prev.append(root.DotIcons.el('chevron', { size: 14, rotate: 90 })); next.append(root.DotIcons.el('chevron', { size: 14, rotate: -90 })); }   /* Stufe 13 U18: eigene Symbole statt Schriftzeichen */
    const name = el('button', 'kit-name', null, { type: 'button', 'aria-haspopup': 'true', 'aria-expanded': 'false' });
    const nameT = el('span', 'kit-nt'); name.append(nameT);
    const dice = iconBtn('kit-dice', ICON.dice, tr('{fach} würfeln', { fach: label }), tr('Nur dieses Fach würfeln'));
    const lock = iconBtn('kit-lock', ICON.lock, tr('{fach} sperren', { fach: label }), tr('Sperren: „Alles würfeln“ lässt dieses Fach in Ruhe'));
    lock.setAttribute('aria-pressed', 'false');
    ctl.append(name, prev, next, dice, lock);
    const pick = el('div', 'kit-pick', null, { role: 'group', 'aria-label': tr('{fach}: Belegung wählen', { fach: label }), hidden: '' });
    row.append(head, ctl);
    /* Z1: Chip "Wo?" je Fach. Stufe 12 A: auch Schrift und Farbe haben den Platz; er bleibt verborgen, solange H.zoneOwner(slot) fuer das Fach null liefert
       (derzeit der Fall: die Render-Seite kennt keine Zone fuer Text oder Farbe allein, siehe Bericht Stufe 12 A). Sobald app.js dort einen Eigner nennt, erscheint der Chip. */
    const zw = el('div', 'kit-zone', null, { hidden: '' });
    if (zw) row.append(zw);
    const note = slot === 'farbe' ? el('p', 'kit-note', COLOR_NOTE, { hidden: '' }) : null;
    if (note) row.append(note);
    /* Stufe 12 E: Plakat- und Ornament-Werkzeuge (plakat.js, ornzone.js) haengen sich in die Faecher Schrift und Linie; fehlt das Modul, bleibt die Zeile wie vorher */
    if (slot === 'schrift' || slot === 'linie') {
      const tw = el('div', 'kit-tools', null, { 'data-tools': slot });
      if (slot === 'schrift') { if (root.DotPlakat) root.DotPlakat.mount(tw); if (root.DotOrnZone) root.DotOrnZone.mountText(tw); }
      else if (root.DotOrnZone) root.DotOrnZone.mountLines(tw);
      if (tw.firstChild) row.append(tw);
    }
    row.append(pick);
    const r = rows[slot] = { slot, label, row, zw, zsig: null, fine, regrow, note, prev, next, name, nameT, dice, lock, pick, tiles: [], value: null };
    const step = dir => { if (!H) return; const id = cycle(listOf(slot), r.value, dir); if (id) H.apply(slot, id); };
    prev.addEventListener('click', () => step(-1));
    next.addEventListener('click', () => step(1));
    dice.addEventListener('click', () => { if (H) H.rollSlot(slot); });
    lock.addEventListener('click', () => { if (H) { H.lock(slot); update(); } });
    name.addEventListener('click', () => { if (openSlot === slot) closePicker(true); else openPicker(slot); });
    row.addEventListener('keydown', ev => {
      if (ev.target.closest && ev.target.closest('.kit-pick')) return;
      if (ev.key === 'Escape' && openSlot === slot) { ev.preventDefault(); ev.stopPropagation(); closePicker(true); return; }
      if ((ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') && !ev.ctrlKey && !ev.metaKey && !ev.altKey && ev.target.closest('.kit-ctl')) {
        ev.preventDefault(); step(ev.key === 'ArrowLeft' ? -1 : 1);
      }
    });
    pick.addEventListener('keydown', ev => {
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); closePicker(true); return; }
      const mv = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }[ev.key]; if (!mv) return;
      const bs = r.tiles.map(t => t.btn), i = bs.indexOf(document.activeElement); if (i < 0) return;
      ev.preventDefault(); const j = Math.max(0, Math.min(bs.length - 1, i + mv)); bs[j].focus();
    });
    return row;
  }

  /* ---------- Auswahl mit Vorschaubildern ---------- */
  function openPicker(slot) {
    if (openSlot) closePicker(false);
    const r = rows[slot]; if (!r) return;
    openSlot = slot; r.pick.hidden = false; r.name.setAttribute('aria-expanded', 'true'); r.row.classList.add('open');
    r.pick.textContent = ''; r.tiles = [];
    const cur = r.value;
    listOf(slot).forEach(p => {
      const cv = el('canvas', 'kit-cv', null, { 'aria-hidden': 'true', width: 160, height: 100 });
      const b = el('button', 'kit-tile', null, { type: 'button', 'data-id': p.id, 'aria-pressed': String(p.id === cur) });
      b.append(cv, el('span', 'kit-tl', tr(p.label)));
      if (p.needs) b.append(el('span', 'kit-need', KIT().NEEDS_LABEL));   /* S7 */
      b.title = tr(p.label) + (p.needs ? ' – ' + KIT().NEEDS_LABEL : '');
      b.addEventListener('click', () => { closePicker(true); if (H) H.apply(slot, p.id); });
      r.pick.append(b); r.tiles.push({ id: p.id, btn: b, cv });
    });
    const first = r.tiles.find(t => t.id === cur) || r.tiles[0];
    if (first) { first.btn.focus({ preventScroll: true }); try { first.btn.scrollIntoView({ block: 'nearest' }); } catch (e) { /* ignore */ } }
    renderTiles(slot);
  }
  function closePicker(focus) {
    if (!openSlot) return;
    const r = rows[openSlot]; job++; openSlot = null;
    r.pick.hidden = true; r.pick.textContent = ''; r.tiles = []; r.name.setAttribute('aria-expanded', 'false'); r.row.classList.remove('open');
    if (focus) r.name.focus();
  }
  /* Vorschauen nacheinander rendern (nur beim Oeffnen; der Browser bleibt zwischen den Bildern bedienbar) */
  async function renderTiles(slot) {
    const my = ++job, r = rows[slot], tiles = r.tiles.slice();
    if (!H || !H.preview) return;
    /* die aktuelle Belegung zuerst, dann der Rest */
    tiles.sort((a, b) => (b.id === r.value) - (a.id === r.value));
    for (const t of tiles) {
      if (my !== job) return;
      if (H.busy && H.busy()) return;
      try { await H.preview(slot, t.id, t.cv, { w: 160, h: 100 }); t.btn.classList.add('ready'); } catch (err) { console.warn('kit preview', err); }
      await new Promise(res => setTimeout(res, 12));
    }
    if (my === job && H.previewDone) H.previewDone();
  }

  /* ---------- Anzeige aktualisieren (in place) ---------- */
  function update() {
    if (!rootEl || !H || !KIT()) return;
    let vals = null; try { vals = H.values(); } catch (e) { vals = null; }
    if (!vals) return;
    KIT().SLOTS.forEach(sl => {
      const r = rows[sl.id]; if (!r) return;
      const m = rowModel(sl.id, sl.label, sl.presets, vals[sl.id], H.locked(sl.id));
      if (r.value !== m.value || r.nameT.textContent === '') {
        const had = r.value !== null && r.nameT.textContent !== m.name;
        r.value = m.value; r.nameT.textContent = m.name;
        if (had) { r.nameT.classList.remove('swap'); void r.nameT.offsetWidth; r.nameT.classList.add('swap'); }   /* kurzes Einblenden des neuen Namens */
        r.tiles.forEach(t => t.btn.setAttribute('aria-pressed', String(t.id === m.value)));
      }
      r.row.dataset.off = String(m.off); r.row.dataset.own = String(m.own);
      r.name.setAttribute('aria-label', tr('{fach}: {name} – Auswahl öffnen', { fach: m.label, name: m.name }));
      r.prev.setAttribute('aria-label', tr('{fach}: vorige Belegung', { fach: m.label })); r.prev.title = tr('Vorige Belegung');
      r.next.setAttribute('aria-label', tr('{fach}: nächste Belegung', { fach: m.label })); r.next.title = tr('Nächste Belegung');
      r.lock.setAttribute('aria-pressed', String(m.locked));
      r.lock.setAttribute('aria-label', m.locked ? tr('{fach} ist gesperrt – freigeben', { fach: m.label }) : tr('{fach} sperren', { fach: m.label }));
      r.row.classList.toggle('locked', m.locked);
      if (r.note) { let ig = false; try { ig = !!(H.ignored && H.ignored(sl.id)); } catch (e) { ig = false; } r.note.hidden = !colorNote(sl.id, ig); }
      if (r.regrow) { let ok = false; try { ok = !!(H.canRegrow && H.canRegrow()); } catch (e) { ok = false; } r.regrow.hidden = !ok; }
      if (r.zw) zoneChip(r);
      if (sl.id === 'schrift' || sl.id === 'linie') { try { if (root.DotPlakat && sl.id === 'schrift') root.DotPlakat.refresh(); if (root.DotOrnZone) root.DotOrnZone.refresh(); } catch (e) { /* Werkzeuge sind Beigabe */ } }
      const t = H.fine ? H.fine(sl.id) : null; r.fine.hidden = !t; r.fine.dataset.target = t || '';
    });
  }
  /* Z1: Chip "Wo?" des Fachs (Eigner = Stil bzw. der erste eingeschaltete Effekt des Fachs); wird nur neu gebaut, wenn sich Eigner, Maske oder Zonen aendern */
  function zoneChip(r) {
    const Zu = root.DotZonesUI; let z = null; try { z = Zu && H.zoneOwner ? H.zoneOwner(r.slot) : null; } catch (e) { z = null; }
    const sig = z ? JSON.stringify([z.owner.uid == null ? 's' : z.owner.uid, z.owner.mask || null, (H.zoneList ? H.zoneList() : null)]) : '';
    r.zw.hidden = !z; if (sig === r.zsig && (!z || z.owner === r.zown)) return; r.zsig = sig; r.zown = z ? z.owner : null; r.zw.textContent = '';   /* Stufe 12 A2: Eigner kann nach Palette/Rueckgaengig ein neues Objekt gleichen Inhalts sein (S.col, S.text) */
    if (z) r.zw.append(Zu.chip(null, z.owner, { changed: () => { if (H.zoneChanged) H.zoneChanged(); }, rebuild: () => { r.zsig = null; update(); }, kit: true }));
  }
  /* Aenderungen von aussen (Regler, Undo, Laden) rechnen wir pro Einzelbild einmal zusammen */
  function soon() { if (pending) return; pending = setTimeout(() => { pending = 0; update(); }, 30); }

  function mount(panel) {
    if (!KIT() || !KIT().SLOTS) return;
    if (!rootEl) build();
    if (rootEl.parentNode !== panel) panel.append(rootEl);
    update();
  }
  function init(hooks) { H = hooks; update(); }

  const API = { usable, rowModel, colorNote, COLOR_NOTE, cycle, fineTarget, regrowTarget, LABEL_EIGEN, init, mount, update, soon, closePicker };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotKitUI = API;
})(typeof self !== 'undefined' ? self : this);
