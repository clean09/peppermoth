/* Peppermoth - Stufe 16: englische Texte, Gruppe 8 (ASCII-Szenen) (Deutsch -> Englisch). Ergaenzt PMLang.en aus lang/en.js; Schluessel dort nicht wiederholen. Kein Emoji. */
(function (root) {
  var part = {
    'Nachtstraße': 'Night road', 'Tannenbaum': 'Christmas tree', 'Stadt bei Nacht': 'City at night',
    'Nachtstraße im Schnee': 'Night road in snow', 'Das Auge': 'The eye',
    'Straße · Laterne · Schneefall': 'Road · Street lamp · Snowfall', 'Auge · Wimpern · Lidschlag': 'Eye · Lashes · Blink',
    'Baum · Lichter · Stern': 'Tree · Lights · Star', 'Hochhäuser · Fenster · Autolichter': 'Skyscrapers · Windows · Car lights',
    'Kamin': 'Fireplace', 'Kerze': 'Candle', 'Schneekugel': 'Snow globe', 'Leuchtturm': 'Lighthouse', 'Motte': 'Moth',
    'Kerze im Dunkeln': 'Candle in the dark', 'Motte am Licht': 'Moth at the light', 'Feuer · Strümpfe · Funken': 'Fire · Stockings · Sparks',
    'Flamme · Wachs · Lichthof': 'Flame · Wax · Halo', 'Haus · Tannen · Schneegestöber': 'House · Fir trees · Snow flurry',
    'Fels · Lichtkegel · Wellen': 'Rock · Light beam · Waves', 'Nachtfalter · Lampe · Staub': 'Night moth · Lamp · Dust',
    'Strümpfe': 'Stockings', 'Funken': 'Sparks', 'Flamme': 'Flame', 'Rosé': 'Rose', 'Lichthof': 'Halo', 'Wachs': 'Wax', 'Fensterlicht': 'Window light',
    'Lichtkegel': 'Light beam', 'Smaragd': 'Emerald', 'Flügelschlag': 'Wing beat', 'Staub': 'Dust', 'Pendel': 'Swing',
    '{n} Strümpfe · Schleife {s} s': '{n} stockings · Loop {s} s', '{n} Tropfen · Schleife {s} s': '{n} drips · Loop {s} s',
    '{n} Sterne · Schleife {s} s': '{n} stars · Loop {s} s', '{n} Flügelschläge · Schleife {s} s': '{n} wing beats · Loop {s} s',
    'Feuerwerk': 'Fireworks', 'Wunderkerze': 'Sparkler', 'Uhr': 'Clock', 'Regenfenster': 'Rainy window', 'Lagerfeuer': 'Campfire', 'Uhr kurz vor zwölf': 'Clock just before twelve',
    'Raketen · Stadt · Funkenregen': 'Rockets · City · Spark rain', 'Funkenstern · Schein · Funken': 'Spark star · Glow · Sparks', 'Zifferblatt · Konfetti · Glanz': 'Dial · Confetti · Shine',
    'Tropfen · Stadtlichter · Nacht': 'Drops · City lights · Night', 'Flammen · Sterne · Tannen': 'Flames · Stars · Fir trees',
    'Raketen': 'Rockets', 'Widerschein': 'Reflected glow', 'Schein': 'Glow', 'Silber': 'Silver', 'Sekundenzeiger': 'Second hand', 'Tickend': 'Ticking', 'Gleitend': 'Sweeping',
    'Konfetti': 'Confetti', 'Stadtlichter': 'City lights', 'Beschlag': 'Fogging',
    '{n} Raketen · Schleife {s} s': '{n} rockets · Loop {s} s', '{n} Funken · Schleife {s} s': '{n} sparks · Loop {s} s', '23:59 · Schleife {s} s': '23:59 · Loop {s} s',
    'Seesteg': 'Lake pier', 'Hügel mit Baum': 'Hill with tree', 'Gartenfenster': 'Garden window', 'See · Steg · Boot · Jahreszeiten': 'Lake · Pier · Boat · Seasons', 'Hügel · Baum · Wäscheleine · Jahreszeiten': 'Hills · Tree · Washing line · Seasons',
    'Fenster · Vorhang · Garten · Jahreszeiten': 'Window · Curtain · Garden · Seasons', 'Jahreszeit': 'Season', 'Jahreszeit läuft': 'Season runs', 'Jahreszeit {s} · Schleife {n} s': 'Season {s} · Loop {n} s',
    'Weihnachtsmarkt': 'Christmas market', 'Winterdorf': 'Winter village', 'Silvester': "New Year's Eve", 'Stadt · Fluss · Uhrturm · Feuerwerk': 'City · River · Clock tower · Fireworks', 'Dorf · Teich · Zug · Polarlicht': 'Village · Pond · Train · Aurora', 'Polarlicht': 'Aurora', 'Markt · Baum · Riesenrad · Schneefall': 'Market · Tree · Ferris wheel · Snowfall', 'Geschichte 20 s': 'Story 20 s', 'Schleife {n} s': 'Loop {n} s', 'Geschichte': 'Story',
    'Heiligabend': 'Christmas Eve', 'Kamin · Baum · Katze · Schneefall': 'Fireplace · Tree · Cat · Snowfall', 'Feuer': 'Fire', 
    'Schlittenflug': 'Sleigh ride', 'Dächer · Mond · Schlitten · Schnee': 'Roofs · Moon · Sleigh · Snow', 'Wolken': 'Clouds', 
    'Adventskranz': 'Advent wreath', 'Kranz · Kerzen · Flammen · Schnee': 'Wreath · Candles · Flames · Snow', 'Kerzen': 'Candles', 
    'Modellbahn': 'Model railway', 'Gleis · Lok · Baum · Geschenke': 'Track · Engine · Tree · Gifts', 'Dampf': 'Steam', 'Lametta': 'Tinsel', 
    'Spielzeugladen': 'Toy shop', 'Schaufenster · Spielzeug · Schnee · Kind': 'Shop window · Toys · Snow · Child', 'Ladenlicht': 'Shop light', 
    'Blockhütte': 'Log cabin', 'Hütte · Sturm · Tannen · Sterne': 'Cabin · Storm · Firs · Stars', 'Wind': 'Wind', 
    'Schneezähler': 'Snow counter', 'Motte · Laterne · Zählwerk · Schnee': 'Moth · Lamp · Counter · Snow', 'Geschichte 22 s': 'Story 22 s', 
    'Lichtermotte': 'Light moth', 'Motte · Schalter · Lichterketten · Schnee': 'Moth · Switch · Fairy lights · Snow', 
    'Geschichte {n} s': 'Story {n} s', 
    'Mondmotte': 'Moon moth', 'Motte · Mond · Rakete · Zugschnur': 'Moth · Moon · Rocket · Pull cord', 
    'Geschenkmotte': 'Gift moth', 'Motte · Schlitten · Glühbirnen · Pullover': 'Moth · Sleigh · Light bulbs · Sweater', 
    'Silvestermotte': 'New Year Moth', 'Motte · Rakete · Feuerwerk · Schneemann': 'Moth · Rocket · Fireworks · Snowman', 
    'Kerzenmotte': 'Candle Moth', 'Motte · Adventskranz · Wachmütze · Kerzen': 'Moth · Advent wreath · Guard cap · Candles', 
    'Baummotte': 'Tree Moth', 'Motte · Weihnachtsbaum · Katze · Lichterkette': 'Moth · Christmas tree · Cat · Light chain', 
    'Frühling': 'Spring', 'Sommer': 'Summer', 'Herbst': 'Autumn', 'Winter': 'Winter', 'Hügel': 'Hill',
    'Schneemenge': 'Snowfall', 'Farbstimmung': 'Color mood', 'Laternenlicht': 'Lamp light', 'Eis': 'Ice', 'Lesbar': 'Readable',
    'Ruhig': 'Calm', 'Lebhaft': 'Lively', 'Irisfarbe': 'Iris color', 'Lidschlag': 'Blink', 'Zweimal': 'Twice', 'Nie': 'Never',
    'Wimpern': 'Lashes', 'Bunt': 'Colorful', 'Warmlicht': 'Warm light', 'Kalt': 'Cold', 'Kühl': 'Cool', 'Verkehr': 'Traffic', 'Dunst': 'Haze',
    '{n} Flocken · Schleife {s} s': '{n} flakes · Loop {s} s', '{n} Wimpern · Schleife {s} s': '{n} lashes · Loop {s} s',
    '{n} Lichter · Schleife {s} s': '{n} lights · Loop {s} s', '{n} Häuser · Schleife {s} s': '{n} buildings · Loop {s} s'
  };
  root.PMLang = root.PMLang || {}; root.PMLang.en = root.PMLang.en || {};
  for (var k in part) if (Object.prototype.hasOwnProperty.call(part, k)) root.PMLang.en[k] = part[k];
  if (typeof module !== 'undefined' && module.exports) module.exports = part;
})(typeof window !== 'undefined' ? window : globalThis);
