'use strict';
/* Stufe 7 A: Wuchs-Motor (grow.js) */
const test = require('node:test');
const assert = require('node:assert');
const LG = require('../linegen.js');
const GR = require('../grow.js');

const W = 256, H = 192, A = W / H;
function discMask(w, h, cx, cy, r) { const m = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m[y * w + x] = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r ? 1 : 0; return m; }
function discLum(w, h, cx, cy, r) { const l = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy); l[y * w + x] = 0.2 + 0.7 * Math.max(0, 1 - d / (r * 1.4)); } return l; }
const lum = discLum(W, H, W / 2, H / 2, 54);
const withMask = { w: W, h: H, lum, edge: null, mask: discMask(W, H, W / 2, H / 2, 54) };
const noMask = { w: W, h: H, lum, edge: null, mask: null };
const flat = { w: W, h: H, lum: new Float32Array(W * H).fill(0.5), edge: null, mask: null };
const IDS = ['wuchs-ranke', 'wuchs-dorn'];
const TIPS = ['wuchs-ranke', 'wuchs-dorn', 'wuchs-filigran', 'wuchs-ast'];   // Spitzen-Motor
const ALL = TIPS.concat(['wuchs-strom', 'wuchs-schaltkreis']);
const json = v => JSON.stringify(v);
const pointsOf = lines => { const p = []; lines.forEach(l => l.pts.forEach(q => p.push(q))); return p; };

test('Erzeuger stehen in DotLineGen.list() mit deutschem Namen', () => {
  const list = LG.list();
  assert.ok(list.some(g => g.id === 'wuchs-ranke' && g.label === 'Wuchs: Ranke'));
  assert.ok(list.some(g => g.id === 'wuchs-dorn' && g.label === 'Wuchs: Dorn'));
  [['filigran', 'Filigran'], ['ast', 'Ast'], ['strom', 'Strömung'], ['schaltkreis', 'Schaltkreis']].forEach(([id, l]) => assert.ok(list.some(g => g.id === 'wuchs-' + id && g.label === 'Wuchs: ' + l), id));
  assert.strictEqual(list.filter(g => g.id.startsWith('wuchs-')).length, 8);   // plus filigran-bild, dorn-bild (Stufe 13 L5)
});

test('Gleicher Startwert: tief gleiche Punktlisten; Startwert 1 und 2: deutlich verschieden', () => {
  ALL.forEach(id => [withMask, noMask].forEach(inp => {
    const a = LG.run(id, inp, { dens: 0.5 }, 1), b = LG.run(id, inp, { dens: 0.5 }, 1), c = LG.run(id, inp, { dens: 0.5 }, 2);
    assert.ok(a.length > 0);
    assert.strictEqual(json(a), json(b), id);
    const pa = pointsOf(a), pc = pointsOf(c);
    let near = 0;
    const tol = id === 'wuchs-strom' ? 0.004 : 0.01;   // Stromlinien liegen dicht (Abstand ~0.02): engere Toleranz
    pa.forEach(q => { for (const r of pc) if (Math.hypot((q[0] - r[0]) * A, q[1] - r[1]) < tol) { near++; break; } });
    assert.ok(near / pa.length < 0.5, id + ': Anteil deckungsgleicher Punkte ' + (near / pa.length).toFixed(2));
  }));
});

test('Ausgabeformat und nie leer (auch ohne Maske, ohne Kanten, ohne Bildstruktur)', () => {
  ALL.forEach(id => [withMask, noMask, flat].forEach(inp => [0, 0.5, 1].forEach(d => {
    const lines = LG.run(id, inp, { dens: d }, 3);
    assert.ok(lines.length > 0, id + ' leer bei dens ' + d);
    lines.forEach(l => {
      assert.ok(l.pts.length >= 3 && typeof l.w === 'number' && l.w > 0 && Number.isInteger(l.gen) && l.t0 <= l.t1);
      l.pts.forEach(q => { assert.strictEqual(q.length, 4); assert.ok(q[0] >= 0 && q[0] <= 1 && q[1] >= 0 && q[1] <= 1 && q[2] > 0 && q[2] <= 1 && q[3] >= 0, id + ' ' + q); });
    });
  })));
});

