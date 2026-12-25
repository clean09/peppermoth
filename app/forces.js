'use strict';
/* i18n-done (Stufe 15 B4): Kraft- und Verhaltensnamen: Namen und Beschriftungen stehen als Daten (Schluessel) auf Deutsch, die Anzeige uebersetzt sie; englische Eintraege in lang/en-g4.js */
/* DOT LAB - Stufe 10 A: Kraftfeld (window.DotForces / globalThis). Rein: ohne DOM und GL, per Node testbar.

   Eine Kraft schiebt etwas in eine Richtung. Das Feld ist die Summe aller Kraefte an einem Ort zu einer Zeit:
     fieldAt(F, x, y, t, opt) -> [fx, fy]
   Koordinaten: x, y = Bildanteil 0..1, y waechst nach unten (wie Zonen). Der Vektor liegt im "Hoehen-Raum" (beide Achsen in Bildhoehen),
   opt.aspect = Breite / Hoehe. Betrag 1 = starker Wind; das Feld ist auf MAXF gedeckelt.
   Zeit-deterministisch: nur eine Funktion von (Kraefte, x, y, t); kein Math.random, keine Wanduhr (gleiche Zeit -> gleiches Bild).

   Arten (Item F.items[i]):
     wind     Richtung (dx, dy), str, gust = Boeigkeit, turb = Verwirbelung, size = Laenge der Boen. Die Boe ist eine LAUFENDE WELLE:
              a = str * (1 - 0.6 g + 1.5 g w^2) mit w = noise((s - V t) / lambda), s = Weg in Windrichtung -> sie erreicht Orte nacheinander.
     vortex   Punkt (x, y), size = Radius, spin = +1 im Uhrzeigersinn / -1 dagegen; Verlauf q e^((1-q^2)/2) (Spitze bei q = 1)
     sink     Punkt, size = Reichweite, spin = +1 Sog (nach innen) / -1 Druck (nach aussen)
     gravity  Richtung (dx, dy), str; konstant
     cone     (Stufe 10 D, Impulse) Wind mit Ursprung (x, y), Richtung (dx, dy) und Oeffnungswinkel ang (Halbwinkel): ein Band der Dicke wd hinter einer Front,
              die mit Tempo spd ab t0 nach aussen wandert (Abstand s = Entfernung zum Ursprung); innerhalb des Winkels blaest es von der Richtung weg, nach
              aussen aufgefaechert; Staerke nimmt zum Winkelrand und zur Reichweite rch weich ab (gleiche Formel wie impulse.js shape)
     ring     (Stufe 10 D) wandernder Ring: derselbe Band-Verlauf um den Ursprung (x, y), radialer Stoss; spin -1 = nach aussen (Druck), +1 = nach innen (Sog);
              spd < 0: die Front laeuft von der Reichweite nach innen
   Jede Kraft: optional nur in einer "Wo?"-Zone (zone = Zonen-ID oder 'subject', inv = umkehren, zstr = Staerke der Zone 0..1).
   Der Maskenwert kommt ueber opt.zoneAt(id, x, y) -> 0..1 (oder setZoneAt); ohne Abfrage wirkt die Kraft ueberall.
   Zeitlich begrenzte Kraefte (Impulse, Block C): opt.extra = Liste im selben Format plus t0, dur (Sekunden); Huellkurve sin(pi u), u = (t - t0) / dur.
   Fuer die GPU: pack(F, opt) -> Float32Array (<= 8 Kraefte x 24 Zahlen); der Shader in forcesgl.js rechnet dieselbe Formel (gleiche Hash-Funktion mit ganzen Zahlen). */
