/* Peppermoth - Stufe 16: englische Texte, Gruppe 6 (Tutorial) (Deutsch -> Englisch). Ergaenzt PMLang.en aus lang/en.js; Schluessel dort nicht wiederholen. Kein Emoji. */
(function (root) {
  var part = {
    'Weiter@Tutorial': 'Next',
    'Tutorial': 'Tutorial',
    'Tutorial starten': 'Start tutorial',
    'Überspringen': 'Skip',
    'Nicht jetzt': 'Not now',
    'Schritt {n} von {total}': 'Step {n} of {total}',
    'Kurze Führung?': 'A short tour?',
    'Die Motte zeigt die wichtigsten Stellen von Peppermoth, in wenigen Schritten. Mit Esc endet sie jederzeit.': 'The moth points out the most important places in Peppermoth, in a few steps. Esc ends it at any time.',
    'Mit „Öffnen“ lädt ein Bild oder Video. Genauso geht es, die Datei ins Fenster zu ziehen.': '“Open” loads an image or video. Dragging the file into the window works just as well.',
    'Drei Ansichten': 'Three views',
    'Einfach zeigt nur das Nötigste, Studio alle Regler, Labor verbindet Bausteine frei als Knoten. Umschalten mit Umschalt+Tab.': 'Easy shows only the essentials, Studio all controls, Lab connects blocks freely as nodes. Switch with Shift+Tab.',
    'Hier klappt das Blatt mit Stil, Reglern und Bausteinen auf.': 'This opens the sheet with style, controls and blocks.',
    'Jede Kachel ist ein Grundstil. Ein Klick darauf, und das Bild ändert sich sofort.': 'Each tile is a base style. One click, and the image changes at once.',
    'Ziehen oder anklicken, das Bild folgt sofort. Mit Enter lässt sich die Zahl direkt eintippen.': 'Drag or click, the image follows at once. Press Enter to type the number directly.',
    '„+ Baustein“ erweitert die Kette um Effekte und weitere Schritte. Jeder Baustein ist ein eigener Schritt, der sich einzeln einstellen lässt.': '“+ Block” extends the chain with effects and further steps. Every block is a step of its own that can be set up separately.',
    'Rückgängig und Verlauf': 'Undo and history',
    'Strg+Z nimmt den letzten Schritt zurück, Strg+Y holt ihn wieder. Der Verlauf zeigt alle Stände als Bildstreifen.': 'Ctrl+Z takes the last step back, Ctrl+Y brings it back. The history shows all states as a film strip.',
    'Speichert das Bild mit den Einstellungen der Karte „Ausgabe“. Dort stehen auch Vektor, Text, Video, GIF und Stapel.': 'Saves the image with the settings of the “Output” card. Vector, text, video, GIF and batch are there too.',
    'Hilfe und Einstellungen': 'Help and settings',
    'Unter „Mehr“ liegen Zufall, Varianten, Hell oder Dunkel, Einstellungen und die Hilfe mit allen Tastenkürzeln. Die Befehlspalette (Strg+K) findet alles andere.': 'Under “More” you find Random, Variants, Light or Dark, Settings and the help with all shortcuts. The command palette (Ctrl+K) finds everything else.',
    'Die Hilfe erklärt alles noch einmal und listet die Tastenkürzel. Einstellungen und die Befehlspalette (Strg+K) liegen gleich daneben.': 'The help explains everything once more and lists the shortcuts. Settings and the command palette (Ctrl+K) sit right next to it.',
    'Die Motte zeigt in wenigen Schritten die wichtigsten Stellen.': 'The moth points out the most important places in a few steps.',
    'Starten': 'Start',
    'Aktualisierung': 'Update',
    'Nach Aktualisierung suchen': 'Check for updates'
  };
  root.PMLang = root.PMLang || {}; root.PMLang.en = root.PMLang.en || {};
  for (var k in part) if (Object.prototype.hasOwnProperty.call(part, k)) root.PMLang.en[k] = part[k];
  if (typeof module !== 'undefined' && module.exports) module.exports = part;
})(typeof window !== 'undefined' ? window : globalThis);
