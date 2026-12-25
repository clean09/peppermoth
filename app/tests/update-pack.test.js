'use strict';
/* Peppermoth Stufe 16 U - Tests der Werkzeuge: Signatur (gut/schlecht), Manifest, Zip-Schreiber, Pruefsumme. Aufruf: node --test tests/update-pack.test.js
   Die gleichen Pruefungen in C# (Updater.cs) laufen ueber die Exe: _test/stufe16/U/selftest.js. */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const sign = require('../tools/update-sign.js'), pack = require('../tools/update-pack.js');

/* kleiner Zip-Leser: prueft Aufbau, Namen, Groessen und CRC jedes Eintrags */
function readZip(buf) {
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06])); assert.ok(eocd >= 0, 'Ende-Kennung');
  const n = buf.readUInt16LE(eocd + 10); let p = buf.readUInt32LE(eocd + 16); const out = [];
  for (let i = 0; i < n; i++) {
    assert.strictEqual(buf.readUInt32LE(p), 0x02014b50);
    const method = buf.readUInt16LE(p + 10), crc = buf.readUInt32LE(p + 16), csz = buf.readUInt32LE(p + 20), usz = buf.readUInt32LE(p + 24);
    const nl = buf.readUInt16LE(p + 28), off = buf.readUInt32LE(p + 42), name = buf.toString('utf8', p + 46, p + 46 + nl);
    const lnl = buf.readUInt16LE(off + 26), lel = buf.readUInt16LE(off + 28), start = off + 30 + lnl + lel;
    const raw = buf.subarray(start, start + csz), data = method === 8 ? zlib.inflateRawSync(raw) : raw;
    assert.strictEqual(data.length, usz, name); assert.strictEqual(zlib.crc32(data), crc, 'CRC ' + name);
    out.push({ name, data }); p += 46 + nl;
  }
  return out;
}

test('Schluesselpaar, Signatur gueltig', () => {
  const k = sign.genKey(), data = Buffer.from('{"version":"1.2.0"}\n');
  const sig = sign.sign(data, k.privatePem);
  assert.strictEqual(Buffer.from(sig, 'base64').length, 64, 'P1363: r||s = 64 Bytes');
  assert.strictEqual(sign.verify(data, sig, k.publicB64), true);
  assert.strictEqual(sign.verify(data, sig + '\n', k.publicB64), true, 'Zeilenende in der .sig-Datei stoert nicht');
});

test('Signatur ungueltig: veraenderte Daten, fremder Schluessel, kaputte Signatur', () => {
  const k = sign.genKey(), other = sign.genKey(), data = Buffer.from('{"version":"1.2.0"}\n'), sig = sign.sign(data, k.privatePem);
  assert.strictEqual(sign.verify(Buffer.from('{"version":"9.9.9"}\n'), sig, k.publicB64), false, 'Manifest veraendert');
  assert.strictEqual(sign.verify(Buffer.concat([data, Buffer.from(' ')]), sig, k.publicB64), false, 'ein Byte mehr');
  assert.strictEqual(sign.verify(data, sig, other.publicB64), false, 'fremder Schluessel');
  assert.strictEqual(sign.verify(data, sign.sign(data, other.privatePem), k.publicB64), false, 'mit fremdem Schluessel signiert');
  const bad = Buffer.from(sig, 'base64'); bad[10] ^= 1;
  assert.strictEqual(sign.verify(data, bad.toString('base64'), k.publicB64), false, 'ein Bit gekippt');
  assert.strictEqual(sign.verify(data, 'AAAA', k.publicB64), false, 'zu kurz');
  assert.strictEqual(sign.verify(data, '', k.publicB64), false);
  assert.strictEqual(sign.verify(data, sig, 'kein-schluessel'), false, 'kaputter Schluessel wirft nicht');
  const rsa = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  assert.strictEqual(sign.verify(data, sig, rsa.publicKey.export({ type: 'spki', format: 'der' }).toString('base64')), false, 'RSA-Schluessel ist kein P-256');
});

test('Zip-Schreiber: Eintraege, Umlaute, Unterordner, leere Datei, grosse und unkomprimierbare Daten', () => {
  const rnd = crypto.randomBytes(5000), txt = Buffer.from('abc'.repeat(10000));
  const zip = pack.buildZip([{ name: 'Peppermoth.exe', data: rnd }, { name: 'web/index.html', data: txt }, { name: 'web/lang/übung ß.js', data: Buffer.from('x') }, { name: 'leer.txt', data: Buffer.alloc(0) }]);
  const e = readZip(zip);
  assert.deepStrictEqual(e.map(x => x.name), ['Peppermoth.exe', 'web/index.html', 'web/lang/übung ß.js', 'leer.txt']);
  assert.ok(e[0].data.equals(rnd)); assert.ok(e[1].data.equals(txt)); assert.strictEqual(e[3].data.length, 0);
  assert.ok(zip.length < rnd.length + 1000 + 200, 'Text wird komprimiert');
});

