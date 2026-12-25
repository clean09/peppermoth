'use strict';
/* DOT LAB - Stufe 12 F, J1/J9: Stil-Mischpult und Stil-Zeitreise.
   Zustand S.mix = { look, amt, era, year }:
     look  Kennung eines Looks der Bibliothek ('look:12') oder '' (kein zweiter Look)
     amt   0..1: wie weit von "aktuell" (A, der Stil des Studios) zu Look B geblendet wird
     era   Zeitreise an: year (1900..2030) waehlt zwei Epochen-Looks (Liste ERAS) und blendet dazwischen; look/amt ruhen dann
   Gerechnet wird beim Aufloesen (app.js resolve0): plan() sagt, welche Zustaende gebraucht werden, stateOf() liefert den Zustand eines Looks
   (das aktuelle Bild bleibt, nur Bildkorrektur, Stil, Farbe, Effekte, Modulation und ggf. Text kommen aus dem Look); beide werden getrennt
   gerechnet und ueber R.xfade (stylefade.js, Shader n_mix) gemischt. Nichts davon aendert S.style, S.fx usw. */
(function (root) {
  /* i18n-done: Epochen- und Look-Namen bleiben Deutsch (Quelle), mixui.js uebersetzt sie beim Anzeigen */
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  /* Epochen fuer die Zeitreise: Jahr, Kennung des Looks in der Bibliothek (Spalte "Kennung"), Name */
  const ERAS = [
    { year: 1900, code: 'K19', name: 'Linolschnitt' },
    { year: 1935, code: 'L01', name: 'Zeitung' },
    { year: 1965, code: 'L03', name: 'Siebdruck' },
    { year: 1985, code: 'L05', name: '1-Bit-Mac' },
    { year: 1995, code: 'L13', name: 'Röhre' },
    { year: 2005, code: 'K02', name: 'Y2K' },
    { year: 2030, code: 'L20', name: 'Wärmebild' }
  ];
  const YEAR0 = ERAS[0].year, YEAR1 = ERAS[ERAS.length - 1].year;
  let hooks = null;          /* { entries(): Bibliothekseintraege der Art look, part(entry): Teile des Zustands } */
  const cache = {};
  const init = h => { hooks = h; Object.keys(cache).forEach(k => { delete cache[k]; }); };
  const entries = () => (hooks && hooks.entries ? hooks.entries() : []);
  const idOfCode = code => { const e = entries().find(x => x.code === code); return e ? e.id : ''; };
  const eraIds = () => ERAS.map(e => idOfCode(e.code));
  /* Plan: { from, to, amt } oder null. from = Kennung des Looks fuer A (null = der aktuelle Zustand), to = Look fuer B (null = kein Blenden), amt = Anteil von B (0..1). */
  function plan(m) {
    if (!m) return null;
    if (m.era) {
      const y = clamp(+m.year || YEAR0, YEAR0, YEAR1), ids = eraIds();
      let i = 0; while (i < ERAS.length - 2 && y >= ERAS[i + 1].year) i++;
      const a = ERAS[i], b = ERAS[i + 1], f = clamp((y - a.year) / (b.year - a.year), 0, 1);
      if (f < 0.002) return { from: ids[i], to: null, amt: 0 };
      if (f > 0.998) return { from: ids[i + 1], to: null, amt: 0 };
      return { from: ids[i], to: ids[i + 1], amt: f };
    }
    if (!m.look) return null;
    const amt = clamp(+m.amt || 0, 0, 1);
    if (amt < 0.002) return null;
    if (amt > 0.998) return { from: m.look, to: null, amt: 0 };
    return { from: null, to: m.look, amt };
  }
  /* Teile des Zustands, die ein Look liefert (einmal je Look berechnet): Bildkorrektur, Stil, Farbe, Effekte, Modulation; Text nur, wenn der Look einen hat */
  function part(id) {
    if (!hooks || !id) return null;
    if (cache[id] === undefined) {
      const e = entries().find(x => x.id === id);
      cache[id] = e && e.data ? hooks.part(e) : null;
    }
    return cache[id];
  }
  /* Zustand S mit dem Look id (Quelle, Format, Ebenen, Zonen usw. bleiben die aktuellen); null, wenn der Look unbekannt ist */
  function stateOf(S, id) { const p = part(id); return p ? Object.assign({}, S, p) : null; }
  const label = year => { const y = Math.round(clamp(+year || YEAR0, YEAR0, YEAR1)); let i = 0; while (i < ERAS.length - 1 && y >= ERAS[i + 1].year) i++; return ERAS[i].name; };
  const API = { ERAS, YEAR0, YEAR1, init, plan, part, stateOf, eraIds, idOfCode, label, entries };
  root.DotMix = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : this);
