/* uiscan.js - Messskript fuer die Bedienoberflaeche (Studio) von DotLab.
 *
 * Einspielen: Inhalt in die Browser-Konsole der App kopieren, oder per javascript_tool
 * ausfuehren. Es ist ein Ausdruck (IIFE) und liefert ein Objekt zurueck:
 *   uiscan()            - Standard, misst den aktuell sichtbaren Zustand (ein Tab, ein Thema)
 *   Fuer die volle Pruefung je Thema alle Karten der Seitenleiste (.scard) aufklappen, das Menue
 *   "+ Baustein" oeffnen und die Ergebnisse zusammenfuehren; mit window.uiscanAll() geschieht das automatisch.
 *
 * Studio = Bedienoberflaeche ohne Stage-Canvas (canvas/svg-Text zaehlt nicht, Text im
 * #viewport und im Zustand "display:none" auch nicht). Logo/Kopftitel (.title) ist eine
 * dokumentierte Ausnahme fuer die Schriftgroessen-Zaehlung (dekorativer Riesentitel).
 *
 * Ergebnis:
 *   theme, mode, tab
 *   kleinText   { anzahl, liste:[{text,px,sel}] }      sichtbare Texte < 11 px
 *   fontSizes   { werte:[...], anzahl, ohneLogo:[...], anzahlOhneLogo }
 *   klick       { zuKlein:[{sel,w,h,mitPseudo}], gemessen }   button / input[type=range]
 *   range       { gemessen, griffMin }                  Griff-Mass (webkit-Thumb, sonst Annahme)
 *   akzent      { texte:[{text,sel,ratio,fg,bg}], minRatio }   Texte in Akzentfarbe
 *   schalter    { modb:[...], keyb:[...], minRatio }    .modb/.keyb ohne Hover (Deckkraft,
 *                                                      Rahmen- und Aktiv-Kontrast)
 *   knopfKlassen { kombi:{ "btn primary":3, ...} }      Klassenkombinationen auf <button> (fuer D7)
 *   symbole     { anzahl, liste:[{art,zeichen,sel,text}] }  Emoji/Schriftzeichen als Symbol im sichtbaren UI (Text, Pseudo-Inhalt, title/aria-label); Soll: 0
 *
 * Messmethode Klickflaeche: getBoundingClientRect() des Elements. Haengt am Element ein
 * positioniertes ::before/::after (position:absolute, kein pointer-events:none), das ueber den
 * Rand hinausragt (z. B. "inset:-4px"), wird die Vereinigung aus Element und Pseudo-Box als
 * Klickflaeche gewertet (Pseudo-Box aus getComputedStyle(el,'::after'): left/top/width/height
 * sind bei absolut positionierten Pseudos aufgeloeste px relativ zur Padding-Box).
 * Zusaetzlich zaehlt ein (sichtbares) Label-Elternelement nicht als Klickflaeche.
 * Nicht gezaehlt: display:none / visibility:hidden / Groesse 0. Opacity 0 zaehlt MIT (Knopf
 * ist per Tastatur und Hover erreichbar).
 * Kontrast: WCAG 2.x, relative Luminanz; Hintergrund = erste nicht transparente Vorfahren-
 * Hintergrundfarbe (halbtransparente werden ueberlagert), sonst --paper.
 */
