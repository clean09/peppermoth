'use strict';
/* ctlhandles.js - Stufe 13 F2: Griffe direkt im Bild (global: DotCtlHandles).
   Teil 1 (rein, per Node testbar): Geometrie eines Rahmens g = { cx, cy, w, h, rot } in Bildpunkten (y nach unten),
     rot in Grad, IM UHRZEIGERSINN positiv (wie Canvas rotate). Verschieben, Ecke ziehen (Gegenecke oder Mitte bleibt, proportional oder frei),
     Drehen (optional 15-Grad-Raster), Einrasten, Tastenaktionen, Adapter fuer Textblock, Ebene, Zone, Kraft.
   Teil 2 (Browser): Ueberlagerung ueber der Vorschau. Rechnet nur ueber die uebergebenen Funktionen, kennt app.js nicht:
     DotCtlHandles.create({
       host,                       Element, in dem die Ueberlagerung liegt (position: relative); Koordinaten der Ansicht sind relativ dazu
       toView(pt) -> [x, y],       Bildpunkt -> Punkt in host (Pixel)
       toImg([x, y]) -> pt,        Punkt in host -> Bildpunkt
       get(thing) -> g | null,     Rahmen des Dings; darf { caps, keepAspect, min, label, units } mitliefern
       set(thing, patch, info),    patch = Teil von { cx, cy, w, h, rot }; info = { live, mode }
       onBegin(thing, info), onCommit(thing, info), onCancel(thing, info)   genau ein begin und ein commit je Geste (Klick ohne Bewegung: keins)
       bounds() -> { W, H }        Bildgroesse fuer das Einrasten (optional), targets(thing) -> { x: [], y: [] } weitere Ziele (optional)
       describe(thing, g) -> [[Name, Wert], ...] eigene Werteanzeige (optional)
     }) -> { select(thing), update(), key(ev), state(), destroy() }
   caps: { move, scale: true | 'uniform' | false, rotate } je Dings; Standard alles an. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B2: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);   /* i18n-done */
  const RAD = Math.PI / 180;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const num = (v, d) => (Number.isFinite(+v) && v !== null && v !== '' ? +v : d);
  const MIN = 8;
  /* ================= Teil 1: rein ================= */
  const norm = r => { r = (((r + 180) % 360) + 360) % 360 - 180; return r === -180 ? 180 : r; };
  const toFrame = (g, lx, ly) => { const a = g.rot * RAD, c = Math.cos(a), s = Math.sin(a); return [g.cx + lx * c - ly * s, g.cy + lx * s + ly * c]; };
  const toLocal = (g, p) => { const a = g.rot * RAD, c = Math.cos(a), s = Math.sin(a), dx = p[0] - g.cx, dy = p[1] - g.cy; return [dx * c + dy * s, -dx * s + dy * c]; };
  const corners = g => { const x = g.w / 2, y = g.h / 2; return [toFrame(g, -x, -y), toFrame(g, x, -y), toFrame(g, x, y), toFrame(g, -x, y)]; };   // nw, ne, se, sw
  const bbox = g => { const c = corners(g), xs = c.map(p => p[0]), ys = c.map(p => p[1]); return { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) }; };
  const CORNER = { nw: [-1, -1], ne: [1, -1], se: [1, 1], sw: [-1, 1] };
  const CORNERS = ['nw', 'ne', 'se', 'sw'];
  const frameOf = g => ({ cx: g.cx, cy: g.cy, w: g.w, h: g.h, rot: g.rot });

  function moveBy(g0, d) { return { cx: g0.cx + d[0], cy: g0.cy + d[1] }; }
  // Einrasten: Ziele x/y; Kanten und Mitte der Begrenzung gegen die Ziele. Ergebnis { dx, dy, gx, gy } (gx/gy = Hilfslinie oder null)
  function snap1(c, t, thr) { let best = null; for (const a of c) for (const b of t) { const d = b - a; if (Math.abs(d) <= thr && (!best || Math.abs(d) < Math.abs(best.d) - 1e-9)) best = { d, at: b }; } return best; }
  function snapMove(box, tg, thr) {
    const bx = snap1([box.l, (box.l + box.r) / 2, box.r], tg.x, thr), by = snap1([box.t, (box.t + box.b) / 2, box.b], tg.y, thr);
    return { dx: bx ? bx.d : 0, dy: by ? by.d : 0, gx: bx ? bx.at : null, gy: by ? by.at : null };
  }
  const targetsFor = (W, H, more) => { const t = { x: [0, W / 2, W], y: [0, H / 2, H] }; if (more) { (more.x || []).forEach(v => t.x.push(v)); (more.y || []).forEach(v => t.y.push(v)); } return t; };

  /* Ecke ziehen. opt: prop (Seitenverhaeltnis halten), center (Mitte bleibt, sonst die Gegenecke), min.
     Ergebnis { cx, cy, w, h }. Die Gegenecke (bzw. Mitte) bleibt auf dem Bildpunkt stehen. */
  function scaleCorner(g0, corner, p, opt) {
    opt = opt || {}; const min = opt.min || MIN, c = CORNER[corner], sx = c[0], sy = c[1], pl = toLocal(g0, p), k = opt.center ? 0.5 : 1;
    const ax = opt.center ? 0 : -sx * g0.w / 2, ay = opt.center ? 0 : -sy * g0.h / 2, vx = pl[0] - ax, vy = pl[1] - ay;
    let w, h;
    if (opt.prop) {
      const dx = sx * g0.w * k, dy = sy * g0.h * k, f = Math.max((vx * dx + vy * dy) / (dx * dx + dy * dy), min / Math.min(g0.w, g0.h));
      w = g0.w * f; h = g0.h * f;
    } else { w = Math.max(min, sx * vx / k); h = Math.max(min, sy * vy / k); }
    if (opt.center) return { cx: g0.cx, cy: g0.cy, w, h };
    const ctr = toFrame(g0, ax + sx * w / 2, ay + sy * h / 2);
    return { cx: ctr[0], cy: ctr[1], w, h };
  }
  const angleOf = (g, p) => Math.atan2(p[1] - g.cy, p[0] - g.cx) / RAD;
  // Drehen: Startwinkel r0, Zeigerwinkel a0 am Start und a1 jetzt (Grad); step > 0 rastet den Endwinkel ein
  function rotateTo(r0, a0, a1, step) { let r = r0 + (a1 - a0); if (step) r = Math.round(r / step) * step; return norm(r); }

  /* Tastenaktionen: Pfeile verschieben (Umschalt 10, sonst 1), Alt+Pfeil links/rechts und [ ] drehen (Umschalt 15 Grad, sonst 1), + und - skalieren (5 %) */
  function keyAction(key, mods) {
    mods = mods || {}; const s = mods.shift ? 10 : 1, r = mods.shift ? 15 : 1;
    if (mods.alt && key === 'ArrowLeft') return { kind: 'rot', d: -r };
    if (mods.alt && key === 'ArrowRight') return { kind: 'rot', d: r };
    switch (key) {
      case 'ArrowLeft': return { kind: 'move', d: [-s, 0] }; case 'ArrowRight': return { kind: 'move', d: [s, 0] };
      case 'ArrowUp': return { kind: 'move', d: [0, -s] }; case 'ArrowDown': return { kind: 'move', d: [0, s] };
      case '[': return { kind: 'rot', d: -r }; case ']': return { kind: 'rot', d: r };
      case '+': return { kind: 'scale', f: 1.05 };
      case '-': return { kind: 'scale', f: 1 / 1.05 };
    }
    return null;
  }
  function applyAction(g, act, min) {
    if (!act) return {};
    if (act.kind === 'move') return moveBy(g, act.d);
    if (act.kind === 'rot') return { rot: norm(g.rot + act.d) };
    const f = Math.max(act.f, (min || MIN) / Math.min(g.w, g.h)); return { w: g.w * f, h: g.h * f };
  }
  // nur erlaubte Teile des Patches behalten
  function allow(g, patch) {
    const caps = g.caps || {}, o = {};
    if (caps.move !== false) { if ('cx' in patch) o.cx = patch.cx; if ('cy' in patch) o.cy = patch.cy; }
    if (caps.scale !== false) { if ('w' in patch) o.w = patch.w; if ('h' in patch) o.h = patch.h; if (('w' in patch || 'h' in patch) && caps.move !== false) { if ('cx' in patch) o.cx = patch.cx; if ('cy' in patch) o.cy = patch.cy; } }
    if (caps.rotate !== false && 'rot' in patch) o.rot = patch.rot;
    return o;
  }
  const merge = (g, patch) => Object.assign({}, g, patch);

  /* ---------- Adapter: Dinge der App <-> Rahmen ---------- */
  const rot2 = (v, deg) => { const a = deg * RAD, c = Math.cos(a), s = Math.sin(a); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c]; };
  const A = {};
  /* Textblock (texts.js): x, y = Anker als Anteil von W/H, size = Schriftgroesse als Anteil von H, rot in Grad (Canvas: im Uhrzeigersinn).
     ctx = { W, H, box(b) -> { w, h, ox, oy } }: gemessener Kasten in Bildpunkten, Mitte um (ox, oy) gegen den Anker (unrotiert) versetzt. */
  A.text = {
    get(b, ctx) {
      const W = ctx.W, H = ctx.H, bx = (ctx.box && ctx.box(b)) || { w: b.size * H * Math.max(1, String(b.text || '').length) * 0.6, h: b.size * H * 1.1 };
      const o = rot2([bx.ox || 0, bx.oy || 0], b.rot || 0);
      return { cx: b.x * W + o[0], cy: b.y * H + o[1], w: bx.w, h: bx.h, rot: num(b.rot, 0), keepAspect: true, caps: { move: true, scale: 'uniform', rotate: true }, label: tr('Textblock'), min: 8 };
    },
    set(b, patch, ctx) {
      const cur = A.text.get(b, ctx), W = ctx.W, H = ctx.H;
      if ('w' in patch && cur.w > 0) b.size = clamp(b.size * patch.w / cur.w, 0.01, 1);
      if ('rot' in patch) b.rot = patch.rot;
      if ('cx' in patch || 'cy' in patch) {
        const g = A.text.get(b, ctx), bx = (ctx.box && ctx.box(b)) || {}, o = rot2([bx.ox || 0, bx.oy || 0], b.rot || 0);
        const cx = 'cx' in patch ? patch.cx : cur.cx, cy = 'cy' in patch ? patch.cy : cur.cy;
        b.x = (cx - o[0]) / W; b.y = (cy - o[1]) / H; void g;
      }
      return b;
    }
  };
  /* Ebene/Objekt (S.layers[i]): ctx = { W, H, geom(L) -> { cx, cy, w, h, rot } } wie layerGeom in app.js (rot gegen den Uhrzeigersinn). */
  A.layer = {
    get(L, ctx) { const q = ctx.geom(L); return { cx: q.cx, cy: q.cy, w: q.w, h: q.h, rot: -num(q.rot, 0), keepAspect: true, caps: L.locked ? { move: false, scale: false, rotate: false } : { move: true, scale: 'uniform', rotate: true }, label: tr('Objekt'), min: 8 }; },
    set(L, patch, ctx) {
      const q = ctx.geom(L), W = ctx.W, H = ctx.H;
      if ('w' in patch && q.w > 0) L.scale = clamp(L.scale * patch.w / q.w, 0.01, 20);
      if ('rot' in patch) L.rot = norm(-patch.rot);
      if ('cx' in patch) L.x = (patch.cx - W / 2) / H;
      if ('cy' in patch) L.y = (H / 2 - patch.cy) / H;
      if (L.follow) L.follow = false;
      return L;
    }
  };
  /* Zone, Art 'shape' (zones.js): x, y Mitte, w, h als Anteil von Bildbreite/-hoehe, rot im Uhrzeigersinn. ctx = { W, H, rotOffset, mirror } (Rahmen der Quelle) */
  const zr = (ctx, v) => (ctx.mirror ? -v : v) + (ctx.rotOffset || 0);
  A.zoneShape = {
    get(z, ctx) { return { cx: z.x * ctx.W, cy: z.y * ctx.H, w: z.w * ctx.W, h: z.h * ctx.H, rot: norm(zr(ctx, num(z.rot, 0))), keepAspect: false, caps: { move: true, scale: true, rotate: true }, label: tr('Zone'), min: 6 }; },
    set(z, patch, ctx) {
      if ('cx' in patch) z.x = clamp(patch.cx / ctx.W, -0.5, 1.5);
      if ('cy' in patch) z.y = clamp(patch.cy / ctx.H, -0.5, 1.5);
      if ('w' in patch) z.w = clamp(patch.w / ctx.W, 0.02, 2);
      if ('h' in patch) z.h = clamp(patch.h / ctx.H, 0.02, 2);
      if ('rot' in patch) z.rot = norm(ctx.mirror ? -(patch.rot - (ctx.rotOffset || 0)) : patch.rot - (ctx.rotOffset || 0));
      return z;
    }
  };
  /* Zone, Art 'grad' radial: cx, cy, r0 (innen voll), r1 (aussen leer) als Anteil von H. Rahmen = Kreis um r1, nur Mitte und Radius. */
  A.zoneRadial = {
    get(z, ctx) { const d = 2 * z.r1 * ctx.H; return { cx: z.cx * ctx.W, cy: z.cy * ctx.H, w: d, h: d, rot: 0, keepAspect: true, caps: { move: true, scale: 'uniform', rotate: false }, label: tr('Verlauf'), min: 6 }; },
    set(z, patch, ctx) {
      if ('cx' in patch) z.cx = clamp(patch.cx / ctx.W, -0.5, 1.5);
      if ('cy' in patch) z.cy = clamp(patch.cy / ctx.H, -0.5, 1.5);
      if ('w' in patch) { const r1 = clamp(patch.w / 2 / ctx.H, 0.01, 2), f = r1 / z.r1; z.r0 = clamp(z.r0 * f, 0, 2); z.r1 = r1; }
      return z;
    }
  };
  /* Kraftfeld (forces.js): x, y als Anteil von W/H, size 0..1 (Ring: (0,05 + 0,6 size) H), Richtung (dx, dy) fuer Wind/Schwerkraft/Kegel. */
  const DIRECTIONAL = { wind: 1, gravity: 1, cone: 1 };
  const ring = (it, H) => (0.05 + 0.6 * clamp(num(it.size, 0.4), 0, 1)) * H;
  A.force = {
    get(it, ctx) {
      const d = 2 * ring(it, ctx.H), dir = !!DIRECTIONAL[it.type], rot = dir ? Math.atan2(num(it.dy, 0), num(it.dx, 1)) / RAD : 0;
      return { cx: it.x * ctx.W, cy: it.y * ctx.H, w: d, h: d, rot, keepAspect: true, caps: { move: true, scale: 'uniform', rotate: dir }, label: tr('Kraft'), min: 12 };
    },
    set(it, patch, ctx) {
      if ('cx' in patch) it.x = clamp(patch.cx / ctx.W, 0, 1);
      if ('cy' in patch) it.y = clamp(patch.cy / ctx.H, 0, 1);
      if ('w' in patch) it.size = clamp((patch.w / 2 / ctx.H - 0.05) / 0.6, 0, 1);
      if ('rot' in patch && DIRECTIONAL[it.type]) { const a = patch.rot * RAD; it.dx = +Math.cos(a).toFixed(5); it.dy = +Math.sin(a).toFixed(5); }
      return it;
    }
  };
  // get/set fuer create(): thing = { kind: 'text' | 'layer' | ..., ref }; ctx als Wert oder Funktion (thing) -> ctx
  function compose(ctx) {
    const c = t => (typeof ctx === 'function' ? ctx(t) : ctx);
    return { get: t => (A[t.kind] && t.ref ? A[t.kind].get(t.ref, c(t)) : null), set: (t, patch) => { if (A[t.kind] && t.ref) A[t.kind].set(t.ref, patch, c(t)); } };
  }

  const fmt = (v, d) => (Math.round(v * Math.pow(10, d)) / Math.pow(10, d)).toFixed(d).replace(/\.0+$/, '').replace('.', globalThis.I18n.decimal);
  const geo = { RAD, norm, toFrame, toLocal, corners, bbox, CORNER, CORNERS, frameOf, moveBy, snapMove, targetsFor, scaleCorner, angleOf, rotateTo, keyAction, applyAction, allow, merge, fmt, MIN };
  const API = { geo, adapters: A, compose };

  /* ================= Teil 2: Browser ================= */
  if (typeof document !== 'undefined') API.create = function create(opt) {
    const host = opt.host, doc = host.ownerDocument, NS = 'http://www.w3.org/2000/svg';
    const el = (tag, cls, at) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (at) for (const k in at) e.setAttribute(k, at[k]); return e; };
    const sv = (tag, cls, at) => { const e = doc.createElementNS(NS, tag); if (cls) e.setAttribute('class', cls); if (at) for (const k in at) e.setAttribute(k, at[k]); return e; };
    const rootEl = el('div', 'ch', { role: 'group' }); rootEl.hidden = true;
    const svg = sv('svg', 'ch-svg', { 'aria-hidden': 'true' });
    const halo = sv('polygon', 'ch-halo'), line = sv('polygon', 'ch-line'), stem = sv('line', 'ch-stem'), gx = sv('line', 'ch-guide'), gy = sv('line', 'ch-guide');
    svg.append(halo, line, stem, gx, gy);
    const body = el('div', 'ch-body', { tabindex: '0', role: 'group' });
    const handles = {}, hl = { nw: tr('oben links'), ne: tr('oben rechts'), se: tr('unten rechts'), sw: tr('unten links') };
    CORNERS.forEach(n => { handles[n] = el('button', 'ch-h ch-' + n, { type: 'button', role: 'slider', 'data-h': n, 'aria-label': tr('Größe ändern, Ecke {ecke}', { ecke: hl[n] }) }); });
    const rotH = el('button', 'ch-h ch-rot', { type: 'button', role: 'slider', 'data-h': 'rot', 'aria-label': tr('Drehen'), 'aria-valuemin': '-180', 'aria-valuemax': '180' });
    const read = el('div', 'ch-read'); read.hidden = true;
    rootEl.append(svg, body); CORNERS.forEach(n => rootEl.append(handles[n])); rootEl.append(rotH, read);
    host.append(rootEl);

    let thing = null, g = null, gest = null, burst = null, burstT = 0, readT = 0;
    const view = p => opt.toView(p);
    const imgAt = ev => { const r = host.getBoundingClientRect(); return opt.toImg([ev.clientX - r.left, ev.clientY - r.top]); };
    const scaleView = () => { const a = view([0, 0]), b = view([100, 0]); return Math.hypot(b[0] - a[0], b[1] - a[1]) / 100 || 1; };
    const get = () => (thing ? opt.get(thing) : null);
    const capsOf = q => Object.assign({ move: true, scale: true, rotate: true }, q && q.caps);
    const minOf = q => (q && q.min) || MIN;

    function describe(q) {
      if (opt.describe) return opt.describe(thing, q);
      return [['x', fmt(q.cx, 0)], ['y', fmt(q.cy, 0)], ['B', fmt(q.w, 0)], ['H', fmt(q.h, 0)], ['Winkel', fmt(q.rot, 1) + '°']];
    }
    function showRead(q, mode, keep) {
      clearTimeout(readT);
      const on = { move: ['x', 'y'], scale: ['B', 'H'], rot: ['Winkel'], key: [] }[mode] || [];
      read.textContent = '';
      describe(q).forEach(([k, v]) => { const s = el('span', on.indexOf(k) >= 0 ? 'on' : ''); s.textContent = tr(k) + ' ' + v; read.append(s); });
      read.hidden = false;
      if (keep) readT = setTimeout(() => { if (!gest) read.hidden = true; }, keep);
    }
    function cursorFor(n, q) {
      const c = CORNER[n], a = Math.atan2(c[1] * q.h, c[0] * q.w) / RAD + q.rot, k = ((Math.round(a / 45) % 4) + 4) % 4;
      return ['nwse-resize', 'ns-resize', 'nesw-resize', 'ew-resize'][k];
    }
    function update() {
      g = get();
      if (!g) { rootEl.hidden = true; return; }
      rootEl.hidden = false;
      const caps = capsOf(g), cs = corners(g).map(view), ctr = view([g.cx, g.cy]);
      const wv = Math.hypot(cs[1][0] - cs[0][0], cs[1][1] - cs[0][1]), hv = Math.hypot(cs[2][0] - cs[1][0], cs[2][1] - cs[1][1]);
      const ang = Math.atan2(cs[1][1] - cs[0][1], cs[1][0] - cs[0][0]);
      body.style.width = wv + 'px'; body.style.height = hv + 'px';
      body.style.transform = 'translate(' + (ctr[0] - wv / 2) + 'px,' + (ctr[1] - hv / 2) + 'px) rotate(' + ang + 'rad)';
      const pts = cs.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
      halo.setAttribute('points', pts); line.setAttribute('points', pts);
      /* Kleine Rahmen: die Trefferflaeche der Eckgriffe (32 px, mit Touch 44 px) wuerde sonst den ganzen Rahmen verdecken und das Verschieben unmoeglich machen;
         dann ruecken die Griffe nach aussen, bis die Mitte frei bleibt (nur die Lage der Griffe, der Rahmen bleibt) */
      const hit = window.matchMedia && window.matchMedia('(pointer: coarse), (max-width: 700px)').matches ? 44 : 32;
      const sa = Math.max(0, hit / 2 - wv / 2 + 2), sb = Math.max(0, hit / 2 - hv / 2 + 2), ca = Math.cos(ang), sn = Math.sin(ang);
      CORNERS.forEach((n, i) => {
        const cn = CORNER[n], ox = cn[0] * sa * ca - cn[1] * sb * sn, oy = cn[0] * sa * sn + cn[1] * sb * ca;
        const h = handles[n]; h.hidden = caps.scale === false; h.style.transform = 'translate(' + (cs[i][0] + ox) + 'px,' + (cs[i][1] + oy) + 'px)'; h.style.cursor = cursorFor(n, g);
        h.setAttribute('aria-valuemin', String(minOf(g))); h.setAttribute('aria-valuenow', String(Math.round(g.w)));
        h.setAttribute('aria-valuetext', fmt(g.w, 0) + ' mal ' + fmt(g.h, 0));
      });
      const tm = [(cs[0][0] + cs[1][0]) / 2, (cs[0][1] + cs[1][1]) / 2];
      let ux = tm[0] - ctr[0], uy = tm[1] - ctr[1]; const ul = Math.hypot(ux, uy); if (ul < 1e-6) { ux = 0; uy = -1; } else { ux /= ul; uy /= ul; }
      const rp = [tm[0] + ux * 30, tm[1] + uy * 30];
      rotH.hidden = caps.rotate === false; stem.style.display = rotH.hidden ? 'none' : '';
      rotH.style.transform = 'translate(' + rp[0] + 'px,' + rp[1] + 'px)';
      stem.setAttribute('x1', tm[0]); stem.setAttribute('y1', tm[1]); stem.setAttribute('x2', rp[0]); stem.setAttribute('y2', rp[1]);
      rotH.setAttribute('aria-valuenow', String(Math.round(g.rot))); rotH.setAttribute('aria-valuetext', tr('{n} Grad', { n: fmt(g.rot, 1) }));
      const lab = g.label || tr('Ding');
      rootEl.setAttribute('aria-label', tr('Griffe: {name}', { name: lab }));
      body.setAttribute('aria-label', tr('{name}, x {x}, y {y}, Winkel {rot} Grad, Größe {w} mal {h}. Pfeiltasten verschieben, Klammern drehen, Plus und Minus skalieren.', { name: lab, x: fmt(g.cx, 0), y: fmt(g.cy, 0), rot: fmt(g.rot, 1), w: fmt(g.w, 0), h: fmt(g.h, 0) }));
      body.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight ArrowUp ArrowDown [ ] + -');
      body.classList.toggle('lock', caps.move === false);
      if (!read.hidden) {
        const hb = host.getBoundingClientRect(), bb = [Math.min(...cs.map(p => p[0])), Math.max(...cs.map(p => p[0])), Math.min(...cs.map(p => p[1])), Math.max(...cs.map(p => p[1]))];
        const rw = read.offsetWidth, rh = read.offsetHeight; let x = (bb[0] + bb[1]) / 2 - rw / 2, y = bb[3] + 40;
        if (y + rh > hb.height - 4) y = Math.max(4, bb[2] - rh - 40);
        read.style.transform = 'translate(' + clamp(x, 4, Math.max(4, hb.width - rw - 4)) + 'px,' + clamp(y, 4, Math.max(4, hb.height - rh - 4)) + 'px)';
      }
    }
    function drawGuides(gxv, gyv) {
      const a = view([gxv == null ? 0 : gxv, 0]), b = view([0, gyv == null ? 0 : gyv]), r = host.getBoundingClientRect();
      gx.style.display = gxv == null ? 'none' : ''; gy.style.display = gyv == null ? 'none' : '';
      if (gxv != null) { gx.setAttribute('x1', a[0]); gx.setAttribute('x2', a[0]); gx.setAttribute('y1', 0); gx.setAttribute('y2', r.height); }
      if (gyv != null) { gy.setAttribute('y1', b[1]); gy.setAttribute('y2', b[1]); gy.setAttribute('x1', 0); gy.setAttribute('x2', r.width); }
    }
    const patchOf = q => ({ cx: q.cx, cy: q.cy, w: q.w, h: q.h, rot: q.rot });
    const apply = (patch, info) => { const q = get(); if (!q) return; opt.set(thing, allow(q, patch), info); };

    /* ---- Zeiger ---- */
    function down(ev, mode, node) {
      if (!thing || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
      const q = get(); if (!q) return; const caps = capsOf(q);
      ev.preventDefault(); ev.stopPropagation();
      try { node.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
      if ((mode === 'move' && caps.move === false) || (mode === 'rot' && caps.rotate === false) || (mode !== 'move' && mode !== 'rot' && caps.scale === false)) return;
      if (burst) endBurst();
      try { node.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
      const p0 = imgAt(ev);
      winOn(ev.pointerId);
      gest = { mode, id: ev.pointerId, node, g0: frameOf(q), q0: q, p0, v0: [ev.clientX, ev.clientY], a0: angleOf(q, p0), begun: false, touch: ev.pointerType === 'touch' };
    }
    function compute(ev) {
      const g0 = gest.g0, q0 = gest.q0, p = imgAt(ev), caps = capsOf(q0);
      if (gest.mode === 'move') {
        let d = [p[0] - gest.p0[0], p[1] - gest.p0[1]];
        if (ev.shiftKey) { if (Math.abs(d[0]) > Math.abs(d[1])) d[1] = 0; else d[0] = 0; }
        let out = moveBy(g0, d), gxv = null, gyv = null;
        const b = opt.bounds && opt.bounds();
        if (b && opt.snap !== false && !ev.ctrlKey && !ev.metaKey) {
          const thr = 6 / scaleView(), box = bbox(Object.assign({}, g0, out)), tg = targetsFor(b.W, b.H, opt.targets && opt.targets(thing));
          const s = snapMove(box, tg, thr); out = { cx: out.cx + s.dx, cy: out.cy + s.dy }; gxv = s.gx; gyv = s.gy;
        }
        drawGuides(gxv, gyv); return out;
      }
      if (gest.mode === 'rot') { drawGuides(null, null); return { rot: rotateTo(g0.rot, gest.a0, angleOf(g0, p), ev.shiftKey ? 15 : 0) }; }
      drawGuides(null, null);
      const prop = caps.scale === 'uniform' ? true : (q0.keepAspect !== false) !== !!ev.shiftKey;
      return scaleCorner(g0, gest.mode, p, { prop, center: !!ev.altKey, min: minOf(q0) });
    }
    function move(ev, node) {
      if (!gest || ev.pointerId !== gest.id || gest.node !== node) return;
      if (!gest.begun) {
        if (Math.hypot(ev.clientX - gest.v0[0], ev.clientY - gest.v0[1]) < (gest.touch ? 6 : 3)) return;
        gest.begun = true; rootEl.classList.add('act'); node.classList.add('act');
        if (opt.onBegin) opt.onBegin(thing, { mode: gest.mode, from: gest.g0 });
      }
      apply(compute(ev), { live: true, mode: gest.mode });
      update(); const q = get(); if (q) showRead(q, gest.mode);
    }
    function up(ev, node) {
      if (!gest || ev.pointerId !== gest.id || gest.node !== node) return;
      winOff(); const G = gest; gest = null; rootEl.classList.remove('act'); node.classList.remove('act'); drawGuides(null, null); read.hidden = true;
      try { node.releasePointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
      if (!G.begun) return;
      update();
      if (opt.onCommit) opt.onCommit(thing, { mode: G.mode, from: G.g0, to: frameOf(get() || G.g0) });
    }
    function cancel(why) {
      winOff(); if (!gest) return; const G = gest; gest = null; rootEl.classList.remove('act'); G.node.classList.remove('act'); drawGuides(null, null); read.hidden = true;
      if (!G.begun) return;
      opt.set(thing, allow(G.q0, patchOf(G.g0)), { live: false, mode: G.mode, revert: true }); update();
      if (opt.onCancel) opt.onCancel(thing, { mode: G.mode, why: why || 'abbruch' });
    }
    /* Waehrend einer Geste hoeren wir am Fenster zu, nicht am Griff: bei kleinen Rahmen (Griffe liegen ueber dem Rahmen) ging die Zeigererfassung des Browsers verloren,
       die Bewegung kam dann nie am Griff an und die Geste gab nach unten durch (Bild verschoben statt Text). Das Fenster bekommt die Ereignisse immer. */
    let winId = null;
    const winMove = ev => { if (gest && ev.pointerId === gest.id) move(ev, gest.node); };
    const winUp = ev => { if (gest && ev.pointerId === gest.id) up(ev, gest.node); };
    const winCancel = ev => { if (gest && ev.pointerId === gest.id) cancel('pointercancel'); };
    function winOn(id) { winOff(); winId = id; window.addEventListener('pointermove', winMove, true); window.addEventListener('pointerup', winUp, true); window.addEventListener('pointercancel', winCancel, true); }
    function winOff() { if (winId === null) return; winId = null; window.removeEventListener('pointermove', winMove, true); window.removeEventListener('pointerup', winUp, true); window.removeEventListener('pointercancel', winCancel, true); }
    const wire = (node, mode) => { node.addEventListener('pointerdown', ev => down(ev, mode, node)); };
    wire(body, 'move'); CORNERS.forEach(n => wire(handles[n], n)); wire(rotH, 'rot');

    /* ---- Tastatur: eine Serie (bis die Taste losgelassen wird) = ein Schritt ---- */
    function endBurst() {
      clearTimeout(burstT); if (!burst) return; const b = burst; burst = null;
      readT = setTimeout(() => { read.hidden = true; }, 900);
      if (opt.onCommit) opt.onCommit(thing, { mode: 'key', from: b.g0, to: frameOf(get() || b.g0) });
    }
    function onKey(ev) {
      if (!thing) return false;
      if (ev.key === 'Escape' && gest) { ev.preventDefault(); cancel('escape'); return true; }
      if (gest || ev.ctrlKey || ev.metaKey) return false;
      const key = ev.key;
      // Pfeiltasten auf Eckgriff und Drehgriff wirken auf diesen Griff (rechts/oben = mehr)
      const t = ev.target, act0 = keyAction(key, { shift: ev.shiftKey, alt: ev.altKey });
      let act = act0;
      if (act0 && act0.kind === 'move' && t && t.dataset && t.dataset.h) {
        const sgn = act0.d[0] + -act0.d[1] > 0 ? 1 : -1, s = ev.shiftKey ? 10 : 1;
        act = t.dataset.h === 'rot' ? { kind: 'rot', d: sgn * (ev.shiftKey ? 15 : 1) } : { kind: 'scale', f: sgn > 0 ? 1 + 0.01 * s : 1 / (1 + 0.01 * s) };
      }
      if (!act) return false;
      const q = get(); if (!q) return false; const caps = capsOf(q);
      if ((act.kind === 'move' && caps.move === false) || (act.kind === 'rot' && caps.rotate === false) || (act.kind === 'scale' && caps.scale === false)) return false;
      ev.preventDefault(); ev.stopPropagation();
      clearTimeout(readT);
      if (!burst) { burst = { g0: frameOf(q) }; if (opt.onBegin) opt.onBegin(thing, { mode: 'key', from: burst.g0 }); }
      clearTimeout(burstT); burstT = setTimeout(endBurst, 1200);
      apply(applyAction(q, act, minOf(q)), { live: true, mode: 'key' });
      update(); const q2 = get(); if (q2) showRead(q2, 'key');
      return true;
    }
    rootEl.addEventListener('keydown', onKey);
    rootEl.addEventListener('keyup', () => { if (burst) endBurst(); });
    rootEl.addEventListener('focusout', ev => { if (burst && !rootEl.contains(ev.relatedTarget)) endBurst(); });
    const onResize = () => update(); window.addEventListener('resize', onResize);

    return {
      select(t) { if (burst) endBurst(); cancel('wechsel'); thing = t || null; read.hidden = true; update(); },
      update, key: onKey, el: rootEl,
      focus() { if (!rootEl.hidden) body.focus({ preventScroll: true }); },
      state() { return { thing, frame: g && frameOf(g), gesture: !!gest, burst: !!burst, hidden: rootEl.hidden }; },
      destroy() { window.removeEventListener('resize', onResize); rootEl.remove(); }
    };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotCtlHandles = API;
})(typeof self !== 'undefined' ? self : this);
