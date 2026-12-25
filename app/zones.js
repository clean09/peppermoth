'use strict';
/* DOT LAB - Stufe 8 Z1: Zonen "Wo?" (window.DotZones).
   Eine Zone sagt, WO ein Stil oder Effekt wirkt. Zonen stehen benannt in S.zones, jede Verwendung ist { src, inv, soft, str } (masks.js):
   src = 'subject' (eingebaute Zone "Motiv", Freistellmaske; "Hintergrund" = Motiv umgekehrt) oder die ID einer Zone.
   Arten (Koordinaten normiert auf das Quellbild, y nach unten, x/y = Mitte):
     mask   Pixel-Zone: Bytefeld in Bildkoordinaten der Quelle im Formspeicher (DotObjects.masks) unter 'z:<id>' ('z:<id>:<rev>' nach Aenderungen,
            damit Rueckgaengig auch die Pixel zurueckholt). Im Autosave verkleinert (laengste Seite <= 512), in der Projektdatei als Medium 'zone:<key>'.
     shape  form 'ellipse'|'rect', x, y, w, h (Anteil der Bildbreite/-hoehe), rot (Grad, im Uhrzeigersinn), soft (0..1, weicher Rand)
     grad   form 'linear' (x0,y0 -> x1,y1: 0 am Anfang, 1 am Ende) | 'radial' (cx, cy, r0 innen voll, r1 aussen leer; Radius in Bildhoehen)
     luma   lo, hi, soft: Helligkeitsbereich des platzierten Quellbilds, je Bild gerechnet
     color  cols (bis 4 Farben), tol, soft: Farbnaehe (OKLab) im platzierten Quellbild, je Bild gerechnet
   Teil 1 (rein, ohne DOM/GL, per Node testbar): Normalisieren, Anlegen, Loeschen, Pfade, Platzierung, Speichern.
   Teil 2 (Engine): Shader 'zone' (Form/Verlauf/Helligkeit/Farbe), maskTex/maskAnalytic/zoneAvail fuer masks.js, Merker des platzierten Quellbilds. */
