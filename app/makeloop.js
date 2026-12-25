'use strict';
/* i18n-done (Stufe 16): keine eigenen Anzeigetexte, nur Zeichenhilfen */
/* DOT LAB - Stufe 16: gemeinsame Hilfen der gezeichneten ASCII-Szenen (window.DotMakeLoop). Rein, ohne DOM, in Node testbar.

   Die vier Szenen-Erzeuger (makestreet.js, makeeye.js, maketree.js, makecity.js) zeichnen ein ruhiges, einfaches Motiv aus Flaechen und Umrissen
   auf dunklem Grund und bewegen es als nahtlose Schleife: Alles ist eine Funktion der Schleifenphase ph = (t mod PERIOD) / PERIOD, und jede
   Bewegung hat ganzzahlig viele Umlaeufe je Schleife (fallender Schnee, laufende Striche, Funkeln, Lidschlag). Darum ist das Bild bei t = 0
   und t = PERIOD dasselbe, auch bei Tempo "doppelt" (zwei volle Umlaeufe).

   phase(t) -> 0..1; PERIOD = 8 Sekunden; reduced() = prefers-reduced-motion (settings.js kann die Abfrage erzwingen): dann steht das Bild still (live false)
   stage(W, H) -> { x, y, w, h, u }: eine 9:16-Buehne, so gross wie moeglich, mittig im Canvas (Story: das ganze Bild); u = Pixel je Entwurfseinheit (Entwurf: 900 px Buehnenbreite)
   Farben: hex(h) -> [r,g,b], mix(a, b, t) -> '#rrggbb', rgba(h, a) -> 'rgba(...)'
   Flocken: flakes(R, n) -> Liste, drawFlakes(ctx, list, count, W, H, u, ph, tempo, color, alpha) */
