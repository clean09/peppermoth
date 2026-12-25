'use strict';
/* i18n-done (Stufe 15 B4): Reglernamen und Belegungen: Namen und Beschriftungen stehen als Daten (Schluessel) auf Deutsch, die Anzeige uebersetzt sie; englische Eintraege in lang/en-g4.js */
/* DOT LAB - Stufe 6 B S2: Effekt "Linien" (id linie) und Belegungen des Baukasten-Slots "Linie".
   Ablauf je Bild: Bild vor dem Effekt (c.img) klein auslesen (Helligkeit, Kanten) + Motiv-Maske (Freistellen, falls vorhanden)
   -> Erzeuger aus linegen.js (kontur, spiegel, hoehen, spaeter wuchs) -> Linien mit einem der 20 Strichstile aus strokes.js auf eine
   Canvas-Ebene -> Textur -> Pass fx_over (Mischmodus, Deckkraft), wie der Effekt "geo".
   Zwischenspeicher je Effekt: Der Erzeuger laeuft nur bei geaendertem Bild, Erzeuger, Dichte oder Variante (Stats.gen zaehlt);
   die Canvas-Ebene wird nur bei geaenderten Linien, Strich, Staerke, Farben oder Groesse neu gezeichnet, die Textur nur dann neu hochgeladen.
   Die Linienbreite haengt an der Ausgabegroesse (strokes.js rechnet mit min(W,H)/1000), ein Export in 2x sieht gleich proportioniert aus. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');   /* Stufe 15 B4: Node-Tests */
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const D = root.DotData || (typeof require !== 'undefined' ? require('./data.js').DotData : null);
  if (!D || !D.FX) return;
  const LG = root.DotLineGen || (typeof require !== 'undefined' ? require('./linegen.js') : null);
  const DS = root.DotStrokes || null;
  const GL = root.DotGlyphs || (typeof require !== 'undefined' ? require('./glyphs.js') : null);
  const EW = 256;   // Breite des ausgelesenen Bildes fuer den Erzeuger
  const Stats = { call: 0, gen: 0, draw: 0, upload: 0 };   // call = Aufrufe des Effekts, gen = Laeufe des Erzeugers

  const n = (k, label, min, max, step, def) => ({ k, label, min, max, step, def });
  const sel = (k, label, options, def) => ({ k, label, type: 'select', options, def });
  const col = (k, label, def) => ({ k, label, type: 'color', def });
  const BLEND = [['normal', 'Normal'], ['screen', 'Negativ multipl.'], ['multiply', 'Multiplizieren'], ['overlay', 'Überlagern'], ['difference', 'Differenz'], ['add', 'Addieren']];
  const strokeOptions = () => (DS ? DS.STYLES.map(s => [s[0], s[1]]) : [['ink', 'Tusche']]);

  /* Die Erzeuger-Liste bleibt lebendig: ein spaeter registrierter Erzeuger (Stufe 7: wuchs) erscheint ohne Umbau in der Auswahl */
  const genParam = sel('gen', 'Erzeuger', [['kontur', 'Kontur']], 'kontur');
  Object.defineProperty(genParam, 'options', { enumerable: true, get: () => (LG ? LG.list().map(g => [g.id, cap(tr(g.label))]) : [['kontur', 'Kontur']]) });

  /* Bedingte Sichtbarkeit (nur Hinweis fuer die Studio-Karte): when(p) -> false blendet den Regler dort aus; Werte, Schema und Kette bleiben unberuehrt */
  const isWuchs = id => String(id).indexOf('wuchs-') === 0;
  const whenWuchs = p => isWuchs(p.gen), whenZeichen = p => p.gen === 'zeichen';
  const w = (o, when) => Object.defineProperty(o, 'when', { value: when, enumerable: false });   // nicht aufzaehlbar: JSON, Schema und Klone sehen nur die Werte
  const SYM = [['auto', 'Wie Stil'], ['none', 'Keine'], ['axis', 'Achse'], ['3', '3-fach'], ['4', '4-fach'], ['6', '6-fach']];

  const glyphParam = w(sel('glyph', 'Zeichen', [['mix', 'Gemischt']], 'mix'), whenZeichen);
  Object.defineProperty(glyphParam, 'options', { enumerable: true, get: () => [['mix', 'Gemischt']].concat(GL ? GL.list().map(g => [g.id, cap(tr(g.label))]) : []) });

  if (!D.FX.some(f => f.id === 'linie')) {
    D.FX.push({ id: 'linie', label: 'Linien', cat: 'Zeichnung', params: [
      genParam,
      sel('style', 'Strich', strokeOptions(), 'ink'),
      n('dens', 'Dichte', 0, 1, 0.01, 0.5),
      n('str', 'Stärke', 0.2, 3, 0.05, 1),
      col('col', 'Farbe', '#f4f1ea'), col('acc', 'Akzent', '#ff3b1f'),
      n('opacity', 'Deckkraft', 0, 1, 0.01, 0.95),
      sel('blend', 'Mischmodus', BLEND, 'normal'),
      n('seed', 'Variante', 1, 99, 1, 1),
      w(n('wild', 'Wildheit', 0, 1, 0.01, 0.5), whenWuchs),   // die drei Wuchs-Regler wirken nur bei Erzeugern "wuchs-..."
      w(sel('sym', 'Symmetrie', SYM, 'auto'), whenWuchs),
      w(n('prog', 'Wachstum', 0, 1, 0.01, 1), whenWuchs),
      glyphParam,   // die vier Zeichen-Regler wirken nur beim Erzeuger "Zeichen"
      w(n('gsize', 'Zeichen-Größe', 0.02, 0.2, 0.005, 0.06), whenZeichen),
      w(sel('gwhere', 'Zeichen-Ort', [['hell', 'Helle Stellen'], ['kante', 'Kanten'], ['aussen', 'Außerhalb Motiv'], ['innen', 'Innerhalb Motiv'], ['licht', 'Lichter (Größe nach Helligkeit)']], 'hell'), whenZeichen),
      w(sel('gmode', 'Zeichen-Art', [['fill', 'Gefüllt'], ['outline', 'Umriss'], ['both', 'Beides']], 'fill'), whenZeichen)
    ] });
  }

  /* ---------- Hilfen ---------- */
  function fnv(arr, step) { let h = 2166136261 >>> 0; for (let i = 0; i < arr.length; i += step) { h ^= arr[i]; h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
  /* Schluessel und Erzeugerparameter als reine Funktionen (in Node testbar). Nicht-Wuchs-Erzeuger: exakt wie vor Stufe 7.
     Wuchs-Erzeuger: wild und sym gehoeren zum Erzeuger-Schluessel, prog (Wachstum) nur zum Zeichen-Schluessel (der Erzeuger laeuft bei prog nicht neu). */
  function keysOf(p, rd, W, H) {
    const seed = Math.round(p.seed) | 0, gz = p.gen === 'zeichen', wu = isWuchs(p.gen);
    const symv = ['3', '4', '6'].indexOf(String(p.sym)) >= 0 ? +p.sym : (p.sym == null ? 'auto' : p.sym);
    const gparams = gz ? { dens: +p.dens, glyph: p.glyph, gsize: +p.gsize, gwhere: p.gwhere } : wu ? { dens: +p.dens, wild: +p.wild, sym: symv } : { dens: +p.dens };
    const genKey = [p.gen, (+p.dens).toFixed(3), seed, rd.input.w + 'x' + rd.input.h, rd.hash].concat(gz ? [p.glyph, (+p.gsize).toFixed(4), p.gwhere] : wu ? [(+p.wild).toFixed(3), String(symv)] : []).join('|');
    const grow = wu ? Math.max(0, Math.min(1, +p.prog)) : 1;
    const drawKey = [genKey, p.style, (+p.str).toFixed(3), p.col, p.acc, W, H].concat(gz ? [p.gmode] : wu ? [grow.toFixed(3)] : []).join('|');
    return { seed, gparams, genKey, drawKey, grow };
  }
  const seen = {};   // Linien/Punkte der Effekte des laufenden Bildlaufs (resetStats vor dem Bild, stats danach)
  const caches = new Map();   // je Effekt: { genKey, lines, drawKey, cv }

  /* Bild und Maske klein auslesen: { w, h, lum, edge, mask } (Zeile 0 = oben) */
  function readInput(eng, c) {
    const W = c.W, H = c.H, ew = EW, eh = Math.max(16, Math.min(512, Math.round(ew * H / W)));
    const em = eng.rt(c.T('lnem'), ew, eh, { nearest: true });
    eng.pass('edgemap', em, { uTex: c.img, uPx: [1 / ew, 1 / eh] });
    const px = eng.read(em), lum = new Float32Array(ew * eh), edge = new Float32Array(ew * eh), q = new Uint8Array(ew * eh);
    for (let y = 0; y < eh; y++) { const src = (eh - 1 - y) * ew * 4, dst = y * ew; for (let x = 0; x < ew; x++) { edge[dst + x] = px[src + x * 4] / 255; const v = px[src + x * 4 + 1]; lum[dst + x] = v / 255; q[dst + x] = v >> 2; } }
    let mask = null, mh = 0;
    if (c.R && eng.hasMask && eng.hasMask('subject')) {
      const mk = eng.maskRT(c.R, { src: 'subject', inv: false, soft: 0 }, ew, eh, 1, nm => c.T('ln' + nm));
      if (mk) {
        const mp = eng.read(mk); mask = new Float32Array(ew * eh); const mq = new Uint8Array(ew * eh);
        for (let y = 0; y < eh; y++) { const src = (eh - 1 - y) * ew * 4, dst = y * ew; for (let x = 0; x < ew; x++) { mask[dst + x] = mp[src + x * 4] / 255; mq[dst + x] = mp[src + x * 4] >> 5; } }
        mh = fnv(mq, 1);
      }
    }
    return { input: { w: ew, h: eh, lum, edge, mask }, hash: fnv(q, 1) + ':' + mh };
  }

  /* Stufe 7 D: Wachsen nach Alter. Sichtbar ist jede Linie bis zu den Punkten mit alter <= prog * maxAlter (4. Punktwert = Wuchsrunde);
     Linien, die erst spaeter beginnen (alter des ersten Punkts > Grenze), fehlen ganz; die letzte Stelle wird zwischen zwei Punkten
     interpoliert (Druck und Alter linear), die Spitze verjuengt sich ueber das Auslaufen (taper) des Strichstils.
     prog >= 0.999 gibt die Eingangsliste unveraendert zurueck (pixelgleich zu vorher), prog <= 0.002 eine leere.
     keep = true: nicht sichtbare Linien bleiben als leere Platzhalter { pts: [] } an ihrer Stelle (strokes.js leitet den Zufall
     aus dem Listenindex ab, ohne Platzhalter wuerden beim Wachsen alle Linien flackern). Linien ohne Alterswerte bleiben ganz. */
  function maxAge(lines) {
    let m = 0;
    for (let i = 0; i < lines.length; i++) { const q = lines[i].pts; if (q && q.length && q[q.length - 1].length > 3 && q[q.length - 1][3] > m) m = q[q.length - 1][3]; }
    return m > 0 ? m : (lines.meta && lines.meta.rounds > 0 ? lines.meta.rounds : 0);
  }
  function cutByAge(lines, prog, keep) {
    const g = Math.max(0, Math.min(1, +prog));
    if (!(g < 0.999)) return lines;
    if (g <= 0.002) return keep ? lines.map(l => ({ pts: [], w: l.w })) : [];
    const lim = g * maxAge(lines), out = [];
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i], q = l.pts;
      if (!q || q.length < 2 || q[0].length < 4) { out.push(l); continue; }
      let k = -1; for (let j = 0; j < q.length; j++) if (q[j][3] > lim) { k = j; break; }
      if (k < 0) { out.push(l); continue; }
      if (k === 0) { if (keep) out.push({ pts: [], w: l.w }); continue; }
      const a = q[k - 1], b = q[k], f = b[3] > a[3] ? (lim - a[3]) / (b[3] - a[3]) : 0, pts = q.slice(0, k);
      pts.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, (a[2] == null ? 1 : a[2]) + ((b[2] == null ? 1 : b[2]) - (a[2] == null ? 1 : a[2])) * f, lim]);
      out.push(Object.assign({}, l, { pts }));
    }
    return out;
  }

  function drawLines(cv, lines, p, W, H) {
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d'); ctx.clearRect(0, 0, W, H);
    if (!DS || !lines.length) return;
    const wu = isWuchs(p.gen); if (wu) lines = cutByAge(lines, p.prog, true);
    const style = p.style, base = DS.defaults(style).width, strokes = lines.filter(l => !l.glyph);
    if (GL && p.gen === 'zeichen') {
      const u = Math.min(W, H) / 1000, fill = p.gmode !== 'outline' ? p.col : null, stroke = p.gmode === 'fill' ? null : (p.gmode === 'both' ? p.acc : p.col);
      lines.forEach(g => { if (g.glyph) GL.draw(ctx, g.glyph, g.x * W, g.y * H, g.s * W, g.rot, { fill, stroke, lw: 2.2 * u * p.str }); });
    }
    if (GL && p.gen === 'messwerte') {   // Stufe 13 L13: Fadenkreuz mit Etikett (Koordinate und Helligkeit aus dem Bild)
      const u = Math.min(W, H) / 1000, fs = Math.max(8, Math.round(W * 0.0115)), pad = fs * 0.4, lh = fs * 1.2;
      ctx.font = '700 ' + fs + 'px "Peppermoth Mono", monospace'; ctx.textBaseline = 'top'; ctx.lineWidth = Math.max(1, 1.2 * u * p.str);
      lines.forEach(g => {
        if (g.glyph !== 'messwert') return;
        const cx = g.x * W, cy = g.y * H, cs = fs * 2.2;
        GL.draw(ctx, 'faden', cx, cy, cs, 0, { fill: p.col, stroke: null, lw: 0 });
        const tw = Math.max(ctx.measureText(g.text).width, ctx.measureText(g.text2).width), bw = tw + pad * 2, bh = lh * 2 + pad * 2;
        let bx = g.side < 0 ? cx - cs * 0.55 - bw : cx + cs * 0.55, by = cy - bh / 2;
        bx = Math.max(2, Math.min(W - bw - 2, bx)); by = Math.max(2, Math.min(H - bh - 2, by));
        ctx.globalAlpha = 0.82; ctx.fillStyle = p.acc; ctx.fillRect(bx, by, bw, bh);
        ctx.globalAlpha = 1; ctx.strokeStyle = p.col; ctx.strokeRect(bx + 0.5, by + 0.5, bw, bh);
        ctx.fillStyle = p.col; ctx.fillText(g.text, bx + pad, by + pad); ctx.fillText(g.text2, bx + pad, by + pad + lh);
      });
    }
    if (strokes.length) DS.render(ctx, strokes, { style, W, H, width: base * p.str, color: p.col, color2: p.acc, seed: (p.seed | 0) * 131 + 7, time: 0, grow: 1 });
  }

  function hook(eng, e, f, next, c, run) {
    const p = e.p; if (!LG || !DS) return f;
    Stats.call++;
    const W = c.W, H = c.H, id = String(e.uid != null ? e.uid : 'x');
    let slot = caches.get(id); if (!slot) { slot = { genKey: '', lines: [], drawKey: '', cv: null }; caches.set(id, slot); }
    const rd = readInput(eng, c), K = keysOf(p, rd, W, H), seed = K.seed, gparams = K.gparams, genKey = K.genKey;
    if (slot.genKey !== genKey) { slot.lines = LG.run(p.gen, rd.input, gparams, seed); slot.genKey = genKey; Stats.gen++; }
    if (!slot.lines.length) return f;
    if (slot.nKey !== genKey) { let np = 0; for (let i = 0; i < slot.lines.length; i++) np += slot.lines[i].pts ? slot.lines[i].pts.length : 0; slot.nPts = np; slot.nKey = genKey; }
    seen[id] = { lines: slot.lines.length, points: slot.nPts };   // fuer die Statuszeile (stats)
    const drawKey = K.drawKey;
    const texKey = 'linieTex' + id;
    if (slot.drawKey !== drawKey || !eng[texKey] || eng[texKey + 'K'] !== drawKey) {
      if (slot.drawKey !== drawKey) {
        if (!slot.cv) slot.cv = document.createElement('canvas');
        drawLines(slot.cv, slot.lines, p, W, H); slot.drawKey = drawKey; Stats.draw++;
      }
      eng.overlayTex(slot.cv, texKey); eng[texKey + 'K'] = drawKey; Stats.upload++;
    }
    c.lineLayer = { tex: eng[texKey], key: drawKey, W, H };   // Schnittstelle fuer Material (DotLinie.layer)
    return run('fx_over', { uOver: eng[texKey], uMode: BLEND.findIndex(b => b[0] === p.blend), uAmt: p.opacity });
  }
  root.DotFxExt = root.DotFxExt || {};
  root.DotFxExt.linie = hook;

  /* ---------- Baukasten-Slot "Linie" ---------- */
  const KIT = root.DotKit || (typeof require !== 'undefined' ? require('./kit.js') : null);
  const mk = o => ({ id: 'linie', on: true, p: Object.assign(D.fxDefaults('linie'), o) });
  /* Belegungen: am Testbild _test/img102.jpg angesehen und eingestellt (siehe UMBAU-PROTOKOLL, Stufe 6 B) */
  const PRESETS = [
    { id: 'tusche-kontur', label: 'Tusche-Kontur', fx: [mk({ gen: 'kontur', style: 'ink', dens: 0.5, str: 1.6, col: '#1a1511', blend: 'normal', opacity: 1, seed: 3 })] },
    { id: 'sigil', label: 'Sigil (gespiegelt)', fx: [mk({ gen: 'spiegel', style: 'cybersigil', dens: 0.6, str: 1.2, col: '#e9f0ff', acc: '#9fb4ff', blend: 'normal', opacity: 1, seed: 2 })] },
    { id: 'tribal-klingen', label: 'Tribal-Klingen', fx: [mk({ gen: 'spiegel', style: 'neotribal', dens: 0.3, str: 0.9, col: '#f2f2f2', acc: '#ff3b3b', blend: 'normal', opacity: 1, seed: 4 })] },
    { id: 'ranken', label: 'Ranken', fx: [mk({ gen: 'kontur', style: 'vine', dens: 0.5, str: 1, col: '#3c8a4b', acc: '#8fd16a', blend: 'normal', opacity: 1, seed: 5 })] },
    { id: 'schaltkreis', label: 'Schaltkreis', fx: [mk({ gen: 'hoehen', style: 'circuit', dens: 0.35, str: 0.9, col: '#2ee6a6', acc: '#0b0f14', blend: 'screen', opacity: 0.9, seed: 1 })] },
    { id: 'stacheldraht', label: 'Stacheldraht', fx: [mk({ gen: 'kontur', style: 'barbed', dens: 0.2, str: 1.3, col: '#b9bfca', acc: '#ffffff', blend: 'normal', opacity: 1, seed: 6 })] },
    { id: 'kupferlinien', label: 'Kupferlinien', fx: [mk({ gen: 'hoehen', style: 'woodcut', dens: 0.42, str: 0.4, col: '#d98a4e', acc: '#f3c79b', blend: 'normal', opacity: 0.9, seed: 1 })] },
    { id: 'funkeln', label: 'Funkeln', fx: [mk({ gen: 'zeichen', glyph: 'stern4', gwhere: 'hell', gsize: 0.06, gmode: 'fill', dens: 0.65, col: '#fff7d6', acc: '#ffffff', blend: 'normal', opacity: 1, seed: 3 })] },
    { id: 'schmetterlinge', label: 'Schmetterlinge', needs: 'motiv', fx: [mk({ gen: 'zeichen', glyph: 'schmetterling', gwhere: 'aussen', gsize: 0.1, gmode: 'both', str: 1.2, dens: 0.4, col: '#ff7ac8', acc: '#fff0fa', blend: 'normal', opacity: 1, seed: 2 })] },
    { id: 'zeichen-streuung', label: 'Zeichen-Streuung', fx: [mk({ gen: 'zeichen', glyph: 'mix', gwhere: 'kante', gsize: 0.05, gmode: 'outline', str: 1.7, dens: 0.6, col: '#ffffff', acc: '#ff3b1f', blend: 'normal', opacity: 1, seed: 4 })] },
    /* Stufe 7 E: Wuchs-Belegungen (wachsen aus dem Bild, jede Variante anders; „Neu wachsen“ aendert nur den Startwert) */
    { id: 'rankenwuchs', label: 'Rankenwuchs', fx: [mk({ gen: 'wuchs-ranke', style: 'vine', dens: 0.5, str: 1.1, col: '#3c8a4b', acc: '#8fd16a', blend: 'normal', opacity: 1, wild: 0.5, sym: 'auto', seed: 3 })] },
    { id: 'dornenkrone', label: 'Dornenkrone', fx: [mk({ gen: 'wuchs-dorn', style: 'ink', dens: 0.5, str: 1.8, col: '#f4f1ea', acc: '#ff3b1f', blend: 'normal', opacity: 1, wild: 0.5, sym: 'auto', seed: 2 })] },
    { id: 'filigran', label: 'Filigran', fx: [mk({ gen: 'wuchs-filigran', style: 'ink', dens: 0.5, str: 0.9, col: '#fff6e0', acc: '#e8c26a', blend: 'normal', opacity: 1, wild: 0.5, sym: 'auto', seed: 2 })] },
    { id: 'geaest', label: 'Geäst', fx: [mk({ gen: 'wuchs-ast', style: 'ink', dens: 0.5, str: 1.8, col: '#ffffff', acc: '#d9d2c5', blend: 'normal', opacity: 1, wild: 0.5, sym: 'none', seed: 2 })] },
    { id: 'stroemung', label: 'Strömung', fx: [mk({ gen: 'wuchs-strom', style: 'ink', dens: 0.5, str: 0.75, col: '#f4f1ea', acc: '#9fb4ff', blend: 'normal', opacity: 1, wild: 0.5, sym: 'none', seed: 2 })] },
    { id: 'filigran-rosette', label: 'Filigran-Rosette', fx: [mk({ gen: 'wuchs-filigran', style: 'ink', dens: 0.5, str: 0.7, col: '#fff6e0', acc: '#e8c26a', blend: 'normal', opacity: 1, wild: 0.5, sym: '6', seed: 2 })] },
    { id: 'stroemungs-gravur', label: 'Strömungs-Gravur', fx: [mk({ gen: 'wuchs-strom', style: 'ink', dens: 0.35, str: 0.55, col: '#dfe9ff', acc: '#ffb0a0', blend: 'normal', opacity: 1, wild: 0.5, sym: 'none', seed: 2 })] },
    { id: 'leiterbahnen', label: 'Leiterbahnen', fx: [mk({ gen: 'wuchs-schaltkreis', style: 'circuit', dens: 0.5, str: 0.8, col: '#2ee6a6', acc: '#0b0f14', blend: 'screen', opacity: 1, wild: 0.5, sym: 'none', seed: 2 })] }
  ];
  if (KIT && KIT.ownFx) {
    KIT.ownFx('linie', ['linie']);
    if (KIT.looseKeys) KIT.looseKeys('linie', ['seed', 'prog']);   // Stufe 7 D: nach "Neu wachsen" bleibt die Belegung erkannt
    KIT.addPresets('linie', PRESETS.map(x => ({ id: x.id, label: x.label, patch: { fx: x.fx }, needs: x.needs })));
  }

  /* Neu wachsen: naechster Startwert (1..99, mit Umlauf) */
  const regrowSeed = s => (Math.round(s) % 99) + 1;

  /* Zuletzt gezeichnete Linien-Ebene dieses Bildlaufs (Kontext c) oder null: { tex (RGBA, Alpha = Linie), key, W, H } */
  const layer = c => (c && c.lineLayer) || null;
  const resetStats = () => { for (const k in seen) delete seen[k]; };
  const stats = () => { let lines = 0, points = 0, n = 0; for (const k in seen) { lines += seen[k].lines; points += seen[k].points; n++; } return n ? { lines, points } : null; };
  const API = { resetStats, stats, Stats, PRESETS, EW, caches, layer, keysOf, isWuchs, regrowSeed, cutByAge, drawLines };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DotLinie = API;
})(typeof self !== 'undefined' ? self : this);
