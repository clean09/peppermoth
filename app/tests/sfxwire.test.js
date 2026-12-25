'use strict';
/* Peppermoth Stufe 15 C2 - Tests der Klang-Verdrahtung (sfxwire.js, rein). Aufruf: node --test tests/sfxwire.test.js */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const W = require('../sfxwire.js');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('Raste: ganze Schritte, bei feinen Schritten 24 Rasten', () => {
  assert.strictEqual(W.tickBucket(0, 10, 1, 3.4), 3); assert.strictEqual(W.tickBucket(0, 10, 1, 3.99), 3); assert.strictEqual(W.tickBucket(0, 10, 1, 4), 4);
  assert.strictEqual(W.tickBucket(0, 1, 0.001, 0), 0); assert.strictEqual(W.tickBucket(0, 1, 0.001, 1), 24);
  assert.strictEqual(W.tickBucket(-1, 1, 0.01, 0), 12); assert.strictEqual(W.tickBucket(5, 5, 1, 5), 0);
});
test('Drossel: hoechstens 12 je Sekunde, auch bei Dauerfeuer', () => {
  const l = W.limiter(12); let n = 0;
  for (let t = 0; t < 3000; t += 5) if (l.take(t)) n++;
  assert.ok(n <= 36, 'in 3 s hoechstens 36: ' + n); assert.ok(n >= 30, 'nicht zu streng: ' + n);
  const l2 = W.limiter(12); let w = 0; for (let t = 0; t < 1000; t += 1) if (l2.take(t + 500)) w++;
  assert.ok(w <= 12, 'eine Sekunde: ' + w);
});
test('Undo/Redo-Tasten', () => {
  assert.strictEqual(W.undoKind({ key: 'z', ctrlKey: true }), 'undo'); assert.strictEqual(W.undoKind({ key: 'Z', ctrlKey: true, shiftKey: true }), 'redo');
  assert.strictEqual(W.undoKind({ key: 'y', ctrlKey: true }), 'redo'); assert.strictEqual(W.undoKind({ key: 'z' }), null); assert.strictEqual(W.undoKind({ key: 'z', ctrlKey: true, altKey: true }), null);
  assert.strictEqual(W.undoKind({ key: 'y', ctrlKey: true, shiftKey: true }), null);
});
test('Tor: still bei aus, unsichtbar, Wiederholung, Wallpaper; waehrend Export nur export-done und error', () => {
  const ok = { enabled: true, visible: true, wp: false, repeatAgo: 1e6, busy: false, exportOn: true, name: 'tap' };
  assert.ok(W.gate(ok));
  assert.ok(!W.gate(Object.assign({}, ok, { enabled: false })));
  assert.ok(!W.gate(Object.assign({}, ok, { visible: false })));
  assert.ok(!W.gate(Object.assign({}, ok, { wp: true })));
  assert.ok(!W.gate(Object.assign({}, ok, { repeatAgo: 50 })));
  assert.ok(!W.gate(Object.assign({}, ok, { busy: true })));
  assert.ok(W.gate(Object.assign({}, ok, { busy: true, name: 'error' })));
  assert.ok(W.gate(Object.assign({}, ok, { busy: true, name: 'export-done' })));
  assert.ok(!W.gate(Object.assign({}, ok, { name: 'export-done', exportOn: false })));
  assert.ok(W.gate(Object.assign({}, ok, { name: 'tick', exportOn: false })), 'der Export-Schalter betrifft nur export-done');
});
test('Klick-Klaenge', () => {
  assert.strictEqual(W.clickKind({}), 'tap');
  assert.strictEqual(W.clickKind({ pressed: 'true' }), 'toggle-on'); assert.strictEqual(W.clickKind({ pressed: 'false' }), 'toggle-off');
  assert.strictEqual(W.clickKind({ expanded: 'true' }), 'open'); assert.strictEqual(W.clickKind({ expanded: 'false' }), 'close');
  assert.strictEqual(W.clickKind({ pick: true, pressed: 'true' }), 'pick');
  assert.strictEqual(W.clickKind({ haspopup: true }), null); assert.strictEqual(W.clickKind({ disabled: true }), null); assert.strictEqual(W.clickKind({ undoRedo: true }), null);
});
test('Export-Beobachter: einmal je Vorgang, erst wenn still und nichts rechnet', () => {
  const w = W.exportWatch(); assert.ok(!w.due(0, false));
  w.mark(1000); w.mark(1100);
  assert.ok(!w.due(1200, false)); assert.ok(!w.due(1500, true)); assert.ok(w.due(1500, false)); assert.ok(!w.due(2000, false));
});
test('Einbindung: sfx.js und sfxwire.js stehen vor app.js', () => {
  const a = html.indexOf('src="sfx.js"'), b = html.indexOf('src="sfxwire.js"'), c = html.indexOf('src="app.js"');
  assert.ok(a > 0 && b > a && c > b);
});
