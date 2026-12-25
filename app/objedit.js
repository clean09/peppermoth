'use strict';
/* DOT LAB - Stufe 8 B2: Hineingehen (window.DotObjEdit).
   Ein Objekt einzeln bearbeiten: alle Karten, Stile, Effekte, Baukasten, Bibliothek und Zufall wirken dann auf den Look dieses Objekts (L.look).
   Technik (Tausch): Beim Hineingehen werden S.adj/style/col/fx mit L.look getauscht, der Projekt-Look liegt zwischengelagert in S.edit = { uid, proj }.
     Alle Regler, Karten, Effekt-Listen und der Kartenstapel arbeiten ohne Aenderung auf diesen vier Feldern (sie sind ja "S"). Weil S.edit Teil von S ist,
     enthaelt jeder Verlaufseintrag (Rueckgaengig) den ganzen Zustand samt "Ich bin im Objekt": Hinein- und Herausgehen sind gewoehnliche Schritte.
   Draussen-Format: outward(S) macht den Tausch rueckgaengig (auf einer Kopie). resolve (Rendern, Exporte), Autosave, Projektdatei und Wallpaper
     arbeiten mit outward(S); gespeicherte Dateien enthalten nie S.edit und sind im Objekt-Modus wie draussen.
   Modulation und Keyframes: look-eigene Pfade (adj./style./col./fx#) werden mitgetauscht. Im Objekt-Modus stehen sie ohne Vorsatz in S.mod/S.keys,
     draussen tragen sie den Vorsatz ly#<uid>.look. (getPath/setPath und applyKeys beherrschen das schon). Damit laufen Keyframes und LFO im Objekt wirklich.
   Teil 1 (rein, ohne DOM, per Node testbar): enter, leave, outward, syncLook, Pfad-Hilfen.
   Teil 2 (Browser): Kopfzeile "Projekt > Name" mit Zurueck, Schleier ueber dem Rest, Hinweis in der Seitenleiste, Tastatur, Befehle. */
