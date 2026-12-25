/* DOT LAB - Phase 3 K2: Seitenleiste als Stapel der genutzten Bausteine.
   Reine Funktionen (kein DOM, kein localStorage): aus der Studio-Kette (DotChain.fromStudio) wird die Liste der Karten.
     layout(chain, ctx)   -> Karten in Reihenfolge der Kette (+ Ausgabe, Desktop am Ende)
     addables(cards, ctx) -> Bausteine, die (noch) keine Karte haben und ueber „+ Baustein“ erreichbar sind
     mapOldTab(tab, cards)-> alter Tab-Wert (acht Tabs) -> Karte
     panelsOf / expand    -> welche Inhalts-Panels (BUILD.*) zu einer Karte gehoeren
   ctx = { view: 'studio' | 'simple', used: { adj, text, media, motion, finish }, pinned: [ids] | Set, bridge: bool, fxLabel(id) }
   K4: Einfach-Modus = Ansicht derselben Karten. layout() liefert immer alle Karten (auch Bibliothek und Feinschliff) und markiert mit
   hidden, was in der Ansicht nicht gezeigt wird (ctx.kit = der Baukasten ist verfuegbar, dann kommt die Karte „Baukasten“ dazu); Umschalten aendert nur dieses Flag, nie den Aufbau. */
