'use strict';
/* DOT LAB - Stufe 12 G, M49: Sicheres Zurücksetzen (window.DotReset).
   "Auf Standard" je Effektkarte (und je Effekt-Gruppe: Art behalten oder ganze Gruppe auf die Startart), je Bildkorrektur und "Neues Projekt".
   Jeder Schritt ist genau ein Verlaufseintrag: erst offene Änderungen festschreiben, dann zurücksetzen, dann festschreiben; Strg+Z holt den Stand zurück.
   Teil 1 ist rein (Node-Test tests/reset.test.js). Teil 2 baut Knöpfe und den Bestätigungsdialog; die Anbindung steht in app.js (fxRow, actions). */
(function (root) {
  /* i18n-done: Datennamen bleiben Deutsch, die Anzeige uebersetzt mit tr() */
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B3: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);
  const clone = o => JSON.parse(JSON.stringify(o));
  const dropPrefix = (obj, pre) => { Object.keys(obj || {}).forEach(k => { if (k.startsWith(pre)) delete obj[k]; }); };

  /* ---------- Teil 1: rein ---------- */
  /* Effekt mit uid auf Standardwerte. o.start: Gruppe auf die Startart (erste Art) statt nur die Werte der aktuellen Art; o.groups: Gruppenliste (fxgroups.js).
     Bleibt: uid, an/aus, offen, Zone ("Wo?"), "vor dem Stil". Entfällt: Modulation und Zeitleisten-Schlüssel dieses Effekts. Gibt die neue Art-ID oder null (nicht gefunden). */
  function resetFx(S, uid, defaultsFn, o) {
    o = o || {};
    const i = S.fx.findIndex(f => f.uid === uid); if (i < 0) return null;
    const e = S.fx[i]; let id = e.id;
    if (o.start && o.groups) { const g = o.groups.find(g => g.kinds.some(k => k[0] === e.id)); if (g) id = g.kinds[0][0]; }
    const next = { uid: e.uid, id, on: e.on, p: defaultsFn(id) };
    if (e.open) next.open = true;
    if (e.mask) next.mask = clone(e.mask);
    if (e.pre) next.pre = true;
    S.fx[i] = next;
    dropPrefix(S.mod, 'fx#' + uid + '.'); dropPrefix(S.keys, 'fx#' + uid + '.');
    return id;
  }
  /* Bildkorrektur (S.adj) auf Standard; Modulation und Schlüssel von adj.* entfallen. Die Eingangs-Kennlinie (S.cin) gehört zur Quelle und bleibt. */
  function resetAdj(S, defAdj) { S.adj = clone(defAdj); dropPrefix(S.mod, 'adj.'); dropPrefix(S.keys, 'adj.'); }
  /* Zustand für "Neues Projekt": alles wie neu, ausser dem, was zum Bild gehört (Quelle, Eingangs-Kennlinie, Videoschleife, Erzeuger). Ebenen und Zonen leer. */
  function projectState(S, def) {
    const st = clone(def);
    st.src = clone(S.src); st.cin = clone(S.cin); st.vloop = clone(S.vloop); if (S.make) st.make = clone(S.make);
    st.layers = []; st.zones = [];
    return st;
  }
  /* Ist am Effekt etwas verstellt? (für die Beschriftung) */
  function fxChanged(e, defaultsFn) { const d = defaultsFn(e.id); return Object.keys(d).some(k => JSON.stringify(d[k]) !== JSON.stringify(e.p[k])); }

  const API = { resetFx, resetAdj, projectState, fxChanged };

  /* ---------- Teil 2: Browser ---------- */
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const blocked = DL => { const S = DL.S; if (S.edit) return tr('Im Objekt-Modus nicht möglich. Erst „Zurück zum Projekt“.'); return ''; };
    /* Bestätigung: Abbrechen hat den Fokus, Esc bricht ab, Tab bleibt im Dialog */
    function confirmDlg(title, text, yesLabel) {
      return new Promise(resolve => {
        const back = el('div', 'rst-back'), box = el('div', 'rst-dlg'); box.setAttribute('role', 'alertdialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', title);
        const acts = el('div', 'rst-acts'), no = el('button', 'btn small', tr('Abbrechen')), yes = el('button', 'btn primary small', yesLabel);
        no.type = yes.type = 'button';
        box.append(el('b', 'rst-t', title), el('p', 'rst-p', text), acts); acts.append(no, yes); back.append(box);
        const opener = document.activeElement;
        const fin = v => { document.removeEventListener('keydown', key, true); back.remove(); try { if (opener && opener.focus) opener.focus({ preventScroll: true }); } catch (e) { /* ignore */ } resolve(v); };
        const key = e => {
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fin(false); }
          else if (e.key === 'Tab') { e.preventDefault(); (document.activeElement === no ? yes : no).focus(); }
        };
        no.onclick = () => fin(false); yes.onclick = () => fin(true); back.onpointerdown = e => { if (e.target === back) fin(false); };
        document.addEventListener('keydown', key, true); document.body.append(back); no.focus();
      });
    }
    API.confirm = confirmDlg;
    /* Knöpfe für eine Effektkarte; ctx = { h, btn, toast, commit, refresh, invalidate, defaults(id), groups } */
    API.fxRow = function (ctx, S, e) {
      const row = ctx.h('div', { class: 'btns rst-row' });
      const run = start => {
        ctx.commit();
        const id = resetFx(S, e.uid, ctx.defaults, { start, groups: ctx.groups });
        if (!id) return;
        ctx.invalidate(); ctx.commit(); ctx.refresh(['fx']);
        ctx.toast(tr(start ? 'Gruppe auf Standard – Strg+Z holt es zurück' : 'Effekt auf Standard – Strg+Z holt es zurück'));
      };
      row.append(ctx.btn(tr('Auf Standard'), () => run(false), 'small ghost', tr('Alle Regler dieses Effekts auf die Standardwerte (Rückgängig möglich)')));
      const g = ctx.groups && ctx.groups.find(g => g.kinds.some(k => k[0] === e.id));
      if (g && g.kinds[0][0] !== e.id) row.append(ctx.btn(tr('Gruppe auf Anfang'), () => run(true), 'small ghost', tr('Zurück zur ersten Art der Gruppe mit ihren Standardwerten (Rückgängig möglich)')));
      return row;
    };
    /* Bildkorrektur */
    API.adj = function (DL) {
      const hk = DL.zoneHooks, S = DL.S; hk.commit(); resetAdj(S, DL.defaults().adj); hk.invalidate(); hk.commit(); hk.refresh(['img']);
      hk.toast(tr('Bildkorrektur auf Standard – Strg+Z holt sie zurück'));
    };
    API.adjRow = function (ctx) { const row = ctx.h('div', { class: 'btns rst-row' }); row.append(ctx.btn(tr('Auf Standard'), () => API.adj(window.DotLab), 'small ghost', tr('Licht, Farbe, Details und Malfilter auf Standard (Rückgängig möglich)'))); return row; };
    /* Neues Projekt: nach Bestätigung genau ein Verlaufseintrag */
    API.newProject = async function (skipConfirm) {
      const DL = window.DotLab; if (!DL) return false; const hk = DL.zoneHooks;
      const why = blocked(DL); if (why) { hk.toast(why, true); return false; }
      if (!skipConfirm && !(await confirmDlg(tr('Neues Projekt?'), tr('Einstellungen, Effekte, Zonen, Ebenen und Zeitleisten gehen auf Anfang. Das Bild bleibt. Mit Rückgängig (Strg+Z) holst du alles zurück.'), tr('Neues Projekt')))) return false;
      hk.commit();
      const S = DL.S, st = projectState(S, window.DotOriginal ? DotOriginal.fresh(DL.defaults()) : DL.defaults());   /* Leisten A: Neues Projekt beginnt im Original-Zustand */
      S.layers.forEach(L => { const m = DL.MEDIA[L.uid]; if (m && m.clip && m.clip.A) { m.clip.A.pause(); m.clip.B.pause(); } });
      if (DL.stage && DL.stage.select) { try { DL.stage.select(null); } catch (e) { /* ignore */ } }
      DL.applyState(st, false);
      if (DL.S.frame.autoCenter && DL.S.src.kind === 'image') DL.autoCenter(true);
      hk.invalidate(); hk.commit(); hk.refresh();
      hk.toast(tr('Neues Projekt – Strg+Z holt den alten Stand zurück'));
      return true;
    };
    API.actions = function (DL) {
      return [{ label: tr('Neues Projekt'), hint: tr('Datei'), keys: 'neu projekt zuruecksetzen leeren anfang alles standard', run: () => API.newProject() },
        { label: tr('Bildkorrektur auf Standard'), hint: tr('Bild'), keys: 'bild korrektur licht farbe zuruecksetzen standard', run: () => API.adj(DL) }];
    };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotReset = API;
  if (typeof window !== 'undefined') window.DotReset = API;
})(typeof self !== 'undefined' ? self : this);
