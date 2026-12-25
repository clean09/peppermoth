'use strict';
/* Peppermoth Stufe 16 U - Manifest signieren (nur Node-Bordmittel: crypto).
   Verfahren: ECDSA mit P-256 und SHA-256, Signatur im IEEE-P1363-Format (r||s, 64 Bytes), Base64 in einer Datei "<manifest>.sig".
   Die Signatur gilt fuer die rohen Bytes der Manifest-Datei, genau so, wie der Server sie ausliefert (kein Umformatieren danach).
   Der oeffentliche Schluessel steht als SPKI-DER in Base64 in desktop/Updater.cs (Konstante PublicKeySpkiB64).
   Aufruf:
     node tools/update-sign.js keygen <praefix>                  erzeugt <praefix>-privat.pem und <praefix>-oeffentlich.txt (Base64 fuer Updater.cs); der private Schluessel gehoert nie in ein Repository
     node tools/update-sign.js sign <manifest.json> <privat.pem>  schreibt <manifest.json>.sig
     node tools/update-sign.js verify <manifest.json> <oeffentlich-base64 | datei>   prueft <manifest.json>.sig, Exit-Code 0 = gueltig */
const crypto = require('crypto'), fs = require('fs'), path = require('path');

function genKey() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  return {
    privatePem: privateKey.export({ type: 'pkcs8', format: 'pem' }),
    publicB64: publicKey.export({ type: 'spki', format: 'der' }).toString('base64')
  };
}
/* data: Buffer (rohe Manifest-Bytes); liefert die Signatur als Base64-Text */
function sign(data, privatePem) {
  return crypto.sign('sha256', Buffer.from(data), { key: privatePem, dsaEncoding: 'ieee-p1363' }).toString('base64');
}
/* true nur bei gueltiger 64-Byte-Signatur mit dem P-256-Schluessel; wirft nie */
function verify(data, sigB64, publicB64) {
  try {
    const sig = Buffer.from(String(sigB64).trim(), 'base64');
    if (sig.length !== 64) return false;
    const key = crypto.createPublicKey({ key: Buffer.from(publicB64.trim(), 'base64'), format: 'der', type: 'spki' });
    return crypto.verify('sha256', Buffer.from(data), { key, dsaEncoding: 'ieee-p1363' }, sig);
  } catch (e) { return false; }
}
function signFile(manifestPath, privatePemPath) {
  const sig = sign(fs.readFileSync(manifestPath), fs.readFileSync(privatePemPath, 'utf8'));
  fs.writeFileSync(manifestPath + '.sig', sig + '\n');
  return manifestPath + '.sig';
}

module.exports = { genKey, sign, verify, signFile };

if (require.main === module) {
  const [cmd, a, b] = process.argv.slice(2);
  try {
    if (cmd === 'keygen' && a) {
      const k = genKey();
      fs.writeFileSync(a + '-privat.pem', k.privatePem, { mode: 0o600 });
      fs.writeFileSync(a + '-oeffentlich.txt', k.publicB64 + '\n');
      console.log('privat (GEHEIM halten, nicht einchecken): ' + path.resolve(a + '-privat.pem'));
      console.log('oeffentlich (in desktop/Updater.cs eintragen): ' + k.publicB64);
    } else if (cmd === 'sign' && a && b) {
      console.log('geschrieben: ' + signFile(a, b));
    } else if (cmd === 'verify' && a && b) {
      const pub = fs.existsSync(b) ? fs.readFileSync(b, 'utf8') : b;
      const ok = verify(fs.readFileSync(a), fs.readFileSync(a + '.sig', 'utf8'), pub);
      console.log(ok ? 'Signatur gueltig' : 'Signatur UNGUELTIG'); process.exit(ok ? 0 : 1);
    } else { console.error('Aufruf: keygen <praefix> | sign <manifest.json> <privat.pem> | verify <manifest.json> <oeffentlich>'); process.exit(2); }
  } catch (e) { console.error('Fehler: ' + e.message); process.exit(2); }
}
