'use strict';
/* Peppermoth - Stufe 16 U: Aktualisierung (Oberflaeche). Global: PMUpdate = { available(), version(), open() }  (fester Vertrag fuer die Einstellungen).
   available() ist nur in der Desktop-App wahr UND nur, wenn dort eine Update-Adresse gesetzt ist; im normalen Browser nie.
   Gesucht, geladen und installiert wird ausschliesslich auf Klick in diesem Dialog (kein Hintergrund-Funk). Die Arbeit macht die Exe (desktop/Updater.cs),
   diese Datei spricht nur ueber die Bruecke chrome.webview (Befehle updateInfo, updateCheck, updateInstall, updateCancel, updateRestart, updateRestore,
   updateHealthy, updateAck; Fortschritt als Nachricht {type:'updateProgress'}). Die Seite liefert der Exe nie Adressen oder Pfade.
   Zusaetzlich meldet jede Seite der Exe nach dem Start "updateHealthy", sobald app.js laeuft: das ist das Gesund-Signal fuer den Rueckweg.
   Test-Attrappe: Eine Testseite darf VOR dem Laden dieser Datei window.__PMUpdateFake setzen (Objekt mit postMessage und addEventListener wie chrome.webview).
   Teil 1 ist rein (Node-Test tests/update.test.js), Teil 2 braucht den Browser. */