test('Linien halten Abstand (ohne Symmetrie; ausgenommen Abzweige)', () => {
  IDS.forEach(id => [withMask, noMask].forEach(inp => [1, 2, 3].forEach(seed => {
    const rule = GR.RULES[id.slice(6)], lines = LG.run(id, inp, { dens: 0.6, sym: 'none' }, seed), U = Math.min(A, 1) / 1000, lim = 0.5 * rule.minGap * U;
    const related = (a, b) => a.id === b.id || (b.parent === a.id && b.at != null) || (a.parent === b.id) || (a.parent >= 0 && a.parent === b.parent);
    let worst = 1e9, cnt = 0;
    for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
      const a = lines[i], b = lines[j];
      if (related(a, b)) {
        // Eltern/Kind/Geschwister: nur nahe dem Abzweig ausgenommen (je Punkt die ersten 14 Punkte des Kindes)
        const child = a.parent === b.id ? a : b.parent === a.id ? b : null;
        if (child) { /* Kind gegen Eltern: Kindpunkte ab Index 14 muessen Abstand halten */
          const par = child === a ? b : a;
          for (let p = 14; p < child.pts.length; p++) for (let q = 0; q < par.pts.length; q++) { if (Math.abs(q - child.at) <= 14) continue; const d = Math.hypot((child.pts[p][0] - par.pts[q][0]) * A, child.pts[p][1] - par.pts[q][1]); if (d < worst) worst = d; cnt++; }
        }
        continue;
      }
      for (const p of a.pts) for (const q of b.pts) { const d = Math.hypot((p[0] - q[0]) * A, p[1] - q[1]); if (d < worst) worst = d; cnt++; }
    }
    assert.ok(cnt > 0);
    assert.ok(worst >= lim * 0.999, id + ' Seed ' + seed + ': kleinster Abstand ' + (worst / U).toFixed(2) + ' Einheiten, Grenze ' + (lim / U).toFixed(2));
  })));
});

test("sym 'axis' ergibt eine spiegelsymmetrische Figur", () => {
  ['wuchs-ranke', 'wuchs-dorn', 'wuchs-filigran'].forEach(id => [1, 2].forEach(seed => {
    const lines = LG.run(id, withMask, { dens: 0.5, sym: 'axis' }, seed), ax = lines.meta.ax, pts = pointsOf(lines);
    assert.strictEqual(lines.meta.sym, 'axis');
    assert.ok(Math.abs(ax - 0.5) < 0.01, 'Achse ' + ax);
    let worst = 0;
    pts.forEach(q => { let best = 1e9; for (const r of pts) best = Math.min(best, Math.hypot((r[0] - (2 * ax - q[0])) * A, r[1] - q[1])); worst = Math.max(worst, best); });
    assert.ok(worst < 0.012, id + ' Spiegelabweichung ' + worst);
    assert.ok(lines.some(l => l.copy === 1));
  }));
});

test('Drehsymmetrie 3/4/6 liefert Kopien und bleibt im Bild (mit und ohne Maske, keine leere Keilspalte)', () => {
  TIPS.forEach(id => [withMask, noMask].forEach(inp => [3, 4, 6].forEach(n => {
    const lines = LG.run(id, inp, { dens: 0.5, sym: n }, 1), copies = new Set(lines.map(l => l.copy));
    assert.ok(copies.size === n, id + ' Kopien ' + copies.size + ' statt ' + n);
    pointsOf(lines).forEach(q => assert.ok(q[0] >= 0 && q[0] <= 1 && q[1] >= 0 && q[1] <= 1));
    if (!inp.mask) {   // ohne Freistellen wachsen die Linien radial aus der Mitte: jede Kopie hat nennenswerte Laenge, keine Keilluecke
      const len = new Array(n).fill(0);
      lines.forEach(l => { for (let i = 1; i < l.pts.length; i++) len[l.copy] += Math.hypot((l.pts[i][0] - l.pts[i - 1][0]) * A, l.pts[i][1] - l.pts[i - 1][1]); });
      len.forEach(v => assert.ok(v > 0.3, id + ' n=' + n + ' Laenge je Kopie ' + len.map(x => x.toFixed(2))));
    }
  })));
});

test('Rangordnung: mehr Linien in Ebene 1 als in Ebene 0, Kinder dünner', () => {
  IDS.forEach(id => {
    const g = [0, 0, 0], wsum = [0, 0];
    [1, 2, 3, 4].forEach(seed => LG.run(id, withMask, { dens: 0.5, sym: 'none' }, seed).forEach(l => { if (l.gen < 3) g[l.gen]++; (l.gen === 0 ? (wsum[0] += l.w) : (wsum[1] += l.w)); }));
    assert.ok(g[1] > g[0], id + ' Ebenen ' + g);
    assert.ok(wsum[1] / (g[1] + g[2] + 1e-9) < wsum[0] / g[0], id + ' Breiten');
  });
});

