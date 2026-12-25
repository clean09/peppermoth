'use strict';
/* Stufe 16: gezeichnete ASCII-Szenen (makeloop.js, makestreet.js, makeeye.js, maketree.js, makecity.js, makescene16.js):
   gleicher Startwert = gleiches Modell und gleiche Zeichenbefehle, Zeit 0 = Zeit Periode (nahtlose Schleife), halbe Periode weicht ab, Regler und Szenen gueltig */
const test = require('node:test');
const assert = require('node:assert');
const M = require('../makers.js');
const L = require('../makeloop.js');
require('../makestreet.js'); require('../makeeye.js'); require('../maketree.js'); require('../makecity.js');
const SC = require('../makescene.js');
require('../makefire.js'); require('../makecandle.js'); require('../makeglobe.js'); require('../makelight.js'); require('../makemoth.js');
const S16 = require('../makescene16.js');
const S17 = require('../makescene17.js');
require('../makefw.js'); require('../makesparkler.js'); require('../makeclock.js'); require('../makerain.js'); require('../makecamp.js');
const S18 = require('../makescene18.js');
require('../makeland.js'); require('../makepier.js'); require('../makehill.js'); require('../makegarden.js');
const S19 = require('../makescene19.js'), D = require('../makeland.js');
require('../makemarket.js'); require('../makevillage.js'); require('../makenewyear.js'); require('../makexmaseve.js'); require('../makesleigh.js'); require('../makewreath.js'); const S21 = require('../makescene21.js'); require('../maketrain.js'); require('../makeshop.js'); require('../makemothfig.js'); require('../makesnowcount.js'); require('../makemothlights.js'); const S23 = require('../makescene23.js'); const MF = require('../makemothfig.js'); require('../makestory.js'); const MMOD = require('../makemoonmoth.js'), GMOD = require('../makegiftmoth.js'), NMOD = require('../makenewyearmoth.js'), KMOD = require('../makecandlemoth.js'), TMOD = require('../maketreemoth.js'), S24 = require('../makescene24.js'); require('../makecabin.js'); const S22 = require('../makescene22.js'); const S20 = require('../makescene20.js');

const OLD = ['nightroad', 'eye', 'xmastree', 'nightcity'], NEW = ['fireplace', 'candle', 'snowglobe', 'lighthouse', 'mothlamp', 'fireworks', 'sparkler', 'clock', 'rainwindow', 'campfire', 'lakepier', 'hill', 'gardenwindow', 'xmasmarket', 'wintervillage', 'newyear', 'xmaseve', 'sleighride', 'adventwreath', 'toytrain', 'toyshop', 'cabin', 'snowcount', 'mothlights', 'moonmoth', 'giftmoth', 'newyearmoth', 'candlemoth', 'treemoth'], KINDS = OLD.concat(NEW);

/* Zeichenflaeche, die jeden Befehl samt gerundeten Zahlen mitschreibt (auch Verlaeufe und gesetzte Eigenschaften) */
function rec() {
  const log = [], r = v => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : typeof v === 'string' ? v : typeof v);
  const ctx = new Proxy({}, {
    get: (t, k) => { if (k in t) return t[k]; if (typeof k === 'symbol') return undefined; return (...a) => { log.push(k + ':' + a.map(r)); if (/^create.*Gradient$/.test(k)) return { addColorStop: (o, c) => log.push('cs:' + o + c) }; return undefined; }; },
    set: (t, k, v) => { t[k] = v; log.push(k + '=' + (typeof v === 'object' ? 'obj' : r(v))); return true; }
  });
  return { ctx, log };
}
const shot = (kind, seed, t, W, H, over) => {
  const d = M.get(kind), p = M.norm(kind, over || {}), m = d.build(p, seed, W, H), R = rec();
  d.draw(R.ctx, m, p, W, H, t, 1, M.groundEnv('night'));
  return R.log.join('|');
};

test('Szenen-Erzeuger: angemeldet, hoechstens vier Regler, gute Standardwerte, live, kein Wachstum', () => {
  KINDS.forEach(k => {
    const d = M.get(k); assert.ok(d, k);
    assert.ok(d.params.filter(q => !q.hidden).length >= 2 && d.params.filter(q => !q.hidden).length <= 4, k + ' Reglerzahl');
    assert.strictEqual(d.animated, false); assert.strictEqual(d.family, 'szene');
    assert.strictEqual(M.isLive(k, {}), true, k + ' live');
    assert.strictEqual(typeof d.info(d.build(M.defaults(k), 3, 900, 1600), M.defaults(k), 1), 'string');
    const df = M.defaults(k); d.params.filter(q => !q.hidden).forEach(q => assert.ok(q.opts ? q.opts.some(o => o[0] === df[q.k]) : df[q.k] >= q.min && df[q.k] <= q.max, k + ' ' + q.k));
    assert.match(M.code(k, 3, df), /^[A-Z]{2}-0003·[0-9A-Z]{2}$/);
  });
});

test('Szenen-Erzeuger: gleicher Startwert = gleiches Modell und gleiche Zeichenbefehle, anderer Startwert weicht ab', () => {
  KINDS.forEach(k => {
    const d = M.get(k), p = M.defaults(k), a = JSON.stringify(d.build(p, 5, 900, 1600)), b = JSON.stringify(d.build(p, 5, 900, 1600)), c = JSON.stringify(d.build(p, 6, 900, 1600));
    assert.strictEqual(a, b, k + ' Modell'); assert.notStrictEqual(a, c, k + ' anderer Startwert');
    assert.strictEqual(shot(k, 5, 1.3, 900, 1600), shot(k, 5, 1.3, 900, 1600), k + ' Zeichenbefehle');
    assert.notStrictEqual(shot(k, 5, 1.3, 900, 1600), shot(k, 6, 1.3, 900, 1600), k + ' Bild je Startwert');
  });
});

test('Schleife: Zeit 0 = Zeit Periode (auch 2 Perioden und negativ), halbe Periode und Viertel weichen ab', () => {
  assert.strictEqual(L.PERIOD, 8);
  KINDS.forEach(k => {
    ['', 'x'].forEach(() => {
      const t0 = shot(k, 3, 0, 900, 1600);
      assert.ok(t0.length > 2000, k + ' zeichnet etwas');
      assert.strictEqual(shot(k, 3, 8, 900, 1600), t0, k + ' t = Periode');
      assert.strictEqual(shot(k, 3, 16, 900, 1600), t0, k + ' t = 2 Perioden');
      assert.strictEqual(shot(k, 3, -8, 900, 1600), t0, k + ' t = -Periode');
      assert.notStrictEqual(shot(k, 3, 4, 900, 1600), t0, k + ' halbe Periode');
      assert.notStrictEqual(shot(k, 3, 2, 900, 1600), t0, k + ' Viertel');
    });
  });
});

test('Schleife: auch bei jedem Regler (Tempo doppelt, Farbstimmungen) und in anderen Formaten', () => {
  const opts = { nightroad: [{ tempo: 'fast' }, { mood: 'ice' }, { mood: 'amber', snow: 1 }], eye: [{ blink: 'twice' }, { iris: 'green' }, { blink: 'none', iris: 'violet' }], xmastree: [{ twinkle: 'fast' }, { mood: 'warm' }, { mood: 'cold', lights: 1 }], fireplace: [{ mood: 'glut', socks: 1 }, { mood: 'blue', flame: 1 }, { sparks: 0 }], candle: [{ mood: 'rose', wax: 1 }, { mood: 'cold', halo: 1 }, { wax: 0 }], snowglobe: [{ mood: 'dusk', snow: 1 }, { mood: 'mint', swirl: 1 }, { snow: 0 }], lighthouse: [{ mood: 'violet', waves: 1 }, { mood: 'emerald', beam: 1 }, { stars: 0 }], fireworks: [{ mood: 'gold', rockets: 1 }, { mood: 'cold', size: 1 }, { rockets: 0 }], sparkler: [{ mood: 'silver', sparks: 1 }, { mood: 'rose', size: 1 }, { sparks: 0.3 }], clock: [{ second: 'sweep' }, { mood: 'silver', confetti: 1 }, { mood: 'rose', confetti: 0 }], rainwindow: [{ mood: 'cool', rain: 1 }, { mood: 'neon', bokeh: 1 }, { fog: 1 }], campfire: [{ mood: 'glut', fire: 1 }, { mood: 'blue', sparks: 1 }, { stars: 0 }], mothlamp: [{ wings: 'fast' }, { mood: 'cold', swing: 1 }, { mood: 'rose', dust: 1 }], nightcity: [{ mood: 'neon' }, { mood: 'cool', traffic: 1 }, { windows: 1 }] };
  opts.lakepier = [{ season: 0, wind: 1 }, { season: 2.4 }, { season: 3, wind: 0.2 }]; opts.hill = [{ season: 0.5, wind: 0.9 }, { season: 2 }, { season: 3 }]; opts.moonmoth = [{ story: '' }, { snow: 0.3 }, { snow: 1 }]; opts.giftmoth = [{ story: '' }, { snow: 0.3 }, { snow: 1 }]; opts.newyearmoth = [{ story: '' }, { snow: 0.3 }, { snow: 1 }]; opts.candlemoth = [{ story: '' }, { snow: 0.3 }, { snow: 1 }]; opts.treemoth = [{ story: '' }, { snow: 0.3 }, { snow: 1 }]; opts.snowcount = [{ story: '' }, { snow: 0.3 }, { snow: 1 }]; opts.mothlights = [{ story: '' }, { snow: 0.3 }, { snow: 1 }]; opts.toyshop = [{ story: '' }, { snow: 0, glow: 0.3 }, { snow: 1, glow: 1 }]; opts.cabin = [{ story: '' }, { snow: 0.2, wind: 0.2 }, { snow: 1, wind: 1 }]; opts.toytrain = [{ story: '' }, { steam: 0, tinsel: 0 }, { steam: 1, tinsel: 1 }]; opts.adventwreath = [{ story: '' }, { candles: 1, snow: 0 }, { candles: 3, snow: 1 }]; opts.sleighride = [{ story: '' }, { snow: 0, clouds: 0 }, { snow: 1, clouds: 1 }]; opts.xmaseve = [{ story: '' }, { snow: 0.3, fire: 0.3 }, { snow: 1, fire: 1 }]; opts.newyear = [{ story: '' }, { fireworks: 0.3, confetti: 0 }, { fireworks: 1, confetti: 1 }]; opts.wintervillage = [{ story: '' }, { aurora: 0, snow: 0.3 }, { aurora: 1, snow: 1 }]; opts.xmasmarket = [{ story: '' }, { snow: 0.3, crowd: 1 }, { snow: 1, crowd: 0 }]; opts.gardenwindow = [{ season: 1, wind: 1 }, { season: 1.7 }, { season: 3 }];   /* Runde 7 */
  KINDS.forEach(k => opts[k].forEach(o => {
    assert.strictEqual(shot(k, 7, 8, 900, 1600, o), shot(k, 7, 0, 900, 1600, o), k + ' ' + JSON.stringify(o));
    assert.strictEqual(shot(k, 7, 8, 1067, 1600, o), shot(k, 7, 0, 1067, 1600, o), k + ' Plakat');
    assert.strictEqual(shot(k, 7, 8, 1600, 1000, o), shot(k, 7, 0, 1600, 1000, o), k + ' Desktop');
  }));
});

test('Phase und Buehne: phase(t) auf 0..1, Buehne 9:16 mittig', () => {
  assert.strictEqual(L.phase(0), 0); assert.strictEqual(L.phase(8), 0); assert.strictEqual(L.phase(4), 0.5); assert.ok(Math.abs(L.phase(-2) - 0.75) < 1e-12);
  const s = L.stage(900, 1600); assert.strictEqual(s.w, 900); assert.strictEqual(s.x, 0); assert.strictEqual(s.u, 1);
  const q = L.stage(1600, 1000); assert.ok(Math.abs(q.h - 1000) < 1e-9 && Math.abs(q.x - (1600 - q.w) / 2) < 1e-9);
});

