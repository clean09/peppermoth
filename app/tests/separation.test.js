'use strict';
/* Phase 5 I1: separation.js (Plattenzahl, Farbzuordnung, Winkel, Passermarken, Dateinamen) */
const test = require('node:test'), assert = require('node:assert'), path = require('path');
const M = require(path.join(__dirname, '..', 'separation.js'));
const PAL = ['#0078bf', '#ff48b0', '#ffe800', '#1c1b1a'], PAPER = M.hex3('#f2eee3'), INKS = PAL.map(M.hex3);

test('Plattenzahl: Regler 1 bis 5, nie mehr als Palettenfarben', () => {
  assert.strictEqual(M.plateCount(4, 3), 3);
  assert.strictEqual(M.plateCount(2, 5), 2);
  assert.strictEqual(M.plateCount(16, 9), 5);
  assert.strictEqual(M.plateCount(16, 0), 1);
  assert.strictEqual(M.plateCount(0, 3), 0);
});

test('Farbzuordnung: reine Tinte -> nur diese Platte, Papier -> keine Deckung', () => {
  PAL.slice(0, 3).forEach((c, i) => {
    const a = M.unmix(M.overprint([0, 0, 0].map((_, j) => j === i ? 1 : 0), PAPER, INKS), PAPER, INKS, 3);
    a.forEach((v, j) => assert.ok(j === i ? v > 0.9 : v < 0.1, 'Platte ' + j + ' bei Tinte ' + i + ': ' + v));
  });
  M.unmix(PAPER, PAPER, INKS, 4).forEach(v => assert.ok(v < 0.01));
  M.unmix([1, 1, 1], PAPER, INKS, 4).forEach(v => assert.ok(v < 0.01), 'heller als Papier');
});

test('Farbzuordnung: Ueberdruck - Blau + Pink ergibt Violett und wird wieder in beide Platten zerlegt', () => {
  const t = M.overprint([0.8, 0.7, 0], PAPER, INKS), a = M.unmix(t, PAPER, INKS, 3);
  const back = M.overprint(a, PAPER, INKS);
  back.forEach((v, c) => assert.ok(Math.abs(v - t[c]) < 0.05, 'Kanal ' + c));
  assert.ok(Math.abs(a[0] - 0.8) < 0.1 && Math.abs(a[1] - 0.7) < 0.2 && a[2] < 0.1);   // kleiner Strafterm zieht die Deckungen leicht nach unten
});

test('Farbzuordnung: Deckungen liegen in 0..1, Wiedergabe nah am Bildpunkt (Stichprobe)', () => {
  let worst = 0;
  for (let r = 0; r <= 4; r++) for (let g = 0; g <= 4; g++) for (let b = 0; b <= 4; b++) {
    const t = [r / 4 * 0.95, g / 4 * 0.93, b / 4 * 0.89], a = M.unmix(t, PAPER, INKS, 4);
    a.forEach(v => assert.ok(v >= 0 && v <= 1));
    const back = M.overprint(a, PAPER, INKS); worst = Math.max(worst, ...back.map((v, c) => Math.abs(v - t[c])));
  }
  assert.ok(worst < 0.5, 'schlechtester Abstand ' + worst);
});

test('Rasterwinkel: dunkelste Platte 45, nach Helligkeit gestaffelt, alle verschieden', () => {
  const a = M.plateAngles(PAL, 4);   // blau, pink, gelb, schwarz
  assert.strictEqual(a[3], 45);      // schwarz
  assert.strictEqual(a[2], 0);       // gelb = hellste von vier
  assert.strictEqual(new Set(a).size, 4);
  assert.deepStrictEqual(M.plateAngles(PAL, 1), [45]);
  assert.strictEqual(new Set(M.plateAngles(['#000', '#222', '#444', '#666', '#888'], 5)).size, 5);
});

test('Versatz: Platte 1 sitzt, die anderen weichen verschieden stark in verschiedene Richtungen ab; 0 = keiner', () => {
  const o = M.plateOffsets(4, 2);
  assert.deepStrictEqual(o[0], [0, 0]);
  [1, 2, 3].forEach(i => assert.ok(Math.abs(Math.hypot(o[i][0], o[i][1]) - 2) < 1e-9));
  assert.notDeepStrictEqual(o[1], o[2]);
  assert.deepStrictEqual(M.plateOffsets(3, 0).flat().every(v => v === 0), true);
  assert.deepStrictEqual(o[4], [0, 0]);
});

test('Passermarken: vier Ecken, gleiche Abstaende, innerhalb des Bildes, Zone ueberlappt nicht', () => {
  [[1280, 800], [640, 400], [300, 900], [60, 60]].forEach(([W, H]) => {
    const k = M.regMarks(W, H);
    assert.strictEqual(k.centers.length, 4);
    k.centers.forEach(([x, y]) => { assert.ok(x - k.zone >= 0 && x + k.zone <= W && y - k.zone >= 0 && y + k.zone <= H, W + 'x' + H); });
    assert.deepStrictEqual(k.centers[0], [k.m, k.m]);
    assert.deepStrictEqual(k.centers[2], [W - k.m, H - k.m]);
    assert.ok(k.arm < k.zone && k.r + k.lw < k.zone);
  });
  assert.deepStrictEqual(M.regMarks(1000, 700), M.regMarks(1000, 700));
});

test('Dateinamen: <name>-platteN-<farbe>.png, ohne Umlaute, doppelte Farben bekommen eine Zahl', () => {
  assert.deepStrictEqual(M.plateFileNames('foto', PAL), ['foto-platte1-blau.png', 'foto-platte2-pink.png', 'foto-platte3-gelb.png', 'foto-platte4-schwarz.png']);
  const d = M.plateFileNames('x', ['#0078bf', '#0070c0'], 'png');
  assert.strictEqual(d[0], 'x-platte1-blau.png'); assert.strictEqual(d[1], 'x-platte2-blau-2.png');
  ['#00ff00', '#00ffff', '#ffffff', '#808080', '#ff0000', '#ff8800'].forEach(c => assert.ok(/^[a-z-]+$/.test(M.colorName(c)), c));
  assert.strictEqual(M.colorName('#00ff00'), 'gruen'); assert.strictEqual(M.colorName('#00ffff'), 'tuerkis');
});

test('Uniforme: Plattenzahl, Tintenfeld, Einzelplatte ohne Versatz und Koernung', () => {
  const sp = { plates: 3, cell: 9, mis: 1.5, marks: true, grain: 0.4, paper: '#f2eee3' };
  const u = M.uniforms(sp, PAL, [1280, 800]);
  assert.strictEqual(u.uN, 3); assert.strictEqual(u.uInk.length, 15); assert.strictEqual(u.uGrain, 0.4); assert.strictEqual(u.uOnly, 0);
  assert.ok(Math.abs(u.uOff[2]) + Math.abs(u.uOff[3]) > 0);
  const v = M.uniforms(sp, PAL, [1280, 800], 2);
  assert.strictEqual(v.uOnly, 2); assert.strictEqual(v.uGrain, 0); assert.ok(Array.from(v.uOff).every(x => x === 0));
  assert.strictEqual(M.uniforms(Object.assign({}, sp, { marks: false }), PAL, [10, 10]).uMarkOn, 0);
  assert.strictEqual(M.needsPalette({ colors: ['#000', '#fff'] }), true); assert.strictEqual(M.needsPalette({ colors: PAL }), false);
});