test('Wuchsrunden: Kindlinien starten nicht vor ihrem Elternteil, 4. Punktwert steigt', () => {
  ALL.forEach(id => {
    const lines = LG.run(id, withMask, { sym: 'none' }, 2);
    lines.forEach(l => { for (let i = 1; i < l.pts.length; i++) assert.ok(l.pts[i][3] >= l.pts[i - 1][3]); if (l.parent >= 0) assert.ok(l.t0 >= lines[l.parent].t0); });
  });
});

test('Budget: Punktzahl bleibt unter der Obergrenze, auch bei dens 1 und wild 1', () => {
  ALL.forEach(id => [withMask, noMask].forEach(inp => {
    const lines = LG.run(id, inp, { dens: 1, wild: 1, sym: 6 }, 5);
    assert.ok(lines.meta.points <= GR.MAXPOINTS, id + ' ' + lines.meta.points);
    assert.ok(lines.meta.rounds <= GR.MAXROUNDS);
  }));
});

test('Rechenzeit je Regel bei 256er Eingabe (Ziel < 40 ms)', () => {
  ALL.forEach(id => {
    LG.run(id, withMask, { dens: 0.5 }, 1);   // Aufwaermen
    const t = []; for (let s = 1; s <= 7; s++) { const t0 = process.hrtime.bigint(); LG.run(id, withMask, { dens: 0.5 }, s); t.push(Number(process.hrtime.bigint() - t0) / 1e6); }
    t.sort((a, b) => a - b);
    console.log('Rechenzeit ' + id + ': Median ' + t[3].toFixed(1) + ' ms, max ' + t[6].toFixed(1) + ' ms');
    assert.ok(t[3] < 60, id + ' Median ' + t[3]);   // Ziel < 40 ms; Reserve fuer belastete Rechner
  });
});

test('scoreFigure: leer = 0, Belegung und Ebenenzahl, gestreut besser als geklumpt', () => {
  assert.strictEqual(GR.scoreFigure([]).score, 0);
  const fig = LG.run('wuchs-ranke', withMask, { dens: 0.6 }, 1), s = GR.scoreFigure(fig);
  assert.ok(s.occ > 0 && s.occ <= 1 && s.balance >= 0 && s.balance <= 1 && s.gens.length >= 2 && s.score > 0 && s.score <= 1);
  const clump = [{ gen: 0, pts: [[0.05, 0.05, 1], [0.08, 0.06, 1], [0.1, 0.1, 1]] }];
  assert.ok(GR.scoreFigure(clump).score < s.score);
});

/* ---------- Stufe 7 C: neue Wuchsarten ---------- */
const segs = (lines, filter) => { const out = []; lines.forEach((l, li) => { if (filter && !filter(l)) return; for (let i = 1; i < l.pts.length; i++) out.push({ li, i, ax: l.pts[i - 1][0] * A, ay: l.pts[i - 1][1], bx: l.pts[i][0] * A, by: l.pts[i][1] }); }); return out; };
const cross = (s, t) => {
  const d = (s.bx - s.ax) * (t.by - t.ay) - (s.by - s.ay) * (t.bx - t.ax); if (Math.abs(d) < 1e-14) return false;
  const u = ((t.ax - s.ax) * (t.by - t.ay) - (t.ay - s.ay) * (t.bx - t.ax)) / d, v = ((t.ax - s.ax) * (s.by - s.ay) - (t.ay - s.ay) * (s.bx - s.ax)) / d;
  return u > 1e-6 && u < 1 - 1e-6 && v > 1e-6 && v < 1 - 1e-6;
};
function countCrossings(lines) {
  const sg = segs(lines), C = 0.03, map = new Map(); let n = 0;
  sg.forEach((s, k) => { const key = Math.floor((s.ax + s.bx) / 2 / C) + ',' + Math.floor((s.ay + s.by) / 2 / C); if (!map.has(key)) map.set(key, []); map.get(key).push(k); });
  sg.forEach((s, k) => {
    const cx = Math.floor((s.ax + s.bx) / 2 / C), cy = Math.floor((s.ay + s.by) / 2 / C);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) (map.get((cx + i) + ',' + (cy + j)) || []).forEach(m => { if (m <= k) return; const t = sg[m]; if (t.li === s.li && Math.abs(t.i - s.i) < 4) return; if (cross(s, t)) n++; });
  });
  return n;
}