test('Szenen: vier Vorlagen, angehaengt, Hochformat, ASCII mit Zeichenfarbe Original, Schleife 8 s, Regler gueltig', () => {
  assert.strictEqual(S16.SCENES.length, 4);
  assert.strictEqual(new Set(S16.SCENES.map(s => s.id)).size, 4);
  S16.SCENES.forEach(s => {
    assert.ok(SC.getAny(s.id), s.id); assert.strictEqual(SC.get(s.id), null, s.id + ' nicht in der Stufe-9-Liste');
    assert.ok(s.label && s.sub, s.id);
    const d = M.get(s.kind); assert.ok(d, s.id + ' Erzeuger'); assert.ok(KINDS.includes(s.kind));
    assert.strictEqual(s.fmt, 'story'); assert.ok(M.grounds().some(g => g.id === s.ground));
    assert.ok(s.seed >= 1 && s.seed <= 9999);
    Object.keys(s.p).forEach(k => assert.ok(d.params.some(q => q.k === k), s.id + ' Regler ' + k));
    assert.strictEqual(s.look.style.mode, 'ascii'); assert.strictEqual(s.look.style.ascii.color, 'source'); assert.strictEqual(s.look.style.ascii.invert, false);
    assert.ok(s.look.style.ascii.cell >= 6 && s.look.style.ascii.cell <= 9, 'feine Zelle');
    assert.ok(s.look.fx.some(e => e.id === 'glow' && e.on), s.id + ' Leuchten');
    assert.deepStrictEqual(s.look.anim, { play: true, loop: L.PERIOD });
    assert.ok(M.format(s.fmt).h > M.format(s.fmt).w, 'Hochformat');
  });
  assert.strictEqual(SC.add(S16.SCENES), SC.EXTRA.length, 'doppeltes Anmelden aendert nichts');
  assert.ok(SC.listAll().length >= 8);
});

test('Runde 2: Zeichensatz "Lesbar" (mindestens 20 verschiedene Zeichen), Szenen nutzen ihn mit Zellhoehe 2, scharfen Mip-Stufen und Schwarzpunkt; Standard bleibt unberuehrt', () => {
  const D = require('../data.js').DotData, cs = D.CHARSETS.find(c => c[0] === 'lesbar');
  assert.ok(cs && new Set(Array.from(cs[2])).size >= 20, 'Zeichensatz');
  assert.strictEqual(D.CHARSETS[D.CHARSETS.length - 1][0], 'custom', 'Eigene bleibt am Ende');
  S16.SCENES.forEach(s => {
    const a = s.look.style.ascii;
    assert.strictEqual(a.set, 'lesbar'); assert.strictEqual(a.ar, 2); assert.ok(a.crisp > 0 && a.black > 0 && a.bold > 0, s.id);
    const w = 900 / a.cell; assert.ok(w >= 120 && w <= 160, s.id + ' Zeichen in der Breite ' + w);
  });
  const fs = require('fs'), sh = fs.readFileSync(require('path').join(__dirname, '..', 'engine.js'), 'utf8');
  assert.match(sh, /uAar: Math\.max\(1, Math\.min\(3, \+as\.ar \|\| 1\)\)/); assert.match(sh, /uAblk: Math\.max\(0, Math\.min\(0\.6, \+as\.black \|\| 0\)\)/);
});

test('Runde 3: Zellengrund aus dem Bild (bgImg), volle Zeichenfarbe (hue), hohe Zeichen (vz); neue Parameter hinter Standardwerten im Shader', () => {
  S16.SCENES.forEach(s => { const a = s.look.style.ascii; assert.ok(a.bgImg >= 0.8 && a.hue > 0 && a.vz > 0.4 && a.vz < 1 && a.black <= 0.06, s.id); });
  const fs = require('fs'), path = require('path'), sh = fs.readFileSync(path.join(__dirname, '..', 'shaders.js'), 'utf8'), en = fs.readFileSync(path.join(__dirname, '..', 'engine.js'), 'utf8');
  assert.match(en, /uAhue: Math\.max\(0, Math\.min\(1, \+as\.hue \|\| 0\)\)/); assert.match(en, /uAvz: Math\.max\(0\.4, Math\.min\(1, \+as\.vz \|\| 1\)\)/);
  assert.match(sh, /uAhue \* smoothstep/); assert.match(sh, /\(lp\.y - \.5\) \* uAvz/);
});

const OLD_HASH = {"nightroad0":"b8a4d5cb05","nightroad1.3":"4c4be9ba09","nightroad5.7":"81e53069a3","eye0":"c15a9cdfcd","eye1.3":"30780d6520","eye5.7":"0261e1ada2","xmastree0":"7cdb39b32f","xmastree1.3":"236d23d2c0","xmastree5.7":"6e5e5f5e1a","nightcity0":"de93bb4869","nightcity1.3":"5527a22c82","nightcity5.7":"443f0eaa3d"};
test('Runde 4: die vier alten Szenen zeichnen unveraendert (Pruefsumme der Zeichenbefehle wie vor dem Umbau)', () => {
  const crypto = require('crypto');
  OLD.forEach(k => [0, 1.3, 5.7].forEach(t => {
    const d = M.get(k), p = M.defaults(k), m = d.build(p, 3, 900, 1600), R = rec(); d.draw(R.ctx, m, p, 900, 1600, t, 1, M.groundEnv('night'));
    assert.strictEqual(crypto.createHash('md5').update(R.log.join('|')).digest('hex').slice(0, 10), OLD_HASH[k + t], k + ' t=' + t);
  }));
  OLD.concat(NEW).forEach(k => assert.strictEqual(M.code(k, 3, {}), M.code(k, 3, { loop: '', intro: '' }), k + ' Kennung bleibt ohne die versteckten Regler'));
});

const HASH6 = {}, HASH6_EXPECT = {"nightroad0":"b8a4d5cb05","nightroad1.3":"4c4be9ba09","nightroad5.7":"81e53069a3","eye0":"c15a9cdfcd","eye1.3":"30780d6520","eye5.7":"0261e1ada2","xmastree0":"7cdb39b32f","xmastree1.3":"236d23d2c0","xmastree5.7":"6e5e5f5e1a","nightcity0":"de93bb4869","nightcity1.3":"5527a22c82","nightcity5.7":"443f0eaa3d","fireplace0":"f4b1fdfbea","fireplace1.3":"1100006fb0","fireplace5.7":"8333a93e15","candle0":"90feae5506","candle1.3":"3366c156a6","candle5.7":"dff279ba74","snowglobe0":"2f8913b322","snowglobe1.3":"082eaa28df","snowglobe5.7":"0b2de99953","lighthouse0":"ca74a98814","lighthouse1.3":"a08f880d91","lighthouse5.7":"9916a94928","mothlamp0":"7eafe5029c","mothlamp1.3":"20b13a7b03","mothlamp5.7":"fb1e91eb38","fireworks0":"9fe52eab7c","fireworks1.3":"4293cbe712","fireworks5.7":"2bc0264962","sparkler0":"f0179aced6","sparkler1.3":"409c176a52","sparkler5.7":"28037e6a9f","clock0":"2e77d5755e","clock1.3":"11660e45a0","clock5.7":"66a5b241d0","rainwindow0":"368ebd9f75","rainwindow1.3":"6e68704298","rainwindow5.7":"85d565b862","campfire0":"2cfb7435a2","campfire1.3":"46cc2acb88","campfire5.7":"c1d60873a2"};
test('Runde 6: zwoelf Szenen zeichnen unveraendert, Motte und Feuerwerk mit bewusst neu gesetzter Pruefsumme', () => {
  const crypto = require('crypto');
  KINDS.filter(k => !['lakepier', 'hill', 'gardenwindow', 'xmasmarket', 'wintervillage', 'newyear', 'xmaseve', 'sleighride', 'adventwreath', 'toytrain', 'toyshop', 'cabin', 'snowcount', 'mothlights', 'moonmoth', 'giftmoth', 'newyearmoth', 'candlemoth', 'treemoth'].includes(k)).forEach(k => [0, 1.3, 5.7].forEach(t => {
    const d = M.get(k), p = M.defaults(k), m = d.build(p, 3, 900, 1600), R = rec(); d.draw(R.ctx, m, p, 900, 1600, t, 1, M.groundEnv('night'));
    const h = crypto.createHash('md5').update(R.log.join('|')).digest('hex').slice(0, 10);
    if (process.env.DUMP6) HASH6[k + t] = h; else assert.strictEqual(h, HASH6_EXPECT[k + t], k + ' t=' + t);
  }));
  if (process.env.DUMP6) console.log('HASH6=' + JSON.stringify(HASH6));
});

test('Runde 4: Schleifendauer 12 s (loop = "12") schliesst exakt, 8 s bleibt Standard; Aufbau-Einstieg (intro = "1") nur in den ersten 2 s', () => {
  KINDS.forEach(k => {
    const o = { loop: '12' }, t0 = shot(k, 3, 0, 900, 1600, o);
    assert.strictEqual(shot(k, 3, 12, 900, 1600, o), t0, k + ' 12 s: t = Periode');
    assert.strictEqual(shot(k, 3, 24, 900, 1600, o), t0, k + ' 12 s: t = 2 Perioden');
    assert.notStrictEqual(shot(k, 3, 8, 900, 1600, o), t0, k + ' 12 s: bei 8 s noch nicht geschlossen');
    assert.notStrictEqual(shot(k, 3, 6, 900, 1600, o), t0, k + ' 12 s: halbe Periode');
    assert.strictEqual(shot(k, 3, 8, 900, 1600, {}), shot(k, 3, 0, 900, 1600, {}), k + ' Standard 8 s');
    const iA = { intro: '1' }, base1 = shot(k, 3, 1, 900, 1600, {}), in1 = shot(k, 3, 1, 900, 1600, iA);
    assert.notStrictEqual(in1, base1, k + ' Aufbau aendert das Bild bei t = 1');
    assert.ok(in1.length > base1.length, k + ' Aufbau deckt Zellen ab');
    assert.strictEqual(shot(k, 3, 2.5, 900, 1600, iA), shot(k, 3, 2.5, 900, 1600, {}), k + ' nach 2 s ist der Aufbau vorbei');
    assert.strictEqual(shot(k, 3, 10, 900, 1600, iA), shot(k, 3, 2, 900, 1600, {}), k + ' Schleife danach unveraendert');
  });
  assert.strictEqual(L.periodOf({ loop: '12' }), 12); assert.strictEqual(L.periodOf({}), 8); assert.strictEqual(L.PERIOD, 8);
});

test('Runde 4: fuenf neue Szenen gueltig (ids, Erzeuger, Hochformat, Look wie die vier aus Runde 3), angehaengt', () => {
  assert.deepStrictEqual(S17.SCENES.map(s => s.id), ['kamin', 'kerze', 'schneekugel', 'leuchtturm', 'motte']);
  S17.SCENES.forEach(s => {
    assert.ok(SC.getAny(s.id), s.id); assert.ok(NEW.includes(s.kind)); const d = M.get(s.kind), a = s.look.style.ascii;
    assert.ok(s.label && s.sub); assert.strictEqual(s.fmt, 'story'); Object.keys(s.p).forEach(k => assert.ok(d.params.some(q => q.k === k)));
    assert.deepStrictEqual(Object.assign({}, a, { bgImg: S16.SCENES[0].look.style.ascii.bgImg }), S16.SCENES[0].look.style.ascii); assert.deepStrictEqual(s.look.anim, { play: true, loop: 8 });
  });
  assert.strictEqual(S16.SCENES.length, 4);
});

test('Runde 5: fuenf weitere Szenen (Feuerwerk, Wunderkerze, Uhr, Regenfenster, Lagerfeuer) gueltig, angehaengt, Look wie die vier aus Runde 3', () => {
  assert.deepStrictEqual(S18.SCENES.map(s => s.id), ['feuerwerk', 'wunderkerze', 'uhr', 'regenfenster', 'lagerfeuer']);
  S18.SCENES.forEach(s => {
    assert.ok(SC.getAny(s.id), s.id); assert.ok(NEW.includes(s.kind)); const d = M.get(s.kind);
    assert.ok(s.label && s.sub); assert.strictEqual(s.fmt, 'story'); Object.keys(s.p).forEach(k => assert.ok(d.params.some(q => q.k === k)));
    const base = S16.SCENES[0].look.style.ascii, a = s.look.style.ascii; ['set', 'cell', 'ar', 'crisp', 'vz', 'color'].forEach(k => assert.strictEqual(a[k], base[k], s.id + ' ' + k)); assert.deepStrictEqual(s.look.anim, { play: true, loop: 8 });
  });
  const ids = SC.listAll().map(s => s.id); assert.strictEqual(new Set(ids).size, ids.length, 'ids eindeutig'); assert.ok(ids.length >= 18);
});

test('Runde 5: Uhr - Sekundenzeiger tickt in 16 Schritten je 8 s (24 je 12 s) und steht am Schleifenende wieder am Anfang; Feuerwerk beginnt und endet im gleichen Himmel', () => {
  const t0 = shot('clock', 3, 0, 900, 1600), t1 = shot('clock', 3, 0.2, 900, 1600), t7 = shot('clock', 3, 7.9, 900, 1600);
  assert.notStrictEqual(t1, t0); assert.notStrictEqual(t7, t0); assert.strictEqual(shot('clock', 3, 8, 900, 1600), t0);
  assert.strictEqual(shot('clock', 3, 12, 900, 1600, { loop: '12' }), shot('clock', 3, 0, 900, 1600, { loop: '12' }));
  assert.strictEqual(shot('fireworks', 3, 8, 900, 1600), shot('fireworks', 3, 0, 900, 1600));
});

