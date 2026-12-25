'use strict';
/* DOT LAB - Stufe 10 A: Karte "Kräfte" und Werkzeug "Kraft" (window.DotForcesUI). Das Kraftfeld selbst steht in forces.js, der GPU-Pass in forcesgl.js.

   Karte:  Kräfte an/aus, Verhalten (Auto, Federnd, Biegsam, Starr), die Kräfte als Reihe (höchstens 8), je Kraft wenige Regler und "Wo?" (die Zonenwahl aus zonesui.js),
           "Kraft setzen" (Werkzeug), Hinzufügen, Entfernen, Stromlinien an/aus.
   Werkzeug "Kraft" (Taste W): Pfeil ziehen setzt Wind oder Schwerkraft (Richtung und Stärke), Klick setzt Wirbel oder Sog (ziehen = Größe).
           Vorhandene Kräfte: am Fuß des Pfeils bzw. in der Mitte ziehen = verschieben, an der Pfeilspitze = Richtung und Stärke, am Ring = Größe.
           Entf entfernt die gewählte Kraft, Esc beendet das Werkzeug. Jede abgeschlossene Änderung ist ein Schritt im Rückgängig-Verlauf.
   Stromlinien: feine Haarlinien über dem Bild, solange die Karte offen ist oder das Werkzeug läuft (und "Stromlinien zeigen" an ist). Sie liegen als Canvas
           über der Vorschau (DOM), nie im Export. Rechnen mit demselben Feld wie das Bild (DotForces.fieldAt, gleiche Zeit).
   Zonen auf der CPU (Stromlinien, Strauß): Formen und Verläufe werden gerechnet; Helligkeits-, Farb- und Ausschnitt-Zonen wirken im Bild (GPU), in den Stromlinien und
           beim Biegen des Straußes aber überall. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B4: Node-Tests */
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const DF = root.DotForces;
  if (!DF || typeof document === 'undefined') return;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const KINDS = [['wind', tr('Wind')], ['vortex', tr('Wirbel')], ['sink', tr('Sog')], ['gravity', tr('Schwerkraft')]];
  const KIND_LABEL = { wind: tr('Wind'), vortex: tr('Wirbel'), sink: tr('Sog'), gravity: tr('Schwerkraft') };
  const SIZE_LABEL = { wind: tr('Böenlänge'), vortex: tr('Größe'), sink: tr('Reichweite') };
  const DIRS = [[0, 0, -1, tr('Nach oben')], [45, 1, -1, tr('Nach rechts oben')], [90, 1, 0, tr('Nach rechts')], [135, 1, 1, tr('Nach rechts unten')], [180, 0, 1, tr('Nach unten')], [225, -1, 1, tr('Nach links unten')], [270, -1, 0, tr('Nach links')], [315, -1, -1, tr('Nach links oben')]];   /* [Drehwinkel des Pfeil-Symbols, dx, dy, Name] */
  let H = null, sel = 0, place = 'wind', toolOn = false, drag = null, ov = null, cv = null, cx = null, cap = null, btnTool = null, lastKey = '', cols = null, colsAt = 0;
  const S = () => H.S();
  const F = () => { const s = S(); return s.forces || (s.forces = DF.defaults()); };

  /* ---------- Zonen auf der CPU (nur Form und Verlauf) ---------- */
  function geom() {
    const Z = root.DotZones, r = H.ref(), s = H.srcSize(), R = H.curR && H.curR();
    return Z.placeGeom((R && R.frame) || H.frame(), r[0], r[1], s[0], s[1]);
  }
  function zoneAt(id, x, y) {
    const Z = root.DotZones; if (!Z || !H) return 1;
    const z = Z.find(S().zones, id); if (!z || (z.kind !== 'shape' && z.kind !== 'grad')) return 1;
    const g = geom(), p = Z.outToImg(g, x, y);
    return z.kind === 'shape' ? Z.shapeCover(z, g.sa, p[0], p[1]) : Z.gradValue(z, g.sa, p[0], p[1]);
  }
  /* ---------- Zustand ändern ---------- */
  const nextSd = list => list.reduce((m, it) => Math.max(m, it.sd || 0), 0) + 1;
  function addItem(type, over) {
    const f = F();
    if (f.items.length >= DF.MAX) { H.toast(tr('Höchstens {n} Kräfte.', { n: DF.MAX }), true); return -1; }
    H.commit();
    const it = DF.newItem(type, Object.assign({ sd: nextSd(f.items) }, over || {}));
    f.items.push(DF.normItem(it, f.items.length)); sel = f.items.length - 1;
    if (!f.on) { f.on = true; H.toast(tr('Kräfte sind jetzt an.')); }
    return sel;
  }
  function removeItem(i) {
    const f = F(); if (!f.items[i]) return;
    H.commit(); f.items.splice(i, 1); sel = clamp(sel, 0, Math.max(0, f.items.length - 1));
    H.invalidate(); H.commit(); H.refresh(['forces']); draw(true);
  }
  function zoneOwner(it) {   /* Zonenwahl "Wo?" arbeitet auf owner.mask; hier eine Sicht auf zone, inv, zsoft, zstr der Kraft */
    const clear = () => { it.zone = null; it.inv = false; delete it.zsoft; delete it.zstr; };
    return new Proxy({}, {
      get(t, k) { return k === 'mask' && it.zone ? { src: it.zone, inv: !!it.inv, soft: it.zsoft || 0, str: it.zstr == null ? 1 : it.zstr } : undefined; },
      set(t, k, v) {
        if (k !== 'mask') return true;
        if (!v) clear(); else { it.zone = v.src; it.inv = !!v.inv; if (v.soft) it.zsoft = v.soft; else delete it.zsoft; if (v.str != null && v.str < 1) it.zstr = v.str; else delete it.zstr; }
        return true;
      },
      deleteProperty(t, k) { if (k === 'mask') clear(); return true; }
    });
  }

  /* ---------- Karte ---------- */
  function effectiveText() {
    const s = S(), f = F(), can = !!(root.DotMakeSrc && root.DotMakeSrc.canBend && root.DotMakeSrc.canBend(s)), m = DF.mode(f, can, false);
    if (m === 'spring') return tr('Wirkt jetzt: Federnd. Punkte, Zeichen und Linien wandern mit und federn zurück.');
    if (m === 'bend') return tr('Wirkt jetzt: Biegsam. Die Pflanze biegt sich von der Wurzel zur Spitze.');
    return f.on ? (f.beh === 'rigid' ? tr('Wirkt nicht: Verhalten „Starr“.') : tr('Wirkt nicht: keine Kraft mit Stärke.')) : tr('Wirkt nicht: Kräfte sind aus.');
  }
  function build(par) {
    if (!H) return;
    const h = H.h, f = F(), after = () => { H.refresh(['forces']); draw(true); };
    f.items = f.items.slice(0, DF.MAX); sel = clamp(sel, 0, Math.max(0, f.items.length - 1));
    H.toggle(par, 'forces.on', tr('Kräfte an'), after);
    H.seg(par, 'forces.beh', tr('Verhalten'), DF.BEH.map(b => [b[0], tr(b[1])]), after);
    H.hint(par, effectiveText());
    /* die Kräfte als Reihe */
    const list = h('div', { class: 'fc-list', role: 'group', 'aria-label': tr('Kräfte') });
    f.items.forEach((it, i) => {
      const b = h('button', { type: 'button', class: 'fc-chip', 'aria-pressed': String(i === sel), title: tr('{kind} {n} wählen', { kind: KIND_LABEL[it.type], n: i + 1 }) }, h('b', { text: String(i + 1) }), h('span', { text: KIND_LABEL[it.type] }));
      b.addEventListener('click', () => { sel = i; H.refresh(['forces']); draw(true); });
      list.append(b);
    });
    if (!f.items.length) list.append(h('p', { class: 'hint', text: tr('Noch keine Kraft. Im Bild einen Pfeil ziehen oder unten „Hinzufügen“.') }));
    par.append(list);
    /* Neue Kraft: Art, Werkzeug, Hinzufügen */
    const kinds = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': tr('Art der neuen Kraft') });
    KINDS.forEach(k => {
      const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(place === k[0]), text: k[1] });
      b.addEventListener('click', () => { place = k[0]; kinds.querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', String(x === b))); });
      kinds.append(b);
    });
    par.append(h('div', { class: 'row' }, h('label', { text: tr('Neue Kraft') }), kinds));
    const row = h('div', { class: 'btns' });
    btnTool = H.btn(tr('Kraft setzen'), () => (toolOn ? H.setTool('hand') : H.setTool('force')), 'small primary', tr('Im Bild: Pfeil ziehen (Wind, Schwerkraft) oder klicken (Wirbel, Sog). Taste W, Esc beendet.'));
    btnTool.setAttribute('aria-pressed', String(toolOn));
    row.append(btnTool, H.btn(tr('Hinzufügen'), () => { if (addItem(place) >= 0) { H.invalidate(); H.commit(); H.refresh(['forces']); draw(true); } }, 'small', tr('Eine Kraft in der Bildmitte anlegen (ohne Maus)')));
    if (f.items[sel]) row.append(H.btn(tr('Entfernen'), () => removeItem(sel), 'small ghost', tr('Die gewählte Kraft löschen (Entf)')));
    par.append(row);
    const it = f.items[sel];
    if (it) buildItem(par, it, sel);
    if (typeof f.hold !== 'number') f.hold = 0.5;
    H.slider(par, 'forces.hold', tr('Halt'), 0, 1, 0.01, { on: () => H.invalidate() });
    H.hint(par, tr('Halt: wie fest Blütenblätter und Blätter eines Straußes sitzen. Bei starkem Wind lösen sich nur locker sitzende Teile; sie fallen ab und bleiben liegen. Ganz rechts sitzt alles fest.'));
    H.toggle(par, 'forces.show', tr('Stromlinien zeigen'), () => draw(true));
    H.hint(par, tr('Stromlinien zeigen, wohin es weht, solange diese Karte offen ist. Sie erscheinen nicht im Export.'));
  }
  function buildItem(par, it, i) {
    const h = H.h, g = H.group(par, KIND_LABEL[it.type] + ' ' + (i + 1), true), P = 'forces.items.' + i + '.';
    const changed = () => { H.invalidate(); draw(true); };
    /* Art */
    const sid = 'fc-type', sl = h('select', { id: sid }, KINDS.map(k => h('option', { value: k[0], text: k[1] })));
    sl.value = it.type;
    sl.addEventListener('change', () => { H.commit(); const n = DF.normItem(Object.assign({}, DF.newItem(sl.value), { x: it.x, y: it.y, str: it.str, zone: it.zone, inv: it.inv, sd: it.sd }), i); F().items[i] = n; H.invalidate(); H.commit(); H.refresh(['forces']); draw(true); });
    g.append(h('div', { class: 'row' }, h('label', { for: sid, text: tr('Art') }), sl));
    if (i === 0) H.slider(g, 'forces.items.0.str', tr('Stärke'), 0, 1, 0.01, { on: changed }); else H.slider(g, P + 'str', tr('Stärke'), 0, 1, 0.01, { on: changed });
    if (it.type === 'wind') {
      if (i === 0) H.slider(g, 'forces.items.0.gust', tr('Böigkeit'), 0, 1, 0.01, { on: changed }); else H.slider(g, P + 'gust', tr('Böigkeit'), 0, 1, 0.01, { on: changed });
      H.slider(g, P + 'turb', tr('Verwirbelung'), 0, 1, 0.01, { on: changed });
    }
    if (SIZE_LABEL[it.type]) H.slider(g, P + 'size', SIZE_LABEL[it.type], 0, 1, 0.01, { on: changed });
    if (it.type === 'wind' || it.type === 'gravity') {
      const wrap = h('div', { class: 'seg fc-dirs', role: 'radiogroup', 'aria-label': tr('Richtung') });
      DIRS.forEach(d => {
        const l = Math.hypot(d[1], d[2]), on = Math.abs(it.dx - d[1] / l) < 0.2 && Math.abs(it.dy - d[2] / l) < 0.2;
        const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(on), 'aria-label': d[3], title: d[3] }, DotIcons.el('arrow', { rotate: d[0] }));
        b.addEventListener('click', () => { H.commit(); it.dx = d[1] / l; it.dy = d[2] / l; wrap.querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', String(x === b))); H.invalidate(); H.commit(); draw(true); });
        wrap.append(b);
      });
      g.append(h('div', { class: 'row' }, h('label', { text: tr('Richtung') }), wrap), h('p', { class: 'hint', text: tr('Feiner einstellen: im Bild den Pfeil an der Spitze ziehen.') }));
    }
    if (it.type === 'vortex' || it.type === 'sink') {
      const opts = it.type === 'vortex' ? [[1, tr('Rechtsherum')], [-1, tr('Linksherum')]] : [[1, tr('Sog')], [-1, globalThis.I18n && globalThis.I18n.lang === 'en' ? 'Push' : 'Druck']], wrap = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': it.type === 'vortex' ? tr('Drehsinn') : tr('Wirkung') });
      opts.forEach(o => {
        const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(o[0] === it.spin), text: o[1] });
        b.addEventListener('click', () => { H.commit(); it.spin = o[0]; wrap.querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', String(x === b))); H.invalidate(); H.commit(); draw(true); });
        wrap.append(b);
      });
      g.append(h('div', { class: 'row' }, h('label', { text: it.type === 'vortex' ? tr('Drehsinn') : tr('Wirkung') }), wrap));
    }
    if (root.DotMasks) {
      g.append(root.DotMasks.control({ h, btn: H.btn }, zoneOwner(it), { has: () => H.hasSubject(), changed, rebuild: () => { H.refresh(['forces']); draw(true); }, cut: () => H.openCutout() }));
      g.append(h('p', { class: 'hint', text: tr('Wo? Nur in dieser Zone wirkt die Kraft (höchstens 4 verschiedene Zonen).') }));
    }
  }

  /* ---------- Overlay: Stromlinien, Pfeile ---------- */
  function ensureOv() {
    if (ov) return;
    cv = H.h('canvas', { class: 'fc-flow', 'aria-hidden': 'true' });
    cap = H.h('div', { class: 'fc-cap stage-ui', 'aria-hidden': 'true', hidden: '' });
    ov = H.h('div', { class: 'fc-ov', 'aria-hidden': 'true', hidden: '' }, cv, cap);
    cx = cv.getContext('2d');
    H.vp.append(ov);
    cap.addEventListener('pointerdown', down); cap.addEventListener('pointermove', move); cap.addEventListener('pointerup', up); cap.addEventListener('pointercancel', up);
    addEventListener('keydown', e => {
      if (!toolOn || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || '')) return;
      if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); H.setTool('hand'); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && F().items[sel]) { e.stopPropagation(); e.preventDefault(); removeItem(sel); }
    }, true);
    requestAnimationFrame(loop);
  }
  const visible = () => !!(H && (toolOn || drag || H.cardOpen('forces')));
  function colors() {
    const now = performance.now(); if (cols && now - colsAt < 400) return cols;
    const cs = getComputedStyle(document.documentElement);
    cols = { ink: cs.getPropertyValue('--ink').trim() || '#141210', accent: cs.getPropertyValue('--accent').trim() || '#ff3b1f', paper: cs.getPropertyValue('--paper').trim() || '#efeae0' };
    colsAt = now; return cols;
  }
  function loop() {
    requestAnimationFrame(loop);
    if (!ov) return;
    const vis = visible();
    if (ov.hidden === vis) ov.hidden = !vis;
    if (cap.hidden === toolOn) cap.hidden = !toolOn;
    if (vis) draw(false);
  }
  /* Bildanteil (y nach unten) aus einem Zeigerereignis */
  function frac(e) { const r = H.vp.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; }
  function draw(force) {
    if (!ov || !H.S().src || ov.hidden) return;
    const f = F(), ref = H.ref(), z = H.view.z || 1, dpr = window.devicePixelRatio || 1, sc = clamp(dpr * z, 1, 3), t = H.time(), live = H.S().anim.play && DF.mode(f, true, false) !== 'off';
    const key = [JSON.stringify(f), live ? Math.round(t * 30) : 0, ref[0], ref[1], sc, sel, drag ? 1 : 0, toolOn ? 1 : 0, JSON.stringify(H.S().zones.length), H.S().frame.zoom].join('|');
    if (!force && key === lastKey) return;
    lastKey = key;
    const w = Math.round(ref[0] * sc), hh = Math.round(ref[1] * sc);
    if (cv.width !== w || cv.height !== hh) { cv.width = w; cv.height = hh; }
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, w, hh); cx.setTransform(sc, 0, 0, sc, 0, 0);
    const u = 1 / z, C = colors(), asp = ref[0] / ref[1], R = H.curR && H.curR(), extra = DF.extraAt(R || H.S(), t), o = { aspect: asp, extra };
    const on = f.on && DF.mode(f, true, false) !== 'off';
    cx.lineCap = 'round'; cx.lineJoin = 'round';
    if (f.show !== false && f.items.length) {
      const lines = DF.streamlines(f, t, DF.NSTREAM, o);
      lines.forEach(l => {
        const p = l.p, n = p.length / 2, a0 = (on ? 1 : 0.4) * Math.min(1, 0.25 + l.m * 0.6);
        const cuts = [0, Math.floor(n / 3), Math.floor(2 * n / 3), n - 1];
        for (let s = 0; s < 3; s++) {   /* je Stück erst ein Papier-Saum, dann die Tinten-Haarlinie: sichtbar auf hellem und dunklem Bild */
          cx.beginPath();
          cx.moveTo(p[cuts[s] * 2] * ref[0], p[cuts[s] * 2 + 1] * ref[1]);
          for (let k = cuts[s] + 1; k <= cuts[s + 1]; k++) cx.lineTo(p[k * 2] * ref[0], p[k * 2 + 1] * ref[1]);
          const al = a0 * (0.25 + 0.6 * s / 2);
          cx.strokeStyle = C.paper; cx.lineWidth = 2.6 * u; cx.globalAlpha = al * 0.55; cx.stroke();
          cx.strokeStyle = C.ink; cx.lineWidth = u; cx.globalAlpha = al; cx.stroke();
        }
      });
      cx.globalAlpha = 1;
    }
    /* Pfeile und Ringe der Kräfte */
    f.items.forEach((it, i) => drawItem(it, i, i === sel, ref, asp, u, C));
    if (drag && drag.kind === 'new' && drag.x1 != null) {
      cx.strokeStyle = C.accent; cx.lineWidth = 1.5 * u; cx.setLineDash([4 * u, 3 * u]); cx.beginPath(); cx.moveTo(drag.x0 * ref[0], drag.y0 * ref[1]); cx.lineTo(drag.x1 * ref[0], drag.y1 * ref[1]); cx.stroke(); cx.setLineDash([]);
    }
  }
  function ringPx(it, ref) { return (0.05 + 0.6 * it.size) * ref[1]; }
  function drawItem(it, i, on, ref, asp, u, C) {
    const x = it.x * ref[0], y = it.y * ref[1], col = on ? C.accent : C.ink, lw = (on ? 2 : 1.25) * u;
    cx.strokeStyle = col; cx.fillStyle = col; cx.lineWidth = lw; cx.globalAlpha = on ? 1 : 0.9;
    cx.shadowColor = C.paper; cx.shadowBlur = 3 * u * (cx.getTransform().a);   /* heller Saum, damit Pfeile auch auf dunklem Bild lesbar sind */
    const sq = (px, py, r) => { cx.fillStyle = C.paper; cx.fillRect(px - r, py - r, 2 * r, 2 * r); cx.strokeRect(px - r, py - r, 2 * r, 2 * r); cx.fillStyle = col; };
    if (it.type === 'wind' || it.type === 'gravity') {
      const e = DF.arrowEnd(it, asp), ex = e[0] * ref[0], ey = e[1] * ref[1], a = Math.atan2(ey - y, ex - x), hd = 8 * u;
      cx.save(); cx.shadowBlur = 0; cx.strokeStyle = C.paper; cx.lineWidth = lw + 3 * u; cx.globalAlpha = 0.6; cx.beginPath(); cx.moveTo(x, y); cx.lineTo(ex, ey); cx.stroke(); cx.restore();
      cx.beginPath(); cx.moveTo(x, y); cx.lineTo(ex, ey); cx.stroke();
      cx.beginPath(); cx.moveTo(ex, ey); cx.lineTo(ex - hd * Math.cos(a - 0.45), ey - hd * Math.sin(a - 0.45)); cx.moveTo(ex, ey); cx.lineTo(ex - hd * Math.cos(a + 0.45), ey - hd * Math.sin(a + 0.45)); cx.stroke();
      sq(x, y, 4 * u); if (on) sq(ex, ey, 4 * u);
      if (it.type === 'gravity') { cx.beginPath(); cx.moveTo(x - 6 * u, y + 7 * u); cx.lineTo(x + 6 * u, y + 7 * u); cx.stroke(); }
    } else {
      const r = ringPx(it, ref), sg = it.spin < 0 ? -1 : 1;
      cx.beginPath(); cx.setLineDash([3 * u, 3 * u]); cx.arc(x, y, r, 0, Math.PI * 2); cx.stroke(); cx.setLineDash([]);
      for (let k = 0; k < 4; k++) {   /* Wirbel: Bögen mit Pfeilspitze; Sog/Druck: Striche zur Mitte bzw. nach außen */
        const a = k * Math.PI / 2 + 0.4;
        if (it.type === 'vortex') { cx.beginPath(); cx.arc(x, y, r * 0.7, a, a + 0.7 * sg * 1, sg < 0); cx.stroke(); const ea = a + 0.7 * sg; cx.beginPath(); cx.moveTo(x + Math.cos(ea) * r * 0.7, y + Math.sin(ea) * r * 0.7); cx.lineTo(x + Math.cos(ea - 0.22 * sg) * r * 0.78, y + Math.sin(ea - 0.22 * sg) * r * 0.78); cx.moveTo(x + Math.cos(ea) * r * 0.7, y + Math.sin(ea) * r * 0.7); cx.lineTo(x + Math.cos(ea - 0.22 * sg) * r * 0.62, y + Math.sin(ea - 0.22 * sg) * r * 0.62); cx.stroke(); }
        else { const a0 = it.spin < 0 ? 0.35 : 0.85, a1 = it.spin < 0 ? 0.85 : 0.35; cx.beginPath(); cx.moveTo(x + Math.cos(a) * r * a0, y + Math.sin(a) * r * a0); cx.lineTo(x + Math.cos(a) * r * a1, y + Math.sin(a) * r * a1); cx.stroke(); }
      }
      sq(x, y, 4 * u); if (on) sq(x + r, y, 4 * u);
    }
    cx.shadowBlur = 0; cx.globalAlpha = 1; cx.font = (10 * u) + 'px "Peppermoth Mono", monospace'; cx.fillStyle = col; cx.fillText(String(i + 1), x + 7 * u, y - 7 * u);
  }

  /* ---------- Werkzeug ---------- */
  function hit(fx, fy) {   /* Griff unter dem Zeiger: {i, part: 'move' | 'tip' | 'size'} oder null */
    const f = F(), ref = H.ref(), asp = ref[0] / ref[1], z = H.view.z || 1, rad = (window.matchMedia && matchMedia('(pointer: coarse)').matches ? 20 : 11) / z, px = fx * ref[0], py = fy * ref[1];
    for (let i = f.items.length - 1; i >= 0; i--) {
      const it = f.items[i], x = it.x * ref[0], y = it.y * ref[1];
      if (it.type === 'wind' || it.type === 'gravity') {
        const e = DF.arrowEnd(it, asp); if (Math.hypot(px - e[0] * ref[0], py - e[1] * ref[1]) < rad) return { i, part: 'tip' };
        if (Math.hypot(px - x, py - y) < rad) return { i, part: 'move' };
      } else {
        if (Math.hypot(px - x - ringPx(it, ref), py - y) < rad) return { i, part: 'size' };
        if (Math.hypot(px - x, py - y) < rad) return { i, part: 'move' };
      }
    }
    return null;
  }
  function down(e) {
    if (!toolOn || (e.button != null && e.button !== 0)) return;
    e.stopPropagation(); e.preventDefault();
    const p = frac(e), f = F(), g = hit(p[0], p[1]);
    try { cap.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
    H.commit();
    if (g) { sel = g.i; drag = { kind: g.part, i: g.i, ox: p[0] - f.items[g.i].x, oy: p[1] - f.items[g.i].y }; draw(true); return; }
    if (f.items.length >= DF.MAX) { H.toast(tr('Höchstens {n} Kräfte.', { n: DF.MAX }), true); return; }
    if (place === 'wind' || place === 'gravity') drag = { kind: 'new', type: place, x0: p[0], y0: p[1], x1: null, y1: null };
    else { const i = addItem(place, { x: clamp(p[0], 0, 1), y: clamp(p[1], 0, 1) }); if (i >= 0) drag = { kind: 'size', i, fresh: true }; draw(true); }
  }
  function move(e) {
    if (!toolOn) return;
    const p = frac(e), f = F(), ref = H.ref(), asp = ref[0] / ref[1];
    if (!drag) { cap.style.cursor = hit(p[0], p[1]) ? 'grab' : 'crosshair'; return; }
    if (drag.kind === 'new') { drag.x1 = p[0]; drag.y1 = p[1]; draw(true); return; }
    const it = f.items[drag.i]; if (!it) return;
    if (drag.kind === 'move') { it.x = clamp(p[0] - drag.ox, 0, 1); it.y = clamp(p[1] - drag.oy, 0, 1); }
    else if (drag.kind === 'tip') { const a = DF.fromArrow(it.x, it.y, p[0], p[1], asp); if (a) { it.dx = a.dx; it.dy = a.dy; it.str = a.str; } }
    else if (drag.kind === 'size') { const r = Math.hypot((p[0] - it.x) * ref[0], (p[1] - it.y) * ref[1]) / ref[1]; it.size = clamp((r - 0.05) / 0.6, 0, 1); }
    H.invalidate(); draw(true);
  }
  function up(e) {
    if (!drag) return;
    const f = F(), d = drag, ref = H.ref(), asp = ref[0] / ref[1]; drag = null;
    try { cap.releasePointerCapture(e.pointerId); } catch (er) { /* ignore */ }
    if (d.kind === 'new') {
      const p = frac(e), a = DF.fromArrow(d.x0, d.y0, p[0], p[1], asp), over = a ? a : (d.type === 'gravity' ? { dx: 0, dy: 1 } : { dx: 1, dy: 0 });   /* nur geklickt: Standardrichtung */
      if (addItem(d.type, Object.assign({ x: clamp(d.x0, 0, 1), y: clamp(d.y0, 0, 1) }, over)) < 0) return;
    }
    void f;
    H.invalidate(); H.commit(); H.refresh(['forces']); draw(true);
  }
  function toolChanged(t) {
    if (!H) return;
    const was = toolOn; toolOn = t === 'force'; ensureOv();
    if (!toolOn) drag = null;
    if (toolOn && !was) H.toast(tr('Kraft setzen: Pfeil ziehen (Wind, Schwerkraft), klicken (Wirbel, Sog). Esc beendet.'));
    if (btnTool && btnTool.isConnected) btnTool.setAttribute('aria-pressed', String(toolOn));
    if (cap) cap.hidden = !toolOn;
    draw(true);
  }
  function open() { if (H) { H.showCard('forces'); H.setTool('force'); } }
  function init(hooks) { H = hooks; DF.setZoneAt(zoneAt); ensureOv(); }

  const API = { init, build, toolChanged, open, zoneAt, addItem, removeItem, draw: () => draw(true), get tool() { return toolOn; }, select: i => { sel = clamp(i, 0, Math.max(0, F().items.length - 1)); }, placeType: t => { if (DF.TYPE_ID[t]) place = t; }, down, move, up };
  root.DotForcesUI = API;
})(typeof self !== 'undefined' ? self : this);
