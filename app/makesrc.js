'use strict';
/* DOT LAB - Stufe 9 A: Erzeuger als Quelle (window.DotMakeSrc), Browser-Anbindung zu makers.js.

   Der Erzeuger zeichnet in ein eigenes Canvas; dieses Canvas ist die Quelle (S.src.kind = 'make', srcInfo = {w, h, name: <Label>, el: Canvas, kind: 'image'}).
   Neu gezeichnet und als Textur hochgeladen wird nur, wenn sich Art, Startwert, Format, Grund, Wachstum oder ein Regler aendert (bzw. bei live-Erzeugern die Zeit).
   Der Haken sitzt in resolve() von app.js: dort steht der aufgeloeste Zustand (Keyframes, Modulation), also stimmen Vorschau, Export und Video.

   Zustand S.make = { on, kind, seed, fmt, ground, grow, play, p: { <kind>: {Regler} } }
     on    = die Quelle ist ein Erzeuger (nach dem Neuladen entsteht das Bild daraus wieder); play = Wachsen laeuft (nie gespeichert)
   API (Browser): init(hooks), activate(opt), start(kind, opt), sync(make, t, force), build(panel), mountTiles(el, opt), openDialog(),
     statusText(), running(), live(), exportSvg(), pure: defaultState(), ensure(make), nextSeed(seed)
   Reine Teile (Node): defaultState, ensure, nextSeed, growStep. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B4: Node-Tests */
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const M = root.DotMakers || (typeof require !== 'undefined' ? require('./makers.js') : null);
  if (!M) return;

  const defaultState = () => ({ on: false, kind: 'dots', seed: 1, fmt: 'poster', ground: 'paper', grow: 1, play: false, p: {} });
  /* fehlende Felder auffuellen, Werte pruefen; aendert make direkt und gibt es zurueck */
  function ensure(make) {
    const d = defaultState();
    Object.keys(d).forEach(k => { if (make[k] === undefined || make[k] === null) make[k] = d[k]; });
    if (!M.get(make.kind)) { const l = M.list()[0]; make.kind = l ? l.id : d.kind; }
    if (!M.formats().some(f => f.id === make.fmt)) make.fmt = d.fmt;
    if (!M.grounds().some(g => g.id === make.ground)) make.ground = d.ground;
    make.seed = Math.max(1, Math.min(9999, Math.floor(+make.seed || 1)));
    make.grow = Math.max(0, Math.min(1, +make.grow));
    if (make.grow !== make.grow) make.grow = 1;
    if (!make.p || typeof make.p !== 'object') make.p = {};
    make.p[make.kind] = M.norm(make.kind, make.p[make.kind]);
    return make;
  }
  const nextSeed = s => { s = Math.floor(+s || 1); return s >= 9999 ? 1 : s + 1; };
  /* Wachstumsschritt: von g0 nach 1 in dur ms; Rueckgabe Wert nach el ms */
  const growStep = (g0, el, dur) => Math.min(1, g0 + (1 - g0) * Math.max(0, el) / dur);

  const API = { defaultState, ensure, nextSeed, growStep };
  if (typeof document === 'undefined') { if (typeof module !== 'undefined' && module.exports) module.exports = API; return; }

  /* ================= Browser ================= */
  let H = null, cv = null, cx = null, lastKey = '', attrKey = '', last = { code: '', info: '' }, run = null, codeEl = null, nameEl = null, dlg = null, shownLabel = '', activating = false;
  const GROW_MS = 7000;
  const reduce = () => !!(H && H.reduceMotion && H.reduceMotion());

  function keyOf(m, W, Hh, t, fz) {
    const d = M.get(m.kind);
    return [m.kind, m.seed, m.fmt, m.ground, W, Hh, JSON.stringify(m.p[m.kind]), Math.round(m.grow * 1000), (d && M.isLive(d, m.p[m.kind])) || fz ? Math.floor((t || 0) * 30) : 0, fz ? JSON.stringify([fz.F, fz.extra, fz.cw, fz.active, fz.sig]) : ''].join('|');
  }
  /* Stufe 10 A: kann sich die Quelle im Kraftfeld biegen? (Erzeuger mit Geruest: Strauss) */
  function canBend(R) { const d = R && R.src && R.src.kind === 'make' && R.make && M.get(R.make.kind); return !!(d && d.forceable); }
  /* Kraftfeld fuer den Erzeuger, nur wenn die Wirkungsweise "Biegsam" gilt (sonst null: dann zeichnet er wie immer, und "Federnd" laeuft als GPU-Pass) */
  function forceCtx(R, t) {
    const DF = root.DotForces; if (!DF || !R || !R.forces) return null;
    const extra = DF.extraAt(R, t), IM = root.DotImpulse, bend = canBend(R);
    const base = { F: R.forces, extra, aspect: 1, extraAt: s => DF.extraAt(R, s), sig: IM && IM.sigOf ? IM.sigOf(R) : '' };
    if (DF.mode(R.forces, bend, extra.length > 0) === 'bend') return Object.assign(base, { active: true });
    /* Stufe 10 D: ruhende Kraefte, aber es gab Impulse (Aufnahme, laufende, "Von selbst"): abgeloeste Blaetter bleiben liegen, auch wenn nichts mehr weht */
    const beh = R.forces.beh || 'auto';
    if (bend && (beh === 'auto' || beh === 'bend') && IM && IM.hasEvents && IM.hasEvents(R)) return Object.assign(base, { active: false });
    return null;
  }
  /* Stufe 10 D: kriechende Farbe nur beim Strauss und nur, wenn der Stil keine Attribute braucht (ASCII: Impuls bleibt der Ring) */
  function canCrawl(R) { return canBend(R) && !!R.imp && !(R.style && R.style.mode === 'ascii'); }
  function crawlCtx(R, t) { const IM = root.DotImpulse; return canCrawl(R) && IM && IM.crawlAt ? IM.crawlAt(R, t) : []; }
  const nameOf = (label, seed) => tr('{name} · Variante {n}', { name: tr(label), n: seed });   /* Stufe 14 R2 (B1-15): sprechender Name; die Kennung steht klein darunter */
  /* zeichnet (falls geaendert) und laedt hoch; make = aufgeloester Zustand (R.make) oder S.make. true = neu gezeichnet */
  function sync(make, t, force, R) {
    if (!cv || !make) return false;
    const fz = forceCtx(R, t || 0), cw = crawlCtx(R, t || 0), m0 = ensure(make), m = (fz || cw.length) ? Object.assign({}, m0, fz ? { force: fz } : {}, cw.length ? { crawl: cw } : {}) : m0, f = M.format(m.fmt), W = f.w, Hh = f.h, key = keyOf(m, W, Hh, t, fz || (cw.length ? { F: null, extra: null, cw } : null));
    if (fz) fz.aspect = W / Hh;
    if (!force && key === lastKey) { syncAttr(m, W, Hh, t); return false; }
    lastKey = key;
    const resized = cv.width !== W || cv.height !== Hh;
    if (resized) ensureCanvas(W, Hh);   /* neues Zeichenbild in der neuen Groesse (T2-02), die Quelle der App bekommt es ueber upload/resized */
    const r = paintStable(m, W, Hh, t || 0);
    if (r) {
      last = { code: M.code(m.kind, m.seed, m.p[m.kind]), info: r.def.info ? r.def.info(r.model, r.p, m.grow) : '', label: r.def.label };
      if (codeEl && codeEl.isConnected) codeEl.textContent = last.code;
      if (nameEl && nameEl.isConnected) nameEl.textContent = nameOf(r.def.label, m.seed);
    }
    H.upload(cv, W, Hh);
    syncAttr(m, W, Hh, t);
    if (!activating && (resized || (last.label && last.label !== shownLabel))) { shownLabel = last.label; H.resized(cv, W, Hh, last.label); }   /* Groesse oder Name der Quelle (srcInfo) nachziehen */
    return true;
  }
  /* Stufe 9 D: Attribute (Richtung, Teil, Alter) des Erzeugers fuer den ASCII-Stil, nur wenn der Stil sie braucht und der Erzeuger welche hat; nur bei Aenderung neu */
  function syncAttr(m, W, Hh, t) {
    const d = M.get(m.kind), A = root.DotMakeAttr, want = !!(H.wantAttr && H.wantAttr() && d && typeof d.attr === 'function' && A);
    if (!want) { if (attrKey) { attrKey = ''; H.attr(null); } return; }
    if (attrKey === lastKey) return;
    const ras = A.raster(W, Hh), r = M.paintAttr(ras, m, W, Hh, t || 0);
    if (!r) { attrKey = ''; H.attr(null); return; }
    const cols = A.colsArray(d.attrColors ? d.attrColors(r.model, r.p, r.env) : []);
    if (r.env.ground === 'stars') { const g = (M.grounds().find(x => x.id === 'stars') || {}); cols.star = A.hexRgb1(g.ink || '#efeae0'); }   /* Stufe 12 B: Farbe der Sterne */
    H.attr(ras.data, W, Hh, cols, r.p.word || '');
    attrKey = lastKey;
  }
  /* Stufe 14 D2A (T2-02): ein Zeichenbild bekommt seine Groesse VOR dem Zeichenkontext und wird bei anderer Groesse neu angelegt (nie nachtraeglich vergroessert).
     Ein erst nachtraeglich vergroessertes Bild rasterte Kanten und kleine Flecken in etwa 2 % der Faelle anders (Beleg: _test/stufe14/d2/fix-A/p5r.js); ein Bild mit der Groesse vorab nie. */
  /* Stufe 14 D2A (T2-02): Der Browser (Edge/Chromium) rastert ein gleiches Zeichenprogramm auf dem beschleunigten Canvas in etwa 1,5 bis 2 % der Zeichnungen mit einem bis drei
     abweichenden Pixeln, jedes Mal anders (Belege in _test/stufe14/d2/fix-A: p5j3.js, gleiche 8124 Zeichenbefehle mit gleichen Zahlen, andere Pixel; p5q2.js, 49 von 3000 Zeichnungen,
     keine zwei gleich). Damit "gleicher Zustand = gleiches Bild" gilt (Export = Vorschau, Bildvergleiche), wird im Stand (keine Wiedergabe, kein Wachstum) so oft gezeichnet, bis zwei
     Zeichnungen gleich sind (meist zwei, hoechstens sechs); eine abweichende Zeichnung kommt nie zweimal gleich vor. Gezeichnet wird in ein privates Canvas, das nie als WebGL-Quelle dient;
     die Quelle bekommt die Pixel per putImageData. In der Wiedergabe zaehlt jedes Bild nur kurz: dort einmal zeichnen. */
  const sameBytes = (a, b) => { const x = new Uint32Array(a.buffer, a.byteOffset, a.byteLength >> 2), y = new Uint32Array(b.buffer, b.byteOffset, b.byteLength >> 2); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false; return true; };
  function paintStable(m, W, Hh, t) {
    const x = drawCx(W, Hh), S = H.S(), still = !run && !(S && S.anim && S.anim.play);
    const r = M.paint(x, m, W, Hh, t); if (!r) return r;
    let px = x.getImageData(0, 0, W, Hh);
    if (still) {
      const seen = [px];
      for (let k = 1; k < 6; k++) {
        M.paint(x, m, W, Hh, t); const q = x.getImageData(0, 0, W, Hh), hit = seen.find(o => sameBytes(o.data, q.data));
        if (hit) { px = hit; break; }
        seen.push(q); px = q;
      }
    }
    cx.putImageData(px, 0, 0);
    return r;
  }
  let dv = null, dvX = null;
  function drawCx(W, Hh) {
    if (!dv || dv.width !== W || dv.height !== Hh) { dv = document.createElement('canvas'); dv.width = W; dv.height = Hh; dvX = dv.getContext('2d', { willReadFrequently: true }); }
    return dvX;
  }
  function ensureCanvas(W, Hh) {
    if (!cv || (W && (cv.width !== W || cv.height !== Hh))) { cv = document.createElement('canvas'); cv.width = W || 300; cv.height = Hh || 150; cx = cv.getContext('2d', { willReadFrequently: true }); }   /* CPU-Zeichnen: gleiches Bild bei jedem Lauf (die GPU-Rasterung wechselt nach Auslesen sonst die Kantenglaettung) */
    return cv;
  }
  /* Quelle auf den Erzeuger stellen (S.make steht schon); opt.restore: Neuladen (Rahmen bleibt) */
  function activate(opt) {
    const S = H.S(), m = ensure(S.make), f = M.format(m.fmt), d = M.get(m.kind);
    ensureCanvas(f.w, f.h); lastKey = '';
    m.play = false; stopRun(true);
    activating = true; try { sync(m, 0, true); } finally { activating = false; }
    shownLabel = d ? d.label : '';
    H.useMake(cv, f.w, f.h, d ? tr(d.label) : tr('Erzeuger'));
    if (!(opt && opt.restore)) { S.frame.aspect = 'orig'; S.frame.res = Math.max(f.w, f.h); }
    m.on = true;
    H.refresh(['src', 'make', 'style']);   /* Stufe 14 D3: die Stil-Karte zeigt sonst den alten Stil, wenn die Kachel ihn auf Ohne gesetzt hat */
  }
  /* Klick auf eine Kachel: Erzeuger mit Standardreglern und dem Startwert der Kachel-Vorschau */
  function start(kind, opt) {
    const S = H.S(), m = ensure(S.make), d = M.get(kind); if (!d) return;
    opt = opt || {};
    m.kind = kind; m.seed = opt.seed || d.thumbSeed || 1; m.grow = 1; m.play = false;   /* Stufe 9 E: opt.seed, opt.p (Szenen-Vorlagen) */
    if (opt.fmt) m.fmt = opt.fmt;
    if (opt.ground) m.ground = opt.ground;
    m.p[kind] = Object.assign(M.defaults(kind), opt.p || {});
    ensure(m);
    if ((opt.clean && S.style.mode === 'raster') || opt.plain) S.style.mode = 'none';   /* Stufe 14 D2A (B2-02): aus dem Dialog steht das Bild so da wie auf der Kachel (ohne den Stil des vorigen Bildes) */
    activate();
    H.invalidate();
    if (!opt.quiet) H.toast(tr('Von Grund auf: {name} · {code}', { name: tr(d.label), code: M.code(kind, m.seed, m.p[kind]) }));
  }

  /* ---------- Wachsen ---------- */
  function setGrowUi(v) {
    const row = document.querySelector('.row.sld[data-path="make.grow"]'); if (!row) return;
    const inp = row.querySelector('input[type=range]'), out = row.querySelector('output'), tr = row.querySelector('.sl');
    if (inp) inp.value = v; if (out) out.textContent = Math.round(v * 100) + ' %'; if (tr) tr.style.setProperty('--pf', v);
  }
  function stopRun(silent) {
    if (!run) return;
    cancelAnimationFrame(run.id); const r = run; run = null;
    const S = H.S(); if (S && S.make) S.make.play = false;
    if (!silent) { H.invalidate(); H.refresh(['make']); }
    return r;
  }
  function growStart() {
    const S = H.S(), m = ensure(S.make), d = M.get(m.kind); if (!d || !d.animated) return;
    if (run) return;
    if (reduce()) { m.grow = 1; H.invalidate(); H.refresh(['make']); return; }
    if (m.grow >= 0.999) m.grow = 0;
    const g0 = m.grow, t0 = performance.now(); let lastV = g0;
    m.play = true;
    const step = now => {
      const S2 = H.S(), m2 = S2 && S2.make;
      if (!m2 || m2 !== m || m2.grow !== lastV) { run = null; if (m2) m2.play = false; H.invalidate(); H.refresh(['make']); return; }   /* Regler oder Rueckgaengig waehrenddessen bedient: abbrechen */
      const v = growStep(g0, now - t0, GROW_MS * (1 - g0 * 0.5));
      m2.grow = lastV = v; setGrowUi(v); H.quiet();
      if (v >= 1) { run = null; m2.play = false; H.invalidate(); H.refresh(['make']); return; }
      run.id = requestAnimationFrame(step);
    };
    run = { id: requestAnimationFrame(step) };
    H.refresh(['make']);
  }
  const growPause = () => { if (run) stopRun(false); };

  /* ---------- Kacheln mit echter Vorschau ---------- */
  function drawTile(c, d, fmt, ground) {
    const f = M.format(fmt), box = c._box || [120, 150], sc = Math.min(box[0] / f.w, box[1] / f.h), dpr = 2;
    const w = Math.max(24, Math.round(f.w * sc)), h = Math.max(24, Math.round(f.h * sc));
    c.style.width = w + 'px'; c.style.height = h + 'px'; c.width = w * dpr; c.height = h * dpr;
    try { M.paint(c.getContext('2d'), { kind: d.id, seed: d.thumbSeed || 1, ground, grow: 1, p: {} }, c.width, c.height, 0, { cache: false }); } catch (e) { if (window.DotLog) DotLog.add('make', 'Vorschau ' + d.id, String(e && e.message || e)); }
  }
  /* mountTiles(el, {onPick(kind), fmt, ground, box:[w,h]}): Reihe aus Erzeuger-Kacheln; Rueckgabe {update(fmt, ground)} */
  function mountTiles(el, opt) {
    opt = opt || {}; const h = H.h, ds = M.list(), cvs = [];
    const row = h('div', { class: 'mk-tiles', role: 'list' });
    ds.forEach(d => {
      const c = h('canvas', { class: 'mk-pv', 'aria-hidden': 'true' }); c._box = opt.box || [120, 150];
      const b = h('button', { type: 'button', class: 'mk-tile', role: 'listitem', 'data-kind': d.id, title: tr('{name} erzeugen', { name: tr(d.label) }) }, h('span', { class: 'mk-pvw' }, c), h('b', { text: tr(d.label) }));
      b.addEventListener('click', () => opt.onPick && opt.onPick(d.id));
      cvs.push([c, d]); row.append(b);
    });
    el.append(row);
    const update = (fmt, ground) => cvs.forEach(x => drawTile(x[0], x[1], fmt, ground));
    update(opt.fmt || 'poster', opt.ground || 'paper');
    return { update, el: row };
  }

  /* ---------- Dialog "Von Grund auf" (Datei-Menue, Befehlspalette) ---------- */
  function closeDialog() { if (!dlg) return; const d = dlg; dlg = null; document.removeEventListener('keydown', d._key, true); d.classList.add('out'); setTimeout(() => d.remove(), 160); if (d._from && d._from.focus) { try { d._from.focus(); } catch (e) { /* ignore */ } } }
  function openDialog() {
    if (dlg) return;
    const h = H.h, S = H.S(), m = ensure(S.make), from = document.activeElement;
    let tiles = null;
    const segOf = (label, items, key) => {
      const wrap = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label });
      items.forEach(it => {
        const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(m[key] === it.id), text: tr(it.label) });
        b.addEventListener('click', () => { m[key] = it.id; wrap.querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', String(x === b))); tiles.update(m.fmt, m.ground); });
        wrap.append(b);
      });
      return h('div', { class: 'mk-row' }, h('span', { class: 'mk-l', text: label }), wrap);
    };
    const close = h('button', { type: 'button', class: 'btn icon sm', 'aria-label': tr('Schließen'), title: tr('Schließen (Esc)'), onclick: closeDialog }, h('span', { text: '×' }));
    const body = h('div', { class: 'mk-dbody' });
    dlg = h('div', { class: 'mk-dlg', role: 'dialog', 'aria-modal': 'true', 'aria-label': tr('Von Grund auf') },
      h('div', { class: 'mk-dbox' },
        h('div', { class: 'mk-dh' }, h('div', {}, h('p', { class: 'se-k', text: tr('Von Grund auf') }), h('h2', { class: 'mk-dt', text: tr('Was soll entstehen?') })), close),
        body));
    dlg._from = from;
    body.append(segOf(tr('Format'), M.formats(), 'fmt'), segOf(tr('Grund'), M.grounds(), 'ground'));
    tiles = mountTiles(body, { fmt: m.fmt, ground: m.ground, box: [84, 104], onPick: kind => { const f = m.fmt, g = m.ground; closeDialog(); start(kind, { fmt: f, ground: g, plain: true }); } });
    if (root.DotMakeScene) { const gs = H.group(body, tr('Fertige Szenen'), false, tr('Erzeuger, Format, Grund und Stil in einem Klick')); root.DotMakeScene.mountScenes(gs, { box: [84, 104], onPick: id => { closeDialog(); root.DotMakeScene.apply(id); } }); }   /* Stufe 9 E: Erzeuger + Format + Grund + Stil */
    body.append(h('p', { class: 'mk-hint', text: tr('Ein Klick, und das Bild steht wie auf der Kachel. Stile, Ebenen und Zonen lassen sich danach wie bei einem Foto dazugeben.') }));
    dlg.addEventListener('pointerdown', e => { if (e.target === dlg) closeDialog(); });
    dlg._key = e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeDialog(); return; }
      if (e.key === 'Tab') {
        const f = Array.from(dlg.querySelectorAll('button')).filter(x => !x.disabled && !x.closest('.grp.closed .grp-b')); if (!f.length) return;
        const i = f.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener('keydown', dlg._key, true);
    document.body.append(dlg);
    const first = dlg.querySelector('.mk-tile'); if (first) first.focus();
  }

  /* ---------- Karte "Erzeuger" ---------- */
  function build(par) {
    const S = H.S(), m = ensure(S.make), d = M.get(m.kind), h = H.h, slider = H.slider, select = H.select, seg = H.seg, toggle = H.toggle, btn = H.btn;
    if (S.src.kind !== 'make' || !d) { par.append(h('p', { class: 'hint', text: tr('Kein Erzeuger als Quelle. „Von Grund auf …“ im Datei-Menü legt ein Bild an.') })); return; }
    select(par, 'make.kind', tr('Art'), M.list().map(x => [x.id, tr(x.label)]), () => { ensure(S.make); sync(S.make, 0, true); H.refresh(['src', 'make']); });
    seg(par, 'make.fmt', tr('Format'), M.formats().map(f => [f.id, tr(f.label)]), () => { const f = M.format(S.make.fmt); S.frame.aspect = 'orig'; S.frame.res = Math.max(f.w, f.h); sync(S.make, 0, true); H.fitSoon(); });
    seg(par, 'make.ground', tr('Grund'), M.grounds().map(g => [g.id, tr(g.label)]));
    const sd = slider(par, 'make.seed', tr('Startwert'), 1, 9999, 1);
    const row = h('div', { class: 'btns' });
    row.append(btn(tr('Neu würfeln'), () => { S.make.seed = nextSeed(S.make.seed); H.invalidate(); H.refresh(['make']); }, 'small primary', tr('Nächster Startwert: eine neue Variante derselben Art')));
    if (d.animated) {
      slider(par, 'make.grow', tr('Wachstum'), 0, 1, 0.001, { fmt: v => Math.round(v * 100) + ' %' });
      row.append(btn(run ? tr('Pause') : tr('Weiterwachsen'), () => (run ? growPause() : growStart()), 'small', tr('Das Bild von vorn wachsen lassen')));
    }
    if (d.svg) row.append(btn(tr('Als SVG exportieren'), exportSvg, 'small', tr('Als Vektorgrafik exportieren')));
    par.append(row);
    if (window.DotMakeHand) DotMakeHand.build(par, d);   /* Stufe 9 E: Saeen und "Als Ebene" (makehand.js) */
    const g = H.group(par, tr('{name} · Regler', { name: tr(d.label) }), true);
    d.params.forEach(q => {
      if (q.hidden) return;
      const path = 'make.p.' + m.kind + '.' + q.k;
      if (q.type === 'chk') toggle(g, path, tr(q.label));
      else if (q.type === 'txt') textRow(g, q, m);
      else if (q.opts) select(g, path, tr(q.label), q.opts.map(o => [o[0], tr(o[1])]));
      else slider(g, path, tr(q.label), q.min, q.max, q.step);
    });
    nameEl = h('p', { class: 'mk-nm' }, nameOf(d.label, m.seed));
    codeEl = h('p', { class: 'mk-code', 'aria-label': tr('Kennung dieses Bildes') }, M.code(m.kind, m.seed, m.p[m.kind]));
    par.append(nameEl, codeEl, h('p', { class: 'hint', text: tr('Dieselbe Kennung ergibt dasselbe Bild.') + (d.animated ? tr(' Das Wachstum lässt sich mit Keyframe und Wellen-Symbol animieren.') : '') }));
    void sd;
  }
  /* Textfeld (Typ 'txt'), z. B. Bluten-Wort: schreibt in S.make.p.<Art>.<Regler>, zeichnet bei jedem Tastendruck neu */
  function textRow(g, q, m) {
    const S = H.S(), h = H.h, id = 'mk-' + q.k, inp = h('input', { type: 'text', id, maxlength: q.max || 12, value: (m.p[m.kind] && m.p[m.kind][q.k]) || '', placeholder: tr('z. B. Name'), autocomplete: 'off', spellcheck: 'false' });
    inp.addEventListener('input', () => { const p = S.make.p[S.make.kind] || (S.make.p[S.make.kind] = {}); p[q.k] = inp.value.slice(0, q.max || 12); H.invalidate(); });
    g.append(h('div', { class: 'row mk-txt' }, h('label', { for: id, text: tr(q.label) }), inp));
    if (q.hint) g.append(h('p', { class: 'hint', text: tr(q.hint) }));
  }
  async function exportSvg() {
    const S = H.S(), m = ensure(JSON.parse(JSON.stringify(S.make))), f = M.format(m.fmt), svg = M.toSvg(m, f.w, f.h);
    if (!svg) { H.toast(tr('Dieser Erzeuger hat keinen SVG-Export.'), true); return; }
    await H.saveBlob('peppermoth-' + M.code(m.kind, m.seed, m.p[m.kind]).replace(/[^\w-]+/g, '_') + '.svg', new Blob([svg], { type: 'image/svg+xml' }));
    H.toast(tr('SVG gespeichert · {code}', { code: M.code(m.kind, m.seed, m.p[m.kind]) }));
  }

  function init(hooks) { H = hooks; }
  const running = () => !!run;
  const live = () => { const S = H && H.S(); const d = S && S.src.kind === 'make' && M.get(S.make.kind); return !!(d && M.isLive(d, S.make.p && S.make.p[S.make.kind])); };
  const statusText = () => (cv && H.S().src.kind === 'make' ? { code: last.code, info: last.info } : null);

  Object.assign(API, { look: patch => H.look(patch), canBend, canCrawl, init, activate, start, sync, build, mountTiles, openDialog, closeDialog, exportSvg, statusText, running, live, growStart, growPause, canvas: () => cv });
  root.DotMakeSrc = API;
})(typeof self !== 'undefined' ? self : this);
