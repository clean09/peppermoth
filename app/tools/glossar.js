'use strict';
/* DotLab Phase 2 D13 - Begriffsliste fuer die Oberflaeche (Node-Modul, wird NICHT in der App geladen).
   Wird von tools/wordscan.js gelesen. Aenderungen hier sind begruendet zu halten. */

/* ---------- Feste Begriffe ----------
   "Raster" hatte vier Bedeutungen. Heute gilt genau eine:
     Raster        = nur der Stilmodus "Raster" (Dithering mit Mustern: Bayer, Rauschen, Muster; "Raster-Dithering").
     Rasterpunkte  = der Halftone-Stil (Gruppe "Rasterpunkte"), Abstand der Punkte = "Punktabstand".
     Gitter        = jede Hilfsstruktur aus Zellen oder Linien (Mosaik-Gitter, Zeichengitter, Zellgitter, Gittersystem).
     Punktefolie   = der Effekt, der eine Punktfolie ueber das Bild legt (frueher "Rasterfolie").
   "durch das Raster" (= durch den Stil) heisst jetzt "durch den Stil"; "mitgerastert" heisst "mit dem Stil bearbeitet". */
const terms = [
  { begriff: 'Raster (Dithering)', deutsch: 'Raster', hinweis: 'Nur Stilmodus Dithering-Raster.' },
  { begriff: 'Halftone-Punkte', deutsch: 'Rasterpunkte', hinweis: 'Abstand: Punktabstand.' },
  { begriff: 'Zellstruktur / Hilfslinien', deutsch: 'Gitter', hinweis: 'Mosaik, Zeichengitter, Zellgitter.' },
  { begriff: 'Punktfolie-Effekt', deutsch: 'Punktefolie', hinweis: 'frueher Rasterfolie' },
  { begriff: 'Stilwirkung auf Ebenen', deutsch: 'durch den Stil', hinweis: 'nicht "durch das Raster"' },
  { begriff: 'Mischmodus', deutsch: 'Mischmodus', hinweis: 'nicht "Blend"/"Blendmodus"' },
  { begriff: 'Deckkraft', deutsch: 'Deckkraft', hinweis: 'nicht "Opacity"/"Alpha"' },
  { begriff: 'Weichzeichnen', deutsch: 'Weichzeichnen', hinweis: 'nicht "Blur"' },
  { begriff: 'Ebene', deutsch: 'Ebene', hinweis: 'nicht "Layer"' },
  { begriff: 'Schwelle', deutsch: 'Schwelle', hinweis: 'nicht "Threshold"' },
  { begriff: 'Stil-Baukasten (sechs Zutaten)', deutsch: 'Baukasten', hinweis: 'Karte und Oberbegriff; nicht "Kit"/"Toolkit"' },
  { begriff: 'Zutat des Baukastens (Bild, Linie, Material, Schrift, Farbe, Aufbau)', deutsch: 'Fach', hinweis: 'nicht "Slot"' },
  { begriff: 'Auswahl in einem Fach', deutsch: 'Belegung', hinweis: 'nicht "Preset" (Preset = Voreinstellung der Bibliothek)' },
  { begriff: 'Bereich, in dem ein Stil oder Effekt wirkt', deutsch: 'Zone', hinweis: 'Karte „Zonen“, Chip „Wirkt auf“ (früher „Wo?“) (Überall, Motiv, Hintergrund, eigene Zonen). Arten: Form, Verlauf, Helligkeit, Farbe, Ausschnitt. Eigenschaften: Umkehren, Weicher Rand, Stärke. Nicht „Maske“ als Bedienwort für neue Texte.' },
  { begriff: 'Zone mit dem Pinsel auf der Vorschau anlegen', deutsch: 'Zone malen', hinweis: 'Werkzeug (Z), Leiste: Malen, Radieren, Kanten folgen, Größe, Härte. Nach dem ersten Strich: „Was soll hier anders sein?“ (Effekt hinzufügen, Anderer Stil, Hier kein Stil).' },
  { begriff: 'Aus dem Freigestellten zwei Objekte machen (Hintergrund = Projekt, Motiv = eigenes Objekt mit eigenem Stil)', deutsch: 'Motiv und Hintergrund trennen', hinweis: 'Knopf in Karte „Zonen“ und Quelle, Befehlspalette. Feldquelle „Zone“ im Bewegungsfenster: Wert innen und außen verschieden.' },
  { begriff: 'Wuchs-Erzeuger (Linien, die wachsen)', deutsch: 'Wuchs', hinweis: 'Regler: Wildheit (nicht "Chaos"), Symmetrie, Wachstum (nicht "Growth"/"Progress"); Knopf: Neu wachsen' },
  { begriff: 'Ein Objekt einzeln bearbeiten (alle Karten wirken nur auf seinen Look)', deutsch: 'Objekt bearbeiten', hinweis: 'Hineingehen per Doppelklick oder Eingabetaste; Kopfzeile „Projekt › Name“, Zurück oder Esc beendet. Nicht "Isolationsmodus"/"Solo".' },
  { begriff: 'Objekt an den Untergrund anpassen (Helligkeit, Kontrast, Sättigung, Wärme)', deutsch: 'Angleichen', hinweis: 'Knopf am Objekt und in der Kopfzeile; nicht "Match"/"Harmonisieren".' },
  { begriff: 'Schatten, Kontur und Leuchtrand eines Objekts', deutsch: 'Schatten & Kontur', hinweis: 'Abschnitt der Objekt-Karte; Leuchtrand statt "Glow".' },
  { begriff: 'Streifen neben der Vorschau mit allen Objekten von oben nach unten', deutsch: 'Ebenenleiste', hinweis: 'Zeile: Vorschaubild, Name, Platz, Auge, Schloss, Zonenpunkt. Unterste Zeile = Projekt. Ziehen oder Alt+Pfeil sortiert; Befehlspalette: Ebenenleiste ein/aus' },
  { begriff: 'Wie ein Objekt zum Projekt-Stil steht', deutsch: 'Platz', hinweis: 'Drei Plätze: Geht mit (läuft durch Stil und Effekte des Projekts), Eigener Look (eigener Stil), Bleibt wie es ist (unverändert darüber)' },
  { begriff: 'Bild per Ziehen oder Strg+V auf die Vorschau legen', deutsch: 'Hineinwerfen', hinweis: 'Menü: Als Ganzes, Als Motiv, Als neuer Hintergrund (Rolle Hintergrund, ersetzt nicht die Quelle)' },
  { begriff: 'Objekt fest an das Bild gekoppelt (folgt dem Rahmen der Quelle)', deutsch: 'am Bild', hinweis: 'Knopf Vom Bild lösen macht es frei beweglich' },
  { begriff: 'Bildquelle, die ihr Bild selbst zeichnet (Punktfeld, Pflanzen, Muster)', deutsch: 'Erzeuger', hinweis: 'Karte „Erzeuger“, Art-Auswahl; nicht "Generator" (der Generator ist das GPU-Feld in der Quelle-Karte) und nicht "Maker".' },
  { begriff: 'Start ohne Bild: ein Erzeuger legt das Bild an', deutsch: 'Von Grund auf', hinweis: 'Datei-Menü, Befehlspalette und leerer Zustand; nicht "Leeres Blatt" als Knopf (so heißt nur der Zustand), nicht "Neues Bild".' },
  { begriff: 'Zahl, aus der ein Erzeuger sein Bild ableitet (gleicher Startwert = gleiches Bild)', deutsch: 'Startwert', hinweis: 'Knopf Neu würfeln = nächster Startwert; nicht "Seed"/"Zufallszahl".' },
  { begriff: 'Die einzelnen Regler eines Blocks (Licht, Tonwerte, Farbe), hinter dem Zwei-Achsen-Feld und dem Histogramm', deutsch: 'Feinregler', hinweis: 'Aufklappbar je Block; nicht "Einzelregler".' },
  { begriff: 'Bild, Vektor, Video oder Datei aus dem Projekt erzeugen', deutsch: 'Exportieren', hinweis: 'Kopfknopf, Karte Ausgabe (Bild exportieren, SVG exportieren) und Erzeuger (Als SVG exportieren); nicht "Bild speichern". Speichern = das Projekt (.dotlab).' },
  { begriff: 'Aufklappbarer Rest der Regler in einer Gruppe (Karte)', deutsch: 'Weitere Regler', hinweis: 'Block je Gruppe mit Zahl, z. B. Weitere Regler (4); "Mehr" bleibt dem Kopfmenü; nicht "Mehr 4".' },
  { begriff: 'Knopf in der Werkzeugleiste mit den selten gebrauchten Werkzeugen', deutsch: 'Werkzeuge', hinweis: 'Menue der Werkzeugleiste heisst "Werkzeuge", nicht "Mehr" (das bleibt dem Kopfmenue).' },
  { begriff: 'Bildrate bei Video und GIF', deutsch: 'Bilder/s', hinweis: 'Einheit "Bilder/s" (nicht "B/s", das liest sich wie Bytes pro Sekunde).' },
  { begriff: 'Quelle-Kachel Generator (GPU-Feld, das sich selbst bewegt)', deutsch: 'Bewegte Farbfelder', hinweis: 'Untertitel der Kachel Generator; nicht "Fluid-Felder".' },
  { begriff: 'Quelle-Kachel Kamera (Webcam, Live-Bild)', deutsch: 'Live-Bild', hinweis: 'Untertitel der Kachel Kamera (statt "Live-Webcam", das Wort "Kamera" steht schon im Kachelnamen).' },
  { begriff: 'Kurzes Etikett eines Erzeuger-Bildes aus Art, Startwert und Reglern, z. B. PF-0042·3A', deutsch: 'Kennung', hinweis: 'Mono-Etikett in der Karte und in der Statuszeile.' },
  { begriff: 'Erzeuger-Bild von nichts bis fertig aufbauen (Regler 0 bis 100 %, animierbar)', deutsch: 'Wachsen', hinweis: 'Knopf Weiterwachsen/Pause (früher Wachsen), Regler Wachstum (nicht "Growth"/"Progress").' },
  { begriff: 'Was dem Bild dauernd Schwung gibt (Wind, Wirbel, Sog/Druck, Schwerkraft)', deutsch: 'Kraft', hinweis: 'Karte „Kräfte“, Werkzeug „Kraft setzen“ (W, Pfeil ziehen oder klicken); nicht "Force"/"Feld".' },
  { begriff: 'Wind kommt in Wellen, die durchs Bild laufen', deutsch: 'Böe', hinweis: 'Regler Böigkeit, Böenlänge; nicht "Gust"/"Welle".' },
  { begriff: 'Feine Linien über der Vorschau, die zeigen, wohin die Kräfte schieben', deutsch: 'Stromlinien', hinweis: 'Nur in der Vorschau, nie im Export; nicht "Flussfeld"/"Vektorfeld".' },
  { begriff: 'Wie ein Bild auf Kräfte reagiert', deutsch: 'Verhalten', hinweis: 'Auto, Federnd (Punkte und Zeichen wandern mit und federn zurück), Biegsam (Pflanzen biegen sich von der Wurzel), Starr (keine Wirkung).' }
];

