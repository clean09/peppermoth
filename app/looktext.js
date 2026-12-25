'use strict';
/* DotLab - Stufe 13 A (L1): Looks mit Schrift fragen beim Anwenden einmal nach dem Text (window.DotLookText).
   Kein Look schreibt einen Produktnamen oder eine Versionsnummer ins Bild. Die Bibliothek (library.js) ruft vor dem Anwenden ask() und uebergibt den
   Look mit gesetztem Text (withText) in einem Zug an applyLook: ein Undo-Schritt fuer Look und Text. Leer gelassen: der Look laeuft ohne Text.
   Teil 1 (rein, per Node testbar): needs, nameToText, withText. Teil 2 (Browser): ask (kleiner Dialog), sourceName. Stil siehe looktext.css. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B4: Node-Tests */
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const CSS = 'looktext.css', GENERIC = ['demo', 'bild', 'erzeuger', 'video', 'quelle', 'generator', 'kamera', 'live'];
  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);

  /* ---------- Teil 1: rein ---------- */
  /* Hat der Look ein Schrift-Fach, das Text zeichnet? (Haupttext eingeschaltet, kein reiner Logo-Block) */
  function needs(s) { return !!(isObj(s) && isObj(s.text) && s.text.on !== false); }
  /* Dateiname ohne Pfad und Endung; Platzhalter der App (demo, bild ...) ergeben leer */
  function nameToText(name) {
    let n = String(name == null ? '' : name).replace(/^.*[\\/]/, '').replace(/\.[A-Za-z0-9]{1,5}$/, '').trim();
    if (!n || GENERIC.indexOf(n.toLowerCase()) >= 0) return '';
    return n.length > 40 ? n.slice(0, 40).trim() : n;
  }
  /* Kopie des Look-Zustands mit gesetztem Haupttext; das Original bleibt unveraendert */
  function withText(s, text) {
    const c = JSON.parse(JSON.stringify(s)), t = String(text == null ? '' : text).replace(/\s+$/g, '');
    if (isObj(c.text)) c.text.text = t;
    return c;
  }

  /* ---------- Teil 2: Browser ---------- */
  /* Name der Quelle: Hook der App, sonst die Quellenzeile ("name · 1600x1000") im Quellen-Fach */
  function sourceName(hooks) {
    try {
      if (hooks && typeof hooks.sourceName === 'function') return hooks.sourceName() || '';
      const L = root.DotLab; if (L && typeof L.sourceName === 'function') return L.sourceName() || '';
      const el = root.document && root.document.querySelector('.srcinfo');
      if (el) { const m = /^(.*?)\s·\s\d+×\d+/.exec(el.textContent || ''); if (m && !/^Generator$/.test(m[1])) return m[1]; }
    } catch (e) { /* ohne Quelle: leer */ }
    return '';
  }
  function ensureCss(doc) {
    if (!doc.head) return;
    const have = [...doc.querySelectorAll('link[rel="stylesheet"]')].some(l => /looktext\.css/.test(l.getAttribute('href') || ''));
    if (have) return;
    const l = doc.createElement('link'); l.rel = 'stylesheet'; l.href = CSS; doc.head.appendChild(l);
  }
  let open = null;
  /* o: { name (Look), value (Vorgabe) } -> Promise<string | null>; null = abgebrochen, '' = ohne Text */
  function ask(o) {
    o = o || {};
    const doc = root.document; if (!doc || !doc.body) return Promise.resolve(String(o.value || ''));
    if (open) return open;
    ensureCss(doc);
    const h = (tag, cls, txt) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
    const prev = doc.activeElement, uid = 'lt' + Math.random().toString(36).slice(2, 7);
    const veil = h('div', 'ltx-veil'), box = h('div', 'ltx');
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', uid + 'h');
    const head = h('h2', 'ltx-h', tr('Text für diesen Look')); head.id = uid + 'h';
    const sub = h('p', 'ltx-sub', o.name ? tr('Look: {name}', { name: tr(o.name) }) : '');
    const lab = h('label', 'ltx-l', tr('Schrift im Bild')); lab.htmlFor = uid + 'i';
    const inp = h('input', 'ltx-in'); inp.id = uid + 'i'; inp.type = 'text'; inp.maxLength = 80; inp.value = String(o.value || ''); inp.autocomplete = 'off'; inp.spellcheck = false; inp.setAttribute('enterkeyhint', 'done');
    const note = h('p', 'ltx-note', tr('Leer lassen: der Look erscheint ohne Text.'));
    const bar = h('div', 'ltx-bar'), no = h('button', 'ltx-b', tr('Abbrechen')), ok = h('button', 'ltx-b ltx-pri', tr('Übernehmen'));
    no.type = ok.type = 'button';
    bar.append(no, ok); box.append(head);
    if (o.name) box.append(sub);
    box.append(lab, inp, note, bar); veil.append(box); doc.body.append(veil);
    return (open = new Promise(resolve => {
      let done = false;
      const end = v => {
        if (done) return; done = true; doc.removeEventListener('keydown', onKey, true);
        veil.remove(); open = null;
        if (prev && prev.focus && doc.contains(prev)) { try { prev.focus({ preventScroll: true }); } catch (e) { /* egal */ } }
        resolve(v);
      };
      function onKey(ev) {
        if (!veil.isConnected) return;
        if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); end(null); return; }
        if (ev.key === 'Enter' && ev.target === inp) { ev.preventDefault(); ev.stopPropagation(); end(inp.value.trim()); return; }
        if (ev.key === 'Tab') {
          const f = [inp, no, ok], i = f.indexOf(doc.activeElement);
          ev.preventDefault(); ev.stopPropagation();
          f[(i + (ev.shiftKey ? f.length - 1 : 1)) % f.length].focus();
        } else if (!veil.contains(ev.target)) { ev.stopPropagation(); }   /* Tasten bleiben im Dialog, solange er offen ist */
      }
      doc.addEventListener('keydown', onKey, true);
      no.onclick = () => end(null); ok.onclick = () => end(inp.value.trim());
      veil.addEventListener('mousedown', ev => { if (ev.target === veil) end(null); });
      inp.focus({ preventScroll: true }); inp.select();
    }));
  }

  const API = { needs, nameToText, withText, sourceName, ask, isOpen: () => !!open };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotLookText = API;
})(typeof self !== 'undefined' ? self : this);