test('Strömung: keine Verzweigung, keine Kreuzung, viele lange Linien, folgt dem Bild', () => {
  const stripes = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) stripes[y * W + x] = 0.5 + 0.4 * Math.sin((x + y) / 7);   // diagonaler Fluss
  const diag = { w: W, h: H, lum: stripes, edge: null, mask: null };
  [withMask, noMask, diag].forEach((inp, k) => [1, 2, 3].forEach(seed => {
    const lines = LG.run('wuchs-strom', inp, { dens: 0.5 }, seed);
    assert.ok(lines.length >= (inp.mask ? 10 : 40), 'Linien ' + lines.length);   // mit Freistellen nur im Motiv
    lines.forEach(l => { assert.strictEqual(l.gen, 0); assert.strictEqual(l.parent, -1); assert.strictEqual(l.w, 1); });
    assert.strictEqual(countCrossings(lines), 0, 'Kreuzungen Eingabe ' + k + ' Startwert ' + seed);
    const mean = lines.reduce((a, l) => a + l.pts.length, 0) / lines.length; assert.ok(mean >= 12, 'mittlere Punktzahl ' + mean);
    const pr = pointsOf(lines).map(q => q[2]); assert.ok(Math.max(...pr) - Math.min(...pr) > 0.15, 'Druck variiert (Dicke nach Helligkeit, Auslaufen)');
  }));
  /* Bildfluss: beim diagonalen Streifenbild laufen die Linien ueberwiegend entlang der Streifen (Richtung (1,-1)) */
  const lines = LG.run('wuchs-strom', diag, { dens: 0.5, wild: 0 }, 1); let along = 0, tot = 0;
  lines.forEach(l => { for (let i = 1; i < l.pts.length; i++) { const dx = (l.pts[i][0] - l.pts[i - 1][0]) * A, dy = l.pts[i][1] - l.pts[i - 1][1], n = Math.hypot(dx, dy); if (n < 1e-9) continue; tot++; if (Math.abs(dx + dy) / n / Math.SQRT2 < 0.3) along++; } });
  assert.ok(along / tot > 0.6, 'Anteil entlang der Streifen ' + (along / tot).toFixed(2));
});

test('Schaltkreis: alle Segmentwinkel Vielfache von 45 Grad, Staemme kreuzen nicht, Abzweige und Parallelbahnen', () => {
  let branches = 0, buses = 0;
  [withMask, noMask].forEach(inp => [1, 2, 3, 4].forEach(seed => {
    const lines = LG.run('wuchs-schaltkreis', inp, { dens: 0.6 }, seed);
    assert.ok(lines.length >= 3);
    lines.forEach(l => {
      if (l.gen > 0) branches++; if (l.lane > 0) buses++;
      for (let i = 1; i < l.pts.length; i++) {
        const dx = (l.pts[i][0] - l.pts[i - 1][0]) * A, dy = l.pts[i][1] - l.pts[i - 1][1]; if (Math.hypot(dx, dy) < 1e-9) continue;
        const a = Math.atan2(dy, dx) / (Math.PI / 4); assert.ok(Math.abs(a - Math.round(a)) < 1e-6, 'Winkel ' + (a * 45).toFixed(4));
      }
      l.pts.forEach(q => assert.ok(q[2] === 1));
    });
    assert.strictEqual(countCrossings(lines.filter(l => l.gen === 0 && !l.lane)), 0, 'Staemme kreuzen sich nicht');
  }));
  assert.ok(branches > 0, 'T-Abzweige vorhanden'); assert.ok(buses > 0, 'Parallelbahnen vorhanden');
});

test('Ast: mindestens 3 Ebenen, Breite fällt je Ebene, Stämme wachsen vom unteren Rand nach oben', () => {
  const gens = 6, n = new Array(gens).fill(0), ws = new Array(gens).fill(0);
  [1, 2, 3, 4].forEach(seed => {
    const lines = LG.run('wuchs-ast', noMask, { dens: 0.5 }, seed);
    assert.strictEqual(lines.meta.sym, 'none');
    lines.forEach(l => { n[l.gen]++; ws[l.gen] += l.w; });
    lines.filter(l => l.gen === 0).forEach(l => { assert.ok(l.pts[0][1] > 0.9, 'Stamm beginnt unten ' + l.pts[0][1]); const top = Math.min(...l.pts.map(q => q[1])); assert.ok(top < l.pts[0][1] - 0.08, 'Stamm waechst nach oben'); });
  });
  let levels = 0; n.forEach(c => { if (c > 0) levels++; });
  assert.ok(levels >= 3, 'Ebenen ' + n);
  for (let g = 1; g < gens; g++) if (n[g] > 0) assert.ok(ws[g] / n[g] < ws[g - 1] / n[g - 1], 'Breite faellt in Ebene ' + g + ': ' + (ws[g] / n[g]).toFixed(3) + ' < ' + (ws[g - 1] / n[g - 1]).toFixed(3));
  const lines = LG.run('wuchs-ast', withMask, { dens: 0.5 }, 1);   // mit Freistellen: Keime an der Motivkante
  assert.ok(lines.length > 5 && Math.max(...lines.map(l => l.gen)) >= 2);
});