/* ---------- Verbotene Varianten (Regex, "unless" = Ausnahme-Regex fuer erlaubte Zusammensetzungen) ---------- */
const forbidden = [
  /* Rasterfolie, Rasterweite, Rastersystem, Zellraster, Zeichenraster, Druckraster, gerastert/mitgerastert, durchs/durch das Raster */
  { name: 'Raster ausser Dithering/Rasterpunkte', pattern: '[A-Za-zäöü]*[Rr]aster[A-Za-zäöü]*', ok: '^(Raster|Rasterpunkte)$' },
  { name: 'Layer', pattern: '\\b[Ll]ayers?\\b' },
  { name: 'Blend', pattern: '\\b[Bb]lend(?:modus|ing)?\\b' },
  { name: 'Opacity', pattern: '\\b[Oo]pacity\\b' },
  { name: 'Threshold', pattern: '\\b[Tt]hreshold\\b' },
  /* Stufe 13 C: der alte Produktname gehoert in keinen sichtbaren Text (Kennungen wie dotlab.state.v2 und die Endung .dotlab sind keine Anzeigetexte; Kleinschreibung wird nicht erfasst) */
  { name: 'alter Produktname', pattern: '\\b(?:Dot ?Lab|DOT ?LAB|Dotlab)\\b|HALFTONE // ', bareOk: 'DotLab' }];

