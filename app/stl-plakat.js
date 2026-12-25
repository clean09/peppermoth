'use strict';
/* i18n-done (Stufe 15 B4): Stil- und Belegungsnamen: Namen und Beschriftungen stehen als Daten (Schluessel) auf Deutsch, die Anzeige uebersetzt sie; englische Eintraege in lang/en-g4.js */
/* DOT LAB - Stufe 11: Stil-Paket "plakat" (Grafikdesign, Druck, Layout). Block D.
   Aufbau wie bei allen stl-*.js: erst Belegungen per KIT.addPresets (Praefix pl-), dann Looks in D.STYLE_PACKS.plakat; stile.js haengt sie an D.KIT_LOOKS an.
   Nur Effekte, die auch in Node definiert sind (kein photocopy/posterize/risograin/warp aus shaders4.js): Ersatz sind Raster-Schwelle, Halbton, grain, paper, wave.
   Schrift: nur lokal vorhandene Schriften (Impact, Georgia, Systemschrift); nichts aus dem Netz. */
(function (root) {
  const D = root.DotData || (typeof require !== 'undefined' ? require('./data.js').DotData : null);
  if (!D) return;
  const KIT = root.DotKit || (typeof require !== 'undefined' ? require('./kit.js') : null);
  if (typeof require !== 'undefined' && typeof module !== 'undefined') ['./glyphs.js', './linie.js', './material.js', './layout.js', './texts.js'].forEach(f => { try { require(f); } catch (e) { /* Modul fehlt: Belegungen dazu entfallen */ } });
  const mk = (id, o) => ({ id, on: true, p: Object.assign(D.fxDef(id) ? D.fxDefaults(id) : {}, o) });
  const TX = o => ({ text: Object.assign({ on: true, after: true, warp: { type: 'none', amt: 0.5, phase: 0 }, stack: { n: 1, dy: 0.1 }, fill: false, squash: 1, alpha: 1, mat: { id: 'none', env: 'auto', amt: 1 }, more: [], outline: 0, spacing: 0, rot: 0 }, o) });
  const gz = (glyph, col, acc, extra) => mk('linie', Object.assign({ gen: 'zeichen', glyph, gwhere: 'hell', gsize: 0.1, gmode: 'fill', str: 1.6, dens: 0.35, col, acc, blend: 'normal', opacity: 1, seed: 1 }, extra));

  if (KIT && KIT.addPresets) {
    KIT.addPresets('bild', [
      { id: 'pl-kopie-hart', label: 'Kopie hart', patch: { style: { mode: 'raster', algo: 'threshold', px: 1 }, adj: { exposure: 0.8, contrast: 45, gamma: 1.5 }, fx: [mk('grain', { amt: 0.3, size: 1.6 }), mk('paper', { amt: 0.5, scale: 3, ink: 0.4 })] } },
      { id: 'pl-kopie-raster', label: 'Kopie mit Raster', patch: { style: { mode: 'halftone', ht: { mode: 'mono', shape: 'circle', cell: 5, dot: 1, angle: 45, rough: 0.25, ink: '#111111', paper: '#ece6d8' } }, adj: { exposure: 0.6, contrast: 40, gamma: 1.4 }, fx: [mk('grain', { amt: 0.35, size: 1.8 }), mk('paper', { amt: 0.6, scale: 4, ink: 0.5 })] } },
      { id: 'pl-flachfarbe', label: 'Flachfarbe (Sieb)', patch: { style: { mode: 'raster', algo: 'threshold', px: 1 }, adj: { exposure: 0.8, contrast: 25, gamma: 1.4 }, fx: [mk('grain', { amt: 0.12, size: 1.4 })] } },
      { id: 'pl-wirbel', label: 'Wirbelfarbe', patch: { style: { mode: 'raster', algo: 'threshold', px: 1 }, adj: { exposure: 0.9, contrast: 20, gamma: 1.5 }, fx: [] } },
      { id: 'pl-balken', label: 'Senkrechte Balken', patch: { style: { mode: 'halftone', ht: { mode: 'mono', shape: 'line', angle: 90, cell: 6, dot: 1, ink: '#0d0d0d', paper: '#f4f1ea', rough: 0 } }, adj: { exposure: 0.8, contrast: 25, gamma: 1.6 }, fx: [] } },
      { id: 'pl-schablone', label: 'Schablone', patch: { style: { mode: 'raster', algo: 'threshold', px: 2 }, adj: { exposure: 0.45, contrast: 40, gamma: 1.2 }, fx: [mk('grain', { amt: 0.35, size: 2.2 })] } },
      { id: 'pl-bonbon', label: 'Bonbonpunkte', patch: { style: { mode: 'halftone', ht: { mode: 'color', shape: 'circle', cell: 11, dot: 1.05, angle: 20, paper: '#fff0f8' } }, adj: { exposure: 1.1, sat: 1.35, contrast: 10, gamma: 1.6 }, fx: [] } }
    ]);
    KIT.addPresets('farbe', [
      { id: 'pl-kopiegrau', label: 'Kopie Schwarz-Papier', patch: { col: { key: 'pl-kopiegrau', mode: 'luma', colors: ['#121212', '#ece7da'] } } },
      { id: 'pl-kopierot', label: 'Kopie Rot-Papier', patch: { col: { key: 'pl-kopierot', mode: 'luma', colors: ['#c4120d', '#efe8d8'] } } },
      { id: 'pl-siebpop', label: 'Siebpop', patch: { col: { key: 'pl-siebpop', mode: 'nearest', colors: ['#16161d', '#f2e9d8', '#e8412c', '#2f6bff'] } } },
      { id: 'pl-schwing', label: 'Schwingfarben', patch: { col: { key: 'pl-schwing', mode: 'nearest', colors: ['#2a0a4a', '#ff5a1f', '#ffd400', '#ff2f92', '#19a7ce'] } } },
      { id: 'pl-schablone-farbe', label: 'Schablone Schwarz-Weiß', patch: { col: { key: 'pl-schablone-farbe', mode: 'luma', colors: ['#101010', '#e8e2d2'] } } }
    ]);
    KIT.addPresets('schrift', [
      { id: 'pl-stauch', label: 'Stauchblock', patch: TX({ font: 'Impact', weight: 900, size: 0.33, x: 0.5, y: 0.5, color: '#d9261c', outline: 0, squash: 0.55, stack: { n: 3, dy: 0.26 }, spacing: 0 }) },
      { id: 'pl-schwing-schrift', label: 'Schwingschrift', patch: TX({ font: 'Impact', weight: 900, size: 0.22, x: 0.5, y: 0.5, color: '#fff3c4', warp: { type: 'welle', amt: 0.8, phase: 0 }, outline: 0.07, outlineColor: '#2a0a4a' }) },
      { id: 'pl-schablonenschrift', label: 'Schablonenschrift', patch: TX({ font: 'Impact', weight: 900, size: 0.2, x: 0.5, y: 0.78, color: '#101010', outline: 0.14, outlineColor: '#e8e2d2', spacing: 0.06, rot: -4 }) },
      { id: 'pl-bonbonschrift', label: 'Bonbonschrift', patch: TX({ font: 'Impact', weight: 900, size: 0.24, x: 0.5, y: 0.5, color: '#ffffff', outline: 0.09, outlineColor: '#ff2d86', rot: -6 }) },
      { id: 'pl-balkenzeile', label: 'Balkenzeile', patch: TX({ font: 'Peppermoth Mono', weight: 700, size: 0.04, x: 0.5, y: 0.93, color: '#0d0d0d', spacing: 0.2 }) }
    ]);
    KIT.addPresets('linie', [
      { id: 'pl-streuzeichen', label: 'Siebzeichen', patch: { fx: [gz('stern5', '#e8412c', '#16161d', { gsize: 0.08, dens: 0.3, seed: 4 }), gz('kreis', '#2f6bff', '#16161d', { gsize: 0.06, dens: 0.3, gmode: 'both', seed: 9 })] } },
      { id: 'pl-herzstreu', label: 'Herzen an den Lichtern', patch: { fx: [gz('herz', '#ff5fa2', '#ffffff', { gsize: 0.085, dens: 0.4, gmode: 'both', seed: 2, gwhere: 'licht' }), gz('stern4', '#ffffff', '#ffffff', { gsize: 0.04, dens: 0.4, seed: 6, gwhere: 'licht' })] } }
    ]);
    KIT.addPresets('aufbau', [
      { id: 'pl-rahmen-papier', label: 'Rahmen Papier', patch: { fx: [mk('frame', { margin: 0.05, paper: '#f4f1ea', ink: '#0d0d0d', marks: false, info: false })] } },
      { id: 'pl-rahmen-pink', label: 'Rahmen Rosa', patch: { fx: [mk('frame', { margin: 0.05, paper: '#fff0f8', ink: '#ff5fa2', marks: false, info: false })] } }
    ]);
  }

  const LOOKS = [
    { name: 'Stauchplakat', fam: 'plakat', stil: ['L32', 'L43'], mood: ['laut'], adj: { exposure: -0.3, gamma: 2.4, contrast: -25 }, kit: { bild: 'pl-kopie-hart', farbe: 'pl-kopiegrau', aufbau: 'pl-rahmen-papier', schrift: 'pl-stauch' } },
    { name: 'Kopierheft', fam: 'plakat', stil: ['N7', 'L10', 'L55'], mood: ['laut', 'düster'], adj: { exposure: -0.3, gamma: 2.4, contrast: -25 }, kit: { bild: 'pl-kopie-raster', farbe: 'pl-kopierot', aufbau: 'collage' } },
    { name: 'Siebfarben', hidden: true, fam: 'plakat', stil: ['L22', 'N5'], mood: ['laut', 'verspielt'], adj: { exposure: -0.3, gamma: 2.4, contrast: -25 }, kit: { bild: 'pl-flachfarbe', farbe: 'pl-siebpop', linie: 'pl-streuzeichen' } },
    { name: 'Schwingplakat', fam: 'plakat', stil: ['N35'], mood: ['verspielt', 'laut'], adj: { exposure: -0.3, gamma: 2.4, contrast: -25 }, kit: { bild: 'pl-wirbel', farbe: 'pl-schwing', schrift: 'pl-schwing-schrift' } },
    { name: 'Strichcode', fam: 'plakat', stil: ['N38'], mood: ['technisch', 'still'], adj: { exposure: 0.1, gamma: 1.3, contrast: 10 }, kit: { bild: 'pl-balken', schrift: 'pl-balkenzeile', aufbau: 'werkrahmen' } },
    { name: 'Sprühschablone', hidden: true, fam: 'plakat', stil: ['L14', 'N6'], mood: ['laut', 'düster'], adj: { exposure: -0.3, gamma: 2.4, contrast: -25 }, kit: { bild: 'pl-schablone', farbe: 'pl-schablone-farbe', schrift: 'pl-schablonenschrift' } },
    { name: 'Zuckerguss', fam: 'plakat', stil: ['L45'], mood: ['verspielt'], adj: { exposure: -0.3, gamma: 2.4, contrast: -25 }, kit: { bild: 'pl-bonbon', linie: 'pl-herzstreu', schrift: 'pl-bonbonschrift', aufbau: 'pl-rahmen-pink' } }
  ];
  D.STYLE_PACKS = D.STYLE_PACKS || {};
  D.STYLE_PACKS.plakat = LOOKS;
  if (typeof module !== 'undefined' && module.exports) module.exports = LOOKS;
})(typeof self !== 'undefined' ? self : this);
