'use strict';
/* i18n-done (Stufe 15 B4): Stil- und Belegungsnamen: Namen und Beschriftungen stehen als Daten (Schluessel) auf Deutsch, die Anzeige uebersetzt sie; englische Eintraege in lang/en-g4.js */
/* DOT LAB - Stufe 11: Stil-Paket "linie" (Tattoo/Linienkunst, Gravur, Schraffur, Ornament). Block B.
   So ist ein Paket aufgebaut (gilt fuer alle stl-*.js):
   1. Neue Belegungen zuerst anlegen: KIT.addPresets('linie', [{ id: 'mein-id', label: 'Mein Name', patch: { fx: [...] } }]).
      Belegungs-IDs sind je Fach ueber ALLE Module eindeutig (tests/stile.test.js prueft das); eine vorhandene ID wuerde ueberschrieben.
   2. Looks in die Liste LOOKS schreiben, jeder Look { name, kit: { fach: 'belegungs-id', ... }, adj?, needs?, fam?, stil?, mood? }:
      - name: eindeutig ueber D.LOOKS, D.KIT_LOOKS und alle Pakete.
      - kit: nur Belegungs-IDs (siehe kit.js / DotKit.presets), mindestens drei Faecher.
      - adj: Feinschliff der Bildkorrektur (Teilzustand), needs: 'motiv' (Etikett "bringt dein Foto mit").
      - fam: feste Familie (libfam.js: raster, pixel, schirm, zeichen, malerei, linie, glitch, licht, netz, plakat, glanz), sonst raet familyOf.
      - stil: Herkunft aus STILE.md, z. B. ['L9', 'L13'] (L1-L60, N1-N40); in Bibliothek und Befehlspalette durchsuchbar.
      - mood: Stimmungen aus düster, verspielt, technisch, organisch, laut, still; Filter "Stimmung" in der Bibliothek.
   3. Die Liste liegt in D.STYLE_PACKS.linie; stile.js haengt sie (nach kitlooks.js, Reihenfolge linie, retro, bau, plakat, dunkel) an D.KIT_LOOKS an.
   Die Paketdatei steht in index.html NACH den Modulen, deren Belegungen sie braucht (linie, material, texts, layout, glyphs, grow) und vor stile.js.

   Inhalt (Block B): Looks, die nur aus Belegungen bestehen. Die Looks "Drahtberg" und "Zierwellen" haengen an neuen Bausteinen (Block F) und stehen nicht hier.
   Belegungs-IDs tragen das Praefix "lin-". */
