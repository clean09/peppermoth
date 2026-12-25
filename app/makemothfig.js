'use strict';
/* i18n-done (Stufe 16): keine Anzeigetexte, nur Zeichenhilfen */
/* DOT LAB - Stufe 16 (Runde 11): gemeinsame Motten-Figur der Erzaehl-Storys (window.DotMothFig). Rein, ohne DOM, in Node testbar.

   Die Motte ist eine feste Figur: gedrungener pelziger Koerper, Flügel in der Delta-Silhouette aus makemoth.js (Runde 6b: cremegrau, zwei dunkle Querbaender, dunkler Rand),
   grosse Augen mit Pupillen, Fuehler, Ausdruck ueber Augen, Lider, Fuehlerstellung und Zeichen ueber dem Kopf.
   draw(ctx, o): o = { x, y (Mitte der Brust), size (Spannweite in Pixeln), mood, gaze: [gx, gy] (-1..1), flap (0..1: Fluegel zu bis offen, Standard 1), tilt (rad), blink (0..1),
     sign ('none'|'question'|'exclaim'|'sweat'|'anger'|'heart'|'sparkle'), twitch (0..1: ein Auge zuckt), cap (Schneehaube 0..1), bags (Augenringe 0..1), antenna ('up'|'droop'|'point'|'curl'),
     pointAngle, glow (0..1), t (Sekunden fuer Fuehler und Zeichen-Wackeln), scruff (0..1 zerzaust), mirror (1 oder -1) }
   MOODS: Liste der Stimmungen (neutral, determined, curious, wow, tired, triumphant, panic, stiff, content, hearts, sad), moodDefaults(mood) liefert Augen, Lid, Fuehler und Zeichen. */
