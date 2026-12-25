'use strict';
/* DotLab - Stufe 13 U16: Erklaersaetze auf eine kurze Zeile je Karte (window.DotHints).
   Die Karten bauen ihre Hinweise wie bisher (hint() in app.js und den Modulen). Nach dem Bauen kuerzt trim(panel) sie: je Karte bleibt hoechstens
   ein Hinweis sichtbar, auf den ersten Satz (hoechstens 84 Zeichen) gekuerzt; der volle Wortlaut steht als Tooltip (title) am sichtbaren Hinweis.
   Zustandsmeldungen mit Knopf (Klasse maskhint: "Erst freistellen ...") bleiben unberuehrt.
   Teil 1 (rein, per Node testbar): short. Teil 2 (Browser): trim(panel). */
(function (root) {
  const MAX = 84;
  /* Erster Satz, hoechstens MAX Zeichen; laenger: am Wortende gekuerzt mit " …" */
  function short(t) {
    t = String(t == null ? '' : t).replace(/\s+/g, ' ').trim();
    if (t.length <= MAX) return t;
    const m = /^(.{12,}?[.!?])\s/.exec(t);
    let s = m ? m[1] : t;
    if (s.length > MAX) { s = s.slice(0, MAX + 1); s = s.slice(0, Math.max(s.lastIndexOf(' '), 20)).replace(/[,;:–-]+$/, '').trimEnd() + ' …'; }
    return s;
  }
  function trim(panel) {
    if (!panel || !panel.querySelectorAll) return;
    let first = null;
    Array.prototype.forEach.call(panel.querySelectorAll('.hint:not(.maskhint)'), e => {
      const full = (e.getAttribute('title') || e.textContent || '').trim();
      if (!first) {
        first = e; const sh = short(e.textContent);
        if (sh !== e.textContent.trim() || full !== sh) { e.textContent = sh; e.title = full; }
      } else {
        first.title = (first.title || first.textContent) + '\n' + (e.textContent || '').trim();
        e.hidden = true;
      }
    });
  }
  const API = { short, trim, MAX };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotHints = API;
})(typeof self !== 'undefined' ? self : this);
