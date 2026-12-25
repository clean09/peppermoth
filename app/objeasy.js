'use strict';
/* DOT LAB - Stufe 8 B2 (B10): Einfach-Modus in drei Schritten (window.DotObjEasy).
   Ein Streifen ueber den Karten, nur in der Einfach-Ansicht: 1 Bild oeffnen oder hineinziehen, 2 Motiv anklicken (Freistellen, danach Trennen),
   3 Look waehlen und sagen, wo er wirkt: Motiv, Hintergrund oder Beides. Der Look kommt aus der vorhandenen Look-Auswahl (D.LOOKS);
   Motiv = das abgetrennte Objekt "Motiv" (eigener Look), Hintergrund = das Projekt. Keine neue Logik fuer Looks: nur Haken auf Bestehendes.
   Teil 1 (rein): stepState. Teil 2 (Browser): Streifen bauen und nachfuehren. */
(function (root) {
  /* i18n-done: WHERE bleibt Deutsch (Quelle), die Anzeige uebersetzt mit tr() */
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B3: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);
  const isSubject = L => !!L && L.follow && L.shape && L.shape.zone === 'subject' && L.role === 'top';
  // Wo steht der Nutzer? opened = ein Bild oder Video ist Quelle; subject = das abgetrennte Motiv-Objekt (oder null)
  /* 8b C: das Beispielbild (Start ohne Bild) zaehlt nicht als geoeffnetes Bild */
  const isOpen = H => !!H.opened() && !(window.DotStage && DotStage.demoSource && DotStage.demoSource());
  function stepState(S, opened) {
    const sub = ((S && S.layers) || []).filter(isSubject).pop() || null;
    const step = !opened ? 1 : !sub ? 2 : 3;
    return { opened: !!opened, subject: sub, step };
  }
  const API = { isSubject, stepState };

  let H = null, box = null, where = 'both', chips = null;
  const WHERE = [['motiv', 'Motiv'], ['bg', 'Hintergrund'], ['both', 'Beides']];

  function apply(i) {
    const S = H.S(), st = stepState(S, isOpen(H));
    if (!st.opened) { H.toast(tr('Erst ein Bild öffnen (Schritt 1).'), true); return; }
    if (where !== 'bg' && !st.subject) { H.toast(tr('Erst das Motiv anklicken (Schritt 2), dann bekommt es einen eigenen Look.'), true); return; }
    if (where !== 'bg') H.objectLook(st.subject, i);
    if (where !== 'motiv') H.projectLook(i);
    H.invalidate(); H.commit(); update();
  }
  function build() {
    const h = H.h;
    const num = (n, t, on, done) => h('span', { class: 'oe-n' + (on ? ' on' : '') + (done ? ' done' : ''), 'aria-hidden': 'true', text: done ? null : String(n) }, done ? DotIcons.el('check') : null);
    const st = stepState(H.S(), isOpen(H));
    box.textContent = '';
    const row = (n, title, hint, ctl) => h('li', { class: 'oe-row' + (st.step === n ? ' now' : '') + (st.step > n ? ' done' : '') },
      num(n, title, st.step === n, st.step > n), h('div', { class: 'oe-t' }, h('b', { text: title }), h('small', { text: hint })), ctl || null);
    const b1 = H.btn(tr(st.opened ? 'Anderes Bild' : 'Bild öffnen'), () => H.openFile(), 'small' + (st.step === 1 ? ' primary' : ''), tr('Bild oder Video öffnen (oder auf die Vorschau ziehen)'));
    const b2 = H.btn(tr(st.subject ? 'Motiv neu wählen' : 'Motiv anklicken'), () => H.pickSubject(), 'small' + (st.step === 2 ? ' primary' : ''), tr('Das Motiv freistellen: im Editor auf das Motiv klicken, dann wird es vom Hintergrund getrennt'));
    const seg = h('div', { class: 'seg oe-seg', role: 'radiogroup', 'aria-label': tr('Wo soll der Look wirken?') });
    WHERE.forEach(w => {
      const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(where === w[0]), text: tr(w[1]), title: w[0] === 'motiv' ? tr('Nur das Motiv bekommt den Look') : w[0] === 'bg' ? tr('Nur der Hintergrund (das Projekt) bekommt den Look') : tr('Motiv und Hintergrund bekommen denselben Look') });
      b.addEventListener('click', () => { where = w[0]; build(); }); seg.append(b);
    });
    chips = h('div', { class: 'oe-chips', role: 'group', 'aria-label': tr('Look wählen') });
    H.looks().slice(0, 12).forEach((lk, i) => { const c = h('button', { type: 'button', class: 'oe-chip', text: tr(lk.name), title: tr('Look „{name}“ anwenden', { name: tr(lk.name) }) }); c.addEventListener('click', () => apply(i)); chips.append(c); });
    const more = H.btn(tr('Mehr Looks …'), () => H.openLibrary(), 'small ghost', tr('Die ganze Stil-Bibliothek'));
    const ol = h('ol', { class: 'oe-list' },
      row(1, tr('Bild hineinziehen oder öffnen'), tr(st.opened ? 'Dein Bild ist da.' : 'Auf die Vorschau ziehen oder öffnen.'), b1),
      row(2, tr('Motiv anklicken'), tr(st.subject ? 'Das Motiv ist getrennt vom Hintergrund.' : 'Freistellen, dann trennt Peppermoth Motiv und Hintergrund.'), b2),
      row(3, tr('Look wählen: wo?'), tr('Motiv und Hintergrund bekommen je einen eigenen Look.')));
    box.append(h('header', { class: 'oe-h' }, h('b', { text: tr('In drei Schritten') }), h('small', { text: tr('Einfach') })), ol, seg, chips, h('div', { class: 'oe-more' }, more));
  }
  let sig = '';
  function update() {
    if (!H || !box) return;
    const st = stepState(H.S(), isOpen(H)), s = st.step + ':' + (st.subject ? st.subject.uid : '') + ':' + where + ':' + H.looks().length;
    if (s === sig) return; sig = s; build();
  }
  function init(hooks) {
    H = hooks;
    box = H.h('section', { class: 'oe-steps', 'aria-label': tr('In drei Schritten zum Bild') });
    const pn = document.getElementById('panels'); if (pn) pn.prepend(box);
    build(); sig = '';
    update();
  }
  Object.assign(API, { init, update, where: () => where, setWhere: w => { where = w; sig = ''; update(); } });
  root.DotObjEasy = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : this);