(function (root) {
  const TAU = Math.PI * 2, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t;
  const MOODS = ['neutral', 'determined', 'curious', 'wow', 'tired', 'triumphant', 'panic', 'stiff', 'content', 'hearts', 'sad'];
  const DEF = {
    neutral: { lid: 0.1, brow: 0, pupil: 1, antenna: 'up', sign: 'none', eye: 1 }, determined: { lid: 0.32, brow: 1, pupil: 0.9, antenna: 'up', sign: 'none', eye: 1 },
    curious: { lid: 0, brow: -0.5, pupil: 1.05, antenna: 'point', sign: 'question', eye: 1.05 }, wow: { lid: 0, brow: -1, pupil: 0.65, antenna: 'up', sign: 'exclaim', eye: 1.25 },
    tired: { lid: 0.55, brow: 0.4, pupil: 0.9, antenna: 'droop', sign: 'none', eye: 0.95 }, triumphant: { lid: 0.18, brow: 0.6, pupil: 1.1, antenna: 'up', sign: 'sparkle', eye: 1.05 },
    panic: { lid: 0, brow: -1, pupil: 0.5, antenna: 'curl', sign: 'sweat', eye: 1.25 }, stiff: { lid: 0, brow: -0.3, pupil: 0.45, antenna: 'up', sign: 'sweat', eye: 1.2 },
    content: { lid: 1, brow: 0, pupil: 1, antenna: 'up', sign: 'none', eye: 1 }, hearts: { lid: 0, brow: -0.3, pupil: 1.1, antenna: 'up', sign: 'heart', eye: 1.15 }, sad: { lid: 0.4, brow: -0.6, pupil: 1, antenna: 'droop', sign: 'none', eye: 1 }
  };
  const moodDefaults = m => Object.assign({}, DEF[m] || DEF.neutral);
  const hexa = c => { const h = c.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; };
  const mixc = (a, b, t) => { const x = hexa(a), y = hexa(b), v = i => Math.round(x[i] + (y[i] - x[i]) * t).toString(16).padStart(2, '0'); return '#' + v(0) + v(1) + v(2); };
  const rgba = (c, a) => { const h = c.replace('#', ''); return 'rgba(' + parseInt(h.slice(0, 2), 16) + ',' + parseInt(h.slice(2, 4), 16) + ',' + parseInt(h.slice(4, 6), 16) + ',' + a + ')'; };
  const DELTA = c => { c.moveTo(-0.03, -0.08); c.quadraticCurveTo(-0.22, 0.04, -0.46, 0.42); c.quadraticCurveTo(-0.4, 0.52, -0.26, 0.53); c.quadraticCurveTo(-0.12, 0.52, -0.03, 0.46); c.closePath(); };
  function heart(ctx, x, y, r) { ctx.beginPath(); ctx.moveTo(x, y + r * 0.9); ctx.bezierCurveTo(x - r * 1.5, y - r * 0.1, x - r * 0.7, y - r * 1.2, x, y - r * 0.4); ctx.bezierCurveTo(x + r * 0.7, y - r * 1.2, x + r * 1.5, y - r * 0.1, x, y + r * 0.9); ctx.closePath(); }

  function draw(ctx, o) {
    const m = o.mood || 'neutral', d = moodDefaults(m); if (o.lidv != null) d.lid = o.lidv; if (o.browv != null) d.brow = o.browv; if (o.eyev != null) d.eye = o.eyev; if (o.pupilv != null) d.pupil = o.pupilv; const chest = o.chest || 0, size = o.size || 300, mir = o.mirror || 1, t = o.t || 0;
    const flap = o.flap == null ? 1 : o.flap, wv = 0.55 + 0.45 * flap, blink = clamp(o.blink || 0, 0, 1), gz = o.gaze || [0, 0], ant = o.antenna || d.antenna, sign = o.sign == null ? d.sign : o.sign;
    const soot = o.soot || 0, sc = c => (soot > 0 ? mixc(c, '#201a16', 0.75 * soot) : c), lid = clamp(Math.max(d.lid, blink), 0, 1), cap = o.cap || 0, bags = o.bags || 0, scr = o.scruff || 0;
    ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.tilt || 0); ctx.scale(size * mir, size); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; if (o.tremor > 0) ctx.translate(Math.sin(t * 47) * o.tremor * 0.008, Math.cos(t * 53) * o.tremor * 0.006);
    if (o.glow > 0) { const g = ctx.createRadialGradient(0, 0.1, 0.05, 0, 0.1, 0.8); g.addColorStop(0, rgba('#ffd890', 0.35 * o.glow)); g.addColorStop(1, rgba('#ffd890', 0)); ctx.fillStyle = g; ctx.fillRect(-0.9, -0.8, 1.8, 1.8); }
    /* Fluegel: Delta-Silhouette, zwei dunkle Querbaender, dunkler Rand; Fluegelschlag oeffnet und schliesst */
    [-1, 1].forEach(sd => {
      ctx.save(); ctx.scale(sd * wv, 1); ctx.rotate(0.05 * (1 - wv) * 0); const g = ctx.createLinearGradient(-0.5, 0, 0, 0); g.addColorStop(0, sc('#d6cdb8')); g.addColorStop(1, sc('#f0e8d4'));
      ctx.fillStyle = g; ctx.beginPath(); DELTA(ctx); ctx.fill(); ctx.save(); ctx.beginPath(); DELTA(ctx); ctx.clip(); ctx.strokeStyle = '#3a2c20'; ctx.lineCap = 'butt'; ctx.lineWidth = 0.075; ctx.beginPath(); ctx.moveTo(-0.5, 0.2); ctx.quadraticCurveTo(-0.25, 0.15, 0, 0.24); ctx.stroke(); ctx.lineWidth = 0.065; ctx.beginPath(); ctx.moveTo(-0.5, 0.38); ctx.quadraticCurveTo(-0.25, 0.33, 0, 0.4); ctx.stroke();
      ctx.fillStyle = rgba('#fff8e8', 0.55); for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.arc(-0.12 - k * 0.07, 0.07 + k * 0.05, 0.012, 0, TAU); ctx.fill(); } ctx.restore(); ctx.lineCap = 'round';
      ctx.strokeStyle = '#1e140c'; ctx.lineWidth = 0.035; ctx.beginPath(); DELTA(ctx); ctx.stroke(); ctx.restore();
    });
    /* Koerper: Hinterleib mit Ringen, pelzige Brust, Pelzbueschel */
    ctx.fillStyle = '#2c2016'; ctx.beginPath(); ctx.ellipse(0, 0.22, 0.075, 0.25, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = rgba('#7a6448', 0.7); ctx.lineWidth = 0.012; for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(-0.07, 0.1 + k * 0.05); ctx.lineTo(0.07, 0.1 + k * 0.05); ctx.stroke(); }
    ctx.fillStyle = sc('#7a6448'); ctx.beginPath(); ctx.ellipse(0, 0.04 - 0.01 * chest, 0.115 * (1 + 0.3 * chest), 0.12 * (1 + 0.22 * chest), 0, 0, TAU); ctx.fill(); ctx.strokeStyle = rgba('#d8c8a0', 0.85); ctx.lineWidth = 0.01; for (let k = 0; k < 16; k++) { const a = k * TAU / 16 + scr * Math.sin(k * 3.1); ctx.beginPath(); ctx.moveTo(Math.cos(a) * 0.08, 0.04 + Math.sin(a) * 0.085); ctx.lineTo(Math.cos(a) * (0.125 + 0.02 * scr), 0.04 + Math.sin(a) * (0.13 + 0.02 * scr)); ctx.stroke(); }
    /* Fuehler */
    const aY = -0.15; ctx.strokeStyle = '#2c2016'; ctx.fillStyle = '#e4d4b4';
    [-1, 1].forEach(sd => {
      let ex, ey, cxp, cyp; const pa = o.pointAngle == null ? -0.6 : o.pointAngle;
      if (ant === 'droop') { ex = sd * 0.2; ey = aY - 0.02; cxp = sd * 0.1; cyp = aY - 0.17; } else if (ant === 'curl') { ex = sd * 0.1; ey = aY - 0.3; cxp = sd * 0.22; cyp = aY - 0.22; } else if (ant === 'point' && sd > 0) { ex = Math.cos(pa) * 0.38; ey = aY + Math.sin(pa) * 0.38; cxp = ex * 0.4; cyp = aY - 0.1; } else { ex = sd * 0.17 + sd * 0.01 * Math.sin(t * 5 + sd); ey = aY - 0.3; cxp = sd * 0.12; cyp = aY - 0.2; }
      if (scr > 0.3 && sd < 0) { ex += 0.06; ey += 0.08; }
      ctx.lineWidth = 0.022; ctx.beginPath(); ctx.moveTo(sd * 0.03, aY + 0.03); ctx.quadraticCurveTo(cxp, cyp, ex, ey); ctx.stroke();
      ctx.lineWidth = 0.012; for (let k = 1; k <= 7; k++) { const q = k / 8, mx = (1 - q) * (1 - q) * sd * 0.03 + 2 * (1 - q) * q * cxp + q * q * ex, my = (1 - q) * (1 - q) * (aY + 0.03) + 2 * (1 - q) * q * cyp + q * q * ey; ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx + sd * 0.035, my - 0.03); ctx.moveTo(mx, my); ctx.lineTo(mx - sd * 0.02, my - 0.035); ctx.stroke(); }
    });
    /* Kopf mit grossen Augen */
    ctx.fillStyle = sc('#5a4630'); ctx.beginPath(); ctx.arc(0, -0.1, 0.092, 0, TAU); ctx.fill(); ctx.strokeStyle = rgba('#d8c8a0', 0.7); ctx.lineWidth = 0.008; for (let k = 0; k < 10; k++) { const a = Math.PI + k * Math.PI / 9; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 0.08, -0.1 + Math.sin(a) * 0.08); ctx.lineTo(Math.cos(a) * 0.105, -0.1 + Math.sin(a) * 0.105); ctx.stroke(); }
    [-1, 1].forEach(sd => {
      const ex = sd * 0.043, ey = -0.1, rx = 0.037 * d.eye, ry = 0.046 * d.eye, tw = o.twitch && sd > 0 ? Math.sin(t * 38) * 0.006 * o.twitch : 0;
      if (m === 'content' || (m === 'hearts' && false)) { ctx.strokeStyle = '#120c08'; ctx.lineWidth = 0.014; ctx.beginPath(); ctx.arc(ex, ey + 0.012, rx * 0.8, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); return; }
      ctx.fillStyle = '#ece4d0'; ctx.beginPath(); ctx.ellipse(ex, ey + tw, rx, ry, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = '#1a1008'; ctx.lineWidth = 0.008; ctx.stroke();
      const px = ex + gz[0] * rx * 0.5, py = ey + gz[1] * ry * 0.5 + tw, pr = rx * 0.52 * d.pupil;
      if (o.spiral > 0) { ctx.strokeStyle = '#1a1008'; ctx.lineWidth = 0.007; ctx.beginPath(); for (let k = 0; k <= 60; k++) { const aa = k * 0.3, rr = (aa / 18) * rx * 0.92, an = aa + t * 7 * (sd > 0 ? 1 : -1); ctx.lineTo(ex + Math.cos(an) * rr, ey + tw + Math.sin(an) * rr * (ry / rx)); } ctx.stroke(); } else if (m === 'hearts') { ctx.fillStyle = '#e83a6a'; heart(ctx, px, py, pr * 1.15); ctx.fill(); } else { ctx.fillStyle = '#120c08'; ctx.beginPath(); ctx.arc(px, py, pr, 0, TAU); ctx.fill(); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(px - pr * 0.35, py - pr * 0.4, pr * 0.3, 0, TAU); ctx.fill(); }
      if (lid > 0.02) { const yo = ey - ry + 2 * ry * lid * (1 - 0.3 * Math.max(0, d.brow)), yi = ey - ry + 2 * ry * lid * (1 + 0.3 * Math.max(0, d.brow)); ctx.save(); ctx.beginPath(); ctx.ellipse(ex, ey + tw, rx, ry, 0, 0, TAU); ctx.clip(); ctx.fillStyle = '#5a4630'; ctx.beginPath(); ctx.moveTo(ex - rx * 1.1, ey - ry * 1.2); ctx.lineTo(ex + rx * 1.1, ey - ry * 1.2); ctx.lineTo(ex + rx * 1.1, sd < 0 ? yi : yo); ctx.lineTo(ex - rx * 1.1, sd < 0 ? yo : yi); ctx.closePath(); ctx.fill(); ctx.restore(); }
      if (d.brow > 0.2) { ctx.strokeStyle = '#1a1008'; ctx.lineWidth = 0.016; ctx.beginPath(); ctx.moveTo(ex - sd * rx * 1.2, ey - ry * (1.1 + 0.4 * d.brow)); ctx.lineTo(ex + sd * rx * 0.9, ey - ry * (1.35 - 0.15 * d.brow)); ctx.stroke(); } else if (d.brow < -0.2) { ctx.strokeStyle = '#1a1008'; ctx.lineWidth = 0.012; ctx.beginPath(); ctx.arc(ex, ey - ry * 1.35, rx * 0.9, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); }
      if (bags > 0.05) { ctx.strokeStyle = rgba('#2a1a30', 0.8 * bags); ctx.lineWidth = 0.016; ctx.beginPath(); ctx.arc(ex, ey + ry * 0.7, rx * 1.05, 0.2, Math.PI - 0.2); ctx.stroke(); }
    });
    ctx.strokeStyle = '#1a1008'; ctx.lineWidth = 0.008; ctx.beginPath(); ctx.moveTo(-0.012, -0.045); ctx.lineTo(0, -0.035); ctx.lineTo(0.012, -0.045); ctx.stroke(); if (o.smile > 0) { ctx.strokeStyle = '#1a1008'; ctx.lineWidth = 0.011; ctx.beginPath(); ctx.arc(0, -0.056, 0.04 * (0.5 + 0.5 * o.smile), 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); if (o.smile > 0.9) { ctx.fillStyle = rgba('#e88a8a', 0.6); [-1, 1].forEach(sd => { ctx.beginPath(); ctx.arc(sd * 0.065, -0.05, 0.014, 0, TAU); ctx.fill(); }); } } if (o.mouth > 0) { ctx.fillStyle = '#1a0c08'; ctx.beginPath(); ctx.ellipse(0, -0.026, 0.022, 0.005 + 0.014 * o.mouth, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#c85a5a'; ctx.beginPath(); ctx.ellipse(0, -0.021, 0.012, 0.005 * o.mouth, 0, 0, TAU); ctx.fill(); }
    /* Schneehaube */
    if (cap > 0.02) { ctx.fillStyle = rgba('#dce8f8', 0.96 * cap); ctx.beginPath(); ctx.moveTo(-0.095, -0.16); ctx.quadraticCurveTo(-0.07, -0.25 * cap - 0.0, 0, -0.25 * cap); ctx.quadraticCurveTo(0.07, -0.25 * cap, 0.095, -0.16); ctx.quadraticCurveTo(0.05, -0.19, 0, -0.17); ctx.quadraticCurveTo(-0.05, -0.19, -0.095, -0.16); ctx.fill(); }
    /* Zeichen ueber dem Kopf */
    const sy = -0.3 - (cap > 0.02 ? 0.06 : 0), wob = Math.sin(t * 7) * 0.008;
    if (sign === 'question') { ctx.strokeStyle = '#ffe8a0'; ctx.lineWidth = 0.028; ctx.beginPath(); ctx.arc(0.0 + wob, sy - 0.07, 0.04, Math.PI * 1.1, Math.PI * 2.5); ctx.lineTo(0 + wob, sy + 0.0); ctx.stroke(); ctx.fillStyle = '#ffe8a0'; ctx.beginPath(); ctx.arc(0 + wob, sy + 0.035, 0.015, 0, TAU); ctx.fill(); }
    else if (sign === 'exclaim') { ctx.fillStyle = '#ffe8a0'; ctx.beginPath(); ctx.moveTo(-0.02 + wob, sy - 0.14); ctx.lineTo(0.02 + wob, sy - 0.14); ctx.lineTo(0.012 + wob, sy - 0.02); ctx.lineTo(-0.012 + wob, sy - 0.02); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.arc(wob, sy + 0.02, 0.016, 0, TAU); ctx.fill(); }
    else if (sign === 'sweat') { ctx.fillStyle = '#9ad0ff'; ctx.beginPath(); ctx.moveTo(0.12, -0.2); ctx.quadraticCurveTo(0.17, -0.1, 0.12, -0.08); ctx.quadraticCurveTo(0.07, -0.1, 0.12, -0.2); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(0.108, -0.115, 0.01, 0, TAU); ctx.fill(); }
    else if (sign === 'anger') { ctx.strokeStyle = '#ff5a4a'; ctx.lineWidth = 0.022; [[-1, -1], [1, 1]].forEach(q => { ctx.beginPath(); ctx.arc(0.14, -0.22, 0.04, q[0] > 0 ? 0.3 : Math.PI + 0.3, q[0] > 0 ? 1.4 : Math.PI + 1.4); ctx.stroke(); }); }
    else if (sign === 'heart') { ctx.fillStyle = '#ff6a9a'; [[0.14, -0.26, 0.03], [-0.15, -0.22, 0.022]].forEach((q, i) => { heart(ctx, q[0], q[1] - 0.01 * Math.sin(t * 4 + i * 2), q[2]); ctx.fill(); }); }
    else if (sign === 'sparkle') { ctx.fillStyle = '#fff4c0'; [[0.17, -0.22, 0.035], [-0.17, -0.18, 0.025], [0.2, -0.05, 0.02]].forEach((q, i) => { const k = 0.7 + 0.3 * Math.sin(t * 6 + i); ctx.beginPath(); for (let j = 0; j < 8; j++) { const r = j % 2 ? q[2] * 0.3 * k : q[2] * k, a = j * Math.PI / 4; ctx.lineTo(q[0] + Math.cos(a) * r, q[1] + Math.sin(a) * r); } ctx.closePath(); ctx.fill(); }); }
    ctx.restore();
  }

  /* Einstellungen: cuts = Startzeiten der Einstellungen (Sekunden, erste 0), total = Laenge; liefert { shot (ab 1), shotTime, count } */
  const shotOf = (cuts, total, t) => { const s = (((+t || 0) % total) + total) % total; let i = 0; while (i + 1 < cuts.length && s >= cuts[i + 1]) i++; return { shot: i + 1, shotTime: s - cuts[i], count: cuts.length, s }; };
  /* Siebensegmentziffer (nur Zahlen im Bild): Mittelpunkt x, y, Hoehe hgt */
  const SEG = [0x7e, 0x30, 0x6d, 0x79, 0x33, 0x5b, 0x5f, 0x70, 0x7f, 0x7b];
  function digit(ctx, x, y, hgt, d, col, off) {
    const w = hgt * 0.55, th = hgt * 0.11, mk = SEG[d % 10], on = '#' + col.replace('#', ''), seg = (bit, x0, y0, wd, ht) => { ctx.fillStyle = (mk >> bit) & 1 ? on : (off || 'rgba(0,0,0,0.25)'); ctx.fillRect(x0, y0, wd, ht); };
    const x0 = x - w / 2, y0 = y - hgt / 2; seg(6, x0 + th, y0, w - 2 * th, th); seg(5, x0 + w - th, y0 + th, th, hgt / 2 - th * 1.5); seg(4, x0 + w - th, y0 + hgt / 2 + th * 0.5, th, hgt / 2 - th * 1.5); seg(3, x0 + th, y0 + hgt - th, w - 2 * th, th); seg(2, x0, y0 + hgt / 2 + th * 0.5, th, hgt / 2 - th * 1.5); seg(1, x0, y0 + th, th, hgt / 2 - th * 1.5); seg(0, x0 + th, y0 + hgt / 2 - th / 2, w - 2 * th, th);
  }

  /* Stimmung der Erzaehlstimme -> Ausdruck und Koerpersprache (Runde 15). feel(name, t) liefert Parameter fuer draw: lidv, browv, eyev, pupilv (Augen), mouth, smile, chest, tremor, antenna,
     sign, bags, twitch, glow, tilt, gaze, flap sowie dy (Option spiral 0..1: Spiralaugen, drehen sich mit t) (Hub in Figurgroessen). Unbekannte Stimmung: neutral. */
  const FEELS = ['ruhig', 'vertraeumt', 'trocken', 'munter', 'muede', 'stolz', 'aufgeregt', 'besorgt', 'entschlossen', 'laut', 'nervoes', 'sanft', 'staunend', 'verwirrt', 'dringend'];
  function feel(name, t) {
    t = t || 0; const s = Math.sin, wob = (a, k) => s(t * a) * k;
    switch (name) {
      case 'ruhig': return { mood: 'neutral', lidv: 0.34, browv: 0.1, eyev: 0.9, antenna: 'up', sign: 'none', gaze: [0.4, -0.05], smile: 0.35, flap: 0.25, tilt: wob(1.2, 0.025) };
      case 'vertraeumt': return { mood: 'neutral', lidv: 0.5, browv: -0.3, antenna: 'up', sign: 'sparkle', gaze: [0.5, -0.8], smile: 0.8, flap: 0.3, tilt: 0.14 + wob(1.3, 0.04), glow: 0.5, eyev: 1.1 };
      case 'trocken': return { mood: 'neutral', lidv: 0.58, browv: 0.2, antenna: 'droop', sign: 'none', gaze: [0, 0.15], flap: 0.2, tilt: -0.07, smile: 0 };
      case 'munter': return { mood: 'neutral', lidv: 0.15, browv: -0.5, eyev: 1.1, pupilv: 1.1, antenna: 'up', sign: 'sparkle', gaze: [0.3, -0.2], smile: 1, flap: 1, dy: -Math.abs(s(t * 7)) * 0.05, tilt: wob(5, 0.05) };
      case 'muede': return { mood: 'tired', lidv: 0.66, browv: 0.4, bags: 1, antenna: 'droop', sign: 'sweat', gaze: [0, 0.6], flap: 0.22, tilt: 0.16, dy: 0.03 + wob(1.4, 0.008) };
      case 'stolz': return { mood: 'triumphant', lidv: 0.25, browv: 0.7, antenna: 'up', sign: 'sparkle', gaze: [0, -0.3], smile: 0.8, chest: 1, tilt: -0.1, glow: 0.7, flap: 0.7, dy: -0.02 };
      case 'aufgeregt': return { mood: 'neutral', lidv: 0, browv: -0.7, eyev: 1.35, pupilv: 1.2, antenna: 'up', sign: 'exclaim', smile: 1, flap: 1, tremor: 0.6, dy: -Math.abs(s(t * 9)) * 0.04, gaze: [0, -0.1] };
      case 'besorgt': return { mood: 'neutral', lidv: 0, browv: -1, eyev: 1.15, pupilv: 0.6, antenna: 'curl', sign: 'sweat', tremor: 0.5, gaze: [wob(2.2, 0.7), 0.3], tilt: 0.1, flap: 0.5 };
      case 'entschlossen': return { mood: 'determined', lidv: 0.38, browv: 1, antenna: 'up', sign: 'none', gaze: [0.4, -0.2], flap: 0.9, tilt: -0.05, chest: 0.5, smile: 0 };
      case 'laut': return { mood: 'determined', lidv: 0.4, browv: 0.6, mouth: 1, antenna: 'up', sign: 'exclaim', tremor: 0.9, flap: 1, gaze: [0, -0.2], tilt: -0.04 };
      case 'nervoes': return { mood: 'stiff', lidv: 0, browv: -0.6, pupilv: 0.45, twitch: 1, sign: 'sweat', tremor: 1, antenna: 'curl', gaze: [s(t * 9) * 0.9, s(t * 6.1) * 0.5], smile: 0.5, flap: 0.6 };
      case 'sanft': return { mood: 'content', antenna: 'droop', sign: 'none', smile: 1, glow: 0.8, flap: 0.3, tilt: 0.1 + wob(1, 0.03), dy: wob(1.5, 0.01) };
      case 'staunend': return { mood: 'wow', eyev: 1.4, pupilv: 1.15, mouth: 0.5, antenna: 'up', sign: 'sparkle', glow: 0.7, gaze: [0.2, -0.5], flap: 0.5, dy: -0.01 };
      case 'verwirrt': return { mood: 'curious', browv: -0.6, tilt: 0.3, antenna: 'point', sign: 'question', gaze: [wob(1.6, 0.9), wob(1.1, 0.4)], flap: 0.4, smile: 0 };
      case 'dringend': return { mood: 'wow', eyev: 1.55, pupilv: 0.28, browv: -1, mouth: 1, antenna: 'up', sign: 'exclaim', tremor: 1.4, flap: 1, gaze: [0, 0], dy: -0.02, bags: 0.6, twitch: 0.5 };
      default: return { mood: 'neutral' };
    }
  }
  const API = { MOODS, DEF, moodDefaults, draw, shotOf, digit, heart, FEELS, feel };
  root.DotMothFig = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : this);
