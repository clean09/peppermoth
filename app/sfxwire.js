'use strict';
/* Peppermoth - Stufe 15 C2: Klaenge einbauen (global: SfxWire). Haengt die Klaenge aus sfx.js per Ereignis-Delegation am Dokument an die Oberflaeche,
   ohne dass app.js davon weiss. Es wird immer window.Sfx.play(name) zur Laufzeit gerufen (nie eine gemerkte Referenz).
   Ausloeser -> Klang:
     Klick auf Knopf                      tap (nicht bei Schaltern, Menue-/Kartenknoepfen, Kacheln, Undo/Redo, Dialog-Ausloesern)
     Checkbox/Schalter, Knopf mit aria-pressed   toggle-on / toggle-off (nach dem neuen Zustand)
     Knopf mit aria-expanded              open / close (nach dem neuen Zustand)
     Dialoge, Menues, Befehlspalette      open / close (Attribut open/hidden, nur kurz nach einer Nutzeraktion)
     Kachel (Stil, Bibliothek, Look, Palette)    pick
     Regler                               tick, nur beim Ueberschreiten einer Raste, hoechstens 12 pro Sekunde
     Strg+Z / Strg+Y / Strg+Umschalt+Z, Knoepfe  undo / redo (nur wenn sich der Verlauf wirklich bewegt hat)
     Bild oder Datei geladen              drop (nach Ablegen, Dateiwahl; spielt mit dem Ereignis pm:source aus app.js, wenn die neue Quelle fertig geladen ist)
     Export fertig                        export-done (Download-Anker oder Meldung "Gespeichert"; einmal je Vorgang; Schalter peppermoth.sfx.export)
     Fehlermeldung (Toast .err)           error
   Still: Klaenge aus, Seite nicht sichtbar, gedrueckt gehaltene Taste, waehrend ein Export rechnet (#busy; nur export-done und error duerfen dann),
   Wallpaper-Betrieb (?wp=1), nicht vertrauenswuerdige (programmatische) Ereignisse.
   Teil 1 ist rein (Node-Test tests/sfxwire.test.js), Teil 2 braucht den Browser. */
