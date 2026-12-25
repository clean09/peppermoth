'use strict';
/* DOT LAB - Stufe 8b G2/G3: Farbvarianten-Streifen (R3) und Knallfarbe dazugeben (R4), window.DotColorVar.
   Teil 1 (rein, ohne DOM, per Node testbar): Merkmale einer Palette, Auswahl von 5 Varianten (ähnliche Stimmung + Kontraste, fester Startwert),
   Vorschlag einer Knallfarbe (Komplementär/Triade zur mittleren Farbe), Anhängen als letzter Farbplatz.
   Teil 2 (Browser): Streifen unten in der Vorschau. Klick auf eine Kachel übernimmt die Palette (ein Undo-Schritt), Esc/Schließen verwirft.
   hooks (app.js): h, btn, toast(msg, isErr), S() -> Zustand, list() -> Paletten [{key,name,mode,colors}], thumb(state, canvas, {w,h}) -> Promise, thumbsDone(),
     ignored() -> bool (Stil ignoriert Farbe), blocked() -> Hinweistext oder '', commit() (Verlaufseintrag jetzt), apply(entry), invalidate(), refresh() */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B4: Node-Tests */
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const COUNT = 5, SEED = 0x51A7E;
  const KIND_LABEL = { sim: tr('ähnlich'), mix: tr('Mitte'), con: tr('Kontrast') };

  /* ---------- Teil 1: rein ---------- */
  const hex2rgb = h => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h).trim()); if (!m) return [128, 128, 128]; const n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const rgb2hex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  function rgb2hsl(c) {
    const r = c[0] / 255, g = c[1] / 255, b = c[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (!d) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1)); let hh;
    if (mx === r) hh = ((g - b) / d + 6) % 6; else if (mx === g) hh = (b - r) / d + 2; else hh = (r - g) / d + 4;
    return [hh * 60, s, l];
  }
  function hsl2hex(hh, s, l) {
    hh = ((hh % 360) + 360) % 360; const a = s * Math.min(l, 1 - l), f = n => { const k = (n + hh / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
    return rgb2hex([f(0) * 255, f(8) * 255, f(4) * 255]);
  }
  const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const lum = c => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  /* Merkmale: Wärme (-1 kühl … +1 warm, nach Sättigung gewichtet), Sättigung, Helligkeit, Spreizung (hell-dunkel), Farbenzahl */
  function features(colors) {
    const cs = (colors || []).map(hex2rgb); if (!cs.length) return { warm: 0, sat: 0, lum: 0, spread: 0, n: 0 };
    let w = 0, s = 0, l = 0, lo = 1, hi = 0;
    cs.forEach(c => { const [hh, ss] = rgb2hsl(c), y = lum(c); w += Math.cos((hh - 30) * Math.PI / 180) * ss; s += ss; l += y; lo = Math.min(lo, y); hi = Math.max(hi, y); });
    const n = cs.length; return { warm: w / n, sat: s / n, lum: Math.sqrt(l / n), spread: Math.sqrt(hi) - Math.sqrt(lo), n };
  }
  function distance(a, b) { return Math.abs(a.warm - b.warm) + Math.abs(a.sat - b.sat) + 1.2 * Math.abs(a.lum - b.lum) + 0.6 * Math.abs(a.spread - b.spread) + 0.3 * Math.abs(a.n - b.n) / 16; }
  const sameColors = (a, b) => a.length === b.length && a.every((c, i) => String(c).toLowerCase() === String(b[i]).toLowerCase());

  /* Wählt count Varianten aus list [{key,name,mode,colors}]: je Satz zwei ähnliche, ein Mix aus der Mitte, zwei Kontraste. Gleicher Satz → gleiche Auswahl.
     Gibt [{ entry, kind }] zurück; ohne die aktuelle Palette und ohne Dubletten. */
  function pickVariants(list, current, set, count) {
    count = count || COUNT; set = Math.max(0, set | 0);
    const cur = features(current && current.colors);
    const pool = (list || []).filter(p => p && p.colors && p.colors.length >= 2 && p.mode !== 'original' && !(current && (p.key === current.key || sameColors(p.colors, current.colors))))
      .map((p, i) => ({ p, i, d: distance(features(p.colors), cur) }));
    if (!pool.length) return [];
    const asc = pool.slice().sort((x, y) => x.d - y.d || x.i - y.i), desc = pool.slice().sort((x, y) => y.d - x.d || x.i - y.i);
    const used = new Set(), out = [], m = pool.length;
    const take = (arr, start, kind) => { for (let k = 0; k < arr.length; k++) { const e = arr[(start + k) % arr.length]; if (!used.has(e.i)) { used.add(e.i); out.push({ entry: e.p, kind }); return true; } } return false; };
    take(asc, 2 * set, 'sim'); take(asc, 2 * set + 1, 'sim');
    const rnd = mulberry(SEED + set * 7919), mid = asc.slice(Math.floor(m * 0.3), Math.max(Math.floor(m * 0.3) + 1, Math.ceil(m * 0.7)));
    take(mid, Math.floor(rnd() * mid.length), 'mix');
    take(desc, 2 * set, 'con'); take(desc, 2 * set + 1, 'con');
    while (out.length < Math.min(count, m)) { if (!take(asc, Math.floor(rnd() * m), 'mix')) break; }
    return out.slice(0, count);
  }

  /* Knallfarbe: Komplementär/Triade zur mittleren Farbe (nach Helligkeit), hohe Sättigung. n zählt die Vorschläge durch (deterministisch).
     Graue Mitte: feste Signalfarben (Rot, Neongelb, Kobalt, Grün, Magenta). */
  const OFFSETS = [180, 120, 240, 150, 210];
  const SIGNAL = [[8, 1, 0.55], [54, 1, 0.5], [222, 0.9, 0.52], [140, 0.85, 0.45], [322, 0.95, 0.55]];
  function middleColor(colors) { const s = (colors || []).slice().sort((a, b) => lum(hex2rgb(a)) - lum(hex2rgb(b))); return s[Math.floor((s.length - 1) / 2)]; }
  function suggestAccent(colors, n) {
    n = Math.max(0, n | 0);
    const mid = middleColor(colors); if (!mid) return rgb2hex([255, 59, 31]);
    const [hh, ss] = rgb2hsl(hex2rgb(mid));
    if (ss < 0.15) { const g = SIGNAL[n % SIGNAL.length]; return hsl2hex(g[0], g[1], g[2]); }
    const off = OFFSETS[n % OFFSETS.length], h2 = hh + off;
    const yellowish = h2 % 360 > 40 && h2 % 360 < 75;   /* Gelb wirkt bei Mittelhelligkeit blass: etwas heller und gesättigter */
    return hsl2hex(h2, 0.95, yellowish ? 0.55 : 0.52);
  }
  /* Modi, in denen ein zusätzlicher Farbplatz wirkt */
  const accentOk = mode => mode === 'luma' || mode === 'nearest' || mode === 'gradient';
  /* Hängt die Knallfarbe als letzten Farbplatz an (nichts Bestehendes wird verändert). Ist der letzte Platz schon eine frühere Knallfarbe (prev), wird sie ersetzt. */
  function withAccent(colors, accent, prev) {
    const base = colors.slice(); if (prev && base.length > 2 && base[base.length - 1].toLowerCase() === String(prev).toLowerCase()) base.pop();
    return base.length >= 32 ? null : base.concat(accent.toLowerCase());
  }

  /* ---------- Teil 2: Browser ---------- */
  let hooks = null, open = null, setNo = 0, accentN = 0, lastAccent = null, job = 0;
  const doc = () => root.document;
  function init(h) { hooks = h; }

  function closeStrip(focusBack) {
    if (!open) return; const o = open; open = null; job++;
    const d = doc(); d.removeEventListener('keydown', onKey, true); d.removeEventListener('pointerdown', onOutside, true);
    o.bar.remove(); if (focusBack && o.opener && o.opener.focus && d.contains(o.opener)) o.opener.focus();
  }
  function onKey(e) {
    if (!open) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeStrip(true); return; }
    const t = open.tiles, i = t.findIndex(x => x.btn === doc().activeElement);
    if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && i >= 0) { e.preventDefault(); e.stopPropagation(); t[(i + (e.key === 'ArrowRight' ? 1 : t.length - 1)) % t.length].btn.focus(); }
  }
  function onOutside(e) { if (open && !open.bar.contains(e.target) && !(e.target.closest && e.target.closest('.cvar-open'))) closeStrip(false); }

  function applyVariant(entry) {
    const S = hooks.S();
    hooks.commit();
    S.col.key = entry.key; S.col.colors = entry.colors.slice(); S.col.mode = entry.mode;
    hooks.invalidate(); hooks.refresh(); hooks.commit();
    hooks.toast(tr('Farbe: {name}', { name: tr(entry.name) }));
  }

  async function render() {
    const o = open; if (!o) return; const my = ++job, S = hooks.S(), cur = { key: S.col.key, colors: S.col.colors };
    const picks = pickVariants(hooks.list(), cur, setNo, COUNT);
    o.grid.textContent = ''; o.tiles = [];
    const h = hooks.h;
    picks.forEach((p, i) => {
      const cv = h('canvas', { width: 192, height: 120, 'aria-hidden': 'true' });
      const sw = h('span', { class: 'cv-sw', 'aria-hidden': 'true' }, p.entry.colors.slice(0, 8).map(c => h('i', { style: 'background:' + c })));
      const b = h('button', { type: 'button', class: 'cv-tile', title: tr('{name} übernehmen', { name: tr(p.entry.name) }), 'aria-label': tr('Farbvariante {n}: {name}, {kind}. Übernehmen', { n: i + 1, name: tr(p.entry.name), kind: KIND_LABEL[p.kind] }) },
        h('span', { class: 'cv-pic' }, cv, sw),
        h('span', { class: 'cv-cap' }, h('b', { class: 'cv-no', text: String(i + 1).padStart(2, '0') }), h('span', { class: 'cv-name', text: tr(p.entry.name) })),
        h('small', { class: 'cv-kind', text: KIND_LABEL[p.kind] }));
      b.onclick = () => { closeStrip(true); applyVariant(p.entry); };
      o.grid.append(b); o.tiles.push({ btn: b, cv, entry: p.entry, kind: p.kind });
    });
    o.no.textContent = 'Satz ' + (setNo + 1);
    if (o.tiles.length) o.tiles[0].btn.focus({ preventScroll: true });
    for (const t of o.tiles) {
      if (my !== job) return;
      const st = Object.assign({}, S, { col: Object.assign({}, S.col, { key: t.entry.key, colors: t.entry.colors.slice(), mode: t.entry.mode }) });
      try { await hooks.thumb(st, t.cv, { w: 192, h: 120 }); t.btn.classList.add('ready'); } catch (err) { console.warn('colorvar thumb', err); }
      await new Promise(r => root.setTimeout(r, 0));
    }
    if (my === job && hooks.thumbsDone) hooks.thumbsDone();
  }

  function start(opener) {
    if (!hooks) return false;
    if (open) { closeStrip(true); return false; }
    const why = hooks.blocked(); if (why) { hooks.toast(why, true); return false; }
    if (hooks.ignored()) { hooks.toast(tr('Dieser Stil nutzt keine Palette. Wähle zuerst einen Stil mit Farbe, dann zeigt der Streifen Varianten.'), true); return false; }
    setNo = 0; const h = hooks.h, d = doc();
    const no = h('span', { class: 'cv-set' }), grid = h('div', { class: 'cv-grid', role: 'group', 'aria-label': tr('Farbvarianten') });
    const mix = h('button', { type: 'button', class: 'cv-b', title: tr('Neu mischen: der nächste Satz') }, h('span', { text: tr('Neu mischen') }));
    mix.onclick = () => { setNo++; render(); };
    const close = h('button', { type: 'button', class: 'cv-b', title: tr('Schließen, nichts ändern (Esc)') }, h('span', { text: tr('Schließen') }));
    close.onclick = () => closeStrip(true);
    const bar = h('div', { class: 'cvar', role: 'region', 'aria-label': tr('Farbvarianten') },
      h('div', { class: 'cv-head' }, h('p', { class: 'cv-title', text: tr('Farbvarianten') }), no, h('span', { class: 'cv-sp' }), mix, close), grid,
      h('p', { class: 'cv-hint', text: tr('Klick übernimmt · Pfeile wählen · Esc schließt') }));
    (d.getElementById('stage') || d.body).append(bar);
    open = { bar, grid, no, tiles: [], opener: opener || d.activeElement };
    d.addEventListener('keydown', onKey, true); d.addEventListener('pointerdown', onOutside, true);
    render(); return true;
  }

  /* Knallfarbe: Vorschlag n, ein Verlaufseintrag; wiederholter Klick = nächster Vorschlag */
  function addAccent() {
    if (!hooks) return false;
    const S = hooks.S(), P = S.col;
    if (hooks.ignored()) { hooks.toast(tr('Dieser Stil nutzt keine Palette. Wähle zuerst einen Stil mit Farbe.'), true); return false; }
    if (!accentOk(P.mode)) { hooks.toast(tr('Im Modus „Kanäle“ und bei Originalfarben gibt es keine Farbplätze. Wähle unter „Zuordnung“ einen anderen Modus.'), true); return false; }
    const again = lastAccent && P.colors.length > 2 && P.colors[P.colors.length - 1].toLowerCase() === lastAccent.hex && sameColors(P.colors.slice(0, -1), lastAccent.base);
    if (!again) accentN = 0; else accentN++;
    const base = again ? lastAccent.base : P.colors.slice();
    const hex = suggestAccent(base, accentN), next = withAccent(base.concat(), hex, null);
    if (!next) { hooks.toast(tr('Es sind höchstens 32 Farben möglich.'), true); return false; }
    hooks.commit();
    P.colors = next; P.key = 'custom'; lastAccent = { base, hex };
    hooks.invalidate(); hooks.refresh(); hooks.commit();
    hooks.toast(tr('Knallfarbe {hex} als letzte Farbe – noch einmal klicken für den nächsten Vorschlag', { hex }));
    return true;
  }

  /* Zeilen für die Karte „Farbe“ */
  function build(g) {
    if (!hooks) return;
    const h = hooks.h, b = hooks.btn;
    const v = b(tr('Farbvarianten'), () => start(v), 'small'); v.classList.add('cvar-open'); v.title = tr('Das Bild in fünf Farbstimmungen nebeneinander zeigen');
    const a = b(tr('Knallfarbe dazugeben'), () => addAccent(), 'small'); a.title = tr('Zur Palette eine kräftige Farbe vorschlagen und als letzte Farbe anhängen');
    g.append(h('div', { class: 'btns' }, v, a));
    g.append(h('p', { class: 'hint', text: tr('Varianten zeigt fünf Paletten zur Auswahl. Knallfarbe hängt eine kräftige Gegenfarbe an die Palette an.') }));
  }

  const api = { features, distance, pickVariants, suggestAccent, withAccent, accentOk, middleColor, hex2rgb, rgb2hex, hsl2hex, rgb2hsl, COUNT, KIND_LABEL, init, start, close: closeStrip, addAccent, build,
    get isOpen() { return !!open; }, state: () => ({ set: setNo, accent: accentN }) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DotColorVar = api;
})(typeof window !== 'undefined' ? window : globalThis);
