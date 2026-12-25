/* Peppermoth - Stufe 15 A: englische Texte (Deutsch -> Englisch). Schluessel = der deutsche Quelltext exakt so, wie er an t()/tr()/data-i18n steht.
   Begriffe nach tools/glossar-en.js. Platzhalter {name} bleiben in beiden Sprachen gleich. Geladen vor i18n.js (global PMLang.en); in Node per require.
   Neue Eintraege: node tools/i18nscan.js --missing zeigt, was noch fehlt. Kein Emoji.
   Derselbe deutsche Text, an verschiedenen Stellen verschieden uebersetzt: drei Muster fuer Kontextschluessel (der Grundschluessel ohne Zusatz muss ebenfalls existieren):
     1) 'Rechteck@Welle'   - app.js trx('Rechteck', 'Welle'): Zusatz nach @; ohne Treffer gilt der Grundschluessel 'Rechteck' (Standard: Rectangle, Wellenform: Square).
     2) 'Wiederholen (Knoten)' - Zusatz in Klammern, der Schluessel selbst ist der ganze Text; die Anzeigestelle ruft t('Wiederholen (Knoten)') (Ergebnis ohne Klammer: Repeat); trc() setzt den Anfangsbuchstaben gross.
     3) 'Schatten{c}'      - Suffix {c} (cutedit.js, zonesui.js: trc() ruft tr(s + '{c}', { c: '' })) fuer deutsche Woerter mit zwei englischen Entsprechungen; der Wert endet ebenfalls auf {c}, das beim Einsetzen leer wird.
   Welche Datei? Gruppe 1: app.js/calm.js; 2: Labor, Kette, Bibliothek, Buehne, Karten, Mischpult; 3: Daten, Zonen, Ausschneiden, Objekte; 4: Erzeuger, Kraefte, Wetter, Impulse, Plakat, Showreel; 5: Einstellungen und Klaenge.
   Schluessel stehen nur in EINER Datei; tests/i18n-glossar.test.js prueft Doppelungen mit abweichender Uebersetzung und die Kernbegriffe aus tools/glossar-en.js. */
