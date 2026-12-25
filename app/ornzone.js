'use strict';
/* Stufe 12 E: Ornament als Zone (R12) und Schrift als Textur (R13).
   Teil 1 (rein, per Node testbar): maskSize, lineMask (Linien-Alpha -> Pixel-Zone, mit Rahmen-Platzierung), dilate, texturePatch, targets.
   Teil 2 (DOM): mountLines(container) im Fach Linie („Als Zone“), mountText(container) im Fach Schrift („Schrift als Textur“), refresh().
   Haken: nur DotZonesUI.hooks() (S, commit, invalidate, refresh, toast, hasSubject, srcSize, geom) und DotZonesUI.addPixelZone; Rueckgaengig = ein Verlaufseintrag.
   Zusatzfeld in S.text: texFrom { size, alpha, rot, spacing, mask } (damit „Textur aus“ den alten Zustand zurueckholt; darf fehlen). */
(function (root) {
  /* i18n-done: Daten (THICK, targets) bleiben Deutsch, die Anzeige uebersetzt mit tr() */
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B3: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const clone = o => JSON.parse(JSON.stringify(o));
  const PIX = 512;
  /* Strichbreite der Zone in Masken-Pixeln (Radius bei 512 px lange Seite) */
  const THICK = [{ id: 'schmal', label: 'Schmal', r: 2 }, { id: 'mittel', label: 'Mittel', r: 5 }, { id: 'breit', label: 'Breit', r: 10 }];

  /* ---------- Teil 1: rein ---------- */
  function maskSize(sw, sh, max) {
    max = max || PIX; const f = Math.max(sw, sh) / max;
    return f <= 1 ? { w: Math.max(1, Math.round(sw)), h: Math.max(1, Math.round(sh)) } : { w: Math.max(1, Math.round(sw / f)), h: Math.max(1, Math.round(sh / f)) };
  }
  /* Vergroesserung um Radius r (Kreis): Maximum in der Kreisscheibe, getrennt in Zeilen- und Spaltenlaeufe */
  function dilate(src, w, h, r) {
    r = Math.max(0, Math.round(r)); if (!r) return Uint8Array.from(src);
    const hw = []; for (let dy = -r; dy <= r; dy++) hw.push(Math.round(Math.sqrt(Math.max(0, r * r - dy * dy) + 0.25)));
    const rowMax = []; for (let k = 0; k <= r; k++) {   /* horizontales Maximum mit Radius k */
      const o = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0; const a = Math.max(0, x - k), b = Math.min(w - 1, x + k), base = y * w; for (let i = a; i <= b; i++) { const v = src[base + i]; if (v > m) m = v; } o[base + x] = m; }
      rowMax.push(o);
    }
    const out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0; for (let dy = -r; dy <= r; dy++) { const yy = y + dy; if (yy < 0 || yy >= h) continue; const v = rowMax[Math.min(r, hw[dy + r])][yy * w + x]; if (v > m) m = v; } out[y * w + x] = m; }
    return out;
  }
  /* leichte Kantenglaettung: [1 2 1] waagerecht und senkrecht */
  function soften(src, w, h) {
    const t = new Float32Array(w * h), out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; t[i] = (src[y * w + Math.max(0, x - 1)] + 2 * src[i] + src[y * w + Math.min(w - 1, x + 1)]) / 4; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { out[y * w + x] = Math.round((t[Math.max(0, y - 1) * w + x] + 2 * t[y * w + x] + t[Math.min(h - 1, y + 1) * w + x]) / 4); }
    return out;
  }
  /* Linien-Alpha (aw x ah, Ausgabe-Koordinaten) -> Maske (mw x mh, Bild-Koordinaten der Quelle). g = DotZones.placeGeom(...) (oder null: Ausgabe = Bild), imgToOut = DotZones.imgToOut.
     Jeder Maskenpunkt nimmt das Maximum aus 3 x 3 Stichproben seines Feldes, damit duenne Linien beim Verkleinern nicht verschwinden. */
  function lineMask(alpha, aw, ah, g, imgToOut, mw, mh, radius) {
    const raw = new Uint8Array(mw * mh);
    for (let my = 0; my < mh; my++) for (let mx = 0; mx < mw; mx++) {
      let m = 0;
      for (let j = 0; j < 3 && m < 255; j++) for (let i = 0; i < 3; i++) {
        const ix = (mx + (i + 0.5) / 3) / mw, iy = (my + (j + 0.5) / 3) / mh, o = g && imgToOut ? imgToOut(g, ix, iy) : [ix, iy];
        if (o[0] < 0 || o[0] >= 1 || o[1] < 0 || o[1] >= 1) continue;
        const v = alpha[Math.min(ah - 1, Math.floor(o[1] * ah)) * aw + Math.min(aw - 1, Math.floor(o[0] * aw))]; if (v > m) m = v;
      }
      raw[my * mw + mx] = m > 24 ? 255 : 0;
    }
    return soften(dilate(raw, mw, mh, radius), mw, mh);
  }
  const coverage = d => { let n = 0; for (let i = 0; i < d.length; i++) if (d[i] > 127) n++; return d.length ? n / d.length : 0; };

  /* R13: Ziele fuer die Textur: Ueberall, Motiv (wenn freigestellt), jede Zone */
  function targets(zones, hasSubject) {
    const out = [{ id: '', label: 'Überall' }];
    if (hasSubject) out.push({ id: 'subject', label: 'Motiv' });
    (zones || []).forEach(z => { if (z && z.id) out.push({ id: z.id, label: z.name || z.id }); });
    return out;
  }
  /* Schrift als Textur: Teil-Zustand fuer S.text. Das Wort fuellt als versetztes Raster die Flaeche (fill), klein genug fuer viele Wiederholungen, deckend; mask = Ziel */
  function texturePatch(t, targetId) {
    t = t || {};
    const small = +t.size > 0.09 || !(+t.size > 0) ? 0.05 : +t.size;
    const p = { fill: true, size: small, alpha: 1, rot: -12, spacing: 0.06, text: t.text || 'WORT',
      texFrom: { size: +t.size > 0 ? +t.size : 0.16, alpha: t.alpha == null ? 1 : +t.alpha, rot: +t.rot || 0, spacing: +t.spacing || 0, mask: isObj(t.mask) ? clone(t.mask) : null } };
    if (targetId) p.mask = { src: targetId, inv: false, soft: 0 }; else p.mask = null;
    if (t.fill && isObj(t.texFrom)) p.texFrom = clone(t.texFrom);   /* schon Textur: den urspruenglichen Zustand behalten */
    return p;
  }
  /* Textur aus: zurueck zum Zustand vor der Textur */
  function textureOff(t) {
    const f = t && isObj(t.texFrom) ? t.texFrom : { size: 0.16, alpha: 1, rot: 0, spacing: 0, mask: null };
    return { fill: false, size: f.size, alpha: f.alpha, rot: f.rot, spacing: f.spacing, mask: f.mask ? clone(f.mask) : null, texFrom: null };
  }
  function applyPatch(t, p) { Object.keys(p).forEach(k => { if (p[k] === null) delete t[k]; else t[k] = clone(p[k]); }); }

  const API = { PIX, THICK, maskSize, dilate, soften, lineMask, coverage, targets, texturePatch, textureOff, applyPatch };

  /* ---------- Teil 2: DOM ---------- */
  let linesUI = null, textUI = null;
  const hk = () => (root.DotZonesUI && root.DotZonesUI.hooks ? root.DotZonesUI.hooks() : null);
  function el(tag, cls, text, attrs) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; Object.keys(attrs || {}).forEach(k => e.setAttribute(k, attrs[k])); return e; }
  const linieFx = S => ((S && S.fx) || []).filter(e => e.id === 'linie' && e.on !== false);
  /* gezeichnete Linien-Ebenen der eingeschalteten Linien-Effekte in eine Canvas: { cv, w, h } oder null */
  function lineCanvas(S) {
    const DL = root.DotLinie; if (!DL || !DL.caches) return null; const cvs = [];
    linieFx(S).forEach(e => { const s = DL.caches.get(String(e.uid != null ? e.uid : 'x')); if (s && s.cv && s.cv.width > 0 && s.drawKey) cvs.push(s.cv); });
    if (!cvs.length) return null;
    const w = cvs[0].width, h = cvs[0].height, c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true }); cvs.forEach(cv => x.drawImage(cv, 0, 0, w, h));
    return { cv: c, w, h };
  }
  function zoneName(S) { const used = (S.zones || []).map(z => z.name); let n = 1; const base = tr('Ornament'); let nm = base; while (used.includes(nm)) nm = base + ' ' + (++n); return nm; }
  function makeZone(thickId) {
    const c = hk(), Zu = root.DotZonesUI; if (!c || !Zu || !Zu.addPixelZone) return null;
    const S = c.S();
    if (!linieFx(S).length) { c.toast(tr('Erst Linien wählen (Fach Linie).'), true); return null; }
    const lc = lineCanvas(S); if (!lc) { c.toast(tr('Die Linien sind noch nicht gezeichnet. Kurz warten und nochmals klicken.'), true); return null; }
    const a = lc.cv.getContext('2d').getImageData(0, 0, lc.w, lc.h).data, al = new Uint8Array(lc.w * lc.h); for (let i = 0; i < al.length; i++) al[i] = a[i * 4 + 3];
    const sz = c.srcSize(), ms = maskSize(sz[0], sz[1], PIX), Zl = root.DotZones, g = c.geom ? c.geom() : null;
    const th = THICK.find(t => t.id === thickId) || THICK[1], radius = Math.max(1, Math.round(th.r * Math.max(ms.w, ms.h) / PIX));
    const d = lineMask(al, lc.w, lc.h, g, Zl ? Zl.imgToOut : null, ms.w, ms.h, radius);
    if (coverage(d) < 0.002) { c.toast(tr('Die Linien sind (noch) zu fein oder leer für eine Zone.'), true); return null; }
    c.commit();
    const z = Zu.addPixelZone(d, ms.w, ms.h, zoneName(S), null);
    if (z) { c.toast(tr('Zone „{name}“ aus den Linien angelegt. Unter „Wo?“ wählbar.', { name: z.name })); if (c.refresh) c.refresh(); refresh(); }
    return z;
  }

  function mountLines(container) {
    if (!container) return null;
    if (!linesUI) {
      const box = el('div', 'pl-tools', null, { 'data-orn': '1' }), g = el('div', 'pl-grp'); g.append(el('span', 'pl-cap', tr('Ornament')));
      const bs = el('div', 'pl-bs');
      const sel = el('select', 'pl-sel', null, { 'aria-label': tr('Strichbreite der Zone') }); THICK.forEach(t => sel.append(el('option', null, tr(t.label), { value: t.id }))); sel.value = 'mittel';
      const b = el('button', 'pl-b pl-main', tr('Als Zone'), { type: 'button', title: tr('Die gezeichneten Linien als Zone „Ornament“ speichern, dann Foto, Schrift oder Effekt nur darin zeigen') });
      b.addEventListener('click', () => makeZone(sel.value));
      bs.append(el('label', 'pl-lab', tr('Strichbreite')), sel, b); g.append(bs);
      const note = el('p', 'pl-note', tr('Erst Linien wählen'), { hidden: '' }); g.append(note); box.append(g);
      linesUI = { box, b, sel, note };
    }
    if (linesUI.box.parentNode !== container) container.append(linesUI.box);
    refresh(); return linesUI.box;
  }

  function mountText(container) {
    if (!container) return null;
    if (!textUI) {
      const box = el('div', 'pl-tools', null, { 'data-tex': '1' }), g = el('div', 'pl-grp'); g.append(el('span', 'pl-cap', tr('Schrift als Textur')));
      const bs = el('div', 'pl-bs');
      const sel = el('select', 'pl-sel', null, { 'aria-label': tr('Wo die Textur gezeigt wird') });
      const b = el('button', 'pl-b pl-main', tr('Als Textur'), { type: 'button', title: tr('Das Wort füllt wiederholt als versetzte Reihen die Fläche oder die gewählte Zone') });
      b.addEventListener('click', () => toggleTexture(sel.value));
      sel.addEventListener('change', () => toggleTexture(sel.value, true));
      bs.append(el('label', 'pl-lab', tr('Wo?')), sel, b); g.append(bs); box.append(g);
      textUI = { box, b, sel, sig: '' };
    }
    if (textUI.box.parentNode !== container) container.append(textUI.box);
    refresh(); return textUI.box;
  }
  function toggleTexture(targetId, retarget) {
    const c = hk(); if (!c) return false;
    const S0 = c.S(), t0 = S0.text; if (!t0 || !t0.on) { c.toast(tr('Erst eine Schrift wählen.'), true); return false; }
    if (retarget && !t0.fill) return false;   /* Zielwechsel ohne Textur: nichts tun */
    c.commit();
    const t = c.S().text, p = t.fill && !retarget ? textureOff(t) : texturePatch(t, targetId);
    applyPatch(t, p); c.invalidate(); if (c.refresh) c.refresh(); c.commit();
    c.toast(p.fill ? tr(targetId ? 'Schrift als Textur in der Zone.' : 'Schrift als Textur über die ganze Fläche.') : tr('Textur aus.')); refresh(); return true;
  }
  function refresh() {
    const c = hk(); if (!c) return; let S = null; try { S = c.S(); } catch (e) { S = null; } if (!S) return;
    if (linesUI) {
      const has = linieFx(S).length > 0; linesUI.b.disabled = !has; linesUI.sel.disabled = !has; linesUI.note.hidden = has;
    }
    if (textUI) {
      const t = S.text || {}, subj = !!(c.hasSubject && c.hasSubject()), tg = targets(S.zones, subj), sig = JSON.stringify(tg);
      if (sig !== textUI.sig) {   /* neue Zone (z. B. frisch angelegtes Ornament): sie wird vorgewaehlt */
        const cur = textUI.sel.value, old = textUI.ids || [], fresh = tg.filter(x => x.id && x.id !== 'subject' && !old.includes(x.id)); textUI.sig = sig; textUI.ids = tg.map(x => x.id); textUI.sel.textContent = ''; tg.forEach(x => textUI.sel.append(el('option', null, tr(x.label), { value: x.id })));
        textUI.sel.value = fresh.length && old.length ? fresh[fresh.length - 1].id : (tg.some(x => x.id === cur) ? cur : tg[0].id);
      }
      const m = t.mask && t.mask.src && !t.mask.inv ? t.mask.src : '';
      if (t.fill && tg.some(x => x.id === m)) textUI.sel.value = m;
      textUI.b.textContent = tr(t.fill ? 'Textur aus' : 'Als Textur'); textUI.b.setAttribute('aria-pressed', String(!!t.fill)); textUI.b.disabled = !t.on;
    }
  }

  Object.assign(API, { mountLines, mountText, refresh, makeZone, toggleTexture });
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotOrnZone = API;
})(typeof self !== 'undefined' ? self : this);
