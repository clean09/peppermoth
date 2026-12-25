'use strict';
/* Peppermoth Stufe 16 U - Tests der Aktualisierungs-Oberflaeche (update.js, rein): Versionsvergleich, Zustandslogik des Dialogs, Knopfwahl, Einbindung. Aufruf: node --test tests/update.test.js */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const U = require('../update.js');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('Versionen: Zerlegen und Vergleichen', () => {
  assert.deepStrictEqual(U.parseVersion('1.2.3'), [1, 2, 3, 0]);
  assert.deepStrictEqual(U.parseVersion('1.2'), [1, 2, 0, 0]);
  assert.deepStrictEqual(U.parseVersion('10.20.30.40'), [10, 20, 30, 40]);
  ['', '1', '1.2.3.4.5', '1.2.x', 'v1.2.3', '1.2.3-beta', ' 1.2.3', '1..2', '١.٢.٣', null, undefined, 5].forEach(v => assert.strictEqual(U.parseVersion(v), null, String(v)));
  assert.strictEqual(U.cmpVersion('1.2.3', '1.2.3'), 0);
  assert.strictEqual(U.cmpVersion('1.2', '1.2.0'), 0, 'fehlende Teile gelten als 0');
  assert.strictEqual(U.cmpVersion('1.2.3', '1.2.4'), -1);
  assert.strictEqual(U.cmpVersion('1.10.0', '1.9.9'), 1, 'numerisch, nicht als Text');
  assert.strictEqual(U.cmpVersion('2.0.0', '1.99.99'), 1);
  assert.strictEqual(U.cmpVersion('1.0.0.1', '1.0.0'), 1);
  assert.strictEqual(U.cmpVersion('x', '1.0.0'), null);
});

test('Groessen, Datum und Prozent', () => {
  assert.strictEqual(U.fmtSize(0, 'de'), '0 B');
  assert.strictEqual(U.fmtSize(1536, 'en'), '1.5 KB');
  assert.strictEqual(U.fmtSize(5 * 1024 * 1024 + 300000, 'de'), '5,3 MB');
  assert.strictEqual(U.fmtSize(-1, 'de'), '');
  assert.strictEqual(U.pct(50, 200), 25);
  assert.strictEqual(U.pct(300, 200), 100);
  assert.strictEqual(U.pct(1, 0), 0);
  assert.match(U.fmtDate('2026-11-21', 'de'), /21\. November 2026/);
  assert.match(U.fmtDate('2026-11-21', 'en'), /November 21, 2026/);
  assert.strictEqual(U.fmtDate('gestern', 'de'), '');
});

const run = (s, ...ev) => ev.reduce((a, e) => U.reduce(a, e), s);
const info = (o) => ({ t: 'info', info: Object.assign({ ok: true, version: '1.1.0', available: true, previous: null, notice: null, staged: null }, o) });
const NEW = { ok: true, status: 'new', version: '1.2.0', date: '2026-11-21', size: 2000000, notes: ['a', 'b'] };

test('Dialog: Normalweg suchen -> neu -> laden -> pruefen -> bereit -> Neustart', () => {
  let s = run(U.initial(), info({}));
  assert.strictEqual(s.phase, 'idle'); assert.strictEqual(s.current, '1.1.0'); assert.strictEqual(s.off, false);
  s = run(s, { t: 'check' }); assert.strictEqual(s.phase, 'checking');
  s = run(s, { t: 'checked', r: NEW }); assert.strictEqual(s.phase, 'new'); assert.strictEqual(s.version, '1.2.0'); assert.deepStrictEqual(s.notes, ['a', 'b']);
  s = run(s, { t: 'install' }); assert.strictEqual(s.phase, 'downloading'); assert.strictEqual(s.prog.total, 2000000);
  s = run(s, { t: 'progress', p: { phase: 'download', done: 1000000, total: 2000000 } }); assert.strictEqual(s.prog.done, 1000000);
  s = run(s, { t: 'progress', p: { phase: 'verify', done: 0, total: 0 } }); assert.strictEqual(s.phase, 'verifying'); assert.strictEqual(s.prog.phase, 'verify');
  s = run(s, { t: 'progress', p: { phase: 'stage', done: 5, total: 10 } }); assert.strictEqual(s.prog.phase, 'stage');
  s = run(s, { t: 'installed', r: { ok: true, version: '1.2.0' } }); assert.strictEqual(s.phase, 'ready');
  s = run(s, { t: 'restart' }); assert.strictEqual(s.phase, 'restarting');
  assert.deepStrictEqual(U.view(s).buttons, [], 'beim Neustart keine Knoepfe');
});

