'use strict';
/* DOT LAB - Stufe 12 D: Showreel-Export (R2), window.DotShowreel.
   Eine Folge von Looks (Reihenfolge waehlbar), ein Takt in Sekunden (0,25 bis 5 s), harte Schnitte; Ausgabe als Video (WebM, bildgenau), GIF oder PNG-Folge (ZIP).
   Teil 1 (rein, ohne DOM, per Node testbar): Takt, Plan (schedule: Bild -> Look ohne Rundungsdrift), GIF-Bildzeiten, Grenzen, Texte, Auswahl.
   Teil 2 (Browser): Blatt zur Bedienung und der Lauf. app.js liefert die Haken ueber DotShowreel.init(hooks):
     entries() -> Looks der Bibliothek, apply(e) -> Look anwenden (wie in der Bibliothek), snapshot() / restore(sn) / begin() / end(): Zustand sichern und exakt wiederherstellen
     (ein Lauf = kein Verlaufseintrag, kein Autosave), blocked() -> Hinweistext oder '', fps(fmt), size(fmt) -> [B, H], exactOk(), render(fmt, opt) -> Promise<Blob|Uint8Array|null>, cancel(), h, btn, toast. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B4: Node-Tests */
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const BEAT_MIN = 0.25, BEAT_MAX = 5, BEAT_DEFAULT = 1, BEAT_STEP = 0.05, BEAT_PRESETS = [0.25, 0.5, 1, 2, 5];
  const FORMATS = [['webm', tr('Video (WebM)')], ['gif', 'GIF'], ['png', tr('PNG-Folge (ZIP)')]];
  const LIMIT = { webm: 3600, gif: 600, png: 1800 };   /* groesste Bildzahl je Format (Speicher: GIF und PNG halten alle Bilder bis zum Schluss) */
  const DEFAULT_CAP = 6;                                 /* ohne Auswahl: die ersten sechs Looks */

  /* ---------- Teil 1: reine Funktionen ---------- */
  const r2 = v => Math.round(v * 100) / 100;
  function clampBeat(b) { b = +b; if (!(b > 0)) return BEAT_DEFAULT; return r2(Math.min(BEAT_MAX, Math.max(BEAT_MIN, Math.round(b / BEAT_STEP) * BEAT_STEP))); }
  /* Plan: n Abschnitte zu je `beat` Sekunden bei fps Bildern/s. Grenze k = round(k * beat * fps), jede einzeln aus dem Produkt (keine summierte Rundung = kein Drift),
     jeder Abschnitt hat mindestens ein Bild. index[i] = Abschnitt (Look) von Bild i. Bild k gehoert genau einem Look: harte Schnitte. */
  function schedule(n, beat, fps) {
    n = Math.max(0, n | 0); fps = fps > 0 ? +fps : 30; beat = clampBeat(beat);
    const bounds = [0];
    for (let k = 1; k <= n; k++) bounds.push(Math.max(bounds[k - 1] + 1, Math.round(k * beat * fps)));
    const frames = bounds[n], index = new Array(frames);
    for (let k = 0; k < n; k++) for (let i = bounds[k]; i < bounds[k + 1]; i++) index[i] = k;
    return { n, beat, fps, frames, bounds, index, seconds: frames / fps };
  }
  /* GIF-Bildzeiten in 1/100 s je Bild: aus der laufenden Summe gerundet, Gesamtdauer = round(Bilder * 100 / fps) ohne Drift */
  function gifDelays(frames, fps) { const f = fps > 0 ? fps : 15, out = []; for (let i = 0; i < frames; i++) out.push(Math.round((i + 1) * 100 / f) - Math.round(i * 100 / f)); return out; }
  /* Grund, warum ein Plan nicht exportiert werden kann ('' = geht) */
  function limitWhy(fmt, frames, n) {
    if (!(n > 0)) return tr('Die Folge ist leer.');
    const lim = LIMIT[fmt] || LIMIT.webm;
    return frames > lim ? tr('Zu lang für dieses Format ({n} Bilder, höchstens {max}). Takt verkürzen oder weniger Looks wählen.', { n: frames, max: lim }) : '';
  }
  const fmtSec = s => String(r2(s)).replace('.', globalThis.I18n.decimal);
  function lengthText(n, beat, fps) { const sc = schedule(n, beat, fps); return (n === 1 ? tr('1 Look') : tr('{n} Looks', { n })) + ' · ' + fmtSec(sc.seconds) + ' s · ' + tr('{n} Bilder', { n: sc.frames }); }
  function moveItem(list, i, dir) { const j = i + (dir < 0 ? -1 : 1); if (i < 0 || i >= list.length || j < 0 || j >= list.length) return list.slice(); const o = list.slice(); const t = o[i]; o[i] = o[j]; o[j] = t; return o; }
  /* Einträge zu Kennungen in der Reihenfolge der Kennungen; Unbekanntes und Doppeltes fällt weg; nur Looks mit Daten */
  function pickEntries(entries, ids) {
    const m = new Map(); (entries || []).forEach(e => { if (e && e.kind === 'look' && e.data) m.set(e.id, e); });
    const seen = new Set(), out = [];
    (ids || []).forEach(id => { if (m.has(id) && !seen.has(id)) { seen.add(id); out.push(m.get(id)); } });
    return out;
  }
  /* Vorbelegung: im Daumenkino gesehene Looks (ab zwei), sonst die gefilterte Bibliothek (wenn sie eingegrenzt ist), sonst die ersten Looks */
  function initialPick(seen, visible, allIds, cap) {
    const ok = new Set(allIds), s = (seen || []).filter(id => ok.has(id)), v = (visible || []).filter(id => ok.has(id));
    if (s.length >= 2) return s;
    if (v.length > 0 && v.length < allIds.length) return v;
    return allIds.slice(0, cap > 0 ? cap : DEFAULT_CAP);
  }

  const core = { BEAT_MIN, BEAT_MAX, BEAT_DEFAULT, BEAT_STEP, BEAT_PRESETS, FORMATS, LIMIT, DEFAULT_CAP, clampBeat, schedule, gifDelays, limitWhy, fmtSec, lengthText, moveItem, pickEntries, initialPick };

  /* ---------- Teil 2: Browser ---------- */
  let hooks = null, ui = null, sel = [], beat = BEAT_DEFAULT, fmt = 'webm', running = false, note = '', opener = null;
  const doc = () => root.document;
  const looks = () => (hooks ? hooks.entries() : []).filter(e => e && e.kind === 'look' && e.data);
  const lookIds = () => looks().map(e => e.id);

  function init(h) { hooks = h; mountLibButton(); }

  function refFps() { return hooks.fps(fmt); }
  function why() {
    if (!hooks) return tr('Showreel ist nicht bereit.');
    return (hooks.blocked && hooks.blocked()) || '';
  }

  /* ---------- Lauf ---------- */
  async function run(o) {
    o = o || {};
    if (!hooks || running) return null;
    const w = why(); if (w) { hooks.toast(w, true); return null; }
    const f = o.fmt || fmt, list = pickEntries(looks(), o.ids || sel), b = clampBeat(o.beat != null ? o.beat : beat);
    if (!list.length) { hooks.toast(tr('Für das Showreel fehlen Looks.'), true); return null; }
    if (f === 'webm' && !hooks.exactOk()) { hooks.toast(tr('Bildgenaues Video ist hier nicht verfügbar. GIF oder PNG-Folge wählen.'), true); return null; }
    const fps = o.fps || hooks.fps(f), sc = schedule(list.length, b, fps), lim = limitWhy(f, sc.frames, list.length);
    if (lim) { hooks.toast(lim, true); return null; }
    running = true; note = ''; paintRun(true); const t0 = root.performance.now();
    const sn = hooks.snapshot(); hooks.begin();
    let cur = -1, ended = false;
    const finish = () => { if (ended) return; ended = true; hooks.restore(sn); hooks.end(); };
    let out = null, err = null;
    try {
      out = await hooks.render(f, {
        frames: sc.frames, fps, label: tr('Showreel'), name: 'showreel', save: o.save !== false,
        groups: sc.index, delays: f === 'gif' ? gifDelays(sc.frames, fps) : null,
        resolveAt(i) { const k = sc.index[i]; if (k !== cur) { cur = k; hooks.apply(list[k]); } },
        onProgress(i, n) { paintProg(i, n, sc.index[Math.min(sc.frames - 1, Math.max(0, i - 1))], list.length); },
        beforeSave: finish
      });
    } catch (e) { err = e; }
    finish(); running = false;
    const ms = Math.round(root.performance.now() - t0);
    note = err ? tr('Fehlgeschlagen: {msg}', { msg: err.message }) : out ? tr('Fertig: {info} in {s} s gerechnet.', { info: lengthText(list.length, b, fps), s: fmtSec(ms / 1000) }) : tr('Abgebrochen. Der Zustand ist wie vorher.');
    paintRun(false);
    return { ok: !!out, blob: out, frames: sc.frames, fps, looks: list.map(e => e.id), ms, error: err ? err.message : '' };
  }

  /* ---------- Blatt ---------- */
  function libVisible() { const L = root.DotLibrary; return L && L.visibleIds ? L.visibleIds() : null; }
  function open(o) {
    if (!hooks) return false; o = o || {};
    const w = why(); if (w) { hooks.toast(w, true); return false; }
    const all = lookIds();
    let ids = o.ids ? o.ids.filter(id => all.indexOf(id) >= 0) : null;
    if (!ids || !ids.length) {
      const keep = sel.filter(id => all.indexOf(id) >= 0);
      ids = !o.ids && keep.length ? keep : initialPick(root.DotFlip && root.DotFlip.seen ? root.DotFlip.seen() : [], o.visible || libVisible(), all, DEFAULT_CAP);
    }
    sel = ids; note = '';
    if (!ui) ui = buildUI();
    opener = doc().activeElement;
    if (ui.sheet.hidden) { ui.sheet.hidden = false; void ui.sheet.offsetWidth; }
    ui.sheet.classList.add('on'); doc().body.classList.add('sr-open');
    ui.paint(); ui.search.value = ''; ui.paintPick(); ui.exp.focus();
    return true;
  }
  function close() {
    if (!ui || running) return;
    ui.sheet.classList.remove('on'); ui.sheet.hidden = true; doc().body.classList.remove('sr-open');
    if (opener && opener.focus && opener.isConnected) opener.focus();
  }
  const isOpen = () => !!ui && !ui.sheet.hidden;
  function paintRun(on) { if (ui) ui.run(on); }
  function paintProg(i, n, k, total) { if (ui) ui.prog(i, n, k, total); }

  function buildUI() {
    const h = hooks.h, btn = hooks.btn, d = doc();
    const count = h('span', { class: 'sr-count', role: 'status', 'aria-live': 'polite' });
    const closeB = btn(tr('Schließen'), () => close(), 'secondary sm', tr('Schließen (Esc)'));
    const seq = h('ol', { class: 'sr-seq', 'aria-label': tr('Folge der Looks') });
    const empty = h('p', { class: 'sr-empty', hidden: true, text: tr('Noch keine Looks in der Folge. Unten einen hinzufügen oder eine Quelle wählen.') });
    const srcB = (label, title, fn) => { const b = h('button', { type: 'button', class: 'sr-link', title }, label); b.addEventListener('click', fn); return b; };
    const srcRow = h('div', { class: 'sr-src', role: 'group', 'aria-label': tr('Folge füllen') },
      srcB(tr('Alle Looks'), tr('Alle Looks der Bibliothek'), () => { sel = lookIds(); paint(); }),
      srcB(tr('Bibliothek-Auswahl'), tr('Die Looks, die in der Bibliothek gerade sichtbar sind'), () => { const v = libVisible(); sel = (v ? v : lookIds()).filter(id => lookIds().indexOf(id) >= 0); paint(); }),
      srcB(tr('Daumenkino'), tr('Die im Daumenkino gesehenen Looks'), () => { const s = root.DotFlip && root.DotFlip.seen ? root.DotFlip.seen() : []; if (!s.length) { hooks.toast(tr('Im Daumenkino wurde noch nichts angesehen.'), true); return; } sel = s.filter(id => lookIds().indexOf(id) >= 0); paint(); }),
      srcB(tr('Leeren'), tr('Folge leeren'), () => { sel = []; paint(); }));
    const search = h('input', { type: 'search', class: 'sr-search', placeholder: tr('Looks suchen: Name oder Kennung'), 'aria-label': tr('Looks zum Hinzufügen suchen'), autocomplete: 'off', spellcheck: 'false' });
    const pick = h('ul', { class: 'sr-pick', role: 'list' });
    const more = h('p', { class: 'sr-more', hidden: true });
    /* Takt */
    const out = h('output', { class: 'sr-out', 'aria-live': 'off' });
    const rng = h('input', { type: 'range', class: 'sr-range', min: BEAT_MIN, max: BEAT_MAX, step: BEAT_STEP, value: beat, 'aria-label': tr('Takt in Sekunden') });
    const presets = BEAT_PRESETS.map(v => { const b = h('button', { type: 'button', class: 'sr-seg-b', 'data-v': v, title: tr('Takt {s} s', { s: fmtSec(v) }) }, fmtSec(v)); b.addEventListener('click', () => { setBeat(v); }); return b; });
    const beatSeg = h('div', { class: 'sr-seg', role: 'group', 'aria-label': tr('Takt wählen (Sekunden)') }, ...presets);
    rng.addEventListener('input', () => setBeat(+rng.value));
    /* Format */
    const fbs = FORMATS.map(([k, l]) => { const b = h('button', { type: 'button', class: 'sr-seg-b', 'data-f': k }, l); b.addEventListener('click', () => { if (b.disabled) return; fmt = k; paint(); }); return b; });
    const fmtSeg = h('div', { class: 'sr-seg', role: 'group', 'aria-label': tr('Format') }, ...fbs);
    const info = h('p', { class: 'sr-info', role: 'status', 'aria-live': 'polite' });
    const hint = h('p', { class: 'sr-hint', text: tr('Harte Schnitte, jeder Look so, wie er in der Bibliothek erscheint. Größe und Bildrate wie im Reiter „Speichern“. Dein Stand bleibt unverändert.') });
    const fill = h('i'), line = h('div', { class: 'sr-line', 'aria-hidden': 'true' }, fill);
    const prog = h('p', { class: 'sr-prog', role: 'status', 'aria-live': 'polite' });
    const exp = btn(tr('Exportieren'), () => { run(); }, 'primary', tr('Showreel rechnen und speichern'));
    const cancel = btn(tr('Abbrechen'), () => { if (hooks.cancel) hooks.cancel(); }, 'secondary', tr('Export abbrechen'));
    cancel.hidden = true;
    const addBox = h('details', { class: 'sr-addbox' }, h('summary', { text: tr('Looks hinzufügen') }), search, pick, more);
    const bodyEl = h('div', { class: 'sr-body' },
        h('h3', { class: 'sr-h', text: tr('Folge') }), seq, empty, srcRow,
        addBox,
        h('h3', { class: 'sr-h', text: tr('Takt (Sekunden pro Look)') }), h('div', { class: 'sr-beat' }, rng, out), beatSeg,
        h('h3', { class: 'sr-h', text: tr('Format') }), fmtSeg, info, hint);
    const sheet = h('aside', { class: 'sr', id: 'sr', role: 'dialog', 'aria-label': tr('Showreel exportieren'), hidden: true },
      h('header', { class: 'sr-head' }, h('h2', { text: tr('Showreel') }), count, closeB), bodyEl,
      h('footer', { class: 'sr-foot' }, line, prog, h('div', { class: 'sr-btns' }, cancel, exp)));
    d.body.append(sheet);

    function setBeat(v) { beat = clampBeat(v); rng.value = beat; paintInfo(); }
    function names() { const m = new Map(); looks().forEach(e => m.set(e.id, e)); return m; }
    function paintSeq() {
      const m = names(); seq.textContent = '';
      sel.forEach((id, i) => {
        const e = m.get(id); if (!e) return;
        const mk = (t, title, fn, dis) => { const b = btn(t, fn, 'icon sm', title); b.setAttribute('aria-label', title + ': ' + tr(e.name)); if (dis) b.disabled = true; return b; };
        seq.append(h('li', { class: 'sr-row' },
          h('span', { class: 'sr-no', text: String(i + 1).padStart(2, '0') }),
          h('span', { class: 'sr-nm' }, h('b', { text: e.code || '' }), ' ', tr(e.name)),
          h('span', { class: 'sr-ops' },
            mk(DotIcons.el('arrow'), tr('Nach oben'), () => { sel = moveItem(sel, i, -1); paint(); focusOp(i - 1, 0); }, i === 0),
            mk(DotIcons.el('arrow', { rotate: 180 }), tr('Nach unten'), () => { sel = moveItem(sel, i, 1); paint(); focusOp(i + 1, 1); }, i === sel.length - 1),
            mk('×', tr('Entfernen'), () => { sel = sel.filter((x, j) => j !== i); paint(); }))));
      });
      empty.hidden = sel.length > 0;
    }
    function focusOp(i, which) { const r = seq.children[i]; if (!r) return; const bs = r.querySelectorAll('.sr-ops button'); const b = bs[which]; if (b && !b.disabled) b.focus(); else if (bs[2]) bs[2].focus(); }
    function paintPick() {
      const q = search.value, have = new Set(sel); let list = looks().filter(e => !have.has(e.id));
      if (q.trim()) list = root.DotLibrary && root.DotLibrary.filterEntries ? root.DotLibrary.filterEntries(list, { query: q }) : list.filter(e => (e.name + ' ' + (e.code || '')).toLowerCase().indexOf(q.trim().toLowerCase()) >= 0);
      const SHOW = 30; pick.textContent = '';
      list.slice(0, SHOW).forEach(e => {
        const b = h('button', { type: 'button', class: 'sr-add', title: tr('Zur Folge hinzufügen: {name}', { name: tr(e.name) }) }, h('span', { class: 'sr-plus', 'aria-hidden': 'true', text: '+' }), h('b', { text: e.code || '' }), ' ', tr(e.name));
        b.addEventListener('click', () => { sel = sel.concat(e.id); paint(); });
        pick.append(h('li', {}, b));
      });
      more.hidden = list.length <= SHOW; more.textContent = list.length > SHOW ? tr('{n} weitere: Suche eingrenzen.', { n: list.length - SHOW }) : '';
    }
    function paintInfo() {
      const fps = refFps(), sz = hooks.size(fmt), sc = schedule(sel.length, beat, fps), lim = limitWhy(fmt, sc.frames, sel.length);
      out.textContent = fmtSec(beat) + ' s'; count.textContent = sel.length ? lengthText(sel.length, beat, fps) : tr('Keine Looks');
      info.textContent = (sel.length ? lengthText(sel.length, beat, fps) : tr('Keine Looks')) + ' · ' + sz[0] + ' × ' + sz[1] + ' px · ' + fps + ' ' + tr('Bilder/s') + (lim ? ' – ' + lim : '');
      info.classList.toggle('bad', !!lim);
      presets.forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.v === beat)));
      exp.disabled = !!lim || running; exp.title = lim || tr('Showreel rechnen und speichern');
    }
    function paint() {
      fbs.forEach(b => { const k = b.dataset.f, off = k === 'webm' && !hooks.exactOk(); b.disabled = off; b.title = off ? tr('Bildgenaues Video ist hier nicht verfügbar') : ''; b.setAttribute('aria-pressed', String(k === fmt)); });
      if (fmt === 'webm' && !hooks.exactOk()) fmt = 'gif';
      paintSeq(); paintPick(); rng.value = beat; paintInfo();
      if (!sel.length) addBox.open = true;
      prog.textContent = note;
    }
    search.addEventListener('input', () => paintPick());
    sheet.addEventListener('keydown', ev => {
      if (ev.key === 'Escape' && !ev.defaultPrevented) { ev.preventDefault(); ev.stopPropagation(); if (running) { if (hooks.cancel) hooks.cancel(); } else close(); return; }
      if (ev.key === 'Tab') {
        const f = [...sheet.querySelectorAll('button, input')].filter(x => !x.disabled && !x.hidden && x.offsetParent !== null);
        if (!f.length) return; const first = f[0], last = f[f.length - 1];
        if (ev.shiftKey && d.activeElement === first) { ev.preventDefault(); last.focus(); } else if (!ev.shiftKey && d.activeElement === last) { ev.preventDefault(); first.focus(); }
      }
    });
    return {
      sheet, search, exp, paint, paintPick,
      run(on) {
        sheet.classList.toggle('running', on); cancel.hidden = !on; exp.hidden = on; closeB.disabled = on;
        bodyEl.inert = on;
        if (on) { prog.textContent = tr('Rechne …'); fill.style.transform = 'scaleX(0)'; cancel.focus(); }
        else { fill.style.transform = 'scaleX(0)'; paint(); exp.focus(); }
      },
      prog(i, n, k, total) { fill.style.transform = 'scaleX(' + (n ? Math.min(1, i / n) : 0).toFixed(3) + ')'; prog.textContent = tr('Look {k} von {total} · Bild {i} / {n}', { k: k + 1, total, i, n }); }
    };
  }

  /* ---------- Knopf in der Bibliothek (wie beim Daumenkino: eingehaengt, sobald das Blatt gebaut ist) ---------- */
  function mountLibButton() {
    const d = doc(); if (!d || !root.MutationObserver) return;
    let mo = null;
    const place = () => {
      const head = d.querySelector('#lib .lib-head'); if (!head) return false;
      if (!head.querySelector('.sr-open')) {
        const tip = tr('Eine Folge von Looks als Video, GIF oder PNG-Folge speichern');
        const b = hooks.btn(tr('Showreel'), () => { const v = libVisible(); if (root.DotLibrary && root.DotLibrary.close) root.DotLibrary.close(); open({ visible: v }); }, 'secondary sm', tip);
        b.classList.add('sr-open'); head.insertBefore(b, head.lastElementChild);
        const upd = () => { const w = why(); b.disabled = !!w; b.title = w || tip; };
        new root.MutationObserver(upd).observe(d.getElementById('lib'), { attributes: true, attributeFilter: ['hidden', 'class'] });
        upd();
      }
      return true;
    };
    if (place()) return;
    mo = new root.MutationObserver(() => { if (place()) mo.disconnect(); });
    mo.observe(d.body, { childList: true });
  }

  const api = Object.assign({}, core, { init, open, close, run });
  Object.defineProperties(api, {
    isOpen: { enumerable: true, get() { return isOpen(); } },
    isRunning: { enumerable: true, get() { return running; } },
    selection: { enumerable: true, get() { return sel.slice(); } },
    format: { enumerable: true, get() { return fmt; }, set(v) { if (FORMATS.some(f => f[0] === v)) { fmt = v; if (ui) ui.paint(); } } },
    beat: { enumerable: true, get() { return beat; }, set(v) { beat = clampBeat(v); if (ui) ui.paint(); } }
  });

  if (typeof module !== 'undefined' && module.exports) module.exports = core;
  else root.DotShowreel = api;
})(typeof self !== 'undefined' ? self : this);
