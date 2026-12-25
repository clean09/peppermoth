'use strict';
/* Peppermoth - Stufe 15 C1: Einstellungsseite (global: DotSettings). Ein Dialog (natives <dialog>, modal: Esc schliesst, der Fokus bleibt im Dialog,
   er kehrt zum Ausloeser zurueck). Oeffnen: Eintrag "Einstellungen" im Kopf unter "Mehr", Strg+Komma, Befehlspalette (DotSettings.open()).
   Alles wirkt sofort (ausser der Sprache: sie laedt nach einem kurzen Hinweis neu) und wird in localStorage gemerkt. Es gibt nur Eintraege, die wirklich greifen.
   Vorhandene Schluessel der Module werden weiterverwendet, nichts wird doppelt gespeichert:
     Sprache      peppermoth.lang          (i18n.js; fehlt = Wie System)
     Thema        dotlab.theme             (app.js; fehlt = Wie System)
     Groesse      dotlab.uiscale           (uiscale.js)
     Akzent       dotlab.uiaccent          (uiaccent.js; '0' = Signalrot)
     Klaenge      peppermoth.sfx.on, peppermoth.sfx.vol (sfx.js)
     Hinweise     dotlab.stage.start       (stage.js: Startansicht ohne Bild gesehen)
   Neu: peppermoth.motion ('reduce' = immer reduzieren), peppermoth.sfx.export ('0' = kein Klang beim Export), peppermoth.startview (easy | studio | lab),
        peppermoth.restore ('0' = beim Start nicht den letzten Stand laden).
   Fruehe Schritte beim Laden dieser Datei (sie steht vor app.js): Bewegung reduzieren (matchMedia umhuellen, Medienregeln umschalten), feste Startansicht
   (dotlab.mode vorbelegen), Autosave verwerfen, wenn "letzten Stand laden" aus ist. Einstellungen gehoeren nie in den Projektzustand S.
   Teil 1 ist rein (Node-Test tests/settings.test.js), Teil 2 braucht den Browser. */
