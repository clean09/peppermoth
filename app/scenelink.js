/* Szene per Adresse öffnen: index.html?scene=leuchtturm (Kennungen aus DotMakeScene). Unbekannte Kennungen tun nichts. */
(function () {
  'use strict';
  var m = /[?&]scene=([a-z0-9-]{1,40})(?:&|$)/.exec(location.search);
  if (!m) return;
  try { localStorage.setItem('dotlab.scenelink', '1'); } catch (e) { /* egal */ }
  var tries = 0;
  (function go() {
    var L = window.DotLab, M = window.DotMakeScene;
    if (!L || !L.S || !M || !M.apply) { if (tries++ < 100) setTimeout(go, 100); return; }
    if (!M.getAny(m[1])) return;
    setTimeout(function () { try { if (M.apply(m[1])) { L.S.anim.play = true; L.refresh(); } } catch (e) { console.error(e); } }, 400);
  })();
})();