test('Dialog: aktuell, Fehler, Abbruch, ungueltige Uebergaenge', () => {
  let s = run(U.initial(), info({}), { t: 'check' }, { t: 'checked', r: { ok: true, status: 'current' } });
  assert.strictEqual(s.phase, 'current');
  s = run(s, { t: 'check' }, { t: 'checked', r: { ok: false, code: 'net', error: 'Keine Verbindung' } });
  assert.strictEqual(s.phase, 'error'); assert.strictEqual(s.error, 'Keine Verbindung');
  assert.strictEqual(run(s, { t: 'check' }).phase, 'checking', 'nach einem Fehler erneut suchen');
  s = run(U.initial(), info({}), { t: 'check' }, { t: 'checked', r: { ok: false, code: 'cancel' } }); assert.strictEqual(s.phase, 'idle');
  s = run(U.initial(), info({}), { t: 'check' }, { t: 'checked', r: NEW }, { t: 'install' }, { t: 'installed', r: { ok: false, code: 'cancel' } }); assert.strictEqual(s.phase, 'new', 'Abbruch des Downloads: zurueck zur Anzeige der neuen Version');
  s = run(U.initial(), info({}), { t: 'check' }, { t: 'checked', r: NEW }, { t: 'install' }, { t: 'installed', r: { ok: false, code: 'hash', error: 'Pruefsumme falsch' } });
  assert.strictEqual(s.phase, 'error'); assert.strictEqual(s.error, 'Pruefsumme falsch'); assert.strictEqual(s.prog, null);
  // Installieren ohne vorheriges Finden, Neustart ohne Vorbereitung, Fortschritt ohne Vorgang: nichts passiert
  assert.strictEqual(run(U.initial(), { t: 'install' }).phase, 'idle');
  assert.strictEqual(run(U.initial(), { t: 'restart' }).phase, 'idle');
  assert.strictEqual(run(U.initial(), { t: 'progress', p: { phase: 'download', done: 1, total: 2 } }).phase, 'idle');
  assert.strictEqual(run(U.initial(), { t: 'checked', r: NEW }).phase, 'idle', 'ein verspaetetes Ergebnis ohne Suche zaehlt nicht');
  assert.strictEqual(run(U.initial(), { t: 'fail', error: 'x' }).error, 'x');
  assert.ok(run(U.initial(), { t: 'fail' }).error, 'Standardtext bei fehlender Meldung');
});

test('Dialog: nach Neuladen steht ein vorbereiteter Stand wieder bereit', () => {
  const s = run(U.initial(), info({ staged: '1.2.0' }));
  assert.strictEqual(s.phase, 'ready'); assert.strictEqual(s.version, '1.2.0');
});

test('Dialog: Vorige Version nur mit vorhandener Sicherung, nur ausserhalb von Vorgaengen', () => {
  assert.strictEqual(U.view(run(U.initial(), info({}))).showRestore, false);
  let s = run(U.initial(), info({ previous: '1.0.0' }));
  assert.strictEqual(U.view(s).showRestore, true);
  assert.strictEqual(run(s, { t: 'restore' }).phase, 'idle', 'ohne vorherige Rueckfrage wird nichts wiederhergestellt');
  s = run(s, { t: 'restoreAsk' }); assert.strictEqual(s.ask, true);
  assert.strictEqual(run(s, { t: 'restoreNo' }).ask, false);
  const r = run(s, { t: 'restore' }); assert.strictEqual(r.phase, 'restoring'); assert.strictEqual(r.ask, false);
  s = run(U.initial(), info({ previous: '1.0.0' }), { t: 'check' });
  assert.strictEqual(U.view(s).showRestore, false, 'waehrend der Suche nicht');
  assert.strictEqual(run(s, { t: 'restoreAsk' }).ask, false);
  assert.strictEqual(U.view(run(U.initial(), info({ previous: '1.0.0', available: false }))).showRestore, false, 'ohne Update-Adresse kein Dialoginhalt');
});

