'use strict';
/* DOT LAB - Stufe 12 G, M21: Transparenter Export (window.DotAlpha).
   Der Grafikkontext bleibt ohne Alpha (alpha:false) und die Stufen schreiben volle Deckkraft. Die Transparenz entsteht erst beim Auslesen:
   Die Maske (Motiv aus dem Freistellen oder eine Zone, jeweils im Ausgaberaum wie die Vorschau platziert, über E.maskRT aus masks.js) wird als Alpha-Kanal
   an das gelesene Bild gehängt. "Außerhalb" = Alpha 0 außerhalb der Maske; "Umkehren" vertauscht. Nur PNG und WebP (JPG kennt keine Transparenz).
   Video ohne Alpha (bewusst): MP4 (H.264) kennt keine Transparenz, der WebM-Weg (MediaRecorder und WebCodecs) schreibt hier kein Alpha und die Vorschau-Pipeline ist
   ohne Alpha; es gilt nur das Einzelbild.
   Teil 1 ist rein (Node-Test tests/alphaexp.test.js), Teil 2 braucht Browser und Engine. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B2: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);   /* i18n-done */
  /* ---------- Teil 1: rein ---------- */
  /* Alpha-Bytes (oben nach unten, W*H) aus einem Maskenbild (RGBA, GL-Zeilenfolge unten nach oben, Wert im roten Kanal) */
  function alphaFromMask(px, W, H, inv) {
    const a = new Uint8ClampedArray(W * H), row = W * 4;
    for (let y = 0; y < H; y++) {
      const s = (H - 1 - y) * row;
      for (let x = 0; x < W; x++) { const v = px[s + x * 4]; a[y * W + x] = inv ? 255 - v : v; }
    }
    return a;
  }
  /* Alpha in ein ImageData-Bytefeld (oben nach unten) schreiben; Farbe bleibt (gerade, nicht vormultipliziert) */
  function putAlpha(data, alpha) { for (let i = 0; i < alpha.length; i++) data[i * 4 + 3] = alpha[i]; return data; }
  /* Format mit Alpha? */
  const formatHasAlpha = fmt => fmt === 'png' || fmt === 'webp';
  /* Wahl "Hintergrund transparent": 'off' | 'subject' | Zonen-ID */
  function spec(choice, inv) { return !choice || choice === 'off' ? null : { src: choice, inv: !!inv, soft: 0 }; }
  const API = { alphaFromMask, putAlpha, formatHasAlpha, spec };

  /* ---------- Teil 2: Browser ---------- */
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    /* Auswahl: ctx = { h, S, EXP } */
    API.row = function (ctx) {
      const E = ctx.EXP, S = ctx.S, id = 'expAlpha';
      const sel = ctx.h('select', { id, 'aria-label': tr('Hintergrund transparent') });
      const opts = [['off', tr('Aus')], ['subject', tr('Außerhalb des Motivs')]].concat((S.zones || []).map(z => [z.id, tr('Außerhalb der Zone „{v}“', { v: (z.name || z.id) })]));
      opts.forEach(o => sel.append(ctx.h('option', { value: o[0], text: o[1] })));
      sel.value = opts.some(o => o[0] === E.alpha) ? E.alpha : 'off'; if (sel.value === 'off') E.alpha = 'off';
      const iid = 'expAlphaInv', inv = ctx.h('input', { type: 'checkbox', id: iid, checked: !!E.alphaInv, role: 'switch' });
      sel.onchange = () => { E.alpha = sel.value; inv.disabled = sel.value === 'off'; };
      inv.onchange = () => { E.alphaInv = inv.checked; }; inv.disabled = sel.value === 'off';
      return ctx.h('div', {}, ctx.h('div', { class: 'row' }, ctx.h('label', { for: id, text: tr('Hintergrund transparent') }), sel),
        ctx.h('div', { class: 'row inline tog' }, ctx.h('label', { for: iid, text: tr('Umkehren (Motiv transparent)') }), inv),
        ctx.h('p', { class: 'hint', text: tr('Nur PNG und WebP. Die Maske ist das freigestellte Motiv oder eine Zone; weicher Rand: dort einstellen. Video bleibt ohne Transparenz.') }));
    };
    /* Vor dem Rendern prüfen; false = Export abbrechen (Hinweis ist gezeigt) */
    API.check = function (c) {
      const E = c.EXP; if (!E.alpha || E.alpha === 'off') return true;
      if (!formatHasAlpha(E.fmt)) { c.toast(tr('JPG kennt keine Transparenz. Bitte PNG oder WebP wählen oder „Hintergrund transparent“ ausschalten.'), true); return false; }
      if (!c.eng.maskAvail(spec(E.alpha, E.alphaInv), c.R)) { c.toast(E.alpha === 'subject' ? tr('Transparenz: Es ist noch kein Motiv freigestellt. Erst „Motiv freistellen“.') : tr('Transparenz: Diese Zone ist nicht mehr da.'), true); return false; }
      return true;
    };
    /* Alpha an das gelesene Bild (Canvas c.canvas, Ausgabegröße c.res.W x c.res.H) hängen */
    API.apply = function (c) {
      const E = c.EXP, sp = spec(E.alpha, E.alphaInv); if (!sp || !formatHasAlpha(E.fmt)) return false;
      const W = c.res.W, H = c.res.H, rt = c.eng.maskRT(c.R, { src: sp.src, inv: false, soft: 0 }, W, H, c.k || 1, s => 'x' + s);
      if (!rt) return false;
      const a = alphaFromMask(c.eng.read(rt), W, H, sp.inv), x = c.canvas.getContext('2d'), img = x.getImageData(0, 0, W, H);
      putAlpha(img.data, a); x.putImageData(img, 0, 0);
      return true;
    };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotAlpha = API;
  if (typeof window !== 'undefined') window.DotAlpha = API;
})(typeof self !== 'undefined' ? self : this);
