'use strict';
/* DOT LAB - Stufe 8 B1: Buehne (window.DotStage).
   Teil 1 (rein, ohne DOM/GL, per Node testbar): Geometrie des Rahmens (Treffer, Griffe, Drehung), Einrasten, Skalieren an der Ecke, Drehen,
     Umsortieren, Platzierung beim Hineinwerfen, Loesen vom Bild (follow), Schritt-Vergleich fuer das Rueckgaengig.
   Teil 2 (Browser): Ebenenleiste (immer sichtbar, Ziehen/Alt+Pfeile zum Umsortieren, drei Plaetze, Auge, Schloss, Zonenpunkt, Details),
     Hineinwerfen (Ziehen aus dem Explorer, Strg+V) mit Menue, Anfassen auf der Buehne (Rahmen, Griffe, Hilfslinien, Tastatur).
   Alle Aenderungen laufen ueber die Haken aus app.js (init). Die Auswahl gehoert app.js (selUid); die API fuer B2: selected(), select(uid), onSelect(fn), hit(pt), onDouble(fn). */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B2: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);   /* i18n-done */
  const trc = (s, v) => { const x = tr(s, v); return x.charAt(0).toUpperCase() + x.slice(1); };   /* wie tr, aber Anfangsbuchstabe gross (Eintraege wie 'Linien' -> 'lines' stehen klein im Woerterbuch, weil sie mitten im Satz vorkommen) */
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const RAD = Math.PI / 180, MIN = 8;
  const O = root.DotObjects || (typeof require !== 'undefined' ? require('./objects.js') : null);

  /* ================= Teil 1: rein ================= */
  const normRot = r => ((r % 360) + 540) % 360 - 180;
  // Rahmen g = { cx, cy, w, h, rot } in Bildpunkten (y nach unten); rot in Grad, gegen den Uhrzeigersinn positiv (wie layerGeom)
  function toFrame(g, lx, ly) { const a = g.rot * RAD, c = Math.cos(a), s = Math.sin(a); return [g.cx + lx * c + ly * s, g.cy - lx * s + ly * c]; }
  function toLocal(g, p) { const a = g.rot * RAD, c = Math.cos(a), s = Math.sin(a), dx = p[0] - g.cx, dy = p[1] - g.cy; return [dx * c - dy * s, dx * s + dy * c]; }
  function corners(g) { const x = g.w / 2, y = g.h / 2; return [toFrame(g, -x, -y), toFrame(g, x, -y), toFrame(g, x, y), toFrame(g, -x, y)]; }   // nw, ne, se, sw
  function bbox(g) { const c = corners(g); const xs = c.map(p => p[0]), ys = c.map(p => p[1]); return { l: Math.min.apply(0, xs), r: Math.max.apply(0, xs), t: Math.min.apply(0, ys), b: Math.max.apply(0, ys) }; }
  function inside(g, p, pad) { const l = toLocal(g, p), q = pad || 0; return Math.abs(l[0]) <= g.w / 2 + q && Math.abs(l[1]) <= g.h / 2 + q; }
  // Bildpunkt (u, v in 0..1, v nach unten, im Original ohne Spiegelung) an einem Punkt der Vorschau
  function uvAt(g, p, flipX, flipY) { const l = toLocal(g, p); let u = l[0] / g.w + 0.5, v = l[1] / g.h + 0.5; if (flipX) u = 1 - u; if (flipY) v = 1 - v; return [u, v]; }
  const CORNER = { nw: [-1, -1], ne: [1, -1], se: [1, 1], sw: [-1, 1] };
  function handlePos(g, name, rotDist) { if (name === 'rot') return toFrame(g, 0, -g.h / 2 - (rotDist || 26)); const c = CORNER[name]; return toFrame(g, c[0] * g.w / 2, c[1] * g.h / 2); }
  // Griff an einem Punkt (tol in Bildpunkten); der Drehgriff zuerst
  function handleAt(g, p, tol, rotDist) {
    let best = null, bd = tol;
    ['rot', 'nw', 'ne', 'se', 'sw'].forEach(n => { const q = handlePos(g, n, rotDist), d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d <= bd) { bd = d; best = n; } });
    return best;
  }
  // Einrasten: Ziele aus Buehnenmitte/-kanten und den Rahmen der anderen Objekte (bbox je Objekt)
  function snapTargets(W, H, others) {
    const x = [0, W / 2, W], y = [0, H / 2, H];
    (others || []).forEach(b => { x.push(b.l, (b.l + b.r) / 2, b.r); y.push(b.t, (b.t + b.b) / 2, b.b); });
    return { x, y };
  }
  function snap1(cands, targets, thr) {
    let best = null;
    for (const c of cands) for (const t of targets) { const d = t - c; if (Math.abs(d) <= thr && (!best || Math.abs(d) < Math.abs(best.d) - 1e-9)) best = { d, at: t }; }
    return best;
  }
  // Rahmen verschieben: Kanten und Mitte der bbox gegen die Ziele. Ergebnis: Korrektur dx, dy und Hilfslinien gx, gy (Position oder null)
  function snapMove(box, tg, thr) {
    const bx = snap1([box.l, (box.l + box.r) / 2, box.r], tg.x, thr), by = snap1([box.t, (box.t + box.b) / 2, box.b], tg.y, thr);
    return { dx: bx ? bx.d : 0, dy: by ? by.d : 0, gx: bx ? bx.at : null, gy: by ? by.at : null };
  }
  function snapPoint(p, tg, thr) {
    const bx = snap1([p[0]], tg.x, thr), by = snap1([p[1]], tg.y, thr);
    return { p: [p[0] + (bx ? bx.d : 0), p[1] + (by ? by.d : 0)], gx: bx ? bx.at : null, gy: by ? by.at : null };
  }
  // Ecke ziehen: die gegenueberliegende Ecke bleibt stehen. free = Seitenverhaeltnis frei, sonst gleichmaessig (Faktor f)
  function scaleCorner(g0, corner, p, free) {
    const c = CORNER[corner], sx = c[0], sy = c[1], pl = toLocal(g0, p), ax = -sx * g0.w / 2, ay = -sy * g0.h / 2, vx = pl[0] - ax, vy = pl[1] - ay;
    let w, h;
    if (free) { w = Math.max(MIN, sx * vx); h = Math.max(MIN, sy * vy); }
    else {
      const dx = sx * g0.w, dy = sy * g0.h, f = Math.max((vx * dx + vy * dy) / (dx * dx + dy * dy), MIN / Math.min(g0.w, g0.h));
      w = g0.w * f; h = g0.h * f;
    }
    const ctr = toFrame(g0, ax + sx * w / 2, ay + sy * h / 2);
    return { cx: ctr[0], cy: ctr[1], w, h, f: w / g0.w };
  }
  const angleOf = (g, p) => Math.atan2(-(p[1] - g.cy), p[0] - g.cx);
  // Drehen: r0 Startwinkel, a0 Zeigerwinkel am Start, a1 jetzt. step (Grad) rastet ein; snap0 rastet nahe 90-Grad-Vielfachen ein (Grad Abstand)
  function rotateTo(r0, a0, a1, step, snap0) {
    let r = r0 + (a1 - a0) / RAD;
    if (step) r = Math.round(r / step) * step;
    else if (snap0) { const q = Math.round(r / 90) * 90; if (Math.abs(r - q) <= snap0) r = q; }
    return normRot(r);
  }
  // Umsortieren. Zeile 0 = oberstes Objekt (letztes Element von layers); alles liefert eine neue Liste
  function moveLayer(layers, uid, toRow) {
    const rows = layers.slice().reverse(), i = rows.findIndex(l => l.uid === uid); if (i < 0) return layers.slice();
    const it = rows.splice(i, 1)[0]; rows.splice(clamp(toRow, 0, rows.length), 0, it); return rows.reverse();
  }
  function stepLayer(layers, uid, dir) {   // dir +1 = optisch nach oben
    const rows = layers.slice().reverse(), i = rows.findIndex(l => l.uid === uid); if (i < 0) return layers.slice();
    return moveLayer(layers, uid, i - dir);
  }
  // Zeile, in die ein gezogener Eintrag faellt: Anzahl der anderen Zeilen, deren Mitte oberhalb von y liegt (mids = Mitten aller Zeilen von oben, skip = Index der gezogenen)
  function dropRow(mids, y, skip) { let k = 0; mids.forEach((m, i) => { if (i !== skip && m < y) k++; }); return k; }
  // Platzierung eines hineingeworfenen Bildes (mw x mh Pixel): laengste Seite = frac der Buehne, Mittelpunkt an pt (Bildpunkte)
  function dropPlacement(pt, W, H, mw, mh, stretch, frac) {
    frac = frac || 0.4; const A = W / H, la = (mw / mh) * (stretch || 1), sz = la > A ? [A, A / la] : [la, 1];
    const scale = Math.min(frac * W / (sz[0] * H), frac * H / (sz[1] * H));
    const px = clamp(pt[0], 0, W), py = clamp(pt[1], 0, H);
    return { x: (px - W / 2) / H, y: (H / 2 - py) / H, scale };
  }
  // Rahmen der Quelle aus drei Bildpunkten (Mitte, rechte Kantenmitte, untere Kantenmitte) in Bildpunkten der Vorschau
  function fromCorners(c, r, b, flipX, flipY) {
    let wv = [r[0] - c[0], r[1] - c[1]], hv = [b[0] - c[0], b[1] - c[1]];
    if (flipX) wv = [-wv[0], -wv[1]]; if (flipY) hv = [-hv[0], -hv[1]];
    return { cx: c[0], cy: c[1], w: 2 * Math.hypot(wv[0], wv[1]), h: 2 * Math.hypot(hv[0], hv[1]), rot: normRot(-Math.atan2(wv[1], wv[0]) / RAD) };
  }
  // Treffer im Alphabild (data = 1 Byte je Punkt, w x h) bzw. in einer Form (inv/str wie bei Layer.shape)
  function alphaHit(m, u, v, thr) { if (!m) return true; const x = Math.floor(clamp(u, 0, 0.9999) * m.w), y = Math.floor(clamp(v, 0, 0.9999) * m.h); return m.data[y * m.w + x] >= (thr == null ? 24 : thr); }
  function shapeHit(m, shape, u, v) {
    if (!m || !shape) return true;
    const x = Math.floor(clamp(u, 0, 0.9999) * m.w), y = Math.floor(clamp(v, 0, 0.9999) * m.h); let a = m.data[y * m.w + x] / 255; if (shape.inv) a = 1 - a;
    return a * (shape.str == null ? 1 : shape.str) >= 0.5;
  }
  // E2: sichtbarer Bereich einer Form: Begrenzungsrechteck der Pixel, die mit Staerke >= 0,5 sichtbar sind, als Bruchteile (u0,v0,u1,v1) des Bildes; null = ganze Flaeche
  function maskBox(m, shape) {
    if (!m || !shape || shape.inv) return null;
    const str = shape.str == null ? 1 : shape.str, t = str > 0 ? 127.5 / str : 1e9;   // sichtbar: Wert / 255 * Staerke >= 0,5 (wie shapeHit)
    if (t > 255) return null;
    let x0 = m.w, y0 = m.h, x1 = -1, y1 = -1;
    for (let y = 0; y < m.h; y++) { const o = y * m.w; for (let x = 0; x < m.w; x++) if (m.data[o + x] >= t) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
    return x1 < 0 ? null : { u0: x0 / m.w, v0: y0 / m.h, u1: (x1 + 1) / m.w, v1: (y1 + 1) / m.h };
  }
  // Rahmen g auf den sichtbaren Bereich box (u/v wie maskBox) verkleinern; flipX/flipY wie uvAt. off = Mitte des Bereichs in lokalen Koordinaten von g,
  // fw/fh = Anteil an Breite/Hoehe. Ohne box: g selbst (off 0, fw = fh = 1).
  function visGeom(g, box, flipX, flipY) {
    if (!box) return Object.assign({}, g, { off: [0, 0], fw: 1, fh: 1 });
    let u0 = box.u0, u1 = box.u1, v0 = box.v0, v1 = box.v1;
    if (flipX) { const t = u0; u0 = 1 - u1; u1 = 1 - t; }
    if (flipY) { const t = v0; v0 = 1 - v1; v1 = 1 - t; }
    const fw = Math.max(1e-4, u1 - u0), fh = Math.max(1e-4, v1 - v0), off = [((u0 + u1) / 2 - 0.5) * g.w, ((v0 + v1) / 2 - 0.5) * g.h], c = toFrame(g, off[0], off[1]);
    return Object.assign({}, g, { cx: c[0], cy: c[1], w: g.w * fw, h: g.h * fh, off, fw, fh });
  }
  // Mitte des ganzen Bildes, wenn der sichtbare Bereich (cx, cy, rot) um (sx, sy) skaliert wurde
  function fullCenter(vis, sx, sy) { return toFrame({ cx: vis.cx, cy: vis.cy, rot: vis.rot }, -vis.off[0] * sx, -vis.off[1] * sy); }
  // Griff p in die Buehne (W x H, Rand m) klemmen: Verschiebung in lokalen Koordinaten des Rahmens g
  function clampHandle(g, p, W, H, m) {
    const q = [clamp(p[0], m, W - m), clamp(p[1], m, H - m)], dx = q[0] - p[0], dy = q[1] - p[1], a = g.rot * RAD, c = Math.cos(a), s = Math.sin(a);
    return [dx * c - dy * s, dx * s + dy * c];
  }
  // Schritt als Daten: welche der Feldnamen unterscheiden sich (leerer Schritt = kein Verlaufseintrag)
  const GESTURE_KEYS = ['x', 'y', 'scale', 'rot', 'stretch', 'fit', 'flipX', 'flipY', 'follow'];
  const snapLayer = L => { const o = {}; GESTURE_KEYS.forEach(k => { o[k] = L[k]; }); return o; };
  const changedKeys = (a, b) => GESTURE_KEYS.filter(k => a[k] !== b[k]);
  const PLACE_NEXT = { with: 'own', own: 'asis', asis: 'with', bg: 'asis' };
  const PLACE_TXT = { with: [tr('Geht mit'), tr('Der Stil und die Effekte des Projekts gelten auch für diese Ebene')], own: [tr('Eigener Look'), tr('Die Ebene bekommt einen eigenen Stil, unabhängig vom Projekt')], asis: [tr('Bleibt wie es ist'), tr('Die Ebene liegt unverändert über dem Bild, ganz ohne Stil')], bg: [tr('Hintergrund'), tr('scheint durch, wo der Stil Papier lässt')] };

  const API = { toFrame, toLocal, corners, bbox, inside, uvAt, handlePos, handleAt, snapTargets, snapMove, snapPoint, scaleCorner, angleOf, rotateTo, normRot, moveLayer, stepLayer, dropRow,
    dropPlacement, fromCorners, alphaHit, shapeHit, maskBox, visGeom, fullCenter, clampHandle, snapLayer, changedKeys, GESTURE_KEYS, PLACE_NEXT, PLACE_TXT, MIN };

  /* ================= Teil 2: Browser ================= */
  if (typeof document !== 'undefined') (function () {
    let H = null, strip = null, listEl = null, guides = null, menu = null, chip = null, G = null, rafT = 0, collapsed = false, hand = null;
    const selectCbs = [], dblCbs = [];
    const S = () => H.S(), layers = () => S().layers;
    const $q = (s, r) => (r || document).querySelector(s);
    const isTyping = t => !!t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
    const editorOpen = () => !!$q('.co-root');
    const sel = () => H.sel();
    const selected = () => layers().find(L => L.uid === sel()) || null;
    const ICON = {
      with: '<rect x="2.5" y="2.5" width="11" height="11" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="6" cy="6" r="1.2"/><circle cx="10" cy="6" r="1.2"/><circle cx="6" cy="10" r="1.2"/><circle cx="10" cy="10" r="1.2"/>',
      own: '<rect x="2.5" y="2.5" width="11" height="11" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.6l1 2.4 2.4 1-2.4 1-1 2.4-1-2.4-2.4-1 2.4-1z"/>',
      asis: '<rect x="2.5" y="2.5" width="11" height="11" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M3.5 12l3-3.6 2.2 2.4 1.4-1.6 2.4 2.8z"/><circle cx="10.6" cy="5.8" r="1.1"/>',
      bg: '<rect x="2.5" y="2.5" width="11" height="11" rx="1.5" fill="currentColor" opacity=".35"/><rect x="5" y="5" width="8.5" height="8.5" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.5"/>',
      eye: '<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="8" cy="8" r="2"/>',
      eyeoff: '<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z" fill="none" stroke="currentColor" stroke-width="1.5" opacity=".5"/><path d="M3 13L13 3" stroke="currentColor" stroke-width="1.6"/>',
      lock: '<rect x="3.5" y="7" width="9" height="6.5" rx="1" fill="currentColor"/><path d="M5.5 7V5.5a2.5 2.5 0 015 0V7" fill="none" stroke="currentColor" stroke-width="1.6"/>',
      unlock: '<rect x="3.5" y="7" width="9" height="6.5" rx="1" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M5.5 7V5.5a2.5 2.5 0 014.9-.7" fill="none" stroke="currentColor" stroke-width="1.6"/>',
      grip: '<circle cx="5.5" cy="4" r="1.1"/><circle cx="10.5" cy="4" r="1.1"/><circle cx="5.5" cy="8" r="1.1"/><circle cx="10.5" cy="8" r="1.1"/><circle cx="5.5" cy="12" r="1.1"/><circle cx="10.5" cy="12" r="1.1"/>',
      plus: '<path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="2" fill="none"/>',
      chev: '<path d="M4 6l4 4 4-4" stroke="currentColor" stroke-width="2" fill="none"/>'
    };
    const svg = n => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 16 16'); s.setAttribute('width', '16'); s.setAttribute('height', '16'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false'); s.innerHTML = ICON[n]; return s; };
    const ib = (icon, title, fn, cls) => { const b = H.h('button', { type: 'button', class: 'lys-b' + (cls ? ' ' + cls : ''), title, 'aria-label': title }); b.append(svg(icon)); b.addEventListener('click', ev => { ev.stopPropagation(); fn(ev); }); b.addEventListener('pointerdown', ev => ev.stopPropagation()); return b; };
    const place = L => O.placeOf(L);

    /* ---------- Schritte ---------- */
    const commit = () => H.commit();
    function change(fn, msg) { commit(); fn(); H.invalidate(); commit(); H.refresh(['media']); if (msg) H.toast(msg); }

    /* ---------- Geometrie ---------- */
    const frameSize = () => H.ref();
    function geomOf(L) {
      if (L.follow && H.followPts) { try { const p = H.followPts(), F = S().frame; if (p) return Object.assign(fromCorners(p[0], p[1], p[2], !!F.flipX, !!F.flipY), { W: frameSize()[0], H: frameSize()[1] }); } catch (e) { /* weiter mit der eigenen Lage */ } }
      return H.layerGeom(H.resolved(L.uid) || L);
    }
    function framePt(e) { const r = H.vp.getBoundingClientRect(), W = frameSize()[0], Hh = frameSize()[1]; return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * Hh]; }
    // Alpha der Ebene (kleine Maske, einmal je Bild gerechnet) fuer den Treffertest
    const aCache = new Map();
    function alphaMask(L) {
      const m = H.MEDIA[L.uid]; if (!m || !m.asset || !m.asset.el) return null;
      const el = m.asset.el, key = m.asset, c = aCache.get(L.uid);
      if (c && c.key === key && !(m.clip && m.clip.kind === 'video')) return c.m;
      let res = null;
      try {
        const w0 = m.w || el.width, h0 = m.h || el.height, f = 96 / Math.max(w0, h0), w = Math.max(1, Math.round(w0 * f)), h = Math.max(1, Math.round(h0 * f));
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(el, 0, 0, w, h);
        const d = x.getImageData(0, 0, w, h).data, a = new Uint8Array(w * h); let any = false;
        for (let i = 0; i < a.length; i++) { a[i] = d[i * 4 + 3]; if (a[i] < 250) any = true; }
        res = any ? { data: a, w, h } : null;   // ohne Transparenz: ganze Flaeche trifft
      } catch (e) { res = null; }
      aCache.set(L.uid, { key, m: res }); return res;
    }
    function shapeMask(L) {
      const sh = L.shape; if (!sh || !sh.zone) return null;
      if (sh.zone === 'subject') return L.follow && H.subject ? H.subject() : null;
      return O.masks.get(sh.zone);
    }
    function hit(pt) {
      const ls = layers();
      for (let i = ls.length - 1; i >= 0; i--) {
        const L = ls[i]; if (!L.on || !H.MEDIA[L.uid]) continue;
        if (H.editUid && H.editUid() != null && L.uid !== H.editUid()) continue;   // B2: im Objekt-Modus nur das bearbeitete Objekt anfassen
        const g = geomOf(L); if (!inside(g, pt)) continue;
        const uv = uvAt(g, pt, L.flipX, L.flipY);
        if (!alphaHit(alphaMask(L), uv[0], uv[1])) continue;
        if (!shapeHit(shapeMask(L), L.shape, uv[0], uv[1])) continue;
        return L;
      }
      return null;
    }
    // E2: Rahmen und Griffe liegen am sichtbaren Bereich der Form (Begrenzungsrechteck, je Maske einmal gerechnet)
    const boxCache = new WeakMap();
    function shapeBox(L) {
      const m = shapeMask(L); if (!m || !L.shape || L.shape.inv) return null;
      let b = boxCache.get(m); if (b === undefined) { b = maskBox(m, L.shape); boxCache.set(m, b); }
      return b;
    }
    const visOf = (L, g) => visGeom(g || geomOf(L), shapeBox(L), L.flipX, L.flipY);
    function othersBoxes(except) { return layers().filter(L => L.on && L.uid !== except && H.MEDIA[L.uid]).map(L => bbox(visOf(L))); }

    /* ---------- Rahmen auf der Buehne ---------- */
    let lbox = null, lastBox = '';
    // Griffe ausserhalb der Buehne an den Rand schieben (nur Anzeige; ziehen geht wie sonst ueber die Ecke)
    function clampHandles(g) {
      const W = frameSize()[0], Hh = frameSize()[1], z = (H.view && H.view.z) || 1;
      ['nw', 'ne', 'se', 'sw', 'rot'].forEach(n => {
        const el = lbox.querySelector('.h.' + n); if (!el) return;
        const d = clampHandle(g, handlePos(g, n, 28 / z), W, Hh, 12 / z);
        el.style.translate = d[0] || d[1] ? d[0] + 'px ' + d[1] + 'px' : '';
      });
    }
    function updateBox() {
      if (!H || !lbox) return;
      const L = selected();
      if (H.tool() !== 'layer' || !L || !L.on) { if (!lbox.hidden) lbox.hidden = true; return; }
      const g = visOf(L), lbl = lbox.querySelector('.lbl'), txt = (L.locked ? tr('Gesperrt: ') : '') + L.name + (G && G.mode === 'rot' ? '  ' + Math.round(L.rot) + '°' : '');
      const key = [g.cx, g.cy, g.w, g.h, g.rot, L.locked, L.follow].join('|');
      lbox.hidden = false;
      if (key !== lastBox) {
        lastBox = key;
        lbox.style.left = g.cx + 'px'; lbox.style.top = g.cy + 'px'; lbox.style.width = Math.max(2, g.w) + 'px'; lbox.style.height = Math.max(2, g.h) + 'px';
        lbox.style.transform = 'translate(-50%,-50%) rotate(' + (-g.rot) + 'deg)';
        lbox.classList.toggle('locked', !!L.locked); lbox.classList.toggle('follow', !!L.follow);
        clampHandles(g);
      }
      if (lbl.textContent !== txt) lbl.textContent = txt;
    }
    function drawGuides(gx, gy) {
      if (!guides) return;
      const W = frameSize()[0], Hh = frameSize()[1], v = guides.children[0], hz = guides.children[1];
      v.hidden = gx == null; hz.hidden = gy == null;
      if (gx != null) { v.style.left = gx + 'px'; v.style.top = '0'; v.style.height = Hh + 'px'; }
      if (gy != null) { hz.style.top = gy + 'px'; hz.style.left = '0'; hz.style.width = W + 'px'; }
      guides.classList.toggle('on', gx != null || gy != null);
    }
    function hint(L, text, action) {
      if (!chip) { chip = H.h('div', { class: 'stg-chip stage-ui', role: 'status' }); H.stage.append(chip); }
      chip.textContent = ''; chip.append(H.h('span', { text }));
      if (action) chip.append(H.btn(action[0], () => { action[1](); hideChip(); }, 'small primary'));
      chip.hidden = false; clearTimeout(hint.t); hint.t = setTimeout(hideChip, 4200);
    }
    const hideChip = () => { if (chip) chip.hidden = true; };

    /* ---------- Zeigerereignisse (aus app.js weitergereicht) ---------- */
    function down(e) {
      hideChip();
      const pt = framePt(e), hnd = e.target.closest && e.target.closest('#lbox .h'), L0 = selected();
      const z = H.view.z || 1;
      if (hnd && L0) {
        const g = visOf(L0), name = ['nw', 'ne', 'se', 'sw', 'rot'].find(n => hnd.classList.contains(n));
        if (L0.locked) { hint(L0, tr('„{name}“ ist gesperrt.', { name: L0.name }), [tr('Entsperren'), () => change(() => { L0.locked = false; })]); G = { mode: 'none' }; return true; }
        commit(); H.hold(true);
        G = { mode: name === 'rot' ? 'rot' : 'scale', uid: L0.uid, g0: g, corner: name, s0: L0.scale, r0: L0.rot, st0: L0.stretch, fit0: L0.fit, snap0: snapLayer(L0), a0: angleOf(g, pt), cx0: e.clientX, cy0: e.clientY, tg: snapTargets(frameSize()[0], frameSize()[1], othersBoxes(L0.uid)), z };
        return true;
      }
      const L = hit(pt);
      if (!L) { if (sel() != null) H.select(null); G = null; return false; }
      if (sel() !== L.uid) H.select(L.uid);
      commit(); H.hold(!L.locked);
      G = { mode: L.locked ? 'none' : 'move', uid: L.uid, g0: visOf(L), gfull: geomOf(L), pt0: pt, snap0: snapLayer(L), x0: L.x, y0: L.y, cx0: e.clientX, cy0: e.clientY, moved: false, tg: snapTargets(frameSize()[0], frameSize()[1], othersBoxes(L.uid)), z };
      if (L.locked) hint(L, tr('„{name}“ ist gesperrt.', { name: L.name }), [tr('Entsperren'), () => change(() => { L.locked = false; })]);
      updateBox(); return true;
    }
    function move(e) {
      if (!G || G.mode === 'none') return;
      const L = layers().find(l => l.uid === G.uid); if (!L) return;
      if (Math.hypot(e.clientX - G.cx0, e.clientY - G.cy0) < 3 && !G.moved) return;
      const W = frameSize()[0], Hh = frameSize()[1], pt = framePt(e), thr = 6 / (G.z || 1);
      if (L.follow) {   // Verschieben/Skalieren des gekoppelten Objekts aendert follow nicht stillschweigend: Hinweis mit "Vom Bild lösen"
        if (!G.told) { G.told = true; hint(L, tr('„{name}“ hängt am Bild und bewegt sich mit ihm.', { name: L.name }), [tr('Vom Bild lösen'), () => detach(L)]); }
        return;
      }
      G.moved = true;
      if (G.mode === 'move') {
        const mx = pt[0] - G.pt0[0], my = pt[1] - G.pt0[1]; let nx = G.gfull.cx + mx, ny = G.gfull.cy + my, gx = null, gy = null;
        if (!e.altKey) { const r = snapMove(bbox({ cx: G.g0.cx + mx, cy: G.g0.cy + my, w: G.g0.w, h: G.g0.h, rot: G.g0.rot }), G.tg, thr); nx += r.dx; ny += r.dy; gx = r.gx; gy = r.gy; }
        L.x = (nx - W / 2) / Hh; L.y = (Hh / 2 - ny) / Hh; drawGuides(gx, gy);
      } else if (G.mode === 'scale') {
        let p = pt, gx = null, gy = null;
        if (!e.altKey && Math.abs(G.g0.rot) < 0.01) { const r = snapPoint(pt, G.tg, thr); p = r.p; gx = r.gx; gy = r.gy; }
        const r0 = scaleCorner(G.g0, G.corner, p, e.shiftKey), m = H.MEDIA[L.uid], asp = m ? m.w / m.h : 1;
        const fc = fullCenter(Object.assign({}, G.g0, { cx: r0.cx, cy: r0.cy }), r0.w / G.g0.w, r0.h / G.g0.h), r = { cx: fc[0], cy: fc[1], w: r0.w / G.g0.fw, h: r0.h / G.g0.fh, f: r0.f };
        L.x = (r.cx - W / 2) / Hh; L.y = (Hh / 2 - r.cy) / Hh;
        if (e.shiftKey) { L.fit = 'free'; L.scale = clamp(r.h / (0.5 * Hh), 0.02, 20); L.stretch = clamp((r.w / r.h) / asp, 0.05, 20); }
        else { L.fit = G.fit0; L.stretch = G.st0; L.scale = clamp(G.s0 * r.f, 0.02, 20); }
        drawGuides(gx, gy);
      } else if (G.mode === 'rot') {
        L.rot = rotateTo(G.r0, G.a0, angleOf(G.g0, pt), e.shiftKey ? 15 : 0, e.altKey ? 0 : 1.5);
        if (G.g0.off && (G.g0.off[0] || G.g0.off[1])) { const c = fullCenter(Object.assign({}, G.g0, { rot: L.rot }), 1, 1); L.x = (c[0] - W / 2) / Hh; L.y = (Hh / 2 - c[1]) / Hh; }   // Form dreht sich auf der Stelle
      }
      H.invalidate(); updateBox();
      clearTimeout(down.t); down.t = setTimeout(() => H.refresh(['media']), 200);
    }
    function up() {
      const g = G; G = null; H.hold(false); drawGuides(null, null); if (!g) return;
      const L = g.uid != null && layers().find(l => l.uid === g.uid);
      if (L && g.moved && changedKeys(g.snap0, snapLayer(L)).length) { clearTimeout(down.t); H.invalidate(); commit(); H.refresh(['media']); }
      updateBox();
    }
    // Hand-Werkzeug: ein Klick (ohne Ziehen) auf ein Objekt waehlt es und schaltet auf das Buehnenwerkzeug
    let tap = null;
    function bindTap() {
      H.stage.addEventListener('pointerdown', e => { tap = H.tool() === 'hand' && e.button === 0 && !e.target.closest('.stage-ui') ? { x: e.clientX, y: e.clientY, t: performance.now() } : null; }, true);
      H.stage.addEventListener('pointerup', e => {
        const t = tap; tap = null; if (!t || H.tool() !== 'hand') return;
        if (Math.hypot(e.clientX - t.x, e.clientY - t.y) > 4 || performance.now() - t.t > 600) return;
        const L = hit(framePt(e)); if (L) { H.select(L.uid); H.setTool('layer'); }
      }, true);
    }
    function dblclick(e) { if (!dblCbs.length || (H.tool() !== 'layer' && H.tool() !== 'hand')) return false; const L = hit(framePt(e)); if (!L) return false; let used = false; dblCbs.forEach(f => { try { if (f(L, e) !== false) used = true; } catch (er) { console.error(er); } }); return used; }

    /* ---------- Vom Bild loesen ---------- */
    function detach(L) {
      if (!L.follow) return;
      const p = H.followPts && H.followPts(), m = H.MEDIA[L.uid]; if (!p || !m) { H.toast(tr('Das Objekt ließ sich nicht lösen.'), true); return; }
      commit();
      const F = S().frame, g = fromCorners(p[0], p[1], p[2], !!F.flipX, !!F.flipY), W = frameSize()[0], Hh = frameSize()[1];
      L.x = (g.cx - W / 2) / Hh; L.y = (Hh / 2 - g.cy) / Hh; L.rot = g.rot; L.fit = 'free'; L.scale = g.h / (0.5 * Hh); L.stretch = (g.w / g.h) / (m.w / m.h); L.flipX = !!F.flipX; L.flipY = !!F.flipY; L.tile = false;
      if (L.shape && L.shape.zone === 'subject') {
        const sm = H.subject && H.subject();
        if (sm) O.setShape(L, sm.data, sm.w, sm.h, { inv: L.shape.inv, soft: L.shape.soft, str: L.shape.str }); else L.shape = null;
      }
      L.follow = false; H.invalidate(); commit(); H.refresh(['media']); updateBox();
      H.toast(tr('„{name}“ ist vom Bild gelöst und lässt sich frei bewegen.', { name: L.name }));
    }

    /* ---------- Tastatur ---------- */
    function onKey(e) {
      if (!H || editorOpen() || e.defaultPrevented) return;
      if (menu && e.key === 'Escape') { closeMenu(); return; }
      const typing = isTyping(e.target), c = e.ctrlKey || e.metaKey, L = selected(), k = e.key;
      if (typing) return;
      if (e.altKey && !c && (k === 'ArrowUp' || k === 'ArrowDown') && L) { e.preventDefault(); reorder(L, k === 'ArrowUp' ? 1 : -1); return; }
      if (e.altKey && !c && (k === 'l' || k === 'L') && L) { e.preventDefault(); change(() => { L.locked = !L.locked; }, L.locked ? tr('„{name}“ gesperrt', { name: L.name }) : tr('„{name}“ entsperrt', { name: L.name })); return; }
      if (H.tool() !== 'layer') return;
      if (c && (k === 'j' || k === 'J') && L) { e.preventDefault(); duplicate(L); return; }
      if (c || e.altKey) return;
      if (k === 'Escape' && L) { H.select(null); H.refresh(['media']); return; }
      if (k === 'Tab' && layers().length && (e.target === document.body || e.target === H.stage || H.stage.contains(e.target))) {
        const vis = layers().filter(l => l.on && H.MEDIA[l.uid]).reverse(); if (!vis.length) return;
        e.preventDefault(); const i = vis.findIndex(l => l.uid === sel()); H.select(vis[(i + (e.shiftKey ? -1 : 1) + vis.length) % vis.length].uid); H.refresh(['media']); return;
      }
      if (!L) return;
      if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); if (L.locked) { hint(L, tr('„{name}“ ist gesperrt.', { name: L.name }), [tr('Entsperren'), () => change(() => { L.locked = false; })]); return; } remove(L); return; }
      if (k.startsWith('Arrow')) {
        e.preventDefault(); if (L.locked || L.follow) { if (L.follow) hint(L, tr('„{name}“ hängt am Bild.', { name: L.name }), [tr('Vom Bild lösen'), () => detach(L)]); return; }
        const st = (e.shiftKey ? 10 : 1) / (frameSize()[1] || 1000), before = snapLayer(L);
        if (k === 'ArrowLeft') L.x -= st; else if (k === 'ArrowRight') L.x += st; else if (k === 'ArrowUp') L.y += st; else L.y -= st;
        H.invalidate(); updateBox();
        clearTimeout(onKey.t); onKey.t = setTimeout(() => { if (changedKeys(before, snapLayer(L)).length) commit(); H.refresh(['media']); }, 350);
      }
    }
    function reorder(L, dir) {
      const next = stepLayer(layers(), L.uid, dir); if (next.every((l, i) => l === layers()[i])) return;
      change(() => { layers().splice(0, layers().length, ...next); });
    }
    function duplicate(L) { commit(); H.duplicate(L); commit(); H.refresh(['media']); }
    function remove(L) { commit(); H.remove(L.uid); commit(); }

    /* ---------- Menue-Hilfen ---------- */
    function closeMenu() { if (menu) { menu.remove(); menu = null; document.removeEventListener('pointerdown', outside, true); } }
    const outside = ev => { if (menu && !menu.contains(ev.target)) closeMenu(); };
    function placeAt(el, cx, cy, mw) {
      const r = H.stage.getBoundingClientRect(); el.style.width = Math.min(mw, r.width - 16) + 'px';
      const x = clamp(cx - r.left - Math.min(mw, r.width - 16) / 2, 8, Math.max(8, r.width - Math.min(mw, r.width - 16) - 8)); el.style.left = x + 'px';
      const hh = el.offsetHeight || 160; el.style.top = clamp(cy - r.top + 16, 44, Math.max(44, r.height - hh - 8)) + 'px';
    }

    /* ---------- Hineinwerfen ---------- */
    const isMedia = f => /^(image|video)\//.test(f.type || '') || /\.(png|jpe?g|webp|gif|bmp|avif|heic|mp4|webm|mov|tiff?)$/i.test(f.name || '');
    async function addFileAt(file, pt, n) {
      commit();
      const L = await H.importObject(file); if (!L) return null;
      const m = H.MEDIA[L.uid], W = frameSize()[0], Hh = frameSize()[1], pl = dropPlacement(pt, W, Hh, m.w, m.h, L.stretch, 0.4);
      L.x = pl.x + (n || 0) * 0.04; L.y = pl.y - (n || 0) * 0.04; L.scale = pl.scale; L.fit = 'contain';
      H.select(L.uid); H.setTool('layer'); H.invalidate(); commit(); H.refresh(['media']); updateBox();
      return L;
    }
    async function addFiles(files, pt, clientXY) {
      let last = null, n = 0;
      for (const f of files) { try { last = await addFileAt(f, pt, n++); } catch (e) { console.error(e); H.toast(f.name + ': ' + e.message, true); } }
      if (last && files.length === 1) dropMenu(last, clientXY);
      return last;
    }
    function dragMode() { const s = S(); return s.src.kind === 'gen' || empActive() ? 'source' : 'object'; }
    function dragover(e) {
      const dz = $q('#drop'); if (!dz) return false;
      const mode = dragMode(); dz.dataset.mode = mode;
      if (mode === 'source') return false;
      const w = $q('#dropZones'); if (w && w.dataset.msg !== '1') { w.dataset.msg = '1'; }
      return true;
    }
    function drop(e) {
      const fs = Array.from((e.dataTransfer && e.dataTransfer.files) || []).filter(isMedia); if (!fs.length) return false;
      if (dragMode() === 'source' || fs.some(f => /\.dotlab$/i.test(f.name))) return false;
      addFiles(fs, framePt(e), { x: e.clientX, y: e.clientY }); return true;
    }
    function paste(e) {
      if (!H || isTyping(e.target) || editorOpen()) return;
      const fs = Array.from((e.clipboardData && e.clipboardData.files) || []).filter(isMedia); if (!fs.length) return;
      e.preventDefault();
      if (S().src.kind === 'gen' || empActive()) { H.importFiles(fs, 'src'); return; }
      const W = frameSize()[0], Hh = frameSize()[1], r = H.vp.getBoundingClientRect();
      addFiles(fs, [W / 2, Hh / 2], { x: r.left + r.width / 2, y: r.top + r.height / 2 });
    }
    async function pasteClipboard() {
      try {
        if (!navigator.clipboard || !navigator.clipboard.read) throw new Error('keine Zwischenablage');
        const items = await navigator.clipboard.read(), fs = [];
        for (const it of items) for (const t of it.types) if (/^image\//.test(t)) { const b = await it.getType(t); fs.push(new File([b], tr('Einfügen.{v}', { v: t.split('/')[1].replace('jpeg', 'jpg') }), { type: t })); break; }
        if (!fs.length) throw new Error('kein Bild');
        const W = frameSize()[0], Hh = frameSize()[1], r = H.vp.getBoundingClientRect();
        if (S().src.kind === 'gen') H.importFiles(fs, 'src'); else addFiles(fs, [W / 2, Hh / 2], { x: r.left + r.width / 2, y: r.top + r.height / 2 });
      } catch (er) { H.toast(tr('Kein Bild in der Zwischenablage. Stattdessen eine Datei wählen oder Strg+V auf der Vorschau drücken.')); H.openFile(); }
    }
    // Menue an der Stelle: Als Ganzes (Standard), Als Motiv, Als neuer Hintergrund. Esc oder daneben tippen = Als Ganzes.
    function dropMenu(L, xy) {
      closeMenu();
      menu = H.h('div', { class: 'stg-menu stage-ui', role: 'dialog', 'aria-label': tr('Wie soll „{name}“ liegen?', { name: L.name }) });
      H.stage.append(menu);
      const stamp = H.histMark ? H.histMark() : null;
      const item = (t, small, fn) => { const b = H.h('button', { type: 'button', class: 'stg-it' }, H.h('b', { text: t }), H.h('small', { text: small })); b.addEventListener('click', () => { closeMenu(); fn(); }); return b; };
      menu.append(H.h('p', { class: 'stg-q', text: tr('Wie soll „{name}“ liegen?', { name: L.name }) }),
        item(tr('Als Ganzes'), tr('Das ganze Bild liegt als Objekt auf der Bühne.'), () => { /* bleibt */ }),
        item(tr('Als Motiv'), tr('Erst ausschneiden: nur das Motiv bleibt als Form.'), () => { H.setTool('layer'); H.openCutout(L.uid); }),
        item(tr('Als neuer Hintergrund'), tr('Füllt die Bühne und scheint dort durch, wo der Stil Papier lässt.'), () => asBackground(L, stamp)),
        H.h('p', { class: 'stg-hint', text: tr('Esc oder daneben tippen: Als Ganzes.') }));
      document.addEventListener('pointerdown', outside, true);
      placeAt(menu, xy ? xy.x : 0, xy ? xy.y : 0, 300);
      const f = menu.querySelector('.stg-it'); if (f && !H.coarse) f.focus({ preventScroll: true });
      menu.addEventListener('keydown', k => { if (k.key === 'Escape') { k.stopPropagation(); closeMenu(); } });
    }
    // Entscheidung "neuer Hintergrund": Rolle 'bg' (Papier-Ersatz) statt die Quelle zu ersetzen. Grund: die Quelle liegt nicht im Verlauf, Strg+Z koennte sie nicht zurueckholen;
    // die Ebene ist normaler Zustand (Strg+Z, Speichern, Export). Der Schritt wird mit dem Hineinwerfen zu einem Verlaufseintrag verschmolzen.
    function asBackground(L, stamp) {
      L.role = 'bg'; delete L.place; L.x = 0; L.y = 0; L.rot = 0; L.scale = 1; L.fit = 'cover'; L.stretch = 1;
      const ls = layers(), i = ls.indexOf(L); if (i > 0) { ls.splice(i, 1); ls.unshift(L); }
      H.invalidate(); if (H.amend && stamp != null && H.histMark && H.histMark() === stamp) H.amend(); else commit();
      H.refresh(['media']); updateBox();
      H.toast(S().style.mode === 'none' ? tr('Als Hintergrund gesetzt. Ohne Stil bleibt kein Papier: erst einen Stil wählen, dann scheint er durch.') : tr('„{name}“ ist jetzt der Hintergrund.', { name: L.name }));
    }

    /* ---------- Ebenenleiste ---------- */
    function kick() { if (rafT || !H) return; rafT = requestAnimationFrame(() => { rafT = 0; renderStrip(); }); }
    function renderStrip() {
      if (!strip || !H || (strip._drag && strip._drag.active)) return;
      const ls = layers(), focusUid = document.activeElement && document.activeElement.closest && document.activeElement.closest('.lyr') ? +document.activeElement.closest('.lyr').dataset.uid : null;
      strip.classList.toggle('collapsed', collapsed);
      const tg = $q('.lys-toggle', strip); tg.setAttribute('aria-expanded', String(!collapsed)); $q('.lys-n', strip).textContent = String(ls.length + 1);   /* Stufe 12 A: zaehlt die Eintraege der Liste (Zusatzebenen plus die Quelle ganz unten) */
      listEl.textContent = '';
      ls.slice().reverse().forEach(L => listEl.append(row(L)));
      listEl.append(projectRow());
      if (!ls.length) listEl.append(H.h('li', { class: 'lys-none', role: 'presentation', title: tr('Nur die Quelle. Ein weiteres Bild auf die Vorschau ziehen, um es darüberzulegen.') }, tr('Weiteres Bild hierher ziehen')));   /* 8b C: freundlicher Hinweis statt Leere */
      if (focusUid != null) { const f = $q('.lyr[data-uid="' + focusUid + '"]', listEl); if (f) f.focus({ preventScroll: true }); }
    }
    function projectRow() {
      const s = S(), th = H.h('canvas', { class: 'lys-th', width: 72, height: 46 }), inf = H.srcInfo(), demo = !!inf && inf.name === 'demo' && s.src.kind === 'image', waiting = demo && empActive();
      if (inf && inf.el && inf.w) H.drawThumb(th, inf.el, inf.w, inf.h);
      return H.h('li', { class: 'lyr proj' + (sel() == null ? ' sel' : ''), role: 'option', 'aria-selected': String(sel() == null), tabindex: '0', title: tr('Das Projekt: Bild, Stil und Effekte. Liegt immer ganz unten.'), onclick: () => { if (H.leaveObj) H.leaveObj(); H.select(null); H.refresh(['media']); } },
        H.h('span', { class: 'lys-sp' }), H.h('span', { class: 'lys-thw' }, th),
        H.h('span', { class: 'lys-t' }, H.h('b', { text: s.src.kind === 'gen' ? tr('Projekt') : demo ? (waiting ? tr('Noch kein Bild') : tr('Beispielbild')) : (inf && inf.name) || tr('Projekt') }), H.h('small', { text: waiting ? tr('Bild hereinziehen oder öffnen') : tr('Bild und Stil') })));   /* Stufe 14 C3 (B1-20): ehrlich statt "demo" */
    }
    function dotOf(L) {
      const z = L.shape && L.shape.zone, zz = z && (S().zones || []).find(q => q.id === z);
      const c = !L.shape ? 'all' : zz ? zz.color : 'sub';
      return H.h('i', { class: 'zn-dot lys-dot', 'data-c': c, title: !L.shape ? tr('Ohne Form: das ganze Bild') : zz ? tr('Form: Zone „{name}“', { name: zz.name }) : tr('Form: freigestellt'), 'aria-hidden': 'true' });
    }
    function row(L) {
      const m = H.MEDIA[L.uid], p = place(L), isSel = L.uid === sel(), th = H.h('canvas', { class: 'lys-th', width: 72, height: 46 });
      if (m) H.drawThumb(th, m.asset.el, m.w, m.h);
      const nm = H.h('b', { text: L.name, title: tr('{name} – Doppelklick zum Umbenennen', { name: L.name }) });
      nm.addEventListener('dblclick', ev => { ev.stopPropagation(); rename(L, nm); });
      const grip = H.h('span', { class: 'lys-grip', title: tr('Ziehen zum Umsortieren (Alt+Pfeil hoch oder runter)'), 'aria-hidden': 'true' }); grip.append(svg('grip'));
      const li = H.h('li', { class: 'lyr' + (isSel ? ' sel' : '') + (L.on ? '' : ' off') + (L.locked ? ' locked' : '') + (m ? '' : ' missing'), role: 'option', 'aria-selected': String(isSel), tabindex: '0', 'data-uid': L.uid },
        grip, H.h('span', { class: 'lys-thw' }, th, dotOf(L)),
        H.h('span', { class: 'lys-t' }, nm, H.h('small', { text: PLACE_TXT[p][0] + (L.follow ? tr(' · am Bild') : '') })),
        H.h('span', { class: 'lys-acts' },
          ib(p, tr('Platz: {a} – {b}. Klick wechselt zum nächsten.', { a: PLACE_TXT[p][0], b: PLACE_TXT[p][1] }), () => setPlace(L, PLACE_NEXT[p]), 'lys-place p-' + p),
          ib(L.on ? 'eye' : 'eyeoff', L.on ? tr('Ausblenden') : tr('Einblenden'), () => change(() => { L.on = !L.on; })),
          ib(L.locked ? 'lock' : 'unlock', L.locked ? tr('Entsperren (Alt+L)') : tr('Sperren: kein Verschieben, keine Griffe (Alt+L)'), () => change(() => { L.locked = !L.locked; }), L.locked ? 'on' : '')));
      li.addEventListener('click', () => { H.select(L.uid); H.setTool('layer'); H.refresh(['media']); });
      li.addEventListener('dblclick', ev => { if (ev.target.closest('.lys-acts, .lys-grip, input')) return; dblCbs.forEach(f => { try { f(L, ev); } catch (er) { console.error(er); } }); });
      li.addEventListener('keydown', ev => {
        if (ev.target !== li) return;
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); H.select(L.uid); H.setTool('layer'); H.refresh(['media']); }
        else if (ev.key === 'F2') { ev.preventDefault(); rename(L, nm); }
        else if (!ev.altKey && (ev.key === 'ArrowUp' || ev.key === 'ArrowDown')) { ev.preventDefault(); const sib = ev.key === 'ArrowUp' ? li.previousElementSibling : li.nextElementSibling; if (sib) sib.focus(); }
      });
      grip.addEventListener('pointerdown', ev => startReorder(ev, L, li));
      if (isSel) { const d = details(L); li.classList.add('open'); const wrap = H.h('li', { class: 'lyr-wrap', role: 'presentation' }); wrap.append(li, d); return wrap; }
      const wrap = H.h('li', { class: 'lyr-wrap', role: 'presentation' }); wrap.append(li); return wrap;
    }
    function setPlace(L, p) {
      const before = place(L);
      if (p === before) return;
      if (p === 'own' && layers().filter(l => l !== L && place(l) === 'own').length >= O.OWN_MAX) H.toast(tr('Mehr als {OWN_MAX} Objekte mit eigenem Look rechnen ohne ihn.', { OWN_MAX: O.OWN_MAX }), true);
      change(() => { if (L.role === 'bg') { L.role = 'top'; } O.setPlace(L, p, S()); }, tr('„{name}“: {a} – {b}', { name: L.name, a: PLACE_TXT[p][0], b: PLACE_TXT[p][1] }));
    }
    function rename(L, nm) {
      const inp = H.h('input', { type: 'text', class: 'lys-rn', value: L.name, 'aria-label': tr('Name'), maxlength: '40' });
      nm.replaceWith(inp); inp.focus(); inp.select();
      let done = false;
      const fin = ok => { if (done) return; done = true; const v = inp.value.trim(); if (ok && v && v !== L.name) change(() => { L.name = v; }); else { inp.replaceWith(nm); } kick(); };
      inp.addEventListener('keydown', k => { k.stopPropagation(); if (k.key === 'Enter') fin(true); else if (k.key === 'Escape') fin(false); });
      inp.addEventListener('blur', () => fin(true)); inp.addEventListener('click', k => k.stopPropagation());
    }
    function details(L) {
      const d = H.h('div', { class: 'lyd' }), p = place(L), id = 'lyd' + L.uid;
      const seg = H.h('div', { class: 'seg lyd-seg', role: 'radiogroup', 'aria-label': tr('Platz') });
      ['with', 'own', 'asis'].forEach(k => {
        const b = H.h('button', { type: 'button', role: 'radio', 'aria-checked': String(p === k), title: PLACE_TXT[k][0] + ': ' + PLACE_TXT[k][1] }); b.append(svg(k), H.h('span', { text: PLACE_TXT[k][0] }));
        b.addEventListener('click', () => setPlace(L, k)); seg.append(b);
      });
      const op = H.h('input', { type: 'range', id: id + 'o', min: '0', max: '100', step: '1', value: String(Math.round((L.opacity == null ? 1 : L.opacity) * 100)), 'aria-label': tr('Deckkraft') });
      const ov = H.h('output', { for: id + 'o', text: Math.round(L.opacity * 100) + ' %' });
      const slw = H.h('div', { class: 'sl' }, op), pf = () => slw.style.setProperty('--pf', +op.value / 100); pf();
      op.addEventListener('pointerdown', () => { commit(); H.hold(true); });
      op.addEventListener('keydown', () => { commit(); H.hold(true); });
      op.addEventListener('input', () => { pf(); L.opacity = +op.value / 100; ov.textContent = op.value + ' %'; H.invalidate(); });
      op.addEventListener('change', () => { H.hold(false); commit(); });
      op.addEventListener('blur', () => H.hold(false));
      if (window.DotNum) { DotNum.attach(ov, op, { begin: () => { commit(); H.hold(true); }, end: () => { H.hold(false); commit(); } }); DotNum.keys(op); }
      const bl = H.h('select', { 'aria-label': tr('Mischmodus'), id: id + 'b' });
      H.blendModes().forEach(b => bl.append(H.h('option', { value: b[0], text: tr(b[1]), selected: L.blend === b[0] ? '' : null })));
      bl.value = L.blend || 'normal';
      bl.addEventListener('change', () => { L.blend = bl.value; H.invalidate(); commit(); });
      const act = H.h('div', { class: 'lyd-btns' },
        H.enterObj && H.editUid() !== L.uid ? H.btn(tr('Objekt bearbeiten'), () => H.enterObj(L.uid), 'small', tr('Hineingehen: alle Karten wirken nur auf dieses Objekt (Doppelklick oder Eingabetaste)')) : null,
        window.DotObjMatch ? H.btn(tr('Angleichen'), () => window.DotObjMatch.run(L.uid), 'small', tr('Helligkeit, Kontrast, Sättigung und Wärme an den Untergrund anpassen')) : null,
        H.btn(tr('Stil wählen'), ev => { if (place(L) !== 'own') setPlace(L, 'own'); H.pickStyle(L, ev); }, 'small', tr('Eigenen Stil für dieses Objekt wählen')),
        H.btn(tr('Form bearbeiten'), () => H.openCutout(L.uid), 'small', tr('Ausschneiden: die Form des Objekts im Editor an der Vorschau')),
        L.follow ? H.btn(tr('Vom Bild lösen'), () => detach(L), 'small', tr('Das Objekt hängt am Bild. Lösen, um es frei zu bewegen.')) : null,
        H.btn(tr('Duplizieren'), () => duplicate(L), 'small ghost', tr('Strg+J')),
        H.btn(tr('Umbenennen'), () => { const nm = $q('.lyr[data-uid="' + L.uid + '"] .lys-t b', strip); if (nm) rename(L, nm); }, 'small ghost', 'F2'),
        H.btn(tr('Löschen'), () => remove(L), 'small ghost', tr('Entf')));
      d.append(H.h('div', { class: 'lyd-lab', text: tr('Stil der Ebene') }), seg, H.h('p', { class: 'hint lyd-ph', text: PLACE_TXT[p] && PLACE_TXT[p][1] ? PLACE_TXT[p][1] + '.' : '' }), H.h('div', { class: 'lyd-r' }, H.h('label', { for: id + 'o', text: tr('Deckkraft') }), slw, ov), H.h('div', { class: 'lyd-r' }, H.h('label', { for: id + 'b', text: tr('Mischmodus') }), bl), act);
      d.addEventListener('click', ev => ev.stopPropagation());
      return d;
    }
    // Umsortieren per Ziehen am Griff (Zeiger-Ereignisse, auch Touch)
    function startReorder(ev, L, li) {
      if (ev.button != null && ev.button !== 0) return;
      ev.preventDefault(); ev.stopPropagation(); commit();
      const wraps = Array.from(listEl.children).filter(w => w.classList.contains('lyr-wrap')), from = wraps.findIndex(w => w.firstElementChild === li);
      if (from < 0) return;
      const rects = wraps.map(w => w.firstElementChild.getBoundingClientRect()), mids = rects.map(r => r.top + r.height / 2), y0 = ev.clientY;
      const ins = H.h('li', { class: 'lys-ins', 'aria-hidden': 'true' });
      strip._drag = { active: true };
      const wrap = wraps[from]; wrap.classList.add('dragging'); let row = from;
      const grip = ev.currentTarget; try { grip.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
      const mv = e => {
        const dy = e.clientY - y0; wrap.style.transform = 'translateY(' + dy + 'px)';
        row = dropRow(mids, mids[from] + dy, from);
        const others = wraps.filter((_, i) => i !== from), ref = others[row]; if (ref) listEl.insertBefore(ins, ref); else listEl.insertBefore(ins, listEl.querySelector('.proj'));
      };
      const end = e => {
        grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', end); grip.removeEventListener('pointercancel', end);
        wrap.classList.remove('dragging'); wrap.style.transform = ''; ins.remove(); strip._drag = null;
        if (e.type !== 'pointercancel' && row !== from) {
          const next = moveLayer(layers(), L.uid, row); change(() => { layers().splice(0, layers().length, ...next); });
          H.toast(row === 0 ? tr('„{name}“ liegt jetzt ganz oben.', { name: L.name }) : tr('„{name}“ liegt jetzt an Stelle {n}.', { name: L.name, n: row + 1 }));
        } else kick();
      };
      grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end);
    }
    function buildStrip() {
      strip = H.h('aside', { class: 'lystrip', id: 'lystrip', 'aria-label': tr('Ebenenleiste') });
      const tg = H.h('button', { type: 'button', class: 'lys-toggle', 'aria-expanded': 'true', 'aria-controls': 'lysList', title: tr('Ebenenleiste ein- oder ausklappen') }, svg('chev'), H.h('b', { text: trc('Ebenen') }), H.h('em', { class: 'lys-n', text: '1', title: tr('Einträge in der Liste: die Quelle und alle Ebenen darüber') }));
      tg.addEventListener('click', () => toggle());
      const add = ib('plus', tr('Bild oder Video hinzufügen (oder auf die Vorschau ziehen, Strg+V)'), () => H.openMedia(), 'lys-add');
      strip.append(H.h('header', { class: 'lys-h' }, tg, add));
      listEl = H.h('ol', { class: 'lys-list', id: 'lysList', role: 'listbox', 'aria-label': tr('Ebenen von oben nach unten') });
      strip.append(H.h('div', { class: 'lys-body' }, listEl));
      const row0 = $q('#stagerow'); row0.append(strip);
    }
    function toggle(on) {
      collapsed = on == null ? !collapsed : !on;
      try { localStorage.setItem('dotlab.stage.strip', collapsed ? '0' : '1'); } catch (e) { /* ignore */ }
      document.body.classList.toggle('stg-collapsed', collapsed); renderStrip();
      const b = $q('#btnLayers'); if (b) b.setAttribute('aria-pressed', String(!collapsed));
    }

    /* ---------- 8b C: leerer Zustand (Start ohne Bild) ----------
       Ein DOM-Ueberzug auf der Vorschau, solange die Quelle noch das Demo-Bild ist und in dieser Sitzung weder ein Bild noch eine Ebene kam.
       Kein Teil des Exports. Verschwindet beim Laden/Einfuegen/Hineinziehen, Klick auf "Beispielbild", Esc; kommt danach nicht wieder.
       Der Autosave speichert keine Quelle (nach dem Neuladen ist die Quelle wieder das Demo-Bild). Darum merkt sich "dotlab.stage.start" nur im Browser dieses Rechners,
       dass schon einmal ein Bild kam; dann baut init den Ueberzug gar nicht erst. Esc und "Beispielbild" setzen das nicht (es kam ja kein Bild). */
    let emp = null, empGone = false, empTimer = 0, empViz = null;
    function empActive() { return !!emp && !empGone && !emp.hidden; }
    function empWanted() { try { const si = H.srcInfo(); return !!si && si.name === 'demo' && S().src.kind === 'image' && !layers().length; } catch (e) { return false; } }
    const EMP_KEY = 'dotlab.stage.start';
    function empSeen() { try { return localStorage.getItem(EMP_KEY) === '1'; } catch (e) { return false; } }
    function empClose(gotImage) {
      if (gotImage) { try { localStorage.setItem(EMP_KEY, '1'); } catch (e) { /* ignorieren */ } }
      empGone = true; clearInterval(empTimer); empTimer = 0; if (empViz) { empViz.stop(); empViz = null; }
      if (emp) { const e = emp; const st = H.stage; st.classList.remove('stg-emp-on'); e.classList.add('out'); setTimeout(() => { e.hidden = true; e.remove(); }, 200); }
      kick();   /* Ebenenleiste: nicht mehr "Noch kein Bild" */
      try { document.dispatchEvent(new CustomEvent('dotlab:empty-changed')); } catch (e) { /* ignorieren */ }   /* Stufe 14 R1 (B1-20): Kartenstapel nach dem Leerzustand wieder nach dem gemerkten Zustand aufklappen */
    }
    function empSync() { if (empGone) return; if (!empWanted()) empClose(true); }
    function empBuild() {
      const h = H.h;
      const open = H.btn(tr('Bild öffnen'), () => { const f = document.getElementById('file'); if (f) f.click(); }, 'primary', tr('Bild oder Video öffnen (Strg+O)'));
      const ex = H.btn(tr('Beispielbild'), () => empClose(), '', tr('Mit dem Beispielbild weiterarbeiten'));
      const lib = H.btn(tr('Stil-Bibliothek'), () => { const b = document.getElementById('btnLib'); if (b) b.click(); }, '', tr('Looks und Rezepte ansehen'));
      const mkb = window.DotMakeSrc && window.DotMakers && DotMakers.list().length ? H.btn(tr('Von Grund auf'), () => DotMakeSrc.openDialog(), '', tr('Bild selbst erzeugen: Punktfeld, Strauß, Muster und mehr')) : null;
      /* Stufe 13 U3: ein Leitmotiv traegt die Flaeche (der wachsende Strauss mit Zaehler, emptyviz.js), darunter genau eine Reihe fertiger Szenen */
      let sc = null;
      if (window.DotMakeScene && window.DotMakers && DotMakers.list().length) {
        sc = h('div', { class: 'se-scenes' });
        DotMakeScene.mountScenes(sc, { box: [72, 88], onPick: id => { DotMakeScene.apply(id); empClose(true); } });   /* Stufe 9 E */
      }
      emp = h('section', { class: 'stg-empty stage-ui', 'aria-label': tr('Leeres Blatt') },
        h('div', { class: 'se-in' },
          h('div', { class: 'se-main' },
            h('div', { class: 'se-text' },
              h('h2', { class: 'se-h' }, tr('Zieh ein'), h('br'), tr('Bild herein.')),
              h('div', { class: 'se-btns' }, open, ex, lib, mkb)),
            h('div', { class: 'se-fig' })),
          sc));
      empViz = window.DotEmptyViz ? DotEmptyViz.mount(emp.querySelector('.se-fig'), {}) : null;
      H.stage.append(emp); H.stage.classList.add('stg-emp-on');
      try { document.dispatchEvent(new CustomEvent('dotlab:empty-changed')); } catch (e) { /* ignorieren */ }   /* Stufe 14 R1 (B1-20): Kartenstapel zeigt im Leerzustand nur die Quelle offen */
      /* Hineinziehen: immer als Quelle (nicht als Objekt ueber dem Demo-Bild) und nie an die Dritteln der Vorschau gebunden */
      H.stage.addEventListener('drop', e => {
        if (!empActive()) return;
        const fs = Array.from((e.dataTransfer && e.dataTransfer.files) || []); if (!fs.length) return;
        e.preventDefault(); e.stopImmediatePropagation(); H.stage.classList.remove('over');
        empClose(true); H.importFiles(fs, 'src');
      }, true);
      document.addEventListener('keydown', e => {
        if (e.key !== 'Escape' || e.defaultPrevented || !empActive() || isTyping(e.target) || editorOpen() || document.body.classList.contains('lib-open')) return;
        empClose();
      });
      empTimer = setInterval(empSync, 400);
    }

    function init(hooks) {
      H = hooks; lbox = $q('#lbox');
      if (empWanted() && !empSeen()) empBuild();
      let pref = null; try { pref = localStorage.getItem('dotlab.stage.strip'); } catch (e) { /* ignore */ }
      collapsed = pref == null ? (window.matchMedia && matchMedia('(max-width: 860px)').matches) : pref === '0';
      document.body.classList.toggle('stg-collapsed', collapsed);
      guides = H.h('div', { class: 'stg-guides', 'aria-hidden': 'true' }, H.h('i', { hidden: true }), H.h('i', { hidden: true }));
      H.vp.append(guides);
      buildStrip(); bindTap(); renderStrip();
      const bl = $q('#btnLayers'); if (bl) { bl.addEventListener('click', () => toggle()); bl.setAttribute('aria-pressed', String(!collapsed)); }
      document.addEventListener('keydown', onKey); document.addEventListener('paste', paste);
      // bei schmaler Breite klappt die Leiste einmalig ein, wenn nichts gespeichert ist
    }
    Object.assign(API, {
      init, emptyActive: () => empActive(), demoSource: () => { try { const si = H && H.srcInfo(); return !!si && si.name === 'demo' && S().src.kind === 'image'; } catch (e) { return false; } }, refresh: kick, updateBox, down, move, up, hit: pt => hit(pt), selected, select: uid => { H.select(uid); selectCbs.forEach(f => f(uid)); },
      onSelect: f => { selectCbs.push(f); }, onDouble: f => { dblCbs.push(f); }, dblclick, drop, dragover, paste, pasteClipboard, toggle: () => toggle(), isCollapsed: () => collapsed,
      detach, setPlace, reorder, duplicate, remove, dropMenu, asBackground, addFiles, geomOf, alphaMask, closeMenu, notifySelect: uid => selectCbs.forEach(f => f(uid)),
      state: { get gesture() { return G; } }
    });
  })();

  root.DotStage = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : this);
