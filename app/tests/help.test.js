'use strict';
/* Stufe 14 A2b: Inhalt der Hilfe (help.js). Aufruf: node --test tests/help.test.js */
const test = require('node:test');
const assert = require('node:assert');
const Help = require('../help.js');

test('Hilfe: acht Schritte, jedes Kuerzel einmal, kein Emoji', () => {
  assert.strictEqual(Help.steps.length, 8);
  const all = []; Help.keys.forEach(g => g[1].forEach(k => all.push(k[0])));
  assert.strictEqual(new Set(all).size, all.length);
  const txt = JSON.stringify([Help.steps, Help.keys]);
  assert.ok(!/[\u{1F300}-\u{1FAFF}☀-➿]/u.test(txt));
  assert.ok(all.includes('? oder F1') && all.includes('Strg+K'));
});
