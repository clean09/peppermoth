'use strict';
/* i18n-done (Stufe 15 B4): Impulsnamen: Namen und Beschriftungen stehen als Daten (Schluessel) auf Deutsch, die Anzeige uebersetzt sie; englische Eintraege in lang/en-g4.js */
/* DOT LAB - Stufe 10 C: Impulse (window.DotImpulse / globalThis). Ein Impuls ist ein einmaliges Ereignis, das durchs Bild wandert: Traeger + Ladung.

   Traeger (wie er sich ausbreitet): Ring, Front, Strahl, Kegel. Die Form ist analytisch, ein Band "hinter der Front":
     s = Abstand zum Ursprung (Ring, Kegel), Weg entlang der Richtung (Front, Strahl; "beidseitig" = Betrag), r = Tempo * Alter
     w = (1 - smoothstep(-soft/2, soft/2, s - r)) * smoothstep(-Breite - soft, -Breite, s - r)      -> Band der Dicke Breite hinter der Front
     Front und Strahl wirken erst ab dem Ursprung, der Strahl ist seitlich begrenzt, der Kegel im Winkel; jenseits der Reichweite faellt w auf 0.
   Lebensdauer: der Impuls endet, wenn Alter * Tempo > Reichweite + Breite + soft.
   Ladungen: force (Windstoss, Druckwelle, Magnetpuls: zeitlich begrenzte Kraefte im Format von forces.js -> activeForces), fx (jeder Bildeffekt aus D.FX nur im Band),
     style (zweiter Lauf des ganzen Bildes in einem anderen Stil, nur im Band), light (Lichtstreifen, Kanten blitzen), color (einfaerben).
   Alle Zeiten sind Animationszeit (t = Zeitpunkt des Ausloesens): Vorschau = Export. Die Liste aktiver Impulse ist eine reine Funktion von
     (Aufnahme S.imp.rec, laufende Live-Impulse, "Von selbst"-Impulse, Zeit t, Schleifenlaenge); kein Math.random, keine Wanduhr.
   Schleife (S.anim.loop bzw. Keyframe-Dauer): Aufnahme und "Von selbst" laufen modulo der Schleifenlaenge (Alter = (t - t0) mod L); Live-Impulse einmalig.
   Koordinaten: x, y = Bildanteil 0..1, y waechst nach unten (wie Kraefte und Zonen); Richtung (dx, dy) normiert im Hoehen-Raum (beide Achsen in Bildhoehen).

   Haken (siehe auch impulseui.js, forcesgl.js, engine.js):
     DotImpulse.activeForces(R, t) -> [Kraft, ...]   Kraft-Ladungen als Items von forces.js plus t0, dur (Sekunden)
     DotImpulse.stage(eng, f, c) -> Textur | null    GPU-Pass "wandernde Zone" nach Stil und Effekten (c = { W, H, k, T, time, R, o, baseOrig })
     DotImpulse.needsAnim(S) -> bool                 laeuft ein Impuls oder wird eine Aufnahme / "Von selbst" abgespielt */
