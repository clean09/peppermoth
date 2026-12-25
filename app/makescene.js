'use strict';
/* i18n-done (Stufe 15 B4): Szenennamen: Namen und Beschriftungen stehen als Daten (Schluessel) auf Deutsch, die Anzeige uebersetzt sie; englische Eintraege in lang/en-g4.js */
/* DOT LAB - Stufe 9 E: Szenen-Vorlagen (V6), window.DotMakeScene. Rein (Daten) in Node testbar, Kacheln im Browser.

   Eine Szene setzt mit einem Klick Erzeuger + Format + Grund + Startwert + Regler UND den Stil (Look-Teilzustand: style, col, adj, fx).
   Der Stil kommt wie bei einem Look ueber lookState/applyState (app.js, Haken look): alle Regler ausser dem Bild gehen auf den Standard, dann gilt der Teilzustand.
   Szenen sind kein Eintrag in D.LOOKS/Rezepten (deren Listen und Bildvergleiche bleiben unberuehrt); sie zeigen sich im leeren Zustand, im Dialog "Von Grund auf"
   und in der Befehlspalette. Neue Szene = nur hier anhaengen (Reihenfolge fest, id nie aendern). */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B4: Node-Tests */
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  /* Vorbild-Stil "Strauss bei Nacht": ASCII, Zeichenfarbe Original (Farbe je Teil aus dem Erzeuger), Sternenhimmel als Grund, Zeichen hell auf dunklem Papier (nicht umgekehrt) */
  const SCENES = [
    { id: 'nacht', label: 'Strauß bei Nacht', sub: 'Lilie · Sterne · Zeichen', kind: 'strauss', fmt: 'poster', ground: 'stars', seed: 3, p: { art: 'lily', wind: 'off' },
      look: { col: { mode: 'luma' }, style: { mode: 'ascii', ascii: { set: 'classic', font: 'auto', render: 'classic', cell: 10, offset: 0, gamma: 1, edges: false, bgImg: 0, lift: 0, invert: false, color: 'source', bg: '#06070c', fg: '#efeae0' } } } },
    { id: 'bogen', label: 'Musterbogen', sub: 'Bogenfeld · Papier · ohne Stil', kind: 'arcs', fmt: 'poster', ground: 'paper', seed: 3, p: {},
      look: { style: { mode: 'none' } } },
    { id: 'verlauf', label: 'Verlauf im Raster', sub: 'Verlauf · Halbton', kind: 'flow', fmt: 'poster', ground: 'paper', seed: 5, p: { speed: 0.3 },
      look: { style: { mode: 'halftone', ht: { mode: 'mono', shape: 'circle', cell: 9, angle: 45, dot: 1, rough: 0 } } } },
    { id: 'punkt', label: 'Punktfeld-Plakat', sub: 'Punktfeld · Nacht · ohne Stil', kind: 'dots', fmt: 'poster', ground: 'night', seed: 1, p: {},
      look: { style: { mode: 'none' } } }
  ];
  const list = () => SCENES.map(s => Object.assign({}, s));
  const get = id => SCENES.find(s => s.id === id) || null;
  /* Stufe 10 E: weitere Szenen (makescene10.js) haengen sich hier an; list()/get() bleiben die vier aus Stufe 9, listAll()/getAny() kennen alle.
     Eine Szene darf zusaetzlich look.forces / look.weather / look.imp / look.anim setzen und eine Zone anlegen (zone: { kind, opt, weather, swarm }). */
  const EXTRA = [];
  const add = arr => { (arr || []).forEach(s => { if (s && s.id && !SCENES.some(q => q.id === s.id) && !EXTRA.some(q => q.id === s.id)) EXTRA.push(s); }); return EXTRA.length; };
  const listAll = () => SCENES.concat(EXTRA).map(s => Object.assign({}, s));
  const getAny = id => get(id) || EXTRA.find(s => s.id === id) || null;
  const API = { SCENES, EXTRA, list, get, add, listAll, getAny };
  if (typeof document === 'undefined') { if (typeof module !== 'undefined' && module.exports) module.exports = API; return; }

  /* ================= Browser ================= */
  let H = null;
  const MS = () => root.DotMakeSrc, M = () => root.DotMakers;
  function apply(id) {
    const sc = getAny(id), src = MS(); if (!sc || !src || !M() || !M().get(sc.kind)) return false;
    src.start(sc.kind, { fmt: sc.fmt, ground: sc.ground, seed: sc.seed, p: sc.p, quiet: true });
    src.look(sc.look);
    const S = H.S();
    if (sc.look.weather || sc.look.imp || sc.zone || (S.zones || []).some(z => z.name === ZONE_NAME)) sceneExtras(S, sc);
    H.toast(tr('Szene: {name} · {code}', { name: tr(sc.label), code: M().code(sc.kind, S.make.seed, S.make.p[sc.kind]) }));
    return true;
  }
  /* Stufe 10 E: Zone der Szene (z. B. "Silhouette" als Hindernis fuer Schnee); eine alte Szenen-Zone faellt weg, Zonen des Nutzers bleiben */
  const ZONE_NAME = 'Szenen-Form';
  function sceneExtras(S, sc) {
    const DZ = root.DotZones; if (!DZ || !Array.isArray(S.zones)) return;
    S.zones = S.zones.filter(z => z.name !== ZONE_NAME);
    if (sc.zone) {
      const z = DZ.add(S.zones, sc.zone.kind, Object.assign({}, sc.zone.opt, { name: ZONE_NAME }));
      if (z && S.weather) { if (sc.zone.weather) S.weather.obst = z.id; if (sc.zone.swarm && S.weather.swarm) S.weather.swarm.obst = z.id; }
    }
    H.invalidate(); if (H.refresh) H.refresh(['zones', 'weather', 'imp']);
  }
  function drawTile(c, sc, box) {
    const f = M().format(sc.fmt), k = Math.min(box[0] / f.w, box[1] / f.h), dpr = 2, w = Math.max(24, Math.round(f.w * k)), h = Math.max(24, Math.round(f.h * k));
    c.style.width = w + 'px'; c.style.height = h + 'px'; c.width = w * dpr; c.height = h * dpr;
    try { M().paint(c.getContext('2d'), { kind: sc.kind, seed: sc.seed, ground: sc.ground, grow: 1, p: { [sc.kind]: Object.assign(M().defaults(sc.kind), sc.p) } }, c.width, c.height, 0, { cache: false }); } catch (e) { if (window.DotLog) DotLog.add('make', 'Szenen-Vorschau ' + sc.id, String(e && e.message || e)); }
  }
  /* mountScenes(el, {onPick(id), box}): Reihe aus Szenen-Kacheln (gleiche Gestalt wie die Erzeuger-Kacheln, Untertitel zeigt den Stil) */
  function mountScenes(el, opt) {
    opt = opt || {}; const h = H.h, box = opt.box || [88, 108];
    const row = h('div', { class: 'mk-tiles mk-scenes', role: 'list' });
    listAll().forEach(sc => {
      if (!M() || !M().get(sc.kind)) return;
      const c = h('canvas', { class: 'mk-pv', 'aria-hidden': 'true' });
      const b = h('button', { type: 'button', class: 'mk-tile mk-scene', role: 'listitem', 'data-scene': sc.id, title: tr(sc.label) + ': ' + tr(sc.sub) }, h('span', { class: 'mk-pvw' }, c), h('b', { text: tr(sc.label) }), h('small', { text: tr(sc.sub) }));
      b.addEventListener('click', () => (opt.onPick ? opt.onPick(sc.id) : apply(sc.id)));
      row.append(b); drawTile(c, sc, box);
    });
    el.append(row);
    return row;
  }
  Object.assign(API, { init: hooks => { H = hooks; }, apply, mountScenes, zoneName: ZONE_NAME });
  root.DotMakeScene = API;
})(typeof self !== 'undefined' ? self : this);
