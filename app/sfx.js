/* Peppermoth - Stufe 15 S: Klangmodul. Kleine Oberflaechenklaenge, vollstaendig per Web Audio erzeugt
   (keine Audiodateien, nichts aus dem Netz). Charakter: Papier und Mechanik - gefiltertes Rauschen, weiches Ticken,
   kurze Sinus-/Dreieckstoene mit schnellem Abklingen, ein dezenter Fluegelschlag. Keine Melodien, keine Pieptoene.

   Oeffentlich (window.Sfx):
     Sfx.play(name)        spielt einen Klang; true, wenn er angenommen wurde (bekannt, an, nicht gedrosselt). Wirft nie.
     Sfx.setEnabled(bool)  Sfx.enabled      an/aus, gemerkt unter peppermoth.sfx.on
     Sfx.setVolume(0..1)   Sfx.volume       Lautstaerke, gemerkt unter peppermoth.sfx.vol
     Sfx.names             die dreizehn festen Namen
     Sfx.maxMs[name]       Laengenvorgabe je Klang in Millisekunden
     Sfx.render(name, o)   Promise<Float32Array>: den Klang ueber OfflineAudioContext rendern (Vorfuehrung, Messung)
     Sfx.measure(buf, sr)  {durMs, peakDb, dc, first, last} aus einem gerenderten Puffer
   Standard: AN mit Lautstaerke 0.35, bei prefers-reduced-motion: reduce AUS. Der AudioContext entsteht erst bei der
   ersten Nutzergeste (Autoplay-Regeln). Sfx.create(umgebung) baut eine eigene Instanz (fuer Tests unter Node). */
