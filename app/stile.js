'use strict';
/* DOT LAB - Stufe 11: haengt die Stil-Pakete (stl-*.js, D.STYLE_PACKS.<name>) in fester Reihenfolge an D.KIT_LOOKS an.
   Reihenfolge: linie, retro, bau, plakat, dunkel; je Paket in der Reihenfolge der Datei. Die Kennungen K14, K15 ... ergeben sich aus dieser Reihenfolge
   und sind damit fest, solange neue Looks nur hinten in ein Paket (oder in ein neues, hinten angehaengtes Paket) kommen.
   Jeder angehaengte Look bekommt das Feld pack (Name des Pakets). Die Liste D.KIT_LOOKS bleibt dasselbe Array (kitlooks.js exportiert es), D.LOOKS wird nie angefasst.
   Leere Pakete aendern nichts. Mehrfaches Laden haengt nicht doppelt an (D.STYLE_PACKS_DONE).
   Stufe 12 C - Looks streichen ohne die Kennungen zu verschieben: der Eintrag bleibt an seiner Stelle im Paket und bekommt hidden: true (Name und kit bleiben, ein Zustand mit dem Look laedt weiter,
   applyKitLook(i) funktioniert). library.js (lookEntries/mergeAll) liefert hidden-Looks nicht aus; damit fehlen sie in Bibliothek, Befehlspalette, Daumenkino und Stimmungsfilter, die Kennungen der uebrigen Looks bleiben.
   tests/stile.test.js haelt die Namensliste K14-K48 fest.
   Muss nach kitlooks.js, nach allen Paketdateien und nach den Modulen laden, deren Belegungen die Pakete brauchen. In Node holt es die Pakete selbst per require. */
(function (root) {
  const D = root.DotData || (typeof require !== 'undefined' ? require('./data.js').DotData : null);
  if (!D) return;
  const ORDER = ['linie', 'retro', 'bau', 'plakat', 'dunkel'];
  if (typeof require !== 'undefined' && typeof module !== 'undefined') {
    require('./kitlooks.js');
    ORDER.forEach(n => require('./stl-' + n + '.js'));
  }
  D.KIT_LOOKS = D.KIT_LOOKS || [];
  D.STYLE_PACKS = D.STYLE_PACKS || {};
  let added = 0;
  if (!D.STYLE_PACKS_DONE) {
    D.STYLE_PACKS_DONE = true;
    ORDER.forEach(n => (D.STYLE_PACKS[n] || []).forEach(L => { L.pack = n; D.KIT_LOOKS.push(L); added++; }));
  }
  const api = { ORDER, added, packs: () => ORDER.map(n => ({ name: n, looks: D.STYLE_PACKS[n] || [] })) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DotStile = api;
})(typeof self !== 'undefined' ? self : this);
