/* dock.js - Drei Spalten ueber die ganze Hoehe (Leisten B).
   Links "Was?": Quelle, Stil als schlichte Liste (mit "Original" ganz oben), Bausteine (die Effekte der Kette, an/aus, auswaehlen, "+ Baustein"), Vorlagen.
   Mitte: nur das Bild; die Werkzeuge liegen als Reihe oben rechts im Bild (toolrail.js), Zoom und Abspielen in der Leiste unten.
   Rechts "Wie?": die vorhandene Seitenleiste #side mit allen Karten (dasselbe Element, dieselben Bau-Funktionen) und unten das Panel Ebenen (stage.js).
   Gilt nur oberhalb von 860 px Breite, ausserhalb der iOS-Huelle und nicht im Labor; sonst wird alles an den alten Platz zurueckgehaengt
   (mobile.css, Blatt-Ansicht und Labor bleiben unberuehrt). Zustand der linken Abschnitte: localStorage "dotlab.cols" (Oberflaechen-Einstellung, nicht im Projektzustand).
   DotDock.cardIcon(id) -> Symbol fuer den Karten-Kopf; DotDock.mounted(); DotDock.apply(); DotDock.sections() */
(function (root) {
  'use strict';
  const tr = (s, v) => (root.I18n && root.I18n.t ? root.I18n.t(s, v) : s);
  const doc = root.document, KEY = 'dotlab.cols';
  /* Karte -> Symbol (DotIcons) fuer den Karten-Kopf rechts */
  const ICON = { src: 'n_source', library: 'library', style: 'n_style', kit: 'kit', easy: 'n_adjust', text: 'n_text', media: 'frames', motion: 'fluid', zones: 'zone', forces: 'force', weather: 'wave', imp: 'key', mix: 'n_look', finish: 'contrast', export: 'n_out', desktop: 'panel' };
  let closed = {};
  try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); if (j && typeof j === 'object' && j.closed && typeof j.closed === 'object') closed = j.closed; } catch (e) { /* ignore */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ closed })); } catch (e) { /* ignore */ } };
  const q = s => doc.querySelector(s);
  const DL = () => root.DotLab;

  function cardIcon(id) {
    if (!ICON[id] || !root.DotIcons) return null;
    const s = doc.createElement('span'); s.className = 'sc-ico'; s.setAttribute('aria-hidden', 'true'); s.append(root.DotIcons.el(ICON[id], { size: 16 })); return s;
  }
  const el = (tag, cls, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (cls, text, fn, title) => { const b = el('button', cls, text); b.type = 'button'; if (fn) b.addEventListener('click', fn); if (title) b.title = title; return b; };

  let col = null, secs = {}, hdr = null, hdrSub = null, hdrBtn = null, colorSec = null, stripPh = null, mo = null, mo2 = null, mo3 = null, raf = 0, sig = {}, sel = { k: 'style' }, known = null, colorPh = null;
  const setCls = (e, c, on) => { if (e && e.classList.contains(c) !== !!on) e.classList.toggle(c, !!on); };

  /* ---------- linke Spalte ---------- */
  function section(id, title) {
    const sec = el('section', 'cl-sec'); sec.dataset.sec = id;
    const h = el('h2', 'cl-h'), t = btn('cl-t', '', null); t.append(el('i', 'cl-chev'), el('span', '', title));
    t.setAttribute('aria-controls', 'cl-b-' + id);
    const body = el('div', 'cl-b'); body.id = 'cl-b-' + id;
    const set = open => { sec.dataset.open = String(open); t.setAttribute('aria-expanded', String(open)); body.hidden = !open; };
    t.addEventListener('click', () => { const open = sec.dataset.open !== 'true'; set(open); if (open) delete closed[id]; else closed[id] = 1; save(); });
    set(!closed[id]); h.append(t); sec.append(h, body); secs[id] = { sec, body, h, set }; return secs[id];
  }
  function buildLeft() {
    col = el('aside', 'colL'); col.id = 'colL'; col.setAttribute('aria-label', tr('Bausteine'));
    /* Quelle */
    const s1 = section('src', tr('Quelle'));
    s1.stat = el('p', 'cl-stat');
    const drop = btn('cl-drop', '', () => DL().srcActions.file());
    drop.append(el('b', '', tr('Datei ablegen oder klicken')), el('small', '', tr('Bild, Video, HDR, RAW …')));
    ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', e => { e.preventDefault(); e.stopPropagation(); drop.classList.remove('over'); const f = e.dataTransfer && e.dataTransfer.files; if (f && f.length && DL().importFiles) DL().importFiles(f, 'src'); });
    const row = el('div', 'cl-row');
    row.append(btn('cl-link', tr('Kamera'), () => DL().srcActions.cam()), btn('cl-link', tr('Generator'), () => DL().srcActions.gen()), btn('cl-link', tr('Demo'), () => DL().srcActions.demo()));
    s1.screen = btn('cl-link', tr('Bildschirm'), () => DL().srcActions.screen()); row.append(s1.screen);
    if (!(root.DotScreen && root.DotScreen.available && root.DotScreen.available(root.navigator))) s1.screen.hidden = true;
    s1.make = btn('cl-link', tr('Von Grund auf'), () => root.DotMakeSrc && root.DotMakeSrc.openDialog()); row.append(s1.make);
    if (!(root.DotMakeSrc && root.DotMakeSrc.openDialog)) s1.make.hidden = true;
    s1.body.append(s1.stat, drop, row);
    /* Stil */
    const s2 = section('style', tr('Stil')); s2.list = el('div', 'cl-list'); s2.list.setAttribute('role', 'radiogroup'); s2.list.setAttribute('aria-label', tr('Stil')); s2.body.append(s2.list);
    /* Bausteine */
    const s3 = section('fx', tr('Bausteine')); s3.list = el('div', 'cl-list'); s3.list.setAttribute('role', 'list'); s3.list.setAttribute('aria-label', tr('Bausteine'));
    s3.add = btn('cl-add', tr('+ Baustein'), () => { const p = q('#panels'); if (p) p.scrollTop = 0; DL().addMenu(); }, tr('Baustein oder Effekt hinzufügen')); s3.body.append(s3.list, s3.add);
    /* Vorlagen */
    const s4 = section('look', tr('Vorlagen'));
    const lib = btn('cl-link wide', tr('Stil-Bibliothek'), () => { const b = q('#btnLib'); if (b) b.click(); }, tr('Stil-Bibliothek: Looks, Rezepte, Voreinstellungen'));
    s4.body.append(el('p', 'cl-note', tr('Looks, Rezepte und Voreinstellungen in einer Ansicht')), lib);
    /* Fuss */
    const foot = el('div', 'cl-foot');
    foot.append(btn('cl-link', tr('Hilfe'), () => { const b = q('#btnHelp'); if (b) b.click(); }), btn('cl-link', tr('Einstellungen'), () => { const b = q('#btnSettings'); if (b) b.click(); }));
    col.append(s1.sec, s2.sec, s3.sec, s4.sec, foot);
    secs.src = s1; secs.style = s2; secs.fx = s3; secs.look = s4;
  }
  function syncLeft() {
    raf = 0; if (!col || !DL() || !DL().S) return;
    const S = DL().S, info = DL().srcInfo ? DL().srcInfo() : null, kind = DL().srcKind ? DL().srcKind() : '';
    /* Quelle: Statuszeile */
    const empty = !!(root.DotStage && root.DotStage.emptyActive && root.DotStage.emptyActive());
    const stat = empty ? tr('Noch kein Bild') : kind === 'gen' ? tr('Generator') : (info && info.name && info.name !== 'demo' ? info.name + ' · ' + info.w + '×' + info.h : (info && info.name === 'demo' ? tr('Demo') + ' · ' + info.w + '×' + info.h : tr('Noch kein Bild')));
    if (secs.src.stat.textContent !== stat) secs.src.stat.textContent = stat;
    /* Stil */
    const modes = DL().styleModes ? DL().styleModes() : [], cur = S.style.mode;
    const ms = cur + '|' + modes.length + '|' + (root.I18n && root.I18n.lang);
    if (sig.style !== ms) {
      sig.style = ms; secs.style.list.textContent = '';
      const order = modes.slice().sort((a, b) => (a[0] === 'none' ? -1 : 0) - (b[0] === 'none' ? -1 : 0));
      order.forEach(m => {
        const orig = m[0] === 'none', b = btn('cl-item', '', () => { DL().pickStyleMode(m[0]); select({ k: 'style' }); }, (orig ? tr('Original') : m[1]) + ': ' + (orig ? tr('Das Bild unverändert, nur mit den Effekten') : m[2]));
        b.dataset.m = m[0]; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(cur === m[0]));
        b.append(el('i', 'cl-dot'), el('span', '', orig ? tr('Original') : m[1])); secs.style.list.append(b);
      });
    }
    /* Bausteine: die Effekt-Karten der Kette */
    const cards = Array.from(doc.querySelectorAll('#panels .scard[data-kind="fx"]')).filter(c => !c.hidden);
    const fs = cards.map(c => c.dataset.card + ':' + (c.querySelector('.sc-name') ? c.querySelector('.sc-name').textContent : '') + ':' + (c.classList.contains('off') ? 0 : 1) + ':' + c.dataset.open).join('|') + '#' + (sel.k === 'fx' ? sel.id : '');
    if (sig.fx !== fs) {
      sig.fx = fs; secs.fx.list.textContent = '';
      if (!cards.length) secs.fx.list.append(el('p', 'cl-note', tr('Noch keine Bausteine')));
      cards.forEach((c, k) => {
        const id = c.dataset.card, on = !c.classList.contains('off'), name = c.querySelector('.sc-name') ? c.querySelector('.sc-name').textContent : id;
        const isSel = sel.k === 'fx' && sel.id === id;
        const r = el('div', 'cl-fx'); r.setAttribute('role', 'listitem'); r.classList.toggle('sel', isSel); r.classList.toggle('off', !on);
        const n = btn('cl-name', '', () => select({ k: 'fx', id }), name);
        n.setAttribute('role', 'radio'); n.setAttribute('aria-checked', String(isSel)); n.append(el('i', 'cl-dot'), el('span', '', name));
        const acts = c.querySelectorAll('.sc-acts button');
        const mv = (i2, d, key) => { const b = btn('cl-mv', '', () => { const a = c.querySelectorAll('.sc-acts button')[i2]; if (a) a.click(); }, tr(key)); b.setAttribute('aria-label', tr(key) + ': ' + name); b.append(root.DotIcons.el('arrow', { size: 14, rotate: d })); b.disabled = (i2 === 0 && k === 0) || (i2 === 1 && k === cards.length - 1) || acts.length < 2; return b; };
        const pw = btn('cl-pw', '', () => { const sw = c.querySelector('input[role="switch"]'); if (sw) sw.click(); }, tr('{name} an/aus', { name }));
        pw.setAttribute('role', 'switch'); pw.setAttribute('aria-checked', String(on)); pw.setAttribute('aria-label', tr('{name} an/aus', { name })); pw.append(root.DotIcons.el('power', { size: 14 }));
        r.append(n, mv(0, 0, 'Nach oben'), mv(1, 180, 'Nach unten'), pw); secs.fx.list.append(r);
      });
    }
    /* In Einfach gibt es keine Bausteine-Liste (die Kette ist dort kurz) */
    if (secs.fx.sec.hidden !== (doc.body.classList.contains('easy-mode'))) secs.fx.sec.hidden = doc.body.classList.contains('easy-mode');
    if (root.DotToolRail) root.DotToolRail.setEmpty(empty);
    if (root.DotToolRail) root.DotToolRail.refresh();
    syncRight();
  }
  const soon = () => { if (!raf) raf = requestAnimationFrame(syncLeft); };


  /* ---------- rechte Spalte: zuerst das links Gewaehlte, darunter feste Abschnitte ---------- */
  const fxCards = () => Array.from(doc.querySelectorAll('#panels .scard[data-kind="fx"]')).filter(c => !c.hidden);
  function select(next) {
    sel = next; if (!DL()) return;
    if (next.k === 'style') DL().showTab('style', true); else DL().showTab(next.id, true);
    const p = q('#panels'); if (p) p.scrollTop = 0;
    sig.fx = null; syncRight(); soon();
  }
  function selName() {
    const easy = doc.body.classList.contains('easy-mode');
    if (easy) return tr('Regler');
    if (sel.k === 'fx') { const c = q('#panels .scard[data-card="' + sel.id + '"] .sc-name'); return c ? c.textContent : ''; }
    const m = DL() && DL().styleModes ? DL().styleModes().find(x => x[0] === DL().S.style.mode) : null;
    return m ? (m[0] === 'none' ? tr('Original') : m[1]) : '';
  }
  /* Zuruecksetzen im Abschnittskopf: ruft das vorhandene "Auf Standard" der Karte auf (kein eigenes Verfahren) */
  function resetBtn(card) {
    let b = card.querySelector(':scope > .sc-h .rs-reset');
    const src = card.querySelector('.rst-row .btn');
    if (!src) { if (b) b.hidden = true; return; }
    if (!b) { b = btn('rs-reset', tr('Zurücksetzen'), e => { e.stopPropagation(); const s2 = card.querySelector('.rst-row .btn'); if (s2) s2.click(); }, tr('Auf Standard')); card.querySelector(':scope > .sc-h').append(b); }
    b.hidden = false;
  }
  function syncRight() {
    if (!col || !DL() || !DL().S) return;
    const easy = doc.body.classList.contains('easy-mode'), panels = q('#panels'); if (!panels) return;
    /* Farbe als eigener Abschnitt: das Farb-Panel aus der Stil-Karte herausnehmen */
    if (!colorSec) {
      const a = el('article', 'scard rs-color'); a.dataset.card = 'rs-color'; a.dataset.open = String(!closed.rscolor);
      const h = el('div', 'sc-h'), t = btn('sc-t', '', null), nm = el('span', 'sc-name', tr('Farbe'));
      t.setAttribute('aria-controls', 'rs-color-b'); t.append(nm, el('i', 'sc-chev'));
      const w = el('div', 'sc-wrap'); w.id = 'rs-color-b'; const inn = el('div', 'sc-in'); w.append(inn); h.append(t); a.append(h, w);
      const set = open => { a.dataset.open = String(open); t.setAttribute('aria-expanded', String(open)); w.inert = !open; };
      t.addEventListener('click', () => { const open = a.dataset.open !== 'true'; set(open); if (open) delete closed.rscolor; else closed.rscolor = 1; save(); });
      set(!closed.rscolor); panels.append(a); colorSec = { a, inn };
    }
    const cp = q('#panels .scard[data-card="style"] .panel[data-panel="color"]');
    if (cp) { colorPh = colorPh || doc.createComment('colorpanel'); cp.parentNode.insertBefore(colorPh, cp); colorSec.inn.append(cp); }
    /* neu hinzugekommener Baustein wird gewaehlt */
    const ids = fxCards().map(c => c.dataset.card);
    if (known === null) known = new Set(ids);
    else { const fresh = ids.filter(i => !known.has(i)); known = new Set(ids); if (fresh.length) { sel = { k: 'fx', id: fresh[fresh.length - 1] }; } }
    if (sel.k === 'fx' && ids.indexOf(sel.id) < 0) sel = { k: 'style' };
    doc.querySelectorAll('#panels .scard').forEach(c => {
      const id = c.dataset.card, fx = c.dataset.kind === 'fx';
      let on = false, off = false;
      if (easy) on = id === 'easy';
      else if (fx) { on = sel.k === 'fx' && sel.id === id; off = !on; }
      else if (id === 'style') { on = sel.k === 'style'; off = !on; }
      setCls(c, 'rs-sel', on); setCls(c, 'rs-off', off);
      if (id === 'media') { const nm = c.querySelector('.sc-name'); const t = tr('Medien'); if (nm && nm.dataset.pmTitle !== t) { nm.dataset.pmTitle = t; c.dataset.pmTitle = t; nm.dataset.pmTitle = t; } }
      if (id === 'img') resetBtn(c);   /* Baustein: Zuruecksetzen steht im Kopf der Spalte */
    });
    const name = selName();
    if (hdrSub && hdrSub.textContent !== name) hdrSub.textContent = name;
    /* im Kopf "Zurücksetzen" nur dort, wo die gewaehlte Karte ein "Auf Standard" hat */
    const cur = q('#panels .scard.rs-sel'), hasRst = !!(cur && cur.querySelector('.rst-row .btn') && cur.dataset.kind === 'fx');
    if (hdrBtn) hdrBtn.hidden = !hasRst;
  }

  /* die Leiste der Ebenen kommt erst, wenn stage.js sie baut: dann unten in die rechte Spalte umziehen */
  function adoptStrip() {
    const s = q('#lystrip'), host = q('#panels'); if (!s || !host || host.contains(s)) return;
    stripPh = doc.createComment('lystrip'); s.parentNode.insertBefore(stripPh, s); host.append(s); soon();
  }

  function mount() {
    if (col) return;
    const main = q('main.main'), side = q('#side'), stage = q('#stage'); if (!main || !side || !stage || !root.DotToolRail) return;
    doc.body.classList.add('pm-cols');
    buildLeft(); main.prepend(col);
    hdr = el('div', 'col-h'); hdrSub = el('small', 'col-sub'); hdrBtn = btn('rs-reset', tr('Zurücksetzen'), () => { const c = q('#panels .scard.rs-sel .rst-row .btn'); if (c) c.click(); }, tr('Auf Standard')); hdrBtn.hidden = true;
    hdr.append(el('span', '', tr('Einstellungen')), hdrSub, hdrBtn); side.prepend(hdr);
    adoptStrip();
    root.DotToolRail.mount(stage);
    const panels = q('#panels');
    if (panels) { mo = new MutationObserver(soon); mo.observe(panels, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'data-open', 'aria-pressed'] }); }
    mo2 = new MutationObserver(soon); mo2.observe(doc.body, { attributes: true, attributeFilter: ['class'] });
    const row = q('#stagerow'); if (row) { mo3 = new MutationObserver(() => { adoptStrip(); soon(); }); mo3.observe(row, { childList: true }); }
    doc.addEventListener('dotlab:empty-changed', soon); doc.addEventListener('pm:source', soon); doc.addEventListener('pm:showtab', onShowTab);
    sig = {}; known = null; syncLeft();
  }
  function onShowTab(e) {
    const id = e.detail && e.detail.id; if (!id) return;
    if (id === 'style') sel = { k: 'style' }; else if (id.indexOf('fx#') === 0) sel = { k: 'fx', id };
    else return;
    sig.fx = null; soon();
  }
  function unmount() {
    if (!col) return;
    [mo, mo2, mo3].forEach(m => { if (m) m.disconnect(); }); mo = mo2 = mo3 = null;
    doc.removeEventListener('dotlab:empty-changed', soon); doc.removeEventListener('pm:source', soon); doc.removeEventListener('pm:showtab', onShowTab);
    if (colorSec) { const cp = colorSec.inn.firstElementChild; if (cp && colorPh && colorPh.parentNode) colorPh.replaceWith(cp); colorSec.a.remove(); colorSec = null; colorPh = null; }
    doc.querySelectorAll('#panels .scard').forEach(c => { c.classList.remove('rs-sel', 'rs-off'); const b = c.querySelector(':scope > .sc-h .rs-reset'); if (b) b.remove(); });
    const s = q('#lystrip'); if (s && stripPh) stripPh.replaceWith(s); stripPh = null;
    root.DotToolRail.unmount();
    if (hdr) hdr.remove(); hdr = hdrSub = hdrBtn = null; known = null;
    if (DL() && DL().refreshPanels) DL().refreshPanels(['style']);   /* die Stil-Kacheln werden am Desktop nicht gerechnet: beim Zurueckhaengen neu bauen */
    col.remove(); col = null; secs = {}; sig = {};
    doc.body.classList.remove('pm-cols');
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }

  const mq = root.matchMedia ? root.matchMedia('(min-width: 861px)') : null;
  const wanted = () => !!mq && mq.matches && !doc.documentElement.classList.contains('ios-app') && !doc.body.classList.contains('lab-mode');
  const apply = () => { if (wanted()) mount(); else unmount(); };
  if (doc && mq) {
    if (mq.addEventListener) mq.addEventListener('change', apply); else if (mq.addListener) mq.addListener(apply);
    new MutationObserver(apply).observe(doc.body, { attributes: true, attributeFilter: ['class'] });   /* Labor: alles zurueck an den alten Platz */
    apply();
  }

  root.DotDock = { cardIcon, mounted: () => !!col, apply, sections: () => Object.keys(secs), ICON };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.DotDock;
})(typeof window !== 'undefined' ? window : globalThis);