(() => {
  const D = document, root = D.documentElement;
  const px = v => parseFloat(v) || 0;
  const parse = c => { const k = /color\(srgb ([^)]+)\)/.exec(c); if (k) { const q = k[1].split(/[ /]+/).filter(Boolean).map(Number); return { r: q[0] * 255, g: q[1] * 255, b: q[2] * 255, a: q.length > 3 ? q[3] : 1 }; } const m = /rgba?\(([^)]+)\)/.exec(c); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const over = (f, b) => ({ r: f.r * f.a + b.r * (1 - f.a), g: f.g * f.a + b.g * (1 - f.a), b: f.b * f.a + b.b * (1 - f.a), a: 1 });
  const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c.r) + .7152 * f(c.g) + .0722 * f(c.b); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const r2 = n => Math.round(n * 100) / 100;
  const hex = c => '#' + [c.r, c.g, c.b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  const sel = el => { let s = el.tagName.toLowerCase(); if (el.id) s += '#' + el.id; if (el.classList.length) s += '.' + [...el.classList].slice(0, 3).join('.'); return s; };
  const shown = (el, opacity) => { try { return el.checkVisibility({ checkOpacity: !!opacity, checkVisibilityCSS: true }); } catch (e) { return !!(el.offsetWidth || el.offsetHeight); } };
  const bgOf = el => {
    const stack = [];
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c.a > 0) { stack.push(c); if (c.a >= 1) break; } }
    let base = token('--paper') || { r: 239, g: 234, b: 224, a: 1 };
    base.a = 1;
    for (let i = stack.length - 1; i >= 0; i--) base = over(stack[i], base);
    return base;
  };
  function hexToRgb(h) { h = h.replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); return 'rgb(' + [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)).join(',') + ')'; }
  const token = name => { const v = getComputedStyle(root).getPropertyValue(name).trim(); if (!v) return null; if (v[0] === '#') return parse(hexToRgb(v)); const p = D.createElement('i'); p.style.color = v; D.body.append(p); const c = parse(getComputedStyle(p).color); p.remove(); return c; };

  /* Griffbreite: kein Computed-Style fuer Thumb-Pseudos -> Regeln mit ::-webkit-slider-thumb /
     ::-moz-range-thumb in den Stylesheets lesen (ohne :hover/:active), letzte passende gewinnt */
  function thumbW(el) {
    let w = 0;
    const walk = rules => { for (const r of rules) {
      if (r.selectorText === undefined && r.cssRules) { if (!r.media || matchMedia(r.media.mediaText).matches) walk(r.cssRules); continue; }
      if (!r.selectorText || !r.style) continue;
      for (const s of r.selectorText.split(',')) {
        if (!/::-(webkit-slider|moz-range)-thumb/.test(s) || /:(hover|active)/.test(s)) continue;
        let base = s.replace(/::-(webkit-slider|moz-range)-thumb/, '').trim() || '*';
        try { if (el.matches(base) && r.style.width) w = px(r.style.width); } catch (x) { }
      } } };
    for (const sh of D.styleSheets) { try { walk(sh.cssRules); } catch (x) { } }
    return w;
  }

  function scan() {
    const out = { theme: root.dataset.theme || 'light', mode: D.body.classList.contains('lab-mode') ? 'lab' : D.body.classList.contains('easy-mode') ? 'easy' : 'studio' };
    out.tab = [...D.querySelectorAll('.scard[data-open="true"] .sc-name')].map(n => n.textContent.trim()).join(', ');

    /* --- Texte: Groessen --- */
    const skip = new Set(['SCRIPT', 'STYLE', 'CANVAS', 'NOSCRIPT', 'TEMPLATE']);
    const sizes = new Map(), sizesNoLogo = new Map(), small = [];
    const texts = [];
    const w = D.createTreeWalker(D.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) {
      const t = n.nodeValue.replace(/\s+/g, ' ').trim(); if (!t) continue;
      const el = n.parentElement; if (!el || skip.has(el.tagName) || el.closest('#viewport, svg, .grain')) continue;
      if (!shown(el, true)) continue;
      const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
      const cs = getComputedStyle(el), fs = cs.fontSize;
      texts.push({ n, el, t, cs });
      sizes.set(fs, (sizes.get(fs) || 0) + 1);
      if (!el.closest('.title')) sizesNoLogo.set(fs, (sizesNoLogo.get(fs) || 0) + 1);
      if (px(fs) < 11) small.push({ text: t.slice(0, 40), px: px(fs), sel: sel(el) });
    }
    const keys = m => [...m.keys()].sort((a, b) => px(a) - px(b));
    out.kleinText = { anzahl: small.length, liste: small.slice(0, 60) };
    out.fontSizes = { werte: keys(sizes), anzahl: sizes.size, ohneLogo: keys(sizesNoLogo), anzahlOhneLogo: sizesNoLogo.size, texte: texts.length, hinweis: 'Ausnahme Logo/Kopftitel: .title (dekorativer Riesentitel)' };

    /* --- Klickflaechen --- */
    const targets = [...D.querySelectorAll('button, input[type=range], [role=button]')].filter(e => shown(e, false) && !e.closest('#viewport'));
    const tooSmall = []; let rangeMin = 999, nRange = 0;
    for (const e of targets) {
      const r = e.getBoundingClientRect(); if (r.width < 1 && r.height < 1) continue;
      let L = r.left, T = r.top, R = r.right, B = r.bottom, withPseudo = false;
      const cs0 = getComputedStyle(e);
      for (const ps of ['::before', '::after']) {
        const p = getComputedStyle(e, ps);
        if (p.content === 'none' || p.position !== 'absolute' || p.pointerEvents === 'none' || p.display === 'none') continue;
        const bl = px(cs0.borderLeftWidth), bt = px(cs0.borderTopWidth);
        const pl = r.left + bl + px(p.left), pt = r.top + bt + px(p.top), pw = px(p.width), ph = px(p.height);
        if (!pw || !ph) continue;
        if (pl < L - .5 || pt < T - .5 || pl + pw > R + .5 || pt + ph > B + .5) { L = Math.min(L, pl); T = Math.min(T, pt); R = Math.max(R, pl + pw); B = Math.max(B, pt + ph); withPseudo = true; }
      }
      const W = R - L, H = B - T;
      if (e.matches('input[type=range]')) {
        nRange++;
        const tw = thumbW(e);
        if (tw) rangeMin = Math.min(rangeMin, tw);
        if (H < 28) tooSmall.push({ sel: sel(e), w: r2(W), h: r2(H), mitPseudo: withPseudo, art: 'range-hoehe' });
        continue;
      }
      if (W < 27.5 || H < 27.5) tooSmall.push({ sel: sel(e), text: (e.textContent || e.title || '').trim().slice(0, 16), w: r2(W), h: r2(H), mitPseudo: withPseudo });
    }
    out.klick = { gemessen: targets.length, anzahlZuKlein: tooSmall.length, zuKlein: tooSmall.slice(0, 60) };
    out.range = { gemessen: nRange, griffMin: rangeMin === 999 ? null : rangeMin };

    /* --- Akzent-Texte --- */
    const acc = ['--accent', '--accent-text', '--accent-on-ink'].map(token).filter(Boolean);
    const isAcc = c => c && acc.some(a => Math.abs(a.r - c.r) < 2 && Math.abs(a.g - c.g) < 2 && Math.abs(a.b - c.b) < 2);
    const accTexts = [];
    for (const x of texts) {
      const c = parse(x.cs.color); if (!isAcc(c) || c.a < 1) continue;
      const bg = bgOf(x.el); const rt = ratio(c, bg);
      accTexts.push({ text: x.t.slice(0, 30), sel: sel(x.el), ratio: r2(rt), fg: hex(c), bg: hex(bg) });
    }
    /* Pseudo-Inhalte (Glyphen wie ◆ oder ∿) in Akzentfarbe */
    for (const e of D.querySelectorAll('.row > label, .ktl-t, .fxadd small')) {
      if (!shown(e, true)) continue;
      for (const ps of ['::before', '::after']) {
        const p = getComputedStyle(e, ps); if (p.content === 'none' || p.content === 'normal') continue;
        const c = parse(p.color); if (!isAcc(c)) continue;
        const bg = bgOf(e); accTexts.push({ text: 'pseudo ' + ps + ' ' + p.content, sel: sel(e), ratio: r2(ratio(c, bg)), fg: hex(c), bg: hex(bg) });
      }
    }
    out.akzent = { anzahl: accTexts.length, minRatio: accTexts.length ? Math.min(...accTexts.map(a => a.ratio)) : null, schlecht: accTexts.filter(a => a.ratio < 4.5).slice(0, 30), texte: accTexts.slice(0, 40) };

    /* --- .modb / .keyb --- */
    const sw = cls => [...D.querySelectorAll(cls)].filter(e => shown(e, false)).map(e => {
      const cs = getComputedStyle(e); let op = 1; for (let q = e; q && q.nodeType === 1; q = q.parentElement) op *= parseFloat(getComputedStyle(q).opacity);
      const row = e.closest('.row'); const bgRow = bgOf(row || e.parentElement);
      const bd = parse(cs.borderTopColor), bdw = px(cs.borderTopWidth);
      const own = parse(cs.backgroundColor); const bgBtn = own && own.a > 0 ? over(own, bgRow) : bgRow;
      const fg = parse(cs.color);
      const active = !!(row && (row.classList.contains('mod') || row.classList.contains('keyed')));
      const nurHover = op < .99 && !active && !!(window.matchMedia && matchMedia('(hover: hover)').matches);   /* Stufe 13 U22: erst bei Hover/Fokus in der Zeile sichtbar (Farben werden trotzdem geprueft) */
      return { sel: sel(e), aktiv: active, nurHover, opacity: r2(op), rahmenPx: bdw, rahmenKontrast: r2(ratio(bd, bgRow)), glyphKontrast: r2(ratio(fg, bgBtn)), flaecheKontrast: r2(ratio(bgBtn, bgRow)), w: r2(e.getBoundingClientRect().width), h: r2(e.getBoundingClientRect().height) };
    });
    const modb = sw('.modb'), keyb = sw('.keyb');
    const all = modb.concat(keyb);
    out.schalter = { modb: modb.slice(0, 3), keyb: keyb.slice(0, 3), anzModb: modb.length, anzKeyb: keyb.length, alleOpacity1: all.every(s => s.opacity >= .99 || s.nurHover), anzNurHover: all.filter(s => s.nurHover).length, minRatio: all.length ? Math.min(...all.map(s => Math.min(s.rahmenKontrast, s.glyphKontrast))) : null, aktivBeispiele: all.filter(s => s.aktiv).slice(0, 4) };

    /* --- Emoji und Schriftzeichen als Symbole im sichtbaren UI (Stufe 13, U18): Text, Pseudo-Inhalte, title/aria-label/placeholder --- */
    {
      const MATH_OK = [0x2212, 0x2248, 0x2260, 0x2264, 0x2265, 0x221E, 0x2205];
      const isSym = c => (c >= 0x2190 && c <= 0x21FF) || (c >= 0x2200 && c <= 0x22FF && !MATH_OK.includes(c)) || (c >= 0x2300 && c <= 0x23FF) || (c >= 0x25A0 && c <= 0x27FF) || (c >= 0x2900 && c <= 0x297F) || (c >= 0x2B00 && c <= 0x2BFF) || (c >= 0x1F000 && c <= 0x1FFFF) || c === 0xFE0F;
      const find = str => { const hit = []; for (const ch of String(str || '')) { if (isSym(ch.codePointAt(0))) hit.push(ch); } return hit; };
      const syms = [];
      const walker = D.createTreeWalker(D.body, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const el = n.parentElement; if (!el || /^(SCRIPT|STYLE|CANVAS|TEXTAREA)$/.test(el.tagName) || el.closest('svg, canvas, #viewport')) continue;
        const h = find(n.nodeValue); if (h.length && shown(el, false)) syms.push({ art: 'text', zeichen: h.join(''), sel: sel(el), text: n.nodeValue.trim().slice(0, 30) });
      }
      for (const e of D.body.querySelectorAll('*')) {
        if (e.closest('svg, canvas, #viewport')) continue;
        for (const at of ['title', 'aria-label', 'placeholder', 'alt']) { const v = e.getAttribute(at); if (!v) continue; const h = find(v); if (h.length && shown(e, false)) syms.push({ art: at, zeichen: h.join(''), sel: sel(e), text: v.slice(0, 30) }); }
        if (!shown(e, false)) continue;
        for (const ps of ['::before', '::after']) { const c = getComputedStyle(e, ps).content; if (!c || c === 'none' || c === 'normal') continue; const h = find(c); if (h.length) syms.push({ art: 'pseudo' + ps, zeichen: h.join(''), sel: sel(e), text: c.slice(0, 20) }); }
      }
      out.symbole = { anzahl: syms.length, liste: syms.slice(0, 40) };
    }

    /* --- Knopf-Klassenkombinationen (D7) --- */
    const combo = {};
    for (const b of D.querySelectorAll('button')) { if (!shown(b, false)) continue; const k = [...b.classList].sort().join(' ') || '(ohne)'; combo[k] = (combo[k] || 0) + 1; }
    out.knopfKlassen = { arten: Object.keys(combo).length, kombi: combo };
    return out;
  }
  window.uiscan = scan;
  /* alle Karten der Seitenleiste aufklappen (K2), dann das Menue "+ Baustein" oeffnen; beide Messungen werden zusammengefasst */
  window.uiscanAll = async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    D.querySelectorAll('.scard[data-open="false"] .sc-t').forEach(t => t.click());
    const pop = D.getElementById('addPop'), pb = D.querySelector('.stackbar .btn');
    const steps = [() => { if (pop && !pop.hidden && pb) pb.click(); }, () => { if (pop && pop.hidden && pb) pb.click(); }];
    const res = []; const sizes = new Set(), sizesNL = new Set();
    for (const t of steps) {
      t(); await wait(900);
      const s = scan(); res.push(s); s.fontSizes.werte.forEach(v => sizes.add(v)); s.fontSizes.ohneLogo.forEach(v => sizesNL.add(v));
    }
    const uniq = a => { const m = new Map(); a.forEach(x => m.set(JSON.stringify(x), x)); return [...m.values()]; };
    const sum = (f) => res.reduce((a, s) => a + f(s), 0);
    return {
      theme: res[0].theme, tabs: res.map(s => s.tab),
      kleinTextGesamt: uniq(res.flatMap(s => s.kleinText.liste)).length, kleinTextListe: uniq(res.flatMap(s => s.kleinText.liste)).slice(0, 40),
      fontSizeWerte: [...sizes].sort((a, b) => px(a) - px(b)), fontSizeAnzahl: sizes.size, fontSizeOhneLogo: [...sizesNL].sort((a, b) => px(a) - px(b)), fontSizeAnzahlOhneLogo: sizesNL.size,
      klickZuKleinGesamt: uniq(res.flatMap(s => s.klick.zuKlein)).length, klickZuKlein: uniq(res.flatMap(s => s.klick.zuKlein)).slice(0, 40),
      rangeGriffMin: Math.min(...res.map(s => s.range.griffMin || 999)),
      akzentMin: Math.min(...res.map(s => s.akzent.minRatio == null ? 99 : s.akzent.minRatio)), akzentSchlecht: res.flatMap(s => s.akzent.schlecht.map(x => Object.assign({ tab: s.tab }, x))).slice(0, 20),
      schalterMin: Math.min(...res.map(s => s.schalter.minRatio == null ? 99 : s.schalter.minRatio)), schalterOpacity1: res.every(s => s.schalter.alleOpacity1),
      symboleGesamt: uniq(res.flatMap(s => s.symbole.liste)).length, symboleListe: uniq(res.flatMap(s => s.symbole.liste)).slice(0, 40),
      knopfKlassen: res.reduce((a, s) => { for (const k in s.knopfKlassen.kombi) a[k] = Math.max(a[k] || 0, s.knopfKlassen.kombi[k]); return a; }, {}),
    };
  };
  return scan();
})()
