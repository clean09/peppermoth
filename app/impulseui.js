'use strict';
/* DOT LAB - Stufe 10 C: Impuls-Leiste und Karte "Impulse" (window.DotImpulseUI). Die Impulse selbst stehen in impulse.js.

   Leiste (#impBar unter der Vorschau): sechs Felder mit Kurzname und Piktogramm. Feld waehlen = scharf (Signalrot nur fuer das gewaehlte Feld), ins Bild klicken = der Impuls
   startet dort; Ziehen gibt die Richtung (Front, Strahl, Kegel), Halten laedt die Staerke auf (Ladeanzeige, bei 100 % gedeckelt). Der Impuls startet beim Loslassen.
   Esc entschaerft. Zifferntasten 1 bis 6 loesen das Feld am Zeigerort aus, aber nur solange der Zeiger ueber dem Bild liegt; sonst bleibt die Ziffer Kuerzel der n-ten Karte
   (begruendet: ein Feld ohne Zeigerort hat keinen Ursprung, und die Karten-Kuerzel sind aelter).
   Aufnehmen: merkt jeden Impuls als { t, id, x, y, dx, dy, str } in S.imp.rec (Animationszeit); beim Abspielen starten sie zur selben Zeit am selben Ort. Ein Aufnahme-Ende = ein Schritt im Rueckgaengig-Verlauf.
   Karte "Impulse": Impulse an/aus, Belegung der sechs Felder, Tempo / Breite / Reichweite / Weichheit des gewaehlten Impulses, Effekt- bzw. Stilwahl der Ladung, "Von selbst", "Im Takt".
   Haken: init(hooks) wie forcesui.js; armed() / click(e, uv) von app.js (pointerdown), key(e) von app.js (keydown). */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B4: Node-Tests */
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const DI = root.DotImpulse;
  if (!DI || typeof document === 'undefined') return;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const STYLES = [['auto', tr('Automatisch')], ['halftone', tr('Halftone')], ['ascii', 'ASCII'], ['mosaic', tr('Mosaik')], ['contour', cap(tr('Linien'))], ['raster', tr('Raster')], ['ed', tr('Diffusion')], ['shapes', tr('Formwandler')], ['sep', tr('Separation')], ['none', tr('Ohne')]];
  const ICONS = {
    gust: '<path d="M3 9h11a3 3 0 1 0-3-3"/><path d="M3 14h16a3 3 0 1 1-3 3"/><path d="M3 19h7"/>',
    shock: '<circle cx="12" cy="12" r="2"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="10"/>',
    magnet: '<circle cx="12" cy="12" r="1.5"/><path d="M12 3v5M12 21v-5M3 12h5M21 12h-5"/><path d="m9.5 5.5 2.5 2.5 2.5-2.5M9.5 18.5l2.5-2.5 2.5 2.5"/>',
    glitch: '<path d="M3 6h12M9 11h12M3 16h8M13 16h8M6 20.5h10"/>',
    stylewave: '<path d="M12 3a9 9 0 0 1 0 18"/><path d="M12 3a9 9 0 0 0 0 18" stroke-dasharray="1.2 2.6"/><path d="M12 7v10" stroke-dasharray="1.2 2.6"/>',
    scan: '<path d="M3 12h18"/><path d="M3 7h18M3 17h18" stroke-dasharray="2 3"/>',
    drop: '<path d="M12 3c3.5 4.5 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 2.5-6.5 6-11z"/>',
    beam: '<path d="M3 20 19 5"/><circle cx="19.5" cy="4.5" r="2"/>',
    heat: '<path d="M4 8q4-4 8 0t8 0M4 13q4-4 8 0t8 0M4 18q4-4 8 0t8 0"/>'
  };
  let H = null, bar = null, pre = null, preRing = null, preMax = null, preLine = null, preTag = null;
  let armed = -1, sel = 0, recOn = false, recCount0 = 0, gest = null, lastKey = '', ptr = { x: -1, y: -1, t: null };
  const S = () => H.S();
  const imp = () => { const s = S(); return s.imp = DI.ensure(s.imp); };
  const label = id => tr((DI.PRESETS[id] || {}).label || id);
  const short = id => { const s = (DI.PRESETS[id] || {}).short || id; return s === 'Druck' && globalThis.I18n && globalThis.I18n.lang === 'en' ? 'Push' : tr(s); };   /* "Druck" heisst sonst Print (Druckerei) */
  const icon = id => '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + (ICONS[id] || ICONS.shock) + '</svg>';

  /* ---------- Ausloesen ---------- */
  function ensurePlaying() { const b = document.getElementById('btnPlay'); if (!S().anim.play && b) b.click(); }
  /* id, Ort (Bildanteil, y nach unten), Richtung (oder null = Standard des Impulses), Staerke; haengt an die Aufnahme, wenn sie laeuft */
  function fire(id, x, y, dx, dy, str) {
    const im = imp(); if (im.on === false) return null;
    ensurePlaying();
    const ev = DI.fire(im, { t: H.time(), id, x, y, dx: dx == null ? NaN : dx, dy: dy == null ? NaN : dy, str: str == null ? 0.5 : str }, recOn);
    if (ev && recOn) { H.redraw(); }
    H.redraw(); return ev;
  }
  const fieldId = i => imp().bar[i];
  function fireField(i, x, y, dx, dy, str) { const id = fieldId(i); return id ? fire(id, x, y, dx, dy, str) : null; }

  /* ---------- Leiste ---------- */
  /* Stufe 13 U14: die Leiste erscheint nur, wenn Impulse im Spiel sind (aufgenommene, Aufnahme laeuft, ein Feld ist scharf) oder die Karte „Impulse“ offen ist */
  const cardOpenNow = () => { try { return !!(H && H.cardOpen && H.cardOpen('imp')); } catch (e) { return false; } };
  const barWanted = im => (im.rec || []).length > 0 || recOn || armed >= 0 || cardOpenNow();
  function buildBar() {
    if (!bar) return;
    const im = imp(), n = im.rec.length;
    bar.hidden = im.on === false || !barWanted(im);
    bar.textContent = '';
    const h = H.h, fields = h('div', { class: 'imp-fields', role: 'group', 'aria-label': tr('Impuls-Felder') });
    im.bar.forEach((id, i) => {
      const b = h('button', { type: 'button', class: 'imp-f', 'aria-pressed': String(armed === i), title: armed === i ? tr('{name} (scharf: ins Bild klicken, Esc entschärft)', { name: label(id) }) : tr('{name} wählen, dann ins Bild klicken. Taste {n} löst am Zeiger aus.', { name: label(id), n: i + 1 }), 'aria-label': tr('{name}, Feld {n}', { name: label(id), n: i + 1 }) });
      b.innerHTML = icon(id) + '<b>' + (i + 1) + '</b><span>' + short(id) + '</span>';
      b.addEventListener('click', () => { arm(armed === i ? -1 : i); });
      fields.append(b);
    });
    const acts = h('div', { class: 'imp-acts' });
    const narrow = window.matchMedia && matchMedia('(max-width: 600px)').matches;   /* Telefon: nur das Zeichen, der Name steht im Hilfetext und für Vorleser */
    const rb = H.btn(narrow ? DotIcons.el(recOn ? 'stop' : 'rec') : recOn ? tr('Aufnahme beenden') : tr('Aufnehmen'), toggleRec, 'sm' + (recOn ? ' rec' : ''), tr('Merkt jeden Impuls mit Zeit und Ort; beim Abspielen starten sie wieder an derselben Stelle'));
    rb.setAttribute('aria-pressed', String(recOn)); rb.setAttribute('aria-label', recOn ? tr('Aufnahme beenden') : tr('Aufnehmen'));
    acts.append(rb);
    if (n) acts.append(H.btn(tr('Aufnahme löschen'), clearRec, 'sm ghost', tr('Alle aufgenommenen Impulse entfernen')));
    acts.append(h('span', { class: 'imp-info', role: 'status', text: recOn ? tr('Aufnahme läuft: {n}', { n: n + ' ' + (n === 1 ? tr('Impuls') : tr('Impulse')) }) : n ? n + ' ' + (n === 1 ? tr('Impuls aufgenommen') : tr('Impulse aufgenommen')) : (armed >= 0 ? tr('Scharf: ins Bild klicken, ziehen = Richtung, halten = Stärke') : '') }));
    bar.append(h('span', { class: 'imp-lbl', text: tr('Impulse') }), fields, acts);
  }
  function syncBar() {
    if (!H || !bar) return;
    let key; try { const im = S().imp || {}; key = JSON.stringify([im.bar, im.on, (im.rec || []).length, armed, recOn, cardOpenNow(), window.matchMedia && matchMedia('(max-width: 600px)').matches]); } catch (e) { key = ''; }
    if (key !== lastKey) { lastKey = key; buildBar(); }
  }
  function arm(i) {
    armed = i; if (i >= 0) { sel = i; recheckCard(); H.toast(tr('{name} scharf: ins Bild klicken, ziehen = Richtung, halten = Stärke. Esc entschärft.', { name: label(fieldId(i)) })); }
    lastKey = ''; syncBar();
    const st = H.stage; if (st) st.classList.toggle('imp-armed', armed >= 0);
  }
  function recheckCard() { if (H.cardOpen && H.cardOpen('imp')) H.refresh(['imp']); }
  function toggleRec() {
    const im = imp();
    if (!recOn) { recOn = true; recCount0 = im.rec.length; ensurePlaying(); H.toast(tr('Aufnahme läuft: jeder Impuls wird mit Zeit und Ort gemerkt.')); }
    else { recOn = false; if (im.rec.length !== recCount0) { H.invalidate(); H.commit(); } H.toast(tr('Aufnahme beendet: {n}. Beim Abspielen starten sie wieder.', { n: im.rec.length + ' ' + (im.rec.length === 1 ? tr('Impuls') : tr('Impulse')) })); }
    lastKey = ''; syncBar();
  }
  function clearRec() {
    const im = imp(); if (!im.rec.length) return;
    im.rec = []; recOn = false; H.invalidate(); H.commit(); lastKey = ''; syncBar(); recheckCard(); H.toast(tr('Aufnahme gelöscht.'));
  }

  /* ---------- Klick, Ziehen, Halten ---------- */
  const SLOW = 250, FULL = 1250;   /* ab 250 ms Halten waechst die Staerke von 0,5 auf 1 (bei 1,5 s) */
  const chargeOf = ms => clamp(0.5 + Math.max(0, ms - SLOW) / (FULL - SLOW) * 0.5, 0.5, 1);
  function frac(e) { const r = H.vp.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; }
  function ensureOv() {
    if (pre) return;
    const h = H.h;
    preMax = h('i', { class: 'imp-ring max' }); preRing = h('i', { class: 'imp-ring' }); preLine = h('i', { class: 'imp-line' }); preTag = h('i', { class: 'imp-tag' });
    pre = h('div', { class: 'imp-pre', 'aria-hidden': 'true', hidden: '' }, preMax, preRing, preLine, preTag);
    H.vp.append(pre);
  }
  function drawGesture() {
    if (!gest || !pre) return;
    const ref = H.ref(), c = chargeOf(performance.now() - gest.t0), r = H.vp.getBoundingClientRect(), sc = r.width / ref[0] || 1;   /* der Viewport ist skaliert: Koordinaten in seinen eigenen Pixeln */
    const px = gest.ox * ref[0], py = gest.oy * ref[1], z = sc;
    const set = (el, s) => { el.style.left = px + 'px'; el.style.top = py + 'px'; el.style.width = el.style.height = s + 'px'; };
    set(preMax, 74 / z); set(preRing, (22 + 52 * (c - 0.5) / 0.5) / z);
    const ex = (gest.cx - r.left) / sc, ey = (gest.cy - r.top) / sc, len = Math.hypot(ex - px, ey - py);
    preLine.style.left = px + 'px'; preLine.style.top = py + 'px';
    preLine.style.width = (len > 10 / z ? len : 0) + 'px'; preLine.style.transform = 'rotate(' + Math.atan2(ey - py, ex - px) + 'rad)'; preLine.style.borderTopWidth = (1 / z) + 'px';
    preTag.style.left = (px + 40 / z) + 'px'; preTag.style.top = (py - 40 / z) + 'px'; preTag.textContent = Math.round(c * 100) + ' %';
    preTag.style.fontSize = (11 / z) + 'px'; preRing.style.borderWidth = preMax.style.borderWidth = (1 / z) + 'px';
    gest.raf = requestAnimationFrame(drawGesture);
  }
  function endGesture() {
    if (!gest) return; cancelAnimationFrame(gest.raf);
    window.removeEventListener('pointermove', gMove, true); window.removeEventListener('pointerup', gUp, true); window.removeEventListener('pointercancel', gCancel, true);
    if (pre) pre.hidden = true; gest = null;
  }
  function gMove(e) { if (gest && e.pointerId === gest.id) { gest.cx = e.clientX; gest.cy = e.clientY; } }
  function gCancel(e) { if (gest && e.pointerId === gest.id) endGesture(); }
  function gUp(e) {
    if (!gest || e.pointerId !== gest.id) return;
    const g = gest, r = H.vp.getBoundingClientRect(), dx = e.clientX - (r.left + g.ox * r.width), dy = e.clientY - (r.top + g.oy * r.height), len = Math.hypot(dx, dy);
    const str = chargeOf(performance.now() - g.t0);
    endGesture();
    if (g.pid) fire(g.pid, g.ox, g.oy, len > 10 ? dx / len : null, len > 10 ? dy / len : null, str);
    else fireField(g.idx, g.ox, g.oy, len > 10 ? dx / len : null, len > 10 ? dy / len : null, str);
  }
  /* Stufe 10 E (P6): Einfach-Modus: ein Klick ins Bild ist ein Windstoss (Ziehen = Richtung, Halten = Staerke); abschaltbar (Karte "Wetter"), gemerkt je Geraet */
  const EASY_KEY = 'dotlab.easy.gust';
  const easyOn = () => { try { return localStorage.getItem(EASY_KEY) !== '0'; } catch (e) { return true; } };
  const easySet = v => { try { localStorage.setItem(EASY_KEY, v ? '1' : '0'); } catch (e) { /* ignore */ } };
  /* Stufe 12 B: Klick = Windstoss, Ziehen = Bild verschieben. Der Druck wird NICHT verbraucht (easyClick gibt false zurueck, die Buehne beginnt wie immer zu verschieben);
     hier wird nur gemerkt: bleibt der Zeiger unter EASY_MOVE px und kommt er binnen EASY_MS wieder hoch, war es ein Klick und loest den Windstoss aus (Richtung Standard, Staerke Standard). */
  const EASY_MOVE = 5, EASY_MS = 350; let tap = null;
  function tapEnd() { tap = null; window.removeEventListener('pointermove', tMove, true); window.removeEventListener('pointerup', tUp, true); window.removeEventListener('pointercancel', tEnd, true); }
  function tEnd(e) { if (tap && e.pointerId === tap.id) tapEnd(); }
  function tMove(e) { if (tap && e.pointerId === tap.id && Math.hypot(e.clientX - tap.cx, e.clientY - tap.cy) >= EASY_MOVE) tapEnd(); }
  function tUp(e) {
    if (!tap || e.pointerId !== tap.id) return;
    const t = tap, ok = Math.hypot(e.clientX - t.cx, e.clientY - t.cy) < EASY_MOVE && performance.now() - t.t0 < EASY_MS;
    tapEnd(); if (ok) fire('gust', t.ox, t.oy, null, null, 0.5);
  }
  function easyClick(e, uv) {
    if (!H || gest || tap || armedNow() || !easyOn() || imp().on === false) return false;
    const x = uv[0], y = 1 - uv[1];
    if (x < 0 || x > 1 || y < 0 || y > 1) return false;
    tap = { id: e.pointerId, ox: x, oy: y, cx: e.clientX, cy: e.clientY, t0: performance.now() };
    window.addEventListener('pointermove', tMove, true); window.addEventListener('pointerup', tUp, true); window.addEventListener('pointercancel', tEnd, true);
    return false;
  }
  const armedNow = () => armed >= 0 && !!H && imp().on !== false;
  function click(e, uv) {
    if (!armedNow() || gest) return false;
    const x = uv[0], y = 1 - uv[1];
    if (x < 0 || x > 1 || y < 0 || y > 1) return false;
    ensureOv(); e.preventDefault();
    gest = { id: e.pointerId, idx: armed, ox: x, oy: y, cx: e.clientX, cy: e.clientY, t0: performance.now(), raf: 0 };
    window.addEventListener('pointermove', gMove, true); window.addEventListener('pointerup', gUp, true); window.addEventListener('pointercancel', gCancel, true);
    pre.hidden = false; drawGesture();
    return true;
  }

  /* ---------- Tasten ---------- */
  function pointerOverFrame() {
    if (!H || ptr.x < 0 || !ptr.t) return null;
    if (ptr.t.closest && ptr.t.closest('.stage-ui, input, select, textarea')) return null;
    if (!(H.stage && H.stage.contains(ptr.t))) return null;
    const r = H.vp.getBoundingClientRect();
    if (ptr.x < r.left || ptr.x > r.right || ptr.y < r.top || ptr.y > r.bottom) return null;
    return [(ptr.x - r.left) / r.width, (ptr.y - r.top) / r.height];
  }
  function key(e) {
    if (!H || e.ctrlKey || e.metaKey || e.altKey) return false;
    const i = +e.key - 1; if (!(i >= 0 && i < DI.BAR_N) || imp().on === false) return false;
    const p = pointerOverFrame(); if (!p) return false;
    e.preventDefault(); if (e.repeat) return true;
    fireField(i, p[0], p[1], null, null, 0.5); return true;
  }

  /* ---------- Karte "Impulse" ---------- */
  function fxOptions() {
    const D = root.DotData, cats = {}, out = [];
    ((D && D.FX) || []).forEach(f => { if (f.id === 'echo') return; (cats[f.cat || tr('Weitere')] = cats[f.cat || tr('Weitere')] || []).push([f.id, f.label]); });
    Object.keys(cats).forEach(c => out.push([c, cats[c]]));
    return out;
  }
  function build(par) {
    if (!H) return;
    const im = imp(), h = H.h, after = () => { H.redraw(); lastKey = ''; syncBar(); };
    H.toggle(par, 'imp.on', tr('Impulse an'), () => { H.redraw(); lastKey = ''; if (S().imp.on === false) arm(-1); syncBar(); });
    H.hint(par, tr('Ein Impuls ist ein Ereignis, das durchs Bild wandert: Träger plus Ladung. Unter der Vorschau ein Feld wählen und ins Bild klicken; Ziehen gibt die Richtung, Halten die Stärke.'));
    /* die sechs Felder als Reihe */
    const list = h('div', { class: 'imp-chips', role: 'group', 'aria-label': tr('Felder') });
    im.bar.forEach((id, i) => {
      const b = h('button', { type: 'button', class: 'imp-chip', 'aria-pressed': String(i === sel), title: tr('Feld {n} bearbeiten', { n: i + 1 }) }, h('b', { text: String(i + 1) }), h('span', { text: short(id) }));
      b.addEventListener('click', () => { sel = i; H.refresh(['imp']); });
      list.append(b);
    });
    par.append(list);
    sel = clamp(sel, 0, DI.BAR_N - 1);
    const id = im.bar[sel], P = DI.PRESETS[id], d = DI.defOf(id, im), g = H.group(par, tr('Feld {n}: {name}', { n: sel + 1, name: label(id) }), true);
    const opts = DI.IDS.map(k => [k, label(k)]);
    H.select(g, 'imp.bar.' + sel, tr('Belegung'), opts, () => { after(); H.commit(); H.refresh(['imp']); });
    g.append(h('p', { class: 'hint', text: tr(DI.CARRIERS.find(c => c[0] === P.carrier)[1]) + ' + ' + tr(DI.CHARGES.find(c => c[0] === P.charge)[1]) + (P.both ? tr(' (nach beiden Seiten)') : '') }));
    const set0 = im.set[id] || (im.set[id] = {});
    /* Stufe 12 F7: Schluessel in der festen Reihenfolge von LIMITS (speed, width, soft, reach) anlegen, wie DI.ensure/normSet sie ordnet; sonst vertauschte die naechste imp()-Normalisierung soft/reach und der Verlaufstext aenderte sich ohne Zustandsaenderung */
    Object.keys(DI.LIMITS).forEach(k => { if (set0[k] == null) set0[k] = +d[k].toFixed(3); });
    im.set = DI.normSet(im.set); const set = im.set[id];   /* kanonische Schluesselreihenfolge auch bei Staenden mit nur einzelnen Schluesseln */
    const P0 = 'imp.set.' + id + '.', ch = () => { H.redraw(); };
    H.slider(g, P0 + 'speed', tr('Tempo'), DI.LIMITS.speed[0], DI.LIMITS.speed[1], 0.01, { noMod: true, on: ch, def: P.speed });
    H.slider(g, P0 + 'width', tr('Breite'), DI.LIMITS.width[0], DI.LIMITS.width[1], 0.01, { noMod: true, on: ch, def: P.width });
    H.slider(g, P0 + 'reach', tr('Reichweite'), DI.LIMITS.reach[0], DI.LIMITS.reach[1], 0.01, { noMod: true, on: ch, def: P.reach });
    H.slider(g, P0 + 'soft', tr('Weichheit'), DI.LIMITS.soft[0], DI.LIMITS.soft[1], 0.01, { noMod: true, on: ch, def: P.soft });
    if (P.charge === 'fx') { if (set.fx == null) set.fx = d.fx; H.select(g, P0 + 'fx', tr('Effekt'), fxOptions(), () => { set.fxp = null; delete set.fxp; ch(); H.commit(); }); }
    if (P.charge === 'style') { if (set.style == null) set.style = d.style || 'auto'; H.select(g, P0 + 'style', tr('Stil danach'), STYLES, () => { ch(); H.commit(); }); }
    if (P.charge === 'light' || P.charge === 'color') { if (set.col == null) set.col = d.col; H.color(g, P0 + 'col', P.charge === 'color' ? tr('Farbe') : tr('Lichtfarbe'), ch); }
    g.append(h('div', { class: 'btns' },
      H.btn(tr('Hier auslösen'), () => { fireField(sel, 0.5, 0.5, null, null, 0.5); }, 'small primary', tr('Löst das Feld in der Bildmitte aus (ohne Maus)')),
      H.btn(tr('Zurücksetzen'), () => { delete im.set[id]; H.invalidate(); H.commit(); H.refresh(['imp']); }, 'small ghost', tr('Tempo, Breite, Reichweite und Wahl dieses Impulses auf die Werkseinstellung'))));
    /* Von selbst */
    const a = H.group(par, tr('Von selbst'), false, im.auto.on ? tr('an') : tr('aus'));
    H.toggle(a, 'imp.auto.on', tr('Zufallsimpulse'), after);
    H.slider(a, 'imp.auto.every', tr('Abstand'), 1.5, 30, 0.5, { noMod: true, on: after, fmt: v => (+v).toFixed(1) + ' s' });
    H.slider(a, 'imp.auto.seed', tr('Startwert'), 1, 9999, 1, { noMod: true, on: after, fmt: v => String(Math.round(v)) });
    H.hint(a, tr('Zufallsimpulse im festen Abstand aus den Feldern der Leiste; mit gleichem Startwert sind sie auch im Export gleich. Gut für das Live-Wallpaper.'));
    /* Im Takt */
    const bt = H.group(par, tr('Im Takt'), false, im.beat.on ? tr('an') : tr('aus'));
    H.toggle(bt, 'imp.beat.on', tr('Beat löst Feld aus'), after);
    H.select(bt, 'imp.beat.field', tr('Feld'), im.bar.map((k, i) => [i + 1, (i + 1) + ' ' + label(k)]), after);
    H.hint(bt, tr('Braucht Musik oder Mikrofon (Karte „Bewegung“, Audio-Reaktion). Jeder Beat startet das Feld an einem Ort aus dem Zufall des Taktzählers; mit „Aufnehmen“ landet er in der Aufnahme.'));
  }

  function init(hooks) {
    H = hooks; bar = document.getElementById('impBar');
    DI.setClock(() => (H && H.time ? H.time() : 0)); DI.setRecording(() => recOn);
    document.addEventListener('pointermove', e => { ptr = { x: e.clientX, y: e.clientY, t: e.target }; }, true);
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || (armed < 0 && !gest)) return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || '')) return;
      e.stopPropagation(); e.preventDefault(); if (gest) endGesture(); else arm(-1);
    }, true);
    if (bar) { buildBar(); setInterval(syncBar, 250); }
  }

  const API = {
    card: true, init, build, armed: armedNow, click, key, easyClick, easyOn, easySet,
    arm, fireField, fire, toggleRec, clearRec, sync: () => { lastKey = ''; syncBar(); },
    get armedIndex() { return armed; }, get recording() { return recOn; }, select: i => { sel = clamp(i, 0, DI.BAR_N - 1); }
  };
  root.DotImpulseUI = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : this);
