/* DOT LAB - Phase 3 T6/K1: eine Kette von Bausteinen.
   fromStudio(R) macht aus dem Studio-Zustand eine lineare Kette in Graph-Form (wie S.graph):
     Quelle -> [Text vor Stil] -> Anpassen -> Stil -> Effekt 1 .. n -> [Text nach Stil] -> [Ebenen] -> Ausgabe
   Die Knoten rufen die vorhandenen Stufenfunktionen der Engine (stageSource, stageAdjust, stageStyle, effect, layers);
   es gibt keine neuen Shader. E.render rendert im Studio-Fall ueber diese Kette (der alte Weg bleibt als o.classic).
   Kettenknoten sind an den Studio-Zustand gebunden (Feld bind): beim Rendern liest der Knoten aus R, im Labor zeigt
   sein p (Zugriffsfunktion) auf S. Strukturelle Aenderungen im Labor loesen die Bindung (ensureFree) -> freier Graph. */
(function (root) {
  'use strict';
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B2: Node-Tests */
  /* i18n-done: Knotennamen und Hinweise der Kette bleiben Deutsch (Quelle); lab.js uebersetzt sie beim Anzeigen */
  const tr = (s, v) => globalThis.I18n.t(s, v);
  const FX0 = 100;                       // Knoten-ID eines Effekts = 100 + uid
  const ID = { src: 1, text0: 2, adj: 3, style: 4, text1: 5, layers: 6, out: 7 };
  const clone = o => JSON.parse(JSON.stringify(o));
  const fxUid = (e, i) => (e.uid != null ? e.uid : 5000 + i);
  const hasLayers = R => (R.layers || []).some(L => L.role === 'bg' || L.role === 'top');
  const hasText = R => !!(R.text && R.text.on);
  const isPre = e => !!(root.DotFxPre && root.DotFxPre.isPre(e));   // Stufe 12 F, W5: Effekt vor dem Stil (fxpre.js)

  /* Struktur-Schluessel: aendert sich nur, wenn Glieder dazukommen, wegfallen oder umsortiert werden */
  function keyOf(R) {
    let k = hasText(R) ? (R.text.after ? 'A' : 'B') : '-';
    k += hasLayers(R) ? 'L' : '-';
    (R.fx || []).forEach((e, i) => { k += '|' + fxUid(e, i) + ':' + e.id + (isPre(e) ? 'p' : ''); });
    return k;
  }
  function specOf(R) {
    const s = [{ id: ID.src, type: 'stsrc', bind: 'src' }];
    if (hasText(R) && !R.text.after) s.push({ id: ID.text0, type: 'sttext', bind: 'text', after: false });
    s.push({ id: ID.adj, type: 'stadjust', bind: 'adj', base: 'adj.' });
    const fxNode = (e, i, pre) => { const u = fxUid(e, i); const n = { id: FX0 + u, type: 'stfx', bind: 'fx#' + u, base: 'fx#' + u + '.', fxId: e.id }; if (pre) n.pre = true; return n; };
    (R.fx || []).forEach((e, i) => { if (isPre(e)) s.push(fxNode(e, i, true)); });   // W5: Vor-Effekte zwischen Anpassen und Stil
    s.push({ id: ID.style, type: 'ststyle', bind: 'style', base: '' });
    (R.fx || []).forEach((e, i) => { if (!isPre(e)) s.push(fxNode(e, i, false)); });
    if (hasText(R) && R.text.after) s.push({ id: ID.text1, type: 'sttext', bind: 'text', after: true });
    if (hasLayers(R)) s.push({ id: ID.layers, type: 'stlayers', bind: 'layers' });
    s.push({ id: ID.out, type: 'out', bind: 'out' });
    return s;
  }
  function buildNodes(R) {
    let prev = null;
    return specOf(R).map((sp, i) => {
      const nd = Object.assign({ x: i * 240, y: 40, in: prev == null ? {} : { in: prev } }, sp);
      if (nd.after === false) delete nd.after;
      prev = nd.id;
      return nd;
    });
  }
  /* reine Funktion: Studio-Zustand -> Kette (Graph-Form) */
  function fromStudio(R) {
    const nodes = buildNodes(R);
    return { chain: true, on: true, nodes, nid: nodes.reduce((m, n) => Math.max(m, n.id), 0) + 1, cable: 'thorn', route: 'curve', solo: null, view: null, key: keyOf(R) };
  }

  /* ---------- Bindung: Knoten <-> Studio-Zustand ---------- */
  function fxEntry(R, bind) { const u = +bind.slice(3); return (R.fx || []).find((e, i) => fxUid(e, i) === u) || null; }
  // die Parameter, die der Knoten zeigt (live auf R bzw. S)
  function paramsOf(R, nd) {
    if (!R) return {};
    if (nd.bind === 'adj') return R.adj;
    if (nd.bind === 'style') return { style: R.style, col: R.col };
    if (nd.bind && nd.bind.startsWith('fx#')) { const e = fxEntry(R, nd.bind); return e ? e.p : {}; }
    return {};
  }
  // Labor: p und bypass der Knoten zeigen live auf den Studio-Zustand (nicht aufzaehlbar -> nicht in JSON/Undo)
  let ctx = { S: null };
  function attach(nodes) {
    nodes.forEach(nd => {
      if (!nd.bind) return;
      Object.defineProperty(nd, 'p', { get() { return paramsOf(ctx.S && ctx.S(), nd); }, set() { /* gebunden: Schreiben ueber die Pfade (base) */ }, configurable: true, enumerable: false });
      if (nd.type === 'stfx') Object.defineProperty(nd, 'bypass', {
        get() { const e = ctx.S && fxEntry(ctx.S(), nd.bind); return !!e && e.on === false; },
        set(v) { const e = ctx.S && fxEntry(ctx.S(), nd.bind); if (e) e.on = !v; },
        configurable: true, enumerable: false });
    });
  }
  const bound = nodes => nodes.length > 0 && nodes.every(n => n.bind);
  const anyBound = nodes => nodes.some(n => n.bind);
  function isLinear(nodes) {
    const ids = new Set(nodes.map(n => n.id)), used = new Set(); let starts = 0;
    for (const n of nodes) {
      const s = n.in && n.in.in;
      if (s == null) { starts++; continue; }
      if (!ids.has(s) || used.has(s)) return false;
      used.add(s);
    }
    return starts === 1;
  }
  const isFree = g => !!g && g.nodes.length > 0 && !bound(g.nodes);

  /* Modulationen auf Studio-Pfaden (adj.x, style.x, col.x, fx#u.x) -> Knotenpfade graph.nd#<id>.x (reine Funktion, aendert mod nicht) */
  function remapMods(mod, nodes) {
    const out = {}; let count = 0;
    Object.keys(mod || {}).forEach(k => {
      let t = null;
      nodes.forEach(nd => {
        if (t || !nd.bind) return;
        if (nd.bind === 'adj' && k.startsWith('adj.')) t = 'graph.nd#' + nd.id + '.' + k.slice(4);
        else if (nd.bind === 'style' && (k.startsWith('style.') || k.startsWith('col.'))) t = 'graph.nd#' + nd.id + '.' + k;
        else if (nd.bind.startsWith('fx#') && k.startsWith(nd.bind + '.')) t = 'graph.nd#' + nd.id + '.' + k.slice(nd.bind.length + 1);
      });
      if (t && !(t in mod)) { out[t] = mod[k]; count++; } else out[k] = mod[k];
    });
    return { mod: out, count };
  }

  /* Bindung loesen: aus den gebundenen Knoten wird ein freier Graph (Werte als Kopie, IDs bleiben) */
  function ensureFree(S) {
    const g = S.graph; if (!g || !anyBound(g.nodes)) return false;
    const R = S;
    if (S.mod) S.mod = remapMods(S.mod, g.nodes).mod;   // Modulationen ziehen auf die Knotenpfade um
    g.nodes = g.nodes.map(n => {
      if (!n.bind) return n;
      const o = { id: n.id, type: n.type, x: n.x, y: n.y, in: clone(n.in || {}) };
      const live = paramsOf(R, n);
      if (n.type === 'stadjust' || n.type === 'ststyle') o.p = clone(live);
      else if (n.type === 'stfx') { const e = fxEntry(R, n.bind); o.p = Object.assign(clone(live), { fx: n.fxId }); o.fxId = n.fxId; if (e && e.on === false) o.bypass = true; if (n.pre) o.pre = true; }
      else o.p = {};
      if (n.after) o.after = true;
      return o;
    });
    g.nid = Math.max(g.nid || 1, g.nodes.reduce((m, n) => Math.max(m, n.id), 0) + 1);
    return true;
  }

  /* ---------- Abgleich Labor-Ansicht <-> Studio ---------- */
  const stamp = new WeakMap();           // nodes-Array -> Schluessel, mit dem es gebaut wurde
  const listeners = [];
  // populate: Knoten der Studio-Kette anlegen (Labor offen). Gibt zurueck, ob sich die Knotenliste geaendert hat.
  function sync(S, populate) {
    const g = S.graph; if (!g) return false;
    ctx.S = ctx.S || (() => S);
    let nodes = g.nodes;
    if (nodes.length && !bound(nodes)) { if (anyBound(nodes)) { attach(nodes); ensureFree(S); return true; } return false; }   // freier Graph
    if (nodes.length && !isLinear(nodes)) { attach(nodes); ensureFree(S); return true; }                                          // Verdrahtung veraendert -> frei
    if (!nodes.length && !populate) return false;
    const key = keyOf(S);
    if (nodes.length && stamp.get(nodes) === key) return false;
    const old = {}; nodes.forEach(n => { old[n.id] = n; });
    const ng = buildNodes(S);
    ng.forEach(n => { const o = old[n.id]; if (o) { n.x = o.x; n.y = o.y; } });
    attach(ng);
    g.nodes = ng; g.nid = Math.max(g.nid || 1, ng.reduce((m, n) => Math.max(m, n.id), 0) + 1);
    stamp.set(ng, key);
    listeners.forEach(f => { try { f(); } catch (e) { /* ignore */ } });
    return true;
  }

  /* ---------- Render-Kette (Cache) ---------- */
  let cache = null;
  function forRender(R) {
    const key = keyOf(R);
    if (!cache || cache.key !== key) cache = fromStudio(R);
    for (const nd of cache.nodes) if (nd.type === 'stfx') { const e = fxEntry(R, nd.bind); nd.bypass = !!e && e.on === false; }   // ueber die Kennung, nicht ueber die Listenstelle (Vor-Effekte stehen vor dem Stil)
    return cache;
  }
  const mode = { classic: false };       // true = alter direkter Weg (zum Vergleich in tests/t6.html)

  /* ---------- Banner im Studio: Kette ist verzweigt ---------- */
  let bannerEl = null, bannerOn = null;
  function initUI(api) {
    ctx = Object.assign(ctx, api);
    if (typeof document === 'undefined') return;
    const side = document.getElementById('side'), panels = document.getElementById('panels'); if (!side || !panels) return;
    bannerEl = api.h('div', { class: 'chain-banner', role: 'status', hidden: true },
      api.h('p', { text: tr('Kette ist verzweigt – im Labor bearbeiten') }),
      api.h('div', { class: 'btns' },
        api.btn(tr('Im Labor öffnen'), () => api.lab().setMode('lab'), 'small primary'),
        api.btn(tr('Zur Studio-Kette zurück'), () => { api.S().graph.nodes = []; api.S().graph.solo = null; api.invalidate(); api.toast(tr('Zurück zur Studio-Kette')); bannerOn = null; sync(api.S(), false); showBanner(api.S()); }, 'small ghost')));
    side.insertBefore(bannerEl, panels);
  }
  function showBanner(S) {
    if (!bannerEl) return;
    const m = ctx.lab && ctx.lab() ? ctx.lab().mode : 'studio';
    const on = isFree(S.graph) && m === 'studio';
    if (on !== bannerOn) { bannerOn = on; bannerEl.hidden = !on; }
  }
  // einmal je Bild aus renderPreview
  function tick(S, labOpen) { sync(S, labOpen); showBanner(S); }

  /* ---------- Knotentypen (rufen die Stufenfunktionen der Engine) ---------- */
  const DN = root.DotNodes, DE = root.DotEngine && root.DotEngine.prototype, D = root.DotData;
  if (DN && DE) {
    const T = DN.TYPES;
    const tn = (g, n) => g.ch.chain ? (s => (g.o.tag || '') + s) : (s => g.T('n' + n.id + '_' + s));      // Kette: Namen wie im alten Weg
    const finish = (eng, g, f) => {                    // "Echo" liest das Bild des letzten Bildes: Kopie direkt nach den Effekten
      const ch = g.ch, c = ch.fxctx;
      if (c && c.prevUsed && !ch.prevDone) { ch.prevDone = true; const pv = eng.rt(tn(g, { id: 0 })('prev'), g.W, g.H); eng.pass('copy', pv, { uTex: f }); }
    };
    const pickAdj = (n, g) => (n.bind ? g.R.adj : n.p);
    const pickStyle = (n, g) => (n.bind ? { style: g.R.style, col: g.R.col } : n.p);
    const info = (label, cat, hint, run, extra) => Object.assign({ label, cat, inputs: ['in'], params: [], hidden: true, hint, run }, extra || {});

    T.stsrc = info('Quelle', 'Quellen', 'Bild, Video oder Generator aus dem Studio – im Studio bearbeiten (Tab Quelle).', (eng, n, ins, g) => {
      const f = eng.stageSource(g.R, g.o, g.W, g.H, tn(g, n), g.time); g.ch.baseOrig = f; return f;
    }, { inputs: [] });
    T.sttext = info('Text', 'Gestalten', 'Text-Ebene aus dem Studio – im Studio bearbeiten.', (eng, n, ins, g) => {
      const tl = g.R.text; if (!ins.in) return null;
      if (n.after) finish(eng, g, ins.in);
      if (!(tl && tl.on) || !g.o.textOverlay) return ins.in;
      const cv = g.o.textOverlay(g.W, g.H, g.k, tl); if (!cv) return ins.in;
      const d = eng.rt(tn(g, n)(n.after ? 'txa' : 'base2'), g.W, g.H);
      eng.textCompose(tl, cv, ins.in, d, { W: g.W, H: g.H, k: g.k, T: tn(g, n), R: g.R });   // R: Maske "Wo?" des Textes (Stufe 12 A2)
      return d;
    });
    T.stadjust = info('Anpassen', 'Bearbeiten', 'Die Anpassen-Werte aus dem Studio – Änderungen gelten in beiden Ansichten.', (eng, n, ins, g) => {
      if (!ins.in) return null;
      const T2 = tn(g, n), W = g.W, H = g.H, o = g.o;
      let inp = ins.in;
      if (o.lens && o.lens.on) { const b3 = eng.rt(T2('base3'), W, H); eng.pass('fx_lens', b3, { uTex: inp, uRes: [W, H], uTime: g.time, uPt: o.lens.pt, uRad: o.lens.rad, uStr: o.lens.str, uMode: o.lens.mode }); inp = b3; }
      const img = eng.stageAdjust(pickAdj(n, g), inp, W, H, g.k, T2);
      g.ch.img = img; return img;
    }, { get params() { return T.adjust.params; } });
    T.ststyle = info('Stil', 'Bearbeiten', 'Stil und Palette – gleiche Werte wie im Studio.', (eng, n, ins, g) => {
      if (!ins.in) return null;
      const P = pickStyle(n, g), st = eng.stageStyle(P.style, P.col, ins.in, g.o, { W: g.W, H: g.H, k: g.k, T: tn(g, n), time: g.time, RW: g.RW, RH: g.RH, R: g.R });
      g.ch.LW = st.LW; g.ch.LH = st.LH; return st.sty;
    }, { styleNode: true });
    T.stfx = info('Effekt', 'Effekte', 'Effekt aus dem Studio – gleiche Werte in beiden Ansichten.', (eng, n, ins, g) => {
      if (!ins.in) return null;
      const ch = g.ch, id = n.fxId || (n.p && n.p.fx);
      const e = n.bind ? fxEntry(g.R, n.bind) : { id, on: true, p: n.p };
      if (!e) return ins.in;
      const W = g.W, H = g.H;
      if (!ch.chain) {       // freier Graph: jeder Effekt fuer sich
        const T2 = tn(g, n);
        const rf = eng.runFx([{ id, on: true, p: e.p }], ins.in, { W, H, k: g.k, time: g.time, base: ch.baseOrig || ins.in, img: ch.img || ins.in, T: T2, overlay: g.o.overlay, geo: g.o.geo, R: g.R });
        if (n.pre && rf && rf.mip) eng.mips(rf);   // W5: Vor-Effekt im freien Graphen: Mip-Kette fuer den Stil
        return rf;
      }
      const T2 = tn(g, n);
      const c = ch.fxctx || (ch.fxctx = { W, H, k: g.k, time: g.time, base: ch.baseOrig || ins.in, img: ch.img || ins.in, T: T2, overlay: g.o.overlay, geo: g.o.geo, R: g.R, prevUsed: false });
      const pp = ch.pp || (ch.pp = [eng.rt(T2('fA'), W, H, { mip: true }), eng.rt(T2('fB'), W, H, { mip: true })]);
      const f = ins.in;
      const rf = eng.effect(e, f, () => (f === pp[0] ? pp[1] : pp[0]), c);
      if (n.pre && rf && rf.mip) eng.mips(rf);   // W5: Vor-Effekt: der Stil liest mit Mip-Kette
      return rf;
    }, { inputs: ['in'] });
    T.stlayers = info('Ebenen', 'Quellen', 'Medien-Ebenen (Hintergrund, Oben) aus dem Studio – im Studio bearbeiten (Tab Medien).', (eng, n, ins, g) => {
      if (!ins.in) return null;
      finish(eng, g, ins.in);
      const T2 = tn(g, n), pp = [eng.rt(T2('lA'), g.W, g.H), eng.rt(T2('lB'), g.W, g.H)];
      let f = ins.in;
      const next = () => (f === pp[0] ? pp[1] : pp[0]);
      f = eng.layers(g.R, 'bg', f, g.W, g.H, g.k, T2, next);
      return eng.layers(g.R, 'top', f, g.W, g.H, g.k, T2, next);
    });

    const label0 = DN.label, params0 = DN.paramsOf;
    DN.label = nd => { if (nd.type === 'stfx') { const f = D.fxDef(nd.fxId || (nd.p && nd.p.fx)); return f ? tr(f.label) : tr('Effekt'); } return label0(nd); };
    DN.paramsOf = nd => { if (nd.type === 'stfx') { const f = D.fxDef(nd.fxId || (nd.p && nd.p.fx)); return f ? f.params : []; } return params0(nd); };
  }

  const API = { fromStudio, keyOf, forRender, sync, tick, ensureFree, remapMods, isFree, isLinked: g => !!g && !isFree(g), attach, initUI, mode, ID, FX0, fxEntry, paramsOf,
    onRebuild: f => listeners.push(f) };
  root.DotChain = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : this);
