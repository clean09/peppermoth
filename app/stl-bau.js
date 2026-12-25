'use strict';
/* i18n-done (Stufe 15 B4): Stil- und Belegungsnamen: Namen und Beschriftungen stehen als Daten (Schluessel) auf Deutsch, die Anzeige uebersetzt sie; englische Eintraege in lang/en-g4.js */
/* DOT LAB - Stufe 11: Stil-Paket "bau" (Looks auf neuen Bausteinen (Rücken/Guilloche, Prägung, Aufbau-Vorlagen, neue Zeichen)). Aktuell leer (Block A legt nur die Grundlage); Block F fuellt es.
   So ist ein Paket aufgebaut (gilt fuer alle stl-*.js):
   1. Neue Belegungen zuerst anlegen: KIT.addPresets('<fach>', [{ id: 'mein-id', label: 'Mein Name', patch: { fx: [...] } }]).
      Belegungs-IDs sind je Fach ueber ALLE Module eindeutig (tests/stile.test.js prueft das); eine vorhandene ID wuerde ueberschrieben.
   2. Looks in die Liste LOOKS schreiben, jeder Look { name, kit: { fach: 'belegungs-id', ... }, adj?, needs?, fam?, stil?, mood? }:
      - name: eindeutig ueber D.LOOKS, D.KIT_LOOKS und alle Pakete.
      - kit: nur Belegungs-IDs (siehe kit.js / DotKit.presets), mindestens drei Faecher.
      - adj: Feinschliff der Bildkorrektur (Teilzustand), needs: 'motiv' (Etikett "bringt dein Foto mit").
      - fam: feste Familie (libfam.js: raster, pixel, schirm, zeichen, malerei, linie, glitch, licht, netz, plakat, glanz), sonst raet familyOf.
      - stil: Herkunft aus STILE.md, z. B. ['L9', 'L13'] (L1-L60, N1-N40); in Bibliothek und Befehlspalette durchsuchbar.
      - mood: Stimmungen aus düster, verspielt, technisch, organisch, laut, still; Filter "Stimmung" in der Bibliothek.
   3. Die Liste liegt in D.STYLE_PACKS.bau; stile.js haengt sie (nach kitlooks.js, Reihenfolge linie, retro, bau, plakat, dunkel) an D.KIT_LOOKS an.
   Die Paketdatei steht in index.html NACH den Modulen, deren Belegungen sie braucht (linie, material, texts, layout, glyphs, grow) und vor stile.js. */
