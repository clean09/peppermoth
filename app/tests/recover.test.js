'use strict';
const test = require('node:test'), assert = require('node:assert');
const R = require('../recover.js');

test('Absturzsicherung: Plan haelt Grenzen je Datei und insgesamt ein', () => {
  const p = R.plan([{ key: 'src', size: 50 * 1024 * 1024 }, { key: 'ly1', size: 30 * 1024 * 1024 }, { key: 'ly2', size: 40 * 1024 * 1024 }, { key: 'ly3', size: 40 * 1024 * 1024 }, { key: 'ly4', size: 20 * 1024 * 1024 }]);
  assert.deepStrictEqual(p.keep, ['ly1', 'ly2', 'ly3']);
  assert.deepStrictEqual(p.skipped, ['src', 'ly4']);
  assert.strictEqual(p.why.src, 'gross'); assert.strictEqual(p.why.ly4, 'summe');
});
test('Absturzsicherung: Angebot nur mit Medien und unsauberem Ende oder Neuladen', () => {
  const head = { media: [{ key: 'src' }] };
  assert.strictEqual(R.shouldOffer(null, {}), false);
  assert.strictEqual(R.shouldOffer({ media: [{ key: 'mask' }] }, {}), false);
  assert.strictEqual(R.shouldOffer(head, { wasClean: false }), true);
  assert.strictEqual(R.shouldOffer(head, { wasClean: true }), false);
  assert.strictEqual(R.shouldOffer(head, { wasClean: true, reload: true }), true);
});
test('Absturzsicherung: Zusammensetzen setzt Versaetze neu und laesst fehlende Medien weg', () => {
  const b = n => ({ size: n });
  const a = R.assemble({ v: 15, st: { x: 1 }, mode: 'studio', media: [{ key: 'src', name: 'a', sig: 's', offset: 99 }, { key: 'ly3', name: 'b' }, { key: 'ly4', name: 'c' }] }, k => ({ src: b(10), ly4: b(5) }[k]));
  assert.deepStrictEqual(a.media.map(m => [m.key, m.offset, m.size]), [['src', 0, 10], ['ly4', 10, 5]]);
  assert.strictEqual(a.media[0].sig, undefined); assert.strictEqual(a.blobs.length, 2); assert.strictEqual(a.st.x, 1);
});
test('Absturzsicherung: Pruefsumme und Texte', () => {
  assert.strictEqual(R.fnv(new Uint8Array([1, 2, 3])), R.fnv(new Uint8Array([1, 2, 3])));
  assert.notStrictEqual(R.fnv(new Uint8Array([1, 2, 3])), R.fnv(new Uint8Array([1, 2, 4])));
  assert.strictEqual(R.ageText(10 * 1000), 'gerade eben'); assert.strictEqual(R.ageText(5 * 60000), 'vor 5 Min.'); assert.strictEqual(R.ageText(3 * 3600000), 'vor 3 Std.'); assert.strictEqual(R.ageText(86400000), 'vor 1 Tag');
  assert.strictEqual(R.describe({ name: 'x.jpg', t: 0, media: [{ key: 'src' }, { key: 'ly2' }] }, 120000), 'x.jpg · 1 Ebene · vor 2 Min.');
});
