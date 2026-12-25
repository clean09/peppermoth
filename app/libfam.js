'use strict';
/* DOT LAB - Stufe 8b D: Kennungen, Familien und Bewegungs-Kennzeichen der Stil-Bibliothek (window.DotLibFam), rein und per Node testbar.
   Kennung (code): fest aus der Datenreihenfolge, nie aus der Anzeige-Reihenfolge.
     L01.. Looks (Reihenfolge von D.LOOKS, nur anhaengen), K01.. Baukasten-Looks (Reihenfolge von D.KIT_LOOKS), R01.. eingebaute Rezepte (DotRecipes), E01.. eigene Eintraege (Nummer aus "own:N").
   Die Kennungen sind ein eigenes Schema und nicht die Nummern aus STILE.md (L1-L60 dort sind Stilideen, keine Eintraege).
   Familie (fam): eine Tabelle, Zuordnung aus Stil-Modus, Effekten und Baukasten-Belegung (familyOf). Reihenfolge der Regeln steht in familyOf.
   Bewegung (moving): Kennzeichen, ob der Look von der Zeit abhaengt (Liste bewegter Effekte, Modulation, Keyframes, Generator, zeitliches Raster). */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B2: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);   /* i18n-done: Familien bleiben Deutsch (Quelle), famLabel/famShort uebersetzen */
  /* Reihenfolge = Reihenfolge der Filterzeile. Farben stehen als Tokens --fam-<id> in library.css. */
  const FAMILIES = [
    { id: 'raster', label: 'Raster · Druck', short: 'Raster' },
    { id: 'pixel', label: 'Pixel · Bit', short: 'Pixel' },
    { id: 'schirm', label: 'Bildschirm', short: 'Bildschirm' },
    { id: 'zeichen', label: 'Zeichen', short: 'Zeichen' },
    { id: 'malerei', label: 'Malerei · Tusche', short: 'Malerei' },
    { id: 'linie', label: 'Linie · Wuchs', short: 'Linie' },
    { id: 'glitch', label: 'Glitch', short: 'Glitch' },
    { id: 'licht', label: 'Licht · Fluss', short: 'Licht' },
    { id: 'netz', label: 'Netz', short: 'Netz' },
    { id: 'plakat', label: 'Plakat · Layout', short: 'Plakat' },   /* Stufe 11: nur ueber das Look-Feld fam, familyOf rät sie nie */
    { id: 'glanz', label: 'Material · Glanz', short: 'Glanz' }
  ];
  const FAM_IDS = FAMILIES.map(f => f.id);
  /* Stufe 11 (J11): Stimmungen als Look-Feld mood (Liste), Reihenfolge = Reihenfolge der Filterzeile */
  const MOODS = ['düster', 'verspielt', 'technisch', 'organisch', 'laut', 'still'];
  const MOOD_LABEL = { 'düster': tr('Düster'), verspielt: tr('Verspielt'), technisch: tr('Technisch'), organisch: tr('Organisch'), laut: tr('Laut'), still: tr('Still') };
  const famSrc = id => { const f = FAMILIES.find(x => x.id === id); return f ? f.label : ''; };   /* deutsche Quelle (fuer die Suche) */
  const famLabel = id => { const x = tr(famSrc(id)); return x.charAt(0).toUpperCase() + x.slice(1); };   /* "Zeichen" -> "characters" steht im Woerterbuch klein */
  /* Kurzname = ein Teil des Labels ("Raster · Druck" -> Raster): in Englisch der gleiche Teil der uebersetzten Bezeichnung, so braucht das Woerterbuch nur die Labels */
  const famShort = id => {
    const f = FAMILIES.find(x => x.id === id); if (!f) return '';
    const de = f.label.split(' · '), en = tr(f.label).split(' · '), i = de.indexOf(f.short);
    const x = en.length === de.length && i >= 0 ? en[i] : f.short; return x.charAt(0).toUpperCase() + x.slice(1);   /* 'characters' steht im Woerterbuch klein */
  };

  const pad = n => (n < 10 ? '0' : '') + n;
  /* kind: 'look' | 'recipe' | 'preset'; ref: 0-basierter Platz in der Datenliste (bei Baukasten: Platz in D.KIT_LOOKS); own: Nummer aus "own:N" */
  function codeFor(o) {
    if (o.own != null) return 'E' + pad(+o.own);
    if (o.kind === 'recipe') return 'R' + pad(o.ref + 1);
    return (o.group === 'kit' ? 'K' : 'L') + pad(o.ref + 1);
  }

  const fxIds = s => ((s && s.fx) || []).map(f => f && f.id);
  const hasFx = (s, ...ids) => fxIds(s).some(i => ids.indexOf(i) >= 0);

  /* Zuordnung. s = Zustand (Teilzustand eines Looks oder ganzer Zustand); kit = Baukasten-Belegung (optional) */
  function familyOf(o) {
    if (o.fam && FAM_IDS.indexOf(o.fam) >= 0) return o.fam;   /* Stufe 11: Look-Feld fam gilt fest, unbekannte Werte werden ignoriert */
    if (o.kind === 'recipe') return 'netz';
    const s = o.data || {}, mode = s.style && s.style.mode, col = s.col && s.col.key;
    if (hasFx(s, 'rgbsplit', 'sort', 'jpeg') || (s.style && s.style.temporal)) return 'glitch';
    if (hasFx(s, 'vhs', 'crt') || (mode === 'ascii' && hasFx(s, 'scan'))) return 'schirm';
    if ((o.kit && o.kit.linie) || mode === 'contour' || hasFx(s, 'geo', 'plexus')) return 'linie';
    if (mode === 'ascii') return 'zeichen';
    if (hasFx(s, 'thermal', 'fire', 'curtain', 'bokeh') || (s.src && s.src.kind === 'gen')) return 'licht';
    if (hasFx(s, 'memory')) return 'pixel';
    if (hasFx(s, 'ink', 'smear', 'paper') || (s.adj && s.adj.kuwa)) return 'malerei';
    if (mode === 'halftone' || mode === 'shapes' || (mode === 'raster' && /riso|cmyk/.test(String(col || '')))) return 'raster';
    if (mode === 'ed' || mode === 'mosaic' || mode === 'raster') return 'pixel';
    return 'licht';
  }

  /* Bewegte Effekte; bei einigen entscheidet ein Regler. */
  const MOVING_FX = { vhs: 1, jpeg: 1, wave: 1, fire: 1, plexus: 1, slice: 1, sweep: 1, echo: 1, memory: 1 };
  function isMoving(o) {
    if (o.kind === 'recipe') return false;
    const s = o.data || {};
    if ((s.style && s.style.temporal) || (s.src && s.src.kind === 'gen')) return true;
    if (s.mod && Object.keys(s.mod).length) return true;
    if (s.keys && Object.keys(s.keys).length) return true;
    return ((s.fx) || []).some(f => {
      if (!f || f.on === false) return false;
      if (MOVING_FX[f.id]) return true;
      const p = f.p || {};
      if (f.id === 'rgbsplit') return +p.jit > 0;
      if (f.id === 'scan') return +p.speed > 0;
      if (f.id === 'geo') return !!p.motion && p.motion !== 'none';
      return false;
    });
  }

  const api = { FAMILIES, FAM_IDS, MOODS, MOOD_LABEL, famLabel, famSrc, famShort, codeFor, familyOf, isMoving, MOVING_FX };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DotLibFam = api;
})(typeof self !== 'undefined' ? self : this);
