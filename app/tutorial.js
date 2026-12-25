'use strict';
/* Peppermoth - Stufe 16 T: Tutorial mit der Motte als stummem Zeiger (global: PMTutorial).
   Die Motte fliegt zum jeweiligen Bedienelement und sitzt daneben; der Erklaertext steht sachlich in einem eigenen Feld (kein Sprechtext, kein "Ich").
   Je Schritt: Ziel mit dezentem Rahmen, der Rest leicht abgedunkelt (die Abdunklung faengt keine Klicks ab, das Ziel bleibt bedienbar),
   Textfeld mit Titel, Zaehler, "Zurueck", "Weiter", "Ueberspringen"; letzter Schritt "Fertig". Manche Schritte laufen weiter, wenn die Sache wirklich getan wird.
   Start: einmal ein dezentes Angebot beim allerersten Start (localStorage peppermoth.tutorial.seen), danach nur auf Wunsch:
   Hilfe, Befehlspalette ("Tutorial starten"), Einstellungen ("Ueber Peppermoth"). Esc beendet. Nur transform/opacity bewegen sich;
   bei prefers-reduced-motion oder Einstellung peppermoth.motion gibt es keinen Flug (die Motte erscheint am Ziel).
   API: PMTutorial = { start(), stop(), isRunning(), steps() }. Teil 1 ist rein (Node-Test tests/tutorial.test.js), Teil 2 braucht den Browser. */
