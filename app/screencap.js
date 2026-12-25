'use strict';
/* DOT LAB - Stufe 12 G, M15: Bildschirm oder Fenster als Quelle (window.DotScreen).
   Wie die Kamera (startCam in app.js): getDisplayMedia statt getUserMedia, derselbe Weg über das Video-Element, Quelle 'cam' mit dem Namen 'bildschirm'.
   Dieses Modul liefert nur die reinen Teile: Anfrage, Fehlertexte, Verfügbarkeit (Node-Test tests/screencap.test.js).
   Grenzen: Ohne Auswahldialog des Browsers geht nichts; in der Desktop-App (WebView2) erlaubt desktop/Program.cs bisher nur Kamera und Mikrofon (C# bleibt hier unverändert). */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B2: Node-Tests */
  const tr = (s, v) => globalThis.I18n.t(s, v);   /* i18n-done */
  const NAME = 'bildschirm';
  const HINT = tr('Wähle nicht dieses Fenster: Es würde sich selbst aufnehmen und ein Spiegelkabinett zeigen.');
  /* Anfrage: Bild ohne Ton, bis 30 Bilder/s */
  const constraints = () => ({ video: { frameRate: { ideal: 30, max: 30 } }, audio: false });
  /* Nutzer hat abgebrochen oder abgelehnt: kein Fehler im eigentlichen Sinn */
  function classify(err) {
    const n = (err && err.name) || '';
    if (n === 'NotAllowedError' || n === 'AbortError') return { abort: true, text: tr('Bildschirm-Aufnahme abgebrochen.') };
    if (n === 'NotFoundError') return { abort: false, text: tr('Kein Bildschirm oder Fenster zum Aufnehmen gefunden.') };
    if (n === 'NotSupportedError' || n === 'TypeError') return { abort: false, text: tr('Dieses Programm kann den Bildschirm hier nicht aufnehmen.') };
    return { abort: false, text: tr('Bildschirm nicht verfügbar: {v}', { v: ((err && err.message) || n || 'unbekannt') }) };
  }
  const available = nav => !!(nav && nav.mediaDevices && typeof nav.mediaDevices.getDisplayMedia === 'function');
  const isScreen = srcInfo => !!srcInfo && srcInfo.kind === 'cam' && srcInfo.name === NAME;
  const API = { NAME, HINT, constraints, classify, available, isScreen };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotScreen = API;
  if (typeof window !== 'undefined') window.DotScreen = API;
})(typeof self !== 'undefined' ? self : this);