(function (root) {
  'use strict';
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B2: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);   /* i18n-done */
  const trc = (s, v) => { const x = tr(s, v); return x.charAt(0).toUpperCase() + x.slice(1); };   /* wie tr, aber Anfangsbuchstabe gross (Eintraege wie 'Linien' -> 'lines' stehen klein im Woerterbuch, weil sie mitten im Satz vorkommen) */
  const DEFS = {
    src: { label: tr('Quelle'), hint: tr('Woher das Bild kommt'), tip: tr('Woher das Bild kommt: eine Datei (Bild oder Video), die Kamera oder der Generator mit bewegten Farbfeldern. Dazu Format und Ausschnitt'), zone: 'film', panels: ['src'] },
    make: { label: tr('Erzeuger'), hint: tr('Das Bild entsteht hier selbst'), tip: tr('Das Bild entsteht hier selbst: Art, Format, Grund, Startwert und Wachstum'), zone: 'film', panels: ['make'] },
    text: { label: tr('Text'), hint: tr('Schrift oder Logo über dem Bild'), tip: tr('Schrift oder Logo über dem Bild'), zone: 'film', panels: ['text'] },
    img: { label: tr('Bild anpassen'), hint: tr('Licht, Farbe, Schärfe, Malfilter'), tip: tr('Licht, Farbe, Schärfe und Malfilter vor dem Stil'), zone: 'riso', panels: ['img'] },
    style: { label: tr('Stil'), hint: tr('Punkte, Pixel, Zeichen, Linien'), tip: tr('Wie das Bild in Punkte, Pixel, Zeichen oder Linien zerfällt – mit Farben'), zone: 'riso', panels: ['style', 'color'] },
    media: { label: trc('Ebenen'), hint: tr('Eigene Bilder und Videos'), tip: tr('Eigene Bilder und Videos in, über oder unter dem Stil'), zone: 'film', panels: ['media'] },
    motion: { label: tr('Bewegung'), hint: tr('Wiedergabe, Modulation, Fluid'), tip: tr('Wiedergabe, Modulation und Fluid'), zone: 'acid', panels: ['motion'] },
    zones: { label: tr('Zonen'), hint: tr('Wo wirkt was?'), tip: tr('Wo wirkt was? Bereiche aus Form, Verlauf, Helligkeit, Farbe oder Ausschnitt'), zone: 'riso', panels: ['zones'] },
    forces: { label: tr('Kräfte'), hint: tr('Wind, Wirbel, Sog, Schwerkraft'), tip: tr('Wind, Wirbel, Sog und Schwerkraft: was dem Bild dauernd Schwung gibt'), zone: 'acid', panels: ['forces'] },
    weather: { label: tr('Wetter'), hint: tr('Regen, Schnee, Nebel, Sturm'), tip: tr('Regen, Schnee, Nebel und Sturm mit einem Regler'), zone: 'acid', panels: ['weather'] },
    imp: { label: tr('Impulse'), hint: tr('Einzelne Ereignisse im Bild'), tip: tr('Einzelne Ereignisse: Windstoß, Druckwelle, Stilwechsel – per Klick ins Bild'), zone: 'acid', panels: ['imp'] },
    mix: { label: tr('Mischpult'), hint: tr('Bis zu vier Looks ineinander mischen'), tip: tr('Zwei bis vier Looks ineinander mischen und die Stil-Zeitreise von 1900 bis 2030'), zone: 'riso', panels: ['mix'] },
    kit: { label: tr('Baukasten'), hint: tr('Sechs Fächer zum Tauschen'), tip: tr('Sechs Fächer: Bild, Linie, Material, Schrift, Farbe und Aufbau – tauschen, würfeln oder sperren'), zone: 'riso', panels: ['kit'] },
    easy: { label: tr('Regler'), hint: tr('Die wichtigsten Regler'), tip: tr('Die wichtigsten Regler und das Dateiformat zum Speichern'), zone: 'riso', panels: ['easy'] },
    library: { label: tr('Stil-Bibliothek'), hint: tr('Looks, Rezepte, Voreinstellungen'), tip: tr('Looks, Rezepte und Voreinstellungen in einer Ansicht'), zone: 'riso', panels: ['library'] },
    finish: { label: tr('Feinschliff'), hint: tr('Intensität, Chaos, Farbe, Abnutzung'), tip: tr('Intensität, Chaos, Farbe, Sättigung und Abnutzung über das ganze Bild'), zone: 'riso', panels: ['finish'] },
    export: { label: tr('Ausgabe'), hint: tr('Bild, Vektor, Video, GIF'), tip: tr('Bild, Vektor, Text, Video, GIF und Stapel'), zone: 'receipt', panels: ['export'] },
    desktop: { label: tr('Desktop'), hint: tr('Live-Hintergrund für Windows'), tip: tr('Live-Hintergrund und Standbild für den Windows-Desktop'), zone: 'receipt', panels: ['desktop'] }
  };
  const FX_ZONE = 'acid';
  const SIMPLE = { src: 1, library: 1, easy: 1 };   /* Einfach-Ansicht (Stufe 13, U6): Bild, Stil mit Vorschau, hoechstens vier Regler samt Speichern; alles andere erst im Studio */
  const SPECIAL = { zones: 1, forces: 1, weather: 1, imp: 1, mix: 1 };   /* Stufe 13 U9: Sonderkarten, die erst bei Benutzung oder ueber „+ Baustein“ erscheinen */
  const OBJ_HIDE = { src: 1, make: 1, text: 1, motion: 1, zones: 1, forces: 1, weather: 1, imp: 1, mix: 1, finish: 1, desktop: 1 };
  const isFx = id => typeof id === 'string' && id.startsWith('fx#');
  const card = (id, extra) => {
    if (isFx(id)) return Object.assign({ id, kind: 'fx', label: tr('Effekt'), hint: '', zone: FX_ZONE, panels: [id] }, extra || {});
    const d = DEFS[id];
    return { id, kind: id, label: d.label, hint: d.hint, tip: d.tip || '', zone: d.zone, panels: d.panels.slice() };   /* Stufe 13 U16: hint = eine kurze Zeile, tip = die ausfuehrliche Erklaerung als Tooltip */
  };
  const pinSet = ctx => new Set((ctx && ctx.pinned) ? Array.from(ctx.pinned) : []);
  const usedOf = ctx => (ctx && ctx.used) || {};

  /* Kette -> Karten. Reihenfolge = Reihenfolge der Kette; nicht zur Kette gehoerende Bereiche stehen vor „Ausgabe“ bzw. dahinter */
  function layout(chain, ctx) {
    ctx = ctx || {};
    const pins = pinSet(ctx), used = usedOf(ctx), out = [], have = new Set();
    const put = (id, extra) => { if (have.has(id)) return; have.add(id); out.push(card(id, extra)); };
    const nodes = (chain && chain.nodes) || [];
    let hasLayersNode = false;
    nodes.forEach(n => {
      if (n.type === 'stsrc') { put('src'); if (ctx.make) put('make'); put('library'); put('style'); if (ctx.kit) put('kit'); if (ctx.zones) put('zones'); if (ctx.forces) put('forces'); if (ctx.weather) put('weather'); if (ctx.imp) put('imp'); if (ctx.mix) put('mix'); }   /* Stufe 13 U9: Stil steht gleich nach der Quelle (und dem Erzeuger), dann der Baukasten; Kraefte, Wetter, Impulse, Mischpult und Zonen stehen hier, werden aber nur gezeigt, wenn sie benutzt oder ueber „+ Baustein“ geholt wurden (visible) */
      else if (n.type === 'sttext') put('text');
      else if (n.type === 'stadjust') { if (used.adj || pins.has('img')) put('img'); }
      else if (n.type === 'ststyle') put('style');
      else if (n.type === 'stfx') {
        const id = 'fx#' + String(n.bind || '').slice(3), lab = ctx.fxLabel ? ctx.fxLabel(n.fxId) : '';
        put(id, { fxId: n.fxId, label: (lab ? tr(lab) : tr('Effekt')) + (n.pre ? tr(' · vor dem Stil') : '') });
      }
      else if (n.type === 'stlayers') { hasLayersNode = true; put('media'); }
    });
    // Bereiche, die keine Kettenglieder sind oder (noch) keinen Knoten haben: vor der Ausgabe
    if (!have.has('text') && (used.text || pins.has('text'))) put('text');
    if (!hasLayersNode && (used.media || pins.has('media'))) put('media');
    if (used.motion || pins.has('motion')) put('motion');
    put('easy');
    put('finish');
    put('export');
    if (ctx.bridge) put('desktop');
    out.forEach(c => { c.hidden = !visible(c, ctx); });
    return out;
  }
  /* Wird die Karte in dieser Ansicht gezeigt? Einfach: nur Quelle, Bibliothek (Stil) und die Karte Regler (vier Regler, Speichern). Studio: ohne Bibliothek, Feinschliff nur wenn benutzt/angepinnt. */
  function visible(c, ctx) {
    ctx = ctx || {};
    if (ctx.obj && OBJ_HIDE[c.id]) return false;   /* B2: im Objekt-Modus nur Karten, die zum Look des Objekts gehoeren */
    if (ctx.view === 'simple') return !!SIMPLE[c.id];
    if (c.id === 'library' || c.id === 'easy') return false;
    if (c.id === 'finish') return !!usedOf(ctx).finish || pinSet(ctx).has('finish');
    if (SPECIAL[c.id]) return !!usedOf(ctx)[c.id] || pinSet(ctx).has(c.id);   /* U9: Sonderkarten erst bei Benutzung oder ueber „+ Baustein“ */
    return true;
  }

  /* Bausteine, die es als Karte noch nicht gibt: [{ id, label, hint, action }] */
  function addables(cards, ctx) {
    ctx = ctx || {};
    const have = new Set((cards || []).filter(c => !c.hidden).map(c => c.id)), res = [];
    const add = (id, action) => { if (!have.has(id)) res.push({ id, label: DEFS[id].label, hint: DEFS[id].hint, tip: DEFS[id].tip || '', action: action || 'pin' }); };
    add('img'); add('text', 'text'); add('media'); add('motion'); add('finish');
    /* Sonderkarten nur, wenn es sie in dieser Fassung gibt (layout legt sie dann an, ctx.<id>) und sie nicht schon gezeigt werden; im Objekt-Modus gehoeren sie nicht dazu */
    if (!ctx.obj) ['zones', 'forces', 'weather', 'imp', 'mix'].forEach(id => { if (ctx[id]) add(id); });
    return res;
  }

  /* alter Tab-Wert (src, media, img, style, color, fx, motion, export, desktop) -> Karte */
  function cardOf(tab, cards) {
    const ids = (cards || []).map(c => c.id);
    if (tab === 'color') return 'style';
    if (tab === 'fx') return ids.filter(isFx).pop() || null;
    return tab;
  }
  function mapOldTab(tab, cards) {
    const ids = (cards || []).map(c => c.id);
    const c = cardOf(tab, cards);
    if (c && (ids.includes(c) || DEFS[c])) return { id: c, pin: !ids.includes(c) };
    return { id: 'style', pin: false };
  }

  /* Inhalts-Panels, die neu gebaut werden muessen, wenn alter Code refreshPanels(ids) ruft ('fx' = alle Effekt-Karten) */
  function panelsOf(cardId) { return isFx(cardId) ? [cardId] : (DEFS[cardId] ? DEFS[cardId].panels.slice() : []); }
  function expand(ids, cards) {
    const out = [];
    (cards || []).forEach(c => c.panels.forEach(pid => { if ((!ids || ids.includes(pid) || (ids.includes('fx') && isFx(pid))) && !out.includes(pid)) out.push(pid); }));
    return out;
  }

  /* Struktur-Schluessel: gleiche Reihenfolge und Beschriftung -> kein Umbau noetig */
  function keyOf(cards) { return (cards || []).map(c => c.id + ':' + c.label + (c.hidden ? ':h' : '')).join('|'); }

  /* Auf-/Zuklapp-Zustand: Karte -> bool, als JSON im Speicher */
  const OPEN0 = { style: true };   /* Stufe 13 U9: der Baukasten startet zugeklappt, der Stil steht oben und offen */
  const OPEN_SIMPLE = { src: true, library: true, easy: true };   /* Einfach: alle drei Karten offen (Standard) */
  function parseOpen(str) {
    let o = {};
    try { const j = JSON.parse(str); if (j && typeof j === 'object' && !Array.isArray(j)) Object.keys(j).forEach(k => { if (typeof j[k] === 'boolean') o[k] = j[k]; }); } catch (e) { /* ignore */ }
    return o;
  }
  /* Stufe 14 C3 (B1-20): ohne Bild (leerer Zustand, 4. Parameter true) steht nur die Quelle offen, die Kette bleibt zu; ausdruecklich gemerkte Zustaende gelten weiter */
  function isOpen(map, id, view, empty) {
    if (map && Object.prototype.hasOwnProperty.call(map, id)) return !!map[id];
    if (empty) return id === 'src';   /* Stufe 14 D3: auch in Einfach, Regler ohne Bild bewirken nichts */
    return !!(view === 'simple' ? OPEN_SIMPLE : OPEN0)[id];
  }
  function setOpen(map, id, v) { const o = Object.assign({}, map); o[id] = !!v; return o; }
  function serializeOpen(map) { return JSON.stringify(map || {}); }

  /* Eintraege fuer die Befehlspalette: alle Karten, die es gibt, plus Bausteine zum Hinzufuegen, plus „Farbe“/„Effekte“ */
  function paletteTabs(cards, ctx) {
    const list = (cards || []).filter(c => c.kind !== 'fx' && !c.hidden).map(c => [c.id, c.label, c.hint]);
    addables(cards, ctx).forEach(a => list.push([a.id, a.label, a.hint]));
    if ((cards || []).some(c => c.id === 'style')) list.push(['color', tr('Farbe'), tr('Paletten, Zuordnung und Farben aus dem Bild')]);
    list.push(['fx', tr('Effekte'), tr('Stapelbare Nachbearbeitung, je Effekt eine Karte')]);
    return list;
  }

  /* Ziffer-Kuerzel: n-te Karte (1-basiert) */
  function byDigit(cards, n) { return (cards || [])[n - 1] || null; }

  /* Stufe 14 C3 (B1-26): ein aufgeklapptes Menue (z. B. "+ Baustein") an die Hoehe binden, die bis zum Rand der Seite oder des naechsten scrollenden/abschneidenden Vorfahren bleibt;
     der Rest scrollt im Menue. Aufruf nach dem Einblenden. Ohne Browser tut es nichts. */
  function fitMenu(el, pad) {
    if (!el || typeof window === 'undefined' || !window.getComputedStyle) return 0;
    pad = pad == null ? 12 : pad;
    const top = el.getBoundingClientRect().top, vv = window.visualViewport;
    let bottom = vv ? vv.height + vv.offsetTop : window.innerHeight;
    for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) {
      const oy = window.getComputedStyle(p).overflowY;
      if (oy === 'auto' || oy === 'scroll' || oy === 'hidden' || oy === 'clip') bottom = Math.min(bottom, p.getBoundingClientRect().bottom);
    }
    const h = Math.max(160, Math.floor(bottom - top - pad));
    el.style.maxHeight = h + 'px';
    return h;
  }

  const API = { fitMenu, visible, DEFS, layout, addables, cardOf, mapOldTab, panelsOf, expand, keyOf, parseOpen, isOpen, setOpen, serializeOpen, paletteTabs, byDigit, isFx };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotStack = API;
})(typeof self !== 'undefined' ? self : this);