(function (root) {
  var doc = root.document;
  if (typeof require === 'function' && !root.I18n) require('./i18n.js');   /* Node-Tests */
  function tr(s, v) { return root.I18n.t(s, v); }
  /* Wort mit Zusammenhang ("Weiter" heisst sonst "Resume"): Schluessel 'Text@Tutorial' in lang/en-g6.js, sonst die allgemeine Uebersetzung */
  function trc(s) { var d = (root.PMLang && root.PMLang.en) || {}, k = s + '@Tutorial'; return root.I18n.lang !== 'de' && Object.prototype.hasOwnProperty.call(d, k) ? d[k] : tr(s); }
  /* i18n-done: die Texte unten bleiben Deutsch (Quelle), tr() uebersetzt beim Aufbau */

  /* ---------- Teil 1: rein ---------- */
  var KEY_SEEN = 'peppermoth.tutorial.seen';
  /* Schritte. sel: Selektoren des Ziels; mode 'union' = Rahmen um alle sichtbaren Treffer, sonst der erste sichtbare.
     only 'narrow' = nur in der Handy-Ansicht, wide = nur breit; prep oeffnet den Weg (nur Browser); advance = Ereignis, das den Schritt von selbst weiterschaltet. */
  var STEPS = [
    { id: 'open', sel: ['#btnOpen'], title: 'Bild öffnen', text: 'Mit „Öffnen“ lädt ein Bild oder Video. Genauso geht es, die Datei ins Fenster zu ziehen.' },
    { id: 'views', sel: ['#modeSw'], title: 'Drei Ansichten', text: 'Einfach zeigt nur das Nötigste, Studio alle Regler, Labor verbindet Bausteine frei als Knoten. Umschalten mit Umschalt+Tab.' },
    { id: 'sheet', sel: ['#sheetHandle'], only: 'narrow', title: 'Einstellungen', text: 'Hier klappt das Blatt mit Stil, Reglern und Bausteinen auf.' },
    { id: 'style', sel: ['#colL .cl-list[role="radiogroup"]', '.panel[data-panel="style"] .modes'], wide: true, prep: 'style', title: 'Stil wählen', text: 'Links steht jede Stilart als Zeile, „Original“ ganz oben. Ein Klick darauf, und das Bild ändert sich sofort.', textNarrow: 'Jede Kachel ist ein Grundstil. Ein Klick darauf, und das Bild ändert sich sofort.', advance: { ev: 'click', within: '#colL .cl-item, .panel[data-panel="style"] .mode' } },
    { id: 'slider', sel: ['.panel[data-panel="style"] .row.sld', '.panel[data-panel="style"] .row[data-path]'], wide: true, prep: 'style', title: 'Regler', text: 'Ziehen oder anklicken, das Bild folgt sofort. Mit Enter lässt sich die Zahl direkt eintippen.', advance: { ev: 'input change pointerdown', within: '.panel[data-panel="style"] .row.sld' } },
    { id: 'add', sel: ['.stackbar .btn.primary', '#colL .cl-add'], wide: true, prep: 'studio', title: 'Baustein hinzufügen', text: '„+ Baustein“ in der Liste „Bausteine“ erweitert die Kette um Effekte und weitere Schritte. Jeder Baustein ist ein eigener Schritt; seine Regler stehen rechts.', textNarrow: '„+ Baustein“ erweitert die Kette um Effekte und weitere Schritte. Jeder Baustein ist ein eigener Schritt, der sich einzeln einstellen lässt.' },
    { id: 'undo', sel: ['#btnUndo', '#btnRedo', '#btnHist'], mode: 'union', title: 'Rückgängig und Verlauf', text: 'Strg+Z nimmt den letzten Schritt zurück, Strg+Y holt ihn wieder. Der Verlauf zeigt alle Stände als Bildstreifen.' },
    { id: 'export', sel: ['#btnExport'], title: 'Exportieren', text: 'Speichert das Bild mit den Einstellungen der Karte „Ausgabe“. Dort stehen auch Vektor, Text, Video, GIF und Stapel.' },
    { id: 'help', sel: ['#btnMore', '#btnHelp'], title: 'Hilfe und Einstellungen', text: 'Unter „Mehr“ liegen Zufall, Varianten, Hell oder Dunkel, Einstellungen und die Hilfe mit allen Tastenkürzeln. Die Befehlspalette (Strg+K) findet alles andere.', textNarrow: 'Die Hilfe erklärt alles noch einmal und listet die Tastenkürzel. Einstellungen und die Befehlspalette (Strg+K) liegen gleich daneben.' }
  ];
  /* Welche Schritte laufen, gegeben Breite (narrow) und eine Pruefung, ob das Ziel da ist (has(step)) */
  function plan(steps, o) {
    o = o || {}; var out = [];
    steps.forEach(function (s) {
      if (s.only === 'narrow' && !o.narrow) return;
      if (s.wide && o.narrow) return;
      if (o.has && !o.has(s)) return;
      out.push(s);
    });
    return out;
  }
  /* naechster nicht uebersprungener Index ab "from" in Richtung dir (+1/-1); -1 oder list.length = Ende */
  function nextIdx(list, skipped, from, dir) {
    var i = from + dir; while (i >= 0 && i < list.length && skipped[i]) i += dir; return i;
  }
  /* Zaehler [n, gesamt] ueber alle nicht uebersprungenen Schritte */
  function counter(list, skipped, i) {
    var n = 0, tot = 0; for (var k = 0; k < list.length; k++) { if (skipped[k]) continue; tot++; if (k <= i) n++; } return [n, tot];
  }
  /* Angebot beim ersten Start: nur wenn nie gesehen, nicht im Wallpaper-Betrieb, nicht waehrend der Einleitung, kein Fenster offen */
  function offerWanted(o) { return !!o && !o.seen && !o.wp && !!o.ready && !o.dialogOpen && !o.running; }
  /* Flugdauer in ms; 0 ohne Flug (reduzierte Bewegung) */
  function flightMs(dist, reduce) { if (reduce) return 0; return Math.round(Math.min(1150, Math.max(560, 520 + dist * 0.7))); }
  function hit(a, b, pad) { pad = pad || 0; return a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y; }
  function inside(r, vp, m) { return r.x >= m && r.y >= m && r.x + r.w <= vp.w - m && r.y + r.h <= vp.h - m; }
  function clampX(x, w, vp, m) { return Math.min(Math.max(x, m), vp.w - w - m); }
  /* Flaeche, auf der sich Rechteck r mit den Rechtecken der Liste ueberschneidet (Summe) */
  function overlapSum(r, list) {
    var s = 0; if (!list) return 0;
    for (var i = 0; i < list.length; i++) {
      var b = list[i], w = Math.min(r.x + r.w, b.x + b.w) - Math.max(r.x, b.x), h = Math.min(r.y + r.h, b.y + b.h) - Math.max(r.y, b.y);
      if (w > 0 && h > 0) s += w * h;
    }
    return s;
  }
  /* Platz der Motte am Ziel t (Rahmen): ueber, unter, links, rechts anliegend oder an einer Ecke sitzend; nicht auf dem Textfeld (avoid).
     texts (optional): Rechtecke von Beschriftungen und Symbolen der Oberflaeche. Gewaehlt wird der Platz, der davon am wenigsten verdeckt;
     bei Gleichstand der naechste an der Ecke/Aussenkante des Ziels (Reihenfolge der Kandidaten). */
  function placeMoth(t, mw, mh, vp, avoid, texts) {
    var g = 2, m = 6, cx = t.w > 170 ? t.x + 20 : t.x + (t.w - mw) / 2, cy = t.h > 120 ? t.y + 12 : t.y + (t.h - mh) / 2;
    var cyc = Math.min(Math.max(cy, m), vp.h - mh - m), right = t.x + t.w, bottom = t.y + t.h;
    var c = [
      { x: clampX(cx, mw, vp, m), y: t.y - mh - g }, { x: clampX(cx, mw, vp, m), y: bottom + g },
      { x: t.x - mw - g, y: cyc }, { x: right + g, y: cyc },
      { x: t.x + 10, y: t.y + 10 }
    ];
    if (texts) {   /* Ecken und Aussenkanten: die Motte sitzt halb auf dem Rahmen, ueber dem Rand statt auf der Beschriftung */
      c = c.slice(0, 4).concat([
        { x: clampX(right - mw * 0.55, mw, vp, m), y: t.y - mh * 0.62 }, { x: clampX(right - mw * 0.45, mw, vp, m), y: bottom - mh * 0.38 },
        { x: clampX(t.x - mw * 0.45, mw, vp, m), y: t.y - mh * 0.62 }, { x: clampX(t.x - mw * 0.55, mw, vp, m), y: bottom - mh * 0.38 },
        { x: clampX(right - mw, mw, vp, m), y: t.y - mh - g }, { x: clampX(right - mw, mw, vp, m), y: bottom + g },
        { x: clampX(t.x, mw, vp, m), y: t.y - mh - g }, { x: clampX(t.x, mw, vp, m), y: bottom + g },
        { x: right + g, y: Math.min(Math.max(t.y, m), vp.h - mh - m) }, { x: right + g, y: Math.min(Math.max(bottom - mh, m), vp.h - mh - m) },
        { x: t.x - mw - g, y: Math.min(Math.max(t.y, m), vp.h - mh - m) }, { x: t.x - mw - g, y: Math.min(Math.max(bottom - mh, m), vp.h - mh - m) },
        { x: t.x + 10, y: t.y + 10 }
      ]);
    }
    var best = null, bs = 0;
    for (var i = 0; i < c.length; i++) {
      var r = { x: c[i].x, y: c[i].y, w: mw, h: mh };
      if (!inside(r, vp, m - 1)) continue;
      if (avoid && avoid.some(function (a) { return hit(r, a, 2); })) continue;
      if (!texts) return { x: Math.round(r.x), y: Math.round(r.y) };
      var sc = overlapSum(r, texts) + i * 6;   /* Reihenfolge als leichter Vorzug */
      if (best === null || sc < bs) { best = r; bs = sc; }
    }
    if (best) return { x: Math.round(best.x), y: Math.round(best.y) };
    return { x: Math.round(t.x + 10), y: Math.round(t.y + 10) };
  }
  /* Platz des Textfelds (Breite cw, Hoehe ch): ueberdeckt das Ziel nie. Handy: unten angedockt, oben wenn das Ziel unten liegt */
  function placeCard(t, cw, ch, vp, narrow, moth) {
    var m = narrow ? 16 : 14, p = { x: t.x - 10, y: t.y - 10, w: t.w + 20, h: t.h + 20 };
    if (narrow) {
      var bottom = { x: m, y: vp.h - ch - m, w: cw, h: ch }, top = { x: m, y: m, w: cw, h: ch };
      var low = t.y + t.h / 2 > vp.h * 0.5, first = low ? top : bottom, second = low ? bottom : top;
      var pick = !hit(first, p) ? first : !hit(second, p) ? second : first;
      return { x: Math.round(pick.x), y: Math.round(pick.y) };
    }
    var tall = t.h > 200, gap = 16, cands = [];
    var below = { x: clampX(t.x, cw, vp, m), y: t.y + t.h + gap }, above = { x: clampX(t.x, cw, vp, m), y: t.y - ch - gap };
    var cyy = Math.min(Math.max(t.y + t.h / 2 - ch / 2, m), vp.h - ch - m);
    var right = { x: t.x + t.w + gap, y: cyy }, left = { x: t.x - cw - gap, y: cyy };
    cands = tall ? [right, left, below, above] : [below, above, right, left];
    if (moth) {   /* sitzt die Motte unter oder ueber dem Ziel, rutscht das Textfeld hinter sie */
      cands = cands.concat([{ x: below.x, y: Math.max(below.y, moth.y + moth.h + 10) }, { x: above.x, y: Math.min(above.y, moth.y - ch - 10) }]);
    }
    cands.push({ x: vp.w - cw - m, y: vp.h - ch - m }, { x: m, y: vp.h - ch - m }, { x: vp.w - cw - m, y: m }, { x: m, y: m });
    for (var i = 0; i < cands.length; i++) {
      var r = { x: cands[i].x, y: cands[i].y, w: cw, h: ch };
      if (inside(r, vp, m - 1) && !hit(r, p) && !(moth && hit(r, moth, 4))) return { x: Math.round(r.x), y: Math.round(r.y) };
    }
    for (i = 0; i < cands.length; i++) {
      r = { x: cands[i].x, y: cands[i].y, w: cw, h: ch };
      if (inside(r, vp, m - 1) && !hit(r, p)) return { x: Math.round(r.x), y: Math.round(r.y) };
    }
    return { x: Math.round(vp.w - cw - m), y: Math.round(vp.h - ch - m) };
  }
  function ease(u) { return u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }
  /* Punkt auf der leicht geschwungenen Bahn p0 -> p2 (quadratische Kurve, Kontrollpunkt seitlich versetzt und etwas nach oben gehoben) */
  function curvePoint(p0, p2, e, bend) {
    var dx = p2.x - p0.x, dy = p2.y - p0.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
    var cx = (p0.x + p2.x) / 2 + (-dy / d) * d * 0.2 * bend, cy = (p0.y + p2.y) / 2 + (dx / d) * d * 0.2 * bend - d * 0.06, u = 1 - e;
    return { x: u * u * p0.x + 2 * u * e * cx + e * e * p2.x, y: u * u * p0.y + 2 * u * e * cy + e * e * p2.y };
  }

  var CORE = {
    KEY_SEEN: KEY_SEEN, STEPS: STEPS, plan: plan, nextIdx: nextIdx, counter: counter, offerWanted: offerWanted, flightMs: flightMs,
    placeMoth: placeMoth, placeCard: placeCard, hit: hit, ease: ease, curvePoint: curvePoint
  };
  var API = { start: function () { return false; }, stop: function () { return false; }, isRunning: function () { return false; }, steps: function () { return STEPS.map(function (s) { return { id: s.id, title: tr(s.title), text: tr(s.text) }; }); }, _core: CORE };

  /* ---------- Teil 2: Browser ---------- */
  if (doc && root.localStorage !== undefined) {
    var ls = null; try { ls = root.localStorage; } catch (e) { ls = null; }
    var lsGet = function (k) { try { return ls ? ls.getItem(k) : null; } catch (e) { return null; } };
    var lsSet = function (k, v) { try { if (ls) ls.setItem(k, v); } catch (e) { /* ignore */ } };
    var wp = /[?&]wp=1/.test(root.location.search);
    var $ = function (id) { return doc.getElementById(id); };
    function el(tag, cls, text) { var n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
    function vp() { return { w: doc.documentElement.clientWidth || root.innerWidth, h: root.innerHeight }; }
    function reduce() { try { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } }
    function narrow() { var h = $('sheetHandle'); if (!h) return false; var r = h.getBoundingClientRect(); return r.width > 2 && r.height > 2; }
    function dialogOpen() { var l = doc.querySelectorAll('dialog[open], .co-root, .dp-box'); for (var i = 0; i < l.length; i++) { var r = l[i].getBoundingClientRect(); if (r.width > 2 && r.height > 2 && root.getComputedStyle(l[i]).visibility !== 'hidden') return true; } return false; }
    function typing(t) { return !!(t && t.closest && t.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="slider"]')); }
    function sound() { try { if (root.Sfx && root.Sfx.play) root.Sfx.play('moth'); } catch (e) { /* ignore */ } }

    var R = null;   /* laufender Zustand */

    /* ----- Ziele finden ----- */
    function laidOut(e) {
      if (!e || e.closest('[inert]')) return false;
      var r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false;
      var cs = root.getComputedStyle(e); return cs.visibility !== 'hidden' && cs.display !== 'none';
    }
    function onScreen(e) { var r = e.getBoundingClientRect(), v = vp(); return r.bottom > 0 && r.right > 0 && r.top < v.h && r.left < v.w; }
    function firstOf(sel, needScreen) {
      var l = doc.querySelectorAll(sel);
      for (var i = 0; i < l.length; i++) if (laidOut(l[i]) && (!needScreen || onScreen(l[i]))) return l[i];
      return null;
    }
    function resolve(step, prep) {
      if (prep && step.prep) prepare(step.prep);
      var els = [], i;
      for (i = 0; i < step.sel.length; i++) { var e = firstOf(step.sel[i], !prep); if (e) { els.push(e); if (step.mode !== 'union') break; } }
      if (!els.length) return null;
      if (prep) { try { els[0].scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e2) { /* ignore */ } }
      var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      els.forEach(function (n) { var r = n.getBoundingClientRect(); x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom); });
      var v = vp(); if (x1 <= 0 || y1 <= 0 || x0 >= v.w || y0 >= v.h) return null;
      var pad = 6, x = Math.max(2, x0 - pad), y = Math.max(2, y0 - pad), w = Math.min(v.w - 2, x1 + pad) - x, h = Math.min(v.h - 2, y1 + pad) - y;
      return { els: els, rect: { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) } };
    }
    /* den Weg zum Ziel oeffnen: Studio-Ansicht, Karte "Stil" aufgeklappt */
    function prepare(kind) {
      var st = doc.querySelector('#modeSw [data-mode="studio"]');
      if (st && st.getAttribute('aria-pressed') !== 'true') st.click();
      if (kind === 'style') {
        var card = doc.querySelector('.scard[data-card="style"]');
        if (card && card.getAttribute('data-open') !== 'true') { var h = card.querySelector('.sc-t'); if (h) h.click(); }
      }
    }

    /* ----- Aufbau ----- */
    function build() {
      var rt = el('div', 'pmt'); rt.id = 'pmTutorial';
      var hole = el('div', 'pmt-hole'); hole.setAttribute('aria-hidden', 'true'); hole.hidden = true;
      ['tl', 'tr', 'bl', 'br'].forEach(function (c) { hole.append(el('i', 'pmt-c ' + c)); });
      var moth = el('div', 'pmt-moth'); moth.setAttribute('aria-hidden', 'true');
      var inn = el('div', 'pmt-moth-in'), wing = el('div', 'pmt-wing');
      if (root.DotBrand && root.DotBrand.markSvg) wing.innerHTML = root.DotBrand.markSvg(80).replace('<svg ', '<svg style="display:block;width:100%;height:auto" ');
      inn.append(wing); moth.append(inn);
      var card = el('section', 'pmt-card'); card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', tr('Tutorial')); card.tabIndex = -1;
      var head = el('div', 'pmt-head'), count = el('p', 'pmt-count'), bar = el('div', 'pmt-bar'), fill = el('i'); bar.append(fill); head.append(count, bar);
      var body = el('div', 'pmt-body'); body.setAttribute('aria-live', 'polite'); body.setAttribute('aria-atomic', 'true');
      var title = el('h2', 'pmt-title'), text = el('p', 'pmt-text'); body.append(title, text);
      var foot = el('div', 'pmt-foot');
      var skip = el('button', 'pmt-skip', tr('Überspringen')); skip.type = 'button';
      var back = el('button', 'btn pmt-back'); back.type = 'button'; back.append(el('span', '', tr('Zurück')));
      var next = el('button', 'btn primary pmt-next'); next.type = 'button'; next.append(el('span', '', trc('Weiter')));
      foot.append(skip, back, next);
      card.append(head, body, foot);
      rt.append(hole, moth, card);
      doc.body.append(rt);
      return { rt: rt, hole: hole, moth: moth, inn: inn, wing: wing, card: card, count: count, fill: fill, title: title, text: text, skip: skip, back: back, next: next, head: head, foot: foot };
    }
    function restart(n, cls) { n.classList.remove(cls); void n.offsetWidth; n.classList.add(cls); }

    /* ----- Motte ----- */
    function mothSize() { return narrow() ? 46 : 62; }
    function setMoth(x, y, rot, bob) {
      var M = R.M; M.x = x; M.y = y;
      R.u.moth.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
      R.u.inn.style.transform = 'translateY(' + (bob || 0).toFixed(2) + 'px) rotate(' + (rot || 0).toFixed(2) + 'deg)';
    }
    function mothTo(dest, opt) {
      opt = opt || {}; var M = R.M, u = R.u;
      var mw = mothSize(); M.w = mw; M.h = Math.round(mw * 0.762); u.moth.style.setProperty('--mw', mw + 'px');
      M.dest = dest;
      if (M.raf && M.flying) { return; }   /* laufender Flug folgt dem neuen Ziel von selbst */
      var d0 = M.vis ? Math.hypot(dest.x - M.x, dest.y - M.y) : 1e9;
      if (reduce() || d0 < 1.5) {
        cancelAnimationFrame(M.raf); M.raf = 0; M.flying = false;
        u.moth.classList.remove('fly'); u.moth.classList.add('on'); M.vis = true; setMoth(dest.x, dest.y, 0, 0);
        if (opt.sound) sound();
        return;
      }
      var v = vp(), p0 = M.vis ? { x: M.x, y: M.y } : { x: v.w + 70, y: Math.max(20, v.h * 0.12) };
      var dist = Math.hypot(dest.x - p0.x, dest.y - p0.y), glide = !!opt.glide;
      var dur = glide ? 260 : CORE.flightMs(dist, false), bend = (R.bend = -(R.bend || 1)), t0 = 0, prev = { x: p0.x, y: p0.y }, rot = 0;
      M.flying = true; u.moth.classList.add('on'); M.vis = true; u.moth.classList.remove('land', 'twitch');
      if (!glide) { u.moth.classList.add('fly'); if (opt.sound) sound(); }
      function frame(now) {
        if (!R) return;
        if (!t0) t0 = now;
        var k = Math.min(1, (now - t0) / dur), e = ease(k), p = CORE.curvePoint(p0, M.dest, e, bend);
        var vx = p.x - prev.x; prev = p;
        rot += (Math.max(-16, Math.min(16, vx * 2.2)) - rot) * 0.18;
        var bobv = glide ? 0 : Math.sin(k * Math.PI * 7) * 2.4 * Math.sin(k * Math.PI);
        if (k >= 1) {
          M.flying = false; M.raf = 0; setMoth(M.dest.x, M.dest.y, 0, 0); u.moth.classList.remove('fly');
          if (!glide) restart(u.moth, 'land');
          return;
        }
        setMoth(p.x, p.y, rot, bobv); M.raf = requestAnimationFrame(frame);
      }
      M.raf = requestAnimationFrame(frame);
    }
    function twitchLoop() {
      clearTimeout(R.twT);
      R.twT = setTimeout(function () {
        if (!R) return;
        if (!reduce() && !R.M.flying && !R.paused) restart(R.u.moth, 'twitch');
        twitchLoop();
      }, 4200 + Math.round(Math.random() * 3200));
    }

    /* ----- Anzeige ----- */
    /* Rechtecke sichtbarer Beschriftungen und Symbole im Fenster (ohne das Tutorial selbst); die Motte soll sie moeglichst nicht verdecken */
    function textRects() {
      var out = [], v = vp(), n = 0;
      try {
        var w = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT, null), rg = doc.createRange(), node;
        while ((node = w.nextNode()) && n < 4000) {
          n++; var p = node.parentElement; if (!p || !node.nodeValue || !node.nodeValue.trim() || /^(SCRIPT|STYLE|NOSCRIPT|OPTION|TEXTAREA)$/.test(p.tagName)) continue;
          if (R && R.u && R.u.rt.contains(p)) continue;
          rg.selectNodeContents(node); var rs = rg.getClientRects();
          for (var i = 0; i < rs.length; i++) { var b = rs[i]; if (b.width > 1 && b.height > 1 && b.right > 0 && b.bottom > 0 && b.left < v.w && b.top < v.h) out.push({ x: b.left, y: b.top, w: b.width, h: b.height }); }
        }
        var ic = doc.querySelectorAll('svg, img'); 
        for (var k = 0; k < ic.length && k < 600; k++) { if (R && R.u && R.u.rt.contains(ic[k])) continue; var q = ic[k].getBoundingClientRect(); if (q.width > 4 && q.height > 4 && q.width < 120 && q.right > 0 && q.bottom > 0 && q.left < v.w && q.top < v.h) out.push({ x: q.left, y: q.top, w: q.width, h: q.height }); }
      } catch (e) { /* ohne Beschriftungs-Rechtecke: einfache Wahl */ }
      return out.length ? out : null;
    }
    function layout(rect, cardRect) {
      var u = R.u, v = vp(), nr = narrow(); R.narrow = nr;
      var cw = nr ? v.w - 32 : 320; u.card.style.width = cw + 'px';
      var ch = u.card.offsetHeight, mw = mothSize(), mh = Math.round(mw * 0.762);
      var tx = textRects().map(function (q) { return { x: q.x - 12, y: q.y - 10, w: q.w + 24, h: q.h + 20 }; });   /* Freigabe R3: Luft um Texte, damit kein Fluegel die Schrift beruehrt (375 px, "Bibliothek") */
      var mp = CORE.placeMoth(rect, mw, mh, v, [], tx), cp = CORE.placeCard(rect, cw, ch, v, nr, { x: mp.x, y: mp.y, w: mw, h: mh });
      if (CORE.hit({ x: mp.x, y: mp.y, w: mw, h: mh }, { x: cp.x, y: cp.y, w: cw, h: ch }, 2)) mp = CORE.placeMoth(rect, mw, mh, v, [{ x: cp.x, y: cp.y, w: cw, h: ch }], tx);
      if (nr) {   /* Handy: streift die Motte noch Schrift, ein Stueck nach oben ruecken (Luecke zwischen zwei Zeilen), solange sie im Bild bleibt */
        var raw = tx.map(function (q) { return { x: q.x + 12, y: q.y + 10, w: q.w - 24, h: q.h - 20 }; }), touches = function (y) { var r = { x: mp.x, y: y, w: mw, h: mh }; return raw.some(function (q) { return CORE.hit(r, q, -2); }); };
        if (touches(mp.y)) for (var dy = 1; dy <= 16; dy += 1) { if (mp.y - dy >= 2 && !touches(mp.y - dy) && !CORE.hit({ x: mp.x, y: mp.y - dy, w: mw, h: mh }, { x: cp.x, y: cp.y, w: cw, h: ch }, 2)) { mp = { x: mp.x, y: mp.y - dy }; break; } }
      }
      u.card.style.left = cp.x + 'px'; u.card.style.top = cp.y + 'px';
      return { card: { x: cp.x, y: cp.y, w: cw, h: ch }, moth: mp };
    }
    function paintHole(rect) {
      var h = R.u.hole; h.hidden = false;
      h.style.left = rect.x + 'px'; h.style.top = rect.y + 'px'; h.style.width = rect.w + 'px'; h.style.height = rect.h + 'px';
    }
    function setCounter() {
      var c = CORE.counter(R.list, R.skipped, R.i), u = R.u;
      u.count.textContent = c[0] + ' / ' + c[1]; u.count.setAttribute('aria-label', tr('Schritt {n} von {total}', { n: c[0], total: c[1] }));
      u.fill.style.transform = 'scaleX(' + (c[1] ? c[0] / c[1] : 1) + ')';
      var last = CORE.nextIdx(R.list, R.skipped, R.i, 1) >= R.list.length;
      u.next.firstChild.textContent = last ? trc('Fertig') : trc('Weiter');
      u.back.disabled = CORE.nextIdx(R.list, R.skipped, R.i, -1) < 0;
    }
    function showStep(i, dir) {
      var my = ++R.token, step = R.list[i]; R.i = i; R.dir = dir || 1;
      R.u.rt.classList.remove('offer');
      var tries = 0;
      (function attempt() {
        if (!R || my !== R.token) return;
        var res = resolve(step, tries === 0 || tries === 3);
        if (!res && tries < 6) { tries++; R.t1 = setTimeout(attempt, 90); return; }
        if (!res) {
          R.skipped[i] = true;
          var j = CORE.nextIdx(R.list, R.skipped, i, R.dir);
          if (j >= 0 && j < R.list.length) showStep(j, R.dir);
          else { var k = CORE.nextIdx(R.list, R.skipped, i, -R.dir); if (k >= 0 && k < R.list.length && R.dir > 0) showStep(k, -1); else stop(); }
          return;
        }
        R.res = res; R.advanced = false;
        var u = R.u, nr = narrow();
        u.title.textContent = tr(step.title); u.text.textContent = tr(nr && step.textNarrow ? step.textNarrow : step.text);
        u.card.classList.remove('is-offer'); u.foot.classList.remove('is-offer');
        u.skip.hidden = false; u.back.hidden = false; setCounter(); u.head.hidden = false;
        restart(u.card, 'in'); restart(u.hole, 'in');
        paintHole(res.rect);
        var L = layout(res.rect); R.lay = L; R.key = key(res.rect);
        mothTo(L.moth, { sound: true });
        if (!R.paused) { try { u.next.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
      })();
    }
    function key(r) { return r.x + ',' + r.y + ',' + r.w + ',' + r.h + ',' + vp().w + ',' + vp().h; }
    function go(dir) {
      if (!R || R.offerMode) return;
      var j = CORE.nextIdx(R.list, R.skipped, R.i, dir);
      if (j < 0) return;
      if (j >= R.list.length) { stop(); return; }
      showStep(j, dir);
    }
    /* Ziel verfolgen (Fenstergroesse, Scrollen, Umbau der Oberflaeche), offene Fenster abwarten */
    function tick() {
      if (!R || R.offerMode) return;
      var paused = dialogOpen();
      if (paused !== R.paused) { R.paused = paused; R.u.rt.classList.toggle('pmt-pause', paused); }
      if (paused || R.M.flying) return;
      var step = R.list[R.i], res = resolve(step, false);
      if (!res) { R.miss = (R.miss || 0) + 1; if (R.miss >= 4) { R.miss = 0; R.skipped[R.i] = true; var j = CORE.nextIdx(R.list, R.skipped, R.i, R.dir); if (j >= 0 && j < R.list.length) showStep(j, R.dir); else stop(); } return; }
      R.miss = 0;
      var k = key(res.rect); if (k === R.key) return;
      R.key = k; R.res = res; paintHole(res.rect);
      var L = layout(res.rect); R.lay = L; mothTo(L.moth, { glide: true });
    }
    function onEvent(e) {
      if (!R || R.offerMode || R.advanced) return;
      var st = R.list[R.i]; if (!st || !st.advance) return;
      if (st.advance.ev.split(' ').indexOf(e.type) < 0) return;
      var t = e.target; if (!(t && t.closest && t.closest(st.advance.within))) return;
      R.advanced = true; var my = R.token;
      clearTimeout(R.advT); R.advT = setTimeout(function () { if (R && my === R.token) go(1); }, 900);
    }
    function onKey(e) {
      if (!R) return;
      if (e.key === 'Escape') { if (dialogOpen() || e.defaultPrevented) return; e.preventDefault(); e.stopPropagation(); stop(); return; }
      if (R.offerMode || dialogOpen() || e.ctrlKey || e.metaKey || e.altKey) return;
      var t = e.target, onCard = t && t.closest && t.closest('.pmt-card');
      if (e.key === 'ArrowRight' && !typing(t)) { e.preventDefault(); go(1); }
      else if (e.key === 'ArrowLeft' && !typing(t)) { e.preventDefault(); go(-1); }
      else if (e.key === 'Enter' && (t === doc.body || (onCard && t.tagName !== 'BUTTON'))) { e.preventDefault(); go(1); }
    }

    /* ----- Angebot beim ersten Start ----- */
    function showOffer() {
      var u = R.u; R.offerMode = true; u.rt.classList.add('offer');
      u.title.textContent = tr('Kurze Führung?');
      u.text.textContent = tr('Die Motte zeigt die wichtigsten Stellen von Peppermoth, in wenigen Schritten. Mit Esc endet sie jederzeit.');
      u.head.hidden = true; u.hole.hidden = true;
      u.skip.textContent = tr('Nicht jetzt'); u.skip.hidden = false; u.back.hidden = true;
      u.next.firstChild.textContent = tr('Tutorial starten'); u.next.disabled = false;
      restart(u.card, 'in');
      var v = vp(), nr = narrow(), cw = nr ? v.w - 32 : 340; u.card.style.width = cw + 'px';
      var ch = u.card.offsetHeight, x = nr ? 16 : 24, y = v.h - ch - (nr ? 16 : 24);
      u.card.style.left = x + 'px'; u.card.style.top = y + 'px';
      var mw = mothSize(), mh = Math.round(mw * 0.762);
      var mp = { x: x + 18, y: y - mh - 2 };
      if (mp.y < 6) mp = { x: x + 18, y: y + 14 };
      R.lay = { card: { x: x, y: y, w: cw, h: ch }, moth: mp };
      mothTo(mp, { sound: true });
    }
    function skipOrDismiss() { stop(); }

    /* ----- Start und Ende ----- */
    function mount(offer) {
      var u = build();
      R = { u: u, list: [], skipped: {}, i: 0, dir: 1, token: 0, M: { x: 0, y: 0, w: 48, h: 37, vis: false, flying: false, raf: 0, dest: null }, back: doc.activeElement, paused: false, offerMode: !!offer, miss: 0 };
      u.skip.onclick = function () { stop(); };
      u.back.onclick = function () { go(-1); };
      u.next.onclick = function () { if (R.offerMode) { R.offerMode = false; begin(); } else go(1); };
      doc.addEventListener('keydown', onKey, true);
      'click input change pointerdown'.split(' ').forEach(function (n) { doc.addEventListener(n, onEvent, true); });
      root.addEventListener('resize', tick);
      R.tk = setInterval(tick, 180);
      twitchLoop();
    }
    function begin() {
      var u = R.u; u.rt.classList.remove('offer'); u.next.disabled = false; u.skip.textContent = tr('Überspringen');
      var nr = narrow();
      R.list = CORE.plan(STEPS, { narrow: nr, has: function (s) { return s.prep ? !!doc.querySelector(s.sel[0]) || s.prep === 'style' : !!resolve(s, false); } });
      R.skipped = {}; if (!R.list.length) { stop(); return; }
      showStep(0, 1);
    }
    function start() {
      if (R) { if (R.offerMode) { R.offerMode = false; begin(); } return true; }
      lsSet(KEY_SEEN, '1');
      mount(false); begin();
      return !!R;
    }
    function stop() {
      if (!R) return false;
      var r = R; R = null;
      clearInterval(r.tk); clearTimeout(r.twT); clearTimeout(r.t1); clearTimeout(r.advT); cancelAnimationFrame(r.M.raf);
      doc.removeEventListener('keydown', onKey, true);
      'click input change pointerdown'.split(' ').forEach(function (n) { doc.removeEventListener(n, onEvent, true); });
      root.removeEventListener('resize', tick);
      lsSet(KEY_SEEN, '1');
      var from = r.u.card.contains(doc.activeElement);
      r.u.rt.remove();
      if (from && r.back && r.back.isConnected && r.back.focus) { try { r.back.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
      return true;
    }
    function offer() {
      if (R) return;
      lsSet(KEY_SEEN, '1');
      mount(true); showOffer();
    }
    /* erster Start: warten, bis die Einleitung vorbei ist (body.ready) und kein Fenster offen ist */
    function maybeOffer() {
      if (wp) return;
      var n = 0;
      (function poll() {
        if (lsGet(KEY_SEEN) === '1') return;
        var ready = doc.body.classList.contains('ready');
        if (CORE.offerWanted({ seen: false, wp: wp, ready: ready, dialogOpen: dialogOpen(), running: !!R })) { setTimeout(function () { if (!R && lsGet(KEY_SEEN) !== '1' && !dialogOpen()) offer(); else if (!R && lsGet(KEY_SEEN) !== '1') { setTimeout(poll, 800); } }, 900); return; }
        if (++n < 60) setTimeout(poll, 500);
      })();
    }
    var wire = function () { maybeOffer(); };
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', wire); else wire();

    API.start = start; API.stop = stop; API.isRunning = function () { return !!R; };
    API.seen = function () { return lsGet(KEY_SEEN) === '1'; };
    API.resetSeen = function () { try { ls && ls.removeItem(KEY_SEEN); } catch (e) { /* ignore */ } };
    API.state = function () { return R ? { i: R.i, offer: !!R.offerMode, count: CORE.counter(R.list, R.skipped, R.i), id: R.list[R.i] && R.list[R.i].id, paused: R.paused, flying: R.M.flying, moth: { x: R.M.x, y: R.M.y, w: R.M.w, h: R.M.h }, dest: R.M.dest, lay: R.lay, hole: R.res && R.res.rect } : null; };
    root.PMTutorial = API;
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.PMTutorial = root.PMTutorial || API;
})(typeof window !== 'undefined' ? window : globalThis);
