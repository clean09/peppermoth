'use strict';
/* DOT LAB - Phase 4 F8: benannte Schnappschuesse (window.DotSnapshots).
   Ein Schnappschuss = Zustand wie eine Voreinstellung (stateForPreset) + kleines JPEG-Vorschaubild. Klick wendet an; "◧" zeigt ihn in der
   Teilungsansicht gegen das aktuelle Bild (statt gegen das Original).
   Teil 1 (rein, ohne DOM, per Node testbar): Speicher, Hinzufuegen, Umbenennen, Loeschen, Namen.
   Teil 2 (Browser): Leiste unter der Vorschau (#snapbar), Hooks aus app.js.
   Speicher: localStorage "dotlab.snap.v1" - hoechstens 12 Eintraege, Vorschau 160 px breit als JPEG (ca. 5 KB), Zustand ohne Quelle/Ebenen;
   so bleibt der Speicher unter einigen hundert KB. Schlaegt das Schreiben fehl (Speicher voll), bleibt die Sitzung nutzbar und es erscheint ein Hinweis. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B2: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);   /* i18n-done */
  const KEY = 'dotlab.snap.v1', MAX_ITEMS = 12, MAX_NAME = 28;
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);

  function readJSON(storage, key, fallback) { try { const t = storage && storage.getItem(key); return t == null ? fallback : JSON.parse(t); } catch (e) { return fallback; } }
  function writeJSON(storage, key, val) { try { storage.setItem(key, JSON.stringify(val)); return true; } catch (e) { return false; } }

  /* ---------- Teil 1: reine Funktionen ---------- */
  function cleanName(n) { return String(n == null ? '' : n).replace(/\s+/g, ' ').trim().slice(0, MAX_NAME); }
  function normalizeItem(it) {
    if (!isObj(it) || it.id == null || !isObj(it.state)) return null;
    const name = cleanName(it.name); if (!name) return null;
    const thumb = typeof it.thumb === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(it.thumb) ? it.thumb : '';
    return { id: String(it.id), name, state: it.state, thumb, t: +it.t || 0 };
  }
  function emptyStore() { return { v: 1, seq: 0, items: [] }; }
  function loadStore(storage) {
    const s = readJSON(storage, KEY, null);
    if (!isObj(s) || s.v !== 1 || !Array.isArray(s.items)) return emptyStore();
    const items = s.items.map(normalizeItem).filter(Boolean).slice(0, MAX_ITEMS);
    let seq = +s.seq || 0;
    items.forEach(it => { const m = /^snap:(\d+)$/.exec(it.id); if (m && +m[1] > seq) seq = +m[1]; });
    return { v: 1, seq, items };
  }
  function saveStore(storage, store) { return writeJSON(storage, KEY, { v: 1, seq: store.seq, items: store.items }); }

  const fold = t => String(t == null ? '' : t).toLowerCase();
  const taken = (store, name, exceptId) => store.items.some(it => it.id !== exceptId && fold(it.name) === fold(name));
  /* "Stand 1", "Stand 2", ... - der erste freie Name */
  function defaultName(store) { let i = 1; while (taken(store, tr('Stand {i}', { i: i }))) i++; return tr('Stand {i}', { i: i }); }
  /* Gleicher Name mehrfach ist erlaubt, wird aber mit " 2", " 3" unterscheidbar gemacht. */
  function uniqueName(store, name, exceptId) {
    const base = cleanName(name); if (!base) return '';
    let n = base, i = 1;
    while (taken(store, n, exceptId)) { i++; const suf = ' ' + i; n = base.slice(0, MAX_NAME - suf.length) + suf; }
    return n;
  }
  /* Neuer Schnappschuss. Gibt { ok, store, item } oder { ok:false, error } zurueck; aendert store nicht. */
  function add(store, name, state, thumb, now) {
    if (!isObj(state)) return { ok: false, error: tr('Kein Zustand zum Merken.') };
    if (store.items.length >= MAX_ITEMS) return { ok: false, error: tr('Es sind höchstens {MAX_ITEMS} Schnappschüsse möglich. Bitte einen löschen.', { MAX_ITEMS: MAX_ITEMS }) };
    const nm = uniqueName(store, cleanName(name) || defaultName(store));
    const seq = store.seq + 1;
    const item = { id: 'snap:' + seq, name: nm, state, thumb: typeof thumb === 'string' ? thumb : '', t: now || 0 };
    return { ok: true, store: { v: 1, seq, items: store.items.concat([item]) }, item };
  }
  function rename(store, id, name) {
    const nm = cleanName(name); if (!nm) return { ok: false, error: tr('Der Name darf nicht leer sein.') };
    const at = store.items.findIndex(it => it.id === id); if (at < 0) return { ok: false, error: tr('Schnappschuss nicht gefunden.') };
    const items = store.items.slice(); items[at] = Object.assign({}, items[at], { name: uniqueName(store, nm, id) });
    return { ok: true, store: { v: 1, seq: store.seq, items }, item: items[at] };
  }
  function remove(store, id) {
    const items = store.items.filter(it => it.id !== id);
    return { v: 1, seq: store.seq, items, removed: items.length !== store.items.length };
  }
  function find(store, id) { return store.items.find(it => it.id === id) || null; }

  /* ---------- Teil 2: Browser ---------- */
  const ST = { store: emptyStore(), hooks: null, bar: null, cmpId: null, renaming: null, ready: false, shown: true };   /* shown: Stufe 14 R3 (T1-09), Esc blendet die Leiste aus, ein neuer Schnappschuss oder der Knopf zeigt sie wieder */
  function ls() { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; } }
  function commit(next) {
    ST.store = next; const ok = saveStore(ls(), next);
    if (!ok && ST.hooks && ST.hooks.toast) ST.hooks.toast(tr('Speicher voll: Die Schnappschüsse bleiben nur bis zum Schließen erhalten.'), true);
    return ok;
  }
  const el = (tag, props, ...kids) => {
    const e = document.createElement(tag);
    for (const k in props || {}) { const v = props[k]; if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else e.setAttribute(k, v === true ? '' : v); }
    kids.flat().forEach(c => { if (c != null && c !== false) e.append(c); });
    return e;
  };
  const cmpOn = () => !!ST.cmpId && !!(ST.hooks && ST.hooks.compareShown && ST.hooks.compareShown());

  function doAdd() {
    const H = ST.hooks; if (!H) return;
    let state, thumb = '';
    try { state = H.capture(); thumb = H.thumb(); } catch (e) { if (H.toast) H.toast(tr('Schnappschuss fehlgeschlagen: {message}', { message: e.message }), true); return; }
    const r = add(ST.store, '', state, thumb, Date.now());
    if (!r.ok) { if (H.toast) H.toast(r.error, true); return; }
    commit(r.store); ST.shown = true; render();
    if (H.toast) H.toast(tr('Gemerkt: {name}', { name: r.item.name }));
    const li = ST.bar && ST.bar.querySelector('[data-id="' + r.item.id + '"]'); if (li && li.scrollIntoView) li.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }
  function doApply(id) { const it = find(ST.store, id); if (it && ST.hooks) { ST.hooks.apply(JSON.parse(JSON.stringify(it.state))); if (ST.hooks.toast) ST.hooks.toast(tr('Schnappschuss: {name}', { name: it.name })); } }
  function doCompare(id) {
    const it = find(ST.store, id), H = ST.hooks; if (!it || !H) return;
    if (cmpOn() && ST.cmpId === id) { ST.cmpId = null; H.setCompare(null); }
    else { ST.cmpId = id; H.setCompare({ id, name: it.name, state: JSON.parse(JSON.stringify(it.state)) }); }
    sync();
  }
  function doDelete(id) {
    const it = find(ST.store, id); if (!it) return;
    if (ST.cmpId === id) { ST.cmpId = null; if (ST.hooks) ST.hooks.setCompare(null); }
    commit(remove(ST.store, id)); render();
    if (ST.hooks && ST.hooks.toast) ST.hooks.toast(tr('Schnappschuss gelöscht: {name}', { name: it.name }));
    const f = ST.bar && ST.bar.querySelector('.snap-go, #snapAdd'); if (f) f.focus();
  }
  function commitRename(id, value) {
    ST.renaming = null;
    const r = rename(ST.store, id, value);
    if (r.ok) { commit(r.store); if (ST.cmpId === id && ST.hooks && ST.hooks.renameCompare) ST.hooks.renameCompare(r.item.name); }
    else if (ST.hooks && ST.hooks.toast) ST.hooks.toast(r.error, true);
    render(); const b = ST.bar && ST.bar.querySelector('[data-id="' + id + '"] .snap-ren'); if (b) b.focus();
  }
  function startRename(id) { ST.renaming = id; render(); const i = ST.bar && ST.bar.querySelector('.snap-edit'); if (i) { i.focus(); i.select(); } }

  function tile(it) {
    const on = cmpOn() && ST.cmpId === it.id;
    const li = el('li', { class: 'snap' + (on ? ' on' : ''), 'data-id': it.id });
    const go = el('button', { type: 'button', class: 'snap-go', title: tr('Anwenden: {name} (Doppelklick auf den Namen benennt um)', { name: it.name }), 'aria-label': tr('Schnappschuss „{name}“ anwenden', { name: it.name }) },
      it.thumb ? el('img', { src: it.thumb, alt: '', draggable: 'false' }) : el('span', { class: 'snap-ph' }, DotIcons.el('image')));
    go.onclick = () => doApply(it.id);
    li.append(go);
    if (ST.renaming === it.id) {
      const inp = el('input', { type: 'text', class: 'snap-edit', maxlength: String(MAX_NAME), 'aria-label': tr('Neuer Name') }); inp.value = it.name;
      let done = false;
      inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); done = true; commitRename(it.id, inp.value); } else if (e.key === 'Escape') { e.preventDefault(); done = true; ST.renaming = null; render(); const b = ST.bar.querySelector('[data-id="' + it.id + '"] .snap-ren'); if (b) b.focus(); } };
      inp.onblur = () => { if (!done) { done = true; commitRename(it.id, inp.value); } };
      li.append(inp);
    } else {
      const nm = el('span', { class: 'snap-name', text: it.name, title: tr('Doppelklick: umbenennen') });
      nm.ondblclick = () => startRename(it.id);
      li.append(nm);
    }
    const row = el('span', { class: 'snap-acts' });
    const cmp = el('button', { type: 'button', class: 'snap-cmp', 'aria-pressed': String(on), 'aria-label': tr('Mit „{name}“ vergleichen', { name: it.name }), title: tr('Vergleichen: Teilungsansicht zeigt „{name}“ links, das Jetzt rechts', { name: it.name }) }, DotIcons.el('split'));
    cmp.onclick = () => doCompare(it.id);
    const ren = el('button', { type: 'button', class: 'snap-ren', 'aria-label': tr('Schnappschuss „{name}“ umbenennen', { name: it.name }), title: tr('Umbenennen') }, DotIcons.el('draw'));
    ren.onclick = () => startRename(it.id);
    const x = el('button', { type: 'button', class: 'snap-x', 'aria-label': tr('Schnappschuss „{name}“ löschen', { name: it.name }), title: tr('Löschen'), text: '×' });
    x.onclick = () => doDelete(it.id);
    row.append(cmp, ren, x); li.append(row);
    return li;
  }
  function render() {
    const bar = ST.bar; if (!bar) return;
    const keepFocus = document.activeElement && bar.contains(document.activeElement) ? document.activeElement.className : '';
    bar.textContent = '';
    /* Stufe 13 U15: ohne Schnappschuesse keine Leiste und kein Erklaertext; gemerkt wird ueber den Knopf in der Werkzeugleiste (#btnSnap), Strg+K oder das Menue. */
    bar.hidden = !ST.store.items.length || !ST.shown;
    const sb0 = document.getElementById('btnSnap'); if (sb0) sb0.setAttribute('aria-pressed', String(!bar.hidden));   /* der Knopf zeigt, ob die Leiste offen ist */
    if (bar.hidden) { if (keepFocus) { const sb = document.getElementById('btnSnap'); if (sb) sb.focus(); } return; }
    const add1 = el('button', { type: 'button', class: 'btn sm', id: 'snapAdd', title: tr('Aktuellen Stand als Schnappschuss merken ({n} von {MAX_ITEMS})', { n: ST.store.items.length, MAX_ITEMS: MAX_ITEMS }) }, el('span', { text: tr('+ Merken') }));
    add1.onclick = doAdd;
    bar.append(add1);
    { const ul = el('ul', { class: 'snap-list', 'aria-label': tr('Schnappschüsse') }); ST.store.items.forEach(it => ul.append(tile(it))); bar.append(ul); }
    if (keepFocus === 'btn sm' && !ST.renaming) add1.focus();
  }
  /* Zeigt die Auswahl (aria-pressed, Rahmen) passend zum Zustand der Teilungsansicht. */
  function sync() {
    if (!ST.bar) return;
    ST.bar.querySelectorAll('.snap').forEach(li => { const on = cmpOn() && ST.cmpId === li.getAttribute('data-id'); li.classList.toggle('on', on); const b = li.querySelector('.snap-cmp'); if (b) b.setAttribute('aria-pressed', String(on)); });
  }
  /* Knopf "Stand merken": ist die Leiste per Esc ausgeblendet, zeigt der Knopf sie zuerst wieder; sonst merkt er den Stand */
  function press() { if (ST.store.items.length && !ST.shown) { ST.shown = true; render(); return; } doAdd(); }
  function hide() { if (!ST.shown) return; ST.shown = false; render(); }
  /* Liegt ein anderes Fenster, Menue oder Popover offen, gehoert Esc diesem */
  function otherOverlay() {
    if (document.body.classList.contains('lib-open')) return true;
    const sel = 'dialog[open], [role="dialog"], [role="alertdialog"], .fm-pop, .more-pop, .tb-pop, .addpop, .dp-box';
    return Array.prototype.some.call(document.querySelectorAll(sel), n => !n.hidden && n.id !== 'lib' && n.getClientRects().length > 0);
  }
  function onEsc(e) {
    if (e.key !== 'Escape' || e.defaultPrevented || !ST.bar || ST.bar.hidden) return;
    const t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (otherOverlay()) return;
    e.preventDefault(); e.stopPropagation();
    const had = ST.bar.contains(document.activeElement); hide();
    if (had) { const sb = document.getElementById('btnSnap'); if (sb) sb.focus(); }
  }
  function init(hooks, bar) {
    ST.hooks = hooks; ST.bar = bar || document.getElementById('snapbar'); ST.store = loadStore(ls()); ST.ready = true; render();
    if (!ST.escBound) { ST.escBound = true; document.addEventListener('keydown', onEsc, true); }   /* Erfassungsphase: auch ohne Fokus in der Leiste */
  }

  const API = {
    KEY, MAX_ITEMS, MAX_NAME, cleanName, loadStore, saveStore, defaultName, uniqueName, add, rename, remove, find,
    init, render, sync, press, hide, overlayOpen: otherOverlay, shown: () => ST.shown && !!ST.store.items.length,
    list: () => ST.store.items, apply: doApply, compare: doCompare, addCurrent: doAdd,
    get compareId() { return ST.cmpId; }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotSnapshots = API;
})(typeof self !== 'undefined' ? self : this);
