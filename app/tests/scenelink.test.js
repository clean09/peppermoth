'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const script = new vm.Script(fs.readFileSync(require.resolve('../scenelink.js'), 'utf8'));
const scenes = require('../makescene.js');
for (const n of [10, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25]) require('../makescene' + n + '.js');

function openScene(search) {
  const applied = [], timers = [];
  const window = {};
  const stored = [];
  const localStorage = { setItem: (key, value) => stored.push([key, value]) };
  script.runInNewContext({ window, localStorage, location: { search }, setTimeout: fn => timers.push(fn) });
  // The scene registry can load after the link script.
  window.DotMakeScene = { getAny: scenes.getAny, apply: id => applied.push(id) };
  window.DotLab = { S: { anim: {} }, refresh() {} };
  while (timers.length) timers.shift()();
  assert.deepEqual(stored, applied.length ? [['dotlab.scenelink', '1']] : []);
  return applied;
}

test('English scene names resolve to registered ids after startup', () => {
  assert.deepEqual(openScene('?lang=en&scene=lighthouse&from=demo'), ['leuchtturm']);
  assert.deepEqual(openScene('?scene=snow-globe'), ['schneekugel']);
  assert.deepEqual(openScene('?scene=cobalt-knot'), ['kobaltknoten']);
});

test('existing scene links and unknown names', () => {
  for (const { id } of scenes.listAll()) assert.deepEqual(openScene('?scene=' + id), [id]);
  for (const name of ['', 'unknown', 'constructor', 'lighthouse!', 'a'.repeat(41)]) {
    assert.deepEqual(openScene('?scene=' + name), []);
  }
});
