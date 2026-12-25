'use strict';
/* Peppermoth - Stufe 15 A: Sprachgeruest Deutsch/Englisch (global: I18n, dazu t im Browser).
   Deutsch ist die Quellsprache. t('Deutscher Text') gibt bei Sprache de den Text selbst zurueck, bei en den Eintrag aus lang/en.js
   (Objekt Deutsch -> Englisch, global PMLang.en), fehlt er, den deutschen Text. Platzhalter: t('{n} Ebenen', { n: 3 }).
   Benennung in Modulen: wo ein lokales "t" im Weg ist (viele Funktionen nutzen t als Zeitwert), I18n.t(...) schreiben.
   In Node-Tests ladbar (require('./i18n.js') legt globalThis.I18n an, falls es fehlt; die Sprache ist dort de).
   Statisches HTML: Attribute data-i18n (Textinhalt), data-i18n-title, data-i18n-aria (aria-label), data-i18n-ph (placeholder).
   Der Schluessel ist der vorhandene deutsche Text; hat das Attribut einen Wert, gilt der Wert als Schluessel (z. B. bei &shy;).
   Hat ein data-i18n-Element Kindelemente (Symbol neben dem Text), wird nur der erste Text direkt im Element ersetzt.
   Sprache: localStorage "peppermoth.lang" ('de' oder 'en'), sonst navigator.language (de* -> de, sonst en).
   I18n.set('en') speichert die Wahl, ruft vorher alle onBeforeSwitch-Funktionen auf (app.js sichert Autosave und Absturzsicherung) und laedt die Seite neu;
   sessionStorage "peppermoth.langswitch" = '1' sagt der Absturzsicherung (recover.js), Stand und Bild ohne Rueckfrage zurueckzuholen. */
