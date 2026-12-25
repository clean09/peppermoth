/* Peppermoth - Stufe 13 E: Uebersicht. Reine Darstellung, keine Funktion geht verloren, es wandert nur etwas:
   1. Kopf: "Mehr" (Zufall, Sperren, Varianten, Hell/Dunkel) klappt als Menue auf; die Knoepfe selbst bleiben unveraendert (Ids, Handler, Kuerzel R und G).
   2. Seitenleiste: je Gruppe bleiben die ersten vier Regler sichtbar, der Rest steht hinter "Weitere Regler". Der Zustand je Gruppe wird gemerkt.
   3. Kartenkoepfe: der Untertitel steht als Hinweistext (title) statt als zweite Zeile.
   Aufbau des Faltens ist idempotent (foldBody), so kann der Kartenstapel sich beliebig neu aufbauen. */
(function () {
  'use strict';
  /* i18n-done */
  function tr(s, v) { return window.I18n ? window.I18n.t(s, v) : s; }
  var KEEP = 4, MIN_ROWS = 6, LS = 'peppermoth.mehr';
  var doc = document;
  function lsGet() { try { return JSON.parse(localStorage.getItem(LS) || '{}') || {}; } catch (e) { return {}; } }
  function lsSet(o) { try { localStorage.setItem(LS, JSON.stringify(o)); } catch (e) { /* ignore */ } }

  /* ---------- 1. Mehr-Menue im Kopf ---------- */
  function initMore() {
    var btn = doc.getElementById('btnMore'), pop = doc.getElementById('moreMenu');
    if (!btn || !pop) return;
    var wrap = btn.closest('.morewrap');
    function open() { pop.hidden = false; btn.setAttribute('aria-expanded', 'true'); }
    function close(back) { if (pop.hidden) return; pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); if (back) btn.focus(); }
    function items() { return Array.prototype.slice.call(pop.querySelectorAll('.btn')).filter(function (b) { return !b.disabled && b.offsetParent !== null && !b.closest('.rnd-pop'); }); }
    btn.addEventListener('click', function () { if (pop.hidden) { open(); var f = items()[0]; if (f && doc.activeElement === btn && window.__moreKbd) f.focus(); } else close(false); });
    btn.addEventListener('keydown', function (e) { if (e.key === 'ArrowDown') { e.preventDefault(); if (pop.hidden) open(); var f = items()[0]; if (f) f.focus(); } });
    pop.addEventListener('keydown', function (e) {
      var inLock = e.target.closest && e.target.closest('.rnd-pop');
      if (inLock) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); var it = items(), i = it.indexOf(doc.activeElement); it[(i + (e.key === 'ArrowDown' ? 1 : -1) + it.length) % it.length].focus(); }
    });
    /* Esc schliesst das Menue wie das Datei-Menue, auch nach dem Oeffnen mit der Maus (Fokus liegt dann noch auf dem Knopf); Fokus zurueck auf "Mehr".
       Ist das Sperren-Popover offen, schliesst Esc zuerst das; liegt das Varianten-Fenster offen, bekommt es den Esc ebenfalls. */
    doc.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || pop.hidden) return;
      var lock = doc.getElementById('rndMenu'); if (lock && !lock.hidden) return;
      var vg = doc.getElementById('vargrid');
      e.preventDefault(); if (!vg || vg.hidden) e.stopPropagation();
      close(true);
    }, true);
    /* Zufall, Varianten, Thema: Menue danach zu; Sperren oeffnet sein eigenes Popover und braucht das Menue offen */
    ['btnRandom', 'btnVar', 'btnTheme', 'btnHelp', 'btnSettings'].forEach(function (id) { var b = doc.getElementById(id); if (b) b.addEventListener('click', function () { close(false); }); });
    doc.addEventListener('pointerdown', function (e) { if (!pop.hidden && !e.target.closest('.morewrap, .rnd-pop')) close(false); }, true);
    wrap.addEventListener('focusout', function (e) { if (pop.hidden) return; var n = e.relatedTarget; if (n && !n.closest('.morewrap, .rnd-pop')) close(false); });
    window.addEventListener('blur', function () { close(false); });
    doc.addEventListener('keydown', function () { window.__moreKbd = true; }, true);
    doc.addEventListener('pointerdown', function () { window.__moreKbd = false; }, true);
  }

  /* ---------- 1b. Werkzeugleiste: Mehr ---------- */
  function initTools() {
    var btn = doc.getElementById('btnToolsMore'), pop = doc.getElementById('tbPop');
    if (!btn || !pop) return;
    function place() { var r = btn.getBoundingClientRect(), w = Math.min(232, innerWidth - 16); pop.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px'; pop.style.bottom = Math.max(8, innerHeight - r.top + 8) + 'px'; pop.style.position = '';
      var q = pop.getBoundingClientRect(); if (Math.abs(q.bottom - (r.top - 8)) > 6) { pop.style.position = 'absolute'; pop.style.left = '0'; pop.style.bottom = 'calc(100% + 8px)'; } }   /* in einem verschobenen Fenster (Labor-Vorschau) zaehlt fixed nicht: dann relativ zum Knopf */
    function open() { pop.hidden = false; btn.setAttribute('aria-expanded', 'true'); place(); }
    function close(back) { if (pop.hidden) return; pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); if (back) btn.focus(); }
    window.addEventListener('resize', function () { if (!pop.hidden) place(); });
    function items() { return Array.prototype.slice.call(pop.querySelectorAll('.tb')).filter(function (b) { return !b.disabled && b.offsetParent !== null; }); }
    pop.querySelectorAll('.tb').forEach(function (b) { var m = /\(([^)]{1,3})\)\s*$/.exec(b.title || ''); if (m) b.setAttribute('data-key', m[1]); b.addEventListener('click', function () { close(false); }); });
    btn.addEventListener('click', function () { if (pop.hidden) open(); else close(false); });
    btn.addEventListener('keydown', function (e) { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); if (pop.hidden) open(); var it = items(); if (it.length) it[e.key === 'ArrowUp' ? it.length - 1 : 0].focus(); } });
    pop.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); var it = items(), i = it.indexOf(doc.activeElement); it[(i + (e.key === 'ArrowDown' ? 1 : -1) + it.length) % it.length].focus(); }
    });
    /* Esc auch bei Mausoeffnung (Fokus noch auf dem Knopf oder im Bild) */
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !pop.hidden) { e.preventDefault(); e.stopPropagation(); close(true); } }, true);
    doc.addEventListener('pointerdown', function (e) { if (!pop.hidden && !e.target.closest('.tb-more')) close(false); }, true);
    btn.closest('.tb-more').addEventListener('focusout', function (e) { var n = e.relatedTarget; if (!pop.hidden && n && !n.closest('.tb-more')) close(false); });
    /* ein aktives Werkzeug hinter Mehr bleibt sichtbar: der Knopf wird dann wie ein aktives Werkzeug gezeichnet */
    function sync() { var on = !!pop.querySelector('.tb[data-tool][aria-pressed="true"]'); btn.classList.toggle('has-active', on); }
    new MutationObserver(sync).observe(pop, { attributes: true, subtree: true, attributeFilter: ['aria-pressed'] });
    sync();
  }

  /* ---------- 2. Mehr je Gruppe ---------- */
  function keyOf(gb) {
    var card = gb.closest('.scard'), g = gb.closest('.grp'), c = card ? card.querySelector('.sc-name') : null, t = g ? g.querySelector('.grp-h span') : null;
    return (c ? c.textContent.trim() : '-') + '|' + (t ? t.textContent.trim() : '-');
  }
  function unfold(gb) {
    var mb = gb.querySelector(':scope > .more-body'), tg = gb.querySelector(':scope > .more-t');
    if (mb) { while (mb.firstChild) gb.insertBefore(mb.firstChild, mb); mb.remove(); }
    if (tg) tg.remove();
    gb.removeAttribute('data-fold');
  }
  function foldBody(gb) {
    var kids = Array.prototype.filter.call(gb.children, function (c) { return !c.classList.contains('more-t') && !c.classList.contains('more-body'); });
    var all = Array.prototype.slice.call(gb.querySelectorAll(':scope > .more-body > *')).concat(kids);
    var sig = all.length + ':' + all.filter(function (c) { return c.classList.contains('row'); }).length;
    if (gb.getAttribute('data-fold') === sig) return;
    unfold(gb);
    var rows = Array.prototype.filter.call(gb.children, function (c) { return c.classList.contains('row') && !c.hidden; });
    if (rows.length < MIN_ROWS) return;
    var cut = rows[KEEP - 1], rest = [], n = cut.nextElementSibling;
    while (n) { rest.push(n); n = n.nextElementSibling; }
    var hidden = rest.filter(function (c) { return c.classList.contains('row') && !c.hidden; }).length;
    if (hidden < 2) return;
    var key = keyOf(gb), st = lsGet(), open = !!st[key];
    var body = doc.createElement('div'); body.className = 'more-body';
    var tg = doc.createElement('button'); tg.type = 'button'; tg.className = 'more-t';
    var id = 'more' + Math.random().toString(36).slice(2, 8); body.id = id; tg.setAttribute('aria-controls', id);
    var lab = doc.createElement('span'); lab.textContent = tr('Weitere Regler'); var em = doc.createElement('em'); em.textContent = '(' + hidden + ')';
    tg.append(lab, em);
    function set(o) { tg.setAttribute('aria-expanded', String(o)); body.hidden = !o; lab.textContent = o ? tr('Weniger Regler') : tr('Weitere Regler'); }
    set(open);
    tg.addEventListener('click', function () { var o = body.hidden; set(o); var s = lsGet(); if (o) s[key] = 1; else delete s[key]; lsSet(s); });
    rest.forEach(function (c) { body.append(c); });
    gb.append(tg, body);
    gb.setAttribute('data-fold', all.length + ':' + all.filter(function (c) { return c.classList.contains('row'); }).length);
  }
  var busy = false, queued = false;
  function foldAll() {
    queued = false; var root = doc.getElementById('panels'); if (!root) return;
    busy = true;
    try { root.querySelectorAll('.grp-b').forEach(foldBody); root.querySelectorAll('.sc-t').forEach(hintTitle); root.querySelectorAll('.tile').forEach(tileTitle); } finally { busy = false; }
  }
  function schedule() { if (queued) return; queued = true; requestAnimationFrame(foldAll); }

  /* ---------- 3. Untertitel als Hinweistext ---------- */
  function hintTitle(t) {
    var h = t.querySelector('.sc-hint'); if (!h) return;
    var s = h.textContent.trim(); if (s && t.getAttribute('data-hint') !== s) { t.setAttribute('data-hint', s); t.title = s; }
  }

  function tileTitle(t) {
    var sm = t.querySelector('small'); if (!sm || t.getAttribute('data-hint')) return;
    var s = sm.textContent.trim(); if (s) { t.setAttribute('data-hint', s); if (!t.title) t.title = s; }
  }

  function initFold() {
    var root = doc.getElementById('panels'); if (!root) return;
    var mo = new MutationObserver(function (list) {
      if (busy) return;
      for (var i = 0; i < list.length; i++) {
        var add = list[i].addedNodes;
        for (var j = 0; j < add.length; j++) {
          var n = add[j]; if (n.nodeType !== 1 || n.classList.contains('more-t') || n.classList.contains('more-body')) continue;
          var p = n.parentElement;
          if (n.matches('.grp, .panel, .scard, .stack, .grp-b') || (p && p.matches('.grp-b')) || n.querySelector('.grp-b')) { schedule(); return; }
        }
      }
    });
    mo.observe(root, { childList: true, subtree: true });
    schedule();
  }

  function init() { initMore(); initTools(); initFold(); }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
  window.DotCalm = { fold: foldAll, foldBody: foldBody, unfold: unfold };
})();
