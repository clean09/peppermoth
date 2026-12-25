/* Freigabe R4: Faehigkeiten der Grafikkarte und des Browsers, einmal zentral abgefragt.
   - query(gl): Renderer, Texturgroesse, Erweiterungen, Genauigkeit; describe(...) macht daraus den Text fuer "Systeminfo kopieren".
   - parseTest(): Test-Schalter, nur aktiv mit ?gputest=... in der Adresse oder dem localStorage-Schluessel peppermoth.gputest
     (maxtex:2048, nofloat, nolinear, noblend, lose:3000 = Kontextverlust nach 3 s). Im Normalbetrieb ohne Wirkung.
   - clampSize(w, h, max): Groesse auf die Texturgrenze begrenzen, Seitenverhaeltnis bleibt.
   - lossPolicy(zeiten, jetzt): was nach einem Kontextverlust geschieht (neu laden oder Meldung mit "Neu laden").
   - versionAtLeast(a, b): Versionsvergleich "120.0.2210.91" >= "111.0.1661.41" (gleiche Logik wie in der Exe). */
(function (root, factory) {
  var g = root || {}; if (typeof module === 'object' && module.exports) module.exports = factory(g); else root.DotGpuCaps = factory(g);
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  var MIN_CHROMIUM = 111;   /* color-mix() und :has() in den Stylesheets (Chromium 111, WebView2 111.0.1661.41); Aenderungen an Desktop/Platform.cs mitziehen */

  function parseTest(search, stored) {
    var raw = '', m = /[?&]gputest=([^&#]*)/.exec(search || '');
    if (m) { try { raw = decodeURIComponent(m[1]); } catch (e) { raw = m[1]; } } else if (stored) raw = String(stored);
    var sw = { active: false, maxtex: 0, nofloat: false, nolinear: false, noblend: false, lose: 0 };
    String(raw).split(',').forEach(function (t) {
      t = t.trim(); if (!t) return;
      var kv = t.split(':'), k = kv[0], v = +kv[1];
      if (k === 'maxtex' && v >= 256) { sw.maxtex = Math.floor(v); sw.active = true; }
      else if (k === 'nofloat') { sw.nofloat = true; sw.active = true; }
      else if (k === 'nolinear') { sw.nolinear = true; sw.active = true; }
      else if (k === 'noblend') { sw.noblend = true; sw.active = true; }
      else if (k === 'lose' && v >= 0) { sw.lose = Math.floor(v) || 1; sw.active = true; }
    });
    return sw;
  }

  /* legt die Test-Schalter ueber eine echte Grafik-Umgebung (nur Instanz, nicht global) */
  function patch(gl, sw) {
    if (!sw || !sw.active) return gl;
    var ge = gl.getExtension.bind(gl), gp = gl.getParameter.bind(gl);
    gl.getExtension = function (n) {
      if (sw.nofloat && (n === 'EXT_color_buffer_float' || n === 'EXT_color_buffer_half_float')) return null;
      if (sw.nolinear && n === 'OES_texture_float_linear') return null;
      if (sw.noblend && n === 'EXT_float_blend') return null;
      return ge(n);
    };
    gl.getParameter = function (p) { var v = gp(p); return sw.maxtex && p === gl.MAX_TEXTURE_SIZE ? Math.min(sw.maxtex, v) : v; };
    return gl;
  }

  function clampSize(w, h, max) {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); max = Math.max(1, Math.floor(max || 0));
    var m = Math.max(w, h); if (!max || m <= max) return { w: w, h: h, k: 1, clamped: false };
    var k = max / m; return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)), k: k, clamped: true };
  }

  /* Kontextverlust: bis zu 3 automatische Neuladungen je 2 Minuten; danach Meldung mit Knopf (kein Neuladen in Dauerschleife) */
  function lossPolicy(times, now, opt) {
    opt = opt || {}; var win = opt.windowMs || 120000, max = opt.max || 3;
    var recent = (times || []).filter(function (t) { return now - t < win; });
    return recent.length < max ? 'reload' : 'ask';
  }

  function versionAtLeast(a, b) {
    var pa = String(a || '').split('.').map(function (x) { return parseInt(x, 10) || 0; }), pb = String(b || '').split('.').map(function (x) { return parseInt(x, 10) || 0; });
    for (var i = 0; i < Math.max(pa.length, pb.length, 4); i++) { var x = pa[i] || 0, y = pb[i] || 0; if (x !== y) return x > y; }
    return true;
  }
  function chromiumMajor(ua) { var m = /Chrome\/(\d+)/.exec(ua || ''); return m ? +m[1] : 0; }

  var EXTS = ['EXT_color_buffer_float', 'EXT_color_buffer_half_float', 'OES_texture_float_linear', 'EXT_float_blend', 'KHR_parallel_shader_compile', 'WEBGL_lose_context'];
  function query(gl) {
    var c = { webgl2: !!gl, renderer: '', vendor: '', maxTex: 0, maxDraw: 0, units: 0, maxUniformVec: 0, highp: false, ext: [], software: false };
    if (!gl) return c;
    try {
      var d = gl.getExtension('WEBGL_debug_renderer_info');
      c.renderer = String(d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
      c.vendor = String(d ? gl.getParameter(d.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR));
      c.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE); c.maxDraw = gl.getParameter(gl.MAX_DRAW_BUFFERS); c.units = gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS);
      c.maxUniformVec = gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_VECTORS);
      var pf = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT); c.highp = !!(pf && pf.precision > 0);
      EXTS.forEach(function (n) { if (gl.getExtension(n)) c.ext.push(n); });
      c.software = /swiftshader|basic render|llvmpipe|software/i.test(c.renderer);
    } catch (e) { /* ignore */ }
    return c;
  }

  function describe(i) {
    i = i || {}; var g = i.gpu || {}, L = [];
    L.push('Peppermoth ' + (i.version || '?') + (i.host ? ' (' + i.host + ')' : ''));
    if (i.windows) L.push('Windows: ' + i.windows);
    if (i.webview) L.push('WebView2: ' + i.webview);
    L.push('Browser: ' + (i.ua || ''));
    L.push('Grafik: ' + (g.renderer || 'kein WebGL2') + (g.software ? ' (Software-Darstellung)' : ''));
    if (g.webgl2) {
      L.push('MAX_TEXTURE_SIZE: ' + g.maxTex + ', MAX_DRAW_BUFFERS: ' + g.maxDraw + ', Textureinheiten: ' + g.units + ', highp im Fragment-Shader: ' + (g.highp ? 'ja' : 'nein'));
      L.push('Erweiterungen: ' + (g.ext.length ? g.ext.join(', ') : 'keine'));
    }
    L.push('Skalierung: ' + (i.dpr || 1) + ' (Fenster ' + (i.win || '') + ', Bildschirm ' + (i.screen || '') + ')');
    L.push('Sprache: ' + (i.lang || '') + (i.uiLang ? ' (Oberflaeche ' + i.uiLang + ')' : ''));
    if (i.errors) L.push('Shader-Fehler: ' + i.errors);
    return L.join('\n');
  }

  /* ---------- nur im Browser: Meldung ohne WebGL2, Systeminfo, Kontextverlust ---------- */
  function tr(s, v) {
    var o = s; try { o = root.I18n && root.I18n.t ? root.I18n.t(s) : s; } catch (e) { o = s; }
    return v ? String(o).replace(/\{(\w+)\}/g, function (a, k) { return Object.prototype.hasOwnProperty.call(v, k) ? v[k] : a; }) : o;
  }
  function bridge() { try { return root.chrome && root.chrome.webview ? root.chrome.webview : null; } catch (e) { return null; } }
  var seq = 0;
  function ask(cmd, extra, ms) {
    return new Promise(function (res) {
      var b = bridge(); if (!b) { res(null); return; }
      var id = 'pmgc' + (++seq), done = false, t = setTimeout(function () { fin(null); }, ms || 3000);
      function fin(m) { if (done) return; done = true; clearTimeout(t); try { b.removeEventListener('message', on); } catch (e) { /* ignore */ } res(m); }
      function on(e) { var m = e.data; if (m && m.id === id) fin(m); }
      try { b.addEventListener('message', on); var o = { id: id, cmd: cmd }; for (var k in (extra || {})) o[k] = extra[k]; b.postMessage(o); } catch (e) { fin(null); }
    });
  }
  function hostLog(text) { try { var b = bridge(); if (b) b.postMessage({ cmd: 'log', text: String(text).slice(0, 1500) }); } catch (e) { /* ignore */ } }

  /* Systeminfo als Text (rein lokal, nichts wird gesendet); eng = die Engine (fuer Erweiterungen), darf fehlen */
  function sysinfo(eng) {
    var g = (eng && eng.caps) || null;
    if (!g) { try { g = query(document.createElement('canvas').getContext('webgl2')); } catch (e) { g = query(null); } }
    return ask('sysinfo').then(function (h) {
      var v = ''; try { v = root.PMUpdate && root.PMUpdate.version ? String(root.PMUpdate.version()) : ''; } catch (e) { /* ignore */ }
      var se = eng && eng.shaderErrors ? Object.keys(eng.shaderErrors).join(', ') : '';
      return describe({ version: (h && h.version) || v, host: h ? 'Exe' : 'Browser', windows: h && h.windows, webview: h && h.webview, ua: navigator.userAgent, gpu: g, dpr: root.devicePixelRatio, win: root.innerWidth + 'x' + root.innerHeight, screen: screen.width + 'x' + screen.height, lang: navigator.language, uiLang: root.I18n && root.I18n.lang ? String(root.I18n.lang) : '', errors: se });
    });
  }
  function legacyCopy(text) {
    try { var a = document.createElement('textarea'); a.value = text; a.style.cssText = 'position:fixed;left:-9999px;top:0'; document.body.appendChild(a); a.select(); var ok = document.execCommand('copy'); a.remove(); return !!ok; } catch (e) { return false; }
  }
  function copyText(text) {
    try { if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacyCopy(text); }); } catch (e) { /* ignore */ }
    return Promise.resolve(legacyCopy(text));
  }

  /* Kein WebGL2: ruhige, zweisprachige Meldung statt leerem Fenster; die Exe erfaehrt es (Protokoll, kein ewiges Startbild) */
  function showNoWebgl(detail) {
    try { if (root.PMSplash) root.PMSplash.fail(); } catch (e) { /* ignore */ }
    hostLog('Kein WebGL2: ' + detail); ask('gpuFail', { text: String(detail || '').slice(0, 300) }, 1500);
    var d = document, css = function (el, s) { el.style.cssText = s; return el; };
    try {
      d.body.innerHTML = '';
      var wrap = css(d.createElement('div'), 'position:fixed;inset:0;display:flex;align-items:center;padding:6vw;background:#efeae0;color:#141210;font:16px/1.5 "Segoe UI",system-ui,sans-serif;overflow:auto');
      wrap.setAttribute('role', 'alertdialog'); wrap.setAttribute('aria-labelledby', 'pmGpuT');
      var box = css(d.createElement('div'), 'max-width:600px');
      var eb = css(d.createElement('p'), 'margin:0 0 14px;font:700 12px/1 Consolas,monospace;letter-spacing:.12em;text-transform:uppercase;color:#ac220c'); eb.textContent = 'Peppermoth';
      var h = css(d.createElement('h1'), 'margin:0 0 16px;font:700 clamp(26px,5vw,42px)/1.05 "Peppermoth Display","Segoe UI",system-ui,sans-serif;letter-spacing:-.03em'); h.id = 'pmGpuT'; h.textContent = tr('Die Grafik steht nicht zur Verfügung');
      var p = css(d.createElement('p'), 'margin:0 0 12px;color:#3a352e'); p.textContent = tr('Peppermoth zeichnet mit WebGL2. Dein Rechner stellt es gerade nicht bereit.');
      var ul = css(d.createElement('ul'), 'margin:0 0 20px;padding-left:20px;color:#3a352e');
      [tr('Aktualisiere den Grafiktreiber (Windows Update oder die Seite des Herstellers).'), tr('Prüfe, ob die Hardwarebeschleunigung in Windows nicht abgeschaltet ist. In einer virtuellen Maschine oder per Remote-Desktop fehlt WebGL2 oft.'), tr('Starte Peppermoth danach neu.')].forEach(function (t) { var li = d.createElement('li'); li.textContent = t; li.style.margin = '0 0 6px'; ul.appendChild(li); });
      var det = css(d.createElement('p'), 'margin:0 0 22px;font:12px/1.4 Consolas,monospace;color:#5a544b'); det.textContent = tr('Technische Angabe: {m}', { m: detail || '-' });
      var row = css(d.createElement('div'), 'display:flex;gap:12px;flex-wrap:wrap');
      var bs = 'min-height:44px;padding:0 20px;font:700 13px/1 Consolas,monospace;border:1px solid #141210;cursor:pointer;';
      var b1 = css(d.createElement('button'), bs + 'background:#141210;color:#efeae0'); b1.type = 'button'; b1.textContent = tr('Neu laden'); b1.onclick = function () { location.reload(); };
      var b2 = css(d.createElement('button'), bs + 'background:none;color:#141210'); b2.type = 'button'; b2.textContent = tr('Systeminfo kopieren');
      b2.onclick = function () { sysinfo(null).then(copyText).then(function (ok) { b2.textContent = ok ? tr('Kopiert') : tr('Kopieren nicht möglich'); }); };
      row.appendChild(b1); row.appendChild(b2); [eb, h, p, ul, det, row].forEach(function (x) { box.appendChild(x); }); wrap.appendChild(box); d.body.appendChild(wrap);
      try { b1.focus(); } catch (e) { /* ignore */ }
    } catch (e) { /* ignore */ }
  }

  /* Kontextverlust (Treiber-Neustart, Ruhezustand): einige Male automatisch neu laden, danach Meldung mit Knopf statt Dauerschleife */
  var LOSS_KEY = 'peppermoth.ctxloss';
  function noteLoss(now) {
    var h = []; try { h = JSON.parse(sessionStorage.getItem(LOSS_KEY) || '[]'); } catch (e) { /* ignore */ }
    h = h.filter(function (t) { return now - t < 600000; });
    var verdict = lossPolicy(h, now); h.push(now);
    try { sessionStorage.setItem(LOSS_KEY, JSON.stringify(h)); } catch (e) { /* ignore */ }
    return verdict;
  }
  function showLoss() {
    var d = document; if (d.getElementById('pmLossBar')) return;
    var bar = d.createElement('div'); bar.id = 'pmLossBar'; bar.setAttribute('role', 'alert');
    bar.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:2147483000;display:flex;gap:14px;align-items:center;flex-wrap:wrap;padding:14px 20px;background:#141210;color:#efeae0;font:14px/1.4 "Segoe UI",system-ui,sans-serif';
    var t = d.createElement('span'); t.textContent = tr('Die Grafikkarte wurde mehrfach zurückgesetzt. Deine Arbeit ist gesichert. Lade Peppermoth neu, wenn das Bild fehlt.');
    var b = d.createElement('button'); b.type = 'button'; b.textContent = tr('Neu laden'); b.style.cssText = 'min-height:40px;padding:0 18px;font:700 13px Consolas,monospace;border:1px solid #efeae0;background:#efeae0;color:#141210;cursor:pointer'; b.onclick = function () { location.reload(); };
    bar.appendChild(t); bar.appendChild(b); d.body.appendChild(bar);
  }

  return { MIN_CHROMIUM: MIN_CHROMIUM, parseTest: parseTest, patch: patch, clampSize: clampSize, lossPolicy: lossPolicy, versionAtLeast: versionAtLeast, chromiumMajor: chromiumMajor, query: query, describe: describe, sysinfo: sysinfo, copyText: copyText, showNoWebgl: showNoWebgl, noteLoss: noteLoss, showLoss: showLoss, hostLog: hostLog };
});
