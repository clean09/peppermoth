'use strict';
/* ctlmix.js - Stufe 13 F2: Misch-Feld fuer Looks (global: DotCtlMix). Rechnung der Gewichte steht in mixn.js (DotMixN).
   Teil 1 (rein, per Node testbar): Lage der Ecken-Kacheln im Feld, Pixel <-> Punkt, Tastenschritte, Beschriftungen.
   Teil 2 (Browser): 3 oder 4 Looks an den Ecken (je eine kleine Vorschau am eigenen Bild, Name darunter, per Auswahl tauschbar),
     ein Punkt im Feld bestimmt stufenlos die Gewichte (Summe 1). Ziehen zeigt die Mischung live, Loslassen ist ein Schritt.
     DotCtlMix.create({
       host, state (siehe mixn.js), choices() -> [{ id, name }]  (id '' = aktueller Stil wird selbst vorangestellt),
       renderTile(id, canvas, index)   zeichnet die Vorschau eines Looks in das Canvas (Groesse canvas.width x height); darf ein Promise liefern,
       renderMix(items, canvas)        optional: Ergebnis selbst rendern, items = [{ id, w }]; sonst werden die Kacheln gewichtet gemittelt,
       onBegin(state), onChange(state, { live }), onCommit(state)
     }) -> { setState(s), getState(), refreshTiles(), destroy(), el } */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B2: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);   /* i18n-done */
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const MX = root.DotMixN || (typeof require !== 'undefined' ? require('./mixn.js') : null);
  const LETTERS = ['A', 'B', 'C', 'D'];

  /* ================= Teil 1: rein ================= */
  // Platz im Feld: Kachel (tw x th + Namenszeile lh), Abstand gap. Liefert Einzug (Platz fuer Kacheln rund um die Formflaeche) und Formflaeche.
  function fieldBox(shape, width, tw, th, lh, gap) {
    const TH = th + lh, inX = tw + gap, inTop = shape === 'quad' ? TH + gap : TH + gap, inBot = TH + gap;
    const fw = Math.max(40, width - 2 * inX), fh = shape === 'quad' ? fw : fw * 0.87;
    return { rect: { x: inX, y: inTop, w: fw, h: fh }, width, height: inTop + fh + inBot, tile: { w: tw, h: TH, th }, gap };
  }
  // Einheitspunkt (0..1) <-> Pixel im Feld
  const toPx = (box, p) => [box.rect.x + p[0] * box.rect.w, box.rect.y + p[1] * box.rect.h];
  const toUnit = (box, px) => [(px[0] - box.rect.x) / box.rect.w, (px[1] - box.rect.y) / box.rect.h];
  // Kachel-Lage je Ecke (oben links, Pixel): Spitze oben darueber, sonst schraeg aussen
  function tileRects(shape, box) {
    const V = MX.SHAPES[shape].verts, t = box.tile, g = box.gap;
    return V.map((v, i) => {
      const p = toPx(box, v), apex = shape === 'tri' && i === 0, dx = apex ? 0 : (v[0] < 0.5 ? -1 : 1), dy = v[1] < 0.5 ? -1 : 1;
      const left = dx < 0 ? p[0] - g - t.w : dx > 0 ? p[0] + g : p[0] - t.w / 2, top = dy < 0 ? p[1] - g - t.h : p[1] + g;
      return { x: left, y: top, w: t.w, h: t.h };
    });
  }
  // Punkt aus einem Zeigerort: begrenzt auf die Form, magnetisch an Ecken (px) und Mitte
  function pointFromPx(shape, box, px, magnet) {
    const u = toUnit(box, px), r = (magnet == null ? 10 : magnet) / box.rect.w;
    return MX.snapPoint(shape, MX.clampPoint(shape, u), r, r * 0.8);
  }
  // Tastenschritt im Einheitsraum: Pfeil, Umschalt = grob
  function stepPoint(shape, p, key, shift) {
    const s = shift ? 0.1 : 0.02, d = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[key];
    return d ? MX.clampPoint(shape, [p[0] + d[0], p[1] + d[1]]) : null;
  }
  const pctText = w => MX.pct(w) + ' %';
  const describe = (w, names) => w.map((v, i) => (names && names[i] ? names[i] : LETTERS[i]) + ' ' + pctText(v)).join(', ');
  // Gewichte zu ganzen Prozent, Summe genau 100 (groesster Rest)
  function percents(w) {
    const raw = w.map(v => v * 100), fl = raw.map(Math.floor); let left = 100 - fl.reduce((a, b) => a + b, 0);
    raw.map((v, i) => [v - fl[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { fl[i]++; left--; } });
    return fl;
  }
  const API = { LETTERS, fieldBox, toPx, toUnit, tileRects, pointFromPx, stepPoint, describe, percents, pctText };

  /* ================= Teil 2: Browser ================= */
  if (typeof document !== 'undefined') API.create = function create(opt) {
    const host = opt.host, doc = host.ownerDocument, NS = 'http://www.w3.org/2000/svg';
    const el = (tag, cls, at) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (at) for (const k in at) e.setAttribute(k, at[k]); return e; };
    const sv = (tag, cls, at) => { const e = doc.createElementNS(NS, tag); if (cls) e.setAttribute('class', cls); if (at) for (const k in at) e.setAttribute(k, at[k]); return e; };
    const PW = (opt.previewSize || [160, 120])[0], PH = (opt.previewSize || [160, 120])[1];
    const shapeSwitch = opt.shapeSwitch !== false;   // false: die Form wird von aussen gewaehlt (mixui.js: "3 Looks" / "4 Looks")
    let st = MX.sanitize(opt.state), box = null, drag = null, burst = false, rafT = 0, tiles = [], datas = [], rows = [];
    const root0 = el('div', 'cm-wrap'), inner = el('div', 'cm'); root0.append(inner);
    const field = el('div', 'cm-field', { role: 'group', 'aria-label': tr('Misch-Feld') });
    const svg = sv('svg', 'cm-svg', { 'aria-hidden': 'true' });
    const pt = el('button', 'cm-pt', { type: 'button', role: 'slider', 'aria-roledescription': tr('Mischpunkt'), 'aria-label': tr('Mischpunkt, Pfeiltasten bewegen'), 'aria-valuemin': '0', 'aria-valuemax': '100' });
    field.append(svg, pt);
    const side = el('div', 'cm-side');
    const res = el('canvas', 'cm-res', { width: PW, height: PH, role: 'img', 'aria-label': tr('Ergebnis der Mischung') });
    const list = el('div', 'cm-rows', { role: 'group', 'aria-label': tr('Looks und Anteile der Ecken') });
    const seg = el('div', 'cm-seg', { role: 'group', 'aria-label': tr('Form des Felds') });
    const segB = {}; [['tri', tr('Dreieck')], ['quad', tr('Viereck')]].forEach(([k, t]) => { const b = el('button', 'cm-segb', { type: 'button', 'data-shape': k }); b.textContent = t; b.onclick = () => changeShape(k); segB[k] = b; seg.append(b); });
    side.append(res, list); if (shapeSwitch) side.append(seg); inner.append(field, side); host.append(root0);

    const choices = () => [{ id: '', name: tr('Aktueller Stil') }].concat((opt.choices && opt.choices()) || []);
    const nameOf = id => { const c = choices().find(x => x.id === id); return c ? c.name : id; };
    const cloneS = () => JSON.parse(JSON.stringify(st));
    const fire = (live) => { if (opt.onChange) opt.onChange(cloneS(), { live: !!live }); };
    const begin = () => { if (opt.onBegin) opt.onBegin(cloneS()); };
    const commit = () => { if (opt.onCommit) opt.onCommit(cloneS()); };

    function build() {
      const n = MX.SHAPES[st.shape].n, W = Math.max(240, field.clientWidth || host.clientWidth || 340);
      const tw = clamp(Math.round(W * 0.2), 52, 84), th = Math.round(tw * PH / PW), lh = 0, gap = 6;   // Kacheln tragen nur die Marke A bis D; volle Namen und Auswahl stehen in der Liste darunter
      box = fieldBox(st.shape, W, tw, th, lh, gap);
      field.style.height = box.height + 'px';
      // Hilfslinien: Umriss, Linien bei 25/50/75 % Gewicht
      svg.textContent = ''; svg.setAttribute('viewBox', '0 0 ' + W + ' ' + box.height); svg.setAttribute('width', W); svg.setAttribute('height', box.height);
      const V = MX.SHAPES[st.shape].verts.map(v => toPx(box, v)), P = a => a.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
      svg.append(sv('polygon', 'cm-outline', { points: P(V) }));
      [0.25, 0.5, 0.75].forEach(k => {
        if (st.shape === 'quad') {
          svg.append(sv('line', 'cm-grid', { x1: V[0][0] + k * (V[1][0] - V[0][0]), y1: V[0][1], x2: V[3][0] + k * (V[2][0] - V[3][0]), y2: V[3][1] }));
          svg.append(sv('line', 'cm-grid', { x1: V[0][0], y1: V[0][1] + k * (V[3][1] - V[0][1]), x2: V[1][0], y2: V[1][1] + k * (V[2][1] - V[1][1]) }));
        } else for (let i = 0; i < 3; i++) {   // Linie parallel zur Gegenseite der Ecke i bei Gewicht k
          const a = V[i], b = V[(i + 1) % 3], c = V[(i + 2) % 3], mix = (p, q) => [p[0] * k + q[0] * (1 - k), p[1] * k + q[1] * (1 - k)], p1 = mix(a, b), p2 = mix(a, c);
          svg.append(sv('line', 'cm-grid', { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1] }));
        }
      });
      // Kacheln
      tiles.forEach(t => t.root.remove()); tiles = []; datas = [];
      const rects = tileRects(st.shape, box);
      for (let i = 0; i < n; i++) {
        const r = rects[i], rootT = el('div', 'cm-tile'), pick = el('button', 'cm-pick', { type: 'button', 'aria-label': tr('Mischpunkt zu Ecke {v}', { v: LETTERS[i] }) }), cv = el('canvas', 'cm-cv', { width: PW, height: PH, 'aria-hidden': 'true' });
        const badge = el('span', 'cm-badge');
        rootT.style.cssText = 'left:' + r.x + 'px;top:' + r.y + 'px;width:' + r.w + 'px;height:' + r.h + 'px';
        cv.style.height = box.tile.th + 'px';
        pick.append(cv, badge); rootT.append(pick); field.append(rootT);
        pick.onclick = () => { begin(); st.on = true; st.w = st.w.map((_, k) => (k === i ? 1 : 0)); sync(false); fire(false); commit(); };
        tiles.push({ root: rootT, cv, badge, pick });
      }
      // Liste unter dem Feld: je Ecke Marke, voller Look-Name (Auswahl) und Anteil in Prozent
      list.textContent = ''; rows = [];
      for (let i = 0; i < n; i++) {
        const row = el('div', 'cm-row'), key = el('span', 'cm-key'), sel = el('select', 'cm-sel', { 'aria-label': tr('Look für Ecke {v}', { v: LETTERS[i] }) });
        const lab = el('label', 'cm-num'), inp = el('input', '', { type: 'number', min: '0', max: '100', step: '1', inputmode: 'numeric', 'aria-label': tr('Anteil Ecke {v} in Prozent', { v: LETTERS[i] }) }), u = el('em');
        key.textContent = LETTERS[i]; u.textContent = '%'; lab.append(inp, u); row.append(key, sel, lab); list.append(row);
        sel.onchange = () => { begin(); st = MX.swapLook(st, i, sel.value); st.on = true; drawTile(i); sync(false); fire(false); commit(); };
        inp.onchange = () => { begin(); st.w = MX.setWeight(st.w, i, (+inp.value || 0) / 100); st.on = true; sync(false); fire(false); commit(); };
        rows.push({ row, sel, inp });
      }
      fillSelects(); for (let i = 0; i < n; i++) drawTile(i);
      Object.keys(segB).forEach(k => { segB[k].setAttribute('aria-pressed', String(k === st.shape)); segB[k].classList.toggle('on', k === st.shape); });
    }
    function fillSelects() {
      const ch = choices();
      rows.forEach((t, i) => {
        t.sel.textContent = '';
        ch.forEach(c => { const o = el('option'); o.value = c.id; o.textContent = c.name; t.sel.append(o); });
        if (!ch.some(c => c.id === st.looks[i])) { const o = el('option'); o.value = st.looks[i]; o.textContent = st.looks[i]; t.sel.append(o); }
        t.sel.value = st.looks[i]; t.sel.title = nameOf(st.looks[i]);
      });
    }
    function drawTile(i) {
      const t = tiles[i]; if (!t) return;
      const r = opt.renderTile ? opt.renderTile(st.looks[i], t.cv, i) : null, id = st.looks[i];
      const done = () => { if (tiles[i] !== t || st.looks[i] !== id) return; try { datas[i] = t.cv.getContext('2d').getImageData(0, 0, t.cv.width, t.cv.height).data; } catch (e) { datas[i] = null; } if (!rafT) rafT = requestAnimationFrame(renderResult); };
      if (r && typeof r.then === 'function') r.then(done, done); else done();   // renderTile darf ein Promise liefern (Vorschau der App rechnet asynchron)
      if (rows[i]) rows[i].sel.title = nameOf(st.looks[i]);
    }
    function renderResult() {
      rafT = 0;
      const items = st.looks.map((id, i) => ({ id, w: st.w[i] }));
      if (opt.renderMix) { opt.renderMix(items, res); return; }
      if (datas.some(d => !d)) return;
      const cx = res.getContext('2d'), out = cx.createImageData(PW, PH);
      MX.blendPixels(out.data, datas, st.w); MX.restorePixels(out.data, st); cx.putImageData(out, 0, 0);
    }
    // alles aus st neu anzeigen (relayout: Kacheln neu bauen)
    function sync(relayout) {
      if (relayout || !box) build();
      const p = MX.pointOf(st.shape, st.w), px = toPx(box, p), pc = percents(st.w);
      pt.style.transform = 'translate(' + px[0] + 'px,' + px[1] + 'px)';
      pt.setAttribute('aria-valuenow', String(Math.round(Math.max.apply(null, st.w) * 100)));
      pt.setAttribute('aria-valuetext', describe(st.w, tiles.map((t, i) => nameOf(st.looks[i]))));
      tiles.forEach((t, i) => { t.badge.textContent = LETTERS[i] + ' ' + pc[i] + ' %'; });
      rows.forEach((r, i) => { r.sel.value = st.looks[i]; if (doc.activeElement !== r.inp) r.inp.value = pc[i]; });
      if (!rafT) rafT = requestAnimationFrame(renderResult);
    }
    const pxOf = ev => { const r = field.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
    function setFromEvent(ev) {
      const p = pointFromPx(st.shape, box, pxOf(ev), ev.altKey ? 0 : 10);
      st.w = MX.weightsAt(st.shape, p); st.on = true; sync(false); fire(true);
    }
    field.addEventListener('pointerdown', ev => {
      if (ev.target.closest('.cm-tile') || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
      ev.preventDefault(); try { field.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
      pt.focus({ preventScroll: true }); drag = ev.pointerId; field.classList.add('act'); begin(); setFromEvent(ev);
    });
    field.addEventListener('pointermove', ev => { if (drag === ev.pointerId) setFromEvent(ev); });
    const end = ev => { if (drag !== ev.pointerId) return; drag = null; field.classList.remove('act'); fire(false); commit(); };
    field.addEventListener('pointerup', end);
    field.addEventListener('pointercancel', ev => { if (drag !== ev.pointerId) return; drag = null; field.classList.remove('act'); commit(); });
    pt.addEventListener('keydown', ev => {
      const q = stepPoint(st.shape, MX.pointOf(st.shape, st.w), ev.key, ev.shiftKey); if (!q) return;
      ev.preventDefault(); if (!burst) { burst = true; begin(); }
      st.w = MX.weightsAt(st.shape, q); st.on = true; sync(false); fire(true);
    });
    const endKey = () => { if (!burst) return; burst = false; fire(false); commit(); };
    pt.addEventListener('keyup', endKey); pt.addEventListener('blur', endKey);
    function changeShape(k) { if (k === st.shape) return; begin(); st = MX.setShape(st, k); st.on = true; sync(true); fire(false); commit(); }
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { if (box && Math.abs(field.clientWidth - box.width) > 1) sync(true); }) : null;
    if (ro) ro.observe(field);
    sync(true);
    return {
      el: root0,
      getState: cloneS,
      setState(s) { st = MX.sanitize(s); sync(true); },
      refreshTiles() { tiles.forEach((t, i) => drawTile(i)); fillSelects(); sync(false); },
      destroy() { if (ro) ro.disconnect(); cancelAnimationFrame(rafT); root0.remove(); }
    };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotCtlMix = API;
})(typeof self !== 'undefined' ? self : this);