test('Knopfwahl je Zustand', () => {
  const ids = s => U.view(s).buttons.map(b => b.id), prim = s => (U.view(s).buttons.find(b => b.primary) || {}).id;
  let s = run(U.initial(), info({}));
  assert.deepStrictEqual(ids(s), ['check', 'close']); assert.strictEqual(prim(s), 'check');
  assert.deepStrictEqual(ids(run(s, { t: 'check' })), ['cancel']);
  s = run(s, { t: 'check' }, { t: 'checked', r: NEW });
  assert.deepStrictEqual(ids(s), ['install', 'later']); assert.strictEqual(prim(s), 'install'); assert.strictEqual(U.view(s).showVersions, true);
  assert.deepStrictEqual(ids(run(s, { t: 'install' })), ['cancel']);
  s = run(s, { t: 'install' }, { t: 'installed', r: { ok: true, version: '1.2.0' } });
  assert.deepStrictEqual(ids(s), ['restart', 'later']); assert.strictEqual(prim(s), 'restart');
  assert.deepStrictEqual(ids(run(U.initial(), info({ available: false }))), ['close'], 'ohne Adresse nur Schliessen');
  assert.strictEqual(prim(run(U.initial(), info({}), { t: 'check' }, { t: 'checked', r: { ok: true, status: 'current' } })), 'close');
});

test('Meldung der Exe nach einer Uebergabe oeffnet den Dialog von selbst', () => {
  assert.strictEqual(U.autoOpen({ ok: true, notice: { kind: 'rolledback', text: 'x' } }), true);
  assert.strictEqual(U.autoOpen({ ok: true, notice: null }), false);
  assert.strictEqual(U.autoOpen(null), false);
  const s = run(U.initial(), info({ notice: { kind: 'updated', text: 'ok' } }));
  assert.strictEqual(s.notice.text, 'ok'); assert.strictEqual(run(s, { t: 'noticeAck' }).notice, null);
});

test('Einbindung und Vertrag', () => {
  const src = read('update.js');
  assert.match(src, /root\.PMUpdate = API/);
  ['available', 'version', 'open'].forEach(k => assert.match(src, new RegExp('API\\.' + k + ' = ')));
  assert.ok(!/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|https?:\/\//.test(src.replace(/\/\*[\s\S]*?\*\//g, '')), 'die Seite selbst spricht nie mit dem Netz');
  assert.match(src, /root\.__PMUpdateFake/);
  assert.match(src, /updateHealthy/);
  const html = read('index.html');
  assert.ok(html.indexOf('update.css') > 0 && html.indexOf('update.js') > html.indexOf('lang/en-g7.js'));
  assert.ok(read('desktop/DotLab.csproj').includes('..\\update.js') && read('desktop/DotLab.csproj').includes('..\\update.css'));
});

test('Alle Texte haben eine englische Fassung', () => {
  const en = require('../lang/en-g7.js'), base = Object.assign({}, require('../lang/en.js'), require('../lang/en-g2.js'), en);
  const src = read('update.js'), keys = new Set();
  const re = /\btr\(\s*'((?:[^'\\]|\\.)*)'/g; let m;
  while ((m = re.exec(src))) keys.add(m[1].replace(/\\'/g, "'"));
  assert.ok(keys.size > 25);
  keys.forEach(k => assert.ok(Object.prototype.hasOwnProperty.call(base, k) && base[k] && base[k] !== k, 'fehlt: ' + k));
  Object.keys(en).forEach(k => { const vars = s => (s.match(/\{[a-z]+\}/g) || []).sort().join(); assert.strictEqual(vars(k), vars(en[k]), 'Platzhalter: ' + k); });
});