/* ---------- Runde 7: drei Landschaften mit Jahreszeiten-Regler ---------- */
const LAND = ['lakepier', 'hill', 'gardenwindow'], SEASON_WORD = ['spring', 'summer', 'autumn', 'winter'];
const landStats = (kind, t, over) => { globalThis.DotLab = { S: { make: {} } }; const d = M.get(kind), p = M.norm(kind, over || {}), m = d.build(p, 3, 900, 1600), R = rec(); d.draw(R.ctx, m, p, 900, 1600, t, 1, M.groundEnv('paper')); const st = globalThis.DotLab.S.make.stats; delete globalThis.DotLab; return st; };

test('Runde 7: drei Landschafts-Szenen gueltig (ids, Erzeuger, Hochformat, Tageslook), angehaengt, Regler season 0 bis 3 mit Standard Sommer', () => {
  assert.deepStrictEqual(S19.SCENES.map(s => s.id), ['seesteg', 'huegel', 'gartenfenster']);
  S19.SCENES.forEach((s, i) => {
    assert.strictEqual(s.kind, LAND[i]); assert.strictEqual(s.fmt, 'story'); assert.strictEqual(s.seed, 3); assert.ok(SC.getAny(s.id), s.id + ' angemeldet');
    assert.strictEqual(s.look.style.mode, 'ascii'); assert.strictEqual(s.look.anim.loop, 8); assert.ok(s.look.style.ascii.bgImg >= 0.8 && s.look.style.ascii.black <= 0.06);
    const d = M.get(s.kind), sp = d.params.find(q => q.k === 'season'); assert.ok(sp && sp.min === 0 && sp.max === 3 && sp.def === 1, s.id + ' season');
    assert.ok(d.params.some(q => q.k === 'seasonrun' && q.hidden), s.id + ' seasonrun versteckt');
    assert.strictEqual(M.code(s.kind, 3, {}), M.code(s.kind, 3, { loop: '', intro: '', seasonrun: '' }), s.id + ' Kennung bleibt ohne die versteckten Regler');
  });
  assert.strictEqual(SC.add(S19.SCENES), SC.EXTRA.length, 'doppeltes Anmelden aendert nichts');
});

test('Runde 7: Jahreszeiten - Farben unterscheiden sich messbar, Gleitwerte blenden weich, Mengen (Laub, Bluete, Schnee) stellen sich um', () => {
  const P = [0, 1, 2, 3].map(s => D.pal(s));
  ['skyTop', 'grass', 'leaf', 'water', 'hill1'].forEach(k => { for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) { const x = L.hex(P[a][k]), y = L.hex(P[b][k]); assert.ok(Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) > 25, k + ' ' + a + '/' + b); } });
  const mid = D.pal(1.5), a = L.hex(P[1].grass), b = L.hex(P[2].grass), c = L.hex(mid.grass);
  [0, 1, 2].forEach(i => assert.ok(c[i] >= Math.min(a[i], b[i]) - 1 && c[i] <= Math.max(a[i], b[i]) + 1, 'weich zwischen Sommer und Herbst'));
  assert.ok(P[0].blossom === 1 && P[1].blossom === 0 && P[2].fall === 1 && P[3].snow === 1 && P[3].leafAmt === 0 && P[1].leafAmt === 1);
  assert.ok(Math.abs(D.pal(0.5).blossom - 0.5) < 1e-9 && Math.abs(D.pal(2.5).snow - 0.5) < 1e-9);
  assert.deepStrictEqual([0, 1.4, 2.4, 3, 7, -2, NaN].map(v => D.seasonOf({ season: v }, 0)), [0, 1.4, 2.4, 3, 3, 1, 1]);
});

test('Runde 7: Landschaften schliessen die Schleife (8 und 12 s) in jeder Jahreszeit, Jahreszeit wirkt auf das Bild', () => {
  LAND.forEach(k => [0, 1, 2, 3].forEach(sv => {
    const o = { season: sv }, t0 = shot(k, 3, 0, 900, 1600, o);
    assert.strictEqual(shot(k, 3, 8, 900, 1600, o), t0, k + ' ' + sv + ' 8 s'); assert.notStrictEqual(shot(k, 3, 4, 900, 1600, o), t0, k + ' ' + sv + ' halbe Periode');
    const o12 = Object.assign({ loop: '12' }, o), u0 = shot(k, 3, 0, 900, 1600, o12); assert.strictEqual(shot(k, 3, 12, 900, 1600, o12), u0, k + ' ' + sv + ' 12 s'); assert.notStrictEqual(shot(k, 3, 8, 900, 1600, o12), u0, k + ' ' + sv + ' 12 s noch offen bei 8');
  }));
  LAND.forEach(k => { const a = [0, 1, 2, 3].map(sv => shot(k, 3, 0, 900, 1600, { season: sv })); assert.strictEqual(new Set(a).size, 4, k + ' vier verschiedene Bilder'); assert.notStrictEqual(shot(k, 3, 0, 900, 1600, { season: 1.5 }), a[1]); });
});

test('Runde 7: stats nach jedem Bild (window.DotLab.S.make.stats): echte Zaehler, aendern sich ueber die Zeit und mit season', () => {
  LAND.forEach(k => {
    const per = [0, 1, 2, 3].map(sv => landStats(k, 0, { season: sv }));
    per.forEach((st, i) => { assert.ok(st && st.season === SEASON_WORD[i], k + ' season-Wort ' + i); assert.strictEqual(st.seasonValue, i); Object.keys(st).forEach(f => { if (f !== 'season') assert.ok(Number.isFinite(st[f]) && st[f] >= 0 || f === 'boatAngleDeg', k + ' ' + f); }); });
    assert.ok(per[0].petals > 0 && per[0].snowflakes === 0 && per[0].fallingLeaves === 0, k + ' Fruehling: Bluetenblaetter');
    assert.ok(per[1].petals === 0 && per[1].snowflakes === 0 && per[1].fallingLeaves === 0, k + ' Sommer: nichts faellt');
    assert.ok(per[2].fallingLeaves > 0 && per[2].snowflakes === 0 && per[2].petals === 0, k + ' Herbst: Laub');
    assert.ok(per[3].snowflakes > 0 && per[3].leafClusters === 0 && per[3].fallingLeaves === 0, k + ' Winter: Schnee, kein Laub');
    assert.ok(per[1].leafClusters > per[0].leafClusters * 0.9 && per[1].leafClusters > 0, k + ' Laubmenge Sommer');
    const a = landStats(k, 0, { season: 1 }), b = landStats(k, 2.6, { season: 1 }), keys = Object.keys(a).filter(f => a[f] !== b[f]);
    assert.ok(keys.length >= 2 && keys.includes('windStrength'), k + ' Werte aendern sich ueber die Zeit: ' + keys.join(','));
    assert.ok(landStats(k, 0, { season: 1, wind: 0 }).windStrength === 0 && landStats(k, 0, { season: 1, wind: 1 }).windStrength > a.windStrength, k + ' Wind-Regler');
  });
  const sw = (k, t) => landStats(k, t, { season: 0 }); assert.ok(sw('lakepier', 0).boatAngleDeg !== sw('lakepier', 1).boatAngleDeg); assert.ok(sw('hill', 0).clothAngleDeg !== sw('hill', 1).clothAngleDeg); assert.ok(sw('gardenwindow', 0).curtainSwingDeg !== sw('gardenwindow', 1).curtainSwingDeg);
  assert.ok(Math.abs(landStats('lakepier', 1, { season: 1 }).boatAngleDeg) < 8);
});

test('Runde 7: seasonrun = "1" laesst die Jahreszeit ueber die Schleife von 0 bis 3 laufen (Schleife dann nicht nahtlos), Aufbau-Einstieg wie gehabt', () => {
  LAND.forEach(k => {
    const w = t => landStats(k, t, { seasonrun: '1' });
    assert.strictEqual(w(0).season, 'spring'); assert.strictEqual(w(2.7).season, 'summer'); assert.strictEqual(w(5.4).season, 'autumn'); assert.strictEqual(w(7.9).season, 'winter');
    assert.ok(Math.abs(w(4).seasonValue - 1.5) < 0.01 && Math.abs(w(2).seasonValue - 0.75) < 0.01, k + ' season laeuft linear');
    assert.notStrictEqual(shot(k, 3, 7.99, 900, 1600, { seasonrun: '1' }), shot(k, 3, 0, 900, 1600, { seasonrun: '1' }), k + ' Ende des Laufs ist nicht der Anfang');
    assert.strictEqual(landStats(k, 6, { seasonrun: '1', loop: '12' }).seasonValue, 1.5, k + ' 12 s: halbe Schleife');
    assert.notStrictEqual(shot(k, 3, 1, 900, 1600, { intro: '1' }), shot(k, 3, 1, 900, 1600, {}), k + ' Aufbau aendert das Bild bei t = 1'); assert.strictEqual(shot(k, 3, 2.5, 900, 1600, { intro: '1' }), shot(k, 3, 2.5, 900, 1600, {}), k + ' nach 2 s vorbei');
  });
});

/* ---------- Runde 8 (in Runde 9 als 20-s-Kreis umgebaut): Winter-Szenen mit Ablauf ---------- */
const stats8 = (kind, t, over) => { globalThis.DotLab = { S: { make: {} } }; const d = M.get(kind), p = M.norm(kind, over || {}), m = d.build(p, 3, 900, 1600), R = rec(); d.draw(R.ctx, m, p, 900, 1600, t, 1, M.groundEnv('night')); const st = globalThis.DotLab.S.make.stats; delete globalThis.DotLab; return st; };
const ST = { story: '1' };

test('Runde 8/9: Weihnachtsmarkt - Szene gueltig, Schleife schliesst (8 und 12 s), Aufbau, Regler', () => {
  const sc = S20.SCENES.find(s => s.id === 'weihnachtsmarkt'); assert.ok(sc && sc.kind === 'xmasmarket' && sc.fmt === 'story' && sc.seed === 3 && SC.getAny('weihnachtsmarkt'));
  assert.strictEqual(sc.look.style.mode, 'ascii'); assert.strictEqual(sc.look.anim.loop, 8); assert.ok(sc.look.style.ascii.bgImg >= 0.8 && sc.look.style.ascii.black <= 0.06);
  const d = M.get('xmasmarket'); assert.ok(d.params.some(q => q.k === 'story' && q.hidden)); assert.strictEqual(M.code('xmasmarket', 3, {}), M.code('xmasmarket', 3, { loop: '', intro: '', story: '' }));
  const t0 = shot('xmasmarket', 3, 0, 900, 1600); assert.strictEqual(shot('xmasmarket', 3, 8, 900, 1600), t0); assert.notStrictEqual(shot('xmasmarket', 3, 4, 900, 1600), t0);
  const u0 = shot('xmasmarket', 3, 0, 900, 1600, { loop: '12' }); assert.strictEqual(shot('xmasmarket', 3, 12, 900, 1600, { loop: '12' }), u0); assert.notStrictEqual(shot('xmasmarket', 3, 8, 900, 1600, { loop: '12' }), u0);
  assert.strictEqual(SC.add(S20.SCENES), SC.EXTRA.length); assert.ok(stats8('xmasmarket', 0, {}).lightsOn > 200, 'ohne Geschichte volles Leuchten');
});

test('Runde 9: Weihnachtsmarkt als Kreis - Lichter gehen an (Fenster, Buden, Girlanden, Baumkette, Stern) und im Rueckweg in umgekehrter Reihenfolge wieder aus', () => {
  const k = 'xmasmarket'; circle(k);
  const S = t => S9(k, t), imgs = [0, 5, 10, 15, 19.5].map(t => shot(k, 3, t, 900, 1600, ST)); assert.strictEqual(new Set(imgs).size, 5);
  assert.ok(S(0).lightsOn === 0 && S(0).windowsLit === 0 && S(0).treeLights === 0 && S(0).starLit === 0, 'Dunkel zu Beginn (Daemmerung)');
  assert.ok(S(5).windowsLit > 0 && S(5).lightsOn > 20 && S(10).lightsOn > S(5).lightsOn && S(15).lightsOn > S(10).lightsOn, 'lightsOn steigt'); assert.ok(S(10).treeLights === 0 && S(12.5).treeLights > 0 && S(12.5).treeLights < 50 && S(15).treeLights === 50 && S(15).starLit === 1);
  const lo = [16.2, 17, 17.8, 18.6, 19.4, 19.95].map(t => S(t).lightsOn); for (let i = 1; i < lo.length; i++) assert.ok(lo[i] <= lo[i - 1], 'Rueckweg nur abwaerts'); assert.ok(lo[0] > 200 && lo[5] === 0);
  const tl = [16.2, 17.5, 18.5, 19.5].map(t => S(t).treeLights); for (let i = 1; i < tl.length; i++) assert.ok(tl[i] <= tl[i - 1]); assert.ok(tl[0] === 50 || tl[0] > 40); assert.strictEqual(S(19.95).treeLights, 0, 'Kette von oben nach unten aus');
  assert.ok(S(15).snowflakes > 100 && S(15).people > 0 && S(15).steamPuffs > 0 && S(1).wheelAngleDeg !== S(2).wheelAngleDeg);
});