test('Manifest: Aufbau, Pruefsumme und Groesse stimmen mit dem Paket ueberein (Werkzeug ueber die Kommandozeile)', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-u-test-')), cp = require('child_process');
  try {
    const build = path.join(tmp, 'build'); fs.mkdirSync(path.join(build, 'web', '_media'), { recursive: true });
    fs.writeFileSync(path.join(build, 'Peppermoth.exe'), 'MZ-fake'); fs.writeFileSync(path.join(build, 'web', 'index.html'), '<html>'); fs.writeFileSync(path.join(build, 'DotLab.pdb'), 'pdb'); fs.writeFileSync(path.join(build, 'web', '_media', 'x.mp4'), 'cache');
    const k = sign.genKey(), kf = path.join(tmp, 'k.pem'); fs.writeFileSync(kf, k.privatePem);
    const out = path.join(tmp, 'out');
    const r = JSON.parse(cp.execFileSync(process.execPath, [path.join(__dirname, '..', 'tools', 'update-pack.js'), '--build', build, '--version', '1.2.0', '--out', out, '--date', '2026-11-21', '--min', '1.0.0',
      '--notes-de', 'Eins|Zwei', '--notes-en', 'One|Two', '--key', kf], { encoding: 'utf8' }));
    const man = JSON.parse(fs.readFileSync(path.join(out, 'manifest.json'), 'utf8')), zip = fs.readFileSync(path.join(out, 'peppermoth-1.2.0.zip'));
    assert.strictEqual(man.schema, 1); assert.strictEqual(man.version, '1.2.0'); assert.strictEqual(man.date, '2026-11-21'); assert.strictEqual(man.minVersion, '1.0.0');
    assert.strictEqual(man.package.url, 'peppermoth-1.2.0.zip', 'relative Adresse');
    assert.strictEqual(man.package.size, zip.length); assert.strictEqual(man.package.sha256, crypto.createHash('sha256').update(zip).digest('hex'));
    assert.deepStrictEqual(man.notes, { de: ['Eins', 'Zwei'], en: ['One', 'Two'] });
    assert.deepStrictEqual(readZip(zip).map(x => x.name).sort(), ['Peppermoth.exe', 'web/index.html'], 'ohne .pdb und ohne web/_media');
    assert.strictEqual(r.signed, true);
    const sig = fs.readFileSync(path.join(out, 'manifest.json.sig'), 'utf8');
    assert.strictEqual(sign.verify(fs.readFileSync(path.join(out, 'manifest.json')), sig, k.publicB64), true, 'Signatur gilt fuer die Datei, wie sie auf dem Server liegt');
    // Pruefsummen-Abweichung (Testschalter) wird tatsaechlich erzeugt
    cp.execFileSync(process.execPath, [path.join(__dirname, '..', 'tools', 'update-pack.js'), '--build', build, '--version', '1.2.0', '--out', out, '--bad-sha'], { encoding: 'utf8' });
    const bad = JSON.parse(fs.readFileSync(path.join(out, 'manifest.json'), 'utf8'));
    assert.notStrictEqual(bad.package.sha256, man.package.sha256); assert.ok(!fs.existsSync(path.join(out, 'manifest.json.sig')), 'ohne --key keine alte Signatur stehen lassen');
    // Pfadausbruch-Paket (Testschalter) enthaelt den boesen Eintrag
    cp.execFileSync(process.execPath, [path.join(__dirname, '..', 'tools', 'update-pack.js'), '--build', build, '--version', '1.2.0', '--out', out, '--evil', '../evil.txt'], { encoding: 'utf8' });
    assert.ok(readZip(fs.readFileSync(path.join(out, 'peppermoth-1.2.0.zip'))).some(x => x.name === '../evil.txt'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('Befehlszeile von update-sign: keygen, sign, verify', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-u-test-')), cp = require('child_process'), tool = path.join(__dirname, '..', 'tools', 'update-sign.js');
  try {
    cp.execFileSync(process.execPath, [tool, 'keygen', path.join(tmp, 'k')]);
    const m = path.join(tmp, 'manifest.json'); fs.writeFileSync(m, '{"a":1}\n');
    cp.execFileSync(process.execPath, [tool, 'sign', m, path.join(tmp, 'k-privat.pem')]);
    cp.execFileSync(process.execPath, [tool, 'verify', m, path.join(tmp, 'k-oeffentlich.txt')]);
    fs.writeFileSync(m, '{"a":2}\n');
    assert.throws(() => cp.execFileSync(process.execPath, [tool, 'verify', m, path.join(tmp, 'k-oeffentlich.txt')], { stdio: 'pipe' }), /Command failed/);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('In Updater.cs steht der Testschluessel als Platzhalter und die Adresse ist leer', () => {
  const cs = fs.readFileSync(path.join(__dirname, '..', 'desktop', 'Updater.cs'), 'utf8');
  if (!process.env.PEPPERMOTH_FERTIG) {   // Fertigstellen.cmd traegt Adresse und echten Schluessel absichtlich ein (Freigabe R7)
    assert.match(cs, /public const string DefaultUrl = "";/, 'im Auslieferungszustand leer');
    assert.match(cs, /PLATZHALTER: Das ist der oeffentliche TESTSCHLUESSEL/);
  }
  assert.ok(!/BEGIN [A-Z ]*PRIVATE KEY/.test(cs), 'kein privater Schluessel im Quelltext');
});
