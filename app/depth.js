'use strict';
/* DOT LAB - Phase 5 I2: Tiefen-Ebenen aus einem Foto, Parallaxe (window.DotDepth).
   Lokale, reduzierte Form: KEINE KI-Tiefenschaetzung (das Modell kaeme aus dem Netz). Die Tiefe entsteht aus vorhandenen Quellen:
     - Freistell-Maske (masks.js / cutout.js, "Als Maske nutzen"): Motiv = vorn (Tiefe 1), alles andere = Hintergrund.
     - Ebenenzahl 2: Motiv + Hintergrund (Tiefe 0).  Ebenenzahl 3: zusaetzlich ein senkrechter Verlauf im Hintergrund
       (unten naeher, oben ferner, stufenlos - wie ein Boden, der sich in die Ferne zieht).
   Parallaxe: eine Blickposition p = (x, y) in [-1, 1] (Maus oder sanfte Eigenbewegung) verschiebt jede Ebene je nach Tiefe d um
     disp(d) = -p * K * Tiefenwirkung * (d - 0.3)      (K = 0.05 der Bildbreite; Drehpunkt bei Tiefe 0.3)
   Motiv und ferner Hintergrund wandern also gegeneinander, zusammen um K * Tiefenwirkung (bei 1280 px und Wirkung 0,5 etwa 32 px).
   Luecken: alle Ebenen werden um den Faktor Z = 1 + 2 * Maximalversatz vergroessert (nie ein Griff ueber den Bildrand), der Hintergrund hinter dem
   Motiv wird aus der Umgebung gefuellt (Mip-Pyramide ueber das Bild ohne Motiv), sodass auch das freigelegte Stueck keine Motivfarbe zeigt.
   Zustand (S.depth, STATE_VERSION 8): { on:false, amt:0.5, layers:2|3, auto:true, mouse:true }. Die Blickposition ist KEIN Zustand (Laufzeit, DotDepth.pose).
   Teil 1: reine Funktionen (Node-testbar). Teil 2: Engine (Shader, depthStage nach dem Platzieren der Quelle in stageSource, Masken-Verschiebung).
   Teil 3: Laufzeit (Blickposition glaetten, Maus), Teil 4: Hilfstexte fuer die Oberflaeche. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B2: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);   /* i18n-done */
  const K = 0.05, REF = 0.3, NEAR = 0.45, YF = 0.6;      // Versatz (Anteil der Bildbreite), Drehpunkt, Tiefe des unteren Hintergrunds, Hoehenfaktor
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
  const DEFAULTS = { on: false, amt: 0.5, layers: 2, auto: true, mouse: true };

  /* ---------- Teil 1 ---------- */
  function normalize(d) {
    d = d && typeof d === 'object' ? d : {};
    return { on: !!d.on, amt: clamp(num(d.amt, DEFAULTS.amt), 0, 1), layers: +d.layers === 3 ? 3 : 2, auto: d.auto !== false, mouse: d.mouse !== false };
  }
  // wirkt die Tiefe? (eingeschaltet UND Maske geladen UND Bild/Video als Quelle)
  const isActive = (d, hasMask, kind) => !!d && !!d.on && !!hasMask && (kind === 'image' || kind === 'video');
  // Versatz (uv-Einheiten, GL: y nach oben) einer Ebene mit Tiefe dep bei Blickposition p
  const disp = (dep, amt, px, py) => { const f = -K * amt * (dep - REF); return [px * f, py * f * YF]; };
  // Geometrie der Ebenen fuer Wirkung amt und Blickposition (px, py): Versatz je Ebene und Vergroesserung Z
  function geometry(d, px, py) {
    d = normalize(d); px = clamp(num(px, 0), -1, 1); py = clamp(num(py, 0), -1, 1);
    const fg = disp(1, d.amt, px, py), far = disp(0, d.amt, px, py), near = d.layers === 3 ? disp(NEAR, d.amt, px, py) : far;
    return { fg, far, near, Z: zoomOf(d.amt), n3: d.layers === 3 };
  }
  // Vergroesserung, die jeden Zugriff im Bild haelt (groesster Versatz: Motiv mit Tiefe 1 bei |p| = 1)
  const zoomOf = amt => 1 + 2 * K * clamp(num(amt, 0), 0, 1) * (1 - REF) + 1e-4;
  // Abbildung Ausgabe-uv -> Quell-uv einer Ebene (wie im Shader)
  const look = (uv, dsp, Z) => [0.5 + (uv[0] - 0.5 - dsp[0]) / Z, 0.5 + (uv[1] - 0.5 - dsp[1]) / Z];
  // Verlauf des Hintergrunds (0 oben, 1 unten) an der GL-Hoehe y (0 = unten)
  const grad = y => { const t = clamp(1 - y, 0, 1), s = clamp((t - 0.1) / 0.8, 0, 1); return s * s * (3 - 2 * s); };
  // Hintergrund-Versatz an Hoehe y
  function bgDisp(g, y) { const w = g.n3 ? grad(y) : 0; return [g.far[0] + (g.near[0] - g.far[0]) * w, g.far[1] + (g.near[1] - g.far[1]) * w]; }
  // Eigenbewegung: sanfte Lissajous-Bahn, t in Sekunden
  const autoPath = t => [Math.sin(t * 0.45) * 0.85, Math.sin(t * 0.31 + 1) * 0.5];
  // Versatz in Pixeln bei Ausgabebreite W (nur x) fuer Tests/Hinweise
  const pixelShift = (d, W, px) => { const g = geometry(d, px, 0); return { fg: g.fg[0] * W, far: g.far[0] * W, rel: Math.abs(g.fg[0] - g.far[0]) * W }; };

  /* ---------- Teil 2: Engine ---------- */
  const SH = root.DotShaders;
  if (SH && SH._H) {
    const H = SH._H;
    const LOOK = 'vec2 dpLook(vec2 uv, vec2 d, float z){ return vec2(.5) + (uv - vec2(.5) - d) / z; }\n';
    /* Bild ohne Motiv, 1/4 Aufloesung: rgb = Farbe * gueltig, a = gueltig (Motiv um einen Rand vergroessert = ungueltig); danach Mip-Kette */
    SH.dp_prep = H + `uniform sampler2D uBase, uMask; uniform vec2 uTexel, uRad;
void main(){
  vec3 c = (texture(uBase, vUv + uTexel * vec2(-1., -1.)).rgb + texture(uBase, vUv + uTexel * vec2(1., -1.)).rgb
          + texture(uBase, vUv + uTexel * vec2(-1., 1.)).rgb + texture(uBase, vUv + uTexel * vec2(1., 1.)).rgb) * .25;
  float m = texture(uMask, vUv).r;
  for (int i = 0; i < 16; i++) { float a = float(i) * .3926991; vec2 dr = vec2(cos(a), sin(a));
    m = max(m, texture(uMask, vUv + dr * uRad).r); m = max(m, texture(uMask, vUv + dr * uRad * .5).r); }
  float v = 1. - smoothstep(.05, .5, m);
  o = vec4(c * v, v);
}`;
    /* Zusammensetzen: Hintergrund (je Hoehe verschoben, hinter dem Motiv aus der Fuellung) + Motiv (eigener Versatz, Maske wandert mit) */
    SH.dp_comp = H + LOOK + `uniform sampler2D uBase, uMask, uFill; uniform vec2 uDF, uDFar, uDNear; uniform float uZ, uN3;
void main(){
  float s = clamp((1. - vUv.y - .1) / .8, 0., 1.); float w = uN3 > .5 ? s * s * (3. - 2. * s) : 0.;
  vec2 ub = dpLook(vUv, mix(uDFar, uDNear, w), uZ), uf = dpLook(vUv, uDF, uZ);
  vec3 bc = texture(uBase, ub).rgb;
  float v = smoothstep(.25, .95, textureLod(uFill, ub, 0.).a);
  if (v < .999) {
    vec3 res = vec3(0.); float rem = 1.;
    for (int i = 0; i < 9; i++) { vec4 t = textureLod(uFill, ub, float(i)); float k = clamp(t.a * 2., 0., 1.) * rem; res += k * t.rgb / max(t.a, 1e-3); rem -= k; }
    res += rem * bc;
    bc = mix(res, bc, v);
  }
  float m = smoothstep(.35, .85, texture(uMask, uf).r);
  o = vec4(mix(bc, texture(uBase, uf).rgb, m), 1.);
}`;
    SH.dp_shift = H + LOOK + `uniform sampler2D uTex; uniform vec2 uD; uniform float uZ;
void main(){ o = vec4(texture(uTex, dpLook(vUv, uD, uZ)).rgb, 1.); }`;
  }

  const DE = root.DotEngine && root.DotEngine.prototype;
  if (DE) {
    const E = DE;
    const active = (eng, R) => !!R && !!R.depth && isActive(R.depth, eng.hasMask && eng.hasMask('subject'), R.src && R.src.kind);
    const ids = new WeakMap(); let idN = 0;
    const idOf = o => { if (!ids.has(o)) ids.set(o, ++idN); return ids.get(o); };
    E.depthStats = E.depthStats || { place: 0, prep: 0, comp: 0 };
    /* Nach dem Platzieren der Quelle (stageSource): base -> Tiefenbild. Inaktiv: base unveraendert (pixelgleich). */
    E.depthStage = function (R, o, base, W, H, T, useMap) {
      if (!active(this, R)) return base;
      const mk = this.masks.subject, F = R.frame;
      const st = this.depthStats, g = geometry(R.depth, num(R.depth.px, 0), num(R.depth.py, 0));
      const key0 = [idOf(mk.src), mk.w, mk.h, W, H, JSON.stringify(F), R.depth.v | 0, R.src.kind].join('|');
      const dpm = this.rt(T('dpm'), W, H), fw = Math.max(1, Math.ceil(W / 4)), fh = Math.max(1, Math.ceil(H / 4));
      const fill = this.rt(T('dpf'), fw, fh, { mip: true, f16: true });
      const still = R.src.kind === 'image' && !useMap;                         // Bild und Maske aendern sich nicht -> Tiefenkarte nur bei Aenderung neu
      if (!(still && dpm._dpKey === key0 && fill._dpKey === key0)) {
        this.pass('place', dpm, { uSrc: mk.tex, uSrc2: null, uMix: 0, uMap: useMap ? this.fluid.map[0] : null, uUseMap: useMap ? 1 : 0, uSrcSize: [mk.w, mk.h], uOut: [W, H],
          uZoom: F.zoom, uRot: F.rot * Math.PI / 180, uFit: F.fit === 'contain' ? 1 : 0, uOff: [F.ox, F.oy], uFlip: [F.flipX ? -1 : 1, F.flipY ? -1 : 1], uBg: [0, 0, 0] });
        st.place++;
        this.pass('dp_prep', fill, { uBase: base, uMask: dpm, uTexel: [1 / W, 1 / H], uRad: [0.012, 0.012 * W / H] });
        this.mips(fill); st.prep++;
        dpm._dpKey = fill._dpKey = key0;
      }
      const out = this.rt(T('dpo'), W, H);
      this.pass('dp_comp', out, { uBase: base, uMask: dpm, uFill: fill, uDF: g.fg, uDFar: g.far, uDNear: g.near, uZ: g.Z, uN3: g.n3 ? 1 : 0 });
      st.comp++;
      return out;
    };
    /* Masken (F1) folgen dem Motiv: gleiche Verschiebung und Vergroesserung wie die Motivebene */
    const maskRT0 = E.maskRT;
    if (maskRT0) E.maskRT = function (R, spec, W, H, k, T) {
      const a = maskRT0.call(this, R, spec, W, H, k, T);
      if (!a || !active(this, R) || (spec.src || 'subject') !== 'subject') return a;
      const g = geometry(R.depth, num(R.depth.px, 0), num(R.depth.py, 0)), b = this.rt(T('dpsh'), W, H);
      this.pass('dp_shift', b, { uTex: a, uD: g.fg, uZ: g.Z });
      return b;
    };
    E.depthActive = function (R) { return active(this, R); };
  }

  /* ---------- Teil 3: Laufzeit ---------- */
  const P = { x: 0, y: 0, tx: 0, ty: 0, mouseAt: -1e9, t: 0, hold: false };
  const IDLE_MS = 2500;                                         // so lange nach der letzten Mausbewegung bleibt die Maus Herr ueber die Blickposition
  // Zielposition aus der Maus (normiert -1..1; y nach oben)
  function mouse(nx, ny, now) { P.tx = clamp(num(nx, 0), -1, 1); P.ty = clamp(num(ny, 0), -1, 1); P.mouseAt = num(now, 0); }
  function leave(now) { P.mouseAt = num(now, 0) - IDLE_MS; P.tx = 0; P.ty = 0; }
  // Maus relativ zu einem Rechteck {left, top, width, height} -> normierte Position
  function fromRect(r, cx, cy) { return [clamp((cx - (r.left + r.width / 2)) / (r.width / 2), -1, 1), clamp(-(cy - (r.top + r.height / 2)) / (r.height / 2), -1, 1)]; }
  /* Schritt: glaettet die Blickposition. Gibt true zurueck, wenn sie sich merklich bewegt hat (neu zeichnen). reduce = prefers-reduced-motion. */
  function step(d, dt, now, reduce) {
    if (P.hold) return false;
    d = normalize(d); dt = clamp(num(dt, 0.016), 0, 0.25);
    let tx = 0, ty = 0;
    const handsOn = d.mouse && now - P.mouseAt < IDLE_MS;
    if (handsOn) { tx = P.tx; ty = P.ty; }
    else if (d.auto && !reduce) { P.t += dt; const a = autoPath(P.t); tx = a[0]; ty = a[1]; }
    const k = 1 - Math.exp(-dt * (handsOn ? 9 : 3)), ox = P.x, oy = P.y;
    P.x += (tx - P.x) * k; P.y += (ty - P.y) * k;
    if (Math.abs(P.x) < 1e-4 && tx === 0) P.x = 0;
    if (Math.abs(P.y) < 1e-4 && ty === 0) P.y = 0;
    return Math.abs(P.x - ox) + Math.abs(P.y - oy) > 2e-4;
  }
  // Blickposition fuer das Zeichnen in den Zustand R.depth schreiben (Laufzeit, nicht gespeichert)
  function attach(d) { if (d) { d.px = P.x; d.py = P.y; } return d; }
  // Tests: Blickposition festhalten (setPose(x, y)) bzw. freigeben (setPose(null))
  function setPose(x, y) { if (x == null) { P.hold = false; P.x = P.y = P.tx = P.ty = 0; return; } P.hold = true; P.x = clamp(num(x, 0), -1, 1); P.y = clamp(num(y, 0), -1, 1); }
  // Maske fuer die Wallpaper-Konfiguration (JSON): { w, h, b64 } und zurueck ({ data: Uint8Array, w, h } oder null)
  function packMask(m) {
    if (!m || !m.data || !m.w || !m.h || m.data.length !== m.w * m.h) return null;
    let s = ''; for (let i = 0; i < m.data.length; i += 8192) s += String.fromCharCode.apply(null, m.data.subarray(i, i + 8192));
    return { w: m.w, h: m.h, b64: btoa(s) };
  }
  function unpackMask(o) {
    if (!o || !(o.w > 0) || !(o.h > 0) || typeof o.b64 !== 'string') return null;
    let bin; try { bin = atob(o.b64); } catch (e) { return null; }
    if (bin.length !== o.w * o.h) return null;
    const data = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
    return { data, w: o.w, h: o.h };
  }
  // Wird die Blickposition gerade bewegt (Maus aktiv oder Eigenbewegung)? Fuer die Frage, ob dauernd gezeichnet werden muss.
  const wantsFrames = (d, now, reduce) => { d = normalize(d); return d.on && !P.hold && ((d.mouse && now - P.mouseAt < IDLE_MS + 1500) || (d.auto && !reduce) || Math.abs(P.x) + Math.abs(P.y) > 1e-3); };

  /* ---------- Teil 4: Texte ---------- */
  const TXT = {
    intro: tr('Aus der Freistell-Maske entstehen Ebenen: Motiv vorn, Hintergrund hinten. Bewegst du die Maus über die Vorschau (oder den Live-Hintergrund), wandern die Ebenen unterschiedlich weit.'),
    nomask: tr('Erst Motiv freistellen: Ohne Maske bleibt die Tiefe wirkungslos.'),
    style: tr('Eigener Look je Tiefe: Stil und jeder Effekt können nur auf das Motiv oder nur auf den Hintergrund wirken („Wirkt auf“ in der Karte Stil und in jedem Effekt). Ein zweiter, ganz anderer Stil für den Hintergrund ist nicht eingebaut.'),
    reduced: tr('Dein System meldet „Bewegung reduzieren“: Die Eigenbewegung bleibt aus, die Maus wirkt weiter.'),
    layers: { 2: tr('Motiv + Hintergrund'), 3: tr('Motiv + Hintergrund mit Boden-Verlauf (unten näher, oben ferner)') }
  };

  const API = { K, REF, NEAR, DEFAULTS, IDLE_MS, TXT, normalize, isActive, disp, geometry, zoomOf, look, grad, bgDisp, autoPath, pixelShift, mouse, leave, fromRect, step, attach, setPose, packMask, unpackMask, wantsFrames, pose: P };
  root.DotDepth = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : this);
