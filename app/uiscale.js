'use strict';
/* DOT LAB - Stufe 12 G, M45: Größe der Oberfläche 90 / 100 / 125 / 150 % (window.DotUIScale).
   Wirkt über die Token in :root (Schriftstufen --fs-*, Abstände --sp-*, Spaltenbreite, Knopfhöhe; Regeln in recover.css unter html[data-uiscale], Faktor --uiz).
   Bewusst KEIN CSS-"zoom": Unter zoom liefern getBoundingClientRect und clientX sichtbare Pixel, die Rechnungen in app.js (Einpassen, Zoom der Vorschau) mischen sie mit CSS-Pixeln;
   gemessen am Probeelement 100 px breit bei 150 %: Rechteck 150 px, clientWidth 100. Bei der Token-Skalierung bleibt jede Zeigerrechnung unverändert richtig.
   Gemerkt in localStorage 'dotlab.uiscale'; angewendet schon beim Laden dieser Datei (vor app.js), damit nichts springt.
   Grenze: Das Desktop-Layout braucht für größere Schrift Platz. Eine Stufe über 100 % gilt nur, wenn Fensterbreite / Faktor mindestens MIN_EFF (1200 px) ergibt; sonst wirkt die
   größte passende Stufe (die Wahl bleibt gemerkt und greift bei breiterem Fenster wieder).
   Unter 600 px (Handy-Layout, mobile.css) wird nie vergrößert.
   Teil 1 ist rein (Node-Test tests/uiscale.test.js). */
(function (root) {
  const KEY = 'dotlab.uiscale', STEPS = [90, 100, 125, 150], MIN_EFF = 1200;
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 A: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);
  /* i18n-done */
  /* ---------- Teil 1: rein ---------- */
  function norm(v) { const n = Math.round(+v); return STEPS.indexOf(n) >= 0 ? n : 100; }
  /* passt die Stufe p in ein Fenster der Breite w? */
  const fits = (p, w) => p <= 100 || w / (p / 100) >= MIN_EFF;
  /* wirksame Stufe: die gewählte, sonst die größte kleinere, die passt */
  function effective(pref, w) { for (let i = STEPS.indexOf(norm(pref)); i >= 0; i--) if (fits(STEPS[i], w)) return STEPS[i]; return 100; }
  const API = { KEY, STEPS, MIN_EFF, norm, fits, effective };

  /* ---------- Teil 2: Browser ---------- */
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    let pref = 100, eff = 100, busy = false;
    const read = () => { try { return norm(localStorage.getItem(KEY)); } catch (e) { return 100; } };
    function paint(quiet) {
      const de = document.documentElement, e = effective(pref, window.innerWidth);   /* innerWidth bleibt unter zoom die echte Fensterbreite */
      const was = eff; eff = e;
      if (e === 100) { de.style.removeProperty('--uiz'); delete de.dataset.uiscale; } else { de.style.setProperty('--uiz', String(e / 100)); de.dataset.uiscale = String(e); }
      if (was !== e && !busy) { busy = true; try { window.dispatchEvent(new Event('resize')); } finally { busy = false; } }
      return e;
    }
    API.get = () => pref;
    API.effective = () => eff;
    API.set = function (pct, quiet) {
      pref = norm(pct);
      try { if (pref === 100) localStorage.removeItem(KEY); else localStorage.setItem(KEY, String(pref)); } catch (e) { /* ignore */ }
      const e = paint();
      if (!quiet && window.DotLab && window.DotLab.toast) window.DotLab.toast(e === pref ? 'Oberfläche ' + pref + ' %' : 'Oberfläche ' + pref + ' % gemerkt – das Fenster ist dafür zu schmal, es gilt ' + e + ' %');
    };
    /* Zeile für das Datei-Menü: vier Knöpfe; close schließt das Menü */
    API.menuRow = function (close) {
      const row = document.createElement('div'); row.className = 'fm-scale'; row.setAttribute('role', 'group'); row.setAttribute('aria-label', tr('Größe der Oberfläche'));
      const t = document.createElement('span'); t.textContent = tr('Oberfläche'); row.append(t);
      const w = window.innerWidth;
      STEPS.forEach(p => {
        const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitemradio'); b.setAttribute('aria-checked', String(pref === p)); b.className = 'fm-item fm-sc'; b.tabIndex = -1; b.textContent = p + ' %';
        if (!fits(p, w)) b.title = tr('Das Fenster ist dafür zu schmal (nötig: {px} px); die Wahl wird gemerkt', { px: Math.ceil(MIN_EFF * p / 100) });
        b.onclick = () => { API.set(p); if (close) close(); };
        row.append(b);
      });
      return row;
    };
    API.actions = () => STEPS.map(p => ({ label: tr('Oberfläche {p} %', { p }), src: 'Oberfläche ' + p + ' %', hint: 'Ansicht', keys: 'oberflaeche groesse zoom schrift skalierung ' + p, run: () => API.set(p) }));
    pref = read(); paint(true);
    window.addEventListener('resize', () => { if (!busy) paint(true); });
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotUIScale = API;
  if (typeof window !== 'undefined') window.DotUIScale = API;
})(typeof self !== 'undefined' ? self : this);