test('Runde 9: Winterdorf als Kreis - Szene gueltig, Schleife (8, 12 s), Polarlicht, Zug 9 bis 15 s, Fenster an und im Rueckweg aus', () => {
  const sc = S20.SCENES.find(s => s.id === 'winterdorf'); assert.ok(sc && sc.kind === 'wintervillage' && sc.fmt === 'story' && sc.seed === 3 && SC.getAny('winterdorf'));
  const k = 'wintervillage'; assert.ok(M.get(k).params.some(q => q.k === 'story' && q.hidden)); assert.strictEqual(M.code(k, 3, {}), M.code(k, 3, { loop: '', intro: '', story: '' }));
  const t0 = shot(k, 3, 0, 900, 1600); assert.strictEqual(shot(k, 3, 8, 900, 1600), t0); assert.notStrictEqual(shot(k, 3, 4, 900, 1600), t0); const u0 = shot(k, 3, 0, 900, 1600, { loop: '12' }); assert.strictEqual(shot(k, 3, 12, 900, 1600, { loop: '12' }), u0);
  assert.notStrictEqual(shot(k, 3, 1, 900, 1600, { intro: '1' }), shot(k, 3, 1, 900, 1600, {})); circle(k);
  const S = t => S9(k, t); assert.ok(S(0).windowsLit === 0 && S(0).auroraBands === 0 && S(0).stars === 0 && S(0).trainX === -1 && S(19.95).windowsLit === 0 && S(19.95).auroraBands === 0, 'Anfang = Ende');
  assert.ok(S(8).auroraBands === 4 && S(5).windowsLit > 0 && S(12).windowsLit > S(5).windowsLit, 'Polarlicht, Fenster');
  assert.ok(S(5).trainX === -1 && S(10).trainX > 0.5 && S(12).trainX < S(10).trainX && S(14.5).trainX < S(12).trainX && S(14.5).trainX < 0 && S(15.5).trainX === -1 && S(19).trainX === -1, 'Zug 9 bis 15 s von rechts nach links');
  assert.strictEqual(S(15.8).shootingStar, 1); assert.strictEqual(S(10).shootingStar, 0); assert.strictEqual(S(19).shootingStar, 0);
  const wl = [16.5, 17.5, 18.5, 19.5, 19.95].map(t => S(t).windowsLit); for (let i = 1; i < wl.length; i++) assert.ok(wl[i] <= wl[i - 1], 'Fenster im Rueckweg aus'); assert.ok(wl[0] > 10 && wl[4] === 0);
  assert.ok(stats8(k, 4, {}).trainX !== -1 || stats8(k, 3, {}).trainX !== -1, 'Schleife: Zug faehrt durch'); assert.ok(stats8(k, 3, {}).windowsLit >= 24 && stats8(k, 3, {}).auroraBands === 4);
  assert.ok(new Set([4, 6, 7.3].map(t => S(t).snowflakes + ':' + S(t).smokePuffs + ':' + S(t).stars)).size >= 2);
});

test('Runde 9: Silvester als Kreis - Szene gueltig, Schleife (8, 12 s), Uhr und Countdown, Mitternacht bei 10 s, Feuerwerk, Rueckweg (Rauch deckt die Uhr, Funken verglueht)', () => {
  const sc = S20.SCENES.find(s => s.id === 'silvester'); assert.ok(sc && sc.kind === 'newyear' && sc.fmt === 'story' && sc.seed === 3 && SC.getAny('silvester'));
  const k = 'newyear'; assert.ok(M.get(k).params.some(q => q.k === 'story' && q.hidden)); assert.strictEqual(M.code(k, 3, {}), M.code(k, 3, { loop: '', intro: '', story: '' }));
  const t0 = shot(k, 3, 0, 900, 1600); assert.strictEqual(shot(k, 3, 8, 900, 1600), t0); assert.notStrictEqual(shot(k, 3, 3, 900, 1600), t0); const u0 = shot(k, 3, 0, 900, 1600, { loop: '12' }); assert.strictEqual(shot(k, 3, 12, 900, 1600, { loop: '12' }), u0);
  assert.notStrictEqual(shot(k, 3, 1, 900, 1600, { intro: '1' }), shot(k, 3, 1, 900, 1600, {})); circle(k);
  const S = t => S9(k, t); assert.deepStrictEqual([0, 5, 9.5, 10, 15, 19.95].map(t => S(t).clock), ['23:59:50', '23:59:55', '23:59:59', '00:00:00', '00:00:00', '23:59:50'], 'Uhr; die Anzeige springt unter dem Rauch zurueck');
  assert.deepStrictEqual([0, 0.99, 1, 5, 9.5, 10, 19.9].map(t => S(t).countdown), [10, 10, 9, 5, 1, 0, 0]);
  for (let t = 0; t < 10; t += 0.5) assert.ok(S(t).bursts === 0 && S(t).rockets === 0, 'vor Mitternacht kein Feuerwerk ' + t);
  assert.ok(S(11).rockets > 0 && S(12).bursts > 0 && S(15).bursts >= 4 && S(15).sparks > S(12).sparks, 'Feuerwerk steigert sich');
  const bs = [17, 18, 19, 19.7, 19.95].map(t => S(t).bursts); for (let i = 1; i < bs.length; i++) assert.ok(bs[i] <= bs[i - 1]); assert.ok(bs[4] === 0 && S(19.95).sparks === 0 && S(19.95).rockets === 0, 'alle Funken verglueht');
  assert.ok(S(0).windowsLit === 0 && S(5).windowsLit > 100 && S(19.95).windowsLit === 0, 'Fenster an und wieder aus'); assert.ok(S(0).confetti === 0 && S(14).confetti > 0 && S(19.95).confetti === 0);
  assert.strictEqual(stats8(k, 3, {}).clock, '00:00:00'); assert.ok(stats8(k, 3, {}).bursts >= 5, 'Schleife: laufendes Feuerwerk'); assert.ok(stats8(k, 3, { fireworks: 0 }).bursts === 0 && stats8(k, 3, { confetti: 0 }).confetti === 0);
});

/* ---------- Runde 9: Geschichte als 20-s-Kreis (Bild 20 s = Bild 0 s), Bewegungen mit Periode 10 s ---------- */
const near = (a, b, eps) => { eps = eps || 0.06; if (a === b) return true; const x = a.split('|'), y = b.split('|'); if (x.length !== y.length) return false; for (let i = 0; i < x.length; i++) { if (x[i] === y[i]) continue; const p = x[i].split(/[:,=()]/), q = y[i].split(/[:,=()]/); if (p.length !== q.length) return false; for (let j = 0; j < p.length; j++) { if (p[j] === q[j]) continue; const n = +p[j], m = +q[j]; if (!(Number.isFinite(n) && Number.isFinite(m) && Math.abs(n - m) <= eps)) return false; } } return true; };
const circle = (k, extra) => {
  const o = Object.assign({ story: '1' }, extra || {}), sh = t => shot(k, 3, t, 900, 1600, o);
  assert.ok(near(sh(19.9999999), sh(0)), k + ': Zustand kurz vor 20 s gleich 0 s (alle Lichter und Bewegungsphasen)'); assert.strictEqual(sh(20), sh(0)); assert.strictEqual(sh(31.7), sh(11.7), k + ': Periode 20 s'); assert.strictEqual(sh(40), sh(0));
  assert.notStrictEqual(sh(10), sh(0)); assert.notStrictEqual(sh(5), sh(15)); assert.strictEqual(shot(k, 3, 8, 900, 1600, {}), shot(k, 3, 0, 900, 1600, {}), k + ': Schleife ohne story 8 s bleibt');
  const a = stats8(k, 19.9999999, o), b = stats8(k, 0, o); Object.keys(a).forEach(f => { if (['storyTime', 'wheelAngleDeg', 'countdown', 'laps'].includes(f)) return; if (typeof a[f] === 'number') assert.ok(Math.abs(a[f] - b[f]) < 0.2 * Math.max(1, Math.abs(b[f])) + 1.01 * (['snowflakes', 'smokePuffs', 'chimneys', 'stars', 'steamPuffs', 'sparks'].includes(f) ? 99 : 0), k + ' stats ' + f + ' ' + a[f] + ' / ' + b[f]); });
};
const S9 = (k, t, o) => stats8(k, t, Object.assign({ story: '1' }, o || {}));

test('Runde 9: Heiligabend - Szene gueltig, Kreis (20 s), Kerzen, Baumkette in Wellen, Stern, Geschenk, Rueckweg mit Ausblasen', () => {
  const sc = S21.SCENES.find(s => s.id === 'heiligabend'); assert.ok(sc && sc.kind === 'xmaseve' && sc.fmt === 'story' && sc.seed === 3 && SC.getAny('heiligabend'));
  const k = 'xmaseve'; assert.ok(M.get(k).params.some(q => q.k === 'story' && q.hidden)); assert.strictEqual(M.code(k, 3, {}), M.code(k, 3, { loop: '', intro: '', story: '' }));
  const t0 = shot(k, 3, 0, 900, 1600); assert.strictEqual(shot(k, 3, 8, 900, 1600), t0); assert.notStrictEqual(shot(k, 3, 1, 900, 1600), t0);
  const u0 = shot(k, 3, 0, 900, 1600, { loop: '12' }); assert.strictEqual(shot(k, 3, 12, 900, 1600, { loop: '12' }), u0);
  assert.notStrictEqual(shot(k, 3, 1, 900, 1600, { intro: '1' }), shot(k, 3, 1, 900, 1600, {})); circle(k);
  const S = t => S9(k, t); assert.deepStrictEqual([0, 3.5, 5, 6.5, 8].map(t => S(t).candlesLit), [0, 1, 2, 3, 4], 'Kerzen zuenden nacheinander');
  assert.ok(S(10).treeLights === 0 && S(12).treeLights > 0 && S(12).treeLights < 64 && S(14.5).treeLights >= 60 && S(15).starLit === 1 && S(16.4).starLit === 0, 'Kette in Wellen, Stern');
  assert.ok(S(12).gifts === 7 && S(15).gifts === 8 && S(19.5).gifts === 7);
  const lit = [16.5, 17.5, 18.4, 19.3, 19.9].map(t => S(t).candlesLit); for (let i = 1; i < lit.length; i++) assert.ok(lit[i] <= lit[i - 1], 'Kerzen gehen in umgekehrter Reihenfolge aus'); assert.ok(lit[0] === 4 && lit[4] === 0);
  assert.ok(S(19.5).treeLights < S(16.5).treeLights && S(19.9).treeLights === 0, 'Lichter gehen schlafen');
  assert.ok(S(1).flameHeight > 0 && S(1).snowflakes > 50 && Math.abs(S9(k, 0.3).pendulumDeg) <= 11.01, 'Pendel, Flamme, Schnee'); assert.ok(new Set([0.2, 0.5, 1.1, 2.3, 4.7].map(t => S(t).catTailDeg)).size >= 4);
  assert.strictEqual(stats8(k, 3, {}).candlesLit, 4); assert.strictEqual(stats8(k, 3, {}).gifts, 8); assert.ok(stats8(k, 3, { snow: 0 }).snowflakes === 0);
});

