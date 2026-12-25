/* DOT LAB - LAB mode: node editor UI (cables, palette, inspector, drawing, recipes, easter eggs)
   Installed by app.js via DotLabInstall(api) so it can use the app's state and control builders. */
(function (root) {
  'use strict';
  root.DotLabInstall = function (A) {
    const { $, $$, h, clone, clamp, toast, slider, select, toggle, color, group, hint, btn, invalidate, refreshPanels, getPath, setPath, frameUV, eng, D } = A;
    const S = () => A.S;
    const NT = root.DotNodes.TYPES, NODES = root.DotNodes, CH = root.DotChain;
    const RM = matchMedia('(prefers-reduced-motion: reduce)');
    const tr = (s, v) => globalThis.I18n.t(s, v);   /* Stufe 15 B2: Daten (Knotentypen in graph.js) bleiben Deutsch, die Anzeige uebersetzt */   /* i18n-done */
    const trc = (s, v) => { const x = tr(s, v); return x.charAt(0).toUpperCase() + x.slice(1); };   /* wie tr, aber Anfangsbuchstabe gross (Eintraege wie 'Linien' -> 'lines' stehen klein im Woerterbuch, weil sie mitten im Satz vorkommen) */
    const PORT_LABEL = { in: tr('Eingang'), a: tr('A · unten'), b: tr('B · oben'), mask: tr('Maske'), orig: 'Original' };
    /* Stufe 13 U7: Farben nur aus den Tokens in :root (Papier, Tinte, Signalrot); gelesen mit Zwischenspeicher je Thema */
    const TOKC = { key: '', v: {} };
    const tok = n => { const rt = document.documentElement, k = (rt.dataset.theme || '') + '|' + rt.style.cssText; if (TOKC.key !== k) { TOKC.key = k; TOKC.v = {}; } return TOKC.v[n] || (TOKC.v[n] = (getComputedStyle(rt).getPropertyValue(n).trim() || '#141210')); };
    const CABLES = [['thorn', tr('Dornenranke')], ['mycel', tr('Myzel')], ['sigil', tr('Cybersigil')], ['vein', tr('Adern')], ['bone', globalThis.I18n.lang === 'en' ? tr('Wirbel (Kabel)') : 'Wirbel'], ['bezier', tr('Kabel')], ['vine', tr('Ranke')], ['chain', tr('Kette')], ['rope', tr('Seil')], ['neon', 'Neon'], ['lightning', tr('Blitz')], ['circuit', tr('Leiterbahn')], ['dna', 'DNA'], ['thorns', tr('Dornen')], ['stitches', tr('Naht')], ['barbed', tr('Stacheldraht')], ['mixed', tr('Gemischt (organisch)')]];
    const ROUTES = [['curve', tr('Bogen')], ['hang', tr('Hängend')], ['orth', tr('Eckig')], ['straight', tr('Gerade')]];

    /* ---------- DOM ---------- */
    const labEl = $('#lab'), area = $('#labArea'), layer = $('#labNodes'), wires = $('#labWires'), insp = $('#insp');
    const wctx = wires.getContext('2d');
    const st = { drag: null, sel: null, grow: {}, wob: {}, idleT: performance.now(), shake: {}, palette: null, mode: 'studio', thumbT: 0, thumbI: 0, fresh: {}, liveStroke: null, konami: [] };

    const G = () => S().graph;
    const nodeById = id => G().nodes.find(n => n.id === id);
    // K1: strukturelle Aenderung loest die Bindung an das Studio (Kette wird zum freien Graph); danach Knoten neu holen
    const own = () => { if (CH && CH.ensureFree(S())) { build(); buildInspector(); return true; } return false; };
    const catOf = nd => (NT[nd.type] || {}).cat || tr('Bearbeiten');
    const colOf = nd => nd.type === 'out' ? tok('--accent') : tok('--fix-ink');   /* Karten-Streifen: Tinte der Karte, nur der Ausgang in Signalrot */
    const wireOf = nd => nd.type === 'out' ? tok('--accent') : tok('--ink');   /* Kabel auf dem Papier des Labors */

    /* ---------- graph editing ---------- */
    function addNode(type, x, y, extra) {
      own(); const g = G(), def = NT[type]; if (!def) return null;
      if (def.single && g.nodes.some(n => n.type === type)) { toast(tr('Es gibt nur eine Ausgabe')); return null; }
      const nd = { id: g.nid++, type, x: Math.round(x), y: Math.round(y), p: NODES.init(type, extra), in: {} };
      if (def.styleNode) nd.p = { style: clone(S().style), col: clone(S().col) };
      if (type === 'draw') { Object.assign(nd.p, root.DotStrokes ? root.DotStrokes.defaults(nd.p.style || 'cybersigil') : {}); nd.p.strokes = []; nd.p.seed = 1 + (Math.random() * 99 | 0); }
      if (type === 'media' && S().layers[0]) nd.p.layer = String(S().layers[0].uid);
      if (type === 'look') nd.p.look = '0';
      g.nodes.push(nd);
      if (g.nodes.length === 42) toast(tr('42 Knoten. Die Antwort auf alles.'));
      st.fresh[nd.id] = performance.now() + 3000;   /* Vorschau gleich zeichnen, nicht erst in der Reihe */
      return nd;
    }
    /* Stufe 14 C4 (B1-22): freie Stelle fuer einen neuen Knoten nahe (x, y): nichts liegt auf einem vorhandenen Knoten (Rand 14 px).
       Die Groesse kommt aus dem DOM der vorhandenen Knoten, sonst 172 x 190. Reine Rechnung auf den Knotenlisten, ohne Wirkung auf den Graphen. */
    function freeSpot(x, y, skipId) {
      const NW = 172, NH = 190, GAP = 14, boxes = [];
      G().nodes.forEach(n => { if (n.id === skipId) return; const el = nodeEl(n.id); boxes.push([n.x, n.y, el ? el.offsetWidth || NW : NW, el ? el.offsetHeight || NH : NH]); });
      const hit = (px, py) => boxes.some(b => px < b[0] + b[2] + GAP && px + NW + GAP > b[0] && py < b[1] + b[3] + GAP && py + NH + GAP > b[1]);
      if (!hit(x, y)) return [Math.round(x), Math.round(y)];
      let best = null, bd = 1e12;
      for (let dy = -600; dy <= 600; dy += 30) for (let dx = -900; dx <= 900; dx += 30) {
        const d = dx * dx * 0.6 + dy * dy;   /* seitlich ausweichen ist billiger als nach oben/unten: die Kette waechst nach rechts */
        if (d < bd && !hit(x + dx, y + dy)) { bd = d; best = [x + dx, y + dy]; }
      }
      return best ? [Math.round(best[0]), Math.round(best[1])] : [Math.round(x), Math.round(y)];
    }
    function connect(fromId, toId, port) {
      if (fromId === toId || dependsOn(fromId, toId)) { toast(tr('Ouroboros! Kreise gibt es hier nur im Rückkopplungs-Knoten. ∞')); wiggle(nodeEl(toId)); return false; }
      own(); const t = nodeById(toId); if (!t) return false;
      t.in = t.in || {}; t.in[port] = fromId;
      st.grow[toId + ':' + port] = performance.now();
      st.fresh[toId] = performance.now() + 3000;
      invalidate(); return true;
    }
    // does node a (transitively) depend on node b?
    function dependsOn(a, b, seen) {
      seen = seen || {}; if (a === b) return true; if (seen[a]) return false; seen[a] = 1;
      const nd = nodeById(a); if (!nd || !nd.in) return false;
      return Object.values(nd.in).some(s => s != null && dependsOn(s, b, seen));
    }
    function removeNode(id) {
      own(); const g = G(), nd = nodeById(id); if (!nd) return;
      const el = nodeEl(id);
      const doit = () => {
        // keep the chain intact: reconnect first input to all consumers
        const first = nd.in && NT[nd.type] && nd.in[NT[nd.type].inputs[0]];
        g.nodes.forEach(o => { for (const k in o.in || {}) if (o.in[k] === id) { if (first != null && first !== o.id) o.in[k] = first; else delete o.in[k]; } });
        g.nodes = g.nodes.filter(o => o.id !== id);
        Object.keys(S().mod).forEach(k => { if (k.startsWith('graph.nd#' + id + '.')) delete S().mod[k]; });
        if (g.solo === id) g.solo = null;
        if (st.sel === id) st.sel = null;
        eng.dropNodeTargets(id);
        invalidate(); build(); buildInspector();
      };
      if (el && !RM.matches) { el.classList.add('dissolve'); setTimeout(doit, 420); } else doit();
    }
    function duplicate(id) {
      own(); const nd = nodeById(id); if (!nd || NT[nd.type].single) return;
      const sp = freeSpot(nd.x + 30, nd.y + 40), c = addNode(nd.type, sp[0], sp[1], nd.p.fx); c.p = clone(nd.p); c.in = clone(nd.in || {}); if (nd.fxId) c.fxId = nd.fxId; if (nd.after) c.after = true; build();
      selNode(c.id); build(); invalidate();
    }

    /* ---------- view transform ---------- */
    const view = () => G().view || (G().view = { x: 40, y: 40, z: 1 });
    function applyView() { const v = view(); layer.style.transform = `translate(${v.x}px,${v.y}px) scale(${v.z})`; area.style.setProperty('--gz', v.z); area.style.backgroundPosition = `${v.x}px ${v.y}px`; area.style.backgroundSize = `${24 * v.z}px ${24 * v.z}px, ${24 * v.z}px ${24 * v.z}px, ${120 * v.z}px ${120 * v.z}px, ${120 * v.z}px ${120 * v.z}px`; }
    function toWorld(cx, cy) { const r = area.getBoundingClientRect(), v = view(); return [(cx - r.left - v.x) / v.z, (cy - r.top - v.y) / v.z]; }
    function fitAll() {
      const ns = G().nodes; if (!ns.length) return;
      const r = area.getBoundingClientRect();
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      ns.forEach(n => { const el = nodeEl(n.id), w = el ? el.offsetWidth : 170, hh = el ? el.offsetHeight : 120; x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x + w); y1 = Math.max(y1, n.y + hh); });
      const z = clamp(Math.min((r.width - 80) / (x1 - x0), (r.height - 80) / (y1 - y0)), 0.35, 1.25);
      Object.assign(view(), { z, x: (r.width - (x1 - x0) * z) / 2 - x0 * z, y: (r.height - (y1 - y0) * z) / 2 - y0 * z });
      applyView();
    }
    // simple layered auto layout (columns by depth)
    function tidy() {
      const g = G(), depth = {};
      const d = id => { if (id in depth) return depth[id]; depth[id] = 0; const nd = nodeById(id); let m = 0; for (const k in nd.in || {}) if (nd.in[k] != null && nodeById(nd.in[k])) m = Math.max(m, d(nd.in[k]) + 1); return (depth[id] = m); };
      g.nodes.forEach(n => d(n.id));
      const cols = {};
      g.nodes.forEach(n => { (cols[depth[n.id]] = cols[depth[n.id]] || []).push(n); });
      Object.keys(cols).forEach(c => cols[c].sort((a, b) => a.y - b.y).forEach((n, i) => { n.tx = c * 230; n.ty = i * 170 + (c % 2) * 30; }));
      animateTo(() => fitAll());
    }
    function animateTo(done) {
      const ns = G().nodes.filter(n => n.tx != null), t0 = performance.now(), from = ns.map(n => [n.x, n.y]), dur = RM.matches ? 1 : 520;
      const stp = now => {
        const t = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - t, 3);
        ns.forEach((n, i) => { n.x = Math.round(from[i][0] + (n.tx - from[i][0]) * e); n.y = Math.round(from[i][1] + (n.ty - from[i][1]) * e); const el = nodeEl(n.id); if (el) el.style.translate = n.x + 'px ' + n.y + 'px'; });
        if (t < 1) requestAnimationFrame(stp); else { ns.forEach(n => { delete n.tx; delete n.ty; }); if (done) done(); }
      };
      requestAnimationFrame(stp);
    }

    /* ---------- node DOM ---------- */
    const nodeEl = id => layer.querySelector('.nd[data-id="' + id + '"]');
    function build() {
      layer.textContent = '';
      G().nodes.forEach(nd => layer.append(nodeDom(nd)));
      markSel();
    }
    function nodeDom(nd) {
      const def = NT[nd.type] || { inputs: [], label: nd.type, icon: '' };
      const el = h('div', { class: 'nd' + (nd.bypass ? ' byp' : '') + (G().solo === nd.id ? ' solo' : '') + (nd.type === 'out' ? ' nd-out' : ''), 'data-id': nd.id, tabindex: '0', role: 'group', 'aria-label': NODES.label(nd) });
      el.style.translate = nd.x + 'px ' + nd.y + 'px';
      el.style.setProperty('--nc', colOf(nd));
      const solo = h('button', { type: 'button', class: 'nd-b solo-b', title: tr('Nur diesen Knoten ansehen (S)'), 'aria-label': tr('Nur diesen Knoten ansehen'), 'aria-pressed': String(G().solo === nd.id) }, DotIcons.el('solo'));
      solo.onclick = e => { e.stopPropagation(); G().solo = G().solo === nd.id ? null : nd.id; build(); invalidate(); };
      const byp = h('button', { type: 'button', class: 'nd-b', title: tr('Überbrücken (M)'), 'aria-label': tr('Überbrücken'), 'aria-pressed': String(!!nd.bypass) }, DotIcons.el('power'));
      byp.onclick = e => { e.stopPropagation(); if (nd.type !== 'stfx' && own()) { const n2 = nodeById(nd.id); n2.bypass = !n2.bypass; invalidate(); return; } nd.bypass = !nd.bypass; el.classList.toggle('byp', nd.bypass); byp.setAttribute('aria-pressed', String(nd.bypass)); invalidate(); };
      const head = h('header', { class: 'nd-h' }, h('i', { class: 'nd-ic' }, DotIcons.el(DotIcons.node(nd.type))), h('b', { class: NODES.label(nd).length > 11 ? 'nd-long' : null, text: NODES.label(nd), title: NODES.label(nd) }), nd.type !== 'out' ? solo : null, nd.type !== 'out' ? byp : null);
      const th = h('canvas', { class: 'nd-th', width: 128, height: 72 });
      const ins = h('div', { class: 'ins' }, def.inputs.map(p => h('span', { class: 'port in' + (nd.in && nd.in[p] != null ? ' on' : ''), 'data-port': p, title: PORT_LABEL[p] || p }, h('i'), h('em', { text: PORT_LABEL[p] || p }))));
      const outP = nd.type === 'out' ? h('span', { class: 'port-ghost' }) : h('span', { class: 'port out', title: tr('Ausgang – zu einem Eingang ziehen') }, h('em', { text: tr('Ausgang') }), h('i'));
      el.append(head, th, h('div', { class: 'nd-ports' }, ins, outP), h('i', { class: 'nd-err', hidden: true }));
      if (nd.type === 'out') el.append(h('small', { class: 'nd-note', text: tr('Was hier ankommt, siehst du in der Vorschau und im Export.') }));
      return el;
    }
    function markSel() { $$('.nd', layer).forEach(el => el.classList.toggle('sel', +el.dataset.id === st.sel)); }
    function selNode(id) { st.sel = id; markSel(); buildInspector(); A.labSelChanged && A.labSelChanged(); }
    function wiggle(el) { if (!el || RM.matches) return; el.classList.remove('wiggle'); void el.offsetWidth; el.classList.add('wiggle'); }

    /* ---------- pointer interaction ---------- */
    area.addEventListener('pointerdown', e => {
      st.idleT = performance.now(); unbloom();
      if (e.target.closest('.lab-tools, .lab-pal, .lab-hint')) return;
      const port = e.target.closest('.port'), ndEl = e.target.closest('.nd');
      area.setPointerCapture(e.pointerId);
      if (port && ndEl) {
        const id = +ndEl.dataset.id;
        if (port.classList.contains('out')) { st.drag = { wire: true, from: id, x: e.clientX, y: e.clientY }; return; }
        // pick up an existing connection from an input
        own(); const nd = nodeById(id), p = port.dataset.port, src = nd.in && nd.in[p];
        if (src != null) { delete nd.in[p]; invalidate(); build(); st.drag = { wire: true, from: src, x: e.clientX, y: e.clientY }; }
        return;
      }
      if (ndEl && !e.target.closest('button')) {
        const id = +ndEl.dataset.id, nd = nodeById(id);
        if (st.sel !== id) selNode(id);
        st.drag = { node: id, ox: nd.x, oy: nd.y, x: e.clientX, y: e.clientY, moved: false, dirs: [], lastDx: 0 };
        ndEl.classList.add('lift');
        return;
      }
      if (!ndEl) { const v = view(); st.drag = { pan: true, x: e.clientX, y: e.clientY, vx: v.x, vy: v.y, click: true }; area.classList.add('panning'); }
    });
    area.addEventListener('pointermove', e => {
      st.mouse = [e.clientX, e.clientY];
      const d = st.drag; if (!d) return;
      if (d.pan) { const v = view(); v.x = d.vx + e.clientX - d.x; v.y = d.vy + e.clientY - d.y; if (Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > 4) d.click = false; applyView(); return; }
      if (d.node != null) {
        const nd = nodeById(d.node), z = view().z, dx = (e.clientX - d.x) / z, dy = (e.clientY - d.y) / z;
        nd.x = Math.round(d.ox + dx); nd.y = Math.round(d.oy + dy); d.moved = true;
        if (e.shiftKey) { nd.x = Math.round(nd.x / 24) * 24; nd.y = Math.round(nd.y / 24) * 24; }
        const el = nodeEl(d.node); el.style.translate = nd.x + 'px ' + nd.y + 'px';
        // shake detection: many direction changes in a short time -> mutate
        const mx = e.movementX || 0;
        if (Math.abs(mx) > 6 && Math.sign(mx) !== Math.sign(d.lastDx || 0)) { const now = performance.now(); d.dirs.push(now); d.dirs = d.dirs.filter(t => now - t < 700); if (d.dirs.length >= 6) { d.dirs = []; shakeMutate(nd); } }
        if (Math.abs(mx) > 6) d.lastDx = mx;
        st.hoverCable = insertable(nd) ? cableNear(el) : null;
        return;
      }
      if (d.wire) { d.cx = e.clientX; d.cy = e.clientY; const port = document.elementFromPoint(e.clientX, e.clientY); $$('.port.hot', layer).forEach(p => p.classList.remove('hot')); const pp = port && port.closest('.port.in'); if (pp) pp.classList.add('hot'); }
    });
    area.addEventListener('pointerup', e => {
      const d = st.drag; st.drag = null; area.classList.remove('panning');
      $$('.nd.lift', layer).forEach(el => el.classList.remove('lift'));
      if (!d) return;
      if (d.pan && d.click) { if (st.sel != null) selNode(null); return; }
      if (d.node != null && d.moved) {
        const hk = st.hoverCable; st.hoverCable = null;
        const c = hk && (st.paths || []).find(q => q.key === hk), nd = nodeById(d.node);
        if (c && nd && insertable(nd)) { // splice the dropped node into that cable
          const tn = nodeById(c.to), ins = NODES.inputsOf(nd);
          if (tn && ins.length && connect(c.from, nd.id, ins[0])) { delete tn.in[c.port]; if (!connect(nd.id, c.to, c.port)) tn.in[c.port] = c.from; build(); spark(e.clientX, e.clientY); toast(tr('Eingefügt')); }
        }
        invalidate(); return;
      }
      if (d.wire) {
        $$('.port.hot', layer).forEach(p => p.classList.remove('hot'));
        const t = document.elementFromPoint(e.clientX, e.clientY), port = t && t.closest('.port.in'), ndEl = t && t.closest('.nd');
        if (port && ndEl) { if (connect(d.from, +ndEl.dataset.id, port.dataset.port)) { build(); spark(e.clientX, e.clientY); } return; }
        if (ndEl) { // dropped on a node body: first free input
          const nd = nodeById(+ndEl.dataset.id), ins = NODES.inputsOf(nd), p = ins.find(q => !(nd.in && nd.in[q] != null)) || ins[0];
          if (p && connect(d.from, nd.id, p)) { build(); spark(e.clientX, e.clientY); }
          return;
        }
        // dropped on empty space: open the palette there and connect the new node
        if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 20) openPalette(e.clientX, e.clientY, d.from);
      }
    });
    area.addEventListener('dblclick', e => { if (!e.target.closest('.nd, .lab-tools, .lab-pal')) openPalette(e.clientX, e.clientY); });
    area.addEventListener('wheel', e => {
      e.preventDefault();
      const v = view(), r = area.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
      const z2 = clamp(v.z * Math.exp(-e.deltaY * 0.0015), 0.25, 2.2), f = z2 / v.z;
      v.x = mx - (mx - v.x) * f; v.y = my - (my - v.y) * f; v.z = z2; applyView();
    }, { passive: false });
    labEl.addEventListener('keydown', e => {
      if (e.target.closest('input, select, textarea')) return;
      if (e.key === 'Escape' && !st.palette && st.sel != null) { selNode(null); e.preventDefault(); return; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && st.sel != null && nodeById(st.sel) && nodeById(st.sel).type !== 'out') { removeNode(st.sel); e.preventDefault(); }
      else if ((e.key === ' ' || e.key === 'Tab') && !st.palette) { const m = st.mouse || [area.getBoundingClientRect().left + 200, area.getBoundingClientRect().top + 160]; openPalette(m[0], m[1]); e.preventDefault(); }
      else if (e.key === 'd' && (e.ctrlKey || e.metaKey) && st.sel != null) { duplicate(st.sel); e.preventDefault(); }
      else if (e.key === 'm' && st.sel != null) { let nd = nodeById(st.sel); if (nd && nd.type !== 'out') { if (nd.type !== 'stfx' && own()) nd = nodeById(st.sel); nd.bypass = !nd.bypass; build(); invalidate(); } }
      else if (e.key === 's' && !e.ctrlKey && st.sel != null) { G().solo = G().solo === st.sel ? null : st.sel; build(); invalidate(); }
      else if (e.key === 'f') fitAll();
      else if (e.key === 'x' && st.sel != null) { mutate(nodeById(st.sel), 0.25); }
    });

    function spark(x, y) {
      if (RM.matches) return;
      const r = area.getBoundingClientRect();
      for (let i = 0; i < 9; i++) {
        const s = h('i', { class: 'spark' }); const a = i / 9 * Math.PI * 2, dist = 18 + Math.random() * 22;
        s.style.left = (x - r.left) + 'px'; s.style.top = (y - r.top) + 'px'; s.style.setProperty('--dx', Math.cos(a) * dist + 'px'); s.style.setProperty('--dy', Math.sin(a) * dist + 'px');
        area.append(s); setTimeout(() => s.remove(), 520);
      }
    }

    /* ---------- mutate / randomise ---------- */
    function mutate(nd, amt) {
      if (!nd) return;
      const ps = NODES.paramsOf(nd);
      ps.forEach(q => {
        if (q.min == null || (q.k === 'seed' && Math.random() < 0.5)) return;
        const v = nd.p[q.k]; if (typeof v !== 'number') return;
        const span = q.max - q.min; let x = v + (Math.random() * 2 - 1) * span * amt;
        x = clamp(Math.round(x / q.step) * q.step, q.min, q.max); nd.p[q.k] = +x.toFixed(4);
      });
      if (nd.type === 'draw') nd.p.seed = 1 + (Math.random() * 99 | 0);
      invalidate(); buildInspector(); wiggle(nodeEl(nd.id));
    }
    function shakeMutate(nd) { mutate(nd, 0.3); toast([tr('Geschüttelt, nicht gerührt.'), tr('Wackelpudding-Modus: Werte neu gemischt.'), tr('Schüttel mich!')][Math.random() * 3 | 0]); }
    const pick = a => a[Math.random() * a.length | 0];
    function randomGraph() {
      const g = G();
      g.nodes.forEach(n => eng.dropNodeTargets(n.id));
      g.nodes = []; g.solo = null; st.sel = null;
      Object.keys(S().mod).forEach(k => { if (k.startsWith('graph.')) delete S().mod[k]; });
      const P = root.DotPattern, fxIds = D.FX.map(f => f.id).filter(id => !['geo', 'frame', 'memory', 'cvd', 'echo', 'linie', 'aufbau'].includes(id));
      const src = Math.random() < 0.55 ? addNode('source', 0, 0) : addNode('pattern', 0, 0);
      if (src.type === 'pattern' && P) { src.p.type = pick(P.TYPES)[0]; src.p.seed = Math.random() * 100 | 0; }
      let cur = src, x = 230;
      const chain = 2 + (Math.random() * 3 | 0);
      for (let i = 0; i < chain; i++) {
        const r = Math.random(); let nd;
        if (r < 0.28) { nd = addNode('style', x, 0); const modes = ['halftone', 'raster', 'ascii', 'mosaic', 'contour', 'shapes']; nd.p.style.mode = pick(modes); const pal = pick(D.PALETTES); nd.p.col.colors = pal[3].slice(); nd.p.col.mode = pal[2]; nd.p.col.key = pal[0]; }
        else if (r < 0.45) { nd = addNode('gradmap', x, 0); nd.p.grad = pick(D.GRADIENTS)[0]; }
        else { nd = addNode('fx', x, 0, pick(fxIds)); mutate(nd, 0.15); }
        nd.in.in = cur.id; cur = nd; x += 230;
      }
      if (Math.random() < 0.6 && P) {
        const pt = addNode('pattern', x - 230, 190); pt.p.type = pick(P.TYPES)[0]; pt.p.seed = Math.random() * 100 | 0;
        const mx = addNode('mix', x, 60); mx.p.mode = pick(['screen', 'overlay', 'difference', 'multiply', 'soft', 'lumakey']); mx.p.amt = 0.5 + Math.random() * 0.5;
        mx.in.a = cur.id; mx.in.b = pt.id; cur = mx; x += 230;
      }
      const o = addNode('out', x, 0); o.in.in = cur.id;
      g.nodes.forEach(n => { st.grow[n.id + ':in'] = st.grow[n.id + ':a'] = st.grow[n.id + ':b'] = performance.now() + n.x; });
      build(); invalidate(); setTimeout(tidy, 30); buildInspector();
    }

    /* ---------- palette (add node) ---------- */
    function paletteEntries() {
      const list = [];
      Object.keys(NT).forEach(t => { if (t === 'fx' || NT[t].hidden) return; const d = NT[t]; list.push({ type: t, label: tr(d.label), cat: tr(d.cat), ic: DotIcons.node(t), hint: tr(d.hint || ''), de: d.label + ' ' + d.cat + ' ' + (d.hint || '') }); });
      D.FX.forEach(f => list.push({ type: 'fx', extra: f.id, label: tr(f.label), cat: tr('Effekte') + ' · ' + tr(f.cat), ic: 'n_fx', hint: '', de: f.label + ' ' + f.cat }));
      return list;
    }
    function openPalette(cx, cy, fromId, mid) {   /* mid: neuer Knoten mittig im sichtbaren Feld statt unter der Suchbox (Stufe 14 D2B, B2-16) */
      closePalette();
      const r = area.getBoundingClientRect(), wpos = toWorld(cx, cy), mpos = mid ? toWorld(r.left + r.width / 2, r.top + r.height / 2) : null;
      const box = h('div', { class: 'lab-pal', role: 'dialog', 'aria-label': tr('Knoten hinzufügen') });
      const q = h('input', { type: 'text', placeholder: tr('Knoten suchen … (Pfeile, Eingabetaste)'), 'aria-label': tr('Knoten suchen') });
      const ul = h('div', { class: 'lp-list', role: 'listbox' });
      box.append(h('div', { class: 'lp-h' }, h('b', { text: tr('+ KNOTEN') }), h('small', { text: tr('Leertaste / Doppelklick') })), q, ul);
      box.style.left = clamp(cx - r.left, 8, r.width - 300) + 'px'; box.style.top = clamp(cy - r.top, 8, r.height - 380) + 'px';
      area.append(box);
      let items = [], ix = 0;
      const all = paletteEntries();
      const add = it => {
        closePalette();
        if (it.egg) { it.egg(wpos); return; }
        const sp = mpos ? freeSpot(mpos[0] - 86, mpos[1] - 95) : freeSpot(wpos[0] - 60, wpos[1] - 30), nd = addNode(it.type, sp[0], sp[1], it.extra); if (!nd) return;
        if (fromId != null) { const ins = NODES.inputsOf(nd); if (ins.length) connect(fromId, nd.id, ins[0]); }
        build(); selNode(nd.id); invalidate();
        const el = nodeEl(nd.id); if (el && !RM.matches) { el.classList.add('pop'); setTimeout(() => el.classList.remove('pop'), 600); }
      };
      const render = () => {
        const s = q.value.trim().toLowerCase();
        items = all.filter(it => !s || (it.label + ' ' + it.cat + ' ' + it.hint + ' ' + (it.de || '')).toLowerCase().includes(s));
        if (/^(kaffee|coffee|pause)$/.test(s)) items.unshift({ label: tr('Kaffeefleck'), cat: tr('Geheim'), ic: 'n_other', egg: coffee });
        if (/^(42|antwort)$/.test(s)) items.unshift({ label: tr('Die Antwort'), cat: tr('Geheim'), ic: 'n_other', egg: () => toast(tr('… ist 42. Aber was war die Frage?')) });
        ix = Math.min(ix, Math.max(0, items.length - 1));
        ul.textContent = '';
        let lastCat = '';
        items.forEach((it, i) => {
          if (it.cat !== lastCat) { ul.append(h('small', { class: 'lp-cat', text: it.cat })); lastCat = it.cat; }
          const b = h('button', { type: 'button', class: 'lp-it' + (i === ix ? ' on' : ''), role: 'option', 'aria-selected': String(i === ix) }, h('i', {}, DotIcons.el(it.ic || 'n_other')), h('span', { text: it.label }));
          b.style.setProperty('--nc', tok('--fix-ink'));
          b.onclick = () => add(it); b.onmouseenter = () => { ix = i; $$('.lp-it', ul).forEach((x, j) => x.classList.toggle('on', j === i)); };
          ul.append(b);
        });
      };
      q.addEventListener('input', () => { ix = 0; render(); });
      q.addEventListener('keydown', e => {
        if (e.key === 'ArrowDown') { ix = Math.min(items.length - 1, ix + 1); render(); e.preventDefault(); const on = $('.lp-it.on', ul); if (on) on.scrollIntoView({ block: 'nearest' }); }
        else if (e.key === 'ArrowUp') { ix = Math.max(0, ix - 1); render(); e.preventDefault(); const on = $('.lp-it.on', ul); if (on) on.scrollIntoView({ block: 'nearest' }); }
        else if (e.key === 'Enter' && items[ix]) add(items[ix]);
        else if (e.key === 'Escape') closePalette();
        e.stopPropagation();
      });
      render(); st.palette = box; setTimeout(() => q.focus(), 0);
      setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
    }
    function outside(e) { if (st.palette && !st.palette.contains(e.target)) closePalette(); }
    function closePalette() { if (st.palette) { st.palette.remove(); st.palette = null; document.removeEventListener('pointerdown', outside, true); } }
    function coffee(w) {
      const nd = addNode('shape', w[0], w[1]); Object.assign(nd.p, { shape: 'blob', size: 0.34, fill: 'stroke', line: 9, color: '#6b4226', color2: '#6b4226', x: 0.62, y: 0.4, count: 1 });
      build(); selNode(nd.id); invalidate(); toast(tr('Ein Kaffeefleck. Pause gefällig? Der Pausenraum ist nebenan.'));
    }

    /* ---------- cables ---------- */
    function portPos(el, sel) { const p = el && el.querySelector(sel); if (!p) return null; const i = p.querySelector('i') || p, r = i.getBoundingClientRect(), a = area.getBoundingClientRect(); return [r.left + r.width / 2 - a.left, r.top + r.height / 2 - a.top]; }
    let cableSeed = s => { let x = 0; for (const ch of s) x = (x * 31 + ch.charCodeAt(0)) | 0; return Math.abs(x % 997) + 1; };
    function route(p0, p1, kind, key, now) {
      const pts = [], dx = p1[0] - p0[0], dy = p1[1] - p0[1], dist = Math.hypot(dx, dy), N = clamp(Math.round(dist / 9), 10, 72);
      // jelly wobble: the middle lags behind when nodes move
      const v0 = view(), w = st.wob[key] || (st.wob[key] = { mx: ((p0[0] + p1[0]) / 2 - v0.x) / v0.z, my: ((p0[1] + p1[1]) / 2 - v0.y) / v0.z, ox: 0, oy: 0, vx: 0, vy: 0 });
      if (!RM.matches && !ORGANIC[G().cable] && G().cable !== 'mixed') {
        const v = view(), mx = ((p0[0] + p1[0]) / 2 - v.x) / v.z, my = ((p0[1] + p1[1]) / 2 - v.y) / v.z;
        w.vx -= (mx - w.mx) * 0.55; w.vy -= (my - w.my) * 0.55; w.mx = mx; w.my = my;
        w.vx += -w.ox * 0.12; w.vy += -w.oy * 0.12; w.vx *= 0.86; w.vy *= 0.86; w.ox = clamp(w.ox + w.vx, -80, 80); w.oy = clamp(w.oy + w.vy, -80, 80);
      }
      for (let i = 0; i <= N; i++) {
        const t = i / N; let x, y;
        if (kind === 'straight') { x = p0[0] + dx * t; y = p0[1] + dy * t; }
        else if (kind === 'orth') {
          const xm = p0[0] + Math.max(30, dx / 2), L1 = Math.abs(xm - p0[0]), L2 = Math.abs(dy), L3 = Math.abs(p1[0] - xm), L = L1 + L2 + L3 || 1, s = t * L;
          if (s < L1) { x = p0[0] + (xm - p0[0]) * (s / (L1 || 1)); y = p0[1]; } else if (s < L1 + L2) { x = xm; y = p0[1] + dy * ((s - L1) / (L2 || 1)); } else { x = xm + (p1[0] - xm) * ((s - L1 - L2) / (L3 || 1)); y = p1[1]; }
        } else if (kind === 'hang') { x = p0[0] + dx * t; y = p0[1] + dy * t + Math.sin(Math.PI * t) * (dist * 0.22 + 20); }
        else { const hx = Math.max(50, Math.abs(dx) * 0.5), a = 1 - t; x = a * a * a * p0[0] + 3 * a * a * t * (p0[0] + hx) + 3 * a * t * t * (p1[0] - hx) + t * t * t * p1[0]; y = a * a * a * p0[1] + 3 * a * a * t * p0[1] + 3 * a * t * t * p1[1] + t * t * t * p1[1]; }
        const s = Math.sin(Math.PI * t);
        pts.push([x + w.ox * s * view().z, y + w.oy * s * view().z, 0.75 + 0.25 * s]);
      }
      return pts;
    }
    /* ---------- organic cables: dark, futuristic line art that spreads out once, then rests ---------- */
    const ORGANIC = { thorn: 1, mycel: 1, sigil: 1, vein: 1, bone: 1 };
    function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
    function tint(hexc, k) { // pull a category colour towards pale bone, keep a hint of hue
      const n = parseInt(hexc.slice(1), 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255, br = [214, 222, 232];
      return `rgb(${Math.round(r * k + br[0] * (1 - k))},${Math.round(g * k + br[1] * (1 - k))},${Math.round(b * k + br[2] * (1 - k))})`;
    }
    function organic(ctx, pts, flavor, colA, seed, grow, z) {
      const n = pts.length; if (n < 2) return;
      const L = [0]; for (let i = 1; i < n; i++) L[i] = L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      const total = L[n - 1] || 1;
      const at = s => { let i = 1; while (i < n - 1 && L[i] < s) i++; const t = (s - L[i - 1]) / ((L[i] - L[i - 1]) || 1), a = pts[i - 1], b = pts[i]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(b[1] - a[1], b[0] - a[0])]; };
      const R = mulberry(seed * 7919 + 13), ink = tint(colA, 0.14), ink2 = tint(colA, 0.5);
      const sp = clamp(grow / 0.55, 0, 1), spLen = sp * total;
      ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      // spine: tapered, slightly uneven, with a dark halo for depth
      const W0 = (flavor === 'mycel' ? 1.4 : flavor === 'bone' ? 3.2 : 2.3) * z;
      const spine = (lw, col, off) => {
        let prev = null;
        for (let s = 0; s <= spLen; s += 3 * z) {
          const p = at(s), f = s / total, w = lw * (0.45 + 0.75 * Math.sin(Math.PI * Math.min(1, f * 1.05 + 0.04)) + 0.12 * Math.sin(s * 0.09 + seed));
          if (prev) { ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(p[0], p[1]); ctx.lineWidth = Math.max(0.4, w + off); ctx.strokeStyle = col; ctx.stroke(); }
          prev = p;
        }
      };
      spine(W0, 'rgba(20,18,16,.45)', 3 * z);
      spine(W0, ink, 0);
      if (flavor === 'bone') { // vertebrae ridges along the spine
        for (let s = 10 * z; s < spLen; s += 9 * z) { const p = at(s), nx = -Math.sin(p[2]), ny = Math.cos(p[2]), r = (2.2 + Math.sin(s * 0.05) * 0.8) * z; ctx.beginPath(); ctx.moveTo(p[0] - nx * r * 1.6, p[1] - ny * r * 1.6); ctx.lineTo(p[0] + nx * r * 1.6, p[1] + ny * r * 1.6); ctx.lineWidth = 1.1 * z; ctx.strokeStyle = ink; ctx.stroke(); }
      }
      if (flavor === 'sigil' || flavor === 'vein') { // a hairline twin that weaves around the spine
        ctx.beginPath(); let first = true;
        for (let s = 0; s <= spLen; s += 4 * z) { const p = at(s), nx = -Math.sin(p[2]), ny = Math.cos(p[2]), o = Math.sin(s / (14 * z) + seed) * 4.5 * z * Math.sin(Math.PI * s / total); first ? ctx.moveTo(p[0] + nx * o, p[1] + ny * o) : ctx.lineTo(p[0] + nx * o, p[1] + ny * o); first = false; }
        ctx.lineWidth = 0.7 * z; ctx.strokeStyle = ink2; ctx.globalAlpha = 0.7; ctx.stroke(); ctx.globalAlpha = 1;
      }
      // branches sprout behind the growing tip and spread outwards
      const gap = (flavor === 'mycel' ? 12 : flavor === 'sigil' ? 24 : flavor === 'bone' ? 13 : 30) * z;
      const prob = flavor === 'mycel' ? 0.85 : flavor === 'bone' ? 1 : 0.75;
      let side = R() < 0.5 ? 1 : -1;
      for (let s = gap * 0.9; s < total - gap * 0.5; s += flavor === 'bone' ? gap : gap * (0.6 + R() * 0.8)) {
        const r1 = R(), r2 = R(), r3 = R();
        if (r1 > prob) continue;
        const f = s / total, bg = clamp((grow - f * 0.55) / 0.45, 0, 1); if (bg <= 0) continue;
        side = flavor === 'mycel' ? (r2 < 0.5 ? 1 : -1) : -side;
        const p = at(s), mid = Math.sin(Math.PI * f), e = bg < 1 ? 1 - Math.pow(1 - bg, 3) : 1;
        if (flavor === 'bone') { // paired ribs, length breathing along the spine
          const rl = (8 + 16 * Math.abs(Math.sin(f * Math.PI * 3 + seed))) * z * (0.5 + 0.7 * mid) * e;
          [1, -1].forEach(sd => blade(ctx, curvePts(p[0], p[1], p[2] + sd * 1.25, rl, sd * -0.09, 7), W0 * 0.55, ink));
          continue;
        }
        const big = flavor === 'thorn' && r3 < 0.22;
        const len = (flavor === 'mycel' ? 12 + r2 * 26 : flavor === 'sigil' ? 16 + r2 * 34 : flavor === 'vein' ? 18 + r2 * 34 : 22 + r2 * 40) * z * (0.45 + 0.75 * mid) * (big ? 1.9 : 1) * e;
        branch(ctx, p[0], p[1], p[2] + side * (flavor === 'thorn' ? 0.5 + r3 * 0.5 : 0.6 + r3 * 0.6), len, W0 * 0.9, flavor, side, R, ink, ink2, z, 0, big);
      }
      // a few sensor lights once the growth has finished
      if (grow >= 1 && flavor !== 'bone') { ctx.fillStyle = ink2; const p = at(total * 0.5); ctx.beginPath(); ctx.arc(p[0], p[1], 1.7 * z, 0, 7); ctx.fill(); }
      ctx.restore();
    }
    // polyline that bends a little more with every step
    function curvePts(x, y, ang, len, curl, steps, accel) {
      const out = [[x, y]], st2 = len / steps;
      for (let i = 0; i < steps; i++) { ang += curl; curl *= accel || 1; x += Math.cos(ang) * st2; y += Math.sin(ang) * st2; out.push([x, y]); }
      out.ang = ang; return out;
    }
    // tapered filled blade along a polyline
    function blade(ctx, pts, w, col) {
      const n = pts.length; if (n < 2) return;
      const lft = [], rgt = [];
      for (let i = 0; i < n; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d;
        const ww = w * Math.pow(1 - i / (n - 1), 0.85) * 0.5;
        lft.push([pts[i][0] + nx * ww, pts[i][1] + ny * ww]); rgt.push([pts[i][0] - nx * ww, pts[i][1] - ny * ww]);
      }
      ctx.beginPath(); ctx.moveTo(lft[0][0], lft[0][1]); lft.forEach(p => ctx.lineTo(p[0], p[1])); for (let i = n - 1; i >= 0; i--) ctx.lineTo(rgt[i][0], rgt[i][1]); ctx.closePath();
      ctx.fillStyle = col; ctx.fill();
    }
    function branch(ctx, x, y, ang, len, w, flavor, side, R, ink, ink2, z, depth, big) {
      if (len < 2 * z) return;
      if (flavor === 'mycel') { // fine hairlines that fork like fungal threads
        const pts = curvePts(x, y, ang, len, (R() - 0.5) * 0.35, 8);
        ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.lineWidth = Math.max(0.35, (0.9 - depth * 0.25) * z); ctx.strokeStyle = depth ? ink2 : ink; ctx.globalAlpha = 0.85 - depth * 0.2; ctx.stroke(); ctx.globalAlpha = 1;
        if (depth < 2) for (let k = 0; k < 2; k++) if (R() < 0.55) { const q = pts[3 + (R() * 4 | 0)]; branch(ctx, q[0], q[1], ang + (R() < 0.5 ? 1 : -1) * (0.4 + R() * 0.5), len * 0.55, w, flavor, side, R, ink, ink2, z, depth + 1); }
        if (depth === 0 && R() < 0.35) { const e = pts[pts.length - 1]; ctx.fillStyle = ink2; ctx.beginPath(); ctx.arc(e[0], e[1], 1.2 * z, 0, 7); ctx.fill(); }
        return;
      }
      if (flavor === 'sigil') { // angular needle runes with side spikes
        let px = x, py = y, a = ang;
        const segs = 2 + (R() * 3 | 0);
        for (let i = 0; i < segs; i++) {
          const L2 = len / segs * (0.7 + R() * 0.6), pts = curvePts(px, py, a, L2, 0, 2);
          blade(ctx, pts.concat(i < segs - 1 ? [] : []), w * (1 - i / segs) + 0.6 * z, ink);
          const e = pts[pts.length - 1];
          if (depth < 1 && R() < 0.75) { const sd = R() < 0.5 ? 1 : -1; blade(ctx, curvePts(e[0], e[1], a + sd * (0.9 + R() * 0.6), L2 * (0.4 + R() * 0.5), 0, 2), w * 0.55, ink2); }
          px = e[0]; py = e[1]; a += side * (R() - 0.25) * 1.1;
        }
        if (R() < 0.4) { ctx.save(); ctx.translate(px, py); ctx.rotate(a); ctx.fillStyle = ink2; ctx.beginPath(); const d = 2.2 * z; ctx.moveTo(d, 0); ctx.lineTo(0, d * 0.6); ctx.lineTo(-d, 0); ctx.lineTo(0, -d * 0.6); ctx.closePath(); ctx.fill(); ctx.restore(); }
        return;
      }
      if (flavor === 'vein') { // forking veins, thinner every generation
        const pts = curvePts(x, y, ang, len * 0.55, side * 0.05, 6);
        blade(ctx, pts, w * (1 - depth * 0.3), depth ? ink2 : ink);
        const e = pts[pts.length - 1];
        if (depth < 3) { branch(ctx, e[0], e[1], pts.ang + 0.38 + R() * 0.2, len * 0.62, w * 0.62, flavor, side, R, ink, ink2, z, depth + 1); branch(ctx, e[0], e[1], pts.ang - 0.38 - R() * 0.2, len * 0.55, w * 0.62, flavor, -side, R, ink, ink2, z, depth + 1); }
        return;
      }
      // thorn: sweeping hooked blade, sometimes a big flourish that turns back and spirals out
      if (big) {
        const a1 = curvePts(x, y, ang, len * 0.55, side * 0.06, 10, 1.05), e = a1[a1.length - 1];
        const a2 = curvePts(e[0], e[1], a1.ang, len * 0.6, -side * 0.12, 14, 1.12);
        blade(ctx, a1.concat(a2.slice(1)), w * 1.25, ink);
        const q = a1[6]; blade(ctx, curvePts(q[0], q[1], ang - side * 0.8, len * 0.28, -side * 0.15, 6, 1.2), w * 0.6, ink2);
        return;
      }
      const pts = curvePts(x, y, ang, len, side * (0.05 + R() * 0.05), 12, 1.16);
      blade(ctx, pts, w, ink);
      if (depth < 1 && R() < 0.55) { const q = pts[4]; branch(ctx, q[0], q[1], ang - side * (0.7 + R() * 0.4), len * 0.38, w * 0.55, flavor, -side, R, ink, ink2, z, depth + 1); }
    }
    function drawCable(pts, style, colA, seed, now, grow, z) {
      if (ORGANIC[style]) { organic(wctx, pts, style, colA, seed, grow, z); if (st.bloom) bloomOn(pts, seed, z); return; }
      const DS = root.DotStrokes, t = now / 1000;
      if (style !== 'bezier' && DS) {
        try { DS.drawPath(wctx, pts, Object.assign(DS.defaults(style), { style, color: colA, color2: tok('--paper'), width: clamp((DS.defaults(style).width || 6) * 0.45, 2.5, 9) * z, seed, time: RM.matches ? 0 : t, grow, _u: z * 0.9 })); } catch (e) { style = 'bezier'; }
      }
      if (style === 'bezier' || !DS) {
        wctx.save(); wctx.lineCap = 'round'; wctx.lineJoin = 'round';
        const n = Math.max(2, Math.round(pts.length * grow));
        wctx.beginPath(); pts.slice(0, n).forEach((p, i) => i ? wctx.lineTo(p[0], p[1]) : wctx.moveTo(p[0], p[1]));
        wctx.strokeStyle = 'rgba(0,0,0,.45)'; wctx.lineWidth = 6 * z; wctx.stroke();
        wctx.strokeStyle = colA; wctx.lineWidth = 2.6 * z; wctx.stroke();
        wctx.restore();
      }
      // data flowing along the cable
      if (grow >= 1 && !RM.matches) {
        wctx.save(); wctx.fillStyle = colA;
        for (let k = 0; k < 3; k++) {
          const f = ((t * 0.45 + k / 3 + seed * 0.013) % 1), i = Math.min(pts.length - 1, Math.floor(f * (pts.length - 1)));
          wctx.beginPath(); wctx.arc(pts[i][0], pts[i][1], 2.6 * z, 0, Math.PI * 2); wctx.fill();
          wctx.fillStyle = tok('--paper'); wctx.beginPath(); wctx.arc(pts[i][0], pts[i][1], 1.1 * z, 0, Math.PI * 2); wctx.fill(); wctx.fillStyle = colA;
        }
        wctx.restore();
      }
      if (st.bloom) bloomOn(pts, seed, z);
    }
    // idle easter egg: little flowers sprout on the cables
    function bloomOn(pts, seed, z) {
      const age = Math.min(1, (performance.now() - st.bloom) / 2500);
      wctx.save();
      for (let i = 1; i < 4; i++) {
        const p = pts[Math.floor(pts.length * (i / 4 + (seed % 7) * 0.01))]; if (!p) continue;
        const r = (3 + (seed * i) % 3) * z * age, cols = [tok('--ink2'), tok('--paper3'), tok('--paper')];
        wctx.fillStyle = cols[(seed + i) % 3];
        for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2 + seed; wctx.beginPath(); wctx.arc(p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r, r * 0.7, 0, 7); wctx.fill(); }
        wctx.fillStyle = tok('--accent'); wctx.beginPath(); wctx.arc(p[0], p[1], r * 0.55, 0, 7); wctx.fill();
      }
      wctx.restore();
    }
    function unbloom() { if (st.bloom) { st.bloom = 0; } }
    let wireSig = '';
    // a node can be dropped onto a cable when it is still loose (no inputs used, nobody reads it)
    function insertable(nd) {
      if (!nd || nd.type === 'out' || !NODES.inputsOf(nd).length) return false;
      if (Object.values(nd.in || {}).some(v => v != null)) return false;
      return !G().nodes.some(o => Object.values(o.in || {}).includes(nd.id));
    }
    function cableNear(el) {
      // the cable has to run underneath the node card (plus a small margin); nearest to the centre wins
      const r = area.getBoundingClientRect(), b = el.getBoundingClientRect(), m = 10;
      const x0 = b.left - r.left - m, x1 = b.right - r.left + m, y0 = b.top - r.top - m, y1 = b.bottom - r.top + m, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      let best = null, bd = Infinity;
      for (const c of st.paths || []) for (const p of c.pts) { if (p[0] < x0 || p[0] > x1 || p[1] < y0 || p[1] > y1) continue; const dd = Math.hypot(p[0] - cx, p[1] - cy); if (dd < bd) { bd = dd; best = c.key; } }
      return best;
    }
    function drawWires(now) {
      const dpr = Math.min(2, devicePixelRatio || 1), r = area.getBoundingClientRect();
      { const g0 = G(), v0 = view(), stat = (ORGANIC[g0.cable] || g0.cable === 'mixed') && !Object.keys(st.grow).length && !(st.drag && st.drag.wire) && !st.bloom && !st.hoverCable;
        const sig = stat ? [r.width, r.height, v0.x, v0.y, v0.z, g0.cable, g0.route, g0.nodes.map(n => n.id + ':' + n.x + ',' + n.y + JSON.stringify(n.in)).join('|'), layer.childElementCount].join(';') : '';
        if (stat && sig === wireSig) return; wireSig = sig; }
      const W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
      if (wires.width !== W || wires.height !== H) { wires.width = W; wires.height = H; }
      wctx.setTransform(1, 0, 0, 1, 0, 0); wctx.clearRect(0, 0, W, H); wctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const g = G(), z = view().z, cab = g.cable || 'bezier', rt = g.route || 'curve';
      if (!st.bloom && now - st.idleT > 45000 && g.nodes.length > 2 && !RM.matches) st.bloom = now;
      const styles = Object.keys(ORGANIC); st.paths = [];
      g.nodes.forEach(nd => {
        const el = nodeEl(nd.id); if (!el) return;
        for (const port in nd.in || {}) {
          const from = nd.in[port]; if (from == null) continue;
          const fe = nodeEl(from); if (!fe) continue;
          const p0 = portPos(fe, '.port.out'), p1 = portPos(el, '.port.in[data-port="' + port + '"]'); if (!p0 || !p1) continue;
          const key = nd.id + ':' + port, seed = cableSeed(from + '>' + key);
          const fn = nodeById(from), style = cab === 'mixed' ? styles[seed % styles.length] : cab;
          const t0 = st.grow[key], grow = t0 ? clamp((now - t0) / (ORGANIC[style] ? 1700 : 700), 0, 1) : 1;
          if (t0 && grow >= 1) delete st.grow[key];
          const pts = route(p0, p1, rt, key, now); st.paths.push({ key, to: nd.id, port, from, pts });
          drawCable(pts, style, fn ? wireOf(fn) : tok('--ink'), seed, now, RM.matches ? 1 : grow, z);
          if (st.hoverCable === key) { wctx.save(); wctx.lineCap = 'round'; wctx.lineJoin = 'round'; wctx.setLineDash([2 * z, 6 * z]); wctx.strokeStyle = tok('--accent'); wctx.lineWidth = 3 * z; wctx.beginPath(); pts.forEach((p, i) => i ? wctx.lineTo(p[0], p[1]) : wctx.moveTo(p[0], p[1])); wctx.stroke(); wctx.restore(); }
        }
      });
      const d = st.drag;
      if (d && d.wire && d.cx != null) {
        const fe = nodeEl(d.from), p0 = portPos(fe, '.port.out');
        if (p0) { const p1 = [d.cx - r.left, d.cy - r.top], fn = nodeById(d.from); drawCable(route(p0, p1, rt, 'drag', now), cab === 'mixed' ? 'thorn' : cab, fn ? wireOf(fn) : tok('--ink'), 7, now, 1, z); }
      }
    }

    /* ---------- thumbnails & errors ---------- */
    /* Vorschaubild eines Knotens zeichnen; false, wenn es (noch) nichts zu zeigen gibt */
    function thumbOf(nd) {
      const el = nodeEl(nd.id); if (!el) return true;
      const cv = el.querySelector('.nd-th'), px = eng.nodeThumb(nd.id, 128, 72);
      const er = el.querySelector('.nd-err'), msg = eng.nodeErr && eng.nodeErr[nd.id]; er.hidden = !msg; if (msg) er.title = msg;
      if (!px) { cv.classList.add('empty'); return false; }
      cv.classList.remove('empty');
      const c2 = cv.getContext('2d'), im = c2.createImageData(128, 72);
      for (let y = 0; y < 72; y++) im.data.set(px.subarray((71 - y) * 512, (72 - y) * 512), y * 512);
      c2.putImageData(im, 0, 0);
      return true;
    }
    function updateThumbs(now) {
      /* Stufe 14 C4 (B1-22): neu angelegte oder frisch verbundene Knoten bekommen ihr Bild ohne Wartezeit (bis zu drei Sekunden lang jeden Takt versuchen) */
      Object.keys(st.fresh).forEach(id => { const nd = nodeById(+id); if (!nd || now > st.fresh[id] || thumbOf(nd)) delete st.fresh[id]; });
      if (now - st.thumbT < 140) return; st.thumbT = now;
      const ns = G().nodes; if (!ns.length) return;
      for (let c = 0; c < 3; c++) thumbOf(ns[st.thumbI++ % ns.length]);
    }

    /* ---------- inspector ---------- */
    const P = id => { const nd = nodeById(id); return nd && nd.base != null ? nd.base : 'graph.nd#' + id + '.'; };   // K1: gebundene Knoten schreiben direkt in den Studio-Pfad
    /* Auswahllisten aus Daten (Paare [Wert, Name], auch mit Gruppen [Name, [Paare]]): Namen uebersetzen */
    const tro = o => o.map(p => Array.isArray(p[1]) ? [trc(p[0]), tro(p[1])] : [p[0], trc(p[1])]);
    /* Reglernamen der Knoten: wo derselbe deutsche Text im Woerterbuch anders belegt ist (Wiederholen = Redo), gilt hier die Knotenfassung */
    const trn = s => (s === 'Wiederholen' && globalThis.I18n.lang === 'en' ? tr('Wiederholen (Knoten)') : tr(s));
    function paramUI(par, nd, params, base) {
      params.forEach(q => {
        const path = base + q.k;
        if (q.type === 'select') select(par, path, trn(q.label), q.options.length ? tro(q.options) : [['', '—']], () => { if (q.k === 'style' && nd.type === 'draw') { Object.assign(nd.p, root.DotStrokes.defaults(nd.p.style), { style: nd.p.style, strokes: nd.p.strokes, seed: nd.p.seed, bg: nd.p.bg }); buildInspector(); } if (nd.type === 'pattern' && q.k === 'type') buildInspector(); });
        else if (q.type === 'check') toggle(par, path, trn(q.label));
        else if (q.type === 'color') color(par, path, trn(q.label));
        else if (q.type === 'text') {
          const ta = h('textarea', { rows: 2, spellcheck: 'false', 'aria-label': tr(q.label) }); ta.value = getPath(S(), path) || '';
          ta.addEventListener('input', () => { setPath(S(), path, ta.value); invalidate(); });
          par.append(h('div', { class: 'row' }, h('label', { text: tr(q.label) }), ta));
        } else slider(par, path, trn(q.label), q.min, q.max, q.step, { def: q.def });
      });
    }
    function styleUI(par, nd) {
      const b = P(nd.id), s = nd.p.style;
      const modes = [['raster', tr('Raster')], ['ed', tr('Diffusion')], ['halftone', 'Halftone'], ['ascii', 'ASCII'], ['mosaic', tr('Mosaik')], ['contour', tr('Kontur')], ['shapes', trc('Formen')], ['sep', tr('Separation')], ['none', 'Pixel']];
      select(par, b + 'style.mode', tr('Stil'), modes, () => buildInspector());
      const m = s.mode;
      if (m === 'raster' || m === 'ed' || m === 'none') slider(par, b + 'style.px', tr('Pixelgröße'), 1, 24, 1, { def: 2 });
      if (m === 'raster') { select(par, b + 'style.algo', tr('Muster'), tro(D.ALGOS), () => buildInspector()); if (s.algo === 'custom' && root.DotCustom) root.DotCustom.matrixCard(par, s, { h, btn, changed: invalidate }); slider(par, b + 'style.spread', tr('Spreizung'), 0, 2, 0.01, { def: 1 }); slider(par, b + 'style.period', tr('Musterabstand'), 2, 40, 0.5, { def: 6 }); slider(par, b + 'style.angle', tr('Musterwinkel'), 0, 180, 1, { def: 0 }); }
      if (m === 'ed') select(par, b + 'style.ed.kernel', 'Kernel', tro(D.KERNELS));
      if (m === 'halftone') {
        select(par, b + 'style.ht.mode', tr('Druck'), [['mono', tr('Einfarbig')], ['color', tr('Bildfarben')], ['cmyk', 'CMYK'], ['rgb', 'RGB']]);
        select(par, b + 'style.ht.shape', tr('Punktform'), [['circle', tr('Kreis')], ['square', tr('Quadrat')], ['diamond', tr('Raute')], ['line', trc('Linie')], ['ellipse', tr('Ellipse')], ['cross', tr('Kreuz')], ['triangle', tr('Dreieck')], ['wave', tr('Welle')], ['ring', tr('Ring')]].concat(root.DotCustom ? [['custom', tr('Eigene (zeichnen)')]] : []), () => buildInspector());
        if (s.ht.shape === 'custom' && root.DotCustom) root.DotCustom.shapeCard(par, s.ht, { h, btn, changed: invalidate });
        slider(par, b + 'style.ht.cell', tr('Punktabstand'), 3, 48, 0.5, { def: 8 }); slider(par, b + 'style.ht.dot', tr('Punktgröße'), 0.2, 2, 0.01, { def: 1 }); slider(par, b + 'style.ht.angle', tr('Winkel'), 0, 180, 1, { def: 45 });
        slider(par, b + 'style.ht.rough', tr('Rauheit'), 0, 1, 0.01, { def: 0 }); slider(par, b + 'style.ht.mis', tr('Versatz'), 0, 1, 0.01, { def: 0 });
        color(par, b + 'style.ht.ink', tr('Tinte')); color(par, b + 'style.ht.paper', tr('Papier'));
      }
      if (m === 'ascii') { select(par, b + 'style.ascii.color', tr('Farbe'), [['fg', tr('Einfarbig')], ['source', tr('Bildfarben')], ['palette', tr('Palette')]]); slider(par, b + 'style.ascii.cell', tr('Zeichengröße'), 4, 40, 1, { def: 10 }); color(par, b + 'style.ascii.fg', trc('Zeichen')); color(par, b + 'style.ascii.bg', tr('Grund')); toggle(par, b + 'style.ascii.edges', tr('Kanten-Zeichen')); }
      if (m === 'mosaic') { select(par, b + 'style.mosaic.type', tr('Art'), [['square', tr('Quadrate')], ['hex', tr('Waben')], ['led', 'LED']]); slider(par, b + 'style.mosaic.cell', tr('Zellgröße'), 3, 60, 1, { def: 12 }); slider(par, b + 'style.mosaic.gap', tr('Fuge'), 0, 0.5, 0.01, { def: 0.12 }); color(par, b + 'style.mosaic.gapColor', tr('Fugenfarbe')); }
      if (m === 'contour') { select(par, b + 'style.contour.type', tr('Art'), [['topo', tr('Höhenlinien')], ['engrave', tr('Kupferstich')]]); slider(par, b + 'style.contour.levels', trc('Linien'), 2, 48, 1, { def: 16 }); slider(par, b + 'style.contour.width', tr('Strichstärke'), 0.3, 4, 0.05, { def: 1.2 }); slider(par, b + 'style.contour.flow', tr('Fließen'), -2, 2, 0.01, { def: 0 }); color(par, b + 'style.contour.ink', tr('Tinte')); color(par, b + 'style.contour.paper', tr('Papier')); }
      if (m === 'sep') { slider(par, b + 'style.sep.plates', tr('Platten'), 1, 5, 1, { def: 4 }); slider(par, b + 'style.sep.cell', tr('Punktabstand'), 3, 40, 0.5, { def: 9 }); slider(par, b + 'style.sep.mis', tr('Versatz'), 0, 8, 0.1, { def: 0.6 }); slider(par, b + 'style.sep.grain', tr('Körnung'), 0, 1, 0.01, { def: 0.35 }); color(par, b + 'style.sep.paper', tr('Papier')); }
      if (m === 'shapes') { slider(par, b + 'style.shapes.cell', tr('Zellgröße'), 4, 60, 1, { def: 14 }); slider(par, b + 'style.shapes.jitter', tr('Zufall'), 0, 1, 0.01, { def: 0 }); slider(par, b + 'style.shapes.swirl', tr('Wirbel'), 0, 1, 0.01, { def: 0 }); color(par, b + 'style.shapes.bg', tr('Grund')); }
      // palette chips
      const pg = group(par, tr('Palette'));
      const chips = h('div', { class: 'chips pal-chips' });
      D.PALETTES.forEach(pl => {
        const c = h('button', { type: 'button', class: 'chip pchip' + (nd.p.col.key === pl[0] ? ' on' : ''), title: tr(pl[1]) }, h('span', { class: 'sw' }, pl[3].slice(0, 6).map(x => { const i = h('i'); i.style.background = x; return i; })), h('em', { text: tr(pl[1]) }));
        c.onclick = () => { nd.p.col.key = pl[0]; nd.p.col.colors = pl[3].slice(); nd.p.col.mode = pl[2]; invalidate(); buildInspector(); };
        chips.append(c);
      });
      pg.append(chips);
      select(pg, b + 'col.mode', tr('Zuordnung'), [['luma', tr('Helligkeit')], ['nearest', tr('Nächste Farbe')], ['channels', tr('Kanäle')], ['gradient', tr('Verlauf')], ['original', 'Original']]);
      if (nd.base == null) pg.append(h('div', { class: 'btns' }, btn(tr('Vom Studio übernehmen'), () => { nd.p.style = clone(S().style); nd.p.col = clone(S().col); invalidate(); buildInspector(); }, 'small ghost')));
    }
    function drawUI(par, nd) {
      const DS = root.DotStrokes;
      const bar = h('div', { class: 'btns draw-btns' },
        btn(tr('Auf der Bühne zeichnen'), () => A.setTool('draw'), 'small primary'),
        btn(tr('Beispiel-Linien'), () => { nd.p.strokes = nd.p.strokes.concat(sampleStrokes()); invalidate(); buildInspector(); }, 'small'),
        btn(tr('Letzte Linie'), () => { nd.p.strokes.pop(); invalidate(); buildInspector(); }, 'small ghost'),
        btn(tr('Neu würfeln'), () => { nd.p.seed = 1 + (Math.random() * 99 | 0); invalidate(); }, 'small ghost'),
        btn(tr('Leeren'), () => { nd.p.strokes = []; invalidate(); buildInspector(); }, 'small ghost'));
      par.append(h('p', { class: 'hint', text: (nd.p.strokes.length ? tr('{n} Linien. ', { n: nd.p.strokes.length }) : tr('Noch keine Linien. ')) + tr('Zeichnen: Werkzeug „Zeichnen“ (D) auf der Bühne – Druckstärke vom Stift wird genutzt.') }), bar);
      const ps = [{ k: 'style', label: tr('Linienstil'), type: 'select', options: DS ? DS.STYLES : [] }].concat(DS ? (DS.PARAMS.common || []).concat(DS.PARAMS[nd.p.style] || []) : []).concat([{ k: 'bg', label: tr('Hintergrund (ohne Eingang)'), type: 'color' }]);
      paramUI(par, nd, ps, P(nd.id));
    }
    function sampleStrokes() {
      const out = [], n = 2 + (Math.random() * 3 | 0);
      for (let s = 0; s < n; s++) {
        const pts = [], cx = 0.3 + Math.random() * 0.4, cy = 0.25 + Math.random() * 0.5, a0 = Math.random() * 6.28, len = 50 + (Math.random() * 40 | 0), rr = 0.08 + Math.random() * 0.25, turn = (Math.random() * 2 - 1) * 0.12;
        let a = a0, x = cx, y = cy;
        for (let i = 0; i < len; i++) { a += turn + Math.sin(i * 0.21 + s) * 0.07; x += Math.cos(a) * rr * 0.04; y += Math.sin(a) * rr * 0.04; pts.push([clamp(x, 0.02, 0.98), clamp(y, 0.02, 0.98), 0.35 + 0.65 * Math.sin(Math.PI * i / (len - 1))]); }
        out.push({ pts, w: 1 });
      }
      return out;
    }
    function buildInspector() {
      insp.textContent = '';
      const nd = st.sel != null ? nodeById(st.sel) : null;
      document.body.classList.toggle('lab-sel', !!nd);
      if (!nd) {
        insp.append(h('header', { class: 'ins-h' }, h('span', { class: 'ins-n', text: 'LAB' }), h('div', {}, h('h2', { text: tr('Kein Knoten gewählt') }), h('p', { text: tr('Klick einen Knoten an, um ihn einzustellen.') }))));
        const tips = h('ul', { class: 'lab-tips' }, [
          tr('Doppelklick oder Leertaste: Knoten hinzufügen'), tr('Vom Ausgang zu einem Eingang ziehen: verbinden'), tr('Kabel ins Leere ziehen: passenden Knoten anhängen'),
          tr('Eingang anfassen: Kabel lösen'), tr('S: Knoten einzeln ansehen · M: überbrücken · X: mutieren'), tr('Strg+D duplizieren · Entf löschen · F alles zeigen'), tr('Einen Knoten kräftig schütteln … probier’s aus')
        ].map(t => h('li', { text: t })));
        insp.append(tips);
        return;
      }
      const def = NT[nd.type] || {};
      insp.append(h('header', { class: 'ins-h' }, h('span', { class: 'ins-n' }, DotIcons.el(DotIcons.node(nd.type))), h('div', {}, h('h2', { text: NODES.label(nd) }), h('p', { text: tr(def.hint || '') || (nd.type === 'fx' ? tr('Effekt aus der Bibliothek – identisch mit dem Studio.') : tr(def.cat || '')) }))));
      insp.style.setProperty('--nc', nd.type === 'out' ? tok('--accent') : tok('--ink'));   /* der Inspektor liegt auf Papier-2, nicht auf der Karte: Tinte der Oberflaeche (dunkel: sonst unsichtbar) */
      const body = h('div', { class: 'ins-b' });
      insp.append(body);
      const acts = h('div', { class: 'btns ins-acts' },
        nd.type !== 'out' ? btn(tr('Mutieren (X)'), () => mutate(nd, 0.2), 'small') : null,
        nd.type !== 'out' ? btn(tr('Duplizieren'), () => duplicate(nd.id), 'small ghost') : null,
        nd.type === 'look' ? btn(tr('Aufbrechen'), () => explodeLook(nd), 'small primary') : null,
        nd.type === 'studio' ? btn(tr('In Knoten zerlegen'), () => explodeStudio(nd), 'small primary') : null,
        nd.type !== 'out' ? btn(tr('Löschen'), () => removeNode(nd.id), 'small ghost') : null);
      if (nd.type === 'style' || nd.type === 'ststyle') styleUI(body, nd);
      else if (NT[nd.type] && NT[nd.type].hidden && !NODES.paramsOf(nd).length) body.append(h('p', { class: 'hint', text: tr('Im Studio bearbeiten.') }), h('div', { class: 'btns' }, btn(tr('Zum Studio'), () => A.setMode('studio'), 'small')));
      else if (nd.type === 'draw') drawUI(body, nd);
      else if (nd.type === 'media') {
        const opts = S().layers.map(L => [String(L.uid), L.name || tr('Ebene {n}', { n: L.uid })]);
        if (!opts.length) body.append(h('p', { class: 'hint', text: tr('Noch keine Medien. Im Studio-Tab „Medien“ Bilder oder Videos importieren.') }), h('div', { class: 'btns' }, btn(tr('Medien importieren …'), () => A.openMedia(), 'small primary')));
        else paramUI(body, nd, [{ k: 'layer', label: tr('Ebene'), type: 'select', options: opts }, NT.media.params[1]], P(nd.id));
      } else if (nd.type === 'look') {
        paramUI(body, nd, [{ k: 'look', label: tr('Look'), type: 'select', options: D.LOOKS.map((L, i) => [String(i), tr(L.name)]) }], P(nd.id));
      } else if (nd.type === 'studio') body.append(h('p', { class: 'hint', text: tr('Ändere die Einstellungen im Studio – dieser Knoten übernimmt sie live.') }), h('div', { class: 'btns' }, btn(tr('Zum Studio'), () => A.setMode('studio'), 'small')));
      else if (nd.type === 'source') body.append(h('p', { class: 'hint', text: tr('Bild/Video/Generator wählst du im Studio (Quelle) oder ziehst eine Datei auf die Vorschau.') }), h('div', { class: 'btns' }, btn(tr('Datei öffnen …'), () => A.openFile(), 'small primary')));
      else {
        let ps = NODES.paramsOf(nd);
        /* Stufe 14 C4: der Anpassen-Knoten der Studio-Kette zeigt dieselben Bedienelemente wie die Karte Bild anpassen (Zwei-Achsen-Feld, Tonwerte am Histogramm, Feinregler dahinter) */
        if (nd.type === 'stadjust' && P(nd.id) === 'adj.' && window.DotCtlBind && DotCtlBind.xy && DotCtlBind.levels && window.DotCtlXY && window.DotCtlHist) {
          const fine = DotCtlBind.fine ? DotCtlBind.fine() : null;   /* ein gemeinsamer Feinregler-Block statt einer Ueberschrift je Element (B2-17) */
          DotCtlBind.xy(body, { key: 'licht-xy', fine, x: { path: 'adj.contrast', label: tr('Kontrast'), min: -100, max: 100, step: 1, def: 0 }, y: { path: 'adj.bright', label: tr('Helligkeit'), min: -100, max: 100, step: 1, def: 0 } });
          DotCtlBind.levels(body, { key: 'licht-ton', fine, label: tr('Tonwerte'), black: { path: 'adj.black', label: tr('Schwarzpunkt'), min: 0, max: 200, step: 1, def: 0 }, gamma: { path: 'adj.gamma', label: 'Gamma', min: 0.3, max: 3, step: 0.01, def: 1 }, white: { path: 'adj.white', label: tr('Weißpunkt'), min: 55, max: 255, step: 1, def: 255 } });
          DotCtlBind.xy(body, { key: 'farbe-xy', fine, x: { path: 'adj.sat', label: tr('Sättigung'), min: 0, max: 2.5, step: 0.01, def: 1 }, y: { path: 'adj.vib', label: tr('Dynamik'), min: -1, max: 1, step: 0.01, def: 0 } });
          if (fine) fine.attach(body, 'adj-fein', ['adj.contrast', 'adj.bright', 'adj.gamma', 'adj.black', 'adj.white', 'adj.sat', 'adj.vib']);
          ps = ps.filter(q => ['contrast', 'bright', 'gamma', 'black', 'white', 'sat', 'vib'].indexOf(q.k) < 0);
        } else if ((nd.type === 'adjust' || nd.type === 'stadjust') && window.DotCtlBind && DotCtlBind.xy && window.DotCtlXY) {   /* freier Anpassen-Knoten (nach dem Loesen der Bindung): Feld fuer Kontrast x Helligkeit und Saettigung x Dynamik, dazwischen die Tonwerte */
          const b0 = P(nd.id), sp = k => { const q = ps.find(x => x.k === k); return q ? { path: b0 + k, label: trn(q.label), min: q.min, max: q.max, step: q.step, def: q.def } : null; };
          const used = [], fine = DotCtlBind.fine ? DotCtlBind.fine() : null;
          const xyOf = a => { const x = sp(a[1]), y = sp(a[2]); if (x && y) { DotCtlBind.xy(body, { key: a[0] + nd.id, fine, x, y }); used.push(a[1], a[2]); } };
          xyOf(['licht-xy-f', 'contrast', 'bright']);
          /* Tonwerte: Schwarz- und Weisspunkt sind keine Reglerzeilen des Knotens, die Rechnung kennt sie aber (Vorgaben 0 und 255); Gamma ist ein Reglerparameter */
          const gq = sp('gamma');
          if (gq && window.DotCtlHist && DotCtlBind.levels) {
            if (nd.p.black == null) nd.p.black = 0; if (nd.p.white == null) nd.p.white = 255;
            DotCtlBind.levels(body, { key: 'licht-ton-f' + nd.id, fine, label: tr('Tonwerte'), black: { path: b0 + 'black', label: tr('Schwarzpunkt'), min: 0, max: 200, step: 1, def: 0 }, gamma: gq, white: { path: b0 + 'white', label: tr('Weißpunkt'), min: 55, max: 255, step: 1, def: 255 } });
            used.push('gamma', 'black', 'white');
          }
          xyOf(['farbe-xy-f', 'sat', 'vib']);
          if (fine && used.length) fine.attach(body, 'adj-fein-f' + nd.id, used.map(k => b0 + k));
          ps = ps.filter(q => used.indexOf(q.k) < 0);
        }
        paramUI(body, nd, ps, P(nd.id));
      }
      insp.append(acts);
    }

    /* ---------- break looks into nodes ---------- */
    function chainFrom(nd, parts) {
      // parts: [{type, p, extra}] -> inserted in place of nd
      const g = G(), inId = nd.in && nd.in.in, consumers = g.nodes.filter(o => Object.values(o.in || {}).includes(nd.id));
      let prev = inId, x = nd.x, first = null;
      const made = parts.map(pt => { const n2 = addNode(pt.type, x, nd.y, pt.extra); Object.assign(n2.p, clone(pt.p)); if (prev != null) n2.in.in = prev; prev = n2.id; x += 210; if (!first) first = n2; st.grow[n2.id + ':in'] = performance.now() + made_delay(); return n2; });
      consumers.forEach(o => { for (const k in o.in) if (o.in[k] === nd.id) o.in[k] = prev; });
      g.nodes = g.nodes.filter(o => o.id !== nd.id); eng.dropNodeTargets(nd.id);
      // push everything right of the chain
      const shift = (made.length - 1) * 210; g.nodes.forEach(o => { if (o.x > nd.x + 20 && !made.includes(o)) o.x += shift; });
      st.sel = made.length ? made[made.length - 1].id : null;
      build(); buildInspector(); invalidate();
      toast(tr('Aufgebrochen in {n} Knoten', { n: made.length }));
    }
    let delayI = 0; const made_delay = () => (delayI++ % 8) * 90;
    function partsFromState(R) {
      const parts = [];
      const adjDef = NODES.init('adjust'), adjChanged = Object.keys(adjDef).some(k => R.adj[k] !== undefined && R.adj[k] !== adjDef[k]);
      if (adjChanged) { const p = {}; Object.keys(adjDef).forEach(k => { p[k] = R.adj[k]; }); parts.push({ type: 'adjust', p }); }
      parts.push({ type: 'style', p: { style: clone(R.style), col: clone(R.col) } });
      (R.fx || []).filter(e => e.on !== false).forEach(e => parts.push({ type: 'fx', extra: e.id, p: Object.assign({ fx: e.id }, clone(e.p)) }));
      return parts;
    }
    function explodeLook(nd) { const R = A.lookStateOf(+nd.p.look); if (R) chainFrom(nd, partsFromState(R)); }
    function explodeStudio(nd) { chainFrom(nd, partsFromState(S())); }

    /* ---------- drawing on the stage ---------- */
    function drawNode() { const nd = st.sel != null ? nodeById(st.sel) : null; return nd && nd.type === 'draw' ? nd : (G().nodes.find(n => n.type === 'draw') || null); }
    A.drawDown = e => {
      if (st.mode !== 'lab') return false;
      let nd = drawNode();
      if (!nd) { nd = addNode('draw', 260, 260); const o = G().nodes.find(n => n.type === 'out'); if (o && o.in.in != null) { nd.in.in = o.in.in; o.in.in = nd.id; } build(); selNode(nd.id); toast(tr('Zeichnen-Knoten angelegt')); }
      const uv = frameUV(e);
      st.liveStroke = { nd, pts: [[uv[0], 1 - uv[1], e.pressure || 0.5]] };
      nd._live = st.liveStroke.pts; invalidate();
      return true;
    };
    A.drawMove = e => {
      const L = st.liveStroke; if (!L) return;
      const ev = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      ev.forEach(c => { const uv = frameUV(c); L.pts.push([uv[0], 1 - uv[1], c.pressure || 0.5]); });
      A.dirty();
    };
    A.drawUp = () => {
      const L = st.liveStroke; if (!L) return; st.liveStroke = null;
      delete L.nd._live;
      if (L.pts.length > 2) { const pts = root.DotStrokes ? root.DotStrokes.smooth(L.pts, 0.5) : L.pts; L.nd.p.strokes.push({ pts: pts.map(p => p.map(v => +v.toFixed(4))), w: 1 }); }
      invalidate(); if (st.sel === L.nd.id) buildInspector();
    };

    /* ---------- canvas-drawn nodes (text / shape / draw) ---------- */
    const CV = {};
    const ANIM_STROKE = { neon: 1, vine: 1, lightning: 1 };
    function nodeCanvas(nd, W, H, k, time) {
      let c = CV[nd.id]; if (!c) c = CV[nd.id] = document.createElement('canvas');
      const p = nd.p;
      const animated = nd.type === 'draw' ? !!ANIM_STROKE[p.style] || p.grow < 1 : nd.type === 'text' ? p.anim > 0 && p.look !== 'fill' && p.look !== 'outline' && p.look !== 'stack' && p.look !== 'sticker' : nd.type === 'shape' ? p.spin !== 0 || p.shape === 'blob' : false;
      const strokesSig = p.strokes ? p.strokes.length + ':' + (p.strokes.length ? p.strokes[p.strokes.length - 1].pts.length : 0) : '';
      const sig = W + 'x' + H + '|' + JSON.stringify(p, (key, v) => key === 'strokes' ? undefined : v) + '|' + strokesSig + '|' + (nd._live ? nd._live.length : -1) + '|' + (animated ? time.toFixed(3) : '');
      if (c._sig === sig) return c._empty ? null : c;
      c._sig = sig;
      if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      const ctx = c.getContext('2d'); ctx.clearRect(0, 0, W, H);
      c._empty = false;
      if (nd.type === 'draw') {
        const DS = root.DotStrokes;
        const strokes = (p.strokes || []).concat(nd._live ? [{ pts: nd._live, w: 1 }] : []);
        if (!DS || !strokes.length) { c._empty = true; return null; }
        DS.render(ctx, strokes, Object.assign({}, p, { W, H, time }));
      } else if (nd.type === 'text') drawText(ctx, p, W, H, time);
      else if (nd.type === 'shape') drawShape(ctx, p, W, H, time);
      c._ver = (c._ver || 0) + 1;
      return c;
    }
    eng.nodeCanvasFn = nodeCanvas;
    function drawText(ctx, p, W, H, time) {
      const lines = String(p.text || '').split('\n'), size = p.size * H, a = p.anim;
      ctx.save();
      ctx.translate(p.x * W, p.y * H); ctx.rotate(p.rot * Math.PI / 180);
      ctx.font = `900 ${size}px "${p.font}"`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      try { ctx.letterSpacing = (p.track * size) + 'px'; } catch (e) { /* older */ }
      const lh = size * p.lineh, y0 = -(lines.length - 1) * lh / 2;
      lines.forEach((ln, li) => {
        const y = y0 + li * lh, wdt = ctx.measureText(ln).width;
        const fill = (style, dx, dy) => { ctx.fillStyle = style; ctx.fillText(ln, dx || 0, y + (dy || 0)); };
        switch (p.look) {
          case 'outline': ctx.lineWidth = Math.max(1, size * 0.04 * (0.5 + p.amt)); ctx.strokeStyle = p.color; ctx.strokeText(ln, 0, y); break;
          case 'chrome': {
            const gr = ctx.createLinearGradient(0, y - size / 2, 0, y + size / 2);
            const t = time * a * 0.4;
            [[0, '#3a3f4a'], [0.18, '#f4f7ff'], [0.42, '#8a93a8'], [0.5, '#1d2028'], [0.56, '#cfd6e6'], [0.8, '#ffffff'], [1, '#5a6070']].forEach(s => gr.addColorStop(clamp(s[0] + Math.sin(t + s[0] * 3) * 0.04 * a, 0, 1), s[1]));
            ctx.lineWidth = size * 0.06; ctx.strokeStyle = '#0b0c10'; ctx.lineJoin = 'round'; ctx.strokeText(ln, 0, y);
            fill(gr);
            ctx.globalAlpha = 0.5 * p.amt; ctx.lineWidth = Math.max(1, size * 0.012); ctx.strokeStyle = p.color2; ctx.strokeText(ln, 0, y); ctx.globalAlpha = 1;
            break;
          }
          case 'stack': { const n = 3 + Math.round(p.amt * 9); for (let i = n; i > 0; i--) fill(i % 2 ? p.color2 : '#0b0a12', i * size * 0.018, i * size * 0.018); fill(p.color); break; }
          case 'glitch': {
            const sl = 7 + Math.round(p.amt * 14), hgt = size * 1.2, frame = Math.floor(time * (2 + a * 14));
            for (let i = 0; i < sl; i++) {
              const r = Math.sin((i + 1) * 91.7 + frame * 13.1) * 43758.5453, off = ((r - Math.floor(r)) - 0.5) * size * p.amt * 0.9;
              ctx.save(); ctx.beginPath(); ctx.rect(-wdt, y - hgt / 2 + i * hgt / sl, wdt * 2, hgt / sl + 1); ctx.clip();
              fill(i % 3 === 0 ? p.color2 : p.color, off); ctx.restore();
            }
            break;
          }
          case 'wave': {
            let x = -wdt / 2;
            for (const ch of ln) { const cw = ctx.measureText(ch).width; ctx.textAlign = 'left'; fill(p.color, x, Math.sin(x / size * 2 + time * (1 + a * 4)) * size * 0.25 * p.amt); x += cw + p.track * size; }
            ctx.textAlign = 'center'; break;
          }
          case 'acid': {
            const gr = ctx.createLinearGradient(-wdt / 2, 0, wdt / 2, 0), h0 = time * a * 60;
            for (let i = 0; i <= 6; i++) gr.addColorStop(i / 6, `hsl(${(h0 + i * 60) % 360} 100% 60%)`);
            ctx.lineWidth = size * 0.05 * (0.4 + p.amt); ctx.strokeStyle = '#0b0a12'; ctx.lineJoin = 'round'; ctx.strokeText(ln, 0, y); fill(gr); break;
          }
          case 'sticker': ctx.lineJoin = 'round'; ctx.lineWidth = size * (0.1 + p.amt * 0.12); ctx.strokeStyle = '#ffffff'; ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowOffsetY = size * 0.05; ctx.shadowBlur = size * 0.04; ctx.strokeText(ln, 0, y); ctx.shadowColor = 'transparent'; fill(p.color); break;
          default: fill(p.color);
        }
      });
      ctx.restore();
    }
    function drawShape(ctx, p, W, H, time) {
      const m = Math.min(W, H), R0 = p.size * m * 0.5;
      ctx.save();
      ctx.lineWidth = p.line * m / 1000; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.fillStyle = p.color; ctx.strokeStyle = p.fill === 'fill' ? p.color : p.color2;
      const n = p.count | 0;
      for (let i = 0; i < n; i++) {
        const a = n > 1 ? i / n * Math.PI * 2 : 0, rr = n > 1 ? p.spread * m : 0;
        ctx.save();
        ctx.translate(p.x * W + Math.cos(a) * rr, p.y * H + Math.sin(a) * rr);
        ctx.rotate((p.rot + time * p.spin * 60) * Math.PI / 180 + a);
        shapePath(ctx, p, R0, time, i);
        if (p.fill === 'dots') { ctx.setLineDash([0.1, ctx.lineWidth * 2.2]); ctx.stroke(); }
        else { if (p.fill !== 'stroke') ctx.fill(); if (p.fill !== 'fill') ctx.stroke(); }
        ctx.restore();
      }
      ctx.restore();
    }
    function shapePath(ctx, p, R, time, i) {
      ctx.beginPath();
      const s = p.sides | 0, inner = p.inner;
      switch (p.shape) {
        case 'circle': ctx.arc(0, 0, R, 0, Math.PI * 2); break;
        case 'ring': ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.moveTo(R * inner, 0); ctx.arc(0, 0, R * inner, 0, Math.PI * 2, true); break;
        case 'poly': for (let k = 0; k <= s; k++) { const a = k / s * Math.PI * 2 - Math.PI / 2; k ? ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R) : ctx.moveTo(Math.cos(a) * R, Math.sin(a) * R); } break;
        case 'star': for (let k = 0; k <= s * 2; k++) { const a = k / (s * 2) * Math.PI * 2 - Math.PI / 2, r = k % 2 ? R * inner : R; k ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); } break;
        case 'burst': for (let k = 0; k < s * 3; k++) { const a = k / (s * 3) * Math.PI * 2, w = Math.PI / (s * 3) * 0.5; ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a - w) * R, Math.sin(a - w) * R); ctx.lineTo(Math.cos(a + w) * R, Math.sin(a + w) * R); ctx.closePath(); } break;
        case 'cross': { const t = R * inner * 0.5; ctx.rect(-R, -t, R * 2, t * 2); ctx.rect(-t, -R, t * 2, R * 2); break; }
        case 'spiral': for (let k = 0; k < 400; k++) { const a = k / 400 * Math.PI * 2 * (2 + s / 2), r = R * k / 400; k ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.moveTo(0, 0); } break;
        case 'arch': ctx.moveTo(-R, R); ctx.lineTo(-R, 0); ctx.arc(0, 0, R, Math.PI, 0); ctx.lineTo(R, R); ctx.closePath(); break;
        case 'blob': for (let k = 0; k <= 64; k++) { const a = k / 64 * Math.PI * 2, r = R * (1 + 0.18 * Math.sin(a * 3 + time + i) + 0.09 * Math.sin(a * 7 - time * 1.3) + 0.05 * Math.sin(a * 11 + i * 2)); k ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); break;
        case 'sigil': {
          ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.moveTo(R * 0.86, 0); ctx.arc(0, 0, R * 0.86, 0, Math.PI * 2);
          for (let k = 0; k <= s; k++) { const a = k / s * Math.PI * 2 - Math.PI / 2; k ? ctx.lineTo(Math.cos(a) * R * 0.86, Math.sin(a) * R * 0.86) : ctx.moveTo(Math.cos(a) * R * 0.86, Math.sin(a) * R * 0.86); }
          const step = s % 2 ? 2 : Math.max(2, s / 2 - 1);
          for (let k = 0; k <= s; k++) { const a = (k * step) / s * Math.PI * 2 - Math.PI / 2; k ? ctx.lineTo(Math.cos(a) * R * 0.86, Math.sin(a) * R * 0.86) : ctx.moveTo(Math.cos(a) * R * 0.86, Math.sin(a) * R * 0.86); }
          for (let k = 0; k < s * 4; k++) { const a = k / (s * 4) * Math.PI * 2; ctx.moveTo(Math.cos(a) * R, Math.sin(a) * R); ctx.lineTo(Math.cos(a) * R * 1.08, Math.sin(a) * R * 1.08); }
          ctx.moveTo(R * inner * 0.5, 0); ctx.arc(0, 0, R * inner * 0.5, 0, Math.PI * 2);
          break;
        }
        default: ctx.arc(0, 0, R, 0, Math.PI * 2);
      }
    }

    /* ---------- recipes (looks built from nodes) ---------- */
    /* K3: eigene Rezepte liegen in der Stil-Bibliothek (DotLibrary, Speicher dotlab.library.v1) */
    const ownRecipes = () => (root.DotLibrary && root.DotLibrary.ownRecipes ? root.DotLibrary.ownRecipes() : []);
    const allRecipes = () => (root.DotRecipes || []).concat(ownRecipes());
    // build a recipe into a fresh graph object (does not touch the current one)
    function recipeGraph(rc) {
      const real = S().graph, tmp = { on: false, nodes: [], nid: 1, cable: rc.cable || real.cable, route: real.route, solo: null, view: null };
      S().graph = tmp;
      try {
        const ids = {};
        rc.nodes.forEach(r => {
          const nd = addNode(r.type, r.x || 0, r.y || 0, r.fx); if (!nd) return;
          if (r.type === 'style' && r.p) { nd.p.style = Object.assign(clone(A.defaults().style), clone(r.p.style || {})); ['ht', 'ascii', 'mosaic', 'contour', 'shapes', 'ed'].forEach(k => { if (r.p.style && r.p.style[k]) nd.p.style[k] = Object.assign(clone(A.defaults().style[k]), r.p.style[k]); }); nd.p.col = Object.assign(clone(A.defaults().col), clone(r.p.col || {})); }
          else if (r.type === 'draw') { Object.assign(nd.p, root.DotStrokes ? root.DotStrokes.defaults(r.p && r.p.style || 'cybersigil') : {}, clone(r.p || {})); if (!nd.p.strokes || !nd.p.strokes.length) nd.p.strokes = sampleStrokes(); }
          else if (r.p) Object.assign(nd.p, clone(r.p));
          ids[r.id] = nd.id;
        });
        rc.nodes.forEach(r => { const nd = tmp.nodes.find(n => n.id === ids[r.id]); if (!nd) return; for (const k in r.in || {}) if (ids[r.in[k]] != null) nd.in[k] = ids[r.in[k]]; });
      } finally { S().graph = real; }
      return tmp;
    }
    function applyRecipe(rc) {
      const g = G(), g2 = recipeGraph(rc);
      g.nodes.forEach(n => eng.dropNodeTargets(n.id));
      Object.keys(S().mod).forEach(k => { if (k.startsWith('graph.')) delete S().mod[k]; });
      g.nodes = g2.nodes; g.nid = g2.nid; g.solo = null; st.sel = null; if (rc.cable) g.cable = rc.cable;
      const now = performance.now();
      g.nodes.forEach(nd => Object.keys(nd.in).forEach(p => { st.grow[nd.id + ':' + p] = now + nd.x * 0.8; }));
      if (st.mode === 'easy') { g.easy = true; g.on = true; }
      build(); invalidate(); buildInspector(); syncTools();
      setTimeout(() => { if (rc.nodes.some(r => r.x == null)) tidy(); else fitAll(); }, 30);
      toast(tr('Rezept: {name}', { name: rc.name }));
    }
    function currentRecipe(name) {
      if (!G().nodes.length) return null;
      const nodes = G().nodes.map(n => { const p = clone(n.p); const o = { id: 'n' + n.id, type: n.type, x: n.x, y: n.y, p, in: {} }; if (n.type === 'fx') o.fx = n.p.fx; for (const k in n.in || {}) if (n.in[k] != null) o.in[k] = 'n' + n.in[k]; return o; });
      return { name, own: true, cable: G().cable, nodes };
    }
    function saveOwnRecipe() { if (root.DotLibrary) root.DotLibrary.open('own', true); }

    /* ---------- toolbar ---------- */
    const tools = $('#labTools');
    function syncTools() { const c = $('#labCable'), r = $('#labRoute'); if (c) c.value = G().cable || 'bezier'; if (r) r.value = G().route || 'curve'; }
    function buildTools() {
      tools.textContent = '';
      const mk = (lab, fn, t, cls) => { const b = h('button', { type: 'button', class: 'lt ' + (cls || ''), title: t || '', onclick: fn }, typeof lab === 'string' ? h('span', { text: lab }) : h('span', {}, lab)); if (typeof lab !== 'string' && t) b.setAttribute('aria-label', t.replace(/ \(.*\)$/, '')); return b; };
      const cab = h('select', { id: 'labCable', 'aria-label': tr('Kabelstil') }, CABLES.map(c => h('option', { value: c[0], text: c[1] })));
      cab.onchange = () => { G().cable = cab.value; G().nodes.forEach(nd => Object.keys(nd.in || {}).forEach(p => { st.grow[nd.id + ':' + p] = performance.now() + Math.random() * 300; })); };
      const rt = h('select', { id: 'labRoute', 'aria-label': tr('Kabelführung') }, ROUTES.map(c => h('option', { value: c[0], text: c[1] })));
      rt.onchange = () => { G().route = rt.value; };
      tools.append(
        mk(tr('+ Knoten'), e => { const r = area.getBoundingClientRect(); openPalette(r.left + r.width / 2 - 140, r.top + 70, null, true); }, tr('Knoten hinzufügen (Leertaste)'), 'pri'),
        mk(tr('Netz würfeln'), randomGraph, tr('Zufälliges Netz erzeugen')),
        mk(tr('Rezepte'), () => root.DotLibrary && root.DotLibrary.open('recipe'), tr('Rezepte und eigene Einträge der Stil-Bibliothek')),
        mk(tr('Als Rezept speichern'), saveOwnRecipe, tr('Aktuelles Netz als eigenes Rezept speichern')),
        h('label', { class: 'lt-l' }, h('span', { text: tr('Kabel') }), cab),
        h('label', { class: 'lt-l' }, h('span', { text: tr('Führung') }), rt),
        mk(tr('Aufräumen'), tidy, tr('Knoten automatisch anordnen')),
        mk(DotIcons.el('fit'), fitAll, tr('Alles zeigen (F)')));
      syncTools();
    }

    /* ---------- mode switch (Studio <-> Lab) with a halftone dot wipe ---------- */
    const wipe = $('#wipe'), wc = wipe.getContext('2d');
    function dotWipe(x, y, color, mid, done) {
      if (RM.matches) { mid(); done && done(); return; }
      const W = wipe.width = innerWidth, H = wipe.height = innerHeight, cell = 26, maxD = Math.hypot(Math.max(x, W - x), Math.max(y, H - y)), t0 = performance.now(), dur = 900;
      wipe.hidden = false; let swapped = false;
      const frame = now => {
        const t = (now - t0) / dur; wc.clearRect(0, 0, W, H); wc.fillStyle = color;
        const ph = t < 0.5 ? t * 2 : (1 - t) * 2; // grow then shrink
        for (let gy = 0; gy < H + cell; gy += cell) for (let gx = (gy / cell) % 2 ? cell / 2 : 0; gx < W + cell; gx += cell) {
          const d = Math.hypot(gx - x, gy - y) / maxD, k = clamp(ph * 1.6 - (t < 0.5 ? d : 1 - d) * 0.6, 0, 1);
          if (k > 0) { wc.beginPath(); wc.arc(gx, gy, k * cell * 0.78, 0, 6.2832); wc.fill(); }
        }
        if (t >= 0.5 && !swapped) { swapped = true; mid(); }
        if (t < 1) requestAnimationFrame(frame); else { wipe.hidden = true; done && done(); }
      };
      requestAnimationFrame(frame);
    }
    function setMode(m, ev) {
      if (m === st.mode) return;
      const x = ev ? ev.clientX : innerWidth / 2, y = ev ? ev.clientY : 60;
      dotWipe(x, y, m === 'lab' ? tok('--paper') : m === 'easy' ? tok('--accent') : getComputedStyle(document.body).getPropertyValue('--paper') || '#efeae0', () => applyMode(m));
    }
    function applyMode(m) {
      st.mode = m;
      const g = G();
      if (CH) CH.sync(S(), m === 'lab');
      if (m === 'lab' && !g.nodes.length) starter();
      g.on = m === 'lab' || (m === 'easy' && !!g.easy && g.nodes.length > 0);
      document.body.classList.toggle('lab-mode', m === 'lab');
      document.body.classList.toggle('easy-mode', m === 'easy');
      const ix = { easy: 0, studio: 1, lab: 2 }[m]; const ink = $('#modeSw .ms-ink'); if (ink) ink.style.transform = 'translateX(' + ix * 100 + '%)';
      $$('#modeSw button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
      labEl.hidden = m !== 'lab'; insp.hidden = m !== 'lab';
      if (m === 'lab') { build(); applyView(); buildInspector(); buildTools(); requestAnimationFrame(pvPlace); setTimeout(() => { if (!g.view || g.view.fresh) fitAll(); labEl.focus({ preventScroll: true }); }, 60); }
      else if (A.tool() === 'draw') A.setTool('hand');
      A.onModeChange(m);
      invalidate();
      try { localStorage.setItem('dotlab.mode', m); } catch (e) { /* ignore */ }
    }
    function starter() {
      const g = G();
      const s = addNode('source', 0, 40), lk = addNode('studio', 240, 40), o = addNode('out', 480, 40);
      lk.in.in = s.id; o.in.in = lk.id;
      const pt = addNode('pattern', 0, 260); if (root.DotPattern) { pt.p.type = 'hexgrid'; }
      g.view = { x: 60, y: 60, z: 1, fresh: true };
    }
    $$('#modeSw button').forEach(b => b.addEventListener('click', e => setMode(b.dataset.mode, e)));

    /* ---------- U7: Layout – Inspektor nur bei Auswahl, schwebende Vorschau ---------- */
    const stageEl = $('#stage'), mainEl = $('.main');
    const PV_KEY = 'dotlab.lab.preview', PV_BAR = 28, pv = { x: null, y: null, min: false };
    let pvSaved = false;
    try { const o = JSON.parse(localStorage.getItem(PV_KEY) || 'null'); if (o && isFinite(o.x) && isFinite(o.y)) { pv.x = +o.x; pv.y = +o.y; pv.min = !!o.min; pvSaved = true; } } catch (e) { /* ignore */ }
    if (!pvSaved && window.matchMedia && matchMedia('(max-width: 760px)').matches) pv.min = true;   /* Handy: die Vorschau beginnt eingeklappt, damit das Knotenfeld frei bleibt (B2-18) */
    function pvSave() { try { localStorage.setItem(PV_KEY, JSON.stringify({ x: Math.round(pv.x), y: Math.round(pv.y), min: pv.min })); } catch (e) { /* ignore */ } }
    function pvPlace() {
      if (!document.body.classList.contains('lab-mode') || labEl.hidden) return;
      const m = mainEl.getBoundingClientRect(), l = labEl.getBoundingClientRect(); if (!l.width) return;
      const w = stageEl.offsetWidth, hh = stageEl.offsetHeight, ox = l.left - m.left, oy = l.top - m.top;
      if (pv.x == null) { pv.x = ox + l.width - w - 18; pv.y = oy + l.height - hh - 18; }   // Standard: unten rechts in der Fläche
      const x = clamp(pv.x, ox, Math.max(ox, ox + l.width - w)), y = clamp(pv.y, oy, Math.max(oy, oy + l.height - hh));
      stageEl.style.setProperty('--pvx', Math.round(x) + 'px'); stageEl.style.setProperty('--pvy', Math.round(y) + 'px');
    }
    function pvMin(on) {
      pv.min = on; stageEl.classList.toggle('pv-min', on); pvBtn.setAttribute('aria-expanded', String(!on));
      DotIcons.set(pvBtn, on ? 'panel' : 'minus'); pvBtn.title = on ? tr('Vorschau ausklappen') : tr('Vorschau einklappen');
      pvPlace(); pvSave();
    }
    const pvGrip = h('button', { type: 'button', class: 'pv-grip', title: tr('Vorschau verschieben (ziehen oder Pfeiltasten)'), 'aria-label': tr('Vorschau verschieben'), text: tr('⠿ Vorschau') });
    const pvBtn = h('button', { type: 'button', class: 'pv-fold', 'aria-expanded': 'true', title: tr('Vorschau einklappen'), 'aria-label': tr('Vorschau ein-/ausklappen'), text: '–' });
    const pvBar = h('div', { class: 'lab-pv-bar stage-ui', role: 'group', 'aria-label': tr('Vorschau-Fenster') }, pvGrip, pvBtn);
    stageEl.prepend(pvBar);
    ['pointerdown', 'dblclick', 'wheel'].forEach(t => pvBar.addEventListener(t, e => e.stopPropagation()));
    pvBtn.addEventListener('click', () => pvMin(!pv.min));
    pvGrip.addEventListener('pointerdown', e => {
      if (e.button) return;
      const sx = e.clientX, sy = e.clientY, x0 = pv.x == null ? 0 : pv.x, y0 = pv.y == null ? 0 : pv.y;
      const m = mainEl.getBoundingClientRect(), r = stageEl.getBoundingClientRect(); if (pv.x == null) { pv.x = r.left - m.left; pv.y = r.top - m.top; }
      const bx = pv.x, by = pv.y; pvGrip.setPointerCapture(e.pointerId); stageEl.classList.add('pv-drag'); void x0; void y0;
      const mv = ev => { pv.x = bx + ev.clientX - sx; pv.y = by + ev.clientY - sy; pvPlace(); };
      const up = () => {
        pvGrip.removeEventListener('pointermove', mv); pvGrip.removeEventListener('pointerup', up); pvGrip.removeEventListener('pointercancel', up);
        stageEl.classList.remove('pv-drag');
        const m2 = mainEl.getBoundingClientRect(), r2 = stageEl.getBoundingClientRect(); pv.x = r2.left - m2.left; pv.y = r2.top - m2.top; pvSave();   // geklemmte Endlage merken
      };
      pvGrip.addEventListener('pointermove', mv); pvGrip.addEventListener('pointerup', up); pvGrip.addEventListener('pointercancel', up);
      e.preventDefault();
    });
    pvGrip.addEventListener('keydown', e => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (e.key === 'Enter' || e.key === ' ') { pvMin(!pv.min); e.preventDefault(); return; }
      if (e.key === 'Escape') { pvGrip.blur(); return; }
      if (!d) return;
      const step = e.shiftKey ? 64 : 16, m = mainEl.getBoundingClientRect(), r = stageEl.getBoundingClientRect();
      if (pv.x == null) { pv.x = r.left - m.left; pv.y = r.top - m.top; }
      pv.x = r.left - m.left + d[0] * step; pv.y = r.top - m.top + d[1] * step; pvPlace();
      const r2 = stageEl.getBoundingClientRect(); pv.x = r2.left - m.left; pv.y = r2.top - m.top; pvSave(); e.preventDefault(); e.stopPropagation();
    });
    stageEl.classList.toggle('pv-min', pv.min); if (pv.min) { pvBtn.setAttribute('aria-expanded', 'false'); DotIcons.set(pvBtn, 'panel'); pvBtn.title = tr('Vorschau ausklappen'); }
    // Tipps (früher im leeren Inspektor) als kleine Einblendung in der Fläche
    const tipBox = h('details', { class: 'lab-tipbox' }, h('summary', { text: tr('Tipps') }),
      h('ul', { class: 'lab-tips' }, [tr('Doppelklick oder Leertaste: Knoten hinzufügen'), tr('Vom Ausgang zu einem Eingang ziehen: verbinden'), tr('Kabel ins Leere ziehen: passenden Knoten anhängen'),
        tr('Eingang anfassen: Kabel lösen'), tr('S: Knoten einzeln ansehen · M: überbrücken · X: mutieren'), tr('Strg+D duplizieren · Entf löschen · F alles zeigen · Esc abwählen')].map(t => h('li', { text: t }))));
    ['pointerdown', 'dblclick', 'wheel', 'keydown'].forEach(t => tipBox.addEventListener(t, e => e.stopPropagation()));
    area.append(tipBox);
    insp.addEventListener('keydown', e => { if (e.key === 'Escape' && st.sel != null && !e.target.closest('input, select, textarea')) { selNode(null); labEl.focus({ preventScroll: true }); } });
    // Größenänderung der Fläche (Auswahl, Fenster, Schublade): Vorschau klemmen und Kabel neu berechnen
    function relayout() { pvPlace(); wireSig = ''; if (st.mode === 'lab' && !labEl.hidden) drawWires(performance.now()); }
    if (window.ResizeObserver) { const ro = new ResizeObserver(relayout); ro.observe(area); ro.observe(mainEl); }
    window.addEventListener('resize', relayout);
    requestAnimationFrame(relayout); setTimeout(relayout, 250);

    /* ---------- easter eggs ---------- */
    const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
    addEventListener('keydown', e => {
      st.idleT = performance.now(); unbloom();
      st.konami.push(e.key); st.konami = st.konami.slice(-10);
      if (st.konami.join() === KONAMI.join()) { st.konami = []; party(); }
    });
    function party() {
      document.body.classList.add('party'); toast(tr('Siebdruck-Party. Alle Druckplatten verrutscht!'));
      if (!RM.matches) {
        const c = h('canvas', { class: 'confetti' }); document.body.append(c); c.width = innerWidth; c.height = innerHeight;
        const x = c.getContext('2d'), cols = ['#00aeef', '#ec008c', '#ffe600', '#ff3b1f', '#141210'];
        const ps = Array.from({ length: 160 }, () => ({ x: innerWidth / 2, y: innerHeight / 3, vx: (Math.random() - 0.5) * 18, vy: -Math.random() * 16 - 4, r: 3 + Math.random() * 7, c: cols[Math.random() * 5 | 0] }));
        const t0 = performance.now();
        const f = now => { x.clearRect(0, 0, c.width, c.height); ps.forEach(p => { p.vy += 0.45; p.x += p.vx; p.y += p.vy; p.vx *= 0.99; x.fillStyle = p.c; x.beginPath(); x.arc(p.x, p.y, p.r, 0, 7); x.fill(); }); if (now - t0 < 4200) requestAnimationFrame(f); else c.remove(); };
        requestAnimationFrame(f);
      }
      setTimeout(() => document.body.classList.remove('party'), 6000);
    }
    const badge = $('.badge'); let bClicks = 0, bT = 0;
    if (badge) badge.addEventListener('click', () => {
      const now = performance.now(); bClicks = now - bT < 600 ? bClicks + 1 : 1; bT = now;
      if (bClicks >= 5) { bClicks = 0; badge.classList.add('whirl'); const tp = badge.querySelector('textPath'), old = tp.textContent; tp.textContent = tr('DU HAST ES GEFUNDEN · SCHÖN NEUGIERIG · '); toast(tr('Neugier ist die beste Zutat.')); setTimeout(() => { badge.classList.remove('whirl'); tp.textContent = old; }, 4000); }
    });

    /* ---------- per-frame ---------- */
    function frame(now) {
      if (st.mode === 'lab' && !labEl.hidden) { drawWires(now); updateThumbs(now); }
    }

    if (CH) CH.onRebuild(() => { if (st.mode === 'lab') { build(); buildInspector(); } });   // Studio-Kette hat sich geaendert (Effekt dazu/weg, Undo)
    A.lab = { setMode, applyMode, frame, nodeCanvas, build, buildInspector, get mode() { return st.mode; }, addNode, connect, randomGraph, applyRecipe, currentRecipe, tidy, fitAll, selNode, st, get RECIPES() { return allRecipes(); }, recipeGraph, graphOn: () => G().on, _organic: organic, _route: route };
    return A.lab;
  };
})(typeof self !== 'undefined' ? self : this);
