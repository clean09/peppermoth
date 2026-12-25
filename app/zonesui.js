'use strict';
/* DOT LAB - Stufe 8 Z1: Bedienung der Zonen (window.DotZonesUI). Logik und Rechnen stehen in zones.js und masks.js.
   - chip(ctx, owner, o): der "Wo?"-Chip an Stil, Effekten und Baukasten-Faechern (Liste: Ueberall, Motiv, Hintergrund, eigene Zonen, "+ Neue Zone").
     Darunter, wenn nicht "Ueberall": Umkehren, Weicher Rand, Staerke. Ueberfahren/Fokus eines Chips oder Eintrags laesst die Zone schimmern.
   - Karte "Zonen": Liste, Anlegen (Form, Verlauf, Helligkeit, Farbe, Aus Ausschnitt), Bearbeiten, Umbenennen, Duplizieren, Loeschen.
   - Direkt auf der Vorschau: Form/Verlauf ziehen, Griffe (Verschieben, Groesse, Drehen, Verlaufsenden), Pipette fuer die Farb-Zone.
   Alles liegt als DOM-Ebene ueber der Vorschau (nie im Export). Farben der Zonen nur ueber die Tokens --zn-c1 ... --zn-c6 (zonesui.css).
   Haken (init): siehe app.js "Stufe 8 Z1". Fuer Z2/B1: create(kind, opt), setPixels(id, data, w, h), addPixelZone(data, w, h, name), chip. */
