'use strict';
/* PEPPERMOTH - Schriften (window.DotFonts). Keine Netzschriften: drei eigene Schriften (pm-display, pm-mono, pm-pixel, erzeugt mit tools/fontgen.py)
   plus Systemstapel. Hier liegen die Namen, die Zuordnung alter Schriftnamen aus gespeicherten Staenden und das Laden vor dem Zeichnen.
     NAMES          { display, mono, pixel } Familiennamen der eigenen Schriften
     SYSTEM_SANS    Name der Systemschrift fuer "Grotesk" (Canvas-Familienname, Rueckfall sans-serif)
     SERIF          Systemschrift fuer Serifen (frueher Fraktur: die gebrochene Schrift gab es nur mit Office, der Eintrag ist ehrlich zu Georgia geworden)
     canon(name)    alter oder neuer Name -> aktueller Name (Unbounded -> Peppermoth Display usw.); unbekannte Namen bleiben
     has(name)      true, wenn die Familie auf diesem Rechner wirklich vorhanden ist (Canvas-Messung; eigene Schriften nach dem Laden)
     canonState(s)  Schriftnamen im Zustand (text, text.more) umbiegen
     ready()        Promise: laedt die eigenen Schriften (document.fonts.load), vor dem ersten Zeichnen auf Canvas abwarten */
(function (root) {
  const NAMES = { display: 'Peppermoth Display', mono: 'Peppermoth Mono', pixel: 'Peppermoth Pixel' };
  const SYSTEM_SANS = 'Segoe UI';
  const SERIF = 'Georgia';
  /* Alte Namen aus Staenden vor Stufe 13 (Netzschriften) -> heutige Schriften. Der Zustand wird nicht migriert: die Zuordnung wirkt beim Zeichnen und Anzeigen. */
  const ALIAS = {
    'Unbounded': NAMES.display,
    'Space Grotesk': SYSTEM_SANS,
    'JetBrains Mono': NAMES.mono,
    'UnifrakturMaguntia': SERIF,
    'Old English Text MT': SERIF,
    'Silkscreen': NAMES.pixel
  };
  const canon = (n) => (typeof n === 'string' && Object.prototype.hasOwnProperty.call(ALIAS, n)) ? ALIAS[n] : n;

  let cv = null;
  function has(name) {
    try {
      if (typeof document === 'undefined') return false;
      if (Object.values(NAMES).indexOf(name) >= 0) return !document.fonts || document.fonts.check('16px "' + name + '"');
      cv = cv || document.createElement('canvas').getContext('2d');
      const probe = 'mmmmmmmmWWWWiiiilllloooo 0123';
      const w = (f) => { cv.font = '40px ' + f; return cv.measureText(probe).width; };
      return Math.abs(w('"' + name + '", monospace') - w('monospace')) > 0.5 || Math.abs(w('"' + name + '", serif') - w('serif')) > 0.5;
    } catch (e) { return false; }
  }

  let pending = null;
  function ready() {
    if (typeof document === 'undefined' || !document.fonts || !document.fonts.load) return Promise.resolve();
    if (!pending) pending = Promise.all([
      document.fonts.load('700 48px "' + NAMES.display + '"'), document.fonts.load('400 14px "' + NAMES.mono + '"'),
      document.fonts.load('700 14px "' + NAMES.mono + '"'), document.fonts.load('400 48px "' + NAMES.pixel + '"')
    ].map(p => p.catch(() => {}))).then(() => {});
    return pending;
  }

  /* Zustand (S oder geladene Datei): Schriftnamen der Text-Ebene und der weiteren Bloecke auf heutige Namen umbiegen (an Ort und Stelle) */
  function canonState(s) {
    const t = s && s.text;
    if (t && typeof t === 'object') { if (t.font) t.font = canon(t.font); if (Array.isArray(t.more)) t.more.forEach(m => { if (m && m.font) m.font = canon(m.font); }); }
    const a = s && s.style && s.style.ascii;
    if (a && a.font === 'fraktur') a.font = 'serif';   /* die ASCII-Schriftart "Fraktur" gibt es nicht mehr */
    return s;
  }

  const API = { NAMES, SYSTEM_SANS, SERIF, ALIAS, canon, canonState, has, ready };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotFonts = API;
})(typeof self !== 'undefined' ? self : this);
