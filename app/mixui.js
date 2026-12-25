'use strict';
/* DOT LAB - Stufe 12 F, J1/J9, Stufe 14 M1: Karte "Mischpult" (window.DotMixUI). Die Rechnung steht in mixer.js (zwei Looks, Zeitreise) und mixn.js (drei bis vier Looks), hier nur die Bedienung.
   Ein Mischer: "Looks mischen" mit 2, 3 oder 4 Looks.
     2 Looks   dein aktueller Stil (A) und ein Look B mit einem Schieber (S.mix.look, S.mix.amt)
     3 / 4     Misch-Feld (ctlmix.js): Looks an den Ecken, ein Punkt mischt stufenlos (S.mix.n = { on, shape, looks, w })
     "Mischung beenden" schaltet beides aus. Darunter die Zeitreise: ein Schieber 1900-2030 ueber sieben Epochen-Looks (zwei Nachbarn werden gemischt).
   Zustand: S.mix = { look, amt, era, year, n? }, unveraendert gegenueber Stufe 13. Jede Aenderung ist ein Undo-Schritt (Schieber: einer, wenn er stillsteht). */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B2: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);   /* i18n-done */
  const DM = root.DotMix;
  let H = null, want2 = false;   /* want2: "2 Looks" ist gewaehlt, Look B noch nicht */
  const init = hooks => { H = hooks; };
  /* Look-Auswahl: alle Looks nach Kennung, K = Baukasten */
  function lookOptions() {
    const list = DM.entries().slice().sort((a, b) => String(a.code).localeCompare(String(b.code)));
    return [['', tr('Kein zweiter Look')]].concat(list.map(e => [e.id, e.code + ' · ' + tr(e.name)]));
  }
  /* Vorschau je Ecke: der Look allein am eigenen Bild (thumbOne). Stufe 14 M2: Raster und Linien haengen von der Rechengroesse ab (bei 160 px Breite wirkte der aktuelle Stil
     fast weiss, auf der Buehne dunkel; Feldbild und Ergebnis passten nicht zusammen). Darum wird bei halber Bildgroesse gerechnet (hoechstens 640 px) und stufenweise auf die Kachel verkleinert. */
  const tileThumb = (id, cv, w, hh, i) => {
    const entry = id ? DM.entries().find(e => e.id === id) : { kind: 'state', data: H.S() };
    if (!entry) { cv.width = w; cv.height = hh; return null; }
    const ref = H.ref(), bw = Math.max(w, Math.min(640, Math.round(ref[0] * 0.5))), bh = Math.max(hh, Math.round(bw * hh / w)), big = cv.ownerDocument.createElement('canvas');
    return H.mixnThumb(entry, big, { w: bw, h: bh, t: 2, tag: 'mixn' + i }).then(() => {
      let src = big, sw = bw, sh = bh;
      while (sw / 2 >= w) { const nw = Math.round(sw / 2), nh = Math.round(sh / 2), c2 = cv.ownerDocument.createElement('canvas'); c2.width = nw; c2.height = nh; const x2 = c2.getContext('2d'); x2.imageSmoothingQuality = 'high'; x2.drawImage(src, 0, 0, nw, nh); src = c2; sw = nw; sh = nh; }
      cv.width = w; cv.height = hh; const x = cv.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, w, hh);
    }, () => {});
  };
  /* Anzahl der Looks, die gerade mischen: 0 = aus */
  function modeOf(S) {
    const n = S.mix && S.mix.n;
    if (n && n.on && window.DotMixN) return window.DotMixN.SHAPES[window.DotMixN.sanitize(n).shape].n;
    return (S.mix && S.mix.look) || want2 ? 2 : 0;
  }
  const modeNote = k => (k ? tr('{n} Looks', { n: k }) : tr('aus'));
  /* Zustand der Mischung aendern: ein Verlaufsschritt, danach Karte neu aufbauen */
  function change(fn) {
    H.mixnBegin(); const S = H.S(); if (!S.mix) S.mix = { look: '', amt: 0, era: false, year: 1965 };
    fn(S.mix); H.invalidate(); H.mixnEnd(); H.refresh(['mix']);
  }
  /* auf 3 oder 4 Looks umschalten: vorhandenes Feld behalten (Form wechseln), sonst aus Look B und Mischung starten oder mit Startgewichten neu anlegen */
  function toField(m, k, opts) {
    const MN = root.DotMixN, shape = k === 4 ? 'quad' : 'tri', ids = opts.map(o => o[0]);
    let n = m.n ? MN.setShape(m.n, shape) : null;
    if (!n || !n.looks.some(x => x)) {
      const looks = MN.pickLooks(ids, MN.SHAPES[shape].n, m.look ? [m.look] : []);
      n = Object.assign(MN.defaults(shape), { looks, w: MN.startWeights(shape) });
      if (m.look && m.amt > 0) { looks[1] = m.look; const a = Math.min(1, m.amt), w = new Array(looks.length).fill(0); w[0] = 1 - a; w[1] = a; n.w = MN.normalize(w, looks.length); }
    } else {
      const taken = n.looks.filter(x => x);
      n.looks = n.looks.map((x, i) => (x === '' && i > 0 ? MN.pickLooks(ids, 2, taken)[1] : x));
      if (n.w.every(v => v < 0.002)) n.w = MN.startWeights(shape);
    }
    n.on = true; m.n = n;
  }
  /* zurueck auf 2 Looks: der staerkste fremde Look wird Look B (falls noch keiner gewaehlt ist), die Mischung aus dem Anteil der uebrigen */
  function toPair(m) {
    const MN = root.DotMixN, n = m.n && MN ? MN.sanitize(m.n) : null;
    if (n && n.on && !(m.look && m.amt > 0)) {
      let k = -1; n.looks.forEach((id, i) => { if (id && (k < 0 || n.w[i] > n.w[k])) k = i; });
      if (k >= 0) { m.look = n.looks[k]; const own = n.looks.reduce((a, id, i) => (id === '' ? a + n.w[i] : a), 0); m.amt = Math.min(1, Math.max(0.05, 1 - own)); }
    }
    if (m.n) m.n.on = false;
  }
  function buildField(par, g) {
    const MN = root.DotMixN, CM = root.DotCtlMix;   /* ctlmix.js laedt nach mixui.js: erst beim Bauen aufloesen */
    const S = H.S(), h = H.h, opts = lookOptions().slice(1);
    if (!MN || !CM || !CM.create || !H.mixnThumb) { g.append(h('p', { class: 'hint', text: tr('Das Misch-Feld ist nicht verfügbar.') })); return; }
    const st = MN.sanitize(S.mix.n);
    const ref = H.ref(), pw = 160, ph = Math.max(60, Math.round(pw * ref[1] / ref[0])), host = h('div', { class: 'mixn-host' });
    g.append(host);
    const put = n => { const S2 = H.S(); if (!S2.mix) S2.mix = { look: '', amt: 0, era: false, year: 1965 }; S2.mix.n = n; };
    /* Vorschauen erst rechnen, wenn das Feld zu sehen ist (Karte offen): jede Kachel ist ein Render-Durchlauf, der zustandsbehaftete Effekte (Konturfluss u. a.) beruehrt */
    let shown = typeof IntersectionObserver === 'undefined', fld = null;
    fld = CM.create({ host, state: st, previewSize: [pw, ph], shapeSwitch: false, choices: () => opts.map(o => ({ id: o[0], name: o[1] })),
      renderTile: (id, cv, i) => (shown ? tileThumb(id, cv, pw, ph, i) : null),
      onBegin: () => H.mixnBegin(),
      onChange: n => { put(n); H.invalidate(); },
      onCommit: n => { put(n); H.mixnEnd(); } });
    if (!shown) { const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { shown = true; io.disconnect(); fld.refreshTiles(); } }); io.observe(host); }
  }
  function build(par) {
    if (!H || !DM) return;
    const S = H.S(), h = H.h;
    if (!S.mix) S.mix = { look: '', amt: 0, era: false, year: 1965 };
    const era = !!S.mix.era, k = modeOf(S), opts = lookOptions().slice(1);
    let g = H.group(par, tr('Looks mischen'), true, era ? tr('Zeitreise hat Vorrang') : modeNote(k));
    if (!opts.length) { g.append(h('p', { class: 'hint', text: tr('Die Look-Bibliothek ist noch nicht geladen.') })); }
    else {
      g.append(h('p', { class: 'hint', text: k ? tr('Dein aktueller Stil bleibt unverändert; gemischt wird nur das Bild. Der Export zeigt dasselbe Bild wie die Vorschau.') : tr('Wie viele Looks sollen ineinander laufen? Dein aktueller Stil ist einer davon.') }));
      const wrap = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': tr('Anzahl der Looks') });
      [2, 3, 4].forEach(c => {
        const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(k === c), text: tr('{n} Looks', { n: c }) });
        b.addEventListener('click', () => { if (k === c) return; change(m => { if (c === 2) { want2 = true; toPair(m); } else { want2 = false; toField(m, c, opts); } }); });
        wrap.append(b);
      });
      g.append(h('div', { class: 'row' }, wrap));
      if (era) g.append(h('p', { class: 'hint', text: tr('Die Zeitreise ist an und ersetzt diese Mischung, solange sie läuft.') }));
      if (k === 2) {
        H.select(g, 'mix.look', tr('Look B'), lookOptions(), () => { if (S.mix.look && !(S.mix.amt > 0)) S.mix.amt = 0.5; want2 = !S.mix.look; H.refresh(['mix']); });
        H.slider(g, 'mix.amt', tr('Mischung'), 0, 1, 0.01, { def: 0, fmt: v => (v > 0 ? Math.round(v * 100) + ' % B' : tr('nur dein Stil')) });
      } else if (k >= 3) buildField(par, g);
      if (k) g.append(h('div', { class: 'btns' }, H.btn(tr('Mischung beenden'), () => { want2 = false; change(m => { m.look = ''; m.amt = 0; if (m.n) m.n.on = false; }); }, 'sm', tr('Alle Looks außer deinem aktuellen Stil wieder entfernen'))));
    }
    g = H.group(par, tr('Stil-Zeitreise'), true, era ? DM.label(S.mix.year) : tr('aus'));
    H.toggle(g, 'mix.era', tr('Zeitreise'), () => H.refresh(['mix']));
    H.slider(g, 'mix.year', tr('Jahr'), 1900, 2030, 1, { def: 1965, noMod: true, fmt: v => String(Math.round(v)) });
    g.append(h('p', { class: 'hint', text: DM.ERAS.map(e => e.year + ' ' + tr(e.name)).join(' · ') + tr('. Zwischen zwei Epochen wird gemischt.') }));
  }
  const API = { init, build, card: true, modeOf };
  root.DotMixUI = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : this);
