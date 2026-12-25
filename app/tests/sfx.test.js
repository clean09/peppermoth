'use strict';
/* Peppermoth Stufe 15 S - Tests des Klangmoduls sfx.js (ohne Audio, unter Node).
   Aufruf: node --test tests/sfx.test.js
   Die Pegel- und Laengenmessung der gerenderten Klaenge laeuft im Browser: _test/stufe15/S/sfx-demo.html. */
const test = require('node:test');
const assert = require('node:assert');
const Sfx = require('../sfx.js');

const NAMES = ['tap', 'toggle-on', 'toggle-off', 'tick', 'open', 'close', 'pick', 'drop', 'undo', 'redo', 'export-done', 'error', 'moth'];

function fakeStore(init) {
  const m = Object.assign({}, init || {});
  return { m, getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } };
}
function fakeEnv(opts) {
  opts = opts || {};
  const clock = { t: 1000 };
  const env = {
    localStorage: opts.store || fakeStore(),
    matchMedia: () => ({ matches: !!opts.reduced }),
    now: () => clock.t
  };
  return { env, clock };
}

test('Namen vollstaendig und in fester Schreibweise', () => {
  assert.deepStrictEqual(Sfx.names.slice().sort(), NAMES.slice().sort());
  assert.strictEqual(Sfx.names.length, 13);
  for (const n of NAMES) assert.ok(Sfx.maxMs[n] > 0, n);
  assert.ok(Sfx.maxMs['export-done'] <= 400);
  for (const n of NAMES) assert.ok(Sfx.maxMs[n] <= 250 || n === 'export-done', n);
});

test('play mit unbekanntem Namen oder Unsinn wirft nicht', () => {
  const { env } = fakeEnv(); const s = Sfx.create(env);
  for (const bad of ['gibt-es-nicht', '', null, undefined, 42, {}, 'constructor', 'hasOwnProperty', '__proto__']) {
    assert.doesNotThrow(() => s.play(bad));
    assert.strictEqual(s.play(bad), false);
  }
});

test('Standard: an, Lautstaerke 0.35', () => {
  const { env } = fakeEnv(); const s = Sfx.create(env);
  assert.strictEqual(s.enabled, true);
  assert.strictEqual(s.volume, 0.35);
});

test('prefers-reduced-motion: Standard aus; gespeicherte Wahl hat Vorrang', () => {
  assert.strictEqual(Sfx.create(fakeEnv({ reduced: true }).env).enabled, false);
  const on = fakeStore({ 'peppermoth.sfx.on': '1' });
  assert.strictEqual(Sfx.create(fakeEnv({ reduced: true, store: on }).env).enabled, true);
  const off = fakeStore({ 'peppermoth.sfx.on': '0' });
  assert.strictEqual(Sfx.create(fakeEnv({ reduced: false, store: off }).env).enabled, false);
});

test('Einstellungen werden gespeichert und wieder gelesen', () => {
  const store = fakeStore();
  const a = Sfx.create(fakeEnv({ store }).env);
  a.setEnabled(false); a.setVolume(0.8);
  assert.strictEqual(store.m['peppermoth.sfx.on'], '0');
  assert.strictEqual(store.m['peppermoth.sfx.vol'], '0.8');
  const b = Sfx.create(fakeEnv({ store }).env);
  assert.strictEqual(b.enabled, false);
  assert.strictEqual(b.volume, 0.8);
});

test('Lautstaerke wird auf 0..1 begrenzt, Unsinn ignoriert, kaputter Speicher stoert nicht', () => {
  const s = Sfx.create(fakeEnv().env);
  s.setVolume(7); assert.strictEqual(s.volume, 1);
  s.setVolume(-3); assert.strictEqual(s.volume, 0);
  s.setVolume(0.5); s.setVolume('abc'); assert.strictEqual(s.volume, 0.5);
  const bad = Sfx.create(fakeEnv({ store: fakeStore({ 'peppermoth.sfx.vol': 'xyz' }) }).env);
  assert.strictEqual(bad.volume, 0.35);
  const throwing = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
  const t = Sfx.create(fakeEnv({ store: throwing }).env);
  assert.doesNotThrow(() => { t.setEnabled(true); t.setVolume(0.2); t.play('tap'); });
  assert.strictEqual(t.volume, 0.2);
});

