/* DOT LAB - static data: palettes, charsets, gradients, effects, looks
   i18n-done: Alle Namen, Beschriftungen und Optionen bleiben Deutsch (Schluessel, in Projekten, Tests und Vergleichswerten gespeichert); die Anzeige uebersetzt mit t(name),
   die englischen Eintraege stehen in lang/en-g3.js, tests/i18n-data.test.js prueft die Vollstaendigkeit. */
(function (root) {
  'use strict';
  const D = {};

  D.PALETTES = [
    ['bw', '1-Bit', 'luma', ['#141210', '#efeae0']],
    ['mac', 'Schwarz-Weiß 1-Bit', 'luma', ['#000000', '#ffffff']],
    ['gray4', 'Graustufen 4', 'luma', ['#000000', '#555555', '#aaaaaa', '#ffffff']],
    ['gameboy', 'Vier Grüntöne', 'luma', ['#0f380f', '#306230', '#8bac0f', '#9bbc0f']],
    ['riso', 'Siebdruck Blau', 'luma', ['#0b2d8f', '#efeae0']],
    ['risofluo', 'Siebdruck Fluo', 'luma', ['#1c1b1a', '#0078bf', '#ff48b0', '#efeae0']],
    ['risosep', 'Siebdruck Platten', 'nearest', ['#0078bf', '#ff48b0', '#ffe800', '#1c1b1a']],
    ['inkred', 'Tinte + Rot', 'luma', ['#141210', '#ff3b1f', '#efeae0']],
    ['amber', 'Bernstein', 'luma', ['#140c00', '#ff9f1c']],
    ['phosphor', 'Phosphor', 'luma', ['#031a09', '#33ff66']],
    ['sepia', 'Sepia', 'luma', ['#2b1d0e', '#6b4a2b', '#b58b5a', '#efe0c0']],
    ['gold', 'Gold', 'luma', ['#1a1408', '#6b4f1d', '#c9a227', '#f5e6a8']],
    ['ocean', 'Ozean', 'luma', ['#03045e', '#0077b6', '#00b4d8', '#90e0ef', '#caf0f8']],
    ['sunset', 'Abendrot', 'luma', ['#2b0a3d', '#7a1f5c', '#e2475b', '#ff9a3c', '#ffe7a3']],
    ['vapor', 'Vaporwave', 'nearest', ['#2d1b69', '#ff6ad5', '#c774e8', '#94d0ff', '#8795e8', '#fffbd6']],
    ['cga', 'Vier Farben Cyan', 'nearest', ['#000000', '#55ffff', '#ff55ff', '#ffffff']],
    ['cmy', 'CMY Druck', 'nearest', ['#ffffff', '#00aeef', '#ec008c', '#fff200', '#1c1b1a']],
    ['pico8', 'Spielfarben 16', 'nearest', ['#000000', '#1d2b53', '#7e2553', '#008751', '#ab5236', '#5f574f', '#c2c3c7', '#fff1e8', '#ff004d', '#ffa300', '#ffec27', '#00e436', '#29adff', '#83769c', '#ff77a8', '#ffccaa']],
    ['sweetie', 'Märchenfarben 16', 'nearest', ['#1a1c2c', '#5d275d', '#b13e53', '#ef7d57', '#ffcd75', '#a7f070', '#38b764', '#257179', '#29366f', '#3b5dc9', '#41a6f6', '#73eff7', '#f4f4f4', '#94b0c2', '#566c86', '#333c57']],
    ['c64', 'Heimcomputer 16', 'nearest', ['#000000', '#ffffff', '#880000', '#aaffee', '#cc44cc', '#00cc55', '#0000aa', '#eeee77', '#dd8855', '#664400', '#ff7777', '#333333', '#777777', '#aaff66', '#0088ff', '#bbbbbb']],
    ['zx', 'Acht Farben, zwei Helligkeiten', 'nearest', ['#000000', '#0000d7', '#d70000', '#d700d7', '#00d700', '#00d7d7', '#d7d700', '#d7d7d7', '#0000ff', '#ff0000', '#ff00ff', '#00ff00', '#00ffff', '#ffff00', '#ffffff']],
    /* Stufe 8b G3 (R4): Vorlagen 2+1 – zwei ruhige Farben plus eine Knallfarbe (nur angehängt) */
    ['papsig', 'Papier + Signalrot', 'nearest', ['#2b2926', '#efeae0', '#ff3b1f']],
    ['nachtgelb', 'Nacht + Neongelb', 'luma', ['#0d1220', '#c9d3e0', '#f2ff00']],
    ['cremekobalt', 'Creme + Kobalt', 'nearest', ['#1c1a17', '#f1e9d6', '#2b4bff']]
  ];

  // [id, label, glyphs, font]; glyphs are sorted by measured ink density at runtime
  D.CHARSETS = [
    ['classic', 'Klassisch', ' .:-=+*#%@', 'mono'],
    ['detail', 'Detailliert', " .'`^\",:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$", 'mono'],
    ['blocks', 'Blöcke', ' ░▒▓█', 'mono'],
    ['quads', 'Viertel', ' ▘▚▙█', 'mono'],
    ['braille', 'Braille', ' ⠁⠃⠇⠏⠟⠿⡿⣿', 'mono'],
    ['numbers', 'Zahlen', ' 1742356980', 'mono'],
    ['symbols', 'Symbole', ' ·-+×*#%&@', 'mono'],
    ['geo', 'Geometrie', ' ·∘○◎◍●', 'mono'],
    ['shapes', 'Formen', ' ▫▪□■◇◆', 'mono'],
    ['dots', 'Punkte', ' .·:•●', 'mono'],
    ['letters', 'Buchstaben', ' .coCOQ0@', 'mono'],
    ['lines', 'Linien', ' ─═╪╬█', 'mono'],
    ['binary', 'Binär', ' 01', 'mono'],
    ['hex', 'Hex', ' 0123456789ABCDEF', 'mono'],
    ['arrows', 'Pfeile', ' ←↖↑↗→⇒', 'mono'],
    ['cards', 'Karten', ' ♤♧♡♢♠♣♥♦', 'serif'],
    ['chess', 'Schach', ' ♙♘♗♖♕♔♟♞♝♜♛♚', 'serif'],
    ['stars', 'Sterne', ' ·⋆✧✦☆★✶', 'serif'],
    ['runes', 'Runen', ' ᛫ᛁᚾᛏᚢᚱᚠᛗᛞᛒ', 'serif'],
    ['greek', 'Griechisch', ' ιτλνπσδθΦΨΩ', 'serif'],
    ['kana', 'Katakana', ' ･ｰｼﾂﾐｸﾈﾓﾎﾊﾑﾘ', 'mono'],
    ['math', 'Mathe', ' ·−+±×÷∑∏∫∞≡', 'serif'],
    ['moon', 'Mondphasen', ' ○◔◑◕●', 'serif'],
    ['fraktur', 'Mittelalter', ' .,:ritnmacevuwgdbhkoMNEWB', 'serif'],
    ['initials', 'Initialen', ' ilnoaeABCDEFGHKMNRSW', 'serif'],
    ['pixel', 'Pixel', ' .:+xX#@', 'pixel'],
    ['lesbar', 'Lesbar', ' .,:;-~+=*iltcoxzvnXO08#%@', 'mono'],   /* Stufe 16: 25 Stufen aus Punkt, Doppelpunkt, Strich, Buchstaben, Ziffern, # und @ (ASCII-Szenen) */
    ['custom', 'Eigene', '', 'mono']
  ];
  D.FONTS = {
    mono: '"Peppermoth Mono", Consolas, monospace',
    serif: 'Georgia, "Times New Roman", serif',
    fraktur: 'Georgia, "Times New Roman", serif',   /* alter Schluessel aus gespeicherten Staenden (gebrochene Schrift gab es nur mit Office) */
    pixel: '"Peppermoth Pixel", "Peppermoth Mono", monospace',
    grotesk: '"Segoe UI Variable Text", "Segoe UI", system-ui, Arial, sans-serif'
  };

  D.GRADIENTS = [
    ['aurora', 'Aurora', ['#0b1026', '#1b4d89', '#22d3a6', '#b6f58c', '#f2ffe0']],
    ['sunset', 'Abendrot', ['#1a0b2e', '#6b1d5c', '#e2475b', '#ff9a3c', '#ffe7a3']],
    ['ocean', 'Ozean', ['#021526', '#03346e', '#2a7cc7', '#6ec6e6', '#e2f7ff']],
    ['dusk', 'Dämmerung', ['#120d1f', '#3b2a5c', '#8e5f9e', '#e3a6b4', '#fbe3d6']],
    ['ember', 'Glut', ['#0d0503', '#4a0e04', '#b8300a', '#ff7b1a', '#ffd28a']],
    ['mint', 'Minze', ['#04201c', '#0e5a4c', '#2fb39a', '#8ff0d0', '#effff9']],
    ['iris', 'Iris', ['#0c0820', '#2e1c77', '#6c4bd8', '#b39cff', '#f1ecff']],
    ['chrome', 'Chrom', ['#0a0a0a', '#3d3d3d', '#9a9a9a', '#e6e6e6', '#ffffff']],
    ['riso', 'Siebdruck', ['#141210', '#0b2d8f', '#ff3b1f', '#ffb3a6', '#efeae0']],
    ['acid', 'Acid', ['#0a0a0a', '#1f3b08', '#7cff00', '#e6ff6b', '#ffffff']],
    ['gold', 'Gold', ['#1a1408', '#6b4f1d', '#c9a227', '#f5e6a8', '#fffbe8']],
    ['blood', 'Blut', ['#0d0204', '#5a0612', '#b3122a', '#ff4d5e', '#ffd9dc']],
    ['neon', 'Neon', ['#07001a', '#3a00ff', '#ff00aa', '#00ffe1', '#ffffff']]
  ];

  D.GEN_TYPES = [['noise', 'Rauschen'], ['flow', 'Strömung'], ['cellular', 'Zellen'], ['gyroid', 'Gyroid'], ['truchet', 'Truchet'],
    ['interfere', 'Interferenz'], ['kaleido', 'Kaleido'], ['lines', 'Linien'], ['grid', 'Gitter'], ['golden', 'Goldene Spirale'],
    ['smoke', 'Rauch'], ['crystal', 'Kristall'], ['honeycomb', 'Waben'], ['bloom', 'Blüte'], ['sweep', 'Drehverlauf'], ['marble', 'Marmor'],
    ['plaid', 'Karo'], ['curtain', 'Vorhang'], ['stitch', 'Kreuzstich'], ['chladni', 'Chladni'], ['cassini', 'Cassini'], ['topo', 'Topografie'],
    ['eddy', 'Wirbel'], ['strata', 'Gesteinsschichten'], ['terrazzo', 'Terrazzo'], ['woodgrain', 'Holzmaserung']];
  D.LENSES = [['none', 'Keine'], ['z2', 'Quadrat z²'], ['z3', 'Kubik z³'], ['inv', 'Invers 1/z'], ['mobius', 'Möbius'], ['droste', 'Droste-Spirale'],
    ['julia', 'Julia'], ['exp', 'Exponential eᶻ'], ['sine', 'Sinus'], ['joukowski', 'Joukowski'], ['logpolar', 'Log-Polar'], ['tile', 'Kachel-Spiegel']];
  D.FINISHES = [['none', 'Keine'], ['metal', 'Metall'], ['glass', 'Glas'], ['liquid', 'Flüssig'], ['molten', 'Glühend'], ['paint', 'Farbe'],
    ['watercolor', 'Aquarell'], ['charcoal', 'Kohle'], ['ink', 'Tusche'], ['ceramic', 'Keramik']];
  D.SURFACES = [['none', 'Keiner'], ['canvas', 'Leinwand'], ['paper', 'Papier'], ['concrete', 'Beton'], ['stone', 'Stein'], ['wood', 'Holz'], ['plaster', 'Putz']];
  D.SS_SHAPES = [['circle', '', 'Kreis'], ['square', '', 'Quadrat'], ['diamond', '', 'Raute'], ['triangle', '', 'Dreieck'], ['plus', '', 'Plus'], ['x', '', 'Kreuz'],
    ['star', '', 'Stern'], ['heart', '', 'Herz'], ['ring', '', 'Ring'], ['hexagon', '', 'Sechseck'], ['hline', '', 'Strich —'], ['vline', '', 'Strich |'],
    ['slash', '', 'Schräg'], ['dot', '', 'Punkt'], ['empty', '', 'Leer']];

  D.ALGOS = [
    ['Bayer', [['bayer2', 'Bayer 2×2'], ['bayer4', 'Bayer 4×4'], ['bayer8', 'Bayer 8×8'], ['bayer16', 'Bayer 16×16'], ['custom', 'Eigene Matrix (zeichnen)']]],
    ['Rauschen', [['blue', 'Blaues Rauschen'], ['white', 'Weißes Rauschen'], ['ign', 'Interleaved Gradient'], ['organic', 'Organisch'], ['threshold', 'Schwelle (ohne)']]],
    ['Raster & Muster', [['cluster', 'Cluster-Punkt'], ['dots', 'Punktmuster'], ['lines-h', 'Linien —'], ['lines-v', 'Linien |'], ['lines-d', 'Linien /'],
      ['cross', 'Kreuzschraffur'], ['checker', 'Schachbrett'], ['brick', 'Ziegel'], ['wave', 'Wellen'], ['weave', 'Gewebe'], ['spiral', 'Spirale'], ['rings', 'Ringe'], ['moire', 'Moiré']]]
  ];
  D.KERNELS = [['fs', 'Floyd-Steinberg'], ['atkinson', 'Atkinson'], ['jjn', 'Jarvis-Judice-Ninke'], ['stucki', 'Stucki'], ['burkes', 'Burkes'],
    ['sierra3', 'Sierra-3'], ['sierra2', 'Sierra-2'], ['sierralite', 'Sierra leicht'], ['stevenson', 'Stevenson-Arce'], ['falsefs', 'Falsches Floyd-Steinberg']];

  /* effect definitions: [key, label, min, max, step, default] or {k,label,type,options,def} */
  /* Mischmodi: eine Quelle [id, Anzeigename, Shader-Index]. Die ersten 14 gelten fuer Ebenen und "Original mischen",
     alle 18 fuer den Misch-Knoten im Labor. BLEND13, BLEND_ID und MIX_MODES werden daraus abgeleitet. */
  D.BLEND_MODES = [['normal', 'Normal', 0], ['multiply', 'Multiplizieren', 1], ['screen', 'Negativ multipl.', 2], ['overlay', 'Überlagern', 3], ['soft', 'Weiches Licht', 4], ['hard', 'Hartes Licht', 5],
    ['dodge', 'Abwedeln', 6], ['burn', 'Nachbelichten', 7], ['lighten', 'Aufhellen', 8], ['darken', 'Abdunkeln', 9], ['difference', 'Differenz', 10], ['exclusion', 'Ausschluss', 11], ['luminosity', 'Luminanz', 12], ['color', 'Farbe', 13],
    ['add', 'Addieren', 14], ['subtract', 'Subtrahieren', 15], ['hue', 'Farbton', 16], ['lumakey', 'Helles drüber', 17]];
  D.BLEND_BASE = 14;
  D.deriveBlend = (modes, base) => {
    const core = modes.slice(0, base);
    const id = {}; core.forEach(m => { id[m[0]] = m[2]; });
    return { BLEND13: core.map(m => [m[0], m[1]]), BLEND_ID: id, MIX_MODES: modes.map(m => [m[0], m[1]]) };
  };
  const BL = D.deriveBlend(D.BLEND_MODES, D.BLEND_BASE);
  var BLEND13 = BL.BLEND13;
  D.BLEND_ID = BL.BLEND_ID; D.MIX_MODES = BL.MIX_MODES;
  const n = (k, label, min, max, step, def) => ({ k, label, min, max, step, def });
  const sel = (k, label, options, def) => ({ k, label, type: 'select', options, def });
  const chk = (k, label, def) => ({ k, label, type: 'check', def });
  const col = (k, label, def) => ({ k, label, type: 'color', def });
  D.FX = [
    { id: 'glow', label: 'Glühen', cat: 'Licht', params: [n('thr', 'Schwelle', 0, 1, 0.01, 0.55), n('amt', 'Stärke', 0, 4, 0.01, 1.2), n('rad', 'Radius', 1, 40, 0.5, 10), col('tint', 'Tönung', '#ffffff'), chk('dith', 'Glühen mit Dithering', false)] },
    { id: 'neoglow', label: 'Neo-Glühen (ASCII)', cat: 'Licht', params: [n('len', 'Länge', 4, 200, 1, 60), n('ang', 'Richtung', 0, 360, 1, 270), n('bri', 'Helligkeit', 0, 3, 0.01, 1.2), n('thr', 'Schwelle', 0, 1, 0.01, 0.45),
      n('rest', 'Rest sichtbar', 0, 1, 0.01, 0.55), n('bands', 'Lichtbänder', 0, 4, 0.01, 1), chk('pal', 'Bildfarben nutzen', true), col('col', 'Farbe', '#58ff9a')] },
    { id: 'fire', label: 'Feuer', cat: 'Licht', params: [sel('look', 'Feuer', [['ember', 'Glut'], ['inferno', 'Inferno'], ['blue', 'Blaue Stunde']], 'ember'), n('int', 'Intensität', 0, 1, 0.01, 0.65),
      n('heat', 'Hitzeflimmern', 0, 1, 0.01, 0.55), n('motion', 'Bewegung', 0, 1, 0.01, 0.4), n('keep', 'Bilddetails', 0, 1, 0.01, 0.75), sel('place', 'Platzierung', [['edges', 'An Kanten'], ['across', 'Über das Bild']], 'edges')] },
    { id: 'bokeh', label: 'Bokeh / Tilt-Shift', cat: 'Linse', params: [n('rad', 'Radius', 0, 40, 0.5, 10), n('hi', 'Lichtpunkte', 0, 1, 0.01, 0.5), n('tilt', 'Tilt-Shift', 0, 3, 0.01, 0), n('focus', 'Fokus-Höhe', 0, 1, 0.01, 0.5)] },
    { id: 'edge', label: 'Kantenleuchten', cat: 'Licht', params: [n('thr', 'Schwelle', 0, 1, 0.01, 0.15), n('amt', 'Stärke', 0, 3, 0.01, 1), col('col', 'Farbe', '#ff3b1f')] },
    { id: 'tone', label: 'Tonemapping', cat: 'Licht', params: [sel('op', 'Kurve', [['aces', 'ACES'], ['reinhard', 'Reinhard'], ['hable', 'Hable'], ['uchimura', 'Uchimura'], ['clamp', 'Clamp']], 'aces'), n('exp', 'Belichtung', -3, 3, 0.01, 0.3)] },
    { id: 'vignette', label: 'Vignette', cat: 'Licht', params: [n('amt', 'Stärke', 0, 1, 0.01, 0.6), n('soft', 'Weichheit', 0, 1, 0.01, 0.5), col('col', 'Farbe', '#000000')] },
    { id: 'hue', label: 'Farbrotation', cat: 'Farbe', params: [n('hue', 'Farbton', -180, 180, 1, 40), n('sat', 'Sättigung', 0, 2, 0.01, 1), n('bri', 'Helligkeit', 0, 2, 0.01, 1)] },
    { id: 'thermal', label: 'Wärmebild', cat: 'Farbe', params: [n('amt', 'Stärke', 0, 1, 0.01, 1)] },
    { id: 'blend', label: 'Original mischen', cat: 'Farbe', params: [sel('mode', 'Modus', BLEND13, 'overlay'), n('amt', 'Deckkraft', 0, 1, 0.01, 0.5)] },
    { id: 'cvd', label: 'Farbsehschwäche', cat: 'Farbe', params: [sel('type', 'Typ', [['protan', 'Protanopie'], ['deutan', 'Deuteranopie'], ['tritan', 'Tritanopie'], ['achro', 'Farbenblind']], 'deutan'), n('amt', 'Stärke', 0, 1, 0.01, 1)] },
    { id: 'chroma', label: 'Chromatische Aberration', cat: 'Linse', params: [n('amt', 'Stärke', 0, 0.06, 0.0005, 0.01)] },
    { id: 'rgbsplit', label: 'RGB-Versatz', cat: 'Linse', params: [n('amt', 'Abstand (px)', 0, 40, 0.5, 4), n('ang', 'Winkel', 0, 360, 1, 0), n('jit', 'Zittern', 0, 1, 0.01, 0)] },
    { id: 'wave', label: 'Welle', cat: 'Linse', params: [n('amp', 'Amplitude', 0, 0.1, 0.001, 0.01), n('freq', 'Frequenz', 0, 40, 0.1, 6), n('speed', 'Tempo', -10, 10, 0.1, 1), sel('axis', 'Achse', [['x', 'Horizontal'], ['y', 'Vertikal']], 'x')] },
    { id: 'kaleido', label: 'Kaleidoskop', cat: 'Linse', params: [n('seg', 'Segmente', 2, 16, 1, 6), n('rot', 'Drehung', 0, 360, 1, 0), n('zoom', 'Zoom', 0.3, 3, 0.01, 1)] },
    { id: 'mirror', label: 'Spiegeln', cat: 'Linse', params: [sel('mode', 'Achse', [['x', 'Links/Rechts'], ['y', 'Oben/Unten'], ['xy', 'Vierfach']], 'x')] },
    { id: 'scan', label: 'Scanlines', cat: 'Retro', params: [n('per', 'Abstand', 2, 16, 0.5, 3), n('dark', 'Dunkelheit', 0, 1, 0.01, 0.35), n('speed', 'Lauf', -5, 5, 0.1, 0)] },
    { id: 'crt', label: 'Röhrenmonitor', cat: 'Retro', params: [n('curve', 'Wölbung', 0, 1, 0.01, 0.25), n('mask', 'Maske', 0, 1, 0.01, 0.3), n('scan', 'Zeilen', 0, 1, 0.01, 0.25), n('vig', 'Vignette', 0, 1, 0.01, 0.5)] },
    { id: 'vhs', label: 'Videoband', cat: 'Retro', params: [n('jit', 'Zittern', 0, 2, 0.01, 0.6), n('bleed', 'Farbbluten', 0, 10, 0.1, 3), n('noise', 'Rauschen', 0, 1, 0.01, 0.3)] },
    { id: 'pixel', label: 'Pixeln (danach)', cat: 'Retro', params: [n('size', 'Größe', 1, 32, 1, 4)] },
    { id: 'grain', label: 'Filmkorn', cat: 'Retro', params: [n('amt', 'Stärke', 0, 1, 0.01, 0.15), n('size', 'Größe', 1, 6, 0.5, 1), chk('color', 'Farbig', false)] },
    { id: 'jpeg', label: 'JPEG-Glitch', cat: 'Glitch', params: [n('block', 'Blockgröße', 4, 64, 4, 16), n('amt', 'Menge', 0, 1, 0.01, 0.18), n('shift', 'Versatz', 0, 3, 0.01, 1), n('q', 'Stufen', 2, 32, 1, 6), n('rate', 'Wechsel/s', 0, 30, 0.5, 4), n('seed', 'Startwert', 0, 99, 1, 1)] },
    { id: 'sort', label: 'Pixelsortierung', cat: 'Glitch', params: [n('lo', 'Untere Schwelle', 0, 1, 0.01, 0.3), n('hi', 'Obere Schwelle', 0, 1, 0.01, 0.9), n('len', 'Länge', 2, 600, 1, 160), sel('dir', 'Richtung', [['h', 'Horizontal'], ['v', 'Vertikal']], 'v'), chk('rev', 'Umkehren', false)] },
    { id: 'slice', label: 'Glitch-Streifen', cat: 'Glitch', params: [n('amt', 'Versatz', 0, 0.5, 0.005, 0.08), n('count', 'Bänder', 2, 120, 1, 28), n('dens', 'Dichte', 0, 1, 0.01, 0.3), n('rate', 'Wechsel/s', 0, 30, 0.5, 6), chk('rgb', 'Farbversatz', true)] },
    { id: 'sweep', label: 'Scan-Durchlauf', cat: 'Glitch', params: [n('speed', 'Tempo', -5, 5, 0.05, 1), n('width', 'Breite', 0.01, 1, 0.01, 0.15), n('amt', 'Helligkeit', 0, 2, 0.01, 0.6), n('disp', 'Verzerrung', 0, 2, 0.01, 0.6), col('col', 'Farbe', '#7fe9ff')] },
    { id: 'echo', label: 'Echo / Datamosh', cat: 'Glitch', params: [sel('mode', 'Modus', [['mix', 'Schleier'], ['trail', 'Nachleuchten'], ['mosh', 'Datamosh']], 'trail'), n('decay', 'Nachhall', 0, 0.99, 0.01, 0.85), n('thr', 'Bewegungsschwelle', 0, 1, 0.01, 0.12)] },
    { id: 'ink', label: 'Tusche-Kanten (XDoG)', cat: 'Zeichnung', params: [n('sigma', 'Sigma', 0.3, 6, 0.05, 1.2), n('kk', 'k-Verhältnis', 1.1, 3, 0.01, 1.6), n('p', 'Schärfe (τ)', 0, 100, 0.5, 22), n('eps', 'Schwelle (ε)', 0, 1.5, 0.01, 0.62),
      n('phi', 'Weichheit (φ)', 1, 200, 1, 45), n('amt', 'Deckkraft', 0, 1, 0.01, 1), chk('only', 'Nur Linien', false), col('ink', 'Tinte', '#141210'), col('paper', 'Papier', '#efeae0')] },
    { id: 'plexus', label: 'Konstellation', cat: 'Zeichnung', params: [n('cell', 'Abstand', 6, 80, 1, 22), n('thr', 'Schwelle', 0, 1, 0.01, 0.4), n('line', 'Linienstärke', 0.3, 4, 0.05, 1), n('amt', 'Deckkraft', 0, 1, 0.01, 0.85),
      chk('only', 'Nur Netz', false), col('col', 'Farbe', '#efeae0'), col('bg', 'Hintergrund', '#141210')] },
    { id: 'dots', label: 'Punktefolie', cat: 'Zeichnung', params: [n('cell', 'Zellgröße', 3, 30, 0.5, 6), n('amt', 'Stärke', 0, 1, 0.01, 0.6), col('col', 'Farbe', '#141210')] },
    { id: 'geo', label: 'Geometrie-Ebene', cat: 'Geometrie', params: [
      n('dens', 'Knotendichte', 10, 400, 1, 140), n('thr', 'Kantenschwelle', 0, 1, 0.01, 0.12),
      sel('shape', 'Formen', [['bracket', 'Klammer'], ['circle', 'Kreis'], ['square', 'Quadrat'], ['diamond', 'Raute'], ['cross', 'Kreuz'], ['mixed', 'Gemischt'], ['none', 'Keine']], 'bracket'),
      n('minS', 'Min. Größe', 1, 40, 0.5, 4), n('maxS', 'Max. Größe', 2, 120, 0.5, 26), n('hier', 'Hierarchie', 0, 1, 0.01, 0.6), chk('tang', 'Tangenten-Marken', true),
      sel('links', 'Verbindungen', [['none', 'Keine'], ['proximity', 'Nähe'], ['delaunay', 'Delaunay'], ['chain', 'Kontur-Kette'], ['radial', 'Radial'], ['orthogonal', 'Orthogonal'], ['hybrid', 'Hybrid']], 'delaunay'),
      n('maxDist', 'Max. Abstand', 18, 400, 1, 110), n('lineW', 'Linienstärke', 0.2, 4, 0.05, 0.8), chk('motifs', 'Ankermotive', true), chk('labels', 'Koordinatenbeschriftung', true),
      chk('chain', 'Kreiskette', false), n('chainN', 'Kreise', 3, 15, 1, 7), n('chainAng', 'Kettenwinkel', 0, 180, 1, 35), n('chainR', 'Basisradius', 20, 400, 1, 120), n('chainRatio', 'Verhältnis', 0.55, 1.08, 0.01, 0.78),
      sel('grid', 'Gittersystem', [['none', 'Aus'], ['drafting', 'Zeichengitter'], ['editorial', 'Editorial'], ['fragment', 'Fragmente'], ['data', 'Daten-Index']], 'none'),
      n('gridMods', 'Module', 4, 28, 1, 12), n('gutter', 'Zwischenraum', 0, 20, 0.5, 6),
      sel('motion', 'Bewegung', [['none', 'Keine'], ['pulse', 'Signal-Puls'], ['scan', 'Scan'], ['assemble', 'Aufbauen'], ['orbit', 'Orbit'], ['wave', 'Kantenwelle']], 'pulse'),
      col('ink', 'Linienfarbe', '#efeae0'), col('acc', 'Akzentfarbe', '#ff3b1f'),
      sel('blend', 'Mischmodus', [['normal', 'Normal'], ['screen', 'Negativ multipl.'], ['multiply', 'Multiplizieren'], ['overlay', 'Überlagern'], ['difference', 'Differenz'], ['add', 'Addieren']], 'normal'),
      n('opacity', 'Deckkraft', 0, 1, 0.01, 0.9)] },
    { id: 'curtain', label: 'Spektral-Vorhang', cat: 'Geometrie', params: [sel('dir', 'Richtung', [['down', 'Nach unten'], ['up', 'Nach oben'], ['both', 'Beide']], 'down'), n('len', 'Länge (px)', 10, 600, 1, 180), n('thr', 'Kantenschwelle', 0.01, 0.6, 0.005, 0.12), n('amt', 'Deckkraft', 0, 1, 0.01, 0.9)] },
    { id: 'memory', label: 'Pixel-Gedächtnis', cat: 'Geometrie', params: [sel('mode', 'Programm', [['binary', 'Binärzellen'], ['echo', 'Horizontales Echo'], ['glyph', 'Glyphenwolke']], 'binary'), n('pitch', 'Zellgitter', 3, 48, 0.5, 9),
      n('cut', 'Binär-Schnitt', 0, 1, 0.01, 0.5), n('feed', 'Rückkopplung', 0, 1, 0.01, 0.5), n('ent', 'Entropie', 0, 1, 0.01, 0.3), n('amt', 'Deckkraft', 0, 1, 0.01, 0.85),
      col('ink', 'Tinte', '#1f3cff'), col('paper', 'Papier', '#efeae0'), col('acc', 'Akzent', '#ff3b1f')] },
    { id: 'smear', label: 'Farbschliere', cat: 'Malerei', params: [n('len', 'Länge', 2, 120, 1, 30), n('scale', 'Strömungsgröße', 0.5, 12, 0.1, 3), n('amt', 'Stärke', 0, 1, 0.01, 0.8), n('ridge', 'Pinselrillen', 0, 1, 0.01, 0.4)] },
    { id: 'paper', label: 'Knitterpapier', cat: 'Malerei', params: [n('amt', 'Stärke', 0, 1, 0.01, 0.8), n('scale', 'Faltengröße', 1, 20, 0.1, 5), n('ang', 'Lichtwinkel', 0, 360, 1, 135), n('ink', 'Tintenpfützen', 0, 1, 0.01, 0.5)] },
    { id: 'frame', label: 'Werkrahmen', cat: 'Zeichnung', params: [n('margin', 'Rand', 0, 0.2, 0.005, 0.06), col('paper', 'Papier', '#efeae0'), col('ink', 'Tinte', '#141210'), chk('marks', 'Passermarken', true), chk('info', 'Infotext', true)] }
  ];
  D.fxDef = id => D.FX.find(f => f.id === id);
  D.fxDefaults = id => { const o = {}; D.fxDef(id).params.forEach(p => { o[p.k] = p.def; }); return o; };

  D.ASPECTS = [['orig', 'Original'], ['1:1', '1:1'], ['4:5', '4:5'], ['3:4', '3:4'], ['2:3', '2:3'], ['3:2', '3:2'], ['16:9', '16:9'], ['9:16', '9:16'], ['21:9', '21:9']];

  /* looks: partial states merged onto defaults */
  D.BLEND13 = BLEND13;
  const fx = (id, p) => ({ id, on: true, p: Object.assign(D.fxDefaults(id), p || {}) });
  D.LOOKS = [
    { name: 'Zeitung', s: { style: { mode: 'halftone', ht: { mode: 'mono', shape: 'circle', cell: 7, angle: 45, rough: 0.12 } }, adj: { contrast: 18, sat: 0 }, fx: [fx('grain', { amt: 0.08 })] } },
    { name: 'CMYK Poster', s: { style: { mode: 'halftone', ht: { mode: 'cmyk', cell: 9, mis: 0.8, rough: 0.15, paper: '#f4efe4' } }, adj: { sat: 1.25, contrast: 12 } } },
    { name: 'Siebdruck Duo', s: { style: { mode: 'raster', algo: 'bayer8', px: 2 }, col: { key: 'risofluo', mode: 'luma', colors: ['#1c1b1a', '#0078bf', '#ff48b0', '#efeae0'] }, adj: { contrast: 20 }, fx: [fx('grain', { amt: 0.1 })] } },
    { name: 'Vier Grüntöne', s: { style: { mode: 'ed', px: 3, ed: { kernel: 'atkinson' } }, col: { key: 'gameboy', mode: 'luma', colors: ['#0f380f', '#306230', '#8bac0f', '#9bbc0f'] }, adj: { contrast: 25 }, fx: [fx('scan', { per: 3, dark: 0.18 })] } },
    { name: '1-Bit Atkinson', s: { style: { mode: 'ed', px: 1, ed: { kernel: 'atkinson' } }, col: { key: 'mac', mode: 'luma', colors: ['#000000', '#ffffff'] }, adj: { contrast: 10 } } },
    { name: 'ASCII Diffusor', s: { style: { mode: 'ascii', ascii: { set: 'classic', cell: 8, render: 'diffuse', diffuse: 1, bgImg: 0.55, lift: 0.35, color: 'source', bg: '#0a0908' } }, fx: [fx('glow', { thr: 0.45, amt: 0.6, rad: 5, tint: '#ffffff' })] } },
    { name: 'Terminal', s: { style: { mode: 'ascii', ascii: { set: 'classic', cell: 12, gamma: 0.4, lift: 0.4, fg: '#6dff9c', bg: '#0a2312', color: 'fg' } }, adj: { exposure: 0.3 }, fx: [fx('glow', { thr: 0.1, amt: 1.6, rad: 8, tint: '#7dffa8' }), fx('scan', { per: 3, dark: 0.3 }), fx('crt', { curve: 0.18 })] } },
    { name: 'Matrix', s: { style: { mode: 'ascii', ascii: { set: 'kana', cell: 16, gamma: 0.5, lift: 1, fg: '#c4ffd0', bg: '#02120a', color: 'fg', edges: false } }, adj: { exposure: 0.5, contrast: 45 }, fx: [fx('glow', { thr: 0.2, amt: 1.6, rad: 8, tint: '#58ff7c' })], mod: { 'style.ascii.offset': { amp: 1, rate: 0.4, shape: 'saw' } } } },
    { name: 'Mittelalter', s: { style: { mode: 'ascii', ascii: { set: 'fraktur', cell: 14, fg: '#2a1a0c', bg: '#e8d9b5', color: 'fg', invert: true } }, adj: { contrast: 20 }, fx: [fx('vignette', { amt: 0.7, col: '#5a3a14' }), fx('grain', { amt: 0.07 })] } },
    { name: 'Glitch Bote', s: { style: { mode: 'raster', algo: 'blue', px: 2, temporal: true }, col: { key: 'bw', mode: 'luma', colors: ['#141210', '#efeae0'] }, fx: [fx('rgbsplit', { amt: 5, jit: 0.6 }), fx('jpeg', { amt: 0.12 }), fx('sort', { lo: 0.45, hi: 1, len: 120 }), fx('scan', { per: 2, dark: 0.25 })] } },
    { name: 'Aquarell', s: { style: { mode: 'none', px: 1 }, adj: { kuwa: 'aniso', kuwaR: 8, sat: 1.25 }, fx: [fx('ink', { amt: 0.65, sigma: 1.4 }), fx('grain', { amt: 0.05 })] } },
    { name: 'Tusche', s: { style: { mode: 'none', px: 1 }, adj: { kuwa: 'gen', kuwaR: 4 }, fx: [fx('ink', { only: true, amt: 1, p: 30, eps: 0.6 })] } },
    { name: 'Videoband Nacht', s: { style: { mode: 'none', px: 1 }, adj: { contrast: 15, sat: 1.2 }, fx: [fx('vhs'), fx('chroma', { amt: 0.008 }), fx('crt', { curve: 0.2 }), fx('tone')] } },
    { name: '15-Bit Konsole', s: { style: { mode: 'raster', algo: 'bayer4', px: 2, spread: 0.25 }, col: { mode: 'channels', levels: 32 }, adj: { sat: 1.15 } } },
    { name: 'Hex-Mosaik', s: { style: { mode: 'mosaic', mosaic: { type: 'hex', cell: 16, gap: 0.14 } }, adj: { sat: 1.2 } } },
    { name: 'LED-Wand', s: { style: { mode: 'mosaic', mosaic: { type: 'led', cell: 10, gap: 0.3, gapColor: '#050505' } }, fx: [fx('glow', { thr: 0.35, amt: 1.3, rad: 6 })] } },
    { name: 'Höhenlinien', s: { style: { mode: 'contour', contour: { type: 'topo', levels: 18, width: 1.2, ink: '#141210', paper: '#efeae0' } } } },
    { name: 'Kupferstich', s: { style: { mode: 'contour', contour: { type: 'engrave', cell: 5, width: 1, warp: 1, ink: '#1b1a2e', paper: '#f3eee2' } }, adj: { contrast: 15 } } },
    { name: 'Konstellation', s: { style: { mode: 'none', px: 1 }, adj: { sat: 0.3, contrast: 30 }, fx: [fx('plexus', { only: true, cell: 18 })] } },
    { name: 'Wärmebild', s: { style: { mode: 'raster', algo: 'bayer4', px: 3 }, col: { mode: 'original' }, fx: [fx('thermal'), fx('scan', { per: 3, dark: 0.2 })] } },
    { name: 'Aurora Fluid', s: { src: { kind: 'gen' }, gen: { type: 'flow', grad: 'aurora' }, style: { mode: 'halftone', ht: { mode: 'color', cell: 9, paper: '#0b0b10', shape: 'circle' } } } },
    { name: 'Glut-Truchet', s: { src: { kind: 'gen' }, gen: { type: 'truchet', grad: 'ember', zoom: 1.4 }, style: { mode: 'raster', algo: 'bayer8', px: 3 }, col: { key: 'sunset', mode: 'luma', colors: ['#2b0a3d', '#7a1f5c', '#e2475b', '#ff9a3c', '#ffe7a3'] } } },
    { name: 'Formwandler', s: { style: { mode: 'shapes', shapes: { cell: 13, sizeLum: 0.5, bg: '#141210', bands: [{ shape: 'dot', w: 1, size: 0.7, color: '#3a3631' }, { shape: 'plus', w: 1, size: 0.9, color: '#ff3b1f' }, { shape: 'circle', w: 1, size: 0.95, color: '#efeae0' }, { shape: 'star', w: 0.6, size: 1.2, color: '#ffe600' }] } } } },
    { name: 'Herzblut', s: { style: { mode: 'shapes', shapes: { cell: 16, hex: true, sizeLum: 0.7, spin: 0.15, bg: '#1a0610', bands: [{ shape: 'empty', w: 1, size: 0.5, color: '#000000' }, { shape: 'heart', w: 1, size: 0.8, color: '#7a1030' }, { shape: 'heart', w: 1, size: 1, color: '#ff3b6b' }, { shape: 'heart', w: 1, size: 1.15, color: '#ffd1dc' }] } } } },
    { name: 'Neo Terminal', s: { style: { mode: 'ascii', ascii: { set: 'detail', cell: 10, gamma: 0.45, bgImg: 0.25, fg: '#4de8ff', bg: '#052028', color: 'fg' } }, fx: [fx('neoglow', { pal: false, col: '#4de8ff', len: 80, thr: 0.2, bri: 1.8 }), fx('scan', { per: 3, dark: 0.25 })] } },
    { name: 'Feuer', s: { style: { mode: 'none', px: 1 }, adj: { contrast: 15 }, fx: [fx('fire', { int: 0.75 })] } },
    { name: 'Delaunay-Porträt', s: { style: { mode: 'none', px: 1 }, adj: { sat: 0.2, contrast: 25, exposure: -0.4 }, fx: [fx('geo', { links: 'delaunay', shape: 'circle', chain: true })] } },
    { name: 'Blaupause', s: { style: { mode: 'contour', contour: { type: 'topo', levels: 22, width: 0.9, ink: '#dfe9ff', paper: '#123a8f' } }, fx: [fx('geo', { grid: 'drafting', links: 'orthogonal', shape: 'cross', ink: '#dfe9ff', acc: '#ffffff', motion: 'scan' })] } },
    { name: 'Editorial-Linien', s: { style: { mode: 'halftone', ht: { mode: 'mono', cell: 6, shape: 'line', angle: 0 } }, fx: [fx('geo', { grid: 'editorial', links: 'none', shape: 'bracket', ink: '#efeae0', acc: '#ff3b1f', blend: 'difference', labels: true, thr: 0.08 })] } },
    { name: 'Spektral', s: { style: { mode: 'none', px: 1 }, adj: { sat: 1.3 }, fx: [fx('curtain', { len: 260 }), fx('scan', { per: 2, dark: 0.15 })] } },
    { name: 'Pixel-Gedächtnis', s: { style: { mode: 'raster', algo: 'bayer4', px: 2 }, col: { key: 'riso', mode: 'luma', colors: ['#0b2d8f', '#efeae0'] }, fx: [fx('memory', { mode: 'binary', amt: 0.55 }), fx('memory', { mode: 'echo', amt: 0.6 })] } },
    { name: 'Farbschliere', s: { style: { mode: 'none', px: 1 }, adj: { kuwa: 'gen', kuwaR: 5, sat: 1.3 }, fx: [fx('smear'), fx('paper', { amt: 0.6 })] } },
    { name: 'Tilt-Shift', s: { style: { mode: 'none', px: 1 }, adj: { sat: 1.35, contrast: 20 }, fx: [fx('bokeh', { tilt: 2.2, rad: 12, focus: 0.45 }), fx('vignette', { amt: 0.4 })] } },
    { name: 'Flüssigmetall', s: { src: { kind: 'gen' }, gen: { type: 'marble', grad: 'chrome', finish: 'metal', relief: 1.5 }, style: { mode: 'none', px: 1 } } },
    { name: 'Glas-Droste', s: { src: { kind: 'gen' }, gen: { type: 'flow', grad: 'iris', lens: 'droste', finish: 'glass' }, style: { mode: 'halftone', ht: { mode: 'color', cell: 7, paper: '#0b0b10' } } } },
    { name: 'Chladni-Sand', s: { src: { kind: 'gen' }, gen: { type: 'chladni', grad: 'gold', surf: 'paper', surfAmt: 0.6 }, style: { mode: 'ed', px: 2, ed: { kernel: 'atkinson' } }, col: { key: 'gold', mode: 'luma', colors: ['#1a1408', '#6b4f1d', '#c9a227', '#f5e6a8'] } } },
    { name: 'Kaleido-Code', s: { src: { kind: 'gen' }, gen: { type: 'kaleido', grad: 'iris' }, adj: { contrast: 35 }, style: { mode: 'ascii', ascii: { set: 'geo', cell: 10, gamma: 0.6, bgImg: 0.5, color: 'source', bg: '#07051a' } } } }
  ];

  root.DotData = D;
})(typeof self !== 'undefined' ? self : this);
