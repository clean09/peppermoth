/* DOT LAB - Effekt-Gruppen (Phase 3, F13): Farbsaum, Verzerren, Bildzeilen.
   Mehrere verwandte Effekte stehen in der Auswahl als EIN Eintrag mit "Art"-Wahl. Intern bleibt jeder Effekt bei seiner
   alten ID (und seinem Shader), darum aendert sich weder ein gespeicherter Zustand noch ein Look oder Rezept:
   alte IDs laden unveraendert und rendern pixelgleich (siehe tests/f13.html). Reine Funktionen, in Node testbar. */
(function (root) {
  'use strict';
  /* i18n-done: Gruppen- und Artnamen bleiben Deutsch (Quelle); die Anzeige uebersetzt (Effektauswahl in app.js, Befehlspalette), Englisch steht in lang/en-g2.js */

  /* kinds: [[Effekt-ID, Name der Art], ...]; die erste Art ist der Startwert beim Hinzufuegen. */
  const GROUPS = [
    { id: 'farbsaum', label: 'Farbsaum', cat: 'Linse', kinds: [['chroma', 'Linsenrand'], ['rgbsplit', 'Versatz']] },
    { id: 'verzerren', label: 'Verzerren', cat: 'Linse', kinds: [['wave', 'Welle'], ['warp', 'Flüssig'], ['displace', 'Fehlerblöcke'], ['polar', 'Polar']] },
    { id: 'bildzeilen', label: 'Bildzeilen', cat: 'Retro', kinds: [['scan', 'Zeilenraster'], ['crt', 'Röhrenmonitor'], ['vhs', 'Videoband'], ['slice', 'Glitch-Streifen']] }
  ];

  /* Gruppe zu einer Effekt-ID (oder null). */
  function groupOf(id, groups) {
    groups = groups || GROUPS;
    for (let i = 0; i < groups.length; i++) if (groups[i].kinds.some(k => k[0] === id)) return groups[i];
    return null;
  }

  /* Auswahl fuer "Effekt hinzufuegen": { Kategorie: [{ id, label, group? }] }. Gruppen-Mitglieder werden durch einen
     Gruppeneintrag in der Kategorie der Gruppe ersetzt; ohne Mitglieder in fx entfaellt die Gruppe. */
  function pickerEntries(fx, groups) {
    groups = groups || GROUPS;
    const cats = {}, have = new Set(fx.map(f => f.id));
    const put = (cat, e) => { (cats[cat] = cats[cat] || []).push(e); };
    fx.forEach(f => { if (!groupOf(f.id, groups)) put(f.cat, { id: f.id, label: f.label }); });
    groups.forEach(g => {
      const kinds = g.kinds.filter(k => have.has(k[0]));
      if (kinds.length) put(g.cat, { id: kinds[0][0], label: g.label, group: g.id });
    });
    return cats;
  }

  /* Einträge fuer die Befehlspalette: ein Gruppeneintrag je Gruppe, auffindbar ueber die Namen aller Arten. */
  function paletteEntries(groups) {
    return (groups || GROUPS).map(g => ({ id: g.kinds[0][0], label: g.label, cat: g.cat, keys: g.kinds.map(k => k[1]).join(' ') }));
  }

  /* Art wechseln: neuer Effekt mit gleicher uid/an/offen und Standardwerten der neuen Art (Werte der alten Art
     passen nicht: andere Regler und Bereiche). dropMod nennt die Modulationsschluessel, die entfallen. */
  function switchKind(e, newId, defaultsFn) {
    const next = { uid: e.uid, id: newId, on: e.on, p: defaultsFn(newId) };
    if (e.open) next.open = true;
    if (e.mask) next.mask = JSON.parse(JSON.stringify(e.mask));   // F1: Maske bleibt beim Wechsel der Art
    return next;
  }
  function dropMod(mod, uid) {
    const pre = 'fx#' + uid + '.', out = {};
    Object.keys(mod || {}).forEach(k => { if (!k.startsWith(pre)) out[k] = mod[k]; });
    return out;
  }

  const API = { GROUPS, groupOf, pickerEntries, paletteEntries, switchKind, dropMod };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotFxGroups = API;
})(typeof self !== 'undefined' ? self : this);
