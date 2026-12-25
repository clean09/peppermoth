(function () {
  'use strict';
  var KEY = 'dotlab.log', MAX = 50, busy = false, buf = null;
  function load() {
    try { var a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  function save() {
    try {
      for (var n = buf.length; ; ) {
        try { localStorage.setItem(KEY, JSON.stringify(buf)); return; }
        catch (e) { if (n <= 1) { buf = []; try { localStorage.removeItem(KEY); } catch (e2) {} return; } n = Math.floor(n / 2); buf = buf.slice(-n); }
      }
    } catch (e) {}
  }
  function str(v, lim) {
    var s;
    try {
      if (v instanceof Error) s = (v.name + ': ' + v.message) + (v.stack ? '\n' + v.stack : '');
      else if (typeof v === 'string') s = v;
      else if (v === undefined) s = 'undefined';
      else s = JSON.stringify(v);
      if (s === undefined) s = String(v);
    } catch (e) { try { s = String(v); } catch (e2) { s = '[unlesbar]'; } }
    return s.length > lim ? s.slice(0, lim) + ' …' : s;
  }
  function add(kind, msg, detail) {
    if (busy) return; busy = true;
    try {
      if (!buf) buf = load();
      buf.push({ t: new Date().toISOString(), kind: String(kind), msg: str(msg, 1000), detail: detail === undefined ? undefined : str(detail, 4000) });
      if (buf.length > MAX) buf = buf.slice(-MAX);
      save();
    } catch (e) {} finally { busy = false; }
  }
  function list() { try { buf = load(); return buf.slice(); } catch (e) { return []; } }
  function text() {
    /* i18n-done: der Text des Fehlerprotokolls ist fuer den Entwickler gedacht und bleibt Deutsch (wie die Konsolenmeldungen) */
    var l = list(), out = ['Peppermoth-Fehlerprotokoll', 'UserAgent: ' + (typeof navigator !== 'undefined' ? navigator.userAgent : '?'), 'Einträge: ' + l.length, ''];
    l.forEach(function (e) { out.push('[' + e.t + '] ' + e.kind + ': ' + e.msg); if (e.detail) out.push(e.detail); out.push(''); });
    return out.join('\n');
  }
  function clear() { buf = []; try { localStorage.removeItem(KEY); } catch (e) {} }
  window.DotLog = { add: add, list: list, text: text, clear: clear };
  window.addEventListener('error', function (ev) {
    var where = (ev.filename || '') + ':' + (ev.lineno || 0) + ':' + (ev.colno || 0);
    add('error', ev.message || (ev.error && ev.error.message) || 'Fehler', where + (ev.error && ev.error.stack ? '\n' + ev.error.stack : ''));
  });
  window.addEventListener('unhandledrejection', function (ev) {
    var r = ev.reason;
    add('promise', r instanceof Error ? r.name + ': ' + r.message : r, r instanceof Error ? r.stack : undefined);
  });
  /* Freigabe R1: Rueckfallebene. Ein Fehler darf nie eine leere Seite hinterlassen.
     - Startet die Oberflaeche nicht (window.DotLab fehlt kurz nach dem Laden): eine ruhige Meldung mit "Neu laden" und "Ohne gesicherten Stand starten"
       (der Autosave wird nicht geloescht, sondern unter dotlab.state.v2.backup abgelegt; er koennte selbst der Grund sein).
     - Laeuft sie schon: ein Fehler ausserhalb der behandelten Wege zeigt hoechstens alle 60 s einen kurzen Hinweis; die Arbeit steht im Autosave. */
  function tr(s) { try { return window.I18n && window.I18n.t ? window.I18n.t(s) : s; } catch (e) { return s; } }
  var fatalShown = false, lastNote = 0;
  function started() { return !!window.DotLab; }
  function showFatal() {
    if (fatalShown || started() || !document.body) return;
    fatalShown = true;
    try { if (window.PMSplash) window.PMSplash.fail(); } catch (e) {}   /* Freigabe R3: das Startbild weicht der Meldung */
    try {
      var wrap = document.createElement('div'), css = function (el, s) { el.style.cssText = s; return el; };
      wrap.setAttribute('role', 'alertdialog'); wrap.setAttribute('aria-labelledby', 'pmFatalT'); wrap.setAttribute('aria-describedby', 'pmFatalD');
      css(wrap, 'position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:flex-start;padding:6vw;background:#efeae0;color:#141210;font:16px/1.5 "Segoe UI",system-ui,sans-serif;overflow:auto');
      var box = css(document.createElement('div'), 'max-width:560px');
      var eb = css(document.createElement('p'), 'margin:0 0 14px;font:700 12px/1 "Peppermoth Mono",Consolas,monospace;letter-spacing:.12em;text-transform:uppercase;color:#ac220c');
      eb.textContent = 'Peppermoth';
      var h = css(document.createElement('h1'), 'margin:0 0 16px;font:700 clamp(28px,6vw,48px)/1 "Peppermoth Display","Segoe UI",system-ui,sans-serif;letter-spacing:-.04em;text-transform:uppercase');
      h.id = 'pmFatalT'; h.textContent = tr('Peppermoth konnte nicht starten');
      var p = css(document.createElement('p'), 'margin:0 0 22px;color:#5a544b');
      p.id = 'pmFatalD'; p.textContent = tr('Dein letzter Stand ist gesichert. Lade die Seite neu. Hilft das nicht, starte ohne den gesicherten Stand; er bleibt als Sicherung erhalten.');
      var row = css(document.createElement('div'), 'display:flex;gap:12px;flex-wrap:wrap');
      var bs = 'min-height:44px;padding:0 20px;font:700 13px/1 "Peppermoth Mono",Consolas,monospace;border:1px solid #141210;cursor:pointer;';
      var b1 = css(document.createElement('button'), bs + 'background:#141210;color:#efeae0'); b1.type = 'button'; b1.textContent = tr('Neu laden');
      b1.onclick = function () { location.reload(); };
      var b2 = css(document.createElement('button'), bs + 'background:none;color:#141210'); b2.type = 'button'; b2.textContent = tr('Ohne gesicherten Stand starten');
      b2.onclick = function () {
        try { var v = localStorage.getItem('dotlab.state.v2'); if (v != null) { localStorage.setItem('dotlab.state.v2.backup', v); localStorage.removeItem('dotlab.state.v2'); } } catch (e) {}
        location.reload();
      };
      row.append(b1, b2); box.append(eb, h, p, row); wrap.append(box); document.body.append(wrap);
      try { b1.focus(); } catch (e) {}
    } catch (e) {}
  }
  function noteRuntime() {
    var now = Date.now();
    if (now - lastNote < 60000 || !started() || !window.DotLab.toast) return;
    lastNote = now;
    try { window.DotLab.toast(tr('Etwas ist schiefgegangen. Deine Arbeit ist im Autosave gesichert; Details stehen im Fehlerprotokoll (Datei, Einstellungen).'), true); } catch (e) {}
  }
  window.addEventListener('error', function (ev) {
    var m = String((ev && ev.message) || '');
    if (/ResizeObserver|^Script error\.?$/.test(m) || (ev && !ev.error && !ev.filename)) return;   /* harmlose Browsermeldungen, fremde Skripte */
    if (started()) noteRuntime(); else setTimeout(showFatal, 4000);
  });
  window.addEventListener('unhandledrejection', function () { if (started()) noteRuntime(); });
  window.addEventListener('load', function () { setTimeout(showFatal, 4000); });

  try {
    var orig = console.error;
    console.error = function () {
      try {
        var a = Array.prototype.slice.call(arguments), st;
        a.forEach(function (x) { if (!st && x instanceof Error && x.stack) st = x.stack; });
        add('console', a.map(function (x) { return x instanceof Error ? x.name + ': ' + x.message : str(x, 1000); }).join(' '), st);
      } catch (e) {}
      return orig.apply(console, arguments);
    };
  } catch (e) {}
})();
