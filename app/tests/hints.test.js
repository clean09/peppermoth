'use strict';
/* DotLab Stufe 13 U16 - Tests von hints.js (Erklaersaetze kuerzen). Aufruf: node --test tests/hints.test.js */
const test = require('node:test');
const assert = require('node:assert');
const H = require('../hints.js');

test('hints: kurze Texte bleiben, Leerraum wird geordnet', () => {
  assert.strictEqual(H.short('Erst Linien wählen'), 'Erst Linien wählen');
  assert.strictEqual(H.short('  zwei   Wörter \n hier '), 'zwei Wörter hier');
  assert.strictEqual(H.short(null), '');
});
test('hints: lange Texte werden auf den ersten Satz gekuerzt', () => {
  const t = 'Anisotrop folgt den Bildkanten wie Pinselstriche. Große Radien sind rechenintensiv und brauchen auf älteren Rechnern spürbar länger.';
  assert.strictEqual(H.short(t), 'Anisotrop folgt den Bildkanten wie Pinselstriche.');
});
test('hints: ein langer erster Satz wird am Wortende gekuerzt (hoechstens MAX plus Auslassung)', () => {
  const t = 'Jede Platte druckt eine Palettenfarbe in Palettenreihenfolge und alle Platten zusammen ergeben am Ende das Gesamtbild aus mehreren Farben.';
  const s = H.short(t);
  assert.ok(s.endsWith(' …') && s.length <= H.MAX + 2, s);
  assert.ok(!/\s\s/.test(s) && t.startsWith(s.slice(0, -2)), s);
});
test('hints: trim laesst je Karte einen Hinweis stehen und legt den vollen Text in den Tooltip', () => {
  const mk = (txt, cls) => { const e = { textContent: txt, hidden: false, cls: cls || 'hint', _t: null, getAttribute(k) { return k === 'title' ? this._t : null; }, set title(v) { this._t = v; }, get title() { return this._t || ''; } }; return e; };
  const a = mk('Erster Satz bleibt. Der Rest geht in den Tooltip und ist deutlich länger als die Kurzfassung des Hinweises selbst.'), b = mk('Zweiter Hinweis, ganz anderer Inhalt.');
  const panel = { querySelectorAll: () => [a, b] };
  H.trim(panel);
  assert.strictEqual(a.textContent, 'Erster Satz bleibt.'); assert.ok(a.title.includes('Der Rest geht in den Tooltip'));
  assert.strictEqual(b.hidden, true); assert.ok(a.title.includes('Zweiter Hinweis'));
  H.trim(null);   /* kein Absturz */
});