/* ---------- Erlaubte englische Woerter (klein geschrieben, jeweils begruendet) ---------- */
const allowedEnglish = [
  /* Kernbegriffe der App */
  'dithering', 'dither', 'halftone', 'ascii', 'gif', 'pixel', 'look', 'looks', 'cmyk', 'rgb', 'dot', 'lab', 'fluid',
  /* Dateiformate und Technik */
  'png', 'svg', 'mp4', 'webm', 'jpg', 'jpeg', 'webp', 'tiff', 'bigtiff', 'exr', 'openexr', 'hdr', 'hdr10', 'raw', 'cube', 'lut', 'json', 'pdf', 'heic', 'avif', 'bmp', 'tga',
  'qoi', 'pfm', 'pxr', 'rle', 'rgbe', 'netpbm', 'prores', 'ffmpeg', 'webgl', 'webcam', 'fps', 'hz', 'srgb', 'dotlab', 'peppermoth', 'bit', 'zip', 'zips', 'piz', 'pxr24', 'b44', 'b44a', 'dwaa', 'dwab',
  'audio', 'video', 'online', 'app', 'code', 'codec', 'codecs', 'foto', 'export', 'import', 'cursor', 'tab', 'tabs', 'clip', 'clips',
  /* Eigennamen von Algorithmen und Verfahren */
  'floyd', 'steinberg', 'atkinson', 'jarvis', 'judice', 'ninke', 'stucki', 'burkes', 'sierra', 'stevenson', 'arce', 'bayer', 'kuwahara', 'xdog', 'interleaved', 'gradient',
  'delaunay', 'voronoi', 'perlin', 'worley', 'julia', 'mandelbrot', 'truchet', 'gyroid', 'chladni', 'moir', 'joukowski', 'cassini', 'möbius',
  'reinhard', 'aces', 'agx', 'hable', 'uchimura', 'filmic', 'hlg', 'pq', 'logc', 'gamut', 'gamma', 'dci', 'rec', 'tilt', 'shift', 'bokeh', 'sobel',
  /* Eigennamen von Paletten, Stilen, Geraeten, Schriften */
  'riso', 'risograph', 'gameboy', 'pico', 'vaporwave', 'cga', 'zx', 'spectrum', 'c64', 'mac', 'sweetie', 'psx', 'vhs', 'led', 'tv', 'crt', 'bauhaus', 'y2k',
  'cyber', 'cybercore', 'sigilism', 'gorpcore', 'acid', 'acidwave', 'synthwave', 'droste', 'braille', 'katakana', 'vignette', 'glitch', 'datamosh', 'memento',
  'grunge', 'tribal', 'goth', 'chrome', 'neo', 'party', 'stop', 'motion', 'ken', 'burns', 'dolby', 'vision', 'display', 'cine', 'wide', 'arri', 'sony', 'panasonic', 'canon',
  'jetbrains', 'windows', 'times', 'new', 'arial', 'georgia', 'consolas', 'monospace', 'sans', 'serif', 'impact', 'space', 'grotesk', 'unifrakturmaguntia', 'unifraktur', 'old', 'english', 'text', 'mt',
  'black', 'poster', 'plotter', 'stick', 'sticker', 'scanlines', 'ouroboros', 'dna', 'ncv', 'gcr', 'ki', 'ai', 'ev', 'mb', 'kb', 'px', 'ms', 'a', 'x', 'y', 'it', 'ink',
  /* Im Deutschen gebraeuchliche Lehnwoerter bzw. deutsche Woerter gleicher Schreibung */
  'wild', 'palette', 'format', 'zoom', 'pause', 'normal', 'detail', 'details', 'matrix', 'auto', 'name', 'medium', 'status', 'echo', 'tunnel', 'rotation', 'hybrid', 'neon', 'retro',
  'aurora', 'inferno', 'sand', 'kernel', 'blob', 'sigille', 'drift', 'min', 'max', 'mono', 'duo', 'orbit', 'scan', 'editorial', 'global', 'port', 'clamp', 'holo'
];

