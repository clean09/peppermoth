'use strict';
/* Peppermoth Freigabe R6 - Tests "nur benachrichtigen": Manifest mit und ohne Download-Seite, http-Seite wird verworfen, 24-Stunden-Sperre, "Spaeter" merkt die Version,
   Standardmodus der Exe. Die gleichen Pruefungen in C# laufen ueber die Exe (_test/freigabe/R6/selftest6.js). Aufruf: node --test tests/update-notify.test.js */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const U = require('../update.js'), pack = require('../tools/update-pack.js'), sign = require('../tools/update-sign.js');
const root = path.join(__dirname, '..'), tool = path.join(root, 'tools', 'update-pack.js');

test('Manifest ohne Paket: nur Version, Seite und Notizen, signiert', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-n-test-'));
  try {
    const k = sign.genKey(), kf = path.join(tmp, 'k.pem'); fs.writeFileSync(kf, k.privatePem);
    const r = JSON.parse(cp.execFileSync(process.execPath, [tool, '--notify', '--version', '1.2.0', '--out', tmp, '--date', '2026-11-21', '--page', 'https://example.org/peppermoth', '--notes-de', 'Eins', '--notes-en', 'One', '--key', kf], { encoding: 'utf8' }));
    assert.strictEqual(r.signed, true); assert.strictEqual(r.page, 'https://example.org/peppermoth');
    const text = fs.readFileSync(path.join(tmp, 'manifest.json')), m = JSON.parse(text);
    assert.strictEqual(m.version, '1.2.0'); assert.strictEqual(m.page, 'https://example.org/peppermoth'); assert.strictEqual(m.package, undefined, 'kein Paket');
    assert.strictEqual(sign.verify(text, fs.readFileSync(path.join(tmp, 'manifest.json.sig'), 'utf8'), k.publicB64), true);
    assert.deepStrictEqual(fs.readdirSync(tmp).sort(), ['k.pem', 'manifest.json', 'manifest.json.sig'], 'zwei Dateien zum Hochladen, kein Zip');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('Manifest ohne Seite: Feld fehlt', () => {
  const t = JSON.parse(pack.manifestText({ version: '1.2.0', date: '2026-11-21' }));
  assert.ok(!('page' in t)); assert.ok(!('package' in t));
});

test('Seite: nur https; http, Zugangsdaten, andere Schemas und Unsinn werden verworfen', () => {
  assert.strictEqual(pack.validPage('https://example.org/peppermoth'), 'https://example.org/peppermoth');
  ['http://example.org/x', 'ftp://example.org', 'javascript:alert(1)', 'file:///c:/x', 'https://user:pw@example.org/', 'https://', '', 'nicht-url', null, undefined, 5, 'https://example.org/' + 'a'.repeat(2100)]
    .forEach(v => assert.strictEqual(pack.validPage(v), null, String(v).slice(0, 40)));
  // Befehlszeile bricht bei einer http-Seite ab
  assert.throws(() => cp.execFileSync(process.execPath, [tool, '--notify', '--version', '1.2.0', '--out', os.tmpdir() + '/pm-n-nie', '--page', 'http://example.org/'], { stdio: 'pipe' }), /Command failed/);
});

test('24-Stunden-Sperre', () => {
  const now = Date.parse('2026-11-21T12:00:00Z'), h = n => new Date(now - n * 3600000).toISOString();
  assert.strictEqual(U.startupDue(null, now), true, 'noch nie gesucht');
  assert.strictEqual(U.startupDue(h(1), now), false, 'vor einer Stunde');
  assert.strictEqual(U.startupDue(h(23.9), now), false);
  assert.strictEqual(U.startupDue(h(24), now), true, 'genau 24 Stunden');
  assert.strictEqual(U.startupDue(h(100), now), true);
  assert.strictEqual(U.startupDue('kaputt', now), true, 'unlesbar gilt als faellig');
  assert.strictEqual(U.startupDue(new Date(now + 3 * 3600000).toISOString(), now), true, 'Zeitpunkt in der Zukunft (Uhr verstellt) sperrt nicht dauerhaft');
  assert.strictEqual(U.startupDue(new Date(now + 60000).toISOString(), now), false, 'kleine Uhrabweichung');
  assert.strictEqual(U.CHECK_HOURS, 24);
});

const run = (s, ...ev) => ev.reduce((a, e) => U.reduce(a, e), s);
const info = (o) => ({ t: 'info', info: Object.assign({ ok: true, version: '1.1.0', available: true, previous: null, notice: null, staged: null, mode: 'notify', dismissed: null }, o) });
const FOUND = v => ({ t: 'found', r: { ok: true, status: 'new', version: v, date: '2026-11-21', page: true, pageHost: 'example.org', dismissed: false } });

test('Hinweis: neuere Fassung erscheint, aeltere/gleiche und Fehler nicht', () => {
  let s = run(U.initial(), info({}), FOUND('1.2.0'));
  assert.strictEqual(U.hintVisible(s), true); assert.strictEqual(s.hint.version, '1.2.0'); assert.strictEqual(s.hint.page, true);
  assert.strictEqual(U.hintVisible(run(U.initial(), info({}), { t: 'found', r: { ok: false, silent: true } })), false);
  assert.strictEqual(U.hintVisible(run(U.initial(), info({}), { t: 'found', r: { ok: true, status: 'current' } })), false);
  assert.strictEqual(U.hintVisible(run(U.initial(), info({}), { t: 'found', r: { ok: true, status: 'new', version: '1.2.0', dismissed: true } })), false, 'die Exe meldet: weggelegt');
});

test('"Spaeter" merkt die Version bis eine noch neuere erscheint', () => {
  let s = run(U.initial(), info({}), FOUND('1.2.0'), { t: 'dismiss', v: '1.2.0' });
  assert.strictEqual(U.hintVisible(s), false); assert.strictEqual(s.dismissed, '1.2.0');
  assert.strictEqual(U.hintVisible(run(s, FOUND('1.2.0'))), false, 'dieselbe Version nicht erneut');
  assert.strictEqual(U.hintVisible(run(s, FOUND('1.1.5'))), false, 'aeltere nicht');
  assert.strictEqual(U.hintVisible(run(s, FOUND('1.2.1'))), true, 'eine noch neuere schon');
  // gemerkter Stand kommt mit updateInfo aus dem Datenordner (Neustart)
  const s2 = run(U.initial(), info({ dismissed: '1.3.0' }), FOUND('1.3.0'));
  assert.strictEqual(U.hintVisible(s2), false); assert.strictEqual(U.hintVisible(run(s2, FOUND('1.3.1'))), true);
  // Spaeter mit kleinerer Version senkt die Marke nie
  assert.strictEqual(run(s, { t: 'dismiss', v: '1.1.9' }).dismissed, '1.2.0');
});

test('Benachrichtigungs-Modus: kein Laden, Knopf "Zur Download-Seite", ohne Seite nur Schliessen, keine Vorige Version', () => {
  const ids = s => U.view(s).buttons.map(b => b.id), NEW = { ok: true, status: 'new', version: '1.2.0', size: 0, page: true, pageHost: 'example.org', notes: [] };
  let s = run(U.initial(), info({ previous: '1.0.0' }), { t: 'check' }, { t: 'checked', r: NEW });
  assert.strictEqual(s.phase, 'new'); assert.deepStrictEqual(ids(s), ['page', 'later']); assert.strictEqual(U.view(s).buttons[0].primary, true);
  assert.strictEqual(run(s, { t: 'install' }).phase, 'new', 'kein Laden im Benachrichtigungs-Modus');
  assert.strictEqual(U.view(s).showRestore, false);
  s = run(U.initial(), info({}), { t: 'check' }, { t: 'checked', r: Object.assign({}, NEW, { page: false }) });
  assert.deepStrictEqual(ids(s), ['close', 'later']);
  // Staged-Stand eines frueheren Installationswegs taucht im Benachrichtigungs-Modus nicht auf
  assert.strictEqual(run(U.initial(), info({ staged: '1.2.0' })).phase, 'idle');
  // Installationsweg (aeltere Exe, ohne mode) unveraendert
  const old = run(U.initial(), { t: 'info', info: { ok: true, version: '1.1.0', available: true } }, { t: 'check' }, { t: 'checked', r: NEW });
  assert.deepStrictEqual(ids(old), ['install', 'later']);
});

test('Die Seite selbst kennt keine Adresse und startet keinen Download', () => {
  const src = fs.readFileSync(path.join(root, 'update.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/https?:\/\//.test(src)); assert.ok(!/\bfetch\s*\(|XMLHttpRequest|window\.open|location\.href\s*=/.test(src));
  assert.match(src, /call\('updateOpenPage'/); assert.match(src, /call\('updateStartupCheck'/);
});

test('Exe: Standard ist "nur benachrichtigen", Adresse leer, Seite nur https', () => {
  const cs = fs.readFileSync(path.join(root, 'desktop', 'Updater.cs'), 'utf8');
  assert.match(cs, /DefaultMode = UpdateMode\.Notify;/);
  if (!process.env.PEPPERMOTH_FERTIG) assert.match(cs, /public const string DefaultUrl = "";/);   // Fertigstellen.cmd darf die Adresse eintragen (R7)
  assert.match(cs, /IntervalHours = 24;/);
  assert.match(cs, /case "updateInstall":[\s\S]{0,400}Updater\.Notify/, 'updateInstall wird im Benachrichtigungs-Modus abgelehnt');
});
