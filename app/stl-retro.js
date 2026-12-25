'use strict';
/* i18n-done (Stufe 15 B4): Stil- und Belegungsnamen: Namen und Beschriftungen stehen als Daten (Schluessel) auf Deutsch, die Anzeige uebersetzt sie; englische Eintraege in lang/en-g4.js */
/* DOT LAB - Stufe 11: Stil-Paket "retro" (Y2K, Bildschirm, Pixel, Geraete-Aesthetik). Block C.
   Aufbau wie alle stl-*.js: erst neue Belegungen per KIT.addPresets (IDs mit Praefix "rt-", je Fach eindeutig), dann die Looks in LOOKS (D.STYLE_PACKS.retro);
   stile.js haengt die Liste an D.KIT_LOOKS an. Jeder Look { name, kit, adj?, needs?, fam, stil, mood }.
   Alle Looks sind Foto-Looks (Quelle bleibt das Foto), am Objekt-Testbild (img19) und an der Landschaft (img102) angesehen, Gegenprobe hell (img104). */
(function (root) {
  const D = root.DotData || (typeof require !== 'undefined' ? require('./data.js').DotData : null);
  if (!D) return;
  const KIT = root.DotKit || (typeof require !== 'undefined' ? require('./kit.js') : null);
  /* Effekt-Eintrag mit Standardwerten (Effekte aus spaeter geladenen Modulen haben im Node-Test noch keine Definition: dann nur die genannten Werte) */
  const fx = (id, p) => ({ id, on: true, p: Object.assign(D.fxDef && D.fxDef(id) ? D.fxDefaults(id) : {}, p || {}) });
  /* Schrift-Belegung: setzt alle Verformungsfelder (wie texts.js), enthaelt keinen Wortlaut */
  const TX = o => ({ text: Object.assign({ on: true, after: false, warp: { type: 'none', amt: 0.5, phase: 0 }, stack: { n: 1, dy: 0.1 }, fill: false, squash: 1, alpha: 1, mat: { id: 'none', env: 'auto', amt: 1 }, more: [], outline: 0, spacing: 0, rot: 0 }, o) });

  if (KIT && KIT.addPresets) {
    KIT.addPresets('bild', [
      /* Altnetz: 64 Farben (vier Stufen je Kanal), grobes Bayer-Muster */
      { id: 'rt-sechserfarben', label: 'Sechserfarben', patch: { style: { mode: 'raster', algo: 'bayer4', px: 4, spread: 1.4 }, adj: { contrast: 15, sat: 1.3 }, fx: [] } },
      /* Wachtraum */
      { id: 'rt-ausgewaschen', label: 'Ausgewaschen', patch: { style: { mode: 'none' }, adj: { contrast: -10, bright: 0, sat: 0.7, blur: 1, temp: -10 },
        fx: [fx('pixel', { size: 4 }), fx('jpeg', { block: 16, amt: 0.08, q: 10, shift: 0.6, rate: 0 }), fx('glow', { thr: 0.6, amt: 0.7, rad: 18, tint: '#e0d8ff' })] } },
      /* Glitzerstaub */
      { id: 'rt-kuehl-niedrig', label: 'Kühl, niedrig aufgelöst', patch: { style: { mode: 'none' }, adj: { temp: -40, exposure: -0.2, contrast: -10, sat: 0.75 },
        fx: [fx('pixel', { size: 5 }), fx('glow', { thr: 0.7, amt: 1, rad: 26, tint: '#bcd8ff' }), fx('chroma', { amt: 0.006 })] } },
      /* Blocktafel */
      { id: 'rt-blocktafel', label: 'Blocktafel', patch: { style: { mode: 'mosaic', mosaic: { type: 'square', cell: 14, gap: 0.04, gapColor: '#000000', quant: true } }, adj: { exposure: 0.6, contrast: 30, sat: 1.4 },
        fx: [fx('scan', { per: 3, dark: 0.15 })] } },
      /* Wabenglas */
      { id: 'rt-bleiglas', label: 'Bleiglas', patch: { style: { mode: 'mosaic', mosaic: { type: 'hex', cell: 26, gap: 0.2, gapColor: '#14100c', quant: false } }, adj: { sat: 1.8, contrast: 25, exposure: 0.7, gamma: 1.5 },
        fx: [fx('glow', { thr: 0.35, amt: 1.2, rad: 10, tint: '#ffffff' })] } },
      /* Saeurechrom */
      { id: 'rt-saeure', label: 'Säure', patch: { style: { mode: 'raster', algo: 'bayer4', px: 1, spread: 0.5 }, adj: { exposure: 0.5 }, fx: [fx('wave', { amp: 0.012, freq: 9, speed: 0, axis: 'x' }), fx('rgbsplit', { amt: 4, ang: 0, jit: 0 })] } }
    ]);
    const gl = (glyph, o) => fx('linie', Object.assign({ gen: 'zeichen', glyph, gwhere: 'hell', gmode: 'fill', blend: 'normal', opacity: 1 }, o));
    KIT.addPresets('linie', [
      { id: 'rt-flug-stern', label: 'Sterne an den Lichtern', patch: { fx: [gl('stern4', { gsize: 0.075, dens: 0.55, str: 1.4, col: '#ffffff', acc: '#cfe4ff', seed: 7, gwhere: 'licht' }), gl('stern5', { gsize: 0.03, dens: 0.5, str: 1.4, col: '#d6e8ff', acc: '#ffffff', seed: 11, gwhere: 'licht' })] } },
      { id: 'rt-saeure-zeichen', label: 'Zeichen an den Lichtern', patch: { fx: [gl('mix', { gsize: 0.06, dens: 0.45, str: 1.7, col: '#ffffff', acc: '#ff3b1f', seed: 4, gwhere: 'licht', gmode: 'outline' })] } }
    ]);
    KIT.addPresets('material', [
      { id: 'rt-chrom-linie', label: 'Chrom auf den Linien', patch: { fx: [fx('material', { mat: 'chrom', env: 'chrome', amt: 1, relief: 1, target: 'linie' })] } }
    ]);
    KIT.addPresets('farbe', [
      { id: 'rt-websicher', label: 'Sechsstufig (216 Farben)', patch: { col: { key: 'sechsstufig', mode: 'channels', levels: 6 } } },
      { id: 'rt-tele8', label: 'Videotext (8 Farben)', patch: { col: { key: 'tele8', mode: 'nearest', colors: ['#000000', '#ff0000', '#00ff00', '#ffff00', '#0000ff', '#ff00ff', '#00ffff', '#ffffff'] } } },
      { id: 'rt-saeure-farbe', label: 'Säure', patch: { col: { key: 'saeure', mode: 'luma', colors: ['#0b0a12', '#5b00ff', '#ff00e6', '#39ff14', '#f4ffc0'] } } }
    ]);
    KIT.addPresets('aufbau', [
      { id: 'rt-rahmen-milch', label: 'Rahmen Milchglas', patch: { fx: [fx('frame', { margin: 0.05, paper: '#e6ecf8', ink: '#8aa0d8', marks: false, info: false })] } },
      { id: 'rt-netzfenster', label: 'Graues Systemfenster', patch: { fx: [fx('frame', { margin: 0.075, paper: '#c0c0c0', ink: '#000080', marks: true, info: true })] } },
      { id: 'rt-rahmen-leinen', label: 'Rahmen Leinen', patch: { fx: [fx('frame', { margin: 0.07, paper: '#efe7d6', ink: '#8a7a5a', marks: false, info: false })] } }
    ]);
    KIT.addPresets('schrift', [
      { id: 'rt-tafelzeile', label: 'Tafelzeile', patch: TX({ font: 'Peppermoth Mono', weight: 700, size: 0.06, x: 0.5, y: 0.07, after: true, color: '#ffff00', spacing: 0.1 }) }
    ]);
  }

  const LOOKS = [
    { name: 'Altnetz', hidden: true, fam: 'pixel', stil: ['L28', 'L44'], mood: ['verspielt', 'technisch'], kit: { bild: 'rt-sechserfarben', farbe: 'rt-websicher', aufbau: 'rt-netzfenster' } },
    { name: 'Wachtraum', hidden: true, fam: 'schirm', stil: ['L29'], mood: ['still', 'verspielt'], kit: { bild: 'rt-ausgewaschen', aufbau: 'rt-rahmen-milch', schrift: 'system-etikett' } },
    { name: 'Glitzerstaub', fam: 'licht', stil: ['L54'], mood: ['verspielt', 'still'], kit: { bild: 'rt-kuehl-niedrig', linie: 'rt-flug-stern', aufbau: 'rt-rahmen-milch', material: 'glas' }  },
    { name: 'Blocktafel', fam: 'pixel', stil: ['N17'], mood: ['laut', 'technisch'], adj: { exposure: 0, gamma: 1.6, contrast: 0 }, kit: { bild: 'rt-blocktafel', farbe: 'rt-tele8', schrift: 'rt-tafelzeile' } },
    { name: 'Wabenglas', fam: 'pixel', stil: ['N12', 'L26'], mood: ['verspielt', 'laut'], adj: { exposure: 0, gamma: 1.8, contrast: 10 }, kit: { bild: 'rt-bleiglas', aufbau: 'rt-rahmen-leinen', schrift: 'system-etikett' } },
    { name: 'Säurechrom', fam: 'glanz', stil: ['L21'], mood: ['laut'], adj: { exposure: 0, gamma: 1.5, contrast: 0 }, kit: { bild: 'rt-saeure', farbe: 'rt-saeure-farbe', linie: 'rt-saeure-zeichen', material: 'rt-chrom-linie' } }
  ];
  D.STYLE_PACKS = D.STYLE_PACKS || {};
  D.STYLE_PACKS.retro = LOOKS;
  if (typeof module !== 'undefined' && module.exports) module.exports = LOOKS;
})(typeof self !== 'undefined' ? self : this);
