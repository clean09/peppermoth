'use strict';
/* DOT LAB - Phase 4 F3: eigene Paletten (window.DotPalettes).
   Teil 1 (rein, ohne DOM, per Node testbar): Speicher lesen/schreiben, Hinzufuegen, Loeschen, Pruefen von Importdateien.
   Teil 2 (Browser): ein Hook fuer app.js (own() liefert die Liste, Aenderungen melden sich ueber onChange).
   Eigene Paletten liegen in localStorage "dotlab.pal.v1" = { v: 1, seq, items: [{ id, name, mode, colors }] }.
   D.PALETTES wird nie veraendert; die Auswahl zeigt die eigenen Paletten als zweiten Abschnitt. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B2: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);   /* i18n-done */
  const KEY = 'dotlab.pal.v1', MAX_ITEMS = 48, MAX_COLORS = 32, MAX_NAME = 40;
  const MODES = ['luma', 'nearest', 'channels', 'gradient', 'original'];
  const HEX = /^#[0-9a-f]{6}$/i;
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);

  function readJSON(storage, key, fallback) { try { const t = storage && storage.getItem(key); return t == null ? fallback : JSON.parse(t); } catch (e) { return fallback; } }
  function writeJSON(storage, key, val) { try { storage.setItem(key, JSON.stringify(val)); return true; } catch (e) { return false; } }

  /* Farben bereinigen: nur #rrggbb, klein geschrieben, hoechstens 32 */
  function cleanColors(list) {
    return (Array.isArray(list) ? list : []).filter(c => typeof c === 'string' && HEX.test(c.trim())).map(c => c.trim().toLowerCase()).slice(0, MAX_COLORS);
  }
  function cleanName(n) { return String(n == null ? '' : n).replace(/\s+/g, ' ').trim().slice(0, MAX_NAME); }
  function cleanMode(m) { return MODES.indexOf(m) >= 0 ? m : 'luma'; }
  function normalizeItem(it) {
    if (!isObj(it)) return null;
    const name = cleanName(it.name), colors = cleanColors(it.colors);
    if (!name || colors.length < 2 || it.id == null) return null;
    return { id: String(it.id), name, mode: cleanMode(it.mode), colors };
  }

  function emptyStore() { return { v: 1, seq: 0, items: [] }; }
  function loadStore(storage) {
    const s = readJSON(storage, KEY, null);
    if (!isObj(s) || s.v !== 1 || !Array.isArray(s.items)) return emptyStore();
    const items = s.items.map(normalizeItem).filter(Boolean).slice(0, MAX_ITEMS);
    let seq = +s.seq || 0;
    items.forEach(it => { const m = /^pal:(\d+)$/.exec(it.id); if (m && +m[1] > seq) seq = +m[1]; });
    return { v: 1, seq, items };
  }
  function saveStore(storage, store) { return writeJSON(storage, KEY, { v: 1, seq: store.seq, items: store.items }); }

  const fold = t => String(t == null ? '' : t).toLowerCase();
  /* Fuegt eine Palette hinzu; gleicher Name (ohne Gross/Klein) ersetzt die alte. Gibt { ok, store, item, replaced } oder { ok:false, error } zurueck. Aendert store nicht. */
  function add(store, name, colors, mode) {
    const nm = cleanName(name), cols = cleanColors(colors);
    if (!nm) return { ok: false, error: tr('Bitte einen Namen eingeben.') };
    if (cols.length < 2) return { ok: false, error: tr('Eine Palette braucht mindestens zwei Farben.') };
    const items = store.items.slice(); let seq = store.seq, replaced = false, item;
    const at = items.findIndex(it => fold(it.name) === fold(nm));
    if (at >= 0) { item = { id: items[at].id, name: nm, mode: cleanMode(mode), colors: cols }; items[at] = item; replaced = true; }
    else {
      if (items.length >= MAX_ITEMS) return { ok: false, error: tr('Es sind höchstens {MAX_ITEMS} eigene Paletten möglich.', { MAX_ITEMS: MAX_ITEMS }) };
      item = { id: 'pal:' + (++seq), name: nm, mode: cleanMode(mode), colors: cols }; items.push(item);
    }
    return { ok: true, store: { v: 1, seq, items }, item, replaced };
  }
  function remove(store, id) {
    const items = store.items.filter(it => it.id !== id);
    return { v: 1, seq: store.seq, items, removed: items.length !== store.items.length };
  }
  function find(store, id) { return store.items.find(it => it.id === id) || null; }

  /* Importdatei: [ "#rrggbb", ... ] oder { name, colors, mode }. Gibt { name, colors, mode } oder wirft. */
  function parseImport(text, fallbackName) {
    const j = typeof text === 'string' ? JSON.parse(text) : text;
    const cols = cleanColors(Array.isArray(j) ? j : (j && j.colors));
    if (cols.length < 2) throw new Error('zu wenige Farben');
    return { name: cleanName(isObj(j) ? j.name : '') || cleanName(fallbackName) || tr('Importiert'), colors: cols, mode: isObj(j) && j.mode ? cleanMode(j.mode) : null };
  }
  /* Ein Name, der noch nicht vergeben ist (fuer Importe ohne eigenen Namen): "Name", "Name 2", ... */
  function freeName(store, name) {
    const base = cleanName(name) || 'Palette'; let n = base, i = 1;
    while (store.items.some(it => fold(it.name) === fold(n))) { i++; n = (base.slice(0, MAX_NAME - String(i).length - 1) + ' ' + i); }
    return n;
  }
  function toExport(item) { return { name: item.name, mode: item.mode, colors: item.colors.slice() }; }

  /* ---------- Teil 2: Browser-Zustand ---------- */
  const ST = { store: emptyStore(), loaded: false, listeners: [] };
  function ls() { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; } }
  function ensure() { if (!ST.loaded) { ST.store = loadStore(ls()); ST.loaded = true; } return ST.store; }
  function commit(next) { ST.store = next; ST.loaded = true; const ok = saveStore(ls(), next); ST.listeners.forEach(f => { try { f(); } catch (e) { /* ignore */ } }); return ok; }

  const API = {
    KEY, MAX_ITEMS, MAX_COLORS, MAX_NAME,
    cleanColors, cleanName, cleanMode, loadStore, saveStore, add, remove, find, parseImport, freeName, toExport,
    /* Browser */
    own: () => ensure().items,
    save: (name, colors, mode) => { const r = add(ensure(), name, colors, mode); if (!r.ok) return r; const stored = commit(r.store); return Object.assign({ stored }, r); },
    del: id => { const r = remove(ensure(), id); if (r.removed) commit(r); return r.removed; },
    onChange: f => { ST.listeners.push(f); }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotPalettes = API;
})(typeof self !== 'undefined' ? self : this);