(function (root) {
  const M = root.DotMakers || (typeof require !== 'undefined' ? require('./makers.js') : null);
  if (!M) return;
  const TAU = Math.PI * 2;
  let PERIOD = 8;   /* Schleifendauer der gerade gezeichneten Szene (8 oder 12 s, Regler loop); reg() setzt sie je draw/info und stellt sie danach zurueck */
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const sm = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const fract = v => v - Math.floor(v);

  const periodOf = (p, circle) => (circle && p && String(p.story) === '1' ? 10 : (p && String(p.loop) === '12' ? 12 : 8));   /* Runde 9: eine Geschichte (story = '1') ist ein 20-s-Kreis, alle Bewegungen laufen mit der Periode 10 s (Teiler von 20), Bild bei 20 s = Bild bei 0 */
  const phase = t => { t = +t || 0; return (((t % PERIOD) + PERIOD) % PERIOD) / PERIOD; };
  const reduced = () => { try { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } };

  const tph = t => (reduced() ? 0 : phase(t));   /* Phase fuer draw(): bei reduzierter Bewegung steht das Bild auf Phase 0 */

  function stage(W, H) {
    const w = Math.min(W, H * 9 / 16), h = w * 16 / 9;
    return { x: (W - w) / 2, y: (H - h) / 2, w, h, u: w / 900 };
  }

  /* ---------- Farben ---------- */
  const hex = h => { h = String(h).replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; };
  const toHex = c => '#' + c.map(v => { v = Math.round(clamp(v, 0, 255)); return (v < 16 ? '0' : '') + v.toString(16); }).join('');
  const mix = (a, b, t) => { const x = hex(a), y = hex(b); return toHex([lerp(x[0], y[0], t), lerp(x[1], y[1], t), lerp(x[2], y[2], t)]); };
  const rgba = (h, a) => { const c = hex(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (Math.round(clamp(a, 0, 1) * 1000) / 1000) + ')'; };

  /* weicher Lichtfleck (additiv): Mitte x, y, Radius r, Farbe, Staerke a */
  function glow(ctx, x, y, r, col, a) {
    if (!(a > 0.004) || !(r > 0.5)) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(col, a)); g.addColorStop(0.35, rgba(col, a * 0.42)); g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const poly = (ctx, pts) => { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.closePath(); };
  /* senkrechter Verlauf ueber das ganze Canvas: stops = [[0..1, '#hex'], ...] */
  function vgrad(ctx, y0, y1, stops) {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    stops.forEach(s => g.addColorStop(s[0], s[1]));
    return g;
  }

  /* ---------- Schnee ---------- */
  function flakes(R, n) {
    const a = [];
    for (let i = 0; i < n; i++) { const z = R(); a.push({ x: R(), y: R(), z, k: 1 + Math.floor(z * 2.999), ph: R(), n: 1 + Math.floor(R() * 2) }); }
    return a;
  }
  /* count = wie viele der Liste; tempo 1 oder 2 (ganzzahlig, sonst reisst die Schleife). Drei Tiefenebenen: hinten klein und langsam (k 1), Mitte (k 2),
     vorn gross und schnell (k 3, als weicher Lichtfleck wie ausser Fokus) */
  function drawFlakes(ctx, list, count, W, H, u, ph, tempo, col, alpha) {
    const n = Math.min(list.length, Math.max(0, Math.round(count))), m = 40 * u, A = alpha == null ? 1 : alpha;
    for (let i = 0; i < n; i++) {
      const f = list[i], y = fract(f.y + f.k * tempo * ph) * (H + 2 * m) - m;
      const x = f.x * W + Math.sin(TAU * (f.n * tempo * ph + f.ph)) * (5 + 22 * f.z) * u;
      const r = (1.5 + 5.2 * Math.pow(f.z, 2.6)) * u, a = clamp((0.28 + 0.62 * f.z) * A, 0, 1);
      if (f.z > 0.82) { glow(ctx, x, y, r * 2.1, col, a); continue; }
      ctx.globalAlpha = a; ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /* Aufbau-Einstieg (Regler intro = '1', Standard aus): in den ersten 2 Sekunden (absolute Zeit, einmalig vor der Schleife) erscheinen die Zeichenzellen
     eine nach der anderen, von oben nach unten und gestreut; danach ist das Bild die Schleife. Zelle wie im Look der Szenen (6,5 x 13 Quellpixel). */
  const INTRO_S = 2, CELL_W = 6.5, CELL_H = 13;
  const cellHash = (x, y) => { let h = Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  function introMask(ctx, W, H, t) {
    const q = clamp((+t || 0) / INTRO_S, 0, 1); if (q >= 1) return;
    const rev = sm(q) * 1.02, cols = Math.ceil(W / CELL_W), rows = Math.ceil(H / CELL_H);
    ctx.save(); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.fillStyle = '#03040a'; ctx.beginPath();
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { if (0.7 * cellHash(x, y) + 0.3 * (y / rows) > rev) ctx.rect(x * CELL_W, y * CELL_H, CELL_W, CELL_H); }
    ctx.fill(); ctx.restore();
  }

  /* Ein Erzeuger der Familie "szene": immer ein Bild ohne Wachstum, live, solange die Bewegung nicht abgeschaltet ist.
     Zwei versteckte Regler (nicht in der Oberflaeche, aendern die Kennung nur wenn gesetzt): loop = '12' (Schleife 12 statt 8 s), intro = '1' (Aufbau-Einstieg) */
  function reg(id, def) {
    const inner = def.draw, info = def.info, params = (def.params || []).concat([{ k: 'loop', label: 'Schleifendauer', type: 'txt', max: 2, def: '', hidden: true }, { k: 'intro', label: 'Aufbau', type: 'txt', max: 1, def: '', hidden: true }]);
    const draw = (ctx, m, p, W, H, t, prog, env) => {
      PERIOD = periodOf(p, def.circle);
      try { inner(ctx, m, p, W, H, t, prog, env); if (p && p.intro === '1' && !reduced()) introMask(ctx, W, H, t); } finally { PERIOD = 8; }
    };
    const inf = info ? (m, p, pg) => { PERIOD = periodOf(p, def.circle); try { return info(m, p, pg); } finally { PERIOD = 8; } } : undefined;
    return M.register(id, Object.assign({ family: 'szene', animated: false, live: () => !reduced() }, def, { params, draw }, inf ? { info: inf } : {}));
  }

  const API = { get PERIOD() { return PERIOD; }, periodOf, introMask, INTRO_S, TAU, clamp, lerp, sm, fract, phase, tph, reduced, stage, hex, toHex, mix, rgba, glow, poly, vgrad, flakes, drawFlakes, reg };
  root.DotMakeLoop = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : this);