(function (root) {
  /* i18n-done: NOTE_TXT bleibt Deutsch (Quelle), die Anzeige uebersetzt mit tr() */
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B3: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const clone = v => JSON.parse(JSON.stringify(v));
  const LOOK_KEYS = ['adj', 'style', 'col', 'fx'];

  /* ================= Teil 1: rein ================= */
  const isLookPath = p => typeof p === 'string' && (/^(adj|style|col)\./.test(p) || /^fx#\d+/.test(p));
  const prefixOf = uid => 'ly#' + uid + '.look.';
  // Karte (S.mod oder S.keys) in drei Teile zerlegen: Look-Pfade des Projekts, Look-Pfade des Objekts (ohne Vorsatz), Rest
  function splitMap(map, uid) {
    const proj = {}, obj = {}, rest = {}, pf = prefixOf(uid);
    Object.keys(map || {}).forEach(k => {
      if (isLookPath(k)) proj[k] = map[k];
      else if (k.indexOf(pf) === 0) obj[k.slice(pf.length)] = map[k];
      else rest[k] = map[k];
    });
    return { proj, obj, rest };
  }
  const findLayer = (S, uid) => (S.layers || []).find(l => l && l.uid === uid) || null;
  const lookOf = S => ({ adj: S.adj, style: S.style, col: S.col, fx: S.fx });

  // Ins Objekt gehen. Voraussetzung: das Objekt hat einen eigenen Look (L.look) und die Rolle 'top'. Aendert S, gibt true/false zurueck.
  function swapIn(S, uid) {
    if (!S || S.edit) return false;
    const L = findLayer(S, uid);
    if (!L || L.role !== 'top' || !isObj(L.look)) return false;
    const m = splitMap(S.mod, uid), k = splitMap(S.keys, uid), look = clone(L.look);
    const proj = { adj: S.adj, style: S.style, col: S.col, fx: S.fx, mod: m.proj, keys: k.proj };
    S.adj = look.adj; S.style = look.style; S.col = look.col; S.fx = Array.isArray(look.fx) ? look.fx : [];
    S.mod = Object.assign({}, m.rest, m.obj);
    S.keys = Object.assign({}, k.rest, k.obj);
    S.edit = { uid, proj };
    return true;
  }
  // Aus dem Objekt herausgehen: Look zurueck ans Objekt, Projekt-Look zurueck nach S. Aendert S.
  function swapOut(S) {
    const e = S && S.edit; if (!e) return false;
    const L = findLayer(S, e.uid), mm = splitMap(S.mod, e.uid), kk = splitMap(S.keys, e.uid);
    // im Objekt-Modus stehen die Look-Pfade des Objekts ohne Vorsatz in S.mod/S.keys (mm.proj/kk.proj sind hier die Objekt-Pfade)
    const back = (rest, own, proj) => {
      const out = Object.assign({}, rest, proj || {});
      if (L) Object.keys(own).forEach(p => { out[prefixOf(e.uid) + p] = own[p]; });
      return out;
    };
    if (L) L.look = lookOf(S);
    S.mod = back(mm.rest, mm.proj, e.proj.mod); S.keys = back(kk.rest, kk.proj, e.proj.keys);
    S.adj = e.proj.adj; S.style = e.proj.style; S.col = e.proj.col; S.fx = e.proj.fx;
    delete S.edit;
    return true;
  }
  // Zustand im Draussen-Format (Kopie), wenn S im Objekt-Modus ist, sonst S selbst (nicht kopiert)
  function outward(S) { if (!S || !S.edit) return S; const c = clone(S); swapOut(c); return c; }
  // Look des Objekts am Objekt nachfuehren, ohne herauszugehen (fuer Duplizieren u. a.)
  function syncLook(S) { const e = S && S.edit; if (!e) return false; const L = findLayer(S, e.uid); if (!L) return false; L.look = clone(lookOf(S)); return true; }
  const editUid = S => (S && S.edit ? S.edit.uid : null);
  const editLayer = S => (S && S.edit ? findLayer(S, S.edit.uid) : null);
  // Pfad eines Reglers im Objekt-Modus (ohne Vorsatz) -> Pfad im Draussen-Format
  const outPath = (S, p) => (S && S.edit && isLookPath(p) ? prefixOf(S.edit.uid) + p : p);
  // ly#<uid>.look.<rest> -> { uid, rest } oder null
  function splitOutPath(p) { const m = /^ly#(\d+)\.look\.(.+)$/.exec(p || ''); return m ? { uid: +m[1], rest: m[2] } : null; }

  const CORE = { LOOK_KEYS, isLookPath, prefixOf, splitMap, swapIn, swapOut, outward, syncLook, editUid, editLayer, outPath, splitOutPath };

  /* ================= Teil 2: Browser ================= */
  let H = null, bar = null, veil = null, note = null, solo = false, rafId = 0, lastKey = '';
  const NOTE_TXT = 'Alles, was du jetzt änderst, gilt nur für dieses Objekt.';
  const reduce = () => !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function corners(g) {
    const a = g.rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), x = g.w / 2, y = g.h / 2;
    return [[-x, -y], [x, -y], [x, y], [-x, y]].map(p => [g.cx + p[0] * c + p[1] * s, g.cy - p[0] * s + p[1] * c]);
  }
  function veilPoly(g, W, Hh) {
    const q = corners(g), f = n => Math.round(n * 10) / 10;
    return 'polygon(evenodd, 0 0, ' + W + 'px 0, ' + W + 'px ' + Hh + 'px, 0 ' + Hh + 'px, 0 0, ' + q.map(p => f(p[0]) + 'px ' + f(p[1]) + 'px').join(', ') + ', ' + f(q[0][0]) + 'px ' + f(q[0][1]) + 'px)';
  }

  function build() {
    const h = H.h;
    const back = h('button', { type: 'button', class: 'ob-back', title: tr('Zurück zum Projekt (Esc)') }, h('span', { class: 'ob-arrow', 'aria-hidden': 'true' }, DotIcons.el('arrow', { rotate: 270 })), h('span', { text: tr('Zurück') }), h('kbd', { text: 'Esc' }));
    back.addEventListener('click', () => leaveObj());
    const crumb = h('button', { type: 'button', class: 'ob-crumb', title: tr('Zurück zum Projekt (Esc)'), text: tr('Projekt') });
    crumb.addEventListener('click', () => leaveObj());
    const nm = h('b', { class: 'ob-name' });
    const nav = h('nav', { class: 'ob-path', 'aria-label': tr('Wo du gerade bist') }, crumb, h('span', { class: 'ob-sep', 'aria-hidden': 'true', text: '›' }), nm);
    const soloB = h('button', { type: 'button', class: 'ob-opt', 'aria-pressed': 'false', title: tr('Die anderen Objekte ausblenden und das Projekt abdecken, nur in der Vorschau, nie im Export') }, h('i', { class: 'ob-ic', 'aria-hidden': 'true' }), h('span', { text: tr('Nur dieses Objekt zeigen') }));
    soloB.addEventListener('click', () => { solo = !solo; soloB.setAttribute('aria-pressed', String(solo)); paint(true); H.invalidate(); });
    const fitB = h('button', { type: 'button', class: 'ob-opt', title: tr('Helligkeit, Kontrast, Sättigung und Wärme des Objekts an den Untergrund anpassen') }, h('span', { text: tr('Angleichen') }));
    fitB.addEventListener('click', () => { if (root.DotObjMatch) root.DotObjMatch.run(); });
    bar = h('div', { class: 'objbar stage-ui', role: 'region', 'aria-label': tr('Objekt bearbeiten'), hidden: '' }, back, nav, h('span', { class: 'ob-flex' }), soloB, fitB);
    bar._nm = nm; bar._solo = soloB; bar._fit = fitB;
    H.stage.append(bar);
    veil = h('div', { class: 'objveil', 'aria-hidden': 'true', hidden: '' });
    H.vp.append(veil);
    note = h('div', { class: 'objnote', role: 'status', hidden: '' }, h('span', { class: 'on-t' }, h('small', { text: tr('Du bearbeitest') }), h('b', { class: 'on-n' })), h('span', { class: 'on-d', text: tr(NOTE_TXT) }),
      H.btn(tr('Zurück zum Projekt'), () => leaveObj(), 'small', 'Esc'));
    const pn = document.getElementById('panels'); if (pn) pn.prepend(note);
  }

  // Schleier und Kopfzeile nach dem Zustand richten
  function paint(force) {
    if (!H || !bar) return;
    const S = H.S(), L = CORE.editLayer(S), on = !!L;
    document.body.classList.toggle('obj-edit', on);
    document.body.classList.toggle('obj-solo', on && solo);
    if (bar.hidden === on) { bar.hidden = !on; note.hidden = !on; veil.hidden = !on; if (on && !reduce()) { bar.classList.remove('in'); void bar.offsetWidth; bar.classList.add('in'); veil.classList.remove('on'); void veil.offsetWidth; } }
    veil.classList.toggle('on', on); veil.classList.toggle('solo', on && solo);
    if (!on) { lastKey = ''; stopLoop(); return; }
    const t = tr(L.name || 'Objekt');
    if (bar._nm.textContent !== t) bar._nm.textContent = t;
    const nn = note.querySelector('.on-n'); if (nn.textContent !== t) nn.textContent = t;
    bar._solo.setAttribute('aria-pressed', String(solo));
    updateVeil(force); startLoop();
  }
  function updateVeil(force) {
    const S = H.S(), L = CORE.editLayer(S); if (!L || !veil) return;
    let g = null; try { g = root.DotStage ? root.DotStage.geomOf(L) : null; } catch (e) { g = null; }
    const ref = H.ref(); if (!g || !ref) { veil.style.clipPath = ''; return; }
    const key = [g.cx, g.cy, g.w, g.h, g.rot, ref[0], ref[1]].join('|');
    if (!force && key === lastKey) return;
    lastKey = key; veil.style.width = ref[0] + 'px'; veil.style.height = ref[1] + 'px';
    veil.style.clipPath = veilPoly(g, ref[0], ref[1]);
  }
  function startLoop() { if (rafId) return; const f = () => { rafId = 0; if (!H || !H.S().edit) return; updateVeil(false); rafId = requestAnimationFrame(f); }; rafId = requestAnimationFrame(f); }
  function stopLoop() { if (rafId) { cancelAnimationFrame(rafId); rafId = 0; } }

  /* ---------- Hinein / Heraus ---------- */
  function enterObj(uid) {
    const S = H.S(), L = (S.layers || []).find(l => l.uid === uid);
    if (!L) return false;
    if (L.role === 'bg') { H.toast(tr('Ein Hintergrund-Objekt hat keinen eigenen Look. Erst auf „Eigener Look“ oder „Bleibt wie es ist“ stellen.'), true); return false; }
    if (S.edit && S.edit.uid === uid) return true;
    if (H.labMode && H.labMode() === 'lab') H.studio();
    if (S.graph && S.graph.on) { H.toast(tr('Das Bild wird gerade über Knoten gerechnet (Labor oder Rezept). Erst im Studio einen Look wählen.'), true); return false; }
    H.snap();
    if (S.edit) CORE.swapOut(S);
    let copied = false;
    if (root.DotObjects.placeOf(L) !== 'own') { root.DotObjects.setPlace(L, 'own', S); copied = true; }
    if (!isObj(L.look)) root.DotObjects.ensureLook(L, S);
    if (!CORE.swapIn(S, uid)) return false;
    H.setSel(uid); H.rebuild(); H.snap();
    H.toast(tr('„{name}“ bearbeiten. ', { name: tr(L.name) }) + tr(NOTE_TXT) + (copied ? ' ' + tr('Es hat jetzt einen eigenen Look (Kopie des Projekt-Looks).') : '') + ' ' + tr('Esc geht zurück, Strg+Z macht es rückgängig.'));
    return true;
  }
  function leaveObj(silent) {
    const S = H.S(); if (!S.edit) return false;
    H.snap();
    const L = CORE.editLayer(S);
    CORE.swapOut(S);
    H.rebuild(); H.snap();
    if (!silent) H.toast(L ? tr('Zurück im Projekt: „{name}“ behält seinen Look.', { name: tr(L.name) }) : tr('Zurück im Projekt.'));
    return true;
  }
  const active = () => !!(H && H.S().edit);

  /* ---------- Ansicht (nur Vorschau) ---------- */
  // Vorschau-Zustand: im Modus "Nur dieses Objekt zeigen" die anderen Objekte ausblenden (R ist die aufgeloeste Kopie, nie der Export)
  function previewR(R) {
    if (!active() || !solo || !R || !R.layers) return R;
    const uid = H.S().edit.uid;
    R.layers.forEach(L => { if (L.uid !== uid) L.on = false; });
    return R;
  }

  /* ---------- Tastatur ---------- */
  const isTyping = t => !!t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
  function onKey(e) {
    if (!H || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    if (isTyping(e.target) || document.querySelector('.co-root')) return;
    const S = H.S();
    if (e.key === 'Escape' && S.edit) {
      if (document.querySelector('.modpop:not([hidden]), .zn-pop:not([hidden]), [role=dialog]:not([hidden])')) return;
      e.preventDefault(); leaveObj(); return;
    }
    if (e.key === 'Enter' && !S.edit && H.tool() === 'layer') {
      const t = e.target;
      if (t !== document.body && !(H.stage && H.stage.contains(t)) && !(t.closest && t.closest('#lysList'))) return;
      if (t.closest && t.closest('button, a, [role=button], .lyd')) return;
      const uid = H.sel(); if (uid != null && S.layers.some(l => l.uid === uid)) { e.preventDefault(); enterObj(uid); }
    }
  }

  function init(hooks) {
    H = hooks; build();
    document.addEventListener('keydown', onKey);
    paint(true);
  }

  const API = Object.assign({}, CORE, {
    init, paint, enter: enterObj, leave: leaveObj, active, previewR, solo: () => solo,
    // Zonen des Projekts passen nur zu einem Objekt, das am Bild haengt (follow): sonst ausblenden
    zonesOff: () => { if (!H) return false; const L = CORE.editLayer(H.S()); return !!L && !L.follow; },
    name: () => { const L = H && CORE.editLayer(H.S()); return L ? L.name : ''; }
  });
  root.DotObjEdit = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : this);