(function (root) {
  /* i18n-done: KIND_HINT, Zonenarten und Datennamen bleiben Deutsch (Quelle), die Anzeige uebersetzt mit tr() */
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B3: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);
  /* Kontextschluessel: Deutsch gibt s zurueck, Englisch sucht 's{c}' (deutsches Wort mit zwei englischen Entsprechungen) */
  const CTX = '{c}', trc = s => tr(s + CTX, { c: '' });
  const Z = root.DotZones, M = root.DotMasks;
  let H = null, panelEl = null, ov = null, shC = null, svg = null, hv = null, cap = null, tip = null, lastR = null;
  const st = { sel: null, handles: false, mode: null, hover: null, drag: null, hkey: '', sig: '', shown: false };
  const NS = 'http://www.w3.org/2000/svg';
  const RAD = Math.PI / 180;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const zl = () => { const S = H.S(); if (!Array.isArray(S.zones)) S.zones = []; return S.zones; };
  const zone = id => Z.find(zl(), id);
  const rzone = id => Z.find(lastR && lastR.zones, id) || zone(id);   // aufgeloeste Werte (Keyframes) fuer die Anzeige
  const KIND_HINT = { shape: 'Form', grad: 'Verlauf', luma: 'Helligkeit', color: 'Farbe', mask: 'Ausschnitt' };

  /* ---------- Hilfen ---------- */
  function colorRGB(key) {   // Token -> [r, g, b]
    const th = document.documentElement.dataset.theme || '', ck = (colorRGB.c = colorRGB.c && colorRGB.th === th ? colorRGB.c : {}); colorRGB.th = th;
    if (ck[key]) return ck[key];
    const v = getComputedStyle(document.documentElement).getPropertyValue('--zn-' + key).trim() || '#2b4bff';
    const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d'); x.fillStyle = v; x.fillRect(0, 0, 1, 1);
    const d = x.getImageData(0, 0, 1, 1).data; return (ck[key] = [d[0], d[1], d[2]]);
  }
  const geom = () => { const r = H.ref(), s = H.srcSize(); return Z.placeGeom((lastR && lastR.frame) || H.frame(), r[0], r[1], s[0], s[1]); };
  function ptImg(e) {
    const r = H.vp.getBoundingClientRect();
    return Z.outToImg(geom(), (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  }
  const ptOut = e => { const r = H.vp.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  const sar = () => { const s = H.srcSize(); return s[0] / s[1]; };
  function setF(z, f, v) {   // Feld setzen (mit Grenzen); Keyframes/Modulation laufen ueber den Haken
    const r = Z.RANGE[f]; if (r) v = clamp(v, r[0], r[1]);
    H.onSet('zone#' + z.id + '.' + f, v);
  }
  const commit = () => H.commit();
  const fire = e => { if (e && e.o && e.o.changed) e.o.changed(); };

  /* ---------- Anlegen, Zuweisen, Loeschen ---------- */
  function assign(a, id) {   // a = { owner, o } : Verwendung auf die Zone setzen
    if (!a || !a.owner) return;
    M.setSrc(a.owner, id, false); fire(a);
  }
  function create(kind, opt, a) {
    const z = Z.add(zl(), kind, opt); if (!z) return null;
    if (a) assign(a, z.id);
    st.sel = z.id; st.handles = kind === 'shape' || kind === 'grad';
    H.invalidate(); return z;
  }
  async function fromCutout(a, start) {
    const prev = start ? H.subject() : null;
    const m = await H.cutMask(prev); if (!m) return null;
    const z = Z.add(zl(), 'mask'); Z.setPix(z, H.masks, m.data, m.w, m.h);
    if (a) assign(a, z.id);
    st.sel = z.id; st.handles = false; H.invalidate(); commit(); renderPanel(); H.refresh(); return z;
  }
  // fuer Z2: fertige Pixel-Zone anlegen / Pixel einer Zone ersetzen
  function addPixelZone(data, w, h, name, a) {
    const z = Z.add(zl(), 'mask', name ? { name } : null); if (!Z.setPix(z, H.masks, data, w, h)) { zl().pop(); return null; }
    if (a) assign(a, z.id); st.sel = z.id; H.invalidate(); commit(); renderPanel(); return z;
  }
  // Z2: leere Pixel-Zone ohne Verlaufseintrag (der erste Strich gehoert zum selben Schritt)
  function newPixelZone(w, h, name) {
    const zs = zl(); let n = 1; while (zs.some(q => q.name === 'Gemalt ' + n)) n++;
    const z = Z.add(zs, 'mask', { name: name || 'Gemalt ' + n }); if (!Z.setPix(z, H.masks, new Uint8Array(w * h), w, h)) { zs.pop(); return null; }
    st.sel = z.id; st.handles = false; return z;
  }
  function setPixels(id, data, w, h) { const z = zone(id); if (!z || z.kind !== 'mask') return false; const ok = !!Z.setPix(z, H.masks, data, w, h); if (ok) { H.invalidate(); commit(); renderPanel(); } return ok; }
  function removeZone(id) {
    const z = zone(id); if (!z) return;
    const n = Z.remove(H.S(), id); if (st.sel === id) { st.sel = null; st.handles = false; }
    H.invalidate(); commit(); renderPanel(); H.refresh();
    H.toast(n ? tr(n === 1 ? 'Zone „{name}“ gelöscht – {n} Verwendung wirkt wieder überall. Rückgängig holt sie zurück.' : 'Zone „{name}“ gelöscht – {n} Verwendungen wirken wieder überall. Rückgängig holt sie zurück.', { name: z.name, n }) : tr('Zone „{name}“ gelöscht. Rückgängig holt sie zurück.', { name: z.name }));
  }
  function select(id, handles) { st.sel = id; st.handles = handles != null ? handles : (!!zone(id) && ['shape', 'grad'].includes(zone(id).kind)); st.hkey = ''; renderPanel(); update(); }
  // "Neu" vom Chip: Art waehlen, Zeichnen auf der Vorschau beginnen
  function startNew(kind, a) {
    if (kind === 'mask') { fromCutout(a, false); return; }
    if (kind === 'shape' || kind === 'grad') { beginDraw(kind, a); return; }
    const z = create(kind, null, a); if (!z) return;
    commit(); renderPanel(); H.refresh();
    if (kind === 'color') beginPipette(z.id, false);
  }
  function openNew() {
    const dl = root.DotLab; if (dl && dl.showTab) dl.showTab('zones');
    setTimeout(() => { const b = panelEl && panelEl.querySelector('.zn-add button'); if (b) b.focus(); }, 80);
  }

  /* ---------- Vorschau-Ebene: Schimmer, Griffe, Zeichnen ---------- */
  function ensureOv() {
    if (ov) return;
    const h = H.h;
    shC = h('canvas', { class: 'zov-sh', 'aria-hidden': 'true' });
    svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'zov-svg'); svg.setAttribute('viewBox', '0 0 1 1'); svg.setAttribute('preserveAspectRatio', 'none');
    hv = h('div', { class: 'zov-hv' });
    cap = h('div', { class: 'zov-cap', hidden: '' });
    ov = h('div', { class: 'zov stage-ui', 'aria-hidden': 'true' }, shC, svg, hv, cap);
    H.vp.append(ov);
    tip = h('div', { class: 'zov-tip stage-ui', role: 'status', hidden: '' });
    const tx = h('span'), bx = H.btn(tr('Abbrechen'), () => cancelMode(), 'small');
    tip.append(tx, bx); tip._tx = tx; H.stage.append(tip);
    cap.addEventListener('pointerdown', capDown);
    addEventListener('keydown', ev => {
      if (ev.key !== 'Escape' || /^(INPUT|TEXTAREA|SELECT)$/.test((ev.target || {}).tagName || '') || (ev.target && ev.target.closest && ev.target.closest('.zn-chip-wrap'))) return;
      if (st.mode) { cancelMode(); ev.stopPropagation(); } else if (st.handles) { st.handles = false; st.hkey = ''; update(); renderPanel(); }
    }, true);
  }
  function setTip(txt) { ensureOv(); tip.hidden = !txt; if (txt) tip._tx.textContent = txt; }
  function cancelMode() { if (!st.mode) return; const m = st.mode; st.mode = null; if (cap) cap.hidden = true; setTip(''); if (m.type === 'draw' && m.created) { /* Zone bleibt */ } update(); }

  /* Schimmer: Zone in ihrer Farbe ueber der Vorschau (nur Vorschau). spec = { src, inv, soft } oder null */
  function shimmer(spec, on) { st.hover = on && spec ? spec : null; update(); }
  /* Stufe 14 C3 (B1-13): nach der Wahl die Zone kurz (0,8 s) im Bild zeigen; mit "weniger Bewegung" steht der Umriss still (CSS) */
  let prevT = 0;
  function preview(sp) { clearTimeout(prevT); if (!sp) return; shimmer(sp, true); prevT = setTimeout(() => shimmer(null, false), 800); }
  function shimmerSpec() {
    if (st.hover) return { spec: st.hover, pulse: true };
    if (st.sel && !st.mode && zone(st.sel) && panelOpenish()) return { spec: { src: st.sel, inv: false, soft: 0 }, pulse: false };
    return null;
  }
  const panelOpenish = () => !!(panelEl && panelEl.isConnected && panelEl.closest('.scard') && panelEl.closest('.scard').dataset.open === 'true');
  function paintShimmer() {
    const s = shimmerSpec();
    if (!s) { if (shC) { shC.classList.remove('on', 'pulse'); } st.sig = ''; return; }
    ensureOv();
    const r = H.ref(), cw = 256, ch = Math.max(8, Math.round(256 * r[1] / r[0])), z = s.spec.src === 'subject' ? null : rzone(s.spec.src);
    const pm = z && z.kind === 'mask' ? H.masks.get(Z.pixKey(z)) : null;
    const sig = JSON.stringify([s.spec, z, r, (lastR && lastR.frame) || null, H.isVideo() ? (performance.now() / 300) | 0 : 0, lastR ? lastR.srcLum : 0, pm ? pm.ver : 0]);
    shC.classList.toggle('pulse', s.pulse && !s.spec.flat && !H.reduceMotion()); shC.classList.add('on');
    if (sig === st.sig) return; st.sig = sig;
    const mc = H.previewMask(s.spec, cw, ch);
    if (!mc) { shC.classList.remove('on'); return; }
    const src = mc.getContext('2d').getImageData(0, 0, cw, ch).data;
    shC.width = cw; shC.height = ch;
    const x = shC.getContext('2d'), out = x.createImageData(cw, ch), d = out.data, col = colorRGB(z ? z.color : 'sub');
    const m = i => (s.spec.inv ? 255 - src[i * 4] : src[i * 4]);
    for (let y = 0; y < ch; y++) for (let xx = 0; xx < cw; xx++) {
      const i = y * cw + xx, v = m(i); let a = v * 0.5;
      const edge = (xx > 0 && (m(i - 1) >= 128) !== (v >= 128)) || (y > 0 && (m(i - cw) >= 128) !== (v >= 128));
      if (edge) a = 255;
      d[i * 4] = col[0]; d[i * 4 + 1] = col[1]; d[i * 4 + 2] = col[2]; d[i * 4 + 3] = a;
    }
    x.putImageData(out, 0, 0);
  }

  /* Griffe */
  const sv = (tag, cls) => { const e = document.createElementNS(NS, tag); if (cls) e.setAttribute('class', cls); return e; };
  function handleKey(z) { return z && st.handles && !st.mode ? [z.id, z.kind, z.form].join('|') : ''; }
  function buildHandles(z) {
    ensureOv(); hv.textContent = ''; svg.textContent = ''; st.hs = {};
    if (!z) return;
    ov.style.setProperty('--zc', 'var(--zn-' + z.color + ')');
    const add = (name, cls, hint) => {
      hint = tr(hint);
      const e = H.h('button', { type: 'button', class: 'zov-h ' + cls, 'data-h': name, 'aria-label': hint, title: hint, tabindex: '-1' });
      e.addEventListener('pointerdown', ev => hDown(ev, name)); hv.append(e); st.hs[name] = e; return e;
    };
    const hit = (name, el) => { el.setAttribute('data-h', name); el.addEventListener('pointerdown', ev => hDown(ev, name)); svg.append(el); st.hs[name] = el; return el; };
    if (z.kind === 'shape') {
      hit('move', sv('polygon', 'zov-body'));
      ['nw', 'ne', 'se', 'sw'].forEach(n => add(n, 'c', 'Größe ziehen (Umschalt: Verhältnis halten)'));
      ['n', 'e', 's', 'w'].forEach(n => add(n, 'e', 'Breite oder Höhe ziehen'));
      const r = add('rot', 'rot', 'Drehen (Umschalt rastet ein)'); r.append(H.h('i'));
    } else if (z.kind === 'grad') {
      if (z.form === 'radial') {
        hit('move', sv('polygon', 'zov-ring zov-in')); hit('move', sv('polygon', 'zov-ring zov-out'));
        add('c', 'p', 'Mitte verschieben'); add('r0', 'e', 'Innenradius ziehen'); add('r1', 'e', 'Außenradius ziehen');
      } else {
        hit('move', sv('line', 'zov-line')); const l2 = sv('line', 'zov-hitline'); hit('move', l2);
        add('p0', 'p a', 'Anfang des Verlaufs ziehen'); add('p1', 'p b', 'Ende des Verlaufs ziehen');
      }
    }
  }
  function place(el, pt) { el.style.left = (pt[0] * 100) + '%'; el.style.top = (pt[1] * 100) + '%'; }
  const poly = (el, pts) => el.setAttribute('points', pts.map(p => p[0].toFixed(5) + ',' + p[1].toFixed(5)).join(' '));
  function updateHandles() {
    const z0 = zone(st.sel), key = handleKey(z0);
    if (key !== st.hkey) { st.hkey = key; buildHandles(key ? z0 : null); }
    if (!key) { if (hv) hv.hidden = true; return; }
    hv.hidden = false;
    const z = rzone(st.sel), g = geom(), sa = g.sa, o = (ix, iy) => Z.imgToOut(g, ix, iy);
    if (z.kind === 'shape') {
      const c = Math.cos(z.rot * RAD), s = Math.sin(z.rot * RAD), hx = z.w * sa / 2, hy = z.h / 2;
      const P = (lx, ly) => o(z.x + (c * lx - s * ly) / sa, z.y + (s * lx + c * ly));
      const pts = [];
      if (z.form === 'rect') [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]].forEach(q => pts.push(P(q[0], q[1])));
      else for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2; pts.push(P(Math.cos(a) * hx, Math.sin(a) * hy)); }
      poly(st.hs.move, pts);
      place(st.hs.nw, P(-hx, -hy)); place(st.hs.ne, P(hx, -hy)); place(st.hs.se, P(hx, hy)); place(st.hs.sw, P(-hx, hy));
      place(st.hs.n, P(0, -hy)); place(st.hs.e, P(hx, 0)); place(st.hs.s, P(0, hy)); place(st.hs.w, P(-hx, 0));
      place(st.hs.rot, P(0, -hy));
      const a = P(0, -hy), b = P(0, 0), r = H.ref(); st.hs.rot.style.setProperty('--ang', (Math.atan2((a[0] - b[0]) * r[0], -(a[1] - b[1]) * r[1]) / RAD) + 'deg');
    } else if (z.kind === 'grad') {
      if (z.form === 'radial') {
        const ring = r => { const pts = []; for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2; pts.push(o(z.cx + Math.cos(a) * r / sa, z.cy + Math.sin(a) * r)); } return pts; };
        const rings = svg.querySelectorAll('.zov-ring'); poly(rings[0], ring(z.r0)); poly(rings[1], ring(z.r1));
        place(st.hs.c, o(z.cx, z.cy)); place(st.hs.r0, o(z.cx + z.r0 / sa, z.cy)); place(st.hs.r1, o(z.cx + z.r1 / sa, z.cy));
      } else {
        const a = o(z.x0, z.y0), b = o(z.x1, z.y1);
        svg.querySelectorAll('line').forEach(l => { l.setAttribute('x1', a[0]); l.setAttribute('y1', a[1]); l.setAttribute('x2', b[0]); l.setAttribute('y2', b[1]); });
        place(st.hs.p0, a); place(st.hs.p1, b);
      }
    }
  }
  function hDown(ev, name) {
    if (ev.button != null && ev.button !== 0) return;
    ev.stopPropagation(); ev.preventDefault();
    const z = rzone(st.sel); if (!z) return;
    const p0 = ptImg(ev), sa = sar(), el = ev.currentTarget;
    st.drag = { h: name, id: z.id, z0: Object.assign({}, z), p0, sa, a0: Math.atan2(p0[1] - z.y, (p0[0] - z.x) * sa) };
    try { el.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
    el.addEventListener('pointermove', hMove); el.addEventListener('pointerup', hUp); el.addEventListener('pointercancel', hUp);
    document.body.classList.add('zov-drag');
  }
  function hMove(ev) { if (st.drag) applyDrag(ev); }
  function hUp(ev) {
    const el = ev.currentTarget; el.removeEventListener('pointermove', hMove); el.removeEventListener('pointerup', hUp); el.removeEventListener('pointercancel', hUp);
    document.body.classList.remove('zov-drag');
    if (st.drag) { st.drag = null; commit(); renderPanel(); }
  }
  function applyDrag(ev) {
    const d = st.drag, z = zone(d.id); if (!z) return;
    const p = ptImg(ev), sa = d.sa, z0 = d.z0, dx = p[0] - d.p0[0], dy = p[1] - d.p0[1];
    if (z.kind === 'shape') {
      if (d.h === 'move') { setF(z, 'x', z0.x + dx); setF(z, 'y', z0.y + dy); }
      else if (d.h === 'rot') {
        let r = z0.rot + (Math.atan2(p[1] - z0.y, (p[0] - z0.x) * sa) - d.a0) / RAD; r = ((r + 540) % 360) - 180; if (ev.shiftKey) r = Math.round(r / 15) * 15; setF(z, 'rot', r);
      } else {
        const c = Math.cos(z0.rot * RAD), s = Math.sin(z0.rot * RAD), ex = (p[0] - z0.x) * sa, ey = p[1] - z0.y, lx = c * ex + s * ey, ly = -s * ex + c * ey;
        if (d.h.length === 2) {
          if (ev.shiftKey) { const k = Math.max(Math.abs(lx) / (z0.w * sa / 2), Math.abs(ly) / (z0.h / 2)); setF(z, 'w', z0.w * k); setF(z, 'h', z0.h * k); }
          else { setF(z, 'w', 2 * Math.abs(lx) / sa); setF(z, 'h', 2 * Math.abs(ly)); }
        } else if (d.h === 'e' || d.h === 'w') setF(z, 'w', 2 * Math.abs(lx) / sa); else setF(z, 'h', 2 * Math.abs(ly));
      }
    } else if (z.kind === 'grad') {
      if (z.form === 'radial') {
        if (d.h === 'move' || d.h === 'c') { if (d.h === 'c') { setF(z, 'cx', p[0]); setF(z, 'cy', p[1]); } else { setF(z, 'cx', z0.cx + dx); setF(z, 'cy', z0.cy + dy); } }
        else { const r = Math.hypot((p[0] - z0.cx) * sa, p[1] - z0.cy); if (d.h === 'r0') setF(z, 'r0', Math.min(r, z0.r1 - 0.01)); else setF(z, 'r1', Math.max(r, z0.r0 + 0.01)); }
      } else if (d.h === 'p0') { setF(z, 'x0', p[0]); setF(z, 'y0', p[1]); }
      else if (d.h === 'p1') { setF(z, 'x1', p[0]); setF(z, 'y1', p[1]); }
      else { setF(z, 'x0', z0.x0 + dx); setF(z, 'y0', z0.y0 + dy); setF(z, 'x1', z0.x1 + dx); setF(z, 'y1', z0.y1 + dy); }
    }
    H.redraw(); update();
  }

  /* Zeichnen / Pipette: eine durchsichtige Flaeche ueber der Vorschau faengt den Zug auf */
  function beginDraw(kind, a) {
    ensureOv(); cancelMode(); st.handles = false; st.hkey = ''; hv.hidden = true;
    st.mode = { type: 'draw', kind, a }; cap.hidden = false; cap.dataset.cur = 'draw';
    setTip(kind === 'shape' ? tr('Auf der Vorschau ziehen: Form aufziehen (Umschalt: Kreis oder Quadrat)') : tr('Auf der Vorschau ziehen: Richtung des Verlaufs'));
    H.toast(kind === 'shape' ? tr('Auf der Vorschau ziehen, um die Form aufzuziehen') : tr('Auf der Vorschau ziehen: von „aus“ nach „an“'));
  }
  function beginPipette(id, add) {
    ensureOv(); cancelMode(); st.handles = false; st.hkey = ''; hv.hidden = true;
    st.mode = { type: 'pipette', id, add: !!add }; cap.hidden = false; cap.dataset.cur = 'pipette';
    setTip(tr(add ? 'Auf eine Farbe im Bild klicken' : 'Auf eine Farbe im Bild klicken (Umschalt: weitere Farbe dazu)'));
  }
  function capDown(ev) {
    if (!st.mode || (ev.button != null && ev.button !== 0)) return;
    ev.stopPropagation(); ev.preventDefault();
    const m = st.mode;
    if (m.type === 'pipette') {
      const f = ptOut(ev), hx = H.sample(f[0], f[1]), z = zone(m.id);
      if (hx && z) {
        const cols = m.add || ev.shiftKey ? z.cols.concat([hx]).slice(-Z.COLS_MAX) : [hx];
        z.cols = cols; H.invalidate(); commit();
      }
      const keepOn = ev.shiftKey; if (!keepOn) { st.mode = null; cap.hidden = true; setTip(''); } renderPanel(); update(); return;
    }
    const p0 = ptImg(ev), sa = sar();
    const z = m.created = create(m.kind, m.kind === 'shape' ? { x: p0[0], y: p0[1], w: 0.02, h: 0.02, soft: 0.1 } : { x0: p0[0], y0: p0[1], x1: p0[0], y1: p0[1] }, m.a);
    if (!z) return;
    st.handles = false;
    const el = cap; try { el.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
    const mv = e2 => {
      const p = ptImg(e2);
      if (m.kind === 'shape') {
        let w = Math.abs(p[0] - p0[0]), h = Math.abs(p[1] - p0[1]), cx = (p[0] + p0[0]) / 2, cy = (p[1] + p0[1]) / 2;
        if (e2.shiftKey) { const s = Math.max(w * sa, h); w = s / sa; h = s; cx = p0[0] + Math.sign(p[0] - p0[0] || 1) * w / 2; cy = p0[1] + Math.sign(p[1] - p0[1] || 1) * h / 2; }
        if (e2.altKey) { w = Math.abs(p[0] - p0[0]) * 2; h = Math.abs(p[1] - p0[1]) * 2; cx = p0[0]; cy = p0[1]; }
        z.x = clamp(cx, -0.5, 1.5); z.y = clamp(cy, -0.5, 1.5); z.w = clamp(w, 0.02, 2); z.h = clamp(h, 0.02, 2);
      } else { z.x1 = p[0]; z.y1 = p[1]; }
      H.invalidate(); H.redraw();
    };
    const up = () => {
      el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
      const tiny = m.kind === 'shape' ? z.w < 0.04 && z.h < 0.04 : Math.hypot((z.x1 - z.x0) * sa, z.y1 - z.y0) < 0.04;
      if (tiny) { if (m.kind === 'shape') Object.assign(z, { x: p0[0], y: p0[1], w: 0.35 / sa, h: 0.35 }); else Object.assign(z, { x0: p0[0], y0: clamp(p0[1] - 0.25, -0.5, 1.5), x1: p0[0], y1: clamp(p0[1] + 0.25, -0.5, 1.5) }); }
      st.mode = null; cap.hidden = true; setTip(''); st.handles = true; st.hkey = '';
      H.invalidate(); commit(); renderPanel(); H.refresh(); update();
    };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  }

  function update() {
    if (!ov && !st.hover && !(st.sel && zone(st.sel))) return;
    if (!ov) ensureOv();
    if (st.sel && !zone(st.sel)) { st.sel = null; st.handles = false; }
    updateHandles(); paintShimmer();
  }
  function tick(R) { lastR = R; if (ov || st.hover || st.sel) update(); }

  /* ---------- Chip "Wo?" ---------- */
  let chipN = 0;
  function chip(ctx, owner, o) {
    if (window.DotObjEdit && DotObjEdit.zonesOff()) return H.h('span', { class: 'zn-chip-wrap zn-off', hidden: '' });   // B2: Zonen des Projekts passen nur zu einem Objekt am Bild
    const h = H.h; o = o || {};
    const L = Z.labelOf(owner.mask, zl()), mine = { owner, o };
    const id = 'zc' + (chipN++), kitMode = !!o.kit;
    const wrap = h('div', { class: 'zn-chip-wrap' });
    const z = L.zone, dot = h('i', { class: 'zn-dot', 'data-c': z ? z.color : L.kind === 'all' ? 'all' : 'sub', 'aria-hidden': 'true' });
    const b = h('button', { type: 'button', class: 'zn-chip' + (L.kind === 'all' ? '' : ' on'), id, 'aria-haspopup': 'listbox', 'aria-expanded': 'false', title: tr('Wirkt auf: überall, nur das Motiv, nur der Hintergrund oder eine eigene Zone') },
      h('span', { class: 'zn-q', text: tr('Wirkt auf') }), dot, h('span', { class: 'zn-v', text: L.text }), h('i', { class: 'zn-chev', 'aria-hidden': 'true' }));
    const m = M.normalize(owner.mask), spec = () => { const mm = M.normalize(owner.mask); return mm ? { src: mm.src, inv: mm.inv, soft: mm.soft } : null; };
    let list = null;
    const close = (focus) => { if (!list) return; list.remove(); list = null; b.setAttribute('aria-expanded', 'false'); document.removeEventListener('pointerdown', outside, true); shimmer(null, false); if (focus) b.focus(); };
    const outside = ev => { if (list && !wrap.contains(ev.target)) close(false); };
    const pick = (src, inv) => {
      if (src === 'all') delete owner.mask; else M.setSrc(owner, src, inv);
      close(false); fire(mine); commit(); if (o.rebuild) o.rebuild();
      preview(owner.mask ? spec() : null);
    };
    const item = (label, c, sel, fn, sp, kind) => {
      const it = h('button', { type: 'button', role: 'option', class: 'zn-it' + (sel ? ' on' : ''), 'aria-selected': String(!!sel) }, h('i', { class: 'zn-dot', 'data-c': c, 'aria-hidden': 'true' }), h('span', { text: label }), kind ? h('small', { text: kind }) : null);
      it.addEventListener('click', fn);
      if (sp) { const on = () => shimmer(sp, true), off = () => shimmer(null, false); it.addEventListener('pointerenter', ev => { if (ev.pointerType !== 'touch') on(); }); it.addEventListener('pointerleave', off); it.addEventListener('focus', on); it.addEventListener('blur', off); }
      return it;
    };
    const open = () => {
      if (list) { close(true); return; }
      const cur = M.normalize(owner.mask), zs = zl(), hasSub = o.has ? o.has() : H.hasSubject();
      /* Stufe 14 D2A (B2-07): ohne Freistellung steht "erst freistellen" dabei, und die Wahl startet das Freistellen */
      const pickSub = inv => { pick('subject', inv); if (!hasSub) (o.cut || H.openCutout)(); };
      list = h('div', { class: 'zn-pop', role: 'listbox', 'aria-label': tr('Wirkt auf') });
      list.append(item(tr('Überall'), 'all', !cur, () => pick('all'), null),
        item(tr('Motiv'), 'sub', !!cur && cur.src === 'subject' && !cur.inv, () => pickSub(false), { src: 'subject', inv: false, soft: 0 }, hasSub ? '' : tr('erst freistellen')),
        item(tr('Hintergrund'), 'sub', !!cur && cur.src === 'subject' && cur.inv, () => pickSub(true), { src: 'subject', inv: true, soft: 0 }, hasSub ? '' : tr('erst freistellen')));
      zs.forEach(q => list.append(item(q.name, q.color, !!cur && cur.src === q.id, () => pick(q.id, false), { src: q.id, inv: false, soft: 0 }, tr(KIND_HINT[q.kind]))));
      const nz = h('div', { class: 'zn-new', hidden: '' });
      const addB = h('button', { type: 'button', class: 'zn-it zn-plus', 'aria-expanded': 'false' }, h('span', { text: tr('+ Neue Zone …') }));
      addB.addEventListener('click', () => { nz.hidden = !nz.hidden; addB.setAttribute('aria-expanded', String(!nz.hidden)); });
      [['shape', 'Form'], ['grad', 'Verlauf'], ['luma', 'Helligkeit'], ['color', 'Farbe'], ['mask', 'Aus Ausschnitt']].forEach(k => {
        const kb = h('button', { type: 'button', class: 'zn-it zn-k', text: tr(k[1]) });
        kb.addEventListener('click', () => { close(false); startNew(k[0], mine); if (o.rebuild && k[0] !== 'mask') o.rebuild(); });
        nz.append(kb);
      });
      list.append(addB, nz); wrap.insertBefore(list, wrap.children[1] || null);
      b.setAttribute('aria-expanded', 'true'); document.addEventListener('pointerdown', outside, true);
      const first = list.querySelector('.zn-it.on') || list.querySelector('.zn-it'); if (first && !H.coarse) first.focus({ preventScroll: true });
      const s0 = spec(); if (s0) shimmer(s0, true);
    };
    b.addEventListener('click', open);
    b.addEventListener('pointerenter', ev => { if (ev.pointerType !== 'touch' && !list) { const s0 = spec(); if (s0) shimmer(s0, true); } });
    b.addEventListener('pointerleave', () => { if (!list) shimmer(null, false); });
    b.addEventListener('focus', () => { if (!list) { const s0 = spec(); if (s0) shimmer(s0, true); } });
    b.addEventListener('blur', () => { if (!list) shimmer(null, false); });
    wrap.addEventListener('keydown', ev => {
      if (ev.key === 'Escape' && list) { ev.preventDefault(); ev.stopPropagation(); close(true); return; }
      if (list && (ev.key === 'ArrowDown' || ev.key === 'ArrowUp')) {
        ev.preventDefault(); const its = Array.from(list.querySelectorAll('.zn-it')).filter(x => !x.closest('[hidden]')), i = its.indexOf(document.activeElement);
        its[clamp((i < 0 ? 0 : i) + (ev.key === 'ArrowDown' ? 1 : -1), 0, its.length - 1)].focus();
      }
    });
    wrap.append(b);
    if (m) {   // Umkehren, weicher Rand, Staerke
      const row = h('div', { class: 'zn-opts' });
      const iid = id + 'i', inv = h('input', { type: 'checkbox', id: iid, role: 'switch', checked: m.inv });
      inv.addEventListener('change', () => { M.setInv(owner, inv.checked); fire(mine); commit(); if (o.rebuild) o.rebuild(); });
      row.append(h('div', { class: 'row inline tog' }, h('label', { for: iid, text: trc('Umkehren') }), inv));
      const rng = (key, label, min, max, step, val, fmt, set) => {
        label = tr(label);
        const sid = id + key, inp = h('input', { type: 'range', id: sid, min, max, step, value: val, 'aria-label': label }), outp = h('output', { for: sid }), track = h('div', { class: 'sl' }, inp);
        const show = v => { outp.textContent = fmt(v); track.style.setProperty('--pf', (v - min) / (max - min)); }; show(val);
        inp.addEventListener('input', () => { const v = +inp.value; show(v); set(v); fire(mine); });
        inp.addEventListener('change', () => commit());
        if (window.DotNum) { DotNum.attach(outp, inp, { scale: key === 't' ? 100 : 1, end: () => commit() }); DotNum.keys(inp); }
        row.append(h('div', { class: 'row sld' }, h('label', { for: sid, text: label }), outp, track));
      };
      rng('s', 'Weicher Rand', 0, M.SOFT_MAX, 1, m.soft, v => v + ' px', v => M.setSoft(owner, v));
      rng('t', 'Stärke', 0, 1, 0.01, m.str == null ? 1 : m.str, v => Math.round(v * 100) + ' %', v => M.setStr(owner, v));
      wrap.append(row);
      const has = o.has ? o.has() : H.hasSubject();
      if (m.src === 'subject' && !has) {
        wrap.append(h('p', { class: 'hint maskhint', role: 'status', text: tr('Erst freistellen: Ohne Maske wirkt „{modus}“ wie „{alles}“.', { modus: tr(m.inv ? 'Hintergrund' : 'Motiv'), alles: tr('Überall') }) }),
          h('div', { class: 'btns' }, H.btn(tr('Motiv freistellen'), o.cut || H.openCutout, 'small primary', tr('Maske aus dem Freistellen holen (Zauberstab, Lasso, Pinsel)'))));
      } else if (m.src !== 'subject') {
        const zz = zone(m.src); if (!zz) wrap.append(h('p', { class: 'hint maskhint', role: 'status', text: tr('Diese Zone gibt es nicht mehr: es wirkt überall.') }));
        else if (zz.kind === 'mask' && !H.masks.has(Z.pixKey(zz))) wrap.append(h('p', { class: 'hint maskhint', role: 'status', text: tr('Diese Zone hat noch keine Pixel: es wirkt überall. In der Karte „Zonen“ den Ausschnitt anlegen.') }));
      }
    }
    return wrap;
  }

  /* ---------- Karte "Zonen" ---------- */
  function mount(p) { panelEl = p; renderPanel(); }
  function renderPanel() {
    if (!panelEl || !H) return;
    const h = H.h, p = panelEl, zs = zl(); p.textContent = '';
    const root0 = h('div', { class: 'zn' });
    root0.append(h('p', { class: 'hint', text: tr('Eine Zone sagt, wo etwas wirkt. Anlegen, dann beim Stil oder Effekt unter „Wirkt auf“ wählen.') }));
    const add = h('div', { class: 'zn-add', role: 'group', 'aria-label': tr('Zone anlegen') });
    [['shape', 'Form', 'Rechteck oder Ellipse auf der Vorschau aufziehen'], ['grad', 'Verlauf', 'Verlauf auf der Vorschau ziehen'], ['luma', 'Helligkeit', 'Lichter, Mitten oder Schatten'], ['color', 'Farbe', 'Farbe mit der Pipette aus dem Bild nehmen'], ['mask', 'Aus Ausschnitt', 'Bereich mit den Ausschneide-Werkzeugen festlegen']].forEach(k => {
      add.append(H.btn(tr(k[1]), () => startNew(k[0], null), 'small', tr(k[2])));
    });
    root0.append(add);
    const ZP = root.DotZonePaint;
    if (ZP) root0.append(h('div', { class: 'zn-add zn-paint', role: 'group', 'aria-label': tr('Malen und Trennen') },
      H.btn(tr('Zone malen'), () => ZP.open(), 'small primary', tr('Direkt auf der Vorschau malen (Z)')), H.btn(tr('Motiv und Hintergrund trennen'), () => ZP.split(), 'small', tr('Aus dem Freigestellten zwei Objekte machen, jedes mit eigenem Stil'))));
    if (!zs.length) root0.append(h('p', { class: 'hint zn-none', text: tr('Noch keine Zonen. „Form“ zum Beispiel zieht ihr auf der Vorschau auf.') }));
    const list = h('div', { class: 'zn-list', role: 'list', 'aria-label': tr('Zonen') });
    zs.forEach(z => {
      const on = st.sel === z.id;
      const main = h('button', { type: 'button', class: 'zn-main', 'aria-pressed': String(on), title: tr('Zone bearbeiten') }, h('i', { class: 'zn-dot', 'data-c': z.color, 'aria-hidden': 'true' }), h('span', { class: 'zn-nm', text: z.name }), h('small', { text: tr(KIND_HINT[z.kind]) }));
      main.addEventListener('click', () => select(on ? null : z.id));
      const row = h('div', { class: 'zn-row' + (on ? ' on' : ''), role: 'listitem', 'data-id': z.id }, main,
        H.ibtn('⧉', tr('Zone duplizieren'), () => { const n = Z.duplicate(zl(), z.id); if (n && n.kind === 'mask') { const m = H.masks.get(Z.pixKey(z)); if (m) Z.setPix(n, H.masks, new Uint8Array(m.data), m.w, m.h); } st.sel = n && n.id; H.invalidate(); commit(); renderPanel(); }),
        H.ibtn('×', tr('Zone löschen'), () => removeZone(z.id)));
      const on1 = () => shimmer({ src: z.id, inv: false, soft: 0 }, true), off1 = () => shimmer(null, false);
      row.addEventListener('pointerenter', ev => { if (ev.pointerType !== 'touch') on1(); }); row.addEventListener('pointerleave', off1); main.addEventListener('focus', on1); main.addEventListener('blur', off1);
      list.append(row);
    });
    root0.append(list);
    const sel = zone(st.sel); if (sel) root0.append(editor(sel));
    if (H.isVideo()) root0.append(h('p', { class: 'hint zn-vid', text: tr('Video: Helligkeit und Farbe laufen mit dem Bild mit. Form und Verlauf bewegen sich mit Keyframes. Gemalte Zonen wandern mit Rahmen, Zoom und Verschieben mit, stehen aber still im Video.') }));
    p.append(root0);
  }
  function editor(z) {
    const h = H.h, ed = h('div', { class: 'zn-ed', 'data-kind': z.kind }), P = f => 'zone#' + z.id + '.' + f, R = f => Z.RANGE[f];
    const sl = (f, label, def) => H.slider(ed, P(f), tr(label || R(f)[3]), R(f)[0], R(f)[1], R(f)[2], { def, fmt: v => (f === 'rot' ? Math.round(v) + '°' : Math.round(v * 100) + ' %') });
    const nid = 'zn-name-' + z.id, name = h('input', { type: 'text', id: nid, value: z.name, maxlength: Z.NAME_MAX, 'aria-label': tr('Name der Zone') });
    name.addEventListener('change', () => { const v = name.value.trim(); if (v) { z.name = v.slice(0, Z.NAME_MAX); H.invalidate(); commit(); renderPanel(); H.refresh(['fx', 'style']); } else name.value = z.name; });
    const sw = h('div', { class: 'zn-sw', role: 'radiogroup', 'aria-label': tr('Farbe der Zone') });
    Z.COLORS.forEach(c => { const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(z.color === c), 'aria-label': tr(Z.COLOR_NAME[c]), title: tr(Z.COLOR_NAME[c]), class: 'zn-swb' }, h('i', { class: 'zn-dot', 'data-c': c })); b.addEventListener('click', () => { z.color = c; H.invalidate(); commit(); renderPanel(); update(); }); sw.append(b); });
    ed.append(h('div', { class: 'row zn-nr' }, h('label', { for: nid, text: tr('Name') }), name), h('div', { class: 'row zn-cr' }, h('label', { text: tr('Farbe') }), sw));
    const seg = (opts, cur, fn, label) => {
      const wrap = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': tr(label) });
      opts.forEach(o => { const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(o[0] === cur), text: tr(o[1]) }); b.addEventListener('click', () => fn(o[0])); wrap.append(b); });
      ed.append(h('div', { class: 'row' }, h('label', { text: tr(label) }), wrap));
    };
    if (z.kind === 'shape') {
      seg([['ellipse', 'Ellipse'], ['rect', 'Rechteck']], z.form, v => { z.form = v; st.hkey = ''; H.invalidate(); commit(); renderPanel(); update(); }, 'Form');
      sl('x', null, 0.5); sl('y', null, 0.5); sl('w', null, 0.4); sl('h', null, 0.4); sl('rot', null, 0); sl('soft', 'Weiche Kante', 0.15);
      ed.append(h('p', { class: 'hint', text: tr('Auf der Vorschau: Form ziehen, Punkte ziehen für die Größe, oberer Punkt dreht.') }));
    } else if (z.kind === 'grad') {
      seg([['linear', 'Linear'], ['radial', 'Rund']], z.form, v => { z.form = v; st.hkey = ''; H.invalidate(); commit(); renderPanel(); update(); }, 'Art');
      if (z.form === 'radial') { sl('cx', null, 0.5); sl('cy', null, 0.5); sl('r0', null, 0.15); sl('r1', null, 0.5); }
      else { sl('x0', null, 0.5); sl('y0', null, 0.25); sl('x1', null, 0.5); sl('y1', null, 0.75); }
      ed.append(h('p', { class: 'hint', text: z.form === 'radial' ? tr('Innen wirkt es voll, außen gar nicht. Punkte auf der Vorschau ziehen.') : tr('Am Anfang wirkt es nicht, am Ende voll. Beide Enden auf der Vorschau ziehen.') }));
    } else if (z.kind === 'luma') {
      const cur = Z.LUMA_PRESETS.find(q => Math.abs(q[2] - z.lo) < 0.01 && Math.abs(q[3] - z.hi) < 0.01);
      seg(Z.LUMA_PRESETS.map(q => [q[0], q[0] === 'lo' ? trc(q[1]) : q[1]]), cur ? cur[0] : '', v => { const q = Z.LUMA_PRESETS.find(x => x[0] === v); setF(z, 'lo', q[2]); setF(z, 'hi', q[3]); commit(); renderPanel(); }, 'Bereich');
      sl('lo', null, 0.66); sl('hi', null, 1); sl('soft', 'Weiche Kante', 0.08);
    } else if (z.kind === 'color') {
      const cr = h('div', { class: 'zn-cols' });
      z.cols.forEach((c, i) => { const b = h('button', { type: 'button', class: 'zn-col', 'aria-label': tr('Farbe {n} entfernen: {hex}', { n: i + 1, hex: c.toUpperCase() }), title: tr('{hex} – Klick entfernt', { hex: c.toUpperCase() }), disabled: z.cols.length < 2 ? '' : null, style: 'background:' + c }); b.addEventListener('click', () => { z.cols.splice(i, 1); H.invalidate(); commit(); renderPanel(); }); cr.append(b); });
      ed.append(h('div', { class: 'row' }, h('label', { text: tr('Farben') }), cr));
      ed.append(h('div', { class: 'btns' }, H.btn(tr('Pipette'), () => beginPipette(z.id, false), 'small', tr('Auf der Vorschau eine Farbe aufnehmen (ersetzt)')), z.cols.length < Z.COLS_MAX ? H.btn(tr('+ Weitere Farbe'), () => beginPipette(z.id, true), 'small', tr('Noch eine Farbe dazunehmen (Umschalt bei der Pipette geht auch)')) : null));
      sl('tol', null, 0.35); sl('soft', 'Weiche Kante', 0.5);
    } else if (z.kind === 'mask') {
      const m = H.masks.get(Z.pixKey(z));
      ed.append(h('p', { class: 'hint', text: m ? tr('Ausschnitt {w}×{h} px, gehört zum Bild.', { w: m.w, h: m.h }) : tr('Noch kein Ausschnitt gespeichert.') }));
      ed.append(h('div', { class: 'btns' },
        H.btn(tr(m ? 'Ausschnitt bearbeiten' : 'Ausschnitt anlegen'), async () => { const mk = await H.cutMask(m ? { data: m.data, w: m.w, h: m.h } : null); if (mk && Z.setPix(z, H.masks, mk.data, mk.w, mk.h)) { H.invalidate(); commit(); renderPanel(); H.refresh(); } }, 'small primary', tr('Mit den Ausschneide-Werkzeugen festlegen')),
        H.hasSubject() ? H.btn(tr('Motiv als Startwert'), () => { const sj = H.subject(); if (sj && Z.setPix(z, H.masks, new Uint8Array(sj.data), sj.w, sj.h)) { H.invalidate(); commit(); renderPanel(); H.refresh(); } }, 'small', tr('Die Freistellmaske des Motivs in diese Zone kopieren')) : null));
    }
    const nu = Z.usages(H.S(), z.id).length;
    ed.append(h('p', { class: 'hint zn-use', text: nu ? tr(nu === 1 ? 'Wirkt an {n} Stelle.' : 'Wirkt an {n} Stellen.', { n: nu }) : tr('Noch nirgends verwendet: beim Stil oder Effekt unter „Wirkt auf“ wählen.') }));
    ed.append(h('div', { class: 'btns' }, H.btn(tr('Fertig'), () => { st.handles = false; st.sel = null; st.hkey = ''; renderPanel(); update(); }, 'small', tr('Bearbeiten beenden'))));
    return ed;
  }

  function init(hooks) { H = hooks; H.coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches; }
  /* Stufe 12 E: gemeinsame Haken fuer plakat.js und ornzone.js (S, commit, invalidate, refresh, toast, srcSize, ref ...) plus Rahmen-Platzierung geom() und hasSubject() */
  const hooks = () => (H ? Object.assign({}, H, { geom: () => geom() }) : null);
  const API = { hooks, init, mount, chip, tick, shimmer, create, startNew, openNew, select, removeZone, addPixelZone, newPixelZone, setPixels, fromCutout, update, cancelMode, state: st };
  root.DotZonesUI = API;
})(typeof self !== 'undefined' ? self : this);
