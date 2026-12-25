'use strict';
/* DOT LAB - Stufe 8b F: Daumenkino (R1), window.DotFlip.
   Das eigene Bild springt im Takt mit harten Schnitten durch alle Looks der Stil-Bibliothek.
   Leertaste haelt an/weiter, Enter uebernimmt den gezeigten Look (ein Undo-Schritt), Esc bricht ab und stellt den Zustand davor exakt her.
   Teil 1 (rein, ohne DOM, per Node testbar): Reihenfolge, Startposition, Zustandsautomat, Takt, Fortschritt.
   Teil 2 (Browser): Leiste ueber der Vorschau, Tasten, Zeitgeber. app.js liefert die Haken ueber DotFlip.init(hooks):
     entries() -> Bibliothekseintraege, apply(e), snapshot() -> {json, tab}, restore(snap), begin(), end(accepted, entry),
     blocked() -> Hinweistext oder '', rendered() -> true, wenn das Bild gerechnet ist, toast(msg, isErr), h, btn. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B4: Node-Tests */
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const BEATS = [600, 1200, 2000], DEFAULT_BEAT = 1200, MIN_SHOW = 150;
  const BEAT_LABEL = { 600: '0,6 s', 1200: '1,2 s', 2000: '2 s' };

  /* ---------- Teil 1: reine Funktionen ---------- */
  /* nur Looks (Eintraege der Bibliothek mit kind 'look' und Daten), in der Reihenfolge der Bibliothek */
  function lookList(entries) { return (entries || []).filter(e => e && e.kind === 'look' && e.data); }
  /* Start beim naechsten nach dem aktuellen; unbekannt oder keiner gewaehlt -> der erste */
  function startIndex(list, currentId) {
    if (!list.length) return -1;
    const i = currentId == null ? -1 : list.findIndex(e => e.id === currentId);
    return i < 0 ? 0 : (i + 1) % list.length;
  }
  function counter(i, n) { const w = Math.max(2, String(n).length); return String(i + 1).padStart(w, '0') + ' / ' + String(n).padStart(w, '0'); }
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  /* Fortschritt 0..1; bei reduzierter Bewegung nur in vier Stufen (0, .25, .5, .75) statt fliessend */
  function progress(elapsed, span, reduced) {
    if (!(span > 0)) return 0;
    const p = clamp01(elapsed / span);
    return reduced ? Math.min(0.75, Math.floor(p * 4) / 4) : p;
  }
  /* Faelligkeit des naechsten Schnitts: Takt ab dem Anwenden, aber nie vor MIN_SHOW nach dem fertigen Bild (nicht stapeln) */
  function nextDue(shownAt, readyAt, beat) { return Math.max(shownAt + beat, readyAt + MIN_SHOW); }

  /* Zustandsautomat: idle | running | paused | accepted | cancelled. Kein Zeitgeber, den treibt die Oberflaeche. */
  function createMachine() {
    const m = {
      state: 'idle', index: 0, count: 0, beat: DEFAULT_BEAT,
      get active() { return m.state === 'running' || m.state === 'paused'; },
      start(count, index, beat) {
        if (m.active || !(count > 0)) return false;
        m.count = count; m.index = ((index % count) + count) % count; m.state = 'running';
        if (BEATS.indexOf(beat) >= 0) m.beat = beat;
        return true;
      },
      pause() { if (m.state !== 'running') return false; m.state = 'paused'; return true; },
      resume() { if (m.state !== 'paused') return false; m.state = 'running'; return true; },
      toggle() { return m.state === 'running' ? m.pause() : m.resume(); },
      /* Taktschnitt: nur im Lauf, weiter mit Umbruch */
      tick() { if (m.state !== 'running') return false; m.index = (m.index + 1) % m.count; return true; },
      /* Pfeiltasten: vorher/nachher, haelt an */
      step(dir) { if (!m.active) return false; m.index = ((m.index + (dir < 0 ? -1 : 1)) % m.count + m.count) % m.count; m.state = 'paused'; return true; },
      setBeat(ms) { if (BEATS.indexOf(ms) < 0) return false; m.beat = ms; return true; },
      accept() { if (!m.active) return false; m.state = 'accepted'; return true; },
      cancel() { if (!m.active) return false; m.state = 'cancelled'; return true; }
    };
    return m;
  }

  const core = { BEATS, DEFAULT_BEAT, MIN_SHOW, BEAT_LABEL, lookList, startIndex, counter, progress, nextDue, createMachine };

  /* ---------- Teil 2: Browser ---------- */
  let hooks = null, M = null, run = null, beatChoice = DEFAULT_BEAT, lastId = null, lastSeen = [];
  const doc = () => root.document;

  function init(h) { hooks = h; mountLibButton(); }

  /* aktueller Look fuer "naechster danach": zuletzt gewaehlte Kachel der Bibliothek, sonst der zuletzt uebernommene */
  function currentId() {
    const on = doc().querySelector('#lib .lib-card.on[data-id]');
    return on ? on.getAttribute('data-id') : lastId;
  }

  function blockedWhy() {
    if (!hooks) return tr('Daumenkino ist nicht bereit.');
    return (hooks.blocked && hooks.blocked()) || '';
  }

  function start() {
    if (!hooks || (M && M.active)) return false;
    const why = blockedWhy(); if (why) { hooks.toast(why, true); return false; }
    const list = lookList(hooks.entries());
    if (!list.length) { hooks.toast(tr('Keine Looks zum Durchblättern gefunden.'), true); return false; }
    const d = doc(), si = startIndex(list, currentId());
    const reduced = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
    M = createMachine(); M.start(list.length, si, beatChoice);
    run = { list, reduced, snap: hooks.snapshot(), shownAt: 0, readyAt: 0, due: 0, ready: false, frames: 0, rem: 0, frozen: 0, raf: 0, shown: null, moved: false, px: 0, py: 0, last: '', seen: [] };
    hooks.begin();
    if (libOpen() && root.DotLibrary) root.DotLibrary.close();
    if (d.activeElement && d.activeElement.blur) d.activeElement.blur();
    buildBar();
    d.addEventListener('keydown', onKey, true); d.addEventListener('keyup', onKeyUp, true);
    d.addEventListener('pointerdown', onPointerDown, true); d.addEventListener('click', onClick, true);
    show(M.index);
    run.raf = root.requestAnimationFrame(loop);
    return true;
  }

  /* ein harter Schnitt: Look anwenden, Zaehler und Name setzen, Uhr neu starten (Fortschritt beginnt, wenn das Bild gerechnet ist) */
  function show(i) {
    const e = run.list[i]; run.shown = e; if (run.seen.indexOf(e.id) < 0) run.seen.push(e.id);   /* Stufe 12 D: gesehene Looks fuer das Showreel */
    hooks.apply(e);
    run.shownAt = root.performance.now(); run.ready = false; run.frames = 0; run.frozen = 0; run.rem = M.beat;
    run.ui.no.textContent = counter(i, run.list.length); run.ui.name.textContent = tr(e.name); run.ui.name.title = tr(e.name);
    run.ui.bar.setAttribute('aria-label', tr('Daumenkino, Look {i} von {n}: {name}', { i: i + 1, n: run.list.length, name: tr(e.name) }));
    paint(run.shownAt, true);
  }

  function loop(now) {
    if (!run) return;
    run.raf = root.requestAnimationFrame(loop);
    if (!run.ready) {
      run.frames++;
      if ((run.frames >= 2 && hooks.rendered()) || now - run.shownAt > 1500) { run.ready = true; run.readyAt = now; run.due = nextDue(run.shownAt, now, M.beat); }
    }
    if (M.state === 'running' && run.ready && now >= run.due) { M.tick(); show(M.index); return; }
    paint(now, false);
  }

  function paint(now, force) {
    let p = 0;
    if (run.ready && M.state === 'running') p = progress(now - run.shownAt, run.due - run.shownAt, run.reduced);
    else if (M.state === 'paused') p = run.frozen;
    const t = 'scaleX(' + p.toFixed(3) + ')';
    if (force || t !== run.last) { run.last = t; run.ui.fill.style.transform = t; }
  }

  function pause() {
    if (!M.pause()) return;
    const now = root.performance.now();
    run.rem = run.ready ? Math.max(0, run.due - now) : M.beat;
    run.frozen = run.ready ? progress(now - run.shownAt, run.due - run.shownAt, run.reduced) : 0;
    sync();
  }
  function resume() {
    if (!M.resume()) return;
    const now = root.performance.now();
    if (run.ready) { run.due = now + Math.max(run.rem, MIN_SHOW); run.shownAt = run.due - M.beat; }
    sync();
  }
  function toggle() { if (M.state === 'running') pause(); else resume(); }
  function step(dir) {
    if (!M.active) return;
    const was = M.state; M.step(dir);
    if (was === 'running') { run.rem = 0; }
    show(M.index); sync();
  }
  function setBeat(ms) {
    if (!M.setBeat(ms)) return;
    beatChoice = ms;
    if (run.ready && M.state === 'running') { const now = root.performance.now(); run.due = Math.max(run.shownAt + ms, now + MIN_SHOW); }
    sync();
  }

  function sync() {
    const u = run.ui, paused = M.state === 'paused';
    u.pause.firstChild.textContent = paused ? tr('Weiter') : tr('Anhalten');
    u.pause.title = paused ? tr('Weiter (Leertaste)') : tr('Anhalten (Leertaste)');
    u.state.textContent = paused ? tr('Angehalten') : tr('Läuft');
    u.bar.classList.toggle('paused', paused);
    u.beats.forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.ms === M.beat)));
  }

  function finish(accepted, silent) {
    if (!run) return;
    const d = doc(), r = run, shown = r.shown; lastSeen = r.seen.slice();
    if (accepted) M.accept(); else M.cancel();
    root.cancelAnimationFrame(r.raf); run = null;
    d.removeEventListener('keydown', onKey, true); d.removeEventListener('keyup', onKeyUp, true);
    d.removeEventListener('pointerdown', onPointerDown, true); d.removeEventListener('click', onClick, true);
    r.ui.bar.remove();
    if (accepted) { lastId = shown ? shown.id : lastId; hooks.end(true, shown); }
    else { hooks.restore(r.snap); hooks.end(false, shown, !!silent); }
    if (d.activeElement && d.activeElement.blur && d.activeElement !== d.body && !d.activeElement.closest('input, textarea, select')) d.activeElement.blur();
  }

  /* ---------- Leiste ---------- */
  function buildBar() {
    const h = hooks.h, d = doc();
    const no = h('span', { class: 'fb-no' }), name = h('p', { class: 'fb-name' }), state = h('span', { class: 'fb-state', role: 'status', 'aria-live': 'polite' });
    const fill = h('i'), line = h('div', { class: 'fb-line', 'aria-hidden': 'true' }, fill);
    const mk = (text, title, fn, cls) => { const b = h('button', { type: 'button', class: 'fb-b' + (cls ? ' ' + cls : ''), title }, h('span', { text })); b.addEventListener('click', ev => { ev.stopPropagation(); fn(); }); return b; };
    const prev = mk('‹', tr('Vorheriger Look (Pfeil links), hält an'), () => step(-1), 'sq'), next = mk('›', tr('Nächster Look (Pfeil rechts), hält an'), () => step(1), 'sq');
    prev.setAttribute('aria-label', tr('Vorheriger Look')); next.setAttribute('aria-label', tr('Nächster Look'));
    const pause = mk(tr('Anhalten'), tr('Anhalten (Leertaste)'), toggle, 'fb-pause');
    const beats = BEATS.map(ms => { const lbl = BEAT_LABEL[ms].replace(',', globalThis.I18n ? globalThis.I18n.decimal : ','); const b = mk(lbl, tr('Takt {s}', { s: lbl }), () => setBeat(ms), 'fb-beat'); b.dataset.ms = ms; return b; });
    const seg = h('div', { class: 'fb-seg', role: 'group', 'aria-label': tr('Takt') }, ...beats);
    const cancel = mk(tr('Abbrechen'), tr('Abbrechen und alles wie vorher (Esc)'), () => finish(false), 'fb-cancel');
    const reel = mk(tr('Showreel'), tr('Die gesehenen Looks als Showreel speichern (bricht das Daumenkino ab, Zustand wie vorher)'), () => { const ids = run ? run.seen.slice() : []; finish(false, true); if (root.DotShowreel) root.DotShowreel.open({ ids }); }, 'fb-reel');
    const ok = mk(tr('Übernehmen'), tr('Diesen Look übernehmen (Eingabetaste)'), () => finish(true), 'fb-ok');
    const bar = h('div', { class: 'flipbar stage-ui', role: 'region', 'aria-label': tr('Daumenkino') },
      h('div', { class: 'fb-head' }, no, name, state), line,
      h('div', { class: 'fb-row' }, prev, pause, next, seg, h('span', { class: 'fb-sp' }), reel, cancel, ok),
      h('p', { class: 'fb-hint', text: tr('Leertaste hält an · Pfeile blättern · Eingabetaste übernimmt · Esc bricht ab') }));
    (d.getElementById('stage') || d.body).append(bar);
    run.ui = { bar, no, name, state, fill, pause, beats };
    sync();
  }

  /* ---------- Eingaben ---------- */
  function inField(t) { return !!(t && t.closest && t.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')); }
  /* DotLibrary.isOpen ist als Wert kopiert (Object.assign), darum am Blatt selbst nachsehen */
  function libOpen() { const l = doc().getElementById('lib'); return !!(l && !l.hidden); }
  function overlayOpen() {
    const d = doc();
    return !!((root.DotPalette && root.DotPalette.isOpen) || libOpen() || d.querySelector('.cutout:not([hidden]), dialog[open]'));
  }
  function onKey(e) {
    if (!run) return;
    const t = e.target, c = e.ctrlKey || e.metaKey, k = e.key;
    if (inField(t) || overlayOpen()) return;
    if (c) {
      /* Strg+Z (und Wiederholen) waehrend des Laufs = Abbrechen: der Lauf hat keine eigenen Undo-Schritte, "zurueck" heisst also zum Zustand davor */
      const lk = k.toLowerCase();
      if (!e.altKey && (lk === 'z' || lk === 'y')) { e.preventDefault(); e.stopImmediatePropagation(); finish(false); }
      return;
    }
    if (e.altKey) return;
    const inBar = t && t.closest && t.closest('.flipbar');
    if (k === ' ' || k === 'Spacebar' || k === 'Enter') {
      if (inBar && t.closest('button')) return;   /* ein fokussierter Knopf der Leiste bedient sich selbst */
      e.preventDefault(); e.stopImmediatePropagation();
      if (k === 'Enter') finish(true); else toggle();
    } else if (k === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); finish(false); }
    else if (k === 'ArrowLeft' || k === 'ArrowRight') { e.preventDefault(); e.stopImmediatePropagation(); step(k === 'ArrowLeft' ? -1 : 1); }
  }
  /* Leertaste loest bei Knoepfen erst beim Loslassen aus: auch dort abfangen */
  function onKeyUp(e) {
    if (!run || (e.key !== ' ' && e.key !== 'Spacebar')) return;
    if (inField(e.target) || overlayOpen()) return;
    const t = e.target; if (t && t.closest && t.closest('.flipbar button')) return;
    e.preventDefault(); e.stopImmediatePropagation();
  }
  /* Klick auf die Vorschau = anhalten/weiter (ein Ziehen zum Verschieben zaehlt nicht); Bedienen der Seitenleiste haelt an */
  function onPointerDown(e) {
    if (!run) return;
    run.px = e.clientX; run.py = e.clientY; run.moved = false;
    const t = e.target;
    if (t && t.closest && t.closest('aside.side') && M.state === 'running') pause();
  }
  function onClick(e) {
    if (!run) return;
    const t = e.target, st = doc().getElementById('stage');
    if (!t || !t.closest || !st || !st.contains(t) || t.closest('.flipbar, .stage-ui')) return;
    if (Math.abs(e.clientX - run.px) > 5 || Math.abs(e.clientY - run.py) > 5) return;
    toggle();
  }

  /* ---------- Knopf in der Stil-Bibliothek (library.js bleibt unberuehrt: wir haengen ihn ein, sobald das Blatt gebaut ist) ---------- */
  function mountLibButton() {
    const d = doc(); if (!d || !root.MutationObserver) return;
    let mo = null;
    const place = () => {
      const head = d.querySelector('#lib .lib-head'); if (!head) return false;
      if (!head.querySelector('.fb-open')) {
        const b = hooks.btn(tr('Daumenkino'), () => start(), 'secondary sm', tr('Alle Looks im Takt zeigen: Leertaste hält an, Eingabetaste übernimmt, Esc bricht ab'));
        b.classList.add('fb-open'); head.insertBefore(b, head.lastElementChild);
        const upd = () => { const why = blockedWhy(); b.disabled = !!why; b.title = why || tr('Alle Looks im Takt zeigen: Leertaste hält an, Eingabetaste übernimmt, Esc bricht ab'); };
        new root.MutationObserver(upd).observe(d.getElementById('lib'), { attributes: true, attributeFilter: ['hidden', 'class'] });
        upd();
      }
      return true;
    };
    if (place()) return;
    mo = new root.MutationObserver(() => { if (place()) mo.disconnect(); });
    mo.observe(d.body, { childList: true });
  }

  /* Stufe 12 A: Object.assign kopiert Getter nur als Wert (immer false/idle). Darum die Eigenschaften mit ihren Getter-Beschreibungen anhaengen. */
  const api = Object.assign({}, core, {
    init, start,
    seen() { return run ? run.seen.slice() : lastSeen.slice(); },
    cancel() { if (run) finish(false); }, accept() { if (run) finish(true); }, toggle() { if (run) toggle(); },
    setBeat(ms) { if (run) setBeat(ms); else if (BEATS.indexOf(ms) >= 0) beatChoice = ms; }
  });
  Object.defineProperties(api, {
    isRunning: { enumerable: true, get() { return !!(M && M.active); } },
    state: { enumerable: true, get() { return M ? M.state : 'idle'; } },
    beat: { enumerable: true, get() { return beatChoice; } }
  });

  if (typeof module !== 'undefined' && module.exports) module.exports = core;
  else root.DotFlip = api;
})(typeof self !== 'undefined' ? self : this);