(function (root) {
  var KEY = 'peppermoth.lang', SWITCH = 'peppermoth.langswitch', LANGS = ['de', 'en'];

  /* Rein: gespeicherte Wahl (oder null) und Systemsprache (oder leer) -> 'de' | 'en'. Ohne Angaben: Deutsch (Quellsprache). */
  function detect(stored, nav) {
    if (stored === 'de' || stored === 'en') return stored;
    var n = String(nav || '').toLowerCase();
    if (!n) return 'de';
    return n.slice(0, 2) === 'de' ? 'de' : 'en';
  }
  function fill(s, vars) {
    if (!vars) return s;
    return s.replace(/\{(\w+)\}/g, function (m, k) { return Object.prototype.hasOwnProperty.call(vars, k) && vars[k] != null ? String(vars[k]) : m; });
  }

  /* env: { storage, nav, dict (Funktion oder Objekt), doc, reload } - alles optional (Tests uebergeben Attrappen) */
  function create(env) {
    env = env || {};
    var storage = env.storage || null;
    function readStored() { try { return storage ? storage.getItem(KEY) : null; } catch (e) { return null; } }
    var lang = detect(readStored(), env.nav), hooks = [], missing = Object.create(null);
    var doc = env.doc || null;
    if (doc && doc.documentElement) { try { doc.documentElement.lang = lang; } catch (e) { /* ignore */ } }

    function dict() { var d = typeof env.dict === 'function' ? env.dict() : env.dict; return d && typeof d === 'object' ? d : null; }
    function t(s, vars) {
      s = String(s);
      var out = s;
      if (lang !== 'de') {
        var d = dict();
        if (d && Object.prototype.hasOwnProperty.call(d, s)) out = d[s];
        else if (s) missing[s] = true;
      }
      return fill(out, vars);
    }

    /* Statisches HTML einmal anwenden (bei Deutsch geschieht nichts: der Quelltext ist schon Deutsch) */
    function key(el, attr, cur) { var v = el.getAttribute(attr); return v ? v : cur; }
    function apply(rootEl) {
      if (lang === 'de') return 0;
      rootEl = rootEl || (doc && (doc.body || doc.documentElement));
      if (!rootEl || !rootEl.querySelectorAll) return 0;
      var n = 0;
      function each(sel, fn) {
        var list = Array.prototype.slice.call(rootEl.querySelectorAll(sel));
        if (rootEl.matches && rootEl.matches(sel)) list.unshift(rootEl);
        list.forEach(function (el) { fn(el); n++; });
      }
      each('[data-i18n]', function (el) {
        var kids = false, i, c;
        for (i = 0; i < el.childNodes.length; i++) if (el.childNodes[i].nodeType === 1) kids = true;
        if (!kids) { el.textContent = t(key(el, 'data-i18n', el.textContent.trim())); return; }
        for (i = 0; i < el.childNodes.length; i++) {
          c = el.childNodes[i];
          if (c.nodeType === 3 && c.nodeValue.trim()) {
            var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(c.nodeValue);
            c.nodeValue = m[1] + t(key(el, 'data-i18n', m[2])) + m[3]; return;
          }
        }
      });
      [['data-i18n-title', 'title'], ['data-i18n-aria', 'aria-label'], ['data-i18n-ph', 'placeholder']].forEach(function (p) {
        each('[' + p[0] + ']', function (el) { var cur = el.getAttribute(p[1]) || ''; el.setAttribute(p[1], t(key(el, p[0], cur))); });
      });
      return n;
    }

    /* fn(neueSprache) darf ein Promise liefern (z. B. Absturzsicherung schreiben); set wartet darauf, hoechstens 3 s */
    function onBeforeSwitch(fn) { if (typeof fn === 'function') hooks.push(fn); }
    /* Rueckgabe: Promise<boolean>. Ablauf: Wahl speichern, Sicherungen abwarten, Merker "Sprachwechsel" setzen (die Absturzsicherung stellt dann ohne Rueckfrage wieder her), neu laden */
    function set(l) {
      if (LANGS.indexOf(l) < 0) return Promise.resolve(false);
      try { if (storage) storage.setItem(KEY, l); } catch (e) { /* ignore */ }
      if (l === lang) return Promise.resolve(true);
      var jobs = hooks.map(function (fn) { try { return Promise.resolve(fn(l)).catch(function () { /* Sichern darf den Wechsel nicht verhindern */ }); } catch (e) { return null; } });
      var wait = Promise.race([Promise.all(jobs), new Promise(function (r) { setTimeout(r, 3000); })]);
      return wait.then(function () {
        lang = l;
        if (doc && doc.documentElement) { try { doc.documentElement.lang = l; } catch (e) { /* ignore */ } }
        try { if (env.session) env.session.setItem(SWITCH, '1'); } catch (e) { /* ignore */ }
        if (typeof env.reload === 'function') env.reload();
        return true;
      });
    }
    return {
      t: t, apply: apply, set: set, onBeforeSwitch: onBeforeSwitch, fill: fill,
      toggle: function () { return set(lang === 'de' ? 'en' : 'de'); },
      get lang() { return lang; },
      get missing() { return Object.keys(missing); },
      /* Tausender- und Dezimalzeichen fuer Zahlen in Anzeigen */
      get thousands() { return lang === 'de' ? '.' : ','; },
      get decimal() { return lang === 'de' ? ',' : '.'; },
      LANGS: LANGS.slice(), KEY: KEY, SWITCH: SWITCH
    };
  }

  var api;
  if (typeof window !== 'undefined' && root.document) {
    var st = null, ss = null; try { st = root.localStorage; } catch (e) { /* ignore */ } try { ss = root.sessionStorage; } catch (e) { /* ignore */ }
    api = create({
      storage: st, session: ss, nav: (root.navigator && (root.navigator.language || (root.navigator.languages && root.navigator.languages[0]))) || '',
      dict: function () { return root.PMLang && root.PMLang.en; }, doc: root.document, reload: function () { root.location.reload(); }
    });
    var run = function () { try { api.apply(root.document.body); } catch (e) { /* ignore */ } };
    /* das Skript steht hinter dem statischen HTML des Kopfs: sofort anwenden (lang/en.js steht davor) */
    if (root.document.body) run(); else root.document.addEventListener('DOMContentLoaded', run);
  } else {
    api = create({ dict: function () { return root.PMLang && root.PMLang.en; } });
  }
  var API = Object.assign({ create: create, detect: detect, fill: fill }, api);
  Object.defineProperty(API, 'lang', { get: function () { return api.lang; }, enumerable: true });
  Object.defineProperty(API, 'missing', { get: function () { return api.missing; }, enumerable: true });
  Object.defineProperty(API, 'thousands', { get: function () { return api.thousands; }, enumerable: true });
  Object.defineProperty(API, 'decimal', { get: function () { return api.decimal; }, enumerable: true });
  if (typeof module !== 'undefined' && module.exports) { module.exports = API; if (!root.I18n) root.I18n = API; }
  else { root.I18n = API; root.t = api.t; }
})(typeof window !== 'undefined' ? window : globalThis);