(function (root) {
  /* i18n-done: Namen und Beschriftungen in den Daten bleiben Deutsch (Quelle, in Projekten gespeichert); die Anzeige in zonesui.js uebersetzt mit tr(). Neue Zonennamen entstehen in der Sprache der Oberflaeche. */
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B3: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);
  const KINDS = ['mask', 'shape', 'grad', 'luma', 'color'];
  const KIND_LABEL = { mask: 'Ausschnitt', shape: 'Form', grad: 'Verlauf', luma: 'Helligkeit', color: 'Farbe' };
  const COLORS = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'];
  const COLOR_NAME = { c1: 'Blau', c2: 'Magenta', c3: 'Bernstein', c4: 'Grün', c5: 'Violett', c6: 'Rot' };
  const NAME_MAX = 24, ID_RE = /^[A-Za-z0-9_-]{1,12}$/, COLS_MAX = 4, PIX_MAX = 512;
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
  const clone = v => JSON.parse(JSON.stringify(v));

  /* Bereiche der Zahlenfelder (Regler, Keyframes, Modulation): [min, max, schritt, Beschriftung] */
  const RANGE = {
    x: [-0.5, 1.5, 0.001, 'Mitte links–rechts'], y: [-0.5, 1.5, 0.001, 'Mitte oben–unten'], w: [0.02, 2, 0.001, 'Breite'], h: [0.02, 2, 0.001, 'Höhe'],
    rot: [-180, 180, 0.5, 'Drehung'], soft: [0, 1, 0.01, 'Weiche Kante'],
    x0: [-0.5, 1.5, 0.001, 'Anfang links–rechts'], y0: [-0.5, 1.5, 0.001, 'Anfang oben–unten'], x1: [-0.5, 1.5, 0.001, 'Ende links–rechts'], y1: [-0.5, 1.5, 0.001, 'Ende oben–unten'],
    cx: [-0.5, 1.5, 0.001, 'Mitte links–rechts'], cy: [-0.5, 1.5, 0.001, 'Mitte oben–unten'], r0: [0, 2, 0.001, 'Innen'], r1: [0.01, 2, 0.001, 'Außen'],
    lo: [0, 1, 0.01, 'Von'], hi: [0, 1, 0.01, 'Bis'], tol: [0, 1, 0.01, 'Toleranz']
  };
  const FIELDS = { shape: ['x', 'y', 'w', 'h', 'rot', 'soft'], grad: ['x0', 'y0', 'x1', 'y1', 'cx', 'cy', 'r0', 'r1'], luma: ['lo', 'hi', 'soft'], color: ['tol', 'soft'], mask: [] };
  const DEF = {
    shape: { form: 'ellipse', x: 0.5, y: 0.5, w: 0.4, h: 0.4, rot: 0, soft: 0.15 },
    grad: { form: 'linear', x0: 0.5, y0: 0.25, x1: 0.5, y1: 0.75, cx: 0.5, cy: 0.5, r0: 0.15, r1: 0.5 },
    luma: { lo: 0.66, hi: 1, soft: 0.08 },
    color: { cols: ['#5aa0e6'], tol: 0.35, soft: 0.5 },
    mask: { w: 0, h: 0, rev: 1 }
  };
  /* Voreinstellungen der Helligkeits-Zone */
  const LUMA_PRESETS = [['hi', 'Lichter', 0.66, 1], ['mid', 'Mitten', 0.33, 0.66], ['lo', 'Schatten', 0, 0.33]];

  /* ---------- Normalisieren ---------- */
  const isHex = s => typeof s === 'string' && /^#[0-9a-fA-F]{6}$/.test(s);
  function normalize(z, i) {
    if (!isObj(z) || KINDS.indexOf(z.kind) < 0) return null;
    const k = z.kind, d = DEF[k], o = { id: ID_RE.test(z.id) ? z.id : 'z' + (100 + (i || 0)), name: typeof z.name === 'string' && z.name.trim() ? z.name.trim().slice(0, NAME_MAX) : KIND_LABEL[k],
      color: COLORS.indexOf(z.color) >= 0 ? z.color : COLORS[(i || 0) % COLORS.length], kind: k };
    if (k === 'shape' || k === 'grad') o.form = (k === 'shape' ? ['ellipse', 'rect'] : ['linear', 'radial']).indexOf(z.form) >= 0 ? z.form : d.form;
    if (k === 'color') {
      const c = (Array.isArray(z.cols) ? z.cols : []).filter(isHex).slice(0, COLS_MAX).map(s => s.toLowerCase());
      o.cols = c.length ? c : d.cols.slice();
    }
    if (k === 'mask') { o.w = Math.max(0, Math.floor(num(z.w, 0))); o.h = Math.max(0, Math.floor(num(z.h, 0))); o.rev = Math.max(1, Math.floor(num(z.rev, 1))); }
    const keys = k === 'mask' ? [] : Object.keys(d).filter(f => f !== 'form' && f !== 'cols');
    keys.forEach(f => { const r = RANGE[f]; o[f] = clamp(num(z[f], d[f]), r[0], r[1]); });
    if (k === 'grad' && o.r1 <= o.r0) o.r1 = Math.min(RANGE.r1[1], o.r0 + 0.01);
    if (k === 'luma' && o.hi < o.lo) { const t = o.lo; o.lo = o.hi; o.hi = t; }
    return o;
  }
  // Liste bereinigen: ungueltige raus, doppelte IDs umbenennen; aendert die Liste und gibt sie zurueck
  function normalizeAll(list) {
    if (!Array.isArray(list)) return [];
    const out = [], seen = new Set();
    list.forEach((z, i) => {
      const n = normalize(z, i); if (!n) return;
      if (seen.has(n.id)) n.id = newId(out.concat([n]).filter(q => q !== n));
      seen.add(n.id); out.push(n);
    });
    return out;
  }
  function newId(list) {
    let m = 0; (list || []).forEach(z => { const r = /^z(\d+)$/.exec(z && z.id); if (r) m = Math.max(m, +r[1]); });
    let id = 'z' + (m + 1); const have = new Set((list || []).map(z => z && z.id));
    while (have.has(id)) id = 'z' + (++m + 1);
    return id;
  }
  const find = (list, id) => (Array.isArray(list) ? list.find(z => z && z.id === id) || null : null);
  const isZoneId = (list, id) => !!find(list, id);
  // Name "Form 2": Art plus naechste freie Nummer
  function freshName(list, kind) {
    const base = tr(KIND_LABEL[kind] || 'Zone'), used = new Set((list || []).map(z => z.name));
    for (let n = 1; ; n++) { const nm = base + ' ' + n; if (!used.has(nm)) return nm; }
  }
  function freshColor(list) {
    const cnt = {}; COLORS.forEach(c => { cnt[c] = 0; }); (list || []).forEach(z => { if (z.color in cnt) cnt[z.color]++; });
    return COLORS.slice().sort((a, b) => cnt[a] - cnt[b] || COLORS.indexOf(a) - COLORS.indexOf(b))[0];
  }
  // neue Zone anlegen (haengt sie an die Liste und gibt sie zurueck); opt: Felder zum Ueberschreiben (z. B. { x, y, w, h })
  function add(list, kind, opt) {
    if (KINDS.indexOf(kind) < 0) return null;
    const z = normalize(Object.assign({}, clone(DEF[kind]), opt || {}, { kind, id: newId(list), name: (opt && opt.name) || freshName(list, kind), color: (opt && opt.color) || freshColor(list) }), list.length);
    list.push(z); return z;
  }
  function duplicate(list, id) {
    const z = find(list, id); if (!z) return null;
    const c = clone(z); c.id = newId(list); c.name = (z.name + ' Kopie').slice(0, NAME_MAX); c.color = freshColor(list);
    const n = normalize(c, list.length); list.splice(list.indexOf(z) + 1, 0, n); return n;
  }

  /* ---------- Verwendungen ---------- */
  // alle Eigner mit Maske (Stil und Effekte) -> [{ owner, label }]
  function owners(S) {
    const out = [];
    if (S && S.style) out.push({ owner: S.style, label: 'Stil' });
    ((S && S.fx) || []).forEach(e => out.push({ owner: e, label: e.id }));
    return out;
  }
  const usages = (S, id) => owners(S).filter(o => o.owner.mask && o.owner.mask.src === id);
  // Zone loeschen: Verwendungen fallen auf "Ueberall" zurueck (Maske entfernt), Schluessel und Modulation der Zone gehen mit. Gibt die Zahl der Verwendungen zurueck.
  function remove(S, id) {
    if (!S || !Array.isArray(S.zones)) return 0;
    const us = usages(S, id); us.forEach(u => { delete u.owner.mask; });
    S.zones = S.zones.filter(z => z.id !== id);
    [S.keys, S.mod].forEach(m => { if (m) Object.keys(m).forEach(k => { if (k.indexOf('zone#' + id + '.') === 0) delete m[k]; }); });
    return us.length;
  }
  // Verwendungen auf nicht (mehr) vorhandene Zonen aufraeumen (z. B. nach Laden/Look): Maske entfernen
  function prune(S) {
    let n = 0;
    owners(S).forEach(o => { const m = o.owner.mask; if (m && m.src && m.src !== 'subject' && !find(S.zones, m.src)) { delete o.owner.mask; n++; } });
    return n;
  }
  // Verwendungen von Zonen aus einem Look/Preset loesen (Zonen gehoeren zum Bild, nicht zum Look); 'subject' bleibt
  function stripUses(S) {
    let n = 0;
    owners(S).forEach(o => { const m = o.owner.mask; if (m && m.src && m.src !== 'subject') { delete o.owner.mask; n++; } });
    return n;
  }
  // Beschriftung einer Verwendung fuer den Chip
  function labelOf(m, list) {
    if (!isObj(m)) return { text: tr('Überall'), zone: null, kind: 'all' };
    const src = m.src || 'subject';
    if (src === 'subject') return { text: tr(m.inv ? 'Hintergrund' : 'Motiv'), zone: null, kind: m.inv ? 'bg' : 'subject' };
    const z = find(list, src);
    if (!z) return { text: tr('Überall'), zone: null, kind: 'all' };
    return { text: m.inv ? tr('{name} (umgekehrt)', { name: z.name }) : z.name, zone: z, kind: 'zone' };
  }

  /* ---------- Pfade zone#<id>.<feld> (getPath/setPath in app.js) ---------- */
  const isStep = k => typeof k === 'string' && k.indexOf('zone#') === 0;
  const getStep = (cur, k) => ((cur && cur.zones) || []).find(z => z.id === k.slice(5));
  function rangeOf(path) {
    const m = /^zone#([^.]+)\.(\w+)$/.exec(path); if (!m || !RANGE[m[2]]) return null;
    const r = RANGE[m[2]]; return { min: r[0], max: r[1], step: r[2], label: r[3], type: 'num' };
  }

  /* ---------- Platzierung (wie Shader 'place'): Ausgabebild <-> Bildkoordinaten der Quelle ---------- */
  // F = S.frame ({zoom, rot, fit, ox, oy, flipX, flipY}); W,H Ausgabe; sw,sh Quelle (Pixel)
  function placeGeom(F, W, H, sw, sh) {
    F = F || {}; const A = W / H, sa = sw / sh, zoom = F.zoom || 1, hs = F.fit === 'contain' ? Math.min(1, A / sa) : Math.max(1, A / sa), szx = sa * hs, szy = hs;
    return { A, sa, zoom, rot: (F.rot || 0) * Math.PI / 180, szx, szy, slx: Math.max(0, 1 - A / (szx * zoom)) * 0.5, sly: Math.max(0, 1 - 1 / (szy * zoom)) * 0.5, ox: F.ox || 0, oy: F.oy || 0, fx: F.flipX ? -1 : 1, fy: F.flipY ? -1 : 1 };
  }
  // Ausgabe (fx, fy: 0..1, oben links) -> Bild (ix, iy: 0..1, oben links; ausserhalb moeglich)
  function outToImg(g, fx, fy) {
    const px = (fx - 0.5) * g.A, py = (1 - fy) - 0.5, a = -g.rot, c = Math.cos(a), s = Math.sin(a);
    let qx = (c * px - s * py) / g.zoom, qy = (s * px + c * py) / g.zoom; qx *= g.fx; qy *= g.fy;
    return [qx / g.szx + 0.5 + g.ox * g.slx, 1 - (qy / g.szy + 0.5 + g.oy * g.sly)];
  }
  function imgToOut(g, ix, iy) {
    let qx = (ix - g.ox * g.slx - 0.5) * g.szx, qy = ((1 - iy) - g.oy * g.sly - 0.5) * g.szy; qx *= g.fx; qy *= g.fy; qx *= g.zoom; qy *= g.zoom;
    const c = Math.cos(g.rot), s = Math.sin(g.rot), px = c * qx - s * qy, py = s * qx + c * qy;
    return [px / g.A + 0.5, 1 - (py + 0.5)];
  }

  /* ---------- Rechnen auf der CPU (Gegenstueck zum Shader, ohne Kantenglaettung; fuer Tests und Hit-Tests) ---------- */
  // Punkt (ix, iy) im Bild (0..1, oben links), sa = Seitenverhaeltnis der Quelle -> Abdeckung 0..1
  function shapeCover(z, sa, ix, iy) {
    const r = shapeRadius(z, sa, ix, iy), f = z.soft * 0.5;
    return f < 1e-6 ? (r <= 1 ? 1 : 0) : clamp(0.5 + (1 - r) / (2 * f), 0, 1);
  }
  function shapeRadius(z, sa, ix, iy) {
    const a = z.rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), dx = (ix - z.x) * sa, dy = iy - z.y;
    const lx = c * dx + s * dy, ly = -s * dx + c * dy, hx = z.w * sa / 2, hy = z.h / 2;
    return z.form === 'rect' ? Math.max(Math.abs(lx) / hx, Math.abs(ly) / hy) : Math.hypot(lx / hx, ly / hy);
  }
  function gradValue(z, sa, ix, iy) {
    if (z.form === 'radial') { const d = Math.hypot((ix - z.cx) * sa, iy - z.cy); return 1 - clamp((d - z.r0) / Math.max(1e-4, z.r1 - z.r0), 0, 1); }
    const ax = z.x0 * sa, ay = z.y0, bx = z.x1 * sa - ax, by = z.y1 - ay, len = bx * bx + by * by;
    return len < 1e-9 ? 0 : clamp(((ix * sa - ax) * bx + (iy - ay) * by) / len, 0, 1);
  }
  const lumOf = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  function lumaValue(z, L) {
    const e = (x, edge) => (z.soft < 1e-3 ? (x >= edge ? 1 : 0) : clamp((x - (edge - z.soft)) / (2 * z.soft), 0, 1));
    return (z.lo <= 0.001 ? 1 : e(L, z.lo)) * (z.hi >= 0.999 ? 1 : 1 - e(L, z.hi));
  }

  /* ---------- Speichern der Pixel-Zonen ---------- */
  const pixKey = z => 'z:' + z.id + (z.rev > 1 ? ':' + z.rev : '');
  const pixZones = zones => (Array.isArray(zones) ? zones : []).filter(z => z && z.kind === 'mask');
  // Projektdatei: [{ key, w, h, bytes }] der Pixel-Zonen, die im Register liegen (reg = DotObjects.masks)
  function packPix(zones, reg) {
    const out = [], seen = new Set();
    pixZones(zones).forEach(z => { const k = pixKey(z); if (seen.has(k)) return; seen.add(k); const m = reg.get(k); if (m) out.push({ key: k, w: m.w, h: m.h, bytes: m.data }); });
    return out;
  }
  // Lauflaengen: Paare (Wert, Laenge als Varint) -> Base64 (Masken bestehen aus langen Laeufen)
  function rleEncode(bytes) {
    const out = []; let i = 0;
    while (i < bytes.length) { const v = bytes[i]; let j = i + 1; while (j < bytes.length && bytes[j] === v) j++; let n = j - i; out.push(v); while (n >= 128) { out.push((n & 127) | 128); n >>>= 7; } out.push(n); i = j; }
    let s = ''; for (let p = 0; p < out.length; p += 8192) s += String.fromCharCode.apply(null, out.slice(p, p + 8192));
    return btoa(s);
  }
  function rleDecode(b64, size) {
    const s = atob(b64), res = new Uint8Array(size); let p = 0, o = 0;
    while (p < s.length) { const v = s.charCodeAt(p++); let n = 0, sh = 0, c; do { c = s.charCodeAt(p++); n |= (c & 127) << sh; sh += 7; } while (c & 128 && p < s.length); if (o + n > size) n = size - o; res.fill(v, o, o + n); o += n; if (o >= size) break; }
    return res;
  }
  // Maske verkleinern (Flaechenmittel), laengste Seite <= max
  function downscale(data, w, h, max) {
    max = max || PIX_MAX; const f = Math.max(w, h) / max; if (f <= 1) return { data, w, h };
    const nw = Math.max(1, Math.round(w / f)), nh = Math.max(1, Math.round(h / f)), out = new Uint8Array(nw * nh);
    for (let y = 0; y < nh; y++) {
      const y0 = Math.floor(y * h / nh), y1 = Math.max(y0 + 1, Math.floor((y + 1) * h / nh));
      for (let x = 0; x < nw; x++) {
        const x0 = Math.floor(x * w / nw), x1 = Math.max(x0 + 1, Math.floor((x + 1) * w / nw)); let sum = 0, n = 0;
        for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { sum += data[yy * w + xx]; n++; }
        out[y * nw + x] = Math.round(sum / n);
      }
    }
    return { data: out, w: nw, h: nh };
  }
  /* Autosave: eigener Schluessel 'dotlab.zones.v1' (nicht im Zustand S, weil S bei jedem Verlaufseintrag kopiert wird). Format { key: { w, h, d } }, d = Lauflaengen.
     Warum RLE statt PNG: laeuft synchron ohne Canvas, ist in Node testbar und hat bei Masken mit langen Laeufen die gleiche Groessenordnung. */
  const STORE_KEY = 'dotlab.zones.v1';
  function storeSave(zones, reg, storage) {
    const obj = {};
    pixZones(zones).forEach(z => { const k = pixKey(z), m = reg.get(k); if (!m) return; const d = downscale(m.data, m.w, m.h, PIX_MAX); obj[k] = { w: d.w, h: d.h, d: rleEncode(d.data) }; });
    const json = JSON.stringify(obj);
    if (storage.getItem(STORE_KEY) === json) return false;
    storage.setItem(STORE_KEY, json); return true;
  }
  // Pixel-Zonen aus dem Autosave ins Register holen (was schon im Register liegt, bleibt); gibt die Zahl der geladenen zurueck
  function storeLoad(zones, reg, storage) {
    let obj; try { obj = JSON.parse(storage.getItem(STORE_KEY) || 'null'); } catch (e) { obj = null; }
    if (!isObj(obj)) return 0;
    let n = 0;
    pixZones(zones).forEach(z => {
      const k = pixKey(z), e = obj[k]; if (reg.has(k) || !isObj(e) || !(e.w > 0) || !(e.h > 0)) return;
      try { if (reg.set(k, rleDecode(e.d, e.w * e.h), e.w, e.h)) n++; } catch (er) { /* kaputter Eintrag: Zone bleibt leer */ }
    });
    return n;
  }
  // Maske der Zone in Bildkoordinaten ablegen (Register); gibt die geaenderte Zone zurueck. Eine Aenderung erhoeht rev (Rueckgaengig holt die alten Pixel zurueck).
  function setPix(z, reg, data, w, h) {
    const nz = Object.assign({}, z, { w, h, rev: (z.rev || 1) + (reg.has(pixKey(z)) ? 1 : 0) });
    if (!reg.set(pixKey(nz), data, w, h)) return null;
    Object.assign(z, nz); return z;
  }

  const API = { KINDS, KIND_LABEL, COLORS, COLOR_NAME, RANGE, FIELDS, DEF, LUMA_PRESETS, NAME_MAX, COLS_MAX, PIX_MAX, STORE_KEY,
    normalize, normalizeAll, newId, find, isZoneId, freshName, freshColor, add, duplicate, owners, usages, remove, prune, stripUses, labelOf,
    isStep, getStep, rangeOf, placeGeom, outToImg, imgToOut, shapeCover, shapeRadius, gradValue, lumaValue, lumOf, pixKey, pixZones, packPix, rleEncode, rleDecode, downscale,
    storeSave, storeLoad, setPix };

  /* ---------- Teil 2: Engine ---------- */
  const SH = root.DotShaders, DE = root.DotEngine && root.DotEngine.prototype;
  if (SH && SH._H) {
    SH.zone = SH._H + `
uniform sampler2D uRef;
uniform float uKind, uForm;
uniform vec2 uOut, uSrcSize, uOff, uFlip;
uniform float uZoom, uRot, uFit;
uniform vec4 uA, uB;
uniform vec3 uCols[4];
vec3 toOk(vec3 c){
  c = pow(max(c, vec3(0.)), vec3(2.2));
  float l = .4122214708 * c.r + .5363325363 * c.g + .0514459929 * c.b;
  float m = .2119034982 * c.r + .6806995451 * c.g + .1073969566 * c.b;
  float s = .0883024619 * c.r + .2817188376 * c.g + .6299787005 * c.b;
  l = pow(max(l, 0.), 1. / 3.); m = pow(max(m, 0.), 1. / 3.); s = pow(max(s, 0.), 1. / 3.);
  return vec3(.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s);
}
float edge(float x, float e, float s){ return s < .001 ? step(e, x) : clamp((x - (e - s)) / (2. * s), 0., 1.); }
void main(){
  float m = 0.;
  if (uKind < 2.5) {
    float A = uOut.x / uOut.y, sa = uSrcSize.x / uSrcSize.y;
    vec2 p = (vUv - .5) * vec2(A, 1.);
    p = rot(-uRot) * p; p /= uZoom; p *= uFlip;
    float hs = uFit > .5 ? min(1., A / sa) : max(1., A / sa);
    vec2 sz = vec2(sa * hs, hs);
    vec2 su = p / sz + .5;
    vec2 slack = max(vec2(0.), 1. - vec2(A, 1.) / (sz * uZoom)) * .5;
    su += uOff * slack;
    vec2 pa = vec2(su.x, 1. - su.y) * vec2(sa, 1.);
    if (uKind < 1.5) {
      float a = uB.x, c = cos(a), s = sin(a);
      vec2 d = pa - vec2(uA.x * sa, uA.y);
      vec2 l = vec2(c * d.x + s * d.y, -s * d.x + c * d.y);
      vec2 hh = vec2(uA.z * sa, uA.w) * .5;
      float r = uForm > .5 ? max(abs(l.x) / hh.x, abs(l.y) / hh.y) : length(l / hh);
      float e = max(uB.y * .5, fwidth(r) * .5);
      m = clamp(.5 + (1. - r) / (2. * e), 0., 1.);
    } else if (uForm > .5) {
      float d = length(pa - vec2(uB.x * sa, uB.y));
      m = 1. - clamp((d - uB.z) / max(uB.w - uB.z, 1e-4), 0., 1.);
    } else {
      vec2 a0 = vec2(uA.x * sa, uA.y), b = vec2(uA.z * sa, uA.w) - a0;
      m = clamp(dot(pa - a0, b) / max(dot(b, b), 1e-9), 0., 1.);
    }
  } else if (uKind < 3.5) {
    float L = lum(texture(uRef, vUv).rgb);
    float lo = uA.x, hi = uA.y, s = uA.z;
    m = (lo <= .001 ? 1. : edge(L, lo, s)) * (hi >= .999 ? 1. : 1. - edge(L, hi, s));
  } else {
    vec3 ok = toOk(texture(uRef, vUv).rgb);
    float t = uA.x * .5, w = max(.01, uA.y * t * .8);
    for (int i = 0; i < 4; i++) {
      if (float(i) >= uA.z) break;
      vec3 q = toOk(uCols[i]);
      float d = length(vec3((ok.x - q.x) * .6, ok.y - q.y, ok.z - q.z));
      m = max(m, 1. - smoothstep(t - w, t + w, d));
    }
  }
  o = vec4(vec3(m), 1.);
}`;
  }
  if (DE && DE.maskRT) {
    const E = DE, hexV = h => { const n = parseInt(String(h).replace('#', ''), 16) || 0; return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
    // Pixel-Zonen liegen im Formspeicher (DotObjects.masks) unter pixKey und werden wie 'subject' als Textur gefuehrt
    const maskTex0 = E.maskTex;
    E.maskTex = function (R, key) {
      const z = key && key !== 'subject' && find(R && R.zones, key);
      if (z && z.kind === 'mask') { const tx = this.objShapeTex && this.objShapeTex(pixKey(z)); return tx || null; }
      return z ? null : maskTex0.call(this, R, key);
    };
    // Platziertes Quellbild merken (Helligkeits-/Farbzonen lesen es je Bild)
    const stageSource0 = E.stageSource;
    E.stageSource = function () { const r = stageSource0.apply(this, arguments); this._zref = r; return r; };
    E.zoneAvail = function (key, R) {
      const z = find(R && R.zones, key); if (!z) return false;
      if (z.kind === 'mask') return !!this.maskTex(R, key);
      return true;
    };
    // analytische Zone im Ausgaberaum (W x H); null, wenn es sie nicht gibt oder das Quellbild fehlt
    E.maskAnalytic = function (R, spec, W, H, T) {
      const z = find(R && R.zones, spec.src); if (!z || z.kind === 'mask') return null;
      const F = (R && R.frame) || {}, ss = this.srcSize || [W, H], a = this.rt((T)('mkA'), W, H), kind = { shape: 1, grad: 2, luma: 3, color: 4 }[z.kind];
      const u = { uKind: kind, uForm: z.form === 'rect' || z.form === 'radial' ? 1 : 0, uOut: [W, H], uSrcSize: R && R.src && R.src.kind === 'gen' ? [W, H] : ss, uZoom: F.zoom || 1, uRot: (F.rot || 0) * Math.PI / 180,
        uFit: F.fit === 'contain' ? 1 : 0, uOff: [F.ox || 0, F.oy || 0], uFlip: [F.flipX ? -1 : 1, F.flipY ? -1 : 1], uRef: null, uA: [0, 0, 0, 0], uB: [0, 0, 0, 0], uCols: new Float32Array(12) };
      if (z.kind === 'shape') { u.uA = [z.x, z.y, z.w, z.h]; u.uB = [z.rot * Math.PI / 180, z.soft, 0, 0]; }
      else if (z.kind === 'grad') { u.uA = [z.x0, z.y0, z.x1, z.y1]; u.uB = [z.cx, z.cy, z.r0, z.r1]; }
      else {
        if (!this._zref) return null;
        u.uRef = this._zref;
        if (z.kind === 'luma') u.uA = [z.lo, z.hi, z.soft, 0];
        else { u.uA = [z.tol, z.soft, Math.min(COLS_MAX, z.cols.length), 0]; z.cols.slice(0, COLS_MAX).forEach((c, i) => u.uCols.set(hexV(c), i * 3)); }
      }
      this.pass('zone', a, u);
      return a;
    };
    // Pipette: Farbe des platzierten Quellbilds an der Stelle (fx, fy: 0..1, oben links) als '#rrggbb' oder null
    E.zoneSample = function (fx, fy) {
      const r = this._zref; if (!r) return null;
      const x = clamp(Math.floor(fx * r.w), 0, r.w - 1), y = clamp(Math.floor((1 - fy) * r.h), 0, r.h - 1), d = this.readRegion(r, x, y, 1, 1);
      return '#' + [d[0], d[1], d[2]].map(v => v.toString(16).padStart(2, '0')).join('');
    };
    // Vorschau: Zone (src) in kleiner Aufloesung als Maske berechnen; gibt den Render-Puffer zurueck oder null
    E.zonePreviewRT = function (R, spec, W, H) {
      const T = n => 'zv' + n, mk = this.maskRT(R, Object.assign({ src: spec.src, inv: false, soft: 0 }, spec.soft ? { soft: spec.soft } : {}), W, H, 1, T);
      return mk || null;
    };
  }

  root.DotZones = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : this);