(function (root) {
  'use strict';

  var LS_ON = 'peppermoth.sfx.on', LS_VOL = 'peppermoth.sfx.vol';
  var DEFAULT_VOL = 0.35;
  var MIN_GAP = 40;            /* ms: derselbe Klang hoechstens alle 40 ms */
  var GAP_OVERRIDE = { tick: 60 };   /* Reglerraste: beim Ziehen kein Dauerfeuer */
  var MAX_VOICES = 6;          /* gleichzeitig laufende Klaenge */

  var NAMES = ['tap', 'toggle-on', 'toggle-off', 'tick', 'open', 'close', 'pick', 'drop', 'undo', 'redo',
    'export-done', 'error', 'moth'];

  /* ---------- Bausteine (arbeiten auf jedem BaseAudioContext, auch Offline) ---------- */
  function noiseBuf(c) {
    if (c.__pmNoise) return c.__pmNoise;
    var sr = c.sampleRate, n = Math.floor(sr * 0.7), b = c.createBuffer(1, n, sr), d = b.getChannelData(0);
    var s = 12345;   /* fester Startwert: gleiche Rauschform in jeder Sitzung */
    for (var i = 0; i < n; i++) { s = (s * 1664525 + 1013904223) >>> 0; d[i] = (s / 4294967296) * 2 - 1; }
    c.__pmNoise = b;
    return b;
  }
  /* Huellkurve: 0 -> peak (Anstieg att), exponentiell fast bis 0, am Ende linear auf exakt 0: kein Knacken. */
  function envelope(p, t, peak, att, dur) {
    var endExp = Math.max(t + att + 0.002, t + dur - 0.004);
    p.setValueAtTime(0, t);
    p.linearRampToValueAtTime(peak, t + att);
    p.exponentialRampToValueAtTime(Math.max(peak * 0.002, 1e-5), endExp);
    p.linearRampToValueAtTime(0, t + dur);
  }
  /* o: type, f, f2, q, at (Startversatz), att, dur, gain */
  function noise(c, out, t0, o, rnd) {
    var t = t0 + (o.at || 0), dur = o.dur;
    var src = c.createBufferSource(); src.buffer = noiseBuf(c);
    var f = c.createBiquadFilter(); f.type = o.type || 'bandpass'; f.Q.value = o.q || 1;
    f.frequency.setValueAtTime(o.f, t);
    if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + dur);
    var g = c.createGain(); envelope(g.gain, t, o.gain, o.att || 0.003, dur);
    src.connect(f); f.connect(g); g.connect(out);
    src.start(t, rnd() * 0.45); src.stop(t + dur + 0.01);
    return t + dur;
  }
  function tone(c, out, t0, o) {
    var t = t0 + (o.at || 0), dur = o.dur;
    var osc = c.createOscillator(); osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f, t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + dur * 0.85);
    var g = c.createGain(); envelope(g.gain, t, o.gain, o.att || 0.004, dur);
    osc.connect(g); g.connect(out);
    osc.start(t); osc.stop(t + dur + 0.01);
    return t + dur;
  }

  /* ---------- Klaenge: { max: Millisekunden, build(c, out, t, v, rnd) } ----------
     v ist der Tonhoehenfaktor (1 +- 3 %). Pegel je Baustein so, dass die Summe deutlich unter -6 dBFS bleibt. */
  /* Freigabe R5: Pegelangleichung je Klang in dB (gemessen mit _test/freigabe/R5/klang.js: lauteste 50 ms aller Klaenge innerhalb von 12 dB, Spitze unter -1 dBFS) */
  var TRIM = { tick: 14, moth: 6, tap: 4, close: 1.5, error: -3 };
  function buildSound(name, c, out, t, v, r) {
    if (TRIM[name]) { var g = c.createGain(); g.gain.value = Math.pow(10, TRIM[name] / 20); g.connect(out); out = g; }
    DEF[name].build(c, out, t, v, r);
  }
  var DEF = {
    'tap': { max: 70, build: function (c, o, t, v, r) {
      noise(c, o, t, { f: 2600 * v, q: 1.4, att: 0.002, dur: 0.035, gain: 0.26 }, r);
      tone(c, o, t, { f: 480 * v, f2: 330 * v, att: 0.003, dur: 0.06, gain: 0.2 });
    } },
    'toggle-on': { max: 140, build: function (c, o, t, v, r) {
      noise(c, o, t, { type: 'highpass', f: 3500 * v, q: 0.7, att: 0.002, dur: 0.015, gain: 0.1 }, r);
      tone(c, o, t, { type: 'triangle', f: 660 * v, att: 0.004, dur: 0.06, gain: 0.2 });
      tone(c, o, t, { type: 'triangle', f: 990 * v, at: 0.05, att: 0.004, dur: 0.08, gain: 0.18 });
    } },
    'toggle-off': { max: 150, build: function (c, o, t, v, r) {
      noise(c, o, t, { type: 'highpass', f: 3000 * v, q: 0.7, att: 0.002, dur: 0.015, gain: 0.1 }, r);
      tone(c, o, t, { type: 'triangle', f: 880 * v, att: 0.004, dur: 0.06, gain: 0.18 });
      tone(c, o, t, { type: 'triangle', f: 560 * v, at: 0.05, att: 0.004, dur: 0.09, gain: 0.2 });
    } },
    'tick': { max: 35, build: function (c, o, t, v, r) {
      noise(c, o, t, { type: 'highpass', f: 3800 * v, q: 0.7, att: 0.001, dur: 0.014, gain: 0.26 }, r);
      tone(c, o, t, { f: 1900 * v, att: 0.001, dur: 0.02, gain: 0.1 });
    } },
    'open': { max: 190, build: function (c, o, t, v, r) {
      noise(c, o, t, { f: 800 * v, f2: 2800 * v, q: 1.1, att: 0.045, dur: 0.15, gain: 0.3 }, r);
      tone(c, o, t, { type: 'triangle', f: 360 * v, f2: 520 * v, at: 0.03, att: 0.01, dur: 0.09, gain: 0.12 });
    } },
    'close': { max: 150, build: function (c, o, t, v, r) {
      noise(c, o, t, { f: 2400 * v, f2: 700 * v, q: 1.1, att: 0.02, dur: 0.12, gain: 0.28 }, r);
      tone(c, o, t, { type: 'triangle', f: 440 * v, f2: 300 * v, att: 0.008, dur: 0.08, gain: 0.12 });
    } },
    'pick': { max: 120, build: function (c, o, t, v, r) {
      noise(c, o, t, { f: 3000 * v, q: 1.2, att: 0.002, dur: 0.02, gain: 0.14 }, r);
      tone(c, o, t, { f: 620 * v, att: 0.004, dur: 0.1, gain: 0.24 });
      tone(c, o, t, { f: 1240 * v, att: 0.003, dur: 0.06, gain: 0.07 });
    } },
    'drop': { max: 230, build: function (c, o, t, v, r) {
      tone(c, o, t, { f: 170 * v, f2: 90 * v, att: 0.004, dur: 0.11, gain: 0.34 });
      noise(c, o, t, { type: 'lowpass', f: 700, q: 0.7, att: 0.003, dur: 0.09, gain: 0.28 }, r);
      noise(c, o, t, { f: 2000 * v, f2: 1200 * v, q: 0.9, at: 0.035, att: 0.02, dur: 0.13, gain: 0.15 }, r);
    } },
    'undo': { max: 140, build: function (c, o, t, v, r) {
      noise(c, o, t, { f: 2200 * v, q: 1.2, att: 0.002, dur: 0.03, gain: 0.14 }, r);
      tone(c, o, t, { f: 720 * v, f2: 480 * v, att: 0.004, dur: 0.07, gain: 0.2 });
      tone(c, o, t, { f: 520 * v, f2: 360 * v, at: 0.06, att: 0.004, dur: 0.07, gain: 0.15 });
    } },
    'redo': { max: 140, build: function (c, o, t, v, r) {
      noise(c, o, t, { f: 2200 * v, q: 1.2, att: 0.002, dur: 0.03, gain: 0.14 }, r);
      tone(c, o, t, { f: 480 * v, f2: 720 * v, att: 0.004, dur: 0.07, gain: 0.2 });
      tone(c, o, t, { f: 360 * v, f2: 520 * v, at: 0.06, att: 0.004, dur: 0.07, gain: 0.15 });
    } },
    'export-done': { max: 400, build: function (c, o, t, v, r) {
      /* der schoenste: weiches Anklopfen, dann ein einziger glasiger Ton mit Obertoenen, lang ausklingend */
      noise(c, o, t, { f: 2400 * v, q: 1.3, att: 0.002, dur: 0.02, gain: 0.16 }, r);
      tone(c, o, t, { type: 'triangle', f: 392 * v, att: 0.008, dur: 0.2, gain: 0.1 });
      tone(c, o, t, { f: 784 * v, att: 0.006, dur: 0.37, gain: 0.2 });
      tone(c, o, t, { f: 1568 * v, att: 0.004, dur: 0.26, gain: 0.08 });
      tone(c, o, t, { f: 2352 * v, att: 0.004, dur: 0.15, gain: 0.04 });
    } },
    'error': { max: 240, build: function (c, o, t, v, r) {
      noise(c, o, t, { type: 'lowpass', f: 400, q: 0.7, att: 0.003, dur: 0.08, gain: 0.2 }, r);
      tone(c, o, t, { type: 'triangle', f: 150 * v, f2: 105 * v, att: 0.006, dur: 0.12, gain: 0.3 });
      tone(c, o, t, { type: 'triangle', f: 112 * v, f2: 80 * v, at: 0.1, att: 0.006, dur: 0.12, gain: 0.26 });
    } },
    'moth': { max: 170, build: function (c, o, t, v, r) {
      /* zwei sehr kurze Fluegelschlaege, der zweite leiser */
      noise(c, o, t, { f: 650 * v, q: 0.8, att: 0.012, dur: 0.07, gain: 0.22 }, r);
      noise(c, o, t, { type: 'highpass', f: 2500 * v, q: 0.7, att: 0.008, dur: 0.05, gain: 0.05 }, r);
      noise(c, o, t, { f: 600 * v, q: 0.8, at: 0.075, att: 0.012, dur: 0.07, gain: 0.17 }, r);
    } }
  };

  /* Master-Kette: Gain(Lautstaerke) -> Hochpass 30 Hz (kein Gleichanteil) -> Kompressor als sanfter Limiter -> Ausgang */
  function buildMaster(c, vol) {
    var gain = c.createGain(); gain.gain.value = vol;
    var hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 30; hp.Q.value = 0.707;
    var comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 8;
    comp.attack.value = 0.002; comp.release.value = 0.12;
    gain.connect(hp); hp.connect(comp); comp.connect(c.destination);
    return { input: gain, gain: gain };
  }

  function measure(buf, sr) {
    var n = buf.length, peak = 0, sum = 0, last = -1, i, a;
    for (i = 0; i < n; i++) {
      a = Math.abs(buf[i]); sum += buf[i];
      if (a > peak) peak = a;
      if (a > 0.001) last = i;   /* -60 dBFS: ab hier gilt der Klang als zu Ende */
    }
    return {
      durMs: (last + 1) / sr * 1000,
      peakDb: peak > 0 ? 20 * Math.log10(peak) : -Infinity,
      dc: n ? sum / n : 0,
      first: n ? buf[0] : 0,
      last: n ? buf[n - 1] : 0
    };
  }

  /* ---------- Instanz ---------- */
  function create(env) {
    env = env || {};
    var storage = null;
    try { storage = env.localStorage || null; } catch (e) { storage = null; }
    function now() { return env.now ? env.now() : (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()); }
    function reduced() {
      try { return !!(env.matchMedia && env.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
    }
    function lsGet(k) { try { return storage ? storage.getItem(k) : null; } catch (e) { return null; } }
    function lsSet(k, v) { try { if (storage) storage.setItem(k, v); } catch (e) { /* ignore */ } }

    var enabled, volume;
    (function loadSettings() {
      var on = lsGet(LS_ON), vol = lsGet(LS_VOL), n;
      enabled = on === '1' ? true : on === '0' ? false : !reduced();
      n = vol === null || vol === '' ? NaN : parseFloat(vol);
      volume = isFinite(n) ? Math.min(1, Math.max(0, n)) : DEFAULT_VOL;
    })();

    var ctx = null, master = null, last = {}, voices = [], unlockBound = false;

    function ensureCtx() {
      if (ctx) return ctx;
      try {
        var AC = env.AudioContext || env.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC({ latencyHint: 'interactive' });
        master = buildMaster(ctx, volume);
      } catch (e) { ctx = null; master = null; }
      return ctx;
    }
    function bindUnlock() {
      var d = env.document;
      if (unlockBound || !d || !d.addEventListener) return;
      unlockBound = true;
      var go = function () {
        try { if (enabled) { var c = ensureCtx(); if (c && c.state === 'suspended') c.resume(); } } catch (e) { /* still */ }
      };
      ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) {
        try { d.addEventListener(ev, go, { capture: true, passive: true }); } catch (e) { /* still */ }
      });
    }

    var api = {
      names: NAMES.slice(),
      maxMs: {},
      setEnabled: function (on) {
        enabled = !!on; lsSet(LS_ON, enabled ? '1' : '0');
        if (enabled) { bindUnlock(); }
        return enabled;
      },
      setVolume: function (v) {
        var n = parseFloat(v);
        if (!isFinite(n)) return volume;
        volume = Math.min(1, Math.max(0, n)); lsSet(LS_VOL, String(volume));
        try { if (master && ctx) master.gain.gain.setTargetAtTime(volume, ctx.currentTime, 0.02); } catch (e) { /* still */ }
        return volume;
      },
      /* true, wenn der Klang angenommen wurde (bekannt, an, nicht gedrosselt); ob Audio verfuegbar ist, bleibt still */
      play: function (name) {
        try {
          if (!enabled || !DEF.hasOwnProperty(name)) return false;
          var t = now(), gap = GAP_OVERRIDE[name] || MIN_GAP;
          if (last[name] !== undefined && t - last[name] < gap) return false;
          var i = voices.length;
          while (i--) if (voices[i] <= t) voices.splice(i, 1);
          if (voices.length >= MAX_VOICES) return false;
          last[name] = t;
          voices.push(t + DEF[name].max);
          var c = ensureCtx();
          if (!c) return true;
          if (c.state === 'suspended' && c.resume) c.resume();
          var v = 1 + (Math.random() * 2 - 1) * 0.03;
          buildSound(name, c, master.input, c.currentTime + 0.005, v, Math.random);
          return true;
        } catch (e) { return false; }
      },
      /* Renderhilfe: Klang ueber OfflineAudioContext, mit der echten Master-Kette, ohne Zufall (v = 1) */
      render: function (name, o) {
        o = o || {};
        var OAC = env.OfflineAudioContext || env.webkitOfflineAudioContext;
        if (!OAC || !DEF.hasOwnProperty(name)) return Promise.reject(new Error('render nicht moeglich'));
        var sr = o.sampleRate || 44100, vol = o.volume === undefined ? 1 : o.volume;
        var tail = o.tailMs === undefined ? 120 : o.tailMs;
        var len = Math.ceil(sr * (DEF[name].max + tail) / 1000);
        var c = new OAC(1, len, sr), m = buildMaster(c, vol), s = 7;
        var rnd = function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
        buildSound(name, c, m.input, 0.002, o.pitch || 1, rnd);
        return c.startRendering().then(function (b) { return b.getChannelData(0); });
      },
      measure: measure
    };
    NAMES.forEach(function (n) { api.maxMs[n] = DEF[n].max; });
    Object.defineProperty(api, 'enabled', { get: function () { return enabled; }, enumerable: true });
    Object.defineProperty(api, 'volume', { get: function () { return volume; }, enumerable: true });
    api.create = create;
    if (enabled) bindUnlock();
    return api;
  }

  var inst = create(root.window === root || (typeof window !== 'undefined' && root === window) ? {
    localStorage: (function () { try { return root.localStorage; } catch (e) { return null; } })(),
    matchMedia: root.matchMedia ? root.matchMedia.bind(root) : null,
    AudioContext: root.AudioContext, webkitAudioContext: root.webkitAudioContext,
    OfflineAudioContext: root.OfflineAudioContext, webkitOfflineAudioContext: root.webkitOfflineAudioContext,
    document: root.document
  } : {});

  if (typeof module !== 'undefined' && module.exports) module.exports = inst;
  else root.Sfx = inst;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