(function (root) {
  const DISP = 0.035, MAX = 8, MAXF = 3, GUST_V = 0.45, TAPS = 12, TAP_DT = 0.04, NSTREAM = 200, STEPS = 10, STRIDE = 24, MAX_ZONES = 4;
  const TYPES = ['wind', 'vortex', 'sink', 'gravity', 'cone', 'ring'], TYPE_ID = { wind: 1, vortex: 2, sink: 3, gravity: 4, cone: 5, ring: 6 };
  const TYPE_LABEL = { wind: 'Wind', vortex: 'Wirbel', sink: 'Sog / Druck', gravity: 'Schwerkraft', cone: 'Windstoß mit Ursprung', ring: 'Wandernder Ring' };
  const WAVE = { spd: [-3, 3], wd: [0.04, 2.5], soft: [0.01, 0.8], rch: [0.2, 3.5], ang: [0.05, 1.5] };
  const isWave = ty => ty === 'cone' || ty === 'ring';
  const BEH = [['auto', 'Auto'], ['spring', 'Federnd'], ['bend', 'Biegsam'], ['rigid', 'Starr']];
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
  const smooth = u => u * u * (3 - 2 * u);

  /* ---------- Rauschen mit ganzzahligem Hash (gleiche Bits in JS und GLSL) ---------- */
  function hash(i, seed) {
    let h = (Math.imul(i | 0, 0x9E3779B1) ^ Math.imul(seed | 0, 0x85EBCA6B)) >>> 0;
    h = (h ^ (h >>> 15)) >>> 0; h = Math.imul(h, 0x2C1B3C6D) >>> 0; h = (h ^ (h >>> 12)) >>> 0; h = Math.imul(h, 0x297A2D39) >>> 0; h = (h ^ (h >>> 15)) >>> 0;
    return (h >>> 8) / 16777216;
  }
  function noise1(x, seed) {
    const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f), a = hash(i, seed), b = hash(i + 1, seed);
    return a + (b - a) * u;
  }
  const hash2 = (ix, iy, seed) => hash((Math.imul(ix | 0, 0x27D4EB2F) + Math.imul(iy | 0, 0x165667B1)) | 0, seed);
  function noise2(x, y, seed) {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed), c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
    const top = a + (b - a) * ux, bot = c + (d - c) * ux;
    return top + (bot - top) * uy;
  }

  /* ---------- Zustand ---------- */
  const defaults = () => ({ on: false, beh: 'auto', show: true, hold: 0.5, items: [] });
  const DEF = {
    wind: { x: 0.5, y: 0.5, dx: 1, dy: 0, str: 0.6, gust: 0.6, turb: 0.25, size: 0.45, spin: 1 },
    vortex: { x: 0.5, y: 0.5, dx: 1, dy: 0, str: 0.7, gust: 0.2, turb: 0, size: 0.35, spin: 1 },
    sink: { x: 0.5, y: 0.5, dx: 1, dy: 0, str: 0.7, gust: 0.2, turb: 0, size: 0.4, spin: 1 },
    gravity: { x: 0.5, y: 0.5, dx: 0, dy: 1, str: 0.5, gust: 0, turb: 0, size: 0.5, spin: 1 },
    cone: { x: 0.5, y: 0.5, dx: 1, dy: 0, str: 0.7, gust: 0.5, turb: 0, size: 0.45, spin: 1, spd: 0.8, wd: 0.9, soft: 0.3, rch: 1.9, ang: 0.7 },
    ring: { x: 0.5, y: 0.5, dx: 1, dy: 0, str: 0.7, gust: 0.2, turb: 0, size: 0.4, spin: -1, spd: 0.75, wd: 0.35, soft: 0.2, rch: 1.5 }
  };
  function newItem(type, over) {
    if (!DEF[type]) type = 'wind';
    return Object.assign({ type }, DEF[type], { zone: null, inv: false, sd: 1 }, over || {});
  }
  /* einen Eintrag pruefen und auffuellen (gibt eine neue Kopie zurueck, null bei ungueltiger Art) */
  function normItem(it, i) {
    if (!it || typeof it !== 'object' || !DEF[it.type]) return null;
    const d = DEF[it.type], o = { type: it.type };
    o.x = clamp(num(it.x, d.x), -0.5, 1.5); o.y = clamp(num(it.y, d.y), -0.5, 1.5);
    let dx = num(it.dx, d.dx), dy = num(it.dy, d.dy); const l = Math.hypot(dx, dy); if (l < 1e-6) { dx = d.dx; dy = d.dy; } else { dx /= l; dy /= l; }
    o.dx = dx; o.dy = dy;
    o.str = clamp(num(it.str, d.str), 0, 1); o.gust = clamp(num(it.gust, d.gust), 0, 1); o.turb = clamp(num(it.turb, d.turb), 0, 1); o.size = clamp(num(it.size, d.size), 0, 1);
    o.spin = num(it.spin, 1) < 0 ? -1 : 1;
    if (isWave(it.type)) Object.keys(WAVE).forEach(k => { if (k === 'ang' && it.type === 'ring') return; o[k] = clamp(num(it[k], d[k]), WAVE[k][0], WAVE[k][1]); });
    o.zone = typeof it.zone === 'string' && it.zone ? it.zone : null; o.inv = !!it.inv;
    if (it.zsoft != null && +it.zsoft > 0) o.zsoft = clamp(+it.zsoft, 0, 20);
    if (it.zstr != null && +it.zstr < 1) o.zstr = clamp(+it.zstr || 0, 0, 1);
    o.sd = Math.floor(clamp(num(it.sd, (i || 0) + 1), 1, 9999));
    if (it.dur != null && +it.dur > 0) { o.dur = +it.dur; o.t0 = num(it.t0, 0); }
    return o;
  }
  /* fehlende Felder fuellen, Werte pruefen; aendert F direkt und gibt es zurueck */
  function ensure(F) {
    const d = defaults();
    if (!F || typeof F !== 'object') return d;
    if (typeof F.on !== 'boolean') F.on = d.on;
    if (!BEH.some(b => b[0] === F.beh)) F.beh = d.beh;
    if (typeof F.show !== 'boolean') F.show = d.show;
    F.hold = clamp(num(F.hold, d.hold), 0, 1);   /* Halt (Stufe 10 D): wie fest Bluetenblaetter und Blaetter sitzen, 0 = loesen sich leicht, 1 = bleiben dran */
    F.items = (Array.isArray(F.items) ? F.items : []).slice(0, MAX).map(normItem).filter(Boolean);
    return F;
  }
  /* wirkt irgendetwas? hasExtra: zeitlich begrenzte Kraefte (Impulse) sind gerade da und wirken auch bei ausgeschalteten Dauer-Kraeften */
  const active = (F, hasExtra) => !!(hasExtra || (F && F.on && Array.isArray(F.items) && F.items.some(it => it && it.str > 0)));
  /* Wirkungsweise: 'off' | 'spring' (GPU-Pass nach dem Stil) | 'bend' (Erzeuger mit Geruest biegt sich); canBend = die Quelle kann sich biegen */
  function mode(F, canBend, hasExtra) {
    if (!active(F, hasExtra)) return 'off';
    const b = (F && F.beh) || 'auto';
    if (b === 'rigid') return 'off';
    if (b === 'spring') return 'spring';
    return canBend ? 'bend' : 'spring';   /* Auto und Biegsam: Erzeuger mit Geruest biegt sich, alles andere federt */
  }

  /* ---------- Feld ---------- */
  /* Liste, die wirklich gerechnet wird: zeitlich begrenzte zuerst (sie gewinnen, wenn mehr als MAX da sind), dann die Dauer-Kraefte */
  function listOf(F, extra) { return (extra && extra.length ? extra.concat((F && F.items) || []) : ((F && F.items) || [])).slice(0, MAX); }
  /* Impulse (Block C): aktive zeitlich begrenzte Kraefte zur Zeit t aus window.DotImpulse.activeForces(R, t); leer, solange es das Modul nicht liefert */
  function extraAt(R, t) {
    const I = root.DotImpulse, l = I && typeof I.activeForces === 'function' ? I.activeForces(R, t) : null;
    return Array.isArray(l) ? l : [];
  }
  let ZONE_AT = null;
  const setZoneAt = f => { ZONE_AT = typeof f === 'function' ? f : null; };
  function zoneWeight(it, x, y, zoneAt) {
    if (!it.zone) return 1;
    const f = zoneAt || ZONE_AT; if (!f) return 1;
    let v = clamp(+f(it.zone, x, y) || 0, 0, 1); if (it.inv) v = 1 - v;
    return it.zstr == null ? v : v * it.zstr;
  }
  const envOf = (it, t) => { if (!(it.dur > 0)) return 1; const u = (t - (it.t0 || 0)) / it.dur; return u <= 0 || u >= 1 ? 0 : (isWave(it.type) ? 1 : Math.sin(Math.PI * u)); };
  const sstep = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
  /* Band hinter einer wandernden Front (wie impulse.js shape): Abstand s zum Ursprung, Front bei r; w 0..1 */
  function waveBand(s, r, wd, soft, rch) {
    const sf = Math.max(soft, 1e-4), dd = s - r;
    return (1 - sstep(-0.5 * sf, 0.5 * sf, dd)) * sstep(-wd - sf, -wd, dd) * (1 - sstep(rch - 0.15, rch, s));
  }
  /* cone / ring: Kraftvektor an (x, y) zur Zeit t (null ausserhalb des Bandes) */
  function waveOne(it, x, y, t, aspect, sd) {
    const age = t - (it.t0 || 0); if (age < 0) return null;
    const qx = (x - it.x) * aspect, qy = y - it.y, L = Math.hypot(qx, qy); if (L < 1e-6) return null;
    const spd = it.spd == null ? 0.8 : it.spd, rch = it.rch == null ? 1.9 : it.rch, r = spd >= 0 ? spd * age : rch + spd * age;
    let w = waveBand(L, r, it.wd == null ? 0.9 : it.wd, it.soft == null ? 0.3 : it.soft, rch);
    if (w <= 0) return null;
    const rx = qx / L, ry = qy / L;
    if (it.type === 'ring') { const m = it.str * 1.2 * w * (1 - 0.5 * it.gust + it.gust * noise1(L * 2.5 - 1.2 * t + 7.3, sd + 31)), sp = it.spin < 0 ? -1 : 1; return [-rx * m * sp, -ry * m * sp]; }
    const dl = Math.hypot(it.dx, it.dy) || 1, ux = it.dx / dl, uy = it.dy / dl, cc = Math.cos(it.ang == null ? 0.7 : it.ang);
    w *= sstep(cc - 0.08, cc + 0.08, rx * ux + ry * uy);
    if (w <= 0) return null;
    let vx = ux + 0.55 * rx, vy = uy + 0.55 * ry; const vl = Math.hypot(vx, vy) || 1; vx /= vl; vy /= vl;
    const a = it.str * 1.3 * w * (1 - 0.5 * it.gust + it.gust * noise1(L * 2.5 - 1.2 * t + 7.3, sd + 31));
    return [vx * a, vy * a];
  }
  function one(it, x, y, t, aspect, i) {
    const sd = it.sd || (i + 1), str = it.str;
    if (!(str > 0)) return null;
    if (isWave(it.type)) return waveOne(it, x, y, t, aspect, sd);
    if (it.type === 'wind') {
      const l = Math.hypot(it.dx, it.dy) || 1, ux = it.dx / l, uy = it.dy / l, px = x * aspect, py = y;
      const lam = 0.25 + 1.25 * it.size, s = px * ux + py * uy, c = -px * uy + py * ux;
      const sw = s + lam * 0.8 * (noise1(c / (lam * 1.3), sd + 11) - 0.5);   /* Wellenfronten sind leicht gekruemmt */
      const w = noise1((sw - GUST_V * t) / lam + 3.7, sd);
      const a = str * (1 - 0.6 * it.gust + 1.5 * it.gust * w * w);
      let vx = ux, vy = uy;
      if (it.turb > 0) {
        const f = 2.6, k = 0.6 * it.turb;
        vx += k * (noise2(px * f + 0.55 * t, py * f, sd + 21) - 0.5) * 2; vy += k * (noise2(px * f + 31.7, py * f - 0.5 * t, sd + 22) - 0.5) * 2;
      }
      return [vx * a, vy * a];
    }
    if (it.type === 'gravity') { const l = Math.hypot(it.dx, it.dy) || 1; return [it.dx / l * str * 0.8, it.dy / l * str * 0.8]; }
    const dx = (x - it.x) * aspect, dy = y - it.y, r = Math.hypot(dx, dy); if (r < 1e-6) return null;
    const R = 0.05 + 0.6 * it.size, q = r / R, f = q * Math.exp(0.5 * (1 - q * q));
    const mod = 1 - 0.5 * it.gust + it.gust * noise1(t * 0.45 + 5.1, sd);
    const m = str * 1.2 * f * mod, sp = it.spin < 0 ? -1 : 1;
    if (it.type === 'vortex') return [-dy / r * m * sp, dx / r * m * sp];
    return [-dx / r * m * sp, -dy / r * m * sp];
  }
  function fieldAt(F, x, y, t, opt) {
    opt = opt || {}; const aspect = opt.aspect || 1, list = listOf(F, opt.extra), zoneAt = opt.zoneAt;
    let fx = 0, fy = 0;
    for (let i = 0; i < list.length; i++) {
      const it = list[i]; if (!it) continue;
      const e = envOf(it, t); if (e <= 0) continue;
      const v = one(it, x, y, t, aspect, i); if (!v) continue;
      const z = zoneWeight(it, x, y, zoneAt); if (z <= 0) continue;
      fx += v[0] * e * z; fy += v[1] * e * z;
    }
    const m = Math.hypot(fx, fy);
    if (m > MAXF) { fx *= MAXF / m; fy *= MAXF / m; }
    return [fx, fy];
  }

  /* Federn: Antwort eines gedaempften Schwingers (2,4 Hz, Daempfung 0,35) auf das Feld, als Summe verzoegerter Feldwerte.
     Gewichte summieren zu 1 (ein ruhendes Feld ergibt genau das Feld); die negative Nachschwingung macht das Zurueckfedern. */
  function springWeights() {
    const w0 = 2 * Math.PI * 2.4, z = 0.35, wd = w0 * Math.sqrt(1 - z * z), out = [];
    let sum = 0;
    for (let j = 0; j < TAPS; j++) { const tau = (j + 0.5) * TAP_DT, v = Math.exp(-z * w0 * tau) * Math.sin(wd * tau) * w0 / Math.sqrt(1 - z * z) * TAP_DT; out.push(v); sum += v; }
    return out.map(v => v / sum);
  }
  const SW = springWeights();
  function response(F, x, y, t, opt) {
    let rx = 0, ry = 0;
    for (let j = 0; j < TAPS; j++) { const v = fieldAt(F, x, y, t - (j + 0.5) * TAP_DT, opt); rx += SW[j] * v[0]; ry += SW[j] * v[1]; }
    return [rx, ry];
  }

  /* ---------- Stromlinien fuer die Anzeige ---------- */
  /* n kurze Linien (je STEPS Schritte) ab einem festen, leicht verwackelten Gitter; Rueckgabe [{ p: Float32Array [x0, y0, x1, y1, ...], m: Betrag am Anfang }]
     Laenge je Schritt waechst mit dem Betrag: starke Kraefte = lange Linien. Gleiche Eingabe -> gleiche Linien. */
  function streamlines(F, t, n, opt) {
    opt = opt || {}; n = n || NSTREAM; const aspect = opt.aspect || 1, out = [];
    const cols = Math.max(1, Math.round(Math.sqrt(n * aspect))), rows = Math.max(1, Math.ceil(n / cols));
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      if (out.length >= n) break;
      const k = r * cols + c;
      let x = (c + 0.15 + 0.7 * hash(k, 77)) / cols, y = (r + 0.15 + 0.7 * hash(k, 78)) / rows;
      const v0 = fieldAt(F, x, y, t, opt), m0 = Math.hypot(v0[0], v0[1]);
      if (m0 < 0.03) continue;
      const p = new Float32Array((STEPS + 1) * 2); p[0] = x; p[1] = y; let kk = 1;
      for (let s = 0; s < STEPS; s++) {
        const v = fieldAt(F, x, y, t, opt), m = Math.hypot(v[0], v[1]); if (m < 1e-4) break;
        const step = 0.006 + 0.012 * Math.min(m, 2);
        x += v[0] / m * step / aspect; y += v[1] / m * step;
        p[kk * 2] = x; p[kk * 2 + 1] = y; kk++;
      }
      out.push({ p: p.subarray(0, kk * 2), m: m0 });
    }
    return out;
  }

  /* ---------- Uniform-Satz fuer den Shader ---------- */
  /* { u: Float32Array(MAX * STRIDE), n, zones: [Zonen-Schluessel (<= MAX_ZONES)], specs: [{src, inv, soft}] }.
     Je Kraft: [art, x, y, str,  dx, dy, size, gust,  turb, spin, zone-Platz (-1 = keine), inv,  t0, dur, sd, zstr,  spd, wd, soft, rch,  ang, 0, 0, 0].
     Verschiedene Zonen teilen sich MAX_ZONES Plaetze (Maske je Platz); jede weitere Zone wirkt nicht als Zone. */
  function pack(F, opt) {
    opt = opt || {}; const list = listOf(F, opt.extra), u = new Float32Array(MAX * STRIDE), zones = [], specs = [];
    list.forEach((it, i) => {
      if (!it) return;
      let slot = -1;
      if (it.zone) {
        slot = zones.indexOf(it.zone);
        if (slot < 0 && zones.length < MAX_ZONES) { zones.push(it.zone); specs.push({ src: it.zone, soft: it.zsoft || 0 }); slot = zones.length - 1; }
      }
      const o = i * STRIDE;
      u[o] = TYPE_ID[it.type] || 0; u[o + 1] = it.x; u[o + 2] = it.y; u[o + 3] = it.str;
      u[o + 4] = it.dx; u[o + 5] = it.dy; u[o + 6] = it.size; u[o + 7] = it.gust;
      u[o + 8] = it.turb; u[o + 9] = it.spin < 0 ? -1 : 1; u[o + 10] = slot; u[o + 11] = it.inv ? 1 : 0;
      u[o + 12] = it.t0 || 0; u[o + 13] = it.dur > 0 ? it.dur : 0; u[o + 14] = it.sd || (i + 1); u[o + 15] = it.zstr == null ? 1 : it.zstr;
      u[o + 16] = it.spd == null ? 0 : it.spd; u[o + 17] = it.wd == null ? 0 : it.wd; u[o + 18] = it.soft == null ? 0 : it.soft; u[o + 19] = it.rch == null ? 0 : it.rch; u[o + 20] = it.ang == null ? 0 : it.ang;
    });
    return { u, n: Math.min(MAX, list.length), zones, specs };
  }
  /* Gegenstueck zu pack (fuer Tests): Uniform-Satz -> Items */
  function unpack(u) {
    const ids = ['', 'wind', 'vortex', 'sink', 'gravity', 'cone', 'ring'], out = [];
    for (let i = 0; i < MAX; i++) {
      const o = i * STRIDE, ty = u[o]; if (!ty) continue;
      out.push({ type: ids[ty], x: u[o + 1], y: u[o + 2], str: u[o + 3], dx: u[o + 4], dy: u[o + 5], size: u[o + 6], gust: u[o + 7], turb: u[o + 8], spin: u[o + 9], slot: u[o + 10], inv: !!u[o + 11], t0: u[o + 12], dur: u[o + 13], sd: u[o + 14], zstr: u[o + 15], spd: u[o + 16], wd: u[o + 17], soft: u[o + 18], rch: u[o + 19], ang: u[o + 20] });
    }
    return out;
  }
  /* Feld aus einem Uniform-Satz (rechnet wie der Shader, mit zonenfreien Kraeften oder Slot-Gewichten zw[slot]); fuer Vergleiche gegen die GPU */
  function fieldFromPacked(u, x, y, t, aspect, zw) {
    const list = unpack(u).map((q, i) => Object.assign({}, q, { dur: q.dur > 0 ? q.dur : undefined }));
    let fx = 0, fy = 0;
    unpack(u).forEach(q => {
      const e = envOf(q, t); if (e <= 0) return;
      const v = one(q, x, y, t, aspect, 0); if (!v) return;
      let z = 1; if (q.slot >= 0) { z = clamp(zw && zw[q.slot] != null ? zw[q.slot] : 1, 0, 1); if (q.inv) z = 1 - z; z *= q.zstr; }
      fx += v[0] * e * z; fy += v[1] * e * z;
    });
    void list;
    const m = Math.hypot(fx, fy); if (m > MAXF) { fx *= MAXF / m; fy *= MAXF / m; }
    return [fx, fy];
  }

  /* ---------- Pfeil ziehen (Werkzeug "Kraft") ---------- */
  /* Pfeil von (x0, y0) nach (x1, y1) (Bildanteile) -> { dx, dy, str }; Laenge 0,4 Bildhoehen = Staerke 1; zu kurz -> null */
  function fromArrow(x0, y0, x1, y1, aspect) {
    aspect = aspect || 1; const ax = (x1 - x0) * aspect, ay = y1 - y0, l = Math.hypot(ax, ay);
    if (l < 0.015) return null;
    return { dx: ax / l, dy: ay / l, str: clamp(l / 0.4, 0.05, 1) };
  }
  /* Spitze des Pfeils einer Kraft (Bildanteile), Umkehrung von fromArrow */
  function arrowEnd(it, aspect) { aspect = aspect || 1; const l = Math.max(0.05, 0.4 * it.str); return [it.x + it.dx * l / aspect, it.y + it.dy * l]; }

  const API = { DISP, MAX, MAXF, GUST_V, TAPS, TAP_DT, NSTREAM, STEPS, STRIDE, MAX_ZONES, WAVE, waveBand, TYPES, TYPE_ID, TYPE_LABEL, BEH, DEF, hash, noise1, noise2, defaults, newItem, normItem, ensure, active, mode,
    fieldAt, response, springWeights, SW, streamlines, pack, unpack, fieldFromPacked, listOf, extraAt, setZoneAt, zoneWeight, envOf, fromArrow, arrowEnd };
  root.DotForces = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : this);
