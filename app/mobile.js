/* Handy-Bedienung (Stufe B im IPHONE-PLAN.md): Startmodus, Blatt per Wischen, Zwei-Finger-Zoom im Bild.
   Läuft nur auf schmalen Touch-Bildschirmen (max. 600 px) oder in der iPhone-Hülle; am Desktop passiert nichts.
   Die Web-App wird nicht umgebaut: es werden nur vorhandene Hebel benutzt (DotLab.lab, DotLab.view, Wheel-Ereignis der Bühne). */
(function () {
  'use strict';
  var native = !!window.DotLabNative;
  var narrow = window.matchMedia('(max-width: 600px)');
  if (!native && !narrow.matches) return;

  function ready(cb) {
    var t0 = Date.now();
    (function poll() {
      if (window.DotLab && window.DotLab.lab && window.DotLab.view) return cb(window.DotLab);
      if (Date.now() - t0 < 30000) setTimeout(poll, 100);
    })();
  }

  function setSheet(open) {
    document.body.classList.toggle('sheet-open', open);
    var hd = document.getElementById('sheetHandle');
    if (hd) hd.setAttribute('aria-expanded', String(open));
  }

  /* Blatt: nach oben wischen öffnet, nach unten schließt; ein Tipp schaltet wie bisher um */
  function swipeSheet() {
    var hd = document.getElementById('sheetHandle');
    if (!hd) return;
    var y0 = null, moved = false;
    hd.addEventListener('pointerdown', function (e) { y0 = e.clientY; moved = false; try { hd.setPointerCapture(e.pointerId); } catch (x) { /* ok */ } });
    hd.addEventListener('pointerup', function (e) {
      if (y0 === null) return;
      var dy = e.clientY - y0; y0 = null;
      if (Math.abs(dy) > 24) { moved = true; setSheet(dy < 0); }
    });
    hd.addEventListener('pointercancel', function () { y0 = null; });
    hd.addEventListener('click', function (e) { if (moved) { moved = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  }

  /* Zwei Finger im Bild: Zoom um die Mitte und Verschieben. Ein Finger bleibt Verschieben (vorhandene Bühnenlogik). */
  function pinch(D) {
    var stage = document.getElementById('stage');
    if (!stage) return;
    var pts = new Map(), pinching = false, last = null, own = false;
    function endAppDrag() { own = true; stage.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true })); own = false; }   /* laufendes Ein-Finger-Verschieben der Bühne beenden */
    function mid() { var a = Array.from(pts.values()); return { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2, d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1 }; }
    function wheel(x, y, dy) { stage.dispatchEvent(new WheelEvent('wheel', { clientX: x, clientY: y, deltaY: dy, bubbles: true, cancelable: true })); }
    stage.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'touch' || e.target.closest('.stage-ui')) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) {
        pinching = true; last = mid();
        endAppDrag();
        e.stopImmediatePropagation();
      } else if (pinching) e.stopImmediatePropagation();
    }, true);
    stage.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'touch') return;
      if (!pts.has(e.pointerId)) {   /* zweiter Finger, dessen pointerdown die Bühne nicht erreicht hat */
        if (pts.size !== 1 || e.target.closest('.stage-ui')) return;
        pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); pinching = true; last = mid();
        endAppDrag();
        e.stopImmediatePropagation(); return;
      }
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (!pinching || pts.size < 2) return;
      e.stopImmediatePropagation();
      var m = mid(), v = D.view;
      v.x += m.x - last.x; v.y += m.y - last.y; v.fit = false;
      var f = m.d / last.d;
      wheel(m.x, m.y, f === 1 ? 0 : -Math.log(f) / 0.0015);   /* Wheel mit deltaY 0 wendet die verschobene Ansicht an */
      last = m;
    }, true);
    function up(e) {
      if (own) return;
      if (!pts.delete(e.pointerId)) return;
      if (pinching) { e.stopImmediatePropagation(); if (pts.size < 2) { if (pts.size === 0) pinching = false; } }
    }
    stage.addEventListener('pointerup', up, true);
    stage.addEventListener('pointercancel', up, true);
  }

  /* Doppeltippen auf das Bild = einpassen (Safari liefert dblclick bei touch-action: manipulation nicht verlässlich) */
  function doubleTap(D) {
    var stage = document.getElementById('stage'), t0 = 0, x0 = 0, y0 = 0;
    if (!stage) return;
    stage.addEventListener('pointerup', function (e) {
      if (e.pointerType !== 'touch' || e.target.closest('.stage-ui')) return;
      var now = Date.now();
      if (now - t0 < 320 && Math.hypot(e.clientX - x0, e.clientY - y0) < 30) { var fit = document.getElementById('btnFit'); if (fit) fit.click(); t0 = 0; }
      else { t0 = now; x0 = e.clientX; y0 = e.clientY; }
    });
  }

  /* Diagnose: Logo lange drücken zeigt Geräte- und Fehlerdaten; „Teilen“ gibt sie als Textdatei weiter (nur in der iPhone-Hülle) */
  function diagText(D) {
    var o = [];
    try {
      var gl = D.eng.gl, dbg = gl.getExtension('WEBGL_debug_renderer_info'), out = document.getElementById('out'), st = document.getElementById('stage'), r = function (el) { if (!el) return null; var b = el.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(Math.round); };
      o.push('Gerät: ' + navigator.userAgent, 'Fenster: ' + innerWidth + 'x' + innerHeight + ' @' + devicePixelRatio, 'Sicherer Kontext: ' + window.isSecureContext,
        'WebGL: ' + gl.getParameter(gl.VERSION) + ' | ' + (dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)),
        'maxTex: ' + gl.getParameter(gl.MAX_TEXTURE_SIZE) + ', Float-Ziele: ' + D.eng.floatOK + ', Quelle: ' + (D.eng.srcSize || []).join('x') + ' (' + (D.S && D.S.src && D.S.src.kind) + ')',
        'Modus: ' + (D.lab && D.lab.mode) + ', Bühne: ' + JSON.stringify(r(st)) + ', Canvas: ' + JSON.stringify(r(out)) + ' (' + (out && out.width) + 'x' + (out && out.height) + ')', '');
    } catch (e) { o.push('Diagnose-Fehler: ' + e, ''); }
    try { o.push(window.DotLog ? DotLog.text() : '(kein Fehlerprotokoll)'); } catch (e) { o.push('Protokoll nicht lesbar'); }
    return o.join('\n');
  }
  function diagOpen(D) {
    if (document.getElementById('mDiag')) return;
    var box = document.createElement('div'); box.id = 'mDiag'; box.className = 'm-diag'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Diagnose');
    var ta = document.createElement('textarea'); ta.readOnly = true; ta.value = diagText(D);
    var row = document.createElement('div'); row.className = 'm-diag-btns';
    function b(txt, fn) { var x = document.createElement('button'); x.type = 'button'; x.className = 'btn'; x.textContent = txt; x.onclick = fn; row.appendChild(x); return x; }
    if (native && window.chrome && window.chrome.webview) b('Teilen', function () {
      var bytes = new TextEncoder().encode(ta.value), s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
      window.chrome.webview.postMessage({ id: 900000 + Math.floor(Math.random() * 1000), cmd: 'save', name: 'dotlab-diagnose.txt', b64: btoa(s) });
    });
    b('Protokoll leeren', function () { try { DotLog.clear(); } catch (e) { /* ok */ } ta.value = diagText(D); });
    b('Schließen', function () { box.remove(); });
    box.appendChild(ta); box.appendChild(row); document.body.appendChild(box);
  }
  function diagInit(D) {
    var logo = document.querySelector('.title'), tm = 0;
    if (!logo) return;
    logo.addEventListener('pointerdown', function () { clearTimeout(tm); tm = setTimeout(function () { diagOpen(D); }, 700); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (k) { logo.addEventListener(k, function () { clearTimeout(tm); }); });
    window.DotLabDiag = function () { diagOpen(D); };
  }

  ready(function (D) {
    swipeSheet(); pinch(D); doubleTap(D); diagInit(D);
    if (!native) return;
    /* Start: Einfach-Modus; das Labor gibt es auf dem iPhone nicht */
    try { if (D.lab.mode !== 'easy') D.lab.applyMode('easy'); } catch (e) { /* bleibt im Studio */ }
    if (narrow.matches) setSheet(true);
    /* Labor-Weg abschneiden, falls ein Befehl es doch öffnen will */
    var orig = D.lab.setMode;
    D.lab.setMode = function (m, ev) { return orig.call(D.lab, m === 'lab' ? 'studio' : m, ev); };
  });
})();
