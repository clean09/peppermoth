'use strict';
/* i18n-done (Stufe 15 B4): Wetterarten: Namen und Beschriftungen stehen als Daten (Schluessel) auf Deutsch, die Anzeige uebersetzt sie; englische Eintraege in lang/en-g4.js */
/* DOT LAB - Stufe 10 B: Wetter (window.DotWeather). Rein: ohne DOM und GL, per Node testbar.

   Ein Wetter ist ein Datensatz aus Kraeften (Wind), Teilchen (Regen, Schnee, Staub), Nebel, Blitzen und Licht. Eine Auswahl (id) und ein Regler (str 0..1):
   alles daraus wird stetig mit der Staerke skaliert (bei 0 ist nichts mehr da). Das Wetter ist eine reine Funktion von (Zustand, Zeit t).
   Zustand S.weather = { id, str, seed, obst, mode, swarm: { on, kind, dens, color, obst } }:
     id     none | brise | regen | schnee | sturm | nebel | gewitter
     obst   'none' | 'subject' | Zonen-ID: Hindernis fuer Regen und Schnee (Regen endet und spritzt an der Kontur, Schnee bleibt oben liegen)
     mode   'avoid' | 'gather': der Schwarm weicht dem Hindernis aus bzw. sammelt sich daran
     swarm  Schwarm (R17), unabhaengig vom Wetter; obst = Motiv oder Zone, an der er ausweicht bzw. sich sammelt
   Haken in app.js:
     resolve0:  adjust(R, t)   Licht-Zuschlag auf R.adj und der Wind des Wetters als Kraft in R.forces (nur R, nie S): so biegt sich der Strauss,
                               federt das Foto und treibt der Wind die Teilchen und den Schwarm - ueber dieselben Wege wie die Kraefte-Karte
     needsAnim: needsAnim(S)   true, solange das Wetter oder der Schwarm etwas bewegt */