(function (root) {
  var doc = root.document;
  if (typeof require === 'function' && !root.I18n) require('./i18n.js');   /* Node-Tests */
  function tr(s, v) { return root.I18n.t(s, v); }
  /* i18n-done: die Texte unten bleiben Deutsch (Quelle), tr() uebersetzt beim Aufbau des Dialogs */

  /* ---------- Teil 1: rein ---------- */
  var VER_RE = /^[0-9]{1,5}(\.[0-9]{1,5}){1,3}$/;
  function parseVersion(s) {
    if (typeof s !== 'string' || !VER_RE.test(s)) return null;
    var p = s.split('.').map(Number); while (p.length < 4) p.push(0); return p;
  }
  /* -1 / 0 / 1, oder null bei ungueltiger Eingabe */
  function cmpVersion(a, b) {
    var x = parseVersion(a), y = parseVersion(b); if (!x || !y) return null;
    for (var i = 0; i < 4; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
    return 0;
  }
  function fmtSize(n, lang) {
    n = +n; if (!isFinite(n) || n < 0) return '';
    var u = ['B', 'KB', 'MB', 'GB'], i = 0;
    while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
    var s = n.toLocaleString(lang === 'de' ? 'de-DE' : 'en-US', { maximumFractionDigits: i === 0 ? 0 : 1 });
    return s + ' ' + u[i];
  }
  function pct(done, total) { done = +done; total = +total; if (!(total > 0) || !(done >= 0)) return 0; return Math.max(0, Math.min(100, Math.floor(done / total * 100))); }
  function fmtDate(s, lang) {
    if (typeof s !== 'string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(s)) return '';
    var d = new Date(s + 'T12:00:00'); if (isNaN(d.getTime())) return s;
    return d.toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  }

  /* Zustand des Dialogs. phase: idle | checking | current | new | downloading | verifying | ready | restarting | restoring | error */
  function initial() {
    return { phase: 'idle', current: '', previous: null, version: null, date: null, notes: [], size: 0, prog: null, error: null, notice: null, ask: false, off: false,
      mode: '', page: false, pageHost: '', dismissed: null, hint: null };
  }
  /* Freigabe R6 (nur benachrichtigen): Ist die Suche beim Start faellig? Hoechstens einmal in 24 Stunden; fehlender, unlesbarer oder zukuenftiger Zeitpunkt = faellig.
     Die Exe prueft dasselbe noch einmal (UpdateNotify.Due), das hier spart nur den Aufruf. */
  var CHECK_HOURS = 24;
  function startupDue(last, nowMs) {
    var t = typeof last === 'string' ? Date.parse(last) : NaN;
    if (!isFinite(t) || !isFinite(nowMs)) return true;
    if (t > nowMs + 5 * 60000) return true;
    return nowMs - t >= CHECK_HOURS * 3600000;
  }
  /* Ist der Hinweis zu zeigen? Nur fuer eine Version, die neuer ist als die mit "Spaeter" weggelegte */
  function hintVisible(s) {
    if (!s.hint) return false;
    if (s.dismissed && cmpVersion(s.hint.version, s.dismissed) !== 1) return false;
    return true;
  }
  var BUSY = { checking: 1, downloading: 1, verifying: 1, restarting: 1, restoring: 1 };
  function clone(s, ch) { var o = {}; for (var k in s) o[k] = s[k]; for (var j in ch) o[j] = ch[j]; return o; }
  function errText(e, fallback) { return (e && typeof e.error === 'string' && e.error) ? e.error : fallback; }
  /* Ereignisse: info, check, checked, install, progress, installed, restart, restoreAsk, restoreNo, restore, fail, noticeAck */
  function reduce(s, e) {
    switch (e.t) {
      case 'info': {
        var i = e.info || {}; if (i.ok === false) return s;
        var ch = { current: i.version || s.current, previous: i.previous || null, off: !i.available, notice: i.notice || s.notice, mode: i.mode || '', dismissed: i.dismissed || s.dismissed };
        if (i.staged && i.mode !== 'notify' && (s.phase === 'idle' || s.phase === 'current')) { ch.phase = 'ready'; ch.version = i.staged; }
        return clone(s, ch);
      }
      case 'found': {   /* Ergebnis der Suche beim Start: nur eine neuere, nicht weggelegte Fassung wird zum Hinweis */
        var f = e.r || {};
        if (!f.ok || f.status !== 'new' || f.dismissed || !f.version) return s;
        if (s.dismissed && cmpVersion(f.version, s.dismissed) !== 1) return s;
        return clone(s, { hint: { version: f.version, date: f.date || null, page: !!f.page, pageHost: f.pageHost || '' } });
      }
      case 'dismiss': {   /* "Spaeter": diese Version nicht erneut melden, bis eine noch neuere erscheint */
        var dv = e.v || (s.hint && s.hint.version) || s.version;
        var keep = s.dismissed && dv && cmpVersion(dv, s.dismissed) !== 1 ? s.dismissed : (dv || s.dismissed);
        return clone(s, { dismissed: keep, hint: null });
      }
      case 'hintHide': return clone(s, { hint: null });
      case 'check':
        if (s.phase === 'idle' || s.phase === 'current' || s.phase === 'error' || s.phase === 'new') return clone(s, { phase: 'checking', error: null, ask: false });
        return s;
      case 'checked': {
        if (s.phase !== 'checking') return s;
        var r = e.r || {};
        if (r.ok && r.status === 'new') return clone(s, { phase: 'new', version: r.version, date: r.date || null, notes: r.notes || [], size: r.size || 0, error: null, page: !!r.page, pageHost: r.pageHost || '' });
        if (r.ok) return clone(s, { phase: 'current', version: null, error: null });
        if (r.code === 'cancel') return clone(s, { phase: 'idle', error: null });
        return clone(s, { phase: 'error', error: errText(r, tr('Das hat nicht geklappt.')) });
      }
      case 'install':
        if (s.phase !== 'new' || s.mode === 'notify') return s;   /* im Benachrichtigungs-Modus gibt es kein Laden */
        return clone(s, { phase: 'downloading', prog: { phase: 'download', done: 0, total: s.size }, error: null });
      case 'progress': {
        if (s.phase !== 'downloading' && s.phase !== 'verifying') return s;
        var p = e.p || {};
        if (p.phase === 'download') return clone(s, { phase: 'downloading', prog: { phase: 'download', done: +p.done || 0, total: +p.total || s.size } });
        return clone(s, { phase: 'verifying', prog: { phase: p.phase === 'stage' ? 'stage' : 'verify', done: +p.done || 0, total: +p.total || 0 } });
      }
      case 'installed': {
        if (s.phase !== 'downloading' && s.phase !== 'verifying') return s;
        var q = e.r || {};
        if (q.ok) return clone(s, { phase: 'ready', version: q.version || s.version, prog: null, error: null });
        if (q.code === 'cancel') return clone(s, { phase: 'new', prog: null, error: null });
        return clone(s, { phase: 'error', prog: null, error: errText(q, tr('Das hat nicht geklappt.')) });
      }
      case 'restart': return s.phase === 'ready' ? clone(s, { phase: 'restarting' }) : s;
      case 'restoreAsk': return s.previous && !BUSY[s.phase] ? clone(s, { ask: true }) : s;
      case 'restoreNo': return clone(s, { ask: false });
      case 'restore': return s.previous && s.ask && !BUSY[s.phase] ? clone(s, { phase: 'restoring', ask: false, error: null }) : s;
      case 'fail': return clone(s, { phase: 'error', prog: null, ask: false, error: errText(e, tr('Das hat nicht geklappt.')) });
      case 'noticeAck': return clone(s, { notice: null });
    }
    return s;
  }
  /* Welche Knoepfe zeigt der Zustand? id: check | install | cancel | restart | later | close. primary: erster Eintrag mit primary=true */
  function view(s) {
    var b;
    switch (s.phase) {
      case 'idle': b = [{ id: 'check', primary: true }, { id: 'close' }]; break;
      case 'checking': case 'downloading': case 'verifying': b = [{ id: 'cancel' }]; break;
      case 'current': b = [{ id: 'check' }, { id: 'close', primary: true }]; break;
      case 'new':
        if (s.mode === 'notify') b = s.page ? [{ id: 'page', primary: true }, { id: 'later' }] : [{ id: 'close', primary: true }, { id: 'later' }];
        else b = [{ id: 'install', primary: true }, { id: 'later' }];
        break;
      case 'ready': b = [{ id: 'restart', primary: true }, { id: 'later' }]; break;
      case 'error': b = [{ id: 'check', primary: true }, { id: 'close' }]; break;
      default: b = [];
    }
    if (s.off && !BUSY[s.phase]) b = [{ id: 'close', primary: true }];
    var showRestore = !!s.previous && !BUSY[s.phase] && !s.off && s.mode !== 'notify';
    return { buttons: b, showRestore: showRestore, showVersions: s.phase === 'new' || s.phase === 'downloading' || s.phase === 'verifying' || s.phase === 'ready' || s.phase === 'restarting' };
  }
  /* Soll der Dialog von selbst aufgehen (nach einer Uebergabe)? Nur mit einer Meldung der Exe */
  function autoOpen(info) { return !!(info && info.ok !== false && info.notice && info.notice.text); }

  var API = { parseVersion: parseVersion, cmpVersion: cmpVersion, fmtSize: fmtSize, fmtDate: fmtDate, pct: pct, initial: initial, reduce: reduce, view: view, autoOpen: autoOpen, startupDue: startupDue, hintVisible: hintVisible, CHECK_HOURS: CHECK_HOURS };

  /* ---------- Teil 2: Browser ---------- */
  if (doc && root.localStorage !== undefined) {
    var fake = root.__PMUpdateFake || null;   /* nur eine Testseite setzt das vor dem Laden; im Betrieb nie */
    var wv = fake || (root.chrome && root.chrome.webview) || null;
    var wp = /[?&]wp=1/.test(root.location.search);   /* die Hintergrund-Seite fragt nie */
    var S = initial(), info = null, seq = 800000, waits = {}, subs = [], autoDone = false;
    function $(id) { return doc.getElementById(id); }
    function el(tag, cls, text) { var n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
    function play(n) { try { if (root.Sfx) root.Sfx.play(n); } catch (e) { /* ignore */ } }
    function lang() { return root.I18n && root.I18n.lang === 'en' ? 'en' : 'de'; }

    /* ----- Bruecke ----- */
    if (wv && !wp) wv.addEventListener('message', function (e) {
      var m = e && e.data; if (!m || typeof m !== 'object') return;
      if (m.type === 'updateProgress') { Object.keys(waits).forEach(function (k) { waits[k].arm(); }); dispatch({ t: 'progress', p: m }); return; }
      if (m.id && waits[m.id]) { var w = waits[m.id]; delete waits[m.id]; w.done(m); }
    });
    /* ms: Zeit ohne Lebenszeichen (Antwort oder Fortschritt) bis zum Abbruch */
    function call(cmd, ms) {
      return new Promise(function (resolve) {
        if (!wv) { resolve({ ok: false, error: tr('Nur in der Desktop-App verfügbar.') }); return; }
        var id = ++seq, timer = 0;
        var w = { done: function (m) { clearTimeout(timer); resolve(m); }, arm: function () { clearTimeout(timer); if (ms) timer = setTimeout(function () { delete waits[id]; resolve({ ok: false, code: 'timeout', error: tr('Keine Antwort von der Desktop-App.') }); }, ms); } };
        waits[id] = w; w.arm();
        try { wv.postMessage({ id: id, cmd: cmd }); } catch (e) { clearTimeout(timer); delete waits[id]; resolve({ ok: false, error: tr('Senden an die Desktop-App fehlgeschlagen') }); }
      });
    }

    /* ----- Zustand ----- */
    function dispatch(ev) {
      var before = S.phase; S = reduce(S, ev);
      if (dlg && dlg.open) { if (S.phase !== before || ev.t === 'info' || ev.t === 'restoreAsk' || ev.t === 'restoreNo' || ev.t === 'noticeAck') render(); else patchProgress(); }
      renderHint();
      subs.slice().forEach(function (fn) { try { fn(); } catch (e) { /* ignore */ } });
    }
    function loadInfo() {
      return call('updateInfo', 15000).then(function (r) {
        if (!r.ok) return; info = r; dispatch({ t: 'info', info: r });
        if (autoOpen(r) && !autoDone) { autoDone = true; setTimeout(function () { open(); }, 1500); }
        startupCheck(r);
      });
    }
    /* Freigabe R6: Suche beim Start. Nur im Benachrichtigungs-Modus, nur mit Adresse, nur wenn in den Einstellungen nicht abgeschaltet und nur wenn die letzte
       Suche laenger als 24 Stunden her ist (die Exe prueft das noch einmal). Verzoegert nichts: erst nach ein paar Sekunden, im Hintergrund, Fehler bleiben still. */
    var startupDone = false;
    function startupOn() { try { return root.localStorage.getItem('peppermoth.update.startup') !== '0'; } catch (e) { return true; } }
    function startupCheck(r) {
      if (startupDone || !r || r.mode !== 'notify' || !r.available || !startupOn() || !startupDue(r.lastCheck, Date.now())) return;
      startupDone = true;
      setTimeout(function () {
        if (!startupOn()) return;
        call('updateStartupCheck', 30000).then(function (x) { if (x && x.ok && x.status === 'new') dispatch({ t: 'found', r: x }); });
      }, fake ? 300 : 6000);
    }
    function doPage() {
      call('updateOpenPage', 10000).then(function (r) { if (r && r.ok) { dispatch({ t: 'hintHide' }); play('pick'); } else play('error'); });
    }
    function doLater() {
      call('updateDismiss', 10000);
      dispatch({ t: 'dismiss', v: S.phase === 'new' ? S.version : null });
      close();
    }
    function doCheck() {
      dispatch({ t: 'check' });
      call('updateCheck', 45000).then(function (r) { dispatch(r.ok || r.error ? { t: 'checked', r: r } : { t: 'fail' }); if (!r.ok) play('error'); });
    }
    function doInstall() {
      dispatch({ t: 'install' });
      call('updateInstall', 90000).then(function (r) { dispatch({ t: 'installed', r: r }); play(r.ok ? 'export-done' : 'error'); });
    }
    function doCancel() { call('updateCancel', 10000); }
    function doRestart() {
      dispatch({ t: 'restart' });
      call('updateRestart', 20000).then(function (r) { if (!r.ok) { dispatch({ t: 'fail', error: r.error }); play('error'); } });
    }
    function doRestore() {
      dispatch({ t: 'restore' });
      call('updateRestore', 20000).then(function (r) { if (!r.ok) { dispatch({ t: 'fail', error: r.error }); play('error'); } });
    }

    /* ----- Dialog ----- */
    var dlg = null, back = null, refs = {};
    function statusText() {
      var s = S;
      if (s.off) return tr('Die Aktualisierung ist in dieser Fassung nicht eingerichtet.');
      switch (s.phase) {
        case 'idle':
          if (s.mode === 'notify') return tr('Peppermoth lädt nie selbst eine neue Fassung herunter. Es fragt nur beim Update-Server nach einer Meldung: auf Klick und, wenn in den Einstellungen nicht abgeschaltet, höchstens einmal am Tag beim Start. Es werden keine Daten über dich oder dein Projekt gesendet.');
          return tr('Peppermoth sucht nur, wenn du auf „Nach Updates suchen“ klickst. Dabei wird allein der Update-Server angefragt; es werden keine Daten über dich oder dein Projekt gesendet.');
        case 'checking': return tr('Suche nach Aktualisierungen …');
        case 'current': return tr('Peppermoth ist auf dem neuesten Stand.');
        case 'new':
          if (s.mode === 'notify') return s.page ? tr('Version {v} ist verfügbar. Peppermoth lädt sie nicht selbst herunter: Auf der Download-Seite holst du dir die neue Fassung.', { v: s.version }) : tr('Version {v} ist verfügbar. Peppermoth lädt sie nicht selbst herunter.', { v: s.version });
          return tr('Version {v} ist verfügbar.', { v: s.version });
        case 'downloading': return tr('Lade Version {v} herunter …', { v: s.version });
        case 'verifying': return s.prog && s.prog.phase === 'stage' ? tr('Entpacke und prüfe das Paket …') : tr('Prüfe die Prüfsumme des Pakets …');
        case 'ready': return tr('Version {v} ist bereit. Zum Einspielen startet Peppermoth neu. Einstellungen und Datenordner bleiben unberührt; speichere vorher dein Projekt.', { v: s.version });
        case 'restarting': return tr('Peppermoth startet neu …');
        case 'restoring': return tr('Stelle die vorige Version wieder her. Peppermoth startet neu …');
        case 'error': return s.error || tr('Das hat nicht geklappt.');
      }
      return '';
    }
    function btnText(id) {
      switch (id) {
        case 'check': return S.phase === 'current' || S.phase === 'error' ? tr('Erneut suchen') : tr('Nach Updates suchen');
        case 'install': return tr('Herunterladen und installieren');
        case 'page': return tr('Zur Download-Seite');
        case 'cancel': return tr('Abbrechen');
        case 'restart': return tr('Jetzt neu starten');
        case 'later': return tr('Später');
      }
      return tr('Schließen');
    }
    function progressLine() {
      var p = S.prog; if (!p) return '';
      if (p.phase === 'download') return tr('{done} von {total}', { done: fmtSize(p.done, lang()), total: fmtSize(p.total, lang()) }) + '  ·  ' + pct(p.done, p.total) + ' %';
      if (p.phase === 'stage' && p.total) return pct(p.done, p.total) + ' %';
      return '';
    }
    function patchProgress() {
      if (!refs.bar) return;
      var v = (S.prog && (S.prog.phase === 'download' || S.prog.phase === 'stage')) ? pct(S.prog.done, S.prog.total) : null;
      if (v == null) { refs.bar.removeAttribute('aria-valuenow'); refs.bar.dataset.ind = '1'; refs.bar.style.setProperty('--pf', '0'); }
      else { refs.bar.setAttribute('aria-valuenow', String(v)); delete refs.bar.dataset.ind; refs.bar.style.setProperty('--pf', String(v / 100)); }
      refs.barT.textContent = progressLine();
    }
    function kv(label, value, cls) {
      var d = el('div', 'pu-kv'); d.append(el('span', 'pu-k', label), el('span', 'pu-v' + (cls ? ' ' + cls : ''), value)); return d;
    }
    function render() {
      if (!dlg) return;
      var V = view(S), body = refs.body, foot = refs.foot, hadFocus = dlg.contains(doc.activeElement) ? doc.activeElement : null, focusId = hadFocus && hadFocus.dataset ? hadFocus.dataset.act : null;
      body.textContent = ''; foot.textContent = ''; refs.bar = null;
      if (S.notice && S.notice.text) { var nt = el('p', 'pu-notice' + (S.notice.kind === 'rolledback' || S.notice.kind === 'failed' ? ' pu-warn' : ''), S.notice.text); nt.setAttribute('role', 'status'); body.append(nt); }
      var vers = el('div', 'pu-vers');
      vers.append(kv(tr('Installiert'), S.current || '–'));
      if (V.showVersions && S.version) { var ar = el('span', 'pu-arrow'); ar.setAttribute('aria-hidden', 'true'); vers.append(ar, kv(tr('Neu'), S.version, 'pu-new')); vers.classList.add('pu-two'); }
      body.append(vers);
      var st = el('p', 'pu-status' + (S.phase === 'error' ? ' pu-err' : ''), statusText()); st.id = 'puStatus'; st.setAttribute('role', S.phase === 'error' ? 'alert' : 'status'); body.append(st);
      if (S.phase === 'new') {
        var meta = [];
        if (S.date) meta.push(tr('Veröffentlicht am {date}', { date: fmtDate(S.date, lang()) }));
        if (S.size) meta.push(tr('Größe: {size}', { size: fmtSize(S.size, lang()) }));
        if (meta.length) body.append(el('p', 'pu-meta', meta.join('  ·  ')));
        if (S.notes && S.notes.length) {
          body.append(el('h3', 'pu-h', tr('Was ist neu')));
          var ul = el('ul', 'pu-notes'); S.notes.forEach(function (n) { ul.append(el('li', '', String(n))); }); body.append(ul);
        }
      }
      if (S.phase === 'downloading' || S.phase === 'verifying') {
        var bar = el('div', 'pu-bar'); bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', '100'); bar.setAttribute('aria-labelledby', 'puStatus');
        bar.append(el('i', 'pu-fill')); var bt = el('p', 'pu-bart'); refs.bar = bar; refs.barT = bt; body.append(bar, bt); patchProgress();
      }
      if (V.showRestore) {
        var sec = el('section', 'pu-restore'); sec.append(el('h3', 'pu-h', tr('Vorige Version')));
        var row = el('div', 'pu-row'), lab = el('div', 'pu-lab');
        lab.append(el('span', 'pu-name', tr('Vorige Version wiederherstellen')), el('span', 'pu-desc', tr('Version {v} liegt noch bereit. Peppermoth startet dafür neu.', { v: S.previous })));
        var rb = el('button', 'btn pu-btn', tr('Wiederherstellen') + ' …'); rb.type = 'button'; rb.dataset.act = 'restoreAsk'; rb.hidden = S.ask; rb.onclick = function () { dispatch({ t: 'restoreAsk' }); };
        row.append(lab, rb); sec.append(row);
        if (S.ask) {
          var cf = el('div', 'pu-confirm'); cf.setAttribute('role', 'group'); cf.setAttribute('aria-label', tr('Rückfrage'));
          var q = el('p', 'pu-q', tr('Peppermoth startet neu und läuft danach mit Version {v}. Speichere vorher dein Projekt.', { v: S.previous }));
          var y = el('button', 'btn pu-btn pu-yes', tr('Wiederherstellen')); y.type = 'button'; y.dataset.act = 'restore'; y.onclick = doRestore;
          var n = el('button', 'btn pu-btn', tr('Abbrechen')); n.type = 'button'; n.dataset.act = 'restoreNo'; n.onclick = function () { dispatch({ t: 'restoreNo' }); };
          var cb = el('div', 'pu-cbtns'); cb.append(y, n); cf.append(q, cb); sec.append(cf);
        }
        body.append(sec);
      }
      V.buttons.forEach(function (b) {
        var x = el('button', 'btn pu-btn' + (b.primary ? ' primary' : ''), btnText(b.id)); x.type = 'button'; x.dataset.act = b.id;
        x.onclick = function () { ({ check: doCheck, install: doInstall, cancel: doCancel, restart: doRestart, later: S.mode === 'notify' ? doLater : close, close: close, page: doPage })[b.id](); };
        foot.append(x);
      });
      if (hadFocus) {   /* der Knopf mit Fokus wurde neu gezeichnet: Fokus zurueck, sonst auf den Hauptknopf */
        var ok = (focusId && dlg.querySelector('[data-act="' + focusId + '"]')) || foot.querySelector('.primary') || foot.querySelector('button') || dlg.querySelector('.pu-x');
        if (ok) { try { ok.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
      }
    }
    function build() {
      var d = el('dialog', 'pm-upd'); d.id = 'pmUpdate'; d.setAttribute('aria-labelledby', 'pmUpdTitle');
      var head = el('header', 'pu-headr'), t = el('h2', 'pu-title', tr('Aktualisierung')); t.id = 'pmUpdTitle';
      var x = el('button', 'pu-x', tr('Schließen')); x.type = 'button'; x.setAttribute('aria-label', tr('Aktualisierung schließen')); x.onclick = close;
      head.append(el('p', 'pu-eyebrow', 'Peppermoth'), t, x);
      refs.body = el('div', 'pu-body'); refs.foot = el('footer', 'pu-foot');
      d.append(head, refs.body, refs.foot);
      d.addEventListener('click', function (e) { if (e.target === d) close(); });
      d.addEventListener('close', function () {
        if (S.notice) { call('updateAck', 10000); dispatch({ t: 'noticeAck' }); }
        var tg = back && back.isConnected ? back : null; back = null;
        if (tg && tg.focus) { try { tg.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
        renderHint();
      });
      doc.body.append(d); return d;
    }
    function open() {
      if (!dlg) dlg = build();
      if (dlg.open) return dlg;
      back = doc.activeElement && doc.activeElement !== doc.body ? doc.activeElement : null;
      if (wv && !wp && !info) loadInfo();
      render(); renderHint();
      if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
      var b = refs.body; if (b) b.scrollTop = 0;
      var f = refs.foot.querySelector('.primary') || refs.foot.querySelector('button') || dlg.querySelector('.pu-x');
      if (f) { try { f.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
      return dlg;
    }
    function close() { if (dlg && dlg.open) dlg.close(); }

    /* ----- Hinweis (Freigabe R6): kleine Zeile am unteren Rand, kein Dialog, nimmt dem Eingabefeld nie den Fokus ----- */
    var hintEl = null;
    function renderHint() {
      var show = hintVisible(S) && !(dlg && dlg.open);
      if (!show) { if (hintEl) hintEl.hidden = true; return; }
      if (!hintEl) {
        hintEl = el('div', 'pm-updhint'); hintEl.id = 'pmUpdHint'; hintEl.setAttribute('role', 'status'); hintEl.setAttribute('aria-live', 'polite');
        doc.body.append(hintEl);
      }
      var h = S.hint, shownFor = hintEl.dataset.v;
      hintEl.hidden = false;
      if (shownFor === h.version + '|' + lang() + '|' + (h.page ? 1 : 0)) return;
      hintEl.dataset.v = h.version + '|' + lang() + '|' + (h.page ? 1 : 0);
      hintEl.textContent = '';
      var dot = el('span', 'uh-dot'); dot.setAttribute('aria-hidden', 'true');
      var tx = el('span', 'uh-text', tr('Neue Version {v} ist da', { v: h.version }));
      var btns = el('span', 'uh-btns');
      if (h.page) { var g = el('button', 'btn uh-btn primary', tr('Zur Download-Seite')); g.type = 'button'; g.dataset.act = 'page'; g.onclick = doPage; btns.append(g); }
      var l = el('button', 'btn uh-btn', tr('Später')); l.type = 'button'; l.dataset.act = 'later'; l.onclick = function () { call('updateDismiss', 10000); dispatch({ t: 'dismiss', v: h.version }); };
      btns.append(l);
      hintEl.append(dot, tx, btns);
    }

    API.available = function () { return !!(wv && !wp && info && info.available); };
    API.rights = function () { return info && info.rights ? String(info.rights) : ''; };   /* Freigabe R5: Urheberrechtszeile der Exe */
    API.version = function () { return info && info.version ? String(info.version) : ''; };
    API.open = open; API.close = close;
    API.mode = function () { return info && info.mode ? String(info.mode) : ''; };
    API.startupOn = startupOn;   /* Freigabe R6: Einstellung "Beim Start nach neuer Fassung suchen" (Standard an) */
    API.setStartup = function (on) { try { if (on) root.localStorage.removeItem('peppermoth.update.startup'); else root.localStorage.setItem('peppermoth.update.startup', '0'); } catch (e) { /* ignore */ } };
    API.startupAvailable = function () { return !!(wv && !wp && info && info.available && info.mode === 'notify'); };
    API.hint = function () { return hintVisible(S) ? S.hint : null; };
    API.on = function (fn) { if (typeof fn === 'function') subs.push(fn); };   /* Aenderung von available() / Zustand */
    API.state = function () { return S; };
    API.fake = !!fake;

    /* Start: nur Lokales fragen (kein Netz), dann Gesund-Signal an die Exe */
    if (wv && !wp) {
      loadInfo();
      if (!fake) {
        var tries = 0;
        (function healthy() {
          if (root.DotLab && root.DotLab.S) { call('updateHealthy', 8000).then(function (r) { if (r && r.ok) loadInfo(); }); return; }   /* danach noch einmal fragen: die Exe legt die Meldung "aktualisiert" jetzt an */
          if (++tries < 150) setTimeout(healthy, 300);
        })();
      }
    }
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.PMUpdate = API;
})(typeof window !== 'undefined' ? window : globalThis);
