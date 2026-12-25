'use strict';
/* DOT LAB - Phase 3 K3: Stil-Bibliothek (window.DotLibrary).
   Fuehrt Looks (D.LOOKS), eingebaute Rezepte (DotRecipes), eigene Rezepte und Voreinstellungen zu einheitlichen Eintraegen zusammen:
     { id, name, kind: 'look'|'recipe'|'preset', scope: 'style'|'graph'|'state', tags: [], data, own: boolean }
   Teil 1 (rein, ohne DOM, per Node testbar): Zusammenfuehren, Uebernahme alter Speicher, Weiche fuer apply, Filter, Speichern/Loeschen/Umbenennen.
   Teil 2 (Browser): Zustand, Hooks aus app.js, Ansicht (rechtes Blatt mit Filter, Suche und Kacheln).
   Eigene Eintraege liegen in localStorage "dotlab.library.v1". Beim ersten Start werden die alten Speicher einmalig uebernommen:
   "dotlab.presets.v2" (Voreinstellungen) und "dotlab.recipes" (eigene Rezepte). Die alten Schluessel werden nie geloescht (Rueckweg). */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B2: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);   /* i18n-done */
  const KEY = 'dotlab.library.v1', OLD_PRESETS = 'dotlab.presets.v2', OLD_RECIPES = 'dotlab.recipes';
  const KIND_LABEL = { look: tr('Look'), recipe: tr('Rezept'), preset: tr('Voreinstellung') }, KIND_SRC = { look: 'Look', recipe: 'Rezept', preset: 'Voreinstellung' };   /* Suche findet deutsche und englische Namen */
  const SCOPE_OF = { look: 'style', recipe: 'graph', preset: 'state' };
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  const STIL_RE = /^(L([1-9]|[1-5]\d|60)|N([1-9]|[1-3]\d|40))$/;   // Stil-Nummern aus STILE.md: L1-L60, N1-N40 (ohne fuehrende Null, damit L9 nicht mit der Kennung L09 verwechselt wird)
  const Fam = root.DotLibFam || (typeof require !== 'undefined' ? require('./libfam.js') : null);   // Stufe 8b D: Kennung, Familie, Bewegung

  /* ---------- Teil 1: reine Funktionen ---------- */
  function readJSON(storage, key, fallback) { try { const t = storage && storage.getItem(key); return t == null ? fallback : JSON.parse(t); } catch (e) { return fallback; } }
  function writeJSON(storage, key, val) { try { storage.setItem(key, JSON.stringify(val)); return true; } catch (e) { return false; } }

  /* Ein Look hat entweder s (Teilzustand) oder kit ({bild:'zeitung', farbe:'riso', ...}, Stufe 6): kit wird per DotKit.compose zu s. */
  function lookS(L) {
    if (L.s || !L.kit) return L.s;
    const K = root.DotKit || (typeof require !== 'undefined' ? require('./kit.js') : null);
    const s = K ? K.compose(L.kit) : undefined;
    if (s && L.adj) s.adj = Object.assign({}, s.adj, L.adj);   // Stufe 6 I: optionaler Feinschliff der Bildkorrektur (z. B. Swiss-Raster heller)
    return s;
  }
  function lookEntries(looks) {
    let nk = 0;   // Platz unter den Baukasten-Looks (fuer die Kennung K01..)
    return (looks || []).map((L, i) => {
      const s = lookS(L), e ={ id: 'look:' + i, name: L.name, kind: 'look', scope: 'style', tags: s && s.style && s.style.mode ? [String(s.style.mode)] : [], data: s, own: false, ref: i };
      if (L.kit) { e.group = 'kit'; e.tags.push('baukasten'); }   // Stufe 6 H: Baukasten-Look (Kennzeichen an der Kachel, Filter „Baukasten“)
      if (L.needs) e.needs = String(L.needs);                     // S7: bringt dein Foto mit
      if (L.hidden) e.hidden = true;                              // Stufe 12 C: gestrichener Look, Platz (Kennung) bleibt, mergeAll liefert ihn nicht aus
      /* Stufe 11: stil (Herkunft aus STILE.md, z. B. ['L9']) und mood (Stimmungen) als Etiketten; fam ueberschreibt die geratene Familie */
      const stil = Array.isArray(L.stil) ? L.stil.map(x => String(x).toUpperCase()).filter(x => STIL_RE.test(x)) : [];
      const mood = Array.isArray(L.mood) ? L.mood.filter(x => Fam.MOODS.indexOf(x) >= 0) : [];
      if (stil.length) { e.stil = stil; e.tags.push.apply(e.tags, stil); }
      if (mood.length) { e.mood = mood; e.tags.push.apply(e.tags, mood); }
      return decorate(e, L.kit ? nk++ : i, L.kit, L.fam);
    });
  }
  function recipeEntries(recipes) {
    return (recipes || []).map((rc, i) => decorate({ id: 'recipe:' + rc.name, name: rc.name, kind: 'recipe', scope: 'graph', tags: rc.cable ? [String(rc.cable)] : [], data: rc, own: false, ref: i }, i));
  }
  /* Stufe 8b D: Kennung (code), Familie (fam) und Bewegung (moving) an jeden Eintrag. pos = fester Platz in der Datenliste. */
  function decorate(e, pos, kit, fam) {
    const m = /^own:(\d+)$/.exec(e.id);
    e.code = Fam.codeFor({ kind: e.kind, group: e.group, ref: pos, own: e.own ? (m ? m[1] : 0) : null });
    e.fam = Fam.familyOf({ kind: e.kind, data: e.data, kit, fam });
    e.moving = Fam.isMoving({ kind: e.kind, data: e.data });
    return e;
  }
  function normalizeOwn(e) {
    const kind = e.kind === 'recipe' ? 'recipe' : 'preset';
    const data = e.data;
    return decorate({ id: String(e.id), name: String(e.name), kind, scope: SCOPE_OF[kind], tags: Array.isArray(e.tags) ? e.tags.map(String) : (kind === 'recipe' && data && data.cable ? [String(data.cable)] : []), data, own: true }, 0);
  }

  /* Alte Speicher -> Eintraege. presets: {name: Zustand}; recipes: [{name, own, cable, nodes}]. Gibt {entries, seq} zurueck. */
  function migrateOld(presets, recipes, seq0) {
    let seq = seq0 || 0; const entries = [];
    if (isObj(presets)) Object.keys(presets).forEach(n => { if (isObj(presets[n])) entries.push(normalizeOwn({ id: 'own:' + (++seq), name: n, kind: 'preset', data: presets[n] })); });
    if (Array.isArray(recipes)) recipes.forEach(rc => { if (rc && typeof rc.name === 'string' && Array.isArray(rc.nodes)) entries.push(normalizeOwn({ id: 'own:' + (++seq), name: rc.name, kind: 'recipe', data: Object.assign({}, rc, { own: true }) })); });
    return { entries, seq };
  }

  /* Speicher lesen; fehlt er (oder ist kaputt), einmalig aus den alten Speichern aufbauen und schreiben. */
  function loadStore(storage) {
    const s = readJSON(storage, KEY, null);
    if (isObj(s) && s.v === 1 && Array.isArray(s.entries)) {
      let seq = +s.seq || 0;
      const entries = s.entries.filter(e => isObj(e) && e.id != null && typeof e.name === 'string').map(normalizeOwn);
      entries.forEach(e => { const m = /^own:(\d+)$/.exec(e.id); if (m && +m[1] > seq) seq = +m[1]; });
      return { v: 1, seq, entries, migrated: !!s.migrated };
    }
    const m = migrateOld(readJSON(storage, OLD_PRESETS, {}), readJSON(storage, OLD_RECIPES, []), 0);
    const store = { v: 1, seq: m.seq, entries: m.entries, migrated: true };
    saveStore(storage, store);
    return store;
  }
  function saveStore(storage, store) {
    return writeJSON(storage, KEY, { v: 1, seq: store.seq, migrated: !!store.migrated, entries: store.entries.map(e => ({ id: e.id, name: e.name, kind: e.kind, scope: e.scope, tags: e.tags, data: e.data })) });
  }

  function mergeAll(looks, recipes, store) {
    return lookEntries(looks).filter(e => !e.hidden).concat(recipeEntries(recipes), (store && store.entries || []).map(normalizeOwn));
  }

  /* Weiche: welcher Lader gehoert zu einem Eintrag? */
  function route(entry) {
    if (!entry) return null;
    if (entry.kind === 'look') return { fn: 'applyLook', arg: entry.data, index: entry.ref };
    if (entry.kind === 'recipe') return { fn: 'applyRecipe', arg: entry.data };
    if (entry.kind === 'preset') return { fn: 'applyPreset', arg: entry.data };
    return null;
  }
  /* done(ok): wird aufgerufen, sobald der Eintrag wirklich angewendet wurde (ok) oder abgebrochen wurde (z. B. Text-Dialog) */
  function applyWith(entry, hooks, done) {
    const fin = ok => { if (typeof done === 'function') done(ok); };
    const r = route(entry); if (!r || !hooks || typeof hooks[r.fn] !== 'function') { fin(false); return false; }
    if (r.fn === 'applyPreset' && hooks.stateVersion && r.arg && r.arg.__v > hooks.stateVersion) { if (hooks.toast) hooks.toast(tr('Diese Voreinstellung stammt aus einer neueren Version und kann nicht geladen werden.'), true); fin(false); return false; }
    if (r.fn === 'applyLook') {
      const go = s => { hooks.applyLook({ name: entry.name, s, needs: entry.needs }, r.index); fin(true); }, LT = root.DotLookText;
      /* Stufe 13 L1: Looks mit Schrift fragen einmal nach dem Text (Vorgabe: Dateiname der Quelle); ein Zug = ein Undo-Schritt */
      if (LT && root.document && LT.needs(r.arg)) LT.ask({ name: entry.name, value: LT.nameToText(LT.sourceName(hooks)) }).then(t => { if (t !== null) go(LT.withText(r.arg, t)); else fin(false); });
      else go(r.arg);
    } else { hooks[r.fn](r.arg, entry); fin(true); }
    return true;
  }

  const fold = t => String(t == null ? '' : t).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
  /* filter: 'all' | 'look' | 'kit' | 'recipe' | 'own'; family: Familien-ID oder leer; mood: Liste von Stimmungen (leer = aus; ODER, Eintraege ohne mood fallen heraus);
     query: Teilwort in Kennung, Name, Art, Familie, Etiketten oder Stimmung.
     Stil-Nummern (L9, N12, ohne fuehrende Null) treffen nur genau die Nummer im Look-Feld stil (L1 findet nicht L10, L9 nicht die Kennung L09); mit fuehrender Null ist es die Kennung. */
  function filterEntries(list, o) {
    o = o || {}; const f = o.filter || 'all', fam = o.family || '', terms = fold(o.query).split(/\s+/).filter(Boolean);
    const moods = Array.isArray(o.mood) ? o.mood : (o.mood ? [o.mood] : []);
    return list.filter(e => {
      if (moods.length && !(e.mood && e.mood.some(m => moods.indexOf(m) >= 0))) return false;
      if (f === 'look' && e.kind !== 'look') return false;
      if (f === 'recipe' && e.kind !== 'recipe') return false;
      if (f === 'kit' && e.group !== 'kit') return false;
      if (f === 'own' && !e.own) return false;
      if (fam && e.fam !== fam) return false;
      const stil = e.stil || [];
      const hay = fold((e.code || '') + ' ' + (e.fam ? Fam.famLabel(e.fam) + ' ' + Fam.famSrc(e.fam) : '') + ' ' + e.name + ' ' + tr(e.name) + ' ' + KIND_LABEL[e.kind] + ' ' + KIND_SRC[e.kind] + ' ' + (e.tags || []).filter(x => stil.indexOf(x) < 0).join(' ') + (e.own ? ' eigene own' : ''));
      return terms.every(t => STIL_RE.test(t.toUpperCase()) ? (stil.indexOf(t.toUpperCase()) >= 0 || (' ' + hay.replace(/[^a-z0-9]+/g, ' ') + ' ').indexOf(' ' + t + ' ') >= 0) : hay.indexOf(t) >= 0);
    });
  }

  /* Speichern: gleicher Name und gleiche Art ersetzt den Eintrag. */
  function addOwn(store, kind, name, data) {
    name = String(name || '').trim(); if (!name || (kind !== 'recipe' && kind !== 'preset')) return null;
    const old = store.entries.find(e => e.kind === kind && e.name === name);
    if (old) { old.data = data; old.tags = kind === 'recipe' && data && data.cable ? [String(data.cable)] : []; return old; }
    const e = normalizeOwn({ id: 'own:' + (++store.seq), name, kind, data });
    store.entries.push(e); return e;
  }
  function removeOwn(store, id) { const n = store.entries.length; store.entries = store.entries.filter(e => e.id !== id); return store.entries.length < n; }
  function renameOwn(store, id, name) {
    name = String(name || '').trim(); const e = store.entries.find(x => x.id === id);
    if (!e || !name) return false;
    if (store.entries.some(x => x !== e && x.kind === e.kind && x.name === name)) return false;
    e.name = name; if (e.kind === 'recipe' && isObj(e.data)) e.data.name = name; return true;
  }

  const core = { KEY, OLD_PRESETS, OLD_RECIPES, KIND_LABEL, lookEntries, recipeEntries, migrateOld, loadStore, saveStore, mergeAll, route, applyWith, filterEntries, addOwn, removeOwn, renameOwn };

  /* ---------- Teil 2: Browser ---------- */
  let hooks = null, store = null, ui = null;
  const ls = () => { try { return root.localStorage; } catch (e) { return null; } };
  const getStore = () => store || (store = loadStore(ls()));
  const persist = () => { const ok = saveStore(ls(), getStore()); if (!ok && hooks && hooks.toast) hooks.toast(tr('Speicher voll'), true); return ok; };
  const listeners = [];
  const changed = () => { listeners.forEach(f => { try { f(); } catch (e) { console.error(e); } }); if (ui) ui.refresh(); };

  const api = Object.assign({}, core, {
    init(h) { hooks = h; getStore(); },
    onChange(fn) { listeners.push(fn); },
    all() { return mergeAll(hooks ? hooks.looks() : [], hooks ? hooks.recipes() : [], getStore()); },
    apply(entry, done) { return applyWith(entry, hooks, done); },
    /* anwenden und sichtbar machen (Rezepte brauchen den Labor- oder Einfach-Modus); done(ok) meldet, ob wirklich angewendet wurde */
    applyAndShow(entry, done) { const ok = applyWith(entry, hooks, done); if (ok && hooks.reveal) hooks.reveal(entry); return ok; },
    ownRecipes() { return getStore().entries.filter(e => e.kind === 'recipe').map(e => Object.assign({}, e.data, { name: e.name, own: true })); },
    saveOwn(kind, name, data) { const e = addOwn(getStore(), kind, name, data); if (e) { persist(); changed(); } return e; },
    remove(id) { const ok = removeOwn(getStore(), id); if (ok) { persist(); changed(); } return ok; },
    rename(id, name) { const ok = renameOwn(getStore(), id, name); if (ok) { persist(); changed(); } return ok; },
    saveCurrent(kind, name) {
      if (!hooks) return null; const n = String(name || '').trim(); if (!n) return null;
      const data = kind === 'recipe' ? hooks.currentRecipe(n) : hooks.currentPreset();
      if (!data) return null; return api.saveOwn(kind, n, data);
    },
    open(filter, focusName) { if (!ui) ui = buildUI(); ui.open(filter, focusName); },
    close() { if (ui) ui.close(); },
    /* Test und Pruefung: welche Kachel spielt gerade (id, Bildnummer, Anzahl) */
    playState() { return ui ? ui.playState() : null; },
    /* Stufe 12 D: Kennungen der Eintraege, die im Blatt gerade sichtbar sind (nach Filter und Suche), in Blattreihenfolge; null, solange das Blatt nie gebaut wurde */
    visibleIds() { return ui ? ui.visibleIds() : null; },
    /* Pruefung B3: {total, ready, failed} der Kacheln */
    stats() { return ui ? ui.stats() : null; }
  });
  /* isOpen als Getter erhalten (Object.assign wuerde den Wert beim Bau kopieren und immer false liefern) */
  Object.defineProperty(api, 'isOpen', { enumerable: true, get() { return !!ui && ui.isOpen(); } });

  function buildUI() {
    const h = hooks.h, btn = hooks.btn, doc = root.document, Ic = root.DotIcons;
    const TW = 480, TH = 300;   // Kachelbild: 8:5, gross genug fuer ein randloses Raster grosser Kacheln
    let filter = 'all', family = '', mood = '', query = '', tiles = [], thumbJob = 0, opener = null, onId = null, retry = 0;
    const cache = new Map();   // id -> fertig gezeichnete Vorschau (bleibt, solange das Blatt offen ist)
    const FILTERS = [['all', tr('Alle')], ['look', tr('Looks')], ['kit', tr('Baukasten')], ['recipe', tr('Rezepte')], ['own', tr('Eigene')]];
    const search = h('input', { type: 'search', class: 'lib-search', placeholder: tr('Suchen: Name, Kennung (K05), Stil (L9)'), 'aria-label': tr('Stil-Bibliothek durchsuchen'), autocomplete: 'off', spellcheck: 'false' });
    const count = h('span', { class: 'lib-count', role: 'status', 'aria-live': 'polite' });
    const seg = h('div', { class: 'lib-seg', role: 'group', 'aria-label': tr('Art filtern') });
    const segBtns = FILTERS.map(([k, l]) => { const b = h('button', { type: 'button', 'data-f': k, 'aria-pressed': String(k === filter), text: l }); b.onclick = () => { filter = k; sync(); }; seg.append(b); return b; });
    /* B6: eine Filterzeile; Familie und Stimmung als schlichte Auswahllisten, keine Farbpunkte */
    const famSel = h('select', { class: 'lib-sel', 'aria-label': tr('Familie filtern') }, h('option', { value: '', text: tr('Alle Familien') }), Fam.FAMILIES.map(f => h('option', { value: f.id, text: Fam.famLabel(f.id) })));
    famSel.onchange = () => { family = famSel.value; sync(); };
    const moodSel = h('select', { class: 'lib-sel', 'aria-label': tr('Stimmung filtern') }, h('option', { value: '', text: tr('Alle Stimmungen') }), Fam.MOODS.map(m => h('option', { value: m, text: Fam.MOOD_LABEL[m] })));
    moodSel.onchange = () => { mood = moodSel.value; sync(); };
    const nameIn = h('input', { type: 'text', class: 'lib-name', placeholder: tr('Name'), maxlength: 40, 'aria-label': tr('Name für den neuen Eintrag') });
    const saveBtns = h('div', { class: 'lib-btns' },
      btn(tr('Als Voreinstellung speichern'), () => saveCur('preset'), 'primary sm'),
      btn(tr('Netz als Rezept speichern'), () => saveCur('recipe'), 'secondary sm'),
      btn('Export JSON', () => hooks.exportPreset && hooks.exportPreset(), 'secondary sm'),
      btn('Import JSON', () => hooks.importPreset && hooks.importPreset(), 'secondary sm'));
    const grid = h('ul', { class: 'lib-grid', role: 'list' });
    const empty = h('p', { class: 'lib-empty', hidden: true, text: tr('Nichts gefunden. Andere Auswahl oder anderen Suchbegriff versuchen.') });
    const closeB = btn(tr('Schließen'), () => api.close(), 'secondary sm', tr('Schließen (Esc)'));
    const saveBox = h('details', { class: 'lib-save' }, h('summary', { text: tr('Eigene speichern') }),
      h('div', { class: 'lib-save-in' }, h('label', { class: 'lib-l', text: tr('Aktuellen Stand speichern') }), nameIn, saveBtns));
    const body = h('div', { class: 'lib-body' }, grid, empty);
    const sheet = h('aside', { class: 'lib', id: 'lib', role: 'dialog', 'aria-modal': 'true', 'aria-label': tr('Stil-Bibliothek'), hidden: true },
      h('header', { class: 'lib-head' }, h('h2', { text: tr('Stil-Bibliothek') }), count, closeB),
      h('div', { class: 'lib-tools' }, seg, famSel, moodSel, search),
      saveBox, body);
    doc.body.append(sheet);
    /* U24: die offene Bibliothek deckt die ganze Flaeche; Mausrad und Klicks landen im Blatt und erreichen die Buehne dahinter nicht (Rad ausserhalb des Rasters wird zusaetzlich gestoppt) */
    sheet.addEventListener('wheel', ev => { ev.stopPropagation(); if (!body.contains(ev.target) || body.scrollHeight <= body.clientHeight) ev.preventDefault(); }, { passive: false });

    function saveCur(kind) {
      const n = nameIn.value.trim(); if (!n) { nameIn.focus(); hooks.toast(tr('Bitte zuerst einen Namen eingeben'), true); return; }
      const e = api.saveCurrent(kind, n);
      if (!e) { hooks.toast(kind === 'recipe' ? tr('Kein Netz zum Speichern') : tr('Speichern nicht möglich'), true); return; }
      nameIn.value = ''; hooks.toast(kind === 'recipe' ? tr('Rezept „{name}“ gespeichert', { name: n }) : tr('Voreinstellung „{name}“ gespeichert', { name: n }));
    }
    const icon = (n, size) => (Ic ? Ic.el(n, { size }) : null);
    function tileFor(e) {
      const hit = cache.get(e.id), cv = hit || h('canvas', { width: TW, height: TH, 'aria-hidden': 'true' });
      /* B7: kein Etikett „Look“/„Baukasten“ auf der Karte (Art steht im Filter). Nummer oben links, Familie oben rechts, Name unten. */
      const top = h('span', { class: 'lib-top' }, h('span', { class: 'lib-code', text: e.code }));
      const fam = h('span', { class: 'lib-fam' }, e.moving ? h('span', { class: 'lib-mv', 'aria-hidden': 'true' }, icon('play', 10)) : null, h('span', { text: Fam.famShort(e.fam) }));
      const bot = h('span', { class: 'lib-bot' }, h('span', { class: 'lib-n', text: tr(e.name) }));
      const b = h('button', { type: 'button', class: 'lib-tile', title: e.code + ' · ' + tr(e.name) + ' – ' + KIND_LABEL[e.kind] + (e.own ? tr(' (eigener Eintrag)') : '') + ', ' + Fam.famLabel(e.fam) + (e.moving ? tr(', bewegt sich (Maus darüber)') : ''), 'aria-label': tr(e.name) + ', ' + e.code + ', ' + Fam.famLabel(e.fam) }, cv, top, fam, bot);
      b.onclick = () => { api.applyAndShow(e, ok => {
        if (!ok) return;
        onId = e.id; markOn();
        /* Stufe 14 D2A (B2-08/B2-09): die Bibliothek deckt das Bild auf jeder Breite ganz zu: nach der Wahl schliessen. Die Meldung "Look angewendet: ..." kommt bei Looks aus der App (eine einzige), bei Rezepten und Voreinstellungen von hier. */
        api.close(); if (e.kind !== 'look' && hooks.toast) hooks.toast(tr('{kind} angewendet: {name}', { kind: KIND_LABEL[e.kind] || tr('Eintrag'), name: tr(e.name) }));
      }); };
      if (e.needs && window.DotKit && DotKit.NEEDS_LABEL) bot.append(h('small', { class: 'lib-need', text: DotKit.NEEDS_LABEL }));   /* S7 */
      const li = h('li', { class: 'lib-card' + (e.own ? ' own' : ''), 'data-id': e.id, 'data-fam': e.fam }, b);
      if (e.own) {
        const ren = btn(tr('Umbenennen'), () => startRename(li, e), 'secondary sm'); ren.setAttribute('aria-label', tr('Umbenennen: {name}', { name: e.name }));
        const del = btn(tr('Löschen'), () => {
          if (!del.dataset.arm) { del.dataset.arm = '1'; del.firstChild.textContent = tr('Sicher?'); setTimeout(() => { if (del.isConnected) { delete del.dataset.arm; del.firstChild.textContent = tr('Löschen'); } }, 3000); return; }
          api.remove(e.id); hooks.toast(tr('Gelöscht: {name}', { name: e.name }));
        }, 'secondary sm'); del.setAttribute('aria-label', tr('Löschen: {name}', { name: e.name }));
        li.append(h('div', { class: 'lib-ops' }, ren, del));
      }
      if (hit) li.classList.add('ready');
      const t = { e, li, cv, b, ready: !!hit, tries: 0 };
      if (e.moving) {
        b.addEventListener('pointerenter', ev => { if (ev.pointerType !== 'touch') startPlay(t); });
        b.addEventListener('pointerleave', () => stopPlay(t));
        b.addEventListener('focus', () => { if (b.matches(':focus-visible')) startPlay(t); });
        b.addEventListener('blur', () => stopPlay(t));
      }
      return t;
    }

    /* ---- R6: bewegte Kacheln spielen bei Hover/Fokus kurz ab. Bilder werden je Kachel einmal gerechnet (Zeit t ueber hooks.thumb, o.t) und danach als Filmstreifen abgespielt. ---- */
    const FRAMES = 10, STEP = 0.2, T0 = 2, FPS_MS = 100;
    const frameCache = new Map();   // id -> Liste fertiger Bilder (Canvas)
    let play = null;
    const calm = () => (root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const paint = (t, f) => { const x = t.cv.getContext('2d'); if (x && f) x.drawImage(f, 0, 0, t.cv.width, t.cv.height); };
    async function startPlay(t) {
      if (!t.ready || sheet.hidden || calm() || (play && play.t === t)) return;
      stopPlay();
      let frames = frameCache.get(t.e.id);
      if (!frames) {
        const c0 = h('canvas', { width: t.cv.width, height: t.cv.height }); c0.getContext('2d').drawImage(t.cv, 0, 0);
        frames = [c0]; frameCache.set(t.e.id, frames);
      }
      const p = play = { t, id: t.e.id, idx: 0, frames, drawn: 0, timer: 0 };
      t.li.classList.add('playing');
      p.timer = setInterval(() => {
        if (play !== p || sheet.hidden) return;
        if (p.frames.length > 1) { p.idx = (p.idx + 1) % p.frames.length; paint(t, p.frames[p.idx]); p.drawn++; }
      }, FPS_MS);
      let did = false;
      while (play === p && frames.length < FRAMES) {
        if (hooks.busy && hooks.busy()) break;
        const c = h('canvas', { width: TW, height: TH });
        try { await hooks.thumb(t.e, c, { w: TW, h: TH, t: T0 + frames.length * STEP }); } catch (err) { console.warn('thumb', err); break; }
        frames.push(c); did = true;
        await new Promise(r => requestAnimationFrame(() => r()));
      }
      if (did && hooks.thumbsDone) hooks.thumbsDone();
    }
    function stopPlay(t) {
      if (!play || (t && play.t !== t)) return;
      clearInterval(play.timer); play.t.li.classList.remove('playing'); paint(play.t, play.frames[0]); play = null;
    }

    function startRename(li, e) {
      const ops = li.querySelector('.lib-ops'), inp = h('input', { type: 'text', class: 'lib-rename', value: e.name, maxlength: 40, 'aria-label': tr('Neuer Name') });
      ops.hidden = true; li.append(inp); inp.focus(); inp.select();
      let done = false;
      const fin = ok => {
        if (done) return; done = true;
        if (ok && inp.value.trim() && inp.value.trim() !== e.name) { if (!api.rename(e.id, inp.value)) { hooks.toast(tr('Name vergeben oder leer'), true); inp.remove(); ops.hidden = false; } }
        else { inp.remove(); ops.hidden = false; }
      };
      inp.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); fin(true); } else if (ev.key === 'Escape') { ev.stopPropagation(); fin(false); } };
      inp.onblur = () => fin(true);
    }
    function markOn() { tiles.forEach(t => t.li.classList.toggle('on', t.e.id === onId)); }
    function rebuild() {
      stopPlay(); grid.textContent = ''; tiles = api.all().map(tileFor); tiles.forEach(t => grid.append(t.li));
      sync();
    }
    function sync() {
      segBtns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.f === filter)));
      famSel.value = family; moodSel.value = mood;
      const vis = new Set(filterEntries(tiles.map(t => t.e), { filter, family, query, mood: mood ? [mood] : [] }).map(e => e.id));
      tiles.forEach(t => { t.li.hidden = !vis.has(t.e.id); });
      count.textContent = tr('{n} von {total}', { n: vis.size, total: tiles.length });
      empty.hidden = vis.size > 0; markOn(); thumbsSoon();
    }
    let tT = 0;
    function thumbsSoon() { clearTimeout(tT); tT = setTimeout(renderPending, 60); }
    /* B3: alle sichtbaren (nicht ausgefilterten) Kacheln werden gerechnet, immer die naechste zur aktuellen Bildlaufposition zuerst;
       ein Fehlschlag wird zweimal wiederholt, danach bleibt die Kachel mit Namen stehen und der Fehler steht in der Konsole. */
    async function renderPending() {
      if (sheet.hidden) return; const job = ++thumbJob;
      const distance = t => Math.abs(t.li.offsetTop - body.scrollTop);
      for (;;) {
        if (job !== thumbJob || sheet.hidden) return;
        let next = null, best = Infinity;
        for (const t of tiles) { if (t.ready || t.li.hidden) continue; const d = distance(t); if (d < best) { best = d; next = t; } }
        if (!next) break;
        if (hooks.busy && hooks.busy()) { if (retry++ < 20) setTimeout(thumbsSoon, 1500); return; }
        const t = next;
        try { await hooks.thumb(t.e, t.cv, { w: TW, h: TH }); t.ready = true; cache.set(t.e.id, t.cv); t.li.classList.add('ready'); }
        catch (err) { console.warn('thumb', t.e.id, err); if (++t.tries >= 3) { t.ready = true; t.li.classList.add('failed'); } }
        await new Promise(r => requestAnimationFrame(() => r()));
      }
      if (hooks.thumbsDone) hooks.thumbsDone();
    }
    body.addEventListener('scroll', () => thumbsSoon(), { passive: true });
    search.addEventListener('input', () => { query = search.value; sync(); });
    sheet.addEventListener('keydown', ev => {
      if (ev.key === 'Escape' && !ev.defaultPrevented) { ev.preventDefault(); ev.stopPropagation(); api.close(); return; }
      if (ev.key === 'Tab') {
        const f = [...sheet.querySelectorAll('button, input, select, summary')].filter(x => !x.disabled && !x.hidden && x.offsetParent !== null);
        if (!f.length) return; const first = f[0], last = f[f.length - 1];
        if (ev.shiftKey && doc.activeElement === first) { ev.preventDefault(); last.focus(); } else if (!ev.shiftKey && doc.activeElement === last) { ev.preventDefault(); first.focus(); }
      }
    });
    return {
      open(f, focusName) {
        opener = doc.activeElement; retry = 0; cache.clear(); frameCache.clear();
        if (f) filter = f; if (sheet.hidden) { sheet.hidden = false; void sheet.offsetWidth; } sheet.classList.add('on'); doc.body.classList.add('lib-open');
        if (focusName) saveBox.open = true;
        rebuild(); body.scrollTop = 0;
        if (focusName) nameIn.focus(); else if (!(root.matchMedia && root.matchMedia('(max-width: 480px)').matches)) search.focus(); else closeB.focus();   // schmal (Handy): keine Bildschirmtastatur beim Oeffnen
      },
      close() { stopPlay(); sheet.classList.remove('on'); sheet.hidden = true; doc.body.classList.remove('lib-open'); thumbJob++; if (opener && opener.focus && opener.isConnected) opener.focus(); },
      isOpen: () => !sheet.hidden,
      visibleIds: () => (tiles.length ? tiles.filter(t => !t.li.hidden).map(t => t.e.id) : null),
      playState: () => play ? { id: play.id, idx: play.idx, frames: play.frames.length, drawn: play.drawn } : null,
      /* Pruefung (B3): Anzahl fertig gezeichneter und fehlgeschlagener Kacheln */
      stats: () => ({ total: tiles.length, ready: tiles.filter(t => t.ready && !t.li.classList.contains('failed')).length, failed: tiles.filter(t => t.li.classList.contains('failed')).length }),
      refresh() { if (!sheet.hidden) { const y = body.scrollTop; rebuild(); body.scrollTop = y; } }
    };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = core;
  else root.DotLibrary = api;
})(typeof self !== 'undefined' ? self : this);