test('Runde 9: Schlittenflug - Szene gueltig, Kreis (20 s), Schlitten 6 bis 14 s, Fenster gehen an und im Rueckweg wieder aus', () => {
  const sc = S21.SCENES.find(s => s.id === 'schlittenflug'); assert.ok(sc && sc.kind === 'sleighride' && sc.fmt === 'story' && sc.seed === 3 && SC.getAny('schlittenflug'));
  const k = 'sleighride'; assert.ok(M.get(k).params.some(q => q.k === 'story' && q.hidden)); assert.strictEqual(M.code(k, 3, {}), M.code(k, 3, { loop: '', intro: '', story: '' }));
  const t0 = shot(k, 3, 0, 900, 1600); assert.strictEqual(shot(k, 3, 8, 900, 1600), t0); const u0 = shot(k, 3, 0, 900, 1600, { loop: '12' }); assert.strictEqual(shot(k, 3, 12, 900, 1600, { loop: '12' }), u0);
  assert.notStrictEqual(shot(k, 3, 1, 900, 1600, { intro: '1' }), shot(k, 3, 1, 900, 1600, {})); circle(k);
  const S = t => S9(k, t); assert.ok(S(5).sleighX === -1 && S(15).sleighX === -1 && S(19).sleighX === -1 && S(0).sleighX === -1, 'Schlitten nur 6 bis 14 s');
  const xs = [6.5, 8, 10, 12, 13.5].map(t => S(t).sleighX); for (let i = 1; i < xs.length; i++) assert.ok(xs[i] > xs[i - 1]); assert.ok(xs[0] < 0.1 && xs[4] > 0.9);
  const ys = [6.5, 10, 13.5].map(t => S(t).sleighY); assert.ok(ys[1] < ys[0] && ys[1] < ys[2]); assert.ok(S(10).reindeer === 6 && S(10).trailSparks > 20 && S(5).trailSparks === 0);
  assert.ok(S(0).windowsLit < S(8).windowsLit && S(8).windowsLit < S(12).windowsLit && S(12).windowsLit <= S(15).windowsLit, 'Fenster gehen mit dem Schlitten an');
  const wl = [15, 17.5, 18.5, 19.5, 19.95].map(t => S(t).windowsLit); for (let i = 1; i < wl.length; i++) assert.ok(wl[i] <= wl[i - 1]); assert.ok(wl[4] <= S(0).windowsLit + 2 && wl[0] > S(0).windowsLit + 30, 'Rueckweg: Fenster gehen wieder aus');
  assert.ok(S(1).stars > 50 && S(1).snowflakes > 50 && S(1).chimneys > 0); assert.strictEqual(stats8(k, 3, {}).sleighX, -1); assert.ok(stats8(k, 3, { snow: 0 }).snowflakes === 0 && stats8(k, 3, {}).windowsLit > 60);
});

test('Runde 9: Adventskranz - Szene gueltig, Kreis (20 s), Kerzen zuenden bei 2, 6, 10, 14 s, Windstoss loescht sie im Rueckweg, Regler candles', () => {
  const sc = S21.SCENES.find(s => s.id === 'adventskranz'); assert.ok(sc && sc.kind === 'adventwreath' && sc.fmt === 'story' && sc.seed === 3 && SC.getAny('adventskranz'));
  const k = 'adventwreath', d = M.get(k); assert.ok(d.params.some(q => q.k === 'story' && q.hidden) && d.params.find(q => q.k === 'candles').min === 1 && d.params.find(q => q.k === 'candles').max === 4 && d.params.find(q => q.k === 'candles').def === 4);
  assert.strictEqual(M.code(k, 3, {}), M.code(k, 3, { loop: '', intro: '', story: '' })); const t0 = shot(k, 3, 0, 900, 1600); assert.strictEqual(shot(k, 3, 8, 900, 1600), t0); const u0 = shot(k, 3, 0, 900, 1600, { loop: '12' }); assert.strictEqual(shot(k, 3, 12, 900, 1600, { loop: '12' }), u0);
  assert.notStrictEqual(shot(k, 3, 1, 900, 1600, { intro: '1' }), shot(k, 3, 1, 900, 1600, {})); circle(k);
  const S = t => S9(k, t); assert.deepStrictEqual([1, 3, 7, 11, 15].map(t => S(t).candlesLit), [0, 1, 2, 3, 4], 'Kerzen nacheinander');
  const lit = [16.5, 17.3, 18.2, 19.2, 19.9].map(t => S(t).candlesLit); for (let i = 1; i < lit.length; i++) assert.ok(lit[i] <= lit[i - 1]); assert.ok(lit[0] === 4 && lit[4] === 0 && S(0).glow === 0 && S(19.99).glow === 0, 'Rueckweg: alle aus, wie bei 0 s');
  const fh = [S(15.5).flameHeights, S(15.9).flameHeights]; assert.ok(fh[0].every(v => v > 0.04) && fh[0].some((v, i) => v !== fh[1][i]) && new Set(fh[0].map(v => Math.round(v * 1e5))).size >= 3, 'jede Flamme flackert eigenstaendig');
  assert.ok(S(5).glow < S(9).glow && S(9).glow < S(15).glow && S(2.5).waxDrops === 0 && S(15).waxDrops > 0 && S(19.95).waxDrops === 0, 'Lichtschein waechst, Wachs laeuft');
  [1, 2, 3, 4].forEach(n => assert.strictEqual(stats8(k, 3, { candles: n }).candlesLit, n, 'Regler candles ' + n)); assert.strictEqual(stats8(k, 3, {}).candlesLit, 4); assert.ok(stats8(k, 3, { snow: 0 }).snowflakes === 0 && stats8(k, 3, {}).snowflakes > 20);
  [1, 2, 3, 4].forEach(n => assert.notStrictEqual(shot(k, 3, 0, 900, 1600, { candles: n }), shot(k, 3, 0, 900, 1600, { candles: n === 4 ? 3 : n + 1 }))); assert.strictEqual(shot(k, 3, 8, 900, 1600, { candles: 2 }), shot(k, 3, 0, 900, 1600, { candles: 2 }));
});

/* ---------- Runde 10 ---------- */
test('Runde 10: Modellbahn - Szene gueltig, Schleife (8, 12 s), Kreis (20 s), Zug steht, faehrt an, zwei Runden, haelt wieder, Lichter und Kugelblitze', () => {
  const sc = S22.SCENES.find(s => s.id === 'modellbahn'); assert.ok(sc && sc.kind === 'toytrain' && sc.fmt === 'story' && sc.seed === 3 && SC.getAny('modellbahn'));
  const k = 'toytrain'; assert.ok(M.get(k).params.some(q => q.k === 'story' && q.hidden)); assert.strictEqual(M.code(k, 3, {}), M.code(k, 3, { loop: '', intro: '', story: '' }));
  const t0 = shot(k, 3, 0, 900, 1600); assert.strictEqual(shot(k, 3, 8, 900, 1600), t0); assert.notStrictEqual(shot(k, 3, 2, 900, 1600), t0); const u0 = shot(k, 3, 0, 900, 1600, { loop: '12' }); assert.strictEqual(shot(k, 3, 12, 900, 1600, { loop: '12' }), u0);
  assert.notStrictEqual(shot(k, 3, 1, 900, 1600, { intro: '1' }), shot(k, 3, 1, 900, 1600, {})); circle(k);
  const S = t => S9(k, t); assert.ok(S(0).speed === 0 && S(2.9).speed === 0 && S(0).signal === 'red' && S(2.9).signal === 'red' && S(0).laps === 0, 'Zug steht, Signal rot');
  assert.ok(S(4).signal === 'green' && S(4).speed > 0 && S(10).speed > S(4).speed && S(10).speed > S(15.5).speed && S(10).laps === 1 && S(17.2).laps === 2, 'Signal gruen, faehrt an, zwei Runden');
  assert.ok(S(17.2).speed < 1 && S(17.6).signal === 'red' && S(19.9).speed === 0 && Math.abs(S(19.9).trainAngleDeg - S(0).trainAngleDeg) < 0.5, 'haelt an derselben Stelle');
  assert.ok(S(0).treeLights === 0 && S(9).treeLights > 0 && S(9).treeLights < 40 && S(13).treeLights === 40 && S(19.9).treeLights === 0, 'Baumlichter an und im Rueckweg aus');
  assert.ok([6, 8, 10, 12].some(tm => S(tm).ballFlashes > 0), 'Kugeln blitzen im Scheinwerfer'); assert.ok(S(1).steamPuffs === 0 && S(8).steamPuffs > 0 && S(19.9).steamPuffs === 0 && S(8).wagons === 4 && S(8).ballFlashes >= 0, 'Dampf nur bei Fahrt');
  assert.notStrictEqual(stats8(k, 0, {}).trainAngleDeg, stats8(k, 2, {}).trainAngleDeg); assert.ok(stats8(k, 3, {}).speed > 0 && stats8(k, 3, {}).signal === 'green' && stats8(k, 3, {}).treeLights === 40 && stats8(k, 3, {}).steamPuffs > 0, 'Schleife: Zug faehrt, Lichter an');
  assert.ok(stats8(k, 3, { steam: 0 }).steamPuffs === 0);
});

test('Runde 10: Spielzeugladen - Szene gueltig, Schleife (8, 12 s), Kreis (20 s), Spielzeuge erwachen nacheinander und kommen im Rueckweg in umgekehrter Reihenfolge zur Ruhe', () => {
  const sc = S22.SCENES.find(s => s.id === 'spielzeugladen'); assert.ok(sc && sc.kind === 'toyshop' && sc.fmt === 'story' && sc.seed === 3 && SC.getAny('spielzeugladen'));
  const k = 'toyshop'; assert.ok(M.get(k).params.some(q => q.k === 'story' && q.hidden)); assert.strictEqual(M.code(k, 3, {}), M.code(k, 3, { loop: '', intro: '', story: '' }));
  const t0 = shot(k, 3, 0, 900, 1600); assert.strictEqual(shot(k, 3, 8, 900, 1600), t0); assert.notStrictEqual(shot(k, 3, 2, 900, 1600), t0); const u0 = shot(k, 3, 0, 900, 1600, { loop: '12' }); assert.strictEqual(shot(k, 3, 12, 900, 1600, { loop: '12' }), u0);
  assert.notStrictEqual(shot(k, 3, 1, 900, 1600, { intro: '1' }), shot(k, 3, 1, 900, 1600, {})); circle(k);
  const S = t => S9(k, t); assert.deepStrictEqual([0, 3, 5, 7, 9, 11, 12.5, 14, 15.5].map(t => S(t).toysAwake), [0, 1, 2, 3, 4, 5, 6, 7, 8], 'Spielzeuge erwachen nacheinander');
  const aw = [15.9, 17.3, 18.1, 18.9, 19.95].map(t => S(t).toysAwake); for (let i = 1; i < aw.length; i++) assert.ok(aw[i] <= aw[i - 1]); assert.ok(aw[0] === 8 && aw[4] === 0, 'Rueckweg');
  assert.ok(S(0).carouselAngleDeg === 0 && S(0).horseTiltDeg === 0 && S(0).robotSteps === 0, 'Ruhe zu Beginn'); assert.ok(new Set([6, 6.3, 6.9, 7.4].map(t => S(t).carouselAngleDeg)).size >= 3 && Math.abs(S(12.2).horseTiltDeg) <= 11.6 && new Set([5, 5.2, 5.5, 6].map(t => S(t).horseTiltDeg)).size >= 3);
  assert.ok(S(12).robotSteps > 0 && S(1).snowflakes > 50 && S(1).breathPuffs > 0 && stats8(k, 3, {}).toysAwake === 8 && stats8(k, 3, { snow: 0 }).snowflakes === 0);
});

test('Runde 10: Blockhuette - Szene gueltig, Schleife (8, 12 s), Kreis (20 s), Sturm, zweites Licht, Himmel reisst auf, Rueckweg', () => {
  const sc = S22.SCENES.find(s => s.id === 'blockhuette'); assert.ok(sc && sc.kind === 'cabin' && sc.fmt === 'story' && sc.seed === 3 && SC.getAny('blockhuette'));
  const k = 'cabin'; assert.ok(M.get(k).params.some(q => q.k === 'story' && q.hidden)); assert.strictEqual(M.code(k, 3, {}), M.code(k, 3, { loop: '', intro: '', story: '' }));
  const t0 = shot(k, 3, 0, 900, 1600); assert.strictEqual(shot(k, 3, 8, 900, 1600), t0); assert.notStrictEqual(shot(k, 3, 2, 900, 1600), t0); const u0 = shot(k, 3, 0, 900, 1600, { loop: '12' }); assert.strictEqual(shot(k, 3, 12, 900, 1600, { loop: '12' }), u0);
  assert.notStrictEqual(shot(k, 3, 1, 900, 1600, { intro: '1' }), shot(k, 3, 1, 900, 1600, {})); circle(k);
  const S = t => S9(k, t); assert.ok(S(10).windSpeed > 2.5 * S(0).windSpeed && S(10).windSpeed > S(5).windSpeed && S(19.95).windSpeed < S(10).windSpeed / 2 && S(5).windSpeed < S(10).windSpeed, 'Wind frischt zum Sturm auf und legt sich');
  assert.ok(S(0).windowsLit === 1 && S(12).windowsLit === 2 && S(19.95).windowsLit === 1, 'zweites Licht'); assert.ok(S(0).stars === 0 && S(14).stars > 50 && S(19.95).stars === 0, 'Himmel reisst auf, Rueckweg');
  const lanA = t => Math.max(...[0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9].map(d => Math.abs(S(t + d).lanternDeg))); assert.ok(lanA(10) > 2 * lanA(0), 'Laterne schwankt im Sturm'); assert.ok(S(10).treeBendDeg > 1.5 * S(0).treeBendDeg && S(10).treeBendDeg > 3);
  assert.ok(S(1).snowflakes > 80 && S(1).smokePuffs > 0 && stats8(k, 3, { snow: 0 }).snowflakes === 0 && stats8(k, 3, {}).windowsLit === 2 && stats8(k, 3, {}).stars > 50, 'Schleife: Himmel klar, zwei Fenster');
});