(function (root) {
  var doc = root.document;
  if (typeof require === 'function' && !root.I18n) require('./i18n.js');   /* Node-Tests */
  function tr(s, v) { return root.I18n.t(s, v); }
  /* i18n-done: die Texte unten bleiben Deutsch (Quelle), tr() uebersetzt beim Aufbau des Dialogs */

  /* ---------- Teil 1: rein ---------- */
  var K = {
    lang: 'peppermoth.lang', theme: 'dotlab.theme', uiscale: 'dotlab.uiscale', accent: 'dotlab.uiaccent',
    motion: 'peppermoth.motion', sfxOn: 'peppermoth.sfx.on', sfxVol: 'peppermoth.sfx.vol', sfxExport: 'peppermoth.sfx.export',
    startview: 'peppermoth.startview', restore: 'peppermoth.restore', hints: 'dotlab.stage.start',
    mode: 'dotlab.mode', autosave: 'dotlab.state.v2', langswitch: 'peppermoth.langswitch', tutorial: 'peppermoth.tutorial.seen', updStartup: 'peppermoth.update.startup'
  };
  var DEFAULT_VOL = 0.35, SCALES = [90, 100, 125, 150], STARTS = ['easy', 'studio', 'lab', 'last'];
  function normLang(v) { return v === 'de' || v === 'en' ? v : 'system'; }
  function normTheme(v) { return v === 'dark' || v === 'light' ? v : 'system'; }
  function normStart(v) { return v === 'easy' || v === 'studio' || v === 'lab' ? v : 'last'; }
  function normMotion(v) { return v === 'reduce' ? 'reduce' : 'system'; }
  function normScale(v) { var n = Math.round(+v); return SCALES.indexOf(n) >= 0 ? n : 100; }
  function normVol(v) { var n = parseFloat(v); return isFinite(n) ? Math.min(1, Math.max(0, n)) : DEFAULT_VOL; }
  /* get(key) liefert den gespeicherten Text oder null; o.reducedDefault: Klaenge sind ohne gespeicherte Wahl bei prefers-reduced-motion aus (wie sfx.js) */
  function read(get, o) {
    o = o || {};
    var on = get(K.sfxOn);
    return {
      lang: normLang(get(K.lang)), theme: normTheme(get(K.theme)), uiscale: normScale(get(K.uiscale)),
      accent: get(K.accent) === '0' ? 'red' : 'image', motion: normMotion(get(K.motion)),
      sfx: on === '1' ? true : on === '0' ? false : !o.reducedDefault, vol: normVol(get(K.sfxVol)), sfxExport: get(K.sfxExport) !== '0',
      startview: normStart(get(K.startview)), restore: get(K.restore) !== '0', hintsSeen: get(K.hints) === '1'
    };
  }
  /* Alle Schluessel, die "auf Standard" loescht (das Projekt gehoert nicht dazu) */
  function resetKeys() { return [K.lang, K.theme, K.uiscale, K.accent, K.motion, K.sfxOn, K.sfxVol, K.sfxExport, K.startview, K.restore, K.hints, K.tutorial, K.updStartup]; }
  /* Ansicht, die beim Start vorbelegt wird (dotlab.mode), oder null bei "Zuletzt benutzt" */
  function startModeToStore(v) { v = normStart(v); return v === 'last' ? null : v; }
  /* Autosave beim Start verwerfen? Nicht im Wallpaper-Betrieb (er liest den Stand) und nicht nach einem Sprachwechsel (der stellt selbst her) */
  function dropAutosave(o) { return !!o && o.restore === false && !o.wp && !o.langswitch; }
  /* Medienbedingung fuer "Bewegung immer reduzieren": die Regel mit "reduce" gilt immer, die mit "no-preference" nie; alles andere bleibt */
  function motionMediaText(text, forced) {
    text = String(text);
    if (!forced) return text;
    return text.replace(/\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/g, '(min-width: 0px)').replace(/\(\s*prefers-reduced-motion\s*:\s*no-preference\s*\)/g, 'not all');
  }
  function isReduceQuery(q) { return /^\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)\s*$/.test(String(q)); }
  /* Zahlenbeispiel nach Sprache: de 1.234,5 / en 1,234.5 */
  function numberExample(lang) { return lang === 'de' ? '1.234,5' : '1,234.5'; }
  /* Pfeiltasten in einer Auswahlgruppe: neuer Index oder -1 (Taste gehoert nicht dazu) */
  function arrowIndex(i, n, key) {
    if (key === 'ArrowRight' || key === 'ArrowDown') return (i + 1) % n;
    if (key === 'ArrowLeft' || key === 'ArrowUp') return (i - 1 + n) % n;
    if (key === 'Home') return 0;
    if (key === 'End') return n - 1;
    return -1;
  }
  var API = {
    K: K, SCALES: SCALES, STARTS: STARTS, DEFAULT_VOL: DEFAULT_VOL,
    normLang: normLang, normTheme: normTheme, normStart: normStart, normMotion: normMotion, normScale: normScale, normVol: normVol,
    read: read, resetKeys: resetKeys, startModeToStore: startModeToStore, dropAutosave: dropAutosave,
    motionMediaText: motionMediaText, isReduceQuery: isReduceQuery, numberExample: numberExample, arrowIndex: arrowIndex
  };

  /* ---------- Teil 2: Browser ---------- */
  if (doc && root.localStorage !== undefined) {
    var ls = null; try { ls = root.localStorage; } catch (e) { ls = null; }
    var lsGet = function (k) { try { return ls ? ls.getItem(k) : null; } catch (e) { return null; } };
    var lsSet = function (k, v) { try { if (ls) ls.setItem(k, v); } catch (e) { /* ignore */ } };
    var lsDel = function (k) { try { if (ls) ls.removeItem(k); } catch (e) { /* ignore */ } };
    var wp = /[?&]wp=1/.test(root.location.search);
    var sessGet = function (k) { try { return root.sessionStorage.getItem(k); } catch (e) { return null; } };
    var $ = function (id) { return doc.getElementById(id); };
    var realMM = root.matchMedia ? root.matchMedia.bind(root) : null;
    var sysReduced = function () { try { return !!(realMM && realMM('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } };
    var cur = function () { return read(lsGet, { reducedDefault: sysReduced() }); };

    /* ----- früh 1: Bewegung. matchMedia wird umhuellt (alle Module fragen es bei Bedarf), die Medienregeln der Stylesheets werden umgeschaltet ----- */
    var forced = normMotion(lsGet(K.motion)) === 'reduce';
    var wrappers = [];
    function notify() {
      wrappers.forEach(function (w) {
        var ev = { type: 'change', matches: w.get(), media: w.media };
        w.fns.slice().forEach(function (fn) { try { fn.call(w.api, ev); } catch (e) { /* ignore */ } });
      });
    }
    if (realMM) {
      root.matchMedia = function (q) {
        var mql = realMM(q);
        if (!isReduceQuery(q)) return mql;
        var w = { fns: [], media: mql.media, get: function () { return forced || mql.matches; }, api: null, added: false };
        w.api = {
          get matches() { return w.get(); }, media: mql.media, onchange: null,
          addEventListener: function (t, fn) { if (t !== 'change' || typeof fn !== 'function') return; if (w.fns.indexOf(fn) < 0) w.fns.push(fn); if (!w.added) { w.added = true; wrappers.push(w); } },
          removeEventListener: function (t, fn) { var i = w.fns.indexOf(fn); if (i >= 0) w.fns.splice(i, 1); },
          addListener: function (fn) { this.addEventListener('change', fn); }, removeListener: function (fn) { this.removeEventListener('change', fn); },
          dispatchEvent: function () { return true; }
        };
        return w.api;
      };
      try { realMM('(prefers-reduced-motion: reduce)').addEventListener('change', function () { if (!forced) notify(); }); } catch (e) { /* ignore */ }
    }
    var origMedia = new WeakMap();
    function eachMediaRule(rules, fn) {
      for (var i = 0; i < rules.length; i++) {
        var r = rules[i];
        if (r.type === 4) { fn(r); eachMediaRule(r.cssRules, fn); } else if (r.cssRules && r.type !== 3) eachMediaRule(r.cssRules, fn);
      }
    }
    function patchMedia() {
      var sheets = doc.styleSheets;
      for (var s = 0; s < sheets.length; s++) {
        var rules; try { rules = sheets[s].cssRules; } catch (e) { continue; }
        if (!rules) continue;
        eachMediaRule(rules, function (r) {
          var txt = r.media.mediaText, prev = origMedia.get(r);
          if (prev === undefined) { if (!/prefers-reduced-motion/.test(txt)) return; origMedia.set(r, txt); prev = txt; }
          var want = motionMediaText(prev, forced);
          if (txt !== want) { try { r.media.mediaText = want; } catch (e) { /* ignore */ } }
        });
      }
    }
    function applyMotion(v) {
      forced = normMotion(v) === 'reduce';
      if (forced) lsSet(K.motion, 'reduce'); else lsDel(K.motion);
      if (forced) doc.documentElement.dataset.motion = 'reduce'; else delete doc.documentElement.dataset.motion;
      patchMedia(); notify();
    }
    if (forced) { doc.documentElement.dataset.motion = 'reduce'; patchMedia(); }

    /* ----- früh 2: feste Startansicht und Autosave. app.js liest dotlab.mode und dotlab.state.v2 erst nach diesem Skript ----- */
    var langSwitch = sessGet(K.langswitch) === '1';
    (function () {
      var st = cur();
      var m = startModeToStore(st.startview);
      if (m && !wp && !langSwitch) lsSet(K.mode, m);
      if (dropAutosave({ restore: st.restore, wp: wp, langswitch: langSwitch })) lsDel(K.autosave);
    })();

    /* ----- Anwenden einzelner Einstellungen ----- */
    var pendingSystem = false, hooked = false;
    function applyLang(v) {
      v = normLang(v);
      var I = root.I18n; if (!I) return;
      if (v === 'system') {
        var sys = I.detect(null, (root.navigator && (root.navigator.language || (root.navigator.languages && root.navigator.languages[0]))) || '');
        if (sys === I.lang) { lsDel(K.lang); return; }
        if (!hooked) { hooked = true; I.onBeforeSwitch(function () { if (pendingSystem) { pendingSystem = false; lsDel(K.lang); } }); }
        pendingSystem = true; I.set(sys);
      } else I.set(v);
    }
    function sysDark() { try { return !!(realMM && realMM('(prefers-color-scheme: dark)').matches); } catch (e) { return false; } }
    function applyTheme(v) {
      v = normTheme(v);
      var target = v === 'system' ? (sysDark() ? 'dark' : 'light') : v;
      if (doc.documentElement.dataset.theme !== target) {
        var b = $('btnTheme');
        if (b) b.click(); else doc.documentElement.dataset.theme = target;   /* der Knopf im Kopf zeichnet sich und die Titelleiste der Exe neu */
      }
      if (v === 'system') lsDel(K.theme); else lsSet(K.theme, v);
    }
    function colors() { try { return root.DotLab && root.DotLab.S && root.DotLab.S.col ? root.DotLab.S.col.colors : null; } catch (e) { return null; } }
    function applyAccent(v) { if (root.DotUIAccent) root.DotUIAccent.setEnabled(v !== 'red', colors()); }
    function applyScale(p) { if (root.DotUIScale) root.DotUIScale.set(p, true); }
    function applySfx(on) { if (root.Sfx) root.Sfx.setEnabled(!!on); }
    function applyVol(v) { if (root.Sfx) root.Sfx.setVolume(v); }
    function applyExportSound(on) { if (on) lsDel(K.sfxExport); else lsSet(K.sfxExport, '0'); }
    function applyStart(v) { v = normStart(v); if (v === 'last') lsDel(K.startview); else lsSet(K.startview, v); }
    function applyRestore(on) { if (on) lsDel(K.restore); else lsSet(K.restore, '0'); }
    function applyHints() { lsDel(K.hints); }
    function resetAll() {
      applyHints(); applyScale(100); applyAccent('image'); applyTheme('system'); applyMotion('system');
      if (root.Sfx) { root.Sfx.setVolume(DEFAULT_VOL); root.Sfx.setEnabled(!sysReduced()); }
      [K.sfxOn, K.sfxVol, K.sfxExport, K.startview, K.restore, K.accent, K.uiscale, K.tutorial].forEach(lsDel);
      applyLang('system');   /* zuletzt: kann neu laden */
    }

    /* ---------- Dialog ---------- */
    var dlg = null, back = null, byKey = false, ctls = [], noteEl = null, uid = 0;
    function el(tag, cls, text) { var n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
    function coarse() { try { return !!(root.matchMedia && root.matchMedia('(pointer: coarse)').matches); } catch (e) { return false; } }
    function say(msg) { if (noteEl) noteEl.textContent = msg || ''; }

    function row(label, desc, kind) {
      var id = 'ps' + (uid++), r = el('div', 'ps-row'), lab = el('div', 'ps-lab'), nm = el(kind === 'input' ? 'label' : 'span', 'ps-name', label);
      nm.id = id + 'n'; if (kind === 'input') nm.setAttribute('for', id + 'c');
      lab.append(nm); if (desc) { var d = el('span', 'ps-desc', desc); d.id = id + 'd'; lab.append(d); }
      var ctl = el('div', 'ps-ctl'); r.append(lab, ctl);
      return { row: r, ctl: ctl, id: id, nameId: id + 'n', descId: desc ? id + 'd' : null };
    }
    /* Auswahlgruppe (Radio-Gruppe, Pfeiltasten wechseln, ein Tab-Stopp) */
    function seg(sec, label, desc, opts, get, set, hintFor) {
      var R = row(label, desc, 'group'), g = el('div', 'seg ps-seg'), btns = [];
      g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-labelledby', R.nameId); if (R.descId) g.setAttribute('aria-describedby', R.descId);
      opts.forEach(function (o) {
        var b = el('button', '', o[1]); b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.v = String(o[0]); if (o[2]) b.title = o[2];
        btns.push(b); g.append(b);
      });
      function paint() {
        var v = String(get()), any = false;
        btns.forEach(function (b) { var on = b.dataset.v === v; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; if (on) any = true; });
        if (!any && btns[0]) btns[0].tabIndex = 0;
      }
      function pick(i) { var b = btns[i]; if (!b) return; set(b.dataset.v); sync(); b.focus(); }
      g.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b && g.contains(b)) pick(btns.indexOf(b)); });
      g.addEventListener('keydown', function (e) {
        var i = btns.indexOf(doc.activeElement), n = arrowIndex(i < 0 ? 0 : i, btns.length, e.key);
        if (n < 0 || e.ctrlKey || e.altKey || e.metaKey) return;
        e.preventDefault(); pick(n);
      });
      R.ctl.append(g); sec.append(R.row);
      ctls.push({ paint: paint, group: g, btns: btns, row: R.row, hint: hintFor });
      return R;
    }
    function toggle(sec, label, desc, get, set, enabled) {
      var R = row(label, desc, 'input'), c = el('input'); c.type = 'checkbox'; c.setAttribute('role', 'switch'); c.id = R.id + 'c';
      if (R.descId) c.setAttribute('aria-describedby', R.descId);
      c.addEventListener('change', function () { set(c.checked); sync(); });
      R.ctl.append(c); sec.append(R.row);
      ctls.push({ paint: function () { c.checked = !!get(); c.disabled = enabled ? !enabled() : false; R.row.classList.toggle('ps-off', c.disabled); } });
      return c;
    }
    function slider(sec, label, desc, get, set, preview, enabled) {
      var R = row(label, desc, 'input'), wrap = el('div', 'sl'), inp = el('input'), out = el('output', 'ps-out');
      inp.type = 'range'; inp.min = '0'; inp.max = '100'; inp.step = '5'; inp.id = R.id + 'c'; if (R.descId) inp.setAttribute('aria-describedby', R.descId);
      out.setAttribute('for', inp.id);
      function show() { var v = +inp.value; out.textContent = v + ' %'; wrap.style.setProperty('--pf', v / 100); inp.setAttribute('aria-valuetext', v + ' %'); }
      inp.addEventListener('input', function () { show(); set(+inp.value / 100); });
      inp.addEventListener('change', function () { if (preview) preview(); });
      wrap.append(inp); R.ctl.append(wrap, out); sec.append(R.row);
      ctls.push({ paint: function () { inp.value = String(Math.round(get() * 100)); show(); inp.disabled = enabled ? !enabled() : false; R.row.classList.toggle('ps-off', inp.disabled); } });
      return inp;
    }
    function info(sec, label, desc, text) {
      var R = row(label, desc, 'group'), v = el('span', 'ps-val'); R.ctl.append(v); sec.append(R.row);
      ctls.push({ paint: function () { v.textContent = text(); } });
    }
    function action(sec, label, desc, btnText, run, state) {
      var R = row(label, desc, 'group'), b = el('button', 'btn ps-btn', btnText); b.type = 'button'; b.addEventListener('click', run);
      R.ctl.append(b); sec.append(R.row);
      ctls.push({ paint: function () { var s = state ? state() : null; b.disabled = !!(s && s.disabled); if (s && s.text) b.textContent = s.text; else b.textContent = btnText; } });
      return b;
    }
    function lic(sec, name, text) {
      var d = el('div', 'ps-lic'); d.append(el('span', 'ps-name', name), el('span', 'ps-desc', text)); sec.append(d);
    }
    function section(body, title) {
      var s = el('section', 'ps-sec'), h = el('h3', 'ps-h', title); h.id = 'ps' + (uid++) + 's'; s.setAttribute('aria-labelledby', h.id); s.append(h); body.append(s); return s;
    }
    function sync() { ctls.forEach(function (c) { c.paint(); }); }

    var langTimer = 0;
    function build() {
      ctls = [];
      var d = el('dialog', 'pm-set'); d.id = 'pmSettings'; d.setAttribute('aria-labelledby', 'pmSetTitle');
      var head = el('header', 'ps-head'), t = el('h2', 'ps-title', tr('Einstellungen')); t.id = 'pmSetTitle';
      var x = el('button', 'ps-x', tr('Schließen')); x.type = 'button'; x.setAttribute('aria-label', tr('Einstellungen schließen')); x.onclick = close;
      head.append(el('p', 'ps-eyebrow', 'Peppermoth'), t, x);
      var body = el('div', 'ps-body'), s;
      var S = cur;

      s = section(body, tr('Sprache'));
      seg(s, tr('Sprache der Oberfläche'), tr('Beim Wechsel lädt die Seite neu. Bild und Einstellungen bleiben erhalten.'),
        [['de', 'Deutsch'], ['en', 'English'], ['system', tr('Wie System')]],
        function () { return S().lang; },
        function (v) {
          if (v === S().lang) return;
          say(tr('Die Seite lädt gleich neu. Bild und Einstellungen bleiben erhalten.'));
          ctls.forEach(function (c) { if (c.group) c.btns.forEach(function (b) { b.disabled = true; }); });
          clearTimeout(langTimer); langTimer = setTimeout(function () { applyLang(v); }, 900);
        });

      s = section(body, tr('Darstellung'));
      seg(s, tr('Thema'), '', [['light', tr('Hell')], ['dark', tr('Dunkel')], ['system', tr('Wie System')]], function () { return S().theme; }, applyTheme);
      seg(s, tr('Größe der Oberfläche'), tr('Größen über 100 % brauchen ein breites Fenster.'),
        SCALES.map(function (p) { return [p, p + ' %', root.DotUIScale && !root.DotUIScale.fits(p, root.innerWidth) ? tr('Das Fenster ist dafür zu schmal (nötig: {px} px); die Wahl wird gemerkt', { px: Math.ceil(root.DotUIScale.MIN_EFF * p / 100) }) : '']; }),
        function () { return S().uiscale; }, applyScale);
      seg(s, tr('Akzentfarbe'), tr('Die Bedienelemente nehmen den Farbton aus der Palette des Bildes, oder bleiben in Signalrot.'),
        [['image', tr('Folgt dem Bild')], ['red', tr('Signalrot')]], function () { return S().accent; }, applyAccent);
      seg(s, tr('Bewegung'), tr('Weniger Animationen in der Oberfläche. Gilt sofort; nur die Einleitung beim Start folgt erst nach dem Neuladen.'),
        [['system', tr('Wie System')], ['reduce', tr('Immer reduzieren')]], function () { return S().motion; }, applyMotion);

      s = section(body, tr('Klänge'));
      toggle(s, tr('Klänge'), tr('Leise Rückmeldung bei Klicks, Schaltern und Fertigmeldungen.'), function () { return S().sfx; }, applySfx);
      slider(s, tr('Lautstärke'), '', function () { return S().vol; }, applyVol, function () { if (root.Sfx) root.Sfx.play('pick'); }, function () { return S().sfx; });
      toggle(s, tr('Klang beim Export'), tr('Ein Ton, wenn ein Export fertig ist.'), function () { return S().sfxExport; }, applyExportSound, function () { return S().sfx; });

      s = section(body, tr('Arbeiten'));
      seg(s, tr('Startansicht'), tr('Welche Ansicht beim Start offen ist.'),
        [['easy', tr('Einfach')], ['studio', tr('Studio')], ['lab', tr('Labor')], ['last', tr('Zuletzt benutzt')]], function () { return S().startview; }, applyStart);
      info(s, tr('Zahlformat'), tr('Folgt der Sprache.'), function () { return numberExample(root.I18n.lang); });
      toggle(s, tr('Beim Start den letzten Stand laden'), tr('Aus: Peppermoth startet mit den Standardwerten. Eine Wiederherstellung nach einem Absturz bleibt davon unberührt.'),
        function () { return S().restore; }, applyRestore);
      action(s, tr('Hinweise wieder einblenden'), tr('Zeigt die Startansicht ohne Bild beim nächsten Start noch einmal.'), tr('Einblenden'),
        function () { applyHints(); sync(); say(tr('Die Startansicht erscheint beim nächsten Start wieder.')); },
        function () { return S().hintsSeen ? null : { disabled: true, text: tr('Schon sichtbar') }; });

      s = section(body, tr('Über Peppermoth'));
      var vr = row(tr('Peppermoth'), tr('Arbeitet vollständig auf diesem Rechner. Es werden keine Bilder oder Projekte übertragen.'), 'group'), vv = el('span', 'ps-val', '');
      vr.ctl.append(vv); s.append(vr.row);
      var paintVer = function () { var v = root.PMUpdate && root.PMUpdate.version ? String(root.PMUpdate.version()) : ''; vv.textContent = v ? tr('Version {v}', { v: v }) : ''; };
      ctls.push({ paint: paintVer }); paintVer();
      if (root.PMUpdate && root.PMUpdate.on) root.PMUpdate.on(paintVer);
      /* Freigabe R5: Urheberrechtszeile der Exe (Rechteinhaber aus packaging/inhaber.json); nur in der Exe */
      var rr = row(tr('Urheberrecht'), '', 'group'), rv = el('span', 'ps-val', ''); rr.ctl.append(rv); s.append(rr.row);
      var paintRights = function () { var t = root.PMUpdate && root.PMUpdate.rights ? String(root.PMUpdate.rights()) : ''; rv.textContent = t; rr.row.hidden = !t; };
      ctls.push({ paint: paintRights }); paintRights();
      if (root.PMUpdate && root.PMUpdate.on) root.PMUpdate.on(paintRights);
      action(s, tr('Tutorial'), tr('Die Motte zeigt in wenigen Schritten die wichtigsten Stellen.'), tr('Starten'),
        function () { close(); setTimeout(function () { if (root.PMTutorial) root.PMTutorial.start(); }, 60); },
        function () { return root.PMTutorial ? null : { disabled: true }; });
      /* Freigabe R4: Systeminfo (Version, Windows, WebView2, Grafik, Skalierung, Sprache) rein lokal in die Zwischenablage, fuer Fehlermeldungen */
      action(s, tr('Systeminfo'), tr('Kopiert Version, Windows, Grafik und Sprache in die Zwischenablage. Es wird nichts übertragen.'), tr('Kopieren'),
        function () {
          root.DotGpuCaps.sysinfo(root.DotLab && root.DotLab.eng).then(root.DotGpuCaps.copyText).then(function (ok) { say(ok ? tr('Systeminfo kopiert.') : tr('Kopieren war nicht möglich.')); });
        },
        function () { return root.DotGpuCaps ? null : { disabled: true }; });
      if (root.chrome && root.chrome.webview) {
        /* Freigabe R3: gemerkte Rechte der Exe (Kamera, Mikrofon, Bildschirm) anzeigen und zuruecksetzen (Bruecken-Befehle permissionsGet / permissionsReset); nur in der Exe */
        var wv = root.chrome.webview, pr = row(tr('Gemerkte Rechte'), tr('Dein Ja oder Nein zu Kamera und Mikrofon wird gemerkt. Zurücksetzen fragt beim nächsten Mal neu.'), 'group'), pv = el('span', 'ps-val', ''), pb = el('button', 'btn ps-btn', tr('Rechte zurücksetzen'));
        pb.type = 'button'; pr.ctl.append(pv, pb); s.append(pr.row);
        var permN = 0, permCall = function (cmd) {
          return new Promise(function (res) {
            var id = 'pmset' + (++permN), done = false, t = setTimeout(function () { fin({ ok: false }); }, 5000);
            function fin(m) { if (done) return; done = true; clearTimeout(t); try { wv.removeEventListener('message', on); } catch (e) { /* ignore */ } res(m); }
            function on(e) { var m = e.data; if (m && m.id === id) fin(m); }
            try { wv.addEventListener('message', on); wv.postMessage({ id: id, cmd: cmd }); } catch (e) { fin({ ok: false }); }
          });
        };
        var permNames = { camera: 'Kamera', microphone: 'Mikrofon', screen: 'Bildschirm' };
        var paintPerm = function () {
          permCall('permissionsGet').then(function (r) {
            var p = r && r.ok && r.permissions ? r.permissions : null;
            if (!p) { pv.textContent = tr('Rechte konnten nicht gelesen werden'); pb.disabled = true; return; }
            var parts = Object.keys(p).map(function (k) { return tr(permNames[k] || k) + ': ' + tr(String(p[k]).toLowerCase() === 'deny' || p[k] === 'false' ? 'abgelehnt' : 'erlaubt'); });
            pv.textContent = parts.length ? parts.join(', ') : tr('Nichts gemerkt'); pb.disabled = !parts.length;
          });
        };
        pb.addEventListener('click', function () { pb.disabled = true; permCall('permissionsReset').then(function (r) { say(r && r.ok ? tr('Gemerkte Rechte zurückgesetzt. Peppermoth fragt wieder.') : tr('Rechte konnten nicht zurückgesetzt werden')); paintPerm(); }); });
        ctls.push({ paint: paintPerm }); paintPerm();
      }
      if (root.PMUpdate && root.PMUpdate.available) {
        /* Die Zeile gibt es immer im Dialog, sichtbar ist sie nur bei available(); das wird erst wahr, wenn die Exe auf updateInfo geantwortet hat: beim Oeffnen neu pruefen (sync) und bei spaeterer Aenderung nachziehen (PMUpdate.on) */
        var ur = row(tr('Aktualisierung'), '', 'group'), uv = el('span', 'ps-val', ''), ub = el('button', 'btn ps-btn', tr('Nach Aktualisierung suchen'));
        ub.type = 'button'; ub.addEventListener('click', function () { close(); setTimeout(function () { if (root.PMUpdate && root.PMUpdate.open) root.PMUpdate.open(); }, 60); });
        ur.ctl.append(uv, ub); s.append(ur.row);
        var paintUpd = function () {
          var on = !!(root.PMUpdate && root.PMUpdate.available && root.PMUpdate.available());
          ur.row.hidden = !on; uv.textContent = on && root.PMUpdate.version ? String(root.PMUpdate.version()) : '';
        };
        ctls.push({ paint: paintUpd }); paintUpd();
        if (root.PMUpdate.on) root.PMUpdate.on(paintUpd);
        /* Freigabe R6: Suche beim Start abschaltbar; die Zeile gibt es nur mit Update-Adresse im Benachrichtigungs-Modus (kein toter Schalter) */
        var sc = toggle(s, tr('Beim Start nach neuer Fassung suchen'), tr('Peppermoth fragt höchstens einmal am Tag beim Update-Server nach einer Meldung. Es lädt nie selbst etwas herunter und sendet keine Daten über dich oder dein Projekt.'),
          function () { return !!(root.PMUpdate && root.PMUpdate.startupOn && root.PMUpdate.startupOn()); }, function (on) { if (root.PMUpdate && root.PMUpdate.setStartup) root.PMUpdate.setStartup(on); }), scRow = sc.closest('.ps-row');
        var paintStart = function () { scRow.hidden = !(root.PMUpdate && root.PMUpdate.startupAvailable && root.PMUpdate.startupAvailable()); };
        ctls.push({ paint: paintStart }); paintStart();
        if (root.PMUpdate.on) root.PMUpdate.on(paintStart);
      }

      s = section(body, tr('Lizenzen'));
      var inApp = !!(root.chrome && root.chrome.webview);
      lic(s, tr('Schriften und Symbole'), tr('Peppermoth Display, Peppermoth Mono und Peppermoth Pixel sowie alle Symbole der Oberfläche wurden für Peppermoth selbst gezeichnet. In der Oberfläche steckt keine fremde Schrift und keine fremde Bibliothek.'));
      if (inApp) {
        lic(s, tr('Microsoft WebView2'), tr('Die Fensterfassung zeigt die Oberfläche mit Microsoft WebView2 an. Das mitgelieferte SDK steht unter der BSD-3-Clause-Lizenz, Copyright Microsoft Corporation.'));
        lic(s, tr('Microsoft .NET'), tr('Die Fensterfassung läuft auf Microsoft .NET, Copyright Microsoft Corporation.'));
      }
      lic(s, tr('ffmpeg'), tr('ffmpeg gehört nicht zu Peppermoth und wird nicht mitgeliefert. Ist es auf dem Rechner installiert, nutzt die Fensterfassung es für weitere Videoformate; dafür gelten dessen eigene Lizenzbedingungen.'));

      s = section(body, tr('Zurücksetzen'));
      var conf = el('div', 'ps-confirm'); conf.hidden = true; conf.setAttribute('role', 'group'); conf.setAttribute('aria-label', tr('Rückfrage'));
      var rb = action(s, tr('Alle Einstellungen auf Standard'), tr('Betrifft nur diese Einstellungen, nicht dein Projekt.'), tr('Zurücksetzen …'), function () { conf.hidden = false; rb.hidden = true; yes.focus(); });
      var q = el('p', 'ps-q', tr('Alle Einstellungen auf Standard setzen? Dein Projekt bleibt unverändert.'));
      var yes = el('button', 'btn ps-btn ps-yes', tr('Auf Standard setzen')); yes.type = 'button';
      var no = el('button', 'btn ps-btn', tr('Abbrechen')); no.type = 'button';
      function unconfirm() { conf.hidden = true; rb.hidden = false; }
      no.onclick = function () { unconfirm(); rb.focus(); };
      yes.onclick = function () { unconfirm(); resetAll(); sync(); say(tr('Alle Einstellungen stehen wieder auf Standard.')); rb.focus(); };
      var cb = el('div', 'ps-cbtns'); cb.append(yes, no); conf.append(q, cb); s.append(conf);

      var foot = el('footer', 'ps-foot');
      noteEl = el('p', 'ps-note'); noteEl.setAttribute('role', 'status'); noteEl.setAttribute('aria-live', 'polite');
      var ok = el('button', 'ps-ok', tr('Schließen')); ok.type = 'button'; ok.onclick = close;
      foot.append(noteEl, ok);

      d.append(head, body, foot);
      d.addEventListener('click', function (e) { if (e.target === d) close(); });
      d.addEventListener('close', function () {
        clearTimeout(langTimer); say('');
        var tg = back && back.isConnected && back.offsetParent !== null ? back : (byKey ? null : $('btnMore'));
        back = null; byKey = false; if (tg && tg.focus) { try { tg.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
      });
      doc.body.append(d); sync(); return d;
    }
    function open(viaKey) {
      if (!dlg) dlg = build();
      if (dlg.open) return dlg;
      back = doc.activeElement && doc.activeElement !== doc.body ? doc.activeElement : null; byKey = viaKey === true && !back;
      ctls.forEach(function (c) { if (c.group) c.btns.forEach(function (b) { b.disabled = false; }); });
      sync(); say('');
      var cf = dlg.querySelector('.ps-confirm'); if (cf) cf.hidden = true;
      Array.prototype.forEach.call(dlg.querySelectorAll('.ps-btn[hidden]'), function (b) { b.hidden = false; });
      if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
      var bd = dlg.querySelector('.ps-body'); if (bd) bd.scrollTop = 0;
      try { var f = dlg.querySelector('[role="radio"][aria-checked="true"]') || dlg.querySelector('.ps-ok'); f.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
      return dlg;
    }
    function close() { if (dlg && dlg.open) dlg.close(); }
    function isOpen() { return !!(dlg && dlg.open); }

    function otherOpen() { var l = doc.querySelectorAll('dialog[open], .co-root, .dp-box'); for (var i = 0; i < l.length; i++) { var r = l[i].getBoundingClientRect(); if (r.width > 2 && r.height > 2 && root.getComputedStyle(l[i]).visibility !== 'hidden') return true; } return false; }   /* .dp-box bleibt nach dem Schliessen unsichtbar im DOM */
    /* Strg+Komma oeffnet und schliesst (auch aus Eingabefeldern; nicht, wenn ein anderes Fenster offen ist) */
    doc.addEventListener('keydown', function (e) {
      if (e.key !== ',' || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      if (isOpen()) { e.preventDefault(); close(); return; }
      if (otherOpen()) return;
      e.preventDefault(); open(true);
    }, true);

    /* Eintrag im Menue "Mehr" (index.html, vor "Hilfe"); calm.js schliesst das Menue beim Klick, hier wird nur der Dialog geoeffnet */
    function mount() {
      var b = $('btnSettings'); if (!b) return;
      b.setAttribute('data-key', tr('Strg') + '+,');   /* Kuerzel je nach Sprache: Strg oder Ctrl */
      b.addEventListener('click', function () { open(false); back = $('btnMore') || back; });
    }
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', mount); else mount();

    API.open = open; API.close = close; API.isOpen = isOpen; API.read = cur; API.resetAll = resetAll; API.sync = sync;
    API.apply = { lang: applyLang, theme: applyTheme, uiscale: applyScale, accent: applyAccent, motion: applyMotion, sfx: applySfx, vol: applyVol, sfxExport: applyExportSound, startview: applyStart, restore: applyRestore, hints: applyHints };
    API.reload = function () { if (dlg) { dlg.remove(); dlg = null; } };
    root.DotSettings = API;
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotSettings = root.DotSettings || API;
})(typeof window !== 'undefined' ? window : globalThis);