/* ---------- Englische Woerter, die in UI-Texten nicht vorkommen sollen ----------
   Nur Woerter, die im Deutschen weder Lehnwort noch Eigenname sind. Treffer, wenn nicht in allowedEnglish. */
const englishWords = [
  'the', 'and', 'of', 'with', 'without', 'from', 'your', 'you', 'for', 'is', 'are', 'not', 'yes', 'by', 'or', 'this', 'that',
  'add', 'apply', 'amount', 'angle', 'background', 'white', 'blue', 'red', 'green', 'yellow', 'dark', 'light', 'bright', 'brightness', 'blend', 'blur', 'border',
  'button', 'cancel', 'center', 'channel', 'channels', 'click', 'close', 'color', 'colour', 'colors', 'contrast', 'copy', 'count', 'crop', 'curve',
  'default', 'delete', 'density', 'depth', 'direction', 'done', 'down', 'drag', 'draw', 'edge', 'edges', 'effect', 'effects', 'enable', 'enabled', 'disabled',
  'end', 'enter', 'error', 'escape', 'exposure', 'false', 'fill', 'filter', 'float', 'flow', 'font', 'frame', 'frames', 'free', 'glow', 'grain', 'grid',
  'header', 'height', 'hide', 'high', 'hue', 'image', 'images', 'input', 'invert', 'label', 'labels', 'layer', 'layers', 'left', 'length', 'level', 'levels', 'lite', 'load', 'loop', 'low', 'map', 'mask',
  'maximum', 'memory', 'minimum', 'mix', 'mode', 'move', 'noise', 'none', 'offset', 'opacity', 'open', 'output', 'overlay',
  'paste', 'path', 'play', 'power', 'preset', 'presets', 'preview', 'pressed', 'project', 'random', 'range', 'redo', 'render', 'repeat', 'reset', 'right', 'rotate',
  'sample', 'samples', 'save', 'scale', 'screen', 'seed', 'select', 'selected', 'shadow', 'shadows', 'shake', 'shape', 'shapes', 'sharp', 'sharpen', 'show', 'size', 'slice', 'small', 'smooth',
  'solo', 'sort', 'speed', 'start', 'step', 'steps', 'strength', 'style', 'sunset', 'sweep', 'thread', 'threshold', 'tint', 'title', 'tone', 'tool', 'tools', 'transparent',
  'true', 'type', 'undo', 'up', 'value', 'val', 'var', 'warm', 'cool', 'width', 'wave', 'wrap', 'span', 'row', 'tracking', 'only', 'more', 'less', 'very',
  'revival', 'ornamental', 'hypno'
];

module.exports = { terms, forbidden, allowedEnglish, englishWords };
