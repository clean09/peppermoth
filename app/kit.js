'use strict';
/* DOT LAB - Stufe 6 A S1: Stil-Baukasten (window.DotKit).
   Sechs Slots (Bild, Linie, Material, Schrift, Farbe, Aufbau) sind SICHTEN auf vorhandene Felder des Zustands S, kein neues Feld:
     farbe    = col
     bild     = style, adj, src/gen (nur Generator-Looks), mod (style./adj./gen./src.) und alle Effekte in fx, die keinem anderen Slot gehoeren
     linie, material, aufbau = Effekte in fx, deren id dem Slot gehoert (Register: ownFx)
     schrift  = text
   Rein, ohne DOM, per Node testbar. Eine Belegung ist { id, label, patch }; patch ist ein Teilzustand wie D.LOOKS[].s, nur mit Feldern des Slots.
   Alle Funktionen geben neue Objekte zurueck (der Eingang bleibt unveraendert); Ergebnisse sind JSON-klonbar (Undo, Projekt).
   Teil 2 (Browser-Anbindung, Sperren) liegt in app.js und randomize.js. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B2: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);   /* i18n-done: Fach- und Belegungsnamen bleiben Deutsch (Quelle), kitui.js uebersetzt sie beim Anzeigen */
  const SLOT_DEF = [['bild', 'Bild'], ['linie', 'Linie'], ['material', 'Material'], ['schrift', 'Schrift'], ['farbe', 'Farbe'], ['aufbau', 'Aufbau']];
  const FX_ORDER = ['bild', 'linie', 'material', 'aufbau'];   // kanonische Reihenfolge der Effekte
  const FX_SLOTS = ['linie', 'material', 'aufbau'];

  const LEGACY_TEXT = 'DOT' + ' LAB';   // alter Standardtext des Haupttexts (app.js); wird nie mehr als Wortlaut behandelt
  const KEEP_TEXT = ['text', 'logo', 'logoScale', 'logoX', 'logoY', 'mask'];   // Felder, die eine Schrift-Belegung nie aendert (mask: "Wo?" des Haupttexts, Stufe 12 A2)
  const clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function merge(t, s) { for (const k in s) { if (isObj(s[k]) && isObj(t[k])) merge(t[k], s[k]); else t[k] = clone(s[k]); } return t; }
  function slug(name) {
    return String(name).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'x';
  }
  function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  /* Blaetter eines Patches zaehlen (Spezifitaet beim Erkennen) */
  function leaves(v) { if (isObj(v)) return Object.keys(v).reduce((n, k) => n + leaves(v[k]), 0); if (Array.isArray(v)) return v.reduce((n, x) => n + Math.max(1, leaves(x)), 1); return 1; }

  function create(D) {
    D = D || (root.DotData) || { LOOKS: [], PALETTES: [] };
    const own = { linie: new Set(), material: new Set(), aufbau: new Set() };
    const loose = {};   // Slot -> Reglernamen, die beim Erkennen nicht zaehlen (Stufe 7 D: seed, prog beim Slot Linie)
    const cfg = { defaults: null, gradColors: null };
    const SLOTS = SLOT_DEF.map(([id, label]) => ({ id, label, presets: [], extract: s => extract(id, s) }));
    const slotObj = id => SLOTS.find(x => x.id === id);

    function fxSlot(id) { for (const k of FX_SLOTS) if (own[k].has(id)) return k; return 'bild'; }
    function modSlot(key, fx) {
      let m = /^fx#(\d+)\./.exec(key);
      if (m) { const e = (fx || []).find(x => String(x.uid) === m[1]); return e ? fxSlot(e.id) : null; }
      if (key.startsWith('col.')) return 'farbe';
      if (key.startsWith('text.')) return 'schrift';
      if (/^(style|adj|gen|src)\./.test(key)) return 'bild';
      return null;
    }
    function fxEntry(e) { const o = clone(e); delete o.open; return o; }

    /* Teil eines Teil-/Vollzustands, der dem Slot gehoert (nur vorhandene Felder) */
    function extract(slot, s) {
      s = s || {}; const out = {};
      if (slot === 'farbe') { if (s.col !== undefined) out.col = clone(s.col); return out; }
      if (slot === 'schrift') { if (s.text !== undefined) out.text = clone(s.text); return out; }
      if (slot === 'bild') ['style', 'adj', 'src', 'gen'].forEach(k => { if (s[k] !== undefined) out[k] = clone(s[k]); });
      if (Array.isArray(s.fx)) {
        const l = s.fx.filter(e => fxSlot(e.id) === slot).map(fxEntry);
        if (l.length || (slot === 'bild' && s.fx.length === 0)) out.fx = l;
      }
      if (isObj(s.mod)) {
        const m = {}; let any = false;
        Object.keys(s.mod).forEach(k => { if (modSlot(k, s.fx) === slot) { m[k] = clone(s.mod[k]); any = true; } });
        if (any || (slot === 'bild' && Object.keys(s.mod).length === 0)) out.mod = m;
      }
      return out;
    }

    function decompose(s) { const r = {}; SLOTS.forEach(sl => { r[sl.id] = extract(sl.id, s); }); return r; }

    /* Effekte, die inzwischen einem anderen Slot gehoeren (Register ownFx), zaehlen nicht zur Belegung dieses Slots */
    function ownPatch(slot, p) {
      if (!p || !Array.isArray(p.fx) || p.fx.every(e => fxSlot(e.id) === slot)) return p || {};
      return Object.assign({}, p, { fx: p.fx.filter(e => fxSlot(e.id) === slot) });
    }
    function patchOf(slot, v) {
      if (typeof v === 'string') { const b = slotObj(slot).presets.find(p => p.id === v); if (!b) throw new Error('DotKit: unbekannte Belegung ' + slot + '/' + v + ' (' + slotObj(slot).presets.length + ' Belegungen im Fach bekannt; fehlt ein Skript wie layout.js?)'); return b.patch; }
      return v || {};
    }
    function compose(parts) {
      const out = {}; parts = parts || {};
      const get = id => (parts[id] === undefined ? null : patchOf(id, parts[id]));
      SLOT_DEF.forEach(([id]) => {
        const p = get(id); if (!p) return;
        Object.keys(p).forEach(k => { if (k === 'fx' || k === 'mod') return; out[k] = clone(p[k]); });
        if (p.mod) out.mod = Object.assign(out.mod || {}, clone(p.mod));
      });
      FX_ORDER.forEach(id => { const p = get(id); if (p && Array.isArray(p.fx)) out.fx = (out.fx || []).concat(clone(p.fx)); });
      if (isObj(out.text) && out.text.text === undefined) out.text.text = '';   // Stufe 13 L1: ein Look bringt keinen Wortlaut mit (sonst gilt der Standardtext der App)
      return out;
    }

    /* ---------- Erkennen ---------- */
    function sub(a, b) {   // a (Patch) ist Teilmenge von b (Ist)
      if (isObj(a)) return isObj(b) && Object.keys(a).every(k => sub(a[k], b[k]));
      return same(a, b);
    }
    function fxMatch(pl, al) {
      pl = pl || []; al = al || [];
      return pl.length === al.length && pl.every((e, i) => e.id === al[i].id && (e.on !== false) === (al[i].on !== false) && sub(e.p || {}, al[i].p || {}));
    }
    function looseP(slot, patch) {
      const ks = loose[slot]; if (!ks || !ks.length || !patch || !Array.isArray(patch.fx)) return patch;
      return Object.assign({}, patch, { fx: patch.fx.map(e => { if (!e || !isObj(e.p)) return e; const p = Object.assign({}, e.p); ks.forEach(k => { delete p[k]; }); return Object.assign({}, e, { p }); }) });
    }
    function matches(slot, patch, ext) {
      patch = looseP(slot, patch);
      if (slot === 'bild' || FX_SLOTS.includes(slot)) {
        if (!fxMatch(patch.fx, ext.fx)) return false;
        if (slot === 'bild') {
          const pm = patch.mod || {}, am = ext.mod || {};
          if (Object.keys(pm).length !== Object.keys(am).length || !Object.keys(pm).every(k => sub(pm[k], am[k]))) return false;
        }
      }
      return ['style', 'adj', 'src', 'gen', 'col', 'text'].every(k => patch[k] === undefined || sub(patch[k], ext[k]));
    }
    function read(S, slot) {
      const sl = slotObj(slot); if (!sl) throw new Error('DotKit: unbekannter Slot ' + slot);
      const ext = extract(slot, S); let best = null, bs = -1;
      sl.presets.forEach(p => { const pp = ownPatch(slot, p.patch); if (matches(slot, pp, ext)) { const n = leaves(pp); if (n > bs) { best = p; bs = n; } } });
      return best ? best.id : 'eigen';
    }

    /* ---------- Anwenden ---------- */
    function maxUid(S) { let n = 0; (S.fx || []).forEach(e => { if (e.uid > n) n = e.uid; }); return n; }
    function apply(S, slot, id, newUid) {
      const sl = slotObj(slot); if (!sl) throw new Error('DotKit: unbekannter Slot ' + slot);
      const patch = ownPatch(slot, patchOf(slot, id)), R = clone(S);
      let nu = newUid; if (!nu) { let n = maxUid(R); nu = () => ++n; }
      const base = cfg.defaults ? cfg.defaults() : null;
      if (slot === 'farbe') { if (patch.col) R.col = merge(R.col || {}, patch.col); }
      if (slot === 'schrift' && patch.text) {
        /* "Behalten": Wortlaut und Logo gehoeren dem Nutzer, eine Belegung aendert sie nicht. Nur ohne Text gilt der Standard. */
        const old = R.text || {}, keep = {};
        KEEP_TEXT.forEach(k => { if (old[k] !== undefined) keep[k] = clone(old[k]); });
        R.text = Object.assign(merge(old, patch.text), keep);
        /* Stufe 13 L1: kein Produktname im Bild. Der alte Standardtext der App ("DOT LAB") zaehlt als leer; ohne Text zeichnet die Belegung nichts. */
        if (R.text.text === LEGACY_TEXT) R.text.text = '';
      }
      if (slot === 'bild') {
        ['style', 'adj'].forEach(k => { if (patch[k] || base) R[k] = merge(base && base[k] ? clone(base[k]) : (R[k] || {}), patch[k] || {}); });
        if (patch.src) R.src = merge(R.src || {}, patch.src);
        if (patch.gen) {
          R.gen = merge(base && base.gen ? clone(base.gen) : (R.gen || {}), patch.gen);
          if (patch.gen.grad && cfg.gradColors) R.gen.colors = cfg.gradColors(patch.gen.grad);
        }
      }
      const mod = isObj(R.mod) ? R.mod : {};
      /* Effekte */
      if (slot === 'bild' || FX_SLOTS.includes(slot)) {
        if (slot === 'bild' || Array.isArray(patch.fx)) {
          const cur = Array.isArray(R.fx) ? R.fx : [], rank = FX_ORDER.indexOf(slot);
          const removed = cur.filter(e => fxSlot(e.id) === slot);
          const rest = cur.filter(e => fxSlot(e.id) !== slot);
          let at = cur.findIndex(e => fxSlot(e.id) === slot);
          if (at >= 0) at = cur.slice(0, at).filter(e => fxSlot(e.id) !== slot).length;
          else { at = 0; rest.forEach((e, i) => { if (FX_ORDER.indexOf(fxSlot(e.id)) <= rank) at = i + 1; }); }
          const add = (patch.fx || []).map(e => { const o = clone(e); delete o.open; o.uid = nu(); if (o.on === undefined) o.on = true; return o; });
          removed.forEach(e => { Object.keys(mod).forEach(k => { if (k.startsWith('fx#' + e.uid + '.')) delete mod[k]; }); });
          rest.splice(at, 0, ...add); R.fx = rest;
        }
      }
      /* Modulationen des Slots */
      if (slot === 'bild' || patch.mod) {
        Object.keys(mod).forEach(k => { if (!k.startsWith('fx#') && modSlot(k, R.fx) === slot) delete mod[k]; });
        Object.keys(patch.mod || {}).forEach(k => { if (!k.startsWith('fx#')) mod[k] = clone(patch.mod[k]); });
      }
      if (isObj(R.mod) || Object.keys(mod).length) R.mod = mod;
      return R;
    }

    /* ---------- Wuerfeln ---------- */
    function roll(S, locks, seed, newUid) {
      const rng = mulberry32(seed === undefined ? 1 : seed), picks = {};
      let cur = clone(S); locks = locks || {};
      let nu = newUid; if (!nu) { let n = maxUid(cur); nu = () => ++n; }
      SLOTS.forEach(sl => {
        if (locks[sl.id]) return;
        const now = read(cur, sl.id);
        const opts = sl.presets.filter(p => p.id !== now && !p.patch.src && !p.patch.gen);   // Quellenwechsel (Generator) wird nicht gewuerfelt
        if (!opts.length) return;
        const p = opts[Math.floor(rng() * opts.length)];
        cur = apply(cur, sl.id, p.id, nu); picks[sl.id] = p.id;
      });
      return { state: cur, picks };
    }

    /* ---------- Register ---------- */
    function ownFx(slot, ids) {
      if (!own[slot]) throw new Error('DotKit: ' + slot + ' hat keine eigenen Effekte');
      if (ids === undefined) return Array.from(own[slot]);
      ids.forEach(id => { FX_SLOTS.forEach(k => own[k].delete(id)); own[slot].add(id); });
      return Array.from(own[slot]);
    }
    /* Regler, die beim Erkennen einer Belegung ignoriert werden (Belegung bleibt erkannt, wenn nur diese Werte abweichen) */
    function looseKeys(slot, keys) {
      if (!own[slot]) throw new Error('DotKit: ' + slot + ' hat keine eigenen Effekte');
      if (keys === undefined) return (loose[slot] || []).slice();
      loose[slot] = keys.slice(); return loose[slot].slice();
    }
    function addPresets(slot, list) {
      const sl = slotObj(slot); if (!sl) throw new Error('DotKit: unbekannter Slot ' + slot);
      list.forEach(p => {
        if (!p || typeof p.id !== 'string' || typeof p.label !== 'string' || !isObj(p.patch)) throw new Error('DotKit: ungueltige Belegung in ' + slot);
        const e = { id: p.id, label: p.label, patch: clone(p.patch) }, i = sl.presets.findIndex(x => x.id === p.id);
        if (p.needs) e.needs = String(p.needs);   // S7: wirkt am besten mit freigestelltem Motiv ('motiv')
        if (i >= 0) sl.presets[i] = e; else sl.presets.push(e);
      });
      return sl.presets.length;
    }
    /* ---------- S7 Ehrliche Grenze ---------- */
    const NEEDS_LABEL = tr('bringt dein Foto mit');
    /* Hinweistext beim Anwenden: nur wenn die Belegung/der Look ein Motiv braucht und keine Freistell-Maske da ist, sonst '' */
    function needsNotice(needs, hasMask) { return needs === 'motiv' && !hasMask ? tr('Wirkt am besten mit freigestelltem Motiv: unter „Freistellen“ ausschneiden.') : ''; }
    function needsOf(slot, id) { const b = slotObj(slot) && slotObj(slot).presets.find(p => p.id === id); return b && b.needs ? b.needs : null; }
    /* Farbe ohne Wirkung (engine.js stageStyle / shaders.js style): die Palette wirkt nur ueber quant() = Raster, Diffusion, Separation (Platten-Tinten),
       ASCII mit Farbe „Palette“ und Mosaik mit „Palette“ (quant). Foto, Rasterpunkte (alle Arten), Konturen und Formen zeichnen mit eigenen Farben. */
    function colorIgnored(S) {
      const st = (S && S.style) || {}, m = st.mode;
      if (m === 'none' || m === 'halftone' || m === 'contour' || m === 'shapes') return true;
      if (m === 'ascii') return !st.ascii || st.ascii.color !== 'palette';
      if (m === 'mosaic') return !st.mosaic || !st.mosaic.quant;
      return false;
    }
    /* Stufe 12 A2: Farbzone ("Wo?" im Fach Farbe). Die Farbe steckt im Stil; engine.js stageStyle rechnet ihn bei gesetzter Zone ein zweites Mal mit neutraler Farbe
       (Graustufen-Leiter gleicher Stufenzahl) und mischt durch die Zone. Das geht nur dort, wo die Palette den Stil bestimmt: Raster mit Muster (nicht Fehlerverteilung:
       deren Ergebnis kommt aus eigenem Lauf mit der echten Palette), ASCII mit „Palette“, Mosaik mit „Palette“; Separation zeichnet mit den Platten-Tinten. */
    function colorZoneOk(S) {
      const st = (S && S.style) || {}, c = (S && S.col) || {}, m = st.mode;
      if (c.mode === 'original') return false;
      if (m === 'raster') return true;
      if (m === 'ascii') return !!st.ascii && st.ascii.color === 'palette';
      if (m === 'mosaic') return !!st.mosaic && !!st.mosaic.quant;
      return false;
    }
    function neutralCol(C) {
      C = C || {};
      const n = Math.max(2, Math.min(32, C.mode === 'channels' ? Math.round(+C.levels || 2) : (Array.isArray(C.colors) && C.colors.length) || 2)), colors = [];
      for (let i = 0; i < n; i++) { const v = Math.round(255 * i / (n - 1)).toString(16).padStart(2, '0'); colors.push('#' + v + v + v); }
      return Object.assign({}, C, { mode: 'luma', colors, cycle: 0 });
    }
    function configure(o) { Object.assign(cfg, o || {}); }

    /* ---------- Belegungen in Block A ---------- */
    const off = { fx: [] };
    addPresets('bild', [{ id: 'foto', label: 'Foto', patch: { style: { mode: 'none' }, fx: [] } }]);
    const seen = new Set([JSON.stringify({ style: { mode: 'none' }, fx: [] })]), ids = new Set(['foto']);
    (D.LOOKS || []).forEach(L => {
      const s = L.s || (L.kit ? compose(L.kit) : null); if (!s) return;
      const patch = extract('bild', s), key = JSON.stringify(patch);
      if (seen.has(key)) return; seen.add(key);
      let id = slug(L.name), n = 2; while (ids.has(id)) id = slug(L.name) + '-' + (n++); ids.add(id);
      addPresets('bild', [{ id, label: L.name, patch }]);
    });
    FX_SLOTS.forEach(k => addPresets(k, [{ id: 'aus', label: 'Aus', patch: clone(off) }]));
    addPresets('schrift', [{ id: 'aus', label: 'Aus', patch: { text: { on: false } } }]);
    addPresets('farbe', [{ id: 'original', label: 'Original', patch: { col: { mode: 'original' } } }]
      .concat((D.PALETTES || []).filter(p => p[0] !== 'original').map(p => ({ id: p[0], label: p[1], patch: { col: { key: p[0], mode: p[2], colors: p[3].slice() } } }))));

    return { SLOTS, FX_ORDER, create, configure, NEEDS_LABEL, needsNotice, needsOf, colorIgnored, colorZoneOk, neutralCol, extract, decompose, compose, read, apply, roll, ownFx, looseKeys, addPresets, fxSlot,
      slot: slotObj, presets: slot => slotObj(slot).presets, ids: SLOT_DEF.map(x => x[0]) };
  }

  let API;
  try {
    let D = root.DotData; if (!D && typeof require !== 'undefined') D = require('./data.js').DotData;
    API = create(D);
  } catch (e) { API = { create, error: String(e) }; }
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotKit = API;
})(typeof self !== 'undefined' ? self : this);