(function (root) {
  const D = root.DotData || (typeof require !== 'undefined' ? require('./data.js').DotData : null);
  if (!D) return;
  const KIT = root.DotKit || (typeof require !== 'undefined' ? require('./kit.js') : null);
  if (typeof require !== 'undefined') { try { require('./linie.js'); } catch (e) { /* ohne Linie-Modul keine Linien-Belegungen */ } }
  const mk = (id, o) => ({ id, on: true, p: Object.assign(D.fxDef(id) ? D.fxDefaults(id) : {}, o) });
  const lin = o => mk('linie', o);

  if (KIT && KIT.addPresets && D.fxDef('linie')) {
    /* ---------- Bild ---------- */
    KIT.addPresets('bild', [
      { id: 'lin-hell-punkte', label: 'Helle Punkte auf Schwarz', patch: { style: { mode: 'halftone', ht: { mode: 'mono', shape: 'circle', cell: 5, dot: 0.95, angle: 45, invert: true, ink: '#e9e4d8', paper: '#0b0a0a', rough: 0.05 } }, adj: { contrast: 18 }, fx: [] } },
      { id: 'lin-stahlgrau', label: 'Stahlgrau', patch: { style: { mode: 'none', px: 1 }, adj: { sat: 0.1, contrast: 35, exposure: 0.5 }, fx: [mk('grain', { amt: 0.1 })] } },
      { id: 'lin-kante-punkt', label: 'Kante und Punkte', patch: { style: { mode: 'none', px: 1 }, adj: { sat: 0, contrast: 20 }, fx: [mk('ink', { only: true, sigma: 0.8, p: 40, eps: 0.55, amt: 1 }), mk('dots', { cell: 4, amt: 0.35, col: '#141210' })] } },
      { id: 'lin-kreuzschraffur', label: 'Kreuzschraffur', patch: { style: { mode: 'raster', algo: 'cross', px: 2, period: 4, angle: 20, spread: 1 }, adj: {}, fx: [mk('ink', { amt: 0.45, sigma: 0.9, ink: '#1b1a2e', paper: '#f3eee2' })] } },
      { id: 'lin-punktierung', label: 'Punktierung', patch: { style: { mode: 'raster', algo: 'blue', px: 2, spread: 1 }, adj: { contrast: 10 }, fx: [] } },
      { id: 'lin-linol', label: 'Linolschnitt', patch: { style: { mode: 'contour', contour: { type: 'engrave', cell: 9, width: 2.2, warp: 1.4, ink: '#7a1d12', paper: '#efe3cc' } }, adj: { contrast: 30 }, fx: [mk('grain', { amt: 0.12, size: 1.5 })] } },
      { id: 'lin-flachfarbe-kontur', label: 'Flachfarbe mit Kontur', patch: { style: { mode: 'raster', algo: 'threshold', px: 1 }, adj: {}, fx: [mk('ink', { amt: 0.7, sigma: 0.9, p: 25, ink: '#1f2a44' })] } },
      { id: 'lin-stich-sepia', label: 'Stich in Sepia', patch: { style: { mode: 'contour', contour: { type: 'engrave', cell: 9, width: 0.55, warp: 0.3, ink: '#150c05', paper: '#f1e6c4' } }, adj: { contrast: 30 }, fx: [] } }
    ]);
    /* ---------- Linie ---------- */
    KIT.addPresets('linie', [
      { id: 'lin-filigran-dunkel', label: 'Filigran hell auf Dunkel', patch: { fx: [lin({ gen: 'wuchs-filigran-bild', style: 'ink', dens: 0.5, str: 0.7, col: '#efe6cf', acc: '#c9a227', blend: 'normal', opacity: 1, wild: 0.5, sym: 'auto', seed: 2 })] } },
      { id: 'lin-biomech', label: 'Biomech-Kontur', needs: 'motiv', patch: { fx: [lin({ gen: 'spiegel', style: 'biomech', dens: 0.9, str: 0.5, col: '#c9ced6', acc: '#5c6470', blend: 'normal', opacity: 1, seed: 4 })] } },
      { id: 'lin-dorn-dunkel', label: 'Dornen in Schwarz', patch: { fx: [lin({ gen: 'wuchs-dorn-bild', style: 'thorns', str: 0.9, col: '#ffffff', acc: '#ffffff', wild: 0.5, sym: 'auto', blend: 'difference', opacity: 1, seed: 2 })] } },
      { id: 'lin-kontur-fein', label: 'Feine Tuschekontur', patch: { fx: [lin({ gen: 'kontur', style: 'ink', dens: 0.5, str: 0.9, col: '#171412', blend: 'normal', opacity: 1, seed: 3 })] } }
    ]);
    /* ---------- Material ---------- */
    KIT.addPresets('material', [
      { id: 'lin-praegung-linie', label: 'Prägung auf den Linien', patch: { fx: [mk('material', { mat: 'praegung', env: 'chrome', amt: 1, relief: 0.5, licht: 50, buerste: 0.1, target: 'linie' })] } }
    ]);
    /* ---------- Farbe ---------- */
    KIT.addPresets('farbe', [
      { id: 'lin-tinte-pergament', label: 'Tinte auf Pergament', patch: { col: { key: 'lin-tinte-pergament', mode: 'luma', colors: ['#1b1a2e', '#f3eee2'] } } },
      { id: 'lin-tattoo-tinte', label: 'Tattoo-Tinte', patch: { col: { key: 'lin-tattoo-tinte', mode: 'luma', colors: ['#171412', '#ecdfc0'] } } },
      { id: 'lin-holzschnitt', label: 'Holzschnitt', patch: { col: { key: 'lin-holzschnitt', mode: 'nearest', colors: ['#1f2a44', '#c8492f', '#e9dcb8', '#6f8fa8', '#d9a441'] } } }
    ]);
    /* ---------- Schrift ---------- */
    KIT.addPresets('schrift', [
      { id: 'lin-antiqua-zeile', label: 'Antiqua-Zeile', patch: { text: { on: true, after: true, font: 'Georgia', weight: 400, size: 0.034, x: 0.5, y: 0.965, rot: 0, color: '#2a1a0c', spacing: 0.12, outline: 0, warp: { type: 'none', amt: 0.5, phase: 0 }, stack: { n: 1, dy: 0.1 }, fill: false, squash: 1, alpha: 1, mat: { id: 'none', env: 'auto', amt: 1 }, more: [] } } }
    ]);
    /* ---------- Aufbau ---------- */
    KIT.addPresets('aufbau', [
      { id: 'lin-rahmen-schwarz', label: 'Rahmen Schwarz und Gold', patch: { fx: [mk('frame', { margin: 0.05, paper: '#0b0a0a', ink: '#c9a227', marks: false, info: false })] } },
      { id: 'lin-rahmen-pergament', label: 'Rahmen Pergament', patch: { fx: [mk('frame', { margin: 0.06, paper: '#f3eee2', ink: '#1b1a2e', marks: false, info: false })] } },
      { id: 'lin-rahmen-vergilbt', label: 'Rahmen vergilbt', patch: { fx: [mk('frame', { margin: 0.07, paper: '#e3d3ac', ink: '#171412', marks: false, info: false })] } },
      { id: 'lin-rahmen-linol', label: 'Rahmen Papier und Rot', patch: { fx: [mk('frame', { margin: 0.05, paper: '#efe3cc', ink: '#7a1d12', marks: false, info: false })] } },
      { id: 'lin-rahmen-sepia', label: 'Rahmen Sepia', patch: { fx: [mk('frame', { margin: 0.07, paper: '#d6bf8f', ink: '#2a1a0c', marks: false, info: false })] } }
    ]);
  }

  const LOOKS = [
    { name: 'Schwarzspitze', fam: 'linie', stil: ['L6', 'L2'], mood: ['düster', 'still'], kit: { bild: 'lin-hell-punkte', linie: 'lin-filigran-dunkel', aufbau: 'lin-rahmen-schwarz' } },
    { name: 'Rohrwerk', hidden: true, fam: 'linie', stil: ['L4'], mood: ['düster', 'technisch'], needs: 'motiv', adj: { exposure: 0, gamma: 1.7, contrast: -10 }, kit: { bild: 'lin-stahlgrau', linie: 'lin-biomech', material: 'lin-praegung-linie' } },
    { name: 'Dünndorn', fam: 'linie', stil: ['L12'], mood: ['düster', 'still'], adj: { exposure: 0, gamma: 1.7, contrast: -10 }, kit: { bild: 'lin-kante-punkt', linie: 'lin-dorn-dunkel', aufbau: 'lin-rahmen-pergament' } },
    { name: 'Schraffurtafel', fam: 'linie', stil: ['N1', 'L11'], mood: ['still', 'technisch'], adj: { exposure: 0, gamma: 1.8, contrast: -10 }, kit: { bild: 'lin-kreuzschraffur', farbe: 'lin-tinte-pergament', aufbau: 'lin-rahmen-pergament' } },
    { name: 'Punktiernadel', hidden: true, fam: 'raster', stil: ['N2', 'N40'], mood: ['still', 'organisch'], adj: { exposure: 0, gamma: 2, contrast: -10 }, kit: { bild: 'lin-punktierung', farbe: 'lin-tattoo-tinte', aufbau: 'lin-rahmen-vergilbt' } },
    { name: 'Linolschnitt', fam: 'malerei', stil: ['N3'], mood: ['laut', 'organisch'], adj: { exposure: 0, gamma: 1.9, contrast: 0 }, kit: { bild: 'lin-linol', linie: 'aus', aufbau: 'lin-rahmen-linol' } },
    { name: 'Farbholzschnitt', fam: 'malerei', stil: ['N4'], mood: ['still', 'verspielt'], adj: { exposure: 0, gamma: 1.6, contrast: -10 }, kit: { bild: 'lin-flachfarbe-kontur', farbe: 'lin-holzschnitt', aufbau: 'lin-rahmen-pergament' } },
    { name: 'Gelehrtenblatt', fam: 'linie', stil: ['L48'], mood: ['düster', 'still'], adj: { exposure: 0, gamma: 1.9, contrast: -10 }, kit: { bild: 'lin-stich-sepia', schrift: 'lin-antiqua-zeile', aufbau: 'lin-rahmen-vergilbt' } }
  ];
  D.STYLE_PACKS = D.STYLE_PACKS || {};
  D.STYLE_PACKS.linie = LOOKS;
  if (typeof module !== 'undefined' && module.exports) module.exports = LOOKS;
})(typeof self !== 'undefined' ? self : this);
