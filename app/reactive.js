'use strict';
/* DOT LAB - Phase 5 I9: Reaktives Wallpaper, Teil Tageszeit (window.DotTime).
   Dritte Modulationsart neben Bewegung (LFO, Audio) und Feld: der Regler folgt der Uhr des Computers (Ortszeit).
   Zustand (additiv, im bestehenden S.mod, keine neue STATE_VERSION noetig):
     S.mod[pfad] = { shape:'time', amp, rate, tf:'sun'|'day'|'win', from, to, inv }
     shape:'time' ist das Kennzeichen (rate bleibt nur der Form halber, damit alter Code mit m.rate nicht stolpert).
     tf   = Tageskurve: sun = hell mittags / dunkel nachts (Sonnenstand-aehnlich), day = linear 0 Uhr bis 24 Uhr,
            win = Zeitraum von-bis (Stunden 0-24, ueber Mitternacht moeglich, 1 Stunde weiche Kante).
     inv  = Kurve umkehren (nachts stark).  amp = Staerke wie beim LFO: v = Regler + kurve * amp * Spanne.
   Die Uhr ist ueberschreibbar: DotTime.now = () => new Date(2026, 0, 1, 6, 0)  (Tests). Auch Zahlen (ms) sind erlaubt.
   watch() meldet hoechstens einmal pro Minute "neu rendern", damit das Wallpaper nicht dauernd zeichnen muss.
   Teil 1: reine Funktionen (per Node testbar). Teil 2: Oberflaeche fuer das Modulationsfenster. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B2: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);   /* i18n-done */
  const TFS = [['sun', tr('Sonne')], ['day', tr('Tag')], ['win', tr('Zeitraum')]];
  const TF_HINT = { sun: tr('Dunkel um Mitternacht, am hellsten mittags um 12 Uhr.'), day: tr('Steigt gleichmäßig von 0 Uhr (0 %) bis 24 Uhr (100 %).'), win: tr('Voll im gewählten Zeitraum, außerhalb aus. Die Kanten sind eine Stunde weich.') };
  const EDGE = 0.5;   /* halbe Kantenbreite des Zeitraums in Stunden */
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
  const API = { now: () => new Date(), TFS, TF_HINT, EDGE };

  /* ---------- Teil 1 ---------- */
  const isTime = m => !!m && typeof m === 'object' && m.shape === 'time';
  /* Stunden seit Mitternacht (0 bis <24, mit Bruchteil) aus Date, ms oder der ueberschreibbaren Uhr */
  function hours(d) {
    if (d == null) d = API.now();
    if (typeof d === 'number') d = new Date(d);
    return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
  }
  const smooth = x => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
  /* Tageskurve 0 bis 1 zur Stunde hr. 24 gilt wie 0 Uhr bei sun/win, bei day ist 24 das Ende (1). */
  function curve(tf, hr, from, to) {
    hr = num(hr, 0);
    if (tf === 'day') return clamp(hr / 24, 0, 1);
    if (tf === 'win') {
      const a = ((num(from, 8) % 24) + 24) % 24, b = ((num(to, 20) % 24) + 24) % 24;
      const len = (b - a + 24) % 24;
      if (len === 0) return 1;                          /* von = bis: ganzer Tag */
      const pos = (((hr - a) % 24) + 24) % 24;
      const dIn = pos <= len ? Math.min(pos, len - pos) : -Math.min(pos - len, 24 - pos);
      return smooth((dIn + EDGE) / (2 * EDGE));
    }
    return 0.5 - 0.5 * Math.cos(2 * Math.PI * hr / 24);
  }
  /* Wert der Quelle (0 bis 1) fuer einen Eintrag; hr = Stunde oder aktuelle Uhr */
  function value(m, hr) {
    const v = curve(m && m.tf, hr == null ? hours() : hr, m && m.from, m && m.to);
    return m && m.inv ? 1 - v : v;
  }
  /* Neuer Eintrag mit sinnvollen Standardwerten: Sonnenkurve, halbe Staerke */
  const make = () => ({ shape: 'time', tf: 'sun', amp: 0.5, rate: 0.25, from: 8, to: 20, inv: false });
  /* Kaputte oder fehlende Angaben auf Standard bringen (Eintrag bleibt gueltig) */
  function normalize(m) {
    const o = Object.assign({}, m || {});
    o.shape = 'time';
    if (!TFS.some(t => t[0] === o.tf)) o.tf = 'sun';
    o.amp = clamp(num(o.amp, 0.5), 0.02, 1);
    o.rate = num(o.rate, 0.25);
    o.from = clamp(num(o.from, 8), 0, 24); o.to = clamp(num(o.to, 20), 0, 24);
    o.inv = !!o.inv;
    return o;
  }
  const pad2 = n => (n < 10 ? '0' : '') + n;
  function clock(hr) {   /* 14.5 -> "14:30" */
    let t = Math.round(num(hr, 0) * 60); t = ((t % 1440) + 1440) % 1440;
    return pad2(Math.floor(t / 60)) + ':' + pad2(t % 60);
  }
  const clockEnd = hr => (hr >= 24 ? '24:00' : clock(hr));
  function summary(m) {
    const n = normalize(m), nm = { sun: tr('Sonne'), day: tr('Tag'), win: clock(n.from) + '–' + clockEnd(n.to) };
    return tr('Tageszeit · {name}{inv} · {amp}%', { name: nm[n.tf], inv: n.inv ? tr(' (umgekehrt)') : '', amp: Math.round(n.amp * 100) });
  }
  /* Zeitstempel in Minuten: aendert sich, wenn eine Minute vergangen ist */
  const minuteKey = () => Math.floor(hours() * 60 + 1e-9);
  let lastKey = null, lastCheck = -1e12;
  /* true, wenn in mods ein Zeit-Eintrag steht und seit dem letzten Aufruf eine neue Minute begonnen hat.
     perfNow (optional, ms) begrenzt die Pruefung auf einmal pro Sekunde. */
  function watch(mods, perfNow) {
    if (perfNow != null) { if (perfNow - lastCheck < 1000) return false; lastCheck = perfNow; }
    let any = false;
    for (const k in mods) if (isTime(mods[k])) { any = true; break; }
    if (!any) { lastKey = null; return false; }
    const key = minuteKey(), ch = lastKey !== null && key !== lastKey;
    lastKey = key; return ch;
  }
  const reset = () => { lastKey = null; lastCheck = -1e12; };

  /* ---------- Teil 2: Oberflaeche ---------- */
  let uidN = 0;
  /* ctx: { h, btn }  o: { changed(), rebuild() } -> Liste von Elementen fuer das Modulationsfenster */
  function panel(ctx, m, o) {
    const h = ctx.h, id = 'tz' + (uidN++), out = [];
    out.push(h('p', { class: 'hint', text: tr('Der Regler folgt der Uhr dieses Computers (Ortszeit).') }));
    const seg = h('div', { class: 'seg tz-forms', role: 'radiogroup', 'aria-label': tr('Tageskurve') });
    TFS.forEach(t => {
      const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(m.tf === t[0]), text: t[1] });
      b.addEventListener('click', () => { if (m.tf === t[0]) return; m.tf = t[0]; o.changed(); o.rebuild(); });
      seg.append(b);
    });
    out.push(seg);
    out.push(h('p', { class: 'hint', text: TF_HINT[m.tf] || TF_HINT.sun }));
    const cv = h('canvas', { class: 'tz-curve', width: 288, height: 56, role: 'img', 'aria-label': tr('Verlauf über 24 Stunden') });
    const readout = h('p', { class: 'tz-now', role: 'status' });
    const upd = () => {
      const hr = hours(), v = value(m, hr);
      readout.textContent = tr('Jetzt {zeit} Uhr · Wert {wert} %', { zeit: clock(hr), wert: Math.round(v * 100) });
      const g = cv.getContext && cv.getContext('2d'); if (!g) return;
      const W = cv.width, H = cv.height, cs = getComputedStyle(document.documentElement);
      g.clearRect(0, 0, W, H);
      g.fillStyle = cs.getPropertyValue('--paper3') || '#888'; g.fillRect(0, 0, W, H);
      g.strokeStyle = cs.getPropertyValue('--ink2') || '#888'; g.lineWidth = 1;
      [6, 12, 18].forEach(x => { g.beginPath(); g.moveTo(x / 24 * W + 0.5, 0); g.lineTo(x / 24 * W + 0.5, H); g.stroke(); });
      g.strokeStyle = cs.getPropertyValue('--ink') || '#000'; g.lineWidth = 2; g.beginPath();
      for (let i = 0; i <= 96; i++) { const x = i / 96 * W, y = H - 4 - value(m, i / 96 * 24) * (H - 8); if (i) g.lineTo(x, y); else g.moveTo(x, y); }
      g.stroke();
      g.fillStyle = cs.getPropertyValue('--accent') || '#f00'; g.fillRect(Math.min(W - 3, hr / 24 * W), 0, 3, H);
    };
    out.push(cv, readout);
    const slider = (lab, key, min, max, step, fmt) => {
      const sid = id + key, cur = m[key];
      const inp = h('input', { type: 'range', id: sid, min, max, step, value: cur, 'aria-label': lab });
      const outp = h('output', { for: sid, text: fmt(cur) });
      inp.addEventListener('input', () => { m[key] = +inp.value; outp.textContent = fmt(+inp.value); upd(); o.changed(); });
      return h('div', { class: 'row' }, h('label', { for: sid, text: lab }), outp, h('div', { class: 'sl plain' }, inp));
    };
    if (m.tf === 'win') {
      out.push(slider(tr('Von'), 'from', 0, 24, 0.5, clock));
      out.push(slider(tr('Bis'), 'to', 0, 24, 0.5, clockEnd));
    }
    out.push(slider(tr('Stärke'), 'amp', 0.02, 1, 0.01, v => Math.round(v * 100) + '%'));
    const iid = id + 'inv', inv = h('input', { type: 'checkbox', id: iid, checked: !!m.inv, role: 'switch' });
    inv.addEventListener('change', () => { m.inv = inv.checked; upd(); o.changed(); });
    out.push(h('div', { class: 'row inline tog' }, h('label', { for: iid, text: tr('Umkehren (nachts stark)') }), inv));
    out.push(h('p', { class: 'hint', text: tr('Im Live-Hintergrund wird das Bild nur einmal pro Minute neu berechnet, solange sonst nichts läuft.') }));
    upd();
    return out;
  }

  Object.assign(API, { isTime, hours, curve, value, make, normalize, clock, summary, watch, reset, panel });
  root.DotTime = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : this);
