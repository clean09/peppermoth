/* DOT LAB - Befehlspalette (D15, Strg+K): findet Regler, Effekte, Stile, Paletten, Looks, Tabs und Aktionen.
   Eigenstaendiges Modul ohne Bibliotheken. Einbindung siehe init(api) unten; in Node ohne DOM ladbar (Tests).
   api (alles optional, was fehlt, wird uebersprungen):
     tabs: [[id, Label, Hinweis], ...]      showTab(id)
     sliders(): [{label, path, tab}]        findSlider(path) -> Element | null (Standard: .row.sld[data-path] im DOM)
     fx: D.FX                               addFx(id)
     styles: [[id, Label, Hinweis], ...]    applyStyle(id)
     looks: D.LOOKS                         applyLook(i)
     palettes: D.PALETTES                   applyPalette(i)
     actions: [{label, run, keys, hint, show?}] (show() false = Eintrag nicht anbieten)    toast(msg, isErr)  */
(function (root) {
  'use strict';
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 A: Node-Tests */
  /* Daten (Labels, Hinweise) bleiben Deutsch; uebersetzt wird beim Aufbau des Index und der Oberflaeche. Jeder Eintrag merkt sein deutsches Label in .src (Schluessel fuer "Zuletzt" und die Top-Liste). */
  const tr = (s, v) => globalThis.I18n.t(s, v);
  /* i18n-done */

  /* ---------- Normalisierung ---------- */
  const UML = { 'ä': 'ae', 'ö': 'oe', 'ü': 'ue', 'ß': 'ss', 'Ä': 'ae', 'Ö': 'oe', 'Ü': 'ue' };
  /* normalisiert und liefert die Zuordnung normalisiert -> Originalindex (fuer die Hervorhebung) */
  function normMap(s) {
    s = String(s == null ? '' : s);
    let n = '';
    const map = [];
    for (let i = 0; i < s.length; i++) {
      let c = s[i];
      let r = UML[c];
      if (r == null) {
        r = c.toLowerCase();
        if (r.normalize) { const d = r.normalize('NFD').replace(/[̀-ͯ]/g, ''); if (d) r = d; }
      }
      for (let k = 0; k < r.length; k++) { n += r[k]; map.push(i); }
    }
    return { n, map };
  }
  const norm = s => normMap(s).n;
  const isAl = c => /[a-z0-9]/.test(c);
  function wordsOf(n) { /* [{w, s}] Woerter mit Startindex im normalisierten Text */
    const out = [];
    let i = 0;
    while (i < n.length) {
      while (i < n.length && !isAl(n[i])) i++;
      const s = i;
      while (i < n.length && isAl(n[i])) i++;
      if (i > s) out.push({ w: n.slice(s, i), s });
    }
    return out;
  }
  /* grobe deutsche Flexion: Endungen abschneiden ("wellen" -> "welle" -> "well") */
  const SUFFIX = ['en', 'er', 'es', 'em', 'n', 'e', 's'];
  function variants(tok) {
    const out = [{ v: tok, drop: 0 }];
    let cur = tok;
    for (let step = 0; step < 2; step++) {
      let cut = null;
      for (const sf of SUFFIX) if (cur.length - sf.length >= 3 && cur.endsWith(sf)) { cut = sf; break; }
      if (!cut) break;
      cur = cur.slice(0, cur.length - cut.length);
      out.push({ v: cur, drop: tok.length - cur.length });
    }
    return out;
  }

  /* ---------- Treffer eines Suchworts in einem Text ---------- */
  /* liefert {score, ranges: [[start,end] im normalisierten Text]} oder null */
  function matchToken(tok, n, ws, noSeq) {
    let best = null;
    const take = (score, ranges) => { if (!best || score > best.score) best = { score, ranges }; };
    for (const { v, drop } of variants(tok)) {
      const pen = drop * 7;
      for (let i = 0; i < ws.length; i++) { /* Wortanfang */
        const w = ws[i];
        if (w.w.startsWith(v)) take(100 + 12 * v.length - pen + (w.w.length === v.length ? 18 : 0) - Math.min(i, 3) * 2, [[w.s, w.s + v.length]]);
        else if (v.length >= 4 && v.startsWith(w.w) && w.w.length >= 4) take(70 + 8 * w.w.length - pen, [[w.s, w.s + w.w.length]]); /* Wort ist Stamm des Suchworts */
      }
      const k = n.indexOf(v);
      if (k >= 0 && v.length >= 2) take(50 + 6 * v.length - pen, [[k, k + v.length]]);
    }
    if (!best && !noSeq && tok.length >= 4) { /* Teilfolge (Stufe 14 C3: nur im Namen, ab vier Buchstaben und dicht beieinander; "svg" findet nicht mehr "Spektral-Vorhang") */
      let j = 0, last = -2, sc = 8;
      const hit = [];
      const starts = new Set(ws.map(w => w.s));
      for (let i = 0; i < n.length && j < tok.length; i++) {
        if (n[i] === tok[j]) {
          sc += 3 + (starts.has(i) ? 6 : 0) + (i === last + 1 ? 5 : 0);
          hit.push([i, i + 1]); last = i; j++;
        }
      }
      if (j === tok.length && hit[hit.length - 1][1] - hit[0][0] <= tok.length + 2) take(sc - (n.length - tok.length) * 0.2, hit);
    }
    return best;
  }

  /* match(query, text): {score, ranges (Originalindizes)} oder null. Alle Suchworte muessen treffen. */
  function match(query, text, noSeq) {
    const q = norm(query).split(/[^a-z0-9]+/).filter(Boolean);
    if (!q.length) return { score: 1, ranges: [] };
    const { n, map } = normMap(text);
    const ws = wordsOf(n);
    let score = 0;
    const ranges = [];
    for (const tok of q) {
      const m = matchToken(tok, n, ws, noSeq);
      if (!m) return null;
      score += m.score;
      m.ranges.forEach(r => ranges.push(r));
    }
    score -= Math.min(n.length, 40) * 0.15; /* kuerzere Treffer vorn */
    return { score, ranges: toOrig(mergeRanges(ranges), map, String(text).length) };
  }
  function mergeRanges(rs) {
    rs = rs.slice().sort((a, b) => a[0] - b[0]);
    const out = [];
    rs.forEach(r => { const l = out[out.length - 1]; if (l && r[0] <= l[1]) l[1] = Math.max(l[1], r[1]); else out.push([r[0], r[1]]); });
    return out;
  }
  function toOrig(rs, map, len) {
    const out = [];
    rs.forEach(r => {
      const a = map[r[0]], b = map[r[1] - 1] + 1;
      if (a == null || b == null) return;
      const l = out[out.length - 1];
      if (l && a <= l[1]) l[1] = Math.max(l[1], b); else out.push([a, Math.min(b, len)]);
    });
    return out;
  }
  /* fuzzy(query, text): Zahl, 0 = kein Treffer; leere Eingabe trifft alles schwach (1) */
  function fuzzy(query, text) {
    const m = match(query, text);
    return m ? Math.max(1, m.score) : 0;
  }

  /* ---------- Synonyme (nur hier gepflegt, data.js bleibt unveraendert) ---------- */
  const SYN_STYLE = {
    raster: 'dither rasterung bayer rauschen muster pixel',
    ed: 'diffusion fehlerdiffusion floyd steinberg atkinson dither',
    halftone: 'halbton halbtonraster halbtoene punkte druck zeitung cmyk raster',
    ascii: 'text zeichen buchstaben schrift glyphen',
    contour: 'linien hoehenlinien konturen stich',
    mosaic: 'mosaik kacheln fliesen quadrate hex led',
    shapes: 'formen wandler formwandler symbole',
    none: 'ohne kein nur bild'
  };
  const SYN_TAB = {
    src: 'quelle bild video kamera generator format ausschnitt',
    media: 'medien ebenen logo bilder overlay',
    text: 'text schrift logo beschriftung',
    img: 'bild licht farbe schaerfe filter helligkeit kontrast',
    style: 'stil raster punkte rasterung',
    color: 'farbe paletten farben',
    fx: 'effekte nachbearbeitung filter karte',
    motion: 'bewegung animation wiedergabe modulation lfo fluid',
    export: 'export speichern ausgabe gif svg png video',
    desktop: 'desktop hintergrund wallpaper'
  };
  const SYN_FX = {
    wave: 'wellen wogen wellig verzerren',
    glow: 'gluehen leuchten bloom',
    blur: 'weichzeichner unschaerfe',
    grain: 'korn rauschen film',
    vignette: 'abdunkeln rand',
    hue: 'farbton farbrotation',
    thermal: 'waerme infrarot',
    edge: 'kanten leuchten umriss'
  };
  const TAB_OF_GROUP = { src: 'src', gen: 'src', text: 'text', frame: 'src', adj: 'img', cin: 'img', style: 'style', col: 'color', anim: 'motion', fluid: 'motion', lens: 'motion' };

  /* ---------- Index ---------- */
  const KIND = { slider: 'Regler', fx: 'Effekt', style: 'Stil', palette: 'Palette', look: 'Look', recipe: 'Rezept', preset: 'Voreinstellung', tab: 'Baustein', action: 'Aktion' };
  const KIND_BONUS = { fx: 6, style: 6, look: 4, recipe: 4, preset: 4, palette: 3, tab: 3, action: 5, slider: 0 };

  /* buildIndex(api): [{kind, kindLabel, label, ctx, keys, run}] */
  function buildIndex(api) {
    api = api || {};
    const idx = [];
    const tabName = {};
    (api.tabs || []).forEach(t => { tabName[t[0]] = tr(t[1]); });
    /* extra.pre: label ist schon uebersetzt, extra.src das deutsche Label (zusammengesetzte Namen); sonst wird label und ctx hier uebersetzt */
    const add = (kind, label, ctx, keys, run, extra) => {
      const pre = !!(extra && extra.pre), src = pre ? extra.src : label, lab = pre ? label : tr(label);
      idx.push(Object.assign({ kind, kindLabel: tr(KIND[kind]), label: lab, src, ctx: tr(ctx || ''), keys: (lab !== src ? src + ' ' : '') + (keys || ''), run }, extra || {}));
    };

    (api.actions || []).filter(a => !a.show || a.show()).forEach(a => add('action', a.label, a.hint || '', a.keys || '', a.run, a.src ? { pre: true, src: a.src } : undefined));
    (api.tabs || []).forEach((t, i) => add('tab', t[1], t[2] || '', SYN_TAB[t[0]] || '', () => api.showTab && api.showTab(t[0]), { id: t[0], num: i + 1 }));
    (api.styles || []).forEach(s => add('style', s[1], s[2] || '', SYN_STYLE[s[0]] || '', () => api.applyStyle && api.applyStyle(s[0]), { id: s[0] }));
    (api.fx || []).forEach(f => add('fx', f.label, f.cat || 'Effekt', (SYN_FX[f.id] || '') + ' ' + (f.cat || '') + ' ' + (f.keys || ''), () => api.addFx && api.addFx(f.id), { id: f.id }));
    if (api.library) {   /* K3: Stil-Bibliothek (Looks, Rezepte, eigene Eintraege, Voreinstellungen) */
      /* Stufe 11: Kennung (K14) steht im Kontext und in den Suchschluesseln, dazu Stil-Nummern (L9, N3) und Stimmungen */
      api.library().forEach(e => add(e.kind, e.name, (e.code ? e.code + ' · ' : '') + (e.own ? tr('Eigener') + ' ' : '') + tr(e.group === 'kit' ? 'Baukasten' : (KIND[e.kind] || 'Look')), [e.code || '', (e.tags || []).join(' '), (e.stil || []).join(' '), (e.mood || []).join(' ')].join(' ').trim(), () => api.applyLibrary && api.applyLibrary(e), { id: e.id }));
    } else (api.looks || []).forEach((L, i) => add('look', L.name, 'Look', '', () => api.applyLook && api.applyLook(i), { id: i }));
    (api.palettes || []).forEach((p, i) => add('palette', p[1], 'Palette', p[0] + ' farben', () => api.applyPalette && api.applyPalette(i), { id: p[0] }));
    (api.snapshots ? api.snapshots() : []).forEach(s => {   /* F8 */
      add('action', tr('Schnappschuss: {name}', { name: s.name }), 'Anwenden', 'schnappschuss stand merken', () => api.applySnapshot && api.applySnapshot(s.id), { pre: true, src: 'Schnappschuss: ' + s.name });
      add('action', tr('Vergleichen mit: {name}', { name: s.name }), 'Teilungsansicht', 'schnappschuss stand vergleich vorher nachher split', () => api.compareSnapshot && api.compareSnapshot(s.id), { pre: true, src: 'Vergleichen mit: ' + s.name });
    });
    (api.ownPalettes ? api.ownPalettes() : []).forEach(p => add('palette', p.name, 'Eigene Palette', 'eigene palette farben', () => api.applyOwnPalette && api.applyOwnPalette(p.id), { id: p.id }));   /* F3 */
    const seen = new Set();
    ((api.sliders && api.sliders()) || []).forEach(s => {
      const k = s.path;
      if (!s.label || seen.has(k)) return;
      seen.add(k);
      const vis = !!findRow(api, s.path); /* aktuell sichtbare Regler vor versteckten (z. B. Generator-Regler) */
      add('slider', s.label, (tabName[s.tab] || s.tab || '') + (s.group ? ' · ' + tr(s.group) : ''), k.replace(/[._]/g, ' '), () => jumpToSlider(api, s), { path: k, tab: s.tab, vis });
    });
    return idx;
  }

  /* suche(index, query, limit): sortierte Treffer mit .score und .ranges (Hervorhebung im Label) */
  /* Stufe 14 C3 (B1-16): leere Palette = zuletzt Verwendetes (opts.recent: Schluessel "Art|Name", neueste zuerst) und wenige Top-Aktionen, nicht alles */
  const TOP = ['Bild öffnen', 'Bild exportieren', 'Projekt speichern', 'Stil-Bibliothek öffnen', 'Hilfe und Tastenkürzel'];
  const entryKey = e => e.kind + '|' + (e.src || e.label);
  function search(index, query, limit, opts) {
    limit = limit || 40;
    const q = String(query || '').trim();
    if (!q) {
      const out = [], used = new Set();
      ((opts && opts.recent) || []).forEach(k => {
        const e = index.find(x => entryKey(x) === k);
        if (e && !used.has(e) && out.length < 5) { used.add(e); out.push(Object.assign({ score: 1, ranges: [] }, e, { kindLabel: tr('Zuletzt') })); }
      });
      TOP.forEach(lab => { const e = index.find(x => x.kind === 'action' && (x.src || x.label) === lab); if (e && !used.has(e)) { used.add(e); out.push(Object.assign({ score: 1, ranges: [] }, e, { kindLabel: tr('Häufig') })); } });
      if (!out.length) index.filter(x => x.kind === 'action').slice(0, 5).forEach(e => out.push(Object.assign({ score: 1, ranges: [] }, e)));   /* Rueckfall ohne bekannte Top-Aktionen */
      return out.slice(0, limit);
    }
    const out = [];
    index.forEach(e => {
      const ml = match(q, e.label);
      let sc = ml ? ml.score : 0;
      if (!ml) {
        /* Schluesselwoerter und Kontext: schwaecher gewichtet, aber jedes Suchwort muss irgendwo treffen */
        const mk = match(q, e.keys, true);
        const mc = match(q, e.ctx + ' ' + e.label, true);
        if (mk) sc = Math.max(sc, mk.score * 0.85);
        if (mc && mc.score * 0.6 > sc) sc = mc.score * 0.6;
        if (!sc) { /* Suchworte ueber Label + Schluesselwoerter verteilt */
          const mm = match(q, e.label + ' ' + e.keys + ' ' + e.ctx, true);
          if (mm) sc = mm.score * 0.5;
        }
      }
      if (sc > 0) out.push(Object.assign({}, e, { score: sc + (KIND_BONUS[e.kind] || 0) + (e.vis ? 4 : 0), ranges: ml ? ml.ranges : [] }));
    });
    out.sort((a, b) => b.score - a.score || a.label.length - b.label.length);
    return out.slice(0, limit);
  }

  /* ---------- Regler anspringen ---------- */
  function findRow(api, path) {
    if (api.findSlider) return api.findSlider(path);
    return typeof document !== 'undefined' ? document.querySelector('.row.sld[data-path="' + String(path).replace(/"/g, '\\"') + '"]') : null;
  }
  function jumpToSlider(api, s) {
    if (api.showTab && s.tab) api.showTab(s.tab);
    const find = () => findRow(api, s.path);
    const go = tries => {
      const row = find();
      if (!row) { if (tries > 0) setTimeout(() => go(tries - 1), 60); else if (api.toast) api.toast(tr('„{label}“ ist im aktuellen Modus nicht sichtbar – Tab {tab} geöffnet.', { label: s.label, tab: s.tab || '' })); return; }
      /* zugeklappte Gruppe aufmachen */
      const grp = row.closest && row.closest('.grp.closed');
      if (grp) { const hd = grp.querySelector('.grp-h'); if (hd) hd.click(); }
      row.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' });
      row.classList.remove('dp-flash'); void row.offsetWidth; row.classList.add('dp-flash');
      setTimeout(() => row.classList.remove('dp-flash'), 1600);
      const inp = row.querySelector('input'); if (inp) inp.focus({ preventScroll: true });
    };
    go(6);
  }
  const reduced = () => !!(typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ---------- Oberflaeche ---------- */
  const U = { api: null, index: [], root: null, input: null, list: null, items: [], sel: 0, opener: null, open: false, inited: false, lastQ: '' };

  function el(tag, attrs, kids) {
    const e = document.createElement(tag);
    for (const k in (attrs || {})) { if (k === 'text') e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]); }
    (kids || []).forEach(c => c && e.append(c));
    return e;
  }
  function build() {
    if (U.root) return;
    U.input = el('input', { type: 'text', class: 'dp-input', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'dp-list', 'aria-autocomplete': 'list', 'aria-label': tr('Befehl suchen'), placeholder: tr('Regler, Effekt, Stil, Palette …'), autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off' });
    U.list = el('ul', { class: 'dp-list', id: 'dp-list', role: 'listbox', 'aria-label': tr('Ergebnisse') });
    U.status = el('div', { class: 'dp-status', 'aria-live': 'polite', role: 'status' });
    const foot = el('div', { class: 'dp-foot' }, [
      el('span', { text: tr('Pfeiltasten wählen') }), el('span', { text: tr('Enter ausführen') }), el('span', { text: tr('Esc schließen') })
    ]);
    const box = el('div', { class: 'dp-box', role: 'dialog', 'aria-modal': 'true', 'aria-label': tr('Befehlspalette') }, [
      el('div', { class: 'dp-head' }, [el('span', { class: 'dp-k', 'aria-hidden': 'true', text: tr('Strg K') }), U.input]), U.list, U.status, foot
    ]);
    U.root = el('div', { class: 'dp-root', hidden: '' }, [el('div', { class: 'dp-scrim' }), box]);
    U.root.querySelector('.dp-scrim').addEventListener('mousedown', e => { e.preventDefault(); close(); });
    U.input.addEventListener('input', () => render(U.input.value));
    U.input.addEventListener('keydown', onInputKey);
    U.list.addEventListener('mousemove', e => { const li = e.target.closest && e.target.closest('.dp-item'); if (li) select(+li.dataset.i, false); });
    U.list.addEventListener('click', e => { const li = e.target.closest && e.target.closest('.dp-item'); if (li) run(+li.dataset.i); });
    /* Fokusfalle: Tab bleibt in der Palette */
    box.addEventListener('keydown', e => { if (e.key === 'Tab') { e.preventDefault(); U.input.focus(); } });
    document.body.append(U.root);
  }
  function hl(text, ranges) {
    const f = document.createDocumentFragment();
    let p = 0;
    (ranges || []).forEach(r => {
      if (r[0] > p) f.append(text.slice(p, r[0]));
      const m = document.createElement('mark'); m.textContent = text.slice(r[0], r[1]); f.append(m); p = r[1];
    });
    if (p < text.length) f.append(text.slice(p));
    return f;
  }
  function render(q) {
    U.lastQ = q;
    U.items = search(U.index, q, 40, { recent: recentList() });
    U.list.textContent = '';
    let prev = null;
    U.items.forEach((it, i) => {
      const li = el('li', { class: 'dp-item', role: 'option', id: 'dp-o' + i, 'data-i': String(i), 'data-kind': it.kind, 'aria-selected': 'false' });
      const tag = el('span', { class: 'dp-tag' });
      tag.textContent = it.kindLabel;
      if (it.kindLabel !== prev) li.classList.add('dp-first');
      prev = it.kindLabel;
      const lab = el('span', { class: 'dp-label' }); lab.append(hl(it.label, it.ranges));
      const ctx = el('span', { class: 'dp-ctx', text: it.ctx || '' });
      li.append(tag, lab, ctx);
      U.list.append(li);
    });
    U.status.textContent = !String(q).trim() ? tr('Tippen sucht in allen Reglern, Stilen, Effekten und Looks') : U.items.length ? (U.items.length === 1 ? tr('1 Treffer') : tr('{n} Treffer', { n: U.items.length })) : tr('Nichts gefunden');
    U.root.classList.toggle('dp-empty', !U.items.length);
    select(0, true);
  }
  function select(i, scroll) {
    if (!U.items.length) { U.sel = 0; U.input.removeAttribute('aria-activedescendant'); return; }
    U.sel = Math.max(0, Math.min(U.items.length - 1, i));
    Array.prototype.forEach.call(U.list.children, (li, j) => li.setAttribute('aria-selected', String(j === U.sel)));
    const cur = U.list.children[U.sel];
    U.input.setAttribute('aria-activedescendant', cur.id);
    if (scroll !== false && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
  }
  function onInputKey(e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); select((U.sel + 1) % Math.max(1, U.items.length)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); select((U.sel - 1 + U.items.length) % Math.max(1, U.items.length)); }
    else if (e.key === 'Home' && e.ctrlKey) { e.preventDefault(); select(0); }
    else if (e.key === 'PageDown') { e.preventDefault(); select(U.sel + 6); }
    else if (e.key === 'PageUp') { e.preventDefault(); select(U.sel - 6); }
    else if (e.key === 'Enter') { e.preventDefault(); run(U.sel); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
  }
  const RECENT_KEY = 'dotlab.palette.recent';
  function recentList() { try { const j = JSON.parse(localStorage.getItem(RECENT_KEY)); return Array.isArray(j) ? j.filter(x => typeof x === 'string').slice(0, 12) : []; } catch (e) { return []; } }
  function remember(it) { try { const k = entryKey(it), l = recentList().filter(x => x !== k); l.unshift(k); localStorage.setItem(RECENT_KEY, JSON.stringify(l.slice(0, 12))); } catch (e) { /* ignore */ } }
  function run(i) {
    const it = U.items[i];
    if (!it) return;
    remember(it);
    close(true);
    try { it.run && it.run(); } catch (err) { if (typeof console !== 'undefined') console.error('Palette', err); if (U.api && U.api.toast) U.api.toast(tr('Fehlgeschlagen: {name}', { name: it.label }), true); }
  }
  function open() {
    if (!U.inited || typeof document === 'undefined') return;
    build();
    if (U.open) { U.input.focus(); U.input.select(); return; }
    U.opener = document.activeElement;
    U.index = buildIndex(U.api);
    U.root.hidden = false;
    U.open = true;
    U.input.value = '';
    render('');
    void U.root.offsetWidth;
    U.root.classList.add('dp-on');
    U.input.focus();
  }
  function close(skipFocus) {
    if (!U.open) return;
    U.open = false;
    U.root.classList.remove('dp-on');
    U.root.hidden = true;
    const o = U.opener; U.opener = null;
    if (o && o.focus && document.contains(o) && !skipFocus) o.focus({ preventScroll: true });
    else if (skipFocus && o && o.blur && document.activeElement === U.input) { /* Fokus bleibt dem Ziel (Regler) */ }
  }
  function onKey(e) {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === 'k' || e.key === 'K')) {
      e.preventDefault(); e.stopPropagation();
      if (U.open) close(); else open();
    }
  }
  function init(api) {
    U.api = api || {};
    if (U.inited) return;
    U.inited = true;
    if (typeof document === 'undefined') return;
    /* Aufnahmephase: Strg+K gilt auch in Eingabefeldern; bestehende Kuerzel in app.js bleiben unberuehrt */
    document.addEventListener('keydown', onKey, true);
  }

  /* ---------- Standard-Schnittstelle aus den Globalen der Seite (window.DotLab, DotData, DotSchema) ---------- */
  const GROUP_LABEL = { gen: 'Generator', text: 'Text', frame: 'Format', adj: 'Bild', cin: 'Kino', style: 'Stil', col: 'Farbe', anim: 'Bewegung', fluid: 'Fluid', lens: 'Linse' };
  const STYLES = [['raster', 'Raster'], ['ed', 'Diffusion'], ['halftone', 'Halftone'], ['ascii', 'ASCII'], ['contour', 'Linien'], ['mosaic', 'Mosaik'], ['shapes', 'Formwandler'], ['sep', 'Separation'], ['none', 'Ohne']];
  function apiFromGlobals(w) {
    w = w || root;
    const DL = w.DotLab, D = w.DotData, SC = (w.DotSchema && w.DotSchema.SCHEMA) || {};
    const click = id => () => { const b = w.document.getElementById(id); if (b) b.click(); };
    const tabEls = () => (DL.cards ? DL.cards() : []);
    const refresh = () => { DL.invalidate(); DL.refresh(); };
    /* Stufe 6 G: Baukasten - je Fach und Belegung ein Eintrag, dazu "Alles würfeln" (Quellenwechsel-Belegungen fehlen wie in der Karte) */
    const kitActions = [];
    if (DL && DL.kit && w.DotKit && w.DotKit.SLOTS) {
      w.DotKit.SLOTS.forEach(sl => sl.presets.forEach(p => {
        if (p.patch && (p.patch.src || p.patch.gen)) return;
        kitActions.push({ label: tr('Baukasten: {fach}: {belegung}', { fach: tr(sl.label), belegung: tr(p.label) }), src: 'Baukasten: ' + sl.label + ': ' + p.label, hint: 'Belegung', keys: 'baukasten fach belegung ' + sl.id, run: () => DL.kit.apply(sl.id, p.id) });
      }));
      kitActions.unshift({ label: 'Baukasten: Alles würfeln', keys: 'baukasten wuerfeln zufall faecher', run: () => DL.kit.roll() });
    }
    return {
      get tabs() { return tabEls(); },
      showTab: id => DL.showTab(id),
      sliders: () => Object.keys(SC).filter(k => SC[k].type === 'num' && SC[k].label && TAB_OF_GROUP[SC[k].group]).map(k => ({ label: SC[k].label, path: k, tab: TAB_OF_GROUP[SC[k].group], group: GROUP_LABEL[SC[k].group] || '' })),
      fx: w.DotFxGroups ? D.FX.concat(w.DotFxGroups.paletteEntries()) : D.FX,
      addFx: id => {
        const S = DL.S; let u = 1; S.fx.forEach(f => { if (f.uid >= u) u = f.uid + 1; });
        S.fx.push({ uid: u, id, on: true, p: w.DotFxStart ? w.DotFxStart.params(id) : D.fxDefaults(id), open: true });   /* Stufe 12 F, W1 */
        DL.showTab('fx'); refresh();
      },
      styles: STYLES.map(s => [s[0], s[1], '']),
      applyStyle: id => { DL.S.style.mode = id; DL.showTab('style'); refresh(); },
      looks: D.LOOKS,
      library: w.DotLibrary ? () => w.DotLibrary.all() : null,
      applyLibrary: e => w.DotLibrary.applyAndShow(e),
      applyLook: i => DL.applyLook(i),
      palettes: D.PALETTES,
      applyPalette: i => { const pl = D.PALETTES[i], S = DL.S; S.col.key = pl[0]; S.col.colors = pl[3].slice(); S.col.mode = pl[2]; DL.showTab('color'); refresh(); },
      snapshots: w.DotSnapshots ? () => w.DotSnapshots.list() : null,
      applySnapshot: id => w.DotSnapshots.apply(id),
      compareSnapshot: id => w.DotSnapshots.compare(id),
      ownPalettes: w.DotPalettes ? () => w.DotPalettes.own() : null,
      applyOwnPalette: id => { const it = w.DotPalettes && w.DotPalettes.find({ items: w.DotPalettes.own() }, id), S = DL.S; if (!it) return; S.col.key = it.id; S.col.colors = it.colors.slice(); S.col.mode = it.mode; DL.showTab('color'); refresh(); },
      actions: [
        { label: 'Bild öffnen', hint: 'Datei', keys: 'datei laden foto video oeffnen importieren', run: click('btnOpen') },   /* Stufe 14 C3 */
        { label: 'Stil-Bibliothek öffnen', hint: 'Looks, Rezepte', keys: 'bibliothek looks rezepte voreinstellungen stile', run: click('btnLib') },
        { label: 'Hilfe und Tastenkürzel', hint: 'Hilfe', keys: 'hilfe tastenkuerzel kuerzel tasten anleitung f1', show: () => !!(w.DotHelp && w.DotHelp.open), run: () => w.DotHelp.open() },   /* nur, wenn der Hilfe-Dialog (help.js) da ist */
        { label: 'Einstellungen', hint: 'Ansicht', keys: 'einstellungen optionen settings sprache thema klaenge lautstaerke bewegung startansicht zuruecksetzen', show: () => !!(w.DotSettings && w.DotSettings.open), run: () => w.DotSettings.open() },   /* Stufe 15 D: Dialog aus settings.js */
        { label: 'Tutorial starten', hint: 'Hilfe', keys: 'tutorial starten fuehrung anleitung einfuehrung rundgang motte erklaerung hilfe', show: () => !!(w.PMTutorial && w.PMTutorial.start), run: () => setTimeout(() => w.PMTutorial.start(), 80) },   /* Stufe 16 T: Motte als Zeiger (tutorial.js) */
        { label: 'Daumenkino', hint: 'Looks', keys: 'daumenkino looks durchblaettern takt schnitt flipbook durchschalten', show: () => !!w.DotFlip, run: () => w.DotFlip.start() },
        { label: 'Showreel exportieren', hint: 'Export', keys: 'showreel exportieren reel looks folge video gif png zip takt schnitt', show: () => !!w.DotShowreel, run: () => w.DotShowreel.open() },
        { label: 'Plakat bauen …', hint: 'Plakat', keys: 'plakat poster schnellbau text bild 2:3 zeilen', show: () => !!(w.DotPlakat && w.DotPlakat.openDialog), run: () => w.DotPlakat.openDialog() },
        { label: 'Farbvarianten', hint: 'Farbe', keys: 'farbvarianten farben stimmung palette varianten streifen alternativen', show: () => !!w.DotColorVar, run: () => w.DotColorVar.start() },
        { label: 'Knallfarbe dazugeben', hint: 'Farbe', keys: 'knallfarbe akzent farbe dazu palette kontrast gegenfarbe', show: () => !!w.DotColorVar, run: () => w.DotColorVar.addAccent() },
        { label: 'Von Grund auf …', hint: 'Erzeuger', keys: 'von grund auf erzeuger leeres blatt ohne bild punktfeld muster plakat neu anlegen', show: () => !!DL.makeNew && !!w.DotMakeSrc, run: () => DL.makeNew() },
        ...(w.DotMakeScene ? w.DotMakeScene.listAll().map(sc => ({ label: tr('Szene: {name}', { name: tr(sc.label) }), src: 'Szene: ' + sc.label, hint: 'Erzeuger', keys: 'szene vorlage von grund auf ' + sc.label.toLowerCase() + ' ' + sc.sub.toLowerCase(), show: () => !!w.DotMakeSrc, run: () => w.DotMakeScene.apply(sc.id) })) : []),   /* Stufe 9 E */
        { label: 'Zufall würfeln', keys: 'random zufaellig wuerfeln', run: () => DL.randomizeAll() },
        { label: 'Zufall: Stil sperren/freigeben', keys: 'sperren lock random zufall stil', run: () => DL.toggleRandomLock('style') },
        { label: 'Zufall: Farbe sperren/freigeben', keys: 'sperren lock random zufall farbe palette', run: () => DL.toggleRandomLock('color') },
        { label: 'Zufall: Effekte sperren/freigeben', keys: 'sperren lock random zufall effekte fx', run: () => DL.toggleRandomLock('fx') },
        { label: 'Zufall: Bewegung sperren/freigeben', keys: 'sperren lock random zufall bewegung modulation', run: () => DL.toggleRandomLock('mod') },
        { label: 'Zufall: Bild anpassen sperren/freigeben', keys: 'sperren lock random zufall bild anpassen kontrast', run: () => DL.toggleRandomLock('adj') },
        { label: 'Neu wachsen', hint: 'Linien', keys: 'linien variante startwert wuchs wachsen neu', show: () => !!(DL.kit && DL.kit.canRegrow && DL.kit.canRegrow()), run: () => DL.kit.regrow() },
        { label: 'Neue Zone …', hint: 'Zonen', keys: 'zone zonen wo bereich form verlauf helligkeit farbe ausschnitt neu', show: () => !!DL.zones, run: () => DL.zones.openNew() },
        { label: 'Zone malen', hint: 'Werkzeug', keys: 'zone zonen malen pinsel bereich bemalen', show: () => !!DL.zonePaint, run: () => DL.zonePaint.open() },
        { label: 'Kräfte', hint: 'Karte', keys: 'kraft kraefte wind boeen wirbel sog druck schwerkraft stromlinien', show: () => !!DL.forces, run: () => DL.showTab('forces') },
        { label: 'Kraft setzen', hint: 'Werkzeug', keys: 'kraft kraefte wind wirbel sog schwerkraft pfeil ziehen setzen werkzeug', show: () => !!DL.forces, run: () => DL.forces.open() },
        { label: 'Motiv und Hintergrund trennen', hint: 'Objekte', keys: 'motiv hintergrund trennen objekt zwei teile freistellen', show: () => !!DL.zonePaint, run: () => DL.zonePaint.split() },
        { label: 'Objekt bearbeiten', hint: 'Objekte', keys: 'objekt bearbeiten hineingehen einzeln eigener look ebene', show: () => !!DL.objEdit && DL.S.layers.some(l => l.role !== 'bg'), run: () => { const S = DL.S, u = S.edit ? S.edit.uid : (DL.stage && DL.stage.selected && DL.stage.selected() ? DL.stage.selected().uid : (S.layers.filter(l => l.role !== 'bg').pop() || {}).uid); if (u != null) DL.objEdit.enter(u); } },
        { label: 'Zurück zum Projekt', hint: 'Objekte', keys: 'zurueck projekt herausgehen objekt beenden', show: () => !!DL.objEdit && !!DL.S.edit, run: () => DL.objEdit.leave() },
        { label: 'Angleichen', hint: 'Objekte', keys: 'angleichen objekt untergrund helligkeit farbe anpassen', show: () => !!w.DotObjMatch && DL.S.layers.some(l => l.role !== 'bg'), run: () => { const S = DL.S; w.DotObjMatch.run(S.edit ? S.edit.uid : undefined); } },
        { label: 'Ebenenleiste ein/aus', hint: 'Bühne', keys: 'ebenen leiste objekte buehne layer zeigen verbergen', show: () => !!DL.stage, run: () => DL.stage.toggle() },
        { label: 'Bild einfügen', hint: 'Bühne', keys: 'einfuegen zwischenablage objekt bild paste hineinwerfen', show: () => !!DL.stage, run: () => DL.stage.pasteClipboard() },
        { label: 'Zonen', hint: 'Karte', keys: 'zone zonen wo bereich liste', show: () => !!DL.zones, run: () => DL.showTab('zones') },
        { label: 'Schnappschuss merken', keys: 'snapshot stand merken sichern', run: () => w.DotSnapshots && w.DotSnapshots.addCurrent() },
        { label: 'Palette speichern …', hint: 'Eigene Palette', keys: 'palette eigene benennen merken farben', run: () => DL.focusPaletteName() },
        { label: 'Bild exportieren', keys: 'png speichern download', run: () => DL.exportImage() },
        { label: 'Projekt speichern', keys: 'datei sichern', run: () => DL.saveProject() },
        { label: 'Vorher/Nachher-Vergleich', keys: 'split teilen vergleich', run: () => DL.toggleSplit() },
        { label: 'Hell/Dunkel wechseln', keys: 'thema theme dunkel hell dark light', run: click('btnTheme') },
        { label: 'Rückgängig', keys: 'undo zurueck', run: click('btnUndo') },
        { label: 'Wiederholen', keys: 'redo', run: click('btnRedo') }
      ].concat(kitActions),
      toast: (m, err) => { /* app.js zeigt eigene Toasts; hier nur Rueckfall */ if (typeof console !== 'undefined') console[err ? 'warn' : 'log'](m); }
    };
  }

  const API = {
    init, open, close, fuzzy, match, search, buildIndex, apiFromGlobals, norm,
    get isOpen() { return U.open; }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotPalette = API;
  if (typeof window !== 'undefined') window.DotPalette = API;
})(typeof self !== 'undefined' ? self : this);
