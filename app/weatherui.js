'use strict';
/* DOT LAB - Stufe 10 B: Karte "Wetter" (window.DotWeatherUI). Das Wetter selbst steht in weather.js, Teilchen und Schwarm in particles.js.

   Karte:  eine Auswahl (Kacheln mit Bildzeichen: Kein Wetter, Brise, Regen, Schnee, Sturm, Nebel, Gewitter) und ein Regler "Stärke" (alles stetig).
           Aufklappbar "Mehr": Hindernis (Motiv oder Zone: Regen spritzt an der Kontur, Schnee bleibt oben liegen) und Startwert.
           Abschnitt "Schwarm" (eigener Schalter, unabhängig vom Wetter): Art (Falter, Vögel, Punkte), Dichte, Farbe, Verhalten (Ausweichen oder Sammeln) und Woran (Motiv oder Zone).
   Zustand: S.weather = { id, str, seed, obst, mode, swarm: { on, kind, dens, color, obst } } - fehlende Felder fuellt DotWeather.ensure beim Bauen der Karte. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B4: Node-Tests */
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const DW = root.DotWeather;
  let H = null, uidN = 0;
  /* kleine Bildzeichen (Haarlinien in Tinte), bewusst schlicht */
  function glyph(cv, id) {
    const c = cv.getContext('2d'), w = cv.width, h = cv.height, ink = (getComputedStyle(document.documentElement).getPropertyValue('--ink') || '#141210').trim();
    c.clearRect(0, 0, w, h); c.strokeStyle = ink; c.fillStyle = ink; c.lineWidth = 1.5; c.lineCap = 'round';
    const line = (a, b, d, e) => { c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.stroke(); };
    if (id === 'none') line(w * 0.3, h * 0.5, w * 0.7, h * 0.5);
    else if (id === 'brise') [0.3, 0.5, 0.7].forEach((y, i) => { c.beginPath(); c.moveTo(w * 0.12, h * y); c.bezierCurveTo(w * 0.35, h * (y - 0.18), w * 0.55, h * (y + 0.18), w * (0.8 - i * 0.06), h * y); c.stroke(); });
    else if (id === 'regen' || id === 'sturm' || id === 'gewitter') {
      const sl = id === 'sturm' ? 0.34 : 0.16, n = id === 'sturm' ? 6 : 5;
      for (let i = 0; i < n; i++) { const x = w * (0.16 + i * 0.14), y = h * (0.2 + (i % 2) * 0.2); line(x, y, x - w * sl * 0.35, y + h * 0.36); }
      if (id === 'gewitter') { c.beginPath(); c.moveTo(w * 0.55, h * 0.06); c.lineTo(w * 0.42, h * 0.5); c.lineTo(w * 0.58, h * 0.5); c.lineTo(w * 0.44, h * 0.94); c.stroke(); }
      if (id === 'sturm') { c.beginPath(); c.moveTo(w * 0.1, h * 0.86); c.bezierCurveTo(w * 0.3, h * 0.7, w * 0.5, h * 1.0, w * 0.9, h * 0.8); c.stroke(); }
    } else if (id === 'schnee') {
      [[0.25, 0.3], [0.5, 0.2], [0.75, 0.35], [0.38, 0.62], [0.64, 0.7], [0.15, 0.78], [0.86, 0.8]].forEach(p => { c.beginPath(); c.arc(w * p[0], h * p[1], 2.1, 0, 6.2832); c.fill(); });
    } else if (id === 'nebel') [0.28, 0.48, 0.68].forEach((y, i) => { c.globalAlpha = 0.5 + i * 0.25; line(w * (0.14 + i * 0.07), h * y, w * (0.86 - i * 0.05), h * y); c.globalAlpha = 1; });
  }
  const zoneOptions = () => [['none', tr('Keins')], ['subject', tr('Motiv')]].concat((H.S().zones || []).map(z => [z.id, z.name || z.id]));
  function build(par) {
    if (!H) return;
    const S = H.S(), h = H.h, W = DW.ensure(S.weather || (S.weather = DW.defaults())), more = () => H.refresh(['weather']);
    const pick = id => { H.commit(); H.onSet('weather.id', id); H.commit(); more(); };
    const grid = h('div', { class: 'wx-grid', role: 'radiogroup', 'aria-label': tr('Wetter') });
    DW.KINDS.forEach(k => {
      const cv = h('canvas', { class: 'wx-ic', width: 72, height: 44, 'aria-hidden': 'true' });
      const b = h('button', { type: 'button', class: 'wx-tile', role: 'radio', 'aria-checked': String(W.id === k[0]), title: tr(k[1]) }, cv, h('span', { text: tr(k[1]) }));
      b.addEventListener('click', () => pick(k[0]));
      grid.append(b); glyph(cv, k[0]);
    });
    par.append(grid);
    H.slider(par, 'weather.str', tr('Stärke'), 0, 1, 0.01);
    /* Stufe 10 E (P6): Einfach-Modus zeigt nur Auswahl, Stärke und den Windstoß-Schalter (Klasse wx-easy); der Rest (wx-full) bleibt dem Studio. Umschalten ist reines CSS. */
    const easy = h('div', { class: 'wx-easy' }), full = h('div', { class: 'wx-full' });
    par.append(easy, full);
    const UI = root.DotImpulseUI;
    if (UI && UI.easyClick) {
      const id = 'wxg' + (++uidN), c = h('input', { type: 'checkbox', id, role: 'switch', checked: UI.easyOn() });
      c.addEventListener('change', () => UI.easySet(c.checked));
      easy.append(h('div', { class: 'row inline tog' }, h('label', { for: id, text: tr('Klick ins Bild = Windstoß') }), c));
      H.hint(easy, tr('Kurz ins Bild klicken: ein Windstoß läuft los. Ziehen verschiebt das Bild.'));
    }
    par = full;
    H.hint(par, W.id === 'none' ? tr('Ein Wetter wählen: Wind, Teilchen und Licht kommen zusammen. Alles wirkt auf Foto und Erzeuger und läuft mit dem Stil.') : tr('Regen, Schnee und Nebel gehen mit durch den Stil. Der Wind biegt auch die Pflanzen im Erzeuger.'));
    const g = H.group(par, tr('Weitere Regler'), false);
    H.select(g, 'weather.obst', tr('Hindernis'), zoneOptions(), () => more());
    H.hint(g, tr('Motiv oder Zone als Hindernis: Regen endet an der Kontur und spritzt, Schnee bleibt oben liegen und wächst mit der Zeit.'));
    H.slider(g, 'weather.seed', tr('Startwert'), 1, 99, 1);
    /* Schwarm */
    const sg = H.group(par, tr('Schwarm'), !!W.swarm.on, W.swarm.on ? tr('an') : '');
    H.toggle(sg, 'weather.swarm.on', tr('Schwarm'), () => more());
    H.select(sg, 'weather.swarm.kind', tr('Art'), DW.SWARM_KINDS.map(k => [k[0], tr(k[1])]));
    H.slider(sg, 'weather.swarm.dens', tr('Dichte'), 0, 1, 0.01);
    H.color(sg, 'weather.swarm.color', tr('Farbe'));
    H.seg(sg, 'weather.mode', tr('Verhalten'), [['avoid', tr('Weicht aus')], ['gather', tr('Sammelt sich')]]);
    H.select(sg, 'weather.swarm.obst', tr('Woran?'), zoneOptions());
    H.hint(sg, tr('Der Schwarm weicht dem Motiv oder der Zone aus oder sammelt sich daran. Kräfte (Wind) treiben ihn mit.'));
  }
  const API = {
    card: true,
    init(hooks) { H = hooks; },
    build
  };
  root.DotWeatherUI = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : this);
