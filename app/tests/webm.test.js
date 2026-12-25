'use strict';
const test = require('node:test');
const assert = require('node:assert');
const DotWebM = require('../webm.js');

// Mini-EBML-Parser: liest Elemente einer Ebene
function readVint(b, o, keepMarker) {
  const f = b[o]; let len = 1; while (len <= 8 && !(f & (0x80 >> (len - 1)))) len++;
  let v = keepMarker ? f : f & (0xFF >> len);
  for (let i = 1; i < len; i++) v = v * 256 + b[o + i];
  return { v, len };
}
function parse(b, start, end) {
  const out = []; let o = start;
  while (o < end) {
    const id = readVint(b, o, true); const sz = readVint(b, o + id.len, false);
    const ds = o + id.len + sz.len; out.push({ id: id.v, start: ds, end: ds + sz.v, size: sz.v }); o = ds + sz.v;
  }
  assert.strictEqual(o, end, 'Elementgrenzen stimmen');
  return out;
}
const find = (els, id) => els.filter(e => e.id === id);

function build(n, fps, keyEvery, codec) {
  const m = DotWebM.create({ width: 64, height: 48, codec: codec || 'vp9', fps });
  for (let i = 0; i < n; i++) m.addFrame(Uint8Array.of(i & 255, 1, 2, 3, 4), i * 1000 / fps, i % keyEvery === 0);
  return m.finish();
}

test('EBML-Magic, Segment, Info, Tracks', () => {
  const b = build(10, 30, 5);
  assert.deepStrictEqual(Array.from(b.subarray(0, 4)), [0x1A, 0x45, 0xDF, 0xA3]);
  const top = parse(b, 0, b.length);
  assert.strictEqual(top.length, 2);
  assert.strictEqual(top[1].id, 0x18538067);
  const seg = parse(b, top[1].start, top[1].end);
  assert.deepStrictEqual(seg.map(e => e.id).slice(0, 2), [0x1549A966, 0x1654AE6B]);
  assert.strictEqual(seg[seg.length - 1].id, 0x1C53BB6B);
  const tr = parse(b, seg[1].start, seg[1].end)[0];
  const te = parse(b, tr.start, tr.end);
  const codec = find(te, 0x86)[0];
  assert.strictEqual(String.fromCharCode(...b.subarray(codec.start, codec.end)), 'V_VP9');
  const vid = parse(b, find(te, 0xE0)[0].start, find(te, 0xE0)[0].end);
  assert.strictEqual(find(vid, 0xB0).length, 1);
  assert.strictEqual(b[find(vid, 0xBA)[0].start], 48);
});

test('Anzahl SimpleBlocks = Anzahl Frames, Zeit monoton, Keyframe-Flags', () => {
  const N = 300, b = build(N, 30, 30);
  const top = parse(b, 0, b.length), seg = parse(b, top[1].start, top[1].end);
  const clusters = find(seg, 0x1F43B675);
  let blocks = 0, last = -1, keys = 0;
  for (const c of clusters) {
    const ce = parse(b, c.start, c.end);
    const base = ce[0].id === 0xE7 ? b.subarray(ce[0].start, ce[0].end).reduce((a, x) => a * 256 + x, 0) : NaN;
    assert.ok(!Number.isNaN(base));
    for (const sb of find(ce, 0xA3)) {
      assert.strictEqual(b[sb.start], 0x81);
      const rel = (b[sb.start + 1] << 8) | b[sb.start + 2], flags = b[sb.start + 3];
      const t = base + rel; assert.ok(t >= last, 'monoton'); last = t; blocks++;
      if (flags & 0x80) keys++;
    }
  }
  assert.strictEqual(blocks, N);
  assert.strictEqual(keys, 10);
  assert.strictEqual(last, Math.round(299 * 1000 / 30));
});

test('Clustergrenzen: je Keyframe ein Cluster, ohne Keyframes spaetestens alle 5 s', () => {
  let b = build(300, 30, 30);
  let seg = parse(b, parse(b, 0, b.length)[1].start, b.length);
  assert.strictEqual(find(seg, 0x1F43B675).length, 10);
  b = build(300, 30, 1e9); // nur erstes Bild ist Keyframe, 10 s
  seg = parse(b, parse(b, 0, b.length)[1].start, b.length);
  assert.strictEqual(find(seg, 0x1F43B675).length, 2);
});

test('Cues zeigen auf Cluster-Anfaenge', () => {
  const b = build(90, 30, 30), top = parse(b, 0, b.length), segEl = top[1], seg = parse(b, segEl.start, segEl.end);
  const cues = find(seg, 0x1C53BB6B)[0], pts = parse(b, cues.start, cues.end), cl = find(seg, 0x1F43B675);
  assert.strictEqual(pts.length, cl.length);
  pts.forEach((p, i) => {
    const pe = parse(b, p.start, p.end), tp = parse(b, pe[1].start, pe[1].end);
    const posEl = find(tp, 0xF1)[0], pos = b.subarray(posEl.start, posEl.end).reduce((a, x) => a * 256 + x, 0);
    assert.strictEqual(segEl.start + pos, cl[i].start - sizeLen(cl[i].size) - 4);
  });
});
function sizeLen(n) { let len = 1; while (n >= Math.pow(2, 7 * len) - 1 && len < 8) len++; return len; }

test('Fehler: ohne Bilder, unbekannter Codec; erstes Bild wird Keyframe', () => {
  assert.throws(() => DotWebM.create({ width: 2, height: 2, codec: 'h264' }));
  assert.throws(() => DotWebM.create({ width: 2, height: 2, codec: 'vp8' }).finish());
  const m = DotWebM.create({ width: 2, height: 2, codec: 'vp8' }); m.addFrame(Uint8Array.of(1), 0, false);
  const b = m.finish(), seg = parse(b, parse(b, 0, b.length)[1].start, b.length), c = parse(b, find(seg, 0x1F43B675)[0].start, find(seg, 0x1F43B675)[0].end);
  assert.ok(b[find(c, 0xA3)[0].start + 3] & 0x80);
});