test('Filigran: Perlen an haengenden Tropfen, Achsensymmetrie, feine Linien', () => {
  [1, 2, 3].forEach(seed => {
    const lines = LG.run('wuchs-filigran', withMask, { dens: 0.5 }, seed), rings = lines.filter(l => l.ring);
    assert.ok(rings.length >= 4, 'Perlen ' + rings.length);
    rings.forEach(r => { assert.ok(r.pts.length >= 12); const a = r.pts[0], b = r.pts[r.pts.length - 1]; assert.ok(Math.hypot((a[0] - b[0]) * A, a[1] - b[1]) < 1e-9, 'Ring geschlossen'); });
    assert.strictEqual(lines.meta.sym, 'axis');
    assert.ok(Math.max(...lines.map(l => l.w)) <= 1);
    assert.ok(lines.filter(l => l.gen === 0 && !l.ring).length > 0);
  });
});

test('Dorn: paarige Klingen, Ebene 2 selten, endet in Nadelspitzen, Achsensymmetrie', () => {
  let g1 = 0, g2 = 0, tip = 0, cnt = 0;
  [1, 2, 3, 4, 5].forEach(seed => {
    const lines = LG.run('wuchs-dorn', withMask, { dens: 0.5 }, seed);
    assert.strictEqual(lines.meta.sym, 'axis');
    lines.forEach(l => { if (l.gen === 1) g1++; if (l.gen === 2) g2++; if (l.pts.length > 5) { cnt++; if (l.pts[l.pts.length - 1][2] < 0.1) tip++; } });
  });
  assert.ok(g1 > 6, 'Klingen ' + g1); assert.ok(g2 <= 0.35 * g1, 'Ebene 2 selten: ' + g2 + ' von ' + g1); assert.ok(tip / cnt > 0.9, 'Nadelspitzen ' + (tip / cnt).toFixed(2));
});

test('Kandidatenauswahl: Filigran, Ast und Dorn nehmen den besten von 3 Kandidaten (scoreFigure)', () => {
  ['filigran', 'ast', 'dorn'].forEach(id => [1, 2, 3].forEach(seed => {
    const rule = GR.RULES[id], best = GR.grow(withMask, rule, { dens: 0.5 }, seed), single = GR.grow(withMask, Object.assign({}, rule, { cand: 1 }), { dens: 0.5 }, seed);
    assert.strictEqual(best.meta.cand, 3);
    assert.ok(GR.scoreFigure(best).score >= GR.scoreFigure(single).score - 1e-9, id + ' Kandidatenwahl nie schlechter als der erste');
  }));
  assert.strictEqual(GR.grow(withMask, GR.RULES.ranke, { dens: 0.5 }, 1).meta.cand, undefined, 'Ranke ohne Kandidaten (Ausgabe unveraendert)');
});

/* Stufe 13 L5: Varianten "am Bild": Keime folgen Kanten und hellen Stellen, zwei Bilder ergeben verschiedene Figuren, Mitte ist nicht bevorzugt */
const discLum2 = (cx, cy) => discLum(W, H, cx, cy, 40);
const photoA = { w: W, h: H, lum: discLum2(W * 0.28, H * 0.35), edge: null, mask: null };
const photoB = { w: W, h: H, lum: discLum2(W * 0.74, H * 0.68), edge: null, mask: null };
test('am Bild: zwei Bilder ergeben verschiedene Figuren, gleiches Bild und Startwert dieselbe', () => {
  ['wuchs-filigran-bild', 'wuchs-dorn-bild'].forEach(id => {
    const a = LG.run(id, photoA, { dens: 0.5 }, 2), b = LG.run(id, photoB, { dens: 0.5 }, 2), a2 = LG.run(id, photoA, { dens: 0.5 }, 2);
    assert.ok(a.length > 0 && b.length > 0, id);
    assert.strictEqual(json(a), json(a2), id + ' ist bei gleichem Bild und Startwert gleich');
    assert.notStrictEqual(json(a), json(b), id + ' unterscheidet die Bilder');
    const cen = lines => { const p = pointsOf(lines); return [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length]; };
    const ca = cen(a), cb = cen(b);
    assert.ok(Math.hypot(ca[0] - cb[0], ca[1] - cb[1]) > 0.04, id + ': Schwerpunkt wandert mit dem Bild');
  });
});
