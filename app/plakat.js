'use strict';
/* i18n-done (Stufe 15 B4): die Beispielzeilen der Details (Ausgabe 3, Neu, Teil 2 von 4) sind Bildtext und bleiben Deutsch */
/* Stufe 12 E: Plakat-Hilfe (R10), Motiv vor/hinter der Schrift (R11) und Plakat-Schnellbau (J13).
   Teil 1 (rein, per Node testbar): suggest(kind, text, n, seed) -> Teil-Zustand fuer S.text (jede Funktion Zustand -> Teil-Zustand, fester Startwert,
     wiederholtes Klicken (n zaehlt hoch) variiert), depthOf / depthPatch (R11), accentFor, fitSize, quickPatch (J13), posterLooks.
   Teil 2 (DOM): mount(container), refresh(), openDialog(). Haken von aussen: nur DotZonesUI.hooks() (S, commit, invalidate, refresh, toast, hasSubject);
     Rueckgaengig = commit() vor und nach der Aenderung (ein Verlaufseintrag). Fehlt ein Haken, bleibt der Knopf stumm.
   Zusatzfelder der Bloecke in S.text.more: tag ('plakat-detail' | 'plakat-akzent'); texts.js ignoriert sie beim Zeichnen. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B4: Node-Tests */
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const r2 = v => Math.round(v * 100) / 100;
  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const clone = o => JSON.parse(JSON.stringify(o));
  function mulberry32(a) { return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  /* eigener Zufallsstrom je (Startwert, Klickzahl, Art): gleiche Eingabe = gleiches Ergebnis */
  const rng = (seed, n, salt) => mulberry32(((seed >>> 0) ^ Math.imul((n | 0) + 1, 0x9E3779B1) ^ Math.imul(salt | 0, 0x85EBCA6B)) >>> 0);
  const MAX_MORE = 3;
  const TAG_DETAIL = 'plakat-detail', TAG_ACCENT = 'plakat-akzent';

  /* ---------- Teil 1: rein ---------- */
  const KINDS = [
    { id: 'brechen', label: tr('Layout brechen'), hint: tr('Schräg, versetzt oder gestaucht: die Zeile verlässt die Mitte') },
    { id: 'groesse', label: tr('Größe übertreiben'), hint: tr('Die Schrift wird riesig, bis sie fast aus dem Bild läuft') },
    { id: 'details', label: tr('Details hinzufügen'), hint: tr('Kleine Zeilen in den Ecken: Nummer, Jahr, Ausgabe') },
    { id: 'kontrast', label: tr('Kontrastpunkt setzen'), hint: tr('Ein Zeichen in Gegenfarbe lenkt den Blick') }
  ];
  const lineCount = t => String(t && t.text != null ? t.text : '').split('\n').length;
  const maxLine = t => Math.max(1, ...String(t && t.text != null ? t.text : '').split('\n').map(l => Array.from(l).length));
  const others = t => (Array.isArray(t && t.more) ? t.more : []).filter(m => isObj(m) && m.tag !== TAG_DETAIL && m.tag !== TAG_ACCENT);
  const tagged = (t, tag) => (Array.isArray(t && t.more) ? t.more : []).filter(m => isObj(m) && m.tag === tag);
  /* Platz fuer weitere Bloecke (insgesamt drei) */
  const freeSlots = t => Math.max(0, MAX_MORE - (Array.isArray(t && t.more) ? t.more.length : 0));

  /* Schriftgroesse so, dass die laengste Zeile hoechstens frac der Breite fuellt (Schaetzung: Zeichenbreite 0,58 Schrifthoehen, Impact schmaler) */
  function fitSize(text, aspect, squash, spacing, maxSize, frac) {
    const ln = Math.max(1, ...String(text || '').split('\n').map(l => Array.from(l).length));
    const per = (0.58 + Math.max(0, spacing || 0)) * Math.max(0.2, squash || 1);
    return clamp((frac || 0.86) * Math.max(0.2, aspect || 1) / (ln * per), 0.03, maxSize || 0.5);
  }

  /* Gegenfarbe: Farbton +180, kraeftig; fast graue Schrift bekommt Signalrot (oder Blau, wenn sie schon rot ist) */
  function hexRgb(h) { const m = /^#?([0-9a-f]{6})$/i.exec(String(h || '').trim()); if (!m) return [239, 234, 224]; const v = parseInt(m[1], 16); return [v >> 16, (v >> 8) & 255, v & 255]; }
  function rgbHsl(r, g, b) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0; if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; } return [h, s, l]; }
  function hslHex(h, s, l) { const f = n => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return Math.round(c * 255).toString(16).padStart(2, '0'); }; return '#' + f(0) + f(8) + f(4); }
  function accentFor(hex) {
    const c = hexRgb(hex), hs = rgbHsl(c[0], c[1], c[2]);
    if (Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]) < 40) return '#e8412c';
    if (hs[0] < 25 || hs[0] > 335) return '#2f6bff';
    return hslHex((hs[0] + 180) % 360, 0.85, 0.52);
  }

  /* Grobe Ausdehnung des Haupttextes in Bildanteilen { x0, y0, x1, y1 } (Zeichenbreite 0,52 Schrifthoehen, Stapel und Drehung mit Zuschlag); fuer die Platzwahl der Details */
  function mainBox(t, aspect) {
    const size = +t.size > 0 ? +t.size : 0.16, sq = +t.squash > 0 ? +t.squash : 1, sp = Math.max(0, +t.spacing || 0), n = Math.max(1, (t.stack && +t.stack.n) || 1), dy = Math.abs((t.stack && +t.stack.dy) || 0);
    const hw = maxLine(t) * size * (0.52 + sp) * sq / Math.max(0.2, aspect || 1) / 2, hh = (lineCount(t) * size * 1.02 + (n - 1) * dy * size) / 2, k = 1 + Math.min(0.3, Math.abs(+t.rot || 0) / 60);
    const cx = +t.x >= 0 ? +t.x : 0.5, cy = +t.y >= 0 ? +t.y : 0.5, ex = (n > 1 ? ((+t.stack.dy || 0) > 0 ? 1 : -1) * (n - 1) * dy * size / 2 : 0);
    return { x0: cx - hw * k, x1: cx + hw * k, y0: cy + ex - hh * k, y1: cy + ex + hh * k };
  }
  const hit = (b, x, y, m) => x > b.x0 - m && x < b.x1 + m && y > b.y0 - m && y < b.y1 + m;
  /* Layout brechen: drei Spielarten, die Auswahl und alle Zahlen kommen aus (Startwert, n) */
  function breakLayout(t, n, seed) {
    const r = rng(seed, n, 1), sgn = r() < 0.5 ? -1 : 1, v = (n + Math.floor(r() * 3)) % 3;
    if (v === 0) return { rot: r2(sgn * (6 + r() * 10)), x: r2(0.5 + sgn * (0.04 + r() * 0.1)), y: r2(clamp(0.5 + (r() - 0.5) * 0.36, 0.28, 0.72)) };
    if (v === 1) return { rot: r2(sgn * (1 + r() * 4)), x: r2(0.5 - sgn * (0.02 + r() * 0.1)), y: r2(clamp(0.5 + (r() - 0.5) * 0.3, 0.3, 0.7)), stack: { n: 3 + Math.floor(r() * 3), dy: r2(sgn * (0.09 + r() * 0.1)) } };
    return { rot: r2(sgn * r() * 5), squash: r2(0.45 + r() * 0.25), spacing: r2(-0.02 + r() * 0.04), x: 0.5, y: r2(r() < 0.5 ? 0.27 + r() * 0.08 : 0.65 + r() * 0.08), stack: { n: 1, dy: 0.1 } };
  }
  /* Groesse uebertreiben: Faktor 1,5 bis 2,1; ist die Schrift schon riesig, springt sie wieder auf eine grosse, andere Stauchung */
  function sizeUp(t, n, seed, aspect) {
    const r = rng(seed, n, 2), size0 = +t.size > 0 ? +t.size : 0.16, cap = 0.62, f = 1.5 + r() * 0.6;
    let size = size0 * f, squash = t && +t.squash > 0 ? +t.squash : 1;
    if (size0 >= cap * 0.82) { size = 0.3 + r() * 0.12; squash = r2(0.5 + r() * 0.4); }
    size = clamp(size, 0.05, cap);
    const per = (0.58 + Math.max(0, +t.spacing || 0)) * squash, est = maxLine(t) * size * per / Math.max(0.2, aspect || 1);   /* Breite in Bildbreiten */
    if (est > 1.2) squash = clamp(1.2 * Math.max(0.2, aspect || 1) / (maxLine(t) * size * (0.58 + Math.max(0, +t.spacing || 0))), 0.35, 1);
    return { size: r2(size), squash: r2(squash), spacing: r2(Math.min(+t.spacing || 0, 0.02)) };
  }
  const DETAIL_TEXTS = ['Nr. 07', 'A / 24', '2026', 'Ausgabe 3', 'Edition 1/50', 'Serie B', 'Vol. 03', 'Neu', '100 %', 'Teil 2 von 4'];
  const DETAIL_SPOTS = [[0.14, 0.05], [0.86, 0.05], [0.14, 0.95], [0.86, 0.95], [0.5, 0.035], [0.5, 0.965], [0.04, 0.5], [0.96, 0.5]];
  /* Details: eine kleine Zeile je Klick (hoechstens zwei Detail-Bloecke; der aelteste weicht), nur auf freien Plaetzen */
  function addDetails(t, n, seed, aspect) {
    const r = rng(seed, n, 3), more = clone(Array.isArray(t.more) ? t.more : []), det = more.filter(m => isObj(m) && m.tag === TAG_DETAIL);
    if (det.length >= 2) { more.splice(more.indexOf(det[0]), 1); }
    else if (more.length >= MAX_MORE) return {};
    const used = more.filter(m => m.tag === TAG_DETAIL), txt = DETAIL_TEXTS.filter(s => !used.some(u => u.text === s)), spots = DETAIL_SPOTS.filter(p => !used.some(u => Math.abs(u.x - p[0]) < 0.2 && Math.abs(u.y - p[1]) < 0.2));
    const box = mainBox(t, aspect), free = spots.filter(p => !hit(box, p[0], p[1], 0.03)), pool = free.length ? free : spots, text = txt[Math.floor(r() * txt.length)], sp = pool[Math.floor(r() * pool.length)], side = sp[0] < 0.1 || sp[0] > 0.9;
    more.push({ text, font: 'Peppermoth Mono', weight: 700, size: r2(0.024 + r() * 0.012), x: sp[0], y: sp[1], rot: side ? (sp[0] < 0.5 ? -90 : 90) : 0, spacing: 0.12, color: t.color || '#efeae0', tag: TAG_DETAIL });
    return { more };
  }
  const ACCENT_TEXTS = ['•', '×', '!', '+', '/'];
  /* Kontrastpunkt: ein grosses Zeichen in Gegenfarbe abseits der Mitte; ein frueherer Kontrastpunkt wird ersetzt */
  function contrastPoint(t, n, seed, aspect) {
    const r = rng(seed, n, 4), more = clone(Array.isArray(t.more) ? t.more : []).filter(m => !(isObj(m) && m.tag === TAG_ACCENT));
    if (more.length >= MAX_MORE) return {};
    const box = mainBox(t, aspect), text = ACCENT_TEXTS[Math.floor(r() * ACCENT_TEXTS.length)], size = r2(0.16 + r() * 0.12);
    /* Platz suchen, an dem der Punkt den Text nicht halb verdeckt (erst frei, sonst bewusst mittig auf dem Text); bis zu 24 Versuche aus demselben Zufallsstrom */
    let px = 0.5, py = 0.5, ok = false;
    for (let i = 0; i < 24 && !ok; i++) { px = r2(0.14 + r() * 0.72); py = r2(0.14 + r() * 0.72); const m = size * 0.6; ok = !(px + m > box.x0 && px - m < box.x1 && py + m > box.y0 && py - m < box.y1); }
    if (!ok) { px = r2(clamp(box.x1 - size * 0.3, 0.15, 0.85)); py = r2(clamp((box.y0 + box.y1) / 2, 0.2, 0.8)); }
    more.push({ text, font: t.font || 'Impact', weight: 900, size, x: px, y: py, rot: r2((r() - 0.5) * 24), spacing: 0, color: accentFor(t.color), tag: TAG_ACCENT });
    return { more };
  }
  /* Eine Hilfe anwenden: kind = 'brechen' | 'groesse' | 'details' | 'kontrast'; n = wievielter Klick (0, 1, ...); Rueckgabe = Teil-Zustand fuer S.text ({} = nichts zu tun) */
  function suggest(kind, t, n, seed, aspect) {
    t = t || {}; n = n | 0; seed = seed == null ? 1 : seed;
    switch (kind) {
      case 'brechen': return breakLayout(t, n, seed);
      case 'groesse': return sizeUp(t, n, seed, aspect);
      case 'details': return addDetails(t, n, seed, aspect);
      case 'kontrast': return contrastPoint(t, n, seed, aspect);
      default: return {};
    }
  }

  /* R11: Lage der Schrift zum Motiv aus der Maske des Haupttextes */
  function depthOf(t) {
    const m = t && t.mask;
    if (!isObj(m) || !m.src) return 'vor';
    return m.src === 'subject' && m.inv ? 'hinter' : 'andere';
  }
  /* mode 'hinter': Maske "Motiv umgekehrt" (Schrift nur ausserhalb des Motivs, also hinter ihm); 'vor': Maske weg. Rueckgabe: Maske oder null */
  const depthMask = mode => (mode === 'hinter' ? { src: 'subject', inv: true, soft: 0 } : null);

  /* J13: Text-Teil des Plakats. base = S.text der Vorlage (Stil, Farbe, Schrift bleiben); Rueckgabe { text: {...Felder}, more: [...] } */
  function quickPatch(line1, line2, base, aspect) {
    base = base || {}; line1 = String(line1 == null ? '' : line1).replace(/\s+$/g, '').replace(/^\s+/g, ''); line2 = String(line2 == null ? '' : line2).trim();
    aspect = aspect > 0 ? aspect : 2 / 3;
    const squash = +base.squash > 0 ? +base.squash : 1, spacing = +base.spacing || 0;
    const size = r2(fitSize(line1, aspect, squash, spacing, Math.max(0.12, Math.min(0.4, +base.size || 0.2)), 0.86));
    const y = clamp(+base.y || 0.5, 0.3, 0.7), main = { text: line1, on: true, size, x: 0.5, y: r2(y), mask: undefined };
    const more = [];
    if (line2) {
      const s2 = r2(fitSize(line2, aspect, 1, 0.1, 0.05, 0.8));
      more.push({ text: line2, font: base.font || 'Impact', weight: 700, size: s2, x: 0.5, y: y > 0.62 ? 0.07 : 0.93, rot: 0, spacing: 0.1, color: base.color || '#efeae0', outline: +base.outline > 0 ? +base.outline : 0, outlineColor: base.outlineColor || '#141210' });   /* Umriss wie die Hauptzeile, sonst verschwindet die kleine Zeile auf hellem oder unruhigem Grund */
    }
    return { text: main, more };
  }
  /* Plakat-Looks der Bibliothek: [{ name, index }] (index = Platz in D.KIT_LOOKS, so wie DotLab.applyKitLook ihn erwartet) */
  function posterLooks(kitLooks) { const out = []; (kitLooks || []).forEach((L, i) => { if (L && L.fam === 'plakat') out.push({ name: L.name, index: i }); }); return out; }

  const API = { KINDS, TAG_DETAIL, TAG_ACCENT, MAX_MORE, suggest, breakLayout, sizeUp, addDetails, contrastPoint, accentFor, fitSize, mainBox, depthOf, depthMask, quickPatch, posterLooks, freeSlots, mulberry32 };

  /* ---------- Teil 2: DOM ---------- */
  let ui = null, clicks = { brechen: 0, groesse: 0, details: 0, kontrast: 0 }, seedBase = 1;
  const hk = () => (root.DotZonesUI && root.DotZonesUI.hooks ? root.DotZonesUI.hooks() : null);
  function el(tag, cls, text, attrs) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; Object.keys(attrs || {}).forEach(k => e.setAttribute(k, attrs[k])); return e; }
  /* ein Verlaufseintrag: Zustand sichern, aendern, neu zeichnen, Zustand sichern */
  function step(fn, msg) {
    const c = hk(); if (!c) return false;
    c.commit(); const r = fn(c.S(), c); if (r === false) return false;
    c.invalidate(); if (c.refresh) c.refresh(); c.commit(); if (msg) c.toast(msg); refresh(); return true;
  }
  const aspectOf = c => { try { const r = c.ref(); return r && r[1] ? r[0] / r[1] : 1; } catch (e) { return 1; } };
  function applySuggestion(kind) {
    return step((S, c) => {
      const t = S.text; if (!t || !t.on || !t.text) { c.toast(tr('Erst eine Schrift wählen und einen Text eintippen.'), true); return false; }
      const k = clicks[kind]++, p = suggest(kind, t, k, seedBase, aspectOf(c));
      if (!Object.keys(p).length) { c.toast(tr('Dafür ist kein Platz mehr: weitere Zeilen entfernen.'), true); clicks[kind]--; return false; }
      Object.keys(p).forEach(f => { t[f] = clone(p[f]); });
    }, null);
  }
  function setDepth(mode) {
    return step((S, c) => {
      const t = S.text; if (!t || !t.on || !t.text) { c.toast(tr('Erst eine Schrift wählen und einen Text eintippen.'), true); return false; }
      if (mode === 'hinter' && !c.hasSubject()) { c.toast(tr('Erst Motiv freistellen.'), true); return false; }
      const m = depthMask(mode); if (m) t.mask = m; else delete t.mask;
    }, mode === 'hinter' ? tr('Schrift liegt hinter dem Motiv.') : tr('Schrift liegt vor dem Motiv.'));
  }

  function build() {
    const box = el('div', 'pl-tools', null, { 'data-pl': '1' });
    const g1 = el('div', 'pl-grp'); g1.append(el('span', 'pl-cap', tr('Schrift zum Motiv')));
    const seg = el('div', 'pl-bs', null, { role: 'group', 'aria-label': tr('Schrift vor oder hinter dem Motiv') });
    const bV = el('button', 'pl-b', tr('Vor dem Motiv'), { type: 'button', 'aria-pressed': 'false' }), bH = el('button', 'pl-b', tr('Hinter dem Motiv'), { type: 'button', 'aria-pressed': 'false' });
    bV.addEventListener('click', () => setDepth('vor')); bH.addEventListener('click', () => setDepth('hinter'));
    seg.append(bV, bH);
    const cut = el('button', 'pl-b pl-cut', tr('Freistellen …'), { type: 'button', title: tr('Das Motiv vom Hintergrund lösen'), hidden: '' });
    cut.addEventListener('click', () => { const dl = root.DotLab; if (dl && dl.openCutout) dl.openCutout('src'); });
    seg.append(cut);
    const note = el('p', 'pl-note', tr('Erst Motiv freistellen'), { hidden: '' });
    g1.append(seg, note);
    const g2 = el('div', 'pl-grp'); g2.append(el('span', 'pl-cap', tr('Plakat-Hilfe')));
    const hs = el('div', 'pl-bs', null, { role: 'group', 'aria-label': tr('Plakat-Hilfe') }), hb = {};
    KINDS.forEach(k => { const b = el('button', 'pl-b', k.label, { type: 'button', title: k.hint, 'data-pl-k': k.id }); b.addEventListener('click', () => applySuggestion(k.id)); hb[k.id] = b; hs.append(b); });
    g2.append(hs);
    const g3 = el('div', 'pl-grp'); const bq = el('button', 'pl-b pl-main', tr('Plakat bauen …'), { type: 'button', title: tr('Bild, zwei Zeilen und ein Stil ergeben ein fertiges Plakat im Format 2:3') });
    bq.addEventListener('click', () => openDialog());
    g3.append(bq);
    box.append(g1, g2, g3);
    ui = { box, bV, bH, cut, note, hb, bq, seg };
    return box;
  }
  function mount(container) { if (!container) return null; if (!ui) build(); if (ui.box.parentNode !== container) container.append(ui.box); refresh(); return ui.box; }
  function refresh() {
    if (!ui) return; const c = hk(); if (!c) return;
    let S = null; try { S = c.S(); } catch (e) { S = null; } if (!S) return;
    const t = S.text || {}, has = !!(t.on && t.text), subj = !!(c.hasSubject && c.hasSubject()), d = depthOf(t);
    ui.bV.setAttribute('aria-pressed', String(has && d === 'vor')); ui.bH.setAttribute('aria-pressed', String(has && d === 'hinter'));
    ui.bV.disabled = !has || !subj; ui.bH.disabled = !has || !subj;
    ui.note.textContent = !has ? tr('Erst eine Schrift wählen') : tr('Erst Motiv freistellen');
    ui.note.hidden = has && subj;
    ui.cut.hidden = !(has && !subj && root.DotLab && root.DotLab.openCutout);
    Object.keys(ui.hb).forEach(k => { ui.hb[k].disabled = !has; });
  }

  /* ---------- Dialog „Plakat“ (J13) ---------- */
  let dlg = null;
  function openDialog() {
    const c = hk(); if (!c || !root.DotLab) return null;
    if (dlg && dlg.isConnected) return dlg;
    const D = root.DotData, looks = posterLooks(D && D.KIT_LOOKS); if (!looks.length) { c.toast(tr('Keine Plakat-Stile gefunden.'), true); return null; }
    const S = c.S(), opener = document.activeElement, first = String(S.text && S.text.on ? S.text.text : '').split('\n')[0];
    dlg = el('dialog', 'pl-dlg', null, { 'aria-label': tr('Plakat bauen') });
    const hd = el('div', 'pl-dh'); hd.append(el('b', null, tr('Plakat')), (() => { const x = el('button', 'pl-x', '×', { type: 'button', 'aria-label': tr('Schließen') }); x.addEventListener('click', () => dlg.close()); return x; })());
    const body = el('div', 'pl-db');
    const kind = S.src && S.src.kind, srcName = kind === 'image' || kind === 'video' ? tr('aktuelles Bild') : kind === 'gen' ? tr('aktueller Erzeuger') : tr('aktuelle Quelle');
    body.append(el('p', 'pl-srcline', tr('Bild: {name} – das Plakat entsteht aus dem, was gerade geöffnet ist.', { name: srcName + (kind === 'cam' ? ' ' + tr('(Kamera)') : '') })));
    const f1 = el('label', 'pl-f'); f1.append(el('span', null, tr('Zeile 1 (groß)')));
    const i1 = el('input', null, null, { type: 'text', maxlength: '40', placeholder: tr('z. B. NACHTSCHICHT'), value: first || '' }); f1.append(i1);
    const f2 = el('label', 'pl-f'); f2.append(el('span', null, tr('Zeile 2 (klein)')));
    const i2 = el('input', null, null, { type: 'text', maxlength: '60', placeholder: tr('z. B. Live im Hafen · 14. März') }); f2.append(i2);
    const f3 = el('label', 'pl-f'); f3.append(el('span', null, tr('Stil')));
    const sel = el('select'); looks.forEach(l => sel.append(el('option', null, tr(l.name), { value: String(l.index) }))); f3.append(sel);
    const info = el('p', 'pl-note', tr('Format: Plakat 2:3. Ein Rückgängig nimmt das ganze Plakat zurück.'));
    const ft = el('div', 'pl-df'), ok = el('button', 'pl-b pl-main', tr('Plakat bauen'), { type: 'button' }), no = el('button', 'pl-b', tr('Abbrechen'), { type: 'button' });
    no.addEventListener('click', () => dlg.close());
    ok.addEventListener('click', () => { if (!i1.value.trim()) { i1.focus(); c.toast(tr('Zeile 1 fehlt.'), true); return; } if (build2(i1.value, i2.value, +sel.value)) dlg.close(); });
    ft.append(ok, no); body.append(f1, f2, f3, info); dlg.append(hd, body, ft); document.body.append(dlg);
    dlg.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); ok.click(); } if (e.key !== 'Escape') e.stopPropagation(); });
    dlg.addEventListener('mousedown', e => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('close', () => { dlg.remove(); dlg = null; if (opener && opener.isConnected && opener.focus) opener.focus(); });
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
    i1.focus(); return dlg;
  }
  /* Plakat bauen: Stil anwenden, Format 2:3, Zeilen setzen; vorher und nachher je ein Verlaufseintrag */
  function build2(l1, l2, lookIndex) {
    const c = hk(), dl = root.DotLab; if (!c || !dl || !dl.applyKitLook) return false;
    c.commit();
    const oldT = c.S().text;
    dl.applyKitLook(lookIndex);
    const S = c.S(), t = S.text;
    if (!t.on || !oldT) { t.on = true; t.font = t.font || 'Impact'; }
    if (!(S.text.on && (root.DotData.KIT_LOOKS[lookIndex].kit || {}).schrift)) {   /* Stil ohne eigene Schrift: kraeftige Plakatschrift */
      Object.assign(t, { on: true, font: 'Impact', weight: 900, size: 0.2, color: '#f4f1ea', outline: 0.06, outlineColor: '#141210', warp: { type: 'none', amt: 0.5, phase: 0 }, stack: { n: 1, dy: 0.1 }, fill: false, squash: 1, alpha: 1, rot: 0, spacing: 0, after: true });
    }
    S.frame.aspect = '2:3';
    const q = quickPatch(l1, l2, t, 2 / 3);
    Object.keys(q.text).forEach(f => { if (q.text[f] === undefined) delete t[f]; else t[f] = q.text[f]; });
    t.more = q.more; delete t.mask; t.fill = false;
    c.invalidate(); if (c.refresh) c.refresh(); c.commit(); c.toast(tr('Plakat gebaut: {name}, Format 2:3.', { name: tr(root.DotData.KIT_LOOKS[lookIndex].name) })); refresh();
    return true;
  }

  Object.assign(API, { mount, refresh, openDialog, setDepth, applySuggestion, setSeed: s => { seedBase = s | 0; clicks = { brechen: 0, groesse: 0, details: 0, kontrast: 0 }; } });
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotPlakat = API;
})(typeof self !== 'undefined' ? self : this);
