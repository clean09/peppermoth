'use strict';
/* DOT LAB - Stufe 12 G, M50/T3: Absturzsicherung (window.DotRecover).
   Autosave sichert Einstellungen, aber weder Quelle noch Ebenen (grosse Dateien passen nicht in localStorage). Dieses Modul legt Zustand, Quelle und Ebenen-Bilder
   in IndexedDB (Datenbank 'dotlab', Speicher 'blobs', Schluessel 'rec:head' und 'rec:m:<Schluessel>') ab und bietet sie beim naechsten Start an.
   - Gedrosselt: alle 3 s ein Blick; geschrieben wird nur bei Aenderung (Unterschrift aus Zustand und Medien); Medien nur, wenn sich ihre Unterschrift aendert.
   - Grenzen: je Datei 40 MB (Video nur, wenn klein genug; sonst bleibt nur die Einstellung, einmaliger Hinweis), insgesamt 120 MB.
   - Speicher voll (QuotaExceededError): erst ohne Medien erneut versuchen, dann einmal melden und ruhen.
   - Aufraeumen: Medien, die nicht mehr zum Projekt gehoeren, verschwinden im selben Schreibvorgang.
   - Angebot beim Start, wenn es Medien gibt und das letzte Beenden nicht sauber war (kein pagehide-Merker) oder die Seite neu geladen wurde (Absturz, Grafikreset, Strg+R).
   Teil 1 ist rein (Node-Test tests/recover.test.js), Teil 2 braucht Browser. app.js liefert: pack(o) -> {st, media, blobs, skipped, mode, saved, name}, restore(parts), blocked(), toast. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B2: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);   /* i18n-done */
  const MAX_ITEM = 40 * 1024 * 1024, MAX_TOTAL = 120 * 1024 * 1024, TICK = 3000;
  const HEAD = 'rec:head', MPRE = 'rec:m:', CLEAN = 'dotlab.rec.clean';

  /* ---------- Teil 1: rein ---------- */
  /* Welche Medien werden gesichert? items: [{key, size}] in Reihenfolge der Wichtigkeit (Quelle zuerst). Gibt {keep: [Schluessel], skipped: [Schluessel], why: {Schluessel: 'gross'|'summe'}} */
  function plan(items, lim) {
    lim = lim || {}; const maxItem = lim.maxItem || MAX_ITEM, maxTotal = lim.maxTotal || MAX_TOTAL;
    const keep = [], skipped = [], why = {}; let sum = 0;
    items.forEach(it => {
      if (it.size > maxItem) { skipped.push(it.key); why[it.key] = 'gross'; }
      else if (sum + it.size > maxTotal) { skipped.push(it.key); why[it.key] = 'summe'; }
      else { keep.push(it.key); sum += it.size; }
    });
    return { keep, skipped, why };
  }
  /* kleine Pruefsumme (FNV-1a) ueber ein Bytefeld */
  function fnv(bytes) { let x = 0x811c9dc5; for (let i = 0; i < bytes.length; i++) { x ^= bytes[i]; x = Math.imul(x, 0x01000193) >>> 0; } return x.toString(16); }
  /* Gibt es etwas anzubieten? head: gespeicherter Kopf; env: { wasClean, reload } */
  function hasMedia(head) { return !!(head && Array.isArray(head.media) && head.media.some(m => m.key === 'src' || /^ly/.test(m.key))); }
  function shouldOffer(head, env) { env = env || {}; if (!hasMedia(head)) return false; return !env.wasClean || !!env.reload; }
  /* Kopf + gelesene Blobs -> Teile fuer app.js (Offsets neu), fehlende Blobs fallen weg */
  function assemble(head, blobOf) {
    const media = [], blobs = []; let off = 0;
    (head.media || []).forEach(m => {
      const b = blobOf(m.key); if (!b) return;
      const e = Object.assign({}, m, { offset: off, size: b.size }); delete e.sig; media.push(e); blobs.push(b); off += b.size;
    });
    return { v: head.v, st: head.st, media, blobs, mode: head.mode, saved: head.saved, name: head.name };
  }
  function ageText(ms) {
    const s = Math.max(0, Math.round(ms / 1000));
    if (s < 45) return tr('gerade eben');
    if (s < 3600) return tr('vor {n} Min.', { n: Math.max(1, Math.round(s / 60)) });
    if (s < 86400) return tr('vor {n} Std.', { n: Math.round(s / 3600) });
    const d = Math.round(s / 86400); return d === 1 ? tr('vor {n} Tag', { n: d }) : tr('vor {n} Tagen', { n: d });
  }
  function describe(head, now) {
    const lay = (head.media || []).filter(m => /^ly/.test(m.key)).length;
    const a = [head.name || tr('Bild')];
    if (lay) a.push(lay === 1 ? tr('{n} Ebene', { n: lay }) : tr('{n} Ebenen', { n: lay }));
    a.push(ageText((now || Date.now()) - (head.t || 0)));
    return a.join(' · ');
  }

  const API = { MAX_ITEM, MAX_TOTAL, TICK, HEAD, MPRE, CLEAN, plan, fnv, hasMedia, shouldOffer, assemble, ageText, describe };

  /* ---------- Teil 2: Browser ---------- */
  if (typeof window !== 'undefined' && typeof indexedDB !== 'undefined') {
    let A = null, db = null, timer = 0, running = false, paused = true, dead = false;
    const idOf = new WeakMap(); let idN = 0; const warned = {}; let lastSig = '', cache = {}, written = {};
    const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } }, del: k => { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } } };
    const open = () => db ? Promise.resolve(db) : new Promise((res, rej) => {
      try { const q = indexedDB.open('dotlab', 1); q.onupgradeneeded = () => { if (!q.result.objectStoreNames.contains('blobs')) q.result.createObjectStore('blobs'); }; q.onsuccess = () => { db = q.result; db.onclose = () => { db = null; }; res(db); }; q.onerror = () => rej(q.error); } catch (e) { rej(e); }
    });
    const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const store = (d, mode) => d.transaction('blobs', mode).objectStore('blobs');
    const done = tx => new Promise((res, rej) => { tx.oncomplete = () => res(true); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error('abgebrochen')); });
    const readHead = () => open().then(d => req(store(d, 'readonly').get(HEAD))).catch(() => null);
    const readBlob = key => open().then(d => req(store(d, 'readonly').get(MPRE + key))).catch(() => null);
    async function clearAll() {
      try {
        const d = await open(), tx = d.transaction('blobs', 'readwrite'), os = tx.objectStore('blobs'), keys = await req(os.getAllKeys());
        keys.forEach(k => { if (typeof k === 'string' && (k === HEAD || k.startsWith(MPRE))) os.delete(k); });
        await done(tx);
      } catch (e) { /* ignore */ }
      written = {}; lastSig = '';
    }
    async function sigOf(key, blob) {
      if (!idOf.has(blob)) idOf.set(blob, ++idN);
      const a = [key, blob.size, blob.name || '', blob.lastModified || ''];
      if (!(blob instanceof File) && blob.size <= 4 * 1024 * 1024) a.push(fnv(new Uint8Array(await blob.arrayBuffer()))); else a.push('#' + idOf.get(blob));
      return a.join('|');
    }
    async function writeAll(head, items, withMedia) {
      const d = await open(), tx = d.transaction('blobs', 'readwrite'), os = tx.objectStore('blobs');
      const keys = await req(os.getAllKeys()), want = new Set();
      if (withMedia) items.forEach(it => { want.add(MPRE + it.key); if (written[it.key] !== it.sig) os.put(it.blob, MPRE + it.key); });
      os.put(head, HEAD);
      keys.forEach(k => { if (typeof k === 'string' && k.startsWith(MPRE) && !want.has(k)) os.delete(k); });
      await done(tx);
      written = {}; if (withMedia) items.forEach(it => { written[it.key] = it.sig; });
    }
    const quota = e => e && (e.name === 'QuotaExceededError' || /quota/i.test(String(e.message || '')));
    async function save(force) {
      if (dead || running || (paused && !force) || !A) return false;
      if (!force && A.blocked && A.blocked()) return false;
      running = true;
      try {
        const p = await A.pack({ parts: true, maxBytes: MAX_ITEM, cache });
        const list = p.media.map((m, i) => ({ key: m.key, size: m.size, blob: p.blobs[i], m }));
        const pl = plan(list.map(x => ({ key: x.key, size: x.size })));
        const skipped = p.skipped.concat(pl.skipped);
        skipped.forEach(k => { if (!warned[k]) { warned[k] = 1; A.toast && A.toast(k === 'src' ? tr('Das Bild ist zu groß für die Absturzsicherung (über 40 MB). Bei einem Absturz bleiben nur die Einstellungen.') : tr('Eine Ebene ist zu groß für die Absturzsicherung (über 40 MB). Bei einem Absturz bleiben nur die Einstellungen.'), true); } });
        const items = [];
        for (const x of list) if (pl.keep.indexOf(x.key) >= 0) items.push({ key: x.key, blob: x.blob, sig: await sigOf(x.key, x.blob), m: x.m });
        const sig = JSON.stringify(p.st) + '|' + items.map(i => i.sig).join(';') + '|' + skipped.join(',');
        if (sig === lastSig && !force) return true;
        const head = { v: p.st.__v, t: Date.now(), saved: p.saved, mode: p.mode, name: p.name, st: p.st, skipped, media: items.map(i => { const e = Object.assign({}, i.m, { sig: i.sig }); delete e.offset; return e; }) };
        try { await writeAll(head, items, true); }
        catch (e) {
          if (!quota(e)) throw e;
          const h2 = Object.assign({}, head, { media: [], skipped: skipped.concat(items.map(i => i.key)) });
          await writeAll(h2, [], false);
          if (!warned.quota) { warned.quota = 1; A.toast && A.toast(tr('Absturzsicherung: Der Speicher des Browsers ist voll. Gesichert werden nur noch die Einstellungen.'), true); }
        }
        lastSig = sig; return true;
      } catch (e) {
        if (!warned.err) { warned.err = 1; if (root.DotLog) root.DotLog.add('recover', 'Absturzsicherung fehlgeschlagen', String(e && e.message || e)); }
        return false;
      } finally { running = false; }
    }
    function loop() { clearInterval(timer); timer = setInterval(() => { save(false); }, TICK); }
    /* ---------- Angebot ---------- */
    function bar(head) {
      return new Promise(resolve => {
        const el = document.createElement('div'); el.className = 'rec-bar'; el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-label', tr('Wiederherstellen')); el.setAttribute('aria-describedby', 'recSub');
        const t = document.createElement('div'); t.className = 'rec-t';
        const b = document.createElement('b'); b.textContent = tr('Letzten Stand samt Bild wiederherstellen?');
        const s = document.createElement('small'); s.id = 'recSub'; s.textContent = describe(head);
        t.append(b, s);
        const acts = document.createElement('div'); acts.className = 'rec-acts';
        const yes = document.createElement('button'); yes.type = 'button'; yes.className = 'btn primary small'; yes.textContent = tr('Ja');
        const no = document.createElement('button'); no.type = 'button'; no.className = 'btn small'; no.textContent = tr('Nein');
        const fin = v => { el.remove(); resolve(v); };
        yes.onclick = () => fin(true); no.onclick = () => fin(false);
        acts.append(yes, no); el.append(t, acts); document.body.append(el);
        try { yes.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
      });
    }
    async function offerIfNeeded() {
      const nav = (performance.getEntriesByType && performance.getEntriesByType('navigation')[0]) || null;
      const env = { wasClean: ls.get(CLEAN) === '1', reload: !!(nav && nav.type === 'reload') };
      ls.del(CLEAN);
      /* Stufe 15 A: nach einem Sprachwechsel (i18n.js setzt den Merker) ohne Rueckfrage wiederherstellen */
      let quiet = false; try { quiet = sessionStorage.getItem('peppermoth.langswitch') === '1'; sessionStorage.removeItem('peppermoth.langswitch'); } catch (e) { /* ignore */ }
      const head = await readHead();
      if (!shouldOffer(head, env)) return false;
      const yes = quiet ? true : await bar(head);
      if (!yes) { await clearAll(); return false; }
      const got = {}; for (const m of head.media) got[m.key] = await readBlob(m.key);
      const p = assemble(head, k => got[k]);
      await A.restore(p);
      return true;
    }
    /* ---------- Schnittstelle ---------- */
    API.init = function (a) {
      if (A) return; A = a;
      addEventListener('pagehide', () => ls.set(CLEAN, '1'));
      addEventListener('pageshow', e => { if (e.persisted) ls.del(CLEAN); });
      offerIfNeeded().catch(e => { if (root.DotLog) root.DotLog.add('recover', 'Wiederherstellen fehlgeschlagen', String(e && e.message || e)); }).then(() => { paused = false; loop(); });
    };
    /* sofort sichern (Grafikreset: danach laedt die Seite neu); ms = laengstens warten */
    API.beforeReload = function (ms) { if (!A) return Promise.resolve(); paused = false; return Promise.race([save(true), new Promise(r => setTimeout(r, ms || 3000))]).catch(() => {}); };
    API.flush = () => save(true);
    API.discard = () => clearAll();   /* sauberes Ende: "Neues Projekt" */
    API.state = () => ({ paused, running, lastSig: lastSig.length, written: Object.assign({}, written) });
    API.readHead = readHead;
    API.pause = on => { paused = !!on; };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotRecover = API;
  if (typeof window !== 'undefined') window.DotRecover = API;
})(typeof self !== 'undefined' ? self : this);
