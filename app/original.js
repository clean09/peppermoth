/* original.js - Neues Bild startet unveraendert (Leisten A).
   Wer im frischen, unberuehrten Programm ein Bild oeffnet, sieht es so, wie es importiert wurde: Stil "Ohne", Farbzuordnung "Originalfarben", keine Effekte.
   Wer schon etwas eingestellt hat (oder einen eigenen Autosave wiederherstellt), behaelt seine Arbeit; die Quelle wird nur ersetzt.
   Die Standardwerte in defaults() bleiben unveraendert (Vorlagen, Looks und Tests stuetzen sich darauf); der Wechsel passiert beim ersten Laden einer Bildquelle.
   Rein (Node-Test tests/original.test.js): untouched(S, def), apply(S), fresh(def). Haken in app.js: useStill, useFloat, useClip, Kamera/Bildschirm; reset.js (Neues Projekt). */
(function (root) {
  'use strict';
  /* Was zur Quelle oder zur Anordnung gehoert und nichts darueber sagt, ob der Nutzer gestaltet hat */
  const IGNORE = ['src', 'frame', 'layers', 'zones', 'make', 'depth', 'forces', 'imp', 'edit', 'vloop', 'gen', 'anim', '__v'];
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  /* Ist der Gestaltungszustand S noch identisch mit den Standardwerten def? */
  function untouched(S, def) {
    if (!S || !def) return false;
    const keys = Object.keys(def).filter(k => IGNORE.indexOf(k) < 0);
    return keys.every(k => covers(S[k], def[k]));
  }
  /* Jeder Wert aus def steht unveraendert in v. Zusaetzliche Felder in gefuellten Objekten (Reste der Zustands-Normalisierung, z. B. weather.swarm) zaehlen nicht; leere Objekte und Listen (mod, keys, fx) muessen genau gleich sein. */
  function covers(v, d) {
    if (d && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length) return !!v && typeof v === 'object' && !Array.isArray(v) && Object.keys(d).every(k => covers(v[k], d[k]));
    return same(v, d);
  }
  /* Auf "Original" stellen: kein Stil, keine Palette. Alles andere (Quelle, Ausschnitt, Gestaltungsreste) bleibt. Gibt S zurueck. */
  function apply(S) {
    S.style.mode = 'none'; S.style.px = 1;
    S.col.mode = 'original';
    return S;
  }
  /* Ein "Neues Projekt" beginnt ebenfalls im Original-Zustand */
  function fresh(def) { return apply(JSON.parse(JSON.stringify(def))); }
  /* Ist die Quelle ein Bild (Datei, Einfuegen, Kamera, Bildschirm, Beispiel) und nichts Erzeugtes? */
  const isMedia = kind => kind === 'image' || kind === 'video' || kind === 'cam';
  /* Haken: beim Laden einer Bildquelle aufrufen (vor afterSourceChange). Gibt true zurueck, wenn auf Original gestellt wurde. */
  function onSource(S, def, kind) {
    if (!isMedia(kind) || !untouched(S, def)) return false;
    apply(S); return true;
  }
  /* Wer aus dem Original-Zustand ein Punktraster oder Diffusion waehlt, bekommt wieder die Helligkeitsrampe der Palette: mit "Originalfarben" aendern diese Stile nichts am Bild. Gibt true zurueck, wenn die Zuordnung geaendert wurde. */
  const NEEDS_PALETTE = ['raster', 'ed'];
  function leaveOriginal(S, mode) {
    if (S.col.mode !== 'original' || NEEDS_PALETTE.indexOf(mode) < 0) return false;
    S.col.mode = 'luma'; return true;
  }
  const API = { untouched, apply, fresh, onSource, isMedia, leaveOriginal, IGNORE };
  root.DotOriginal = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