test('aus: play nimmt nichts an', () => {
  const s = Sfx.create(fakeEnv().env);
  s.setEnabled(false);
  assert.strictEqual(s.play('tap'), false);
  s.setEnabled(true);
  assert.strictEqual(s.play('tap'), true);
});

test('Drosselung: derselbe Klang hoechstens alle 40 ms, andere Klaenge unabhaengig', () => {
  const { env, clock } = fakeEnv(); const s = Sfx.create(env);
  assert.strictEqual(s.play('tap'), true);
  clock.t += 39; assert.strictEqual(s.play('tap'), false);
  assert.strictEqual(s.play('pick'), true);
  clock.t += 1; assert.strictEqual(s.play('tap'), true);
});

test('Reglerraste (tick): beim Ziehen kein Dauerfeuer', () => {
  const { env, clock } = fakeEnv(); const s = Sfx.create(env);
  let n = 0;
  for (let i = 0; i < 100; i++) { clock.t += 5; if (s.play('tick')) n++; }   /* 500 ms Ziehen */
  assert.ok(n <= 9, 'zu viele Ticks: ' + n);
  assert.ok(n >= 6, 'zu wenige Ticks: ' + n);
});

test('Stimmenbegrenzung: nie mehr als sechs Klaenge gleichzeitig', () => {
  const { env, clock } = fakeEnv(); const s = Sfx.create(env);
  const ok = NAMES.map(n => s.play(n)).filter(Boolean).length;
  assert.strictEqual(ok, 6);
  clock.t += 1000;
  assert.strictEqual(s.play('moth'), true);
});

test('AudioContext erst beim ersten Spielen, Fehler bleiben still', () => {
  let made = 0;
  const { env } = fakeEnv();
  env.AudioContext = function () { made++; throw new Error('kein Audio'); };
  const s = Sfx.create(env);
  assert.strictEqual(made, 0);
  assert.doesNotThrow(() => s.play('tap'));
  assert.strictEqual(made, 1);
});

test('Baustein-Aufruf mit Attrappen-Kontext wirft nicht und plant Klaenge', () => {
  /* minimaler Audio-Ersatz: zaehlt Knoten, prueft dass jeder Klang Quellen startet */
  function node() { const o = { connect() {}, start() { o.started = (o.started || 0) + 1; }, stop() {}, frequency: param(), gain: param(), Q: { value: 0 }, type: '' }; return o; }
  function param() { return { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} }; }
  const started = [];
  function Ctx() {
    this.sampleRate = 44100; this.currentTime = 0; this.state = 'running'; this.destination = {};
    this.createBuffer = (c, n) => ({ getChannelData: () => new Float32Array(n) });
    this.createBufferSource = () => { const n = node(); started.push(n); return n; };
    this.createOscillator = () => { const n = node(); started.push(n); return n; };
    this.createBiquadFilter = node; this.createGain = node; this.createDynamicsCompressor = () => Object.assign(node(), { threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() });
  }
  const { env, clock } = fakeEnv(); env.AudioContext = Ctx;
  const s = Sfx.create(env);
  for (const n of NAMES) {
    started.length = 0; clock.t += 2000;
    assert.strictEqual(s.play(n), true, n);
    assert.ok(started.length >= 1, n + ' startet keine Quelle');
    assert.ok(started.every(x => x.started === 1), n);
  }
});

test('measure: Dauer, Spitzenpegel, Gleichanteil, Rand', () => {
  const sr = 1000, buf = new Float32Array(1000);
  buf[100] = 0.5; buf[300] = -0.25;
  const m = Sfx.measure(buf, sr);
  assert.strictEqual(m.durMs, 301);
  assert.ok(Math.abs(m.peakDb - 20 * Math.log10(0.5)) < 1e-9);
  assert.ok(Math.abs(m.dc - 0.25 / 1000) < 1e-12);
  assert.strictEqual(m.first, 0); assert.strictEqual(m.last, 0);
});

test('Quelltext: keine Audiodateien, nichts aus dem Netz', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'sfx.js'), 'utf8');
  assert.ok(!/https?:\/\//.test(src.replace(/\/\*[\s\S]*?\*\//g, '')));
  assert.ok(!/\.(mp3|wav|ogg|m4a)\b/i.test(src));
  assert.ok(!/\bfetch\s*\(|XMLHttpRequest|decodeAudioData/.test(src));
});
