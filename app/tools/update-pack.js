'use strict';
/* Peppermoth Stufe 16 U - Update-Paket bauen: aus einem Build-Ordner (Inhalt von Peppermoth.exe, web\ usw., Dateien direkt im Wurzelordner des Zips)
   ein Zip (ohne fremde Abhaengigkeiten, eigener Zip-Schreiber mit zlib) und ein Manifest mit Groesse und SHA-256; mit --key wird das Manifest gleich signiert.
   Aufruf: node tools/update-pack.js --build <ordner> --version 1.2.0 --out <ordner> [--date 2026-11-21] [--min 1.0.0]
                                    [--notes-de "Punkt 1|Punkt 2"] [--notes-en "Item 1|Item 2"] [--key <privat.pem>] [--zip-name peppermoth-1.2.0.zip]
   Freigabe R6 (Standard "nur benachrichtigen"): --page <https-Adresse> traegt die Download-Seite ins Manifest ein (nur https; sonst Abbruch, die Exe ignoriert andere Seiten ohnehin).
   --notify baut NUR Manifest und Signatur, ohne Zip und ohne --build:  node tools/update-pack.js --notify --version 1.2.0 --out <ordner> --page https://example.org/peppermoth --notes-de "..." --notes-en "..." --key <privat.pem>
   Dann sind nur manifest.json und manifest.json.sig hochzuladen (zwei Dateien).
   Nur fuer Tests (absichtlich fehlerhafte Pakete): --bad-sha  --bad-size  --evil <Eintragsname>  --pkg-url <Adresse>  --broken-json  --no-exe
   Ausgabe: <out>/<zip-name>, <out>/manifest.json, <out>/manifest.json.sig (mit --key). Hochgeladen werden diese drei Dateien in denselben Ordner auf dem Server. */
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const sign = require('./update-sign.js');

/* ---- Zip schreiben (Deflate, UTF-8-Namen, Zeiten aus der Datei) ---- */
function dosTime(d) {
  const t = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xffff;
  const dt = (((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xffff;
  return [t, dt];
}
/* entries: [{ name: 'a/b.txt', data: Buffer, mtime?: Date }]; liefert den Zip als Buffer */
function buildZip(entries) {
  const parts = [], central = []; let offset = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name, 'utf8'), data = Buffer.from(e.data), crc = zlib.crc32(data);
    const comp = zlib.deflateRawSync(data, { level: 6 }), useDef = comp.length < data.length;
    const body = useDef ? comp : data, [t, d] = dosTime(e.mtime || new Date());
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(useDef ? 8 : 0, 8);
    lh.writeUInt16LE(t, 10); lh.writeUInt16LE(d, 12); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(body.length, 18); lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(name.length, 26); lh.writeUInt16LE(0, 28);
    parts.push(lh, name, body);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(useDef ? 8 : 0, 10);
    ch.writeUInt16LE(t, 12); ch.writeUInt16LE(d, 14); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(body.length, 20); ch.writeUInt32LE(data.length, 24);
    ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(0, 38); ch.writeUInt32LE(offset, 42);
    central.push(ch, name);
    offset += lh.length + name.length + body.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, cd, end]);
}
/* alle Dateien unter dir, Namen mit "/" relativ; ohne *.pdb und ohne web/_media (Laufzeit-Zwischenspeicher) */
function walk(dir, base) {
  base = base || dir; const out = [];
  for (const n of fs.readdirSync(dir).sort()) {
    const p = path.join(dir, n), st = fs.statSync(p), rel = path.relative(base, p).split(path.sep).join('/');
    if (st.isDirectory()) { if (rel === 'web/_media') continue; out.push(...walk(p, base)); }
    else if (!/\.pdb$/i.test(n)) out.push({ name: rel, data: fs.readFileSync(p), mtime: st.mtime });
  }
  return out;
}
/* Manifest als Text (die Datei wird genau so signiert und ausgeliefert) */
/* Download-Seite: nur https, ohne Zugangsdaten, hoechstens 2048 Zeichen; sonst null (so liest sie auch die Exe) */
function validPage(u) {
  if (typeof u !== 'string' || !u || u.length > 2048) return null;
  let x; try { x = new URL(u.trim()); } catch (e) { return null; }
  return x.protocol === 'https:' && !x.username && !x.password && x.hostname ? x.href : null;
}
function manifestText(o) {
  const m = { schema: 1, name: 'Peppermoth', version: o.version, date: o.date, minVersion: o.min || undefined, page: o.page || undefined,
    package: o.url ? { url: o.url, size: o.size, sha256: o.sha256 } : undefined, notes: { de: o.notesDe || [], en: o.notesEn || [] } };
  return JSON.stringify(m, null, 2) + '\n';
}