/* ---------- Runde 11: Erzaehl-Storys mit harten Schnitten ---------- */
const names = (k, tm, o) => shot(k, 3, tm, 900, 1600, o).split('|').map(c => c.replace(/-?\d+\.?\d*/g, n => String(Math.round(n / 50))));
const nameSim = (a, b) => { const x = {}, y = {}; a.forEach(c => { x[c] = (x[c] || 0) + 1; }); b.forEach(c => { y[c] = (y[c] || 0) + 1; }); let inter = 0, tot = 0; new Set(Object.keys(x).concat(Object.keys(y))).forEach(c => { inter += Math.min(x[c] || 0, y[c] || 0); tot += Math.max(x[c] || 0, y[c] || 0); }); return inter / tot; };
const storyChecks = (k, id, cuts, total, moods) => {
  const sc = S23.SCENES.find(s => s.id === id); assert.ok(sc && sc.kind === k && sc.fmt === 'story' && sc.seed === 3 && SC.getAny(id), id + ' Szene');
  assert.ok(M.get(k).params.some(q => q.k === 'story' && q.hidden)); assert.strictEqual(M.code(k, 3, {}), M.code(k, 3, { loop: '', intro: '', story: '' }));
  const all = [0].concat(cuts), S = tm => S9(k, tm);
  assert.deepStrictEqual(S(1).cuts, cuts, 'Schnittzeiten in stats.cuts'); assert.strictEqual(S(1).shotCount, all.length);
  all.forEach((c, i) => { assert.strictEqual(S(c + 0.01).shot, i + 1, 'Einstellung ab ' + c); assert.ok(S(c + 0.01).shotTime < 0.05); if (i > 0) { assert.strictEqual(S(c - 0.01).shot, i, 'vor dem Schnitt noch Einstellung ' + i); assert.strictEqual(typeof S(c + 0.5).mood, 'string'); } });
  assert.strictEqual(S(total - 0.01).shot, all.length); assert.strictEqual(S(total + 0.01).shot, 1, 'nach der Story harter Schnitt zurueck zu Einstellung 1');
  all.forEach((c, i) => { if (i === 0) return; const dur = c - all[i - 1], mid = all[i - 1] + dur * 0.5; assert.ok(dur >= 2 && dur <= 3.5, 'Einstellungslaenge ' + dur); const within = nameSim(names(k, mid, ST), names(k, mid + 0.034, ST)), cut = nameSim(names(k, c - 0.034, ST), names(k, c + 0.001, ST)); assert.ok(within >= 0.7 && cut <= 0.8 && cut < within - 0.2, id + ' Einstellung ' + i + ' innerhalb ' + within + ', Schnitt ' + cut); });
  assert.ok(all.length >= 7 && all.length <= 9 && total >= 20 && total <= 24);
  assert.deepStrictEqual(all.map((c, i) => S(c + 1.0).mood), moods, 'Stimmung je Einstellung');
  const t0 = shot(k, 3, 0, 900, 1600); assert.strictEqual(shot(k, 3, 8, 900, 1600), t0, 'ohne story: 8-s-Schleife'); assert.strictEqual(stats8(k, 5, {}).shot, 1); assert.notStrictEqual(shot(k, 3, 2, 900, 1600), t0);
  assert.notStrictEqual(shot(k, 3, 1, 900, 1600, { intro: '1' }), shot(k, 3, 1, 900, 1600, {})); assert.ok(stats8(k, 3, { snow: 0.2 }).snowflakes <= stats8(k, 3, { snow: 1 }).snowflakes);
  [...MF.MOODS].forEach(md => assert.ok(MF.moodDefaults(md)));
};
test('Runde 11: Motten-Figur (makemothfig.js) - Stimmungen, Zeichnen mit allen Zeichen, Schnittrechnung, Siebensegmentziffern', () => {
  assert.ok(MF.MOODS.length >= 10); const ctx = rec().ctx; MF.MOODS.forEach(md => ['none', 'question', 'exclaim', 'sweat', 'anger', 'heart', 'sparkle'].forEach(sg => MF.draw(ctx, { x: 100, y: 100, size: 300, mood: md, sign: sg, gaze: [0.5, -0.5], flap: 0.5, blink: 0.4, twitch: 1, cap: 1, bags: 1, scruff: 1, antenna: 'point', t: 1 })));
  const a = rec(), b = rec(); MF.draw(a.ctx, { x: 100, y: 100, size: 300, mood: 'wow', t: 0 }); MF.draw(b.ctx, { x: 100, y: 100, size: 300, mood: 'tired', t: 0 }); assert.notStrictEqual(a.log.join('|'), b.log.join('|'), 'Stimmungen sehen verschieden aus');
  const c = rec(), d = rec(); MF.draw(c.ctx, { x: 100, y: 100, size: 300, mood: 'wow', flap: 1 }); MF.draw(d.ctx, { x: 100, y: 100, size: 300, mood: 'wow', flap: 0.2 }); assert.notStrictEqual(c.log.join('|'), d.log.join('|'), 'Fluegelschlag aendert die Figur');
  const cuts = [0, 2.5, 5]; assert.deepStrictEqual([-1, 0, 2.49, 2.5, 4.99, 5, 7.4].map(tm => MF.shotOf(cuts, 7.5, tm).shot), [3, 1, 1, 2, 2, 3, 3]); assert.strictEqual(MF.shotOf(cuts, 7.5, 7.5).shot, 1); assert.ok(Math.abs(MF.shotOf(cuts, 7.5, 3.2).shotTime - 0.7) < 1e-9);
  const e = rec(); [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].forEach(n => MF.digit(e.ctx, 10, 10, 50, n, '#ffb040')); assert.ok(e.log.length > 50);
});
test('Runde 11: Schneezaehler - Story 22 s mit acht Einstellungen, Schnittzeiten, Zaehler und Tag 2', () => {
  const k = 'snowcount'; storyChecks(k, 'schneezaehler', [2.5, 5, 8, 11, 14, 17, 19.5], 22, ['determined', 'curious', 'wow', 'tired', 'wow', 'panic', 'stiff', 'sad']);
  const S = tm => S9(k, tm); assert.ok(S(1).counted === 0 && S(1).day === 1 && S(2.6).counted === 0 && S(4.5).counted === 1, 'Zaehler 0, dann 1');
  const c3 = [5.1, 5.8, 6.5, 7.2, 7.9].map(tm => S(tm).counted); for (let i = 1; i < c3.length; i++) assert.ok(c3[i] > c3[i - 1], 'Zaehler rast'); assert.ok(c3[0] >= 1 && c3[4] > 150 && c3[4] <= 213);
  assert.ok(S(9).counted >= 4812 && S(11.5).counted === 9997 && S(13.5).counted === 9998 && S(15.5).wind === 1 && S(18).counted === 0, 'vierstellig, 9997, 9998, Windstoss, 0'); assert.strictEqual(new Set([14.1, 14.3, 14.5, 14.7, 15.1].map(tm => S(tm).counted)).size >= 4, true, 'Zaehler flackert im Sturm');
  assert.ok(S(20).day === 2 && S(21).counted === 0 && S(1).day === 1 && S(18).day === 1, 'Tag 2 in der letzten Einstellung'); assert.ok(S(1).snowflakes > 40 && S(15.5).snowflakes > 40);
});
test('Runde 17: Lichtermotte - Stimme zuerst: 18 Bausteine, Zeiten-Eingabe, Ablenkungen, Zaehler 0/400 und 400/400, Spiralaugen', () => {
  const k = 'mothlights', LMOD = require('../makemothlights.js'); longChecks(k, 'lichtermotte', LMOD);
  const { S, lines, mid } = tlChecks(k, LMOD, 'lichtermotte-zeiten.json', ['ruhig', 'trocken', 'entschlossen', 'munter', 'verwirrt', 'trocken', 'entschlossen', 'vertraeumt', 'trocken', 'dringend', 'staunend', 'muede', 'besorgt', 'trocken', 'aufgeregt', 'staunend', 'vertraeumt', 'trocken']);
  assert.ok(S(1).lightsTotal === 400 && S(1).lightsOn === 0 && S(1).attempts === 0 && S(1).distraction === '', 'Start');
  assert.deepStrictEqual([5, 8, 11, 13].map(n => S(mid(n)).distraction), ['laterne', 'kerze', 'mond', 'kuehlschrank'], 'Ablenkungen'); assert.deepStrictEqual([5, 8, 11, 14].map(n => S(mid(n)).attempts), [1, 2, 3, 4], 'Versuche');
  const lo = []; for (let tm = 0.3; tm < LMOD.TOTAL; tm += 0.5) lo.push(S(tm).lightsOn); for (let i = 1; i < lo.length; i++) assert.ok(lo[i] >= lo[i - 1], 'Lichter nur mehr'); assert.strictEqual(S(mid(14)).lightsOn, 0, 'bis zum Versehen aus'); assert.strictEqual(S(mid(16)).lightsOn, 400); assert.strictEqual(S(mid(18)).lightsOn, 400); assert.strictEqual(S(mid(15) + 1.2).distraction, 'schalter');
  assert.ok(S(mid(17)).mood === 'hearts' && S(mid(18)).mood === 'stiff', 'Herzaugen, dann starr');
  const FIG = require('../makemothfig.js'); const pic = (o) => { const R = rec(); FIG.draw(R.ctx, Object.assign({ x: 100, y: 100, size: 200, t: 0.3 }, o)); return R.log.join('|'); }; assert.notStrictEqual(pic({ spiral: 1 }), pic({}), 'Spiralaugen zeichnen anders'); assert.notStrictEqual(pic({ spiral: 1, t: 0.1 }), pic({ spiral: 1, t: 0.4 }), 'Spirale dreht sich');
});

