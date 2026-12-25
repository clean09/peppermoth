'use strict';
/* Peppermoth - Stufe 14 A2b: Hilfe und Tastenkuerzel (global: DotHelp). Ein einziger Dialog (natives <dialog>, modal: Esc schliesst,
   die Fokusfalle liefert der Browser, der Fokus kehrt zum Ausloeser zurueck). Oeffnen: Eintrag "Hilfe" im Kopf unter "Mehr", Taste ? oder F1,
   Befehlspalette (DotHelp.open()). Inhalt: acht Schritte "So geht's", dann nur Kuerzel, die in app.js wirklich greifen. Keine Funktion dahinter. */
(function (root) {
  var doc = root.document;
  /* i18n-done: STEPS und KEYS bleiben Deutsch (Quelle), tr() uebersetzt beim Aufbau des Dialogs */
  if (typeof require === 'function' && !root.I18n) require('./i18n.js');   /* Stufe 15 A: Node-Tests */
  function tr(s, v) { return root.I18n.t(s, v); }   /* Texte unten bleiben Deutsch (Quelle), tr() uebersetzt beim Aufbau */
  function keyName(k) { var v = tr(k); return v !== k ? v : k.replace(/Strg|Umschalt|Leertaste/g, function (m) { return tr(m); }); }
  var STEPS = [
    ['Bild öffnen', 'Mit „Öffnen“ im Kopf (Strg+O) ein Bild oder Video laden, oder die Datei ins Fenster ziehen.'],
    ['Stil wählen', 'Auf der Karte „Stil“: Dither, Halbton, ASCII und mehr. Das Bild ändert sich sofort.'],
    ['Anpassen', 'Regler ziehen. „Zufall“ und „Varianten“ im Kopf geben Ideen, „Rückgängig“ (Strg+Z) nimmt Schritte zurück.'],
    ['Look aus der Bibliothek', 'Mit „Bibliothek“ im Kopf: fertige Looks und Rezepte, ein Klick übernimmt sie.'],
    ['Text setzen', 'Auf der Karte „Text“ schreiben. Im Bild lässt sich der Text an den Griffen verschieben, vergrößern und drehen.'],
    ['Exportieren', '„Exportieren“ im Kopf (Strg+S) speichert Bild, Video oder Datei.'],
    ['Projekt speichern', 'Unter „Datei“ den Eintrag „Projekt speichern“ (Strg+Umschalt+S): alle Einstellungen und Bilder in einer .dotlab-Datei, zum Weiterarbeiten wieder zu öffnen.'],
    ['Ansichten', 'Oben wechselt die Ansicht: „Einfach“ zeigt nur das Nötigste, „Studio“ alle Regler, „Labor“ verbindet Bausteine als Knoten. Links wählst du Quelle, Stil und Bausteine, in der Mitte steht das Bild mit den Werkzeugen oben rechts, rechts stehen die Einstellungen und die Ebenen. „Von Grund auf“ unter „Datei“ zeichnet ein Bild ohne Vorlage.']
  ];
  var KEYS = [
    ['Datei', [['Strg+O', 'Bild öffnen'], ['Strg+Umschalt+O', 'Projekt öffnen'], ['Strg+S', 'Exportieren'], ['Strg+Umschalt+S', 'Projekt speichern']]],
    ['Bearbeiten', [['Strg+Z', 'Rückgängig'], ['Strg+Umschalt+Z', 'Wiederholen (auch Strg+Y)'], ['R', 'Alles zufällig'], ['G', 'Varianten'], ['Strg+K', 'Befehlspalette'], ['Umschalt+Tab', 'Einfach, Studio, Labor wechseln'], ['1 bis 9', 'Karte in der rechten Spalte öffnen']]],
    ['Ansicht', [['Leertaste', 'Abspielen oder Pause'], ['F', 'Einpassen'], ['+ und −', 'Vergrößern und verkleinern'], ['0', 'Auf 100 %'], ['B', 'Vorher und Nachher'], ['T', 'Keyframe-Zeitleiste'], ['I', 'Fadenkreuz und Lupe']]],
    ['Werkzeuge', [['H', 'Verschieben'], ['V', 'Ebenen bewegen'], ['P', 'Pipette'], ['K', 'Cursor-Linse'], ['L', 'Fluid-Pinsel'], ['Z', 'Zone malen'], ['W', 'Kraft setzen'], ['D', 'Zeichnen (nur im Labor)']]],
    ['Allgemein', [['Esc', 'Menü, Fenster oder Werkzeug schließen'], ['? oder F1', 'Diese Hilfe']]]
  ];
  var dlg = null, back = null, viaKey = false;
  /* Touch-Geraete (Handy, Tablet): keine Strg-Kuerzel und keine Kuerzel-Tabelle; Wortlaut sonst fuer Desktop und Handy gleich (Stufe 14 D2B, B2-19) */
  function coarse() { try { return !!(root.matchMedia && root.matchMedia('(pointer: coarse)').matches); } catch (e) { return false; } }
  function plain(s) { return coarse() ? s.replace(/ \((?:Strg|Ctrl)[^)]*\)/g, '') : s; }

  function el(tag, cls, text) { var n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }

  function build() {
    var d = el('dialog', 'pm-help');
    d.id = 'pmHelp'; d.setAttribute('aria-labelledby', 'pmHelpTitle');
    var head = el('header', 'ph-head');
    head.append(el('p', 'ph-eyebrow', tr('Hilfe')), (function () { var h = el('h2', 'ph-title', tr('So geht’s')); h.id = 'pmHelpTitle'; return h; })());
    var x = el('button', 'ph-x', tr('Schließen')); x.type = 'button'; x.setAttribute('aria-label', tr('Hilfe schließen')); x.onclick = close;
    head.append(x);

    var body = el('div', 'ph-body');
    var ol = el('ol', 'ph-steps');
    STEPS.forEach(function (s, i) {
      var li = el('li', 'ph-step');
      li.append(el('span', 'ph-n', String(i + 1).padStart(2, '0')), (function () { var t = el('div', 'ph-st'); t.append(el('b', '', tr(s[0])), el('span', '', plain(tr(s[1])))); return t; })());
      ol.append(li);
    });
    var h3 = el('h3', 'ph-sub', tr('Tastenkürzel'));
    var grid = el('div', 'ph-keys');
    KEYS.forEach(function (g) {
      var sec = el('section', 'ph-grp'); sec.append(el('h4', '', tr(g[0])));
      var dl = el('dl', '');
      g[1].forEach(function (k) { dl.append((function () { var dt = el('dt'); k[0].split(' oder ').forEach(function (part, i) { if (i) dt.append(doc.createTextNode(' ' + tr('oder') + ' ')); dt.append(el('kbd', '', keyName(part))); }); return dt; })(), el('dd', '', tr(k[1]))); });
      sec.append(dl); grid.append(sec);
    });
    if (coarse()) body.append(ol); else body.append(ol, h3, grid, el('p', 'ph-note', tr('Die Kürzel gelten, solange kein Eingabefeld aktiv ist. Alles andere findet die Befehlspalette (Strg+K).')));

    var foot = el('footer', 'ph-foot');
    var about = el('button', 'ph-link', tr('Über Peppermoth')); about.type = 'button';
    about.onclick = function () { close(); if (root.DotBrand && root.DotBrand.about) root.DotBrand.about(); };
    var tut = el('button', 'ph-link', tr('Tutorial starten')); tut.type = 'button';
    tut.onclick = function () { close(); setTimeout(function () { if (root.PMTutorial) root.PMTutorial.start(); }, 60); };
    var ok = el('button', 'ph-ok', tr('Schließen')); ok.type = 'button'; ok.onclick = close;
    var grp = el('div', 'ph-links'); grp.style.cssText = 'display:flex;align-items:center;gap:var(--sp-5);flex-wrap:wrap'; grp.append(about, tut);
    foot.append(grp, ok);

    d.append(head, body, foot);
    d.addEventListener('click', function (e) { if (e.target === d) close(); });
    d.addEventListener('close', function () {
      /* Fokus zurueck dorthin, wo er war; ohne Ziel (Taste ? oder F1 auf der Seite) bleibt er dort, statt auf "Mehr" zu springen */
      var t = back && back.isConnected && back.offsetParent !== null ? back : (viaKey ? null : doc.getElementById('btnMore'));
      back = null; viaKey = false; if (t && t.focus) { try { t.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    });
    doc.body.append(d); return d;
  }
  function open(byKey) {
    if (!dlg) dlg = build();
    if (dlg.open) return dlg;
    back = doc.activeElement && doc.activeElement !== doc.body ? doc.activeElement : null; viaKey = byKey === true && !back;
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
    var b = dlg.querySelector('.ph-body'); if (b) b.scrollTop = 0;
    try { dlg.querySelector('.ph-ok').focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    return dlg;
  }
  function close() { if (dlg && dlg.open) dlg.close(); }

  /* Taste ? (Umschalt+ss auf der deutschen Tastatur) oder F1, nur ausserhalb von Eingabefeldern, offenen Fenstern und dem Ausschneide-Editor (der hat seine eigene Hilfe) */
  function typing(t) { return !!(t && t.closest && (t.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]'))); }
  function otherOpen() { var l = doc.querySelectorAll('dialog[open], .co-root, .dp-box'); for (var i = 0; i < l.length; i++) { var r = l[i].getBoundingClientRect(); if (r.width > 2 && r.height > 2 && root.getComputedStyle(l[i]).visibility !== 'hidden') return true; } return false; }   /* .dp-box bleibt nach dem Schliessen unsichtbar im DOM */
  function onKey(e) {
    var f1 = e.key === 'F1', q = e.key === '?';
    if ((!f1 && !q) || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    if (typing(e.target)) return;
    if (otherOpen()) { if (f1) e.preventDefault(); return; }
    e.preventDefault(); open(true);
  }
  if (doc) {
    doc.addEventListener('keydown', onKey);
    var wire = function () { var b = doc.getElementById('btnHelp'); if (b) b.addEventListener('click', function () { open(); }); };
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', wire); else wire();
  }
  root.DotHelp = { open: open, close: close, steps: STEPS, keys: KEYS };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.DotHelp;
})(typeof window !== 'undefined' ? window : globalThis);
