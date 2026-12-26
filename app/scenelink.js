/* Szene per Adresse öffnen: index.html?scene=leuchtturm (Kennungen aus DotMakeScene). Unbekannte Kennungen tun nichts. */
(function () {
  'use strict';
  var m = /[?&]scene=([a-z0-9-]{1,40})(?:&|$)/.exec(location.search);
  if (!m) return;
  // Stable URL names, independent of the current interface language.
  var aliases = {
    'bouquet-at-night': 'nacht', 'pattern-sheet': 'bogen', 'gradient-in-pattern': 'verlauf',
    'dot-field-poster': 'punkt', 'bouquet-in-a-storm': 'sturm', 'color-rises': 'sigil',
    'winter-window': 'winter', 'style-change-as-event': 'stilwelle',
    'night-road-in-snow': 'nachtstrasse', 'the-eye': 'auge', 'christmas-tree': 'tannenbaum',
    'city-at-night': 'stadtnacht', 'fireplace': 'kamin', 'candle-in-the-dark': 'kerze',
    'snow-globe': 'schneekugel', 'lighthouse': 'leuchtturm', 'moth-at-the-light': 'motte',
    'fireworks': 'feuerwerk', 'sparkler': 'wunderkerze', 'clock-just-before-twelve': 'uhr',
    'rainy-window': 'regenfenster', 'campfire': 'lagerfeuer', 'lake-pier': 'seesteg',
    'hill-with-tree': 'huegel', 'garden-window': 'gartenfenster', 'christmas-market': 'weihnachtsmarkt',
    'winter-village': 'winterdorf', 'new-years-eve': 'silvester', 'christmas-eve': 'heiligabend',
    'sleigh-ride': 'schlittenflug', 'advent-wreath': 'adventskranz', 'model-railway': 'modellbahn',
    'toy-shop': 'spielzeugladen', 'log-cabin': 'blockhuette', 'snow-counter': 'schneezaehler',
    'light-moth': 'lichtermotte', 'moon-moth': 'mondmotte', 'gift-moth': 'geschenkmotte',
    'new-year-moth': 'silvestermotte', 'candle-moth': 'kerzenmotte', 'tree-moth': 'baummotte',
    'dot-body': 'punktkoerper', 'hollow-sphere-in-red': 'gitterkugel', 'cobalt-knot': 'kobaltknoten',
    'acid-spikes': 'stachel', 'pillar-field': 'saeulenfeld', 'dot-tunnel': 'punkttunnel',
    'bit-cube': 'bitwuerfel', 'stack-of-slices': 'scheiben', 'line-ribbon': 'linienband',
    'kana-storm': 'kanasturm', 'bit-tunnel': 'bittunnel', 'cobalt-ribbon': 'punktband',
    'candle': 'kerze', 'clock': 'uhr', 'eye': 'auge', 'moth': 'motte', 'night-road': 'nachtstrasse'
  };
  var tries = 0;
  (function go() {
    var L = window.DotLab, M = window.DotMakeScene;
    if (!L || !L.S || !M || !M.apply) { if (tries++ < 100) setTimeout(go, 100); return; }
    var name = m[1];
    var id = Object.prototype.hasOwnProperty.call(aliases, name) ? aliases[name] : name;
    if (!M.getAny(id)) return;
    try { localStorage.setItem('dotlab.scenelink', '1'); } catch (e) { /* egal */ }
    setTimeout(function () { try { if (M.apply(id)) { L.S.anim.play = true; L.refresh(); } } catch (e) { console.error(e); } }, 400);
  })();
})();