/* ---------- Runde 12: lange Erzaehl-Storys (60 s) ---------- */
const longChecks = (k, id, mod) => {
  const sc = S24.SCENES.concat(S23.SCENES).find(s => s.id === id); assert.ok(sc && sc.kind === k && sc.fmt === 'story' && sc.seed === 3 && SC.getAny(id), id + ' Szene'); assert.ok(M.get(k).params.some(q => q.k === 'story' && q.hidden)); assert.strictEqual(M.code(k, 3, {}), M.code(k, 3, { loop: '', intro: '', story: '' }));
  const all = mod.CUTS, cuts = all.slice(1), S = tm => S9(k, tm); assert.ok(all.length >= 20 && all.length <= 40, 'Einstellungen ' + all.length); assert.ok(mod.TOTAL >= 25 - 1e-6 && mod.TOTAL <= 66 + 1e-6, 'Laenge 25 bis 66 s');
  assert.deepStrictEqual(S(1).cuts.map(c => Math.round(c * 100)), cuts.map(c => Math.round(c * 100)), 'Schnittzeiten'); assert.strictEqual(S(1).shotCount, all.length);
  let sharp = 0; all.forEach((c, i) => { const dur = (all[i + 1] || mod.TOTAL) - c; assert.ok(dur >= 0.5 - 1e-9 && dur <= 3.5 + 1e-9, 'Dauer ' + dur); assert.strictEqual(S(c + 0.01).shot, i + 1); assert.ok(S(c + 0.01).shotTime < 0.05); assert.strictEqual(typeof S(c + 0.4).mood, 'string'); if (i > 0) { assert.strictEqual(S(c - 0.01).shot, i); const mid = all[i - 1] + (c - all[i - 1]) / 2, within = nameSim(names(k, mid, ST), names(k, mid + 0.034, ST)), cut = nameSim(names(k, c - 0.034, ST), names(k, c + 0.001, ST)); assert.ok(within >= 0.8 && cut < within, id + ' Einstellung ' + i + ': innerhalb ' + within + ', Schnitt ' + cut); if (cut <= 0.8) sharp++; } });
  assert.ok(sharp >= 0.6 * (all.length - 1), 'die meisten Schnitte springen deutlich: ' + sharp); assert.strictEqual(S(mod.TOTAL - 0.01).shot, all.length); assert.strictEqual(S(mod.TOTAL + 0.01).shot, 1, 'nach der Laenge harter Schnitt zurueck zu Einstellung 1');
  const t0 = shot(k, 3, 0, 900, 1600); assert.strictEqual(shot(k, 3, 8, 900, 1600), t0, 'ohne story: 8-s-Schleife'); assert.strictEqual(stats8(k, 5, {}).shot, 1); assert.notStrictEqual(shot(k, 3, 1, 900, 1600, { intro: '1' }), shot(k, 3, 1, 900, 1600, {})); assert.ok(stats8(k, 3, { snow: 0.2 }).snowflakes <= stats8(k, 3, { snow: 1 }).snowflakes);
  assert.strictEqual(new Set(all.map((c, i) => shot(k, 3, c + 0.5, 900, 1600, ST))).size, all.length, 'jede Einstellung sieht anders aus');
  /* Runde 14: Beat, Mottengroesse (mind. 25 % der Bildhoehe, echte Totalen hoechstens zwei und kuerzer als 2 s), Ziffern hoechstens 0,8 s */
  let ori = 0; all.forEach((c, i) => { const dur = (all[i + 1] || mod.TOTAL) - c, s = S(c + dur / 2); assert.ok(['setup', 'hit', 'reaction', 'travel'].includes(s.beat), 'beat ' + s.beat); if (s.mothHeight < 0.25) { ori++; assert.ok(dur < 2 && s.mothHeight >= 0.08, 'Totale kurz und mit Motte: Einstellung ' + (i + 1) + ' ' + s.mothHeight); } }); assert.ok(ori <= 2, 'hoechstens zwei Totalen: ' + ori); assert.ok(new Set(all.map((c, i) => S(c + 0.2).beat)).size === 4, 'alle vier Beats kommen vor');
};
/* Runde 17: gemeinsame Pruefung der Zeiten-Eingabe (Stimme zuerst) fuer weitere Storys */
const tlChecks = (k, mod, fileName, moods) => {   /* die Zeiten kommen aus mod.TIMELINE (eingebauter Standard); die Dateien unter marketing/ aendern sich mit der Stimme und sind nicht Teil des Tests */
  const S = (tm, o) => S9(k, tm, o), C = mod.CUTS, c3 = x => Math.round(x * 100);
  const file = mod.TIMELINE, lines = file.zeilen.map(z => [z.von, z.bis]), dauer = file.dauer, n = lines.length; void fileName;
  assert.deepStrictEqual(file.zeilen.map(z => z.stimmung), moods, 'Stimmungen wie Datei'); assert.ok(Math.abs(mod.TOTAL - dauer) < 1e-6, 'Standard gleich Datei: Dauer');
  const mk = (sc, miss) => JSON.stringify({ stimme: 'x', dauer: dauer * sc, zeilen: lines.slice(0, n - (miss || 0)).map((q, i) => ({ von: q[0] * sc, bis: q[1] * sc, stimmung: moods[i], text: 't' + i })) });
  const s1 = S(1); assert.strictEqual(s1.duration, dauer); assert.strictEqual(s1.timelineError, ''); assert.strictEqual(S(0.1).line, 1); assert.strictEqual(S(0.1).speaking, false); assert.strictEqual(S(1).speaking, true);
  lines.forEach((q, i) => { if (i) { assert.ok(C.some(c => Math.abs(c - q[0]) < 0.006), 'Schnitt bei von ' + q[0]); assert.strictEqual(S(q[0] + 0.01).line, i + 1); assert.ok(S(q[0] + 0.01).shotTime < 0.05); assert.strictEqual(S(q[0] - 0.01).line, i); } const m = (q[0] + q[1]) / 2; assert.strictEqual(S(m).line, i + 1); assert.strictEqual(S(m).speaking, true); assert.strictEqual(S(m).feel, moods[i], 'Stimmung Zeile ' + (i + 1)); });
  const T110 = { timeline: mk(1.1) }; assert.strictEqual(S(1, T110).duration, dauer * 1.1); assert.strictEqual(S(1, T110).timelineError, ''); lines.forEach((q, i) => { if (i) { const v = q[0] * 1.1; assert.strictEqual(S(v + 0.01, T110).line, i + 1); assert.ok(S(v + 0.01, T110).shotTime < 0.05); assert.ok(S(v + 0.01, T110).cuts.some(c => Math.abs(c - v) < 0.006)); } }); assert.strictEqual(S(1, T110).shotCount, C.length, 'gleiche Einstellungszahl');
  const T50 = { timeline: mk(0.5) }, all = [0].concat(S(1, T50).cuts); all.forEach((c, i) => { const d = (all[i + 1] === undefined ? dauer * 0.5 : all[i + 1]) - c; assert.ok(d >= 0.5 - 1e-6, 'Einstellung ' + (i + 1) + ' nur ' + d); }); C.forEach((c, i) => { const d = (C[i + 1] === undefined ? mod.TOTAL : C[i + 1]) - c; assert.ok(d >= 0.5 - 1e-9, 'Standard ' + d); });
  const bad = S(1, { timeline: mk(1, 1) }); assert.ok(bad.timelineError && new RegExp(String(n - 1)).test(bad.timelineError), 'Fehlermeldung ' + bad.timelineError); assert.deepStrictEqual(bad.cuts.map(c3), s1.cuts.map(c3), 'Rueckfall auf Standardzeiten'); assert.ok(S(1, { timeline: 'kein json{' }).timelineError.length > 0);
  const lst = JSON.stringify(lines.map((q, i) => ({ von: q[0], bis: q[1], stimmung: moods[i] }))); assert.strictEqual(S(1, { timeline: lst }).timelineError, '');
  return { S, lines, mid: i => (lines[i - 1][0] + lines[i - 1][1]) / 2 };
};
test('Runde 15: Mondmotte - Stimme zuerst: 26 Bausteine, Zeiten-Eingabe, Distanz, Versuche, Mond aus', () => {
  const k = 'moonmoth'; longChecks(k, 'mondmotte', MMOD); const S = (tm, o) => S9(k, tm, o), C = MMOD.CUTS, FEEL = require('../makemothfig.js');
  const TLD = require('../makemoonmoth.js'); const lines = [[0.3, 4.35], [4.6, 6.97], [7.42, 9.96], [10.16, 13.45], [13.75, 14.58], [14.83, 16.01], [16.51, 19.13], [19.48, 22.76], [23.01, 24.9], [25.4, 27.97], [28.17, 29.17], [29.32, 31.18], [31.68, 34.14], [34.44, 36.09], [36.64, 37.77], [38.27, 42.31], [42.61, 44.09], [44.24, 44.98], [45.38, 47.63], [47.98, 49.96], [50.46, 52.88], [53.38, 55.34], [55.64, 57.65], [58.25, 59.14], [59.74, 61.65], [61.95, 64.83]], dauer = 65.23, moods = ['ruhig', 'vertraeumt', 'trocken', 'trocken', 'munter', 'trocken', 'muede', 'stolz', 'trocken', 'aufgeregt', 'aufgeregt', 'trocken', 'stolz', 'besorgt', 'trocken', 'entschlossen', 'ruhig', 'laut', 'nervoes', 'sanft', 'staunend', 'verwirrt', 'dringend', 'trocken', 'munter', 'vertraeumt'];
  const mk = (sc, miss) => JSON.stringify({ stimme: 'x', dauer: dauer * sc, zeilen: lines.slice(0, lines.length - (miss || 0)).map((q, i) => ({ von: q[0] * sc, bis: q[1] * sc, stimmung: moods[i], text: 't' + i })) }), c3 = x => Math.round(x * 100);
  assert.ok(Math.abs(MMOD.TOTAL - dauer) < 1e-6 && TLD.CUTS.length >= 26, 'Standardlaenge 65,23 s');
  /* Standardzeiten: harter Schnitt genau an jedem von; Zeile, Stimmung, speaking, duration */
  const s1 = S(1); assert.strictEqual(s1.duration, dauer); assert.strictEqual(s1.timelineError, ''); assert.strictEqual(S(0.1).line, 1); assert.strictEqual(S(0.1).speaking, false); assert.strictEqual(S(1).speaking, true);
  lines.forEach((q, i) => { if (i) { assert.ok(C.some(c => Math.abs(c - q[0]) < 0.006), 'Schnitt bei von ' + q[0]); assert.strictEqual(S(q[0] + 0.01).line, i + 1); assert.ok(S(q[0] + 0.01).shotTime < 0.05); assert.strictEqual(S(q[0] - 0.01).line, i); } const m = (q[0] + q[1]) / 2; assert.strictEqual(S(m).line, i + 1); assert.strictEqual(S(m).speaking, true); assert.strictEqual(S(m).feel, moods[i], 'Stimmung Zeile ' + (i + 1)); });
  assert.strictEqual(S(4.5).speaking, false, 'Pause zwischen den Zeilen');
  /* verschobene Zeiten: alle Zeilen 10 % laenger, Schnitte wandern mit, gleiche Bausteinzahl */
  const T110 = { timeline: mk(1.1) }; assert.strictEqual(S(1, T110).duration, dauer * 1.1); assert.strictEqual(S(1, T110).timelineError, '');
  lines.forEach((q, i) => { if (i) { const v = q[0] * 1.1; assert.strictEqual(S(v + 0.01, T110).line, i + 1); assert.ok(S(v + 0.01, T110).shotTime < 0.05); assert.ok(S(v + 0.01, T110).cuts.some(c => Math.abs(c - v) < 0.006)); } }); assert.strictEqual(new Set(S(1, T110).cuts.map(c3)).size, S(1, T110).cuts.length);
  assert.strictEqual(S(1, T110).shotCount, C.length, 'gleiche Einstellungszahl'); assert.strictEqual(new Set([1, 2, 3, 4].map(x => S(x * 10, T110).line)).size, 4);
  /* kuerzere Zeilen: keine Einstellung unter 0,5 s (zusammenlegen statt zu kurz schneiden) */
  const T50 = { timeline: mk(0.5) }, cs = S(1, T50).cuts, all = [0].concat(cs); all.forEach((c, i) => { const d = (all[i + 1] === undefined ? dauer * 0.5 : all[i + 1]) - c; assert.ok(d >= 0.5 - 1e-6 || d >= 0.5 * 1.0 - 1e-6 || false, 'Einstellung ' + (i + 1) + ' nur ' + d); });
  C.forEach((c, i) => { const d = (C[i + 1] === undefined ? MMOD.TOTAL : C[i + 1]) - c; assert.ok(d >= 0.5 - 1e-9, 'Standard ' + d); });
  /* falsche Anzahl und unlesbar: Rueckfall auf den Standard, Fehler in stats.timelineError */
  const bad = S(1, { timeline: mk(1, 1) }); assert.ok(bad.timelineError && /25/.test(bad.timelineError), 'Fehlermeldung ' + bad.timelineError); assert.deepStrictEqual(bad.cuts.map(c3), s1.cuts.map(c3), 'Rueckfall auf Standardzeiten'); assert.strictEqual(bad.duration, dauer);
  assert.ok(S(1, { timeline: 'kein json{' }).timelineError.length > 0 && S(1, { timeline: '[]' }).timelineError.length > 0);
  /* Liste statt Datei; keys ordnen zu */
  const lst = JSON.stringify(lines.map((q, i) => ({ von: q[0], bis: q[1], stimmung: moods[i] }))); assert.strictEqual(S(1, { timeline: lst }).timelineError, ''); assert.strictEqual(S(1, { timeline: lst }).line, 1);
  /* Mimik: jede der 15 Stimmungen ist gesetzt und die Parameter unterscheiden sich; unbekannt = neutral */
  assert.strictEqual(FEEL.FEELS.length, 15); const sig = new Set(FEEL.FEELS.map(n => { const o = FEEL.feel(n, 0.3); assert.ok(o.mood, n); return JSON.stringify(o); })); assert.strictEqual(sig.size, 15, 'Ausdruecke unterscheiden sich'); assert.deepStrictEqual(FEEL.feel('gibtsnicht', 0), { mood: 'neutral' });
  /* Inhalt: Distanz, Versuche, Mond aus */
  const mid = n => (lines[n - 1][0] + lines[n - 1][1]) / 2;
  assert.ok(S(1).distanceKm === 384400 && S(1).moonOn === 1 && S(1).attempts === 0 && S(C[C.findIndex(c => c >= 13.75)] + 0.6).altitudeM > 0 && S(lines[5][0] + 1.2).altitudeM === 2 && S(lines[5][0] + 1.2).distanceKm === 384399.998, 'Distanz 384400, 2 m hoch, 384399.998');
  assert.deepStrictEqual([8, 10, 13, 16, 22].map(n => S(mid(n)).attempts), [1, 2, 3, 4, 4], 'Versuche'); const km = [S(C[C.findIndex(c => c >= 45.38)] + 0.5).distanceKm, S(C[C.findIndex(c => c >= 45.38)] + 2).distanceKm, S(mid(21)).distanceKm]; for (let i = 1; i < km.length; i++) assert.ok(km[i] < km[i - 1], 'Rakete naehert sich dem Mond ' + km);
  assert.ok(S(mid(22)).moonOn === 1 && S(mid(24)).moonOn === 0 && S(mid(24)).mood === 'wow', 'Mond aus'); assert.ok(S(mid(26)).mood === 'hearts', 'Herzaugen am Ende');
});
test('Runde 16: Geschenkmotte - Stimme zuerst: 24 Bausteine, Zeiten-Eingabe, Zaehler 399 und 400, Pullover', () => {
  const k = 'giftmoth'; longChecks(k, 'geschenkmotte', GMOD); const S = (tm, o) => S9(k, tm, o), C = GMOD.CUTS, FEEL = require('../makemothfig.js');
  const lines = [[0.3, 3.18], [3.48, 6.03], [6.43, 8.99], [9.34, 12.63], [12.98, 14.12], [14.42, 16.2], [16.7, 18.86], [19.11, 20.08], [20.58, 22.57], [22.97, 24.78], [25.08, 26.44], [26.94, 28.95], [29.15, 31.33], [31.53, 33.52], [33.72, 36.15], [36.35, 38.3], [38.7, 41.11], [41.61, 44.98], [45.38, 47.67], [48.02, 49.87], [50.37, 52.55], [53.05, 54.91], [55.51, 57.08], [57.58, 60.55]], dauer = 60.95, moods = ['ruhig', 'trocken', 'stolz', 'trocken', 'aufgeregt', 'besorgt', 'entschlossen', 'trocken', 'nervoes', 'stolz', 'verwirrt', 'munter', 'munter', 'munter', 'trocken', 'trocken', 'staunend', 'muede', 'verwirrt', 'sanft', 'aufgeregt', 'trocken', 'vertraeumt', 'ruhig'];
  const mk = (sc, miss) => JSON.stringify({ stimme: 'x', dauer: dauer * sc, zeilen: lines.slice(0, lines.length - (miss || 0)).map((q, i) => ({ von: q[0] * sc, bis: q[1] * sc, stimmung: moods[i], text: 't' + i })) }), c3 = x => Math.round(x * 100);
  const file = GMOD.TIMELINE; assert.strictEqual(file.zeilen.length, 24); file.zeilen.forEach((z, i) => { assert.ok(Math.abs(z.von - lines[i][0]) < 1e-9 && Math.abs(z.bis - lines[i][1]) < 1e-9 && z.stimmung === moods[i], 'Standardzeiten, Zeile ' + (i + 1)); });
  assert.ok(Math.abs(GMOD.TOTAL - dauer) < 1e-6); const s1 = S(1); assert.strictEqual(s1.duration, dauer); assert.strictEqual(s1.timelineError, ''); assert.strictEqual(S(0.1).line, 1); assert.strictEqual(S(0.1).speaking, false); assert.strictEqual(S(1).speaking, true);
  lines.forEach((q, i) => { if (i) { assert.ok(C.some(c => Math.abs(c - q[0]) < 0.006), 'Schnitt bei von ' + q[0]); assert.strictEqual(S(q[0] + 0.01).line, i + 1); assert.ok(S(q[0] + 0.01).shotTime < 0.05); assert.strictEqual(S(q[0] - 0.01).line, i); } const m = (q[0] + q[1]) / 2; assert.strictEqual(S(m).line, i + 1); assert.strictEqual(S(m).speaking, true); assert.strictEqual(S(m).feel, moods[i], 'Stimmung Zeile ' + (i + 1)); });
  const T110 = { timeline: mk(1.1) }; assert.strictEqual(S(1, T110).duration, dauer * 1.1); assert.strictEqual(S(1, T110).timelineError, ''); lines.forEach((q, i) => { if (i) { const v = q[0] * 1.1; assert.strictEqual(S(v + 0.01, T110).line, i + 1); assert.ok(S(v + 0.01, T110).shotTime < 0.05); assert.ok(S(v + 0.01, T110).cuts.some(c => Math.abs(c - v) < 0.006)); } }); assert.strictEqual(S(1, T110).shotCount, C.length, 'gleiche Einstellungszahl');
  const T50 = { timeline: mk(0.5) }, cs = S(1, T50).cuts, all = [0].concat(cs); all.forEach((c, i) => { const d = (all[i + 1] === undefined ? dauer * 0.5 : all[i + 1]) - c; assert.ok(d >= 0.5 - 1e-6, 'Einstellung ' + (i + 1) + ' nur ' + d); }); C.forEach((c, i) => { const d = (C[i + 1] === undefined ? GMOD.TOTAL : C[i + 1]) - c; assert.ok(d >= 0.5 - 1e-9, 'Standard ' + d); });
  const bad = S(1, { timeline: mk(1, 1) }); assert.ok(bad.timelineError && /23/.test(bad.timelineError), 'Fehlermeldung ' + bad.timelineError); assert.deepStrictEqual(bad.cuts.map(c3), s1.cuts.map(c3), 'Rueckfall auf Standardzeiten'); assert.ok(S(1, { timeline: 'kein json{' }).timelineError.length > 0);
  const lst = JSON.stringify(lines.map((q, i) => ({ von: q[0], bis: q[1], stimmung: moods[i] }))); assert.strictEqual(S(1, { timeline: lst }).timelineError, '');
  /* Inhalt: Zaehler (Geschenke und Gluehbirnen steigen gemeinsam), 399, 400, Pullover mit Loch */
  const mid = n => (lines[n - 1][0] + lines[n - 1][1]) / 2; let g = -1, b = -1; for (let tm = 0.3; tm < GMOD.TOTAL; tm += 0.7) { const s = S(tm); assert.ok(s.giftsDelivered >= g && s.lightBulbs >= b && s.giftsDelivered >= s.lightBulbs, 'Zaehler steigen gemeinsam ' + tm); g = s.giftsDelivered; b = s.lightBulbs; }
  assert.deepStrictEqual([1, 9, 10, 12, 13, 14, 15, 16, 17].map(n => S(mid(n)).giftsDelivered), [0, 0, 1, 2, 3, 4, 5, 6, 7], 'Geschenke je Zeile'); assert.ok(S(mid(18)).giftsDelivered >= 150 && S(lines[17][1] + 0.1).giftsDelivered === 399, 'Zaehler 399');
  assert.ok(S(mid(22)).giftsDelivered === 399 && S(mid(22)).sweaterHoles === 0 && S(lines[22][1] - 0.1).sweaterHoles === 1, 'Pullover ohne und mit Loch'); assert.ok(S(mid(24)).giftsDelivered === 400 && S(mid(24)).lightBulbs === 400 && S(mid(24)).houses === 400, 'Zaehler 400');
});

