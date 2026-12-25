'use strict';
/* i18n-done (Stufe 15 B4): Stil- und Belegungsnamen: Namen und Beschriftungen stehen als Daten (Schluessel) auf Deutsch, die Anzeige uebersetzt sie; englische Eintraege in lang/en-g4.js */
/* DOT LAB - Stufe 11: Stil-Paket "dunkel" (duester, okkult, Tech, Subkultur, Licht, Film). Block E.
   Aufbau wie alle stl-*.js: erst neue Belegungen per KIT.addPresets (IDs mit Praefix "dk-", je Fach eindeutig), dann die Looks in LOOKS (D.STYLE_PACKS.dunkel);
   stile.js haengt die Liste an D.KIT_LOOKS an. Jeder Look { name, kit, adj?, needs?, fam, stil, mood }.
   Beide Testbilder sind dunkel: die Bild-Belegungen heben deshalb mit exposure/gamma an, damit Tonwerte bleiben. */
(function (root) {
  const D = root.DotData || (typeof require !== 'undefined' ? require('./data.js').DotData : null);
  if (!D) return;
  const KIT = root.DotKit || (typeof require !== 'undefined' ? require('./kit.js') : null);
  if (typeof require !== 'undefined' && typeof module !== 'undefined') ['./wellen.js', './glyphs.js', './linie.js', './material.js', './layout.js'].forEach(f => require(f));
  /* Effekt-Eintrag mit Standardwerten (Effekte aus spaeter geladenen Modulen haben im Node-Test keine Definition: dann nur die genannten Werte) */
  const fx = (id, p) => ({ id, on: true, p: Object.assign(D.fxDef && D.fxDef(id) ? D.fxDefaults(id) : {}, p || {}) });
  const mkL = o => ({ id: 'linie', on: true, p: Object.assign(D.fxDefaults('linie'), o) });
  const TX = o => ({ text: Object.assign({ on: true, after: false, warp: { type: 'none', amt: 0.5, phase: 0 }, stack: { n: 1, dy: 0.1 }, fill: false, squash: 1, alpha: 1, mat: { id: 'none', env: 'auto', amt: 1 }, more: [], outline: 0, spacing: 0, rot: 0 }, o) });
  if (KIT && KIT.addPresets) {
    KIT.addPresets('bild', [
      /* Schwarzetikett */
      { id: 'dk-schwarz-in-schwarz', label: 'Schwarz in Schwarz', patch: { style: { mode: 'none' }, adj: { sat: 0, exposure: 0.2, contrast: 35, gamma: 1.2 }, fx: [] } },
      /* Rabenschrift */
      { id: 'dk-stich-dunkel', label: 'Stich auf Schwarz', patch: { style: { mode: 'contour', contour: { type: 'engrave', cell: 5, width: 1, warp: 1, ink: '#d8d2c4', paper: '#0a0908' } }, adj: { invert: true, exposure: 0.5, contrast: 20 },
        fx: [fx('glow', { thr: 0.3, amt: 0.6, rad: 30, tint: '#9aa4b0' }), fx('vignette', { amt: 0.6, soft: 0.5, col: '#000000' })] } },
      /* Durchleuchtung */
      { id: 'dk-roentgen', label: 'Röntgen', patch: { style: { mode: 'raster', algo: 'ign', px: 1, spread: 0.3 }, adj: { sat: 0, exposure: 1.0, contrast: 45, gamma: 0.8 },
        fx: [fx('glow', { thr: 0.75, amt: 0.8, rad: 14, tint: '#bfe3ff' }), fx('vignette', { amt: 0.5, soft: 0.5, col: '#000000' })] } },
      /* Kippfarben */
      { id: 'dk-kippfarben', label: 'Kippfarben', patch: { style: { mode: 'none' }, adj: { sat: 1.7, contrast: 28, temp: 35, tint: -40, gamma: 1.3, exposure: 0.4 },
        fx: [fx('hue', { hue: 30, sat: 1.2, bri: 1 }), fx('vignette', { amt: 0.4, soft: 0.6, col: '#000000' }), fx('glow', { thr: 0.85, amt: 0.45, rad: 36, tint: '#ff7a30' }), fx('grain', { amt: 0.14, size: 1 })] } },
      /* Schwarzlicht */
      { id: 'dk-uv-flaechen', label: 'UV-Flächen', patch: { style: { mode: 'raster', algo: 'bayer4', px: 2, spread: 0.6 }, adj: { exposure: 0.5, contrast: 25 },
        fx: [fx('glow', { thr: 0.25, amt: 1.6, rad: 8, tint: '#ffffff' })] } },
      /* Waermeraster (R21): Kreuze, deren Farbe je Helligkeitsband von Blau ueber Gelb nach Rot laeuft */
      { id: 'dk-waermekreuze', label: 'Wärmekreuze', patch: { style: { mode: 'shapes', shapes: { cell: 13, jitter: 0, rot: 0, spin: 0, swirl: 0, hex: false, sizeLum: 0.5, color: 'band', bg: '#04050d',
        bands: [{ shape: 'plus', w: 1, size: 0.55, color: '#1b2cff' }, { shape: 'plus', w: 1, size: 0.75, color: '#00b7ff' }, { shape: 'plus', w: 1, size: 0.9, color: '#16d96b' },
          { shape: 'plus', w: 1, size: 1, color: '#ffe600' }, { shape: 'plus', w: 1, size: 1.05, color: '#ff7a00' }, { shape: 'plus', w: 0.8, size: 1.1, color: '#ff1a1a' }] } }, adj: { exposure: 0.65, contrast: 15 }, fx: [] } }
    ]);
    KIT.addPresets('farbe', [
      { id: 'dk-roentgen-blau', label: 'Röntgenblau', patch: { col: { key: 'dk-roentgen-blau', mode: 'luma', colors: ['#02060d', '#12304f', '#6fb4e6', '#e8f6ff'] } } },
      { id: 'dk-schwarzlicht', label: 'Schwarzlicht', patch: { col: { key: 'dk-schwarzlicht', mode: 'luma', colors: ['#05000f', '#4a00e0', '#00ffa6', '#ff2bd6', '#fff35a'] } } }
    ]);
    KIT.addPresets('schrift', [
      { id: 'dk-neonschild', label: 'Neonschild', patch: TX({ font: 'Peppermoth Display', weight: 700, size: 0.08, x: 0.5, y: 0.88, after: true, color: '#ff2bd6', spacing: 0.1, mat: { id: 'neon', env: 'auto', amt: 1 } }) }
    ]);
    KIT.addPresets('linie', [
      { id: 'dk-dorn-bild', label: 'Dornen am Bild', patch: { fx: [mkL({ gen: 'wuchs-dorn-bild', style: 'ink', dens: 0.5, str: 1.4, col: '#f4f1ea', acc: '#d8d2c4', blend: 'normal', opacity: 1, wild: 0.5, sym: 'auto', seed: 2 })] } },
      { id: 'dk-messwerte', label: 'Messwerte an den Kanten', patch: { fx: [mkL({ gen: 'messwerte', style: 'ink', dens: 0.5, str: 1, col: '#e8e2d2', acc: '#0a0908', blend: 'normal', opacity: 1, seed: 2 })] } }
    ]);
    KIT.addPresets('aufbau', [
      { id: 'dk-rahmen', label: 'Rahmen Schwarz', patch: { fx: [fx('frame', { margin: 0.05, paper: '#0a0908', ink: '#d8d2c4', marks: false, info: false })] } }
    ]);
  }

  const LOOKS = [
    { name: 'Schwarzetikett', fam: 'zeichen', stil: ['L46', 'L18'], mood: ['düster', 'technisch'], kit: { bild: 'dk-schwarz-in-schwarz', linie: 'dk-messwerte', aufbau: 'dk-rahmen' } },
    { name: 'Rabenschrift', fam: 'malerei', stil: ['L53'], mood: ['düster'], kit: { bild: 'dk-stich-dunkel', linie: 'dk-dorn-bild', aufbau: 'dk-rahmen' } },
    { name: 'Durchleuchtung', hidden: true, fam: 'licht', stil: ['N22'], mood: ['düster', 'still'], kit: { bild: 'dk-roentgen', farbe: 'dk-roentgen-blau', aufbau: 'dk-rahmen' } },
    { name: 'Kippfarben', hidden: true, fam: 'licht', stil: ['N24'], mood: ['organisch', 'verspielt'], adj: { exposure: 0.1, contrast: 15, gamma: 1.6 }, kit: { bild: 'dk-kippfarben', schrift: 'system-etikett', aufbau: 'dk-rahmen' } },
    { name: 'Schwarzlicht', fam: 'licht', stil: ['N36', 'L49'], mood: ['laut', 'düster'], adj: { exposure: -0.3, gamma: 2.4, contrast: -25 }, kit: { bild: 'dk-uv-flaechen', farbe: 'dk-schwarzlicht', schrift: 'dk-neonschild' } },
    { name: 'Wärmekreuze', fam: 'raster', stil: ['N37'], mood: ['technisch', 'laut'], kit: { bild: 'dk-waermekreuze', schrift: 'system-etikett', aufbau: 'dk-rahmen' } }
  ];
  D.STYLE_PACKS = D.STYLE_PACKS || {};
  D.STYLE_PACKS.dunkel = LOOKS;
  if (typeof module !== 'undefined' && module.exports) module.exports = LOOKS;
})(typeof self !== 'undefined' ? self : this);