(function (root) {
  const DF = root.DotForces || (typeof require !== 'undefined' ? require('./forces.js') : null);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
  const KINDS = [['none', 'Kein Wetter'], ['brise', 'Brise'], ['regen', 'Regen'], ['schnee', 'Schnee'], ['sturm', 'Sturm'], ['nebel', 'Nebel'], ['gewitter', 'Gewitter']];
  const SWARM_KINDS = [['falter', 'Falter'], ['vogel', 'Vögel'], ['punkt', 'Punkte']];
  const MAX_SWARM = 240;
  const isId = id => KINDS.some(k => k[0] === id);

  const swarmDefaults = () => ({ on: false, kind: 'falter', dens: 0.4, color: '#efeae0', obst: 'subject' });
  const defaults = () => ({ id: 'none', str: 0.5, seed: 1, obst: 'none', mode: 'avoid', swarm: swarmDefaults() });
  /* fehlende Felder fuellen, Werte pruefen; aendert W direkt und gibt es zurueck */
  function ensure(W) {
    if (!W || typeof W !== 'object') return defaults();
    if (!isId(W.id)) W.id = 'none';
    W.str = clamp(num(W.str, 0.5), 0, 1);
    W.seed = Math.floor(clamp(num(W.seed, 1), 1, 99));
    if (typeof W.obst !== 'string' || !W.obst) W.obst = 'none';
    if (W.mode !== 'gather') W.mode = 'avoid';
    const d = swarmDefaults(), s = W.swarm = (W.swarm && typeof W.swarm === 'object') ? W.swarm : d;
    s.on = !!s.on;
    if (!SWARM_KINDS.some(k => k[0] === s.kind)) s.kind = d.kind;
    s.dens = clamp(num(s.dens, d.dens), 0, 1);
    if (typeof s.color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(s.color)) s.color = d.color;
    if (typeof s.obst !== 'string' || !s.obst) s.obst = d.obst;
    return W;
  }
  const swarmCount = sw => Math.round(clamp(sw.dens, 0, 1) * (MAX_SWARM - 6) + (sw.dens > 0 ? 6 : 0));

  /* ---------- Blitze: aus dem Startwert, in Zeitfenstern von 7 s ---------- */
  const FLASH_SLOT = 7;
  function flashAt(seed, t, s) {
    if (!DF || !(s > 0)) return 0;
    let best = 0;
    const k1 = Math.floor(t / FLASH_SLOT);
    for (let k = k1 - 1; k <= k1; k++) {
      if (DF.hash(k + 31, seed * 7 + 5) > 0.3 + 0.55 * s) continue;   /* nicht jedes Fenster hat einen Blitz; staerker = oefter */
      const t0 = k * FLASH_SLOT + 0.5 + 5 * DF.hash(k + 77, seed * 7 + 6), d = t - t0;
      if (d < 0) continue;
      const v = Math.exp(-d / 0.09) + (d > 0.2 ? 0.65 * Math.exp(-(d - 0.2) / 0.1) : 0);   /* Doppelblitz */
      if (v > best) best = v;
    }
    return clamp(best, 0, 1);
  }

  /* ---------- Datensatz je Wetter (alles stetig in s) ---------- */
  function params(Win) {
    const W = ensure(Object.assign({}, Win, { swarm: Win && Win.swarm ? Object.assign({}, Win.swarm) : undefined })), s = W.str, id = W.id, sd = 11 + W.seed * 3;
    const P = { id, s, seed: W.seed, wind: null, push: 0, rain: null, snow: null, fog: null, flash: 0, light: null };
    if (id === 'none' || s <= 0) return Object.assign(P, { id: 'none' });
    const wind = (str, o) => Object.assign({ type: 'wind', x: 0.5, y: 0.5, dx: 1, dy: 0.04, str, gust: 0.5, turb: 0.3, size: 0.5, spin: 1, sd, zone: null, inv: false }, o || {});
    if (id === 'brise') {
      P.wind = wind(0.1 + 0.55 * s, { gust: 0.55 }); P.push = 1;
      P.snow = { n: 14 + 70 * s, speed: 0.02, size: 0.0026, accum: false, mote: true };   /* Staub und Pollen im Wind */
      P.light = { exposure: 0.04 * s };
    } else if (id === 'regen') {
      P.wind = wind(0.2 + 0.7 * s, { gust: 0.4, turb: 0.2 }); P.push = 0.45;
      P.rain = { n: 1100 * s, speed: 1.55 + 0.8 * s, len: 0.05 + 0.035 * s, alpha: 0.5 + 0.25 * s };
      P.light = { exposure: -0.32 * s, sat: -0.2 * s, temp: -9 * s, contrast: -4 * s };
    } else if (id === 'schnee') {
      P.wind = wind(0.04 + 0.2 * s, { gust: 0.35, turb: 0.5, size: 0.4 }); P.push = 0.25;
      P.snow = { n: 560 * s, speed: 0.075 + 0.05 * s, size: 0.0052, accum: true };
      P.light = { exposure: 0.1 * s, sat: -0.22 * s, temp: -12 * s, contrast: -6 * s };
    } else if (id === 'sturm') {
      P.wind = wind(0.4 + 0.6 * s, { gust: 0.9, turb: 0.55, size: 0.35, dy: 0.1 }); P.push = 1;
      P.rain = { n: 700 * s, speed: 1.7 + 0.8 * s, len: 0.06 + 0.04 * s, alpha: 0.45 + 0.25 * s };
      P.light = { exposure: -0.4 * s, sat: -0.25 * s, temp: -7 * s, contrast: 3 * s };
    } else if (id === 'nebel') {
      P.wind = wind(0.05 + 0.15 * s, { gust: 0.3, turb: 0.5, size: 0.7 }); P.push = 0.12;
      P.fog = { dens: s, speed: 0.012 + 0.035 * s };
      P.light = { exposure: 0.06 * s, sat: -0.3 * s, contrast: -10 * s };
    } else if (id === 'gewitter') {
      P.wind = wind(0.22 + 0.45 * s, { gust: 0.8, turb: 0.4, size: 0.4 }); P.push = 0.7;
      P.rain = { n: 1300 * s, speed: 1.8 + 0.8 * s, len: 0.06 + 0.04 * s, alpha: 0.5 + 0.25 * s };
      P.light = { exposure: -0.5 * s, sat: -0.3 * s, temp: -10 * s, contrast: 2 * s };
      P.flash = 1;
    }
    return P;
  }

  /* Licht und Wind des Wetters auf den aufgeloesten Zustand R legen (aendert nur R) */
  function adjust(R, t) {
    if (!R || !R.weather) return;
    ensure(R.weather);
    if (R.weather.id === 'none') return;
    const P = params(R.weather), L = P.light, A = R.adj;
    if (L && A) {
      if (L.exposure) A.exposure = num(A.exposure, 0) + L.exposure;
      if (L.sat) A.sat = Math.max(0, num(A.sat, 1) * (1 + L.sat));
      if (L.temp) A.temp = clamp(num(A.temp, 0) + L.temp, -100, 100);
      if (L.contrast) A.contrast = clamp(num(A.contrast, 0) + L.contrast, -100, 100);
    }
    if (P.flash && A) { const f = flashAt(P.seed, t || 0, P.s); if (f > 0) A.exposure = num(A.exposure, 0) + 0.35 * f; }
    if (P.wind && P.push > 0 && DF) {
      const F = R.forces && typeof R.forces === 'object' ? R.forces : (R.forces = DF.defaults());
      if (F.beh === 'rigid') return;
      const it = DF.normItem(Object.assign({}, P.wind, { str: clamp(P.wind.str * P.push, 0, 1) }), 0);
      if (!it) return;
      F.items = [it].concat(Array.isArray(F.items) ? F.items : []).slice(0, DF.MAX);
      F.on = true;
    }
  }
  function needsAnim(S) {
    const W = S && S.weather; if (!W) return false;
    return (W.id && W.id !== 'none' && W.id !== undefined && num(W.str, 0.5) > 0) || !!(W.swarm && W.swarm.on && num(W.swarm.dens, 0.4) > 0);
  }
  /* wirkt irgendetwas Sichtbares im Bild (Teilchen, Nebel, Blitz, Schwarm)? */
  function visible(Win) {
    const W = ensure(Object.assign({}, Win)), P = params(W);
    return !!(P.rain || P.snow || P.fog || P.flash || (W.swarm.on && W.swarm.dens > 0));
  }

  const API = { KINDS, SWARM_KINDS, MAX_SWARM, defaults, swarmDefaults, ensure, params, adjust, needsAnim, flashAt, swarmCount, visible, FLASH_SLOT };
  root.DotWeather = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : this);