test('Runde 17: Silvestermotte - Stimme zuerst: 17 Bausteine, Zeiten-Eingabe, Funken, Hoehe, Feuerwerk, schlafen', () => {
  const k = 'newyearmoth'; longChecks(k, 'silvestermotte', NMOD);
  const { S, lines, mid } = tlChecks(k, NMOD, 'silvestermotte-zeiten.json', ['ruhig', 'trocken', 'staunend', 'aufgeregt', 'trocken', 'aufgeregt', 'trocken', 'entschlossen', 'besorgt', 'laut', 'nervoes', 'sanft', 'laut', 'staunend', 'muede', 'trocken', 'vertraeumt']);
  assert.ok(S(1).asleep === 1 && S(mid(2)).asleep === 0 && S(1).sparksChased === 0 && S(1).altitudeM === 0 && S(1).bursts === 0, 'schlaeft, dann wach'); assert.deepStrictEqual([4, 5, 6, 7].map(n => S(mid(n)).sparksChased), [0, 1, 1, 2], 'Funken gejagt');
  const alt = []; for (let tm = lines[9][0]; tm < lines[12][0]; tm += 0.4) alt.push(S(tm).altitudeM); for (let i = 1; i < alt.length; i++) assert.ok(alt[i] >= alt[i - 1], 'steigt'); assert.ok(alt[alt.length - 1] >= 1000 && S(mid(12)).altitudeM === 1200, 'Scheitelpunkt'); assert.strictEqual(S(mid(16)).altitudeM, 0, 'gelandet');
  let bu = -1; for (let tm = 0.3; tm < NMOD.TOTAL; tm += 0.7) { const b = S(tm).bursts; assert.ok(b >= bu, 'Feuerwerk zaehlt hoch'); bu = b; } assert.ok(S(mid(3)).bursts >= 10 && S(mid(13)).bursts > S(mid(12)).bursts, 'Explosion in Mottenform zaehlt');
  assert.ok(S(mid(17)).mood === 'hearts', 'Herzaugen am Ende');
});

test('Runde 18: Kerzenmotte - Stimme zuerst: 12 Bausteine, Zeiten-Eingabe, Kerzen, Wache, brennender Fuehler', () => {
  const k = 'candlemoth'; longChecks(k, 'kerzenmotte', KMOD);
  const { S, lines, mid } = tlChecks(k, KMOD, 'kerzenmotte-zeiten.json', ['ruhig', 'trocken', 'stolz', 'entschlossen', 'vertraeumt', 'nervoes', 'besorgt', 'dringend', 'trocken', 'staunend', 'muede', 'vertraeumt']);
  assert.ok(S(1).candlesLit === 3 && S(1).guardOn === 0 && S(1).antennaOnFire === 0, 'drei Kerzen, keine Wache'); assert.deepStrictEqual([1, 2, 3, 6, 10, 11, 12].map(n => S(mid(n)).guardOn), [0, 0, 1, 1, 1, 0, 0], 'Wache an und abgegeben');
  assert.deepStrictEqual([6, 7, 8, 10].map(n => S(mid(n)).antennaOnFire), [0, 1, 1, 0], 'Fuehler brennt'); assert.ok(S(lines[8][0] + 0.1).candlesLit === 3 && S(lines[9][0] + 0.05).candlesLit === 4 && S(mid(10)).candlesLit === 4 && S(mid(12)).candlesLit === 4, 'vier Flammen');
  let c = -1; for (let tm = 0.3; tm < KMOD.TOTAL; tm += 0.4) { const v = S(tm).candlesLit; assert.ok(v >= c, 'Flammen nur mehr'); c = v; } assert.ok(S(mid(12)).mood === 'hearts' || S(mid(12)).feel === 'vertraeumt');
});

test('Runde 18: Baummotte - Stimme zuerst: 15 Bausteine, Zeiten-Eingabe, Laufzeit, Katze, Hund, Baum faellt', () => {
  const k = 'treemoth'; longChecks(k, 'baummotte', TMOD);
  const { S, lines, mid } = tlChecks(k, TMOD, 'baummotte-zeiten.json', ['ruhig', 'stolz', 'besorgt', 'trocken', 'besorgt', 'trocken', 'stolz', 'vertraeumt', 'nervoes', 'trocken', 'besorgt', 'laut', 'sanft', 'trocken', 'munter']);
  assert.ok(S(1).uptimeS === 0 && S(1).treeUp === 1 && S(1).catLooking === 0, 'Start'); assert.strictEqual(S(mid(2)).uptimeS, 60, 'null Tage, null Stunden, eine Minute');
  let up = -1; for (let tm = lines[1][0]; tm < lines[11][0] + 0.3; tm += 0.3) { const v = S(tm).uptimeS; assert.ok(v >= up, 'Laufzeit steigt ' + tm); up = v; } assert.ok(S(mid(7)).uptimeS >= 9600 && S(mid(7)).uptimeS <= 10800, 'drei Stunden');
  assert.deepStrictEqual([3, 4, 5, 6, 11, 14].map(n => S(mid(n)).catLooking), [1, 1, 0, 0, 1, 1], 'Katze schaut'); assert.ok(S(lines[11][0] + 0.05).treeUp === 1 && S(lines[11][1] - 0.05).treeUp === 0 && S(mid(13)).treeUp === 0 && S(mid(13)).uptimeS === 0 && S(mid(15)).uptimeS === 0, 'Baum faellt, Zaehler null');
  assert.ok(S(mid(14)).feel === 'trocken' && S(mid(14)).mothHeight >= 1, 'Katze bildfuellend'); assert.ok(S(mid(8)).mood === 'hearts' || S(mid(8)).feel === 'vertraeumt');
});