(function (root) {
  var en = {
    /* ---- Kopf (index.html) ---- */
    'Arbeitsbereich': 'Workspace',
    'Einfach': 'Simple', 'Kurz': 'Quick',
    'Einfach: Bild, Stil, vier Regler (Umschalt+Tab)': 'Simple: image, style, four sliders (Shift+Tab)',
    'Studio': 'Studio', 'Regler': 'Sliders',
    'Studio: Regler & Karten (Umschalt+Tab)': 'Studio: sliders and cards (Shift+Tab)',
    'Labor': 'Lab', 'Knoten': 'Nodes',
    'Labor: Knoten frei verbinden (Umschalt+Tab)': 'Lab: connect nodes freely (Shift+Tab)',
    'Aktionen': 'Actions',
    'Rückgängig': 'Undo', 'Rückgängig (Strg+Z)': 'Undo (Ctrl+Z)',
    'Wiederholen': 'Redo', 'Wiederholen (Strg+Y)': 'Redo (Ctrl+Y)',
    'Öffnen': 'Open', 'Datei öffnen (Strg+O)': 'Open file (Ctrl+O)',
    'Datei': 'File', 'Projekt und Fehlerprotokoll': 'Project and error log',
    'Bibliothek': 'Library', 'Stil-Bibliothek: Looks, Rezepte, Voreinstellungen': 'Style library: looks, recipes, presets',
    'Mehr': 'More', 'Zufall, Varianten, Hell/Dunkel, Hilfe': 'Random, variations, light/dark, help',
    'Zufall': 'Random', 'Alles zufällig (R)': 'Randomize everything (R)',
    'Sperren': 'Lock', 'Zufall: Gruppen sperren, damit sie beim Würfeln bleiben': 'Random: lock groups so they stay when rolling',
    'Zufall: Gruppen sperren': 'Random: lock groups',
    'Varianten': 'Variations', '9 Varianten zum Auswählen (G)': 'Pick from 9 variations (G)',
    'Hell / Dunkel': 'Light / dark', 'Hell oder Dunkel': 'Light or dark',
    'Sprache wechseln: Deutsch oder English': 'Switch language: English or Deutsch',
    'Sprache: Deutsch / English': 'Language: English / Deutsch', 'DE / EN': 'EN / DE',
    'Verlauf als Bildstreifen: die letzten 20 Stände ansehen und anspringen': 'History as filmstrip: view and jump to the last 20 states',
    'Stil-Bibliothek öffnen – {n} Einträge (Looks, Rezepte, Voreinstellungen)': 'Open style library – {n} entries (looks, recipes, presets)',
    'Hilfe': 'Help', 'Hilfe und Tastenkürzel (? oder F1)': 'Help and keyboard shortcuts (? or F1)',
    'Exportieren': 'Export', 'Bild, Video oder Datei exportieren (Strg+S)': 'Export image, video or file (Ctrl+S)',

    /* ---- Arbeitsflaeche (index.html) ---- */
    'Knoten-Labor': 'Node lab', 'Labor-Werkzeuge': 'Lab tools',
    'Einstellungen': 'Settings', 'Vorschau': 'Preview', 'Status': 'Status',
    'VORHER': 'BEFORE', 'NACHHER': 'AFTER',
    'Ansicht': 'View',
    'Abspielen / Pause (Leertaste)': 'Play / pause (Space)', 'Abspielen oder Pause': 'Play or pause',
    'Video-Position': 'Video position',
    'Verschieben (H)': 'Pan (H)', 'Verschieben': 'Pan',
    'Ebenen bewegen, skalieren, drehen (V)': 'Move, scale and rotate layers (V)', 'Ebenen bewegen': 'Move layers',
    'Ebenenleiste ein- oder ausklappen': 'Show or hide the layer bar', 'Ebenenleiste': 'Layer bar',
    'Werkzeuge': 'Tools', 'Weitere Werkzeuge': 'More tools',
    'Weitere Werkzeuge: Pinsel, Linse, Pipette, Zone, Kraft, Keyframes, Fadenkreuz': 'More tools: brush, lens, eyedropper, zone, force, keyframes, crosshair',
    'Fluid-Pinsel (L)': 'Fluid brush (L)', 'Fluid-Pinsel': 'Fluid brush',
    'Cursor-Linse (K)': 'Cursor lens (K)', 'Cursor-Linse': 'Cursor lens',
    'Pipette: Farbe in die Palette (P)': 'Eyedropper: add a color to the palette (P)', 'Pipette': 'Eyedropper',
    'Zeichnen für den Zeichnen-Knoten (D)': 'Draw for the Draw node (D)', 'Zeichnen': 'Draw',
    'Zone malen (Z)': 'Paint zone (Z)', 'Zone malen': 'Paint zone',
    'Kraft setzen: Pfeil ziehen oder Punkt setzen (W)': 'Place force: drag an arrow or set a point (W)', 'Kraft setzen': 'Place force',
    'Keyframe-Zeitleiste (T)': 'Keyframe timeline (T)', 'Keyframe-Zeitleiste': 'Keyframe timeline',
    'Fadenkreuz & Lupe (I)': 'Crosshair & loupe (I)', 'Fadenkreuz und Lupe': 'Crosshair and loupe',
    'Verkleinern (−)': 'Zoom out (−)', 'Einpassen (F, Doppelklick)': 'Fit (F, double-click)', 'Vergrößern (+)': 'Zoom in (+)',
    'Stand merken: Schnappschuss, später vergleichen (Esc blendet die Leiste aus)': 'Take a snapshot to compare later (Esc hides the bar)', 'Stand merken': 'Take snapshot',
    'Vorher / Nachher (B)': 'Before / after (B)', 'Vorher oder Nachher': 'Before or after',
    'Quelle': 'Source', 'ersetzt das Bild': 'replaces the image',
    'Ebene': 'Layer', 'liegt obenauf': 'sits on top',
    'Hintergrund': 'Background', 'scheint durch den Stil': 'shows through the style',
    'Abbrechen': 'Cancel',
    'Impulse': 'Impulses', 'Schnappschüsse': 'Snapshots', 'Knoten-Einstellungen': 'Node settings', 'Modulation': 'Modulation',

    /* ---- Datei-Menue und Mehr-Menue (app.js, uiscale.js) ---- */
    'Von Grund auf …': 'From scratch …', 'Erzeuger': 'Generator',
    'Neues Projekt': 'New project', 'Einstellungen zurück': 'Reset settings',
    'Verlauf als Bildstreifen': 'History as filmstrip', 'letzte 20 Stände': 'last 20 states',
    'Projekt speichern': 'Save project', '.dotlab': '.dotlab',
    'Projekt öffnen …': 'Open project …', 'Strg+Umschalt+O': 'Ctrl+Shift+O',
    'Zierde: Laufband, Stempel, Siegel': 'Decoration: ticker, stamp, seal',
    'Farbe der Oberfläche folgt dem Look': 'Interface color follows the look',
    'Fehlerprotokoll kopieren': 'Copy error log', 'Protokoll kopiert': 'Log copied',
    'Fehlerprotokoll leeren': 'Clear error log', 'Protokoll geleert': 'Log cleared',
    'Über Peppermoth': 'About Peppermoth', 'an': 'on', 'aus': 'off', 'leer': 'empty', '{n} Einträge': '{n} entries',
    'Oberfläche': 'Interface', 'Größe der Oberfläche': 'Interface size', 'Oberfläche {p} %': 'Interface {p} %',
    'Das Fenster ist dafür zu schmal (nötig: {px} px); die Wahl wird gemerkt': 'The window is too narrow for this (needs {px} px); your choice is remembered',
    'Sperren ({n})': 'Lock ({n})', '{n} gesperrt': '{n} locked', 'gesperrt': 'locked', 'frei': 'free', 'Jetzt würfeln': 'Roll now',
    '{name} beim Würfeln beibehalten': 'Keep {name} when rolling',
    '{name} beim Würfeln beibehalten – zum Freigeben klicken': 'Keeping {name} when rolling – click to release',
    'Stil': 'Style', 'Farbe': 'Color', 'Effekte': 'Effects', 'Bewegung': 'Motion', 'Bild anpassen': 'Adjust image',
    'Dunkles Thema': 'Dark theme', 'Dunkles Thema: an': 'Dark theme: on', 'Dunkles Thema: aus': 'Dark theme: off',
    'Dunkles Thema ist an – klicken für das helle': 'Dark theme is on – click for the light one',
    'Helles Thema ist an – klicken für das dunkle': 'Light theme is on – click for the dark one',
    'BLAUES RAUSCHEN': 'BLUE NOISE', 'PIXELSORTIERUNG': 'PIXEL SORTING', 'KUPFERSTICH': 'ENGRAVING', 'MOSAIK': 'MOSAIC',

    /* ---- Hilfe (help.js) ---- */
    'So geht’s': 'How it works', 'Hilfe schließen': 'Close help', 'Schließen': 'Close', 'Tastenkürzel': 'Keyboard shortcuts', 'oder': 'or',
    'Strg': 'Ctrl', 'Umschalt': 'Shift', 'Leertaste': 'Space', '1 bis 9': '1 to 9', '+ und −': '+ and −',
    'Bild öffnen': 'Open image',
    'Mit „Öffnen“ im Kopf (Strg+O) ein Bild oder Video laden, oder die Datei ins Fenster ziehen.': 'Use “Open” in the header (Ctrl+O) to load an image or video, or drag the file into the window.',
    'Stil wählen': 'Choose a style',
    'Auf der Karte „Stil“: Dither, Halbton, ASCII und mehr. Das Bild ändert sich sofort.': 'On the “Style” card: dither, halftone, ASCII and more. The image updates instantly.',
    'Anpassen': 'Adjust',
    'Regler ziehen. „Zufall“ und „Varianten“ im Kopf geben Ideen, „Rückgängig“ (Strg+Z) nimmt Schritte zurück.': 'Drag the sliders. “Random” and “Variations” in the header give you ideas, “Undo” (Ctrl+Z) steps back.',
    'Look aus der Bibliothek': 'Pick a look from the library',
    'Mit „Bibliothek“ im Kopf: fertige Looks und Rezepte, ein Klick übernimmt sie.': 'Use “Library” in the header for ready-made looks and recipes; one click applies them.',
    'Text setzen': 'Add text',
    'Auf der Karte „Text“ schreiben. Im Bild lässt sich der Text an den Griffen verschieben, vergrößern und drehen.': 'Type on the “Text” card. In the image, drag the handles to move, resize and rotate the text.',
    '„Exportieren“ im Kopf (Strg+S) speichert Bild, Video oder Datei.': '“Export” in the header (Ctrl+S) saves an image, video or file.',
    'Unter „Datei“ den Eintrag „Projekt speichern“ (Strg+Umschalt+S): alle Einstellungen und Bilder in einer .dotlab-Datei, zum Weiterarbeiten wieder zu öffnen.': 'Under “File”, choose “Save project” (Ctrl+Shift+S): all settings and images go into one .dotlab file you can reopen to keep working.',
    'Ansichten': 'Views',
    'Oben wechselt die Ansicht: „Einfach“ zeigt nur das Nötigste, „Studio“ alle Regler, „Labor“ verbindet Bausteine als Knoten. „Von Grund auf“ unter „Datei“ zeichnet ein Bild ohne Vorlage.': 'Switch views at the top: “Simple” shows only the essentials, “Studio” all sliders, “Lab” connects blocks as nodes. “From scratch” under “File” draws an image without a template.',
    'Bearbeiten': 'Edit', 'Allgemein': 'General',
    'Projekt öffnen': 'Open project',
    'Wiederholen (auch Strg+Y)': 'Redo (also Ctrl+Y)', 'Alles zufällig': 'Randomize everything', 'Befehlspalette': 'Command palette',
    'Einfach, Studio, Labor wechseln': 'Switch between Simple, Studio and Lab', 'Karte der Seitenleiste öffnen': 'Open a sidebar card',
    'Einpassen': 'Fit', 'Vergrößern und verkleinern': 'Zoom in and out', 'Auf 100 %': 'Zoom to 100 %', 'Vorher und Nachher': 'Before and after',
    'Zeichnen (nur im Labor)': 'Draw (Lab only)', 'Menü, Fenster oder Werkzeug schließen': 'Close menu, window or tool', 'Diese Hilfe': 'This help',
    'Die Kürzel gelten, solange kein Eingabefeld aktiv ist. Alles andere findet die Befehlspalette (Strg+K).': 'Shortcuts work as long as no input field is active. The command palette (Ctrl+K) finds everything else.',

    /* ---- Ueber-Dialog (brand.js) ---- */
    'Über {name}': 'About {name}', 'Dither, Halbton und ASCII für Bild und Bewegung.': 'Dither, halftone and ASCII for image and motion.',

    /* ---- Statuszeile (status.js) ---- */
    'Raster': 'Pattern dither', 'Diffusion': 'Error diffusion', 'Halftone': 'Halftone', 'Höhenlinien': 'Contours', 'Mosaik': 'Mosaic',
    'Formwandler': 'Shape shifter', 'Separation': 'Separation', 'Ohne Stil': 'No style',
    'Pixel': 'pixels', 'Zeichen': 'characters', 'Zellen': 'cells', 'Formen': 'shapes', 'Rasterpunkte': 'halftone dots',
    'Linie': 'line', 'Linien': 'lines', 'Punkte': 'points', 'Ebenen': 'layers', 'Live': 'Live', 'läuft': 'running',

    /* ---- Befehlspalette (palette.js) ---- */
    'Befehl suchen': 'Search commands', 'Regler, Effekt, Stil, Palette …': 'Slider, effect, style, palette …', 'Ergebnisse': 'Results',
    'Pfeiltasten wählen': 'Arrow keys select', 'Enter ausführen': 'Enter runs', 'Esc schließen': 'Esc closes', 'Strg K': 'Ctrl K',
    'Tippen sucht in allen Reglern, Stilen, Effekten und Looks': 'Type to search all sliders, styles, effects and looks',
    '1 Treffer': '1 result', '{n} Treffer': '{n} results', 'Nichts gefunden': 'Nothing found',
    'Fehlgeschlagen: {name}': 'Failed: {name}',
    '„{label}“ ist im aktuellen Modus nicht sichtbar – Tab {tab} geöffnet.': '“{label}” is not visible in the current mode – tab {tab} opened.',
    'Zuletzt': 'Recent', 'Häufig': 'Common',
    'Effekt': 'Effect', 'Palette': 'Palette', 'Look': 'Look', 'Rezept': 'Recipe', 'Voreinstellung': 'Preset', 'Baustein': 'Block', 'Aktion': 'Action',
    'Eigener': 'Custom', 'Eigene Palette': 'Custom palette', 'Baukasten': 'Style builder',
    'Schnappschuss: {name}': 'Snapshot: {name}', 'Vergleichen mit: {name}': 'Compare with: {name}', 'Anwenden': 'Apply', 'Teilungsansicht': 'Split view',
    'Baukasten: {fach}: {belegung}': 'Style builder: {fach}: {belegung}', 'Szene: {name}': 'Scene: {name}', 'Belegung': 'Choice',
    'Baukasten: Alles würfeln': 'Style builder: roll everything',
    'Stil-Bibliothek öffnen': 'Open style library', 'Looks, Rezepte': 'Looks, recipes',
    'Hilfe und Tastenkürzel': 'Help and keyboard shortcuts',
    'Daumenkino': 'Flipbook', 'Looks': 'Looks', 'Showreel exportieren': 'Export showreel', 'Export': 'Export',
    'Plakat bauen …': 'Build poster …', 'Plakat': 'Poster',
    'Farbvarianten': 'Color variations', 'Knallfarbe dazugeben': 'Add a vivid color',
    'Zufall würfeln': 'Roll random',
    'Zufall: Stil sperren/freigeben': 'Random: lock/unlock style', 'Zufall: Farbe sperren/freigeben': 'Random: lock/unlock color',
    'Zufall: Effekte sperren/freigeben': 'Random: lock/unlock effects', 'Zufall: Bewegung sperren/freigeben': 'Random: lock/unlock motion',
    'Zufall: Bild anpassen sperren/freigeben': 'Random: lock/unlock image adjustments',
    'Neu wachsen': 'Regrow', 'Neue Zone …': 'New zone …', 'Zonen': 'Zones', 'Werkzeug': 'Tool', 'Kräfte': 'Forces', 'Karte': 'Card',
    'Motiv und Hintergrund trennen': 'Separate subject and background', 'Objekte': 'Objects', 'Objekt bearbeiten': 'Edit object',
    'Zurück zum Projekt': 'Back to project', 'Angleichen': 'Match', 'Ebenenleiste ein/aus': 'Toggle layer bar', 'Bühne': 'Stage',
    'Bild einfügen': 'Paste image', 'Schnappschuss merken': 'Take snapshot', 'Palette speichern …': 'Save palette …',
    'Bild exportieren': 'Export image', 'Vorher/Nachher-Vergleich': 'Before/after comparison', 'Hell/Dunkel wechseln': 'Toggle light/dark',
    'Bildkorrektur auf Standard': 'Reset image adjustments', 'Bild': 'Image', 'Auto-Tonwert': 'Auto tone'
  };
  root.PMLang = root.PMLang || {};
  root.PMLang.en = en;
  /* Teil-Dateien lang/en-g1..g4.js ergaenzen PMLang.en (Browser: eigene script-Tags danach; Node: hier einlesen) */
  if (typeof module !== 'undefined' && module.exports) {
    ['./en-g1.js', './en-g2.js', './en-g3.js', './en-g4.js', './en-g5.js', './en-g6.js', './en-g7.js', './en-g8.js'].forEach(function (f) { try { var p = require(f); for (var k in p) en[k] = p[k]; } catch (e) {} });
    module.exports = en;
  }
})(typeof window !== 'undefined' ? window : globalThis);
