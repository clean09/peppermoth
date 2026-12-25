'use strict';
/* DOT LAB - Phase 4 F7: Zufall mit Sperren pro Gruppe (window.DotRandom).
   Teil 1 (rein, ohne DOM, per Node testbar): eine Teilfunktion je Gruppe (Stil, Farbe, Effekte, Bewegung, Bild anpassen) und roll(),
   das nur die nicht gesperrten Gruppen wuerfelt. Alle Funktionen veraendern das uebergebene Studio-Objekt S direkt;
   Zufallszahlen, Daten (D) und neue Effekt-Nummern kommen ueber env herein.
   Teil 2 (Browser): Sperren als reiner Oberflaechen-Zustand (nicht in S, nicht im Projekt), gemerkt in localStorage "dotlab.rndlock.v1". */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B2: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);   /* i18n-done */
  const KEY = 'dotlab.rndlock.v1';
  const GROUPS = [['style', tr('Stil')], ['color', tr('Farbe')], ['fx', tr('Effekte')], ['mod', tr('Bewegung')], ['adj', tr('Bild anpassen')]];
  const IDS = GROUPS.map(g => g[0]);
  const LABEL = {}; GROUPS.forEach(g => { LABEL[g[0]] = g[1]; });
  const FX_POOL = ['grain', 'glow', 'scan', 'chroma', 'rgbsplit', 'vignette', 'jpeg', 'sort', 'ink', 'plexus', 'crt', 'edge'];
  const MODES = ['raster', 'ed', 'halftone', 'ascii', 'contour', 'mosaic', 'raster', 'halftone'];
  const MOD_PATHS = ['style.ht.cell', 'style.ascii.offset', 'adj.hue', 'style.period', 'style.contour.levels', 'style.mosaic.cell'];

  const helpers = rng => ({ pick: a => a[Math.floor(rng() * a.length)], rnd: (a, b) => a + rng() * (b - a) });

  /* Stil: Modus und die Regler aller Stile (die Farbe nur, soweit ASCII "Vordergrund" die Palette uebernimmt) */
  function rndStyle(S, env) {
    const { pick, rnd } = helpers(env.rng), D = env.D, s = S.style;
    s.mode = pick(MODES);
    s.px = pick([1, 2, 2, 3, 4]); s.algo = pick(D.ALGOS.flatMap(g => g[1].map(x => x[0])).filter(x => x !== 'custom')); s.period = +rnd(3, 12).toFixed(1); s.angle = Math.round(rnd(0, 90));
    s.ed.kernel = pick(D.KERNELS)[0];
    s.ht.mode = pick(['mono', 'color', 'cmyk', 'mono']); s.ht.shape = pick(['circle', 'square', 'diamond', 'line', 'ellipse', 'cross', 'triangle', 'wave']); s.ht.cell = Math.round(rnd(5, 16)); s.ht.angle = pick([0, 15, 22, 45, 75]); s.ht.rough = +rnd(0, 0.4).toFixed(2); s.ht.mis = +rnd(0, 1.5).toFixed(2);
    s.ascii.set = pick(D.CHARSETS.slice(0, -1))[0]; s.ascii.cell = Math.round(rnd(7, 16)); s.ascii.color = pick(['fg', 'source', 'palette']); s.ascii.edges = env.rng() < 0.3;
    s.contour.type = pick(['topo', 'engrave']); s.contour.levels = Math.round(rnd(8, 30));
    s.mosaic.type = pick(['square', 'hex', 'led']); s.mosaic.cell = Math.round(rnd(6, 22));
    if (s.ascii.color === 'fg') { const c = S.col.colors; s.ascii.fg = c[c.length - 1]; s.ascii.bg = c[0]; }   // nimmt die aktuelle Palette, auch wenn sie gesperrt ist
  }
  /* Farbe: eine eingebaute Palette (Schluessel, Farben, Modus) */
  function rndColor(S, env) {
    const pl = helpers(env.rng).pick(env.palettes || env.D.PALETTES);
    S.col.key = pl[0]; S.col.colors = pl[3].slice(); S.col.mode = pl[2];
  }
  /* Effekte: 0 bis 3 Effekte neu */
  function rndFx(S, env) {
    const { pick, rnd } = helpers(env.rng);
    S.fx = []; const n = Math.floor(rnd(0, 3.5));
    for (let i = 0; i < n; i++) { const id = pick(FX_POOL); S.fx.push({ uid: env.uid(), id, on: true, p: env.D.fxDefaults(id) }); }
  }
  /* Bewegung: Modulationen neu (mit 40 % Wahrscheinlichkeit eine) */
  function rndMod(S, env) {
    const { pick, rnd } = helpers(env.rng);
    S.mod = {};
    if (env.rng() < 0.4) S.mod[pick(MOD_PATHS)] = { amp: rnd(0.15, 0.4), rate: rnd(0.08, 0.4), shape: pick(['sin', 'tri']) };
  }
  /* Bild anpassen: Kontrast */
  function rndAdj(S, env) { S.adj.contrast = Math.round(helpers(env.rng).rnd(-5, 35)); }

  const FN = { style: rndStyle, color: rndColor, fx: rndFx, mod: rndMod, adj: rndAdj };
  const ORDER = ['color', 'style', 'fx', 'mod', 'adj'];   // Farbe zuerst, damit ASCII die neue Palette uebernimmt

  /* locks: { style: bool, ... }. Gibt { rolled: [ids], skipped: [ids] } zurueck. */
  function roll(S, locks, env) {
    locks = locks || {};
    const rolled = [], skipped = [];
    ORDER.forEach(id => { if (locks[id]) skipped.push(id); else { FN[id](S, env); rolled.push(id); } });
    return { rolled, skipped };
  }

  /* ---------- Sperren: lesen/schreiben/umschalten (rein) ---------- */
  function cleanLocks(o) { const r = {}; IDS.forEach(id => { r[id] = !!(o && typeof o === 'object' && o[id] === true); }); return r; }
  function loadLocks(storage) { try { const t = storage && storage.getItem(KEY); return cleanLocks(t == null ? null : JSON.parse(t)); } catch (e) { return cleanLocks(null); } }
  /* Stufe 6 A: Sperren der Baukasten-Slots liegen im selben Speicher unter dem Unterschluessel "kit" ({bild: true, ...}); die fuenf Gruppen bleiben unveraendert. */
  function cleanKit(o) { const r = {}; if (o && typeof o === 'object') Object.keys(o).forEach(k => { if (o[k] === true && /^[a-z]+$/.test(k)) r[k] = true; }); return r; }
  function loadKit(storage) { try { const t = storage && storage.getItem(KEY); const o = t == null ? null : JSON.parse(t); return cleanKit(o && o.kit); } catch (e) { return {}; } }
  function withKit(out, kit) { const k = cleanKit(kit); if (Object.keys(k).length) out.kit = k; return out; }
  function saveLocks(storage, locks) { try { storage.setItem(KEY, JSON.stringify(withKit(cleanLocks(locks), loadKit(storage)))); return true; } catch (e) { return false; } }
  function saveKit(storage, kit) { try { let o = null; try { const t = storage.getItem(KEY); o = t == null ? null : JSON.parse(t); } catch (e) { /* kaputt: neu */ } storage.setItem(KEY, JSON.stringify(withKit(cleanLocks(o), kit))); return true; } catch (e) { return false; } }
  function lockedIds(locks) { return IDS.filter(id => locks && locks[id]); }
  function summary(locks) { const l = lockedIds(locks).map(id => LABEL[id]); return l.length ? l.join(', ') : ''; }

  /* ---------- Teil 2: Browser-Zustand ---------- */
  const ST = { locks: null, kit: null };
  function curKit() { if (!ST.kit) ST.kit = loadKit(ls()); return ST.kit; }
  function ls() { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; } }
  function cur() { if (!ST.locks) ST.locks = loadLocks(ls()); return ST.locks; }

  const API = {
    KEY, GROUPS, IDS, LABEL, rndStyle, rndColor, rndFx, rndMod, rndAdj, roll, cleanLocks, loadLocks, saveLocks, lockedIds, summary,
    locks: () => cur(),
    isLocked: id => !!cur()[id],
    toggle: id => { const l = cur(); if (IDS.indexOf(id) < 0) return false; l[id] = !l[id]; saveLocks(ls(), l); return l[id]; },
    count: () => lockedIds(cur()).length,
    cleanKit, loadKit, saveKit,
    kitLocks: () => curKit(),
    isKitLocked: slot => !!curKit()[slot],
    toggleKit: slot => { const k = curKit(); if (!/^[a-z]+$/.test(String(slot))) return false; if (k[slot]) delete k[slot]; else k[slot] = true; saveKit(ls(), k); return !!k[slot]; }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotRandom = API;
})(typeof self !== 'undefined' ? self : this);