module.exports = { buildZip, walk, manifestText, validPage };

if (require.main === module) {
  const a = {}; const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) { if (argv[i].startsWith('--')) { const k = argv[i].slice(2); const v = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true; a[k] = v; } }
  if (a.page !== undefined) { const p = validPage(a.page); if (!p) { console.error('--page: nur eine https-Adresse ohne Zugangsdaten ist erlaubt'); process.exit(2); } a.page = p; }
  if (a.notify) {
    if (!a.version || !a.out) { console.error('Aufruf: --notify --version <x.y.z> --out <ordner> [--page <https-Adresse>] [--key <privat.pem>] ...'); process.exit(2); }
    fs.mkdirSync(a.out, { recursive: true });
    const nt = manifestText({ version: a.version, date: typeof a.date === 'string' ? a.date : new Date().toISOString().slice(0, 10), min: a.min, page: a.page,
      notesDe: typeof a['notes-de'] === 'string' ? a['notes-de'].split('|') : [], notesEn: typeof a['notes-en'] === 'string' ? a['notes-en'].split('|') : [] });
    const np = path.join(a.out, 'manifest.json'); fs.writeFileSync(np, nt);
    if (typeof a.key === 'string') sign.signFile(np, a.key); else { try { fs.unlinkSync(np + '.sig'); } catch (e) { /* keine alte Signatur */ } }
    console.log(JSON.stringify({ manifest: np, signed: typeof a.key === 'string', page: a.page || null }));
    process.exit(0);
  }
  if (!a.build || !a.version || !a.out) { console.error('Aufruf: --build <ordner> --version <x.y.z> --out <ordner> [--key <privat.pem>] ...'); process.exit(2); }
  const entries = walk(path.resolve(a.build));
  if (a['no-exe']) { const i = entries.findIndex(e => e.name === 'Peppermoth.exe'); if (i >= 0) entries.splice(i, 1); }
  if (a.evil) entries.push({ name: String(a.evil), data: Buffer.from('boese\n') });
  const zip = buildZip(entries), zipName = a['zip-name'] || ('peppermoth-' + a.version + '.zip');
  fs.mkdirSync(a.out, { recursive: true });
  fs.writeFileSync(path.join(a.out, zipName), zip);
  const sha = a['bad-sha'] ? crypto.createHash('sha256').update('falsch').digest('hex') : crypto.createHash('sha256').update(zip).digest('hex');
  let text = manifestText({ version: a.version, date: typeof a.date === 'string' ? a.date : new Date().toISOString().slice(0, 10), min: a.min, page: a.page,
    url: typeof a['pkg-url'] === 'string' ? a['pkg-url'] : zipName, size: a['bad-size'] ? zip.length + 1000 : zip.length, sha256: sha,
    notesDe: typeof a['notes-de'] === 'string' ? a['notes-de'].split('|') : [], notesEn: typeof a['notes-en'] === 'string' ? a['notes-en'].split('|') : [] });
  if (a['broken-json']) text = text.slice(0, Math.floor(text.length / 2));
  const mp = path.join(a.out, 'manifest.json');
  fs.writeFileSync(mp, text);
  if (typeof a.key === 'string') sign.signFile(mp, a.key); else { try { fs.unlinkSync(mp + '.sig'); } catch (e) { /* keine alte Signatur */ } }
  console.log(JSON.stringify({ zip: path.join(a.out, zipName), bytes: zip.length, entries: entries.length, sha256: sha, manifest: mp, signed: typeof a.key === 'string' }));
}
