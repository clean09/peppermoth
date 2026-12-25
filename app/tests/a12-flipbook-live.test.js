'use strict';
/* Stufe 12 A: DotFlip.isRunning / state / beat sind lebendige Getter (vorher durch Object.assign eingefroren: immer false / idle).
   flipbook.js laeuft hier in einer vm mit kleiner Attrappe fuer document/self, damit start() und Stopp ohne Browser pruefbar sind. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path'), vm = require('vm');

function makeEl(tag) {
  const e = { tag, children: [], style: {}, dataset: {}, firstChild: null, textContent: '', title: '', hidden: false,
    classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } },
    setAttribute() {}, addEventListener() {}, removeEventListener() {}, remove() { e.gone = true; }, blur() {},
    append(...c) { c.forEach(x => { if (x && typeof x === 'object') { e.children.push(x); if (!e.firstChild) e.firstChild = x; } }); } };
  return e;
}
function load() {
  const calls = { apply: [], restore: [], end: [], begin: 0 };
  const stage = makeEl('div');
  const doc = { activeElement: null, getElementById: id => (id === 'stage' ? stage : null), querySelector: () => null,
    addEventListener() {}, removeEventListener() {}, body: makeEl('body') };
  let t = 1000;
  const root = { document: doc, performance: { now: () => (t += 16) }, requestAnimationFrame: () => 7, cancelAnimationFrame() {} };
  root.self = root;
  const src = fs.readFileSync(path.join(__dirname, '..', 'flipbook.js'), 'utf8');
  vm.runInNewContext(src, { self: root, console });
  const F = root.DotFlip;
  const entries = Array.from({ length: 3 }, (_, i) => ({ id: 'look:' + i, name: 'Look ' + i, kind: 'look', data: { style: {} } }));
  F.init({
    entries: () => entries, apply: e => calls.apply.push(e.id), snapshot: () => ({ json: '{}', tab: 'x' }), restore: s => calls.restore.push(s),
    begin: () => { calls.begin++; }, end: (ok, e) => calls.end.push([ok, e && e.id]), blocked: () => '', rendered: () => true, toast() {},
    h: (tag, attrs, ...ch) => { const e = makeEl(tag); if (attrs && attrs.text != null) e.textContent = attrs.text; if (attrs && attrs.title) e.title = attrs.title; e.append(...ch); return e; }, btn: () => makeEl('button')
  });
  return { F, calls };
}

test('DotFlip: isRunning, state und beat sind Getter, keine eingefrorenen Werte', () => {
  const { F } = load();
  ['isRunning', 'state', 'beat'].forEach(k => {
    const d = Object.getOwnPropertyDescriptor(F, k);
    assert.strictEqual(typeof d.get, 'function', k + ' ist ein Getter');
  });
  assert.strictEqual(F.isRunning, false);
  assert.strictEqual(F.state, 'idle');
  assert.strictEqual(F.beat, 1200);
});

test('DotFlip: Start, Anhalten, Weiter, Abbrechen werden an isRunning/state sichtbar', () => {
  const { F, calls } = load();
  assert.strictEqual(F.start(), true);
  assert.strictEqual(F.isRunning, true);
  assert.strictEqual(F.state, 'running');
  assert.strictEqual(calls.begin, 1);
  F.toggle(); assert.strictEqual(F.state, 'paused'); assert.strictEqual(F.isRunning, true);
  F.toggle(); assert.strictEqual(F.state, 'running');
  F.setBeat(600); assert.strictEqual(F.beat, 600);
  F.setBeat(1234); assert.strictEqual(F.beat, 600, 'unbekannter Takt wird abgelehnt');
  F.cancel();
  assert.strictEqual(F.isRunning, false);
  assert.strictEqual(F.state, 'cancelled');
  assert.strictEqual(calls.restore.length, 1);
  assert.deepStrictEqual(calls.end.pop().slice(0, 1), [false]);
});

test('DotFlip: Uebernehmen beendet den Lauf mit Zustand accepted', () => {
  const { F, calls } = load();
  F.start(); assert.strictEqual(F.isRunning, true);
  F.accept();
  assert.strictEqual(F.isRunning, false);
  assert.strictEqual(F.state, 'accepted');
  assert.strictEqual(calls.end.pop()[0], true);
  assert.strictEqual(calls.restore.length, 0);
});

test('DotFlip: der Takt bleibt nach dem Lauf erhalten, ein zweiter Start laeuft wieder', () => {
  const { F } = load();
  F.start(); F.setBeat(2000); F.cancel();
  assert.strictEqual(F.beat, 2000);
  assert.strictEqual(F.start(), true); assert.strictEqual(F.state, 'running');
  F.cancel();
});