(function (root) {
  /* i18n-done: der einzige deutsche Text ist der Schluessel der Meldung "Gespeichert: ..." (app.js), der ueber I18n.t aufgeloest wird */
  var LS_EXPORT ='peppermoth.sfx.export';
  var TICK_PER_SEC = 12, REPEAT_QUIET = 150, USER_WINDOW = 700, COALESCE = 40, EXPORT_QUIET = 350, AFTER_SOUND = 250;

  /* ---------- Teil 1: rein ---------- */
  /* Raste eines Reglers: ganze Schritte, bei feinen Schritten 24 Rasten ueber die Breite */
  function tickBucket(min, max, step, v) {
    min = +min; max = +max; step = +step; v = +v;
    var range = max - min; if (!(range > 0)) return 0;
    var detent = step > 0 && range / step <= 40 ? step : range / 24;
    return Math.floor((v - min) / detent + 1e-9);
  }
  /* Hoechstens perSec Zuege je Sekunde (Mindestabstand knapp ueber 1000 / perSec) */
  function limiter(perSec) {
    var gap = 1000 / perSec + 1, last = -1e9;
    return { take: function (now) { if (now - last < gap) return false; last = now; return true; }, gap: gap };
  }
  /* e: { key, ctrlKey, metaKey, altKey, shiftKey } -> 'undo' | 'redo' | null */
  function undoKind(e) {
    if (!e || !(e.ctrlKey || e.metaKey) || e.altKey) return null;
    var k = String(e.key || '').toLowerCase();
    if (k === 'z') return e.shiftKey ? 'redo' : 'undo';
    if (k === 'y' && !e.shiftKey) return 'redo';
    return null;
  }
  /* Darf der Klang jetzt spielen? c: { enabled, visible, wp, repeatAgo (ms seit letzter Tastenwiederholung), busy, exportOn, name } */
  function gate(c) {
    if (!c.enabled || !c.visible || c.wp) return false;
    if (c.repeatAgo != null && c.repeatAgo < REPEAT_QUIET) return false;
    if (c.name === 'export-done') return c.exportOn !== false;
    if (c.busy && c.name !== 'error') return false;
    return true;
  }
  /* Klang fuer einen Klick; d beschreibt das Ziel nach dem Klick. null = keiner */
  function clickKind(d) {
    if (!d || d.disabled || d.undoRedo || d.check) return null;
    if (d.pick) return 'pick';
    if (d.pressed === 'true') return 'toggle-on';
    if (d.pressed === 'false') return 'toggle-off';
    if (d.expanded === 'true') return 'open';
    if (d.expanded === 'false') return 'close';
    if (d.haspopup) return null;
    return 'tap';
  }
  /* Export-Beobachter: mark() bei jedem Speicher-Ereignis; due(now, busy) wahr, sobald es still und kein Export mehr am Rechnen ist (einmal) */
  function exportWatch() {
    var last = null;
    return {
      mark: function (now) { last = now; },
      pending: function () { return last !== null; },
      due: function (now, busy) { if (last === null || busy || now - last < EXPORT_QUIET) return false; last = null; return true; }
    };
  }
  var API = { tickBucket: tickBucket, limiter: limiter, undoKind: undoKind, gate: gate, clickKind: clickKind, exportWatch: exportWatch,
    TICK_PER_SEC: TICK_PER_SEC, REPEAT_QUIET: REPEAT_QUIET, EXPORT_QUIET: EXPORT_QUIET, LS_EXPORT: LS_EXPORT };

  /* ---------- Teil 2: Browser ---------- */
  var doc = root.document;
  if (doc && root.addEventListener) {
    var wp = /[?&]wp=1/.test(root.location.search);
    var now = function () { return root.performance && root.performance.now ? root.performance.now() : Date.now(); };
    var lsGet = function (k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } };
    var userTs = -1e9, repeatTs = -1e9, lastPlay = -1e9;
    var tickLim = limiter(TICK_PER_SEC), buckets = new WeakMap(), exp = exportWatch();
    var $ = function (id) { return doc.getElementById(id); };
    var busyOn = function () { var b = $('busy'); return !!(b && !b.hidden); };
    var typing = function (t) { return !!(t && t.closest && t.closest('input:not([type=range]):not([type=checkbox]):not([type=radio]), textarea, select, [contenteditable=""], [contenteditable="true"]')); };

    function play(name) {
      var S = root.Sfx; if (!S || typeof S.play !== 'function') return false;
      var t = now();
      if (!gate({ enabled: S.enabled !== false, visible: doc.visibilityState !== 'hidden', wp: wp, repeatAgo: t - repeatTs, busy: busyOn(), exportOn: lsGet(LS_EXPORT) !== '0', name: name })) return false;
      lastPlay = t;
      try { S.play(name); } catch (e) { return false; }
      return true;
    }

    /* open/close werden zusammengefasst: ein Vorgang (Knopf und Fenster wechseln gleichzeitig) = ein Klang, und kein close gleich nach einem anderen Klang */
    var oc = null;
    function openClose(kind) {
      if (oc) return;
      oc = setTimeout(function () {
        oc = null;
        if (kind === 'close' && now() - lastPlay < AFTER_SOUND) return;
        play(kind);
      }, COALESCE);
    }

    /* ----- Tastatur und Zeiger: Nutzerzeit, Wiederholung, Raster-Start ----- */
    root.addEventListener('keydown', function (e) {   /* am Fenster, vor allen Dokument-Handlern: deren Aenderungen (Fenster oeffnen) sehen dann schon die Nutzerzeit */
      if (!e.isTrusted) return;
      userTs = now(); if (e.repeat) repeatTs = userTs;
      var t = e.target;
      if (t && t.type === 'range') buckets.set(t, tickBucket(t.min, t.max, t.step, t.value));
      var k = undoKind(e);
      if (k && !e.repeat && !typing(t)) histCheck(k);
    }, true);
    root.addEventListener('pointerdown', function (e) {
      if (!e.isTrusted) return;
      userTs = now();
      var t = e.target;
      if (t && t.type === 'range') buckets.set(t, tickBucket(t.min, t.max, t.step, t.value));
    }, true);

    /* ----- Undo und Redo: nur wenn sich die Verlaufsposition wirklich bewegt ----- */
    function histPos() { try { var h = root.DotLab && root.DotLab.hist; return h && h.pos ? h.pos() : null; } catch (e) { return null; } }
    function histCheck(kind) {
      var p0 = histPos();
      setTimeout(function () {
        var p1 = histPos();
        if (p0 === null || p1 === null) return;
        if (kind === 'undo' && p1 < p0) play('undo'); else if (kind === 'redo' && p1 > p0) play('redo');
      }, 30);
    }

    /* ----- Klick ----- */
    root.addEventListener('click', function (e) {
      if (!e.isTrusted) return;
      userTs = now();
      var tg = e.target && e.target.closest ? e.target : null; if (!tg) return;
      var pick = tg.closest('.tile, .lib-tile, .lib-card, .look, .pal');
      var btn = tg.closest('button, [role="button"], summary');
      if (!btn && !pick) return;
      var el = btn || pick;
      if (el.id === 'btnUndo') { histCheck('undo'); return; }
      if (el.id === 'btnRedo') { histCheck('redo'); return; }
      setTimeout(function () {   /* nach den Handlern: der neue Zustand zaehlt */
        var kind = clickKind({
          disabled: !!el.disabled || el.getAttribute('aria-disabled') === 'true', pick: !!pick, pressed: el.getAttribute('aria-pressed'),
          expanded: el.getAttribute('aria-expanded'), haspopup: !!el.getAttribute('aria-haspopup')
        });
        if (kind === 'open' || kind === 'close') openClose(kind); else if (kind) play(kind);
      }, 0);
    }, true);
    doc.addEventListener('change', function (e) {
      if (!e.isTrusted) return;
      var t = e.target; if (!t || !t.tagName) return;
      if (t.tagName === 'INPUT' && t.type === 'checkbox') play(t.checked ? 'toggle-on' : 'toggle-off');
      else if ((t.tagName === 'INPUT' && t.type === 'radio') || t.tagName === 'SELECT') play('tap');
    }, true);

    /* ----- Regler ----- */
    doc.addEventListener('input', function (e) {
      if (!e.isTrusted) return;
      var t = e.target; if (!t || t.type !== 'range') return;
      var b = tickBucket(t.min, t.max, t.step, t.value), was = buckets.get(t);
      buckets.set(t, b);
      if (was === undefined || b === was) return;
      if (tickLim.take(now())) play('tick');
    }, true);

    /* ----- Fenster, Menues, Befehlspalette ----- */
    var SURF = 'dialog, [role="dialog"], [role="menu"], .fm-pop, .more-pop, .tb-pop, .dp-root';
    if (root.MutationObserver) {
      new root.MutationObserver(function (list) {
        if (now() - userTs > USER_WINDOW) return;
        for (var i = 0; i < list.length; i++) {
          var m = list[i], t = m.target;
          if (!t || !t.matches || !t.matches(SURF)) continue;
          if (m.attributeName === 'open') { openClose(t.hasAttribute('open') ? 'open' : 'close'); return; }
          if (m.attributeName === 'hidden') {
            openClose(t.hasAttribute('hidden') ? 'close' : 'open'); return;
          }
        }
      }).observe(doc.documentElement, { subtree: true, attributes: true, attributeFilter: ['open', 'hidden'] });
    }

    /* ----- Fehlermeldungen und Gespeichert-Meldung (Exe) ----- */
    function savedPrefix() { try { return root.I18n.t('Gespeichert: {p}').split('{p}')[0]; } catch (e) { return 'Gespeichert: '; } }
    function watchToasts() {
      var box = $('toasts'); if (!box || !root.MutationObserver) return;
      new root.MutationObserver(function (list) {
        list.forEach(function (m) {
          Array.prototype.forEach.call(m.addedNodes, function (n) {
            if (!n.classList || !n.classList.contains('toast')) return;
            if (n.classList.contains('err')) { play('error'); return; }
            if ((n.textContent || '').indexOf(savedPrefix()) === 0) exp.mark(now());
          });
        });
      }).observe(box, { childList: true });
    }
    /* ----- Export: Download-Anker (Browser), danach still abwarten, bis nichts mehr rechnet ----- */
    var origClick = root.HTMLAnchorElement && root.HTMLAnchorElement.prototype.click;
    if (origClick) {
      root.HTMLAnchorElement.prototype.click = function () {
        try { if (this.hasAttribute('download')) exp.mark(now()); } catch (e) { /* ignore */ }
        return origClick.apply(this, arguments);
      };
    }
    setInterval(function () { if (exp.pending() && exp.due(now(), busyOn())) play('export-done'); }, 100);

    /* ----- Bild oder Datei geladen ----- */
    /* Ablegen oder Dateiwahl stellt den Klang scharf (hoechstens 30 s); er spielt, sobald app.js "pm:source" meldet (neue Quelle fertig geladen) */
    var armedAt = -1e9, ARM_MAX = 30000;
    function armLoad() { armedAt = now(); }
    doc.addEventListener('drop', function (e) { if (e.isTrusted && e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) armLoad(); }, true);
    doc.addEventListener('change', function (e) { if (e.isTrusted && e.target && e.target.type === 'file') armLoad(); }, true);
    doc.addEventListener('pm:source', function () {
      if (now() - armedAt > ARM_MAX) return; armedAt = -1e9;
      var t0 = now();
      (function go() { if (!busyOn() || now() - t0 > 10000) play('drop'); else setTimeout(go, 100); })();   /* das Ereignis kommt, solange die Ladeanzeige noch steht: der Klang wartet, bis sie weg ist */
    });

    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', watchToasts); else watchToasts();
    API.play = play;
    API.state = function () { return { now: now(), userTs: userTs, repeatTs: repeatTs, lastPlay: lastPlay, pending: !!oc, busy: busyOn() }; };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.SfxWire = API;
})(typeof window !== 'undefined' ? window : globalThis);