(function (root) {
  const D = root.DotData || (typeof require !== 'undefined' ? require('./data.js').DotData : null);
  if (!D) return;
  const KIT = root.DotKit || (typeof require !== 'undefined' ? require('./kit.js') : null);
  if (typeof require !== 'undefined' && typeof module !== 'undefined') ['./wellen.js', './glyphs.js', './linie.js', './material.js', './layout.js'].forEach(f => require(f));
  const mkM = o => ({ id: 'material', on: true, p: Object.assign(D.fxDefaults('material'), o) });
  const mkF = (id, o) => ({ id, on: true, p: Object.assign(D.fxDef(id) ? D.fxDefaults(id) : {}, o) });   /* Effekte aus spaeter geladenen Dateien (posterize, vignette): Werte vollstaendig angeben */
  const mkL = o => ({ id: 'linie', on: true, p: Object.assign(D.fxDefaults('linie'), o) });
  /* ---------- Belegungen (Praefix bau-) ---------- */
  KIT.addPresets('farbe', [
    { id: 'bau-rotschwarz', label: 'Rot-Schwarz-Papier', patch: { col: { key: 'bau-rotschwarz', mode: 'luma', colors: ['#0d0d0d', '#e8d9c0'] } } },
    { id: 'bau-pastell', label: 'Pastell Rosa-Creme', patch: { col: { key: 'bau-pastell', mode: 'luma', colors: ['#ff8fbf', '#fff0c9'] } } }
  ]);
  KIT.addPresets('bild', [
    { id: 'bau-schwarzgrund', label: 'Schwarzgrund', patch: { style: { mode: 'none' }, adj: { exposure: -3.5, sat: 0 }, fx: [] } },
    { id: 'bau-dunkelglanz', label: 'Dunkelglanz', patch: { style: { mode: 'none' }, adj: { exposure: -0.2, contrast: 25 }, fx: [] } },
    { id: 'bau-blockfoto', label: 'Blockfoto', patch: { style: { mode: 'none' }, adj: { contrast: 25, sat: 1.25 }, fx: [] } },
    { id: 'bau-rotschwarz', label: 'Rotschwarz', patch: { style: { mode: 'raster', algo: 'threshold', px: 1 }, adj: { exposure: 1, contrast: 20 }, fx: [] } },
    { id: 'bau-stichgold', label: 'Stichgold', patch: { style: { mode: 'contour', contour: { type: 'engrave', cell: 5, width: 1, warp: 1, ink: '#e6c26b', paper: '#0b0a08' } }, fx: [mkF('vignette', { amt: 0.5, soft: 0.5, col: '#000000' })] } },
    { id: 'bau-pastellgrund', label: 'Pastellgrund', patch: { style: { mode: 'raster', algo: 'threshold', px: 1 }, adj: { exposure: 0.8, contrast: 20 }, fx: [] } },
    { id: 'bau-stichstahl', label: 'Stichstahl', patch: { style: { mode: 'contour', contour: { type: 'engrave', cell: 5, width: 1.1, warp: 1, ink: '#d5dde6', paper: '#0c0e11' } }, fx: [mkF('vignette', { amt: 0.55, soft: 0.5, col: '#000000' })] } },
    { id: 'bau-stahlfoto', label: 'Stahlfoto', patch: { style: { mode: 'none' }, adj: { exposure: 0.7, contrast: 38, sat: 0.15, gamma: 1.5 }, fx: [] } },
    { id: 'bau-glanzfoto', label: 'Glanzfoto', patch: { style: { mode: 'none' }, adj: { exposure: -0.1, contrast: 28, sat: 0.9 }, fx: [] } },
    { id: 'bau-blassgrund', label: 'Blassgrund', patch: { style: { mode: 'none' }, adj: { sat: 0.1, exposure: 3.6, contrast: -60 }, fx: [] } }
  ]);
  KIT.addPresets('schrift', [
    { id: 'bau-keilschrift', label: 'Keilschrift', patch: { text: { on: true, after: true, font: 'Peppermoth Display', weight: 900, size: 0.085, x: 0.23, y: 0.86, rot: -15, color: '#0d0d0d', warp: { type: 'none', amt: 0.5, phase: 0 }, stack: { n: 1, dy: 0.1 }, fill: false, squash: 1, alpha: 1, mat: { id: 'none', env: 'auto', amt: 1 }, more: [], outline: 0, spacing: 0 } } }
  ]);
  KIT.addPresets('aufbau', [
    { id: 'bau-block', label: 'Block', patch: { fx: [mkF('aufbau', { tpl: 'block', gap: 0.5, seed: 1, paper: '#f4eee0', acc: '#ffd23f' })] } },
    { id: 'bau-strahlen', label: 'Strahlen', patch: { fx: [mkF('aufbau', { tpl: 'strahlen', gap: 0.5, seed: 1, paper: '#0e0c09', acc: '#c9a227' })] } },
    { id: 'bau-strahlen-stahl', label: 'Strahlen Stahl', patch: { fx: [mkF('aufbau', { tpl: 'strahlen', gap: 0.5, seed: 2, paper: '#0f1216', acc: '#7d8a99' })] } },
    { id: 'bau-keil', label: 'Keil', patch: { fx: [mkF('aufbau', { tpl: 'keil', gap: 0.5, seed: 1, paper: '#e9e1cf', acc: '#d62828' })] } }
  ]);
  KIT.addPresets('material', [
    { id: 'bau-praegung-stahl', label: 'Prägung Stahl', patch: { fx: [mkM({ mat: 'praegung', env: 'chrome', amt: 1, relief: 1, licht: 135, buerste: 0.4, target: 'auto' })] } },
    { id: 'bau-praegung-bild', label: 'Prägung (ganzes Bild)', patch: { fx: [mkM({ mat: 'praegung', env: 'chrome', amt: 1, relief: 1.2, licht: 135, buerste: 0.3, target: 'bild' })] } },
    { id: 'bau-praegung-fein', label: 'Prägung fein (Bild)', patch: { fx: [mkM({ mat: 'praegung', env: 'chrome', amt: 0.85, relief: 0.3, licht: 135, buerste: 0.1, target: 'bild' })] } },
    { id: 'bau-praegung-licht', label: 'Prägung Streiflicht (Bild)', patch: { fx: [mkM({ mat: 'praegung', env: 'chrome', amt: 0.95, relief: 0.7, licht: 40, buerste: 0.12, target: 'bild' })] } },
    { id: 'bau-praegung-gold', label: 'Prägung Gold', patch: { fx: [mkM({ mat: 'praegung', env: 'gold', amt: 1, relief: 1, licht: 135, buerste: 0.4, target: 'auto' })] } }
  ]);
  const gz = (glyph, col, acc, extra) => mkL(Object.assign({ gen: 'zeichen', glyph, gwhere: 'hell', gsize: 0.12, gmode: 'fill', str: 1.6, dens: 0.35, col, acc, blend: 'normal', opacity: 1 }, extra));
  KIT.addPresets('linie', [
    { id: 'bau-glanzpunkte', label: 'Glanzpunkte an den Lichtern', patch: { fx: [gz('stern4', '#fff7d6', '#ffffff', { gwhere: 'licht', gsize: 0.07, dens: 0.6, str: 1.2, seed: 3 })] } },
    { id: 'bau-kringelfeld', label: 'Kringelfeld', patch: { fx: [gz('kringel', '#111111', '#111111', { seed: 3 }), gz('zickzack', '#19a7a0', '#19a7a0', { seed: 5, gsize: 0.11 }), gz('dreieck', '#2f4bff', '#2f4bff', { seed: 8, gsize: 0.09 }), gz('kreis', '#ffd23f', '#111111', { seed: 12, gsize: 0.07, gmode: 'both' })] } },
    { id: 'bau-rueckenlinien', label: 'Rückenlinien', patch: { fx: [mkL({ gen: 'ruecken', style: 'ink', dens: 0.4, str: 0.5, col: '#39ff9a', acc: '#0b0f14', blend: 'normal', opacity: 1, seed: 1 })] } },
    { id: 'bau-zierwellen', label: 'Zierwellen', patch: { fx: [mkL({ gen: 'guilloche', style: 'ink', dens: 1, str: 0.3, col: '#0a3a2b', acc: '#7fa88f', blend: 'normal', opacity: 1, seed: 1 })] } }
  ]);
  const LOOKS = [
    { name: 'Drahtberg', fam: 'linie', stil: ['L8', 'N20'], mood: ['technisch', 'düster'], kit: { bild: 'bau-schwarzgrund', linie: 'bau-rueckenlinien', material: 'neon' } },
    { name: 'Zierwellen', hidden: true, fam: 'linie', stil: ['N9'], mood: ['still', 'technisch'], adj: { exposure: 0, gamma: 1.7, contrast: -10 }, kit: { bild: 'bau-blassgrund', linie: 'bau-zierwellen', aufbau: 'werkrahmen' } }
  ];
  LOOKS.push({ name: 'Chromguss', fam: 'glanz', stil: ['L27'], mood: ['laut', 'technisch'], kit: { bild: 'bau-glanzfoto', linie: 'bau-glanzpunkte', material: 'bau-praegung-licht' } });
  LOOKS.push({ name: 'Blockrahmen', hidden: true, fam: 'plakat', stil: ['L31'], mood: ['laut', 'verspielt'], kit: { bild: 'bau-blockfoto', aufbau: 'bau-block', schrift: 'system-etikett' } });
  LOOKS.push({ name: 'Rotkeil', fam: 'plakat', stil: ['N32'], mood: ['laut'], adj: { exposure: 0, gamma: 1.7, contrast: -10 }, kit: { bild: 'bau-rotschwarz', farbe: 'bau-rotschwarz', aufbau: 'bau-keil', schrift: 'bau-keilschrift' } });
  LOOKS.push({ name: 'Fächerglanz', fam: 'plakat', stil: ['N33'], mood: ['still', 'laut'], kit: { bild: 'bau-stichgold', aufbau: 'bau-strahlen', linie: 'funkeln', material: 'bau-praegung-gold' } });
  LOOKS.push({ name: 'Kringelfeld', hidden: true, fam: 'zeichen', stil: ['N31'], mood: ['verspielt', 'laut'], adj: { exposure: 0, gamma: 1.7, contrast: -10 }, kit: { bild: 'bau-pastellgrund', farbe: 'bau-pastell', linie: 'bau-kringelfeld', aufbau: 'bau-block' } });
  LOOKS.push({ name: 'Stahlstrahl', hidden: true, fam: 'glanz', stil: ['L51'], mood: ['düster', 'technisch'], kit: { bild: 'bau-stahlfoto', material: 'bau-praegung-licht', aufbau: 'bau-strahlen-stahl' } });
  D.STYLE_PACKS = D.STYLE_PACKS || {};
  D.STYLE_PACKS.bau = LOOKS;
  if (typeof module !== 'undefined' && module.exports) module.exports = LOOKS;
})(typeof self !== 'undefined' ? self : this);