(function (root) {
  let DF = root.DotForces || null, DD = root.DotData || null;
  if (!DF && typeof require === 'function') { try { DF = require('./forces.js'); } catch (e) { DF = null; } }
  if (!DD && typeof require === 'function') { try { const m = require('./data.js'); DD = m.DotData || m; } catch (e) { DD = null; } }
  const dforces = () => DF || root.DotForces || null;
  const ddata = () => DD || root.DotData || null;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
  const sstep = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };

  const MAX_ACTIVE = 8, MAX_SLOTS = 3, MAX_REC = 400, MAX_LIVE = 24, FORCE_TAIL = 0.6, BAR_N = 6;
  const CARRIERS = [['ring', 'Ring'], ['front', 'Front'], ['ray', 'Strahl'], ['cone', 'Kegel']];
  const CARRIER_ID = { ring: 0, front: 1, ray: 2, cone: 3 };
  const CHARGES = [['force', 'Kraft'], ['fx', 'Bildeffekt'], ['style', 'Stilwechsel'], ['light', 'Licht'], ['color', 'Farbe']];
  /* Standard-Leiste: Windstoss, Druckwelle, Glitch-Welle, Stil-Welle, Licht-Scan, Farbtropfen */
  const DEFAULT_BAR = ['gust', 'shock', 'glitch', 'stylewave', 'scan', 'drop'];

  /* Fertige Impulse. speed in Bildhoehen/s, width/soft/reach in Bildhoehen, cone = Halbwinkel (rad) bzw. halbe Strahlbreite.
     force: 'wind' | 'push' | 'pull'; gain = Staerke der Ladung; col = Farbe (Licht, Farbe); fx/style = Voreinstellung der Ladung. */
  const PRESETS = {
    gust: { label: 'Windstoß', short: 'Wind', carrier: 'cone', charge: 'force', force: 'wind', speed: 0.8, width: 0.9, soft: 0.3, reach: 1.9, cone: 0.7, dir: [1, 0], gain: 1 },
    shock: { label: 'Druckwelle', short: 'Druck', carrier: 'ring', charge: 'force', force: 'push', speed: 0.75, width: 0.35, soft: 0.2, reach: 1.5, cone: 0, dir: [1, 0], gain: 1 },
    magnet: { label: 'Magnetpuls', short: 'Magnet', carrier: 'ring', charge: 'force', force: 'pull', speed: 0.75, width: 0.35, soft: 0.2, reach: 1.5, cone: 0, dir: [1, 0], gain: 1 },
    glitch: { label: 'Glitch-Welle', short: 'Glitch', carrier: 'front', both: true, charge: 'fx', fx: 'slice', fxp: { amt: 0.2, count: 36, dens: 0.8, rate: 14 }, speed: 0.7, width: 0.4, soft: 0.05, reach: 2.2, cone: 0, dir: [0, 1], gain: 1 },
    stylewave: { label: 'Stil-Welle', short: 'Stil', carrier: 'ring', charge: 'style', style: 'auto', speed: 0.9, width: 1.3, soft: 0.12, reach: 2.3, cone: 0, dir: [1, 0], gain: 1 },
    scan: { label: 'Licht-Scan', short: 'Scan', carrier: 'front', both: true, charge: 'light', col: '#fff3d6', speed: 0.8, width: 0.1, soft: 0.14, reach: 2.2, cone: 0, dir: [0, 1], gain: 0.6 },
    drop: { label: 'Farbtropfen', short: 'Tropfen', carrier: 'ring', charge: 'color', col: '#ff3b1f', speed: 0.45, width: 0.5, soft: 0.22, reach: 1.0, cone: 0, dir: [1, 0], gain: 1 },
    beam: { label: 'Lichtstrahl', short: 'Strahl', carrier: 'ray', charge: 'light', col: '#bfe9ff', speed: 1.5, width: 0.4, soft: 0.12, reach: 2.4, cone: 0.09, dir: [1, 0], gain: 1 },
    heat: { label: 'Hitzewelle', short: 'Hitze', carrier: 'cone', charge: 'fx', fx: 'wave', fxp: { amp: 0.018, freq: 14, speed: 3 }, speed: 0.8, width: 0.8, soft: 0.25, reach: 2.0, cone: 0.6, dir: [1, 0], gain: 1 }
  };
  const IDS = Object.keys(PRESETS);
  const LIMITS = { speed: [0.15, 3], width: [0.04, 2.5], soft: [0.01, 0.8], reach: [0.2, 3.5] };
  const STYLE_AUTO = { halftone: 'ascii', ascii: 'halftone' };

  /* ---------- Zustand ---------- */
  function normSet(set) {
    const out = {};
    if (!set || typeof set !== 'object') return out;
    IDS.forEach(id => {
      const s = set[id]; if (!s || typeof s !== 'object') return;
      const o = {};
      Object.keys(LIMITS).forEach(k => { if (s[k] != null && isFinite(+s[k])) o[k] = clamp(+s[k], LIMITS[k][0], LIMITS[k][1]); });
      if (typeof s.fx === 'string' && /^[a-z0-9_]{1,24}$/.test(s.fx)) o.fx = s.fx;
      if (typeof s.style === 'string' && /^[a-z0-9_]{1,24}$/.test(s.style)) o.style = s.style;
      if (typeof s.col === 'string' && /^#[0-9a-fA-F]{6}$/.test(s.col)) o.col = s.col;
      if (s.gain != null && isFinite(+s.gain)) o.gain = clamp(+s.gain, 0, 1.5);
      if (Object.keys(o).length) out[id] = o;
    });
    return out;
  }
  const defaults = () => ({ bar: DEFAULT_BAR.slice(), rec: [], on: true, set: {}, auto: { on: false, every: 4, seed: 1 }, beat: { on: false, field: 1 } });
  /* einen Impuls-Zustand pruefen und auffuellen (aendert imp direkt und gibt es zurueck); alte Staende ohne set/auto laden */
  function ensure(imp) {
    if (!imp || typeof imp !== 'object') imp = {};
    const bar = Array.isArray(imp.bar) ? imp.bar.slice(0, BAR_N) : [];
    while (bar.length < BAR_N) bar.push(DEFAULT_BAR[bar.length]);
    imp.bar = bar.map((id, i) => (PRESETS[id] ? id : DEFAULT_BAR[i]));
    imp.rec = (Array.isArray(imp.rec) ? imp.rec : []).map(normEv).filter(Boolean).slice(0, MAX_REC);
    if (typeof imp.on !== 'boolean') imp.on = true;
    imp.set = normSet(imp.set);
    const a = imp.auto && typeof imp.auto === 'object' ? imp.auto : {};
    imp.auto = { on: !!a.on, every: clamp(num(+a.every, 4), 1.5, 30), seed: Math.floor(clamp(num(+a.seed, 1), 1, 9999)) };
    const b = imp.beat && typeof imp.beat === 'object' ? imp.beat : {};
    imp.beat = { on: !!b.on, field: Math.floor(clamp(num(+b.field, 1), 1, BAR_N)) };
    return imp;
  }
  /* ein Ereignis (Ausloesung) pruefen: { t, id, x, y, dx, dy, str } */
  function normEv(e) {
    if (!e || typeof e !== 'object' || !PRESETS[e.id] || !isFinite(+e.t)) return null;
    const P = PRESETS[e.id];
    let dx = num(+e.dx, P.dir[0]), dy = num(+e.dy, P.dir[1]); const l = Math.hypot(dx, dy);
    if (l < 1e-6) { dx = P.dir[0]; dy = P.dir[1]; } else { dx /= l; dy /= l; }
    return { t: +e.t, id: e.id, x: clamp(num(+e.x, 0.5), -0.5, 1.5), y: clamp(num(+e.y, 0.5), -0.5, 1.5), dx, dy, str: clamp(num(+e.str, 0.5), 0.2, 1) };
  }
  /* Impuls mit den eigenen Einstellungen (imp.set) der Leiste */
  function defOf(id, imp) {
    const P = PRESETS[id]; if (!P) return null;
    const s = imp && imp.set && imp.set[id] || {};
    const d = Object.assign({ id }, P);
    Object.keys(LIMITS).forEach(k => { d[k] = s[k] != null ? clamp(+s[k], LIMITS[k][0], LIMITS[k][1]) : P[k]; });
    if (typeof s.fx === 'string') d.fx = s.fx;
    if (typeof s.style === 'string') d.style = s.style;
    if (typeof s.col === 'string') d.col = s.col;
    if (s.gain != null) d.gain = clamp(+s.gain, 0, 1.5);
    if (s.fx && s.fx !== P.fx) d.fxp = null;   /* andere Effektwahl: Standardwerte des Effekts */
    return d;
  }
  /* Staerke (0,2 bis 1; ein Klick = 0,5) -> Faktor 0,7 bis 1,5 fuer Reichweite und Kraft */
  const scaleOf = str => 0.5 + clamp(str, 0.2, 1);
  const reachOf = (d, ev) => d.reach * scaleOf(ev.str);
  /* Lebensdauer in Sekunden: Alter * Tempo > Reichweite + Breite + soft beendet den Impuls */
  const lifeOf = (d, ev) => Math.min(12, (reachOf(d, ev) + d.width + d.soft) / d.speed);

  /* ---------- die Form (Staerke w 0..1 an einem Ort) ---------- */
  /* x, y Bildanteil (y nach unten); aspect = Breite / Hoehe; age in Sekunden; gleiche Formel wie der Shader imp_zone */
  function shape(d, ev, x, y, aspect, age) {
    const qx = (x - ev.x) * aspect, qy = y - ev.y, L = Math.hypot(qx, qy), r = d.speed * age, sf = Math.max(d.soft, 1e-4), wd = d.width;
    const ty = CARRIER_ID[d.carrier] || 0, both = !!d.both;
    let s, lat = 0, ang = 1;
    if (ty === 0) s = L;
    else if (ty === 1) { s = qx * ev.dx + qy * ev.dy; if (both) s = Math.abs(s); }
    else if (ty === 2) { s = qx * ev.dx + qy * ev.dy; lat = Math.abs(qx * ev.dy - qy * ev.dx); }
    else { s = L; ang = L > 1e-4 ? (qx * ev.dx + qy * ev.dy) / L : 1; }
    const dd = s - r;
    let w = (1 - sstep(-0.5 * sf, 0.5 * sf, dd)) * sstep(-wd - sf, -wd, dd);
    if (ty === 1 || ty === 2) w *= sstep(-sf, 0, s);
    if (ty === 2) w *= 1 - sstep(d.cone, d.cone + sf, lat);
    if (ty === 3) { const cc = Math.cos(d.cone); w *= sstep(cc - 0.08, cc + 0.08, ang); }
    w *= 1 - sstep(reachOf(d, ev) - 0.15, reachOf(d, ev), s);
    return w;
  }

  /* ---------- Liste aktiver Impulse ---------- */
  /* Schleifenlaenge der Animation (0 = keine): Schleifendauer, sonst Keyframe-Dauer, wenn es Keyframes gibt */
  function loopOf(R) {
    if (!R) return 0;
    const a = R.anim || {}; if (a.loop > 0) return +a.loop;
    return R.keys && Object.keys(R.keys).length ? (a.kdur || 8) : 0;
  }
  const hash = (i, seed) => { const F = dforces(); if (F) return F.hash(i, seed); let h = (Math.imul(i | 0, 0x9E3779B1) ^ Math.imul(seed | 0, 0x85EBCA6B)) >>> 0; h = (h ^ (h >>> 15)) >>> 0; h = Math.imul(h, 0x2C1B3C6D) >>> 0; return (h >>> 8) / 16777216; };
  /* "Von selbst": gesaete Zufallsimpulse im Abstand; Ort, Richtung, Art und Staerke sind Funktionen von (seed, k). Mit Schleife periodisch. */
  function autoEvents(imp, t, L) {
    const a = imp.auto; if (!a || !a.on) return [];
    const ids = (imp.bar || []).filter(id => PRESETS[id]);
    if (!ids.length) return [];
    const mk = (k, t0) => {
      const id = ids[Math.floor(hash(k, a.seed * 7 + 1) * ids.length) % ids.length], ang = hash(k, a.seed * 7 + 5) * Math.PI * 2;
      return { t: t0, id, x: 0.15 + 0.7 * hash(k, a.seed * 7 + 2), y: 0.2 + 0.6 * hash(k, a.seed * 7 + 3), dx: Math.cos(ang), dy: Math.sin(ang), str: 0.45 + 0.4 * hash(k, a.seed * 7 + 4), wrap: L > 0 };
    };
    const out = [];
    if (L > 0) {
      const n = Math.max(1, Math.round(L / a.every)), step = L / n;
      for (let k = 0; k < n; k++) out.push(mk(k, k * step + 0.3 * step * hash(k, a.seed * 7 + 6)));
    } else {
      const k1 = Math.floor(t / a.every), k0 = Math.max(0, k1 - Math.ceil(12 / a.every) - 1);
      for (let k = k0; k <= k1; k++) { const t0 = k * a.every + 0.3 * a.every * hash(k, a.seed * 7 + 6); if (t0 <= t) out.push(mk(k, t0)); }
    }
    return out;
  }
  const modL = (v, L) => ((v % L) + L) % L;
  /* [{ ev, def, age, life }] zur Zeit t, aeltere zuerst, hoechstens MAX_ACTIVE (die juengsten); tail = Sekunden ueber das Lebensende hinaus (Nachschwingen der Kraefte) */
  function eventsAt(imp, live, t, L, tail) {
    if (!imp || imp.on === false) return [];
    tail = tail || 0; const out = [];
    const add = (raw, wrap) => {
      const ev = normEv(raw); if (!ev) return;
      const d = defOf(ev.id, imp), life = lifeOf(d, ev);
      const age = wrap && L > 0 ? modL(t - ev.t, L) : t - ev.t;
      if (age < 0 || age >= life + tail) return;
      out.push({ ev, def: d, age, life });
    };
    (Array.isArray(imp.rec) ? imp.rec : []).slice(0, MAX_REC).forEach(e => add(e, true));
    (live || []).forEach(e => add(e, false));
    autoEvents(ensureAuto(imp), t, L).forEach(e => add(e, true));
    out.sort((a, b) => b.age - a.age);
    return out.length > MAX_ACTIVE ? out.slice(out.length - MAX_ACTIVE) : out;
  }
  const ensureAuto = imp => (imp.auto && imp.bar ? imp : Object.assign({}, imp, { bar: imp.bar || DEFAULT_BAR, auto: imp.auto && typeof imp.auto === 'object' ? { on: !!imp.auto.on, every: clamp(num(+imp.auto.every, 4), 1.5, 30), seed: Math.floor(clamp(num(+imp.auto.seed, 1), 1, 9999)) } : { on: false, every: 4, seed: 1 } }));

  /* ---------- Laufende Impulse (nicht gespeichert) ---------- */
  let LIVE = [], clock = () => 0;
  const setClock = f => { clock = typeof f === 'function' ? f : () => 0; };
  /* Impuls ausloesen: rec = true haengt ihn an die Aufnahme (S.imp.rec), sonst nur laufend (Live). Gibt das Ereignis zurueck. */
  function fire(imp, raw, rec) {
    const ev = normEv(raw); if (!ev) return null;
    if (rec && imp) { imp.rec = Array.isArray(imp.rec) ? imp.rec : []; if (imp.rec.length >= MAX_REC) imp.rec.shift(); imp.rec.push(ev); }
    else { LIVE.push(ev); if (LIVE.length > MAX_LIVE) LIVE.shift(); }
    return ev;
  }
  const liveList = () => LIVE;
  const clearLive = () => { LIVE = []; };
  /* Im Takt: steigende Flanke des Beat-Pegels der Audio-Analyse (DotLab.AU.vals.beat, 0..1, faellt nach dem Schlag ab) startet das gewaehlte Feld an einem gesaeten Ort.
     Zufall nur aus dem Zaehler der Schlaege; mit Aufnahme (recHook) landet der Schlag in S.imp.rec und ist beim Abspielen und im Export wieder da. */
  let beatHi = false, beatN = 0, recHook = null;
  const setRecording = f => { recHook = typeof f === 'function' ? f : null; };
  function beatTick(S, now) {
    const b = S.imp.beat, AU = root.DotLab && root.DotLab.AU;
    if (!b || !b.on || !AU || !AU.active || !AU.vals) { beatHi = false; return; }
    const hi = AU.vals.beat > 0.9;
    if (hi && !beatHi) {
      beatN++; const id = (S.imp.bar || [])[b.field - 1]; const ang = hash(beatN, 31) * Math.PI * 2;
      if (id) fire(S.imp, { t: now, id, x: 0.2 + 0.6 * hash(beatN, 32), y: 0.25 + 0.5 * hash(beatN, 33), dx: Math.cos(ang), dy: Math.sin(ang), str: 0.6 }, !!(recHook && recHook()));
    }
    beatHi = hi;
  }
  function needsAnim(S) {
    const imp = S && S.imp; if (!imp || imp.on === false) return false;
    const now = clock(); beatTick(S, now); LIVE = LIVE.filter(e => e.t <= now + 0.25 && now - e.t < 30);
    const L = loopOf(S), tail = 0.8;
    if (LIVE.some(e => now - e.t < lifeOf(defOf(e.id, imp), e) + tail)) return true;
    if (imp.auto && imp.auto.on) return true;
    if (imp.beat && imp.beat.on && root.DotLab && root.DotLab.AU && root.DotLab.AU.active) return true;
    const rec = Array.isArray(imp.rec) ? imp.rec : [];
    if (rec.length && L > 0) return true;
    return rec.some(e => { const ev = normEv(e); return ev && now - ev.t < lifeOf(defOf(ev.id, imp), ev) + tail; });
  }

  /* ---------- Kraft-Ladung ---------- */
  const seedOf = ev => 1 + Math.floor(hash(Math.round(ev.t * 1000), Math.round(ev.x * 1000) + 7 * Math.round(ev.y * 1000)) * 9000);
  /* die Items von forces.js zu einem Impuls (t0 = Start dieses Durchlaufs, dur in Sekunden) */
  function forceItems(a, t) {
    const { ev, def: d, age, life } = a, F = dforces(), s = scaleOf(ev.str), T0 = t - age, g = d.gain * s, out = [];
    const mk = o => (F ? F.normItem(o, 0) : o);
    /* Stufe 10 D: lokale Kraefte aus forces.js - Windstoss = Kegel (cone) mit Ursprung, Richtung und Oeffnungswinkel; Druckwelle / Magnetpuls = EIN wandernder Ring (ring).
       Beide teilen sich mit dem Impuls-Bild (Stufe-C-Form shape / imp_zone) Tempo, Breite, Weichheit und Reichweite: die Kraft sitzt genau im sichtbaren Band. */
    const wave = { x: ev.x, y: ev.y, dx: ev.dx, dy: ev.dy, spd: d.speed, wd: d.width, soft: d.soft, rch: reachOf(d, ev), sd: seedOf(ev), t0: T0, dur: Math.max(0.2, life) };
    if (d.force === 'wind') out.push(mk(Object.assign({ type: 'cone', str: clamp(0.9 * g, 0, 1), gust: 0.5, turb: 0, size: 0.25, ang: d.cone }, wave)));
    else out.push(mk(Object.assign({ type: 'ring', str: clamp(0.95 * g, 0, 1), gust: 0, turb: 0, size: 0.4, spin: d.force === 'pull' ? 1 : -1 }, wave)));
    return out;
  }
  /* zeitlich begrenzte Kraefte zur Zeit t (R = aufgeloester Zustand, R.imp = S.imp) */
  function activeForces(R, t) {
    const imp = R && R.imp; if (!imp || imp.on === false) return [];
    const list = eventsAt(imp, LIVE, t, loopOf(R), FORCE_TAIL).filter(a => a.def.charge === 'force');
    const out = [];
    for (let i = list.length - 1; i >= 0 && out.length < 8; i--) forceItems(list[i], t).forEach(it => { if (out.length < 8) out.push(it); });
    return out;
  }

  /* ---------- Stufe 10 D: Reaktionen des Strausses (makereact.js) ---------- */
  /* gibt es Impulse (Aufnahme, laufende, "Von selbst"), die schon etwas bewirkt haben koennten? */
  function hasEvents(R) {
    const imp = R && R.imp; if (!imp || imp.on === false) return false;
    return !!((Array.isArray(imp.rec) && imp.rec.length) || LIVE.length || (imp.auto && imp.auto.on));
  }
  /* Kennung aller Ausloeser: aendert sie sich, rechnet makereact.js die Ablösezeiten neu (aeltere Zeitpunkte koennen sich durch einen neuen Impuls aendern) */
  function sigOf(R) {
    if (!hasEvents(R)) return '';
    const imp = R.imp;
    return JSON.stringify([imp.rec, imp.auto, imp.bar, imp.set, LIVE, loopOf(R)]);
  }
  /* kriechende Farbe: Farbtropfen-Impulse (Ladung Farbe) zur Zeit t als Liste fuer den Strauss */
  function crawlAt(R, t) {
    const imp = R && R.imp; if (!imp || imp.on === false) return [];
    return eventsAt(imp, LIVE, t, loopOf(R), 0).filter(a => a.def.charge === 'color').map(a => ({ x: a.ev.x, y: a.ev.y, age: a.age, life: a.life, col: a.def.col || '#ff3b1f', gain: clamp(a.def.gain * scaleOf(a.ev.str), 0, 1) }));
  }
  const crawlOK = R => { const MS = root.DotMakeSrc; return !!(MS && MS.canCrawl && MS.canCrawl(R)); };

  /* ---------- GPU: wandernde Zone ---------- */
  const hexRGB = h => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); const v = m ? parseInt(m[1], 16) : 0xffffff; return [(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255]; };
  const GLSL = H => H + `
uniform sampler2D uTex, uA0, uA1, uA2; uniform vec4 uI[40]; uniform int uN; uniform vec2 uPx; uniform float uAspect;
float shp(vec4 A, vec4 B, vec4 C, vec2 p){
  vec2 q = (p - A.xy) * vec2(uAspect, 1.); vec2 d = A.zw;
  float v = B.y, wd = B.z, sf = max(B.w, 1e-4), r = v * B.x, L = length(q);
  float ty = C.x; bool both = ty > 9.5; if (both) ty -= 10.;
  float s = L, lat = 0., ang = 1.;
  if (ty > .5 && ty < 1.5) { s = dot(q, d); if (both) s = abs(s); }
  else if (ty > 1.5 && ty < 2.5) { s = dot(q, d); lat = abs(q.x * d.y - q.y * d.x); }
  else if (ty > 2.5) { ang = L > 1e-4 ? dot(q, d) / L : 1.; }
  float dd = s - r;
  float w = (1. - smoothstep(-.5 * sf, .5 * sf, dd)) * smoothstep(-wd - sf, -wd, dd);
  if (ty > .5 && ty < 2.5) w *= smoothstep(-sf, 0., s);
  if (ty > 1.5 && ty < 2.5) w *= 1. - smoothstep(C.z, C.z + sf, lat);
  if (ty > 2.5) { float cc = cos(C.z); w *= smoothstep(cc - .08, cc + .08, ang); }
  w *= 1. - smoothstep(C.y - .15, C.y, s);
  return w;
}
vec3 alt(int sl, vec2 uv){ if (sl == 0) return texture(uA0, uv).rgb; if (sl == 1) return texture(uA1, uv).rgb; return texture(uA2, uv).rgb; }
void main(){
  vec2 p = vec2(vUv.x, 1. - vUv.y);
  vec3 c = texture(uTex, vUv).rgb;
  for (int i = 0; i < 8; i++) {
    if (i >= uN) break;
    vec4 A = uI[i * 5], B = uI[i * 5 + 1], C = uI[i * 5 + 2], D = uI[i * 5 + 3], E = uI[i * 5 + 4];
    float w = clamp(shp(A, B, C, p), 0., 1.);
    if (w <= 0.) continue;
    if (D.x < 1.5) { c = mix(c, alt(int(D.y + .5), vUv), w); }
    else if (D.x < 2.5) {
      vec2 ox = vec2(2. * uPx.x, 0.), oy = vec2(0., 2. * uPx.y);
      float gx = lum(texture(uTex, vUv + ox).rgb) - lum(texture(uTex, vUv - ox).rgb), gy = lum(texture(uTex, vUv + oy).rgb) - lum(texture(uTex, vUv - oy).rgb);
      float e = smoothstep(.06, .45, length(vec2(gx, gy)));
      c = c * (1. + .3 * w * D.z) + E.rgb * w * D.z * (.22 + 1.1 * e);
    } else {
      vec3 col = E.rgb * (.3 + lum(c) * 1.15);
      c = mix(c, col, clamp(w * .88 * D.z, 0., 1.));
    }
  }
  o = vec4(clamp(c, 0., 1.), 1.);
}`;
  let inner = 0;   /* Schutz gegen Rekursion: der zweite Stil-Lauf rendert ohne Impulse */
  function styleTarget(d, cur) {
    const want = d.style && d.style !== 'auto' ? d.style : '';
    if (want && want !== cur) return want;
    return STYLE_AUTO[cur] || 'ascii';
  }
  const isFreeGraph = R => { const CH = root.DotChain; return !!(R && R.graph && R.graph.on && CH && CH.isFree && CH.isFree(R.graph)); };
  /* Stufe 12 B: Stil-Welle im freien Graph (Labor). Der zweite Lauf rendert denselben Graphen noch einmal, in dem jeder Stil-Knoten (Stil, Studio-Look, Look)
     den Zielstil traegt; an Knoten, die an das Studio gebunden sind, kommt der Stil aus R2.style. Gibt { graph, cur, n } zurueck (n = Zahl der Knoten, die den Stil bestimmen). */
  function graphWithStyle(R, mode, types) {
    const NT = types || (root.DotNodes && root.DotNodes.TYPES) || {}; let n = 0, cur = '';
    const nodes = R.graph.nodes.map(nd => {
      const def = NT[nd.type] || {};
      if (def.styleNode && !nd.bind && nd.p && nd.p.style) { n++; cur = cur || nd.p.style.mode; return Object.assign({}, nd, { p: Object.assign({}, nd.p, { style: Object.assign({}, nd.p.style, { mode }) }) }); }
      if ((def.styleNode && nd.bind) || nd.type === 'studio') { n++; cur = cur || (R.style && R.style.mode); return nd; }
      if (nd.type === 'look' && nd._R && nd._R.style) { n++; cur = cur || nd._R.style.mode; return Object.assign({}, nd, { _R: Object.assign({}, nd._R, { style: Object.assign({}, nd._R.style, { mode }) }) }); }
      return nd;
    });
    return { graph: Object.assign({}, R.graph, { nodes }), cur: cur || (R.style && R.style.mode) || '', n };
  }
  /* Pass "wandernde Zone": f = fertiges Bild nach Stil und Effekten; Rueckgabe Textur oder null (null = pixelgleich, keine Kosten) */
  function stage(eng, f, c) {
    if (inner || !eng || !f || !c || !c.R) return null;
    const R = c.R, imp = R.imp; if (!imp || imp.on === false) return null;
    const act = eventsAt(imp, LIVE, c.time || 0, loopOf(R), 0).filter(a => a.def.charge !== 'force');
    if (!act.length) return null;
    const SH = root.DotShaders; if (!SH || !SH._H) return null;
    if (!SH.imp_zone) SH.imp_zone = GLSL(SH._H);
    const W = c.W, Hh = c.H, aspect = W / Hh, slots = [], u = new Float32Array(MAX_ACTIVE * 5 * 4), alts = [null, null, null];
    let n = 0;
    for (let i = act.length - 1; i >= 0 && n < MAX_ACTIVE; i--) {   /* neueste zuerst, damit bei zu vielen verschiedenen Ladungen die juengsten gewinnen */
      const a = act[i], d = a.def; let kind = 0, slot = 0, key = '';
      if (d.charge === 'fx' || d.charge === 'style') {
        const D = ddata();
        if (d.charge === 'fx') { if (!D || !D.fxDef || !D.fxDef(d.fx)) continue; key = 'f:' + d.fx + ':' + JSON.stringify(d.fxp || null); }
        else { const fg = isFreeGraph(R) ? graphWithStyle(R, '') : null; if (fg && !fg.n) continue; key = 's:' + styleTarget(d, fg ? fg.cur : R.style && R.style.mode); }
        slot = slots.findIndex(s => s.key === key);
        if (slot < 0) { if (slots.length >= MAX_SLOTS) continue; slots.push({ key, d }); slot = slots.length - 1; }
        kind = 1;
      } else { if (d.charge === 'color' && crawlOK(R)) continue; kind = d.charge === 'light' ? 2 : 3; }   /* Strauss: die Farbe kriecht durch die Stengel (makereact.js) statt als Ring */
      a.__slot = slot; a.__kind = kind; a.__i = n++;
    }
    const used = act.filter(a => a.__i != null).sort((p, q) => p.__i - q.__i).reverse();   /* aelter zuerst (zuerst gemischt, juengste obenauf) */
    if (!used.length) return null;
    slots.forEach((sl, si) => {
      const t = (s => c.T('ip' + si + s));
      try {
        if (sl.key[0] === 'f') {
          const D = ddata(), e = { id: sl.d.fx, on: true, p: Object.assign(D.fxDefaults(sl.d.fx), sl.d.fxp || {}) };
          alts[si] = eng.runFx([e], f, { W, H: Hh, k: c.k, time: c.time, base: c.baseOrig || f, img: c.baseOrig || f, T: t, overlay: c.o && c.o.overlay, geo: c.o && c.o.geo, R });
        } else {
          const st = Object.assign({}, R.style, { mode: sl.key.slice(2) });
          const R2 = Object.assign({}, R, { style: st, imp: { bar: [], rec: [], on: false }, xfade: null });
          if (isFreeGraph(R)) R2.graph = graphWithStyle(R, st.mode).graph;
          const o2 = Object.assign({}, c.o, { toScreen: false, split: null, cmp: null, noFade: true, view: null, edRequest: null, tag: ((c.o && c.o.tag) || '') + 'ips' + si });
          const gm = eng.graphMemo; inner++;   /* graphMemo (Labor-Vorschaubilder der Knoten) gehoert dem aeusseren Lauf */
          try { const res = eng.render(R2, o2); alts[si] = res && res.out || null; } finally { inner--; eng.graphMemo = gm; }
        }
      } catch (err) { alts[si] = null; }
    });
    used.forEach((a, j) => {
      const d = a.def, ev = a.ev, o = j * 20, s = scaleOf(ev.str), col = hexRGB(d.col || '#ffffff');
      u[o] = ev.x; u[o + 1] = ev.y; u[o + 2] = ev.dx; u[o + 3] = ev.dy;
      u[o + 4] = a.age; u[o + 5] = d.speed; u[o + 6] = d.width; u[o + 7] = d.soft;
      u[o + 8] = CARRIER_ID[d.carrier] + (d.both ? 10 : 0); u[o + 9] = reachOf(d, ev); u[o + 10] = d.cone; u[o + 11] = 1;
      u[o + 12] = a.__kind; u[o + 13] = a.__slot; u[o + 14] = clamp(d.gain * s, 0, 1.6); u[o + 15] = 0;
      u[o + 16] = col[0]; u[o + 17] = col[1]; u[o + 18] = col[2]; u[o + 19] = 0;
      if (a.__kind === 1 && !alts[a.__slot]) u[o + 11] = 0;   /* Lauf misslungen: Impuls wirkt nicht */
      if (a.__kind === 1 && !alts[a.__slot]) { u[o + 6] = 0; u[o + 5] = 0; u[o + 9] = 0; }
    });
    const dst = eng.rt(c.T('imz'), W, Hh);
    eng.pass('imp_zone', dst, { uTex: f, uA0: alts[0], uA1: alts[1], uA2: alts[2], uI: u, uN: used.length, uPx: [1 / W, 1 / Hh], uAspect: aspect });
    return dst;
  }

  const API = {
    MAX_ACTIVE, MAX_SLOTS, MAX_REC, MAX_LIVE, FORCE_TAIL, BAR_N, CARRIERS, CHARGES, PRESETS, IDS, LIMITS, DEFAULT_BAR,
    defaults, ensure, normEv, normSet, defOf, scaleOf, reachOf, lifeOf, shape, loopOf, autoEvents, eventsAt, fire, liveList, clearLive, setClock, setRecording, forceItems, styleTarget,
    activeForces, stage, needsAnim, GLSL, hasEvents, sigOf, crawlAt, graphWithStyle
  };
  root.DotImpulse = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : this);
